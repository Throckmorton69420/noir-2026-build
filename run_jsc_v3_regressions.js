// Tier-1b JSC regressions: noir-main-bridge.js (MAIN world) + Core Noir QR/protected-SVG guard (Patches 2/3).
// Run: jsc run_jsc_v3_regressions.js -- <buildDir>      (invoked by verify_all.py)
var BUILD = arguments[0];
function assert(cond, msg) { if (!cond) throw new Error("ASSERT FAILED: " + msg); }
function flushMicrotasks() { if (typeof drainMicrotasks === "function") drainMicrotasks(); }

// ---------------------------------------------------------------- minimal MAIN-world DOM mocks
globalThis.window = globalThis;
window.__noirTestSyncPostPaint = true;   // post-paint passes run inside the mocked rAF drain
window.top = window;
var nowMs = 1000;
globalThis.performance = { now: function () { return nowMs; } };
var rafQ = [];
globalThis.requestAnimationFrame = function (fn) { rafQ.push(fn); return rafQ.length; };
function drainRaf() { var g = 0; while (rafQ.length && g++ < 200) rafQ.shift()(); }
globalThis.CustomEvent = function (type, init) { this.type = type; this.detail = init && init.detail; };

function mkEl(tag) {
  return {
    tagName: String(tag).toUpperCase(), nodeType: 1, isConnected: true, attrs: {}, textContent: "", className: "", parentNode: null,
    getAttribute: function (k) { return k in this.attrs ? this.attrs[k] : null; },
    setAttribute: function (k, v) { this.attrs[k] = String(v); },
    removeAttribute: function (k) { delete this.attrs[k]; },
    hasAttribute: function (k) { return k in this.attrs; }
  };
}
function mkBox() { var b = mkEl("div"); b._bg = "rgb(255, 255, 255)"; b._fg = "rgb(17, 17, 17)"; return b; }
window.getComputedStyle = function (el) { return { display: "block", backgroundColor: el._bg || "rgba(0, 0, 0, 0)", color: el._fg || "rgb(0, 0, 0)" }; };

globalThis.Document = function () {};
globalThis.ShadowRoot = function () { this.children = []; this.host = { isConnected: true }; };
[Document.prototype, ShadowRoot.prototype].forEach(function (proto) {
  Object.defineProperty(proto, "adoptedStyleSheets", { configurable: true, enumerable: true,
    get: function () { return this._ass || []; }, set: function (v) { this._ass = v; } });
});
ShadowRoot.prototype.appendChild = function (n) { n.parentNode = this; this.children.push(n); return n; };
ShadowRoot.prototype.querySelector = function (sel) {
  if (sel === "style[data-noir-enhance]") {
    for (var i = 0; i < this.children.length; i++) if (this.children[i].tagName === "STYLE" && this.children[i].hasAttribute("data-noir-enhance")) return this.children[i];
  }
  return null;
};
ShadowRoot.prototype.querySelectorAll = function () { return []; };
Object.defineProperty(ShadowRoot.prototype, "innerHTML", { set: function () { this.children = [mkBox()]; } });

var observers = [];
globalThis.MutationObserver = function (cb) { this.cb = cb; observers.push(this); };
MutationObserver.prototype.observe = function (t) { this.target = t; };
MutationObserver.prototype.disconnect = function () {};

globalThis.Element = function () {};
Element.prototype.attachShadow = function () { return new ShadowRoot(); };
globalThis.CSSStyleSheet = function () {};
CSSStyleSheet.prototype.insertRule = function () { return 0; };
CSSStyleSheet.prototype.deleteRule = function () {};
CSSStyleSheet.prototype.replace = function () { return Promise.resolve(this); };
CSSStyleSheet.prototype.replaceSync = function () {};

var docListeners = {};
var events = [];
globalThis.document = Object.create(Document.prototype);
document.currentScript = { getAttribute: function (k) { return k === "data-noir-nonce" ? "nonce-test" : null; }, removeAttribute: function () {} };
document.querySelector = function () { return null; };
document.createElement = mkEl;
document.addEventListener = function (t, fn) { (docListeners[t] = docListeners[t] || []).push(fn); };
document.dispatchEvent = function (ev) { events.push(ev); (docListeners[ev.type] || []).forEach(function (fn) { fn(ev); }); };

// Minimal WebGL mock: the drawing buffer is one solid colour (`fill`, premultiplied RGBA bytes).
var glReads = 0, glErrors = 0;
function GLCtx(canvas) { this.canvas = canvas; this.drawingBufferWidth = 400; this.drawingBufferHeight = 300; this.fbo = null; this.packBuf = null; this.fill = [0, 0, 0, 0]; }
GLCtx.prototype.FRAMEBUFFER_BINDING = 0x8CA6; GLCtx.prototype.FRAMEBUFFER = 0x8D40; var glBinds = [];
GLCtx.prototype.bindFramebuffer = function (t, fb) { glBinds.push([t, fb]); this.fbo = fb; };
GLCtx.prototype.RGBA = 0x1908; GLCtx.prototype.UNSIGNED_BYTE = 0x1401;
GLCtx.prototype.getParameter = function (p) { return p === 0x8CA6 ? this.fbo : (p === 0x88ED ? this.packBuf : null); };
GLCtx.prototype.isContextLost = function () { return false; };
GLCtx.prototype.clearColor = function () {};
GLCtx.prototype.drawArrays = function () {};
GLCtx.prototype.drawElements = function () {};
GLCtx.prototype.readPixels = function (x, y, w, h, f, t, out) { if (this.packBuf) { glErrors++; return; } glReads++; var src = this.fbo ? (this.fboFill || [0, 0, 0, 0]) : this.fill; for (var i = 0; i < 4; i++) out[i] = src[i]; };
globalThis.WebGLRenderingContext = GLCtx;
globalThis.WebGL2RenderingContext = function (canvas) { GLCtx.call(this, canvas); };
WebGL2RenderingContext.prototype = Object.create(GLCtx.prototype);
WebGL2RenderingContext.prototype.PIXEL_PACK_BUFFER_BINDING = 0x88ED;

load(BUILD + "/noir-main-bridge.js");
assert(window.__noirMainBridgeLoaded === true, "bridge did not load");

// ---------------------------------------------------------------- B1. closed root survives innerHTML
document.dispatchEvent(new CustomEvent("__noir_shadow_css_sync", { detail: { css: ":host { --noir-base-bg: #000; }", nonce: "wrong" } }));
var host0 = new Element();
var sr0 = host0.attachShadow({ mode: "closed" });
flushMicrotasks();
assert(!sr0.querySelector("style[data-noir-enhance]"), "bridge must ignore css sync with a wrong nonce");

document.dispatchEvent(new CustomEvent("__noir_shadow_css_sync", { detail: { css: ":host { --noir-base-bg: #000; }", nonce: "nonce-test" } }));
var host = new Element();
var sr = host.attachShadow({ mode: "closed" });
sr.innerHTML = "<style>.box{background:#fff}</style><div class=box></div>";   // standard web-component pattern
flushMicrotasks();
assert(sr.querySelector("style[data-noir-enhance]"), "closed-root sheet wiped by root.innerHTML = template (must be microtask-deferred)");
sr.innerHTML = "<div class=box>re-render</div>";                                // framework re-render replaces all children
var obs = observers.filter(function (o) { return o.target === sr; })[0];
assert(obs, "closed root must be observed");
obs.cb([{ type: "childList", addedNodes: sr.children.slice() }]);
assert(sr.querySelector("style[data-noir-enhance]"), "closed-root sheet must be re-ensured after a re-render wipe");
drainRaf();
assert(sr.children[0].getAttribute("data-noir-surface") === "card", "light box inside closed root must be tagged card");
print("PASS B1: closed Shadow DOM sheet survives innerHTML templates & re-renders (nonce-gated)");

// ---------------------------------------------------------------- B2. throttled incremental __noir_cssom_mutated
function cssomEvents() { return events.filter(function (e) { return e.type === "__noir_cssom_mutated"; }); }
drainRaf(); nowMs += 1000; events.length = 0;
var page = new CSSStyleSheet();
CSSStyleSheet.prototype.insertRule.call(page, ".a{}", 0);
CSSStyleSheet.prototype.insertRule.call(page, ".b{}", 1);                       // same frame: coalesced
drainRaf();
assert(cssomEvents().length === 1 && cssomEvents()[0].detail.incremental === true, "insertRule must emit ONE incremental event per frame, got " + cssomEvents().length);
nowMs += 50; events.length = 0;
CSSStyleSheet.prototype.insertRule.call(page, ".c{}", 2); drainRaf();
assert(cssomEvents().length === 0, "incremental CSSOM events must be throttled to >= 180 ms");
nowMs += 200; events.length = 0;
CSSStyleSheet.prototype.insertRule.call(page, ".d{}", 3); drainRaf();
assert(cssomEvents().length === 1, "CSSOM event must resume after the throttle window");
nowMs += 1000; events.length = 0;
var noirSheet = new CSSStyleSheet();
noirSheet.ownerNode = { nodeType: 1, classList: { contains: function (c) { return c === "noir"; } }, hasAttribute: function () { return false; } };
CSSStyleSheet.prototype.insertRule.call(noirSheet, ".n{}", 0); drainRaf();
assert(cssomEvents().length === 0, "Noir-owned sheet mutations must never emit __noir_cssom_mutated");
print("PASS B2: throttled incremental __noir_cssom_mutated (coalesced, 180 ms window, Noir sheets excluded)");

// ---------------------------------------------------------------- B3. adoptedStyleSheets identity diff
nowMs += 1000; events.length = 0;
var s1 = new CSSStyleSheet();
document.adoptedStyleSheets = [s1]; drainRaf();
assert(cssomEvents().length === 1, "new page adoptedStyleSheet must emit");
nowMs += 1000; events.length = 0;
document.adoptedStyleSheets = [s1]; drainRaf();
assert(cssomEvents().length === 0, "re-assigning identical adoptedStyleSheets must NOT emit");
var n1 = new CSSStyleSheet(); n1.__noir__ = true;
nowMs += 1000;
document.adoptedStyleSheets = [s1, n1]; drainRaf();
assert(cssomEvents().length === 0, "adding only a Noir-owned adopted sheet must NOT emit");
print("PASS B3: adoptedStyleSheets non-Noir identity diff verified");


// ---------------------------------------------------------------- B4. WebGL light-canvas detection from DRAWN pixels
// stripe.com "Create a card" bento: WebGL clears transparent, then draws light art; clearColor alone never
// classified it, so the art stayed light under Core-lightened text (#eaeaea on near-white).
(function () {
  function frame(gl) { gl.clearColor(0, 0, 0, 0); gl.drawArrays(4, 0, 6); flushMicrotasks(); }
  var cvA = mkEl("canvas"), glA = new GLCtx(cvA);
  glA.fill = [242, 244, 247, 255];                                   // near-white art, opaque
  frame(glA);                                                        // first draw: t0, no sample yet
  assert(glReads === 0, "must not sample before the first scheduled delay");
  nowMs += 300; frame(glA);
  assert(glReads > 0 && glReads <= 40, "sampled grid must be at most 40 single-pixel reads, got " + glReads);
  assert(cvA.getAttribute("data-noir-canvas-adapt") === "1", "light art drawn after a transparent clear must be adapted");
  var readsAfter = glReads;
  for (var f = 0; f < 50; f++) { nowMs += 16; frame(glA); }
  assert(glReads - readsAfter <= 40, "sampling must be rate-limited (sparse schedule), got " + (glReads - readsAfter) + " reads in 50 frames");
  assert(/^[0-9a-f-]{40}$/.test(cvA.getAttribute("data-noir-canvas-lum") || "") && cvA.getAttribute("data-noir-canvas-lum").charAt(0) === "e",
         "bridge must publish the 8x5 composited-luminance grid for noir-enhance (got " + cvA.getAttribute("data-noir-canvas-lum") + ")");
  assert(events.some(function (e) { return e.type === "__noir_canvas_lum"; }), "publishing a new grid must signal noir-enhance");
  // Scroll-revealed scene change long after load: the canvas turns dark → un-adapt after TWO agreeing samples.
  glA.fill = [10, 10, 14, 255];
  nowMs += 5000; var rA = glReads; frame(glA);                       // exactly one (periodic) sample
  assert(glReads > rA, "periodic re-sample must run on an on-screen canvas");
  assert(cvA.getAttribute("data-noir-canvas-adapt") === "1", "one dark sample must not flip a light verdict (hysteresis)");
  nowMs += 5000; frame(glA);
  assert(cvA.getAttribute("data-noir-canvas-adapt") === null, "periodic re-sampling must follow a scene that turned dark");
  // 65%-alpha white over the page (Noir-darkened beneath) still reads as a light field.
  var cvE = mkEl("canvas"), glE = new GLCtx(cvE); glE.fill = [166, 166, 166, 166];
  frame(glE); nowMs += 300; frame(glE);
  assert(cvE.getAttribute("data-noir-canvas-adapt") === "1", "translucent (>=50% alpha) white art must be adapted");

  var cvB = mkEl("canvas"), glB = new GLCtx(cvB);                    // light clear colour, but the drawn scene is dark
  glB.fill = [20, 22, 30, 255];
  glB.clearColor(1, 1, 1, 1);
  assert(cvB.getAttribute("data-noir-canvas-adapt") === "1", "light clearColor alone still classifies (fallback)");
  glB.drawArrays(4, 0, 6); flushMicrotasks(); nowMs += 300; glB.drawArrays(4, 0, 6); flushMicrotasks();
  assert(cvB.getAttribute("data-noir-canvas-adapt") === null, "sampled dark pixels must outrank a light clear colour");

  // stripe.com hero wave: every frame ends with an offscreen FBO bound (dark scratch content); the canvas itself is
  // white. Sampling must read the DEFAULT framebuffer and restore the page's binding exactly.
  var cvC = mkEl("canvas"), glC = new GLCtx(cvC), pageFbo = { id: "scratch" }; glC.fill = [255, 255, 255, 255]; glC.fboFill = [5, 5, 5, 255]; glC.fbo = pageFbo;
  glBinds.length = 0; glC.drawArrays(4, 0, 6); flushMicrotasks(); nowMs += 300; glC.drawArrays(4, 0, 6); flushMicrotasks();
  assert(cvC.getAttribute("data-noir-canvas-adapt") === "1", "white canvas must be classified even while the page leaves an offscreen FBO bound");
  assert(glC.fbo === pageFbo && glBinds.length === 2 && glBinds[0][1] === null && glBinds[1][1] === pageFbo, "the page's framebuffer binding must be restored exactly (" + JSON.stringify(glBinds) + ")");

  var cvD = mkEl("canvas"), glD = new WebGL2RenderingContext(cvD); glD.fill = [255, 255, 255, 255]; glD.packBuf = {};
  glD.drawArrays(4, 0, 6); flushMicrotasks(); nowMs += 300; glD.drawArrays(4, 0, 6); flushMicrotasks();
  assert(glErrors === 0, "readPixels with a PIXEL_PACK_BUFFER bound would leave a GL error for the page");
})();
print("PASS B4: WebGL light canvases detected from drawn pixels (rate-limited, reads the canvas under a bound FBO, pack-buffer safe, pixels outrank clear colour)");

// ---------------------------------------------------------------- C. Core Noir QR / protected-SVG guard
var shared = read(BUILD + "/shared.js");
var helper = shared.slice(0, shared.indexOf("\n"));
assert(helper.indexOf("/*__NOIR_OLED_CORE_V3__*/") === 0 && helper.indexOf("__noirIsQrSvg") !== -1, "Core helper line missing __noirIsQrSvg");
globalThis.SVGElement = function () {};
(0, eval)(helper);
assert(typeof window.__noirIsQrSvg === "function" && typeof window.__noirIsProtectedSvg === "function", "Core QR helpers not installed");

function shape(tag, fill, d) { return { tagName: tag, style: {}, getAttribute: function (k) { return k === "fill" ? fill : (k === "d" ? (d || null) : null); } }; }
function svg(w, h, shapes, attrs) {
  return { tagName: "svg", id: "", attrs: attrs || {}, viewBox: { baseVal: { width: w, height: h } },
    getAttribute: function (k) { return this.attrs[k] || null; },
    querySelectorAll: function () { return shapes; },
    getElementsByTagName: function () { return shapes; },
    closest: function () { return null; } };
}
function blacks(n) { var a = []; for (var i = 0; i < n; i++) a.push(shape("rect", "#000000")); return a; }

assert(window.__noirIsQrSvg(svg(100, 100, [shape("rect", "#ffffff")], { "aria-label": "Sample QR code" })), "spaced 'QR code' aria-label must be protected");
assert(window.__noirIsQrSvg(svg(100, 100, [shape("rect", "#ffffff")].concat(blacks(8)))), "structural b/w module grid must be protected");
assert(window.__noirIsQrSvg(svg(29, 29, [shape("rect", "#fff"), shape("path", "#000", new Array(701).join("h1v1"))])), "white field + dense module path must be protected");
assert(!window.__noirIsQrSvg(svg(24, 24, [shape("path", "currentColor")])), "currentColor icon must NOT be treated as QR");
assert(!window.__noirIsQrSvg(svg(200, 50, [shape("rect", "#fff")].concat(blacks(12)))), "non-square b/w art without metadata must NOT be treated as QR");
var stream = [shape("rect", "#ffffff"), shape("rect", "#000000")];
var streamSvg = svg(100, 100, stream);
assert(!window.__noirIsQrSvg(streamSvg), "half-parsed QR (2 shapes) is not yet classifiable");
Array.prototype.push.apply(stream, blacks(7));
assert(window.__noirIsQrSvg(streamSvg), "streaming parse: QR must be re-evaluated once more modules arrive (no sticky negative)");
var brand = svg(32, 32, [shape("path", "#2563eb"), shape("path", "#ec4899")]);
assert(window.__noirIsProtectedSvg(brand) && !window.__noirIsQrSvg(brand), "multi-hue brand SVG protected via multi-color guard, not QR");
var watermark = svg(960, 240, [shape("path", "#3c2459")], { "aria-hidden": "true", width: "960", height: "240" });
watermark.closest = function (sel) { return /header/.test(sel) ? { tagName: "HEADER" } : null; };
assert(window.__noirIsDecorativeWatermarkSvg(watermark) && window.__noirIsProtectedSvg(watermark), "giant decorative masthead watermark must be protected from Core bright-white inversion");
var illustration = svg(400, 200, [shape("rect", "#eef2ff")], { "aria-hidden": "true", width: "400", height: "200" });
assert(!window.__noirIsDecorativeWatermarkSvg(illustration), "an aria-hidden ILLUSTRATION outside a masthead must stay Core-managed (its light plate gets darkened)");
var smallIcon = svg(24, 24, [shape("path", "#111111")], { "aria-hidden": "true", width: "24", height: "24" });
assert(!window.__noirIsDecorativeWatermarkSvg(smallIcon), "small 24x24 icon must NOT be treated as a giant decorative watermark");
print("PASS C: Core QR/protected-SVG & decorative-watermark guard (metadata, grid, dense path, streaming, negatives)");
// C2. Core Patch 18: own-plate SVG badge guard (plain fill= attributes). Geometry in getBBox user space.
(function () {
  assert(typeof window.__noirIsOwnPlateSvg === "function", "Patch 18 helper __noirIsOwnPlateSvg not installed");
  function gs(tag, fill, x, y, w, h) { var g = shape(tag, fill); g.getBBox = function () { return { x: x, y: y, width: w, height: h }; }; return g; }
  function bsvg(w, h, shapes) { var v = svg(w, h, shapes); v.getBoundingClientRect = function () { return { width: w, height: h }; }; shapes.forEach(function (n) { n.ownerSVGElement = v; }); return v; }
  // stripe.com Apple Pay: black frame (73x46) + white plate (71x44) + black glyph, inside a 247x49 box
  var pay = bsvg(247, 49, [gs("rect", "#000", 0, 0, 73, 46), gs("rect", "#FFFFFF", 1, 1, 71, 44), gs("path", "rgb(0, 0, 0)", 14, 14, 46, 18)]);
  assert(window.__noirIsOwnPlateSvg(pay) && window.__noirIsProtectedSvg(pay.querySelectorAll()[2]), "badge on its own white plate (plain fill=) must be protected — Core must not negate it");
  // small white detail beside a dark wordmark (shopify "S" on the bag): not a plate
  assert(!window.__noirIsOwnPlateSvg(bsvg(120, 32, [gs("path", "#111", 0, 0, 120, 32), gs("path", "#fff", 4, 8, 10, 14)])), "small light detail is not a plate");
  // dark plate + white glyph: Core-managed as before
  assert(!window.__noirIsOwnPlateSvg(bsvg(60, 40, [gs("rect", "#000", 0, 0, 60, 40), gs("path", "#fff", 10, 10, 40, 20)])), "dark badge with light glyph stays Core-managed");
  // white plate with only a dark RING around it (no ink on the plate): the ring is not smaller than the plate
  assert(!window.__noirIsOwnPlateSvg(bsvg(40, 40, [gs("circle", "#000", 0, 0, 40, 40), gs("circle", "#fff", 4, 4, 32, 32)])), "a ring around an empty light disc is not an inked plate");
  // giant illustration on a white field: not logo-sized
  assert(!window.__noirIsOwnPlateSvg(bsvg(600, 400, [gs("rect", "#fff", 0, 0, 600, 400), gs("path", "#000", 100, 100, 80, 80)])), "illustration-sized SVG is not a badge");
  // var() fills are not parsed (Core already leaves them alone)
  assert(!window.__noirIsOwnPlateSvg(bsvg(73, 46, [gs("rect", "var(--c, #fff)", 0, 0, 73, 46), gs("path", "var(--c, #000)", 14, 14, 46, 18)])), "var() fills are not attribute colours");
  // streaming parse: plate first (negative), glyph arrives later -> re-evaluated
  var st = [gs("rect", "#fff", 0, 0, 73, 46)], sv = bsvg(73, 46, st);
  assert(!window.__noirIsOwnPlateSvg(sv), "plate alone is not yet a badge");
  st.push(gs("path", "#000", 14, 14, 46, 18));
  assert(window.__noirIsOwnPlateSvg(sv), "streaming parse: the badge must be re-evaluated once its glyph arrives");
})();
print("PASS C2: Core Patch 18 own-plate SVG badge guard (plain fill=, extent, ink-on-plate, size cap, var() fills, streaming)");


// ---------------------------------------------------------------- B5. WebGL chromatic guard & data-noir-webgl tag
(function () {
  var cvColor = mkEl("canvas"), glColor = new GLCtx(cvColor);
  var cellIdx = 0;
  glColor.readPixels = function (x, y, w, h, f, t, out) {
    glReads++;
    // 60% white backdrop + 40% vibrant blue 3D product render -> colorful/counted = 0.40 >= 0.15
    var src = (cellIdx++ % 5 < 3) ? [245, 245, 245, 255] : [20, 90, 230, 255];
    for (var i = 0; i < 4; i++) out[i] = src[i];
  };
  glColor.clearColor(1, 1, 1, 1);
  // Single static frame (NO nowMs advance!): urgentVerify must sample immediately via microtask and clear data-noir-canvas-adapt before frame 1 composites.
  glColor.drawArrays(4, 0, 6); flushMicrotasks();
  assert(cvColor.getAttribute("data-noir-webgl") === "1", "WebGL canvas must be tagged data-noir-webgl=1");
  assert(cvColor.getAttribute("data-noir-canvas-adapt") === null, "static single-frame colorful 3D WebGL scene on white backdrop must NOT be photo-negatived");
  assert(/^[0-9a-f-]{40}$/.test(cvColor.getAttribute("data-noir-canvas-lum") || ""), "colorful WebGL canvas must still publish its 8x5 luminance grid");
  document.dispatchEvent(new CustomEvent("__noir_shadow_css_sync", { detail: { teardown: true, nonce: "nonce-test" } }));
  assert(cvColor.getAttribute("data-noir-webgl") === null && cvColor.getAttribute("data-noir-canvas-lum") === null, "teardown must clean up data-noir-webgl and data-noir-canvas-lum");
})();
print("PASS B5: WebGL chromatic guard blocks blind photo-negation on frame 1 (static & animated) & cleans up data-noir-webgl");

// ---------------------------------------------------------------- D. Core Patch 17: WNImageAnalyzerV2 opaque-photo protection
(function () {
  var m = shared.match(/WNImageAnalyzerV2:(class\{[\s\S]*?_analyzeImage\([\s\S]*?transparentRatio:[^}]+\}\}\})/);
  assert(m, "Patched WNImageAnalyzerV2 with transparentRatio not found in shared.js");
  var Analyzer = (0, eval)("(" + m[1] + ")");
  var analyzer = new Analyzer();
  function mkPx(totalPx, transparentCount, rgb) {
    var d = new Uint8ClampedArray(totalPx * 4);
    for (var i = 0; i < totalPx; i++) {
      var o = i * 4;
      if (i < transparentCount) { d[o] = 0; d[o + 1] = 0; d[o + 2] = 0; d[o + 3] = 0; }
      else { d[o] = rgb[0]; d[o + 1] = rgb[1]; d[o + 2] = rgb[2]; d[o + 3] = 255; }
    }
    return d;
  }
  // 1. Opaque 200x200 B&W portrait (0% transparent) -> MUST NOT invert
  assert(analyzer.shouldInvertImage(mkPx(100, 0, [50, 50, 50]), { width: 200, height: 200 }) === false, "opaque B&W photo must NOT be inverted");
  // 2. Large 600x400 rounded-corner B&W editorial photo (8% transparent < 18%) -> MUST NOT invert
  assert(analyzer.shouldInvertImage(mkPx(100, 8, [60, 60, 60]), { width: 600, height: 400 }) === false, "large rounded-corner B&W photo (8% transparent) must NOT be inverted");
  // 3. Transparent 200x60 dark wordmark logo (50% transparent) -> MUST still invert
  assert(analyzer.shouldInvertImage(mkPx(100, 50, [20, 20, 20]), { width: 200, height: 60 }) === true, "transparent dark wordmark logo must still be inverted");
  // 4. Tiny 32x32 monochrome UI icon (0% transparent, <= 48px) -> MUST still invert
  assert(analyzer.shouldInvertImage(mkPx(100, 0, [25, 25, 25]), { width: 32, height: 32 }) === true, "tiny <=48px monochrome UI icon must still be inverted");
})();
print("PASS D: Core Patch 17 WNImageAnalyzerV2 opaque-photograph protection verified");

print("ALL TIER-1B BRIDGE & CORE-GUARD REGRESSIONS PASSED");
