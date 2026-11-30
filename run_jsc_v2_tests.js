var BUILD = arguments[0];
function assert(cond, msg) {
  if (!cond) throw new Error("ASSERT FAILED: " + msg);
}

// 1. Multi-listener SafariExtensionViewUserScript
load(BUILD + "/SafariExtensionViewUserScript.js");
var calls = [];
safari.self.addEventListener("message", function(e) { calls.push("popup:" + e.name); });
safari.self.addEventListener("message", function(e) { calls.push("diag:" + e.name); });
safari.self._eventListeners.get("message")({ name: "ping" });
assert(calls.length === 2, "SafariExtensionViewUserScript multi-listener failed");
print("PASS 1: SafariExtensionViewUserScript multi-listener verified");

// Setup deterministic DOM mock with Read/Write phase ordering tracker
var styleTags = [];
var rafQueue = [];
var phaseLog = [];
var mockRoot = {
  tagName: "HTML", nodeType: 1, className: "",
  style: { _p: {}, setProperty: function(k,v){ this._p[k]=v; }, removeProperty: function(k){ delete this._p[k]; }, getPropertyValue: function(k){ return this._p[k] || ""; } },
  getAttribute: function(){ return ""; },
  appendChild: function(n){ styleTags.push(n); return n; },
  querySelector: function(){ return null; },
  querySelectorAll: function(){ return []; }
};
var noirStyleEl = {
  tagName: "STYLE", disabled: false, sheet: { disabled: false },
  textContent: ":root { --noir-base-bg: #000000; --noir-base-text: #e8e8e8; }",
  classList: { contains: function(c){ return c === "noir"; } },
  hasAttribute: function(){ return false; }
};
function makeMockEl(tag, cls, text, bg, w, h, prevSib) {
  return {
    tagName: tag, nodeType: 1, className: cls, textContent: text, isConnected: true, attrs: {},
    _bg: bg, _w: w, _h: h, previousElementSibling: prevSib || null,
    firstChild: text ? { nodeType: 3, nodeValue: text } : null,
    parentElement: mockRoot,
    children: [],
    style: { _p: {}, setProperty: function(k,v){ this._p[k]=v; }, removeProperty: function(k){ delete this._p[k]; }, getPropertyValue: function(k){ return this._p[k] || ""; } },
    getAttribute: function(k){ return this.attrs[k] || null; },
    setAttribute: function(k,v){ phaseLog.push("WRITE"); this.attrs[k]=String(v); },
    removeAttribute: function(k){ delete this.attrs[k]; },
    hasAttribute: function(k){ return Object.prototype.hasOwnProperty.call(this.attrs, k); },
    getBoundingClientRect: function(){ phaseLog.push("READ"); return { width: this._w, height: this._h, top: 20 }; },
    matches: function(){ return false; },
    closest: function(){ return null; },
    querySelectorAll: function(){ return []; }
  };
}
var mockBtn = makeMockEl("BUTTON", "btn active:bg-black peer-checked:bg-black data-[selected=true]:bg-black", "RESET ALL", "rgba(0, 0, 0, 0)", 100, 36);
var mockCtaBtn = makeMockEl("BUTTON", "cta-btn", "(84) RESULTS", "rgb(5, 5, 5)", 260, 44);
var peerInput = { tagName: "INPUT", type: "checkbox", checked: false };
var mockPeerPill = makeMockEl("LABEL", "rounded-full peer-checked:bg-black active:opacity-80", "Polarized", "rgba(0, 0, 0, 0)", 120, 36, peerInput);
var radioRel = { tagName: "INPUT", type: "radio", name: "sort", checked: true, nodeType: 1 };
var radioHi = { tagName: "INPUT", type: "radio", name: "sort", checked: false, nodeType: 1 };
var mockSortRel = makeMockEl("LABEL", "rounded-full active:bg-black", "Relevance", "rgba(0, 0, 0, 0)", 110, 36, radioRel);
var mockSortHi = makeMockEl("LABEL", "rounded-full active:bg-black", "Price High-Low", "rgba(0, 0, 0, 0)", 130, 36, radioHi);
radioRel.nextElementSibling = mockSortRel;
radioHi.nextElementSibling = mockSortHi;
var mockDrawer = makeMockEl("DIV", "drawer", "", "rgb(255, 255, 255)", 1440, 900);
mockDrawer.attrs["role"] = "dialog";
var mockPartialDrawer = makeMockEl("DIV", "side-drawer", "", "rgb(255, 255, 255)", 380, 860);
mockPartialDrawer.attrs["role"] = "dialog";
var mockSearchPill = makeMockEl("DIV", "search-pill RNNXgb", "", "rgb(48, 49, 52)", 520, 48);
mockSearchPill.attrs["role"] = "search";
mockSearchPill._rad = "24px";
var mockSearchInput = makeMockEl("TEXTAREA", "gLFyf", "new claude model release", "rgb(13, 13, 13)", 400, 34);
mockSearchInput.attrs["role"] = "combobox";
mockSearchInput.parentElement = mockSearchPill;
mockSearchInput._rad = "0px";
var mockFadeOverlay = makeMockEl("DIV", "fade-mask", "", "rgba(0, 0, 0, 0)", 300, 40);
mockFadeOverlay._bgImg = "linear-gradient(to right, rgba(255, 255, 255, 0), rgb(255, 255, 255))";
var mockTabActive = makeMockEl("BUTTON", "tab-btn", "Overview", "rgba(0, 0, 0, 0)", 100, 36);
mockTabActive.attrs["role"] = "tab";
mockTabActive.attrs["aria-selected"] = "true";
mockTabActive._rad = "0px";
var docListeners = {};
var mockTheme = { bg: "#000000", text: "#e8e8e8", border: "#262626" };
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
window.__noirTestSyncPostPaint = true;   // post-paint passes run inside the mocked rAF drain
window.top = window;
window.innerWidth = 1440;
window.innerHeight = 900;
window.location = { hostname: "www.example.com" };
window.performance = { now: function(){ return Date.now(); } };
window.requestAnimationFrame = function(fn){ rafQueue.push(fn); };
window.addEventListener = function(){};
window.getComputedStyle = function(el) {
  if (el === mockRoot) {
    return {
      backgroundColor: "rgb(0, 0, 0)",
      getPropertyValue: function(p) {
        if (p === "--noir-base-bg") return mockTheme.bg;
        if (p === "--noir-base-text") return mockTheme.text;
        if (p === "--noir-base-border") return mockTheme.border;
        return "";
      }
    };
  }
  phaseLog.push("READ");
  return {
    display: (el && el._display) || "block", visibility: "visible", backgroundColor: (el && el._bg) || "rgba(0, 0, 0, 0)", color: (el && el._fg) || "rgb(85, 85, 85)",
    webkitMaskImage: (el && el._mask) || "none",
    opacity: (el && el._op) || "1", fill: (el && el._fillC) || "rgb(0, 0, 0)", backgroundRepeat: (el && el._rep) || "repeat",
    position: (el && el._pos) || "static", zIndex: "auto", boxShadow: "none", backgroundImage: (el && el._bgImg) || "none", filter: "none",
    backgroundClip: (el && el._bgClip) || "border-box",
    borderTopWidth: "0px", borderLeftWidth: "0px", borderTopStyle: "none", borderLeftStyle: "none",
    borderTopColor: "rgba(0, 0, 0, 0)",
    borderTopLeftRadius: (el && el._rad) || "18px", fontSize: "14px", fontWeight: "400"
  };
};
globalThis.document = {
  contentType: "text/html", readyState: "complete",
  documentElement: mockRoot, head: mockHead,
  body: { tagName: "BODY", nodeType: 1, className: "", querySelectorAll: function(){ return []; } },
  defaultView: window, styleSheets: [], adoptedStyleSheets: [],
  addEventListener: function(type, fn){ docListeners[type] = docListeners[type] || []; docListeners[type].push(fn); },
  dispatchEvent: function(){},
  createElement: function(tag) {
    return {
      tagName: tag.toUpperCase(), attrs: {}, textContent: "",
      setAttribute: function(k,v){ this.attrs[k]=String(v); },
      getAttribute: function(k){ return this.attrs[k] || null; },
      hasAttribute: function(k){ return Object.prototype.hasOwnProperty.call(this.attrs, k); },
      removeAttribute: function(k){ delete this.attrs[k]; }
    };
  },
  getElementById: function(){ return null; },
  querySelector: function(sel){ if (sel.indexOf("data-noir-enhance") !== -1) return mockHead.querySelector(sel); return null; },
  querySelectorAll: function(sel){
    if (sel === "style.noir") return [noirStyleEl];
    if (sel === "*") return [mockDrawer, mockPartialDrawer, mockSearchPill, mockSearchInput, mockFadeOverlay, mockBtn, mockCtaBtn, mockPeerPill, mockSortRel, mockSortHi, mockTabActive];
    if (sel.indexOf('input[type="radio"]') !== -1) return [radioRel, radioHi];
    return [];
  }
};
globalThis.Element = function(){};
Element.prototype = {};
globalThis.CustomEvent = function(type, init){ this.type = type; this.detail = init && init.detail; };

load(BUILD + "/noir-prepaint.js");
load(BUILD + "/noir-enhance.js");

// 2. Verify Strict Read-Before-Write Batching + 3 Control Archetypes + Drawer Guard + Zero-Height-Cap Composite Shell
phaseLog = [];
rafQueue = [];
window.__noirEnhance.repairNow();
assert(phaseLog.indexOf("WRITE") === -1, "DOM WRITE occurred during READ phase! Log: " + phaseLog.join(","));
assert(phaseLog.indexOf("READ") !== -1, "No READ recorded");
while (rafQueue.length) { rafQueue.shift()(); }
assert(phaseLog.indexOf("WRITE") !== -1, "No WRITE occurred in rAF flush");
assert(!mockBtn.attrs["data-noir-rel-surface"], "Transparent borderless button must NOT get a fake gray box/border");
assert(!mockBtn.attrs["data-noir-selected"], "Tailwind active:/peer-checked: utility classes must NEVER trigger data-noir-selected");
assert(mockCtaBtn.attrs["data-noir-rel-surface"] === "1", "Opaque dark-filled CTA button on #000 must receive subtle elevation");
assert(!mockPeerPill.attrs["data-noir-selected"], "Unchecked Tailwind peer pill must NOT trigger data-noir-selected");
assert(mockTabActive.attrs["data-noir-selected"] === "tab-indicator", "Collapsed active tab must get tab-indicator archetype, got: " + mockTabActive.attrs["data-noir-selected"]);
peerInput.checked = true;
rafQueue = [];
window.__noirEnhance.repairNow();
while (rafQueue.length) { rafQueue.shift()(); }
assert(mockPeerPill.attrs["data-noir-selected"] === "pill-chip", "Checked Tailwind peer pill must receive pill-chip archetype, got: " + mockPeerPill.attrs["data-noir-selected"]);
peerInput.checked = false;
mockBtn.attrs["aria-pressed"] = "true";
rafQueue = [];
window.__noirEnhance.repairNow();
while (rafQueue.length) { rafQueue.shift()(); }
assert(mockBtn.attrs["data-noir-selected"] === "pill-chip", "Selected filter/sort pill must receive pill-chip archetype");
assert(!mockPeerPill.attrs["data-noir-selected"], "Unchecked Tailwind peer pill must clear data-noir-selected");
mockBtn.className = "btn active";
mockBtn.attrs["aria-pressed"] = "false";
rafQueue = [];
window.__noirEnhance.repairNow();
while (rafQueue.length) { rafQueue.shift()(); }
assert(!mockBtn.attrs["data-noir-selected"], "Explicit aria-pressed=false must override even whole-token active class");
// Full-viewport drawer (>=95vw x 90vh) stays #000000; partial slide-over gets data-noir-drawer="partial"
assert(mockDrawer.attrs["data-noir-surface"] === "card", "Full-viewport dialog drawer must stay #000000 card surface, got: " + mockDrawer.attrs["data-noir-surface"]);
assert(!mockDrawer.attrs["data-noir-drawer"], "Full-viewport drawer must NOT get partial drawer styling");
assert(mockPartialDrawer.attrs["data-noir-drawer"] === "partial", "Partial slide-over drawer must get data-noir-drawer=partial, got: " + mockPartialDrawer.attrs["data-noir-drawer"]);
// Radio peer-group switching
assert(mockSortRel.attrs["data-noir-selected"] === "pill-chip" && !mockSortHi.attrs["data-noir-selected"], "Initial radio sort state mismatch");
radioRel.checked = false;
radioHi.checked = true;
if (docListeners.change) docListeners.change.forEach(function(fn){ fn({ target: radioHi }); });
while (rafQueue.length) { rafQueue.shift()(); }
assert(!mockSortRel.attrs["data-noir-selected"], "Prior radio sort pill (Relevance) MUST unfill when Price High-Low is selected!");
assert(mockSortHi.attrs["data-noir-selected"] === "pill-chip", "Newly selected radio sort pill (Price High-Low) MUST highlight with pill-chip!");
// Nested search textarea & 750px tall multi-line AI composer (depth 8, zero height cap!)
assert(mockSearchInput.attrs["data-noir-input-transparent"] === "1", "Nested search textarea must get data-noir-input-transparent=1");
var mockComposerShell = makeMockEl("DIV", "ai-composer-shell", "", "rgb(40, 41, 44)", 640, 750);
mockComposerShell._rad = "24px";
var curWrap = mockComposerShell;
var wrappers = [];
for (var d = 0; d < 7; d++) {
  var wDiv = makeMockEl("DIV", "wrap-" + d, "", "rgb(0, 0, 0)", 600, 700);
  wDiv.parentElement = curWrap;
  wDiv._rad = "0px";
  wrappers.push(wDiv);
  curWrap = wDiv;
}
var mockComposerTa = makeMockEl("TEXTAREA", "prompt-input", "Very tall 750px prompt", "rgb(0, 0, 0)", 580, 680);
mockComposerTa.parentElement = curWrap;
mockComposerTa._rad = "0px";
var mockComposerFade = makeMockEl("DIV", "composer-fade", "", "rgba(0, 0, 0, 0)", 580, 24);
mockComposerFade.parentElement = curWrap;
mockComposerFade._rad = "0px";
mockComposerFade._bgImg = "linear-gradient(to bottom, rgba(255, 255, 255, 0), rgb(255, 255, 255))";
var mockSidebarItemTonal = makeMockEl("BUTTON", "thread-row", "Noir Overhaul", "rgb(43, 45, 48)", 240, 40);
mockSidebarItemTonal.attrs["aria-current"] = "true";
mockSidebarItemTonal._rad = "18px";
var mockGradText = makeMockEl("H1", "hero-greeting", "Shashank,", "rgba(0, 0, 0, 0)", 220, 44);
mockGradText._bgClip = "text";
mockGradText._bgImg = "linear-gradient(90deg, rgb(30, 60, 120), rgb(80, 30, 110))";
var origQsa = document.querySelectorAll;
document.querySelectorAll = function(sel) {
  if (sel === "*") return [mockComposerShell].concat(wrappers, [mockComposerTa, mockComposerFade, mockSidebarItemTonal, mockGradText]);
  return origQsa(sel);
};
rafQueue = [];
window.__noirEnhance.repairNow();
while (rafQueue.length) { rafQueue.shift()(); }
document.querySelectorAll = origQsa;
assert(mockComposerTa.attrs["data-noir-input-transparent"] === "1", "750px depth-8 multi-line AI composer MUST get data-noir-input-transparent=1");
assert(wrappers[0].attrs["data-noir-input-transparent"] === "1", "Intermediate opaque wrappers inside depth-8 composer MUST get data-noir-input-transparent=1");
assert(!mockSidebarItemTonal.attrs["data-noir-selected"], "Sidebar active item with AlreadyDistinct tonal fill must NEVER be overridden");
assert(mockGradText.attrs["data-noir-grad-text"] === "lifted", "Dark gradient hero text must be OKLCH-lifted, got: " + mockGradText.attrs["data-noir-grad-text"]);
assert(mockGradText.style._p["--noir-enh-grad-text"] && mockGradText.style._p["--noir-enh-grad-text"].indexOf("linear-gradient") === 0, "OKLCH-lifted gradient CSS var missing");
assert(mockFadeOverlay.attrs["data-noir-fade-mask"] === "1", "Fade-out gradient overlay must get data-noir-fade-mask=1");
print("PASS 2: Read/Write + 3 control archetypes + depth-8 750px composer + partial/full drawer + OKLCH grad text + fade mask verified");

// 3. Verify CSS Rules (3 archetypes, slot wrapper, NO global white outline, NO opacity:1 on img)
var enhStyle = mockHead.querySelector("style[data-noir-enhance]");
assert(enhStyle && enhStyle.className === "stylus", "data-noir-enhance style tag missing stylus className");
var css = enhStyle.textContent;
[
  "[data-noir-selected=\"pill-chip\"]",
  "[data-noir-selected=\"nav-row\"]",
  "[data-noir-selected=\"tab-indicator\"]",
  "[data-noir-drawer=\"partial\"]",
  "[data-noir-timg-slot=\"studio-gray\"]",
  "[data-noir-grad-text=\"lifted\"]",
  "::selection, *::selection { background-color: rgba(59, 130, 246, 0.48) !important;"
].forEach(function(needle) {
  assert(css.indexOf(needle) !== -1, "Missing critical CSS rule: " + needle);
});
assert(css.indexOf('[data-noir-selected="1"]') === -1, "Deleted global [data-noir-selected=\"1\"] white outline must NOT exist!");
var studioIdx = css.indexOf('img[data-noir-timg="studio-gray"]');
var studioLine = css.slice(studioIdx, css.indexOf("\n", studioIdx));
assert(studioLine.indexOf("opacity:") === -1, "studio-gray must NEVER touch opacity on <img>");
print("PASS 3: v3 CSS rules (3 archetypes, slot wrapper, zero white-outline, zero img opacity override) verified");

// 4. Verify All 7 Transparent Image Modes + Legacy Mapping
assert(window.__noirEnhance.getTransparentMode() === "smart", "Default mode should be smart");
["studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original", "smart"].forEach(function(m) {
  window.__noirEnhance.setTransparentMode(m, "site");
  assert(window.__noirEnhance.getTransparentMode() === m, "Failed switching to mode: " + m);
});
window.__noirEnhance.setTransparentMode("muted", "default");
assert(window.__noirEnhance.getPrefs().defaultMode === "studio-gray", "Legacy muted -> studio-gray failed");
assert(window.__noirEnhance.resolveTimgAttr("smart", "mono-dark") === "smart-invert", "smart+mono-dark mismatch");
assert(window.__noirEnhance.resolveTimgAttr("smart", "mixed-dark") === "light-pill", "smart+mixed-dark mismatch");
assert(window.__noirEnhance.resolveTimgAttr("smart", "product-cutout") === "studio-gray", "smart+product-cutout mismatch");
assert(window.__noirEnhance.resolveTimgAttr("smart", "colorful-art") === "halo", "smart+colorful-art mismatch");
print("PASS 4: All 7 transparent-image display modes + legacy migration verified");

// 5. Verify 5-Signal 64x32 Pixel Classifier (Logitech mixed-dark, Google Doodle colorful-art, Dark Acetate Cutout -> studio-gray)
var sw = 64, sh = 32;
var px = new Uint8ClampedArray(sw * sh * 4);
for (var y = 0; y < sh; y++) {
  for (var x = 0; x < sw; x++) {
    var i = (y * sw + x) * 4;
    if (y < 6 || y >= 26) px[i+3] = 0;
    else if (x < 32) { px[i] = 0; px[i+1] = 200; px[i+2] = 230; px[i+3] = 255; }
    else if (x < 56) { px[i] = 35; px[i+1] = 35; px[i+2] = 35; px[i+3] = 255; }
    else px[i+3] = 0;
  }
}
assert(window.__noirEnhance.classifyPixelsByClusters(px, sw, sh, true, 160, 48, false) === "mixed-dark", "Mixed cyan+dark logo missed");
var prodPx = new Uint8ClampedArray(sw * sh * 4);
for (var py = 0; py < sh; py++) {
  for (var px2 = 0; px2 < sw; px2++) {
    var pi2 = (py * sw + px2) * 4;
    if (py < 6 || py >= 26 || px2 < 6 || px2 >= 58) prodPx[pi2 + 3] = 0;
    else { prodPx[pi2] = 20; prodPx[pi2 + 1] = 20; prodPx[pi2 + 2] = 20; prodPx[pi2 + 3] = 255; }
  }
}
assert(window.__noirEnhance.classifyPixelsByClusters(prodPx, sw, sh, false, 240, 95, true) === "product-cutout", "Dark acetate cutout must classify as product-cutout");
assert(window.__noirEnhance.classifyPixelsByClusters(prodPx, sw, sh, false, 32, 24, false) === "mono-dark", "Tiny dark icon must classify as mono-dark");
print("PASS 5: 5-signal 64x32 classifier (mixed-dark logo, dark acetate cutout -> studio-gray, tiny mono icon) verified");

// 6. Verify Smooth Dark/Mid-Gray Ramp + Modern CSS Color Spaces + Teardown
assert(window.__noirEnhance.remapDarkMidGray({ r: 0, g: 0, b: 0 }, false) === "#e8e8e8", "Black text ramp mismatch");
assert(window.__noirEnhance.remapDarkMidGray({ r: 68, g: 68, b: 68 }, false) === "#cfcfcf", "Dark gray ramp mismatch");
assert(window.__noirEnhance.remapDarkMidGray({ r: 102, g: 102, b: 102 }, false) === "#a8a8a8", "Mid gray ramp mismatch");
assert(window.__noirEnhance.parseColor("lab(54 80 67)").r > 180, "lab() failed");
assert(window.__noirEnhance.parseColor("light-dark(#fff, #111)").r === 17, "light-dark() failed");
assert(window.__noirEnhance.parseColor("color-mix(in srgb, #fff 50%, #000 50%)").r >= 127, "color-mix() failed");
window.__noirEnhance.teardown();
assert(window.__noirEnhance.isActive() === false, "Teardown failed");
print("PASS 6-8: Modern CSS color spaces, mid-gray ramp, and clean teardown verified");

// 9. Regression: Overflow-clipped off-screen carousel slide MUST NOT bleed data-noir-on-light-mat onto sibling column
(function testCarouselClipNoBleed() {
  function mkNode(tag, rect, csProps) {
    var attrs = {};
    var node = {
      nodeType: 1, tagName: tag.toUpperCase(), isConnected: true, children: [], parentElement: null,
      firstChild: null, nextSibling: null, childElementCount: 0,
      getAttribute: function(k) { return attrs[k] !== undefined ? attrs[k] : null; },
      setAttribute: function(k, v) { attrs[k] = String(v); },
      removeAttribute: function(k) { delete attrs[k]; },
      hasAttribute: function(k) { return attrs[k] !== undefined; },
      getBoundingClientRect: function() { return rect; },
      contains: function(other) { var c = other; while (c) { if (c === node) return true; c = c.parentElement; } return false; },
      closest: function() { return null; },
      _cs: Object.assign({ display: "block", visibility: "visible", opacity: "1", overflow: "visible", overflowX: "visible", overflowY: "visible", position: "static", backgroundColor: "rgba(0, 0, 0, 0)", borderTopWidth: "0px", borderTopStyle: "none" }, csProps || {}),
      appendChild: function(ch) {
        ch.parentElement = node;
        if (node.children.length) node.children[node.children.length - 1].nextSibling = ch;
        else node.firstChild = ch;
        node.children.push(ch);
        node.childElementCount = node.children.length;
        return ch;
      },
      querySelectorAll: function(sel) {
        var out = [];
        function walk(n) {
          for (var i = 0; i < n.children.length; i++) {
            var ch = n.children[i];
            var t = ch.tagName.toLowerCase();
            var match = false;
            if (sel.indexOf("data-noir-timg") !== -1 && ch.getAttribute("data-noir-timg") === "studio-gray") match = true;
            else if (sel.indexOf("data-noir-on-light-mat") !== -1 && ch.hasAttribute("data-noir-on-light-mat")) match = true;
            else if (sel.indexOf("data-noir-dark-btn") !== -1 && ch.hasAttribute("data-noir-dark-btn")) match = true;
            else if (sel.indexOf("button") !== -1 && (t === "button" || t === "a" || t === "svg")) match = true;
            else if (sel.indexOf("span") !== -1 && (t === "span" || t === "p" || t === "div" || t === "li")) match = true;
            if (match) out.push(ch);
            walk(ch);
          }
        }
        walk(node);
        return out;
      }
    };
    return node;
  }
  var grid = mkNode("div", { left: 0, top: 200, right: 1200, bottom: 800, width: 1200, height: 600 });
  var swiper = mkNode("div", { left: 0, top: 200, right: 600, bottom: 750, width: 600, height: 550 }, { overflow: "hidden", position: "relative" });
  var slide1 = mkNode("img", { left: 0, top: 200, right: 600, bottom: 750, width: 600, height: 550 });
  slide1.setAttribute("data-noir-timg", "studio-gray");
  var slide2 = mkNode("img", { left: 600, top: 200, right: 1200, bottom: 750, width: 600, height: 550 });
  slide2.setAttribute("data-noir-timg", "studio-gray");
  var counter = mkNode("span", { left: 510, top: 700, right: 570, bottom: 730, width: 60, height: 30 }, { position: "absolute" });
  counter.firstChild = { nodeType: 3, nodeValue: "1 / 6", nextSibling: null };
  var darkBtn = mkNode("button", { left: 320, top: 220, right: 440, bottom: 260, width: 120, height: 40 }, { position: "absolute", backgroundColor: "rgb(18, 18, 18)" });
  darkBtn.firstChild = { nodeType: 3, nodeValue: "3D VIEW", nextSibling: null };
  swiper.appendChild(slide1);
  swiper.appendChild(slide2);
  swiper.appendChild(counter);
  swiper.appendChild(darkBtn);
  var sidebar = mkNode("div", { left: 620, top: 200, right: 1180, bottom: 800, width: 560, height: 600 });
  var price = mkNode("div", { left: 640, top: 380, right: 740, bottom: 410, width: 100, height: 30 });
  price.firstChild = { nodeType: 3, nodeValue: "$393.00", nextSibling: null };
  sidebar.appendChild(price);
  grid.appendChild(swiper);
  grid.appendChild(sidebar);
  var mockWin = { getComputedStyle: function(el) { return el._cs; } };
  window.__noirEnhance.syncLightMatOverlays(grid, mockWin);
  assert(counter.getAttribute("data-noir-on-light-mat") === "1", "Visible Slide 1 overlay 1/6 must be tagged data-noir-on-light-mat=1");
  assert(darkBtn.getAttribute("data-noir-dark-btn") === "1", "Opaque dark button 3D VIEW must be tagged data-noir-dark-btn=1");
  assert(price.getAttribute("data-noir-on-light-mat") === null, "Sibling-column $393.00 overlapped ONLY by overflow-clipped Slide 2 MUST NOT be tagged data-noir-on-light-mat!");
  print("PASS 9: Overflow-clipped carousel slide bleed regression verified");
})();

// ============================================================================
// 10-16. Permanent regressions for the 2026-11-27 real-WebKit root-cause fixes + lifecycle bridge.
// ============================================================================
(function regressionSuite() {
  var H = window.__noirDevHooks;
  assert(H && typeof H.runIncrementalPass === "function", "dev hooks missing (tests must load the UNSTRIPPED noir-enhance.js)");
  assert(H.isSubframe() === false, "top-frame mock must not be treated as a subframe");
  // Cancel-capable rAF so cancelScheduledPassRafs() really cancels (WebKit semantics)
  var rafSeq = 0, rafMap = {};
  window.requestAnimationFrame = function (fn) { var id = ++rafSeq; rafMap[id] = fn; rafQueue.push(id); return id; };
  window.cancelAnimationFrame = function (id) { delete rafMap[id]; };
  function drain() { var guard = 0; while (rafQueue.length && guard++ < 500) { var id = rafQueue.shift(); var fn = rafMap[id]; delete rafMap[id]; if (fn) fn(performance.now()); } }
  var origQsa2 = document.querySelectorAll;
  function only(nodes) { document.querySelectorAll = function (sel) { return sel === "*" ? nodes : origQsa2(sel); }; }
  function restore() { document.querySelectorAll = origQsa2; }

  // 10. __noirCoreLifecycle: enable / disable / reload / destroy drive noir-enhance (Patch 8 contract)
  assert(window.__noirCoreLifecycle && typeof window.__noirCoreLifecycle.onState === "function", "__noirCoreLifecycle.onState missing");
  only([]);
  window.__noirCoreLifecycle.onState("enable"); drain();
  assert(window.__noirEnhance.isActive() === true, "lifecycle enable must activate noir-enhance");
  window.__noirCoreLifecycle.onState("disable");
  assert(window.__noirEnhance.isActive() === false, "lifecycle disable must tear down noir-enhance");
  window.__noirCoreLifecycle.onState("enable"); drain();
  window.__noirCoreLifecycle.onState("reload"); drain();
  assert(window.__noirEnhance.isActive() === true, "lifecycle reload must keep noir-enhance active");
  window.__noirCoreLifecycle.onState("destroy");
  assert(window.__noirEnhance.isActive() === false, "lifecycle destroy must tear down noir-enhance");
  window.__noirCoreLifecycle.onState("enable"); drain();
  restore();
  print("PASS 10: __noirCoreLifecycle enable/disable/reload/destroy verified");

  // 11. Planned writes cancelled by a superseding pass are re-queued, never lost (WebKit: search input left untagged)
  var reqCard = makeMockEl("DIV", "requeue-card", "Requeue me", "rgb(255, 255, 255)", 300, 120);
  only([reqCard]);
  window.__noirEnhance.repairNow();            // full pass: reads + schedules the deferred write flush
  assert(!reqCard.attrs["data-noir-surface"], "write must still be pending before the frame");
  H.runIncrementalPass([]);                    // superseding incremental pass cancels the pending flush
  drain();
  assert(reqCard.attrs["data-noir-surface"] === "card", "cancelled write was lost instead of re-queued (got " + reqCard.attrs["data-noir-surface"] + ")");
  restore();
  print("PASS 11: superseded/cancelled Phase-B writes re-queued (zero lost classifications)");

  // 12. Hidden-element reveal: display:none nodes are not audit-stamped and get classified once revealed
  var hidden = makeMockEl("DIV", "reveal-card", "Revealed text", "rgb(255, 255, 255)", 300, 120);
  hidden._display = "none";
  only([hidden]);
  window.__noirEnhance.repairNow(); drain();
  assert(!hidden.attrs["data-noir-surface"], "display:none element must not be classified");
  hidden._display = "block";
  H.runIncrementalPass([hidden]); drain();
  assert(hidden.attrs["data-noir-surface"] === "card", "revealed element must be classified on the next incremental pass");
  restore();
  print("PASS 12: hidden-element reveal verified");

  // 13. mask-image backgrounds are icon INK, never surfaces (WebKit: star mask icon painted black-on-black)
  var maskLight = makeMockEl("SPAN", "star-icon", "", "rgb(232, 232, 232)", 32, 32);
  maskLight._mask = 'url("data:image/svg+xml,%3Csvg%3E%3C/svg%3E")';
  var maskDark = makeMockEl("SPAN", "star-icon-dark", "", "rgb(17, 24, 39)", 32, 32);
  maskDark._mask = 'url("data:image/svg+xml,%3Csvg%3E%3C/svg%3E")';
  only([maskLight, maskDark]);
  window.__noirEnhance.repairNow(); drain();
  assert(!maskLight.attrs["data-noir-surface"] && !maskLight.attrs["data-noir-callout"], "light mask ink must not become a surface/callout");
  assert(maskDark.attrs["data-noir-mask-invert"] === "1", "dark mask ink must still get data-noir-mask-invert");
  restore();
  print("PASS 13: mask-image ink guard verified");

  // 14. Non-Black theme: contrast boost is computed against the surface the CSS actually paints
  mockTheme = { bg: "#111517", text: "#e8e6e3", border: "#6b6358" };
  var dkCard = makeMockEl("DIV", "dark-theme-card", "Dark theme contrast", "rgb(255, 255, 255)", 320, 80);
  dkCard._fg = "rgb(17, 24, 39)";
  only([dkCard]);
  window.__noirEnhance.repairNow(); drain();
  var tvDark = { isTrueBlack: false, bgRgb: { r: 17, g: 21, b: 23, a: 1 }, textRgb: { r: 232, g: 230, b: 227, a: 1 } };
  var cardRgb = H.plannedSurfaceRgb("card", tvDark);
  assert(cardRgb.r === 32 && cardRgb.g === 36 && cardRgb.b === 37, "card token must equal color-mix(bg 93%, text) = rgb(32,36,37), got " + JSON.stringify(cardRgb));
  assert(dkCard.attrs["data-noir-surface"] === "card", "light card on Dark theme must be a card surface");
  var fgBoost = window.__noirEnhance.parseColor(dkCard.style._p["--noir-enh-fg"] || "");
  assert(fgBoost && window.__noirEnhance.contrastRatio(fgBoost, cardRgb) >= 4.5, "Dark-theme boost below WCAG AA on the painted card: " + dkCard.style._p["--noir-enh-fg"]);
  mockTheme = { bg: "#000000", text: "#e8e8e8", border: "#262626" };
  restore();
  window.__noirEnhance.repairNow(); drain();
  print("PASS 14: non-Black theme surface tokens + WCAG AA boost verified");

  // 15. onSubContainer hand-off (Patch 10 contract): shadow roots from Core get tracked by noir-enhance
  globalThis.ShadowRoot = function () {};
  var subRoot = new ShadowRoot();
  subRoot.host = { isConnected: true, tagName: "DIV" };
  subRoot.nodeType = 11; subRoot.children = [];
  subRoot.querySelector = function () { return null; };
  subRoot.querySelectorAll = function () { return []; };
  subRoot.appendChild = function (n) { this.children.push(n); return n; };
  var before = window.__noirEnhance.trackedCounts().shadows;
  window.__noirCoreLifecycle.onSubContainer(subRoot);
  assert(window.__noirEnhance.trackedCounts().shadows === before + 1, "onSubContainer must track Core's shadow sub-container");
  print("PASS 15: WNContainer onSubContainer hand-off verified");

  // 16. Capture-phase load listener re-queues responsive <picture>/srcset swaps
  var swapImg = { tagName: "IMG", nodeType: 1, isConnected: true, currentSrc: "https://cdn.example.com/a-640.jpg", naturalWidth: 640, naturalHeight: 480,
    attrs: {}, className: "", alt: "", parentElement: mockRoot,
    getAttribute: function (k) { return this.attrs[k] || null; }, hasAttribute: function (k) { return k in this.attrs; },
    setAttribute: function (k, v) { this.attrs[k] = v; }, removeAttribute: function (k) { delete this.attrs[k]; },
    closest: function () { return null; }, getBoundingClientRect: function () { return { width: 320, height: 240, top: 0, left: 0 }; } };
  var loadFns = docListeners.load || [];
  assert(loadFns.length > 0, "capture-phase document load listener missing");
  loadFns.forEach(function (fn) { fn({ target: swapImg }); });
  swapImg.currentSrc = "https://cdn.example.com/a-1280.jpg";
  loadFns.forEach(function (fn) { fn({ target: swapImg }); });
  assert(H.isImageQueued(swapImg), "srcset/currentSrc swap must re-queue the image for classification");
  rafQueue.length = 0;
  print("PASS 16: responsive srcset swap re-queue verified");
})();

// ============================================================================
// 17-22. Legibility floor (all themes) + CSS background-image cutouts (2026-11-27 legibility round)
// ============================================================================
(function legibilityRound() {
  var H = window.__noirDevHooks, E = window.__noirEnhance;
  var rafSeq2 = 0, rafMap2 = {};
  window.requestAnimationFrame = function (fn) { var id = ++rafSeq2; rafMap2[id] = fn; rafQueue.push(id); return id; };
  window.cancelAnimationFrame = function (id) { delete rafMap2[id]; };
  function drain() { var g = 0; while (rafQueue.length && g++ < 500) { var id = rafQueue.shift(); var fn = typeof id === "function" ? id : rafMap2[id]; delete rafMap2[id]; if (fn) fn(performance.now()); } }
  var origQsa3 = document.querySelectorAll;
  function only(nodes) { document.querySelectorAll = function (sel) { return sel === "*" ? nodes : origQsa3(sel); }; }
  function restore() { document.querySelectorAll = origQsa3; }
  function fgOf(el) { return E.parseColor(el.style._p["--noir-enh-fg"] || ""); }
  function onTheme(t, fn) { mockTheme = t; try { fn(); } finally { mockTheme = { bg: "#000000", text: "#e8e8e8", border: "#262626" }; restore(); E.repairNow(); drain(); } }

  // 17. Light theme (Sepia): text-only floor rescues Core's brown-on-blue button text; no surfaces/mats.
  onTheme({ bg: "#f6f0e4", text: "#4b321f", border: "#c8b9a0" }, function () {
    var btn = makeMockEl("BUTTON", "btn primary", "Continue", "rgb(19, 76, 203)", 120, 40);
    btn._fg = "rgb(75, 50, 31)";
    var card = makeMockEl("DIV", "card", "Plain card", "rgb(255, 255, 255)", 300, 100);
    only([btn, card]); E.repairNow(); drain();
    assert(btn.attrs["data-noir-text"] === "boost", "Sepia: low-contrast button text must be boosted");
    assert(E.contrastRatio(fgOf(btn), { r: 19, g: 76, b: 203 }) >= 4.5, "Sepia boost below AA: " + btn.style._p["--noir-enh-fg"]);
    assert(!btn.attrs["data-noir-surface"] && !card.attrs["data-noir-surface"], "Light theme must never tag dark surfaces");
  });
  print("PASS 17: light-theme (Sepia) text-only legibility floor verified");

  // 18. Gray theme: achromatic text gets a theme-adaptive colour (Black's #a8a8a8 ramp fails on #494d4a).
  onTheme({ bg: "#494d4a", text: "#e1e0e1", border: "#6b6b6b" }, function () {
    var muted = makeMockEl("P", "muted", "Updated 2 hours ago", "rgb(73, 77, 74)", 300, 20);
    muted._fg = "rgb(168, 168, 168)";
    only([muted]); E.repairNow(); drain();
    assert(muted.attrs["data-noir-text"] === "boost" && !muted.attrs["data-noir-fg"], "Gray theme must not use Black-tuned fg ramp");
    assert(E.contrastRatio(fgOf(muted), { r: 73, g: 77, b: 74 }) >= 4.5, "Gray-theme boost below AA: " + muted.style._p["--noir-enh-fg"]);
  });
  print("PASS 18: Gray-theme adaptive achromatic floor verified");

  // 19. Opacity-aware boost: a disabled 50%-opacity button still reaches AA as RENDERED.
  var dis = makeMockEl("BUTTON", "btn", "Archive", "rgb(29, 22, 154)", 120, 40);
  dis._fg = "rgb(153, 149, 216)"; dis._op = "0.5"; dis.disabled = true;
  only([dis]); E.repairNow(); drain();
  var dfg = fgOf(dis);
  var rendered = { r: Math.round(dfg.r * 0.5 + 29 * 0.5), g: Math.round(dfg.g * 0.5 + 22 * 0.5), b: Math.round(dfg.b * 0.5 + 154 * 0.5) };
  // AA is unreachable at 50% opacity on this indigo; the floor must pick the best achievable colour (white,
  // 4.07:1 rendered) — never worse than the page's own 2.73:1 for the original white-on-#4f46e5 at 50%.
  assert(E.contrastRatio(rendered, { r: 29, g: 22, b: 154 }) >= 4.0, "opacity-aware boost: rendered contrast too low (" + dis.style._p["--noir-enh-fg"] + ")");
  assert(!dis.attrs["data-noir-text-opacity"], "disabled controls keep their faded opacity");
  restore();
  print("PASS 19: opacity-aware (disabled) boost verified");

  // 20. Covering positioned sibling (progress-bar fill) is the real background.
  var bar = makeMockEl("DIV", "bar", "", "rgb(229, 231, 235)", 200, 18);
  var fill = makeMockEl("I", "", "", "rgb(13, 101, 244)", 128, 18); fill._pos = "absolute"; fill.parentElement = bar;
  fill.getBoundingClientRect = function () { return { left: 0, top: 20, width: 128, height: 18, right: 128, bottom: 38 }; };
  var label = makeMockEl("B", "", "64%", "rgba(0, 0, 0, 0)", 30, 18, fill); label._fg = "rgb(10, 10, 10)"; label.parentElement = bar;
  label.getClientRects = function () { return [{ left: 8, top: 20, width: 30, height: 18, right: 38, bottom: 38 }]; };
  only([label]); E.repairNow(); drain();
  assert(label.attrs["data-noir-text"], "text over a positioned fill sibling must be re-evaluated against that fill");
  assert(E.contrastRatio(fgOf(label) || { r: 10, g: 10, b: 10 }, { r: 13, g: 101, b: 244 }) >= 4.5, "label vs bar fill below AA: " + label.style._p["--noir-enh-fg"]);
  restore();
  print("PASS 20: positioned-sibling background verified");

  // 21. SVG <text> uses fill; boost CSS keeps fill per element (currentColor) and paints SVG fill.
  var svgT = makeMockEl("text", "", "Jan", "rgba(0, 0, 0, 0)", 30, 14); svgT.namespaceURI = "http://www.w3.org/2000/svg";
  svgT._fillC = "rgb(40, 40, 40)";
  only([svgT]); E.repairNow(); drain();
  assert(svgT.attrs["data-noir-text"] === "boost", "dark SVG text fill on black must be boosted");
  var css2 = mockHead.querySelector("style[data-noir-enhance]").textContent;
  assert(css2.indexOf('text[data-noir-text="boost"], tspan[data-noir-text="boost"] { fill: var(--noir-enh-fg') !== -1, "SVG text fill rule missing");
  assert(css2.indexOf("-webkit-text-fill-color: var(--noir-enh-fg") === -1, "boost must not pin -webkit-text-fill-color (leaks onto descendants)");
  restore();
  print("PASS 21: SVG text fill + non-leaking text-fill verified");

  // 22. CSS background-image cutouts honour the transparent-image mode; Core-inverted & tiled backgrounds skipped.
  var cut = makeMockEl("DIV", "bgcut product-image", "", "rgba(0, 0, 0, 0)", 220, 150);
  cut.attrs["role"] = "img"; cut.textContent = ""; cut._rep = "no-repeat"; cut._bgImg = 'url("https://cdn.example-assets.com/frames/round.png")';
  var tiled = makeMockEl("DIV", "texture", "", "rgba(0, 0, 0, 0)", 400, 300);
  tiled.textContent = ""; tiled._bgImg = 'url("https://cdn.example-assets.com/noise.png")';
  var coreInv = makeMockEl("DIV", "icon-bg", "", "rgba(0, 0, 0, 0)", 200, 200);
  coreInv.attrs["role"] = "img"; coreInv.textContent = ""; coreInv._rep = "no-repeat";
  coreInv._bgImg = 'url("data:image/svg+xml;base64,' + btoa('<svg xmlns="http://www.w3.org/2000/svg"><defs><filter id="noir-inverted-image-filter"></filter></defs></svg>') + '")';
  only([cut, tiled, coreInv]);
  E.setTransparentMode("smart", "site"); E.repairNow(); drain();
  assert(cut.attrs["data-noir-timg-bg"] === "studio-gray" && cut.attrs["data-noir-timg-bg-kind"] === "product-cutout", "bg product cutout must get the smart mat, got " + cut.attrs["data-noir-timg-bg"]);
  assert(cut.attrs["data-noir-timg-bg-restore"] === "1" && cut.style._p["--noir-enh-bg-orig"] === 'url("https://cdn.example-assets.com/frames/round.png")', "owned bg cutout must pin its original image against Core's async inversion");
  assert(!tiled.attrs["data-noir-timg-bg"] && !coreInv.attrs["data-noir-timg-bg"], "tiled textures and Core-inverted icons must be left alone");
  var qsaMode = document.querySelectorAll;
  document.querySelectorAll = function (sel) { if (sel === "[data-noir-timg-bg-kind]") return [cut]; return sel === "*" ? [cut, tiled, coreInv] : origQsa3(sel); };
  E.setTransparentMode("original", "site"); drain();
  assert(!cut.attrs["data-noir-timg-bg"], "mode=original must remove the bg mat");
  E.setTransparentMode("neutral-pad", "site"); drain();
  assert(cut.attrs["data-noir-timg-bg"] === "neutral-pad", "mode=neutral-pad must apply to bg cutouts, got " + cut.attrs["data-noir-timg-bg"]);
  E.setTransparentMode("smart", "site"); drain();
  document.querySelectorAll = qsaMode; restore();
  var css3 = mockHead.querySelector("style[data-noir-enhance]").textContent;
  assert(css3.indexOf('[data-noir-timg-bg="studio-gray"] { background-color: #c4c8ce !important;') !== -1 && css3.indexOf('[data-noir-timg-bg="studio-gray"] { background-color: #c4c8ce !important; background-image: none') === -1, "bg mat must paint beneath (never remove) the background image");
  print("PASS 22: CSS background-image cutout modes verified");

  // 23. Raster layers are transparent to the floor: text inside a section with a url() background (e.g. a lazily
  //     applied hero image) is compared with the solid surface beneath — Apple-style brown-on-black is fixed.
  onTheme({ bg: "#f6f0e4", text: "#4b321f", border: "#c8b9a0" }, function () {
    var darkSec = makeMockEl("SECTION", "section-contrast", "", "rgb(0, 0, 0)", 1200, 900);
    var lazy = makeMockEl("DIV", "tout-group", "", "rgba(0, 0, 0, 0)", 1100, 800); lazy.parentElement = darkSec;
    lazy._bgImg = 'url("https://cdn.example.com/section-art.jpg")'; lazy._rep = "no-repeat";
    var spec = makeMockEl("STRONG", "", "1000 nits", "rgba(0, 0, 0, 0)", 80, 20); spec._fg = "rgb(84, 56, 35)"; spec.parentElement = lazy;
    only([spec]); E.repairNow(); drain();
    assert(spec.attrs["data-noir-text"] === "boost" && E.contrastRatio(fgOf(spec), { r: 0, g: 0, b: 0 }) >= 4.5, "brown text on a black section with a raster layer must be floored: " + spec.style._p["--noir-enh-fg"]);
  });
  var iconLink = makeMockEl("A", "nav-link", "Settings", "rgba(0, 0, 0, 0)", 120, 32); iconLink._fg = "rgb(30, 30, 30)";
  iconLink._bgImg = 'url("https://cdn.example.com/gear.svg")'; iconLink._rep = "no-repeat";
  only([iconLink]); E.repairNow(); drain();
  assert(iconLink.attrs["data-noir-text"] === "boost", "a link with an icon background must still get the floor");
  restore();
  print("PASS 23: raster layers transparent to the floor (dark-section text fixed; icon labels floored)");

  // 25. Script-filled text (prices, counters, SPA templates): an element that GAINS text after the first pass is
  //     re-audited from the childList (text node) / characterData mutation (observed live: Apple pricing spans).
  onTheme({ bg: "#f6f0e4", text: "#4b321f", border: "#c8b9a0" }, function () {
    var sec = makeMockEl("SECTION", "dark-section", "", "rgb(0, 0, 0)", 1200, 400);
    var price = makeMockEl("SPAN", "", "", "rgba(0, 0, 0, 0)", 90, 20); price._fg = "rgb(84, 56, 35)"; price.parentElement = sec;
    only([price]); E.repairNow(); drain();
    assert(!price.attrs["data-noir-text"], "empty span has nothing to floor yet");
    price.firstChild = { nodeType: 3, nodeValue: "From $1999" }; price.textContent = "From $1999";
    H.collectMutation({ type: "childList", target: price, addedNodes: [price.firstChild], removedNodes: [] });
    H.runIncrementalPass([]); drain();
    assert(price.attrs["data-noir-text"] === "boost", "span that gained text (childList) must be re-audited");
    delete price.attrs["data-noir-text"]; price.style._p = {};
    H.collectMutation({ type: "characterData", target: price.firstChild });
    price.firstChild.parentElement = price;
    H.collectMutation({ type: "characterData", target: price.firstChild });
    H.runIncrementalPass([]); drain();
    assert(price.attrs["data-noir-text"] === "boost", "span whose text node changed (characterData) must be re-audited");
    // A plain value change of already-audited text (ticker) must NOT re-dirty it.
    delete price.attrs["data-noir-text"]; price.style._p = {};
    H.collectMutation({ type: "characterData", target: price.firstChild, oldValue: "From $1899" });
    H.collectMutation({ type: "childList", target: price, addedNodes: [{ nodeType: 3, nodeValue: "From $2099" }], removedNodes: [{ nodeType: 3, nodeValue: "From $1999" }] });
    H.runIncrementalPass([]); drain();
    assert(!price.attrs["data-noir-text"], "text value changes (tickers) must not flood re-audits");
  });
  print("PASS 25: script-filled text re-audited (childList text nodes + characterData)");
})();

// ============================================================================
// 26-28. Live-site round: resumable full pass, translucent compositing, overlay-on-own-card rule.
// ============================================================================
(function liveRound() {
  var H = window.__noirDevHooks, E = window.__noirEnhance;
  var rafSeq3 = 0, rafMap3 = {};
  window.requestAnimationFrame = function (fn) { var id = ++rafSeq3; rafMap3[id] = fn; rafQueue.push(id); return id; };
  window.cancelAnimationFrame = function (id) { delete rafMap3[id]; };
  function drain() { var g = 0; while (rafQueue.length && g++ < 2000) { var id = rafQueue.shift(); var fn = typeof id === "function" ? id : rafMap3[id]; delete rafMap3[id]; if (fn) fn(performance.now()); } }
  var origQsa4 = document.querySelectorAll;
  function only(nodes) { document.querySelectorAll = function (sel) { return sel === "*" ? nodes : origQsa4(sel); }; }
  function restore() { document.querySelectorAll = origQsa4; }
  function passLog() { return window.__noirDumpForensics().perf.passLog; }

  // 26. A full pass chunked across frames is never restarted by ordinary triggers: new dirty work is MERGED
  //     into it (live: stripe.com started 23 full passes and completed none).
  var many = [];
  for (var m = 0; m < 60; m++) many.push(makeMockEl("DIV", "row-" + m, "Row " + m, "rgb(255, 255, 255)", 300, 20));
  var late = makeMockEl("P", "late", "Arrived mid-pass", "rgba(0, 0, 0, 0)", 200, 20); late._fg = "rgb(40, 40, 40)";
  only(many);
  var realNow = window.performance.now, fakeT = 0;
  window.performance.now = function () { fakeT += 1; return fakeT; };     // every read costs 1 ms -> forces chunking
  var startsBefore = passLog().filter(function (e) { return e.ev === "start" && e.full; }).length;
  E.repairNow();                                                          // full pass begins; continuation pending
  H.collectMutation({ type: "childList", target: mockRoot, addedNodes: [late], removedNodes: [] });
  H.runIncrementalPass([]);                                               // must merge, not restart
  var startsMid = passLog().filter(function (e) { return e.ev === "start" && e.full; }).length;
  drain();
  window.performance.now = realNow;
  var log = passLog();
  var doneAfter = log.filter(function (e) { return e.ev === "done" && e.full; });
  assert(startsMid === startsBefore + 1, "a trigger during an in-flight full pass must not start another pass (" + (startsMid - startsBefore) + " starts)");
  assert(doneAfter.length > 0, "the chunked full pass must complete");
  assert(late.attrs["data-noir-text"] === "boost", "work merged into the in-flight pass must be processed");
  assert(many[59].attrs["data-noir-surface"] === "card", "the in-flight full pass must reach its last element");
  restore();
  print("PASS 26: in-flight full pass resumes and absorbs new work (no restart starvation)");

  // 27. Translucent layers composite over what is really beneath (URL bar 38% white on 82% black glass on a
  //     WHITE section = mid grey) — not over the page canvas.
  var section = makeMockEl("SECTION", "section", "", "rgb(255, 255, 255)", 1000, 600);
  var glass = makeMockEl("DIV", "window", "", "rgba(0, 0, 0, 0.82)", 600, 400); glass.parentElement = section;
  var urlBox = makeMockEl("DIV", "url-box", "", "rgba(255, 255, 255, 0.38)", 300, 24); urlBox.parentElement = glass;
  var url = makeMockEl("SPAN", "url", "shop.example.com/checkout", "rgba(0, 0, 0, 0)", 200, 16); url._fg = "rgb(80, 97, 122)"; url.parentElement = urlBox;
  only([url]); E.repairNow(); drain();
  var trueBg = { r: 126, g: 126, b: 126 };
  var got = E.parseColor(url.style._p["--noir-enh-fg"] || "") || { r: 80, g: 97, b: 122 };
  assert(url.attrs["data-noir-text"] === "boost" && E.contrastRatio(got, trueBg) >= 4.5, "translucent stack mis-composited: " + url.style._p["--noir-enh-fg"] + " on true grey 126");
  restore();
  print("PASS 27: translucent glass/scrim layers composited over the real underlying surface");

  // 28. Light-mat overlay inking applies to text ON the mat, never to text on its own opaque card above it.
  function mkNode(tag, rect, cs) {
    var attrs = {}, node = { nodeType: 1, tagName: tag.toUpperCase(), isConnected: true, children: [], parentElement: null, firstChild: null, nextSibling: null, childElementCount: 0,
      getAttribute: function (k) { return attrs[k] !== undefined ? attrs[k] : null; }, setAttribute: function (k, v) { attrs[k] = String(v); },
      removeAttribute: function (k) { delete attrs[k]; }, hasAttribute: function (k) { return attrs[k] !== undefined; },
      getBoundingClientRect: function () { return rect; }, contains: function (o) { var c = o; while (c) { if (c === node) return true; c = c.parentElement; } return false; },
      closest: function () { return null; },
      _cs: Object.assign({ display: "block", visibility: "visible", opacity: "1", overflow: "visible", overflowX: "visible", overflowY: "visible", position: "static", backgroundColor: "rgba(0, 0, 0, 0)", borderTopWidth: "0px", borderTopStyle: "none" }, cs || {}),
      appendChild: function (ch) { ch.parentElement = node; if (node.children.length) node.children[node.children.length - 1].nextSibling = ch; else node.firstChild = ch; node.children.push(ch); node.childElementCount = node.children.length; return ch; },
      querySelectorAll: function (sel) { var out = []; (function walk(n) { for (var i = 0; i < n.children.length; i++) { var ch = n.children[i], t = ch.tagName.toLowerCase(), hit = false;
        if (sel.indexOf("data-noir-timg") !== -1 && ch.getAttribute("data-noir-timg") === "studio-gray") hit = true;
        else if (sel.indexOf("data-noir-on-light-mat") !== -1 && ch.hasAttribute("data-noir-on-light-mat")) hit = true;
        else if (sel.indexOf("button") !== -1 && (t === "button" || t === "a" || t === "svg")) hit = true;
        else if (sel.indexOf("span") !== -1 && (t === "span" || t === "p" || t === "div" || t === "li" || (sel.indexOf(t) !== -1 && /^h[1-6]$/.test(t)))) hit = true;
        if (hit) out.push(ch); walk(ch); } })(node); return out; } };
    return node;
  }
  var tile = mkNode("div", { left: 0, top: 0, right: 400, bottom: 500, width: 400, height: 500 });
  var device = mkNode("img", { left: 0, top: 0, right: 400, bottom: 500, width: 400, height: 500 });
  device.setAttribute("data-noir-timg", "studio-gray");
  var card = mkNode("div", { left: 40, top: 60, right: 360, bottom: 200, width: 320, height: 140 }, { position: "absolute", backgroundColor: "rgb(255, 255, 255)" });
  var onCard = mkNode("span", { left: 60, top: 80, right: 200, bottom: 100, width: 140, height: 20 });
  onCard.firstChild = { nodeType: 3, nodeValue: "Total $5.46", nextSibling: null };
  var onMat = mkNode("span", { left: 300, top: 440, right: 360, bottom: 470, width: 60, height: 30 }, { position: "absolute" });
  onMat.firstChild = { nodeType: 3, nodeValue: "1 / 6", nextSibling: null };
  var heading = mkNode("h3", { left: 20, top: 10, right: 380, bottom: 50, width: 360, height: 40 });
  heading.firstChild = { nodeType: 3, nodeValue: "Accept payments globally", nextSibling: null };
  card.appendChild(onCard); tile.appendChild(heading); tile.appendChild(device); tile.appendChild(card); tile.appendChild(onMat);
  E.syncLightMatOverlays(tile, { getComputedStyle: function (el) { return el._cs; } });
  assert(onMat.getAttribute("data-noir-on-light-mat") === "1", "text directly on the light mat must be inked");
  assert(onCard.getAttribute("data-noir-on-light-mat") === null, "text on its own opaque card above the mat must NOT be inked");
  assert(heading.getAttribute("data-noir-on-light-mat") === "1", "a HEADING over the light mat must be inked like any other text (stripe.com bento card title)");
  print("PASS 28: light-mat overlay inking limited to text actually on the mat");
})();

// ============================================================================
// 29. Colourful WebGL art under Core-lightened text (stripe.com hero wave under the headline): dim the canvas
//     only where LIGHT text sits on a BRIGHT cell of the bridge's luminance grid.
// ============================================================================
(function canvasDim() {
  var E = window.__noirEnhance;
  var origQsa = document.querySelectorAll, origEfp = document.elementFromPoint;
  // Bright cells only in row 1, columns 4-7 (the wave on the right); dark elsewhere.
  var grid = "22222222" + "2222cccc" + "22222222" + "22222222" + "22222222";
  var cv = makeMockEl("CANVAS", "hero-wave", "", "rgba(0, 0, 0, 0)", 800, 500);
  cv.attrs["data-noir-canvas-lum"] = grid;
  cv.getBoundingClientRect = function () { return { left: 0, top: 0, right: 800, bottom: 500, width: 800, height: 500 }; };
  var heading = makeMockEl("H1", "hero-title", "Financial infrastructure to grow your revenue", "rgba(0, 0, 0, 0)", 700, 60);
  heading.contains = function (o) { return o === heading; };
  var other = makeMockEl("P", "elsewhere", "Unrelated copy", "rgba(0, 0, 0, 0)", 300, 20);
  other.contains = function (o) { return o === other; };
  document.querySelectorAll = function (sel) {
    if (sel.indexOf("canvas[data-noir-canvas-lum]") === 0) return cv.attrs["data-noir-canvas-dim"] ? [] : [cv];
    return origQsa ? origQsa.call(document, sel) : [];
  };
  function run(textOverBright, fg) {
    delete cv.attrs["data-noir-canvas-dim"];
    heading._fg = fg; other._fg = "rgb(234, 234, 234)";
    document.elementFromPoint = function (x, y) {
      var inBright = y >= 100 && y < 200 && x >= 400;
      if (inBright) return textOverBright ? heading : cv;
      return y < 100 ? other : cv;                                   // light text over a DARK cell
    };
    E.syncCanvasDim();
    return cv.attrs["data-noir-canvas-dim"] === "1";
  }
  assert(run(true, "rgb(234, 234, 234)") === true, "light headline over the bright wave must dim the canvas");
  assert(run(false, "rgb(234, 234, 234)") === false, "light text only over DARK cells must not dim the canvas");
  assert(run(true, "rgb(17, 17, 17)") === false, "dark text over bright art is already legible: no dim");
  cv.attrs["data-noir-canvas-adapt"] = "1";
  document.querySelectorAll = function (sel) { return sel.indexOf("canvas[data-noir-canvas-lum]") === 0 ? [] : (origQsa ? origQsa.call(document, sel) : []); };
  assert(run(true, "rgb(234, 234, 234)") === false, "an inverted (pastel-adapted) canvas is already dark: never also dimmed");
  delete cv.attrs["data-noir-canvas-adapt"];
  document.querySelectorAll = origQsa; document.elementFromPoint = origEfp;
  print("PASS 29: bright WebGL art dimmed only under light text (grid-located, adapt-exclusive)");
})();

// PASS 30: Bright colorful decorative transparent PNG (zero dark pixels) must NOT get studio-gray mat
(function () {
  var decPx = new Uint8ClampedArray(64 * 32 * 4);
  for (var y = 4; y < 28; y++) {
    for (var x = 16; x < 60; x++) {
      var idx = (y * 64 + x) * 4;
      decPx[idx] = 196; decPx[idx + 1] = 88; decPx[idx + 2] = 245; decPx[idx + 3] = 255; // bright magenta/purple
    }
  }
  assert(window.__noirEnhance.classifyPixelsByClusters(decPx, 64, 32, false, 320, 220, false) === "opaque", "bright colorful decorative transparent PNG must stay opaque/unmatted");
  print("PASS 30: bright colorful decorative transparent PNG stays unmatted (zero false studio-gray)");
})();

// PASS 31 & 32: Wide text straddling black + mat NOT inked; white SVG wordmark on cover-fit photo NOT inverted to black
(function () {
  var mRect = { left: 200, top: 0, width: 300, height: 240, right: 500, bottom: 240 };
  var card = { nodeType: 1, tagName: "DIV", isConnected: true, parentElement: null, getBoundingClientRect: function () { return { left: 0, top: 0, width: 500, height: 240, right: 500, bottom: 240 }; } };
  var matImg = { nodeType: 1, tagName: "IMG", isConnected: true, parentElement: card, attrs: { "data-noir-timg": "studio-gray" }, _fit: "cover",
    getAttribute: function (k) { return this.attrs[k] || null; }, setAttribute: function (k, v) { this.attrs[k] = v; }, removeAttribute: function (k) { delete this.attrs[k]; }, hasAttribute: function (k) { return k in this.attrs; },
    getBoundingClientRect: function () { return mRect; } };
  var straddleP = { nodeType: 1, tagName: "P", isConnected: true, parentElement: card, childElementCount: 0, firstChild: { nodeType: 3, nodeValue: "Straddling black and mat", nextSibling: null }, attrs: {}, _bg: "rgba(0,0,0,0)",
    getAttribute: function (k) { return this.attrs[k] || null; }, setAttribute: function (k, v) { this.attrs[k] = v; }, removeAttribute: function (k) { delete this.attrs[k]; }, hasAttribute: function (k) { return k in this.attrs; },
    getBoundingClientRect: function () { return { left: 50, top: 40, width: 300, height: 40, right: 350, bottom: 80 }; }, querySelectorAll: function () { return []; } };
  var whitePath = { nodeType: 1, tagName: "path", _fill: "rgb(255, 255, 255)", closest: function () { return null; }, getAttribute: function (k) { return k === "fill" ? "#ffffff" : null; } };
  var whiteLogoSvg = { nodeType: 1, tagName: "SVG", isConnected: true, parentElement: card, attrs: {}, _fill: "rgb(0, 0, 0)", _color: "rgb(255, 255, 255)",
    getAttribute: function (k) { return this.attrs[k] || null; }, setAttribute: function (k, v) { this.attrs[k] = v; }, removeAttribute: function (k) { delete this.attrs[k]; }, hasAttribute: function (k) { return k in this.attrs; },
    getBoundingClientRect: function () { return { left: 240, top: 20, width: 100, height: 28, right: 340, bottom: 48 }; },
    querySelectorAll: function () { return [whitePath]; } };
  card.querySelectorAll = function (sel) { return sel.indexOf("svg") !== -1 ? [whiteLogoSvg] : [straddleP]; };
  var root = { querySelectorAll: function (sel) {
    if (sel.indexOf("data-noir-timg") !== -1) return [matImg];
    if (sel.indexOf("data-noir-on-light-mat") !== -1) return [straddleP, whiteLogoSvg].filter(function (x) { return x.hasAttribute("data-noir-on-light-mat"); });
    return [];
  } };
  var win = { innerHeight: 900, getComputedStyle: function (el) {
    return { display: "block", visibility: "visible", opacity: "1", objectFit: el._fit || "fill", backgroundColor: el._bg || "rgba(0,0,0,0)", fill: el._fill || "none", stroke: "none", color: el._color || "rgb(255,255,255)", position: "relative", borderTopWidth: "0px", borderTopStyle: "none" };
  } };
  window.__noirEnhance.syncLightMatOverlays(root, win);
  assert(!straddleP.hasAttribute("data-noir-on-light-mat"), "wide <p> straddling #000 black + mat must NOT be inked #111");
  assert(!whiteLogoSvg.hasAttribute("data-noir-on-light-mat"), "white SVG wordmark over cover-fit editorial photo must NOT be inverted to black");
  print("PASS 31-32: straddling text & white SVG wordmarks on photo cards protected from false inking");
})();

// PASS 33: CSS contract for dark-plate badge halo, watermark dimming, and selective gradient-only input reset (preserving url() search icons)
(function () {
  var st = document.querySelector("style[data-noir-enhance]");
  assert(st && st.textContent.indexOf('[data-noir-input-transparent="1"]:not([data-noir-fade-mask="1"]) { background-image: none !important; }') === -1, "input-transparent must NOT blanket-strip url() search icons via background-image: none");
  assert(st && st.textContent.indexOf('[data-noir-svg-badge="1"]') !== -1, "dark-plate SVG badge halo rule must be emitted");
  assert(st && st.textContent.indexOf('svg[data-noir-svg-watermark="1"] { opacity: 0.16 !important; }') !== -1, "giant decorative SVG watermark dimming rule must be emitted");
  var shell = makeMockEl("DIV", "search-pill", "", "rgb(48, 49, 52)", 420, 48);
  shell._rad = "24px";
  var gradInput = makeMockEl("INPUT", "search-grad", "", "rgb(13, 13, 13)", 320, 34);
  gradInput.parentElement = shell; gradInput._rad = "0px"; gradInput._bgImg = "linear-gradient(to bottom, #ffffff, #f3f4f6)";
  var iconInput = makeMockEl("INPUT", "search-icon", "", "rgb(13, 13, 13)", 320, 34);
  iconInput.parentElement = shell; iconInput._rad = "0px"; iconInput._bgImg = 'url("data:image/svg+xml,%3Csvg%3E%3C/svg%3E")';
  var origQsa33 = document.querySelectorAll, origRaf33 = window.requestAnimationFrame;
  document.querySelectorAll = function (sel) { return sel === "*" ? [shell, gradInput, iconInput] : origQsa33(sel); };
  rafQueue = [];
  window.requestAnimationFrame = function (fn) { rafQueue.push(fn); return rafQueue.length; };
  window.__noirEnhance.repairNow();
  while (rafQueue.length) { var item = rafQueue.shift(); if (typeof item === "function") item(); }
  document.querySelectorAll = origQsa33;
  window.requestAnimationFrame = origRaf33;
  assert(gradInput.attrs["data-noir-input-transparent"] === "1" && gradInput.attrs["data-noir-bg-grad"] === "1", "nested pill input with CSS gradient must get data-noir-bg-grad=1");
  assert(iconInput.attrs["data-noir-input-transparent"] === "1" && !iconInput.attrs["data-noir-bg-grad"], "nested pill input with url() search icon must NOT get data-noir-bg-grad=1");
  print("PASS 33: selective gradient-only input reset (url() icon preserved), dark-plate SVG badge & watermark CSS verified");
})();

// PASS 34-39: r7 regressions (old.reddit sprite/dropdown, Stripe decorative art, hero mask/bg logos, canvas re-check, teardown verdict reset, h4-h6 dark navy)
(function () {
  var st = document.querySelector("style[data-noir-enhance]");
  assert(st && st.textContent.indexOf('[data-noir-sprite-btn="1"]') !== -1, "sprite button reset CSS rule must be emitted");
  assert(st && st.textContent.indexOf('[data-noir-sprite-cap="1"]') !== -1, "sprite cap reset CSS rule must be emitted");

  // PASS 34A: Small UI dropdown with droparrowgray.gif no-repeat must NOT trigger rasterBehind()
  var dd = makeMockEl("SPAN", "selected title", "", "rgba(0, 0, 0, 0)", 110, 18);
  dd._bgImg = 'url("https://www.redditstatic.com/droparrowgray.gif")';
  dd._bgRep = "no-repeat";
  dd.getClientRects = function () { return [{ left: 10, top: 2, width: 110, height: 18, right: 120, bottom: 20 }]; };
  assert(window.__noirDevHooks.rasterBehind(dd) === false, "small UI dropdown with droparrowgray.gif must NOT match isPhotoUrlBackground");

  // PASS 34B: Compact legacy sprite button (repeat-x + negative sprite offset) gets data-noir-sprite-btn="1" and empty cap child gets data-noir-sprite-cap="1"
  var sbBtn = makeMockEl("DIV", "morelink", "", "rgb(0, 0, 0)", 290, 29);
  sbBtn._bgImg = 'url("https://www.redditstatic.com/sprite-reddit.png")';
  sbBtn._bgRep = "repeat-x";
  sbBtn._bgPos = "0px -278px";
  sbBtn.textContent = "Submit a new link";
  sbBtn.firstChild = { nodeType: 3, nodeValue: "Submit a new link", nextSibling: null };
  var sbCap = makeMockEl("DIV", "nub", "", "rgb(0, 0, 0)", 24, 29);
  sbCap._bgImg = 'url("https://www.redditstatic.com/sprite-reddit.png")';
  sbCap._bgRep = "no-repeat";
  sbCap._bgPos = "0px -247px";
  sbCap.parentElement = sbBtn;
  sbBtn.children = [sbCap];

  // PASS 36: Wide CSS mask-image hero logo (420x64) gets data-noir-mask-invert="1"
  var maskLogo = makeMockEl("H1", "hero-logo", "", "rgb(17, 17, 17)", 420, 64);
  maskLogo._mask = 'url("/v/apple-vision-pro/logo.png")';
  var vhSpan = makeMockEl("SPAN", "visuallyhidden", "", "rgba(0,0,0,0)", 1, 1);
  vhSpan.textContent = "Apple Vision Pro";
  maskLogo.children = [vhSpan];
  maskLogo.textContent = "Apple Vision Pro";

  // PASS 39: h4 dark navy (#0a2540) heading on #000 gets boosted
  var navyH4 = makeMockEl("H4", "Copy__title", "", "rgba(0, 0, 0, 0)", 320, 28);
  navyH4._fg = "rgb(10, 37, 64)";
  navyH4.textContent = "Professional services.";
  navyH4.firstChild = { nodeType: 3, nodeValue: "Professional services.", nextSibling: null };

  var origQsa34 = document.querySelectorAll, origRaf34 = window.requestAnimationFrame, origGcs34 = window.getComputedStyle;
  window.getComputedStyle = function (el) {
    var base = origGcs34(el);
    if (el && el._bgRep) base.backgroundRepeat = el._bgRep;
    if (el && el._bgPos) base.backgroundPosition = el._bgPos;
    if (el && el._mask) base.webkitMaskImage = el._mask;
    return base;
  };
  document.querySelectorAll = function (sel) {
    if (sel === "*") return [sbBtn, sbCap, maskLogo, navyH4];
    if (sel.indexOf("h4") !== -1) return [sbBtn, sbCap, maskLogo, navyH4];
    return origQsa34(sel);
  };
  rafQueue = [];
  window.requestAnimationFrame = function (fn) { rafQueue.push(fn); return rafQueue.length; };
  window.__noirEnhance.repairNow();
  while (rafQueue.length) { var it34 = rafQueue.shift(); if (typeof it34 === "function") it34(); }
  document.querySelectorAll = origQsa34;
  window.requestAnimationFrame = origRaf34;
  window.getComputedStyle = origGcs34;
  assert(sbBtn.attrs["data-noir-sprite-btn"] === "1", "legacy sprite button must get data-noir-sprite-btn=1");
  assert(sbCap.attrs["data-noir-sprite-cap"] === "1", "empty sprite button cap child must get data-noir-sprite-cap=1");
  assert(maskLogo.attrs["data-noir-mask-invert"] === "1", "wide dark mask-image hero logo with visuallyhidden span must get data-noir-mask-invert=1");
  assert(navyH4.attrs["data-noir-text"] === "boost", "h4 dark navy #0a2540 heading on #000 must be boosted");
  print("PASS 34, 36, 39: old.reddit dropdown/sprite buttons, hero mask logo & dark-navy h4 verified");

  // PASS 35: Vibrant purple-pink transparent graphic with 7% dark shadow stays opaque/unmatted when !maybeCutout
  var vibPx = new Uint8ClampedArray(64 * 32 * 4);
  for (var py = 0; py < 32; py++) {
    for (var px = 0; px < 64; px++) {
      var o = (py * 64 + px) * 4;
      if (px >= 12 && px < 52 && py >= 4 && py < 28) {
        if (px < 15) { vibPx[o] = 28; vibPx[o + 1] = 18; vibPx[o + 2] = 44; vibPx[o + 3] = 255; } // subtle dark purple shadow (~7%)
        else { vibPx[o] = 172; vibPx[o + 1] = 88; vibPx[o + 2] = 248; vibPx[o + 3] = 255; }        // vibrant purple-pink
      }
    }
  }
  assert(window.__noirEnhance.classifyPixelsByClusters(vibPx, 64, 32, false, 340, 220, false) === "opaque", "vibrant purple-pink non-product graphic with minor dark shadow must stay opaque/unmatted");
  print("PASS 35: vibrant colorful non-product graphic with dark shadow stays unmatted");

  // PASS 38: teardown() resets rasterInkVerdict so dynamic Re-Enable Now never leaves stale black-on-black ink
  window.__noirEnhance.teardown();
  assert(window.__noirDevHooks.rasterVerdict(dd) === "unset", "teardown() must reset rasterInkVerdict WeakMap");
  window.__noirEnhance.repairNow();
  print("PASS 38: teardown() resets rasterInkVerdict/authorDarkCache cleanly for dynamic Re-Enable Now");
})();

// Guard: the per-element try/catch in processElementChunks must never be hiding a real bug.
var swallowed = window.__noirDumpForensics().perf.elementErrors || 0;
assert(swallowed === 0, swallowed + " element plan exception(s) were swallowed: " + JSON.stringify(window.__noirDumpForensics().perf.passLog.filter(function (e) { return e.ev === "elementError"; }).slice(0, 2)));
print("PASS 24: zero swallowed per-element exceptions across the whole suite");
print("ALL V3 TIER-1 JSC TESTS PASSED");
