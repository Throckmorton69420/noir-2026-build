/* Noir Enhance v4 — lazy geometry / pixel / motion engine (2026.3.2-r66).
 * Core Noir owns every colour (and, Patch 19, exposes the author's originals as --noir-o-bg / --noir-o-fg).
 * This layer decides only what CSS cannot: text that Core left below min(author contrast, WCAG AA), transparent
 * images whose backdrop flipped light -> dark (pixels decide invert vs. author plate, one verdict per visual group),
 * nothing boxed behind anything that moves, author-distinct surfaces Core flattened, and text over media.
 * Work is region-based: the DOM is split into <= 300-element regions observed by IntersectionObserver; only regions
 * within one viewport are planned, reads run right after a paint (<= 2.8 ms slices), writes land at slice end.
 * Offline, zero telemetry in release, zero hostname branching, zero CORS re-fetches, one shared 64x32 canvas.
 */
(function noirEnhanceBootstrap() {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.__noirSkipDocument === "pdf" || window.__noirSkipDocument === "svg") return;
  if (window.__noirEnhanceLoaded) return;
  window.__noirEnhanceLoaded = true;

  // Passive, 100% offline, zero-telemetry diagnostic ring buffer (r21).
  var DIAG_MAX = 450, DIAG_DEDUP_MS = 500, DIAG_DEDUP_MAX = 200;
  var diagEnabled = true;
  var diagBuf = [];
  var diagDedup = new Map();
  var diagRestyleBurst = 0, diagRestyleLastLog = 0;
  function diagAbsorbPrepaint() {
    try {
      var pre = window.__noirDiagBuf;
      if (!Array.isArray(pre) || !pre.length) return;
      for (var i = 0; i < pre.length; i++) diagPushRaw(pre[i]);
      pre.length = 0;
    } catch (_) {}
  }
  // r35: one shared log. Every entry also goes to the background's store (browser storage, shared by all tabs and kept
  // after a tab closes), in batches and at once when the page is hidden or left. r21-r34 kept each tab's ring buffer in
  // the page and the background only asked the tabs that answered at export time, so each tab reported its own count,
  // suspended tabs and closed tabs were missing, and two exports a minute apart held different entries. The id lets the
  // background drop an entry it already holds when it also pulls the page's buffer at export time.
  var DIAG_PID = (function () { try { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); } catch (_) { return "p"; } })();
  var diagSeq = 0, diagOutbox = [], diagFlushTimer = 0, DIAG_OUTBOX_MAX = 300;
  function diagFrameTag() { try { return window !== window.top ? "sub" : "top"; } catch (_) { return "sub"; } }
  function diagFlush() {
    if (diagFlushTimer) { clearTimeout(diagFlushTimer); diagFlushTimer = 0; }
    diagAbsorbPrepaint();
    if (!diagOutbox.length) return;
    try {
      var hasWebExt = typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function";
      // r37: macOS Safari runs the Safari App Extension (no background page, no chrome.runtime): its native store
      // (tools/mac/NoirDiagStore.m, one file in the app group container for every tab) takes the batch instead.
      var hasAppExt = !hasWebExt && typeof safari !== "undefined" && safari && safari.extension && typeof safari.extension.dispatchMessage === "function";
      if (!hasWebExt && !hasAppExt) { diagOutbox.length = 0; return; }
      var batch = diagOutbox.splice(0, diagOutbox.length), host = "", url = "";
      try { host = String(location.hostname || ""); url = diagBareUrl(String(location.href)); } catch (_) {}
      if (hasAppExt) { safari.extension.dispatchMessage("noirDiagPushBatch", { host: host, url: url, frame: diagFrameTag(), entries: JSON.stringify(batch) }); return; }
      chrome.runtime.sendMessage({ destination: "noirDiag", type: "noirDiagPushBatch", host: host, url: url, frame: diagFrameTag(), entries: batch }, function () { void (chrome.runtime && chrome.runtime.lastError); });
    } catch (_) { diagOutbox.length = 0; }
  }
  function diagQueue(entry) {
    diagOutbox.push(entry);
    if (diagOutbox.length > DIAG_OUTBOX_MAX) diagOutbox.splice(0, diagOutbox.length - DIAG_OUTBOX_MAX);
    if (!diagFlushTimer) diagFlushTimer = setTimeout(diagFlush, 1500);
  }
  try {
    window.addEventListener("pagehide", diagFlush, { passive: true });
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") diagFlush(); }, { passive: true });
  } catch (_) {}
  function diagPushRaw(entry) {
    if (!diagEnabled || !entry) return;
    if (!entry.id) entry.id = DIAG_PID + ":" + (diagSeq++);
    diagBuf.push(entry);
    if (diagBuf.length > DIAG_MAX) diagBuf.splice(0, diagBuf.length - DIAG_MAX);
    diagQueue(entry);
  }
  function diagSel(el) {
    if (!el || el.nodeType !== 1) return "";
    try {
      var s = String(el.tagName || "").toLowerCase();
      if (el.id) s += "#" + String(el.id).slice(0, 24);
      var cn = typeof el.className === "string" ? el.className.trim() : "";
      if (cn) {
        var parts = cn.split(/\s+/).slice(0, 2);
        for (var i = 0; i < parts.length; i++) s += "." + parts[i].slice(0, 24);
      }
      return s.slice(0, 72);
    } catch (_) { return ""; }
  }
  function diagSrcTail(el) {
    if (!el || el.nodeType !== 1) return "";
    try {
      var raw = el.currentSrc || (el.getAttribute && el.getAttribute("src")) || "";
      if (!raw || raw.indexOf("data:") === 0) return "";
      var noq = String(raw).split("?")[0].split("#")[0];
      var slash = noq.lastIndexOf("/");
      var tail = slash >= 0 ? noq.slice(slash + 1) : noq;
      return tail.slice(0, 40);
    } catch (_) { return ""; }
  }
  function diagRecord(kind, data, dedupKey) {
    if (!diagEnabled) return;
    try {
      var t = Date.now();
      if (dedupKey) {
        var prev = diagDedup.get(dedupKey);
        if (prev && t - prev < DIAG_DEDUP_MS) return;
        if (diagDedup.size >= DIAG_DEDUP_MAX) {
          var firstKey = diagDedup.keys().next().value;
          if (firstKey !== undefined) diagDedup.delete(firstKey);
        }
        diagDedup.set(dedupKey, t);
      }
      var sy = 0;
      try { sy = Math.round(window.scrollY || window.pageYOffset || 0); } catch (_) {}
      diagPushRaw({ t: t, src: "enhance", k: kind, g: gen, y: sy, d: data || null });
    } catch (_) {}
  }
  function diagSnapshot(reason) {
    if (!diagEnabled) return;
    try {
      var cs = window.__noirCoreState || null;
      var root = document.documentElement;
      var host = "";
      try { host = String(location.hostname || ""); } catch (_) {}
      var pt = "other";
      try { pt = pageIsProduct(document) ? "pdp" : (location.pathname && /collection|categor|search|shop/i.test(location.pathname) ? "grid" : "page"); } catch (_) {}
      var imf = "";
      try { imf = (root && themeVars) ? String(getComputedStyle(root).getPropertyValue("--noir-img-filter") || "").trim() : ""; } catch (_) {}
      diagRecord("snapshot", {
        reason: reason || "init",
        host: host,
        pageType: pt,
        isSubframe: IS_SUBFRAME,
        vp: (window.innerWidth || 0) + "x" + (window.innerHeight || 0),
        coreActive: cs ? !!cs.active : null,
        nativeDark: root ? root.getAttribute("data-noir-native-dark") === "1" : false,
        themeBg: themeVars ? themeVars.bg : null,
        themeText: themeVars ? themeVars.text : null,
        isLightTheme: themeVars ? !!themeVars.isLightTheme : null,
        isTrueBlack: themeVars ? !!themeVars.isTrueBlack : null,
        fromFallback: themeVars ? !!themeVars.fromFallback : false,
        imageFilter: imf || null,
        activeMode: getActiveTransparentMode(),
        defaultMode: prefs.defaultMode,
        antiSmear: !!prefs.antiSmear,
        hdrLimit: prefs.hdrLimit !== false
      }, "snap:" + (reason || "init"));
    } catch (_) {}
  }
  // r33: a page address in a diagnostic export is origin + path for http(s) pages and the scheme alone for anything else.
  // r31/r32 exported location.origin + pathname, which for file: pages is "null" + the local path (with the user's home
  // folder) and for data: / blob: pages the payload itself.
  function diagBareUrl(u) {
    if (!u) return "";
    var s = String(u), m = /^([a-z][a-z0-9+.-]*):/i.exec(s);
    if (!m) return "";
    var sch = m[1].toLowerCase();
    if (sch !== "http" && sch !== "https") return sch + ":";
    // r58: the path keeps its words, not its tokens: a segment that looks like an id, a token or an address (long,
    // letters mixed with digits outside a word slug, hex, an @) is replaced by an ellipsis. A sign-in page carried a
    // session token in its path, and the log kept it.
    var scrub = function (p) { return String(p || "").split("/").map(function (g) { var d; try { d = decodeURIComponent(g); } catch (_) { d = g; } return (/@/.test(d) || d.length >= 40 || (d.length >= 16 && (/^[0-9a-f-]+$/i.test(d) || (/[0-9]/.test(d) && /[A-Za-z]/.test(d) && !/^[a-z0-9]+(?:[-_.][a-z0-9]+)+$/.test(d))))) ? "\u2026" : g; }).join("/"); };
    try { var x = new URL(s); return x.origin + scrub(x.pathname); } catch (_) {}
    var b = s.split(/[?#]/)[0].replace(/^(https?:\/\/)[^\/@]*@/i, "$1"), m2 = /^(https?:\/\/[^\/]*)(.*)$/i.exec(b);
    return m2 ? m2[1] + scrub(m2[2]) : b;
  }
  function diagExportPayload() {
    diagAbsorbPrepaint();
    var host = "";
    try { host = String(location.hostname || ""); } catch (_) {}
    return {
      version: "2026.3.2-r66",
      exportedAt: new Date().toISOString(),
      enabled: diagEnabled,
      host: host,
      url: diagBareUrl((function () { try { return String(location.href); } catch (_) { return ""; } })()),
      ua: (function () { try { return String(navigator.userAgent || "").slice(0, 140); } catch (_) { return ""; } })(),
      count: diagBuf.length,
      max: DIAG_MAX,
      entries: diagBuf.slice()
    };
  }
  // r38: the macOS popup's fallback when the extension's native store is not loaded. The popup asks every open tab
  // (sendMessageToAllContentScripts) for its in-page log and merges the answers; the active tab can also save the merged
  // file through the page, since the popup itself cannot download. Answers go back with sendMessageToPopup.
  function diagAppExtReply(o) {
    try { safari.extension.dispatchMessage("sendMessageToPopup", Object.assign({ destination: "noirDiagPopup" }, o)); } catch (_) {}
  }
  function diagAppExtCommand(msg) {
    var req = String(msg.reqId || "").slice(0, 40), top = diagFrameTag() === "top";
    if (msg.type === "noirDiagCollect") {
      var pl = diagExportPayload();
      diagAppExtReply({ type: "noirDiagCollected", reqId: req, frame: diagFrameTag(), payload: JSON.stringify(pl) });
    } else if (msg.type === "noirDiagClear") {
      diagBuf.length = 0; diagOutbox.length = 0; diagDedup.clear();
      try { if (Array.isArray(window.__noirDiagBuf)) window.__noirDiagBuf.length = 0; } catch (_) {}
    } else if (msg.type === "noirDiagSetEnabled") {
      diagEnabled = !!msg.enabled; if (!diagEnabled) diagOutbox.length = 0;
    } else if (msg.type === "noirDiagSaveFile" && top && typeof msg.text === "string") {
      var ok = false, err = "";
      try {
        var name = String(msg.name || "noir-diag.json").replace(/[^a-z0-9._-]+/gi, "_").slice(0, 80);
        var url = URL.createObjectURL(new Blob([msg.text], { type: "application/json" }));
        var a = document.createElement("a");
        a.href = url; a.download = name; a.style.display = "none";
        (document.body || document.documentElement).appendChild(a);
        a.click();
        setTimeout(function () { try { a.remove(); URL.revokeObjectURL(url); } catch (_) {} }, 4000);
        ok = true;
      } catch (e) { err = String((e && e.message) || e).slice(0, 80); }
      diagAppExtReply({ type: "noirDiagSaved", reqId: req, ok: ok, error: err, host: (function () { try { return String(location.hostname || ""); } catch (_) { return ""; } })() });
    }
  }
  diagAbsorbPrepaint();
  // r35: from here on prepaint's entries come straight in (and so reach the shared store); before, the ones prepaint
  // logged after this point (core-state, veil-removed) waited in its own buffer until an export pulled them.
  try {
    window.__noirDiagPush = function (kind, data) {
      try { diagPushRaw({ t: Date.now(), src: "prepaint", k: String(kind || "event"), d: data || null }); } catch (_) {}
    };
  } catch (_) {}
  try { diagRecord("lifecycle", { ev: "enhance-boot", rs: String(document.readyState || ""), hasCore: !!(window.__noirCoreState && window.__noirCoreState.active) }, "boot"); } catch (_) {}
  var STYLE_ATTR = "data-noir-enhance";
  // Every attribute this engine writes (teardown removes exactly these). Bridge-owned tags (data-noir-surface="card",
  // data-noir-text="base" in closed roots, data-noir-canvas-*) are cleaned by the bridge itself.
  var DATA_ATTRS = ["data-noir-fg", "data-noir-timg", "data-noir-deep-css", "data-noir-qr", "data-noir-swatch", "data-noir-surface", "data-noir-scrim", "data-noir-ink"];
  var INLINE_PROPS = ["--noir-enh-fg", "--noir-enh-bg", "--noir-enh-ink-b", "--noir-enh-ink-a", "--noir-enh-bd", "--noir-enh-bd-b", "--noir-enh-bd-a", "--noir-enh-bi", "--noir-enh-fill", "--noir-enh-bi-b", "--noir-enh-bi-a"];

  var VALID_MODES = ["smart", "studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original"];
  var LEGACY_MAP = { muted: "studio-gray", light: "light-pill", off: "original" };

  // Subtrees whose colours are owned by an app/renderer (editors, maths, maps, captchas, payment fields).
  // Maths (KaTeX / MathJax / MathML) is plain inherited text: floored like any copy, its glyph SVGs left to Core.
  var MATH_SELECTOR = ".katex, mjx-container, math";
  var SKIP_SUBTREE_SELECTOR = ".cm-editor, .monaco-editor, .ace_editor, .CodeMirror, .xterm, .shiki, " +
    '[class*="captcha" i], [id*="captcha" i], [class*="turnstile" i], .g-recaptcha, .h-captcha, [class*="StripeElement" i], ' +
    "flt-glass-pane, flutter-view, [data-flutter-view], .gm-style, .mapboxgl-map, .leaflet-container, .ol-viewport";
  var SWATCH_SELECTOR = '[class*="swatch" i], [class*="color-option" i], [class*="color_option" i], [class*="colorpicker" i], [data-color]';
  // Whole tokens only: "2fa" / "totp" also occur inside hex content hashes in image URLs.
  var QR_PATTERN = /qr[-_\s]?code|(?:^|[^a-z0-9])(?:qr|2fa|totp|mfa)(?:$|[^a-z0-9])|barcode|authenticator|datamatrix/i;
  var MOTION_HINT_RE = /(?:^|[^a-z])(spin|spinner|loader|loading|throbber|busy|progress-circular|rotat)/i;

  // Hard 120Hz ProMotion budgets.
  var CHUNK_BUDGET_MS = 2.8;
  var REGION_MAX = 300;               // elements per IO-observed region
  // r48: 40 roots (r20) is a fraction of what a component-built page has (Reddit's and Etsy's every control is a web
  // component): from root 41 on, copy was planned through its slot with no Noir sheet in its root (the attribute was
  // written and nothing showed: Etsy's "Get inspired", Reddit's search bar, r47 Safari run). Identical <style> text in many
  // shadow roots is parsed once by WebKit (its inline sheet cache), so the cap only bounds observers and walking.
  var MAX_SHADOW_ROOTS = 600;
  var COLOR_CACHE_MAX = 2000;
  var IMG_CACHE_MAX = 500;
  var SKIP_TAGS = {
    SCRIPT: 1, STYLE: 1, LINK: 1, META: 1, HEAD: 1, TITLE: 1, NOSCRIPT: 1, BR: 1, WBR: 1, TEMPLATE: 1, SOURCE: 1,
    TRACK: 1, PARAM: 1, COL: 1, COLGROUP: 1, OPTION: 1, OPTGROUP: 1, SLOT: 1, IFRAME: 1, OBJECT: 1, EMBED: 1
  };

  var MIN_WCAG_NORMAL = 4.5;
  var MIN_WCAG_LARGE = 3.0;
  // OS "Increase Contrast" (Safari: prefers-contrast: more) raises the floor to WCAG AAA.
  var prefersMoreContrast = false;
  try {
    var pcMql = window.matchMedia ? window.matchMedia("(prefers-contrast: more)") : null;
    prefersMoreContrast = !!(pcMql && pcMql.matches);
    if (pcMql) {
      var onPc = function () { prefersMoreContrast = !!pcMql.matches; if (active) restyled(true); };
      if (pcMql.addEventListener) pcMql.addEventListener("change", onPc); else if (pcMql.addListener) pcMql.addListener(onPc);
    }
  } catch (_) {}

  var PREFS_KEY = "noirCutoutPrefsV1";
  var prefs = { defaultMode: "smart", perSite: {}, antiSmear: false, hdrLimit: true };
  function normalizeHost(h) { return String(h || "").toLowerCase().replace(/^www\./, ""); }
  function normalizeMode(m, fallback) {
    if (VALID_MODES.indexOf(m) !== -1) return m;
    if (LEGACY_MAP[m]) return LEGACY_MAP[m];
    return fallback || "smart";
  }
  function normalizePrefs(p) {
    if (!p || typeof p !== "object") return prefs;
    var ps = {};
    if (p.perSite && typeof p.perSite === "object") {
      Object.keys(p.perSite).forEach(function (k) {
        var v = normalizeMode(p.perSite[k], ""), nk = normalizeHost(k);
        if (v && nk) ps[nk] = v;
      });
    }
    return { defaultMode: normalizeMode(p.defaultMode, "smart"), perSite: ps, antiSmear: !!p.antiSmear, hdrLimit: p.hdrLimit !== false };
  }
  // Per-site preference lookup keyed by the user's own saved host (a stored setting, not site-specific behaviour).
  function getActiveTransparentMode() {
    var host = "";
    try { host = normalizeHost(window.location && window.location.hostname); } catch (_) {}
    return normalizeMode((host && prefs.perSite && prefs.perSite[host]) || prefs.defaultMode || "smart", "smart");
  }

  var imageUrlCache = new Map();   // decoded-src -> pixel stats (bounded)

  

  var colorCache = new Map();
  function cacheColorGet(k) {
    if (!colorCache.has(k)) return undefined;
    var v = colorCache.get(k);
    colorCache.delete(k);
    colorCache.set(k, v);
    return v;
  }
  function cacheColorSet(k, v) {
    if (colorCache.size >= COLOR_CACHE_MAX) {
      var oldest = colorCache.keys().next().value;
      if (oldest !== undefined) colorCache.delete(oldest);
    }
    colorCache.set(k, v);
  }
  function cacheImgSet(k, v) {
    if (imageUrlCache.size >= IMG_CACHE_MAX) {
      var oldest = imageUrlCache.keys().next().value;
      if (oldest !== undefined) imageUrlCache.delete(oldest);
    }
    imageUrlCache.set(k, v);
  }

  // --- Perceptual Color Science: sRGB <-> OKLab <-> OKLCH + CIE Lab/LCH + WCAG 2.1 ---
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function linearToSrgb(c) { return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055; }
  function srgbToLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }

  function oklabToRgb(L, a, b, alpha) {
    var l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    var m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    var s_ = L - 0.0894841775 * a - 1.2914855480 * b;
    var l = l_ * l_ * l_, m = m_ * m_ * m_, s = s_ * s_ * s_;
    var lr = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    var lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    var lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;
    return {
      r: Math.round(clamp01(linearToSrgb(clamp01(lr))) * 255),
      g: Math.round(clamp01(linearToSrgb(clamp01(lg))) * 255),
      b: Math.round(clamp01(linearToSrgb(clamp01(lb))) * 255),
      a: clamp01(alpha === undefined ? 1 : alpha)
    };
  }

  function rgbToOklch(r, g, b) {
    var lr = srgbToLinear(r / 255), lg = srgbToLinear(g / 255), lb = srgbToLinear(b / 255);
    var l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
    var m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
    var s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
    var L = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
    var a = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
    var bk = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
    var C = Math.sqrt(a * a + bk * bk);
    var H = Math.atan2(bk, a) * (180 / Math.PI);
    if (H < 0) H += 360;
    return { L: clamp01(L), C: C, H: H };
  }

  function oklchToRgb(L, C, H, alpha) {
    var rad = H * (Math.PI / 180);
    return oklabToRgb(L, C * Math.cos(rad), C * Math.sin(rad), alpha);
  }

  function labToRgb(L, a, b, alpha) {
    var fy = (L + 16) / 116, fx = a / 500 + fy, fz = fy - b / 200;
    var eps = 216 / 24389, kap = 24389 / 27;
    var xr = (fx * fx * fx > eps) ? fx * fx * fx : (116 * fx - 16) / kap;
    var yr = (L > kap * eps) ? Math.pow((L + 16) / 116, 3) : L / kap;
    var zr = (fz * fz * fz > eps) ? fz * fz * fz : (116 * fz - 16) / kap;
    var X50 = xr * 0.96422, Y50 = yr, Z50 = zr * 0.82521;
    var X65 =  0.9555766 * X50 - 0.0230393 * Y50 + 0.0631636 * Z50;
    var Y65 = -0.0282895 * X50 + 1.0099416 * Y50 + 0.0210077 * Z50;
    var Z65 =  0.0122982 * X50 - 0.0204830 * Y50 + 1.3299098 * Z50;
    var lr =  3.2404542 * X65 - 1.5371385 * Y65 - 0.4985314 * Z65;
    var lg = -0.9692660 * X65 + 1.8760108 * Y65 + 0.0415560 * Z65;
    var lb =  0.0556434 * X65 - 0.2040259 * Y65 + 1.0572252 * Z65;
    return {
      r: Math.round(clamp01(linearToSrgb(clamp01(lr))) * 255),
      g: Math.round(clamp01(linearToSrgb(clamp01(lg))) * 255),
      b: Math.round(clamp01(linearToSrgb(clamp01(lb))) * 255),
      a: clamp01(alpha === undefined ? 1 : alpha)
    };
  }

  function splitTopLevelCommas(str) {
    var parts = [], depth = 0, start = 0;
    for (var i = 0; i < str.length; i++) {
      var ch = str[i];
      if (ch === "(") depth++;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      else if (ch === "," && depth === 0) { parts.push(str.slice(start, i).trim()); start = i + 1; }
    }
    parts.push(str.slice(start).trim());
    return parts;
  }

  function parseAngleDeg(val, unit) {
    var n = parseFloat(val);
    if (unit === "rad") return n * (180 / Math.PI);
    if (unit === "turn") return n * 360;
    if (unit === "grad") return n * 0.9;
    return n;
  }

  function hslToRgb(h, s, l, a) {
    var r, g, b;
    if (s === 0) { r = g = b = l; } else {
      var hue2rgb = function (p, q, t) {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
      };
      var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      var p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    return { r: Math.round(clamp01(r) * 255), g: Math.round(clamp01(g) * 255), b: Math.round(clamp01(b) * 255), a: clamp01(a === undefined ? 1 : a) };
  }

  var NAMED_COLORS = null;
  function namedColor(n) {
    if (!NAMED_COLORS) {
      NAMED_COLORS = {};
      var t = "aliceblue f0f8ff antiquewhite faebd7 aqua 00ffff aquamarine 7fffd4 azure f0ffff beige f5f5dc bisque ffe4c4 black 000000 blanchedalmond ffebcd blue 0000ff blueviolet 8a2be2 brown a52a2a burlywood deb887 cadetblue 5f9ea0 chartreuse 7fff00 chocolate d2691e coral ff7f50 cornflowerblue 6495ed cornsilk fff8dc crimson dc143c cyan 00ffff darkblue 00008b darkcyan 008b8b darkgoldenrod b8860b darkgray a9a9a9 darkgreen 006400 darkgrey a9a9a9 darkkhaki bdb76b darkmagenta 8b008b darkolivegreen 556b2f darkorange ff8c00 darkorchid 9932cc darkred 8b0000 darksalmon e9967a darkseagreen 8fbc8f darkslateblue 483d8b darkslategray 2f4f4f darkslategrey 2f4f4f darkturquoise 00ced1 darkviolet 9400d3 deeppink ff1493 deepskyblue 00bfff dimgray 696969 dimgrey 696969 dodgerblue 1e90ff firebrick b22222 floralwhite fffaf0 forestgreen 228b22 fuchsia ff00ff gainsboro dcdcdc ghostwhite f8f8ff gold ffd700 goldenrod daa520 gray 808080 green 008000 greenyellow adff2f grey 808080 honeydew f0fff0 hotpink ff69b4 indianred cd5c5c indigo 4b0082 ivory fffff0 khaki f0e68c lavender e6e6fa lavenderblush fff0f5 lawngreen 7cfc00 lemonchiffon fffacd lightblue add8e6 lightcoral f08080 lightcyan e0ffff lightgoldenrodyellow fafad2 lightgray d3d3d3 lightgreen 90ee90 lightgrey d3d3d3 lightpink ffb6c1 lightsalmon ffa07a lightseagreen 20b2aa lightskyblue 87cefa lightslategray 778899 lightslategrey 778899 lightsteelblue b0c4de lightyellow ffffe0 lime 00ff00 limegreen 32cd32 linen faf0e6 magenta ff00ff maroon 800000 mediumaquamarine 66cdaa mediumblue 0000cd mediumorchid ba55d3 mediumpurple 9370db mediumseagreen 3cb371 mediumslateblue 7b68ee mediumspringgreen 00fa9a mediumturquoise 48d1cc mediumvioletred c71585 midnightblue 191970 mintcream f5fffa mistyrose ffe4e1 moccasin ffe4b5 navajowhite ffdead navy 000080 oldlace fdf5e6 olive 808000 olivedrab 6b8e23 orange ffa500 orangered ff4500 orchid da70d6 palegoldenrod eee8aa palegreen 98fb98 paleturquoise afeeee palevioletred db7093 papayawhip ffefd5 peachpuff ffdab9 peru cd853f pink ffc0cb plum dda0dd powderblue b0e0e6 purple 800080 rebeccapurple 663399 red ff0000 rosybrown bc8f8f royalblue 4169e1 saddlebrown 8b4513 salmon fa8072 sandybrown f4a460 seagreen 2e8b57 seashell fff5ee sienna a0522d silver c0c0c0 skyblue 87ceeb slateblue 6a5acd slategray 708090 slategrey 708090 snow fffafa springgreen 00ff7f steelblue 4682b4 tan d2b48c teal 008080 thistle d8bfd8 tomato ff6347 turquoise 40e0d0 violet ee82ee wheat f5deb3 white ffffff whitesmoke f5f5f5 yellow ffff00 yellowgreen 9acd32".split(" ");
      for (var i = 0; i + 1 < t.length; i += 2) NAMED_COLORS[t[i]] = t[i + 1];
    }
    return Object.prototype.hasOwnProperty.call(NAMED_COLORS, n) ? NAMED_COLORS[n] : null;
  }
  function parseColor(str, depth) {
    depth = depth || 0;
    if (depth > 2 || !str || typeof str !== "string") return null;
    var cached = cacheColorGet(str);
    if (cached !== undefined) return cached;

    var s = str.trim().toLowerCase();
    var res = null;

    if (s === "transparent" || s === "none") {
      res = { r: 0, g: 0, b: 0, a: 0 };
    } else if (/^[a-z]+$/.test(s) && namedColor(s)) {
      // r58: CSS named colours (fill="white" / fill="black" on SVG shapes: Stripe's Squarespace and WIX tiles), which the
      // author paints of inline SVGs use as often as hex.
      var nh = namedColor(s);
      res = { r: parseInt(nh.slice(0, 2), 16), g: parseInt(nh.slice(2, 4), 16), b: parseInt(nh.slice(4, 6), 16), a: 1 };
    } else if (s === "canvas" || s === "window" || s === "field" || s === "buttonface") {
      res = { r: 255, g: 255, b: 255, a: 1 };
    } else if (s === "canvastext" || s === "windowtext" || s === "fieldtext" || s === "buttontext") {
      res = { r: 17, g: 17, b: 17, a: 1 };
    } else {
      var m = s.match(/^rgba?\(\s*([\d.]+)(%?)\s*[,\s]\s*([\d.]+)(%?)\s*[,\s]\s*([\d.]+)(%?)(?:\s*[,\/]\s*([\d.]+)(%?))?\s*\)$/);
      if (m) {
        var r = parseFloat(m[1]) * (m[2] ? 2.55 : 1);
        var g = parseFloat(m[3]) * (m[4] ? 2.55 : 1);
        var b = parseFloat(m[5]) * (m[6] ? 2.55 : 1);
        var a = m[7] !== undefined ? parseFloat(m[7]) / (m[8] ? 100 : 1) : 1;
        res = { r: Math.round(clamp01(r / 255) * 255), g: Math.round(clamp01(g / 255) * 255), b: Math.round(clamp01(b / 255) * 255), a: clamp01(a) };
      }
      if (!res) {
        var hm = s.match(/^hsla?\(\s*([\d.eE+-]+)(deg|rad|turn|grad)?\s*[,\s]\s*([\d.]+)%\s*[,\s]\s*([\d.]+)%(?:\s*[,\/]\s*([\d.]+)(%?))?\s*\)$/);
        if (hm) {
          var hue = ((parseAngleDeg(hm[1], hm[2]) % 360) + 360) % 360;
          res = hslToRgb(hue / 360, clamp01(parseFloat(hm[3]) / 100), clamp01(parseFloat(hm[4]) / 100), hm[5] !== undefined ? parseFloat(hm[5]) / (hm[6] ? 100 : 1) : 1);
        }
      }
      if (!res) {
        var okm = s.match(/^oklch\(\s*([\d.eE+-]+)(%?)\s+([\d.eE+-]+)(%?)\s+([\d.eE+-]+|none)(deg|rad|turn|grad)?(?:\s*\/\s*([\d.eE+-]+)(%?))?\s*\)$/);
        if (okm) {
          var L = parseFloat(okm[1]) / (okm[2] ? 100 : 1);
          var C = parseFloat(okm[3]) * (okm[4] ? 0.004 : 1);
          var H = okm[5] === "none" ? 0 : parseAngleDeg(okm[5], okm[6]);
          res = oklchToRgb(clamp01(L), Math.max(0, C), H, okm[7] !== undefined ? parseFloat(okm[7]) / (okm[8] ? 100 : 1) : 1);
        }
      }
      if (!res) {
        var okab = s.match(/^oklab\(\s*([\d.eE+-]+)(%?)\s+([\d.eE+-]+)(%?)\s+([\d.eE+-]+)(%?)(?:\s*\/\s*([\d.eE+-]+)(%?))?\s*\)$/);
        if (okab) {
          res = oklabToRgb(clamp01(parseFloat(okab[1]) / (okab[2] ? 100 : 1)), parseFloat(okab[3]) * (okab[4] ? 0.004 : 1), parseFloat(okab[5]) * (okab[6] ? 0.004 : 1), okab[7] !== undefined ? parseFloat(okab[7]) / (okab[8] ? 100 : 1) : 1);
        }
      }
      if (!res) {
        var labm = s.match(/^lab\(\s*([\d.eE+-]+)(%?)\s+([\d.eE+-]+)(%?)\s+([\d.eE+-]+)(%?)(?:\s*\/\s*([\d.eE+-]+)(%?))?\s*\)$/);
        if (labm) {
          res = labToRgb(parseFloat(labm[1]), parseFloat(labm[3]) * (labm[4] ? 1.25 : 1), parseFloat(labm[5]) * (labm[6] ? 1.25 : 1), labm[7] !== undefined ? parseFloat(labm[7]) / (labm[8] ? 100 : 1) : 1);
        }
      }
      if (!res) {
        var lchm = s.match(/^lch\(\s*([\d.eE+-]+)(%?)\s+([\d.eE+-]+)(%?)\s+([\d.eE+-]+|none)(deg|rad|turn|grad)?(?:\s*\/\s*([\d.eE+-]+)(%?))?\s*\)$/);
        if (lchm) {
          var Hlch = lchm[5] === "none" ? 0 : parseAngleDeg(lchm[5], lchm[6]);
          var Clch = parseFloat(lchm[3]) * (lchm[4] ? 1.5 : 1);
          var radL = Hlch * (Math.PI / 180);
          res = labToRgb(parseFloat(lchm[1]), Clch * Math.cos(radL), Clch * Math.sin(radL), lchm[7] !== undefined ? parseFloat(lchm[7]) / (lchm[8] ? 100 : 1) : 1);
        }
      }
      if (!res && s.indexOf("light-dark(") === 0 && s.charAt(s.length - 1) === ")") {
        var ldParts = splitTopLevelCommas(s.slice(11, -1));
        if (ldParts.length === 2) res = parseColor(ldParts[1], depth + 1);
      }
      if (!res && s.indexOf("color-mix(") === 0 && s.charAt(s.length - 1) === ")") {
        var cmParts = splitTopLevelCommas(s.slice(10, -1));
        if (cmParts.length === 3) {
          var parseMixArg = function (arg) {
            var pm = arg.match(/^(.*?)\s+([\d.]+)%$/);
            if (pm) return { col: parseColor(pm[1].trim(), depth + 1), pct: parseFloat(pm[2]) / 100 };
            var pm2 = arg.match(/^([\d.]+)%\s+(.*)$/);
            if (pm2) return { col: parseColor(pm2[2].trim(), depth + 1), pct: parseFloat(pm2[1]) / 100 };
            return { col: parseColor(arg.trim(), depth + 1), pct: null };
          };
          var a1 = parseMixArg(cmParts[1]), a2 = parseMixArg(cmParts[2]);
          if (a1.col && a2.col) {
            var p1 = a1.pct !== null ? a1.pct : (a2.pct !== null ? 1 - a2.pct : 0.5);
            var p2 = a2.pct !== null ? a2.pct : 1 - p1;
            var sum = p1 + p2;
            if (sum > 0) { p1 /= sum; p2 /= sum; } else { p1 = 0.5; p2 = 0.5; }
            res = {
              r: Math.round(clamp01((a1.col.r * p1 + a2.col.r * p2) / 255) * 255),
              g: Math.round(clamp01((a1.col.g * p1 + a2.col.g * p2) / 255) * 255),
              b: Math.round(clamp01((a1.col.b * p1 + a2.col.b * p2) / 255) * 255),
              a: clamp01(a1.col.a * p1 + a2.col.a * p2)
            };
          }
        }
      }
      if (!res) {
        var cm = s.match(/^color\(\s*(srgb|srgb-linear|display-p3)\s+([\d.eE+-]+)\s+([\d.eE+-]+)\s+([\d.eE+-]+)(?:\s*\/\s*([\d.eE+-]+)(%?))?\s*\)$/);
        if (cm) {
          var space = cm[1], c1 = parseFloat(cm[2]), c2 = parseFloat(cm[3]), c3 = parseFloat(cm[4]);
          var ca = cm[5] !== undefined ? parseFloat(cm[5]) / (cm[6] ? 100 : 1) : 1;
          if (space === "srgb-linear") { c1 = linearToSrgb(clamp01(c1)); c2 = linearToSrgb(clamp01(c2)); c3 = linearToSrgb(clamp01(c3)); }
          else if (space === "display-p3") {
            var lr = srgbToLinear(clamp01(c1)), lg = srgbToLinear(clamp01(c2)), lb = srgbToLinear(clamp01(c3));
            c1 = linearToSrgb(clamp01(1.2249401 * lr - 0.2249402 * lg));
            c2 = linearToSrgb(clamp01(-0.0420569 * lr + 1.0420571 * lg));
            c3 = linearToSrgb(clamp01(-0.0196376 * lr - 0.0786361 * lg + 1.0982736 * lb));
          }
          res = { r: Math.round(clamp01(c1) * 255), g: Math.round(clamp01(c2) * 255), b: Math.round(clamp01(c3) * 255), a: clamp01(ca) };
        }
      }
      if (!res) {
        var hexm = s.match(/^#([0-9a-f]{3,8})$/);
        if (hexm) {
          var h = hexm[1];
          if (h.length === 3 || h.length === 4) {
            res = { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16), a: h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1 };
          } else if (h.length === 6 || h.length === 8) {
            res = { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
          }
        }
      }
    }
    cacheColorSet(str, res);
    return res;
  }

  function relativeLuminance(rgb) {
    if (!rgb) return 0;
    return 0.2126 * srgbToLinear(rgb.r / 255) + 0.7152 * srgbToLinear(rgb.g / 255) + 0.0722 * srgbToLinear(rgb.b / 255);
  }
  function contrastRatio(c1, c2) {
    var l1 = relativeLuminance(c1), l2 = relativeLuminance(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  // --- Legibility floor helpers (all themes) ---
  function blendOver(fg, alpha, bg) {
    var a = clamp01(alpha);
    return { r: Math.round(fg.r * a + bg.r * (1 - a)), g: Math.round(fg.g * a + bg.g * (1 - a)), b: Math.round(fg.b * a + bg.b * (1 - a)), a: 1 };
  }
  // Worst-case contrast of `fg` rendered at `alpha` over every candidate background (gradient stops included).
  function minContrastOver(fg, alpha, bgs) {
    var worst = 99;
    for (var i = 0; i < bgs.length; i++) {
      var r = contrastRatio(blendOver(fg, alpha, bgs[i]), bgs[i]);
      if (r < worst) worst = r;
    }
    return worst;
  }
  // Closest colour to `fg` (same OKLCH hue, chroma capped) whose rendering at `alpha` reaches `target` against
  // ALL `bgs`. Searches lighter and darker; picks the smaller lightness change (theme polarity breaks ties).
  // Falls back to white/black, whichever is more legible, when no hue-preserving colour can reach the target.
  function adaptiveContrastColor(fg, alpha, bgs, target, preferLight, scoreFn) {
    var ok = rgbToOklch(fg.r, fg.g, fg.b);
    var C = Math.min(ok.C, 0.2);
    var score = scoreFn || function (c) { return minContrastOver(c, alpha, bgs); };
    function at(L) { var c = oklchToRgb(L, C, ok.H, 1); return { c: c, s: score(c) }; }
    function search(toL) {
      var end = at(toL);
      if (end.s < target) return null;
      var lo = ok.L, hi = toL, best = end;
      for (var i = 0; i < 10; i++) {
        var mid = (lo + hi) / 2, m = at(mid);
        if (m.s >= target) { best = m; hi = mid; } else lo = mid;
      }
      return { c: best.c, d: Math.abs(hi - ok.L) };
    }
    var up = search(1), down = search(0), pick = null;
    if (up && down) pick = Math.abs(up.d - down.d) < 0.04 ? (preferLight ? up : down) : (up.d < down.d ? up : down);
    else pick = up || down;
    if (pick) return pick.c;
    var w = { r: 255, g: 255, b: 255, a: 1 }, k = { r: 0, g: 0, b: 0, a: 1 };
    return score(w) >= score(k) ? w : k;
  }

  // Classifier (E): L' = 0.68 + 0.27 * L in OKLCH for background-clip: text gradients (never shorthand `background`)
  function liftTextGradientOklch(bgImg) {
    if (!bgImg || bgImg.indexOf("gradient(") === -1) return null;
    var changed = false;
    var lifted = bgImg.replace(/rgba?\([^)]+\)|hsla?\([^)]+\)|oklch\([^)]+\)|oklab\([^)]+\)|lab\([^)]+\)|lch\([^)]+\)|color\([^)]+\)|#[0-9a-fA-F]{3,8}\b/g, function (tok) {
      var c = parseColor(tok);
      if (!c || c.a < 0.1) return tok;
      var ok = rgbToOklch(c.r, c.g, c.b);
      if (ok.L >= 0.68) return tok;
      var nextL = clamp01(0.68 + 0.27 * ok.L);
      var out = oklchToRgb(nextL, Math.min(ok.C * 1.08, 0.24), ok.H, c.a);
      changed = true;
      return out.a < 0.99 ? ("rgba(" + out.r + ", " + out.g + ", " + out.b + ", " + out.a.toFixed(3) + ")") : ("rgb(" + out.r + ", " + out.g + ", " + out.b + ")");
    });
    return changed ? lifted : null;
  }


  // =====================================================================================================
  // Engine state
  // =====================================================================================================
  var active = false;
  var themeVars = null;          // { bg, text, bgRgb, textRgb, isTrueBlack, isLightTheme }
  var themeKey = "";
  var gen = 1;                   // style generation: bumps when Core restyles or the theme/prefs change
  var IS_SUBFRAME = (function () { try { return window !== window.top; } catch (_) { return true; } })();
  var subframeActiveFallback = false;
  var cspBlockedInlineStyle = false;
  var cachedCss = { key: "", doc: "", shadow: "" };

  var regions = new Set();       // { el, deep, gen, near, dist, patch: Set|null }
  var regionOf = new WeakMap();  // region root -> region
  var regionIO = null, mediaIO = null, verifyIO = null, bodyObserver = null, headObserver = null, pruneIntervalId = 0;
  var observedBody = null, rootObserver = null, bodySwapped = false;   // r45: the <body> the observer watches
  var queue = [];                // regions waiting to be planned (near the viewport)
  var cursor = null;             // in-flight region plan { region, stack }
  var earlyMedia = new Set();      // media scanned ahead of the on-screen walk: re-judged once when the walk is done
  var mediaQueue = [];           // media elements in the viewport waiting for a text-over-media scan
  var imageJobs = [];            // { el } images/svgs whose pixels or load are pending
  var writes = [];               // planned writes, flushed at slice end
  var sliceHandle = null;
  // Catch-up (r18): on a page that is itself janky (frames > 50 ms apart: its own long tasks), one 2.8 ms slice per
  // frame starves the first pass (persol: ~11 slices/s, viewport settled after ~11 s). Extra slices of the same cap
  // then run as separate tasks between the page's tasks while on-screen work remains, up to 20% of the last frame
  // interval; a smooth page (60/120 Hz) keeps exactly one post-paint slice per frame.
  var frameGap = 16, lastFrameAt = 0, catchSpent = 0, chained = false;
  var CATCH_GAP_MS = 50, CATCH_SHARE = 0.2;
  var trackedShadowRoots = new Set();
  var shadowObservers = new WeakMap();
  var trackedFrameDocs = new Set();

  // Per-generation read caches.
  var layerCache = new WeakMap();   // el -> { g, cur, auth, media, motion }
  var finalReads = 0, finalDiffer = 0, finalFixed = 0;   // r60: the final check's reads, grounds the model had wrong, fixes
  var arbiterHeld = 0;              // r60: rule colours the screen's verdict held back (diagnostics)
  var record = new WeakMap();       // el -> what we wrote { fg, baseFg, bg, baseBg, timg, kind, group, over }
  var overMedia = new WeakMap();    // text el -> gen it was decided by the media model
  var shapeAuth = new WeakMap();    // r15: svg shape -> its author fill, while it is flipped as a label's surface (never reset)
  var mediaScanned = new WeakMap(); // media el -> gen
  var mediaLoadHooked = new WeakSet();
  var groups = new WeakMap();       // container -> Map(key -> group)
  var animTargets = null, animTargetsAt = -1e9;
  var sharedSampleCanvas = null, sharedSampleCtx = null;
  var taintedOrigins = new Set();
  var decoding = new WeakSet();

  function now() { return (typeof performance !== "undefined" && performance.now) ? performance.now() : Date.now(); }

  // =====================================================================================================
  // Frame helpers. WebKit suspends rAF in off-screen iframes: race it against a timeout there.
  // Reads run right AFTER a frame renders (rAF -> task): style/layout are clean, so reads force no recalc.
  // =====================================================================================================
  function nextFrame(fn) {
    var done = false;
    var run = function () { if (!done) { done = true; fn(); } };
    var h = { raf: requestAnimationFrame(run), to: IS_SUBFRAME ? setTimeout(run, 50) : 0, cancel: function () { done = true; } };
    return h;
  }
  function nextFramePostPaint(fn) {
    var h = { dead: false, to: 0 };
    
    nextFrame(function () {
      // Frame cadence (only between back-to-back slices: after an idle spell the gap says nothing about the page).
      var t = now(); frameGap = chained && lastFrameAt ? t - lastFrameAt : 16; lastFrameAt = t; catchSpent = 0;
      if (!h.dead) armTask(h, fn);
    });
    return h;
  }
  // A task right away (no 4 ms setTimeout clamp): catch-up slices between the page's own long tasks, and the
  // post-paint hop. One MessageChannel, callbacks served in order; setTimeout only where MessageChannel is missing.
  var taskPort = null, taskQ = [], starvedFrame = false, CATCH_SYNC = { dead: false, to: 0 };
  function postTask(fn, h) {
    try {
      if (!taskPort) {
        var mc = new MessageChannel(); taskPort = mc.port2;
        mc.port1.onmessage = function () { var q = taskQ; taskQ = []; for (var i = 0; i < q.length; i++) q[i](); };
      }
      taskQ.push(fn);
      if (taskQ.length === 1) taskPort.postMessage(0);
    } catch (_) { h.to = setTimeout(fn, 0); }
  }
  // Run fn in a task of its own, at the latest in the next frame: a page with a backlog of its own tasks keeps every
  // task source (timers, messages) waiting for seconds while frames still paint in between (persol: a posted slice
  // waited 3.4 s, 11 frames), so a task still pending at the next frame runs in that frame's rAF callback instead.
  function armTask(h, fn) {
    var run = function () { if (!h.dead) { h.dead = true; fn(); } };
    postTask(run, h);
    try {
      requestAnimationFrame(function () {
        if (h.dead) return;
        // Starved: the page's backlog is ahead of every task we post, so catch-up slices continue in this callback
        // (each slice still <= CHUNK_BUDGET_MS; together within CATCH_SHARE of the page's own long frame).
        starvedFrame = true;
        try { run(); while (sliceHandle === CATCH_SYNC && active) runSlice(); }
        finally { starvedFrame = false; if (sliceHandle === CATCH_SYNC) { sliceHandle = null; schedule(true); } }
      });
    } catch (_) {}
  }
  function nextTask(fn) {
    var h = { dead: false, to: 0 };
    armTask(h, fn);
    return h;
  }
  function cancelFrame(h) { if (h) { h.dead = true; if (h.to) clearTimeout(h.to); } }

  // =====================================================================================================
  // Activation, theme and stylesheet
  // =====================================================================================================
  function hasActiveCoreSheet(doc) {
    try {
      var styles = doc.querySelectorAll("style.noir");
      for (var i = 0; i < styles.length; i++) {
        var st = styles[i];
        if (!st.disabled && (!st.sheet || !st.sheet.disabled) && st.textContent && st.textContent.trim().length > 0) return true;
      }
    } catch (_) {}
    return false;
  }
  function isNoirActiveInDoc(doc) {
    try {
      if (doc === document && window.__noirCoreState && typeof window.__noirCoreState.active === "boolean") return window.__noirCoreState.active;
      if (hasActiveCoreSheet(doc)) return true;
    } catch (_) {}
    return IS_SUBFRAME && subframeActiveFallback;
  }

  function readThemeVarsFresh(doc) {
    try {
      var cs = doc.defaultView.getComputedStyle(doc.documentElement);
      var bg = (cs.getPropertyValue("--noir-base-bg") || cs.getPropertyValue("--noir-base-background") || "").trim();
      var text = (cs.getPropertyValue("--noir-base-text") || "").trim();
      var border = (cs.getPropertyValue("--noir-base-border") || "").trim();
      var fromFallback = false;
      if (!bg && IS_SUBFRAME && subframeActiveFallback) { bg = "#000000"; text = "#e8e8e8"; border = "#262626"; fromFallback = true; }
      if (!bg && hasActiveCoreSheet(doc)) {
        var htmlBg = parseColor(cs.backgroundColor);
        var bodyBg = doc.body ? parseColor(doc.defaultView.getComputedStyle(doc.body).backgroundColor) : null;
        var fb = (htmlBg && htmlBg.a >= 0.5 && relativeLuminance(htmlBg) < 0.25) ? htmlBg : ((bodyBg && bodyBg.a >= 0.5 && relativeLuminance(bodyBg) < 0.25) ? bodyBg : null);
        if (fb) { bg = rgbStr({ r: fb.r, g: fb.g, b: fb.b, a: 1 }); text = text || "#e8e8e8"; border = border || "#262626"; fromFallback = true; }
      }
      if (!bg) return null;
      var bgRgb = parseColor(bg) || { r: 0, g: 0, b: 0, a: 1 };
      var bgLum = relativeLuminance(bgRgb);
      var isTrueBlack = bgLum < 0.005;
      var effBg = (isTrueBlack && prefs.antiSmear) ? "#010101" : bg;
      var effText = isTrueBlack ? "#e8e8e8" : (text || "#e8e6e3");
      return {
        bg: effBg, rawBg: bg, text: effText, border: isTrueBlack ? "#262626" : (border || "#555555"),
        bgRgb: parseColor(effBg) || bgRgb, textRgb: parseColor(effText) || { r: 232, g: 232, b: 232, a: 1 },
        isTrueBlack: isTrueBlack, isLightTheme: bgLum > 0.35, fromFallback: fromFallback
      };
    } catch (_) { return null; }
  }

  var THEME_META_KEY = "noirThemeMetaV1";
  var lastCachedThemeMeta = { themeBg: "", isLightTheme: false, themeText: "", themeUpdatedAt: 0 };
  function persistPrefsCache(tv, fromRemoteMeta) {
    try {
      var prevBg = lastCachedThemeMeta.themeBg, prevLight = lastCachedThemeMeta.isLightTheme, prevText = lastCachedThemeMeta.themeText;
      if (tv) {
        var nextBg = tv.bg || "", nextLight = !!tv.isLightTheme, nextText = /^#[0-9a-f]{6}$/i.test(tv.text || "") ? tv.text : "";
        var themeChanged = (nextBg !== prevBg || nextLight !== prevLight || nextText !== prevText);
        lastCachedThemeMeta.themeBg = nextBg;
        lastCachedThemeMeta.isLightTheme = nextLight;
        lastCachedThemeMeta.themeText = nextText;
        if (themeChanged && !fromRemoteMeta) {
          lastCachedThemeMeta.themeUpdatedAt = Date.now();
          if (!IS_SUBFRAME && typeof chrome !== "undefined" && chrome.storage && chrome.storage.local && typeof chrome.storage.local.set === "function") {
            var tmObj = {};
            tmObj[THEME_META_KEY] = { themeBg: nextBg, themeText: nextText, isLightTheme: nextLight, updatedAt: lastCachedThemeMeta.themeUpdatedAt };
            chrome.storage.local.set(tmObj, function () { void chrome.runtime.lastError; });
          }
        }
      }
      if (window.localStorage) window.localStorage.setItem("__noirPrefsCacheV1", JSON.stringify(Object.assign({}, prefs, lastCachedThemeMeta)));
    } catch (_) {}
  }
  function applyRemoteThemeMeta(tm) {
    if (!tm || typeof tm !== "object") return;
    var uAt = typeof tm.updatedAt === "number" && isFinite(tm.updatedAt) ? tm.updatedAt : 0;
    if (uAt <= (lastCachedThemeMeta.themeUpdatedAt || 0)) return;
    lastCachedThemeMeta.themeUpdatedAt = uAt;
    lastCachedThemeMeta.themeBg = typeof tm.themeBg === "string" ? tm.themeBg : "";
    lastCachedThemeMeta.themeText = typeof tm.themeText === "string" ? tm.themeText : "";
    lastCachedThemeMeta.isLightTheme = !!tm.isLightTheme;
    persistPrefsCache(null, true);
  }

  // Eight ID-weights on :root (matched once, free per element): enhance's !important rules must outrank author and
  // Core-rewritten !important ID chains (hubspot's cookie buttons: #parent div#id div#id #id, four IDs).
  var SEL_DOC = ":root" + new Array(9).join(":not(#_)") + " ";
  // r48: the sRGB brightness a light backdrop picture is shown at (the "backdrop" rule's brightness(0.32), Stage-0 too):
  // white art lands near 0.08 luminance, where the theme's light copy keeps about 6:1 and the art itself still shows.
  var BACKDROP_K = 0.32;
  function fgRules(pre) {
    return pre + "[data-noir-fg], " + pre + "[data-noir-fg][data-noir-fg] { color: var(--noir-enh-fg) !important; -webkit-text-fill-color: currentColor !important; }\n" +
      pre + "text[data-noir-fg], " + pre + "tspan[data-noir-fg] { fill: var(--noir-enh-fg) !important; }\n" +
      pre + "[data-noir-fg=\"i\"][data-noir-fg=\"i\"] { -webkit-text-fill-color: var(--noir-enh-fg) !important; text-decoration-color: var(--noir-enh-fg) !important; }\n" +
      pre + "[data-noir-fg=\"i\"] :not([data-noir-fg]) { -webkit-text-fill-color: currentColor !important; }\n" +
      // r36: light copy over media no single colour reads on (half of it on the black page, half on a bright wave): a
      // dark halo of the theme's black around Core's light glyphs. Invisible on black, an outline on bright pixels.
      pre + "[data-noir-fg=\"h\"] { text-shadow: 1px 0 0 #000, -1px 0 0 #000, 0 1px 0 #000, 0 -1px 0 #000, 1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 0 0 2px #000, 0 0 4px rgba(0, 0, 0, 0.95), 0 0 9px rgba(0, 0, 0, 0.85), 0 0 18px rgba(0, 0, 0, 0.65) !important; mix-blend-mode: normal !important; }\n";
  }
  // The legibility floor duplicated into @layer noir-floor (declared first by noir-prepaint): an author's layered
  // !important (Tailwind v4 "!text-*") outranks every unlayered !important.
  // r47: Noir's surface colours too: a layered !important background (Tailwind v4 "!bg-*", any @layer the page declares)
  // outranks the unlayered surface rule exactly as it did the colour rule.
  function surfaceFloorRules() {
    return "[data-noir-surface=\"lift\"] { background-color: var(--noir-enh-bg) !important; }\n" +
      "[data-noir-surface=\"mark\"] { background: linear-gradient(var(--noir-enh-bg), var(--noir-enh-bg)) var(--noir-enh-bg) !important; }\n" +
      "[data-noir-scrim=\"1\"], [data-noir-swatch=\"1\"] { background-color: var(--noir-enh-bg) !important; }\n" +
      "[data-noir-surface=\"shade\"] { box-shadow: inset 0 0 0 100vmax var(--noir-enh-bg) !important; }\n";
  }
  function floorLayerCSS(isShadow) { return "@layer noir-floor {\n" + fgRules("") + surfaceFloorRules() + (isShadow ? slottedRules() : "") + "}\n"; }
  // r49: an element slotted into a component is styled by the component's ::slotted() rules too, and for !important
  // declarations the shadow tree's context wins over the page's, whatever their specificity, even over an inline
  // !important (Reddit's search form inside its search component: Noir's colour written, the component's shown, r48
  // Safari run). In every shadow root Noir styles, its own attributes are honoured on slotted elements from inside.
  function slottedRules() {
    return "::slotted([data-noir-surface=\"lift\"]), ::slotted([data-noir-scrim=\"1\"]), ::slotted([data-noir-swatch=\"1\"]), ::slotted([data-noir-surface=\"texture\"]) { background-color: var(--noir-enh-bg) !important; }\n" +
      "::slotted([data-noir-surface=\"mark\"]) { background: linear-gradient(var(--noir-enh-bg), var(--noir-enh-bg)) var(--noir-enh-bg) !important; }\n" +
      "::slotted([data-noir-surface=\"shade\"]) { box-shadow: inset 0 0 0 100vmax var(--noir-enh-bg) !important; }\n" +
      "::slotted([data-noir-fg]) { color: var(--noir-enh-fg) !important; -webkit-text-fill-color: currentColor !important; }\n";
  }

  function matCSS(sel, bg, ring) {
    return sel + " { background-color: " + bg + " !important; background-image: none !important; box-shadow: inset 0 0 0 1px " + ring + " !important; filter: var(--noir-img-filter, none) !important; }\n";
  }

  function buildEnhanceCSS(isShadow, tv) {
    var rootSel = isShadow ? ":host" : ":root";
    var pre = isShadow ? ":host " : SEL_DOC;
    var hdr = prefs.hdrLimit ? "img, video, picture, canvas { dynamic-range-limit: standard !important; }\n" : "";
    // Registered so it does NOT inherit: an element's --noir-o-bg is then exactly its own author background (Patch 19).
    var props = isShadow ? "" : "@property --noir-o-bg { syntax: \"*\"; inherits: false; }\n@property --noir-o-bi { syntax: \"*\"; inherits: false; }\n@property --noir-o-bd { syntax: \"*\"; inherits: false; }\n@property --noir-o-mbm { syntax: \"*\"; inherits: false; }\n";
    var common =
      fgRules(pre) +
      pre + "[data-noir-swatch=\"1\"] { background-color: var(--noir-enh-bg) !important; filter: none !important; }\n" +
      pre + "[data-noir-swatch=\"g\"] { background-image: var(--noir-o-bi) !important; filter: none !important; }\n" +
      pre + "[data-noir-scrim=\"1\"] { background-color: var(--noir-enh-bg) !important; }\n" +
      // r60: a light panel that a box's ::before / ::after paints (no element owns that ground): darkened like a backdrop.
      pre + "[data-noir-scrim=\"pb\"]::before, " + pre + "[data-noir-scrim=\"pa\"]::after { filter: brightness(0.32) saturate(0.85) !important; }\n" +
      pre + "[data-noir-surface=\"lift\"] { background-color: var(--noir-enh-bg) !important; }\n" +
      pre + "[data-noir-surface=\"mark\"] { background: linear-gradient(var(--noir-enh-bg), var(--noir-enh-bg)) var(--noir-enh-bg) !important; }\n" +
      pre + "[data-noir-surface=\"fill\"] { background-image: var(--noir-enh-fill) !important; }\n" +
      pre + "[data-noir-surface=\"shade\"] { box-shadow: inset 0 0 0 100vmax var(--noir-enh-bg) !important; }\n" +
      // r47: a light repeating texture (a decorative pattern tile) is multiplied into the dark surface colour: its
      // pattern stays, dark on dark, whatever its pixels (Student Aid's chevron band, r46 Safari run).
      pre + "[data-noir-surface=\"texture\"] { background-color: var(--noir-enh-bg) !important; background-blend-mode: multiply !important; }\n" +
      pre + "[data-noir-surface=\"gtext\"] { background-image: var(--noir-enh-fill) !important; }\n" +
      pre + "[data-noir-ink~=\"b\"]::before { background-color: var(--noir-enh-ink-b) !important; }\n" +
      pre + "[data-noir-ink~=\"a\"]::after { background-color: var(--noir-enh-ink-a) !important; }\n" +
      pre + "[data-noir-surface=\"shape\"] { fill: var(--noir-enh-bg) !important; }\n" +
      pre + "[data-noir-surface=\"glyph\"] { fill: var(--noir-enh-bg) !important; stroke: var(--noir-enh-bd) !important; }\n" +
      pre + "[data-noir-surface=\"paint\"][data-noir-inline-fill] { fill: var(--noir-enh-bg) !important; }\n" +
      pre + "[data-noir-surface=\"paint\"][data-noir-inline-stroke] { stroke: var(--noir-enh-bd) !important; }\n" +
      pre + "[data-noir-surface=\"flat\"] { background-color: transparent !important; box-shadow: none !important; }\n" +
      pre + "[data-noir-surface=\"edge\"] { box-shadow: inset 0 0 0 1px var(--noir-enh-bg) !important; }\n" +
      "html body img[data-noir-timg=\"invert\"], " + pre + "[data-noir-timg=\"invert\"] { filter: invert(1) hue-rotate(180deg) var(--noir-img-filter, brightness(1)) !important; }\n" +
      "html body img[data-noir-timg=\"plate\"], " + pre + "[data-noir-timg=\"plate\"] { background-color: var(--noir-enh-bg, #ffffff) !important; filter: var(--noir-img-filter, none) !important; }\n" +
      pre + "[data-noir-timg][data-noir-inline-background-image] { background-image: var(--noir-enh-bi, var(--noir-inline-background-image)) !important; }\n" +
      pre + "[data-noir-ink~=\"bd\"] { border-color: var(--noir-enh-bd) !important; }\n" +
      // r33: each pseudo border has its own property; r31/r32 shared --noir-enh-bd with the element's own border, so
      // ::after took ::before's lift and the element's own collapsed border was never lifted when a pseudo was.
      pre + "[data-noir-ink~=\"bb\"]::before { border-color: var(--noir-enh-bd-b) !important; }\n" +
      pre + "[data-noir-ink~=\"ba\"]::after { border-color: var(--noir-enh-bd-a) !important; }\n" +
      pre + "[data-noir-ink~=\"ib\"]::before, " + pre + "[data-noir-ink~=\"ia\"]::after { filter: invert(1) hue-rotate(180deg) !important; }\n" +
      pre + "[data-noir-ink~=\"kb\"]::before { background-image: var(--noir-enh-bi-b) !important; }\n" +
      pre + "[data-noir-ink~=\"ka\"]::after { background-image: var(--noir-enh-bi-a) !important; }\n" +
      "html body img[data-noir-timg=\"wash\"], html body input[data-noir-timg=\"wash\"] { filter: brightness(0.1) var(--noir-img-filter, brightness(1)) !important; }\n" +
      // r48: a light decorative picture laid under other content (a card's or a hero's background art: Stripe's wave and its
      // bento-card backgrounds, r47 Safari run) is darkened as the backdrop it is; its art stays visible, what lies over it reads.
      "html body img[data-noir-timg=\"backdrop\"], " + pre + "[data-noir-timg=\"backdrop\"] { filter: brightness(0.32) saturate(0.85) var(--noir-img-filter, brightness(1)) !important; }\n" +
      pre + "[data-noir-timg=\"uninvert\"] { filter: none !important; }\n" +
      // r48: an <input type="image"> paints its own box under the picture (Core's dark control fill, its border): a filter
      // on the picture would flip that box too (a white frame around an inverted pill), so the box is cleared.
      pre + "input[data-noir-timg] { background-color: transparent !important; background-image: none !important; border-color: transparent !important; box-shadow: none !important; }\n" +
      // Product imagery (r16+, r28 colours): STAGE = a cutout object on a #c4c8ce studio-gray tile; MERGE = a white-
      // backed photo on a #d8dce2 tile. Both are plain CSS backgrounds under the unfiltered picture: no SVG filter, no
      // key, no rim (r16 dropped the r10-r15 in-document key filter: its zoom/crop on composited tiles, white halo and
      // 8-bit un-matte colour shift). The copy judge models exactly this: the file's pixels over the tile.
      // r57: a tile never changes the picture's shape. r10-r56 set a 10 px radius here, which squared Target's round
      // category pictures (the author's 50% radius lost: a light square behind "Store Events").
      "html body img[data-noir-timg=\"stage\"], " + pre + "[data-noir-timg=\"stage\"] { background-color: var(--noir-enh-bg, #c4c8ce) !important; background-image: none !important; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08) !important; filter: var(--noir-img-filter, none) !important; mix-blend-mode: normal !important; }\n" +
      "html body img[data-noir-timg=\"merge\"], " + pre + "input[data-noir-timg=\"merge\"], " + pre + "img[data-noir-timg=\"merge\"] { background-color: #d8dce2 !important; background-image: none !important; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08) !important; filter: var(--noir-img-filter, none) !important; mix-blend-mode: normal !important; }\n" +
      // r40: a photo whose pixels this world cannot read, sized like a product thumbnail, on a page the author drew
      // light: most are shot on white, and that white glared on OLED black (the r39 Safari run: Amazon, Target, Best
      // Buy, Walmart, Home Depot, eBay, Etsy, CVS). It is dimmed, colours kept.
      "html body img[data-noir-timg=\"dim\"], " + pre + "input[data-noir-timg=\"dim\"], " + pre + "img[data-noir-timg=\"dim\"] { filter: brightness(0.84) var(--noir-img-filter, brightness(1)) !important; }\n" +
      // r45: in a strip of such thumbnails (3 or more in a row) each also gets a faint 1 px light rim, so a see-through
      // icon among the photos (Best Buy's star and "My" in its deal strip, r44 Safari run) still shows its dark ink.
      "html body img[data-noir-timg=\"dim-rim\"], " + pre + "input[data-noir-timg=\"dim-rim\"], " + pre + "img[data-noir-timg=\"dim-rim\"] { filter: brightness(0.84) drop-shadow(1px 0 0 rgba(255, 255, 255, 0.5)) drop-shadow(-1px 0 0 rgba(255, 255, 255, 0.5)) drop-shadow(0 1px 0 rgba(255, 255, 255, 0.5)) drop-shadow(0 -1px 0 rgba(255, 255, 255, 0.5)) var(--noir-img-filter, brightness(1)) !important; }\n" +
      pre + "[data-noir-timg=\"ink\"] { filter: brightness(0) invert(0.85) !important; }\n" +
      "html body img[data-noir-timg=\"outline\"], " + pre + "[data-noir-timg=\"outline\"] { filter: drop-shadow(1px 0 0 #fff) drop-shadow(-1px 0 0 #fff) drop-shadow(0 1px 0 #fff) drop-shadow(0 -1px 0 #fff) var(--noir-img-filter, brightness(1)) !important; background-color: transparent !important; }\n" +
      "html body img[data-noir-timg=\"halo\"], " + pre + "[data-noir-timg=\"halo\"] { filter: drop-shadow(0 0 0.75px rgba(255, 255, 255, 0.55)) var(--noir-img-filter, brightness(1)) !important; background-color: transparent !important; }\n" +
      matCSS("html body img[data-noir-timg=\"studio-gray\"], " + pre + "[data-noir-timg=\"studio-gray\"]", "#c4c8ce", "rgba(0, 0, 0, 0.08)") +
      matCSS("html body img[data-noir-timg=\"light-pill\"], " + pre + "[data-noir-timg=\"light-pill\"]", "#e6e8ec", "rgba(0, 0, 0, 0.08)") +
      matCSS("html body img[data-noir-timg=\"white-mat\"], " + pre + "[data-noir-timg=\"white-mat\"]", "#ffffff", "rgba(0, 0, 0, 0.08)") +
      matCSS("html body img[data-noir-timg=\"neutral-pad\"], " + pre + "[data-noir-timg=\"neutral-pad\"]", "#2c2f36", "rgba(255, 255, 255, 0.14)") +
      "[data-noir-qr=\"1\"] { background-color: #ffffff !important; padding: 8px !important; border: 2px solid #ffffff !important; border-radius: 6px !important; filter: none !important; box-sizing: content-box !important; }\n" +
      hdr;
    // Bridge-owned closed-root tags map onto the active theme's poles (light themes too: Core cannot reach closed roots).
    var closedTags = isShadow && tv ? "[data-noir-surface=\"card\"] { background-color: " + tv.bg + " !important; }\n[data-noir-text=\"base\"] { color: " + tv.text + " !important; -webkit-text-fill-color: " + tv.text + " !important; }\n" : "";
    if (tv && tv.isLightTheme) {
      return props + "@media screen {\n" + rootSel + " { color-scheme: light only !important; }\n" + closedTags + common + (isShadow ? slottedRules() : "") + floorLayerCSS(isShadow) + "}\n";
    }
    var varPrefix = isShadow && tv ? rootSel + " { --noir-base-bg: " + tv.bg + "; --noir-base-text: " + tv.text + "; --noir-base-border: " + tv.border + "; }\n" : "";
    var antiSmear = (tv.isTrueBlack && prefs.antiSmear);
    var inputSurf = tv.isTrueBlack ? "#0a0a0a" : "color-mix(in srgb, var(--noir-base-bg) 94%, var(--noir-base-text))";
    return props +
      "@media screen {\n" + varPrefix +
      rootSel + " { color-scheme: dark !important; color-scheme: dark only !important;" + (antiSmear ? " --noir-base-bg: #010101 !important; --noir-base-background: #010101 !important;" : "") + " }\n" +
      // r9: under a true-black theme the page canvas is the theme pole itself. The mapper keeps the tiers of colours that
      // are already dark, so a #121212 / #0d1117 canvas only drops to about #0d0d0d; pin html/body to the pole so the
      // largest surface on every page is OLED black. Cards and panels keep their mapped tiers (hierarchy stays legible).
      ((!isShadow && tv.isTrueBlack) ? "html, body { background-color: " + (antiSmear ? "#010101" : tv.bg) + " !important; }\n" : "") +
      "::selection { background-color: rgba(59, 130, 246, 0.48) !important; color: #ffffff !important; -webkit-text-fill-color: #ffffff !important; text-shadow: none !important; }\n" +
      "::view-transition-old(root), ::view-transition-new(root), ::view-transition-group(root) { background-color: " + tv.bg + " !important; }\n" +
      (tv.isTrueBlack ? "body { -webkit-font-smoothing: antialiased; }\n" : "") +
      // r56: the field's own -webkit-text-fill-color (Noir's light text colour for fields, below) is inherited by its
      // placeholder and paints over the placeholder's colour: a placeholder the page hides with color: transparent showed in
      // the field's text colour (Reddit's search: "Search Reddit" twice, r48-r55 runs). The placeholder's fill follows its own
      // colour: Noir's grey where Noir colours it, the author's (hidden) colour where the page draws its words itself.
      ":not([data-noir-scrim=\"ph\"])::placeholder { color: #a3a3a3 !important; -webkit-text-fill-color: #a3a3a3 !important; opacity: 1 !important; }\n" +
      "[data-noir-scrim=\"ph\"]::placeholder { -webkit-text-fill-color: currentcolor !important; }\n" +
      "input, textarea, select, option, optgroup, button, progress, meter, [contenteditable=\"true\"], [role=\"textbox\"], [role=\"searchbox\"], [role=\"combobox\"], [role=\"listbox\"], [role=\"option\"] { color-scheme: dark !important; color-scheme: dark only !important; }\n" +
      "input, textarea, [contenteditable=\"true\"]:not(.cm-editor):not(.cm-editor *):not(.monaco-editor):not(.monaco-editor *), [role=\"textbox\"]:not(.cm-editor):not(.cm-editor *):not(.monaco-editor):not(.monaco-editor *) { caret-color: #ffffff !important; }\n" +
      "input[type=\"search\"]::-webkit-search-decoration, input[type=\"search\"]::-webkit-search-cancel-button { background-color: transparent !important; }\n" +
      "option, optgroup { background-color: " + inputSurf + " !important; color: " + tv.text + " !important; }\n" +
      "select:not([disabled]), textarea:not([disabled]), input[type=\"text\"]:not([disabled]), input[type=\"search\"]:not([disabled]), input[type=\"email\"]:not([disabled]), input[type=\"url\"]:not([disabled]), input[type=\"tel\"]:not([disabled]), input[type=\"password\"]:not([disabled]), input[type=\"number\"]:not([disabled]) { color: " + tv.text + "; -webkit-text-fill-color: " + tv.text + "; }\n" +
      "input:-webkit-autofill, input:-webkit-autofill:hover, input:-webkit-autofill:focus, textarea:-webkit-autofill, select:-webkit-autofill {\n" +
      "  -webkit-text-fill-color: #ededed !important; -webkit-box-shadow: 0 0 0 1000px " + inputSurf + " inset !important; box-shadow: 0 0 0 1000px " + inputSurf + " inset !important;\n" +
      "  caret-color: #ffffff !important; transition: background-color 999999s ease-in-out 0s;\n}\n" +
      "::-webkit-calendar-picker-indicator { filter: invert(0.85) !important; }\n" +
      "input[type=\"radio\"], input[type=\"checkbox\"] { accent-color: #60a5fa !important; }\n" +
      "dialog, [popover] { background-color: " + tv.bg + "; color: " + tv.text + "; }\n" +
      "dialog, [popover], [role=\"dialog\"], [aria-modal=\"true\"] { outline: 1px solid rgba(255, 255, 255, 0.14); outline-offset: -1px; }\n" +
      "dialog::backdrop, [popover]::backdrop { background-color: rgba(0, 0, 0, 0.82) !important; }\n" +
      ":fullscreen:not(video) { background-color: " + tv.bg + "; color: " + tv.text + "; }\n" +
      "video, canvas, picture { color-scheme: normal; }\n" +
      "iframe { color-scheme: dark !important; color-scheme: dark only !important; }\n" +
      ".katex *, mjx-container *, math, math * { border-color: currentColor !important; }\n" +
      ".shiki, .shiki span { color: var(--shiki-dark, inherit) !important; background-color: var(--shiki-dark-bg, transparent) !important; }\n" +
      "apple-pay-button, .apple-pay-button { -apple-pay-button-style: white-outline !important; }\n" +
      "input[type=\"color\"], [data-noir-swatch=\"1\"] { box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.28) !important; }\n" +
      // Bridge-owned tags (MAIN world): pastel WebGL canvases and closed-shadow-root surfaces/text it adapted.
      "canvas[data-noir-canvas-adapt=\"1\"] { filter: invert(0.92) hue-rotate(180deg) brightness(0.94) contrast(1.06) !important; }\n" +
      closedTags +
      common +
      (isShadow ? slottedRules() : "") +
      floorLayerCSS(isShadow) +
      "}\n";
  }

  function getCss(isShadow) {
    if (cachedCss.key !== themeKey) cachedCss = { key: themeKey, doc: buildEnhanceCSS(false, themeVars), shadow: buildEnhanceCSS(true, themeVars) };
    return isShadow ? cachedCss.shadow : cachedCss.doc;
  }
  function ensureStyleInRoot(root, isShadow) {
    if (!root || !themeVars) return;
    var existing = null;
    try { existing = root.querySelector("style[" + STYLE_ATTR + "]"); } catch (_) {}
    var css = getCss(isShadow);
    if (!isShadow && root === document && cspBlockedInlineStyle && typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
      try { chrome.runtime.sendMessage({ destination: "noirCsp", type: "insertCSS", css: css }, function () { void chrome.runtime.lastError; }); } catch (_) {}
    }
    // r49: in a shadow root Noir's floor layer is declared before the component's own layers (as noir-prepaint does
    // for the document): a component's layered !important (Tailwind v4 "!bg-*" in its shadow styles) no longer
    // outranks Noir's layered surface rules because its layer came first.
    if (isShadow) {
      var ord = null;
      try { ord = root.querySelector("style.noir-layer-order"); } catch (_) {}
      if (!ord || ord !== root.firstChild) {
        try {
          if (!ord) { ord = (root.ownerDocument || document).createElement("style"); ord.className = "noir-layer-order"; ord.textContent = "@layer noir-floor;"; }
          root.insertBefore(ord, root.firstChild);
        } catch (_) {}
      }
    }
    if (existing) { if (existing.textContent !== css) existing.textContent = css; return; }
    var doc = root.ownerDocument || root;
    var st = doc.createElement("style");
    st.className = "stylus";
    st.setAttribute(STYLE_ATTR, "1");
    st.setAttribute("media", "screen");
    st.textContent = css;
    var target = isShadow ? root : (doc.head || doc.documentElement);
    if (target) target.appendChild(st);
  }
  function removeCspFallbackCss() {
    if (cspBlockedInlineStyle && typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
      try { chrome.runtime.sendMessage({ destination: "noirCsp", type: "removeCSS" }, function () { void chrome.runtime.lastError; }); } catch (_) {}
    }
  }
  try {
    document.addEventListener("securitypolicyviolation", function (ev) {
      if (ev && ev.violatedDirective && ev.violatedDirective.indexOf("style-src") !== -1) {
        if (!cspBlockedInlineStyle) diagRecord("lifecycle", { ev: "csp-style", d: String(ev.violatedDirective).slice(0, 40) }, "csp-style");
        cspBlockedInlineStyle = true; if (deep) deepCspFallback();
      }
    }, { passive: true });
  } catch (_) {}

  function shadowCssSync(teardown) {
    try {
      var d = { nonce: window.__noirPrepaint ? window.__noirPrepaint.bridgeNonce : "" };
      if (teardown) d.teardown = true; else d.css = getCss(true);
      document.dispatchEvent(new CustomEvent("__noir_shadow_css_sync", { detail: d }));
    } catch (_) {}
  }

  // Called on enable / reload / Core lifecycle / prefs: (re)activate or tear down.
  var activateHandle = null, activateTimeoutId = null, activateRetryCount = 0;
  function scheduleActivate() {
    if (activateHandle) return;
    activateHandle = nextFrame(function () { activateHandle = null; activate(); });
  }
  function scheduleActivateBackoff(reason) {
    var hasSheet = hasActiveCoreSheet(document);
    var hasCore = !!(window.__noirCoreState && window.__noirCoreState.active);
    diagRecord("lifecycle", { ev: "activate-wait", r: reason, retry: activateRetryCount, sheet: hasSheet, hasCore: hasCore }, "act:" + reason);
    if (activateRetryCount < 8) {
      activateRetryCount++;
      scheduleActivate();
      return;
    }
    var delays = [150, 400, 1000, 2000];
    var step = activateRetryCount - 8;
    if (step < delays.length && !activateTimeoutId) {
      activateRetryCount++;
      activateTimeoutId = setTimeout(function () { activateTimeoutId = null; scheduleActivate(); }, delays[step]);
    }
  }
  // The prepaint load veil (#noir-prepaint-veil) forces canvas/fg on every element until Core is active plus two frames.
  // Nothing may be measured under it: planning would read the veil's colours as the author's. Wait for it (bounded).
  var veilWaits = 0;
  function activate() {
    try {
    if (!isNoirActiveInDoc(document)) {
      diagRecord("lifecycle", { ev: "activate-wait", r: "not-active", sheet: hasActiveCoreSheet(document), hasCore: !!(window.__noirCoreState && window.__noirCoreState.active) }, "act:not-active");
      if (active) teardownAll();
      deepSync();
      return;
    }
    if (document.getElementById("noir-prepaint-veil")) {
      if (veilWaits < 30) { veilWaits++; diagRecord("lifecycle", { ev: "activate-wait", r: "veil", retry: veilWaits }, "act:veil"); scheduleActivate(); return; }
      try { if (window.__noirPrepaint && window.__noirPrepaint.removeVeil) window.__noirPrepaint.removeVeil(); } catch (_) {}
    }
    veilWaits = 0;
    deepStop(); nativeDarkFlag(false); siteEnabledFlag(false);
    var tv = readThemeVarsFresh(document);
    if (!tv) {
      startObservers();
      scheduleActivateBackoff("no-tv");
      return;
    }
    persistPrefsCache(tv);
    var key = tv.bg + "|" + tv.text + "|" + tv.isLightTheme + "|" + prefs.antiSmear + "|" + prefs.hdrLimit + "|" + getActiveTransparentMode();
    var changed = key !== themeKey;
    // A real switch (another theme/mode than the one our marks were planned under) is not a re-plan: every per-element
    // record holds the old theme's Core colours as its base (an own-rule colour never re-inherits), so a re-plan would
    // keep contrast-fixing against colours that no longer exist. Drop all theme state and marks, then plan from scratch:
    // the result depends only on the current theme, whatever order the frame's engines started in.
    var wasActive = active;
    var switched = active && appliedKey !== "" && key !== appliedKey;
    // r26: never emit a spurious theme-change or reset verdicts while Core's sheet is transiently absent.
    if (wasActive && !switched && !hasActiveCoreSheet(document)) {
      themeVars = tv;
      scheduleActivateBackoff("no-sheet");
      return;
    }
    // r32: the retry budget resets only once activation gets past every wait. r31 reset it before the no-sheet gate,
    // so that path never reached the timeout ladder and re-armed a frame callback every frame until the sheet returned.
    activateRetryCount = 0;
    if (activateTimeoutId) { clearTimeout(activateTimeoutId); activateTimeoutId = null; }
    themeVars = tv;
    if (switched) dropThemeState(); else if (changed && active) resetVerdicts();
    themeKey = key; appliedKey = key;
    active = true;
    // Our sheet first, then the shield goes: cutouts never flash for a frame.
    ensureStyleInRoot(document, false);
    trackedShadowRoots.forEach(function (sr) { ensureStyleInRoot(sr, true); });
    if (window.__noirPrepaint) {
      window.__noirPrepaint.removeShield();
      if (tv.isLightTheme) {
        if (changed) window.__noirPrepaint.restoreMeta();
        window.__noirPrepaint.ensureMeta("color-scheme", "light only");
      } else {
        window.__noirPrepaint.ensureMeta("theme-color", tv.bg);
        window.__noirPrepaint.ensureMeta("color-scheme", "dark only");
      }
    }
    if (pendingPrefsReapply) { pendingPrefsReapply = false; reapplyImageModes(); }
    if (tv.isLightTheme) restoreDarkSources(); else syncDarkSources(document);
    if (changed) shadowCssSync(false);
    startObservers();
    if (changed || !regions.size || bodySwapped) { bodySwapped = false; gen++; buildRegionsFor(document.body); requeueNear(); }
    if (!wasActive || changed) diagSnapshot(wasActive ? "theme-change" : "activate");
    schedule();
    setTimeout(auditCoverage, 2500);   // r46: whatever arrived outside the observer's view during load
    setTimeout(function () { repairSweep(true); }, 3000);   // r51: what is painted once the load settled
    setTimeout(function () { repairSweep(true); }, 7000);
    setTimeout(diagAudit, 5000);       // r48: what still looks wrong once the load settled (diagnostics only)
    } catch (err) {
      try { diagRecord("error", { ev: "activate-err", msg: String(err && err.message || err).slice(0, 120) }, "act-err"); } catch (_) {}
    }
  }

  var appliedKey = "";
  function dropThemeState() {
    resetVerdicts(true);
    cancelFrame(sliceHandle); sliceHandle = null;
    if (restyleTimer) { clearTimeout(restyleTimer); restyleTimer = null; }
    judgedMedia = [];
    queue.length = 0; mediaQueue.length = 0; earlyMedia.clear(); imageJobs.length = 0; writes.length = 0; cursor = null;
    record = new WeakMap(); overMedia = new WeakMap(); mediaTexts = new WeakMap(); mediaScanned = new WeakMap(); stickyOver.clear();
    cleanRoot(document, true);
    trackedShadowRoots.forEach(function (sr) { cleanRoot(sr, true); });
    trackedFrameDocs.forEach(function (fd) { if (fd.defaultView) cleanRoot(fd, true); });
    // queued must go with the queue: enqueue() skips a region still flagged queued, so a region that was waiting when the
    // theme switched would never be planned again (r12 stress: 55 of 571 frames finished the switch with no marks).
    regions.forEach(function (r) { r.gen = 0; r.queued = false; r.patch = null; });
    // Media already on screen never re-enters an IntersectionObserver: a fresh one delivers an initial entry for every
    // element the re-plan registers again, so copy over media is judged under the new theme (r11 kept the old verdicts;
    // clearing them without this left text over media unplanned).
    if (mediaIO) { try { mediaIO.disconnect(); } catch (_) {} mediaIO = newMediaIO(); }
  }
  // Re-plan under the same theme (Core restyle, reload): drop every verdict (attributes stay until re-planned regions
  // rewrite or clear them).
  function resetVerdicts(clearAttrs) {
    gen++;
    layerCache = new WeakMap();
    groups = new WeakMap();
    cachedCss = { key: "", doc: "", shadow: "" };
    if (!clearAttrs) return;
    var roots = [document];
    trackedShadowRoots.forEach(function (sr) { roots.push(sr); });
    for (var r = 0; r < roots.length; r++) {
      try {
        var stale = roots[r].querySelectorAll("[data-noir-timg]");
        for (var i = 0; i < stale.length; i++) {
          var el = stale[i];
          var rec = record.get(el);
          if (rec) { rec.timg = null; rec.timgBg = null; }
          if (el.removeAttribute) el.removeAttribute("data-noir-timg");
        }
      } catch (_) {}
    }
  }

  // Core finished (re)writing a stylesheet: computed colours changed without any element mutation. Re-plan the regions
  // near the viewport; far regions re-plan lazily. Backoff (300 ms -> 10 s) because CSS-in-JS apps complete styles
  // indefinitely; nothing runs while hidden (one catch-up on becoming visible).
  var restyleTimer = null, lastRestyleAt = -1e9, restyleCount = 0, restylePendingHidden = false;
  function restyled(immediate) {
    if (!active) return;
    if (document.visibilityState === "hidden") { restylePendingHidden = true; return; }
    if (restyleTimer) return;
    var n = restyleCount;
    var minGap = immediate ? 0 : (n < 10 ? 300 : n < 30 ? 1000 : n < 60 ? 3000 : 10000);
    var wait = Math.max(immediate ? 0 : 120, minGap - (now() - lastRestyleAt));
    restyleTimer = setTimeout(function () {
      restyleTimer = null;
      if (!active) return;
      // r26: never re-audit during a transient sheet:false window where --noir-o-bg is absent across the DOM.
      if (!hasActiveCoreSheet(document)) return;
      // Core may swap its theme by rewriting a sheet with no lifecycle event: a changed root theme is a switch, not a re-plan.
      var tv = readThemeVarsFresh(document);
      if (tv && (tv.bg !== themeVars.bg || tv.text !== themeVars.text || tv.isLightTheme !== themeVars.isLightTheme)) { scheduleActivate(); return; }
      lastRestyleAt = now(); restyleCount++;
      diagRestyleBurst++;
      if (diagEnabled && (now() - diagRestyleLastLog >= 1000)) { diagRestyleLastLog = now(); diagRecord("lifecycle", { ev: "restyled", n: restyleCount, burst: diagRestyleBurst }, "restyled"); diagRestyleBurst = 0; }
      gen++;
      requeueNear();
      schedule();
    }, wait);
  }
  try {
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "hidden" && restylePendingHidden && active) { restylePendingHidden = false; restyled(false); }
    }, { passive: true });
    // r47: a stylesheet that arrives after activation (a late <link>, possibly one Core cannot fetch) restyles the page
    // with no DOM change in the body: what is near is planned again once it has loaded.
    document.addEventListener("load", function (ev) {
      var t = ev && ev.target;
      if (t && t.tagName === "LINK" && /stylesheet/i.test(t.rel || "") && !(t.classList && t.classList.contains("noir"))) restyled(false);
    }, true);
  } catch (_) {}

  // =====================================================================================================
  // Regions: the DOM split into <= REGION_MAX-element subtrees, each observed by IntersectionObserver.
  // A "shallow" region covers only its root (its children are regions of their own).
  // =====================================================================================================
  function newMediaIO() { return new IntersectionObserver(onMediaIntersect, { rootMargin: "0px", threshold: [0.01, 0.3, 0.6, 0.95] }); }
  function ensureIO() {
    if (regionIO || typeof IntersectionObserver === "undefined") return;
    regionIO = new IntersectionObserver(onRegionIntersect, { rootMargin: "100% 0px 100% 0px" });
    mediaIO = newMediaIO();
    verifyIO = new IntersectionObserver(function (entries) {
      if (!active) return;
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        try { verifyIO.unobserve(entries[i].target); } catch (_) {}
        imageJobs.push({ el: entries[i].target, inView: true });
      }
      schedule();
    }, { rootMargin: "0px", threshold: 0.5 });
  }
  function makeRegion(el, deep) {
    var r = regionOf.get(el);
    if (r) { if (deep && !r.deep) { r.deep = true; r.gen = 0; } return r; }
    r = { el: el, deep: deep, gen: 0, near: false, dist: 1e9, patch: null };
    regionOf.set(el, r);
    regions.add(r);
    
    if (regionIO) regionIO.observe(el); else { r.near = true; r.dist = 0; }
    return r;
  }
  function subtreeSize(el) { try { return el.getElementsByTagName("*").length; } catch (_) { return 0; } }
  // Top-down split. Native getElementsByTagName length is a fast C++ walk (O(n * depth) overall, ~1 ms per 8k nodes).
  function buildRegionsFor(root) {
    if (!root || root.nodeType !== 1) return;
    ensureIO();
    var stack = [root];
    while (stack.length) {
      var el = stack.pop();
      if (!el || el.nodeType !== 1 || SKIP_TAGS[el.tagName]) continue;
      var n = subtreeSize(el);
      if (n <= REGION_MAX || el.tagName === "svg" || el.tagName === "SVG") { makeRegion(el, true); continue; }
      makeRegion(el, false);
      for (var c = el.lastElementChild; c; c = c.previousElementSibling) stack.push(c);
    }
  }
  function regionContaining(el) {
    for (var n = el, d = 0; n && d < 200; d++) {
      var r = regionOf.get(n);
      if (r && (r.deep || n === el)) return r;
      n = n.parentElement || (n.parentNode && n.parentNode.host) || null;
    }
    return null;
  }
  function viewportDist(rect) {
    var h = window.innerHeight || 800;
    // No box (display: none subtrees: menus, inactive swatch sets) paints nothing: far, not "at the top of the screen"
    // (persol: ~2k hidden regions measured as distance 0 jumped ahead of the visible product grid every slice).
    if (!rect || (rect.width === 0 && rect.height === 0)) return 1e9;
    return rect.bottom < 0 ? -rect.bottom : rect.top > h ? rect.top - h : 0;
  }
  function onRegionIntersect(entries) {
    if (!active) return;
    var any = false;
    for (var i = 0; i < entries.length; i++) {
      var r = regionOf.get(entries[i].target);
      if (!r) continue;
      var br = entries[i].boundingClientRect;
      if (!entries[i].isIntersecting && !r.contentsChecked && br && (br.width === 0 || br.height === 0)) {
        r.contentsChecked = true;
        // display: contents has no box, and a collapsed wrapper (a 0-px static parent of position: fixed / absolute
        // content, e.g. a cookie banner mounted at the end of <body>) sits where its content isn't: in both cases
        // IntersectionObserver reports the wrong box, so observe the children instead.
        // (A zero-area box with element children covers both cases; no style read is needed — persol forced ~5k.)
        if (r.el.firstElementChild) {
          r.deep = false; r.near = true; enqueue(r); any = true;
          for (var ch = r.el.firstElementChild; ch; ch = ch.nextElementSibling) buildRegionsFor(ch);
          continue;
        }
      }
      r.near = entries[i].isIntersecting;
      r.dist = viewportDist(entries[i].boundingClientRect);
      if (r.near && (r.gen !== gen || r.patch)) { enqueue(r); any = true; }
    }
    if (any) schedule();
  }
  function enqueue(r) { if (!r.queued) { r.queued = true; queue.push(r); } }
  function requeueNear() { regions.forEach(function (r) { if (r.near && r.el.isConnected) enqueue(r); }); }
  // r46: coverage audit. Mutation records are the fast path for new content, but a page can bring content in ways the
  // observer never reports to us (a swapped <body>, a subtree adopted from a template or another document, a shadow
  // root attached after its host was planned). A few points across the window are checked: what is painted there must
  // belong to a region, or a region is built for it and planned. Cheap (16 hit tests), run after activation, on scroll
  // idle and with the periodic prune.
  function auditCoverage() {
    if (!active || !document.body || typeof document.elementFromPoint !== "function") return;
    if (document.body !== observedBody) startObservers();
    var w = window.innerWidth || 0, h = window.innerHeight || 0, added = 0;
    for (var yi = 1; yi <= 4 && added < 8; yi++) for (var xi = 1; xi <= 4 && added < 8; xi++) {
      var e = null;
      try { e = document.elementFromPoint(w * xi / 5, h * yi / 5); } catch (_) {}
      if (!e || e === document.documentElement || e === document.body || SKIP_TAGS[e.tagName] || regionContaining(e)) continue;
      var top = e;
      for (var p = parentOf(top); p && p !== document.body && p !== document.documentElement && !regionOf.get(p); p = parentOf(p)) top = p;
      if (!top.isConnected) continue;
      buildRegionsFor(top); added++;
    }
    if (added) { gen++; requeueNear(); diagRecord("lifecycle", { ev: "coverage", n: added }, "coverage"); schedule(); }
  }
  // r51: the last word on what is on screen. Every model above plans from what it reads at the moment it runs; on a real
  // page that moment can be wrong (USPS's tracking page in the r50 Safari run: its headings, links and accordion bars
  // stayed as Core left them, dark navy on black and white slabs, while the audit logged them for 45 s and nothing
  // planned them again). Once the load settles, after each scroll and with the periodic prune, the window is read as
  // it is painted, not as it was planned: a light opaque box on the dark page, and copy under 3:1 on its opaque ground,
  // are planned again from fresh state; copy that is still under the floor after that takes the floor colour against
  // the ground it is actually painted on. Bounded (1500 text nodes, 24 repairs a sweep, 3 a box), never over media.
  var sweepSeen = new WeakMap(), lastSweep = 0;
  function repairSweep(force) {
    if (!active || !themeVars || themeVars.isLightTheme || !document.body) return;
    var t = now();
    if (!force && t - lastSweep < 1200) return;
    lastSweep = t;
    var w = window.innerWidth || 0, h = window.innerHeight || 0, fixes = 0, boxes = new Set();
    var tw = null;
    try { tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); } catch (_) { return; }
    var n, visited = 0, done = new Set();
    while ((n = tw.nextNode()) && visited < 1500 && fixes < 24) {
      visited++;
      var e = n.parentElement;
      if (!e || done.has(e) || SKIP_TAGS[e.tagName] || !/\S/.test(n.nodeValue || "")) continue;
      done.add(e);
      try {
        var r = e.getBoundingClientRect();
        if (r.bottom < -h * 0.5 || r.top > h * 1.5 || r.right < 0 || r.left > w || r.width < 4 || r.height < 4) continue;
        if (e.closest && e.closest(SKIP_SUBTREE_SELECTOR)) continue;
        var ecs = getComputedStyle(e);
        if (ecs.visibility !== "visible" || parseFloat(ecs.opacity) < 0.3 || ecs.display === "none") continue;
        var fg = parseColor(ecs.webkitTextFillColor && ecs.webkitTextFillColor !== ecs.color ? ecs.webkitTextFillColor : ecs.color);
        if (!fg || fg.a < 0.3 || invertedAncestor(e, true)) continue;
        var painter = null, pcs = null;
        for (var a = e, d = 0; a && a.nodeType === 1 && d < 14 && a !== document.documentElement; a = flatParent(a), d++) {
          var acs = getComputedStyle(a), bc = parseColor(acs.backgroundColor);
          if (/^(IMG|VIDEO|CANVAS|PICTURE|SVG|svg)$/.test(a.tagName) || (acs.backgroundImage && acs.backgroundImage !== "none") || (bc && bc.a >= 0.5)) { painter = a; pcs = acs; break; }
        }
        if (!painter || !pcs) continue;
        var pbc = parseColor(pcs.backgroundColor);
        // Where Noir painted the box itself, its own colour is what shows: a shade is an inset over a background no
        // declaration could win (a closed component's !important host), so the computed background is not what is seen.
        var prc = record.get(painter);
        if (prc && prc.ovBg && prc.bgVal && !prc.bgLost && painter.hasAttribute("data-noir-surface")) { var own = parseColor(prc.bgVal); if (own && own.a >= 0.6) pbc = own; }
        if (!pbc || pbc.a < 0.6 || (pcs.backgroundImage && pcs.backgroundImage !== "none") || /^(IMG|VIDEO|CANVAS|PICTURE|SVG|svg)$/.test(painter.tagName)) continue;
        // A see-through ground (a price pill over a photo, Etsy r50 run) is read over both poles of whatever lies under it.
        var grounds = pbc.a >= 0.97 ? [pbc] : [blend(pbc, BLACK), blend(pbc, WHITE)];
        // A light box Core and Noir both left light (an unread stylesheet's white panel): planned again from fresh state.
        if (pbc.a >= 0.97 && relativeLuminance(pbc) > 0.4 && painter !== document.body && !boxes.has(painter) && !painter.hasAttribute("data-noir-timg") && !painter.hasAttribute("data-noir-surface")) {
          boxes.add(painter);
          var pn = sweepSeen.get(painter) || 0;
          if (pn < 3) { sweepSeen.set(painter, pn + 1); layerCache.delete(painter); var PL = layerOf(painter); if (PL.cs) { planSurface(painter, PL); planInk(painter, PL); } fixes++; }
          continue;   // its copy is judged on the next sweep, against what the box became
        }
        var cr = minContrastOver(fg, fg.a, grounds);
        if (cr >= 3) continue;
        // The author's own pairing, where it is known, says whether the copy was meant to read (faint placeholders,
        // disabled labels stay faint).
        var aFg = authorFg(e, ecs), aBgS = (pcs.getPropertyValue("--noir-o-bg") || "").trim(), aBg = aBgS ? parseColor(aBgS) : null;
        if (aFg && aBg && aBg.a >= 0.9 && contrastRatio(blendOver(aFg, aFg.a, aBg), aBg) < 3) continue;
        var k = sweepSeen.get(e) || 0;
        if (k >= 3) continue;
        sweepSeen.set(e, k + 1);
        fixes++;
        var rec = record.get(e);
        if (rec && rec.hidden) continue;   // r52: copy the author hid in its ground's colour stays hidden
        // Copy the picture model owns was judged against the ground it had then (Etsy r50 run: a cream price pill Core
        // darkened after the verdict, black prices on it). The picture model judges it again from fresh layers; only a
        // last try that still reads under 3:1 takes the forced colour below.
        if (rec && rec.over && k >= 1) continue;   // r52: judged again once, never forced against a page it is not on
        if (rec && rec.over && k < 2) { if (rec.overM) { try { mediaScanned.delete(rec.overM); } catch (_) {} } rec.over = false; rec.overM = null; overMedia.delete(e); releaseCopyScrims(e, rec); layerCache.delete(e); layerCache.delete(painter); patchNode(e); continue; }
        // Copy over a picture the walk above cannot see (a sibling picture under positioned copy: Etsy's interest-card titles,
        // dark on a pink photo, were forced grey against the black page in the r51 run): the picture model's.
        if (!(rec && rec.over)) { var omS = null; try { layerCache.delete(e); omS = overlayMediaUnder(e, layerOf(e)); } catch (_) {} if (omS) { if (k < 1) patchNode(e); continue; } }
        var before = rec ? rec.fg : null;
        layerCache.delete(e); layerCache.delete(painter);
        if (e.shadowRoot) continue;
        planText(e, layerOf(e));
        rec = record.get(e);
        if (rec && rec.fg && rec.fg !== before) { var pf = parseColor(rec.fg); if (pf && minContrastOver(pf, pf.a, grounds) >= 3) continue; }
        var target = aaTarget(ecs);
        // Copy the author drew crisp (>= 4.5:1) is not left at the bare floor: the text floor's dark-theme 7 / 5.5.
        if (aFg && aBg && aBg.a >= 0.9 && contrastRatio(blendOver(aFg, aFg.a, aBg), aBg) >= 4.5 && relativeLuminance(grounds[0]) < 0.4) target = Math.max(target, 7);
        var pick = adaptiveContrastColor(fg, 1, grounds, target + 0.1, relativeLuminance(grounds[0]) < 0.4);
        if (pick) queueFg(e, rgbStr({ r: pick.r, g: pick.g, b: pick.b, a: 1 }), fg);
        if (diagEnabled) diagRecord("lifecycle", { ev: "sweep-fix", el: diagSel(e), c: rgbStr(fg), on: rgbStr(pbc), to: pick ? rgbStr(pick) : null }, "swf:" + diagSel(e));
      } catch (_) {}
    }
    if (fixes) { flushWrites(); schedule(); }
  }
  // r48: what the user still sees wrong, written into the diagnostics log with the element details a Web Inspector would
  // give (Gemini's Safari runs cannot open the inspector): a grid of points across the window, each resolved to the
  // deepest element under it (through open shadow roots); a light painted box on the dark page, a large picture Noir
  // left as drawn, or copy under 3:1 against the box it sits on is logged with its chain of ancestors (tag, classes,
  // computed background, background picture, colour, filter, opacity and Noir's attributes), the shadow hosts crossed and
  // whether Noir's sheet is in its root. Local only (the diagnostics store), never sent anywhere; off with Capture.
  var lastDiagAudit = 0;
  function deepAt(x, y) {
    var e = null;
    try { e = document.elementFromPoint(x, y); } catch (_) {}
    for (var d = 0; e && e.shadowRoot && d < 12; d++) {
      var inner = null;
      try { inner = e.shadowRoot.elementFromPoint(x, y); } catch (_) {}
      if (!inner || inner === e) break;
      e = inner;
    }
    return e;
  }
  function flatParent(e) {
    if (e.assignedSlot) return e.assignedSlot;
    if (e.parentElement) return e.parentElement;
    var r = e.getRootNode ? e.getRootNode() : null;
    return r && r.host ? r.host : null;
  }
  function auditInfo(e) {
    var cs = getComputedStyle(e), o = { el: diagSel(e), bg: cs.backgroundColor, c: cs.color };
    if (cs.backgroundImage && cs.backgroundImage !== "none") o.bi = String(cs.backgroundImage).slice(0, 90);
    if (cs.filter && cs.filter !== "none") o.f = String(cs.filter).slice(0, 60);
    if (cs.opacity !== "1") o.o = cs.opacity;
    var tf = cs.webkitTextFillColor;
    if (tf && tf !== cs.color) o.tf = tf;
    var at = [];
    for (var i = 0; i < DATA_ATTRS.length; i++) if (e.hasAttribute(DATA_ATTRS[i])) at.push(DATA_ATTRS[i].replace("data-noir-", "") + "=" + e.getAttribute(DATA_ATTRS[i]));
    if (at.length) o.n = at.join(" ");
    if (e.tagName === "IMG" || isImageInput(e)) { o.src = diagSrcTail(e) || null; o.alt = e.getAttribute("alt"); if (e.naturalWidth) o.nat = e.naturalWidth + "x" + e.naturalHeight; }
    var r = e.getRootNode ? e.getRootNode() : null;
    if (r && r.nodeType === 11) {
      var st = null;
      try { st = r.querySelector("style[" + STYLE_ATTR + "]"); } catch (_) {}
      o.root = st ? (st.sheet ? "shadow+sheet" : "shadow+blocked") : "shadow-nosheet";
    }
    return o;
  }
  function auditChain(e, n) {
    var out = [];
    for (var a = e, d = 0; a && a.nodeType === 1 && d < n && a !== document.documentElement; a = flatParent(a), d++) out.push(auditInfo(a));
    return out;
  }
  function diagAudit() {
    if (!diagEnabled || !active || !themeVars || themeVars.isLightTheme || !document.body) return;
    var t = now();
    if (t - lastDiagAudit < 3000) return;
    lastDiagAudit = t;
    var w = window.innerWidth || 0, h = window.innerHeight || 0, logged = 0, seen = new Set();
    for (var yi = 0; yi < 5 && logged < 10; yi++) for (var xi = 0; xi < 7 && logged < 10; xi++) {
      var x = w * (xi + 0.5) / 7, y = h * (yi + 0.5) / 5;
      var e = deepAt(x, y);
      if (!e || e === document.documentElement || e === document.body || seen.has(e) || SKIP_TAGS[e.tagName]) continue;
      seen.add(e);
      try {
        // The box painted under the point: the nearest flat-tree ancestor with a picture or an opaque colour.
        var painter = null, pcs = null;
        for (var a = e, d = 0; a && a.nodeType === 1 && d < 14 && a !== document.documentElement; a = flatParent(a), d++) {
          var acs = getComputedStyle(a), bc = parseColor(acs.backgroundColor);
          if (/^(IMG|VIDEO|CANVAS)$/.test(a.tagName) || isImageInput(a) || (acs.backgroundImage && acs.backgroundImage.indexOf("url(") >= 0) || (bc && bc.a >= 0.5)) { painter = a; pcs = acs; break; }
        }
        if (!painter || seen.has(painter)) continue;
        var pr = painter.getBoundingClientRect(), area = pr.width * pr.height, vpA = Math.max(1, w * h);
        var pbc = parseColor(pcs.backgroundColor), why = null;
        if (/^(IMG|VIDEO|CANVAS)$/.test(painter.tagName) || isImageInput(painter)) {
          if (area >= 0.02 * vpA && !painter.hasAttribute("data-noir-timg")) why = "picture-as-drawn";
        } else if (pbc && pbc.a >= 0.5 && relativeLuminance(pbc) > 0.4 && area >= 0.004 * vpA) why = "light-box";
        else if (pcs.backgroundImage && pcs.backgroundImage.indexOf("url(") >= 0 && area >= 0.02 * vpA && !painter.hasAttribute("data-noir-surface")) why = "bg-picture-as-drawn";
        if (!why && hasDirectText(e) && pbc && pbc.a >= 0.9) {
          var ecs = getComputedStyle(e), fg = parseColor(ecs.webkitTextFillColor && ecs.webkitTextFillColor !== ecs.color ? ecs.webkitTextFillColor : ecs.color);
          if (fg && fg.a > 0.3 && contrastRatio(blendOver(fg, fg.a, pbc), pbc) < 3) why = "low-contrast";
        }
        if (!why) continue;
        seen.add(painter);
        logged++;
        diagRecord("audit", { why: why, at: Math.round(x) + "," + Math.round(y), box: Math.round(pr.width) + "x" + Math.round(pr.height), hit: auditChain(e, 5), painter: painter === e ? null : auditChain(painter, 3) }, "aud:" + why + ":" + diagSel(e) + ":" + diagSel(painter));
      } catch (_) {}
    }
    if (logged < 10) auditCopy(w, h, seen, 10 - logged);
  }
  // r49: the grid above misses copy between its points (Student Aid's dark paragraph on its darkened band, r48 Safari
  // run). Every visible line of copy in the window is checked once: copy under 3:1 on its opaque ground, dark copy over a
  // picture or canvas on the dark page, and a control whose light author fill became the page (no shape left).
  function auditCopy(w, h, seen, budget) {
    var tw = null;
    try { tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); } catch (_) { return; }
    var n, visited = 0, done = new Set(), out = [];
    while ((n = tw.nextNode()) && visited < 2500 && out.length < budget) {
      visited++;
      var e = n.parentElement;
      if (!e || done.has(e) || seen.has(e) || SKIP_TAGS[e.tagName] || !/\S\S/.test(n.nodeValue || "")) continue;
      done.add(e);
      try {
        var r = e.getBoundingClientRect();
        if (r.bottom < 0 || r.top > h || r.right < 0 || r.left > w || r.width < 4 || r.height < 4) continue;
        var ecs = getComputedStyle(e);
        if (ecs.visibility !== "visible" || parseFloat(ecs.opacity) < 0.3) continue;
        var fg = parseColor(ecs.webkitTextFillColor && ecs.webkitTextFillColor !== ecs.color ? ecs.webkitTextFillColor : ecs.color);
        if (!fg || fg.a < 0.3) continue;
        if (invertedAncestor(e, true)) fg = flipRGB(fg);   // r50: read as shown, through the negatives above it
        var painter = null, pcs = null, ctrl = null;
        for (var a = e, d = 0; a && a.nodeType === 1 && d < 14 && a !== document.documentElement; a = flatParent(a), d++) {
          var acs = getComputedStyle(a), bc = parseColor(acs.backgroundColor);
          if (!ctrl && (a.tagName === "BUTTON" || a.tagName === "A" || (a.getAttribute && a.getAttribute("role") === "button"))) ctrl = { el: a, cs: acs };
          if (/^(IMG|VIDEO|CANVAS)$/.test(a.tagName) || (acs.backgroundImage && acs.backgroundImage.indexOf("url(") >= 0) || (bc && bc.a >= 0.5)) { painter = a; pcs = acs; break; }
        }
        var why = null;
        var pbc = pcs ? parseColor(pcs.backgroundColor) : null;
        var media = painter && (/^(IMG|VIDEO|CANVAS)$/.test(painter.tagName) || (pcs.backgroundImage && pcs.backgroundImage.indexOf("url(") >= 0));
        if (pbc && pbc.a >= 0.9 && contrastRatio(blendOver(fg, fg.a, pbc), pbc) < 3) why = "low-contrast";
        else if (media && relativeLuminance(fg) < 0.18) why = "dark-copy-over-media";
        else if (ctrl && ctrl.el !== painter) {
          var ob = parseColor((ctrl.cs.getPropertyValue("--noir-o-bg") || "").trim()), cb = parseColor(ctrl.cs.backgroundColor);
          var bw = parseFloat(ctrl.cs.borderTopWidth) || 0, bcol = parseColor(ctrl.cs.borderTopColor);
          if (ob && ob.a >= 0.5 && relativeLuminance(ob) > 0.6 && (!cb || cb.a < 0.1) && !(bw >= 1 && bcol && bcol.a > 0.3 && relativeLuminance(bcol) > 0.05)) why = "flat-control";
          // An outlined control whose author outline read on the author's page and now vanishes on the dark page.
          var obd = parseColor((ctrl.cs.getPropertyValue("--noir-o-bd") || "").trim());
          if (!why && bw >= 1 && obd && obd.a > 0.3 && contrastRatio(blendOver(obd, obd.a, WHITE), WHITE) >= 3 && (!bcol || bcol.a < 0.3 || contrastRatio(blendOver(bcol, bcol.a, BLACK), BLACK) < 1.5)) why = "lost-outline";
        }
        if (!why) continue;
        out.push(e);
        diagRecord("audit", { why: why, at: Math.round(r.left) + "," + Math.round(r.top), box: Math.round(r.width) + "x" + Math.round(r.height), c: rgbStr(fg), hit: auditChain(e, 5), painter: painter && painter !== e ? auditChain(painter, 3) : null, ctrl: why === "flat-control" ? auditChain(ctrl.el, 2) : null }, "aud:" + why + ":" + diagSel(e));
      } catch (_) {}
    }
  }
  function pruneRegions() {
    regions.forEach(function (r) {
      if (!r.el.isConnected) { regions.delete(r); regionOf.delete(r.el); if (regionIO) { try { regionIO.unobserve(r.el); } catch (_) {} } }
    });
  }

  // =====================================================================================================
  // Scheduler: one read slice right after each paint (<= CHUNK_BUDGET_MS), writes at slice end.
  // =====================================================================================================
  function schedule(fromSlice) {
    if (sliceHandle || !active) return;
    pruneTracked(false);
    chained = !!fromSlice;
    sliceHandle = nextFramePostPaint(runSlice);
  }
  function viewportWork() {
    if (imageJobs.length || mediaQueue.length) return true;
    if (cursor) return !(cursor.region.dist > 0);
    return queue.length > 0 && !(queue[0].dist > 0);
  }
  function hasWork() { return !!(cursor || queue.length || mediaQueue.length || imageJobs.length || earlyMedia.size); }
  // r15b — benchmark #36 ("zero getComputedStyle calls during pure scroll ticks"): no planning while the page scrolls.
  // Work waits until the scroll has been quiet for SCROLL_QUIET_MS; the one exception is the verdict for an <img> already
  // on screen, which would otherwise show undecided for the rest of the gesture. Regions are planned a viewport ahead
  // (regionIO 100% margin) at rest, so a scroll of up to a screen finds them planned.
  // Only the page's own scroll and scrollers of at least a quarter of the viewport count: a ticker or carousel that
  // scrolls itself without end would otherwise starve planning. Past 4 s of continuous deferral one normal slice runs.
  var SCROLL_QUIET_MS = 150, SCROLL_MAX_DEFER_MS = 4000, lastScrollAt = -1e9, quietTimer = 0, busySince = -1;
  function noteScroll(ev) {
    var t = ev && ev.target;
    if (t && t.nodeType === 1 && t !== document.documentElement && t !== document.body) {
      try { if (t.clientWidth * t.clientHeight < 0.25 * (window.innerWidth || 0) * (window.innerHeight || 0)) return; } catch (_) { return; }
    }
    lastScrollAt = now();
    if (active && stickyOver.size) schedule();   // the sticky copy is re-checked once the scroll stops
    if (active) { settleView++; finalSoon(); }   // r62: copy that comes on screen is settled once the scroll stops
  }
  function scrollBusy() {
    var t = now(), q = t - lastScrollAt;
    if (q >= SCROLL_QUIET_MS) { busySince = -1; return false; }
    if (busySince < 0) busySince = t;
    else if (t - busySince > SCROLL_MAX_DEFER_MS) { busySince = t; return false; }
    if (!quietTimer) quietTimer = setTimeout(function () { quietTimer = 0; schedule(); }, SCROLL_QUIET_MS - q + 5);
    return true;
  }
  function vpPictureFirst() {
    for (var ji = 0; ji < imageJobs.length && ji < 80; ji++) {
      var jb = imageJobs[ji];
      // Pictures only (an undecided product shot is a light plate); inline svg waits the 150 ms for the scroll to stop.
      if (jb.el && jb.el.tagName === "IMG" && !jb.glyph && jb.el.isConnected && viewportDist(jb.el.getBoundingClientRect()) === 0) { if (ji) { imageJobs.splice(ji, 1); imageJobs.unshift(jb); } jb.vp = true; return true; }
    }
    return false;
  }
  function runSlice() {
    sliceHandle = null;
    if (!active) return;
    // r58: no planning while a screen read has its grounds on pictures: a pass in that window judged a CSS picture's box
    // by the read's grey ground (gave it a surface write, and its own verdict then never came). The read is short.
    if (SCR && SCR.styledN > 0) { setTimeout(function () { if (active) schedule(); }, 40); return; }
    if (scrollBusy()) {
      var td = now() + CHUNK_BUDGET_MS, ran = false;
      try { while (now() < td && vpPictureFirst()) { runImageJob(imageJobs.shift()); ran = true; } } catch (_) {}
      if (ran) { flushWrites(); if (vpPictureFirst()) schedule(true); }
      return;
    }
    if (stickyOver.size && lastScrollAt > stickyCheckAt) { try { recheckStickyCopy(); } catch (_) {} }
    var t0 = now();
    // Pay whatever style/layout the page left pending up front (measured apart from engine time).
    try { void document.documentElement.offsetWidth; } catch (_) {}
    var t1 = now();
    var deadline = t1 + CHUNK_BUDGET_MS;
    try {
      // Viewport first: distances are re-read now (IntersectionObserver only reports crossings of the 100% margin, so a
      // region scrolled from "near" into view would keep a stale distance), and work for what is on screen — verify
      // jobs, image loads, copy over media — runs before any walk of a region outside the viewport.
      if (!cursor && queue.length > 1) {
        for (var qi = 0; qi < queue.length && qi < 200; qi++) queue[qi].dist = viewportDist(queue[qi].el.getBoundingClientRect());
        queue.sort(function (a, b) { return a.dist - b.dist; });
      }
      var far = cursor ? viewportDist(cursor.region.el.getBoundingClientRect()) > 0 : !queue.length || queue[0].dist > 0;
      // Verdicts for images on screen (decoded, loaded, scrolled in) go before any region walk.
      if (imageJobs.length) {
        var vpJobs = [], rest = [];
        for (var ji = 0; ji < imageJobs.length; ji++) {
          var jb = imageJobs[ji];
          if (ji < 80 && jb.el && jb.el.isConnected && viewportDist(jb.el.getBoundingClientRect()) === 0) { jb.vp = true; vpJobs.push(jb); }
          else rest.push(jb);
        }
        imageJobs = vpJobs.concat(rest);
      }
      while (now() < deadline) {
        if (imageJobs.length && imageJobs[0].vp) { runImageJob(imageJobs.shift()); continue; }
        var first = far || (!cursor && !queue.length);
        // r11 — copy over on-screen media is judged before the rest of the on-screen walk: Core has already recoloured
        // it for a dark page, which over a light photo is near-invisible (dark copy lightened onto a light hero). Waiting
        // for the whole viewport walk left it so for ~1 s on an idle machine and 2.5 s+ under load. The walk may still
        // repaint a layer between the copy and the media, so each early verdict is judged once more after the walk.
        if (mediaQueue.length && (!first || !imageJobs.length)) {
          var EM = mediaQueue.shift();
          if (!first && EM && EM.isConnected && !earlyMedia.has(EM)) earlyMedia.add(EM);
          scanMedia(EM); continue;
        }
        if (first && earlyMedia.size) {
          earlyMedia.forEach(function (m) { if (m.isConnected && mediaQueue.indexOf(m) === -1) mediaQueue.push(m); });
          earlyMedia.clear(); continue;
        }
        if (first && imageJobs.length) { runImageJob(imageJobs.shift()); continue; }
        if (cursor) { stepCursor(deadline); continue; }
        if (queue.length) { var nx = queue.shift(); far = nx.dist > 0; startRegion(nx); continue; }
        break;
      }
    } catch (e) {
      cursor = null;
      
    }
    flushWrites();
    
    if (hasWork()) {
      catchSpent += now() - t0;
      if (frameGap > CATCH_GAP_MS && catchSpent < frameGap * CATCH_SHARE && viewportWork()) { sliceHandle = starvedFrame ? CATCH_SYNC : nextTask(runSlice); return; }
      schedule(true);
    } else finalSoon();
  }
  // r60: the final check runs once the engine is idle (no planning queued, no screen read running) and the page has been
  // still for a moment: every pass that settles leads to one look at what is actually on screen.
  // r62 — the settle check. The copy's colour is chosen by one pass against the ground it expects (a surface another
  // pass will paint: a lift, a scrim, an author ground restored); when that other pass then decides otherwise or does
  // not run, the copy keeps a colour chosen for a ground that is not there (ESPN's duration badges: dark ink chosen for
  // a lifted grey pill whose lift was then dropped; the pill stayed Core's see-through black). Once the engine is idle,
  // every line of copy on the page (on screen or not) is checked against the ground its boxes' computed styles paint
  // NOW: their background colours composited down to the first opaque one, and, where a picture lies under the copy, the
  // whole range of what that picture could be (black to white). A colour that reads on none of that range is replaced by
  // the polarity that reads across all of it, and the colour owner keeps it while those boxes paint the same.
  function insetFill(e, cs) {
    var bs = cs.boxShadow;
    if (!bs || bs === "none" || bs.indexOf("inset") === -1) return null;
    var parts = bs.split(/,(?![^(]*\))/), r = null;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.indexOf("inset") === -1) continue;
      var col = parseColor((p.match(/(rgba?|oklch|oklab|hsla?|lab|lch|color)\([^)]*\)|#[0-9a-fA-F]{3,8}/) || [""])[0]);
      var nums = p.replace(/(rgba?|oklch|oklab|hsla?|lab|lch|color)\([^)]*\)/, "").match(/-?[\d.]+px/g) || [];
      if (!col || col.a < 0.01 || nums.length < 4) continue;
      if (!r) r = e.getBoundingClientRect();
      if (parseFloat(nums[3]) >= 0.5 * Math.min(r.width, r.height)) return col;
    }
    return null;
  }
  function rangeWorst(c, R) { return Math.min(contrastRatio(c, R.lo), contrastRatio(c, R.hi)); }
  function paintedRange(T, tr) {
    var layers = [], unknown = false, base = null;
    for (var e = T, d = 0; e && e.nodeType === 1 && d < 14; e = parentOf(e), d++) {
      if (d > 0 && d < 7 && !unknown && e.querySelectorAll) {
        // a picture laid under the copy inside this box (a thumbnail under its badge): the ground below is unknown
        var ms = e.querySelectorAll("img,video,canvas,picture,svg");
        for (var mi = 0; mi < ms.length && mi < 8; mi++) {
          var m = ms[mi];
          if (m === T || m.contains(T) || T.contains(m)) continue;
          var mr = m.getBoundingClientRect();
          var ox = Math.min(mr.right, tr.right) - Math.max(mr.left, tr.left), oy = Math.min(mr.bottom, tr.bottom) - Math.max(mr.top, tr.top);
          if (ox > 0.6 * tr.width && oy > 0.6 * tr.height && mr.width * mr.height > 4 * tr.width * tr.height) { unknown = true; break; }
        }
        if (unknown) break;
      }
      var cs = layerOf(e).cs;
      if (!cs) continue;
      if (/text/.test(cs.webkitBackgroundClip || cs.backgroundClip || "")) continue;
      var c = parseColor(cs.backgroundColor), bimg = cs.backgroundImage && cs.backgroundImage !== "none" ? cs.backgroundImage : null;
      // an inset shadow that covers the whole box paints over its colour and picture (Noir's own shade is drawn this way,
      // and so are some pages' fills): it is the box's ground
      var fill = insetFill(e, cs);
      if (fill) { layers.push(fill); if (fill.a >= 0.99) { base = fill; break; } }
      if (bimg && bimg.indexOf("url(") !== -1) { if (c && c.a > 0.01) layers.push(c); unknown = true; break; }   // a picture: unknown below
      if (bimg && bimg.indexOf("gradient(") !== -1) {
        // a gradient paints over the colour: its stops bound the ground (their lightest and darkest)
        var gs = gradientStops(bimg) || [];
        if (gs.length) { var glo = gs[0], ghi = gs[0]; for (var gi = 1; gi < gs.length; gi++) { if (relativeLuminance(gs[gi]) < relativeLuminance(glo)) glo = gs[gi]; if (relativeLuminance(gs[gi]) > relativeLuminance(ghi)) ghi = gs[gi]; } layers.push({ r: glo.r, g: glo.g, b: glo.b, a: glo.a == null ? 1 : glo.a, hi: ghi }); }
        if (c && c.a > 0.01) { layers.push(c); if (c.a >= 0.99) { base = c; break; } }   // the colour lies under the gradient
        continue;
      }
      if (c && c.a > 0.01) { layers.push(c); if (c.a >= 0.99) { base = c; break; } }
    }
    // composite the layers over a base; a gradient layer counts at its darkest stop for the low end, its lightest for the high
    function comp(under, top) { var g = under; for (var i = layers.length - 1; i >= 0; i--) { var Lr = top && layers[i].hi ? layers[i].hi : layers[i]; g = blendOver(Lr, Lr.a, g); } return g; }
    if (base) return { lo: comp(base, false), hi: comp(base, true), unknown: false };
    if (unknown) return { lo: comp(BLACK, false), hi: comp(WHITE, true), unknown: true };
    var pg = themeVars && themeVars.bgRgb ? themeVars.bgRgb : BLACK;
    return { lo: comp(pg, false), hi: comp(pg, true), unknown: false };
  }
  // The settle check's decision for one line of copy (pure: tests call it): null to leave it, else the colour and the floor
  // the colour owner holds it to. Unreadable (under 2:1 on the ground the painted styles give): the polarity that reads
  // across the whole range, when it reads clearly better. Below its floor but readable: only on a ground known for
  // certain (no picture, and the boxes under it on screen are its own), its own hue at the lightness that reaches the floor.
  // A known ground must be borne out by the stack (or the tree, off screen) in both cases; a picture's range needs no stack.
  function settleDecide(fg, R, need, ownGround, light, dark) {
    var now = rangeWorst(fg, R);
    if (now >= 2) {
      if (R.unknown || now >= 0.8 * need || !ownGround) return null;
      // the same crisp floor the screen's own fix aims for on a dark ground (7:1), the copy's floor on a light one
      var darkG = relativeLuminance(R.hi) < 0.4, aim = darkG ? Math.max(need, 7) : need;
      var c = pickReadable(fg, [R.lo, R.hi], aim, need), b = c ? rangeWorst(c, R) : 0;
      return b >= need ? { pick: { r: c.r, g: c.g, b: c.b, a: 1 }, need: need } : null;
    }
    if (!R.unknown && !ownGround) return null;   // a known ground the stack may not bear out (a sibling panel): leave it
    var wl = rangeWorst(light, R), wd = rangeWorst(dark, R), best = Math.max(wl, wd);
    if (best < 3.5 || best < now + 1.5) return null;
    return { pick: wl >= wd ? light : dark, need: Math.min(best, need) };
  }
  // Off screen (no stack to read): the same question asked of the tree. Along the path from the copy up to the box whose
  // opaque colour ends the ground, no other box that is laid out of flow (positioned, transformed) overlaps the copy and
  // paints (a colour, a picture, a pseudo panel); none of the path's own pseudo layers paints a panel either.
  function groundIsOwnByTree(T, tr) {
    var overlap = function (r) { return Math.min(r.right, tr.right) - Math.max(r.left, tr.left) > 0.3 * tr.width && Math.min(r.bottom, tr.bottom) - Math.max(r.top, tr.top) > 0.3 * tr.height; };
    for (var X = T, d = 0; X && X.nodeType === 1 && d < 12; X = parentOf(X), d++) {
      for (var ps = 0; ps < 2; ps++) {
        var pc = null; try { pc = getComputedStyle(X, ps ? "::after" : "::before"); } catch (_) {}
        if (pc && pc.content && pc.content !== "none" && pc.content !== "normal" && ((parseColor(pc.backgroundColor) || TRANSPARENT).a > 0.01 || (pc.backgroundImage && pc.backgroundImage !== "none"))) return false;
      }
      var xc = layerOf(X).cs, xb = xc ? parseColor(xc.backgroundColor) : null;
      if (xb && xb.a >= 0.99) return true;   // the box that ends the ground: nothing behind it shows
      var P = parentOf(X), kids = P && P.children || [];
      for (var i = 0; i < kids.length && i < 80; i++) {
        var C = kids[i];
        if (C === X) continue;
        var cc = layerOf(C).cs;
        if (!cc || cc.display === "none" || cc.visibility === "hidden") continue;
        if (cc.position === "static" && (!cc.transform || cc.transform === "none")) continue;
        if (!overlap(C.getBoundingClientRect())) continue;
        if ((parseColor(cc.backgroundColor) || TRANSPARENT).a > 0.01 || (cc.backgroundImage && cc.backgroundImage !== "none")) return false;
        if (C.querySelector && C.querySelector("img,video,canvas,picture,svg")) return false;
      }
    }
    return false;
  }
  // The boxes painted under the copy on screen, top down, until an opaque one: true when every one that paints is the
  // copy or one of its ancestors (the ground paintedRange composes is the ground shown). Off screen: unknown (false).
  function groundIsOwn(T, tr) {
    var cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
    if (!(cx >= 0 && cy >= 0 && cx < innerWidth && cy < innerHeight)) return groundIsOwnByTree(T, tr);
    var root = T.getRootNode && T.getRootNode(), st;
    try { st = (root && root.elementsFromPoint ? root.elementsFromPoint(cx, cy) : document.elementsFromPoint(cx, cy)) || []; } catch (_) { return false; }
    var seen = false;
    for (var i = 0; i < st.length; i++) {
      var x = st[i];
      if (x === T || T.contains(x)) { seen = true; if (x === T) { var tb = parseColor((layerOf(T).cs || {}).backgroundColor); if (tb && tb.a >= 0.99) return true; } continue; }
      if (!seen) { if (x.contains(T)) { seen = true; } else { var c0 = layerOf(x).cs; if (c0 && (parseColor(c0.backgroundColor) || TRANSPARENT).a > 0.01) return false; continue; } }
      if (x === document.documentElement || x === document.body) return true;
      var cs = layerOf(x).cs; if (!cs) continue;
      var c = parseColor(cs.backgroundColor), painted = (c && c.a > 0.01) || (cs.backgroundImage && cs.backgroundImage !== "none");
      if (!painted) continue;
      if (!x.contains(T)) return false;
      if (c && c.a >= 0.99) return true;
    }
    return true;
  }
  var settleView = 0, settleViewDone = 0, flushN = 0, settleGen = -1, settleFixed = 0, settleChecked = 0, settleDbg = { hidden: 0, filt: 0, low: 0, held: 0, ms: 0, runs: 0, ex: [] }, settleLast = 0;
  // Runs in slices of about 12 ms (a long page is never one long frame); true while a run is under way or fixed something.
  var SET = null;
  function settleCheck() {
    if (SET) return true;
    // once per state of the page: after each batch of writes (a later pass may drop the surface a colour was chosen for)
    var skey = gen + ":" + flushN, t0 = performance.now();
    var viewOnly = settleGen === skey;   // the page is as it was at the last full run: only the view moved
    if ((viewOnly && settleViewDone === settleView) || !document.body || themeVars.isLightTheme) return false;
    // at most every 1.5 s within one generation (a page that keeps changing is checked as it settles, not on every batch)
    if (settleGen && String(settleGen).split(":")[0] === String(gen) && t0 - settleLast < 1500) { finalSoon(); return false; }
    settleGen = skey; settleLast = t0; settleViewDone = settleView;
    var tw = null;
    try { tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); } catch (_) { return false; }
    SET = { tw: tw, visited: 0, done: new Set(), fixed: 0, moving: 0, g: gen, ms: 0, view: viewOnly,
      light: parseColor(themeVars && themeVars.text) || { r: 232, g: 232, b: 232, a: 1 }, dark: { r: 17, g: 17, b: 17, a: 1 } };
    settleStep();
    return true;
  }
  function settleStep() {
    var S = SET;
    if (!S) return;
    if (!active || S.g !== gen) { SET = null; return; }
    var t1 = performance.now(), n, light = S.light, dark = S.dark, tw = S.tw, done = S.done;
    while (S.visited < 6000 && done.size < 1500) {
      if (performance.now() - t1 > 12) { S.ms += performance.now() - t1; setTimeout(settleStep, 16); return; }
      n = tw.nextNode();
      if (!n) break;
      S.visited++;
      var e = n.parentElement;
      if (!e || done.has(e) || SKIP_TAGS[e.tagName] || !/\S\S/.test(n.nodeValue || "")) continue;
      done.add(e);
      var tr = textRect(e);
      if (!(tr.width >= 4 && tr.height >= 6)) continue;
      if (S.view && (tr.bottom < 0 || tr.top > innerHeight || tr.right < 0 || tr.left > innerWidth)) continue;   // after a scroll: what is on screen
      var cs = layerOf(e).cs;
      if (!cs || cs.visibility !== "visible" || cs.display === "none") continue;
      if (shownOpacity(e) < 0.95 || invertedAncestor(e, true) || filteredAncestor(e)) { settleDbg.filt++; continue; }
      if ((cs.webkitBackgroundClip || cs.backgroundClip || "").indexOf("text") !== -1) continue;
      var fg = parseColor(cs.webkitTextFillColor) || parseColor(cs.color);
      if (!fg || fg.a < 0.9) continue;
      // drawn in its own ground's colour by the author: hidden on purpose
      var aK = authorFgKnown(e, cs), L = layerOf(e);
      if (aK && contrastRatio(aK, L.auth) < 1.15) { settleDbg.hidden++; continue; }
      settleChecked++;
      var R = paintedRange(e, tr), need = aaTarget(cs), now = rangeWorst(fg, R);
      if (now >= 2 && (R.unknown || now >= 0.8 * need)) continue;   // cheap exit before the stack read
      var dec = settleDecide(fg, R, need, !R.unknown ? groundIsOwn(e, tr) : false, light, dark);
      if (!dec) continue;
      // a colour in the middle of a transition is not the colour the copy will have: look again once it has finished
      try { if (e.getAnimations && e.getAnimations().length) { S.moving++; continue; } } catch (_) {}
      var pick = dec.pick; R.need = dec.need;
      var rec = record.get(e) || {};
      // already the colour owner's word and the boxes paint as then: the write did not take (a rule the page holds): leave it
      if (rec.scrRange && rec.scr === rgbStr(pick) && rec.scrSig === copyGroundSig(e)) { settleDbg.held++; continue; }
      if (settleFixed >= 600) break;
      settleDbg.low++; if (settleDbg.ex.length < 6) settleDbg.ex.push(diagSel(e) + " " + rgbStr(fg) + " " + rgbStr(R.lo) + "/" + rgbStr(R.hi) + " -> " + rgbStr(pick));
      rec.scr = rgbStr(pick); rec.scrFix = rec.scr; rec.scrRange = R; rec.scrSig = copyGroundSig(e); record.set(e, rec);
      if (scrClaims.indexOf(e) === -1) { if (scrClaims.length >= 500) scrClaims.shift(); scrClaims.push(e); }
      queueFg(e, rec.scr, fg, true, false, true);
      S.fixed++; settleFixed++;
      if (diagEnabled) diagRecord("settle-fix", { el: diagSel(e), was: rgbStr(fg), now: rec.scr, lo: rgbStr(R.lo), hi: rgbStr(R.hi), unknown: R.unknown }, "stl:" + diagSel(e));
    }
    S.ms += performance.now() - t1; settleDbg.ms += S.ms; settleDbg.runs++; settleDbg.slice = Math.max(settleDbg.slice || 0, S.ms);
    SET = null;
    if (S.moving) { settleGen = -2; settleDbg.moving = (settleDbg.moving || 0) + S.moving; setTimeout(finalSoon, 900); }
    if (S.fixed) schedule(); else finalSoon();
  }
  var finalTimer = 0;
  function finalSoon() {
    if (finalTimer || !active || !themeVars || themeVars.isLightTheme) return;
    finalTimer = setTimeout(function () {
      finalTimer = 0;
      if (!active) return;
      // r63: the settle check waits only for planning and scrolling. It reads styles, not the screen, so screen reads in
      // flight never hold it back: on a page whose pictures keep the reader busy (ESPN's video row, read once the read
      // queue kept what it had no room for) it waited seconds past the last write and dark digits stayed on the pills.
      if (hasWork() || scrollBusy()) { finalSoon(); return; }
      if (settleCheck()) return;   // r62: the painted styles first (every line, on screen or not), then the screen
      if (SCR.busy || SCR.timer) { finalSoon(); return; }
      if (!screenOn()) return;
      SCR.lastSweep = 0; screenDone();
    }, 900);
  }

  function startRegion(r) {
    r.queued = false;
    if (!r.el.isConnected) { regions.delete(r); return; }
    var patch = r.patch; r.patch = null;
    var full = r.gen !== gen;
    r.gen = gen;
    var roots = full ? [r.el] : (patch ? Array.from(patch) : []);
    if (!roots.length) return;
    // r11 — on-screen media hosts are registered when their region starts, not when the walk reaches them in document
    // order: the copy laid over a hero lower in the viewport is then judged in the first slices (see runSlice).
    if (full && mediaIO) {
      try {
        var ms = r.el.querySelectorAll("img,video,canvas"), vh = window.innerHeight;
        for (var mi = 0; mi < ms.length && mi < 300; mi++) {
          var mb = ms[mi].getBoundingClientRect();
          if (mb.width >= 160 && mb.height >= 90 && mb.bottom > 0 && mb.top < vh) registerMedia(ms[mi]);
        }
      } catch (_) {}
    }
    var stack = [];
    for (var i = roots.length - 1; i >= 0; i--) {
      var el = roots[i];
      if (!el || !el.isConnected) continue;
      // A patch re-plan runs within the same generation: its subtree's cached layers (motion, colours) are stale.
      stack.push({ el: el, motion: -1, shallow: !r.deep && el === r.el, fresh: !full });
    }
    cursor = { region: r, stack: stack };
  }
  function stepCursor(deadline) {
    var st = cursor.stack;
    var n = 0;
    while (st.length) {
      if ((++n & 3) === 0 && now() >= deadline) return;
      var item = st.pop();
      visit(item, st);
    }
    cursor = null;
  }

  // =====================================================================================================
  // Per-element read model
  // =====================================================================================================
  // Rendering parent: slotted light-DOM content paints inside its slot's box (a web-component pill / badge drawn in the
  // shadow tree is its backdrop), so the composed tree is followed, not the host's light-DOM parent.
  function parentOf(el) { return el.assignedSlot || el.parentElement || (el.parentNode && el.parentNode.nodeType === 11 ? el.parentNode.host : null) || null; }
  var TRANSPARENT = { r: 0, g: 0, b: 0, a: 0 };
  var WHITE = { r: 255, g: 255, b: 255, a: 1 }, BLACK = { r: 0, g: 0, b: 0, a: 1 };

  function firstColorIn(str) {
    var m = String(str || "").match(/rgba?\([^)]+\)|hsla?\([^)]+\)|oklch\([^)]+\)|oklab\([^)]+\)|lab\([^)]+\)|lch\([^)]+\)|color\([^)]+\)|#[0-9a-fA-F]{3,8}\b|\b(?:white|black|transparent)\b/g);
    if (!m) return null;
    // Average of the stops (gradient backgrounds).
    var r = 0, g = 0, b = 0, a = 0, k = 0;
    for (var i = 0; i < m.length && i < 8; i++) { var c = parseColor(m[i]); if (c) { r += c.r; g += c.g; b += c.b; a += c.a; k++; } }
    return k ? { r: r / k, g: g / k, b: b / k, a: a / k } : null;
  }
  // The author's own background of `el` (Patch 19 --noir-o-bg, or the original inline style Core leaves in place).
  // Returns { c, unknown }: unknown = an opaque computed background with no author record (UA control defaults, a
  // sheet Core could not read, a shorthand with url()): assumed unchanged, and never used to infer a lost distinction.
  function authorOwnBg(el, cs, cur) {
    var orec = record.get(el);
    var ib = !(orec && orec.bgInl) && el.style && (el.style.backgroundColor || (el.style.background && el.style.background.indexOf("url(") < 0 ? el.style.background : ""));
    if (ib) { var ic = parseColor(ib) || firstColorIn(ib); if (ic) return { c: ic }; }
    var lc = legacyColorAttr(el, "bgcolor");   // HTML-email tables: Core moves bgcolor into its own inline variable
    if (lc) return { c: lc };
    var ob = cs.getPropertyValue("--noir-o-bg");
    if (ob) { ob = ob.trim(); var oc = parseColor(ob) || firstColorIn(ob); if (oc) return { c: oc }; }
    var tag = el.tagName;
    if (tag === "HTML" || tag === "BODY") return { c: TRANSPARENT };
    if (cur && cur.a > 0) {
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return { c: WHITE };
      if (tag === "BUTTON") return { c: { r: 239, g: 239, b: 239, a: 1 } };
      return { c: cur, unknown: true };
    }
    return { c: TRANSPARENT };
  }
  function gradientStops(bi) {
    var m = String(bi).match(/rgba?\([^)]+\)|hsla?\([^)]+\)|oklch\([^)]+\)|oklab\([^)]+\)|lab\([^)]+\)|lch\([^)]+\)|color\([^)]+\)|#[0-9a-fA-F]{3,8}\b/g);
    if (!m) return null;
    var out = [];
    for (var i = 0; i < m.length && out.length < 8; i++) { var c = parseColor(m[i]); if (c) out.push(c); }
    return out.length ? out : null;
  }
  function averageColor(list) {
    var r = 0, g = 0, b = 0, a = 0;
    for (var i = 0; i < list.length; i++) { r += list[i].r; g += list[i].g; b += list[i].b; a += (list[i].a === undefined ? 1 : list[i].a); }
    var n = list.length || 1;
    return { r: r / n, g: g / n, b: b / n, a: a / n };
  }
  // The colour on the line base -> white whose relative luminance first reaches `lum` (hue kept; grey for neutrals,
  // white-ish when the base is darker than any mix can lift, which never happens below lum 1).
  function liftToward(base, lum) {
    if (relativeLuminance(base) >= lum) return { r: base.r, g: base.g, b: base.b, a: 1 };
    var lo = 0, hi = 1, m;
    for (var i = 0; i < 14; i++) {
      var t = (lo + hi) / 2;
      m = { r: base.r + (255 - base.r) * t, g: base.g + (255 - base.g) * t, b: base.b + (255 - base.b) * t, a: 1 };
      if (relativeLuminance(m) >= lum) hi = t; else lo = t;
    }
    return { r: Math.round(base.r + (255 - base.r) * hi), g: Math.round(base.g + (255 - base.g) * hi), b: Math.round(base.b + (255 - base.b) * hi), a: 1 };
  }
  function blend(top, under) {
    if (!top || top.a <= 0) return under;
    if (top.a >= 0.995 || !under) return { r: top.r, g: top.g, b: top.b, a: 1 };
    return blendOver(top, top.a, under);
  }
  function hasUrlImage(bi) { return !!bi && bi !== "none" && bi.indexOf("url(") !== -1; }
  function isRotated(tf) {
    if (!tf || tf === "none") return false;
    var m = tf.match(/matrix(?:3d)?\(([^)]+)\)/);
    if (!m) return false;
    var p = m[1].split(",");
    return Math.abs(parseFloat(p[1]) || 0) > 0.02;
  }
  function animatedTargets() {
    var t = now();
    if (animTargets && t - animTargetsAt < 400) return animTargets;
    animTargetsAt = t;
    animTargets = new WeakSet();
    try {
      var list = document.getAnimations ? document.getAnimations() : [];
      for (var i = 0; i < list.length && i < 400; i++) {
        var a = list[i], eff = a && a.effect, tgt = eff && eff.target;
        if (!tgt || tgt.nodeType !== 1) continue;
        var timing = eff.getComputedTiming ? eff.getComputedTiming() : {};
        var spins = timing.iterations === Infinity;
        // A finite entrance animation that has finished (kept alive only by fill: forwards) no longer moves.
        if (!spins && a.playState === "finished") continue;
        if (!spins && eff.getKeyframes) {
          var kf = eff.getKeyframes();
          for (var k = 0; k < kf.length && !spins; k++) spins = kf[k].transform !== undefined || kf[k].rotate !== undefined;
        }
        if (spins) animTargets.add(tgt);
      }
    } catch (_) {}
    return animTargets;
  }
  // Moving or rotated: CSS animations, WAAPI, transitions with rotation, JS-rotated transforms, loader semantics.
  function ownMotion(el, cs) {
    if (cs.animationName && cs.animationName !== "none" && /infinite/.test(cs.animationIterationCount || "")) return true;
    if (isRotated(cs.transform) || (cs.rotate && cs.rotate !== "none" && cs.rotate !== "0deg")) return true;
    if (animatedTargets().has(el)) return true;
    var role = el.getAttribute && el.getAttribute("role");
    if (role === "progressbar" || (el.getAttribute && el.getAttribute("aria-busy") === "true")) return true;
    var cn = typeof el.className === "string" ? el.className : (el.getAttribute && el.getAttribute("class")) || "";
    return !!cn && MOTION_HINT_RE.test(cn);
  }

  // r49: the strongest author channel for a surface write that did not paint. Only where the author's own inline style
  // sets no background (teardown then only removes what Noir wrote). Returns true when the colour now shows.
  var inlineBgEls = new Set();
  function escalateBg(el, rec, cs, shown, meant) {
    rec.bgInlTried = true;
    var st = el.style;
    if (!st || st.getPropertyValue("background-color") || st.getPropertyValue("background-image") || st.getPropertyValue("background")) { bgLostDiag(el, rec, cs, shown, "author-inline"); return false; }
    var v = rec.bgVal, mark = rec.bg === "mark";
    try {
      st.setProperty("background-color", v, "important");
      if (mark) st.setProperty("background-image", "linear-gradient(" + v + ", " + v + ")", "important");
      // A transition on the background (Etsy's buttons) shows the old colour first: the one Noir just started is finished.
      try { var ans = el.getAnimations ? el.getAnimations() : []; for (var ai = 0; ai < ans.length; ai++) { var tp = ans[ai].transitionProperty; if (tp === "background-color" || tp === "background-image" || tp === "background") ans[ai].finish(); } } catch (_) {}
      var now2 = parseColor(getComputedStyle(el).backgroundColor);
      if (now2 && Math.abs(now2.r - meant.r) <= 6 && Math.abs(now2.g - meant.g) <= 6 && Math.abs(now2.b - meant.b) <= 6) {
        rec.bgInl = true; inlineBgEls.add(el);
        bgLostDiag(el, rec, cs, shown, "inline-paints");
        return true;
      }
      st.removeProperty("background-color"); if (mark) st.removeProperty("background-image");
      bgLostDiag(el, rec, cs, shown, "inline-lost:" + (now2 ? rgbStr(now2) : "?"));
    } catch (_) {}
    return false;
  }
  function dropInlineBg(el) {
    var r = record.get(el);
    if (!inlineBgEls.has(el) && !(r && r.bgInl)) return;
    inlineBgEls.delete(el);
    if (r) { r.bgInl = false; r.bgInlTried = false; }
    try { el.style.removeProperty("background-color"); el.style.removeProperty("background-image"); } catch (_) {}
  }
  // What the log needs to tell why a surface write did not show: does Noir's rule match, is its variable there, is a
  // transition or animation running, and whether an inline declaration painted.
  function bgLostDiag(el, rec, cs, shown, test) {
    if (!diagEnabled) return;
    var lr = el.getRootNode ? el.getRootNode() : null, lst = null;
    try { lst = lr && lr.querySelector ? lr.querySelector("style[" + STYLE_ATTR + "]") : null; } catch (_) {}
    var sel = rec.bg === "swatch" ? "[data-noir-swatch=\"1\"]" : "[data-noir-surface=\"" + rec.bg + "\"]", m = false;
    try { m = el.matches(sel); } catch (_) {}
    diagRecord("lifecycle", { ev: "bg-lost", el: diagSel(el), meant: rec.bgVal, shown: rgbStr(shown), w: rec.bg, test: test, match: m,
      v: (cs.getPropertyValue("--noir-enh-bg") || "").trim() || null, tr: cs.transitionProperty && cs.transitionProperty !== "all" ? cs.transitionProperty : (cs.transitionDuration && cs.transitionDuration !== "0s" ? "all " + cs.transitionDuration : null),
      an: cs.animationName && cs.animationName !== "none" ? cs.animationName : null, inl: (el.getAttribute("style") || "").slice(0, 160) || null,
      root: lr && lr.nodeType === 11 ? "shadow" : "doc", sheet: lr === document ? 1 : (lst ? (lst.sheet ? 1 : 0) : -1), host: lr && lr.host ? diagSel(lr.host) : null }, "bgl:" + test + ":" + diagSel(el));
  }

  // Layer model of `el`: the composited backdrop BEHIND el's content (el's own background included), current and
  // author, plus the nearest media layer (background-image url) when the composite is not yet opaque.
  function layerOf(el) {
    var L = layerCache.get(el);
    if (L && L.g === gen) return L;
    var cs = null;
    try { cs = getComputedStyle(el); } catch (_) {}
    var p = parentOf(el);
    var under = p ? layerOf(p) : null;
    var rec = record.get(el);
    var curOwn = TRANSPARENT, authOwn = TRANSPARENT, unknown = false, media = null, motion = false, gstops = null;
    if (cs) {
      // Our own background writes (lift / swatch / flat / plates / mats) are modelled from the base Core colour.
      curOwn = (rec && rec.ovBg) ? rec.baseBg : (parseColor(cs.backgroundColor) || TRANSPARENT);
      // Our colour write is not what paints (a layered !important rule — Core's own site rules — owns the cascade, or
      // the base was taken mid-transition): the real paint is the surface, and the write is dropped for good (latch).
      // r51: a mark over the author's own inline !important colour is painted by its image layer: that layer is what is
      // checked there (a component's own !important background shorthand removes it too: Reddit's search form).
      var markInl = rec && rec.bg === "mark" && authorInlineImportant(el, "background-color");
      if (rec && rec.ovBg && rec.bgVal && (rec.bg === "lift" || rec.bg === "mark" || rec.bg === "swatch") && !finiteAnimRunning(el) && (markInl || !authorInlineImportant(el, "background-color"))) {
        var shown = parseColor(cs.backgroundColor), meant = parseColor(rec.bgVal);
        if (markInl) { if (!/gradient\(/.test(cs.backgroundImage || "")) shown = shown || TRANSPARENT; else shown = meant; }
        if (shown && meant && (Math.abs(shown.r - meant.r) > 6 || Math.abs(shown.g - meant.g) > 6 || Math.abs(shown.b - meant.b) > 6 || Math.abs(shown.a - meant.a) > 0.05)) {
          if (!scrollBusy()) {
            rec.bgMiss = (rec.bgMiss || 0) + 1;
            // r49: before giving the write up, Noir's colour goes in as an inline !important declaration, which outranks
            // every stylesheet rule (a component's layered !important declared before Noir's layer, Reddit's search bar in
            // the r48 Safari run: written twice, shown black). Kept when it paints; the log records what won either way.
            // r50: the page's component took Noir's attribute and colour off again on its own re-render (Etsy's clg-button:
            // bg-lost with match false and no variable, r49 Safari run). That is not a rule outranking Noir: the write
            // goes back on, a few times, before anything is given up.
            var selNow = rec.bg === "swatch" ? "[data-noir-swatch]" : "[data-noir-surface=\"" + rec.bg + "\"]", onNow = true;
            try { onNow = el.matches(selNow) && !!(cs.getPropertyValue("--noir-enh-bg") || "").trim(); } catch (_) {}
            if (rec.bgMiss >= 2 && !onNow && (rec.reapply || 0) < 4) {
              rec.reapply = (rec.reapply || 0) + 1; rec.bgMiss = 0;
              writes.push({ el: el, attr: rec.bg === "swatch" ? "data-noir-swatch" : "data-noir-surface", val: rec.bg === "swatch" ? "1" : rec.bg, prop: "--noir-enh-bg", pval: rec.bgVal });
              if (diagEnabled) bgLostDiag(el, rec, cs, shown, "reapplied:" + rec.reapply);
              shown = meant;
            }
            if (rec.bgMiss >= 2 && !rec.bgInl && !rec.bgInlTried && escalateBg(el, rec, cs, shown, meant)) { rec.bgMiss = 0; shown = meant; }
            if (rec.bgMiss >= 2) {
              rec.bgLost = true; rec.ovBg = !!rec.timgBg; curOwn = shown;
              bgLostDiag(el, rec, cs, shown, rec.bgInl ? "inline-lost" : (rec.bgInlTried ? "latched" : "no-inline"));
              if (rec.bgInl) dropInlineBg(el);
              // r50: where no background declaration can win (a component's ::slotted !important in a closed root, Reddit's
              // search form in the r49 run), Noir's colour is painted by another property the rule does not set: an inset
              // shadow filling the padding box, under the content and along the box's own corners.
              if ((rec.bg === "lift" || rec.bg === "mark") && !rec.bgShade) {
                rec.bgShade = true; rec.bg = "shade"; rec.ovBg = true; rec.bgLost = false;
                writes.push({ el: el, attr: "data-noir-surface", val: "shade", prop: "--noir-enh-bg", pval: rec.bgVal });
                if (el.firstElementChild) rejudgeSubtree(el);   // r51: what sits on it was judged against the lost colour
              }
            }
          }
        } else { rec.bgMiss = 0; }
      }
      var ao = authorOwnBg(el, cs, curOwn);
      authOwn = ao.c; unknown = !!ao.unknown;
      // r61: a background clipped to the text (background-clip: text) paints inside the glyphs only: it is ink, not a
      // ground for anything in the box. Shopify's headline laid its white words in a box whose grey-mint gradient is
      // clipped to text; the gradient's average was taken as their ground and they were darkened to near-black on black.
      var clipText = /text/.test(cs.webkitBackgroundClip || cs.backgroundClip || "");
      if (clipText) { curOwn = TRANSPARENT; authOwn = TRANSPARENT; unknown = false; }
      // A loaded <img>'s own background-image is a load placeholder (Next.js blur, LQIP) painted only until the file
      // arrives — not media under it. A transparent 1-2px carrier image (sprite tricks) is the exception: its
      // background IS what it shows.
      if (!clipText && hasUrlImage(cs.backgroundImage) && !/^(HTML|BODY)$/.test(el.tagName) && !(el.tagName === "IMG" && el.complete && el.naturalWidth > 2)) {
        // A url() that does not load (url("") resolving to the page itself, a 404) paints nothing: not media. Unknown
        // urls are looked up once (a cache hit of what the page loaded); a failure re-plans what is near.
        var bu = glyphUrl(cs.backgroundImage), be = bu ? glyphImgs.get(bu) : null;
        if (bu && !be && bgImage(bu, null, null)) { be = glyphImgs.get(bu); if (be) be.probe = true; }
        if (!(be && be.state === 2)) media = el;
      }
      else if (!clipText && cs.backgroundImage && cs.backgroundImage.indexOf("gradient(") !== -1 && !(rec && rec.ovBg && rec.bg === "mark")) gstops = gradientStops(cs.backgroundImage);   // r47: a mark's solid layer is ours
      motion = ownMotion(el, cs);
    }
    var base = under ? under.cur : (themeVars ? themeVars.bgRgb : BLACK);
    var curBase = blend(curOwn, base);
    // A gradient painted over the colour: its stops (composited) are the candidate backdrops; children inherit them.
    var stops = null;
    if (gstops) {
      stops = [];
      for (var gi = 0; gi < gstops.length; gi++) stops.push(blend(gstops[gi], curBase));
      curBase = averageColor(stops);
    } else if (under && curOwn.a < 0.995 && under.stops) {
      stops = [];
      for (var gj = 0; gj < under.stops.length; gj++) stops.push(blend(curOwn, under.stops[gj]));
    }
    var auth = blend(authOwn, under ? under.auth : WHITE);   // root: author canvas is white
    var cur = curBase;
    if (rec && rec.ovBg) {
      if (rec.bg === "flat") cur = base;
      else if ((rec.bg === "lift" || rec.bg === "mark" || rec.bg === "swatch" || rec.bg === "texture" || rec.bg === "shade") && rec.bgVal) cur = blend(parseColor(rec.bgVal) || curOwn, base);
      else if (rec.timgBg) cur = blend(parseColor(rec.timgBg) || curOwn, base);
    }
    if (under) {
      if (!media && curOwn.a < 0.995) media = under.media;
      motion = motion || under.motion;
    }
    var opaqueEl = curOwn.a >= 0.995 ? el : (under ? under.opaqueEl : null);
    if (stops && cur !== curBase && rec && rec.ovBg) stops = null;   // our own surface write replaced the paint
    if (gstops && opaqueEl !== el && averageColor(gstops).a >= 0.95) opaqueEl = el;
    L = { g: gen, cs: cs, opaqueEl: opaqueEl, cur: cur, curBase: curBase, auth: auth, media: (curOwn.a >= 0.995 ? (media === el ? el : null) : media), motion: motion, curOwn: curOwn, authOwn: authOwn, unknown: unknown, stops: stops };
    layerCache.set(el, L);
    return L;
  }

  function slotOfDirectText(el) {
    for (var c = el.firstChild, i = 0; c && i < 30; c = c.nextSibling, i++) {
      if (c.nodeType === 3 && c.nodeValue.trim() && c.assignedSlot) return c.assignedSlot;
    }
    return null;
  }
  function hasDirectText(el) {
    for (var c = el.firstChild, i = 0; c && i < 60; c = c.nextSibling, i++) {
      if (c.nodeType === 3 && /\S/.test(c.nodeValue)) return true;
    }
    return false;
  }
  // r36: copy worth judging over media: two or more visible characters of its own. A ticker that puts every digit in
  // its own span (stripe.com's "Global GDP running on Stripe: 1.77262704%" counter, 30 one-glyph spans) used up the
  // per-media copy budget before the headline under it was reached; an invisible measuring copy (opacity 0, the knockout
  // "Sign in" button's text sizer) is not copy anyone reads.
  function hasCopyText(el) {
    var n = 0;
    for (var c = el.firstChild, i = 0; c && i < 60; c = c.nextSibling, i++) {
      if (c.nodeType === 3) { n += c.nodeValue.replace(/\s+/g, "").length; if (n >= 2) break; }
    }
    if (n < 2) return false;
    try {
      var cs = getComputedStyle(el);
      if (parseFloat(cs.opacity) < 0.05 || cs.visibility !== "visible") return false;
      // Visually hidden text (the sr-only pattern: a 1px clipped box its words overflow; apple.com's nav labels, drawn
      // as SVG beside it). Its Range box is full size, so it passed for copy laid over the SVG and the label art was
      // inverted as a "surface under copy": white SVG labels turned black on the black nav bar.
      var eb = el.getBoundingClientRect();
      if ((eb.width <= 2 || eb.height <= 2) && cs.overflow !== "visible") return false;
      if (/rect\(/.test(cs.clip || "") && (eb.width <= 2 || eb.height <= 2)) return false;
      if (/inset\([^)]*(?:9\d(?:\.\d+)?|100)%/.test(cs.clipPath || "")) return false;
    } catch (_) {}
    return true;
  }
  var TEXT_INPUT_RE = /^(text|search|email|url|tel|password|number|date|time|datetime-local|month|week|)$/;
  // r50: Noir's placeholder floor (::placeholder, !important) also showed placeholders the author hides on purpose
  // because the page draws the same words itself over the field (Reddit's search: "Search Reddit" twice, r48 and r49
  // Safari runs). Where a visible element in the field's own box carries the placeholder's words, the field is left to
  // the author's own placeholder rule.
  // r56: the field and the words the page draws for it can sit in different trees (Reddit: the input is the only child of
  // a component's shadow root, the centred "Search Reddit" is in the shadow tree around it, so parentElement stopped at the
  // root and Noir's floor showed the placeholder the page hides as a second "Search Reddit", r48-r55 runs). The search
  // walks the composed tree (shadow root to host, slot to slot) and looks inside the shadow roots it passes.
  function phNorm(t) { return String(t || "").replace(/\s+/g, " ").trim().toLowerCase(); }
  function planPlaceholder(el) {
    var ph = phNorm(el.getAttribute("placeholder")), want = null;
    if (ph.length >= 2) {
      var r = el.getBoundingClientRect(), box = parentOf(el);
      for (var up = 0; box && up < 5 && !want; up++, box = parentOf(box)) {
        // The words may stand anywhere on the field's bar (Reddit's sit centred on the bar, beyond the input's own box): the
        // container searched bounds them, as long as it is the field's bar and not a whole page section.
        var br = box.getBoundingClientRect();
        if (br.width > Math.max(3 * r.width, r.width + 600) || br.height > Math.max(3 * r.height, 120)) break;
        var cand = [].slice.call(box.querySelectorAll("span, div, label, p"), 0, 60);
        if (box.shadowRoot) cand = cand.concat([].slice.call(box.shadowRoot.querySelectorAll("span, div, label, p"), 0, 60));
        for (var i = 0; i < cand.length; i++) {
          var c = cand[i];
          if (c === el || composedContains(c, el) || phNorm(c.textContent) !== ph) continue;
          var cr = c.getBoundingClientRect();
          if (cr.width < 2 || cr.height < 2 || cr.bottom < r.top || cr.top > r.bottom || cr.right < Math.min(r.left, br.left) - 4 || cr.left > Math.max(r.right, br.right) + 4) continue;
          var ccs = getComputedStyle(c);
          if (ccs.visibility !== "visible" || ccs.display === "none" || parseFloat(ccs.opacity) < 0.1) continue;
          want = "ph"; break;
        }
      }
    }
    var cur = el.getAttribute("data-noir-scrim");
    if (want === "ph" && cur !== "ph") writes.push({ el: el, attr: "data-noir-scrim", val: "ph" });
    else if (!want && cur === "ph") writes.push({ el: el, attr: "data-noir-scrim", val: null });
  }
  function isTextControl(el) {
    var t = el.tagName;
    if (t === "TEXTAREA" || t === "SELECT") return true;
    if (t === "INPUT" && TEXT_INPUT_RE.test((el.getAttribute("type") || "").toLowerCase())) return true;
    var rl = el.getAttribute ? (el.getAttribute("role") || "").toLowerCase() : "";
    return !!(el.isContentEditable || rl === "textbox" || rl === "searchbox" || rl === "combobox");
  }
  // Author text colour: own inline, else the Patch 19 inherited --noir-o-fg, unless a nearer ancestor's inline colour
  // is what the element actually inherited.
  // Legacy presentational colour attributes (bgcolor= on tables/rows/cells, <font color=>), parsed like the HTML spec
  // does for the common forms (#rgb / #rrggbb / bare hex / named colours).
  function legacyColorAttr(el, name) {
    var v = el.getAttribute && el.getAttribute(name);
    if (!v) return null;
    v = v.trim();
    if (/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(v)) v = "#" + v;
    return parseColor(v);
  }
  function authorFg(el, cs) { return authorFgKnown(el, cs) || { r: 0, g: 0, b: 0, a: 1 }; }
  // The author's text colour where the page states one (inline, <font>, or Core's mirrored --noir-o-fg); null when unknown.
  function authorFgKnown(el, cs) {
    if (el.style && el.style.color) { var c0 = parseColor(el.style.color); if (c0) return c0; }
    if (el.tagName === "FONT") { var fc = legacyColorAttr(el, "color"); if (fc) return fc; }
    var ofg = (cs.getPropertyValue("--noir-o-fg") || "").trim();
    for (var a = parentOf(el), d = 0; a && d < 6; a = parentOf(a), d++) {
      if (a.style && a.style.color) {
        var ap = parentOf(a), apfg = "";
        try { apfg = ap ? (getComputedStyle(ap).getPropertyValue("--noir-o-fg") || "").trim() : ""; } catch (_) {}
        if (ofg === apfg) { var ci = parseColor(a.style.color); if (ci) return ci; }
        break;
      }
    }
    if (!ofg) {
      // An author `color: var(--x)` whose --x is invalid at computed-value time behaves as `inherit`, but Core's mirrored
      // `--noir-o-fg: var(--x)` becomes the empty guaranteed-invalid value instead: inherit it the way `color` does.
      for (var q = parentOf(el), dq = 0; q && q.nodeType === 1 && dq < 12; q = parentOf(q), dq++) {
        try { ofg = (getComputedStyle(q).getPropertyValue("--noir-o-fg") || "").trim(); } catch (_) { ofg = ""; }
        if (ofg) break;
      }
    }
    if (ofg) { var oc = parseColor(ofg) || firstColorIn(ofg); if (oc) return oc; }
    return null;
  }
  function isLargeText(cs) {
    var fs = parseFloat(cs.fontSize) || 16, fw = parseInt(cs.fontWeight, 10) || 400;
    return fs >= 24 || (fs >= 18.66 && fw >= 700);
  }
  function aaTarget(cs) {
    var large = isLargeText(cs);
    return prefersMoreContrast ? (large ? 4.5 : 7) : (large ? MIN_WCAG_LARGE : MIN_WCAG_NORMAL);
  }
  function rgbStr(c) { return c.a < 0.995 ? "rgba(" + Math.round(c.r) + ", " + Math.round(c.g) + ", " + Math.round(c.b) + ", " + (+c.a.toFixed(3)) + ")" : "rgb(" + Math.round(c.r) + ", " + Math.round(c.g) + ", " + Math.round(c.b) + ")"; }

  // Visit one element of a region (top-down). Pushes children unless the region is shallow.
  function visit(item, st) {
    var el = item.el;
    if (!el || el.nodeType !== 1 || SKIP_TAGS[el.tagName]) return;
    if (el.hasAttribute(STYLE_ATTR)) return;
    
    if (item.fresh) layerCache.delete(el);
    var L = layerOf(el);
    var cs = L.cs;
    if (!cs) return;
    if (cs.display === "none") {
      // Unrendered (closed menus, inactive tabs): its own region, planned by IntersectionObserver once it renders.
      var hr = regionOf.get(el);
      if (!hr) { if (subtreeSize(el) <= REGION_MAX) hr = makeRegion(el, true); else { buildRegionsFor(el); hr = regionOf.get(el); } }
      if (hr) hr.gen = 0;
      return;
    }
    try { if (el.matches(SKIP_SUBTREE_SELECTOR)) return; } catch (_) {}
    var tag = el.tagName;
    if (cs.zIndex && cs.zIndex.charAt(0) === "-") exposeBuried(el, cs);
    if (tag === "IMG" || isImageInput(el)) { planImage(el, L); if (missedLightBorder(el, L, null) || (record.get(el) || {}).inkBd) planInk(el, L); return; }
    if (tag === "svg" || tag === "SVG") { planSvg(el, L); return; }
    if (tag === "VIDEO" || tag === "CANVAS") { registerMedia(el); return; }
    if (L.media === el) { var mr = el.getBoundingClientRect(); if (mr.width >= 160 && mr.height >= 90) registerMedia(el); }
    if (el.shadowRoot) trackShadowRoot(el.shadowRoot);
    planSurface(el, L);
    planInk(el, L);
    if ((tag === "INPUT" || tag === "TEXTAREA") && el.getAttribute("placeholder")) planPlaceholder(el);
    if (L.media === el) planGlyph(el, L);
    if ((hasDirectText(el) || isTextControl(el)) && cs.visibility === "visible") {
      // Slotted text is painted with its <slot>'s inherited colour on the shadow tree's surfaces.
      var slot = el.shadowRoot ? slotOfDirectText(el) : null;
      if (slot) { trackShadowRoot(slot.getRootNode()); var SLL = layerOf(slot); if (SLL.cs) planText(slot, SLL); }
      else planText(el, L);
    }
    if (item.shallow) return;
    if (el.shadowRoot && trackedShadowRoots.has(el.shadowRoot)) {
      for (var s = el.shadowRoot.lastElementChild; s; s = s.previousElementSibling) st.push({ el: s, fresh: item.fresh });
    }
    for (var c = el.lastElementChild; c; c = c.previousElementSibling) st.push({ el: c, fresh: item.fresh });
  }

  // ---------------------------------------------------------------------------------------------------
  // Model 1 — text floor: contrast never below min(author contrast, WCAG AA); hue kept, lightness moved.
  // ---------------------------------------------------------------------------------------------------
  // Copy inside an inverting filter (Core's site rules invert card overlays so its light text reads dark over light
  // art): every colour we pick there is flipped on screen, and Core chose that subtree's polarity. Hands off.
  var INVERT_RE = /invert\(\s*(1|100%|0?\.[6-9]\d*|[6-9]\d%)\s*\)/;
  // r47: a declaration in the element's own style attribute marked !important: no stylesheet rule can replace it.
  function inlineImportant(el, prop) {
    try { return !!(el.style && el.style.getPropertyPriority(prop) === "important" && el.style.getPropertyValue(prop)); } catch (_) { return false; }
  }
  // The author's own inline !important (not Noir's r49 escalation of a surface write that another rule kept from painting).
  function authorInlineImportant(el, prop) {
    if (prop === "background-color" || prop === "background-image") { var r = record.get(el); if (r && r.bgInl) return false; }
    return inlineImportant(el, prop);
  }
  // r50: copy is shown through every negative above it, Noir's own included. Copy inside an element whose picture Noir
  // inverts as a whole (a link whose background image is an app-store badge, Etsy's footer in the r49 run) was judged
  // as if it were not inverted: Noir gave it the dark colour the inverted ground called for, and the filter then drew
  // it light on that light ground. For copy (withOwn), Noir's own element-wide negatives count, and two negatives
  // cancel; for pictures and shapes (which Noir flips on purpose) only the page's and Core's count, as before.
  function invertedAncestor(el, withOwn) {
    if (withOwn) {
      var first = null, odd = false;
      for (var e0 = el, d0 = 0; e0 && d0 < 12 && e0 !== document.body; e0 = parentOf(e0), d0++) {
        var c0 = layerOf(e0).cs;
        if (c0 && c0.filter && c0.filter !== "none" && INVERT_RE.test(c0.filter)) { odd = !odd; if (!first) first = e0; }
      }
      return odd ? first : null;
    }
    for (var e = el, d = 0; e && d < 12 && e !== document.body; e = parentOf(e), d++) {
      if (e.hasAttribute && e.hasAttribute("data-noir-timg")) continue;   // our own flips
      var c = layerOf(e).cs;
      if (c && c.filter && c.filter !== "none" && INVERT_RE.test(c.filter)) return e;
    }
    return null;
  }
  // ...unless the negative is what loses the copy: a full negative over a backdrop painted OUTSIDE it (Core's site rule
  // for a card overlay applied to a card that is dark of its own: apple shop "Simple solutions" read 21:1 without Noir,
  // 1:1 with it) flips Core's light text to dark on dark. With no media inside or under it, the negative goes and the
  // copy is planned as Core drew it. Copy on a plate inside the negative flips together with it (contrast kept).
  var FULL_NEG_RE = /^invert\((1|100%)\)( hue-rotate\(180deg\))?$/, negSeen = new WeakMap();
  function negativeLosesCopy(N) {
    var seen = negSeen.get(N);
    if (seen && seen.g === gen) return seen.off;
    var off = false;
    try {
      var NL = layerOf(N), f = (NL.cs && NL.cs.filter || "").trim();
      if (!themeVars.isLightTheme && FULL_NEG_RE.test(f) && !NL.media && !N.querySelector("img, video, canvas, picture, iframe, object, embed")
          && !siblingMediaUnder(N, 6)) {
        var P = parentOf(N), below = P ? layerOf(P).cur : themeVars.bgRgb, lost = 0, kept = 0, done = new Set();
        var w = document.createTreeWalker(N, NodeFilter.SHOW_TEXT), tn;
        while ((tn = w.nextNode()) && done.size < 12) {
          var t = tn.parentElement;
          if (!t || done.has(t) || !tn.nodeValue.trim()) continue;
          done.add(t);
          var tL = layerOf(t);
          if (tL.media) { kept = 1e9; break; }
          var tr = record.get(t), fg = (tr && tr.fg) ? baseFgOf(t, tr) : parseColor(tL.cs && tL.cs.color);
          if (!fg || fg.a < 0.2) continue;
          var B = below, inside = false;
          for (var e = t, d = 0; e && d < 12; e = parentOf(e), d++) {
            if (layerOf(e).curOwn.a >= 0.995) { B = layerOf(e).cur; inside = true; break; }
            if (e === N) break;
          }
          var plain = contrastRatio(blendOver(fg, fg.a, B), B);
          var Bn = inside ? flipRGB(B) : B, neg = contrastRatio(blendOver(flipRGB(fg), fg.a, Bn), Bn);
          if (neg < 1.6 && plain >= 3) lost++; else kept++;
        }
        // r47: an icon control with no copy and no picture under a full negative: Core already recolours its inline SVG
        // ink and its surfaces for the dark page, so the negative only flips that work back (Wordle's toolbar gear: a
        // black gear on a white square, r44/r46 Safari runs). The negative goes.
        if (!lost && !kept && N.querySelector("svg path, svg circle, svg rect, svg polygon, svg ellipse, svg line, svg polyline, svg use")) lost = 1;
        off = lost > kept;
      }
    } catch (_) { off = false; }
    negSeen.set(N, { g: gen, off: off });
    if (off && N.getAttribute("data-noir-timg") !== "uninvert") writes.push({ el: N, attr: "data-noir-timg", val: "uninvert" });
    return off;
  }
  // r46: overlay copy (positioned above its surface) can sit over a picture that is neither its ancestor nor a near
  // sibling: apple.com's Vision Pro headline is in an absolute layer beside the wrapper of the hero art, four levels up,
  // past where the DOM searches look. Where the copy is positioned out of flow, the renderer is asked what lies under
  // its centre down to its own surface; a picture there makes it copy over media.
  function overlayMediaUnder(el, L) {
    if (!themeVars || themeVars.isLightTheme || !document.elementsFromPoint) return null;
    var stop = L.opaqueEl, positioned = false;
    for (var a = el, d = 0; a && a !== stop && a.nodeType === 1 && d < 8; a = parentOf(a), d++) {
      var ps = (layerOf(a).cs || {}).position;
      if (ps === "absolute" || ps === "fixed" || ps === "sticky") { positioned = true; break; }
    }
    if (!positioned) return null;
    var tr = textRect(el);
    if (!(tr.width >= 1 && tr.height >= 1)) return null;
    var cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
    if (cx < 0 || cy < 0 || cx >= (window.innerWidth || 0) || cy >= (window.innerHeight || 0)) return null;
    var st; try { st = document.elementsFromPoint(cx, cy); } catch (_) { return null; }
    for (var i = 0; i < st.length && i < 24; i++) {
      var E = st[i];
      if (E === el || el.contains(E)) continue;
      if (E.tagName === "HTML" || E.tagName === "BODY" || E === stop) return null;
      if (E.contains(el)) { if (layerOf(E).curOwn.a >= 0.995) return null; continue; }
      var EL = layerOf(E), tg = E.tagName;
      if (tg === "IMG" && !(E.complete && E.naturalWidth > 0)) continue;   // a broken picture paints nothing
      if (tg === "IMG" || tg === "VIDEO" || tg === "CANVAS" || EL.media === E) {
        var mr = E.getBoundingClientRect();
        return mr.width >= 80 && mr.height >= 60 ? E : null;
      }
      if (EL.curOwn.a >= 0.995) return null;   // an opaque surface first: the copy sits on it
    }
    return null;
  }
  // r52: the first thing painted under the copy that is not its own ancestor (a sibling picture, even one still loading, or a
  // positioned box with a surface or picture of its own). Copy laid over such a painter is judged against it, not hidden.
  // r52: the ground an author hid copy in, proven: on screen, the first thing painted under the copy's centre is the ground
  // itself (nothing between paints), the ground has no picture, and the copy is drawn inside a text field's own box (the
  // field found in the ground or within three levels above it, shadow roots included).
  // Hit test in the copy's own tree: document.elementsFromPoint stops at a shadow host, so copy inside a shadow root (a
  // custom search box) is tested with its root's own elementsFromPoint.
  function hitStackOf(el, x, y) {
    var root = el.getRootNode ? el.getRootNode() : document;
    try { if (root && root !== document && root.elementsFromPoint) return root.elementsFromPoint(x, y); } catch (_) {}
    try { return document.elementsFromPoint(x, y); } catch (_) { return []; }
  }
  var hiddenWhy = "";
  function hiddenCopyProof(el, bgEl) {
    hiddenWhy = "";
    if (!document.elementsFromPoint) { hiddenWhy = "no-hit-test"; return false; }
    var gcs = layerOf(bgEl).cs;
    if (!gcs || hasUrlImage(gcs.backgroundImage) || (gcs.backgroundImage && gcs.backgroundImage.indexOf("gradient(") !== -1)) { hiddenWhy = "ground-picture"; return false; }
    var tr = textRect(el);
    if (!(tr.width >= 1 && tr.height >= 1)) { hiddenWhy = "no-box"; return false; }
    var cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
    if (cx < 0 || cy < 0 || cx >= (window.innerWidth || 0) || cy >= (window.innerHeight || 0)) { hiddenWhy = "off-screen"; return false; }
    var st = hitStackOf(el, cx, cy);
    var hit = false;
    for (var i = 0; i < st.length && i < 24; i++) {
      var E = st[i];
      if (E === el || el.contains(E)) continue;
      if (E === bgEl) { hit = true; break; }
      var EL = layerOf(E);
      // Anything stacked under the copy that paints (a surface or a picture) is a ground this pass did not measure.
      // r55: a light-DOM ancestor of the copy's component (the form a search bar component sits in) is its container.
      if (composedContains(E, el) && E !== bgEl) continue;
      if (EL.curOwn.a >= 0.05 || EL.media === E || /^(IMG|VIDEO|CANVAS|PICTURE|SVG)$/i.test(E.tagName)) { hiddenWhy = "under:" + diagSel(E); return false; }
    }
    if (!hit) { hiddenWhy = "ground-not-hit"; return false; }
    var FIELD = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, [contenteditable=""], [contenteditable=true], [role=searchbox], [role=combobox], [role=textbox]';
    // The copy must be drawn where a text field is: its centre inside the field's own box. A hero that merely holds a
    // search form somewhere is no proof.
    // r55: or the copy repeats the field's own placeholder or label word for word (a second, centred placeholder kept for an
    // animation: Reddit's "Search Reddit"), wherever the field's box lies.
    var words = String(el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    function same(F) {
      if (!words || words.length < 3) return false;
      var a = [F.getAttribute("placeholder"), F.getAttribute("aria-label"), F.getAttribute("aria-placeholder"), F.getAttribute("title")];
      for (var i = 0; i < a.length; i++) if (a[i] && a[i].replace(/\s+/g, " ").trim().toLowerCase() === words) return true;
      return false;
    }
    function over(F) { if (same(F)) return true; var fr = F.getBoundingClientRect(); return fr.width >= 1 && fr.height >= 1 && cx >= fr.left - 4 && cx <= fr.right + 4 && cy >= fr.top - 4 && cy <= fr.bottom + 4; }
    // Fields inside nested components count too (Reddit's input sits in a shadow root inside the search box's own shadow
    // root): shadow roots under the searched tree are walked, a few levels and a bounded number of hosts deep.
    var hostsSeen = 0;
    function anyOver(root, depth) {
      var fs; try { fs = root.querySelectorAll(FIELD); } catch (_) { return false; }
      for (var j = 0; j < fs.length && j < 12; j++) if (over(fs[j])) return true;
      if ((depth || 0) >= 3) return false;
      var all; try { all = root.querySelectorAll("*"); } catch (_) { return false; }
      for (var k = 0; k < all.length && k < 400 && hostsSeen < 40; k++) {
        if (all[k].shadowRoot) { hostsSeen++; if (anyOver(all[k].shadowRoot, (depth || 0) + 1)) return true; }
      }
      return false;
    }
    for (var a = bgEl, d = 0; a && a.nodeType === 1 && d < 6; a = parentOf(a), d++) {
      if (a.matches && a.matches(FIELD) && over(a)) return true;
      if (a.querySelectorAll && anyOver(a)) return true;
      if (a.shadowRoot && anyOver(a.shadowRoot)) return true;
    }
    hiddenWhy = "no-field";
    return false;
  }
  function painterUnder(el, L) {
    if (!document.elementsFromPoint) return null;
    var tr = textRect(el);
    if (!(tr.width >= 1 && tr.height >= 1)) return null;
    var cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
    function paints(E) { var EL = layerOf(E); return /^(IMG|VIDEO|CANVAS|PICTURE|SVG)$/i.test(E.tagName) || EL.media === E || EL.curOwn.a >= 0.3; }
    if (cx < 0 || cy < 0 || cx >= (window.innerWidth || 0) || cy >= (window.innerHeight || 0)) {
      // Off screen there is no hit test: look at what the copy's ancestors are stacked over — earlier siblings (and
      // their first children) whose box covers the copy's centre.
      var seen = 0;
      for (var a = el, d = 0; a && a.nodeType === 1 && a !== L.opaqueEl && !/^(HTML|BODY)$/.test(a.tagName) && d < 8; a = parentOf(a), d++) {
        for (var sb = a.previousElementSibling; sb && seen < 40; sb = sb.previousElementSibling) {
          var cand = [sb], k1 = sb.firstElementChild; if (k1) cand.push(k1);
          for (var c = 0; c < cand.length; c++, seen++) {
            var rr = cand[c].getBoundingClientRect();
            if (rr.width >= 1 && rr.height >= 1 && cx >= rr.left && cx <= rr.right && cy >= rr.top && cy <= rr.bottom && paints(cand[c])) return cand[c];
          }
        }
      }
      return null;
    }
    var st = hitStackOf(el, cx, cy);
    for (var i = 0; i < st.length && i < 24; i++) {
      var E = st[i];
      if (E === el || el.contains(E)) continue;
      if (E.tagName === "HTML" || E.tagName === "BODY" || E === L.opaqueEl) return null;
      // r55: an ancestor across a shadow boundary (the light-DOM form around a component's search bar) is under the copy as
      // its container, not as a separate painter: contains() stops at the shadow root.
      if (composedContains(E, el)) { if (layerOf(E).curOwn.a >= 0.995) return null; continue; }
      if (paints(E)) return E;
    }
    return null;
  }
  function planText(el, L) {
    var cs = L.cs, rec = record.get(el);
    var negA = invertedAncestor(el, true);
    if (negA && negA.hasAttribute && negA.hasAttribute("data-noir-timg")) {
      // r50: under Noir's own negative of the box's picture, the picture and the copy flip together: the author's pairing
      // (dark copy on the light badge it drew) is what reads once both are flipped, whatever Core did to the colour.
      var afN = authorFg(el, cs), fgN = (rec && rec.fg) ? baseFgOf(el, rec) : (parseColor(cs.webkitTextFillColor) || parseColor(cs.color));
      queueFg(el, afN && fgN && contrastRatio(afN, fgN) > 1.15 ? rgbStr(afN) : null, fgN);
      return;
    }
    if (negA && !negativeLosesCopy(negA)) { if (rec && rec.fg) queueFg(el, null); return; }
    if (rec && rec.overM && staleOverMedia(el, rec)) { rec.over = false; rec.overM = null; overMedia.delete(el); releaseCopyScrims(el, rec); }
    else if (overMedia.get(el) === gen || (rec && rec.over)) return;   // decided by the media model
    var fg = (rec && rec.fg) ? baseFgOf(el, rec) : (parseColor(cs.webkitTextFillColor) || parseColor(cs.color));
    if (!fg || fg.a < 0.05) {   // transparent fill: gradient/clip text
      if (rec && rec.fg) queueFg(el, null);
      planClipText(el, L, rec);
      return;
    }
    if (L.media) {
      // A small raster background of the control itself (sprite buttons, image-backed chips) is below the media model's
      // size and its pixels are unknown: Core left the image as drawn, so the author's text/image pairing stands.
      var ME = L.media, mr0 = ME.getBoundingClientRect ? ME.getBoundingClientRect() : null;
      if (ME.nodeType === 1 && ME.tagName !== "IMG" && ME.tagName !== "VIDEO" && ME.tagName !== "CANVAS" && mr0 && (mr0.width < 160 || mr0.height < 90)
          && (ME === el || ME.contains(el)) && pictureUnderCopy(ME, el)) {
        // r50: unless Core shows its own negative of that picture (its filter wrapper): then Core's colour is its pair.
        var af = authorFg(el, cs), coreNeg = /noir-inverted-image-filter|^url\(\s*["']?data:image\/svg\+xml;base64,/.test(getComputedStyle(ME).backgroundImage || "") && coreNegativeBg(ME);
        queueFg(el, !coreNeg && contrastRatio(af, fg) > 1.15 ? rgbStr(af) : null, fg);
        return;
      }
      // r56: copy laid over a large CSS background picture keeps Core's colour unless the screen shows it does not read on
      // the ground drawn around its glyphs (CVS's footer: near-black copy over a mostly see-through scene picture, on the
      // ground Noir made black, r55 run). The screen's ground decides; the rule is the same as for copy over <img>.
      screenNoteCopy(el);
      var fixM = screenCheckCopy(el, fg);
      if (fixM) { queueFg(el, rgbStr({ r: fixM.r, g: fixM.g, b: fixM.b, a: 1 }), fg); return; }
      if (rec && rec.fg && !rec.over) queueFg(el, null);
      return;   // over a background image: media model / Core
    }
    var om = overlayMediaUnder(el, L);
    if (om && floorGen.get(el) !== gen && planTextOverMedia(el, om, []) !== "floor") return;
    var bgEl = L.opaqueEl, bg = L.cur, aBg = L.auth, bgs = L.stops && L.stops.length ? L.stops : null;
    var sib = siblingBackdrop(el, L);
    if (sib) { bgEl = sib.el; bg = sib.L.cur; aBg = sib.L.auth; bgs = null; }
    // Group opacity (disabled controls, faded cards): glyphs and, when inside the group, their backdrop are composited
    // over whatever lies under the group.
    var grp = opacityGroup(el, bgEl);
    function shown(f, b, under) {
      var g = blendOver(f, f.a, b);
      if (!grp) return [g, b];
      return [blendOver(g, grp.op, under), grp.bgInside ? blendOver(b, grp.op, under) : b];
    }
    var aa = aaTarget(cs);
    var aFg = authorFg(el, cs);
    // Two readings of a translucent group: physical (glyphs and their backdrop both composited) and glyph-only
    // (opacity as glyph alpha over the unfaded backdrop). The floor must hold under both.
    function gonly(f, b) { var o = grp ? grp.op : 1; return contrastRatio(blendOver(f, f.a * o, b), b); }
    var A = shown(aFg, aBg, grp ? grp.under.auth : null);
    // r36: an author pairing no one could read (under 1.5:1) on the text's own box, while the same author ink reads on
    // the backdrop under that box: the box's recorded author colour is not what the author painted. apple.com's
    // outlined "Buy" buttons set --sk-button-background: transparent; the record holds the brand blue instead, so the
    // floor took 1.1:1 as the author's own contrast and left Core's blue-on-navy at 2.9:1.
    if (bgEl && contrastRatio(A[0], A[1]) < 1.5) {
      var upEl = parentOf(bgEl), upAuth = upEl ? layerOf(upEl).auth : null;
      if (upAuth && contrastRatio(blendOver(aFg, aFg.a, upAuth), upAuth) >= 3) { aBg = upAuth; A = shown(aFg, aBg, grp ? grp.under.auth : null); }
    }
    // Backdrop with no author record (var() Core rewrote upstream, sheets it cannot read): no author contrast to honour
    // below AA, so the floor is plain AA.
    var bgL = sib ? sib.L : (bgEl ? layerOf(bgEl) : L);
    var bgRec = bgEl ? record.get(bgEl) : rec;
    // r50: the layer model takes Noir's own surface writes at Core's base colour (so a lift is never judged against
    // itself). The copy on that surface is shown on Noir's colour, so the floor must hold on that one too: a mid-grey
    // control lift under grey copy Core set for the darker base could read 2.5:1. Both grounds are scored.
    for (var ne = el, nd = 0; ne && nd < 12; ne = parentOf(ne), nd++) {
      var nr = record.get(ne), nc = null;
      if (nr && nr.scrim && ne.hasAttribute && ne.hasAttribute("data-noir-scrim")) nc = parseColor(nr.scrim);
      else if (nr && nr.ovBg && nr.bgVal && !nr.bgLost && (nr.bg === "lift" || nr.bg === "mark" || nr.bg === "swatch" || nr.bg === "texture" || nr.bg === "shade")) nc = parseColor(nr.bgVal);
      if (nc) { var ng = blend(nc, ne === bgEl ? (parentOf(ne) ? layerOf(parentOf(ne)).cur : bg) : bg); if (contrastRatio(ng, bg) > 1.04) bgs = (bgs || [bg]).concat([ng]); break; }
      if (ne === bgEl) break;
    }
    // r52: copy the author drew in its own ground's colour (under 1.1:1 on a ground the page states) is hidden on purpose:
    // a second placeholder kept for an animation, a label shown on another state (Reddit's centred "Search Reddit", same
    // colour as its bar, which Core's separate text and background curves turned into a visible second copy). Its pairing
    // is kept: the copy takes the colour of the ground it is shown on. Only where both author colours are stated and the
    // author ink does not read on the box's parent either (a box record that is not what the author painted).
    var aKnown = authorFgKnown(el, cs);
    if (aKnown && aKnown.a >= 0.9 && aBg && aBg.a >= 0.9 && !bgL.unknown && !grp && contrastRatio(blendOver(aKnown, aKnown.a, aBg), aBg) < 1.1 && hasCopyText(el)) {
      // Copy is hidden only when nothing else draws it: a stroke or shadow outlines the letters, and a picture or box laid
      // between (a sibling hero image, a positioned card) is the ground the author meant, not the measured one.
      var drawnH = parseFloat(cs.webkitTextStrokeWidth || "0") > 0 || (cs.textShadow && cs.textShadow !== "none");
      var upH = bgEl ? parentOf(bgEl) : null, upHA = upH ? layerOf(upH).auth : null, omH = null;
      if (!drawnH) { try { omH = painterUnder(el, L); } catch (_) { omH = null; } }
      // Hiding copy is the one change that can lose words, so it needs proof, not a measurement: the ground must be seen
      // painting under the copy right now (a hit test, so on screen), carry no picture of its own, and belong to a text
      // field (the placeholder pattern). Copy anywhere else that matches its measured ground is designed over something
      // this pass cannot see, and keeps Core's colour.
      var proofH = !drawnH && !omH && bgEl && hiddenCopyProof(el, bgEl);
      // r55: why copy drawn in its ground's colour was not kept hidden, step by step (the r54 run showed Reddit's second
      // placeholder still visible with no trace of which proof failed).
      if (diagEnabled && !(proofH && !(upHA && upHA.a >= 0.9 && contrastRatio(aKnown, upHA) >= 1.5))) {
        diagRecord("hide-skip", { el: diagSel(el), why: drawnH ? "drawn" : omH ? "painter:" + diagSel(omH) : !bgEl ? "no-ground" : !proofH ? "proof:" + (hiddenWhy || "?") : "parent-reads", ground: bgEl ? diagSel(bgEl) : null, fg: rgbStr(aKnown), ab: rgbStr(aBg) }, "hskip:" + diagSel(el));
      }
      if (proofH && !(upHA && upHA.a >= 0.9 && contrastRatio(aKnown, upHA) >= 1.5)) {
        var hideOn = bgs && bgs.length ? bgs[bgs.length - 1] : bg;
        if (!(rec && rec.fg && rec.hidden && rec.fg === rgbStr(hideOn))) { var hr0 = rec || {}; hr0.hidden = true; record.set(el, hr0); queueFg(el, rgbStr({ r: hideOn.r, g: hideOn.g, b: hideOn.b, a: 1 }), fg); }
        return;
      }
    }
    if (rec && rec.hidden) rec.hidden = false;
    var liftedBg = !!(bgRec && (bgRec.bg === "lift" || bgRec.bg === "mark"));
    var unknownBg = !!bgL.unknown || liftedBg;
    var tP = unknownBg ? aa : Math.max(Math.min(aa, contrastRatio(A[0], A[1])), Math.min(1.5, aa));
    var tG = unknownBg ? aa : Math.max(Math.min(aa, gonly(aFg, aBg)), Math.min(1.5, aa));
    var darkTheme = !!(themeVars && !themeVars.isLightTheme);
    var bgLumNow = relativeLuminance(shown(fg, bg, grp ? grp.under.cur : null)[1]);
    // On dark themes, never pin dark/black text onto a form control, action button, or gradient-backed container
    // whose surface is still transiently white (e.g., pending core-missed-fill darkening).
    var bgHasGrad = !!(bgL && bgL.cs && bgL.cs.backgroundImage && bgL.cs.backgroundImage.indexOf("gradient") !== -1);
    var isCtrlOrBtn = isTextControl(el) || el.tagName === "BUTTON" || (el.getAttribute && el.getAttribute("role") === "button");
    if (darkTheme && bgLumNow >= 0.4 && (isCtrlOrBtn || bgHasGrad)) { if (rec && rec.fg && !rec.over) queueFg(el, null); return; }
    // When lifting low-chroma dark text/headings on an OLED-dark surface whose author contrast was readable (>= 4.5:1, r29),
    // lift past bare AA/large-text floors (4.5/3.0 -> 7.0/5.5) so headings aren't dimmer than body copy.
    if (darkTheme && bgLumNow < 0.15 && contrastRatio(A[0], A[1]) >= 4.5) {
      var fgOk = rgbToOklch(fg.r, fg.g, fg.b);
      // r40: coloured copy too (a navy "USPS Tracking" heading from a stylesheet Core could not read was lifted only to
      // the 3:1 large-text floor and read as dark navy on black in the r39 Safari run): the same 7 / 5.5, hue kept.
      if (fgOk) {
        // r59: large copy too: a large label held at 5.5:1 read dimmer than the body copy beside it at 7:1 (Student Aid's
        // "Get Repayment Tips", 5.9:1 blue on its black button, r58 run).
        var crispFloor = 7.0;
        if (tP < crispFloor) tP = crispFloor;
        if (tG < crispFloor) tG = crispFloor;
      }
    }
    function score(c) {
      var list = bgs || [bg], worst = 99;
      for (var i = 0; i < list.length; i++) {
        var V = shown(c, list[i], grp ? grp.under.cur : null);
        worst = Math.min(worst, contrastRatio(V[0], V[1]) / tP, gonly(c, list[i]) / tG);
      }
      return worst;
    }
    // Strict: the rule is ">= target" after the browser rounds channels, so a picked colour aims 1 % over it.
    if (score(fg) >= 1) { if (rec && rec.fg && !rec.over) queueFg(el, null); return; }
    var Cn = shown(fg, bg, grp ? grp.under.cur : null);
    var fgAlpha = (darkTheme && fg.a < 0.9 && (floatingPillCtx(el, L) || liftedBg || isTextControl(el))) ? 1 : fg.a;
    var pick = adaptiveContrastColor(fg, fgAlpha, [bg], 1.01, relativeLuminance(Cn[1]) < 0.4, function (c) { return score({ r: c.r, g: c.g, b: c.b, a: fgAlpha }); });
    queueFg(el, rgbStr({ r: pick.r, g: pick.g, b: pick.b, a: fgAlpha }), fg);
  }
  // Product of opacities from `el` up through the backdrop element (<= 8 levels). under = layer below the topmost
  // translucent element; bgInside = the backdrop is painted inside that group.
  function opacityGroup(el, bgEl) {
    var op = 1, top = null;
    for (var e = el, d = 0; e && d < 8; e = parentOf(e), d++) {
      var l = layerOf(e), o = l.cs ? parseFloat(l.cs.opacity) : 1;
      if (!isNaN(o) && o < 0.99) { op *= o; top = e; }
      if (e === bgEl || e.tagName === "BODY") break;
    }
    if (!top || op >= 0.99) return null;
    var p = parentOf(top);
    if (!p) return null;
    return { op: op, under: layerOf(p), bgInside: !!bgEl && (top === bgEl || top.contains(bgEl)) };
  }
  // An absolutely positioned earlier sibling (progress fill, card art, highlight) painted under positioned text: the
  // ancestry model would miss it. Checked for the text element and its two nearest ancestors, <= 6 siblings each.
  function siblingBackdrop(el, L) {
    var tr = null;
    for (var e = el, d = 0; e && d < 3; e = parentOf(e), d++) {
      if (e === L.opaqueEl) break;
      var ecs = layerOf(e).cs;
      if (!ecs || ecs.position === "static") continue;
      for (var s = e.previousElementSibling, k = 0; s && k < 6; s = s.previousElementSibling, k++) {
        var SL = layerOf(s);
        if (!SL.cs || SL.curOwn.a < 0.9 || SL.media || (SL.cs.position !== "absolute" && SL.cs.position !== "fixed")) continue;
        if (!tr) tr = el.getBoundingClientRect();
        var sr = s.getBoundingClientRect(), cx = tr.left + Math.min(tr.width, 24) / 2, cy = tr.top + tr.height / 2;
        if (cx >= sr.left && cx <= sr.right && cy >= sr.top && cy <= sr.bottom) return { el: s, L: SL };
      }
    }
    return null;
  }
  // Words painted by an IMAGE through background-clip:text (gradients are Core's classifier E): the author drew dark
  // ink for a light page; on a flipped backdrop the word is turned like a transparent cutout's achromatic ink.
  function planClipText(el, L, rec) {
    var cs = L.cs, clip = cs.webkitBackgroundClip || cs.backgroundClip || "";
    var want = null;
    var r2 = rec || {};
    var url = /text/.test(clip) ? glyphUrl(cs.backgroundImage) : null;
    if (url) {
      // Image-filled (knockout) text: its art is its ink. Inverted only where that ink vanishes on Core's backdrop.
      var P = layerOf(parentOf(el) || el), br = el.getBoundingClientRect();
      var v = glyphInverts(url, cs, br.width, br.height, P.cur, P.auth, el);
      if (v === null) return;                                   // pixels loading: the load re-plans it
      if (v) want = "invert";
    }
    if ((r2.clipInv || null) === want) return;
    r2.clipInv = want; record.set(el, r2);
    writes.push({ el: el, attr: "data-noir-timg", val: want });
  }
  // The colour an element shows without our override. An inherited one (no colour rule of its own) follows its parent:
  // Core recolours inline author colours asynchronously, so a base taken before that is stale once the parent changes.
  function inhColorOf(el) { var p = parentOf(el); if (!p || p.nodeType !== 1) return null; try { return getComputedStyle(p).color; } catch (_) { return null; } }
  function baseFgOf(el, rec) {
    if (rec.baseInh) {
      var pc = inhColorOf(el);
      if (pc && pc !== rec.baseInh) { var c = parseColor(pc); if (c) { rec.baseFg = c; rec.baseInh = pc; } }
    }
    return rec.baseFg;
  }
  function queueFg(el, val, baseFg, over, halo, fromScreen) {
    var rec = record.get(el) || {};
    halo = !!(val && halo);
    // r60 — one owner per element's colour. Several parts propose a colour for the same copy (the text floor, the media
    // model, the halo, the screen check); each ran on its own evidence and the last writer won, so a fix the screen had
    // shown to be needed was undone by the next rule pass (Student Aid's label read 5.9:1 and was lifted, then put back;
    // Stripe's card copy read 1.2:1 on white over and over, r59 run). What the screen showed outranks every guess while
    // the ground it read is unchanged: a rule's colour is taken only when it reads on that ground too; a changed ground
    // (new picture, new verdict, new background) drops the screen's word and has the copy read again.
    if (!fromScreen && rec.scr) {
      // r62: a claim is what was SEEN: the screen's ground (screen read) or the ground range the painted styles give
      // (settle check). Either holds while the boxes under the copy paint as they did when it was made.
      var sc0 = rec.scrRange ? null : screenCopy.get(el), sigNow = copyGroundSig(el);
      if (rec.scrRange ? rec.scrSig !== sigNow : (!sc0 || !sc0.g || sc0.sig !== sigNow)) { rec.scr = null; rec.scrFix = null; rec.scrRange = null; if (sc0) { screenCopy.delete(el); screenQueueCopy(el); } }
      else if (!halo) {
        var want0 = val ? parseColor(val) : (baseFg || rec.baseFg || null);
        var reads0 = want0 && (rec.scrRange ? rangeWorst(want0, rec.scrRange) >= rec.scrRange.need : contrastRatio(want0, sc0.g) + 0.02 >= screenFixTarget(el, sc0.g));
        if (reads0) { rec.scr = null; rec.scrFix = null; rec.scrRange = null; }
        else { arbiterHeld++; if (diagEnabled) diagRecord("fg-held", { el: diagSel(el), want: val || null, keep: rec.scr, g: sc0 ? rgbStr(sc0.g) : "range" }, "fgh:" + diagSel(el) + ":" + (val || "null")); if (rec.fg !== rec.scr) { val = rec.scr; over = true; } else return; }
      }
    }
    if (val === rec.fg && halo === !!rec.halo) { if (val) rec.over = !!over; return; }
    if (val && !rec.fg) {
      rec.baseFg = baseFg;
      var pc = baseFg ? inhColorOf(el) : null, pcc = pc ? parseColor(pc) : null;
      rec.baseInh = pcc && rgbStr(pcc) === rgbStr(baseFg) ? pc : null;
    }
    rec.fg = val; rec.over = !!(val && over); rec.halo = halo;
    record.set(el, rec);
    var _fl = layerCache.get(el);
    // r47: an inline color with !important outranks the colour rule: the glyphs are painted through -webkit-text-fill-color
    // instead ("i"), which that inline colour does not set (USPS's "Create New Account" label, r46 Safari run).
    writes.push({ el: el, attr: "data-noir-fg", val: val ? (halo ? "h" : (inlineImportant(el, "color") ? "i" : "1")) : null, prop: "--noir-enh-fg", pval: val, _r: over ? "media" : "contrast", _ab: (_fl && _fl.auth) ? rgbStr(_fl.auth) : (baseFg ? rgbStr(baseFg) : null), _cb: (_fl && _fl.curOwn) ? rgbStr(_fl.curOwn) : null });
  }

  // ---------------------------------------------------------------------------------------------------
  // Model 5 — surface distinction: an author-distinct surface Core flattened gets back the author's separation
  // (capped at 3:1) as a neutral lift; inside moving subtrees, boxes the author never showed are flattened.
  // ---------------------------------------------------------------------------------------------------
  // Highest surface luminance (lifting a dark surface toward white) that keeps a small control's glyph ink legible:
  // icon <svg>s inside it paint with currentColor (their computed color); the floor is min(author glyph contrast
  // against the author surface, 3:1). null: no measurable glyph (Core's / the lift's word stands).
  function glyphLumCap(el, L) {
    var svgs = el.querySelectorAll("svg"), cap = null, authS = blend(L.authOwn, WHITE);
    for (var i = 0; i < svgs.length && i < 6; i++) {
      var sv = svgs[i], q = sv.getBoundingClientRect();
      if (q.width < 4 || q.height < 4) continue;
      var cs = getComputedStyle(sv), ink = parseColor(cs.color), au = parseColor(cs.getPropertyValue("--noir-o-fg"));
      if (!ink || ink.a < 0.5 || !au || au.a < 0.5) continue;
      var need = Math.min(contrastRatio(blend(au, authS), authS), 3);
      if (need < 1.5) continue;                                   // a decorative tint, not ink
      var li = relativeLuminance(ink), c = (li + 0.05) / (need * 1.03) - 0.05;
      if (c < 0) c = 0;
      cap = cap === null ? c : Math.min(cap, c);
    }
    return cap;
  }
  // r12 — a band the AUTHOR painted dark enough to carry light copy (a brand masthead, a promo strip) must stay a dark
  // band under every dark theme. Core maps lightness linearly between the theme's background and text poles; with a
  // mid-grey background (Gray, custom tints) that lands an author-dark band ABOVE the light-copy ceiling, so Core also
  // flips its copy to dark: a light slab on a dark page. The band keeps Core's hue and is set just above the page by the
  // dark-mode surface separation (≤ 1.35:1), never past the luminance where the theme's own text keeps 4.5:1; the text
  // pass then restores light copy on it. Themes whose poles already keep the band dark (Dark, Black) never reach this.
  function darkBandTone(el, L, p) {
    if (!themeVars || themeVars.isLightTheme || L.media || L.motion || L.authOwn.a < 0.9 || isSwatchLike(el)) return null;
    var tx = parseColor(themeVars.text);
    if (!tx) return null;
    var ceil = (relativeLuminance(tx) + 0.05) / 4.5 - 0.05;
    if (!(ceil > 0) || relativeLuminance(L.authOwn) >= ceil) return null;
    var P = layerOf(p), base = blend(L.curOwn, P.cur), cl = relativeLuminance(base);
    if (cl <= ceil) return null;
    var r = el.getBoundingClientRect();
    if (Math.max(r.width, r.height) <= 48 || r.width * r.height < 4800) return null;
    var pl = relativeLuminance(P.cur), lum = 1.35 * 1.06 * (pl + 0.05) - 0.05;
    if (lum > ceil) lum = Math.max(0, pl < ceil ? ceil : (pl + 0.05) / (1.35 * 1.06) - 0.05);
    return rgbStr(darkenToward(base, lum));
  }
  function darkenToward(base, lum) {
    if (relativeLuminance(base) <= lum) return { r: base.r, g: base.g, b: base.b, a: 1 };
    var lo = 0, hi = 1;
    for (var i = 0; i < 16; i++) {
      var t = (lo + hi) / 2, m = { r: base.r * (1 - t), g: base.g * (1 - t), b: base.b * (1 - t), a: 1 };
      if (relativeLuminance(m) > lum) lo = t; else hi = t;
    }
    return { r: Math.round(base.r * (1 - hi)), g: Math.round(base.g * (1 - hi)), b: Math.round(base.b * (1 - hi)), a: 1 };
  }
  // r36: background-clip:text gradient words (shopify.com's rotating "Online and in person." on its dark section) that
  // Core darkened as if the gradient were a background: every stop near black on black (1.5:1; 4.1:1 without Noir).
  // The author's own gradient comes back with each stop kept where it reads (>= 3:1) on the backdrop and lifted,
  // hue kept, where it does not. Built from the author gradient (Patch 19), so a re-plan over our own override gives
  // the same value.
  function clipTextGradient(el, L, p, rec) {
    if (!themeVars || themeVars.isLightTheme || !L.cs) return null;
    if (!/text/.test(L.cs.webkitBackgroundClip || L.cs.backgroundClip || "")) return null;
    var ab = (L.cs.getPropertyValue("--noir-o-bi") || "").replace(/\/\*[^*]*\*\//g, " ").trim();   // a comment can stand between a colour and its stop
    if (ab.indexOf("gradient(") < 0 || /url\(/.test(ab)) return null;
    var P = layerOf(p), bg = P && P.cur;
    if (!bg || relativeLuminance(bg) >= 0.2) return null;
    var TOK = /rgba?\([^)]+\)|hsla?\([^)]+\)|oklch\([^)]+\)|oklab\([^)]+\)|lab\([^)]+\)|lch\([^)]+\)|color\([^)]+\)|#[0-9a-fA-F]{3,8}\b/g;
    function worst(img) { var t = img.match(TOK) || [], w = 99, n = 0; for (var i = 0; i < t.length; i++) { var c = parseColor(t[i]); if (!c || c.a < 0.1) continue; n++; w = Math.min(w, contrastRatio(blendOver(c, c.a, bg), bg)); } return n ? w : 99; }
    if (!(rec && rec.bg === "gtext") && worst(L.cs.backgroundImage || "") >= 3) return null;   // Core's gradient reads
    var out = ab.replace(TOK, function (tok) {
      var c = parseColor(tok);
      if (!c || c.a < 0.1) return tok;
      if (contrastRatio(blendOver(c, c.a, bg), bg) >= 3) return rgbStr(c);
      var n = adaptiveContrastColor(c, c.a, [bg], 3.1, true);
      return n ? rgbStr({ r: n.r, g: n.g, b: n.b, a: c.a }) : rgbStr(c);
    });
    return worst(out) >= 3 ? out : null;
  }
  // r53: content the author stacked BEHIND its containers (z-index below 0: Etsy's "Save big" photo under its card's
  // gradient) shows through containers the author left transparent and through the page canvas. Core paints the html AND
  // the body, so the body's colour stops being the canvas and is drawn as a box above that content; a surface Noir or
  // Core gives a container the author left bare does the same. Those layers are made see-through ("flat"); a container
  // the author painted itself keeps its colour (it hid the content in the author's own page too).
  var buriedOver = new WeakSet();
  function formsStack(A, cs) {
    if (A === document.documentElement) return true;
    if (!cs) return false;
    if (cs.position !== "static" && cs.zIndex !== "auto") return true;
    if (parseFloat(cs.opacity) < 1 || cs.transform !== "none" || cs.filter !== "none" || cs.isolation === "isolate" || cs.mixBlendMode !== "normal") return true;
    if ((cs.webkitClipPath && cs.webkitClipPath !== "none") || (cs.clipPath && cs.clipPath !== "none") || (cs.webkitMaskImage && cs.webkitMaskImage !== "none")) return true;
    if (/transform|opacity|filter/.test(cs.willChange || "") || /paint|layout|strict|content/.test(cs.contain || "")) return true;
    if (cs.zIndex !== "auto") { var pp = parentOf(A), pcs = pp && pp.nodeType === 1 ? layerOf(pp).cs : null; if (pcs && /flex|grid/.test(pcs.display)) return true; }
    return false;
  }
  function exposeBuried(el, cs) {
    if (!themeVars || themeVars.isLightTheme || !cs || !(parseInt(cs.zIndex, 10) < 0)) return;
    // z-index works on a positioned box, and on a flex or grid item without positioning (Etsy's photo is a flex item).
    if (cs.position === "static") { var fp = parentOf(el), fcs = fp && fp.nodeType === 1 ? layerOf(fp).cs : null; if (!(fcs && /flex|grid/.test(fcs.display))) return; }
    var r = el.getBoundingClientRect();
    if (!(r.width >= 24 && r.height >= 24)) return;
    var htmlAuth = layerOf(document.documentElement).authOwn;
    for (var A = parentOf(el), d = 0; A && A.nodeType === 1 && d < 16; A = parentOf(A), d++) {
      if (A === document.documentElement) break;
      var AL = layerOf(A), acs = AL.cs;
      if (formsStack(A, acs)) break;   // the stacking root: its own background paints under the content
      var paintsNow = acs && (parseColor(acs.backgroundColor) || TRANSPARENT).a >= 0.05;
      var authBare = AL.authOwn.a < 0.05 || (A.tagName === "BODY" && !(htmlAuth && htmlAuth.a >= 0.05));
      if (paintsNow && authBare && !buriedOver.has(A)) { buriedOver.add(A); layerCache.delete(A); try { planSurface(A, layerOf(A)); } catch (_) {} }
    }
  }
  function planSurface(el, L) {
    var rec = record.get(el);
    var p = parentOf(el);
    if (!p || el.tagName === "HTML") return;
    var isBody = el.tagName === "BODY";
    // An opaque surface still rendered light on a backdrop Core darkened: a colour Core's parser missed (color-mix(),
    // relative colours, typed @property values, ...). Core's job, finished here as a neutral lift.
    // r47: under a negative (a filter: invert() on the element or an ancestor, from Core's site data or the page) any colour
    // written here is shown flipped: a 41-grey lift came out as a white square behind Wordle's gear (r46 Safari run).
    var negS = !isBody && !(rec && rec.scrim) ? invertedAncestor(el) : null;
    if (negS && negativeLosesCopy(negS)) negS = null;   // the negative goes (uninvert): plan as Core drew it
    var missed = rec && rec.scrim || negS ? null : coreMissedSurface(el, L, p, isBody);
    var fpGround = (!isBody && !missed && !(rec && rec.scrim) && !negS) ? floatingPillGround(el, L) : null;
    var fill = missed || fpGround || (rec && rec.scrim) || negS ? null : coreMissedFill(el, L, p, rec);
    var want = null, val = null, reason = null;
    if (buriedOver.has(el)) { want = "flat"; reason = "buried"; }
    else if (isBody) {
      if (themeVars && !themeVars.isLightTheme) {
        if (missed) { want = "lift"; val = themeVars.bg || missed; }
        else if (fill) { want = "fill"; val = fill.bi; }
      }
      if (!want && !(rec && rec.bg)) return;
    } else if (rec && rec.scrim) { /* the media model owns this layer (author scrim over media) */ }
    else if (negS) { /* under a negative: no surface of ours */ }
    else if ((val = textureGround(el, L, p, missed))) { want = "texture"; reason = "texture"; }
    else if (themeVars && themeVars.isLightTheme && !isSwatchLike(el)) { /* light themes: Core's light poles stand; only swatches are restored */ }
    else if ((val = clipTextGradient(el, L, p, rec))) { want = "gtext"; reason = "clip-text-gradient"; }
    else if (missed) { want = (rec && rec.bg === "mark" && rec.missMark) || lightSolidLayers(L.cs.backgroundImage) ? "mark" : "lift"; val = missed; reason = "core-missed"; }
    else if (fpGround) { want = "lift"; val = fpGround; reason = "floating-pill"; }
    else if (fill) { want = "fill"; val = fill.bi; reason = "core-missed-fill"; }
    // Gradient-only swatch: the author's own image. Keyed on the author gradient (Patch 19), not on Core's current
    // composite, which a re-plan can catch mid-restyle (a late-mounted swatch row lost its tag on transitionend).
    else if ((L.cs.getPropertyValue("--noir-o-bi") || "").indexOf("gradient(") >= 0 && isSwatchLike(el)) { want = "swatch"; val = "g"; }
    else if (L.unknown) { if (!(rec && rec.bg)) return; }
    else if ((val = darkBandTone(el, L, p))) { want = "lift"; reason = "dark-band"; }
    else if (L.curOwn.a > 0.05 || L.authOwn.a > 0.05) {
      var P = layerOf(p);
      var authD = contrastRatio(L.auth, P.auth), curD = contrastRatio(L.curBase, P.cur);
      var po = P.opaqueEl, prc = po ? record.get(po) : null;
      var isFixedOrSticky = !!(L.cs && (L.cs.position === "fixed" || L.cs.position === "sticky"));
      var hasBackdrop = !!(L.cs && ((L.cs.backdropFilter && L.cs.backdropFilter !== "none") || (L.cs.webkitBackdropFilter && L.cs.webkitBackdropFilter !== "none")));
      var noAuthorBg = !(L.cs && (L.cs.getPropertyValue("--noir-o-bg") || "").trim());
      var isInteractive = el.matches(INTERACTIVE_FILL_SELECTOR) || el.getAttribute("role") === "button";
      var protectedFloat = isFixedOrSticky || hasBackdrop || floatingPillCtx(el, L) || (noAuthorBg && isInteractive);
      if (L.motion) {
        if (authD < 1.06 && curD >= 1.12 && !protectedFloat) want = "flat";
      } else if (authD < 1.06 && curD >= 1.06 && prc && (prc.bg === "lift" || prc.bg === "mark" || prc.bg === "shade") && prc.bgVal && !isSwatchLike(el) && !protectedFloat) {
        // One author surface split in two by our own lift of its parent (a banner and its inner row): follow the parent.
        // r51: with the parent's colour, not by turning see-through. A box made transparent no longer covers what lies
        // under it: Reddit's search field showed the placeholder its own box hides ("Search Reddit" twice, r48-r50
        // Safari runs), and showed the black of a parent whose lift a component rule outranked.
        want = "lift"; val = prc.bgVal; reason = "follow-parent";
      } else if (isTextControl(el) && L.authOwn.a < 0.05 && curD > 1.02 && !L.media) {
        // Preserve visibility of transparent text/select controls on dark themes: only flatten if already bordered.
        var _bw = (parseFloat(L.cs.borderTopWidth) || 0) + (parseFloat(L.cs.borderBottomWidth) || 0) + (parseFloat(L.cs.borderLeftWidth) || 0) + (parseFloat(L.cs.borderRightWidth) || 0);
        if (!(themeVars && themeVars.isLightTheme) && _bw < 1) {
          want = "edge";
          val = themeVars && themeVars.text ? "color-mix(in srgb, " + themeVars.text + " 28%, transparent)" : "rgba(255, 255, 255, 0.28)";
        } else {
          want = "flat";
        }
      } else if (isSwatchLike(el)) {
        var obi = L.cs.getPropertyValue("--noir-o-bi") || "";
        if (obi.indexOf("gradient(") >= 0) { want = "swatch"; val = "g"; }   // two-tone / gradient swatch: the author's own image
        // r15 (#27): a near-black swatch Core leaves as it is still needs the ring that [data-noir-swatch="1"] draws on
        // a dark page, or "Obsidian Black" vanishes into the page.
        else if (L.authOwn.a > 0.5 && (contrastRatio(blend(L.authOwn, WHITE), blend(L.curOwn, BLACK)) > 1.05 ||
                 (!(themeVars && themeVars.isLightTheme) && relativeLuminance(blend(L.authOwn, WHITE)) < 0.04))) { want = "swatch"; val = rgbStr(L.authOwn); }
      } else if (!L.media && !(themeVars && themeVars.isLightTheme) && authD < 1.02 && L.authOwn.a >= 0.9 && authorElevated(el, L, rec) && curD < 1.06) {
        // r15 (OLED benchmark #9 / #11): a surface the author separated ONLY by its shadow (a white card or pill on a
        // white page) has no separation left on a dark page: a shadow does not show on black. It keeps its fill and
        // takes a hairline edge (how a control is drawn on an OLED page). Not a lighter fill: on the Gray theme a lifted
        // card took the muted copy inside it below AA (oklch 0.829 on rgb(89,92,90): 3.99 where the author had 7.7).
        var ia = el.matches(INTERACTIVE_FILL_SELECTOR);
        want = "edge"; val = themeVars && themeVars.text ? "color-mix(in srgb, " + themeVars.text + " " + (ia ? 34 : 20) + "%, transparent)" : "rgba(255, 255, 255, " + (ia ? 0.34 : 0.2) + ")";
      } else if (!L.media && !(themeVars && themeVars.isLightTheme) && (authD >= 1.02 || (authD >= 1.01 && L.authOwn.a > 0.5 && el.matches(INTERACTIVE_FILL_SELECTOR)))
                 && (L.authOwn.a >= 0.9 || smallBox(el) || el.matches(INTERACTIVE_FILL_SELECTOR))
                 && curD < (L.authOwn.a > 0.5 && el.matches(INTERACTIVE_FILL_SELECTOR) ? Math.max(Math.min(authD, 3), 1.2) : Math.min(authD, 3)) * 0.97) {
        // r15 (OLED benchmark #9): an interactive fill the author set only slightly off its page (#f0f0f0 pill on
        // #f3f4f6, 1.04:1) keeps that ratio under Core, which near black is (6,6,6) on (0,0,0): the control vanishes.
        // Controls get at least the 1.2:1 surface tier on a dark page.
        // Dark-mode surface separation (Core's own tiers sit at ~1.2-1.4:1), never the author's full light-page contrast.
        // Small controls (knobs, thumbs, dots, chips) keep up to 3:1 of the author's separation; an interactive fill or a
        // shadow-elevated card the author separated only subtly still reads as one (1.2:1).
        var tgt = 0, sr = null;
        if (authD >= 1.25) {
          sr = el.getBoundingClientRect();
          var smallCtl = Math.max(sr.width, sr.height) <= 48 && sr.width * sr.height <= 2400;
          tgt = smallCtl ? Math.min(authD, 3) : Math.min(authD, 1.35);
          // r11 — OLED: a large non-interactive surface the AUTHOR painted (near-)black (a black brand header, footer,
          // promo band) is already what dark mode wants. It stays true black; lifting it to grey to mimic its light-page
          // separation is what turned a luxury site's black header grey. Buttons and small controls keep their lift.
          // r11 — the same holds for a large author-BLACK button (a luxury PDP's "Add to bag"): r10 lifted it to a grey
          // slab because buttons were excluded. It stays black and gets its shape from a hairline edge instead, the way
          // a black control is drawn on a black dark-mode page.
          if (!smallCtl && L.authOwn.a >= 0.9 && relativeLuminance(L.authOwn) < 0.012) {
            tgt = 0;
            if (el.matches(INTERACTIVE_FILL_SELECTOR) && curD < 1.15) { want = "edge"; val = themeVars && themeVars.text ? "color-mix(in srgb, " + themeVars.text + " 34%, transparent)" : "rgba(255, 255, 255, 0.34)"; }
          }
        } else if ((authD >= 1.01 && L.authOwn.a > 0.5 && el.matches(INTERACTIVE_FILL_SELECTOR)) || authorElevated(el, L, rec) || (authD >= 1.04 && L.authOwn.a > 0.5 && fieldShape(el))
                   || (authD >= 1.04 && tintControl(el, L))) {
          // r50: a control the author drew as a faint tint of its page (Etsy's "Get inspired": 5% brown on white, a
          // visible pill there) keeps its alpha under Core, and 5% of a dark colour on a black page is no pill at all.
          // It takes the same 1.2:1 control tier as an opaque one.
          tgt = 1.2;
        }
        if (tgt && curD < tgt * 0.97) {
          var pl = relativeLuminance(P.cur), tg2 = tgt * 1.06;   // land above the target, not on it (8-bit rounding)
          if (pl >= 0.4) {
            // r26: never emit a light lift while parent itself is still transiently light on a dark theme.
            tgt = 0;
          } else {
            var lum = clamp01(tg2 * (pl + 0.05) - 0.05);
            // The control's own glyph ink (currentColor icons) outranks its separation from the page: the lift stops
            // where the glyph would drop below min(author glyph/surface contrast, 3:1). No useful lift fits → none.
            if (sr) {
              var cap = glyphLumCap(el, L);
              if (cap !== null && cap < lum) {
                var baseL = relativeLuminance(blend(L.curOwn, P.cur));
                if (cap <= baseL + 0.01 || (cap + 0.05) / (pl + 0.05) < 1.15) tgt = 0; else lum = cap;
              }
            }
            // A chromatic Core colour (a dark purple card) is lifted along its own hue toward white; neutral stays grey.
            // r26: if Core missed the surface and left it light (> 0.35), darken toward the dark lift target instead of emitting white.
            var base = blend(L.curOwn, P.cur);
            var lifted = relativeLuminance(base) > 0.35 ? darkenToward(base, Math.min(lum, 0.25)) : liftToward(base, lum);
            // A gradient fill would paint over a colour-only lift: the mark replaces the whole background.
            if (tgt) { want = (L.stops || (sr && Math.max(sr.width, sr.height) <= 48)) ? "mark" : "lift"; val = rgbStr(lifted); }
          }
        }
      }
    }
    // r26 polarity invariant: never emit a near-white lift or mark on a dark theme.
    if (themeVars && !themeVars.isLightTheme && (want === "lift" || want === "mark") && val) {
      var lvCheck = parseColor(val);
      if (!lvCheck || relativeLuminance(lvCheck) > 0.35) { want = null; val = null; reason = null; }
    }
    // r47: an inline background-color with !important outranks every stylesheet rule (USPS's "Create New Account":
    // background-color: #fff !important in its style attribute, r46 Safari run): the colour goes in as a solid image layer
    // over it ("mark" paints both), which the inline colour does not reach.
    if (want === "lift" && authorInlineImportant(el, "background-color") && (!L.cs || !L.cs.backgroundImage || L.cs.backgroundImage === "none" || (rec && rec.bg === "mark"))) want = "mark";
    if (rec && rec.bgShade && (want === "lift" || want === "mark")) want = "shade";   // r50: background channel lost
    if (rec && rec.bgLost && (want === "lift" || want === "mark" || want === "swatch")) want = null;   // cascade not ours
    var prev = (rec && rec.bg) || null;
    // r26/r27: keep an existing edge on a fixed/sticky floating bar or button during transient ab:null or light-on-dark restyles.
    if (!want && prev === "edge" && L.cs && (L.cs.position === "fixed" || L.cs.position === "sticky") && (!(L.cs.getPropertyValue("--noir-o-bg") || "").trim() || (themeVars && !themeVars.isLightTheme && relativeLuminance(L.authOwn) >= 0.35 && relativeLuminance(L.curBase) < 0.2))) return;
    if (want === prev && (!want || rec.bgVal === val)) return;
    var r2 = rec || record.get(el) || {};   // r35: authorElevated may have made the record this pass
    if (want && !r2.ovBg) { r2.baseBg = L.curOwn; }
    r2.baseBi = want === "fill" ? fill.base : null;
    r2.fillAnim = want === "fill" && (r2.fillAnim !== false || prev !== "fill") && finiteAnimRunning(el);
    r2.bg = want; r2.bgVal = val; r2.ovBg = !!want || !!r2.timgBg; r2.missMark = want === "mark" && reason === "core-missed";
    record.set(el, r2);
    // r49: a picture turned into a dark texture changes the ground of the copy on it: judged again over the new ground.
    if ((want === "texture") !== (prev === "texture") && mediaIO) rejudgeSubtree(el);
    // r51: any later change of a surface Noir already decided (lift to mark, a lost write cleared) changes the ground of
    // everything planned on it since: that is judged again too. The first decision needs none (parents plan first).
    else if (prev && prev !== want && el.firstElementChild && !(r2.rejG === gen)) { r2.rejG = gen; rejudgeSubtree(el); }
    if (want === "flat") L.cur = P ? P.cur : L.cur;
    else if (want === "fill") { L.cur = blend(fill.c, layerOf(p).cur); L.stops = null; }
    else if (want && want !== "edge" && want !== "gtext") { L.cur = blend(parseColor(val), layerOf(p).cur); if (want === "mark") { L.stops = null; L.curBase = L.cur; } }
    else L.cur = L.curBase;
    // r46: a backdrop Core missed turned dark under copy that was already judged against its light paint (the copy of a
    // page whose stylesheets Core could not read at all: jobs.northwell.edu's job list stayed dark grey on black). What
    // is inside is judged again against the new backdrop.
    if ((reason === "core-missed" || (isBody && want === "lift")) && prev !== "lift" && prev !== "mark" && el.querySelector) rejudgeSubtree(el);
    if (reason === "core-missed" && el.querySelectorAll) {
      try {
        var dImgs = el.querySelectorAll("img");
        for (var di = 0; di < dImgs.length && di < 16; di++) {
          var dImg = dImgs[di];
          if (qrLike(dImg)) continue;
          layerCache.delete(dImg);
          var dupJob = false;
          for (var ji = 0; ji < imageJobs.length; ji++) { if (imageJobs[ji].el === dImg) { dupJob = true; break; } }
          if (!dupJob) imageJobs.push({ el: dImg, inView: true });
        }
      } catch (_) {}
    }
    if (prev && prev !== want) writes.push({ el: el, attr: prev === "swatch" ? "data-noir-swatch" : "data-noir-surface", val: null, prop: prev === "fill" || prev === "gtext" ? "--noir-enh-fill" : "--noir-enh-bg", pval: null, _r: want ? ("replace->" + want) : "clear", _ab: L.cs ? (L.cs.getPropertyValue("--noir-o-bg") || "").trim() : "", _cb: rgbStr(L.curOwn) });
    if (want === "swatch" && val === "g") writes.push({ el: el, attr: "data-noir-swatch", val: "g", _r: reason || "swatch-g" });
    else if (want === "swatch") writes.push({ el: el, attr: "data-noir-swatch", val: "1", prop: "--noir-enh-bg", pval: val, _r: reason || "swatch" });
    else if (want === "gtext") writes.push({ el: el, attr: "data-noir-surface", val: "gtext", prop: "--noir-enh-fill", pval: val, _r: reason });
    else if (want === "fill") { writes.push({ el: el, attr: "data-noir-surface", val: "fill", prop: "--noir-enh-fill", pval: val, _r: reason || "fill" }); if (prev !== "fill" && fill && fill.wash) rejudgeSubtree(el); }
    else if (want) writes.push({ el: el, attr: "data-noir-surface", val: want, prop: "--noir-enh-bg", pval: val, _r: reason || want, _ab: L.cs ? (L.cs.getPropertyValue("--noir-o-bg") || "").trim() : "", _cb: rgbStr(L.curOwn) });
  }
  // ---------------------------------------------------------------------------------------------------
  // Model 6 — ink paints: a text-free ::before/::after painted by background-color (masked glyphs, indicator dots,
  // dashes, scroll thumbs) is INK, not a surface. Core darkens it like a surface; it keeps min(author contrast, 3:1)
  // against the element's backdrop (light ink on a dark backdrop). Over media its backdrop is unknown: the author's own
  // paint, which was designed against that media.
  // ---------------------------------------------------------------------------------------------------
  function inkFor(el, L, ps, prev, prevBase, out) {
    if (!ps || ps.content === "none" || ps.content === "normal" || ps.display === "none" || ps.visibility === "hidden") return null;
    if (ps.content !== '""' && ps.content !== "''" && ps.content.indexOf("url(") !== 0) return null;   // text pseudo: the floor owns it
    var cur = parseColor(ps.backgroundColor);
    if (!cur || cur.a < 0.08) return null;
    // Our own ink is showing: judge against Core's paint underneath it (no ping-pong on re-plans).
    if (prev && prevBase && rgbStr(cur) === prev) cur = prevBase;
    out.base = cur;
    var auth = parseColor(ps.getPropertyValue("--noir-o-bg"));
    if (!auth || auth.a < 0.08) return null;                                 // author paint unknown: Core's word stands
    var w = parseFloat(ps.width), h = parseFloat(ps.height);
    var mk = ps.webkitMaskImage || ps.maskImage, masked = !!(mk && mk !== "none");
    if (!(w > 0 && h > 0)) { var r = el.getBoundingClientRect(); w = r.width; h = r.height; }
    var small = Math.max(w, h) <= 64, thin = Math.min(w, h) <= 8 && Math.max(w, h) <= 640;
    if (!masked && !small && !thin) return null;
    if (L.media || siblingMediaUnder(el)) return contrastRatio(blend(auth, BLACK), blend(cur, BLACK)) > 1.15 ? rgbStr(auth) : null;
    var authC = contrastRatio(blend(auth, L.auth), L.auth), curC = contrastRatio(blend(cur, L.cur), L.cur);
    var tgt = Math.min(authC, 3);
    if (tgt < 1.1 || curC >= tgt * 0.95) return null;
    var bl = relativeLuminance(L.cur), light = bl < 0.4, tg2 = tgt * 1.06;
    var lum = clamp01(light ? tg2 * (bl + 0.05) - 0.05 : (bl + 0.05) / tg2 - 0.05);
    var ok = rgbToOklch(auth.r, auth.g, auth.b);
    // Achromatic author ink stays grey; a coloured mark keeps its hue at the target lightness.
    if (ok.C < 0.04) { var v = Math.round(255 * linearToSrgb(lum)); return rgbStr({ r: v, g: v, b: v, a: 1 }); }
    var c = adaptiveContrastColor({ r: auth.r, g: auth.g, b: auth.b, a: 1 }, 1, [L.cur], tg2, light);
    return rgbStr({ r: c.r, g: c.g, b: c.b, a: 1 });
  }
  // A control's border over media was drawn against the media, which Noir leaves as it is: the author's border colour
  // returns when Core's differs (outlines of labelled controls on hero photos).
  var BORDER_STYLE_WORDS = /^(none|hidden|dotted|dashed|solid|double|groove|ridge|inset|outset|thin|medium|thick|inherit|initial|unset|revert)$/i;
  function authorBorder(el, cs) {
    var v = (cs.getPropertyValue("--noir-o-bd") || "").replace(/!important/i, "").trim();
    if (!v || v.indexOf("var(") !== -1) return null;
    var toks = v.match(/#[0-9a-f]{3,8}\b|(?:rgba?|hsla?)\([^)]*\)|[a-z]+/gi) || [];
    for (var i = 0; i < toks.length; i++) {
      if (BORDER_STYLE_WORDS.test(toks[i])) continue;
      if (/^currentcolor$/i.test(toks[i])) return authorFg(el, cs);
      var c = parseColor(toks[i]);
      if (c) return c;
    }
    return null;
  }
  // r46: a border still drawn light where Core darkened the page around it, from a rule Core never read (a stylesheet it
  // could not fetch, a rule inserted by script, a shadow root's own styles): a card's #d2d2d7 edge became a bright line
  // and a photo's white 6px ring (white on the white page, so invisible as designed) a glaring circle on black
  // (Northwell's portraits). The author drew it against a light backdrop: it keeps that contrast against the dark one
  // Core gave, never more than the 3:1 a control edge needs (a white-on-white ring disappears, a light divider stays
  // a quiet one). A border whose recorded author colour is dark was lightened by Core on purpose and stays.
  function missedLightBorder(el, L, prev) {
    if (!themeVars || themeVars.isLightTheme || !L.cs || L.media || L.motion) return null;
    var cs = L.cs, sides = ["Top", "Right", "Bottom", "Left"], cols = [], cur = [], any = false;
    var pe = parentOf(el), P = pe ? layerOf(pe) : null;   // the edge separates the box from what is around it
    if (!P || !P.cs || P.media) return null;
    var bg = P.cur, ab = P.auth;
    if (!bg || !ab || relativeLuminance(bg) >= 0.2 || relativeLuminance(ab) < 0.5) return null;
    var ob = (cs.getPropertyValue("--noir-o-bd") || "").trim();
    if (ob) { var oa = authorBorder(el, cs); if (!oa || relativeLuminance(blend(oa, WHITE)) < 0.5) return null; }
    try { if (siblingMediaUnder(el)) return null; } catch (_) {}
    for (var i = 0; i < 4; i++) {
      var sd = sides[i], c = parseColor(cs["border" + sd + "Color"]), st = cs["border" + sd + "Style"];
      cur.push(c ? rgbStr(c) : "transparent");
      var vis = !!(c && st && st !== "none" && st !== "hidden" && (parseFloat(cs["border" + sd + "Width"]) || 0) >= 0.75 && c.a >= 0.08);
      if (!vis) { cols.push(c ? rgbStr(c) : "transparent"); continue; }
      var shown = blendOver(c, c.a, bg);
      if (relativeLuminance(shown) < 0.35) { cols.push(rgbStr(c)); continue; }
      any = true;
      var tgt = Math.max(1, Math.min(contrastRatio(blendOver(c, c.a, ab), ab), 3)), pl = relativeLuminance(bg);
      var v = Math.round(255 * linearToSrgb(clamp01(tgt * (pl + 0.05) - 0.05)));
      cols.push(tgt <= 1.02 ? rgbStr(bg) : rgbStr({ r: v, g: v, b: v, a: 1 }));
    }
    function sideList(a) { return a[0] === a[1] && a[1] === a[2] && a[2] === a[3] ? a[0] : a.join(" "); }
    if (prev && sideList(cur) === prev) return prev;
    return any ? sideList(cols) : null;
  }
  function borderOverMedia(el, L) {
    var cs = L.cs;
    if (!cs || !(parseFloat(cs.borderTopWidth) >= 1) || cs.borderTopStyle === "none" || cs.borderTopStyle === "hidden") return null;
    if (!cs.getPropertyValue("--noir-o-bd")) return null;
    var cur = parseColor(cs.borderTopColor);
    if (!cur || cur.a < 0.08) return null;
    if (!(L.media || siblingMediaUnder(el))) return null;
    var auth = authorBorder(el, cs);
    if (!auth || auth.a < 0.08) return null;
    var rec = record.get(el);
    if (rec && rec.inkBd && rgbStr(cur) === rec.inkBd) return rec.inkBd;   // ours is showing
    return contrastRatio(blend(auth, BLACK), blend(cur, BLACK)) > 1.15 ? rgbStr(auth) : null;
  }
  // A control floating over an earlier sibling photo/video (overlay play buttons, CTA rows on a hero): the media is
  // under it although no ancestor paints it.
  function siblingMediaUnder(el, depth) {
    var r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    for (var e = el, d = 0, dm = depth || 3; e && d < dm; e = e.parentElement, d++) {
      // Media painted before an opaque layer of el's own chain (a button disc, a card) is covered by that paint.
      if (e !== el && layerOf(e).curOwn.a >= 0.995) break;
      for (var s = e.previousElementSibling, k = 0; s && k < 6; s = s.previousElementSibling, k++) {
        var m = /^(IMG|VIDEO|PICTURE|CANVAS)$/.test(s.tagName) ? s : (s.querySelector ? s.querySelector("img, video, canvas") : null);
        if (!m || (m.hasAttribute("data-noir-timg") && m.getAttribute("data-noir-timg") !== "dim" && m.getAttribute("data-noir-timg") !== "dim-rim")) continue;   // a treated cutout: the page is its backdrop (a dimmed photo is still the photo)
        var mrec = record.get(m);
        if (mrec && mrec.opaqueShare != null && mrec.opaqueShare < 0.9) continue;
        var mr = m.getBoundingClientRect();
        if (mr.width >= 80 && mr.height >= 60 && cx >= mr.left && cx <= mr.right && cy >= mr.top && cy <= mr.bottom) return m;
      }
    }
    return null;
  }
  function isRadioOrCheckControl(el) {
    if (!el || el.nodeType !== 1) return false;
    var t = el.tagName;
    if (t === "INPUT") {
      var tp = (el.getAttribute("type") || "").toLowerCase();
      return tp === "radio" || tp === "checkbox";
    }
    var rl = el.getAttribute ? (el.getAttribute("role") || "").toLowerCase() : "";
    return rl === "radio" || rl === "checkbox" || rl === "switch" || rl === "combobox";
  }
  // r32: every visible side is judged on its own. r31 stopped at the first visible side and wrote that side's lift to
  // all four (border-color is one value), so a dark top side overwrote a bright bottom accent (tab indicator, focus
  // bar) and a readable top side left collapsed sides dark. The value is now a 1-4 colour border-color list in
  // top/right/bottom/left order: collapsed sides lifted, readable or invisible sides keep their computed colour.
  // The element's own border rides on --noir-enh-bd, ::before on --noir-enh-bd-b and ::after on --noir-enh-bd-a (r33);
  // border-color accepts 1-4 values from a var(), so no new attributes.
  // r34: a side is collapsed below WCAG 1.4.11's 3:1 (2.4:1 for a disabled control, its own lift target). r31-r33 used
  // 2.6:1, so a side between 2.6 and 3:1 was left as it was. Core maps the same author colour differently on Apple
  // WebKit and WebKitGTK: a #0a84ff tab underline came out at 3.31:1 in WebKitGTK and at 2.99:1 in WKWebView on macOS,
  // where it was kept under 3:1. Such a side is now lifted to 3.2:1, hue kept.
  function darkBorderLift(el, cs, bgRgb, prev) {
    if (!themeVars || themeVars.isLightTheme || !cs || !bgRgb) return null;
    var sides = ["Top", "Right", "Bottom", "Left"];
    var isDisabled = !!(el && (el.disabled || (el.getAttribute && el.getAttribute("aria-disabled") === "true")));
    var floor = isDisabled ? 2.4 : 3.0;
    var cols = [], cur = [], anyCollapsed = false, liftMemo = {};
    for (var i = 0; i < sides.length; i++) {
      var s = sides[i];
      var st = cs["border" + s + "Style"];
      var c = parseColor(cs["border" + s + "Color"]);
      cur.push(c ? rgbStr(c) : "transparent");
      var visible = !!(c && st && st !== "none" && st !== "hidden" && (parseFloat(cs["border" + s + "Width"]) || 0) >= 0.75 && c.a >= 0.08);
      if (!visible || contrastRatio(blendOver(c, c.a, bgRgb), bgRgb) >= floor) { cols.push(c ? rgbStr(c) : "transparent"); continue; }
      anyCollapsed = true;
      var k = rgbStr(c);
      if (!liftMemo[k]) {
        var baseAlpha = isDisabled ? 0.55 : Math.max(c.a, 0.85);
        var lifted = adaptiveContrastColor(c, baseAlpha, [bgRgb], isDisabled ? 2.4 : 3.2, true);
        liftMemo[k] = rgbStr({ r: lifted.r, g: lifted.g, b: lifted.b, a: baseAlpha });
      }
      cols.push(liftMemo[k]);
    }
    function sideList(a) { return a[0] === a[1] && a[1] === a[2] && a[2] === a[3] ? a[0] : a.join(" "); }
    // Our own write is what the computed style now reports: keep it (no flip-flop between lifted and unlifted).
    if (prev && sideList(cur) === prev) return prev;
    return anyCollapsed ? sideList(cols) : null;
  }
  function pseudoBorderFor(el, L, ps, prev) {
    if (!ps || (ps.content !== '""' && ps.content !== "''")) return null;
    return darkBorderLift(el, ps, L.curBase, prev);
  }
  function planInk(el, L) {
    var rec = record.get(el);
    var r = el.getBoundingClientRect();
    var vb = null, va = null, ob = {}, oa = {};
    var pb = rec ? rec.inkB || null : null, pa = rec ? rec.inkA || null : null;
    var gb = false, ga = false, pgb = !!(rec && rec.glyphB), pga = !!(rec && rec.glyphA);
    var pbdB = rec ? rec.inkBdB || null : null, pbdA = rec ? rec.inkBdA || null : null, pbdVal = rec ? rec.inkBd || null : null;
    var vbdB = null, vbdA = null, vbd = null;
    var pkb = rec ? rec.keepB || null : null, pka = rec ? rec.keepA || null : null, vkb = null, vka = null;
    // r41: an empty overlay laid on a picture (espn.com's play button: a box over the whole video still, its ::before a
    // translucent white disc, its ::after an SVG glyph) carries its marks in its pseudo boxes too. Core darkened the disc,
    // so the author's dark glyph sat on a black disc; over media both are the author's own (the photo was not changed).
    var overArt = Math.min(r.width, r.height) > 64 && L.cs && L.cs.position === "absolute" && !(el.textContent || "").trim() && !el.firstElementChild && siblingMediaUnder(el, 2);
    if (Math.min(r.width, r.height) <= 64 || overArt) {   // pseudo marks live on small boxes and thin bars (rails, dividers)
      var psb = getComputedStyle(el, "::before"), psa = getComputedStyle(el, "::after");
      if (Math.max(r.width, r.height) <= 640 || overArt) {
        vb = inkFor(el, L, psb, pb, rec && rec.inkBaseB, ob);
        va = inkFor(el, L, psa, pa, rec && rec.inkBaseA, oa);
      }
      if (overArt || L.media) { vkb = authorGlyph(psb, pkb); vka = authorGlyph(psa, pka); }
      else {
        if (!vb) gb = pseudoGlyphInverts(el, L, psb, pgb);
        if (!va) ga = pseudoGlyphInverts(el, L, psa, pga);
      }
      vbdB = pseudoBorderFor(el, L, psb, pbdB);
      vbdA = pseudoBorderFor(el, L, psa, pbdA);
    }
    var pbd = pbdVal;
    vbd = borderOverMedia(el, L);
    if (!vbd && (isRadioOrCheckControl(el) || (r.width >= 8 && r.height >= 8 && Math.max(r.width, r.height) <= 40))) {
      vbd = darkBorderLift(el, L.cs, L.curBase, pbd);
    }
    if (!vbd) vbd = missedLightBorder(el, L, pbd);
    if (vb === pb && va === pa && gb === pgb && ga === pga && vbdB === pbdB && vbdA === pbdA && vbd === pbd && vkb === pkb && vka === pka) return;
    var r2 = rec || {};
    r2.keepB = vkb; r2.keepA = vka;
    if (vb && !pb) r2.inkBaseB = ob.base;
    if (va && !pa) r2.inkBaseA = oa.base;
    r2.inkB = vb; r2.inkA = va; r2.glyphB = gb; r2.glyphA = ga; r2.inkBdB = vbdB; r2.inkBdA = vbdA; r2.inkBd = vbd; record.set(el, r2);
    var tok = [vb ? "b" : "", va ? "a" : "", gb ? "ib" : "", ga ? "ia" : "", vbdB ? "bb" : "", vbdA ? "ba" : "", vbd ? "bd" : "", vkb ? "kb" : "", vka ? "ka" : ""].filter(Boolean).join(" ");
    writes.push({ el: el, attr: "data-noir-ink", val: tok || null, prop: "--noir-enh-bd", pval: vbd });
    writes.push({ el: el, attr: "data-noir-ink", val: tok || null, prop: "--noir-enh-bd-b", pval: vbdB });
    writes.push({ el: el, attr: "data-noir-ink", val: tok || null, prop: "--noir-enh-bd-a", pval: vbdA });
    writes.push({ el: el, attr: "data-noir-ink", val: tok || null, prop: "--noir-enh-ink-b", pval: vb });
    writes.push({ el: el, attr: "data-noir-ink", val: tok || null, prop: "--noir-enh-ink-a", pval: va });
    writes.push({ el: el, attr: "data-noir-ink", val: tok || null, prop: "--noir-enh-bi-b", pval: vkb });
    writes.push({ el: el, attr: "data-noir-ink", val: tok || null, prop: "--noir-enh-bi-a", pval: vka });
  }
  // r41: Core shows its own negative of a CSS glyph image (an SVG wrapper that filters the author's picture). Over media
  // the author's glyph was drawn for the picture, not for the page: the wrapper's own source (the author's picture as a
  // data: URL) is shown again. Null when Core left the glyph as drawn.
  function authorGlyph(ps, prev) {
    if (!ps || ps.content === "none" || ps.content === "normal" || ps.display === "none") return null;
    var bi = ps.backgroundImage || "";
    if (prev && bi.indexOf(prev.slice(4, 60)) !== -1) return prev;   // ours is showing
    var m = bi.match(/^url\(\s*["']?data:image\/svg\+xml;base64,([A-Za-z0-9+\/=]+)["']?\s*\)$/);
    if (!m || m[1].length > 400000) return null;
    var svg; try { svg = atob(m[1]); } catch (_) { return null; }
    if (svg.indexOf("noir-inverted-image-filter") === -1) return null;
    var h = svg.match(/xlink:href="([^"]+)"/);
    return h && /^data:image\//.test(h[1]) ? 'url("' + h[1].replace(/"/g, "%22") + '")' : null;
  }
  // ---------------------------------------------------------------------------------------------------
  // Model 7 — CSS glyph images: a single url() background on a box that paints no fill and shows no text (icons,
  // image-replacement logos, sprite arrows), or on an empty pseudo. The art was drawn for the author's LIGHT backdrop;
  // where Core darkened it, ink that vanishes (pixel evidence; unreadable pixels: the backdrop polarity alone) gets the
  // hue-preserving invert. Never a plate or mat: sprite glyphs share sheet coordinates with their neighbours.
  // ---------------------------------------------------------------------------------------------------
  var glyphImgs = new Map();   // url -> { img, state: 0 loading | 1 ready | 2 failed, waiters: Map(el -> onReady) }
  function glyphUrl(bi) {
    if (!bi || bi.indexOf(",") !== -1 && /url\(.*,.*url\(|gradient\(/.test(bi)) return null;
    var m = bi.match(/^url\(\s*(["']?)(.*?)\1\s*\)$/);
    return m ? m[2] : null;
  }
  function textHidden(el, cs) {
    var t = (el.textContent || "").trim();
    if (!t) return true;
    var ti = parseFloat(cs.textIndent) || 0, fs = parseFloat(cs.fontSize) || 0, c = parseColor(cs.color);
    return Math.abs(ti) >= 500 || fs < 2 || (c && c.a < 0.05);
  }
  function bgLen(v, ref) { if (/px$/.test(v)) return parseFloat(v); if (/%$/.test(v)) return ref * parseFloat(v) / 100; return null; }
  function bgPos(v, free) {
    if (v === "left" || v === "top") return 0;
    if (v === "right" || v === "bottom") return free;
    if (v === "center") return free / 2;
    if (/%$/.test(v)) return free * parseFloat(v) / 100;
    return parseFloat(v) || 0;
  }
  // CSS background images (glyphs and media share it): one cached Image per url — a plain cache hit of what the page
  // already loaded (never a CORS re-fetch). onReady(waiter) runs for every element that asked while it loaded.
  function bgImage(url, waiter, onReady) {
    var e = glyphImgs.get(url);
    if (!e) {
      if (glyphImgs.size >= 64) return null;
      e = { img: new Image(), state: 0, waiters: new Map() };
      glyphImgs.set(url, e);
      e.img.decoding = "async";
      e.img.onload = function () { e.state = 1; e.waiters.forEach(function (fn, w) { if (w.isConnected) fn(w); }); e.waiters.clear(); if (active) schedule(); };
      e.img.onerror = function () { var had = e.probe || e.waiters.size; e.state = 2; e.waiters.clear(); if (had && active) { gen++; requeueNear(); schedule(); } };
      e.img.src = url;
    }
    if (e.state === 0) { if (waiter) e.waiters.set(waiter, onReady); return "defer"; }
    return e.state === 1 && e.img.naturalWidth && e.img.naturalHeight ? e.img : null;
  }
  // Where a single, non-repeating background image is drawn in a bw x bh box (background-size / -position).
  function bgPlace(cs, nw, nh, bw, bh) {
    var sz = String(cs.backgroundSize || "auto").split(/\s+/), dw = nw, dh = nh;
    if (sz[0] === "cover" || sz[0] === "contain") {
      var sc = sz[0] === "cover" ? Math.max(bw / nw, bh / nh) : Math.min(bw / nw, bh / nh); dw = nw * sc; dh = nh * sc;
    } else {
      var a = bgLen(sz[0], bw), b = bgLen(sz[1] || "auto", bh);
      if (a != null && b != null) { dw = a; dh = b; } else if (a != null) { dw = a; dh = nh * a / nw; } else if (b != null) { dh = b; dw = nw * b / nh; }
    }
    if (dw < 1 || dh < 1) return null;
    var pos = String(cs.backgroundPosition || "0px 0px").split(/\s+/);
    return { x: bgPos(pos[0], bw - dw), y: bgPos(pos[1] || "50%", bh - dh), dw: dw, dh: dh };
  }
  // Draw the part of `img` under box-relative rect (l, t, r, b) into the shared sample canvas (<= mw x mh).
  // Returns ImageData, null (nothing there) or { tainted: true }.
  function samplePlaced(img, P, l, t, r, b, mw, mh) {
    var nw = img.naturalWidth, nh = img.naturalHeight, fx = nw / P.dw, fy = nh / P.dh;
    var sx = Math.max(0, (l - P.x) * fx), sy = Math.max(0, (t - P.y) * fy);
    var sw = Math.min(nw, (r - P.x) * fx) - sx, sh = Math.min(nh, (b - P.y) * fy) - sy;
    if (sw < 1 || sh < 1) return null;
    if (!sharedSampleCanvas) {
      sharedSampleCanvas = document.createElement("canvas"); sharedSampleCanvas.width = 64; sharedSampleCanvas.height = 32;
      sharedSampleCtx = sharedSampleCanvas.getContext("2d", { willReadFrequently: true });
    }
    var ctx = sharedSampleCtx;
    if (!ctx) return null;
    var s2 = Math.min(mw / sw, mh / sh, 1), w = Math.max(1, Math.round(sw * s2)), h = Math.max(1, Math.round(sh * s2));
    try {
      ctx.clearRect(0, 0, 64, 32);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
      return ctx.getImageData(0, 0, w, h);
    } catch (_) {
      // A cross-origin draw taints the canvas for good: drop it (the next read gets a clean one), remember the origin.
      try { var o = new URL(img.currentSrc || img.src, document.baseURI).origin; if (o && o !== "null") taintedOrigins.add(o); } catch (_) {}
      sharedSampleCanvas.width = 0; sharedSampleCanvas = null; sharedSampleCtx = null;
      return { tainted: true };
    }
  }
  function urlTainted(url) {
    if (/^data:/i.test(url)) return false;
    try { return taintedOrigins.has(new URL(url, document.baseURI).origin); } catch (_) { return false; }
  }
  // Glyph pixels visible in a bw x bh box, classified against (cur, auth). null = no evidence, "defer" = loading,
  // { tainted: true } = pixels unreadable in this world.
  function glyphStats(url, cs, bw, bh, cur, auth, waiter, box) {
    // r56: the box's own screen pixels (Etsy's App Store and Google Play badges are CSS pictures from its CDN: no rule could
    // read them, so they stayed white boxes on the dark footer, r55 run). r58: whichever way the file was found closed
    // (by its address, or only when sampled), a screen read of it decides.
    var sp = box ? screenPix.get(box) : null;
    if (sp && sp.glyph && sp.src === url) { var sst = classifyImagePixels(sp.data, sp.w, sp.h, cur, auth); sst.screen = true; return sst; }
    if (urlTainted(url)) {
      // r57: the file has to have arrived before the screen can show it (a read of a picture still loading saw nothing
      // and kept that verdict). Loading a cross-origin file into an Image needs no CORS: only its pixels are closed.
      if (bgImage(url, waiter, function (w) { imageJobs.push({ el: w, glyph: true }); }) === "defer") return "defer";
      var queued = !!box && screenQueuePic(box, url, false, true);
      return { tainted: true, wait: queued && screenVisibleNow(box) };
    }
    var img = bgImage(url, waiter, function (w) { imageJobs.push({ el: w, glyph: true }); });
    if (!img || img === "defer") return img;
    var P = bgPlace(cs, img.naturalWidth, img.naturalHeight, bw, bh);
    if (!P) return null;
    var d = samplePlaced(img, P, 0, 0, bw, bh, 64, 32);
    // r58: a file found closed only when sampled (urlTainted had not learned its origin yet) is read from the screen
    // like any closed file: r57 guessed it and never read it (a dark footer logo, r52's gate, kept its guess for good).
    if (d && d.tainted) { var q2 = !!box && screenQueuePic(box, url, false, true); return { tainted: true, wait: q2 && screenVisibleNow(box) }; }
    if (!d) return d;
    return classifyImagePixels(d.data, d.width, d.height, cur, auth);
  }
  // Pure verdict: the glyph's ink was drawn for (auth) and now sits on (cur).
  function glyphInverts(url, cs, bw, bh, cur, auth, waiter, box) {
    if (themeVars.isLightTheme || getActiveTransparentMode() === "original") return false;
    if (relativeLuminance(cur) >= 0.2) return false;
    var st = glyphStats(url, cs, bw, bh, cur, auth, waiter, box);
    if (st === "defer") return null;
    if (st && st.screen) {
      // r56: what the screen shows decides, whatever the record says the author ground was. Transparent art whose ink is
      // lost on the shown ground is inverted; self-backed art is inverted only when it is a light box with dark ink (a white
      // badge glaring on the dark page): a dark box with light content reads as drawn.
      if (st.opaqueShare < 0.02) return false;
      if (st.opaqueShare >= 0.85) return lightBoxPixels(box ? screenPix.get(box) : null) || lightBoxArt(st);
      return st.vanish >= 0.08;
    }
    if (st && st.tainted && st.wait) return null;               // on screen: its read comes first (no guess shown, then changed)
    if (relativeLuminance(auth) <= 0.5) return false;
    // Unreadable (no read yet): an icon-sized picture is guessed to be dark ink drawn for the light backdrop it lost; a
    // larger one (a store badge, a logo plate) is left as drawn until its read: guessed inverted, Etsy's black App Store
    // badges were turned into white boxes (r57 run), and a box passed over off screen keeps its guess until read.
    if (st && st.tainted) return Math.max(bw, bh) <= 48;
    if (!st || st.opaqueShare < 0.02) return false;
    // r52: art that carries its own opaque ground with content that reads on the dark page (a black store badge with white
    // lettering) is self-contained: inverted it became a white box on the dark footer (Etsy, r50 and r51 Safari runs).
    if (st.opaqueShare >= 0.85 && st.visible >= 0.03) return false;
    return st.vanish >= 0.08;
  }
  function pseudoGlyphInverts(el, L, ps, prev) {
    if (!ps || ps.display === "none" || ps.content === "none" || ps.content === "normal") return false;
    if (ps.content !== '""' && ps.content !== "''") return false;
    var url = glyphUrl(ps.backgroundImage);
    if (!url) return false;
    var bg = parseColor(ps.backgroundColor);
    if (bg && bg.a >= 0.08) return false;
    var w = parseFloat(ps.width), h = parseFloat(ps.height);
    if (!(w >= 4 && h >= 4) || Math.max(w, h) > 64) return false;
    var v = glyphInverts(url, ps, w, h, L.cur, L.auth, el);
    return v === null ? prev : v;                               // pixels loading: keep what is applied
  }
  function planGlyph(el, L) {
    if (L.curOwn.a >= 0.05 || L.authOwn.a >= 0.05) return;
    var cs = L.cs, url = glyphUrl(cs.backgroundImage);
    // Core may already show its own negative of an inline background: judge the author's original.
    if (el.hasAttribute("data-noir-inline-background-image") && el.style && el.style.backgroundImage) url = glyphUrl(el.style.backgroundImage) || url;
    var want = null;
    if (url) {
      var r = el.getBoundingClientRect();
      if (r.width >= 8 && r.height >= 8 && r.width <= 600 && r.height <= 180 && textHidden(el, cs) && !el.querySelector("img, svg, video, canvas, picture")) {
        if (!themeVars.isLightTheme && getActiveTransparentMode() === "original" && relativeLuminance(L.cur) < 0.2 && relativeLuminance(L.auth) > 0.5) {
          want = "keep";                                        // as drawn: an inert tag that also opts out of Core's negative
        } else {
          var v = glyphInverts(url, cs, r.width, r.height, L.cur, L.auth, el, el);
          if (v === null) return;                               // pixels loading (or its screen read queued): re-planned then
          if (v) want = "invert";
        }
      }
    }
    var rec = record.get(el) || {};
    if ((rec.glyphInv || null) === want) return;
    rec.glyphInv = want; record.set(el, rec);
    // Core's inline-image manager may already show its negative (an !important managed rule): a judged glyph shows the
    // author's own inline image again (Core's ignore list skips [data-noir-timg] from here on).
    var own = want && el.hasAttribute("data-noir-inline-background-image") && el.style ? el.style.backgroundImage || null : null;
    writes.push({ el: el, attr: "data-noir-timg", val: want, prop: "--noir-enh-bi", pval: own });
  }
  // Translucent fills are separated only on controls and small marks; a large translucent layer is a scrim over
  // whatever lies under it, and an opaque lift would turn it into a slab.
  // r50: a tinted control (a translucent fill on a button-sized box): a visible light-page shape that alpha alone keeps.
  function tintControl(el, L) {
    if (L.authOwn.a < 0.03 || L.authOwn.a > 0.5 || L.motion) return false;
    try { if (!el.matches(INTERACTIVE_FILL_SELECTOR)) return false; } catch (_) { return false; }
    var r = el.getBoundingClientRect();
    return r.height >= 16 && r.height <= 72 && r.width >= 16 && r.width <= 640;
  }
  function smallBox(el) { var r = el.getBoundingClientRect(); return Math.max(r.width, r.height) <= 48 && r.width * r.height <= 2400; }
  var INTERACTIVE_FILL_SELECTOR = 'button, [role="button"], [role="switch"], [role="tab"], [role="combobox"], [role="listbox"], [role="option"], [role="searchbox"], [role="checkbox"], [role="radio"], a[href], summary, select, input[type="button"], input[type="submit"], input[type="reset"]';
  // r35: the edge is drawn as an inset box-shadow that REPLACES the author's shadow, so read back on the next pass the
  // card had no elevation any more, lost its edge, got the author's shadow back, and gained the edge again: an edge /
  // clear loop on every pass (studentaid.gov cards and chat container in the Dec 25 export: edge, clear 27 ms later,
  // again 0.5-1 s later; the r32 export's modal wrapper toggled the same way). While our edge is applied, the answer
  // read before it was applied stands.
  function authorElevated(el, L, rec) {
    if (rec && rec.bg === "edge" && el.getAttribute && el.getAttribute("data-noir-surface") === "edge" && rec.elevAuth != null) return rec.elevAuth;
    var e = hasElevation(L.cs);
    var r = rec || record.get(el) || {};
    r.elevAuth = e; record.set(el, r);
    return e;
  }
  function hasElevation(cs) {
    var bs = cs.boxShadow;
    if (!bs || bs === "none") return false;
    var parts = bs.split(/,(?![^(]*\))/);
    for (var i = 0; i < parts.length; i++) {
      var sh = parts[i];
      if (/\binset\b/.test(sh)) continue;
      // r15: Core writes shadow colours back as oklch(0 0 0 / a); r10 matched rgb()/hex only, so no shadow-elevated
      // surface was ever seen once Core had run (OLED benchmark #9 / #11).
      var c = parseColor((sh.match(/(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\([^)]*\)|#[0-9a-f]{3,8}/i) || [""])[0]);
      var nums = (sh.replace(/(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\([^)]*\)/g, "").match(/-?[\d.]+px/g) || []).map(parseFloat);
      if (c && c.a > 0.03 && nums.length >= 2 && (Math.abs(nums[0]) + Math.abs(nums[1]) + (nums[2] || 0)) > 0) return true;
    }
    return false;
  }
  function floatingPillCtx(el, L) {
    if (!el || !L || !L.cs) return false;
    var pos = L.cs.position;
    if (pos === "fixed" || pos === "sticky") return true;
    var bf = L.cs.backdropFilter || L.cs.webkitBackdropFilter;
    if (bf && bf !== "none") return true;
    var a = parentOf(el);
    for (var d = 0; a && d < 3 && a.tagName !== "BODY" && a.tagName !== "HTML"; d++, a = parentOf(a)) {
      var aL = layerOf(a), acs = aL && aL.cs;
      if (!acs) break;
      if (aL.curOwn && aL.curOwn.a >= 0.72) break;
      var apos = acs.position;
      if (apos === "fixed" || apos === "sticky") return true;
    }
    return false;
  }
  function floatingPillGround(el, L) {
    if (!themeVars || themeVars.isLightTheme || L.media || L.curOwn.a >= 0.78) return null;
    if (!floatingPillCtx(el, L)) return null;
    try {
      if (!(el.matches(INTERACTIVE_FILL_SELECTOR) || el.getAttribute("role") === "button" || el.querySelector && el.querySelector("button, a, [role=button]"))) return null;
      var bw = parseFloat(L.cs.borderTopWidth) || 0, bc = parseColor(L.cs.borderTopColor);
      var rad = parseFloat(L.cs.borderTopLeftRadius) || 0;
      var bf = L.cs.backdropFilter || L.cs.webkitBackdropFilter;
      if (!(rad >= 8 || (bw >= 0.75 && bc && bc.a > 0.2) || (bf && bf !== "none"))) return null;
      var r = el.getBoundingClientRect();
      if (r.width < 48 || r.height < 24 || r.height > 72 || r.width > (window.innerWidth || 999) * 0.92) return null;
      var bg0 = parseColor(themeVars.bg) || BLACK;
      return rgbStr({ r: bg0.r, g: bg0.g, b: bg0.b, a: 0.96 });
    } catch (_) { return null; }
  }
  // r36: a loading placeholder (skeleton tile) pulses its light grey through @keyframes background-color, which Core
  // does not rewrite: on walmart.com every product tile flashed as a light-grey block on the black page until its
  // content arrived (the "loads light, then turns dark" the user reported). A text-free, media-free box whose own
  // infinite animation is not a rotation is a placeholder, not a spinner: it gets the dark surface; the !important
  // colour holds it still (an important declaration outranks the animation).
  function placeholderPulse(el, L) {
    var cs = L.cs;
    if (!cs || !cs.animationName || cs.animationName === "none" || !/infinite/.test(cs.animationIterationCount || "")) return false;
    if (isRotated(cs.transform) || (cs.rotate && cs.rotate !== "none" && cs.rotate !== "0deg")) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 24) return false;
    try { if ((el.textContent || "").trim().length || el.querySelector("img, svg, video, canvas, picture, iframe")) return false; } catch (_) { return false; }
    var role = el.getAttribute && el.getAttribute("role");
    return role !== "progressbar";
  }
  function elevated(cs) {
    if (!cs) return false;
    if (cs.position === "fixed" || cs.position === "sticky") return true;
    var sh = cs.boxShadow || "";
    if (!sh || sh === "none" || /inset/.test(sh)) return false;
    // a drop shadow with real blur: "rgba(0, 0, 0, .25) 0px 2px 10px 0px"
    var m = sh.replace(/\([^)]*\)/g, "").match(/-?[\d.]+px/g);
    return !!(m && m.length >= 3 && Math.abs(parseFloat(m[2])) >= 4);
  }
  // r47: a field or pill the author set apart from its bar by fill alone (Reddit's search pill, #eaedef on its white
  // header, r46 Safari run): control-sized and rounded, or holding a text field. Like an interactive fill it keeps the
  // 1.2:1 surface tier; Core's near-black twins of both colours left it invisible on the black header.
  function fieldShape(el) {
    try {
      var r = el.getBoundingClientRect();
      if (r.height < 24 || r.height > 72 || r.width < 48 || r.width > (window.innerWidth || 1280) * 0.9) return false;
      var cs = layerOf(el).cs, rad = cs ? parseFloat(cs.borderTopLeftRadius) || 0 : 0;
      if (rad >= Math.min(8, r.height / 2 - 1)) return true;
      return !!el.querySelector("input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, [contenteditable=true], [role=searchbox], [role=textbox], [role=combobox]");
    } catch (_) { return false; }
  }
  // r47: a background picture repeated as a tile is decoration, never content. On a dark page a light tile glares as a
  // band; it is multiplied into a dark surface colour (Core's own when Core darkened the box, else the colour a missed
  // surface takes), so light pixels become that colour and darker ones darker still. Pixels need not be readable.
  // r48: a single background picture that fills its box (background-size: cover / 100%) is the box's surface as much as
  // a tiled texture is, when it is light: Student Aid's band under its hero (a light grey picture with white chevrons,
  // r47 Safari run) was not tiled, so r47's texture rule passed it by. Light is the pixels where they can be read, and
  // otherwise the author's pairing: dark copy inside it (drawn for light art); light copy inside it rules it out.
  function lightFillPicture(el, L, r) {
    var url = glyphUrl(L.cs.backgroundImage || "");
    if (!url) return false;
    var sz = String(L.cs.backgroundSize || "");
    var st = glyphStats(url, L.cs, r.width, r.height, L.cur, L.auth, null);
    if (st === "defer") { bgImage(url, el, function (w) { imageJobs.push({ el: w, surface: true }); }); return false; }
    if (st && !st.tainted) {
      if (!/cover|100%/.test(sz)) {
        var im = bgImage(url, null, null), P2 = im && im !== "defer" ? bgPlace(L.cs, im.naturalWidth, im.naturalHeight, r.width, r.height) : null;
        if (!P2 || P2.dw * P2.dh < 0.8 * r.width * r.height) return false;   // a picture placed in a corner is not the surface
      }
      return st.opaqueShare >= 0.5 && st.lumMean >= 0.4;
    }
    if (!/cover|100%/.test(sz)) return false;
    var dark = 0, light = 0, all = el.querySelectorAll("*");
    for (var i = 0; i < all.length && i < 60 && dark + light < 6; i++) {
      var T = all[i];
      if (!hasDirectText(T) || !hasCopyText(T)) continue;
      var cs = layerOf(T).cs, a = cs ? authorFg(T, cs) : null;
      if (!a || a.a <= 0.3) continue;
      var l = relativeLuminance(a);
      if (l < 0.18) dark++; else if (l > 0.5) light++;
    }
    return dark > light;
  }
  function textureGround(el, L, p, missed) {
    if (!themeVars || themeVars.isLightTheme || L.media !== el || !L.cs) return null;
    var bi = L.cs.backgroundImage || "", rp = L.cs.backgroundRepeat || "";
    if (bi.indexOf("url(") === -1) return null;
    var tiled = /repeat|round|space/.test(rp.replace(/no-repeat/g, ""));
    var r = el.getBoundingClientRect();
    if (r.width < 200 || r.height < 24) return null;
    // r52: a box whose picture IS its content (a logo link with its words hidden: USPS's footer logo) is a glyph, judged
    // as ink by planGlyph. As a texture its dark ink was laid on black (invisible in the r51 Safari run).
    if (r.width <= 600 && r.height <= 180 && textHidden(el, L.cs) && !el.querySelector("img, svg, video, canvas, picture")) return null;
    var P = layerOf(p);
    if (!P || relativeLuminance(P.cur) >= 0.2) return null;
    if (relativeLuminance(blend(L.authOwn, P.auth)) < 0.5 && L.authOwn.a > 0.05) return null;   // drawn for a dark box
    if (!tiled && !lightFillPicture(el, L, r)) return null;
    var own = blend(L.curOwn, P.cur);
    var c = missed ? parseColor(missed) : (relativeLuminance(own) < 0.2 ? own : P.cur);
    return c ? rgbStr({ r: c.r, g: c.g, b: c.b, a: 1 }) : null;
  }
  function mediaCovers(el) {
    var ms = el.querySelectorAll("video, canvas, iframe, object, embed");
    if (!ms.length) return false;
    var r = el.getBoundingClientRect(), a = Math.max(1, r.width * r.height);
    for (var i = 0; i < ms.length && i < 8; i++) {
      var q = ms[i].getBoundingClientRect();
      var w = Math.max(0, Math.min(q.right, r.right) - Math.max(q.left, r.left)), h = Math.max(0, Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top));
      if (w * h >= 0.85 * a) return true;
    }
    return false;
  }
  function coreMissedSurface(el, L, p, isBody) {
    // r47: the box's own background picture does not stop it: the colour shows only where the picture is see-through,
    // and there it glared (stripe.com's "Embed payments" card, white under a line pattern, r46 Safari run).
    if (!themeVars || themeVars.isLightTheme || (L.media && L.media !== el) || (L.motion && !placeholderPulse(el, L)) || L.curOwn.a < 0.5) return null;
    if (relativeLuminance(L.curBase) <= 0.35) return null;
    // Core's deliberate light paints are author-DARK fills (mask/glyph polarity); a miss is light in both. r47: unless the
    // light colour is the author's own inline !important one, which Core never painted (USPS: Core's record holds the
    // framework's blue while the style attribute paints the button white).
    if (relativeLuminance(blend(L.authOwn, WHITE)) <= 0.35 && !authorInlineImportant(el, "background-color")) return null;
    var mk = L.cs.webkitMaskImage || L.cs.maskImage;
    if (mk && mk !== "none") return null;
    var P = layerOf(p);
    if (relativeLuminance(P.cur) >= 0.2 || P.media) return null;
    var po = P.opaqueEl, prc = po ? record.get(po) : null;
    // r46: a light box inside a surface we lifted, drawn in the same author colour (the outlined "Create New Account"
    // button on USPS's white sign-in card, both from a stylesheet Core could not read): r31 skipped it, so it stayed a
    // white slab inside the dark card. It is still light and paints its own box: it takes the lifted parent's colour.
    if (prc && (prc.bg === "lift" || prc.bg === "mark") && contrastRatio(L.auth, P.auth) < 1.06) return rgbStr(P.cur);
    if (isSwatchLike(el)) return null;
    if (!isBody) {
      try {
        if (el.getAttribute && el.getAttribute("data-noir-qr") === "1") return null;
        if (el.querySelector("[data-noir-qr='1']")) return null;
        // r47: media inside only stops the lift when it covers the box (then the colour never shows); around a smaller
        // video or canvas the surface glared (stripe.com's "issuing program" card, r46 Safari run).
        if (mediaCovers(el)) return null;
      } catch (_) { return null; }
    }
    var r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) return null;
    var tgt = Math.max(1, Math.min(contrastRatio(L.auth, P.auth), 1.35)), pl = relativeLuminance(P.cur);
    // r46: a surface the author lifted off the page by its shadow alone (a fixed chat pill, a popover, a raised card:
    // white on white with a soft shadow) would melt into the black page, its shadow invisible there: it takes the
    // smallest visible step of lightness instead (dark-theme elevation). Studentaid.gov's "chat" pill, r44 Safari run.
    // Near-black pages only: on a grey theme a shadow still shows, and a lighter fill would cost the muted copy (r15).
    if (tgt < 1.3 && pl < 0.03 && elevated(L.cs)) tgt = 1.3;
    var v = Math.round(255 * linearToSrgb(clamp01(tgt * (pl + 0.05) - 0.05)));
    return rgbStr({ r: v, g: v, b: v, a: 1 });
  }
  // A solid gradient layer (every stop one colour) is a surface fill: the gradient-border pattern
  // `linear-gradient(C, C) padding-box, <ring> border-box`. Core translates the gradient stops it can read, but a var()
  // shorthand split by a later background-* longhand reaches the CSSOM as EMPTY pending-substitution longhands (WebKit
  // keeps no text for them), so the fill stays light over a backdrop Core darkened while the copy on it is lightened.
  // Only the solid light layers are replaced (by the surface colour coreMissedSurface would give); rings, sheens and
  // other layers stay the author's. Judged on the author's composite (baseBi) while our own fill is showing.
  function bgLayers(bi) {
    var out = [], depth = 0, st = 0;
    for (var i = 0; i < bi.length; i++) {
      var ch = bi.charCodeAt(i);
      if (ch === 40) depth++; else if (ch === 41) depth--;
      else if (ch === 44 && depth === 0) { out.push(bi.slice(st, i).trim()); st = i + 1; }
    }
    out.push(bi.slice(st).trim());
    return out;
  }
  function solidLayerColor(layer) {
    if (!/^(?:repeating-)?(?:linear|radial|conic)-gradient\(/.test(layer)) return null;
    var st = gradientStops(layer);
    if (!st || st.length < 2) return null;
    for (var i = 1; i < st.length; i++) {
      if (Math.abs(st[i].r - st[0].r) > 2 || Math.abs(st[i].g - st[0].g) > 2 || Math.abs(st[i].b - st[0].b) > 2 || Math.abs(st[i].a - st[0].a) > 0.02) return null;
    }
    return st[0];
  }
  // r46: a box painted light by BOTH its colour and solid gradient layers (linear-gradient(#fff, #fff), a common way to
  // keep a button white under a framework's colour): lifting the colour alone left the white layer showing over it.
  function lightSolidLayers(bi) {
    if (!bi || bi === "none" || bi.indexOf("gradient(") === -1 || bi.indexOf("url(") !== -1) return false;
    var ls = bgLayers(bi);
    for (var i = 0; i < ls.length; i++) { var c = solidLayerColor(ls[i]); if (!c || c.a < 0.5 || relativeLuminance(c) < 0.5) return false; }
    return true;
  }
  function finiteAnimRunning(el) {
    try {
      var an = el.getAnimations ? el.getAnimations() : [];
      for (var i = 0; i < an.length; i++) if (an[i].playState === "running" && an[i].effect && an[i].effect.getComputedTiming().iterations !== Infinity) return true;
    } catch (_) {}
    return false;
  }
  function coreMissedFill(el, L, p, rec) {
    if (!themeVars || themeVars.isLightTheme || L.media) return null;
    var bi = L.cs.backgroundImage;
    if (rec && rec.bg === "fill" && rec.baseBi) {
      // Our !important fill is what shows now: judge the author's composite. A fill first taken during a finite intro
      // animation (a spinning ring) is re-taken once, after it ends, so the ring rests where the author leaves it.
      if (rec.fillAnim && !finiteAnimRunning(el)) {
        rec.fillAnim = false;
        try { el.removeAttribute("data-noir-surface"); rec.baseBi = getComputedStyle(el).backgroundImage; } finally { el.setAttribute("data-noir-surface", "fill"); }
      }
      bi = rec.baseBi;
    }
    if (!bi || bi.indexOf("gradient(") < 0 || hasUrlImage(bi)) return null;
    var layers = bgLayers(bi), solid = null, i;
    for (i = 0; i < layers.length && !solid; i++) {
      var c = solidLayerColor(layers[i]);
      if (c && c.a >= 0.9 && relativeLuminance(c) > 0.35) solid = c;
    }
    if (!solid) return lightWashFill(el, L, p, layers, bi);
    var P = layerOf(p);
    if (relativeLuminance(P.cur) >= 0.2 || P.media || isSwatchLike(el)) return null;
    var r = el.getBoundingClientRect();
    if (r.width < 6 || r.height < 6) return null;
    var tgt = Math.max(1, Math.min(contrastRatio(blend(solid, P.auth), P.auth), 1.35)), pl = relativeLuminance(P.cur);
    var v = Math.round(255 * linearToSrgb(clamp01(tgt * (pl + 0.05) - 0.05))), d = { r: v, g: v, b: v, a: 1 }, ds = rgbStr(d);
    for (i = 0; i < layers.length; i++) {
      var sc = solidLayerColor(layers[i]);
      if (sc && sc.a >= 0.9 && relativeLuminance(sc) > 0.35) layers[i] = "linear-gradient(" + ds + ", " + ds + ")";
    }
    return { bi: layers.join(", "), base: bi, c: d };
  }
  // r36: a large pastel wash Core's gradient parser left light (cvs.com's promo band is a conic-gradient of peach, pink
  // and mint behind its whole hero, 1280x1530 px of light on the black page). Every stop light and opaque: the wash keeps
  // its hues at the dark surface tone (each stop darkened to the lift a surface on this page gets). A gradient with any
  // dark or see-through stop is a designed contrast (a scrim, a sheen) and stays.
  var GRAD_COLOR_RE = /(?:rgba?|hsla?|oklch|oklab|lab|lch|color)\([^()]*\)|#[0-9a-fA-F]{3,8}\b/g;
  function lightWashFill(el, L, p, layers, bi) {
    var P = layerOf(p);
    if (relativeLuminance(P.cur) >= 0.2 || P.media || isSwatchLike(el)) return null;
    var r = el.getBoundingClientRect(), vw = window.innerWidth || 1280;
    if (r.width < Math.min(320, vw * 0.3) || r.height < 40) return null;
    var tgt = 1.35, pl = relativeLuminance(P.cur), lum = clamp01(tgt * (pl + 0.05) - 0.05);
    var out = [], any = false, rep = null, white = true;
    for (var i = 0; i < layers.length; i++) {
      var ly = layers[i];
      if (!/^(?:repeating-)?(?:linear|radial|conic)-gradient\(/.test(ly)) { out.push(ly); continue; }
      var st = gradientStops(ly);
      if (!st || st.length < 2) return null;
      for (var k = 0; k < st.length; k++) {
        if (st[k].a < 0.9 || relativeLuminance(st[k]) <= 0.35) return null;
        if (relativeLuminance(st[k]) < 0.8 || Math.max(st[k].r, st[k].g, st[k].b) - Math.min(st[k].r, st[k].g, st[k].b) > 12) white = false;
      }
      any = true;
      // r42: every colour form a computed gradient can hold. Safari keeps a stop in the space it was written in
      // (color(srgb ...) from color-mix(), lab(), oklch(), ...); r36 rewrote rgb() stops only, so airbnb.com's header
      // fade (white to a color-mix() grey) came out dark at the top and light at the bottom (the r39 Safari run).
      out.push(ly.replace(GRAD_COLOR_RE, function (m) { var c = parseColor(m); if (!c) return m; var d = darkenToward(c, lum); if (!rep) rep = d; return rgbStr({ r: d.r, g: d.g, b: d.b, a: c.a }); }));
    }
    // r42: a short band (40-119 px) only when it is a white or near-white fade (a sticky header, a search bar's ground);
    // a coloured short gradient is a button or a badge, left as the author drew it.
    if (r.height < 120 && !white) return null;
    if (!any || !rep) return null;
    return { bi: out.join(", "), base: bi, c: rep, wash: true };
  }
  // r36: copy inside a wash that just went dark was judged against the light wash (cvs.com: the author's black copy
  // was kept on it). After our write lands, the subtree is planned again on the new ground.
  function rejudgeSubtree(el) {
    setTimeout(function () {
      if (!active || !el.isConnected) return;
      var d = el.querySelectorAll("*");
      layerCache.delete(el); mediaScanned.delete(el);
      for (var i = 0; i < d.length && i < 3000; i++) {
        layerCache.delete(d[i]);
        var rr = record.get(d[i]);
        if (rr && rr.over) { rr.over = false; rr.overM = null; overMedia.delete(d[i]); }
      }
      patchNode(el);
      schedule();
    }, 0);
  }
  // A colour swatch is a small, (nearly) text-free chip; a text box whose class merely says "swatch" is a surface.
  function isSwatchLike(el) {
    try {
      var sr = el.getBoundingClientRect();
      if (sr.width > 96 || sr.height > 96 || Math.min(sr.width, sr.height) > 64) return false;
      for (var c = el.firstChild, i = 0; c && i < 30; c = c.nextSibling, i++) {
        if (c.nodeType === 3 && c.nodeValue.trim().length > 3) return false;
      }
      // A chip that holds media (a colour-variant THUMBNAIL: product photo in a swatch button) is defined by its image,
      // not by its own background: restoring that background was a white plate behind every variant on OLED (r10).
      if (el.matches(SWATCH_SELECTOR)) return !el.querySelector("img, picture, video, canvas, svg image");
      if (!el.matches('[aria-label*="color" i], [aria-label*="colour" i]')) return false;
      var lbl = (el.getAttribute("aria-label") || "").trim();
      return lbl.length <= 32 && lbl.split(/\s+/).length <= 4 && !el.querySelector("svg, img, picture, video, canvas");
    } catch (_) { return false; }
  }

  // ---------------------------------------------------------------------------------------------------
  // Models 2+3 — transparent images: treat an image only when its backdrop flipped light -> dark; pixels decide
  // invert (achromatic ink) vs. the author's plate (colourful ink); unreadable pixels -> plate; one monotonic
  // verdict per visual group; nothing boxed behind anything that moves.
  // ---------------------------------------------------------------------------------------------------
  function flippedBackdrop(L) {
    if (!themeVars || themeVars.isLightTheme || L.media) return false;
    return relativeLuminance(L.auth) > 0.4 && relativeLuminance(L.curBase) < 0.2;
  }
  function qrLike(el) {
    var s = (el.getAttribute("alt") || "") + " " + (el.getAttribute("aria-label") || "") + " " + (el.getAttribute("title") || "") + " " +
      (typeof el.className === "string" ? el.className : "") + " " + (el.id || "") + " " + (el.tagName === "IMG" ? (el.getAttribute("src") || "").slice(0, 300) : "");
    return QR_PATTERN.test(s);
  }
  // ---------------------------------------------------------------------------------------------------
  // r41: author dark artwork. Sites ship the art they drew for a dark page as <picture><source media="(prefers-color-
  // scheme: dark)">, or keep that query in data-media until their own script decides (espn.com's quick-link icons and team
  // logos: a dark glyph on a white JPEG for light pages, a white glyph on transparency for dark ones). That query follows
  // the system appearance, not the page Noir darkened, so with macOS in light mode the light art stayed: white-boxed icons,
  // black-on-black logos (the r39 Safari run). While Noir keeps the page dark, those sources apply and the light-only ones
  // do not; the art is then shown as drawn. Media attributes are restored when Noir stands down or the theme turns light.
  // ---------------------------------------------------------------------------------------------------
  var DARK_MQ = /\(\s*prefers-color-scheme\s*:\s*dark\s*\)/i, LIGHT_MQ = /\(\s*prefers-color-scheme\s*:\s*light\s*\)/i;
  var darkSrcs = new Map();   // <source> -> its own media attribute (null when it had none)
  function mqMatches(q) { try { return !q || window.matchMedia(q).matches; } catch (_) { return false; } }
  function darkSourceMedia(s) {
    var m = s.getAttribute("media") || "", dm = s.getAttribute("data-media") || "";
    if (DARK_MQ.test(m) && !LIGHT_MQ.test(m)) return mqMatches(m) ? null : m.replace(DARK_MQ, "(min-width: 0px)");
    if (DARK_MQ.test(dm) && !LIGHT_MQ.test(dm) && (!m || m.trim().toLowerCase() === "not all" || !mqMatches(m))) return dm.replace(DARK_MQ, "(min-width: 0px)");
    if (LIGHT_MQ.test(m) && !DARK_MQ.test(m) && mqMatches(m)) return "not all";
    return null;
  }
  function syncDarkSources(root) {
    if (!active || !themeVars || themeVars.isLightTheme || !root || !root.querySelectorAll) return;
    var ss;
    try { ss = root.tagName === "PICTURE" ? root.querySelectorAll("source") : root.querySelectorAll("picture > source"); } catch (_) { return; }
    for (var i = 0; i < ss.length; i++) {
      var s = ss[i];
      if (darkSrcs.has(s)) continue;
      var want = darkSourceMedia(s);
      if (want === null) continue;
      darkSrcs.set(s, s.hasAttribute("media") ? s.getAttribute("media") : null);
      try { s.setAttribute("media", want); } catch (_) {}
      var im = s.parentNode && s.parentNode.querySelector ? s.parentNode.querySelector("img") : null;
      if (im) { layerCache.delete(im); imageJobs.push({ el: im }); }
    }
  }
  function restoreDarkSources() {
    darkSrcs.forEach(function (orig, s) { try { if (orig === null) s.removeAttribute("media"); else s.setAttribute("media", orig); } catch (_) {} });
    darkSrcs.clear();
  }
  // The picture's chosen source is art drawn for a dark page (ours, or the system's own dark query matching).
  function darkArt(img) {
    var p = img.parentNode;
    if (!p || p.tagName !== "PICTURE") return false;
    var ss = p.querySelectorAll("source");
    for (var i = 0; i < ss.length; i++) {
      var s = ss[i], m = s.getAttribute("media") || "";
      if (s.getAttribute("type") && !/image\/(png|jpe?g|gif|webp|avif|svg)/i.test(s.getAttribute("type"))) continue;
      if (!mqMatches(m)) continue;
      return darkSrcs.has(s) ? !LIGHT_MQ.test(darkSrcs.get(s) || "") : DARK_MQ.test(m);
    }
    // No source applies: the <img> is the fallback, the art for everything but the light-only sources we turned off.
    for (var j = 0; j < ss.length; j++) if (darkSrcs.has(ss[j]) && LIGHT_MQ.test(darkSrcs.get(ss[j]) || "")) return true;
    return false;
  }
  // r48: <input type="image"> is a picture too: a button drawn as an image file (Student Aid's "Hi! Need help?" pill, a white
  // pill with a black outline and lettering, r47 Safari run). r10-r47 planned only <img>, so it never had a verdict and
  // stayed a white slab on the black page. Its pixels are read from the same file through the page's cache, exactly as
  // CSS background pictures are (bgImage): px below is the raster that is sampled, img the element that takes the verdict.
  function isImageInput(el) { return !!el && el.tagName === "INPUT" && String(el.type || "").toLowerCase() === "image"; }
  // r54: why a picture got its verdict (diagnostics only): the path through planImage / treatPicture and whether its
  // pixels could be read. Safari's macOS App Extension cannot read most CDN pictures, so the live log needs to say which
  // path decided each one.
  function whyPic(el, s) { var r = record.get(el) || {}; r.why = s; record.set(el, r); }
  // r54: an app store badge (App Store, Google Play and the like) is self-backed artwork by its owner's rules (black or
  // white box, lettering inside): shown as drawn, never inverted, outlined or given its row's verdict.
  var STORE_BADGE = /(app\s*store|google\s*play|play\s*store|get\s*it\s*on|download\s*on\s*the|microsoft\s*store|amazon\s*appstore|galaxy\s*store|app\s*gallery)/i;
  function storeBadge(img) {
    var t = "";
    try { t = (img.getAttribute("alt") || "") + " " + (img.getAttribute("title") || "") + " " + (img.getAttribute("aria-label") || "") + " " + String(img.getAttribute("src") || "").split(/[?#]/)[0].split("/").pop().replace(/[-_.]+/g, " "); } catch (_) {}
    return STORE_BADGE.test(t);
  }
  var LOGO_WORDS = /(^|[^a-z])(logo|logotype|wordmark|brand\s*mark)([^a-z]|$)/i;
  function logoNamed(img, src) {
    var t = "";
    try { t = (img.getAttribute("alt") || "") + " " + (img.getAttribute("title") || "") + " " + (img.getAttribute("aria-label") || ""); } catch (_) {}
    var file = String(src || "").split(/[?#]/)[0].split("/").pop().replace(/[-_.]+/g, " ");
    return LOGO_WORDS.test(t) || LOGO_WORDS.test(file);
  }
  function planImage(img, L) {
    var rect = img.getBoundingClientRect();
    var isInput = isImageInput(img), px = img;
    if (rect.width >= 160 && rect.height >= 90 && !isInput) registerMedia(img);
    if (rect.width < 8 || rect.height < 8) return;
    if (isInput) {
      var iu = img.src || "";
      if (!iu) return;
      var pimg = bgImage(iu, img, function (w) { imageJobs.push({ el: w }); if (active) schedule(); });
      if (pimg === "defer") return;          // the file arrives: the waiter re-plans it
      if (!pimg) { setTimg(img, null, null); return; }
      px = pimg;
    }
    if (!themeVars.isLightTheme && qrLike(img)) { setTimg(img, null, null); if (img.getAttribute("data-noir-qr") !== "1") writes.push({ el: img, attr: "data-noir-qr", val: "1" }); return; }
    // r15 (#24): the author made a mark black with filter: brightness(0) (a white icon or logo turned into a black
    // silhouette for a light page). On a dark page that silhouette is black on black: it is drawn as light ink.
    // Once drawn as ink the computed filter is ours (brightness(0) invert(.85)): the verdict holds (no ping-pong).
    if (!themeVars.isLightTheme && Math.max(rect.width, rect.height) <= 160 && (img.getAttribute("data-noir-timg") === "ink" && (record.get(img) || {}).kind === "ink" ||
        /brightness\(\s*0*(\.0*)?%?\s*\)/.test(L.cs.filter || "") && !INVERT_RE.test(L.cs.filter || ""))) {
      whyPic(img, "ink"); decide(img, "ink", L, rect); return;
    }
    var V = paintedBackdrop(img, L, rect);
    if (V === "defer") return;
    L = V;
    if (!themeVars.isLightTheme && darkArt(img)) { whyPic(img, "dark-art"); decide(img, "dark-art", L, rect); return; }
    // r55: a picture this world cannot read is read from the screen (queued once; the read re-plans it). Its screen pixels
    // decide from then on, exactly as readable pixels do: no rule below guesses from markup where the pixels are known.
    var psrc = px.currentSrc || px.src || "", pst0 = null, spx = null;
    if (!themeVars.isLightTheme && !isInput && psrc) {
      pst0 = pixelStats(px, psrc, { cur: L.curBase, auth: L.auth });
      // Its verdict waits for the read while it is on screen with no copy over it (with copy over it, the copy is judged
      // against the guessed verdict now and again after the read, so nothing is unreadable in between).
      if (pst0 && pst0.tainted) { if (screenQueuePic(img, psrc) && screenVisibleNow(img) && !copyOver(img, rect).length) { whyPic(img, "screen-wait"); return; } }
      else if (pst0 && pst0.screen) spx = screenFor(img, psrc);
    }
    if (!themeVars.isLightTheme && !spx && storeBadge(img)) { whyPic(img, "store-badge"); decide(img, "none", L, rect); return; }
    // r48: a backdrop verdict is the media scan's (judgeBackdrop): it holds while the same file is shown on the flipped page.
    var bdRec = record.get(img);
    if (bdRec && bdRec.kind === "backdrop" && bdRec.bdSrc === (px.currentSrc || px.src || "") && flippedBackdrop(L)) { decide(img, "backdrop", L, rect); return; }
    // r26: don't downgrade an inverted/staged image to none-light during a transient sheet:false flicker.
    var prevRec = record.get(img);
    if (!flippedBackdrop(L) && prevRec && (prevRec.kind === "invert" || prevRec.kind === "stage" || prevRec.kind === "merge") && !hasActiveCoreSheet(document)) return;
    // A positioned video / photo sibling painted under the image (card art, hero media) is its real backdrop:
    // Core leaves media as authored, so nothing flipped behind the image.
    if (!flippedBackdrop(L)) {
      // r55: the page under the picture did not change, by the record. The screen can still show art that does not read on
      // what is under it now (Zillow's wordmark: near-black lettering on the black header whose author colour the record
      // got wrong). Most of its drawn pixels lost on the shown ground: it is judged as art drawn for a light page.
      var lostS = spx && !L.media ? screenLost(spx, L.curBase) : null;
      // r56: or a light box with dark ink glares on the dark ground shown under it (Zillow's white store badges on a footer
      // whose author colour the record holds as black, r55 run): judged as art drawn for a light page, which inverts it.
      var glareS = spx && !L.media && relativeLuminance(L.curBase) < 0.2 && pst0 && pst0.screen && (lightBoxPixels(spx) || lightBoxArt(pst0) || wideFlatField(pst0)) && (markSized(rect) || controlPicture(img, rect) || storeBadge(img) || rect.width >= 3 * rect.height);
      if (lostS && lostS.opaque >= 0.02 && lostS.lost >= 0.25 && relativeLuminance(L.curBase) < 0.2) { whyPic(img, "screen-lost"); L = Object.assign({}, L, { auth: WHITE }); }
      else if (glareS) { whyPic(img, "screen-glare"); L = Object.assign({}, L, { auth: WHITE }); }
      else { whyPic(img, L.media ? "no-flip:media" : "no-flip"); decide(img, "none-light", L, rect); return; }
    }
    if (siblingMediaUnder(img, 6)) { whyPic(img, "sibling-media"); decide(img, "none-light", L, rect); return; }
    // Huge art (> 45% of the viewport) is never plated (a page-sized white box). A decorative WASH (opaque, near-uniform,
    // light, achromatic) is dimmed; a product hero (a gallery's main image on a phone) is staged / merged like its
    // thumbnails, so the main image and its variants never disagree.
    var vpA = (window.innerWidth || 1) * (window.innerHeight || 1);
    if (rect.width * rect.height > 0.45 * vpA) {
      if (!px.complete || !px.naturalWidth) { decide(img, "pending", L, rect); return; }   // load listener re-plans
      var bsrc = px.currentSrc || px.src || "";
      var big = pixelStats(px, bsrc, { cur: L.curBase, auth: L.auth });
      if (big === "defer") { decide(img, "pending", L, rect); return; }
      if (big && !big.tainted && isWash(big)) { whyPic(img, "huge:wash"); decide(img, "wash", L, rect); return; }
      var hasCopy = copyOver(img, rect).length > 0;
      var bk = (big && !big.tainted) ? classify(big, L.motion, rect) : (rect.width >= 0.96 * (window.innerWidth || 1) ? "none-light" : structuralKind(img, bsrc, rect, L.motion, L));
      if (hasCopy && bk !== "stage" && bk !== "merge") bk = (big && big.tainted && darkCopyOverUnreadable(img, bsrc, rect, copyOver(img, rect))) ? "plate" : "none-light";
      whyPic(img, "huge:" + (big && !big.tainted ? (big.screen ? "scr" : "px") : "tainted") + ":" + bk);
      decide(img, bk === "stage" || bk === "merge" || bk === "plate" ? bk : "none-light", L, rect);
      if (hasCopy && (bk === "stage" || bk === "merge" || bk === "plate") && mediaIO) { mediaScanned.delete(img); try { mediaIO.unobserve(img); mediaIO.observe(img); } catch (_) {} }
      else if (!hasCopy) askBackdrop(img, bsrc, bk === "stage" || bk === "merge" || bk === "plate" ? bk : "none-light");
      return;
    }
    var src = px.currentSrc || px.src || "";
    if (!px.complete || !px.naturalWidth) { decide(img, "pending", L, rect); return; }   // load listener re-plans
    // An image with copy laid over it is that copy's BACKDROP (a badge shape, a card blob), not ink: the author paired
    // the copy with these pixels, so they stay as drawn and the media model judges the copy against them. Inverting or
    // plating it would leave the copy on a backdrop it was never designed for.
    // r14: a PRODUCT OBJECT (stage / merge) with a label over its studio ground ("6 colors") is keyed like the rest of
    // its grid, and the media model judges that copy against the keyed ground (r13 left such a photo light-grounded
    // while its peers were keyed: a mixed grid, and copy kept dark over a ground some other layer had darkened).
    var over = copyOver(img, rect).length > 0;
    var stats = pixelStats(px, src, { cur: L.curBase, auth: L.auth });
    if (stats === "defer") { decide(img, "pending", L, rect); return; }
    if (stats && !stats.tainted) { var orc = record.get(img) || {}; orc.opaqueShare = stats.opaqueShare; record.set(img, orc); }
    var kind = (stats && !stats.tainted) ? classify(stats, L.motion, rect) : structuralKind(img, src, rect, L.motion, L);
    var kind0 = kind;
    kind = treatPicture(img, src, kind, stats, rect, L, over);
    whyPic(img, (stats && !stats.tainted ? (stats.screen ? "scr:" : "px:") : "tainted:") + kind0 + ">" + kind + (over ? ":over" : ""));
    if (diagEnabled && stats && stats.screen && !over) logRead(img, src, L, kind0, kind);
    decide(img, kind, L, rect);
    if (over && mediaIO) { mediaScanned.delete(img); try { mediaIO.unobserve(img); mediaIO.observe(img); } catch (_) {} }
    else askBackdrop(img, src, kind);
  }
  // r65: the media scan judges a decorative picture as its card's backdrop only once the picture is shown as drawn, and
  // the scan can run first: a card whose copy comes before its background picture in the markup (Stripe's bento cards)
  // was scanned before its verdict and never again, so it stayed a white card (r64 run, where a screen read had hidden
  // this until then). Once per picture file, a picture shown as drawn that the scan already passed is scanned again.
  function askBackdrop(img, src, kind) {
    if (kind !== "none" && kind !== "none-light" && kind !== "dim-photo") return;
    if (!mediaIO || !mediaScanned.has(img) || !decorativePicture(img)) return;
    var rec = record.get(img) || {};
    if (rec.kind === "backdrop" || rec.bdAsked === src) return;
    rec.bdAsked = src; record.set(img, rec);
    mediaScanned.delete(img);
    if (mediaQueue.indexOf(img) === -1) mediaQueue.push(img);
  }
  // r46: one decision for every picture, from what the page shows and what is known of its pixels. It replaces the
  // r37-r45 chain of exceptions, each written for one Safari run (white tiles behind marks, grey tiles behind
  // illustrations and strips, white promo pictures, dark ink on black). The rules:
  //  1. A light ground is drawn under a picture only as a backdrop that the author's copy over it needs, or under a
  //     product object on a page that presents products (the studio tile). Never as a fix for lost ink.
  //  2. Ink that the dark page swallows (lost marks, lettering, objects drawn for white) keeps a light outline.
  //  3. A light opaque picture (shot on white) is dimmed, never boxed; one that cannot be read and is sized like a
  //     thumbnail on a page drawn light is assumed shot on white.
  //  4. Everything else is shown as drawn, and classify() keeps inverting flat dark ink.
  // r60: a screen read, logged whole (the pixels the classifier saw, the grounds it was given, the page's facts, both
  // verdicts) so that a Mac run's reads replay in the cloud through the same classifier and the same decision: the
  // thresholds are then checked on the pixels a real Mac produced, not only on pictures drawn for a test page. Kept in
  // the local log only (it leaves the device only when the user exports the log). Bytes: RGBA, base64.
  function readB64(d) {
    var A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", out = [], i = 0, n = d.length;
    for (; i + 2 < n; i += 3) { var v = d[i] << 16 | d[i + 1] << 8 | d[i + 2]; out.push(A[v >> 18 & 63] + A[v >> 12 & 63] + A[v >> 6 & 63] + A[v & 63]); }
    if (i < n) { var w = d[i] << 16 | (i + 1 < n ? d[i + 1] << 8 : 0); out.push(A[w >> 18 & 63] + A[w >> 12 & 63] + (i + 1 < n ? A[w >> 6 & 63] : "=") + "="); }
    return out.join("");
  }
  function logRead(img, src, L, kind0, kind) {
    var sp = screenPix.get(img) || screenBySrc.get(src), r = record.get(img) || {}, f = r.facts;
    if (!sp || !sp.data || !f || f.w * f.h < 2400) return;
    diagRecord("img-read", { el: diagSel(img), src: diagSrcTail(img), f: f, cur: rgbStr(L.curBase || L.cur), auth: rgbStr(L.auth), pw: sp.w, ph: sp.h, px: readB64(sp.data), kind: kind0, verdict: kind }, "ird:" + diagSel(img) + ":" + diagSrcTail(img) + ":" + f.w + "x" + f.h);
  }
  // r60: what the page says about a picture (its size, its place, its markup), gathered once: with the read, everything the
  // verdict depends on. decidePicture() is a pure function of the two, so a read logged on the Mac replays exactly.
  function pictureFacts(img, src, rect, L) {
    var vw = window.innerWidth || 1;
    return { w: Math.round(rect.width), h: Math.round(rect.height), vw: vw, authLum: +relativeLuminance(L.auth).toFixed(3), motion: !!L.motion,
      prodCtx: gridSlot(img) === "product" || productContext(img, rect), imageInput: isImageInput(img), control: controlPicture(img, rect), logo: logoNamed(img, src),
      flat: FMT_FLAT.test(String(src || "")) };
  }
  function treatPicture(img, src, kind, stats, rect, L, over) {
    if (L.motion) return kind;                       // moving pictures: classify() already chose, never boxed
    var f = pictureFacts(img, src, rect, L);
    var rec = record.get(img) || {}; rec.facts = f; record.set(img, rec);
    if (over) {
      // Copy over the picture: the picture is that copy's backdrop (rule 1).
      var readable0 = !!(stats && !stats.tainted), object0 = kind === "stage" || kind === "merge";
      if (object0 && pictureProduct(f)) return kind;
      return (!readable0 && stats && darkCopyOverUnreadable(img, src, rect, copyOver(img, rect))) ? "plate" : "none";
    }
    return decidePicture(kind, stats, f, screenPix.get(img));
  }
  function pictureProduct(f) { var r = { width: f.w, height: f.h }; return !markSized(r) && !(f.w >= 3 * f.h || f.h >= 3 * f.w) && f.prodCtx; }
  function decidePicture(kind, stats, f, pix) {
    if (f.motion) return kind;
    var rect = { width: f.w, height: f.h }, VW = f.vw;
    var readable = !!(stats && !stats.tainted), object = kind === "stage" || kind === "merge";
    var mark = markSized(rect), strip = rect.width >= 3 * rect.height || rect.height >= 3 * rect.width;
    var product = object && !mark && !strip && f.prodCtx;
    // r53 (rule 6): a WIDE flat light field (a banner strip, a spacer, a band across the page: Nike's white strip with a
    // black Jumpman, its white-to-grey band) is page furniture drawn for a white page, not a photo. Its ring is one light,
    // even colour and its ink is small, flat and achromatic: inverted when that ink is lost on the dark page (the field
    // goes dark, the mark goes light), dimmed as a wash when it has no ink. Shaded art (a monochrome product shot) never.
    // r58: the same band drawn as LIGHT GLASS (a translucent white field, no ink): drawn for the white page it lost, it
    // shows as a grey-white band on the dark one; an outline only rims it. It is dimmed as a wash.
    if (readable && !product && (strip || rect.width >= 0.6 * VW) && wideGlassField(stats)) return "wash";
    if (readable && !product && (strip || rect.width >= 0.6 * VW) && wideFlatField(stats)) {
      if (stats.vanish >= 0.002 && stats.vanishChrom < 0.2) return "invert";
      if (stats.inkShare < 0.01) return "wash";
    }
    // r58 (rule 6, any width): FLAT light art on its own white ground (a line-drawn skyline in a footer, a flat diagram):
    // one even light ring, a small share of flat dark ink, no shading. It is page furniture drawn for the white page:
    // shown as drawn it is a white box on the dark page (Target's footer skyline, r57 run), dimmed it is a grey one.
    // Inverted, the ground goes dark and the lost dark ink goes light, hue kept. Never a product or a shaded picture.
    // r64: the lost ink may be partly coloured (the skyline's red bullseye and vans beside its black lettering): the art
    // is mostly achromatic (flatLineArtPix caps colour at a fifth) and the invert turns hues back, so a red stays red.
    if (readable && !product && rect.width >= 120 && rect.height >= 48 && flatLineArtPix(pix, stats) && stats.vanish >= 0.002) return "invert";
    // r48 (rule 5): a control or a mark drawn as flat light art with dark ink (Student Aid's chat button, a white pill with
    // a black outline and lettering in an <input type="image">; a wordmark on its own white box) is ink on a light box:
    // on the dark page it is inverted like flat ink. Never a product, a photo or anything with copy over it.
    if (!product && readable && flatLightArt(stats, f.imageInput || f.control) && (f.imageInput || mark || f.control)) return "invert";
    var lightPage = f.authLum > 0.6;
    // r59 (rule 9): LETTERING laid as a wide see-through strip, larger than a mark (Nike's "NIKE TRAINING": black block letters, a swoosh on a
    // small paper patch): many separate marks, most of the strip clear, its lost ink achromatic. An outline drew a 1 px rim
    // round black letters (hollow on black, r58 run); inverted, the letters go light, the patch dark, hues kept. One object
    // (a car or a shoe cut out wide) is never lettering.
    if (readable && !product && !mark && strip && lightPage && letteringStrip(stats, pix && pix.h)) return "invert";
    // r59 (rule 8): a light picture on its OWN white ground, larger than a mark (Target's footer skyline: flat buildings on
    // a white sky, r58 run): shown as drawn it is a white box on the dark page, dimmed a light grey one. Darkened like a
    // backdrop its art stays (no negative of a photo, ever); when its ink is lost achromatic ink (a chart, line art) it is
    // inverted so that ink turns light. Products, thumbnails shot on white (rule 3) and pictures under copy keep their rules.
    // r63 (rule 10): a LOGO CARD: a picture its markup names a logo, flat light art on its own light ground, larger than a
    // mark (CVS's ExtraCare card: a red wordmark on white, 290 x 149). Dimmed (r45) it stayed a light grey box on the
    // dark page; inverted with its hues kept, the card goes dark and the wordmark keeps its colour, lightened. Shaded
    // art never (a photo named for a brand stays a photo).
    if (readable && !product && !mark && f.logo && lightPage && kind === "none-light" && logoCardPix(stats)) return "invert";
    if (readable && !product && !mark && lightPage && kind === "none-light" && !(thumbSized(rect) && stats.edgeLight > 0.8) && glareGround(stats, rect)) {
      return stats.vanish >= 0.02 && stats.vanishChrom < 0.2 ? "invert" : "backdrop";
    }
    // r63 (rule 8 at spot size): the same, drawn on an EXACTLY flat white ground (every ring pixel pure white: digital art;
    // a photo shot on white carries noise and falloff in its ground), outside a product grid. Zillow's "Buy a home" spot
    // art (160 x 160, a cream disc and figures on pure white) passed as a thumbnail shot on white and was dimmed to a light
    // cream box on the dark page (r62 run).
    if (readable && !mark && !f.prodCtx && !f.logo && lightPage && (kind === "none-light" || kind === "merge") && flatWhiteGround(stats) &&
        stats.opaqueShare > 0.94 && stats.lumMean >= 0.6 && rect.width >= 120 && rect.height >= 90) {
      // Inverted only when it is flat line art (a shaded picture on that ground, r58's sphere, is never a negative).
      return flatLineArtPix(pix, stats) && stats.vanish >= 0.02 && stats.vanishChrom < 0.2 ? "invert" : "backdrop";
    }
    if (object) {
      if (product) return kind;                                                   // a presented product: studio tile
      if (kind === "merge") return readable && stats.edgeLight > 0.8 && thumbSized(rect) ? "dim-photo" : "none";   // rule 3
      return readable && stats.vanish < 0.1 && !mark ? "none" : "unread-mark";    // an object as art (rule 2 / 4)
    }
    if (kind === "plate") return "unread-mark";                                  // rule 2: no tile for lost ink
    // r54 (rule 7): a picture whose pixels cannot be read but whose markup says it is a LOGO, laid as a wide strip across
    // a light page (Nike's "Jordan Logo" and "ACG Logo" bands: a mark on a white field drawn for the white page). An
    // outline would only rim the white field; inverted, the field goes dark and the mark goes light, hue kept.
    if (!readable && strip && rect.width >= 0.5 * VW && lightPage && f.logo) return "invert";
    if (!readable) {
      if (kind === "unknown") return thumbSized(rect) && !mark && lightPage && !f.flat ? "dim-photo" : "unread-mark";
      if (kind === "none-light" || kind === "none") return thumbSized(rect) && lightPage ? "dim-photo" : mark ? "unread-mark" : kind;
      return kind;
    }
    if (kind === "none-light" && stats.opaqueShare > 0.94 && stats.edgeLight > 0.8 && thumbSized(rect)) return "dim-photo";   // rule 3
    return kind;
  }
  // r59: lettering in a see-through strip: several separate marks, most of the box clear, a real share of lost ink that is
  // achromatic, and not one cut-out object.
  // r63: separate marks can only be counted on a read at least 8 rows tall. A wide strip is read in fewer (64 x 4 for Nike's
  // 1824 x 124 "NIKE TRAINING": its letters merge into one part beside the swoosh patch, r62 Mac run); there, two parts of
  // thin stroke ink (no solid blob: not a cut-out object) are the lettering's evidence.
  function letteringStrip(st, rows) {
    if (!st || !(st.opaqueShare >= 0.08 && st.opaqueShare < 0.7 && st.vanish >= 0.1 && st.vanishChrom < 0.25) || isObjectCutout(st)) return false;
    return st.parts >= 3 || (rows > 0 && rows < 8 && st.parts >= 2 && st.inkBlob < 0.3);
  }
  // r59: an opaque picture on its own white ground that glares on a dark page: mostly light, its light ground running
  // round most of its edge, and big enough to read as a box (not a mark, not a sliver).
  function logoCardPix(st) {
    if (!st || st.opaqueShare < 0.94 || st.lumMean < 0.6 || st.inkShare < 0.02 || st.inkShare > 0.5) return false;
    if (!(st.ringBg >= 0.9 && st.ringMean >= 0.85 && st.ringDev <= 0.04)) return false;
    return !(st.achromLevels >= 4 && st.lumDev >= 0.025 && st.detail >= 0.008 && st.colour > 0.35);   // shaded, colourful art (a photo) never
  }
  function flatWhiteGround(st) { return !!st && st.ringBg >= 0.97 && st.ringMean >= 0.98 && st.ringDev <= 0.01; }
  function glareGround(st, rect) {
    return !!st && st.opaqueShare > 0.94 && st.lumMean >= 0.75 && st.ringBg >= 0.6 && st.ringMean >= 0.88 && st.ringDev <= 0.08 &&
      !!rect && rect.width >= 160 && rect.height >= 90 && rect.width * rect.height >= 30000;
  }
  // Mostly light, mostly opaque, little colour, with real dark ink (lettering, an outline): flat UI art, not a photo.
  function wideGlassField(st) {
    // Light, colourless, inkless and see-through across most of its box. (No test of shading: a translucent pixel's
    // colour is the screen's noise divided by its alpha, so a glass band read on the Mac looks "shaded".)
    return !!st && st.drift >= 0.2 && st.colour <= 0.1 && st.inkShare < 0.05 && st.lumMean >= 0.7 && st.opaqueShare + st.drift >= 0.6;
  }
  function wideFlatField(st) {
    if (!st || st.opaqueShare < 0.95 || st.colour > 0.1 || st.lumMean < 0.7) return false;
    if (!(st.ringBg >= 0.9 && st.ringMean >= 0.8 && st.ringDev <= 0.04)) return false;
    if (st.inkShare > 0.2) return false;
    return !(st.achromLevels >= 4 && st.lumDev >= 0.025 && st.detail >= 0.008);
  }
  // r56: a light box with dark ink drawn on it (a white store badge, a white sticker with lettering): opaque, light, little
  // colour, real dark ink. On the dark page it is a glaring tile; inverted it is the dark version of the same badge.
  // On the pixels themselves (a screen read): most of the box light, some crisp dark ink, few tones between (a badge's
  // anti-aliased lettering adds only edges; a photo shot on white has a whole subject in mid-tones), little colour.
  function lightBoxPixels(sp) {
    if (!sp || !sp.data) return false;
    var d = sp.data, op = 0, li = 0, dk = 0, mid = 0, col = 0;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 200) continue;
      op++;
      var l = 0.2126 * srgbToLinear(d[i] / 255) + 0.7152 * srgbToLinear(d[i + 1] / 255) + 0.0722 * srgbToLinear(d[i + 2] / 255);
      if (l >= 0.6) li++; else if (l <= 0.12) dk++; else mid++;
      if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 60) col++;
    }
    var n = d.length / 4;
    // r57: the light ground is the box's main tone, not a fixed 55%: on a 16 px link icon the strokes cover ~45% of the
    // box (CVS's external-link square stayed white at 54% light). Dark ink that outweighs the light is a dark badge.
    return op >= 0.85 * n && li >= 0.4 * op && li >= 1.1 * dk && dk >= 0.02 * op && mid <= 0.25 * op && col <= 0.2 * op;
  }
  // r58: flat line art on a white ground: an even light ring, light the main tone, a small share of crisp dark ink and few
  // tones between (a drawing's strokes add only edges; a photo shot on white, a shaded object, fills its subject with
  // mid-tones; a dark object shot on white has far more dark than a drawing's lines).
  function flatLineArt(img, st) { return flatLineArtPix(screenPix.get(img), st); }
  // r60: on the read's own pixels (the screen read), so a logged read replays the same answer.
  // r64: art GROUNDED on one edge (Target's footer skyline: flat buildings, vans and lettering standing on the bottom edge
  // of a white sky) has its ring light on the other three sides only; the ring share alone (0.73) said it was not on its
  // own white ground, so it was darkened as a backdrop and its black and red lettering sank into the grey (r63 run).
  // Counted per side from the read: three sides all light ground, the fourth carrying the art.
  function clearSides(sp) {
    var d = sp.data, w = sp.w, h = sp.h, n = 0;
    if (!d || !w || !h || d.length < w * h * 4) return 0;
    function light(x, y) {
      var i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
      if (d[i + 3] < 200 || Math.max(r, g, b) - Math.min(r, g, b) > 30) return 0;
      return 0.2126 * srgbToLinear(r / 255) + 0.7152 * srgbToLinear(g / 255) + 0.0722 * srgbToLinear(b / 255) >= 0.8 ? 1 : 0;
    }
    var t = 0, bt = 0, l = 0, rt = 0, x, y;
    for (x = 0; x < w; x++) { t += light(x, 0); bt += light(x, h - 1); }
    for (y = 0; y < h; y++) { l += light(0, y); rt += light(w - 1, y); }
    [t / w, bt / w, l / h, rt / h].forEach(function (v) { if (v >= 0.9) n++; });
    return n;
  }
  function flatLineArtPix(sp, st) {
    if (!st || st.opaqueShare < 0.95 || st.colour > 0.2 || st.inkShare < 0.01 || st.inkShare > 0.3) return false;
    // The ring's even light is read on the whole ring, or, for grounded art, on its three clear sides (the art's own edge
    // carries the art, so its spread says nothing about the ground).
    var grounded = false;
    if (st.ringBg < 0.9 || st.ringMean < 0.8 || st.ringDev > 0.04) { if (!sp || !sp.data || clearSides(sp) < 3) return false; grounded = true; }
    if (!sp || !sp.data) return wideFlatField(st);
    var d = sp.data, op = 0, li = 0, dk = 0, mid = 0;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 200) continue;
      op++;
      var l = 0.2126 * srgbToLinear(d[i] / 255) + 0.7152 * srgbToLinear(d[i + 1] / 255) + 0.0722 * srgbToLinear(d[i + 2] / 255);
      if (l >= 0.6) li++; else if (l <= 0.12) dk++; else mid++;
    }
    return op > 0 && li >= 0.6 * op && dk >= 0.01 * op && dk <= (grounded ? 0.1 : 0.3) * op && mid <= 0.15 * op;
  }
  function lightBoxArt(st) {
    if (!st || st.opaqueShare < 0.6 || st.lumMean < 0.6 || st.inkShare < 0.02 || st.inkShare > 0.6 || st.colour > 0.35) return false;
    return !(st.achromLevels >= 4 && st.lumDev >= 0.025 && st.detail >= 0.008);   // shaded art (a photo shot on white) never
  }
  function flatLightArt(st, control) {
    return !!st && st.opaqueShare >= 0.6 && st.lumMean >= 0.45 && st.inkShare >= 0.02 && st.inkShare <= 0.6 &&
      st.colour <= (control ? 0.35 : 0.2) && st.vanish >= 0.01;
  }
  // The picture IS the control: a button-sized picture that is all a link or button shows (no words of its own beside it).
  function controlPicture(img, rect) {
    if (!rect || rect.width > 400 || rect.height > 120) return false;
    var c = null;
    try { c = img.closest("a, button, [role=button]"); } catch (_) {}
    if (!c || c === img) return false;
    var t = (c.textContent || "").replace(/\s+/g, "");
    return !t.length;
  }
  // Direct-text elements of the media's own container whose text box mostly lies on M and that paint after it
  // (document order; positioned copy in the same host). Layout reads only — usable off-screen, unlike hit-testing.
  // Flat-tree containment (an <svg> inside a web component's shadow root is "inside" its host's wrappers).
  function composedContains(a, b) {
    for (var n = b, d = 0; n && d < 40; n = n.parentNode || n.host, d++) if (n === a) return true;
    return false;
  }
  function outerHost(M) { var r = M.getRootNode && M.getRootNode(); return r && r.host ? outerHost(r.host) : M; }
  function mediaHost(M, r) {
    var host = parentOf(M);
    if (!host || host === document.body) return null;
    // Climb the media's own wrappers (picture, link, layered divs, shadow hosts) to the container its copy lives in.
    for (var up = 0; up < 6 && parentOf(host) && parentOf(host) !== document.body; up++) {
      var hr0 = host.getBoundingClientRect();
      if (hr0.width * hr0.height > r.width * r.height * 1.1 && host.getRootNode() === document) break;
      host = parentOf(host);
    }
    return host;
  }
  function copyOver(M, r) {
    var host = mediaHost(M, r), out = [], Mh = outerHost(M);
    if (!host) return out;
    r = clippedRect(M, r);   // r44: only copy over the painted (unclipped) part of the media
    if (r.width < 1 || r.height < 1) return out;
    var all = host.querySelectorAll("*");
    for (var q = 0; q < all.length && q < 400 && out.length < 4; q++) {
      var T = all[q];
      if (T === M || T === Mh || composedContains(M, T) || composedContains(T, M) || !hasDirectText(T) || !hasCopyText(T)) continue;
      if (!(Mh.compareDocumentPosition(T) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      var tb = textRect(T);
      if (tb.width < 1 || tb.height < 1) continue;
      var ow = Math.min(tb.right, r.right) - Math.max(tb.left, r.left), oh = Math.min(tb.bottom, r.bottom) - Math.max(tb.top, r.top);
      if (ow > 0 && oh > 0 && ow * oh >= 0.5 * tb.width * tb.height) out.push(T);
    }
    return out;
  }
  // r35: copy the author drew DARK over a picture whose pixels this world cannot read, in a format that can be see-
  // through (anything but a JPEG or BMP, including CDN addresses with no file type). The author paired that copy with the picture over the light page;
  // Noir turned the page under it black, so every see-through pixel now shows black and the copy can sit dark on dark
  // (a translucent product screenshot or colour wash with navy copy laid on it, as marketing pages draw them). The
  // picture gets a ground under it: opaque pixels hide it (an opaque picture looks exactly as before),
  // see-through ones show the light ground again, and the copy's pairing holds. The ground is the page's own author
  // colour behind the picture (the `plate` treatment, as for logos), not the studio tile: a coloured translucent layer
  // over the studio grey came out darker than the author drew it (the r35 fixture's blob: 3.5:1 instead of the
  // author's pairing). Unreadable pixels on the author's own ground are exactly the author's design, so the media model
  // keeps the author's copy colour. Light copy (drawn for a dark picture or for black) gets nothing: it reads on black.
  // Never for a page-wide picture (a page-wide light slab).
  var NO_ALPHA = /\.(?:jpe?g|jfif|bmp)(?:[?#;]|$)|^data:image\/(?:jpe?g|bmp)/i;
  // r46: what lies under copy over a picture is the author's own: opaque art shown as drawn, or a restored light ground.
  var GROUND_TIMG = { plate: 1, stage: 1, merge: 1, "studio-gray": 1, "white-mat": 1, "light-pill": 1, "neutral-pad": 1 };
  function authorGround(M) {
    // r48: the verdict this slice wrote counts before its attribute is flushed (a backdrop judged and its copy re-judged
    // in the same slice kept the author's dark copy on the darkened picture).
    var mr = M ? record.get(M) : null;
    var t = mr && mr.timg !== undefined ? mr.timg : (M && M.getAttribute ? M.getAttribute("data-noir-timg") : null);
    if (t && GROUND_TIMG[t]) return true;
    return opaqueArt(M) && (!t || t === "dim" || t === "dim-rim");
  }
  // Author scrims between the picture and the copy that together make a light ground of their own (a frosted panel).
  function scrimSolid(scr) {
    var a = 0, lum = 0;
    for (var i = 0; i < scr.length; i++) { var c = scr[i].auth; if (!c || c.a < 0.03) continue; lum = lum * (1 - c.a) + relativeLuminance(c) * c.a; a = a + c.a * (1 - a); }
    return a >= 0.85 && lum / Math.max(a, 0.01) > 0.5;
  }
  function darkCopyOverUnreadable(img, src, rect, copies) {
    if (!copies.length || themeVars.isLightTheme || NO_ALPHA.test(String(src || ""))) return false;   // callers: pixels unreadable
    // r41: nor under a hero-wide one (60% of the window or more): the outlook.com product hero, a see-through PNG as wide
    // as its container with the copy on its transparent half, became a white slab across the hero on a wide window (the
    // r39 Safari run's "blank half"). Its copy keeps Core's light colour with the halo instead (planTextOverMedia).
    if (rect.width >= 0.6 * (window.innerWidth || 1)) return false;
    for (var i = 0; i < copies.length; i++) {
      var T = copies[i], cs = layerOf(T).cs;
      if (!cs) continue;
      var a = authorFg(T, cs);
      if (a && a.a > 0.3 && relativeLuminance(a) < 0.18) return true;
    }
    return false;
  }
  // SVG: shape paint colours stand in for pixels (fill/stroke after Core, currentColor resolved).
  function planSvg(svg, L) {
    var rect = svg.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) return;
    var negV = !themeVars.isLightTheme ? invertedAncestor(svg) : null;
    if (negV && negV !== svg) negativeLosesCopy(negV);   // r47: an icon under a negative that loses it
    if (!themeVars.isLightTheme && qrLike(svg)) { if (svg.getAttribute("data-noir-qr") !== "1") writes.push({ el: svg, attr: "data-noir-qr", val: "1" }); return; }
    var V = paintedBackdrop(svg, L, rect);
    if (V === "defer") return;
    L = V;
    if (!themeVars.isLightTheme) trackSurface(svg, rect);
    try { if (svg.closest(MATH_SELECTOR)) return; } catch (_) {}
    // A shape copy is laid on (badge, sticker, speech bubble) is that copy's SURFACE. Core recolours SVG fills as ink
    // (light on dark themes): in a dark theme the surface is kept dark — the same polarity Core gives backgrounds — and
    // the copy is then judged against the shape as rendered, exactly like copy over an image.
    // r11 — light themes too: Core recolours the shape's fills there as well (a yellow badge turns ochre) while it
    // darkens the copy on it, so the pairing is judged against the shape as rendered; the shape itself stays Core's.
    var copy = copyOver(svg, rect);
    if (copy.length) {
      if (themeVars.isLightTheme) decide(svg, "none-light", L, rect);
      else { var fl = svgFill(svg, L.curBase, false); decide(svg, fl && fl.hi > 0.4 ? "flip" : "none", L, rect); }
      for (var ci = 0; ci < copy.length; ci++) toFloor(copy[ci], planTextOverMedia(copy[ci], svg, []));
      return;
    }
    // A negative someone else put on the SVG itself (Core site data written for an older <img> logo) on top of fills
    // Core already recoloured as ink flips the ink twice: when the negative is what loses it, the negative goes.
    if (!themeVars.isLightTheme && (svg.getAttribute("data-noir-timg") === "uninvert" || INVERT_RE.test(L.cs.filter || ""))) {
      var lost = 0, kept = 0, sh0 = svg.querySelectorAll("path, circle, rect, polygon, ellipse, text");
      for (var u = 0; u < sh0.length && u < 24; u++) {
        if (sh0[u].closest("defs, symbol, mask, clipPath, pattern, marker")) continue;
        var uc = parseColor(getComputedStyle(sh0[u]).fill);
        if (!uc || uc.a < 0.2) continue;
        var plain = blendOver(uc, uc.a, L.curBase), neg = blendOver(flipRGB(uc), uc.a, L.curBase);
        if (contrastRatio(neg, L.curBase) < 1.6 && contrastRatio(plain, L.curBase) >= 3) lost++; else kept++;
      }
      if (lost > kept) { decide(svg, "uninvert", L, rect); return; }
    }
    var mediaUnder = siblingMediaUnder(svg, 6);
    if (mediaUnder && layerMediaClearAt(mediaUnder, rect.left + rect.width / 2, rect.top + rect.height / 2)) mediaUnder = null;
    var flipped = flippedBackdrop(L) && !mediaUnder, hasText = !!svg.querySelector("text");
    labelSurfaces(svg, !mediaUnder);
    authorPaints(svg, !!mediaUnder && !themeVars.isLightTheme);
    var shapes = svg.querySelectorAll("path, circle, rect, polygon, polyline, ellipse, line, text, use");
    // Self-backed SVG (chart, badge, illustration on its own opaque plate): its ink sits on that plate, not on the page,
    // and Core recolours (or keeps) plate and ink together — not a transparent image.
    // r57: together only when Core treats both alike. Core judges each shape by its own size (above 32 px a fill is a
    // ground, below it ink), so a logo tile's plate and its wordmark can both turn dark (Stripe's WIX and Squarespace
    // tiles) or both stay light (CVS's 16 px link icon: a white square). plateGlyphs gives the pairing back.
    var plate = selfPlate(svg, shapes, rect);
    var plateNow = plateGlyphs(svg, plate && !themeVars.isLightTheme && !mediaUnder ? plate : null, shapes);
    if (plate && plateNow) plate = { el: plate.el, fill: plateNow };
    if (!flipped && !hasText) { inkShapes(svg, null); decide(svg, plate ? "none" : "none-light", L, rect); return; }
    if (plate || !flipped) {
      inkShapes(svg, null);
      decide(svg, plate ? "none" : "none-light", L, rect);
      if (hasText) floorSvgText(svg, plate ? plate.el : null, plate ? plate.fill : null, L);
      return;
    }
    var n = 0, vanish = 0, colour = 0, visible = 0, ext = 0, fillLost = [], otherLost = 0, urlPaint = 0, darkFills = [], darkOther = 0, nText = 0;
    for (var i = 0; i < shapes.length && i < 40; i++) {
      if (shapes[i].closest("defs, symbol, mask, clipPath, pattern, marker")) continue;   // not painted where declared
      var scs = getComputedStyle(shapes[i]);
      if (scs.display === "none" || scs.visibility === "hidden") continue;
      var paints = [scs.fill, scs.stroke];
      if (shapes[i].localName === "use") {
        // A <use> paints its referenced shapes: their own fill= (currentColor = the use's colour), else what the use
        // inherits. An external sprite's shapes are not in the DOM at all: its paint is unknown here.
        var up = usePaints(shapes[i], scs);
        if (up) paints = up;
        else if (Math.max(rect.width, rect.height) <= 48) { ext++; continue; }
        // A larger external graphic (sprite art, possibly coloured): judged by the paint it inherits, as before.
      }
      for (var k = 0; k < 2; k++) {
        var pv = paints[k];
        if (!pv || pv === "none" || (k === 1 && (parseFloat(scs.strokeWidth) || 0) <= 0)) continue;
        if (pv.indexOf("url(") !== -1) { n++; colour++; visible++; urlPaint++; continue; }
        var c = (k === 0 && inkAuth.has(shapes[i]) && shapes[i].getAttribute("data-noir-surface") === "shape") ? inkAuth.get(shapes[i]) : parseColor(pv);
        if (!c || c.a < 0.2) continue;
        n++;
        if (shapes[i].localName === "text") nText++;
        var px = blendOver(c, c.a * (parseFloat(scs.opacity) || 1), L.curBase);
        var cc = contrastRatio(px, L.curBase);
        var ca = contrastRatio(blendOver(c, c.a, L.auth), L.auth), chrom = chromaOf(c) > 0.25;
        // r40: fills that vanish on the page whatever the author drew them on (Core recoloured a variable or a class,
        // so the fill read here is not the author's: booking.com's header wordmark, black on Noir's dark header).
        if (cc < 1.4 && !chrom) { if (k === 0 && shapes[i].localName !== "use") darkFills.push({ el: shapes[i], c: c }); else darkOther++; }
        if ((cc < 1.6 && ca >= 2) || (!chrom && cc < 3 && ca >= 4.5)) {
          vanish++;
          if (k === 0 && shapes[i].localName !== "use") fillLost.push({ el: shapes[i], c: c }); else otherLost++;
        }
        else if (cc >= 3) visible++;
        if (chrom) colour++;
      }
    }
    if (!n && ext) {
      // A small icon painted only by an external sprite: its shapes are not in the DOM, and sprite systems mix
      // fill="currentColor" (already light: Core recoloured the text colour) with fixed dark fills (lost on the flipped
      // backdrop). Neither an invert nor a fill override is right for both; the ink is set by its coverage instead —
      // every painted pixel becomes Core's light text tone, the shape's alpha intact.
      decide(svg, "ink", L, rect);
      return;
    }
    if (!n) { decide(svg, "none", L, rect); return; }
    // r36: an inline mark whose lost ink is all plain fills (a wordmark in black, or a coloured emblem beside black
    // lettering: NVIDIA, Shopify, Amazon in stripe.com's logo strip). Those fills alone are recoloured, hue kept and
    // lightness flipped (#000 -> white, navy -> light blue); fills that already read keep the author's colour. r10's
    // verdicts were whole-image: plate (a white box behind the mark), and one plated member plated its whole row: a
    // strip of glaring white tiles on OLED black, with gaps where a self-backed mark (Ford's oval) stayed bare.
    // r40: a mark whose every paint has vanished, or a coloured emblem beside lettering that vanished (black "slack"
    // beside its hash, dark "Zillow" beside its house): those dark fills are lost ink whatever the recorded author
    // colour says. Marks only (logo / icon sized); decorative art keeps its paint.
    if (!themeVars.isLightTheme && !fillLost.length && darkFills.length && !darkOther && !urlPaint && shapes.length <= 40 && (logoSized(rect) || iconSized(rect) || rect.height <= 80)
        && !svg.querySelector("image, foreignObject") && (darkFills.length === n || (visible > 0 && colour > 0 && visible + darkFills.length === n))) fillLost = darkFills;
    // r46: <text> in an inline SVG is copy. Whatever the shapes' verdict, each label meets the same floor as HTML copy
    // against the page it now sits on (a wordmark set in SVG text from a stylesheet Core could not read stayed dark
    // blue on black: NIH). An SVG drawn only in text is judged as copy alone, never as a picture.
    var inked = [];
    if (!themeVars.isLightTheme && fillLost.length && !otherLost && !urlPaint && shapes.length <= 40 && !svg.querySelector("image, foreignObject")) {
      inkShapes(svg, fillLost);
      decide(svg, "none-light", L, rect);
      for (var fi = 0; fi < fillLost.length; fi++) inked.push(fillLost[fi].el);
      if (hasText) floorSvgText(svg, null, null, L, inked);
      return;
    }
    inkShapes(svg, null);
    if (hasText) floorSvgText(svg, null, null, L, inked);
    if (nText && nText === n) { decide(svg, "none-light", L, rect); return; }
    var sk = classify({ opaqueShare: 0, vanish: vanish / n, visible: visible / n, colour: colour / n, edgeLight: 0, tainted: false }, L.motion, rect);
    // r42: a tile (plate / product tile) is for a mark or an object. An inline SVG wider than most of the viewport or
    // 800 px is a chart, a map or a band of art (weather.com's 2336 px hourly chart): its strokes are judged, never tiled.
    if ((sk === "plate" || sk === "stage" || sk === "merge" || sk === "unknown") && (rect.width > 800 || rect.width > 0.6 * (window.innerWidth || 1280))) sk = "none";
    // r42: a mark-sized inline SVG whose shapes vanish on the dark page takes the outline, not a white plate
    // (airbnb, stripe and walmart icons in the r39/r42 Safari runs).
    else if (sk === "plate" && !L.motion) sk = "unread-mark";   // r46 (treatPicture rule 2): an outline, never a tile, at any size
    else if ((sk === "stage" || sk === "merge") && !L.motion && !productContext(svg, rect)) sk = "unread-mark";
    decide(svg, sk, L, rect);
  }
  // r42: a gauge's track (weather.com's dew point capsule: a light #f3f4f6 rect filling the whole SVG, the value bar
  // drawn over it, no text) is a surface, not ink: Core keeps a light fill light, so the track was a white pill on the
  // dark card. A light, near-neutral shape covering most of a text-free inline SVG with other shapes over it takes a
  // dark surface fill (the shape-surface attribute); colour fills and lone shapes keep their paint.
  var trackOwned = new WeakSet(), trackCol = new WeakMap();
  function trackSurface(svg, rect) {
    if (rect.width < 24 || rect.height < 4) return;
    try {
      if (svg.querySelector("text, foreignObject, image")) return;
      var shapes = svg.querySelectorAll("rect, path, circle, ellipse, polygon"), first = null, after = 0;
      for (var i = 0; i < shapes.length && i < 40; i++) {
        var sh = shapes[i];
        if (sh.closest("defs, symbol, mask, clipPath, pattern, marker")) continue;
        if (!first) { first = sh; continue; }
        after++;
      }
      if (!first || !after) return;
      var r = first.getBoundingClientRect();
      if (r.width * r.height < 0.85 * rect.width * rect.height) return;
      var owned = first.getAttribute("data-noir-surface") === "shape" && trackOwned.has(first);
      var fv = owned ? "" : getComputedStyle(first).fill, c = owned ? null : parseColor(fv);
      // r63: a tile painted by a GRADIENT (Stripe's App Marketplace grid: five tiles in solid colours Core darkens, one
      // in a light lavender gradient it cannot reach; Core lightened that tile's black mark, so it showed a faint light
      // mark on a light tile). A light gradient filling a mark-sized picture is its surface: it takes the gradient's
      // mean colour with its lightness flipped, hue kept, as the solid tiles beside it are darkened.
      if (!c && !owned && /url\(/.test(fv) && rect.width <= 128 && rect.height <= 128) {
        var gm = gradientMean(svg, fv);
        if (gm && gm.light) {
          trackOwned.add(first);
          var gd = liftToward(flipRGB(gm.c), 0.035);
          trackCol.set(first, gd);
          writes.push({ el: first, attr: "data-noir-surface", val: "shape", prop: "--noir-enh-bg", pval: rgbStr({ r: gd.r, g: gd.g, b: gd.b, a: 1 }) });
        }
        return;
      }
      if (!c) return;
      var chroma = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
      if (c.a < 0.9 || chroma > 24 || relativeLuminance(c) < 0.6) return;
      trackOwned.add(first);
      var d = liftToward(flipRGB(c), 0.035);
      trackCol.set(first, d);
      writes.push({ el: first, attr: "data-noir-surface", val: "shape", prop: "--noir-enh-bg", pval: rgbStr({ r: d.r, g: d.g, b: d.b, a: 1 }) });
    } catch (_) {}
  }
  // r63: the mean colour of the gradient a paint url() names, and whether every stop is light (luminance 0.45 and up).
  function gradientMean(svg, fv) {
    var m = /url\(\s*["']?#([^"')]+)["']?\s*\)/.exec(fv || "");
    if (!m) return null;
    var g = null;
    try { g = (svg.ownerDocument || document).getElementById(m[1]); } catch (_) {}
    for (var hop = 0; g && hop < 3 && !g.querySelector("stop"); hop++) {   // stops inherited through href
      var h = g.getAttribute("href") || g.getAttribute("xlink:href") || "";
      g = h.charAt(0) === "#" ? (svg.ownerDocument || document).getElementById(h.slice(1)) : null;
    }
    if (!g || !/^(linearGradient|radialGradient)$/.test(g.localName)) return null;
    var stops = g.querySelectorAll("stop"), r = 0, gg = 0, b = 0, n = 0, light = true;
    for (var i = 0; i < stops.length && i < 16; i++) {
      var sc = getComputedStyle(stops[i]), c = parseColor(sc.stopColor);
      if (!c) continue;
      var op = parseFloat(sc.stopOpacity); if (!isNaN(op)) c = { r: c.r, g: c.g, b: c.b, a: c.a * op };
      if (c.a < 0.9 || relativeLuminance(c) < 0.45) light = false;
      r += c.r; gg += c.g; b += c.b; n++;
    }
    if (!n) return null;
    return { c: { r: Math.round(r / n), g: Math.round(gg / n), b: Math.round(b / n), a: 1 }, light: light };
  }
  // r36: the per-shape ink fix above, on the shape-surface attribute (fill from --noir-enh-bg) that diagram label
  // surfaces use; labelSurfaces leaves the shapes this owns alone.
  var inkOwned = new WeakSet(), inkAuth = new WeakMap();
  function inkShapes(svg, lost) {
    var keep = new Set();
    if (lost) for (var i = 0; i < lost.length; i++) {
      var el = lost[i].el, fc = flipRGB(lost[i].c);
      keep.add(el); inkOwned.add(el); inkAuth.set(el, lost[i].c);
      writes.push({ el: el, attr: "data-noir-surface", val: "shape", prop: "--noir-enh-bg", pval: rgbStr({ r: fc.r, g: fc.g, b: fc.b, a: lost[i].c.a }) });
    }
    var had = svg.querySelectorAll('[data-noir-surface="shape"]');
    for (var h = 0; h < had.length; h++) if (inkOwned.has(had[h]) && !keep.has(had[h])) { inkOwned.delete(had[h]); inkAuth.delete(had[h]); writes.push({ el: had[h], attr: "data-noir-surface", val: null, prop: "--noir-enh-bg", pval: null }); }
  }
  // r15 — a diagram's labels sit on their own shapes (Mermaid / draw.io flowchart nodes: a lavender box with its label
  // in <text> or an HTML foreignObject). Core lightens the label as ink and keeps the light box as drawn: light on
  // light, and the box is a light island on OLED (on a light theme Core darkens both: dark on dark). A shape a label sits
  // on is that label's SURFACE: where the label no longer reads on it, it takes the theme's surface polarity, its fill
  // with the lightness flipped (hue kept, the CSS filter matrix Noir uses for shapes copy is laid on); the label keeps
  // Core's ink. Shapes only: lines, arrows and unlabelled art keep their path. `on` false (media under the svg) gives
  // every shape its paint back.
  function labelSurfaces(svg, on) {
    var now = null, had = svg.querySelectorAll('[data-noir-surface="shape"]');
    if (on) {
      var labs = svg.querySelectorAll("text, foreignObject");
      if (labs.length) {
        var shapes = svg.querySelectorAll("rect, path, circle, ellipse, polygon"), info = [];
        for (var i = 0; i < shapes.length && i < 80; i++) {
          var sh = shapes[i];
          if (sh.closest("defs, symbol, mask, clipPath, pattern, marker, foreignObject")) continue;
          var scs = getComputedStyle(sh), c = parseColor(scs.fill);
          var fo = parseFloat(scs.fillOpacity), op = parseFloat(scs.opacity);
          // A shape already flipped renders our colour: judge the author fill it had.
          if (sh.getAttribute("data-noir-surface") === "shape") c = shapeAuth.get(sh) || null;
          if (!c || c.a * (isNaN(fo) ? 1 : fo) * (isNaN(op) ? 1 : op) < 0.9) continue;
          info.push({ el: sh, c: c, r: sh.getBoundingClientRect() });
        }
        for (var j = 0; j < labs.length && j < 32 && info.length; j++) {
          var lb = labs[j];
          if (lb.closest("defs, symbol, mask, clipPath, pattern, marker")) continue;
          if (!(lb.textContent || "").trim()) continue;
          var lr = lb.getBoundingClientRect();
          if (lr.width < 2 || lr.height < 2) continue;
          var px = lr.left + lr.width / 2, py = lr.top + lr.height / 2, ink = labelInk(lb);
          if (!ink) continue;
          for (var k = info.length - 1; k >= 0; k--) {   // topmost painted shape first
            var I = info[k];
            if (px < I.r.left || px > I.r.right || py < I.r.top || py > I.r.bottom) continue;
            var inside = false;
            try { var m = I.el.getScreenCTM(), mi = m && m.inverse(); inside = !!mi && I.el.isPointInFill(new DOMPoint(px, py).matrixTransform(mi)); } catch (_) {}
            if (!inside) continue;
            // The label's ink no longer reads on its shape (Core recoloured them together: both light on a dark theme,
            // both dark on a light one) and the shape with its lightness flipped is the theme's surface polarity and
            // clearly better: the shape takes the flip. A pairing that still reads keeps Core's colours.
            var cNow = contrastRatio(ink, I.c), fl = flipRGB(I.c), dk = !(themeVars && themeVars.isLightTheme);
            if (cNow < 3 && contrastRatio(ink, fl) >= cNow + 1 && (dk ? relativeLuminance(fl) < relativeLuminance(I.c) : relativeLuminance(fl) > relativeLuminance(I.c))) {
              if (!now) now = new Map();
              now.set(I.el, I.c);
            }
            break;
          }
        }
      }
    }
    for (var h = 0; h < had.length; h++) if ((!now || !now.has(had[h])) && !inkOwned.has(had[h]) && !trackOwned.has(had[h])) writes.push({ el: had[h], attr: "data-noir-surface", val: null, prop: "--noir-enh-bg", pval: null });
    if (now) now.forEach(function (c, el) { shapeAuth.set(el, c); writes.push({ el: el, attr: "data-noir-surface", val: "shape", prop: "--noir-enh-bg", pval: rgbStr(flipRGB(c)) }); });
  }
  // The ink a diagram label paints: a <text>'s fill, or the colour of the first text in a foreignObject's HTML.
  function labelInk(lb) {
    try {
      if (lb.localName === "text") return parseColor(getComputedStyle(lb).fill);
      var all = lb.querySelectorAll("*");
      for (var i = 0; i < all.length && i < 12; i++) if (hasDirectText(all[i])) return parseColor(getComputedStyle(all[i]).color);
    } catch (_) {}
    return null;
  }
  // r15 — an icon laid straight on a photo (a listing's wishlist heart: translucent black fill, white stroke) was drawn
  // for that photo, which Noir leaves as is; Core recoloured its inline paints as ink (a 72% white heart that vanishes
  // on a light photo). Over media on a dark theme the inline paints Core rewrote get the author's values back (they stay
  // in the element's own style declaration). Paints from stylesheets are not recoverable here and keep Core's.
  function authorPaints(svg, on) {
    var els = [svg], kids = svg.querySelectorAll("[data-noir-inline-fill], [data-noir-inline-stroke], [data-noir-surface=\"paint\"]");
    for (var i = 0; i < kids.length && i < 24; i++) els.push(kids[i]);
    for (var j = 0; j < els.length; j++) {
      var e = els[j], has = e.getAttribute("data-noir-surface") === "paint";
      var f = on && e.hasAttribute("data-noir-inline-fill") ? e.style.getPropertyValue("fill").trim() : "";
      var k = on && e.hasAttribute("data-noir-inline-stroke") ? e.style.getPropertyValue("stroke").trim() : "";
      if (f || k) writes.push({ el: e, attr: "data-noir-surface", val: "paint", props: [["--noir-enh-bg", f || null], ["--noir-enh-bd", k || null]] });
      else if (has) writes.push({ el: e, attr: "data-noir-surface", val: null, props: [["--noir-enh-bg", null], ["--noir-enh-bd", null]] });
    }
  }
  // Paints of a <use>'s referenced shapes (same document): [fill, stroke] strings, or null when unknown (external).
  function usePaints(use, ucs) {
    var href = use.getAttribute("href") || use.getAttribute("xlink:href") || "";
    if (href.charAt(0) !== "#") return null;
    var t = null;
    try { var root = use.getRootNode(); t = root.getElementById ? root.getElementById(href.slice(1)) : document.getElementById(href.slice(1)); } catch (_) {}
    if (!t) return null;
    var q = /^(path|circle|rect|polygon|polyline|ellipse|line|text)$/.test(t.localName) ? t : t.querySelector("path, circle, rect, polygon, polyline, ellipse, line, text");
    if (!q) return null;
    var res = function (attr, inh) {
      var v = (q.style && q.style.getPropertyValue(attr)) || q.getAttribute(attr) || (t !== q && ((t.style && t.style.getPropertyValue(attr)) || t.getAttribute(attr))) || "";
      v = v.trim();
      if (!v || v === "inherit") return inh;
      return /^currentcolor$/i.test(v) ? ucs.color : v;
    };
    return [res("fill", ucs.fill), res("stroke", ucs.stroke)];
  }
  // Noir's flip as rendered: `invert(1) hue-rotate(180deg)` in sRGB (the CSS filter matrix; checked against WebKit's
  // paint: #ffdd65 -> rgb(70, 36, 0)). Hue survives, lightness flips.
  function flipRGB(c) {
    var r = 255 - c.r, g = 255 - c.g, b = 255 - c.b, k = function (v) { return Math.max(0, Math.min(255, Math.round(v))); };
    return { r: k(-0.574 * r + 1.43 * g + 0.144 * b), g: k(0.426 * r + 0.43 * g + 0.144 * b), b: k(0.426 * r + 1.43 * g - 0.856 * b), a: c.a };
  }
  // Rendered luminance range of an SVG's painted fills over `under` (inverted when Noir flips it): {lo, hi} or null.
  // Luminance range of an SVG's painted fills. With `tr` (a text box), only what lies under that box counts: up to six
  // probe points in the box are hit-tested against each shape's real geometry (isPointInFill in the shape's user
  // space); a point no shape covers shows the SVG's backdrop (`under`). r11: a decorative watermark whose stripes
  // straddle a masthead link (bounding box over the text, stripes not) was read as the text's backdrop, and the link
  // was darkened onto the dark masthead (1.28:1).
  function svgFill(svg, under, inv, tr) {
    var shapes = svg.querySelectorAll("path, circle, rect, polygon, ellipse"), lo = 1, hi = 0;
    var pts = null, hit = null;
    if (tr && tr.width > 0 && tr.height > 0 && typeof DOMPoint === "function") {
      pts = [];
      for (var py = 0; py < 2; py++) for (var px0 = 0; px0 < 3; px0++) pts.push([tr.left + tr.width * (px0 + 0.5) / 3, tr.top + tr.height * (py + 0.5) / 2]);
      hit = pts.map(function () { return false; });
    }
    for (var i = 0; i < shapes.length && i < 12; i++) {
      var sh = shapes[i];
      if (sh.closest("defs, symbol, mask, clipPath, pattern, marker")) continue;
      var scs = getComputedStyle(sh);
      if (scs.display === "none" || scs.visibility === "hidden") continue;
      var c = parseColor(scs.fill);
      if (!c || c.a < 0.2) continue;
      if (pts) {
        var any = false;
        try {
          var m = sh.getScreenCTM && sh.getScreenCTM(), mi = m && m.inverse();
          if (!mi || typeof sh.isPointInFill !== "function") { pts = null; }
          else for (var q = 0; q < pts.length; q++) {
            var u = new DOMPoint(pts[q][0], pts[q][1]).matrixTransform(mi);
            if (sh.isPointInFill(u)) { any = true; hit[q] = true; }
          }
        } catch (_) { pts = null; }
        if (pts && !any) continue;                     // this shape paints nowhere under the text
      }
      var fo = parseFloat(scs.fillOpacity), op = parseFloat(scs.opacity);
      var pxc = blendOver(inv ? flipRGB(c) : c, c.a * (isNaN(fo) ? 1 : fo) * (isNaN(op) ? 1 : op), under);
      var l = relativeLuminance(pxc); lo = Math.min(lo, l); hi = Math.max(hi, l);
    }
    if (pts && hit.indexOf(false) !== -1 && under) { var lu = relativeLuminance(under); lo = Math.min(lo, lu); hi = Math.max(hi, lu); }
    return hi >= lo ? { lo: lo, hi: hi } : null;
  }
  // r57 — an inline SVG drawn on its own plate (a logo tile, a link icon on a white square) carries its own contrast: the
  // ink was drawn for the plate, not for the page. Core recolours each shape by its own size, which can break that pair
  // (both dark, or both light). Where the author's pair read (3:1) and the shown one does not, the plate takes the dark
  // theme's polarity (a light neutral plate: its lightness flipped, so no white square stays on the dark page; a dark
  // plate: as shown) and each ink paint that no longer reads on it takes its author colour with the lightness flipped
  // (black -> white, navy -> light blue), or the author colour where that reads. A brand-coloured plate (Mailchimp's
  // yellow) gets the author's whole pairing back. Returns the plate colour now shown, or null when nothing was changed.
  var glyphOwned = new WeakSet(), glyphOrig = new WeakMap();
  function glyphPaints(el) {
    if (glyphOwned.has(el) && glyphOrig.has(el)) return glyphOrig.get(el);
    var cs = getComputedStyle(el);
    return { fill: cs.fill, stroke: cs.stroke, sw: parseFloat(cs.strokeWidth) || 0, op: (parseFloat(cs.opacity) || 1), fo: isNaN(parseFloat(cs.fillOpacity)) ? 1 : parseFloat(cs.fillOpacity), so: isNaN(parseFloat(cs.strokeOpacity)) ? 1 : parseFloat(cs.strokeOpacity) };
  }
  function authorPaintOf(el, name, shown) {
    var v = (el.style && el.style.getPropertyValue(name)) || "";
    var c = v && !/var\(/.test(v) ? parseColor(v.trim()) : null;
    if (!c && el.hasAttribute && el.hasAttribute("data-noir-inline-" + name)) c = null;
    if (!c) c = legacyColorAttr(el, name);
    if (!c && el.getAttribute && el.getAttribute(name) === "currentColor") return null;
    return c || shown;
  }
  function plateGlyphs(svg, plate, shapes) {
    var want = new Map();
    var res = null;
    if (plate) {
      // A plate the track rule darkened shows that colour (its write may not be applied yet in this pass).
      var tracked = trackOwned.has(plate.el) && trackCol.has(plate.el);
      var pp = glyphPaints(plate.el), pc = tracked ? trackCol.get(plate.el) : parseColor(pp.fill), pa = authorPaintOf(plate.el, "fill", null);
      if (pc && pa && pc.a >= 0.9) {
        var marks = [], broken = 0, after = false;
        for (var i = 0; i < shapes.length && i < 48; i++) {
          var sh = shapes[i];
          if (sh === plate.el) { after = true; continue; }
          if (!after || sh.localName === "use" || sh.localName === "text") continue;
          if (sh.closest("defs, symbol, mask, clipPath, pattern, marker")) continue;
          var gp = glyphPaints(sh);
          for (var k = 0; k < 2; k++) {
            var shown = k ? gp.stroke : gp.fill;
            if (!shown || shown === "none" || shown.indexOf("url(") !== -1 || (k && gp.sw <= 0)) continue;
            var c = parseColor(shown), al = (k ? gp.so : gp.fo) * gp.op;
            if (!c || c.a * al < 0.2) continue;
            var a = authorPaintOf(sh, k ? "stroke" : "fill", null);
            var m = { el: sh, k: k, c: c, a: a, al: c.a * al };
            marks.push(m);
            if (a && contrastRatio(blendOver(c, m.al, pc), pc) < 3 && contrastRatio(blendOver(a, m.al, pa), pa) >= 3) broken++;
          }
        }
        if (broken) {
          var chroma = Math.max(pa.r, pa.g, pa.b) - Math.min(pa.r, pa.g, pa.b);
          if (chroma > 24) {
            // A brand plate: the author's own pairing.
            if (!tracked) want.set(plate.el, [pa, null]);
            res = tracked ? pc : pa;
            for (var j = 0; j < marks.length; j++) if (marks[j].a) { var w0 = want.get(marks[j].el) || [null, null]; w0[marks[j].k] = marks[j].a; want.set(marks[j].el, w0); }
          } else {
            var P = relativeLuminance(pc) > 0.4 ? liftToward(flipRGB(relativeLuminance(pa) > 0.4 ? pa : pc), 0.035) : pc;
            if (!tracked && rgbStr(P) !== rgbStr(pc)) want.set(plate.el, [P, null]);
            res = P;
            var lightInk = parseColor(themeVars && themeVars.text) || { r: 232, g: 232, b: 232, a: 1 };
            for (var q = 0; q < marks.length; q++) {
              var mk = marks[q];
              if (contrastRatio(blendOver(mk.c, mk.al, P), P) >= 3) continue;
              var cand = mk.a ? flipRGB(mk.a) : flipRGB(mk.c);
              if (contrastRatio(blendOver(cand, mk.al, P), P) < 3) cand = mk.a && contrastRatio(blendOver(mk.a, mk.al, P), P) >= 3 ? mk.a : lightInk;
              var w1 = want.get(mk.el) || [null, null]; w1[mk.k] = cand; want.set(mk.el, w1);
            }
          }
        }
      }
    }
    var had = svg.querySelectorAll('[data-noir-surface="glyph"]');
    for (var h = 0; h < had.length; h++) if (glyphOwned.has(had[h]) && !want.has(had[h])) {
      glyphOwned.delete(had[h]); glyphOrig.delete(had[h]);
      writes.push({ el: had[h], attr: "data-noir-surface", val: null, props: [["--noir-enh-bg", null], ["--noir-enh-bd", null]] });
    }
    want.forEach(function (w, el) {
      var o = glyphPaints(el);
      if (!glyphOwned.has(el)) { glyphOrig.set(el, o); glyphOwned.add(el); }
      var f = w[0] ? rgbStr({ r: w[0].r, g: w[0].g, b: w[0].b, a: 1 }) : o.fill, k = w[1] ? rgbStr({ r: w[1].r, g: w[1].g, b: w[1].b, a: 1 }) : o.stroke;
      writes.push({ el: el, attr: "data-noir-surface", val: "glyph", props: [["--noir-enh-bg", f], ["--noir-enh-bd", k]] });
    });
    return res;
  }
  function selfPlate(svg, shapes, rect) {
    var area = rect.width * rect.height;
    for (var b = 0, seen = 0; b < shapes.length && seen < 3; b++) {
      if (shapes[b].closest("defs, symbol, mask, clipPath, pattern, marker")) continue;
      seen++;
      var bcs = getComputedStyle(shapes[b]);
      if (bcs.display === "none" || bcs.visibility === "hidden") continue;
      var bf = parseColor(bcs.fill);
      var bfo = parseFloat(bcs.fillOpacity), bop = parseFloat(bcs.opacity);
      if (!bf || bf.a * (isNaN(bfo) ? 1 : bfo) * (isNaN(bop) ? 1 : bop) < 0.9) continue;
      var br = shapes[b].getBoundingClientRect();
      var ix = Math.max(0, Math.min(br.right, rect.right) - Math.max(br.left, rect.left)), iy = Math.max(0, Math.min(br.bottom, rect.bottom) - Math.max(br.top, rect.top));
      // A plate carries ink drawn after it; one shape alone (an evenodd mark with holes) IS the ink.
      if (ix * iy >= 0.85 * area && b < shapes.length - 1) return { el: shapes[b], fill: bf };
    }
    return null;
  }
  // Text floor inside a self-backed SVG: labels against the SVG's own plate (author colours from the fill= attributes
  // Core leaves in place).
  function floorSvgText(svg, plate, plateFill, L, skip) {
    var texts = svg.querySelectorAll("text");
    if (!texts.length) return;
    var bg = plate ? blend(plateFill, L.curBase) : L.curBase;
    var aBg = plate ? blend(legacyColorAttr(plate, "fill") || plateFill, L.auth) : L.auth;
    for (var i = 0; i < texts.length && i < 24; i++) {
      var t = texts[i], tcs = getComputedStyle(t), rec = record.get(t);
      if (skip && skip.indexOf(t) !== -1) { if (rec && rec.fg) queueFg(t, null); continue; }
      if (t.closest("defs, symbol, mask, clipPath, pattern, marker")) continue;
      var fg = (rec && rec.fg) ? rec.baseFg : parseColor(tcs.fill);
      if (!fg || fg.a < 0.05) continue;
      var aFg = legacyColorAttr(t, "fill") || fg, aa = aaTarget(tcs);
      var target = Math.max(Math.min(aa, contrastRatio(blendOver(aFg, aFg.a, aBg), aBg)), Math.min(1.5, aa));
      if (contrastRatio(blendOver(fg, fg.a, bg), bg) + 0.02 >= target) { if (rec && rec.fg) queueFg(t, null); continue; }
      var pick = adaptiveContrastColor(fg, fg.a, [bg], target, relativeLuminance(bg) < 0.4);
      queueFg(t, rgbStr({ r: pick.r, g: pick.g, b: pick.b, a: fg.a }), fg);
    }
  }
  // The DOM-ancestry backdrop is exact when an ancestor near the image paints it. When it only comes from the page
  // canvas, a positioned sibling (hero band, slider track, card art) may be what is actually behind the image:
  // confirm with one hit-test at the image centre once it is in the viewport (images just below the fold wait for
  // the verify observer; their pixels are already analysed).
  function paintedBackdrop(el, L, rect) {
    if (!flippedBackdrop(L)) return L;
    var o = L.opaqueEl;
    if (o && o.tagName !== "BODY" && o.tagName !== "HTML") return L;
    // r49: a picture in a fixed layer (a chat button, a floating badge) floats over whatever the page scrolls under it:
    // the stack under it is a passing neighbour, not its backdrop (Student Aid's chat button was inverted over the dark
    // page, then turned back to a white slab once the teal hero scrolled under it, r48 Safari run). Its own layer is.
    if (inFixedLayer(el)) return L;
    var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    if (cx < 0 || cy < 0 || cx >= window.innerWidth || cy >= window.innerHeight) {
      if (verifyIO) { try { verifyIO.observe(el); } catch (_) {} return "defer"; }
      return L;
    }
    var stack = document.elementsFromPoint(cx, cy);
    var i = stack.indexOf(el);
    if (i < 0) return L;
    for (var k = i + 1; k < stack.length; k++) {
      var E = stack[k];
      if (E.tagName === "HTML" || E.tagName === "BODY") break;
      if (E.contains(el)) continue;               // an ancestor: already part of the DOM model
      var EL = layerOf(E);
      if (EL.media === E || (EL.curOwn.a >= 0.995) || (E.tagName === "IMG" || E.tagName === "VIDEO" || E.tagName === "CANVAS")) {
        // A positioned layer paints behind the image: its composite is the real backdrop.
        var isMedia = EL.media === E || E.tagName === "IMG" || E.tagName === "VIDEO" || E.tagName === "CANVAS";
        return { g: L.g, cs: L.cs, opaqueEl: E, cur: EL.cur, curBase: EL.cur, auth: EL.auth, media: isMedia ? E : null, motion: L.motion || EL.motion, curOwn: L.curOwn, authOwn: L.authOwn, unknown: L.unknown };
      }
    }
    return L;
  }
  function inFixedLayer(el) {
    for (var e = el, d = 0; e && e.nodeType === 1 && d < 16 && e !== document.body; e = parentOf(e), d++) {
      var c = layerOf(e).cs;
      if (c && c.position === "fixed") return true;
    }
    return false;
  }
  function chromaOf(c) { var mx = Math.max(c.r, c.g, c.b), mn = Math.min(c.r, c.g, c.b); return (mx - mn) / 255; }

  // =====================================================================================================
  // r55: screen pixels. Safari's macOS App Extension cannot read the pixels of pictures served from another host (a
  // canvas taints), so every r53-r54 pixel rule was dead on the CDN pictures of live sites (Nike, Zillow, Etsy): their
  // verdicts were guesses from markup. Noir asks its own app for what is on screen instead: the extension takes a
  // screenshot of the visible part of the page (SFSafariPage, or the Web Extension's tabs.captureVisibleTab), crops the
  // boxes asked for and sends back small RGBA blocks to this page only. Nothing is fetched and nothing leaves the device.
  //   pictures  read twice, over two known grounds Noir sets under the picture for a frame (black, then dark grey), which
  //             gives each pixel's colour AND its transparency, so the picture is judged exactly like a readable one.
  //   copy      copy over pictures (and over grounds the page draws with pseudo boxes Noir cannot see) is checked against
  //             the ground actually shown around its glyphs; copy that does not read there gets a colour that does.
  // =====================================================================================================
  var SCR = { seq: 0, busy: false, hooked: false, waits: new Map(), pics: [], copy: [], timer: 0, off: false, fails: 0, last: 0, styledN: 0 };
  var screenPix = new WeakMap(), screenBySrc = new Map(), screenTried = new WeakMap(), screenCopy = new WeakMap(), screenSkip = new WeakMap(), screenGlyphPassed = [];
  // Verdicts a picture can be read under: shown as drawn (an outline is switched off for the read's frames), or dimmed by
  // brightness alone (the read keeps the dim and divides it out, so a dimmed photo does not flash bright).
  var SCR_READABLE = /^(none|outline|unread-mark|dim|dim-rim)$/, SCR_DIM = 0.84, SCR_NOISE = 3;
  var SCR_BG_A = 0, SCR_BG_B = 40;
  var SCR_GLYPH_READABLE = /^(keep|invert)$/;   // a CSS picture box (r56): Noir's own invert is switched off for the read's frames   // the two grounds a picture is read over (grey levels; the second barely shows on the dark page)
  function screenBackend() {
    try { if (window !== window.top) return null; } catch (_) { return null; }
    if (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.sendMessage === "function" && chrome.runtime.id) return "webext";
    if (hasSafariAppExt() && safari.self && typeof safari.self.addEventListener === "function") return "appext";
    return null;
  }
  function screenOn() { return !SCR.off && !!themeVars && !themeVars.isLightTheme && !!screenBackend() && document.visibilityState !== "hidden"; }
  function b64Bytes(s) {
    try { var bin = atob(s), n = bin.length, out = new Uint8ClampedArray(n); for (var i = 0; i < n; i++) out[i] = bin.charCodeAt(i); return out; } catch (_) { return null; }
  }
  // One capture: rects are [x, y, w, h, tw, th] in viewport CSS pixels; done(blocks | null), each block { w, h, data }.
  function screenGrab(rects, done) {
    var be = screenBackend();
    if (!be || !rects.length) { done(null); return; }
    var id = "noirScr." + (++SCR.seq) + "." + Date.now().toString(36), fin = false;
    var vw = window.innerWidth || document.documentElement.clientWidth || 0, vh = window.innerHeight || document.documentElement.clientHeight || 0;
    function finish(resp) {
      if (fin) return; fin = true; SCR.waits.delete(id);
      if (!resp || !resp.ok || !Array.isArray(resp.blocks)) { if (++SCR.fails >= 3) SCR.off = true; done(null); return; }
      SCR.fails = 0;
      var out = [];
      for (var i = 0; i < rects.length; i++) {
        var b = resp.blocks[i], d = typeof b === "string" ? b64Bytes(b) : null, tw = rects[i][4], th = rects[i][5];
        out.push(d && d.length === tw * th * 4 ? { w: tw, h: th, data: d } : null);
      }
      done(out);
    }
    setTimeout(function () { finish(null); }, 3000);
    try {
      if (be === "webext") {
        chrome.runtime.sendMessage({ destination: "noirScreen", type: "noirScreenCapture", payload: { rects: rects, vw: vw, vh: vh } }, function (resp) { void (chrome.runtime && chrome.runtime.lastError); finish(resp); });
        return;
      }
      if (!SCR.hooked) {
        SCR.hooked = true;
        safari.self.addEventListener("message", function (ev) {
          try { if (ev && ev.name === "noirScreenReply" && ev.message && SCR.waits.has(ev.message.callbackID)) SCR.waits.get(ev.message.callbackID)(ev.message); } catch (_) {}
        });
      }
      SCR.waits.set(id, finish);
      safari.extension.dispatchMessage("noirScreenCapture", { callbackID: id, rects: rects, vw: vw, vh: vh });
    } catch (_) { finish(null); }
  }
  // The size a box is read at: at most mw x mh, the box's own aspect (pictures: the pixel sampler's 64 x 32).
  function screenSize(w, h, mw, mh) { var s = Math.min(mw / w, mh / h, 1); return [Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]; }
  // r56: a picture is read at exactly the size the page's own sampler reads a readable file at (64 x 32, its aspect), and
  // point-sampled like it, so both paths give the classifier the same evidence (its thresholds are tuned on that sampler).
  function screenPicSize(w, h) { return screenSize(w, h, 64, 32); }
  function contentBox(el, cs) {
    var r = el.getBoundingClientRect();
    if (!cs) return r;
    var l = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.paddingLeft) || 0), t = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.paddingTop) || 0);
    var rr = (parseFloat(cs.borderRightWidth) || 0) + (parseFloat(cs.paddingRight) || 0), b = (parseFloat(cs.borderBottomWidth) || 0) + (parseFloat(cs.paddingBottom) || 0);
    return { left: r.left + l, top: r.top + t, width: Math.max(0, r.width - l - rr), height: Math.max(0, r.height - t - b), right: r.right - rr, bottom: r.bottom - b };
  }
  // The part of a box that is on screen, or null when too little of it is.
  function screenPart(r, minShare) {
    var vw = window.innerWidth || 0, vh = window.innerHeight || 0;
    var x0 = Math.max(0, r.left), y0 = Math.max(0, r.top), x1 = Math.min(vw, r.left + r.width), y1 = Math.min(vh, r.top + r.height);
    if (x1 - x0 < 12 || y1 - y0 < 8) return null;
    if ((x1 - x0) * (y1 - y0) < minShare * r.width * r.height) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  // r63 — a band across the page (at least half the viewport wide) is read on its visible part when most of it is off
  // screen or under a sticky header: such a band sits right under the header as the page scrolls, and never had half its
  // area in view (Nike's white band under the menu stayed white until a later scroll, r62 run). The part read spans the
  // band's whole width and starts below whatever is laid over its top; it must be at least 24 px and a fifth of its height.
  function screenBandPart(el, cb) {
    var vw = window.innerWidth || 0, vh = window.innerHeight || 0;
    if (!(cb.width >= 0.5 * vw)) return null;
    var x0 = Math.max(0, cb.left), x1 = Math.min(vw, cb.left + cb.width), y0 = Math.max(0, cb.top), y1 = Math.min(vh, cb.top + cb.height);
    if (x1 - x0 < 0.9 * cb.width || y1 - y0 < 24) return null;
    function hits(y) {
      var xs = [x0 + 0.25 * (x1 - x0), x0 + 0.5 * (x1 - x0), x0 + 0.75 * (x1 - x0)];
      for (var i = 0; i < xs.length; i++) {
        var st = hitStackOf(el, xs[i], y), ok = false;
        for (var j = 0; j < st.length && j < 12; j++) {
          var E = st[j];
          if (E === el) { ok = true; break; }
          var EL = layerOf(E);
          if (/^(IMG|VIDEO|CANVAS|PICTURE|IFRAME|svg|SVG)$/.test(E.tagName) || EL.curOwn.a >= 0.5 || (EL.cs && hasUrlImage(EL.cs.backgroundImage))) break;
        }
        if (!ok) return false;
      }
      return true;
    }
    var pe0 = el.style.getPropertyValue("pointer-events"), pp0 = el.style.getPropertyPriority("pointer-events");
    el.style.setProperty("pointer-events", "auto", "important");
    try {
      while (y0 < y1 - 24 && !hits(y0 + 2)) y0 += 6;
      while (y1 > y0 + 24 && !hits(y1 - 2)) y1 -= 6;
    } finally { if (pe0) el.style.setProperty("pointer-events", pe0, pp0); else el.style.removeProperty("pointer-events"); }
    if (y1 - y0 < Math.max(24, 0.2 * cb.height)) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, band: true };
  }
  // Nothing opaque is laid over the picture where it is read (a sticky header, a modal): its pixels would be read as the
  // picture's. Copy laid over the picture is allowed (its glyphs are a small share).
  function screenClear(img, p) {
    if (!document.elementsFromPoint) return true;
    // r56: pictures the page keeps out of hit testing (pointer-events: none: card art under a stretched link) were never in
    // the hit stack, so they were never read (r55 run). For the test only, the picture takes hits again.
    var pe0 = img.style.getPropertyValue("pointer-events"), pp0 = img.style.getPropertyPriority("pointer-events");
    img.style.setProperty("pointer-events", "auto", "important");
    try { return screenClearHits(img, p); } finally { if (pe0) img.style.setProperty("pointer-events", pe0, pp0); else img.style.removeProperty("pointer-events"); }
  }
  function screenClearHits(img, p) {
    var pts = [[0.5, 0.5], [0.2, 0.25], [0.8, 0.25], [0.2, 0.75], [0.8, 0.75]], ok = 0;
    for (var i = 0; i < pts.length; i++) {
      var st = hitStackOf(img, p.x + p.w * pts[i][0], p.y + p.h * pts[i][1]), good = false;
      for (var j = 0; j < st.length && j < 16; j++) {
        var E = st[j];
        if (E === img) { good = true; break; }
        if (/^(IMG|VIDEO|CANVAS|PICTURE|IFRAME|svg|SVG)$/.test(E.tagName)) break;
        var EL = layerOf(E);
        if (EL.curOwn.a >= 0.5 || (EL.cs && hasUrlImage(EL.cs.backgroundImage))) break;
      }
      if (good) ok++;
    }
    return ok >= 3;
  }
  // r59: how far a box paints past its own edges: its shadows (offset + blur + spread) and, for copy, its text stroke.
  // A read masks that reach too: a title's halo or outline laid over a light photo is not the photo's ink.
  function shadowReach(sh) {
    if (!sh || sh === "none") return 0;
    var s = String(sh), m = 0;
    for (var k = 0; k < 4 && /\([^()]*\)/.test(s); k++) s = s.replace(/\([^()]*\)/g, "");
    var parts = s.split(",");
    for (var i = 0; i < parts.length; i++) {
      if (/\binset\b/.test(parts[i])) continue;
      var n = (parts[i].match(/-?[\d.]+px/g) || []).map(function (v) { return parseFloat(v) || 0; });
      if (n.length < 2) continue;
      m = Math.max(m, Math.max(Math.abs(n[0]), Math.abs(n[1])) + Math.max(0, n[2] || 0) + Math.max(0, n[3] || 0));
    }
    return Math.min(m, 48);
  }
  function textReach(cs) {
    if (!cs) return 1;
    return 1 + shadowReach(cs.textShadow) + (parseFloat(cs.webkitTextStrokeWidth) || 0);
  }
  // r59: copy in the picture's container that paints over the picture where it is read, whatever its place in the markup.
  // r56-r58 found copy over a picture only through a coarse grid of hit tests and copy that FOLLOWS the picture in the
  // markup; a card title written before its background picture and raised over it by z-index (the r48 card, Stripe's
  // cards) fell between the grid's rows, and its glyphs (with a halo or outline: dark) were read as the photo's own dark
  // ink, so the light photo was judged flat line art and inverted (the r58 Mac run's r48 card). Copy the hit test shows
  // under the picture is left out; copy the hit test cannot see (pointer-events: none) is masked: a few masked pixels
  // cost the read nothing, a title read as ink costs the verdict.
  function overlayCopy(img, p) {
    var out = [], cr = img.getBoundingClientRect(), host = mediaHost(img, cr);
    if (!host) return out;
    var all = host.querySelectorAll("*");
    for (var q = 0; q < all.length && q < 400 && out.length < 24; q++) {
      var T = all[q];
      if (T === img || composedContains(img, T) || composedContains(T, img) || !hasDirectText(T)) continue;
      var tcs = layerOf(T).cs;
      if (!tcs || tcs.visibility !== "visible" || tcs.display === "none" || parseFloat(tcs.opacity) === 0) continue;
      var tb = textRect(T);
      if (!(tb.width >= 1 && tb.height >= 1) || tb.right <= p.x || tb.left >= p.x + p.w || tb.bottom <= p.y || tb.top >= p.y + p.h) continue;
      var cx = Math.max(p.x + 0.5, Math.min(p.x + p.w - 0.5, tb.left + tb.width / 2)), cy = Math.max(p.y + 0.5, Math.min(p.y + p.h - 0.5, tb.top + tb.height / 2));
      var st = hitStackOf(img, cx, cy), iT = -1, iM = -1;
      for (var j = 0; j < st.length && j < 24; j++) {
        if (iM < 0 && st[j] === img) iM = j;
        if (iT < 0 && (st[j] === T || composedContains(T, st[j]))) iT = j;
      }
      if (iM >= 0 && iT > iM) continue;   // painted under the picture
      out.push({ r: tb, pad: textReach(tcs) });
    }
    return out;
  }
  // r65: while the masks are found, every box in the picture's tree takes hit tests. A page that draws a whole card in a
  // layer hit testing skips (Stripe's bento cards: pointer-events: none on the card, its background picture and the
  // product graphic laid over it) gave the grid nothing over the picture, so the read took the graphic's dark dashboard
  // for the picture's own pixels, found no light ground and kept the card as drawn: a white box (r64 Gemini run). A
  // constructed sheet is adopted for the synchronous grid and dropped after it: no element is written, nothing paints.
  function hitAllOn(el) {
    var tgt = null, sh = null;
    try {
      var root = el.getRootNode ? el.getRootNode() : document;
      tgt = root && root.adoptedStyleSheets !== undefined ? root : document;
      if (typeof CSSStyleSheet !== "function" || !tgt.adoptedStyleSheets) return function () {};
      sh = new CSSStyleSheet(); sh.replaceSync("* { pointer-events: auto !important; }");
      tgt.adoptedStyleSheets = tgt.adoptedStyleSheets.concat([sh]);
    } catch (_) { return function () {}; }
    return function () { try { tgt.adoptedStyleSheets = tgt.adoptedStyleSheets.filter(function (x) { return x !== sh; }); } catch (_) {} };
  }
  // r56: what the page lays over a picture (its copy, a graphic, a badge) is on screen too, and a read would count it as the
  // picture's own pixels (the r48 card's UI graphic made its light photo read as a shaded object). Those boxes are found
  // with a grid of hit tests and the copy's own text boxes, and their pixels are filled from the picture around them.
  // r59: the grid follows the picture's size (a row at least every 24 px, a column every 32 px), every mask reaches as far
  // as its box paints (shadows, text halos and strokes), and copy over the picture is found in its container as well.
  function screenMasks(img, p) {
    var out = [], seen = [];
    function add(r, pad) {
      pad = pad || 0;
      var x0 = Math.max(p.x, r.left - pad), y0 = Math.max(p.y, r.top - pad), x1 = Math.min(p.x + p.w, r.right + pad), y1 = Math.min(p.y + p.h, r.bottom + pad);
      if (x1 - x0 >= 1 && y1 - y0 >= 1) out.push([x0, y0, x1, y1]);
    }
    var cols = Math.max(8, Math.min(24, Math.ceil(p.w / 32))), rows = Math.max(4, Math.min(16, Math.ceil(p.h / 24)));
    var pe0 = img.style.getPropertyValue("pointer-events"), pp0 = img.style.getPropertyPriority("pointer-events");
    img.style.setProperty("pointer-events", "auto", "important");
    var hitOff = hitAllOn(img);
    try {
      for (var gy = 0; gy < rows; gy++) for (var gx = 0; gx < cols; gx++) {
        var st = hitStackOf(img, p.x + p.w * (gx + 0.5) / cols, p.y + p.h * (gy + 0.5) / rows);
        for (var j = 0; j < st.length && j < 16; j++) {
          var E = st[j];
          if (E === img) break;
          if (seen.indexOf(E) !== -1 || composedContains(E, img)) continue;
          seen.push(E);
          var EL = layerOf(E), ecs = EL.cs;
          if (!ecs || ecs.visibility !== "visible" || parseFloat(ecs.opacity) < 0.05) continue;
          if (hasDirectText(E)) add(textRect(E), textReach(ecs));
          if (EL.curOwn.a >= 0.05 || hasUrlImage(ecs.backgroundImage) || /gradient\(/.test(ecs.backgroundImage || "") || /^(IMG|VIDEO|CANVAS|svg|SVG|PICTURE|IFRAME|INPUT|BUTTON|SELECT|TEXTAREA)$/.test(E.tagName)) add(E.getBoundingClientRect(), 1 + shadowReach(ecs.boxShadow));
        }
      }
      var oc = overlayCopy(img, p);
      for (var o = 0; o < oc.length; o++) add(oc[o].r, oc[o].pad);
    } catch (_) {} finally { hitOff(); if (pe0) img.style.setProperty("pointer-events", pe0, pp0); else img.style.removeProperty("pointer-events"); }
    try { var co = copyOver(img, img.getBoundingClientRect()); for (var c = 0; c < co.length; c++) add(textRect(co[c]), textReach(layerOf(co[c]).cs)); } catch (_) {}
    return out;
  }
  // Fill the masked pixels of an unmixed read from the nearest unmasked pixel in the same row (else the column, else the
  // mean). False when too little of the picture was seen for its pixels to stand for it.
  function screenFill(px, p, masks) {
    if (!masks || !masks.length) return true;
    var w = px.w, h = px.h, d = px.data, m = new Uint8Array(w * h), n = 0;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var vx = p.x + (x + 0.5) * p.w / w, vy = p.y + (y + 0.5) * p.h / h;
      for (var k = 0; k < masks.length; k++) { var q = masks[k]; if (vx >= q[0] && vx < q[2] && vy >= q[1] && vy < q[3]) { m[y * w + x] = 1; n++; break; } }
    }
    if (!n) return true;
    if (n > 0.6 * w * h) return false;
    var mean = [0, 0, 0, 0], cnt = 0;
    for (var i = 0; i < w * h; i++) if (!m[i]) { mean[0] += d[i * 4]; mean[1] += d[i * 4 + 1]; mean[2] += d[i * 4 + 2]; mean[3] += d[i * 4 + 3]; cnt++; }
    for (var c = 0; c < 4; c++) mean[c] = cnt ? mean[c] / cnt : 0;
    for (var y2 = 0; y2 < h; y2++) for (var x2 = 0; x2 < w; x2++) {
      var o = y2 * w + x2;
      if (!m[o]) continue;
      var src = -1;
      for (var dd = 1; dd < Math.max(w, h) && src < 0; dd++) {
        if (x2 - dd >= 0 && !m[o - dd]) src = o - dd; else if (x2 + dd < w && !m[o + dd]) src = o + dd;
        else if (y2 - dd >= 0 && !m[o - dd * w]) src = o - dd * w; else if (y2 + dd < h && !m[o + dd * w]) src = o + dd * w;
      }
      for (var c2 = 0; c2 < 4; c2++) d[o * 4 + c2] = src >= 0 ? d[src * 4 + c2] : mean[c2];
    }
    px.masked = +(n / (w * h)).toFixed(3);
    return true;
  }
  function screenStyle(el, v, k, glyph) {
    // r59: "transition" too: a page (or Noir's own sheet) that transitions filter, opacity or background-colour animated the
    // read's grounds and forced styles between grabs, so an opaque JPEG unmixed as see-through glass (Nike's band, r58 run).
    var props = ["filter", "background-color", "background-image", "opacity", "box-shadow", "mix-blend-mode", "transition"];
    if (v === null) { var saved = el.__noirScrSaved; el.__noirScrSaved = null; if (!saved) return; SCR.styledN = Math.max(0, (SCR.styledN || 0) - 1); if (el.__noirScrTag) { el.__noirScrTag = false; if (el.getAttribute("data-noir-timg") === "keep") el.removeAttribute("data-noir-timg"); } for (var i = 0; i < props.length; i++) { if (saved[i][0]) el.style.setProperty(props[i], saved[i][0], saved[i][1]); else el.style.removeProperty(props[i]); } return; }
    // r58: while its grounds are on, the box carries Noir's inert "keep" tag, which Core's inline-style manager skips:
    // otherwise Core took the read's grounds for the author's own inline colours and kept a black copy of them after the
    // read (a CSS-picture icon was then judged a black box, and its own verdict never came).
    if (!el.__noirScrSaved) { SCR.styledN = (SCR.styledN || 0) + 1; if (!el.hasAttribute("data-noir-timg")) { el.__noirScrTag = true; el.setAttribute("data-noir-timg", "keep"); } }
    if (!el.__noirScrSaved) el.__noirScrSaved = props.map(function (p) { return [el.style.getPropertyValue(p), el.style.getPropertyPriority(p)]; });
    el.style.setProperty("filter", k && k < 1 ? "brightness(" + k + ")" : "none", "important");
    el.style.setProperty("background-color", "rgb(" + v + ", " + v + ", " + v + ")", "important");
    if (!glyph) el.style.setProperty("background-image", "none", "important");
    el.style.setProperty("opacity", "1", "important");
    el.style.setProperty("box-shadow", "none", "important");
    el.style.setProperty("mix-blend-mode", "normal", "important");
    el.style.setProperty("transition", "none", "important");
  }
  // A picture whose pixels this world cannot read is queued to be read from the screen (once per file per element).
  // True while a read is queued for it. `force`: queued again after a scroll even if it was passed over before.
  function screenQueuePic(img, src, force, glyph) {
    if (!screenOn() || !src || /^data:/i.test(src) || screenTried.get(img) === src) return false;
    if (SCR.pics.some(function (q) { return q.el === img; })) return true;
    var guessed = screenSkip.get(img) === src;
    if (!force && guessed) return false;
    // r63: a full queue passes the picture over like a read that could not be taken (its verdict now is a guess), and keeps
    // it for when the queue drains. r62 dropped it with no mark: the guessed verdict was taken for a read one, so no later
    // scroll read it (Target's footer skyline, loaded with a row of carousel tiles, stayed a white box, r62 run).
    if (SCR.pics.length >= 24) { screenOverflowAdd(img, src, glyph); return false; }
    // r57: a verdict given without a read (the picture was passed over: off screen, covered) is a guess, and a guess is
    // read when the picture comes on screen, whatever treatment it got. r56 refused a read under any tile, so a picture
    // passed over once kept its guessed tile for good (Target's "Store Events" picture, last in a sideways-scrolling row).
    var at = img.getAttribute("data-noir-timg");
    if (at && !guessed && !(glyph ? SCR_GLYPH_READABLE : SCR_READABLE).test(at)) return false;   // shown through a treatment a read would switch off
    screenSkip.delete(img);
    SCR.pics.push({ el: img, src: src, glyph: !!glyph, guess: guessed });
    screenSoon();
    return true;
  }
  // On screen now, enough of it to be read: its verdict waits for the read (a guess first would be shown, then changed).
  function screenVisibleNow(img) {
    var r = img.getBoundingClientRect();
    return !!screenPart({ left: r.left, top: r.top, width: r.width, height: r.height }, 0.5);
  }
  function screenSoon() { if (!SCR.timer) SCR.timer = setTimeout(screenRun, 260); }
  var screenOverflow = [];
  function screenOverflowAdd(el, src, glyph) {
    if (screenTried.get(el) === src) return;
    screenSkip.set(el, src);
    for (var i = 0; i < screenOverflow.length; i++) if (screenOverflow[i].el === el) { screenOverflow[i].src = src; return; }
    if (screenOverflow.length >= 200) screenOverflow.shift();
    screenOverflow.push({ el: el, src: src, glyph: !!glyph });
  }
  // Once the queue has room: the pictures it had no room for that are on screen now are read; those off screen wait for
  // the read a scroll brings (document.images for <img>, the passed-over list for CSS picture boxes).
  function screenOverflowDrain() {
    if (!screenOverflow.length) return false;
    var vh = window.innerHeight || 0, vw = window.innerWidth || 0, any = false, keep = [];
    for (var i = 0; i < screenOverflow.length; i++) {
      var o = screenOverflow[i], el = o.el;
      if (!el.isConnected || screenSkip.get(el) !== o.src || screenTried.get(el) === o.src) continue;
      if (SCR.pics.length >= 24) { keep.push(o); continue; }
      var r = el.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw || r.width < 4 || r.height < 4) {
        if (o.glyph && screenGlyphPassed.indexOf(el) === -1) { if (screenGlyphPassed.length >= 200) screenGlyphPassed.shift(); screenGlyphPassed.push(el); }
        continue;
      }
      if (screenQueuePic(el, o.src, true, o.glyph)) any = true;
    }
    screenOverflow = keep;
    return any;
  }
  // r58: a picture is painted once its file has arrived and decoded. Until then it waits off the queue and comes back
  // when it loads (or after a short wait for a decode that has no event).
  function screenPicPainted(el, q) {
    if (el.localName !== "img" && el.localName !== "input") return true;
    if (el.complete && el.naturalWidth > 0 && (el.__noirDecoded || typeof el.decode !== "function")) return true;
    var again = function () { if (el.isConnected && active) screenQueuePic(el, q.src, true, false); };   // still a guess: read whatever it shows
    if (!el.__noirScrWait) {
      el.__noirScrWait = true;
      // r59: never waits on an event alone: a decode that never settles (an SVG file, a picture whose load fired before
      // the listener) left the picture a guess for good (r53's cross-origin wordmark: outlined in one Mac run, inverted
      // in the next). After 1.5 s it is read as it shows.
      var fired = false, done = function () { if (fired) return; fired = true; el.__noirScrWait = false; again(); };
      el.__noirScrWaitN = (el.__noirScrWaitN || 0) + 1;
      if (el.__noirScrWaitN <= 6) setTimeout(function () { if (!fired) { el.__noirDecoded = true; done(); } }, 1500);
      if (el.complete && el.naturalWidth > 0) el.decode().then(function () { el.__noirDecoded = true; done(); }, function () { el.__noirDecoded = true; done(); });
      else { el.addEventListener("load", function () { el.decode ? el.decode().then(function () { el.__noirDecoded = true; done(); }, function () { el.__noirDecoded = true; done(); }) : done(); }, { once: true }); el.addEventListener("error", function () { el.__noirScrWait = false; }, { once: true }); }
    }
    return false;
  }
  // r58: the pictures under a line of copy (what elementsFromPoint stacks below its middle): img, video, canvas and boxes
  // with a background url(). A copy read is taken only once these have painted, and it holds only while they show the
  // same file under the same treatment.
  // r65: copy that hit testing skips (pointer-events: none, Stripe's bento card titles over their background pictures)
  // found no picture under it, so its screen read never knew the picture was darkened afterwards and kept the dark ink it
  // chose for the picture as drawn. Its stack is taken with every box hit-testable (once a second per line of copy).
  var hitAllMedia = new WeakMap();
  function copyMediaUnder(T) {
    var out = [];
    try {
      var tr = textRect(T), root = T.getRootNode && T.getRootNode();
      if (!(tr.width > 0)) return out;
      var cx = tr.left + tr.width / 2, cy = tr.top + tr.height / 2;
      var st = (root && root.elementsFromPoint ? root.elementsFromPoint(cx, cy) : document.elementsFromPoint(cx, cy)) || [];
      if (st.indexOf(T) < 0 && !st.some(function (x) { return T.contains(x); })) {
        var hc = hitAllMedia.get(T), now = Date.now();
        if (hc && now - hc.t < 1000 && hc.x === cx && hc.y === cy) st = hc.st;
        else {
          var off = hitAllOn(T);
          try { st = (root && root.elementsFromPoint ? root.elementsFromPoint(cx, cy) : document.elementsFromPoint(cx, cy)) || []; } finally { off(); }
          hitAllMedia.set(T, { t: now, x: cx, y: cy, st: st });
        }
      }
      for (var i = 0; i < st.length && out.length < 4; i++) {
        var e = st[i], ln = e.localName;
        if (e === document.documentElement || e === document.body) break;
        if (ln === "img" || ln === "video" || ln === "canvas" || ln === "input") { out.push(e); continue; }
        var cs = layerOf(e).cs;
        if (cs && cs.backgroundImage && cs.backgroundImage.indexOf("url(") !== -1) out.push(e);
      }
    } catch (_) {}
    return out;
  }
  function mediaPainted(e) {
    var ln = e.localName;
    if (ln === "img" || ln === "input") return !!(e.complete && e.naturalWidth > 0);
    if (ln === "video") return e.readyState >= 2;
    if (ln === "canvas") return true;
    var u = glyphUrl((layerOf(e).cs || {}).backgroundImage || "");
    if (!u) return true;
    var b = bgImage(u, null, null);
    return b !== "defer";
  }
  function nextFrames(n, f) { var k = 0; (function step() { if (++k > n) { f(); return; } requestAnimationFrame(step); })(); }
  function screenRun() {
    SCR.timer = 0;
    if (SCR.busy) { screenSoon(); return; }
    if (!screenOn()) {
      // No reads now (a light theme, a hidden tab, no extension answer): what waited for one is planned without it.
      for (var i = 0; i < SCR.pics.length; i++) { screenTried.set(SCR.pics[i].el, SCR.pics[i].src); imageJobs.push({ el: SCR.pics[i].el }); }
      SCR.pics.length = 0; SCR.copy.length = 0; if (active) schedule(); return;
    }
    if (scrollBusy()) { screenSoon(); return; }
    // r58: pictures and copy take turns. Copy waited for every picture read before (three grabs each since r58), so on a
    // page whose pictures arrive late the copy over a hero stayed unread for seconds; a copy read taken over a guessed
    // picture is checked against the picture's later state (its signature) and read again when that changes.
    if (SCR.pics.length && SCR.copy.length) { SCR.turn = !SCR.turn; if (SCR.turn) screenRunCopy(); else screenRunPics(); }
    else if (SCR.pics.length) screenRunPics(); else if (SCR.copy.length) screenRunCopy();
  }
  // r59: once the queues are empty, copy on screen that has never been read is queued (a footer of 70 lines over its
  // background picture filled the 40-line copy queue; the lines past it, CVS's right column, were dropped and were only
  // queued again after another scroll, so they kept the author's near-black on the black page, r58 run).
  function screenDone() {
    SCR.busy = false; SCR.last = Date.now();
    if (SCR.pics.length || SCR.copy.length) { screenSoon(); return; }
    if (screenOverflowDrain()) { screenSoon(); return; }
    if (Date.now() - (SCR.lastSweep || 0) < 1200) return;
    SCR.lastSweep = Date.now();
    var vh = window.innerHeight || 0, any = false;
    screenCands = screenCands.filter(function (T) { return T.isConnected; });
    for (var j = 0; j < screenCands.length && SCR.copy.length < 240; j++) {
      var T = screenCands[j];
      if (screenCopy.has(T) || (copyNullTries.get(T) || 0) > 3 || (copySweepTries.get(T) || 0) >= 4) continue;
      var tr = textRect(T);
      if (tr.bottom > 0 && tr.top < vh && tr.width >= 1) { copySweepTries.set(T, (copySweepTries.get(T) || 0) + 1); screenNoteCopy(T); any = true; }
    }
    if (!any && !SCR.copy.length && screenFinalGlare(vh, window.innerWidth || 0)) return;   // r60: light panels first, then the copy on them
    if (!any && !SCR.copy.length && screenFinalSweep(vh, window.innerWidth || 0)) any = true;
    if (any && SCR.copy.length) screenSoon();
  }
  // r60 — the final check. Once nothing else waits, every line of copy on screen is read off the screen, once per place
  // it is scrolled to. The page model (Core's colours, Noir's floor, the media model) judges copy against the ground it
  // THINKS is behind it; the screen shows the ground that IS there. Where the two grounds agree the model's colour stands
  // (the read only confirms it); where they differ (a box laid over the copy from elsewhere in the page, a gradient, a
  // picture the model did not see) the copy is brought to the floor on the ground the screen showed, and the colour owner
  // keeps that fix until the ground changes. Copy covered by something on top (a dialog's dimmer) is left as drawn.
  var finalOnly = new WeakSet(), finalKey = "", finalDbg = { sweeps: 0, samekey: 0, had: 0, off: 0, size: 0, covered: 0, filt: 0, q: 0 };
  function filteredAncestor(e) {
    for (var a = e, d = 0; a && a.nodeType === 1 && d < 16; a = parentOf(a), d++) {
      var cs = layerOf(a).cs;
      if (cs && ((cs.filter && cs.filter !== "none") || (cs.mixBlendMode && cs.mixBlendMode !== "normal"))) return true;
    }
    return false;
  }
  // Something that paints (a background, a picture, a drawing) lies over the copy at its centre: a dialog's dimmer, a
  // badge. A transparent box on top (a link stretched over a whole card) hides nothing.
  function coveredBy(x, y, e) {
    // Copy that takes no pointer hits (pointer-events: none, common on text laid over a card's picture) never shows in the
    // hit stack: nothing can be said about what lies over it, so it is read like any copy.
    var ecs = layerOf(e).cs;
    if (ecs && ecs.pointerEvents === "none") return false;
    var st = null;
    try { st = document.elementsFromPoint(x, y); } catch (_) { return false; }
    if (!st || !st.length) return true;
    for (var i = 0; i < st.length && i < 30; i++) {
      var a = st[i];
      if (a === e || e.contains(a) || a.contains(e)) return false;      // reached the copy: nothing above it painted
      if (/^(IMG|VIDEO|CANVAS|PICTURE|svg|SVG|path|use|INPUT|IFRAME|SELECT|TEXTAREA)$/.test(a.tagName)) return true;
      var cs = layerOf(a).cs, bc = cs ? parseColor(cs.backgroundColor) : null;
      if ((bc && bc.a >= 0.3) || (cs && cs.backgroundImage && cs.backgroundImage !== "none") || (cs && cs.backdropFilter && cs.backdropFilter !== "none")) return true;
    }
    return true;
  }
  // r60 — light boxes no element owns. A box whose ::before or ::after paints a light panel (a raster, a gradient, a
  // colour) shows a glaring box on the dark page, and the page model never sees it: it walks elements, not their pseudo
  // layers. The final check looks at the screen: one coarse read of the viewport, the flat light regions in it large
  // enough to read as a box; at each region's centre, the box under the point whose pseudo layer paints it. That layer is
  // darkened like a backdrop. Pictures keep their own rules (an <img>, a video, a canvas, a box's own background picture
  // stop the search), and a region that is not flat (a photo) is never taken. Copy fixed on that ground is read again.
  var scrClaims = [], glareKey = "", finalDimmed = 0;
  function pseudoPanel(el, which) {
    var ps = null;
    try { ps = getComputedStyle(el, which); } catch (_) { return false; }
    if (!ps || !ps.content || ps.content === "none" || ps.content === "normal") return false;
    if (ps.position !== "absolute" && ps.position !== "fixed") return false;
    if (ps.filter && ps.filter !== "none") return false;
    var bc = parseColor(ps.backgroundColor), bi = ps.backgroundImage && ps.backgroundImage !== "none";
    return !!(bi || (bc && bc.a >= 0.5 && relativeLuminance(bc) >= 0.4));
  }
  function screenFinalGlare(vh, vw) {
    if (!vh || !vw || SCR.busy) return false;
    var key = Math.round((window.scrollY || 0) / 40) + ":" + Math.round((window.scrollX || 0) / 40) + ":" + gen;
    if (key === glareKey) return false;
    glareKey = key;
    var tw = 96, th = Math.max(8, Math.min(160, Math.round(96 * vh / vw)));
    SCR.busy = true;
    screenGrab([[0, 0, vw, vh, tw, th]], function (A) {
      SCR.busy = false;
      var B = A && A[0], dimmed = 0;
      if (B && active) {
        var cw = vw / tw, ch = vh / th, L = new Float32Array(tw * th), d = B.data;
        for (var i = 0; i < tw * th; i++) L[i] = 0.2126 * srgbToLinear(d[i * 4] / 255) + 0.7152 * srgbToLinear(d[i * 4 + 1] / 255) + 0.0722 * srgbToLinear(d[i * 4 + 2] / 255);
        var seen = new Uint8Array(tw * th);
        for (var s0 = 0; s0 < tw * th; s0++) {
          if (seen[s0] || L[s0] < 0.5) continue;
          var st = [s0], cells = [], x0 = tw, x1 = 0, y0 = th, y1 = 0; seen[s0] = 1;
          while (st.length) {
            var c = st.pop(), cx = c % tw, cy = (c / tw) | 0; cells.push(c);
            if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
            var nb = [cx > 0 ? c - 1 : -1, cx < tw - 1 ? c + 1 : -1, cy > 0 ? c - tw : -1, cy < th - 1 ? c + tw : -1];
            for (var k = 0; k < 4; k++) { var q = nb[k]; if (q >= 0 && !seen[q] && L[q] >= 0.5) { seen[q] = 1; st.push(q); } }
          }
          var bw = (x1 - x0 + 1) * cw, bh = (y1 - y0 + 1) * ch;
          if (bw < 160 || bh < 90 || cells.length * cw * ch < 30000 || cells.length < 0.6 * (x1 - x0 + 1) * (y1 - y0 + 1)) continue;
          var m = 0, v = 0;
          for (var j = 0; j < cells.length; j++) m += L[cells[j]];
          m /= cells.length;
          for (var j2 = 0; j2 < cells.length; j2++) v += (L[cells[j2]] - m) * (L[cells[j2]] - m);
          if (m < 0.6 || Math.sqrt(v / cells.length) > 0.1) continue;      // not one flat light ground: a photo, a busy picture
          var px = (x0 + x1 + 1) / 2 * cw, py = (y0 + y1 + 1) / 2 * ch, stack = null;
          try { stack = document.elementsFromPoint(Math.min(vw - 1, px), Math.min(vh - 1, py)); } catch (_) {}
          for (var si = 0; stack && si < stack.length && si < 16; si++) {
            var E = stack[si];
            if (/^(IMG|VIDEO|CANVAS|PICTURE|IFRAME|svg|SVG|INPUT|HTML|BODY)$/.test(E.tagName)) break;
            var which = pseudoPanel(E, "::before") ? "pb" : pseudoPanel(E, "::after") ? "pa" : null;
            var ecs = layerOf(E).cs;
            if (which) {
              var r = E.getBoundingClientRect();
              // the panel is this box's size (inset: 0), and the light region lies inside it
              if (r.width * r.height < 0.5 * bw * bh || r.width < 0.6 * bw || r.height < 0.6 * bh) break;
              var cur = E.getAttribute("data-noir-scrim");
              if (cur && cur !== "pb" && cur !== "pa") break;            // a scrim or a placeholder of Noir's owns it
              if (cur !== which) { writes.push({ el: E, attr: "data-noir-scrim", val: which }); dimmed++; finalDimmed++; if (diagEnabled) diagRecord("glare-dim", { el: diagSel(E), pseudo: which, box: Math.round(r.width) + "x" + Math.round(r.height), lum: +m.toFixed(3) }, "gld:" + diagSel(E)); }
              break;
            }
            var ebc = ecs ? parseColor(ecs.backgroundColor) : null;
            if ((ebc && ebc.a >= 0.5) || (ecs && ecs.backgroundImage && ecs.backgroundImage !== "none")) break;   // the box paints it itself
          }
        }
      }
      if (dimmed) {
        // copy whose colour the screen fixed on those grounds is read again on the darkened panel
        for (var ci = 0; ci < scrClaims.length; ci++) { var T = scrClaims[ci]; if (!T.isConnected) continue; var rc = record.get(T); if (rc) { rc.scr = null; rc.scrFix = null; } screenCopy.delete(T); copySweepTries.delete(T); }
        finalKey = "";
        schedule();
      }
      SCR.lastSweep = 0; screenDone();
    });
    return true;
  }
  function screenFinalSweep(vh, vw) {
    if (!vh || !vw || !document.body) return false;
    var key = Math.round((window.scrollY || 0) / 40) + ":" + Math.round((window.scrollX || 0) / 40) + ":" + gen;
    if (key === finalKey) { finalDbg.samekey++; return false; }
    finalKey = key; finalDbg.sweeps++;
    var tw = null;
    try { tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); } catch (_) { return false; }
    var n, visited = 0, done = new Set(), q = 0;
    while ((n = tw.nextNode()) && visited < 4000 && q < 160 && SCR.copy.length < 240) {
      visited++;
      var e = n.parentElement;
      if (!e || done.has(e) || SKIP_TAGS[e.tagName] || !/\S\S/.test(n.nodeValue || "")) continue;
      done.add(e);
      if (screenCopy.has(e) || (copySweepTries.get(e) || 0) >= 2) { finalDbg.had++; continue; }
      var r = e.getBoundingClientRect();
      if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw || r.width < 4 || r.height < 6) { finalDbg.off++; continue; }
      var tr = textRect(e);
      if (tr.height > 200 || tr.width < 4 || tr.top < 0 || tr.bottom > vh) { finalDbg.size++; continue; }
      if (coveredBy(Math.min(vw - 1, Math.max(0, tr.left + tr.width / 2)), Math.min(vh - 1, Math.max(0, tr.top + tr.height / 2)), e)) { finalDbg.covered++; continue; }   // something else paints on top
      if (invertedAncestor(e, true) || filteredAncestor(e)) { finalDbg.filt++; continue; }      // shown through a filter: its colour is not its paint
      copySweepTries.set(e, (copySweepTries.get(e) || 0) + 1);
      finalOnly.add(e); screenQueueCopy(e); q++; finalDbg.q++;
    }
    return q > 0;
  }
  function screenRunPics() {
    var batch = [], rects = [];
    // A picture passed over is planned without a read now (its guessed verdict), and read after a later scroll if it is
    // on screen then.
    function pass(el, src, why, glyph) {
      screenSkip.set(el, src); imageJobs.push(glyph ? { el: el, glyph: true } : { el: el });
      // r58: a CSS picture box passed over is remembered, and read when a later scroll brings it on screen (document.images
      // holds only <img>: Etsy's store badges, passed over below the fold, kept their guessed verdict for good).
      if (glyph && screenGlyphPassed.indexOf(el) === -1) { if (screenGlyphPassed.length >= 200) screenGlyphPassed.shift(); screenGlyphPassed.push(el); }
      if (diagEnabled) diagRecord("img-scr-pass", { el: diagSel(el), src: diagSrcTail(src), why: why }, "iscp:" + diagSel(el) + ":" + why);
    }
    var passed = 0;
    while (SCR.pics.length && batch.length < 12) {
      var q = SCR.pics.shift(), el = q.el;
      if (!el.isConnected) continue;
      var cs = layerOf(el).cs;
      if (q.glyph ? glyphUrl(cs ? cs.backgroundImage : "") !== q.src && !el.hasAttribute("data-noir-inline-background-image") : (el.currentSrc || el.src || "") !== q.src) continue;
      // Only a picture shown as drawn is read (a verdict given since it was queued, a dim or a plate, would flash off for
      // the read and the read would not be of the picture).
      var at = el.getAttribute("data-noir-timg");
      if (at && !q.guess && !(q.glyph ? SCR_GLYPH_READABLE : SCR_READABLE).test(at)) { pass(el, q.src, "verdict:" + at, q.glyph); passed++; continue; }
      // r58: only a picture whose file has arrived and been decoded is read: a read before it paints sees what lies under
      // it (the tile's ground) and that verdict stood (the Mac harness's late noir-ext:// files: the r40 hero was inverted
      // and the copy over it judged on the empty tile). It is read once it has painted.
      // Until then its verdict is a guess (planned now), so whatever treatment that guess gives does not bar the read.
      if (!q.glyph && !screenPicPainted(el, q)) { screenSkip.set(el, q.src); imageJobs.push({ el: el }); passed++; continue; }
      var cb = q.glyph ? el.getBoundingClientRect() : contentBox(el, cs), p = screenPart(cb, 0.5);
      if (!p || !screenClear(el, p)) {
        var bp = q.glyph ? null : screenBandPart(el, cb);   // r63: a band half off screen or under a sticky header
        if (bp && screenClear(el, bp)) p = bp;
        else { pass(el, q.src, p ? "covered" : "off-screen", q.glyph); passed++; continue; }
      }
      var sz = screenPicSize(p.w, p.h);
      batch.push({ el: el, src: q.src, p: p, sy: window.scrollY, sx: window.scrollX, k: /^dim/.test(at || "") ? SCR_DIM : 1, glyph: q.glyph, masks: screenMasks(el, p) });
      rects.push([p.x, p.y, p.w, p.h, sz[0], sz[1]]);
    }
    if (passed && active) schedule();
    if (!batch.length) { if (SCR.copy.length) screenSoon(); return; }
    SCR.busy = true;
    // A failed read: the batch is planned without it (its guessed verdicts).
    function job(e) { return e.glyph ? { el: e.el, glyph: true } : { el: e.el }; }
    function restore(failed) { for (var i = 0; i < batch.length; i++) { screenStyle(batch[i].el, null); if (failed) imageJobs.push(job(batch[i])); } if (failed && active) schedule(); }
    for (var i = 0; i < batch.length; i++) { screenTried.set(batch[i].el, batch[i].src); screenStyle(batch[i].el, SCR_BG_A, batch[i].k, batch[i].glyph); }
    nextFrames(2, function () {
      screenGrab(rects, function (A) {
        if (!A) { restore(true); screenDone(); return; }
        for (var i = 0; i < batch.length; i++) screenStyle(batch[i].el, SCR_BG_B, batch[i].k, batch[i].glyph);
        nextFrames(2, function () {
          screenGrab(rects, function (B) {
            if (!B) { restore(true); screenDone(); return; }
            // r58: a third grab over the first ground. A picture that changed between the grabs (fading in, a carousel
            // turning, a placeholder giving way) unmixes into false glass; its read is dropped and taken again later.
            for (var j = 0; j < batch.length; j++) screenStyle(batch[j].el, SCR_BG_A, batch[j].k, batch[j].glyph);
            nextFrames(2, function () {
              screenGrab(rects, function (A2) {
            restore(false);
            {
              for (var k = 0; k < batch.length; k++) {
                var e = batch[k];
                if (!A[k] || !B[k] || window.scrollY !== e.sy || window.scrollX !== e.sx) { screenTried.delete(e.el); screenSkip.set(e.el, e.src); imageJobs.push(job(e)); continue; }
                if (A2 && A2[k] && !screenSteady(A[k], A2[k])) {
                  var tries = (screenUnsteady.get(e.el) || 0) + 1;
                  screenUnsteady.set(e.el, tries);
                  screenTried.delete(e.el); screenSkip.set(e.el, e.src); imageJobs.push(job(e));
                  if (tries < 4) setTimeout(function (el, src, g) { return function () { if (el.isConnected && active) screenQueuePic(el, src, true, g); }; }(e.el, e.src, e.glyph), 700 * tries);
                  if (diagEnabled) diagRecord("img-scr-pass", { el: diagSel(e.el), src: diagSrcTail(e.src), why: "changed-mid-read" }, "iscp:" + diagSel(e.el) + ":cm");
                  continue;
                }
                // r58: two grabs over the first ground give the capture's own noise (how far one scene's pixels move from
                // one grab to the next) and, averaged, a steadier first read.
                var An = A[k], nz = SCR_NOISE;
                if (A2 && A2[k] && A2[k].w === An.w && A2[k].h === An.h) { nz = screenNoiseOf(An, A2[k]); An = screenAvg(An, A2[k]); }
                var px = screenUnmix(An, B[k], e.k, nz);
                // r59: a file that cannot hold alpha (a JPEG) never shows the grounds through it. When its read does, the
                // read caught something else (a fade, a transition, a layer moving between grabs) and is taken again; a
                // read that keeps doing so is taken as the opaque picture it is (Nike's band unmixed as glass and was
                // outlined, never dimmed: a white band under the menu, r58 run).
                if (!e.glyph && NO_ALPHA.test(e.src) && screenSeeThrough(px) > 0.04) {
                  var jt = (screenUnsteady.get(e.el) || 0) + 1;
                  screenUnsteady.set(e.el, jt);
                  if (jt < 4) {
                    screenTried.delete(e.el); screenSkip.set(e.el, e.src); imageJobs.push(job(e));
                    setTimeout(function (el, src) { return function () { if (el.isConnected && active) screenQueuePic(el, src, true, false); }; }(e.el, e.src), 600 * jt);
                    if (diagEnabled) diagRecord("img-scr-pass", { el: diagSel(e.el), src: diagSrcTail(e.src), why: "see-through-jpeg" }, "iscp:" + diagSel(e.el) + ":sj" + jt);
                    continue;
                  }
                  screenOpaque(px);
                }
                // r58: a read that shows nothing at all was taken before the picture painted (a late CSS picture: its file
                // had arrived in Noir's own loader before the page painted it); it is read again, a few times, before a
                // clear read is believed (a picture can be blank).
                if (px.clear >= 0.98) {
                  var bt = (screenBlank.get(e.el) || 0) + 1;
                  screenBlank.set(e.el, bt);
                  if (bt <= 3) {
                    screenTried.delete(e.el); screenSkip.set(e.el, e.src); imageJobs.push(job(e));
                    setTimeout(function (el, src, g) { return function () { if (el.isConnected && active) screenQueuePic(el, src, true, g); }; }(e.el, e.src, e.glyph), 500 * bt);
                    if (diagEnabled) diagRecord("img-scr-pass", { el: diagSel(e.el), src: diagSrcTail(e.src), why: "blank-read" }, "iscp:" + diagSel(e.el) + ":bl" + bt);
                    continue;
                  }
                }
                if (!screenFill(px, e.p, e.masks)) { screenSkip.set(e.el, e.src); imageJobs.push(job(e)); if (diagEnabled) diagRecord("img-scr-pass", { el: diagSel(e.el), src: diagSrcTail(e.src), why: "mostly-covered" }, "iscp:" + diagSel(e.el) + ":mc"); continue; }
                var rec = { src: e.src, w: px.w, h: px.h, data: px.data, t: Date.now(), glyph: !!e.glyph };
                // A media-sized picture is judged again by the media scan (a decorative backdrop) once its verdict comes
                // from the read: the scan may have run while its verdict waited.
                if (!e.glyph && mediaScanned.has(e.el)) { mediaScanned.delete(e.el); if (mediaQueue.indexOf(e.el) === -1) mediaQueue.push(e.el); }
                screenPix.set(e.el, rec);
                if (!e.glyph) { if (screenBySrc.size > 300) screenBySrc.clear(); screenBySrc.set(e.src, rec); }   // a CSS picture can be a sprite: per box only
                imageJobs.push(job(e));
                if (diagEnabled) diagRecord("img-screen", { el: diagSel(e.el), src: diagSrcTail(e.src), w: px.w, h: px.h, clear: px.clear, masked: px.masked || 0, glyph: !!e.glyph }, "iscr:" + diagSel(e.el) + ":" + diagSrcTail(e.src));
              }
              if (active) schedule();
            }
            screenDone();
              });
            });
          });
        });
      });
    });
  }
  // r59: the share of a read's pixels that are neither opaque nor clear (see-through), and a read made opaque.
  function screenSeeThrough(px) {
    var d = px.data, n = d.length / 4, t = 0;
    for (var i = 3; i < d.length; i += 4) if (d[i] > 13 && d[i] < 242) t++;
    return n ? t / n : 0;
  }
  function screenOpaque(px) { var d = px.data; for (var i = 3; i < d.length; i += 4) if (d[i] > 13) d[i] = 255; }
  // r58: the same picture over the same ground in two grabs: steady when its pixels agree to within capture noise.
  var screenUnsteady = new WeakMap(), screenBlank = new WeakMap();
  // Capture noise scatters pixels both ways and by little; a change in the scene (a fade, a slide, a placeholder giving
  // way) moves many pixels far, or moves them all one way.
  function screenSteady(X, Y) {
    if (!X || !Y || X.w !== Y.w || X.h !== Y.h) return true;
    var n = X.w * X.h, far = 0, signed = 0;
    for (var i = 0; i < n; i++) {
      var o = i * 4, dr = Y.data[o] - X.data[o], dg = Y.data[o + 1] - X.data[o + 1], db = Y.data[o + 2] - X.data[o + 2];
      if (Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db)) > 24) far++;
      signed += (dr + dg + db) / 3;
    }
    return far <= 0.04 * n && Math.abs(signed / Math.max(1, n)) <= 4;
  }
  // The level (per channel) that 95% of a steady scene's pixels stay within from one grab to the next, kept between the
  // floor of 8-bit rounding and a ceiling past which a read is not worth snapping.
  function screenNoiseOf(X, Y) {
    var h = new Uint32Array(256), n = 0;
    for (var i = 0; i < X.data.length; i += 4) for (var c = 0; c < 3; c++) { h[Math.abs(X.data[i + c] - Y.data[i + c])]++; n++; }
    var lim = 0.95 * n, acc = 0, v = 0;
    for (; v < 256; v++) { acc += h[v]; if (acc >= lim) break; }
    return Math.max(SCR_NOISE, Math.min(12, v + 1));
  }
  function screenAvg(X, Y) { var d = new Uint8ClampedArray(X.data.length); for (var i = 0; i < d.length; i++) d[i] = (X.data[i] + Y.data[i] + 1) >> 1; return { w: X.w, h: X.h, data: d }; }
  // Two reads of one picture, over black (A) and over grey level G (B): B - A = (1 - alpha) * G per channel, and A =
  // alpha * colour. Each pixel's alpha and colour are recovered (8-bit noise: the three channels' mean). A read kept
  // dimmed by brightness k is divided by k (picture and grounds alike were dimmed).
  function screenUnmix(A, B, k, noise) {
    k = k > 0 && k < 1 ? k : 1;
    var NZ = noise > 0 ? noise : SCR_NOISE;
    if (k < 1) { A = scaleBlock(A, 1 / k); B = scaleBlock(B, 1 / k); }
    // A noisy capture: each grab is smoothed over its neighbours that lie within the noise of it (flat areas lose the
    // noise, edges and strokes keep their step), so a see-through pixel's colour is not the noise divided by its alpha.
    if (NZ > SCR_NOISE) { A = screenDenoise(A, NZ); B = screenDenoise(B, NZ); }
    var n = A.w * A.h, out = new Uint8ClampedArray(n * 4), G = SCR_BG_B - SCR_BG_A, clear = 0;
    for (var i = 0; i < n; i++) {
      var o = i * 4;
      var dr = B.data[o] - A.data[o], dg = B.data[o + 1] - A.data[o + 1], db = B.data[o + 2] - A.data[o + 2];
      var d = (dr + dg + db) / (3 * G);
      var a = Math.max(0, Math.min(1, 1 - d));
      // r58: capture noise (a native screen grab is colour-managed and dithered: an opaque white band came back a few
      // levels apart over the two grounds) is not translucency. A pixel that moved by no more than the noise on every
      // channel is opaque, and one that followed the ground to within it is clear. Read as glass, Nike's white band was
      // judged light art drawn for a backdrop and outlined instead of dimmed.
      var dmax = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db)), dmin = Math.min(dr, dg, db);
      if (dmax <= NZ) a = 1;
      else if (dmin >= G - NZ) a = 0;
      if (a < 0.06) { out[o + 3] = 0; clear++; continue; }
      // Colour from both grounds (half the noise of one), and a chroma inside the noise (scaled by 1/alpha, as the
      // recovery scales it) is grey: noise is not colour.
      var gsum = (SCR_BG_A + SCR_BG_B) * (1 - a), cr = (A.data[o] + B.data[o] - gsum) / (2 * a), cg = (A.data[o + 1] + B.data[o + 1] - gsum) / (2 * a), cb = (A.data[o + 2] + B.data[o + 2] - gsum) / (2 * a);
      if (Math.max(cr, cg, cb) - Math.min(cr, cg, cb) <= 2 * NZ / a) { var cm = (cr + cg + cb) / 3; cr = cg = cb = cm; }
      out[o] = Math.min(255, cr); out[o + 1] = Math.min(255, cg); out[o + 2] = Math.min(255, cb);
      out[o + 3] = a > 0.94 ? 255 : Math.round(a * 255);
    }
    return { w: A.w, h: A.h, data: out, clear: +(clear / Math.max(1, n)).toFixed(3) };
  }
  function screenDenoise(X, nz) {
    var w = X.w, h = X.h, s = X.data, d = new Float32Array(s.length), lim = 2 * nz;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var o = (y * w + x) * 4, r = 0, g = 0, b = 0, c = 0;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        var xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        var q = (yy * w + xx) * 4;
        if (Math.abs(s[q] - s[o]) > lim || Math.abs(s[q + 1] - s[o + 1]) > lim || Math.abs(s[q + 2] - s[o + 2]) > lim) continue;
        r += s[q]; g += s[q + 1]; b += s[q + 2]; c++;
      }
      d[o] = r / c; d[o + 1] = g / c; d[o + 2] = b / c; d[o + 3] = s[o + 3];
    }
    return { w: w, h: h, data: d };
  }
  function scaleBlock(X, f) { var d = new Float32Array(X.data.length); for (var i = 0; i < d.length; i++) d[i] = (i & 3) === 3 ? X.data[i] : X.data[i] * f; return { w: X.w, h: X.h, data: d }; }
  // The screen pixels of a picture whose own pixels cannot be read (this element's read, or another element showing the
  // same file), as the sampler's ImageData would give them.
  function screenFor(img, src) {
    var r = screenPix.get(img);
    if (r && r.src === src) return r;
    r = src ? screenBySrc.get(src) : null;
    return r || null;
  }
  function screenStatsOf(img, src, L) {
    var sp = screenFor(img, src);
    if (!sp) return null;
    var st = classifyImagePixels(sp.data, sp.w, sp.h, L.cur, L.auth);
    st.screen = true;
    return st;
  }
  // Share of the picture's opaque pixels that do not read on the ground shown under it now (under 1.6:1).
  function screenLost(sp, cur) {
    var cl = relativeLuminance(cur), op = 0, lost = 0, d = sp.data;
    for (var i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      op++;
      var l = 0.2126 * srgbToLinear(d[i] / 255) + 0.7152 * srgbToLinear(d[i + 1] / 255) + 0.0722 * srgbToLinear(d[i + 2] / 255);
      if ((Math.max(l, cl) + 0.05) / (Math.min(l, cl) + 0.05) < 1.6) lost++;
    }
    return { opaque: op / Math.max(1, d.length / 4), lost: op ? lost / op : 0 };
  }
  // ---- copy ----
  var screenCands = [];
  function screenNoteCopy(T) {
    if (screenCands.indexOf(T) === -1) { if (screenCands.length >= 800) screenCands.shift(); screenCands.push(T); }
    var cs = layerOf(T).cs, aK = cs ? authorFgKnown(T, cs) : null;
    if (aK && contrastRatio(aK, layerOf(T).auth) < 1.15) return;   // drawn in its ground's colour: hidden on purpose
    var tr = textRect(T);
    if (tr.bottom > 0 && tr.top < (window.innerHeight || 0)) screenQueueCopy(T);
  }
  // After a scroll: what came on screen without a read (pictures below the fold, copy over them) is queued.
  function screenRescan() {
    if (!screenOn()) return;
    var imgs = document.images, vh = window.innerHeight || 0, vw = window.innerWidth || 0;
    for (var i = 0, n = 0; i < imgs.length && n < 600; i++, n++) {
      var im = imgs[i], u = im.currentSrc || im.src || "";
      if (!u || screenTried.get(im) === u || screenFor(im, u) || !urlTainted(u)) continue;
      var r = im.getBoundingClientRect();
      // r57: sideways too (a carousel or a scrolling row brings pictures in from the right).
      if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw || r.width < 16 || r.height < 12) continue;
      screenQueuePic(im, u, true);
    }
    screenGlyphPassed = screenGlyphPassed.filter(function (g) { return g.isConnected; });
    for (var gi = 0; gi < screenGlyphPassed.length; gi++) {
      var ge = screenGlyphPassed[gi], gcs = layerOf(ge).cs, gu = glyphUrl(gcs ? gcs.backgroundImage : "");
      if (!gu || screenSkip.get(ge) !== gu || screenTried.get(ge) === gu) continue;
      var gr = ge.getBoundingClientRect();
      if (gr.bottom <= 0 || gr.top >= vh || gr.right <= 0 || gr.left >= vw || gr.width < 4 || gr.height < 4) continue;
      if (screenQueuePic(ge, gu, true, true)) { screenGlyphPassed.splice(gi, 1); gi--; }
    }
    screenCands = screenCands.filter(function (T) { return T.isConnected; });
    for (var j = 0; j < screenCands.length; j++) { var tr = textRect(screenCands[j]); if (tr.bottom > 0 && tr.top < vh) screenNoteCopy(screenCands[j]); }
  }
  // r57: the boxes that paint under a line of copy, as they paint now (their background colours up to the first opaque
  // one). A screen read of the copy's ground holds only while these are unchanged: a button that Core darkens after the
  // read (or whose colour was mid-transition during it) shows another ground than the one read.
  function copyGroundSig(T) {
    var sig = "", med = copyMediaUnder(T);
    for (var m = 0; m < med.length; m++) {
      var me = med[m];
      // r59: and how it is shown now (its filter and opacity): a verdict's filter easing in after the read (a backdrop
      // darkening the picture under the copy) is another ground than the one read.
      var mcs = layerOf(me).cs;
      // r66: the verdict this slice wrote counts before its attribute is flushed (as authorGround reads it, r48). The copy
      // over a picture turning into a backdrop was re-judged in the same slice, the old read still matched, and the colour
      // made for the white picture (a 3:1 grey) was put on the darkened one (2.77:1 on the r65 Mac run).
      var mrc = record.get(me), mt = mrc && mrc.timg !== undefined ? mrc.timg : me.getAttribute("data-noir-timg");
      sig += me.localName + ":" + (me.currentSrc || me.src || "") + ":" + (mediaPainted(me) ? 1 : 0) + ":" + (mt || "") + ":" + (mcs ? mcs.filter + "/" + mcs.opacity : "") + "|";
    }
    for (var e = T, d = 0; e && e.nodeType === 1 && d < 8; e = parentOf(e), d++) {
      var cs = layerOf(e).cs;
      if (!cs) continue;
      sig += cs.backgroundColor + (e.getAttribute("data-noir-scrim") || "") + "|";
      var c = parseColor(cs.backgroundColor);
      if (c && c.a >= 0.95) break;
    }
    return sig;
  }
  // r57: a colour change still running on the copy or a box under it (Stripe's "Register now" button eases its
  // background over 0.3 s): what the screen shows is a frame of the change, not the ground it ends on.
  function copyChainEasing(T) {
    // r59: the pictures under the copy too (siblings laid under it, not its ancestors): a filter or opacity easing on the
    // picture (the page's transition, or Noir's own verdict easing in) is a frame of a change. Cream banner copy read
    // mid-darkening took a mid-grey ground and was given dark ink that then sat on the darkened banner.
    var med = copyMediaUnder(T);
    for (var mi = 0; mi < med.length; mi++) {
      var ma; try { ma = typeof med[mi].getAnimations === "function" ? med[mi].getAnimations() : []; } catch (_) { ma = []; }
      for (var mj = 0; mj < ma.length; mj++) { var mtp = ma[mj].transitionProperty; if (ma[mj].playState === "running" && (!mtp || /color|background|opacity|filter|all/.test(mtp))) return true; }
    }
    for (var e = T, d = 0; e && e.nodeType === 1 && d < 8; e = parentOf(e), d++) {
      if (typeof e.getAnimations !== "function") return false;
      var an; try { an = e.getAnimations(); } catch (_) { return false; }
      for (var i = 0; i < an.length; i++) {
        var a = an[i], tp = a.transitionProperty;
        if (tp && a.playState === "running" && /color|background|opacity|filter|all/.test(tp)) return true;
      }
    }
    return false;
  }
  var copyEaseTries = new WeakMap(), copyNullTries = new WeakMap(), copySweepTries = new WeakMap();
  function screenQueueCopy(T) {
    if (!screenOn() || SCR.copy.length >= 240 || SCR.copy.indexOf(T) !== -1) return;
    var rec = record.get(T);
    if (rec && rec.hidden) return;
    var have = screenCopy.get(T), tr = textRect(T);
    if (have && have.g && Math.abs(have.x - tr.left) < 3 && Math.abs(have.y - tr.top) < 3 && Date.now() - have.t < 60000 && have.sig === copyGroundSig(T)) return;
    SCR.copy.push(T);
    screenSoon();
  }
  function shownOpacity(el) {
    var o = 1;
    for (var e = el, d = 0; e && e.nodeType === 1 && d < 24; e = parentOf(e), d++) { var cs = layerOf(e).cs; if (cs) o *= parseFloat(cs.opacity); if (o < 0.95) return o; }
    return o;
  }
  function screenRunCopy() {
    var batch = [], rects = [];
    while (SCR.copy.length && batch.length < 24) {
      var T = SCR.copy.shift();
      if (!T.isConnected) continue;
      var cs = layerOf(T).cs;
      if (!cs || cs.visibility !== "visible" || shownOpacity(T) < 0.95) continue;
      if ((cs.webkitBackgroundClip || cs.backgroundClip || "").indexOf("text") !== -1) continue;
      var fg = parseColor(cs.webkitTextFillColor) || parseColor(cs.color);
      if (!fg || fg.a < 0.9) continue;
      var tr = textRect(T), p = screenPart({ left: tr.left, top: tr.top, width: tr.width, height: tr.height }, 0.9);
      if (!p || p.h > 200) continue;
      var unpainted = copyMediaUnder(T).filter(function (m) { return !mediaPainted(m); });
      if (unpainted.length) {
        var wt = (copyEaseTries.get(T) || 0) + 1;
        copyEaseTries.set(T, wt);
        if (wt <= 20) {
          var back = function (t) { return function () { screenQueueCopy(t); }; }(T);
          unpainted.forEach(function (m) { if (m.addEventListener) m.addEventListener("load", back, { once: true }); });
          setTimeout(back, 500);
          continue;
        }
      }
      if (copyChainEasing(T)) {
        var et = (copyEaseTries.get(T) || 0) + 1;
        copyEaseTries.set(T, et);
        if (et <= 8) { setTimeout(function (t) { return function () { screenQueueCopy(t); }; }(T), 400); continue; }
      }
      var sz = screenSize(p.w, p.h, 160, 40);
      // r60: copy read by the final check only: the ground the page model judged it on, to compare with the screen's.
      var fin = finalOnly.has(T) && screenCands.indexOf(T) === -1;
      var mg = fin ? layerOf(T).cur : null;
      batch.push({ el: T, fg: fg, p: p, x: tr.left, y: tr.top, sy: window.scrollY, sig: copyGroundSig(T), fin: fin, mg: mg && mg.a >= 0.95 ? mg : null });
      rects.push([p.x, p.y, p.w, p.h, sz[0], sz[1]]);
    }
    if (!batch.length) { if (SCR.pics.length) screenSoon(); return; }
    SCR.busy = true;
    screenGrab(rects, function (A) {
      if (A) {
        var redo = false;
        for (var k = 0; k < batch.length; k++) {
          var e = batch[k];
          if (!A[k] || window.scrollY !== e.sy) continue;
          var g = screenGround(A[k], e.fg);
          // r58: no ground found (a picture under the copy still changing, a busy photo): read again a little later.
          if (!g) { var nt = (copyNullTries.get(e.el) || 0) + 1; copyNullTries.set(e.el, nt); if (nt <= 3) setTimeout(function (t) { return function () { if (t.isConnected && active) screenQueueCopy(t); }; }(e.el), 600 * nt); }
          screenCopy.set(e.el, { x: e.x, y: e.y, t: Date.now(), g: g, fg: e.fg, sig: e.sig });
          // r60: the final check fixes only where the model's ground was wrong (or unknown); where the screen shows the ground
          // the model used, the model's colour was chosen on the right evidence (an author's muted caption stays muted).
          var modelRight = !!(e.fin && e.mg && g && contrastRatio(g, e.mg) < 1.25);
          if (e.fin && g) { finalReads++; if (!modelRight) finalDiffer++; }
          if (g && !modelRight && contrastRatio(e.fg, g) < screenFixTarget(e.el, g) - 0.05) { redo = true; if (e.fin) finalFixed++; screenFixCopy(e.el, e.fg, g); }
          if (diagEnabled && g) diagRecord("copy-screen", { el: diagSel(e.el), fg: rgbStr(e.fg), g: rgbStr(g), cr: +contrastRatio(e.fg, g).toFixed(2) }, "cscr:" + diagSel(e.el) + ":" + rgbStr(g));
        }
        if (redo && active) schedule();
      }
      screenDone();
    });
  }
  // The ground shown around the glyphs: the most common colour among the block's pixels that are not the copy's own,
  // when it is one ground (null over a busy picture, where no single colour stands behind the copy).
  function screenGround(B, fg) {
    var bins = new Map(), n = 0, d = B.data;
    for (var i = 0; i < d.length; i += 4) {
      var r = d[i], g = d[i + 1], b = d[i + 2];
      if (Math.abs(r - fg.r) + Math.abs(g - fg.g) + Math.abs(b - fg.b) < 54) continue;
      n++;
      var key = (r >> 4) << 8 | (g >> 4) << 4 | (b >> 4), e = bins.get(key);
      if (!e) { e = [0, 0, 0, 0]; bins.set(key, e); }
      e[0]++; e[1] += r; e[2] += g; e[3] += b;
    }
    if (n < 0.25 * (d.length / 4)) return null;
    // r58: the ground is the densest colour neighbourhood (a bin and the bins touching it), not the fullest single bin: a
    // noisy grab (the Mac's) or a dimmed photo spreads one ground across neighbouring bins, and no bin held the 35% the
    // read asked for (r40's heading over a late hero kept no ground and was never brought to the crisp target).
    var best = null, bestN = 0;
    bins.forEach(function (e, key) {
      var kr = key >> 8, kg = (key >> 4) & 15, kb = key & 15, acc = [0, 0, 0, 0];
      for (var dr = -1; dr <= 1; dr++) for (var dg = -1; dg <= 1; dg++) for (var db = -1; db <= 1; db++) {
        var r2 = kr + dr, g2 = kg + dg, b2 = kb + db;
        if (r2 < 0 || g2 < 0 || b2 < 0 || r2 > 15 || g2 > 15 || b2 > 15) continue;
        var f = bins.get(r2 << 8 | g2 << 4 | b2);
        if (f) { acc[0] += f[0]; acc[1] += f[1]; acc[2] += f[2]; acc[3] += f[3]; }
      }
      if (acc[0] > bestN || (acc[0] === bestN && best && e[0] > best.own)) { bestN = acc[0]; best = { acc: acc, own: e[0] }; }
    });
    if (!best || bestN < 0.35 * n) return null;
    var a0 = best.acc, gr = { r: a0[1] / a0[0], g: a0[2] / a0[0], b: a0[3] / a0[0], a: 1 };
    // r59: how much of what is not the copy is this one ground (Noir's own black halo round the glyphs left out when the
    // ground is not black itself): near 1 when the copy sits on one ground, low when it crosses a busy picture.
    var blk = 0;
    if (Math.max(gr.r, gr.g, gr.b) >= 48) for (var j = 0; j < d.length; j += 4) {
      if (Math.max(d[j], d[j + 1], d[j + 2]) < 24 && Math.abs(d[j] - fg.r) + Math.abs(d[j + 1] - fg.g) + Math.abs(d[j + 2] - fg.b) >= 54) blk++;
    }
    gr.share = +(bestN / Math.max(1, n - blk)).toFixed(3);
    return gr;
  }
  // Copy that does not read on the ground the screen shows: the copy's hue at the lightness that reads there.
  // r56: the contrast a screen fix aims for. On a dark ground the text floor's crisp 7 (r59: large copy too) (the author drew this copy to be
  // read: USPS's banner heading was lifted only to the bare 3:1 and stayed a dim slate on navy, r55 run); on a light one AA.
  function screenFixTarget(T, g) {
    var aa = aaTarget(layerOf(T).cs);
    return relativeLuminance(g) < 0.4 ? Math.max(aa, 7) : aa;
  }
  // r56: the colour that reads on the screen's ground: the author's own copy colour where it reads there (dark copy the
  // author laid on a light picture: the pairing it designed, r40's HomeView tile was nudged to a 3:1 grey instead), else
  // the shown colour's hue at the lightness that reads.
  function screenPick(T, fg, g, target) {
    var cs = layerOf(T).cs, af = cs ? authorFgKnown(T, cs) : null;
    if (af && af.a >= 0.9 && contrastRatio(af, g) >= target) return { r: af.r, g: af.g, b: af.b, a: 1 };
    return pickReadable(fg, [g], target, cs ? aaTarget(cs) : 4.5);
  }
  // r63 — the colour copy takes on a ground it does not read on: its own hue at the crisp floor when one reaches it; else
  // its own hue at its readable floor (a blue link on a mid-blue button stays blue at 4.5:1 rather than turning white at
  // 6.7:1, r62 Mac run); else the polarity that reads better on those grounds (light on a mid ground that dark copy reads
  // better on was the old default, 3.6:1).
  function pickReadable(fg, grounds, crisp, floor) {
    var lo = grounds[0];
    for (var i = 1; i < grounds.length; i++) if (relativeLuminance(grounds[i]) < relativeLuminance(lo)) lo = grounds[i];
    var darkG = relativeLuminance(lo) < 0.4;
    function reach(c) { return c ? minContrastOver(c, 1, grounds) : 0; }
    // still coloured where the copy was (the search keeps the hue; only the gamut edge bends it), not the white or black fallback
    function own(c) { var a = rgbToOklch(c.r, c.g, c.b), b = rgbToOklch(fg.r, fg.g, fg.b); return b.C < 0.04 || a.C >= 0.04; }
    var c = adaptiveContrastColor(fg, 1, grounds, crisp + 0.05, darkG);
    if (c && reach(c) + 0.02 >= crisp && own(c)) return { r: c.r, g: c.g, b: c.b, a: 1 };
    // r66: never below 4.5 for the own-hue step. Large copy's bare 3:1 floor let Stripe's card heading keep its slate hue at
    // 3.06:1 on the darkened card (r65 run): the colour is chosen because the copy does not read, so it reads as body copy.
    floor = Math.min(crisp, Math.max(floor, 4.5));
    if (floor < crisp) {
      var c2 = adaptiveContrastColor(fg, 1, grounds, floor + 0.05, darkG);
      if (c2 && reach(c2) + 0.02 >= floor && own(c2)) return { r: c2.r, g: c2.g, b: c2.b, a: 1 };
    }
    if (c && reach(c) + 0.02 >= crisp) return { r: c.r, g: c.g, b: c.b, a: 1 };
    var light = parseColor(themeVars && themeVars.text) || { r: 232, g: 232, b: 232, a: 1 }, dark = { r: 17, g: 17, b: 17, a: 1 };
    var rl = reach(light), rd = reach(dark);
    if (rl >= crisp || (darkG && rl >= rd)) return light;
    return rd > rl ? dark : light;
  }
  function screenFixCopy(T, fg, g) {
    var target = screenFixTarget(T, g);
    var c = screenPick(T, fg, g, target);
    var rec = record.get(T) || {}; rec.scrFix = rgbStr({ r: c.r, g: c.g, b: c.b, a: 1 }); rec.scr = rec.scrFix; rec.scrRange = null; record.set(T, rec); if (scrClaims.indexOf(T) === -1) { if (scrClaims.length >= 500) scrClaims.shift(); scrClaims.push(T); }
    queueFg(T, rec.scrFix, fg, true, false, true);
  }
  // The colour a rule proposes for copy, checked against the ground the screen showed around it (same place).
  function screenCheckCopy(T, want) {
    var s = screenCopy.get(T);
    if (!s || !s.g || !want) return null;
    var tr = textRect(T);
    if (Math.abs(s.x - tr.left) >= 3 || Math.abs(s.y - tr.top) >= 3) return null;
    if (s.sig !== copyGroundSig(T)) { screenCopy.delete(T); screenQueueCopy(T); return null; }   // r57: the ground changed since the read
    // r58: the same floor the fix aims for (on a dark ground the crisp one): a rule's colour that clears only the bare 3:1
    // on a dimmed picture (r40's heading, 3.2:1, when the picture arrived late) is lifted like any screen fix.
    var tgt = screenFixTarget(T, s.g);
    if (contrastRatio(want, s.g) + 0.02 >= tgt) return null;
    return screenPick(T, want, s.g, tgt);
  }
  // Pixel statistics against the CURRENT backdrop (what the user sees) and the AUTHOR backdrop (what was designed).
  function pixelStats(img, src, L) {
    var key = src + "|" + Math.round(relativeLuminance(L.cur) * 50) + "|" + Math.round(relativeLuminance(L.auth) * 50);
    if (imageUrlCache.has(key)) return imageUrlCache.get(key);
    if (urlTainted(src)) return screenStatsOf(img, src, L) || { tainted: true };
    var nw = img.naturalWidth, nh = img.naturalHeight;
    if (nw * nh > 524288 && img.decode && !decoding.has(img) && !img.__noirDecoded) {
      decoding.add(img);
      img.decode().then(function () { img.__noirDecoded = true; }, function () { img.__noirDecoded = true; })
        .then(function () { decoding.delete(img); if (active) { imageJobs.push({ el: img }); schedule(); } });
      return "defer";
    }
    if (decoding.has(img)) return "defer";
    // One sampler for every raster the engine reads (img, CSS glyphs, media): the whole image at <= 64 x 32.
    var d = samplePlaced(img, { x: 0, y: 0, dw: nw, dh: nh }, 0, 0, nw, nh, 64, 32);
    if (d && d.tainted) return screenStatsOf(img, src, L) || d;
    if (!d) return { tainted: true };
    
    var st = classifyImagePixels(d.data, d.width, d.height, L.cur, L.auth);
    // r15: thin ink smeared under the opaque cut by the downscale. A MediaWiki math fallback SVG (300 x 56 of ~1.5 px
    // glyph strokes in currentColor, i.e. black) read 0.4% opaque at 64 x 12 and stayed black on black. When the sample
    // holds faint ink and nothing opaque, look closer with the same sampler: tiles at up to 4x.
    if (st.opaqueShare < 0.02 && (nw > d.width * 1.9 || nh > d.height * 1.9)) {
      var amax = 0, dd = d.data;
      for (var ai = 3; ai < dd.length; ai += 4) if (dd[ai] > amax) amax = dd[ai];
      if (amax >= 10) {
        var d2 = sampleTiled(img, nw, nh, d.width, d.height);
        if (d2) st = classifyImagePixels(d2.data, d2.width, d2.height, L.cur, L.auth);
      }
    }
    cacheImgSet(key, st);
    return st;
  }
  // The whole image at up to 4x the first sample (<= 256 x 128), drawn tile by tile through the one 64 x 32 sampler.
  function sampleTiled(img, nw, nh, w0, h0) {
    var f = Math.min(4, nw / w0, nh / h0, 256 / w0, 128 / h0);
    if (f < 1.5 || !sharedSampleCtx) return null;
    var W = Math.round(w0 * f), H = Math.round(h0 * f), out = new Uint8ClampedArray(W * H * 4), ctx = sharedSampleCtx;
    try {
      for (var oy = 0; oy < H; oy += 32) for (var ox = 0; ox < W; ox += 64) {
        var ow = Math.min(64, W - ox), oh = Math.min(32, H - oy);
        ctx.clearRect(0, 0, 64, 32);
        ctx.drawImage(img, ox * nw / W, oy * nh / H, ow * nw / W, oh * nh / H, 0, 0, ow, oh);
        var t = ctx.getImageData(0, 0, ow, oh).data;
        for (var ry = 0; ry < oh; ry++) out.set(t.subarray(ry * ow * 4, (ry + 1) * ow * 4), ((oy + ry) * W + ox) * 4);
      }
    } catch (_) { return null; }
    return { data: out, width: W, height: H };
  }
  // Shares over opaque pixels: vanish = ink visible on the author backdrop that now disappears into the current one;
  // visible = ink readable on the current backdrop; colour = chromatic ink. edgeLight = opaque light frame (self-backed).
  // A decorative wash: opaque, achromatic, light on average and SMOOTH (gradients, soft light boxes); photos and
  // illustrations carry neighbour-to-neighbour detail.
  // r15: share of the picture's outer ring that is its light studio backdrop. A variant thumbnail is a TIGHT crop: the
  // frame's temples and the near rim run off its edges (persol: 0.88-0.92 at the sampler, so 0.9 rejected it); a
  // worn-outdoors photo splits its ring between sky, sea and sand (0.45). The ring's uniformity (ringDev) and the
  // light-area test (deepLight) still guard everything else.
  var RING_STUDIO = 0.8;
  function isWash(st) { return st.opaqueShare > 0.98 && st.colour < 0.05 && st.lumMean > 0.45 && st.detail < 0.01; }
  function classifyImagePixels(data, w, h, cur, auth) {
    var total = w * h, drift = 0, opaque = 0, vanish = 0, vanishC = 0, visible = 0, colour = 0, edge = 0, edgeLight = 0, ls = 0, ls2 = 0, dsum = 0, dn = 0, achromBins = 0, lumBins = 0, achromDark = 0, hueBins = 0;
    // r10 backdrop ring: the outer pixel ring of an opaque raster. A white-backed product photo has a ring of one
    // light, neutral, uniform colour (its studio backdrop = the page it was designed for) and ink inside it.
    var ringN = 0, ringBg = 0, ringS = 0, ringS2 = 0, inkPx = 0, inkm = new Uint8Array(w * h), avm = new Float32Array(w * h);
    var lrow = new Float32Array(w * h);
    var opm = new Uint8Array(w * h);   // r11: opaque mask, for the object-vs-mark component test
    // Per-pixel ink class (1 = chromatic, 2 = dark achromatic): a dark achromatic pixel touching chromatic ink is that
    // stroke's own anti-aliased / shadow fringe (a dark-navy ring's near-black rim), not a second, achromatic ink.
    var ink = new Uint8Array(w * h);
    var curL = relativeLuminance(cur), authL = relativeLuminance(auth);
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4, a = data[i + 3] / 255;
        var isEdge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
        var r = data[i], g = data[i + 1], b = data[i + 2];
        var lum = 0.2126 * srgbToLinear(r / 255) + 0.7152 * srgbToLinear(g / 255) + 0.0722 * srgbToLinear(b / 255);
        // A LIGHT translucent layer (glass panels in UI screenshots) drawn for a light backdrop turns into a muddy grey
        // over a dark one: its rendered colour depends on the backdrop it lost.
        if (a >= 0.1 && a < 0.95 && lum > 0.5) {
          var gv = linearToSrgb(lum);
          var ca = srgbToLinear(a * gv + (1 - a) * linearToSrgb(authL)), cc = srgbToLinear(a * gv + (1 - a) * linearToSrgb(curL));
          if ((Math.max(ca, cc) + 0.05) / (Math.min(ca, cc) + 0.05) > 1.5) drift++;
        }
        avm[y * w + x] = a >= 0.95 && Math.max(r, g, b) - Math.min(r, g, b) <= 18 ? (r + g + b) / 765 : -1;
        if (isEdge) {
          ringN++;
          var av = (r + g + b) / 765;
          if (a >= 0.95 && av >= 0.8 && Math.max(r, g, b) - Math.min(r, g, b) <= 18) { ringBg++; ringS += av; ringS2 += av * av; }
        }
        if (a < 0.5) { if (isEdge) edge++; continue; }
        opaque++; opm[y * w + x] = 1;
        if ((r + g + b) / 765 < 0.72) { inkPx++; inkm[y * w + x] = 1; }
        ls += lum; ls2 += lum * lum; lrow[y * w + x] = lum;
        // Curvature (second difference): ~0 across gradients and soft light boxes, high across photo texture.
        if (x > 1) { dsum += Math.abs(lum - 2 * lrow[y * w + x - 1] + lrow[y * w + x - 2]); dn++; }
        if (y > 1) { dsum += Math.abs(lum - 2 * lrow[(y - 1) * w + x] + lrow[(y - 2) * w + x]); dn++; }
        var mx = Math.max(r, g, b), mn = Math.min(r, g, b), diff = mx - mn;
        // Detect both bright sRGB chroma and dark rich hues (tortoiseshell, forest green, navy, burgundy).
        var chromatic = diff / 255 > 0.25 || (mx > 16 && diff > 10 && diff / mx > 0.22);
        var bin = 1 << Math.min(31, (Math.sqrt(lum) * 32) | 0);
        lumBins |= bin;
        if (!chromatic) { achromBins |= bin; if (lum < 0.25) { achromDark++; ink[y * w + x] = 2; } }
        else if (diff > 0) {
          ink[y * w + x] = 1;
          var hue = mx === r ? ((g - b) / diff + (g < b ? 6 : 0)) : mx === g ? ((b - r) / diff + 2) : ((r - g) / diff + 4);
          hueBins |= 1 << Math.min(11, (hue * 2) | 0);
        }
        // r47: the author composite is taken from the pixel's own luminance (r10-r46 blended it twice: the over-black value
        // went into the author composite, so anti-aliased ink read low against the light page it was drawn for).
        var lumA = lum * a + authL * (1 - a), inkL = lum;
        lum = lum * a + curL * (1 - a);
        var cC = (Math.max(lum, curL) + 0.05) / (Math.min(lum, curL) + 0.05);
        var cA = (Math.max(lumA, authL) + 0.05) / (Math.min(lumA, authL) + 0.05);
        // Lost ink: gone (< 1.6:1) where it was visible, or - achromatic only, where inverting is hue-lossless - below
        // AA where the author had AA (dark ink on mid-dark themes such as Gray; r51: Student Aid's grey wordmark and its
        // small "An Office of..." line, drawn at 5.7:1 for white, showed 3.7 and 3:1 on black and were left as drawn).
        // The AA test reads the ink's own colour (sampled at <= 64 x 32, thin lettering is all edge pixels, whose blend with
        // either backdrop says nothing about the colour the author chose for that lettering).
        var iC = (Math.max(inkL, curL) + 0.05) / (Math.min(inkL, curL) + 0.05), iA = (Math.max(inkL, authL) + 0.05) / (Math.min(inkL, authL) + 0.05);
        // r63: a DARK colour (navy, forest green: ink luminance under 0.08) drawn at AA for white and under 3:1 on the
        // dark page is lost as well: USPS's navy "USPS.COM" wordmark showed 1.7:1 on black and counted neither lost nor
        // visible, so the wordmark was left as drawn. Inverting with the hue turned back keeps a dark colour's hue too.
        if ((cC < 1.6 && cA >= 2) || (!chromatic && iC < 4.5 && iA >= 4.5 && cC < 4.5) || (chromatic && inkL < 0.08 && iA >= 4.5 && cC < 3)) { vanish++; if (chromatic) vanishC++; }
        else if (cC >= 3) visible++;
        if (chromatic) colour++;
        if (isEdge) { edge++; if (lum > 0.75) edgeLight++; }
      }
    }
    var fringe = 0;
    if (achromDark && colour) {
      for (var fy = 0; fy < h; fy++) {
        for (var fx = 0; fx < w; fx++) {
          if (ink[fy * w + fx] !== 2) continue;
          var touch = false;
          for (var oy = -1; oy <= 1 && !touch; oy++) {
            var ny = fy + oy;
            if (ny < 0 || ny >= h) continue;
            for (var ox = -1; ox <= 1; ox++) {
              var nx = fx + ox;
              if (nx >= 0 && nx < w && ink[ny * w + nx] === 1) { touch = true; break; }
            }
          }
          if (touch) fringe++;
        }
      }
    }
    // Interior share of the ink (4-neighbours all ink): ~0 for thin strokes (text, line art), high for objects.
    var inkIn = 0;
    if (inkPx) {
      for (var iy = 1; iy < h - 1; iy++) for (var ix = 1; ix < w - 1; ix++) {
        var ii = iy * w + ix;
        if (inkm[ii] && inkm[ii - 1] && inkm[ii + 1] && inkm[ii - w] && inkm[ii + w]) inkIn++;
      }
    }
    // Enclosed backdrop-coloured area: flood the backdrop in from the ring; backdrop-coloured pixels it cannot reach are
    // INSIDE the object (a white sneaker's upper, a white shirt, clear lenses). Keying those would erase the product.
    var enclosed = 0, objArea = 0, boxLight = 0, deepLight = 0;
    if (ringBg && ringN && ringBg / ringN >= RING_STUDIO) {
      var Km = ringS / ringBg - 0.03, seen = new Uint8Array(w * h), stack = [];
      for (var bx = 0; bx < w; bx++) { stack.push(bx, (h - 1) * w + bx); }
      for (var by = 1; by < h - 1; by++) { stack.push(by * w, by * w + w - 1); }
      while (stack.length) {
        var pi = stack.pop();
        if (seen[pi] || avm[pi] < Km) continue;
        seen[pi] = 1;
        var px = pi % w;
        if (px > 0) stack.push(pi - 1);
        if (px < w - 1) stack.push(pi + 1);
        if (pi >= w) stack.push(pi - w);
        if (pi < (h - 1) * w) stack.push(pi + w);
      }
      for (var q = 0; q < w * h; q++) if (!seen[q]) { objArea++; if (avm[q] >= Km) enclosed++; }
      // A sampler this small can step over a thin outline and flood a white object from outside. Second test: the box
      // around everything that is NOT backdrop; a light object leaves much of its own box backdrop-coloured
      // (white sneaker ~0.45) where a dark product with a shadow does not (eyewear ~0.17).
      var bx0 = w, bx1 = -1, by0 = h, by1 = -1;
      for (var q2 = 0; q2 < w * h; q2++) if (avm[q2] < Km) { var qx = q2 % w, qy = (q2 / w) | 0; if (qx < bx0) bx0 = qx; if (qx > bx1) bx1 = qx; if (qy < by0) by0 = qy; if (qy > by1) by1 = qy; }
      // r15: boxLight also counts the backdrop seen THROUGH a see-through object (clear demo lenses, the gap between a
      // temple and its rim): persol's variant thumbnails measured 0.31-0.34 and kept their studio plates. What marks a
      // light OBJECT surface (the sneaker's upper, a shirt) is a light AREA inside the box: backdrop-coloured pixels
      // with no object pixel within 2 samples (eyewear 0.02-0.08, white objects 0.28-0.43, a figure on a seamless 0.43).
      if (bx1 >= 0) {
        var bn = 0, bl = 0, dl = 0;
        for (var yy = by0; yy <= by1; yy++) for (var xx = bx0; xx <= bx1; xx++) {
          bn++;
          if (avm[yy * w + xx] < Km) continue;
          bl++;
          var deep = 1;
          for (var oy2 = -2; oy2 <= 2 && deep; oy2++) {
            var y3 = yy + oy2;
            if (y3 < 0 || y3 >= h) continue;
            for (var ox2 = -2; ox2 <= 2; ox2++) { var x3 = xx + ox2; if (x3 >= 0 && x3 < w && avm[y3 * w + x3] < Km) { deep = 0; break; } }
          }
          dl += deep;
        }
        boxLight = bn ? bl / bn : 0;
        deepLight = bn ? dl / bn : 0;
      }
    }
    // r11 — Object vs mark. A product cutout (eyewear, watch, bag) is ONE connected opaque body; a wordmark, icon set
    // or logo is several separate marks (letters, glyph parts). 8-connected components of the opaque mask; the
    // largest component's share of all opaque pixels. Bounded: the mask is at most 64 x 32.
    var mainBody = 0, parts = 0, bodyFill = 0;
    if (opaque) {
      var lab = new Uint8Array(w * h), cst = [], big = 0;
      for (var s0 = 0; s0 < w * h; s0++) {
        if (!opm[s0] || lab[s0]) continue;
        var n0 = 0; cst.length = 0; cst.push(s0); lab[s0] = 1;
        while (cst.length) {
          var cp = cst.pop(), cx0 = cp % w, cy0 = (cp / w) | 0; n0++;
          for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
            var nx2 = cx0 + dx, ny2 = cy0 + dy;
            if (nx2 < 0 || ny2 < 0 || nx2 >= w || ny2 >= h) continue;
            var nq = ny2 * w + nx2;
            if (opm[nq] && !lab[nq]) { lab[nq] = 1; cst.push(nq); }
          }
        }
        if (n0 >= 3) parts++;
        if (n0 > big) big = n0;
      }
      mainBody = big / opaque;
      var ox0 = w, ox1 = -1, oy0 = h, oy1 = -1;
      for (var s1 = 0; s1 < w * h; s1++) if (opm[s1]) { var sx1 = s1 % w, sy1 = (s1 / w) | 0; if (sx1 < ox0) ox0 = sx1; if (sx1 > ox1) ox1 = sx1; if (sy1 < oy0) oy0 = sy1; if (sy1 > oy1) oy1 = sy1; }
      bodyFill = ox1 >= 0 ? opaque / ((ox1 - ox0 + 1) * (oy1 - oy0 + 1)) : 0;
    }
    var achromLevels = 0, lumLevels = 0, hueCount = 0;
    for (var ab = achromBins; ab; ab >>>= 1) achromLevels += ab & 1;
    for (var lb = lumBins; lb; lb >>>= 1) lumLevels += lb & 1;
    for (var hb = hueBins; hb; hb >>>= 1) hueCount += hb & 1;
    var singleHue = hueCount <= 1 || (hueCount === 2 && ((hueBins & (hueBins << 1)) !== 0 || ((hueBins & 1) !== 0 && (hueBins & 2048) !== 0)));
    var opaqueShare = total ? opaque / total : 0;
    return {
      opaqueShare: opaqueShare,
      drift: total ? drift / total : 0,
      vanish: opaque ? vanish / opaque : 0,
      vanishChrom: vanish ? vanishC / vanish : 0,
      visible: opaque ? visible / opaque : 0,
      colour: opaque ? colour / opaque : 0,
      edgeLight: edge ? edgeLight / edge : 0,
      lumMean: opaque ? ls / opaque : 0,
      detail: dn ? dsum / dn : 0,
      lumDev: opaque ? Math.sqrt(Math.max(0, ls2 / opaque - (ls / opaque) * (ls / opaque))) : 0,
      achromLevels: achromLevels,
      lumLevels: lumLevels,
      singleHue: singleHue,
      achromDarkShare: opaque ? (achromDark - fringe) / opaque : 0,
      sparseStroke: opaqueShare < 0.28,
      ringBg: ringN ? ringBg / ringN : 0,
      ringMean: ringBg ? ringS / ringBg : 0,
      ringDev: ringBg ? Math.sqrt(Math.max(0, ringS2 / ringBg - (ringS / ringBg) * (ringS / ringBg))) : 1,
      inkShare: opaque ? inkPx / opaque : 0,
      inkBlob: inkPx ? inkIn / inkPx : 0,
      mainBody: mainBody,
      parts: parts,
      bodyFill: bodyFill,
      enclosedLight: objArea ? enclosed / objArea : 0,
      boxLight: boxLight,
      deepLight: deepLight,
      tainted: false
    };
  }
  // Continuous evidence -> one of: none-light (ink already readable: never boxed), none, invert, plate, unknown.
  // r10 — what an image laid out on a light author backdrop becomes on a dark theme:
  //   invert       achromatic flat ink (icons, monochrome marks): the ink itself flips
  //   plate        flat ink that needs its light page back (small coloured wordmarks; light glass drawn for a light page)
  //   stage        a cutout OBJECT (product photography, illustrations): it stays on the page's OLED black, rim-lit so a
  //                black frame keeps its silhouette. r9 sent these to "plate": a white box behind every product.
  //   merge        an opaque photo shot on a light studio backdrop: that backdrop was the page; it is keyed out (in-
  //                document SVG filter, no pixel read at paint time, no re-fetch) and the object is staged.
  //   none-light / none   pixels that already read on the dark page
  function logoSized(rect) { return !!rect && (rect.height < 24 || (rect.height <= 64 && rect.width >= 3 * rect.height)); }
  function isObjectCutout(st) { return st.mainBody >= 0.75 && st.parts <= 3 && st.inkBlob >= 0.5 && st.opaqueShare >= 0.12 && st.bodyFill <= 0.85; }   // a solid block filling its box is a badge or banner, not an object
  function mergeable(st) {
    // A uniform light neutral ring with real ink inside, and blob-like ink (product), not thin strokes (a document
    // screenshot keyed to black would lose its text).
    return st.ringBg >= RING_STUDIO && st.ringDev <= 0.03 && st.inkShare >= 0.03 && st.inkBlob >= 0.3 && st.enclosedLight <= 0.2 && st.deepLight <= 0.15 && !isWash(st);
  }
  function classify(st, motion, rect) {
    if (!st || st.tainted) return motion ? "none" : "unknown";
    if (st.drift > 0.2 && !motion) return "plate";   // light glass drawn for the author's backdrop: that backdrop behind it
    if (st.opaqueShare > 0.94) {
      // Opaque raster. A moving self-backed light achromatic box (white-backed spinner GIF) is inverted.
      if (motion) return (st.edgeLight > 0.8 && st.colour < 0.1) ? "invert" : "none-light";
      return mergeable(st) ? "merge" : "none-light";
    }
    if (st.vanish < 0.02) return st.visible > 0.5 ? "none-light" : "none";
    // Shaded / photographic product cutouts (monochrome or colored: eyewear, watches, apparel, swatches) are objects:
    // never photo-negative inverted, never left bare on OLED black; staged on a calm studio-gray tile for contrast & color accuracy.
    var shaded = (st.achromLevels >= 4 && st.lumDev >= 0.025 && st.detail >= 0.008) || (st.lumLevels >= 3 && st.detail >= 0.015 && st.lumDev >= 0.015);
    if (shaded) return "stage";
    if (st.colour < 0.12) return "invert";
    if (st.sparseStroke && st.singleHue && st.achromDarkShare < 0.15) return "invert";
    if (motion) return "none";
    // r51: a two-tone wordmark whose lost ink is all achromatic (grey lettering beside a brand-coloured word that still
    // reads): inverting is lossless for the grey and keeps the brand word's hue, so the whole mark turns like flat ink.
    // r53: up to half the ink may be a colour that still reads (Zillow's blue house beside its lost near-black lettering).
    if (st.vanish >= 0.02 && st.vanishChrom < 0.1 && st.colour < 0.5 && logoSized(rect)) return "invert";
    if (st.vanish >= 0.02 && st.vanishChrom < 0.1 && st.colour < 0.35) return "invert";
    // r53: a WORDMARK (wordmark-sized, several separate flat marks, few tones) whose ink is ALL lost: Zillow's near-black
    // "Zillow" beside its dark-blue house, both lost on black. Inverting with the hue turned back keeps every colour's
    // hue and makes it light, which an outline does not (the r46 outline drew a 1px rim round black letters). A colour
    // that still reads (a vivid red square beside dark lettering) is left exact: that mark keeps the outline.
    var visChrom = st.colour - st.vanish * st.vanishChrom;
    if (logoSized(rect) && st.vanish >= 0.1 && visChrom < 0.05 && st.parts >= 3 && st.lumLevels <= 4 && !isObjectCutout(st) && st.achromLevels <= 3) return "invert";
    // Flat coloured ink: a mark whose ink is lost on the current backdrop, or a wordmark-sized one, gets its light
    // backdrop back; a larger illustration whose ink still reads is an object on black.
    // A product cutout whose dark body is lost on black is an OBJECT: staged (own colours + an object-alpha rim), never
    // boxed in white. Only marks (several separate glyphs) and wordmark-sized art get their light backdrop back.
    if (isObjectCutout(st) && !logoSized(rect)) return "stage";
    return (logoSized(rect) || st.vanish >= 0.1) ? "plate" : "stage";
  }
  // r11 — unreadable (cross-origin) pixels. r10 decided by the URL's file extension, which misses .webp / .avif and
  // extension-less CDN routes (the persol gallery and its swatches) and sent white-backed JPEGs to "untouched" (bright
  // white squares on black). r11 never asks the URL whether the file has alpha: the OBJECT filter (below) is gated on
  // the pixels themselves, in the GPU, so it is identity on a photo or a text screenshot and keys only a uniform light
  // studio backdrop. The markup only has to say "this raster is a picture, not a mark": not flat vector / GIF art, not
  // wordmark- or icon-sized, not moving. Flat art and icons keep the old plate / group path.
  var FMT_FLAT = /\.(?:svgz?|gif)(?:[?#;]|$)|^data:image\/(?:svg|gif)/i;
  // r40: a product thumbnail's box: larger than a mark, smaller than a hero or a page-wide picture.
  function thumbSized(rect) { return !!rect && rect.width >= 56 && rect.height >= 56 && rect.width <= 640 && rect.height <= 640 && !logoSized(rect); }
  function iconSized(rect) { return !!rect && rect.width * rect.height < 48 * 48; }
  // r42: the size of a mark (logo, wordmark, icon), never of a product thumbnail: square-ish pictures over 64 px stay photos.
  function markSized(rect) { return !!rect && (logoSized(rect) || iconSized(rect) || (rect.width <= 64 && rect.height <= 64) || (rect.height <= 80 && rect.width >= 1.8 * rect.height && rect.width <= 400)); }
  // The author blended the image into its page with multiply (its white WAS the page): one read of the image's own
  // computed style and its parent's, both already in the layer cache for this generation (r10 walked three ancestors
  // with fresh getComputedStyle calls on every plan).
  function authorMultiplied(el, L) {
    var MB = /^(multiply|darken|color-burn)$/;
    var cs = L && L.cs;
    if (cs && ((cs.getPropertyValue("--noir-o-mbm") || "").trim() || MB.test(cs.mixBlendMode))) return true;
    var p = parentOf(el), pl = p ? layerCache.get(p) : null;
    return !!(pl && pl.g === gen && pl.cs && (pl.cs.getPropertyValue("--noir-o-mbm") || "").trim());
  }
  function structuralKind(img, src, rect, motion, L) {
    if (motion) return "none";
    if (authorMultiplied(img, L)) return "merge";
    return kindByFormat(src, rect, img);
  }
  // Which unreadable pictures are product objects is a question about the MARKUP, not the pixels: no SVG filter can
  // tell a size chart's paper or a photo's blown sky from a studio backdrop without a global statistic, and every
  // global statistic tried in a filter banded in 8-bit (r11a, STATE.md). Product pages say what they are: schema.org
  // Product (JSON-LD or microdata) or og:type product, which shops ship for search engines; swatches sit in controls.
  var DOC_WORDS = /(^|[^a-z])(size[ -]?(guide|chart)|chart|diagram|table|spec(s|ification)?|infographic|measure|dimension|instruction|manual|nutrition|label|graph|map|text|screenshot|document|receipt|guide)([^a-z]|$)/i;
  var productPage = { doc: null, val: false, at: -1e9, url: "" };
  // r33: the answer belongs to one page. r31/r32 kept a positive answer for the document's lifetime, so after a single-
  // page app moved from a product page to an article or a gallery, every photo there was still staged as a product.
  function pageUrlKey(doc) { try { var l = (doc.defaultView || window).location; return String(l.pathname) + String(l.search); } catch (_) { return ""; } }
  function pageIsProduct(doc) {
    var now = Date.now(), uk = pageUrlKey(doc);
    if (productPage.doc === doc && productPage.url === uk && (productPage.val || now - productPage.at < 1500)) return productPage.val;
    var v = false;
    try {
      var og = doc.querySelector('meta[property="og:type"]');
      v = !!(og && /product/i.test(og.getAttribute("content") || ""));
      if (!v) v = !!doc.querySelector('[itemtype*="schema.org/Product" i],[itemtype*="schema.org/IndividualProduct" i]');
      if (!v) {
        var ld = doc.querySelectorAll('script[type="application/ld+json"]');
        for (var i = 0; i < ld.length && i < 12 && !v; i++) v = /"@type"\s*:\s*(\[[^\]]*)?"(Individual)?Product(Group)?"/.test(String(ld[i].textContent).slice(0, 20000));
      }
    } catch (_) {}
    productPage.doc = doc; productPage.val = v; productPage.at = now; productPage.url = uk;
    return v;
  }
  function docLike(img, src) {
    var t = "";
    try { t = (img.getAttribute("alt") || "") + " " + (img.getAttribute("title") || "") + " " + (img.getAttribute("aria-label") || ""); } catch (_) {}
    var file = String(src || "").split(/[?#]/)[0].split("/").pop().replace(/[-_.]+/g, " ");
    return DOC_WORDS.test(t) || DOC_WORDS.test(file);
  }
  function productContext(img, rect) {
    if (!img || !img.closest) return false;
    try {
      if (img.closest('[itemtype*="schema.org/Product" i],[itemprop="image"]')) return true;
      if (rect && rect.width <= 200 && rect.height <= 200 &&
          img.closest('button,label,[role="radio"],[role="option"],[aria-pressed],[aria-checked]')) return true;   // a swatch
      return pageIsProduct(img.ownerDocument || document);
    } catch (_) { return false; }
  }
  // r14: a grid of product tiles carries prices; a slot of that grid without one (a campaign / lifestyle photo) is
  // editorial: its photo is shown as published, never keyed (r13 keyed its bright sky and skin into holes).
  // Any currency, before or after the figure (ISO codes, symbols, kr/zł/Rs/円/元/원).
  var PRICE_RE = /(?:[$€£¥₹₩₺₽₫₪฿]|\b(?:[A-Z]{3}|Rs\.?|kr|zł)\s?)\s?\d|\d[\d.,\s]*\s?(?:[$€£¥₹₩₺₽₫₪฿円元원]|\b(?:[A-Z]{3}|kr|zł|Kč|Ft|lei)\b)/;
  // gridSlot: "product" when the image sits in a repeated sibling slot (>=2 same tag.class) of a priced grid and its
  // own slot carries a price; "editorial" when its siblings carry prices and it carries none; null outside a grid.
  function gridSlot(img) {
    try {
      if (img.closest('[itemtype*="schema.org/Product" i],[itemprop="image"]')) return "product";
      for (var a = img, d = 0; a && d < 6; d++) {
        var p = parentOf(a);
        if (!p || p === document.body) return null;
        if (p.childElementCount >= 2) {
          var sig = a.tagName + "." + (typeof a.className === "string" ? a.className : ""), priced = 0, same = 0;
          for (var c = p.firstElementChild, k = 0; c && k < 40; c = c.nextElementSibling, k++) {
            if (c === a || c.tagName + "." + (typeof c.className === "string" ? c.className : "") !== sig) continue;
            same++; if (PRICE_RE.test(String(c.textContent).slice(0, 600))) priced++;
          }
          if (same >= 2 && priced >= 2) return PRICE_RE.test(String(a.textContent).slice(0, 600)) ? "product" : "editorial";
          if (same === 1 && priced >= 1 && PRICE_RE.test(String(a.textContent).slice(0, 600))) return "product";
        }
        a = p;
      }
    } catch (_) {}
    return null;
  }
  function kindByFormat(src, rect, img) {
    var u = String(src || "").slice(0, 800);
    if (FMT_FLAT.test(u)) return "unknown";             // flat vector / GIF art: the plate / group path, as before
    if (logoSized(rect) || iconSized(rect)) return "unknown";   // marks and icons: the plate / group path
    if (img === undefined) return "stage";               // (unit probes of the format rule alone)
    var slot = gridSlot(img);
    if (slot === "editorial") return "none-light";     // a campaign / lifestyle slot of a priced grid: as published
    // A priced tile is a product whatever words its alt carries ("no label", "map print", "black label").
    if (slot !== "product" && docLike(img, src)) return "none-light";   // a chart, a size guide, a document
    if (slot !== "product" && !productContext(img, rect)) return "none-light";   // a photo elsewhere: untouched, never keyed or plated
    return "stage";
  }

  // Visual group: the repeated slot an image sits in (logo strips, product grids, avatar lists).
  function groupFor(el) {
    var a = el;
    for (var d = 0; d < 6 && a; d++) {
      var p = parentOf(a);
      if (!p || p === document.body) break;
      if (p.childElementCount >= 3) {
        var sig = a.tagName + "." + (typeof a.className === "string" ? a.className : "");
        var same = 0;
        for (var c = p.firstElementChild, k = 0; c && k < 40; c = c.nextElementSibling, k++) {
          if (c.tagName + "." + (typeof c.className === "string" ? c.className : "") === sig) same++;
        }
        if (same >= 3) {
          var path = [];
          for (var q = el; q && q !== a; q = parentOf(q)) path.push(q.tagName);
          var key = sig + "|" + path.join("<");
          var m = groups.get(p);
          if (!m) { m = new Map(); groups.set(p, m); }
          var g = m.get(key);
          if (!g) { g = { level: 0, readable: false, members: new Set(), slots: same }; m.set(key, g); }
          return g;
        }
      }
      a = p;
    }
    return null;
  }
  function effective(own, g) {
    var gl = g ? g.level : 0;
    if (own === "stage" || own === "merge") return own;   // objects are never plated or inverted because a sibling was
    if (own === "unknown" && g && g.stage) return "stage";   // an unreadable member of a product row: as its readable peers
    if (own === "none-light" || own === "pending") return "none";
    if (own === "plate") return "plate";
    // r46: a row whose members need more than an inversion takes the outline together (treatPicture rule 2): the row
    // stays consistent and no member is boxed. Only "plate" itself (the backdrop of the author's copy) is a tile.
    if (own === "invert") return gl >= 2 ? "outline" : "invert";
    if (own === "none") return gl >= 1 && g.members.size > 1 ? (gl >= 2 ? "outline" : "invert") : "none";
    if (own === "unknown") return g && g.readable ? (gl >= 2 ? "outline" : gl >= 1 ? "invert" : "none") : "outline";
    if (own === "dim-photo") return g && g.cutout ? "stage" : (g && Math.max(g.slots || 0, g.members ? g.members.size : 0) >= 3 ? "dim-rim" : "dim");   // r45: dim-rim in a strip of 3+ slots
    if (own === "unread-mark") return g && g.readable ? (gl >= 2 ? "outline" : gl >= 1 ? "invert" : "none") : "outline";   // r42: never a plate
    return "none";
  }
  function decide(el, own, L, rect) {
    if (own === "pending") return;          // keep whatever is applied until the new pixels are in
    if (own === "wash" && mediaIO && (!record.get(el) || record.get(el).kind !== "wash")) {
      mediaScanned.delete(el);
      try { mediaIO.unobserve(el); mediaIO.observe(el); } catch (_) {}   // its copy is re-judged over the dimmed wash
    }
    var rec = record.get(el) || {};
    rec.kind = own; rec.motion = L.motion;
    rec.authBg = L.auth;
    record.set(el, rec);
    var g = rec.why === "store-badge" ? null : (rec.group || groupFor(el));
    if (g) {
      rec.group = g; g.members.add(el);
      // Only a member judged on the same flipped backdrop vouches for unreadable siblings (a self-backed ghost logo
      // on its own dark tile says nothing about the dark ink next to it).
      if (own !== "unknown" && own !== "unread-mark" && own !== "dim-photo" && own !== "dark-art" && own !== "backdrop" && own !== "pending" && flippedBackdrop(L)) g.readable = true;
      if (own === "stage" && flippedBackdrop(L)) g.cutout = true;   // r40: a cutout peer: unreadable members get its tile, not a dim
      if ((own === "stage" || own === "merge") && !g.stage && flippedBackdrop(L)) {
        g.stage = true;
        g.members.forEach(function (m) { if (m !== el && m.isConnected) applyVerdict(m); });
      }
      var lv = own === "plate" ? 2 : own === "invert" ? 1 : 0;
      if (lv > g.level) {
        g.level = lv;
        g.members.forEach(function (m) { if (m !== el && m.isConnected) applyVerdict(m); else if (!m.isConnected) g.members.delete(m); });
      }
    }
    if (diagEnabled && rec.why && rect && rect.width >= 16 && rect.height >= 12 && el && el.tagName && (String(el.tagName).toLowerCase() === "img" || isImageInput(el))) {
      var _sw = diagSrcTail(el);
      diagRecord("img-why", { el: diagSel(el), src: _sw || null, kind: own, why: rec.why, alt: String(el.getAttribute("alt") || "").slice(0, 40), ab: (L && L.auth) ? rgbStr(L.auth) : null, cb: (L && L.curBase) ? rgbStr(L.curBase) : null, w: Math.round(rect.width), h: Math.round(rect.height) }, "iwhy:" + diagSel(el) + ":" + _sw + ":" + own + ":" + rec.why);
    }
    if (diagEnabled && (own === "none-light" || own === "none") && rect && rect.width >= 80 && rect.height >= 80 && el && el.tagName && (String(el.tagName).toLowerCase() === "img" || isImageInput(el))) {
      var _st = diagSrcTail(el);
      diagRecord("img-skip", { el: diagSel(el), src: _st || null, kind: own, r: !flippedBackdrop(L) ? "no-flip" : "kept", ab: (L && L.auth) ? rgbStr(L.auth) : null, cb: (L && L.curOwn) ? rgbStr(L.curOwn) : null, w: Math.round(rect.width), h: Math.round(rect.height) }, "iskip:" + diagSel(el) + ":" + _st + ":" + own);
    }
    applyVerdict(el);
  }
  // Pure policy: (own evidence, visual group, motion, user mode) -> data-noir-timg value (null = untouched).
  function resolveTimg(kind, g, motion, mode, isSvg) {
    if (kind === "wash") return mode === "original" ? null : "wash";
    if (kind === "backdrop") return mode === "original" ? null : "backdrop";
    if (kind === "flip") return "invert";   // a light surface shape under copy, kept dark like every surface (all modes)
    if (kind === "uninvert") return "uninvert";   // a foreign negative that hides recoloured ink: the ink as Core drew it
    if (kind === "ink") return "ink";             // small external-sprite icon: light ink by coverage (all modes)
    if (kind === "dark-art") return null;         // r41: the author's own art for a dark page, shown as drawn (all modes)
    if (mode === "original") return null;
    var eff = effective(kind, g);
    if (motion && (eff === "plate" || eff === "outline")) eff = "none";
    if (mode === "smart") {
      if (eff === "none") return null;
      if (eff === "merge") return motion ? null : "merge";
      if (eff === "stage") return motion ? null : "stage";
      return eff;
    }
    // Explicit user modes evaluate directly from transparent/cutout eligibility so none-light shaded cutouts still respond,
    // while readable inline <svg> UI/navbar glyphs never get turned into tall opaque mat pills.
    if (eff === "none" && (kind !== "none-light" || isSvg)) return null;
    if (mode === "halo") return motion && eff === "invert" ? "invert" : "halo";
    if (mode === "neutral-pad") {
      if (eff === "invert") return "invert";
      return motion ? null : "neutral-pad";
    }
    return motion ? (eff === "invert" ? "invert" : null) : mode;
  }
  function applyVerdict(el) {
    var rec = record.get(el);
    if (!rec) return;
    var mode = getActiveTransparentMode();
    var isSvg = !!(el && el.localName && String(el.localName).toLowerCase() === "svg");
    var val = resolveTimg(rec.kind, rec.group, rec.motion, mode, isSvg);
    setTimg(el, val, val === "plate" ? rgbStr(rec.authBg || WHITE) : val === "stage" ? objectTile(mode) : val === "merge" ? "#d8dce2" : null);
  }
  function objectTile(mode) {
    if (mode === "halo") return null;
    if (mode === "neutral-pad") return "#2c2f36";
    if (mode === "light-pill") return "#e6e8ec";
    if (mode === "white-mat") return "#ffffff";
    return "#c4c8ce";
  }
  function rgbHex(c) {
    function h(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? "0" : "") + v.toString(16); }
    return "#" + h(c.r) + h(c.g) + h(c.b);
  }
  var BG_TIMG = { plate: 1, stage: 1, merge: 1, "studio-gray": 1, "light-pill": 1, "white-mat": 1, "neutral-pad": 1 };
  function setTimg(el, val, bgVal) {
    var rec = record.get(el) || {};
    var keyVal = null;
    if ((rec.timg || null) === val && (rec.timgBg || null) === bgVal && (rec.timgKey || null) === keyVal) return;
    rec.timgKey = keyVal;
    if (val && BG_TIMG[val] && !rec.ovBg) { var Lb = layerCache.get(el); rec.baseBg = Lb ? Lb.curOwn : TRANSPARENT; }
    var plateMoved = ((rec.timg === "plate") !== (val === "plate")) || ((rec.timg === "stage") !== (val === "stage")) || ((rec.timg === "merge") !== (val === "merge"));
    rec.timg = val; rec.timgBg = (val && BG_TIMG[val]) ? (bgVal || (val === "neutral-pad" ? "#2c2f36" : val === "stage" ? "#c4c8ce" : val === "merge" ? "#d8dce2" : "#e6e8ec")) : null;
    rec.ovBg = !!rec.timgBg || !!rec.bg;
    record.set(el, rec);
    // r11 — ONE write: the attribute and both custom properties land together in the same flush (r10 queued two
    // writes for the same attribute; a slice boundary between them painted the cutout with a stale key for a frame).
    var _tl = layerCache.get(el);
    writes.push({ el: el, attr: "data-noir-timg", val: val, props: [["--noir-enh-bg", (val === "plate" || val === "stage") ? bgVal : null]], _r: rec.kind || "timg", _v: rec.timgBg || null, _src: diagSrcTail(el) || null, _ab: (_tl && _tl.auth) ? rgbStr(_tl.auth) : (rec.authBg ? rgbStr(rec.authBg) : null), _cb: (_tl && _tl.curOwn) ? rgbStr(_tl.curOwn) : null });
    // A plate puts the author's backdrop back under the image: copy laid over it is re-judged in the next slice, so the
    // card and its words never disagree for a frame (full-bleed card art with unreadable pixels).
    if (plateMoved && mediaIO && el.isConnected) {
      var mr = el.getBoundingClientRect();
      if (mr.bottom > 0 && mr.top < window.innerHeight && mr.width >= 24 && mr.height >= 16) {
        mediaScanned.set(el, { g: gen, ratio: 1, queued: true });
        if (mediaQueue.indexOf(el) === -1) mediaQueue.push(el);
        schedule();
      }
    }
  }
  function runImageJob(job) {
    var el = job.el;
    if (!el || !el.isConnected) return;
    var r = regionContaining(el);
    if (r && !r.near && !job.inView) { r.gen = 0; return; }       // planned when its region comes near
    // r15b (#36): a verify job (the picture reached the viewport to have its backdrop hit-tested) keeps its ancestors'
    // layers from this generation: what it needs is the hit test, and re-reading six ancestors per picture during the
    // scroll that brought it in was most of Noir's style reads in that scroll (keyview-xo 19-103). Other jobs re-read.
    for (var a = el, d = 0; a && d < (job.inView ? 1 : 6); a = parentOf(a), d++) layerCache.delete(a);
    var L = layerOf(el);
    if (!L.cs || L.cs.display === "none") return;
    if (job.glyph) {
      if (L.media === el) planGlyph(el, L);
      planInk(el, L);
      if (/text/.test(L.cs.webkitBackgroundClip || L.cs.backgroundClip || "")) planClipText(el, L, record.get(el));
      return;
    }
    if (job.surface) { planSurface(el, L); return; }   // r48: its background picture's pixels arrived
    if (el.tagName === "IMG" || isImageInput(el)) planImage(el, L); else planSvg(el, L);
  }

  // ---------------------------------------------------------------------------------------------------
  // Model 6 — text over media (img / video / canvas / background-image): the author's colour was designed against
  // the media, which Noir leaves as is; keep it (and the author's scrims) unless a pixel sample proves a better one.
  // ---------------------------------------------------------------------------------------------------
  function registerMedia(el) {
    if (!mediaIO) return;
    try { mediaIO.observe(el); } catch (_) {}
    // Late art (lazy src, decoded after the first scan): its copy is judged again against the pixels that arrived.
    if (el.tagName === "IMG" && !mediaLoadHooked.has(el)) {
      mediaLoadHooked.add(el);
      el.addEventListener("load", function () {
        if (!active || !mediaIO) return;
        mediaScanned.delete(el);
        try { mediaIO.unobserve(el); mediaIO.observe(el); } catch (_) {}
      });
    }
  }
  // r14 — CSS art that arrives after the first pass. A lazy loader adds a class (or an inline style) that gives a tile
  // its background-image; a carousel swaps a slide's art. The element was planned without media, so the copy over it
  // was judged against Core's dark surface (light ink) and stayed light over the light art that then painted.
  // Two cheap signals, neither re-plans churn: (1) class/style changes only queue the element; a debounced sweep reads
  // its computed background-image once and acts only when a url() appeared on a box of media size; (2) a css-initiated
  // resource load sweeps the viewport (art enabled by a class on an ancestor). Nothing else is re-planned.
  var artMO = null, artPO = null, artPending = new Set(), artSweepTimer = 0, artSweepGrid = false, artSeen = new WeakMap();
  function artQueue(grid) {
    if (grid) artSweepGrid = true;
    if (!artSweepTimer) artSweepTimer = setTimeout(artSweep, 120);
  }
  function artOnMutations(muts, skip) {
    if (!active) return;
    for (var i = 0; i < muts.length; i++) {
      var t = muts[i].target;
      if (!t || t.nodeType !== 1 || (skip && muts[i].attributeName === "style" && skip.has(t))) continue;
      if (artPending.size >= 256) { artPending.clear(); artQueue(true); return; }
      artPending.add(t);
    }
    if (artPending.size) artQueue(false);
  }
  function artCheck(el, vh) {
    if (!el.isConnected || SKIP_TAGS[el.tagName] || /^(HTML|BODY|IMG|VIDEO|CANVAS)$/.test(el.tagName)) return false;
    var bi = "";
    try { bi = getComputedStyle(el).backgroundImage || ""; } catch (_) { return false; }
    var was = artSeen.get(el);
    if (was === bi) return false;
    artSeen.set(el, bi);
    if (!hasUrlImage(bi)) return false;
    var Lc = layerCache.get(el);
    // Not planned yet: its region's own pass sees the art. Planned as media already: nothing new.
    if (!Lc || (Lc.media === el && Lc.g === gen)) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 160 || r.height < 90 || r.bottom < -vh || r.top > 2 * vh) return false;
    layerCache.delete(el); mediaScanned.delete(el);
    patchNode(el);
    return true;
  }
  function artSweep() {
    artSweepTimer = 0;
    if (!active) { artPending.clear(); artSweepGrid = false; return; }
    var vh = window.innerHeight || 800, vw = window.innerWidth || 1000, any = false, t0 = now();
    var list = Array.from(artPending); artPending.clear();
    for (var i = 0; i < list.length; i++) {
      if (artCheck(list[i], vh)) any = true;
      if (now() - t0 > 3) { for (var j = i + 1; j < list.length; j++) artPending.add(list[j]); artQueue(false); break; }
    }
    if (artSweepGrid) {
      artSweepGrid = false;
      var done = new Set();
      for (var gy = 0; gy < 5; gy++) for (var gx = 0; gx < 5; gx++) {
        var st = document.elementsFromPoint((gx + 0.5) * vw / 5, (gy + 0.5) * vh / 5);
        for (var k = 0; k < st.length && k < 12; k++) {
          if (done.has(st[k])) continue;
          done.add(st[k]);
          if (artCheck(st[k], vh)) any = true;
        }
      }
    }
    if (any) schedule();
  }
  function startArtWatch() {
    if (!artMO && document.body && typeof MutationObserver !== "undefined") {
      try {
        artMO = new MutationObserver(function (m) { artOnMutations(m, null); });
        artMO.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["class", "style"] });
      } catch (_) { artMO = null; }
    }
    if (!artPO && typeof PerformanceObserver !== "undefined") {
      try {
        artPO = new PerformanceObserver(function (list) {
          if (!active) return;
          var es = list.getEntries();
          for (var i = 0; i < es.length; i++) if (es[i].initiatorType === "css") { artQueue(true); return; }
        });
        artPO.observe({ type: "resource" });
      } catch (_) { artPO = null; }
    }
  }
  function stopArtWatch() {
    if (artMO) { try { artMO.disconnect(); } catch (_) {} artMO = null; }
    if (artPO) { try { artPO.disconnect(); } catch (_) {} artPO = null; }
    if (artSweepTimer) { clearTimeout(artSweepTimer); artSweepTimer = 0; }
    artPending.clear(); artSweepGrid = false; artSeen = new WeakMap();
  }
  // Scanned once per generation per visible fraction step: a hero entering from below is rescanned as it uncovers.
  function mediaNeedsScan(el, ratio) {
    var m = mediaScanned.get(el);
    return !m || m.g !== gen || ratio > m.ratio + 0.2;
  }
  function onMediaIntersect(entries) {
    if (!active) return;
    var any = false;
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (!e.isIntersecting) continue;
      var ratio = e.intersectionRatio || 0;
      if (!mediaNeedsScan(e.target, ratio)) continue;
      mediaScanned.set(e.target, { g: gen, ratio: ratio, queued: true });
      mediaQueue.push(e.target); any = true;
    }
    if (any) schedule();
  }
  function scanMedia(M) {
    if (!M || !M.isConnected) return;
    
    releaseStaleCopy(M);
    // A CSS background image paints under its own element's content: copy inside it is copy over the media.
    var bgMedia = M.tagName !== "IMG" && M.tagName !== "VIDEO" && M.tagName !== "CANVAS" && M.tagName !== "svg" && M.tagName !== "SVG";
    if (bgMedia && bgImageFailed(M)) return;   // its url() never loaded: no media (releaseStaleCopy freed its copy)
    // r36: a broken picture (loaded, no pixels) paints nothing; copy beside it is not over media. A wave's static
    // fallback <img> whose file failed held stripe.com's headline as "unknown pixels" and restored its navy.
    if (M.tagName === "IMG" && M.complete && !M.naturalWidth) { mediaScanned.delete(M); return; }
    var r = M.getBoundingClientRect();
    var vw = window.innerWidth, vh = window.innerHeight;
    var x0 = Math.max(r.left, 0), x1 = Math.min(r.right, vw), y0 = Math.max(r.top, 0), y1 = Math.min(r.bottom, vh);
    if (x1 - x0 < 24 || y1 - y0 < 16) { mediaScanned.delete(M); return; }   // not laid out yet (lazy art): the next intersection scans it
    var seen = new Set();
    // r36: a decorative canvas / video layer is usually pointer-events:none (absent from hit stacks) and spans the
    // header too (stripe.com's wave starts under the nav bar): a denser grid with a row along its top edge, and copy
    // at a point the media's box holds counts when it paints above the media.
    var layerMedia = M.tagName === "CANVAS" || M.tagName === "VIDEO";
    var yFracs = layerMedia ? [0.04, 0.16, 0.32, 0.48, 0.64, 0.78, 0.93] : [0.16, 0.48, 0.78, 0.93], gxN = layerMedia ? 8 : 4;
    for (var gy = 0; gy < yFracs.length; gy++) {
      for (var gx = 0; gx < gxN; gx++) {
        var x = x0 + (gx + 0.5) * (x1 - x0) / gxN, y = y0 + yFracs[gy] * (y1 - y0);
        var stack = document.elementsFromPoint(x, y);
        var mi = stack.indexOf(M);
        if (mi < 0 && layerMedia && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
          for (var s0 = 0; s0 < stack.length && s0 < 8; s0++) {
            var T0 = stack[s0];
            if (T0.contains(M) || !hasDirectText(T0) || !hasCopyText(T0)) continue;
            if (!seen.has(T0) && paintsAbove(T0, M)) {
              var e0 = s0 + 1;
              while (e0 < stack.length && !stack[e0].contains(M)) e0++;
              seen.add(T0);
              toFloor(T0, planTextOverMedia(T0, M, stack.slice(s0 + 1, e0)));
            }
            break;
          }
          continue;
        }
        if (mi <= 0) continue;
        var top = stack[0];
        var cands = [];
        for (var s = 0; s < mi; s++) if (hasDirectText(stack[s]) && (bgMedia || !M.contains(stack[s]))) { cands.push(stack[s]); break; }
        if (!cands.length && top && !top.contains(M) && top.querySelectorAll) {
          var kids = top.querySelectorAll("*");
          for (var k = 0; k < kids.length && k < 60 && cands.length < 8; k++) {
            if (!hasDirectText(kids[k])) continue;
            var kb = kids[k].getBoundingClientRect();   // only copy that actually lies over the media
            if (kb.right <= x0 || kb.left >= x1 || kb.bottom <= y0 || kb.top >= y1) continue;
            cands.push(kids[k]);
          }
        }
        for (var c = 0; c < cands.length; c++) {
          if (seen.has(cands[c])) continue;
          seen.add(cands[c]);
          toFloor(cands[c], planTextOverMedia(cands[c], M, stack.slice(stack.indexOf(cands[c]) + 1, mi)));
        }
      }
    }
    // The grid only finds copy under its 12 points: a short line between rows (an eyebrow above a headline) is missed.
    // Every direct-text element of the media's own container that overlaps the media is judged at its own centre.
    var hosts = bgMedia ? [M] : [mediaHost(M, r)];
    // r36: a canvas or video drawn as a decorative layer (stripe.com's WebGL wave in .hero-section__background) has
    // no copy in its own wrappers: the headline and the buttons over it live in sibling columns of the section that
    // holds both. That section (the first ancestor clearly larger than the media's own wrappers, at most 2.5x the
    // media) is searched too.
    if ((M.tagName === "CANVAS" || M.tagName === "VIDEO") && hosts[0]) {
      var secA = r.width * r.height * 2.5;
      for (var sp2 = parentOf(hosts[0]), su2 = 0; sp2 && sp2 !== document.body && sp2 !== document.documentElement && su2 < 4; sp2 = parentOf(sp2), su2++) {
        var spr2 = sp2.getBoundingClientRect();
        if (spr2.width * spr2.height > secA) break;
        if (sp2.querySelectorAll("*").length > hosts[0].querySelectorAll("*").length) { hosts.push(sp2); break; }
      }
    }
    // r14: a background-image layer that paints under a sibling copy block (an absolutely placed art <figure>, the
    // tile's text in its own z-indexed column) holds no copy itself: its copy lives in the container they share.
    // The container is the largest ancestor no bigger than the art (a grid of such tiles is not one host).
    if (bgMedia) {
      var sh = null, ma = r.width * r.height * 1.1;
      for (var sp = parentOf(M), su = 0; sp && sp !== document.body && sp !== document.documentElement && su < 6; sp = parentOf(sp), su++) {
        var spr = sp.getBoundingClientRect();
        if (spr.width * spr.height > ma) break;
        sh = sp;
      }
      if (sh) hosts.push(sh);
    }
    for (var hi = 0; hi < hosts.length; hi++) {
      var host = hosts[hi];
      if (!host) continue;
      var all = host.querySelectorAll("*"), n = 0;
      for (var q = 0; q < all.length && q < 400 && n < 24; q++) {
        var T = all[q];
        if (seen.has(T) || T === M || (!bgMedia && M.contains(T)) || T.contains(M) || !hasDirectText(T) || !hasCopyText(T)) continue;
        var tb = T.getBoundingClientRect();
        if (tb.width < 1 || tb.height < 1 || tb.right <= x0 || tb.left >= x1 || tb.bottom <= y0 || tb.top >= y1) continue;
        n++;
        var px = Math.min(Math.max(tb.left + Math.min(tb.width, 24) / 2, x0 + 1), x1 - 1), py = Math.min(Math.max(tb.top + tb.height / 2, y0 + 1), y1 - 1);
        var st = document.elementsFromPoint(px, py), ti = st.indexOf(T), mj = st.indexOf(M);
        if (ti < 0) {
          // r40: copy that hit testing skips (pointer-events: none, so clicks reach a stretched tile link: apple.com's
          // .tile-copy-wrapper) is still painted over the art. Without this its headline was never judged and kept
          // Core's light colour on the light hero picture (r39 Safari run: "iPhone", "HomeView", "AirPods Pro 3").
          var tcs = layerOf(T).cs;
          if (!tcs || tcs.pointerEvents !== "none" || px < r.left || px > r.right || py < r.top || py > r.bottom || !paintsAbove(T, M)) continue;
          seen.add(T);
          toFloor(T, planTextOverMedia(T, M, []));
          continue;
        }
        if (mj < 0) {
          // pointer-events:none media is invisible to hit-testing: the copy is over it when the media box holds the point
          // and the media paints before the text (an earlier sibling branch of the shared host).
          if (px < r.left || px > r.right || py < r.top || py > r.bottom || !paintsAbove(T, M)) continue;
          mj = ti + 1;
          for (var z = ti + 1; z < st.length && !st[z].contains(M) && !M.contains(st[z]); z++) mj = z + 1;
        } else if (mj <= ti) continue;
        seen.add(T);
        toFloor(T, planTextOverMedia(T, M, st.slice(ti + 1, mj)));
      }
    }
    judgeBackdrop(M, r, seen);
  }
  // r48: a DECORATIVE picture laid under other content is that content's backdrop: a hero's or a card's background art
  // (stripe.com's wave behind its headline and nav, the "Embed payments" and issuing bento cards' background pictures, r47
  // Safari run). r46 showed every picture under copy as drawn ("the author paired the copy with these pixels"), which
  // is right for light copy on dark art and leaves a bright slab on the black page when the art is light. Decorative is
  // what the markup says (alt="", aria-hidden, role=presentation, a muted looping clip), never a guess from the pixels;
  // "under" is what the page paints (copy over it, or painted content over a picture that fills its card); "light" is
  // the pixels where they can be read (files, the bridge's WebGL luminance grid) and otherwise the author's own pairing
  // (dark copy laid on it, or a light page under it with no light copy on it). Such a picture is shown dimmed
  // (BACKDROP_K) and its copy is judged again against it: Core's light colour then reads, and the art still shows.
  // Pictures with a verdict of their own (staged products, plates under dark copy, dimmed photos, inverted ink) keep it.
  function decorativePicture(M) {
    var role = M.getAttribute("role");
    if (role === "presentation" || role === "none") return true;
    if (M.tagName === "IMG") { var alt = M.getAttribute("alt"); if (alt !== null && !alt.trim()) return true; }
    if (M.tagName === "VIDEO" && M.muted && M.loop && !M.controls) return true;
    for (var a = M, d = 0; a && a.nodeType === 1 && d < 8; a = parentOf(a), d++) if (a.getAttribute("aria-hidden") === "true") return true;
    return false;
  }
  // The picture's card: the first ancestor that holds something besides the picture's own wrappers (a hero's background
  // layer holds only the picture; the hero around it holds the nav and the headline too).
  function pictureCard(M) {
    var chain = new Set(), A = outerHost(M);
    chain.add(A);
    for (var up = 0; up < 10; up++) {
      var pa = parentOf(A);
      if (!pa || pa === document.body || pa === document.documentElement) return null;
      A = pa;
      for (var c = A.firstElementChild; c; c = c.nextElementSibling) if (!chain.has(c) && !c.contains(M)) return A;
      chain.add(A);
    }
    return null;
  }
  // The picture is laid as its card's background layer: it, or a wrapper below the card, is taken out of the flow
  // (absolute / fixed) and covers most of the card. A product photo in a tile sits in the flow, its badges over it.
  function backgroundLayer(M, card) {
    var cr = card.getBoundingClientRect(), ca = Math.max(1, cr.width * cr.height);
    for (var a = M, d = 0; a && a !== card && d < 8; a = parentOf(a), d++) {
      var cs = layerOf(a).cs;
      if (!cs || (cs.position !== "absolute" && cs.position !== "fixed")) continue;
      var ar = a.getBoundingClientRect();
      var w = Math.min(ar.right, cr.right) - Math.max(ar.left, cr.left), h = Math.min(ar.bottom, cr.bottom) - Math.max(ar.top, cr.top);
      if (w > 0 && h > 0 && w * h >= 0.6 * ca) return true;
    }
    return false;
  }
  // Painted content over a picture that fills most of its card (the card's graphics, title, buttons, a hero's nav): the
  // picture is that card's background. A picture beside the card's content (a product photo above its title) is not.
  function paintedOver(M, r, A) {
    var out = [];
    if (!A) return out;
    var ar = A.getBoundingClientRect(), ma = r.width * r.height;
    if (ma < 0.45 * ar.width * ar.height) return out;
    var all = A.querySelectorAll("*");
    for (var q = 0; q < all.length && q < 300 && out.length < 3; q++) {
      var T = all[q];
      if (T === M || T.contains(M) || M.contains(T) || composedContains(M, T)) continue;
      var tb = T.getBoundingClientRect(), ta = tb.width * tb.height;
      if (ta < 64) continue;
      var ow = Math.min(tb.right, r.right) - Math.max(tb.left, r.left), oh = Math.min(tb.bottom, r.bottom) - Math.max(tb.top, r.top);
      if (ow <= 0 || oh <= 0 || ow * oh < 0.6 * ta) continue;
      var TL = layerOf(T), paints = (hasDirectText(T) && hasCopyText(T)) || /^(IMG|SVG|svg|CANVAS|VIDEO)$/.test(T.tagName) || (TL.curOwn && TL.curOwn.a >= 0.3);
      if (paints && paintsAbove(T, M)) out.push(T);
    }
    return out;
  }
  function backdropIsLight(M, copies) {
    if (M.tagName === "IMG" && M.complete && M.naturalWidth) {
      var ML = layerOf(M), st = pixelStats(M, M.currentSrc || M.src || "", { cur: ML.cur, auth: ML.auth });
      if (st && st !== "defer" && !st.tainted) return st.opaqueShare >= 0.5 && st.lumMean >= 0.4;
    }
    if (M.tagName === "CANVAS") {
      var grid = M.getAttribute("data-noir-canvas-lum") || "";
      if (grid.length === 40) {
        var sum = 0, n = 0;
        for (var gi = 0; gi < 40; gi++) { var ch = grid.charAt(gi); if (ch !== "-") { sum += parseInt(ch, 16) / 15; n++; } }
        if (n >= 8) return sum / n >= 0.45;
      }
    }
    // Unreadable pixels: the author's pairing says what the art is under its copy.
    var dark = 0, light = 0;
    copies.forEach(function (T) {
      var cs = layerOf(T).cs, a = cs ? authorFg(T, cs) : null;
      if (!a || a.a <= 0.3) return;
      var l = relativeLuminance(a);
      if (l < 0.18) dark++; else if (l > 0.5) light++;
    });
    if (dark || light) return dark > light;
    var host = parentOf(outerHost(M));
    return !!host && relativeLuminance(layerOf(host).auth) > 0.6;
  }
  // The author laid its own light ground between the picture and its copy (frosted panels, stacked washes): the copy
  // reads on that ground, which the author tuned against the picture as drawn. Darkening the picture would sink it.
  function authorScrimUnder(M, copies) {
    for (var i = 0; i < copies.length && i < 3; i++) {
      var tb = textRect(copies[i]);
      if (tb.width < 1 || tb.height < 1) continue;
      var st = [];
      try { st = document.elementsFromPoint(tb.left + Math.min(tb.width, 24) / 2, tb.top + tb.height / 2); } catch (_) {}
      var ti = -1;
      for (var k = 0; k < st.length; k++) if (st[k] === copies[i] || st[k].contains(copies[i])) { ti = k; break; }
      if (ti < 0) continue;
      var scr = [];
      for (var j = ti + 1; j < st.length && j < ti + 12; j++) {
        var e = st[j];
        if (e === M || e.contains(M) || e === document.body || e === document.documentElement) break;
        if (e.contains(copies[i])) continue;
        scr.push({ auth: layerOf(e).authOwn });
      }
      // Light layers of real weight under the glyphs (r35's stacked washes come to ~0.58): the author's own ground.
      var a = 0, lum = 0;
      for (var z = scr.length - 1; z >= 0; z--) { var c = scr[z].auth; if (!c || c.a < 0.03) continue; lum = lum * (1 - c.a) + relativeLuminance(c) * c.a; a = a + c.a * (1 - a); }
      if (a >= 0.3 && lum / Math.max(a, 0.01) > 0.5) return true;
    }
    return false;
  }
  function judgeBackdrop(M, r, copies) {
    if (!themeVars || themeVars.isLightTheme || getActiveTransparentMode() === "original") return;
    var tag = M.tagName;
    if (tag !== "IMG" && tag !== "CANVAS" && tag !== "VIDEO") return;
    if (M.hasAttribute("data-noir-canvas-adapt") || (tag === "IMG" && !(M.complete && M.naturalWidth))) return;
    var rec = record.get(M) || {};
    if (rec.kind === "backdrop") return;
    // A picture is judged here only once planImage has shown it as drawn (none / none-light); the media scan can run first.
    if (tag === "IMG" ? (rec.kind !== "none" && rec.kind !== "none-light" && rec.kind !== "dim-photo") : (rec.kind && rec.kind !== "none")) return;
    if (r.width < 160 || r.height < 90 || markSized(r) || !decorativePicture(M)) return;
    var cp = [], card = pictureCard(M), over = card && backgroundLayer(M, card) ? paintedOver(M, r, card) : [];
    if (copies) copies.forEach(function (T) { cp.push(T); });
    if (rec.kind === "dim-photo" && !over.length) return;   // a light photo with a caption on it stays a (dimmed) photo
    over.forEach(function (T) { if (cp.indexOf(T) < 0 && hasDirectText(T) && hasCopyText(T)) cp.push(T); });
    if (!cp.length && !over.length) return;
    if (authorScrimUnder(M, cp)) return;
    if (!backdropIsLight(M, cp)) return;
    rec.kind = "backdrop"; rec.bdSrc = tag === "IMG" ? (M.currentSrc || M.src || "") : tag; record.set(M, rec);
    setTimg(M, "backdrop", null);
    diagRecord("lifecycle", { ev: "backdrop", el: diagSel(M), src: diagSrcTail(M) || tag, copy: cp.length }, "bd:" + diagSel(M));
    // Its copy was judged against the picture as drawn: judged again against the darkened picture (the card's copy too,
    // which hit testing reaches only through the card when the picture layer takes no pointer events).
    mediaScanned.delete(M);
    if (mediaQueue.indexOf(M) === -1) mediaQueue.push(M);
    if (card) rejudgeSubtree(card);
  }
  // r36: a decorative canvas layer under a mark is see-through at that point (the bridge's grid says so, or nobody
  // read it and it is an aria-hidden / pointer-events:none layer): the page is the mark's backdrop there. stripe.com's
  // logo strip lies inside its wave canvas's box; r35 treated every logo there as art on media and left black wordmarks
  // black on the black page.
  function layerMediaClearAt(m, x, y) {
    if (m.tagName !== "CANVAS") return false;
    var grid = m.getAttribute("data-noir-canvas-lum") || "";
    if (grid.length === 40) {
      var mr = m.getBoundingClientRect();
      if (mr.width < 1 || mr.height < 1) return false;
      var cx = Math.min(7, Math.max(0, Math.floor((x - mr.left) / (mr.width / 8)))), cy = Math.min(4, Math.max(0, Math.floor((y - mr.top) / (mr.height / 5))));
      var ch = grid.charAt(cy * 8 + cx);
      return ch === "-" || parseInt(ch, 16) / 15 < 0.12;
    }
    if (m.hasAttribute("data-noir-canvas-adapt")) return false;
    try { return !!m.closest('[aria-hidden="true"]') || getComputedStyle(m).pointerEvents === "none"; } catch (_) { return false; }
  }
  // r36: Core's copy colour reads on the theme's black on its own (3:1 there, its transparency included).
  function readsOnBlack(fg) { return !!fg && contrastRatio(blendOver(fg, fg.a, BLACK), BLACK) >= 3; }
  // r36: does copy T paint above media M? Under their nearest common ancestor, the branch with the higher z-index
  // (outermost positioned box with a numeric z-index on each side) paints later; equal levels paint in document order.
  // stripe.com's hero lays its WebGL wave in a pointer-events:none background AFTER the headline in the DOM, at
  // z-index 1 under the headline's z-index 2: document order alone said the wave covered the copy.
  function branchZ(el, stop) {
    var z = 0;
    for (var e = el; e && e !== stop; e = parentOf(e)) {
      var L = layerCache.get(e), cs = (L && L.g === gen && L.cs) || null;
      if (!cs) { try { cs = getComputedStyle(e); } catch (_) { continue; } }
      if (cs.position !== "static" && cs.zIndex !== "auto") { var v = parseInt(cs.zIndex, 10); if (!isNaN(v)) z = v; }
    }
    return z;
  }
  function paintsAbove(T, M) {
    var common = null;
    try { var rg = document.createRange(); rg.setStartBefore(T); rg.setEndAfter(M); common = rg.commonAncestorContainer; if (common && common.nodeType !== 1) common = common.parentElement; } catch (_) {}
    if (common && !common.contains(T)) { try { var rg2 = document.createRange(); rg2.setStartBefore(M); rg2.setEndAfter(T); common = rg2.commonAncestorContainer; if (common && common.nodeType !== 1) common = common.parentElement; } catch (_) {} }
    if (common) {
      var tz = branchZ(T, common), mz = branchZ(M, common);
      if (tz !== mz) return tz > mz;
    }
    return !!(M.compareDocumentPosition(T) & Node.DOCUMENT_POSITION_FOLLOWING);
  }
  // Luminance range of sampled pixels as the user sees them: optionally inverted (Noir's flip), composited over
  // `under` through their transparency, scaled by the sRGB dimming factor k.
  // r32: stage/merge are plain CSS tiles since r16 (background-color under an unfiltered picture), so the file's
  // pixels are painted as they are and only their transparency shows the tile; `under` already carries the tile.
  // The r14 model of the removed SVG key (objKeyAlpha/keyOut) judged copy against pixels nobody paints.
  function lumRange(d, inv, under, k) {
    var lo = 1, hi = 0;
    for (var i = 0; i < d.length; i += 4) {
      var a = d[i + 3] / 255, pr = d[i], pg = d[i + 1], pb = d[i + 2];
      if (inv) { var fp = flipRGB({ r: pr, g: pg, b: pb, a: 1 }); pr = fp.r; pg = fp.g; pb = fp.b; }
      pr = (pr * a + under.r * (1 - a)) * k; pg = (pg * a + under.g * (1 - a)) * k; pb = (pb * a + under.b * (1 - a)) * k;
      var lum = 0.2126 * srgbToLinear(pr / 255) + 0.7152 * srgbToLinear(pg / 255) + 0.0722 * srgbToLinear(pb / 255);
      lo = Math.min(lo, lum); hi = Math.max(hi, lum);
    }
    return hi >= lo ? { lo: lo, hi: hi } : null;
  }
  // Pixels under the copy's glyph box `tr`: { lo, hi } as rendered now, { alo, ahi } as the author drew them (no Noir
  // treatment, the author's backdrop through transparent pixels, no Noir dimming; null when unknown) and alt = Noir
  // changed what the user sees there. null = no pixel evidence.
  // r15: a control over media with no colour that reads gets its own ground, the theme background at 85% (Core's copy
  // colour stays).
  // r15b: the ground a re-judge finds under a pill may be our own (scrolled away and back: the media is scanned again);
  // it is not the author's fill, so the pill keeps it.
  function ownPillGround(T) { var r = record.get(T); return !!(r && r.scrim && T.hasAttribute("data-noir-scrim")); }
  function pillGround(T, rec) {
    var sv0 = parseColor(themeVars.bg) || BLACK, sv = rgbStr({ r: sv0.r, g: sv0.g, b: sv0.b, a: 0.85 });
    var srcP = record.get(T) || {};
    if (srcP.scrim !== sv) { srcP.scrim = sv; record.set(T, srcP); writes.push({ el: T, attr: "data-noir-scrim", val: "1", prop: "--noir-enh-bg", pval: sv }); }
    overMedia.set(T, gen);
    // r46: the copy on that ground is Core's colour; where Core never recoloured it (an unread stylesheet), it is lifted to
    // the floor over the ground (apple.com's outlined "Book a demo", dark on the dark pill).
    var tcs = getComputedStyle(T), fg = (rec && rec.fg) ? baseFgOf(T, rec) : (parseColor(tcs.webkitTextFillColor) || parseColor(tcs.color));
    var tg = aaTarget(tcs);
    if (fg && fg.a >= 0.05 && minContrastOver(fg, fg.a, [sv0]) + 0.02 < tg) {
      var lf = adaptiveContrastColor(fg, fg.a, [sv0], tg + 0.05, true);
      if (lf) { queueFg(T, rgbStr({ r: lf.r, g: lf.g, b: lf.b, a: fg.a }), fg, true); return; }
    }
    if (rec && rec.fg) queueFg(T, null);
  }
  // A control the author drew as a box over media: a visible border or a pill / rounded radius on an interactive tag.
  function el_isPill(T, cs) {
    try {
      var tgt = T, tcs = cs;
      if (!tgt.matches(INTERACTIVE_FILL_SELECTOR)) {
        var pr = parentOf(T);
        if (pr && pr.matches && pr.matches(INTERACTIVE_FILL_SELECTOR)) { tgt = pr; tcs = layerOf(pr).cs || getComputedStyle(pr); }
        else return false;
      }
      var bw = parseFloat(tcs.borderTopWidth) || 0, bc = parseColor(tcs.borderTopColor);
      return (bw >= 0.75 && bc && bc.a > 0.3) || (parseFloat(tcs.borderTopLeftRadius) || 0) >= 8;
    } catch (_) { return false; }
  }
  function mediaSample(M, tr, T) {
    var tag = M.tagName;
    if (tag === "CANVAS") {
      if (M.hasAttribute("data-noir-canvas-adapt")) return null;   // the bridge darkened it: the grid is pre-adaptation
      var grid = M.getAttribute("data-noir-canvas-lum") || "";
      if (grid.length !== 40) return null;
      var mr = M.getBoundingClientRect(), lo = 1, hi = 0, clear = 0;
      // r49: the grid is the canvas as drawn; what shows is dimmed by its brightness filters (Noir's backdrop verdict,
      // its wrappers' opacity). stripe.com's "Resources" kept the author's navy over the dimmed wave (r48 Safari run).
      var crec = record.get(M), ck = mediaDim(M, T, false);
      if (crec && crec.kind === "backdrop" && !/brightness/.test(getComputedStyle(M).filter || "")) ck *= BACKDROP_K;
      var cl = Math.pow(Math.min(1, ck), 2.2), cdim = ck < 0.97;
      for (var c = 0; c < 40; c++) {
        var cx = c % 8, cy = (c / 8) | 0;
        var l = mr.left + cx * mr.width / 8, t = mr.top + cy * mr.height / 5;
        if (l > tr.right || l + mr.width / 8 < tr.left || t > tr.bottom || t + mr.height / 5 < tr.top) continue;
        var ch = grid.charAt(c); if (ch === "-") { clear++; continue; }
        var v = parseInt(ch, 16) / 15; lo = Math.min(lo, v); hi = Math.max(hi, v);
      }
      var alo = lo, ahi = hi;
      if (hi >= lo && cdim) { lo *= cl; hi *= cl; }
      // r36: see-through cells under the copy show the page through the canvas: Noir's page now, the author's light page
      // as drawn. r35 skipped them, so copy half on stripe.com's wave and half on the page beside it was judged as if
      // it were all on the wave, and the author's navy came back over the black half.
      if (clear) {
        var pageNow = 0; try { pageNow = relativeLuminance(layerOf(M).curBase || BLACK); } catch (_) {}
        if (hi < lo) return { lo: pageNow, hi: pageNow, alo: 1, ahi: 1, alt: false };
        return { lo: Math.min(lo, pageNow), hi: Math.max(hi, pageNow), alo: alo, ahi: 1, alt: cdim };
      }
      return hi >= lo ? { lo: lo, hi: hi, alo: alo, ahi: ahi, alt: cdim } : null;
    }
    if (tag === "svg" || tag === "SVG") {
      // Core recolours SVG fills: the rendered fill is known, the author's is not.
      var sr = record.get(M), sf = svgFill(M, layerOf(M).cur, !!(sr && sr.timg === "invert"), tr);
      if (!sf) return null;
      var sk = Math.pow(mediaDim(M, T, false), 2.2);
      return { lo: clamp01(sf.lo * sk), hi: clamp01(sf.hi * sk), alo: null, ahi: null, alt: true };
    }
    if (tag === "VIDEO") return null;
    var r = M.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    var img, P, krec = record.get(M), tile = krec && krec.timg === "stage" && krec.timgBg ? parseColor(krec.timgBg) : null;
    if (tag === "IMG") {
      if (!M.complete || !M.naturalWidth) return null;
      var src = M.currentSrc || M.src || "";
      // r32: unreadable pixels of a staged object: copy over it sits either on the studio tile (through the file's
      // transparency) or on the file's own ground, which for a staged product photo is a light studio ground. Both
      // bounds are reported, so the planner needs copy that reads on the tile AND on white, not on a phantom keyed
      // ground (r14 reported the key backdrop alone; there is no key since r16).
      if (urlTainted(src)) {
        if (!tile) return null;
        var kk = Math.pow(mediaDim(M, T, false), 2.2), kl = relativeLuminance(tile) * kk;
        return { lo: kl, hi: Math.max(kl, kk), alo: null, ahi: null, alt: true };
      }
      // object-fit: fill / cover / contain placement of the file in the box (object-position centre).
      var nw = M.naturalWidth, nh = M.naturalHeight, fit = getComputedStyle(M).objectFit;
      P = { x: 0, y: 0, dw: r.width, dh: r.height };
      if (fit === "cover" || fit === "contain") {
        var sc = fit === "cover" ? Math.max(r.width / nw, r.height / nh) : Math.min(r.width / nw, r.height / nh);
        P = { dw: nw * sc, dh: nh * sc }; P.x = (r.width - P.dw) / 2; P.y = (r.height - P.dh) / 2;
      }
      img = M;
    } else {
      // A CSS background image (hero bands, cards): the copy is usually INSIDE the element that paints it.
      var mcs = getComputedStyle(M), url = glyphUrl(mcs.backgroundImage);
      if (!url || urlTainted(url)) return null;
      img = bgImage(url, M, function (w) { mediaScanned.delete(w); if (mediaQueue.indexOf(w) === -1) mediaQueue.push(w); });
      if (!img || img === "defer") return null;
      P = bgPlace(mcs, img.naturalWidth, img.naturalHeight, r.width, r.height);
      if (!P) return null;
    }
    var d = samplePlaced(img, P, Math.max(tr.left, r.left) - r.left, Math.max(tr.top, r.top) - r.top,
                         Math.min(tr.right, r.right) - r.left, Math.min(tr.bottom, r.bottom) - r.top, 16, 8);
    if (!d || d.tainted) return null;
    var mrec = record.get(M), tv = mrec && mrec.timg, inv = tv === "invert";
    var ML = layerOf(M), mUnder = tag === "IMG" ? ML.cur : ML.curBase, aUnder = tag === "IMG" ? ML.auth : blend(ML.authOwn, ML.auth);
    var under = (mrec && mrec.timgBg && !inv) ? blend(parseColor(mrec.timgBg) || WHITE, mUnder) : mUnder;
    // Dimming: every brightness() / opacity on the media and its own wrappers is what the user sees; only opacity is
    // the author's (Noir's Dim Images and wash are brightness filters).
    var k = mediaDim(M, T, false), kA = mediaDim(M, T, true);
    if (mrec && mrec.kind === "wash" && !/brightness/.test(getComputedStyle(M).filter || "")) k *= 0.1;   // verdict not flushed yet
    if (mrec && mrec.kind === "backdrop" && !/brightness/.test(getComputedStyle(M).filter || "")) k *= BACKDROP_K;
    // r49: a picture Noir multiplies into a dark surface colour (texture) shows its pixels times that colour: the band
    // under Student Aid's "We're here to help" was made dark and its copy kept the author's near-black (r48 Safari run).
    if (tag !== "IMG" && mrec && mrec.bg === "texture" && mrec.bgVal) { var tc = parseColor(mrec.bgVal); if (tc) k *= Math.max(tc.r, tc.g, tc.b) / 255; }
    var now = lumRange(d.data, inv, under, k), was = lumRange(d.data, false, aUnder, kA);
    if (!now) return null;
    var alt = inv || !!(mrec && mrec.timgBg) || k < kA * 0.97 || (was && Math.abs(was.lo - now.lo) + Math.abs(was.hi - now.hi) > 0.04);
    return { lo: now.lo, hi: now.hi, alo: was ? was.lo : null, ahi: was ? was.hi : null, alt: alt };
  }
  // Brightness filters and opacity on the media and its own wrappers (up to the copy's ancestor), sRGB factor.
  function mediaDim(M, T, opacityOnly) {
    var k = 1;
    for (var A = M, up = 0; A && A.nodeType === 1 && up < 8 && A !== document.body; A = A.parentElement, up++) {
      if (T && A !== M && A.contains(T)) break;
      var acs = getComputedStyle(A), f = acs.filter || "", bm = opacityOnly ? null : f.match(/brightness\(([\d.]+)(%?)\)/);
      if (bm) k *= parseFloat(bm[1]) / (bm[2] ? 100 : 1);
      var op = parseFloat(acs.opacity); if (op < 1) k *= op;   // over Core's dark page
    }
    return k;
  }
  // Media whose copy the media model judged: a scroll-driven class that later dims (or undims) the media through its
  // wrappers changes no observed attribute, so on scroll idle the ones in view are re-judged when their dimming moved.
  var judgedMedia = [];
  function noteJudgedMedia(M, T) {
    for (var i = 0; i < judgedMedia.length; i++) if (judgedMedia[i].m === M) { judgedMedia[i].k = mediaDim(M, T); judgedMedia[i].t = T; return; }
    if (judgedMedia.length >= 48) judgedMedia.shift();
    judgedMedia.push({ m: M, t: T, k: mediaDim(M, T) });
  }
  var scrollIdleTimer = 0;
  function onScrollIdle() {
    scrollIdleTimer = 0;
    if (!active) return;
    auditCoverage();
    setTimeout(repairSweep, 600);
    setTimeout(screenRescan, 300); finalSoon();
    if (diagEnabled) setTimeout(diagAudit, 1500);
    if (!mediaIO) return;
    var vh = window.innerHeight, any = false;
    judgedMedia = judgedMedia.filter(function (j) { return j.m.isConnected && j.t.isConnected; });
    for (var i = 0; i < judgedMedia.length; i++) {
      var j = judgedMedia[i], r = j.m.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) continue;
      var k = mediaDim(j.m, j.t);
      if (Math.abs(k - j.k) < 0.04) continue;
      j.k = k; mediaScanned.delete(j.m); mediaQueue.push(j.m); any = true;
    }
    if (any) schedule();
  }
  function onScrollForMedia() {
    if (!active) return;
    if (scrollIdleTimer) clearTimeout(scrollIdleTimer);
    scrollIdleTimer = setTimeout(onScrollIdle, 160);
  }
  // A background raster lies under the copy only when it tiles across the box or is sized to fill it (an icon pinned
  // beside the label does not).
  // r50: a small box's own picture lies under its copy when it tiles, fills the box (cover, 100%, contain) or is sized
  // in pixels to cover the copy where it is placed. A badge link sized "150px 44px" (an app-store badge with its words
  // on it) was missed by r49's tile/cover test, so nothing judged its copy: Core's light colour stayed on the light
  // badge (1.07:1).
  function pictureUnderCopy(ME, T) {
    var cs = getComputedStyle(ME);
    if (!/url\(/.test(cs.backgroundImage || "")) return false;
    if (rasterUnderText(cs) || /contain/.test(cs.backgroundSize || "")) return true;
    var m = (cs.backgroundSize || "").match(/^([\d.]+)px(?:\s+([\d.]+)px)?/);
    if (!m) return false;
    var b = ME.getBoundingClientRect(), W = parseFloat(m[1]), H = m[2] ? parseFloat(m[2]) : W;
    var ps = (cs.backgroundPosition || "0% 0%").split(/\s+/), off = function (v, room) { var n = parseFloat(v) || 0; return /%$/.test(v) ? room * n / 100 : n; };
    var x0 = b.left + off(ps[0] || "0%", b.width - W), y0 = b.top + off(ps[1] || ps[0] || "0%", b.height - H);
    var tr; try { var rg = document.createRange(); rg.selectNodeContents(T); tr = rg.getBoundingClientRect(); } catch (_) { return false; }
    if (!tr || tr.width < 1) return false;
    var ix = Math.max(0, Math.min(tr.right, x0 + W) - Math.max(tr.left, x0)), iy = Math.max(0, Math.min(tr.bottom, y0 + H) - Math.max(tr.top, y0));
    return ix * iy >= 0.8 * tr.width * tr.height;
  }
  function coreNegativeBg(ME) {
    var m = (getComputedStyle(ME).backgroundImage || "").match(/^url\(\s*["']?data:image\/svg\+xml;base64,([A-Za-z0-9+\/=]+)["']?\s*\)$/);
    if (!m || m[1].length > 400000) return false;
    try { return atob(m[1]).indexOf("noir-inverted-image-filter") !== -1; } catch (_) { return false; }
  }
  function rasterUnderText(cs) {
    if (!/url\(/.test(cs.backgroundImage)) return false;
    var rp = cs.backgroundRepeat || "", sz = cs.backgroundSize || "";
    return /(^|\s)(repeat|repeat-x|round|space)(\s|,|$)/.test(rp) || /cover|100%/.test(sz);
  }
  function greyOf(l) { var v = Math.round(255 * linearToSrgb(clamp01(l))); return { r: v, g: v, b: v, a: 1 }; }
  // Flat-tree ancestors of T (slot-aware: slotted copy is painted on its shadow tree's pills and badges, which hit
  // testing retargets to the host), closest first, up to the first one that holds the media.
  // A verdict against media the copy no longer overlaps (lazy art resized the layout, a slide moved on) is stale: the
  // text floor owns it again.
  var mediaTexts = new WeakMap();   // media -> copy judged against it
  function bgImageFailed(M) {
    if (M.nodeType !== 1 || /^(IMG|VIDEO|CANVAS|PICTURE|svg)$/.test(M.tagName)) return false;
    var u = glyphUrl(getComputedStyle(M).backgroundImage), e = u ? glyphImgs.get(u) : null;
    return !!(e && e.state === 2);
  }
  function staleOverMedia(T, rec) {
    var M = rec.overM;
    if (!M || !M.isConnected) return true;
    if (bgImageFailed(M)) return true;              // its url() never loaded: no media there after all
    return !mostlyOver(T, M);
  }
  // The copy's own glyph box: union of its direct text nodes' line boxes (a flex/grid container's element box can be
  // far larger than the words it paints — a centred label in a badge-sized box).
  var textRange = null;
  function textRect(T) {
    var l = 1e9, t = 1e9, r = -1e9, b = -1e9;
    try {
      if (!textRange) textRange = document.createRange();
      for (var c = T.firstChild, i = 0; c && i < 30; c = c.nextSibling, i++) {
        if (c.nodeType !== 3 || !/\S/.test(c.nodeValue)) continue;
        textRange.selectNodeContents(c);
        var q = textRange.getBoundingClientRect();
        if (q.width < 1 || q.height < 1) continue;
        l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
      }
    } catch (_) {}
    if (r <= l) return T.getBoundingClientRect();
    return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t };
  }
  // r14: an <img> with object-fit contain / scale-down / none paints its file inside its box (letterbox): copy on the
  // bars is on the box's own backdrop, not on the picture.
  // r15b (#36): object-fit is read once per picture per generation, not once per copy element tested against it.
  var fitCache = new WeakMap();
  function imgContentRect(M, b) {
    if (M.tagName !== "IMG" || !M.naturalWidth || !M.naturalHeight) return b;
    var fc = fitCache.get(M), fit = "";
    if (fc && fc.g === gen) fit = fc.f;
    else { try { fit = getComputedStyle(M).objectFit; } catch (_) {} fitCache.set(M, { g: gen, f: fit }); }
    if (fit !== "contain" && fit !== "scale-down" && fit !== "none") return b;
    var nw = M.naturalWidth, nh = M.naturalHeight, sc = Math.min(b.width / nw, b.height / nh);
    if (fit === "none") sc = 1; else if (fit === "scale-down") sc = Math.min(1, sc);
    var w = nw * sc, h = nh * sc, l = b.left + (b.width - w) / 2, t = b.top + (b.height - h) / 2;
    return { left: l, top: t, right: l + w, bottom: t + h, width: w, height: h };
  }
  // r43: the part of a media box that is actually painted: its box cut by every ancestor that clips (overflow other than
  // visible). Google Maps' place photo is a tall image in a short clipping header; its unclipped box reached over the
  // title, the rating and the action buttons below it, so they were judged as copy over the photo: the photo got the
  // author's white ground and the copy kept Google's dark grey (#1f1f1f on black, the r42 Safari run's dim title).
  function clippedRect(M, r) {
    var L = r.left, T = r.top, R = r.right, B = r.bottom;
    for (var a = parentOf(M), d = 0; a && a !== document.body && a !== document.documentElement && d < 10; a = parentOf(a), d++) {
      var cs = layerOf(a).cs;
      if (!cs) continue;
      var ox = cs.overflowX || cs.overflow, oy = cs.overflowY || cs.overflow;
      if ((ox && ox !== "visible") || (oy && oy !== "visible")) {
        var ar = a.getBoundingClientRect();
        if (ox && ox !== "visible") { L = Math.max(L, ar.left); R = Math.min(R, ar.right); }
        if (oy && oy !== "visible") { T = Math.max(T, ar.top); B = Math.min(B, ar.bottom); }
      }
      if (cs.position === "fixed") break;
    }
    if (R < L) R = L;
    if (B < T) B = T;
    return { left: L, top: T, right: R, bottom: B, width: R - L, height: B - T };
  }
  function mostlyOver(T, M) {
    var a = textRect(T), b = clippedRect(M, imgContentRect(M, M.getBoundingClientRect()));
    var ow = Math.min(a.right, b.right) - Math.max(a.left, b.left), oh = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return ow > 0 && oh > 0 && ow * oh >= 0.5 * a.width * a.height;
  }
  // r15b — an author scrim restored for copy over media is owned by that copy: when the last copy that needed it is no
  // longer over the media, the scrim goes back to Core's (a sticky frosted nav whose links were judged over a picture
  // passing under it kept the author's light glass after the page scrolled back: light nav bar on the black theme).
  function releaseCopyScrims(T, rec) {
    var els = rec && rec.scrimEls;
    if (!els) return;
    rec.scrimEls = null;
    for (var i = 0; i < els.length; i++) {
      var srec = record.get(els[i]);
      if (!srec || !srec.scrimBy) continue;
      srec.scrimBy.delete(T);
      if (!srec.scrimBy.size && srec.scrim) { srec.scrim = null; writes.push({ el: els[i], attr: "data-noir-scrim", val: null, prop: "--noir-enh-bg", pval: null }); }
    }
  }
  // Copy inside a fixed or sticky box only passes over the media that scroll under it: once the scroll stops, copy that
  // is no longer over its media is released (its scrims with it) and planned on the page again.
  var stickyOver = new Set(), stickyCheckAt = -1e9;
  function recheckStickyCopy() {
    stickyCheckAt = now();
    stickyOver.forEach(function (T) {
      var rec = record.get(T);
      if (!T.isConnected || !rec || !rec.overM) { stickyOver.delete(T); return; }
      if (!staleOverMedia(T, rec)) return;
      stickyOver.delete(T);
      var mt = mediaTexts.get(rec.overM), k = mt ? mt.indexOf(T) : -1;
      if (k >= 0) mt.splice(k, 1);
      rec.over = false; rec.overM = null; overMedia.delete(T); releaseCopyScrims(T, rec);
      layerCache.delete(T);
      var TL = layerOf(T);
      if (TL.cs && TL.cs.visibility === "visible") planText(T, TL);
    });
  }
  function releaseStaleCopy(M) {
    var mt = mediaTexts.get(M);
    if (!mt) return;
    for (var i = mt.length - 1; i >= 0; i--) {
      var T = mt[i], rec = record.get(T);
      if (!T.isConnected || !rec || rec.overM !== M) { mt.splice(i, 1); continue; }
      if (!staleOverMedia(T, rec)) continue;
      mt.splice(i, 1);
      rec.over = false; rec.overM = null; overMedia.delete(T); releaseCopyScrims(T, rec);
      layerCache.delete(T);
      var TL = layerOf(T);
      if (TL.cs && TL.cs.visibility === "visible") planText(T, TL);
    }
  }
  function composedLayersOf(T, M) {
    var out = [];
    for (var e = T.assignedSlot || parentOf(T), d = 0; e && d < 16 && e !== document.body && e !== document.documentElement; d++) {
      if (composedContains(e, M)) break;
      out.push(e);
      e = e.assignedSlot || parentOf(e);
    }
    return out;
  }
  // r40: media with no see-through pixels by its format: a JPEG picture, a JPEG CSS background, a video frame.
  function opaqueArt(M) {
    try {
      if (M.tagName === "VIDEO") return true;
      var u = M.tagName === "IMG" ? String(M.currentSrc || M.src || "") : (glyphUrl(getComputedStyle(M).backgroundImage) || "");
      return !!u && NO_ALPHA.test(u);
    } catch (_) { return false; }
  }
  // r46: dark copy Core never recoloured (its rule was in a stylesheet Core could not read) over a picture whose page
  // is now dark (the backdrop under the picture turned dark, by Core or by Noir's own lift of a missed surface):
  // apple.com's Vision Pro hero line stayed #1d1d1f over its see-through hero art once the section behind it went
  // dark. It is judged as if Core had given it the theme's light colour (the halo path lifts it to the floor).
  function coreMissedCopyOver(M, fgCur, fgAuth) {
    if (!fgCur || !fgAuth || contrastRatio(fgCur, fgAuth) > 1.15 || relativeLuminance(fgAuth) >= 0.18) return false;
    var U = layerOf(M);   // the media's own colour (lifted when Core missed it) over what is under it
    if (!(U && U.cs) || !(U.curOwn.a >= 0.5)) { var mp = parentOf(M); U = mp ? layerOf(mp) : null; }
    return !!(U && U.cs && relativeLuminance(U.cur) < 0.2 && relativeLuminance(U.auth) > 0.5);
  }
  // r50: the grounds Noir itself paints between a picture and its copy (a pill ground, a scrim, a lifted or texture
  // surface), composed over the picture's darkest and brightest shown pixels (or black and white when unknown). Null when
  // Noir paints nothing there. The copy's colour is checked against this band whatever rule proposed it.
  function noirGroundBand(T, M, lo, hi) {
    var layers = [], own = false, page = 0;
    for (var e = T, d = 0; e && e.nodeType === 1 && d < 16 && e !== document.body && !composedContains(e, M); d++) {
      var r = record.get(e), c = null;
      if (r && r.scrim && e.hasAttribute && e.hasAttribute("data-noir-scrim")) c = parseColor(r.scrim);
      else if (r && r.ovBg && r.bgVal && !r.bgLost && (r.bg === "lift" || r.bg === "mark" || r.bg === "texture" || r.bg === "swatch" || r.bg === "shade")) c = parseColor(r.bgVal);
      // r51: the grounds the page and Core paint there count as well, as they are shown now (Etsy's price pills: the
      // author's cream pill, darkened by Core, took the author's near-black price over a light photo in the r50 run).
      // Only a ground that hides most of the picture: a faint wash leaves the picture to the media model.
      else { var ecs2 = layerOf(e).cs, bc2 = ecs2 ? parseColor(ecs2.backgroundColor) : null; if (bc2 && bc2.a > 0.02 && (!ecs2.backgroundImage || ecs2.backgroundImage === "none")) { c = bc2; page = page + (1 - page) * bc2.a; } }
      if (c) { layers.push(c); if (r && (r.scrim || r.ovBg)) own = true; }
      e = e.assignedSlot || parentOf(e);
    }
    if (!layers.length || (!own && page < 0.5)) return null;
    var a = greyOf(lo), b = greyOf(hi);
    for (var i = layers.length - 1; i >= 0; i--) { a = blend(layers[i], a); b = blend(layers[i], b); }
    return [a, b];
  }
  // r51: copy the picture model hands back (a layer between it and the picture is a surface) is judged by the text floor.
  var floorGen = new WeakMap();
  function toFloor(T, res) { if (res === "floor" && T && T.isConnected) { try { var FL = layerOf(T); if (FL.cs) planText(T, FL); } catch (_) {} } }
  function planTextOverMedia(T, M, between) {
    
    // Hit-testing reaches an element through its pseudo boxes too (a stretched-link ::after covering a whole card), and
    // a paragraph's last line can graze an illustration below it: the copy is over the media only when most of its own
    // text box lies on the media's box. Otherwise the page (Core's colours) is its backdrop.
    if (!mostlyOver(T, M) || bgImageFailed(M)) return;
    if (invertedAncestor(T)) { var irec = record.get(T); if (irec && irec.fg) queueFg(T, null); return; }
    screenNoteCopy(T);
    var TL = layerOf(T);
    if (!TL.cs || TL.cs.visibility !== "visible") return;
    var rec = record.get(T);
    var fgCur = (rec && rec.fg) ? baseFgOf(T, rec) : (parseColor(TL.cs.webkitTextFillColor) || parseColor(TL.cs.color));
    if (!fgCur || fgCur.a < 0.05) return;
    var fgAuth = authorFg(T, TL.cs);
    // Layers painted between the media and the text (scrims), bottom-up.
    var scr = [], stickyCopy = false;
    var chain = between.slice();
    // Slotted copy is painted on its shadow tree's layers (web-component pills and badges), which hit testing retargets
    // to the host: they lie between the text and the media too, closest first.
    // The copy's own (composed) ancestors below the media's container are painted over the media whether or not the
    // hit stack listed them (copy found by enumeration has no stack position).
    var anc = composedLayersOf(T, M);
    for (var q = anc.length - 1; q >= 0; q--) if (chain.indexOf(anc[q]) === -1) chain.unshift(anc[q]);
    chain.unshift(T);                                // the text's own background is the layer right under its glyphs
    for (var i = chain.length - 1; i >= 0; i--) {
      var E = chain[i];
      if (E !== T && T.contains(E)) continue;
      var EL = layerOf(E);
      if (!EL.cs) continue;
      if (EL.cs.position === "fixed" || EL.cs.position === "sticky") stickyCopy = true;
      var co = EL.curOwn, ao = EL.authOwn;
      if (co.a < 0.03 && ao.a < 0.03) continue;
      // Our own pill ground (author fill transparent) is not an author scrim to restore (scrolled away and back, the
      // re-judge restored "transparent" over it and the outlined Buy fell back to 3.56:1).
      if (ao.a < 0.03 && ownPillGround(E)) continue;
      // An opaque layer between: the text sits on a surface, not on the media (the floor owns it).
      // r51: handed to the floor for real. A layer that turned opaque after the copy was judged over the picture (Etsy's
      // price pill, painted and darkened by Core after load) left the picture model's old colour on the copy: the model
      // declined and nothing else judged it (near-black prices on the dark pill in the r50 run).
      if (co.a >= 0.95 || ao.a >= 0.95) { if (rec && rec.over) { rec.over = false; rec.overM = null; overMedia.delete(T); releaseCopyScrims(T, rec); } floorGen.set(T, gen); return "floor"; }
      scr.push({ el: E, cur: co, auth: ao });
    }
    var tr = textRect(T);
    var smp = mediaSample(M, tr, T);
    // r15: unreadable media that the theme DIMS (a custom theme's image brightness) under copy the author drew dark,
    // i.e. for a light part of the picture. Nothing is known of the pixels, but that light part is now darker by the dim
    // factor, so the author's pairing no longer holds (custom Navy: the author's blue "Buy" over a white-backed photo
    // at 2.69:1). Its best case, white under the copy, dimmed, is what the copy is judged against; light copy (drawn for a
    // dark part, which dimming only helps) and undimmed media keep "no evidence".
    if (!smp && M.tagName !== "CANVAS" && M.tagName !== "VIDEO") {
      var dk0 = mediaDim(M, T, false);
      if (dk0 < 0.97 && relativeLuminance(fgAuth) < 0.18) { var wl = Math.pow(dk0, 2.2); smp = { lo: wl, hi: wl, alo: 1, ahi: 1, alt: true }; }
    }
    // r35: copy the author drew DARK straight on a see-through CSS background picture whose pixels this world cannot read
    // (a decorative wave or mesh PNG behind a section's heading, as marketing pages draw them). The author paired the
    // copy with that picture over the light page; Noir made the page black, so the picture's see-through pixels show
    // black and the restored author colour sat dark on dark (r35b fixture: 1.17:1). A section is usually page-wide, so
    // no light ground goes under the picture (a page-wide light band); the copy gets its own ground instead, the theme
    // background at 85% inside its own box (as an outlined control over a picture does), with Core's light colour. It
    // reads over any pixels the picture has, and on a black page it barely shows.
    if (!smp && M.tagName !== "IMG" && M.tagName !== "VIDEO" && M.tagName !== "CANVAS" && M.tagName !== "svg" && M.tagName !== "SVG" && !scr.length
        && !(themeVars && themeVars.isLightTheme) && TL.authOwn.a < 0.05 && (TL.curOwn.a < 0.05 || ownPillGround(T)) && relativeLuminance(fgAuth) < 0.18) {
      var bgu = glyphUrl(getComputedStyle(M).backgroundImage) || "", ML0 = layerOf(M);
      if (bgu && urlTainted(bgu) && !NO_ALPHA.test(bgu) && relativeLuminance(ML0.curBase || ML0.cur) < 0.2 && relativeLuminance(blend(ML0.authOwn, ML0.auth)) > 0.5) { pillGround(T, rec); return; }
    }
    var target = aaTarget(TL.cs);
    // r15 (benchmark #14): an outlined control laid straight on a picture whose pixels cannot be read. Nothing can show
    // that its copy reads over the art (the readable path found 1.4:1 for the "Buy" pill on a tan watch, with or without
    // Noir, and filled it), so on a dark theme it gets the same ground: the theme background at 85% inside its own box.
    if (!smp && !scr.length && TL.authOwn.a < 0.05 && (TL.curOwn.a < 0.05 || ownPillGround(T)) && el_isPill(T, TL.cs) && !(themeVars && themeVars.isLightTheme)
        && (M.tagName === "IMG" || M.tagName === "VIDEO" || M.tagName === "CANVAS" || M.tagName === "PICTURE" || M.tagName === "svg" || M.tagName === "SVG" || urlTainted(glyphUrl(getComputedStyle(M).backgroundImage) || ""))) {
      pillGround(T, rec);
      return;
    }
    function over(lumList, useAuth) {
      var out = [];
      for (var j = 0; j < lumList.length; j++) {
        var b = greyOf(lumList[j]);
        for (var k = 0; k < scr.length; k++) b = blend(useAuth ? scr[k].auth : scr[k].cur, b);
        out.push(b);
      }
      return out;
    }
    // The reference is the page without Noir: the author's copy and scrims over the media as the author drew it. The
    // floor is min(AA, that contrast). Core's colours stay when they meet it; else the author's pairing comes back
    // (exactly the no-Noir rendering when Noir left the media as drawn); only media Noir changed (dimmed, flipped,
    // plated) can need a third colour. Unknown pixels: the author's pairing, designed against this media.
    var choice = "auth", pick = null, authAA = null, halo = false;
    // r36: light copy over media whose pixels decide nothing (or that no single colour reads on): Core's light colour
    // with a dark halo. It reads on black and on bright pixels alike, where any one flat colour fails on one of them.
    var darkTheme = !(themeVars && themeVars.isLightTheme), ownClear = TL.authOwn.a < 0.05 && TL.curOwn.a < 0.05;
    if (smp) {
      var bc = over([smp.lo, smp.hi], false), ba = over([smp.lo, smp.hi], true);
      var sc = minContrastOver(fgCur, fgCur.a, bc), sa = minContrastOver(fgAuth, fgAuth.a, ba);
      var s0 = smp.alo != null ? minContrastOver(fgAuth, fgAuth.a, over([smp.alo, smp.ahi], true)) : target;
      var tgt = Math.min(target, s0);
      // The author's pairing wins when it is clearly the more legible one (r15: a light scrim kept over bright media —
      // the scrim model cannot see masks / gradients, so a "passing" Core flip can still be a grey slab or worse).
      if (sa > sc + 0.3 && sa + 0.02 >= tgt) choice = "auth";
      // r14: over media Noir changed (a flipped shape, a keyed ground) Core's colour must meet the floor itself: the
      // 0.02 slack let 4.48:1 through, which 8-bit rendering of text and fill leaves below 4.5:1 [WK, shape-copy]. The
      // adapted colour aims 0.05 above the floor for the same reason (8-bit steps move a 4.5:1 pair by up to ~0.04).
      else if (smp.alt ? sc >= tgt : sc + 0.02 >= tgt) choice = "cur";
      else if (sa + 0.02 < tgt && smp.alt) {
        var ad = adaptiveContrastColor(fgCur, fgCur.a, bc, tgt + 0.05, true);
        var sd = minContrastOver(ad, fgCur.a, bc);
        // Take the adapted colour when it reaches the floor (a small, needed step: 4.27 -> 4.5) or clearly helps.
        if (sd + 0.02 >= tgt || sd > Math.max(sc, sa) + 0.3) { choice = "adapt"; pick = ad; }
        else if (sc > sa) choice = "cur";
      }
      // r15 (OLED benchmark #14): the floor above is relative (no worse than the page without Noir). Where the chosen
      // pairing is still below AA and the same hue at another lightness reaches AA over the sampled media, the copy takes
      // that colour: legible text, the author's hue kept (an outlined "Buy" at 3.6:1 over a product tile's art).
      var chS = choice === "adapt" ? minContrastOver(pick, fgCur.a, bc) : choice === "cur" ? sc : sa;
      if (chS + 0.02 < target) {
        var baseFg = choice === "auth" ? fgAuth : (choice === "adapt" ? pick : fgCur), baseBg = choice === "auth" ? ba : bc;
        var aa = adaptiveContrastColor(baseFg, fgCur.a, baseBg, target + 0.05, true);
        // Over the author's own scrims the author's pairing is restored with its scrims (below), in the AA colour.
        if (aa && minContrastOver(aa, fgCur.a, baseBg) + 0.02 >= target) { if (choice === "auth" && scr.length) authAA = aa; else { choice = "adapt"; pick = aa; } }
        else if (!scr.length && TL.authOwn.a < 0.05 && (TL.curOwn.a < 0.05 || ownPillGround(T)) && el_isPill(T, TL.cs) && !(themeVars && themeVars.isLightTheme)) {
          // No colour reads over BOTH ends of the media under it (a "Buy" pill outlined over a tan watch on black:
          // 1.4:1 with or without Noir). A control the author drew as a box (border / pill) is filled with the theme
          // ground at 85% so its copy has a ground of its own; Core's copy colour stays.
          pillGround(T, rec);
          return;
        }
        // r36: plain copy (no box to fill) over media with both black and bright parts under it (a headline half on
        // the page, half on a hero wave): Core's light colour where it reads on the dark end, with the halo.
        else if (darkTheme && !scr.length && ownClear && readsOnBlack(fgCur) && minContrastOver(fgCur, fgCur.a, [bc[0]]) + 0.02 >= target) {
          choice = "cur"; halo = true;
        }
      }
    } else if (M.tagName === "CANVAS" && M.hasAttribute("data-noir-canvas-adapt")) {
      // A canvas the bridge darkened (its luminance grid is pre-adaptation): Core's colours, made for the dark canvas.
      // r15: only that one. A canvas nobody read (2D, or WebGL before its first frame) is drawn as the author drew it,
      // so the author's pairing is the one made for it: a Stripe-style hero's navy headline over its light gradient was
      // lightened by Core onto that light canvas (2.96:1 at best) [WK-REPRO nightmare-xo].
      choice = "cur";
    } else if (darkTheme && (M.tagName === "CANVAS" || M.tagName === "VIDEO")) {
      // r36: no pixel evidence at all: a canvas nobody read (a WebGL hero wave before the bridge's first frame, or with
      // no bridge) or a video. r15 restored the author's pairing, made for the light page; stripe.com's wave is a band
      // over a mostly see-through canvas, so its navy headline sat on the black page beside the band (1.1:1) and the
      // Google button's light glass came back as a grey slab. Core's colours stay; light plain copy gets the halo.
      choice = "cur"; halo = !scr.length && ownClear && (readsOnBlack(fgCur) || coreMissedCopyOver(M, fgCur, fgAuth));
    } else if (darkTheme && ownClear && (readsOnBlack(fgCur) || coreMissedCopyOver(M, fgCur, fgAuth))) {
      // r46: unknown pixels under the copy, one rule for pictures and CSS background pictures alike (it replaces the
      // r36/r40/r41/r45 branches). The author's pairing holds only where everything under the glyphs is the author's:
      // an opaque picture shown as drawn (JPEG, video frame), a picture standing on its restored light ground (plate,
      // studio tile), or an author scrim light and solid enough to be the copy's ground by itself. Wherever the page can
      // show through, the page is now dark and the author's dark copy vanishes there (outlook's hero, northwell's map
      // layer): Core's light colour, with the halo for the picture's light parts (none under author scrims). Light copy
      // over opaque art keeps Core's (light) colour without the halo, which read as a black outline on photos.
      var ground = authorGround(M), solid = scrimSolid(scr);
      if (!ground && !solid) { choice = "cur"; halo = !scr.length; }
      else if (!solid && relativeLuminance(fgAuth) >= 0.3) { choice = "cur"; halo = false; }
    }
    // r50: one decision per copy. Every rule above proposes a colour; it is kept only if it reads on what Noir itself
    // paints under the copy. r49's re-judge of copy over a darkened band ran the rules again with Noir's own pill ground
    // already under the copy; no rule saw that ground, the fall-through restored the author's navy, and r35b's wave copy
    // read 1.3:1 on the Mac. The pill ground, scrims and lifted or texture surfaces are composed over the picture's shown
    // range and the proposal is checked there; Core's colour, then Core's colour lifted, replace one that fails.
    var band = noirGroundBand(T, M, smp ? smp.lo : 0, smp ? smp.hi : 1);
    if (band) {
      var want = choice === "adapt" ? pick : choice === "auth" ? (authAA || fgAuth) : fgCur;
      if (minContrastOver(want, want.a == null ? 1 : want.a, band) + 0.02 < target) {
        if (minContrastOver(fgCur, fgCur.a, band) + 0.02 >= target) { choice = "cur"; halo = false; }
        else { var bd2 = adaptiveContrastColor(fgCur, fgCur.a, band, target + 0.05, true); if (bd2) { choice = "adapt"; pick = bd2; } }
      }
    }
    // r55: the proposal is checked against the ground the screen showed around the glyphs (a ground drawn by a pseudo box,
    // a see-through part of a picture Noir took for the picture): one that does not read there takes a colour that does.
    var wantS = choice === "adapt" ? pick : choice === "auth" ? (authAA || fgAuth) : (halo ? null : fgCur), fixS = wantS ? screenCheckCopy(T, wantS) : null;
    // r59: the halo is for copy whose ground cannot be known (a picture Noir cannot read, light and dark under one line).
    // When the screen shows the copy on ONE light ground (Target's cream "Deals: now just a text away" banner, r58 run: light
    // copy with the black halo read as hollow letters on cream, and the halo choice skipped the screen check), the
    // colour that reads on that ground is used, without the halo.
    if (!fixS && halo && choice === "cur") {
      var scH = screenCopy.get(T);
      if (scH && scH.g && scH.g.share >= 0.85 && relativeLuminance(scH.g) >= 0.4) { fixS = screenCheckCopy(T, fgCur); }
    }
    if (fixS) { choice = "adapt"; pick = fixS; halo = false; }
    // r66: a colour the model makes for copy over a DARK ground aims for the same crisp floor a screen fix does (7:1, large
    // copy too). The bare 3:1 for large copy put a 161 grey on the darkened card (2.98:1), and the screen was left to lift
    // it; on the Mac its read never came in time and the title stayed mid-grey (r65 run, 2.77:1).
    else if (choice === "adapt" && pick) {
      var adG = band || (smp ? over([smp.lo, smp.hi], false) : null), adDark = !!adG;
      if (adG) for (var ag = 0; ag < adG.length; ag++) if (relativeLuminance(adG[ag]) >= 0.4) adDark = false;
      if (adDark && minContrastOver(pick, 1, adG) + 0.02 < Math.max(target, 7)) { var adP = pickReadable({ r: pick.r, g: pick.g, b: pick.b, a: 1 }, adG, Math.max(target, 7), target); if (adP && minContrastOver(adP, 1, adG) > minContrastOver(pick, 1, adG)) pick = adP; }
    }
    overMedia.set(T, gen);
    if (smp) noteJudgedMedia(M, T);
    var trc = record.get(T) || {}; trc.overM = M; record.set(T, trc);
    if (stickyCopy) stickyOver.add(T);
    var mt = mediaTexts.get(M); if (!mt) { mt = []; mediaTexts.set(M, mt); }
    if (mt.indexOf(T) === -1) { if (mt.length >= 64) mt.shift(); mt.push(T); }
    if (choice === "cur") {
      if (halo) {
        var hr = record.get(T) || {}; hr.haloM = M; hr.haloG = gen; record.set(T, hr);
        // On the black part the copy must read by itself: a mid-tone Core colour (a translucent blue) is lifted, hue
        // kept, to the AA floor over the theme's background.
        var tbg = parseColor(themeVars && themeVars.bg) || BLACK, hfg = fgCur;
        var htg = Math.max(target, 4.5);   // body-text floor even for display sizes: the bright half of its line is behind a halo
        if (minContrastOver(fgCur, fgCur.a, [tbg]) + 0.02 < htg) { var hadj = adaptiveContrastColor(fgCur, fgCur.a, [tbg], htg + 0.05, true); if (hadj) hfg = { r: hadj.r, g: hadj.g, b: hadj.b, a: fgCur.a }; }
        queueFg(T, rgbStr(hfg), fgCur, true, true);
        // An author blend on the copy's own box (stripe.com's foreground headline copy is mix-blend-mode: hard-light,
        // laid over a second copy of the headline) blends the halo into the bright pixels too: the halo rule turns
        // that box's blend to normal. Its colour is its own (Core's), kept.
        for (var be = parentOf(T), bd = 0; be && bd < 3 && !be.contains(M); be = parentOf(be), bd++) {
          var bcs = layerOf(be).cs;
          if (bcs && bcs.mixBlendMode && bcs.mixBlendMode !== "normal") { var bcol = parseColor(bcs.color); if (bcol) queueFg(be, rgbStr(bcol), bcol, true, true); break; }
        }
      }
      // Copy over two media (a wave canvas and its hidden fallback picture): the halo one of them needs is kept.
      else if (rec && rec.fg && !(rec.halo && rec.haloG === gen && rec.haloM !== M && rec.haloM && rec.haloM.isConnected)) queueFg(T, null);
      return;
    }
    if (choice === "adapt") { queueFg(T, rgbStr({ r: pick.r, g: pick.g, b: pick.b, a: fgCur.a }), fgCur, true); return; }
    // r36: the author's pairing for unknown pixels under copy that another media under it (a live wave canvas) gave a
    // halo this pass: the halo reads over both and the author's dark colour does not read on the black page.
    if (!smp && !scr.length && rec && rec.halo && rec.haloG === gen && rec.haloM !== M && rec.haloM && rec.haloM.isConnected) return;
    var authStr = authAA ? rgbStr({ r: authAA.r, g: authAA.g, b: authAA.b, a: fgAuth.a }) : rgbStr(fgAuth);
    queueFg(T, authAA || contrastRatio(fgAuth, fgCur) > 1.15 ? authStr : null, fgCur, true);
    for (var s2 = 0; s2 < scr.length; s2++) {
      var S = scr[s2];
      if (contrastRatio(blend(S.auth, BLACK), blend(S.cur, BLACK)) < 1.15 && Math.abs(S.auth.a - S.cur.a) < 0.1) continue;
      var srec = record.get(S.el) || {};
      var sv = rgbStr(S.auth);
      (srec.scrimBy || (srec.scrimBy = new Set())).add(T); record.set(S.el, srec);
      var trs = record.get(T); if (trs) { if (!trs.scrimEls) trs.scrimEls = []; if (trs.scrimEls.indexOf(S.el) === -1) trs.scrimEls.push(S.el); }
      if (srec.scrim === sv) continue;
      srec.scrim = sv;
      writes.push({ el: S.el, attr: "data-noir-scrim", val: "1", prop: "--noir-enh-bg", pval: sv });
    }
  }

  // =====================================================================================================
  // Writes (end of slice). Our own attribute/inline-custom-property writes are invisible to the body observer.
  // =====================================================================================================
  function flushWrites() {
    if (!writes.length) return;
    var w = writes; writes = []; flushN++;
    var ownStyled = artMO ? new Set() : null, rootsSeen = null;
    for (var i = 0; i < w.length; i++) {
      var op = w[i], el = op.el;
      if (!el || !el.isConnected) continue;
      // r48: every shadow root Noir writes into carries Noir's sheet (tracked past the cap, restored if the component's
      // re-render removed it): an attribute in a root without the sheet changes nothing on screen.
      if (op.val != null) {
        var wr = el.getRootNode ? el.getRootNode() : null;
        if (wr && wr.nodeType === 11 && wr.host && (!rootsSeen || !rootsSeen.has(wr))) { (rootsSeen = rootsSeen || new Set()).add(wr); ensureShadowSheet(wr); }
        // r49: the component a slotted element is shown in carries the sheet too (its ::slotted() rules are honoured there).
        var asl = el.assignedSlot, sr2 = asl && asl.getRootNode ? asl.getRootNode() : null;
        if (sr2 && sr2.nodeType === 11 && sr2.host && (!rootsSeen || !rootsSeen.has(sr2))) { (rootsSeen = rootsSeen || new Set()).add(sr2); ensureShadowSheet(sr2); }
      }
      try {
        var prevAttr = el.hasAttribute(op.attr) ? el.getAttribute(op.attr) : null;
        var diagVal = op._v != null ? op._v : (op.pval != null ? op.pval : (op.props && op.props.length ? (op.props[0][1] || null) : null));
        var diagKeyTail = ":" + (prevAttr || "null") + "->" + (op.val == null ? "null" : op.val) + (op._src ? ":" + op._src : "");
        if (op.val == null) { if (prevAttr !== null) { el.removeAttribute(op.attr); if (diagEnabled && (op.attr === "data-noir-timg" || op.attr === "data-noir-surface" || op.attr === "data-noir-scrim" || op.attr === "data-noir-fg")) diagRecord("flip", { el: diagSel(el), a: op.attr, from: prevAttr, to: null, r: op._r || null, v: diagVal, src: op._src || null, ab: op._ab || null, cb: op._cb || null }, "f:" + op.attr + ":" + diagSel(el) + diagKeyTail); } }
        else if (prevAttr !== op.val) { el.setAttribute(op.attr, op.val); if (diagEnabled && (op.attr === "data-noir-timg" || op.attr === "data-noir-surface" || op.attr === "data-noir-scrim" || op.attr === "data-noir-fg")) diagRecord("flip", { el: diagSel(el), a: op.attr, from: prevAttr, to: op.val, r: op._r || null, v: diagVal, src: op._src || null, ab: op._ab || null, cb: op._cb || null }, "f:" + op.attr + ":" + diagSel(el) + diagKeyTail); }
        if (op.prop && el.style) {
          if (op.pval == null) { if (op.val == null && el.style.getPropertyValue(op.prop)) el.style.removeProperty(op.prop); }
          else if (el.style.getPropertyValue(op.prop) !== op.pval) el.style.setProperty(op.prop, op.pval);
          if (ownStyled) ownStyled.add(el);
        }
        // r49: a surface Noir had to write inline (escalateBg) follows its value, and goes with the surface.
        if (inlineBgEls.size && inlineBgEls.has(el) && (op.attr === "data-noir-surface" || op.attr === "data-noir-swatch")) {
          if (op.val == null || (op.val !== "lift" && op.val !== "mark" && op.val !== "1")) dropInlineBg(el);
          else if (op.pval) { try { el.style.setProperty("background-color", op.pval, "important"); if (op.val === "mark") el.style.setProperty("background-image", "linear-gradient(" + op.pval + ", " + op.pval + ")", "important"); else el.style.removeProperty("background-image"); } catch (_) {} }
        }
        if (op.props && el.style) {
          for (var pi = 0; pi < op.props.length; pi++) {
            var pn = op.props[pi][0], pv = op.props[pi][1];
            if (pv == null) { if (el.style.getPropertyValue(pn)) el.style.removeProperty(pn); }
            else if (el.style.getPropertyValue(pn) !== pv) el.style.setProperty(pn, pv);
          }
          if (ownStyled) ownStyled.add(el);
        }
      } catch (_) {}
    }
    if (artMO && ownStyled.size) { try { var ar = artMO.takeRecords(); if (ar.length) artOnMutations(ar, ownStyled); } catch (_) {} }
    
  }

  // =====================================================================================================
  // Observers
  // =====================================================================================================
  var OBSERVED_ATTRS = ["open", "hidden", "aria-hidden", "aria-expanded", "aria-selected", "aria-checked", "aria-current", "aria-pressed", "data-state", "src", "srcset", "disabled", "data-noir-canvas-lum", "data-noir-canvas-adapt"];
  function onMutations(muts) {
    if (!active) return;
    var any = false;
    for (var i = 0; i < muts.length; i++) {
      var m = muts[i];
      var t = m.target;
      if (m.type === "childList") {
        for (var j = 0; j < m.addedNodes.length; j++) {
          var n = m.addedNodes[j];
          if (n.nodeType === 1) { if (!SKIP_TAGS[n.tagName] && !n.hasAttribute(STYLE_ATTR)) { patchNode(n); any = true; } if (n.tagName === "SOURCE" || n.tagName === "PICTURE" || (n.querySelector && n.firstElementChild)) syncDarkSources(n.tagName === "SOURCE" ? n.parentNode : n); }
          else if (n.nodeType === 3 && t && t.nodeType === 1) { patchNode(t, true); any = true; }
        }
        // r48: a component re-render (innerHTML, a framework's reconcile) removed Noir's sheet from a shadow root it styles.
        if (t && t.nodeType === 11 && trackedShadowRoots.has(t)) {
          for (var rj = 0; rj < m.removedNodes.length; rj++) { var rn = m.removedNodes[rj]; if (rn.nodeType === 1 && rn.tagName === "STYLE" && rn.hasAttribute(STYLE_ATTR)) { ensureStyleInRoot(t, true); break; } }
        }
      } else if (m.type === "characterData") {
        if (t && t.parentElement) { patchNode(t.parentElement, true); any = true; }
      } else if (t && t.nodeType === 1) {
        // The bridge published (or changed) a canvas's pixel grid / adaptation: its copy is judged again.
        if (m.attributeName && m.attributeName.indexOf("data-noir-canvas") === 0 && mediaIO) {
          mediaScanned.delete(t);
          try { mediaIO.unobserve(t); mediaIO.observe(t); } catch (_) {}
          continue;
        }
        if (diagEnabled && (m.attributeName === "src" || m.attributeName === "srcset")) {
          var _sw = diagSrcTail(t);
          diagRecord("lifecycle", { ev: "src-swap", el: diagSel(t), attr: m.attributeName, src: _sw || null }, "swap:" + diagSel(t) + (_sw ? ":" + _sw : ""));
        }
        patchNode(t); any = true;
      }
    }
    if (any) schedule();
  }
  // Mutated content: re-plan only that subtree, only if its region is near the viewport (far regions re-plan when they
  // come near; their generation is reset). Large insertions become regions of their own.
  function patchNode(el, selfOnly) {
    var r = regionContaining(el);
    if (!r) { var p = parentOf(el); if (p) buildRegionsFor(el); return; }
    if (!selfOnly && subtreeSize(el) > REGION_MAX && el !== r.el) {
      buildRegionsFor(el);
      return;
    }
    if (r.gen !== gen) { if (r.near) enqueue(r); return; }
    if (!r.near) { r.gen = 0; return; }
    if (!r.patch) r.patch = new Set();
    r.patch.add(el);
    enqueue(r);
  }
  // Detached component roots / navigated frames must not be kept alive (SPA churn) nor block the cap for live ones.
  var lastPruneAt = 0;
  function pruneTracked(force) {
    var t = now();
    if (!force && t - lastPruneAt < 1000) return;
    lastPruneAt = t;
    trackedShadowRoots.forEach(function (sr) {
      if (sr.host && sr.host.isConnected) return;
      var o = shadowObservers.get(sr);
      if (o) { try { o.disconnect(); } catch (_) {} shadowObservers.delete(sr); }
      trackedShadowRoots.delete(sr);
    });
    trackedFrameDocs.forEach(function (d) { if (!d.defaultView) trackedFrameDocs.delete(d); });
  }
  function trackShadowRoot(sr, force) {
    if (!sr || trackedShadowRoots.has(sr)) return;
    if (trackedShadowRoots.size >= MAX_SHADOW_ROOTS && !force) { pruneTracked(true); if (trackedShadowRoots.size >= MAX_SHADOW_ROOTS) return; }
    trackedShadowRoots.add(sr);
    ensureStyleInRoot(sr, true);
    if (typeof MutationObserver !== "undefined" && !shadowObservers.has(sr)) {
      var o = new MutationObserver(onMutations);
      o.observe(sr, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: OBSERVED_ATTRS });
      shadowObservers.set(sr, o);
      watchOwnAttrs(sr);
    }
  }
  var shadowSheetNoted = new WeakSet();
  function ensureShadowSheet(sr) {
    if (!trackedShadowRoots.has(sr)) trackShadowRoot(sr, true);
    var st = null;
    try { st = sr.querySelector("style[" + STYLE_ATTR + "]"); } catch (_) {}
    if (!st) {
      ensureStyleInRoot(sr, true);
      if (!shadowSheetNoted.has(sr)) { shadowSheetNoted.add(sr); diagRecord("lifecycle", { ev: "shadow-sheet-restored", el: diagSel(sr.host) }, "ssr:" + diagSel(sr.host)); }
    } else if (!st.sheet && !shadowSheetNoted.has(sr)) {
      shadowSheetNoted.add(sr);   // the page's policy refused the sheet: recorded so the log says why nothing showed there
      diagRecord("lifecycle", { ev: "shadow-sheet-blocked", el: diagSel(sr.host) }, "ssb:" + diagSel(sr.host));
    }
  }
  function isNoirLifecycleStyle(el) {
    if (!el || el.nodeType !== 1 || el.tagName !== "STYLE" || !el.classList || !el.classList.contains("noir")) return false;
    // Incremental noir-dynamic / noir-images streaming is not a lifecycle change.
    return !(el.classList.contains("noir-dynamic") || el.classList.contains("noir-images"));
  }
  // r50: a page's component that puts its own attribute set back on a re-render takes Noir's attributes with it
  // (Etsy's "Get inspired" button: lift written, then gone with its colour, r49 Safari run). Nothing re-planned it,
  // because Noir's own attributes are not watched for planning. They are watched for that one case: an attribute that
  // Noir's record still expects, removed by someone else, is written again (a few times per element, then left).
  var ownMO = null;
  function ownExpects(el, name, rec) {
    if (!rec) return null;
    if (name === "data-noir-surface") return rec.bg && rec.bg !== "swatch" && rec.ovBg ? rec.bg : null;
    if (name === "data-noir-swatch") return rec.bg === "swatch" ? "1" : null;
    if (name === "data-noir-fg") return rec.fg ? (rec.halo ? "h" : (inlineImportant(el, "color") ? "i" : "1")) : null;
    if (name === "data-noir-timg") return rec.timg || null;
    if (name === "data-noir-scrim") return rec.scrim ? "1" : null;
    return null;
  }
  function onOwnAttrs(muts) {
    if (!active) return;
    var any = false;
    for (var i = 0; i < muts.length; i++) {
      var m = muts[i], t = m.target, n = m.attributeName;
      if (!t || t.nodeType !== 1 || m.oldValue === null || t.hasAttribute(n)) continue;
      var rec = record.get(t), want = ownExpects(t, n, rec);
      if (!want || (rec.reapply || 0) >= 6) continue;
      rec.reapply = (rec.reapply || 0) + 1;
      var prop = n === "data-noir-fg" ? "--noir-enh-fg" : (n === "data-noir-timg" ? null : "--noir-enh-bg");
      var pv = n === "data-noir-fg" ? rec.fg : (n === "data-noir-scrim" ? rec.scrim : (n === "data-noir-timg" ? null : rec.bgVal));
      writes.push({ el: t, attr: n, val: want, prop: prop, pval: pv });
      if (n === "data-noir-timg" && rec.timgBg) writes.push({ el: t, attr: n, val: want, props: [["--noir-enh-bg", rec.timgBg]] });
      if (diagEnabled) diagRecord("lifecycle", { ev: "reapplied", el: diagSel(t), a: n, n: rec.reapply }, "rea:" + n + ":" + diagSel(t));
      any = true;
    }
    if (any) flushWrites();
  }
  function watchOwnAttrs(root) {
    if (typeof MutationObserver === "undefined" || !root) return;
    if (!ownMO) ownMO = new MutationObserver(onOwnAttrs);
    try { ownMO.observe(root, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: DATA_ATTRS }); } catch (_) {}
  }
  function startObservers() {
    watchOwnAttrs(document.documentElement);
    if (!headObserver && document.head && typeof MutationObserver !== "undefined") {
      headObserver = new MutationObserver(function (muts) {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (m.target && m.target.nodeType === 1 && m.target.hasAttribute && m.target.hasAttribute(STYLE_ATTR)) continue;
          if (isNoirLifecycleStyle(m.target) && m.attributeName === "disabled") { scheduleActivate(); return; }
          for (var j = 0; j < (m.addedNodes ? m.addedNodes.length : 0); j++) {
            var an = m.addedNodes[j];
            if (isNoirLifecycleStyle(an)) { scheduleActivate(); return; }
            // r47: a page <style> added late (CSS-in-JS) restyles without a body mutation.
            if (an && an.nodeType === 1 && an.tagName === "STYLE" && !an.hasAttribute(STYLE_ATTR) && !(an.classList && an.classList.contains("noir"))) restyled(false);
            // r51: a stylesheet <link> added late restyles once it has loaded (not when it is inserted).
            if (an && an.nodeType === 1 && an.tagName === "LINK" && /stylesheet/i.test(an.rel || "") && !an.hasAttribute(STYLE_ATTR)) an.addEventListener("load", function () { if (active) restyled(false); }, { once: true });
          }
          for (var k = 0; k < (m.removedNodes ? m.removedNodes.length : 0); k++) if (isNoirLifecycleStyle(m.removedNodes[k])) { scheduleActivate(); return; }
        }
      });
      headObserver.observe(document.head, { childList: true, subtree: false, attributes: true, attributeFilter: ["disabled"] });
    }
    if (!bodyObserver && document.body && typeof MutationObserver !== "undefined") {
      bodyObserver = new MutationObserver(onMutations);
      // No style/class across the body: animation and hover churn must never re-plan anything.
      bodyObserver.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: OBSERVED_ATTRS });
      observedBody = document.body;
    } else if (bodyObserver && document.body && observedBody !== document.body) {
      // r45: the page replaced <body> itself (a results page swapped in after load: tools.usps.com's tracking page in the
      // r44 Safari run logged no plan at all). The observer still watched the detached old body and the regions were
      // the old body's, so nothing on the new one was ever judged. Watch the new body and plan it from scratch.
      try { bodyObserver.disconnect(); } catch (_) {}
      bodyObserver.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: OBSERVED_ATTRS });
      observedBody = document.body; bodySwapped = true;
    }
    if (!rootObserver && document.documentElement && typeof MutationObserver !== "undefined") {
      rootObserver = new MutationObserver(function () {
        if (!active || !document.body || document.body === observedBody) return;
        startObservers();
        if (bodySwapped) { bodySwapped = false; gen++; buildRegionsFor(document.body); requeueNear(); diagRecord("lifecycle", { ev: "body-swap" }, "body-swap"); schedule(); }
      });
      rootObserver.observe(document.documentElement, { childList: true });
    }
    startArtWatch();
    if (!window.__noirEnhListenersHooked) {
      window.__noirEnhListenersHooked = true;
      // Images: (re)plan on load (responsive srcset swaps included).
      document.addEventListener("load", function (ev) {
        var t = ev && ev.target;
        if (!active || !t || t.tagName !== "IMG") return;
        imageJobs.push({ el: t }); schedule();
      }, { capture: true, passive: true });
      // State toggles that only change class/style (menus, tabs, accordions) end in a transition or an animation:
      // re-plan the element that changed (never on every frame).
      var replanTarget = function (ev) {
        var t = ev && ev.target;
        if (!active || !t || t.nodeType !== 1) return;
        animTargetsAt = 0;   // the motion set changed with this event: re-read it for the re-plan
        patchNode(t); schedule();
      };
      document.addEventListener("transitionend", replanTarget, { capture: true, passive: true });
      document.addEventListener("animationstart", replanTarget, { capture: true, passive: true });
      document.addEventListener("animationend", replanTarget, { capture: true, passive: true });
      ["change", "click", "toggle"].forEach(function (name) {
        document.addEventListener(name, function (ev) {
          var t = ev && ev.target;
          if (!active || !t || t.nodeType !== 1) return;
          var host = (t.closest && t.closest("label, button, li, [role], details, summary, fieldset, form")) || t;
          var p = parentOf(host) || host;
          setTimeout(function () { if (active && p.isConnected) { patchNode(p); schedule(); } }, 0);
        }, { capture: true, passive: true });
      });
      // r47: hover and focus states restyle a control without a DOM change or a transition (Wordle's toolbar gear, r44/r46
      // Safari runs): the control is planned again once the state has settled, entering and leaving it.
      var STATE_HOST = "a, button, input, select, textarea, summary, label, [role=button], [role=tab], [role=menuitem], [role=link], [tabindex]";
      var stateTimers = new WeakMap();
      var replanState = function (ev) {
        var t = ev && ev.target;
        if (!active || !t || t.nodeType !== 1 || !t.closest) return;
        var host = t.closest(STATE_HOST);
        if (!host) return;
        var old = stateTimers.get(host); if (old) clearTimeout(old);
        stateTimers.set(host, setTimeout(function () { stateTimers.delete(host); if (active && host.isConnected) { animTargetsAt = 0; patchNode(host); schedule(); } }, 140));
      };
      ["focusin", "focusout", "pointerover", "pointerout"].forEach(function (name) { document.addEventListener(name, replanState, { capture: true, passive: true }); });
      window.addEventListener("pageshow", function (ev) { if (ev && ev.persisted) { themeKey = ""; activateRetryCount = 0; diagSnapshot("pageshow"); scheduleActivate(); } }, { passive: true });
      window.addEventListener("pagehide", freeSampler, { passive: true });
    }
    if (!pruneIntervalId) {
      pruneIntervalId = setInterval(function () { if (active) { pruneRegions(); auditCoverage(); repairSweep(true); diagAudit(); } }, 15000);
    }
  }
  function freeSampler() {
    textRange = null;
    if (sharedSampleCanvas) { try { sharedSampleCanvas.width = 0; sharedSampleCanvas.height = 0; } catch (_) {} }
    sharedSampleCanvas = null; sharedSampleCtx = null;
  }

  try {
    if (Element.prototype.attachShadow && !Element.prototype.attachShadow.__noirPatched) {
      var origAttachShadow = Element.prototype.attachShadow;
      var patchedAttachShadow = function (init) {
        var sr = origAttachShadow.call(this, init);
        if (sr && active && init && init.mode === "open") { var host = this; setTimeout(function () { trackShadowRoot(sr); patchNode(host); schedule(); }, 0); }
        return sr;
      };
      patchedAttachShadow.__noirPatched = true;
      Element.prototype.attachShadow = patchedAttachShadow;
    }
  } catch (_) {}
  try {
    if (!window.__noirHistoryHooked) {
      window.__noirHistoryHooked = true;
      // SPA navigation replaces content through childList mutations or delayed core hydration; unconditionally re-check activation.
      // r33: a navigation starts a fresh activation retry budget (r32 keeps the budget until an activation succeeds, so a
      // budget spent on the previous page's missing Core sheet left the next page with no retries at all).
      var onNav = function () { activateRetryCount = 0; diagSnapshot("spa-nav"); scheduleActivate(); };
      window.addEventListener("popstate", onNav, { passive: true });
      document.addEventListener("__noir_spa_nav", onNav, { passive: true });
    }
  } catch (_) {}

  // =====================================================================================================
  // Teardown
  // =====================================================================================================
  function cleanRoot(root, keepSheet) {
    if (!root) return;
    try {
      var st = root.querySelectorAll(keepSheet ? "svg[" + STYLE_ATTR + "]" : "style[" + STYLE_ATTR + "], svg[" + STYLE_ATTR + "], style.noir-layer-order");
      for (var s = 0; s < st.length; s++) if (st[s].parentNode) st[s].parentNode.removeChild(st[s]);
      var tagged = root.querySelectorAll(DATA_ATTRS.map(function (a) { return "[" + a + "]"; }).join(","));
      for (var i = 0; i < tagged.length; i++) {
        var el = tagged[i];
        // data-noir-surface="card" belongs to the bridge (closed roots); leave it.
        for (var j = 0; j < DATA_ATTRS.length; j++) {
          if (DATA_ATTRS[j] === "data-noir-surface" && el.getAttribute("data-noir-surface") === "card") continue;
          if (el.hasAttribute(DATA_ATTRS[j])) el.removeAttribute(DATA_ATTRS[j]);
        }
        if (el.style) for (var k = 0; k < INLINE_PROPS.length; k++) el.style.removeProperty(INLINE_PROPS[k]);
        if (inlineBgEls.has(el)) dropInlineBg(el);
      }
    } catch (_) {}
  }
  function teardownAll() {
    active = false;
    themeKey = ""; appliedKey = "";
    themeVars = null;
    gen++;
    cancelFrame(sliceHandle); sliceHandle = null;
    if (restyleTimer) { clearTimeout(restyleTimer); restyleTimer = null; }
    if (scrollIdleTimer) { clearTimeout(scrollIdleTimer); scrollIdleTimer = 0; }
    if (pruneIntervalId) { clearInterval(pruneIntervalId); pruneIntervalId = 0; }
    judgedMedia = [];
    restylePendingHidden = false;
    queue.length = 0; mediaQueue.length = 0; earlyMedia.clear(); imageJobs.length = 0; writes.length = 0; cursor = null;
    if (regionIO) { try { regionIO.disconnect(); } catch (_) {} regionIO = null; }
    if (mediaIO) { try { mediaIO.disconnect(); } catch (_) {} mediaIO = null; }
    stopArtWatch();
    if (ownMO) { try { ownMO.disconnect(); } catch (_) {} ownMO = null; }
    if (verifyIO) { try { verifyIO.disconnect(); } catch (_) {} verifyIO = null; }
    regions.clear(); regionOf = new WeakMap();
    layerCache = new WeakMap(); record = new WeakMap(); overMedia = new WeakMap(); mediaTexts = new WeakMap(); mediaScanned = new WeakMap(); groups = new WeakMap(); stickyOver.clear();
    imageUrlCache.clear(); colorCache.clear(); glyphImgs.clear();
    freeSampler();
    removeCspFallbackCss();
    restoreDarkSources();
    cleanRoot(document);
    trackedShadowRoots.forEach(function (sr) { cleanRoot(sr); });
    trackedShadowRoots.clear();
    trackedFrameDocs.forEach(function (fd) { cleanRoot(fd); });
    trackedFrameDocs.clear();
    shadowCssSync(true);
    if (window.__noirPrepaint) { window.__noirPrepaint.removeShield(); window.__noirPrepaint.restoreMeta(); }
  }

  // Plan everything now, synchronously, regardless of the viewport (tests and explicit repairs).
  function planAllNow() {
    activate();
    if (!active) return;
    regions.forEach(function (r) { if (r.el.isConnected && r.gen !== gen) enqueue(r); });
    var guard = 0;
    while (hasWork() && guard++ < 100000) {
      if (cursor) stepCursor(Infinity);
      else if (queue.length) startRegion(queue.shift());
      else if (imageJobs.length) runImageJob(imageJobs.shift());
      else if (mediaQueue.length) scanMedia(mediaQueue.shift());
    }
    flushWrites();
  }

  // =====================================================================================================
  // Preferences (WebExt on iOS + macOS, and the Mac App Extension)
  // =====================================================================================================
  var nativeCallbacks = new Map();
  var nativeMsgHooked = false;
  function hasSafariAppExt() { return typeof safari !== "undefined" && safari.extension && typeof safari.extension.dispatchMessage === "function"; }
  var pendingPrefsReapply = false;
  function reapplyImageModes() {
    // Mode change: update every recorded image verdict, clear stale data-noir-timg attrs, and re-scan newly eligible elements.
    var roots = [document];
    trackedShadowRoots.forEach(function (sr) { roots.push(sr); });
    for (var r = 0; r < roots.length; r++) {
      try {
        var els = roots[r].querySelectorAll("img, svg, [data-noir-timg]");
        for (var i = 0; i < els.length; i++) {
          var el = els[i];
          var rec = record.get(el);
          if (rec && rec.kind) {
            rec.timg = null;
            rec.timgBg = null;
            applyVerdict(el);
          } else if (el.hasAttribute && el.hasAttribute("data-noir-timg")) {
            writes.push({ el: el, attr: "data-noir-timg", val: null, props: [["--noir-enh-bg", null]] });
          }
        }
      } catch (_) {}
    }
    if (writes.length) flushWrites();
    if (active) {
      gen++;
      requeueNear();
      schedule();
    }
  }
  function applyPrefsUpdate(newPrefs) {
    var prevMode = getActiveTransparentMode(), prevSmear = prefs.antiSmear, prevHdr = prefs.hdrLimit;
    prefs = normalizePrefs(newPrefs);
    persistPrefsCache(themeVars);
    var changed = (prevSmear !== prefs.antiSmear || prevHdr !== prefs.hdrLimit || prevMode !== getActiveTransparentMode());
    if (!active) {
      if (changed) pendingPrefsReapply = true;
      return;
    }
    if (prevMode !== getActiveTransparentMode() || pendingPrefsReapply) {
      pendingPrefsReapply = false;
      reapplyImageModes();
    }
    if (changed) {
      diagRecord("lifecycle", { ev: "prefs-update", mode: getActiveTransparentMode(), antiSmear: !!prefs.antiSmear, hdrLimit: prefs.hdrLimit !== false }, "prefs");
      diagSnapshot("prefs-update");
      cachedCss.key = "";
      themeKey = "";
      scheduleActivate();
    }
  }
  function loadPrefs() {
    try {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get([PREFS_KEY, THEME_META_KEY], function (res) {
          if (chrome.runtime && chrome.runtime.lastError) return;
          if (res && res[THEME_META_KEY]) applyRemoteThemeMeta(res[THEME_META_KEY]);
          if (res && res[PREFS_KEY]) applyPrefsUpdate(res[PREFS_KEY]);
          else persistPrefsCache(themeVars);
        });
        if (chrome.storage.onChanged && !window.__noirCutoutStorageHooked) {
          window.__noirCutoutStorageHooked = true;
          chrome.storage.onChanged.addListener(function (changes, area) {
            if (area !== "local") return;
            if (changes[THEME_META_KEY] && changes[THEME_META_KEY].newValue) applyRemoteThemeMeta(changes[THEME_META_KEY].newValue);
            if (changes[PREFS_KEY] && changes[PREFS_KEY].newValue) applyPrefsUpdate(changes[PREFS_KEY].newValue);
          });
        }
      }
      if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage && !window.__noirCutoutRuntimeHooked) {
        window.__noirCutoutRuntimeHooked = true;
        chrome.runtime.onMessage.addListener(function (msg, _sender, sendResponse) {
          if (msg && msg.destination === "noirEnhance" && msg.type === "noirPrefsUpdated" && msg.prefs) { applyPrefsUpdate(msg.prefs); return; }
          if (msg && msg.destination === "noirDiag") {
            if (msg.type === "noirDiagExport") { sendResponse({ ok: true, payload: diagExportPayload() }); return true; }
            if (msg.type === "noirDiagClear") { diagBuf.length = 0; diagOutbox.length = 0; diagDedup.clear(); try { if (Array.isArray(window.__noirDiagBuf)) window.__noirDiagBuf.length = 0; } catch (_) {} sendResponse({ ok: true, count: 0 }); return true; }
            if (msg.type === "noirDiagSetEnabled") { diagEnabled = !!msg.enabled; if (!diagEnabled) diagOutbox.length = 0; sendResponse({ ok: true, enabled: diagEnabled }); return true; }
          }
        });
      }
      if (IS_SUBFRAME && typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
        try {
          chrome.runtime.sendMessage({ destination: "noirCsp", type: "checkSubframeDark" }, function (resp) {
            if (!chrome.runtime.lastError && resp && resp.ok && resp.active) { subframeActiveFallback = true; scheduleActivate(); }
          });
        } catch (_) {}
      }
      if (hasSafariAppExt() && safari.self && typeof safari.self.addEventListener === "function" && !nativeMsgHooked) {
        nativeMsgHooked = true;
        safari.self.addEventListener("message", function (ev) {
          try {
            if (!ev || !ev.message) return;
            var msg = ev.message;
            if (ev.name === "deliverMessageToListeners" && msg.destination === "noirEnhance" && msg.type === "noirPrefsUpdated" && msg.prefs) { applyPrefsUpdate(msg.prefs); return; }
            if (ev.name === "deliverMessageToListeners" && msg.destination === "noirDiag") { diagAppExtCommand(msg); return; }
            if (msg.callbackID && nativeCallbacks.has(msg.callbackID)) {
              var cb = nativeCallbacks.get(msg.callbackID);
              nativeCallbacks.delete(msg.callbackID);
              cb(msg.response);
            }
          } catch (_) {}
        });
        var cid = "noirEnh.getConfig." + Date.now() + "." + Math.random().toString(36).slice(2, 7);
        nativeCallbacks.set(cid, function (resp) {
          try {
            if (resp && resp.config) {
              var cfg = JSON.parse(resp.config);
              var stored = (cfg && cfg.settings && cfg.settings.noirEnhancePrefs) || (cfg && cfg.noirEnhancePrefs);
              if (stored) applyPrefsUpdate(stored);
              if (IS_SUBFRAME && cfg && cfg.settings && cfg.settings.enabled !== false) { subframeActiveFallback = true; scheduleActivate(); }
            }
          } catch (_) {}
        });
        setTimeout(function () { nativeCallbacks.delete(cid); }, 2500);
        safari.extension.dispatchMessage("getConfig", { callbackID: cid });
      }
    } catch (_) {}
  }

  // =====================================================================================================
  // Native-dark deepen (r11). Core stands down on pages that already ship a dark design (meta color-scheme dark or a
  // measured dark canvas, Patch 23) because its light->dark mapper re-tones what is already dark: brand buttons dull,
  // selected chips lose their state, tinted canvases desaturate. What such a page still lacks on an OLED screen is
  // black: its canvas is #0d1117 / #121212 / #202124. This pass replaces exactly one colour, the page's own canvas
  // colour, with the theme's black, on the canvas and on large non-interactive surfaces painted in that same colour.
  // Every other colour (cards, controls, borders, text, brand and state colours) is left as authored, so every
  // text/background pair on the canvas only gains contrast (light text on a darker ground) and the surface hierarchy
  // is kept (cards were lighter than the canvas and still are). Interactive or pointer elements keep their colour so
  // author :hover/:active states are never overridden. Bounded: rAF slices <= 2.8ms, display:none subtrees skipped.
  // =====================================================================================================
  var deep = null;
  var DEEP_ATTR = "data-noir-deep";
  var DEEP_TAGS = /^(A|BUTTON|INPUT|TEXTAREA|SELECT|OPTION|LABEL|SUMMARY|DETAILS|IMG|VIDEO|CANVAS|PICTURE|IFRAME|SVG|EMBED|OBJECT)$/i;
  var DEEP_ROLES = /^(button|link|tab|menuitem|menuitemcheckbox|menuitemradio|option|switch|checkbox|radio|slider|textbox|searchbox|combobox|treeitem|gridcell)$/;
  function deepTarget() {
    try {
      var cs = window.__noirCoreState, nd = cs && cs.active === false && cs.nd;
      var h = document.documentElement;
      if (!nd || !h || h.getAttribute("data-noir-native-dark") !== "1") return null;
      var t = parseColor("#" + String(nd.backgroundColor || "").replace(/^#/, ""));
      if (!t) return null;
      // A neutral dark theme (Dark #111517, Black #000000) is an OLED theme: Core maps canvases to black under it, so
      // the deepen target is black too. A tinted theme (custom navy) deepens to its own colour.
      if (Math.max(t.r, t.g, t.b) - Math.min(t.r, t.g, t.b) <= 12 && relativeLuminance(t) <= 0.012) {
        var k = prefs.antiSmear ? 1 : 0; t = { r: k, g: k, b: k, a: 1 };
      }
      return { r: t.r, g: t.g, b: t.b, a: 1 };
    } catch (_) { return null; }
  }
  function deepOpaque(c) {
    var bg = parseColor(c.backgroundColor);
    if (!bg || bg.a < 0.98) return null;
    if (c.backgroundImage && c.backgroundImage !== "none") return null;
    return bg;
  }
  function deepSame(a, b) { return Math.abs(a.r - b.r) <= 4 && Math.abs(a.g - b.g) <= 4 && Math.abs(a.b - b.b) <= 4; }
  function deepCss() { var t = deep.t; return "[" + DEEP_ATTR + "]{background-color:rgb(" + t.r + "," + t.g + "," + t.b + ")!important}[" + ND_FG + "]{color:var(--noir-nd-fg)!important;-webkit-text-fill-color:var(--noir-nd-fg)!important}[" + ND_FG + "=\"g\"]{color:inherit!important;-webkit-text-fill-color:transparent!important;background-image:var(--noir-nd-fg)!important}[" + ND_FG + "=\"i\"]{color:inherit!important;-webkit-text-fill-color:inherit!important;background-color:var(--noir-nd-fg)!important}"; }
  // r15 — the legibility floor on pages Core stands down for (OLED benchmark #14). The page's own dark design is kept,
  // but text the AUTHOR left below WCAG on its own dark ground (a navy heading on a near-black card, dark-green
  // -webkit-text-fill copy on black) is the one thing Noir still owns there: it gets the smallest lightness change, hue
  // kept, that reaches 4.5:1 (3:1 large). Never darkens, never touches text over a picture or a gradient (its ground is
  // unknown here), never touches text that already reads. Same rAF slices as the deepen pass.
  var ND_FG = "data-noir-ndfg";
  // The opaque ground under an element (translucent layers composited), null over a picture or gradient. Memoised per
  // element for the life of one mutation batch, so a pass costs one style read per element, not one per ancestor.
  function ndGround(a, cs) {
    if (!a || a.nodeType !== 1) return deep.t;
    if (deep.gnd.has(a)) return deep.gnd.get(a);
    var ac = cs || getComputedStyle(a), g;
    if (ac.backgroundImage && ac.backgroundImage !== "none") g = null;
    else {
      var ab = parseColor(ac.backgroundColor);
      if (ab && ab.a >= 0.98) g = a.hasAttribute(DEEP_ATTR) ? deep.t : ab;
      else if (a === document.documentElement) g = deep.t;
      else {
        var under = ndGround(a.parentElement || (a.getRootNode && a.getRootNode().host) || null, null);
        g = under && ab && ab.a > 0.02 ? blendOver(ab, ab.a, under) : under;
      }
    }
    deep.gnd.set(a, g);
    return g;
  }
  function ndTextFloor(e, c) {
    var had = e.hasAttribute(ND_FG);
    if (had) { e.removeAttribute(ND_FG); c = getComputedStyle(e); }
    var want = null, kind = "";
    try {
      var direct = false;
      for (var n = e.firstChild, k = 0; n && k < 40; n = n.nextSibling, k++) if (n.nodeType === 3 && n.nodeValue.trim()) { direct = true; break; }
      var clip = /text/.test(c.webkitBackgroundClip || c.backgroundClip || ""), mask = (c.webkitMaskImage && c.webkitMaskImage !== "none") || (c.maskImage && c.maskImage !== "none");
      if (c.visibility === "visible" && !(parseFloat(c.opacity) < 0.05) && ((direct && !clip) || (direct && clip) || (mask && !direct))) {
        var fs = parseColor(c.webkitTextFillColor), fg = fs && fs.a > 0.05 ? fs : parseColor(c.color);
        var bg = ndGround((clip || mask) ? e.parentElement : e, (clip || mask) ? null : c);
        if (bg && relativeLuminance(bg) < 0.2 && clip && direct) {
          // a background-clip:text gradient whose stops are all lost on the dark ground: the gradient lifted in OKLCH
          var stops = (c.backgroundImage.match(/rgba?\([^)]+\)|oklch\([^)]+\)|oklab\([^)]+\)|color\([^)]+\)|#[0-9a-fA-F]{3,8}\b/g) || []).map(parseColor).filter(Boolean);
          if (stops.length && stops.every(function (q) { return contrastRatio(blendOver(q, q.a, bg), bg) < 3; })) {
            var lg = liftTextGradientOklch(c.backgroundImage);
            if (lg) { want = lg; kind = "g"; }
          }
          fg = null;
        } else if (bg && relativeLuminance(bg) < 0.2 && mask && !direct) {
          // a CSS mask-image icon painted by its background-color: non-text ink, 3:1 (WCAG 1.4.11)
          var ink = parseColor(c.backgroundColor);
          if (ink && ink.a > 0.5 && contrastRatio(blendOver(ink, ink.a, bg), bg) < 3) {
            var ni = adaptiveContrastColor(ink, ink.a, [bg], 3.05, true);
            if (ni && relativeLuminance(ni) > relativeLuminance(blendOver(ink, ink.a, bg))) { want = rgbStr(ni); kind = "i"; }
          }
          fg = null;
        }
        if (fg && bg && fg.a > 0.05) {
          var sz = parseFloat(c.fontSize) || 16, wt = parseInt(c.fontWeight, 10) || 400;
          var tgt = (sz >= 24 || (sz >= 18.66 && wt >= 700)) ? 3 : 4.5;
          if (relativeLuminance(bg) < 0.2 && contrastRatio(blendOver(fg, fg.a, bg), bg) < tgt) {
            var nc = adaptiveContrastColor(fg, fg.a, [bg], tgt + 0.05, true);
            if (nc && relativeLuminance(nc) > relativeLuminance(blendOver(fg, fg.a, bg))) want = rgbStr(nc);
          }
        }
      }
    } catch (_) {}
    if (want) { if (e.style.getPropertyValue("--noir-nd-fg") !== want) { deep.selfw.add(e); e.style.setProperty("--noir-nd-fg", want); } e.setAttribute(ND_FG, kind); deep.ndfg.add(e); }
    else if (had) { deep.selfw.add(e); e.style.removeProperty("--noir-nd-fg"); deep.ndfg.delete(e); }
  }
  function deepStyleIn(root) {
    if (deep.roots.has(root)) return;
    try {
      var st = (root.ownerDocument || root).createElement("style");
      st.setAttribute("data-noir-deep-css", "");
      st.textContent = deepCss();
      if (root === document) (document.head || document.documentElement).appendChild(st); else root.appendChild(st);
      deep.roots.set(root, st);
      if (root === document && cspBlockedInlineStyle) deepCspFallback();
    } catch (_) {}
  }
  // A page CSP without 'unsafe-inline' styles drops the <style>: the background page injects the same rule instead
  // (the channel enhance itself uses; enhance's own sheet is never present while the page is being deepened).
  function deepCspFallback() {
    if (!deep || deep.csp || typeof chrome === "undefined" || !chrome.runtime || !chrome.runtime.sendMessage) return;
    deep.csp = true;
    try { chrome.runtime.sendMessage({ destination: "noirCsp", type: "insertCSS", css: deepCss() }, function () { void chrome.runtime.lastError; }); } catch (_) {}
  }
  function deepMark(e) {
    e.setAttribute(DEEP_ATTR, "");
    deep.marked.add(e);
    var r = e.getRootNode ? e.getRootNode() : document;
    deepStyleIn(r && r.nodeType === 11 ? r : document);
  }
  // Read the page's own canvas: html/body marks off for the read (two elements, a local restyle).
  function deepMeasureCanvas() {
    var h = document.documentElement, b = document.body;
    h.removeAttribute(DEEP_ATTR); if (b) b.removeAttribute(DEEP_ATTR);
    var hb = deepOpaque(getComputedStyle(h)), bb = b ? deepOpaque(getComputedStyle(b)) : null;
    deep.cv = bb || hb || deepWrapperCanvas();
    deep.cvHtml = hb;
    var tl = relativeLuminance(deep.t);
    deep.on = !!deep.cv && relativeLuminance(deep.cv) > tl && relativeLuminance(deep.cv) < 0.05;
    // html paints the canvas. Deepen it when the page's dark canvas is lighter than the target, or when the page paints
    // no canvas at all and relies on the UA's color-scheme dark canvas (#121212-ish in WebKit).
    if (deep.on || (!deep.cv && !hb)) deepMark(h); else { h.removeAttribute(DEEP_ATTR); deep.marked.delete(h); }
    if (b && deep.on && bb && deepSame(bb, deep.cv)) deepMark(b); else if (b) deep.marked.delete(b);
  }
  // Apps that paint their canvas on a full-viewport wrapper (#app { background: #121212; min-height: 100vh }) with a
  // transparent html/body: the canvas is the first opaque surface under the viewport's middle that spans its width.
  function deepWrapperCanvas() {
    try {
      var vw = window.innerWidth, vh = window.innerHeight;
      if (!vw || !vh) return null;
      var ys = [0.5, 0.25, 0.75];
      for (var k = 0; k < ys.length; k++) {
        var st = document.elementsFromPoint(vw / 2, vh * ys[k]);
        for (var i = 0; i < st.length; i++) {
          var e = st[i]; if (e === document.documentElement || e === document.body) break;
          var bg = deepOpaque(getComputedStyle(e));
          if (!bg) continue;
          var r = e.getBoundingClientRect();
          if (r.width >= 0.9 * vw && r.height >= 0.5 * vh) { if (relativeLuminance(bg) < 0.05) return bg; break; }
        }
      }
    } catch (_) {}
    return null;
  }
  function deepCheck(e, c) {
    if (!deep.on || !deep.cv) return false;
    var bg = deepOpaque(c);
    if (!bg || !deepSame(bg, deep.cv)) return false;
    if (DEEP_TAGS.test(e.tagName) || e.isContentEditable || c.cursor === "pointer") return false;
    var role = e.getAttribute("role");
    if (role && DEEP_ROLES.test(role)) return false;
    var r = e.getBoundingClientRect(), vw = window.innerWidth || 1, vh = window.innerHeight || 1;
    return r.width * r.height >= 0.015 * vw * vh || r.width >= 0.5 * vw || r.height >= 0.5 * vh;
  }
  function deepPush(n) {
    if (!deep || !n) return;
    if (n.nodeType === 1) deep.stack.push(n);
    else if (n.nodeType === 11 || n.nodeType === 9) { var ch = n.children || (n.documentElement ? [n.documentElement] : []); for (var i = 0; i < ch.length; i++) deep.stack.push(ch[i]); }
    if (!deep.h) deep.h = nextFrame(deepPump);
  }
  function deepPump() {
    var d = deep; if (!d) return;
    d.h = null;
    var t0 = now(), h = document.documentElement, b = document.body;
    while (d.stack.length && now() - t0 < 2.8) {
      var e = d.stack.pop();
      if (!e || !e.isConnected) continue;
      var c; try { c = getComputedStyle(e); } catch (_) { continue; }
      if (c.display === "none") continue;
      if (e !== h && e !== b) {
        var was = d.marked.has(e);
        if (!was && deepCheck(e, c)) deepMark(e);
      }
      ndTextFloor(e, c);
      if (e.shadowRoot) { var sc = e.shadowRoot.children; for (var j = sc.length - 1; j >= 0; j--) d.stack.push(sc[j]); }
      var ch = e.children; for (var i = ch.length - 1; i >= 0; i--) d.stack.push(ch[i]);
    }
    if (d.stack.length && deep === d) d.h = nextFrame(deepPump);
  }
  function deepRecheck(e) {
    if (!deep || !e.isConnected) { if (deep) deep.marked.delete(e); return; }
    e.removeAttribute(DEEP_ATTR);
    var ok = false; try { ok = deepCheck(e, getComputedStyle(e)); } catch (_) {}
    if (ok) e.setAttribute(DEEP_ATTR, ""); else deep.marked.delete(e);
  }
  function deepOnMutations(ms) {
    var d = deep; if (!d) return;
    d.gnd = new WeakMap();
    var h = document.documentElement, b = document.body, root = false;
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (m.type === "childList") { for (var j = 0; j < m.addedNodes.length; j++) if (m.addedNodes[j].nodeType === 1) d.stack.push(m.addedNodes[j]); }
      else if (m.target === h || m.target === b) root = true;
      else if (d.marked.has(m.target)) deepRecheck(m.target);
      else if (m.attributeName === "style" && d.selfw.has(m.target)) { d.selfw.delete(m.target); continue; }   // our own --noir-nd-fg write
      else d.stack.push(m.target);
    }
    if (root) {
      // A theme toggle on html/body: re-read the canvas, drop marks that no longer match, rescan.
      deepMeasureCanvas();
      d.marked.forEach(function (e) { if (e !== h && e !== b) deepRecheck(e); });
      d.stack.length = 0; d.stack.push(h);
    }
    if (d.stack.length && !d.h) d.h = nextFrame(deepPump);
  }
  function deepRescan() { if (deep) { deepMeasureCanvas(); deepPush(document.documentElement); } }
  function deepStart(t, key) {
    deep = { t: t, key: key, roots: new Map(), marked: new Set(), ndfg: new Set(), selfw: new Set(), gnd: new WeakMap(), stack: [], h: null, mo: null, cv: null, on: false };
    deepStyleIn(document);
    deepMeasureCanvas();
    deepPush(document.documentElement);
    try {
      deep.mo = new MutationObserver(deepOnMutations);
      deep.mo.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "style"] });
    } catch (_) {}
    if (document.readyState !== "complete") window.addEventListener("load", deepRescan, { once: true, passive: true });
  }
  function deepStop() {
    var d = deep; if (!d) return;
    deep = null;
    cancelFrame(d.h);
    if (d.mo) { try { d.mo.disconnect(); } catch (_) {} }
    window.removeEventListener("load", deepRescan);
    d.marked.forEach(function (e) { try { e.removeAttribute(DEEP_ATTR); } catch (_) {} });
    d.ndfg.forEach(function (e) { try { e.removeAttribute(ND_FG); e.style.removeProperty("--noir-nd-fg"); } catch (_) {} });
    d.roots.forEach(function (st) { try { st.remove(); } catch (_) {} });
    if (d.csp) removeCspFallbackCss();
  }
  // r11: remember (per origin, top frame) that Core stood down for the page's own dark mode, so the prepaint load
  // veil skips this origin next time and the site's brand colours never flash neutral; cleared when Core themes it.
  function nativeDarkFlag(on) {
    if (IS_SUBFRAME) return;
    try { if (on) window.localStorage.setItem("__noirNativeDarkV1", "2"); else window.localStorage.removeItem("__noirNativeDarkV1"); } catch (_) {}
  }
  function siteEnabledFlag(disabled) {
    if (IS_SUBFRAME) return;
    try { if (disabled) window.localStorage.setItem("__noirSiteDisabledV1", "1"); else window.localStorage.removeItem("__noirSiteDisabledV1"); } catch (_) {}
  }
  function deepSync() {
    var t = deepTarget();
    if (!t) { deepStop(); return; }
    nativeDarkFlag(true);
    var key = t.r + "," + t.g + "," + t.b;
    if (deep && deep.key === key) return;
    deepStop();
    deepStart(t, key);
  }

  // =====================================================================================================
  // Core lifecycle bridge (called by WNHost.enable/disable/reload/destroy, WNContainer and the style manager)
  // =====================================================================================================
  window.__noirCoreLifecycle = {
    onState: function (event) {
      try {
        if (event === "disable") {
          var isNd = !!(document.documentElement && document.documentElement.getAttribute("data-noir-native-dark") === "1");
          // r35: only a disable Core gives a reason for (the site or schedule is off) is remembered for the next load. A
          // reasonless disable is a passing one (a settings reload, a page torn down mid-switch): r34 cached it too, and
          // the next load of the site skipped the shield, the veil and the color-scheme opt-out, so it painted light and
          // Safari's Adaptive Dark Mode recoloured it until Core enabled (studentaid.gov in the Dec 25 export: init
          // disabled:true, Core active 24 ms later). A cached flag is still cleared by the next enable.
          var dst = window.__noirCoreState, why = dst && dst.active === false ? dst.reason : null;
          if (isNd) siteEnabledFlag(false);
          else if (why && why !== "blockedByCSP") siteEnabledFlag(true);
          teardownAll(); scheduleActivate();
        }
        else if (event === "destroy") { teardownAll(); deepStop(); }
        else if (event === "reload") { if (active && appliedKey !== "") scheduleActivate(); else { themeKey = ""; scheduleActivate(); } }
        else if (event === "enable") { siteEnabledFlag(false); scheduleActivate(); }
      } catch (_) {}
    },
    onStylesUpdated: function () { try { if (active) restyled(false); else scheduleActivate(); } catch (_) {} },
    onSubContainer: function (subRoot) {
      try {
        if (!active || !subRoot) return;
        if (typeof ShadowRoot !== "undefined" && subRoot instanceof ShadowRoot) { trackShadowRoot(subRoot); if (subRoot.host) { patchNode(subRoot.host); schedule(); } }
        else if (subRoot.nodeType === 9 && subRoot !== document) {
          trackedFrameDocs.add(subRoot);
          ensureStyleInRoot(subRoot, false);
          if (subRoot.body) { buildRegionsFor(subRoot.body); requeueNear(); schedule(); }
        }
      } catch (_) {}
    }
  };
  window.addEventListener("scroll", onScrollForMedia, { passive: true, capture: true });
  document.addEventListener("scroll", noteScroll, { passive: true, capture: true });
  document.addEventListener("__noir_cssom_mutated", function () { if (active) restyled(false); }, { passive: true });
  // r58: a page-world shadow root opened after its host was walked (announced by the bridge: the content world cannot
  // see the page's attachShadow calls). The root gets Noir's sheet and its host is walked again, inside the root.
  document.addEventListener("__noir_shadow_open", function (ev) {
    if (!active) return;
    try {
      var path = ev.composedPath ? ev.composedPath() : [], host = path[0] || ev.target;
      if (!host || host.nodeType !== 1 || !host.shadowRoot) return;
      if (!trackedShadowRoots.has(host.shadowRoot)) { trackShadowRoot(host.shadowRoot); patchNode(host); schedule(); }
    } catch (_) {}
  }, { passive: true });
  document.addEventListener("__noir_canvas_lum", function (ev) {
    var t = ev && ev.target;
    if (active && t && t.nodeType === 1) { mediaScanned.delete(t); if (mediaIO) { try { mediaIO.unobserve(t); } catch (_) {} } registerMedia(t); }
  }, { passive: true });
  try {
    if (IS_SUBFRAME && (window.innerWidth === 0 || window.innerHeight === 0)) {
      var onVisibleResize = function () {
        if (window.innerWidth > 0 && window.innerHeight > 0) { window.removeEventListener("resize", onVisibleResize); scheduleActivate(); }
      };
      window.addEventListener("resize", onVisibleResize, { passive: true });
    }
  } catch (_) {}

  window.__noirEnhance = {
    repairNow: planAllNow,
    diagAppExtCommand: diagAppExtCommand,
    teardown: teardownAll,
    isActive: function () { return active; },
    // Work still queued for this generation (on-screen walk, media, image verdicts): false once the page has settled.
    pending: function () { return active && hasWork(); },
    deepState: function () { return deep ? { on: deep.on, target: deep.key, canvas: deep.cv, marked: deep.marked.size, pending: deep.stack.length } : null; },
    parseColor: parseColor,
    contrastRatio: contrastRatio,
    rgbToOklch: rgbToOklch,
    oklchToRgb: oklchToRgb,
    liftTextGradientOklch: liftTextGradientOklch,
    classifyImagePixels: classifyImagePixels,
    classifyImage: classify,
    screenUnmix: screenUnmix,           // r55: a picture read from the screen over two grounds -> colour and alpha
    screenGround: screenGround,         // r55: the one ground shown around copy (null over a busy picture)
    shadowReach: shadowReach,           // r59: how far a box's shadows paint past it (read masks reach that far)
    letteringStrip: letteringStrip,     // r59: lettering in a see-through strip (inverted, not outlined)
    glareGround: glareGround,           // r59: an opaque picture on its own white ground that glares on the dark page
    settleDecide: settleDecide, rangeWorst: rangeWorst,
    pickReadable: pickReadable, flatWhiteGround: flatWhiteGround,   // r63: the copy's own hue at its floor; spot art on a flat white ground
    // r62 gates: a pass's colour write, as any rule makes it (the settle check and the colour owner then judge it)
    testRuleWrite: function (el, val) { queueFg(el, val, null, true, false, false); schedule(); },
    paintedRangeOf: function (e, tr) { try { var R = paintedRange(e, tr || textRect(e)); return { lo: rgbStr(R.lo), hi: rgbStr(R.hi), unknown: R.unknown }; } catch (x) { return String(x); } },   // r62 diagnostics
    finalCheck: function () { return { reads: finalReads, differ: finalDiffer, fixed: finalFixed, held: arbiterHeld, dimmed: finalDimmed, settled: settleChecked, settleFixed: settleFixed, settleDbg: settleDbg, dbg: finalDbg, scr: { on: screenOn(), off: SCR.off, copyQ: SCR.copy.length } }; },   // r60
    decidePicture: decidePicture,       // r60: the picture verdict as a pure function of the read and the page's facts (replayable)
    pictureProduct: pictureProduct,
    flatLineArtPix: flatLineArtPix, clearSides: clearSides,   // r64: art grounded on one edge
    readB64: readB64,
    screenSeeThrough: screenSeeThrough, // r59: the see-through share of a read (a JPEG's read is never see-through)
    screenFill: screenFill,             // r56: what is laid over a picture is filled from the picture around it
    lightBoxPixels: lightBoxPixels,     // r56: a light box with crisp dark ink (a white badge) on its own pixels
    screenUnmix: screenUnmix,           // r58: two grabs over two grounds -> colour + alpha, through the capture's noise
    screenSteady: screenSteady,         // r58: two grabs of one scene agree (no fade or slide between them)
    screenNoiseOf: screenNoiseOf,       // r58: the capture's own noise level
    wideGlassField: wideGlassField,     // r58: a light see-through band with no ink
    pictureState: function (el) {      // r56: why a picture got its verdict and what its screen read gave (tests, diagnostics)
      var r = record.get(el) || {}, sp = screenPix.get(el), st = sp ? classifyImagePixels(sp.data, sp.w, sp.h, BLACK, WHITE) : null;
      var sc = screenCopy.get(el);
      return { why: r.why || null, kind: r.kind || null, glyph: r.glyphInv || null, copyGround: sc && sc.g ? rgbStr(sc.g) : null, scrFix: r.scrFix || null, fg: r.fg || null, over: !!r.over, read: sp ? { w: sp.w, h: sp.h, op: +st.opaqueShare.toFixed(3), lum: +st.lumMean.toFixed(3), ink: +st.inkShare.toFixed(3), col: +st.colour.toFixed(3), van: +st.vanish.toFixed(3), ring: [+st.ringBg.toFixed(2), +st.ringMean.toFixed(2), +st.ringDev.toFixed(3)], lv: st.achromLevels, dev: +st.lumDev.toFixed(3), det: +st.detail.toFixed(4), drift: +st.drift.toFixed(3) } : null };
    },
    lumRange: lumRange,                 // r32: pure copy-over-media luminance model (stage/merge are plain CSS tiles)
    diagBareUrl: diagBareUrl,           // r33: diagnostic export address scrubber (same rule as the background handler)
    darkBorderLift: darkBorderLift,     // r32: per-side collapsed-border lift (1-4 colour border-color list)
    kindByFormat: kindByFormat,
    darkCopyOverUnreadable: darkCopyOverUnreadable,   // r35: author ground under unreadable see-through media with dark copy on it
    darkSourceMedia: darkSourceMedia,   // r41: which media a dark-scheme / light-only <source> gets while Noir keeps the page dark
    authorGlyph: authorGlyph,           // r41: the author's own glyph behind Core's negative of a CSS picture
    gradColorRe: GRAD_COLOR_RE,         // r42: every colour form a computed gradient stop can hold
    mediaSample: mediaSample,           // r36: canvas grid with see-through cells shows the page under the copy
    layerMediaClearAt: layerMediaClearAt, // r36: a mark over a see-through decorative canvas has the page as its backdrop
    hasCopyText: hasCopyText,           // r36: one-glyph tickers and invisible measuring copy are not judged over media
    readsOnBlack: readsOnBlack,         // r36: halo copy must read on the theme's black by itself
    elevated: elevated,                 // r46: a surface lifted off the page by its shadow alone (or fixed/sticky)
    lightSolidLayers: lightSolidLayers, // r46: a box also painted light by solid gradient layers
    inlineImportant: inlineImportant,   // r47: a declaration the style attribute marks !important
    authorInlineImportant: authorInlineImportant,   // r49: the author's own, not Noir's escalation
    isImageInput: isImageInput,         // r48: <input type="image"> is a picture
    flatLightArt: flatLightArt,         // r48: flat light UI art with dark ink (inverted when it is a control or a mark)
    decorativePicture: decorativePicture,   // r48: what the markup says is decoration
    resolveTimg: function (kind, group, motion, mode, isSvg) {
      return resolveTimg(kind, group ? { level: group.level || 0, readable: !!group.readable, stage: !!group.stage, cutout: !!group.cutout, members: { size: group.size || 0 } } : null, !!motion, mode || getActiveTransparentMode(), !!isSvg);
    },
    normalizeHost: normalizeHost,
    trackedCounts: function () { return { shadows: trackedShadowRoots.size, frames: trackedFrameDocs.size, colorCache: colorCache.size, imgCache: imageUrlCache.size, regions: regions.size }; },
    getTransparentMode: getActiveTransparentMode,
    getCutoutMode: getActiveTransparentMode,
    getPrefs: function () { return Object.assign({}, prefs); },
    setTransparentMode: function (mode, scope) {
      var m = normalizeMode(mode, "");
      if (!m) return;
      var next = normalizePrefs(prefs);
      if (scope === "default") next.defaultMode = m;
      else {
        var h = normalizeHost(window.location && window.location.hostname);
        if (h) next.perSite[h] = m; else next.defaultMode = m;
      }
      try {
        if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local && chrome.storage.local.set) {
          var obj = {}; obj[PREFS_KEY] = Object.assign({}, next); chrome.storage.local.set(obj);
        }
      } catch (_) {}
      applyPrefsUpdate(next);
    },
    setCutoutMode: function (mode, scope) { window.__noirEnhance.setTransparentMode(mode, scope); }
  };

  

  // Hydrate cached prefs synchronously (no mode flash), then load the stored ones.
  try {
    var rawCachedPrefs = window.localStorage && window.localStorage.getItem("__noirPrefsCacheV1");
    if (rawCachedPrefs) {
      var parsedCachedP = JSON.parse(rawCachedPrefs);
      prefs = normalizePrefs(parsedCachedP);
      if (parsedCachedP && typeof parsedCachedP.themeBg === "string") lastCachedThemeMeta.themeBg = parsedCachedP.themeBg;
      if (parsedCachedP && typeof parsedCachedP.themeText === "string") lastCachedThemeMeta.themeText = parsedCachedP.themeText;
      if (parsedCachedP && typeof parsedCachedP.isLightTheme === "boolean") lastCachedThemeMeta.isLightTheme = parsedCachedP.isLightTheme;
      if (parsedCachedP && typeof parsedCachedP.themeUpdatedAt === "number" && isFinite(parsedCachedP.themeUpdatedAt)) lastCachedThemeMeta.themeUpdatedAt = parsedCachedP.themeUpdatedAt;
    }
  } catch (_) {}
  loadPrefs();
  try {
    if (!window.__noirCutoutKeyHooked) {
      window.__noirCutoutKeyHooked = true;
      window.addEventListener("keydown", function (ev) {
        if (ev.altKey && ev.shiftKey && (ev.key === "C" || ev.key === "c")) {
          var next = VALID_MODES[(VALID_MODES.indexOf(getActiveTransparentMode()) + 1) % VALID_MODES.length];
          window.__noirEnhance.setTransparentMode(next);
        }
      }, { passive: true });
    }
  } catch (_) {}

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { scheduleActivate(); }, { once: true, passive: true });
  } else {
    scheduleActivate();
  }
})();
