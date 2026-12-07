// r15 gates probe (page world): wait for the late CSS-in-JS insert, plate author reads, image jobs and the scrim/ink
// passes, then report tags + rects/points for pixel judging in test_webkit.swift.
function g(id) { return document.getElementById(id); }
function tags(id) { var e = g(id); return e ? Array.prototype.map.call(e.attributes, function (x) { return x.name.indexOf("noir") !== -1 ? x.name + "=" + x.value : ""; }).join(" ").trim() : "missing"; }
await new Promise(function (r) { setTimeout(r, 3200); });
for (var i = 0; i < 30; i++) {
  if (tags("ownplate").indexOf("plate") !== -1 && tags("scrim").indexOf("scrim=author") !== -1) break;
  await new Promise(function (r) { setTimeout(r, 150); });
}
await new Promise(function (r) { setTimeout(r, 600); });
function R(id) { var r = g(id).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
function txt(id) { var e = g(id), rg = document.createRange(); rg.selectNodeContents(e); var r = rg.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
var op = R("ownplate"), wp = R("wrapplate"), cl = R("cutlight"), cd = R("cutdark"), sc = R("scrim"), cj = R("cjcard");
return JSON.stringify({
  cjBg: getComputedStyle(g("cjcard")).backgroundColor, cjPt: [cj[0] + cj[2] - 6, cj[1] + cj[3] - 6],
  ownTag: tags("ownplate"), wrapTag: tags("wrapplate"), badgeTag: tags("badgeimg"), offerTag: tags("ownplate").length ? Array.prototype.map.call(g("ownplate").parentElement.attributes, function (x) { return x.name; }).join(" ") : "",
  ownPadPt: [op[0] + 2, op[1] + op[3] / 2], ownInk: [op[0] + 4 + 48 * 21 / 150, op[1] + 4 + 48 * 75 / 150], wrapCornerPt: [wp[0] + 6, wp[1] + wp[3] / 2], wrapInk: [wp[0] + 74 * 21 / 150, wp[1] + 74 * 75 / 150],
  spinCenter: (function () { var r = g("spin").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })(),
  spinOut: (function () { var r = g("spin").getBoundingClientRect(); return [r.left - 30, r.top + r.height / 2]; })(),
  darkRect: R("cutdark"),
  lightTag: tags("cutlight"), darkTag: tags("cutdark"), spinTag: tags("spin"),
  lightGapPt: [cl[0] + cl[2] / 2, cl[1] + 66], darkMatPt: [cd[0] + 4, cd[1] + 6],
  scrimTag: tags("scrim"), herohTag: tags("heroh"), heroh: txt("heroh"), scrimBgPt: [sc[0] + sc[2] - 20, sc[1] + sc[3] - 10],
  bannerhTag: tags("bannerh"), bannerh: txt("bannerh"), bannerBgPt: [R("bannerimg")[0] + 300, R("bannerimg")[1] + 290]
});
