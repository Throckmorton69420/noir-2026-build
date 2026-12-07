// Page-world document-start recorder: Noir DOM writes (data-noir-* attrs) and frame deltas from navigation start.
(function () {
  var S = window.__noirSettle = { noirMut: 0, lastNoir: 0, firstNoir: 0, frames: [], t0: performance.now() };
  function hook() {
    var mo = new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (m.type === "attributes" && m.attributeName && m.attributeName.indexOf("data-noir") === 0) {
          S.noirMut++; var t = performance.now(); S.lastNoir = t; if (!S.firstNoir) S.firstNoir = t;
        }
      }
    });
    mo.observe(document.documentElement, { attributes: true, subtree: true });
  }
  if (document.documentElement) hook(); else document.addEventListener("readystatechange", hook, { once: true });
  var last = 0;
  function f(t) { if (last) S.frames.push([Math.round(t), Math.round(t - last)]); last = t; if (t < 30000) requestAnimationFrame(f); }
  requestAnimationFrame(f);
})();
