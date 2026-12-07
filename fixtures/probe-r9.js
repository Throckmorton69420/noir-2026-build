await new Promise(function (r) { setTimeout(r, 4200); });
function g(id) { return document.getElementById(id); }
function a(id, n) { var e = g(id); return e ? e.getAttribute(n) : "missing"; }
function mat(id) { var e = g(id); if (!e) return "missing"; var s = e.closest("[data-noir-timg-slot]"); return (e.getAttribute("data-noir-timg") || "") + "/" + (s ? s.getAttribute("data-noir-timg-slot") : ""); }
function alpha(id) { var m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(g(id)).backgroundColor); if (!m) return -1; var p = m[1].split(/[ ,/]+/).filter(Boolean); return p.length > 3 ? +p[3] : 1; }
function T(el) { var rg = document.createRange(); rg.selectNodeContents(el); var r = rg.getBoundingClientRect(); return [r.left - 2, r.top - 2, r.width + 4, r.height + 4]; }
function R(el) { var r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
return JSON.stringify({
  heroT: T(g("hero-h")), ebT: T(g("hero-eb")), badgeT: T(g("badge2")), pcR: ["pc-0", "pc-1", "pc-2"].map(function (id) { return R(g(id)); }),
  scrimLight: a("scrim-light", "data-noir-scrim"), scrimMask: a("scrim-light", "data-noir-scrim-mask"), ebInk: a("hero-eb", "data-noir-text"), scrimLightAlpha: alpha("scrim-light"), heroColor: getComputedStyle(g("hero-h")).color, heroInk: a("hero-h", "data-noir-text"),
  scrimDark: a("scrim-dark", "data-noir-scrim"), scrimDarkAlpha: alpha("scrim-dark"),
  chevAttr: a("sel-chev", "data-noir-pseudo-after"), chevBg: getComputedStyle(g("sel-chev"), "::after").backgroundColor,
  pc0: mat("pc-0"), pc1: mat("pc-1"), pc2: mat("pc-2"), badgeInk: a("badge2", "data-noir-text"), badgeColor: getComputedStyle(g("badge2")).color
});
