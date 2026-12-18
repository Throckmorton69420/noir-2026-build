// Legibility probe (page world). Returns JSON: one record per visible text-bearing element with the WCAG
// contrast of its composited foreground against the background actually painted beneath it.
// Used by test_webkit.swift's legibility-invariant gate (with vs. without Noir, same page, same settings).
const cv = document.createElement("canvas"); cv.width = cv.height = 1;
const cx = cv.getContext("2d", { willReadFrequently: true });
const colorCache = new Map();
function parse(s) {
  if (!s || s === "transparent" || s === "none") return [0, 0, 0, 0];
  if (colorCache.has(s)) return colorCache.get(s);
  cx.clearRect(0, 0, 1, 1); cx.fillStyle = "rgba(0,0,0,0)"; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1);
  const d = cx.getImageData(0, 0, 1, 1).data; const r = [d[0], d[1], d[2], d[3] / 255];
  colorCache.set(s, r); return r;
}
const blend = (f, b) => [f[0] * f[3] + b[0] * (1 - f[3]), f[1] * f[3] + b[1] * (1 - f[3]), f[2] * f[3] + b[2] * (1 - f[3]), 1];
const lin = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const COLOR_FN = /(?:rgba?|hsla?|color|oklch|oklab|lab|lch)\([^()]*\)|#[0-9a-f]{3,8}\b/gi;

// Paint layers of one element, top-most first: background-image (gradient stops) above background-color.
function layersOf(el) {
  const cs = getComputedStyle(el);
  const out = [];
  const bi = cs.backgroundImage;
  if (bi && bi !== "none") {
    if (/url\(/i.test(bi)) return null;                       // raster background → unknown
    const stops = (bi.match(COLOR_FN) || []).map(parse);
    if (stops.length) out.push({ stops: stops });
  }
  const bg = parse(cs.backgroundColor);
  if (bg[3] > 0) out.push({ color: bg });
  return out;
}
const MEDIA = { IMG: 1, VIDEO: 1, CANVAS: 1, PICTURE: 1, IFRAME: 1, EMBED: 1, OBJECT: 1 };
function composite(layers, base) {
  let cands = [base];
  for (let i = layers.length - 1; i >= 0; i--) {
    const L = layers[i];
    if (L.color) cands = cands.map(c => blend(L.color, c));
    else { const next = []; for (const s of L.stops) for (const c of cands) next.push(blend(s, c)); cands = next.slice(0, 32); }
  }
  return cands;
}
function rootBase(doc) {
  const scheme = getComputedStyle(doc.documentElement).colorScheme || "";
  return /^dark|only dark/.test(scheme.trim()) ? [18, 18, 18, 1] : [255, 255, 255, 1];
}
// Background beneath `el`: walk the real paint stack at the text's centre (top document light DOM),
// otherwise the ancestor chain (shadow roots / frames). null = raster content beneath → excluded.
// elementsFromPoint() skips pointer-events:none elements, and decorative media frequently set it (device-frame
// mock-ups, hero images). Collect those once so text over them is classified "over-media" like any raster.
let peNoneMedia = null;
function coveredByInertMedia(x, y) {
  if (!peNoneMedia) {
    peNoneMedia = [];
    document.querySelectorAll("img, video, canvas, picture, svg image, iframe").forEach(m => {
      const c = getComputedStyle(m);
      if (c.pointerEvents !== "none" || c.display === "none" || c.visibility !== "visible" || parseFloat(c.opacity) === 0) return;
      const r = m.getBoundingClientRect();
      if (r.width > 1 && r.height > 1) peNoneMedia.push(r);
    });
  }
  return peNoneMedia.some(r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom);
}
function backgroundsFor(el, rect, doc) {
  const layers = [];
  let useStack = el.getRootNode() === document && doc === document && getComputedStyle(el).pointerEvents !== "none";
  if (useStack) {
    const px = rect.left + Math.min(rect.width / 2, 12), py = rect.top + rect.height / 2;
    if (coveredByInertMedia(px, py)) return null;
    const stack = document.elementsFromPoint(px, py);
    // The text's own element must be hit at its own point. If only an ANCESTOR is there, the text is clipped
    // (overflow:hidden carousel slide, scrolled-out panel) or covered — not visible, so not measurable.
    let i = stack.indexOf(el);
    if (i === -1) return { hidden: true };
    for (; i < stack.length; i++) {
      const it = stack[i];
      if (MEDIA[it.tagName] || it.namespaceURI === "http://www.w3.org/2000/svg" && it.tagName.toLowerCase() === "image") return null;
      // A painted SVG shape under the text (a badge / blob the copy sits on) is media too: the DOM can't composite
      // its fills (filters, shadow roots); such copy is graded by rendered pixels (pixels/* gates). Hit hosts are
      // looked into (elementsFromPoint stops at a shadow host).
      // (HTML copy only: an SVG <text> composites over its own chart's shapes like any layer.)
      if (it !== el && !it.contains(el) && it.namespaceURI === "http://www.w3.org/2000/svg" &&
          el.namespaceURI !== "http://www.w3.org/2000/svg") return null;
      if (it !== el && !it.contains(el) && it.shadowRoot && it.shadowRoot.elementsFromPoint &&
          it.shadowRoot.elementsFromPoint(px, py).some(s => s.namespaceURI === "http://www.w3.org/2000/svg" || MEDIA[s.tagName])) return null;
      const ls = layersOf(it); if (ls === null) return null;
      layers.push(...ls);
      if (ls.some(l => l.color && l.color[3] >= 0.999)) break;
    }
    return { cands: composite(layers, rootBase(document)) };
  }
  // Not hit-testable (pointer-events:none): the ancestor chain can't see a sibling raster painted beneath
  // (device-frame mock-ups), so text over any inert media is over-media → excluded, as in the stack path.
  if (el.getRootNode() === document && doc === document) {
    const px = rect.left + Math.min(rect.width / 2, 12), py = rect.top + rect.height / 2;
    if (coveredByInertMedia(px, py)) return null;
  }
  let n = el, d = doc;
  while (n) {
    if (n.nodeType === 1) {
      if (n !== el && MEDIA[n.tagName]) return null;
      const ls = layersOf(n); if (ls === null) return null;
      layers.push(...ls);
      if (ls.some(l => l.color && l.color[3] >= 0.999)) return { cands: composite(layers, [255, 255, 255, 1]) };
    }
    if (n.parentElement) n = n.parentElement;
    else if (n.parentNode && n.parentNode.host) n = n.parentNode.host;
    else { const fe = d.defaultView && d.defaultView.frameElement; if (fe) { n = fe; d = fe.ownerDocument; } else n = null; }
  }
  return { cands: composite(layers, rootBase(doc)) };
}
function opacityChain(el) {
  let o = 1, n = el;
  while (n && n.nodeType === 1) { const v = parseFloat(getComputedStyle(n).opacity); if (!isNaN(v)) o *= v; n = n.parentElement || (n.parentNode && n.parentNode.host) || null; }
  return o;
}
function keyOf(el, prefix) {
  const parts = []; let n = el;
  while (n && n.nodeType === 1) {
    const t = n.localName; let i = 1, s = n.previousElementSibling;
    while (s) { if (s.localName === t) i++; s = s.previousElementSibling; }
    parts.push(t + "[" + i + "]");
    if (n.parentElement) n = n.parentElement; else if (n.parentNode && n.parentNode.host) { parts.push("#sr"); n = n.parentNode.host; } else n = null;
  }
  return prefix + parts.reverse().join("/");
}
const records = []; const seen = new Set();
function consider(el, doc, prefix, textOverride) {
  if (seen.has(el) || records.length > 2500) return; seen.add(el);
  const tag = el.tagName;
  if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TITLE" || tag === "OPTION") return;
  const cs = getComputedStyle(el);
  const rects = el.getClientRects();
  const rect = rects.length ? rects[0] : el.getBoundingClientRect();     // first line box (wrapped inline text)
  const rec = { k: keyOf(el, prefix), t: (textOverride || el.textContent || "").trim().slice(0, 40) };
  if (cs.display === "none" || cs.visibility !== "visible" || rect.width < 1 || rect.height < 1) return;
  const op = opacityChain(el);
  if (op < 0.1) return;
  const isSvgText = el.namespaceURI === "http://www.w3.org/2000/svg";
  const bgClip = (cs.webkitBackgroundClip || cs.backgroundClip || "").indexOf("text") !== -1;
  if (bgClip) { rec.skip = "clip-text"; records.push(rec); return; }
  const tf = cs.webkitTextFillColor;
  let fg = parse(isSvgText ? cs.fill : (tf && parse(tf)[3] > 0 ? tf : cs.color));
  if (fg[3] * op < 0.1) return;                                   // transparent by design
  fg = [fg[0], fg[1], fg[2], fg[3] * op];
  const B = backgroundsFor(el, rect, doc);
  if (B && B.hidden) return;
  if (!B) {
    // r11: keep the first line box and the text colour so the comparator can judge over-media text from the
    // screenshot pixels (top document only: a frame's rects are relative to the frame).
    rec.skip = "over-media";
    if (!prefix) {
      // the glyph box (union of the element's own text-node line boxes), not the element box: a flex label filling a
      // 170 px badge would otherwise sample the page around the badge
      let gb = null;
      try {
        const rg = doc.createRange();
        for (let c = el.firstChild, i = 0; c && i < 30; c = c.nextSibling, i++) {
          if (c.nodeType !== 3 || !/\S/.test(c.nodeValue)) continue;
          rg.selectNodeContents(c); const q = rg.getBoundingClientRect();
          if (q.width < 1 || q.height < 1) continue;
          gb = gb ? { l: Math.min(gb.l, q.left), t: Math.min(gb.t, q.top), r: Math.max(gb.r, q.right), b: Math.max(gb.b, q.bottom) } : { l: q.left, t: q.top, r: q.right, b: q.bottom };
        }
      } catch (_) {}
      if (!gb) gb = { l: rect.left, t: rect.top, r: rect.right, b: rect.bottom };
      rec.x = Math.round(gb.l); rec.y = Math.round(gb.t); rec.w = Math.round(gb.r - gb.l); rec.h = Math.round(gb.b - gb.t); rec.fg = cs.color;
    }
    const fs0 = parseFloat(cs.fontSize) || 16, fw0 = parseInt(cs.fontWeight, 10) || 400;
    rec.L = (fs0 >= 24 || (fs0 >= 18.66 && fw0 >= 700)) ? 1 : 0;
    records.push(rec); return;
  }
  let worst = 99;
  for (const b of B.cands) worst = Math.min(worst, ratio(blend(fg, b), b));
  const fs = parseFloat(cs.fontSize) || 16, fw = parseInt(cs.fontWeight, 10) || 400;
  rec.r = +worst.toFixed(2); rec.L = (fs >= 24 || (fs >= 18.66 && fw >= 700)) ? 1 : 0;
  rec.fg = cs.color; rec.bg = B.cands.length === 1 ? "rgb(" + B.cands[0].slice(0, 3).map(Math.round).join(",") + ")" : B.cands.length + " stops";
  records.push(rec);
}
function scanRoot(root, doc, prefix) {
  const w = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) if (n.nodeValue && n.nodeValue.trim() && n.parentElement) consider(n.parentElement, doc, prefix);
  root.querySelectorAll("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select").forEach(f => { if (f.value) consider(f, doc, prefix, f.value); });
  root.querySelectorAll("*").forEach(e => { if (e.shadowRoot) scanRoot(e.shadowRoot, doc, prefix + keyOf(e, "") + "/#sr/"); });
}
scanRoot(document, document, "");
(window.__fixtureClosedRoots || (window.__noirTortureRefs ? [window.__noirTortureRefs.closedRoot] : [])).forEach((r, i) => scanRoot(r, document, "closed" + i + "/"));
// A zero-size frame paints nothing (its text is invisible, and frame.js defers Core there until it is shown), so it
// is not judged; a frame shown later is judged then (r14-frames-reveal).
document.querySelectorAll("iframe").forEach((f, i) => { try { if (!(f.clientWidth > 0 && f.clientHeight > 0)) return; if (f.contentDocument && f.contentDocument.body) scanRoot(f.contentDocument.body, f.contentDocument, "frame" + i + "/"); } catch (_) {} });
return JSON.stringify({ n: records.length, recs: records });
