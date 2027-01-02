(function () {
  var E = window.__noirEnhance, out = {};
  function st(id) {
    var el = document.getElementById(id); if (!el) return null;
    var r = el.getBoundingClientRect(), ps = null;
    try { ps = E && E.pictureState ? E.pictureState(el) : null; } catch (_) {}
    return { timg: el.getAttribute("data-noir-timg"), filter: getComputedStyle(el).filter, why: ps && ps.why, c: getComputedStyle(el).color, r: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
  }
  function tr(id) { var rg = document.createRange(); rg.selectNodeContents(document.getElementById(id)); var b = rg.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)]; }
  out.img = st("bgimg"); out.head = st("head"); out.head.tr = tr("head");
  out.imgB = st("bgimgB"); out.headB = st("headB"); out.headB.tr = tr("headB");
  var lg = document.getElementById("r66log"); out.hist = lg ? JSON.parse(lg.getAttribute("data-log") || "null") : null;
  // the darkened card's lightest shown pixel: white through the backdrop's brightness(0.32)
  var G = { r: 82, g: 82, b: 82, a: 1 };
  if (out.hist && E && E.parseColor) ["A", "B"].forEach(function (k) { (out.hist[k] || []).forEach(function (s) { var c = E.parseColor(s.c); s.cr = c ? +E.contrastRatio(c, G).toFixed(2) : null; }); });
  return JSON.stringify(out);
})();
