// Real-WebKit verification harness for the patched Noir 2026.2.4 build.
//
// Build:  mkdir -p .build && swiftc -O test_webkit.swift -o .build/test_webkit
// Run:    ./.build/test_webkit [buildDir] [suiteDir]
//         buildDir defaults to ".", suiteDir defaults to "../Noir and Dark Reader"
//         --pixel list.txt : rendered-pixel contrast with vs without Noir (URLs or fixture paths) → pixel_report.json
//         --capture list.txt outDir : per page, viewport PNGs without/with Noir + regressions + console + internals
//
// What it does (mirrors how Safari's Mac App Extension injects Noir):
//   * Hosts each WKWebView in a borderless off-screen NSWindow (with WebKit's window-occlusion
//     detection disabled) so requestAnimationFrame actually fires.
//   * Injects the built dist/content/standalone.js (prepaint + patched Core Noir + noir-enhance)
//     at document-start into ALL frames inside an isolated content world, preceded by a mock
//     Safari App-Extension bridge (safari.self / safari.extension.dispatchMessage → getConfig).
//   * Runs "Noir and Dark Reader/noir-audit-grader.js" in the PAGE world via callAsyncJavaScript.
//   * Every injected script returns a JSON string, so WKErrorDomain Code=5 (unsupported result
//     type) cannot occur.
//
// Exit codes: 0 = all gated checks passed, 1 = one or more gated checks failed, 2 = harness error.

import AppKit
import Foundation
import WebKit

enum HarnessError: Error, CustomStringConvertible {
    case missingFile(String)
    case contentProcessCrashed
    case badResult(String)
    var description: String {
        switch self {
        case .missingFile(let p): return "missing file: \(p)"
        case .contentProcessCrashed: return "WebContent process terminated"
        case .badResult(let s): return "unexpected JS result: \(s)"
        }
    }
}

@MainActor
final class NavWaiter: NSObject, WKNavigationDelegate {
    private var cont: CheckedContinuation<Void, Error>?
    func wait() async throws { try await withCheckedThrowingContinuation { self.cont = $0 } }
    private func finish(_ err: Error?) {
        guard let c = cont else { return }
        cont = nil
        if let e = err { c.resume(throwing: e) } else { c.resume() }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { finish(nil) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { finish(error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { finish(error) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { finish(HarnessError.contentProcessCrashed) }
}

/// Serves Safari-extension resources (Noir's own dist/noirhelper.js CSSOM helper, the bridge fallback) from
/// the installed Mac Extension bundle, so WNHelperManager's async <script src> loads exactly as in Safari.
@MainActor
final class ExtResourceHandler: NSObject, WKURLSchemeHandler {
    let root: String
    var served: [String] = []
    init(root: String) { self.root = root }
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let file = (root as NSString).appendingPathComponent(url.path)
        if let data = FileManager.default.contents(atPath: file) {
            served.append(url.path)
            let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                       headerFields: ["Content-Type": "text/javascript; charset=utf-8", "Access-Control-Allow-Origin": "*"])!
            task.didReceive(resp)
            task.didReceive(data)
            task.didFinish()
        } else {
            task.didFailWithError(NSError(domain: NSURLErrorDomain, code: NSURLErrorFileDoesNotExist))
        }
    }
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

/// Native side of Core Noir's App-Extension `fetch` message (cross-origin stylesheets and background images that
/// page CORS hides from content scripts). Safari's Noir app performs this natively; without it Core cannot rewrite
/// CDN-hosted CSS and live pages are under-represented. Response shape matches Core: { content } | { error }.
final class NativeFetch: NSObject, WKScriptMessageHandlerWithReply {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard let d = message.body as? [String: Any], let s = d["url"] as? String, let u = URL(string: s),
              u.scheme == "https" || u.scheme == "http" else { replyHandler(["error": true, "message": "bad url"], nil); return }
        let mode = (d["mode"] as? String) ?? "text"
        var req = URLRequest(url: u, timeoutInterval: 15)
        req.setValue("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15", forHTTPHeaderField: "User-Agent")
        URLSession.shared.dataTask(with: req) { data, resp, err in
            var out: [String: Any] = ["error": true, "message": "fetch failed"]
            if let data = data, err == nil, (resp as? HTTPURLResponse).map({ $0.statusCode < 400 }) ?? true {
                if mode == "dataURL" {
                    let mime = (resp as? HTTPURLResponse)?.mimeType ?? "application/octet-stream"
                    out = ["content": "data:\(mime);base64," + data.base64EncodedString()]
                } else {
                    out = ["content": String(decoding: data, as: UTF8.self)]
                }
            }
            let reply = out
            DispatchQueue.main.async { replyHandler(reply, nil) }
        }.resume()
    }
}

@MainActor
final class Harness {
    let buildDir: String
    let suiteDir: String
    let window: NSWindow
    let noirWorld = WKContentWorld.world(name: "NoirAppExtension")
    var webView: WKWebView?
    var nav: NavWaiter?
    var checks: [[String: Any]] = []
    var report: [String: Any] = [:]
    let siteHost = "noir-torture.test"
    static let extScheme = "noir-ext"
    let extRoot = "/Applications/Patched-Noir.app/Contents/PlugIns/Mac Extension.appex/Contents/Resources"
    var extHandler: ExtResourceHandler?
    /// --capture: when set, pixelSweep saves each viewport snapshot as <captureDir>/<captureTag>_<n>.png
    var captureDir: String? = nil
    var captureTag = ""

    init(buildDir: String, suiteDir: String) {
        self.buildDir = buildDir
        self.suiteDir = suiteDir
        window = NSWindow(contentRect: NSRect(x: -30000, y: -30000, width: 1280, height: 900),
                          styleMask: [.borderless], backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false
        window.orderFrontRegardless()
    }

    func read(_ path: String) throws -> String {
        guard let s = try? String(contentsOfFile: path, encoding: .utf8) else { throw HarnessError.missingFile(path) }
        return s
    }

    // MARK: - Config helpers (shape consumed by WNConfigManager.assignConfig)

    func config(theme: String, enabled: String = "on", sites: [String: Any] = [:], updatedAt: Int = 1,
                settings: [String: Any] = [:]) -> [String: Any] {
        return ["global": ["enabled": enabled, "theme": theme, "ignoreBuiltInDarkMode": false],
                "sites": sites, "settings": settings, "updatedAt": updatedAt]
    }

    // MARK: - Legibility invariant (with Noir must never be less legible than without it)

    static let builtInThemes: [[String: Any]] = [
        ["textColor": "E8E6E3", "id": "defaultTheme", "backgroundColor": "111517", "name": "Dark", "imageStyle": ["brightness": 1, "grayscale": 0], "invertIcons": true],
        ["textColor": "FFFFFF", "id": "black", "backgroundColor": "000000", "name": "Black", "imageStyle": ["brightness": 1, "grayscale": 0], "invertIcons": true],
        ["textColor": "E1E0E1", "id": "gray", "backgroundColor": "494D4A", "name": "Gray", "imageStyle": ["brightness": 1, "grayscale": 0], "invertIcons": true],
        ["textColor": "4B321F", "id": "sepia", "backgroundColor": "F6F0E4", "name": "Sepia", "imageStyle": ["brightness": 1, "grayscale": 0], "invertIcons": false],
        // Custom dark theme with native "Dim Images" (brightness/grayscale image filter)
        ["textColor": "D6E2F5", "id": "custom-navy", "backgroundColor": "0B1426", "name": "Navy", "imageStyle": ["brightness": 0.8, "grayscale": 0.2], "invertIcons": true],
        // Custom light theme
        ["textColor": "2B2B2B", "id": "custom-paper", "backgroundColor": "FFFDF7", "name": "Paper", "imageStyle": ["brightness": 1, "grayscale": 0], "invertIcons": false]
    ]
    static let modes = ["smart", "studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original"]

    struct Combo { let theme: String; let mode: String; let antiSmear: Bool; let hdr: Bool
        var label: String { "\(theme)/\(mode)\(antiSmear ? "/antiSmear" : "")\(hdr ? "" : "/noHDR")" } }

    func legibilityCombos(full: Bool) -> [Combo] {
        let themes = Harness.builtInThemes.map { $0["id"] as! String }
        var out: [Combo] = []
        var i = 0
        for t in themes {
            let ms = full ? Harness.modes : [Harness.modes[i % Harness.modes.count]]
            for m in ms { out.append(Combo(theme: t, mode: m, antiSmear: i % 2 == 0, hdr: i % 3 != 0)); i += 1 }
            if !full { i += 1 }
        }
        return out
    }

    func comboConfig(_ c: Combo) -> [String: Any] {
        return config(theme: c.theme, settings: ["themes": Harness.builtInThemes,
            "noirEnhancePrefs": ["defaultMode": c.mode, "perSite": [:], "antiSmear": c.antiSmear, "hdrLimit": c.hdr]])
    }

    func fixtureList(filter: String?) -> [(String, String)] {
        let fdir = (buildDir as NSString).appendingPathComponent("fixtures")
        var list: [(String, String)] = []
        let names = ((try? FileManager.default.contentsOfDirectory(atPath: fdir)) ?? []).filter { $0.hasSuffix(".html") }.sorted()
        for n in names { list.append((String(n.dropLast(5)), (fdir as NSString).appendingPathComponent(n))) }
        list.append(("torture", (suiteDir as NSString).appendingPathComponent("torture-test.html")))
        if let f = filter { list = list.filter { $0.0.contains(f) } }
        return list
    }

    func measure(path: String, noir: Bool, config cfg: [String: Any]) async throws -> [String: [String: Any]] {
        let html = try read(path)
        _ = try newWebView(noir: noir, config: cfg, width: 1280, height: 3200)
        try await load(html: html, base: "http://\(siteHost)/\((path as NSString).lastPathComponent)")
        await sleep(1800)
        let probe = try read((buildDir as NSString).appendingPathComponent("legibility-probe.js"))
        let r = try await call(probe, world: .page)
        var byKey: [String: [String: Any]] = [:]
        for rec in (r["recs"] as? [[String: Any]]) ?? [] { if let k = rec["k"] as? String { byKey[k] = rec } }
        return byKey
    }

    func measureURL(_ url: URL, noir: Bool, config cfg: [String: Any]) async throws -> [String: [String: Any]] {
        _ = try newWebView(noir: noir, config: cfg, width: 1280, height: 3200)
        guard let wv = webView, let n = nav else { return [:] }
        // NOIR_LIVE_FREEZE=1: disable CSS animations/transitions in BOTH runs so perpetually animating pages
        // (tickers, carousels) compare like-for-like instead of catching different mid-tween frames.
        if ProcessInfo.processInfo.environment["NOIR_LIVE_FREEZE"] != nil {
            let freeze = "(function(){var s=document.createElement('style');s.textContent='*,*::before,*::after{animation:none!important;transition:none!important}';(document.head||document.documentElement).appendChild(s);})();"
            wv.configuration.userContentController.addUserScript(WKUserScript(source: freeze, injectionTime: .atDocumentStart, forMainFrameOnly: false, in: .page))
        }
        wv.load(URLRequest(url: url, timeoutInterval: 25))
        let loaded = Task { @MainActor in try await n.wait() }
        let watchdog = Task { @MainActor in try await Task.sleep(nanoseconds: 25_000_000_000); loaded.cancel() }
        _ = try? await loaded.value
        watchdog.cancel()
        await sleep(UInt64(ProcessInfo.processInfo.environment["NOIR_LIVE_SETTLE_MS"] ?? "3000") ?? 3000)
        let probe = try read((buildDir as NSString).appendingPathComponent("legibility-probe.js"))
        let r = try await call(probe, world: .page)
        var byKey: [String: [String: Any]] = [:]
        for rec in (r["recs"] as? [[String: Any]]) ?? [] { if let k = rec["k"] as? String { byKey[k] = rec } }
        return byKey
    }

    /// Report-only live-site pass: same invariant, keyed by DOM path + identical text (live pages drift).
    func runLive(listFile: String) async throws -> [String: Any] {
        let urls = try read(listFile).split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { $0.hasPrefix("http") }
        let combos = [Combo(theme: "black", mode: "smart", antiSmear: false, hdr: true),
                      Combo(theme: "defaultTheme", mode: "studio-gray", antiSmear: false, hdr: true),
                      Combo(theme: "sepia", mode: "smart", antiSmear: false, hdr: true)]
        var out: [String: Any] = [:]
        for u in urls {
            guard let url = URL(string: u) else { continue }
            let base = try await measureURL(url, noir: false, config: [:])
            var fails: [[String: Any]] = []
            var compared = 0
            for c in combos {
                let got = try await measureURL(url, noir: true, config: comboConfig(c))
                for (k, b) in base {
                    guard let br = b["r"] as? Double, let g = got[k], let nr = g["r"] as? Double,
                          (b["t"] as? String) == (g["t"] as? String) else { continue }
                    compared += 1
                    let req = min(br, (b["L"] as? Int ?? 0) == 1 ? 3.0 : 4.5)
                    if nr < req * 0.98 { fails.append(["combo": c.label, "text": b["t"] ?? "", "without": br, "with": nr, "fgWith": g["fg"] ?? "", "bgWith": g["bg"] ?? "", "fgWithout": b["fg"] ?? "", "bgWithout": b["bg"] ?? "", "key": k]) }
                }
            }
            print("== live \(u): \(base.count) text elements, \(compared) comparisons → \(fails.count) regressions")
            for f in fails.prefix(10) { print("     \(f["combo"]!) \"\(f["text"]!)\" \(f["without"]!)→\(f["with"]!) with: \(f["fgWith"]!) on \(f["bgWith"]!) | without: \(f["fgWithout"]!) on \(f["bgWithout"]!)") }
            out[u] = ["elements": base.count, "compared": compared, "regressions": fails.count, "sample": Array(fails.prefix(40))]
        }
        return out
    }

    // MARK: - Pixel truth (text over rasters/gradients the DOM probe must exclude)

    /// Tight glyph boxes of every visible text node in the viewport (page world; returns JSON).
    let pixelCollectJS = #"""
    var out=[], vw=innerWidth, vh=innerHeight, n=0;
    var w=document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    function key(el){var p=[];for(var e=el;e&&e.nodeType===1;e=e.parentElement){var i=1,s=e.previousElementSibling;while(s){if(s.localName===e.localName)i++;s=s.previousElementSibling;}p.push(e.localName+'['+i+']');}return p.reverse().join('/');}
    while(w.nextNode() && n<700){var t=w.currentNode, s=t.nodeValue.trim(); if(s.length<2) continue;
     var el=t.parentElement; if(!el) continue; var cs=getComputedStyle(el);
     if(cs.visibility!=='visible') continue;
     var r=document.createRange(); r.selectNodeContents(t); var rs=r.getClientRects(); if(!rs.length) continue; var b=rs[0];
     if(b.width<6||b.height<6||b.top<2||b.bottom>vh-2||b.left<0||b.right>vw) continue;
     var cx=b.left+Math.min(b.width/2,10), cy=b.top+b.height/2, hit=document.elementFromPoint(cx,cy);
     if(cs.pointerEvents!=='none' && hit && hit!==el && !el.contains(hit) && !hit.contains(el)) continue;
     var fs=parseFloat(cs.fontSize)||16, fw=parseInt(cs.fontWeight)||400;
     out.push({k:key(el),t:s.slice(0,40),x:b.left,y:b.top,w:b.width,h:b.height,L:(fs>=24||(fs>=18.66&&fw>=700))?1:0}); n++;}
    return JSON.stringify({vh:vh,sy:scrollY,boxes:out});
    """#

    static func lin(_ c: Double) -> Double { let v = c / 255; return v <= 0.04045 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }
    static func lumOf(_ p: (Double, Double, Double)) -> Double { 0.2126 * lin(p.0) + 0.7152 * lin(p.1) + 0.0722 * lin(p.2) }
    static func wcag(_ a: Double, _ b: Double) -> Double { (max(a, b) + 0.05) / (min(a, b) + 0.05) }

    /// Rendered contrast of one glyph box: background = median luminance of a ring just outside the box,
    /// ink = 97th-percentile contrast pixel inside it. `spread` = contrast across the ring (busy backdrop).
    static func pixelContrast(_ px: UnsafePointer<UInt8>, w: Int, h: Int, x0: Int, y0: Int, x1: Int, y1: Int, ring: Int) -> (Double, Double, Double)? {
        let X0 = max(0, x0), Y0 = max(0, y0), X1 = min(w - 1, x1), Y1 = min(h - 1, y1)
        if X1 - X0 < 4 || Y1 - Y0 < 4 { return nil }
        func L(_ x: Int, _ y: Int) -> Double { let o = (y * w + x) * 4; return lumOf((Double(px[o]), Double(px[o + 1]), Double(px[o + 2]))) }
        var border: [Double] = []
        let rx0 = max(0, X0 - ring), rx1 = min(w - 1, X1 + ring), ry0 = max(0, Y0 - ring), ry1 = min(h - 1, Y1 + ring)
        var x = rx0; while x <= rx1 { border.append(L(x, ry0)); border.append(L(x, ry1)); x += 2 }
        var y = ry0; while y <= ry1 { border.append(L(rx0, y)); border.append(L(rx1, y)); y += 2 }
        border.sort()
        let bg = border[border.count / 2]
        let step = (X1 - X0) * (Y1 - Y0) > 60000 ? 2 : 1
        var inner: [Double] = []
        y = Y0; while y <= Y1 { x = X0; while x <= X1 { inner.append(wcag(L(x, y), bg)); x += step }; y += step }
        inner.sort()
        let ink = inner[min(inner.count - 1, Int(Double(inner.count) * 0.97))]
        let spread = wcag(border[border.count / 10], border[border.count * 9 / 10])
        return (ink, bg, spread)
    }

    /// Scroll a loaded page viewport by viewport; returns best on-screen pixel contrast per text key.
    func pixelSweep() async throws -> [String: [String: Any]] {
        guard let wv = webView else { return [:] }
        var best: [String: [String: Any]] = [:]
        let height = (try? await wv.evaluateJavaScript("Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)") as? Double) ?? 900
        var y = 0.0, shots = 0
        while true {
            _ = try? await wv.evaluateJavaScript("window.scrollTo(0,\(Int(y))); 0")
            await sleep(700)
            let info = try await call(pixelCollectJS, world: .page)
            let snapCfg = WKSnapshotConfiguration()
            let img = try await wv.takeSnapshot(configuration: snapCfg)
            guard let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { break }
            let W = cg.width, H = cg.height
            var buf = [UInt8](repeating: 0, count: W * H * 4)
            let ok: Bool = buf.withUnsafeMutableBytes { raw in
                guard let ctx = CGContext(data: raw.baseAddress, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W * 4,
                                          space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
                ctx.draw(cg, in: CGRect(x: 0, y: 0, width: W, height: H)); return true
            }
            if !ok { break }
            if let dir = captureDir {
                let rep = NSBitmapImageRep(cgImage: cg)
                if let png = rep.representation(using: .png, properties: [:]) {
                    try? png.write(to: URL(fileURLWithPath: "\(dir)/\(captureTag)_\(shots).png"))
                }
            }
            let scale = Double(W) / Double(wv.bounds.width)
            buf.withUnsafeBufferPointer { bp in
                for b in (info["boxes"] as? [[String: Any]]) ?? [] {
                    guard let bx = b["x"] as? Double, let by = b["y"] as? Double, let bw = b["w"] as? Double, let bh = b["h"] as? Double,
                          let k = b["k"] as? String, let t = b["t"] as? String else { continue }
                    guard let m = Harness.pixelContrast(bp.baseAddress!, w: W, h: H, x0: Int(bx * scale), y0: Int(by * scale),
                                                        x1: Int((bx + bw) * scale), y1: Int((by + bh) * scale), ring: Int(3 * scale)) else { continue }
                    let id = k + "|" + t
                    if let prev = best[id], (prev["r"] as? Double ?? 0) >= m.0 { continue }
                    best[id] = ["t": t, "r": (m.0 * 100).rounded() / 100, "bgL": (m.1 * 1000).rounded() / 1000,
                                "spread": (m.2 * 100).rounded() / 100, "L": b["L"] ?? 0, "y": Int(y + by), "shot": shots]
                }
            }
            shots += 1
            y += 900 * 0.85
            if y >= height || y > 24000 || shots > 40 { break }
        }
        _ = try? await wv.evaluateJavaScript("window.scrollTo(0,0); 0")
        return best
    }

    func pixelLoad(_ entry: String, noir: Bool, config cfg: [String: Any]) async throws -> [String: [String: Any]] {
        let wv = try newWebView(noir: noir, config: cfg, width: 1280, height: 900)
        guard let n = nav else { return [:] }
        if ProcessInfo.processInfo.environment["NOIR_LIVE_FREEZE"] != nil {
            let freeze = "(function(){var s=document.createElement('style');s.textContent='*,*::before,*::after{animation:none!important;transition:none!important}';(document.head||document.documentElement).appendChild(s);})();"
            wv.configuration.userContentController.addUserScript(WKUserScript(source: freeze, injectionTime: .atDocumentStart, forMainFrameOnly: false, in: .page))
        }
        if entry.hasPrefix("http"), let url = URL(string: entry) {
            wv.load(URLRequest(url: url, timeoutInterval: 25))
            let loaded = Task { @MainActor in try await n.wait() }
            let watchdog = Task { @MainActor in try await Task.sleep(nanoseconds: 25_000_000_000); loaded.cancel() }
            _ = try? await loaded.value
            watchdog.cancel()
            await sleep(UInt64(ProcessInfo.processInfo.environment["NOIR_LIVE_SETTLE_MS"] ?? "4000") ?? 4000)
        } else {
            let path = entry.hasPrefix("/") ? entry : (buildDir as NSString).appendingPathComponent(entry)
            try await load(html: try read(path), base: "http://\(siteHost)/\((path as NSString).lastPathComponent)")
            await sleep(1800)
        }
        return try await pixelSweep()
    }

    /// Pixel invariant per entry (URL or fixture path): rendered contrast with Noir must be
    /// >= min(without, 4.5 | 3.0 large) * 0.85 (pixel-measurement tolerance). Report-only.
    func runPixel(listFile: String) async throws -> [String: Any] {
        let entries = try read(listFile).split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty && !$0.hasPrefix("#") }
        let combos = [Combo(theme: "black", mode: "smart", antiSmear: false, hdr: true),
                      Combo(theme: "defaultTheme", mode: "studio-gray", antiSmear: false, hdr: true)]
        var out: [String: Any] = [:]
        for e in entries {
            let base = try await pixelLoad(e, noir: false, config: [:])
            var fails: [[String: Any]] = []
            var compared = 0
            for c in combos {
                let got = try await pixelLoad(e, noir: true, config: comboConfig(c))
                for (id, b) in base {
                    guard let br = b["r"] as? Double, let g = got[id], let nr = g["r"] as? Double else { continue }
                    // < 1.5:1 without Noir = not legible text to begin with (mid fade-in, decorative ghost text).
                    if br < 1.5 { continue }
                    compared += 1
                    let req = min(br, (b["L"] as? Int ?? 0) == 1 ? 3.0 : 4.5)
                    if nr < req * 0.85 {
                        fails.append(["combo": c.label, "text": b["t"] ?? "", "without": br, "with": nr, "bgLWithout": b["bgL"] ?? 0, "bgLWith": g["bgL"] ?? 0,
                                      "spreadWith": g["spread"] ?? 0, "pageY": g["y"] ?? 0, "key": id])
                    }
                }
            }
            fails.sort { ($0["with"] as? Double ?? 0) < ($1["with"] as? Double ?? 0) }
            print("== pixel \(e): \(base.count) on-screen text boxes, \(compared) comparisons → \(fails.count) regressions")
            for f in fails.prefix(15) { print("     \(f["combo"]!) \"\(f["text"]!)\" \(f["without"]!)→\(f["with"]!)  bgL \(f["bgLWithout"]!)→\(f["bgLWith"]!) spread \(f["spreadWith"]!) y=\(f["pageY"]!)") }
            out[e] = ["boxes": base.count, "compared": compared, "regressions": fails.count, "sample": Array(fails.prefix(60))]
        }
        return out
    }

    /// --capture list.txt outDir: per entry, viewport snapshots WITHOUT and WITH Noir (black/smart) + pixel regressions,
    /// console errors (page world) and Noir internals → <outDir>/<slug>/. tools/capture.py composes side-by-sides.
    func runCapture(listFile: String, outDir: String) async throws -> [String: Any] {
        let entries = try read(listFile).split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty && !$0.hasPrefix("#") }
        let theme = ProcessInfo.processInfo.environment["NOIR_CAPTURE_THEME"] ?? "black"
        let mode = ProcessInfo.processInfo.environment["NOIR_CAPTURE_MODE"] ?? "smart"
        var out: [String: Any] = [:]
        for e in entries {
            var slug = e.replacingOccurrences(of: "https://", with: "").replacingOccurrences(of: "http://", with: "")
            slug = String(slug.map { $0.isLetter || $0.isNumber || $0 == "." || $0 == "-" ? $0 : "_" }).trimmingCharacters(in: CharacterSet(charactersIn: "_"))
            let dir = (outDir as NSString).appendingPathComponent(String(slug.prefix(80)))
            try? FileManager.default.removeItem(atPath: dir)
            try FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
            captureDir = dir
            captureTag = "without"
            let base = try await pixelLoad(e, noir: false, config: [:])
            let logsWithout = (try? await webView?.evaluateJavaScript("JSON.stringify(window.__noirCap||[])") as? String) ?? "[]"
            captureTag = "with"
            let got = try await pixelLoad(e, noir: true, config: comboConfig(Combo(theme: theme, mode: mode, antiSmear: false, hdr: true)))
            let logsWith = (try? await webView?.evaluateJavaScript("JSON.stringify(window.__noirCap||[])") as? String) ?? "[]"
            let internals = (try? await call(internalsJS, world: noirWorld)) ?? [:]
            captureDir = nil
            var fails: [[String: Any]] = []
            for (id, b) in base {
                guard let br = b["r"] as? Double, br >= 1.5, let g = got[id], let nr = g["r"] as? Double else { continue }
                let req = min(br, (b["L"] as? Int ?? 0) == 1 ? 3.0 : 4.5)
                if nr < req * 0.85 { fails.append(["text": b["t"] ?? "", "without": br, "with": nr, "pageY": g["y"] ?? 0, "shotWith": g["shot"] ?? 0, "shotWithout": b["shot"] ?? 0, "spreadWith": g["spread"] ?? 0]) }
            }
            fails.sort { ($0["with"] as? Double ?? 0) < ($1["with"] as? Double ?? 0) }
            let rec: [String: Any] = ["entry": e, "theme": theme, "mode": mode, "boxes": base.count, "regressions": fails,
                                      "consoleWithout": logsWithout, "consoleWith": logsWith, "internals": internals]
            let d = try JSONSerialization.data(withJSONObject: rec, options: [.prettyPrinted, .sortedKeys])
            try d.write(to: URL(fileURLWithPath: (dir as NSString).appendingPathComponent("capture.json")))
            print("== capture \(e): \(base.count) text boxes, \(fails.count) pixel regressions → \(dir)")
            out[e] = ["dir": dir, "regressions": fails.count]
        }
        return out
    }

    /// Returns (failures, report) for one fixture across the combo matrix.
    func legibilityFixture(name: String, path: String, combos: [Combo]) async throws -> (Int, [String: Any]) {
        let base = try await measure(path: path, noir: false, config: [:])
        let measured = base.values.filter { $0["r"] != nil }.count
        let skipped = base.values.filter { $0["skip"] != nil }.count
        let coverage = Double(measured) / Double(max(1, measured + skipped))
        var fails: [[String: Any]] = []
        var worstByCombo: [String: Double] = [:]
        for c in combos {
            let got = try await measure(path: path, noir: true, config: comboConfig(c))
            var minMargin = 99.0
            for (k, b) in base {
                guard let br = b["r"] as? Double, let n = got[k], let nr = n["r"] as? Double else { continue }
                let large = (b["L"] as? Int ?? 0) == 1
                let req = min(br, large ? 3.0 : 4.5)
                minMargin = min(minMargin, nr - req)
                if nr < req * 0.98 {
                    fails.append(["combo": c.label, "key": k, "text": b["t"] ?? "", "without": br, "with": nr, "required": req,
                                  "fgWith": n["fg"] ?? "", "bgWith": n["bg"] ?? "", "fgWithout": b["fg"] ?? "", "bgWithout": b["bg"] ?? ""])
                }
            }
            worstByCombo[c.label] = minMargin
        }
        let rep: [String: Any] = ["textElements": base.count, "measured": measured, "excludedOverMediaOrClip": skipped,
                                  "coverage": coverage, "combos": combos.count, "failures": fails.count,
                                  "failureSample": Array(fails.prefix(60)), "minMarginByCombo": worstByCombo]
        print("== legibility \(name): \(measured) measured (\(Int(coverage * 100))% coverage) × \(combos.count) combos → \(fails.count) regressions")
        var seenKeys = Set<String>()
        for f in fails {
            let k = "\(f["key"]!)"
            if seenKeys.contains(k) || seenKeys.count >= 12 { continue }
            seenKeys.insert(k)
            let n = fails.filter { "\($0["key"]!)" == k }.count
            print("     \(f["combo"]!) ×\(n)  \"\(f["text"]!)\"  \(f["without"]!)→\(f["with"]!) (need \(f["required"]!))  with: \(f["fgWith"]!) on \(f["bgWith"]!)  | without: \(f["fgWithout"]!) on \(f["bgWithout"]!)")
        }
        return (fails.count, rep)
    }

    func runLegibility(full: Bool, filter: String?, gate gating: Bool) async throws -> [String: Any] {
        var out: [String: Any] = [:]
        let combos = legibilityCombos(full: full)
        for (name, path) in fixtureList(filter: filter) {
            let (nf, rep) = try await legibilityFixture(name: name, path: path, combos: combos)
            out[name] = rep
            if gating {
                gate("legibility/\(name)-never-worse-\(full ? "full" : "quick")", nf == 0, ["regressions": nf, "combos": combos.count])
                gate("legibility/\(name)-coverage>=75%", ((rep["coverage"] as? Double) ?? 0) >= 0.75, rep["coverage"] ?? 0)
            }
        }
        return out
    }

    func json(_ obj: Any) -> String {
        let d = try! JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
        return String(data: d, encoding: .utf8)!
    }

    /// Mock Safari App-Extension bridge. Runs in the Noir content world before standalone.js.
    func bridgeMock(config: [String: Any]) -> String {
        return #"""
        (function(){
          if (window.__noirHarness) return;
          var listeners = [];
          var CFG = \#(json(config));
          var H = window.__noirHarness = {
            sent: [],
            setConfig: function(c){ CFG = c; },
            deliver: function(msg){ listeners.forEach(function(fn){ try { fn({ name: "deliverMessageToListeners", message: msg }); } catch (_) {} }); }
          };
          function topHref(){ try { return window.top.location.href; } catch (_) { return location.href; } }
          window.safari = {
            self: { addEventListener: function(t, fn){ if (t === "message") listeners.push(fn); } },
            extension: {
              baseURI: "noir-ext://ext/",
              setContextMenuEventUserInfo: function(){},
              dispatchMessage: function(name, info){
                H.sent.push(name);
                var cb = info && info.callbackID;
                if (!cb) return;
                var resp = {};
                if (name === "getConfig") resp = { config: JSON.stringify(CFG) };
                else if (name === "fetch") {
                  var nf = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.noirFetch;
                  var deliver = function (r) { listeners.forEach(function(fn){ try { fn({ name: "response", message: { callbackID: cb, response: r } }); } catch (_) {} }); };
                  if (nf) { nf.postMessage({ url: info.url, mode: info.mode || "text" }).then(deliver, function () { deliver({ error: true, message: "fetch failed" }); }); return; }
                  resp = { error: true, message: "harness: network disabled" };
                }
                else if (name === "getActiveTabURL") resp = { rawURL: topHref() };
                else if (name === "getBrowserPrivateModeActive") resp = { result: false };
                setTimeout(function(){
                  listeners.forEach(function(fn){ try { fn({ name: "response", message: { callbackID: cb, response: resp } }); } catch (_) {} });
                }, 0);
              }
            }
          };
        })();
        """#
    }

    /// Page-world frame-timing recorder (first 3 s) + first-frame root colour probe.
    let frameRecorder = #"""
    (function(){
      var d = [], last = 0, t0 = performance.now();
      window.__noirHarnessFrames = d;
      function f(t){
        if (!window.__noirHarnessFirstFrame) {
          try { window.__noirHarnessFirstFrame = getComputedStyle(document.documentElement).backgroundColor; } catch (_) { window.__noirHarnessFirstFrame = "?"; }
        }
        if (last) d.push(t - last);
        last = t;
        if (t - t0 < 3000) requestAnimationFrame(f);
      }
      requestAnimationFrame(f);
    })();
    """#

    func disableOcclusionDetection(_ wv: WKWebView) {
        // WKWebView SPI: -_setWindowOcclusionDetectionEnabled:(BOOL). Without it an off-screen
        // window is treated as occluded and WebKit suspends requestAnimationFrame.
        let sel = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
        guard wv.responds(to: sel), let imp = class_getMethodImplementation(type(of: wv), sel) else { return }
        typealias Fn = @convention(c) (AnyObject, Selector, Bool) -> Void
        unsafeBitCast(imp, to: Fn.self)(wv, sel, false)
    }

    func newWebView(noir: Bool, config: [String: Any], width: CGFloat = 1280, height: CGFloat = 900) throws -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()
        let handler = ExtResourceHandler(root: extRoot)
        cfg.setURLSchemeHandler(handler, forURLScheme: Harness.extScheme)
        extHandler = handler
        let ucc = WKUserContentController()
        if noir { ucc.addScriptMessageHandler(NativeFetch(), contentWorld: noirWorld, name: "noirFetch") }
        if noir {
            // NOIR_STANDALONE=<file> swaps in a dev bundle (e.g. unstripped forensics) for probe sessions.
            let standalone = try read(ProcessInfo.processInfo.environment["NOIR_STANDALONE"] ?? (buildDir as NSString).appendingPathComponent("standalone.js"))
            let src = bridgeMock(config: config) + "\n;" + standalone
            ucc.addUserScript(WKUserScript(source: src, injectionTime: .atDocumentStart, forMainFrameOnly: false, in: noirWorld))
        }
        if noir {
            // Safari loads the bridge's web_accessible_resources fallback (<script src=safari-web-extension://…>)
            // even under a strict page CSP and on https pages; WebKit here blocks our noir-ext:// equivalent as mixed
            // content. Emulate the exemption: if prepaint left a pending src bridge script, run the bridge in the
            // page world now (its __noirMainBridgeLoaded guard prevents a double run where the real load works).
            let bridge = try read((buildDir as NSString).appendingPathComponent("noir-main-bridge.js"))
            // User scripts of different worlds have no guaranteed order: wait for prepaint's element if needed.
            let emu = "(function(){ function run(){ if (window.__noirMainBridgeLoaded) return;\n" + bridge + "\n}" +
                " function pending(){ return document.querySelector('script[data-noir-bridge][src]'); }" +
                " if (pending()) { run(); return; }" +
                " var mo = new MutationObserver(function(){ if (pending()) { mo.disconnect(); run(); } });" +
                " mo.observe(document, { childList: true, subtree: true });" +
                " document.addEventListener('DOMContentLoaded', function(){ mo.disconnect(); }, { once: true }); })();"
            ucc.addUserScript(WKUserScript(source: emu, injectionTime: .atDocumentStart, forMainFrameOnly: false, in: .page))
        }
        if captureDir != nil {
            let logCap = "(function(){var L=window.__noirCap=[];function push(k,a){try{if(L.length<200)L.push(k+': '+Array.prototype.map.call(a,function(x){try{return typeof x==='string'?x:(x&&x.stack)||JSON.stringify(x);}catch(_){return String(x);}}).join(' ').slice(0,400));}catch(_){}}" +
                "['error','warn'].forEach(function(k){var o=console[k];console[k]=function(){push(k,arguments);return o.apply(console,arguments);};});" +
                "addEventListener('error',function(e){push('uncaught',[e.message+' @'+(e.filename||'')+':'+(e.lineno||'')]);});" +
                "addEventListener('unhandledrejection',function(e){push('rejection',[String(e.reason&&e.reason.stack||e.reason)]);});" +
                "addEventListener('securitypolicyviolation',function(e){push('csp',[e.violatedDirective+' blocked '+(e.blockedURI||'inline')]);});})();"
            ucc.addUserScript(WKUserScript(source: logCap, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page))
        }
        ucc.addUserScript(WKUserScript(source: frameRecorder, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page))
        // Debug aid: NOIR_TRACE_JS=<file> injects a page-world document-start tracing script (probe runs only).
        if let tp = ProcessInfo.processInfo.environment["NOIR_TRACE_JS"], let t = try? read(tp) {
            ucc.addUserScript(WKUserScript(source: t, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page))
        }
        cfg.userContentController = ucc
        let wv = WKWebView(frame: NSRect(x: 0, y: 0, width: width, height: height), configuration: cfg)
        disableOcclusionDetection(wv)
        let n = NavWaiter()
        wv.navigationDelegate = n
        window.setContentSize(NSSize(width: width, height: height))
        window.contentView = wv
        webView = wv
        nav = n
        return wv
    }

    func load(html: String, base: String) async throws {
        guard let wv = webView, let n = nav else { return }
        wv.loadHTMLString(html, baseURL: URL(string: base)!)
        try await n.wait()
    }

    func sleep(_ ms: UInt64) async { try? await Task.sleep(nanoseconds: ms * 1_000_000) }

    /// Runs an async function body; the body MUST `return` a JSON string.
    func call(_ body: String, world: WKContentWorld) async throws -> [String: Any] {
        guard let wv = webView else { throw HarnessError.badResult("no webview") }
        let raw = try await wv.callAsyncJavaScript(body, arguments: [:], in: nil, contentWorld: world)
        guard let s = raw as? String, let d = s.data(using: .utf8),
              let obj = try JSONSerialization.jsonObject(with: d) as? [String: Any] else {
            throw HarnessError.badResult(String(describing: raw))
        }
        return obj
    }

    // MARK: - Probes

    /// Noir internals, read from the Noir content world.
    let internalsJS = #"""
    function lum(c){ var m = String(c||"").match(/rgba?\(([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\/\s]+([\d.]+))?/); if (!m) return null;
      if (m[4] !== undefined && +m[4] === 0) return null;
      var f = function(v){ v/=255; return v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4); };
      return +(0.2126*f(+m[1]) + 0.7152*f(+m[2]) + 0.0722*f(+m[3])).toFixed(4); }
    var styles = Array.prototype.slice.call(document.querySelectorAll("style.noir"));
    var active = styles.filter(function(s){ return !s.disabled && s.textContent && s.textContent.trim().length > 0; });
    var cs = window.__noirCoreState || null;
    var enh = window.__noirEnhance;
    var bodyBg = document.body ? getComputedStyle(document.body).backgroundColor : null;
    var rootBg = getComputedStyle(document.documentElement).backgroundColor;
    return JSON.stringify({
      coreActive: cs ? cs.active : null,
      coreThemeId: cs && cs.theme ? cs.theme.id : null,
      enhActive: !!(enh && enh.isActive && enh.isActive()),
      lifecycleHook: !!(window.__noirCoreLifecycle && typeof window.__noirCoreLifecycle.onState === "function"),
      noirStylesTotal: styles.length,
      noirStylesActive: active.length,
      shieldPresent: !!document.getElementById("noir-prepaint-shield"),
      enhStylePresent: !!document.querySelector("style[data-noir-enhance]"),
      nativeDarkFlag: document.documentElement.getAttribute("data-noir-native-dark"),
      bodyBg: bodyBg, rootBg: rootBg, bodyLum: lum(bodyBg), rootLum: lum(rootBg),
      bridgeMessages: window.__noirHarness ? window.__noirHarness.sent.slice(0, 40) : [],
      surfaceTagged: document.querySelectorAll("[data-noir-surface]").length,
      offscreenFrame: (function(){ try {
        var f = document.querySelector("#case-forms-iframe iframe"); if (!f) return null;
        var w = f.contentWindow, d = f.contentDocument, r = f.getBoundingClientRect();
        return { belowFold: r.top >= innerHeight, enhActive: !!(w.__noirEnhance && w.__noirEnhance.isActive()), shield: !!d.getElementById("noir-prepaint-shield") };
      } catch (_) { return null; } })(),
      helperScript: !!document.getElementById("noir-helper")
    });
    """#

    let framesJS = #"""
    var d = (window.__noirHarnessFrames || []).slice().sort(function(a,b){ return a-b; });
    var n = d.length;
    var p = function(q){ return n ? +d[Math.min(n-1, Math.floor(q*n))].toFixed(2) : null; };
    return JSON.stringify({ frames: n, medianMs: p(0.5), p95Ms: p(0.95), maxMs: n ? +d[n-1].toFixed(2) : null,
      over33ms: d.filter(function(x){ return x > 33.4; }).length, firstFrameRootBg: window.__noirHarnessFirstFrame || null });
    """#

    let diagJS = #"""
    function at(el){ return el ? Array.prototype.map.call(el.attributes, function(a){ return a.name; }).filter(function(n){ return n.indexOf("data-noir") === 0; }).join(",") : null; }
    var cr = window.__noirTortureRefs && window.__noirTortureRefs.closedRoot;
    var box = cr && cr.querySelector(".box");
    var inp = document.querySelector(".google-pill-input");
    var cssom = document.querySelector(".cssom-injected-box");
    return JSON.stringify({
      tSinceNavMs: Math.round(performance.now()),
      closedStyle: !!(cr && cr.querySelector("style[data-noir-enhance]")), closedBoxAttrs: at(box), closedBoxBg: box ? getComputedStyle(box).backgroundColor : null,
      pillInputAttrs: at(inp), pillInputBg: inp ? getComputedStyle(inp).backgroundColor : null,
      cssomAttrs: at(cssom), cssomBg: cssom ? getComputedStyle(cssom).backgroundColor : null,
      noirHelperHooked: CSSStyleSheet.prototype.insertRule.toString().indexOf("noir-style-update") >= 0
    });
    """#

    func graderBody() throws -> String {
        var g = try read((suiteDir as NSString).appendingPathComponent("noir-audit-grader.js"))
            .trimmingCharacters(in: .whitespacesAndNewlines)
        while g.hasSuffix(";") { g.removeLast() }
        return "const r = await " + g + ";\nreturn JSON.stringify(r);"
    }

    func gate(_ id: String, _ pass: Bool, _ detail: Any) {
        checks.append(["id": id, "status": pass ? "PASS" : "FAIL", "detail": detail])
        print("  [\(pass ? "PASS" : "FAIL")] \(id)")
    }

    // MARK: - Suites

    func runTorture(label: String, noir: Bool, theme: String, gated: Bool) async throws -> [String: Any] {
        let html = try read((suiteDir as NSString).appendingPathComponent("torture-test.html"))
        _ = try newWebView(noir: noir, config: config(theme: theme))
        try await load(html: html, base: "http://\(siteHost)/torture-test.html")
        await sleep(2200)
        let grade = try await call(try graderBody(), world: .page)
        let frames = try await call(framesJS, world: .page)
        var out: [String: Any] = ["grader": grade, "frames": frames]
        if noir {
            out["internals"] = try await call(internalsJS, world: noirWorld)
            out["extResourcesServed"] = extHandler?.served ?? []
        }
        let score = grade["score"] as? String ?? "?"
        print("== \(label): grader \(score)  frames=\(frames["frames"] ?? "?") p95=\(frames["p95Ms"] ?? "?")ms max=\(frames["maxMs"] ?? "?")ms")
        if let list = grade["checks"] as? [[String: Any]] {
            for c in list where (c["status"] as? String) != "PASS" {
                print("     FAIL \(c["id"] ?? "") — \(c["metrics"].map { json($0) } ?? "")")
            }
        }
        if noir, grade["allPassed"] as? Bool != true {
            // Capture state of the commonly racy fixtures in the SAME page, right after grading.
            out["failureDiag"] = try await call(diagJS, world: .page)
            print("     diag: \(json(out["failureDiag"]!))")
        }
        if gated {
            gate("\(label)/grader-all-pass", grade["allPassed"] as? Bool == true, score)
        }
        return out
    }

    /// CSS background-image product cutouts honour the transparent-image mode and are never photo-negatived.
    /// Dark SVG logos on a dark page: mono dark (incl. near-black navy via var()) → whole-mark lift; multi-colour
    /// marks → only their near-black parts lift; coloured marks and marks on their own light plate stay untouched.
    func runLogoGate() async throws -> [String: Any] {
        print("== SVG logos (logos fixture)")
        let path = (buildDir as NSString).appendingPathComponent("fixtures/logos.html")
        let html = try read(path)
        let js = #"""
        function f(id){ var e = document.getElementById(id); var c = getComputedStyle(e); return { fill: c.fill, filter: c.filter, lift: e.getAttribute("data-noir-svg-lift"), icon: e.getAttribute("data-noir-svg-icon") }; }
        return JSON.stringify({ navy: f("logo-navy"), multiText: f("multi-text"), multiIcon: f("multi-icon"), multiShade: f("multi-shade"),
          colour: f("logo-colour"), plateText: f("plate-text"), plate: f("logo-plate") });
        """#
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: html, base: "http://\(siteHost)/logos.html")
        await sleep(2200)
        let r = try await call(js, world: .page)
        func d(_ k: String) -> [String: Any] { (r[k] as? [String: Any]) ?? [:] }
        gate("svg-logo/near-black-navy-mono-lifted", (d("navy")["icon"] as? String) == "1", d("navy"))
        gate("svg-logo/multi-colour-wordmark-parts-lifted", (d("multiText")["lift"] as? String) == "1" && (d("multiText")["fill"] as? String) == "rgb(232, 232, 232)", d("multiText"))
        gate("svg-logo/multi-colour-brand-colours-kept", (d("multiIcon")["fill"] as? String) == "rgb(149, 191, 71)" && d("multiIcon")["lift"] is NSNull && (d("multiShade")["fill"] as? String) == "rgb(94, 142, 62)", [d("multiIcon"), d("multiShade")])
        gate("svg-logo/coloured-mark-untouched", d("colour")["icon"] is NSNull && (d("colour")["filter"] as? String) == "none", d("colour"))
        gate("svg-logo/mark-on-own-light-plate-untouched", d("plateText")["lift"] is NSNull && d("plate")["icon"] is NSNull, [d("plate"), d("plateText")])
        return r
    }

    func runBgCutouts() async throws -> [String: Any] {
        print("== background-image cutouts (ecommerce fixture): smart / studio-gray / original")
        let path = (buildDir as NSString).appendingPathComponent("fixtures/ecommerce.html")
        let html = try read(path)
        let js = #"""
        var els = Array.prototype.slice.call(document.querySelectorAll(".bgcut"));
        return JSON.stringify({ n: els.length, items: els.map(function (e) { var c = getComputedStyle(e);
          return { mat: e.getAttribute("data-noir-timg-bg"), kind: e.getAttribute("data-noir-timg-bg-kind"), pinned: e.getAttribute("data-noir-timg-bg-restore"),
                   coreInvertedShowing: c.backgroundImage.indexOf("data:image/svg+xml;base64") !== -1, bg: c.backgroundColor }; }) });
        """#
        var out: [String: Any] = [:]
        for mode in ["smart", "studio-gray", "original"] {
            let cfg = config(theme: "black", settings: ["themes": Harness.builtInThemes,
                "noirEnhancePrefs": ["defaultMode": mode, "perSite": [:], "antiSmear": false, "hdrLimit": true]])
            _ = try newWebView(noir: true, config: cfg, width: 1280, height: 3200)
            try await load(html: html, base: "http://\(siteHost)/ecommerce.html")
            await sleep(2200)
            let r = try await call(js, world: .page)
            out[mode] = r
            let items = (r["items"] as? [[String: Any]]) ?? []
            let noNegative = !items.isEmpty && items.allSatisfy { ($0["coreInvertedShowing"] as? Bool) == false }
            if mode == "original" {
                gate("bg-cutout/original-mode-no-mat-no-negative", noNegative && items.allSatisfy { $0["mat"] is NSNull || $0["mat"] == nil }, r)
            } else {
                gate("bg-cutout/\(mode)-mat-on-original-image", noNegative && items.count == 4 &&
                     items.allSatisfy { ($0["mat"] as? String) == "studio-gray" && ($0["bg"] as? String) == "rgb(216, 220, 226)" }, r)
            }
        }
        return out
    }

    func runLifecycle() async throws -> [String: Any] {
        print("== lifecycle (black theme): enable → disable → enable → theme reload → per-site disable")
        let html = try read((suiteDir as NSString).appendingPathComponent("torture-test.html"))
        _ = try newWebView(noir: true, config: config(theme: "black"))
        try await load(html: html, base: "http://\(siteHost)/torture-test.html")
        await sleep(2000)
        var out: [String: Any] = [:]

        let a = try await call(internalsJS, world: noirWorld)
        out["enabled"] = a
        gate("lifecycle/enable-core-active", a["coreActive"] as? Bool == true, a["coreActive"] ?? NSNull())
        gate("lifecycle/enable-enhance-active", a["enhActive"] as? Bool == true, a["enhActive"] ?? NSNull())
        gate("lifecycle/enable-shield-handed-off", a["shieldPresent"] as? Bool == false && a["enhStylePresent"] as? Bool == true,
             ["shield": a["shieldPresent"] ?? NSNull(), "enhStyle": a["enhStylePresent"] ?? NSNull()])
        gate("lifecycle/enable-root-dark", ((a["bodyLum"] as? Double) ?? 1) < 0.02, a["bodyBg"] ?? NSNull())

        func push(_ cfg: [String: Any]) async throws {
            _ = try await call("window.__noirHarness.setConfig(\(json(cfg))); window.__noirHarness.deliver({destination:'configManager',type:'configUpdated',ID:'harness'}); return '{}';", world: noirWorld)
        }

        try await push(config(theme: "black", enabled: "off", updatedAt: 2))
        await sleep(900)
        let b = try await call(internalsJS, world: noirWorld)
        out["disabled"] = b
        gate("lifecycle/disable-core-inactive", b["coreActive"] as? Bool == false, b["coreActive"] ?? NSNull())
        gate("lifecycle/disable-enhance-inactive", b["enhActive"] as? Bool == false, b["enhActive"] ?? NSNull())
        gate("lifecycle/disable-no-active-noir-styles", (b["noirStylesActive"] as? Int ?? -1) == 0 && b["enhStylePresent"] as? Bool == false && b["shieldPresent"] as? Bool == false,
             ["noirStylesActive": b["noirStylesActive"] ?? NSNull(), "enhStyle": b["enhStylePresent"] ?? NSNull(), "shield": b["shieldPresent"] ?? NSNull()])
        gate("lifecycle/disable-page-restored-light", ((b["bodyLum"] as? Double) ?? 0) > 0.8, b["bodyBg"] ?? NSNull())

        try await push(config(theme: "black", enabled: "on", updatedAt: 3))
        await sleep(1200)
        let c = try await call(internalsJS, world: noirWorld)
        out["reenabled"] = c
        gate("lifecycle/reenable-active", c["coreActive"] as? Bool == true && c["enhActive"] as? Bool == true, ["core": c["coreActive"] ?? NSNull(), "enh": c["enhActive"] ?? NSNull()])
        gate("lifecycle/reenable-root-dark", ((c["bodyLum"] as? Double) ?? 1) < 0.02, c["bodyBg"] ?? NSNull())

        try await push(config(theme: "gray", enabled: "on", updatedAt: 4))
        await sleep(1200)
        let d = try await call(internalsJS, world: noirWorld)
        out["themeReload"] = d
        gate("lifecycle/reload-theme-id-gray", d["coreThemeId"] as? String == "gray", d["coreThemeId"] ?? NSNull())
        let gl = (d["bodyLum"] as? Double) ?? 0
        gate("lifecycle/reload-gray-surface", gl > 0.03 && gl < 0.2, d["bodyBg"] ?? NSNull())

        // Per-site disable on a fresh load: Noir must never enable and must release the prepaint shield.
        _ = try newWebView(noir: true, config: config(theme: "black", sites: [siteHost: ["enabled": "off"]]))
        try await load(html: html, base: "http://\(siteHost)/torture-test.html")
        await sleep(2000)
        let e = try await call(internalsJS, world: noirWorld)
        out["perSiteDisabled"] = e
        gate("lifecycle/per-site-disable-inactive", e["coreActive"] as? Bool != true && e["enhActive"] as? Bool == false && (e["noirStylesActive"] as? Int ?? -1) == 0,
             ["core": e["coreActive"] ?? NSNull(), "enh": e["enhActive"] ?? NSNull(), "styles": e["noirStylesActive"] ?? NSNull()])
        gate("lifecycle/per-site-disable-shield-released", e["shieldPresent"] as? Bool == false && ((e["bodyLum"] as? Double) ?? 0) > 0.8,
             ["shield": e["shieldPresent"] ?? NSNull(), "bodyBg": e["bodyBg"] ?? NSNull()])
        return out
    }

    func runPopup() async throws -> [String: Any] {
        print("== popup: SafariExtensionViewUserScript.js + noir-diag-bar.js")
        let userScript = try read((buildDir as NSString).appendingPathComponent("SafariExtensionViewUserScript.js"))
        let diagBar = try read((buildDir as NSString).appendingPathComponent("noir-diag-bar.js"))
        _ = try newWebView(noir: false, config: [:], width: 370, height: 540)
        try await load(html: #"<!DOCTYPE html><html><body><div id="app"><div id="container" class="Mac"><main><section><div class="row">Noir</div></section><section class="footer"><div class="row">Open Noir App</div></section></main></div></div></body></html>"#,
                       base: "https://popup.local/")
        let mock = #"""
        window.__dispatched = [];
        window.webkit = { messageHandlers: { noir: { postMessage: function(msg) {
          window.__dispatched.push(msg);
          var cb = msg.userInfo && msg.userInfo.callbackID;
          var reply = function(resp){ setTimeout(function(){ safari.self._eventListeners.get("message")({ name: "response", message: { callbackID: cb, response: resp } }); }, 10); };
          if (msg.name === "getActiveTabURL" && cb) reply({ rawURL: "https://www.example.com/products" });
          else if (msg.name === "getConfig" && cb) reply({ config: JSON.stringify({ updatedAt: 1000, noirEnhancePrefs: { defaultMode: "studio-gray", perSite: {}, antiSmear: false, hdrLimit: true } }) });
        } } } };
        """#
        _ = try await call(mock + "\n" + userScript + "\n" + diagBar + "\nreturn '{}';", world: .page)
        await sleep(500)
        let r = try await call(#"""
          var bar = document.getElementById("noir-cutout-bar");
          var selSite = document.getElementById("noir-cutout-site");
          var selDef = document.getElementById("noir-cutout-default");
          var out = { barMounted: !!bar, siteSelect: !!selSite, defaultSelect: !!selDef };
          if (selSite && selDef) {
            out.rowSiteDisplay = selSite.parentElement.style.display;
            out.siteOptions = Array.prototype.map.call(selSite.options, function(o){ return o.value; });
            selSite.value = "white-mat"; selSite.dispatchEvent(new Event("change"));
            selDef.value = "halo"; selDef.dispatchEvent(new Event("change"));
            out.siteValue = selSite.value; out.defValue = selDef.value;
          }
          await new Promise(function(r){ setTimeout(r, 100); });
          out.dispatchedNames = window.__dispatched.map(function(d){ return d.name; });
          return JSON.stringify(out);
        """#, world: .page)
        print("   \(json(r))")
        gate("popup/diag-bar-mounted", r["barMounted"] as? Bool == true && r["siteSelect"] as? Bool == true, r["barMounted"] ?? NSNull())
        let names = r["dispatchedNames"] as? [String] ?? []
        gate("popup/config-roundtrip", names.contains("getConfig") && names.contains("saveConfig"), names)
        return r
    }

    /// Debug aid: `--probe file.js [theme]` loads the torture page with Noir and runs the probe's
    /// function body (which must return a JSON string) in the Noir world and in the page world.
    func runProbe(file: String, theme: String) async -> Int32 {
        do {
            let page = ProcessInfo.processInfo.environment["NOIR_PROBE_PAGE"] ?? (suiteDir as NSString).appendingPathComponent("torture-test.html")
            let html = try read(page)
            let repeats = Int(ProcessInfo.processInfo.environment["NOIR_PROBE_REPEAT"] ?? "1") ?? 1
            for _ in 0..<max(1, repeats) {
                let tall = ProcessInfo.processInfo.environment["NOIR_PROBE_TALL"] != nil
                _ = try newWebView(noir: true, config: config(theme: theme), width: 1280, height: tall ? 3200 : 900)
                if let pu = ProcessInfo.processInfo.environment["NOIR_PROBE_URL"], let u = URL(string: pu), let wv = webView, let n = nav {
                    wv.load(URLRequest(url: u, timeoutInterval: 25)); _ = try? await n.wait(); await sleep(UInt64(ProcessInfo.processInfo.environment["NOIR_PROBE_SETTLE_MS"] ?? "3000") ?? 3000)
                } else {
                    try await load(html: html, base: "http://\(siteHost)/torture-test.html")
                    await sleep(2200)
                }
                let body = try read(file)
                for (label, world) in [("noirWorld", noirWorld), ("pageWorld", WKContentWorld.page)] {
                    let r = try await call(body, world: world)
                    print("PROBE[\(label)]: \(json(r))")
                }
            }
            return 0
        } catch { print("PROBE ERROR: \(error)"); return 2 }
    }

    func runAll() async -> Int32 {
        do {
            print("Noir real-WebKit harness — build: \(buildDir)")
            print("suite: \(suiteDir)")
            report["control_noNoir"] = try await runTorture(label: "control (no Noir)", noir: false, theme: "black", gated: false)
            if let ctl = (report["control_noNoir"] as? [String: Any])?["grader"] as? [String: Any] {
                gate("control/grader-discriminates", ctl["allPassed"] as? Bool == false, ctl["score"] ?? "?")
            }
            var themes: [String: Any] = [:]
            for (id, gated) in [("black", true), ("defaultTheme", true), ("gray", true), ("sepia", false)] {
                themes[id] = try await runTorture(label: "theme=\(id)", noir: true, theme: id, gated: gated)
            }
            report["themes"] = themes
            // Sepia is a LIGHT Noir theme: the dark-mode grader thresholds do not apply. Gate what must hold:
            // the canvas stays light/sepia and noir-enhance applies zero dark-surface tags.
            if let sp = themes["sepia"] as? [String: Any], let si = sp["internals"] as? [String: Any] {
                let lum = (si["bodyLum"] as? Double) ?? 0
                gate("theme=sepia/light-canvas-no-dark-surfaces", lum > 0.7 && (si["surfaceTagged"] as? Int ?? -1) == 0,
                     ["bodyBg": si["bodyBg"] ?? NSNull(), "surfaceTagged": si["surfaceTagged"] ?? NSNull()])
            }
            // Light themes now theme closed shadow roots too (bridge tags → light-theme poles).
            do {
                let html = try read((suiteDir as NSString).appendingPathComponent("torture-test.html"))
                _ = try newWebView(noir: true, config: config(theme: "sepia"))
                try await load(html: html, base: "http://\(siteHost)/torture-test.html")
                await sleep(2200)
                let r = try await call(#"""
                  var cr = window.__noirTortureRefs && window.__noirTortureRefs.closedRoot; var b = cr && cr.querySelector(".box");
                  return JSON.stringify({ bg: b ? getComputedStyle(b).backgroundColor : null, color: b ? getComputedStyle(b).color : null });
                """#, world: .page)
                gate("theme=sepia/closed-shadow-themed", (r["bg"] as? String) == "rgb(246, 240, 228)", r)
            }
            // Race/flake detector: repeat the primary themes; every repetition must be all-pass.
            var stability: [String: Any] = [:]
            for id in ["black", "defaultTheme", "gray"] {
                var scores: [String] = []
                for rep in 1...3 {
                    let r = try await runTorture(label: "stability \(id) #\(rep)", noir: true, theme: id, gated: false)
                    scores.append(((r["grader"] as? [String: Any])?["score"] as? String) ?? "?")
                }
                stability[id] = scores
                gate("stability/\(id)-3x-all-pass", scores.allSatisfy { $0 == "11/11" }, scores)
            }
            report["stability"] = stability
            if let blk = themes["black"] as? [String: Any], let bi = blk["internals"] as? [String: Any],
               let of = bi["offscreenFrame"] as? [String: Any] {
                gate("subframe/offscreen-iframe-repaired-without-scroll",
                     of["belowFold"] as? Bool == true && of["enhActive"] as? Bool == true && of["shield"] as? Bool == false, of)
            }
            if let blk = themes["black"] as? [String: Any], let f = blk["frames"] as? [String: Any] {
                let n = f["frames"] as? Int ?? 0
                gate("perf/raf-fires-in-window", n >= 60, n)
            }
            report["bgCutouts"] = try await runBgCutouts()
            report["svgLogos"] = try await runLogoGate()
            report["legibilityQuick"] = try await runLegibility(full: false, filter: nil, gate: true)
            report["lifecycle"] = try await runLifecycle()
            report["popup"] = try await runPopup()
        } catch {
            print("HARNESS ERROR: \(error)")
            report["harnessError"] = "\(error)"
            writeReport()
            return 2
        }
        let failed = checks.filter { ($0["status"] as? String) != "PASS" }.count
        report["gates"] = checks
        report["summary"] = ["gatesPassed": checks.count - failed, "gatesTotal": checks.count]
        writeReport()
        print("==========================================================")
        print("WEBKIT SCORECARD: \(checks.count - failed)/\(checks.count) gates passed")
        print("==========================================================")
        return failed == 0 ? 0 : 1
    }

    func writeReport(name: String = "webkit_scorecard.json") {
        let dir = (buildDir as NSString).appendingPathComponent(".build")
        try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
        let path = (dir as NSString).appendingPathComponent(name)
        if let d = try? JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys]) {
            try? d.write(to: URL(fileURLWithPath: path))
            print("report: \(path)")
        }
    }
}

var args = CommandLine.arguments
var probeFile: String? = nil
var probeTheme = "black"
if let i = args.firstIndex(of: "--probe"), i + 1 < args.count {
    probeFile = args[i + 1]
    if i + 2 < args.count, !args[i + 2].hasPrefix("/") { probeTheme = args[i + 2]; args.remove(at: i + 2) }
    args.removeSubrange(i...(i + 1))
}
var dumpURL: String? = nil, dumpOut: String? = nil
if let i = args.firstIndex(of: "--dump-control"), i + 2 < args.count { dumpURL = args[i + 1]; dumpOut = args[i + 2]; args.removeSubrange(i...(i + 2)) }
var captureList: String? = nil, captureOut: String? = nil
if let i = args.firstIndex(of: "--capture"), i + 2 < args.count { captureList = args[i + 1]; captureOut = args[i + 2]; args.removeSubrange(i...(i + 2)) }
var pixelList: String? = nil
if let i = args.firstIndex(of: "--pixel"), i + 1 < args.count { pixelList = args[i + 1]; args.removeSubrange(i...(i + 1)) }
var liveList: String? = nil
if let i = args.firstIndex(of: "--live"), i + 1 < args.count { liveList = args[i + 1]; args.removeSubrange(i...(i + 1)) }
var legibilityMode: String? = nil
var legibilityFilter: String? = nil
if let i = args.firstIndex(of: "--legibility") {
    legibilityMode = (i + 1 < args.count && !args[i + 1].hasPrefix("/")) ? args[i + 1] : "full"
    var drop = [i]
    if i + 1 < args.count, !args[i + 1].hasPrefix("/") { drop.append(i + 1)
        if i + 2 < args.count, !args[i + 2].hasPrefix("/") { legibilityFilter = args[i + 2]; drop.append(i + 2) } }
    for d in drop.sorted(by: >) { args.remove(at: d) }
}
let buildDir = args.count > 1 ? args[1] : FileManager.default.currentDirectoryPath
let suiteDir = args.count > 2 ? args[2] : ((buildDir as NSString).deletingLastPathComponent as NSString).appendingPathComponent("Noir and Dark Reader")

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let globalTimeout: Double = (legibilityMode == "full" || liveList != nil || pixelList != nil || captureList != nil) ? 3600 : 900
DispatchQueue.main.asyncAfter(deadline: .now() + globalTimeout) {
    print("HARNESS ERROR: global timeout (\(Int(globalTimeout)) s)")
    exit(2)
}
Task { @MainActor in
    let h = Harness(buildDir: buildDir, suiteDir: suiteDir)
    let code: Int32
    if let du = dumpURL, let dout = dumpOut, let u = URL(string: du) {
        do {
            let recs = try await h.measureURL(u, noir: false, config: [:])
            let d = try JSONSerialization.data(withJSONObject: recs, options: [.sortedKeys])
            try d.write(to: URL(fileURLWithPath: dout)); print("dumped \(recs.count) records → \(dout)"); code = 0
        } catch { print("HARNESS ERROR: \(error)"); code = 2 }
    }
    else if let pf = probeFile { code = await h.runProbe(file: pf, theme: probeTheme) }
    else if let cl = captureList, let co = captureOut {
        do { _ = try await h.runCapture(listFile: cl, outDir: co); code = 0 }
        catch { print("HARNESS ERROR: \(error)"); code = 2 }
    }
    else if let pl = pixelList {
        do { h.report["pixel"] = try await h.runPixel(listFile: pl); h.writeReport(name: "pixel_report.json"); code = 0 }
        catch { print("HARNESS ERROR: \(error)"); code = 2 }
    }
    else if let ll = liveList {
        do { h.report["live"] = try await h.runLive(listFile: ll); h.writeReport(name: "live_report.json"); code = 0 }
        catch { print("HARNESS ERROR: \(error)"); code = 2 }
    }
    else if let lm = legibilityMode {
        do {
            h.report["legibility"] = try await h.runLegibility(full: lm == "full", filter: legibilityFilter, gate: true)
            let failed = h.checks.filter { ($0["status"] as? String) != "PASS" }.count
            h.report["gates"] = h.checks
            h.writeReport(name: "legibility_report.json")
            print("LEGIBILITY: \(h.checks.count - failed)/\(h.checks.count) gates passed")
            code = failed == 0 ? 0 : 1
        } catch { print("HARNESS ERROR: \(error)"); code = 2 }
    } else { code = await h.runAll() }
    exit(code)
}
app.run()
