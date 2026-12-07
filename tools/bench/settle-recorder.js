// Page-world document-start recorder: Noir DOM writes (data-noir-* attrs) and frame deltas from navigation start.
// r17: per-element LAG = first enhance write on an element − when that element (or its inserted ancestor) entered
// the DOM, for elements on the first screen: Noir's own latency, independent of how long the page keeps rendering.
(function () {
  var S = window.__noirSettle = { noirMut: 0, lastNoir: 0, firstNoir: 0, lastVp: 0, vpMut: 0, vpLog: [], lags: [], enhStyle: 0, firstEnh: 0, dcl: 0, frames: [], t0: performance.now() };
  var born = new WeakMap(), seen = new WeakSet(), ENH = /^data-noir-(fg|timg|surface|ink|scrim|swatch|qr)$/;
  function bornOf(n) { for (var d = 0; n && d < 40; n = n.parentNode || n.host, d++) { var b = born.get(n); if (b !== undefined) return b; } return 0; }
  function hook() {
    var mo = new MutationObserver(function (ms) {
      var t = performance.now();
      for (var i = 0; i < ms.length; i++) {
        var m = ms[i];
        if (m.type === "childList") { for (var a = 0; a < m.addedNodes.length; a++) { var an = m.addedNodes[a]; if (an.nodeType !== 1) continue; if (!born.has(an)) born.set(an, t); if (!S.enhStyle && an.tagName === "STYLE" && an.hasAttribute("data-noir-enhance")) S.enhStyle = t; } continue; }
        if (m.type === "attributes" && m.attributeName && m.attributeName.indexOf("data-noir") === 0) {
          S.noirMut++; S.lastNoir = t; if (!S.firstNoir) S.firstNoir = t; if (!S.firstEnh && ENH.test(m.attributeName)) S.firstEnh = t;
          // Viewport settle: the last Noir write on something the user is looking at (first screen, no scrolling).
          if (scrollY < 50 && m.target.getBoundingClientRect) { var b = m.target.getBoundingClientRect(); if (b.bottom > 0 && b.top < innerHeight && b.width > 0) {
            S.lastVp = t; S.vpMut++;
            if (S.vpLog.length < 400) S.vpLog.push([Math.round(t), m.attributeName, m.target.tagName + '.' + String(m.target.className && m.target.className.baseVal !== undefined ? m.target.className.baseVal : m.target.className).slice(0, 30), String(m.target.getAttribute(m.attributeName)).slice(0, 24)]);
            if (ENH.test(m.attributeName) && !seen.has(m.target)) { seen.add(m.target); S.lags.push(Math.round(t - bornOf(m.target))); }
          } }
        }
      }
    });
    mo.observe(document.documentElement, { attributes: true, subtree: true, childList: true });
  }
  document.addEventListener("DOMContentLoaded", function () { S.dcl = performance.now(); });
  if (document.documentElement) hook(); else document.addEventListener("readystatechange", hook, { once: true });
  var last = 0;
  function f(t) { if (last) S.frames.push([Math.round(t), Math.round(t - last)]); last = t; if (t < 30000) requestAnimationFrame(f); }
  requestAnimationFrame(f);
})();
