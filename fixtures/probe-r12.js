// r12 gates probe (page world): settle, then (b/C2) dim a deep media-only container + scroll, then report rects/points
// for pixel judging in test_webkit.swift and the Noir tags that explain a verdict.
await new Promise(function (r) { setTimeout(r, 3200); });
function g(id) { return document.getElementById(id); }
function a(id, n) { var e = g(id); return e ? e.getAttribute(n) : "missing"; }
var pre = { c2: a("c2", "data-noir-text"), c0: a("c0", "data-noir-text") };
g("c2dim").classList.add("on");
window.scrollBy(0, 1);
await new Promise(function (r) { setTimeout(r, 2000); });
function R(id) { var r = g(id).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
function txt(id) { var e = g(id), rg = document.createRange(); rg.selectNodeContents(e); var r = rg.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
function beside(id, dx) { var r = txt(id); return [r[0] - (dx || 12), r[1] + r[3] / 2]; }
function ctr(id) { var r = g(id).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }
function half(id, top) { var r = g(id).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * (top ? 0.25 : 0.75)]; }
var ha = g("hero-a").getBoundingClientRect();
var sw = [], swT = [];
for (var i = 0; i < 5; i++) { sw.push([half("s" + i, true), half("s" + i, false)]); swT.push([half("t" + i, true), half("t" + i, false)]); }
var dk = g("dk").getBoundingClientRect(), dl = g("dashes").getBoundingClientRect();
var cs = getComputedStyle(g("scrim-a"));
return JSON.stringify({
  pre: pre,
  scrimA: a("scrim-a", "data-noir-scrim"), scrimAMask: a("scrim-a", "data-noir-scrim-mask"), scrimAVar: g("scrim-a").style.getPropertyValue("--noir-scrim-a"), scrimABg: cs.backgroundColor,
  scrimB: a("scrim-b", "data-noir-scrim"),
  ebA: txt("eb-a"), hA: txt("h-a"), ebABg: beside("eb-a", 16), hABg: beside("h-a", 16), slabPt: [ha.right - 24, ha.bottom - 40],
  ebB: txt("eb-b"), hB: txt("h-b"), ebBBg: beside("eb-b", 16), hBBg: beside("h-b", 16),
  ebInk: a("eb-a", "data-noir-text"), hInk: a("h-a", "data-noir-text"),
  sw: sw, swT: swT, swTag: a("s1", "data-noir-swatch-bg"), swTagT: a("t1", "data-noir-swatch-bg"),
  swAuthor: [[[233, 225, 212], [204, 190, 177]], [[42, 49, 57], [34, 37, 42]]],
  c: ["c0", "c1", "c2", "c3", "c4"].map(function (id) { return { t: txt(id), bg: beside(id, 10), tag: a(id, "data-noir-text") }; }),
  grippy: R("grippy"), grippyArrowPt: [g("grippy").getBoundingClientRect().left + 7, g("grippy").getBoundingClientRect().top + g("grippy").getBoundingClientRect().height / 2 + 6],
  grippyTag: Array.prototype.map.call(g("grippy").attributes, function (x) { return x.name.indexOf("noir") !== -1 ? x.name + "=" + x.value : ""; }).join(" ").trim(),
  logo: R("header-img"), headerBgPt: [g("header-img").getBoundingClientRect().right + 8, g("header-img").getBoundingClientRect().top + 4],
  logoTag: Array.prototype.map.call(g("header-img").attributes, function (x) { return x.name.indexOf("noir") !== -1 ? x.name + "=" + x.value : ""; }).join(" ").trim(),
  logoBg: getComputedStyle(g("header-img")).backgroundColor, logoFilter: getComputedStyle(g("header-img")).filter,
  dots: ["d0", "d1", "d2", "d3"].map(ctr), dotTags: ["d0", "d1", "d2", "d3"].map(function (id) { return a(id, "data-noir-dot"); }), dotBg: [dk.left + 20, dk.top + 20],
  dashes: ["b0", "b1", "b2", "b3"].map(ctr), dashTags: ["b0", "b1", "b2", "b3"].map(function (id) { return a(id, "data-noir-dot"); }), dashBg: [dl.left - 20, dl.top + 15]
});
