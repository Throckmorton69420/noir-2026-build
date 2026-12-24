// r33 gates probe (page world): wait for Noir's passes on fixtures/gates/r33.html, then report tags, computed styles and
// rects/points for pixel judging in test_webkit.swift. Same-origin harness fixture: see the note at the top of r33.html.
function g(id) { return document.getElementById(id); }
function tags(id) { var e = g(id); return e ? Array.prototype.map.call(e.attributes, function (x) { return x.name.indexOf("noir") !== -1 ? x.name + "=" + x.value : ""; }).join(" ").trim() : "missing"; }
function R(id) { var r = g(id).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
function txt(id) { var e = g(id), rg = document.createRange(); rg.selectNodeContents(e); var r = rg.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
await new Promise(function (r) { setTimeout(r, 3000); });
for (var i = 0; i < 30; i++) {
  if (tags("imgtaint").indexOf("timg") !== -1 && tags("imgread").indexOf("timg") !== -1) break;
  await new Promise(function (r) { setTimeout(r, 150); });
}
await new Promise(function (r) { setTimeout(r, 800); });
// Was the tainted photo really unreadable here? (labels the cross-origin case honestly)
var taintedReadable = null;
try { var cv = document.createElement("canvas"); cv.width = 4; cv.height = 4; var cx = cv.getContext("2d"); cx.drawImage(g("imgtaint"), 0, 0, 4, 4); cx.getImageData(0, 0, 1, 1); taintedReadable = true; } catch (_) { taintedReadable = false; }
// Border stability over 1.6 s: count our own attribute/style writes on the transition radio and the 4-colour box.
var muts = { trans: 0, box4: 0 };
var mo = new MutationObserver(function (list) { list.forEach(function (m) { if (m.target.id === "trans") muts.trans++; else if (m.target.id === "box4") muts.box4++; }); });
mo.observe(g("trans"), { attributes: true }); mo.observe(g("box4"), { attributes: true });
var transBd0 = getComputedStyle(g("trans")).borderTopColor, box4Bd0 = getComputedStyle(g("box4")).borderColor;
await new Promise(function (r) { setTimeout(r, 1600); });
mo.disconnect();
var transBd1 = getComputedStyle(g("trans")).borderTopColor, box4Bd1 = getComputedStyle(g("box4")).borderColor;
function sideColors(id, ps) { var cs = getComputedStyle(g(id), ps || null); return [cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor]; }
var ti = R("tabicon"), tt = R("tabtext"), b4 = R("box4"), tr = R("trans"), dl = R("dlg");
// Exact sRGB contrast of the COMPUTED border colours against the computed tab-bar ground (a 2d canvas resolves any CSS
// colour, oklch included, to sRGB bytes). A snapshot of the window goes through the display's colour conversion, which
// moves saturated colours such as a blue accent by several percent; these numbers do not.
var cx = document.createElement("canvas").getContext("2d");
function rgbOf(c) { cx.clearRect(0, 0, 1, 1); cx.fillStyle = "rgba(0,0,0,0)"; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); var d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; }
function lumOf(c) { var f = function (x) { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); }
function over(c, bg) { var a = c[3]; return [c[0] * a + bg[0] * (1 - a), c[1] * a + bg[1] * (1 - a), c[2] * a + bg[2] * (1 - a), 1]; }
function cr(a, b) { var x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
var tabsBgC = (function () { for (var e = g("tabicon").parentElement; e; e = e.parentElement) { var c = rgbOf(getComputedStyle(e).backgroundColor); if (c[3] > 0.5) return c; } return rgbOf(getComputedStyle(document.documentElement).backgroundColor); })();
function sideCr(id, ps, side) { var c = over(rgbOf(getComputedStyle(g(id), ps || null)["border" + side + "Color"]), tabsBgC); return { cr: Math.round(cr(c, tabsBgC) * 100) / 100, rgb: c.slice(0, 3) }; }
var tabCss = { bg: tabsBgC.slice(0, 3), iconTop: sideCr("tabicon", null, "Top"), iconBottom: sideCr("tabicon", null, "Bottom"),
  textTop: sideCr("tabtext", "::after", "Top"), textBottom: sideCr("tabtext", "::after", "Bottom") };
return JSON.stringify({
  taintedReadable: taintedReadable,
  imgreadTag: tags("imgread"), imgtaintTag: tags("imgtaint"), imgtaint2Tag: tags("imgtaint2"),
  imgreadBg: getComputedStyle(g("imgread")).backgroundColor, imgtaintBg: getComputedStyle(g("imgtaint")).backgroundColor,
  // letterbox points: inside the img box, outside the contained 240x240 picture (left band)
  readTilePt: [R("imgread")[0] + 30, R("imgread")[1] + 120], taintTilePt: [R("imgtaint")[0] + 30, R("imgtaint")[1] + 120],
  capdarkreadTag: tags("capdarkread"), capdarktaintTag: tags("capdarktaint"), caplighttaintTag: tags("caplighttaint"),
  capdarkread: txt("capdarkread"), capdarktaint: txt("capdarktaint"), caplighttaint: txt("caplighttaint"),
  tabiconTag: tags("tabicon"), tabtextTag: tags("tabtext"),
  tabCss: tabCss,
  tabiconSides: sideColors("tabicon"), tabtextAfterSides: sideColors("tabtext", "::after"),
  tabiconTop: [ti[0] + 4, ti[1] + 0.5, ti[2] - 8, 1], tabiconBottom: [ti[0] + 4, ti[1] + ti[3] - 3, ti[2] - 8, 2],
  tabtextTop: [tt[0] + 6, tt[1] + tt[3] - 7.5, tt[2] - 12, 1], tabtextBottom: [tt[0] + 6, tt[1] + tt[3] - 3, tt[2] - 12, 2],
  tabsBgPt: [R("tabicon")[0] + 300, R("tabicon")[1] + 18],
  dlgTag: tags("dlg"), dlgBgPt: [dl[0] + dl[2] - 30, dl[1] + dl[3] - 30],
  rad1: R("rad1"), rad2: R("rad2"), chk1: R("chk1"), chk2: R("chk2"), sel: R("sel"), selText: (function () { var s = R("sel"); return [s[0] + 4, s[1] + 2, Math.min(s[2] - 30, 150), s[3] - 4]; })(),
  box4Tag: tags("box4"), box4Sides: sideColors("box4"),
  // 1 px bands on each 3 px side's middle line (a band on the side's outer edge mixes in the page at fractional y)
  box4Top: [b4[0] + 5, b4[1] + 1, b4[2] - 10, 1], box4Right: [b4[0] + b4[2] - 2, b4[1] + 5, 1, b4[3] - 10],
  box4Bottom: [b4[0] + 5, b4[1] + b4[3] - 2, b4[2] - 10, 1], box4Left: [b4[0] + 1, b4[1] + 5, 1, b4[3] - 10],
  transTag: tags("trans"), transRect: tr, transBd0: transBd0, transBd1: transBd1, box4Bd0: box4Bd0, box4Bd1: box4Bd1, muts: muts
});
