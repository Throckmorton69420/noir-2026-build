// Real-WebKit verification harness for the patched Noir 2026.2.4 build.
//
// Build:  mkdir -p .build && swiftc -O test_webkit.swift -o .build/test_webkit
// Run:    ./.build/test_webkit [buildDir] [suiteDir]
//         buildDir defaults to ".", suiteDir defaults to "../Noir and Dark Reader"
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

    func config(theme: String, enabled: String = "on", sites: [String: Any] = [:], updatedAt: Int = 1) -> [String: Any] {
        return ["global": ["enabled": enabled, "theme": theme, "ignoreBuiltInDarkMode": false],
                "sites": sites, "settings": [:], "updatedAt": updatedAt]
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
                else if (name === "fetch") resp = { error: true, message: "harness: network disabled" };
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
        if noir {
            // NOIR_STANDALONE=<file> swaps in a dev bundle (e.g. unstripped forensics) for probe sessions.
            let standalone = try read(ProcessInfo.processInfo.environment["NOIR_STANDALONE"] ?? (buildDir as NSString).appendingPathComponent("standalone.js"))
            let src = bridgeMock(config: config) + "\n;" + standalone
            ucc.addUserScript(WKUserScript(source: src, injectionTime: .atDocumentStart, forMainFrameOnly: false, in: noirWorld))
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
            let html = try read((suiteDir as NSString).appendingPathComponent("torture-test.html"))
            let repeats = Int(ProcessInfo.processInfo.environment["NOIR_PROBE_REPEAT"] ?? "1") ?? 1
            for _ in 0..<max(1, repeats) {
                _ = try newWebView(noir: true, config: config(theme: theme))
                try await load(html: html, base: "http://\(siteHost)/torture-test.html")
                await sleep(2200)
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

    func writeReport() {
        let dir = (buildDir as NSString).appendingPathComponent(".build")
        try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
        let path = (dir as NSString).appendingPathComponent("webkit_scorecard.json")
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
let buildDir = args.count > 1 ? args[1] : FileManager.default.currentDirectoryPath
let suiteDir = args.count > 2 ? args[2] : ((buildDir as NSString).deletingLastPathComponent as NSString).appendingPathComponent("Noir and Dark Reader")

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
DispatchQueue.main.asyncAfter(deadline: .now() + 300) {
    print("HARNESS ERROR: global timeout (300 s)")
    exit(2)
}
Task { @MainActor in
    let h = Harness(buildDir: buildDir, suiteDir: suiteDir)
    let code = probeFile != nil ? await h.runProbe(file: probeFile!, theme: probeTheme) : await h.runAll()
    exit(code)
}
app.run()
