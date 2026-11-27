// Tier-1b JSC regressions: noir-main-bridge.js (MAIN world) + Core Noir QR/protected-SVG guard (Patches 2/3).
// Run: jsc run_jsc_v3_regressions.js -- <buildDir>      (invoked by verify_all.py)
var BUILD = arguments[0];
function assert(cond, msg) { if (!cond) throw new Error("ASSERT FAILED: " + msg); }
function flushMicrotasks() { if (typeof drainMicrotasks === "function") drainMicrotasks(); }

// ---------------------------------------------------------------- minimal MAIN-world DOM mocks
globalThis.window = globalThis;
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
print("PASS C: Core QR/protected-SVG guard (metadata, grid, dense path, streaming, negatives)");

print("ALL TIER-1B BRIDGE & CORE-GUARD REGRESSIONS PASSED");
