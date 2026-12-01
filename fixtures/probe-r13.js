// r13 gates probe (page world): settle (author reads are batched ~100-600 ms; structural sprite-logo read is non-urgent),
// poll for the verdict tags up to ~4 s, then report rects/points for pixel judging in test_webkit.swift + the tags.
function g(id) { return document.getElementById(id); }
function a(id, n) { var e = g(id); return e ? e.getAttribute(n) : "missing"; }
await new Promise(function (r) { setTimeout(r, 2500); });
for (var i = 0; i < 30; i++) {
  if (a("logo-x", "data-noir-timg-bg") === "smart-invert" && a("ppA", "data-noir-glyph-after") === "au" && a("shotimg", "data-noir-timg") === "backing" &&
      a("cta", "data-noir-glyph-after") === "fg" && a("cta2", "data-noir-glyph-after") === "fg" && a("cta3", "data-noir-glyph-after") === "fg" && a("rail", "data-noir-glyph-after") === "lift") break;
  await new Promise(function (r) { setTimeout(r, 150); });
}
await new Promise(function (r) { setTimeout(r, 400); });
function R(id) { var r = g(id).getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
function txt(id) { var e = g(id), rg = document.createRange(); rg.selectNodeContents(e); var r = rg.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
function tags(id) { var e = g(id); return Array.prototype.map.call(e.attributes, function (x) { return x.name.indexOf("noir") !== -1 ? x.name + "=" + x.value : ""; }).join(" ").trim(); }
var logo = R("logo-x"), rail = R("rail"), glyph = g("pglyph").getBoundingClientRect(), plate = g("pplate").getBoundingClientRect();
var shot = R("shotimg"), buy = R("buy"), pad = R("paddle"), ppA = R("ppA"), ppB = R("ppB"), mA = R("mA"), mB = R("mB");
var srch = R("srch"), cta = R("cta"), hero = R("hero"), st = R("stats");
return JSON.stringify({
  // (a) wordmark region of the sprite logo (sheet x 40..94, y 27..48 shown at offset 0,-20) and the rail arrow box
  logoTag: tags("logo-x"), wordmark: [logo[0] + 40, logo[1] + 8, 54, 20], headerBgPt: [logo[0] + logo[2] + 8, logo[1] + 4],
  railTag: tags("rail"), railArrow: [rail[0] + 3, rail[1] + rail[3] / 2, 8, 12], railBgPt: [rail[0] + 7, rail[1] + rail[3] / 2 + 40],
  // (b) badge: glyph bars and a plate point between them
  glyphTag: tags("pglyph"), plateTag: tags("pplate"), svgTag: tags("paysvg"),
  glyphPt: [glyph.left + 6, glyph.top + glyph.height / 2], platePt: [plate.left + 4, plate.top + plate.height / 2],
  ringTag: tags("ring"), ringPt: (function () { var rr = g("ring").getBoundingClientRect(); return [rr.left + 1.5, rr.top + rr.height / 2]; })(),
  // (c) screenshot: a point in the translucent band and the tag
  shotTag: tags("shotimg"), bandPt: [shot[0] + 14, shot[1] + 14], whitePt: [shot[0] + shot[2] / 2, shot[1] + shot[3] / 2 - 30],
  // (d) collapsed plates: edge (inside the 1px ring) vs outside, at mid-height on the left
  buyTag: tags("buy"), buyEdge: [buy[0], buy[1] + buy[3] / 2 - 2, 2, 4], buyOut: [buy[0] - 8, buy[1] + buy[3] / 2],
  padTag: tags("paddle"), padEdge: [pad[0], pad[1] + pad[3] / 2 - 2, 2, 4], padOut: [pad[0] - 8, pad[1] + pad[3] / 2],
  // (e) pause glyph box (::after at 7,7 24x24) vs the media beside the button
  ppATag: tags("ppA"), ppAGlyph: [ppA[0] + 7, ppA[1] + 7, 24, 24], ppABg: [ppA[0] - 12, ppA[1] + 19],
  ppBTag: tags("ppB"), ppBGlyph: [ppB[0] + 7, ppB[1] + 7, 24, 24], ppBBg: [ppB[0] - 12, ppB[1] + 19],
  // (f) magnifier (::before 14,16 18x18), CTA arrow (::after right 70, top 17, 14x14), CTA border point, photo point
  cta3Tag: tags("cta3"), arrow3: (function () { var c3 = R("cta3"); return [c3[0] + c3[2] - 32, c3[1] + 15, 14, 14]; })(),
  cta2Tag: tags("cta2"), arrow2: (function () { var c2 = R("cta2"); return [c2[0] + c2[2] - 74, c2[1] + 17, 14, 14]; })(),
  srchTag: tags("srch"), mag: [srch[0] + 14, srch[1] + 16, 18, 18], ctaTag: tags("cta"), arrow: [cta[0] + cta[2] - 84, cta[1] + 17, 14, 14],
  ctaBorder: [cta[0] + 0.5, cta[1] + cta[3] / 2], heroBg: [hero[0] + 10, hero[1] + hero[3] - 10],
  // (g) knockout text boxes and the section backdrop
  k1Tag: tags("k1"), k1: txt("k1"), k2Tag: tags("k2"), k2: txt("k2"), statsBg: [st[0] + st[2] - 20, st[1] + 20]
});
