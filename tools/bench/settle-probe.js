// Wait until Noir has not written a data-noir-* attribute for 2.5 s (max 40 s), then report.
var S = window.__noirSettle;
if (!S) return JSON.stringify({ world: "noir" });
var start = performance.now();
while (performance.now() < 40000) {
  await new Promise(function (r) { setTimeout(r, 250); });
  if (performance.now() - Math.max(S.lastNoir, start - 1) > 2500 && performance.now() > 6000) break;
}
var long = S.frames.filter(function (x) { return x[1] > 50; });
var jank = long.reduce(function (a, x) { return a + x[1]; }, 0);
return JSON.stringify({ settleMs: Math.round(S.lastNoir), firstNoirMs: Math.round(S.firstNoir), noirMutations: S.noirMut,
  longFrames: long.length, longFrameMs: jank, worstFrame: S.frames.reduce(function (a, x) { return Math.max(a, x[1]); }, 0),
  els: document.getElementsByTagName("*").length, attrs: (function () { var h = {}, all = document.getElementsByTagName("*"); for (var i = 0; i < all.length; i++) { var at = all[i].attributes; for (var j = 0; j < at.length; j++) { var n = at[j].name; if (n.indexOf("data-noir-") === 0) { var k = n + (/^(data-noir-timg|data-noir-timg-kind|data-noir-surface|data-noir-text)$/.test(n) ? "=" + at[j].value : ""); h[k] = (h[k] || 0) + 1; } } } return h; })(), tagged: document.querySelectorAll("[data-noir-text],[data-noir-timg],[data-noir-surface],[data-noir-fg]").length });
