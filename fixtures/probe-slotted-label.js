// Gate probe (test_webkit audit-round): contrast of the slotted label in fixtures/cascade-edges.html <x-cta>.
var h = document.getElementById("cta-host"), b = h.shadowRoot.querySelector("button"), sl = h.shadowRoot.querySelector("slot");
function L(c){ var m = String(c).match(/[\d.]+/g).map(Number); var f = function(v){ v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); }
var fg = getComputedStyle(sl).color, bg = getComputedStyle(b).backgroundColor, a = L(fg), c = L(bg);
return JSON.stringify({ fg: fg, bg: bg, ratio: +((Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05)).toFixed(2), slotAttr: sl.getAttribute("data-noir-text") });
