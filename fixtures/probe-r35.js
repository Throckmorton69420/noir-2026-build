// r35 gates probe (page world): wait for Noir's passes on fixtures/gates/r35.html, then report tags and the text boxes
// for pixel judging in test_webkit.swift. Same-origin harness fixture written to the PATTERNS of marketing pages (see
// the note at the top of r35.html); it proves nothing about a live site or Safari 27.3.1.
function g(id) { return document.getElementById(id); }
function tagsOf(e) { return e ? Array.prototype.map.call(e.attributes, function (x) { return x.name.indexOf("noir") !== -1 ? x.name + "=" + x.value : ""; }).join(" ").trim() : "missing"; }
function txt(id) { var e = g(id), rg = document.createRange(); rg.selectNodeContents(e); var r = rg.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
var shot = document.querySelector(".shot img"), blob = document.querySelector(".blobwrap img");
await new Promise(function (r) { setTimeout(r, 2500); });
for (var i = 0; i < 30; i++) {
  if (tagsOf(shot).indexOf("timg") !== -1) break;
  await new Promise(function (r) { setTimeout(r, 150); });
}
await new Promise(function (r) { setTimeout(r, 900); });
for (var k = 0; k < 20 && !/(^| )3\d\d\d:/.test(g("shadowcard").getAttribute("data-flips") || "") && performance.now() < 4200; k++) await new Promise(function (r) { setTimeout(r, 100); });
if (performance.now() < 4200) await new Promise(function (r) { setTimeout(r, 4200 - performance.now()); });
var taintedReadable = null;
try { var cv = document.createElement("canvas"); cv.width = 4; cv.height = 4; var cx = cv.getContext("2d"); cx.drawImage(shot, 0, 0, 4, 4); cx.getImageData(0, 0, 1, 1); taintedReadable = true; } catch (_) { taintedReadable = false; }
return JSON.stringify({
  taintedReadable: taintedReadable,
  shotTag: tagsOf(shot), blobTag: tagsOf(blob),
  shotText: txt("shottext"), shotColor: getComputedStyle(g("shottext")).color,
  blobText: txt("blobtext"), blobColor: getComputedStyle(g("blobtext")).color,
  glassText: txt("glass"), stackText: txt("stacktext"), lede: txt("lede"),
  coreActive: !!(window.__noirCoreState && window.__noirCoreState.active),
  // The fixture logs every data-noir-surface write on the shadow-only card while it churns styles for 3.6 s.
  edgeFlips: g("shadowcard").getAttribute("data-flips") || "", edgeTag: g("shadowcard").getAttribute("data-noir-surface") || ""
});
