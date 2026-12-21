#!/usr/bin/env python3
import hashlib
import os
import subprocess
import zipfile

bdir = os.path.dirname(os.path.abspath(__file__))
app = "/Applications/Patched-Noir.app"
ipa = os.path.join(bdir, "Noir-2026.3-Fixed-iOS.ipa")
mac_zip = os.path.join(bdir, "Noir-2026.3-Fixed-macOS.zip")
jsc = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc"

def sha(data): return hashlib.sha256(data).hexdigest()
def sha_file(p): return sha(open(p, "rb").read())

# 1. JS syntax checks via Apple JSC checkSyntax()
js_files = [
    f"{bdir}/noir-prepaint.built.js",
    f"{bdir}/noir-main-bridge.js",
    f"{bdir}/noir-enhance.release.js",
    f"{bdir}/noir-diag-bar.js",
    f"{bdir}/shared.js",
    f"{bdir}/standalone.js",
    f"{app}/Contents/PlugIns/Mac Extension.appex/Contents/Resources/SafariExtensionViewUserScript.js",
]
for f in js_files:
    subprocess.run([jsc, "-e", "checkSyntax(arguments[0]);", "--", f], check=True)
    print(f"SYNTAX OK: {os.path.basename(f)}")

# 2. JSC unit suite: colour maths, continuous pixel classifier, verdict policy (groups / motion / 7 modes), prefs,
#    Core lifecycle bridge. Rendering behaviour is gated in real WebKit (test_webkit + tools/bench/general_probe.js).
subprocess.run([jsc, f"{bdir}/run_jsc_v4_tests.js", "--", bdir], check=True)

# 3. Static Precision OLED Engine & Deletion Ledger contract checks
enh_rel = open(f"{bdir}/noir-enhance.release.js", encoding="utf-8").read()
bar = open(f"{bdir}/noir-diag-bar.js", encoding="utf-8").read()
shared_rel = open(f"{bdir}/shared.js", encoding="utf-8").read()
standalone_rel = open(f"{bdir}/standalone.js", encoding="utf-8").read()

assert "__noirDumpForensics" not in enh_rel, "Dev telemetry leaked into release noir-enhance.js!"
assert "__noirDumpForensics" not in standalone_rel, "Dev telemetry leaked into release standalone.js!"
assert "location.hostname.includes" not in enh_rel, "Forbidden hostname hack found!"
assert "fetchCorsImage" not in enh_rel, "Forbidden CORS image re-fetch found!"
assert "crossOrigin" not in enh_rel, "Pixel sampler must never set crossOrigin (no CORS re-fetch)"
prep_rel = open(f"{bdir}/noir-prepaint.built.js", encoding="utf-8").read()
assert 'isLightTheme' in prep_rel, "noir-prepaint.js missing Sepia light-theme guard!"
assert 'color-scheme:light only!important' in prep_rel, "noir-prepaint.js missing light-only Safari 27.3 Adaptive Dark Mode guard!"
assert 'img[data-noir-timg=\\"invert\\"]' in prep_rel and 'img[data-noir-timg=\\"studio-gray\\"]' in prep_rel, "Stage-0 prepaint missing transparent-image treatments"
# r17: Stage-0 image treatments are a copy of noir-enhance's sheet; they must stay declaration-identical (a drift is a
# one-frame flash between prepaint and enhance) and cover every img verdict enhance can write.
import re as _re
def _norm(d): return _re.sub(r"\s+", "", d).rstrip(";")
_pre = {m.group(1): _norm(m.group(2)) for m in _re.finditer(r'html body img\[data-noir-timg=\\"([\w-]+)\\"\]\{([^}]*)\}', prep_rel)}
_enh_src = open(f"{bdir}/noir-enhance.js", encoding="utf-8").read()
_enh = {m.group(1): _norm(m.group(2)) for m in _re.finditer(r'"html body img\[data-noir-timg=\\"([\w-]+)\\"\][^{\n]*\{ ([^}]*)\}', _enh_src)}
for m in _re.finditer(r'matCSS\("html body img\[data-noir-timg=\\"([\w-]+)\\"\][^)]*?, "([^"]+)", "([^"]+)"\)', _enh_src):
    _enh[m.group(1)] = _norm(f"background-color: {m.group(2)} !important; background-image: none !important; border-radius: 10px !important; box-shadow: inset 0 0 0 1px {m.group(3)} !important; filter: none !important;")
assert len(_enh) >= 8, f"could not parse enhance img treatments: {sorted(_enh)}"
assert set(_pre) == set(_enh), f"Stage-0 prepaint img treatments {sorted(_pre)} != enhance {sorted(_enh)}"
for _k in _enh:
    assert _pre[_k] == _enh[_k], f"Stage-0 prepaint '{_k}' drifted from noir-enhance: {_pre[_k]} vs {_enh[_k]}"
# r10: product photos are staged (cutout + object-alpha rim) or merged (backdrop keyed by an SVG filter) on OLED black.
assert "stage" in _enh and "merge" in _enh, "r10 stage/merge image treatments missing from noir-enhance"
assert "var(--noir-enh-key," in _enh["stage"] and "background-color:transparent!important" in _enh["merge"], "r10 stage/merge rules must read the per-image key filter"
assert "(doc.documentElement || doc.body)" in _enh_src, "r10 key filters must live in a rendered tree (WebKit drops <filter> under <head>)"
for gone in ("data-noir-timg-slot", "data-noir-on-light-mat", "data-noir-dark-btn", "data-noir-timg-bg"):
    assert gone not in prep_rel and gone not in enh_rel, f"r15 attribute {gone} must be gone (v4 writes only DATA_ATTRS)"
bridge_src = open(f"{bdir}/noir-main-bridge.js", encoding="utf-8").read()
assert "nonce: BRIDGE_NONCE" not in bridge_src, "BRIDGE_NONCE plaintext leak still present in noir-main-bridge.js!"
assert "FRAMEBUFFER_BINDING" in bridge_src, "WebGL FBO guard missing from noir-main-bridge.js!"
assert "isNoirOwnedSheet" in bridge_src, "System 1 stylesheet exclusion missing from noir-main-bridge.js!"
assert 'VALID_MODES = ["smart", "studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original"]' in enh_rel
assert 'VALID_MODES = ["smart", "studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original"]' in bar
# v4 engine architecture contracts (lazy regions, post-paint reads, bounded slices, one canvas, owned attributes)
import re
m_attrs = re.search(r'var DATA_ATTRS = \[([^\]]*)\];', enh_rel)
assert m_attrs, "DATA_ATTRS ledger missing"
owned = re.findall(r'"([^"]+)"', m_attrs.group(1))
assert len(owned) <= 8, f"noir-enhance writes {len(owned)} attributes; the v4 contract is <= 8 (r15 had 75)"
written = set(re.findall(r'attr: "(data-noir-[a-z-]+)"', enh_rel)) | set(re.findall(r'setAttribute\("(data-noir-[a-z-]+)"', enh_rel))
for a in written:
    assert a in owned or a == "data-noir-enhance", f"noir-enhance writes {a} outside its DATA_ATTRS ledger (teardown would leak it)"
for needle, why in (
    ("CHUNK_BUDGET_MS = 2.8", "120Hz slice budget"),
    ("REGION_MAX = 300", "IO-observed regions bound the work to what is near the viewport"),
    ("new IntersectionObserver(onRegionIntersect", "regions are planned lazily as they approach the viewport"),
    ("function nextFramePostPaint", "reads run right after a paint (no forced style recalc)"),
    ("sharedSampleCanvas", "one shared 64x32 pixel canvas"),
    ("sharedSampleCanvas = null", "sampler freed on teardown/pagehide"),
    ("function classifyImagePixels", "continuous pixel evidence (no ink-share cliff)"),
    ("function groupFor", "one verdict per visual group (sibling consistency)"),
    ("function resolveTimg", "pure verdict policy (groups, motion, 7 modes)"),
    ("if (motion && eff === \"plate\") eff = \"none\"", "nothing boxed behind anything that moves"),
    ("document.getAnimations", "JS/WAAPI-driven rotation detected (not only CSS animation names)"),
    ("function paintedBackdrop", "painted backdrop verified by hit-testing, not inferred from the DOM"),
    ("function adaptiveContrastColor", "hue-preserving WCAG text floor"),
    ("prefers-contrast: more", "OS Increase Contrast -> WCAG AAA floor"),
    ("@property --noir-o-bg", "Patch 19 author-original custom properties registered non-inheriting"),
    ("@property --noir-o-bd", "Patch 19 author border/gradient originals registered non-inheriting"),
    ("removeCspFallbackCss", "CSP removeCSS teardown"),
    ("isNoirLifecycleStyle", "Core lifecycle style filter"),
    ("data-noir-fg", "text floor attribute"),
    ("var IS_SUBFRAME", "subframe rAF/timeout scheduler"),
    ("onStylesUpdated: function", "re-plan after Core's asynchronous stylesheet rewrites (Patch 13)"),
    ("restylePendingHidden", "no re-plans while the page is hidden (battery)"),
    ("@layer noir-floor {", "legibility floor duplicated into the first-declared cascade layer"),
    ("color-scheme: light only !important;", "light-theme color-scheme opt-out against Safari 27.3 Adaptive Dark Mode"),
):
    assert needle in enh_rel, f"noir-enhance release missing: {why}"
assert "-webkit-text-fill-color: var(--noir-enh-fg" not in enh_rel, "floor must not pin -webkit-text-fill-color (leaks onto descendants)"
assert "/*__NOIR_OLED_CORE_V3__*/" in shared_rel
assert "/*__NOIR_OLED_CORE_V3__*/" in standalone_rel
assert "const _isDark=" in shared_rel, "Patch 7 _modifyTextHSL WCAG floor missing from shared.js!"
assert "const _isDark=" in standalone_rel, "Patch 7 _modifyTextHSL WCAG floor missing from standalone.js!"
# r8 (WebKitGTK-found): __noirMeasureDark's `adm` lives outside try{} (r7 threw in finally{} and left every Noir sheet
# disabled); WNHost.enable() never republishes active:true over a disable() that ran inside it (Patch 26); Core, prepaint
# and enhance all declare an `only` color-scheme so Safari 27.3 Adaptive Dark Mode cannot invert Noir's output again.
for _name, _src in (("shared.js", shared_rel), ("standalone.js", standalone_rel)):
    assert "let v=!1,lcv=1,adm=null;try{" in _src, f"{_name}: __noirMeasureDark adm scope fix (Patch 23) missing!"
    assert "const __ng=this.__noirGen=(this.__noirGen|0)+1;" in _src and "__ng===this.__noirGen&&this.enabled&&this.rootContainer?.enabled&&(" in _src, f"{_name}: Patch 26 enable() re-entrancy guard missing!"
    assert "disable(){this.__noirGen=(this.__noirGen|0)+1,this.enabled=!1," in _src, f"{_name}: Patch 26 disable() generation bump missing!"
    assert 'isDarkTheme?"dark;color-scheme: dark only":"light only"' in _src and 'isDarkTheme?"dark only":"light only"' in _src, f"{_name}: Core ADM opt-out (Patch 2/25) missing!"
    assert 'embed[type="application/pdf"] { color-scheme: light only;' in _src, f"{_name}: inverted PDF ADM opt-out missing!"
    assert "e.persisted&&this.pageConfig&&" in _src, f"{_name}: Patch 23b pageshow pageConfig guard missing!"
    assert "if(lcv<.05&&" in _src, f"{_name}: r11 native-dark stand-down gate (dark canvas, light text, mostly dark viewport) missing!"
assert "(!isShadow && tv.isTrueBlack) ? \"html, body { background-color: \"" in enh_rel, "noir-enhance.js: true-black canvas pin (r9) missing"
assert "video, canvas, picture { color-scheme: normal; }" in enh_rel, "noir-enhance.js: media must keep the UA color-scheme (r9 revert of r8 light only)"
assert prep_rel.count("color-scheme:dark!important;color-scheme:dark only!important") == 2, "noir-prepaint.js shields must declare dark only (ADM opt-out)"
assert "color-scheme: dark !important; color-scheme: dark only !important;" in enh_rel and 'ensureMeta("color-scheme", "dark only")' in enh_rel, "noir-enhance.js must declare dark only (ADM opt-out)"
for label, core in (("shared.js", shared_rel), ("standalone.js", standalone_rel)):
    assert "body :where(:not(iframe):not([data-noir-timg]))" in core, f"Patch 6 zero-specificity :where() exclusion missing from {label}"
    assert "img:not([data-noir-timg]):not([data-noir-qr])" in core, f"Patch 4b imageFilter guard missing from {label}"
    assert "--noir-o-bg: " in core and "--noir-o-fg" in core and "--noir-o-bi: " in core and "--noir-o-bd: " in core, f"Patch 19 author-original properties missing from {label}"
    assert "--noir-o-mbm: " in core, f"Patch 27 author mix-blend-mode original (--noir-o-mbm) missing from {label}"
    assert '"mix-blend-mode"==' in core and "(multiply|darken|color-burn)" in core, f"Patch 20 blend-mode polarity missing from {label}"
    assert 'typeof' in core and '.getPropertyValue==="function"&&typeof' in core and '.nodeType===1&&' in core, f"Patch 21 cross-realm inline scan missing from {label}"
# 3a. Core Noir patch contracts (both bundles) — Patches 4c, 8, 9, 10, 11, 12 + QR guard
for label, core in (("shared.js", shared_rel), ("standalone.js", standalone_rel)):
    assert "svg:not([data-noir-qr]):not([data-noir-timg]) text" in core, f"Patch 4c svg-text scoping missing from {label}"
    assert "svg text { fill: rgb(232, 230, 227); }" not in core, f"Unpatched global svg text fill still in {label}"
    # Patch 8: lifecycle bridge on all four transitions; prepaint release ONLY on disable/destroy (zero-gap handoff)
    for ev in ("enable", "disable", "reload", "destroy"):
        assert f'window.__noirCoreLifecycle?.onState?.("{ev}"' in core, f"Patch 8 onState({ev}) missing from {label}"
    m_en = re.search(r'this\.rootContainer\.enable\(\),(?:__ng===this\.__noirGen&&this\.enabled&&this\.rootContainer\?\.enabled&&\()?window\.__noirCoreState=\{active:!0.*?\}\}disable\(\)\{', core)
    assert m_en and "__noirPrepaintRelease" not in m_en.group(0), f"Patch 8: __noirPrepaintRelease must never run in WNHost.enable() ({label})"
    assert core.count("window.__noirPrepaintRelease?.()") == 2, f"Patch 8: prepaint release must be exactly disable+destroy ({label})"
    assert 'static DefaultIgnoredSelectors=["[data-noir-timg]","[data-noir-qr]","[data-noir-qr] *","[data-noir-swatch]",' in core, f"Patch 9 ignored selectors missing from {label}"
    assert "window.__noirCoreLifecycle?.onSubContainer?.(" in core, f"Patch 10 sub-container hand-off missing from {label}"
    assert re.search(r'_makeCanvasIfNeeded\(\)\{if\(this\.canvasElement\)return;const \w+=256,\w+=256,', core), f"Patch 11 256x256 canvas cap missing from {label}"
    assert "_sc=Math.min(1,256/Math.max(_rw,_rh,1))" in core, f"Patch 11 aspect-preserving scale missing from {label}"
    assert re.search(r'performance\.now\(\)-\w+>=3\)', core) and "performance.now()-a>=1e3/60" not in core, f"Patch 11 3ms rAF budget missing from {label}"
    assert 'DOMContentLoaded",()=>{try{this.mutationObserver&&this._styleAllInlineStyledElements(e)}' in core, f"Patch 12 late inline scan missing from {label}"
    assert core.count("__noirIsProtectedSvg") >= 3, f"Patches 2/3 QR/protected-SVG guard not wired in {label}"
    assert "this.enabled&&window.__noirCoreLifecycle?.onStylesUpdated?.()};" in core, f"Patch 13 onStyleDidComplete -> onStylesUpdated missing from {label}"
    assert "if(__noirOutOfBodyAnchor(this)){" in core and "function __noirOutOfBodyAnchor(" in core, f"Patch 16 out-of-body managed styles missing from {label}"
    assert 'updatedValue:"var(--noir-bg-gradient-background, transparent)"' in core and 'originalValue:"var(--gradient-background)",updatedValue:"transparent"' not in core, f"Patch 15 .gradient darkened variable missing from {label}"
assert "function sampleGl" in bridge_src and "PIXEL_PACK_BUFFER_BINDING" in bridge_src, "Bridge WebGL pixel sampler (pack-buffer safe) missing"
for leak in ("__noirDevHooks", "devPassLog", "data-noir-dev-watch"):
    assert leak not in enh_rel and leak not in standalone_rel, f"Dev-only hook leaked into release: {leak}"
assert "queueMicrotask(applyLater)" in bridge_src, "Bridge must defer closed-root sheet past root.innerHTML templates"
assert 'if (currentShadowCss && !sr.querySelector("style[data-noir-enhance]"))' in bridge_src, "Bridge must re-ensure closed-root sheet after re-renders"
print("STATIC CONTRACT (v4 engine), ATTRIBUTE LEDGER & TELEMETRY STRIP OK")
print("CORE PATCH CONTRACTS 4b/4c/6/7/8/9/10/11/12/13/15/16/19/20 + QR GUARD OK")

# 3b. Manifest, background.js CSP handler, popup.html wiring & standalone.js fault-injection checks
import json
for manifest_path in [
    f"{app}/Contents/PlugIns/Extension.appex/Contents/Resources/manifest.json",
]:
    mf = json.load(open(manifest_path, encoding="utf-8"))
    assert "scripting" in mf.get("permissions", []), f"manifest.json missing scripting permission: {manifest_path}"
    cs_js = [js for entry in mf.get("content_scripts", []) for js in entry.get("js", [])]
    expected_tail = ["dist/content/noir-prepaint.js", "dist/content/shared.js", "dist/content/main.js", "dist/content/frame.js", "dist/content/noir-enhance.js"]
    assert cs_js == expected_tail, f"Unexpected content_scripts js order: {cs_js}"
    assert "dist/content/noir-main-bridge.js" in mf.get("web_accessible_resources", []), "manifest.json missing noir-main-bridge.js in web_accessible_resources!"
bg_src = open(f"{app}/Contents/PlugIns/Extension.appex/Contents/Resources/dist/background.js", encoding="utf-8").read()
assert "removeCSS" in bg_src, "background.js missing removeCSS teardown handler!"
assert "@import" in bg_src, "background.js missing @import/url CSS validation!"
# r8: the fallback injection settles each step on its own (one rejected executeScript must not strand the page light)
assert 'Promise.resolve().then(()=>l({tabId:e,allFrames:a},{file:"dist/content/"+f})).catch(()=>{})' in bg_src, "background.js fallback injection is not per-step settled!"
mac_popup_js = open(f"{app}/Contents/PlugIns/Extension.appex/Contents/Resources/dist/popup/js/popup.js", encoding="utf-8").read()
assert '8816:e=>{e.exports={CURRENT_PLATFORM:"macOS"}}' not in mac_popup_js and 'p==="MacIntel"&&t>1' in mac_popup_js, "popup.js must detect its platform at runtime (it ships in the iOS .ipa)"
mac_popup = open(f"{app}/Contents/PlugIns/Extension.appex/Contents/Resources/dist/popup/popup.html", encoding="utf-8").read()
assert "./js/noir-diag-bar.js" in mac_popup, "macOS popup.html missing noir-diag-bar.js!"

fault_check = (
    'var window = { location: { hostname: "example.com", pathname: "/", search: "" }, innerWidth: 1280, innerHeight: 800, '
    'addEventListener: function(){}, removeEventListener: function(){}, dispatchEvent: function(){}, '
    'get localStorage(){ throw new Error("SecurityError: sandboxed"); }, '
    'get sessionStorage(){ throw new Error("SecurityError: sandboxed"); }, '
    'getComputedStyle: function(){ return { getPropertyValue: function(){ return ""; }, backgroundColor: "rgb(255,255,255)", color: "rgb(0,0,0)" }; } };'
    'var self = window, top = window;'
    'var document = { readyState: "complete", documentElement: { setAttribute: function(){}, getAttribute: function(){ return null; }, removeAttribute: function(){}, appendChild: function(){}, style: { setProperty: function(){}, removeProperty: function(){} }, classList: { contains: function(){ return false; } } }, '
    'head: { appendChild: function(){} }, body: { querySelectorAll: function(){ return []; } }, '
    'createElement: function(t){ return { tagName: t.toUpperCase(), setAttribute: function(){}, getAttribute: function(){ return null; }, removeAttribute: function(){}, style: {}, classList: { add: function(){} } }; }, '
    'querySelector: function(){ return null; }, querySelectorAll: function(){ return []; }, getElementById: function(){ return null; }, '
    'addEventListener: function(){}, dispatchEvent: function(){} };'
    'var Element = function(){}; Element.prototype = {};'
    'var requestAnimationFrame = function(cb){ return 1; }; var cancelAnimationFrame = function(){};'
    'var setTimeout = function(){ return 1; }; var clearTimeout = function(){};'
    'var performance = { now: function(){ return 0; } };'
    'load(arguments[0] + "/noir-prepaint.built.js");'
    'load(arguments[0] + "/noir-enhance.release.js");'
    'if (!window.__noirEnhance || typeof window.__noirEnhance.repairNow !== "function") throw new Error("noir-enhance failed to initialize under throwing localStorage!");'
    'print("PASS FAULT INJECTION: Throwing localStorage/sessionStorage isolated cleanly");'
)
subprocess.run([jsc, "-e", fault_check, "--", bdir], check=True)

# 4. Byte-for-byte 3-way SHA-256 parity across macOS Extension.appex, Mac Extension.appex, and iOS IPA
files = [
    ("noir-prepaint.built.js", "dist/content/noir-prepaint.js"),
    ("noir-main-bridge.js", "dist/content/noir-main-bridge.js"),
    ("noir-enhance.release.js", "dist/content/noir-enhance.js"),
    ("shared.js", "dist/content/shared.js"),
    ("standalone.js", "dist/content/standalone.js"),
    ("noir-diag-bar.js", "dist/popup/js/noir-diag-bar.js"),
]
with zipfile.ZipFile(ipa, "r") as z:
    assert z.testzip() is None, "IPA zip integrity failed"
    ios_popup = z.read("Payload/Noir.app/PlugIns/Extension.appex/dist/popup/popup.html").decode("utf-8")
    assert "./js/noir-diag-bar.js" in ios_popup, "iOS popup.html missing noir-diag-bar.js!"
    ios_popup_js = z.read("Payload/Noir.app/PlugIns/Extension.appex/dist/popup/js/popup.js").decode("utf-8")
    assert '8816:e=>{e.exports={CURRENT_PLATFORM:"macOS"}}' not in ios_popup_js, "iOS popup.js still hardcodes CURRENT_PLATFORM macOS!"
    for exe in ("Payload/Noir.app/Noir", "Payload/Noir.app/PlugIns/Extension.appex/Extension"):
        mode = (z.getinfo(exe).external_attr >> 16) & 0o777
        assert mode & 0o111, f"{exe} has no execute bit in the .ipa (mode {oct(mode)})"
    ios_mf = json.loads(z.read("Payload/Noir.app/PlugIns/Extension.appex/manifest.json").decode("utf-8"))
    assert "scripting" in ios_mf.get("permissions", []), "iOS manifest.json missing scripting permission!"
    for src_name, rel in files:
        h_src = sha_file(f"{bdir}/{src_name}")
        h_ext = sha_file(f"{app}/Contents/PlugIns/Extension.appex/Contents/Resources/{rel}")
        h_mac = sha_file(f"{app}/Contents/PlugIns/Mac Extension.appex/Contents/Resources/{rel}")
        h_ipa = sha(z.read(f"Payload/Noir.app/PlugIns/Extension.appex/{rel}"))
        assert h_src == h_ext == h_mac == h_ipa, f"SHA mismatch for {src_name}"
        print(f"3-WAY SHA-256 MATCH [{src_name:24s}]: {h_src[:12]}")

with zipfile.ZipFile(mac_zip, "r") as mz:
    assert mz.testzip() is None, "macOS zip integrity failed"
print("ARCHIVE INTEGRITY OK (iOS .ipa + macOS .zip)")

subprocess.run(["codesign", "--verify", "--deep", "--strict", app], check=True)
print("CODESIGN DEEP STRICT OK")

# 5. Patched-Noir.app macOS bundle identity, dylib bridge, and ad-hoc-safe entitlements
import plistlib
for sub, expected_bid in [
    ("", "nl.jeffreykuiken.NoirApp.mac.patched"),
    ("Contents/PlugIns/Extension.appex", "nl.jeffreykuiken.NoirApp.mac.patched.WebExtension"),
    ("Contents/PlugIns/Mac Extension.appex", "nl.jeffreykuiken.NoirApp.mac.patched.Mac-Extension"),
    ("Contents/PlugIns/Intents Handler.appex", "nl.jeffreykuiken.NoirApp.mac.patched.Intents-Handler"),
    ("Contents/PlugIns/WidgetsExtension.appex", "nl.jeffreykuiken.NoirApp.mac.patched.WidgetsExtension"),
]:
    target = os.path.join(app, sub) if sub else app
    pl = plistlib.loads(open(os.path.join(target, "Contents/Info.plist"), "rb").read())
    assert pl.get("CFBundleIdentifier") == expected_bid, f"Bad CFBundleIdentifier in {target}: {pl.get('CFBundleIdentifier')}"
    ent = subprocess.check_output(["codesign", "-d", "--entitlements", ":-", target], text=True, stderr=subprocess.DEVNULL)
    assert "com.apple.developer.team-identifier" not in ent and "com.apple.application-identifier" not in ent, f"Restricted App Store entitlement leaked into {target}!"
    assert "group.NoirApp.data.patched" in ent, f"Missing group.NoirApp.data.patched in {target}!"
for bin_rel in [
    "Contents/MacOS/Noir",
    "Contents/PlugIns/Extension.appex/Contents/MacOS/Extension",
    "Contents/PlugIns/Mac Extension.appex/Contents/MacOS/Mac Extension",
    "Contents/PlugIns/Intents Handler.appex/Contents/MacOS/Intents Handler",
    "Contents/PlugIns/WidgetsExtension.appex/Contents/MacOS/WidgetsExtension",
]:
    ot = subprocess.check_output(["otool", "-L", os.path.join(app, bin_rel)], text=True)
    assert "libNoirMacGroupBridge.dylib" in ot, f"Missing libNoirMacGroupBridge.dylib in {bin_rel}!"
print("PATCHED-NOIR MACOS IDENTITY, DYLIB BRIDGE & ENTITLEMENTS OK")
