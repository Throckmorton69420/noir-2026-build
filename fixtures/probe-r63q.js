(function () {
  var E = window.__noirEnhance, out = {};
  function st(id) {
    var el = document.getElementById(id); if (!el) return null;
    var r = el.getBoundingClientRect(), ps = null;
    try { ps = E && E.pictureState ? E.pictureState(el) : null; } catch (_) {}
    return { timg: el.getAttribute("data-noir-timg"), filter: getComputedStyle(el).filter, why: ps && ps.why, r: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] };
  }
  out.sky = st("sky"); out.spot = st("spot"); out.card = st("card");
  var gr = document.getElementById("gtr"), gs = document.getElementById("gt").getBoundingClientRect();
  out.gt = { fill: getComputedStyle(gr).fill, surf: gr.getAttribute("data-noir-surface"), ink: getComputedStyle(document.querySelector("#gt path")).fill, r: [Math.round(gs.left), Math.round(gs.top), Math.round(gs.width), Math.round(gs.height)] };
  var t = document.querySelectorAll("img.tile"), tl = {};
  for (var i = 0; i < t.length; i++) { var v = t[i].getAttribute("data-noir-timg") || "-"; tl[v] = (tl[v] || 0) + 1; }
  out.tiles = tl;
  return JSON.stringify(out);
})();
