/* Noir r16 JSC unit suite — the pure decision model of noir-enhance v4 plus its lifecycle contract.
 * Geometry, painting, IntersectionObserver regions and pixels-on-screen are verified in real WebKit (test_webkit gates +
 * tools/bench/general_probe.js); this suite pins what is deterministic without a renderer:
 *   colour parsing / WCAG maths, the continuous pixel classifier, the verdict policy (sibling groups, motion, all
 *   7 user modes), preference normalisation, and the Core lifecycle bridge (enable/disable/reload/destroy/teardown).
 * Usage: jsc run_jsc_v4_tests.js -- <build dir>   (loads the UNSTRIPPED noir-enhance.js)
 */
var BUILD = arguments[0];
var passes = 0;
function assert(cond, msg) { if (!cond) throw new Error("ASSERT FAILED: " + msg); }
function pass(msg) { passes++; print("PASS " + passes + ": " + msg); }

// ---- 1. SafariExtensionViewUserScript multi-listener (popup + diag bar share one channel) ----
load(BUILD + "/SafariExtensionViewUserScript.js");
var calls = [];
safari.self.addEventListener("message", function (e) { calls.push("popup:" + e.name); });
safari.self.addEventListener("message", function (e) { calls.push("diag:" + e.name); });
safari.self._eventListeners.get("message")({ name: "ping" });
assert(calls.length === 2, "SafariExtensionViewUserScript multi-listener failed");
pass("SafariExtensionViewUserScript multi-listener");

// ---- Minimal browser environment ----
var rafQueue = [], timers = [];
function mkStyle() { return { _p: {}, setProperty: function (k, v) { this._p[k] = v; }, removeProperty: function (k) { delete this._p[k]; }, getPropertyValue: function (k) { return this._p[k] || ""; } }; }
function mkEl(tag) {
  var el = {
    tagName: String(tag).toUpperCase(), nodeName: String(tag).toUpperCase(), nodeType: 1, isConnected: true, attrs: {}, children: [], childNodes: [],
    className: "", textContent: "", style: mkStyle(), parentNode: null, parentElement: null, firstElementChild: null, nextElementSibling: null,
    childElementCount: 0, sheet: { disabled: false, cssRules: [] }, disabled: false,
    getAttribute: function (k) { return k in this.attrs ? this.attrs[k] : null; },
    setAttribute: function (k, v) { this.attrs[k] = String(v); },
    removeAttribute: function (k) { delete this.attrs[k]; },
    hasAttribute: function (k) { return k in this.attrs; },
    appendChild: function (n) { n.parentNode = this; n.parentElement = this; this.children.push(n); this.childNodes.push(n); this.childElementCount = this.children.length; this.firstElementChild = this.children[0]; return n; },
    insertBefore: function (n) { return this.appendChild(n); },
    removeChild: function (n) { var i = this.children.indexOf(n); if (i >= 0) this.children.splice(i, 1); n.parentNode = null; return n; },
    remove: function () { if (this.parentNode) this.parentNode.removeChild(this); },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    getElementsByTagName: function () { return []; },
    getBoundingClientRect: function () { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }; },
    addEventListener: function () {}, removeEventListener: function () {},
    contains: function () { return false; },
    matches: function () { return false; }, closest: function () { return null; },
    classList: { contains: function () { return false; }, add: function () {}, remove: function () {} },
    attachShadow: function () { return mkEl("#shadow"); }
  };
  return el;
}
var htmlEl = mkEl("html"), headEl = mkEl("head"), bodyEl = mkEl("body");
htmlEl.appendChild(headEl); htmlEl.appendChild(bodyEl);
var coreSheet = mkEl("style"); coreSheet.textContent = ":root{--noir-base-bg:#000000;--noir-base-text:#e8e8e8}"; coreSheet.classList = { contains: function (c) { return c === "noir"; } };
var docListeners = {};
var document = {
  nodeType: 9, readyState: "complete", visibilityState: "visible", hidden: false,
  documentElement: htmlEl, head: headEl, body: bodyEl,
  createElement: function (t) { return mkEl(t); },
  createTextNode: function (t) { return { nodeType: 3, nodeValue: t, textContent: t }; },
  querySelector: function (sel) { if (sel.indexOf("data-noir-enhance") !== -1) { for (var i = 0; i < headEl.children.length; i++) if (headEl.children[i].attrs["data-noir-enhance"] !== undefined) return headEl.children[i]; } return null; },
  querySelectorAll: function (sel) {
    if (sel === "style.noir") return [coreSheet];
    if (sel.indexOf("data-noir-enhance") !== -1) return headEl.children.filter(function (n) { return n.attrs["data-noir-enhance"] !== undefined; });
    return [];
  },
  getElementById: function () { return null; },
  getElementsByTagName: function () { return []; },
  elementsFromPoint: function () { return []; },
  getAnimations: function () { return []; },
  addEventListener: function (t, f) { (docListeners[t] = docListeners[t] || []).push(f); },
  removeEventListener: function () {},
  dispatchEvent: function () { return true; },
  adoptedStyleSheets: []
};
var window = this;
window.window = window; window.self = window; window.top = window; window.parent = window; window.document = document;
document.defaultView = window;
window.location = { hostname: "www.example.com", pathname: "/", search: "", href: "https://www.example.com/" };
window.innerWidth = 1280; window.innerHeight = 800; window.devicePixelRatio = 2;
window.addEventListener = function () {}; window.removeEventListener = function () {}; window.dispatchEvent = function () { return true; };
window.matchMedia = function () { return { matches: false, addEventListener: function () {}, removeEventListener: function () {} }; };
window.getComputedStyle = function (el) {
  var bg = el === htmlEl || el === bodyEl ? "rgb(0, 0, 0)" : "rgba(0, 0, 0, 0)";
  return { display: "block", visibility: "visible", opacity: "1", backgroundColor: bg, backgroundImage: "none", color: "rgb(232, 232, 232)",
    position: "static", transform: "none", rotate: "none", animationName: "none", animationIterationCount: "1", filter: "none", mixBlendMode: "normal",
    getPropertyValue: function (k) { if (k === "--noir-base-bg") return "#000000"; if (k === "--noir-base-text") return "#e8e8e8"; return ""; } };
};
window.requestAnimationFrame = function (f) { rafQueue.push(f); return rafQueue.length; };
window.cancelAnimationFrame = function () {};
window.setTimeout = function (f) { timers.push(f); return timers.length; };
window.clearTimeout = function () {};
window.setInterval = function () { return 1; }; window.clearInterval = function () {};
window.performance = { now: (function () { var t = 0; return function () { return (t += 0.01); }; })() };
window.MutationObserver = function () { this.observe = function () {}; this.disconnect = function () {}; this.takeRecords = function () { return []; }; };
window.IntersectionObserver = function () { this.observe = function () {}; this.unobserve = function () {}; this.disconnect = function () {}; };
window.Element = function () {}; window.Element.prototype = { attachShadow: function () {} };
window.ShadowRoot = function () {};
window.sessionStorage = { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} };
window.localStorage = window.sessionStorage;
var requestAnimationFrame = window.requestAnimationFrame, setTimeout = window.setTimeout;
function drain() {
  for (var guard = 0; guard < 400 && (rafQueue.length || timers.length); guard++) {
    var q = rafQueue.splice(0), t = timers.splice(0);
    q.forEach(function (f) { try { f(window.performance.now()); } catch (e) { throw e; } });
    t.forEach(function (f) { if (typeof f === "function") f(); });
  }
}

load(BUILD + "/noir-prepaint.built.js");
load(BUILD + "/noir-enhance.js");
var E = window.__noirEnhance;
assert(E && typeof E.repairNow === "function", "noir-enhance failed to initialise");

// ---- 2. Colour parsing (modern CSS colour spaces) + WCAG maths ----
assert(E.parseColor("lab(54 80 67)").r > 180, "lab()");
assert(E.parseColor("light-dark(#fff, #111)").r === 17, "light-dark() picks the dark branch");
assert(E.parseColor("color-mix(in srgb, #fff 50%, #000 50%)").r >= 127, "color-mix()");
assert(E.parseColor("oklch(0.7 0.1 200)") && E.parseColor("oklch(0.7 0.1 200)").g > 120, "oklch()");
assert(Math.abs(E.contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }) - 21) < 0.01, "contrastRatio black/white = 21");
assert(E.normalizeHost("WWW.Example.com") === "example.com", "normalizeHost");
pass("colour spaces (lab, oklch, light-dark, color-mix) + WCAG contrast");

// ---- 3. Continuous pixel classifier: dark ink on a transparent canvas whose backdrop flipped white -> black ----
var W = 64, H = 32, WHITE = { r: 255, g: 255, b: 255 }, BLACK = { r: 0, g: 0, b: 0 };
function buf(fn) { var b = new Uint8ClampedArray(W * H * 4); for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) fn(b, (y * W + x) * 4, x, y); return b; }
function px(b, i, r, g, bl, a) { b[i] = r; b[i + 1] = g; b[i + 2] = bl; b[i + 3] = a === undefined ? 255 : a; }
function kind(b, motion) { return E.classifyImage(E.classifyImagePixels(b, W, H, BLACK, WHITE), !!motion); }
// Ink share from 1 % to 90 %: every dark monochrome mark gets the SAME verdict (no 40 % cliff).
[0.01, 0.03, 0.08, 0.2, 0.4, 0.6, 0.9].forEach(function (share) {
  var cols = Math.max(1, Math.round(share * W));
  var b = buf(function (b, i, x, y) { if (x < cols && y > 2 && y < 29) px(b, i, 17, 17, 17); });
  assert(kind(b) === "invert", "dark mono ink at " + share * 100 + "% must invert, got " + kind(b));
});
// Hairline strokes (thin wordmark) at 5 % coverage.
assert(kind(buf(function (b, i, x, y) { if (y === 4 || y === 27 || x === 3 || x === 60) px(b, i, 26, 26, 26); })) === "invert", "thin-stroke logo inverts");
// Dark text + small accent (< 12 % chromatic ink) still inverts.
assert(kind(buf(function (b, i, x, y) { if (y > 8 && y < 24) { if (x < 50) px(b, i, 17, 17, 17); else if (x > 59) px(b, i, 245, 160, 0); } })) === "invert", "dark logo with small accent inverts");
// Colourful mark + dark text: inverting would wreck brand colours -> author plate.
assert(kind(buf(function (b, i, x, y) { if (y > 4 && y < 28) { if (x < 20) px(b, i, 228, 0, 43); else if (x < 34) px(b, i, 0, 87, 184); else px(b, i, 17, 17, 17); } })) === "plate", "colourful logo + dark text plates");
// White ink (already readable on black): untouched.
assert(kind(buf(function (b, i, x, y) { if (y > 8 && y < 24 && x > 4 && x < 60) px(b, i, 255, 255, 255); })) === "none-light", "white logo untouched");
// Mid-tone art that stays readable on both backdrops: untouched (never boxed).
assert(kind(buf(function (b, i, x, y) { if (y > 4 && y < 28) px(b, i, 230, 140, 30); })) === "none-light", "saturated orange art untouched");
// Opaque photograph: never touched.
assert(kind(buf(function (b, i, x, y) { px(b, i, 120 + (x % 30), 140, 160 - (y % 20)); })) === "none-light", "opaque photo untouched");
// Opaque white-backed spinner GIF: inverted only when it moves.
var whiteSquareArc = buf(function (b, i, x, y) { var dx = x - 32, dy = (y - 16) * 2, d = Math.sqrt(dx * dx + dy * dy); if (d > 20 && d < 26 && x < 50) px(b, i, 51, 51, 51); else px(b, i, 255, 255, 255); });
assert(kind(whiteSquareArc, true) === "invert", "moving white-backed spinner inverts");
assert(kind(whiteSquareArc, false) === "none-light", "static white-backed image untouched");
// Tainted (cross-origin) pixels: unknown when static (resolved by group / plate), never a box when moving.
assert(E.classifyImage({ tainted: true }, false) === "unknown", "tainted static -> unknown");
assert(E.classifyImage({ tainted: true }, true) === "none", "tainted moving -> none");
// Colourful moving art never gets a plate.
assert(kind(buf(function (b, i, x, y) { if (y > 4 && y < 28) { if (x < 32) px(b, i, 228, 0, 43); else px(b, i, 17, 17, 17); } }), true) === "none", "moving colourful art never plated");
// Gray theme (#494D4A): dark ink is at ~2:1 (not gone, but far below the author's 18:1) -> inverted.
var GRAY = { r: 73, g: 77, b: 74 };
var darkBars = buf(function (b, i, x, y) { if (x < 20 && y > 2 && y < 29) px(b, i, 21, 21, 21); });
assert(E.classifyImage(E.classifyImagePixels(darkBars, W, H, GRAY, WHITE), false) === "invert", "dark ink on Gray inverts");
var blueMark = buf(function (b, i, x, y) { if (x < 30 && y > 2 && y < 29) px(b, i, 0, 87, 184); });
assert(E.classifyImage(E.classifyImagePixels(blueMark, W, H, GRAY, WHITE), false) === "plate", "blue ink at 1.3:1 on Gray is lost -> author plate");
assert(E.classifyImage(E.classifyImagePixels(blueMark, W, H, BLACK, WHITE), false) === "none-light", "blue ink at 3.1:1 on Black stays unboxed (chromatic ink keeps the strict cut)");
// Light translucent glass (UI screenshot panels drawn for a white card) drifts to mid-grey over black -> author plate;
// a dark translucent soft shadow (product shot) does not count as drift; a moving one is never boxed.
var glass = buf(function (b, i, x, y) { if (x < 16 || x > 47 || y < 8 || y > 23) px(b, i, 235, 239, 244, 184); else px(b, i, 255, 255, 255); });
assert(kind(glass) === "plate", "light translucent glass -> plate, got " + kind(glass));
assert(kind(glass, true) !== "plate", "moving glass is never boxed");
var shadow = buf(function (b, i, x, y) { if (x < 16 || x > 47 || y < 8 || y > 23) px(b, i, 0, 0, 0, 60); else px(b, i, 230, 120, 40); });
assert(kind(shadow) !== "plate", "dark translucent shadow around a colour product is not drift, got " + kind(shadow));
pass("pixel classifier: 1-90 % ink invert uniformly, thin strokes, accents, colour -> plate, light glass -> plate, opaque/white untouched, motion");

// ---- 4. Verdict policy: one verdict per visual group, monotonic, nothing boxed behind motion ----
var R = E.resolveTimg;
assert(R("invert", null, false, "smart") === "invert", "solo invert");
assert(R("plate", null, false, "smart") === "plate", "solo plate");
assert(R("none-light", null, false, "smart") === null, "readable never touched");
assert(R("unknown", null, false, "smart") === "plate", "cross-origin solo static -> author plate (legible whatever the ink)");
assert(R("unknown", { level: 1, readable: true, size: 6 }, false, "smart") === "invert", "cross-origin follows its readable group (invert)");
assert(R("unknown", { level: 0, readable: true, size: 6 }, false, "smart") === null, "cross-origin in a readable-light group stays untouched");
assert(R("invert", { level: 2, readable: true, size: 6 }, false, "smart") === "plate", "group escalated to plate: every member plates");
assert(R("none", { level: 1, readable: true, size: 6 }, false, "smart") === "invert", "faint member follows its inverted siblings");
assert(R("none-light", { level: 1, readable: true, size: 6 }, false, "smart") === null, "white-ink member never inverted by its group");
assert(R("plate", null, true, "smart") === null, "no plate behind motion");
assert(R("unknown", null, true, "smart") === null, "no plate behind unknown motion");
assert(R("invert", null, true, "smart") === "invert", "moving dark spinner inverts (no box)");
pass("verdict policy: groups monotonic & consistent, cross-origin -> plate/group, motion never boxed");

// ---- 5. All 7 user modes ----
assert(R("invert", null, false, "original") === null && R("plate", null, false, "original") === null, "original = untouched");
assert(R("invert", null, false, "halo") === "halo" && R("plate", null, false, "halo") === "halo", "halo");
assert(R("invert", null, false, "neutral-pad") === "invert" && R("plate", null, false, "neutral-pad") === "neutral-pad", "neutral-pad");
["studio-gray", "light-pill", "white-mat"].forEach(function (m) {
  assert(R("invert", null, false, m) === m && R("plate", null, false, m) === m, m + " mats static ink");
  assert(R("invert", null, true, m) === "invert" && R("plate", null, true, m) === null, m + " never mats motion");
  assert(R("none-light", null, false, m) === null, m + " never mats readable ink (SpeculativeMats = 0)");
});
assert(E.getTransparentMode() === "smart", "default mode smart");
["smart", "studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original"].forEach(function (m) {
  E.setTransparentMode(m, "site"); assert(E.getTransparentMode() === m, "switch to " + m);
});
assert(E.getPrefs().perSite["example.com"] === "original", "per-site pref keyed by normalised host");
E.setTransparentMode("muted", "default"); assert(E.getPrefs().defaultMode === "studio-gray", "legacy muted -> studio-gray");
E.setTransparentMode("smart", "site");
pass("7 transparent-image modes + legacy migration + per-site prefs");

// ---- 6. Core lifecycle bridge (Patch 8) + zero-gap handoff + teardown ----
var L = window.__noirCoreLifecycle;
assert(L && typeof L.onState === "function" && typeof L.onStylesUpdated === "function" && typeof L.onSubContainer === "function", "__noirCoreLifecycle API");
window.__noirCoreState = { active: true };
L.onState("enable"); drain();
assert(E.isActive() === true, "enable activates");
assert(headEl.children.some(function (n) { return n.attrs["data-noir-enhance"] !== undefined; }) || document.querySelector("style[data-noir-enhance]"), "enhance sheet injected on enable");
L.onState("disable");
assert(E.isActive() === false, "disable tears down");
window.__noirCoreState = { active: true };
L.onState("enable"); drain(); L.onState("reload"); drain();
assert(E.isActive() === true, "reload keeps active");
L.onStylesUpdated(); drain();
assert(E.isActive() === true, "onStylesUpdated keeps active");
L.onState("destroy");
assert(E.isActive() === false, "destroy tears down");
assert(!headEl.children.some(function (n) { return n.attrs["data-noir-enhance"] !== undefined && n.parentNode; }), "teardown removes the enhance sheet");
window.__noirCoreState = { active: true };
L.onState("enable"); drain();
E.teardown();
assert(E.isActive() === false, "explicit teardown");
pass("Core lifecycle enable/disable/reload/onStylesUpdated/destroy + teardown");

print("ALL " + passes + " JSC v4 SUITES PASSED");
