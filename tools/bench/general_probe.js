// Gates for fixtures/general-classes.html (black theme, smart mode). Returns JSON {pass, fail:[...], detail}.
await new Promise(r => setTimeout(r, Number(window.__probeWaitMs || 2500)));
const $ = id => document.getElementById(id);
const timg = el => el && el.getAttribute("data-noir-timg");
const surf = el => el && el.getAttribute("data-noir-surface");
const lum = c => { const m = String(c).match(/[\d.]+/g); if (!m) return 0; const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(+m[0]) + 0.7152 * f(+m[1]) + 0.0722 * f(+m[2]); };
const alpha = c => { const m = String(c).match(/[\d.]+/g); return m && m.length > 3 ? +m[3] : 1; };
const BOX = new Set(["plate", "studio-gray", "light-pill", "white-mat", "neutral-pad"]);
const fail = [], detail = {};
const LIGHT_THEME = lum(getComputedStyle(document.body).backgroundColor || "rgb(0,0,0)") > 0.35 || lum(getComputedStyle(document.documentElement).backgroundColor) > 0.35;
function check(name, ok, info) { detail[name] = info; if (!ok) fail.push(name + " :: " + JSON.stringify(info)); }

// Spinners: never a box (plate/mat/lift) on anything that moves; invisible author boxes stay invisible.
for (const id of ["sp-img", "sp-gif", "sp-svg", "sp-js", "sp-waapi-img", "sp-anc-img", "sp-box-img", "sp-loader-img"]) {
  const v = timg($(id));
  check("spinner-nobox:" + id, !BOX.has(v), { timg: v });
}
const pageBg = getComputedStyle(document.body).backgroundColor;
const sepOf = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
if (!LIGHT_THEME) check("spinner-white-square-inverted:sp-gif", timg($("sp-gif")) === "invert", { timg: timg($("sp-gif")) });
for (const id of ["sp-ring", "sp-box", "sp-loader"]) {
  const cs = getComputedStyle($(id));
  check("spinner-no-visible-box:" + id, surf($(id)) !== "lift" && (alpha(cs.backgroundColor) < 0.05 || sepOf(cs.backgroundColor, pageBg) < 1.1), { bg: cs.backgroundColor, page: pageBg, surf: surf($(id)) });
}
// Transparent logos. Dark themes: the white backdrop flipped -> dark ink inverts, colourful marks get the author plate.
// Light themes: nothing flipped -> every logo keeps its pixels.
const expectInvert = LIGHT_THEME ? null : "invert";
for (const id of ["lg-dark", "lg-thin", "lg-square", "lg-accent"]) check("logo-ink:" + id, timg($(id)) === expectInvert, { timg: timg($(id)), expect: expectInvert });
{ // Inline SVG: legible either because Core recoloured its fills, or because enhance inverted dark ink.
  const f = getComputedStyle($("lg-svg").querySelector("path")).fill, t = timg($("lg-svg"));
  const shown = t === "invert" ? "rgb(" + String(f).match(/[\d.]+/g).slice(0, 3).map(v => 255 - v).join(",") + ")" : f;
  check("logo-legible:lg-svg (inline svg)", sepOf(shown, pageBg) >= 3, { timg: t, fill: f, shown, page: pageBg });
}
check("logo-colourful:lg-color", timg($("lg-color")) === (LIGHT_THEME ? null : "plate"), { timg: timg($("lg-color")) });
check("logo-own-plate-legible:lg-plated", LIGHT_THEME ? !timg($("lg-plated")) : !!timg($("lg-plated")), { timg: timg($("lg-plated")) });
check("logo-on-dark-band-untouched:lg-white", !timg($("lg-white")), { timg: timg($("lg-white")) });
// Sibling group: one verdict.
const g = [...document.querySelectorAll("img.g")].map(timg);
check("group-consistent", g.every(v => v === g[0]) && (LIGHT_THEME ? g[0] === null : !!g[0]), { verdicts: g });
// Text over media: author dark copy kept over the light photo; light scrim kept under its dark caption.
// Scrolled into view like a user would (the media model works on what is on screen).
document.getElementById("media").scrollIntoView({ block: "center" });
await new Promise(r => setTimeout(r, 1500));
const hc = getComputedStyle($("hero-copy")).color;
check("over-media-copy-dark", lum(hc) < 0.1, { color: hc });
const hs = getComputedStyle($("hero-scrim"));
check("over-media-scrim-light", lum(hs.backgroundColor) > 0.5 && lum(hs.color) < 0.1, { bg: hs.backgroundColor, color: hs.color });
// A white logo over a sibling photo (card art) keeps its pixels: the photo, not the card's placeholder grey, is behind it.
check("logo-over-sibling-media-untouched:vcard-logo", !timg($("vcard-logo")), { timg: timg($("vcard-logo")) });
// Author colour that inherits through an invalid var() (Bootstrap --bs-heading-color: inherit): light copy stays light.
const hi = getComputedStyle($("hero-inherit")).color;
check("over-media-inherited-light", lum(hi) > 0.5, { color: hi });
// Surfaces: author-distinct chips / dots keep a visible separation from the page.
const page = pageBg;
const sep = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const chipBg = getComputedStyle($("chip1")).backgroundColor, dotBg = getComputedStyle($("dot2")).backgroundColor;
check("surface-chip-separated", sep(chipBg, page) >= 1.15, { chip: chipBg, page, sep: sep(chipBg, page).toFixed(2) });
check("surface-dot-separated", sep(dotBg, page) >= 1.15, { dot: dotBg, page, sep: sep(dotBg, page).toFixed(2) });
// Text floor: muted caption at least as legible as the author made it (2.6:1 on the card).
const mc = getComputedStyle($("muted")).color, cb = getComputedStyle($("card")).backgroundColor;
check("floor-muted", sep(mc, cb) >= 2.5, { color: mc, card: cb, ratio: sep(mc, cb).toFixed(2) });
// Fixed overlay in a collapsed wrapper far below the fold: planned (author-distinct button keeps its separation).
if (!LIGHT_THEME) {
  const fb = getComputedStyle($("fixed-btn")).backgroundColor, fbn = getComputedStyle($("fixed-banner")).backgroundColor;
  check("fixed-in-collapsed-wrapper-separated", sep(fb, fbn) >= 1.15, { btn: fb, banner: fbn, sep: sep(fb, fbn).toFixed(2) });
}
return JSON.stringify({ pass: fail.length === 0, failCount: fail.length, fail, detail });
