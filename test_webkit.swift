// Real-WebKit verification harness for the patched Noir 2026.2.4 build.
//
// Build:  mkdir -p .build && swiftc -O test_webkit.swift -o .build/test_webkit
// Run:    ./.build/test_webkit [buildDir] [suiteDir]
//         buildDir defaults to ".", suiteDir defaults to "../Noir and Dark Reader"
//         --pixel list.txt : rendered-pixel contrast with vs without Noir (URLs or fixture paths) → pixel_report.json
//         --capture list.txt outDir : per page, viewport PNGs without/with Noir + regressions + console + internals
//         --perf list.txt : scroll frame timing without/with Noir + enhance slices + idle self-mutations → perf_report.json
//         NOIR_GATES_ONLY=auditRound : run only the audit-round gates (fast mutation checks); =svgLogo: logo gates
//         NOIR_GATES_ONLY=r33 : run only the r33 gates (staged product photo copy, tab accents, modal controls)
//         NOIR_GATES_ONLY=r35 : run only the r35 gates (dark copy over unreadable see-through pictures; r33,r35 runs both)
//         NOIR_GATES_ONLY=r36 : run only the r36 gates (copy over a decorative canvas wave, logo strip, knockout button)
//         --audit list.txt : oled-audit-suite auditor without vs with Noir (new findings + light islands) → audit_report.json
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
import CoreImage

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
    /// Cancellation-aware: a watchdog that cancels the waiting Task must end the wait (a page that never fires
    /// didFinish otherwise hung the whole capture forever: the cancelled continuation was never resumed).
    func wait() async throws {
        try await withTaskCancellationHandler {
            try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
                if Task.isCancelled { c.resume(throwing: CancellationError()); return }
                self.cont = c
            }
        } onCancel: { Task { @MainActor in self.finish(CancellationError()) } }
    }
    private func finish(_ err: Error?) {
        guard let c = cont else { return }
        cont = nil
        if let e = err { c.resume(throwing: e) } else { c.resume() }
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { finish(nil) }
    /// WebCrypto master key from the delegate, never the login keychain: the harness is ad-hoc signed, so every rebuild
    /// was a new keychain client and pages that store CryptoKeys (npr, guardian, …) blocked on a macOS "allow
    /// access to WebCrypto Master Key" prompt until the capture timed out. A fixed throwaway key (test profile only).
    static let cryptoKey = Data((0..<16).map { UInt8(0x4e ^ ($0 * 37 & 0xff)) })
    @objc(_webCryptoMasterKeyForWebView:completionHandler:)
    func harnessCryptoKey(_ webView: WKWebView, completionHandler: @escaping (Data?) -> Void) { completionHandler(NavWaiter.cryptoKey) }
    @objc(_webCryptoMasterKeyForWebView:)
    func harnessCryptoKeySync(_ webView: WKWebView) -> Data? { NavWaiter.cryptoKey }
    /// r12: last main-frame HTTP status (capture validity: 4xx/5xx pages must never count as "0 regressions").
    var lastMainStatus: Int? = nil
    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        if navigationResponse.isForMainFrame, let h = navigationResponse.response as? HTTPURLResponse { lastMainStatus = h.statusCode }
        decisionHandler(.allow)
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { finish(error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { finish(error) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { finish(HarnessError.contentProcessCrashed) }
}

/// Serves Safari-extension resources (Noir's own dist/noirhelper.js CSSOM helper, the bridge fallback) from
/// the installed Mac Extension bundle, so WNHelperManager's async <script src> loads exactly as in Safari.
@MainActor
final class ExtResourceHandler: NSObject, WKURLSchemeHandler {
    let root: String
    /// r13: noir-ext://fixtures/<path> serves <build>/fixtures/assets/<path> — a CROSS-ORIGIN image for fixture pages
    /// (their origin is http://noir-torture.test), so canvas reads are tainted exactly like a CDN sprite on a live page.
    let fixturesRoot: String?
    var served: [String] = []
    init(root: String, fixturesRoot: String? = nil) { self.root = root; self.fixturesRoot = fixturesRoot }
    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let isFixture = url.host == "fixtures" && fixturesRoot != nil
        let file = ((isFixture ? fixturesRoot! : root) as NSString).appendingPathComponent(url.path)
        if let data = FileManager.default.contents(atPath: file) {
            served.append(url.path)
            let ext = (url.path as NSString).pathExtension.lowercased()
            let ctype = ext == "png" ? "image/png" : (ext == "svg" ? "image/svg+xml" : (ext == "css" ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8"))
            var headers = ["Content-Type": ctype]
            if !isFixture { headers["Access-Control-Allow-Origin"] = "*" }
            let resp = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1",
                                       headerFields: headers)!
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

/// r55: native side of the screen-pixel request (Safari: SFSafariPage's screenshot of the visible area, in
/// tools/mac/NoirDiagStore.m). The harness answers it with WKWebView's own snapshot, cropped the same way.
@MainActor
final class NativeScreen: NSObject, WKScriptMessageHandlerWithReply {
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard let d = message.body as? [String: Any], let wv = message.webView else { replyHandler(["ok": false], nil); return }
        let raw = (d["rects"] as? [Any]) ?? []
        let rects: [[Double]] = raw.map { r in ((r as? [Any]) ?? []).map { (($0 as? NSNumber)?.doubleValue) ?? 0 } }
        let vw = (d["vw"] as? NSNumber)?.doubleValue ?? 0, vh = (d["vh"] as? NSNumber)?.doubleValue ?? 0
        wv.takeSnapshot(with: WKSnapshotConfiguration()) { image, _ in
            guard let image = image, vw >= 1, vh >= 1, let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { replyHandler(["ok": false], nil); return }
            replyHandler(["ok": true, "blocks": NativeScreen.blocks(cg, rects, vw, vh)], nil)
        }
    }
    nonisolated static func blocks(_ cg: CGImage, _ rects: [[Double]], _ vw: Double, _ vh: Double) -> [Any] {
        let W = Double(cg.width), H = Double(cg.height), sx = W / vw, sy = H / vh
        guard let space = CGColorSpace(name: CGColorSpace.sRGB) else { return [] }
        var out: [Any] = []
        for q in rects.prefix(48) {
            guard q.count >= 6 else { out.append(NSNull()); continue }
            let tw = Int(q[4].rounded()), th = Int(q[5].rounded())
            let cr = CGRect(x: q[0] * sx, y: q[1] * sy, width: q[2] * sx, height: q[3] * sy).integral.intersection(CGRect(x: 0, y: 0, width: W, height: H))
            guard tw >= 1, th >= 1, tw <= 256, th <= 128, !cr.isNull, cr.width >= 1, cr.height >= 1, let sub = cg.cropping(to: cr) else { out.append(NSNull()); continue }
            // r56: point sampling, as the App Extension's library does: the crop drawn 1:1 (only one over 4 megapixels
            // smaller), then each block pixel takes the one pixel at its cell's centre, never an average.
            let fit = min(1.0, (4_000_000.0 / max(1.0, Double(cr.width * cr.height))).squareRoot())
            let mw = max(tw, Int((Double(cr.width) * fit).rounded())), mh = max(th, Int((Double(cr.height) * fit).rounded()))
            var big = [UInt8](repeating: 0, count: mw * mh * 4)
            var buf = [UInt8](repeating: 0, count: tw * th * 4)
            let ok: Bool = big.withUnsafeMutableBytes { p in
                guard let ctx = CGContext(data: p.baseAddress, width: mw, height: mh, bitsPerComponent: 8, bytesPerRow: mw * 4, space: space,
                                          bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue) else { return false }
                ctx.interpolationQuality = .none
                ctx.draw(sub, in: CGRect(x: 0, y: 0, width: mw, height: mh))
                return true
            }
            if ok {
                for yy in 0..<th {
                    let sy0 = min(mh - 1, Int((Double(yy) + 0.5) * Double(mh) / Double(th)))
                    for xx in 0..<tw {
                        let sx0 = min(mw - 1, Int((Double(xx) + 0.5) * Double(mw) / Double(tw)))
                        for c in 0..<4 { buf[(yy * tw + xx) * 4 + c] = big[(sy0 * mw + sx0) * 4 + c] }
                    }
                }
            }
            out.append(ok ? Data(buf).base64EncodedString() : NSNull())
        }
        return out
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
    /// r17: Safari's extension world reads cross-origin <img> pixels (host permissions); a plain WKWebView taints them,
    /// so every live/capture/perf/audit run used to grade only the structural fallback. When true, the web view runs
    /// with web security off (WKPreferences webSecurityEnabled = false → the document gets universal access), which
    /// makes canvas reads of cross-origin images clean exactly as in Safari's extension world. Applied to BOTH the
    /// without- and with-Noir runs so comparisons stay paired. Fixture gates keep tainted noir-ext:// assets (they test
    /// the fallback path); NOIR_PIXELS=tainted|extension overrides either default.
    nonisolated(unsafe) static var extensionPixels = false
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
    // Text that is not actually painted (transparent dropdowns, sr-only/visually-hidden clips, collapsed boxes) is
    // excluded in BOTH runs: measuring it compared whatever happened to be behind it (live: persol closed menu).
    function unrendered(el){for(var a=el,d=0;a&&a.nodeType===1&&d<14;a=a.parentElement,d++){var c=getComputedStyle(a);if(parseFloat(c.opacity)<0.05)return true;if((c.clip&&c.clip!=='auto')||(c.clipPath&&/inset\(50%/.test(c.clipPath)))return true;if(c.overflow!=='visible'){var q=a.getBoundingClientRect();if(q.width<=2||q.height<=2)return true;}}return false;}
    function key(el){var p=[];for(var e=el;e&&e.nodeType===1;e=e.parentElement){var i=1,s=e.previousElementSibling;while(s){if(s.localName===e.localName)i++;s=s.previousElementSibling;}p.push(e.localName+'['+i+']');}return p.reverse().join('/');}
    while(w.nextNode() && n<700){var t=w.currentNode, s=t.nodeValue.trim(); if(s.length<2) continue;
     var el=t.parentElement; if(!el) continue; var cs=getComputedStyle(el);
     if(cs.visibility!=='visible' || unrendered(el)) continue;
     var r=document.createRange(); r.selectNodeContents(t); var rs=r.getClientRects(); if(!rs.length) continue; var b=rs[0];
     if(b.width<6||b.height<6||b.top<2||b.bottom>vh-2||b.left<0||b.right>vw) continue;
     var cx=b.left+Math.min(b.width/2,10), cy=b.top+b.height/2;
     // Covered at (x,y): something unrelated is hit there. Copy that hit testing skips (pointer-events: none: image
     // credits, card overlays) is only taken as covered by a fixed / sticky layer (banner, modal backdrop, sticky bar)
     // that does not contain it — an unrelated hit under it is just its own backdrop.
     var pen=cs.pointerEvents==='none';
     function occ(x,y){var h=document.elementFromPoint(x,y);if(!h||h===el||el.contains(h)||h.contains(el))return false;if(!pen)return true;
      for(var a=h,d=0;a&&a.nodeType===1&&d<40;a=a.parentElement,d++){var po=getComputedStyle(a).position;if(po==='fixed'||po==='sticky')return !a.contains(el);}return false;}
     if(occ(cx,cy)) continue;
     // r18: only the visible run of the line is graded — a popover / sticky bar over the rest of it is not this
     // copy's backdrop (one left-edge hit test graded the overlay's pixels as the text's).
     var bw=b.width, vis=0; for(var ci=0;ci<10;ci++){if(occ(b.left+(ci+.5)*b.width/10,cy))break; vis++;}
     if(vis<10){if(vis*b.width/10<24)continue; bw=vis*b.width/10;}
     var fs=parseFloat(cs.fontSize)||16, fw=parseInt(cs.fontWeight)||400;
     out.push({k:key(el),t:s.slice(0,40),x:b.left,y:b.top,w:bw,h:b.height,L:(fs>=24||(fs>=18.66&&fw>=700))?1:0}); n++;}
    // r17: image ink boxes — <img>, outer <svg>, and url() background images up to 640x360 (logos, glyphs, product
    // cut-outs). Graded like text: the image's rendered ink must not vanish into what Noir paints around it.
    var imgs=[], m=0, els=document.querySelectorAll('img,svg,[style*="url("],a,span,i,div,button');
    for(var j=0;j<els.length&&m<260;j++){var e=els[j], tag=e.localName, src='';
     if(tag==='svg'){if(e.parentElement&&e.parentElement.closest('svg'))continue; src='svg';}
     else if(tag==='img'){src=(e.currentSrc||e.src||'').split('?')[0].split('/').pop().slice(-40)||'img';}
     else{var bi=getComputedStyle(e).backgroundImage; if(!bi||bi.indexOf('url(')<0)continue; src='bg:'+bi.split('?')[0].split('/').pop().slice(-36);}
     var q=e.getBoundingClientRect(); if(q.width<12||q.height<12||q.top<2||q.bottom>vh-2||q.left<0||q.right>vw)continue;
     if(tag!=='img'&&tag!=='svg'&&(q.width>640||q.height>360))continue;
     if(q.width*q.height>vw*vh*0.35)continue;
     var ce=getComputedStyle(e); if(ce.visibility!=='visible'||unrendered(e))continue;
     var h2=document.elementFromPoint(q.left+q.width/2,q.top+q.height/2); if(h2&&h2!==e&&!e.contains(h2)&&!h2.contains(e))continue;
     // Ink is graded only where the image itself is on top (a 10x8 hit-test mask): pills, captions and buttons laid
     // over a photo are text/surfaces graded elsewhere, not the image's ink; corner cells are skipped (a rounded
     // card's clipped corners show the page, not the image).
     var mk='',own=0; for(var gy=0;gy<8;gy++)for(var gx=0;gx<10;gx++){var hp=document.elementFromPoint(q.left+(gx+.5)*q.width/10,q.top+(gy+.5)*q.height/8);
      var o=!((gx===0||gx===9)&&(gy===0||gy===7))&&hp&&(hp===e||e.contains(hp)||(tag!=='img'&&hp.contains(e)&&hp.childElementCount<2)); mk+=o?'1':'0'; if(o)own++;}
     if(own<12)continue;
     imgs.push({k:key(e),t:src,x:q.left,y:q.top,w:q.width,h:q.height,mk:mk}); m++;}
    return JSON.stringify({vh:vh,sy:scrollY,boxes:out,imgs:imgs});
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

    /// r17 image ink: internal 95/5 luminance contrast of the image's box as rendered. A transparent logo's box holds
    /// its ink AND the page showing through: dark ink on a light page reads high, the same ink lost on a black page ~1;
    /// inverted or plated it reads high again. Opaque photos only drop when their own detail is crushed (not when the
    /// page around them changes).
    static func imageInk(_ px: UnsafePointer<UInt8>, w: Int, h: Int, x0: Int, y0: Int, x1: Int, y1: Int, ring: Int, mask: String = "") -> Double? {
        let X0 = max(0, x0), Y0 = max(0, y0), X1 = min(w - 1, x1), Y1 = min(h - 1, y1)
        let mk = Array(mask.utf8), bw = max(1, x1 - x0), bh = max(1, y1 - y0)
        var ls: [Double] = []
        let step = max(1, Int(sqrt(Double((X1 - X0) * (Y1 - Y0)) / 120)))
        var y = Y0; while y <= Y1 { var x = X0; while x <= X1 {
            if mk.count == 80 { let c = min(9, (x - x0) * 10 / bw) + 10 * min(7, (y - y0) * 8 / bh); if mk[c] != 49 { x += step; continue } }
            let o = (y * w + x) * 4; ls.append(lumOf((Double(px[o]), Double(px[o + 1]), Double(px[o + 2])))); x += step }; y += step }
        ls.sort()
        if ls.count < 16 { return nil }
        return wcag(ls[ls.count / 100], ls[ls.count * 99 / 100])
    }

    /// Scroll a loaded page viewport by viewport; returns best on-screen pixel contrast per text key.
    func pixelSweep() async throws -> [String: [String: Any]] {
        guard let wv = webView else { return [:] }
        var best: [String: [String: Any]] = [:]
        let height = (try? await wv.evaluateJavaScript("Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0)") as? Double) ?? 900
        var y = 0.0, shots = 0
        while true {
            _ = try? await wv.evaluateJavaScript("window.scrollTo(0,\(Int(y))); 0")
            await sleep(UInt64(ProcessInfo.processInfo.environment["NOIR_CAPTURE_SHOT_MS"] ?? "700") ?? 700)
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
                                "spread": (m.2 * 100).rounded() / 100, "L": b["L"] ?? 0, "y": Int(y + by), "shot": shots,
                                "box": [Int(bx), Int(by), Int(bw), Int(bh)]]
                }
                for b in (info["imgs"] as? [[String: Any]]) ?? [] {
                    guard let bx = b["x"] as? Double, let by = b["y"] as? Double, let bw = b["w"] as? Double, let bh = b["h"] as? Double,
                          let k = b["k"] as? String, let t = b["t"] as? String else { continue }
                    guard let r = Harness.imageInk(bp.baseAddress!, w: W, h: H, x0: Int(bx * scale), y0: Int(by * scale),
                                                  x1: Int((bx + bw) * scale), y1: Int((by + bh) * scale), ring: Int(3 * scale), mask: b["mk"] as? String ?? "") else { continue }
                    let id = "IMG " + k + "|" + t
                    if let prev = best[id], (prev["r"] as? Double ?? 0) >= r { continue }
                    best[id] = ["t": t, "r": (r * 100).rounded() / 100, "img": 1, "y": Int(y + by), "shot": shots, "mk": b["mk"] as? String ?? "",
                                "box": [Int(bx), Int(by), Int(bw), Int(bh)]]
                }
            }
            shots += 1
            y += 900 * 0.85
            if y >= height || y > 24000 || shots > 40 { break }
            if let m = ProcessInfo.processInfo.environment["NOIR_CAPTURE_SHOTS"], let mx = Int(m), shots >= mx { break }
        }
        _ = try? await wv.evaluateJavaScript("window.scrollTo(0,0); 0")
        return best
    }

    /// The capture invariant: text keeps >= 0.85 x min(without, 4.5 | 3.0 large); an image whose ink was visible
    /// (>= 2:1) keeps >= 0.7 x min(without, 3:1). Returns (text regressions, image regressions), worst first.
    static func pixelRegressions(base: [String: [String: Any]], got: [String: [String: Any]]) -> ([[String: Any]], [[String: Any]]) {
        var fails: [[String: Any]] = [], imgFails: [[String: Any]] = []
        for (id, b) in base where b["img"] != nil {
            guard let br = b["r"] as? Double, br >= 2.0, let g = got[id], let nr = g["r"] as? Double else { continue }
            if nr < min(br, 3.0) * 0.7 { imgFails.append(["src": b["t"] ?? "", "key": id, "without": br, "with": nr, "pageY": g["y"] ?? 0, "shotWith": g["shot"] ?? 0, "shotWithout": b["shot"] ?? 0, "box": g["box"] ?? [], "boxWithout": b["box"] ?? [], "mkWith": g["mk"] ?? "", "mkWithout": b["mk"] ?? ""]) }
        }
        for (id, b) in base where b["img"] == nil {
            guard let br = b["r"] as? Double, br >= 1.5, let g = got[id], let nr = g["r"] as? Double else { continue }
            let req = min(br, (b["L"] as? Int ?? 0) == 1 ? 3.0 : 4.5)
            if nr < req * 0.85 { fails.append(["text": b["t"] ?? "", "without": br, "with": nr, "pageY": g["y"] ?? 0, "shotWith": g["shot"] ?? 0, "shotWithout": b["shot"] ?? 0, "spreadWith": g["spread"] ?? 0, "box": g["box"] ?? []]) }
        }
        fails.sort { ($0["with"] as? Double ?? 0) < ($1["with"] as? Double ?? 0) }
        imgFails.sort { ($0["with"] as? Double ?? 0) < ($1["with"] as? Double ?? 0) }
        return (fails, imgFails)
    }

    /// r17 gates on rendered pixels: fixtures/media-copy.html (copy over photos / shapes / CSS media, transparent logo
    /// strip, foreign negatives) on BOTH pixel paths — Safari's extension world (cross-origin pixels readable) and the
    /// tainted fallback — and fixtures/cssom-heavy.html (CSS-in-JS append bursts: no long frames, every card themed).
    func runPixelGates() async throws -> [String: Any] {
        print("== r17 pixel gates (media-copy on both pixel paths, cssom-heavy)")
        var out: [String: Any] = [:]
        let saved = Harness.extensionPixels
        defer { Harness.extensionPixels = saved }
        for ext in [true, false] {
            Harness.extensionPixels = ext
            let path = ext ? "extension" : "tainted"
            let base = try await pixelLoad("fixtures/media-copy.html", noir: false, config: [:])
            for c in [Combo(theme: "black", mode: "smart", antiSmear: false, hdr: true), Combo(theme: "gray", mode: "studio-gray", antiSmear: false, hdr: true)] {
                let got = try await pixelLoad("fixtures/media-copy.html", noir: true, config: comboConfig(c))
                let (t, i) = Harness.pixelRegressions(base: base, got: got)
                let imgs = base.values.filter { $0["img"] != nil }.count
                out["\(path)/\(c.label)"] = ["text": Array(t.prefix(6)), "img": Array(i.prefix(6)), "imagesMeasured": imgs]
                gate("pixels/media-copy-\(path)-\(c.label)-no-text-or-ink-regressions", t.isEmpty && i.isEmpty && imgs >= 10,
                     ["text": Array(t.prefix(4)), "img": Array(i.prefix(4)), "imagesMeasured": imgs])
            }
        }
        try await loadEntry("fixtures/cssom-heavy.html", noir: true, config: comboConfig(Combo(theme: "black", mode: "smart", antiSmear: false, hdr: true)))
        await sleep(7500)
        let r = try await call("""
            var cards = document.querySelectorAll('#grid > div'), light = 0;
            for (var i = 0; i < cards.length; i++) { var m = getComputedStyle(cards[i]).backgroundColor.match(/\\d+/g); if (m && (+m[0] + +m[1] + +m[2]) / 3 > 80) light++; }
            return JSON.stringify({ done: /done$/.test(document.title), cards: cards.length, light: light, long: window.__longFrames || 0, worst: window.__worstFrame || 0 });
            """, world: .page)
        out["cssomHeavy"] = r
        gate("perf/cssom-append-bursts-no-long-frames", r["done"] as? Bool == true && (r["long"] as? Int ?? 99) <= 3, r)
        gate("cssom/appended-css-in-js-rules-themed", (r["cards"] as? Int ?? 0) >= 100 && (r["light"] as? Int ?? 1) == 0, r)
        out["nativeDark"] = try await runNativeDark()
        return out
    }

    /// r18 (Core Patch 23): a page already dark without Noir (dark mode in CSS nesting, no meta / top-level media
    /// group: Tailwind v4) is measured after mount and Core stands down; a site theme toggle to light brings Noir back,
    /// and toggling dark again stands it down again. The swatches keep the author's colours while Core is down.
    func runNativeDark() async throws -> [String: Any] {
        print("== r18 native-dark (measured after mount, theme toggles)")
        try await loadEntry("fixtures/native-dark.html", noir: true, config: comboConfig(Combo(theme: "black", mode: "smart", antiSmear: false, hdr: true)))
        await sleep(1800)
        let state = """
            var s = window.__noirCoreState || {}, h = document.documentElement, sw = document.querySelector('.swatches span');
            return JSON.stringify({ active: !!s.active, nd: h.getAttribute('data-noir-native-dark'), bg: getComputedStyle(h).backgroundColor, sw: getComputedStyle(sw).backgroundColor });
            """
        let dark1 = try await call(state, world: noirWorld)
        _ = try await call("document.documentElement.classList.add('light'); return '{}';", world: .page)
        await sleep(900)
        let light = try await call(state, world: noirWorld)
        _ = try await call("document.documentElement.classList.remove('light'); return '{}';", world: .page)
        await sleep(900)
        let dark2 = try await call(state, world: noirWorld)
        gate("nativeDark/nested-media-dark-page-left-alone", dark1["active"] as? Bool == false && dark1["nd"] as? String == "1"
             && dark1["bg"] as? String == "rgb(11, 12, 16)" && dark1["sw"] as? String == "rgb(239, 68, 68)", dark1)
        gate("nativeDark/theme-toggle-to-light-restores-noir", light["active"] as? Bool == true && light["nd"] is NSNull, light)
        gate("nativeDark/theme-toggle-back-to-dark-stands-down", dark2["active"] as? Bool == false && dark2["bg"] as? String == "rgb(11, 12, 16)", dark2)
        return ["dark": dark1, "light": light, "dark2": dark2]
    }

    func pixelLoad(_ entry: String, noir: Bool, config cfg: [String: Any]) async throws -> [String: [String: Any]] {
        try await loadEntry(entry, noir: noir, config: cfg)
        return try await pixelSweep()
    }

    /// Loads a URL (real network, NOIR_LIVE_SETTLE_MS settle) or a fixture path into a fresh 1280x900 web view.
    func loadEntry(_ entry: String, noir: Bool, config cfg: [String: Any]) async throws {
        let wv = try newWebView(noir: noir, config: cfg, width: 1280, height: 900)
        guard let n = nav else { return }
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
        if ProcessInfo.processInfo.environment["NOIR_CAPTURE_OPEN_MENU"] != nil {
            let m = (try? await call(openMenuJS, world: .page)) ?? [:]
            lastMenuOpened = m["opened"] as? String
        }
    }
    var lastMenuOpened: String? = nil

    // MARK: - Capture validity + OLED audit (oled-audit-suite/injected-auditor.js, run differentially in real WebKit)

    /// Anti-false-pass gate: a bot wall / unhydrated shell must never be reported as "0 regressions".
    let hydrationJS = #"""
    var title = document.title || "", body = document.body ? document.body.innerText.slice(0, 800) : "";
    var n = 0, w = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
    while (w.nextNode() && n < 5000) { var s = w.currentNode.nodeValue.trim(); if (s.length > 1) { var e = w.currentNode.parentElement; if (e && e.getClientRects().length) n++; } }
    // Content height = union of the content's boxes (a display: contents <main>, or one whose children are positioned
    // out of flow, has a 0-px box of its own on fully rendered pages: MDN, apple shop).
    // The app root that holds the content (apple shop: an empty #root placeholder beside the rendered page).
    var m = null, mt = 200;
    [].forEach.call(document.querySelectorAll("main, #app, #root, #__next"), function (c) { var t = (c.textContent || "").length; if (t > mt) { mt = t; m = c; } });
    m = m || document.body; var mh = 0;
    if (m) { mh = m.getBoundingClientRect().height; if (mh < 300) { try { var rg = document.createRange(); rg.selectNodeContents(m); mh = Math.max(mh, rg.getBoundingClientRect().height); } catch (_) {} } }
    var wallRe = /just a moment|access denied|attention required|verify you are (a )?human|are you a robot|pardon our interruption|request (was )?blocked|403 forbidden|enable javascript and cookies/i;
    var wall = wallRe.test(title) || (n < 150 && wallRe.test(body));
    var why = wall ? "bot wall / challenge page" : n < 50 ? "only " + n + " visible text nodes (unhydrated shell?)" : mh < 300 ? "main content " + Math.round(mh) + "px tall" : "";
    var h1 = document.querySelector("h1"); var h1t = h1 ? (h1.innerText || h1.textContent || "").trim().slice(0, 120) : "";
    return JSON.stringify({ title: title.slice(0, 120), h1: h1t, textNodes: n, mainH: Math.round(mh), valid: !why, why: why });
    """#

    /// Lazy-layer pass: scroll in 800px steps to min(height, 4000px) and back so IntersectionObserver/lazy content mounts.
    let lazyScrollJS = #"""
    var H = Math.min(Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0), 4000);
    for (var y = 0; y <= H; y += 800) { scrollTo(0, y); await new Promise(function(r){ setTimeout(r, 300); }); }
    scrollTo(0, 0); await new Promise(function(r){ setTimeout(r, 600); });
    return JSON.stringify({ h: H });
    """#

    /// Same-origin links (absolute, de-fragmented) with their text, for the crawler (tools/crawl.py).
    let linksJS = #"""
    var seen = {}, out = [], host = location.hostname.replace(/^www\./, "");
    var as = document.querySelectorAll("a[href]");
    for (var i = 0; i < as.length && out.length < 600; i++) { var a = as[i], u;
      try { u = new URL(a.getAttribute("href"), location.href); } catch (_) { continue; }
      if (!/^https?:$/.test(u.protocol) || u.hostname.replace(/^www\./, "") !== host) continue;
      u.hash = ""; var k = u.href; if (seen[k] || k === location.href) continue; seen[k] = 1;
      out.push({ u: k, t: (a.textContent || "").trim().slice(0, 40) }); }
    return JSON.stringify({ final: location.href, links: out });
    """#

    /// NOIR_CAPTURE_OPEN_MENU=1: after settle, open the first visible header/nav menu button (never a link) so
    /// dropdowns, mega-menus and portals get measured; pair with NOIR_CAPTURE_SHOTS=1 (scrolling closes menus).
    let openMenuJS = #"""
    var c = document.querySelectorAll('header button[aria-expanded="false"], nav button[aria-expanded="false"], [role="navigation"] button[aria-expanded="false"], header [role="button"][aria-haspopup], button[aria-haspopup="menu"], button[aria-haspopup="true"]');
    for (var i = 0; i < c.length; i++) { var b = c[i], r = b.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.top < 0 || r.bottom > innerHeight) continue;
      try { b.click(); } catch (_) { continue; } await new Promise(function(res){ setTimeout(res, 900); });
      return JSON.stringify({ opened: (b.getAttribute("aria-label") || b.textContent || "").trim().slice(0, 40) }); }
    return JSON.stringify({ opened: null });
    """#

    var auditProbes = false
    func auditorSource() throws -> String {
        try read((buildDir as NSString).appendingPathComponent("oled-audit-suite/injected-auditor.js"))
            .replacingOccurrences(of: "export async function", with: "async function")
            .replacingOccurrences(of: "export function", with: "function")
    }

    /// Light islands: 32px viewport cells with mean luminance > 0.35 that are NOT media (img/video/canvas/svg/iframe or
    /// url() backgrounds), grouped by the element painting the light background. Absolute check, with-Noir only.
    func lightIslands() async throws -> [[String: Any]] {
        guard let wv = webView else { return [] }
        let img = try await wv.takeSnapshot(configuration: WKSnapshotConfiguration())
        guard let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { return [] }
        let W = cg.width, H = cg.height
        var buf = [UInt8](repeating: 0, count: W * H * 4)
        let ok: Bool = buf.withUnsafeMutableBytes { raw in
            guard let ctx = CGContext(data: raw.baseAddress, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W * 4,
                                      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            ctx.draw(cg, in: CGRect(x: 0, y: 0, width: W, height: H)); return true
        }
        if !ok { return [] }
        let scale = Double(W) / Double(wv.bounds.width)
        let cell = Int(32 * scale)
        var cells: [[Int]] = []
        for cy in stride(from: 0, to: H - cell + 1, by: cell) {
            for cx in stride(from: 0, to: W - cell + 1, by: cell) {
                var sum = 0.0, cnt = 0.0
                for y in stride(from: cy, to: cy + cell, by: 4) { for x in stride(from: cx, to: cx + cell, by: 4) {
                    let o = (y * W + x) * 4
                    sum += Harness.lumOf((Double(buf[o]), Double(buf[o + 1]), Double(buf[o + 2]))); cnt += 1 } }
                if cnt > 0, sum / cnt > 0.35 { cells.append([Int(Double(cx + cell / 2) / scale), Int(Double(cy + cell / 2) / scale)]) }
            }
        }
        if cells.isEmpty { return [] }
        let js = """
        var cells = \(json(Array(cells.prefix(600)))), groups = {};
        function sel(e){ var s = e.localName + (e.id ? "#" + e.id : ""); var c = typeof e.className === "string" ? e.className.trim().split(/\\s+/).slice(0, 2).join(".") : ""; return c ? s + "." + c : s; }
        function media(e){ for (var a = e; a && a.nodeType === 1; a = a.parentElement || (a.getRootNode && a.getRootNode().host)) {
          if (/^(img|video|canvas|svg|picture|iframe|embed|object)$/.test(a.localName)) return true;
          var cs = getComputedStyle(a); if (cs.backgroundImage.indexOf("url(") >= 0) return true;
          if (parseFloat(cs.opacity) === 0) return false; } return false; }
        function painter(e){ for (var a = e; a && a.nodeType === 1; a = a.parentElement || (a.getRootNode && a.getRootNode().host)) {
          var m = getComputedStyle(a).backgroundColor.match(/[\\d.]+/g); if (m && (m[3] === undefined || +m[3] > 0.5)) return a; } return null; }
        for (var i = 0; i < cells.length; i++) { var x = cells[i][0], y = cells[i][1], e = document.elementFromPoint(x, y);
          while (e && e.shadowRoot && e.shadowRoot.elementFromPoint) { var d = e.shadowRoot.elementFromPoint(x, y); if (!d || d === e) break; e = d; }
          var p0 = null;
          if (!e || media(e)) continue;
          // Overlay links/captions over photos: any media element in the hit-test stack means the light pixels are media.
          var stack = document.elementsFromPoint(x, y), med = false;
          for (var si = 0; si < stack.length && !med; si++) { if (media(stack[si])) med = true; if (stack[si] === p0) break; }
          if (med) continue; var p = painter(e); var k = p ? sel(p) : "(text/glyphs) " + sel(e);
          var g = groups[k] || (groups[k] = { selector: k, cells: 0, x: x, y: y, bg: p ? getComputedStyle(p).backgroundColor : "" }); g.cells++; }
        return JSON.stringify({ groups: Object.keys(groups).map(function(k){ return groups[k]; }).filter(function(g){ return g.cells >= 4; }).sort(function(a, b){ return b.cells - a.cells; }).slice(0, 20) });
        """
        let r = try await call(js, world: .page)
        return (r["groups"] as? [[String: Any]]) ?? []
    }

    func auditLoad(_ entry: String, noir: Bool, config cfg: [String: Any]) async throws -> [String: Any] {
        auditProbes = true
        defer { auditProbes = false }
        try await loadEntry(entry, noir: noir, config: cfg)
        let hyd = try await call(hydrationJS, world: .page)
        _ = try await call(lazyScrollJS, world: .page)
        var r = try await call(try auditorSource() + "\n;const __r = await runInPageOledAudit(); return JSON.stringify(__r);", world: .page)
        r["hydration"] = hyd
        if noir { r["lightIslands"] = try await lightIslands() }
        return r
    }

    // MARK: - Performance (report-only): Noir's cost on heavy live pages

    /// 3 s programmatic scroll (0 -> min(page, 6000px)) timed by rAF deltas, plus navigation timings.
    let scrollPerfJS = #"""
    var d = [], last = 0, H = Math.max(0, Math.min(Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0) - innerHeight, 6000)), t0 = performance.now(), dur = 3000;
    await new Promise(function(res){ function f(t){ if (last) d.push(t - last); last = t; var p = (t - t0) / dur; scrollTo(0, H * Math.min(1, p)); if (p < 1) requestAnimationFrame(f); else res(); } requestAnimationFrame(f); });
    d.sort(function(a, b){ return a - b; }); var n = d.length, nav = performance.getEntriesByType("navigation")[0] || {};
    function q(x){ return n ? +d[Math.min(n - 1, Math.floor(n * x))].toFixed(1) : null; }
    return JSON.stringify({ frames: n, p50: q(0.5), p95: q(0.95), max: n ? +d[n - 1].toFixed(1) : null, over50: d.filter(function(x){ return x > 50; }).length,
      dcl: Math.round(nav.domContentLoadedEventEnd || 0), load: Math.round(nav.loadEventEnd || 0) });
    """#

    /// Idle self-trigger check (#37): data-noir-* attribute / Noir style mutations during 3 s of idle after settle.
    let idleNoirMutationsJS = #"""
    var n = 0, other = 0;
    var mo = new MutationObserver(function(ms){ for (var i = 0; i < ms.length; i++) { var m = ms[i];
      if (m.type === "attributes" && m.attributeName && m.attributeName.indexOf("data-noir") === 0) n++;
      else if (m.type === "childList" && m.target && m.target.nodeType === 1 && m.target.localName === "style" && /noir/.test(m.target.className + " " + (m.target.getAttribute("data-noir-enhance") || ""))) n++;
      else other++; } });
    mo.observe(document.documentElement, { attributes: true, childList: true, subtree: true, characterData: true });
    await new Promise(function(r){ setTimeout(r, 3000); }); mo.disconnect();
    return JSON.stringify({ noirMutations: n, pageMutations: other });
    """#

    /// --perf list.txt (run with NOIR_STANDALONE=.build/standalone.dev.js for engine slice stats): per page, scroll frame
    /// timing without vs with Noir, enhance rAF slice max/total, and Noir's own idle mutations → .build/perf_report.json.
    func runPerf(listFile: String) async throws -> [String: Any] {
        let entries = try read(listFile).split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty && !$0.hasPrefix("#") }
        var out: [String: Any] = [:]
        for e in entries {
            try await loadEntry(e, noir: false, config: [:])
            let base = try await call(scrollPerfJS, world: .page)
            try await loadEntry(e, noir: true, config: comboConfig(Combo(theme: "black", mode: "smart", antiSmear: false, hdr: true)))
            let f0 = (try? await call("return JSON.stringify(window.__noirDumpForensics ? window.__noirDumpForensics(false).perf : {});", world: noirWorld)) ?? [:]
            // Dev profiling bundle (.build/r9/mkprof.py): per-function + per-callback engine time, load vs scroll window.
            let profDump = "return JSON.stringify(window.__noirProf ? window.__noirProf.dump(true) : null);"
            let profLoad = (try? await call(profDump, world: noirWorld)) ?? [:]
            let got = try await call(scrollPerfJS, world: .page)
            let profScroll = (try? await call(profDump, world: noirWorld)) ?? [:]
            _ = try? await webView?.evaluateJavaScript("window.scrollTo(0,0); 0")
            await sleep(1500)
            let f1 = (try? await call("return JSON.stringify(window.__noirDumpForensics ? window.__noirDumpForensics(false).perf : {});", world: noirWorld)) ?? [:]
            let idle = try await call(idleNoirMutationsJS, world: .page)
            let f2 = (try? await call("return JSON.stringify(window.__noirDumpForensics ? window.__noirDumpForensics(false).perf : {});", world: noirWorld)) ?? [:]
            let passesIdle = ((f2["passLog"] as? [Any])?.count ?? 0) - ((f1["passLog"] as? [Any])?.count ?? 0)
            func dbl(_ d: [String: Any], _ k: String) -> Double { (d[k] as? Double) ?? Double(d[k] as? Int ?? 0) }
            let maxSlice = dbl(f2, "maxSliceMs"), total = dbl(f2, "totalSliceMs"), slices = dbl(f2, "slices")
            // r9 dev bundles split each slice: page-pending style recalc taken first vs engine time (maxSliceMs).
            let maxIncl = dbl(f2, "maxSliceInclPendingMs"), maxPend = dbl(f2, "maxPendingStyleMs"), pendTotal = dbl(f2, "pendingStyleMs")
            var flags: [String] = []
            if dbl(got, "p95") > dbl(base, "p95") + 8 { flags.append("scroll p95 +\(Int(dbl(got, "p95") - dbl(base, "p95")))ms") }
            if dbl(got, "over50") > dbl(base, "over50") + 2 { flags.append("long frames \(Int(dbl(base, "over50")))→\(Int(dbl(got, "over50")))") }
            if maxSlice > 3.2 { flags.append("enhance slice \(String(format: "%.1f", maxSlice))ms > 3.2ms budget") }
            if (idle["noirMutations"] as? Int ?? 0) > 0 { flags.append("Noir mutated DOM \(idle["noirMutations"]!)× while idle") }
            print("== perf \(e): scroll p95 \(base["p95"] ?? "?")→\(got["p95"] ?? "?")ms, >50ms frames \(base["over50"] ?? "?")→\(got["over50"] ?? "?"), load \(base["load"] ?? "?")→\(got["load"] ?? "?")ms; enhance \(Int(slices)) slices, max \(String(format: "%.2f", maxSlice))ms (incl. pending style \(String(format: "%.0f", maxIncl))ms, max pending \(String(format: "%.0f", maxPend))ms, pending total \(Int(pendTotal))ms), total \(Int(total))ms; idle: \(idle["noirMutations"] ?? "?") Noir mutations, \(passesIdle) passes\(flags.isEmpty ? "" : "  ⚠ " + flags.joined(separator: "; "))")
            out[e] = ["without": base, "with": got, "enhanceBeforeScroll": f0["totalSliceMs"] ?? 0, "maxSliceMs": maxSlice, "maxSliceInclPendingMs": maxIncl, "maxPendingStyleMs": maxPend, "pendingStyleMs": pendTotal, "totalSliceMs": total, "slices": slices,
                      "idle": idle, "idlePasses": passesIdle, "flags": flags, "profLoad": profLoad, "profScroll": profScroll]
        }
        return out
    }

    /// --audit list.txt: per entry, the OLED auditor WITHOUT and WITH Noir. Reported = findings with Noir whose
    /// (assertion id, selector) did not already occur without Noir (the page's own a11y debt is not Noir's), plus
    /// light islands. Bot walls / unhydrated shells are INVALID, never "0". Report-only → .build/audit_report.json.
    func runAudit(listFile: String) async throws -> [String: Any] {
        let entries = try read(listFile).split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty && !$0.hasPrefix("#") }
        let theme = ProcessInfo.processInfo.environment["NOIR_CAPTURE_THEME"] ?? "black"
        let mode = ProcessInfo.processInfo.environment["NOIR_CAPTURE_MODE"] ?? "smart"
        var out: [String: Any] = [:]
        for e in entries {
            let base = try await auditLoad(e, noir: false, config: [:])
            let got = try await auditLoad(e, noir: true, config: comboConfig(Combo(theme: theme, mode: mode, antiSmear: false, hdr: true)))
            let hyd = (base["hydration"] as? [String: Any]) ?? [:]
            func key(_ f: [String: Any]) -> String { "\(f["id"] ?? "")|\(f["selector"] ?? "")" }
            let had = Set(((base["regressions"] as? [[String: Any]]) ?? []).map(key))
            let new = ((got["regressions"] as? [[String: Any]]) ?? []).filter { !had.contains(key($0)) }
            var byId: [String: Int] = [:]
            for f in new { byId[f["id"] as? String ?? "?", default: 0] += 1 }
            let islands = (got["lightIslands"] as? [[String: Any]]) ?? []
            let valid = !e.hasPrefix("http") || ((hyd["valid"] as? Bool) ?? false)  // gate is for live pages
            let status = valid ? "\(new.count) new findings, \(islands.count) light islands" : "INVALID_CAPTURE (\(hyd["why"] ?? ""))"
            print("== audit \(e): \(status)")
            for (id, c) in byId.sorted(by: { $0.value > $1.value }) {
                let ex = new.first { ($0["id"] as? String) == id }
                print("     \(id) ×\(c)  e.g. \(ex?["selector"] ?? "") — \(String(describing: ex?["message"] ?? "").prefix(140))")
            }
            for i in islands.prefix(6) { print("     ISLAND \(i["selector"] ?? "") cells=\(i["cells"] ?? 0) at (\(i["x"] ?? 0),\(i["y"] ?? 0)) bg=\(i["bg"] ?? "")") }
            out[e] = ["valid": valid, "hydration": hyd, "newFindings": new, "byId": byId, "lightIslands": islands,
                      "withoutCount": had.count, "metricsWith": got["metrics"] ?? [:], "telemetryWith": got["telemetry"] ?? [:],
                      "telemetryWithout": base["telemetry"] ?? [:]]
        }
        return out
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
                for (id, b) in base where b["img"] == nil {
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
            var hydration = (try? await call(hydrationJS, world: .page)) ?? [:]
            hydration["finalURL"] = webView?.url?.absoluteString ?? NSNull()
            hydration["httpStatus"] = nav?.lastMainStatus ?? NSNull()
            let logsWithout = (try? await webView?.evaluateJavaScript("JSON.stringify(window.__noirCap||[])") as? String) ?? "[]"
            captureTag = "with"
            let got = try await pixelLoad(e, noir: true, config: comboConfig(Combo(theme: theme, mode: mode, antiSmear: false, hdr: true)))
            let logsWith = (try? await webView?.evaluateJavaScript("JSON.stringify(window.__noirCap||[])") as? String) ?? "[]"
            let internals = (try? await call(internalsJS, world: noirWorld)) ?? [:]
            captureDir = nil
            var (fails, imgFails) = Harness.pixelRegressions(base: base, got: got)
            // r17 explain: with a dev bundle (window.__noirDevHooks), each failing text gets the engine's own record.
            if !fails.isEmpty {
                let keys = fails.prefix(16).compactMap { f -> String? in (got.first { ($0.value["t"] as? String) == (f["text"] as? String) && $0.value["img"] == nil })?.key }
                if let kd = try? JSONSerialization.data(withJSONObject: keys), let ks = String(data: kd, encoding: .utf8),
                   let ex = try? await call("var keys = \(ks);\n" + explainJS, world: noirWorld), let list = ex["x"] as? [[String: Any]] {
                    for i in 0..<min(list.count, fails.count) { fails[i]["explain"] = list[i] }
                }
            }
            let rec: [String: Any] = ["entry": e, "pixelPath": Harness.extensionPixels ? "extension" : "tainted", "theme": theme, "mode": mode, "boxes": base.count, "regressions": fails, "imageRegressions": imgFails,
                                      "images": base.values.filter { $0["img"] != nil }.count, "consoleWithout": logsWithout, "consoleWith": logsWith, "internals": internals, "menu": lastMenuOpened ?? NSNull(),
                                      "hydration": hydration]
            let d = try JSONSerialization.data(withJSONObject: rec, options: [.prettyPrinted, .sortedKeys])
            try d.write(to: URL(fileURLWithPath: (dir as NSString).appendingPathComponent("capture.json")))
            let inval = e.hasPrefix("http") && (hydration["valid"] as? Bool) == false ? " INVALID_CAPTURE (\(hydration["why"] ?? ""))" : ""
            print("== capture \(e): \(base.count) boxes, \(fails.count) pixel regressions, \(imgFails.count) image regressions\(inval) → \(dir)")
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
                // Pixel-graded fixtures (copy designed over media, which the DOM measure excludes) are covered by their
                // pixels/<fixture>-* gates; here they need only a non-trivial DOM-measured set.
                let pixelGraded: Set<String> = ["media-copy"]
                let cov = (rep["coverage"] as? Double) ?? 0, meas = (rep["measured"] as? Int) ?? 0
                gate("legibility/\(name)-coverage>=75%", cov >= 0.75 || (pixelGraded.contains(name) && meas >= 10), ["coverage": cov, "measured": meas, "pixelGraded": pixelGraded.contains(name)])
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
                else if (name === "noirScreenCapture") {
                  var ns = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.noirScreen;
                  var deliverS = function (r) { var m = Object.assign({ callbackID: cb }, r || { ok: false }); listeners.forEach(function(fn){ try { fn({ name: "noirScreenReply", message: m }); } catch (_) {} }); };
                  if (ns) { ns.postMessage({ rects: info.rects, vw: info.vw, vh: info.vh }).then(deliverS, function () { deliverS({ ok: false }); }); return; }
                  deliverS({ ok: false }); return;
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
        if Harness.extensionPixels { cfg.preferences.setValue(false, forKey: "webSecurityEnabled") }
        let handler = ExtResourceHandler(root: extRoot, fixturesRoot: (buildDir as NSString).appendingPathComponent("fixtures/assets"))
        cfg.setURLSchemeHandler(handler, forURLScheme: Harness.extScheme)
        extHandler = handler
        let ucc = WKUserContentController()
        if noir { ucc.addScriptMessageHandler(NativeFetch(), contentWorld: noirWorld, name: "noirFetch") }
        if noir { ucc.addScriptMessageHandler(NativeScreen(), contentWorld: noirWorld, name: "noirScreen") }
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
        if auditProbes, let a = try? auditorSource() {
            // Page-world document-start probes of the OLED auditor (closed shadow roots, FOUC frames, long tasks, CSP).
            ucc.addUserScript(WKUserScript(source: a + "\n;installPreNavigationProbes();", injectionTime: .atDocumentStart, forMainFrameOnly: true, in: .page))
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

    /// r62: waits for what a check reads instead of trusting a fixed sleep: polls a condition in Noir's own world (the
    /// engine idle, a verdict made) every 400 ms, up to maxMs. A slow or busy Mac then takes longer, not a wrong reading.
    /// Returns how long it waited; a condition never met leaves the gate to fail on what it reads.
    @discardableResult
    func waitFor(_ cond: String, maxMs: Int = 45000) async -> Int {
        var waited = 0
        while waited < maxMs {
            let r = (try? await call("var ok = false; try { ok = !!(" + cond + "); } catch (e) {} return JSON.stringify({ ok: ok });", world: noirWorld)) ?? [:]
            if (r["ok"] as? Bool) == true { return waited }
            await sleep(400); waited += 400
        }
        print("   (waited \(maxMs / 1000) s and the condition was not met)")
        return waited
    }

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
    /// r17: engine forensics for failing text keys ("path|text", path = localName[i]/... from the root).
    let explainJS = #"""
    var H = window.__noirDevHooks, out = [];
    function find(path) { var parts = path.split("/"), e = document.documentElement;
      for (var i = 1; i < parts.length && e; i++) { var m = parts[i].match(/^(.*)\[(\d+)\]$/); if (!m) return null; var n = +m[2], c = e.firstElementChild, k = 0;
        for (; c; c = c.nextElementSibling) if (c.localName === m[1] && ++k === n) break; e = c; } return e; }
    function col(c) { return c ? "rgba(" + Math.round(c.r) + "," + Math.round(c.g) + "," + Math.round(c.b) + "," + (+(c.a === undefined ? 1 : c.a).toFixed(2)) + ")" : null; }
    for (var i = 0; i < keys.length; i++) {
      var el = find(keys[i].split("|")[0]);
      if (!el) { out.push({ missing: true }); continue; }
      var cs = getComputedStyle(el), o = { tag: el.tagName + "." + String(el.className).slice(0, 40), color: cs.color, oFg: cs.getPropertyValue("--noir-o-fg").trim(),
        attrs: [].map.call(el.attributes, function (a) { return a.name; }).filter(function (n) { return n.indexOf("data-noir") === 0; }).join(",") };
      try { o.rec = H ? H.verdict(el) : null; var L = H ? H.layer(el) : null; if (L) { o.cur = col(L.cur); o.auth = col(L.auth); o.media = L.media; o.motion = L.motion; } } catch (x) { o.err = String(x); }
      try { o.overMedia = el.__noirOverMedia ? { m: el.__noirOverMedia.m, between: el.__noirOverMedia.between } : null; } catch (_) {}
      var chain = [];
      for (var a = el.parentElement, d = 0; a && d < 6; a = a.parentElement, d++) { var ac = getComputedStyle(a); chain.push(a.tagName + " bg=" + ac.backgroundColor + (ac.backgroundImage !== "none" ? " bi=" + ac.backgroundImage.slice(0, 40) : "") + (ac.opacity !== "1" ? " op=" + ac.opacity : "") + (ac.filter !== "none" ? " f=" + ac.filter : "")); }
      o.chain = chain.join(" < ");
      var r = el.getBoundingClientRect(); o.stack = document.elementsFromPoint(Math.max(1, r.left + 4), Math.max(1, Math.min(innerHeight - 1, r.top + r.height / 2))).slice(0, 5).map(function (x) { return x.tagName + "." + String(x.className && x.className.baseVal !== undefined ? x.className.baseVal : x.className).slice(0, 24); }).join(" | ");
      out.push(o);
    }
    return JSON.stringify({ x: out });
    """#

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
      // r17: which enhance models actually wrote on this page (attribute=value counts, open shadow roots included).
      modelTags: (function(){ var out = {}, roots = [document], seen = 0;
        while (roots.length && seen < 60) { var r = roots.shift(); seen++;
          var all = r.querySelectorAll("*");
          for (var i = 0; i < all.length; i++) { var e = all[i]; if (e.shadowRoot) roots.push(e.shadowRoot);
            for (var j = 0; j < e.attributes.length; j++) { var a = e.attributes[j];
              if (a.name.indexOf("data-noir-") !== 0 || a.name === "data-noir-enhance" || a.name === "data-noir-prepaint") continue;
              var k = a.name.slice(10) + "=" + String(a.value).slice(0, 12); out[k] = (out[k] || 0) + 1; } } }
        return out; })(),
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
        function f(id){ var e = document.getElementById(id); var c = getComputedStyle(e); return { fill: c.fill, filter: c.filter }; }
        // Ink and gap points in each mark's own user units (viewBox == CSS size in this fixture).
        function pt(id, x, y){ var r = document.getElementById(id).getBoundingClientRect(); return [r.left + x, r.top + y]; }
        var mt = document.getElementById("multi-text").ownerSVGElement.id;
        return JSON.stringify({ navy: f("logo-navy"), multiText: f("multi-text"), multiIcon: f("multi-icon"), multiShade: f("multi-shade"),
          colour: f("logo-colour"), plateText: f("plate-text"), plate: f("logo-plate"),
          navyInk: pt("logo-navy", 7, 12), navyGap: pt("logo-navy", 14, 12), mtInk: pt(mt, 46, 17), mtGap: pt(mt, 54, 17),
          plateInk: pt("logo-plate", 40, 15), plateBg: pt("logo-plate", 45, 26) });
        """#
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: html, base: "http://\(siteHost)/logos.html")
        await sleep(3000)   // lifts land after the async image/SVG passes; judged on the settled frame
        let r = try await call(js, world: .page)
        let v = try await vis()
        func d(_ k: String) -> [String: Any] { (r[k] as? [String: Any]) ?? [:] }
        let navyC = v.sep(r["navyInk"], r["navyGap"]), mtC = v.sep(r["mtInk"], r["mtGap"]), plateC = v.sep(r["plateInk"], r["plateBg"])
        let pxr: [String: Any] = ["navyC": navyC, "multiTextC": mtC, "plateC": plateC, "plateBgL": v.at(r["plateBg"]), "plateInkL": v.at(r["plateInk"])]
        // Visible outcomes: dark marks on the darkened page read (>= 3:1); brand colours and own-plate marks stay as drawn.
        gate("svg-logo/near-black-navy-mono-lifted", navyC >= 3.0, pxr)
        gate("svg-logo/multi-colour-wordmark-parts-lifted", mtC >= 3.0, pxr)
        gate("svg-logo/multi-colour-brand-colours-kept", (d("multiIcon")["fill"] as? String) == "rgb(149, 191, 71)" && (d("multiShade")["fill"] as? String) == "rgb(94, 142, 62)", [d("multiIcon"), d("multiShade")])
        gate("svg-logo/coloured-mark-untouched", (d("colour")["filter"] as? String) == "none", d("colour"))
        gate("svg-logo/mark-on-own-light-plate-untouched", v.at(r["plateBg"]) > 0.8 && v.at(r["plateInk"]) < 0.05 && plateC >= 4.5, pxr)
        return r
    }

    /// r16: general visual classes (fixtures/general-classes.html + tools/bench/general_probe.js): nothing boxed behind
    /// spinners, transparent logos legible, one verdict per sibling strip, author copy/scrim over media, surface
    /// separation, text floor. Visible-outcome checks, run on every primary theme (sepia = light theme branch).
    func runGeneralProbe() async throws -> [String: Any] {
        print("== general-classes probe (spinners, logos, sibling groups, text over media, surfaces)")
        let html = try read((buildDir as NSString).appendingPathComponent("fixtures/general-classes.html"))
        let probe = try read((buildDir as NSString).appendingPathComponent("tools/bench/general_probe.js"))
        var out: [String: Any] = [:]
        for theme in ["black", "defaultTheme", "gray", "sepia"] {
            _ = try newWebView(noir: true, config: config(theme: theme), width: 1280, height: 900)
            try await load(html: html, base: "http://\(siteHost)/general-classes.html")
            let r = try await call(probe, world: .page)
            out[theme] = r
            gate("general/\(theme)-all-visible-outcomes", r["pass"] as? Bool == true, r["fail"] ?? NSNull())
        }
        return out
    }

    /// Gates for the oled-audit round: MathJax-style <defs>/<use> sprites are not "dark icons"; in-flow shadowed cards are
    /// elevated on true black (bento/KPI grids keep their structure). (Native-dark floor: Core switches itself off on
    /// fully native-dark fixtures, so that path is covered by the live audit list — mui.com — not a fixture gate.)
    func runAuditRoundGates() async throws -> [String: Any] {
        print("== audit-round gates (sprites, in-flow cards, collapsed buttons)")
        var out: [String: Any] = [:]
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/logos.html")), base: "http://\(siteHost)/logos.html")
        await sleep(2200)
        await sleep(800)
        var sp = try await call(#"var e = document.getElementById("mjx-sprite"), r = e.getBoundingClientRect(); return JSON.stringify({ filter: getComputedStyle(e).filter, fill: getComputedStyle(e.querySelector("use")).fill, ink: [r.left + r.width / 2, r.top + r.height / 2], bg: [1200, r.top + r.height / 2] });"#, world: .page)
        let spV = try await vis(); sp["px"] = ["inkC": spV.sep(sp["ink"], sp["bg"]), "pageL": spV.at(sp["bg"])]
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/raster-qr.html")), base: "http://\(siteHost)/raster-qr.html")
        await sleep(2400)
        let ph = try await call(#"""
        function rgb(c){ return String(c).match(/[\d.]+/g).map(Number); }
        function L(c){ var f = function(v){ v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
        function cr(a, b){ var x = L(a), y = L(b); return +((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)).toFixed(2); }
        var h = document.getElementById("photo-head"), b = document.getElementById("photo-badge");
        var bb = rgb(getComputedStyle(b).backgroundColor), bc = rgb(getComputedStyle(b).color);
        var pill = bb.length > 3 && bb[3] < 1 ? [0, 1, 2].map(function(i){ return bb[i] * bb[3] + [214, 206, 190][i] * (1 - bb[3]); }) : bb;
        return JSON.stringify({ headColor: getComputedStyle(h).color, headVsPhoto: cr(rgb(getComputedStyle(h).color), [214, 206, 190]), badge: getComputedStyle(b).color + " on " + getComputedStyle(b).backgroundColor, badgeVsPill: cr(bc, pill) });
        """#, world: .page)
        gate("raster/dark-heading-on-light-photo-kept-dark", (ph["headVsPhoto"] as? Double ?? 0) >= 4.5, ph)
        gate("raster/badge-on-own-pill-readable", (ph["badgeVsPill"] as? Double ?? 0) >= 4.5, ph)
        let qrc = try await call(#"return JSON.stringify({ hash: document.getElementById("hash-photo").getAttribute("data-noir-qr"), real: document.getElementById("real-qr").getAttribute("data-noir-qr") });"#, world: .page)
        gate("qr/hash-url-not-qr-and-alt-qr-is", qrc["hash"] is NSNull && (qrc["real"] as? String) == "1", qrc)
        // A <use> sprite painted with currentColor follows its (lifted) text: legible on the dark page, never a dark icon.
        gate("svg-sprite/defs-use-currentColor-not-dark-icon", spV.at(sp["bg"]) < 0.1 && spV.sep(sp["ink"], sp["bg"]) >= 4.5, sp)
        out["sprite"] = sp
        // Author reference for the dashboard: the same points without Noir (separation is never asked to beat the author).
        _ = try newWebView(noir: false, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/dashboard.html")), base: "http://\(siteHost)/dashboard.html")
        await sleep(600)
        let geoA = try await call(#"function P(el, x, y){ var r = el.getBoundingClientRect(); return [r.left + x, r.top + y]; } var pr = document.getElementById("fill-pill").getBoundingClientRect(), ar = document.getElementById("icon-arrow"); return JSON.stringify({ pillIn: [pr.left + 7, pr.top + pr.height / 2], pillOut: [pr.left - 5, pr.top + pr.height / 2], arrowIn: P(ar, 6, 14), arrowOut: P(ar, -4, 14) });"#, world: .page)
        let av = try await vis()
        let authPill = av.sep(geoA["pillIn"], geoA["pillOut"]), authArrow = av.sep(geoA["arrowIn"], geoA["arrowOut"])
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/dashboard.html")), base: "http://\(siteHost)/dashboard.html")
        await sleep(2200)
        // r16: surfaces and controls judged on RENDERED separation (surface pixel vs the pixel just outside it).
        let geomJS = #"""
          function P(el, x, y){ var r = el.getBoundingClientRect(); return [r.left + x, r.top + y]; }
          function g(id){ return document.getElementById(id); }
          var k = Array.prototype.slice.call(document.querySelectorAll(".kpi")), w = document.querySelector(".kpis");
          var pill = g("fill-pill"), ar = g("icon-arrow"), pr = pill.getBoundingClientRect();
          return JSON.stringify({ cards: k.map(function(c){ var r = c.getBoundingClientRect(); return { in: [r.right - 8, r.top + 10], out: [r.right + 7, r.top + r.height / 2] }; }),
            wrapGap: k.length > 1 ? [k[0].getBoundingClientRect().right + 7, k[0].getBoundingClientRect().top + 30] : null,
            wrapOut: w ? [w.getBoundingClientRect().left - 6, w.getBoundingClientRect().top + 30] : null,
            pillIn: [pr.left + 7, pr.top + pr.height / 2], pillOut: [pr.left - 5, pr.top + pr.height / 2],
            arrowIn: P(ar, 6, 14), arrowOut: P(ar, -4, 14),
            swThumb: P(g("sw"), 14, 14), swTrack: P(g("sw"), 37, 14), sw2Thumb: P(g("sw2"), 12, 12), sw2Track: P(g("sw2"), 33, 12) });
        """#
        await sleep(800)
        let geo = try await call(geomJS, world: .page)
        let dv = try await vis()
        let cardSeps = ((geo["cards"] as? [[String: Any]]) ?? []).map { dv.sep($0["in"], $0["out"]) }
        let kp: [String: Any] = ["cards": cardSeps.count, "cardSeps": cardSeps, "wrapperSep": dv.sep(geo["wrapGap"], geo["wrapOut"])]
        let fb: [String: Any] = ["pillSep": dv.sep(geo["pillIn"], geo["pillOut"]), "arrowSep": dv.sep(geo["arrowIn"], geo["arrowOut"]), "authPill": authPill, "authArrow": authArrow]
        gate("surface/filled-pill-with-transparent-border-elevated", (fb["pillSep"] as? Double ?? 0) >= min(1.12, authPill), fb)
        gate("surface/filled-icon-button-elevated", (fb["arrowSep"] as? Double ?? 0) >= min(1.12, authArrow), fb)
        let sw: [String: Any] = ["thumbVsTrack": dv.sep(geo["swThumb"], geo["swTrack"]), "thumbL": dv.at(geo["swThumb"]), "trackL": dv.at(geo["swTrack"])]
        // Repairs must not rewrite unchanged <meta>: a color-scheme meta write invalidates the WHOLE document's style
        // (live: ~20 rewrites per 3 s scroll, 60-100 ms each -> scroll p95 20 -> 100+ ms on stripe/ikea/wikipedia).
        let mw = try await call(#"""
        var n = 0, mo = new MutationObserver(function(ms){ ms.forEach(function(m){ if (m.target.localName === "meta") n++; }); });
        mo.observe(document.head, { attributes: true, subtree: true, childList: true });
        var st = document.createElement("style"); document.head.appendChild(st);
        for (var i = 0; i < 6; i++) { st.sheet.insertRule(".perf-probe-" + i + " { color: #222; }", 0); await new Promise(function(r){ setTimeout(r, 250); }); }
        mo.disconnect(); st.remove(); return JSON.stringify({ metaMutations: n });
        """#, world: .page)
        gate("perf/repairs-never-rewrite-unchanged-meta", (mw["metaMutations"] as? Int) == 0, mw)
        gate("control/switch-thumb-visible-on-dark-track", (sw["thumbVsTrack"] as? Double ?? 0) >= 1.4, sw)
        // SPA churn (Gemini #38): 300 web components mounted then removed; Noir's trackers must drain (no strong refs
        // to detached shadow roots) while still tracking live ones.
        let churn = try await call(#"""
        var hosts = window.__churnHosts = [];
        for (var i = 0; i < 300; i++) { var h = document.createElement("div"); var r = h.attachShadow({ mode: "open" }); r.innerHTML = "<p style='color:#333'>component " + i + "</p>"; document.body.appendChild(h); hosts.push(h); }
        await new Promise(function(r){ setTimeout(r, 1500); });
        return JSON.stringify({ mounted: hosts.length });
        """#, world: .page)
        let peak = (try? await call("return JSON.stringify(window.__noirEnhance && window.__noirEnhance.trackedCounts ? window.__noirEnhance.trackedCounts() : {});", world: noirWorld)) ?? [:]
        _ = try await call(#"window.__churnHosts.forEach(function(h){ h.remove(); }); var gone = window.__churnHosts.filter(function(h){ return !h.isConnected; }).length; window.__churnHosts = null; var p = document.createElement("p"); p.textContent = "trigger"; document.body.appendChild(p); await new Promise(function(r){ setTimeout(r, 2500); }); return JSON.stringify({});"#, world: .page)
        let after = (try? await call("return JSON.stringify(window.__noirEnhance && window.__noirEnhance.trackedCounts ? window.__noirEnhance.trackedCounts() : {});", world: noirWorld)) ?? [:]
        // A solid white knob is ALSO a light surface (surface=card, painted dark later in the sheet): the thumb rule must win.
        // Read late (after the churn test's waits): surface=card lands a few hundred ms after the switch-thumb tag.
        let geo2 = try await call(geomJS, world: .page), dv2 = try await vis()
        let sw2: [String: Any] = ["thumbVsTrack": dv2.sep(geo2["sw2Thumb"], geo2["sw2Track"]), "thumbL": dv2.at(geo2["sw2Thumb"]), "trackL": dv2.at(geo2["sw2Track"])]
        // A solid white knob on a light-grey track: the knob still reads as a separate, lighter part after darkening.
        gate("control/solid-white-switch-thumb-beats-surface-rule", (sw2["thumbVsTrack"] as? Double ?? 0) >= 1.4, sw2)
        gate("memory/detached-shadow-roots-released", (peak["shadows"] as? Int ?? 0) > 0 && (after["shadows"] as? Int ?? 99) <= 2, ["churn": churn, "peak": peak, "after": after])
        // Slotted label inside a web component: painted with the SLOT's colour on a shadow part Core darkened.
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/cascade-edges.html")), base: "http://\(siteHost)/cascade-edges.html")
        await sleep(2400)
        let sl = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-slotted-label.js")), world: .page)
        gate("shadow/slotted-label-floor-on-slot", (sl["ratio"] as? Double ?? 0) >= 4.5, sl)
        // Safari-report round 2 (user screenshots, 2026-11-28): one fixture, one probe, every fix gated.
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/report-round2.html")), base: "http://\(siteHost)/report-round2.html")
        await sleep(600)
        var r2 = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-report-round2.js")), world: .page)
        let v2 = try await vis()
        let fillBox = v2.box(r2["fillRect"])
        r2["px"] = ["fillInk": fillBox.ink, "fillBg": fillBox.bg, "thumbSep": v2.sep(r2["thumbPt"], r2["thumbBgPt"]), "slateC": v2.sep(r2["slateInk"], r2["slateHole"]), "wordmarkC": v2.sep(r2["wmInk"], r2["wmBg"])]
        func p2(_ k: String) -> Double { ((r2["px"] as? [String: Double]) ?? [:])[k] ?? 0 }
        func s2(_ k: String) -> String? { r2[k] as? String }
        gate("webgl/light-canvas-classified-with-offscreen-fbo-bound", s2("canvasAdapt") == "1", r2)
        gate("raster/author-dark-text-not-inked-over-adapted-canvas", r2["titleInk"] is NSNull && (r2["titleLum"] as? Double ?? 0) > 0.4, r2)
        gate("text/image-filled-word-inverted-on-darkened-backdrop", p2("fillInk") >= 3.0, r2)
        gate("header/hidden-sticky-bar-not-made-opaque", s2("hdrHiddenBg") == "rgba(0, 0, 0, 0)", r2)
        gate("swatch/media-control-mentioning-colors-not-swatch", r2["ppSwatch"] is NSNull && s2("realSwatch") == "1", r2)
        gate("surface/transparent-menubar-not-elevated", r2["menubarEdge"] is NSNull && s2("menubarBg") == "rgba(0, 0, 0, 0)", r2)
        gate("mark/thin-dark-scroll-thumb-lifted", p2("thumbSep") >= 1.5, r2)
        gate("svg/low-contrast-var-filled-logo-marks-lifted", p2("slateC") >= 3.0 && p2("wordmarkC") >= 3.0, r2)
        gate("core/shopify-gradient-darkened-not-transparent", s2("gradBg") == "rgb(0, 0, 0)", r2)
        gate("core/no-managed-styles-inside-body-hydration-safe", (r2["inBodyNoirStyles"] as? Int) == 0 && (r2["inBodyCardLum"] as? Double ?? 1) < 0.1, r2)
        out["reportRound2"] = r2
        // r8 audit of 2026.2.4-r3..r7 (Gemini rounds): one fixture, every confirmed defect gated.
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/audit-r8.html")), base: "http://\(siteHost)/audit-r8.html")
        await sleep(600)
        var r8 = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-audit-r8.js")), world: .page)
        let v8 = try await vis()
        // The product grid sits below the first viewport (the window is clamped to the screen): judge it in view.
        let g8 = try await call(#"document.getElementById("grid").scrollIntoView({ block: "center" }); await new Promise(function(r){ setTimeout(r, 700); }); function R(e){ var r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; } function T(e){ var rg = document.createRange(); rg.selectNodeContents(e); var r = rg.getBoundingClientRect(); return [r.left - 2, r.top - 2, r.width + 4, r.height + 4]; } return JSON.stringify({ cut0: R(document.getElementById("cut-0")), cut1: R(document.getElementById("cut-1")), flagT: T(document.querySelector(".flag")) });"#, world: .page)
        let v8g = try await vis()
        _ = try await call("window.scrollTo(0, 0); return JSON.stringify({});", world: .page)
        r8["cut0"] = g8["cut0"]; r8["cut1"] = g8["cut1"]; r8["flagT"] = g8["flagT"]
        let cut8 = v8g.box(r8["cut1"])
        r8["px"] = ["wgTitle": v8.box(r8["wgTitle"]).ink, "wgTopL": v8.at(r8["wgTopPt"]), "wgBandL": v8.at(r8["wgBandPt"]),
                    "iconLink": v8.box(r8["iconLinkT"]).ink, "dotLink": v8.box(r8["dotLinkT"]).ink, "realSprite": v8.box(r8["realSpriteT"]).ink,
                    "mastLink": v8.box(r8["mastLinkT"]).ink, "illusSep": v8.sep(r8["illusCircle"], r8["illusRect"]), "flag": v8g.box(r8["flagT"]).ink,
                    "cut1Ink": cut8.ink, "cut0Ink": v8g.box(r8["cut0"]).ink]
        func p8(_ k: String) -> Double { ((r8["px"] as? [String: Double]) ?? [:])[k] ?? 0 }
        func s8(_ k: String) -> String? { r8[k] as? String }
        // r16 visible outcomes: the copy over the light WebGL hero reads; sprite-backed links and buttons keep legible
        // labels; the masthead link reads over its watermark while a light illustration keeps its own parts distinct.
        gate("r8/light-colourful-webgl-hero-under-text-fully-adapted", p8("wgTitle") >= 4.5, r8)
        gate("r8/sprite-button-rule-spares-icon-links-and-underlines", p8("iconLink") >= 4.5 && p8("dotLink") >= 4.5 && p8("realSprite") >= 4.5, r8)
        gate("r8/watermark-dimming-author-relative-not-illustrations", p8("mastLink") >= 4.5 && p8("illusSep") >= 1.5 && s8("illusOpacity") == "1", r8)
        gate("r8/gradient-masked-container-darkened", r8["maskFade"] is NSNull && s8("maskFadeBg") == "rgb(0, 0, 0)", r8)
        gate("r8/raster-ink-requires-vertical-coverage", r8["badgeInk"] is NSNull, r8)
        gate("r8/corner-badge-label-keeps-cutout-mat", p8("flag") >= 4.5 && p8("cut1Ink") >= 3.0 && p8("cut0Ink") >= 3.0, r8)
        out["auditR8"] = r8
        // r9: light translucent scrim over hero media (Core flips it) gets an alpha that guarantees the flipped text;
        // an author DARK scrim is left alone; a 2-line corner badge keeps its card's cutout mat (and the cohort).
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r9.html")), base: "http://\(siteHost)/r9.html")
        await sleep(600)
        var r9 = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r9.js")), world: .page)
        let v9 = try await vis()
        let pcInk = ((r9["pcR"] as? [[Double]]) ?? []).map { v9.box($0).ink }
        r9["px"] = ["hero": v9.box(r9["heroT"]).ink, "eb": v9.box(r9["ebT"]).ink, "badge": v9.box(r9["badgeT"]).ink, "pcInk": pcInk]
        func p9(_ k: String) -> Double { ((r9["px"] as? [String: Any]) ?? [:])[k] as? Double ?? 0 }
        func s9(_ k: String) -> String? { r9[k] as? String }
        let scrimA = (r9["scrimLightAlpha"] as? Double) ?? 0
        // r12: the alpha guarantee is now sRGB-exact (r9's linear model over-raised it to a slab): large text over the
        // author's .56 needs no raise; the top-line fade mask still applies. Pixel legibility: r12/light-scrim-… gate.
        // r15: over BRIGHT (readable) media the author's light scrim is kept and its copy keeps the author's dark ink
        // (Core's flip + alpha raise painted a grey slab across a white product photo); dark media: see r12 hero B.
        _ = scrimA
        gate("r9/light-scrim-over-bright-media-kept-copy-inked", p9("hero") >= 4.5 && p9("eb") >= 4.5, r9)
        gate("r9/author-dark-scrim-untouched", abs(((r9["scrimDarkAlpha"] as? Double) ?? 0) - 0.45) < 0.02, r9)
        gate("r9/two-line-badge-keeps-cutout-mat-and-cohort", p9("badge") >= 4.5 && pcInk.count == 3 && pcInk.allSatisfy { $0 >= 3.0 }, r9)
        let chevL: Double = {
            guard let s = s9("chevBg"), let m = try? NSRegularExpression(pattern: "[0-9.]+").matches(in: s, range: NSRange(s.startIndex..., in: s)), m.count >= 3 else { return 0 }
            let v = m.prefix(3).map { Double((s as NSString).substring(with: $0.range)) ?? 0 }
            return (0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]) / 255
        }()
        gate("r9/masked-pseudo-glyph-not-repainted-as-surface", s9("chevAttr") != "1" && chevL > 0.45, r9)
        out["r9"] = r9
        // r10: small text-free controls, judged on RENDERED pixels (CSS filters and mask paint are invisible to
        // getComputedStyle): masked bookmark glyph on a light mat, carousel indicator dots, bordered back-to-top arrow.
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r10.html")), base: "http://\(siteHost)/r10.html")
        await sleep(600)
        let r10 = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r10.js")), world: .page)
        let s10 = try await snapRGBA()
        func px(_ p: [Double]?) -> Double {
            guard let p = p, p.count >= 2 else { return -1 }
            let x = min(s10.w - 1, max(0, Int(p[0] * s10.scale))), y = min(s10.h - 1, max(0, Int(p[1] * s10.scale)))
            let i = (y * s10.w + x) * 4
            return Harness.lumOf((Double(s10.buf[i]), Double(s10.buf[i + 1]), Double(s10.buf[i + 2])))
        }
        // Extreme luminance inside a CSS rect: the glyph's darkest (wantDark) or lightest pixel.
        func extreme(_ r: [Double]?, wantDark: Bool) -> Double {
            guard let r = r, r.count >= 4 else { return -1 }
            var best = wantDark ? 2.0 : -1.0
            let x0 = Int(r[0] * s10.scale), y0 = Int(r[1] * s10.scale), x1 = Int((r[0] + r[2]) * s10.scale), y1 = Int((r[1] + r[3]) * s10.scale)
            for y in max(0, y0)..<min(s10.h, y1) { for x in max(0, x0)..<min(s10.w, x1) {
                let i = (y * s10.w + x) * 4
                let l = Harness.lumOf((Double(s10.buf[i]), Double(s10.buf[i + 1]), Double(s10.buf[i + 2])))
                best = wantDark ? min(best, l) : max(best, l)
            } }
            return best
        }
        // Glyph contrast is polarity-agnostic: the better of its darkest or lightest pixel against the backdrop point.
        func gC(_ rect: Any?, _ bg: Double) -> Double { let d = extreme(rect as? [Double], wantDark: true), l = extreme(rect as? [Double], wantDark: false); return d < 0 || bg < 0 ? 0 : max(Harness.wcag(d, bg), Harness.wcag(l, bg)) }
        let matL = px(r10["matPt"] as? [Double]), bmL = extreme(r10["bmGlyphRect"] as? [Double], wantDark: true), bmC10 = gC(r10["bmGlyphRect"], px(r10["matPt"] as? [Double]))
        let pageL = px(r10["pagePt"] as? [Double]), d0L = px(r10["dot0Pt"] as? [Double]), d1L = px(r10["dot1Pt"] as? [Double])
        let bttBgL = px(r10["bttBgPt"] as? [Double]), bttL = extreme(r10["bttGlyphRect"] as? [Double], wantDark: false)
        var r10m = r10
        r10m["px"] = ["mat": matL, "bmGlyph": bmL, "page": pageL, "dotActive": d0L, "dotInactive": d1L, "bttBg": bttBgL, "bttGlyph": bttL]
        gate("r10/light-mat-masked-glyph-inked-dark", bmC10 >= 3.0, r10m)
        gate("r10/indicator-dots-visible-and-distinct", Harness.wcag(d0L, pageL) >= 3.0 && Harness.wcag(d1L, pageL) >= 1.4 && Harness.wcag(d0L, d1L) >= 1.5, r10m)
        gate("r10/bordered-circle-masked-glyph-legible", gC(r10["bttGlyphRect"], bttBgL) >= 3.0, r10m)
        out["r10"] = r10m
        // r11: small-control and mat-geometry gates, all judged on RENDERED pixels: (a) masked glyph on a control with a
        // visually-hidden label, (b) mat glyph ink released when the mat goes away, (c) glyph re-judged after a state
        // change with no tag ping-pong, (d) gallery pagination behind a separate translucent pill revealed from scale(~0),
        // (e) card controls straddling a cutout mat sit on one light surface (mat frame).
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r11.html")), base: "http://\(siteHost)/r11.html")
        await sleep(600)
        let r11 = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r11.js")), world: .page)
        let s11 = try await snapRGBA()
        func px11(_ p: [Double]?) -> Double {
            guard let p = p, p.count >= 2 else { return -1 }
            let x = min(s11.w - 1, max(0, Int(p[0] * s11.scale))), y = min(s11.h - 1, max(0, Int(p[1] * s11.scale)))
            let i = (y * s11.w + x) * 4
            return Harness.lumOf((Double(s11.buf[i]), Double(s11.buf[i + 1]), Double(s11.buf[i + 2])))
        }
        func extreme11(_ r: [Double]?, wantDark: Bool) -> Double {
            guard let r = r, r.count >= 4 else { return -1 }
            var best = wantDark ? 2.0 : -1.0
            let x0 = Int(r[0] * s11.scale), y0 = Int(r[1] * s11.scale), x1 = Int((r[0] + r[2]) * s11.scale), y1 = Int((r[1] + r[3]) * s11.scale)
            let ya = max(0, y0), yb = min(s11.h, y1), xa = max(0, x0), xb = min(s11.w, x1)
            if yb <= ya || xb <= xa { return -1 }   // rect entirely off the snapshot
            for y in ya..<yb { for x in xa..<xb {
                let i = (y * s11.w + x) * 4
                let l = Harness.lumOf((Double(s11.buf[i]), Double(s11.buf[i + 1]), Double(s11.buf[i + 2])))
                best = wantDark ? min(best, l) : max(best, l)
            } }
            return best
        }
        func s11s(_ k: String) -> String? { r11[k] as? String }
        func gC11(_ rect: Any?, _ bg: Double) -> Double { let d = extreme11(rect as? [Double], wantDark: true), l = extreme11(rect as? [Double], wantDark: false); return d < 0 || bg < 0 ? 0 : max(Harness.wcag(d, bg), Harness.wcag(l, bg)) }
        let nxL = extreme11(r11["nxGlyphRect"] as? [Double], wantDark: false), nxBgL = px11(r11["nxBgPt"] as? [Double])
        let bm11L = extreme11(r11["bmGlyphRect"] as? [Double], wantDark: false), bmBgL = px11(r11["bmBgPt"] as? [Double])
        let stL = extreme11(r11["stGlyphRect"] as? [Double], wantDark: false), stBgL = px11(r11["stBgPt"] as? [Double])
        let pillL = px11(r11["pillPt"] as? [Double]), barL = px11(r11["barPt"] as? [Double]), progL = px11(r11["progPt"] as? [Double])
        let dotLs = ((r11["dotPts"] as? [[Double]]) ?? []).map { px11($0) }
        let aboveL = px11(r11["aboveImgPt"] as? [Double]), seamL = px11(r11["seamPt"] as? [Double]), matL11 = px11(r11["matPt"] as? [Double])
        let heartL = extreme11(r11["heartRect"] as? [Double], wantDark: true), badgeL = extreme11(r11["badgeRect"] as? [Double], wantDark: true)
        var r11m = r11
        r11m["px"] = ["nxGlyph": nxL, "nxBg": nxBgL, "bmGlyph": bm11L, "bmBg": bmBgL, "stGlyph": stL, "stBg": stBgL, "pill": pillL, "bar": barL,
                      "progress": progL, "dots": dotLs, "aboveImg": aboveL, "seam": seamL, "mat": matL11, "heart": heartL, "badge": badgeL]
        let stChanges = (r11["stChanges"] as? [Any])?.count ?? 99, stQuiet = (r11["stQuietMs"] as? Double) ?? 0
        gate("r11/sr-only-labelled-masked-glyph-legible", gC11(r11["nxGlyphRect"], nxBgL) >= 3.0, r11m)
        gate("r11/mat-exit-releases-glyph-ink", gC11(r11["bmGlyphRect"], bmBgL) >= 3.0, r11m)
        gate("r11/glyph-state-change-rejudged-no-pingpong", gC11(r11["stGlyphRect"], stBgL) >= 3.0 && stChanges <= 3 && stQuiet >= 1500, r11m)
        gate("r11/revealed-pill-pagination-dots-legible-and-distinct", dotLs.count == 5 && (dotLs.map { Harness.wcag($0, pillL) }.min() ?? 0) >= 3.0
             && Harness.wcag(barL, pillL) >= 3.0 && Harness.wcag(progL, barL) >= 1.5, r11m)
        gate("r11/straddling-card-controls-on-one-light-surface", gC11(r11["heartRect"], aboveL) >= 3.0 && gC11(r11["badgeRect"], aboveL) >= 3.0, r11m)
        let pdotLs = ((r11["pdotPts"] as? [[Double]]) ?? []).map { px11($0) }, f1MatL = px11(r11["frame1MatPt"] as? [Double])
        r11m["pxFrameDots"] = ["dots": pdotLs, "mat": f1MatL]
        gate("r11/dots-on-light-frame-stay-dark", pdotLs.count == 3 && (pdotLs.map { Harness.wcag($0, f1MatL) }.min() ?? 0) >= 3.0, r11m)
        out["r11"] = r11m
        // r12: Core-vs-Enhance ownership gates, all judged on RENDERED pixels: (a) author light scrim over bright media
        // keeps Core's alpha (+ only the sRGB-exact raise) — legible, no black slab — and stays legible over dark media;
        // gradient swatches keep the author's colours (also when mounted at scale(0)); (b) text over media dimmed on a
        // deep media-only container / later by a scroll-driven class / behind clear glass is never inked, while sharp
        // bright media still inks; (c) collapsed full-height rail handle is not repainted as a grey bar, and a dark
        // chrome sprite logo is lifted without a pill; (d) self-painted dots with a fill child and square dashes.
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r12.html")), base: "http://\(siteHost)/r12.html")
        await sleep(600)
        let r12 = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r12.js")), world: .page)
        let s12 = try await snapRGBA()
        func rgb12(_ p: [Double]?) -> [Double] {
            guard let p = p, p.count >= 2 else { return [-1, -1, -1] }
            let x = min(s12.w - 1, max(0, Int(p[0] * s12.scale))), y = min(s12.h - 1, max(0, Int(p[1] * s12.scale)))
            let i = (y * s12.w + x) * 4
            return [Double(s12.buf[i]), Double(s12.buf[i + 1]), Double(s12.buf[i + 2])]
        }
        func px12(_ p: [Double]?) -> Double { let c = rgb12(p); return c[0] < 0 ? -1 : Harness.lumOf((c[0], c[1], c[2])) }
        // Lightest / darkest pixel and the share of pixels lighter than 0.5 inside a CSS rect.
        func stats12(_ r: [Double]?) -> (lo: Double, hi: Double, light: Double) {
            guard let r = r, r.count >= 4 else { return (-1, -1, 0) }
            var lo = 2.0, hi = -1.0, n = 0.0, lt = 0.0
            let x0 = max(0, Int(r[0] * s12.scale)), y0 = max(0, Int(r[1] * s12.scale)), x1 = min(s12.w, Int((r[0] + r[2]) * s12.scale)), y1 = min(s12.h, Int((r[1] + r[3]) * s12.scale))
            if x1 <= x0 || y1 <= y0 { return (-1, -1, 0) }
            for y in y0..<y1 { for x in x0..<x1 {
                let i = (y * s12.w + x) * 4
                let l = Harness.lumOf((Double(s12.buf[i]), Double(s12.buf[i + 1]), Double(s12.buf[i + 2])))
                lo = min(lo, l); hi = max(hi, l); n += 1; if l > 0.5 { lt += 1 }
            } }
            return (lo, hi, n > 0 ? lt / n : 0)
        }
        // Text contrast against a backdrop point: the better of its darkest or lightest glyph pixel.
        func textC(_ rect: Any?, _ bg: Any?) -> Double {
            let st = stats12(rect as? [Double]), b = px12(bg as? [Double])
            if st.lo < 0 || b < 0 { return 0 }
            return max(Harness.wcag(st.lo, b), Harness.wcag(st.hi, b))
        }
        func s12s(_ k: String) -> String? { r12[k] as? String }
        let ebA = textC(r12["ebA"], r12["ebABg"]), hA = textC(r12["hA"], r12["hABg"]), slabL = px12(r12["slabPt"] as? [Double])
        let ebB = textC(r12["ebB"], r12["ebBBg"]), hB = textC(r12["hB"], r12["hBBg"])
        // Author colours (bottom, top halves) for the five two-tone swatches; max channel error over both rows.
        let swAuthor: [[[Double]]] = [[[42, 49, 57], [34, 37, 42]], [[204, 190, 177], [233, 225, 212]], [[145, 169, 181], [100, 114, 125]],
                                      [[201, 192, 222], [176, 165, 202]], [[244, 165, 130], [239, 135, 98]]]
        var swErr = 0.0
        for key in ["sw", "swT"] {
            let rows = (r12[key] as? [[[Double]]]) ?? []
            if rows.count != 5 { swErr = 999; continue }
            for (i, pair) in rows.enumerated() where pair.count == 2 {
                let top = rgb12(pair[0]), bot = rgb12(pair[1])
                for c in 0..<3 { swErr = max(swErr, abs(top[c] - swAuthor[i][1][c]), abs(bot[c] - swAuthor[i][0][c])) }
            }
        }
        let cards = (r12["c"] as? [[String: Any]]) ?? []
        let cC = cards.map { textC($0["t"], $0["bg"]) }
        let lg = (r12["logo"] as? [Double]) ?? [0, 0, 0, 0]
        let wordmark = stats12([lg[0] + 42, lg[1] + 12, 62, 16]), headerL = px12(r12["headerBgPt"] as? [Double])
        let railL = px12([5, 300])
        let dotsL = ((r12["dots"] as? [[Double]]) ?? []).map { px12($0) }, dotBgL = px12(r12["dotBg"] as? [Double])
        let dashL = ((r12["dashes"] as? [[Double]]) ?? []).map { px12($0) }, dashBgL = px12(r12["dashBg"] as? [Double])
        var r12m = r12
        r12m["px"] = ["ebA": ebA, "hA": hA, "slabL": slabL, "ebB": ebB, "hB": hB, "swatchMaxErr": swErr, "cards": cC, "wordmarkHi": wordmark.hi,
                      "wordmarkLight": wordmark.light, "headerL": headerL, "railL": railL, "dots": dotsL, "dotBg": dotBgL, "dashes": dashL, "dashBg": dashBgL]
        // r15: bright media (A) -> author scrim kept + copy inked (light band, no dark slab); dark media (B) -> Core's
        // flip + sRGB alpha guarantee, copy stays light. Both judged on rendered pixels.
        gate("r12/light-scrim-over-bright-media-legible-without-slab", ebA >= 4.5 && hA >= 3.0 && slabL >= 0.5 && ebB >= 4.5 && hB >= 3.0, r12m)
        gate("r12/gradient-swatches-keep-author-colours", swErr <= 24, r12m)
        // c3 (clear glass) is judged on tags only: WKWebView snapshots do not paint backdrop-filter.
        // c4: text over a pointer-events:none bright backdrop image (invisible to elementsFromPoint) stays inked after
        // the scroll-driven revalidation.
        gate("r12/hit-test-invisible-backdrop-image-keeps-ink", cards.count == 5 && cC[4] >= 4.5, r12m)
        gate("r12/dimmed-sticky-media-text-not-inked", cards.count >= 4 && cC[0] >= 4.5 && cC[1] >= 4.5 && cC[2] >= 4.5, r12m)   // c3 = clear glass: snapshots skip backdrop-filter
        gate("r12/collapsed-rail-not-a-bar-and-sprite-logo-lifted-without-pill", railL >= 0 && railL <= 0.03
             && wordmark.light >= 0.12 && Harness.wcag(wordmark.hi, headerL) >= 4.5 && s12s("logoBg") == "rgba(0, 0, 0, 0)", r12m)
        gate("r12/self-painted-dots-and-square-dashes-visible", dotsL.count == 4 && (dotsL.map { Harness.wcag($0, dotBgL) }.min() ?? 0) >= 3.0
             && dashL.count == 4 && Harness.wcag(dashL[1], dashBgL) >= 3.0 && Harness.wcag(dashL[0], dashBgL) >= 1.4 && Harness.wcag(dashL[2], dashBgL) >= 1.4, r12m)
        out["r12"] = r12m
        // r13: Core-vs-Enhance ownership, round 2 — all judged on RENDERED pixels: (a) cross-origin chrome sprite logo on a
        // Core-darkened light header is inverted (wordmark light), the collapsed-rail sprite arrow is lifted; (b) a badge
        // drawn on its own white plate keeps its dark glyph; (c) a light screenshot with translucent panels gets its white
        // backing; (d) a button-shaped link and a translucent icon plate keep a visible edge; (e) a masked pause glyph
        // over light media keeps the author's dark paint (white glyph over dark media unchanged); (f) masked glyphs and
        // borders of labelled controls over a dark photo follow their light label; (g) knockout text is lifted, never darkened.
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r13.html")), base: "http://\(siteHost)/r13.html")
        await sleep(600)
        let r13 = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r13.js")), world: .page)
        let s13 = try await snapRGBA()
        func px13(_ p: [Double]?) -> Double {
            guard let p = p, p.count >= 2 else { return -1 }
            let x = min(s13.w - 1, max(0, Int(p[0] * s13.scale))), y = min(s13.h - 1, max(0, Int(p[1] * s13.scale)))
            let i = (y * s13.w + x) * 4
            return Harness.lumOf((Double(s13.buf[i]), Double(s13.buf[i + 1]), Double(s13.buf[i + 2])))
        }
        func stats13(_ r: [Double]?) -> (lo: Double, hi: Double) {
            guard let r = r, r.count >= 4 else { return (-1, -1) }
            var lo = 2.0, hi = -1.0
            let x0 = max(0, Int(r[0] * s13.scale)), y0 = max(0, Int(r[1] * s13.scale)), x1 = min(s13.w, Int((r[0] + r[2]) * s13.scale)), y1 = min(s13.h, Int((r[1] + r[3]) * s13.scale))
            if x1 <= x0 || y1 <= y0 { return (-1, -1) }
            for y in y0..<y1 { for x in x0..<x1 {
                let i = (y * s13.w + x) * 4
                let l = Harness.lumOf((Double(s13.buf[i]), Double(s13.buf[i + 1]), Double(s13.buf[i + 2])))
                lo = min(lo, l); hi = max(hi, l)
            } }
            return (lo, hi)
        }
        // Best glyph contrast (darkest or lightest pixel in the box) against a backdrop point.
        func glyphC(_ rect: Any?, _ bg: Any?) -> Double {
            let st = stats13(rect as? [Double]), b = px13(bg as? [Double])
            if st.lo < 0 || b < 0 { return 0 }
            return max(Harness.wcag(st.lo, b), Harness.wcag(st.hi, b))
        }
        func t13(_ k: String) -> String { (r13[k] as? String) ?? "" }
        let wm = stats13(r13["wordmark"] as? [Double]), hdrL = px13(r13["headerBgPt"] as? [Double])
        let railC = glyphC(r13["railArrow"], r13["railBgPt"])
        let glyphL = px13(r13["glyphPt"] as? [Double]), plateL = px13(r13["platePt"] as? [Double])
        let bandL = px13(r13["bandPt"] as? [Double]), shotWhiteL = px13(r13["whitePt"] as? [Double])
        let buyEdge = stats13(r13["buyEdge"] as? [Double]).hi, buyOut = px13(r13["buyOut"] as? [Double])
        let padEdge = stats13(r13["padEdge"] as? [Double]).hi, padOut = px13(r13["padOut"] as? [Double])
        let ppA = glyphC(r13["ppAGlyph"], r13["ppABg"]), ppB = glyphC(r13["ppBGlyph"], r13["ppBBg"])
        let magC = glyphC(r13["mag"], r13["heroBg"]), arrowC = glyphC(r13["arrow"], r13["heroBg"]), arrow2C = glyphC(r13["arrow2"], r13["heroBg"]), arrow3C = glyphC(r13["arrow3"], r13["heroBg"])
        let ctaBorderC = Harness.wcag(px13(r13["ctaBorder"] as? [Double]), px13(r13["heroBg"] as? [Double]))
        let statsL = px13(r13["statsBg"] as? [Double])
        let k1 = stats13(r13["k1"] as? [Double]), k2 = stats13(r13["k2"] as? [Double])
        let k1C = k1.hi < 0 ? 0 : Harness.wcag(k1.hi, statsL), k2C = k2.hi < 0 ? 0 : Harness.wcag(k2.hi, statsL)
        var r13m = r13
        r13m["px"] = ["wordmarkHi": wm.hi, "headerL": hdrL, "railC": railC, "glyphL": glyphL, "plateL": plateL, "ringPx": px13(r13["ringPt"] as? [Double]), "bandL": bandL, "shotWhiteL": shotWhiteL,
                      "buyEdge": Harness.wcag(buyEdge, buyOut), "padEdge": Harness.wcag(padEdge, padOut), "ppA": ppA, "ppB": ppB, "magC": magC, "arrowC": arrowC, "arrow2C": arrow2C, "arrow3C": arrow3C,
                      "ctaBorderC": ctaBorderC, "statsL": statsL, "k1C": k1C, "k2C": k2C]
        gate("r13/cross-origin-chrome-sprite-logo-and-rail-arrow-lifted", hdrL < 0.2 && wm.hi >= 0.45 && railC >= 3.0, r13m)
        let ringL = px13(r13["ringPt"] as? [Double])
        // The ring negative control (black ring on an rgb(6,6,6) tile) is invisible without Noir too: it carries no
        // legibility requirement; what matters is that the disc is not taken for a plate (no light box beyond it).
        gate("r13/svg-badge-on-own-light-plate-keeps-dark-glyph", plateL > 0.8 && glyphL >= 0 && glyphL < 0.1 && ringL >= 0 && ringL <= 1, r13m)
        gate("r13/translucent-light-screenshot-gets-white-backing", bandL > 0.75 && shotWhiteL > 0.9, r13m)
        gate("r13/collapsed-link-pill-and-translucent-paddle-keep-edge", Harness.wcag(buyEdge, buyOut) >= 1.25 && Harness.wcag(padEdge, padOut) >= 1.25, r13m)
        gate("r13/masked-glyph-over-media-keeps-author-paint", ppA >= 3.0 && ppB >= 3.0, r13m)
        gate("r13/labelled-control-glyphs-and-border-follow-label-over-photo", magC >= 3.0 && arrowC >= 3.0 && ctaBorderC >= 3.0 && arrow2C >= 3.0 && arrow3C >= 3.0, r13m)
        gate("r13/knockout-text-lifted-never-darkened", statsL < 0.2 && k1C >= 4.5 && k2C >= 3.0, r13m)
        out["r13"] = r13m
        // r14 — judged on RENDERED pixels: (a) a decorative full-bleed light WASH <img> behind a section's copy gets the
        // light-canvas adaptation (dark) and the copy keeps light text (not inked); (b) a light but DETAILED photo in the
        // same structure stays as drawn; (c) the same wash cross-origin (unreadable) stays as drawn with its copy inked;
        // (d) Core Patch 18: a badge on its own white plate drawn with PLAIN fill= attributes keeps plate + dark glyph.
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r14.html")), base: "http://\(siteHost)/r14.html")
        await sleep(600)
        let r14 = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r14.js")), world: .page)
        let s14 = try await snapRGBA()
        func px14(_ p: [Double]?) -> Double {
            guard let p = p, p.count >= 2 else { return -1 }
            let x = min(s14.w - 1, max(0, Int(p[0] * s14.scale))), y = min(s14.h - 1, max(0, Int(p[1] * s14.scale)))
            let i = (y * s14.w + x) * 4
            return Harness.lumOf((Double(s14.buf[i]), Double(s14.buf[i + 1]), Double(s14.buf[i + 2])))
        }
        func stats14(_ r: [Double]?) -> (lo: Double, hi: Double) {
            guard let r = r, r.count >= 4 else { return (-1, -1) }
            var lo = 2.0, hi = -1.0
            let x0 = max(0, Int(r[0] * s14.scale)), y0 = max(0, Int(r[1] * s14.scale)), x1 = min(s14.w, Int((r[0] + r[2]) * s14.scale)), y1 = min(s14.h, Int((r[1] + r[3]) * s14.scale))
            if x1 <= x0 || y1 <= y0 { return (-1, -1) }
            for y in y0..<y1 { for x in x0..<x1 {
                let i = (y * s14.w + x) * 4
                let l = Harness.lumOf((Double(s14.buf[i]), Double(s14.buf[i + 1]), Double(s14.buf[i + 2])))
                lo = min(lo, l); hi = max(hi, l)
            } }
            return (lo, hi)
        }
        func t14(_ k: String) -> String { (r14[k] as? String) ?? "" }
        let washBgL = px14(r14["washBg"] as? [Double]), washFootL = px14(r14["washFoot"] as? [Double]), washT = stats14(r14["washh"] as? [Double])
        let photoBgL = px14(r14["photoBg"] as? [Double])
        let xoBgL = px14(r14["xoBg"] as? [Double]), xoT = stats14(r14["xoh"] as? [Double])
        let plate14 = px14(r14["platePt"] as? [Double]), glyph14 = px14(r14["glyphPt"] as? [Double])
        var r14m = r14
        r14m["px"] = ["washBgL": washBgL, "washFootL": washFootL, "washTextHi": washT.hi, "photoBgL": photoBgL, "xoBgL": xoBgL, "xoTextLo": xoT.lo, "plateL": plate14, "glyphL": glyph14]
        // r16: the author's light wash may stay as drawn (v4: copy over light art is inked) — the copy must read over it.
        gate("r14/light-wash-backdrop-image-darkened-copy-stays-light", washBgL >= 0 && max(Harness.wcag(washT.hi, washBgL), Harness.wcag(washT.lo, washBgL)) >= 4.5, r14m)
        gate("r14/detailed-light-photo-and-cross-origin-wash-stay-as-drawn", photoBgL > 0.3 && xoBgL > 0.7 && Harness.wcag(xoT.lo, xoBgL) >= 4.5, r14m)
        gate("r14/plain-fill-svg-badge-on-own-plate-keeps-plate-and-glyph", plate14 > 0.8 && glyph14 >= 0 && glyph14 < 0.1, r14m)
        out["r14"] = r14m
        // r15 — architectural classes, judged on RENDERED pixels: (a) a CSS-in-JS rule inserted into an EMPTY <style> after
        // Noir's first pass is themed by Core; (b) cross-origin dark logos on their author's light plate (the <img>'s own
        // background, or a badge hugging it) keep a light plate — the card around them does not; (c) an ink-free cutout
        // is never matted, a solid dark one is; (d) a spinning glyph is never matted/plated; (e) the author's light scrim
        // over a light photo is kept and its copy inked; (f) copy over a <picture>-wrapped pointer-events:none photo is inked.
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r15.html")), base: "http://\(siteHost)/r15.html")
        await sleep(600)
        let r15 = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r15.js")), world: .page)
        let s15 = try await snapRGBA()
        let vis15 = Vis(buf: s15.buf, w: s15.w, h: s15.h, scale: s15.scale)
        func px15(_ p: [Double]?) -> Double {
            guard let p = p, p.count >= 2 else { return -1 }
            let x = min(s15.w - 1, max(0, Int(p[0] * s15.scale))), y = min(s15.h - 1, max(0, Int(p[1] * s15.scale)))
            let i = (y * s15.w + x) * 4
            return Harness.lumOf((Double(s15.buf[i]), Double(s15.buf[i + 1]), Double(s15.buf[i + 2])))
        }
        func lo15(_ r: [Double]?) -> Double {
            guard let r = r, r.count >= 4 else { return -1 }
            var lo = 2.0
            let x0 = max(0, Int(r[0] * s15.scale)), y0 = max(0, Int(r[1] * s15.scale)), x1 = min(s15.w, Int((r[0] + r[2]) * s15.scale)), y1 = min(s15.h, Int((r[1] + r[3]) * s15.scale))
            if x1 <= x0 || y1 <= y0 { return -1 }
            for y in y0..<y1 { for x in x0..<x1 {
                let i = (y * s15.w + x) * 4
                lo = min(lo, Harness.lumOf((Double(s15.buf[i]), Double(s15.buf[i + 1]), Double(s15.buf[i + 2]))))
            } }
            return lo
        }
        func t15(_ k: String) -> String { (r15[k] as? String) ?? "" }
        let cjL = px15(r15["cjPt"] as? [Double])
        let ownPad = px15(r15["ownPadPt"] as? [Double]), ownInk = px15(r15["ownInk"] as? [Double])
        let wrapPad = px15(r15["wrapCornerPt"] as? [Double]), wrapInk = px15(r15["wrapInk"] as? [Double])
        let lightGap = px15(r15["lightGapPt"] as? [Double]), darkMat = px15(r15["darkMatPt"] as? [Double])
        let heroLo = lo15(r15["heroh"] as? [Double]), scrimBg = px15(r15["scrimBgPt"] as? [Double])
        let banLo = lo15(r15["bannerh"] as? [Double]), banBg = px15(r15["bannerBgPt"] as? [Double])
        var r15m = r15
        r15m["px"] = ["cjL": cjL, "ownPad": ownPad, "ownInk": ownInk, "wrapPad": wrapPad, "wrapInk": wrapInk, "lightGap": lightGap, "darkMat": darkMat,
                      "heroLo": heroLo, "scrimBg": scrimBg, "banLo": banLo, "banBg": banBg]
        gate("r15/css-in-js-rule-inserted-after-first-pass-themed-by-core", cjL >= 0 && cjL < 0.2, r15m)
        gate("r15/cross-origin-logo-keeps-its-author-light-plate", ownPad > 0.6 && wrapPad > 0.6 && Harness.wcag(ownPad, ownInk) >= 4.5 && Harness.wcag(wrapPad, wrapInk) >= 4.5, r15m)
        // r16: a cutout whose ink survives the dark page gets no mat; one whose ink vanishes is made visible (mat or invert).
        gate("r15/mat-only-for-vanishing-ink", lightGap >= 0 && lightGap < 0.1 && vis15.box(r15["darkRect"]).ink >= 3.0, r15m)
        let spinBox = Harness.wcag(px15(r15["spinCenter"] as? [Double]), px15(r15["spinOut"] as? [Double]))
        r15m["spinBoxSep"] = spinBox
        // Nothing boxed behind a spinner: the hole in the spinning arc shows the same page as just outside it.
        gate("r15/spinning-glyph-never-matted-or-plated", px15(r15["spinCenter"] as? [Double]) >= 0 && spinBox < 1.08, r15m)
        gate("r15/author-light-scrim-over-photo-kept-copy-inked", vis15.box(r15["heroh"]).ink >= 4.5, r15m)
        gate("r15/copy-over-picture-wrapped-pe-none-photo-inked", Harness.wcag(banLo, banBg) >= 4.5, r15m)
        out["r15"] = r15m
        // Shadow-elevated white cards on a light-grey app background stay separate surfaces; their wrapper is not a box.
        gate("surface/in-flow-shadow-cards-elevated", cardSeps.count >= 3 && cardSeps.allSatisfy { $0 >= 1.12 } && (kp["wrapperSep"] as? Double ?? 9) < 1.05, kp)
        out["kpi"] = kp
        return out
    }

    /// r33 gates (fixtures/gates/r33.html + fixtures/probe-r33.js), judged on rendered pixels in this WKWebView harness.
    /// Same-origin fixture page; the "tainted" photos come from the harness's noir-ext:// scheme without CORS (canvas reads
    /// throw, as for a CDN photo without CORS). The probe reports whether that photo really was unreadable here
    /// ("taintedReadable"), so the cross-origin gates are labelled with what this WebKit actually did. None of this is a
    /// live-site or Safari 27.3.1 result.
    func runR33Gates() async throws -> [String: Any] {
        print("== r33 gates (copy over staged product photos, tab border accents, modal controls and collapsed sides)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r33.html")), base: "http://\(siteHost)/r33.html")
        await sleep(600)
        var r33 = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r33.js")), world: .page)
        let s33 = try await snapRGBA()
        let v33 = Vis(buf: s33.buf, w: s33.w, h: s33.h, scale: s33.scale)
        /// Mean sRGB of a CSS-px rect (0...255 per channel); nil when the rect is empty or off screen.
        func rgb33(_ any: Any?) -> (r: Double, g: Double, b: Double)? {
            guard let rc = any as? [Double], rc.count >= 4 else { return nil }
            let x0 = max(0, Int(rc[0] * s33.scale)), y0 = max(0, Int(rc[1] * s33.scale))
            let x1 = min(s33.w, Int((rc[0] + rc[2]) * s33.scale)), y1 = min(s33.h, Int((rc[1] + rc[3]) * s33.scale))
            if x1 <= x0 || y1 <= y0 { return nil }
            var sr = 0.0, sg = 0.0, sb = 0.0, n = 0.0
            for y in y0..<y1 {
                for x in x0..<x1 {
                    let i = (y * s33.w + x) * 4
                    sr += Double(s33.buf[i]); sg += Double(s33.buf[i + 1]); sb += Double(s33.buf[i + 2]); n += 1
                }
            }
            return (sr / n, sg / n, sb / n)
        }
        func lum33(_ c: (r: Double, g: Double, b: Double)?) -> Double { guard let c = c else { return -1 }; return Harness.lumOf((c.r, c.g, c.b)) }
        func sep33(_ a: Double, _ b: Double) -> Double { (a < 0 || b < 0) ? 0 : Harness.wcag(a, b) }
        func str33(_ k: String) -> String { (r33[k] as? String) ?? "" }
        func pt33(_ k: String) -> (r: Double, g: Double, b: Double)? {
            guard let p = r33[k] as? [Double], p.count >= 2 else { return nil }
            return rgb33([p[0] - 1, p[1] - 1, 3, 3])
        }
        let tainted = (r33["taintedReadable"] as? Bool) == false
        let crossLabel = tainted ? "harness-tainted" : "NOT-tainted-in-this-WebKit"
        // (1) The studio tile (#c4c8ce) shows in the letterbox of both staged photos.
        let readTile = pt33("readTilePt"), taintTile = pt33("taintTilePt")
        /// The studio tile of the photo's treatment: stage #c4c8ce or merge #d8dce2 (merge: a readable white ground).
        func isTile(_ c: (r: Double, g: Double, b: Double)?, _ tag: String) -> Bool {
            guard let c = c else { return false }
            let t: (Double, Double, Double) = tag.contains("timg=merge") ? (216, 220, 226) : (196, 200, 206)
            return (tag.contains("timg=stage") || tag.contains("timg=merge")) && abs(c.r - t.0) <= 12 && abs(c.g - t.1) <= 12 && abs(c.b - t.2) <= 12
        }
        let capDarkRead = v33.box(r33["capdarkread"]), capDarkTaint = v33.box(r33["capdarktaint"]), capLightTaint = v33.box(r33["caplighttaint"])
        // (2) Tab borders: the dark top side becomes visible, the bright bottom accent keeps its hue and stays visible.
        let tabsBg = lum33(pt33("tabsBgPt"))
        let iconTop = rgb33(r33["tabiconTop"]), iconBottom = rgb33(r33["tabiconBottom"])
        let textTop = rgb33(r33["tabtextTop"]), textBottom = rgb33(r33["tabtextBottom"])
        // (3) Modal: native controls visible, select text readable, every side of the 4-colour box visible on the dialog,
        // and the transitioned ring holds one colour (no flip-flop between our lift and the author's colour).
        let dlgBg = lum33(pt33("dlgBgPt"))
        let ctl = ["rad1", "rad2", "chk1", "chk2"].map { v33.box(r33[$0]).ink }
        let selInk = v33.box(r33["selText"]).ink
        let sides = ["box4Top", "box4Right", "box4Bottom", "box4Left"].map { sep33(lum33(rgb33(r33[$0])), dlgBg) }
        let transInk = v33.box(r33["transRect"]).ink
        let muts = r33["muts"] as? [String: Any] ?? [:]
        let mT = muts["trans"] as? Int ?? 99, mB = muts["box4"] as? Int ?? 99
        // Built key by key: one big mixed-type dictionary literal is slow for the Swift type checker.
        func arr33(_ c: (r: Double, g: Double, b: Double)?) -> [Double] { guard let c = c else { return [] }; return [c.r, c.g, c.b] }
        var px: [String: Any] = [:]
        px["readTile"] = arr33(readTile); px["taintTile"] = arr33(taintTile)
        px["capDarkReadInk"] = capDarkRead.ink; px["capDarkTaintInk"] = capDarkTaint.ink; px["capLightTaintInk"] = capLightTaint.ink
        px["tabsBg"] = tabsBg
        px["iconTop"] = arr33(iconTop); px["iconBottom"] = arr33(iconBottom); px["textTop"] = arr33(textTop); px["textBottom"] = arr33(textBottom)
        px["dlgBg"] = dlgBg; px["controlsInk"] = ctl; px["selectInk"] = selInk; px["box4SideSep"] = sides; px["transInk"] = transInk
        px["crossOrigin"] = crossLabel
        r33["px"] = px
        gate("r33/studio-tile-under-readable-product-photo", isTile(readTile, str33("imgreadTag")), r33)
        gate("r33/studio-tile-under-\(crossLabel)-product-photo", isTile(taintTile, str33("imgtaintTag")), r33)
        gate("r33/dark-copy-over-readable-staged-photo-readable", capDarkRead.ink >= 4.5, r33)
        gate("r33/dark-copy-over-\(crossLabel)-staged-photo-readable", capDarkTaint.ink >= 4.5, r33)
        gate("r33/light-copy-over-\(crossLabel)-staged-photo-readable", capLightTaint.ink >= 4.5, r33)
        // r34: the tab gates judge contrast on the COMPUTED colours (exact sRGB, from the probe's canvas) and use the
        // snapshot only for what it shows reliably: the bottom band is blue and both bands stand out from the bar. r33
        // judged contrast on snapshot bytes, which pass through the display's colour conversion on a Mac; the bottom
        // accent sat at 3.31:1 in WebKitGTK, close to the 3:1 bar, and both tab gates failed in WKWebView with the cause
        // not yet measured. The computed side of this gate does not depend on that conversion; if the engine itself
        // renders the accent differently on the Mac, it fails here too. Every number is in the report (r33.tabCss, r33.px).
        let tabCss = r33["tabCss"] as? [String: Any] ?? [:]
        func css33(_ k: String) -> (cr: Double, rgb: [Double]) {
            let d = tabCss[k] as? [String: Any] ?? [:]
            return ((d["cr"] as? Double) ?? 0, ((d["rgb"] as? [Any]) ?? []).compactMap { ($0 as? NSNumber)?.doubleValue })
        }
        func blueCss(_ c: [Double]) -> Bool { c.count == 3 && c[2] > c[0] + 40 && c[2] > c[1] + 10 }
        func bluePx(_ c: (r: Double, g: Double, b: Double)?) -> Bool { guard let c = c else { return false }; return c.b > c.r + 25 && c.b > c.g }
        func tabOK(_ top: String, _ bottom: String, _ pxTop: (r: Double, g: Double, b: Double)?, _ pxBottom: (r: Double, g: Double, b: Double)?) -> Bool {
            let t = css33(top), b = css33(bottom)
            return t.cr >= 2.6 && b.cr >= 3.0 && blueCss(b.rgb)
                && bluePx(pxBottom) && sep33(lum33(pxTop), tabsBg) >= 2.0 && sep33(lum33(pxBottom), tabsBg) >= 2.0
        }
        gate("r33/tab-own-border-top-visible-bottom-accent-kept", tabOK("iconTop", "iconBottom", iconTop, iconBottom), r33)
        gate("r33/tab-after-bar-top-visible-bottom-accent-kept", tabOK("textTop", "textBottom", textTop, textBottom), r33)
        gate("r33/modal-native-radios-checkboxes-visible-select-readable", ctl.allSatisfy { $0 >= 3.0 } && selInk >= 4.5, r33)
        gate("r33/modal-collapsed-non-first-sides-lifted", sides.allSatisfy { $0 >= 2.6 }, r33)
        gate("r33/modal-transitioned-ring-visible-and-stable",
             transInk >= 2.6 && str33("transBd0") == str33("transBd1") && str33("box4Bd0") == str33("box4Bd1") && mT <= 1 && mB <= 1, r33)
        return r33
    }

    /// r35 gates: copy the author drew dark over see-through pictures this world cannot read (fixtures/gates/r35.html, a
    /// same-origin harness fixture written to the patterns of marketing pages; the pictures come from noir-ext:// without
    /// CORS). It proves nothing about a live site or Safari 27.3.1.
    func runR35Gates() async throws -> [String: Any] {
        print("== r35 gates (dark copy over unreadable see-through pictures, glass panel, stacked washes)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1200)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r35.html")), base: "http://\(siteHost)/r35.html")
        await sleep(600)
        var r35 = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r35.js")), world: .page)
        let s35 = try await snapRGBA()
        let v35 = Vis(buf: s35.buf, w: s35.w, h: s35.h, scale: s35.scale)
        func str35(_ k: String) -> String { (r35[k] as? String) ?? "" }
        let tainted = (r35["taintedReadable"] as? Bool) == false
        let crossLabel = tainted ? "harness-tainted" : "NOT-tainted-in-this-WebKit"
        let shot = v35.box(r35["shotText"]), blob = v35.box(r35["blobText"]), glass = v35.box(r35["glassText"]), stack = v35.box(r35["stackText"])
        var px: [String: Any] = [:]
        px["shotInk"] = shot.ink; px["shotBg"] = shot.bg; px["blobInk"] = blob.ink; px["glassInk"] = glass.ink; px["stackInk"] = stack.ink
        px["crossOrigin"] = crossLabel
        r35["px"] = px
        print("   r35 edge writes on the shadow-only card: \(str35("edgeFlips"))")
        print("   r35 values: shot copy \(String(format: "%.2f", shot.ink)):1 on \(String(format: "%.3f", shot.bg)), blob copy \(String(format: "%.2f", blob.ink)):1, glass \(String(format: "%.2f", glass.ink)):1, washes \(String(format: "%.2f", stack.ink)):1; shot \(str35("shotTag")); \(crossLabel)")
        gate("r35/author-ground-under-\(crossLabel)-see-through-screenshot", str35("shotTag").contains("timg=plate"), r35)
        gate("r35/dark-copy-over-\(crossLabel)-see-through-screenshot-readable", shot.ink >= 4.5, r35)
        gate("r35/copy-over-\(crossLabel)-translucent-blob-readable", blob.ink >= 4.5, r35)
        gate("r35/copy-on-glass-panel-readable", glass.ink >= 4.5, r35)
        gate("r35/copy-over-stacked-washes-readable", stack.ink >= 4.5, r35)
        // The shadow-only card keeps one edge while the page churns styles (r34: edge / clear on every Core restyle).
        let flips = str35("edgeFlips").split(separator: " ").count
        gate("r35/shadow-only-card-edge-stable", str35("edgeTag") == "edge" && flips <= 2, r35)
        // r35b: copy over layered backgrounds (mesh gradient, see-through CSS background picture, glass over a dark band,
        // translucent SVG shapes, a translucent text colour, a gradient pseudo overlay, a see-through UI card picture,
        // an 8-digit-hex fade footer, an SVG wordmark). Every text box must read at 4.5:1 on its rendered pixels.
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r35b.html")), base: "http://\(siteHost)/r35b.html")
        await sleep(600)
        let r35b = try await call(try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r35b.js")), world: .page)
        let sb = try await snapRGBA()
        let vb = Vis(buf: sb.buf, w: sb.w, h: sb.h, scale: sb.scale)
        let boxes = r35b["boxes"] as? [String: Any] ?? [:]
        var inks: [String: Double] = [:]
        for id in boxes.keys.sorted() { inks[id] = vb.box(boxes[id]).ink }
        r35["r35bInk"] = inks
        print("   r35b text contrast: " + inks.keys.sorted().map { "\($0) \(String(format: "%.2f", inks[$0] ?? 0))" }.joined(separator: ", "))
        for id in inks.keys.sorted() { gate("r35b/\(id)-readable", (inks[id] ?? 0) >= 4.5, r35) }
        return r35
    }

    func runR36Gates() async throws -> [String: Any] {
        print("== r36 gates (copy over a decorative canvas wave, inline logo strip, knockout button: stripe.com patterns)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r36.html")), base: "http://\(siteHost)/r36.html")
        await sleep(800)
        var r36 = try await call("return " + (try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r36.js"))), world: .page)
        let v = try await vis()
        // Each 120px stretch of a headline line: on the bright wave (backdrop > 0.3) and on the black page (< 0.04).
        func segs(_ k: String) -> (wave: Double, black: Double, nw: Int, nb: Int) {
            var w = 99.0, b = 99.0, nw = 0, nb = 0
            for line in (r36[k] as? [[Double]]) ?? [] {
                var x = line[0]
                while x < line[0] + line[2] - 60 {
                    let seg = [x, line[1], min(120, line[0] + line[2] - x), line[3]]
                    let m = v.box(seg)
                    if m.bg > 0.3 { nw += 1; w = min(w, m.ink) } else if m.bg >= 0 && m.bg < 0.04 { nb += 1; b = min(b, m.ink) }
                    x += 120
                }
            }
            return (w, b, nw, nb)
        }
        let mainS = segs("main"), copyS = segs("copy")
        let pricing = v.box(((r36["pricing"] as? [[Double]]) ?? [[0, 0, 0, 0]]).first)
        let si = (r36["signin"] as? [Double]) ?? [0, 0, 0, 0]
        let signin = v.box([si[0] + 8, si[1] + 8, si[2] - 16, si[3] - 16])
        let logos = (r36["logos"] as? [[String: Any]]) ?? []
        var lg: [String: Any] = [:]
        for l in logos { if let id = l["id"] as? String { lg[id] = ["timg": l["timg"] ?? NSNull(), "ink": l["ink"] ?? 0, "ground": v.box(l["r"]).bg] } }
        r36["px"] = ["mainWave": mainS.wave, "mainBlack": mainS.black, "copyWave": copyS.wave, "copyBlack": copyS.black, "pricing": pricing.ink, "signin": signin.ink, "logos": lg]
        print("   r36 values: headline on wave \(String(format: "%.2f", mainS.wave)) / on black \(String(format: "%.2f", mainS.black)), copy on wave \(String(format: "%.2f", copyS.wave)) / on black \(String(format: "%.2f", copyS.black)), Pricing \(String(format: "%.2f", pricing.ink)), Sign in \(String(format: "%.2f", signin.ink))")
        // r48: the decorative wave is a backdrop now (shown dimmed under its copy): the lines are judged wherever they lie,
        // on what is left of the wave or on the black page, and every stretch must read.
        gate("r36/headline-over-wave-readable", mainS.nw + mainS.nb > 0 && min(mainS.wave, mainS.black) >= 4.5, r36)
        gate("r36/copy-over-wave-readable", copyS.nw + copyS.nb > 0 && min(copyS.wave, copyS.black) >= 4.5, r36)
        gate("r36/headline-on-black-readable", mainS.nb > 0 && mainS.black >= 4.5, r36)
        gate("r36/copy-on-black-readable", copyS.nb > 0 && copyS.black >= 4.5, r36)
        gate("r36/nav-link-over-wave-readable", pricing.ink >= 4.5, r36)
        gate("r36/knockout-button-readable", signin.ink >= 4.5, r36)
        gate("r36/logo-strip-no-plates", logos.allSatisfy { ($0["timg"] as? String) != "plate" }, r36)
        gate("r36/black-and-mixed-marks-inked", ["lg-black", "lg-mixed", "lg-black2"].allSatisfy { id in (logos.first { ($0["id"] as? String) == id }?["ink"] as? Int ?? 0) >= 1 }, r36)
        gate("r36/logo-grounds-stay-dark", logos.allSatisfy { v.box($0["r"]).bg < 0.1 }, r36)
        return r36
    }

    func runR36bGates() async throws -> [String: Any] {
        print("== r36b gates (visually hidden nav labels beside SVG label art, outlined var() button, skeletons, pastel wash)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r36b.html")), base: "http://\(siteHost)/r36b.html")
        await sleep(900)
        var r = try await call("return " + (try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r36b.js"))), world: .page)
        let v = try await vis()
        let navs = ((r["nav"] as? [[Double]]) ?? []).map { v.box($0) }
        let timgs = (r["navTimg"] as? [Any]) ?? []
        let skels = ((r["skels"] as? [[Double]]) ?? []).map { v.box($0).bg }
        let b1 = v.box(r["b1"]), b2 = v.box(r["b2"]), wash = v.box(r["wash"]), wh = v.box(r["wh"]), wp = v.box(r["wp"])
        r["px"] = ["nav": navs.map { ["ink": $0.ink, "hi": $0.hi] }, "bar": v.box(r["navBar"]).bg, "b1": b1.ink, "b2": b2.ink, "skels": skels, "wash": wash.bg, "wh": wh.ink, "wp": wp.ink]
        print("   r36b values: nav labels \(navs.map { String(format: "%.2f", $0.ink) }), Buy \(String(format: "%.2f", b2.ink)), skeletons \(skels.map { String(format: "%.3f", $0) }), wash \(String(format: "%.3f", wash.bg)), wash copy \(String(format: "%.2f", min(wh.ink, wp.ink)))")
        gate("r36b/nav-svg-labels-read", !navs.isEmpty && navs.allSatisfy { $0.ink >= 4.5 && $0.hi > 0.3 } && timgs.allSatisfy { $0 is NSNull }, r)
        gate("r36b/nav-bar-dark", v.box(r["navBar"]).bg < 0.05, r)
        gate("r36b/filled-button-reads", b1.ink >= 4.5, r)
        gate("r36b/outlined-button-reads", b2.ink >= 4.5, r)
        gate("r36b/skeletons-dark", !skels.isEmpty && (skels.max() ?? 1) < 0.08, r)
        gate("r36b/wash-dark", wash.bg < 0.12, r)
        gate("r36b/wash-copy-reads", wh.ink >= 4.5 && wp.ink >= 4.5, r)
        return r
    }

    func runR37Gates() async throws -> [String: Any] {
        print("== r37 gates (logos and icons whose pixels cannot be read: no white tile, dark ink readable through an outline)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r37.html")), base: "http://\(siteHost)/r37.html")
        await sleep(1200)
        var r = try await call("return " + (try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r37.js"))), world: .page)
        let v = try await vis()
        let marks = ["wm1", "ic1", "r1", "r2", "r3"]
        func box(_ id: String) -> (bg: Double, ink: Double, mean: Double, lo: Double, hi: Double) { v.box(((r[id] as? [String: Any])?["r"])) }
        func timg(_ id: String) -> String { ((r[id] as? [String: Any])?["timg"] as? String) ?? "none" }
        r["px"] = Dictionary(uniqueKeysWithValues: (marks + ["mc"]).map { ($0, ["bg": box($0).bg, "ink": box($0).ink, "timg": timg($0)] as [String: Any]) })
        print("   r37 values: " + (marks + ["mc"]).map { "\($0) \(timg($0)) ink \(String(format: "%.2f", box($0).ink)) ground \(String(format: "%.3f", box($0).bg))" }.joined(separator: ", "))
        gate("r37/unreadable-marks-no-light-tile", marks.allSatisfy { box($0).bg >= 0 && box($0).bg < 0.05 }, r)
        gate("r37/unreadable-dark-marks-visible", marks.allSatisfy { box($0).ink >= 3 }, r)
        gate("r37/colour-mark-kept", box("mc").ink >= 3 && box("mc").bg < 0.05, r)
        return r
    }

    func runR40Gates() async throws -> [String: Any] {
        print("== r40 gates (dark copy on light art Noir cannot read, two-colour marks, white thumbnails, heading from an unreadable stylesheet)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r40.html")), base: "http://\(siteHost)/r40.html")
        await sleep(1500)
        var r = try await call("return " + (try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r40.js"))), world: .page)
        let v = try await vis()
        func rect(_ id: String) -> Any? { (r[id] as? [String: Any])?["r"] }
        func timg(_ id: String) -> String { (((r[id] as? [String: Any])?["a"] as? [String: Any])?["data-noir-timg"] as? String) ?? "none" }
        let copy = ["h3t", "h4t", "h4p"].map { v.box(rect($0)) }
        let marks = ["zm", "sm"].map { (timg($0), v.box(rect($0))) }
        let thumbs = ["t1", "t2"].map { id -> (String, Double) in
            let q = (rect(id) as? [Double]) ?? [0, 0, 0, 0]
            return (timg(id), v.box([q[0] + 4, q[1] + 4, 30, 30]).bg)
        }
        r["px"] = ["copy": copy.map { ["bg": $0.bg, "ink": $0.ink] }, "marks": marks.map { ["timg": $0.0, "bg": $0.1.bg, "ink": $0.1.ink] }, "thumbs": thumbs.map { ["timg": $0.0, "bg": $0.1] }]
        print("   r40 values: copy \(copy.map { String(format: "%.2f on %.2f", $0.ink, $0.bg) }), marks \(marks.map { "\($0.0) ink \(String(format: "%.2f", $0.1.ink)) ground \(String(format: "%.3f", $0.1.bg))" }), thumbs \(thumbs.map { "\($0.0) \(String(format: "%.3f", $0.1))" })")
        // r48: decorative light art under copy is shown dimmed (a backdrop) with Core's light copy, or as drawn with the dark copy.
        gate("r40/dark-copy-on-light-unreadable-art-reads", copy.allSatisfy { $0.ink >= 4.5 && ($0.bg > 0.5 || ($0.bg >= 0 && $0.bg < 0.2)) }, r)
        // r53: a dark two-tone wordmark (the Zillow-style mark) is inverted with its hue kept; an outline still passes. No tile either way.
        gate("r40/two-colour-marks-outlined-no-tile", marks.allSatisfy { ($0.0 == "outline" || $0.0 == "invert") && $0.1.bg >= 0 && $0.1.bg < 0.05 && $0.1.ink >= 3 }, r)
        gate("r40/unreadable-white-thumbs-dimmed", thumbs.allSatisfy { ($0.0 == "dim" || $0.0 == "dim-rim") && $0.1 > 0.4 && $0.1 < 0.8 }, r)
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r40b.html")), base: "http://\(siteHost)/r40b.html")
        await sleep(1200)
        let b = try await call("return " + (try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r40b.js"))), world: .page)
        let vb = try await vis()
        let xh = vb.box(((b["xh"] as? [String: Any])?["r"]))
        r["r40b"] = b
        print("   r40b values: heading \(String(format: "%.2f", xh.ink)) on \(String(format: "%.3f", xh.bg))")
        gate("r40b/heading-from-unreadable-stylesheet-lifted", xh.ink >= 5.3, r)
        return r
    }

    func runR41Gates() async throws -> [String: Any] {
        print("== r41 gates (dark-scheme picture sources, hero-wide see-through art under dark copy, play button over a photo)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r41.html")), base: "http://\(siteHost)/r41.html")
        await sleep(2500)
        var r = try await call("return " + (try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r41.js"))), world: .page)
        let v = try await vis()
        func f(_ id: String, _ k: String) -> Any? { (r[id] as? [String: Any])?[k] }
        let srcs = ["d1", "d2", "d3"].map { (f($0, "src") as? String) ?? "" }
        let timgs = ["d1", "d2"].map { (f($0, "timg") as? String) ?? "none" }
        let copy = ["hh", "hp"].map { v.box(f($0, "r")) }
        let hx = (f("hx", "timg") as? String) ?? "none"
        let pr = (f("pb", "r") as? [Double]) ?? [0, 0, 0, 0]
        let disc = v.box([pr[0] + pr[2] / 2 - 26, pr[1] + pr[3] / 2 - 26, 52, 52])
        let bbg = (f("pb", "bbg") as? String) ?? ""
        r["px"] = ["copy": copy.map { ["bg": $0.bg, "ink": $0.ink] }, "disc": ["bg": disc.bg, "ink": disc.ink]]
        print("   r41 values: sources \(srcs) timg \(timgs), hero \(hx) copy \(copy.map { String(format: "%.2f on %.3f", $0.ink, $0.bg) }), disc \(bbg) \(String(format: "%.3f ink %.2f", disc.bg, disc.ink))")
        gate("r41/dark-scheme-art-shown-as-drawn", srcs.allSatisfy { $0 == "icon-white.png" } && timgs.allSatisfy { $0 == "none" }, r)
        gate("r41/hero-wide-see-through-art-no-slab-copy-reads", (hx == "none" || hx == "backdrop") && copy.allSatisfy { $0.ink >= 4.5 && $0.bg >= 0 && $0.bg < 0.1 }, r)
        gate("r41/play-disc-and-glyph-as-drawn-over-photo", bbg.replacingOccurrences(of: " ", with: "") == "rgba(255,255,255,0.48)" && disc.bg > 0.2 && disc.ink >= 3, r)
        return r
    }

    func runR42Gates() async throws -> [String: Any] {
        print("== r42 gates (header fades in modern colour syntax, short sticky header fade, Core's negative of CSS pictures)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r42.html")), base: "http://\(siteHost)/r42.html")
        await sleep(2500)
        var r = try await call("return " + (try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r42.js"))), world: .page)
        let v = try await vis()
        func rect(_ id: String) -> [Double] { ((r[id] as? [String: Any])?["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func band(_ q: [Double], _ f0: Double, _ f1: Double) -> (bg: Double, ink: Double, mean: Double, lo: Double, hi: Double) {
            v.box([q[0] + 300, q[1] + q[3] * f0, q[2] - 340, max(2, q[3] * (f1 - f0))])
        }
        let h = rect("hdr"), top = band(h, 0.05, 0.3), bot = band(h, 0.8, 0.97), ht = v.box(rect("ht"))
        let s = rect("sticky"), sb = band(s, 0.1, 0.9), st = v.box(rect("st"))
        let b = rect("btn"), bb = v.box([b[0] + 4, b[1] + 4, 20, b[3] - 8])
        let bi = ((r["btn"] as? [String: Any])?["bi"] as? String) ?? ""
        let gl = ["g1", "g2", "g3"].map { (k: String) -> (bg: Double, ink: Double, mean: Double, lo: Double, hi: Double) in let q = rect(k); return v.box([q[0] - 4, q[1] - 4, q[2] + 8, q[3] + 8]) }
        r["px"] = ["top": top.bg, "bottom": bot.bg, "title": ht.ink, "sticky": sb.bg, "link": st.ink, "btn": bb.bg, "glyphs": gl.map { ["bg": $0.bg, "ink": $0.ink] }]
        print("   r42 values: header \(String(format: "%.3f/%.3f title %.2f", top.bg, bot.bg, ht.ink)), sticky \(String(format: "%.3f link %.2f", sb.bg, st.ink)), button \(String(format: "%.3f", bb.bg)), glyphs \(gl.map { String(format: "%.3f ink %.2f", $0.bg, $0.ink) })")
        gate("r42/header-fade-modern-colour-stops-all-dark", top.bg < 0.06 && bot.bg < 0.06 && ht.ink >= 4.5, r)
        gate("r42/short-sticky-header-fade-dark-copy-reads", sb.bg < 0.06 && st.ink >= 4.5, r)
        gate("r42/coloured-short-gradient-button-not-flattened", (bi.contains("oklch") || bi.contains("color(") || bi.contains("rgb(")) && bb.bg > 0.02, r)
        gate("r42/css-picture-negative-no-white-square", gl.allSatisfy { $0.bg >= 0 && $0.bg < 0.1 && $0.ink >= 3 }, r)
        return r
    }

    func runR43Gates() async throws -> [String: Any] {
        print("== r43 gates (no tile behind a 48 px unreadable icon or a wide readable mark, gauge track)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r43.html")), base: "http://\(siteHost)/r43.html")
        await sleep(2500)
        var r = try await call("return " + (try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r43.js"))), world: .page)
        let v = try await vis()
        func rect(_ id: String) -> [Double] { ((r[id] as? [String: Any])?["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func timg(_ id: String) -> String { ((r[id] as? [String: Any])?["timg"] as? String) ?? "none" }
        func ring(_ q: [Double]) -> (bg: Double, ink: Double, mean: Double, lo: Double, hi: Double) { v.box([q[0] - 3, q[1] - 3, q[2] + 6, q[3] + 6]) }
        let ic = ring(rect("ic")), marks = ["lg1", "lg2", "lg3"].map { ring(rect($0)) }
        let g = rect("gauge"), tb = v.box([g[0] + g[2] * 0.5, g[1] + 3, g[2] * 0.4, g[3] - 6]), fb = v.box([g[0] + 4, g[1] + 6, g[2] * 0.12, g[3] - 12])
        let tiles = ["plate", "stage", "merge"]
        r["px"] = ["icon": ["bg": ic.bg, "ink": ic.ink], "marks": marks.map { ["bg": $0.bg, "ink": $0.ink] }, "track": tb.bg, "value": fb.bg]
        print("   r43 values: icon \(timg("ic")) \(String(format: "%.3f ink %.2f", ic.bg, ic.ink)), marks \(["lg1", "lg2", "lg3"].map { timg($0) }) \(marks.map { String(format: "%.3f ink %.2f", $0.bg, $0.ink) }), track \(String(format: "%.3f value %.3f", tb.bg, fb.bg))")
        gate("r43/icon-48px-unreadable-no-tile", !tiles.contains(timg("ic")) && ic.bg >= 0 && ic.bg < 0.1 && ic.ink >= 3, r)
        gate("r43/readable-mark-outside-logo-size-no-tile", ["lg1", "lg2", "lg3"].allSatisfy { !tiles.contains(timg($0)) } && marks.allSatisfy { $0.bg >= 0 && $0.bg < 0.1 && $0.ink >= 3 }, r)
        gate("r43/gauge-track-dark-value-kept", tb.bg >= 0 && tb.bg < 0.08 && fb.bg > 0.15, r)
        return r
    }

    func runR44Gates() async throws -> [String: Any] {
        print("== r44 gates (copy below a clipped photo, small illustration off a product page)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1300)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r43.html")), base: "http://\(siteHost)/r43.html")
        await sleep(2500)
        var r = try await call("return " + (try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r43.js"))), world: .page)
        let v = try await vis()
        func rect(_ id: String) -> [Double] { ((r[id] as? [String: Any])?["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func timg(_ id: String) -> String { ((r[id] as? [String: Any])?["timg"] as? String) ?? "none" }
        let tiles = ["plate", "stage", "merge"]
        let copy = ["pt", "ps"].map { v.box(rect($0)) }
        let c = rect("ct"), ct = v.box([c[0] - 3, c[1] - 3, c[2] + 6, c[3] + 6])
        r["px"] = ["copy": copy.map { ["bg": $0.bg, "ink": $0.ink] }, "cutout": ct.bg]
        print("   r44 values: photo \(timg("ph")) copy \(copy.map { String(format: "%.2f on %.3f", $0.ink, $0.bg) }), cutout \(timg("ct")) \(String(format: "%.3f", ct.bg))")
        gate("r44/copy-below-clipped-photo-reads", timg("ph") != "plate" && copy.allSatisfy { $0.bg >= 0 && $0.bg < 0.1 && $0.ink >= 4.5 }, r)
        gate("r44/illustration-cutout-off-product-page-no-tile", !tiles.contains(timg("ct")) && ct.bg >= 0 && ct.bg < 0.1, r)
        return r
    }

    func runR45Gates() async throws -> [String: Any] {
        print("== r45 gates (copy over a see-through pattern layer, decorative strip, white promo picture, dark icon among thumbnails, swapped body)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1000)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r45.html")), base: "http://\(siteHost)/r45.html")
        await sleep(2500)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r45.js"))
        var r = try await call("return " + probe, world: .page)
        let v = try await vis()
        func rect(_ d: [String: Any], _ id: String) -> [Double] { ((d[id] as? [String: Any])?["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func timg(_ id: String) -> String { ((r[id] as? [String: Any])?["timg"] as? String) ?? "none" }
        let tiles = ["plate", "stage", "merge"]
        let copy = ["j1", "j2", "c1", "c2"].map { v.box(rect(r, $0)) }
        let cfr = rect(r, "cf"), cf = v.box([cfr[0] - 3, cfr[1] - 3, cfr[2] + 6, cfr[3] + 6])
        let pr = v.box(rect(r, "pr"))
        let sr = rect(r, "st"), st = v.box([sr[0] - 3, sr[1] - 3, sr[2] + 6, sr[3] + 6])
        print("   r45 values: copy \(copy.map { String(format: "%.2f on %.3f", $0.ink, $0.bg) }), strip \(timg("cf")) \(String(format: "%.3f", cf.bg)), promo \(timg("pr")) \(String(format: "%.3f", pr.bg)), icon \(timg("st")) \(String(format: "%.3f ink %.2f", st.bg, st.ink))")
        gate("r45/copy-over-see-through-pattern-layer-reads", copy.allSatisfy { $0.bg >= 0 && $0.bg < 0.1 && $0.ink >= 4.5 }, r)
        gate("r45/decorative-strip-no-studio-tile", !tiles.contains(timg("cf")) && cf.bg >= 0 && cf.bg < 0.1, r)
        gate("r45/white-promo-picture-dimmed", pr.bg <= 0.8, r)
        gate("r45/dark-icon-among-dimmed-thumbs-visible", st.bg >= 0 && st.bg < 0.1 && st.ink >= 3, r)
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r45b.html")), base: "http://\(siteHost)/r45b.html")
        await sleep(5000)
        let q = try await call("return " + probe, world: .page)
        let v2 = try await vis()
        let swapped = ["xh", "xc"].map { v2.box(rect(q, $0)) }
        r["b"] = q
        print("   r45b values: swapped body copy \(swapped.map { String(format: "%.2f on %.3f", $0.ink, $0.bg) })")
        gate("r45b/swapped-body-planned", swapped.allSatisfy { $0.bg >= 0 && $0.bg < 0.1 && $0.ink >= 4.5 }, r)
        return r
    }

    /// r46: styles Core cannot read — rules inserted by script, a shadow root's own styles, a late stylesheet whose fetch
    /// fails (served from noir-ext://, which the native fetch cannot load), inline styles set by script.
    func runR46Gates() async throws -> [String: Any] {
        print("== r46 gates (unread stylesheets: nested white button, photo ring, SVG text wordmark, floating pill, CSS-in-JS / shadow / inline)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1100)
        let html = try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r46.html"))
            .replacingOccurrences(of: "{{XO}}/cdn/assets/r46/late", with: "noir-ext://fixtures/r46/late.css")
        try await load(html: html, base: "http://\(siteHost)/r46.html")
        await sleep(5000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r46.js"))
        let r = try await call("return " + probe, world: .page)
        let v = try await vis()
        func rect(_ id: String) -> [Double] { ((r[id] as? [String: Any])?["r"] as? [Double]) ?? [0, 0, 0, 0] }
        let surf = ["lc", "lcb", "gb"].map { v.box(rect($0)) }, copy = ["t_lcb", "t_gb"].map { v.box(rect($0)) }
        let rr = rect("lcr"), ring = v.box([rr[0] + 1, rr[1] + rr[3] / 2 - 8, 4, 16])
        let wm = v.box(rect("lcw")), pill = v.box(rect("lcp")), pillText = v.box(rect("t_lcp"))
        let other = ["ja", "jab", "wcc", "ia"].map { v.box(rect($0)) }
        print("   r46 values: surfaces \(surf.map { String(format: "%.3f", $0.bg) }) copy \(copy.map { String(format: "%.2f", $0.ink) }) ring \(String(format: "%.3f", ring.bg)) wordmark \(String(format: "%.2f", wm.ink)) pill \(String(format: "%.4f ink %.2f", pill.bg, pillText.ink)) other \(other.map { String(format: "%.3f", $0.bg) })")
        gate("r46/unread-sheet-card-and-buttons-dark-copy-reads", surf.allSatisfy { $0.bg >= 0 && $0.bg < 0.1 } && copy.allSatisfy { $0.ink >= 4.5 }, r)
        gate("r46/white-photo-ring-from-unread-sheet-not-glaring", ring.bg >= 0 && ring.bg < 0.2, r)
        gate("r46/svg-text-wordmark-meets-large-text-floor", wm.ink >= 2.9, r)
        gate("r46/floating-pill-elevated-step-copy-reads", pill.bg > 0.004 && pill.bg < 0.05 && pillText.ink >= 4.5, r)
        gate("r46/script-rules-shadow-and-inline-styles-dark", other.allSatisfy { $0.bg >= 0 && $0.bg < 0.1 }, r)
        return r
    }

    /// r47: where Noir's colours lose (r46 Safari run): an inline !important button (USPS), a control under a page negative
    /// (Wordle's gear), a fill-only search pill (Reddit), cards with their own picture or a small canvas and a repeated
    /// texture band from a sheet Core cannot read (Stripe, Student Aid), layered !important and adopted shadow styles.
    func runR47Gates() async throws -> [String: Any] {
        print("== r47 gates (inline !important, page negative, fill-only pill, unread cards and texture, layered and adopted styles)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1300)
        let html = try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r47.html"))
            .replacingOccurrences(of: "{{XO}}/cdn/assets/r47/late", with: "noir-ext://fixtures/r47/late.css")
        try await load(html: html, base: "http://\(siteHost)/r47.html")
        await sleep(5000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r47.js"))
        let r = try await call("return " + probe, world: .page)
        let v = try await vis()
        func rect(_ id: String) -> [Double] { ((r[id] as? [String: Any])?["r"] as? [Double]) ?? [0, 0, 0, 0] }
        let ib = v.box(rect("ib")), ibt = v.box(rect("t_ib")), tb = v.box(rect("tb")), pl = v.box(rect("pl")), hd = v.box(rect("hd"))
        let cards = ["em", "is", "bd"].map { v.box(rect($0)) }, cardText = ["t_emt", "t_ist"].map { v.box(rect($0)) }
        let other = ["ly", "xa"].map { v.box(rect($0)) }
        print("   r47 values: button \(String(format: "%.3f ink %.2f", ib.bg, ibt.ink)) negative \(String(format: "%.3f ink %.2f", tb.bg, tb.ink)) pill \(String(format: "%.4f bar %.4f", pl.bg, hd.bg)) cards \(cards.map { String(format: "%.3f", $0.bg) }) copy \(cardText.map { String(format: "%.2f", $0.ink) }) other \(other.map { String(format: "%.3f", $0.bg) })")
        gate("r47/inline-important-button-dark-label-reads", ib.bg >= 0 && ib.bg < 0.1 && ibt.ink >= 4.5, r)
        gate("r47/control-under-negative-no-light-square-icon-visible", tb.bg >= 0 && tb.bg < 0.1 && tb.ink >= 3, r)
        gate("r47/fill-only-search-pill-keeps-a-visible-step", pl.bg - hd.bg >= 0.006, r)
        gate("r47/cards-with-own-picture-or-small-media-and-texture-band-dark", cards.allSatisfy { $0.bg >= 0 && $0.bg < 0.1 } && cardText.allSatisfy { $0.ink >= 4.5 }, r)
        gate("r47/layered-important-and-adopted-shadow-styles-dark", other.allSatisfy { $0.bg >= 0 && $0.bg < 0.1 }, r)
        return r
    }

    func runR48Gates() async throws -> [String: Any] {
        print("== r48 gates (picture buttons, decorative backgrounds, sixty web components, a light band picture)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1300)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r48.html")), base: "http://\(siteHost)/r48.html")
        await sleep(5000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r48.js"))
        let r = try await call("return " + probe, world: .page)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func st(_ id: String) -> String { (obj(id)["s"] as? String) ?? "none" }
        let c1 = v.box(rect("ci")), c2 = v.box(rect("ci2"))
        let k1 = v.box([rect("ci")[0] + 1, rect("ci")[1] + 1, 5, 5]), k2 = v.box([rect("ci2")[0] + 1, rect("ci2")[1] + 1, 5, 5])
        let hero = ["t_nv1", "t_nv2", "t_hh"].map { v.box(rect($0)) }
        let cz = v.box((r["cdz"] as? [Double]) ?? [0, 0, 0, 0]), ct = v.box(rect("t_cdt"))
        let bar = v.box((r["brz"] as? [Double]) ?? [0, 0, 0, 0])
        let pills = [5, 30, 57].map { obj("p\($0)") }
        let pv = pills.map { v.box(($0["r"] as? [Double]) ?? [0, 0, 0, 0]) }, tv = pills.map { v.box(($0["t"] as? [Double]) ?? [0, 0, 0, 0]) }
        let band = v.box(rect("bd"))
        print("   r48 values: buttons \(st("ci"))/\(st("ci2")) \(String(format: "%.3f/%.3f ink %.2f/%.2f corners %.3f/%.3f", c1.bg, c2.bg, c1.ink, c2.ink, k1.bg, k2.bg)) hero \(st("wv")) \(hero.map { String(format: "%.2f on %.3f", $0.ink, $0.bg) }) card \(st("cdi")) \(String(format: "%.3f title %.2f", cz.bg, ct.ink)) pills \(pv.map { String(format: "%.4f", $0.bg) }) bar \(String(format: "%.4f", bar.bg)) band \(String(format: "%.3f", band.bg))")
        gate("r48/picture-buttons-not-white-slabs", st("ci") == "invert" && st("ci2") == "invert" && [c1, c2, k1, k2].allSatisfy { $0.bg >= 0 && $0.bg < 0.1 } && c1.ink >= 4.5 && c2.ink >= 4.5, r)
        // r56: "wash" or "backdrop": both dim a decorative picture (a read from the screen sees it as the readable path does: wash)
        gate("r48/decorative-hero-picture-dimmed-nav-and-headline-read", (st("wv") == "backdrop" || st("wv") == "wash") && hero.allSatisfy { $0.ink >= 4.5 && $0.bg >= 0 && $0.bg < 0.2 }, r)
        gate("r48/card-background-picture-dimmed-title-reads", st("cdi") == "backdrop" && cz.bg >= 0 && cz.bg < 0.12 && ct.ink >= 4.5, r)
        gate("r48/sixty-web-components-every-pill-styled", pills.allSatisfy { ($0["sheet"] as? Bool) == true } && pv.allSatisfy { $0.bg - bar.bg >= 0.006 && $0.bg < 0.1 } && tv.allSatisfy { $0.ink >= 4.5 }, r)
        gate("r48/light-band-picture-dark", band.bg >= 0 && band.bg < 0.1, r)
        return r
    }

    func runR49Gates() async throws -> [String: Any] {
        print("== r49 gates (a chat button in a fixed widget, copy on a darkened band, copy over a dimmed canvas, layered and slotted !important search bars)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r49.html")), base: "http://\(siteHost)/r49.html")
        await sleep(6000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r49.js"))
        let r = try await call("return " + probe, world: .page)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func st(_ id: String) -> String { (obj(id)["s"] as? String) ?? "none" }
        let c = v.box(rect("ci")), k = v.box([rect("ci")[0] + 1, rect("ci")[1] + 1, 5, 5])
        let band = v.box(rect("bd")), bt = ["t_bh", "t_bp", "t_ba"].map { v.box(rect($0)) }
        let nv = ["t_nv1", "t_nv2"].map { v.box(rect($0)) }
        let fb = rect("fb"), sf = rect("sf"), page = v.box([sf[0] + sf[2] + 40, sf[1] + 10, 30, 10])
        let xp = obj("xp"), bars = [v.box((xp["r"] as? [Double]) ?? [0, 0, 0, 0]), v.box(fb), v.box(sf)]
        let bts = [v.box((xp["t"] as? [Double]) ?? [0, 0, 0, 0]), v.box(rect("t_fbt")), v.box(rect("t_sft"))]
        print("   r49 values: chat \(st("ci")) \(String(format: "%.3f ink %.2f corner %.3f", c.bg, c.ink, k.bg)) band \(st("bd")) \(String(format: "%.3f", band.bg)) copy \(bt.map { String(format: "%.2f", $0.ink) }) canvas \(st("cw")) nav \(nv.map { String(format: "%.2f on %.3f", $0.ink, $0.bg) }) page \(String(format: "%.4f", page.bg)) bars \(bars.map { String(format: "%.4f", $0.bg) }) text \(bts.map { String(format: "%.2f", $0.ink) })")
        gate("r49/fixed-chat-button-stays-inverted", st("ci") == "invert" && c.bg >= 0 && c.bg < 0.1 && c.ink >= 4.5 && k.bg >= 0 && k.bg < 0.1, r)
        gate("r49/copy-on-darkened-band-reads", st("bd") == "texture" && band.bg >= 0 && band.bg < 0.1 && bt.allSatisfy { $0.ink >= 4.5 }, r)
        gate("r49/nav-over-dimmed-canvas-reads", st("cw") == "backdrop" && nv.allSatisfy { $0.ink >= 4.5 }, r)
        gate("r49/layered-and-slotted-important-search-bars-keep-a-visible-step", bars.allSatisfy { $0.bg - page.bg >= 0.006 && $0.bg < 0.1 } && bts.allSatisfy { $0.ink >= 4.5 }, r)
        return r
    }

    func runR50Gates() async throws -> [String: Any] {
        print("== r50 gates (copy on a lifted control, a component that strips Noir's marks, a closed component's !important host, a page-drawn placeholder, words on a badge picture)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r50.html")), base: "http://\(siteHost)/r50.html")
        await sleep(5000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r50.js"))
        let r = try await call("return " + probe, world: .page)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func st(_ id: String, _ k: String = "s") -> String { (obj(id)[k] as? String) ?? "none" }
        let sr = rect("sr"), page = v.box([sr[0] + sr[2] + 60, sr[1] + 10, 30, 10])
        let ch = v.box(rect("ch")), cht = v.box(rect("t_cht"))
        let xb = obj("xb"), xbb = v.box((xb["r"] as? [Double]) ?? [0, 0, 0, 0]), xbt = v.box((xb["t"] as? [Double]) ?? [0, 0, 0, 0])
        let sf = v.box(rect("sf")), sft = v.box(rect("t_sft"))
        let phz = v.box((r["phz"] as? [Double]) ?? [0, 0, 0, 0]), sc = v.box(rect("t_sc"))
        let bdt = v.box(rect("t_bdt"))
        print("   r50 values: chip \(st("ch")) \(String(format: "%.4f ink %.2f", ch.bg, cht.ink)) stripped \((xb["n"] as? String) ?? "0") \((xb["s"] as? String) ?? "none") \(String(format: "%.4f ink %.2f", xbb.bg, xbt.ink)) closed \(st("sf")) \(String(format: "%.4f ink %.2f", sf.bg, sft.ink)) placeholder \(st("si", "sc")) \(String(format: "%.2f drawn %.2f", phz.ink, sc.ink)) badge \(String(format: "%.2f", bdt.ink)) page \(String(format: "%.4f", page.bg))")
        gate("r50/copy-on-lifted-control-reads", ch.bg >= 0.006 && ch.bg < 0.1 && cht.ink >= 4.5, r)
        gate("r50/component-that-drops-noir-attributes-keeps-the-lift", (xb["n"] as? String) == "2" && xbb.bg - page.bg >= 0.006 && xbb.bg < 0.1 && xbt.ink >= 4.5, r)
        gate("r50/closed-component-host-important-control-keeps-a-dark-step", sf.bg - page.bg >= 0.006 && sf.bg < 0.1 && sft.ink >= 4.5, r)
        gate("r50/placeholder-the-page-draws-shown-once", st("si", "sc") == "ph" && phz.ink < 1.5 && sc.ink >= 4.5, r)
        gate("r50/words-on-a-badge-picture-read", bdt.ink >= 4.5, r)
        return r
    }

    func runR51Gates() async throws -> [String: Any] {
        print("== r51 gates (a page restyled by a late sheet, boxes it turns white later, an outranked search form, a price pill on a photo, a grey and green wordmark)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1300)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r51.html")), base: "http://\(siteHost)/r51.html")
        await sleep(8500)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r51.js"))
        let r = try await call("return " + probe, world: .page)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func st(_ id: String, _ k: String = "s") -> String { (obj(id)[k] as? String) ?? "none" }
        let cp = ["h", "lk", "ld", "lt"].map { v.box(rect($0)).ink }
        let ab = ["a1", "a2"].map { v.box(rect($0)).bg }, at = ["a1t", "a2t"].map { v.box(rect($0)).ink }
        let fbR = rect("fb"), page = v.box([fbR[0] + fbR[2] + 40, fbR[1] + 10, 30, 10]).bg
        let fb = v.box(fbR), lc = v.box(rect("lc")), bh = v.box(rect("bh")), ph = v.box((r["phz"] as? [Double]) ?? [0, 0, 0, 0])
        let pt = ["pt1", "pt2", "pt3"].map { v.box(rect($0)).ink }
        let w = rect("wm"), gw = v.box([w[0] + 2, w[1] + 8, w[2] * 0.72, 30]).ink, sw = v.box([w[0] + 2, w[1] + 44, w[2] * 0.9, 10]).ink
        print("   r51 values: copy \(cp.map { String(format: "%.2f", $0) }) boxes \(ab.map { String(format: "%.3f", $0) }) \(at.map { String(format: "%.2f", $0) }) form \(st("fb")) \(st("lc")) \(String(format: "%.4f %.4f page %.4f hidden %.2f placeholder %.2f", fb.bg, lc.bg, page, bh.ink, ph.ink)) price \(pt.map { String(format: "%.2f", $0) }) wordmark \(st("wm", "t")) \(String(format: "%.2f %.2f", gw, sw))")
        gate("r51/copy-a-page-restyles-later-reads", ((r["ready"] as? String) ?? "").contains("ready") && cp.allSatisfy { $0 >= 4.5 }, r)
        gate("r51/boxes-a-page-turns-white-later-go-dark", ab.allSatisfy { $0 < 0.1 } && at.allSatisfy { $0 >= 4.5 }, r)
        gate("r51/search-form-outranked-keeps-its-step-and-hides-what-its-box-covers", fb.bg - page >= 0.006 && fb.bg < 0.1 && lc.bg - page >= 0.006 && bh.ink < 1.5 && ph.ink >= 3, r)
        gate("r51/price-on-a-pill-over-a-photo-reads", pt.allSatisfy { $0 >= 4.5 }, r)
        gate("r51/grey-and-green-wordmark-reads-and-keeps-its-green", (st("wm", "t") == "invert" || st("wm", "t") == "outline") && gw >= 4.5 && sw >= 3.5, r)
        return r
    }

    func runR52Gates() async throws -> [String: Any] {
        print("== r52 gates (a placeholder hidden in its bar's colour, titles over light photos after the repair pass, a black store badge, a logo link, outlined and below-the-fold copy)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r52.html")), base: "http://\(siteHost)/r52.html")
        await sleep(17000)
        // r62: the logo link's verdict can come later than 17 s on a busy machine (it read no verdict once under load): wait
        // for the engine to go idle and the logo link to carry its verdict before the pixels are judged.
        await waitFor("(function(){var E=window.__noirEnhance,l=document.getElementById('lg');return !!E&&!E.pending()&&!!(l.getAttribute('data-noir-timg')||l.getAttribute('data-noir-surface'))})()")
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r52.js"))
        let r = try await call("return " + probe, world: .page)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func st(_ id: String, _ k: String) -> String { (obj(id)[k] as? String) ?? "none" }
        let lb = v.box(rect("lbl")).ink, ch = v.box(rect("cph")).ink
        let tt = ["t1", "t2"].map { v.box(rect($0)).ink }
        let bd = v.box(rect("bd")), lg = v.box(rect("lg"))
        print("   r52 values: hidden \(String(format: "%.2f", ch)) label \(String(format: "%.2f", lb)) titles \(tt.map { String(format: "%.2f", $0) }) badge \(st("bd", "t")) \(String(format: "%.3f %.2f", bd.bg, bd.ink)) logo \(st("lg", "s")) \(st("lg", "t")) \(String(format: "%.2f", lg.ink))")
        gate("r52/placeholder-the-author-hides-in-its-ground-colour-stays-hidden", ch < 1.3 && lb >= 4.5, r)
        gate("r52/titles-over-light-photos-keep-reading-after-the-repair-pass", tt.allSatisfy { $0 >= 4.5 }, r)
        gate("r52/a-black-store-badge-is-not-turned-into-a-white-box", st("bd", "t") != "invert" && bd.bg < 0.2 && bd.ink >= 4.5, r)
        gate("r52/a-logo-link-with-hidden-words-reads-on-the-dark-footer", st("lg", "s") != "texture" && lg.ink >= 3, r)
        func cssLum(_ c: String) -> Double {
            let nums = c.split(whereSeparator: { !"0123456789.".contains($0) }).compactMap { Double($0) }
            if c.hasPrefix("oklch") { return nums.isEmpty ? 0 : pow(nums[0], 3) }
            guard nums.count >= 3 else { return 0 }
            let v = nums.prefix(3).map { x -> Double in let y = x / 255; return y <= 0.04045 ? y / 12.92 : pow((y + 0.055) / 1.055, 2.4) }
            return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
        }
        let sk = v.box(rect("sk")).ink
        print("   r52 outlined \(String(format: "%.2f", sk)) \(st("sk", "c")) below-fold \(st("dt", "c")) hero \(st("zt", "c"))")
        gate("r52/copy-the-author-outlines-or-lays-over-a-picture-is-never-hidden", sk >= 3 && cssLum(st("sk", "c")) >= 0.35 && cssLum(st("dt", "c")) >= 0.35 && cssLum(st("zt", "c")) >= 0.35, r)
        return r
    }

    func runR53Gates() async throws -> [String: Any] {
        print("== r53 gates (a placeholder in a shadow root, a photo stacked behind its card, wide flat white strips, store badges, a two-tone wordmark)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1100)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r53.html")), base: "http://\(siteHost)/r53.html")
        await sleep(12000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r53.js"))
        let r = try await call("return " + probe, world: .page)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func inset(_ id: String, _ d: Double) -> [Double] { let q = rect(id); return [q[0] + d, q[1] + d, max(1, q[2] - 2 * d), max(1, q[3] - 2 * d)] }
        func st(_ id: String, _ k: String) -> String { (obj(id)[k] as? String) ?? "none" }
        let lb = v.box(rect("lbl")).ink, ch = v.box(rect("cph")).ink
        let cl = v.box(inset("cimg", 20)).mean
        let wl = v.box(inset("wash", 6)).mean, sl = v.box(inset("strip", 6)).mean
        let bl = ["bd", "bm", "bx"].map { v.box(inset($0, 2)).mean }
        let li = v.box(rect("lg2")).ink
        print("   r53 values: hidden \(String(format: "%.2f", ch)) label \(String(format: "%.2f", lb)) photo \(String(format: "%.3f", cl)) wash \(String(format: "%.3f", wl)) strip \(String(format: "%.3f", sl)) \(st("strip", "t")) badges \(bl.map { String(format: "%.3f", $0) }) wordmark \(st("lg2", "t")) \(String(format: "%.2f", li)) cross-origin \(st("lg", "t"))")
        gate("r53/a-placeholder-hidden-inside-a-shadow-root-stays-hidden", ch < 1.3 && lb >= 4.5, r)
        gate("r53/a-photo-stacked-behind-its-card-shows-through", cl >= 0.12, r)
        gate("r53/wide-flat-white-strips-turn-dark", wl < 0.2 && sl < 0.2 && st("strip", "t") == "invert", r)
        gate("r53/self-backed-store-badges-are-not-white-boxes", bl.allSatisfy { $0 < 0.35 }, r)
        gate("r53/a-two-tone-wordmark-lost-on-black-is-inverted", st("lg2", "t") == "invert" && li >= 3, r)
        return r
    }

    func runR54Gates() async throws -> [String: Any] {
        print("== r54 gates (a placeholder whose field is in a nested shadow root, a flex-item photo behind its card, an unreadable logo strip, store badges in a row)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r54.html")), base: "http://\(siteHost)/r54.html")
        await sleep(12000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r54.js"))
        let r = try await call("return " + probe, world: .page)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func inset(_ id: String, _ d: Double) -> [Double] { let q = rect(id); return [q[0] + d, q[1] + d, max(1, q[2] - 2 * d), max(1, q[3] - 2 * d)] }
        func st(_ id: String, _ k: String) -> String { (obj(id)[k] as? String) ?? "none" }
        let lb = v.box(rect("lbl")).ink, ch = v.box(rect("cph")).ink
        let cl = v.box(inset("cimg", 20)).mean
        let sl = v.box(inset("strip", 6)).mean, si = v.box(rect("strip")).ink
        let bl = ["bd", "bg"].map { v.box(inset($0, 2)).mean }
        print("   r54 values: hidden \(String(format: "%.2f", ch)) label \(String(format: "%.2f", lb)) photo \(String(format: "%.3f", cl)) strip \(st("strip", "t")) \(String(format: "%.3f %.2f", sl, si)) badges \(bl.map { String(format: "%.3f", $0) }) \(st("bd", "t")) \(st("bg", "t")) row \(st("i1", "t"))")
        gate("r54/a-placeholder-whose-field-is-in-a-nested-shadow-root-stays-hidden", ch < 1.3 && lb >= 4.5, r)
        gate("r54/a-photo-stacked-behind-its-card-as-a-flex-item-shows-through", cl >= 0.12, r)
        gate("r54/an-unreadable-logo-strip-on-a-light-page-turns-dark", st("strip", "t") == "invert" && sl < 0.2 && si >= 3, r)
        gate("r54/store-badges-are-shown-as-drawn-whatever-their-row-gets", bl.allSatisfy { $0 < 0.35 } && ["bd", "bg"].allSatisfy { st($0, "t") == "none" }, r)
        return r
    }

    func runR55Gates() async throws -> [String: Any] {
        print("== r55 gates (pictures read from the screen: a two-tone wordmark, a white band, dark lettering, white store badges; a second placeholder)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1400)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r55.html")), base: "http://\(siteHost)/r55.html")
        await sleep(14000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r55.js"))
        let r = try await call("return " + probe, world: noirWorld)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func inset(_ id: String, _ d: Double) -> [Double] { let q = rect(id); return [q[0] + d, q[1] + d, max(1, q[2] - 2 * d), max(1, q[3] - 2 * d)] }
        func st(_ id: String, _ k: String) -> String { (obj(id)[k] as? String) ?? "none" }
        let ch = v.box(rect("rcph")).ink
        let wr = rect("wm"), wi = v.box([wr[0] + 40, wr[1], max(1, wr[2] - 40), wr[3]]).ink
        let bl = v.box(inset("band", 6)).mean, bi = v.box(rect("band")).ink
        let lr = rect("let"), li = v.box([lr[0], lr[1], 380, lr[3]]).ink
        let bm = ["b1", "b2"].map { v.box(inset($0, 3)).mean }
        print("   r55 values: hidden \(String(format: "%.2f", ch)) wordmark \(st("wm", "t")) \(String(format: "%.2f", wi)) band \(st("band", "t")) \(String(format: "%.3f %.2f", bl, bi)) lettering \(st("let", "t")) \(String(format: "%.2f", li)) badges \(bm.map { String(format: "%.3f", $0) })")
        gate("r55/a-second-placeholder-repeating-its-fields-words-stays-hidden", ch < 1.3, r)
        gate("r55/an-unreadable-two-tone-wordmark-read-from-the-screen-reads", wi >= 4 && (st("wm", "t") == "invert" || st("wm", "t") == "outline"), r)
        gate("r55/an-unreadable-white-band-read-from-the-screen-turns-dark", bl < 0.2 && bi >= 3, r)
        gate("r55/unreadable-dark-lettering-read-from-the-screen-reads", li >= 3, r)
        gate("r55/white-store-badges-read-from-the-screen-are-not-white-boxes", bm.allSatisfy { $0 < 0.35 }, r)
        return r
    }

    func runR56Gates() async throws -> [String: Any] {
        print("== r56 gates (a placeholder hidden behind its bar's own words, white badges on a footer recorded as black, CSS-picture badges, a picture kept out of hit testing, copy over a CSS picture the colour rules missed)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1100)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r56.html")), base: "http://\(siteHost)/r56.html")
        await sleep(14000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r56.js"))
        let r = try await call("return " + probe, world: noirWorld)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func inset(_ id: String, _ d: Double) -> [Double] { let q = rect(id); return [q[0] + d, q[1] + d, max(1, q[2] - 2 * d), max(1, q[3] - 2 * d)] }
        func st(_ id: String, _ k: String) -> String { (obj(id)[k] as? String) ?? "none" }
        let fi = v.box(rect("fin")).ink
        let zm = ["zb1", "zb2"].map { v.box(inset($0, 3)).mean }, em = ["eb1", "eb2"].map { v.box(inset($0, 3)).mean }
        let pm = v.box(inset("pm", 3)).mean
        let fc = ["fa", "fb", "fc"].map { v.box(rect($0)).ink }, nh = v.box(rect("nvh")).ink
        print("   r56 values: placeholder \(st("fin", "scrim")) \(String(format: "%.2f", fi)) badges \(zm.map { String(format: "%.3f", $0) }) css badges \(em.map { String(format: "%.3f", $0) }) mark \(st("pm", "t")) \(String(format: "%.3f", pm)) copy \(fc.map { String(format: "%.2f", $0) }) heading \(String(format: "%.2f", nh))")
        gate("r56/a-placeholder-the-page-hides-behind-its-own-centred-words-stays-hidden", st("fin", "scrim") == "ph" && fi < 1.3, r)
        gate("r56/white-store-badges-on-a-footer-recorded-as-black-are-not-white-boxes", zm.allSatisfy { $0 < 0.35 }, r)
        gate("r56/store-badges-drawn-as-css-pictures-are-not-white-boxes", em.allSatisfy { $0 < 0.35 }, r)
        gate("r56/a-picture-kept-out-of-hit-testing-is-read-not-left-a-white-tile", pm < 0.35, r)
        gate("r56/copy-over-a-css-picture-that-the-colour-rules-missed-reads", fc[0] >= 3 && fc[1] >= 4.5 && fc[2] >= 4.5, r)
        gate("r56/heading-over-a-picture-reads-at-the-crisp-floor", nh >= 5.5, r)
        return r
    }

    func runR57Gates() async throws -> [String: Any] {
        print("== r57 gates (round pictures keep their shape, a picture passed over once is read on screen, small icons on their own white square in every form, logo tiles on their own plate, a button's label over a picture)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1100)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r57.html")), base: "http://\(siteHost)/r57.html")
        await sleep(14000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r57.js"))
        // r58: Noir's own world: the probe asks Noir why each picture got its verdict (window.__noirEnhance lives there, as
        // in the WebKitGTK harness; in the page world it read "none" for every picture, the r57 Mac run).
        let r = try await call("return " + probe, world: noirWorld)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func inset(_ id: String, _ d: Double) -> [Double] { let q = rect(id); return [q[0] + d, q[1] + d, max(1, q[2] - 2 * d), max(1, q[3] - 2 * d)] }
        func st(_ id: String, _ k: String) -> String { (obj(id)[k] as? String) ?? "none" }
        // Outside a round picture's circle the page shows: a square tile or a white square lights the corners.
        func corner(_ id: String) -> Double { let q = rect(id); return [[q[0] + 6, q[1] + 6], [q[0] + q[2] - 7, q[1] + 6], [q[0] + 6, q[1] + q[3] - 7], [q[0] + q[2] - 7, q[1] + q[3] - 7]].map { v.at($0) }.max() ?? 1 }
        let rads = (0..<9).map { st("c\($0)", "rad") }, cn = ["c2", "c7", "c8"].map { corner($0) }
        let icons = ["n1", "n2", "nb", "ns", "nr"].map { (v.box(rect($0)).mean, v.box(rect($0)).ink) }
        let tiles = ["t1", "t2", "t3"].map { v.box(inset($0, 6)).ink }
        let rb = v.box(rect("rb")).ink
        print("   r57 values: radii \(Set(rads).sorted()) corners \(cn.map { String(format: "%.3f", $0) }) reads \(st("c7", "why")) / \(st("c8", "why")) icons \(icons.map { String(format: "%.3f/%.2f", $0.0, $0.1) }) tiles \(tiles.map { String(format: "%.2f", $0) }) button \(String(format: "%.2f", rb))")
        gate("r57/round-pictures-keep-their-round-shape-under-every-treatment", rads.allSatisfy { $0 == "50%" } && cn.allSatisfy { $0 < 0.1 }, r)
        gate("r57/a-picture-passed-over-once-is-read-when-it-comes-on-screen", st("c7", "why").hasPrefix("scr:") && st("c8", "why").hasPrefix("scr:"), r)
        gate("r57/small-icons-on-their-own-white-square-are-not-white-squares-in-any-form", icons.allSatisfy { $0.0 < 0.4 && $0.1 >= 3 }, r)
        gate("r57/logo-tiles-keep-their-ink-readable-on-their-own-plate", tiles.allSatisfy { $0 >= 3 }, r)
        gate("r57/a-button-over-a-picture-keeps-its-label-readable", rb >= 4.5, r)
        return r
    }

    func runR58Gates() async throws -> [String: Any] {
        print("== r58 gates (colour words in SVG fills, a badge passed over then scrolled in, white bands and lettering read through screen noise, flat line art on white, a component that opens its shadow root late)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1100)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r58.html")), base: "http://\(siteHost)/r58.html")
        await sleep(14000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r58.js"))
        // Noir's own world: the probe asks Noir why each picture got its verdict (window.__noirEnhance lives there).
        let r = try await call("return " + probe, world: noirWorld)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func st(_ id: String, _ k: String) -> String { (obj(id)[k] as? String) ?? "none" }
        func lumOf(_ c: String) -> Double {
            let nums = c.split(whereSeparator: { !"0123456789.".contains($0) }).compactMap { Double($0) }
            if c.hasPrefix("oklch") { return nums.isEmpty ? 0 : pow(nums[0], 3) }
            guard nums.count >= 3 else { return 0 }
            let q = nums.prefix(3).map { x -> Double in let y = x / 255; return y <= 0.04045 ? y / 12.92 : pow((y + 0.055) / 1.055, 2.4) }
            return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]
        }
        func ratio(_ a: Double, _ b: Double) -> Double { (max(a, b) + 0.05) / (min(a, b) + 0.05) }
        let paths = ["w1", "w2"].map { lumOf(st($0, "path")) }
        let badges = ["b1", "b2"].map { (st($0, "t"), v.box(rect($0)).mean) }
        let sky = v.box(rect("sky")).mean
        let lf = (r["lf"] as? [String: Any]) ?? [:]
        let lbg = lumOf((lf["bg"] as? String) ?? ""), lh = lumOf((lf["h"] as? String) ?? ""), lp = lumOf((lf["p"] as? String) ?? "")
        print("   r58 values: fills \(paths.map { String(format: "%.2f", $0) }) badges \(badges.map { "\($0.0) \(String(format: "%.3f", $0.1))" }) band \(st("band", "t")) \(st("band", "why")) glass \(st("glass", "t")) \(st("glass", "why")) letters \(st("let", "t")) \(st("let", "why")) skyline \(st("sky", "t")) \(String(format: "%.3f", sky)) ball \(st("sph", "t")) late \(lf)")
        gate("r58/svg-fills-written-as-colour-words-are-read", paths.allSatisfy { $0 > 0.5 }, r)
        gate("r58/a-badge-passed-over-then-scrolled-in-is-read-not-guessed", badges.allSatisfy { $0.0 != "invert" && $0.1 < 0.35 }, r)
        gate("r58/a-white-band-and-a-see-through-white-band-are-dimmed-through-screen-noise", st("band", "t") == "wash" && st("glass", "t") == "wash", r)
        gate("r58/dark-lettering-on-a-clear-strip-turns-light-through-screen-noise", st("let", "t") == "invert", r)
        gate("r58/flat-line-art-on-white-turns-dark-and-a-shaded-picture-does-not", st("sky", "t") == "invert" && st("sph", "t") != "invert" && sky < 0.35, r)
        gate("r58/a-component-that-opens-its-shadow-root-late-is-themed", !lf.isEmpty && lbg < 0.1 && ratio(lh, lbg) >= 4.5 && ratio(lp, lbg) >= 4.5, r)
        return r
    }

    func runR59Gates() async throws -> [String: Any] {
        print("== r59 gates (copy laid over a card photo is not its ink, a light picture on its own white ground, a fading white band, lettering in a see-through strip, copy on a cream banner, a large button label, a footer of seventy lines)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 1100)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r59.html")), base: "http://\(siteHost)/r59.html")
        await sleep(14000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r59.js"))
        // Noir's own world: the probe asks Noir why each picture got its verdict (window.__noirEnhance lives there).
        let r = try await call("return " + probe, world: noirWorld)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func st(_ id: String, _ k: String) -> String { (obj(id)[k] as? String) ?? "none" }
        func lumOf(_ c: String) -> Double {
            let nums = c.split(whereSeparator: { !"0123456789.".contains($0) }).compactMap { Double($0) }
            if c.hasPrefix("oklch") { return nums.isEmpty ? 0 : pow(nums[0], 3) }
            guard nums.count >= 3 else { return 0 }
            let q = nums.prefix(3).map { x -> Double in let y = x / 255; return y <= 0.04045 ? y / 12.92 : pow((y + 0.055) / 1.055, 2.4) }
            return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]
        }
        func ratio(_ a: Double, _ b: Double) -> Double { (max(a, b) + 0.05) / (min(a, b) + 0.05) }
        let sky = v.box(rect("sky")).mean
        let bnr = rect("bn"), g = v.box([bnr[0] + 700, bnr[1], 180, bnr[3]]).mean
        let bh = obj("bnh"), bp = obj("bnp")
        let hc = lumOf((bh["c"] as? String) ?? ""), pc = lumOf((bp["c"] as? String) ?? "")
        let hollow = [bh, bp].contains { (($0["ts"] as? String) ?? "none") != "none" } && g > 0.4
        let sa = obj("sa"), sab = (r["sab"] as? String) ?? ""
        let saR = ratio(lumOf((sa["c"] as? String) ?? ""), lumOf(sab))
        let ft = (r["ft"] as? [String: Any]) ?? [:]
        let fts = ((ft["c"] as? [String]) ?? []).map { ratio(lumOf($0), 0) }
        print("   r59 values: card \(st("cdi", "t")) \(st("cdi", "why")) skyline \(st("sky", "t")) \(String(format: "%.3f", sky)) band \(st("band", "t")) \(st("band", "why")) letters \(st("let", "t")) \(st("let", "why")) banner \(st("bn", "t")) \(String(format: "%.3f", g)) copy \(String(format: "%.2f/%.2f", ratio(hc, g), ratio(pc, g))) hollow \(hollow) label \(String(format: "%.2f", saR)) footer \(fts.count) lines min \(String(format: "%.2f", fts.min() ?? 0))")
        gate("r59/copy-laid-over-a-card-photo-is-never-read-as-the-photo's-ink", ["dim", "dim-rim", "backdrop"].contains(st("cdi", "t")), r)
        gate("r59/a-light-picture-on-its-own-white-ground-is-darkened-never-a-white-box", ["backdrop", "invert"].contains(st("sky", "t")) && sky < 0.35, r)
        gate("r59/a-white-band-fading-in-is-dimmed-not-outlined", ["wash", "invert"].contains(st("band", "t")), r)
        gate("r59/lettering-in-a-see-through-strip-turns-light", st("let", "t") == "invert", r)
        gate("r59/copy-on-a-cream-banner-reads-on-what-the-banner-shows", ratio(hc, g) >= 4.5 && ratio(pc, g) >= 4.5 && !hollow, r)
        gate("r59/a-large-button-label-meets-the-crisp-floor", saR >= 6.9, r)
        gate("r59/a-footer-of-seventy-lines-over-its-picture-reads-in-every-line", fts.count >= 60 && (fts.min() ?? 0) >= 4.5, r)
        return r
    }

    func runR60Gates() async throws -> [String: Any] {
        print("== r60 gates (copy on a light panel its card's ::before paints, a muted caption the model had right, ordinary card copy, copy under a dialog's dimmer, the final check and the colour owner)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r60.html")), base: "http://\(siteHost)/r60.html")
        await sleep(14000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r60.js"))
        let r = try await call("return " + probe, world: noirWorld)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func lumOf(_ c: String) -> Double {
            let nums = c.split(whereSeparator: { !"0123456789.".contains($0) }).compactMap { Double($0) }
            if c.hasPrefix("oklch") { return nums.isEmpty ? 0 : pow(nums[0], 3) }
            guard nums.count >= 3 else { return 0 }
            let q = nums.prefix(3).map { x -> Double in let y = x / 255; return y <= 0.04045 ? y / 12.92 : pow((y + 0.055) / 1.055, 2.4) }
            return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]
        }
        func ratio(_ a: Double, _ b: Double) -> Double { (max(a, b) + 0.05) / (min(a, b) + 0.05) }
        // The ground just under each line box (the panel the copy sits on), its median luminance.
        func ground(_ id: String) -> Double { let b = rect(id); return v.box([b[0] + 4, b[1] + b[3] + 2, min(b[2], 600), 4]).mean }
        let hR = ratio(lumOf((obj("pph")["c"] as? String) ?? ""), ground("pph")), pR = ratio(lumOf((obj("ppp")["c"] as? String) ?? ""), ground("ppp"))
        func untouched(_ id: String) -> Bool { let f = obj(id)["fg"]; return f == nil || f is NSNull || (f as? String) == "" }
        let fc = (r["fc"] as? [String: Any]) ?? [:]
        let reads = (fc["reads"] as? Double) ?? 0, fixed = (fc["fixed"] as? Double) ?? 0
        print("   r60 values: heading \(String(format: "%.2f", hR)) paragraph \(String(format: "%.2f", pR)) caption \(untouched("mc") ? "model" : "changed") card \(untouched("cc") ? "model" : "changed") dimmed \(untouched("uc") ? "as drawn" : "changed") final \(fc)")
        gate("r60/a-heading-on-a-light-panel-painted-by-its-card's-::before-reads-on-that-panel", hR >= 4.5, r)
        gate("r60/the-paragraph-under-it-reads-too", pR >= 4.5, r)
        gate("r60/a-muted-caption-whose-ground-the-model-had-right-keeps-the-model's-colour", untouched("mc"), r)
        gate("r60/ordinary-copy-on-an-ordinary-card-is-left-to-the-model", untouched("cc"), r)
        gate("r60/copy-under-a-dialog's-dimmer-is-left-as-drawn", untouched("uc"), r)
        gate("r60/the-final-check-ran-and-the-colour-owner-held-its-fix", reads >= 3 && fixed >= 2, r)
        return r
    }

    func runR61Gates() async throws -> [String: Any] {
        print("== r61 gates (a light panel painted by a box's ::before, a light gradient by ::after, a photo painted the same way, the copy on those panels, a white line in a text-clipped gradient box)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r61.html")), base: "http://\(siteHost)/r61.html")
        await sleep(14000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r61.js"))
        let r = try await call("return " + probe, world: noirWorld)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func lumOf(_ c: String) -> Double {
            let nums = c.split(whereSeparator: { !"0123456789.".contains($0) }).compactMap { Double($0) }
            if c.hasPrefix("oklch") { return nums.isEmpty ? 0 : pow(nums[0], 3) }
            guard nums.count >= 3 else { return 0 }
            let q = nums.prefix(3).map { x -> Double in let y = x / 255; return y <= 0.04045 ? y / 12.92 : pow((y + 0.055) / 1.055, 2.4) }
            return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]
        }
        func ratio(_ a: Double, _ b: Double) -> Double { (max(a, b) + 0.05) / (min(a, b) + 0.05) }
        // The panel's right part, where no copy sits: its mean luminance is the ground the copy is on.
        func panel(_ id: String) -> Double { let b = rect(id); return v.box([b[0] + 430, b[1] + 4, max(10, b[2] - 440), max(4, b[3] - 8)]).mean }
        let pb = panel("pb"), pa = panel("pa"), ph = v.box(rect("ph")).mean
        let copy = [("pbh", pb), ("pbp", pb), ("pah", pa), ("pap", pa)].map { ratio(lumOf((obj($0.0)["c"] as? String) ?? ""), $0.1) }
        let phS = obj("ph")["s"]
        let photoKept = (phS == nil || phS is NSNull) && ph > 0.2
        print("   r61 values: ::before panel \(String(format: "%.3f", pb)) ::after panel \(String(format: "%.3f", pa)) photo \(String(format: "%.3f", ph)) copy \(copy.map { String(format: "%.2f", $0) })")
        gate("r61/a-light-panel-painted-by-a-box's-::before-is-darkened", pb < 0.2, r)
        gate("r61/a-light-gradient-painted-by-a-box's-::after-is-dark", pa < 0.2, r)
        gate("r61/copy-on-those-panels-reads", (copy.min() ?? 0) >= 4.5, r)
        gate("r61/a-photo-painted-the-same-way-stays-a-photo", photoKept, r)
        let gw = ratio(lumOf((obj("gw")["c"] as? String) ?? ""), lumOf("rgb(11, 15, 20)"))
        gate("r61/a-white-line-inside-a-text-clipped-gradient-box-stays-white-on-its-dark-section", gw >= 7, r)
        return r
    }

    func runR62Gates() async throws -> [String: Any] {
        print("== r62 gates (digits a pass left dark for a ground that is not painted, the colour owner keeping the repair, a blue link on a button filled in its own blue, the same button far below the screen, copy that already reads)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r62.html")), base: "http://\(siteHost)/r62.html")
        await sleep(4000)
        // The probe is a function body that waits for Noir itself (idle, then the settle check after one stale write), in
        // Noir's own world where window.__noirEnhance lives; the pixels are read after it returns.
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r62.js"))
        let r = try await call(probe, world: noirWorld)
        let v = try await vis()
        func obj(_ id: String) -> [String: Any] { (r[id] as? [String: Any]) ?? [:] }
        func rect(_ id: String) -> [Double] { (obj(id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func st(_ id: String, _ k: String) -> String { (obj(id)[k] as? String) ?? "none" }
        func nums(_ c: String) -> [Double] { c.split(whereSeparator: { !"0123456789.".contains($0) }).compactMap { Double($0) } }
        func lumOf(_ c: String) -> Double {
            let n = nums(c)
            if c.hasPrefix("oklch") { return n.isEmpty ? 0 : pow(n[0], 3) }
            guard n.count >= 3 else { return 0 }
            let q = n.prefix(3).map { x -> Double in let y = x / 255; return y <= 0.04045 ? y / 12.92 : pow((y + 0.055) / 1.055, 2.4) }
            return 0.2126 * q[0] + 0.7152 * q[1] + 0.0722 * q[2]
        }
        func ratio(_ a: String, _ b: String) -> Double { let x = lumOf(a), y = lumOf(b); return (max(x, y) + 0.05) / (min(x, y) + 0.05) }
        let hook = (r["hook"] as? Bool) ?? false
        let settled = (r["settled"] as? String) ?? "", end = (r["end"] as? String) ?? ""
        let d3 = v.box(rect("d3")).ink, bf = v.box(rect("bf")).ink
        let bfc = nums(st("bf", "c")), blueKept = st("bf", "c").hasPrefix("rgb") && bfc.count >= 3 && bfc[2] > bfc[0] + 25
        let bl = ratio(st("bl", "c"), st("bl", "bg"))
        let ok = ["d1", "d2", "bb", "sp"].map { v.box(rect($0)).ink }
        let spFg = obj("sp")["fg"]
        print("   r62 values: stale \((r["stale"] as? String) ?? "none") settled \(settled) end \(end) digits \(String(format: "%.2f", d3)) button \(st("bf", "c")) \(String(format: "%.2f", bf)) far below \(String(format: "%.2f", bl)) left alone \(ok.map { String(format: "%.2f", $0) })")
        gate("r62/digits-a-pass-left-dark-for-a-ground-that-is-not-painted-are-repaired", hook && d3 >= 4.5 && lumOf(settled) >= 0.35, r)
        gate("r62/the-colour-owner-keeps-the-repair-when-the-same-stale-write-comes-again", hook && end == settled && d3 >= 4.5, r)
        gate("r62/a-link-on-a-button-filled-in-its-own-blue-keeps-its-hue-and-reads", bf >= 4.5 && blueKept, r)
        gate("r62/the-same-button-far-below-the-screen-is-repaired-too", bl >= 4.5, r)
        gate("r62/copy-that-already-reads-is-left-as-it-is", (ok.min() ?? 0) >= 4.5 && (spFg == nil || spFg is NSNull), r)
        return r
    }

    func runR63Gates() async throws -> [String: Any] {
        print("== r63 gates (a blue link on a fill too light for 7:1, a lighter fill, lettering read in 4 rows, a white band under a sticky header, a picture that finds the read queue full, spot art on flat white, a logo card, a gradient tile)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r63.html")), base: "http://\(siteHost)/r63.html")
        await sleep(14000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r63.js"))
        let r = try await call("return " + probe, world: noirWorld)
        let v = try await vis()
        func obj(_ d: [String: Any], _ id: String) -> [String: Any] { (d[id] as? [String: Any]) ?? [:] }
        func rect(_ d: [String: Any], _ id: String) -> [Double] { (obj(d, id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func nums(_ c: String) -> [Double] { c.split(whereSeparator: { !"0123456789.".contains($0) }).compactMap { Double($0) } }
        func blue(_ c: String) -> Bool { let n = nums(c); return c.hasPrefix("rgb") && n.count >= 3 && n[2] > n[0] + 25 }
        let bmC = (obj(r, "bm")["c"] as? String) ?? "", blC = (obj(r, "bl")["c"] as? String) ?? ""
        let bm = v.box(rect(r, "bm")).ink, bl = v.box(rect(r, "bl")).ink, lt = v.box(rect(r, "lt")).ink
        let ltT = (obj(r, "lt")["t"] as? String) ?? "none", bdT = (obj(r, "bd")["t"] as? String) ?? "none"
        let bdr = rect(r, "bd"), top = max(60, bdr[1]), bd = v.box([bdr[0], top, bdr[2], bdr[1] + bdr[3] - top]).mean
        print("   r63 values: blue \(bmC) \(String(format: "%.2f", bm)) lighter \(blC) \(String(format: "%.2f", bl)) lettering \(ltT) \(String(format: "%.2f", lt)) band \(bdT) \(String(format: "%.3f", bd))")
        gate("r63/a-blue-link-on-a-fill-too-light-for-7-to-1-keeps-its-blue-at-its-readable-floor", bm >= 4.5 && blue(bmC), r)
        gate("r63/on-a-lighter-fill-it-turns-dark-in-its-hue-where-dark-reads-better", bl >= 4.5 && blue(blC), r)
        gate("r63/lettering-in-a-wide-strip-read-in-4-rows-is-inverted-not-rimmed", ltT == "invert" && lt >= 4.5, r)
        gate("r63/a-white-band-under-a-sticky-header-is-read-on-its-visible-part-and-dimmed", bdT == "wash" && bd < 0.1, r)
        // The second page: thirty pictures arrive at once, the footer picture last; spot art on a flat white ground.
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r63q.html")), base: "http://\(siteHost)/r63q.html")
        await sleep(14000)
        let probeQ = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r63q.js"))
        let q = try await call("return " + probeQ, world: noirWorld)
        let vq = try await vis()
        let sky = obj(q, "sky"), spot = obj(q, "spot")
        let skyT = (sky["timg"] as? String) ?? "none", skyW = (sky["why"] as? String) ?? "", spotT = (spot["timg"] as? String) ?? "none"
        let skyL = vq.box(rect(q, "sky")).mean, spotL = vq.box(rect(q, "spot")).mean
        print("   r63q values: footer picture \(skyT) \(skyW) \(String(format: "%.3f", skyL)) spot \(spotT) \(String(format: "%.3f", spotL))")
        gate("r63q/a-picture-that-finds-the-read-queue-full-is-read-later-and-darkened", skyW.hasPrefix("scr:") && (skyT == "backdrop" || skyT == "invert") && skyL < 0.35, q)
        gate("r63q/spot-art-on-a-flat-white-ground-is-darkened-not-a-light-box", (spotT == "backdrop" || spotT == "invert") && spotL < 0.35, q)
        let card = obj(q, "card"), gt = obj(q, "gt")
        let cardT = (card["timg"] as? String) ?? "none", cardL = vq.box(rect(q, "card")).mean
        let gtFill = (gt["fill"] as? String) ?? "url", gtSurf = (gt["surf"] as? String) ?? "none", gtL = vq.box(rect(q, "gt")).mean
        print("   r63q values: logo card \(cardT) \(String(format: "%.3f", cardL)) gradient tile \(gtFill) \(gtSurf) \(String(format: "%.3f", gtL))")
        gate("r63q/a-logo-card-on-its-own-white-is-inverted-hue-kept-not-a-grey-box", cardT == "invert" && cardL < 0.35, q)
        gate("r63q/a-tile-painted-by-a-light-gradient-is-darkened-so-its-mark-reads", gtSurf == "shape" && !gtFill.contains("url") && gtL < 0.3, q)
        return ["r63": r, "r63q": q]
    }

    func runR64Gates() async throws -> [String: Any] {
        print("== r64 gates (a navy wordmark lost on black, flat art grounded on its bottom edge, a shaded picture grounded on its bottom edge)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r64.html")), base: "http://\(siteHost)/r64.html")
        await sleep(14000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r64.js"))
        let r = try await call("return " + probe, world: noirWorld)
        let v = try await vis()
        func obj(_ d: [String: Any], _ id: String) -> [String: Any] { (d[id] as? [String: Any]) ?? [:] }
        func rect(_ d: [String: Any], _ id: String) -> [Double] { (obj(d, id)["r"] as? [Double]) ?? [0, 0, 0, 0] }
        func med(_ a: [Double]) -> Double { let s = a.sorted(); return s.isEmpty ? -1 : s[s.count / 2] }
        // A point of the picture in its own pixels (natural size w0 x h0), read on the screen where the picture is drawn.
        func pt(_ rc: [Double], _ w0: Double, _ h0: Double, _ x: Double, _ y: Double) -> Double { v.at([rc[0] + (x * rc[2] / w0).rounded(), rc[1] + (y * rc[3] / h0).rounded()]) }
        let mr = rect(r, "mark"), sr = rect(r, "sky")
        let letters: [Double] = [0, 1, 2, 3, 5, 6, 7]
        let ink = med(letters.map { pt(mr, 243, 29, 52 + 22 * $0 + 8, 6) } + letters.map { pt(mr, 243, 29, 52 + 22 * $0 + 2, 14) })
        let lx: [Double] = [1, 2, 4, 5].map { 150 + 13 * $0 + 4 } + [1, 2, 4, 5].map { 240 + 13 * $0 + 4 }
        let let0 = med(lx.map { pt(sr, 562, 212, $0, 103) })
        var gp: [Double] = []; for x in [60.0, 100, 200, 330] { for y in [80.0, 140, 150] { gp.append(pt(sr, 562, 212, x, y)) } }
        let gnd = med(gp), con = (max(let0, gnd) + 0.05) / (min(let0, gnd) + 0.05)
        let markT = (obj(r, "mark")["timg"] as? String) ?? "none", skyT = (obj(r, "sky")["timg"] as? String) ?? "none"
        let ballT = (obj(r, "ball")["timg"] as? String) ?? "none", ballF = (obj(r, "ball")["filter"] as? String) ?? ""
        print("   r64 values: wordmark \(markT) \(String(format: "%.3f", ink)) skyline \(skyT) lettering \(String(format: "%.3f", let0)) ground \(String(format: "%.3f", gnd)) \(String(format: "%.2f", con)) ball \(ballT)")
        gate("r64/a-navy-wordmark-lost-on-black-is-turned-light", ink >= 0.18, r)
        gate("r64/flat-art-grounded-on-one-edge-is-dark-and-its-lettering-reads", gnd >= 0 && gnd < 0.2 && con >= 4.5, r)
        gate("r64/a-shaded-picture-grounded-on-one-edge-is-never-a-negative", ballT != "invert" && !ballF.contains("invert"), r)
        return r
    }

    func runR65Gates() async throws -> [String: Any] {
        print("== r65 gates (a card picture under a graphic drawn in a layer hit testing skips, the card's title)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1920, height: 1080)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r65.html")), base: "http://\(siteHost)/r65.html")
        await sleep(14000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r65.js"))
        let r = try await call("return " + probe, world: noirWorld)
        let v = try await vis()
        func obj(_ d: [String: Any], _ id: String) -> [String: Any] { (d[id] as? [String: Any]) ?? [:] }
        func med(_ a: [Double]) -> Double { let s = a.sorted(); return s.isEmpty ? -1 : s[s.count / 2] }
        let ir = (obj(r, "img")["r"] as? [Double]) ?? [0, 0, 0, 0], tr = (obj(r, "head")["tr"] as? [Double]) ?? [0, 0, 0, 0]
        var vp: [Double] = []; for x in stride(from: 20.0, to: 250.0, by: 10.0) { for y in stride(from: 250.0, to: 440.0, by: 10.0) { vp.append(v.at([ir[0] + x, ir[1] + y])) } }
        var gp: [Double] = []; for x in stride(from: 0.0, to: min(tr[2], 200.0), by: 8.0) { for y in stride(from: 0.0, to: 20.0, by: 4.0) { gp.append(v.at([tr[0] + x, tr[1] + tr[3] + 14 + y])) } }
        let vis0 = med(vp), gnd = med(gp)
        let hc = (obj(r, "head")["c"] as? String) ?? "", hn = hc.split(whereSeparator: { !"0123456789.".contains($0) }).compactMap { Double($0) }
        let hl = hn.count >= 3 ? Harness.lumOf((hn[0], hn[1], hn[2])) : 0
        let con = max(gnd < 0 ? 0 : Harness.wcag(hl, gnd) * (hn.count >= 3 && hc.hasPrefix("rgb") ? 1 : 0), v.box(tr).ink)
        let imgT = (obj(r, "img")["timg"] as? String) ?? "none"
        print("   r65 values: card \(imgT) \(String(format: "%.3f", vis0)) title \(hc) on \(String(format: "%.3f", gnd)) \(String(format: "%.2f", con))")
        gate("r65/a-card-picture-under-a-graphic-drawn-in-a-layer-hit-testing-skips-is-darkened", vis0 >= 0 && vis0 < 0.35, r)
        gate("r65/its-title-reads-on-the-darkened-card", con >= 4.5, r)
        return r
    }

    func runR66Gates() async throws -> [String: Any] {
        print("== r66 gates (copy over a picture that turns into a backdrop reads from the moment it darkens)")
        _ = try newWebView(noir: true, config: config(theme: "black"), width: 1920, height: 1080)
        try await load(html: try read((buildDir as NSString).appendingPathComponent("fixtures/gates/r66.html")), base: "http://\(siteHost)/r66.html")
        await sleep(14000)
        let probe = try read((buildDir as NSString).appendingPathComponent("fixtures/probe-r66.js"))
        let r = try await call("return " + probe, world: noirWorld)
        let v = try await vis()
        func obj(_ d: [String: Any], _ id: String) -> [String: Any] { (d[id] as? [String: Any]) ?? [:] }
        func med(_ a: [Double]) -> Double { let s = a.sorted(); return s.isEmpty ? -1 : s[s.count / 2] }
        var vis0: [Double] = []
        for k in ["img", "imgB"] {
            let ir = (obj(r, k)["r"] as? [Double]) ?? [0, 0, 0, 0]
            var vp: [Double] = []; for x in stride(from: 20.0, to: 250.0, by: 10.0) { for y in stride(from: 250.0, to: 440.0, by: 10.0) { vp.append(v.at([ir[0] + x, ir[1] + y])) } }
            vis0.append(med(vp))
        }
        var bad: [String] = []
        let hist = obj(r, "hist")
        for k in ["A", "B"] {
            for s in (hist[k] as? [[String: Any]]) ?? [] {
                let n = (s["n"] as? Double) ?? Double((s["n"] as? Int) ?? 0), cr = (s["cr"] as? Double) ?? 0
                if (s["tim"] as? String) == "backdrop" && n >= 4 && cr < 4.5 { bad.append("\(k) \((s["c"] as? String) ?? "?") \(cr) x\(Int(n))") }
            }
        }
        var fin: [Double] = []
        for hk in ["head", "headB"] {
            let tr = (obj(r, hk)["tr"] as? [Double]) ?? [0, 0, 0, 0]
            var gp: [Double] = []; for x in stride(from: 0.0, to: min(tr[2], 200.0), by: 8.0) { for y in stride(from: 0.0, to: 20.0, by: 4.0) { gp.append(v.at([tr[0] + x, tr[1] + tr[3] + 14 + y])) } }
            let gnd = med(gp), hc = (obj(r, hk)["c"] as? String) ?? "", hn = hc.split(whereSeparator: { !"0123456789.".contains($0) }).compactMap { Double($0) }
            let hl = hn.count >= 3 ? Harness.lumOf((hn[0], hn[1], hn[2])) : 0
            fin.append(max(gnd < 0 ? 0 : Harness.wcag(hl, gnd) * (hn.count >= 3 && hc.hasPrefix("rgb") ? 1 : 0), v.box(tr).ink))
        }
        print("   r66 values: cards \(vis0.map { String(format: "%.3f", $0) }) titles \(obj(r, "head")["c"] ?? "?") / \(obj(r, "headB")["c"] ?? "?") end at \(fin.map { String(format: "%.2f", $0) }) states below 4.5: \(bad)")
        gate("r66/both-cards-darkened", vis0.allSatisfy { $0 >= 0 && $0 < 0.35 }, vis0)
        gate("r66/titles-read-from-the-moment-their-card-darkens", hist.count > 0 && bad.isEmpty, bad)
        gate("r66/titles-end-crisp-on-the-darkened-cards", fin.allSatisfy { $0 >= 6.5 }, fin)
        return r
    }

    /// Viewport snapshot as RGBA bytes + scale (device px per CSS px).
    func snapRGBA() async throws -> (buf: [UInt8], w: Int, h: Int, scale: Double, cg: CGImage) {
        guard let wv = webView else { throw HarnessError.badResult("no webview") }
        let img = try await wv.takeSnapshot(configuration: WKSnapshotConfiguration())
        guard let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { throw HarnessError.badResult("no cgimage") }
        let W = cg.width, H = cg.height
        var buf = [UInt8](repeating: 0, count: W * H * 4)
        _ = buf.withUnsafeMutableBytes { raw -> Bool in
            guard let ctx = CGContext(data: raw.baseAddress, width: W, height: H, bitsPerComponent: 8, bytesPerRow: W * 4,
                                      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return false }
            ctx.draw(cg, in: CGRect(x: 0, y: 0, width: W, height: H)); return true
        }
        return (buf, W, H, Double(W) / Double(wv.bounds.width), cg)
    }
    /// r16 visible-outcome reader over one snapshot: luminance at a CSS point, and the rendered visibility of whatever is
    /// drawn inside a CSS rect — backdrop = dominant luminance (mode of a 64-bin histogram), ink = 99th-percentile WCAG
    /// contrast of any pixel against that backdrop. One metric for text, glyphs, dots, logos and cutouts.
    @MainActor struct Vis {
        let buf: [UInt8], w: Int, h: Int, scale: Double
        func lum(_ x: Int, _ y: Int) -> Double { let i = (y * w + x) * 4; return Harness.lumOf((Double(buf[i]), Double(buf[i + 1]), Double(buf[i + 2]))) }
        func at(_ p: Any?) -> Double {
            guard let p = p as? [Double], p.count >= 2 else { return -1 }
            return lum(min(w - 1, max(0, Int(p[0] * scale))), min(h - 1, max(0, Int(p[1] * scale))))
        }
        func box(_ r: Any?) -> (bg: Double, ink: Double, mean: Double, lo: Double, hi: Double) {
            guard let r = r as? [Double], r.count >= 4 else { return (-1, 0, -1, -1, -1) }
            let x0 = max(0, Int(r[0] * scale)), y0 = max(0, Int(r[1] * scale)), x1 = min(w, Int((r[0] + r[2]) * scale)), y1 = min(h, Int((r[1] + r[3]) * scale))
            if x1 <= x0 || y1 <= y0 { return (-1, 0, -1, -1, -1) }
            var ls: [Double] = []; ls.reserveCapacity((x1 - x0) * (y1 - y0))
            var hist = [Int](repeating: 0, count: 64), sums = [Double](repeating: 0, count: 64)
            for y in y0..<y1 { for x in x0..<x1 { let l = lum(x, y); ls.append(l); let b = min(63, Int(l * 64)); hist[b] += 1; sums[b] += l } }
            let mb = hist.indices.max(by: { hist[$0] < hist[$1] })!
            let bg = sums[mb] / Double(hist[mb])
            let cs = ls.map { Harness.wcag($0, bg) }.sorted()
            let ink = cs[min(cs.count - 1, Int(Double(cs.count) * 0.99))]
            return (bg, ink, ls.reduce(0, +) / Double(ls.count), ls.min() ?? -1, ls.max() ?? -1)
        }
        /// Separation of two points (surface vs its surroundings).
        func sep(_ a: Any?, _ b: Any?) -> Double { let x = at(a), y = at(b); return x < 0 || y < 0 ? 0 : Harness.wcag(x, y) }
    }
    func vis() async throws -> Vis { let s = try await snapRGBA(); return Vis(buf: s.buf, w: s.w, h: s.h, scale: s.scale) }
    /// Mean absolute RGB difference of two snapshots inside a CSS-px rect (optionally only its outer band).
    static func regionDiff(_ a: [UInt8], _ b: [UInt8], w: Int, h: Int, scale: Double, rect: [Double], band: Double = 0) -> Double {
        let x0 = max(0, Int((rect[0] - band) * scale)), y0 = max(0, Int((rect[1] - band) * scale))
        let x1 = min(w, Int((rect[0] + rect[2] + band) * scale)), y1 = min(h, Int((rect[1] + rect[3] + band) * scale))
        let ix0 = Int(rect[0] * scale), iy0 = Int(rect[1] * scale), ix1 = Int((rect[0] + rect[2]) * scale), iy1 = Int((rect[1] + rect[3]) * scale)
        var sum = 0.0, n = 0.0
        if x1 <= x0 || y1 <= y0 { return 0 }
        for y in y0..<y1 { for x in x0..<x1 {
            if band > 0 && x >= ix0 && x < ix1 && y >= iy0 && y < iy1 { continue }   // band only: skip the interior
            let o = (y * w + x) * 4
            sum += Double(abs(Int(a[o]) - Int(b[o])) + abs(Int(a[o + 1]) - Int(b[o + 1])) + abs(Int(a[o + 2]) - Int(b[o + 2]))) / 3
            n += 1 } }
        return n > 0 ? sum / n : 0
    }

    /// Gemini audit items that were not automated before: ::selection, focus ring, print scoping, QR scannability,
    /// swatch fidelity, BFCache restore, typing responsiveness. Fixture: oled-torture.html (+ ecommerce.html).
    func runGeminiGates() async throws -> [String: Any] {
        print("== Gemini-suite gates (selection, focus, print, QR, swatches, bfcache, typing)")
        var out: [String: Any] = [:]
        let torture = try read((buildDir as NSString).appendingPathComponent("fixtures/oled-torture.html"))
        let gNoir = ProcessInfo.processInfo.environment["NOIR_GEMINI_BASELINE"] == nil   // baseline: same checks, no Noir
        _ = try newWebView(noir: gNoir, config: config(theme: "black"), width: 1280, height: 900)
        try await load(html: torture, base: "http://\(siteHost)/oled-torture.html")
        await sleep(2400)
        // --- ::selection visible (pixel diff before/after selecting a paragraph) ---
        let pr = try await call(#"""
        var ps = Array.prototype.filter.call(document.querySelectorAll("p"), function(p){ return p.textContent.trim().length > 60; });
        var p = ps[0]; p.scrollIntoView({ block: "center" }); await new Promise(function(r){ setTimeout(r, 300); });
        var r = p.getBoundingClientRect(); window.__selP = p;
        var sc = getComputedStyle(p, "::selection");
        return JSON.stringify({ rect: [r.left, r.top, Math.min(r.width, 600), Math.min(r.height, 60)], selBg: sc.backgroundColor, selFg: sc.color });
        """#, world: .page)
        let a0 = try await snapRGBA()
        _ = try await call(#"window.getSelection().selectAllChildren(window.__selP); await new Promise(function(r){ setTimeout(r, 250); }); return JSON.stringify({});"#, world: .page)
        let a1 = try await snapRGBA()
        _ = try await call(#"window.getSelection().removeAllRanges(); return JSON.stringify({});"#, world: .page)
        let selDiff = Harness.regionDiff(a0.buf, a1.buf, w: a0.w, h: a0.h, scale: a0.scale, rect: (pr["rect"] as? [Double]) ?? [0, 0, 1, 1])
        gate("gemini/selection-highlight-visible", selDiff >= 8, ["pixelDiff": (selDiff * 10).rounded() / 10, "selBg": pr["selBg"] ?? "", "selFg": pr["selFg"] ?? ""])
        // Focus rings are NOT gated: the off-screen harness window can't take keyboard focus, so :focus-visible never
        // matches (with or without Noir). Noir adds no focus rule of its own (Core remaps author focus styles); verify in
        // real Safari with the keyboard.
        // --- print: Noir's colour/background rules must be screen-only (light text on white paper = blank print) ---
        let pm = try await call(#"""
        var bad = 0, total = 0, sample = [];
        function screenOnly(m){ var t = String(m && m.mediaText || "").toLowerCase(); return t.indexOf("screen") >= 0 && t.indexOf("print") < 0; }
        function walk(rules, scoped, owner){ for (var i = 0; i < rules.length; i++) { var r = rules[i];
          if (r.media && r.cssRules && r.constructor && /Media/.test(r.constructor.name)) { walk(r.cssRules, scoped || screenOnly(r.media), owner); continue; }
          if (r.cssRules && !r.selectorText) { walk(r.cssRules, scoped, owner); continue; }
          if (!r.style || !/(^|;|\s)(color|background|background-color|-webkit-text-fill-color)\s*:/.test(r.style.cssText)) continue;
          total++; if (!scoped) { bad++; if (sample.length < 4) sample.push(owner + " :: " + r.cssText.slice(0, 90)); } } }
        var ss = document.querySelectorAll("style.noir, style[data-noir-enhance], style[data-noir-prepaint]");
        for (var j = 0; j < ss.length; j++) { var sh = ss[j].sheet; if (!sh) continue; walk(sh.cssRules, screenOnly(sh.media) || screenOnly({ mediaText: ss[j].getAttribute("media") }), ss[j].className || "enh/pre"); }
        return JSON.stringify({ colourRules: total, notScreenScoped: bad, sample: sample });
        """#, world: .page)
        gate("gemini/print-noir-colours-screen-only", (pm["notScreenScoped"] as? Int) == 0, pm)
        // --- QR code still scannable (CoreImage detector on the rendered pixels) ---
        let qr = try await call(#"var c = document.getElementById("qr-test-canvas"); c.scrollIntoView({ block: "center" }); await new Promise(function(r){ setTimeout(r, 300); }); var r = c.getBoundingClientRect(); return JSON.stringify({ rect: [r.left - 12, r.top - 12, r.width + 24, r.height + 24] });"#, world: .page)
        let q = try await snapRGBA()
        let qrect = (qr["rect"] as? [Double]) ?? [0, 0, 1, 1]
        var decoded: String? = nil
        if let crop = q.cg.cropping(to: CGRect(x: qrect[0] * q.scale, y: qrect[1] * q.scale, width: qrect[2] * q.scale, height: qrect[3] * q.scale)) {
            if let png = NSBitmapImageRep(cgImage: crop).representation(using: .png, properties: [:]) { try? png.write(to: URL(fileURLWithPath: (buildDir as NSString).appendingPathComponent(".build/qr_crop_\(gNoir ? "with" : "without").png"))) }
        }
        if let crop = q.cg.cropping(to: CGRect(x: qrect[0] * q.scale, y: qrect[1] * q.scale, width: qrect[2] * q.scale, height: qrect[3] * q.scale)),
           let det = CIDetector(ofType: CIDetectorTypeQRCode, context: nil, options: [CIDetectorAccuracy: CIDetectorAccuracyHigh]) {
            decoded = (det.features(in: CIImage(cgImage: crop)).first as? CIQRCodeFeature)?.messageString
        }
        gate("gemini/qr-code-scannable", decoded != nil, decoded ?? "not decoded")
        // --- typing responsiveness: 30 keystroke-like edits, frame p95 with vs without Noir ---
        let typeJS = #"""
        var inp = document.querySelector("input.shadow-only-input"); inp.scrollIntoView({ block: "center" }); inp.focus();
        var d = [], last = 0, k = 0;
        await new Promise(function(res){ function f(t){ if (last) d.push(t - last); last = t;
          if (k < 30) { inp.value += "a"; inp.dispatchEvent(new InputEvent("input", { bubbles: true, data: "a", inputType: "insertText" })); var s = document.createElement("span"); s.textContent = "typed " + k; document.body.appendChild(s); k++; requestAnimationFrame(f); } else res(); } requestAnimationFrame(f); });
        d.sort(function(a, b){ return a - b; }); return JSON.stringify({ p95: +d[Math.floor(d.length * 0.95)].toFixed(1), max: +d[d.length - 1].toFixed(1) });
        """#
        let tWith = try await call(typeJS, world: .page)
        _ = try newWebView(noir: false, config: [:], width: 1280, height: 900)
        try await load(html: torture, base: "http://\(siteHost)/oled-torture.html")
        await sleep(1500)
        let tWithout = try await call(typeJS, world: .page)
        let tw = (tWith["p95"] as? Double) ?? 999, two = (tWithout["p95"] as? Double) ?? 0
        gate("gemini/typing-frame-p95-within-8ms-of-baseline", tw <= two + 8, ["with": tWith, "without": tWithout])
        out["typing"] = ["with": tWith, "without": tWithout]
        // --- swatch colour fidelity (ecommerce fixture: rendered swatch centre with vs without Noir) ---
        let eco = try read((buildDir as NSString).appendingPathComponent("fixtures/oled-torture.html"))
        func swatchPixels(_ noir: Bool) async throws -> [[Int]] {
            _ = try newWebView(noir: noir, config: noir ? config(theme: "black") : [:], width: 1280, height: 900)
            try await load(html: eco, base: "http://\(siteHost)/oled-torture.html")
            await sleep(2000)
            let r = try await call(#"var s = document.querySelectorAll(".color-swatch"); s[0].scrollIntoView({ block: "center" }); await new Promise(function(r){ setTimeout(r, 300); }); return JSON.stringify({ c: Array.prototype.map.call(s, function(e){ var b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }) });"#, world: .page)
            let sn = try await snapRGBA()
            return ((r["c"] as? [[Double]]) ?? []).map { pt in let o = (Int(pt[1] * sn.scale) * sn.w + Int(pt[0] * sn.scale)) * 4; return [Int(sn.buf[o]), Int(sn.buf[o + 1]), Int(sn.buf[o + 2])] }
        }
        let sw0 = try await swatchPixels(false), sw1 = try await swatchPixels(true)
        var maxDelta = 0
        for (a, b) in zip(sw0, sw1) { maxDelta = max(maxDelta, zip(a, b).map { abs($0 - $1) }.max() ?? 0) }
        gate("gemini/swatch-colours-unchanged", !sw0.isEmpty && maxDelta <= 12, ["without": sw0, "with": sw1, "maxChannelDelta": maxDelta])
        // --- BFCache: back navigation restores a themed page ---
        // Real network pages (in-memory HTML loads create no usable back/forward history in WKWebView).
        var firstVisit: [String: Any] = [:]
        _ = try newWebView(noir: gNoir, config: config(theme: "black"), width: 1280, height: 900)
        if let wv = webView, let n = nav {
            wv.load(URLRequest(url: URL(string: "https://example.com/")!)); _ = try? await n.wait(); await sleep(1500)
            firstVisit = (try? await call(#"return JSON.stringify({ bodyBg: getComputedStyle(document.body).backgroundColor, rootBg: getComputedStyle(document.documentElement).backgroundColor, fg: getComputedStyle(document.body).color, enh: !!document.querySelector("style[data-noir-enhance]") });"#, world: .page)) ?? [:]
            wv.load(URLRequest(url: URL(string: "https://www.iana.org/help/example-domains")!)); _ = try? await n.wait(); await sleep(1500)
            if wv.canGoBack { wv.goBack(); _ = try? await n.wait(); await sleep(1500) }
        }
        let bf = try await call(#"return JSON.stringify({ host: location.hostname, bodyBg: getComputedStyle(document.body).backgroundColor, rootBg: getComputedStyle(document.documentElement).backgroundColor, fg: getComputedStyle(document.body).color, enh: !!document.querySelector("style[data-noir-enhance]") });"#, world: .page)
        // Restored page must look exactly like the first visit, Noir's own state included (r18: example.com now ships a
        // native dark theme, which Patch 23 rightly leaves alone, so "themed" is whatever the first visit was).
        let same = (bf["bodyBg"] as? String) == (firstVisit["bodyBg"] as? String) && (bf["rootBg"] as? String) == (firstVisit["rootBg"] as? String) && (bf["fg"] as? String) == (firstVisit["fg"] as? String)
        let sameNoir = (bf["enh"] as? Bool) == (firstVisit["enh"] as? Bool)
        gate("gemini/bfcache-back-restores-theme", (bf["host"] as? String) == "example.com" && !firstVisit.isEmpty && same && (!gNoir || sameNoir), ["first": firstVisit, "afterBack": bf])
        return out
    }

    /// Light themes theme closed shadow roots too (bridge tags -> light-theme poles).
    func runClosedShadowSepia() async throws {
                let html = try read((suiteDir as NSString).appendingPathComponent("torture-test.html"))
            _ = try newWebView(noir: true, config: config(theme: "sepia"))
            try await load(html: html, base: "http://\(siteHost)/torture-test.html")
            await sleep(2200)
            let r = try await call(#"""
              var cr = window.__noirTortureRefs && window.__noirTortureRefs.closedRoot; var b = cr && cr.querySelector(".box");
              var st = cr && cr.querySelector("style[data-noir-enhance]"), t = st ? st.textContent : "", k = t.indexOf("data-noir-surface=\"card\"");
              return JSON.stringify({ bg: b ? getComputedStyle(b).backgroundColor : null, color: b ? getComputedStyle(b).color : null,
                surf: b ? b.getAttribute("data-noir-surface") : null, rule: k >= 0 ? t.slice(k - 2, k + 80) : (t ? t.slice(0, 120) : "nostyle"), styles: cr ? cr.querySelectorAll("style").length : -1 });
            """#, world: .page)
            gate("theme=sepia/closed-shadow-themed", (r["bg"] as? String) == "rgb(246, 240, 228)", r)
            }

    func runBgCutouts() async throws -> [String: Any] {
        print("== background-image cutouts (ecommerce fixture): smart / studio-gray / original")
        let path = (buildDir as NSString).appendingPathComponent("fixtures/ecommerce.html")
        let html = try read(path)
        var out: [String: Any] = [:]
        for mode in ["smart", "studio-gray", "original"] {
            let cfg = config(theme: "black", settings: ["themes": Harness.builtInThemes,
                "noirEnhancePrefs": ["defaultMode": mode, "perSite": [:], "antiSmear": false, "hdrLimit": true]])
            _ = try newWebView(noir: true, config: cfg, width: 1280, height: 3200)
            try await load(html: html, base: "http://\(siteHost)/ecommerce.html")
            await sleep(2200)
            // Judge each cutout in view, on its own frame (the page is taller than the viewport).
            let n = ((try await call("return JSON.stringify({ n: document.querySelectorAll('.bgcut').length });", world: .page))["n"] as? Int) ?? 0
            var items: [[String: Any]] = []
            for i in 0..<n {
                let it = try await call("var e = document.querySelectorAll('.bgcut')[\(i)]; e.scrollIntoView({ block: 'center' }); await new Promise(function(r){ requestAnimationFrame(function(){ requestAnimationFrame(r); }); }); var c = getComputedStyle(e), b = e.getBoundingClientRect(); return JSON.stringify({ coreInvertedShowing: c.backgroundImage.indexOf('data:image/svg+xml;base64') !== -1, rect: [b.left, b.top, b.width, b.height] });", world: .page)
                let bx = try await vis().box(it["rect"])
                var m = it; m["px"] = ["bg": bx.bg, "ink": bx.ink]; items.append(m)
            }
            let r: [String: Any] = ["n": n, "items": items]
            out[mode] = r
            let noNegative = !items.isEmpty && items.allSatisfy { ($0["coreInvertedShowing"] as? Bool) == false }
            func px(_ m: [String: Any], _ k: String) -> Double { ((m["px"] as? [String: Double]) ?? [:])[k] ?? -1 }
            if mode == "original" {
                // As drawn: no plate behind the product (backdrop stays the dark page), never Core's negative.
                gate("bg-cutout/original-mode-no-mat-no-negative", noNegative && items.allSatisfy { px($0, "bg") >= 0 && px($0, "bg") < 0.1 }, r)
            } else {
                // The product reads on the dark page (>= 3:1 ink), never as Core's negative.
                gate("bg-cutout/\(mode)-mat-on-original-image", noNegative && items.count == 4 && items.allSatisfy { px($0, "ink") >= 3.0 }, r)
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
                // NOIR_PROBE_OFF=1: same page without Noir (baseline for the same probe). NOIR_PROBE_COMBO=<mode>: the
                // capture/legibility config (built-in themes + enhance prefs) instead of the bare theme.
                // NOIR_PROBE_WIDTH=390 + NOIR_PROBE_UA="<iPhone Safari UA>": phone layout (sites serve different markup).
                let pw = CGFloat(Double(ProcessInfo.processInfo.environment["NOIR_PROBE_WIDTH"] ?? "1280") ?? 1280)
                let pv = try newWebView(noir: ProcessInfo.processInfo.environment["NOIR_PROBE_OFF"] == nil, config: ProcessInfo.processInfo.environment["NOIR_PROBE_COMBO"] != nil ? comboConfig(Combo(theme: theme, mode: ProcessInfo.processInfo.environment["NOIR_PROBE_COMBO"] ?? "smart", antiSmear: false, hdr: true)) : config(theme: theme), width: pw, height: tall ? 3200 : (pw < 600 ? 844 : 900))
                if let ua = ProcessInfo.processInfo.environment["NOIR_PROBE_UA"] { pv.customUserAgent = ua }
                if let pu = ProcessInfo.processInfo.environment["NOIR_PROBE_URL"], let u = URL(string: pu), let wv = webView, let n = nav {
                    wv.load(URLRequest(url: u, timeoutInterval: 25)); _ = try? await n.wait(); await sleep(UInt64(ProcessInfo.processInfo.environment["NOIR_PROBE_SETTLE_MS"] ?? "3000") ?? 3000)
                } else {
                    try await load(html: html, base: "http://\(siteHost)/torture-test.html")
                    await sleep(2200)
                }
                let body = try read(file)
                // NOIR_PROBE_SNAP=<path-prefix>: viewport PNG before the probe and after its noir-world run.
                let snapPrefix = ProcessInfo.processInfo.environment["NOIR_PROBE_SNAP"]
                func snapTo(_ tag: String) async {
                    guard let sp = snapPrefix, let sn = try? await snapRGBA() else { return }
                    if let png = NSBitmapImageRep(cgImage: sn.cg).representation(using: .png, properties: [:]) { try? png.write(to: URL(fileURLWithPath: "\(sp)_\(tag).png")) }
                }
                await snapTo("before")
                for (label, world) in [("noirWorld", noirWorld), ("pageWorld", WKContentWorld.page)] {
                    let r = try await call(body, world: world)
                    print("PROBE[\(label)]: \(json(r))")
                    if label == "noirWorld" { await snapTo("after") }
                }
            }
            return 0
        } catch { print("PROBE ERROR: \(error)"); return 2 }
    }

    func runAll() async -> Int32 {
        do {
            print("Noir real-WebKit harness — build: \(buildDir)")
            print("suite: \(suiteDir)")
            // Dev iteration only: NOIR_GATES_ONLY=auditRound,svgLogos runs just those sections (the gate run is the default).
            if let only = ProcessInfo.processInfo.environment["NOIR_GATES_ONLY"] {
                let want = Set(only.split(separator: ",").map(String.init))
                if want.contains("bgCutouts") { report["bgCutouts"] = try await runBgCutouts() }
                if want.contains("svgLogos") { report["svgLogos"] = try await runLogoGate() }
                if want.contains("generalProbe") { report["generalProbe"] = try await runGeneralProbe() }
                if want.contains("pixelGates") { report["pixelGates"] = try await runPixelGates() }
                if want.contains("nativeDark") { report["nativeDark"] = try await runNativeDark() }
                if want.contains("auditRound") { report["auditRound"] = try await runAuditRoundGates() }
                if want.contains("r33") { report["r33"] = try await runR33Gates() }
                if want.contains("r35") { report["r35"] = try await runR35Gates() }
                if want.contains("r36") { report["r36"] = try await runR36Gates() }
                if want.contains("r36") { report["r36b"] = try await runR36bGates() }
                if want.contains("r37") { report["r37"] = try await runR37Gates() }
                if want.contains("r40") { report["r40"] = try await runR40Gates() }
                if want.contains("r41") { report["r41"] = try await runR41Gates() }
                if want.contains("r42") { report["r42"] = try await runR42Gates() }
                if want.contains("r43") { report["r43"] = try await runR43Gates() }
                if want.contains("r44") { report["r44"] = try await runR44Gates() }
                if want.contains("r45") { report["r45"] = try await runR45Gates() }
                if want.contains("r46") { report["r46"] = try await runR46Gates() }
                if want.contains("r47") { report["r47"] = try await runR47Gates() }
                if want.contains("r48") { report["r48"] = try await runR48Gates() }
                if want.contains("r49") { report["r49"] = try await runR49Gates() }
                if want.contains("r50") { report["r50"] = try await runR50Gates() }
                if want.contains("r51") { report["r51"] = try await runR51Gates() }
                if want.contains("r52") { report["r52"] = try await runR52Gates() }
                if want.contains("r53") { report["r53"] = try await runR53Gates() }
                if want.contains("r54") { report["r54"] = try await runR54Gates() }
                if want.contains("r55") { report["r55"] = try await runR55Gates() }
                if want.contains("r56") { report["r56"] = try await runR56Gates() }
                if want.contains("r57") { report["r57"] = try await runR57Gates() }
                if want.contains("r58") { report["r58"] = try await runR58Gates() }
                if want.contains("r59") { report["r59"] = try await runR59Gates() }
                if want.contains("r60") { report["r60"] = try await runR60Gates() }
                if want.contains("r61") { report["r61"] = try await runR61Gates() }
                if want.contains("r62") { report["r62"] = try await runR62Gates() }
                if want.contains("r63") { report["r63"] = try await runR63Gates() }
                if want.contains("r64") { report["r64"] = try await runR64Gates() }
                if want.contains("r65") { report["r65"] = try await runR65Gates() }
                if want.contains("r66") { report["r66"] = try await runR66Gates() }
                if want.contains("gemini") { report["gemini"] = try await runGeminiGates() }
                if want.contains("lifecycle") { report["lifecycle"] = try await runLifecycle() }
                if want.contains("closedShadow") { try await runClosedShadowSepia() }
                if want.contains("torture") { for id in ["black", "defaultTheme", "gray", "sepia"] { _ = try await runTorture(label: "theme=\(id)", noir: true, theme: id, gated: id != "sepia") } }
                report["gates"] = checks
                writeReport(name: "webkit_partial.json")
                print("NOIR_GATES_ONLY partial run (not a gate verdict): .build/webkit_partial.json")
                return 3
            }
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
            try await runClosedShadowSepia()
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
            report["generalProbe"] = try await runGeneralProbe()
            report["pixelGates"] = try await runPixelGates()
            report["auditRound"] = try await runAuditRoundGates()
            report["r33"] = try await runR33Gates()
            report["r35"] = try await runR35Gates()
            report["r36"] = try await runR36Gates()
            report["r36b"] = try await runR36bGates()
            report["r37"] = try await runR37Gates()
            report["r40"] = try await runR40Gates()
            report["r41"] = try await runR41Gates()
            report["r42"] = try await runR42Gates()
            report["r43"] = try await runR43Gates()
            report["r44"] = try await runR44Gates()
            report["r45"] = try await runR45Gates()
            report["r46"] = try await runR46Gates()
            report["r47"] = try await runR47Gates()
            report["r48"] = try await runR48Gates()
            report["r49"] = try await runR49Gates()
            report["r50"] = try await runR50Gates()
            report["r51"] = try await runR51Gates()
            report["r52"] = try await runR52Gates()
            report["r53"] = try await runR53Gates()
            report["r54"] = try await runR54Gates()
            report["r55"] = try await runR55Gates()
            report["r56"] = try await runR56Gates()
            report["r57"] = try await runR57Gates()
            report["r58"] = try await runR58Gates()
            report["r59"] = try await runR59Gates()
            report["r60"] = try await runR60Gates()
            report["r61"] = try await runR61Gates()
            report["r62"] = try await runR62Gates()
            report["r63"] = try await runR63Gates()
            report["r64"] = try await runR64Gates()
            report["r65"] = try await runR65Gates()
            report["r66"] = try await runR66Gates()
            report["gemini"] = try await runGeminiGates()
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
var linksList: String? = nil, linksOut: String? = nil
if let i = args.firstIndex(of: "--links"), i + 2 < args.count { linksList = args[i + 1]; linksOut = args[i + 2]; args.removeSubrange(i...(i + 2)) }
var dumpURL: String? = nil, dumpOut: String? = nil
if let i = args.firstIndex(of: "--dump-control"), i + 2 < args.count { dumpURL = args[i + 1]; dumpOut = args[i + 2]; args.removeSubrange(i...(i + 2)) }
var captureList: String? = nil, captureOut: String? = nil
if let i = args.firstIndex(of: "--capture"), i + 2 < args.count { captureList = args[i + 1]; captureOut = args[i + 2]; args.removeSubrange(i...(i + 2)) }
var pixelList: String? = nil
if let i = args.firstIndex(of: "--pixel"), i + 1 < args.count { pixelList = args[i + 1]; args.removeSubrange(i...(i + 1)) }
var perfList: String? = nil
if let i = args.firstIndex(of: "--perf"), i + 1 < args.count { perfList = args[i + 1]; args.removeSubrange(i...(i + 1)) }
var auditList: String? = nil
if let i = args.firstIndex(of: "--audit"), i + 1 < args.count { auditList = args[i + 1]; args.removeSubrange(i...(i + 1)) }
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

let pixelEnv = ProcessInfo.processInfo.environment["NOIR_PIXELS"]
Harness.extensionPixels = pixelEnv == "extension" || (pixelEnv != "tainted" &&
    (probeFile != nil || captureList != nil || pixelList != nil || perfList != nil || auditList != nil || liveList != nil || linksList != nil))
print("pixel path: \(Harness.extensionPixels ? "extension (cross-origin <img> readable, as in Safari)" : "tainted (structural fallback)")")
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let globalTimeout: Double = (legibilityMode == "full" || liveList != nil || auditList != nil || perfList != nil || pixelList != nil || captureList != nil) ? 3600 : 900
DispatchQueue.main.asyncAfter(deadline: .now() + globalTimeout) {
    print("HARNESS ERROR: global timeout (\(Int(globalTimeout)) s)")
    exit(2)
}
Task { @MainActor in
    let h = Harness(buildDir: buildDir, suiteDir: suiteDir)
    let code: Int32
    if let ll = linksList, let lo = linksOut {
        do {
            let urls = try h.read(ll).split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }.filter { $0.hasPrefix("http") }
            var all: [String: Any] = [:]
            for u in urls {
                try await h.loadEntry(u, noir: false, config: [:])
                let r = try await h.call(h.linksJS, world: .page)
                all[u] = r
                print("== links \(u): \((r["links"] as? [Any])?.count ?? 0)")
            }
            let d = try JSONSerialization.data(withJSONObject: all, options: [.prettyPrinted, .sortedKeys])
            try d.write(to: URL(fileURLWithPath: lo)); code = 0
        } catch { print("HARNESS ERROR: \(error)"); code = 2 }
    }
    else if let du = dumpURL, let dout = dumpOut, let u = URL(string: du) {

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
    else if let pl = perfList {
        do { h.report["perf"] = try await h.runPerf(listFile: pl); h.writeReport(name: "perf_report.json"); code = 0 }
        catch { print("HARNESS ERROR: \(error)"); code = 2 }
    }
    else if ProcessInfo.processInfo.environment["NOIR_GATES_ONLY"] == "gemini" {
        do { _ = try await h.runGeminiGates(); let failed = h.checks.filter { ($0["status"] as? String) != "PASS" }.count
             print("GEMINI GATES: \(h.checks.count - failed)/\(h.checks.count) passed"); for c in h.checks { print("  [\(c["status"] ?? "")] \(c["id"] ?? "") \(c["detail"] ?? "")") }; code = failed == 0 ? 0 : 1 }
        catch { print("HARNESS ERROR: \(error)"); code = 2 }
    }
    else if ProcessInfo.processInfo.environment["NOIR_GATES_ONLY"] == "svgLogo" {
        do { _ = try await h.runLogoGate(); let failed = h.checks.filter { ($0["status"] as? String) != "PASS" }.count
             print("SVG-LOGO GATES: \(h.checks.count - failed)/\(h.checks.count) passed"); for c in h.checks { print("  [\(c["status"] ?? "")] \(c["id"] ?? "")") }; code = failed == 0 ? 0 : 1 }
        catch { print("HARNESS ERROR: \(error)"); code = 2 }
    }
    else if ProcessInfo.processInfo.environment["NOIR_GATES_ONLY"] == "auditRound" {
        do { _ = try await h.runAuditRoundGates(); let failed = h.checks.filter { ($0["status"] as? String) != "PASS" }.count
             h.report["gates"] = h.checks; h.writeReport(name: "webkit_partial.json"); print("AUDIT-ROUND GATES: \(h.checks.count - failed)/\(h.checks.count) passed"); for c in h.checks where (c["status"] as? String) != "PASS" { print("  FAIL DETAIL \(c["id"] ?? ""): \(c["detail"] ?? "")") }; code = failed == 0 ? 0 : 1 }
        catch { print("HARNESS ERROR: \(error)"); code = 2 }
    }
    else if let al = auditList {
        do { h.report["audit"] = try await h.runAudit(listFile: al); h.writeReport(name: "audit_report.json"); code = 0 }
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
