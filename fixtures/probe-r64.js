(function () {
  var E = window.__noirEnhance, out = {};
  function st(id) {
    var el = document.getElementById(id); if (!el) return null;
    var r = el.getBoundingClientRect(), ps = null;
    try { ps = E && E.pictureState ? E.pictureState(el) : null; } catch (_) {}
    return { timg: el.getAttribute("data-noir-timg"), filter: getComputedStyle(el).filter, why: ps && ps.why, r: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
  }
  out.mark = st("mark"); out.sky = st("sky"); out.ball = st("ball");
  return JSON.stringify(out);
})();
