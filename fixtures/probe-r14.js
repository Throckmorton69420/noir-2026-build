// r14 gates probe (page world): wait for the wash verdict (image decode + job queue + ink release + re-plan), then report
// rects/points for pixel judging in test_webkit.swift + the tags.
function g(id) { return document.getElementById(id); }
function a(id, n) { var e = g(id); return e ? e.getAttribute(n) : "missing"; }
await new Promise(function (r) { setTimeout(r, 2600); });
for (var i = 0; i < 40; i++) {
  if (a("wash", "data-noir-timg") === "wash" && a("washh", "data-noir-text") !== "ink") break;
  await new Promise(function (r) { setTimeout(r, 150); });
}
await new Promise(function (r) { setTimeout(r, 500); });
function R(id) { var r = g(id).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
function txt(id) { var e = g(id), rg = document.createRange(); rg.selectNodeContents(e); var r = rg.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
function tags(id) { var e = g(id); return Array.prototype.map.call(e.attributes, function (x) { return x.name.indexOf("noir") !== -1 ? x.name + "=" + x.value : ""; }).join(" ").trim(); }
var ws = R("washsec"), ps = R("photosec"), xs = R("xosec"), glyph = g("pglyph").getBoundingClientRect(), plate = g("pplate").getBoundingClientRect();
return JSON.stringify({
  washTag: tags("wash"), washhTag: tags("washh"), washh: txt("washh"), washBg: [ws[0] + ws[2] - 12, ws[1] + 20], washFoot: [ws[0] + ws[2] - 12, ws[1] + ws[3] - 4],
  photoTag: tags("photo"), photohTag: tags("photoh"), photoBg: [ps[0] + ps[2] - 8, ps[1] + ps[3] - 8],
  xoTag: tags("xo"), xohTag: tags("xoh"), xoh: txt("xoh"), xoBg: [xs[0] + xs[2] - 12, xs[1] + xs[3] - 12],
  svgTag: tags("paysvg"), plateTag: tags("pplate"), glyphPt: [glyph.left + 6, glyph.top + glyph.height / 2], platePt: [plate.left + 4, plate.top + plate.height / 2]
});
