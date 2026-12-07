await new Promise(function (r) { setTimeout(r, 3000); });
// r11: condition-based settle for the async canvas-dim verdict (a fixed wait flaked): 150 ms polls, bounded +3 s.
await new Promise(function (r) { setTimeout(r, 1200); });
function g(id) { return document.getElementById(id); }
function a(id, n) { var e = g(id); return e ? e.getAttribute(n) : "missing"; }
function mat(id) { var e = g(id); if (!e) return "missing"; var s = e.closest("[data-noir-timg-slot]"); return (e.getAttribute("data-noir-timg") || "") + "/" + (s ? s.getAttribute("data-noir-timg-slot") : ""); }
function T(el) { var rg = document.createRange(); rg.selectNodeContents(el); var r = rg.getBoundingClientRect(); return [r.left - 2, r.top - 2, r.width + 4, r.height + 4]; }
function R(el) { var r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
function C(el, dx, dy) { var r = el.getBoundingClientRect(); return [r.left + dx, r.top + dy]; }
var flag = document.querySelector(".flag"), wg = g("wg2").getBoundingClientRect();
return JSON.stringify({
  wgTitle: T(g("wg2-title")), wgTitleColor: getComputedStyle(g("wg2-title")).color, wgAttrs: Array.prototype.map.call(g("wg2").attributes, function (x) { return x.name + "=" + x.value; }).join(" "), wgTopPt: [wg.left + wg.width - 40, wg.top + 20], wgBandPt: [wg.left + wg.width - 40, wg.bottom - 20],
  iconLinkT: T(g("icon-link")), dotLinkT: T(g("dot-link")), realSpriteT: T(g("real-sprite")), mastLinkT: T(document.querySelector(".masthead a")),
  illusCircle: C(g("illus"), 200, 100), illusRect: C(g("illus"), 40, 100), flagT: T(flag), cut1: R(g("cut-1")), cut0: R(g("cut-0")),
  wmTrue: a("wm-true", "data-noir-svg-watermark"), illus: a("illus", "data-noir-svg-watermark"), illusOpacity: getComputedStyle(g("illus")).opacity, illusPlate: getComputedStyle(g("illus").querySelector("rect")).fill,
  maskFade: a("mask-fade", "data-noir-mask-invert"), maskFadeBg: getComputedStyle(g("mask-fade")).backgroundColor, maskIcon: a("mask-icon", "data-noir-mask-invert"),
  iconLink: a("icon-link", "data-noir-sprite-btn"), iconLinkImg: getComputedStyle(g("icon-link")).backgroundImage.slice(0, 20),
  dotLink: a("dot-link", "data-noir-sprite-btn"), realSprite: a("real-sprite", "data-noir-sprite-btn"),
  wg2Dim: a("wg2", "data-noir-canvas-dim"), wg2Adapt: a("wg2", "data-noir-canvas-adapt"), wg2Lum: a("wg2", "data-noir-canvas-lum"),
  badgeInk: document.querySelector(".flag").getAttribute("data-noir-text"),
  cut0: mat("cut-0"), cut1: mat("cut-1"), cut2: mat("cut-2")
});
