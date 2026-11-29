#!/usr/bin/env python3
import json
import os
import re
import shutil
import subprocess
import sys
import zipfile

BUILD_DIR = os.path.dirname(os.path.abspath(__file__))

APP_PATH = "/Applications/Patched-Noir.app"
EXT_RES = os.path.join(APP_PATH, "Contents/PlugIns/Extension.appex/Contents/Resources")
MAC_EXT_RES = os.path.join(APP_PATH, "Contents/PlugIns/Mac Extension.appex/Contents/Resources")
IOS_IPA_SRC = os.path.join(BUILD_DIR, "Noir-iOS-base.ipa")
IOS_IPA_OUT = os.path.join(BUILD_DIR, "Noir-2026.2.4-Fixed-iOS.ipa")
MAC_ZIP_OUT = os.path.join(BUILD_DIR, "Noir-2026.2.4-Fixed-macOS.zip")

CSP_BG_HANDLER = r"""
;(function noirCspAndSubframeBridge(){
  "use strict";
  if (typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.onMessage) return;
  var MAX_CSS_CHARS = 65536;
  var injectedByFrame = new Map();
  chrome.runtime.onMessage.addListener(function(msg, sender, sendResponse) {
    if (!msg || typeof msg !== "object" || msg.destination !== "noirCsp") return;
    if (!sender || sender.id !== chrome.runtime.id) return;
    if (msg.type === "removeCSS") {
      if (!sender.tab || typeof sender.tab.id !== "number" || typeof sender.frameId !== "number") {
        sendResponse({ ok: false });
        return true;
      }
      var rKey = sender.tab.id + ":" + sender.frameId;
      var prevCss = injectedByFrame.get(rKey);
      injectedByFrame.delete(rKey);
      if (prevCss && chrome.scripting && typeof chrome.scripting.removeCSS === "function") {
        try {
          chrome.scripting.removeCSS({ target: { tabId: sender.tab.id, frameIds: [sender.frameId] }, css: prevCss }, function() {
            sendResponse({ ok: !chrome.runtime.lastError });
          });
        } catch (_) { sendResponse({ ok: false }); }
      } else {
        sendResponse({ ok: true });
      }
      return true;
    }
    if (msg.type === "insertCSS") {
      var css = typeof msg.css === "string" ? msg.css : "";
      if (!css || css.length > MAX_CSS_CHARS || /@import\b|url\s*\(/i.test(css) || !sender.tab || typeof sender.tab.id !== "number" || typeof sender.frameId !== "number") {
        sendResponse({ ok: false });
        return true;
      }
      var fKey = sender.tab.id + ":" + sender.frameId;
      var target = { tabId: sender.tab.id, frameIds: [sender.frameId] };
      var oldCss = injectedByFrame.get(fKey);
      if (oldCss === css) { sendResponse({ ok: true }); return true; }
      if (chrome.scripting && typeof chrome.scripting.insertCSS === "function") {
        try {
          if (oldCss && typeof chrome.scripting.removeCSS === "function") {
            chrome.scripting.removeCSS({ target: target, css: oldCss }, function() { void chrome.runtime.lastError; });
          }
          chrome.scripting.insertCSS({ target: target, css: css }, function() {
            var ok = !chrome.runtime.lastError;
            if (ok) injectedByFrame.set(fKey, css);
            sendResponse({ ok: ok });
          });
        } catch (_) {
          sendResponse({ ok: false });
        }
      } else if (chrome.tabs && typeof chrome.tabs.insertCSS === "function") {
        try {
          chrome.tabs.insertCSS(sender.tab.id, { frameId: sender.frameId, code: css }, function() {
            var ok = !chrome.runtime.lastError;
            if (ok) injectedByFrame.set(fKey, css);
            sendResponse({ ok: ok });
          });
        } catch (_) { sendResponse({ ok: false }); }
      } else {
        sendResponse({ ok: false });
      }
      return true;
    }
    if (msg.type === "checkSubframeDark") {
      if (!sender.tab || typeof sender.tab.id !== "number") {
        sendResponse({ ok: false, active: false });
        return true;
      }
      if (chrome.scripting && typeof chrome.scripting.executeScript === "function") {
        try {
          chrome.scripting.executeScript({
            target: { tabId: sender.tab.id, frameIds: [0] },
            func: function() {
              try {
                var st = document.querySelectorAll("style.noir");
                for (var i = 0; i < st.length; i++) {
                  if (!st[i].disabled && st[i].textContent && st[i].textContent.trim().length > 0) return true;
                }
              } catch (_) {}
              return false;
            }
          }, function(results) {
            var isAct = !chrome.runtime.lastError && !!(results && results[0] && results[0].result);
            sendResponse({ ok: true, active: isAct });
          });
        } catch (_) {
          sendResponse({ ok: true, active: false });
        }
      } else {
        sendResponse({ ok: true, active: false });
      }
      return true;
    }
  });
})();
"""

POPUP_CUTOUT_CSS = """
#noir-cutout-bar{display:flex;flex-direction:column;gap:10px;padding:12px 16px;margin:0 var(--system-section-horizontal-margin, 16px) 18px;border-radius:var(--system-row-corner-radius, 12px);background:var(--system-row-background);border:1px solid var(--system-row-separator);font-size:13px;color:var(--system-text-color);flex-shrink:0}
.noir-cutout-header{display:flex;align-items:center;justify-content:space-between;gap:8px}
.noir-cutout-title{font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.03em;color:var(--system-secondary-text-color)}
.noir-cutout-saved{font-size:11px;font-weight:600;color:var(--system-mint);opacity:0;transition:opacity 0.2s ease}
.noir-cutout-saved.visible{opacity:1}
.noir-cutout-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.noir-cutout-row select{-webkit-appearance:none;appearance:none;height:34px;min-height:34px;max-width:190px;padding:4px 12px;border-radius:8px;border:1px solid var(--system-row-separator);background:var(--system-secondary-background);color:var(--system-text-color);font-size:12px;cursor:pointer}
.noir-cutout-toggle input[type="checkbox"]{width:18px;height:18px;accent-color:var(--system-purple);cursor:pointer}
"""

def read_text(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()

def write_text(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(data)

def strip_dev_forensics(js_text):
    stripped = re.sub(
        r"/\*__NOIR_DEV_FORENSICS_START__\*/.*?/\*__NOIR_DEV_FORENSICS_END__\*/",
        "",
        js_text,
        flags=re.DOTALL,
    )
    assert "__noirDumpForensics" not in stripped, "Dev forensics failed to strip!"
    return stripped

def build_manifest(existing_manifest_path):
    m = json.loads(read_text(existing_manifest_path))
    m["content_scripts"] = [
        {"matches": ["<all_urls>"], "js": ["dist/content/noir-prepaint.js"], "all_frames": True, "match_about_blank": True, "run_at": "document_start"},
        {"matches": ["<all_urls>"], "js": ["dist/content/shared.js"], "all_frames": False, "run_at": "document_start"},
        {"matches": ["<all_urls>"], "js": ["dist/content/main.js"], "all_frames": False, "run_at": "document_start"},
        {"matches": ["<all_urls>"], "js": ["dist/content/frame.js"], "all_frames": True, "match_about_blank": True, "run_at": "document_start"},
        {"matches": ["<all_urls>"], "js": ["dist/content/noir-enhance.js"], "all_frames": True, "match_about_blank": True, "run_at": "document_start"},
    ]
    war = m.get("web_accessible_resources", [])
    if "dist/content/noir-main-bridge.js" not in war:
        war.append("dist/content/noir-main-bridge.js")
    m["web_accessible_resources"] = war
    return json.dumps(m, indent=4) + "\n"

def build_background(existing_bg_path):
    bg = read_text(existing_bg_path)
    marker = ";(function noirCspAndSubframeBridge()"
    if marker in bg:
        bg = bg[:bg.index(marker)].rstrip() + "\n"
    return bg.rstrip() + "\n" + CSP_BG_HANDLER.lstrip()

def build_standalone(patched_core_js, prepaint_js, enhance_js):
    return ";" + prepaint_js.rstrip() + "\n;/* END NOIR PREPAINT */\n" + patched_core_js.lstrip() + "\n;" + enhance_js.rstrip() + "\n"

def build_popup_css(existing_css_path):
    css = read_text(existing_css_path)
    idx = css.find("#noir-cutout-bar{")
    if idx != -1:
        css = css[:idx].rstrip()
    return css + "\n" + POPUP_CUTOUT_CSS.strip() + "\n"

def main():
    # Ensure Phase 2 core bundles are freshly built from clean base_core
    subprocess.run([sys.executable, os.path.join(BUILD_DIR, "tools/patch_core_engine.py")], check=True)

    prepaint_raw = read_text(os.path.join(BUILD_DIR, "noir-prepaint.js"))
    main_bridge_js = read_text(os.path.join(BUILD_DIR, "noir-main-bridge.js"))
    prepaint_js = prepaint_raw.replace('/*__NOIR_INLINE_BRIDGE__*/""', json.dumps(main_bridge_js))
    enhance_js = strip_dev_forensics(read_text(os.path.join(BUILD_DIR, "noir-enhance.js")))
    diag_bar_js = read_text(os.path.join(BUILD_DIR, "noir-diag-bar.js"))
    user_script_js = read_text(os.path.join(BUILD_DIR, "SafariExtensionViewUserScript.js"))
    patched_standalone_core = read_text(os.path.join(BUILD_DIR, "standalone.core.patched.js"))
    patched_shared_js = read_text(os.path.join(BUILD_DIR, "shared.js"))

    # 1. Build derived files
    manifest_str = build_manifest(os.path.join(EXT_RES, "manifest.json"))
    bg_str = build_background(os.path.join(EXT_RES, "dist/background.js"))
    standalone_str = build_standalone(patched_standalone_core, prepaint_js, enhance_js)
    popup_css_str = build_popup_css(os.path.join(EXT_RES, "dist/popup/style/popup.css"))

    # Save staged release copies in BUILD_DIR
    write_text(os.path.join(BUILD_DIR, "manifest.json"), manifest_str)
    write_text(os.path.join(BUILD_DIR, "background.js"), bg_str)
    write_text(os.path.join(BUILD_DIR, "standalone.js"), standalone_str)
    write_text(os.path.join(BUILD_DIR, "popup.css"), popup_css_str)
    write_text(os.path.join(BUILD_DIR, "noir-prepaint.built.js"), prepaint_js)
    write_text(os.path.join(BUILD_DIR, "noir-enhance.release.js"), enhance_js)

    # 2. Sync into BOTH macOS Extension.appex and Mac Extension.appex
    for target_res in [EXT_RES, MAC_EXT_RES]:
        write_text(os.path.join(target_res, "dist/content/noir-prepaint.js"), prepaint_js)
        write_text(os.path.join(target_res, "dist/content/noir-main-bridge.js"), main_bridge_js)
        write_text(os.path.join(target_res, "dist/content/noir-enhance.js"), enhance_js)
        write_text(os.path.join(target_res, "dist/content/shared.js"), patched_shared_js)
        write_text(os.path.join(target_res, "dist/content/standalone.js"), standalone_str)
        write_text(os.path.join(target_res, "dist/popup/js/noir-diag-bar.js"), diag_bar_js)
        write_text(os.path.join(target_res, "dist/popup/style/popup.css"), popup_css_str)
        write_text(os.path.join(target_res, "dist/background.js"), bg_str)

    write_text(os.path.join(EXT_RES, "manifest.json"), manifest_str)
    write_text(os.path.join(MAC_EXT_RES, "SafariExtensionViewUserScript.js"), user_script_js)

    # 3. Strip macOS extended attributes and ad-hoc re-sign all PlugIns and Patched-Noir.app
    subprocess.run(["xattr", "-cr", APP_PATH], check=False)
    plugins_dir = os.path.join(APP_PATH, "Contents/PlugIns")
    for item in sorted(os.listdir(plugins_dir)):
        if item.endswith(".appex"):
            p = os.path.join(plugins_dir, item)
            subprocess.run(["codesign", "--force", "--sign", "-", "--preserve-metadata=entitlements", p], check=True)
    subprocess.run(["codesign", "--force", "--sign", "-", "--preserve-metadata=entitlements", APP_PATH], check=True)
    subprocess.run(["codesign", "--verify", "--deep", "--strict", APP_PATH], check=True)
    print("OK: macOS Patched-Noir.app updated and codesign verified")

    # 4. Package macOS zip (--norsrc avoids embedding ._ FinderInfo resource forks that break codesign --verify)
    if os.path.exists(MAC_ZIP_OUT):
        os.remove(MAC_ZIP_OUT)
    subprocess.run(["ditto", "-c", "-k", "--norsrc", "--keepParent", APP_PATH, MAC_ZIP_OUT], check=True)
    print(f"OK: Packaged {MAC_ZIP_OUT} ({os.path.getsize(MAC_ZIP_OUT)} bytes)")

    # 5. Patch & repackage iOS IPA (unsigned for Feather)
    ios_work = os.path.join(BUILD_DIR, "ios_unpack")
    if os.path.exists(ios_work):
        shutil.rmtree(ios_work)
    os.makedirs(ios_work, exist_ok=True)
    with zipfile.ZipFile(IOS_IPA_SRC, "r") as zf:
        zf.extractall(ios_work)

    ios_ext = os.path.join(ios_work, "Payload/Noir.app/PlugIns/Extension.appex")
    ios_manifest_str = build_manifest(os.path.join(ios_ext, "manifest.json"))
    ios_bg_str = build_background(os.path.join(ios_ext, "dist/background.js"))
    ios_popup_css_str = build_popup_css(os.path.join(ios_ext, "dist/popup/style/popup.css"))

    write_text(os.path.join(ios_ext, "manifest.json"), ios_manifest_str)
    write_text(os.path.join(ios_ext, "dist/content/noir-prepaint.js"), prepaint_js)
    write_text(os.path.join(ios_ext, "dist/content/noir-main-bridge.js"), main_bridge_js)
    write_text(os.path.join(ios_ext, "dist/content/noir-enhance.js"), enhance_js)
    write_text(os.path.join(ios_ext, "dist/content/shared.js"), patched_shared_js)
    write_text(os.path.join(ios_ext, "dist/content/standalone.js"), standalone_str)
    write_text(os.path.join(ios_ext, "dist/popup/js/noir-diag-bar.js"), diag_bar_js)
    write_text(os.path.join(ios_ext, "dist/popup/style/popup.css"), ios_popup_css_str)
    write_text(os.path.join(ios_ext, "dist/background.js"), ios_bg_str)

    # The base .ipa stores every file 0644 (extractall drops modes anyway): give Mach-O binaries their execute bit
    # so the unsigned .ipa installs without relying on the sideloader to repair permissions.
    MACHO = {b"\xcf\xfa\xed\xfe", b"\xce\xfa\xed\xfe", b"\xca\xfe\xba\xbe", b"\xbe\xba\xfe\xca"}
    for dp, _, fns in os.walk(os.path.join(ios_work, "Payload")):
        for fn in fns:
            fp = os.path.join(dp, fn)
            with open(fp, "rb") as fh:
                if fh.read(4) in MACHO:
                    os.chmod(fp, 0o755)

    if os.path.exists(IOS_IPA_OUT):
        os.remove(IOS_IPA_OUT)
    subprocess.run(["zip", "-qr", IOS_IPA_OUT, "Payload"], cwd=ios_work, check=True)
    subprocess.run(["unzip", "-tq", IOS_IPA_OUT], check=True)
    shutil.rmtree(ios_work)
    print(f"OK: Packaged & verified {IOS_IPA_OUT} ({os.path.getsize(IOS_IPA_OUT)} bytes)")

if __name__ == "__main__":
    main()
