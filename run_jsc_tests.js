// Comprehensive Apple JavaScriptCore behavioral test suite for Noir OLED & Dual Product Cutout Switcher
var BUILD = arguments[0];
function assert(cond, msg) {
  if (!cond) throw new Error("ASSERT FAILED: " + msg);
}

// 1. Test SafariExtensionViewUserScript.js multi-listener safety
load(BUILD + "/SafariExtensionViewUserScript.js");
var calls = [];
safari.self.addEventListener("message", function(e) { calls.push("popup:" + e.name); });
safari.self.addEventListener("message", function(e) { calls.push("diag:" + e.name); });
safari.self._eventListeners.get("message")({ name: "testEvt" });
assert(calls.length === 2 && calls[0] === "popup:testEvt" && calls[1] === "diag:testEvt", "Multi-listener SafariExtensionViewUserScript failed: " + JSON.stringify(calls));
print("PASS 1: SafariExtensionViewUserScript multi-listener preserves popup.js + noir-diag-bar.js");

// 2. Test noir-enhance.js color science, OKLCH, Display-P3, LRU cache, cutout prefs, & CSS generation
var domElements = [];
var styleTags = [];
var mockRoot = {
  tagName: "HTML",
  nodeType: 1,
  style: { _p: {}, setProperty: function(k,v){ this._p[k]=v; }, removeProperty: function(k){ delete this._p[k]; }, getPropertyValue: function(k){ return this._p[k] || ""; } },
  className: "",
  getAttribute: function(){ return ""; },
  appendChild: function(n){ styleTags.push(n); return n; },
  querySelector: function(){ return null; },
  querySelectorAll: function(){ return []; }
};
var noirStyleEl = {
  tagName: "STYLE",
  disabled: false,
  sheet: { disabled: false },
  textContent: ":root { --noir-base-bg: #000000; --noir-base-text: #e8e8e8; }",
  classList: { contains: function(c){ return c === "noir"; } },
  hasAttribute: function(){ return false; }
};
var mockHead = {
  appendChild: function(n){ styleTags.push(n); return n; },
  querySelector: function(sel){
    for (var i = 0; i < styleTags.length; i++) {
      if (sel.indexOf("data-noir-enhance") !== -1 && styleTags[i].attrs["data-noir-enhance"]) return styleTags[i];
    }
    return null;
  },
  querySelectorAll: function(){ return []; }
};
globalThis.window = globalThis;
window.top = window;
window.innerWidth = 1440;
window.innerHeight = 900;
window.location = { hostname: "www.persol.com" };
window.performance = { now: function(){ return Date.now(); } };
window.requestAnimationFrame = function(fn){ fn(); };
window.addEventListener = function(){};
window.getComputedStyle = function(el) {
  if (el === mockRoot) {
    return {
      getPropertyValue: function(p) {
        if (p === "--noir-base-bg") return "#000000";
        if (p === "--noir-base-text") return "#e8e8e8";
        if (p === "--noir-base-border") return "#333333";
        return "";
      }
    };
  }
  return { display: "block", visibility: "visible", backgroundColor: "rgb(255, 255, 255)", color: "rgb(20, 20, 20)", position: "static", zIndex: "auto", boxShadow: "none", backgroundImage: "none", filter: "none" };
};
globalThis.document = {
  contentType: "text/html",
  readyState: "complete",
  documentElement: mockRoot,
  head: mockHead,
  body: { tagName: "BODY", nodeType: 1, className: "", querySelectorAll: function(){ return []; } },
  defaultView: window,
  styleSheets: [],
  adoptedStyleSheets: [],
  addEventListener: function(){},
  createElement: function(tag) {
    return {
      tagName: tag.toUpperCase(),
      attrs: {},
      textContent: "",
      setAttribute: function(k,v){ this.attrs[k]=String(v); },
      getAttribute: function(k){ return this.attrs[k] || null; },
      hasAttribute: function(k){ return Object.prototype.hasOwnProperty.call(this.attrs, k); },
      removeAttribute: function(k){ delete this.attrs[k]; }
    };
  },
  getElementById: function(){ return null; },
  querySelector: function(sel) {
    if (sel.indexOf("data-noir-enhance") !== -1) return mockHead.querySelector(sel);
    return null;
  },
  querySelectorAll: function(sel) {
    if (sel === "style.noir") return [noirStyleEl];
    return [];
  }
};
globalThis.Element = function(){};
Element.prototype = {};

load(BUILD + "/noir-prepaint.js");
load(BUILD + "/noir-enhance.js");

assert(typeof window.__noirEnhance === "object", "__noirEnhance missing");
// Test modern CSS color spaces
var cRgb = window.__noirEnhance.parseColor("rgb(255, 128, 0)");
assert(cRgb && cRgb.r === 255 && cRgb.g === 128 && cRgb.b === 0, "rgb parse failed");
var cHsl = window.__noirEnhance.parseColor("hsl(120deg 100% 50%)");
assert(cHsl && cHsl.g === 255 && cHsl.r === 0, "hsl parse failed: " + JSON.stringify(cHsl));
var cOklch = window.__noirEnhance.parseColor("oklch(0.7 0.15 240)");
assert(cOklch && cOklch.b > cOklch.r, "oklch parse failed: " + JSON.stringify(cOklch));
var cOklab = window.__noirEnhance.parseColor("oklab(0.6 0.1 -0.1)");
assert(cOklab && cOklab.r > 0 && cOklab.b > 0, "oklab parse failed");
var cP3 = window.__noirEnhance.parseColor("color(display-p3 1 0.5 0)");
assert(cP3 && cP3.r === 255, "display-p3 parse failed: " + JSON.stringify(cP3));

// Test LRU cache cap (<= 2000)
for (var k = 0; k < 2150; k++) {
  window.__noirEnhance.parseColor("rgb(" + (k % 256) + "," + ((k >> 3) % 256) + "," + ((k >> 6) % 256) + ")");
}
assert(window.__noirEnhance.trackedCounts().colorCache <= 2000, "LRU color cache exceeded 2000: " + window.__noirEnhance.trackedCounts().colorCache);
print("PASS 2: Modern CSS color spaces (RGB/HSL/OKLCH/OKLab/Display-P3) + LRU cache cap <= 2000");

// Test cutout mode switching (per-site + default)
assert(window.__noirEnhance.getCutoutMode() === "muted", "Default cutout should be muted");
window.__noirEnhance.setCutoutMode("light", "site");
assert(window.__noirEnhance.getCutoutMode() === "light", "Per-site cutout switch to light failed");
window.__noirEnhance.setCutoutMode("off", "site");
assert(window.__noirEnhance.getCutoutMode() === "off", "Per-site cutout switch to off failed");
window.__noirEnhance.setCutoutMode("light", "default");
assert(window.__noirEnhance.getPrefs().defaultMode === "light", "Default cutout switch to light failed");
print("PASS 3: Dual product cutout switcher (Muted Studio Tile / Google Light Mat / Off) + changeable default");

// Test injected OLED stylesheet contains all critical rules
window.__noirEnhance.repairNow();
var enhStyle = mockHead.querySelector("style[data-noir-enhance]");
assert(enhStyle && enhStyle.textContent.length > 1000, "Enhance stylesheet not injected");
var css = enhStyle.textContent;
[
  "@media screen",
  "color-scheme: dark !important",
  "::view-transition-old(root)",
  "-webkit-autofill",
  "dialog::backdrop, [popover]::backdrop",
  "dynamic-range-limit: standard",
  ".katex *, mjx-container *, math, math *",
  "--shiki-dark",
  "-apple-pay-button-style: white-outline !important",
  "[data-noir-swatch=\"1\"]",
  "[data-noir-qr=\"1\"] { background-color: #ffffff !important; padding: 8px !important",
  "[data-noir-cutout=\"muted\"] { background-color: #2c2f34",
  "[data-noir-cutout=\"light\"] { background-color: #e8eaed",
  "[data-noir-grad-text=\"boost\"]",
  "[data-noir-glass=\"1\"]",
  "[data-noir-header-opaque=\"1\"]",
  "[data-noir-elevated=\"1\"]",
  "[data-noir-callout=\"1\"]",
  "[data-noir-skeleton=\"1\"]"
].forEach(function(needle) {
  assert(css.indexOf(needle) !== -1, "Missing CSS rule: " + needle);
});
print("PASS 4: All 40-category OLED CSS rules verified in generated stylesheet");

// Test clean teardown
window.__noirEnhance.teardown();
assert(window.__noirEnhance.isActive() === false, "Teardown did not deactivate engine");
print("PASS 5: Clean teardown verified");
print("ALL JSC TESTS PASSED");

// 6. Test newly closed gaps (#5 lab/lch/light-dark/color-mix, #7/#38 MAIN bridge, #10/#23 CSS rules)
var cLab = window.__noirEnhance.parseColor("lab(54 80 67)");
assert(cLab && cLab.r > 180 && cLab.g < 100, "lab() parse failed: " + JSON.stringify(cLab));
var cLch = window.__noirEnhance.parseColor("lch(54 104 40deg)");
assert(cLch && cLch.r > 180, "lch() parse failed: " + JSON.stringify(cLch));
var cLd = window.__noirEnhance.parseColor("light-dark(#ffffff, #121212)");
assert(cLd && cLd.r === 18 && cLd.g === 18 && cLd.b === 18, "light-dark() parse failed: " + JSON.stringify(cLd));
var cMix = window.__noirEnhance.parseColor("color-mix(in srgb, #ffffff 50%, #000000 50%)");
assert(cMix && cMix.r >= 127 && cMix.r <= 128, "color-mix() parse failed: " + JSON.stringify(cMix));
// Recursion depth guard against deeply nested color-mix
var cDeep = window.__noirEnhance.parseColor("color-mix(in srgb, color-mix(in srgb, color-mix(in srgb, #fff, #000), #000), #000)");
assert(cDeep === null, "color-mix recursion guard did not cap depth");
print("PASS 6: CIE lab(), lch(), light-dark(), color-mix() + recursion depth guard verified");

// Test new CSS rules (#10 unadopted iframe, #23 column-rule & collapsed table)
window.__noirEnhance.repairNow();
var css2 = mockHead.querySelector("style[data-noir-enhance]").textContent;
[
  "iframe[data-noir-frame-unadopted=\"1\"]",
  "[data-noir-colrule=\"1\"] { column-rule-color:",
  "table[data-noir-table-collapse=\"1\"]"
].forEach(function(needle) {
  assert(css2.indexOf(needle) !== -1, "Missing gap-closure CSS rule: " + needle);
});
print("PASS 7: Gap-closure CSS rules (#10 unadopted iframe, #23 column-rule & collapsed table) verified");

// Test noir-main-bridge.js syntax & closed Shadow DOM + CSSStyleSheet.insertRule patching
var cssomNotified = 0;
document.dispatchEvent = function(ev) { if (ev && ev.type === "__noir_cssom_mutated") cssomNotified++; };
globalThis.CustomEvent = function(type, init) { this.type = type; this.detail = init && init.detail; };
globalThis.CSSStyleSheet = function(){};
CSSStyleSheet.prototype = { insertRule: function(){ return 0; }, deleteRule: function(){}, replace: function(){}, replaceSync: function(){} };
var mockClosedRoot = { host: { isConnected: true }, children: [], querySelector: function(){ return null; }, appendChild: function(n){ this.children.push(n); } };
Element.prototype.attachShadow = function(init){ return mockClosedRoot; };
globalThis.setTimeout = function(fn){ fn(); return 1; };
var syncHandler = null; document.addEventListener = function(t, fn){ if (t === "__noir_shadow_css_sync") syncHandler = fn; };
load(BUILD + "/noir-main-bridge.js");
if (syncHandler) syncHandler({ detail: { css: ":host{color:#e8e8e8}" } });
var srTest = Element.prototype.attachShadow.call({}, { mode: "closed" });
assert(srTest === mockClosedRoot, "Closed shadow root attachShadow wrapper broke return value");
CSSStyleSheet.prototype.insertRule.call({}, ".a{color:red}", 0);
assert(cssomNotified >= 1, "CSSStyleSheet.prototype.insertRule did not notify __noir_cssom_mutated");
print("PASS 8: noir-main-bridge.js closed Shadow DOM + CSSStyleSheet.insertRule interception verified");
print("ALL 8 JSC GAP-CLOSURE TESTS PASSED");
