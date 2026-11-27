import Foundation
import WebKit
import AppKit

class NoirWebKitTester: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
    let webView: WKWebView
    var popupWV: WKWebView?
    let buildDir: String
    var results: [String: Any] = [:]
    var done = false
    var step = 0

    init(buildDir: String) {
        self.buildDir = buildDir
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let ucc = WKUserContentController()
        config.userContentController = ucc
        self.webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 1280, height: 900), configuration: config)
        super.init()
        ucc.add(self, name: "noirTest")
        webView.navigationDelegate = self
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if let dict = message.body as? [String: Any] {
            for (k, v) in dict { results[k] = v }
        }
    }

    func readFile(_ name: String) -> String {
        let p = (buildDir as NSString).appendingPathComponent(name)
        return (try? String(contentsOfFile: p, encoding: .utf8)) ?? ""
    }

    func runSuite() {
        let prepaint = readFile("noir-prepaint.js")
        let enhance = readFile("noir-enhance.js")

        let html = """
        <!DOCTYPE html>
        <html>
        <head>
        <meta charset="utf-8">
        <style class="noir">
          :root {
            --noir-base-bg: #000000;
            --noir-base-text: #e8e8e8;
            --noir-base-border: #333333;
            --noir-base-selection-background: #1d4ed8;
            --noir-base-selection-text: #ffffff;
          }
          body { background: #000000; color: #e8e8e8; margin: 0; font-family: -apple-system; }
        </style>
        <style id="page-styles">
          @property --site-surface-bg { syntax: '<color>'; inherits: true; initial-value: #ffffff; }
          #sticky-hdr { position: fixed; top: 0; left: 0; width: 1200px; height: 64px; background: transparent; z-index: 20; }
          #glass-hdr { position: sticky; top: 0; width: 1200px; height: 50px; background: rgba(255,255,255,0.7); -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px); }
          #kaggle-create { background: #ffffff; color: #f8f8f8; border-radius: 20px; padding: 8px 16px; border: none; }
          #ai-name { font-size: 32px; background-image: linear-gradient(90deg, rgb(25,25,30), rgb(40,40,50)); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; }
          #starlight-card { width: 320px; height: 120px; background: #000000; border: none; border-radius: 8px; }
          #foundation-alert { width: 400px; height: 48px; background: #fefce8; color: #333333; }
          #foundation-cyan { width: 400px; height: 48px; background: rgb(0, 210, 235); color: #eeeeee; }
          #qr-img { width: 120px; height: 120px; }
          .color-swatch { width: 24px; height: 24px; background: rgb(15, 23, 42); display: inline-block; }
          .katex .frac-line { border-bottom: 1px solid currentColor; color: #e8e8e8; }
          .product-card { width: 280px; height: 320px; background: #050505; }
          #persol-img { width: 240px; height: 160px; display: block; }
          #skeleton-box { width: 240px; height: 24px; background-image: linear-gradient(90deg, #f0f0f0, #e0e0e0, #f0f0f0); }
        </style>
        </head>
        <body>
          <header id="sticky-hdr">Persol Nav</header>
          <div id="glass-hdr">Glass Nav</div>
          <button id="kaggle-create">+ Create</button>
          <h1>Hi <span id="ai-name">Shashank,</span> what's on your mind?</h1>
          <div id="starlight-card" class="card">Card title</div>
          <div id="foundation-alert">Pale yellow warning callout</div>
          <div id="foundation-cyan">Cyan alert text</div>
          <div class="product-card">
            <img id="persol-img" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFklEQVQYV2NkYGD4z0AEYBxVSFUAAA4AAQ/3v24AAAAASUVORK5CYII=" alt="PO3410V">
            <div>PO3410V $422.00 5 colors Prescription available</div>
          </div>
          <img id="qr-img" class="qr-code" alt="2FA QR Code" src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFklEQVQYV2NkYGD4z0AEYBxVSFUAAA4AAQ/3v24AAAAASUVORK5CYII=">
          <span class="color-swatch" aria-label="Navy color"></span>
          <div class="katex"><span class="frac-line"></span></div>
          <div id="skeleton-box" class="skeleton"></div>
          <div id="shadow-host"></div>
          <script>
            const host = document.getElementById('shadow-host');
            const sr = host.attachShadow({mode: 'open'});
            sr.innerHTML = '<div id="sr-box" style="background:#ffffff;color:#111111;width:200px;height:40px;">Shadow text</div>';
          </script>
        </body>
        </html>
        """

        webView.loadHTMLString(html, baseURL: URL(string: "https://www.persol.com/usa/eyeglasses")!)

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) {
            self.webView.evaluateJavaScript(prepaint + "\n" + enhance + "\n;\"ok\";") { _, err in
                if let err = err { print("INJECT ERR:", err) }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
                    let checkJS = """
                    (function() {
                      window.__noirEnhance.repairNow();
                      const res = {};
                      res.prepaintMetaTheme = document.querySelector('meta[name="theme-color"]')?.getAttribute('content');
                      res.kaggleBtnSurface = document.getElementById('kaggle-create').getAttribute('data-noir-surface');
                      res.aiNameGradBoost = document.getElementById('ai-name').getAttribute('data-noir-grad-text');
                      res.aiNameNoStrip = document.getElementById('ai-name').getAttribute('data-noir-bg-grad');
                      res.stickyHdrOpaque = document.getElementById('sticky-hdr').getAttribute('data-noir-header-opaque');
                      res.glassHdr = document.getElementById('glass-hdr').getAttribute('data-noir-glass');
                      res.starlightElevated = document.getElementById('starlight-card').getAttribute('data-noir-elevated');
                      res.calloutTinted = document.getElementById('foundation-alert').getAttribute('data-noir-callout');
                      res.cyanTextInk = document.getElementById('foundation-cyan').getAttribute('data-noir-text');
                      res.qrProtected = document.getElementById('qr-img').getAttribute('data-noir-qr');
                      res.swatchProtected = document.querySelector('.color-swatch').getAttribute('data-noir-swatch');
                      res.skeletonFixed = document.getElementById('skeleton-box').getAttribute('data-noir-skeleton');
                      res.persolCutoutMuted = document.getElementById('persol-img').getAttribute('data-noir-cutout');
                      window.__noirEnhance.setCutoutMode('light');
                      res.persolCutoutLight = document.getElementById('persol-img').getAttribute('data-noir-cutout');
                      window.__noirEnhance.setCutoutMode('off');
                      res.persolCutoutOff = document.getElementById('persol-img').getAttribute('data-noir-cutout');
                      res.shadowTracked = window.__noirEnhance.trackedCounts().shadows;
                      res.oklchParse = window.__noirEnhance.parseColor('oklch(0.7 0.15 240)') !== null;
                      res.p3Parse = window.__noirEnhance.parseColor('color(display-p3 1 0.5 0)') !== null;
                      res.varOverridePresent = !!document.querySelector('style[data-noir-var-override]');
                      window.__noirEnhance.teardown();
                      res.leftoverAfterTeardown = document.querySelectorAll('[data-noir-surface],[data-noir-text],[data-noir-cutout],[data-noir-elevated],[data-noir-qr]').length;
                      return JSON.stringify(res);
                    })();
                    """
                    self.webView.evaluateJavaScript(checkJS) { val, err2 in
                        if let err2 = err2 { print("CHECK ERR:", err2) }
                        if let s = val as? String { print("WEBKIT_RESULTS:", s) }
                        // Now test popup noir-diag-bar.js + SafariExtensionViewUserScript.js in macOS AppExt mode!
                        self.runPopupTest()
                    }
                }
            }
        }
    }

    func runPopupTest() {
        let userScript = readFile("SafariExtensionViewUserScript.js")
        let diagBar = readFile("noir-diag-bar.js")
        let popupHTML = """
        <!DOCTYPE html>
        <html><body><div id="app"><div id="container" class="Mac"><section><div class="row">Noir</div></section></div></div></body></html>
        """
        let pCfg = WKWebViewConfiguration()
        pCfg.websiteDataStore = .nonPersistent()
        let testWV = WKWebView(frame: NSRect(x: 0, y: 0, width: 370, height: 540), configuration: pCfg)
        self.popupWV = testWV
        testWV.loadHTMLString(popupHTML, baseURL: URL(string: "https://popup.local/")!)
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) {
            let mockBridge = """
            window.__dispatched = [];
            window.webkit = {
              messageHandlers: {
                noir: {
                  postMessage: function(msg) {
                    window.__dispatched.push(msg);
                    var cb = msg.userInfo && msg.userInfo.callbackID;
                    if (msg.name === 'getActiveTabURL' && cb) {
                      setTimeout(function() {
                        safari.self._eventListeners.get('message')({ name: 'response', message: { callbackID: cb, response: { rawURL: 'https://www.persol.com/usa/eyeglasses' } } });
                      }, 10);
                    } else if (msg.name === 'getConfig' && cb) {
                      setTimeout(function() {
                        safari.self._eventListeners.get('message')({ name: 'response', message: { callbackID: cb, response: { config: JSON.stringify({ updatedAt: 1000, noirEnhancePrefs: { defaultMode: 'muted', perSite: {}, antiSmear: false, hdrLimit: true } }) } } });
                      }, 10);
                    }
                  }
                }
              }
            };
            """
            testWV.evaluateJavaScript(mockBridge + "\n" + userScript + "\n" + diagBar + "\n;\"ok\";") { _, err in
                if let err = err { print("POPUP ERR:", err) }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) {
                    let verifyPopup = """
                    (function() {
                      var bar = document.getElementById('noir-cutout-bar');
                      var selSite = document.getElementById('noir-cutout-site');
                      var selDef = document.getElementById('noir-cutout-default');
                      var rowSiteDisp = selSite ? selSite.parentElement.style.display : 'missing';
                      selSite.value = 'light';
                      selSite.dispatchEvent(new Event('change'));
                      selDef.value = 'light';
                      selDef.dispatchEvent(new Event('change'));
                      return JSON.stringify({
                        barMounted: !!bar,
                        rowSiteVisible: rowSiteDisp === 'flex',
                        siteValue: selSite.value,
                        defValue: selDef.value,
                        dispatchedNames: window.__dispatched.map(function(d){ return d.name; })
                      });
                    })();
                    """
                    testWV.evaluateJavaScript(verifyPopup) { val, err2 in
                        if let err2 = err2 { print("POPUP CHECK ERR:", err2) }
                        if let s = val as? String { print("POPUP_RESULTS:", s) }
                        NSApp.terminate(nil)
                    }
                }
            }
        }
    }
}

let app = NSApplication.shared
let buildDir = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."
let tester = NoirWebKitTester(buildDir: buildDir)
tester.runSuite()
DispatchQueue.main.asyncAfter(deadline: .now() + 10.0) {
    print("TIMEOUT")
    NSApp.terminate(nil)
}
app.run()
