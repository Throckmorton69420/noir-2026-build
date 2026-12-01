await new Promise(function(r){ setTimeout(r, 3500); });
// r11: condition-based settle for the slowest tags (SVG lifts land after async passes; a fixed wait flaked):
// poll every 150 ms, bounded at +3 s, then judge.
for (var _w = 0; _w < 20; _w++) { var _wl = document.getElementById("logo-wordmark-text"), _ls = document.getElementById("logo-slate");
  if (_wl && _wl.getAttribute("data-noir-svg-lift") === "1" && _ls && /1/.test(String(_ls.getAttribute("data-noir-svg-icon") || "") + String((_ls.querySelector("path") && _ls.querySelector("path").getAttribute("data-noir-svg-lift")) || ""))) break;
  await new Promise(function(r){ setTimeout(r, 150); }); }
function g(id){ return document.getElementById(id); }
function a(id, n){ var e = g(id); return e ? e.getAttribute(n) : "missing"; }
function L(c){ var m = String(c).match(/[\d.]+/g); if (!m) return -1; var f = function(v){ v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return +(0.2126 * f(+m[0]) + 0.7152 * f(+m[1]) + 0.0722 * f(+m[2])).toFixed(3); }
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
  inBodyNoirStyles: inBodyNoir, inBodyCardLum: L(getComputedStyle(g("inbody")).backgroundColor)
});
