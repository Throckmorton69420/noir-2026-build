await new Promise(function (r) { setTimeout(r, 4200); });
function g(id) { return document.getElementById(id); }
function a(id, n) { var e = g(id); return e ? e.getAttribute(n) : "missing"; }
function mat(id) { var e = g(id); if (!e) return "missing"; var s = e.closest("[data-noir-timg-slot]"); return (e.getAttribute("data-noir-timg") || "") + "/" + (s ? s.getAttribute("data-noir-timg-slot") : ""); }
function alpha(id) { var m = /rgba?\(([^)]+)\)/.exec(getComputedStyle(g(id)).backgroundColor); if (!m) return -1; var p = m[1].split(/[ ,/]+/).filter(Boolean); return p.length > 3 ? +p[3] : 1; }
return JSON.stringify({
  scrimLight: a("scrim-light", "data-noir-scrim"), scrimMask: a("scrim-light", "data-noir-scrim-mask"), ebInk: a("hero-eb", "data-noir-text"), scrimLightAlpha: alpha("scrim-light"), heroColor: getComputedStyle(g("hero-h")).color, heroInk: a("hero-h", "data-noir-text"),
  scrimDark: a("scrim-dark", "data-noir-scrim"), scrimDarkAlpha: alpha("scrim-dark"),
  chevAttr: a("sel-chev", "data-noir-pseudo-after"), chevBg: getComputedStyle(g("sel-chev"), "::after").backgroundColor,
  pc0: mat("pc-0"), pc1: mat("pc-1"), pc2: mat("pc-2"), badgeInk: a("badge2", "data-noir-text"), badgeColor: getComputedStyle(g("badge2")).color
});
