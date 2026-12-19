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
  createElementNS: function (ns, t) { var e = mkEl(t); e.localName = t; return e; },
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
// Shaded black/gray sunglasses cutout (black frame + gray lenses + silver hinges/highlights) -> none-light (clean on OLED black, never plated or inverted).
var blackSunglasses = buf(function (b, i, x, y) {
  if (y >= 8 && y <= 22 && x >= 8 && x <= 56) {
    if (((x >= 12 && x <= 26) || (x >= 38 && x <= 52)) && y >= 11 && y <= 20) px(b, i, 70, 70, 70, 220);
    else if ((x === 14 && y === 10) || (x === 40 && y === 10) || ((x === 9 || x === 55) && y === 12)) px(b, i, 210, 210, 210, 255);
    else px(b, i, 18, 18, 18, 255);
  }
});
assert(kind(blackSunglasses) === "stage", "shaded black sunglasses cutout must be staged on black (r10), got " + kind(blackSunglasses));
// Dark tortoiseshell + dark green lens sunglasses cutout -> stage (r10: kept on OLED black with a rim light, never plated or inverted).
var tortoiseSunglasses = buf(function (b, i, x, y) {
  if (y >= 8 && y <= 22 && x >= 8 && x <= 56) {
    if (((x >= 12 && x <= 26) || (x >= 38 && x <= 52)) && y >= 11 && y <= 20) px(b, i, 53, 66, 41, 230);
    else if ((x + y) % 5 === 0) px(b, i, 135, 78, 32, 255);
    else px(b, i, 38, 24, 15, 255);
  }
});
assert(kind(tortoiseSunglasses) === "stage", "dark tortoiseshell sunglasses cutout must be staged on black (r10), got " + kind(tortoiseSunglasses));
// Dark navy glasses cutout with rim highlight + tinted lens -> stage (r10).
var navyGlasses = buf(function (b, i, x, y) {
  if (y >= 8 && y <= 22 && x >= 8 && x <= 56) {
    if (y === 10) px(b, i, 160, 175, 200, 255);
    else if (((x >= 12 && x <= 26) || (x >= 38 && x <= 52)) && y >= 12 && y <= 20) px(b, i, 55, 70, 95, 220);
    else px(b, i, 18, 28, 72, 255);
  }
});
assert(kind(navyGlasses) === "stage", "dark navy glasses cutout must be staged on black (r10), got " + kind(navyGlasses));
// Flat 2-color thin-stroke brand logo (only 2 luminance levels) must still plate rather than being mistaken for shaded.
var thin2ColorLogo = buf(function (b, i, x, y) {
  if (y >= 6 && y <= 24) {
    if (x >= 4 && x <= 18) px(b, i, 240, 110, 0, 255);
    else if (x >= 24 && x <= 58 && (y === 8 || y === 9 || y === 15 || y === 22)) px(b, i, 17, 17, 17, 255);
  }
});
assert(kind(thin2ColorLogo) === "plate", "flat 2-color thin logo must still plate, got " + kind(thin2ColorLogo));
pass("pixel classifier: 1-90 % ink invert uniformly, thin strokes, accents, colour -> plate, shaded/tortoise/navy product cutouts -> stage, light glass -> plate, opaque/white untouched, motion");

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

// ---- 7. Thin single-hue dark-navy ring vs bright red ring vs two-color thin logo ----
function ring(r, g, b) {
  var d = new Uint8ClampedArray(48 * 48 * 4);
  for (var y = 0; y < 48; y++) for (var x = 0; x < 48; x++) {
    var dist = Math.hypot(x - 23.5, y - 23.5);
    if (dist >= 18 && dist <= 20.5) {
      var i = (y * 48 + x) * 4;
      d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255;
    }
  }
  return d;
}
var navyRingStats = E.classifyImagePixels(ring(27, 42, 88), 48, 48, BLACK, WHITE);
assert(navyRingStats.sparseStroke === true && navyRingStats.singleHue === true, "navy ring should be sparseStroke + singleHue");
assert(E.classifyImage(navyRingStats, false) === "invert", "thin dark-navy ring must invert instead of getting #ffffff plate");
var redRingStats = E.classifyImagePixels(ring(231, 25, 33), 48, 48, BLACK, WHITE);
assert(E.classifyImage(redRingStats, false) === "none-light", "bright red alert ring stays clean on OLED black");
var twoColorThin = ring(27, 42, 88);
for (var ty = 12; ty < 16; ty++) for (var tx = 16; tx < 32; tx++) {
  var ti = (ty * 48 + tx) * 4;
  twoColorThin[ti] = 20; twoColorThin[ti + 1] = 20; twoColorThin[ti + 2] = 20; twoColorThin[ti + 3] = 255;
}
assert(E.classifyImage(E.classifyImagePixels(twoColorThin, 48, 48, BLACK, WHITE), false) === "plate", "two-color thin logo with dark ink still plates");
pass("thin dark-navy ring -> invert, red alert ring -> none-light, two-color thin logo -> plate");

// ---- 8. SPA navigation (__noir_spa_nav) & prepaint/main-bridge invariants ----
assert(E.isActive() === false, "starts inactive after teardown");
window.__noirCoreState = { active: true };
(docListeners["__noir_spa_nav"] || []).forEach(function (fn) { fn({ type: "__noir_spa_nav" }); });
drain();
assert(E.isActive() === true, "__noir_spa_nav activates Noir even when previously inactive");
E.teardown();
if (typeof read === "function") {
  var ppSrc = read(BUILD + "/noir-prepaint.js");
  assert(ppSrc.indexOf("__noirHostDisabled") === -1, "noir-prepaint.js must never read/write __noirHostDisabled");
  assert(ppSrc.indexOf("pageshow") !== -1, "noir-prepaint.js must register bfcache pageshow handler");
  var mbSrc = read(BUILD + "/noir-main-bridge.js");
  assert(mbSrc.indexOf("__noir_spa_nav") !== -1 && mbSrc.indexOf("pushState") !== -1 && mbSrc.indexOf("replaceState") !== -1, "noir-main-bridge.js must hook pushState/replaceState and dispatch __noir_spa_nav");
}
pass("SPA navigation (__noir_spa_nav) + prepaint/main-bridge invariants");

// ---- 9. Core Patch 7 (light-text preservation) & Patch 5/23 (measured native-dark detection) ----
if (typeof read === "function") {
  var scSrc = read(BUILD + "/standalone.core.patched.js");
  assert(/Lr>=Math\.min\(\.6,\w+\+\.35\)&&_out\?\.LCha/.test(scSrc), "Patch 7 must preserve already-light text (Lr >= min(0.6, bgLr + 0.35)) on dark themes");
  assert(scSrc.indexOf("v=ft>=2&&k>=8&&l/k<=.08") !== -1, "Patch 23 must require >=2 light-text samples and an (almost) entirely dark viewport");
  assert(scSrc.indexOf("c[3]>.5") !== -1, "Patch 23 must composite translucent light wrappers (alpha > 0.5)");
  // r15: Patch 25 runtime keeps "dark only" in both the root rule and the computed color-scheme (mutant r11-p25-runtime-scheme;
  // at runtime the enhance root pin hides it, so the patched core text is the exact check).
  assert(scSrc.indexOf('isDarkTheme?"dark;color-scheme: dark only":"light only"') !== -1, "Patch 25 root rule must say color-scheme: dark only on dark themes");
  assert(/"color-scheme"===\w+\)\w+=this\.theme\.isDarkTheme\?"dark only":"light only"/.test(scSrc), "Patch 25 computed color-scheme must be dark only on dark themes");
  assert(scSrc.indexOf("else if(this.status.wnStyleContainsDarkModeStyling)") === -1, "Patch 5 must not blindly trust partial prefers-color-scheme:dark rules without __noirMeasureDark");
}
pass("Core Patch 7 (already-light text preservation) + Patch 5/23 (measured native-dark detection)");

// ---- 10. iPadOS popup & background.js robustness ----
if (typeof read === "function") {
  var bgSrc = read(BUILD + "/background.js");
  assert(bgSrc.indexOf("__noirFindActiveTab") !== -1, "background.js must use multi-tier __noirFindActiveTab fallback");
  assert(bgSrc.indexOf('.then(()=>s(!0,"shared.js")).then(()=>Promise.all([s(!1,"main.js"),s(!0,"frame.js")]))') !== -1, "background.js fallback injection must serialize shared.js before main.js/frame.js");
  var popCss = read(BUILD + "/popup.css");
  assert(popCss.indexOf("Mac.webExtension.initializing){opacity:0") === -1, "popup.css must not hide body at opacity:0 while initializing");
  var popJs = read(BUILD + "/popup.js");
  assert(popJs.indexOf("setTimeout(a,1200)") !== -1, "popup.js awaitConfig must have a safety timeout");
  assert(popJs.indexOf("this.isReady||(this.isReady=!0)},800)") !== -1, "popup.js prepareForDisplay must have an 800ms isReady fallback");
}
pass("iPadOS popup (CSS/JS) & background.js multi-tier tab lookup + sequential injection");


// ---- 11. 2026.3-r7: Textbox legibility, Patch 4/23, BODY missed-surface fallback, adoptedStyleSheets ----
if (typeof read === "function") {
  var scSrc7 = read(BUILD + "/standalone.core.patched.js");
  var shSrc7 = read(BUILD + "/shared.js");
  [scSrc7, shSrc7].forEach(function (src) {
    assert(src.indexOf("html, body { background-color:") !== -1, "Patch 4 must set html, body background-color");
    assert(src.indexOf("input, textarea, select, button { background-color:") !== -1, "Patch 4 must restore input/textarea/select/button background-color");
    assert(src.indexOf("hasCanv=!!(hb&&hb[3]>.5||bb&&bb[3]>.5)") !== -1, "Patch 23 must check hasCanv before counting transparent grid points as dark");
    assert(src.indexOf("null===y&&(y=hasCanv?lcv:-1)") !== -1, "Patch 23 must not count transparent canvas as opaque dark");
    assert(src.indexOf("this.__noirNDLightAt||performance.now()-this.__noirNDLightAt>4e3") === -1, "Patch 23 must not suppress window.load re-check for 4s");
  });
  var mbSrc7 = read(BUILD + "/noir-main-bridge.js");
  assert(mbSrc7.indexOf("noir-set-adopted-styles") !== -1, "noir-main-bridge.js must dispatch noir-set-adopted-styles when !noirHelperReady");
  var ppSrc7 = read(BUILD + "/noir-prepaint.js");
  assert(ppSrc7.indexOf("verifyStartedAt < 8000") !== -1, "noir-prepaint.js must allow 8000ms for slow extension startup");
  var enhSrc7 = read(BUILD + "/noir-enhance.js");
  assert(enhSrc7.indexOf('[role=\\"textbox\\"]') !== -1, "noir-enhance.js must cover [role=textbox]");
  assert(enhSrc7.indexOf("L.authOwn.a < 0.05 && curD > 1.02") !== -1, "noir-enhance.js must only flatten explicitly transparent text controls");
  assert(enhSrc7.indexOf("var isBody = el.tagName === \"BODY\"") !== -1, "noir-enhance.js planSurface must handle missed light BODY surfaces");
  assert(enhSrc7.indexOf("coreMissedSurface(el, L, p, isBody)") !== -1 && enhSrc7.indexOf("if (!isBody) {") !== -1, "noir-enhance.js coreMissedSurface must bypass descendant media veto for BODY");
}
pass("2026.3-r7: Textbox legibility, Patch 4/23, BODY fallback, adoptedStyleSheets");

// ---- 12. 2026.3-r8: navy-ring fringe, resilient fallback injection, runtime popup platform, Patch 7/23 thresholds ----
// (a) A thin dark-navy ring whose anti-aliased rim reads as near-black achromatic is ONE ink: invert, never a #ffffff plate.
function fringedRing(core, rim) {
  var d = new Uint8ClampedArray(48 * 48 * 4);
  for (var y = 0; y < 48; y++) for (var x = 0; x < 48; x++) {
    var dist = Math.hypot(x - 23.5, y - 23.5), c = null;
    if (dist >= 18.6 && dist <= 20) c = core; else if ((dist >= 17.4 && dist < 18.6) || (dist > 20 && dist <= 21.2)) c = rim;
    if (c) { var i = (y * 48 + x) * 4; d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; }
  }
  return d;
}
var fr = E.classifyImagePixels(fringedRing([27, 42, 88], [12, 13, 18]), 48, 48, BLACK, WHITE);
assert(fr.sparseStroke && fr.singleHue, "fringed navy ring is a sparse single-hue stroke");
assert(fr.achromDarkShare < 0.15, "near-black rim touching the navy ink is fringe, not a second ink (got " + fr.achromDarkShare + ")");
assert(E.classifyImage(fr, false) === "invert", "fringed thin dark-navy ring must invert, not get a #ffffff plate");
var frRed = E.classifyImagePixels(fringedRing([231, 25, 33], [40, 10, 12]), 48, 48, BLACK, WHITE);
assert(E.classifyImage(frRed, false) !== "plate", "fringed red ring is never plated");
var frText = fringedRing([27, 42, 88], [12, 13, 18]);
for (var qy = 20; qy < 28; qy++) for (var qx = 14; qx < 34; qx++) { var qi = (qy * 48 + qx) * 4; frText[qi] = 20; frText[qi + 1] = 20; frText[qi + 2] = 20; frText[qi + 3] = 255; }
assert(E.classifyImage(E.classifyImagePixels(frText, 48, 48, BLACK, WHITE), false) === "plate", "a separate dark-grey ink inside the ring still plates");
if (typeof read === "function") {
  // (b) Fallback injection: every step settles on its own, in order (prepaint -> shared -> main+frame -> enhance).
  var bg8 = read(BUILD + "/background.js");
  var fbAt = bg8.indexOf('(()=>{const s=(a,f)=>Promise.resolve()');
  assert(fbAt !== -1, "background.js must use the per-step settled fallback injection");
  var fbSrc = bg8.slice(fbAt, bg8.indexOf('"noir-enhance.js"))})()', fbAt) + '"noir-enhance.js"))})()'.length);
  assert(bg8.indexOf(".catch(()=>{})", fbAt) - fbAt < 200, "each fallback step carries its own catch");
  function runFallback(fail) {
    var log = [];
    var l = function (t, d) {
      var f = d.file.replace("dist/content/", "");
      log.push(f + (t.allFrames ? "*" : ""));
      if (f === fail) return Promise.reject(new Error("Cannot access contents of the frame"));
      if (f === fail + "!sync") throw new Error("sync");
      return Promise.resolve([]);
    };
    var p = (new Function("l", "e", "return " + fbSrc))(l, 7);
    return { p: p, log: log };
  }
  var fbRuns = ["noir-prepaint.js", "shared.js", "main.js", "noir-enhance.js", null].map(function (fail) {
    var r = runFallback(fail);
    return r.p.then(function () { return { fail: fail, log: r.log.join(",") }; }, function () { return { fail: fail, log: "REJECTED" }; });
  });
  // (c) popup.js platform: decided at runtime, never the hardcoded macOS constant.
  var pop8 = read(BUILD + "/popup.js");
  assert(pop8.indexOf('8816:e=>{e.exports={CURRENT_PLATFORM:"macOS"}}') === -1, "popup.js must not hardcode CURRENT_PLATFORM macOS (ships in the iOS .ipa)");
  var mAt = pop8.indexOf("8816:e=>{"), mEnd = pop8.indexOf("})()}}", mAt) + 6;
  assert(mAt !== -1 && mEnd > mAt, "popup.js platform module 8816 present");
  var modSrc = pop8.slice(mAt + "8816:".length, mEnd);
  function platformFor(platform, touch) {
    var mod = { exports: null };
    (new Function("navigator", "return (" + modSrc + ")"))({ platform: platform, maxTouchPoints: touch })(mod);
    return mod.exports.CURRENT_PLATFORM;
  }
  assert(platformFor("iPad", 5) === "iOS", "iPad popup -> iOS");
  assert(platformFor("MacIntel", 5) === "iOS", "iPadOS desktop-class Safari (MacIntel + touch) -> iOS");
  assert(platformFor("iPhone", 5) === "iOS", "iPhone popup -> iOS");
  assert(platformFor("MacIntel", 0) === "macOS", "macOS popup stays macOS");
  // (d) Core thresholds, both bundles.
  [read(BUILD + "/shared.js"), read(BUILD + "/standalone.core.patched.js")].forEach(function (src) {
    assert(src.indexOf("l/k<=.08") !== -1 && src.indexOf("l/k<=.25") === -1, "Patch 23: a viewport with > 8% light surface is not native dark");
    assert(/Lr>=Math\.min\(\.6,\w+\+\.35\)/.test(src), "Patch 7: mid-grey text already light on the dark pole is never darkened");
    // Patch 33 (r14): mapped text stays inside sRGB (hue and lightness kept) and, on dark themes, reaches 5:1.
    var gAt = src.indexOf("function __noirTextGamut("), gEnd = src.indexOf("catch(_){return c}}", gAt) + "catch(_){return c}}".length;
    assert(gAt !== -1 && gEnd > gAt && src.indexOf("const _out=__noirTextGamut(") !== -1, "Patch 33 helper present and wired into mapText");
    var tg = (new Function(src.slice(gAt, gEnd) + ";return __noirTextGamut"))();
    function okl(L, C, h) { var r = h * Math.PI / 180, A = C * Math.cos(r), B = C * Math.sin(r);
      var l = Math.pow(L + .3963377774 * A + .2158037573 * B, 3), m = Math.pow(L - .1055613458 * A - .0638541728 * B, 3), s = Math.pow(L - .0894841775 * A - 1.291485548 * B, 3);
      return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s]; }
    function inG(v) { return v.every(function (c) { return c >= -.003 && c <= 1.003; }); }
    function Yof(v) { return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; }
    var g1 = tg({ LCha: { L: .814, C: .28, h: 263.8, a: 1 } }, { L: .0, C: 0, h: 0 }).LCha;
    assert(g1.L === .814 && g1.h === 263.8 && g1.C < .28 && g1.C > .05 && inG(okl(g1.L, g1.C, g1.h)), "Patch 33: UA link blue on black keeps L and hue, chroma cut into sRGB (got C " + g1.C + ")");
    var gb = { L: .43, C: .005, h: 150 }, g2 = tg({ LCha: { L: .814, C: .28, h: 263.8, a: 1 } }, gb).LCha, Ybg = Yof(okl(gb.L, gb.C, gb.h));
    var cr2 = (Yof(okl(g2.L, g2.C, g2.h)) + .05) / (Ybg + .05);
    assert(cr2 >= 4.99 && g2.L <= .98 && g2.h === 263.8 && inG(okl(g2.L, g2.C, g2.h)), "Patch 33: link on the Gray theme pole reaches 5:1, hue kept (got " + cr2.toFixed(2) + ")");
    var g3 = tg({ LCha: { L: .3, C: .1, h: 30, a: 1 } }, { L: .95, C: .01, h: 90 }).LCha;
    assert(g3.L === .3 && g3.C === .1, "Patch 33: light themes keep the mapper's text (in-gamut, no floor)");
    var g4 = tg({ LCha: { L: .2, C: .02, h: 30, a: 1 } }, { L: .43, C: .005, h: 150 }).LCha;
    assert(g4.L === .2, "Patch 33: text darker than the dark pole is not lifted");
    assert(tg(null, gb) === null && tg({ LCha: { L: .9, C: 0, h: 0, a: 1 } }, null).LCha.L === .9, "Patch 33: no pole / no colour is a no-op");
    // Patch 34 (r14 final): a border keeps min(its contrast against the light page, 3:1) on dark themes; hairlines stay quiet.
    var bAt = src.indexOf("function __noirBorderFloor("), bEnd = src.indexOf("catch(_){return c}}", bAt) + "catch(_){return c}}".length;
    assert(bAt !== -1 && bEnd > bAt && /return __noirBorderFloor\(\w\(/.test(src), "Patch 34 helper present and wired into mapBorder");
    var bf = (new Function(src.slice(gAt, gEnd) + ";" + src.slice(bAt, bEnd) + ";return __noirBorderFloor"))();
    var navy = { oklch: { L: .2887, C: .0614, h: 266.2 }, a: 1 };   // #1b2a4e, 14.4:1 on white
    var b1 = bf({ LCha: { L: .18, C: .03, h: 266.2, a: 1 } }, navy, { L: 0, C: 0, h: 0 }).LCha, crb1 = (Yof(okl(b1.L, b1.C, b1.h)) + .05) / .05;
    assert(crb1 >= 3.19 && crb1 < 3.5 && b1.h === 266.2, "Patch 34: navy ring border reaches 3.2:1 on black, hue kept (got " + crb1.toFixed(2) + ")");
    var hair = { oklch: { L: .9249, C: 0, h: 0 }, a: 1 };            // #e5e5e5, 1.26:1 on white
    var b2 = bf({ LCha: { L: .25, C: 0, h: 0, a: 1 } }, hair, { L: 0, C: 0, h: 0 }).LCha;
    assert(b2.L === .25, "Patch 34: a hairline already at its own contrast is not lifted (got L " + b2.L + ")");
    var b3 = bf({ LCha: { L: .18, C: .03, h: 266.2, a: 1 } }, navy, { L: .95, C: .01, h: 90 }).LCha;
    assert(b3.L === .18, "Patch 34: light themes keep the mapper's border");
    var b4 = bf({ LCha: { L: .18, C: .03, h: 266.2, a: 1 } }, { oklch: navy.oklch, a: .1 }, { L: 0, C: 0, h: 0 }).LCha, crb4 = (Yof(okl(b4.L, b4.C, b4.h)) + .05) / .05;
    assert(crb4 < 2, "Patch 34: a 10% alpha border is judged as painted over white, a faint line stays faint (got " + crb4.toFixed(2) + ")");
  });
}
pass("2026.3-r8: fringed navy ring -> invert, resilient fallback injection, runtime popup platform, Patch 7/23 thresholds");

// ---- Suite 14 (2026.3-r8): WebKit-found faults — measureDark scope, enable() re-entrancy, ADM opt-out ----
{
  var cores14 = [["shared.js", read(BUILD + "/shared.js")], ["standalone.core.patched.js", read(BUILD + "/standalone.core.patched.js")]];
  function method(src, head) {
    var at = src.indexOf(head); assert(at !== -1, head + " present");
    var i = src.indexOf("{", at), depth = 0;
    for (; i < src.length; i++) { var c = src[i]; if (c === "{") depth++; else if (c === "}" && --depth === 0) break; }
    return src.slice(at, i + 1);
  }
  cores14.forEach(function (pair) {
    var name = pair[0], src = pair[1];
    // (a) __noirMeasureDark must hand every Noir sheet back. r7 declared `adm` inside try{}, so finally{} threw a
    //     ReferenceError before the re-enable loop: on real WebKit every style.noir sheet and the prepaint shield stayed
    //     disabled while Core reported active (all-white page until refresh).
    var md = method(src, "__noirMeasureDark(mc){");
    var fn = (new Function("document", "getComputedStyle", "matchMedia", "performance", "innerWidth", "innerHeight",
      "return function" + md.slice("__noirMeasureDark".length)));
    function sheet(id) { return { id: id, disabled: false }; }
    function runMeasure(throwInStyle) {
      var sheets = [sheet("noir-root"), sheet("noir-inline"), sheet("noir-prepaint-shield")], added = [], removed = 0;
      var html = { tagName: "HTML" }, body = { tagName: "BODY" };
      var doc = {
        documentElement: html, body: body, readyState: "complete", head: { appendChild: function (n) { added.push(n); } },
        querySelectorAll: function (sel) { return sel.indexOf("style.noir") === 0 ? sheets : []; },
        createElement: function (t) { return { tagName: t, textContent: "", remove: function () { removed++; } }; },
        elementsFromPoint: function () { return []; }
      };
      var gcs = function () {
        if (throwInStyle) throw new Error("boom");
        return { backgroundColor: "rgba(0, 0, 0, 0)", colorScheme: "normal", color: "rgb(0, 0, 0)", backgroundImage: "none" };
      };
      var self = {}, threw = null, v;
      try { v = fn(doc, gcs, function () { return { matches: false }; }, { now: function () { return 5000; } }, 1280, 900).call(self, ""); }
      catch (e) { threw = e; }
      return { threw: threw, v: v, sheets: sheets, added: added, removed: removed };
    }
    [false, true].forEach(function (boom) {
      var r = runMeasure(boom);
      assert(r.threw === null, name + ": __noirMeasureDark never throws (" + (r.threw && r.threw.message) + ")");
      assert(r.v === false, name + ": a transparent-canvas light page is not native dark");
      r.sheets.forEach(function (s) { assert(s.disabled === false, name + ": " + s.id + " re-enabled after the measurement" + (boom ? " (error path)" : "")); });
      if (!boom) assert(r.added.length === 1 && r.removed === 1, name + ": the ADM light-only probe is added once and removed");
    });
    assert(/let v=!1,lcv=1,adm=null;try\{/.test(md), name + ": adm is declared outside try{} so finally{} can see it");
    // (b) WNHost enable(): a disable() that runs inside rootContainer.enable() (style managers re-enter updateState)
    //     must not be overwritten by a stale active:true. Executed with stub module bindings.
    var en = src.indexOf("async enable(){if(!this.destroyed){const __ng=this.__noirGen=(this.__noirGen|0)+1;");
    assert(en !== -1, name + ": Patch 26 generation counter in WNHost.enable");
    var rl = src.indexOf("reload(){if(this.destroyed)return!1;", en);
    var hostSrc = src.slice(en, rl);
    var waitName = /if\(!document\.head\)\{await (\w+)\(\)/.exec(hostSrc)[1];
    var ctorName = /=new (\w+)\(document,this\.pageConfig\.theme/.exec(hostSrc)[1];
    var hmName = /this\.helperManager=new (\w+)\)/.exec(hostSrc)[1];
    var states = [];
    var win = { __noirCoreLifecycle: { onState: function (k) { states.push(k); } } };
    // The shipped helper itself (not a copy): compiled from the bundle against the stub window.
    var ownsSrc = /function __noirOwns\(h\)\{[^}]*\}/.exec(src);
    assert(ownsSrc, name + ": Patch 28 owner helper present");
    var ownsFn = (new Function("window", ownsSrc[0] + ";return __noirOwns;"))(win);
    var Host = (new Function(waitName, hmName, ctorName, "document", "window", "__noirOwns",
      "return class{" + hostSrc + "}"))(function () { return Promise.resolve(); }, function () {}, function (d, t, sa, del) {
        var c = { enabled: false, enable: function () { this.enabled = true; c.host.disable(); }, disable: function () { this.enabled = false; } };
        return c;
      }, { head: {} }, win, ownsFn);
    var h = new Host();
    h.pageConfig = { theme: { _primitive: { id: "t" } } };
    // the stub container learns its host when enable() stores it, then disables the host from inside enable()
    Object.defineProperty(h, "rootContainer", { configurable: true, get: function () { return this._rc; }, set: function (v) { if (v) v.host = this; this._rc = v; } });
    h.enable();
    assert(win.__noirCoreState && win.__noirCoreState.active === false, name + ": a disable() inside rootContainer.enable() stays disabled (" + JSON.stringify(win.__noirCoreState) + ")");
    assert(states.join(",") === "disable", name + ": only the disable lifecycle event fires: " + states.join(","));
    assert(/disable\(\)\{this\.__noirGen=\(this\.__noirGen\|0\)\+1,this\.enabled=!1,/.test(src), name + ": disable() retires any parked enable()");
    // (b2) Patch 28: a replaced (destroyed) instance never publishes over the live one (A themed, B took over, A's
    //      parked updateState() resumes and calls disable() / reload()).
    assert(/disable\(\)\{this\.__noirGen=\(this\.__noirGen\|0\)\+1,this\.enabled=!1,this\.rootContainer\?\.disable\(\);if\(this\.destroyed\|\|!__noirOwns\(this\)\)return;window\.__noirCoreState=/.test(src), name + ": Patch 28 guards disable()");
    assert(/this\.rootContainer\.reload\(\)\);if\(!__noirOwns\(this\)\)return;window\.__noirCoreState=\{active:!!this\.enabled/.test(src), name + ": Patch 28 guards reload()");
    assert(/keyboardShortcutsManager\.disable\(\);if\(!__noirOwns\(this\)\)return;window\.__noirCoreOwner=null;_h&&/.test(src), name + ": Patch 28 guards destroy()");
    // (b3) Patch 27: a host replaced by a newer injection hands off (destroy(!0)) so the prepaint veil is held until the
    //      new host paints; the race-dup jobs see the light gap only when the two injections interleave (4 of 6 runs).
    assert(/\(this\.destroy\(!0\),this\.broadcastEvent\("noir-destroyed"\)/.test(src), name + ": Patch 27 hands off on noir-initialized (veil held)");
    assert(/\(window\.__noirCoreOwner=this,window\.__noirCoreState=\{active:!0,/.test(src), name + ": Patch 28 enable() takes ownership");
    // Behaviour, with the real WNHost.disable(): A was replaced by B (the live owner); A's parked updateState() resumes and
    // calls disable(). It must neither publish inactive nor fire the lifecycle teardown over B's frame.
    (function () {
      var A = new Host(), B = { destroyed: false };
      A.pageConfig = { theme: { _primitive: { id: "t" } } }; A._rc = { disable: function () {}, enabled: false };
      var pub = { active: true, theme: "t" }; win.__noirCoreState = pub; win.__noirCoreOwner = B; states.length = 0;
      A.destroyed = true; A.disable();
      assert(win.__noirCoreState === pub && states.length === 0, name + ": a replaced WNHost's late disable() leaves the live owner's state (" + JSON.stringify(win.__noirCoreState) + " " + states.join(",") + ")");
      A.destroyed = false; A.disable();
      assert(win.__noirCoreState === pub && states.length === 0, name + ": a live WNHost that is not the owner does not publish over the owner");
      win.__noirCoreOwner = A; A.disable();
      assert(win.__noirCoreState && win.__noirCoreState.active === false && states.join(",") === "disable", name + ": the owner's own disable() still publishes");
      win.__noirCoreOwner = null; win.__noirCoreState = null; states.length = 0;
    })();
    (function () {
      var w = {}, ow = (new Function("window", ownsSrc[0] + ";return __noirOwns;"))(w);
      var A = { destroyed: false }, B = { destroyed: false };
      w.__noirCoreOwner = A; A.destroyed = true; w.__noirCoreOwner = null; w.__noirCoreOwner = B;   // A hand-off destroyed, B enabled
      assert(ow(B) && !ow(A), name + ": owner model: only the live owner publishes");
      w.__noirCoreOwner = A; A.destroyed = true;                                                    // owner destroyed without a successor yet
      assert(ow(B), name + ": owner model: a live instance publishes once the owner is destroyed");
    })();
    // (c) Patch 23b: bfcache / SPA re-entry never runs before pageConfig exists.
    assert(src.indexOf("e.persisted&&this.pageConfig&&") !== -1, name + ": pageshow re-measure waits for pageConfig");
    assert(src.indexOf("this.__noirNDLightAt=0,this.pageConfig&&this.updateState()") !== -1, name + ": SPA URL change waits for pageConfig");
    // (d) Patch 2/25: Safari 27.3 Adaptive Dark Mode opt-out on Core's output.
    assert(src.indexOf('isDarkTheme?"dark only":"light only"') !== -1, name + ": author color-scheme maps to dark only / light only");
    assert(src.indexOf('isDarkTheme?"dark;color-scheme: dark only":"light only"') !== -1, name + ": Core root rule declares dark only");
    assert(src.indexOf('embed[type="application/pdf"] { color-scheme: light only;') !== -1, name + ": inverted PDFs opt out of ADM");
  });
  // (e) prepaint and enhance declare the ADM opt-out too (plain `dark` first for engines without `only`).
  var pp14 = read(BUILD + "/noir-prepaint.js"), en14 = read(BUILD + "/noir-enhance.js");
  assert(pp14.split("color-scheme:dark!important;color-scheme:dark only!important").length - 1 === 2, "prepaint: both shields declare dark only");
  assert(pp14.indexOf('cachedIsLightTheme ? "light only" : "dark only"') !== -1, "prepaint: the color-scheme meta carries only");
  assert(en14.split("color-scheme: dark !important; color-scheme: dark only !important;").length - 1 >= 3, "enhance: root, controls and iframes declare dark only");
  assert(en14.indexOf('ensureMeta("color-scheme", "dark only")') !== -1, "enhance: active meta is dark only");
}
pass("2026.3-r8: measureDark re-enables Noir sheets, enable() re-entrancy guard, 23b pageConfig guards, ADM opt-out");

// ---- Suite 15 (2026.3-r9, r11 gate): native-dark stand-down on dark canvases; media keep the UA scheme ----
{
  [["shared.js", read(BUILD + "/shared.js")], ["standalone.core.patched.js", read(BUILD + "/standalone.core.patched.js")]].forEach(function (pair) {
    var name = pair[0], src = pair[1];
    var at = src.indexOf("__noirMeasureDark(mc){"), i = src.indexOf("{", at), depth = 0;
    for (; i < src.length; i++) { var c = src[i]; if (c === "{") depth++; else if (c === "}" && --depth === 0) break; }
    var md = src.slice(at, i + 1);
    assert(md.indexOf("if(lcv<.05&&") !== -1, name + ": a dark canvas (L<.05) can be native dark");
    var fn = (new Function("document", "getComputedStyle", "matchMedia", "performance", "innerWidth", "innerHeight",
      "return function" + md.slice("__noirMeasureDark".length)));
    function measure(canvas, sample) {
      var sheets = [{ disabled: false }], el = { tagName: "DIV" }, html = { tagName: "HTML" }, body = { tagName: "BODY" };
      var doc = {
        documentElement: html, body: body, readyState: "complete", head: { appendChild: function () {} },
        querySelectorAll: function (sel) { return sel.indexOf("style.noir") === 0 ? sheets : []; },
        createElement: function (t) { return { tagName: t, textContent: "", remove: function () {} }; },
        elementsFromPoint: function () { return [el]; }
      };
      var gcs = function (e) {
        var bg = e === html ? canvas : e === el ? sample : "rgba(0, 0, 0, 0)";
        return { backgroundColor: bg, colorScheme: "normal", color: "rgb(232, 232, 232)", backgroundImage: "none" };
      };
      var v = fn(doc, gcs, function () { return { matches: true }; }, { now: function () { return 5000; } }, 1280, 900).call({}, "");
      assert(sheets[0].disabled === false, name + ": sheets handed back");
      return v;
    }
    assert(measure("rgb(0, 0, 0)", "rgb(0, 0, 0)") === true, name + ": a true-black native dark page keeps its own rendering");
    assert(measure("rgb(10, 10, 10)", "rgb(20, 20, 20)") === true, name + ": #0a0a0a canvas counts as OLED black");
    ["rgb(18, 18, 18)", "rgb(13, 17, 23)", "rgb(31, 31, 31)", "rgb(32, 33, 36)", "rgb(48, 48, 48)"].forEach(function (g) {
      assert(measure(g, g) === true, name + ": dark-grey native page " + g + " keeps its design (enhance deepens the canvas)");
    });
    assert(measure("rgb(80, 80, 80)", "rgb(80, 80, 80)") === false, name + ": mid-grey canvas (L>.05) is themed by Noir");
    assert(measure("rgb(0, 0, 0)", "rgb(255, 255, 255)") === false, name + ": black canvas with a light viewport is themed");
  });
  var en15 = read(BUILD + "/noir-enhance.js");
  assert(en15.indexOf('"video, canvas, picture { color-scheme: normal; }') !== -1, "enhance: media keep the UA scheme (r7), no light-only island");
  assert(en15.indexOf("video, canvas, picture { color-scheme: light only") === -1, "enhance: r8 light-only media rule is gone");
  assert(en15.indexOf('((!isShadow && tv.isTrueBlack) ? "html, body { background-color: " + (antiSmear ? "#010101" : tv.bg) + " !important; }') !== -1, "enhance: true-black themes pin the page canvas to the pole");
}
pass("2026.3-r11: dark-grey native pages stand down (deepened by enhance), mid-grey pages themed, media scheme restored");

// ---- Suite 16 (2026.3-r10): product imagery on OLED black — stage / merge / white-object guard / format rules ----
{
  var W16 = 64, H16 = 32;
  function b16(fn) { var b = new Uint8ClampedArray(W16 * H16 * 4); for (var y = 0; y < H16; y++) for (var x = 0; x < W16; x++) fn(b, (y * W16 + x) * 4, x, y); return b; }
  function st16(b) { return E.classifyImagePixels(b, W16, H16, BLACK, WHITE); }
  var R16 = { x: 0, y: 0, width: 300, height: 150 }, LOGO = { x: 0, y: 0, width: 160, height: 28 };
  // White-backed eyewear photo: white studio ring, dark frames (solid blobs), grey contact shadow.
  function eyewear(bg) {
    return b16(function (b, i, x, y) {
      var inL = x >= 8 && x <= 29 && y >= 7 && y <= 21, inR = x >= 34 && x <= 55 && y >= 7 && y <= 21, br = x >= 29 && x <= 34 && y >= 9 && y <= 11;
      if (inL || inR || br) px(b, i, 20, 22, 24);
      else if (y >= 24 && y <= 27 && x >= 10 && x <= 53) px(b, i, 200, 200, 200);
      else px(b, i, bg, bg, bg);
    });
  }
  var ew = st16(eyewear(255));
  assert(E.classifyImage(ew, false, R16) === "merge", "white-backed product photo -> merge (backdrop keyed out), got " + E.classifyImage(ew, false, R16));
  var ew6 = st16(eyewear(246));
  assert(E.classifyImage(ew6, false, R16) === "merge" && Math.abs(ew6.ringMean - 246 / 255) < 0.01, "#f6f6f6-backed photo -> merge with K = its backdrop");
  assert(E.classifyImage(ew, true, R16) !== "merge", "a moving image is never keyed");
  // White sneaker: white body inside a 1 px grey outline, dark sole. Keying it would erase the product.
  var shoe = st16(b16(function (b, i, x, y) {
    if (y >= 22 && y <= 25 && x >= 8 && x <= 56) px(b, i, 40, 40, 44);
    else if (y >= 8 && y < 22 && x >= 8 && x <= 56) { if (y === 8 || x === 8 || x === 56) px(b, i, 150, 150, 155); else px(b, i, 250, 250, 250); }
    else px(b, i, 255, 255, 255);
  }));
  assert(E.classifyImage(shoe, false, R16) !== "merge", "white product on white is never keyed (enclosed/box light guard), got " + E.classifyImage(shoe, false, R16));
  // r15: the variant thumbnails of a persol product page as the user's iPhone showed them after r14b (light studio
  // plates under a keyed main photo), sampled at the engine's own size. Clear demo lenses put backdrop inside the
  // frame's box (boxLight 0.31-0.34) and a tighter crop puts the temples on the ring (0.88-0.90): both are studio
  // product shots and are keyed. The white sneaker above still is not (a light AREA inside its box).
  JSON.parse(read(BUILD + "/fixtures/assets/xo/persol-thumbs-32.json")).vectors.forEach(function (v) {
    var b = new Uint8ClampedArray(v.w * v.h * 4);
    for (var q = 0; q < v.w * v.h; q++) px(b, q * 4, parseInt(v.hex.substr(q * 6, 2), 16), parseInt(v.hex.substr(q * 6 + 2, 2), 16), parseInt(v.hex.substr(q * 6 + 4, 2), 16));
    var st = E.classifyImagePixels(b, v.w, v.h, BLACK, WHITE), k = E.classifyImage(st, false, { x: 0, y: 0, width: 67, height: 67 });
    assert(k === "merge", "persol variant thumbnail " + v.name + " -> merge (ring " + st.ringBg.toFixed(3) + ", deepLight " + st.deepLight.toFixed(3) + "), got " + k);
  });
  // Document screenshot: thin dark text lines on white. Keying would only make black text on black.
  var docShot = st16(b16(function (b, i, x, y) { if (y % 4 === 1 && x > 3 && x < 60 && (x % 7) !== 0) px(b, i, 20, 20, 20); else px(b, i, 255, 255, 255); }));
  assert(E.classifyImage(docShot, false, R16) !== "merge", "a text screenshot is never keyed (stroke guard), got " + E.classifyImage(docShot, false, R16));
  // A full-bleed opaque photo (no studio ring) keeps its pixels.
  var photo = st16(b16(function (b, i, x, y) { px(b, i, 90 + (x * 3) % 80, 110 + (y * 5) % 60, 140 - (x + y) % 50); }));
  assert(E.classifyImage(photo, false, R16) === "none-light", "full-bleed photo untouched");
  // Flat coloured art whose ink still reads on black: an object (stage) when large, its plate when wordmark-sized.
  var orange = st16(b16(function (b, i, x, y) { if (y > 4 && y < 28 && x > 4 && x < 60) { if (x < 30) px(b, i, 230, 140, 30); else px(b, i, 40, 160, 220); } else px(b, i, 0, 0, 0, 0); }));
  var ko = E.classifyImage(orange, false, R16), kl = E.classifyImage(orange, false, LOGO);
  assert(ko === "stage" || ko === "none-light", "readable flat colour art is never plated when large, got " + ko);
  assert(kl === "plate" || kl === "none-light", "wordmark-sized flat colour art keeps the old path, got " + kl);
  // r11 — unreadable (cross-origin) pixels: never decided by the file extension (.webp/.avif/extension-less CDN routes
  // and white-backed JPEGs all reach the pixel-gated object filter); flat vector/GIF art, marks and icons keep the old path.
  var K = E.kindByFormat, ICON = { width: 40, height: 40 };
  ["https://cdn.example.com/p/PO3019S__21_31.png?impolicy=x", "https://cdn.example.com/p/a.jpg?w=600", "https://img.example.com/i/abc?fmt=jpeg&wid=600",
   "https://cdn.example.com/p/a.webp", "https://cdn.example.com/p/a.avif", "https://cdn.example.com/image", "https://img.example.com/is/image/Brand/8056262?wid=600"].forEach(function (u) {
    assert(K(u, R16) === "stage", "cross-origin picture -> object filter: " + u);
  });
  assert(K("https://cdn.example.com/p/a.png", LOGO) === "unknown", "cross-origin wordmark-sized raster -> old plate path");
  assert(K("https://cdn.example.com/p/a.jpg", ICON) === "unknown", "cross-origin icon-sized raster -> old plate/group path");
  assert(K("https://cdn.example.com/logo.svg", R16) === "unknown" && K("https://cdn.example.com/x.gif", R16) === "unknown", "SVG/GIF -> old path");
  // Which pictures are product objects comes from the markup (schema.org Product / og:type product / a swatch control);
  // charts, size guides and documents, and photos on other pages, are shown as published.
  function fakeImg(attrs, closestHit, metaProduct) {
    var d = { querySelector: function (q) { return metaProduct && q.indexOf("og:type") !== -1 ? { getAttribute: function () { return "product"; } } : null; },
              querySelectorAll: function () { return []; } };
    return { ownerDocument: d, getAttribute: function (k) { return attrs[k] || null; },
             closest: function (q) { return closestHit && q.indexOf(closestHit) !== -1 ? {} : null; } };
  }
  var SW = { width: 64, height: 64 };
  assert(K("https://cdn.example.com/p/a.jpg", R16, fakeImg({ alt: "front" }, null, true)) === "stage", "product page picture -> object filter");
  assert(K("https://cdn.example.com/p/a.jpg", R16, fakeImg({ alt: "size guide" }, null, true)) === "none-light", "size guide on a product page -> as published");
  assert(K("https://cdn.example.com/p/spec-sheet.png", R16, fakeImg({ alt: "" }, null, true)) === "none-light", "spec-sheet file name -> as published");
  assert(K("https://cdn.example.com/p/a.jpg", R16, fakeImg({ alt: "a beach" }, null, false)) === "none-light", "photo on a non-product page -> untouched");
  assert(K("https://cdn.example.com/p/a.jpg", SW, fakeImg({}, "button", false)) === "stage", "swatch in a control -> object filter");
  assert(K("https://cdn.example.com/p/a.jpg", R16, fakeImg({}, 'itemprop="image"', false)) === "stage", "microdata product image -> object filter");
  // Policy: an object takes the object filter in smart / neutral-pad / halo, its mat in the light-mat modes, nothing in Original.
  ["stage", "merge"].forEach(function (k) {
    assert(E.resolveTimg(k, null, false, "smart") === "stage", k + " solo -> stage");
    assert(E.resolveTimg(k, { level: 2, readable: true, size: 5 }, false, "smart") === "stage", k + " is never plated by its group");
    assert(E.resolveTimg(k, null, false, "neutral-pad") === "stage" && E.resolveTimg(k, null, false, "halo") === "stage", k + ": pad/halo keep the object filter");
    assert(E.resolveTimg(k, null, false, "white-mat") === "white-mat" && E.resolveTimg(k, null, false, "studio-gray") === "studio-gray", k + ": light mats keep their mat");
    assert(E.resolveTimg(k, null, false, "original") === null, k + ": original = untouched");
    assert(E.resolveTimg(k, null, true, "smart") === null, k + ": moving -> untouched");
  });
  // The object filter graph: wiring and gates (a renderer checks the pixels: tools/linux/noir_runner.py xo).
  var g = E.objectFilterGraph(1, "#1c1c1c"), kids = [].slice.call(g.children), res = {};
  kids.forEach(function (n) { var r = n.getAttribute("result"); if (r) res[r] = n; });
  assert(g.getAttribute("x") === "0" && g.getAttribute("width") === "1" && g.getAttribute("filterUnits") === "objectBoundingBox", "filter region is exactly the box: no rim outside an opaque rectangle");
  ["W", "Wo", "Kh", "Ks", "K", "U", "rim", "T"].forEach(function (r) { assert(res[r], "filter stage " + r + " present"); });
  // r12: the opening and the zone dilations are blur + alpha-threshold steps (constant cost per pixel at any radius);
  // the r11 feMorphology graph is kept behind objectFilterGraph(b, tile, true) for the lab's A/B.
  assert(res.Wo.localName === "feComposite" && res.Wo.getAttribute("in") === "W" && res.Wo.getAttribute("in2") === "M" && res.Wo.getAttribute("operator") === "in", "whiteness is OPENED: W kept only inside the regrown mask (soft ramp kept)");
  assert(res.We.localName === "feColorMatrix" && res.We.getAttribute("in") === "Wnd" && /-1 1$/.test(res.We.getAttribute("values")), "erode = NOT grow(not-backdrop)");
  var wnF = res.Wn.children[0];
  assert(res.Wn.localName === "feComponentTransfer" && res.Wn.getAttribute("in") === "W" && wnF.getAttribute("slope") === "-10" && wnF.getAttribute("intercept") === "1.5", "not-backdrop = W alpha under 0.05, a soft floor (W > 0.15) is backdrop");
  assert(!res.Bm && !res.G, "no blurred global gates (8-bit banding, r11a)");
  kids.forEach(function (n, i) {
    if (n.localName !== "feGaussianBlur") return;
    var nx = kids[i + 1], fA = nx && nx.children[0];
    assert(+n.getAttribute("stdDeviation") <= 8 && nx.localName === "feComponentTransfer" && nx.getAttribute("in") === n.getAttribute("result") && fA.getAttribute("slope") === "25" && fA.getAttribute("intercept") === "-3.25",
      "every blur is one local dilation step (sigma <= 8) thresholded at alpha 0.13-0.17, never a global statistic: " + n.getAttribute("result"));
  });
  var morph = kids.filter(function (n) { return n.localName === "feMorphology"; });
  assert(morph.length === 1 && morph[0].getAttribute("result") === "Ud" && +morph[0].getAttribute("radius") <= 1.5, "the only feMorphology left is the 1 px rim (O(radius) cost repainted per frame: pdp-xo 4 s frames)");
  var g2 = E.objectFilterGraph(2, "#1c1c1c"), z2 = [].filter.call(g2.children, function (n) { return n.localName === "feGaussianBlur"; });
  assert(z2.length <= 16 && z2.every(function (n) { return +n.getAttribute("stdDeviation") <= 14; }), "r = 40 in at most 3 steps per dilation: " + z2.length + " blurs");
  var ex = E.objectFilterGraph(1, "#1c1c1c", true), exM = [].filter.call(ex.children, function (n) { return n.localName === "feMorphology"; });
  assert(exM.length === 7 && ![].some.call(ex.children, function (n) { return n.localName === "feGaussianBlur"; }), "exact (lab) graph = the r11 morphology graph");
  assert(res.U.getAttribute("k2") === "1" && res.U.getAttribute("k3") === "-1", "un-matte = source - key");
  var last = kids[kids.length - 1], order = [].slice.call(last.children).map(function (n) { return n.getAttribute("in"); }).join(",");
  assert(last.localName === "feMerge" && order === "T,rim,U", "tile under rim under object, got " + order);
  var noTile = E.objectFilterGraph(0, null), lastN = noTile.children[noTile.children.length - 1];
  assert([].slice.call(lastN.children).map(function (n) { return n.getAttribute("in"); }).join(",") === "rim,U", "halo: no tile");
  var ramp = E.objectLumRamp(0.9, 0.965).split(" ").map(Number);
  function wAt(v) { return ramp[15] * v + ramp[16] * v + ramp[17] * v + ramp[19]; }
  assert(wAt(1) >= 1 && wAt(0.97) >= 1 && wAt(0.89) <= 0 && wAt(0.75) <= 0, "whiteness ramp: studio white keyed, light-grey product parts kept");
  // r11 — a dark product cutout (one connected body, transparent around it) lost on black is staged, never plated;
  // a wordmark (separate letters) with the same lost ink keeps its plate.
  function cutout(rgb) {
    return b16(function (b, i, x, y) {
      var dl = (x - 18) * (x - 18) / 100 + (y - 15) * (y - 15) / 49, dr = (x - 45) * (x - 45) / 100 + (y - 15) * (y - 15) / 49;
      var lens = dl < 0.55 || dr < 0.55, rim = dl < 1 || dr < 1, bridge = x > 27 && x < 36 && y >= 10 && y <= 12;
      if (lens) px(b, i, 40, 70, 50); else if (rim || bridge) px(b, i, rgb[0], rgb[1], rgb[2]);
    });
  }
  var cBlack = st16(cutout([14, 14, 16])), cNavy = st16(cutout([16, 22, 58]));
  assert(cBlack.parts <= 3 && cBlack.mainBody >= 0.75, "eyewear cutout reads as one object, got parts " + cBlack.parts + " body " + cBlack.mainBody);
  assert(E.classifyImage(cBlack, false, { x: 0, y: 0, width: 64, height: 32 }) === "stage", "dark eyewear cutout at thumbnail size -> stage (no white box), got " + E.classifyImage(cBlack, false, { x: 0, y: 0, width: 64, height: 32 }));
  assert(E.classifyImage(cNavy, false, R16) === "stage", "navy eyewear cutout -> stage, got " + E.classifyImage(cNavy, false, R16));
  var word = st16(b16(function (b, i, x, y) { if (y > 9 && y < 23 && (x % 9) > 1 && (x % 9) < 7) px(b, i, (x < 18 ? 220 : 16), (x < 18 ? 20 : 16), (x < 18 ? 40 : 60)); }));
  assert(word.parts >= 4 && E.classifyImage(word, false, R16) === "plate", "a dark multi-letter wordmark keeps its plate, got " + E.classifyImage(word, false, R16) + " parts " + word.parts);
  var en16 = read(BUILD + "/noir-enhance.js");
  assert(en16.indexOf('img[data-noir-timg=\\"merge\\"] { filter: var(--noir-enh-key, drop-shadow(0 0 0.5px') !== -1, "merge CSS reads the per-image key");
  var pp16 = read(BUILD + "/noir-prepaint.js");
  assert(pp16.indexOf('img[data-noir-timg=\\"merge\\"]{filter:var(--noir-enh-key,') !== -1, "prepaint Stage-0 mirrors the merge rule");
  assert(en16.indexOf('[data-noir-timg=\\"stage\\"] { filter: var(--noir-enh-key, drop-shadow(0 0 0.5px') !== -1, "stage CSS reads the per-image rim filter");
  assert(en16.indexOf("(doc.documentElement || doc.body)") !== -1, "filters live in a RENDERED tree (WebKit ignores <filter> under <head>)");
  assert(en16.indexOf('return !el.querySelector("img, picture, video, canvas, svg image");') !== -1, "a swatch-classed button holding a product image is not a colour swatch");
  assert(en16.indexOf('"], svg[" + STYLE_ATTR + "]"') !== -1, "teardown removes the filter <svg>s");
  [["shared.js", read(BUILD + "/shared.js")], ["standalone.js", read(BUILD + "/standalone.js")]].forEach(function (pair) {
    assert(pair[1].indexOf("--noir-o-mbm: ") !== -1, pair[0] + ": Patch 27 records the author's multiply blend");
  });
}
pass("2026.3-r10/r11: product photos keyed or staged on OLED black, dark cutouts never boxed, white products and text screenshots protected, URL-format rules");

function checkFallback(results) {
  assert(results && results.length === 5, "all fallback chains settle");
  results.forEach(function (r) {
    assert(r.log !== "REJECTED", "fallback chain never rejects (fail=" + r.fail + ")");
    assert(r.log === "noir-prepaint.js*,shared.js*,main.js,frame.js*,noir-enhance.js*", "every step still runs in order when " + r.fail + " fails: " + r.log);
  });
  pass("2026.3-r8: background fallback injection survives any single failed step");
  print("ALL " + passes + " JSC v4 SUITES PASSED");
}
if (typeof fbRuns === "undefined") print("ALL " + passes + " JSC v4 SUITES PASSED");
else {
  var fbResults = null;
  Promise.all(fbRuns).then(function (r) { fbResults = r; });
  if (typeof drainMicrotasks === "function") { drainMicrotasks(); checkFallback(fbResults); }   // jsc: synchronous, a failure exits non-zero
  else Promise.all(fbRuns).then(checkFallback).catch(function (e) { print("FAILED: " + e.message); if (typeof quit === "function") quit(1); throw e; });
}
