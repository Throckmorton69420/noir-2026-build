#!/usr/bin/env python3
import hashlib
import os
import subprocess
import zipfile

bdir = os.path.dirname(os.path.abspath(__file__))
app = "/Applications/Patched-Noir.app"
ipa = os.path.join(bdir, "Noir-2026.2.4-Fixed-iOS.ipa")
mac_zip = os.path.join(bdir, "Noir-2026.2.4-Fixed-macOS.zip")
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

# 2. Tier 1 (v3 unit/state-machine) + Tier 2 (100-fixture torture suite) + PDP/host checks
subprocess.run([jsc, f"{bdir}/run_jsc_v2_tests.js", "--", bdir], check=True)
subprocess.run([jsc, f"{bdir}/run_jsc_v3_regressions.js", "--", bdir], check=True)
subprocess.run([jsc, f"{bdir}/grade_torture_suite.js", "--", bdir], check=True)

pdp_check = (
    'load(arguments[0] + "/run_jsc_v2_tests.js");'
    'window.location = { hostname: "www.example.com", pathname: "/en-us/products/0po3263v-309", search: "?variant=54032978772308" };'
    'window.innerWidth = 390; window.innerHeight = 844;'
    'var mImg = { className: "pdp-main", alt: "Eyeglasses frame", parentElement: { tagName: "DIV" }, closest: function(s){ return s.indexOf("pdp")!==-1 || s.indexOf("main")!==-1 ? { textContent: "Frame" } : null; } };'
    'if (!window.__noirEnhance.isProductCutoutHeuristic(mImg, window, 390, 390, "/is/image/catalog/frame.png")) throw new Error("Mobile PDP 390x390 failed");'
    'window.innerWidth = 1280; window.innerHeight = 900;'
    'var dImg = { className: "gallery-img", alt: "Eyeglasses", parentElement: { tagName: "FIGURE" }, closest: function(s){ return s.indexOf("gallery")!==-1 || s.indexOf("figure")!==-1 ? { textContent: "" } : null; } };'
    'if (!window.__noirEnhance.isProductCutoutHeuristic(dImg, window, 900, 750, "/is/image/catalog/frame?impolicy=medium")) throw new Error("Desktop PDP 900x750 failed");'
    # SKU-style PDP URL (/usa/0PO3375V--9014) + 54x38 variant thumbnail INSIDE <form> + 16x16 icon rejection
    'window.location = { hostname: "www.example.com", pathname: "/usa/0PO3375V--9014", search: "" };'
    'var vImg = { className: "variant-swatch-img", alt: "Terra Di Siena", parentElement: { tagName: "FORM" }, closest: function(s){ if (s.indexOf("dialog")!==-1) return null; return s.indexOf("product")!==-1 || s.indexOf("main")!==-1 ? { textContent: "$270.50" } : null; } };'
    'if (!window.__noirEnhance.isProductCutoutHeuristic(vImg, window, 54, 38, "/is/image/catalog/0PO3375V__9014.png")) throw new Error("PDP 54x38 variant thumbnail inside <form> failed");'
    'if (window.__noirEnhance.isProductCutoutHeuristic(vImg, window, 16, 16, "/is/image/catalog/icon.png")) throw new Error("Tiny 16x16 icon falsely matched");'
    # Deep 6-level Swiper/carousel PDP gallery light-mat overlay contrast test:
    'var mkBox = function(tag, parent, rect){ return { nodeType: 1, tagName: tag, isConnected: true, parentElement: parent, getBoundingClientRect: function(){ return rect; }, querySelectorAll: function(){ return []; } }; };'
    'var mainEl = mkBox("MAIN", null, { left: 0, top: 0, width: 1400, height: 900, right: 1400, bottom: 900 });'
    'var gRect = { left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 };'
    'var gallery = mkBox("DIV", mainEl, gRect);'
    'var swiper = mkBox("DIV", gallery, gRect);'
    'var sWrap = mkBox("DIV", swiper, gRect);'
    'var sSlide = mkBox("DIV", sWrap, gRect);'
    'var sMedia = mkBox("DIV", sSlide, gRect);'
    'var picEl = mkBox("PICTURE", sMedia, gRect);'
    'var matImg = { nodeType: 1, tagName: "IMG", isConnected: true, parentElement: picEl, attrs: { "data-noir-timg": "studio-gray" }, getAttribute: function(k){ return this.attrs[k]||null; }, setAttribute: function(k,v){ this.attrs[k]=v; }, removeAttribute: function(k){ delete this.attrs[k]; }, hasAttribute: function(k){ return k in this.attrs; }, getBoundingClientRect: function(){ return gRect; } };'
    'var mkOv = function(tag, txt, bg, rect, parent){ return { nodeType: 1, tagName: tag, isConnected: true, parentElement: parent, childElementCount: 0, firstChild: txt ? { nodeType: 3, nodeValue: txt, nextSibling: null } : null, attrs: {}, _bg: bg, getAttribute: function(k){ return this.attrs[k]||null; }, setAttribute: function(k,v){ this.attrs[k]=v; }, removeAttribute: function(k){ delete this.attrs[k]; }, hasAttribute: function(k){ return k in this.attrs; }, getBoundingClientRect: function(){ return rect; }, querySelectorAll: function(){ return []; } }; };'
    'var counter = mkOv("SPAN", "1 / 6", "rgba(0, 0, 0, 0)", { left: 700, top: 540, width: 60, height: 32, right: 760, bottom: 572 }, gallery);'
    'var arrowSvg = mkOv("SVG", "", "rgba(0, 0, 0, 0)", { left: 20, top: 20, width: 24, height: 24, right: 44, bottom: 44 }, gallery);'
    'var darkBtn = mkOv("BUTTON", "3D VIEW", "rgb(0, 0, 0)", { left: 520, top: 20, width: 110, height: 36, right: 630, bottom: 56 }, gallery);'
    'var darkBtnTxt = mkOv("SPAN", "3D VIEW", "rgba(0, 0, 0, 0)", { left: 530, top: 24, width: 80, height: 24, right: 610, bottom: 48 }, darkBtn);'
    'gallery.querySelectorAll = function(sel){ if (sel.indexOf("button")!==-1) return [arrowSvg, darkBtn]; return [counter, darkBtnTxt]; };'
    'var mockRoot = { querySelectorAll: function(sel){ if (sel.indexOf("data-noir-timg")!==-1) return matImg.attrs["data-noir-timg"]==="studio-gray" ? [matImg] : []; if (sel.indexOf("data-noir-on-light-mat")!==-1) return [counter, arrowSvg, darkBtn, darkBtnTxt].filter(function(x){ return x.hasAttribute("data-noir-on-light-mat"); }); return []; } };'
    'var mockWin = { getComputedStyle: function(el){ return { display: "block", visibility: "visible", backgroundColor: el._bg || "rgba(0, 0, 0, 0)", position: "absolute", borderTopWidth: "0px", borderTopStyle: "none" }; } };'
    'window.__noirEnhance.syncLightMatOverlays(mockRoot, mockWin);'
    'if (counter.getAttribute("data-noir-on-light-mat") !== "1") throw new Error("Deep 6-level gallery counter 1/6 missing data-noir-on-light-mat");'
    'if (arrowSvg.getAttribute("data-noir-on-light-mat") !== "1") throw new Error("Deep 6-level gallery arrow SVG missing data-noir-on-light-mat");'
    'if (darkBtn.hasAttribute("data-noir-on-light-mat") || darkBtnTxt.hasAttribute("data-noir-on-light-mat")) throw new Error("Opaque dark 3D VIEW button falsely tagged as light-mat overlay!");'
    'matImg.setAttribute("data-noir-timg", "neutral-pad");'
    'window.__noirEnhance.syncLightMatOverlays(mockRoot, mockWin);'
    'if (counter.hasAttribute("data-noir-on-light-mat") || arrowSvg.hasAttribute("data-noir-on-light-mat")) throw new Error("data-noir-on-light-mat failed to clear on neutral-pad switch!");'
    # Regression 1: Noir-darkened #000 tile wrapper BEHIND light mat must NOT block "6 colors" overlay!
    'var tileWrap = mkBox("DIV", mainEl, gRect); tileWrap._bg = "rgb(0, 0, 0)";'
    'var matImg2 = { nodeType: 1, tagName: "IMG", isConnected: true, parentElement: tileWrap, attrs: { "data-noir-timg": "studio-gray" }, getAttribute: function(k){ return this.attrs[k]||null; }, setAttribute: function(k,v){ this.attrs[k]=v; }, removeAttribute: function(k){ delete this.attrs[k]; }, hasAttribute: function(k){ return k in this.attrs; }, getBoundingClientRect: function(){ return gRect; } };'
    'tileWrap.contains = function(n){ return n === matImg2 || n === colorBadge; };'
    'var colorBadge = mkOv("SPAN", "6 colors", "rgba(0, 0, 0, 0)", { left: 320, top: 540, width: 80, height: 24, right: 400, bottom: 564 }, tileWrap);'
    'tileWrap.querySelectorAll = function(sel){ return sel.indexOf("span")!==-1 ? [colorBadge] : []; };'
    'var mockRoot2 = { querySelectorAll: function(sel){ if (sel.indexOf("data-noir-timg")!==-1) return [matImg2]; if (sel.indexOf("data-noir-on-light-mat")!==-1) return [colorBadge].filter(function(x){ return x.hasAttribute("data-noir-on-light-mat"); }); return []; } };'
    'window.__noirEnhance.syncLightMatOverlays(mockRoot2, mockWin);'
    'if (colorBadge.getAttribute("data-noir-on-light-mat") !== "1") throw new Error("Dark #000 tile wrapper behind light mat falsely blocked 6 colors overlay!");'
    # Regression 2: Compact 48x32 variant swatch passes classifyPixelsByClusters as product-cutout (never stripped to opaque!)
    'var swPx = new Uint8ClampedArray(64 * 32 * 4);'
    'for (var sy=6; sy<26; sy++) { for (var sx=6; sx<58; sx++) { var si=(sy*64+sx)*4; swPx[si]=35; swPx[si+1]=30; swPx[si+2]=28; swPx[si+3]=255; } }'
    'if (window.__noirEnhance.classifyPixelsByClusters(swPx, 64, 32, false, 48, 32, true) !== "product-cutout") throw new Error("Compact 48x32 variant swatch failed product-cutout classification!");'
    'if (window.__noirEnhance.normalizeHost("WWW.Example.com") !== "example.com") throw new Error("normalizeHost failed");'
    'print("PASS PDP, LCA OVERLAY & COMPACT SWATCH: All Phase 1 regressions verified");'
)
subprocess.run([jsc, "-e", pdp_check, "--", bdir], check=True)

# 3. Static Precision OLED Engine & Deletion Ledger contract checks
enh_rel = open(f"{bdir}/noir-enhance.release.js", encoding="utf-8").read()
bar = open(f"{bdir}/noir-diag-bar.js", encoding="utf-8").read()
shared_rel = open(f"{bdir}/shared.js", encoding="utf-8").read()
standalone_rel = open(f"{bdir}/standalone.js", encoding="utf-8").read()

assert "__noirDumpForensics" not in enh_rel, "Dev telemetry leaked into release noir-enhance.js!"
assert "__noirDumpForensics" not in standalone_rel, "Dev telemetry leaked into release standalone.js!"
assert "location.hostname.includes" not in enh_rel, "Forbidden hostname hack found!"
assert "fetchCorsImage" not in enh_rel, "Forbidden CORS image re-fetch found!"
assert 'data-noir-selected=\\"1\\"' not in enh_rel, "Deleted global white outline still present!"
assert 'data-noir-selected=\\"pill-chip\\"' in enh_rel
assert 'data-noir-selected=\\"nav-row\\"' in enh_rel
assert 'data-noir-selected=\\"tab-indicator\\"' in enh_rel
assert 'data-noir-timg-slot=\\"studio-gray\\"' in enh_rel
assert 'data-noir-on-light-mat=\\"1\\"' in enh_rel
assert 'data-noir-dark-btn=\\"1\\"' in enh_rel
assert 'data-noir-text-opacity=\\"1\\"' in enh_rel
prep_rel = open(f"{bdir}/noir-prepaint.built.js", encoding="utf-8").read()
assert 'data-noir-dark-btn' in prep_rel, "noir-prepaint.js drifted from noir-enhance.js dark-btn protection!"
assert 'isLightTheme' in prep_rel, "noir-prepaint.js missing Sepia light-theme guard!"
assert "CHUNK_BUDGET_MS = 2.8" in enh_rel
assert "sharedSampleCanvas" in enh_rel
assert "SAFE_CSS_PROP_RE" in enh_rel, "CSS var name sanitization missing from noir-enhance.js!"
assert "cancelScheduledPassRafs" in enh_rel, "rAF pass serialization/cancellation missing from noir-enhance.js!"
assert "removeCspFallbackCss" in enh_rel, "CSP removeCSS teardown missing from noir-enhance.js!"
assert "isNoirLifecycleStyle" in enh_rel, "System 1 noir-dynamic/noir-images lifecycle filter missing from noir-enhance.js!"
assert "inspectPreviewContainer" in enh_rel, "Hover/action preview pipeline missing from noir-enhance.js!"
assert "isAuthOrFormOnlyModal" in enh_rel, "Semantic auth-modal guard missing from noir-enhance.js!"
assert "data-noir-fg" in enh_rel, "Style-free achromatic text boost attribute missing from noir-enhance.js!"
assert "/*__NOIR_OLED_CORE_V3__*/" in shared_rel
assert "/*__NOIR_OLED_CORE_V3__*/" in standalone_rel
assert "const _isDark=" in shared_rel, "Patch 7 _modifyTextHSL WCAG floor missing from shared.js!"
assert "const _isDark=" in standalone_rel, "Patch 7 _modifyTextHSL WCAG floor missing from standalone.js!"
assert ":where(:not(iframe):not([data-noir-timg-slot]):not([data-noir-timg]):not([data-noir-on-light-mat]):not([data-noir-on-light-mat] *))" in shared_rel, "Patch 6 zero-specificity :where() exclusion missing from shared.js!"
assert ":where(:not(iframe):not([data-noir-timg-slot]):not([data-noir-timg]):not([data-noir-on-light-mat]):not([data-noir-on-light-mat] *))" in standalone_rel, "Patch 6 zero-specificity :where() exclusion missing from standalone.js!"
assert "img:not([data-noir-timg]):not([data-noir-timg-kind]):not([data-noir-qr])" in shared_rel, "Patch 4b imageFilter guard missing from shared.js!"
assert "img:not([data-noir-timg]):not([data-noir-timg-kind]):not([data-noir-qr])" in standalone_rel, "Patch 4b imageFilter guard missing from standalone.js!"
bridge_src = open(f"{bdir}/noir-main-bridge.js", encoding="utf-8").read()
assert "nonce: BRIDGE_NONCE" not in bridge_src, "BRIDGE_NONCE plaintext leak still present in noir-main-bridge.js!"
assert "FRAMEBUFFER_BINDING" in bridge_src, "WebGL FBO guard missing from noir-main-bridge.js!"
assert "isNoirOwnedSheet" in bridge_src, "System 1 stylesheet exclusion missing from noir-main-bridge.js!"
assert 'VALID_MODES = ["smart", "studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original"]' in enh_rel
assert 'VALID_MODES = ["smart", "studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original"]' in bar
# 3a. Core Noir patch contracts (both bundles) — Patches 4c, 8, 9, 10, 11, 12 + QR guard
import re
for label, core in (("shared.js", shared_rel), ("standalone.js", standalone_rel)):
    assert "svg:not([data-noir-qr]):not([data-noir-on-light-mat]):not([data-noir-on-light-mat] *) text:not([data-noir-on-light-mat])" in core, f"Patch 4c svg-text scoping missing from {label}"
    assert "svg text { fill: rgb(232, 230, 227); }" not in core, f"Unpatched global svg text fill still in {label}"
    # Patch 8: lifecycle bridge on all four transitions; prepaint release ONLY on disable/destroy (zero-gap handoff)
    for ev in ("enable", "disable", "reload", "destroy"):
        assert f'window.__noirCoreLifecycle?.onState?.("{ev}"' in core, f"Patch 8 onState({ev}) missing from {label}"
    m_en = re.search(r'this\.rootContainer\.enable\(\),window\.__noirCoreState=\{active:!0.*?\}\}disable\(\)\{', core)
    assert m_en and "__noirPrepaintRelease" not in m_en.group(0), f"Patch 8: __noirPrepaintRelease must never run in WNHost.enable() ({label})"
    assert core.count("window.__noirPrepaintRelease?.()") == 2, f"Patch 8: prepaint release must be exactly disable+destroy ({label})"
    assert 'static DefaultIgnoredSelectors=["[data-noir-timg]","[data-noir-timg-slot]","[data-noir-on-light-mat]","[data-noir-on-light-mat] *","[data-noir-qr]","[data-noir-qr] *","[data-noir-swatch]",' in core, f"Patch 9 ignored selectors missing from {label}"
    assert "window.__noirCoreLifecycle?.onSubContainer?.(" in core, f"Patch 10 sub-container hand-off missing from {label}"
    assert re.search(r'_makeCanvasIfNeeded\(\)\{if\(this\.canvasElement\)return;const \w+=256,\w+=256,', core), f"Patch 11 256x256 canvas cap missing from {label}"
    assert "_sc=Math.min(1,256/Math.max(_rw,_rh,1))" in core, f"Patch 11 aspect-preserving scale missing from {label}"
    assert re.search(r'performance\.now\(\)-\w+>=3\)', core) and "performance.now()-a>=1e3/60" not in core, f"Patch 11 3ms rAF budget missing from {label}"
    assert 'DOMContentLoaded",()=>{try{this.mutationObserver&&this._styleAllInlineStyledElements(e)}' in core, f"Patch 12 late inline scan missing from {label}"
    assert core.count("__noirIsProtectedSvg") >= 3, f"Patches 2/3 QR/protected-SVG guard not wired in {label}"
    assert "this.enabled&&window.__noirCoreLifecycle?.onStylesUpdated?.()};" in core, f"Patch 13 onStyleDidComplete -> onStylesUpdated missing from {label}"
    assert "if(__noirOutOfBodyAnchor(this)){" in core and "function __noirOutOfBodyAnchor(" in core, f"Patch 16 out-of-body managed styles missing from {label}"
    assert 'updatedValue:"var(--noir-bg-gradient-background, transparent)"' in core and 'originalValue:"var(--gradient-background)",updatedValue:"transparent"' not in core, f"Patch 15 .gradient darkened variable missing from {label}"
# noir-enhance / bridge root-cause fixes (2026-11-27 real-WebKit audit) + dev-hook strip
for needle, why in (
    ("pendingWriteFlushes", "cancelled Phase-B writes must be tracked & re-queued"),
    ("invalidatePlannedWrites", "superseded writes must invalidate audit sigs"),
    ("var IS_SUBFRAME", "subframe rAF/timeout scheduler (offscreen iframe pop-in)"),
    ("function plannedSurfaceRgb", "theme-accurate planned surface tokens"),
    ("var isMaskedInk", "mask-image ink guard"),
    ("releaseCoreInlineOverrides", "QR subtree Core-override release"),
):
    assert needle in enh_rel, f"noir-enhance release missing: {why}"
# Legibility floor (all themes) + CSS background-image cutouts (2026-11-27 legibility round)
for needle, why in (
    ("function planTextContrast", "shared WCAG text floor"),
    ("function adaptiveContrastColor", "bidirectional, alpha-aware contrast search"),
    ("function getEffectiveBackgroundCandidates", "gradient-aware painted-background candidates"),
    ("function coveringPositionedSibling", "positioned overlay-sibling background detection"),
    ("var textFloorOnly", "light-theme text-only floor"),
    ("prefers-contrast: more", "OS Increase Contrast -> WCAG AAA floor"),
    ("function planBackgroundCutout", "CSS background-image transparent-image modes"),
    ("onStylesUpdated: function", "re-audit after Core's asynchronous stylesheet rewrites (Patch 13)"),
    ('stylesRescanPendingHidden', "no re-audits while the page is hidden (battery)"),
    ("function markTextDirty", "elements that gain text (childList text / characterData) are re-audited"),
    ("function mergeIntoInflightFull", "in-flight full passes absorb new work instead of restarting (no starvation)"),
    ("OVERLAY_ON_LIGHT_SURFACE", "light-mat inking limited to text actually on the mat"),
    ("if (c && c.a >= 0.99) { base = c; break; }", "translucent layers composited over the real underlying surface"),
    ("function writeChangesDescendantContrast", "text under background-changing writes is re-checked"),
    ("function getCanvasBackground", "painted-canvas fallback (light theme on natively dark pages)"),
    ("if (compOp < 0.05) { compOp = 1;", "invisible / reveal-animated text judged as revealed"),
    ("function coreOriginalFromInverted", "unwrap Core's inverted background to classify the original"),
    ('[data-noir-timg-bg-restore=\\"1\\"] { background-image: var(--noir-enh-bg-orig) !important; }', "pinned original background beneath mats"),
    ('text[data-noir-text=\\"boost\\"], tspan[data-noir-text=\\"boost\\"] { fill:', "SVG text fill boost"),
    ('return "@layer noir-floor {', "legibility floor duplicated into the first-declared cascade layer"),
    ("function syncCanvasDim", "bright WebGL art dimmed under light text"),
    ("LIGHT_MAT_TEXT_SEL", "light-mat inking covers headings/labels/table text"),
):
    assert needle in enh_rel, f"noir-enhance release missing: {why}"
assert "-webkit-text-fill-color: var(--noir-enh-fg" not in enh_rel, "boost must not pin -webkit-text-fill-color (leaks onto descendants)"
assert "crossOrigin" not in enh_rel, "Background cutout sampler must never set crossOrigin (no CORS re-fetch)"
assert 'data-noir-timg-bg=\\"studio-gray\\"' in prep_rel, "Stage-0 prepaint missing background-image cutout mats"
assert '"@layer noir-floor;"' in prep_rel and "insertBefore(layerOrder, document.documentElement.firstChild)" in prep_rel, \
    "prepaint must declare @layer noir-floor FIRST (layer order = first appearance) so the floor outranks author layers"
assert "function sampleGl" in bridge_src and "PIXEL_PACK_BUFFER_BINDING" in bridge_src, "Bridge WebGL pixel sampler (pack-buffer safe) missing"
for leak in ("__noirDevHooks", "devPassLog", "data-noir-dev-watch"):
    assert leak not in enh_rel and leak not in standalone_rel, f"Dev-only hook leaked into release: {leak}"
assert "queueMicrotask(applyLater)" in bridge_src, "Bridge must defer closed-root sheet past root.innerHTML templates"
assert 'if (currentShadowCss && !sr.querySelector("style[data-noir-enhance]"))' in bridge_src, "Bridge must re-ensure closed-root sheet after re-renders"
print("STATIC CONTRACT, DELETION LEDGER & TELEMETRY STRIP OK")
print("CORE PATCH CONTRACTS 4c/8/9/10/11/12/13 + QR GUARD OK")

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
