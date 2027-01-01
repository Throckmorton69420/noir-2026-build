#!/usr/bin/env python3
import hashlib
import os
import subprocess
import zipfile

bdir = os.path.dirname(os.path.abspath(__file__))
app = "/Applications/Patched-Noir.app"
ipa = os.path.join(bdir, "Noir-2026.3.2-r62-Fixed-iOS.ipa")
mac_zip = os.path.join(bdir, "Noir-2026.3.2-r62-Fixed-macOS.zip")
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
    f"{bdir}/popup.js",
    f"{bdir}/background.js",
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
import re as _re_co
# r33: only whole-line comments are dropped. r31's r"//.*" also cut every line after any "//" inside a string (the SVG
# namespace "http://www.w3.org/2000/svg" is on several lines), so a crossOrigin set later on such a line passed unseen.
assert not _re_co.search(r"crossorigin", _re_co.sub(r"(?m)^\s*//.*$", "", enh_rel), _re_co.I), "Pixel sampler must never set crossOrigin (no CORS re-fetch)"
# r58: a gate probe that asks Noir (window.__noirEnhance) must run in Noir's world on the Mac. The WebKitGTK harness
# always evaluates probes there, so a probe called in the page world passed in the cloud and read "none" on the Mac (r57).
_sw = open(f"{bdir}/test_webkit.swift", encoding="utf-8").read().splitlines()
for _i, _ln in enumerate(_sw):
    _m = _re_co.search(r'"(fixtures/probe-[\w.-]+\.js)"', _ln)
    if not _m or "let probe" not in _ln: continue
    _pf = os.path.join(bdir, _m.group(1))
    if not os.path.exists(_pf) or "__noirEnhance" not in open(_pf, encoding="utf-8").read(): continue
    _next = next((l for l in _sw[_i + 1:_i + 8] if "call(" in l and "probe" in l), "")
    assert "world: noirWorld" in _next, f"{_m.group(1)} asks window.__noirEnhance but test_webkit.swift calls it outside Noir's world: {_next.strip()}"
print("PROBE WORLDS OK")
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
    _enh[m.group(1)] = _norm(f"background-color: {m.group(2)} !important; background-image: none !important; box-shadow: inset 0 0 0 1px {m.group(3)} !important; filter: var(--noir-img-filter, none) !important;")
assert len(_enh) >= 8, f"could not parse enhance img treatments: {sorted(_enh)}"
assert set(_pre) == set(_enh), f"Stage-0 prepaint img treatments {sorted(_pre)} != enhance {sorted(_enh)}"
for _k in _enh:
    assert _pre[_k] == _enh[_k], f"Stage-0 prepaint '{_k}' drifted from noir-enhance: {_pre[_k]} vs {_enh[_k]}"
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
# r33: attributes written through a named constant (setAttribute(DEEP_ATTR, ...)) count too; r31/r32 only matched string
# literals, so the native-dark "deep" engine's data-noir-deep / data-noir-ndfg were invisible to this ledger check.
_consts = dict(re.findall(r'var ([A-Z][A-Z0-9_]*) = "(data-noir-[a-z-]+)";', enh_rel))
_deep_m = re.search(r'function deepStop\(\) \{(.*?)\n  \}', enh_rel, re.S)
_deep_body = _deep_m.group(1) if _deep_m else ""
for _nm in set(re.findall(r'setAttribute\(([A-Z][A-Z0-9_]*),', enh_rel)):
    assert _nm in _consts, f"setAttribute({_nm}, ...) uses a name that is not a data-noir-* constant"
    _a = _consts[_nm]
    if _a in owned or _a == "data-noir-enhance": continue   # data-noir-enhance marks Noir's own <style> element
    # Not in the ledger: only allowed for the deep engine, whose own teardown (deepStop) must remove it.
    assert f"removeAttribute({_nm})" in _deep_body, f"noir-enhance writes {_a} via {_nm} outside DATA_ATTRS and deepStop() does not remove it"
    written.add(_a + "@deep")
for a in written:
    if a.endswith("@deep"): continue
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
    ("if (motion && (eff === \"plate\" || eff === \"outline\")) eff = \"none\"", "nothing boxed or outlined behind anything that moves"),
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
# r47: the floor pins -webkit-text-fill-color only for copy whose colour is held by an inline !important ("i"), and then
# every descendant without its own floor goes back to currentColor (no leak onto descendants).
assert "[data-noir-fg][data-noir-fg] { color: var(--noir-enh-fg) !important; -webkit-text-fill-color: currentColor !important; }" in enh_rel, "floor must not pin -webkit-text-fill-color (leaks onto descendants)"
assert enh_rel.count("-webkit-text-fill-color: var(--noir-enh-fg") == enh_rel.count('[data-noir-fg=\\"i\\"] :not([data-noir-fg]) { -webkit-text-fill-color: currentColor !important; }'), "a pinned text fill must reset its descendants"
assert "/*__NOIR_OLED_CORE_V3__*/" in shared_rel
assert "/*__NOIR_OLED_CORE_V3__*/" in standalone_rel
assert "const _isDark=" in shared_rel, "Patch 7 _modifyTextHSL WCAG floor missing from shared.js!"
assert "const _isDark=" in standalone_rel, "Patch 7 _modifyTextHSL WCAG floor missing from standalone.js!"
for label, core in (("shared.js", shared_rel), ("standalone.js", standalone_rel)):
    assert "body :where(:not(iframe):not([data-noir-timg]))" in core, f"Patch 6 zero-specificity :where() exclusion missing from {label}"
    assert "img:not([data-noir-timg]):not([data-noir-qr])" in core, f"Patch 4b imageFilter guard missing from {label}"
    assert "--noir-o-bg: " in core and "--noir-o-fg" in core and "--noir-o-bi: " in core and "--noir-o-bd: " in core, f"Patch 19 author-original properties missing from {label}"
    assert '"mix-blend-mode"==' in core and "(multiply|darken|color-burn)" in core, f"Patch 20 blend-mode polarity missing from {label}"
    assert 'typeof' in core and '.getPropertyValue==="function"&&typeof' in core and '.nodeType===1&&' in core, f"Patch 21 cross-realm inline scan missing from {label}"
# 3a. Core Noir patch contracts (both bundles) — Patches 4c, 8, 9, 10, 11, 12 + QR guard
for label, core in (("shared.js", shared_rel), ("standalone.js", standalone_rel)):
    assert "svg:not([data-noir-qr]):not([data-noir-timg]) text" in core, f"Patch 4c svg-text scoping missing from {label}"
    assert "svg text { fill: rgb(232, 230, 227); }" not in core, f"Unpatched global svg text fill still in {label}"
    # Patch 8: lifecycle bridge on all four transitions; prepaint release ONLY on disable/destroy (zero-gap handoff)
    for ev in ("enable", "disable", "reload", "destroy"):
        assert f'window.__noirCoreLifecycle?.onState?.("{ev}"' in core, f"Patch 8 onState({ev}) missing from {label}"
    m_en = re.search(r'this\.rootContainer\.enable\(\),window\.__noirCoreOwner=this,window\.__noirCoreState=\{active:!0.*?\}\}disable\(\)\{', core)
    assert m_en and "__noirPrepaintRelease" not in m_en.group(0), f"Patch 8: __noirPrepaintRelease must never run in WNHost.enable() ({label})"
    assert core.count("window.__noirPrepaintRelease?.()") == 2, f"Patch 8: prepaint release must be exactly disable+destroy ({label})"
    # Patch 8b (r35): a hand-off destroy holds the page dark; only the lifecycle owner publishes Core's state.
    assert '(this.destroy(!0),this.broadcastEvent("noir-destroyed")' in core, f"Patch 8b hand-off destroy flag missing from {label}"
    assert "_h&&window.__noirPrepaint?.holdForHandoff?(window.__noirCoreState={active:!1,theme:null,handoff:!0},window.__noirPrepaint.holdForHandoff())" in core, f"Patch 8b hand-off hold missing from {label}"
    assert core.startswith("function __noirOwns(h){") or "\nfunction __noirOwns(h){" in core or "function __noirOwns(h){var o=window.__noirCoreOwner;" in core, f"Patch 8b owner helper missing from {label}"
    assert core.count("__noirOwns(this)") == 3, f"Patch 8b: disable, reload and destroy must each check ownership ({label})"
    # Patch 25 (r35): an in-app navigation retires the old page config; a retired config's handler returns at once.
    assert "this.pageConfig&&(this.pageConfig.__noirDead=!0,this.pageConfig.updateHandler=null),this.pageConfig=new " in core, f"Patch 25 page-config retirement missing from {label}"
    assert re.search(r'\w\.shared\.registerUpdateHandler\(\(\)=>\{this\.__noirDead\|\|this\.handleConfigManagerUpdate\(\)\}\)', core), f"Patch 25 dead-config guard missing from {label}"
    assert "async updateState(){if(!this.pageConfig||!this.pageConfig.config)return;" in core, f"Patch 26 config-arrival guard missing from {label}"
    assert "shouldBeEnabled(){if(this.destroyed)return!1;if(!this.pageConfig||!this.pageConfig.config)return!!this.enabled;" in core, f"Patch 26 shouldBeEnabled guard missing from {label}"
    assert 'values="0.333 -0.667 -0.667 1.000 0.000 -0.667 0.333 -0.667 1.000 0.000 -0.667 -0.667 0.333 1.000 0.000 0.000 0.000 0.000 1.000 0.000"' in core and "0.000 1.000 -0.667 0.333" not in core, f"Patch 27 alpha-offset inverted-image matrix missing from {label}"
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
print("CORE PATCH CONTRACTS 4b/4c/6/7/8/8b/9/25/26/27/10/11/12/13/15/16/19/20 + QR GUARD OK")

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
    for exe in ("Payload/Noir.app/Noir", "Payload/Noir.app/PlugIns/Extension.appex/Extension"):
        mode = (z.getinfo(exe).external_attr >> 16) & 0o777
        assert mode & 0o111, f"{exe} has no execute bit in the .ipa (mode {oct(mode)})"
    ios_mf = json.loads(z.read("Payload/Noir.app/PlugIns/Extension.appex/manifest.json").decode("utf-8"))
    assert "scripting" in ios_mf.get("permissions", []), "iOS manifest.json missing scripting permission!"
    assert ios_mf.get("version") == "2026.3.2", f"iOS manifest version mismatch: {ios_mf.get('version')}"
    ios_cs_js = [js for entry in ios_mf.get("content_scripts", []) for js in entry.get("js", [])]
    assert ios_cs_js == ["dist/content/noir-prepaint.js", "dist/content/shared.js", "dist/content/main.js", "dist/content/frame.js", "dist/content/noir-enhance.js"], f"Bad iOS content_scripts order: {ios_cs_js}"
    assert "dist/content/noir-main-bridge.js" in ios_mf.get("web_accessible_resources", []), "iOS manifest missing noir-main-bridge.js in web_accessible_resources!"
    ios_pop = z.read("Payload/Noir.app/PlugIns/Extension.appex/dist/popup/js/popup.js").decode("utf-8")
    assert 'CURRENT_PLATFORM:"iOS"' in ios_pop, "iOS popup.js must have CURRENT_PLATFORM:\"iOS\" (not macOS)!"
    mac_pop = open(f"{bdir}/popup.js", encoding="utf-8").read()
    assert 'CURRENT_PLATFORM:"macOS"' in mac_pop, "macOS popup.js must retain CURRENT_PLATFORM:\"macOS\"!"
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
import shutil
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
    "Contents/PlugIns/Intents Handler.appex/Contents/MacOS/Intents Handler",
    "Contents/PlugIns/WidgetsExtension.appex/Contents/MacOS/WidgetsExtension",
]:
    ot = subprocess.check_output(["otool", "-L", os.path.join(app, bin_rel)], text=True)
    assert "libNoirMacGroupBridge.dylib" in ot, f"Missing libNoirMacGroupBridge.dylib in {bin_rel}!"
# r38: Mac Extension loads libNoirDiagStore.dylib (in the slot the bridge used), and the store loads the bridge.
import sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "tools"))
import macho_check
_mx = os.path.join(app, "Contents/PlugIns/Mac Extension.appex/Contents/MacOS/Mac Extension")
_probs = macho_check.check_mac_extension_links(app)
assert not _probs, "Mac Extension link chain: " + "; ".join(_probs)
_ots = subprocess.check_output(["otool", "-L", os.path.join(app, "Contents/Frameworks/libNoirDiagStore.dylib")], text=True)
assert "libNoirMacGroupBridge.dylib" in _ots, "libNoirDiagStore.dylib does not load libNoirMacGroupBridge.dylib (otool)"
# r37: the Safari App Extension's diagnostic store is built, signed, loaded by Mac Extension.appex only, and may write ~/Downloads.
_ds = os.path.join(app, "Contents/Frameworks/libNoirDiagStore.dylib")
assert os.path.exists(_ds), "libNoirDiagStore.dylib missing (xcrun clang failed in patch_noir_all.py): macOS Export JSON has no native store"
_dsa = subprocess.check_output(["lipo", "-archs", _ds], text=True).split()
assert "arm64" in _dsa and "x86_64" in _dsa, f"libNoirDiagStore.dylib architectures: {_dsa}"
_ot = subprocess.check_output(["otool", "-L", os.path.join(app, "Contents/PlugIns/Mac Extension.appex/Contents/MacOS/Mac Extension")], text=True)
assert "libNoirDiagStore.dylib" in _ot, "Mac Extension.appex does not load libNoirDiagStore.dylib"
_ent = subprocess.check_output(["codesign", "-d", "--entitlements", ":-", os.path.join(app, "Contents/PlugIns/Mac Extension.appex")], text=True, stderr=subprocess.DEVNULL)
assert "/Downloads/" in _ent, "Mac Extension.appex may not write ~/Downloads (Export JSON)"
_sym = subprocess.check_output(["nm", "-gU", _ds], text=True) + subprocess.check_output(["strings", _ds], text=True)
assert "noirDiagPushBatch" in _sym and "noir-diag-all-tabs-" in _sym, "libNoirDiagStore.dylib lacks its message names"
# r38: an actual load. Start the Mac Extension binary itself for a few seconds with dyld printing every image it loads:
# the store and the group bridge must both be loaded from the app's Frameworks folder, with no "Library not loaded".
# (Started outside Safari it has nothing to do and is stopped; it changes no files.)
_env = dict(os.environ, DYLD_PRINT_LIBRARIES="1")
try:
    _pr = subprocess.run([_mx], env=_env, capture_output=True, text=True, timeout=6)
    _dy = (_pr.stdout or "") + (_pr.stderr or "")
except subprocess.TimeoutExpired as _te:
    _dy = ((_te.stdout or b"") if isinstance(_te.stdout, bytes) else (_te.stdout or "").encode()).decode("utf-8", "replace") + \
          ((_te.stderr or b"") if isinstance(_te.stderr, bytes) else (_te.stderr or "").encode()).decode("utf-8", "replace")
assert "Library not loaded" not in _dy, "dyld could not load a library into Mac Extension:\n" + "\n".join(l for l in _dy.splitlines() if "not loaded" in l or "Reason" in l)[:800]
_fw = os.path.join(app, "Contents/Frameworks")
_loaded = [l for l in _dy.splitlines() if l.startswith("dyld[")]
if _loaded:
    assert any(l.rstrip().endswith("/libNoirDiagStore.dylib") and "Patched-Noir.app" in l for l in _loaded), "dyld did not load libNoirDiagStore.dylib into Mac Extension"
    assert any(l.rstrip().endswith("/libNoirMacGroupBridge.dylib") and "Patched-Noir.app" in l for l in _loaded), "dyld did not load libNoirMacGroupBridge.dylib into Mac Extension"
    _inst = [l for l in _dy.splitlines() if "NoirDiagStore: installed" in l]
    print("MAC EXTENSION LOAD TEST: dyld loaded libNoirDiagStore.dylib and libNoirMacGroupBridge.dylib" + ((" | " + _inst[-1].split("NoirDiagStore: ", 1)[1]) if _inst else ""))
else:
    print("MAC EXTENSION LOAD TEST: dyld printed nothing (environment ignored); link chain checked statically above")
# r37: drive the native store itself (the same NDHandle the extension runs) in a temporary folder: two tabs' batches
# with a repeated entry, the same count from either side, export writes the file, capture off ignores pushes, clear.
import ctypes, tempfile, json as _json, time as _time
_tmp = tempfile.mkdtemp(prefix="noir-diag-test-")
os.environ["NOIR_DIAG_DIR"] = os.path.join(_tmp, "store"); os.environ["NOIR_DIAG_DOWNLOADS"] = os.path.join(_tmp, "dl")
os.makedirs(os.environ["NOIR_DIAG_DOWNLOADS"], exist_ok=True)
_lib = ctypes.CDLL(_ds)
_lib.NoirDiagHandleJSON.restype = ctypes.c_void_p
_lib.NoirDiagHandleJSON.argtypes = [ctypes.c_char_p, ctypes.c_char_p]
_lib.NoirDiagFree.argtypes = [ctypes.c_void_p]
def _nd(name, info):
    p = _lib.NoirDiagHandleJSON(name.encode(), _json.dumps(info).encode())
    try: return _json.loads(ctypes.string_at(p).decode())
    finally: _lib.NoirDiagFree(p)
_now = int(_time.time() * 1000)
_e = lambda i: {"t": _now + i, "src": "enhance", "k": "test", "id": "p:%d" % i}
_nd("noirDiagPushBatch", {"host": "a.example", "url": "https://a.example/", "frame": "top", "entries": _json.dumps([_e(1), _e(2)])})
_nd("noirDiagPushBatch", {"host": "b.example", "url": "https://b.example/", "frame": "top", "entries": _json.dumps([_e(2), _e(3)])})
_st = _nd("noirDiagStats", {})
assert _st.get("count") == 3 and _st.get("hosts") == 2, f"native store stats {_st}"
_g = _nd("noirDiagGet", {"version": "test"})["payload"]
assert _g["count"] == 3 and _g["store"] == "mac-native" and {t["host"] for t in _g["tabs"]} == {"a.example", "b.example"}, f"native store payload {_g['count']}"
_x = _nd("noirDiagExport", {"version": "test"})
assert _x.get("ok") and os.path.basename(_x["path"]).startswith("noir-diag-all-tabs-") and _json.load(open(_x["path"]))["count"] == 3, f"native export {_x}"
_nd("noirDiagSetEnabled", {"enabled": False})
_nd("noirDiagPushBatch", {"host": "c.example", "entries": _json.dumps([_e(9)])})
assert _nd("noirDiagStats", {})["count"] == 3, "capture off still stored a push"
_nd("noirDiagSetEnabled", {"enabled": True})
_nd("noirDiagClear", {})
assert _nd("noirDiagStats", {})["count"] == 0, "clear left entries"
shutil.rmtree(_tmp, ignore_errors=True)
print("NATIVE DIAG STORE: one store for all tabs, dedup, export to Downloads, capture off, clear OK")
# r55: the screen crop the App Extension answers "noirScreenCapture" with, on a test picture standing in for the
# screenshot (left half red, right half blue, 100 x 50 at 2 device pixels per CSS pixel): each box comes back as its own
# colour at the size asked for.
assert "noirScreenCapture" in _sym and "noirScreenReply" in _sym, "libNoirDiagStore.dylib lacks the screen-pixel messages"
import zlib as _zl, struct as _stc, base64 as _b64
def _png(path, w, h, px):
    raw = b"".join(b"\x00" + b"".join(bytes(px(x, y)) for x in range(w)) for y in range(h))
    def ch(t, d): c = _stc.pack(">I", len(d)) + t + d; return c + _stc.pack(">I", _zl.crc32(t + d) & 0xffffffff)
    open(path, "wb").write(b"\x89PNG\r\n\x1a\n" + ch(b"IHDR", _stc.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + ch(b"IDAT", _zl.compress(raw)) + ch(b"IEND", b""))
_tp = os.path.join(tempfile.mkdtemp(prefix="noir-screen-test-"), "shot.png")
_png(_tp, 200, 100, lambda x, y: (255, 0, 0) if x < 100 else (0, 0, 255))
_lib.NoirScreenBlocksJSON.restype = ctypes.c_void_p
_lib.NoirScreenBlocksJSON.argtypes = [ctypes.c_char_p, ctypes.c_char_p]
_sp = _lib.NoirScreenBlocksJSON(_tp.encode(), _json.dumps({"rects": [[5, 5, 30, 30, 4, 4], [60, 10, 30, 30, 4, 4], [-50, -50, 10, 10, 2, 2]], "vw": 100, "vh": 50}).encode())
try: _sr = _json.loads(ctypes.string_at(_sp).decode())
finally: _lib.NoirDiagFree(_sp)
assert _sr.get("ok") and len(_sr.get("blocks", [])) == 3, f"native screen crop {str(_sr)[:200]}"
_b0, _b1 = _b64.b64decode(_sr["blocks"][0]), _b64.b64decode(_sr["blocks"][1])
assert len(_b0) == 64 and len(_b1) == 64, "native screen crop: block size"
assert all(_b0[i] >= 240 and _b0[i + 1] <= 15 and _b0[i + 2] <= 15 for i in range(0, 64, 4)), f"native screen crop: left box not red {list(_b0[:8])}"
assert all(_b1[i] <= 15 and _b1[i + 2] >= 240 for i in range(0, 64, 4)), f"native screen crop: right box not blue {list(_b1[:8])}"
assert _sr["blocks"][2] is None, "native screen crop: a box off the picture must be null"
# r56: the crop is point-sampled (each pixel of the block is one pixel of the screenshot), never averaged: 1-pixel black
# and white stripes must come back black and white, not grey (an average turns thin lettering into a grey smear).
_tq = os.path.join(os.path.dirname(_tp), "stripes.png")
_png(_tq, 200, 100, lambda x, y: (0, 0, 0) if x % 2 == 0 else (255, 255, 255))
_sq = _lib.NoirScreenBlocksJSON(_tq.encode(), _json.dumps({"rects": [[10, 10, 40, 20, 13, 7]], "vw": 100, "vh": 50}).encode())
try: _sr2 = _json.loads(ctypes.string_at(_sq).decode())
finally: _lib.NoirDiagFree(_sq)
_bs = _b64.b64decode(_sr2["blocks"][0]) if _sr2.get("ok") and _sr2.get("blocks") and _sr2["blocks"][0] else b""
assert len(_bs) == 13 * 7 * 4, f"native screen crop (stripes): block size {len(_bs)}"
_mid = [v for i in range(0, len(_bs), 4) for v in _bs[i:i + 3] if 24 < v < 231]
assert not _mid, f"native screen crop averages pixels (greys {_mid[:6]}): it must point-sample"
print("NATIVE SCREEN PIXELS: visible-area crop to small sRGB blocks, point-sampled, OK")
print("PATCHED-NOIR MACOS IDENTITY, DYLIB BRIDGE, DIAG STORE & ENTITLEMENTS OK")
