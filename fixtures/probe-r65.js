(function () {
  var E = window.__noirEnhance, out = {};
  function st(id) {
    var el = document.getElementById(id); if (!el) return null;
    var r = el.getBoundingClientRect(), ps = null;
    try { ps = E && E.pictureState ? E.pictureState(el) : null; } catch (_) {}
    return { timg: el.getAttribute("data-noir-timg"), filter: getComputedStyle(el).filter, why: ps && ps.why, c: getComputedStyle(el).color, r: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
  }
  out.img = st("bgimg"); out.head = st("head");
  var hb = document.getElementById("head"), rg = document.createRange(); rg.selectNodeContents(hb); var tr = rg.getBoundingClientRect();
  out.head.tr = [Math.round(tr.left), Math.round(tr.top), Math.round(tr.width), Math.round(tr.height)];
  return JSON.stringify(out);
})();
