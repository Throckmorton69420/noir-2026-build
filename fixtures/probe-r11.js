await new Promise(function (r) { setTimeout(r, 4200); });
function g(id) { return document.getElementById(id); }
function a(id, n) { var e = g(id); return e ? e.getAttribute(n) : "missing"; }
// Pre-action state: the bookmark glyph sits on the image's light mat; the state button is idle.
var pre = { bmGlyph: a("bm2i", "data-noir-glyph-after"), stGlyph: a("st", "data-noir-glyph-after"), frame: a("ps-0", "data-noir-timg-frame") };
// (c) watch the state button's glyph tag for ping-pong from the moment its state changes.
var changes = [], t0 = performance.now();
var mo = new MutationObserver(function (recs) { recs.forEach(function (r) { if (r.attributeName === "data-noir-glyph-after") changes.push(Math.round(performance.now() - t0)); }); });
mo.observe(g("st"), { attributes: true, attributeFilter: ["data-noir-glyph-after"] });
// Actions: (b) the card's image goes away (the light mat with it); (c) the control enters a loading state that hides
// its currentColor; (d) the first scroll reveals the pagination (scale(~0) -> none, 300 ms transition).
g("img2").remove();
g("st").setAttribute("data-state", "loading");
window.scrollBy(0, 1);
await new Promise(function (r) { setTimeout(r, 4000); });
mo.disconnect();
var now = Math.round(performance.now() - t0);
function rc(id, dx, dy, w, h) { var r = g(id).getBoundingClientRect(); return [r.left + (dx || 0), r.top + (dy || 0), w || r.width, h || r.height]; }
function pt(id, dx, dy) { var r = g(id).getBoundingClientRect(); return [r.left + dx, r.top + dy]; }
function ctr(id, dx) { var r = g(id).getBoundingClientRect(); return [r.left + (dx === undefined ? r.width / 2 : dx), r.top + r.height / 2]; }
var ps = g("ps-0").getBoundingClientRect(), im = g("pimg-0").getBoundingClientRect();
var bm = g("bm2").getBoundingClientRect();
return JSON.stringify({
  pre: pre,
  // (a)
  nxGlyph: a("nx", "data-noir-glyph-after"), nxGlyphRect: rc("nx", 7, 7, 24, 24), nxBgPt: pt("nx", 20, 35),
  // (b)
  bmGlyph: a("bm2i", "data-noir-glyph-after"), bmOverlay: a("bm2", "data-noir-on-light-mat"), bmGlyphRect: rc("bm2i", 4, 4, 16, 16), bmBgPt: [bm.left - 12, bm.top + 12],
  // (c)
  stGlyph: a("st", "data-noir-glyph-after"), stGlyphRect: rc("st", 7, 7, 24, 24), stBgPt: pt("st", 20, 35), stChanges: changes, stQuietMs: changes.length ? now - changes[changes.length - 1] : now,
  // (d)
  dots: [0, 1, 2, 3, 4, 5].map(function (i) { return a("gd-" + i, "data-noir-dot"); }),
  dotPts: [1, 2, 3, 4, 5].map(function (i) { return ctr("gd-" + i); }), barPt: ctr("gd-0", 40), progPt: ctr("gd-0", 6), pillPt: pt("gpill", 14, 28),
  // (e)
  frame: a("ps-0", "data-noir-timg-frame"), frameMat: a("ps-0", "data-noir-timg-slot"), frame1: a("ps-1", "data-noir-timg-frame"),
  heartRect: rc("pheart-0"), badgeRect: rc("pbadge-0"), aboveImgPt: [ps.left + 135, ps.top + 20], seamPt: [ps.left + 135, im.top + 0.5], matPt: [ps.left + 135, im.top + 4],
  heartOverlay: a("pheart-0", "data-noir-on-light-mat"),
  pdots: [0, 1, 2].map(function (i) { return a("pdot-" + i, "data-noir-dot"); }), pdotPts: [0, 1, 2].map(function (i) { return ctr("pdot-" + i); }),
  frame1MatPt: (function () { var r = g("pdot-0").getBoundingClientRect(); return [r.left - 14, r.top + 4]; })()
});
