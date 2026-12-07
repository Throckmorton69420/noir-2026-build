await new Promise(function(r){ setTimeout(r, 3500); });
await new Promise(function(r){ setTimeout(r, 1500); });   // async SVG/image passes
function g(id){ return document.getElementById(id); }
function a(id, n){ var e = g(id); return e ? e.getAttribute(n) : "missing"; }
function L(c){ var m = String(c).match(/[\d.]+/g); if (!m) return -1; var f = function(v){ v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return +(0.2126 * f(+m[0]) + 0.7152 * f(+m[1]) + 0.0722 * f(+m[2])).toFixed(3); }
function R(id){ var r = g(id).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
function P(id, x, y){ var r = g(id).getBoundingClientRect(); return [r.left + x, r.top + y]; }
var cv = g("wg"), title = g("wg-title");
var inBodyNoir = document.body.querySelectorAll("style.noir").length;
return JSON.stringify({
  canvasAdapt: a("wg", "data-noir-canvas-adapt"), canvasLum: a("wg", "data-noir-canvas-lum"),
  titleInk: a("wg-title", "data-noir-text"), titleLum: L(getComputedStyle(title).color),
  fillInvert: a("fill-word", "data-noir-fill-invert"), fillFilter: getComputedStyle(g("fill-word")).filter,
  hdrHidden: a("hdr-hidden", "data-noir-header-opaque"), hdrHiddenBg: getComputedStyle(g("hdr-hidden")).backgroundColor, hdrShown: a("hdr-shown", "data-noir-header-opaque"),
  ppSwatch: a("pp", "data-noir-swatch"), realSwatch: a("sw-real", "data-noir-swatch"),
  menubarEdge: a("menubar", "data-noir-rel-edge"), menubarBg: getComputedStyle(g("menubar")).backgroundColor,
  thumbMark: a("thumb", "data-noir-pseudo-before"), thumbBg: getComputedStyle(g("thumb"), "::before").backgroundColor,
  logoSlate: (a("logo-slate", "data-noir-svg-icon") || "") + "/" + (g("logo-slate").querySelector("path").getAttribute("data-noir-svg-lift") || ""), wordmarkLift: a("logo-wordmark-text", "data-noir-svg-lift"),
  payCardBg: getComputedStyle(g("pay-card")).backgroundColor, slateFilter: getComputedStyle(g("logo-slate")).filter,
  gradBg: getComputedStyle(g("grad-hdr")).backgroundColor,
  fillRect: R("fill-word"), thumbPt: P("thumb", 3.5, 60), thumbBgPt: P("thumb", -40, 60),
  slateInk: P("logo-slate", 60, 15), slateHole: P("logo-slate", 20, 15), wmInk: P("logo-wordmark", 70, 11), wmBg: P("logo-wordmark", 115, 26),
  inBodyNoirStyles: inBodyNoir, inBodyCardLum: L(getComputedStyle(g("inbody")).backgroundColor)
});
