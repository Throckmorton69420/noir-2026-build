await new Promise(function (r) { setTimeout(r, 4200); });
function g(id) { return document.getElementById(id); }
function a(id, n) { var e = g(id); return e ? e.getAttribute(n) : "missing"; }
function rc(id, dx, dy, w, h) { var r = g(id).getBoundingClientRect(); return [r.left + (dx || 0), r.top + (dy || 0), w || r.width, h || r.height]; }
function mat(id) { var e = g(id); var s = e.closest("[data-noir-timg-slot]"); return (e.getAttribute("data-noir-timg") || "") + "/" + (s ? s.getAttribute("data-noir-timg-slot") : ""); }
var im = g("pc-0").getBoundingClientRect();
return JSON.stringify({
  mat0: mat("pc-0"), bmOverlay: a("bm-0", "data-noir-on-light-mat"), bmGlyph: a("bmi-0", "data-noir-glyph-after"),
  bmGlyphRect: rc("bmi-0", 4, 4, 16, 16), matPt: [im.left + 20, im.top + 120],
  dot0: a("dot-0", "data-noir-dot"), dot1: a("dot-1", "data-noir-dot"),
  dot0Pt: (function () { var r = g("dot-0").getBoundingClientRect(); return [r.left + 17.5, r.top + 17.5]; })(),
  dot1Pt: (function () { var r = g("dot-1").getBoundingClientRect(); return [r.left + 17.5, r.top + 17.5]; })(),
  pagePt: (function () { var r = g("dot-2").getBoundingClientRect(); return [r.right + 40, r.top + 17.5]; })(),
  radio: a("radio-0", "data-noir-dot"), legend: a("leg-0", "data-noir-dot"),
  bttGlyph: a("btt", "data-noir-glyph-after"), bttGlyphRect: rc("btt", 7, 7, 24, 24),
  bttBgPt: (function () { var r = g("btt").getBoundingClientRect(); return [r.left + 20, r.top + 35]; })()
});
