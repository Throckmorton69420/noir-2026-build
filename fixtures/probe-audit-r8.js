await new Promise(function (r) { setTimeout(r, 3000); });
// r11: condition-based settle for the async canvas-dim verdict (a fixed wait flaked): 150 ms polls, bounded +3 s.
for (var _w = 0; _w < 20; _w++) { var _c = document.getElementById("wg2"); if (_c && _c.getAttribute("data-noir-canvas-dim")) break; await new Promise(function (r) { setTimeout(r, 150); }); }
function g(id) { return document.getElementById(id); }
function a(id, n) { var e = g(id); return e ? e.getAttribute(n) : "missing"; }
function mat(id) { var e = g(id); if (!e) return "missing"; var s = e.closest("[data-noir-timg-slot]"); return (e.getAttribute("data-noir-timg") || "") + "/" + (s ? s.getAttribute("data-noir-timg-slot") : ""); }
return JSON.stringify({
  wmTrue: a("wm-true", "data-noir-svg-watermark"), illus: a("illus", "data-noir-svg-watermark"), illusOpacity: getComputedStyle(g("illus")).opacity, illusPlate: getComputedStyle(g("illus").querySelector("rect")).fill,
  maskFade: a("mask-fade", "data-noir-mask-invert"), maskFadeBg: getComputedStyle(g("mask-fade")).backgroundColor, maskIcon: a("mask-icon", "data-noir-mask-invert"),
  iconLink: a("icon-link", "data-noir-sprite-btn"), iconLinkImg: getComputedStyle(g("icon-link")).backgroundImage.slice(0, 20),
  dotLink: a("dot-link", "data-noir-sprite-btn"), realSprite: a("real-sprite", "data-noir-sprite-btn"),
  wg2Dim: a("wg2", "data-noir-canvas-dim"), wg2Adapt: a("wg2", "data-noir-canvas-adapt"), wg2Lum: a("wg2", "data-noir-canvas-lum"),
  badgeInk: document.querySelector(".flag").getAttribute("data-noir-text"),
  cut0: mat("cut-0"), cut1: mat("cut-1"), cut2: mat("cut-2")
});
