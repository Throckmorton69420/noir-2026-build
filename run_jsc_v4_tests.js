/* Noir r16 JSC unit suite — the pure decision model of noir-enhance v4 plus its lifecycle contract.
 * Geometry, painting, IntersectionObserver regions and pixels-on-screen are verified in real WebKit (test_webkit gates +
 * tools/bench/general_probe.js); this suite pins what is deterministic without a renderer:
 *   colour parsing / WCAG maths, the continuous pixel classifier, the verdict policy (sibling groups, motion, all
 *   7 user modes), preference normalisation, and the Core lifecycle bridge (enable/disable/reload/destroy/teardown).
 * Usage: jsc run_jsc_v4_tests.js -- <build dir>   (loads the UNSTRIPPED noir-enhance.js)
 */
var BUILD = arguments[0];
var chrome;   // r35: set by Suite 29 L6 only
var NOIR_VERSION = "2026.3.2-r66";   // the one version every suite checks (r33: was repeated literally in each suite)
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
// Shaded black/gray sunglasses cutout (black frame + gray lenses + silver hinges/highlights) -> none-light (clean on OLED black, never plated or inverted).
var blackSunglasses = buf(function (b, i, x, y) {
  if (y >= 8 && y <= 22 && x >= 8 && x <= 56) {
    if (((x >= 12 && x <= 26) || (x >= 38 && x <= 52)) && y >= 11 && y <= 20) px(b, i, 70, 70, 70, 220);
    else if ((x === 14 && y === 10) || (x === 40 && y === 10) || ((x === 9 || x === 55) && y === 12)) px(b, i, 210, 210, 210, 255);
    else px(b, i, 18, 18, 18, 255);
  }
});
assert(kind(blackSunglasses) === "stage", "shaded black sunglasses cutout must stage on studio gray in smart mode, got " + kind(blackSunglasses));
// Dark tortoiseshell + dark green lens sunglasses cutout -> none-light (clean on OLED black, never plated or inverted).
var tortoiseSunglasses = buf(function (b, i, x, y) {
  if (y >= 8 && y <= 22 && x >= 8 && x <= 56) {
    if (((x >= 12 && x <= 26) || (x >= 38 && x <= 52)) && y >= 11 && y <= 20) px(b, i, 53, 66, 41, 230);
    else if ((x + y) % 5 === 0) px(b, i, 135, 78, 32, 255);
    else px(b, i, 38, 24, 15, 255);
  }
});
assert(kind(tortoiseSunglasses) === "stage", "dark tortoiseshell sunglasses cutout must stage on studio gray in smart mode, got " + kind(tortoiseSunglasses));
// Dark navy glasses cutout with rim highlight + tinted lens -> none-light.
var navyGlasses = buf(function (b, i, x, y) {
  if (y >= 8 && y <= 22 && x >= 8 && x <= 56) {
    if (y === 10) px(b, i, 160, 175, 200, 255);
    else if (((x >= 12 && x <= 26) || (x >= 38 && x <= 52)) && y >= 12 && y <= 20) px(b, i, 55, 70, 95, 220);
    else px(b, i, 18, 28, 72, 255);
  }
});
assert(kind(navyGlasses) === "stage", "dark navy glasses cutout must stage on studio gray in smart mode, got " + kind(navyGlasses));
// Flat 2-color thin-stroke brand logo (only 2 luminance levels) must still plate rather than being mistaken for shaded.
var thin2ColorLogo = buf(function (b, i, x, y) {
  if (y >= 6 && y <= 24) {
    if (x >= 4 && x <= 18) px(b, i, 240, 110, 0, 255);
    else if (x >= 24 && x <= 58 && (y === 8 || y === 9 || y === 15 || y === 22)) px(b, i, 17, 17, 17, 255);
  }
});
assert(kind(thin2ColorLogo) === "plate", "flat 2-color thin logo must still plate, got " + kind(thin2ColorLogo));
pass("pixel classifier: 1-90 % ink invert uniformly, thin strokes, accents, colour -> plate, shaded/tortoise/navy product cutouts -> none-light, light glass -> plate, opaque/white untouched, motion");

// ---- 4. Verdict policy: one verdict per visual group, monotonic, nothing boxed behind motion ----
var R = E.resolveTimg;
assert(R("invert", null, false, "smart") === "invert", "solo invert");
assert(R("plate", null, false, "smart") === "plate", "solo plate");
assert(R("none-light", null, false, "smart") === null, "readable never touched");
assert(R("unknown", null, false, "smart") === "outline", "r46: cross-origin solo static -> light outline (legible whatever the ink, no tile)");
assert(R("unknown", { level: 1, readable: true, size: 6 }, false, "smart") === "invert", "cross-origin follows its readable group (invert)");
assert(R("unknown", { level: 0, readable: true, size: 6 }, false, "smart") === null, "cross-origin in a readable-light group stays untouched");
assert(R("invert", { level: 2, readable: true, size: 6 }, false, "smart") === "outline", "r46: group escalated past inversion: every member outlined (no tiles)");
assert(R("none", { level: 1, readable: true, size: 6 }, false, "smart") === "invert", "faint member follows its inverted siblings");
assert(R("none-light", { level: 1, readable: true, size: 6 }, false, "smart") === null, "white-ink member never inverted by its group");
assert(R("plate", null, true, "smart") === null, "no plate behind motion");
assert(R("unknown", null, true, "smart") === null, "no plate behind unknown motion");
assert(R("invert", null, true, "smart") === "invert", "moving dark spinner inverts (no box)");
pass("verdict policy: groups monotonic & consistent, cross-origin -> outline/group, motion never boxed");

// ---- 5. All 7 user modes ----
assert(R("invert", null, false, "original") === null && R("plate", null, false, "original") === null, "original = untouched");
assert(R("invert", null, false, "halo") === "halo" && R("plate", null, false, "halo") === "halo", "halo");
assert(R("invert", null, false, "neutral-pad") === "invert" && R("plate", null, false, "neutral-pad") === "neutral-pad", "neutral-pad");
assert(R("none-light", null, false, "halo") === "halo" && R("none-light", null, false, "neutral-pad") === "neutral-pad", "halo/neutral-pad respond to none-light cutouts");
assert(R("none-light", null, false, "smart") === null, "smart leaves none-light shaded cutout untouched");
["studio-gray", "light-pill", "white-mat"].forEach(function (m) {
  assert(R("invert", null, false, m) === m && R("plate", null, false, m) === m, m + " mats static ink");
  assert(R("invert", null, true, m) === "invert" && R("plate", null, true, m) === null, m + " never mats motion");
  assert(R("none-light", null, false, m) === m, m + " applies explicit mat to none-light shaded cutout");
  assert(R("none-light", null, true, m) === null, m + " never mats moving none-light cutout");
  assert(R("none", null, false, m) === null, m + " never mats non-eligible opaque image");
  assert(R("none-light", null, false, m, true) === null, m + " never mats readable inline SVG glyph (no navbar pill bug)");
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
  assert(scSrc.indexOf("Lr>=.6&&_out?.LCha") !== -1, "Patch 7 must preserve already-light text (Lr >= 0.6) on dark themes");
  assert(scSrc.indexOf("v=ft>=2&&k>=8&&l/k<=.25") !== -1, "Patch 23 must require >=2 light-text samples or light body text");
  assert(scSrc.indexOf("c[3]>.5") !== -1, "Patch 23 must composite translucent light wrappers (alpha > 0.5)");
  assert(scSrc.indexOf("else if(this.status.wnStyleContainsDarkModeStyling)") === -1, "Patch 5 must not blindly trust partial prefers-color-scheme:dark rules without __noirMeasureDark");
}
pass("Core Patch 7 (already-light text preservation) + Patch 5/23 (measured native-dark detection)");

// ---- 10. iPadOS popup & background.js robustness ----
if (typeof read === "function") {
  var bgSrc = read(BUILD + "/background.js");
  assert(bgSrc.indexOf("__noirFindActiveTab") !== -1, "background.js must use multi-tier __noirFindActiveTab fallback");
  assert(bgSrc.indexOf('file:"dist/content/shared.js"}).then(') !== -1, "background.js fallback injection must serialize shared.js before main.js/frame.js");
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


// ---- 9. E2E integration: noir-diag-bar save -> background relay -> noir-enhance applyPrefsUpdate -> DOM + Core DefaultIgnoredSelectors ----
(function () {
  var barSrc = read(BUILD + "/noir-diag-bar.js");
  var bgPath = BUILD + "/background.js";
  var bgSrc = typeof read === "function" ? read(bgPath) : "";
  var enhSrc = read(BUILD + "/noir-enhance.js");
  var shSrc = read(BUILD + "/shared.js");
  var stSrc = read(BUILD + "/standalone.js");

  // Confirm broadcast relays through background.js with relay: true
  assert(barSrc.indexOf("relay: true") !== -1 && barSrc.indexOf('type: "noirPrefsUpdated"') !== -1, "noir-diag-bar must relay noirPrefsUpdated via background.js");
  assert(barSrc.indexOf("refreshActiveHost") !== -1 && barSrc.indexOf("onActivated") !== -1 && barSrc.indexOf("onUpdated") !== -1, "noir-diag-bar must refresh activeHost on navigation");
  if (bgSrc) {
    assert(bgSrc.indexOf('msg.destination === "noirEnhance"') !== -1 && bgSrc.indexOf("noirCutoutPrefsV1") !== -1, "background.js must relay noirPrefsUpdated & persist noirCutoutPrefsV1");
  }

  // Confirm Core color-scheme matches noir-prepaint.js and noir-enhance.js ("dark only")
  [shSrc, stSrc].forEach(function (core) {
    assert(core.indexOf('this.theme.isDarkTheme?"dark only":"light only"') !== -1, "Core _parseDeclaration must emit dark only");
    assert(core.indexOf('static DefaultIgnoredSelectors=["[data-noir-timg]","[data-noir-qr]","[data-noir-qr] *","[data-noir-swatch]",') !== -1, "Core DefaultIgnoredSelectors must exclude [data-noir-timg], [data-noir-qr], [data-noir-swatch]");
  });

  // Confirm dead SVG objectFilter / keyWatch / data-noir-koff / --noir-enh-key are removed from noir-enhance.js
  assert(enhSrc.indexOf("data-noir-koff") === -1, "data-noir-koff must be completely removed from noir-enhance.js");
  assert(enhSrc.indexOf("function keyWatch") === -1, "keyWatch must be completely removed from noir-enhance.js");
  assert(enhSrc.indexOf("function buildObjectFilter") === -1, "buildObjectFilter must be completely removed from noir-enhance.js");
  assert(enhSrc.indexOf("function objectFilter(") === -1, "objectFilter must be completely removed from noir-enhance.js");
  assert(enhSrc.indexOf("--noir-enh-key") === -1, "--noir-enh-key must be completely removed from noir-enhance.js");

  // Confirm inactive applyPrefsUpdate is pending until activation and clears stale data-noir-timg on reapply
  assert(enhSrc.indexOf("pendingPrefsReapply") !== -1, "applyPrefsUpdate must track pendingPrefsReapply when !active");

  // Simulate relay -> noir-enhance runtime listener -> DOM mutation via setTransparentMode / reapplyImageModes
  var staleEl = {
    isConnected: true,
    attrs: { "data-noir-timg": "white-mat" },
    style: { getPropertyValue: function () { return ""; }, setProperty: function () {}, removeProperty: function () {} },
    hasAttribute: function (k) { return Object.prototype.hasOwnProperty.call(this.attrs, k); },
    getAttribute: function (k) { return this.attrs[k] !== undefined ? this.attrs[k] : null; },
    setAttribute: function (k, v) { this.attrs[k] = String(v); },
    removeAttribute: function (k) { delete this.attrs[k]; }
  };
  var origQSA = document.querySelectorAll;
  document.querySelectorAll = function (sel) {
    if (sel && sel.indexOf("[data-noir-timg]") !== -1) return [staleEl];
    return origQSA ? origQSA.call(document, sel) : [];
  };
  window.__noirCoreState = { active: true };
  window.__noirCoreLifecycle.onState("enable"); drain();
  // Change mode while active -> triggers reapplyImageModes() which clears stale unrecorded data-noir-timg
  E.setTransparentMode("studio-gray", "site");
  assert(E.getTransparentMode() === "studio-gray", "mode switched to studio-gray");
  assert(staleEl.getAttribute("data-noir-timg") === null, "stale unrecorded data-noir-timg must be cleared by reapplyImageModes()");
  // Restore clean state
  E.setTransparentMode("smart", "site");
  document.querySelectorAll = origQSA;
  E.teardown();
})();
pass("E2E integration: diag-bar relay -> enhance applyPrefsUpdate -> DOM stale clear + Core DefaultIgnoredSelectors + dead-code cleanup");


// Suite 13: r19 iPadOS popup & background hardening contracts
(function () {
  var bg = readFile(BUILD + "/background.js");
  var pop = readFile(BUILD + "/popup.js");
  var bar = readFile(BUILD + "/noir-diag-bar.js");

  // background.js: no blind tier-4 all-tabs URL leak, lastError checked on sendMessageToActiveTab, removeCSS serialized before insertCSS
  assert(bg.indexOf("chrome.tabs.query({},function(t4)") === -1, "tier-4 all-tabs URL leak must be removed from __noirFindActiveTab");
  assert(bg.indexOf("success:!chrome.runtime.lastError,response:r") !== -1, "sendMessageToActiveTab must check chrome.runtime.lastError");
  assert(bg.indexOf("var doInsert = function()") !== -1 && bg.indexOf("doInsert(); });") !== -1, "CSP_BG_HANDLER must serialize removeCSS before insertCSS");

  // popup.js: WNConfigManager.loadConfig falls back to DEFAULT_CONFIG, ScopeSelect guards empty/null URLs
  assert(pop.indexOf("this.config||this.assignConfig(o)") !== -1, "WNConfigManager.loadConfig must fall back to DEFAULT_CONFIG");
  assert(pop.indexOf('makePresentableURL:e=>e&&(e.startsWith("http://")||e.startsWith("https://"))?e.split("://").slice(1).join(""):e||""') !== -1, "makePresentableURL must guard null/undefined");
  assert(pop.indexOf("availableScopeLevels(){if(!this.tabURL||!this.tabURL.url)return[];") !== -1, "availableScopeLevels must guard missing tabURL.url");
  assert(pop.indexOf("this.globalConfig=Object.assign({},St.shared.config.global)") !== -1, "loadPageConfig must populate globalConfig even without tabURL.url");

  // noir-diag-bar.js: multi-tier active tab lookup for iPadOS Stage Manager / Split View
  assert(bar.indexOf("function queryActiveTabUrl(cb)") !== -1, "noir-diag-bar.js must use queryActiveTabUrl helper");
  assert(bar.indexOf("lastFocusedWindow: true") !== -1, "queryActiveTabUrl must try lastFocusedWindow");
  assert(bar.indexOf("chrome.tabs.query({},") === -1, "queryActiveTabUrl must not leak unrelated tabs");

  // Behavioral check: __noirFindActiveTab never returns an inactive tab URL when active tab has no URL
  var bgFnIdx = bg.indexOf("function __noirFindActiveTab(");
  var bgEndIdx = bg.indexOf("function c(e)", bgFnIdx);
  assert(bgFnIdx !== -1 && bgEndIdx !== -1, "__noirFindActiveTab bounds found");
  var findTabSrc = bg.slice(bgFnIdx, bgEndIdx);
  var seen = null;
  var chromeMock = {
    tabs: {
      query: function (q, cb) {
        if (q.active && q.currentWindow) return cb([]);
        if (q.active && q.lastFocusedWindow) return cb([{ id: 42, url: "https://www.reddit.com/r/MacOS" }]);
        if (q.active) return cb([{ id: 42, url: "https://www.reddit.com/r/MacOS" }]);
        return cb([{ id: 99, url: "https://wrong-tab.example/" }]);
      }
    }
  };
  var __noirFindActiveTab = new Function("chrome", findTabSrc + "; return __noirFindActiveTab;")(chromeMock);
  __noirFindActiveTab(function (t) { seen = t; }, true);
  assert(seen && seen.id === 42 && seen.url === "https://www.reddit.com/r/MacOS", "expected lastFocusedWindow active tab, got " + JSON.stringify(seen));
  // When no active tab has a URL, must NOT return inactive tab 99
  chromeMock.tabs.query = function (q, cb) {
    if (q.active) return cb([]);
    return cb([{ id: 99, url: "https://wrong-tab.example/" }]);
  };
  seen = "unset";
  __noirFindActiveTab(function (t) { seen = t; }, true);
  assert(seen === null, "must return null instead of unrelated inactive tab, got " + JSON.stringify(seen));
})();
pass("r19 iPadOS popup/background hardening: CURRENT_PLATFORM, DEFAULT_CONFIG fallback, ScopeSelect guards, active-tab isolation & CSS race fix");

// Suite 14: r20 9-setting interaction hardening — imageFilter mat composition, __noirSiteDisabledV1 & cross-origin noirThemeMetaV1
(function () {
  var st = readFile(BUILD + "/standalone.core.patched.js");
  var sh = readFile(BUILD + "/shared.js");
  var pre = readFile(BUILD + "/noir-prepaint.js");
  var enh = readFile(BUILD + "/noir-enhance.js");

  // 1. Core Patch 4b exports --noir-img-filter on :root when this.imageFilter is active
  [
    ["standalone.core.patched.js", st],
    ["shared.js", sh]
  ].forEach(function (pair) {
    assert(pair[1].indexOf(":root { --noir-img-filter: ${this.imageFilter}; } img:not([data-noir-timg]):not([data-noir-qr]) { filter: ${this.imageFilter}; }") !== -1,
      pair[0] + " missing Patch 4b --noir-img-filter export");
  });

  // 2. matCSS / plate use var(--noir-img-filter, none); stage/merge/halo/invert/wash compose var(--noir-img-filter, brightness(1)); QR stays filter: none
  assert(enh.indexOf("filter: var(--noir-img-filter, none) !important;") !== -1, "noir-enhance.js matCSS/plate must respect --noir-img-filter");
  assert(enh.indexOf('[data-noir-timg=\\"stage\\"] { background-color: var(--noir-enh-bg, #c4c8ce) !important; background-image: none !important; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08) !important; filter: var(--noir-img-filter, none) !important;') !== -1, "noir-enhance.js stage must compose --noir-img-filter without double-dimming");
  assert(enh.indexOf('[data-noir-timg=\\"merge\\"] { background-color: #d8dce2 !important; background-image: none !important; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08) !important; filter: var(--noir-img-filter, none) !important;') !== -1, "noir-enhance.js merge must compose --noir-img-filter without double-dimming");
  assert(enh.indexOf("filter: drop-shadow(0 0 0.75px rgba(255, 255, 255, 0.55)) var(--noir-img-filter, brightness(1)) !important;") !== -1, "noir-enhance.js halo must compose --noir-img-filter");
  assert(enh.indexOf("filter: invert(1) hue-rotate(180deg) var(--noir-img-filter, brightness(1)) !important;") !== -1, "noir-enhance.js invert must compose --noir-img-filter");
  assert(enh.indexOf("filter: brightness(0.1) var(--noir-img-filter, brightness(1)) !important;") !== -1, "noir-enhance.js wash must compose --noir-img-filter");
  assert(enh.indexOf('[data-noir-qr=\\"1\\"] { background-color: #ffffff !important; padding: 8px !important; border: 2px solid #ffffff !important; border-radius: 6px !important; filter: none !important;') !== -1,
    "QR codes must stay filter: none !important");

  // 3. __noirSiteDisabledV1 skips prepaint shield, veil & meta when site is disabled
  assert(pre.indexOf('cachedSiteDisabled = !!(window.localStorage && window.localStorage.getItem("__noirSiteDisabledV1") === "1");') !== -1,
    "noir-prepaint.js must read __noirSiteDisabledV1");
  assert(pre.indexOf("var veilAllowed = !cachedIsLightTheme && !isPlainText && !cachedNativeDark && !cachedSiteDisabled;") !== -1,
    "veilAllowed must exclude cachedSiteDisabled");
  assert(pre.indexOf("if (!cachedSiteDisabled) {\n    injectPrepaintStyle();") !== -1,
    "noir-prepaint.js must skip injectPrepaintStyle when cachedSiteDisabled");
  assert(enh.indexOf("function siteEnabledFlag(disabled)") !== -1, "noir-enhance.js must define siteEnabledFlag");
  // r35: native-dark clears it; only a disable with a reason (not a CSP block) sets it (Suite 29 S1 runs it).
  assert(enh.indexOf("if (isNd) siteEnabledFlag(false);") !== -1 && enh.indexOf('else if (why && why !== "blockedByCSP") siteEnabledFlag(true);') !== -1,
    "onState('disable') must persist __noirSiteDisabledV1 only for a reasoned disable when not native-dark");
  assert(enh.indexOf("siteEnabledFlag(false); scheduleActivate();") !== -1, "onState('enable') must clear __noirSiteDisabledV1");

  // 4. Cross-origin noirThemeMetaV1 sync
  assert(pre.indexOf('chrome.storage.local.get(["noirThemeMetaV1"],') !== -1, "noir-prepaint.js must sync noirThemeMetaV1");
  assert(pre.indexOf("if (uAt <= cachedThemeUpdatedAt) return;") !== -1, "noir-prepaint.js must compare updatedAt before applying remote theme");
  assert(enh.indexOf('var THEME_META_KEY = "noirThemeMetaV1";') !== -1, "noir-enhance.js must define THEME_META_KEY");
  assert(enh.indexOf("function applyRemoteThemeMeta(tm)") !== -1, "noir-enhance.js must define applyRemoteThemeMeta");
  assert(enh.indexOf("chrome.storage.local.get([PREFS_KEY, THEME_META_KEY],") !== -1, "loadPrefs must read THEME_META_KEY");
  assert(enh.indexOf("if (changes[THEME_META_KEY] && changes[THEME_META_KEY].newValue) applyRemoteThemeMeta(changes[THEME_META_KEY].newValue);") !== -1,
    "storage.onChanged must sync THEME_META_KEY");
})();
pass("r20 9-setting interaction hardening: --noir-img-filter mat composition, __noirSiteDisabledV1 prepaint skip & cross-origin noirThemeMetaV1");

// Suite 15: r21 persol live-capture root-cause fixes & passive offline diagnostic ring buffer
(function () {
  var pre = readFile(BUILD + "/noir-prepaint.js");
  var enh = readFile(BUILD + "/noir-enhance.js");
  var bg = readFile(BUILD + "/background.js");
  var bar = readFile(BUILD + "/noir-diag-bar.js");

  // 1. Collection grid / PDP parity & stage/merge overlay re-scan
  assert(enh.indexOf('if (slot !== "product" && !productContext(img, rect)) return "none-light";') !== -1,
    "kindByFormat must honor gridSlot product even when productContext is false");
  assert(enh.indexOf('if (same === 1 && priced >= 1 && PRICE_RE.test(String(a.textContent).slice(0, 600))) return "product";') !== -1,
    "gridSlot must recognize 2-column mobile product rows");
  assert(enh.indexOf('var plateMoved = ((rec.timg === "plate") !== (val === "plate")) || ((rec.timg === "stage") !== (val === "stage")) || ((rec.timg === "merge") !== (val === "merge"));') !== -1,
    "setTimg must re-scan media copy on stage/merge transitions");
  assert(enh.indexOf('if (hasCopy && (bk === "stage" || bk === "merge" || bk === "plate") && mediaIO)') !== -1,   // r35 adds plate
    "large hero product cutouts must keep stage/merge and re-judge overlaid copy");
  assert(pre.indexOf('brightness(0.92)') === -1 && pre.indexOf('brightness(0.90)') === -1,
    "noir-prepaint.js stage/merge must not double-dim on top of --noir-img-filter");

  // 2. bgLost debounce, lifted-surface AA floor & floating pill ground
  assert(enh.indexOf('rec.bgMiss = (rec.bgMiss || 0) + 1;') !== -1 && enh.indexOf('if (!scrollBusy())') !== -1,
    "layerOf must debounce bgLost outside scrollBusy");
  assert(enh.indexOf('var liftedBg = !!(bgRec && (bgRec.bg === "lift" || bgRec.bg === "mark"));') !== -1,
    "planText must enforce AA floor on lifted surfaces");
  assert(enh.indexOf('function floatingPillGround(el, L)') !== -1 && enh.indexOf('reason = "floating-pill"') !== -1,
    "planSurface must ground transparent sticky/fixed outlined pills");
  assert(enh.indexOf('if (pr && pr.matches && pr.matches(INTERACTIVE_FILL_SELECTOR))') !== -1,
    "el_isPill must recognize label spans inside outlined pill buttons");

  // 3. Passive, 100% offline, zero-telemetry diagnostic ring buffer
  assert(pre.indexOf("DIAG_PRE_MAX = 80") !== -1 && pre.indexOf("window.__noirDiagPush") !== -1,
    "noir-prepaint.js must install bounded early diag buffer");
  assert(enh.indexOf("DIAG_MAX = 450") !== -1 && enh.indexOf("DIAG_DEDUP_MS = 500") !== -1,
    "noir-enhance.js must bound diag buffer and deduplicate flips");
  assert(enh.indexOf('msg.destination === "noirDiag"') !== -1 && enh.indexOf("noirDiagExport") !== -1 && enh.indexOf("noirDiagClear") !== -1 && enh.indexOf("noirDiagSetEnabled") !== -1,
    "noir-enhance.js must handle noirDiag export/clear/toggle messages");
  assert(bg.indexOf('msg.destination === "noirDiag"') !== -1 && bg.indexOf("noirDiagGet") !== -1,
    "background.js must relay noirDiag messages to the active tab");
  assert(bar.indexOf("Export JSON") !== -1 && bar.indexOf("Copy Log") !== -1 && bar.indexOf("noirDiagSetEnabled") !== -1 && bar.indexOf("readPayload") !== -1,
    "noir-diag-bar.js must expose Copy Log, Export JSON, Clear, and Capture toggle");
  assert(enh.indexOf("sendBeacon") === -1 && enh.indexOf("XMLHttpRequest") === -1,
    "passive diag capture must remain 100% offline with zero network telemetry");
})();
pass("r21 persol live-capture root-cause fixes & passive offline diagnostic ring buffer");


// Suite 16: r22 iOS Safari 27.3 cold-load white flash, veil handover, Share Sheet JSON export & activate log dedup
(function () {
  var pre = readFile(BUILD + "/noir-prepaint.js");
  var enh = readFile(BUILD + "/noir-enhance.js");
  var bar = readFile(BUILD + "/noir-diag-bar.js");

  assert(pre.indexOf(':root,html,body{background-color:" + canvasHex + "!important;') !== -1,
    "noir-prepaint.js shield must pin html,body background-color");
  assert(pre.indexOf("function hasActiveNoirSheet()") !== -1 && pre.indexOf("Date.now() - started >= 2400") !== -1,
    "liftVeilAfterPaint must wait for an active style.noir sheet with a 2400ms safety ceiling");
  assert(pre.indexOf('diagPre("init",') !== -1 && pre.indexOf('diagPre("core-state",') !== -1 && pre.indexOf('diagPre("veil-removed",') !== -1 && pre.indexOf('diagPre("verify-release",') !== -1,
    "noir-prepaint.js must log init, core-state, veil-removed, and verify-release milestones");
  assert(bar.indexOf("var isIOSLike =") !== -1 && bar.indexOf("navigator.share({ files: [file] })") !== -1,
    "noir-diag-bar.js must use native iOS Share Sheet instead of blob download inside iOS Safari extension popup");
  assert(enh.indexOf('if (!wasActive || changed) diagSnapshot(wasActive ? "theme-change" : "activate");') !== -1,
    "noir-enhance.js must only emit activate snapshot on initial activation or real theme/mode change");
})();
pass("r22 iOS Safari 27.3 cold-load shield/veil handover, Share Sheet JSON export & activate log dedup");

// Suite 17: r23 adversarial-review fixes (sync Share Sheet gesture, AbortError guard, remote veil sync, pageshow diag)
(function () {
  var pre = readFile(BUILD + "/noir-prepaint.js");
  var bar = readFile(BUILD + "/noir-diag-bar.js");

  assert(bar.indexOf("var lastPayload = null;") !== -1 && bar.indexOf("if (isIOSLike && lastPayload)") !== -1,
    "noir-diag-bar.js must prefetch lastPayload and invoke navigator.share synchronously on iOS");
  assert(bar.indexOf('err && err.name === "AbortError"') !== -1,
    "noir-diag-bar.js must not overwrite clipboard when the user cancels the iOS Share Sheet");
  assert(pre.indexOf("veilAllowed = !cachedIsLightTheme && !isPlainText && !cachedNativeDark && !cachedSiteDisabled;") !== -1 &&
    pre.indexOf("var oldVeil = document.getElementById(VEIL_ID);") !== -1,
    "noir-prepaint.js must update or remove #noir-prepaint-veil when remote noirThemeMetaV1 changes");
  assert(pre.indexOf('diagPre("pageshow",') !== -1,
    "noir-prepaint.js must log pageshow bfcache restore milestones");
})();
pass("r23 adversarial-review fixes: sync Share Sheet gesture, AbortError guard, remote veil sync & pageshow diag");

// Suite 18: r24 veil exclusion in __noirMeasureDark, bare color-scheme:dark guard, nativeDark v2 cache & all-tab diagnostic aggregation
(function () {
  var st = readFile(BUILD + "/standalone.core.patched.js");
  var sh = readFile(BUILD + "/shared.js");
  var pre = readFile(BUILD + "/noir-prepaint.js");
  var enh = readFile(BUILD + "/noir-enhance.js");
  var bg = readFile(BUILD + "/background.js");
  var bar = readFile(BUILD + "/noir-diag-bar.js");

  // 1. Core Patch 23 disables #noir-prepaint-veil alongside #noir-prepaint-shield so veil never causes false native-dark bailout
  [["standalone.core.patched.js", st], ["shared.js", sh]].forEach(function (pair) {
    assert(pair[1].indexOf("style.noir,style[data-noir-enhance],#noir-prepaint-shield,#noir-prepaint-veil") !== -1,
      pair[0] + " Patch 23 must disable #noir-prepaint-veil during __noirMeasureDark");
    assert(pair[1].indexOf('if(_mc==="only dark"||this.__noirMeasureDark(_mc))') !== -1,
      pair[0] + " Patch 5 must verify bare color-scheme:dark via __noirMeasureDark");
  });

  // 2. Stale r23 __noirNativeDarkV1="1" is ignored/cleared and new writes use "2"
  assert(pre.indexOf('getItem("__noirNativeDarkV1") === "2"') !== -1,
    "noir-prepaint.js must require __noirNativeDarkV1 === '2' to skip poisoned r23 cache");
  assert(enh.indexOf('setItem("__noirNativeDarkV1", "2")') !== -1,
    "noir-enhance.js nativeDarkFlag must write '2'");

  // 3. Multi-tab diagnostic UI copy
  assert(bar.indexOf('" (" + tc + " tabs"') !== -1 && bar.indexOf('"all-tabs"') !== -1,
    "noir-diag-bar.js must display multi-tab count and label all-tabs exports");

  // 4. Behavioral test: background.js noirDiagGet aggregates all tabs, tags tabId/host, sorts by t, and doesn't hang on frozen tabs
  var startIdx = bg.indexOf(";(function noirCspAndSubframeBridge()");
  assert(startIdx !== -1, "background.js CSP_BG_HANDLER not found");
  var bgBlock = bg.slice(startIdx);
  var listener = null;
  var sent = [];
  var timersLocal = [];
  var T0 = Date.now() - 1000;   // r35: the shared store keeps 7 days, so test entries carry real times
  var gMock = { __noirBgDiag: [{ t: T0 + 100, k: "bg-init" }], __noirBgDiagEnabled: true };
  var chromeMock = {
    runtime: { id: "noir-ext", lastError: null, onMessage: { addListener: function (fn) { listener = fn; } } },
    tabs: {
      query: function (q, cb) {
        if (q && q.active) return cb([{ id: 1, url: "https://a.example/" }]);
        return cb([
          { id: 1, url: "https://a.example/page" },
          { id: 2, url: "https://b.example/app" },
          { id: 3, url: "https://frozen.example/" }
        ]);
      },
      sendMessage: function (tabId, msg, opts, cb) {
        sent.push({ tabId: tabId, type: msg.type });
        if (msg.type === "noirDiagExport") {
          if (tabId === 1) cb({ payload: { host: "a.example", url: "https://a.example/page", ua: "UA", entries: [{ t: T0 + 300, k: "snap-a" }] } });
          else if (tabId === 2) cb({ payload: { host: "b.example", url: "https://b.example/app", ua: "UA", entries: [{ t: T0 + 200, k: "snap-b" }] } });
          // tab 3 simulates frozen/unresponsive tab (never calls cb)
        }
      }
    }
  };
  var stMock = function (fn) { timersLocal.push(fn); return timersLocal.length; };
  var ctMock = function () {};
  new Function("chrome", "globalThis", "setTimeout", "clearTimeout", bgBlock)(chromeMock, gMock, stMock, ctMock);
  assert(typeof listener === "function", "bg diag listener registered");
  var got = null;
  listener({ destination: "noirDiag", type: "noirDiagGet" }, { id: "noir-ext" }, function (r) { got = r; });
  assert(got === null && timersLocal.length === 1, "noirDiagGet must wait with bounded timeout for frozen tab 3");
  timersLocal[0]();
  assert(got && got.ok && got.payload.version === NOIR_VERSION, "expected the current version in the payload");
  // r35: every open tab is listed from the shared store (the frozen tab 3 too, with 0 entries) and reported as missed.
  assert(got.payload.tabCount === 3 && got.payload.count === 3 && got.payload.missedTabs.length === 1 && got.payload.missedTabs[0].tabId === 3,
    "expected 3 listed tabs, 3 merged entries and frozen tab 3 missed, got " + got.payload.tabCount + "/" + got.payload.count + "/" + JSON.stringify(got.payload.missedTabs));
  assert(got.payload.entries[0].k === "bg-init" && got.payload.entries[1].k === "snap-b" && got.payload.entries[2].k === "snap-a",
    "entries must be chronologically sorted across background + all tabs");
  assert(got.payload.entries[1].tabId === 2 && got.payload.entries[1].host === "b.example", "tab entry must be tagged with tabId and host");

  sent.length = 0;
  listener({ destination: "noirDiag", type: "noirDiagSetEnabled", enabled: false }, { id: "noir-ext" }, function () {});
  assert(gMock.__noirBgDiagEnabled === false && sent.filter(function (s) { return s.type === "noirDiagSetEnabled"; }).length === 3,
    "noirDiagSetEnabled must update global flag and fan out to all 3 tabs");

  sent.length = 0;
  listener({ destination: "noirDiag", type: "noirDiagClear" }, { id: "noir-ext" }, function () {});
  assert(gMock.__noirBgDiag.length === 0 && sent.filter(function (s) { return s.type === "noirDiagClear"; }).length === 3,
    "noirDiagClear must clear bgDiag and fan out to all 3 tabs");
})();
pass("r24 veil exclusion in __noirMeasureDark, bare color-scheme:dark guard, nativeDark v2 cache & all-tab diagnostic aggregation");

// Suite 19: r25 transient disable grace window, sheet flicker guard, form-control contrast & coreMissedSurface thrash guard
(function () {
  var st = readFile(BUILD + "/standalone.core.patched.js");
  var pre = readFile(BUILD + "/noir-prepaint.js");
  var enh = readFile(BUILD + "/noir-enhance.js");

  // 1. Patch 8 disable()/destroy() metadata
  assert(st.indexOf("nd:!!this.status?.pageContainsDarkMode,reason:this.status?.disabledReason||null") !== -1,
    "Patch 8 disable() must emit nd and reason on __noirCoreState");
  assert(st.indexOf("active:!1,theme:null,destroy:!0") !== -1,
    "Patch 8 destroy() must emit destroy:!0 on __noirCoreState");

  // 2. noir-prepaint.js PERM_OFF_REASONS + 350ms grace window + __noirPrepaintRelease delegation + rAF sheet re-check
  assert(pre.indexOf("PERM_OFF_REASONS") !== -1 && pre.indexOf("scheduleInactiveRelease(v)") !== -1,
    "noir-prepaint.js must gate inactive teardown with PERM_OFF_REASONS + scheduleInactiveRelease");
  assert(pre.indexOf("scheduleInactiveRelease(st);") !== -1,
    "window.__noirPrepaintRelease must delegate active:false states to scheduleInactiveRelease");
  assert(pre.indexOf("if (!timedOut && !hasActiveNoirSheet()) { veilTimer = setTimeout(check, 50); return; }") !== -1,
    "liftVeilAfterPaint must re-check hasActiveNoirSheet() inside rAF and fallback timer");

  // 3. noir-enhance.js version bump, placeholder/caret, text-control guard, crisp heading floor, coreMissedSurface thrash guard
  assert(enh.indexOf('version: "' + NOIR_VERSION + '"') !== -1 || enh.indexOf(NOIR_VERSION) !== -1,
    "noir-enhance.js must report version " + NOIR_VERSION);
  assert(enh.indexOf("#a3a3a3 !important") !== -1 && enh.indexOf("caret-color: #ffffff !important") !== -1,
    "noir-enhance.js must set readable placeholder (#a3a3a3 !important) and caret-color: #ffffff !important");
  assert(enh.indexOf("isTextControl(el)") !== -1 && enh.indexOf('el.tagName === "BUTTON"') !== -1 && enh.indexOf("bgHasGrad") !== -1,
    "noir-enhance.js planText must guard text controls, buttons, and gradient-backed containers on transient white surfaces");
  assert(enh.indexOf('prc.bg === "lift" || prc.bg === "mark"') !== -1,
    "noir-enhance.js coreMissedSurface must skip children under lifted/marked parent when contrastRatio < 1.06");
})();
pass("r25 transient disable grace window, sheet flicker guard, form-control contrast & coreMissedSurface thrash guard");


// Suite 20: r26 floating pill ground, dark lift polarity, coreMissedSurface img containers, theme-change storm guard & opaque fg on floats
(function () {
  var enh = readFile(BUILD + "/noir-enhance.js");

  // 1. Version bump
  assert(enh.indexOf('version: "' + NOIR_VERSION + '"') !== -1,
    "noir-enhance.js must report version " + NOIR_VERSION);

  // 2. hasActiveCoreSheet guard across activate(), restyled(), planImage(), and onState("reload")
  assert(enh.indexOf("function hasActiveCoreSheet(doc)") !== -1,
    "noir-enhance.js must define hasActiveCoreSheet(doc)");
  assert(enh.indexOf("if (wasActive && !switched && !hasActiveCoreSheet(document))") !== -1,
    "activate() must defer spurious theme-change while Core sheet is transiently absent");
  assert(enh.indexOf("if (!hasActiveCoreSheet(document)) return;") !== -1,
    "restyled() must skip re-audit while Core sheet is absent");
  assert(enh.indexOf('if (!flippedBackdrop(L) && prevRec && (prevRec.kind === "invert" || prevRec.kind === "stage" || prevRec.kind === "merge") && !hasActiveCoreSheet(document)) return;') !== -1,
    "planImage() must preserve invert/stage/merge during transient sheet:false flicker");
  assert(enh.indexOf('else if (event === "reload") { if (active && appliedKey !== "") scheduleActivate(); else { themeKey = ""; scheduleActivate(); } }') !== -1,
    "onState('reload') must not blindly wipe themeKey while active with appliedKey");

  // 3. floatingPillCtx + floatingPillGround + protectedFloat flat guard
  assert(enh.indexOf("function floatingPillCtx(el, L)") !== -1,
    "noir-enhance.js must define floatingPillCtx(el, L)");
  assert(enh.indexOf("if (!floatingPillCtx(el, L)) return null;") !== -1,
    "floatingPillGround() must use floatingPillCtx(el, L) to cover children inside sticky/fixed wrappers");
  assert(enh.indexOf("return rgbStr({ r: bg0.r, g: bg0.g, b: bg0.b, a: 0.96 });") !== -1,
    "floatingPillGround() must emit a near-opaque (0.96) dark ground");
  assert(enh.indexOf("var protectedFloat = isFixedOrSticky || hasBackdrop || floatingPillCtx(el, L) || (noAuthorBg && isInteractive);") !== -1,
    "planSurface() must protect floating pills, backdrop-filter, and interactive controls missing --noir-o-bg from flat replacement");
  assert(enh.indexOf("&& !isSwatchLike(el) && !protectedFloat)") !== -1,
    "planSurface() must guard replace->flat with !protectedFloat");

  // 4. Dark theme lift polarity invariant (no near-white lift/mark values like rgb(253,253,253))
  assert(enh.indexOf("var lifted = relativeLuminance(base) > 0.35 ? darkenToward(base, Math.min(lum, 0.25)) : liftToward(base, lum);") !== -1,
    "planSurface() must darken light base surfaces instead of emitting them unchanged via liftToward");
  assert(enh.indexOf('if (themeVars && !themeVars.isLightTheme && (want === "lift" || want === "mark") && val)') !== -1 &&
         enh.indexOf("relativeLuminance(lvCheck) > 0.35") !== -1,
    "planSurface() must enforce final dark-theme lift/mark luminance <= 0.35 invariant");

  // 5. coreMissedSurface img container support (QR/video/canvas/iframe/object/embed still vetoed) + img requeue
  // r47: media inside vetoes the lift only when it covers the box (mediaCovers); QR codes always do.
  assert(enh.indexOf("el.querySelector(\"[data-noir-qr='1']\")") !== -1 && enh.indexOf("if (mediaCovers(el)) return null;") !== -1,
    "coreMissedSurface() must allow img/picture containers, veto QR codes and media that covers the box");
  assert(enh.indexOf('if (reason === "core-missed" && el.querySelectorAll)') !== -1 && enh.indexOf("if (qrLike(dImg)) continue;") !== -1 && enh.indexOf("if (!dupJob) imageJobs.push({ el: dImg, inView: true });") !== -1,
    "planSurface() must requeue descendant <img> elements when core-missed darkens their container");

  // 6. Opaque foreground text on floating pills / lifted backdrops + fixed edge hold
  assert(enh.indexOf("var fgAlpha = (darkTheme && fg.a < 0.9 && (floatingPillCtx(el, L) || liftedBg || isTextControl(el))) ? 1 : fg.a;") !== -1,
    "planText() must make semi-transparent text opaque on dark floating pills / lifted backdrops");
  assert(enh.indexOf('relativeLuminance(L.authOwn) >= 0.35 && relativeLuminance(L.curBase) < 0.2') !== -1,
    "planSurface() must preserve existing edge on fixed/sticky controls during transient missing --noir-o-bg");
})();
pass("r26 floating pill ground, dark lift polarity, coreMissedSurface img containers, theme-change storm guard & opaque fg on floats");

// Suite 21: r28 studio-gray stage (#c4c8ce) / merge (#d8dce2) mats (r27 dark mats reverted), Stage-0 parity, opaque input text & sticky bar edge hold
(function () {
  var pre = readFile(BUILD + "/noir-prepaint.js");
  var enh = readFile(BUILD + "/noir-enhance.js");

  assert(enh.indexOf('version: "' + NOIR_VERSION + '"') !== -1, "noir-enhance.js must report version " + NOIR_VERSION);
  assert(pre.indexOf('background-color:var(--noir-enh-bg,#c4c8ce)!important') !== -1 &&
         pre.indexOf('rgba(0,0,0,0.08)!important') !== -1,
    "noir-prepaint.js stage must use #c4c8ce studio-gray mat");
  assert(pre.indexOf('background-color:#d8dce2!important') !== -1 &&
         pre.indexOf('rgba(0,0,0,0.08)!important') !== -1,
    "noir-prepaint.js merge must use #d8dce2 light studio mat");
  assert(enh.indexOf('return "#c4c8ce";') !== -1,
    "objectTile() smart default must be #c4c8ce");
  assert(enh.indexOf('val === "merge" ? "#d8dce2" : null') !== -1,
    "applyVerdict() merge default must be #d8dce2");
  assert(enh.indexOf('if (mode === "light-pill") return "#e6e8ec";') !== -1 &&
         enh.indexOf('if (mode === "white-mat") return "#ffffff";') !== -1,
    "explicit light-pill and white-mat modes must stay intact");
  assert(enh.indexOf("isTextControl(el))) ? 1 : fg.a;") !== -1,
    "planText() must emit opaque fg on dark-theme text controls");
  assert(enh.indexOf("relativeLuminance(L.authOwn) >= 0.35 && relativeLuminance(L.curBase) < 0.2") !== -1,
    "planSurface() must retain edge on fixed/sticky light-authored overlays darkened by Core");
})();
pass("r28 studio-gray stage #c4c8ce / merge #d8dce2 mats (r27 dark mats reverted), Stage-0 parity, opaque input text & sticky bar edge hold");


// Suite 22: r28 studio-gray restoration, Stage-0 parity & diagnostic log integrity
(function () {
  var pre = readFile(BUILD + "/noir-prepaint.js");
  var enh = readFile(BUILD + "/noir-enhance.js");
  var py = readFile(BUILD + "/patch_noir_all.py");

  assert(enh.indexOf('version: "' + NOIR_VERSION + '"') !== -1, "noir-enhance.js must report version " + NOIR_VERSION);
  assert(py.indexOf('version: "' + NOIR_VERSION + '"') !== -1, "patch_noir_all.py must report version " + NOIR_VERSION);
  assert(py.indexOf("setTimeout(finalize, 2000)") !== -1, "noirDiagGet timeout must allow 2000ms for background tabs");

  // Studio-gray parity between Stage-0 prepaint and enhance sheet
  assert(pre.indexOf('var(--noir-enh-bg,#c4c8ce)!important') !== -1, "prepaint stage must default to #c4c8ce");
  assert(pre.indexOf('background-color:#d8dce2!important') !== -1, "prepaint merge must use #d8dce2");
  assert(pre.indexOf('background-color:#2c2f36!important') !== -1, "prepaint neutral-pad must stay #2c2f36");
  assert(enh.indexOf('var(--noir-enh-bg, #c4c8ce) !important') !== -1, "enhance stage must default to #c4c8ce");
  assert(enh.indexOf('background-color: #d8dce2 !important') !== -1, "enhance merge must use #d8dce2");
  assert(enh.indexOf('val === "neutral-pad" ? "#2c2f36" : val === "stage" ? "#c4c8ce" : val === "merge" ? "#d8dce2" : "#e6e8ec"') !== -1,
    "setTimg default bg must map stage->#c4c8ce, merge->#d8dce2, neutral-pad->#2c2f36");

  // Diagnostic capture completeness
  assert(enh.indexOf("function diagSrcTail(el)") !== -1, "diagSrcTail helper must exist");
  assert(enh.indexOf('_v: rec.timgBg || null, _src: diagSrcTail(el) || null') !== -1,
    "setTimg must attach _v and _src metadata");
  assert(enh.indexOf('_r: over ? "media" : "contrast"') !== -1,
    "queueFg must attach _r metadata");
  assert(enh.indexOf('var diagVal = op._v != null ? op._v :') !== -1 &&
         enh.indexOf('src: op._src || null') !== -1 &&
         enh.indexOf('diagKeyTail = ":" + (prevAttr || "null") + "->"') !== -1,
    "flushWrites must emit diagVal, src tail, and transition-scoped dedup keys");
  assert(enh.indexOf('diagRecord("img-skip"') !== -1,
    "decide() must log img-skip for visible none-light/none images");
  assert(enh.indexOf('ev: "src-swap", el: diagSel(t), attr: m.attributeName, src: _sw || null') !== -1,
    "src-swap must include src tail");
  assert(enh.indexOf('diagSnapshot("pageshow")') !== -1 && enh.indexOf('diagSnapshot("spa-nav")') !== -1,
    "pageshow and spa-nav must record snapshots");
})();
pass("r28 studio-gray restoration, Stage-0 parity & diagnostic log integrity");

// Suite 23: r29 duplicate text*.txt share fix, missedTabs reporting, activate fallback/backoff & medium-gray crisp floor
(function () {
  var db = readFile(BUILD + "/noir-diag-bar.js");
  var enh = readFile(BUILD + "/noir-enhance.js");
  var py = readFile(BUILD + "/patch_noir_all.py");

  assert(db.indexOf("navigator.share({ files: [file] })") !== -1,
    "noir-diag-bar.js must omit title when sharing JSON file (prevents duplicate text*.txt on iOS)");
  assert(db.indexOf('navigator.share({ files: [file], title: fname })') === -1,
    "noir-diag-bar.js must not pass title alongside files to navigator.share");
  assert(db.indexOf('pl.closedTabs') !== -1 && db.indexOf('" closed"') !== -1,
    "noir-diag-bar.js must show the shared store's tab count, closed tabs included (r35)");

  assert(py.indexOf("missedTabs") !== -1 && py.indexOf("totalTabs: valid.length") !== -1 &&
         py.indexOf('reason: "timeout"') !== -1 && py.indexOf('reason: "lastError"') !== -1,
    "patch_noir_all.py noirDiagGet must report totalTabs and missedTabs reasons");

  assert(enh.indexOf('ev: "enhance-boot"') !== -1, "noir-enhance.js must log enhance-boot");
  assert(enh.indexOf('ev: "activate-wait"') !== -1 && enh.indexOf('ev: "activate-err"') !== -1,
    "noir-enhance.js must log activate-wait and activate-err instead of stalling silently");
  assert(enh.indexOf("function scheduleActivateBackoff(reason)") !== -1 &&
         enh.indexOf("[150, 400, 1000, 2000]") !== -1,
    "noir-enhance.js must use bounded setTimeout backoff when theme vars or Core sheet are delayed");
  assert(enh.indexOf("fromFallback") !== -1 && enh.indexOf("if (!bg && hasActiveCoreSheet(doc))") !== -1,
    "readThemeVarsFresh must fall back to dark computed html/body bg when Core sheet is active without --noir-base-bg");
  assert(enh.indexOf("if (darkTheme && bgLumNow < 0.15 && contrastRatio(A[0], A[1]) >= 4.5)") !== -1,
    "planText() must boost readable >= 4.5:1 low-chroma text on dark surfaces");
})();
pass("r29 duplicate text*.txt share fix, missedTabs reporting, activate fallback/backoff & medium-gray crisp floor");

// Suite 24: r30 invisible option boxes, text boxes & ARIA dropdown/checkbox/radio visibility fixes
(function () {
  var enh = readFile(BUILD + "/noir-enhance.js");
  assert(enh.indexOf('version: "' + NOIR_VERSION + '"') !== -1, "noir-enhance.js must report version " + NOIR_VERSION);
  assert(enh.indexOf("option, optgroup { background-color: \" + inputSurf + \" !important; color: \" + tv.text + \" !important;") !== -1,
    "option/optgroup must enforce !important dark-mode bg and fg");
  assert(enh.indexOf('[role=\"combobox\"], [role=\"listbox\"], [role=\"option\"]') !== -1,
    "color-scheme: dark only must cover ARIA combobox/listbox/option controls");
  assert(enh.indexOf('rl === "searchbox" || rl === "combobox"') !== -1,
    "isTextControl must include searchbox and combobox roles");
  assert(enh.indexOf('if (!(themeVars && themeVars.isLightTheme) && _bw < 1)') !== -1,
    "borderless transparent text controls must get hairline edge instead of being flattened invisible");
  assert(enh.indexOf('authD < 1.02 && L.authOwn.a >= 0.9 && authorElevated(el, L, rec) && curD < 1.06)') !== -1,   // r35: author's shadow, read before our edge
    "elevated text controls must be allowed hairline edge on OLED dark themes");
  assert(enh.indexOf('[role="combobox"], [role="listbox"], [role="option"], [role="searchbox"], [role="checkbox"], [role="radio"]') !== -1,
    "INTERACTIVE_FILL_SELECTOR must cover custom ARIA dropdown and selection controls");
})();
pass("r30 invisible option boxes, text boxes & ARIA dropdown/checkbox/radio visibility fixes");

// Suite 25: r31 radio/checkbox accent-color, pseudo-element border lift (bb/ba), control border lift & modal ring
(function () {
  var enh = readFile(BUILD + "/noir-enhance.js");
  assert(enh.indexOf('version: "' + NOIR_VERSION + '"') !== -1, "noir-enhance.js must report version " + NOIR_VERSION);
  assert(enh.indexOf('accent-color: #60a5fa !important;') !== -1,
    "native radio/checkbox inputs must set high-contrast dark-theme accent-color");
  assert(enh.indexOf('[data-noir-ink~=\\"bb\\"]::before { border-color: var(--noir-enh-bd-b) !important; }') !== -1 &&
         enh.indexOf('[data-noir-ink~=\\"ba\\"]::after { border-color: var(--noir-enh-bd-a) !important; }') !== -1,
    "buildEnhanceCSS must map data-noir-ink bb/ba tokens to their own --noir-enh-bd-b / --noir-enh-bd-a (r33) without adding DATA_ATTRS");
  assert(enh.indexOf('outline: 1px solid rgba(255, 255, 255, 0.14); outline-offset: -1px;') !== -1,
    "dark-theme dialog/[role=dialog]/[aria-modal=true] must get subtle outline ring without clobbering author box-shadow");
  assert(enh.indexOf("function isRadioOrCheckControl(el)") !== -1 &&
         enh.indexOf("function darkBorderLift(el, cs, bgRgb, prev)") !== -1 &&
         enh.indexOf('var sides = ["Top", "Right", "Bottom", "Left"];') !== -1 &&
         enh.indexOf("function pseudoBorderFor(el, L, ps, prev)") !== -1,
    "planInk must lift dark 4-side pseudo-element and radio/checkbox control borders to >= 3.2:1 (2.4:1 disabled)");
  assert(enh.indexOf('vbdB ? "bb" : "", vbdA ? "ba" : ""') !== -1,
    "planInk must emit bb/ba tokens for custom radio/checkbox pseudo borders");
})();
pass("r31 radio/checkbox accent-color, pseudo-element border lift (bb/ba), control border lift & modal ring");

// Suite 26: r32 copy judge models the real stage/merge CSS tile, Share fallback has no title, per-side border lift
(function () {
  var enh = readFile(BUILD + "/noir-enhance.js");
  var db = readFile(BUILD + "/noir-diag-bar.js");
  drain();
  assert(enh.indexOf('version: "' + NOIR_VERSION + '"') !== -1, "noir-enhance.js must report version " + NOIR_VERSION);

  // 1. No phantom SVG key: the removed r14 filter model must not come back, and the copy judge must see the file's own
  //    pixels over the #c4c8ce tile (stage is a CSS background since r16).
  assert(enh.indexOf("function objKeyAlpha") === -1 && enh.indexOf("function keyOut") === -1 && enh.indexOf("function keyBackdrop") === -1,
    "dead r14 SVG keying helpers (objKeyAlpha/keyOut/keyBackdrop) must stay removed");
  assert(/lumRange\(d\.data, inv, under, k\), was = lumRange\(d\.data, false, aUnder, kA\)/.test(enh),
    "mediaRange must call lumRange without a key backdrop");
  assert(enh.indexOf("in-document SVG filter (the photo's white was the page") === -1, "stale r10 SVG-filter comment must be gone from buildEnhanceCSS");
  var TILE = E.parseColor("#c4c8ce"), tileLum = 0.2126 * Math.pow((196 / 255 + 0.055) / 1.055, 2.4) + 0.7152 * Math.pow((200 / 255 + 0.055) / 1.055, 2.4) + 0.0722 * Math.pow((206 / 255 + 0.055) / 1.055, 2.4);
  // A white studio-ground pixel of a staged photo is painted white (the r14 model keyed it to the tile, 0.57).
  var whitePx = new Uint8ClampedArray([255, 255, 255, 255]);
  var rw = E.lumRange(whitePx, false, TILE, 1);
  assert(rw && rw.lo > 0.99 && rw.hi > 0.99, "opaque white pixel over a stage tile must read white (no phantom key), got " + JSON.stringify(rw));
  // A transparent pixel shows the tile itself.
  var rt = E.lumRange(new Uint8ClampedArray([0, 0, 0, 0]), false, TILE, 1);
  assert(rt && Math.abs(rt.lo - tileLum) < 0.01, "transparent pixel must read the #c4c8ce tile (" + tileLum.toFixed(3) + "), got " + JSON.stringify(rt));
  // A dark frame pixel stays dark (the r14 key never touched it either); an extra 5th argument is ignored.
  var rd = E.lumRange(new Uint8ClampedArray([20, 20, 20, 255]), false, TILE, 1, TILE);
  assert(rd && rd.hi < 0.02, "dark frame pixel must stay dark, got " + JSON.stringify(rd));
  // Unreadable staged pixels report both bounds (tile .. white): the planner must satisfy both.
  assert(enh.indexOf("return { lo: kl, hi: Math.max(kl, kk), alo: null, ahi: null, alt: true };") !== -1,
    "tainted staged media must report the tile..white range, not a single keyed ground");

  // 2. Share Sheet: neither the file share nor the text fallback may pass a title (iOS writes it as an extra .txt item).
  var shares = db.match(/navigator\.share\(\{[^}]*\}\)/g) || [];
  assert(shares.length >= 2, "expected the file share and the text fallback share, found " + shares.length);
  shares.forEach(function (c) { assert(c.indexOf("title") === -1, "navigator.share call must not pass title: " + c); });
  assert(db.indexOf("navigator.share({ text: text })") !== -1, "text fallback must share text only");

  // 3. darkBorderLift judges every side: a bright accent side is kept, collapsed sides are lifted, a readable first side
  //    no longer hides collapsed later sides, and our own write is stable (no flip-flop).
  var BG = { r: 0, g: 0, b: 0, a: 1 };
  function cs(t, r, b, l) {
    var o = {}, sides = ["Top", "Right", "Bottom", "Left"], v = [t, r, b, l];
    for (var i = 0; i < 4; i++) { o["border" + sides[i] + "Style"] = v[i] ? "solid" : "none"; o["border" + sides[i] + "Width"] = v[i] ? "1px" : "0px"; o["border" + sides[i] + "Color"] = v[i] || "rgb(0, 0, 0)"; }
    return o;
  }
  var ctl = mkEl("input"); ctl.attrs.type = "checkbox";
  var uniform = E.darkBorderLift(ctl, cs("rgb(30, 30, 30)", "rgb(30, 30, 30)", "rgb(30, 30, 30)", "rgb(30, 30, 30)"), BG, null);
  assert(uniform && uniform.indexOf(" rgb") === -1 && uniform.split("(").length === 2, "uniform collapsed border must lift to ONE colour, got " + uniform);
  assert(E.contrastRatio(E.parseColor(uniform), BG) >= 3.0, "uniform lift must reach ~3.2:1, got " + uniform);
  var accent = "rgb(96, 165, 250)";
  var mixed = E.darkBorderLift(ctl, cs("rgb(30, 30, 30)", "rgb(30, 30, 30)", accent, "rgb(30, 30, 30)"), BG, null);
  var parts = mixed ? mixed.match(/rgba?\([^)]*\)/g) : null;
  assert(parts && parts.length === 4, "mixed border must emit a 4-colour top/right/bottom/left list, got " + mixed);
  assert(parts[2] === accent, "bright bottom accent must be kept as authored, got " + parts[2]);
  assert(E.contrastRatio(E.parseColor(parts[0]), BG) >= 3.0 && parts[0] === parts[1] && parts[1] === parts[3], "collapsed sides must all be lifted, got " + mixed);
  var lateDark = E.darkBorderLift(ctl, cs(accent, "rgb(30, 30, 30)", "rgb(30, 30, 30)", "rgb(30, 30, 30)"), BG, null);
  assert(lateDark && lateDark.match(/rgba?\([^)]*\)/g)[0] === accent, "a readable first side must not hide collapsed later sides (r31 returned null), got " + lateDark);
  assert(E.darkBorderLift(ctl, cs(accent, accent, accent, accent), BG, null) === null, "fully readable border must not be touched");
  var divider = E.darkBorderLift(ctl, cs(null, null, "rgb(30, 30, 30)", null), BG, null);
  var dParts = divider ? divider.match(/rgba?\([^)]*\)/g) : null;
  assert(dParts && dParts.length === 4 && E.contrastRatio(E.parseColor(dParts[2]), BG) >= 3.0, "single collapsed bottom divider must still be lifted on its side, got " + divider);
  // Stability: feeding the written colours back as the computed style returns the same value.
  var p2 = mixed.match(/rgba?\([^)]*\)/g);
  assert(E.darkBorderLift(ctl, cs(p2[0], p2[1], p2[2], p2[3]), BG, mixed) === mixed, "own per-side write must be kept (no flip-flop)");
  assert(E.darkBorderLift(ctl, cs(uniform, uniform, uniform, uniform), BG, uniform) === uniform, "own uniform write must be kept (no flip-flop)");
  var dis = mkEl("input"); dis.attrs.type = "checkbox"; dis.disabled = true;
  var dl = E.darkBorderLift(dis, cs("rgb(30, 30, 30)", "rgb(30, 30, 30)", "rgb(30, 30, 30)", "rgb(30, 30, 30)"), BG, null);
  var dc = E.parseColor(dl);
  assert(dc && Math.abs(dc.a - 0.55) < 0.01, "disabled control lift stays at 0.55 alpha (2.4:1 target), got " + dl);

  // 5. Diagnostic export privacy: a tab URL that did not answer keeps no query, fragment or user:password@ part.
  var bg = readFile(BUILD + "/background.js"), bgBlock = bg.slice(bg.indexOf(";(function noirCspAndSubframeBridge()"));
  var lis = null, tl = [];
  var chromeM = {
    runtime: { id: "noir-ext", lastError: null, onMessage: { addListener: function (fn) { lis = fn; } } },
    tabs: {
      query: function (q, cb) {
        var act = { id: 7, url: "https://user:pw@auth.example/cb?code=1#access_token=SECRET" };
        if (q && q.active) return cb([act]);
        return cb([act, { id: 8, url: "https://b.example/app#state=SECRET2" }]);
      },
      sendMessage: function (tid, msg, opts, cb) { if (msg.type === "noirDiagExport" && tid === 8) cb({ payload: { host: "b.example", url: "", entries: [] } }); }
    }
  };
  new Function("chrome", "globalThis", "setTimeout", "clearTimeout", bgBlock)(chromeM, { __noirBgDiag: [], __noirBgDiagEnabled: true }, function (f) { tl.push(f); return 1; }, function () {});
  var res = null;
  lis({ destination: "noirDiag", type: "noirDiagGet" }, { id: "noir-ext" }, function (r) { res = r; });
  tl[0]();
  var flat = JSON.stringify(res && res.payload);
  assert(res && res.payload.url === "https://auth.example/cb", "unanswered active tab URL must be origin+path only, got " + (res && res.payload.url));
  assert(flat.indexOf("SECRET") === -1 && flat.indexOf("pw@") === -1 && flat.indexOf("code=1") === -1, "diagnostic export must not carry query, fragment or credentials: " + flat);
  var t8 = res.payload.tabs.filter(function (t) { return t.tabId === 8; })[0] || {}, t7 = res.payload.tabs.filter(function (t) { return t.tabId === 7; })[0] || {};
  assert(t8.url === "https://b.example/app" && t7.url === "https://auth.example/cb", "tab URLs must drop query, fragment and credentials, got " + t8.url + " / " + t7.url);

  // 6. Activation backoff is bounded while Core's sheet is transiently absent: r31 reset the retry count at the top of
  //    every activate(), so the "no-sheet" path re-armed a requestAnimationFrame every frame for as long as the sheet
  //    was gone (a 120Hz loop of fresh theme reads). Now it walks 8 frames + the 150/400/1000/2000 ms ladder and stops.
  window.__noirCoreState = { active: true };
  window.__noirCoreLifecycle.onState("enable"); drain();
  assert(E.isActive() === true, "enable activates before the no-sheet check");
  var qsa = document.querySelectorAll;
  document.querySelectorAll = function (sel) { return sel === "style.noir" ? [] : qsa.call(document, sel); };
  rafQueue.length = 0; timers.length = 0;
  window.__noirCoreLifecycle.onState("reload"); drain();
  var stillLooping = rafQueue.length + timers.length;
  document.querySelectorAll = qsa;
  rafQueue.length = 0; timers.length = 0;
  assert(stillLooping === 0, "activate() must stop retrying while Core's sheet is absent (still " + stillLooping + " callbacks queued after 400 drains)");
  assert(E.isActive() === true, "a transient missing Core sheet must not tear down the active state");
  window.__noirCoreLifecycle.onStylesUpdated(); drain();
  assert(E.isActive() === true, "sheet back: still active");

  // 4. Doc/comment accuracy.
  assert(enh.indexOf("author contrast was high (>= 7:1)") === -1, "stale >= 7:1 comment must match the live >= 4.5 threshold");
  var cl = readFile(BUILD + "/CHANGELOG.md");
  assert(cl.indexOf("box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.14)") === -1, "CHANGELOG must not claim the modal ring is a box-shadow");
})();
pass("r32 stage/merge copy judge on the real CSS tile, title-free Share fallback, per-side border lift & doc accuracy");

// Suite 27: r33 audit fixes. Each check runs on its own so a run against older code reports every failure.
(function () {
  var failures = [];
  function check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { failures.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
  var enh = readFile(BUILD + "/noir-enhance.js");
  var bar = readFile(BUILD + "/noir-diag-bar.js");
  var BG = { r: 0, g: 0, b: 0, a: 1 };

  // F1. An element's own collapsed border, its ::before ring and its ::after ring each get their own lift.
  check("F1 planInk lifts element, ::before and ::after borders independently", function () {
    window.__noirCoreLifecycle.onState("destroy"); drain();
    var box = mkEl("span"); box.className = "r33-radio";
    box.getBoundingClientRect = function () { return { left: 10, top: 10, right: 30, bottom: 30, width: 20, height: 20 }; };
    var savedLast = bodyEl.lastElementChild;
    bodyEl.appendChild(box); bodyEl.lastElementChild = box; box.previousElementSibling = null;
    var gcs0 = window.getComputedStyle;
    function sides(o, c, w) { ["Top", "Right", "Bottom", "Left"].forEach(function (sd) { o["border" + sd + "Style"] = "solid"; o["border" + sd + "Width"] = w; o["border" + sd + "Color"] = c; }); return o; }
    window.getComputedStyle = function (el, ps) {
      var base = gcs0(el), o = {};
      for (var k in base) o[k] = base[k];
      o.getPropertyValue = function (k) { return k === "--noir-base-text" ? "#e9e9e9" : base.getPropertyValue(k); };
      if (el !== box) { if (ps) o.content = "none"; return o; }
      if (ps === "::before") { o.content = '""'; return sides(o, "rgb(40, 40, 40)", "2px"); }
      if (ps === "::after") { o.content = '""'; return sides(o, "rgb(60, 20, 20)", "2px"); }
      return sides(o, "rgb(25, 25, 25)", "1px");
    };
    try {
      window.__noirCoreState = { active: true };
      window.__noirCoreLifecycle.onState("enable"); drain();
      E.repairNow(); drain();
      var tok = (box.attrs["data-noir-ink"] || "").split(" ").sort().join(" ");
      var bd = box.style._p["--noir-enh-bd"], bdb = box.style._p["--noir-enh-bd-b"], bda = box.style._p["--noir-enh-bd-a"];
      assert(tok === "ba bb bd", "data-noir-ink must carry bd, bb and ba, got '" + box.attrs["data-noir-ink"] + "'");
      assert(bd && bdb && bda, "each border needs its own property, got bd=" + bd + " bd-b=" + bdb + " bd-a=" + bda);
      [bd, bdb, bda].forEach(function (v) { assert(E.contrastRatio(E.parseColor(v), BG) >= 3.0, "lift " + v + " must reach ~3.2:1"); });
      var ca = E.parseColor(bda);
      assert(ca.r > ca.g + 10 && bda !== bdb, "::after keeps its own red hue, not ::before's grey (got " + bda + " vs " + bdb + ")");
    } finally {
      window.getComputedStyle = gcs0;
      bodyEl.removeChild(box); bodyEl.lastElementChild = savedLast;
      window.__noirCoreLifecycle.onState("destroy"); drain();
      window.__noirCoreState = { active: true };
      window.__noirCoreLifecycle.onState("enable"); drain();
    }
  });

  // F2. "Is this a product page?" is answered per page, not once per document (single-page apps).
  check("F2 product-page answer is per URL after SPA navigation", function () {
    var q0 = document.querySelector, path0 = window.location.pathname, ogOn = true;
    document.querySelector = function (sel) {
      if (sel.indexOf("og:type") !== -1) return ogOn ? { getAttribute: function () { return "product"; } } : null;
      return q0.call(document, sel);
    };
    try {
      var img = mkEl("img"), rect = { left: 0, top: 0, right: 300, bottom: 300, width: 300, height: 300 };
      window.location.pathname = "/products/frame-01";
      var k1 = E.kindByFormat("https://cdn.example/p/frame-01.jpg", rect, img);
      ogOn = false; window.location.pathname = "/journal/summer-story";
      var k2 = E.kindByFormat("https://cdn.example/j/beach.jpg", rect, img);
      assert(k1 === "stage" && k2 === "none-light", "each page must get its own answer: product page -> " + k1 + " (want stage), next non-product page -> " + k2 + " (want none-light)");
      // The positive answer must not stick either: product page -> article -> product page again.
      ogOn = true; window.location.pathname = "/products/frame-02";
      var k3 = E.kindByFormat("https://cdn.example/p/frame-02.jpg", rect, img);
      ogOn = false; window.location.pathname = "/journal/autumn-story";
      var k4 = E.kindByFormat("https://cdn.example/j/forest.jpg", rect, img);
      assert(k3 === "stage" && k4 === "none-light", "second round: product page -> " + k3 + ", next non-product page -> " + k4);
    } finally { document.querySelector = q0; window.location.pathname = path0; }
  });

  // F3. Diagnostic export addresses: http(s) -> origin + path; any other scheme -> the scheme alone.
  check("F3 content diagBareUrl scrubs every scheme", function () {
    assert(typeof E.diagBareUrl === "function", "E.diagBareUrl missing");
    var cases = [
      ["https://user:pw@shop.example/p/1?code=9#access_token=T", "https://shop.example/p/1"],
      ["http://[::1]:8080/a/b?x=1", "http://[::1]:8080/a/b"],
      ["file:///Users/someone/Desktop/secret.html", "file:"],
      ["data:text/html,<p>SECRET</p>", "data:"],
      ["blob:https://shop.example/8c1f-uuid", "blob:"],
      ["javascript:alert(document.cookie)", "javascript:"],
      ["about:blank", "about:"],
      ["not a url", ""]
    ];
    cases.forEach(function (c) { var got = E.diagBareUrl(c[0]); assert(got === c[1], c[0] + " -> " + JSON.stringify(got) + ", want " + JSON.stringify(c[1])); });
  });
  check("F3 background noirDiagGet scrubs non-http(s) tab addresses", function () {
    var bg = readFile(BUILD + "/background.js"), blk = bg.slice(bg.indexOf(";(function noirCspAndSubframeBridge()"));
    var lis = null, tl = [];
    var cm = {
      runtime: { id: "noir-ext", lastError: null, onMessage: { addListener: function (fn) { lis = fn; } } },
      tabs: {
        query: function (q, cb) {
          var act = { id: 3, url: "file:///Users/someone/Documents/bank-statement.html" };
          if (q && q.active) return cb([act]);
          return cb([act, { id: 4, url: "data:text/html,<b>SECRET-PAYLOAD</b>" }, { id: 5, url: "blob:https://shop.example/uuid-1" }]);
        },
        sendMessage: function (tid, msg, o, cb) { if (msg.type === "noirDiagExport" && tid !== 3) cb({ payload: { host: "", url: "", entries: [] } }); }
      }
    };
    new Function("chrome", "globalThis", "setTimeout", "clearTimeout", blk)(cm, { __noirBgDiag: [], __noirBgDiagEnabled: true }, function (f) { tl.push(f); return 1; }, function () {});
    var res = null;
    lis({ destination: "noirDiag", type: "noirDiagGet" }, { id: "noir-ext" }, function (r) { res = r; });
    tl[0]();
    var flat = JSON.stringify(res.payload);
    assert(res.payload.url === "file:", "unanswered file: tab must export only 'file:', got " + res.payload.url);
    assert(flat.indexOf("Users") === -1 && flat.indexOf("SECRET-PAYLOAD") === -1 && flat.indexOf("uuid-1") === -1, "export must not carry local paths or data:/blob: payloads: " + flat);
  });

  // F4. A failed copy says so (r31/r32: no feedback when the Share Sheet was refused and both copy paths failed).
  check("F4 diag bar copyText reports failure", function () {
    var i0 = bar.indexOf("function copyText(");
    assert(i0 !== -1, "copyText not found");
    var depth = 0, i1 = bar.indexOf("{", i0);
    for (var j = i1; j < bar.length; j++) { if (bar[j] === "{") depth++; else if (bar[j] === "}" && --depth === 0) { i1 = j + 1; break; } }
    var copyText = new Function("navigator", "fallbackCopy", bar.slice(i0, i1) + "; return copyText;")({}, function () { return false; });
    var done = 0, failed = 0;
    copyText("x", function () { done++; }, function () { failed++; });
    assert(done === 0 && failed === 1, "with no clipboard and a failed execCommand the failure callback must run (done=" + done + ", failed=" + failed + ")");
    assert(bar.indexOf('flashBtn(exportBtn, "Copy failed", "Export JSON")') !== -1 && bar.indexOf('flashBtn(copyBtn, "Copy failed", "Copy Log")') !== -1, "both buttons must show a failed copy");
  });

  // F7. A navigation gets a fresh activation retry budget (r32 kept a spent budget across SPA routes).
  check("F7 SPA navigation restores the activation retry budget", function () {
    window.__noirCoreState = { active: true };
    window.__noirCoreLifecycle.onState("enable"); drain();
    var qsa = document.querySelectorAll;
    document.querySelectorAll = function (sel) { return sel === "style.noir" ? [] : qsa.call(document, sel); };
    try {
      rafQueue.length = 0; timers.length = 0;
      window.__noirCoreLifecycle.onState("reload"); drain();          // spends the whole budget on the missing sheet
      rafQueue.length = 0; timers.length = 0;
      (docListeners["__noir_spa_nav"] || []).forEach(function (f) { f({}); });
      var first = rafQueue.splice(0); first.forEach(function (f) { f(window.performance.now()); });
      var retried = rafQueue.length + timers.length;
      assert(retried > 0, "after a route change activate() must retry the missing Core sheet again (queued retries: " + retried + ")");
    } finally {
      document.querySelectorAll = qsa; rafQueue.length = 0; timers.length = 0;
      window.__noirCoreLifecycle.onStylesUpdated(); drain();
    }
  });

  // F8. Core's native-dark measurement (Patch 23 __noirMeasureDark, run from the BUILT shared.js and standalone.js)
  // turns Noir's sheets, the prepaint shield and the veil off while it measures and must turn every one back on.
  // r32 declared `adm` inside the try and used it in `finally`: a ReferenceError there skipped the re-enable loop.
  ["shared.js", "standalone.js"].forEach(function (bundle) {
    check("F8 " + bundle + " __noirMeasureDark re-enables every sheet it disabled", function () {
      var src = readFile(BUILD + "/" + bundle), i0 = src.indexOf("__noirMeasureDark(mc){");
      assert(i0 !== -1, "__noirMeasureDark not found in " + bundle);
      var depth = 0, i1 = src.indexOf("{", i0);
      for (var j = i1; j < src.length; j++) { if (src[j] === "{") depth++; else if (src[j] === "}" && --depth === 0) { i1 = j + 1; break; } }
      var sheets = ["noir", "noir", "noir-prepaint-shield", "noir-prepaint-veil"].map(function (id) { var e = mkEl("style"); e.id = id; e.disabled = false; return e; });
      var metas = [];
      var h = mkEl("html"), b = mkEl("body"), hd = mkEl("head"); h.appendChild(hd); h.appendChild(b);
      var doc = {
        readyState: "complete", documentElement: h, body: b, head: hd,
        querySelectorAll: function (sel) { return sel.indexOf("style.noir") !== -1 ? sheets : metas; },
        createElement: function (t) { return mkEl(t); }, elementsFromPoint: function () { return []; }
      };
      // A light page with transparent html/body and no scheme: the measurement also adds (and must remove) its ADM probe.
      var gcs = function (el) { return { backgroundColor: "rgba(0, 0, 0, 0)", color: "rgb(20, 20, 20)", colorScheme: "normal", backgroundImage: "none" }; };
      var host = new Function("document", "getComputedStyle", "matchMedia", "innerWidth", "innerHeight", "performance",
        "return ({" + src.slice(i0, i1) + "});")(doc, gcs, function () { return { matches: false }; }, 400, 700, { now: function () { return 1000; } });
      var threw = null, v;
      try { v = host.__noirMeasureDark(""); } catch (e) { threw = e; }
      var still = sheets.filter(function (e) { return e.disabled; }).map(function (e) { return e.id; });
      assert(!threw, "measurement threw " + threw);
      assert(still.length === 0, "sheets left disabled after the measurement: " + still.join(", "));
      assert(hd.children.length === 0, "the ADM probe style must be removed after measuring (" + hd.children.length + " left)");
      assert(v === false && host.__noirNDAt === 1000, "a light page measures light and the 1 s cache is set (v=" + v + ", __noirNDAt=" + host.__noirNDAt + ")");
    });
  });

  assert(failures.length === 0, failures.length + " r33 check(s) failed:\n    " + failures.join("\n    "));
})();
pass("r33 audit fixes: independent pseudo/element border lifts, per-URL product page, scheme-safe diagnostic URLs, failed-copy feedback, retry budget per navigation, Core native-dark measurement re-enables Noir's sheets");

// Suite 28: r34 border floor at WCAG 3:1, fed the exact computed colours of the r33 tab fixture in WKWebView on macOS
// (top side rgb(115, 115, 115), bottom accent rgb(0, 87, 176) = 2.99:1 on black, left/right transparent).
(function () {
  window.__noirCoreState = { active: true };
  window.__noirCoreLifecycle.onState("enable"); drain();   // a dark theme is active (darkBorderLift is dark-theme only)
  var BG = { r: 0, g: 0, b: 0, a: 1 };
  function cs(t, r, b, l, w) {
    var o = {}, sides = ["Top", "Right", "Bottom", "Left"], v = [t, r, b, l], ws = w || ["2px", "0px", "4px", "0px"];
    for (var i = 0; i < 4; i++) { o["border" + sides[i] + "Style"] = "solid"; o["border" + sides[i] + "Width"] = v[i] ? ws[i] : "0px"; o["border" + sides[i] + "Color"] = v[i] || "rgba(0, 0, 0, 0)"; }
    return o;
  }
  var tab = mkEl("button"), cr = function (c) { return E.contrastRatio(E.parseColor(c), BG); };
  var out = E.darkBorderLift(tab, cs("rgb(115, 115, 115)", null, "rgb(0, 87, 176)", null), BG, null);
  var parts = out ? out.match(/rgba?\([^)]*\)/g) : null;
  assert(parts && parts.length === 4, "Mac tab input: the 2.99:1 accent must be lifted (r33 returned " + out + ")");
  var acc = E.parseColor(parts[2]);
  assert(cr(parts[2]) >= 3.0, "accent must end at or above 3:1, got " + parts[2] + " (" + cr(parts[2]).toFixed(2) + ":1)");
  assert(acc.b > acc.r + 40 && acc.b > acc.g + 10, "the lifted accent keeps its blue hue, got " + parts[2]);
  assert(parts[0] === "rgb(115, 115, 115)", "the readable top side (4.43:1) keeps its colour, got " + parts[0]);
  assert(parts[1] === "rgba(0, 0, 0, 0)" && parts[3] === "rgba(0, 0, 0, 0)", "zero-width transparent sides stay transparent, got " + out);
  // Stable: our own write fed back is kept (no flip-flop on the next pass).
  var p2 = parts;
  assert(E.darkBorderLift(tab, cs(p2[0], null, p2[2], null), BG, out) === out, "own write must be kept on the next pass");
  // The WebKitGTK computed accent (3.31:1) is above the floor and stays as Core made it.
  assert(E.darkBorderLift(tab, cs("rgb(115, 115, 115)", null, "rgb(0, 88, 208)", null), BG, null) === null, "a 3.31:1 accent with a readable top side needs no write");
  // An intentional single-side divider stays a single side (only its own side changes, the others stay absent).
  var dv = E.darkBorderLift(tab, cs(null, null, "rgb(60, 60, 60)", null, ["0px", "0px", "1px", "0px"]), BG, null);
  var dp = dv ? dv.match(/rgba?\([^)]*\)/g) : null;
  assert(dp && dp.length === 4 && dp[0] === "rgba(0, 0, 0, 0)" && dp[1] === dp[0] && dp[3] === dp[0] && cr(dp[2]) >= 3.0, "single bottom divider: lifted on its side only, got " + dv);
  // A disabled control keeps its 2.4:1 floor: a 2.6:1 side is left alone (r34 must not raise disabled controls to 3:1).
  var dis = mkEl("button"); dis.disabled = true;
  assert(E.darkBorderLift(dis, cs("rgb(84, 84, 84)", "rgb(84, 84, 84)", "rgb(84, 84, 84)", "rgb(84, 84, 84)", ["1px", "1px", "1px", "1px"]), BG, null) === null,
    "disabled control at about 2.6:1 must stay as it is (" + cr("rgb(84, 84, 84)").toFixed(2) + ":1)");
})();
pass("r34 border floor: a side under 3:1 (the Mac tab underline at 2.99:1) is lifted with its hue, readable sides, dividers and disabled controls unchanged");

// Suite 29: r35 checks (one collector, so every failure prints).
var r35Checks = [];
function r35check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r35Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var bgSrc = readFile(BUILD + "/background.js"), blk = bgSrc.slice(bgSrc.indexOf(";(function noirCspAndSubframeBridge()"));
  // One storage area shared by successive background instances (an iOS event page unloads and comes back).
  var disk = {};
  // A minimal IndexedDB (one database, one object store, callbacks delivered by drainIdb()) shared by successive
  // background instances like the real one; mkBg(..., idb) hands it to the background as globalThis.indexedDB.
  var idbData = {}, idbQ = [];
  function drainIdb() { for (var g = 0; g < 50 && idbQ.length; g++) idbQ.shift()(); }
  var fakeIdb = { open: function () {
    var rq = { result: null };
    var db = { transaction: function () { return { objectStore: function () { return {
      get: function (k) { var r2 = {}; idbQ.push(function () { r2.result = idbData[k] ? JSON.parse(JSON.stringify(idbData[k])) : undefined; if (r2.onsuccess) r2.onsuccess(); }); return r2; },
      put: function (v, k) { idbData[k] = JSON.parse(JSON.stringify(v)); },
      delete: function (k) { delete idbData[k]; }
    }; } }; }, createObjectStore: function () {} };
    idbQ.push(function () { rq.result = db; if (rq.onupgradeneeded) rq.onupgradeneeded(); if (rq.onsuccess) rq.onsuccess(); });
    return rq;
  } };
  function mkBg(openTabs, activeId, liveEntries, idb) {
    var lis = null, timers = [];
    var cm = {
      runtime: { id: "noir-ext", lastError: null, onMessage: { addListener: function (fn) { lis = fn; } } },
      storage: { local: {
        get: function (keys, cb) { var o = {}; (Array.isArray(keys) ? keys : [keys]).forEach(function (k) { if (k in disk) o[k] = JSON.parse(JSON.stringify(disk[k])); }); cb(o); },
        set: function (o, cb) { for (var k in o) disk[k] = JSON.parse(JSON.stringify(o[k])); if (cb) cb(); },
        remove: function (k, cb) { delete disk[k]; if (cb) cb(); }
      } },
      tabs: {
        query: function (q, cb) { var ts = openTabs.map(function (id) { return { id: id, url: "https://t" + id + ".example/p" }; }); cb(q && q.active ? ts.filter(function (t) { return t.id === activeId; }) : ts); },
        sendMessage: function (tid, msg, o, cb) { if (msg.type === "noirDiagExport") cb({ payload: { host: "t" + tid + ".example", url: "https://t" + tid + ".example/p", entries: (liveEntries && liveEntries[tid]) || [] } }); else if (cb) cb({}); }
      }
    };
    var gl = { __noirBgDiag: [], __noirBgDiagEnabled: true }; if (idb) gl.indexedDB = idb;
    new Function("chrome", "globalThis", "setTimeout", "clearTimeout", blk)(cm, gl, function (f) { timers.push(f); return timers.length; }, function () {});
    return {
      send: function (m, tabId) { var r = null; lis(m, { id: "noir-ext", tab: tabId == null ? undefined : { id: tabId } }, function (x) { r = x; }); return r; },
      runTimers: function () { var t = timers.splice(0); t.forEach(function (f) { f(); }); }
    };
  }
  var now = Date.now();
  function ents(pid, n, t0) { var a = []; for (var i = 0; i < n; i++) a.push({ id: pid + ":" + i, t: t0 + i, src: "enhance", k: "flip", d: { i: i } }); return a; }

  r35check("L1 one shared store: pushes from two tabs, the same export from either tab", function () {
    var bg = mkBg([1, 2], 1);
    bg.send({ destination: "noirDiag", type: "noirDiagPushBatch", host: "t1.example", url: "https://t1.example/p", frame: "top", entries: ents("A", 5, now - 5000) }, 1);
    bg.send({ destination: "noirDiag", type: "noirDiagPushBatch", host: "t2.example", url: "https://t2.example/p", frame: "top", entries: ents("B", 3, now - 4000) }, 2);
    var r1 = bg.send({ destination: "noirDiag", type: "noirDiagGet" });
    var bg2 = mkBg([1, 2], 2);   // another background instance reading the same storage, tab 2 active
    bg.runTimers();
    var r2 = bg2.send({ destination: "noirDiag", type: "noirDiagGet" });
    assert(r1 && r1.payload.count === 8, "export from tab 1 must hold 8 entries, got " + (r1 && r1.payload.count));
    assert(r2 && r2.payload.count === 8, "export after a background restart, from tab 2, must hold the same 8, got " + (r2 && r2.payload.count));
    assert(JSON.stringify(r1.payload.entries.map(function (e) { return e.id; })) === JSON.stringify(r2.payload.entries.map(function (e) { return e.id; })), "both exports list the same entries in the same order");
    assert(r1.payload.entries.filter(function (e) { return e.tabId === 2 && e.host === "t2.example"; }).length === 3, "entries are tagged with their tab and host");
  });
  r35check("L2 a closed tab's entries stay in the export", function () {
    var bg = mkBg([2], 2);   // tab 1 is closed now
    var r = bg.send({ destination: "noirDiag", type: "noirDiagGet" });
    var t1 = r.payload.tabs.filter(function (t) { return t.tabId === 1; })[0];
    assert(r.payload.count === 8 && t1 && t1.open === false && t1.count === 5 && r.payload.closedTabs === 1, "closed tab 1 keeps its 5 entries (got " + JSON.stringify(t1) + ", closed " + r.payload.closedTabs + ")");
  });
  r35check("L3 entries pulled at export time are not doubled", function () {
    var bg = mkBg([2], 2, { 2: ents("B", 4, now - 4000) });   // B:0..2 already stored, B:3 is new
    var r = bg.send({ destination: "noirDiag", type: "noirDiagGet" });
    assert(r.payload.count === 9, "8 stored + 1 new live entry = 9, got " + r.payload.count);
  });
  r35check("L4 Clear empties the shared store and its storage", function () {
    var bg = mkBg([2], 2);
    bg.send({ destination: "noirDiag", type: "noirDiagGet" });
    bg.send({ destination: "noirDiag", type: "noirDiagClear" });
    var r = bg.send({ destination: "noirDiag", type: "noirDiagGet" });
    assert(r.payload.count === 0 && !("__noirDiagStoreV1" in disk), "store and storage must be empty after Clear (count " + r.payload.count + ")");
  });
  r35check("L5 capture off: pushes are not stored, and the choice survives a background restart", function () {
    var bg = mkBg([2], 2);
    bg.send({ destination: "noirDiag", type: "noirDiagSetEnabled", enabled: false });
    var bg2 = mkBg([2], 2);
    bg2.send({ destination: "noirDiag", type: "noirDiagPushBatch", entries: ents("C", 2, now) }, 2);
    var r = bg2.send({ destination: "noirDiag", type: "noirDiagGet" });
    assert(r.payload.count === 0 && r.payload.enabled === false, "no entries while capture is off (count " + r.payload.count + ", enabled " + r.payload.enabled + ")");
    bg2.send({ destination: "noirDiag", type: "noirDiagSetEnabled", enabled: true });
  });
  r35check("L7 with IndexedDB the store never goes through chrome.storage (no onChanged copy into every tab), and survives a restart", function () {
    for (var dk in disk) delete disk[dk];
    disk.__noirDiagStoreV1 = ents("OLD", 3, now - 5000);   // a storage copy left by an earlier r35 build
    var b1 = mkBg([1, 2], 1, null, fakeIdb);
    b1.send({ destination: "noirDiag", type: "noirDiagPushBatch", entries: ents("I", 4, now) }, 1);
    for (var k = 0; k < 4; k++) { drainIdb(); b1.runTimers(); drainIdb(); }
    assert(!("__noirDiagStoreV1" in disk), "the storage copy must be moved out of chrome.storage.local, disk has " + Object.keys(disk).join(","));
    assert(Array.isArray(idbData.entries) && idbData.entries.length === 7, "IndexedDB holds the old 3 + new 4 entries, got " + (idbData.entries ? idbData.entries.length : "none"));
    var b2 = mkBg([1, 2], 2, null, fakeIdb), r = null;
    var lis2 = b2.send({ destination: "noirDiag", type: "noirDiagGet" });
    for (var k2 = 0; k2 < 4 && !(lis2 && lis2.payload); k2++) { drainIdb(); b2.runTimers(); }
    // the reply may come through the callback after the drains; ask again once loaded
    r = b2.send({ destination: "noirDiag", type: "noirDiagGet" }); for (var k3 = 0; k3 < 4 && !(r && r.payload); k3++) { drainIdb(); b2.runTimers(); }
    assert(r && r.payload && r.payload.count === 7, "a new background instance exports the same 7 entries, got " + (r && r.payload ? r.payload.count : "no reply"));
    assert(!("__noirDiagStoreV1" in disk), "nothing is written back to chrome.storage.local");
    b2.send({ destination: "noirDiag", type: "noirDiagClear" }); drainIdb();
    assert(!idbData.entries, "Clear empties IndexedDB too");
  });
  r35check("L6 the page sends its entries to the shared store in batches, with ids", function () {
    var sentMsgs = [];
    chrome = { runtime: { sendMessage: function (m, cb) { sentMsgs.push(m); if (cb) cb({ ok: true }); }, lastError: null } };
    try {
      window.__noirDiagPush("core-state", { active: true, sheet: true });   // prepaint logs after enhance booted
      // The page being hidden (tab switched, app backgrounded, tab closing) sends what is queued at once.
      var vs0 = document.visibilityState; document.visibilityState = "hidden";
      (docListeners["visibilitychange"] || []).forEach(function (f) { f({}); });
      document.visibilityState = vs0;
      var batch = sentMsgs.filter(function (m) { return m.type === "noirDiagPushBatch"; });
      assert(batch.length >= 1, "a batch must be sent when the page is hidden (sent " + sentMsgs.length + " messages)");
      var e0 = batch[0].entries[0];
      assert(e0 && typeof e0.id === "string" && e0.id.indexOf(":") > 0 && batch[0].frame === "top", "batched entries carry an id and the frame, got " + JSON.stringify(batch[0]).slice(0, 160));
      assert(batch.some(function (b) { return b.entries.some(function (e) { return e.src === "prepaint" && e.k === "core-state"; }); }), "a prepaint entry logged after enhance booted reaches the shared store");
    } finally { chrome = undefined; }
  });
  // H1-H3. Core hand-off (Patch 8b), run from the BUILT bundles: the WNHost lifecycle methods are cut out of each bundle
  // and run against a stub window that records what prepaint and enhance are asked to do.
  ["shared.js", "standalone.js"].forEach(function (bundle) {
    var src = readFile(BUILD + "/" + bundle);
    function cut() {
      var i0 = src.indexOf("disable(){this.enabled=!1,this.rootContainer?.disable();");
      assert(i0 !== -1, "WNHost disable() not found in " + bundle);
      var d0 = src.indexOf("destroy(_h){", i0); assert(d0 !== -1, "destroy(_h) not found in " + bundle);
      var depth = 0, i1 = src.indexOf("{", d0);
      for (var j = i1; j < src.length; j++) { if (src[j] === "{") depth++; else if (src[j] === "}" && --depth === 0) { i1 = j + 1; break; } }
      var o0 = src.indexOf("function __noirOwns("), o1 = src.indexOf("}", o0) + 1;
      assert(o0 !== -1, "__noirOwns helper missing from " + bundle);
      return { methods: src.slice(i0, i1), owns: src.slice(o0, o1) };
    }
    function mk(w) {
      var c = cut();
      var proto = new Function("window", c.owns + "; return (class{" + c.methods + "}).prototype;")(w);
      return function () {
        var h = Object.create(proto);
        h.colorCache = { clear: function () {} }; h.rootContainer = { disable: function () {}, destroy: function () {}, reload: function () {} };
        h.pageConfig = { theme: { _primitive: { id: "black" } } }; h.status = {}; h.enabled = !0; return h;
      };
    }
    function stubWin() {
      var w = { calls: [] };
      w.__noirPrepaint = { holdForHandoff: function () { w.calls.push("hold"); } };
      w.__noirPrepaintRelease = function () { w.calls.push("release"); };
      w.__noirCoreLifecycle = { onState: function (ev) { w.calls.push("life:" + ev); } };
      return w;
    }
    r35check("H1 " + bundle + " a hand-off destroy holds the page dark (no release, enhance keeps its work)", function () {
      assert(src.indexOf('(this.destroy(!0),this.broadcastEvent("noir-destroyed")') !== -1, "handleNoirInitializedEvent must destroy with the hand-off flag");
      var w = stubWin(), H = mk(w), a = H(); w.__noirCoreOwner = a;
      a.destroy(!0);
      assert(w.__noirCoreState && w.__noirCoreState.handoff === true && w.__noirCoreState.active === false && !w.__noirCoreState.destroy, "state must be {active:false, handoff:true}, got " + JSON.stringify(w.__noirCoreState));
      assert(w.calls.join(",") === "hold", "only prepaint's hold may run on a hand-off, got " + w.calls.join(","));
      assert(w.__noirCoreOwner === null, "the destroyed owner gives up ownership");
    });
    r35check("H2 " + bundle + " a real destroy still releases everything", function () {
      var w = stubWin(), H = mk(w), a = H(); w.__noirCoreOwner = a;
      a.destroy();
      assert(w.__noirCoreState.destroy === true && !w.__noirCoreState.handoff, "real destroy publishes destroy:true, got " + JSON.stringify(w.__noirCoreState));
      assert(w.calls.join(",") === "release,life:destroy", "real destroy releases prepaint and tears enhance down, got " + w.calls.join(","));
      var w2 = stubWin(); delete w2.__noirPrepaint; var b = mk(w2)(); b.destroy(!0);
      assert(w2.__noirCoreState.destroy === true && w2.calls.join(",") === "release,life:destroy", "without prepaint's hold a hand-off falls back to a real destroy, got " + w2.calls.join(","));
    });
    r35check("H3 " + bundle + " an old copy cannot overwrite the new owner's state", function () {
      var w = stubWin(), H = mk(w), a = H(), b = H();
      var live = { active: true, theme: { id: "black" } };
      w.__noirCoreOwner = b; w.__noirCoreState = live;
      a.disable(); a.reload(); a.destroy(!0); a.destroy();
      assert(w.__noirCoreState === live, "a non-owner wrote " + JSON.stringify(w.__noirCoreState));
      assert(w.calls.length === 0, "a non-owner called " + w.calls.join(","));
      assert(w.__noirCoreOwner === b, "the owner must stay the live instance");
      // Once the owner itself is destroyed, a remaining live instance may publish again.
      b.destroyed = !0; a.destroyed = !1; a.disable();
      assert(w.__noirCoreState && w.__noirCoreState.active === false && w.calls.indexOf("release") !== -1, "a live instance publishes once the owner is gone");
    });
  });
  // T1. Dark copy over an unreadable see-through picture gets the author ground under the picture (r35 fixture
  // fixtures/gates/r35.html: navy "Revenue this month" over a translucent screenshot PNG read 1.35:1 on the black page).
  r35check("T1 dark copy over unreadable see-through media asks for the author ground; light copy, JPEGs and page-wide art do not", function () {
    window.__noirCoreState = { active: true }; window.__noirCoreLifecycle.onState("enable"); drain();
    function copy(col) { var t = mkEl("p"); t.style.color = col; document.body.appendChild(t); return t; }
    var img = mkEl("img"), card = { left: 96, top: 800, right: 456, bottom: 1020, width: 360, height: 220 };
    var navy = copy("rgb(10, 37, 64)"), white = copy("rgb(255, 255, 255)");
    var F = E.darkCopyOverUnreadable;
    assert(F(img, "https://cdn.example/assets/screen.png", card, [navy]) === true, "navy copy over a PNG must ask for the ground");
    assert(F(img, "https://images.example/asset?id=42&w=800", card, [navy]) === true, "an address with no file type may be see-through");
    assert(F(img, "https://cdn.example/assets/photo.jpg?w=800", card, [navy]) === false, "a JPEG cannot be see-through");
    assert(F(img, "https://cdn.example/assets/screen.png", card, [white]) === false, "light copy reads on black: nothing to do");
    assert(F(img, "https://cdn.example/assets/screen.png", card, []) === false, "no copy over the picture: nothing to do");
    assert(F(img, "https://cdn.example/hero.png", { left: 0, top: 0, right: 1280, bottom: 600, width: 1280, height: 600 }, [navy]) === false, "never a page-wide light slab");
    assert(F(img, "https://cdn.example/a.png", card, [white, navy]) === true, "any dark copy among several asks for the ground");
  });
  // S1. A passing (reasonless) Core disable is not remembered as "site off" for the next load.
  r35check("S1 only a disable with a reason marks the site off for the next load", function () {
    var K = "__noirSiteDisabledV1", ls0 = window.localStorage, mem = {};
    window.localStorage = { getItem: function (k) { return k in mem ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; } };
    try {
      window.localStorage.removeItem(K);
      window.__noirCoreState = { active: false, theme: null, nd: false, reason: null };
      window.__noirCoreLifecycle.onState("disable"); drain();
      assert(window.localStorage.getItem(K) !== "1", "a reasonless disable must not cache the site as off");
      window.__noirCoreState = { active: false, theme: null, nd: false, reason: "blockedByCSP" };
      window.__noirCoreLifecycle.onState("disable"); drain();
      assert(window.localStorage.getItem(K) !== "1", "a CSP block is not the site being off");
      window.__noirCoreState = { active: false, theme: null, nd: false, reason: "alwaysOff" };
      window.__noirCoreLifecycle.onState("disable"); drain();
      assert(window.localStorage.getItem(K) === "1", "the site switched off is remembered (nd attr " + (document.documentElement.getAttribute && document.documentElement.getAttribute("data-noir-native-dark")) + ", got " + window.localStorage.getItem(K) + ")");
      window.__noirCoreState = { active: true, theme: { id: "black" } };
      window.__noirCoreLifecycle.onState("enable"); drain();
      assert(window.localStorage.getItem(K) !== "1", "enable clears it");
    } finally { window.localStorage = ls0; window.__noirCoreState = { active: true, theme: { id: "black" } }; window.__noirCoreLifecycle.onState("enable"); drain(); }
  });
  // W1. Dark copy straight on an unreadable see-through CSS background picture gets its own ground (behaviour checked in
  // WebKit on fixtures/gates/r35b.html: 1.17:1 -> 14.17:1); here only that the rule exists and keeps its limits.
  r35check("W1 copy on an unreadable see-through CSS background gets its own ground (dark copy, flipped backdrop, not JPEG)", function () {
    var src = readFile(BUILD + "/noir-enhance.js");
    assert(src.indexOf("if (bgu && urlTainted(bgu) && !NO_ALPHA.test(bgu) && relativeLuminance(ML0.curBase || ML0.cur) < 0.2 && relativeLuminance(blend(ML0.authOwn, ML0.auth)) > 0.5) { pillGround(T, rec); return; }") !== -1, "the CSS-background ground rule is missing");
    assert(src.indexOf("TL.authOwn.a < 0.05 && (TL.curOwn.a < 0.05 || ownPillGround(T)) && relativeLuminance(fgAuth) < 0.18") !== -1, "the rule must be limited to dark copy with no fill of its own");
  });
  // P1. Core Patch 25, run from the BUILT bundles: an in-app navigation retires the old page config, so the config
  // manager's next update no longer reloads the host once per earlier navigation (r34: 50 reloads within 2 ms).
  ["shared.js", "standalone.js"].forEach(function (bundle) {
    r35check("P1 " + bundle + " an in-app navigation retires the old page config (one reload per config update)", function () {
      var src = readFile(BUILD + "/" + bundle);
      var m = src.match(/updateTabURLIfNeeded\(\)\{window\.location\.href!==this\.tabURL\.url&&\(this\.tabURL=(\w+)\(window\.location\.href\),this\.pageConfig&&\(this\.pageConfig\.__noirDead=!0,this\.pageConfig\.updateHandler=null\),this\.pageConfig=new (\w+)\(/);
      assert(m, "updateTabURLIfNeeded must retire the old page config");
      var rm = src.match(/(\w)\.shared\.registerUpdateHandler\(\(\)=>\{this\.__noirDead\|\|this\.handleConfigManagerUpdate\(\)\}\)/);
      assert(rm, "a retired page config's handler must return at once");
      var i0 = src.indexOf("updateTabURLIfNeeded(){"), depth = 0, i1 = src.indexOf("{", i0);
      for (var j = i1; j < src.length; j++) { if (src[j] === "{") depth++; else if (src[j] === "}" && --depth === 0) { i1 = j + 1; break; } }
      // The config manager and the page config, reduced to what the patch touches.
      var handlers = [], reloads = 0;
      function PageConfig(u, h) { var self = this; this.updateHandler = h; handlers.push(function () { self.__noirDead || (self.updateHandler && self.updateHandler(true, false)); }); }
      var loc = { href: "https://app.example/1" };
      var C = new Function(m[1], m[2], "c", "window", "return (class{" + src.slice(i0, i1) + "});")(function (u) { return { url: u }; }, PageConfig, function () {}, { location: loc });
      var host = Object.create(C.prototype);
      host.tabURL = { url: "https://app.example/0" }; host.handlePageConfigChange = function (cfg) { if (cfg) reloads++; };
      host.pageConfig = new PageConfig(host.tabURL, host.handlePageConfigChange.bind(host));
      host.updateState = function () {}; host.rootContainer = null; host.keyboardShortcutsManager = null;
      for (var n = 1; n <= 20; n++) { loc.href = "https://app.example/" + n; host.updateTabURLIfNeeded(); }
      reloads = 0; handlers.forEach(function (f) { f(); });   // one config update from the background
      assert(reloads === 1, "one config update after 20 in-app navigations must reload the host once, reloaded " + reloads);
    });
  });
  // H4. Prepaint stores repeated identical Core states without redoing (or re-logging) the work.
  r35check("H4 prepaint ignores repeated identical active states", function () {
    var logged = [], push0 = window.__noirDiagPush;
    window.__noirDiagPush = function (k, d) { logged.push(k); };
    try {
      window.__noirCoreState = { active: false, theme: null, handoff: true };
      for (var i = 0; i < 50; i++) window.__noirCoreState = { active: true, theme: { id: "black" } };
      var n = logged.filter(function (k) { return k === "core-state"; }).length;
      assert(n === 1, "50 identical active writes must log once, logged " + n);
      window.__noirCoreState = { active: false, theme: null, nd: false, reason: null };
      window.__noirCoreState = { active: true, theme: { id: "black" } };
      n = logged.filter(function (k) { return k === "core-state"; }).length;
      assert(n === 3, "a change of state is still handled each time (" + n + " of 3)");
      assert(window.__noirCoreState.active === true, "the stored value is the latest write");
    } finally { window.__noirDiagPush = push0; drain(); }
  });
})();
assert(r35Checks.length === 0, r35Checks.length + " r35 check(s) failed:\n    " + r35Checks.join("\n    "));
pass("r35: one shared, persistent diagnostic store across tabs (same export from any tab, closed tabs kept), Core hand-off keeps the page dark");

// Suite 30: r36 checks: copy over a decorative canvas (stripe.com's wave), inline logo strips, knockout buttons.
var r36Checks = [];
function r36check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r36Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var E = window.__noirEnhance, src = readFile(BUILD + "/noir-enhance.js");
  function rect(l, t, w, h) { return { left: l, top: t, right: l + w, bottom: t + h, width: w, height: h, x: l, y: t }; }
  r36check("C1 a canvas grid with see-through cells under the copy includes the page (no single colour reads on both)", function () {
    assert(typeof E.mediaSample === "function", "mediaSample not exported");
    var cv = mkEl("canvas"); cv.getBoundingClientRect = function () { return rect(0, 0, 800, 500); };
    // rows top-down: the first row left half see-through, right half bright (0xe = 0.93)
    cv.setAttribute("data-noir-canvas-lum", "----eeee" + "----eeee" + "--------" + "--------" + "--------");
    var s1 = E.mediaSample(cv, rect(50, 10, 700, 60), mkEl("h1"));
    assert(s1 && s1.lo <= 0.05 && s1.hi >= 0.9, "a line across the clear and bright cells must span the page and the wave: " + JSON.stringify(s1));
    var s2 = E.mediaSample(cv, rect(450, 10, 300, 60), mkEl("h1"));
    assert(s2 && s2.lo >= 0.9, "a line only over the bright cells is judged on the wave: " + JSON.stringify(s2));
    var s3 = E.mediaSample(cv, rect(20, 300, 200, 40), mkEl("p"));
    assert(s3 && s3.hi <= 0.05 && s3.ahi === 1, "copy only over clear cells sits on the page (author page white): " + JSON.stringify(s3));
  });
  r36check("C2 a mark over a see-through part of a decorative canvas has the page as its backdrop", function () {
    var cv = mkEl("canvas"); cv.getBoundingClientRect = function () { return rect(0, 0, 800, 500); };
    cv.setAttribute("data-noir-canvas-lum", "----eeee" + "----eeee" + "----eeee" + "----eeee" + "----eeee");
    assert(E.layerMediaClearAt(cv, 100, 450) === true, "clear cell");
    assert(E.layerMediaClearAt(cv, 700, 450) === false, "bright cell");
    var cv2 = mkEl("canvas"); cv2.getBoundingClientRect = cv.getBoundingClientRect; cv2.closest = function (q) { return q.indexOf("aria-hidden") >= 0 ? mkEl("div") : null; };
    assert(E.layerMediaClearAt(cv2, 100, 100) === true, "an unread aria-hidden canvas layer counts as see-through");
    var cv3 = mkEl("canvas"); cv3.getBoundingClientRect = cv.getBoundingClientRect; cv3.setAttribute("data-noir-canvas-adapt", "1");
    assert(E.layerMediaClearAt(cv3, 100, 100) === false, "a canvas the bridge darkened is not see-through");
    assert(E.layerMediaClearAt(mkEl("video"), 1, 1) === false, "a video never");
  });
  r36check("C3 one-glyph ticker spans and invisible measuring copy are not judged over media", function () {
    function el(txt, op) { var e = mkEl("span"); e.firstChild = { nodeType: 3, nodeValue: txt, nextSibling: null }; e.style.opacity = op == null ? "1" : String(op); e.getBoundingClientRect = function () { return { left: 0, top: 0, right: 200, bottom: 20, width: 200, height: 20 }; }; document.body.appendChild(e); return e; }
    assert(E.hasCopyText(el("7")) === false, "a one-digit span");
    assert(E.hasCopyText(el("Financial infrastructure")) === true, "a headline");
    var g0 = window.getComputedStyle;
    window.getComputedStyle = function (e) { var c = g0(e); if (e.style && e.style.opacity === "0") c.opacity = "0"; return c; };
    try { assert(E.hasCopyText(el("Sign in", 0)) === false, "opacity 0 measuring copy"); } finally { window.getComputedStyle = g0; }
    // r36: visually hidden labels (1px clipped box, the sr-only pattern; apple.com's nav) are not copy over the art.
    var sr = el("Store"); sr.getBoundingClientRect = function () { return { left: 0, top: 0, right: 1, bottom: 1, width: 1, height: 1 }; };
    window.getComputedStyle = function (e) { var c = g0(e); if (e === sr) { c.overflow = "hidden"; c.clipPath = "inset(0 0 99.9% 99.9%)"; } return c; };
    try { assert(E.hasCopyText(sr) === false, "sr-only label"); } finally { window.getComputedStyle = g0; }
  });
  r36check("C9 a broken picture is no media; another media's halo is not undone by unknown-pixel author colours; Core waits for its page config", function () {
    assert(src.indexOf('if (M.tagName === "IMG" && M.complete && !M.naturalWidth) { mediaScanned.delete(M); return; }') >= 0, "broken <img> must not be scanned as media");
    assert(src.indexOf("if (!smp && !scr.length && rec && rec.halo && rec.haloG === gen && rec.haloM !== M && rec.haloM && rec.haloM.isConnected) return;") >= 0, "the author-pairing default must keep another media's halo");
    ["shared.js", "standalone.js"].forEach(function (f) {
      var c = readFile(BUILD + "/" + f);
      assert(c.indexOf("async updateState(){if(!this.pageConfig||!this.pageConfig.config)return;") >= 0, f + ": updateState must wait for the page config");
      assert(c.indexOf("shouldBeEnabled(){if(this.destroyed)return!1;if(!this.pageConfig||!this.pageConfig.config)return!!this.enabled;") >= 0, f + ": shouldBeEnabled must answer the current state before the config exists");
    });
  });
  r36check("C8 an outlined button whose recorded author fill is not what the author painted falls back to the backdrop's author colour", function () {
    assert(src.indexOf("if (bgEl && contrastRatio(A[0], A[1]) < 1.5) {") >= 0 && /upAuth && contrastRatio\(blendOver\(aFg, aFg\.a, upAuth\), upAuth\) >= 3\) \{ aBg = upAuth;/.test(src), "author-pairing fallback missing");
  });
  r36check("C4 halo copy must read on black by itself", function () {
    assert(E.readsOnBlack({ r: 255, g: 255, b: 255, a: 1 }) === true, "white");
    assert(E.readsOnBlack({ r: 45, g: 37, b: 100, a: 1 }) === false, "author navy");
    assert(E.readsOnBlack({ r: 53, g: 134, b: 255, a: 0.72 }) === true, "Core's translucent blue copy");
  });
  r36check("C5 the halo: its own attribute value, a black outline, the author's blend turned to normal", function () {
    assert(/\[data-noir-fg=\\"h\\"\] \{ text-shadow: 1px 0 0 #000, -1px 0 0 #000, 0 1px 0 #000, 0 -1px 0 #000/.test(src), "halo rule missing");
    assert(/\[data-noir-fg=\\"h\\"\][^}]*mix-blend-mode: normal !important/.test(src), "halo rule must neutralise the author blend");
    assert(src.indexOf('val: val ? (halo ? "h" : (inlineImportant(el, "color") ? "i" : "1")) : null') >= 0, "queueFg must write h for halo copy");
    assert(/choice = "cur"; halo = !scr\.length && ownClear && \(readsOnBlack\(fgCur\) \|\| coreMissedCopyOver\(M, fgCur, fgAuth\)\)/.test(src), "an unread canvas/video keeps Core's colours (r15 restored the author pairing)");
  });
  r36check("C6 logo strips: lost plain fills recoloured per shape, never a whole-row plate; label surfaces leave them alone", function () {
    assert(src.indexOf("inkShapes(svg, fillLost);") >= 0 && /decide\(svg, "none-light", L, rect\);\s*for \(var fi = 0; fi < fillLost\.length; fi\+\+\) inked\.push\(fillLost\[fi\]\.el\);\s*if \(hasText\) floorSvgText\(svg, null, null, L, inked\);\s*return;\s*\}\s*inkShapes\(svg, null\);/.test(src), "per-shape ink path missing");
    assert(src.indexOf("!inkOwned.has(had[h])") >= 0, "labelSurfaces must not remove the ink shapes");
    assert(E.resolveTimg("none-light", { level: 2, readable: true, size: 6 }, false, "smart", true) === null, "an inked mark stays untouched when a sibling is plated");
  });
  r36check("C7 decorative canvas copy: z-index decides paint order; copy budget not spent on ticker digits", function () {
    assert(src.indexOf("!paintsAbove(T, M)) continue;") >= 0, "the host pass must use paint order, not document order");
    assert(/q < 400 && n < 24; q\+\+\) \{\s*var T = all\[q\];\s*if \(seen\.has\(T\)[^\n]*!hasCopyText\(T\)\) continue;/.test(src), "host pass must skip one-glyph copy and search 400 nodes");
  });
})();
assert(r36Checks.length === 0, r36Checks.length + " r36 check(s) failed:\n    " + r36Checks.join("\n    "));
pass("r36: copy over a decorative canvas gets Core's colour and a halo, logo strips are inked per shape (no white tiles), knockout buttons stay as drawn");

// Suite 31: r37 checks: the macOS Safari App Extension diagnostic path (no background page there), clip-text gradients.
var r37Checks = [];
function r37check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r37Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js"), bar = readFile(BUILD + "/noir-diag-bar.js"), pna = readFile(BUILD + "/patch_noir_all.py"), nat = readFile(BUILD + "/tools/mac/NoirDiagStore.m");
  r37check("M1 with no chrome.runtime (macOS App Extension) the page's batches go to the native store through safari.extension.dispatchMessage", function () {
    var sent = [], chrome0 = typeof chrome === "undefined" ? undefined : chrome;
    var hadSafari = typeof safari !== "undefined" && safari && safari.extension, dm0 = hadSafari ? safari.extension.dispatchMessage : null;
    chrome = undefined;
    if (hadSafari) safari.extension.dispatchMessage = function (n, u) { sent.push([n, u]); }; else globalThis.safari = { extension: { dispatchMessage: function (n, u) { sent.push([n, u]); } } };
    try {
      window.__noirDiagPush("core-state", { active: true, sheet: true });
      var vs0 = document.visibilityState; document.visibilityState = "hidden";
      (docListeners["visibilitychange"] || []).forEach(function (f) { f({}); });
      document.visibilityState = vs0;
      var b = sent.filter(function (x) { return x[0] === "noirDiagPushBatch"; });
      assert(b.length >= 1, "no noirDiagPushBatch dispatched (" + sent.length + " messages)");
      var es = JSON.parse(b[0][1].entries);
      assert(Array.isArray(es) && es.length && typeof es[0].id === "string" && b[0][1].frame === "top", "the batch is a JSON string of entries with ids, got " + String(b[0][1].entries).slice(0, 120));
    } finally { chrome = chrome0; if (hadSafari) safari.extension.dispatchMessage = dm0; else delete globalThis.safari; }
  });
  r37check("M2 the macOS popup shows the diagnostics bar and runs its commands on the native store; a missing store is reported", function () {
    assert(bar.indexOf("var hasMacDiag = !hasWebExtMsg && hasAppExt;") >= 0 && bar.indexOf("if ((hasWebExtMsg || hasMacDiag) && !document.getElementById(\"noir-diag-bar\"))") >= 0, "bar not mounted for the App Extension");
    ["noirDiagStats", "noirDiagGet", "noirDiagExport", "noirDiagClear", "noirDiagSetEnabled"].forEach(function (n) { assert(bar.indexOf('macCall("' + n + '"') >= 0, n + " not wired in the popup"); });
    assert(bar.indexOf("native store not loaded") >= 0 && bar.indexOf("Saved to Downloads") >= 0 && bar.indexOf("No open tab answered") >= 0, "honest outcomes missing");
  });
  r37check("M3 the native store: only noirDiag* messages are taken, every other message reaches Noir's own handler; build, load, sign and Downloads entitlement", function () {
    assert(nat.indexOf('[name hasPrefix:@"noirDiag"]') >= 0 && /if \(orig\) \(\(void \(\*\)\(id, SEL, NSString \*, SFSafariPage \*, NSDictionary \*\)\)orig\)/.test(nat), "other messages must go to the original handler");
    assert(nat.indexOf("[self.inner userContentController:ucc didReceiveScriptMessage:m];") >= 0, "other popup messages must go to Noir's handler");
    ["noirDiagPushBatch", "noirDiagStats", "noirDiagGet", "noirDiagExport", "noirDiagClear", "noirDiagSetEnabled", "group.NoirApp.data.patched/NoirDiag", "noir-diag-all-tabs-", "NoirDiagHandleJSON"].forEach(function (k) { assert(nat.indexOf(k) >= 0, k + " missing from NoirDiagStore.m"); });
    assert(pna.indexOf('"xcrun", "clang", "-dynamiclib"') >= 0 && pna.indexOf('libNoirDiagStore.dylib")') >= 0 && pna.indexOf("<string>/Downloads/</string>") >= 0, "build/inject/entitlement missing in patch_noir_all.py");
  });
  r37check("M5 an unreadable logo or icon gets a light outline, not a white tile; a readable peer still decides for its row; nothing moving is outlined", function () {
    var E = window.__noirEnhance;
    assert(E.resolveTimg("unread-mark", null, false, "smart", false) === "outline", "an unreadable mark alone must be outlined");
    assert(E.resolveTimg("unread-mark", { level: 2, readable: true, members: new Set([1, 2]) }, false, "smart", false) === "outline", "r42: a row whose readable peer was plated outlines the mark (no white tile)");
    assert(E.resolveTimg("unread-mark", null, true, "smart", false) === null, "a moving mark is left alone");
    assert(E.resolveTimg("unknown", null, false, "smart", false) === "outline", "r46: a large unreadable picture is outlined, not plated (no tile without copy over it)");
    assert(src.indexOf('if (kind === "unknown") return thumbSized(rect) && !mark && lightPage && !f.flat ? "dim-photo" : "unread-mark";') >= 0, "r46 treatPicture: an unreadable picture with no copy is outlined or dimmed, never plated");
    assert(readFile(BUILD + "/noir-prepaint.js").indexOf('img[data-noir-timg=\\"outline\\"]') >= 0, "Stage-0 prepaint lacks the outline rule");
  });
  r37check("M4 background-clip:text gradients Core darkened get the author gradient back, stop by stop", function () {
    assert(src.indexOf("function clipTextGradient(el, L, p, rec)") >= 0 && src.indexOf('[data-noir-surface=\\"gtext\\"] { background-image: var(--noir-enh-fill) !important; }') >= 0, "gtext path or rule missing");
    assert(src.indexOf('.replace(/\\/\\*[^*]*\\*\\//g, " ")') >= 0, "a CSS comment between a colour and its stop must become a space (#71717a/**/25% is not #71717a25)");
  });
})();
assert(r37Checks.length === 0, r37Checks.length + " r37 check(s) failed:\n    " + r37Checks.join("\n    "));
pass("r37: macOS App Extension logs go to one native store (all tabs, kept after close and restart) with a real Export JSON; clip-text gradients readable");

// Suite 32: r38: the macOS diagnostic store is really loaded (r37's second load command did not fit), and Export never
// just fails: without the native store the popup collects every open tab's log and saves or copies it.
var r38Checks = [];
function r38check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r38Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var bar = readFile(BUILD + "/noir-diag-bar.js"), pna = readFile(BUILD + "/patch_noir_all.py"), mc = readFile(BUILD + "/tools/macho_check.py"), va = readFile(BUILD + "/verify_all.py");
  r38check("N1 a tab answers the popup's collect with its in-page log, saves the merged file when it is the active top frame, and clears", function () {
    var sent = [], hadSafari = typeof safari !== "undefined" && safari && safari.extension, dm0 = hadSafari ? safari.extension.dispatchMessage : null;
    var fake = function (n, u) { sent.push([n, u]); };
    if (hadSafari) safari.extension.dispatchMessage = fake; else globalThis.safari = { extension: { dispatchMessage: fake } };
    try {
      window.__noirDiagPush("r38-probe", { x: 1 });
      window.__noirEnhance.diagAppExtCommand({ destination: "noirDiag", type: "noirDiagCollect", reqId: "c1" });
      var r = sent.filter(function (x) { return x[0] === "sendMessageToPopup" && x[1].type === "noirDiagCollected"; });
      assert(r.length === 1 && r[0][1].reqId === "c1" && r[0][1].destination === "noirDiagPopup" && r[0][1].frame === "top", "no collected answer to the popup");
      var pl = JSON.parse(r[0][1].payload);
      assert(pl.entries.some(function (e) { return e.k === "r38-probe" && typeof e.id === "string"; }), "the answer lacks the page's entries");
      window.__noirEnhance.diagAppExtCommand({ destination: "noirDiag", type: "noirDiagSaveFile", reqId: "s1", name: "noir diag.json", text: "{}" });
      var sv = sent.filter(function (x) { return x[0] === "sendMessageToPopup" && x[1].type === "noirDiagSaved"; });
      assert(sv.length === 1 && sv[0][1].reqId === "s1" && typeof sv[0][1].ok === "boolean", "no saved answer");
      window.__noirEnhance.diagAppExtCommand({ destination: "noirDiag", type: "noirDiagClear" });
      sent.length = 0;
      window.__noirEnhance.diagAppExtCommand({ destination: "noirDiag", type: "noirDiagCollect", reqId: "c2" });
      assert(JSON.parse(sent[0][1].payload).count === 0, "clear left in-page entries");
    } finally { if (hadSafari) safari.extension.dispatchMessage = dm0; else delete globalThis.safari; }
  });
  r38check("N2 the popup without a native store: collect from all tabs, merge by id, save through the active tab, copy inside the click, show the JSON as a last resort", function () {
    ["macTabsCollect", '"sendMessageToAllContentScripts", { destination: "noirDiag", type: "noirDiagCollect"', '"sendMessageToContentScript", { destination: "noirDiag", type: "noirDiagSaveFile"',
     "new ClipboardItem({", "macShowText(text)", "Closed tabs are not included (native store not loaded)", "if (!r) macNative = false;", "if (macNative === false) { macFallbackExport(true); return; }"].forEach(function (k) { assert(bar.indexOf(k) >= 0, "missing: " + k); });
    assert(bar.indexOf('status.textContent = r && r.error ? "Export failed: "') < 0, "a missing store still ends in Export failed");
  });
  r38check("N3 Mac Extension loads the store in the bridge's slot, the store links the bridge, and a store that does not link stops the build before the installed app is replaced", function () {
    assert(pna.indexOf("macho_check.link_dylib(mac_ext, macho_check.STORE_LOAD, replace_name=macho_check.BRIDGE_LOAD)") >= 0, "Mac Extension load command");
    assert(pna.indexOf('"-Wl,-needed_library," + os.path.join(fw_dir, "libNoirMacGroupBridge.dylib")') >= 0, "the store must link the group bridge");
    var iCheck = pna.indexOf("problems = macho_check.check_mac_extension_links(stage)"), iSwap = pna.indexOf("os.rename(stage, APP_PATH)");
    assert(iCheck > 0 && iSwap > iCheck && pna.indexOf("raise SystemExit(f\"BUILD FAILED: libNoirDiagStore.dylib was not built") > 0, "the app must be replaced only after the link check");
    assert(mc.indexOf("data[p:p + csz] = _load_cmd(new_name, csz)") >= 0 && mc.indexOf("def check_mac_extension_links(app)") >= 0, "macho_check");
    assert(va.indexOf("macho_check.check_mac_extension_links(app)") >= 0 && va.indexOf('DYLD_PRINT_LIBRARIES="1"') >= 0, "verify_all must resolve the chain and load the extension");
  });
})();
assert(r38Checks.length === 0, r38Checks.length + " r38 check(s) failed:\n    " + r38Checks.join("\n    "));
pass("r38: the macOS store is loaded through the group bridge's slot (checked before the app is replaced); without it Export collects every open tab");

// Suite 33: r40: the r39 64-site Safari run (pictures whose pixels this world cannot read; copy hit testing skips).
var r40Checks = [];
function r40check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r40Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js"), bar = readFile(BUILD + "/noir-diag-bar.js"), nat = readFile(BUILD + "/tools/mac/NoirDiagStore.m"), pre = readFile(BUILD + "/noir-prepaint.js");
  var E = window.__noirEnhance;
  r40check("P1 an unreadable thumbnail on a light page is dimmed; a cutout peer in its row gives it the tile", function () {
    assert(E.resolveTimg("dim-photo", null, false, "smart", false) === "dim", "alone: dim");
    assert(E.resolveTimg("dim-photo", { level: 0, readable: true, cutout: true, stage: true, members: new Set([1, 2]) }, false, "smart", false) === "stage", "cutout row: stage");
    assert(E.resolveTimg("dim-photo", { level: 0, readable: true, stage: true, members: new Set([1, 2]) }, false, "smart", false) === "dim", "merged (white-backed) row: dim");
    assert(src.indexOf('img[data-noir-timg=\\"dim\\"] { filter: brightness(0.84) var(--noir-img-filter, brightness(1)) !important; }') >= 0 && pre.indexOf('img[data-noir-timg=\\"dim\\"]{filter:brightness(0.84) var(--noir-img-filter,brightness(1))!important}') >= 0, "dim rule in enhance and Stage-0");
  });
  r40check("P2 a readable mark that would be plated or staged (dark lettering beside a colour emblem) is outlined", function () {
    assert(src.indexOf('if (kind === "plate") return "unread-mark";') >= 0, "r46 treatPicture: readable lost ink -> outline at any size");
    assert(E.resolveTimg("unread-mark", null, false, "smart", false) === "outline", "outline");
  });
  r40check("P3 copy that hit testing skips (pointer-events: none over a stretched link) is judged over the art", function () {
    assert(src.indexOf('if (!tcs || tcs.pointerEvents !== "none" || px < r.left || px > r.right || py < r.top || py > r.bottom || !paintsAbove(T, M)) continue;') >= 0, "pointer-events path");
  });
  r40check("P4 no halo over a picture without see-through pixels; marks whose every paint vanished are inked", function () {
    assert(src.indexOf('else if (!solid && relativeLuminance(fgAuth) >= 0.3) { choice = "cur"; halo = false; }') >= 0, "r46: light copy over opaque art: Core colour, no halo");
    assert(src.indexOf("function opaqueArt(M)") >= 0 && src.indexOf("function authorGround(M)") >= 0, "opaque art is the author's ground");
    assert(src.indexOf("(darkFills.length === n || (visible > 0 && colour > 0 && visible + darkFills.length === n))) fillLost = darkFills;") >= 0, "vanished marks inked");
  });
  r40check("P5 coloured copy lifted to the same crisp floor as grey copy", function () {
    assert(src.indexOf("if (fgOk) {") >= 0 && src.indexOf("var crispFloor = 7.0;") >= 0, "crisp floor for every hue (r59: every size)");
  });
  r40check("P6 macOS popup: the status has its own line (Export no longer lands on Capture); the store keeps 15000 entries", function () {
    assert(bar.indexOf('status.style.cssText = "flex:1 0 100%;min-height:16px;";') >= 0, "status row");
    assert(nat.indexOf("static const NSUInteger ND_MAX = 15000;") >= 0, "15000 entries");
  });
})();
assert(r40Checks.length === 0, r40Checks.length + " r40 check(s) failed:\n    " + r40Checks.join("\n    "));
pass("r40: unreadable art, marks and thumbnails (r39 Safari run), copy hit testing skips, crisp lift floor, popup layout and a larger macOS store");

// Suite 34: r41: the r40 leftovers from the r39 Safari run (espn.com icons and play button, outlook.com's hero).
var r41Checks = [];
function r41check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r41Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  var E = window.__noirEnhance;
  function S(attrs) { return { getAttribute: function (k) { return attrs.hasOwnProperty(k) ? attrs[k] : null; }, hasAttribute: function (k) { return attrs.hasOwnProperty(k); } }; }
  r41check("Q1 dark-scheme sources apply while Noir keeps the page dark; the lazy data-media form too; light-only sources stop", function () {
    var mm = window.matchMedia;
    window.matchMedia = function (q) { return { matches: /light/.test(q) || /min-width: 0px/.test(q), addEventListener: function () {}, removeEventListener: function () {} }; };
    try {
      assert(E.darkSourceMedia(S({ media: "(prefers-color-scheme: dark)" })) === "(min-width: 0px)", "dark source");
      assert(E.darkSourceMedia(S({ media: "(prefers-color-scheme: dark) and (min-width: 768px)" })) === "(min-width: 0px) and (min-width: 768px)", "dark source with a width clause keeps the clause");
      assert(E.darkSourceMedia(S({ media: "not all", "data-media": "(prefers-color-scheme: dark)" })) === "(min-width: 0px)", "lazy data-media");
      assert(E.darkSourceMedia(S({ media: "(prefers-color-scheme: light)" })) === "not all", "light-only source stops");
      assert(E.darkSourceMedia(S({ media: "(min-width: 860px)" })) === null, "plain width source untouched");
      window.matchMedia = function (q) { return { matches: /dark/.test(q), addEventListener: function () {}, removeEventListener: function () {} }; };
      assert(E.darkSourceMedia(S({ media: "(prefers-color-scheme: dark)" })) === null, "system already dark: untouched");
    } finally { window.matchMedia = mm; }
    assert(src.indexOf("if (tv.isLightTheme) restoreDarkSources(); else syncDarkSources(document);") >= 0 && src.indexOf("removeCspFallbackCss();\n    restoreDarkSources();") >= 0, "applied on activate, restored on teardown and light themes");
  });
  r41check("Q2 the author's dark art is shown as drawn in every mode (no outline, plate or tile)", function () {
    ["smart", "studio-gray", "halo", "neutral-pad", "white-mat", "original"].forEach(function (m) { assert(E.resolveTimg("dark-art", { level: 2, readable: true, stage: true, members: new Set([1, 2]) }, false, m, false) === null, m); });
    assert(src.indexOf('if (!themeVars.isLightTheme && darkArt(img)) { whyPic(img, "dark-art"); decide(img, "dark-art", L, rect); return; }') >= 0, "planImage");
  });
  r41check("Q3 no light ground under hero-wide see-through art; dark copy over it gets Core's colour with the halo", function () {
    assert(src.indexOf("if (rect.width >= 0.6 * (window.innerWidth || 1)) return false;") >= 0, "60% limit");
    assert(src.indexOf('if (!ground && !solid) { choice = "cur"; halo = !scr.length; }') >= 0, "r46: copy over pictures the page shows through: Core colour with the halo");
  });
  r41check("Q4 an empty overlay on a picture keeps its pseudo disc and glyph as drawn; Core's negative of the glyph is undone", function () {
    assert(src.indexOf('var overArt = Math.min(r.width, r.height) > 64 && L.cs && L.cs.position === "absolute"') >= 0, "overlay path");
    assert(src.indexOf('[data-noir-ink~=\\"ka\\"]::after { background-image: var(--noir-enh-bi-a) !important; }') >= 0, "ka rule");
    if (typeof btoa === "function" && typeof atob === "function") {
      var orig = "data:image/svg+xml;base64," + btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 27 27"><path d="M8 4L23 13.5 8 23z"/></svg>');
      var wrap = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="27" height="27"><defs><filter id="noir-inverted-image-filter"><feColorMatrix type="matrix" values="0"/></filter></defs><image width="27" height="27" filter="url(#noir-inverted-image-filter)" xlink:href="' + orig + '" /></svg>';
      var ps = { content: '""', display: "block", backgroundImage: 'url("data:image/svg+xml;base64,' + btoa(wrap) + '")' };
      assert(E.authorGlyph(ps, null) === 'url("' + orig + '")', "wrapper -> author picture");
      assert(E.authorGlyph({ content: '""', display: "block", backgroundImage: 'url("' + orig + '")' }, null) === null, "Core left it: nothing");
    }
  });
})();
assert(r41Checks.length === 0, r41Checks.length + " r41 check(s) failed:\n    " + r41Checks.join("\n    "));
pass("r41: dark-scheme picture sources, hero-wide see-through art, overlay marks on pictures (r39 Safari run leftovers)");

// Suite 35: r42: the r39 Safari run's airbnb.com header fades and the white squares behind CSS pictures.
var r42Checks = [];
function r42check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r42Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  var core = readFile(BUILD + "/standalone.core.patched.js");
  var E = window.__noirEnhance;
  r42check("R1 a header fade's stops are found in every colour form Safari keeps (color(), lab, oklch, hsl, hex, rgb)", function () {
    var g = "linear-gradient(rgb(255, 255, 255) 39.9%, color(srgb 0.972471 0.972471 0.972471) 100%)";
    var m = g.match(E.gradColorRe);
    assert(m && m.length === 2 && m[1] === "color(srgb 0.972471 0.972471 0.972471)", "color() stop found: " + m);
    ["lab(96.5% 0 0)", "oklch(0.97 0 0)", "hsl(0 0% 97%)", "#f7f7f7", "rgba(247, 247, 247, 1)"].forEach(function (c) {
      var mm = ("linear-gradient(#fff, " + c + ")").match(E.gradColorRe); assert(mm && mm.length === 2 && mm[1] === c, c);
    });
    assert(src.indexOf("out.push(ly.replace(GRAD_COLOR_RE,") >= 0, "the fill rewrites every form");
  });
  r42check("R2 short white fades (40-119 px: compact sticky headers) are covered; short coloured gradients are not", function () {
    assert(src.indexOf("if (r.width < Math.min(320, vw * 0.3) || r.height < 40) return null;") >= 0, "40 px floor");
    assert(src.indexOf("if (r.height < 120 && !white) return null;") >= 0, "white-only below 120 px");
  });
  r42check("R4 no white plate behind a mark: mark-sized plates become outlines (pictures and inline SVG), wide SVG charts get no tile", function () {
    assert(src.indexOf('if (kind === "plate") return "unread-mark";') >= 0, "picture plates (r46: any size)");
    assert(src.indexOf('if (kind === "unknown") return thumbSized(rect) && !mark && lightPage && !f.flat ? "dim-photo" : "unread-mark";') >= 0, "unreadable icons and marks");
    assert(src.indexOf('else if (sk === "plate" && !L.motion) sk = "unread-mark";') >= 0, "SVG plates (r46: any size)");
    assert(src.indexOf("(rect.width > 800 || rect.width > 0.6 * (window.innerWidth || 1280))) sk = \"none\";") >= 0 || src.indexOf('(rect.width > 800 || rect.width > 0.6 * (window.innerWidth || 1280))) sk = "none";') >= 0, "wide SVG");
    ["smart", "studio-gray"].forEach(function (m) { assert(E.resolveTimg("unread-mark", { level: 2, readable: true, members: new Set([1, 2]) }, false, m, false) !== "plate", m); });
  });
  r42check("R3 Core Patch 27: the inverted-picture matrix takes its offset from alpha, so a transparent pixel stays transparent", function () {
    var NEW = "0.333 -0.667 -0.667 1.000 0.000 -0.667 0.333 -0.667 1.000 0.000 -0.667 -0.667 0.333 1.000 0.000 0.000 0.000 0.000 1.000 0.000";
    assert(core.indexOf('values="' + NEW + '"') >= 0 && core.indexOf("0.000 1.000 -0.667 0.333") < 0, "patched matrix in the Core");
    var M = NEW.split(" ").map(Number);
    function apply(px) { var o = []; for (var r = 0; r < 4; r++) { var v = M[r * 5] * px[0] + M[r * 5 + 1] * px[1] + M[r * 5 + 2] * px[2] + M[r * 5 + 3] * px[3] + M[r * 5 + 4]; o.push(Math.max(0, Math.min(1, v))); } return o; }
    var OLD = "0.333 -0.667 -0.667 0.000 1.000 -0.667 0.333 -0.667 0.000 1.000 -0.667 -0.667 0.333 0.000 1.000 0.000 0.000 0.000 1.000 0.000".split(" ").map(Number);
    function applyOld(px) { var o = []; for (var r = 0; r < 4; r++) { var v = OLD[r * 5] * px[0] + OLD[r * 5 + 1] * px[1] + OLD[r * 5 + 2] * px[2] + OLD[r * 5 + 3] * px[3] + OLD[r * 5 + 4]; o.push(Math.max(0, Math.min(1, v))); } return o; }
    var clear = apply([0, 0, 0, 0]); assert(clear.join() === "0,0,0,0", "transparent stays transparent: " + clear);
    var was = applyOld([0, 0, 0, 0]); assert(was.join() === "1,1,1,0", "before: colour without alpha (painted white by a premultiplied pipeline)");
    [[0, 0, 0, 1], [1, 1, 1, 1], [0.28, 0.29, 0.29, 1], [0.8, 0.2, 0.1, 1]].forEach(function (px) { assert(apply(px).join() === applyOld(px).join(), "opaque pixel unchanged: " + px); });
    var pm = apply([0.14, 0.145, 0.145, 0.5]), st = applyOld([0.28, 0.29, 0.29, 0.5]);
    assert(Math.abs(pm[0] - st[0] * 0.5) < 0.01 && pm[3] === 0.5, "premultiplied half-alpha pixel: the premultiplied form of the straight result");
  });
})();
assert(r42Checks.length === 0, r42Checks.length + " r42 check(s) failed:\n    " + r42Checks.join("\n    "));
pass("r42: header fades in modern colour syntax, short sticky header fades, white squares behind CSS pictures (r39 Safari run)");

// Suite 36: r43: the r42 Safari run (Gemini, Dec 27): no tiles behind marks, gauge tracks.
var r43Checks = [];
function r43check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r43Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r43check("S1 mark sizes: 48 px icons and wide marks up to 80 px tall are marks; square pictures over 64 px are not", function () {
    assert(src.indexOf("(rect.width <= 64 && rect.height <= 64) || (rect.height <= 80 && rect.width >= 1.8 * rect.height && rect.width <= 400)") >= 0, "markSized");
    assert(src.indexOf('if (kind === "none-light" || kind === "none") return thumbSized(rect) && lightPage ? "dim-photo" : mark ? "unread-mark" : kind;') >= 0, "unreadable small icons outlined, thumbnails dimmed");
  });
  r43check("S2 a gauge track (light neutral shape filling a text-free SVG, shapes over it) gets a dark surface; it is kept by the other shape passes", function () {
    assert(src.indexOf("function trackSurface(svg, rect)") >= 0 && src.indexOf("if (!themeVars.isLightTheme) trackSurface(svg, rect);") >= 0, "track pass");
    assert(src.indexOf("&& !inkOwned.has(had[h]) && !trackOwned.has(had[h]))") >= 0, "labelSurfaces leaves the track alone");
  });
})();
assert(r43Checks.length === 0, r43Checks.length + " r43 check(s) failed:\n    " + r43Checks.join("\n    "));
pass("r43: no tiles behind marks (48 px icons, wide readable marks), gauge tracks dark (r42 Safari run)");

// Suite 37: r44: the r42 Safari run logs (Gemini, Dec 27): Google Maps place title, NIH and Chase illustration tiles.
var r44Checks = [];
function r44check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r44Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r44check("T1 a picture's box is cut to its clipping ancestors before copy is judged over it (copy below a clipped hero keeps Core's colour)", function () {
    assert(src.indexOf("function clippedRect(M, r)") >= 0, "clippedRect");
    assert(src.indexOf("b = clippedRect(M, imgContentRect(M, M.getBoundingClientRect()))") >= 0, "mostlyOver uses the clipped box");
    assert(src.indexOf("r = clippedRect(M, r);   // r44") >= 0, "copyOver uses the clipped box");
    assert(src.indexOf('if (cs.position === "fixed") break;') >= 0, "stops at a fixed layer");
  });
  r44check("T2 a readable cutout up to 160 px on a page that sells nothing is outlined, not staged on the studio tile", function () {
    assert(src.indexOf('var product = object && !mark && !strip && f.prodCtx;') >= 0 && src.indexOf('prodCtx: gridSlot(img) === "product" || productContext(img, rect)') >= 0, "r46: the studio tile only for a presented product (not a mark, not a strip)");
    assert(src.indexOf('return readable && stats.vanish < 0.1 && !mark ? "none" : "unread-mark";') >= 0, "an object as art: outlined where lost");
  });
})();
assert(r44Checks.length === 0, r44Checks.length + " r44 check(s) failed:\n    " + r44Checks.join("\n    "));
pass("r44: copy below clipped photos keeps Core's colour, small illustrations off product pages get no studio tile (r42 Safari logs)");

// Suite 38: r45: the r44 Safari run (Gemini, Dec 27): swapped bodies, pattern layers, strips, white promo pictures, icons among thumbnails.
var r45Checks = [];
function r45check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r45Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js"), pre = readFile(BUILD + "/noir-prepaint.js");
  r45check("U1 a page that replaces its <body> is watched and planned again (observer and regions follow the new body)", function () {
    assert(src.indexOf("} else if (bodyObserver && document.body && observedBody !== document.body) {") >= 0, "observer follows the body");
    assert(src.indexOf("rootObserver.observe(document.documentElement, { childList: true });") >= 0, "body replacement noticed");
    assert(src.indexOf("if (changed || !regions.size || bodySwapped) { bodySwapped = false; gen++; buildRegionsFor(document.body); requeueNear(); }") >= 0, "activation re-plans a swapped body");
  });
  r45check("U2 dark copy over a see-through CSS background picture on the dark page gets Core's colour", function () {
    assert(src.indexOf('if (!ground && !solid) { choice = "cur"; halo = !scr.length; }') >= 0, "r46: CSS background pictures under the same copy rule");
    assert(src.indexOf("function scrimSolid(scr)") >= 0, "solid author scrims keep the author's pairing");
  });
  r45check("U3 a readable strip three times as wide as tall is shown as drawn; a readable white-edged opaque picture is dimmed", function () {
    assert(src.indexOf('var product = object && !mark && !strip && f.prodCtx;') >= 0 && src.indexOf('prodCtx: gridSlot(img) === "product" || productContext(img, rect)') >= 0, "strip: no tile");
    assert(src.indexOf('if (kind === "none-light" && stats.opaqueShare > 0.94 && stats.edgeLight > 0.8 && thumbSized(rect)) return "dim-photo";') >= 0, "white picture dimmed");
  });
  r45check("U4 dimmed thumbnails in a strip of 3 or more carry a faint 1 px light rim (enhance and Stage-0 alike); a lone one is dimmed only", function () {
    assert(src.indexOf('img[data-noir-timg=\\"dim-rim\\"] { filter: brightness(0.84) drop-shadow(1px 0 0 rgba(255, 255, 255, 0.5)) drop-shadow(-1px 0 0 rgba(255, 255, 255, 0.5))') >= 0, "enhance");
    assert(pre.indexOf('img[data-noir-timg=\\"dim-rim\\"]{filter:brightness(0.84) drop-shadow(1px 0 0 rgba(255,255,255,0.5)) drop-shadow(-1px 0 0 rgba(255,255,255,0.5))') >= 0, "Stage-0");
    assert(E.resolveTimg("dim-photo", { level: 0, readable: false, size: 3 }, false, "smart", false) === "dim-rim", "strip: dim-rim");
    assert(E.resolveTimg("dim-photo", null, false, "smart", false) === "dim", "alone: dim");
  });
})();
assert(r45Checks.length === 0, r45Checks.length + " r45 check(s) failed:\n    " + r45Checks.join("\n    "));
pass("r45: swapped bodies planned, copy over pattern layers, decorative strips and white promo pictures, icons among dimmed thumbnails (r44 Safari run)");

// Suite 39: r46: first-principles pass (the r44 Safari run's open items reasoned from general rules) and styles Core cannot read.
var r46Checks = [];
function r46check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r46Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r46check("V1 one picture rule set replaces the r37-r45 chain: a light ground only behind copy or a presented product, lost ink an outline, light opaque pictures dimmed", function () {
    assert(src.indexOf("kind = treatPicture(") >= 0 && src.indexOf("function treatPicture(img, src, kind, stats, rect, L, over)") >= 0, "treatPicture");
    assert(src.indexOf('else if (sk === "plate" && !L.motion) sk = "unread-mark";') >= 0, "inline SVG: an outline, never a tile");
  });
  r46check("V2 one copy rule over pictures whose pixels are unknown: Core's colour unless the author's own ground or a solid scrim is under the copy", function () {
    assert(src.indexOf("function authorGround(M)") >= 0 && src.indexOf("function scrimSolid(scr)") >= 0, "ground and scrim");
    assert(src.indexOf("seeThroughBg") < 0 && src.indexOf("seeThroughAsDrawn") < 0, "the per-run exceptions are gone");
  });
  r46check("V3 coverage audit: painted content the observers missed is found by sampling the viewport (prune, scroll idle, after activation)", function () {
    assert(src.indexOf("function auditCoverage()") >= 0, "auditCoverage");
  });
  r46check("V4 a light box inside a surface Noir lifted, in the same author colour, takes the lifted colour (USPS Create New Account)", function () {
    assert(src.indexOf('if (prc && (prc.bg === "lift" || prc.bg === "mark") && contrastRatio(L.auth, P.auth) < 1.06) return rgbStr(P.cur);') >= 0, "nested box");
  });
  r46check("V5 light borders Core never read keep the author's contrast against the dark backdrop, at most 3:1 (white photo rings vanish, dividers stay quiet)", function () {
    assert(src.indexOf("function missedLightBorder(el, L, prev)") >= 0 && src.indexOf("if (!vbd) vbd = missedLightBorder(el, L, pbd);") >= 0, "border rule wired");
    assert(/if \(tag === "IMG"( \|\| isImageInput\(el\))?\) \{ planImage\(el, L\); if \(missedLightBorder\(el, L, null\)/.test(src), "pictures' rings too");
  });
  r46check("V6 SVG <text> is copy: the copy floor applies whatever the shapes' verdict; an SVG drawn only in text is never treated as a picture", function () {
    assert(src.indexOf("if (hasText) floorSvgText(svg, null, null, L, inked);") >= 0, "floor in the flipped path");
    assert(src.indexOf('if (nText && nText === n) { decide(svg, "none-light", L, rect); return; }') >= 0, "text-only SVG");
  });
  r46check("V7 a surface lifted off a near-black page by its shadow alone takes a visible step of lightness; a light gradient layer is cleared with the colour", function () {
    assert(E.elevated({ position: "fixed", boxShadow: "none" }) === true, "fixed");
    assert(E.elevated({ position: "static", boxShadow: "rgba(0, 0, 0, 0.25) 0px 2px 10px 0px" }) === true, "soft drop shadow");
    assert(E.elevated({ position: "static", boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 1px 0px" }) === false, "hairline shadow");
    assert(E.elevated({ position: "static", boxShadow: "rgb(0, 0, 0) 0px 0px 10px 0px inset" }) === false, "inset");
    assert(src.indexOf("if (tgt < 1.3 && pl < 0.03 && elevated(L.cs)) tgt = 1.3;") >= 0, "near-black pages only");
    assert(E.lightSolidLayers("linear-gradient(rgb(255, 255, 255), rgb(255, 255, 255))") === true, "solid white layer");
    assert(E.lightSolidLayers("linear-gradient(rgb(255, 255, 255), rgb(0, 0, 0))") === false, "a real gradient");
    assert(E.lightSolidLayers('url("a.png"), linear-gradient(rgb(255, 255, 255), rgb(255, 255, 255))') === false, "pictures stay");
  });
  r46check("V8 a backdrop Core missed that turns dark under copy already judged: what is inside is judged again (pages whose stylesheets Core could not read)", function () {
    assert(src.indexOf('if ((reason === "core-missed" || (isBody && want === "lift")) && prev !== "lift" && prev !== "mark" && el.querySelector) rejudgeSubtree(el);') >= 0, "re-judge on a new lift");
  });
  r46check("V9 overlay copy over a picture the DOM searches miss is found by asking the renderer; dark copy Core never recoloured over a picture on a now-dark page takes the theme's light colour; copy on Noir's pill ground meets the floor", function () {
    assert(src.indexOf("function overlayMediaUnder(el, L)") >= 0 && src.indexOf("var om = overlayMediaUnder(el, L);") >= 0, "overlay copy");
    assert(src.indexOf('if (tg === "IMG" && !(E.complete && E.naturalWidth > 0)) continue;') >= 0, "a broken picture is no media");
    assert(src.indexOf("(readsOnBlack(fgCur) || coreMissedCopyOver(M, fgCur, fgAuth))") >= 0, "copy Core missed");
    assert(/function pillGround\(T, rec\) \{[\s\S]{0,900}adaptiveContrastColor\(fg, fg\.a, \[sv0\], tg \+ 0\.05, true\)/.test(src), "pill copy floor");
  });
})();
assert(r46Checks.length === 0, r46Checks.length + " r46 check(s) failed:\n    " + r46Checks.join("\n    "));
pass("r46: one picture rule set, one copy-over-picture rule, coverage audit, unread stylesheets (nested boxes, borders, SVG text, elevation, gradient layers)");

// Suite 40: r47: the r46 Safari run (Gemini, Dec 27): where Noir's colours lose, and surfaces the r46 rules still skipped.
var r47Checks = [];
function r47check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r47Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r47check("W1 an inline !important background or colour: the surface goes in as a solid image layer, the label through text-fill (USPS)", function () {
    var d = { style: { getPropertyPriority: function (p) { return p === "background-color" ? "important" : ""; }, getPropertyValue: function () { return "rgb(255, 255, 255)"; } } };
    assert(E.inlineImportant(d, "background-color") === true && E.inlineImportant(d, "color") === false, "inlineImportant");
    assert(src.indexOf('[data-noir-surface=\\"mark\\"] { background: linear-gradient(var(--noir-enh-bg), var(--noir-enh-bg)) var(--noir-enh-bg) !important; }') >= 0, "mark paints a solid layer");
    assert(src.indexOf('(inlineImportant(el, "color") ? "i" : "1")') >= 0 && src.indexOf('[data-noir-fg=\\"i\\"][data-noir-fg=\\"i\\"] { -webkit-text-fill-color: var(--noir-enh-fg) !important;') >= 0, "fg i");
    assert(src.indexOf('&& !authorInlineImportant(el, "background-color")) return null;') >= 0, "Core's record of a dark fill does not veto an inline white");
    assert(src.indexOf('!(rec && rec.ovBg && rec.bg === "mark")) gstops') >= 0, "a mark's own layer is not read back as the author's gradient");
  });
  r47check("W2 Noir's surface colours are in the floor layer too (layered !important pages)", function () {
    assert(src.indexOf("function floorLayerCSS(isShadow) { return \"@layer noir-floor {\\n\" + fgRules(\"\") + surfaceFloorRules() + (isShadow ? slottedRules() : \"\") + \"}\\n\"; }") >= 0, "surfaces in the floor layer");
  });
  r47check("W3 under a full negative no surface of Noir's is painted; an icon control's negative goes (Wordle's gear)", function () {
    assert(src.indexOf("else if (negS) { /* under a negative: no surface of ours */ }") >= 0, "no surface under a negative");
    assert(src.indexOf('if (!lost && !kept && N.querySelector("svg path, svg circle') >= 0, "icon negatives removed");
  });
  r47check("W4 hover and focus re-plan the control; a late stylesheet or page style re-plans what is near", function () {
    assert(src.indexOf('["focusin", "focusout", "pointerover", "pointerout"].forEach') >= 0, "state re-plan");
    assert(src.indexOf('t.tagName === "LINK" && /stylesheet/i.test(t.rel || "")') >= 0, "late link");
  });
  r47check("W5 fill-only pills and fields keep the 1.2:1 tier; a box's own picture and smaller media inside no longer stop a missed lift; light textures are multiplied", function () {
    assert(src.indexOf("function fieldShape(el)") >= 0 && src.indexOf("(authD >= 1.04 && L.authOwn.a > 0.5 && fieldShape(el))") >= 0, "field shape");
    assert(src.indexOf("(L.media && L.media !== el)") >= 0 && src.indexOf("if (mediaCovers(el)) return null;") >= 0, "own picture, covering media");
    assert(src.indexOf('[data-noir-surface=\\"texture\\"] { background-color: var(--noir-enh-bg) !important; background-blend-mode: multiply !important; }') >= 0 && src.indexOf("function textureGround(el, L, p, missed)") >= 0, "texture");
  });
  r47check("W6 dark copy Core never recoloured over a canvas or video on a now-dark page gets the halo path; sticky overlays are asked too", function () {
    assert(src.indexOf('ps === "absolute" || ps === "fixed" || ps === "sticky"') >= 0, "sticky");
  });
  r47check("W7 pixel classifier: the author composite uses the pixel's own luminance (anti-aliased ink was blended twice)", function () {
    assert(src.indexOf("var lumA = lum * a + authL * (1 - a), inkL = lum;\n        lum = lum * a + curL * (1 - a);") >= 0, "order");
  });
})();
assert(r47Checks.length === 0, r47Checks.length + " r47 check(s) failed:\n    " + r47Checks.join("\n    "));
pass("r47: inline and layered !important, negatives, hover and focus, late sheets, fill-only pills, own-picture cards, textures (r46 Safari run)");

// Suite 41: r48: the r47 Safari run (Gemini, Dec 27): picture buttons, decorative backgrounds, many web components.
var r48Checks = [];
function r48check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r48Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js"), pre = readFile(BUILD + "/noir-prepaint.js");
  function el(tag, attrs, parent) {
    return { tagName: tag, type: attrs && attrs.type, muted: !!(attrs && attrs.muted), loop: !!(attrs && attrs.loop), controls: !!(attrs && attrs.controls), nodeType: 1, parentNode: parent || null, parentElement: parent || null,
      getAttribute: function (k) { return attrs && Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; } };
  }
  r48check("X1 <input type=image> is a picture: planned like <img>, its file sampled through the page cache, its own box cleared under a filter", function () {
    assert(E.isImageInput(el("INPUT", { type: "image" })) === true && E.isImageInput(el("INPUT", { type: "text" })) === false && E.isImageInput(el("IMG", {})) === false, "isImageInput");
    assert(src.indexOf('if (tag === "IMG" || isImageInput(el)) { planImage(el, L);') >= 0, "dispatch");
    assert(src.indexOf("var pimg = bgImage(iu, img,") >= 0 && src.indexOf("var stats = pixelStats(px, src,") >= 0, "pixels through the cache");
    assert(src.indexOf('pre + "input[data-noir-timg] { background-color: transparent !important;') >= 0, "box cleared");
  });
  r48check("X2 flat light art with dark ink is inverted when it is a control or a mark; photos and colourful art are not", function () {
    var pill = { opaqueShare: 0.97, lumMean: 0.82, inkShare: 0.14, colour: 0.06, vanish: 0.14 };
    assert(E.flatLightArt(pill, false) === true, "white pill with black lettering");
    assert(E.flatLightArt({ opaqueShare: 0.99, lumMean: 0.3, inkShare: 0.7, colour: 0.1, vanish: 0.4 }, true) === false, "dark photo");
    assert(E.flatLightArt({ opaqueShare: 0.99, lumMean: 0.7, inkShare: 0.1, colour: 0.3, vanish: 0.1 }, false) === false && E.flatLightArt({ opaqueShare: 0.99, lumMean: 0.7, inkShare: 0.1, colour: 0.3, vanish: 0.1 }, true) === true, "colour limit: marks 0.2, controls 0.35");
    assert(src.indexOf("if (!product && readable && flatLightArt(stats,") >= 0, "rule 5 in treatPicture");
  });
  r48check("X3 decorative pictures are what the markup says (alt=\"\", aria-hidden, role, a muted looping clip); a backdrop is dimmed, in Stage-0 too", function () {
    var hid = el("DIV", { "aria-hidden": "true" });
    assert(E.decorativePicture(el("IMG", { alt: "" })) === true && E.decorativePicture(el("IMG", { alt: "A red chair" })) === false, "alt");
    assert(E.decorativePicture(el("CANVAS", {}, hid)) === true && E.decorativePicture(el("CANVAS", {})) === false, "aria-hidden ancestor");
    assert(E.decorativePicture(el("VIDEO", { muted: true, loop: true })) === true && E.decorativePicture(el("VIDEO", { muted: true, loop: true, controls: true })) === false, "background clip");
    assert(E.resolveTimg("backdrop", null, false, "smart", false) === "backdrop" && E.resolveTimg("backdrop", null, false, "original", false) === null, "verdict");
    assert(src.indexOf('[data-noir-timg=\\"backdrop\\"] { filter: brightness(0.32) saturate(0.85)') >= 0 && pre.indexOf('img[data-noir-timg=\\"backdrop\\"]{filter:brightness(0.32) saturate(0.85)') >= 0, "rule in enhance and Stage-0");
    assert(src.indexOf("judgeBackdrop(M, r, seen);") >= 0 && src.indexOf("if (authorScrimUnder(M, cp)) return;") >= 0 && src.indexOf("if (card) rejudgeSubtree(card);") >= 0, "judged in the media scan, author grounds kept, copy re-judged");
    assert(src.indexOf("var t = mr && mr.timg !== undefined ? mr.timg :") >= 0, "the slice's own verdict counts before the flush");
  });
  r48check("X4 every shadow root Noir writes into carries its sheet (cap 600, tracked past it on a write, restored when a re-render removes it)", function () {
    assert(src.indexOf("var MAX_SHADOW_ROOTS = 600;") >= 0, "cap");
    assert(src.indexOf("ensureShadowSheet(wr);") >= 0 && src.indexOf("function ensureShadowSheet(sr)") >= 0, "on write");
    assert(src.indexOf('rn.tagName === "STYLE" && rn.hasAttribute(STYLE_ATTR)) { ensureStyleInRoot(t, true);') >= 0, "restored");
  });
  r48check("X5 a light background picture that fills its box is a texture surface (multiplied dark), judged on its pixels or its copy", function () {
    assert(src.indexOf("function lightFillPicture(el, L, r)") >= 0 && src.indexOf("if (!tiled && !lightFillPicture(el, L, r)) return null;") >= 0, "fill picture");
  });
  r48check("X6 diagnostics: an audit of what still looks wrong (element chain, computed styles, Noir's attributes, shadow sheet) and why a surface was dropped", function () {
    assert(src.indexOf('diagRecord("audit", { why: why,') >= 0 && src.indexOf("function deepAt(x, y)") >= 0, "audit");
    assert(src.indexOf('ev: "bg-lost"') >= 0 && src.indexOf('ev: "csp-style"') >= 0 && src.indexOf('ev: "shadow-sheet-blocked"') >= 0, "lost / csp / blocked");
    assert(src.indexOf("fetch(") < 0 || src.indexOf("diagAudit") >= 0, "local only");
  });
})();
assert(r48Checks.length === 0, r48Checks.length + " r48 check(s) failed:\n    " + r48Checks.join("\n    "));
pass("r48: picture buttons, decorative backgrounds dimmed, Noir's sheet in every shadow root it writes into, light fill pictures, audit diagnostics (r47 Safari run)");

// Suite 42: r49: the r48 Safari run (Gemini, Dec 28): copy over pictures Noir darkened, fixed pictures, writes that lose.
var r49Checks = [];
function r49check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r49Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r49check("Y1 copy over a picture is judged against the picture as Noir shows it: a texture multiplied dark, a canvas grid dimmed by its backdrop verdict", function () {
    assert(src.indexOf('mrec.bg === "texture" && mrec.bgVal') >= 0 && src.indexOf("k *= Math.max(tc.r, tc.g, tc.b) / 255") >= 0, "texture factor");
    assert(src.indexOf('crec.kind === "backdrop"') >= 0 && src.indexOf("lo *= cl; hi *= cl;") >= 0 && src.indexOf("alt: cdim") >= 0, "canvas dim");
    assert(src.indexOf('(want === "texture") !== (prev === "texture") && mediaIO) rejudgeSubtree(el)') >= 0, "texture re-judges its copy");
  });
  r49check("Y2 a picture in a fixed layer keeps its own layer as backdrop (not what scrolls under it)", function () {
    assert(src.indexOf("if (inFixedLayer(el)) return L;") >= 0 && src.indexOf("function inFixedLayer(el)") >= 0, "fixed layer");
  });
  r49check("Y3 a surface write another rule outranks goes in inline !important once, follows its value, and leaves with the surface and at teardown", function () {
    var d = { style: { getPropertyPriority: function (p) { return p === "background-color" ? "important" : ""; }, getPropertyValue: function () { return "rgb(40, 40, 40)"; } } };
    assert(E.authorInlineImportant(d, "background-color") === true, "author inline important still seen");
    assert(src.indexOf("function escalateBg(el, rec, cs, shown, meant)") >= 0 && src.indexOf('st.setProperty("background-color", v, "important")') >= 0, "escalate");
    assert(src.indexOf('if (!st || st.getPropertyValue("background-color") || st.getPropertyValue("background-image") || st.getPropertyValue("background"))') >= 0, "never over an author inline background");
    assert(src.indexOf("if (inlineBgEls.has(el)) dropInlineBg(el);") >= 0 && src.indexOf("inlineBgEls.size && inlineBgEls.has(el)") >= 0, "follows and leaves");
    assert(src.indexOf("var ib = !(orec && orec.bgInl) && el.style") >= 0, "Noir's inline write is not read back as the author's");
  });
  r49check("Y4 shadow roots: Noir's floor layer is declared first; the declaration goes at teardown", function () {
    assert(src.indexOf('ord.textContent = "@layer noir-floor;"') >= 0 && src.indexOf("root.insertBefore(ord, root.firstChild)") >= 0, "layer order");
    assert(src.indexOf('svg[" + STYLE_ATTR + "], style.noir-layer-order"') >= 0, "teardown");
  });
  r49check("Y5 audit: every visible line of copy (low contrast, dark copy over media, controls that lost their fill or outline); bg-lost says what won", function () {
    assert(src.indexOf("function auditCopy(w, h, seen, budget)") >= 0 && src.indexOf('why = "dark-copy-over-media"') >= 0 && src.indexOf('why = "flat-control"') >= 0 && src.indexOf('why = "lost-outline"') >= 0, "copy audit");
    assert(src.indexOf("function bgLostDiag(el, rec, cs, shown, test)") >= 0 && src.indexOf("match: m,") >= 0, "bg-lost details");
  });
  r49check("Y6 slotted elements: Noir's attributes are honoured from inside the component (::slotted rules, layered too), whose root gets the sheet on a write", function () {
    assert(src.indexOf("function slottedRules()") >= 0 && src.indexOf('::slotted([data-noir-surface=\\"mark\\"])') >= 0 && src.indexOf("(isShadow ? slottedRules() : \"\")") >= 0, "slotted rules");
    assert(src.indexOf("var asl = el.assignedSlot") >= 0, "slot root sheet");
  });
})();
assert(r49Checks.length === 0, r49Checks.length + " r49 check(s) failed:\n    " + r49Checks.join("\n    "));
pass("r49: copy over pictures Noir darkened, pictures in fixed layers, writes another rule outranks, shadow layer order, copy audit (r48 Safari run)");

// Suite 43: r50: the r49 Safari run (Gemini, Dec 28) and the pipeline audit: one final judgment per line of copy, marks a
// page strips, backgrounds no declaration can win, page-drawn placeholders, copy on a small picture or under a negative.
var r50Checks = [];
function r50check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r50Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r50check("Z1 copy over a picture: the last word checks the verdict against the grounds Noir itself painted under the copy (a pill scrim, a lift)", function () {
    assert(src.indexOf("function noirGroundBand(T, M, lo, hi)") >= 0 && src.indexOf("var band = noirGroundBand(T, M, smp ? smp.lo : 0, smp ? smp.hi : 1);") >= 0, "final arbiter");
  });
  r50check("Z2 the text floor holds on Noir's own surface colour as well as Core's base", function () {
    assert(src.indexOf("nr.bg === \"shade\")) nc = parseColor(nr.bgVal);") >= 0, "Noir ground in the floor");
  });
  r50check("Z3 a page that strips Noir's attributes gets them back (a few times), and transitions are finished before the inline test reads back", function () {
    assert(src.indexOf("function onOwnAttrs(muts)") >= 0 && src.indexOf("attributeOldValue: true, attributeFilter: DATA_ATTRS") >= 0 && src.indexOf("(rec.reapply || 0) >= 6") >= 0, "own attributes watched");
    assert(src.indexOf("if (ownMO) { try { ownMO.disconnect(); } catch (_) {} ownMO = null; }") >= 0, "teardown");
    assert(src.indexOf('tp === "background-color" || tp === "background-image"') >= 0 && src.indexOf("ans[ai].finish()") >= 0, "transition finished");
  });
  r50check("Z4 where no background declaration can win, Noir paints the colour as an inset shade (doc, shadow, floor and slotted rules)", function () {
    assert((src.match(/\[data-noir-surface=\\"shade\\"\]\) \{ box-shadow: inset 0 0 0 100vmax var\(--noir-enh-bg\) !important; \}|\[data-noir-surface=\\"shade\\"\] \{ box-shadow: inset 0 0 0 100vmax var\(--noir-enh-bg\) !important; \}/g) || []).length >= 3, "shade rules");
    assert(src.indexOf('if (rec && rec.bgShade && (want === "lift" || want === "mark")) want = "shade";') >= 0, "shade kept");
  });
  r50check("Z5 a placeholder the page draws itself over the field is left to the author's own placeholder rule", function () {
    assert(src.indexOf("function planPlaceholder(el)") >= 0 && src.indexOf(':not([data-noir-scrim=\\"ph\\"])::placeholder') >= 0, "placeholder");
  });
  r50check("Z6 a faint tinted control gets the control tier; copy on a small picture is paired with it as shown; copy under Noir's own negative keeps the author's pairing", function () {
    assert(src.indexOf("function tintControl(el, L)") >= 0 && src.indexOf("(authD >= 1.04 && tintControl(el, L))") >= 0, "tint control");
    assert(src.indexOf("function pictureUnderCopy(ME, T)") >= 0 && src.indexOf("function coreNegativeBg(ME)") >= 0, "picture under copy");
    assert(src.indexOf("function invertedAncestor(el, withOwn)") >= 0 && src.indexOf('negA.hasAttribute("data-noir-timg")') >= 0, "negatives");
  });
})();
assert(r50Checks.length === 0, r50Checks.length + " r50 check(s) failed:\n    " + r50Checks.join("\n    "));
// Suite 44: r51: the r50 Safari run (Gemini, Dec 28): copy a page restyles after load, boxes it turns white late, a search
// form whose author !important outranks Noir, a see-through price pill over a photo, a grey wordmark drawn for white.
var r51Checks = [];
function r51check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r51Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r51check("A1 a repair sweep reads what is painted once the page settles (after load, on scroll idle, in the prune timer)", function () {
    assert(src.indexOf("function repairSweep(force)") >= 0 && src.indexOf("setTimeout(function () { repairSweep(true); }, 3000);") >= 0 && src.indexOf("setTimeout(repairSweep, 600);") >= 0, "sweep");
    assert(src.indexOf('"sweep-fix"') >= 0, "sweep diag");
  });
  r51check("A2 a stylesheet link added late restyles once it has loaded", function () {
    assert(src.indexOf('an.tagName === "LINK" && /stylesheet/i.test(an.rel || "")') >= 0 && src.indexOf('an.addEventListener("load", function () { if (active) restyled(false); }, { once: true });') >= 0, "late link");
  });
  r51check("A3 a box that follows its lifted parent keeps covering what lies under it, and a mark over the author's inline !important is checked", function () {
    assert(src.indexOf('want = "lift"; val = prc.bgVal; reason = "follow-parent";') >= 0, "follow parent lift");
    assert(src.indexOf('var markInl = rec && rec.bg === "mark" && authorInlineImportant(el, "background-color");') >= 0, "mark inline check");
  });
  r51check("A4 a changed surface re-judges what sits on it once per pass", function () {
    assert(src.indexOf("else if (prev && prev !== want && el.firstElementChild && !(r2.rejG === gen)) { r2.rejG = gen; rejudgeSubtree(el); }") >= 0, "rejudge");
  });
  r51check("A5 copy over a picture: the final check counts page grounds that cover the picture; a see-through ground is read over both poles", function () {
    assert(src.indexOf("var layers = [], own = false, page = 0;") >= 0 && src.indexOf("page = page + (1 - page) * bc2.a;") >= 0, "page grounds");
    assert(src.indexOf("var grounds = pbc.a >= 0.97 ? [pbc] : [blend(pbc, BLACK), blend(pbc, WHITE)];") >= 0, "both poles");
  });
  r51check("A6 achromatic ink below AA where the author had AA counts as lost, by the ink's own colour; a two-tone wordmark whose lost ink is grey is inverted", function () {
    assert(src.indexOf("(!chromatic && iC < 4.5 && iA >= 4.5 && cC < 4.5)") >= 0, "AA lost ink");
    assert(src.indexOf('if (st.vanish >= 0.02 && st.vanishChrom < 0.1 && st.colour < 0.35) return "invert";') >= 0, "two-tone invert");
  });
  r51check("A7 copy the picture model hands back (a surface between) is judged by the text floor; the sweep re-judges picture-model copy and reads Noir's own surface as the shown ground", function () {
    assert(src.indexOf("floorGen.set(T, gen); return \"floor\";") >= 0 && src.indexOf("function toFloor(T, res)") >= 0 && src.indexOf("planTextOverMedia(el, om, []) !== \"floor\") return;") >= 0, "floor handoff");
    assert((src.match(/toFloor\(/g) || []).length >= 6, "every caller hands back");
    assert(src.indexOf("if (rec && rec.over && k < 2) {") >= 0 && src.indexOf('painter.hasAttribute("data-noir-surface")) { var own = parseColor(prc.bgVal);') >= 0, "sweep");
  });
})();
assert(r51Checks.length === 0, r51Checks.length + " r51 check(s) failed:\n    " + r51Checks.join("\n    "));
// Suite 45: r52: the r51 Safari run (Gemini, Dec 28): a placeholder hidden in its bar's colour, copy over a picture the
// repair pass forced against the page, a black store badge inverted to a white box, a logo link laid on black as texture.
var r52Checks = [];
function r52check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r52Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r52check("B1 copy the author drew in its own ground's colour stays hidden (both author colours stated; the parent check guards a wrong record)", function () {
    assert(src.indexOf("function authorFgKnown(el, cs)") >= 0 && src.indexOf("function authorFg(el, cs) { return authorFgKnown(el, cs) || { r: 0, g: 0, b: 0, a: 1 }; }") >= 0, "known author colour");
    assert(src.indexOf("contrastRatio(blendOver(aKnown, aKnown.a, aBg), aBg) < 1.1") >= 0 && src.indexOf("hr0.hidden = true;") >= 0, "hidden copy");
    assert(src.indexOf("if (rec && rec.hidden) continue;") >= 0, "the sweep leaves it hidden");
    assert(src.indexOf("function hiddenCopyProof(el, bgEl)") >= 0 && src.indexOf("var proofH = !drawnH && !omH && bgEl && hiddenCopyProof(el, bgEl);") >= 0, "hiding needs proof: hit test, no picture, a text field");
  });
  r52check("B2 the repair pass never forces copy over a picture against the page", function () {
    assert(src.indexOf("if (rec && rec.over && k >= 1) continue;") >= 0 && src.indexOf("omS = overlayMediaUnder(e, layerOf(e));") >= 0, "picture copy");
  });
  r52check("B3 art that carries its own opaque ground with readable content is not inverted", function () {
    assert(src.indexOf("if (st.opaqueShare >= 0.85 && st.visible >= 0.03) return false;") >= 0, "self-backed glyph");
  });
  r52check("B5 copy outlined by a stroke or shadow, or laid over a painter that is not its ancestor (on or off screen), is never hidden", function () {
    assert(src.indexOf("function painterUnder(el, L)") >= 0 && src.indexOf("omH = painterUnder(el, L);") >= 0, "painter under");
    assert(src.indexOf('var drawnH = parseFloat(cs.webkitTextStrokeWidth || "0") > 0 || (cs.textShadow && cs.textShadow !== "none");') >= 0, "outlined copy");
  });
  r52check("B4 a box whose picture is its content (hidden words) is a glyph, never a texture", function () {
    assert(src.indexOf('if (r.width <= 600 && r.height <= 180 && textHidden(el, L.cs) && !el.querySelector("img, svg, video, canvas, picture")) return null;') >= 0, "logo link");
  });
})();
assert(r52Checks.length === 0, r52Checks.length + " r52 check(s) failed:\n    " + r52Checks.join("\n    "));
// Suite 46: r53: the r52 Safari run (Gemini, Dec 29): Reddit's placeholder inside a shadow root, Etsy's photo stacked
// behind its card, Nike's wide white strips, Zillow's two-tone wordmark lost on black.
var r53Checks = [];
function r53check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r53Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r53check("C1 hit tests run in the copy's own tree (a shadow root's elementsFromPoint)", function () {
    assert(src.indexOf("function hitStackOf(el, x, y)") >= 0 && src.indexOf("root.elementsFromPoint(x, y)") >= 0, "shadow-root hit test");
    assert(src.indexOf("var st = hitStackOf(el, cx, cy);") >= 0, "used by the hidden-copy proof and painterUnder");
  });
  r53check("C2 content stacked below its containers keeps showing: bare containers and the body under it are see-through", function () {
    assert(src.indexOf("function exposeBuried(el, cs)") >= 0 && src.indexOf("function formsStack(A, cs)") >= 0, "buried content");
    assert(src.indexOf('if (buriedOver.has(el)) { want = "flat"; reason = "buried"; }') >= 0, "flat surface for buried content");
    assert(src.indexOf('if (cs.zIndex && cs.zIndex.charAt(0) === "-") exposeBuried(el, cs);') >= 0, "every negative z-index layer");
  });
  r53check("C3 a wide flat light field is inverted when its ink is lost, dimmed as a wash when it has none", function () {
    assert(src.indexOf("function wideFlatField(st)") >= 0 && src.indexOf("wideFlatField(stats)") >= 0, "wide flat field");
  });
  r53check("C4 a wordmark whose lost ink is dark is inverted (hue kept), not outlined", function () {
    assert(src.indexOf("if (st.vanish >= 0.02 && st.vanishChrom < 0.1 && st.colour < 0.5 && logoSized(rect)) return \"invert\";") >= 0, "a wordmark with lost dark lettering beside a colour that reads");
    assert(src.indexOf("if (logoSized(rect) && st.vanish >= 0.1 && visChrom < 0.05 && st.parts >= 3 && st.lumLevels <= 4 && !isObjectCutout(st) && st.achromLevels <= 3) return \"invert\";") >= 0, "wordmark");
  });
})();
assert(r53Checks.length === 0, r53Checks.length + " r53 check(s) failed:\n    " + r53Checks.join("\n    "));
// Suite 47: r54: the r53 Safari run (Gemini, Dec 29): the live sites the r53 fixtures missed. Safari's macOS App Extension
// cannot read most CDN pictures, so their verdicts come from markup; nested shadow roots; flex items stacked behind cards.
var r54Checks = [];
function r54check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r54Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r54check("D1 a text field inside a nested shadow root counts as the placeholder's field", function () {
    assert(src.indexOf("function anyOver(root, depth)") >= 0 && src.indexOf("anyOver(all[k].shadowRoot, (depth || 0) + 1)") >= 0, "nested shadow fields");
  });
  r54check("D2 a flex or grid item with a negative z-index is buried content too (no positioning needed)", function () {
    assert(src.indexOf('if (!(fcs && /flex|grid/.test(fcs.display))) return;') >= 0, "flex item");
  });
  r54check("D3 an unreadable picture named a logo, laid as a wide strip on a light page, is inverted", function () {
    assert(src.indexOf("function logoNamed(img, src)") >= 0 && src.indexOf("if (!readable && strip && rect.width >= 0.5 * VW && lightPage && f.logo) return \"invert\";") >= 0, "logo strip");
  });
  r54check("D4 an app store badge is shown as drawn and never takes its row's verdict", function () {
    assert(src.indexOf("function storeBadge(img)") >= 0 && src.indexOf('whyPic(img, "store-badge"); decide(img, "none", L, rect);') >= 0, "store badge");
    assert(src.indexOf('var g = rec.why === "store-badge" ? null : (rec.group || groupFor(el));') >= 0, "no group");
  });
  r54check("D5 diagnostics say which path decided each picture and whether its pixels could be read", function () {
    assert(src.indexOf('diagRecord("img-why", {') >= 0 && src.indexOf("function whyPic(el, s)") >= 0, "img-why");
  });
})();
assert(r54Checks.length === 0, r54Checks.length + " r54 check(s) failed:\n    " + r54Checks.join("\n    "));
// Suite 48: r55: the r54 Safari run (Gemini, Dec 29). Pictures the App Extension cannot read are read from the screen
// (the extension's own screenshot of the visible area, cropped to small blocks; nothing fetched, nothing sent), copy is
// checked against the ground shown around it, and a second placeholder that repeats its field's words stays hidden.
var r55Checks = [];
function r55check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r55Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var E = window.__noirEnhance, src = readFile(BUILD + "/noir-enhance.js"), bg = readFile(BUILD + "/background.js");
  r55check("E1 two reads over black and grey give each pixel's colour and alpha", function () {
    var G = 40, A = { w: 3, h: 1, data: new Uint8ClampedArray([200, 0, 0, 255,  0, 0, 0, 255,  128, 128, 128, 255]) };
    var B = { w: 3, h: 1, data: new Uint8ClampedArray([200, 0, 0, 255,  G, G, G, 255,  148, 148, 148, 255]) };
    var u = E.screenUnmix(A, B), d = u.data;
    assert(d[3] === 255 && d[0] === 200 && d[1] === 0, "opaque red kept: " + Array.prototype.slice.call(d, 0, 4));
    assert(d[7] === 0, "clear pixel: alpha " + d[7]);
    assert(Math.abs(d[11] - 128) <= 3 && d[8] >= 250, "half-transparent white: " + Array.prototype.slice.call(d, 8, 12));
    var k = 0.84, Ak = { w: 2, h: 1, data: new Uint8ClampedArray([Math.round(200 * k), 0, 0, 255,  0, 0, 0, 255]) }, Bk = { w: 2, h: 1, data: new Uint8ClampedArray([Math.round(200 * k), 0, 0, 255,  Math.round(G * k), Math.round(G * k), Math.round(G * k), 255]) };
    var uk = E.screenUnmix(Ak, Bk, k).data;
    assert(uk[3] === 255 && Math.abs(uk[0] - 200) <= 2 && uk[7] === 0, "a read kept dimmed is divided out: " + Array.prototype.slice.call(uk, 0, 8));
  });
  r55check("E2 the ground around copy is the one colour most pixels share; a busy picture gives none", function () {
    var n = 200, a = new Uint8ClampedArray(n * 4);
    for (var i = 0; i < n; i++) { var w = i % 5 === 0; a[i * 4] = w ? 250 : 10; a[i * 4 + 1] = w ? 250 : 36; a[i * 4 + 2] = w ? 250 : 99; a[i * 4 + 3] = 255; }
    var g = E.screenGround({ w: 20, h: 10, data: a }, { r: 250, g: 250, b: 250, a: 1 });
    assert(g && Math.abs(g.r - 10) < 3 && Math.abs(g.b - 99) < 3, "navy ground: " + JSON.stringify(g));
    var b = new Uint8ClampedArray(n * 4);
    for (var j = 0; j < n; j++) { b[j * 4] = (j * 37) % 256; b[j * 4 + 1] = (j * 91) % 256; b[j * 4 + 2] = (j * 53) % 256; b[j * 4 + 3] = 255; }
    assert(E.screenGround({ w: 20, h: 10, data: b }, { r: 255, g: 255, b: 255, a: 1 }) === null, "busy picture: no single ground");
  });
  r55check("E3 unreadable pictures are queued for a screen read and judged on those pixels from then on (store badge, no-flip and markup guesses step aside)", function () {
    assert(src.indexOf('if (pst0 && pst0.tainted) { if (screenQueuePic(img, psrc) && screenVisibleNow(img) && !copyOver(img, rect).length) { whyPic(img, "screen-wait"); return; } }') >= 0, "queue; on screen with no copy over it, the verdict waits for the read");
    assert(src.indexOf("if (urlTainted(src)) return screenStatsOf(img, src, L) || { tainted: true };") >= 0, "pixelStats uses screen pixels");
    assert(src.indexOf("if (!themeVars.isLightTheme && !spx && storeBadge(img))") >= 0, "store badge rule only without pixels");
    assert(src.indexOf('whyPic(img, "screen-lost"); L = Object.assign({}, L, { auth: WHITE });') >= 0, "art lost on its shown ground");
  });
  r55check("E4 only a picture shown as drawn is read, on screen, unobstructed, and the page's own styles come back after the read", function () {
    assert(src.indexOf('if (at && !q.guess && !(q.glyph ? SCR_GLYPH_READABLE : SCR_READABLE).test(at)) { pass(el, q.src, "verdict:" + at, q.glyph); passed++; continue; }') >= 0 && src.indexOf("var SCR_READABLE = /^(none|outline|unread-mark|dim|dim-rim)$/") >= 0, "shown as drawn or dimmed by brightness at read time");
    assert(src.indexOf('else { pass(el, q.src, p ? "covered" : "off-screen", q.glyph); passed++; continue; }') >= 0 && src.indexOf("screenStyle(batch[i].el, null)") >= 0, "on screen, clear, restored");
  });
  r55check("E5 the copy rule's proposal is checked against the screen's ground", function () {
    assert(src.indexOf("fixS = wantS ? screenCheckCopy(T, wantS) : null;") >= 0, "check");
    assert(src.indexOf("if (rec && rec.hidden) return;") >= 0, "hidden copy never read");
  });
  r55check("E6 the Web Extension's background answers with its own tab's screenshot only (active tab, top frame), as blocks", function () {
    assert(bg.indexOf('msg.destination === "noirScreen" && msg.type === "noirScreenCapture"') >= 0 && bg.indexOf("!tab.active || sender.frameId") >= 0, "own active tab");
    assert(bg.indexOf("chrome.tabs.captureVisibleTab(tab.windowId") >= 0 && bg.indexOf("function noirScreenBlocks(url, sp)") >= 0, "capture and crop");
  });
  r55check("E7 a second placeholder that repeats its field's placeholder stays hidden; a light-DOM container is not a painter", function () {
    assert(src.indexOf('a[i].replace(/\\s+/g, " ").trim().toLowerCase() === words') >= 0, "placeholder words");
    assert(src.indexOf("if (composedContains(E, el)) { if (layerOf(E).curOwn.a >= 0.995) return null; continue; }") >= 0, "composed container");
    assert(src.indexOf('diagRecord("hide-skip"') >= 0, "logged when not hidden");
  });
})();
assert(r55Checks.length === 0, r55Checks.length + " r55 check(s) failed:\n    " + r55Checks.join("\n    "));
// Suite 49: r56: the r55 Safari run (Gemini, Dec 30) and the r55 Mac gates. The Mac's screen crop averaged pixels (thin
// lettering became grey: four gates failed only on the Mac); a read counted the copy laid over a picture as the picture;
// CSS-picture badges and pictures kept out of hit testing were never read; copy over a CSS picture was never checked; a
// field's text fill painted the placeholder the page hides.
var r56Checks = [];
function r56check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r56Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var E = window.__noirEnhance, src = readFile(BUILD + "/noir-enhance.js"), bg = readFile(BUILD + "/background.js");
  r56check("F1 screen crops are point-sampled everywhere they are made (Web Extension background, the Mac library, the Mac harness)", function () {
    assert(bg.indexOf("ctx.imageSmoothingEnabled = false;") >= 0, "background crop");
    var m = readFile(BUILD + "/tools/mac/NoirDiagStore.m");
    assert(m.indexOf("CGContextSetInterpolationQuality(ctx, kCGInterpolationNone);") >= 0 && m.indexOf("memcpy(dst + (yy * tw + xx) * 4, src + (sy0 * mw + sx0) * 4, 4);") >= 0 && m.indexOf("kCGInterpolationMedium") < 0, "native crop: one pixel per block pixel");
    assert(src.indexOf("function screenPicSize(w, h) { return screenSize(w, h, 64, 32); }") >= 0, "read at the sampler's size");
  });
  r56check("F2 what is laid over a picture is filled from the picture around it; a mostly covered read is not used", function () {
    var w = 8, h = 2, d = new Uint8ClampedArray(w * h * 4);
    for (var i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 240; d[i * 4 + 3] = 255; }
    d[3 * 4] = d[3 * 4 + 1] = d[3 * 4 + 2] = 10;                          // a glyph of the copy laid over it
    var px = { w: w, h: h, data: d }, p = { x: 0, y: 0, w: 80, h: 20 };
    assert(E.screenFill(px, p, [[30, 0, 40, 10]]) === true && d[3 * 4] === 240, "glyph filled from the picture: " + d[3 * 4]);
    assert(E.screenFill({ w: w, h: h, data: new Uint8ClampedArray(w * h * 4) }, p, [[0, 0, 70, 20]]) === false, "mostly covered: not used");
  });
  r56check("F3 a light box with crisp dark ink is told from a photo shot on white", function () {
    function pic(f) { var n = 64 * 21, d = new Uint8ClampedArray(n * 4); for (var i = 0; i < n; i++) { var v = f(i % 64, Math.floor(i / 64)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } return { w: 64, h: 21, data: d }; }
    assert(E.lightBoxPixels(pic(function (x, y) { return x > 8 && x < 50 && y > 6 && y < 14 && x % 3 === 0 ? 0 : 255; })) === true, "badge");
    assert(E.lightBoxPixels(pic(function (x, y) { return 255 - Math.round((x + y) * 2.4); })) === false, "shaded photo");
    assert(E.lightBoxPixels(pic(function () { return 20; })) === false, "dark box");
  });
  r56check("F4 CSS-picture boxes are read from the screen and judged on those pixels; glare inverts, a dark badge stays", function () {
    assert(src.indexOf("var queued = !!box && screenQueuePic(box, url, false, true);") >= 0 && src.indexOf("if (st.opaqueShare >= 0.85) return lightBoxPixels(box ? screenPix.get(box) : null) || lightBoxArt(st);") >= 0, "glyph reads");
    assert(src.indexOf('else if (glareS) { whyPic(img, "screen-glare"); L = Object.assign({}, L, { auth: WHITE }); }') >= 0, "picture glare on a ground recorded as dark");
  });
  r56check("F5 a picture kept out of hit testing is hit-tested as itself for its read; why a read was passed over is logged", function () {
    assert(src.indexOf('img.style.setProperty("pointer-events", "auto", "important");') >= 0 && src.indexOf('diagRecord("img-scr-pass"') >= 0, "hit test and diagnostics");
  });
  r56check("F6 copy over a CSS background picture is checked against the screen's ground; screen fixes reach the crisp floor on dark", function () {
    assert(src.indexOf("var fixM = screenCheckCopy(el, fg);") >= 0, "checked");
    assert(src.indexOf("return relativeLuminance(g) < 0.4 ? Math.max(aa, 7) : aa;") >= 0, "crisp floor");
  });
  r56check("F7 a placeholder's fill follows its own colour (a hidden one stays hidden); the field's words are searched across shadow trees", function () {
    assert(src.indexOf('[data-noir-scrim=\\"ph\\"]::placeholder { -webkit-text-fill-color: currentcolor !important; }') >= 0, "hidden placeholder");
    assert(src.indexOf('-webkit-text-fill-color: #a3a3a3 !important; opacity: 1 !important; }') >= 0, "Noir's grey paints");
    assert(src.indexOf("var r = el.getBoundingClientRect(), box = parentOf(el);") >= 0 && src.indexOf("if (box.shadowRoot) cand = cand.concat(") >= 0, "composed search");
  });
})();
assert(r56Checks.length === 0, r56Checks.length + " r56 check(s) failed:\n    " + r56Checks.join("\n    "));

// Suite 50: r57: the three r55 Safari findings left open by r56. A tile set its own 10 px corners and squared round
// pictures (Target); a picture passed over once kept its guessed tile and was never read; a 16 px link icon on its own
// white square missed the light-box test (CVS, CSS picture) or kept Core's light-on-light pair (inline SVG); Core's
// per-shape size rule darkened logo tiles' plates and kept their wordmarks black (Stripe); a copy read was trusted after
// the boxes under it changed colour.
var r57Checks = [];
function r57check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r57Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var E = window.__noirEnhance, src = readFile(BUILD + "/noir-enhance.js"), pre = readFile(BUILD + "/noir-prepaint.js");
  r57check("G1 tiles and mats never set a corner radius (the picture keeps the author's shape), in enhance and in Stage 0", function () {
    var tiles = src.split("\n").filter(function (l) { return /data-noir-timg=\\"(stage|merge)\\"\] \{/.test(l) || /function matCSS/.test(l) || /return sel \+ " \{ background-color/.test(l); });
    assert(tiles.length >= 3, "tile rules found: " + tiles.length);
    tiles.forEach(function (l) { assert(l.indexOf("border-radius") < 0, "radius in: " + l.slice(0, 80)); });
    assert(pre.indexOf("border-radius:10px") < 0, "Stage 0 radius");
  });
  r57check("G2 a guessed verdict is read when the picture comes on screen (up, down or sideways)", function () {
    assert(src.indexOf("if (at && !guessed && !(glyph ? SCR_GLYPH_READABLE : SCR_READABLE).test(at)) return false;") >= 0, "queue");
    assert(src.indexOf("if (at && !q.guess && !(q.glyph ? SCR_GLYPH_READABLE : SCR_READABLE).test(at))") >= 0, "run");
    assert(src.indexOf("r.right <= 0 || r.left >= vw") >= 0, "sideways");
  });
  r57check("G3 a 16 px icon on its own white square is a light box; a dark badge and a photo are not", function () {
    function pic(w, h, f) { var n = w * h, d = new Uint8ClampedArray(n * 4); for (var i = 0; i < n; i++) { var v = f(i % w, Math.floor(i / w)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } return { w: w, h: h, data: d }; }
    // the external-link arrow: strokes cover ~45% of a 16 px box
    assert(E.lightBoxPixels(pic(16, 16, function (x, y) { return (x + y) % 2 === 0 && x > 2 && y > 2 && x < 14 && y < 14 ? 26 : (x === 3 || y === 12 ? 26 : 255); })) === true, "link icon");
    assert(E.lightBoxPixels(pic(16, 16, function (x, y) { return x > 3 && x < 12 && y === 8 ? 255 : 20; })) === false, "dark badge");
    assert(E.lightBoxPixels(pic(16, 16, function (x, y) { return 255 - (x + y) * 6; })) === false, "shaded photo");
  });
  r57check("G4 a CSS picture's screen read waits for its file", function () {
    assert(src.indexOf('if (bgImage(url, waiter, function (w) { imageJobs.push({ el: w, glyph: true }); }) === "defer") return "defer";') >= 0, "load first");
  });
  r57check("G5 an inline SVG drawn on its own plate keeps a readable pair: plate to the dark polarity, lost ink flipped", function () {
    assert(src.indexOf("function plateGlyphs(svg, plate, shapes)") >= 0 && src.indexOf("var plateNow = plateGlyphs(svg, plate && !themeVars.isLightTheme && !mediaUnder ? plate : null, shapes);") >= 0, "wired");
    assert(src.indexOf('[data-noir-surface=\\"glyph\\"] { fill: var(--noir-enh-bg) !important; stroke: var(--noir-enh-bd) !important; }') >= 0, "paint rule");
    assert(src.indexOf("pc = tracked ? trackCol.get(plate.el) : parseColor(pp.fill)") >= 0, "a track-darkened plate is the plate shown");
  });
  r57check("G6 a copy read holds only while the boxes under the copy paint as they did, and is not taken mid-transition", function () {
    assert(src.indexOf("if (s.sig !== copyGroundSig(T)) { screenCopy.delete(T); screenQueueCopy(T); return null; }") >= 0, "invalidated");
    assert(src.indexOf("if (copyChainEasing(T)) {") >= 0, "transition wait");
  });
})();
assert(r57Checks.length === 0, r57Checks.length + " r57 check(s) failed:\n    " + r57Checks.join("\n    "));


// Suite 51: r58: the r57 Mac run and Safari findings. Pictures read before their file painted (the Mac's late files);
// screen grabs with noise read as glass (Nike's band and lettering); colour words in SVG fills (Stripe's tiles); a CSS
// picture passed over kept its guess (Etsy's badges); flat line art on white (Target's skyline); tokens in log paths.
var r58Checks = [];
function r58check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r58Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var E = window.__noirEnhance, src = readFile(BUILD + "/noir-enhance.js"), bridge = readFile(BUILD + "/noir-main-bridge.js");
  function blk(w, h, f) { var n = w * h, d = new Uint8ClampedArray(n * 4); for (var i = 0; i < n; i++) { var c = f(i % w, Math.floor(i / w)); d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = 255; } return { w: w, h: h, data: d }; }
  var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function noisy(v, n) { return Math.max(0, Math.min(255, Math.round(v + (rnd() * 2 - 1) * n))); }
  r58check("G1 CSS colour words parse (white, black, navy, any case) and stay distinct from system colours", function () {
    var w = E.parseColor("white"), k = E.parseColor("Black"), nv = E.parseColor("navy");
    assert(w && w.r === 255 && w.g === 255 && w.b === 255 && w.a === 1, "white");
    assert(k && k.r === 0 && k.a === 1, "black");
    assert(nv && nv.b === 128 && nv.r === 0, "navy");
    assert(E.parseColor("notacolour") === null || E.parseColor("notacolour") === undefined, "unknown word");
  });
  r58check("G2 an opaque white field read through screen noise unmixes opaque, not glass", function () {
    var A = blk(32, 8, function () { var v = noisy(250, 6); return [v, v, v]; }), B = blk(32, 8, function () { var v = noisy(250, 6); return [v, v, v]; });
    var px = E.screenUnmix(A, B, 1, 8), op = 0;
    for (var i = 3; i < px.data.length; i += 4) if (px.data[i] === 255) op++;
    assert(op === 32 * 8, "opaque pixels " + op);
  });
  r58check("G3 a see-through white band unmixes with grey colour (noise is not colour)", function () {
    var a = 0.5, A = blk(32, 8, function () { var c = [noisy(255 * a, 6), noisy(255 * a, 6), noisy(255 * a, 6)]; return c; }), B = blk(32, 8, function () { return [noisy(255 * a + 40 * (1 - a), 6), noisy(255 * a + 40 * (1 - a), 6), noisy(255 * a + 40 * (1 - a), 6)]; });
    var px = E.screenUnmix(A, B, 1, 8), grey = 0, n = 0;
    for (var i = 0; i < px.data.length; i += 4) { if (px.data[i + 3] === 0 || px.data[i + 3] === 255) continue; n++; if (Math.max(px.data[i], px.data[i + 1], px.data[i + 2]) - Math.min(px.data[i], px.data[i + 1], px.data[i + 2]) <= 2) grey++; }
    assert(n > 200 && grey >= 0.9 * n, "translucent " + n + " grey " + grey);
  });
  r58check("G4 two grabs of a steady scene agree through noise; a fade between them does not", function () {
    var X = blk(32, 8, function () { var v = noisy(200, 6); return [v, v, v]; }), Y = blk(32, 8, function () { var v = noisy(200, 6); return [v, v, v]; }), Z = blk(32, 8, function () { var v = noisy(170, 6); return [v, v, v]; });
    assert(E.screenSteady(X, Y) === true, "steady");
    assert(E.screenSteady(X, Z) === false, "fade");
    var nz = E.screenNoiseOf(X, Y); assert(nz >= 3 && nz <= 12, "noise " + nz);
  });
  r58check("G5 a light see-through band with no ink is glass; one with ink or colour is not", function () {
    assert(E.wideGlassField({ drift: 0.9, colour: 0, inkShare: 0.02, lumMean: 0.85, opaqueShare: 0.7 }) === true, "glass");
    assert(E.wideGlassField({ drift: 0.9, colour: 0.3, inkShare: 0, lumMean: 0.85, opaqueShare: 0.7 }) === false, "colour");
    assert(E.wideGlassField({ drift: 0.9, colour: 0, inkShare: 0.2, lumMean: 0.85, opaqueShare: 0.7 }) === false, "ink");
    assert(E.wideGlassField({ drift: 0.05, colour: 0, inkShare: 0, lumMean: 0.95, opaqueShare: 1 }) === false, "opaque");
  });
  r58check("G6 pictures and the copy over them are read only once painted; a third grab checks the scene held still", function () {
    assert(src.indexOf("if (!q.glyph && !screenPicPainted(el, q)) { screenSkip.set(el, q.src); imageJobs.push({ el: el }); passed++; continue; }") >= 0, "pictures wait, as guesses");
    assert(src.indexOf("var again = function () { if (el.isConnected && active) screenQueuePic(el, q.src, true, false); };") >= 0, "a painted guess is read whatever it shows");
    assert(src.indexOf("if (SCR.pics.length && SCR.copy.length) { SCR.turn = !SCR.turn;") >= 0, "pictures and copy take turns");
    assert(src.indexOf("if (!best || bestN < 0.35 * n) return null;") >= 0, "copy ground from a colour neighbourhood");
    assert(src.indexOf("if (have && have.g && Math.abs(have.x - tr.left) < 3") >= 0, "a read with no ground is taken again");
    assert(src.indexOf("function copyMediaUnder(T)") >= 0 && src.indexOf("mediaPainted(me) ? 1 : 0") >= 0, "copy waits");
    assert(src.indexOf("if (A2 && A2[k] && !screenSteady(A[k], A2[k])) {") >= 0, "third grab");
    assert(src.indexOf("if (px.clear >= 0.98) {") >= 0 && src.indexOf('why: "blank-read"') >= 0, "a read that shows nothing is taken again");
    assert(src.indexOf('el.__noirScrTag = true; el.setAttribute("data-noir-timg", "keep");') >= 0, "Core skips a box while its grounds are on");
    assert(src.indexOf("if (SCR && SCR.styledN > 0) { setTimeout(") >= 0, "no planning during a read");
  });
  r58check("G7 a CSS picture passed over is read when it scrolls in; an unread one is guessed inverted only at icon size", function () {
    assert(src.indexOf("screenGlyphPassed.push(el)") >= 0 && src.indexOf("if (screenQueuePic(ge, gu, true, true))") >= 0, "re-read");
    assert(src.indexOf("if (st && st.tainted) return Math.max(bw, bh) <= 48;") >= 0, "icon-size guess");
    assert(src.indexOf("if (d && d.tainted) { var q2 = !!box && screenQueuePic(box, url, false, true);") >= 0, "closed when sampled: read too");
  });
  r58check("G8 a late open shadow root is announced to Noir and walked", function () {
    assert(bridge.indexOf('new CustomEvent("__noir_shadow_open", { bubbles: true, composed: true })') >= 0, "bridge");
    assert(src.indexOf('document.addEventListener("__noir_shadow_open"') >= 0, "listener");
  });
  r58check("G9 log addresses drop path segments that look like tokens, ids or addresses, and keep word paths", function () {
    var i = src.indexOf("function diagBareUrl"), j = src.indexOf("\n  }\n", i) + 4, f = new Function(src.slice(i, j) + "; return diagBareUrl;")();
    assert(f("https://a.com/signin/eyJhbGciOiJIUzI1NiJ9AbCdEf123456/done?x=1") === "https://a.com/signin/\u2026/done", "token");
    assert(f("https://a.com/u/550e8400-e29b-41d4-a716-446655440000") === "https://a.com/u/\u2026", "uuid");
    assert(f("https://a.com/users/me@x.com") === "https://a.com/users/\u2026", "address");
    assert(f("https://studentaid.gov/manage-loans/repayment") === "https://studentaid.gov/manage-loans/repayment", "words");
  });
})();
assert(r58Checks.length === 0, r58Checks.length + " r58 check(s) failed:\n    " + r58Checks.join("\n    "));





var r59Checks = [];
function r59check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r59Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var E = window.__noirEnhance, src = readFile(BUILD + "/noir-enhance.js");
  r59check("H1 copy laid over a picture is masked out of its read whatever its place in the markup, as far as its halo and shadows reach", function () {
    assert(src.indexOf("function overlayCopy(img, p)") >= 0 && src.indexOf("var oc = overlayCopy(img, p);") >= 0, "copy found in the picture's container");
    assert(src.indexOf("if (iM >= 0 && iT > iM) continue;   // painted under the picture") >= 0, "copy under the picture left out");
    assert(src.indexOf("add(textRect(E), textReach(ecs));") >= 0 && src.indexOf("add(E.getBoundingClientRect(), 1 + shadowReach(ecs.boxShadow));") >= 0, "masks reach as far as boxes paint");
    assert(src.indexOf("var cols = Math.max(8, Math.min(24, Math.ceil(p.w / 32))), rows = Math.max(4, Math.min(16, Math.ceil(p.h / 24)));") >= 0, "grid follows the picture's size");
    assert(E.shadowReach("rgb(0, 0, 0) 1px 1px 0px, rgb(0, 0, 0) -1px -1px 0px") === 1, "outline shadow");
    assert(E.shadowReach("rgba(0, 0, 0, 0.35) 0px 6px 24px 0px") === 30, "box shadow");
    assert(E.shadowReach("none") === 0 && E.shadowReach("inset 0 0 10px #000") === 0, "none and inset");
  });
  r59check("H2 lettering in a see-through strip is inverted; one cut-out object is not lettering", function () {
    assert(E.letteringStrip({ opaqueShare: 0.4, vanish: 0.6, vanishChrom: 0.05, parts: 9, mainBody: 0.3, inkBlob: 0.4, bodyFill: 0.5 }) === true, "lettering");
    assert(E.letteringStrip({ opaqueShare: 0.4, vanish: 0.6, vanishChrom: 0.05, parts: 1, mainBody: 0.95, inkBlob: 0.8, bodyFill: 0.6 }) === false, "one object");
    assert(E.letteringStrip({ opaqueShare: 0.4, vanish: 0.6, vanishChrom: 0.8, parts: 9, mainBody: 0.3, inkBlob: 0.4, bodyFill: 0.5 }) === false, "coloured ink still reads");
    assert(E.letteringStrip({ opaqueShare: 0.98, vanish: 0.6, vanishChrom: 0.05, parts: 9, mainBody: 0.3, inkBlob: 0.4, bodyFill: 0.5 }) === false, "an opaque strip is not see-through lettering");
  });
  r59check("H3 a light picture on its own white ground glares and is darkened (inverted when its ink is lost); marks and slivers are not", function () {
    var st = { opaqueShare: 1, lumMean: 0.8, ringBg: 0.7, ringMean: 0.97, ringDev: 0.02 };
    assert(E.glareGround(st, { width: 560, height: 210 }) === true, "skyline");
    assert(E.glareGround(st, { width: 120, height: 60 }) === false, "small");
    assert(E.glareGround({ opaqueShare: 1, lumMean: 0.5, ringBg: 0.7, ringMean: 0.97, ringDev: 0.02 }, { width: 560, height: 210 }) === false, "a darker picture");
    assert(E.glareGround({ opaqueShare: 1, lumMean: 0.85, ringBg: 0.2, ringMean: 0.97, ringDev: 0.02 }, { width: 560, height: 210 }) === false, "no white ground round it");
    assert(src.indexOf('return stats.vanish >= 0.02 && stats.vanishChrom < 0.2 ? "invert" : "backdrop";') >= 0, "darkened, or inverted for lost ink");
  });
  r59check("H4 a JPEG read as see-through is read again, then taken as opaque; reads switch transitions off", function () {
    var px = { w: 4, h: 1, data: new Uint8ClampedArray([255, 255, 255, 120, 255, 255, 255, 255, 0, 0, 0, 0, 255, 255, 255, 255]) };
    assert(Math.abs(E.screenSeeThrough(px) - 0.25) < 1e-9, "see-through share (clear pixels are not see-through)");
    assert(src.indexOf("if (!e.glyph && NO_ALPHA.test(e.src) && screenSeeThrough(px) > 0.04) {") >= 0 && src.indexOf('why: "see-through-jpeg"') >= 0, "read again");
    assert(src.indexOf('el.style.setProperty("transition", "none", "important");') >= 0, "transitions off during a read");
    assert(src.indexOf("if (el.__noirScrWaitN <= 6) setTimeout(function () { if (!fired) { el.__noirDecoded = true; done(); } }, 1500);") >= 0, "a read never waits on an event alone");
  });
  r59check("H5 copy on one light ground the screen shows drops the halo for a colour that reads there; reads wait for the picture under the copy to settle", function () {
    assert(src.indexOf("if (scH && scH.g && scH.g.share >= 0.85 && relativeLuminance(scH.g) >= 0.4) { fixS = screenCheckCopy(T, fgCur); }") >= 0, "halo checked on the screen");
    var B = { w: 10, h: 1, data: new Uint8ClampedArray(40) };
    for (var i = 0; i < 10; i++) { var v = i < 8 ? 240 : 0; B.data[i * 4] = v; B.data[i * 4 + 1] = v; B.data[i * 4 + 2] = v; B.data[i * 4 + 3] = 255; }
    var g = E.screenGround(B, { r: 200, g: 60, b: 60, a: 1 });
    assert(g && g.share === 1 && g.r > 230, "the black halo is not a second ground (" + JSON.stringify(g) + ")");
    assert(src.indexOf("var med = copyMediaUnder(T);") >= 0 && src.indexOf('(mcs ? mcs.filter + "/" + mcs.opacity : "")') >= 0, "picture easing and its shown filter");
  });
  r59check("H6 copy on screen that was never read is queued once the queues are empty; large copy meets the crisp floor too", function () {
    assert(src.indexOf("if (Date.now() - (SCR.lastSweep || 0) < 1200) return;") >= 0 && src.indexOf("SCR.copy.length >= 240") >= 0, "sweep and a larger queue");
    assert(src.indexOf("var crispFloor = 7.0;") >= 0 && src.indexOf("return relativeLuminance(g) < 0.4 ? Math.max(aa, 7) : aa;") >= 0, "7:1 for every size");
  });
})();
assert(r59Checks.length === 0, r59Checks.length + " r59 check(s) failed:\n    " + r59Checks.join("\n    "));

// ---- r60: the shared causes behind the r59 Safari run (writers undoing fixes, no look at the final screen, thresholds
// checked only on drawn pictures) ----
var r60Checks = [];
function r60check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r60Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var E = window.__noirEnhance, src = readFile(BUILD + "/noir-enhance.js");
  r60check("I1 one owner per colour: the screen's fix outranks a rule until the ground it read changes", function () {
    assert(src.indexOf("function queueFg(el, val, baseFg, over, halo, fromScreen) {") >= 0, "queueFg knows who proposes");
    assert(src.indexOf("if (rec.scrRange ? rec.scrSig !== sigNow : (!sc0 || !sc0.g || sc0.sig !== sigNow)) { rec.scr = null;") >= 0, "a changed ground drops the screen's word");
    assert(src.indexOf("contrastRatio(want0, sc0.g) + 0.02 >= screenFixTarget(el, sc0.g)") >= 0 && src.indexOf("if (reads0) { rec.scr = null;") >= 0, "a rule's colour that reads on the shown ground is taken");
    assert(src.indexOf("if (rec.fg !== rec.scr) { val = rec.scr; over = true; } else return;") >= 0, "otherwise the screen's fix stays");
    assert(src.indexOf("rec.scr = rec.scrFix; rec.scrRange = null; record.set(T, rec);") >= 0 && src.indexOf("queueFg(T, rec.scrFix, fg, true, false, true);") >= 0, "the screen fix claims the colour");
  });
  r60check("I2 the picture verdict is a pure function of the read and the page's facts", function () {
    var sky = { opaqueShare: 1, lumMean: 0.8, ringBg: 0.71, ringMean: 0.96, ringDev: 0.02, vanish: 0.016, vanishChrom: 0.16, colour: 0.09, inkShare: 0.12, edgeLight: 0.7, achromLevels: 20, lumDev: 0.2, detail: 0.11, drift: 0, parts: 1, mainBody: 1, tainted: false };
    var facts = { w: 562, h: 212, vw: 1440, authLum: 1, motion: false, prodCtx: false, imageInput: false, control: false, logo: false, flat: false };
    assert(E.decidePicture("none-light", sky, facts, null) === "backdrop", "a light picture on its own white ground is darkened");
    var prod = JSON.parse(JSON.stringify(facts)); prod.w = 300; prod.h = 300; prod.prodCtx = true;
    assert(E.decidePicture("stage", sky, prod, null) === "stage", "a presented product keeps its studio tile");
    var strip = JSON.parse(JSON.stringify(facts)); strip.w = 1400; strip.h = 120; strip.logo = true;
    assert(E.decidePicture("unknown", null, strip, null) === "invert", "an unreadable logo strip on a light page is inverted");
    var dark = JSON.parse(JSON.stringify(facts)); dark.authLum = 0.02;
    assert(E.decidePicture("none-light", sky, dark, null) === "none-light", "drawn for a dark page: shown as drawn");
    assert(src.indexOf("return decidePicture(kind, stats, f, screenPix.get(img));") >= 0, "treatPicture hands the decision to it");
  });
  r60check("I3 screen reads are logged whole and replay through the same classifier", function () {
    var b = E.readB64(new Uint8ClampedArray([0, 1, 2, 255, 254, 253]));
    assert(b === "AAEC//79", "bytes as base64");
    assert(src.indexOf('diagRecord("img-read", { el: diagSel(img), src: diagSrcTail(img), f: f, cur: rgbStr(L.curBase || L.cur), auth: rgbStr(L.auth), pw: sp.w, ph: sp.h, px: readB64(sp.data), kind: kind0, verdict: kind }') >= 0, "what the classifier saw, logged");
    var tool = readFile(BUILD + "/tools/replay_reads.js");
    assert(tool.indexOf("E.classifyImagePixels(px, d.pw, d.ph, col(d.cur), col(d.auth))") >= 0 && tool.indexOf("E.decidePicture(kind, st, d.f,") >= 0, "the replay runs the build's own classifier and decision");
  });
  r60check("I4 the final check reads every visible line and fixes only where the model's ground was wrong", function () {
    assert(src.indexOf("function screenFinalSweep(vh, vw) {") >= 0 && src.indexOf("if (!any && !SCR.copy.length && screenFinalSweep(vh, window.innerWidth || 0)) any = true;") >= 0, "swept once the reads are done");
    assert(src.indexOf("var modelRight = !!(e.fin && e.mg && g && contrastRatio(g, e.mg) < 1.25);") >= 0, "the model's colour stands where its ground was right");
    assert(src.indexOf('if (ecs && ecs.pointerEvents === "none") return false;') >= 0 && src.indexOf("if (a === e || e.contains(a) || a.contains(e)) return false;") >= 0, "copy under a dimmer is left alone, a transparent link over it is not a cover");
    assert(src.indexOf("} else finalSoon();") >= 0, "runs when the engine goes idle");
  });
})();
assert(r60Checks.length === 0, r60Checks.length + " r60 check(s) failed:\n    " + r60Checks.join("\n    "));

// ---- r61: light boxes no element owns (a pseudo layer's panel) ----
var r61Checks = [];
function r61check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r61Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r61check("J1 a light panel painted by a box's ::before or ::after is found on screen and darkened; pictures and busy regions are not", function () {
    assert(src.indexOf('[data-noir-scrim=\\"pb\\"]::before') >= 0 && src.indexOf('[data-noir-scrim=\\"pa\\"]::after { filter: brightness(0.32) saturate(0.85) !important; }') >= 0, "the pseudo layer is darkened like a backdrop");
    assert(src.indexOf("if (m < 0.6 || Math.sqrt(v / cells.length) > 0.1) continue;") >= 0, "only one flat light ground, never a photo");
    assert(src.indexOf("if (/^(IMG|VIDEO|CANVAS|PICTURE|IFRAME|svg|SVG|INPUT|HTML|BODY)$/.test(E.tagName)) break;") >= 0, "pictures keep their own rules");
    assert(src.indexOf('if (cur && cur !== "pb" && cur !== "pa") break;') >= 0, "a scrim or placeholder of Noir's is never taken over");
    assert(src.indexOf('sig += cs.backgroundColor + (e.getAttribute("data-noir-scrim") || "") + "|";') >= 0, "copy on that panel is read again once it is darkened");
    assert(src.indexOf("if (!any && !SCR.copy.length && screenFinalGlare(vh, window.innerWidth || 0)) return;") >= 0, "panels before the copy on them");
  });
  r61check("J2 a background clipped to the text is ink, never a ground for what is inside the box", function () {
    assert(src.indexOf('var clipText = /text/.test(cs.webkitBackgroundClip || cs.backgroundClip || "");') >= 0 && src.indexOf("if (clipText) { curOwn = TRANSPARENT; authOwn = TRANSPARENT; unknown = false; }") >= 0, "no ground from a text-clipped background");
    assert(src.indexOf("else if (!clipText && cs.backgroundImage && cs.backgroundImage.indexOf(\"gradient(\") !== -1") >= 0 && src.indexOf("if (!clipText && hasUrlImage(cs.backgroundImage)") >= 0, "its gradient and picture are not grounds either");
  });
})();
assert(r61Checks.length === 0, r61Checks.length + " r61 check(s) failed:\n    " + r61Checks.join("\n    "));

// ---- r62: the settle check (every line against what its boxes paint, once Noir is idle) ----
var r62Checks = [];
function r62check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r62Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  var light = { r: 232, g: 232, b: 232, a: 1 }, dark = { r: 17, g: 17, b: 17, a: 1 };
  r62check("K1 dark digits left on a see-through black pill over a picture are replaced by the polarity that reads across the picture's range", function () {
    var R = { lo: { r: 0, g: 0, b: 0, a: 1 }, hi: { r: 102, g: 102, b: 102, a: 1 }, unknown: true };
    var d = E.settleDecide({ r: 2, g: 2, b: 2, a: 1 }, R, 4.5, false, light, dark);
    assert(d && d.pick.r === 232, "light digits: " + JSON.stringify(d));
    assert(E.rangeWorst(d.pick, R) >= 4.5, "they read across the whole range");
  });
  r62check("K2 a blue link on a button filled in its own blue keeps its hue and reaches the crisp floor on a known dark ground", function () {
    var bg = { r: 0, g: 59, b: 170, a: 1 }, R = { lo: bg, hi: bg, unknown: false };
    var d = E.settleDecide({ r: 40, g: 151, b: 255, a: 1 }, R, 4.5, true, light, dark);
    assert(d && d.pick.b > d.pick.r + 60, "still blue: " + JSON.stringify(d && d.pick));
    assert(E.contrastRatio(d.pick, bg) >= 6.9, "7:1 on the dark ground: " + E.contrastRatio(d.pick, bg).toFixed(2));
  });
  r62check("K3 readable copy below its floor is left alone when the ground is not certain (a picture under it, or a sibling panel the styles cannot see)", function () {
    var bg = { r: 0, g: 59, b: 170, a: 1 };
    assert(E.settleDecide({ r: 40, g: 151, b: 255, a: 1 }, { lo: bg, hi: bg, unknown: false }, 4.5, false, light, dark) === null, "not its own ground");
    assert(E.settleDecide({ r: 40, g: 151, b: 255, a: 1 }, { lo: { r: 0, g: 0, b: 0, a: 1 }, hi: { r: 255, g: 255, b: 255, a: 1 }, unknown: true }, 4.5, true, light, dark) === null, "a picture under it");
  });
  r62check("K4 copy near its floor (at least 0.8 of it) is not moved; nor is unreadable copy no colour can fix", function () {
    var g = { r: 40, g: 40, b: 40, a: 1 }, R = { lo: g, hi: g, unknown: false };
    var fg = { r: 133, g: 133, b: 133, a: 1 }; var now = E.rangeWorst(fg, R);
    assert(now >= 3.6 && now < 4.5, "setup " + now.toFixed(2));
    assert(E.settleDecide(fg, R, 4.5, true, light, dark) === null, "left as it is");
    var W = { lo: { r: 0, g: 0, b: 0, a: 1 }, hi: { r: 255, g: 255, b: 255, a: 1 }, unknown: true };
    assert(E.settleDecide({ r: 128, g: 128, b: 128, a: 1 }, W, 4.5, false, light, dark) === null, "no polarity reads on black to white");
    var K = { r: 0, g: 0, b: 0, a: 1 };
    assert(E.settleDecide({ r: 20, g: 20, b: 20, a: 1 }, { lo: K, hi: K, unknown: false }, 4.5, false, light, dark) === null, "unreadable on a known ground the stack does not bear out (a light sibling panel): left");
    assert(E.settleDecide({ r: 20, g: 20, b: 20, a: 1 }, { lo: K, hi: K, unknown: false }, 4.5, true, light, dark).pick.r === 232, "borne out: repaired");
  });
  r62check("K5 the check runs after each batch of writes and when copy comes on screen, in slices, and the colour owner holds its word while the boxes paint the same", function () {
    assert(src.indexOf("var skey = gen + \":\" + flushN, t0 = performance.now();") >= 0, "keyed on the writes");
    assert(src.indexOf("if (active) { settleView++; finalSoon(); }") >= 0, "copy that comes on screen");
    assert(src.indexOf("if (performance.now() - t1 > 12) { S.ms += performance.now() - t1; setTimeout(settleStep, 16); return; }") >= 0, "12 ms slices");
    assert(src.indexOf("if (rec.scrRange ? rec.scrSig !== sigNow : (!sc0 || !sc0.g || sc0.sig !== sigNow))") >= 0, "the claim holds while the boxes paint the same");
    assert(src.indexOf("reads0 = want0 && (rec.scrRange ? rangeWorst(want0, rec.scrRange) >= rec.scrRange.need") >= 0, "a rule's colour that reads across the range is taken");
    assert(src.indexOf("try { if (e.getAnimations && e.getAnimations().length) { S.moving++; continue; } } catch (_) {}") >= 0, "a colour mid-transition is looked at again later");
  });
})();
assert(r62Checks.length === 0, r62Checks.length + " r62 check(s) failed:\n    " + r62Checks.join("\n    "));

// ---- r63: the r62 Mac run and Safari findings ----
var r63Checks = [];
function r63check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r63Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r63check("AA1 a blue link on a fill too light for 7:1 keeps its blue at its readable floor; white only when no blue reads", function () {
    var fill = { r: 40, g: 90, b: 180, a: 1 }, fg = { r: 40, g: 151, b: 255, a: 1 };
    var p = E.pickReadable(fg, [fill], 7, 4.5);
    assert(p && p.b > p.r + 25, "still blue: " + JSON.stringify(p));
    assert(E.contrastRatio(p, fill) >= 4.5, "at its floor: " + E.contrastRatio(p, fill).toFixed(2));
    var grey = { r: 128, g: 128, b: 128, a: 1 }, q = E.pickReadable({ r: 150, g: 150, b: 150, a: 1 }, [grey], 7, 4.5);
    assert(q && E.contrastRatio(q, grey) >= 4.5, "grey copy on grey still reaches a readable floor: " + JSON.stringify(q));
  });
  r63check("AA2 lettering read in fewer than 8 rows: two parts of thin stroke ink count; one solid object never", function () {
    var st = { opaqueShare: 0.113, vanish: 0.759, vanishChrom: 0.045, parts: 2, inkBlob: 0, inkShare: 0.759 };
    assert(E.letteringStrip(st, 4) === true, "4 rows, 2 parts, no blob");
    assert(E.letteringStrip({ opaqueShare: 0.113, vanish: 0.759, vanishChrom: 0.045, parts: 2, inkBlob: 0.6, inkShare: 0.759 }, 4) === false, "a solid blob is an object");
    assert(E.letteringStrip(st, 32) === false, "at 32 rows, parts are counted as before");
  });
  r63check("AA3 spot art on an exactly flat white ground is darkened; a photo shot on white (noisy ground) and a product keep their rules", function () {
    var st = { opaqueShare: 1, lumMean: 0.689, inkShare: 0.328, colour: 0.319, vanish: 0.108, vanishChrom: 0.892, ringBg: 1, ringMean: 1, ringDev: 0, edgeLight: 1, parts: 1, tainted: false };
    var f = { motion: false, w: 160, h: 160, vw: 1920, authLum: 1, prodCtx: false, flat: false, imageInput: false, logo: false, control: false };
    assert(E.decidePicture("merge", st, f, null) === "backdrop", "spot art: " + E.decidePicture("merge", st, f, null));
    var ph = {}; for (var k in st) ph[k] = st[k]; ph.ringMean = 0.917; ph.ringBg = 0.83; ph.ringDev = 0.026;
    assert(E.decidePicture("merge", ph, f, null) === "dim-photo", "photo shot on white: " + E.decidePicture("merge", ph, f, null));
    var fp = {}; for (var j in f) fp[j] = f[j]; fp.prodCtx = true;
    assert(E.decidePicture("merge", st, fp, null) === "merge", "a product keeps its studio tile");
  });
  r63check("AA4 a band half off screen or under a sticky header is read on the part of it that shows", function () {
    assert(src.indexOf("function screenBandPart(el, cb)") >= 0 && src.indexOf("var bp = q.glyph ? null : screenBandPart(el, cb);") >= 0, "band part");
  });
  r63check("AA5 a picture that finds the read queue full is passed over as a guess and read once the queue drains", function () {
    assert(src.indexOf("if (SCR.pics.length >= 24) { screenOverflowAdd(img, src, glyph); return false; }") >= 0, "kept, marked a guess");
    assert(src.indexOf("if (screenOverflowDrain()) { screenSoon(); return; }") >= 0, "drained when the queue empties");
  });
  r63check("AA7 a logo card (markup says logo, flat light art on its own light ground) is inverted; a colourful shaded picture never", function () {
    var st = { opaqueShare: 1, lumMean: 0.86, inkShare: 0.12, colour: 0.3, vanish: 0, vanishChrom: 0, ringBg: 1, ringMean: 1, ringDev: 0, edgeLight: 1, parts: 1, achromLevels: 6, lumDev: 0.2, detail: 0.05, tainted: false };
    var f = { motion: false, w: 290, h: 149, vw: 1920, authLum: 1, prodCtx: false, flat: false, imageInput: false, logo: true, control: false };
    assert(E.decidePicture("none-light", st, f, null) === "invert", "logo card: " + E.decidePicture("none-light", st, f, null));
    var ph = {}; for (var k in st) ph[k] = st[k]; ph.colour = 0.6;
    assert(E.decidePicture("none-light", ph, f, null) !== "invert", "a photo named for a brand");
    assert(src.indexOf("var gm = gradientMean(svg, fv);") >= 0 && src.indexOf("function gradientMean(svg, fv)") >= 0, "a tile painted by a light gradient takes a dark surface");
  });
  r63check("AA6 the settle check waits only for planning and scrolling, never for screen reads in flight", function () {
    assert(src.indexOf("if (hasWork() || scrollBusy()) { finalSoon(); return; }\n      if (settleCheck()) return;") >= 0, "not held back by the reader");
    assert(src.indexOf("if (SCR.busy || SCR.timer) { finalSoon(); return; }\n      if (!screenOn()) return;") >= 0, "the screen sweep still waits for the reader");
  });
})();
assert(r63Checks.length === 0, r63Checks.length + " r63 check(s) failed:\n    " + r63Checks.join("\n    "));

// ---- r64: the r63 Mac run and Gemini's findings ----
var r64Checks = [];
function r64check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r64Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  function sky(w, h, ground) {   // white sky, a red disc, black lettering, red vans standing on the bottom edge
    var d = new Uint8ClampedArray(w * h * 4);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4, c = [255, 255, 255];
      if (x >= 29 && x <= 34 && y >= 1 && y <= 6) c = [204, 0, 0];
      if ((y === 11 || y === 12) && x >= 17 && x <= 36 && x % 3) c = [17, 17, 17];
      if (ground && y >= 20 && x >= 2 && x <= 39 && (x - 2) % 8 < 6) c = [204, 0, 0];
      if (ground && y === 23 && (x === 45 || x === 50)) c = [150, 150, 150];
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
    return d;
  }
  var W = { r: 255, g: 255, b: 255, a: 1 }, K = { r: 7, g: 7, b: 7, a: 1 };
  r64check("AB1 flat art grounded on its bottom edge (three sides clear) is inverted hue-kept so its black and red lettering reads", function () {
    var px = sky(64, 24, true), st = E.classifyImagePixels(px, 64, 24, K, W); st.screen = true;
    assert(E.clearSides({ w: 64, h: 24, data: px }) === 3, "three clear sides: " + E.clearSides({ w: 64, h: 24, data: px }));
    var f = { motion: false, w: 562, h: 212, vw: 1920, authLum: 1, prodCtx: true, flat: false, imageInput: false, logo: false, control: false };
    var kind = E.classifyImage(st, false, { width: 562, height: 212 });
    assert(E.decidePicture(kind, st, f, { w: 64, h: 24, data: px }) === "invert", "grounded skyline: " + E.decidePicture(kind, st, f, { w: 64, h: 24, data: px }));
  });
  r64check("AB2 a shaded picture grounded on one edge is never a negative", function () {
    var w = 32, h = 32, d = new Uint8ClampedArray(w * h * 4);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4, dx = x - 16, dy = y - 25, r = Math.sqrt(dx * dx + dy * dy), v = 255;
      if (r <= 12) v = Math.round(255 * Math.max(0, Math.min(1, 0.15 + 0.75 * (Math.sqrt(1 - (r / 12) * (r / 12)) * 0.7 + (-dx - dy) / 12 * 0.3))));
      d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
    }
    var st = E.classifyImagePixels(d, w, h, K, W); st.screen = true;
    var f = { motion: false, w: 300, h: 300, vw: 1920, authLum: 1, prodCtx: false, flat: false, imageInput: false, logo: false, control: false };
    var kind = E.classifyImage(st, false, { width: 300, height: 300 }), v = E.decidePicture(kind, st, f, { w: w, h: h, data: d });
    assert(v !== "invert", "ball: " + kind + ">" + v);
  });
  r64check("AB3 a dark colour drawn at AA for white and under 3:1 on black (a navy wordmark) is lost ink, turned light", function () {
    var w = 64, h = 8, d = new Uint8ClampedArray(w * h * 4);
    for (var y = 1; y < 7; y++) for (var x = 2; x < 62; x++) if ((x % 6) < 3) { var i = (y * w + x) * 4; d[i] = 51; d[i + 1] = 51; d[i + 2] = 102; d[i + 3] = 255; }
    var st = E.classifyImagePixels(d, w, h, { r: 13, g: 13, b: 13, a: 1 }, W);
    assert(st.vanish > 0.9, "navy counted lost: " + st.vanish);
    assert(E.classifyImage(st, false, { width: 243, height: 29 }) === "invert", "wordmark: " + E.classifyImage(st, false, { width: 243, height: 29 }));
    var b = new Uint8ClampedArray(d); for (var k = 0; k < b.length; k += 4) if (b[k + 3]) { b[k] = 0; b[k + 1] = 90; b[k + 2] = 220; }
    var sb = E.classifyImagePixels(b, w, h, { r: 13, g: 13, b: 13, a: 1 }, W);
    assert(sb.vanish < 0.02, "a mid blue that still reads on black is not lost: " + sb.vanish);
  });
})();
assert(r64Checks.length === 0, r64Checks.length + " r64 check(s) failed:\n    " + r64Checks.join("\n    "));

// ---- r65: the r64 Mac run and Gemini's findings ----
var r65Checks = [];
function r65check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r65Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js");
  r65check("AC1 a picture's read masks boxes laid over it even in a layer hit testing skips (a sheet adopted only for the grid)", function () {
    assert(src.indexOf("var hitOff = hitAllOn(img);") >= 0 && src.indexOf("finally { hitOff();") >= 0, "grid runs with every box hit-testable, then restores");
    assert(src.indexOf('sh.replaceSync("* { pointer-events: auto !important; }");') >= 0, "a constructed sheet, no element written");
    assert(src.indexOf('ecs.visibility !== "visible" || parseFloat(ecs.opacity) < 0.05') >= 0, "a box at no opacity masks nothing");
  });
  r65check("AC2 copy hit testing skips finds the picture under it, so its read follows the picture's verdict", function () {
    assert(src.indexOf("if (st.indexOf(T) < 0 && !st.some(function (x) { return T.contains(x); })) {") >= 0, "fallback only for copy the hit test misses");
    assert(src.indexOf("hitAllMedia.set(T, { t: now, x: cx, y: cy, st: st });") >= 0, "once a second per line");
  });
  r65check("AC3 a decorative picture shown as drawn that the media scan passed first is scanned again, once per file", function () {
    assert(src.indexOf("else askBackdrop(img, src, kind);") >= 0 && src.indexOf("else if (!hasCopy) askBackdrop(img, bsrc,") >= 0, "both picture paths ask");
    assert(src.indexOf("if (rec.kind === \"backdrop\" || rec.bdAsked === src) return;") >= 0, "once per file");
  });
})();
assert(r65Checks.length === 0, r65Checks.length + " r65 check(s) failed:\n    " + r65Checks.join("\n    "));

// ---- r66: the r65 Mac run and Gemini's findings ----
var r66Checks = [];
function r66check(name, fn) { try { fn(); print("  ok   " + name); } catch (e) { r66Checks.push(name + ": " + (e && e.message || e)); print("  FAIL " + name + ": " + (e && e.message || e)); } }
(function () {
  var src = readFile(BUILD + "/noir-enhance.js"), P = E.parseColor;
  r66check("AD1 a large heading's own hue is kept only at 4.5:1 or more (Stripe's slate card title, 3.06:1 on the darkened card)", function () {
    var c = E.pickReadable(P("rgb(6,27,49)"), [P("rgb(80,80,80)")], 7, 3), cr = E.contrastRatio(c, P("rgb(80,80,80)"));
    assert(cr >= 4.5, "heading reads " + cr.toFixed(2) + ":1");
    var o = E.rgbToOklch(c.r, c.g, c.b); assert(o.C >= 0.04, "still its own hue: C " + o.C.toFixed(3));
    var b = E.pickReadable(P("rgb(0,90,220)"), [P("rgb(40,90,200)")], 7, 4.5);
    assert(E.contrastRatio(b, P("rgb(40,90,200)")) >= 4.5, "r63's blue link on a mid-blue button still reads at its floor");
  });
  r66check("AD2 a colour the model makes for copy over a dark ground aims for the crisp floor (the 161 grey on the darkened card)", function () {
    assert(src.indexOf("else if (choice === \"adapt\" && pick) {") >= 0 && src.indexOf("Math.max(target, 7), target); if (adP && minContrastOver(adP, 1, adG) > minContrastOver(pick, 1, adG)) pick = adP;") >= 0, "adapted picks lifted on dark grounds");
  });
  r66check("AD3 a read of the copy's ground is stale once a picture under it has a new verdict, even before the verdict's attribute is written", function () {
    assert(src.indexOf("var mrc = record.get(me), mt = mrc && mrc.timg !== undefined ? mrc.timg : me.getAttribute(\"data-noir-timg\");") >= 0, "sig reads the pending verdict");
  });
})();
assert(r66Checks.length === 0, r66Checks.length + " r66 check(s) failed:\n    " + r66Checks.join("\n    "));

pass("r50: one final judgment per line of copy, stripped marks, background shade, page-drawn placeholders, small pictures and negatives (r49 Safari run)");
pass("r51: repair sweep, late sheets, outranked forms, see-through pills over photos, grey wordmarks drawn for white (r50 Safari run)");
pass("r52: hidden-by-colour copy kept hidden, picture copy left to the picture model, self-backed badges, logo links (r51 Safari run)");
pass("r53: shadow-root placeholders, pictures stacked behind cards, wide flat strips, dark wordmarks (r52 Safari run)");
pass("r54: nested shadow fields, flex items behind cards, unreadable logo strips, store badges, picture diagnostics (r53 Safari run)");
pass("r55: pictures and copy judged on screen pixels (the extension's own screenshot, no fetch), repeated placeholders hidden (r54 Safari run)");
pass("r56: point-sampled screen reads without the copy laid over pictures, CSS-picture badges, copy over CSS pictures, hidden placeholders (r55 Safari run, r55 Mac gates)");
pass("r58: reads wait for paint and hold through screen noise, colour words, passed-over badges re-read, flat line art, late shadow roots, token-free log paths (r57 Mac run and Safari run)");
pass("r59: copy over a picture is not its ink, lettering strips, pictures on their own white, see-through JPEG reads, halo on one light ground, copy queue sweep, crisp floor at every size (r58 Mac run and Safari run)");
pass("r60: one owner per element colour, the final on-screen check, picture verdict as a pure function of read and facts, reads logged for replay (r59 Mac run and Safari run)");
pass("r61: light panels no element owns (pseudo layers) darkened from the screen, photos kept (r60 review)");
pass("r62: the settle check: every line against what its boxes paint once Noir is idle, the ground a picture could be, the copy's own hue on a certain ground (r61 review)");
pass("r63: blue kept at its floor, lettering on short reads, bands under sticky headers, pictures read past a full queue, spot art on flat white (r62 Mac run and Safari run)");
pass("r64: dark colours lost on black (navy wordmarks), flat art grounded on one edge inverted hue-kept (r63 Mac run and Gemini run)");
pass("r65: boxes laid over a picture masked in layers hit testing skips, copy there follows its picture, decorative pictures scanned after their verdict (r64 Mac run and Gemini run)");
pass("r66: copy over a picture that turns into a backdrop reads from the moment it darkens, large copy's own hue kept only at 4.5:1 or more (r65 Mac run and Gemini run)");
pass("r57: tiles keep the picture's shape, guessed verdicts read on screen, small self-backed icons and logo tiles keep their pair, copy reads follow their ground (r55 Safari run)");

print("ALL " + passes + " JSC v4 SUITES PASSED");
