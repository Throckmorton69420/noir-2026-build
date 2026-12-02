/* Noir Precision OLED Engine (v3 Clean-Slate Perceptual Edition)
 * Offline, zero-telemetry, zero hostname hacks, 120Hz ProMotion Two-Phase Read/Write rAF architecture.
 * 6 Formal OKLab/OKLCH + WCAG 2.1 Classifiers, 3-Stage Zero-Pop-In Cutout Pipeline, Single 64x32 Canvas, 0 CORS img fetches.
 */
(function noirEnhanceBootstrap() {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.__noirSkipDocument === "pdf" || window.__noirSkipDocument === "svg") return;
  if (window.__noirEnhanceLoaded) return;
  window.__noirEnhanceLoaded = true;

  var STYLE_ATTR = "data-noir-enhance";
  var VAR_STYLE_ATTR = "data-noir-var-override";
  var DATA_ATTRS = [
    "data-noir-scrim",
    "data-noir-scrim-mask",
    "data-noir-surface",
    "data-noir-text",
    "data-noir-pseudo-before",
    "data-noir-mark",
    "data-noir-pseudo-after",
    "data-noir-svg-icon",
    "data-noir-timg",
    "data-noir-timg-kind",
    "data-noir-timg-bg",
    "data-noir-timg-bg-kind",
    "data-noir-timg-bg-restore",
    "data-noir-timg-slot",
    "data-noir-timg-frame",
    "data-noir-swatch-cohort",
    "data-noir-card-cohort",
    "data-noir-sprite-btn",
    "data-noir-sprite-cap",
    "data-noir-bg-grad",
    "data-noir-grad-text",
    "data-noir-inset-shadow",
    "data-noir-qr",
    "data-noir-border",
    "data-noir-control",
    "data-noir-glass",
    "data-noir-header-opaque",
    "data-noir-swatch",
    "data-noir-swatch-bg",
    "data-noir-switch-thumb",
    "data-noir-callout",
    "data-noir-skeleton",
    "data-noir-mask-invert",
    "data-noir-filter-invert",
    "data-noir-strip-shadow",
    "data-noir-blend-reset",
    "data-noir-border-img-reset",
    "data-noir-rel-surface",
    "data-noir-rel-edge",
    "data-noir-drawer",
    "data-noir-selected",
    "data-noir-input-transparent",
    "data-noir-fade-mask",
    "data-noir-frame-adopted",
    "data-noir-frame-unadopted",
    "data-noir-colrule",
    "data-noir-table-collapse",
    "data-noir-canvas-adapt",
    "data-noir-canvas-dim",
    "data-noir-fill-invert",
    "data-noir-svg-lift",
    "data-noir-svg-badge",
    "data-noir-svg-watermark",
    "data-noir-on-light-mat",
    "data-noir-dark-btn",
    "data-noir-text-opacity",
    "data-noir-fg",
    "data-noir-glyph-before",
    "data-noir-glyph-after",
    "data-noir-dot",
    "data-noir-edge-fg",
    "data-noir-plate"
  ];

  var VALID_MODES = ["smart", "studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original"];
  var LEGACY_MAP = { muted: "studio-gray", light: "light-pill", off: "original" };

  var CODE_EDITOR_SELECTOR = ".cm-editor, .monaco-editor, .ace_editor, .CodeMirror, .xterm, .shiki";
  var MATH_SELECTOR = ".katex, mjx-container, math";
  var PROTECTED_WIDGET_SELECTOR = '[class*="captcha" i], [id*="captcha" i], [class*="turnstile" i], .g-recaptcha, .h-captcha, [class*="StripeElement" i], flt-glass-pane, flutter-view, [data-flutter-view]';
  var MAP_SELECTOR = ".gm-style, .mapboxgl-map, .leaflet-container, .ol-viewport";
  var SWATCH_SELECTOR = '[class*="swatch" i], [class*="color-option" i], [class*="color_option" i], [class*="colorpicker" i], [data-color]';
  // aria-label is a weak signal: it must NAME a colour ("Midnight color", "Color: Blue"), not be a sentence that
  // mentions colours (live: apple.com hero "Pause button to control animation of … in five colors" was pinned as a
  // swatch), and an icon inside means a control, not a chip of colour.
  function isGradientOnlyImage(bi) {
    bi = String(bi || "");
    return bi.indexOf("gradient(") !== -1 && bi.indexOf("url(") === -1;
  }
  function isSwatchLike(el) {
    try {
      if (!el.matches) return false;
      if (el.matches(SWATCH_SELECTOR)) return true;
      if (!el.matches('[aria-label*="color" i], [aria-label*="colour" i]')) return false;
      var lbl = (el.getAttribute("aria-label") || "").trim();
      return lbl.length <= 32 && lbl.split(/\s+/).length <= 4 && !(el.querySelector && el.querySelector("svg, img, picture, video, canvas"));
    } catch (_) { return false; }
  }
  var PRODUCT_CONTAINER_SELECTOR = '[class*="product" i], [class*="card" i], [class*="tile" i], [class*="item" i], [class*="grid" i], [class*="gallery" i], [class*="catalog" i], [class*="plp" i], [class*="pdp" i], [class*="media" i], [class*="carousel" i], [class*="slider" i], [class*="swiper" i], [class*="detail" i], [class*="zoom" i], [class*="stage" i], [class*="eyewear" i], [class*="frame" i], [class*="merch" i], [class*="shop" i], [class*="listing" i], [data-product], [data-sku], [data-media-id], figure, article, li';
  var ECOMM_CDN_PATTERN = /\/is\/image\/|\/cdn\/shop\/|cdn-record-files|impolicy=|imwidth=|scene7|shopify|catalog|merch|sku/i;
  // "QR code" (spaced), "qr-code", "qrcode", "qr_code", standalone "QR" tokens, barcodes & 2FA artwork
  // Whole tokens only: "2fa" / "totp" also occur inside hex content hashes in image URLs (live: persol product photo
  // ".../4057...b2faf771....png" became a "QR code" with a white quiet-zone mat).
  var QR_PATTERN = /qr[-_\s]?code|(?:^|[^a-z0-9])(?:qr|2fa|totp|mfa)(?:$|[^a-z0-9])|barcode|authenticator|datamatrix/i;

  // Hard 120Hz ProMotion Performance Budgets
  var MAX_ELEMENTS_PER_PASS = 12000;
  var CHUNK_BUDGET_MS = 2.8; // Target <= 2.5-3.2ms per rAF slice (fail > 4.5ms)
  var MAX_SHADOW_ROOTS = 40;
  var DEBOUNCE_MS = 120; // 120ms trailing debounce for external <style>/CSSOM mutations
  var FAST_IMG_DEBOUNCE_MS = 16;
  var COLOR_CACHE_MAX = 2000;
  var IMG_CACHE_MAX = 500;
  var SKIP_TAGS = {
    script: 1, style: 1, link: 1, meta: 1, head: 1, title: 1, noscript: 1, br: 1, hr: 1,
    path: 1, g: 1, defs: 1, clippath: 1, lineargradient: 1, radialgradient: 1, stop: 1,
    use: 1, symbol: 1, rect: 1, circle: 1, line: 1, polygon: 1, polyline: 1, ellipse: 1,
    mask: 1, pattern: 1, filter: 1, fegaussianblur: 1, source: 1, track: 1, param: 1,
    wbr: 1, col: 1, colgroup: 1, template: 1, slot: 1, option: 1, optgroup: 1, desc: 1, metadata: 1
  };

  var LIGHT_BG_LUMINANCE = 0.45;
  var LIGHT_PSEUDO_LUMINANCE = 0.55;
  var MIN_WCAG_NORMAL = 4.5;
  var MIN_WCAG_LARGE = 3.0;
  // OS "Increase Contrast" (Safari: prefers-contrast: more) raises the floor to WCAG AAA.
  var prefersMoreContrast = false;
  try {
    var pcMql = window.matchMedia ? window.matchMedia("(prefers-contrast: more)") : null;
    prefersMoreContrast = !!(pcMql && pcMql.matches);
    if (pcMql) {
      var onPc = function () {
        prefersMoreContrast = !!pcMql.matches;
        if (active) { nodeAuditSig = new WeakMap(); fullScanNeeded = true; scheduleRepair(true); }
      };
      if (pcMql.addEventListener) pcMql.addEventListener("change", onPc); else if (pcMql.addListener) pcMql.addListener(onPc);
    }
  } catch (_) {}
  var ACHROMATIC_SAT_LIMIT = 0.22;
  var RELATIONAL_MIN_SEP = 1.25;
  var TRANSPARENT_MIN_RATIO = 0.08;
  var DARK_INK_LUMINANCE = 0.28;
  var CLUSTER_DARK_THRESHOLD = 0.12;
  var VANISH_INK_LUMINANCE = 0.08;
  var CUTOUT_BACKING_MIN = 0.40;
  var LOW_SAT_DELTA = 52;

  var PREFS_KEY = "noirCutoutPrefsV1";
  var prefs = {
    defaultMode: "smart",
    perSite: {},
    antiSmear: false,
    hdrLimit: true
  };

  function normalizeHost(h) {
    return String(h || "").toLowerCase().replace(/^www\./, "");
  }
  function normalizeMode(m, fallback) {
    if (VALID_MODES.indexOf(m) !== -1) return m;
    if (LEGACY_MAP[m]) return LEGACY_MAP[m];
    return fallback || "smart";
  }
  function normalizePrefs(p) {
    if (!p || typeof p !== "object") return prefs;
    var dm = normalizeMode(p.defaultMode, "smart");
    var ps = {};
    if (p.perSite && typeof p.perSite === "object") {
      Object.keys(p.perSite).forEach(function (k) {
        var v = normalizeMode(p.perSite[k], "");
        var nk = normalizeHost(k);
        if (v && nk) ps[nk] = v;
      });
    }
    return {
      defaultMode: dm,
      perSite: ps,
      antiSmear: !!p.antiSmear,
      hdrLimit: p.hdrLimit !== false
    };
  }
  function getActiveTransparentMode() {
    var host = "";
    try { host = normalizeHost(window.location && window.location.hostname); } catch (_) {}
    var mode = (host && prefs.perSite && prefs.perSite[host]) || prefs.defaultMode || "smart";
    return normalizeMode(mode, "smart");
  }

  // --- State & Memory-Safe WeakMaps (Single Reusable 64x32 Canvas = 8 KB) ---
  var repairTimer = null;
  var repairTimerIsFast = false;
  var initialRafPending = false;
  var idleDivSweepTimer = null;
  var varRescanTimer = null;
  var cssomDebounceTimer = null;
  var stylesRescanTimer = null, lastStylesRescanAt = -1e9, stylesRescanCount = 0, stylesRescanPendingHidden = false;
  function runStylesRescan() {
    stylesRescanTimer = null;
    if (!active) return;
    lastStylesRescanAt = performance.now ? performance.now() : Date.now();
    stylesRescanCount++;
    nodeAuditSig = new WeakMap();
    fullScanNeeded = true;
    scheduleRepair(true);
  }
  try {
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState !== "hidden" && stylesRescanPendingHidden && active && !stylesRescanTimer) {
        stylesRescanPendingHidden = false;
        stylesRescanTimer = setTimeout(runStylesRescan, 120);
      }
    }, { passive: true });
  } catch (_) {}
  var active = false;
  var nativeDarkFloorOnly = false;
  // Light Noir themes (Sepia, custom light): Core owns the palette; noir-enhance runs ONLY the text-contrast
  // floor (no surfaces, mats, overlays or image classification) so no element ends up less legible.
  var textFloorOnly = false;
  // WebKit suspends requestAnimationFrame in iframes scrolled outside the viewport (measured: 0 callbacks
  // per 500 ms vs 31 in the top frame). A rAF-only pipeline would leave such frames unrepaired — prepaint
  // shield up, light surfaces untouched — until the user scrolls them into view, i.e. a scroll-time pop-in.
  // In subframes, race rAF against a short timeout; when the frame is visible rAF wins (<= 1 frame), when
  // it is offscreen the work completes invisibly. The top frame keeps pure rAF-aligned writes.
  var IS_SUBFRAME = (function () { try { return window !== window.top; } catch (_) { return true; } })();
  var SUBFRAME_FRAME_FALLBACK_MS = 50;
  var frameTaskSeq = 0;
  var frameTasks = {};
  function nextFrame(fn) {
    if (!IS_SUBFRAME || typeof setTimeout !== "function") return requestAnimationFrame(fn);
    var id = ++frameTaskSeq;
    var task = { raf: 0, to: 0 };
    var run = function (ts) {
      if (frameTasks[id] !== task) return;
      delete frameTasks[id];
      if (task.raf && typeof cancelAnimationFrame === "function") { try { cancelAnimationFrame(task.raf); } catch (_) {} }
      if (task.to) clearTimeout(task.to);
      fn(typeof ts === "number" ? ts : (typeof performance !== "undefined" ? performance.now() : Date.now()));
    };
    frameTasks[id] = task;
    task.raf = requestAnimationFrame(run);
    task.to = setTimeout(run, SUBFRAME_FRAME_FALLBACK_MS);
    return -id;
  }
  // Read passes run right AFTER a frame renders (rAF -> task): style/layout are clean then, so their reads force no
  // synchronous recalc, and rAF callbacks (which delay the frame) stay short. Writes stay in rAF (flushWriteQueue).
  // Returns a cancellable handle object (cancelFrame accepts it).
  function nextFramePostPaint(fn) {
    var h = { raf: 0, to: 0, dead: false };
    /*__NOIR_DEV_FORENSICS_START__*/
    // JSC unit tests drive a mocked rAF queue only: run the post-paint step inside the frame callback there.
    if (window.__noirTestSyncPostPaint) { h.raf = nextFrame(function () { if (!h.dead) { h.dead = true; fn(); } }); return h; }
    /*__NOIR_DEV_FORENSICS_END__*/
    h.raf = nextFrame(function () { if (!h.dead) h.to = setTimeout(function () { if (!h.dead) { h.dead = true; fn(); } }, 0); });
    return h;
  }
  function cancelFrame(h) {
    if (!h) return;
    if (typeof h === "object") { h.dead = true; cancelFrame(h.raf); if (h.to) clearTimeout(h.to); return; }
    if (h < 0) {
      var t = frameTasks[-h];
      if (!t) return;
      delete frameTasks[-h];
      if (t.raf && typeof cancelAnimationFrame === "function") { try { cancelAnimationFrame(t.raf); } catch (_) {} }
      if (t.to) clearTimeout(t.to);
      return;
    }
    if (typeof cancelAnimationFrame === "function") { try { cancelAnimationFrame(h); } catch (_) {} }
  }
  var subframeActiveFallback = false;
  var lastThemeKey = "";
  var fullScanNeeded = true;
  var dirtyHasImages = false;
  var trackedShadowRoots = new Set();
  // Shadow roots that got our sheet only because the floor wrote a verdict on a <slot> in them (past the tracking cap).
  var slotStyledRoots = new Set();
  var slotRetarget = false;
  var shadowObservers = new WeakMap();
  var trackedFrameDocs = new Set();
  var sheetRuleCounts = new WeakMap();
  var nodeAuditSig = new WeakMap();
  var dirtyNodes = new Set();
  var dirtyAttrNodes = new Set();
  var activeSelectedNodes = new Set();
  var cachedCssKey = "";
  var cachedCssDoc = "";
  var cachedCssShadow = "";
  var isFlushingWrites = false;
  var bodyObserver = null;
  var headObserver = null;
  var intersectionObserver = null;
  var cspBlockedInlineStyle = false;
  var sharedSampleCanvas = null;
  var sharedSampleCtx = null;
  var canvas2dSampleCanvas = null;
  var canvas2dSampleCtx = null;
  var lastHoverCard = null;
  var activePassId = 0;
  var chunkRafId = 0;
  var writeRafId = 0;
  // Every deferred Phase-B flush still waiting for its frame ({ h: frame handle, q: planned writes }).
  var pendingWriteFlushes = [];
  // The main-document full pass currently being chunked across frames. Ordinary triggers MERGE into it instead
  // of restarting it: on large, busy pages (continuous animation mutations, Core style completions) a restart on
  // every trigger meant no full pass ever completed (observed live: 23 starts, 0 completions on stripe.com).
  // { passId, list, pos: Map(el -> list index), cursor, sigGen, rescanAfter }
  var inflightFull = null;
  var swatchSyncRafId = 0;
  var pendingSwatchSyncs = [];
  var queuedImages = new WeakSet();
  var decodedImgSrc = new WeakMap(), decodingImgSrc = new WeakMap(), fallbackBackdropPending = new WeakSet(), taintedImgOrigins = new Set();   // img -> src decoded off-thread (sampleDrawable)
  var syncedSwatchContainers = new WeakMap();
  var imgLastCurrentSrc = new WeakMap();
  var lightMatScrollTimer = null;
  function cancelScheduledPassRafs() {
    cancelFrame(chunkRafId); chunkRafId = 0;
    inflightFull = null;
    // Pending WRITE flushes are cancelled but never dropped: their nodes were already audit-stamped at read
    // time, so discarding them would strand those nodes until the next full scan. Invalidate + mark dirty;
    // runRepair() calls this BEFORE collecting dirtyAttrNodes, so the superseding pass re-reads them.
    for (var pw = 0; pw < pendingWriteFlushes.length; pw++) {
      cancelFrame(pendingWriteFlushes[pw].h);
      if (active) invalidatePlannedWrites(pendingWriteFlushes[pw].q);
    }
    pendingWriteFlushes.length = 0;
    writeRafId = 0;
    cancelFrame(swatchSyncRafId); swatchSyncRafId = 0;
    pendingSwatchSyncs.length = 0;
  }
  function removeCspFallbackCss() {
    if (cspBlockedInlineStyle && typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
      try { chrome.runtime.sendMessage({ destination: "noirCsp", type: "removeCSS" }, function () { void chrome.runtime.lastError; }); } catch (_) {}
    }
  }

  var imageQueue = [];
  var imageQueueRunning = false;
  var imageUrlCache = new Map();

  /*__NOIR_DEV_FORENSICS_START__*/
  var devPerfStats = { slices: 0, maxSliceMs: 0, totalSliceMs: 0, writesFlushed: 0, cutoutPopIns: 0, nativeDarkBailouts: 0, passLog: [] };
  function devPassLog(entry) { if (devPerfStats.passLog.length < 80) devPerfStats.passLog.push(entry); }
  /*__NOIR_DEV_FORENSICS_END__*/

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

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return { h: h, s: s, l: l };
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
  function adaptiveContrastColor(fg, alpha, bgs, target, preferLight) {
    var ok = rgbToOklch(fg.r, fg.g, fg.b);
    var C = Math.min(ok.C, 0.2);
    function at(L) { var c = oklchToRgb(L, C, ok.H, 1); return { c: c, s: minContrastOver(c, alpha, bgs) }; }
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
    return minContrastOver(w, alpha, bgs) >= minContrastOver(k, alpha, bgs) ? w : k;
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

  function remapDarkMidGray(fg, isHeading) {
    if (isHeading) return "#ffffff";
    var lum = relativeLuminance(fg);
    if (lum < 0.04) return "#e8e8e8";
    if (lum < 0.11) return "#cfcfcf";
    return "#a8a8a8";
  }

  function makeOledCalloutTint(rgb) {
    var ok = rgbToOklch(rgb.r, rgb.g, rgb.b);
    var tintBg = oklchToRgb(0.18, Math.min(ok.C, 0.065), ok.H, 1);
    var borderCol = oklchToRgb(0.62, Math.min(Math.max(ok.C, 0.09), 0.18), ok.H, 1);
    return {
      bg: "rgb(" + tintBg.r + ", " + tintBg.g + ", " + tintBg.b + ")",
      border: "rgb(" + borderCol.r + ", " + borderCol.g + ", " + borderCol.b + ")"
    };
  }

  function resolveTimgAttr(mode, kind) {
    if (mode === "original" || !kind || kind === "opaque") return null;
    if (kind === "light-wash") return "wash";
    // r13: light raster drawn with translucent panels for a LIGHT backing (UI screenshots on white cards): give it the
    // author's white back under the image itself (no mat padding/radius) in every light-mat mode; dark-pad modes leave it.
    if (kind === "translucent-light") return isLightMatMode(mode) ? "backing" : null;
    if (kind === "colorful-art") return (mode === "smart" || mode === "halo") ? "halo" : mode;
    if (mode === "halo") return "halo";
    if (mode === "studio-gray") return "studio-gray";
    if (mode === "light-pill") return "light-pill";
    if (mode === "white-mat") return "white-mat";
    if (mode === "neutral-pad") return kind === "mono-dark" ? "smart-invert" : "neutral-pad";
    if (kind === "mono-dark") return "smart-invert";
    if (kind === "mixed-dark") return "light-pill";
    return "studio-gray";
  }

  // --- Preferences Sync: WebExt (iOS + macOS) & Mac AppExt ---
  var nativeCallbacks = new Map();
  var nativeMsgHooked = false;
  function hasSafariAppExt() {
    return typeof safari !== "undefined" && safari.extension && typeof safari.extension.dispatchMessage === "function";
  }

  function applyTransparentModeToExisting() {
    var mode = getActiveTransparentMode();
    var roots = [document];
    trackedShadowRoots.forEach(function (sr) { roots.push(sr); });
    trackedFrameDocs.forEach(function (fd) { roots.push(fd); });
    var writes = [];
    var staleSlots = [];
    for (var r = 0; r < roots.length; r++) {
      try {
        var slots = roots[r].querySelectorAll("[data-noir-timg-slot]");
        // Mat frames (r11) are owned by syncLightMatOverlays, which re-derives them right below.
        for (var s = 0; s < slots.length; s++) if (!slots[s].hasAttribute("data-noir-timg-frame")) staleSlots.push(slots[s]);
        var bgCuts = roots[r].querySelectorAll("[data-noir-timg-bg-kind]");
        for (var bc = 0; bc < bgCuts.length; bc++) writes.push({ el: bgCuts[bc], bgKind: bgCuts[bc].getAttribute("data-noir-timg-bg-kind") });
        var imgs = roots[r].querySelectorAll("[data-noir-timg-kind]");
        for (var i = 0; i < imgs.length; i++) {
          var kind = imgs[i].getAttribute("data-noir-timg-kind");
          var nextAttr = resolveTimgAttr(mode, kind);
          var slot = (kind === "product-cutout" && (nextAttr === "studio-gray" || nextAttr === "light-pill" || nextAttr === "white-mat" || nextAttr === "neutral-pad")) ? findSharedMediaSlot(imgs[i]) : null;
          writes.push({ el: imgs[i], slot: slot, val: nextAttr });
        }
      } catch (_) {}
    }
    if (writes.length || staleSlots.length) {
      nextFrame(function () {
        var prevFlushing = isFlushingWrites;
        isFlushingWrites = true;
        try {
          var activeSlots = new Set();
          for (var j = 0; j < writes.length; j++) {
            var w = writes[j];
            if (!w.el || !w.el.isConnected) continue;
            if (w.bgKind !== undefined) { applyBgCutoutKind(w.el, w.bgKind || null); continue; }
            if (w.slot && w.slot.isConnected && w.val) {
              activeSlots.add(w.slot);
              if (w.slot.getAttribute("data-noir-timg-slot") !== w.val) w.slot.setAttribute("data-noir-timg-slot", w.val);
              if (w.el.hasAttribute("data-noir-timg")) w.el.removeAttribute("data-noir-timg");
            } else if (w.val) {
              if (w.el.getAttribute("data-noir-timg") !== w.val) w.el.setAttribute("data-noir-timg", w.val);
            } else {
              if (w.el.hasAttribute("data-noir-timg")) w.el.removeAttribute("data-noir-timg");
            }
          }
          for (var k = 0; k < staleSlots.length; k++) {
            if (staleSlots[k] && staleSlots[k].isConnected && !activeSlots.has(staleSlots[k])) {
              staleSlots[k].removeAttribute("data-noir-timg-slot");
            }
          }
          for (var r2 = 0; r2 < roots.length; r2++) {
            syncLightMatOverlays(roots[r2], (roots[r2].defaultView || window));
          }
          if (!canvasDimPending && document.querySelector('canvas[data-noir-canvas-lum]')) canvasDimPending = true;
          if (canvasDimPending) scheduleCanvasDim();
        } finally { isFlushingWrites = prevFlushing; }
      });
    }
    return writes.length;
  }

  var lastCachedThemeMeta = { themeBg: "", isLightTheme: false };
  function persistPrefsCache(themeVars) {
    try {
      if (themeVars) {
        lastCachedThemeMeta.themeBg = themeVars.bg || "";
        lastCachedThemeMeta.isLightTheme = !!themeVars.isLightTheme;
      }
      if (window.localStorage) {
        var payload = Object.assign({}, prefs, lastCachedThemeMeta);
        window.localStorage.setItem("__noirPrefsCacheV1", JSON.stringify(payload));
      }
    } catch (_) {}
  }

  function isLightMatMode(m) {
    return m === "smart" || m === "studio-gray" || m === "light-pill" || m === "white-mat";
  }
  function applyPrefsUpdate(newPrefs) {
    var prevSmear = prefs.antiSmear;
    var prevHdr = prefs.hdrLimit;
    var prevMode = getActiveTransparentMode();
    prefs = normalizePrefs(newPrefs);
    persistPrefsCache();
    var nextMode = getActiveTransparentMode();
    var modeChanged = prevMode !== nextMode;
    var updatedCount = modeChanged ? applyTransparentModeToExisting() : 0;
    var polarityFlipped = modeChanged && (isLightMatMode(prevMode) !== isLightMatMode(nextMode));
    if (modeChanged && (polarityFlipped || (nextMode !== "original" && (prevMode === "original" || updatedCount === 0)))) {
      fullScanNeeded = true;
      scheduleRepair(true);
    }
    if (prevSmear !== prefs.antiSmear || prevHdr !== prefs.hdrLimit) {
      lastThemeKey = "";
      fullScanNeeded = true;
      scheduleRepair(true);
    }
  }

  function loadPrefs() {
    try {
      if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get([PREFS_KEY], function (res) {
          if (!chrome.runtime.lastError && res && res[PREFS_KEY]) applyPrefsUpdate(res[PREFS_KEY]);
        });
        if (chrome.storage.onChanged && !window.__noirCutoutStorageHooked) {
          window.__noirCutoutStorageHooked = true;
          chrome.storage.onChanged.addListener(function (changes, area) {
            if (area === "local" && changes[PREFS_KEY] && changes[PREFS_KEY].newValue) applyPrefsUpdate(changes[PREFS_KEY].newValue);
          });
        }
      }
      if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage && !window.__noirCutoutRuntimeHooked) {
        window.__noirCutoutRuntimeHooked = true;
        chrome.runtime.onMessage.addListener(function (msg) {
          if (msg && msg.destination === "noirEnhance" && msg.type === "noirPrefsUpdated" && msg.prefs) applyPrefsUpdate(msg.prefs);
        });
      }
      if (window !== window.top && typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
        try {
          chrome.runtime.sendMessage({ destination: "noirCsp", type: "checkSubframeDark" }, function (resp) {
            if (!chrome.runtime.lastError && resp && resp.ok && resp.active) {
              subframeActiveFallback = true;
              fullScanNeeded = true;
              scheduleRepair(true);
            }
          });
        } catch (_) {}
      }
      if (hasSafariAppExt() && safari.self && typeof safari.self.addEventListener === "function" && !nativeMsgHooked) {
        nativeMsgHooked = true;
        safari.self.addEventListener("message", function (ev) {
          try {
            if (!ev || !ev.message) return;
            var msg = ev.message;
            if (ev.name === "deliverMessageToListeners" && msg.destination === "noirEnhance" && msg.type === "noirPrefsUpdated" && msg.prefs) {
              applyPrefsUpdate(msg.prefs);
              return;
            }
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
              var storedPrefs = (cfg && cfg.settings && cfg.settings.noirEnhancePrefs) || (cfg && cfg.noirEnhancePrefs);
              if (storedPrefs) applyPrefsUpdate(storedPrefs);
              if (window !== window.top && cfg && cfg.settings && cfg.settings.enabled !== false) {
                subframeActiveFallback = true;
                fullScanNeeded = true;
                scheduleRepair(true);
              }
            }
          } catch (_) {}
        });
        setTimeout(function () { nativeCallbacks.delete(cid); }, 2500);
        safari.extension.dispatchMessage("getConfig", { callbackID: cid });
      }
    } catch (_) {}
  }

  // --- Classifier (A): Noir Active State & Native Dark Gate (G_native_dark) ---
  function isNoirActiveInDoc(doc) {
    try {
      if (doc === document && window.__noirCoreState && typeof window.__noirCoreState.active === "boolean") {
        return window.__noirCoreState.active;
      }
      var styles = doc.querySelectorAll("style.noir");
      for (var i = 0; i < styles.length; i++) {
        var st = styles[i];
        if (!st.disabled && (!st.sheet || !st.sheet.disabled) && st.textContent && st.textContent.trim().length > 0) return true;
      }
    } catch (_) {}
    return window !== window.top && subframeActiveFallback;
  }

  function detectNativeDarkMode(doc, win) {
    try {
      var de = doc.documentElement;
      if (!de) return false;
      if (de.getAttribute("data-noir-native-dark") === "1") return true;
      var meta = doc.querySelector ? doc.querySelector('meta[name="color-scheme"]:not([data-noir-meta])') : null;
      var mc = meta ? String(meta.getAttribute("data-noir-orig-content") || meta.getAttribute("content") || "").toLowerCase().trim() : "";
      if (mc === "dark" || mc === "only dark") return true;
      var dt = (de.getAttribute("data-theme") || de.getAttribute("data-bs-theme") || de.getAttribute("data-color-mode") || "").toLowerCase();
      var cls = (de.className || "") + " " + (doc.body ? (doc.body.className || "") : "");
      if (dt === "dark" || dt === "night" || /\b(dark|dark-mode|theme-dark|night)\b/i.test(cls)) {
        var target = doc.body || de;
        var cs = win.getComputedStyle(target);
        var bg0 = cs ? parseColor(cs.backgroundColor) : null;
        if (bg0 && bg0.a > 0.5 && rgbToOklch(bg0.r, bg0.g, bg0.b).L < 0.28) return true;
      }
    } catch (_) {}
    return false;
  }

  // Theme vars change only with Noir's own sheets / prefs; runRepair (rAF, after every Noir style lifecycle change)
  // reads them fresh and refreshes this cache. Event/observer paths use the cache: a getComputedStyle(:root) there
  // forced a full-document style recalc mid-task (measured: up to 44 ms per call, 252 calls on nike.com).
  var themeVarsCache = null, themeVarsCacheSmear = null;
  function cachedThemeVars(doc) {
    if (doc === document && themeVarsCache && themeVarsCacheSmear === prefs.antiSmear) return themeVarsCache;
    return readThemeVars(doc);
  }
  function readThemeVars(doc) {
    var tvOut = readThemeVarsFresh(doc);
    if (doc === document) { themeVarsCache = tvOut; themeVarsCacheSmear = prefs.antiSmear; }
    return tvOut;
  }
  function readThemeVarsFresh(doc) {
    try {
      var cs = doc.defaultView.getComputedStyle(doc.documentElement);
      var bg = (cs.getPropertyValue("--noir-base-bg") || cs.getPropertyValue("--noir-base-background") || "").trim();
      var text = (cs.getPropertyValue("--noir-base-text") || "").trim();
      var border = (cs.getPropertyValue("--noir-base-border") || "").trim();
      if (!bg && window !== window.top && subframeActiveFallback) {
        bg = "#000000"; text = "#e8e8e8"; border = "#262626";
      }
      if (!bg) return null;
      var bgRgb = parseColor(bg) || { r: 0, g: 0, b: 0, a: 1 };
      var bgLum = relativeLuminance(bgRgb);
      var isLightTheme = bgLum > 0.35;
      var isTrueBlack = bgLum < 0.005;
      var effectiveBg = (isTrueBlack && prefs.antiSmear) ? "#010101" : bg;
      var effectiveText = isTrueBlack ? "#e8e8e8" : (text || "#e8e6e3");
      return {
        bg: effectiveBg,
        rawBg: bg,
        text: effectiveText,
        headingText: isTrueBlack ? "#ffffff" : (text || "#ffffff"),
        border: isTrueBlack ? "#262626" : (border || "#555555"),
        bgRgb: parseColor(effectiveBg) || bgRgb,
        textRgb: parseColor(effectiveText) || { r: 232, g: 232, b: 232, a: 1 },
        isTrueBlack: isTrueBlack,
        isLightTheme: isLightTheme
      };
    } catch (_) { return null; }
  }

  // --- Unlayered !important OLED Stylesheet Builder (3 Control Archetypes + Slot Backdrop + Zero opacity:1 on img) ---
  // Surface tokens painted by buildEnhanceCSS, as { black-theme hex, non-black mix % of --noir-base-bg into
  // --noir-base-text }. readElementPlan's contrast math MUST model the colour the CSS actually paints, or
  // text boosts are computed against the wrong background on Dark/Gray/custom themes.
  var SURFACE_TOKENS = {
    base: { black: null, mix: 100 },
    card: { black: null, mix: 93 },
    overlay: { black: "#101010", mix: 88 },
    input: { black: "#0a0a0a", mix: 94 },
    button: { black: "#121212", mix: 90 },
    drawer: { black: "#060606", mix: 96 }
  };
  function plannedSurfaceRgb(kind, vars) {
    var t = SURFACE_TOKENS[kind] || SURFACE_TOKENS.card;
    if (vars.isTrueBlack) return t.black ? parseColor(t.black) : vars.bgRgb;
    var w = t.mix / 100, b = vars.bgRgb, x = vars.textRgb;
    return { r: Math.round(b.r * w + x.r * (1 - w)), g: Math.round(b.g * w + x.g * (1 - w)), b: Math.round(b.b * w + x.b * (1 - w)), a: 1 };
  }

  // Legibility-floor rules duplicated into @layer noir-floor (declared first by noir-prepaint): an author's layered
  // !important (Tailwind v4 "!text-*", "!bg-*") outranks every unlayered !important, so the floor could not correct
  // text it measured as unreadable. Same values as the unlayered copies — this only changes who wins a conflict.
  // Shadow trees: our sheet is appended (prepending would let a component's later unlayered !important win ties), so
  // noir-floor is a LATE layer there: it beats the component's unlayered !important, not its own earlier layers. Core
  // rewrites a component's layered colour rules itself (probed: layered white card + ink -> black/light, 17-21:1).
  function floorLayerCSS(isShadow, vars) {
    var t = vars.text;
    return "@layer noir-floor {\n" +
      "[data-noir-text=\"ink\"] { color: #0a0a0a !important; -webkit-text-fill-color: currentColor !important; }\n" +
      // Inked fields sit on a light surface: the global #8c8c8c placeholder reads ~1.6:1 there (live: teal footer bar).
      "[data-noir-text=\"ink\"]::placeholder { color: #4d4d4d !important; -webkit-text-fill-color: #4d4d4d !important; }\n" +
      "[data-noir-text=\"boost\"] { color: var(--noir-enh-fg, " + t + ") !important; -webkit-text-fill-color: currentColor !important; }\n" +
      "text[data-noir-text=\"boost\"], tspan[data-noir-text=\"boost\"] { fill: var(--noir-enh-fg, " + t + ") !important; }\n" +
      "[data-noir-text=\"boost\"][data-noir-fg=\"white\"] { color: #ffffff !important; }\n" +
      "[data-noir-text=\"boost\"][data-noir-fg=\"hi\"] { color: #e8e8e8 !important; }\n" +
      "[data-noir-text=\"boost\"][data-noir-fg=\"mid\"] { color: #cfcfcf !important; }\n" +
      "[data-noir-text=\"boost\"][data-noir-fg=\"lo\"] { color: #a8a8a8 !important; }\n" +
      "[data-noir-text-opacity=\"1\"] { opacity: 0.88 !important; }\n" +
      (vars.isLightTheme ? "" :
        "[data-noir-on-light-mat=\"1\"], [data-noir-on-light-mat=\"1\"] *:not([data-noir-dark-btn=\"1\"]):not([data-noir-dark-btn=\"1\"] *) { color: #111111 !important; -webkit-text-fill-color: #111111 !important; }\n") +
      "}\n";
  }

  function buildEnhanceCSS(isShadow, vars) {
    if (vars && vars.isLightTheme) {
      // Light themes: Core owns the palette. Ship only the legibility floor (+ HDR limit), and — for closed
      // shadow roots Core cannot reach — map the bridge's surface/text tags onto the light theme's poles.
      var lsel = isShadow ? ":host " : ":root:not(#_):not(#_) ";
      return "@media screen {\n" +
        lsel + "[data-noir-text=\"boost\"], [data-noir-text=\"boost\"][data-noir-text=\"boost\"] { color: var(--noir-enh-fg, " + vars.text + ") !important; -webkit-text-fill-color: currentColor !important; }\n" +
        lsel + "text[data-noir-text=\"boost\"], tspan[data-noir-text=\"boost\"] { fill: var(--noir-enh-fg, " + vars.text + ") !important; }\n" +
        lsel + "[data-noir-text-opacity=\"1\"], [data-noir-text-opacity=\"1\"][data-noir-text-opacity=\"1\"] { opacity: 0.88 !important; }\n" +
        (isShadow ? "[data-noir-surface=\"card\"] { background-color: " + vars.bg + " !important; }\n[data-noir-text=\"base\"] { color: " + vars.text + " !important; -webkit-text-fill-color: " + vars.text + " !important; }\n" : "") +
        (prefs.hdrLimit ? "img, video, picture, canvas { dynamic-range-limit: standard !important; }\n" : "") +
        floorLayerCSS(isShadow, vars) +
        "}\n";
    }
    var rootSel = isShadow ? ":host" : ":root";
    var varPrefix = "";
    if (isShadow && vars) {
      varPrefix =
        rootSel + " {\n" +
        "  --noir-base-bg: " + vars.bg + ";\n" +
        "  --noir-base-text: " + vars.text + ";\n" +
        "  --noir-base-border: " + vars.border + ";\n" +
        "}\n";
    }
    var surf1 = vars.isTrueBlack ? "#0a0a0a" : "color-mix(in srgb, var(--noir-base-bg) 94%, var(--noir-base-text))";
    var surf2 = vars.isTrueBlack ? "#121212" : "color-mix(in srgb, var(--noir-base-bg) 89%, var(--noir-base-text))";
    var cardSurf = vars.isTrueBlack ? vars.bg : "color-mix(in srgb, var(--noir-base-bg) 93%, var(--noir-base-text))";
    var overlaySurf = vars.isTrueBlack ? "#101010" : "color-mix(in srgb, var(--noir-base-bg) 88%, var(--noir-base-text))";
    var inputSurf = vars.isTrueBlack ? "#0a0a0a" : "color-mix(in srgb, var(--noir-base-bg) 94%, var(--noir-base-text))";
    var btnSurf = vars.isTrueBlack ? "#121212" : "color-mix(in srgb, var(--noir-base-bg) 90%, var(--noir-base-text))";
    var hdrSurf = vars.isTrueBlack ? vars.bg : "var(--noir-base-bg)";
    var salientBorder = vars.isTrueBlack ? "#262626" : "color-mix(in srgb, var(--noir-base-bg) 70%, var(--noir-base-text))";
    var drawerBg = vars.isTrueBlack ? "#060606" : "color-mix(in srgb, var(--noir-base-bg) 96%, var(--noir-base-text))";
    var relSurfBg = vars.isTrueBlack ? "#0c0c0c" : "color-mix(in srgb, var(--noir-base-bg) 92%, var(--noir-base-text))";
    var relEdgeBg = vars.isTrueBlack ? "#101010" : "color-mix(in srgb, var(--noir-base-bg) 88%, var(--noir-base-text))";
    var glassBg = vars.isTrueBlack ? "rgba(0, 0, 0, 0.82)" : "color-mix(in srgb, var(--noir-base-bg) 84%, transparent)";
    var skelA = vars.isTrueBlack ? "#060606" : "color-mix(in srgb, var(--noir-base-bg) 95%, var(--noir-base-text))";
    var skelB = vars.isTrueBlack ? "#121212" : "color-mix(in srgb, var(--noir-base-bg) 86%, var(--noir-base-text))";
    var antiSmearVars = (!isShadow && vars.isTrueBlack && prefs.antiSmear) ? ("  --noir-base-bg: #010101 !important;\n  --noir-base-background: #010101 !important;\n") : "";
    var antiSmearCanvas = (!isShadow && vars.isTrueBlack && prefs.antiSmear) ? "html, body { background-color: #010101 !important; }\n" : "";
    var hdrRule = prefs.hdrLimit ? "img, video, picture, canvas { dynamic-range-limit: standard !important; }\n" : "";

    return (
      "@media screen {\n" +
      varPrefix +
      rootSel + " {\n" +
      "  color-scheme: dark !important;\n" +
      antiSmearVars +
      "  --noir-surface-0: " + vars.bg + ";\n" +
      "  --noir-surface-1: " + surf1 + ";\n" +
      "  --noir-surface-2: " + surf2 + ";\n" +
      "  --noir-enh-surface-base: " + vars.bg + ";\n" +
      "  --noir-enh-surface-card: " + cardSurf + ";\n" +
      "  --noir-enh-surface-overlay: " + overlaySurf + ";\n" +
      "  --noir-enh-surface-input: " + inputSurf + ";\n" +
      "  --noir-enh-surface-button: " + btnSurf + ";\n" +
      "  --noir-enh-surface-header: " + hdrSurf + ";\n" +
      "  --noir-enh-border-salient: " + salientBorder + ";\n" +
      "  --noir-enh-control-border: color-mix(in srgb, var(--noir-base-bg) 48%, var(--noir-base-text));\n" +
      "  --noir-enh-control-fill: color-mix(in srgb, var(--noir-base-bg) 88%, var(--noir-base-text));\n" +
      "}\n" +
      antiSmearCanvas +
      "::selection, *::selection { background-color: rgba(59, 130, 246, 0.48) !important; color: #ffffff !important; -webkit-text-fill-color: #ffffff !important; text-shadow: none !important; }\n" +
      "::-moz-selection, *::-moz-selection { background-color: rgba(59, 130, 246, 0.48) !important; color: #ffffff !important; text-shadow: none !important; }\n" +
      "::view-transition-old(root), ::view-transition-new(root), ::view-transition-group(root) { background-color: " + vars.bg + " !important; }\n" +
      (vars.isTrueBlack ? "body { -webkit-font-smoothing: antialiased; }\n" : "") +
      "::placeholder { color: #8c8c8c !important; opacity: 1 !important; }\n" +
      "input, textarea, select, button, progress, meter, [contenteditable=\"true\"] { color-scheme: dark !important; }\n" +
      "input:not([type=\"hidden\"]):not([type=\"checkbox\"]):not([type=\"radio\"]):not([type=\"range\"]):not([type=\"color\"]):not([type=\"file\"]):not([type=\"submit\"]):not([type=\"button\"]):not([type=\"reset\"]):not([type=\"image\"]),\n" +
      "textarea, [contenteditable=\"true\"]:not(.cm-editor):not(.cm-editor *):not(.monaco-editor):not(.monaco-editor *):not(.ace_editor):not(.ace_editor *):not(.CodeMirror):not(.CodeMirror *) { caret-color: #ffffff; }\n" +
      "input[type=\"search\"]::-webkit-search-decoration, input[type=\"search\"]::-webkit-search-cancel-button, input[type=\"search\"]::-webkit-textfield-decoration-container { background-color: transparent !important; }\n" +
      "input[type=\"date\"], input[type=\"time\"], input[type=\"datetime-local\"], input[type=\"month\"], input[type=\"week\"] { color: " + vars.text + " !important; }\n" +
      "option, optgroup { background-color: " + vars.bg + "; color: " + vars.text + "; }\n" +
      "input:-webkit-autofill:not([data-noir-input-transparent=\"1\"]), input:-webkit-autofill:hover:not([data-noir-input-transparent=\"1\"]), input:-webkit-autofill:focus:not([data-noir-input-transparent=\"1\"]),\n" +
      "textarea:-webkit-autofill:not([data-noir-input-transparent=\"1\"]), select:-webkit-autofill {\n" +
      "  -webkit-text-fill-color: #ededed !important;\n" +
      "  -webkit-box-shadow: 0 0 0 1000px var(--noir-enh-surface-input) inset !important;\n" +
      "  box-shadow: 0 0 0 1000px var(--noir-enh-surface-input) inset !important;\n" +
      "  caret-color: #ffffff !important;\n" +
      "  transition: background-color 999999s ease-in-out 0s;\n" +
      "}\n" +
      "::-webkit-calendar-picker-indicator { filter: invert(0.85) !important; }\n" +
      "dialog, [popover] { background-color: var(--noir-enh-surface-base); color: " + vars.text + "; }\n" +
      "dialog::backdrop, [popover]::backdrop { background-color: rgba(0, 0, 0, 0.82) !important; }\n" +
      ":fullscreen:not(video), :-webkit-full-screen:not(video) { background-color: " + vars.bg + "; color: " + vars.text + "; }\n" +
      "video, canvas, picture, iframe[src*=\"youtube.com\"], iframe[src*=\"youtu.be\"], iframe[src*=\"vimeo.com\"] { color-scheme: normal; }\n" +
      hdrRule +
      "iframe { color-scheme: dark !important; }\n" +
      "iframe[data-noir-frame-adopted=\"1\"] { background-color: transparent !important; }\n" +
      "iframe[data-noir-frame-unadopted=\"1\"] { background-color: var(--noir-enh-surface-button) !important; border: 1px solid #2e2e2e !important; border-radius: 6px; }\n" +
      "[data-noir-colrule=\"1\"] { column-rule-color: var(--noir-enh-border-salient) !important; }\n" +
      "table[data-noir-table-collapse=\"1\"], table[data-noir-table-collapse=\"1\"] td, table[data-noir-table-collapse=\"1\"] th { border-color: var(--noir-enh-border-salient) !important; }\n" +
      ".katex *, mjx-container *, math, math * { border-color: currentColor !important; }\n" +
      ".shiki, .shiki span { color: var(--shiki-dark, inherit) !important; background-color: var(--shiki-dark-bg, transparent) !important; }\n" +
      "apple-pay-button, [style*=\"-apple-pay-button\"], .apple-pay-button { -apple-pay-button-style: white-outline !important; }\n" +
      "input[type=\"color\"], [data-noir-swatch=\"1\"] { box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.28) !important; filter: none !important; }\n" +
      "[data-noir-swatch-bg=\"1\"] { background-color: var(--noir-enh-swatch-bg) !important; background-image: none !important; }\n" +
      "[data-noir-swatch-bg=\"2\"] { background-color: var(--noir-enh-swatch-bg, transparent) !important; background-image: var(--noir-enh-swatch-bgi) !important; }\n" +
      scrimCSS(vars) +
      // Switch thumbs Core darkened onto an equally dark track: the on/off state must stay visible.
      // Doubled attribute = higher specificity: a white knob is also tagged surface=card, whose rule comes later.
      "[data-noir-switch-thumb=\"1\"][data-noir-switch-thumb] { background-image: none !important; background-color: #d9d9d9 !important; }\n" +
      "body[bgcolor], table[bgcolor], tr[bgcolor], td[bgcolor], th[bgcolor] { background-color: var(--noir-enh-surface-base); }\n" +
      "font[color] { color: " + vars.text + "; }\n" +
      "[data-noir-surface=\"base\"] { background-color: var(--noir-enh-surface-base) !important; }\n" +
      "[data-noir-surface=\"card\"] { background-color: var(--noir-enh-surface-card) !important; }\n" +
      "[data-noir-surface=\"overlay\"] { background-color: var(--noir-enh-surface-overlay) !important; border: 1px solid rgba(255, 255, 255, 0.12) !important; }\n" +
      "[data-noir-surface=\"button\"] { background-color: var(--noir-enh-surface-button) !important; color: #ededed !important; }\n" +
      "[data-noir-surface=\"input\"] { background-color: var(--noir-enh-surface-input) !important; color: " + vars.text + " !important; border-color: var(--noir-enh-border-salient) !important; }\n" +
      "[data-noir-input-transparent=\"1\"] { background-color: transparent !important; border-color: transparent !important; box-shadow: none !important; }\n" +
      // Classifier (C): 3 Control Archetypes (replaces deleted global white outline)
      "[data-noir-selected=\"pill-chip\"] { background-color: var(--noir-surface-2, #1a1a1a) !important; color: #ffffff !important; -webkit-text-fill-color: #ffffff !important; border-color: rgba(255, 255, 255, 0.42) !important; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.42) !important; font-weight: 600 !important; }\n" +
      "[data-noir-selected=\"pill-chip\"] * { color: #ffffff !important; -webkit-text-fill-color: #ffffff !important; }\n" +
      "[data-noir-selected=\"nav-row\"] { background-color: var(--noir-surface-1, #141414) !important; color: #ffffff !important; -webkit-text-fill-color: #ffffff !important; box-shadow: inset 2px 0 0 0 rgba(255, 255, 255, 0.65) !important; }\n" +
      "[data-noir-selected=\"nav-row\"] * { color: #ffffff !important; -webkit-text-fill-color: #ffffff !important; }\n" +
      "[data-noir-selected=\"tab-indicator\"] { color: #ffffff !important; -webkit-text-fill-color: #ffffff !important; box-shadow: inset 0 -2px 0 0 #ffffff !important; font-weight: 600 !important; }\n" +
      "[data-noir-selected=\"tab-indicator\"] * { color: #ffffff !important; -webkit-text-fill-color: #ffffff !important; }\n" +
      // Classifier (F): Relational Elevation & Partial Slide-Over Drawer
      "[data-noir-drawer=\"partial\"] { background-color: " + drawerBg + " !important; box-shadow: inset 1px 0 0 rgba(255, 255, 255, 0.10), inset -1px 0 0 rgba(255, 255, 255, 0.10) !important; }\n" +
      "[data-noir-rel-surface=\"1\"] { background-color: " + relSurfBg + " !important; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.11) !important; }\n" +
      "[data-noir-rel-edge=\"1\"] { background-color: " + relEdgeBg + " !important; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12) !important; }\n" +
      "[data-noir-glass=\"1\"] { background-color: " + glassBg + " !important; border-bottom: 1px solid rgba(255, 255, 255, 0.14) !important; }\n" +
      "[data-noir-header-opaque=\"1\"] { background-color: var(--noir-enh-surface-header) !important; border-bottom: 1px solid rgba(255, 255, 255, 0.14) !important; }\n" +
      "[data-noir-bg-grad=\"1\"] { background-image: none !important; }\n" +
      "[data-noir-sprite-btn=\"1\"] { background-image: none !important; background-color: var(--noir-enh-surface-button) !important; border-color: var(--noir-enh-border-salient) !important; }\n" +
      "[data-noir-sprite-cap=\"1\"] { background-image: none !important; background-color: transparent !important; }\n" +
      "[data-noir-fade-mask=\"1\"] { background-image: var(--noir-enh-fade-grad) !important; }\n" +
      // Classifier (E): Lifted OKLCH gradient text (never uses shorthand `background`)
      "[data-noir-grad-text=\"lifted\"] { background-image: var(--noir-enh-grad-text) !important; }\n" +
      "[data-noir-grad-text=\"fallback\"] { -webkit-text-fill-color: #ffffff !important; color: #ffffff !important; background-clip: border-box !important; -webkit-background-clip: border-box !important; background-image: none !important; }\n" +
      "[data-noir-inset-shadow=\"1\"] { box-shadow: none !important; }\n" +
      "[data-noir-strip-shadow=\"1\"] { text-shadow: none !important; }\n" +
      "[data-noir-blend-reset=\"1\"] { mix-blend-mode: normal !important; background-blend-mode: normal !important; }\n" +
      "[data-noir-border-img-reset=\"1\"] { border-image-source: none !important; }\n" +
      "[data-noir-pseudo-before=\"1\"]::before { background-color: var(--noir-enh-surface-card) !important; background-image: none !important; }\n" +
      "[data-noir-pseudo-after=\"1\"]::after { background-color: var(--noir-enh-surface-card) !important; background-image: none !important; }\n" +
      "[data-noir-pseudo-before=\"mark\"]::before, [data-noir-pseudo-after=\"mark\"]::after, [data-noir-mark=\"1\"] { background-color: rgb(140, 140, 140) !important; }\n" +
      "[data-noir-pseudo-before=\"fade\"]::before { background-image: var(--noir-enh-fade-before, linear-gradient(transparent, " + vars.bg + ")) !important; }\n" +
      "[data-noir-pseudo-after=\"fade\"]::after { background-image: var(--noir-enh-fade-after, linear-gradient(transparent, " + vars.bg + ")) !important; }\n" +
      "[data-noir-callout=\"1\"] { background-color: var(--noir-enh-callout-bg) !important; border-left: 3px solid var(--noir-enh-callout-border) !important; border-color: var(--noir-enh-callout-border) !important; }\n" +
      "[data-noir-skeleton=\"1\"] { background-image: linear-gradient(90deg, " + skelA + " 0%, " + skelB + " 50%, " + skelA + " 100%) !important; background-color: " + surf1 + " !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-text=\"base\"], [data-noir-text=\"base\"][data-noir-text=\"base\"] { color: " + vars.text + " !important; -webkit-text-fill-color: " + vars.text + " !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-text=\"heading\"], [data-noir-text=\"heading\"][data-noir-text=\"heading\"] { color: " + vars.headingText + " !important; -webkit-text-fill-color: " + vars.headingText + " !important; }\n" +
      // -webkit-text-fill-color: currentColor inherits as a KEYWORD, so descendants with their own colour keep
      // painting their own colour (a fixed fill would leak the parent's boost onto e.g. inline <code> chips).
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-text=\"ink\"], [data-noir-text=\"ink\"][data-noir-text=\"ink\"] { color: #0a0a0a !important; -webkit-text-fill-color: currentColor !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-text=\"boost\"], [data-noir-text=\"boost\"][data-noir-text=\"boost\"] { color: var(--noir-enh-fg, " + vars.text + ") !important; -webkit-text-fill-color: currentColor !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "text[data-noir-text=\"boost\"], tspan[data-noir-text=\"boost\"] { fill: var(--noir-enh-fg, " + vars.text + ") !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-text=\"boost\"][data-noir-fg=\"white\"] { color: #ffffff !important; -webkit-text-fill-color: currentColor !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-text=\"boost\"][data-noir-fg=\"hi\"] { color: #e8e8e8 !important; -webkit-text-fill-color: currentColor !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-text=\"boost\"][data-noir-fg=\"mid\"] { color: #cfcfcf !important; -webkit-text-fill-color: currentColor !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-text=\"boost\"][data-noir-fg=\"lo\"] { color: #a8a8a8 !important; -webkit-text-fill-color: currentColor !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-text-opacity=\"1\"], [data-noir-text-opacity=\"1\"][data-noir-text-opacity=\"1\"] { opacity: 0.88 !important; }\n" +
      "[data-noir-svg-icon=\"1\"] { filter: invert(1) hue-rotate(180deg) brightness(1.12) !important; }\n" +
      "[data-noir-svg-lift=\"1\"] { fill: #e8e8e8 !important; }\n" +
      "[data-noir-svg-badge=\"1\"] { filter: drop-shadow(0 0 1px rgba(255, 255, 255, 0.28)) !important; }\n" +
      "svg[data-noir-svg-watermark=\"1\"] { opacity: 0.16 !important; }\n" +
      "[data-noir-mask-invert=\"1\"] { background-color: #e5e5e5 !important; }\n" +
      // r10: masked pseudo glyphs (paint = background-color through a url() mask) and indicator dots on small controls.
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-glyph-before=\"fg\"]::before, " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-glyph-after=\"fg\"]::after { background-color: currentColor !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-glyph-before=\"lt\"]::before, " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-glyph-after=\"lt\"]::after { background-color: #e5e5e5 !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-glyph-before=\"dk\"]::before, " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-glyph-after=\"dk\"]::after { background-color: #111111 !important; }\n" +
      // r13: "au" = the AUTHOR's glyph paint over raster media (the raster is unchanged by Noir, so the author's colour is
      // the legible one); "lift" = a url() sprite glyph drawn for a light backdrop Core darkened (never-darkening lift).
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-glyph-before=\"au\"]::before { background-color: var(--noir-enh-glyph-au-before) !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-glyph-after=\"au\"]::after { background-color: var(--noir-enh-glyph-au-after) !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-glyph-before=\"lift\"]::before, " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-glyph-after=\"lift\"]::after { filter: contrast(0.3333) brightness(1.5) !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-edge-fg=\"1\"] { border-color: currentColor !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-dot=\"self\"], " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-dot=\"before\"]::before, " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_) ") + "[data-noir-dot=\"after\"]::after { filter: invert(1) hue-rotate(180deg) !important; }\n" +
      "[data-noir-filter-invert=\"1\"] { filter: var(--noir-enh-filter, brightness(0) invert(1)) !important; }\n" +
      // Classifier (D): Shared Media Slot Wrapper, All 7 Transparent-Image Modes & Light-Mat Overlay Contrast (ZERO opacity override on <img>!)
      // Studio-gray mat #c4c8ce (was #d8dce2): ~18% less luminance — full-luminance mats glared as a grid of light tiles on
      // true black (user report: nike/persol product grids); dark product parts still clear ~10:1 against it.
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-slot=\"studio-gray\"] { background-color: #c4c8ce !important; background-image: none !important; border-radius: 10px !important; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08) !important; }\n" +
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-slot=\"light-pill\"] { background-color: #e6e8ec !important; background-image: none !important; border-radius: 10px !important; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08) !important; }\n" +
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-slot=\"white-mat\"] { background-color: #ffffff !important; background-image: none !important; border-radius: 10px !important; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08) !important; }\n" +
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-slot=\"neutral-pad\"] { background-color: #2c2f36 !important; background-image: none !important; border-radius: 10px !important; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14) !important; }\n" +
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-slot] img { filter: none !important; mix-blend-mode: normal !important; }\n" +
      // r11 mat frames: the image's own mat sits inside the same-colour frame; its edge shadow would draw a seam.
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-frame=\"1\"] img[data-noir-timg] { box-shadow: none !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "[data-noir-on-light-mat=\"1\"], " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "[data-noir-on-light-mat=\"1\"] *:not([data-noir-dark-btn=\"1\"]):not([data-noir-dark-btn=\"1\"] *) { color: #111111 !important; -webkit-text-fill-color: #111111 !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "[data-noir-on-light-mat=\"1\"] { border-color: rgba(0, 0, 0, 0.32) !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "[data-noir-on-light-mat=\"1\"]::before, " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "[data-noir-on-light-mat=\"1\"]::after, " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "[data-noir-on-light-mat=\"1\"] *:not([data-noir-dark-btn=\"1\"]):not([data-noir-dark-btn=\"1\"] *)::before, " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "[data-noir-on-light-mat=\"1\"] *:not([data-noir-dark-btn=\"1\"]):not([data-noir-dark-btn=\"1\"] *)::after { color: #111111 !important; -webkit-text-fill-color: #111111 !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "[data-noir-on-light-mat=\"1\"] svg:not([data-noir-dark-btn=\"1\"]):not([data-noir-dark-btn=\"1\"] *), " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "svg[data-noir-on-light-mat=\"1\"] { color: #111111 !important; filter: brightness(0) !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "[data-noir-on-light-mat=\"1\"] svg:not([data-noir-dark-btn=\"1\"]):not([data-noir-dark-btn=\"1\"] *) [fill]:not([fill=\"none\"]):not([fill=\"transparent\"]):not([fill^=\"url(\"]), " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "svg[data-noir-on-light-mat=\"1\"] [fill]:not([fill=\"none\"]):not([fill=\"transparent\"]):not([fill^=\"url(\"]) { fill: #111111 !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "[data-noir-on-light-mat=\"1\"] svg:not([data-noir-dark-btn=\"1\"]):not([data-noir-dark-btn=\"1\"] *) [stroke]:not([stroke=\"none\"]):not([stroke=\"transparent\"]):not([stroke^=\"url(\"]), " + (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "svg[data-noir-on-light-mat=\"1\"] [stroke]:not([stroke=\"none\"]):not([stroke=\"transparent\"]):not([stroke^=\"url(\"]) { stroke: #111111 !important; }\n" +
      rootSel + " [data-noir-timg=\"smart-invert\"], html body img[data-noir-timg=\"smart-invert\"] { filter: invert(1) hue-rotate(180deg) brightness(1.12) !important; background-color: transparent !important; }\n" +
      rootSel + " [data-noir-timg=\"smart-halo\"], " + rootSel + " [data-noir-timg=\"halo\"], html body img[data-noir-timg=\"halo\"] { filter: drop-shadow(0 0 0.65px rgba(255, 255, 255, 0.92)) !important; background-color: transparent !important; }\n" +
      rootSel + " [data-noir-timg=\"studio-gray\"], html body img[data-noir-timg=\"studio-gray\"] { background-color: #c4c8ce !important; background-image: none !important; border-radius: 10px !important; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08) !important; box-sizing: border-box !important; filter: none !important; mix-blend-mode: normal !important; }\n" +
      rootSel + " [data-noir-timg=\"light-pill\"], html body img[data-noir-timg=\"light-pill\"] { background-color: #e6e8ec !important; background-image: none !important; border-radius: 10px !important; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08) !important; padding: 4px 6px !important; box-sizing: border-box !important; filter: none !important; mix-blend-mode: normal !important; }\n" +
      rootSel + " [data-noir-timg=\"white-mat\"], html body img[data-noir-timg=\"white-mat\"] { background-color: #ffffff !important; background-image: none !important; border-radius: 10px !important; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.08) !important; padding: 4px 6px !important; box-sizing: border-box !important; filter: none !important; mix-blend-mode: normal !important; }\n" +
      "html body img[data-noir-timg=\"backing\"] { background-color: #ffffff !important; }\n" +
      (isShadow ? rootSel + " " : ":root:not(#_):not(#_):not(#_) ") + "[data-noir-plate=\"1\"] { background-color: #e6e8ec !important; }\n" +
      rootSel + " [data-noir-timg=\"smart-cutout\"], " + rootSel + " [data-noir-timg=\"neutral-pad\"], html body img[data-noir-timg=\"neutral-pad\"] { background-color: #2c2f36 !important; background-image: none !important; border-radius: 10px !important; box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16) !important; box-sizing: border-box !important; filter: none !important; mix-blend-mode: normal !important; }\n" +
      // CSS background-image cutouts: the mat is the element's OWN background-color, painted beneath its image
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-bg-restore=\"1\"] { background-image: var(--noir-enh-bg-orig) !important; }\n" +
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-bg=\"studio-gray\"] { background-color: #c4c8ce !important; border-radius: 10px !important; }\n" +
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-bg=\"light-pill\"] { background-color: #e6e8ec !important; border-radius: 10px !important; }\n" +
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-bg=\"white-mat\"] { background-color: #ffffff !important; border-radius: 10px !important; }\n" +
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-bg=\"neutral-pad\"], " + (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-bg=\"smart-cutout\"] { background-color: #2c2f36 !important; border-radius: 10px !important; }\n" +
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-bg=\"smart-invert\"] { filter: invert(1) hue-rotate(180deg) brightness(1.12) !important; }\n" +
      (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-bg=\"halo\"], " + (isShadow ? rootSel + " " : "html body ") + "[data-noir-timg-bg=\"smart-halo\"] { filter: drop-shadow(0 0 0.65px rgba(255, 255, 255, 0.92)) !important; }\n" +
      "[data-noir-qr=\"1\"] { background-color: #ffffff !important; padding: 8px !important; border: 2px solid #ffffff !important; border-radius: 6px !important; filter: none !important; box-sizing: content-box !important; }\n" +
      rootSel + " canvas[data-noir-canvas-adapt=\"1\"], canvas[data-noir-canvas-adapt=\"1\"] { filter: invert(0.92) hue-rotate(180deg) brightness(0.94) contrast(1.06) !important; }\n" +
      "canvas[data-noir-canvas-dim=\"1\"]:not([data-noir-canvas-adapt=\"1\"]) { filter: brightness(0.55) !important; }\n" +
      // r14: light-wash backdrop images (decorative smooth gradient/paper washes behind copy) are DIMMED, never inverted: a
      // monotone brightness(.1) takes the light band to near-black and can't lift the wash's own dark parts (an invert
      // turned squarespace's white->black curve light at the bottom, under white copy).
      rootSel + " img[data-noir-timg=\"wash\"], html body img[data-noir-timg=\"wash\"] { filter: brightness(0.1) !important; }\n" +
      // A mostly-LIGHT backdrop canvas under light text gets the full adaptation even when it is colourful (the bridge's
      // chromatic guard keeps 3D product viewers un-inverted; those have no text over them, so they never get here).
      "canvas[data-noir-canvas-dim=\"adapt\"]:not([data-noir-canvas-adapt=\"1\"]) { filter: invert(0.92) hue-rotate(180deg) brightness(0.94) contrast(1.06) !important; }\n" +
      // r13: image-filled text on a darkened backdrop is LIFTED, never inverted: per channel x' = 0.5x + 0.5
      // (contrast(1/3) then brightness(1.5)) is monotone, keeps hue and never darkens a pixel, with a floor that clears
      // 3:1 on black. invert+hue-rotate turned bright warm artwork dark (amber -> brown; live: stripe.com/startups
      // "20,000+" 3.34 -> 2.36 once the reveal mask swept onto the orange part of the art).
      "[data-noir-fill-invert=\"1\"] { filter: contrast(0.3333) brightness(1.5) !important; }\n" +
      "input[type=\"checkbox\"]:not(:checked), input[type=\"radio\"]:not(:checked) { background-color: var(--noir-enh-control-fill) !important; border: 1.5px solid var(--noir-enh-control-border) !important; outline: 1px solid var(--noir-enh-control-border); outline-offset: -1px; }\n" +
      "hr { border-color: var(--noir-enh-border-salient) !important; opacity: 0.9; }\n" +
      "table { border-color: var(--noir-enh-border-salient); }\n" +
      "progress, [role=\"progressbar\"], input[type=\"range\"] { background-color: var(--noir-enh-control-fill); border-color: var(--noir-enh-border-salient); }\n" +
      "[data-noir-border=\"salient\"] { border-color: var(--noir-enh-border-salient) !important; }\n" +
      "[data-noir-control=\"box\"] { border-color: var(--noir-enh-control-border) !important; background-color: var(--noir-enh-control-fill) !important; }\n" +
      floorLayerCSS(isShadow, vars) +
      "}\n"
    );
  }

  if (typeof document !== "undefined" && !window.__noirCspListenerBound) {
    window.__noirCspListenerBound = true;
    document.addEventListener("securitypolicyviolation", function (ev) {
      if (ev && ev.violatedDirective && ev.violatedDirective.indexOf("style-src") !== -1) cspBlockedInlineStyle = true;
    }, { passive: true });
  }

  function getCachedEnhanceCSS(isShadow, vars) {
    if (cachedCssKey !== lastThemeKey || !cachedCssDoc || !cachedCssShadow) {
      cachedCssKey = lastThemeKey;
      cachedCssDoc = buildEnhanceCSS(false, vars);
      cachedCssShadow = buildEnhanceCSS(true, vars);
    }
    return isShadow ? cachedCssShadow : cachedCssDoc;
  }

  function ensureStyleInRoot(root, isShadow, vars) {
    if (!root) return;
    var existing = root.querySelector("style[" + STYLE_ATTR + "]");
    if (existing && cachedCssKey === lastThemeKey && existing.className === "stylus" && existing.textContent) return;
    var css = getCachedEnhanceCSS(isShadow, vars);
    if (!isShadow && cspBlockedInlineStyle && typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.sendMessage) {
      try { chrome.runtime.sendMessage({ destination: "noirCsp", type: "insertCSS", css: css }, function () { void chrome.runtime.lastError; }); } catch (_) {}
    }
    if (!existing) {
      var doc = root.ownerDocument || root;
      existing = doc.createElement("style");
      existing.className = "stylus";
      existing.setAttribute(STYLE_ATTR, "1");
      existing.setAttribute("media", "screen");
      existing.textContent = css;
      var target = isShadow ? root : (doc.head || doc.documentElement);
      if (target) target.appendChild(existing);
    } else {
      if (existing.className !== "stylus") existing.className = "stylus";
      if (existing.textContent !== css) existing.textContent = css;
    }
  }

  var LIGHT_VAR_NAME_RE = /^--(bg|background|surface|canvas|page|body|card|panel|modal|popover|header|nav|sidebar|input|field|theme-bg)(?!.*(selection|highlight|inverse|invert|contrast|white|light|tooltip|badge|button|btn|cta|accent|brand|primary|promo|alert|toast|success|error|warning|info))/i;
  var SAFE_CSS_PROP_RE = /^--[a-zA-Z0-9_-]+$/;

  function scanStylesheetsForVars(doc, vars) {
    if (!doc || !vars || !vars.isTrueBlack || nativeDarkFloorOnly) return;
    var overrides = [];
    var seenProps = new Set();

    function inspectSheet(sheet) {
      if (!sheet) return;
      var rules;
      try { rules = sheet.cssRules; } catch (_) { return; }
      if (!rules) return;
      if (sheetRuleCounts.get(sheet) === rules.length) return;
      sheetRuleCounts.set(sheet, rules.length);
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i];
        if (typeof CSSPropertyRule !== "undefined" && r instanceof CSSPropertyRule) {
          if (r.name && SAFE_CSS_PROP_RE.test(r.name) && LIGHT_VAR_NAME_RE.test(r.name) && r.initialValue && !seenProps.has(r.name)) {
            var ic = parseColor(r.initialValue);
            if (ic && ic.a >= 0.7 && relativeLuminance(ic) > 0.55) {
              seenProps.add(r.name);
              overrides.push("  " + r.name + ": " + (/input|field/i.test(r.name) ? "#0a0a0a" : vars.bg) + " !important;");
            }
          }
          continue;
        }
        if (r.type === 1 && r.selectorText && r.selectorText.indexOf("::selection") === -1 && /^(:root|html|body|\*)(\s*,|$)/.test(r.selectorText.trim()) && r.style) {
          for (var j = 0; j < r.style.length; j++) {
            var prop = r.style[j];
            if (prop && SAFE_CSS_PROP_RE.test(prop) && LIGHT_VAR_NAME_RE.test(prop) && !seenProps.has(prop)) {
              var val = r.style.getPropertyValue(prop).trim();
              var pc = parseColor(val);
              if (pc && pc.a >= 0.7 && relativeLuminance(pc) > 0.55) {
                seenProps.add(prop);
                overrides.push("  " + prop + ": " + (/input|field/i.test(prop) ? "#0a0a0a" : vars.bg) + " !important;");
              }
            }
          }
        }
      }
    }

    try {
      if (doc.styleSheets) {
        for (var s = 0; s < doc.styleSheets.length; s++) {
          var sh = doc.styleSheets[s];
          if (sh.ownerNode && sh.ownerNode.hasAttribute && (sh.ownerNode.hasAttribute(STYLE_ATTR) || sh.ownerNode.hasAttribute(VAR_STYLE_ATTR))) continue;
          inspectSheet(sh);
        }
      }
      if (doc.adoptedStyleSheets) {
        for (var a = 0; a < doc.adoptedStyleSheets.length; a++) inspectSheet(doc.adoptedStyleSheets[a]);
      }
    } catch (_) {}

    if (overrides.length > 0) {
      var varCss = "@media screen { :root {\n" + overrides.join("\n") + "\n} }";
      var existing = doc.querySelector("style[" + VAR_STYLE_ATTR + "]");
      if (!existing) {
        existing = doc.createElement("style");
        existing.className = "stylus";
        existing.setAttribute(VAR_STYLE_ATTR, "1");
        existing.setAttribute("media", "screen");
        existing.textContent = varCss;
        (doc.head || doc.documentElement).appendChild(existing);
      } else {
        if (existing.className !== "stylus") existing.className = "stylus";
        if (existing.textContent !== varCss) existing.textContent = varCss;
      }
    }
  }

  // --- Shared Helpers ---
  function getPassCS(el, win, ctx) {
    if (!el || !win) return null;
    if (ctx && ctx.cs) {
      var cached = ctx.cs.get(el);
      if (cached !== undefined) return cached;
      var computed = null;
      try { computed = win.getComputedStyle(el); } catch (_) {}
      ctx.cs.set(el, computed);
      return computed;
    }
    try { return win.getComputedStyle(el); } catch (_) { return null; }
  }
  function isInsideProtectedZone(el, ctx) {
    if (ctx && ctx.hasProtected === false) return false;
    try { return !!(el && el.closest && (el.closest(CODE_EDITOR_SELECTOR) || el.closest(PROTECTED_WIDGET_SELECTOR) || el.closest(MAP_SELECTOR))); } catch (_) { return false; }
  }
  function isInsideMath(el, ctx) {
    if (ctx && ctx.hasMath === false) return false;
    try { return !!(el && el.closest && el.closest(MATH_SELECTOR)); } catch (_) { return false; }
  }
  function extractGradientColors(bgImg) {
    if (!bgImg || bgImg === "none" || bgImg.indexOf("gradient(") === -1) return null;
    var matches = bgImg.match(/rgba?\([^)]+\)|hsla?\([^)]+\)|oklch\([^)]+\)|oklab\([^)]+\)|lab\([^)]+\)|lch\([^)]+\)|color\([^)]+\)|#[0-9a-fA-F]{3,8}\b/g);
    if (!matches || !matches.length) return null;
    var parsed = [];
    for (var i = 0; i < matches.length; i++) { var c = parseColor(matches[i]); if (c) parsed.push(c); }
    return parsed.length ? parsed : null;
  }
  function hasLightGradient(bgImg) {
    if (!bgImg || bgImg === "none" || bgImg.indexOf("gradient(") === -1 || bgImg.indexOf("url(") !== -1) return false;
    var cols = extractGradientColors(bgImg);
    if (!cols) return false;
    var lightCount = 0;
    for (var i = 0; i < cols.length; i++) if (cols[i].a >= 0.4 && relativeLuminance(cols[i]) > LIGHT_BG_LUMINANCE) lightCount++;
    return lightCount >= Math.ceil(cols.length / 2);
  }
  function isGradientFadeOut(bgImg) {
    if (!bgImg || bgImg.indexOf("gradient(") === -1) return false;
    var cols = extractGradientColors(bgImg);
    if (!cols || cols.length < 2) return false;
    var hasT = false, hasW = false;
    for (var i = 0; i < cols.length; i++) {
      if (cols[i].a < 0.15) hasT = true;
      if (cols[i].a >= 0.7 && relativeLuminance(cols[i]) > 0.75) hasW = true;
    }
    return hasT && hasW;
  }
  // Classifier (B): Preserve alpha curve & direction, replace RGB stops with B_eff(scrollOrShellContainer)
  function rewriteFadeOutGradient(bgImg, targetRgb) {
    var c = targetRgb || { r: 0, g: 0, b: 0 };
    if (!bgImg || bgImg.indexOf("gradient(") === -1) return "linear-gradient(to bottom, rgba(" + c.r + ", " + c.g + ", " + c.b + ", 0), rgb(" + c.r + ", " + c.g + ", " + c.b + "))";
    return bgImg.replace(/rgba?\([^)]+\)|hsla?\([^)]+\)|oklch\([^)]+\)|oklab\([^)]+\)|lab\([^)]+\)|lch\([^)]+\)|color\([^)]+\)|#[0-9a-fA-F]{3,8}\b/g, function (tok) {
      var pc = parseColor(tok);
      if (!pc) return tok;
      if (pc.a >= 0.995) return "rgb(" + c.r + ", " + c.g + ", " + c.b + ")";
      if (pc.a <= 0.005) return "rgba(" + c.r + ", " + c.g + ", " + c.b + ", 0)";
      return "rgba(" + c.r + ", " + c.g + ", " + c.b + ", " + Number(pc.a.toFixed(3)) + ")";
    });
  }

  // Classifier (B) / Deletion Ledger #3: Containment-Ratio Topology Composite Shell Finder (depth <= 10, ZERO height cap!)
  function findCompositeControlShell(el, win, passCtx) {
    if (passCtx) {
      if (!passCtx.shellCache) passCtx.shellCache = new WeakMap();
      if (passCtx.shellCache.has(el)) return passCtx.shellCache.get(el);
    }
    var cur = el.parentElement || (el.getRootNode && el.getRootNode().host) || null;
    var elRect = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 0, height: 0 };
    var elArea = Math.max(1, (elRect.width || 0) * (elRect.height || 0));
    var foundShell = null;
    for (var d = 0; cur && cur.nodeType === 1 && d < 10; d++) {
      var pTag = cur.tagName ? cur.tagName.toLowerCase() : "";
      if (pTag === "body" || pTag === "html" || pTag === "main" || pTag === "section") break;
      var pRole = (cur.getAttribute("role") || "").toLowerCase();
      var pCls = typeof cur.className === "string" ? cur.className : "";
      var pcs = getPassCS(cur, win, passCtx);
      if (pcs) {
        var pr = cur.getBoundingClientRect ? cur.getBoundingClientRect() : { width: 0, height: 0 };
        var shellArea = (pr.width || 0) * (pr.height || 0);
        if (shellArea > 0) {
          // Single editable descendant check
          var editableCount = 1;
          if (cur.querySelectorAll) {
            try {
              var eds = cur.querySelectorAll('textarea, input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="submit"]):not([type="button"]), [contenteditable="true"]');
              editableCount = eds ? eds.length : 1;
            } catch (_) {}
          }
          if (editableCount > 1) break;
          // Containment-ratio check: area_shell <= 4.5 * sum(children_areas) (or elArea when children unavailable in mock)
          var childAreaSum = 0;
          if (cur.children && cur.children.length) {
            for (var ci = 0; ci < cur.children.length; ci++) {
              var ch = cur.children[ci];
              if (ch && ch.getBoundingClientRect) {
                var cr = ch.getBoundingClientRect();
                childAreaSum += Math.max(0, (cr.width || 0) * (cr.height || 0));
              }
            }
          }
          var refArea = Math.max(elArea, childAreaSum);
          if (shellArea <= 4.5 * refArea) {
            var pbg = parseColor(pcs.backgroundColor);
            var pRad = parseFloat(pcs.borderTopLeftRadius) || 0;
            var pBw = parseFloat(pcs.borderTopWidth) || 0;
            var hasStyledShell = pRad >= 8 || (pBw >= 0.5 && pcs.borderTopStyle !== "none") || (pcs.boxShadow && pcs.boxShadow !== "none") || (pbg && pbg.a >= 0.6 && relativeLuminance(pbg) > 0.008);
            if (hasStyledShell && (pRole === "search" || pRole === "combobox" || pTag === "form" || pRad >= 10 || /search|input|field|combo|composer|prompt|chat|pill|bar|box|editor/i.test(pCls))) {
              foundShell = cur;
              break;
            }
          }
        }
      }
      cur = cur.parentElement || (cur.getRootNode && cur.getRootNode().host) || null;
    }
    if (passCtx && passCtx.shellCache) passCtx.shellCache.set(el, foundShell);
    return foundShell;
  }

  function hasLightInsetShadow(shadow) {
    if (!shadow || shadow === "none" || shadow.indexOf("inset") === -1) return false;
    var matches = shadow.match(/rgba?\([^)]+\)|color\([^)]+\)/g);
    if (!matches) return false;
    for (var i = 0; i < matches.length; i++) {
      var c = parseColor(matches[i]);
      if (c && c.a >= 0.5 && relativeLuminance(c) > LIGHT_PSEUDO_LUMINANCE) return true;
    }
    return false;
  }
  function hasLightTextShadow(ts) {
    if (!ts || ts === "none") return false;
    var matches = ts.match(/rgba?\([^)]+\)|color\([^)]+\)/g);
    if (!matches) return false;
    for (var i = 0; i < matches.length; i++) {
      var c = parseColor(matches[i]);
      if (c && c.a >= 0.35 && relativeLuminance(c) > 0.5) return true;
    }
    return false;
  }
  function getEffectiveBackground(el, win, fallbackBg, ctx) {
    if (el && ctx && ctx.effBg && ctx.effBg.has(el)) return ctx.effBg.get(el);
    var cur = el, depth = 0, chain = [];
    var found = fallbackBg;
    while (cur && cur.nodeType === 1 && depth < 10) {
      if (ctx && ctx.effBg && ctx.effBg.has(cur)) { found = ctx.effBg.get(cur); break; }
      chain.push(cur);
      var cs = getPassCS(cur, win, ctx);
      var c = cs ? parseColor(cs.backgroundColor) : null;
      if (c && c.a >= 0.72) { found = c; break; }
      cur = cur.parentElement || (cur.getRootNode && cur.getRootNode().host) || null;
      depth++;
    }
    if (ctx && ctx.effBg) {
      for (var i = 0; i < chain.length; i++) ctx.effBg.set(chain[i], found);
    }
    return found;
  }
  // Painted background candidates beneath `el`: solid layers composited, gradient layers expanded per stop.
  // A preceding absolutely/fixed-positioned sibling with an opaque fill that covers the text's first line
  // box paints BENEATH it (progress-bar fills, image-overlay scrims, badge plates). Ancestors can't see it.
  // Raster layers (media siblings, url() backgrounds) are treated as transparent: their pixels are unknowable
  // without the CORS access we never take, and the floor only ever moves text AWAY from the solid surface it
  // nearly matches — which can't be worse than leaving Core's mapping (live: Apple's black sections with lazy
  // background images kept Sepia-brown text at 1.97:1 when rasters were treated as "unknown, skip").
  // Returns the covering sibling's opaque colour, or null.
  // Is a raster (photo/video/canvas or url() background) painted behind the point? Walks ancestors until the first
  // opaque colour; checks url() backgrounds and covering positioned media siblings of the nearest ancestors.
  // A canvas the bridge adapted (inverted) or dimmed is Noir-darkened paint, not the author's raster: author-dark
  // text over it must NOT be inked (live: stripe.com/enterprise card titles inked #0a0a0a over the adapted hero wave).
  function noirDarkenedCanvas(m) {
    return !!(m && m.localName === "canvas" && (m.getAttribute("data-noir-canvas-adapt") === "1" || m.hasAttribute("data-noir-canvas-dim")));
  }
  // Cache 8x5 luminance grids sampled directly from untainted 2D canvases (1s TTL) so 2D canvases work without
  // breaking the WebGL unsampled-canvas guard (bridge sets data-noir-webgl="1" on WebGL contexts).
  var canvas2dLumCache = new WeakMap(), canvas2dTainted = new WeakSet();
  function sample2dCanvasGrid(cv) {
    // A cross-origin-tainted canvas stays tainted: never redraw it (each try costs a new scratch canvas + an exception).
    if (canvas2dTainted.has(cv)) return "";
    var now = typeof performance !== "undefined" ? performance.now() : Date.now();
    var cached = canvas2dLumCache.get(cv);
    if (cached && now - cached.t < 1000) return cached.g;
    var grid = "";
    try {
      var cw = cv.width | 0, ch = cv.height | 0;
      if (cw >= 32 && ch >= 32) {
        // Use a dedicated 8x5 scratch canvas so a tainted cross-origin 2D canvas never poisons sharedSampleCanvas.
        if (!canvas2dSampleCanvas) {
          canvas2dSampleCanvas = (cv.ownerDocument || document).createElement("canvas");
          canvas2dSampleCanvas.width = 8; canvas2dSampleCanvas.height = 5;
          canvas2dSampleCtx = canvas2dSampleCanvas.getContext ? canvas2dSampleCanvas.getContext("2d", { willReadFrequently: true }) : null;
        }
        if (canvas2dSampleCtx) {
          canvas2dSampleCtx.clearRect(0, 0, 8, 5);
          canvas2dSampleCtx.drawImage(cv, 0, 0, 8, 5);
          var d = canvas2dSampleCtx.getImageData(0, 0, 8, 5).data;
          for (var i = 0; i < 40; i++) {
            var al = d[i * 4 + 3] / 255;
            if (al < 0.5) { grid += "-"; continue; }
            var lum = 0.2126 * (d[i * 4] / 255) + 0.7152 * (d[i * 4 + 1] / 255) + 0.0722 * (d[i * 4 + 2] / 255);
            grid += Math.min(15, Math.round(Math.min(1, lum * al) * 15)).toString(16);
          }
        }
      }
    } catch (_) {
      grid = "";
      canvas2dTainted.add(cv);
      // Discard tainted scratch canvas immediately so subsequent untainted 2D canvases still sample cleanly.
      canvas2dSampleCanvas = null; canvas2dSampleCtx = null;
    }
    canvas2dLumCache.set(cv, { g: grid, t: now });
    return grid;
  }
  // A WebGL/2D canvas only counts as a light raster behind (px, py) when an 8x5 luminance grid confirms
  // that exact cell is opaque and bright (>= 8/15). Transparent ('-'), dark, or unsampled WebGL canvases must NOT
  // trigger black #0a0a0a text inking over #000000 (prevents Stripe Billing / hero headlines turning dark-on-black).
  function canvasIsLightAt(cv, px, py) {
    if (!cv || noirDarkenedCanvas(cv)) return false;
    var g = cv.getAttribute ? (cv.getAttribute("data-noir-canvas-lum") || "") : "";
    if (g.length !== 40) {
      if (cv.getAttribute && cv.getAttribute("data-noir-webgl") === "1") return false;
      g = sample2dCanvasGrid(cv);
      if (g.length !== 40) return false;
    }
    var cr = cv.getBoundingClientRect ? cv.getBoundingClientRect() : null;
    if (!cr || cr.width < 1 || cr.height < 1) return false;
    var cx = Math.min(7, Math.max(0, Math.floor((px - cr.left) / cr.width * 8)));
    var cy = Math.min(4, Math.max(0, Math.floor((py - cr.top) / cr.height * 5)));
    var ch = g.charAt(cy * 8 + cx);
    return ch !== "-" && parseInt(ch, 16) >= 8;
  }
  function rasterCoversRect(el, r, win, ctx) {
    if (!r || r.width <= 0 || r.height <= 0) return false;
    var rRight = r.right !== undefined ? r.right : (r.left + r.width);
    var cy = r.top + r.height / 2;
    var inset = Math.min(r.width * 0.15, 12);
    var xL = r.left + inset;
    if (!rasterBehind(el, xL, cy, win, ctx)) return false;
    // Vertical coverage too: a label straddling the image's top/bottom edge is half over the page, and ink would put
    // that half dark-on-black.
    if (r.height >= 10 && (!rasterBehind(el, xL, r.top + r.height * 0.2, win, ctx) || !rasterBehind(el, xL, r.top + r.height * 0.8, win, ctx))) return false;
    if (r.width > 40) {
      var xR = rRight - inset;
      if (!rasterBehind(el, xR, cy, win, ctx)) return false;
    }
    if (r.width > 120 && !rasterBehind(el, r.left + r.width / 2, cy, win, ctx)) return false;
    return true;
  }
  // Require ALL wrapped line boxes (up to 6 lines) to sit over the raster so multi-line headings that wrap
  // off a photo onto #000000 black are never inked #0a0a0a.
  function rasterCoversText(el, r, win, ctx) {
    ctx = rasterCtx(ctx);                         // r14: one cache for all points and line boxes of this check
    var rects = null;
    try { rects = el.getClientRects ? el.getClientRects() : null; } catch (_) {}
    if (rects && rects.length > 1) {
      var checked = 0;
      for (var i = 0; i < rects.length && checked < 6; i++) {
        var lr = rects[i];
        if (!lr || lr.width <= 0 || lr.height <= 0) continue;
        checked++;
        if (!rasterCoversRect(el, lr, win, ctx)) return false;
      }
      return checked > 0;
    }
    return rasterCoversRect(el, r, win, ctx);
  }
  // Light translucent scrims over media (author: rgba(255,255,255,.56) band over a hero video under #1d1d1f text) are
  // legible by construction for ANY frame. Core owns the scrim: it flips it to the theme colour at the AUTHOR's alpha
  // and flips the text light. Enhance only guarantees the flipped text against a worst-case WHITE frame, and only by the
  // exact amount needed: r12 — the r9 ladder (78/86/92) modelled compositing in LINEAR luminance ((1-a)·1), but WebKit
  // composites in sRGB, so black@.56 over white is sRGB .44 -> L .16, not .44. #e8e8e8 needs .59 (4.5:1), large text
  // .48 — the author's .56 is already enough for large type. r9's model raised it to .86: a hard black slab
  // (live: apple.com/airpods-max hero). The raise is now a custom property (no level ladder).
  // Only when the AUTHOR scrim was light (Core flipped it) — author dark scrims are the author's design.
  var SCRIM_WHITE = { r: 255, g: 255, b: 255, a: 1 };
  // Smallest alpha (>= cur, 0.01 steps, <= .95) at which scrim colour `sc` over a white frame gives `tc` ratio R.
  function scrimAlphaNeeded(sc, tc, R, cur) {
    for (var a = Math.max(0, Math.ceil(cur * 100) / 100); a <= 0.95; a = Math.round((a + 0.01) * 100) / 100) {
      var under = blendOver(sc, a, SCRIM_WHITE);
      if (contrastRatio(blendOver(tc, tc.a, under), under) >= R) return a;
    }
    return 0.95;
  }
  function scrimCSS(vars) {
    var b = (vars && vars.bgRgb) || { r: 0, g: 0, b: 0 };
    var out = "[data-noir-scrim][data-noir-scrim] { background-color: rgba(" + b.r + ", " + b.g + ", " + b.b + ", var(--noir-scrim-a, 0.6)) !important; }\n";
    out += "[data-noir-scrim=\"author\"][data-noir-scrim=\"author\"] { background-color: var(--noir-scrim-author) !important; }\n";
    // A gradient-MASKED scrim fades out exactly where the topmost line sits (apple.com: eyebrow 8 px below the top of a
    // transparent->black mask, effective alpha ~0.04): full opacity from that line down, the fade only above it.
    var fadeMask = "linear-gradient(to bottom, transparent 0px, #000 var(--noir-scrim-fade, 0px))";
    out += "[data-noir-scrim-mask=\"1\"] { -webkit-mask-image: " + fadeMask + " !important; mask-image: " + fadeMask + " !important; -webkit-mask-size: 100% 100% !important; mask-size: 100% 100% !important; }\n";
    return out;
  }
  var scrimChecked = new WeakSet(), scrimQueue = new Map(), scrimTimer = null, scrimMedia = new WeakMap();
  // r15: mean luminance of the media rows under the scrim band (one 64x32 readback). null = unreadable/unknown,
  // "wait" = media without a decoded frame yet (hero <video> before its first frame): the verdict is retried.
  var scrimLumTries = new WeakMap();
  function mediaLumUnder(m, band) {
    if (!m || !m.isConnected || !band) return null;
    var tag = m.localName;
    if (tag === "picture") { m = m.querySelector("img"); tag = "img"; if (!m) return null; }
    if (tag === "img" && (!m.complete || !(m.naturalWidth > 0))) return "wait";
    if (tag === "video" && !(m.readyState >= 2)) return "wait";
    if (tag !== "img" && tag !== "video" && tag !== "canvas") return null;
    var mr = m.getBoundingClientRect();
    if (mr.height < 1 || mr.width < 1) return null;
    var y0 = Math.max(0, Math.floor((band.top - mr.top) / mr.height * 32)), y1 = Math.min(32, Math.ceil((band.bottom - mr.top) / mr.height * 32));
    var x0 = Math.max(0, Math.floor((band.left - mr.left) / mr.width * 64)), x1 = Math.min(64, Math.ceil((band.right - mr.left) / mr.width * 64));
    if (y1 <= y0 || x1 <= x0) return null;
    try {
      if (!sharedSampleCanvas) {
        sharedSampleCanvas = document.createElement("canvas"); sharedSampleCanvas.width = 64; sharedSampleCanvas.height = 32;
        sharedSampleCtx = sharedSampleCanvas.getContext ? sharedSampleCanvas.getContext("2d", { willReadFrequently: true }) : null;
      }
      if (!sharedSampleCtx) return null;
      sharedSampleCtx.clearRect(0, 0, 64, 32);
      sharedSampleCtx.drawImage(m, 0, 0, 64, 32);
      var d = sharedSampleCtx.getImageData(x0, y0, x1 - x0, y1 - y0).data, sum = 0, n = 0;
      for (var i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; sum += relativeLuminance({ r: d[i], g: d[i + 1], b: d[i + 2], a: 1 }); n++; }
      return n ? sum / n : null;
    } catch (se) { if (se && se.name === "SecurityError") dropTaintedSampler(); return null; }
  }
  function noteScrimOverMedia(scrim, textEl, hit, hi, win, ctx) {
    if (scrimChecked.has(scrim) || scrimQueue.size > 40 || !scrim.isConnected) return;
    for (var j = hi + 1; j < hit.length && j < 24; j++) {
      var m = hit[j], mt = m.localName;
      if (mt === "img" || mt === "picture" || mt === "video" || mt === "canvas") {
        if (noirDarkenedCanvas(m)) continue;
        var mr = m.getBoundingClientRect();
        if (mr.width < 120 || mr.height < 60) continue;
        var list = scrimQueue.get(scrim) || [];
        if (list.indexOf(textEl) === -1 && list.length < 12) list.push(textEl);
        scrimQueue.set(scrim, list);
        if (!scrimMedia.has(scrim)) scrimMedia.set(scrim, m);
        if (!scrimTimer) scrimTimer = setTimeout(flushScrimChecks, 60);
        return;
      }
      var mcs = getPassCS(m, win, ctx), mb = mcs ? parseColor(mcs.backgroundColor) : null;
      if (mb && mb.a >= 0.9) return;                  // opaque surface below the scrim: not a scrim over media
      if (mcs && isPhotoUrlBackground(m, mcs)) { scrimQueue.set(scrim, (scrimQueue.get(scrim) || []).concat([textEl]).slice(0, 12)); if (!scrimTimer) scrimTimer = setTimeout(flushScrimChecks, 60); return; }
    }
    // Nothing opaque and no media yet: hero video/poster often becomes hit-testable after the first audit. Re-test
    // the same text point later (bounded: 2 retries per scrim).
    var tries = scrimRetryCount.get(scrim) || 0;
    if (tries < 2 && scrimRetries.length < 20) {
      scrimRetryCount.set(scrim, tries + 1);
      scrimRetries.push({ scrim: scrim, text: textEl });
      if (!scrimRetryTimer) scrimRetryTimer = setTimeout(retryScrimChecks, tries ? 4000 : 1500);
    }
  }
  var scrimRetryCount = new WeakMap(), scrimRetries = [], scrimRetryTimer = null;
  function retryScrimChecks() {
    scrimRetryTimer = null;
    var jobs = scrimRetries.splice(0);
    if (!active) return;
    for (var i = 0; i < jobs.length; i++) {
      var sc = jobs[i].scrim, te = jobs[i].text;
      if (!sc.isConnected || !te.isConnected || scrimChecked.has(sc)) continue;
      var r = te.getClientRects ? te.getClientRects()[0] : null;
      if (!r || r.width <= 0) continue;
      var px = r.left + Math.min(r.width * 0.15, 12), py = r.top + r.height / 2;
      if (px < 0 || py < 0 || px > (window.innerWidth || 0) || py > (window.innerHeight || 0)) continue;
      var hit = document.elementsFromPoint(px, py), at = hit.indexOf(sc);
      if (at !== -1) noteScrimOverMedia(sc, te, hit, at, window, null);
    }
  }
  function flushScrimChecks() {
    scrimTimer = null;
    if (!active || !scrimQueue.size) return;
    var scrims = [], texts = [], authorBg = [], authorInk = [];
    scrimQueue.forEach(function (t, sc) { if (sc.isConnected) { scrims.push(sc); texts.push(t); scrimChecked.add(sc); } });
    scrimQueue.clear();
    if (!scrims.length) return;
    requestAuthorRead({
      read: function () {
        for (var i = 0; i < scrims.length; i++) {
          authorBg.push(parseColor(window.getComputedStyle(scrims[i]).backgroundColor));
          var allDark = texts[i].length > 0;
          for (var q = 0; q < texts[i].length && allDark; q++) {
            var ac = texts[i][q].isConnected ? parseColor(window.getComputedStyle(texts[i][q]).color) : null;
            if (!ac || relativeLuminance(ac) >= 0.3) allDark = false;
          }
          authorInk.push(allDark);
        }
      },
      apply: function () {
        var tv = cachedThemeVars(document);
        if (!tv || tv.isLightTheme || authorBg.length !== scrims.length) return;
        var prevFlush = isFlushingWrites;
        isFlushingWrites = true;
        try {
          for (var k = 0; k < scrims.length; k++) {
            var ab = authorBg[k];
            if (!ab || ab.a < 0.2 || ab.a >= 0.9 || relativeLuminance(ab) < 0.5) continue;   // author scrim was not light
            var cur = parseColor(window.getComputedStyle(scrims[k]).backgroundColor);
            if (!cur || cur.a >= 0.9 || relativeLuminance(cur) >= 0.2) continue;
            // r15: the author laid a LIGHT translucent layer over LIGHT media and set every line on it in dark ink:
            // that layer is part of the media's presentation (the photo under it is unchanged by Noir). Over dark or
            // unreadable media the flip + alpha guarantee below stays (it beats the author pairing there: 16 vs 2.9:1). Keep the author's
            // scrim and the author's ink — Core's flip + an alpha boost painted a flat grey band across a white
            // product photo (live: apple.com/airpods-max hero). rasterBehind sees through an author scrim to the
            // media, so the raster-ink path inks the copy and its revalidation keeps it.
            var mLum = authorInk[k] ? mediaLumUnder(scrimMedia.get(scrims[k]), scrims[k].getBoundingClientRect()) : null;
            if (mLum === "wait") {
              var tries = scrimLumTries.get(scrims[k]) || 0;
              if (tries < 6) {
                scrimLumTries.set(scrims[k], tries + 1);
                (function (sc0, tx0) { setTimeout(function () { if (!active || !sc0.isConnected) return; scrimChecked.delete(sc0); scrimQueue.set(sc0, tx0); if (!scrimTimer) scrimTimer = setTimeout(flushScrimChecks, 0); }, 700); })(scrims[k], texts[k]);
              }
              mLum = null;
            }
            if (authorInk[k] && mLum !== null && mLum >= 0.45) {
              scrims[k].style.setProperty("--noir-scrim-author", "rgba(" + ab.r + ", " + ab.g + ", " + ab.b + ", " + ab.a + ")");
              if (scrims[k].getAttribute("data-noir-scrim") !== "author") scrims[k].setAttribute("data-noir-scrim", "author");
              if (scrims[k].hasAttribute("data-noir-scrim-mask")) scrims[k].removeAttribute("data-noir-scrim-mask");
              for (var ti = 0; ti < texts[k].length; ti++) if (texts[k][ti].isConnected) { rasterInkVerdict.delete(texts[k][ti]); queueRasterTextCheck(texts[k][ti]); }
              continue;
            }
            var need = cur.a, scol = { r: cur.r, g: cur.g, b: cur.b, a: 1 };
            for (var t = 0; t < texts[k].length; t++) {
              var te = texts[k][t];
              if (!te.isConnected) continue;
              var tcs = window.getComputedStyle(te), tc = parseColor(tcs.color);
              if (!tc || tc.a < 0.3) continue;
              if (relativeLuminance(tc) < 0.5) continue;  // inked/dark text: a darker scrim would hurt it
              var fs = parseFloat(tcs.fontSize) || 16, fw = parseInt(tcs.fontWeight, 10) || 400;
              var R = (fs >= 24 || (fs >= 18.66 && fw >= 700)) ? 3 : 4.5;
              need = Math.max(need, scrimAlphaNeeded(scol, tc, R, cur.a));
            }
            var scs = window.getComputedStyle(scrims[k]), mk = String(scs.webkitMaskImage || scs.maskImage || "");
            var gradMasked = mk.indexOf("gradient(") !== -1 && mk.indexOf("url(") === -1;
            if (need <= cur.a + 0.005 && !gradMasked) continue;
            if (gradMasked) {
              var sr = scrims[k].getBoundingClientRect(), topT = Infinity;
              for (var t2 = 0; t2 < texts[k].length; t2++) if (texts[k][t2].isConnected) topT = Math.min(topT, texts[k][t2].getBoundingClientRect().top);
              var fade = isFinite(topT) ? Math.max(0, Math.min(Math.round(topT - sr.top - 2), Math.round(sr.height * 0.6))) : 0;
              scrims[k].style.setProperty("--noir-scrim-fade", fade + "px");
              if (scrims[k].getAttribute("data-noir-scrim-mask") !== "1") scrims[k].setAttribute("data-noir-scrim-mask", "1");
            }
            if (need > cur.a + 0.005) {
              scrims[k].style.setProperty("--noir-scrim-a", String(need));
              var lvl = String(Math.round(need * 100));
              if (scrims[k].getAttribute("data-noir-scrim") !== lvl) scrims[k].setAttribute("data-noir-scrim", lvl);
            }
          }
        } finally { isFlushingWrites = prevFlush; }
      }
    }, true);
  }
  // A sampled transparent image (cutout, logo, icon) with no light mat of Noir's: under text over it the PAGE shows
  // through, not a raster (live: aesop.com badge over an un-matted cutout was inked #0a0a0a on black).
  function isTransparentUnmattedImg(img) {
    var k = img.getAttribute("data-noir-timg-kind") || imageUrlCache.get(img.currentSrc || img.getAttribute("src") || "");
    if (!k || k === "opaque") return false;
    var mat = img.getAttribute("data-noir-timg");
    if (mat === "studio-gray" || mat === "light-pill" || mat === "white-mat" || mat === "neutral-pad" || mat === "backing") return false;
    var sl = img.closest ? img.closest("[data-noir-timg-slot]") : null;
    return !sl;
  }
  // A pseudo-element painted through an image mask (or showing a url() image) is an icon glyph — select chevrons,
  // arrows. Core gives its background foreground polarity (light); repainting it as a dark "surface" erased the glyph
  // (live: aesop.com size-select chevrons invisible).
  function isPseudoGlyph(pcs) {
    var mk = String(pcs.webkitMaskImage || pcs.maskImage || "");
    if (mk.indexOf("url(") !== -1) return true;
    return String(pcs.backgroundImage || "").indexOf("url(") !== -1 && (parseFloat(pcs.width) || 0) <= 48 && (parseFloat(pcs.height) || 0) <= 48;
  }
  // One media-dimming model for every raster-ink path (hit-test, DOM walk, off-screen and revalidation). With the text
  // element, the walk covers every MEDIA-ONLY ancestor (up to the first one that also contains the text: a filter or
  // opacity there dims text and media alike) and multiplies opacity — r12: sticky hero media is usually blurred or
  // faded on a container 4-6 levels up (live Safari: apple.com/apple-vision-pro intro headline inked #0a0a0a on its
  // dimmed media after the 1.2 s recheck). Without it, the historical 3-level walk.
  function filterDims(flt) {
    flt = String(flt || "");
    if (!flt || flt === "none") return false;
    if (flt.indexOf("blur(") !== -1) return true;
    var bm = flt.match(/brightness\(\s*([\d.]+)(%?)/);
    return !!(bm && parseFloat(bm[1]) / (bm[2] ? 100 : 1) < 0.75);
  }
  function isBlurredOrDimMedia(m, win, ctx, textEl) {
    var cur = m, opAcc = 1, maxD = textEl ? 14 : 3;
    for (var d = 0; cur && cur.nodeType === 1 && d < maxD; d++, cur = cur.parentElement) {
      if (textEl && cur.contains && cur.contains(textEl)) break;
      var ct = cur.tagName ? cur.tagName.toLowerCase() : "";
      if (ct === "body" || ct === "html") break;
      var mcs = getPassCS(cur, win, ctx);
      if (!mcs) continue;
      var op = mcs.opacity !== undefined && mcs.opacity !== "" ? parseFloat(mcs.opacity) : 1;
      if (!isNaN(op)) { opAcc *= op; if (opAcc < 0.65) return true; }
      if (filterDims(mcs.filter)) return true;
    }
    return false;
  }
  function isPhotoUrlBackground(el, cs) {
    if (!cs || !cs.backgroundImage || cs.backgroundImage.indexOf("url(") === -1) return false;
    if (String(cs.backgroundRepeat || "").indexOf("no-repeat") === -1) return false;
    if (cs.backgroundImage.indexOf("data:image/svg+xml") !== -1) return false;
    var bgSzStr = String(cs.backgroundSize || "").trim().toLowerCase();
    var isCoverOrContain = bgSzStr === "cover" || bgSzStr === "contain";
    var bszParts = bgSzStr.match(/(\d+(?:\.\d+)?)px/g);
    if (bszParts && bszParts.length) {
      var bw = parseFloat(bszParts[0]);
      var bh = bszParts.length > 1 ? parseFloat(bszParts[1]) : bw;
      if (bw < 120 || bh < 60) return false;
    }
    if (!isCoverOrContain) {
      var spPos = parseSpriteOffsetPx(String(cs.backgroundPosition || "").trim());
      if (spPos && spPos.nonZero) return false;
      if (/sprite|arrow|chevron|caret|dropdown|icon/i.test(cs.backgroundImage)) return false;
    }
    if (el && el.getBoundingClientRect) {
      var br = el.getBoundingClientRect();
      if ((br.width > 0 || br.height > 0) && (br.width < 120 || br.height < 60)) return false;
    }
    return true;
  }
  var pendingCanvasTextEls = new Set(), pendingCanvasTries = new WeakMap();
  // r14: raster hit-model caches. One clip/rect cache per ctx (a planner slice, or one synchronous recheck loop) instead
  // of three fresh WeakMaps per media per point; and the cheap visible-box containment test runs BEFORE the ancestor
  // dimming walk (isBlurredOrDimMedia, up to 14 ancestors), which only matters for media that actually holds the point
  // (r13 profile, nike load: 4014 dimming walks + 3341 clip reads for 1778 rasterBehind calls, 508 of them hit-tests).
  function rasterCtx(ctx) { return ctx || { cs: new WeakMap() }; }
  function clipCacheOf(ctx) {
    if (!ctx) return { cs: new WeakMap(), rect: new WeakMap(), clipped: new WeakMap() };
    return ctx.clip || (ctx.clip = { cs: new WeakMap(), rect: new WeakMap(), clipped: new WeakMap() });
  }
  function mediaBoxHolds(m, px, py, win, ctx) {
    var r = getVisibleClippedRect(m, win, clipCacheOf(ctx));
    return !!(r && r.width >= 120 && r.height >= 60 && px >= r.left && px <= r.right && py >= r.top && py <= r.bottom);
  }
  function peNoneMediaUnder(surface, el, px, py, win, ctx) {
    if (!surface.querySelectorAll || !surface.contains(el)) return false;
    // r15: search outward from the text (nearest containers first, up to the surface), not the surface's first 8
    // media: when the surface is <body> those are a page's logos and product cards, never the banner photo the copy
    // sits on (live: persol collection banner).
    var ms = [], seen = new Set();
    for (var a = el.parentElement, d = 0; a && d < 8 && ms.length < 8; a = a.parentElement, d++) {
      var found = a.querySelectorAll ? a.querySelectorAll("img, video, canvas") : [];
      for (var f = 0; f < found.length && f < 8 && ms.length < 8; f++) if (!seen.has(found[f])) { seen.add(found[f]); ms.push(found[f]); }
      if (a === surface) break;
    }
    for (var i = 0; i < ms.length; i++) {
      var m = ms[i];
      if (m.contains(el) || el.contains(m) || noirDarkenedCanvas(m)) continue;
      var mcs = getPassCS(m, win, ctx);
      if (!mcs || mcs.pointerEvents !== "none" || mcs.visibility === "hidden") continue;
      if (m.localName === "img" && isTransparentUnmattedImg(m)) continue;
      if (!mediaBoxHolds(m, px, py, win, ctx)) continue;
      if (m.localName === "canvas" && !canvasIsLightAt(m, px, py)) continue;
      if (isBlurredOrDimMedia(m, win, ctx, el)) continue;
      return true;
    }
    return false;
  }
  function rasterBehind(el, px, py, win, ctx) {
    var nearMediaInView = false;
    var hitUnsampledOrHiddenMedia = false;
    var surfaceOnTop = false;
    var glassDim = false;
    // Hit-test first: media painted directly under the text (in-flow <img> card art, <canvas> waves) before any real
    // surface. Only where light text has media nearby (cheap gate: a media element within its 6 nearest ancestors).
    try {
      // The text's OWN surface (badge, chip, pill — even translucent) means it sits on that, never on the raster.
      var ownCs = getPassCS(el, win, ctx), ownBg = ownCs ? parseColor(ownCs.backgroundColor) : null;
      if (ownBg && ownBg.a >= 0.3) return false;
      var near = null;
      var mediaMemo = (ctx && (ctx.mediaNear || (ctx.mediaNear = new WeakMap()))) || null;   // per-pass ancestor memo
      for (var na = el.parentElement, nd = 0; na && na.nodeType === 1 && nd < 6 && !near; na = na.parentElement, nd++) {
        var ntag = na.tagName ? na.tagName.toLowerCase() : "";
        if (ntag === "body" || ntag === "html" || ntag === "main") break;
        var hasM = mediaMemo ? mediaMemo.get(na) : undefined;
        if (hasM === undefined) { hasM = !!(na.querySelector && na.querySelector("img, picture, video, canvas")); if (mediaMemo) mediaMemo.set(na, hasM); }
        if (hasM) near = na;
      }
      var vwR = win.innerWidth || 0, vhR = win.innerHeight || 0;
      if (near && (px < 0 || py < 0 || px > vwR || py > vhR)) {
        // Off-screen (full scans audit the whole page): hit-testing can't see there; use the media's VISIBLE
        // (overflow-clipped) box instead (live: apple.com gallery card art below the fold).
        // r15: ...unless a real surface lies between the text and that media container: the text sits on it (live:
        // myunidays leaderboard rows — opaque cards over a decorative backdrop image — were inked dark on Core-black).
        for (var sb = el.parentElement; sb && sb !== near; sb = sb.parentElement) {
          var sbc = getPassCS(sb, win, ctx), sbb = sbc ? parseColor(sbc.backgroundColor) : null;
          if (sbb && sbb.a >= 0.3) return false;
        }
        var nm = near.querySelectorAll("img, picture, video, canvas");
        for (var mi = 0; mi < nm.length && mi < 8; mi++) {
          if (el.contains(nm[mi]) || noirDarkenedCanvas(nm[mi]) || !mediaBoxHolds(nm[mi], px, py, win, ctx)) continue;
          if (nm[mi].localName === "canvas" && !canvasIsLightAt(nm[mi], px, py)) continue;
          if (isBlurredOrDimMedia(nm[mi], win, ctx, el)) continue;
          return true;
        }
        // Undecidable off-screen (lazy-sized canvases report no box yet): re-check when it scrolls into view.
        if (!inOffscreenRecheck && offscreenRasterCands.size < 600) { offscreenRasterCands.add(el); scheduleOffscreenRasterCheck(); }
      } else if (px >= 0 && py >= 0 && px <= vwR && py <= vhR && win.document && win.document.elementsFromPoint) {
        // In view: hit-test regardless of DOM proximity — a full-bleed hero canvas is often a cousin of the header,
        // not an ancestor-sibling (live: stripe.com/startups nav over the WebGL gradient).
        nearMediaInView = !!near;
        // r14: same point, same synchronous ctx -> same stack (nested inline elements share their left/mid points).
        var hk = ctx ? (Math.round(px * 2) + "," + Math.round(py * 2)) : null, hm = ctx ? (ctx.hits || (ctx.hits = new Map())) : null;
        var hit = hm && hm.has(hk) ? hm.get(hk) : win.document.elementsFromPoint(px, py);
        if (hm && !hm.has(hk) && hm.size < 2048) hm.set(hk, hit);
        // r15: the stack only describes what is under the TEXT if the text is painted there. Clipped away (a row
        // sliding inside an overflow:hidden list), covered or mid-transition, the point shows something else — the
        // page's decorative backdrop image inked live myunidays leaderboard rows that then slid in Core-dark.
        // pointer-events:none text is never hit-testable, so it keeps the old reading.
        // An unpainted point (clipped, unrevealed visibility:hidden captions) — or pointer-events:none text, whose own
        // pe:none surfaces the stack cannot see either (live: myunidays ticker rows) — proves nothing either way: skip
        // the stack and let the DOM model below decide (the row's own opaque surface; a caption's media sibling).
        var paints = false;
        for (var hq = 0; hq < hit.length && hq < 24; hq++) if (hit[hq] === el || (el.contains && el.contains(hit[hq]))) { paints = true; break; }
        if (!paints) hit = [];
        for (var hi = 0; hi < hit.length && hi < 24; hi++) {
          var he = hit[hi];
          if (he === el || (el.contains && el.contains(he))) continue;
          var htag = he.tagName ? he.tagName.toLowerCase() : "";
          if (noirDarkenedCanvas(he)) continue;        // Noir's own dark paint: whatever lies beneath decides
          if (htag === "canvas" && glassDim) { hitUnsampledOrHiddenMedia = true; continue; }
          if (htag === "canvas") {
            if (canvasIsLightAt(he, px, py)) {
              var cr0 = he.getBoundingClientRect();
              if (cr0.width >= 120 && cr0.height >= 60) return true;
            } else if (he.getAttribute && (he.getAttribute("data-noir-canvas-lum") || "").length !== 40) {
              hitUnsampledOrHiddenMedia = true;
              if (pendingCanvasTextEls.size < 200) pendingCanvasTextEls.add(el);
            }
            continue;
          }
          if (htag === "img" || htag === "picture" || htag === "video") {
            if (glassDim || isBlurredOrDimMedia(he, win, ctx, el)) { hitUnsampledOrHiddenMedia = true; continue; }
            if (htag === "img" && isTransparentUnmattedImg(he)) continue;   // the page shows through it
            var hr = he.getBoundingClientRect();
            if (hr.width >= 120 && hr.height >= 60) return true;
          }
          if (he.getAttribute && he.getAttribute("data-noir-scrim") === "author") continue;   // r15: part of the media
          var hcs = getPassCS(he, win, ctx);
          if (!hcs) continue;
          var hb = parseColor(hcs.backgroundColor);
          if (hb && hb.a >= 0.3) {                      // a real surface is on top of anything further down
            if (hb.a < 0.9 && relativeLuminance(hb) < 0.2) noteScrimOverMedia(he, el, hit, hi, win, ctx);
            // r12: elementsFromPoint skips pointer-events:none layers. Media INSIDE this surface paints above its
            // background, so a hit-test-invisible backdrop image under the text is still the raster it sits on (live:
            // squarespace.com "Getting started" band over a pointer-events:none curve image; ink revalidation on scroll
            // dropped r11's correct ink and left white text on the white image).
            if (!glassDim && peNoneMediaUnder(he, el, px, py, win, ctx)) return true;
            surfaceOnTop = true;
            break;
          }
          // r12: a clear glass layer (backdrop-filter blur / dim) between the text and the media: what shows through
          // is the dimmed backdrop, exactly like a filtered <img> (same model as isBlurredOrDimMedia).
          if (!glassDim && filterDims(hcs.webkitBackdropFilter || hcs.backdropFilter)) {
            var gr0 = he.getBoundingClientRect();
            if (gr0.width >= 120 && gr0.height >= 60) glassDim = true;
          }
          if (isPhotoUrlBackground(he, hcs)) return true;
        }
      }
    } catch (_) {}
    // The in-view hit-test is authoritative: a surface (scrim, glass, chip plate) painted between the text and any
    // media means the text sits on THAT surface. The DOM walks below would otherwise find the media under it and
    // ink the text dark onto a dark scrim (r9 fixture: author light scrim over an <img>, Core-flipped to black .56).
    if (surfaceOnTop || glassDim) return false;
    // In view with media nearby or unsampled/pre-reveal hero media under text: canvases/lazy art are often drawn or
    // revealed after the first audit (live: stripe.com/startups hero canvas, apple.com/airpods-max/ hero media).
    if ((nearMediaInView || hitUnsampledOrHiddenMedia) && !inOffscreenRecheck && !rasterRecheckedOnce.has(el) && offscreenRasterCands.size < 600) {
      rasterRecheckedOnce.add(el); offscreenRasterCands.add(el); scheduleOffscreenRasterCheck(1200);
    }
    var cur = el, depth = 0;
    while (cur && cur.nodeType === 1 && depth < 16) {
      var cs = getPassCS(cur, win, ctx);
      if (!cs) break;
      if (isPhotoUrlBackground(cur, cs)) return true;
      var c = parseColor(cs.backgroundColor);
      // Any real own surface (chips, badges, glass pills — even translucent) means the text sits on THAT, not on the
      // raster (live: yahoo store-name badges on product photos were inked onto their Core-darkened pill).
      if (c && c.a >= 0.3) return false;
      if (depth <= 5) {
        var n = 0;
        for (var s = cur.previousElementSibling; s && n < 8; s = s.previousElementSibling, n++) {
          var st = s.tagName ? s.tagName.toLowerCase() : "";
          // r15: a <picture> is a static, 0-height wrapper (often inside a display:contents box, next to a 0x0 art-
          // directed sibling); the <img> inside that is positioned and actually painted is the raster (live: persol
          // collection banner, copy over an absolute pointer-events:none photo, invisible to the hit-test).
          var scs = getPassCS(s, win, ctx);
          if (!scs || scs.display === "none") continue;
          var cands = (st === "img" || st === "video" || st === "canvas") ? [s] : (s.querySelectorAll ? s.querySelectorAll("img, video") : []);
          var posd = function (c) { return !!c && (c.position === "absolute" || c.position === "fixed" || c.position === "relative"); };
          for (var mc = 0; mc < cands.length && mc < 4; mc++) {
            var media = cands[mc];
            if (noirDarkenedCanvas(media)) continue;
            if (!posd(scs) && !(media !== s && posd(getPassCS(media, win, ctx)))) continue;
            // Visible part only: a previous section's tall background video is clipped by its own section and must not
            // count for text below it (live: apple.com "Get the highlights." inked #0a0a0a on black).
            if (!mediaBoxHolds(media, px, py, win, ctx)) continue;
            if (media.localName === "canvas" && !canvasIsLightAt(media, px, py)) continue;
            if (isBlurredOrDimMedia(media, win, ctx, el)) continue;
            return true;
          }
        }
      }
      cur = cur.parentElement;
      depth++;
    }
    return false;
  }

  // Author-dark text Core lightened over a raster (photo heroes: "Ergo Series" dark on a light photo -> white, 15.5 ->
  // 1.1:1). The raster is unchanged by Noir, so the author's own dark colour is the legible one. Batched author read.
  var rasterInkVerdict = new WeakMap(), pendingRasterText = [], rasterInkedEls = new Set();
  // r11: small text-free controls first audited with NO layout (0x0: a gallery's pagination mounted at opacity 0 /
  // scale(0) until its section is revealed). Their own attributes never change on reveal (only an ancestor's inline
  // style does), so the stamped audit signature would skip them forever (live: apple.com gallery dots). Re-dirty
  // them once they lay out: checked at every repair pass and after scrolls. Bounded; disconnected nodes pruned.
  // Reveals are usually transitions (scale/opacity over ~300 ms), so the repair a reveal's mutation triggers can run
  // before the box has grown: up to 3 follow-up checks 300 ms apart, re-armed by scrolling.
  var unrevealedSmall = new Set(), unrevealedTimer = null, unrevealedScrollHooked = false, unrevealedFollowups = 0;
  function scheduleUnrevealedCheck(ms) {
    if (unrevealedTimer || !unrevealedSmall.size) return;
    unrevealedTimer = setTimeout(function () { unrevealedTimer = null; if (active && drainUnrevealedSmall(true)) scheduleRepair(false); }, ms);
  }
  function noteUnrevealedSmall(el) {
    if (unrevealedSmall.size >= 400 || unrevealedSmall.has(el)) return;
    unrevealedSmall.add(el);
    // Entrance reveals right after load need no scroll: start a short check chain (bounded like the follow-ups).
    if (!unrevealedTimer) { unrevealedFollowups = 0; scheduleUnrevealedCheck(600); }
    if (!unrevealedScrollHooked) {
      unrevealedScrollHooked = true;
      try { window.addEventListener("scroll", function () { unrevealedFollowups = 0; scheduleUnrevealedCheck(220); }, { passive: true }); } catch (_) {}
    }
  }
  function drainUnrevealedSmall(fromTimer) {
    if (!unrevealedSmall.size) return 0;
    var moved = 0, snap = Array.from(unrevealedSmall);
    for (var i = 0; i < snap.length; i++) {
      var el = snap[i];
      if (!el.isConnected) { unrevealedSmall.delete(el); continue; }
      var r = el.getBoundingClientRect();
      if (r.width >= 4 && r.height >= 4) { unrevealedSmall.delete(el); nodeAuditSig.delete(el); dirtyAttrNodes.add(el); moved++; }
    }
    // A staggered reveal makes progress every check: keep following while it does; 3 empty checks in a row end it.
    if (moved) unrevealedFollowups = 0;
    if (unrevealedSmall.size && unrevealedFollowups < 3) { unrevealedFollowups++; scheduleUnrevealedCheck(300); }
    return moved;
  }
  var offscreenRasterCands = new Set(), offscreenRasterTimer = null, offscreenRasterScrollHooked = false, inOffscreenRecheck = false;
  var rasterRecheckedOnce = new WeakSet();
  function scheduleOffscreenRasterCheck(delayMs) {
    if (!offscreenRasterScrollHooked) {
      offscreenRasterScrollHooked = true;
      try { window.addEventListener("scroll", function () { if (offscreenRasterCands.size) scheduleOffscreenRasterCheck(); }, { passive: true }); } catch (_) {}
    }
    if (offscreenRasterTimer) return;
    offscreenRasterTimer = setTimeout(function () {
      offscreenRasterTimer = null;
      if (!active) { offscreenRasterCands.clear(); return; }
      var vh2 = window.innerHeight || 0, vw2 = window.innerWidth || 0;
      // Iterate a SNAPSHOT: rasterBehind may re-add an element that is still off-screen horizontally (carousels), and
      // Set.forEach visits items added during iteration — that looped forever (live: stripe.com/startups froze).
      var snap = Array.from(offscreenRasterCands), rc = rasterCtx(null);   // r14: one cache for the whole loop
      inOffscreenRecheck = true;
      try {
        for (var si = 0; si < snap.length; si++) {
          var el = snap[si];
          if (!el.isConnected || rasterInkVerdict.has(el)) { offscreenRasterCands.delete(el); continue; }
          var r = el.getClientRects ? el.getClientRects()[0] : null;
          if (!r) { offscreenRasterCands.delete(el); continue; }
          var cx = r.left + Math.min(r.width / 2, 12), cy = r.top + r.height / 2;
          if (cy < 0 || cy > vh2 || cx < 0 || cx > vw2) continue;   // still off-screen: keep waiting
          offscreenRasterCands.delete(el);
          if (rasterCoversText(el, r, window, rc)) queueRasterTextCheck(el);
        }
      } finally { inOffscreenRecheck = false; }
    }, delayMs || 160);
  }
  function queueRasterTextCheck(el) {
    if (rasterInkVerdict.has(el)) return;
    rasterInkVerdict.set(el, null);           // pending
    pendingRasterText.push(el);
    if (pendingRasterText.length === 1) setTimeout(flushRasterTextChecks, 0);
  }
  function flushRasterTextChecks() {
    var els = pendingRasterText.splice(0).filter(function (e) { return e.isConnected; });
    if (!els.length || !active) return;
    withAuthorTextDark(els, window, function (dark) { applyRasterTextVerdicts(els, dark); });
  }
  function applyRasterTextVerdicts(els, dark) {
    if (!active) return;
    var prevFlush = isFlushingWrites;
    isFlushingWrites = true;
    try {
      for (var i = 0; i < els.length; i++) {
        if (!els[i].isConnected) continue;
        rasterInkVerdict.set(els[i], !!dark[i]);
        if (dark[i]) { els[i].setAttribute("data-noir-text", "ink"); els[i].removeAttribute("data-noir-fg"); if (rasterInkedEls.size < 400) rasterInkedEls.add(els[i]); }
      }
    } finally { isFlushingWrites = prevFlush; }
    if (rasterInkedEls.size) hookInkRevalidation();
  }
  // r12: ink is a verdict about media that scroll-driven effects keep changing (sticky heroes blur/fade as the page
  // scrolls). Revalidation used to run only from canvas verdicts, so on canvas-free pages ink latched onto media that
  // was dimmed later. Trailing-throttled on scroll (and once ~1 s after the last ink lands); in-view inked text only.
  var inkRevalHooked = false, inkRevalTimer = null;
  function scheduleInkRevalidation(ms) {
    if (inkRevalTimer || !rasterInkedEls.size) return;
    inkRevalTimer = setTimeout(function () { inkRevalTimer = null; if (active) revalidateRasterInk(); }, ms);
  }
  function hookInkRevalidation() {
    scheduleInkRevalidation(1000);
    if (inkRevalHooked) return;
    inkRevalHooked = true;
    try { window.addEventListener("scroll", function () { scheduleInkRevalidation(250); }, { passive: true }); } catch (_) {}
  }

  // A canvas verdict arriving AFTER text over it was inked (the bridge samples 250 ms+ after the first draw; audits
  // can run earlier) turns that ink into dark-on-dark. Re-check inked text that is in view now; drop stale verdicts and
  // let the normal floor re-plan it.
  function revalidateRasterInk() {
    if (!rasterInkedEls.size) return;
    var vh = window.innerHeight || 0, vw = window.innerWidth || 0, dropped = [], rc = rasterCtx(null);   // r14: shared loop cache
    rasterInkedEls.forEach(function (el) {
      if (!el.isConnected) { rasterInkedEls.delete(el); return; }
      var r = el.getClientRects ? el.getClientRects()[0] : null;
      if (!r) return;
      var cx = r.left + Math.min(r.width / 2, 12), cy = r.top + r.height / 2;
      if (cx < 0 || cy < 0 || cx > vw || cy > vh) return;       // judged when it is on screen
      if (!rasterCoversText(el, r, window, rc)) dropped.push(el);
    });
    if (!dropped.length) return;
    var prevFlush = isFlushingWrites;
    isFlushingWrites = true;
    try {
      for (var i = 0; i < dropped.length; i++) {
        var el = dropped[i];
        rasterInkedEls.delete(el);
        rasterInkVerdict.delete(el);
        rasterRecheckedOnce.add(el);
        if (el.getAttribute("data-noir-text") === "ink") el.removeAttribute("data-noir-text");
        nodeAuditSig.delete(el); dirtyAttrNodes.add(el);
      }
    } finally { isFlushingWrites = prevFlush; }
    scheduleRepair(false);
  }

  function coveringPositionedSibling(node, px, py, win, ctx) {
    var n = 0;
    for (var s = node.previousElementSibling; s && n < 8; s = s.previousElementSibling, n++) {
      var scs = getPassCS(s, win, ctx);
      if (!scs || (scs.position !== "absolute" && scs.position !== "fixed") || scs.display === "none" || scs.visibility === "hidden") continue;
      var sc = parseColor(scs.backgroundColor);
      if (!sc || sc.a < 0.72) continue;
      var r = s.getBoundingClientRect();
      if (r && px >= r.left && px <= r.right && py >= r.top && py <= r.bottom) return sc;
    }
    return null;
  }

  // The colour actually painted behind everything: body, then html, then the theme. A light Noir theme on a
  // natively dark page leaves the page canvas dark — assuming the theme colour there would hide real failures.
  function getCanvasBackground(win, themeBg, ctx) {
    if (ctx && ctx.canvasBg) return ctx.canvasBg;
    var doc = win.document || document, found = themeBg;
    try {
      var cands = [doc.body, doc.documentElement];
      for (var i = 0; i < cands.length; i++) {
        if (!cands[i]) continue;
        var cs = getPassCS(cands[i], win, ctx);
        var c = cs ? parseColor(cs.backgroundColor) : null;
        if (c && c.a >= 0.72) { found = c.a >= 0.99 ? c : blendOver(c, c.a, themeBg); break; }
      }
    } catch (_) {}
    if (ctx) ctx.canvasBg = found;
    return found;
  }

  function getEffectiveBackgroundCandidates(el, win, fallbackBg, ctx) {
    if (ctx && ctx.effBgC && ctx.effBgC.has(el)) return ctx.effBgC.get(el);
    fallbackBg = getCanvasBackground(win, fallbackBg, ctx);
    var cur = el, depth = 0, layers = [], base = fallbackBg;
    var px = null, py = null;
    try {
      var crs = el.getClientRects ? el.getClientRects() : null;
      var fr = crs && crs.length ? crs[0] : (el.getBoundingClientRect ? el.getBoundingClientRect() : null);
      if (fr && fr.width > 0) { px = fr.left + Math.min(fr.width / 2, 12); py = fr.top + fr.height / 2; }
    } catch (_) {}
    // Whole ancestor chain (deep framework trees routinely nest text 15-40 levels below the painted surface).
    while (cur && cur.nodeType === 1 && depth < 64) {
      var cs = getPassCS(cur, win, ctx);
      // Own background first; only a transparent node can show a covering positioned sibling beneath it.
      var ownBg = cs ? parseColor(cs.backgroundColor) : null;
      if (px !== null && depth <= 3 && !(ownBg && ownBg.a >= 0.72) && cur.previousElementSibling) {
        var sib = coveringPositionedSibling(cur, px, py, win, ctx);
        if (sib) { base = sib.a >= 0.99 ? sib : blendOver(sib, sib.a, fallbackBg); break; }
      }
      if (cs) {
        var bi = cs.backgroundImage;
        if (bi && bi !== "none" && bi.indexOf("gradient(") !== -1 && bi.indexOf("url(") === -1) {
          var stops = extractGradientColors(bi);
          if (stops && stops.length) layers.push({ stops: stops.slice(0, 6) });
        }
        var c = parseColor(cs.backgroundColor);
        // Only a fully opaque layer ends the walk; translucent ones (glass, scrims, rgba chips) are composited over
        // whatever is really beneath — blending them with the canvas fallback mis-estimated e.g. a 38%-white URL
        // bar on an 82%-black glass window on a WHITE section (live: stripe.com, picked light text on mid-grey).
        if (c && c.a >= 0.99) { base = c; break; }
        if (c && c.a > 0.02) layers.push({ color: c });
      }
      cur = cur.parentElement || (cur.getRootNode && cur.getRootNode().host) || null;
      depth++;
    }
    var cands = [base];
    for (var i = layers.length - 1; i >= 0; i--) {
      var L = layers[i];
      if (L.color) cands = cands.map(function (b) { return blendOver(L.color, L.color.a, b); });
      else {
        var next = [];
        for (var si = 0; si < L.stops.length; si++) for (var ci = 0; ci < cands.length; ci++) next.push(blendOver(L.stops[si], L.stops[si].a === undefined ? 1 : L.stops[si].a, cands[ci]));
        cands = next.slice(0, 12);
      }
    }
    if (ctx) { if (!ctx.effBgC) ctx.effBgC = new WeakMap(); ctx.effBgC.set(el, cands); }
    return cands;
  }

  function hasDirectText(el) {
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim().length > 0) return true;
    }
    return false;
  }
  function isQrOrBarcode(el) {
    if (!el) return false;
    // getAttribute("class") (not className): SVG className is an SVGAnimatedString, not the class list
    // A data: URI's payload is base64 noise ("/qr+", "/2fa/" occur by chance): only its media-type prefix is metadata.
    var srcAttr = el.getAttribute("src") || "";
    if (srcAttr.slice(0, 5).toLowerCase() === "data:") srcAttr = srcAttr.slice(0, Math.max(0, srcAttr.indexOf(",")));
    var meta = (el.getAttribute("alt") || "") + " " + srcAttr + " " + (el.getAttribute("class") || "") + " " + (el.id || "") + " " + (el.getAttribute("aria-label") || "");
    if (QR_PATTERN.test(meta)) return true;
    // Structural black/white module-grid detection shared with Core Noir (Patch 3 guard), so both engines agree
    var tg = el.tagName ? el.tagName.toLowerCase() : "";
    return tg === "svg" && typeof window.__noirIsQrSvg === "function" && window.__noirIsQrSvg(el) === true;
  }

  // --- Classifier (D) / Deletion Ledger #6: 5-Signal 64x32 Pixel + Structural Classifier ---
  // Signals: f_border_trans, f_semi_alpha, H_lum (> 3.2 bits), C_card, f_dark_edge
  function classifyPixelsByClusters(data, sw, sh, isSmallLogo, w, h, maybeCutout) {
    var total = sw * sh;
    var transparent = 0, semiAlpha = 0, visible = 0, semiLight = 0, lumSum = 0;
    var borderTotal = 0, borderTrans = 0;
    var darkVisible = 0, lowSatVisible = 0, darkLowSatVisible = 0, colorfulVisible = 0;
    var darkEdgeCount = 0, edgeVisibleCount = 0;
    var hist = new Int32Array(16);
    var cols = 4, rows = 2;
    var clusterVis = new Int32Array(cols * rows);
    var clusterDark = new Int32Array(cols * rows);
    var clusterDarkLowSat = new Int32Array(cols * rows);
    var clusterColorful = new Int32Array(cols * rows);
    // r15: VANISHING ink = opaque (alpha >= 160) pixels darker than L 0.08, i.e. < 2.6:1 against the black canvas. Only
    // these disappear when Core darkens the backdrop; mid-greys (the DARK_INK_LUMINANCE 0.28 ramp: 5:1 on black) and
    // translucent drop shadows stay visible / are meant to fade. A mat is justified by vanishing ink, never by context.
    var vanish = 0, clusterVanish = new Int32Array(cols * rows);

    for (var y = 0; y < sh; y++) {
      var ry = Math.min(rows - 1, Math.floor((y * rows) / sh));
      var onBorderY = (y === 0 || y === sh - 1);
      for (var x = 0; x < sw; x++) {
        var idx = (y * sw + x) * 4;
        var r = data[idx], g = data[idx + 1], b = data[idx + 2], a = data[idx + 3];
        var onBorder = onBorderY || x === 0 || x === sw - 1;
        if (onBorder) { borderTotal++; if (a < 24) borderTrans++; }
        if (a < 24) {
          transparent++;
        } else {
          visible++;
          var cIdx = ry * cols + Math.min(cols - 1, Math.floor((x * cols) / sw));
          clusterVis[cIdx]++;
          var lum = relativeLuminance({ r: r, g: g, b: b, a: 1 });
          lumSum += lum;
          if (a <= 230) { semiAlpha++; if (lum > 0.6) semiLight++; }
          var bin = Math.min(15, Math.floor(lum * 16));
          hist[bin]++;
          var maxCh = Math.max(r, g, b);
          var delta = maxCh - Math.min(r, g, b);
          var lowSat = delta < LOW_SAT_DELTA;
          var isDark = (lowSat && lum < DARK_INK_LUMINANCE) || (lum < 0.05 && maxCh < 95);
          if (a >= 160 && lum < VANISH_INK_LUMINANCE) { vanish++; clusterVanish[cIdx]++; }
          if (isDark) {
            darkVisible++;
            clusterDark[cIdx]++;
            if (lowSat) { darkLowSatVisible++; clusterDarkLowSat[cIdx]++; }
          }
          if (lowSat) lowSatVisible++;
          else if (lum >= 0.05) { colorfulVisible++; clusterColorful[cIdx]++; }
          // Check if adjacent to a transparent pixel (subject edge)
          if (x > 0 && x < sw - 1 && y > 0 && y < sh - 1) {
            var aL = data[idx - 4 + 3], aR = data[idx + 4 + 3], aU = data[idx - sw * 4 + 3], aD = data[idx + sw * 4 + 3];
            if (aL < 24 || aR < 24 || aU < 24 || aD < 24) {
              edgeVisibleCount++;
              if (isDark) darkEdgeCount++;
            }
          }
        }
      }
    }

    var transparentRatio = transparent / Math.max(1, total);
    var fBorderTrans = borderTrans / Math.max(1, borderTotal);
    var fSemiAlpha = semiAlpha / Math.max(1, visible);
    var fDarkEdge = darkEdgeCount / Math.max(1, edgeVisibleCount);
    // r13: (almost) no clear pixels, but a real share of LIGHT translucent ones over a light picture: a UI screenshot or
    // card art drawn for a white backing (live: stripe.com/enterprise hero cards, 27% of pixels white at alpha .72). On
    // Core-black it reads as grey glass and the cards behind show through.
    if (transparentRatio < TRANSPARENT_MIN_RATIO && !isSmallLogo && w >= 120 && h >= 80 && fSemiAlpha >= 0.12 && semiLight >= 0.8 * semiAlpha && lumSum / Math.max(1, visible) >= 0.6) return "translucent-light";
    if (transparentRatio < TRANSPARENT_MIN_RATIO || visible < 6) return "opaque";

    // Shannon luminance entropy H_lum in bits (0..4 bits across 16 bins)
    var hLum = 0;
    for (var hb = 0; hb < 16; hb++) {
      if (hist[hb] > 0) {
        var p = hist[hb] / visible;
        hLum -= p * (Math.log(p) / Math.LN2);
      }
    }

    var darkRatio = darkVisible / visible;
    var lowSatRatio = lowSatVisible / visible;
    var darkLowSatRatio = darkLowSatVisible / visible;
    var colorfulRatio = colorfulVisible / visible;
    var hasDarkCluster = false;
    var hasPureDarkTextCluster = false;
    var vanishRatio = vanish / visible, hasVanishCluster = false;
    for (var c = 0; c < clusterVis.length; c++) {
      if (clusterVis[c] >= 12 && clusterVanish[c] / clusterVis[c] >= 0.25) hasVanishCluster = true;
      if (clusterVis[c] >= 4) {
        var cDark = clusterDark[c] / clusterVis[c];
        var cDarkLow = clusterDarkLowSat[c] / clusterVis[c];
        var cColor = clusterColorful[c] / clusterVis[c];
        if (cDark >= CLUSTER_DARK_THRESHOLD) hasDarkCluster = true;
        if (clusterVis[c] >= 12 && cDarkLow >= 0.72 && cColor < 0.10) hasPureDarkTextCluster = true;
      }
    }

    // Signal 4 (C_card) + Signal 3 (H_lum > 3.2 bits) + Signal 1/2/5: catalog cutouts & variant thumbs ALWAYS get studio-gray, NEVER mixed-dark/white-mat!
    // Non-ecommerce decorative transparent artwork with near-zero dark pixels (bright colorful gradients/illustrations)
    // is already legible on #000 and must NOT receive an opaque studio-gray mat.
    var hasDarkContent = darkRatio >= 0.05 || fDarkEdge >= 0.12 || hasDarkCluster;
    var minCutW = maybeCutout ? 32 : 55;
    var minCutH = maybeCutout ? 16 : 40;
    var minCutVis = maybeCutout ? 10 : 16;
    // Calibrated on live catalogues (persol, 120 cutouts): thin frames - even black acetate - peak at 0.34 and read
    // clearly on black (highlights, lens tint); solid dark goods / mono marks run 0.6+. A mat below 0.40 only adds a
    // bright box around an already visible product.
    var needsBacking = vanishRatio >= CUTOUT_BACKING_MIN;
    if (maybeCutout && !isSmallLogo && needsBacking && w >= minCutW && h >= minCutH && visible >= minCutVis) return "product-cutout";
    if (!isSmallLogo && needsBacking && hasDarkContent && hLum > 3.2 && fBorderTrans >= 0.30 && w >= minCutW && h >= minCutH) return "product-cutout";
    if (isSmallLogo && darkRatio >= 0.72 && lowSatRatio >= 0.75) return "mono-dark";
    if (isSmallLogo && colorfulRatio >= 0.22 && !hasPureDarkTextCluster) {
      return darkLowSatRatio >= 0.03 ? "colorful-art" : "opaque";
    }
    if (!maybeCutout && !isSmallLogo && colorfulRatio >= 0.30 && darkLowSatRatio < 0.15 && !hasPureDarkTextCluster) {
      return "opaque";
    }
    if (hasDarkCluster && isSmallLogo && (vanishRatio >= 0.04 || hasVanishCluster) && (fSemiAlpha < 0.35 || hLum <= 3.2)) return "mixed-dark";
    if (needsBacking && hasDarkContent && w >= minCutW && h >= minCutH && visible >= minCutVis && (fBorderTrans >= 0.20 || fDarkEdge >= 0.20 || fSemiAlpha >= 0.02)) return "product-cutout";
    if (darkRatio >= 0.65 && lowSatRatio >= 0.70) return "mono-dark";
    return "opaque";
  }

  function isProductPageUrl(win) {
    try {
      var loc = win && win.location;
      if (!loc) return false;
      var path = String(loc.pathname || "");
      var search = String(loc.search || "");
      return /\/(products?|collections?|dp|p|item|eyewear|sunglasses|eyeglasses)\b/i.test(path) || /\b0?[a-z]{2}\d{3,5}[a-z]?(?:--|-)[a-z0-9]+\b/i.test(path) || /[?&]variant=/i.test(search);
    } catch (_) { return false; }
  }

  function getImageAllSrcHints(img, primarySrc) {
    var parts = primarySrc ? [primarySrc] : [];
    try {
      if (img.getAttribute) {
        var ds = img.getAttribute("data-src") || img.getAttribute("data-lazy-src") || "";
        var ss = img.getAttribute("srcset") || img.getAttribute("data-srcset") || "";
        if (ds) parts.push(ds);
        if (ss) parts.push(ss.slice(0, 260));
      }
      var pic = img.parentElement && img.parentElement.tagName === "PICTURE" ? img.parentElement : null;
      if (pic && pic.querySelector) {
        var srcEl = pic.querySelector("source[srcset]");
        if (srcEl) parts.push((srcEl.getAttribute("srcset") || "").slice(0, 260));
      }
    } catch (_) {}
    return parts.join(" ").toLowerCase();
  }

  function hasOuterProductCardText(img, card) {
    var cur = card || img.parentElement;
    for (var d = 0; cur && d < 5; d++) {
      var tagN = cur.tagName ? cur.tagName.toLowerCase() : "";
      if (tagN === "body" || tagN === "html" || tagN === "main") break;
      var cardText = (cur.textContent || "").slice(0, 420);
      if (/(\$|€|£|¥)\s*\d|\bcolors?\b|\bprescription\b|\badd to (cart|bag)\b|\bquick\s*view\b/i.test(cardText)) return true;
      cur = cur.parentElement;
    }
    return false;
  }

  // r14: light-wash backdrops. A decorative full-bleed <img> laid behind a section's copy (absolute, alt=""/aria-hidden/
  // pointer-events:none, covering its positioned container) whose pixels are a light, low-chroma, edge-free wash
  // (paper/gradient ramp, not a photo) is the section's BACKGROUND drawn as a raster. Left as drawn it is a white band
  // in the dark page with inked copy (live: squarespace.com "Getting started… with AI", 1280x1049 webp ramping white ->
  // black). It is dimmed instead (brightness .1): the one media-dimming model (isBlurredOrDimMedia) then reads it as
  // dimmed media, so copy over it keeps the theme's light text and earlier ink is dropped by the ink revalidation.
  // Pixel path only: unreadable (cross-origin tainted) art stays as drawn.
  function washContainerOf(img, win) {
    var cs = getPassCS(img, win, null);
    if (!cs || (cs.position !== "absolute" && cs.position !== "fixed")) return null;
    var c = img.offsetParent || img.parentElement;
    return c && c.nodeType === 1 && c.localName !== "body" && c.localName !== "html" ? c : null;
  }
  function isBackdropWashCandidate(img, w, h, win, themeVars) {
    if (w < 480 || h < 240) return false;
    var tb = themeVars && themeVars.bgRgb;
    if (!tb || relativeLuminance(tb) >= 0.2) return false;            // dark themes only
    var alt = img.getAttribute("alt"), cs = getPassCS(img, win, null);
    var decorative = alt === "" || img.getAttribute("aria-hidden") === "true" || img.getAttribute("role") === "presentation" || (cs && cs.pointerEvents === "none");
    if (!decorative) return false;
    var c = washContainerOf(img, win);
    if (!c) return false;
    var cr = c.getBoundingClientRect(), ir = img.getBoundingClientRect();
    var ix = Math.max(0, Math.min(cr.right, ir.right) - Math.max(cr.left, ir.left)), iy = Math.max(0, Math.min(cr.bottom, ir.bottom) - Math.max(cr.top, ir.top));
    if (ix * iy < 0.8 * cr.width * cr.height) return false;          // the container's backdrop, not a picture in it
    return hasTextOverImage(img, win, null);
  }
  // >= 25% light pixels (there is a light band to remove), <= 15% chromatic, opaque, and SMOOTH: <= 0.5% of 64x32
  // neighbour steps are edges. A ramp, however steep (white curving into black: squarespace), has none; any subject
  // (product, disc, face, texture) draws them (the r9/r12 bright-hero discs, block texture).
  function sampleLightWash(img, doc) {
    var sw = 64, sh = 32;
    if (!sharedSampleCanvas) {
      sharedSampleCanvas = (doc || document).createElement("canvas");
      sharedSampleCanvas.width = sw; sharedSampleCanvas.height = sh;
      sharedSampleCtx = sharedSampleCanvas.getContext ? sharedSampleCanvas.getContext("2d", { willReadFrequently: true }) : null;
    }
    if (!sharedSampleCtx) return false;
    sharedSampleCtx.clearRect(0, 0, sw, sh);
    sharedSampleCtx.drawImage(img, 0, 0, sw, sh);
    var d = sharedSampleCtx.getImageData(0, 0, sw, sh).data, Ls = new Float32Array(sw * sh);
    var n = sw * sh, light = 0, chroma = 0;
    for (var k = 0; k < n; k++) {
      var o = k * 4;
      if (d[o + 3] < 230) return false;                                 // a backdrop wash is opaque
      var L = Ls[k] = relativeLuminance({ r: d[o], g: d[o + 1], b: d[o + 2], a: 1 });
      if (L >= 0.55) light++;
      if (Math.max(d[o], d[o + 1], d[o + 2]) - Math.min(d[o], d[o + 1], d[o + 2]) >= LOW_SAT_DELTA) chroma++;
    }
    if (light < 0.25 * n || chroma > 0.15 * n) return false;
    // Edge = a step that stands out from the steps two pixels either side (a disc's anti-aliased rim spans <= 2 px);
    // a ramp or a colour-stop crease changes its slope gradually, so its neighbours carry comparable steps.
    var spikes = 0, tests = 0;
    function st(a, b) { return Math.abs(Ls[a] - Ls[b]); }
    for (var y = 0; y < sh; y++) {
      for (var x = 0; x < sw; x++) {
        var c = y * sw + x, s0;
        if (x >= 3 && x <= sw - 3) { tests++; s0 = st(c - 1, c); if (s0 > 0.04 && s0 > 3 * Math.max(st(c - 3, c - 2), st(c + 1, c + 2))) spikes++; }
        if (y >= 3 && y <= sh - 3) { tests++; s0 = st(c - sw, c); if (s0 > 0.04 && s0 > 3 * Math.max(st(c - 3 * sw, c - 2 * sw), st(c + sw, c + 2 * sw))) spikes++; }
      }
    }
    return spikes <= 0.005 * tests;
  }
  function hasTextOverImage(img, win, ctx) {
    try {
      var r = img.getBoundingClientRect();
      // Card-sized editorial tiles & decorative card graphics count too (live: squarespace 270px carousel cards,
      // stripe.com/startups decorative graphic overlapping card copy).
      if (r.width < 140 || r.height < 100) return false;
      var rRight = r.right !== undefined ? r.right : (r.left + r.width);
      var rBottom = r.bottom !== undefined ? r.bottom : (r.top + r.height);
      var a = img.parentElement;
      for (var k = 0; a && a.nodeType === 1 && k < 5; k++, a = a.parentElement) {
        var hs = a.querySelectorAll("h1, h2, h3, h4, h5, h6, p, a, span, div, svg");
        for (var q = 0; q < hs.length && q < 80; q++) {
          var hEl = hs[q];
          if (hEl.contains(img)) continue;
          var hTag = hEl.tagName ? hEl.tagName.toLowerCase() : "";
          var isSvgLogo = hTag === "svg";
          if (!isSvgLogo && !hasDirectText(hEl)) continue;
          var hr = hEl.getBoundingClientRect();
          if (hr.width < 16 || hr.height < 12) continue;
          var hrRight = hr.right !== undefined ? hr.right : (hr.left + hr.width);
          var hrBottom = hr.bottom !== undefined ? hr.bottom : (hr.top + hr.height);
          var ix = Math.max(0, Math.min(rRight, hrRight) - Math.max(r.left, hr.left));
          var iy = Math.max(0, Math.min(rBottom, hrBottom) - Math.max(r.top, hr.top));
          var overlap = (ix * iy) / Math.max(1, hr.width * hr.height);
          var contained = hr.left >= r.left - 4 && hrRight <= rRight + 4 && hr.top >= r.top - 4 && hrBottom <= rBottom + 4;
          // A short single-line label in a corner of the image ("Best Seller", "Sustainable Materials") is a product
          // badge, not editorial copy: it must not cost a real cutout its mat.
          var cTxtLen = (hEl.textContent || "").trim().length;
          // Two short lines ("Beloved / formulation", 28 px) are still a badge: the area cap is what separates a badge
          // from copy (live: aesop.com carousel card lost its mat and its cohort over a 2-line badge).
          var isBadgeLabel = !isSvgLogo && !/^h[1-6]$/.test(hTag) && cTxtLen < 32 && hr.height < 48 && hr.width * hr.height < 0.08 * r.width * r.height;
          if (contained && !isBadgeLabel && (isSvgLogo || /^h[1-6]$/.test(hTag) || cTxtLen >= 10)) return true;
          if (overlap >= 0.25 && !isSvgLogo) {
            var txtLen = (hEl.textContent || "").trim().length;
            var isHeadingOrCopy = /^h[1-6]$|^p$/.test(hTag) || txtLen >= 18;
            if (isHeadingOrCopy) {
              var hcs = win ? getPassCS(hEl, win, ctx) : null;
              var hbg = hcs ? parseColor(hcs.backgroundColor) : null;
              var isSmallPillBadge = !!(hbg && hbg.a >= 0.7 && hr.width < 130 && hr.height < 36);
              if (!isSmallPillBadge && !isBadgeLabel) return true;
            }
          }
        }
      }
    } catch (_) {}
    return false;
  }

  function isProductCutoutHeuristic(img, win, w, h, src, preLoad, ctx) {
    var vw = win.innerWidth || 1024;
    var vh = win.innerHeight || 768;
    var isPdp = isProductPageUrl(win);
    var allSrc = getImageAllSrcHints(img, src);
    var isVariantThumb = (isPdp || ECOMM_CDN_PATTERN.test(allSrc));
    var minW = isVariantThumb ? 32 : 60;
    var minH = isVariantThumb ? 16 : 45;
    var maxW = isPdp ? vw * 1.05 : vw * 0.92;
    var maxH = isPdp ? Math.max(vh * 1.15, 1100) : 760;
    if (!preLoad || (w > 0 && h > 0)) {
      if (w < minW || h < minH || w > maxW || h > maxH) return false;
      var aspect = w / Math.max(1, h);
      if (aspect < 0.40 || aspect > 4.8) return false;
    } else if (preLoad) {
      var attrW = img.getAttribute ? (parseInt(img.getAttribute("width"), 10) || 0) : 0;
      var attrH = img.getAttribute ? (parseInt(img.getAttribute("height"), 10) || 0) : 0;
      if ((attrW > 0 && attrW < minW) || (attrH > 0 && attrH < minH)) return false;
      var pRect0 = img.parentElement && img.parentElement.getBoundingClientRect ? img.parentElement.getBoundingClientRect() : null;
      if (pRect0 && pRect0.width > 0 && pRect0.width < (isVariantThumb ? 32 : 80)) return false;
    }
    if (isAuthOrFormOnlyModal(img)) return false;
    var cleanCls = String(img.className || "").replace(/\bobject-cover\b/gi, "");
    var meta = (cleanCls + " " + (img.alt || "") + " " + allSrc).toLowerCase();
    if (/avatar|profile|portrait|hero|banner|editorial|lifestyle|on[-_]?model|cover|thumb.*video|ytimg|logo|brand|wordmark/i.test(meta)) return false;
    if (preLoad && /icon|badge|star|rating|heart|wish|cart|bag|arrow|chevron|close|check|flag|social/i.test(meta)) return false;
    // Editorial tile or decorative card graphic overlapping readable copy: never paint an opaque mat over text.
    if (hasTextOverImage(img, win, ctx)) return false;
    var card = img.closest ? img.closest(PRODUCT_CONTAINER_SELECTOR + ', [class*="preview" i], [class*="popover" i], [class*="lightbox" i], [class*="quickview" i], [class*="quick-view" i], [role="dialog"], dialog') : null;
    var inMain = !!(img.closest && img.closest("main, [role='main'], section"));
    if (!card && !(isPdp && inMain)) return false;
    var cs = getPassCS(img, win, ctx);
    if (cs && cs.mixBlendMode === "multiply") return true;
    var hasCardPriceOrShop = hasOuterProductCardText(img, card);
    var hasEcommSignal = isPdp || hasCardPriceOrShop || ECOMM_CDN_PATTERN.test(allSrc);
    if (!hasEcommSignal) return false;
    if (/\.(png|webp|avif)(\?|$|#|\s|,)/i.test(allSrc) || /transparent|cutout|format=png|fm=png|fm=webp|fmt=png/i.test(allSrc)) return true;
    var pic = img.parentElement && img.parentElement.tagName === "PICTURE" ? img.parentElement : null;
    if (pic && pic.querySelector && pic.querySelector('source[type*="png"], source[type*="webp"], source[type*="avif"]')) return true;
    if (ECOMM_CDN_PATTERN.test(allSrc) && (isPdp || hasCardPriceOrShop)) return true;
    return false;
  }

  // Deletion Ledger #5: Find shared media slot wrapper ONLY for pure stacked image containers (NEVER modals/cards/swatch rows with text/UI!)
  function findSharedMediaSlot(img) {
    try {
      var p = img && img.parentElement;
      if (!p || p.nodeType !== 1) return null;
      var pTag = p.tagName ? p.tagName.toLowerCase() : "";
      if (pTag === "picture") p = p.parentElement;
      if (!p || p.nodeType !== 1) return null;
      var slotTag = p.tagName ? p.tagName.toLowerCase() : "";
      if (slotTag === "body" || slotTag === "html" || slotTag === "main" || slotTag === "section" || slotTag === "article" || slotTag === "form" || slotTag === "dialog") return null;
      // HARD GUARD: Never paint a studio-gray mat onto a container that holds text, headings, forms, or multiple swatch buttons/links
      if (p.textContent && p.textContent.trim().length > 24) return null;
      if (p.querySelector && p.querySelector("h1, h2, h3, h4, h5, h6, p, form, input, textarea, select, ul, ol, table, nav, header, footer")) return null;
      var btns = p.querySelectorAll ? p.querySelectorAll("button, a, label") : null;
      if (btns && btns.length >= 2) return null;
      var imgs = p.querySelectorAll ? p.querySelectorAll("img") : null;
      if (imgs && imgs.length >= 2 && imgs.length <= 6) return p;
    } catch (_) {}
    return null;
  }

  // Sibling Variant Swatch Cohort Consistency: ensures all sibling thumbnails in a PDP/PLP swatch strip share the exact same product-cutout mat (zero mixed #000/#fff/#c4c8ce siblings)
  function isAuthOrFormOnlyModal(el) {
    try {
      var dlg = el && el.closest ? el.closest('dialog, [role="dialog"], [role="alertdialog"], [class*="modal" i]') : null;
      if (!dlg) return false;
      if (dlg.querySelector && dlg.querySelector('input[type="password"], [autocomplete*="password"], [class*="login" i], [class*="signin" i], [class*="oauth" i]')) return true;
    } catch (_) {}
    return false;
  }
  var NON_PRODUCT_SWATCH_RE = /avatar|profile|portrait|logo|brand|wordmark|icon|badge|payment|visa|mastercard|paypal|apple-pay|social/i;
  // r15: a cohort only fills in siblings whose pixels are UNKNOWN (unread, tainted). A sibling whose own pixels were
  // judged to need no backing keeps that verdict: one black frame no longer mats every frame in the row.
  function hasOwnNoMatVerdict(si) {
    var k = imageUrlCache.get(si.currentSrc || si.getAttribute("src") || "");
    return k !== undefined && k !== "product-cutout";
  }
  function syncVariantSwatchCohort(img, attr) {
    if (!img || !img.isConnected || !attr) return;
    try {
      if (isAuthOrFormOnlyModal(img) || (img.closest && img.closest('header, nav, footer'))) return;
      var r = img.getBoundingClientRect ? img.getBoundingClientRect() : null;
      var iw = r ? (r.width || 0) : (img.naturalWidth || 0);
      var ih = r ? (r.height || 0) : (img.naturalHeight || 0);
      if (iw > 150 || ih > 150 || iw < 28 || ih < 14) return;
      var cur = img.parentElement;
      for (var up = 0; cur && cur.nodeType === 1 && up < 6; up++) {
        var tagN = cur.tagName ? cur.tagName.toLowerCase() : "";
        if (tagN === "body" || tagN === "html" || tagN === "main" || tagN === "section") break;
        var sibImgs = cur.querySelectorAll ? cur.querySelectorAll("img") : null;
        if (sibImgs && sibImgs.length >= 2 && sibImgs.length <= 24) {
          if (syncedSwatchContainers.get(cur) === attr + "|" + sibImgs.length) return;
          // Strict read-first / write-second pass: collect all qualifying siblings before mutating attributes
          var matchedImgs = [];
          for (var s = 0; s < sibImgs.length; s++) {
            var si = sibImgs[s];
            if (!si || !si.isConnected || isQrOrBarcode(si)) continue;
            var siMeta = ((si.className || "") + " " + (si.getAttribute("alt") || "") + " " + (si.currentSrc || si.getAttribute("src") || "")).toLowerCase();
            if (NON_PRODUCT_SWATCH_RE.test(siMeta)) continue;
            if (hasOwnNoMatVerdict(si)) continue;
            var sr = si.getBoundingClientRect ? si.getBoundingClientRect() : null;
            var sw = sr ? (sr.width || 0) : (si.naturalWidth || 0);
            var sh = sr ? (sr.height || 0) : (si.naturalHeight || 0);
            if (sw >= 28 && sw <= 150 && sh >= 14 && sh <= 150) matchedImgs.push(si);
          }
          if (matchedImgs.length >= 2) {
            var prevFlush = isFlushingWrites;
            isFlushingWrites = true;
            try {
              for (var s2 = 0; s2 < matchedImgs.length; s2++) {
                var si2 = matchedImgs[s2];
                if (si2.getAttribute("data-noir-timg-kind") !== "product-cutout") si2.setAttribute("data-noir-timg-kind", "product-cutout");
                if (si2.getAttribute("data-noir-swatch-cohort") !== "1") si2.setAttribute("data-noir-swatch-cohort", "1");
                var sSlot = findSharedMediaSlot(si2);
                if (sSlot && sSlot.isConnected) {
                  if (sSlot.getAttribute("data-noir-timg-slot") !== attr) sSlot.setAttribute("data-noir-timg-slot", attr);
                  if (si2.hasAttribute("data-noir-timg")) si2.removeAttribute("data-noir-timg");
                } else if (si2.getAttribute("data-noir-timg") !== attr) {
                  si2.setAttribute("data-noir-timg", attr);
                }
                var swBox = si2.closest && si2.closest("button, a, label");
                if (swBox && swBox.isConnected && swBox.hasAttribute("data-noir-swatch")) swBox.removeAttribute("data-noir-swatch");
              }
            } finally { isFlushingWrites = prevFlush; }
            syncedSwatchContainers.set(cur, attr + "|" + sibImgs.length);
            return;
          }
        }
        cur = cur.parentElement;
      }
    } catch (_) {}
  }
  function syncProductCardCohort(img, attr) {
    if (!img || !img.isConnected || !attr) return;
    try {
      if (isAuthOrFormOnlyModal(img) || (img.closest && img.closest('header, nav, footer'))) return;
      var r = img.getBoundingClientRect ? img.getBoundingClientRect() : null;
      var iw = r ? (r.width || 0) : (img.naturalWidth || 0);
      var ih = r ? (r.height || 0) : (img.naturalHeight || 0);
      if (iw <= 150 || iw > 560 || ih < 120 || ih > 640) return;
      var cur = img.parentElement;
      for (var up = 0; cur && cur.nodeType === 1 && up < 6; up++) {
        var tagN = cur.tagName ? cur.tagName.toLowerCase() : "";
        if (tagN === "body" || tagN === "html" || tagN === "main") break;
        var sibImgs = cur.querySelectorAll ? cur.querySelectorAll("img") : null;
        if (sibImgs && sibImgs.length >= 2 && sibImgs.length <= 24) {
          var matched = [], alreadyCutout = 0;
          for (var s = 0; s < sibImgs.length; s++) {
            var si = sibImgs[s];
            if (!si || !si.isConnected || isQrOrBarcode(si)) continue;
            var siMeta = ((si.className || "") + " " + (si.getAttribute("alt") || "") + " " + (si.currentSrc || si.getAttribute("src") || "")).toLowerCase();
            if (NON_PRODUCT_SWATCH_RE.test(siMeta) || /hero|banner|editorial|lifestyle|on[-_]?model/i.test(siMeta)) continue;
            if (hasOwnNoMatVerdict(si)) continue;
            var sr = si.getBoundingClientRect ? si.getBoundingClientRect() : null;
            var sw = sr ? (sr.width || 0) : (si.naturalWidth || 0);
            var sh = sr ? (sr.height || 0) : (si.naturalHeight || 0);
            if (sw < iw * 0.65 || sw > iw * 1.35 || sh < ih * 0.65 || sh > ih * 1.35) continue;
            var scs = window.getComputedStyle ? window.getComputedStyle(si) : null;
            if (scs && scs.objectFit === "cover") continue;
            if (hasTextOverImage(si, window, null)) continue;
            matched.push(si);
            if (si.getAttribute("data-noir-timg-kind") === "product-cutout") alreadyCutout++;
          }
          if (matched.length >= 2 && alreadyCutout >= 2 && alreadyCutout < matched.length) {
            var prevFlush = isFlushingWrites;
            isFlushingWrites = true;
            try {
              for (var s2 = 0; s2 < matched.length; s2++) {
                var si2 = matched[s2];
                if (si2.getAttribute("data-noir-timg-kind") !== "product-cutout") si2.setAttribute("data-noir-timg-kind", "product-cutout");
                if (si2.getAttribute("data-noir-card-cohort") !== "1") si2.setAttribute("data-noir-card-cohort", "1");
                var cSlot = findSharedMediaSlot(si2);
                if (cSlot && cSlot.isConnected) {
                  if (cSlot.getAttribute("data-noir-timg-slot") !== attr) cSlot.setAttribute("data-noir-timg-slot", attr);
                  if (si2.hasAttribute("data-noir-timg")) si2.removeAttribute("data-noir-timg");
                } else if (si2.getAttribute("data-noir-timg") !== attr) {
                  si2.setAttribute("data-noir-timg", attr);
                }
              }
            } finally { isFlushingWrites = prevFlush; }
            return;
          }
        }
        cur = cur.parentElement;
      }
    } catch (_) {}
  }
  function scheduleSwatchCohortSync(img, attr) {
    if (!img || !attr) return;
    pendingSwatchSyncs.push({ img: img, attr: attr });
    if (swatchSyncRafId) return;
    swatchSyncRafId = nextFrame(function () {
      swatchSyncRafId = 0;
      var jobs = pendingSwatchSyncs.splice(0, pendingSwatchSyncs.length);
      for (var i = 0; i < jobs.length; i++) {
        if (jobs[i].img && jobs[i].img.isConnected) syncVariantSwatchCohort(jobs[i].img, jobs[i].attr);
      }
    });
  }

  function enqueueImageJob(img, win, themeVars, fromPreview) {
    if (textFloorOnly || !img || !img.isConnected || img.tagName !== "IMG") return;
    if (queuedImages.has(img)) return;
    queuedImages.add(img);
    imageQueue.push({ img: img, win: win, themeVars: themeVars, fromPreview: !!fromPreview });
    scheduleImageQueue();
  }

  function applyImgClassification(img, kind, immediate) {
    if (textFloorOnly || !img || !img.isConnected) return;
    if (!kind || kind === "opaque") return;
    // r15: a plated image already sits on its author's light backdrop; an animated glyph (spinner) never gets a mat —
    // a mat rotating with it is the "tilted grey square behind the loading spinner".
    if (platedImgs.has(img)) return;
    try { if (isAnimatedBox(getComputedStyle(img)) || (img.parentElement && isAnimatedBox(getComputedStyle(img.parentElement)))) return; } catch (_) {}
    var mode = getActiveTransparentMode();
    var attr = resolveTimgAttr(mode, kind);
    var slot = (kind === "product-cutout" && (attr === "studio-gray" || attr === "light-pill" || attr === "white-mat" || attr === "neutral-pad")) ? findSharedMediaSlot(img) : null;
    var apply = function () {
      if (!img.isConnected || platedImgs.has(img)) return;
      if (img.getAttribute("data-noir-timg-kind") !== kind) img.setAttribute("data-noir-timg-kind", kind);
      if (slot && slot.isConnected) {
        if (slot.getAttribute("data-noir-timg-slot") !== attr) slot.setAttribute("data-noir-timg-slot", attr);
        if (img.hasAttribute("data-noir-timg")) img.removeAttribute("data-noir-timg");
      } else if (attr) {
        if (img.getAttribute("data-noir-timg") !== attr) img.setAttribute("data-noir-timg", attr);
      } else if (img.hasAttribute("data-noir-timg")) {
        img.removeAttribute("data-noir-timg");
      }
      if (kind === "product-cutout" && attr) {
        syncVariantSwatchCohort(img, attr);
        syncProductCardCohort(img, attr);
      }
      var docRef = img.ownerDocument || document;
      // Coalesce light-mat overlay sync to at most once per frame (eliminates 10x/frame O(N*M) layout-thrash storm!)
      scheduleLightMatOverlaySync(docRef, (docRef && docRef.defaultView) || window);
    };
    runImgWrite(apply, immediate);
  }

  // Image-queue writes are collected while a batch of jobs runs and applied after it: applied inline, job N's
  // attribute writes dirtied style and job N+1's getBoundingClientRect forced a full relayout (read/write thrash).
  var imgWriteBatch = null;
  function runImgWrite(fn, now) {
    if (imgWriteBatch) imgWriteBatch.push(fn);
    else if (now) fn();
    else nextFrame(fn);
  }
  // After the frame that is about to render: layout is clean then, so the job's reads cost no forced reflow.
  function afterNextPaint(fn) { nextFramePostPaint(fn); }

  // Deletion Ledger #8: Single reusable 64x32 canvas (8 KB total memory footprint, 0 CORS fetches)
  function sampleDrawable(sourceImg, doc, isSmallLogo, w, h, maybeCutout) {
    var sw = 64, sh = 32;
    if (!sharedSampleCanvas) {
      sharedSampleCanvas = (doc || document).createElement("canvas");
      sharedSampleCanvas.width = sw;
      sharedSampleCanvas.height = sh;
      sharedSampleCtx = sharedSampleCanvas.getContext ? sharedSampleCanvas.getContext("2d", { willReadFrequently: true }) : null;
    }
    if (!sharedSampleCtx) return "opaque";
    sharedSampleCtx.clearRect(0, 0, sw, sh);
    sharedSampleCtx.drawImage(sourceImg, 0, 0, sw, sh);
    var data = sharedSampleCtx.getImageData(0, 0, sw, sh).data;
    return classifyPixelsByClusters(data, sw, sh, isSmallLogo, w, h, !!maybeCutout);
  }

  function processNextImages() {
    imageQueueRunning = false;
    if (!active || !imageQueue.length) return;
    var t0 = performance.now ? performance.now() : Date.now();
    var processed = 0;
    imgWriteBatch = [];
    try {
      while (imageQueue.length && processed < 4) {
        var job = imageQueue.shift();
        if (job && job.img) queuedImages.delete(job.img);
        processed++;
        runAsyncImageJob(job.img, job.win, job.themeVars, true, !!job.fromPreview);
        if ((performance.now ? performance.now() : Date.now()) - t0 >= 2.0) break;
      }
    } finally {
      var writes = imgWriteBatch;
      imgWriteBatch = null;
      for (var wi = 0; wi < writes.length; wi++) { try { writes[wi](); } catch (_) {} }
    }
    if (imageQueue.length) scheduleImageQueue();
  }

  function scheduleImageQueue() {
    if (imageQueueRunning) return;
    imageQueueRunning = true;
    afterNextPaint(processNextImages);
  }

  // r14: a cross-origin draw taints the shared 64x32 canvas for good (clearRect never restores origin-clean), so every
  // later readback on the page threw and fell to the structural path. Drop it; the next sample gets a clean canvas.
  function dropTaintedSampler() { sharedSampleCanvas = null; sharedSampleCtx = null; }
  // r14: light-wash backdrop job (decode off-thread first, tainted origins skipped, verdict per (img, src)).
  var washVerdict = new WeakMap();
  function runWashJob(img, win, themeVars, src, inRaf) {
    var prev = washVerdict.get(img);
    if (prev && prev.src === src) return;
    var origin = "";
    try { origin = new URL(src, location.href).origin; } catch (_) {}
    if (origin && taintedImgOrigins.has(origin)) { washVerdict.set(img, { src: src, wash: false }); return; }
    if (typeof img.decode === "function" && decodedImgSrc.get(img) !== src) {
      if (decodingImgSrc.get(img) === src) return;
      decodingImgSrc.set(img, src);
      img.decode().then(function () {
        if (decodingImgSrc.get(img) === src) decodingImgSrc.delete(img);
        decodedImgSrc.set(img, src);
        if (active && img.isConnected) enqueueImageJob(img, win, themeVars);
      }, function () { if (decodingImgSrc.get(img) === src) decodingImgSrc.delete(img); });
      return;
    }
    var wash = false;
    try { wash = sampleLightWash(img, img.ownerDocument); }
    catch (se) { if (se && se.name === "SecurityError") { dropTaintedSampler(); if (origin && origin !== location.origin && taintedImgOrigins.size < 64) taintedImgOrigins.add(origin); } }
    washVerdict.set(img, { src: src, wash: wash });
    if (!wash) return;
    applyImgClassification(img, "light-wash", inRaf);
    // Copy inked over it before the verdict (the image decodes after the first audit) is re-judged now, not at the next scroll.
    runImgWrite(function () { scheduleInkRevalidation(0); }, inRaf);
  }


  // r15: IMAGE PLATES. A tight, text-free light backdrop the AUTHOR painted under exactly one image (the <img>'s own
  // background + padding, or a wrapper hugging it) is part of that image's presentation, not a page surface: brand
  // logo tiles (studentbeans 56x56 "bg-white-300" <img>, 74x74 white card badges; myunidays offer logos) are drawn
  // with dark ink FOR that plate. Core darkens it like any surface and the logo becomes dark-on-black — whether or
  // not the logo's pixels are readable (cross-origin CDNs are not). The plate keeps a light tone (the light-pill
  // grey), so no pixel guess is needed. Only plates the author painted light AND Core now paints dark qualify; spinning
  // / animated glyphs are never plated (a rotating square behind a spinner).
  var plateDone = new WeakMap();                     // img -> src the verdict was taken for
  var platedImgs = new WeakSet();
  var PLATE_MAX_PX = 260;
  function isAnimatedBox(cs) {
    return !!(cs && cs.animationName && cs.animationName !== "none");
  }
  function plateCandidatesOf(img, win) {
    var r = img.getBoundingClientRect();
    if (r.width < 12 || r.height < 12 || r.width > 240 || r.height > 240) return null;
    var out = [], cs = win.getComputedStyle(img);
    if (isAnimatedBox(cs)) return null;
    out.push(img);
    for (var a = img.parentElement, d = 0; a && a.nodeType === 1 && d < 3; a = a.parentElement, d++) {
      var t = a.localName;
      if (t === "body" || t === "html" || t === "main" || t === "header" || t === "nav" || t === "footer") break;
      var ar = a.getBoundingClientRect();
      if (ar.width > Math.min(PLATE_MAX_PX, r.width * 1.6 + 40) || ar.height > Math.min(PLATE_MAX_PX, r.height * 1.6 + 40)) break;
      if ((a.textContent || "").trim()) break;                         // a label/copy: a card, not a plate
      if (a.getElementsByTagName("img").length !== 1 || a.querySelector("svg, video, canvas, iframe")) break;
      if (isAnimatedBox(win.getComputedStyle(a))) return null;
      out.push(a);
    }
    return out;
  }
  // Share of the image's opaque pixels that vanish on black (L < .08); null when its pixels are unreadable.
  function vanishInkRatio(img) {
    try {
      if (!sharedSampleCanvas) {
        sharedSampleCanvas = document.createElement("canvas"); sharedSampleCanvas.width = 64; sharedSampleCanvas.height = 32;
        sharedSampleCtx = sharedSampleCanvas.getContext ? sharedSampleCanvas.getContext("2d", { willReadFrequently: true }) : null;
      }
      if (!sharedSampleCtx) return null;
      sharedSampleCtx.clearRect(0, 0, 64, 32);
      sharedSampleCtx.drawImage(img, 0, 0, 64, 32);
      var d = sharedSampleCtx.getImageData(0, 0, 64, 32).data, vis = 0, van = 0;
      for (var i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 24) continue;
        vis++;
        if (d[i + 3] >= 160 && relativeLuminance({ r: d[i], g: d[i + 1], b: d[i + 2], a: 1 }) < VANISH_INK_LUMINANCE) van++;
      }
      return vis ? van / vis : 0;
    } catch (se) { if (se && se.name === "SecurityError") dropTaintedSampler(); return null; }
  }
  function isDarkNow(el, win) {
    var c = parseColor(win.getComputedStyle(el).backgroundColor);
    return !!(c && c.a >= 0.5 && relativeLuminance(c) < 0.2);
  }
  function considerImagePlate(img, win) {
    if (textFloorOnly || nativeDarkFloorOnly || getActiveTransparentMode() === "original") return;
    var src = img.currentSrc || img.getAttribute("src") || "";
    if (plateDone.get(img) === src) return;
    var cands = null;
    try { cands = plateCandidatesOf(img, win); } catch (_) { cands = null; }
    if (cands === null) { if (img.getBoundingClientRect().width > 0) plateDone.set(img, src); return; }
    var dark = [];
    for (var i = 0; i < cands.length; i++) if (cands[i].hasAttribute("data-noir-plate") || isDarkNow(cands[i], win)) dark.push(cands[i]);
    plateDone.set(img, src);
    if (!dark.length) return;
    var author = [];
    requestAuthorRead({
      read: function () {
        for (var k = 0; k < dark.length; k++) author.push(dark[k].isConnected ? parseColor(win.getComputedStyle(dark[k]).backgroundColor) : null);
      },
      apply: function () {
        if (!active || !img.isConnected) return;
        var plate = null;
        for (var k = 0; k < dark.length; k++) {
          var ac = author[k];
          if (ac && ac.a >= 0.5 && relativeLuminance(ac) >= 0.5) { plate = dark[k]; break; }
        }
        if (!plate) return;
        // Readable pixels with (almost) no vanishing ink need no light backdrop: a selected swatch tile's light state
        // fill around a beige cutout is a page surface (live: persol PDP). Unreadable pixels keep the plate.
        var vr = vanishInkRatio(img);
        if (vr !== null && vr < 0.04) return;
        var prevFl = isFlushingWrites;
        isFlushingWrites = true;
        try {
          platedImgs.add(img);
          if (plate.getAttribute("data-noir-plate") !== "1") plate.setAttribute("data-noir-plate", "1");
          // The plate is the image's backdrop now: no mat/pill of its own on top of it.
          if (img.hasAttribute("data-noir-timg")) img.removeAttribute("data-noir-timg");
          ["data-noir-surface", "data-noir-rel-surface", "data-noir-rel-edge"].forEach(function (n) { if (plate.hasAttribute(n)) plate.removeAttribute(n); });
        } finally { isFlushingWrites = prevFl; }
      }
    });
  }

  // Stage 2: Post-decode 64x32 self-correction (0 CORS re-fetches!)
  function runAsyncImageJob(img, win, themeVars, inRaf, fromPreview) {
    if (!img || !img.isConnected || img.tagName !== "IMG") return;
    if (isQrOrBarcode(img)) {
      var setQr = function () {
        img.removeAttribute("data-noir-timg");
        img.removeAttribute("data-noir-timg-kind");
        img.setAttribute("data-noir-qr", "1");
      };
      runImgWrite(setQr, inRaf);
      return;
    }
    if (img.classList && (img.classList.contains("mwe-math-fallback-image-inline") || img.classList.contains("mwe-math-fallback-image-display"))) {
      applyImgClassification(img, "mono-dark", inRaf);
      return;
    }

    var currentSrc = img.currentSrc || img.getAttribute("src") || "";
    if (!currentSrc) return;
    if (img.complete && (img.naturalWidth || 0) > 0) { try { considerImagePlate(img, win || window); } catch (_) {} }
    if (imageUrlCache.has(currentSrc)) {
      var cKind = imageUrlCache.get(currentSrc);
      if (cKind === "opaque" && img.hasAttribute("data-noir-timg-kind")) {
        runImgWrite(function () {
          img.removeAttribute("data-noir-timg");
          img.removeAttribute("data-noir-timg-kind");
          var sl0 = findSharedMediaSlot(img);
          if (sl0) sl0.removeAttribute("data-noir-timg-slot");
          scheduleLightMatOverlaySync(img.ownerDocument || document, win || window);
        }, true);
      } else {
        applyImgClassification(img, cKind, inRaf);
      }
      return;
    }

    var nw = img.naturalWidth || 0, nh = img.naturalHeight || 0;
    if (!img.complete || nw === 0 || nh === 0) {
      if (!img.__noirImgHooked) {
        img.__noirImgHooked = true;
        img.addEventListener("load", function () {
          if (active) enqueueImageJob(img, win, themeVars, fromPreview);
        }, { once: true, passive: true });
      }
      return;
    }
    if (nw < 8 || nh < 8) return;

    var rect = img.getBoundingClientRect ? img.getBoundingClientRect() : { width: nw, height: nh };
    var w = rect.width || nw, h = rect.height || nh;
    var inChrome = !!(img.closest && img.closest("header, nav, footer, .logo, .brand, [class*='logo' i], [class*='brand' i], [class*='header' i]"));
    var src = currentSrc.toLowerCase();
    var alt = (img.getAttribute("alt") || "").toLowerCase();
    var maybeCutout = isProductCutoutHeuristic(img, win, w, h, src, false);
    var isCompactSwatch = maybeCutout && w <= 150 && h <= 150;
    var effBg = getEffectiveBackground(img.parentElement, win, themeVars ? themeVars.bgRgb : { r: 0, g: 0, b: 0, a: 1 });
    if (!isCompactSwatch && relativeLuminance(effBg) >= 0.35) return;
    var inProdCard = !!(img.closest && img.closest(PRODUCT_CONTAINER_SELECTOR));
    var hasLogoHint = /logo|wordmark|brand|doodle/.test(alt + " " + (img.className || ""));
    if (!inChrome && !hasLogoHint && isBackdropWashCandidate(img, w, h, win, themeVars)) { runWashJob(img, win, themeVars, currentSrc, inRaf); return; }
    var isSmallLogo = inChrome || hasLogoHint || (!maybeCutout && !inProdCard && !isProductPageUrl(win) && !ECOMM_CDN_PATTERN.test(src) && w <= 600 && h <= 160 && w / Math.max(1, h) >= 1.4);
    var isTransparentFormat = /\.(svg|png|webp|avif|gif)(\?|$|#)/i.test(src) || src.indexOf("data:image/") === 0;
    var isPreviewCandidate = !!fromPreview && w >= 24 && h >= 16 && nw <= 1200 && nh <= 1200;
    if (!inChrome && !isSmallLogo && !maybeCutout && !isTransparentFormat && !isPreviewCandidate) return;
    if (!inChrome && !maybeCutout && !isTransparentFormat && !isPreviewCandidate && (w > 600 || h > 240)) return;

    var clearStaleMat = function () {
      if (img.isConnected && img.getAttribute("data-noir-timg-kind") === "product-cutout" && img.getAttribute("data-noir-swatch-cohort") !== "1" && img.getAttribute("data-noir-card-cohort") !== "1") {
        img.removeAttribute("data-noir-timg");
        img.removeAttribute("data-noir-timg-kind");
        var sl = findSharedMediaSlot(img);
        if (sl) sl.removeAttribute("data-noir-timg-slot");
        scheduleLightMatOverlaySync(img.ownerDocument || document, win || window);
      }
    };
    // Decode OFF the main thread first: drawImage() of a not-yet-decoded image decodes it synchronously (measured:
    // nike.com 1184-px lazy tiles, sampleDrawable 1027 ms over 242 calls during a 3 s scroll, max 25 ms per call;
    // ~1 ms once decoded). img.decode() resolves after an async decode; the job is re-queued then.
    var srcOrigin = "";
    try { srcOrigin = new URL(currentSrc, location.href).origin; } catch (_) {}
    if (nw * nh > 65536 && typeof img.decode === "function" && decodedImgSrc.get(img) !== currentSrc && !(srcOrigin && taintedImgOrigins.has(srcOrigin))) {
      if (decodingImgSrc.get(img) !== currentSrc) {
        decodingImgSrc.set(img, currentSrc);
        var decodeSrc = currentSrc;
        img.decode().then(function () {
          if (decodingImgSrc.get(img) === decodeSrc) decodingImgSrc.delete(img);
          decodedImgSrc.set(img, decodeSrc);
          if (active && img.isConnected && (img.currentSrc || img.getAttribute("src") || "") === decodeSrc) enqueueImageJob(img, win, themeVars, fromPreview);
        }, function () {
          if (decodingImgSrc.get(img) === decodeSrc) decodingImgSrc.delete(img);
        });
      }
      return;
    }
    try {
      // An origin whose pixels were unreadable once stays unreadable in this context: skip the drawImage (a full
      // decode+scale) and go straight to the structural fallback.
      if (srcOrigin && taintedImgOrigins.has(srcOrigin)) throw new Error("tainted-origin");
      var kind;
      try { kind = sampleDrawable(img, img.ownerDocument, isSmallLogo, w, h, maybeCutout); }
      catch (se) { if (se && se.name === "SecurityError") { dropTaintedSampler(); if (srcOrigin && srcOrigin !== location.origin && taintedImgOrigins.size < 64) taintedImgOrigins.add(srcOrigin); } throw se; }
      if (kind === "product-cutout" && !maybeCutout && hasTextOverImage(img, win, null)) kind = "opaque";
      cacheImgSet(currentSrc, kind);
      if (kind === "opaque") {
        runImgWrite(clearStaleMat, inRaf);
      } else {
        applyImgClassification(img, kind, inRaf);
      }
    } catch (_) {
      // Cross-origin tainted canvas: ZERO CORS re-fetch. r15: unreadable pixels are no evidence of vanishing ink, so a
      // product image is left as drawn (the old "product context => mat" guess matted every ink-free cutout: persol).
      // Logos on their own light plate are kept legible by the plate model (considerImagePlate), which needs no pixels.
      var fallbackKind = ((inChrome || hasLogoHint) && w <= 600 && h <= 160 && (src.indexOf(".svg") !== -1 || hasLogoHint)) ? "mixed-dark" : "opaque";
      if (fallbackKind === "mixed-dark") {
        // Unreadable pixels: "dark logo" is only a guess. A mark the AUTHOR placed on a dark backdrop is already drawn
        // for dark (live: aesop.com light #FFFEF2 footer icons got a light pill and vanished into it).
        if (!fallbackBackdropPending.has(img)) {
          fallbackBackdropPending.add(img);
          var fbBg = null, fbSrc = currentSrc;
          requestAuthorRead({
            read: function () { if (img.isConnected) fbBg = authorBackdropOf(img, window); },
            apply: function () {
              fallbackBackdropPending.delete(img);
              if (!fbBg || !img.isConnected) return;
              var fk = relativeLuminance(fbBg) < 0.3 ? "opaque" : "mixed-dark";
              cacheImgSet(fbSrc, fk);
              if (fk !== "opaque") applyImgClassification(img, fk, true);
            }
          });
        }
      } else if (fallbackKind !== "opaque") {
        cacheImgSet(currentSrc, fallbackKind);
        applyImgClassification(img, fallbackKind, inRaf);
      } else if (img.getAttribute("data-noir-timg-kind") === "product-cutout") {
        runImgWrite(clearStaleMat, inRaf);           // unknown pixels: no verdict cached (a cohort may still fill it)
      }
    }
  }

  // --- Classifier (C) / Deletion Ledger #1 & #2: 3 Control Archetypes + Peer-Group Differential Gate (AlreadyDistinct) ---
  function hasExactStateClassToken(clsStr) {
    if (!clsStr) return false;
    var tokens = clsStr.trim().split(/\s+/);
    for (var i = 0; i < tokens.length; i++) {
      var tok = tokens[i];
      if (!tok || tok.indexOf(":") !== -1 || tok.indexOf("[") !== -1 || tok.indexOf("]") !== -1) continue;
      if (/^(is-selected|selected|is-active|active|is-checked|checked)$/i.test(tok) || /^[a-z0-9_-]+--(selected|active|checked)$/i.test(tok)) return true;
    }
    return false;
  }

  function getLinkedToggleInput(el, tag) {
    try {
      if (tag === "label" && el.control && (el.control.type === "checkbox" || el.control.type === "radio")) return el.control;
      if (tag === "label" && el.htmlFor && el.ownerDocument) {
        var forCtl = el.ownerDocument.getElementById(el.htmlFor);
        if (forCtl && (forCtl.type === "checkbox" || forCtl.type === "radio")) return forCtl;
      }
      var childCtl = el.querySelector ? el.querySelector('input[type="checkbox"], input[type="radio"]') : null;
      if (childCtl) return childCtl;
      var prev = el.previousElementSibling;
      if (prev && prev.tagName === "INPUT" && (prev.type === "checkbox" || prev.type === "radio")) return prev;
    } catch (_) {}
    return null;
  }

  function isPeerAlreadyDistinct(el, cs, win, themeVars, passCtx) {
    var parent = el.parentElement;
    var elBg = parseColor(cs.backgroundColor) || themeVars.bgRgb;
    var elOk = rgbToOklch(elBg.r, elBg.g, elBg.b);
    var elBdr = parseColor(cs.borderTopColor);
    var elBdrL = (elBdr && elBdr.a >= 0.25 && (parseFloat(cs.borderTopWidth) || 0) >= 0.5 && cs.borderTopStyle !== "none") ? rgbToOklch(elBdr.r, elBdr.g, elBdr.b).L : 0;

    // Compare against unselected peer sibling(s) first; fall back to parent effective background if no siblings exposed
    var peersChecked = 0;
    if (parent && parent.children && parent.children.length > 1) {
      for (var i = 0; i < Math.min(parent.children.length, 16); i++) {
        var sib = parent.children[i];
        if (!sib || sib === el || sib.nodeType !== 1) continue;
        if (sib.tagName !== el.tagName && sib.getAttribute("role") !== el.getAttribute("role")) continue;
        if (sib.hasAttribute("data-noir-selected")) continue;
        var scs = getPassCS(sib, win, passCtx);
        if (!scs || scs.display === "none") continue;
        peersChecked++;
        var pBg = parseColor(scs.backgroundColor) || themeVars.bgRgb;
        var pOk = rgbToOklch(pBg.r, pBg.g, pBg.b);
        var pBdr = parseColor(scs.borderTopColor);
        var pBdrL = (pBdr && pBdr.a >= 0.25 && (parseFloat(scs.borderTopWidth) || 0) >= 0.5 && scs.borderTopStyle !== "none") ? rgbToOklch(pBdr.r, pBdr.g, pBdr.b).L : 0;
        var dL = Math.abs(elOk.L - pOk.L);
        var dC = Math.abs(elOk.C - pOk.C);
        var dLb = Math.abs(elBdrL - pBdrL);
        var isPillShape = (parseFloat(cs.borderTopLeftRadius) || 0) >= 8;
        if (dL >= 0.065 || dC >= 0.04 || (!isPillShape && dLb >= 0.18)) return true;
      }
    }
    if (peersChecked === 0) {
      var parentBg = getEffectiveBackground(parent, win, themeVars.bgRgb, passCtx);
      var parOk = rgbToOklch(parentBg.r, parentBg.g, parentBg.b);
      if (elBg.a >= 0.4 && (Math.abs(elOk.L - parOk.L) >= 0.065 || Math.abs(elOk.C - parOk.C) >= 0.04)) return true;
    }
    return false;
  }

  function classifySelectedControlArchetype(el, tag, clsStr, cs, getRect, win, themeVars, passCtx) {
    var role = (el.getAttribute("role") || "").toLowerCase();
    var isOptionControl = tag === "button" || tag === "label" || role === "button" || role === "option" || role === "tab" || role === "radio" || role === "checkbox" || role === "switch";
    if (!isOptionControl && tag !== "a" && tag !== "li") return null;
    if (el.disabled || el.getAttribute("aria-disabled") === "true") return null;
    if (isSwatchLike(el)) return null;

    var ap = el.getAttribute("aria-pressed"), as = el.getAttribute("aria-selected"), ac = el.getAttribute("aria-checked");
    if (ap === "false" || as === "false" || ac === "false") return null;
    var ds = el.getAttribute("data-selected"), da = el.getAttribute("data-active"), dc = el.getAttribute("data-checked"), dst = el.getAttribute("data-state") || "";
    if (ds === "false" || da === "false" || dc === "false" || /^(unchecked|off|inactive|closed)$/i.test(dst)) return null;

    var ariaSel = ap === "true" || as === "true" || ac === "true" || (isOptionControl && el.getAttribute("aria-current") === "true");
    var dataSel = ds === "true" || da === "true" || dc === "true" || /^(checked|on|selected|active)$/i.test(dst);
    var hasCheckedInput = false;
    if (!ariaSel && !dataSel && (tag === "label" || tag === "li" || isOptionControl)) {
      var linkedCtl = getLinkedToggleInput(el, tag);
      if (linkedCtl) {
        if (!linkedCtl.checked) return null;
        hasCheckedInput = true;
      }
    }
    var rad = parseFloat(cs.borderTopLeftRadius) || 0;
    var classSel = false;
    if (!ariaSel && !dataSel && !hasCheckedInput && hasExactStateClassToken(clsStr)) {
      var hasPillChrome = rad >= 4 || ((parseFloat(cs.borderTopWidth) || 0) >= 0.5 && cs.borderTopStyle !== "none");
      if (isOptionControl && (hasPillChrome || /filter|sort|chip|pill|option|tag|facet|tab/i.test(clsStr))) classSel = true;
    }
    if (!ariaSel && !dataSel && !hasCheckedInput && !classSel) return null;

    var sr = getRect();
    if (!(sr.width >= 24 && sr.width <= 360 && sr.height >= 20 && sr.height <= 68)) return null;

    // Peer-group differential gate (AlreadyDistinct): skip if already distinct in OKLab/OKLCH!
    if (!el.hasAttribute("data-noir-selected") && win && themeVars) {
      if (isPeerAlreadyDistinct(el, cs, win, themeVars, passCtx)) return null;
    }

    // Choose one of 3 archetypes: tab-indicator, nav-row, or pill-chip
    if (role === "tab" || (el.closest && el.closest('[role="tablist"]'))) return "tab-indicator";
    var isExplicitFilterPill = /filter|sort|chip|pill|facet/i.test(clsStr) && rad >= 4;
    var inNavChrome = !!(el.closest && el.closest("nav, aside, [role='navigation'], [role='tree']"));
    if (inNavChrome && !isExplicitFilterPill) return null; // Never override native sidebar nav rows unless explicitly collapsed & non-distinct
    if (!isExplicitFilterPill && rad < 4) return null;
    return "pill-chip";
  }

  // --- Classifier (E) / Deletion Ledger #7: Multi-Color SVG Check & Safe <use>/<symbol> Resolver ---
  function isMultiChromaSvg(svg, win, passCtx) {
    if (typeof window !== "undefined" && typeof window.__noirIsMultiColorSvg === "function" && window.__noirIsMultiColorSvg(svg)) return true;
    try {
      var shapes = svg.querySelectorAll("path, circle, rect, polygon, line, polyline, ellipse, stop");
      var hues = [];
      var lim = Math.min(shapes.length, 48);
      for (var i = 0; i < lim; i++) {
        var cs = getPassCS(shapes[i], win, passCtx);
        var vals = [shapes[i].getAttribute("fill"), shapes[i].getAttribute("stroke"), shapes[i].getAttribute("stop-color"), cs && cs.fill, cs && cs.stroke];
        for (var j = 0; j < vals.length; j++) {
          var v = vals[j];
          if (!v || v === "none" || v === "transparent" || v === "currentColor" || v.indexOf("url(") === 0) continue;
          var c = parseColor(v);
          if (!c || c.a < 0.2) continue;
          var ok = rgbToOklch(c.r, c.g, c.b);
          if (ok.C > 0.05) {
            var dup = false;
            for (var k = 0; k < hues.length; k++) {
              var dh = Math.abs(hues[k] - ok.H);
              if (dh > 180) dh = 360 - dh;
              if (dh < 25) { dup = true; break; }
            }
            if (!dup) {
              hues.push(ok.H);
              if (hues.length >= 2) return true;
            }
          }
        }
      }
    } catch (_) {}
    return false;
  }

  // Paint that vanishes on black: dark achromatic, OR so dark that hue no longer matters (<~1.6:1 against black —
  // stripe.com's navy wordmark rgb(6,27,49) has OKLCH C 0.055, just over the achromatic cut, yet reads 1.2:1).
  // Also low-chroma mid-darks under 3:1 against black (WCAG 1.4.11 graphics): stripe.com's slate customer-logo
  // marquee rgb(66,84,102) reads 2.7:1 on black (7.8:1 on the author's white).
  function isInvisibleDarkPaint(c) {
    if (!c || c.a < 0.2) return false;
    var ok = rgbToOklch(c.r, c.g, c.b), lum = relativeLuminance(c);
    return (ok.L < 0.35 && ok.C < 0.05) || lum < 0.03 || (ok.C < 0.08 && lum < 0.1);
  }
  // A mark that still sits on a LIGHT backdrop after Noir (a card-brand chip, a white logo tile Core left light) keeps
  // its dark paint. Structural, replacing the old class-name exclusion ("payment") that also skipped wordmarks on
  // Core-darkened cards (live: stripe.com/enterprise Alipay / Link / Klarna wordmarks black on black).
  function svgOnLightBackdrop(svg, win, passCtx) {
    try {
      var under = getEffectiveBackground(svg.parentElement || svg, win, { r: 0, g: 0, b: 0, a: 1 }, passCtx);
      return !!under && relativeLuminance(under) > 0.35;
    } catch (_) { return false; }
  }
  // A light shape is a PLATE (the mark already sits on its own light background) only if it covers most of the mark;
  // small light details (shopify's white "S" on the bag, highlights) are not plates.
  function isLightPlateShape(shape, svgRect) {
    try {
      var r = shape.getBoundingClientRect(), sa = (svgRect.width || 0) * (svgRect.height || 0);
      return sa > 0 && (r.width * r.height) >= 0.5 * sa;
    } catch (_) { return true; }
  }
  // r13: a mark drawn on its OWN light plate inside a much wider SVG box (payment badges: black frame + white plate +
  // black "Pay" in a 247x49 viewport whose mark is 73x46). Plate size is judged against the DRAWN extent (union of the
  // painted shapes), and the plate must hold dark ink (a dark shape's centre lies on it) — a big light detail beside
  // a wordmark is not a plate. Lifting that ink put #e8e8e8 on the white plate (live: stripe.com/enterprise Apple Pay
  // badge, near-invisible light "Pay" on white).
  function svgHasOwnLightPlate(shapes, win, passCtx) {
    try {
      var lights = [], darks = [], ext = null;
      for (var i = 0; i < shapes.length && i < 96; i++) {
        var sh = shapes[i];
        if (sh.closest && sh.closest("defs, symbol, mask, clipPath, clippath, pattern, marker")) continue;
        var cs = getPassCS(sh, win, passCtx), fc = cs ? parseColor(cs.fill) : null;
        if (!fc || fc.a < 0.2) continue;
        var r = sh.getBoundingClientRect();
        if (!(r.width > 0 && r.height > 0)) continue;
        ext = ext ? { l: Math.min(ext.l, r.left), t: Math.min(ext.t, r.top), r: Math.max(ext.r, r.right), b: Math.max(ext.b, r.bottom) } : { l: r.left, t: r.top, r: r.right, b: r.bottom };
        var ok = rgbToOklch(fc.r, fc.g, fc.b), tg = sh.tagName ? sh.tagName.toLowerCase() : "";
        if ((tg === "rect" || tg === "path" || tg === "circle" || tg === "ellipse" || tg === "polygon") && ok.L > 0.82 && ok.C < 0.04) lights.push(r);
        else if (isInvisibleDarkPaint(fc)) darks.push(r);
      }
      if (!ext || !lights.length || !darks.length) return false;
      var ea = (ext.r - ext.l) * (ext.b - ext.t);
      for (var k = 0; k < lights.length; k++) {
        var L = lights[k];
        if (L.width * L.height < 0.5 * ea) continue;
        for (var d = 0; d < darks.length; d++) {
          var cx = darks[d].left + darks[d].width / 2, cy = darks[d].top + darks[d].height / 2;
          if (darks[d].width * darks[d].height < L.width * L.height && cx >= L.left && cx <= L.right && cy >= L.top && cy <= L.bottom) return true;
        }
      }
    } catch (_) {}
    return false;
  }
  // A dark shape covering >= 45% of the SVG is a dark badge PLATE (e.g., black rounded square with white glyphs).
  // Lifting a dark plate to #e8e8e8 destroys contrast against its white foreground lettering (white-on-light-gray).
  function isDarkPlateShape(shape, svgRect) {
    try {
      var r = shape.getBoundingClientRect(), sa = (svgRect.width || 0) * (svgRect.height || 0);
      return sa > 0 && (r.width * r.height) >= 0.45 * sa;
    } catch (_) { return false; }
  }
  function logoSizedSvg(svg) {
    var r = svg.getBoundingClientRect ? svg.getBoundingClientRect() : { width: 0, height: 0 };
    var w = r.width || parseFloat(svg.getAttribute("width")) || 0, h = r.height || parseFloat(svg.getAttribute("height")) || 0;
    return w >= 8 && h >= 8 && w <= 460 && h <= 160;
  }
  // Multi-colour brand marks keep their colours, but their near-black ACHROMATIC parts (wordmark lettering beside a
  // coloured icon: shopify.com's black text + green bag in a logo strip) disappear on black. Lift only those shapes —
  // what the brands' own dark-mode logo variants do. Not for illustrations (size/shape caps) or anything on a light plate.
  function liftDarkPartsOfMultiChroma(svg, win, writeQueue, passCtx) {
    if (!logoSizedSvg(svg) || svg.querySelector("image") || svgOnLightBackdrop(svg, win, passCtx)) return;
    var shapes = svg.querySelectorAll("path, circle, rect, polygon, polyline, ellipse, text");
    if (!shapes.length || shapes.length > 60) return;
    if (svgHasOwnLightPlate(shapes, win, passCtx)) return;
    var lift = [], svgRect = svg.getBoundingClientRect(), hasDarkPlate = false, hasLightFg = false;
    for (var i = 0; i < shapes.length; i++) {
      var cs = getPassCS(shapes[i], win, passCtx);
      var fc = cs ? parseColor(cs.fill) : null;
      if (!fc || fc.a < 0.2) continue;
      var ok = rgbToOklch(fc.r, fc.g, fc.b), tg = shapes[i].tagName ? shapes[i].tagName.toLowerCase() : "";
      if ((tg === "rect" || tg === "path") && ok.L > 0.82 && ok.C < 0.04 && isLightPlateShape(shapes[i], svgRect)) return;   // own light plate
      if (ok.L > 0.65) hasLightFg = true;
      if (isInvisibleDarkPaint(fc)) {
        if ((tg === "rect" || tg === "path" || tg === "circle" || tg === "polygon") && isDarkPlateShape(shapes[i], svgRect)) hasDarkPlate = true;
        else lift.push(shapes[i]);
      }
    }
    if (hasDarkPlate && hasLightFg) { writeQueue.push({ el: svg, attrs: { "data-noir-svg-badge": "1" } }); return; }
    for (var k = 0; k < lift.length; k++) writeQueue.push({ el: lift[k], attrs: { "data-noir-svg-lift": "1" } });
  }

  // Giant decorative SVG (watermark wordmark in a coloured masthead): the author drew it a hair darker than its backdrop
  // (<1.6:1, texture not content). Core rewrites external-CSS fills with TEXT polarity, so it comes out light and loud
  // over the nav (live: theverge.com header). Flag only when the author pair was subtle AND Noir made it prominent;
  // monochrome only (<= 2 distinct paints), so illustrations keep their art.
  var watermarkCands = new Set(), watermarkTimer = null, watermarkRuns = 0;
  function queueWatermarkCheck(svg) {
    if (watermarkCands.size < 24) watermarkCands.add(svg);
    if (!watermarkTimer) { watermarkRuns = 0; watermarkTimer = setTimeout(flushWatermarkChecks, 350); }
  }
  function watermarkPaints(svg, win) {
    var out = [], seen = {};
    var shapes = svg.querySelectorAll("path, rect, polygon, circle, ellipse, text");
    for (var i = 0, n = 0; i < shapes.length && n < 12; i++) {
      try { if (shapes[i].closest("defs, symbol, mask, clipPath, clippath, pattern, marker")) continue; } catch (_) {}
      n++;
      var c = parseColor(win.getComputedStyle(shapes[i]).fill);
      if (!c || c.a < 0.3) continue;
      var k = Math.round(c.r / 8) + "," + Math.round(c.g / 8) + "," + Math.round(c.b / 8);
      if (!seen[k]) { seen[k] = 1; out.push(c); }
    }
    return out;
  }
  function authorBackdropOf(el, win) {
    for (var a = el.parentElement, d = 0; a && a.nodeType === 1 && d < 24; a = a.parentElement, d++) {
      var c = parseColor(win.getComputedStyle(a).backgroundColor);
      if (c && c.a >= 0.72) return c;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }
  function flushWatermarkChecks() {
    watermarkTimer = null;
    if (!active || !watermarkCands.size) return;
    var els = [];
    watermarkCands.forEach(function (e) { if (e.isConnected) els.push(e); });
    var cur = [], auth = [];
    for (var i = 0; i < els.length; i++) {
      var p = watermarkPaints(els[i], window);
      cur.push(p.length >= 1 && p.length <= 2 ? { fill: p[0], bg: getEffectiveBackground(els[i].parentElement || els[i], window, { r: 0, g: 0, b: 0, a: 1 }, null) } : null);
    }
    requestAuthorRead({
      read: function () {
        for (var j = 0; j < els.length; j++) {
          if (!cur[j]) { auth.push(null); continue; }
          var ap = watermarkPaints(els[j], window);
          auth.push(ap.length ? { fill: ap[0], bg: authorBackdropOf(els[j], window) } : null);
        }
      },
      apply: function () { applyWatermarkVerdicts(els, cur, auth); }
    });
    // Core rewrites external sheets asynchronously: judge once more after it has had time to land.
    if (++watermarkRuns < 2) watermarkTimer = setTimeout(flushWatermarkChecks, 1500);
    else watermarkCands.clear();
  }
  function applyWatermarkVerdicts(els, cur, auth) {
    if (auth.length !== els.length) return;
    var prevFlush = isFlushingWrites;
    isFlushingWrites = true;
    try {
      for (var k = 0; k < els.length; k++) {
        var want = false;
        if (cur[k] && auth[k] && cur[k].bg) {
          var ac = contrastRatio(auth[k].fill, auth[k].bg), cc = contrastRatio(cur[k].fill, cur[k].bg);
          // Noir must have LIGHTENED the paint itself: a light plate that merely sits on a page that turned dark is not
          // a watermark Core blew up (that would dim an illustration to 16%).
          want = ac < 1.6 && cc >= ac + 0.6 && relativeLuminance(cur[k].fill) >= relativeLuminance(auth[k].fill) + 0.05;
        }
        if (want && els[k].getAttribute("data-noir-svg-watermark") !== "1") els[k].setAttribute("data-noir-svg-watermark", "1");
        else if (!want && els[k].hasAttribute("data-noir-svg-watermark")) els[k].removeAttribute("data-noir-svg-watermark");
      }
    } finally { isFlushingWrites = prevFlush; }
  }

  function readSvgPlan(svg, win, themeVars, writeQueue, passCtx) {
    if (isQrOrBarcode(svg)) { writeQueue.push({ el: svg, attrs: { "data-noir-qr": "1" }, releaseCoreInline: true }); return; }
    if (svg.getAttribute("data-noir-on-light-mat") === "1" || (svg.closest && svg.closest('[data-noir-on-light-mat="1"]'))) return;
    // Multi-chroma brand marks (>= 2 hues with C > 0.05, Δh >= 25°) keep their colours; only near-black parts lift.
    if (isMultiChromaSvg(svg, win, passCtx)) { liftDarkPartsOfMultiChroma(svg, win, writeQueue, passCtx); return; }

    var rect = svg.getBoundingClientRect ? svg.getBoundingClientRect() : { width: 0, height: 0 };
    var w = rect.width || parseFloat(svg.getAttribute("width")) || 0;
    var h = rect.height || parseFloat(svg.getAttribute("height")) || 0;
    var isLogoSized = (w >= 8 && h >= 8 && w <= 600 && h <= 160);
    // Giant decorative header/banner/aria-hidden watermarks styled by external CSS (e.g. The Verge): Core's
    // WNStyleManager rewrites external-CSS fills with text polarity (near-white). Tone them down so nav text
    // in front stays crisp.
    // Judged later against the AUTHOR colours (queueWatermarkCheck): a bright shape alone is no evidence — decorative
    // aria-hidden illustrations are often authored light, and Core's rewrite may not have landed at audit time.
    if (!isLogoSized && w >= 320 && h >= 120 && (svg.getAttribute("aria-hidden") === "true" || !!(svg.closest && svg.closest('header, nav, [role="banner"]')))) {
      queueWatermarkCheck(svg);
      return;
    }
    if (svg.hasAttribute("data-noir-svg-watermark")) writeQueue.push({ el: svg, removeAttrs: ["data-noir-svg-watermark"] });

    // Only rewrite dark inline <style> fills on logo/icon-sized SVGs (never giant decorative background watermarks).
    if (isLogoSized) {
      var svgStyles = svg.querySelectorAll("style");
      for (var stIdx = 0; stIdx < svgStyles.length; stIdx++) {
        var stEl = svgStyles[stIdx], txt = stEl.textContent || "";
        if (txt && !stEl.hasAttribute("data-noir-orig-svg-style") && /(?:fill|stroke)\s*:\s*(?:#0{3,6}|#111|#222|#333|#444|#555|black|rgb\(\s*[0-8]\d?\s*,\s*[0-8]\d?\s*,\s*[0-8]\d?\s*\))/i.test(txt)) {
          writeQueue.push({ el: stEl, svgStyleOrig: txt, svgStyleNew: txt.replace(/(fill|stroke)(\s*:\s*)(?:#0{3,6}|#111|#222|#333|#444|#555|black|rgb\(\s*[0-8]\d?\s*,\s*[0-8]\d?\s*,\s*[0-8]\d?\s*\))/gi, "$1$2#e5e5e5") });
        }
      }
    }

    // Deletion Ledger #7: Resolve <use> -> <symbol>, respect currentColor if L(host.color) >= 0.65
    var hostCs = getPassCS(svg, win, passCtx);
    var hostColor = hostCs ? parseColor(hostCs.color) : null;
    var hostLightEnough = !!(hostColor && hostColor.a >= 0.5 && rgbToOklch(hostColor.r, hostColor.g, hostColor.b).L >= 0.65);

    var uses = svg.querySelectorAll("use");
    for (var u = 0; u < uses.length; u++) {
      var ref = uses[u].getAttribute("href") || uses[u].getAttribute("xlink:href") || "";
      if (ref && ref.charAt(0) === "#" && ref.length > 1) {
        var sym = svg.ownerDocument && svg.ownerDocument.getElementById(ref.slice(1));
        if (sym) {
          if (isMultiChromaSvg(sym, win, passCtx)) return;
          var symShapes = sym.querySelectorAll("path, circle, rect, polygon, line");
          var allDark = symShapes.length > 0 && symShapes.length <= 20;
          var darkFound = 0;
          for (var ss = 0; allDark && ss < symShapes.length; ss++) {
            var rawFill = (symShapes[ss].getAttribute("fill") || "").trim();
            if (!rawFill || rawFill.toLowerCase() === "currentcolor") {
              if (hostLightEnough) { allDark = false; break; }
              var ucs = getPassCS(uses[u], win, passCtx);
              rawFill = (ucs && ucs.fill && ucs.fill !== "none") ? ucs.fill : "";
            }
            if (rawFill && rawFill !== "none") {
              var sfc = parseColor(rawFill);
              if (!sfc || sfc.a < 0.2 || relativeLuminance(sfc) >= DARK_INK_LUMINANCE || rgbToOklch(sfc.r, sfc.g, sfc.b).C > 0.05) allDark = false;
              else darkFound++;
            }
          }
          if (allDark && darkFound > 0) { writeQueue.push({ el: svg, attrs: { "data-noir-svg-icon": "1" } }); return; }
        }
      }
    }

    var stops = svg.querySelectorAll("linearGradient stop, radialGradient stop");
    for (var s = 0; s < stops.length; s++) {
      var sc = stops[s].getAttribute("stop-color");
      if (sc) {
        var parsedStop = parseColor(sc);
        if (parsedStop && relativeLuminance(parsedStop) > 0.85 && rgbToOklch(parsedStop.r, parsedStop.g, parsedStop.b).C < 0.04) {
          writeQueue.push({ el: stops[s], attrs: { "stop-color": themeVars.bg } });
        }
      }
    }
    if (svg.getAttribute("data-noir-svg-icon") || svg.querySelector("image")) return;
    if (!isLogoSized) return;

    // Shapes inside templates (<defs>/<symbol>/<mask>/...) are never painted directly and compute the default black
    // fill; counting them made currentColor glyph sprites (MathJax: <defs><path/></defs><use/>) read as "all dark".
    var shapes = Array.prototype.filter.call(svg.querySelectorAll("path, circle, rect, polygon, line, polyline, ellipse, text"), function (sh) {
      try { return !sh.closest("defs, symbol, mask, clipPath, clippath, pattern, marker"); } catch (_) { return true; }
    });
    if (!shapes.length || shapes.length > 96) return;
    if (svgOnLightBackdrop(svg, win, passCtx)) return;
    if (svgHasOwnLightPlate(shapes, win, passCtx)) return;

    var checked = 0, darkLowSat = 0, hasLightBackdropShape = false, hasDarkPlateShape = false, hasLightForeground = false;
    for (var i = 0; i < shapes.length; i++) {
      var cs = getPassCS(shapes[i], win, passCtx);
      if (!cs) continue;
      var shTag = shapes[i].tagName ? shapes[i].tagName.toLowerCase() : "";
      var colors = [cs.fill, cs.stroke];
      for (var j = 0; j < colors.length; j++) {
        if (!colors[j] || colors[j] === "none" || colors[j].indexOf("url(") === 0) continue;
        var c = parseColor(colors[j]);
        if (!c || c.a < 0.2) continue;
        checked++;
        var ok = rgbToOklch(c.r, c.g, c.b);
        if (j === 0 && (shTag === "rect" || shTag === "path") && ok.L > 0.82 && ok.C < 0.04 && isLightPlateShape(shapes[i], rect)) hasLightBackdropShape = true;
        if (ok.L > 0.65) hasLightForeground = true;
        if (isInvisibleDarkPaint(c)) {
          darkLowSat++;
          if (j === 0 && (shTag === "rect" || shTag === "path" || shTag === "circle" || shTag === "polygon") && isDarkPlateShape(shapes[i], rect)) hasDarkPlateShape = true;
        }
      }
    }
    if (hasLightBackdropShape) return;
    // Dark-plate badge with light/white foreground glyphs (e.g. URBN / Le Monde): keep dark plate + white glyphs
    // intact with a subtle edge halo instead of lifting the plate to #e8e8e8 (white-on-light-gray).
    if (hasDarkPlateShape && hasLightForeground) {
      writeQueue.push({ el: svg, attrs: { "data-noir-svg-badge": "1" } });
      return;
    }
    if (checked > 0 && darkLowSat === checked) {
      writeQueue.push({ el: svg, attrs: { "data-noir-svg-icon": "1" } });
    } else if (darkLowSat > 0) {
      for (var k = 0; k < shapes.length; k++) {
        var scs = getPassCS(shapes[k], win, passCtx);
        if (!scs) continue;
        if (isDarkPlateShape(shapes[k], rect)) continue;
        // Attribute + stylesheet rule (not an inline fill): teardown strips data-noir-* so nothing outlives Noir.
        if (isInvisibleDarkPaint(parseColor(scs.fill))) writeQueue.push({ el: shapes[k], attrs: { "data-noir-svg-lift": "1" } });
      }
    }
  }

  // --- Phase A (READ-ONLY): Inspect element and push mutations into writeQueue (ZERO DOM writes!) ---
  function computeNodeAuditSig(el, tag, clsStr) {
    var imgSrcSig = tag === "img" ? ("|" + (el.currentSrc || el.getAttribute("src") || el.getAttribute("data-src") || "")) : "";
    var checkedSig = "";
    if (tag === "label" || tag === "li" || tag === "button") {
      var ctl = getLinkedToggleInput(el, tag);
      if (ctl) checkedSig = ctl.checked ? "1" : "0";
    }
    var stateSig = (tag === "button" || tag === "label" || tag === "a" || tag === "li" || el.hasAttribute("role"))
      ? ("|" + (el.getAttribute("aria-pressed") || "") + (el.getAttribute("aria-selected") || "") + (el.getAttribute("aria-checked") || "") + (el.getAttribute("aria-current") || "") + (el.getAttribute("data-selected") || "") + (el.getAttribute("data-active") || "") + (el.getAttribute("data-checked") || "") + (el.getAttribute("data-state") || "") + checkedSig)
      : "";
    return lastThemeKey + "|" + clsStr + "|" + (el.getAttribute("style") || "") + imgSrcSig + stateSig;
  }

  // --- CSS background-image cutouts: the 7 transparent-image modes for `background-image` products ---
  // Core inverts any non-saturated, non-white background image (photo-negativing dark product shots). Its
  // inverted value is an SVG data URL that EMBEDS the original as a data URL, so we can classify the original
  // locally (same 64x32 sampler as <img>; data:/same-origin only — never a CORS re-fetch; cross-origin plain
  // URLs fall back to a structural heuristic) and either keep Core's inversion (smart -> mono-dark logos) or
  // restore the original under the user's mode (mat painted BENEATH the image / halo / original).
  var BG_CUTOUT_MIN_PX = 80;
  var BG_MAX_URLS = 64;
  var bgKindByUrl = new Map();      // url -> kind string | null (not a cutout / unknown)
  var bgWaiters = new Map();        // url -> [elements] while the image decodes
  var bgOrigByEl = new WeakMap();   // element -> original image URL we pin (see applyBgCutoutKind)
  var bgSampledUrls = new Set();    // URLs whose pixels we classified ourselves
  function firstBackgroundUrl(bgImg) {
    if (!bgImg || bgImg.indexOf("url(") === -1) return null;
    if (bgImg.indexOf("gradient(") !== -1 || bgImg.split("url(").length > 2) return null; // layered backgrounds: not a plain cutout
    var m = /url\(\s*(["']?)(.*?)\1\s*\)/i.exec(bgImg);
    return m ? m[2] : null;
  }
  var coreOrigCache = new Map();
  // Original image URL embedded in Core's inverted background (null when `url` is not Core's inversion).
  function coreOriginalFromInverted(url) {
    if (url.indexOf("data:image/svg+xml;base64,") !== 0 || url.length > 6000000) return null;
    if (coreOrigCache.has(url)) return coreOrigCache.get(url);
    var orig = null;
    try {
      var head = atob(url.slice(26, 26 + 1600));
      if (head.indexOf("noir-inverted-image-filter") !== -1) {
        var m = /xlink:href="([^"]+)"/.exec(atob(url.slice(26)));
        orig = m ? m[1] : null;
      }
    } catch (_) { orig = null; }
    if (coreOrigCache.size < BG_MAX_URLS) coreOrigCache.set(url, orig);
    return orig;
  }
  function isCoreInvertedBackground(url) {
    if (url.indexOf("data:image/svg+xml;base64,") !== 0) return false;
    try { return atob(url.slice(26, 26 + 1600)).indexOf("noir-inverted-image-filter") !== -1; } catch (_) { return false; }
  }
  function isSameOriginOrDataUrl(url) {
    if (/^data:image\//i.test(url)) return true;
    try { return new URL(url, location.href).origin === location.origin; } catch (_) { return false; }
  }
  function looksAlphaCapable(url) {
    return /^data:image\/(png|webp|gif|avif|svg)/i.test(url) || /\.(png|webp|gif|avif|svg)(?:[?#]|$)/i.test(url);
  }
  // Apply the active mode to a classified background. `bgOrigByEl` holds the ORIGINAL image URL once we own the
  // element (pixel-sampled, or a structurally identified product): it is pinned with !important so Core's
  // asynchronous inversion can never land on top of our treatment (no double inversion, no photo negatives).
  function applyBgCutoutKind(el, kind) {
    var attr = kind ? resolveTimgAttr(getActiveTransparentMode(), kind) : null;
    var pin = bgOrigByEl.get(el) || null;
    if (pin && el.style) {
      var v = 'url("' + pin.replace(/"/g, "%22") + '")';
      if ((el.style.getPropertyValue ? el.style.getPropertyValue("--noir-enh-bg-orig") : "") !== v) el.style.setProperty("--noir-enh-bg-orig", v);
      if (el.getAttribute("data-noir-timg-bg-restore") !== "1") el.setAttribute("data-noir-timg-bg-restore", "1");
    }
    if (attr) {
      if (el.getAttribute("data-noir-timg-bg") !== attr) el.setAttribute("data-noir-timg-bg", attr);
    } else if (el.hasAttribute("data-noir-timg-bg")) el.removeAttribute("data-noir-timg-bg");
    if (kind) { if (el.getAttribute("data-noir-timg-bg-kind") !== kind) el.setAttribute("data-noir-timg-bg-kind", kind); }
    else if (el.hasAttribute("data-noir-timg-bg-kind")) el.removeAttribute("data-noir-timg-bg-kind");
  }
  function flushBgWaiters(url, kind) {
    var els = bgWaiters.get(url) || [];
    bgWaiters.delete(url);
    nextFrame(function () {
      if (!active || textFloorOnly) return;
      var prev = isFlushingWrites; isFlushingWrites = true;
      var touchedMat = false;
      try {
        for (var i = 0; i < els.length; i++) {
          if (!els[i].isConnected) continue;
          applyBgCutoutKind(els[i], kind);
          if (els[i].hasAttribute("data-noir-timg-bg")) touchedMat = true;
        }
      } finally { isFlushingWrites = prev; }
      if (touchedMat) scheduleLightMatOverlaySync(document, window);
    });
  }
  // Returns true when `el` is a background-image cutout candidate (handled here; skip surface classifiers).
  // A fixed/sticky header is made opaque only while it actually SHOWS something: collapsed / not-yet-stuck bars keep
  // their content translated out of their own clipped box (live: apple.com local nav at the top of the page — an
  // empty transparent sticky bar that Noir painted black over the promo ribbon beneath it).
  // A thin near-black mark (scroll thumb, indicator bar: black at ~50% opacity reads as grey on a light page) sitting on
  // a surface Noir made dark vanishes — black on black (live: nike.com filter-sidebar scroll thumb). Thin = <= 16 px
  // across and >= 24 px long; dark themes only.
  function isDarkMarkOnDark(fill, opacity, el, win, themeVars, passCtx, getRect) {
    // Opacity is ignored on purpose: such thumbs fade in on hover/scroll (opacity 0 -> .5), and must be ready then.
    if (themeVars.isLightTheme || !fill || fill.a < 0.5 || relativeLuminance(fill) > 0.03) return false;
    var r = getRect();
    if (!r || Math.min(r.width, r.height) > 16 || Math.max(r.width, r.height) < 24 || Math.min(r.width, r.height) < 1) return false;
    // r12: a thumb is a fraction of its track. A strip spanning (nearly) the whole viewport along its long axis, or one
    // with its own border, is a rail/handle EDGE — a surface Core rightly darkened (live: old.reddit collapsed listing
    // chooser .grippy, author #f0f0f0 + 1px border, was repainted as a full-height grey 140 bar).
    var vertical = r.height >= r.width, span = vertical ? (win.innerHeight || 0) : (win.innerWidth || 0);
    if (span && Math.max(r.width, r.height) >= span * 0.8) return false;
    var mcs = getPassCS(el, win, passCtx);
    if (mcs && ["Top", "Right", "Bottom", "Left"].some(function (sd) { return (parseFloat(mcs["border" + sd + "Width"]) || 0) >= 1 && mcs["border" + sd + "Style"] !== "none"; })) return false;
    var under = getEffectiveBackground(el.parentElement || el, win, themeVars.bgRgb, passCtx);
    return !!under && relativeLuminance(under) < 0.06;
  }

  // r10 helpers for small text-free controls (planSmallControlMarks).
  function pxOrPct(v, basis) {
    v = String(v || "").trim();
    if (v.indexOf("%") !== -1) return (parseFloat(v) || 0) / 100 * basis;
    return parseFloat(v) || 0;
  }
  // A masked glyph: the pseudo paints its background-color through a url() mask (chevrons, arrows, bookmarks).
  function isMaskedGlyph(pcs) {
    if (!pcs || !pcs.content || pcs.content === "none") return false;
    var mk = String(pcs.webkitMaskImage || pcs.maskImage || "");
    if (mk.indexOf("url(") === -1) return false;
    return (parseFloat(pcs.width) || 0) <= 48 && (parseFloat(pcs.height) || 0) <= 48;
  }
  // An indicator dot painted by `pcs` (element or pseudo): small, round, flat colour, no glyph/image.
  // allowBar: also accept the elongated ACTIVE member of a dot group (r11, live: a 48x8 "current" pill among 8x8 dots,
  // with its progress fill as a child pseudo) — only ever counted inside a group that has >= 2 real dots.
  function dotPaint(pcs, isSelf, selfRect, allowBar) {
    if (!pcs) return null;
    if (!isSelf && (!pcs.content || pcs.content === "none")) return null;
    if (String(pcs.webkitMaskImage || pcs.maskImage || "none") !== "none") return null;
    if (String(pcs.backgroundImage || "none") !== "none") return null;
    var w = isSelf ? selfRect.width : (parseFloat(pcs.width) || 0), h = isSelf ? selfRect.height : (parseFloat(pcs.height) || 0);
    var lo = Math.min(w, h), hi = Math.max(w, h);
    var bar = false;
    // r12: thin square dashes (30x3 pagination segments: aesop.com) are bars too — a bar's ends may be square, and a
    // bar thinner than 4 px qualifies only as a bar (never as a dot). Bars only count in bar/dot groups (see caller).
    if (lo < 2 || lo > 32 || (lo < 4 && hi < lo * 3)) return null;
    if (hi > 32 || hi > lo * 3.2) {
      if (!allowBar || lo > 12 || hi > 64 || hi > Math.max(lo * 8, 40)) return null;
      bar = true;
    }
    if (!bar && pxOrPct(pcs.borderTopLeftRadius, lo) < lo * 0.4) return null;
    // Borders = a control box (custom radio/checkbox), not a dot; colourful paint = a legend/status swatch.
    if ((parseFloat(pcs.borderTopWidth) || 0) >= 1 && pcs.borderTopStyle !== "none") return null;
    var c = parseColor(pcs.backgroundColor);
    if (!c || c.a <= 0.02) return null;
    if (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 48) return null;
    var op = parseFloat(pcs.opacity); if (isNaN(op)) op = 1;
    if (c.a * op <= 0.02) return null;               // r12: a fully faded layer (idle progress fill) is no mark
    return { c: c, a: c.a * op, bar: bar };
  }
  // r11: an element whose only children are visually hidden labels (.sr-only spans, 1x1 clipped boxes): its own
  // paint IS the mark (live: <a class=dot><span class=visually-hidden>Item 2</span></a> pagination).
  // r12: an absolutely positioned, text-free fill INSIDE the mark's own box is part of the mark (live: squarespace.com
  // pagination dots each hold a progress-fill child at opacity 0 — it blocked the self-painted path entirely).
  function childrenAllHidden(el) {
    var kids = el.children;
    if (!kids || !kids.length) return true;
    if (kids.length > 3) return false;
    var er = null;
    for (var i = 0; i < kids.length; i++) {
      var k = kids[i], kt = k.tagName ? k.tagName.toLowerCase() : "";
      if (kt === "svg" || kt === "img" || kt === "picture" || kt === "canvas" || kt === "video") return false;
      var kr = k.getBoundingClientRect ? k.getBoundingClientRect() : null;
      if (!kr || (kr.width <= 2 && kr.height <= 2)) continue;
      if (k.childElementCount || (k.textContent && k.textContent.trim())) return false;
      if (!er) er = el.getBoundingClientRect();
      if (kr.left < er.left - 1 || kr.top < er.top - 1 || kr.right > er.right + 1 || kr.bottom > er.bottom + 1) return false;
      var kcs = null;
      try { kcs = window.getComputedStyle(k); } catch (_) {}
      if (!kcs || kcs.position !== "absolute") return false;
    }
    return true;
  }
  // r11: Core's own paint of a masked pseudo glyph, measured while UNTAGGED (our tag repaints it), keyed by the state it
  // was measured under. A tagged glyph is re-judged from this memo + the live backdrop/ink, neither of which our tag
  // changes -> re-evaluation can never ping-pong. A state change (class/style/aria, parent class) invalidates the memo;
  // the tag is then KEPT until one batched enhance-sheet-off read refreshes Core's paint (no flash of Core's ink).
  var glyphCorePaint = new WeakMap(), glyphReadPending = new WeakSet(), glyphReadQueue = [];
  function glyphStateKey(el) {
    var tag = el.tagName ? el.tagName.toLowerCase() : "";
    var p = el.parentElement;
    return computeNodeAuditSig(el, tag, typeof el.className === "string" ? el.className : "") + "^" + (p && typeof p.className === "string" ? p.className : "");
  }
  function queueGlyphCoreRead(el) {
    if (glyphReadPending.has(el)) return;
    glyphReadPending.add(el);
    glyphReadQueue.push(el);
    if (glyphReadQueue.length !== 1) return;
    var els = null;
    requestAuthorRead({
      enhanceOnly: true,
      roots: function () { var rs = []; for (var i = 0; i < glyphReadQueue.length; i++) { var rn = glyphReadQueue[i].getRootNode ? glyphReadQueue[i].getRootNode() : document; if (rs.indexOf(rn) === -1) rs.push(rn); } return rs; },
      read: function () {
        els = glyphReadQueue.splice(0);
        for (var i = 0; i < els.length; i++) {
          var e = els[i];
          glyphReadPending.delete(e);
          if (!e.isConnected) continue;
          var rec = glyphCorePaint.get(e) || {}, key = glyphStateKey(e);
          // r13: with our sheet off, a glyph whose paint has a background-color transition STARTS a transition back to
          // Core's paint; the computed value is then the start (our tagged colour), so read the transition's target.
          var pb = parseColor(pseudoPaintTarget(e, "before", window.getComputedStyle(e, "::before"))), pa = parseColor(pseudoPaintTarget(e, "after", window.getComputedStyle(e, "::after")));
          rec.before = { c: pb, key: key }; rec.after = { c: pa, key: key };
          glyphCorePaint.set(e, rec);
        }
      },
      apply: function () {
        if (!els || !active) return;
        for (var i = 0; i < els.length; i++) if (els[i].isConnected) { nodeAuditSig.delete(els[i]); dirtyAttrNodes.add(els[i]); }
        scheduleRepair(false);
      }
    });
  }
  // r11: a light mat stopped owning these controls: drop the glyph tags it set (they pinned currentColor = the mat's
  // #111) and re-plan the elements so planSmallControlMarks judges them against their new backdrop.
  function releaseMatGlyphs(ov) {
    var nodes = [ov], n = 0;
    if (ov.querySelectorAll) { var d = ov.querySelectorAll("[data-noir-glyph-before], [data-noir-glyph-after]"); for (var i = 0; i < d.length && i < 64; i++) nodes.push(d[i]); }
    for (var k = 0; k < nodes.length; k++) {
      var nd = nodes[k];
      if (!nd || nd.nodeType !== 1) continue;
      if (nd.closest && nd.closest('[data-noir-on-light-mat="1"]')) continue;   // still owned by a kept mat overlay (call after removal)
      var had = false;
      if (nd.hasAttribute("data-noir-glyph-before")) { nd.removeAttribute("data-noir-glyph-before"); had = true; }
      if (nd.hasAttribute("data-noir-glyph-after")) { nd.removeAttribute("data-noir-glyph-after"); had = true; }
      if (had) { glyphCorePaint.delete(nd); nodeAuditSig.delete(nd); dirtyAttrNodes.add(nd); n++; }
    }
    return n;
  }
  function dotContrasts(p, under) {
    var cur = contrastRatio(blendOver(p.c, p.a, under), under);
    var inv = contrastRatio(blendOver({ r: 255 - p.c.r, g: 255 - p.c.g, b: 255 - p.c.b, a: 1 }, p.a, under), under);
    return { cur: cur, inv: inv };
  }
  // r13: a pseudo's paint is often TRANSITIONED (button hovers, slide activation: aesop.com CTA arrows, 0.25 s): a live
  // read mid-transition returns an in-between colour and the verdict latched on it. Use a running transition's target.
  function pseudoPaintTarget(el, side, pcs) {
    var v = pcs.backgroundColor;
    try {
      if (!/[1-9]/.test(String(pcs.transitionDuration || "")) || !/background|all/.test(String(pcs.transitionProperty || "")) || typeof el.getAnimations !== "function") return v;
      var as = el.getAnimations({ subtree: true });
      for (var i = 0; i < as.length && i < 24; i++) {
        var an = as[i], ef = an.effect;
        if (!ef || ef.pseudoElement !== "::" + side || an.playState !== "running") continue;
        if (an.transitionProperty && an.transitionProperty !== "background-color") continue;
        var kf = ef.getKeyframes ? ef.getKeyframes() : [], last = kf.length ? kf[kf.length - 1] : null;
        var bc = last && (last.backgroundColor || last["background-color"]);
        if (bc) return bc;
      }
    } catch (_) {}
    return v;
  }
  // r13: labelled controls whose glyph was judged untagged are watched (bounded): their paint can change with an
  // ANCESTOR's state (carousel slide activation), and ancestor class changes are deliberately not collected. Each
  // repair pass re-reads only their pseudo paints and re-plans the ones whose paint changed.
  var labelGlyphWatch = new Map();
  function labelGlyphPaintKey(el) {
    var w = (el.ownerDocument && el.ownerDocument.defaultView) || window;
    return pseudoPaintTarget(el, "before", w.getComputedStyle(el, "::before")) + "|" + pseudoPaintTarget(el, "after", w.getComputedStyle(el, "::after"));
  }
  var labelGlyphDrainTimer = null;
  function scheduleLabelGlyphDrain() {
    if (labelGlyphDrainTimer) return;
    labelGlyphDrainTimer = setTimeout(function () { labelGlyphDrainTimer = null; if (active && drainLabelGlyphWatch()) scheduleRepair(false); }, 300);
  }
  // The trigger is the glyph's own paint transition (a pseudo background-color transition fires transitionrun on its
  // host), not ancestor mutations: one capture listener, filtered to the watched set, added on first use.
  var labelGlyphTransHooked = false;
  function onLabelGlyphTransition(e) {
    if (!active || !labelGlyphWatch.size) return;
    var t = e.target;
    if (t && labelGlyphWatch.has(t) && e.pseudoElement && /background/.test(e.propertyName || "")) scheduleLabelGlyphDrain();
  }
  function hookLabelGlyphTransitions() {
    if (labelGlyphTransHooked) return;
    labelGlyphTransHooked = true;
    try { document.addEventListener("transitionrun", onLabelGlyphTransition, { capture: true, passive: true }); } catch (_) {}
  }
  function drainLabelGlyphWatch() {
    if (!labelGlyphWatch.size) return 0;
    var n = 0, snap = Array.from(labelGlyphWatch.keys());
    for (var i = 0; i < snap.length; i++) {
      var el = snap[i];
      if (!el.isConnected) { labelGlyphWatch.delete(el); continue; }
      if (labelGlyphPaintKey(el) !== labelGlyphWatch.get(el)) { labelGlyphWatch.delete(el); nodeAuditSig.delete(el); dirtyAttrNodes.add(el); n++; }
    }
    return n;
  }
  // Core's paint of a masked pseudo glyph (r11 memo, shared by every glyph planner): untagged -> measured live and
  // memoised under the state key; tagged -> the memo for this state; else undefined (memo refresh queued, keep the tag).
  function coreGlyphPaint(el, side, pcs, tagged, gKey) {
    var memo = glyphCorePaint.get(el), mrec = memo && memo[side];
    if (!tagged) {
      var paint = parseColor(pseudoPaintTarget(el, side, pcs));
      if (!memo) { memo = {}; glyphCorePaint.set(el, memo); }
      memo[side] = { c: paint, key: gKey };
      return paint;
    }
    if (mrec && mrec.key === gKey) return mrec.c;
    queueGlyphCoreRead(el);
    return undefined;
  }
  // A pseudo-element showing a small url() image (sprite arrows/icons), not a mask.
  function isSpritePseudoGlyph(pcs) {
    if (!pcs || !pcs.content || pcs.content === "none") return false;
    if (String(pcs.webkitMaskImage || pcs.maskImage || "").indexOf("url(") !== -1) return false;
    if (String(pcs.backgroundImage || "").indexOf("url(") === -1) return false;
    var w = parseFloat(pcs.width) || 0, h = parseFloat(pcs.height) || 0;
    return w >= 4 && h >= 4 && w <= 48 && h <= 48;
  }
  // r13: "lift" when the glyph's backdrop is dark now and was LIGHT for the author (its art was drawn for light);
  // undefined while the author read is pending. Tag-independent inputs (the lift is a filter: backdrop unchanged).
  function spriteGlyphVerdict(el, backdropFn) {
    var B = backdropFn();
    if (!B || relativeLuminance(B) >= 0.2) return null;
    var ar = glyphAuthorFor(el, glyphStateKey(el), null);
    if (!ar) return undefined;
    return ar.hostL > 0.5 ? "lift" : null;
  }
  // r13: AUTHOR values for glyph planning (one batched all-Noir-sheets-off read, memoised per state key like the Core
  // memo): each pseudo's author paint, plus the author luminance of the surface the glyph sits on (own opaque fill,
  // else the first opaque ancestor). The author paint is pinned in --noir-enh-glyph-au-<side> for the "au" verdict.
  var glyphAuthorPaint = new WeakMap(), glyphAuthorPending = new WeakSet(), glyphAuthorQueue = [], glyphAuthorSigCache = new Map();
  // Repeated cards share one author read (structural signature, as for author text colours): each read is an
  // all-sheets toggle, and every toggle pushes the broker's back-off for the NON-urgent mat-frame reads (measured:
  // persol grid rows scrolled in by a 900 px jump caught before their frame in 1 of 3 loads).
  function glyphAuthorFor(el, gKey, props) {
    var rec = glyphAuthorPaint.get(el);
    if (rec && rec.key === gKey) return rec;
    var sg = authorColourSig(el), hit = sg !== null ? glyphAuthorSigCache.get(sg) : undefined;
    if (!hit) { queueGlyphAuthorRead(el); return null; }
    rec = { key: gKey, before: hit.before, after: hit.after, hostL: hit.hostL };
    glyphAuthorPaint.set(el, rec);
    if (props) {
      var sides = ["before", "after"];
      for (var k = 0; k < sides.length; k++) {
        var c = parseColor(rec[sides[k]]), pn = "--noir-enh-glyph-au-" + sides[k];
        if (c && c.a >= 0.3 && el.style && el.style.getPropertyValue(pn) !== rec[sides[k]]) props[pn] = rec[sides[k]];
      }
    }
    return rec;
  }
  function queueGlyphAuthorRead(el) {
    if (glyphAuthorPending.has(el) || glyphAuthorQueue.length >= 200) return;
    glyphAuthorPending.add(el);
    glyphAuthorQueue.push(el);
    if (glyphAuthorQueue.length !== 1) return;
    var els = null, recs = [];
    requestAuthorRead({
      read: function () {
        els = glyphAuthorQueue.splice(0);
        for (var i = 0; i < els.length; i++) {
          var e = els[i];
          glyphAuthorPending.delete(e);
          if (!e.isConnected) { recs.push(null); continue; }
          var w = (e.ownerDocument && e.ownerDocument.defaultView) || window;
          var own = parseColor(w.getComputedStyle(e).backgroundColor);
          var host = own && own.a >= 0.72 ? own : authorBackdropOf(e, w);
          recs.push({ key: glyphStateKey(e), before: w.getComputedStyle(e, "::before").backgroundColor, after: w.getComputedStyle(e, "::after").backgroundColor, hostL: relativeLuminance(host) });
        }
      },
      apply: function () {
        if (!els || !active) return;
        var prevFlush = isFlushingWrites;
        isFlushingWrites = true;
        try {
          for (var i = 0; i < els.length; i++) {
            var e = els[i], rc = recs[i];
            if (!rc || !e.isConnected) continue;
            glyphAuthorPaint.set(e, rc);
            var sg0 = authorColourSig(e);
            if (sg0 !== null && glyphAuthorSigCache.size < 500) glyphAuthorSigCache.set(sg0, { before: rc.before, after: rc.after, hostL: rc.hostL });
            var sides = ["before", "after"];
            for (var k = 0; k < sides.length; k++) {
              var c = parseColor(rc[sides[k]]), pn = "--noir-enh-glyph-au-" + sides[k];
              if (c && c.a >= 0.3) { if (e.style.getPropertyValue(pn) !== rc[sides[k]]) e.style.setProperty(pn, rc[sides[k]]); }
            }
            nodeAuditSig.delete(e); dirtyAttrNodes.add(e);
          }
        } finally { isFlushingWrites = prevFlush; }
        scheduleRepair(false);
      }
    }, true);
  }
  // r13: masked glyphs of LABELLED controls (a / button / summary with a short visible label: "Search" magnifier,
  // "Discover gifts" arrow). Core paints the mask's background with background polarity (dark) while the label stays
  // light, so the glyph vanishes on a dark backdrop or over a dark photo (live: aesop.com header search + hero CTA
  // arrow over the hero photo). The glyph belongs to its label: "fg" (currentColor) when the polarities differ and the
  // paint fails 3:1 on its backdrop, or the control sits over raster media. Over media, a visible border the author drew
  // in the label's polarity follows the label too (data-noir-edge-fg: border-color currentColor).
  function planLabelGlyphs(el, cs, win, themeVars, passCtx, r, attrs, removeAttrs) {
    var wrote = false, pcsB = null, pcsA = null;
    try { pcsB = win.getComputedStyle(el, "::before"); pcsA = win.getComputedStyle(el, "::after"); } catch (_) { return false; }
    var fg = parseColor(cs.color), own = parseColor(cs.backgroundColor), ownBg = own && own.a >= 0.5 ? own : null;
    var gKey = null, raster = null, B = null;
    function overMedia() { if (raster === null) raster = !ownBg && !!rasterBehind(el, r.left + Math.min(r.width / 2, 24), r.top + r.height / 2, win, passCtx); return raster; }
    var pairs = [["before", pcsB], ["after", pcsA]];
    for (var i = 0; i < pairs.length; i++) {
      var side = pairs[i][0], an = "data-noir-glyph-" + side, pcs = pairs[i][1], tagged = el.getAttribute(an);
      if (tagged && tagged !== "fg") continue;                 // another planner owns it (light mats)
      if (!isMaskedGlyph(pcs) || !fg || fg.a < 0.5) { if (tagged) { removeAttrs.push(an); wrote = true; } continue; }
      if (gKey === null) gKey = glyphStateKey(el);
      var paint = coreGlyphPaint(el, side, pcs, tagged, gKey);
      if (paint === undefined) continue;
      var want = false;
      if (paint && paint.a >= 0.3 && (relativeLuminance(paint) < 0.18) !== (relativeLuminance(fg) < 0.18)) {
        if (!B) B = ownBg || getEffectiveBackground(el.parentElement || el, win, themeVars.bgRgb, passCtx);
        want = (contrastRatio(blendOver(paint, paint.a, B), B) < 3 && contrastRatio(fg, B) >= 3) || overMedia();
      }
      if (want) { if (tagged !== "fg") { attrs[an] = "fg"; wrote = true; } }
      else {
        // Untagged (or untagged now): watch it — its paint can still change with state we don't observe.
        if (tagged) { removeAttrs.push(an); wrote = true; }
        if (labelGlyphWatch.size < 120 || labelGlyphWatch.has(el)) { labelGlyphWatch.set(el, labelGlyphPaintKey(el)); hookLabelGlyphTransitions(); }
      }
    }
    var bw = parseFloat(cs.borderTopWidth) || 0, edgeTagged = el.hasAttribute("data-noir-edge-fg");
    var bc = bw >= 0.5 && bw <= 3 && cs.borderTopStyle !== "none" ? parseColor(cs.borderTopColor) : null;
    // Tagged: the tag repaints the border, so only the (tag-independent) raster verdict decides — no ping-pong.
    var edgeWant = edgeTagged ? (!!bc && overMedia()) : (!!bc && bc.a >= 0.2 && !!fg && fg.a >= 0.5 && (relativeLuminance(bc) < 0.18) !== (relativeLuminance(fg) < 0.18) && overMedia());
    if (edgeWant && !edgeTagged) { attrs["data-noir-edge-fg"] = "1"; wrote = true; }
    else if (!edgeWant && edgeTagged) { removeAttrs.push("data-noir-edge-fg"); wrote = true; }
    return wrote;
  }
  function planSmallControlMarks(el, cs, bg, win, themeVars, passCtx, r, attrs, removeAttrs, props) {
    var wrote = false;
    var onMat = !!(el.closest && el.closest('[data-noir-on-light-mat="1"]'));
    var ownBg = bg && bg.a >= 0.5 ? bg : null;
    var under = null, parentUnder = null;
    function backdrop() { return under || (under = ownBg || getEffectiveBackground(el.parentElement || el, win, themeVars.bgRgb, passCtx)); }
    function backdropBeneath() { return parentUnder || (parentUnder = getEffectiveBackground(el.parentElement || el, win, themeVars.bgRgb, passCtx)); }
    var pcsB = null, pcsA = null;
    try { pcsB = win.getComputedStyle(el, "::before"); pcsA = win.getComputedStyle(el, "::after"); } catch (_) {}
    // (1) Masked pseudo glyph ink: keep it legible on its real backdrop (the button's own fill, else the page).
    var pairs = [["before", pcsB], ["after", pcsA]];
    var gKey = null;
    var overRaster = null;
    for (var i = 0; i < pairs.length; i++) {
      var side = pairs[i][0], an = "data-noir-glyph-" + side, pcs = pairs[i][1];
      if (onMat) continue;   // syncLightMatOverlays owns glyphs on light mats (they take the overlay's #111 via "fg")
      if (!isMaskedGlyph(pcs)) {
        // r13: a url() SPRITE glyph (old.reddit collapsed-rail arrow) drawn for a light backdrop Core darkened.
        var sv = isSpritePseudoGlyph(pcs) ? spriteGlyphVerdict(el, backdrop) : null, tg0 = el.getAttribute(an);
        if (sv === undefined) continue;                       // author read pending: keep the current state
        if (sv) { if (tg0 !== sv) { attrs[an] = sv; wrote = true; } }
        else if (tg0) { removeAttrs.push(an); wrote = true; }
        continue;
      }
      if (gKey === null) gKey = glyphStateKey(el);
      var tagged = el.getAttribute(an), paint = coreGlyphPaint(el, side, pcs, tagged, gKey);
      if (paint === undefined) continue;                      // Core paint being refreshed: keep the tag
      if (!paint || paint.a < 0.3) { if (tagged) { removeAttrs.push(an); wrote = true; } continue; }
      // r13: over raster media (no own fill) the backdrop is the picture, which Noir leaves as the author drew it: the
      // AUTHOR's glyph paint is the legible one (live: apple.com/apple-vision-pro gallery pause glyph, author
      // rgba(0,0,0,.56) on a light video, Core rgba(255,255,255,.72) — judged against the page black, it "passed").
      if (!ownBg) {
        if (overRaster === null) overRaster = !!rasterBehind(el, r.left + r.width / 2, r.top + r.height / 2, win, passCtx);
        if (overRaster) {
          var ar = glyphAuthorFor(el, gKey, props);
          if (!ar) continue;
          var ap = parseColor(ar[side]);
          if (ap && ap.a >= 0.3 && (relativeLuminance(ap) < 0.3) !== (relativeLuminance(paint) < 0.3)) { if (tagged !== "au") { attrs[an] = "au"; wrote = true; } }
          else if (tagged) { removeAttrs.push(an); wrote = true; }
          continue;
        }
      }
      var B = backdrop();
      if (contrastRatio(blendOver(paint, paint.a, B), B) >= 3) { if (tagged) { removeAttrs.push(an); wrote = true; } continue; }
      var fg = parseColor(cs.color);
      var v = fg && fg.a >= 0.5 && contrastRatio(fg, B) >= 3 ? "fg" : (relativeLuminance(B) < 0.18 ? "lt" : "dk");
      if (v !== tagged) { attrs[an] = v; wrote = true; }
    }
    // (2) Indicator dots: a GROUP of >= 2 same-shaped siblings, none of which reaches 3:1 -> invert Core's paint
    // (filter keeps alpha + the active/inactive ordering and follows later state changes without a re-audit).
    // filter never changes computed backgroundColor, so a tagged group is re-judged on the same inputs (no ping-pong).
    var which = null, p = null;
    var role = (el.getAttribute("role") || "").toLowerCase();
    if (role === "radio" || role === "checkbox" || role === "switch" || (el.closest && el.closest("label, input, select, [role=radiogroup], [role=menu], [role=listbox]"))) p = null;
    // An element that paints the mark ITSELF wins over its pseudos: a pseudo inside it is part of that mark (live: the
    // active pagination pill's ::after progress fill, which mid-animation is dot-sized and was judged as the group).
    else if ((p = dotPaint(cs, true, r, true)) && childrenAllHidden(el)) which = "self";
    else if ((p = dotPaint(pcsB, false, null, true))) which = "before";
    else if ((p = dotPaint(pcsA, false, null, true))) which = "after";
    /*__NOIR_DEV_FORENSICS_START__*/
    try { var dwx = document.documentElement.getAttribute("data-noir-dev-watch"); if (dwx && el.matches && el.matches(dwx)) devPassLog({ ev: "dotIn", t: Math.round(performance.now()), which: which, self: !!dotPaint(cs, true, r, true), kids: childrenAllHidden(el), bg: cs.backgroundColor, bgi: String(cs.backgroundImage).slice(0, 20), r: [Math.round(r.width), Math.round(r.height)], rad: cs.borderTopLeftRadius, role: role }); } catch (_) {}
    /*__NOIR_DEV_FORENSICS_END__*/
    if (!which) { if (el.hasAttribute("data-noir-dot")) { removeAttrs.push("data-noir-dot"); wrote = true; } return wrote; }
    // Group: siblings with the host's tag, or (li-wrapped bullets) the host's parent's siblings.
    var host = el, par = el.parentElement;
    if (par && par.childElementCount === 1 && par.parentElement && par.parentElement.childElementCount >= 2) { host = par; par = par.parentElement; }
    if (!par || par.childElementCount < 2 || par.childElementCount > 30) return wrote;
    // r12: the verdict is per (group parent, interpretation): a dot's own fill child resolves to the SAME parent via the
    // li-wrapper rule, and its (faded) verdict was cached for the real dots (measured: 1 load in 3 untagged).
    var cache = passCtx && (passCtx.dotGroups || (passCtx.dotGroups = new WeakMap()));
    var ckey = which + (host === el ? "" : ">");
    var cslot = cache ? (cache.get(par) || (cache.set(par, {}), cache.get(par))) : null;
    var verdict = cslot ? cslot[ckey] : undefined;
    if (verdict === undefined) {
      verdict = false;
      // A self-painted dot's backdrop is what lies BENEATH it, never its own fill (r10 judged it against itself).
      var B2 = which === "self" ? backdropBeneath() : backdrop(), maxCur = 0, members = 0, dots = 0, better = 0, memberEls = [];
      for (var k = 0; k < par.children.length && k < 30; k++) {
        var h = par.children[k];
        if (h.tagName !== host.tagName) continue;
        var t = h === host ? el : (host !== el ? h.firstElementChild : h);
        if (!t) continue;
        var tp = null;
        try {
          if (which === "self") { var tr = t.getBoundingClientRect(); tp = dotPaint(win.getComputedStyle(t), true, tr, true); }
          else tp = dotPaint(win.getComputedStyle(t, "::" + which), false, null, true);
        } catch (_) {}
        if (!tp) continue;
        members++;
        memberEls.push(t);
        if (!tp.bar) dots++;
        var dc = dotContrasts(tp, B2);
        if (dc.cur > maxCur) maxCur = dc.cur;
        if (dc.inv > dc.cur) better++;
      }
      // Dots, or (r12) a run of >= 3 dashes: every member below 3:1 and better inverted.
      verdict = (dots >= 2 || (members >= 3 && dots === 0)) && maxCur < 3 && better === members;
      /*__NOIR_DEV_FORENSICS_START__*/
      try { var dwd = document.documentElement.getAttribute("data-noir-dev-watch"); if (dwd && el.matches && el.matches(dwd)) devPassLog({ ev: "dots", t: Math.round(performance.now()), which: which, members: members, dots: dots, maxCur: +maxCur.toFixed(2), better: better, B2: [B2.r, B2.g, B2.b], verdict: verdict, cached: false }); } catch (_) {}
      /*__NOIR_DEV_FORENSICS_END__*/
      if (cslot) cslot[ckey] = verdict;
      // The verdict belongs to the GROUP: members planned earlier on a different verdict (a reveal transition lays
      // them out one by one — live: the active pill was judged while its dots were still scaled below 4px) re-plan.
      var stale = 0;
      for (var mi = 0; mi < memberEls.length; mi++) {
        var me = memberEls[mi];
        if (me === el) continue;
        if (verdict ? me.getAttribute("data-noir-dot") !== which : me.hasAttribute("data-noir-dot")) { nodeAuditSig.delete(me); dirtyAttrNodes.add(me); stale++; }
      }
      if (stale && active) scheduleRepair(false);
    }
    if (verdict) { if (el.getAttribute("data-noir-dot") !== which) { attrs["data-noir-dot"] = which; wrote = true; } }
    else if (el.hasAttribute("data-noir-dot")) { removeAttrs.push("data-noir-dot"); wrote = true; }
    return wrote;
  }

  function headerShowsContent(el, hr) {
    try {
      var hit = function (n) {
        if (typeof n.checkVisibility === "function" && !n.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
        var r = n.getBoundingClientRect();
        return r.width >= 1 && r.height >= 1 && r.bottom > hr.top + 2 && r.top < hr.bottom - 2 && r.right > hr.left && r.left < hr.right;
      };
      var tw = (el.ownerDocument || document).createTreeWalker(el, NodeFilter.SHOW_TEXT, null), t, n = 0;
      while ((t = tw.nextNode()) && n < 40) {
        if (!t.nodeValue || !t.nodeValue.trim() || !t.parentElement) continue;
        n++;
        if (hit(t.parentElement)) return true;
      }
      var media = el.querySelectorAll("svg, img, input, button");
      for (var i = 0; i < media.length && i < 24; i++) if (hit(media[i])) return true;
      return false;
    } catch (_) { return true; }
  }

  function parseSpriteOffsetPx(bgPos) {
    if (!bgPos) return null;
    var m = String(bgPos).trim().match(/^(-?\d+(?:\.\d+)?)px\s+(-?\d+(?:\.\d+)?)px$/i);
    if (!m) return null;
    var ox = parseFloat(m[1]), oy = parseFloat(m[2]);
    return { sx: ox < 0 ? -ox : 0, sy: oy < 0 ? -oy : 0, nonZero: (ox !== 0 || oy !== 0) };
  }
  function sampleSpriteDrawable(sourceImg, doc, isSmallLogo, w, h, maybeCutout, sx, sy, bgSizeStr) {
    var sw = 64, sh = 32;
    if (!sharedSampleCanvas) {
      sharedSampleCanvas = (doc || document).createElement("canvas");
      sharedSampleCanvas.width = sw; sharedSampleCanvas.height = sh;
      sharedSampleCtx = sharedSampleCanvas.getContext ? sharedSampleCanvas.getContext("2d", { willReadFrequently: true }) : null;
    }
    if (!sharedSampleCtx) return "opaque";
    var natW = sourceImg.naturalWidth || w, natH = sourceImg.naturalHeight || h;
    var scaleX = 1, scaleY = 1;
    if (bgSizeStr) {
      var sm = String(bgSizeStr).trim().match(/^(\d+(?:\.\d+)?)px(?:\s+(\d+(?:\.\d+)?)px)?$/i);
      if (sm && parseFloat(sm[1]) > 0) {
        scaleX = natW / parseFloat(sm[1]);
        scaleY = sm[2] && parseFloat(sm[2]) > 0 ? (natH / parseFloat(sm[2])) : scaleX;
      }
    }
    var csx = Math.max(0, Math.min(sx * scaleX, Math.max(0, natW - 1)));
    var csy = Math.max(0, Math.min(sy * scaleY, Math.max(0, natH - 1)));
    var srcW = Math.max(1, Math.min(w * scaleX, natW - csx));
    var srcH = Math.max(1, Math.min(h * scaleY, natH - csy));
    sharedSampleCtx.clearRect(0, 0, sw, sh);
    sharedSampleCtx.drawImage(sourceImg, csx, csy, srcW, srcH, 0, 0, sw, sh);
    var data = sharedSampleCtx.getImageData(0, 0, sw, sh).data;
    return classifyPixelsByClusters(data, sw, sh, isSmallLogo, w, h, !!maybeCutout);
  }
  function hasOnlyVisuallyHiddenText(el, cs, win, passCtx) {
    if (!el) return true;
    var ti = cs ? (parseFloat(cs.textIndent) || 0) : 0;
    var fs = cs ? parseFloat(cs.fontSize) : 16;
    if (isNaN(fs)) fs = 16;
    if (ti <= -999 || fs === 0) return true;
    if (hasDirectText(el)) return false;
    var kids = el.children || [];
    var foundTextChild = false;
    for (var i = 0; i < kids.length && i < 8; i++) {
      var k = kids[i];
      if (!k || k.nodeType !== 1 || !(k.textContent && k.textContent.trim().length > 0)) continue;
      foundTextChild = true;
      var kCls = typeof k.className === "string" ? k.className : "";
      if (/\b(visually[-_]?hidden|sr[-_]?only|screen[-_]?reader|a11y[-_]?hidden)\b/i.test(kCls)) continue;
      var kcs = win ? getPassCS(k, win, passCtx) : null;
      if (kcs) {
        if (kcs.display === "none" || kcs.visibility === "hidden" || parseFloat(kcs.opacity) === 0) continue;
        if (String(kcs.clip || "").indexOf("rect(1px") !== -1 || String(kcs.clipPath || "").indexOf("inset(50%") !== -1) continue;
        var kti = parseFloat(kcs.textIndent) || 0, kfs = parseFloat(kcs.fontSize);
        if (kti <= -999 || (!isNaN(kfs) && kfs === 0)) continue;
      }
      var kr = k.getBoundingClientRect ? k.getBoundingClientRect() : null;
      if (kr && kr.width <= 2 && kr.height <= 2) continue;
      return false;
    }
    return foundTextChild;
  }
  function planBackgroundCutout(el, tag, cs, win, writeQueue, passCtx) {
    if (textFloorOnly || nativeDarkFloorOnly) return false;
    var shown = firstBackgroundUrl(cs.backgroundImage);
    if (!shown) return false;
    var url = shown;
    if (el.hasAttribute("data-noir-timg-bg-restore") && bgOrigByEl.get(el)) {
      url = bgOrigByEl.get(el);                     // our pinned original is what's showing
    } else if (isCoreInvertedBackground(shown)) {
      var orig = coreOriginalFromInverted(shown);
      if (!orig) return false;                      // Core inversion we cannot unwrap: leave Core's result
      url = orig;
    }
    if (String(cs.backgroundRepeat || "").indexOf("no-repeat") === -1) return false; // tiled textures/patterns
    var r = el.getBoundingClientRect();
    var vw = win.innerWidth || 1024, vh = win.innerHeight || 768;
    var inChrome = !!(el.closest && el.closest('header, nav, #header, [role="banner"], .logo, [class*="logo" i], [class*="brand" i]'));
    var logoMeta0 = ((el.id || "") + " " + (typeof el.className === "string" ? el.className : "") + " " + url).toLowerCase();
    var isHeroOrBrandLogo = (inChrome || tag === "h1" || tag === "h2" || tag === "figure" || /logo|wordmark|brand|hero[-_]?title|headline/i.test(logoMeta0)) && r.width >= 24 && r.height >= 16 && r.width <= 600 && r.height <= 180;
    var isSmallChromeLogo = isHeroOrBrandLogo;
    if (!isSmallChromeLogo && (r.width < BG_CUTOUT_MIN_PX || r.height < BG_CUTOUT_MIN_PX || r.width * r.height > vw * vh * 0.6)) return false;
    var hasVisibleText = hasDirectText(el) || (el.textContent && el.textContent.trim().length > 0);
    if (hasVisibleText) {
      // Allow classic CSS image-replacement logos (text-indent: -9999px, font-size: 0px, or visually-hidden child spans).
      var isHiddenImgReplacement = isSmallChromeLogo && hasOnlyVisuallyHiddenText(el, cs, win, passCtx);
      if (!isHiddenImgReplacement) return false;
    }
    var bgPosStr = String(cs.backgroundPosition || "").trim();
    var spritePos = parseSpriteOffsetPx(bgPosStr);
    var isLikelySprite = !!(spritePos && spritePos.nonZero) || (bgPosStr !== "" && !/^(0(?:px|%)?\s+0(?:px|%)?|left\s+top|center(?:\s+center)?)$/i.test(bgPosStr));
    var cacheKey = isLikelySprite ? (url + "#" + bgPosStr + "#" + Math.round(r.width) + "x" + Math.round(r.height)) : url;
    var inProduct = !!(el.closest && el.closest(PRODUCT_CONTAINER_SELECTOR)) || el.getAttribute("role") === "img";
    if (bgKindByUrl.has(cacheKey)) {
      var knownKind = bgKindByUrl.get(cacheKey);
      if (bgSampledUrls.has(cacheKey) || knownKind) bgOrigByEl.set(el, url);
      writeQueue.push({ el: el, bgCutoutKind: knownKind });   // idempotent write
      return true;
    }
    if (!isSameOriginOrDataUrl(url)) {
      var logoMeta = ((el.id || "") + " " + (typeof el.className === "string" ? el.className : "") + " " + url).toLowerCase();
      var isSpriteLogo = isSmallChromeLogo && (isLikelySprite || /sprite/i.test(logoMeta));
      // Use colorful-art (halo) for CSS sprite sheets so padding/background-position coordinates never shift.
      var structural = ((isSmallChromeLogo && looksAlphaCapable(url) && /logo|brand|wordmark|header[-_]?img|sprite/i.test(logoMeta)) ? (isSpriteLogo ? "colorful-art" : "mixed-dark") : null);
      bgKindByUrl.set(cacheKey, structural);
      if (structural) bgOrigByEl.set(el, url);
      writeQueue.push({ el: el, bgCutoutKind: structural });
      // r13: unreadable chrome sprite logo (live: old.reddit's cross-origin sprite): its art was drawn for the AUTHOR's
      // header. Author header light and Core-dark now -> the art is dark-on-light: hue-preserving invert (mono-dark ->
      // smart-invert, same as a sampled dark chrome sprite in r12) instead of a 0.65 px halo around a dark wordmark.
      if (isSpriteLogo) {
        var slAuthor = null;
        requestAuthorRead({
          read: function () { if (el.isConnected) slAuthor = authorBackdropOf(el, window); },
          apply: function () {
            if (!slAuthor || !el.isConnected || !active) return;
            var slNow = getEffectiveBackground(el.parentElement || el, window, { r: 0, g: 0, b: 0, a: 1 }, null);
            if (!(relativeLuminance(slAuthor) > 0.5 && slNow && relativeLuminance(slNow) < 0.2)) return;
            bgKindByUrl.set(cacheKey, "mono-dark");
            var prevFl = isFlushingWrites;
            isFlushingWrites = true;
            try { applyBgCutoutKind(el, "mono-dark"); } finally { isFlushingWrites = prevFl; }
          }
        });
      }
      return true;
    }
    if (bgWaiters.has(cacheKey)) { bgWaiters.get(cacheKey).push(el); return true; }
    if (bgKindByUrl.size + bgWaiters.size >= BG_MAX_URLS || typeof Image === "undefined") return false;
    bgWaiters.set(cacheKey, [el]);
    var probe = new Image();
    probe.decoding = "async";
    var w = r.width, h = r.height, bgSizeStr = String(cs.backgroundSize || "").trim();
    probe.onload = function () {
      var kind = null;
      try {
        var isSheet = isLikelySprite || (isSmallChromeLogo && ((probe.naturalWidth || 0) > w * 1.5 || (probe.naturalHeight || 0) > h * 1.5));
        var k = isSheet
          ? sampleSpriteDrawable(probe, document, isSmallChromeLogo, w, h, inProduct, spritePos ? spritePos.sx : 0, spritePos ? spritePos.sy : 0, bgSizeStr)
          : sampleDrawable(probe, document, isSmallChromeLogo, w, h, inProduct);
        // For sprite sheets, prefer halo (colorful-art) over padding-altering light-pill/white-mat. r12: a CHROME logo
        // (header/nav/brand) whose sampled glyphs are mostly dark was drawn for the author's light header: a 0.65 px halo
        // left its wordmark dark-on-dark (old.reddit sprite logo). The hue-preserving invert (smart-invert: invert +
        // hue-rotate 180) lifts the wordmark and keeps the brand hue, with no mat/pill and no position shift.
        if (isSheet && k === "mixed-dark") k = isSmallChromeLogo ? "mono-dark" : "colorful-art";
        kind = (k && k !== "opaque") ? k : null;
      } catch (_) { kind = null; }
      probe.onload = probe.onerror = null;
      bgKindByUrl.set(cacheKey, kind);
      bgSampledUrls.add(cacheKey);
      (bgWaiters.get(cacheKey) || []).forEach(function (wel) { bgOrigByEl.set(wel, url); });
      flushBgWaiters(cacheKey, kind);
    };
    probe.onerror = function () { probe.onload = probe.onerror = null; bgKindByUrl.set(cacheKey, null); flushBgWaiters(cacheKey, null); };
    probe.src = url;
    return true;
  }

  // --- Legibility floor: Noir must never leave text less legible than the page itself ---
  // Every theme (Black, Dark, Gray, custom; light themes via textFloorOnly). The contrast is measured for the
  // colour as it will actually RENDER: element/ancestor opacity, translucent layers and every gradient stop of
  // the painted background. Black theme keeps its tuned achromatic ramp only when it provably meets target.
  var INK_RGB = { r: 10, g: 10, b: 10, a: 1 };
  var RAMP_RGB = { white: { r: 255, g: 255, b: 255, a: 1 }, hi: { r: 232, g: 232, b: 232, a: 1 }, mid: { r: 207, g: 207, b: 207, a: 1 }, lo: { r: 168, g: 168, b: 168, a: 1 } };
  // Classifier (E) core: background-clip:text gradient headlines (L' = 0.68 + 0.27 * L in OKLCH; never shorthand
  // background). Shared with the native-dark gate: Core still darkens such gradients there (live: mui.com 6.4 -> 2.5:1).
  function planGradientText(cs, attrs, props) {
    var hasWrite = false;
    var gCols = extractGradientColors(cs.backgroundImage);
    // Image-filled text (url() clipped to the glyphs, no gradient): the image is the author's artwork — leave it.
    if ((!gCols || !gCols.length) && cs.backgroundImage && cs.backgroundImage.indexOf("url(") !== -1) return false;
    var maxOkL = 0;
    if (gCols && gCols.length) {
      for (var gi = 0; gi < gCols.length; gi++) {
        var gl = rgbToOklch(gCols[gi].r, gCols[gi].g, gCols[gi].b).L;
        if (gl > maxOkL) maxOkL = gl;
      }
    }
    if (!gCols || maxOkL < 0.15) {
      attrs["data-noir-grad-text"] = "fallback"; hasWrite = true;
    } else if (maxOkL < 0.68) {
      var liftedGrad = liftTextGradientOklch(cs.backgroundImage);
      if (liftedGrad) {
        props["--noir-enh-grad-text"] = liftedGrad;
        attrs["data-noir-grad-text"] = "lifted"; hasWrite = true;
      }
    }
    return hasWrite;
  }

  // A switch thumb (small rounded child of [role=switch]) whose fill — colour or gradient — Core darkened onto a dark
  // track loses the on/off state (live: airbnb.com AI-search toggle, light gradient knob -> black on black).
  function planSwitchThumb(sw, win, themeVars, writeQueue, passCtx) {
    try {
      if (themeVars.isLightTheme) return;
      var trackBg = getEffectiveBackground(sw, win, themeVars.bgRgb, passCtx);
      /*__NOIR_DEV_FORENSICS_START__*/
      try { var dws = document.documentElement.getAttribute("data-noir-dev-watch"); if (dws && sw.matches && sw.matches(dws)) { var k0 = sw.querySelector("span, div, i"), k0r = k0 ? k0.getBoundingClientRect() : null; devPassLog({ ev: "switch", t: Math.round(performance.now()), track: trackBg ? [trackBg.r, trackBg.g, trackBg.b, trackBg.a] : null, kid: k0r ? [Math.round(k0r.width), Math.round(k0r.height)] : null, kbg: k0 ? getPassCS(k0, win, passCtx).backgroundImage.slice(0, 40) : null, full: !!(passCtx && passCtx.isFullScan) }); } } catch (_) {}
      /*__NOIR_DEV_FORENSICS_END__*/
      if (!trackBg || relativeLuminance(trackBg) >= 0.12) return;
      var kids = sw.querySelectorAll("span, div, i");
      for (var i = 0; i < kids.length && i < 8; i++) {
        var k = kids[i], r = k.getBoundingClientRect();
        if (r.width < 10 || r.height < 10 || r.width > 44 || r.height > 44 || r.width > r.height * 1.6) continue;
        var kcs = getPassCS(k, win, passCtx);
        if (!kcs || (parseFloat(kcs.borderTopLeftRadius) || 0) < r.height * 0.3) continue;
        var fill = parseColor(kcs.backgroundColor), lum = (fill && fill.a >= 0.5) ? relativeLuminance(fill) : null;
        var gc = extractGradientColors(kcs.backgroundImage);
        if (gc && gc.length) { var sum = 0; for (var g = 0; g < gc.length; g++) sum += relativeLuminance(gc[g]); lum = sum / gc.length; }
        if (lum !== null && lum < 0.12) { writeQueue.push({ el: k, attrs: { "data-noir-switch-thumb": "1" } }); return; }
      }
    } catch (_) {}
  }

  function planTextContrast(el, tag, cs, win, themeVars, plannedSurfaceBg, attrs, removeAttrs, props, writeQueue, passCtx) {
    if (el.getAttribute("data-noir-on-light-mat") === "1" || (el.closest && el.closest('[data-noir-on-light-mat="1"]'))) return false;
    // Slotted text (text nodes that are direct children of a shadow host) is painted with its SLOT's inherited colour
    // on the shadow tree's backgrounds — not the host's (live: shoelace button label, dark on a Core-darkened orange
    // part, 3.8 -> 2.6:1, while the host computed light-on-black). Plan against the slot, write the verdict there.
    if (!slotRetarget && el.shadowRoot && hasDirectText(el)) {
      var slot = null;
      for (var cn = el.firstChild; cn && !slot; cn = cn.nextSibling) if (cn.nodeType === 3 && cn.nodeValue && cn.nodeValue.trim() && cn.assignedSlot) slot = cn.assignedSlot;
      if (slot) {
        var sa = {}, sr = [], sp = {}, sWrite = false;
        var sCs = getPassCS(slot, win, passCtx);
        slotRetarget = true;
        try { sWrite = !!(sCs && planTextContrast(slot, "slot", sCs, win, themeVars, null, sa, sr, sp, writeQueue, passCtx)); } finally { slotRetarget = false; }
        if (sWrite) {
          var sRoot = slot.getRootNode ? slot.getRootNode() : null;
          if (sRoot && sRoot !== document && !trackedShadowRoots.has(sRoot) && !slotStyledRoots.has(sRoot)) { slotStyledRoots.add(sRoot); ensureStyleInRoot(sRoot, true, themeVars); }
          writeQueue.push({ el: slot, attrs: sa, removeAttrs: sr, props: sp });
        }
        return false;
      }
    }
    if (!(slotRetarget || hasDirectText(el) || tag === "input" || tag === "textarea" || tag === "select" || tag === "button" || tag === "a")) return false;
    // SVG <text>/<tspan> paint with `fill`, not `color`
    var isSvgText = el.namespaceURI === "http://www.w3.org/2000/svg" && (tag === "text" || tag === "tspan" || tag === "textpath");
    var fg = isSvgText ? parseColor(cs.fill) : (parseColor(cs.webkitTextFillColor || cs.color) || parseColor(cs.color));
    var elOp = cs.opacity !== undefined && cs.opacity !== "" ? parseFloat(cs.opacity) : 1;
    if (isNaN(elOp)) elOp = 1;
    var compOp = elOp;
    var lowOpTarget = (elOp >= 0.18 && elOp < 0.72) ? el : null;
    var lowOpValue = lowOpTarget ? elOp : 1;
    var lowOpTrans = lowOpTarget ? String(cs.transitionProperty || "").toLowerCase() : "";
    var lowOpAnim = lowOpTarget ? String(cs.animationName || "").toLowerCase() : "";
    var opCur = el.parentElement;
    for (var opD = 0; opCur && opCur.nodeType === 1 && opD < 8; opD++) {
      var opTag = opCur.tagName ? opCur.tagName.toLowerCase() : "";
      if (opTag === "body" || opTag === "html") break;
      var opCs = getPassCS(opCur, win, passCtx);
      if (opCs && opCs.opacity !== undefined && opCs.opacity !== "") {
        var aOp = parseFloat(opCs.opacity);
        if (!isNaN(aOp) && aOp < 0.99) {
          compOp *= aOp;
          if (!lowOpTarget && aOp >= 0.18 && aOp < 0.72) {
            lowOpTarget = opCur; lowOpValue = aOp;
            lowOpTrans = String(opCs.transitionProperty || "").toLowerCase();
            lowOpAnim = String(opCs.animationName || "").toLowerCase();
          }
        }
      }
      opCur = opCur.parentElement;
    }
    if (!fg || fg.a < 0.08) return false;
    // Over a raster: the background walk can't see photos, so it would judge light text "fine on black". Keep a
    // known ink verdict; otherwise queue light text over a raster for the batched author-colour check.
    var rv = rasterInkVerdict.get(el);
    if (rv === true) {
      var rrChk = null;
      try { rrChk = el.getClientRects ? el.getClientRects()[0] : null; } catch (_) {}
      if (!rrChk || rrChk.width <= 0 || rasterCoversText(el, rrChk, win, passCtx)) {
        if (rasterInkedEls.size < 400) rasterInkedEls.add(el);
        attrs["data-noir-text"] = "ink"; removeAttrs.push("data-noir-fg"); return true;
      }
      rasterInkVerdict.delete(el);
      rasterInkedEls.delete(el);
    }
    if (rv === undefined && !slotRetarget && !themeVars.isLightTheme && relativeLuminance(fg) > 0.45) {
      try {
        var rr0 = el.getClientRects ? el.getClientRects()[0] : null;
        if (rr0 && rr0.width > 0 && rasterCoversText(el, rr0, win, passCtx)) queueRasterTextCheck(el);
      } catch (_) {}
    }
    // Text that is (still) invisible — opacity ~0 or visibility:hidden, typically a scroll-reveal / stagger
    // animation that has not started — is judged as it will look once revealed (opacity 1). The reveal is a
    // transition on an ANCESTOR that never re-triggers the descendants, and fixing the colour beforehand means it
    // fades in correct instead of flipping at the end (observed live: Apple product tiles, opacity 0 -> 1).
    if (compOp < 0.05) { compOp = 1; lowOpTarget = null; }
    var bgs = (plannedSurfaceBg && plannedSurfaceBg.a >= 0.72) ? [plannedSurfaceBg] : getEffectiveBackgroundCandidates(el, win, themeVars.bgRgb, passCtx);
    if (!bgs || !bgs.length) return false;           // text over raster content: leave it exactly as rendered
    var effBg = bgs[0];
    var effAlpha = clamp01(fg.a * compOp);
    var fontSize = parseFloat(cs.fontSize) || 16;
    var fontWeight = parseInt(cs.fontWeight, 10) || 400;
    var isLargeText = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
    var minRatio = prefersMoreContrast ? (isLargeText ? 4.5 : 7.0) : (isLargeText ? MIN_WCAG_LARGE : MIN_WCAG_NORMAL);
    var ratio = minContrastOver(fg, effAlpha, bgs);
    var compFg = blendOver(fg, effAlpha, effBg);
    var effBgLum = relativeLuminance(effBg);
    var fgLum = relativeLuminance(compFg);
    var hsl = rgbToHsl(compFg.r, compFg.g, compFg.b);
    var isMuddyMidGrayOnBlack = !themeVars.isLightTheme && effBgLum < 0.08 && hsl.s < ACHROMATIC_SAT_LIMIT && fgLum < 0.22;
    /*__NOIR_DEV_FORENSICS_START__*/
    try {
      var dwt = document.documentElement.getAttribute("data-noir-dev-watch");
      if (dwt && el.matches && el.matches(dwt)) devPassLog({ ev: "floor", t: Math.round(performance.now()), text: (el.textContent || "").trim().slice(0, 20), fg: cs.color, alpha: effAlpha, bgs: bgs.slice(0, 3).map(function (b) { return [b.r, b.g, b.b]; }), ratio: +ratio.toFixed(2), min: minRatio, light: !!themeVars.isLightTheme });
    } catch (_) {}
    /*__NOIR_DEV_FORENSICS_END__*/
    /*__NOIR_DEV_FORENSICS_START__*/
    try { el.__noirDevFloor = { r: +ratio.toFixed(2), bg: bgs.slice(0, 2).map(function (b) { return [b.r, b.g, b.b]; }), t: Math.round(performance.now()), fg: cs.color }; } catch (_) {}
    /*__NOIR_DEV_FORENSICS_END__*/
    if (ratio >= minRatio && !isMuddyMidGrayOnBlack) return false;

    var isLowOpDisabled = !!(lowOpTarget && (lowOpTarget.disabled || (lowOpTarget.getAttribute && lowOpTarget.getAttribute("aria-disabled") === "true") || (lowOpTarget.closest && lowOpTarget.closest('[disabled], [aria-disabled="true"], [inert]'))));
    var liftOpacity = !!(lowOpTarget && !isLowOpDisabled && lowOpTrans.indexOf("opacity") === -1 && (!lowOpAnim || lowOpAnim === "none"));
    // Explicit colours are opaque; only (possibly lifted to 0.88) element opacity still fades them.
    var renderAlpha = liftOpacity ? clamp01(compOp / Math.max(lowOpValue, 0.01) * 0.88) : compOp;
    var target = minRatio + 0.15;

    if (!themeVars.isLightTheme && effBgLum >= 0.35 && minContrastOver(INK_RGB, renderAlpha, bgs) >= target) {
      attrs["data-noir-text"] = "ink";
      removeAttrs.push("data-noir-fg");
    } else {
      attrs["data-noir-text"] = "boost";
      var ramp = null;
      if (themeVars.isTrueBlack && hsl.s < ACHROMATIC_SAT_LIMIT && effBgLum < 0.35) {
        ramp = /^h[1-6]$/.test(tag) ? "white" : (fgLum < 0.04 ? "hi" : (fgLum < 0.11 ? "mid" : "lo"));
        if (minContrastOver(RAMP_RGB[ramp], renderAlpha, bgs) < target) ramp = null;
      }
      if (ramp) {
        attrs["data-noir-fg"] = ramp;
      } else {
        var adj = adaptiveContrastColor(fg, renderAlpha, bgs, target, !themeVars.isLightTheme);
        props["--noir-enh-fg"] = "rgb(" + adj.r + ", " + adj.g + ", " + adj.b + ")";
        removeAttrs.push("data-noir-fg");
      }
    }
    if (liftOpacity) {
      if (lowOpTarget === el) attrs["data-noir-text-opacity"] = "1";
      else writeQueue.push({ el: lowOpTarget, attrs: { "data-noir-text-opacity": "1" } });
    }
    return true;
  }

  function readElementPlan(el, win, themeVars, vw, vh, writeQueue, passCtx) {
    if (!el || el.nodeType !== 1) return false;
    var tag = el.tagName ? el.tagName.toLowerCase() : "";
    /*__NOIR_DEV_FORENSICS_START__*/
    try { var dwe = document.documentElement.getAttribute("data-noir-dev-watch"); if (dwe && el.matches && el.matches(dwe)) devPassLog({ ev: "enter", t: Math.round(performance.now()), tag: tag, full: !!(passCtx && passCtx.isFullScan), nd: nativeDarkFloorOnly, tfo: textFloorOnly }); } catch (_) {}
    try { el.__noirDevSeen = (el.__noirDevSeen || 0) + 1; el.__noirDevSeenAt = Math.round(performance.now()); } catch (_) {}
    /*__NOIR_DEV_FORENSICS_END__*/
    if (!tag || SKIP_TAGS[tag]) return false;

    var clsStr = typeof el.className === "string" ? el.className : "";
    var sig = computeNodeAuditSig(el, tag, clsStr);
    if (!fullScanNeeded && !(passCtx && passCtx.isFullScan) && nodeAuditSig.get(el) === sig) return false;
    nodeAuditSig.set(el, sig);

    if (el.shadowRoot && (trackedShadowRoots.has(el.shadowRoot) || trackedShadowRoots.size < MAX_SHADOW_ROOTS)) {
      attachShadowTracking(el.shadowRoot, win, themeVars);
    }
    // r15: an image plate's backdrop is owned by the plate model (considerImagePlate): no surface/elevation plan.
    if (tag !== "img" && el.hasAttribute("data-noir-plate")) return false;

    // Native Dark Gate (G_native_dark): OLED floor pass only — never touch native dark UI controls/SVGs/text
    if (nativeDarkFloorOnly) {
      if (tag === "html" || tag === "body") {
        var ndCs = getPassCS(el, win, passCtx);
        var ndBg = ndCs ? parseColor(ndCs.backgroundColor) : null;
        if (ndBg && ndBg.a >= 0.85 && relativeLuminance(ndBg) < 0.04 && relativeLuminance(ndBg) > 0.002) {
          writeQueue.push({ el: el, attrs: { "data-noir-surface": "base" } });
        }
      }
      // The legibility floor still applies: Core keeps restyling native-dark pages (it lightened MUI's dark-scheme
      // button label to light blue on its darkened blue fill, 2.4:1 vs 7:1 without Noir). planTextContrast is a no-op
      // wherever the rendered pair already meets min(original, AA).
      var ndTcs = getPassCS(el, win, passCtx);
      if (ndTcs && ndTcs.display !== "none") {
        var nda = {}, ndr = [], ndp = {};
        if (((ndTcs.backgroundClip || ndTcs.webkitBackgroundClip || "").toLowerCase() === "text")) {
          if (planGradientText(ndTcs, nda, ndp)) writeQueue.push({ el: el, attrs: nda, removeAttrs: ndr, props: ndp });
        } else if (planTextContrast(el, tag, ndTcs, win, themeVars, null, nda, ndr, ndp, writeQueue, passCtx)) writeQueue.push({ el: el, attrs: nda, removeAttrs: ndr, props: ndp });
      }
      return true;
    }

    // Light Noir theme: text-contrast floor only (Core owns surfaces; no mats/overlays/image work)
    if (textFloorOnly) {
      if (tag === "iframe" || tag === "img" || tag === "svg" || tag === "video" || tag === "canvas" || tag === "picture") return false;
      var lcs = getPassCS(el, win, passCtx);
      if (!lcs || lcs.display === "none") { nodeAuditSig.delete(el); return false; }
      var la = {}, lr = [], lp = {};
      if (planTextContrast(el, tag, lcs, win, themeVars, null, la, lr, lp, writeQueue, passCtx)) writeQueue.push({ el: el, attrs: la, removeAttrs: lr, props: lp });
      return true;
    }

    if (tag === "iframe") {
      try {
        var fRect = el.getBoundingClientRect();
        var fDoc = null, fWin = null;
        try { fDoc = el.contentDocument; fWin = el.contentWindow; } catch (_) {}
        if (fRect.width > 0 && fRect.height > 0 && fDoc && fWin) {
          trackedFrameDocs.add(fDoc);
          writeQueue.push({ el: el, attrs: { "data-noir-frame-adopted": "1" }, removeAttrs: ["data-noir-frame-unadopted"], frameDoc: fDoc, frameWin: fWin });
        } else if (fRect.width >= 180 && fRect.height >= 120) {
          var isrc = (el.getAttribute("src") || "").toLowerCase();
          if (!/youtube\.com|youtu\.be|vimeo\.com|recaptcha|hcaptcha|turnstile|stripe\.com|paypal\.com/.test(isrc) && !el.hasAttribute("data-noir-frame-adopted")) {
            writeQueue.push({ el: el, attrs: { "data-noir-frame-unadopted": "1" } });
          }
        }
      } catch (_) {}
      return true;
    }

    if (tag === "video" || tag === "picture") return false;
    if (tag === "canvas") {
      if (isQrOrBarcode(el)) { writeQueue.push({ el: el, attrs: { "data-noir-qr": "1" } }); return true; }
      return true;
    }

    // <img>: a known verdict for this URL is applied synchronously; anything else waits for its pixels (Stage 2 job).
    // r15: no speculative mats — the pre-load "product context => studio-gray" guess matted every ink-free cutout.
    if (tag === "img") {
      try {
        var imgCs = getPassCS(el, win, passCtx);
        if (imgCs && imgCs.display === "none") { nodeAuditSig.delete(el); return false; }
        if (imgCs && imgCs.filter && /brightness\(\s*0(\.0+)?\s*\)/.test(imgCs.filter) && imgCs.filter.indexOf("invert(") === -1) {
          writeQueue.push({ el: el, attrs: { "data-noir-filter-invert": "1" }, props: { "--noir-enh-filter": imgCs.filter + " invert(1)" } });
          return true;
        }
        var curSrc = el.currentSrc || el.getAttribute("src") || el.getAttribute("data-src") || "";
        var allHints = getImageAllSrcHints(el, curSrc);
        if ((curSrc || allHints) && !isQrOrBarcode(el)) {
          if (curSrc && imageUrlCache.has(curSrc)) {
            var cachedKind = imageUrlCache.get(curSrc);
            if (cachedKind && cachedKind !== "opaque" && !platedImgs.has(el)) {
              var cachedAttr = resolveTimgAttr(getActiveTransparentMode(), cachedKind);
              var cSlot = (cachedKind === "product-cutout" && cachedAttr && cachedAttr !== "halo" && cachedAttr !== "smart-invert") ? findSharedMediaSlot(el) : null;
              if (cSlot) {
                writeQueue.push({ el: cSlot, attrs: { "data-noir-timg-slot": cachedAttr } });
                writeQueue.push({ el: el, attrs: { "data-noir-timg-kind": cachedKind }, removeAttrs: ["data-noir-timg"] });
              } else {
                writeQueue.push({ el: el, attrs: cachedAttr ? { "data-noir-timg-kind": cachedKind, "data-noir-timg": cachedAttr } : { "data-noir-timg-kind": cachedKind }, removeAttrs: cachedAttr ? [] : ["data-noir-timg"] });
              }
            }
            return true;
          }
        }
      } catch (_) {}
      // Defer off-screen image pixel readbacks via IntersectionObserver so initial load & scroll stay fast
      try {
        var deferRect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
        if (intersectionObserver && deferRect && (deferRect.width > 0 || deferRect.height > 0) && (deferRect.bottom < -350 || deferRect.top > vh + 350)) {
          intersectionObserver.observe(el);
          return true;
        }
      } catch (_) {}
      enqueueImageJob(el, win, themeVars, false);
      return true;
    }

    if (tag === "svg") { readSvgPlan(el, win, themeVars, writeQueue, passCtx); return true; }
    if (isInsideProtectedZone(el, passCtx)) {
      // Protected widgets keep their own styling — EXCEPT legibility: Core still rewrites their colours, and the
      // floor only ever raises contrast that fell below AA (observed live: Shiki code turned brown-on-dark in Sepia).
      var pcs = getPassCS(el, win, passCtx);
      if (!pcs || pcs.display === "none") return false;
      var pa = {}, pr = [], pp = {};
      if (planTextContrast(el, tag, pcs, win, themeVars, null, pa, pr, pp, writeQueue, passCtx)) writeQueue.push({ el: el, attrs: pa, removeAttrs: pr, props: pp });
      return true;
    }

    var cs = getPassCS(el, win, passCtx);
    if (!cs || cs.display === "none") { nodeAuditSig.delete(el); return false; }
    if (cs.visibility === "hidden") {
      // Hidden (not display:none): only the text floor applies now (colour ready before any reveal); every other
      // classifier waits until it is visible, so keep it un-stamped.
      var ha = {}, hr = [], hp = {};
      if (planTextContrast(el, tag, cs, win, themeVars, null, ha, hr, hp, writeQueue, passCtx)) writeQueue.push({ el: el, attrs: ha, removeAttrs: hr, props: hp });
      nodeAuditSig.delete(el);
      return false;
    }

    var attrs = {};
    var removeAttrs = [];
    var props = {};
    var hasWrite = false;

    if ((el.getAttribute("role") || "").toLowerCase() === "switch") planSwitchThumb(el, win, themeVars, writeQueue, passCtx);
    if (tag === "input" && el.type === "color") {
      attrs["data-noir-swatch"] = "1";
      writeQueue.push({ el: el, attrs: attrs });
      return true;
    }
    if (!hasDirectText(el) && !(el.querySelector && el.querySelector("img, picture")) && isSwatchLike(el)) {
      var swBg = parseColor(cs.backgroundColor);
      // r12: a swatch may paint its colour as a gradient (two-tone chips: apple.com colour nav); Core rewrites the
      // stops (starlight 204,190,177 -> 62,51,41), so gradient-only paint is colour data too.
      if ((swBg && swBg.a >= 0.6) || isGradientOnlyImage(cs.backgroundImage)) {
        var swRect = el.getBoundingClientRect();
        // Mounted hidden (0x0 inside a collapsed viewer): judge it once it lays out.
        if (swRect.width < 1 || swRect.height < 1) noteUnrevealedSmall(el);
        if (swRect.width >= 10 && swRect.width <= 68 && swRect.height >= 10 && swRect.height <= 68) {
          attrs["data-noir-swatch"] = "1";
          writeQueue.push({ el: el, attrs: attrs });
          queueSwatchAuthorColour(el);
          return true;
        }
      }
    }

    // Classifier (E): background-clip: text gradient headlines
    var bgClip = (cs.backgroundClip || cs.webkitBackgroundClip || "").toLowerCase();
    if (bgClip === "text") {
      removeAttrs.push("data-noir-bg-grad");
      if (planGradientText(cs, attrs, props)) hasWrite = true;
      else if (cs.backgroundImage && cs.backgroundImage.indexOf("url(") !== -1 && !(extractGradientColors(cs.backgroundImage) || []).length) queueFillTextCheck(el);
      if (hasWrite || removeAttrs.length) writeQueue.push({ el: el, attrs: attrs, removeAttrs: removeAttrs, props: props });
      return true;
    }

    if (planBackgroundCutout(el, tag, cs, win, writeQueue, passCtx)) return true;

    var bg = parseColor(cs.backgroundColor);
    var bgLum = bg ? relativeLuminance(bg) : 0;
    var bgSat = bg ? (Math.max(bg.r, bg.g, bg.b) - Math.min(bg.r, bg.g, bg.b)) / 255 : 0;
    var pos = cs.position;
    var rect = null;
    function getRect() {
      if (!rect) rect = el.getBoundingClientRect ? el.getBoundingClientRect() : { width: 0, height: 0, top: 999 };
      return rect;
    }

    var bf = cs.backdropFilter || cs.webkitBackdropFilter || "none";
    if (bf !== "none" && bf !== "") {
      if (bg && bg.a > 0.05 && bgLum > 0.35) { attrs["data-noir-glass"] = "1"; hasWrite = true; }
    } else if (pos === "fixed" || pos === "sticky") {
      if (tag === "header" || tag === "nav" || el.getAttribute("role") === "banner" || /header|nav|toolbar|topbar|masthead/i.test(clsStr + " " + (el.id || ""))) {
        var hr = getRect();
        if (hr.top <= 120 && hr.height >= 28 && hr.height <= 160 && hr.width >= vw * 0.5 && (!bg || bg.a < 0.78) && headerShowsContent(el, hr)) {
          attrs["data-noir-header-opaque"] = "1"; hasWrite = true;
        } else if (el.getAttribute("data-noir-header-opaque") === "1" && !headerShowsContent(el, hr)) {
          removeAttrs.push("data-noir-header-opaque"); hasWrite = true;
        }
      }
    }

    // Classifier (E): CSS Mask Image dark icon & hero/brand wordmark fill
    var maskImg = cs.webkitMaskImage || cs.maskImage || "none";
    if (maskImg && maskImg !== "none" && bg && bg.a >= 0.5 && bgLum < 0.25) {
      var mr = getRect();
      var maskTextOk = !hasDirectText(el) || hasOnlyVisuallyHiddenText(el, cs, win, passCtx);
      // Beyond icon size only IMAGE masks (url(): wordmarks) qualify; a gradient mask is a fade on a surface, and
      // #e5e5e5 on it would paint a light block.
      var maskIsImage = maskImg.indexOf("url(") !== -1 && maskImg.indexOf("gradient(") === -1;
      if (maskTextOk && mr.width >= 8 && mr.height >= 8 && ((mr.width <= 64 && mr.height <= 64) || (maskIsImage && mr.width <= 600 && mr.height <= 180))) { attrs["data-noir-mask-invert"] = "1"; hasWrite = true; }
    }

    // r10: small text-free controls — masked pseudo glyphs (back-to-top arrows, bookmark icons) and indicator dots
    // (carousel pagination) are FOREGROUND marks that Core paints with background polarity.
    if (!themeVars.isLightTheme && tag !== "html" && tag !== "body" && !hasDirectText(el) && el.childElementCount <= 3) {
      var gr = getRect();
      // Unrevealed (no layout yet, or scaled below the 4px gate in BOTH axes mid-reveal — live: 0.04x0.04 under
      // scale(); a 1px line keeps one long axis and is never noted): remember only plausible marks — a painted fill (dots) or a control tag (pseudo
      // glyph buttons) — with no visible text, so 0x0 wrappers (display:contents, empty spans) never fill the set.
      if (((gr.width < 1 || gr.height < 1) || (gr.width < 4 && gr.height < 4)) && cs.display !== "contents" && (tag === "a" || tag === "button" || (bg && bg.a > 0.02)) && (!(el.textContent && el.textContent.trim()) || hasOnlyVisuallyHiddenText(el, cs, win, passCtx))) noteUnrevealedSmall(el);
      // Icon-only controls with a visually hidden accessible label (.sr-only "Next", "Item 2") qualify too; the cheap
      // empty-text test short-circuits first, so text-free elements never pay the hidden-label style reads.
      // r13: + thin strips (one axis <= 32 px: collapsed-rail handles, 14 px x full height) for their pseudo glyphs.
      if (gr.width >= 4 && gr.height >= 4 && ((gr.width <= 96 && gr.height <= 96) || ((gr.width <= 32 || gr.height <= 32) && el.childElementCount === 0)) && (!(el.textContent && el.textContent.trim()) || hasOnlyVisuallyHiddenText(el, cs, win, passCtx))) {
        if (planSmallControlMarks(el, cs, bg, win, themeVars, passCtx, gr, attrs, removeAttrs, props)) hasWrite = true;
      }
    }
    // r13: masked glyphs (and, over media, borders) of labelled controls follow their label.
    if (!themeVars.isLightTheme && (tag === "a" || tag === "button" || tag === "summary" || el.getAttribute("role") === "button")) {
      var lgText = el.textContent ? el.textContent.trim() : "";
      if (lgText && lgText.length <= 40) {
        var lgr = getRect();
        if (lgr.width >= 8 && lgr.height >= 8 && lgr.height <= 140 && !hasOnlyVisuallyHiddenText(el, cs, win, passCtx) && planLabelGlyphs(el, cs, win, themeVars, passCtx, lgr, attrs, removeAttrs)) hasWrite = true;
      }
    }

    // Legacy CSS sprite-sheet buttons/tabs (e.g. repeat-x or negative-offset sprite url() behind visible text)
    if (cs.backgroundImage && cs.backgroundImage.indexOf("url(") !== -1 && cs.backgroundImage.indexOf("data:image/svg+xml") === -1) {
      var sbr = getRect();
      if (sbr.height >= 16 && sbr.height <= 56 && sbr.width >= 40 && sbr.width <= 460) {
        var sbHasText = (hasDirectText(el) || (el.textContent && el.textContent.trim().length > 0)) && !hasOnlyVisuallyHiddenText(el, cs, win, passCtx);
        if (sbHasText) {
          var sbRep = String(cs.backgroundRepeat || "");
          var sbSp = parseSpriteOffsetPx(String(cs.backgroundPosition || "").trim());
          // A real sprite sits at a NEGATIVE offset (a slice of a sheet) or repeats a gradient strip across the whole box.
          // A positive offset is an inline icon (link/bullet icon at 0 4px), and a repeat-x anchored at the bottom is a
          // dotted underline: neither is a button, and background-image:none would delete them.
          var sbPosY = String(cs.backgroundPositionY || "").trim().toLowerCase();
          var sbBottom = sbPosY === "100%" || sbPosY === "bottom" || /^calc\(100%/.test(sbPosY);
          var sbNegSprite = !!(sbSp && (sbSp.sx > 0 || sbSp.sy > 0));
          var sbStrip = (sbRep.indexOf("repeat-x") !== -1 || sbRep.indexOf("repeat-y") !== -1) && !sbBottom;
          if (sbNegSprite || sbStrip) {
            attrs["data-noir-sprite-btn"] = "1"; hasWrite = true;
            var sbUrl = firstBackgroundUrl(cs.backgroundImage);
            if (sbUrl && el.children && el.children.length) {
              for (var sbi = 0; sbi < el.children.length && sbi < 8; sbi++) {
                var sbCh = el.children[sbi];
                if (!sbCh || sbCh.nodeType !== 1 || (sbCh.textContent && sbCh.textContent.trim().length > 0)) continue;
                var sbChCs = getPassCS(sbCh, win, passCtx);
                if (sbChCs && firstBackgroundUrl(sbChCs.backgroundImage) === sbUrl) {
                  var sbChR = sbCh.getBoundingClientRect ? sbCh.getBoundingClientRect() : null;
                  if (!sbChR || (sbChR.width <= 48 && sbChR.height <= 48)) writeQueue.push({ el: sbCh, attrs: { "data-noir-sprite-cap": "1" } });
                }
              }
            }
          }
        }
      }
    }

    var mbm = cs.mixBlendMode || "normal", bbm = cs.backgroundBlendMode || "normal";
    if (mbm === "multiply" || mbm === "darken" || mbm === "difference" || mbm === "exclusion" || bbm === "multiply" || bbm === "darken") {
      attrs["data-noir-blend-reset"] = "1"; hasWrite = true;
    }

    if (cs.columnRuleStyle && cs.columnRuleStyle !== "none" && (parseFloat(cs.columnRuleWidth) || 0) >= 0.5) {
      var crCol = parseColor(cs.columnRuleColor);
      if (crCol && (relativeLuminance(crCol) > 0.7 || contrastRatio(crCol, themeVars.bgRgb) < 2.2)) {
        attrs["data-noir-colrule"] = "1"; hasWrite = true;
      }
    }
    if (tag === "table" && cs.borderCollapse === "collapse") { attrs["data-noir-table-collapse"] = "1"; hasWrite = true; }
    if (cs.borderImageSource && cs.borderImageSource !== "none") { attrs["data-noir-border-img-reset"] = "1"; hasWrite = true; }
    if (hasLightTextShadow(cs.textShadow)) { attrs["data-noir-strip-shadow"] = "1"; hasWrite = true; }

    // Classifier (C): Selected / Active Controls (3 archetypes + peer-group AlreadyDistinct gate)
    if (themeVars.isTrueBlack) {
      var selArchetype = classifySelectedControlArchetype(el, tag, clsStr, cs, getRect, win, themeVars, passCtx);
      if (selArchetype) {
        attrs["data-noir-selected"] = selArchetype;
        removeAttrs.push("data-noir-surface", "data-noir-rel-surface", "data-noir-rel-edge", "data-noir-text");
        writeQueue.push({ el: el, attrs: attrs, removeAttrs: removeAttrs });
        return true;
      } else if (el.hasAttribute("data-noir-selected")) {
        removeAttrs.push("data-noir-selected", "data-noir-surface", "data-noir-rel-surface", "data-noir-rel-edge", "data-noir-text");
        writeQueue.push({ el: el, attrs: attrs, removeAttrs: removeAttrs });
        return true;
      }
    }

    // Classifier (B): Composite input nesting guard (depth <= 10, containment ratio, zero height cap)
    var roleLow = (el.getAttribute("role") || "").toLowerCase();
    var isTextInputLike = (tag === "input" && !/^(hidden|checkbox|radio|range|color|file|submit|button|reset|image)$/i.test(el.type || "text")) || tag === "textarea" || el.getAttribute("contenteditable") === "true" || roleLow === "combobox" || roleLow === "textbox";
    var bwTop0 = parseFloat(cs.borderTopWidth) || 0, bwLeft0 = parseFloat(cs.borderLeftWidth) || 0;
    var hasOwnBorder = (bwTop0 >= 0.5 && cs.borderTopStyle !== "none") || (bwLeft0 >= 0.5 && cs.borderLeftStyle !== "none");
    var compositeShell = (isTextInputLike && !hasOwnBorder) ? findCompositeControlShell(el, win, passCtx) : null;
    var isNestedPillInput = !!compositeShell;
    /*__NOIR_DEV_FORENSICS_START__*/
    try {
      var devWatch = document.documentElement.getAttribute("data-noir-dev-watch");
      if (devWatch && el.matches(devWatch)) {
        var dp = el.parentElement, chain = [];
        for (var dd = 0; dp && dd < 3; dd++) { var dcs = win.getComputedStyle(dp); var drr = dp.getBoundingClientRect(); chain.push((dp.className || dp.tagName) + " bg=" + dcs.backgroundColor + " rad=" + dcs.borderTopLeftRadius + " sh=" + (dcs.boxShadow || "").slice(0, 24) + " " + Math.round(drr.width) + "x" + Math.round(drr.height)); dp = dp.parentElement; }
        var der = el.getBoundingClientRect();
        devPassLog({ ev: "watch", t: Math.round(performance.now()), textLike: isTextInputLike, ownBorder: hasOwnBorder, shell: compositeShell ? (compositeShell.className || compositeShell.tagName) : null, elRect: Math.round(der.width) + "x" + Math.round(der.height), bg: cs.backgroundColor, chain: chain, noirInit: !!document.querySelector("style.noir-init:not([disabled])") });
      }
    } catch (_) {}
    /*__NOIR_DEV_FORENSICS_END__*/
    if (isNestedPillInput) {
      attrs["data-noir-input-transparent"] = "1";
      if (cs.backgroundImage && cs.backgroundImage.indexOf("gradient(") !== -1 && cs.backgroundImage.indexOf("url(") === -1 && !isGradientFadeOut(cs.backgroundImage)) {
        attrs["data-noir-bg-grad"] = "1";
      }
      removeAttrs.push("data-noir-surface", "data-noir-rel-surface");
      hasWrite = true;
      var mid = el.parentElement;
      for (var md = 0; mid && mid !== compositeShell && md < 10; md++) {
        try {
          var mcs = getPassCS(mid, win, passCtx);
          var mbg = mcs ? parseColor(mcs.backgroundColor) : null;
          var hasMidGrad = !!(mcs && mcs.backgroundImage && mcs.backgroundImage !== "none" && mcs.backgroundImage.indexOf("gradient(") !== -1 && mcs.backgroundImage.indexOf("url(") === -1);
          if ((mbg && mbg.a >= 0.05) || hasMidGrad) {
            var midAttrs = { "data-noir-input-transparent": "1" };
            var midRem = ["data-noir-surface", "data-noir-rel-surface"];
            if (hasMidGrad) midAttrs["data-noir-bg-grad"] = "1";
            else midRem.push("data-noir-bg-grad");
            writeQueue.push({ el: mid, attrs: midAttrs, removeAttrs: midRem });
          }
        } catch (_) {}
        mid = mid.parentElement;
      }
    }

    // Classifier (A) & (B): Escaped light surfaces & directional fade masks
    // A background painted through mask-image is icon/glyph INK (Core Noir Patch 2 already gives it text
    // polarity), never a surface: classifying it as a light surface would paint the icon black-on-black.
    var isMaskedInk = !!(maskImg && maskImg !== "none");
    var isFadeMask = !isMaskedInk && isGradientFadeOut(cs.backgroundImage);
    var lightGrad = !isFadeMask && !isMaskedInk && hasLightGradient(cs.backgroundImage);
    var lightInset = hasLightInsetShadow(cs.boxShadow);
    var isLightBg = !isMaskedInk && !!(bg && bg.a >= 0.45 && bgLum > LIGHT_BG_LUMINANCE);
    var isSkeleton = lightGrad && /skeleton|shimmer|placeholder|loading/i.test(clsStr + " " + (el.getAttribute("aria-label") || ""));
    var isTintedCallout = !!(isLightBg && bgSat > 0.15 && bgLum > 0.72 && getRect().width >= 120 && getRect().height >= 28);
    var plannedSurfaceBg = isNestedPillInput ? getEffectiveBackground(compositeShell, win, themeVars.bgRgb, passCtx) : bg;

    if (isFadeMask) {
      var fadeShell = compositeShell || findCompositeControlShell(el, win, passCtx);
      var parentFadeBg = getEffectiveBackground(el.parentElement, win, themeVars.bgRgb, passCtx);
      var useFadeShell = !!(fadeShell && (!el.parentElement || el.parentElement.hasAttribute("data-noir-input-transparent") || relativeLuminance(parentFadeBg) < 0.008));
      var fadeBg = useFadeShell ? getEffectiveBackground(fadeShell, win, themeVars.bgRgb, passCtx) : parentFadeBg;
      props["--noir-enh-fade-grad"] = rewriteFadeOutGradient(cs.backgroundImage, fadeBg);
      attrs["data-noir-fade-mask"] = "1"; hasWrite = true;
    } else if (isSkeleton) {
      attrs["data-noir-skeleton"] = "1"; hasWrite = true;
    } else if (isTintedCallout) {
      var tint = makeOledCalloutTint(bg);
      props["--noir-enh-callout-bg"] = tint.bg;
      props["--noir-enh-callout-border"] = tint.border;
      attrs["data-noir-callout"] = "1"; hasWrite = true;
      plannedSurfaceBg = parseColor(tint.bg);
    } else if (!isNestedPillInput && (isLightBg || lightGrad || lightInset)) {
      var isOverlayRole = tag === "dialog" || roleLow === "dialog" || roleLow === "alertdialog" || roleLow === "menu" || roleLow === "listbox" || roleLow === "tooltip" || el.hasAttribute("popover");
      var rr0 = getRect();
      var isFullVpDrawer = isOverlayRole && rr0.width >= vw * 0.95 && rr0.height >= vh * 0.90;
      var isPartialSlideOver = isOverlayRole && !isFullVpDrawer && rr0.height >= vh * 0.85 && rr0.width < vw * 0.95;
      var isCompactOverlay = isOverlayRole && !isFullVpDrawer && !isPartialSlideOver;
      if (isPartialSlideOver) {
        attrs["data-noir-drawer"] = "partial"; hasWrite = true;
        plannedSurfaceBg = plannedSurfaceRgb("drawer", themeVars);
      } else {
        var surf = (tag === "html" || tag === "body" || tag === "main") ? "base" :
          isCompactOverlay ? "overlay" :
          (isTextInputLike || tag === "select") ? "input" :
          (tag === "button" || roleLow === "button") ? "button" : "card";
        attrs["data-noir-surface"] = surf; hasWrite = true;
        plannedSurfaceBg = plannedSurfaceRgb(surf, themeVars);
      }
      if (lightGrad) attrs["data-noir-bg-grad"] = "1";
      if (lightInset) attrs["data-noir-inset-shadow"] = "1";
    }

    // Classifier (F): Relational Elevation & Full-Viewport Drawer Guard
    if (themeVars.isTrueBlack && !isInsideMath(el, passCtx) && !isNestedPillInput && tag !== "html" && tag !== "body" && tag !== "main") {
      var roleStr = roleLow;
      var isFormField = (tag === "input" || tag === "select" || tag === "textarea") && !isNestedPillInput;
      // Only an overlay that paints its OWN fill is a surface to elevate: a transparent role=menu list (live: nike.com
      // header category menubar) got Noir's edge colour + ring, drawing boxes the author never had.
      var isFloatingOverlay = (tag === "dialog" || roleStr === "dialog" || roleStr === "menu" || roleStr === "listbox" || el.hasAttribute("popover")) && !!(bg && bg.a >= 0.5);
      var hasDropShadow = (cs.boxShadow && cs.boxShadow !== "none" && cs.boxShadow.indexOf("inset") === -1) || (cs.filter && cs.filter.indexOf("drop-shadow") !== -1);
      var isOpaqueShadowCard = hasDropShadow && (pos === "absolute" || pos === "fixed") && tag !== "button" && tag !== "a" && roleStr !== "button" && !!(bg && bg.a >= 0.72);
      // In-flow cards (bento/KPI tiles: rounded, padded, shadowed): on true black the light-mode shadow is invisible
      // and Core paints card + page the same #000, so the grid structure vanishes. Card-sized only (<= 40% of the
      // viewport), never page columns or wrappers.
      if (!isOpaqueShadowCard && hasDropShadow && !!(bg && bg.a >= 0.72) && tag !== "button" && tag !== "a" && tag !== "img" && roleStr !== "button" &&
          (parseFloat(cs.borderTopLeftRadius) || 0) >= 4 && (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingLeft) || 0) >= 16) {
        var rc = getRect();
        if (rc.width >= 60 && rc.height >= 40 && rc.width * rc.height <= vw * vh * 0.4) isOpaqueShadowCard = true;
      }
      var isCodeSurface = tag === "pre";
      // Borderless ghost icon buttons stay transparent! Only opaque dark-filled CTA buttons with text get subtle elevation
      // Filled icon buttons (opaque, small, square-ish: carousel arrows, avatar/menu circles) collapse the same way.
      var rIcon = getRect();
      var isIconSized = rIcon.width >= 24 && rIcon.height >= 24 && rIcon.width <= 64 && rIcon.height <= 64 && Math.abs(rIcon.width - rIcon.height) <= 12;
      var isOpaqueCollapsedBtn = (tag === "button" || roleStr === "button") && !!(bg && bg.a >= 0.72 && bgLum < 0.08) && (hasDirectText(el) || !!(el.textContent && el.textContent.trim().length > 0) || isIconSized);
      // r13: the same collapse for (a) a BUTTON-SHAPED LINK — own fill, rounded, padded, short label (live: apple.com
      // "Buy" pill, author #1d1d1f on a light hero -> page black, shape gone) — and (b) a translucent icon-button PLATE
      // (live: apple.com/airpods-max gallery paddles, author rgba(210,210,215,.64) -> rgba(17,17,17,.64) on black).
      if (!isOpaqueCollapsedBtn && bg && bgLum < 0.08 && tag !== "html" && tag !== "body") {
        var btnLabel = el.textContent ? el.textContent.trim() : "";
        if (tag === "a" && bg.a >= 0.72 && btnLabel.length > 0 && btnLabel.length <= 32 && (parseFloat(cs.borderTopLeftRadius) || 0) >= 6 &&
            (parseFloat(cs.paddingLeft) || 0) >= 8 && (parseFloat(cs.paddingRight) || 0) >= 8 && el.childElementCount <= 3) isOpaqueCollapsedBtn = true;
        else if ((tag === "button" || roleStr === "button") && bg.a >= 0.5 && isIconSized && (parseFloat(cs.borderTopLeftRadius) || 0) >= 8) isOpaqueCollapsedBtn = true;
      }
      // A transparent border (common for "reserve the active border width") is no visible edge: treat as borderless.
      var ownBorderVisible = hasOwnBorder && (function () {
        var bc0 = parseColor(bwTop0 >= 0.5 && cs.borderTopStyle !== "none" ? cs.borderTopColor : cs.borderLeftColor);
        return !!(bc0 && bc0.a >= 0.2);
      })();

      if (ownBorderVisible) {
        var bColor = parseColor(bwTop0 >= 0.5 && cs.borderTopStyle !== "none" ? cs.borderTopColor : cs.borderLeftColor);
        if (bColor && bColor.a >= 0.2) {
          var bEffBg = getEffectiveBackground(el.parentElement || el, win, themeVars.bgRgb, passCtx);
          var bRatio = contrastRatio(bColor, bEffBg);
          var br = getRect();
          var isSmallControlBox = br.width >= 12 && br.width <= 30 && br.height >= 12 && br.height <= 30 && Math.abs(br.width - br.height) <= 6 && (!bg || bg.a < 0.5 || bgLum < 0.12) && !!(el.closest && el.closest('label, button, [role="checkbox"], [role="radio"], [role="switch"], [class*="check" i], [class*="radio" i], [class*="option" i], [class*="toggle" i]'));
          if (isSmallControlBox && bRatio < 3.0) { attrs["data-noir-control"] = "box"; hasWrite = true; }
          else if (bRatio < 2.0 && (br.width >= 24 || br.height >= 24)) { attrs["data-noir-border"] = "salient"; hasWrite = true; }
        }
      } else if (isFormField || isFloatingOverlay || isCodeSurface || isOpaqueCollapsedBtn || isOpaqueShadowCard) {
        var rr = getRect();
        var isFullViewportOverlay = (isFloatingOverlay || isOpaqueShadowCard) && (rr.width >= vw * 0.95 && rr.height >= vh * 0.90);
        var isPartialDrawer = isFloatingOverlay && !isFullViewportOverlay && rr.height >= vh * 0.85 && rr.width < vw * 0.95;
        if (isPartialDrawer) {
          attrs["data-noir-drawer"] = "partial"; hasWrite = true;
        } else if (!isFullViewportOverlay && (isIconSized || (rr.width >= 32 && rr.height >= 20)) && rr.width < vw * 0.96 && (!isOpaqueCollapsedBtn || (rr.width >= 60 && rr.height >= 28) || isIconSized)) {
          var parentBg = getEffectiveBackground(el.parentElement, win, themeVars.bgRgb, passCtx);
          var elBg = (plannedSurfaceBg && plannedSurfaceBg.a >= 0.5) ? plannedSurfaceBg : parentBg;
          if (relativeLuminance(parentBg) < 0.08 && contrastRatio(elBg, parentBg) < RELATIONAL_MIN_SEP) {
            if (isFloatingOverlay) attrs["data-noir-rel-edge"] = "1";
            else attrs["data-noir-rel-surface"] = "1";
            hasWrite = true;
          }
        }
      }
    }

    // Pseudo-elements on positioned/clipped containers
    if ((tag === "div" || tag === "section" || tag === "article" || tag === "header" || tag === "footer") && (pos === "relative" || pos === "absolute" || pos === "fixed" || pos === "sticky" || cs.overflow === "hidden")) {
      try {
        var bCs = win.getComputedStyle(el, "::before");
        if (bCs && bCs.content && bCs.content !== "none") {
          if (isGradientFadeOut(bCs.backgroundImage)) {
            props["--noir-enh-fade-before"] = rewriteFadeOutGradient(bCs.backgroundImage, getEffectiveBackground(el, win, themeVars.bgRgb, passCtx));
            attrs["data-noir-pseudo-before"] = "fade"; hasWrite = true;
          } else {
            var bBg = parseColor(bCs.backgroundColor);
            if (isPseudoGlyph(bCs)) { /* masked / url() icon glyph (chevron, arrow): keep its foreground paint */ }
            else if ((bBg && bBg.a >= 0.5 && relativeLuminance(bBg) > LIGHT_PSEUDO_LUMINANCE) || hasLightGradient(bCs.backgroundImage)) {
              attrs["data-noir-pseudo-before"] = "1"; hasWrite = true;
            } else if (isDarkMarkOnDark(bBg, bCs.opacity, el, win, themeVars, passCtx, getRect)) {
              attrs["data-noir-pseudo-before"] = "mark"; hasWrite = true;
            }
          }
        }
        var aCs = win.getComputedStyle(el, "::after");
        if (aCs && aCs.content && aCs.content !== "none") {
          if (isGradientFadeOut(aCs.backgroundImage)) {
            props["--noir-enh-fade-after"] = rewriteFadeOutGradient(aCs.backgroundImage, getEffectiveBackground(el, win, themeVars.bgRgb, passCtx));
            attrs["data-noir-pseudo-after"] = "fade"; hasWrite = true;
          } else {
            var aBg = parseColor(aCs.backgroundColor);
            if (isPseudoGlyph(aCs)) { /* masked / url() icon glyph (chevron, arrow): keep its foreground paint */ }
            else if ((aBg && aBg.a >= 0.5 && relativeLuminance(aBg) > LIGHT_PSEUDO_LUMINANCE) || hasLightGradient(aCs.backgroundImage)) {
              attrs["data-noir-pseudo-after"] = "1"; hasWrite = true;
            } else if (isDarkMarkOnDark(aBg, aCs.opacity, el, win, themeVars, passCtx, getRect)) {
              attrs["data-noir-pseudo-after"] = "mark"; hasWrite = true;
            }
          }
        }
      } catch (_) {}
    }

    // The same thin dark mark painted by the element itself (positioned, empty: overlay scroll thumbs, indicators).
    if (pos === "absolute" && !el.firstElementChild && !hasDirectText(el) && isDarkMarkOnDark(bg, "1", el, win, themeVars, passCtx, getRect)) {
      attrs["data-noir-mark"] = "1"; hasWrite = true;
    }

    // WCAG 2.1 AA text floor (alpha-, opacity- and gradient-aware; skips Light-Mat Overlay-managed nodes)
    if (planTextContrast(el, tag, cs, win, themeVars, plannedSurfaceBg, attrs, removeAttrs, props, writeQueue, passCtx)) hasWrite = true;

    if (hasWrite || removeAttrs.length) {
      writeQueue.push({ el: el, attrs: attrs, removeAttrs: removeAttrs, props: props });
    }
    return true;
  }

  // --- Phase B (WRITE-ONLY): Flush planned mutations (sync inside current rAF when read phase is done, zero layout thrash) ---
  // Safety net for protected subtrees (QR codes) that Core Noir's inline manager styled before they were
  // classified: drop its [data-noir-inline-*] markers so the `[data-noir-inline-X] { X: var(...) !important }`
  // rules stop matching and the original presentation attributes paint again. Only data attributes are
  // removed (never `style`), so Core's inline MutationObserver is not re-triggered.
  function releaseCoreInlineOverrides(rootEl) {
    try {
      var nodes = [rootEl];
      if (rootEl.querySelectorAll) {
        var sub = rootEl.querySelectorAll("*");
        for (var s = 0; s < sub.length && s < 800; s++) nodes.push(sub[s]);
      }
      for (var n = 0; n < nodes.length; n++) {
        var at = nodes[n].attributes;
        if (!at) continue;
        for (var a = at.length - 1; a >= 0; a--) {
          var nm = at[a].name;
          if (nm.indexOf("data-noir-inline-") === 0) nodes[n].removeAttribute(nm);
        }
      }
    } catch (_) {}
  }

  // Attributes whose CSS changes the colour or the surface that descendant text is painted on.
  var CONTRAST_AFFECTING_ATTRS = ["data-noir-text", "data-noir-surface", "data-noir-callout", "data-noir-drawer", "data-noir-rel-surface",
    "data-noir-rel-edge", "data-noir-bg-grad", "data-noir-input-transparent", "data-noir-skeleton", "data-noir-glass",
    "data-noir-header-opaque", "data-noir-timg-bg", "data-noir-timg-slot", "data-noir-selected"];
  function writeChangesDescendantContrast(attrs) {
    for (var i = 0; i < CONTRAST_AFFECTING_ATTRS.length; i++) if (attrs[CONTRAST_AFFECTING_ATTRS[i]]) return true;
    return false;
  }

  function applyWriteQueueNow(writeQueue, themeVars, passId) {
    if (!writeQueue.length) return;
    if (passId && passId !== activePassId) { if (active) requeueSupersededWrites(writeQueue); return; }
    isFlushingWrites = true;
    var textRecheck = false;
    var bgMatTouched = false;
    /*__NOIR_DEV_FORENSICS_START__*/
    devPerfStats.writesFlushed += writeQueue.length;
    /*__NOIR_DEV_FORENSICS_END__*/
    try {
      for (var i = 0; i < writeQueue.length; i++) {
        var item = writeQueue[i];
        var el = item.el;
        if (!el) continue;
        if (item.svgStyleNew !== undefined) {
          el.setAttribute("data-noir-orig-svg-style", item.svgStyleOrig);
          el.textContent = item.svgStyleNew;
          continue;
        }
        if (item.removeAttrs) {
          for (var r = 0; r < item.removeAttrs.length; r++) {
            if (item.removeAttrs[r] === "data-noir-selected") activeSelectedNodes.delete(el);
            el.removeAttribute(item.removeAttrs[r]);
          }
        }
        /*__NOIR_DEV_FORENSICS_START__*/
        try { var dwa = document.documentElement.getAttribute("data-noir-dev-watch"); if (dwa && el.matches && el.matches(dwa)) devPassLog({ ev: "apply", t: Math.round(performance.now()), attrs: item.attrs || null, removeAttrs: item.removeAttrs || null }); } catch (_) {}
        /*__NOIR_DEV_FORENSICS_END__*/
        if (item.attrs) {
          var keys = Object.keys(item.attrs);
          for (var k = 0; k < keys.length; k++) {
            if (keys[k] === "data-noir-selected" && item.attrs[keys[k]]) activeSelectedNodes.add(el);
            if (el.getAttribute(keys[k]) !== item.attrs[keys[k]]) el.setAttribute(keys[k], item.attrs[keys[k]]);
          }
        }
        if (item.props && el.style) {
          var pkeys = Object.keys(item.props);
          for (var p = 0; p < pkeys.length; p++) el.style.setProperty(pkeys[p], item.props[pkeys[p]]);
          var cStr = typeof el.className === "string" ? el.className : "";
          var elTag = el.tagName ? el.tagName.toLowerCase() : "";
          nodeAuditSig.set(el, computeNodeAuditSig(el, elTag, cStr));
        }
        if (item.releaseCoreInline) releaseCoreInlineOverrides(el);
        if (item.bgCutoutKind !== undefined) {
          try { applyBgCutoutKind(el, item.bgCutoutKind); if (el.hasAttribute("data-noir-timg-bg")) bgMatTouched = true; } catch (_) {}
        }
        if (item.attrs && el.querySelectorAll && writeChangesDescendantContrast(item.attrs)) {
          // Descendant text was read BEFORE this write landed — it now inherits a new colour (text boost) or sits
          // on a new surface (surface/callout/drawer/mat/transparency writes). Re-check it (excluding `el` itself).
          var tkids = el.querySelectorAll("*");
          for (var tk = 0, tq = 0; tk < tkids.length; tk++) {
            if (!hasDirectText(tkids[tk])) continue;
            if (tq >= 200) { fullScanNeeded = true; textRecheck = true; break; }
            nodeAuditSig.delete(tkids[tk]); dirtyAttrNodes.add(tkids[tk]); tq++; textRecheck = true;
          }
        }
        if (item.syncSwatchCohort) { scheduleSwatchCohortSync(el, item.syncSwatchCohort); }
        if (item.frameDoc && item.frameWin) {
          var fs = item.frameDoc.documentElement && item.frameDoc.documentElement.style;
          if (fs) {
            fs.setProperty("--noir-base-bg", themeVars.bg);
            fs.setProperty("--noir-base-text", themeVars.text);
            fs.setProperty("--noir-base-border", themeVars.border);
          }
          repairRoot(item.frameDoc, item.frameWin, themeVars, false, null, null, passId);
        }
      }
      var touchedMat = false;
      for (var m = 0; m < writeQueue.length; m++) {
        var wa = writeQueue[m].attrs;
        if (wa && (wa["data-noir-timg"] || wa["data-noir-timg-slot"])) { touchedMat = true; break; }
      }
      if (touchedMat || bgMatTouched) scheduleLightMatOverlaySync(document, window);
    } finally { isFlushingWrites = false; }
    if (textRecheck && active) scheduleRepair(fullScanNeeded);
  }

  var hasActiveLightMats = false;

  // Contrast-Aware Light-Mat Overlay Pass:
  // Stops opaque-dark-ancestor check at the Lowest Common Ancestor containing matEl (so Noir-darkened #000 tile wrappers BEHIND the light mat never falsely hide overlays like '6 colors' or back arrows!), while tagging opaque dark buttons ON TOP of the mat ('3D VIEW', 'TRY THEM ON') with data-noir-dark-btn="1".
  function getCachedCs(el, win, cache) {
    if (!el || !win || !win.getComputedStyle) return null;
    if (cache && cache.cs.has(el)) return cache.cs.get(el);
    var cs = null;
    try { cs = win.getComputedStyle(el); } catch (_) {}
    if (cache) cache.cs.set(el, cs);
    return cs;
  }
  function getCachedRect(el, cache) {
    if (!el || !el.getBoundingClientRect) return null;
    if (cache && cache.rect.has(el)) return cache.rect.get(el);
    var r = null;
    try { r = el.getBoundingClientRect(); } catch (_) {}
    if (cache) cache.rect.set(el, r);
    return r;
  }

  // An opaque surface between a text and the mat means the text is painted on THAT surface, not on the mat.
  // Returns the dark surface element (handled as a dark button), OVERLAY_ON_LIGHT_SURFACE for a light opaque
  // ANCESTOR (the text's own badge background is fine to ink), or null when the text really sits on the mat.
  // (Live: stripe.com mock-up cards — white at overlay time, darkened later — were inked #111 and ended on black.)
  var OVERLAY_ON_LIGHT_SURFACE = { lightSurface: true };
  function findOpaqueDarkOverlayAncestor(el, matEl, stopAt, win, cache) {
    var cur = el;
    for (var d = 0; cur && cur !== stopAt && cur.nodeType === 1 && d < 10; d++) {
      if (cur === matEl || (cur.contains && cur.contains(matEl))) break;
      var cs = getCachedCs(cur, win, cache);
      var bg = cs ? parseColor(cs.backgroundColor) : null;
      if (bg && bg.a >= 0.65 && relativeLuminance(bg) < 0.25) return cur;
      if (bg && bg.a >= 0.65 && cur !== el) return OVERLAY_ON_LIGHT_SURFACE;
      cur = cur.parentElement;
    }
    return null;
  }

  function isOverflowClipped(cs) {
    if (!cs) return false;
    var ov = String(cs.overflow || "").toLowerCase();
    var ovx = String(cs.overflowX || "").toLowerCase();
    var ovy = String(cs.overflowY || "").toLowerCase();
    return ov === "hidden" || ov === "clip" || ov === "auto" || ov === "scroll" ||
      ovx === "hidden" || ovx === "clip" || ovx === "auto" || ovx === "scroll" ||
      ovy === "hidden" || ovy === "clip" || ovy === "auto" || ovy === "scroll";
  }

  // Intersect an element's layout rect with all overflow-clipping ancestors so off-screen carousel slides (e.g. Swiper Slide 2..N) NEVER bleed geometrically onto sibling columns!
  function getVisibleClippedRect(el, win, cache) {
    if (!el || !el.getBoundingClientRect) return null;
    if (cache && cache.clipped.has(el)) return cache.clipped.get(el);
    var r = getCachedRect(el, cache);
    if (!r) return null;
    var w = r.width || 0, h = r.height || 0;
    if (w <= 0 || h <= 0) {
      var emptyR = { left: r.left || 0, top: r.top || 0, right: r.left || 0, bottom: r.top || 0, width: 0, height: 0, hasLayout: false };
      if (cache) cache.clipped.set(el, emptyR);
      return emptyR;
    }
    var left = r.left || 0, top = r.top || 0;
    var right = r.right !== undefined ? r.right : (left + w);
    var bottom = r.bottom !== undefined ? r.bottom : (top + h);
    var selfCs = getCachedCs(el, win, cache);
    if (selfCs && selfCs.position === "fixed") {
      var fixedR = { left: left, top: top, right: right, bottom: bottom, width: w, height: h, hasLayout: true };
      if (cache) cache.clipped.set(el, fixedR);
      return fixedR;
    }
    var cur = el.parentElement;
    for (var d = 0; cur && cur.nodeType === 1 && d < 12; d++) {
      var t = cur.tagName ? cur.tagName.toLowerCase() : "";
      if (t === "body" || t === "html") break;
      var cs = getCachedCs(cur, win, cache);
      if (isOverflowClipped(cs) && cur.getBoundingClientRect) {
        var pr = getCachedRect(cur, cache);
        var pw = pr ? (pr.width || 0) : 0, ph = pr ? (pr.height || 0) : 0;
        if (pw > 0 && ph > 0) {
          var pL = pr.left || 0, pT = pr.top || 0;
          var pR = pr.right !== undefined ? pr.right : (pL + pw);
          var pB = pr.bottom !== undefined ? pr.bottom : (pT + ph);
          left = Math.max(left, pL);
          top = Math.max(top, pT);
          right = Math.min(right, pR);
          bottom = Math.min(bottom, pB);
        }
      }
      cur = cur.parentElement;
    }
    var cw = Math.max(0, right - left);
    var ch = Math.max(0, bottom - top);
    var outR = { left: left, top: top, right: right, bottom: bottom, width: cw, height: ch, hasLayout: true };
    if (cache) cache.clipped.set(el, outR);
    return outR;
  }

  function rectsOverlapMat(ctrlRect, matRect, matEl, ctrl, cs) {
    var cw = ctrlRect ? (ctrlRect.width || 0) : 0;
    var ch = ctrlRect ? (ctrlRect.height || 0) : 0;
    var mw = matRect ? (matRect.width || 0) : 0;
    var mh = matRect ? (matRect.height || 0) : 0;
    if (cw > 0 && ch > 0 && mw > 0 && mh > 0) {
      var cRight = ctrlRect.right !== undefined ? ctrlRect.right : (ctrlRect.left + cw);
      var mRight = matRect.right !== undefined ? matRect.right : (matRect.left + mw);
      var cBottom = ctrlRect.bottom !== undefined ? ctrlRect.bottom : (ctrlRect.top + ch);
      var mBottom = matRect.bottom !== undefined ? matRect.bottom : (matRect.top + mh);
      var ix = Math.max(0, Math.min(cRight, mRight) - Math.max(ctrlRect.left, matRect.left));
      var iy = Math.max(0, Math.min(cBottom, mBottom) - Math.max(ctrlRect.top, matRect.top));
      var overlapRatio = (ix * iy) / (cw * ch);
      // Wide text/controls (> 140px) that straddle black canvas + mat must NOT be inked #111 across the black half.
      if (cw > 140) {
        if (overlapRatio < 0.78) return false;
        if (ctrlRect.left < matRect.left - 12 || cRight > mRight + 12) return false;
        return true;
      }
      return overlapRatio >= 0.55;
    }
    if (matEl.contains && matEl.contains(ctrl)) return true;
    // Only fall back to positioned-overlay heuristic in mock DOMs without layout metrics (when neither element has layout rects)
    if (matRect && matRect.hasLayout === false && ctrlRect && ctrlRect.hasLayout === false) {
      return !!(cs && (cs.position === "absolute" || cs.position === "fixed"));
    }
    return false;
  }

  var LIGHT_MAT_TEXT_SEL = 'span, p, div, li, h1, h2, h3, h4, h5, h6, label, strong, em, b, i, small, td, th, dt, dd, figcaption, blockquote, cite, time, code';
  // Author (pre-Noir) colour of text over editorial photos: Noir's own sheets are disabled and re-enabled in the same
  // synchronous task (no paint in between, so no flash) and verdicts are cached per element, so this costs two style
  // recalcs once per batch of new candidates. Core's inline-attribute rewrites are not undone (rare on such text).
  // Runs fn with every Noir stylesheet disabled, in one synchronous task (no paint in between, no flash): reads the
  // AUTHOR's computed values. Two style recalcs per call, so callers batch and cache.
  // enhanceRoots (r11): disable ONLY noir-enhance's own sheets in these roots (document / shadow roots), so reads see
  // CORE's computed values (e.g. a masked glyph's paint before our glyph tag repainted it).
  function withNoirSheetsOff(doc, fn, enhanceRoots) {
    var sheets = [];
    if (enhanceRoots) {
      for (var er = 0; er < enhanceRoots.length; er++) {
        try { var es = enhanceRoots[er].querySelectorAll("style[data-noir-enhance]"); for (var ei = 0; ei < es.length; ei++) sheets.push(es[ei]); } catch (_) {}
      }
    // r11: + enhance's CSS-variable override sheet: it pins author custom properties (live: persol
    // --bg-color-base-secondary: #000 !important), so leaving it on returned the DARKENED colour as the "author" one.
    } else sheets = doc.querySelectorAll("style.noir, style[data-noir-enhance], style[" + VAR_STYLE_ATTR + "], style[data-noir-prepaint], style[data-noir-layer-order]");
    var prev = [];
    var prevFlushing = isFlushingWrites;
    isFlushingWrites = true;
    try {
      for (var s0 = 0; s0 < sheets.length; s0++) { prev.push(sheets[s0].disabled); sheets[s0].disabled = true; }
      return fn();
    } finally {
      for (var s1 = 0; s1 < prev.length; s1++) { try { sheets[s1].disabled = prev[s1]; } catch (_) {} }
      try { if (headObserver && headObserver.takeRecords) headObserver.takeRecords(); } catch (_) {}
      isFlushingWrites = prevFlushing;
    }
  }

  // Author-read broker: every caller that needs AUTHOR (pre-Noir) computed values queues a job; one Noir-sheet toggle
  // serves all pending jobs, at most once per AUTHOR_READ_GAP_MS. Each toggle costs two full style recalcs (measured
  // r9: 25-50 ms on persol/nike/yahoo; persol made 45 toggles during load, 510 ms) — so it is batched, rate-limited and
  // runs in its own task, never inside a frame callback. job = { read: fn (sheets off), apply: fn (sheets on) }.
  // Gap backs off while a page keeps producing new candidates (hydrating grids): 600 ms, then 2 s once 3 toggles ran
  // within 10 s. Verdicts are cached per element and per structural signature, so steady state makes no toggles.
  // urgent = a verdict for text the user is looking at (raster ink, hero scrims): coalesced within ~100 ms, never
  // backed off — a 2 s wait left scroll-revealed captions white on light card art (live: apple.com highlights).
  var authorReadJobs = [], authorReadTimer = null, authorReadTimes = [], authorReadUrgentAt = 0;
  function requestAuthorRead(job, urgent) {
    authorReadJobs.push(job);
    var nowT = Date.now();
    while (authorReadTimes.length && nowT - authorReadTimes[0] > 10000) authorReadTimes.shift();
    var last = authorReadTimes.length ? authorReadTimes[authorReadTimes.length - 1] : 0;
    var wait = urgent ? Math.max(16, 100 - (nowT - last)) : Math.max(120, (authorReadTimes.length >= 3 ? 2000 : 600) - (nowT - last));
    if (authorReadTimer) {
      if (!urgent || (authorReadUrgentAt && authorReadUrgentAt <= nowT + wait)) return;
      clearTimeout(authorReadTimer);
    }
    authorReadUrgentAt = urgent ? nowT + wait : 0;
    authorReadTimer = setTimeout(flushAuthorReads, wait);
  }
  function flushAuthorReads() {
    authorReadTimer = null; authorReadUrgentAt = 0;
    var jobs = authorReadJobs.splice(0);
    if (!jobs.length || !active) return;
    authorReadTimes.push(Date.now());
    var ok = true;
    var authorJobs = [], coreJobs = [], coreRoots = [];
    for (var j = 0; j < jobs.length; j++) {
      if (!jobs[j].enhanceOnly) { authorJobs.push(jobs[j]); continue; }
      coreJobs.push(jobs[j]);
      var rs = [];
      try { rs = jobs[j].roots ? jobs[j].roots() : [document]; } catch (_) { rs = [document]; }
      for (var q = 0; q < rs.length; q++) if (coreRoots.indexOf(rs[q]) === -1) coreRoots.push(rs[q]);
    }
    function runAll(list) { for (var i = 0; i < list.length; i++) { try { list[i].read(); } catch (_) {} } }
    try {
      if (authorJobs.length) withNoirSheetsOff(document, function () { runAll(authorJobs); });
      if (coreJobs.length) withNoirSheetsOff(document, function () { runAll(coreJobs); }, coreRoots);
    } catch (_) { ok = false; }
    if (!ok || !active) return;
    for (var k = 0; k < jobs.length; k++) { try { jobs[k].apply(); } catch (_) {} }
  }

  // Colour swatches must show the product's real colour (Core darkened stylesheet-coloured ones: red 220 -> 174,
  // white -> black). The author colour is read once per swatch (batched) and pinned via a custom property.
  var swatchAuthorDone = new WeakSet(), pendingSwatchAuthor = [];
  function queueSwatchAuthorColour(el) {
    if (swatchAuthorDone.has(el)) return;
    swatchAuthorDone.add(el);
    pendingSwatchAuthor.push(el);
    if (pendingSwatchAuthor.length === 1) {
      var els = null, cols = [];
      requestAuthorRead({
        read: function () {
          els = pendingSwatchAuthor.splice(0);
          for (var i = 0; i < els.length; i++) { var scs0 = els[i].isConnected ? window.getComputedStyle(els[i]) : null; cols.push(scs0 ? { c: scs0.backgroundColor, i: scs0.backgroundImage } : null); }
        },
        apply: function () { if (els && els.length) applySwatchAuthorColours(els, cols); }
      });
    }
  }
  function applySwatchAuthorColours(els, cols) {
    var prevFlush = isFlushingWrites;
    isFlushingWrites = true;
    try {
      for (var k = 0; k < els.length; k++) {
        if (!cols[k] || !els[k].isConnected) continue;
        var c = parseColor(cols[k].c), grad = isGradientOnlyImage(cols[k].i);
        if (grad) {
          // Author gradient stops are the colour data: pin the whole image (plus any opaque author base colour).
          els[k].style.setProperty("--noir-enh-swatch-bgi", cols[k].i);
          if (c && c.a >= 0.6) els[k].style.setProperty("--noir-enh-swatch-bg", cols[k].c);
          els[k].setAttribute("data-noir-swatch-bg", "2");
          continue;
        }
        if (!c || c.a < 0.6) continue;
        els[k].style.setProperty("--noir-enh-swatch-bg", cols[k].c);
        els[k].setAttribute("data-noir-swatch-bg", "1");
      }
    } finally { isFlushingWrites = prevFlush; }
  }

  var authorDarkCache = new WeakMap(), authorDarkSigCache = new Map(), authorDarkPending = new WeakSet();
  // Structural signature of what decides a text's author colour (own + 4 ancestors' tag/class/inline style). Repeated
  // cards share it, so a grid or carousel costs one author read, not one per batch of newly visible tiles.
  function authorColourSig(el) {
    if (!el || !el.tagName || el.tagName.toLowerCase() === "svg") return null;
    var parts = [];
    for (var a = el, d = 0; a && a.nodeType === 1 && d < 5; a = a.parentElement, d++) {
      var tag = a.tagName.toLowerCase();
      if (tag === "body" || tag === "html") break;
      parts.push(tag + "." + String(a.className || "") + "#" + (a.getAttribute("style") || "") + "@" + (a.getAttribute("color") || ""));
    }
    var fc = el.firstElementChild;
    if (fc) parts.push(">" + fc.tagName + "." + String(fc.className || "") + "#" + (fc.getAttribute("style") || ""));
    return parts.join("|");
  }
  // Returns cached verdicts now (unknown = false: not inked yet) and queues the unknown ones for the broker; the
  // light-mat sync re-runs when they land.
  function authorTextIsDark(els, win) {
    var out = new Array(els.length), need = [];
    for (var i = 0; i < els.length; i++) {
      if (authorDarkCache.has(els[i])) { out[i] = authorDarkCache.get(els[i]); continue; }
      var sg = authorColourSig(els[i]);
      if (sg !== null && authorDarkSigCache.has(sg)) { out[i] = authorDarkSigCache.get(sg); authorDarkCache.set(els[i], out[i]); continue; }
      out[i] = false;
      if (!authorDarkPending.has(els[i])) { authorDarkPending.add(els[i]); need.push(els[i]); }
    }
    if (need.length) requestAuthorRead({ read: function () { readAuthorTextDark(need, win); }, apply: function () { scheduleLightMatOverlaySync(document, win || window); } });
    return out;
  }
  // Callback form for callers that must not latch an unknown verdict: cb(verdicts) runs now when every verdict is
  // known, else after the broker's next author read.
  function withAuthorTextDark(els, win, cb) {
    var unknown = [];
    for (var i = 0; i < els.length; i++) {
      if (authorDarkCache.has(els[i])) continue;
      var sg = authorColourSig(els[i]);
      if (sg !== null && authorDarkSigCache.has(sg)) { authorDarkCache.set(els[i], authorDarkSigCache.get(sg)); continue; }
      unknown.push(els[i]);
    }
    var finish = function () { var out = []; for (var k = 0; k < els.length; k++) out.push(!!authorDarkCache.get(els[k])); cb(out); };
    if (!unknown.length) { finish(); return; }
    requestAuthorRead({ read: function () { readAuthorTextDark(unknown, win); }, apply: finish }, true);
  }
  function readAuthorTextDark(need, win) {
    for (var n = 0; n < need.length; n++) {
        var el = need[n], dark;
        authorDarkPending.delete(el);
        if (!el.isConnected) continue;
        if (el.tagName && el.tagName.toLowerCase() === "svg") {
          // Inspect actual painted child shapes rather than <svg>'s default fill:rgb(0,0,0), which misclassified
          // white SVG wordmarks (<svg><path fill="#fff"/></svg>) as dark and forced filter:brightness(0).
          var painted = el.querySelectorAll ? Array.prototype.filter.call(el.querySelectorAll("path, circle, rect, polygon, line, polyline, ellipse, text"), function (sh) {
            try { return !sh.closest("defs, symbol, mask, clipPath, clippath, pattern, marker"); } catch (_) { return true; }
          }) : [];
          if (painted.length > 0) {
            var dCnt = 0, lCnt = 0;
            for (var pi = 0; pi < painted.length && pi < 40; pi++) {
              var pcs = win.getComputedStyle(painted[pi]);
              var pVal = (pcs && pcs.fill && pcs.fill !== "none" && pcs.fill.indexOf("url(") !== 0) ? pcs.fill : (pcs && pcs.stroke && pcs.stroke !== "none" && pcs.stroke.indexOf("url(") !== 0 ? pcs.stroke : null);
              var pc = pVal ? parseColor(pVal) : null;
              if (!pc || pc.a < 0.2) continue;
              if (relativeLuminance(pc) < 0.2) dCnt++; else lCnt++;
            }
            dark = dCnt > 0 && dCnt > lCnt;
          } else {
            var scs = win.getComputedStyle(el);
            var sc = parseColor(scs.color);
            dark = !!(sc && sc.a >= 0.3 && relativeLuminance(sc) < 0.2);
          }
        } else {
          // Judge the text actually painted: the ink rule cascades to descendants, and a dark-coloured wrapper
          // <a> can hold an author-WHITE label (live: CTA button inside a link on a photo tile).
          dark = true;
          var tw = (el.ownerDocument || document).createTreeWalker(el, NodeFilter.SHOW_TEXT, null), tnode, seenT = 0;
          while ((tnode = tw.nextNode()) && seenT < 8) {
            if (!tnode.nodeValue || !tnode.nodeValue.trim() || !tnode.parentElement) continue;
            seenT++;
            var tc = parseColor(win.getComputedStyle(tnode.parentElement).color);
            if (!(tc && tc.a >= 0.3 && relativeLuminance(tc) < 0.2)) { dark = false; break; }
          }
          if (!seenT) dark = false;
        }
        authorDarkCache.set(el, dark);
        var sg2 = authorColourSig(el);
        if (sg2 !== null && authorDarkSigCache.size < 2000) authorDarkSigCache.set(sg2, dark);
    }
  }

  // r11 mat frames. A light mat is painted on the product IMAGE box, but the author's light surface was often the whole
  // media frame around it (live: persol PLP — 270x270 #f6f6f6 shell, 270x173 cutout, wishlist heart + corner badge in a
  // band across the image's top edge). Core turns that shell black, so the controls straddle the mat edge, half on the
  // light mat and half on black, and no single ink is legible on both. When a small control straddles a light mat inside
  // the mat's own scope, and the nearest opaque surface holding both was LIGHT in the author's CSS (one batched
  // author-read per structural signature), the mat is extended to that frame (data-noir-timg-slot + -frame marker), so
  // the overlay pass inks the controls on one consistent surface — exactly the author's composition, nothing wider.
  var frameAuthorLight = new WeakMap(), frameAuthorSig = new Map(), frameAuthorPending = new WeakSet();
  function frameSurfaceAuthorLight(surf, win) {
    if (frameAuthorLight.has(surf)) return frameAuthorLight.get(surf);
    var sg = authorColourSig(surf);
    if (sg !== null && frameAuthorSig.has(sg)) { frameAuthorLight.set(surf, frameAuthorSig.get(sg)); return frameAuthorSig.get(sg); }
    if (!frameAuthorPending.has(surf)) {
      frameAuthorPending.add(surf);
      requestAuthorRead({
        read: function () {
          frameAuthorPending.delete(surf);
          if (!surf.isConnected) return;
          var c = parseColor(win.getComputedStyle(surf).backgroundColor);
          var light = !!(c && c.a >= 0.9 && relativeLuminance(c) >= 0.6);
          frameAuthorLight.set(surf, light);
          var sg2 = authorColourSig(surf);
          if (sg2 !== null && frameAuthorSig.size < 2000) frameAuthorSig.set(sg2, light);
        },
        apply: function () { scheduleLightMatOverlaySync(document, win || window); }
      });
    }
    return undefined;
  }
  // The frame holds media + small overlay labels only — never a card's title/price copy or a form. Only text actually
  // RENDERED inside the frame's box counts (live: a 9-slide carousel frame carries every slide's labels, clipped).
  function frameTextOk(fr, frRect, cache) {
    try {
      if (fr.querySelector("form, input, select, textarea, table")) return false;
      var tw = (fr.ownerDocument || document).createTreeWalker(fr, NodeFilter.SHOW_TEXT, null), t, len = 0, n = 0;
      while ((t = tw.nextNode()) && n < 160) {
        var pe = t.parentElement, pt = pe ? pe.tagName : "";
        if (pt === "STYLE" || pt === "SCRIPT" || pt === "NOSCRIPT" || pt === "TEMPLATE") continue;
        var v = t.nodeValue ? t.nodeValue.trim() : "";
        if (!v) continue;
        n++;
        var pr = getCachedRect(pe, cache);
        if (!pr || pr.width < 2 || pr.height < 2) continue;
        if (frRect && (pr.right <= frRect.left || pr.left >= frRect.right || pr.bottom <= frRect.top || pr.top >= frRect.bottom)) continue;
        if (/^H[1-6]$|^P$/.test(pt) && v.length > 24) return false;
        len += v.length;
        if (len > 60) return false;
      }
      return true;
    } catch (_) { return false; }
  }
  // Everything inside a frame that gained or lost its mat now sits on a different surface: text, glyphs and indicator
  // dots were judged against the old one (dots inverted for black would turn light-on-light). Re-plan them, bounded.
  function replanFrameContents(fr) {
    var fk = fr.querySelectorAll ? fr.querySelectorAll("*") : [], n = 0;
    for (var i = 0; i < fk.length && n < 200; i++) {
      var t = fk[i].tagName;
      if (t === "IMG" || t === "SOURCE" || t === "PICTURE" || t === "STYLE" || t === "SCRIPT") continue;
      nodeAuditSig.delete(fk[i]); dirtyAttrNodes.add(fk[i]); n++;
    }
    return n;
  }
  function straddleRatio(c, m) {
    if (!c || !m || !(c.width > 0) || !(c.height > 0) || !(m.width > 0) || !(m.height > 0)) return 0;
    var cr = c.right !== undefined ? c.right : c.left + c.width, cb = c.bottom !== undefined ? c.bottom : c.top + c.height;
    var mr = m.right !== undefined ? m.right : m.left + m.width, mb = m.bottom !== undefined ? m.bottom : m.top + m.height;
    var ix = Math.max(0, Math.min(cr, mr) - Math.max(c.left, m.left)), iy = Math.max(0, Math.min(cb, mb) - Math.max(c.top, m.top));
    return (ix * iy) / (c.width * c.height);
  }

  function syncLightMatOverlays(root, win) {
    if (!root || !root.querySelectorAll || !win) return;
    var LIGHT_MAT_SEL = '[data-noir-timg-slot="studio-gray"], [data-noir-timg-slot="light-pill"], [data-noir-timg-slot="white-mat"], img[data-noir-timg="studio-gray"], img[data-noir-timg="light-pill"], img[data-noir-timg="white-mat"], [data-noir-timg-bg="studio-gray"], [data-noir-timg-bg="light-pill"], [data-noir-timg-bg="white-mat"]';
    var keepOverlays = new Set();
    var keepDarkBtns = new Set();
    var keepFrames = new Map();
    var editorialCands = [];
    var ovCache = { cs: new WeakMap(), rect: new WeakMap(), clipped: new WeakMap() };
    var vh = win.innerHeight || 0;
    var skippedOffscreen = false;
    try {
      var matEls = root.querySelectorAll(LIGHT_MAT_SEL);
      hasActiveLightMats = matEls.length > 0;
      // Cull to the viewport FIRST, then cap the work: capping in document order (200) left every mat after the
      // 200th unprocessed even on screen (live Safari: persol clearance grid, ~3 variant mats per card -> labels in
      // later rows stayed white on light mats). The pre-cull is a plain rect read (layout is settled here).
      var processedMats = 0;
      for (var i = 0; i < matEls.length && i < 4000 && processedMats < 200; i++) {
        var matEl = matEls[i];
        if (!matEl || !matEl.isConnected) continue;
        if (vh > 0) {
          var qr0 = matEl.getBoundingClientRect();
          if (qr0.bottom < -400 || qr0.top > vh + 400) { skippedOffscreen = true; continue; }
        }
        processedMats++;
        var matCs = getCachedCs(matEl, win, ovCache);
        if (matCs && (matCs.display === "none" || matCs.visibility === "hidden" || parseFloat(matCs.opacity) === 0)) continue;
        var matRect = getVisibleClippedRect(matEl, win, ovCache);
        // Skip off-screen / overflow-clipped slides (e.g. Swiper Slide 2..N) that have no visible area!
        if (matRect && matRect.hasLayout && (matRect.width < 4 || matRect.height < 4)) continue;
        // Viewport-cull far-below-the-fold mats to keep O(visible) instead of O(entire catalog)!
        if (vh > 0 && matRect && matRect.hasLayout && (matRect.bottom < -400 || matRect.top > vh + 400)) {
          skippedOffscreen = true;
          continue;
        }
        // Editorial tile (cover-fit photo with its own overlaid heading): the "mat" is the photo itself, whose
        // brightness under the text is unknown (cross-origin). Ink only text the AUTHOR made dark (Core lightened
        // it); author-light text stays light (live: white heading on a wood photo was inked #111 -> 2.5:1, while
        // the dark heading on the neighbouring snow photo needs the ink). Re-checked here: classification may
        // predate hydration.
        var isEditorialMat = matEl.tagName === "IMG" && !!matCs && matCs.objectFit === "cover";
        var scope = matEl;
        var cur = matEl.parentElement;
        for (var up = 0; cur && cur.nodeType === 1 && up < 8; up++) {
          var pTag = cur.tagName ? cur.tagName.toLowerCase() : "";
          if (pTag === "body" || pTag === "html" || pTag === "main") break;
          // Use visible clipped rect of ancestor so wide .swiper-wrapper strips don't block climbing to .swiper, while 2-column grids still break immediately!
          var pRect = getVisibleClippedRect(cur, win, ovCache);
          if (matRect && matRect.width > 0 && matRect.height > 0 && pRect && pRect.width > 0 && pRect.height > 0 && (pRect.width > matRect.width * 1.65 || pRect.height > matRect.height * 1.65)) break;
          scope = cur;
          cur = cur.parentElement;
        }
        var isFrameMat = matEl.hasAttribute("data-noir-timg-frame");
        var matVal = matEl.getAttribute("data-noir-timg") || matEl.getAttribute("data-noir-timg-slot") || matEl.getAttribute("data-noir-timg-bg");
        var straddleFrame = null;
        var inspectCandidate = function (ctrl) {
          if (!ctrl || ctrl === matEl || ctrl.nodeType !== 1) return;
          // A control already kept by an earlier mat (e.g. this image's own frame, earlier in document order) still
          // feeds this mat's straddle check: skipping it dropped the frame every other sync (frame <-> no frame).
          var alreadyKept = keepOverlays.has(ctrl);
          if (alreadyKept && (isFrameMat || straddleFrame || scope === matEl)) return;
          var cTag = ctrl.tagName ? ctrl.tagName.toLowerCase() : "";
          if (cTag === "img" || cTag === "picture") return;
          if (ctrl.contains && ctrl.contains(matEl)) return;
          var cs = getCachedCs(ctrl, win, ovCache);
          var isPositionedOverlay = !!(cs && (cs.position === "absolute" || cs.position === "fixed"));
          if (cs && (cs.display === "none" || cs.visibility === "hidden") && !isPositionedOverlay) return;
          var cRect = getVisibleClippedRect(ctrl, win, ovCache);
          if (cRect && cRect.hasLayout && (cRect.width < 2 || cRect.height < 2) && !isPositionedOverlay) return;
          // r11: a small control straddling the mat's edge (partly on it, partly off) -> candidate mat frame = the
          // nearest ancestor of the mat (within its scope) that also holds the control.
          if (!isFrameMat && !straddleFrame && scope !== matEl && cRect && cRect.width <= 140 && cRect.height <= 64 && !(cs && cs.visibility === "hidden")) {
            var sr = straddleRatio(cRect, matRect);
            if (sr > 0.04 && sr < 0.55) {
              var fr = matEl.parentElement;
              while (fr && fr !== scope && !fr.contains(ctrl)) fr = fr.parentElement;
              if (fr && fr.contains(ctrl)) straddleFrame = fr;
            }
          }
          if (alreadyKept) return;   // already inked by an earlier mat; it only fed the straddle check above
          if (!rectsOverlapMat(cRect, matRect, matEl, ctrl, cs)) return;
          var darkAnc = findOpaqueDarkOverlayAncestor(ctrl, matEl, scope, win, ovCache);
          if (darkAnc === OVERLAY_ON_LIGHT_SURFACE) return;   // on its own card, not on the mat: leave to the floor
          if (darkAnc) {
            keepDarkBtns.add(darkAnc);
            return;
          }
          if (cTag === "svg") {
            if (isMultiChromaSvg(ctrl, win)) return;
            if (isEditorialMat) editorialCands.push(ctrl); else keepOverlays.add(ctrl);
            return;
          }
          var cBg = cs ? parseColor(cs.backgroundColor) : null;
          var isLightOrTransBg = !cBg || cBg.a < 0.55 || relativeLuminance(cBg) >= 0.35;
          if (!isLightOrTransBg) {
            keepDarkBtns.add(ctrl);
            return;
          }
          var hasCompactBorder = !!(cs && (parseFloat(cs.borderTopWidth) || 0) >= 0.5 && cs.borderTopStyle !== "none" && cRect && matRect && matRect.width > 0 && cRect.width <= matRect.width * 0.6 && cRect.height <= matRect.height * 0.4);
          if (hasDirectText(ctrl) || hasCompactBorder || cTag === "button" || cTag === "a" || (ctrl.getAttribute("role") || "").toLowerCase() === "button") {
            if (isEditorialMat) editorialCands.push(ctrl); else keepOverlays.add(ctrl);
          }
        };
        // Query interactive & icon controls FIRST so carousel slide <div>s never starve them
        var interactiveCands = scope.querySelectorAll ? scope.querySelectorAll('button, a, [role="button"], svg') : [];
        for (var j1 = 0; j1 < Math.min(interactiveCands.length, 160); j1++) inspectCandidate(interactiveCands[j1]);
        // Every text-bearing tag, not just span/p/div/li: a card HEADING over the mat (stripe.com bento cards) was
        // never inked and stayed Core-lightened (#eaeaea) on the light art.
        var textCands = scope.querySelectorAll ? scope.querySelectorAll(LIGHT_MAT_TEXT_SEL) : [];
        for (var j2 = 0; j2 < Math.min(textCands.length, 400); j2++) {
          var tc = textCands[j2];
          if (tc && tc.childElementCount > 4 && !hasDirectText(tc)) continue;
          inspectCandidate(tc);
        }
        // r11: frame verdict. The nearest opaque surface above the mat must hold the frame (all layers between are
        // transparent), be dark NOW (Core darkened it) and have been light in the author's CSS. An existing frame paints
        // the mat itself, so its live colour is ours: its cached author verdict stands (no flip-flop).
        if (straddleFrame && matVal && frameTextOk(straddleFrame, getCachedRect(straddleFrame, ovCache), ovCache)) {
          var surf = null, surfBg = null;
          for (var sa = matEl.parentElement; sa && sa.nodeType === 1; sa = sa.parentElement) {
            var sCs = getCachedCs(sa, win, ovCache), sBg = sCs ? parseColor(sCs.backgroundColor) : null;
            if (sBg && sBg.a >= 0.9) { surf = sa; surfBg = sBg; break; }
            if (sa === scope) break;
          }
          if (surf && (surf === straddleFrame || surf.contains(straddleFrame)) && (surf.hasAttribute("data-noir-timg-frame") || relativeLuminance(surfBg) < 0.08)) {
            if (frameSurfaceAuthorLight(surf, win) === true) keepFrames.set(straddleFrame, matVal);
          }
        }
      }
      if (editorialCands.length) {
        var origDark = authorTextIsDark(editorialCands, win);
        for (var ec = 0; ec < editorialCands.length; ec++) if (origDark[ec]) keepOverlays.add(editorialCands[ec]);
      }
      // r10: masked pseudo glyphs inside overlay controls paint with background-color, which the overlay's colour ink
      // never reached (live: aesop bookmark icons stayed Core-white on the studio-gray mat). Read phase: collect.
      var matGlyphs = [];
      keepOverlays.forEach(function (ov) {
        if (matGlyphs.length >= 120 || hasDirectText(ov)) return;
        var nodes = [ov];
        if (ov.querySelectorAll) { var dsc = ov.querySelectorAll("*"); for (var q = 0; q < dsc.length && q < 8; q++) nodes.push(dsc[q]); }
        for (var n = 0; n < nodes.length; n++) {
          var nd = nodes[n];
          if (!nd || nd.nodeType !== 1 || nd.namespaceURI === "http://www.w3.org/2000/svg") continue;
          try {
            if (isMaskedGlyph(win.getComputedStyle(nd, "::before"))) matGlyphs.push([nd, "data-noir-glyph-before"]);
            if (isMaskedGlyph(win.getComputedStyle(nd, "::after"))) matGlyphs.push([nd, "data-noir-glyph-after"]);
          } catch (_) {}
        }
      });
      var prevFlushing = isFlushingWrites;
      isFlushingWrites = true;
      try {
        var releasedGlyphs = 0;
        keepDarkBtns.forEach(function (db) {
          if (!db.isConnected) return;
          if (db.getAttribute("data-noir-dark-btn") !== "1") db.setAttribute("data-noir-dark-btn", "1");
          if (db.hasAttribute("data-noir-on-light-mat")) { db.removeAttribute("data-noir-on-light-mat"); releasedGlyphs += releaseMatGlyphs(db); }
        });
        keepOverlays.forEach(function (ov) {
          if (!ov.isConnected || keepDarkBtns.has(ov)) return;
          if (ov.getAttribute("data-noir-on-light-mat") !== "1") ov.setAttribute("data-noir-on-light-mat", "1");
          if (ov.hasAttribute("data-noir-svg-icon")) ov.removeAttribute("data-noir-svg-icon");
          if (ov.hasAttribute("data-noir-text")) ov.removeAttribute("data-noir-text");
          if (ov.hasAttribute("data-noir-fg")) ov.removeAttribute("data-noir-fg");
          if (ov.hasAttribute("data-noir-text-opacity")) ov.removeAttribute("data-noir-text-opacity");
          if (ov.querySelectorAll) {
            var desc = ov.querySelectorAll('[data-noir-text], [data-noir-fg], [data-noir-text-opacity], [data-noir-svg-icon]');
            for (var di = 0; di < desc.length; di++) {
              var d = desc[di];
              if (d && (!d.closest || !d.closest('[data-noir-dark-btn="1"]'))) {
                d.removeAttribute("data-noir-text");
                d.removeAttribute("data-noir-fg");
                d.removeAttribute("data-noir-text-opacity");
                d.removeAttribute("data-noir-svg-icon");
              }
            }
          }
        });
        for (var mg = 0; mg < matGlyphs.length; mg++) {
          var mge = matGlyphs[mg][0];
          if (mge.isConnected && mge.getAttribute(matGlyphs[mg][1]) !== "fg") mge.setAttribute(matGlyphs[mg][1], "fg");
        }
        var existingOv = root.querySelectorAll('[data-noir-on-light-mat]');
        for (var e = 0; e < existingOv.length; e++) {
          if (!keepOverlays.has(existingOv[e])) {
            if (skippedOffscreen && vh > 0) {
              var er = getCachedRect(existingOv[e], ovCache);
              if (er && (er.bottom < -350 || er.top > vh + 350)) continue;
            }
            existingOv[e].removeAttribute("data-noir-on-light-mat");
            releasedGlyphs += releaseMatGlyphs(existingOv[e]);
          }
        }
        // r11 mat frames: apply/update kept frames (value follows the image's current mat), drop stale ones.
        var framesChanged = false;
        keepFrames.forEach(function (val, fr) {
          if (!fr.isConnected) return;
          if (fr.getAttribute("data-noir-timg-frame") !== "1") fr.setAttribute("data-noir-timg-frame", "1");
          if (fr.getAttribute("data-noir-timg-slot") !== val) {
            fr.setAttribute("data-noir-timg-slot", val); framesChanged = true;
            releasedGlyphs += replanFrameContents(fr);
          }
        });
        var existingFr = root.querySelectorAll("[data-noir-timg-frame]");
        for (var f2 = 0; f2 < existingFr.length; f2++) {
          var ef = existingFr[f2];
          if (keepFrames.has(ef)) continue;
          if (skippedOffscreen && vh > 0) {
            var efr = getCachedRect(ef, ovCache);
            if (efr && (efr.bottom < -350 || efr.top > vh + 350)) continue;
          }
          ef.removeAttribute("data-noir-timg-frame");
          ef.removeAttribute("data-noir-timg-slot");
          releasedGlyphs += replanFrameContents(ef);
          framesChanged = true;
        }
        if (framesChanged) scheduleLightMatOverlaySync(root, win);
        if (releasedGlyphs && active) scheduleRepair(false);
        var existingDb = root.querySelectorAll('[data-noir-dark-btn]');
        for (var d2 = 0; d2 < existingDb.length; d2++) {
          if (!keepDarkBtns.has(existingDb[d2])) {
            if (skippedOffscreen && vh > 0) {
              var dr = getCachedRect(existingDb[d2], ovCache);
              if (dr && (dr.bottom < -350 || dr.top > vh + 350)) continue;
            }
            existingDb[d2].removeAttribute("data-noir-dark-btn");
          }
        }
      } finally { isFlushingWrites = prevFlushing; }
    } catch (_) {}
  }

  var lightMatOverlayTimer = null;
  var lightMatOverlayRafPending = false;
  var pendingOverlayRoot = null;
  var pendingOverlayWin = null;
  function scheduleLightMatOverlaySync(root, win) {
    pendingOverlayRoot = root || document;
    pendingOverlayWin = win || window;
    if (lightMatOverlayTimer || lightMatOverlayRafPending) return;
    lightMatOverlayTimer = setTimeout(function () {
      lightMatOverlayTimer = null;
      if (lightMatOverlayRafPending) return;
      lightMatOverlayRafPending = true;
      afterNextPaint(function () {
        lightMatOverlayRafPending = false;
        if (active || (document.getElementById && document.getElementById("noir-prepaint-shield"))) {
          syncLightMatOverlays(pendingOverlayRoot || document, pendingOverlayWin || window);
        }
      });
    }, 32);
  }

  // A newer pass superseded this one between its READ slice and its deferred WRITE flush. The planned writes
  // may be stale, so they are not applied — but they must not be LOST: readElementPlan already stamped
  // nodeAuditSig at read time, so incremental passes would skip these nodes forever (observed in WebKit:
  // a nested search input left untagged until a forced full pass). Invalidate and re-queue them instead.
  function invalidatePlannedWrites(writeQueue) {
    for (var i = 0; i < writeQueue.length; i++) {
      var qel = writeQueue[i] && writeQueue[i].el;
      if (qel && qel.nodeType === 1 && qel.isConnected !== false) { nodeAuditSig.delete(qel); dirtyAttrNodes.add(qel); }
      var qsrc = writeQueue[i] && writeQueue[i].src;
      if (qsrc && qsrc.nodeType === 1 && qsrc.isConnected !== false) { nodeAuditSig.delete(qsrc); dirtyAttrNodes.add(qsrc); }
    }
  }
  function requeueSupersededWrites(writeQueue) {
    invalidatePlannedWrites(writeQueue);
    if (active) scheduleRepair(false);
  }

  function flushWriteQueue(writeQueue, themeVars, immediate, passId) {
    if (!writeQueue.length) return;
    if (immediate) { applyWriteQueueNow(writeQueue, themeVars, passId); return; }
    var pending = { h: 0, q: writeQueue };
    pending.h = writeRafId = nextFrame(function () {
      var pIdx = pendingWriteFlushes.indexOf(pending);
      if (pIdx !== -1) pendingWriteFlushes.splice(pIdx, 1);
      if (writeRafId === pending.h) writeRafId = 0;
      if (!active) return;
      if (passId && passId !== activePassId) {
        /*__NOIR_DEV_FORENSICS_START__*/
        devPassLog({ ev: "requeue", id: passId, cur: activePassId, n: writeQueue.length, t: Math.round(performance.now()) });
        /*__NOIR_DEV_FORENSICS_END__*/
        requeueSupersededWrites(writeQueue); return;
      }
      applyWriteQueueNow(writeQueue, themeVars, passId);
    });
    pendingWriteFlushes.push(pending);
  }

  // Strict Two-Phase Chunked Runner (<= 2.8-3.2ms read slices -> immediate post-read write flush)
  function processElementChunks(list, win, themeVars, startIdx, totalScanned, passFlags) {
    var passId = passFlags && passFlags.passId ? passFlags.passId : activePassId;
    if (!active || (passId && passId !== activePassId)) {
      /*__NOIR_DEV_FORENSICS_START__*/
      devPassLog({ ev: "abort", id: passId, at: startIdx, cur: activePassId, t: Math.round(performance.now()) });
      /*__NOIR_DEV_FORENSICS_END__*/
      return;
    }
    /*__NOIR_DEV_FORENSICS_START__*/
    // Decompose the slice: the style recalc the PAGE left pending is paid by whichever read comes first; take it
    // here explicitly (same work, just first) so maxSliceMs can be split into pending-style vs engine time.
    var _tf = performance.now(); try { void win.getComputedStyle(win.document.documentElement).color; void win.document.documentElement.getBoundingClientRect(); } catch (_) {}
    var _flushMs = performance.now() - _tf;
    devPerfStats.pendingStyleMs = (devPerfStats.pendingStyleMs || 0) + _flushMs;
    if (_flushMs > (devPerfStats.maxPendingStyleMs || 0)) devPerfStats.maxPendingStyleMs = _flushMs;
    /*__NOIR_DEV_FORENSICS_END__*/
    var t0 = performance.now ? performance.now() : Date.now();
    var vw = win.innerWidth || 1024, vh = win.innerHeight || 768;
    var writeQueue = [];
    var scanned = totalScanned || 0;
    var sliceCount = 0;
    var sliceCtx = {
      cs: new WeakMap(),
      effBg: new WeakMap(),
      hasProtected: passFlags ? passFlags.hasProtected : true,
      hasMath: passFlags ? passFlags.hasMath : true,
      isFullScan: !!(passFlags && passFlags.isFullScan)
    };
    for (var i = startIdx; i < list.length && scanned < MAX_ELEMENTS_PER_PASS; i++) {
      // One malformed/exotic element must never abort the whole pass (it would retry and die forever).
      try {
        /*__NOIR_DEV_FORENSICS_START__*/
        var _te = performance.now();
        /*__NOIR_DEV_FORENSICS_END__*/
        var wqBefore = writeQueue.length;
        if (readElementPlan(list[i], win, themeVars, vw, vh, writeQueue, sliceCtx)) { scanned++; sliceCount++; }
        // r11: writes planned FOR other elements (switch thumb, SVG path lifts, slot mats) remember their planner, so a
        // superseded flush re-plans the element that can actually reproduce them (re-dirtying only the target lost
        // them: measured 1/12 loads with the switch thumb untagged until a manual re-audit).
        for (var wq = wqBefore; wq < writeQueue.length; wq++) if (writeQueue[wq] && writeQueue[wq].el !== list[i] && !writeQueue[wq].src) writeQueue[wq].src = list[i];
        /*__NOIR_DEV_FORENSICS_START__*/
        var _de = performance.now() - _te;
        if (_de > 8) { var _se = devPerfStats.slowEls || (devPerfStats.slowEls = []); if (_se.length < 40) _se.push({ ms: Math.round(_de), pos: i - startIdx, tag: list[i] && list[i].tagName, cls: String(list[i] && list[i].className || "").slice(0, 30), full: sliceCtx.isFullScan }); }
        /*__NOIR_DEV_FORENSICS_END__*/
      } catch (planErr) {
        /*__NOIR_DEV_FORENSICS_START__*/
        devPerfStats.elementErrors = (devPerfStats.elementErrors || 0) + 1;
        devPassLog({ ev: "elementError", tag: list[i] && list[i].tagName, msg: String(planErr && planErr.message || planErr), stack: String(planErr && planErr.stack || "").split("\n").slice(0, 3).join(" | ") });
        /*__NOIR_DEV_FORENSICS_END__*/
      }
      // Deadline checked after EVERY element: skipped elements (readElementPlan false) also read styles, and the
      // old every-4th-SCANNED-element check let long runs of them overrun the slice.
      if ((performance.now ? performance.now() : Date.now()) - t0 >= CHUNK_BUDGET_MS && i + 1 < list.length) {
        /*__NOIR_DEV_FORENSICS_START__*/
        var dt1 = (performance.now ? performance.now() : Date.now()) - t0;
        devPerfStats.slices++; devPerfStats.totalSliceMs += dt1; if (dt1 > devPerfStats.maxSliceMs) devPerfStats.maxSliceMs = dt1;
        if (dt1 + _flushMs > (devPerfStats.maxSliceInclPendingMs || 0)) devPerfStats.maxSliceInclPendingMs = dt1 + _flushMs;
        /*__NOIR_DEV_FORENSICS_END__*/
        flushWriteQueue(writeQueue, themeVars, false, passId);
        var nextIdx = i + 1;
        var nextTotal = scanned;
        if (inflightFull && inflightFull.passId === passId && inflightFull.list === list) inflightFull.cursor = nextIdx;
        chunkRafId = nextFramePostPaint(function () {
          chunkRafId = 0;
          if (active && (!passId || passId === activePassId)) processElementChunks(list, win, themeVars, nextIdx, nextTotal, passFlags);
        });
        return;
      }
    }
    /*__NOIR_DEV_FORENSICS_START__*/
    var dt2 = (performance.now ? performance.now() : Date.now()) - t0;
    devPerfStats.slices++; devPerfStats.totalSliceMs += dt2; if (dt2 > devPerfStats.maxSliceMs) devPerfStats.maxSliceMs = dt2;
    if (dt2 + _flushMs > (devPerfStats.maxSliceInclPendingMs || 0)) devPerfStats.maxSliceInclPendingMs = dt2 + _flushMs;
    /*__NOIR_DEV_FORENSICS_END__*/
    if (passFlags && passFlags.isFullScan && passFlags.isMainDoc && (!passId || passId === activePassId)) {
      fullScanNeeded = false;
      var hitCap = i < list.length;
      if (inflightFull && inflightFull.list === list) {
        var again = inflightFull.rescanAfter || hitCap;
        inflightFull = null;
        if (again) { fullScanNeeded = true; scheduleRepair(true); }
      } else if (hitCap) { fullScanNeeded = true; scheduleRepair(true); }
    }
    /*__NOIR_DEV_FORENSICS_START__*/
    devPassLog({ ev: "done", id: passId, full: !!(passFlags && passFlags.isFullScan), scanned: scanned, n: list.length, writes: writeQueue.length, t: Math.round(performance.now()) });
    /*__NOIR_DEV_FORENSICS_END__*/
    flushWriteQueue(writeQueue, themeVars, false, passId);
  }

  function attachShadowTracking(sr, win, themeVars) {
    if (!sr) return;
    if (!trackedShadowRoots.has(sr)) {
      trackedShadowRoots.add(sr);
      if (typeof MutationObserver !== "undefined" && !shadowObservers.has(sr)) {
        var sObs = new MutationObserver(function (mutations) {
          if (!active) return;
          for (var i = 0; i < mutations.length; i++) {
            if (!isOwnMutation(mutations[i])) {
              collectDirtyFromMutation(mutations[i]);
              scheduleRepair(false);
            }
          }
        });
        sObs.observe(sr, { childList: true, subtree: true, characterData: true, characterDataOldValue: true, attributes: true, attributeFilter: ["style"] });
        shadowObservers.set(sr, sObs);
      }
    }
    repairRoot(sr, win, themeVars, true, null, null);
  }

  var INITIAL_SCAN_SELECTOR =
    // div:empty = decorative backdrop layers (absolute, text-free) whose light fill Core can miss, e.g. a gradient inside
    // a var() fallback (live: airbnb.com header panel stayed white under Core-lightened labels).
    'img, svg, canvas, iframe, input, textarea, select, button, label, dialog, [popover], [role], div:empty, ' +
    'header, nav, aside, footer, main, pre, table, h1, h2, h3, h4, h5, h6, ' +
    '[style*="background"], [style*="color"], [style*="gradient"], [class*="modal" i], ' +
    '[class*="drawer" i], [class*="overlay" i], [class*="popover" i], [class*="menu" i], [class*="callout" i], ' +
    '[class*="skeleton" i], [class*="pill" i], [class*="chip" i], [class*="filter" i], [class*="sort" i], [class*="swatch" i], ' +
    '[role="img"], [class*="image" i], [class*="thumb" i], [class*="photo" i], [class*="media" i]';

  function repairRoot(root, win, themeVars, isShadow, targetSubtrees, targetAttrs, passId) {
    ensureStyleInRoot(root, isShadow, themeVars);
    if (!isShadow && fullScanNeeded) scanStylesheetsForVars(root, themeVars);
    var hasTargets = (targetSubtrees && targetSubtrees.length > 0) || (targetAttrs && targetAttrs.length > 0);
    // Deletion Ledger #8: ZERO querySelectorAll("*") outside initial chunked scan fallback!
    if (!fullScanNeeded && !isShadow && !hasTargets) return;
    var list = [];
    // A big subtree inserted after the full pass (framework hydration, SPA route swaps) exceeds the incremental
    // caps; truncating it silently left most of it unaudited (observed live: Stripe's hydrated navigation).
    var subtreeOverflow = false;
    try {
      if (!fullScanNeeded && hasTargets) {
        var seen = new Set();
        if (targetAttrs) {
          for (var a = 0; a < targetAttrs.length; a++) {
            var an = targetAttrs[a];
            if (an && an.isConnected && an.nodeType === 1 && !seen.has(an)) { seen.add(an); list.push(an); }
          }
        }
        if (targetSubtrees) {
          for (var t = 0; t < targetSubtrees.length; t++) {
            var tn = targetSubtrees[t];
            if (!tn || !tn.isConnected || tn.nodeType !== 1) continue;
            if (!seen.has(tn)) { seen.add(tn); list.push(tn); }
            var kids = tn.querySelectorAll ? tn.querySelectorAll("img, svg, input, textarea, button, label, dialog, [popover], [role]") : [];
            if (kids.length > 200) subtreeOverflow = true;
            for (var c = 0; c < Math.min(kids.length, 200); c++) {
              if (!seen.has(kids[c])) { seen.add(kids[c]); list.push(kids[c]); }
            }
            try {
              var subDoc = tn.ownerDocument || (root.nodeType === 9 ? root : null);
              if (subDoc && typeof subDoc.createTreeWalker === "function" && typeof NodeFilter !== "undefined") {
                var stw = subDoc.createTreeWalker(tn, NodeFilter.SHOW_TEXT, null);
                var stn, subCnt = 0;
                while ((stn = stw.nextNode())) {
                  if (subCnt >= 120) { subtreeOverflow = true; break; }
                  if (stn.nodeValue && stn.nodeValue.trim().length > 0) {
                    var spe = stn.parentElement;
                    if (spe && spe.nodeType === 1 && !seen.has(spe)) {
                      var spTag = spe.tagName ? spe.tagName.toLowerCase() : "";
                      if (spTag && !SKIP_TAGS[spTag]) { seen.add(spe); list.push(spe); subCnt++; }
                    }
                  }
                }
              }
            } catch (_) {}
          }
        }
      } else {
        // Fast targeted initial scan (7-10x fewer DOM nodes than "*"); falls back to "*" only on mock/minimal DOMs
        var targetedNodes = null;
        try { targetedNodes = root.querySelectorAll(INITIAL_SCAN_SELECTOR); } catch (_) {}
        var scanNodes = (targetedNodes && targetedNodes.length > 0) ? targetedNodes : root.querySelectorAll("*");
        var imgNodes = root.querySelectorAll("img");
        var seenAll = new Set();
        if (imgNodes && imgNodes.length) {
          for (var im = 0; im < imgNodes.length; im++) { seenAll.add(imgNodes[im]); list.push(imgNodes[im]); }
        }
        try {
          var docForWalk = root.ownerDocument || (root.nodeType === 9 ? root : null);
          var mainRoot = root.querySelector ? root.querySelector('main, [role="main"]') : null;
          // Document order (header/nav first — they are on screen at load), not <main> first.
          var walkRoots = [root.body || root];
          if (docForWalk && typeof docForWalk.createTreeWalker === "function" && typeof NodeFilter !== "undefined") {
            var textCount = 0;
            for (var wr = 0; wr < walkRoots.length && textCount < 6000; wr++) {
              if (!walkRoots[wr]) continue;
              var tw = docForWalk.createTreeWalker(walkRoots[wr], NodeFilter.SHOW_TEXT, null);
              var tn;
              while ((tn = tw.nextNode()) && textCount < 6000) {
                if (tn.nodeValue && tn.nodeValue.trim().length > 0) {
                  var pe = tn.parentElement;
                  if (pe && pe.nodeType === 1 && !seenAll.has(pe)) {
                    var pTag = pe.tagName ? pe.tagName.toLowerCase() : "";
                    if (pTag && !SKIP_TAGS[pTag]) {
                      seenAll.add(pe);
                      list.push(pe);
                      textCount++;
                      // The text parent's container too: cards/tiles (card > label + value) hold no direct text and
                      // match no scan selector, so their surface classifiers never ran (collapsed bento grids).
                      var gp = pe.parentElement;
                      if (gp && !seenAll.has(gp) && gp !== root.body && gp !== root.documentElement) {
                        var gTag = gp.tagName ? gp.tagName.toLowerCase() : "";
                        if (gTag && !SKIP_TAGS[gTag]) { seenAll.add(gp); list.push(gp); }
                      }
                    }
                  }
                }
              }
            }
            var srRoot = mainRoot || root.body || root;
            if (srRoot && trackedShadowRoots.size < MAX_SHADOW_ROOTS) {
              var ew = docForWalk.createTreeWalker(srRoot, NodeFilter.SHOW_ELEMENT, null);
              var en, elCnt = 0;
              while ((en = ew.nextNode()) && elCnt < 600) {
                elCnt++;
                if (en.shadowRoot && !seenAll.has(en)) { seenAll.add(en); list.push(en); }
              }
            }
          }
        } catch (_) {}
        for (var al = 0; al < scanNodes.length; al++) {
          var sn = scanNodes[al];
          if (!seenAll.has(sn)) { seenAll.add(sn); list.push(sn); }
          // r12: an empty layer's small text-free HOST paints the mark itself (pagination dots holding a progress-fill
          // child: squarespace.com) — it matches no scan selector, so it was never audited.
          if (!sn.firstChild) {
            var sh0 = sn.parentElement;
            if (sh0 && !seenAll.has(sh0) && sh0 !== root.body && sh0.childElementCount <= 3 && !(sh0.textContent && sh0.textContent.trim())) {
              var shTag = sh0.tagName ? sh0.tagName.toLowerCase() : "";
              if (shTag && !SKIP_TAGS[shTag]) { seenAll.add(sh0); list.push(sh0); }
            }
          }
        }
      }
    } catch (_) { return; }
    if (subtreeOverflow && !isShadow && root === document) { fullScanNeeded = true; scheduleRepair(true); }
    if (!list.length) {
      if (!isShadow && root === document && fullScanNeeded && !subtreeOverflow) fullScanNeeded = false;
      return;
    }
    var passCtx = { hasProtected: true, hasMath: true, isFullScan: !!fullScanNeeded, isMainDoc: (!isShadow && root === document), passId: passId || activePassId };
    if (passCtx.isFullScan && passCtx.isMainDoc) {
      var posMap = new Map();
      for (var lp = 0; lp < list.length; lp++) posMap.set(list[lp], lp);
      inflightFull = { passId: passCtx.passId, list: list, pos: posMap, cursor: 0, sigGen: nodeAuditSig, rescanAfter: false };
    }
    /*__NOIR_DEV_FORENSICS_START__*/
    devPassLog({ ev: "start", id: passCtx.passId, full: passCtx.isFullScan, main: passCtx.isMainDoc, n: list.length, t: Math.round(performance.now()) });
    /*__NOIR_DEV_FORENSICS_END__*/
    try {
      if (root && root.querySelector) {
        passCtx.hasProtected = !!(root.querySelector(CODE_EDITOR_SELECTOR) || root.querySelector(PROTECTED_WIDGET_SELECTOR) || root.querySelector(MAP_SELECTOR));
        passCtx.hasMath = !!root.querySelector(MATH_SELECTOR);
      }
    } catch (_) {}
    processElementChunks(list, win, themeVars, 0, 0, passCtx);
  }

  function pruneDisconnectedTrackers() {
    slotStyledRoots.forEach(function (sr) { if (!sr || !sr.host || !sr.host.isConnected) slotStyledRoots.delete(sr); });
    trackedShadowRoots.forEach(function (sr) {
      if (!sr || !sr.host || !sr.host.isConnected) {
        var so = shadowObservers.get(sr);
        if (so) { try { so.disconnect(); } catch (_) {} shadowObservers.delete(sr); }
        trackedShadowRoots.delete(sr);
      }
    });
    trackedFrameDocs.forEach(function (fDoc) {
      try {
        var fe = fDoc && fDoc.defaultView && fDoc.defaultView.frameElement;
        if (!fe || !fe.isConnected) trackedFrameDocs.delete(fDoc);
      } catch (_) { trackedFrameDocs.delete(fDoc); }
    });
  }

  function cleanRoot(root) {
    if (!root) return;
    /*__NOIR_DEV_FORENSICS_START__*/
    try { var dwc = document.documentElement.getAttribute("data-noir-dev-watch"); if (dwc) devPassLog({ ev: "cleanRoot", t: Math.round(performance.now()), root: root === document ? "document" : (root.nodeType === 11 ? "shadow" : "other"), stack: String(new Error().stack || "").split("\n").slice(1, 4).join(" | ") }); } catch (_) {}
    /*__NOIR_DEV_FORENSICS_END__*/
    try {
      var st = root.querySelectorAll("style[" + STYLE_ATTR + "], style[" + VAR_STYLE_ATTR + "]");
      for (var s = 0; s < st.length; s++) if (st[s].parentNode) st[s].parentNode.removeChild(st[s]);
      var origSvgSt = root.querySelectorAll("style[data-noir-orig-svg-style]");
      for (var os = 0; os < origSvgSt.length; os++) {
        origSvgSt[os].textContent = origSvgSt[os].getAttribute("data-noir-orig-svg-style") || "";
        origSvgSt[os].removeAttribute("data-noir-orig-svg-style");
      }
      var sel = DATA_ATTRS.map(function (a) { return "[" + a + "]"; }).join(",");
      var tagged = root.querySelectorAll(sel);
      for (var i = 0; i < tagged.length; i++) {
        var el = tagged[i];
        for (var j = 0; j < DATA_ATTRS.length; j++) if (el.hasAttribute(DATA_ATTRS[j])) el.removeAttribute(DATA_ATTRS[j]);
        if (el.style) {
          el.style.removeProperty("--noir-enh-fg");
          el.style.removeProperty("--noir-scrim-fade");
          el.style.removeProperty("--noir-scrim-a");
          el.style.removeProperty("--noir-enh-swatch-bgi");
          el.style.removeProperty("--noir-enh-callout-bg");
          el.style.removeProperty("--noir-enh-callout-border");
          el.style.removeProperty("--noir-enh-filter");
          el.style.removeProperty("--noir-enh-fade-grad");
          el.style.removeProperty("--noir-enh-fade-before");
          el.style.removeProperty("--noir-enh-fade-after");
          el.style.removeProperty("--noir-enh-grad-text");
          el.style.removeProperty("--noir-enh-swatch-bg");
          el.style.removeProperty("--noir-enh-bg-orig");
          el.style.removeProperty("--noir-enh-glyph-au-before");
          el.style.removeProperty("--noir-enh-glyph-au-after");
        }
      }
    } catch (_) {}
  }

  function teardownAll() {
    active = false;
    themeVarsCache = null;
    activePassId++;
    cancelScheduledPassRafs();
    nativeDarkFloorOnly = false;
    textFloorOnly = false;
    if (repairTimer) { clearTimeout(repairTimer); repairTimer = null; }
    if (idleDivSweepTimer) { clearTimeout(idleDivSweepTimer); idleDivSweepTimer = null; }
    repairTimerIsFast = false;
    initialRafPending = false;
    if (varRescanTimer) { clearTimeout(varRescanTimer); varRescanTimer = null; }
    if (cssomDebounceTimer) { clearTimeout(cssomDebounceTimer); cssomDebounceTimer = null; }
    if (stylesRescanTimer) { clearTimeout(stylesRescanTimer); stylesRescanTimer = null; }
    stylesRescanPendingHidden = false;
    if (lightMatOverlayTimer) { clearTimeout(lightMatOverlayTimer); lightMatOverlayTimer = null; }
    if (lightMatScrollTimer) { clearTimeout(lightMatScrollTimer); lightMatScrollTimer = null; }
    if (canvasDimTimer) { clearTimeout(canvasDimTimer); canvasDimTimer = null; }
    if (fillTextTimer) { clearTimeout(fillTextTimer); fillTextTimer = null; }
    fillTextEls.clear();
    rasterInkedEls.clear(); if (inkRevalTimer) { clearTimeout(inkRevalTimer); inkRevalTimer = null; }
    if (watermarkTimer) { clearTimeout(watermarkTimer); watermarkTimer = null; }
    watermarkCands.clear();
    pendingCanvasTextEls.clear();
    rasterInkVerdict = new WeakMap();
    authorDarkCache = new WeakMap(); authorDarkSigCache = new Map(); authorDarkPending = new WeakSet();
    scrimChecked = new WeakSet(); scrimQueue.clear(); if (scrimTimer) { clearTimeout(scrimTimer); scrimTimer = null; }
    scrimRetryCount = new WeakMap(); scrimRetries.length = 0; if (scrimRetryTimer) { clearTimeout(scrimRetryTimer); scrimRetryTimer = null; }
    authorReadJobs.length = 0; if (authorReadTimer) { clearTimeout(authorReadTimer); authorReadTimer = null; }
    rasterRecheckedOnce = new WeakSet();
    pendingRasterText.length = 0;
    swatchAuthorDone = new WeakSet();
    pendingSwatchAuthor.length = 0;
    lightMatOverlayRafPending = false;
    lastThemeKey = "";
    cachedCssKey = "";
    cachedCssDoc = "";
    cachedCssShadow = "";
    fullScanNeeded = true;
    dirtyHasImages = false;
    lastHoverCard = null;
    dirtyNodes.clear();
    dirtyAttrNodes.clear();
    unrevealedSmall.clear(); labelGlyphWatch.clear();
    if (labelGlyphDrainTimer) { clearTimeout(labelGlyphDrainTimer); labelGlyphDrainTimer = null; }
    if (labelGlyphTransHooked) { labelGlyphTransHooked = false; try { document.removeEventListener("transitionrun", onLabelGlyphTransition, { capture: true }); } catch (_) {} }
    if (unrevealedTimer) { clearTimeout(unrevealedTimer); unrevealedTimer = null; }
    glyphReadQueue.length = 0; glyphReadPending = new WeakSet();
    activeSelectedNodes.clear();
    imageQueue.length = 0;
    queuedImages = new WeakSet();
    syncedSwatchContainers = new WeakMap();
    imgLastCurrentSrc = new WeakMap();
    nodeAuditSig = new WeakMap();
    if (sharedSampleCanvas) {
      try { sharedSampleCanvas.width = 0; sharedSampleCanvas.height = 0; } catch (_) {}
      sharedSampleCanvas = null;
      sharedSampleCtx = null;
    }
    if (canvas2dSampleCanvas) {
      try { canvas2dSampleCanvas.width = 0; canvas2dSampleCanvas.height = 0; } catch (_) {}
      canvas2dSampleCanvas = null;
      canvas2dSampleCtx = null;
    }
    removeCspFallbackCss();
    cleanRoot(document);
    trackedShadowRoots.forEach(function (sr) { cleanRoot(sr); });
    slotStyledRoots.forEach(function (sr) { cleanRoot(sr); });
    slotStyledRoots.clear();
    offscreenRasterCands.clear();
    trackedShadowRoots.clear();
    trackedFrameDocs.forEach(function (fDoc) {
      cleanRoot(fDoc);
      try {
        var fs = fDoc.documentElement && fDoc.documentElement.style;
        if (fs) { fs.removeProperty("--noir-base-bg"); fs.removeProperty("--noir-base-text"); fs.removeProperty("--noir-base-border"); }
      } catch (_) {}
    });
    trackedFrameDocs.clear();
    try { document.dispatchEvent(new CustomEvent("__noir_shadow_css_sync", { detail: { teardown: true, nonce: window.__noirPrepaint ? window.__noirPrepaint.bridgeNonce : "" } })); } catch (_) {}
    if (window.__noirPrepaint) {
      window.__noirPrepaint.removeShield();
      window.__noirPrepaint.restoreMeta();
    }
  }

  function scheduleVarRescan() {
    if (varRescanTimer || !active) return;
    varRescanTimer = setTimeout(function () {
      varRescanTimer = null;
      if (!active || !isNoirActiveInDoc(document)) return;
      var tv = cachedThemeVars(document);
      if (tv) scanStylesheetsForVars(document, tv);
    }, DEBOUNCE_MS);
  }

  // Merge pending dirty work into the in-flight full pass (see inflightFull). Returns true when merged.
  function mergeIntoInflightFull() {
    var f = inflightFull;
    if (!f || f.passId !== activePassId || !chunkRafId) return false;
    if (f.sigGen !== nodeAuditSig) f.rescanAfter = true;          // style generation changed mid-pass
    var add = function (n) {
      if (!n || n.nodeType !== 1 || n.isConnected === false) return;
      var at = f.pos.get(n);
      if (at === undefined || at < f.cursor) { f.pos.set(n, f.list.length); f.list.push(n); }
    };
    dirtyAttrNodes.forEach(add);
    dirtyNodes.forEach(function (n) {
      add(n);
      try {
        var k = n.querySelectorAll ? n.querySelectorAll("*") : [];
        if (k.length > 400) { f.rescanAfter = true; return; }
        for (var q = 0; q < k.length; q++) add(k[q]);
      } catch (_) {}
    });
    dirtyNodes.clear();
    dirtyAttrNodes.clear();
    dirtyHasImages = false;
    return true;
  }

  function runRepair() {
    repairTimer = null;
    repairTimerIsFast = false;
    initialRafPending = false;
    startObservers();
    pruneDisconnectedTrackers();
    if (!isNoirActiveInDoc(document)) {
      if (active) teardownAll();
      return;
    }
    var themeVars = readThemeVars(document);
    if (!themeVars) return;
    persistPrefsCache(themeVars);

    if (themeVars.isLightTheme) {
      // Light Noir theme (e.g., Sepia #F6F0E4, custom light): Core owns surfaces; run the text-contrast floor only.
      var lightKey = themeVars.bg + "|" + themeVars.text + "|light|" + prefs.hdrLimit;
      var lightChanged = lightKey !== lastThemeKey;
      if (lightChanged) {
        activePassId++;
        cancelScheduledPassRafs();
        removeCspFallbackCss();
        cleanRoot(document);
        trackedShadowRoots.forEach(function (sr) { cleanRoot(sr); });
        nodeAuditSig = new WeakMap();
        fullScanNeeded = true;
      }
      active = true;
      textFloorOnly = true;
      nativeDarkFloorOnly = false;
      lastThemeKey = lightKey;
      ensureStyleInRoot(document, false, themeVars);
      if (window.__noirPrepaint) {
        window.__noirPrepaint.removeShield();
        window.__noirPrepaint.restoreMeta();
      }
      if (!lightChanged && mergeIntoInflightFull()) return;
      var lightPassId = ++activePassId;
      cancelScheduledPassRafs();
      var lightFull = fullScanNeeded;
      var lightSubtrees = (!lightFull && dirtyNodes.size > 0) ? Array.from(dirtyNodes) : null;
      var lightAttrs = (!lightFull && dirtyAttrNodes.size > 0) ? Array.from(dirtyAttrNodes) : null;
      dirtyNodes.clear();
      dirtyAttrNodes.clear();
      dirtyHasImages = false;
      repairRoot(document, window, themeVars, false, lightSubtrees, lightAttrs, lightPassId);
      if (lightChanged || lightFull) {
        try { document.dispatchEvent(new CustomEvent("__noir_shadow_css_sync", { detail: { css: getCachedEnhanceCSS(true, themeVars), nonce: window.__noirPrepaint ? window.__noirPrepaint.bridgeNonce : "" } })); } catch (_) {}
      }
      return;
    }
    textFloorOnly = false;

    nativeDarkFloorOnly = detectNativeDarkMode(document, window);
    /*__NOIR_DEV_FORENSICS_START__*/
    if (nativeDarkFloorOnly) devPerfStats.nativeDarkBailouts++;
    /*__NOIR_DEV_FORENSICS_END__*/

    var themeKey = themeVars.bg + "|" + themeVars.text + "|" + themeVars.border + "|" + prefs.antiSmear + "|" + prefs.hdrLimit + "|" + getActiveTransparentMode() + "|" + (nativeDarkFloorOnly ? "nd" : "lt");
    var themeChanged = themeKey !== lastThemeKey;
    if (active && themeChanged) {
      sheetRuleCounts = new WeakMap();
      nodeAuditSig = new WeakMap();
      fullScanNeeded = true;
    }
    active = true;
    lastThemeKey = themeKey;
    try { window.sessionStorage && window.sessionStorage.removeItem("__noirHostDisabled"); } catch (_) {}

    // Inject full enhance stylesheet BEFORE removing prepaint shield (0ms gap, zero black flash!)
    ensureStyleInRoot(document, false, themeVars);
    if (window.__noirPrepaint) {
      window.__noirPrepaint.removeShield();
      window.__noirPrepaint.ensureMeta("theme-color", themeVars.bg);
      window.__noirPrepaint.ensureMeta("color-scheme", "dark");
    }

    drainUnrevealedSmall(false);
    drainLabelGlyphWatch();
    if (!themeChanged && mergeIntoInflightFull()) return;
    var currentPassId = ++activePassId;
    cancelScheduledPassRafs();
    var wasFull = fullScanNeeded;
    var subtrees = (!wasFull && dirtyNodes.size > 0) ? Array.from(dirtyNodes) : null;
    var attrTargets = (!wasFull && dirtyAttrNodes.size > 0) ? Array.from(dirtyAttrNodes) : null;
    dirtyNodes.clear();
    dirtyAttrNodes.clear();
    dirtyHasImages = false;
    repairRoot(document, window, themeVars, false, subtrees, attrTargets, currentPassId);
    if (themeChanged || wasFull) {
      try { document.dispatchEvent(new CustomEvent("__noir_shadow_css_sync", { detail: { css: getCachedEnhanceCSS(true, themeVars), nonce: window.__noirPrepaint ? window.__noirPrepaint.bridgeNonce : "" } })); } catch (_) {}
    }
  }

  // Starvation-free throttle: never reset an already-pending timer unless upgrading to fast image debounce
  function scheduleRepair(forceFull) {
    if (forceFull) fullScanNeeded = true;
    if (!active && isNoirActiveInDoc(document)) {
      if (!initialRafPending) {
        initialRafPending = true;
        nextFrame(runRepair);
      }
      return;
    }
    var wantFast = !!dirtyHasImages;
    if (repairTimer) {
      if (wantFast && !repairTimerIsFast) {
        clearTimeout(repairTimer);
        repairTimer = null;
      } else {
        return;
      }
    }
    repairTimerIsFast = wantFast;
    repairTimer = setTimeout(function () {
      repairTimer = null;
      repairTimerIsFast = false;
      nextFramePostPaint(runRepair);
    }, wantFast ? FAST_IMG_DEBOUNCE_MS : DEBOUNCE_MS);
  }

  function isOwnMutation(m) {
    if (isFlushingWrites) return true;
    if (m.type === "attributes" && m.attributeName && m.attributeName.indexOf("data-noir-") === 0) return true;
    if (m.target && m.target.nodeType === 1 && m.target.hasAttribute && (m.target.hasAttribute(STYLE_ATTR) || m.target.hasAttribute(VAR_STYLE_ATTR) || m.target.hasAttribute("data-noir-prepaint") || m.target.hasAttribute("data-noir-meta"))) return true;
    return false;
  }

  // Pure DOM/attribute-only Frame-0 cutout candidate check (ZERO layout reads/getComputedStyle inside MutationObserver!)
  function inspectPreviewContainer(container) {
    if (!active || nativeDarkFloorOnly || textFloorOnly || !container || !container.isConnected) return;
    try {
      var imgs = container.tagName === "IMG" ? [container] : (container.querySelectorAll ? container.querySelectorAll("img") : []);
      if (!imgs || !imgs.length) return;
      var tv = cachedThemeVars(document);
      var anyUnclassified = false;
      var lim = Math.min(imgs.length, 24);
      for (var i = 0; i < lim; i++) {
        var im = imgs[i];
        if (!im || !im.isConnected || isQrOrBarcode(im)) continue;
        if (im.hasAttribute("data-noir-timg-kind")) continue;
        anyUnclassified = true;
        if (tv) enqueueImageJob(im, window, tv, true);
      }
      if (anyUnclassified && hasActiveLightMats) scheduleLightMatOverlaySync(document, window);
    } catch (_) {}
  }

  // An element that GAINS or changes text (script-filled prices, counters, SPA templates) must be re-audited:
  // its audit signature ignores text, and it may have had no text at all when first seen (floor skipped it).
  function markTextDirty(el) {
    if (!el || el.nodeType !== 1) return;
    nodeAuditSig.delete(el);
    dirtyAttrNodes.add(el);
  }
  function collectDirtyFromMutation(m) {
    if (dirtyNodes.size + dirtyAttrNodes.size >= 600) { fullScanNeeded = true; return; }
    if (m.type === "characterData") {
      // Only blank -> text transitions matter (the element was skipped as text-less); value changes of text that
      // was already audited (tickers, counters, live tables) must not flood the dirty set.
      var cdp = m.target && m.target.parentElement;
      if (cdp && m.target.nodeValue && m.target.nodeValue.trim() && !(m.oldValue && m.oldValue.trim())) markTextDirty(cdp);
      return;
    }
    if (m.type === "childList" && m.addedNodes && m.addedNodes.length) {
      for (var j = 0; j < m.addedNodes.length; j++) {
        var added = m.addedNodes[j];
        if (added && added.nodeType === 3 && added.nodeValue && added.nodeValue.trim()) {
          var hadText = false;
          if (m.removedNodes) for (var rn = 0; rn < m.removedNodes.length; rn++) {
            var rnode = m.removedNodes[rn];
            if (rnode && rnode.nodeType === 3 && rnode.nodeValue && rnode.nodeValue.trim()) { hadText = true; break; }
          }
          if (!hadText) markTextDirty(m.target);   // gained text; a plain text replacement was already audited
          continue;
        }
        if (added && added.nodeType === 1) {
          dirtyNodes.add(added);
          if (added.tagName === "IMG" || (added.querySelector && added.querySelector("img"))) dirtyHasImages = true;
        }
      }
    } else if (m.type === "attributes" && m.target && m.target.nodeType === 1) {
      var mt = m.target;
      var mTag = mt.tagName ? mt.tagName.toLowerCase() : "";
      if (mTag === "img" && (m.attributeName === "src" || m.attributeName === "srcset" || m.attributeName === "data-src" || m.attributeName === "data-lazy-src")) {
        dirtyHasImages = true;
        mt.__noirImgHooked = false;
        queuedImages.delete(mt);
        var tvSwap = active ? cachedThemeVars(document) : null;
        if (tvSwap) enqueueImageJob(mt, window, tvSwap, true);
      }
      if (m.attributeName === "class") {
        if (mTag === "html" || mTag === "body" || mTag === "main" || mTag === "header" || mTag === "footer" || mTag === "nav") return;
        var isCtrl = mTag === "button" || mTag === "label" || mTag === "a" || mTag === "li" || mt.hasAttribute("role") || mt.hasAttribute("data-noir-selected");
        if (!isCtrl) return;
      }
      if (m.attributeName === "open" || m.attributeName === "hidden" || m.attributeName === "aria-hidden" || m.attributeName === "aria-expanded" || m.attributeName === "data-open") {
        dirtyNodes.add(mt);
        if (mt.querySelectorAll) {
          if (mt.querySelector("img")) dirtyHasImages = true;
        }
      } else dirtyAttrNodes.add(mt);
    }
  }

  function isNoirLifecycleStyle(el) {
    if (!el || el.nodeType !== 1 || el.tagName !== "STYLE" || !el.classList || !el.classList.contains("noir")) return false;
    // Incremental noir-dynamic / noir-images stylesheet streaming must NOT cancel and restart full 4000-node scans!
    if (el.classList.contains("noir-dynamic") || el.classList.contains("noir-images")) return false;
    return true;
  }

  function startObservers() {
    if (!headObserver && document.head && typeof MutationObserver !== "undefined") {
      headObserver = new MutationObserver(function (mutations) {
        var needVarScan = false;
        var needFullRepair = false;
        for (var i = 0; i < mutations.length; i++) {
          var m = mutations[i];
          if (isOwnMutation(m)) continue;
          if (m.target && m.target.tagName === "STYLE" && m.target.classList && m.target.classList.contains("noir")) {
            if (isNoirLifecycleStyle(m.target) || m.attributeName === "disabled") { scheduleRepair(true); return; }
            needVarScan = true;
            continue;
          }
          if (m.type === "attributes" && m.target && m.target.tagName === "LINK" && (m.attributeName === "rel" || m.attributeName === "media")) { needVarScan = true; needFullRepair = true; }
          if (m.addedNodes && m.addedNodes.length) {
            for (var j = 0; j < m.addedNodes.length; j++) {
              var an = m.addedNodes[j];
              if (isNoirLifecycleStyle(an)) { scheduleRepair(true); return; }
              if (an.nodeType === 1 && (an.tagName === "STYLE" || an.tagName === "LINK")) needVarScan = true;
            }
          }
          if (m.removedNodes && m.removedNodes.length) {
            for (var k = 0; k < m.removedNodes.length; k++) {
              if (isNoirLifecycleStyle(m.removedNodes[k])) { scheduleRepair(true); return; }
            }
          }
        }
        if (needVarScan) scheduleVarRescan();
        if (needFullRepair) scheduleRepair(true);
      });
      headObserver.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["disabled", "class", "rel", "media"] });
    }

    if (!bodyObserver && document.body && typeof MutationObserver !== "undefined") {
      bodyObserver = new MutationObserver(function (mutations) {
        if (!active && !isNoirActiveInDoc(document) && !(document.getElementById && document.getElementById("noir-prepaint-shield"))) return;
        var found = false;
        var hadLayoutChange = false;
        for (var i = 0; i < mutations.length; i++) {
          var mut = mutations[i];
          if (isOwnMutation(mut)) continue;
          if (mut.type === "childList" || mut.attributeName === "open" || mut.attributeName === "hidden" || mut.attributeName === "aria-hidden" || mut.attributeName === "aria-expanded" || mut.attributeName === "data-open" || mut.attributeName === "src" || mut.attributeName === "srcset") {
            hadLayoutChange = true;
          }
          collectDirtyFromMutation(mut);
          found = true;
        }
        if (hadLayoutChange && hasActiveLightMats) scheduleLightMatOverlaySync(document, window);
        if (found && (active || isNoirActiveInDoc(document))) scheduleRepair(false);
      });
      // Do NOT observe "style" or "class" across the entire body (prevents animation/hover/Noir-inline-style mutation storms!)
      bodyObserver.observe(document.body, { childList: true, subtree: true, characterData: true, characterDataOldValue: true, attributes: true, attributeFilter: ["open", "hidden", "aria-hidden", "aria-expanded", "data-open", "src", "srcset", "data-src", "data-lazy-src", "aria-selected", "aria-pressed", "aria-checked", "aria-current", "data-selected", "data-active", "data-checked", "data-state"] });
    }

    // Deletion Ledger #4: Full peer-group re-sync on change / input / click for radios, tabs, options, and filter pills
    if (!window.__noirInputChangeHooked && document.body) {
      window.__noirInputChangeHooked = true;
      // Capture-phase IMG load listener catches responsive <picture>/<source srcset> swaps (e.g. iPad rotation/zoom) with zero per-node leaks
      document.addEventListener("load", function (ev) {
        if (!active || nativeDarkFloorOnly || textFloorOnly || !ev || !ev.target || ev.target.tagName !== "IMG") return;
        var img = ev.target;
        var curSrc = img.currentSrc || img.getAttribute("src") || "";
        if (!curSrc) return;
        var prevSrc = imgLastCurrentSrc.get(img);
        if (prevSrc === curSrc) return;
        imgLastCurrentSrc.set(img, curSrc);
        if ((prevSrc && prevSrc !== curSrc) || img.hasAttribute("data-noir-timg-kind") || isProductCutoutHeuristic(img, window, img.naturalWidth || 0, img.naturalHeight || 0, curSrc.toLowerCase(), false)) {
          var tvLoad = cachedThemeVars(document);
          if (tvLoad) enqueueImageJob(img, window, tvLoad, false);
        }
      }, { capture: true, passive: true });
      var queueFullPeerGroup = function (t) {
        activeSelectedNodes.forEach(function (sn) {
          if (sn && sn.isConnected) dirtyAttrNodes.add(sn);
          else activeSelectedNodes.delete(sn);
        });
        var host = (t.closest && t.closest("label, button, li, [role='option'], [role='checkbox'], [role='radio'], [role='tab'], [role='button']")) || t.parentElement || t;
        if (host) {
          dirtyNodes.add(host);
          var groupRoot = (host.closest && host.closest('[role="radiogroup"], [role="tablist"], [role="listbox"], fieldset, form')) || host.parentElement;
          if (groupRoot && groupRoot.children) {
            for (var gi = 0; gi < Math.min(groupRoot.children.length, 32); gi++) {
              if (groupRoot.children[gi].nodeType === 1) dirtyAttrNodes.add(groupRoot.children[gi]);
            }
          }
        }
        if (t.nextElementSibling) dirtyAttrNodes.add(t.nextElementSibling);
        if (t.id && document.querySelector) {
          try {
            var escId = (typeof CSS !== "undefined" && CSS.escape) ? CSS.escape(t.id) : t.id.replace(/"/g, '\\"');
            var lbl = document.querySelector('label[for="' + escId + '"]');
            if (lbl) dirtyNodes.add(lbl);
          } catch (_) {}
        }
        if (t.tagName === "INPUT" && t.type === "radio" && t.name && document.querySelectorAll) {
          try {
            var escName = (typeof CSS !== "undefined" && CSS.escape) ? CSS.escape(t.name) : t.name.replace(/"/g, '\\"');
            var peers = document.querySelectorAll('input[type="radio"][name="' + escName + '"]');
            for (var pi = 0; pi < peers.length; pi++) {
              var p = peers[pi];
              if (p.parentElement) dirtyNodes.add(p.parentElement);
              if (p.nextElementSibling) dirtyAttrNodes.add(p.nextElementSibling);
              if (p.id) {
                var pEsc = (typeof CSS !== "undefined" && CSS.escape) ? CSS.escape(p.id) : p.id.replace(/"/g, '\\"');
                var pl = document.querySelector('label[for="' + pEsc + '"]');
                if (pl) dirtyAttrNodes.add(pl);
              }
            }
          } catch (_) {}
        }
      };
      ["change", "input"].forEach(function (evtName) {
        document.addEventListener(evtName, function (ev) {
          if (!active || !ev || !ev.target || ev.target.nodeType !== 1) return;
          queueFullPeerGroup(ev.target);
          nextFrame(runRepair);
        }, { capture: true, passive: true });
      });
      var PREVIEW_CONTAINER_SEL = PRODUCT_CONTAINER_SELECTOR + ', [class*="preview" i], [class*="popover" i], [class*="tooltip" i], [class*="dropdown" i], [class*="menu" i], [class*="hover" i], [role="menu"], [role="tooltip"], [role="dialog"], dialog, [popover], details, tr';
      var inspectControlledPortal = function (target) {
        try {
          var trig = target && target.closest ? target.closest('[aria-controls], [aria-describedby], [popovertarget]') : null;
          if (!trig) return;
          var ids = ((trig.getAttribute("aria-controls") || "") + " " + (trig.getAttribute("aria-describedby") || "") + " " + (trig.getAttribute("popovertarget") || "")).trim();
          if (!ids) return;
          var parts = ids.split(/\s+/);
          for (var p = 0; p < Math.min(parts.length, 4); p++) {
            var ctlEl = parts[p] && document.getElementById ? document.getElementById(parts[p]) : null;
            if (ctlEl) inspectPreviewContainer(ctlEl);
          }
        } catch (_) {}
      };
      document.addEventListener("click", function (ev) {
        if (!active || !ev || !ev.target || ev.target.nodeType !== 1) return;
        var ctrl = ev.target.closest && ev.target.closest("button, label, a, li, input, [role='button'], [role='option'], [role='radio'], [role='checkbox'], [role='tab']");
        var portalTrig = !ctrl && ev.target.closest && ev.target.closest('[aria-controls], [aria-describedby], [popovertarget], summary, details');
        if (ctrl) {
          queueFullPeerGroup(ctrl);
          scheduleRepair(false);
        }
        if (ctrl || portalTrig) {
          // Inspect action-opened dialogs, popovers, controlled portals, and quick-view previews on the next animation frame
          nextFrame(function () {
            if (!active) return;
            try {
              var opened = document.querySelectorAll('dialog[open], [popover]:popover-open, [role="dialog"]:not([aria-hidden="true"])');
              for (var oi = 0; oi < Math.min(opened.length, 6); oi++) inspectPreviewContainer(opened[oi]);
            } catch (_) {}
            inspectControlledPortal(ev.target);
            var box = ev.target.closest ? ev.target.closest(PREVIEW_CONTAINER_SEL) : null;
            if (box) inspectPreviewContainer(box);
          });
        }
      }, { capture: true, passive: true });
      document.addEventListener("toggle", function (ev) {
        if (active && ev && ev.target && ev.target.nodeType === 1) {
          nextFrame(function () { inspectPreviewContainer(ev.target); });
        }
      }, { capture: true, passive: true });
      document.addEventListener("focusin", function (ev) {
        if (!active || !ev || !ev.target || ev.target.nodeType !== 1) return;
        inspectControlledPortal(ev.target);
        var box = ev.target.closest ? ev.target.closest(PREVIEW_CONTAINER_SEL) : null;
        if (box) inspectPreviewContainer(box);
      }, { capture: true, passive: true });
      document.addEventListener("mouseover", function (ev) {
        if (!active || !ev || !ev.target || ev.target.nodeType !== 1) return;
        var card = (ev.target.closest && ev.target.closest(PREVIEW_CONTAINER_SEL)) || ev.target.parentElement;
        if (!card || card === document.body || card === document.documentElement) { lastHoverCard = null; return; }
        if (card === lastHoverCard) return;
        lastHoverCard = card;
        inspectControlledPortal(ev.target);
        inspectPreviewContainer(card);
      }, { capture: true, passive: true });
      window.addEventListener("scroll", function () {
        if (!active || !hasActiveLightMats || lightMatScrollTimer) return;
        lightMatScrollTimer = setTimeout(function () {
          lightMatScrollTimer = null;
          if (active && hasActiveLightMats) scheduleLightMatOverlaySync(document, window);
        }, 120);
      }, { passive: true });
    }

    // Deletion Ledger #8: Viewport-first IntersectionObserver with 350px rootMargin (defers off-screen canvas readbacks)
    if (!intersectionObserver && typeof IntersectionObserver !== "undefined" && document.body) {
      intersectionObserver = new IntersectionObserver(function (entries) {
        if (!active) return;
        var added = false;
        var tv = null;
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) {
            var tgt = entries[i].target;
            if (tgt && tgt.tagName === "IMG") {
              try { intersectionObserver.unobserve(tgt); } catch (_) {}
              if (!tv) tv = cachedThemeVars(document);
              if (tv) enqueueImageJob(tgt, window, tv, false);
            } else {
              dirtyNodes.add(tgt);
              added = true;
            }
          }
        }
        if (added) scheduleRepair(false);
      }, { rootMargin: "350px" });
      try {
        var cvEls = document.querySelectorAll('[style*="content-visibility"], img[loading="lazy"]');
        for (var c = 0; c < Math.min(cvEls.length, 40); c++) intersectionObserver.observe(cvEls[c]);
      } catch (_) {}
    }
  }

  try {
    if (Element.prototype.attachShadow && !Element.prototype.attachShadow.__noirPatched) {
      var origAttachShadow = Element.prototype.attachShadow;
      var patchedAttachShadow = function (init) {
        var sr = origAttachShadow.call(this, init);
        if (sr && active) {
          var tv = cachedThemeVars(document);
          if (tv) attachShadowTracking(sr, window, tv);
        }
        return sr;
      };
      patchedAttachShadow.__noirPatched = true;
      Element.prototype.attachShadow = patchedAttachShadow;
    }
  } catch (_) {}

  try {
    if (!window.__noirHistoryHooked && window.history) {
      window.__noirHistoryHooked = true;
      var onSpaNavigate = function () { scheduleRepair(true); };
      var origPush = history.pushState, origReplace = history.replaceState;
      if (typeof origPush === "function") history.pushState = function () { var r = origPush.apply(this, arguments); onSpaNavigate(); return r; };
      if (typeof origReplace === "function") history.replaceState = function () { var r = origReplace.apply(this, arguments); onSpaNavigate(); return r; };
      window.addEventListener("popstate", onSpaNavigate, { passive: true });
      window.addEventListener("hashchange", onSpaNavigate, { passive: true });
    }
  } catch (_) {}

  // Colourful WebGL art (not pastel, so not inverted) under Core-LIGHTENED text: the headline crosses black and a
  // bright wave, and no single text colour clears both (stripe.com hero, nav). The bridge publishes each canvas's
  // sampled luminance as an 8x5 grid (data-noir-canvas-lum); where light text actually sits on a bright cell, the
  // canvas is dimmed (brightness 0.55: a 0.5-luminance pink drops to ~0.13, so #eaeaea text clears 4.5:1).
  // Canvases with no light text over their bright paint are never touched. Bounded: 4 hit-tests per bright cell.
  var canvasDimTimer = null, canvasDimPending = false, canvasDimLastRun = 0;
  function syncCanvasDim() {
    canvasDimLastRun = Date.now();
    if (!active || nativeDarkFloorOnly || textFloorOnly) { revalidateRasterInk(); return; }
    var cvs = document.querySelectorAll('canvas[data-noir-canvas-lum]:not([data-noir-canvas-adapt="1"]):not([data-noir-canvas-dim])');
    canvasDimPending = cvs.length > 0;
    for (var i = 0; i < cvs.length && i < 12; i++) {
      var cv = cvs[i], grid = cv.getAttribute("data-noir-canvas-lum") || "";
      if (grid.length !== 40) continue;
      var r = cv.getBoundingClientRect();
      if (!r || r.width < 40 || r.height < 40) continue;
      var dim = false;
      for (var c = 0; c < 40 && !dim; c++) {
        var ch = grid.charAt(c);
        if (ch === "-" || parseInt(ch, 16) < 6) continue;          // composited luminance < 0.4: light text is fine
        var cx = c % 8, cy = (c / 8) | 0;
        for (var q = 0; q < 4 && !dim; q++) {
          var x = r.left + (cx + (q % 2 ? 0.7 : 0.3)) * r.width / 8, y = r.top + (cy + (q < 2 ? 0.3 : 0.7)) * r.height / 5;
          if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) continue;
          var hit = document.elementFromPoint(x, y);
          for (var d = 0; hit && hit !== cv && d < 3 && !dim; d++, hit = hit.parentElement) {
            if (!hasDirectText(hit) || hit.contains(cv)) continue;
            // r12: raster ink is our own provisional verdict over text Core painted LIGHT; it must not decide whether
            // the canvas is adapted (otherwise the outcome depended on which verdict landed first: r8 webgl gate missed
            // under full-suite load). Once adapted, revalidateRasterInk below drops the ink.
            if (hit.getAttribute && hit.getAttribute("data-noir-text") === "ink" && rasterInkedEls.has(hit)) { dim = true; break; }
            var hcs = getComputedStyle(hit), fg = parseColor(hcs.webkitTextFillColor || hcs.color) || parseColor(hcs.color);
            if (fg && fg.a >= 0.5 && relativeLuminance(fg) > 0.4) dim = true;
          }
        }
      }
      if (dim) {
        // Brightness 0.55 leaves a WHITE backdrop at ~#8c8c8c: light text on it reads ~2.5:1 (live: stripe.com/startups
        // hero after r4's chromatic guard stopped adapting its pink-wave-on-white canvas). Mostly-light => full adapt.
        var lightCells = 0, opaqueCells = 0;
        for (var lc = 0; lc < 40; lc++) { var lch = grid.charAt(lc); if (lch === "-") continue; opaqueCells++; if (parseInt(lch, 16) >= 11) lightCells++; }
        cv.setAttribute("data-noir-canvas-dim", opaqueCells >= 8 && lightCells / opaqueCells >= 0.5 ? "adapt" : "1");
      }
    }
    if (fillTextEls.size) queueFillTextCheck(null);   // a canvas verdict changes what image-filled text sits on
    if (pendingCanvasTextEls.size) {
      // Bounded: this runs on every canvas verdict and (while canvases are pending) on scroll. Only on-screen text is
      // hit-tested, at most 24 per run, and an element that never lands on a light canvas is dropped after 5 tries.
      var pSnap = Array.from(pendingCanvasTextEls), pChecked = 0, pvh = window.innerHeight || 0, pvw = window.innerWidth || 0, prc = rasterCtx(null);
      for (var pi = 0; pi < pSnap.length && pChecked < 24; pi++) {
        var pe = pSnap[pi];
        if (!pe || !pe.isConnected) { pendingCanvasTextEls.delete(pe); continue; }
        if (rasterInkVerdict.has(pe)) { pendingCanvasTextEls.delete(pe); continue; }
        var pr0 = pe.getClientRects ? pe.getClientRects()[0] : null;
        if (!pr0 || pr0.width <= 0 || pr0.bottom < 0 || pr0.top > pvh || pr0.right < 0 || pr0.left > pvw) continue;
        pChecked++;
        if (rasterCoversText(pe, pr0, window, prc)) {
          pendingCanvasTextEls.delete(pe);
          queueRasterTextCheck(pe);
        } else {
          var tries = (pendingCanvasTries.get(pe) || 0) + 1;
          pendingCanvasTries.set(pe, tries);
          if (tries >= 5) pendingCanvasTextEls.delete(pe);
        }
      }
    }
    revalidateRasterInk();
  }
  // Image-filled text (background-clip:text + url() artwork, no gradient stops to lift): the artwork was made for the
  // AUTHOR's backdrop. Where Noir turned that light backdrop dark — a Core-darkened section, or a light WebGL canvas the
  // bridge adapted — dark artwork vanishes (live: stripe.com/startups "Scale. Grow.", navy on black once the hero wave
  // was adapted). It is lifted (r13: never-darkening x' = .5x + .5, hue kept) only when the author backdrop was light AND what is painted
  // behind it now is dark; rasters Noir leaves alone (photos, video, unadapted canvases) keep the author's design.
  var fillTextEls = new Set(), fillTextTimer = null;
  function queueFillTextCheck(el) {
    if (el && fillTextEls.size < 200) fillTextEls.add(el);
    if (!fillTextTimer) fillTextTimer = setTimeout(function () { fillTextTimer = null; try { flushFillTextChecks(); } catch (_) {} }, 150);
  }
  // What is painted behind the text NOW: { now: "dark"|"light", authorLight: true|undefined } or null (unknown raster).
  function fillBackdropNow(el, win) {
    var r = el.getClientRects ? el.getClientRects()[0] : null;
    if (!r || r.width < 1) return null;
    var px = r.left + Math.min(r.width / 2, 24), py = r.top + r.height / 2;
    if (px >= 0 && py >= 0 && px <= (win.innerWidth || 0) && py <= (win.innerHeight || 0) && win.document.elementsFromPoint) {
      var hit = win.document.elementsFromPoint(px, py);
      for (var i = 0; i < hit.length && i < 14; i++) {
        var he = hit[i];
        if (he === el || el.contains(he)) continue;
        var tag = he.localName;
        if (tag === "canvas") {
          if (he.getAttribute("data-noir-canvas-adapt") === "1" || he.getAttribute("data-noir-canvas-dim") === "adapt") return { now: "dark", authorLight: true };
          var g = he.getAttribute("data-noir-canvas-lum") || "", cr = he.getBoundingClientRect();
          if (g.length !== 40 || cr.width < 1 || cr.height < 1 || he.hasAttribute("data-noir-canvas-dim")) return null;
          var cx = Math.min(7, Math.max(0, Math.floor((px - cr.left) / cr.width * 8))), cy = Math.min(4, Math.max(0, Math.floor((py - cr.top) / cr.height * 5)));
          var ch = g.charAt(cy * 8 + cx);
          if (ch === "-") continue;                       // transparent there: whatever is below shows through
          return parseInt(ch, 16) >= 9 ? { now: "light" } : null;
        }
        if (tag === "img" || tag === "picture" || tag === "video") { var mr = he.getBoundingClientRect(); if (mr.width >= 60 && mr.height >= 30) return null; continue; }
        var hcs = win.getComputedStyle(he), hb = parseColor(hcs.backgroundColor);
        if (hb && hb.a >= 0.72) return { now: relativeLuminance(hb) < 0.2 ? "dark" : (relativeLuminance(hb) > 0.4 ? "light" : null) };
        if (hcs.backgroundImage && hcs.backgroundImage.indexOf("url(") !== -1) return null;   // raster backdrop: unknown
      }
    }
    var eb = getEffectiveBackground(el.parentElement || el, win, getCanvasBackground(win, { r: 0, g: 0, b: 0, a: 1 }, null), null);
    return eb ? { now: relativeLuminance(eb) < 0.2 ? "dark" : "light" } : null;
  }
  function flushFillTextChecks() {
    if (!active || !fillTextEls.size) return;
    var els = [], verdicts = [];
    fillTextEls.forEach(function (e) { if (!e.isConnected) fillTextEls.delete(e); else els.push(e); });
    for (var i = 0; i < els.length; i++) verdicts.push(fillBackdropNow(els[i], window));
    // Author backdrop (Noir sheets off, one batch): first opaque background up the ancestor chain; none = white page.
    var needAuthor = [];
    for (var j = 0; j < els.length; j++) if (verdicts[j] && verdicts[j].now === "dark" && verdicts[j].authorLight === undefined) needAuthor.push(j);
    if (needAuthor.length) {
      requestAuthorRead({
        read: function () {
          for (var n = 0; n < needAuthor.length; n++) {
            var a = els[needAuthor[n]].parentElement, light = true;
            for (var d = 0; a && a.nodeType === 1 && d < 24; a = a.parentElement, d++) {
              var c = parseColor(window.getComputedStyle(a).backgroundColor);
              if (c && c.a >= 0.72) { light = relativeLuminance(c) > 0.5; break; }
            }
            verdicts[needAuthor[n]].authorLight = light;
          }
        },
        apply: function () { applyFillTextVerdicts(els, verdicts); }
      });
      return;
    }
    applyFillTextVerdicts(els, verdicts);
  }
  function applyFillTextVerdicts(els, verdicts) {
    var prevFlush = isFlushingWrites;
    isFlushingWrites = true;
    try {
      for (var k = 0; k < els.length; k++) {
        var v = verdicts[k];
        if (!v) continue;                                 // unknown raster behind: keep the current state
        var want = v.now === "dark" && v.authorLight === true;
        if (want && els[k].getAttribute("data-noir-fill-invert") !== "1") els[k].setAttribute("data-noir-fill-invert", "1");
        else if (!want && els[k].hasAttribute("data-noir-fill-invert")) els[k].removeAttribute("data-noir-fill-invert");
      }
    } finally { isFlushingWrites = prevFlush; }
  }
  function scheduleCanvasDim() {
    if (canvasDimTimer) return;
    var wait = Math.max(120, 600 - (Date.now() - canvasDimLastRun));
    canvasDimTimer = setTimeout(function () { canvasDimTimer = null; try { syncCanvasDim(); } catch (_) {} }, wait);
  }
  document.addEventListener("__noir_canvas_lum", function () { if (active) { canvasDimPending = true; scheduleCanvasDim(); } }, { passive: true });
  // Text over a canvas scrolls into place long after the grid was published (<= 1 run per 600 ms while scrolling).
  window.addEventListener("scroll", function () { if (active && canvasDimPending) scheduleCanvasDim(); }, { passive: true });

  // 120ms trailing debounce for __noir_cssom_mutated (incremental updates skip full 4000-node rescans)
  document.addEventListener("__noir_cssom_mutated", function (ev) {
    if (!active) return;
    var isIncremental = !!(ev && ev.detail && ev.detail.incremental);
    if (cssomDebounceTimer) clearTimeout(cssomDebounceTimer);
    cssomDebounceTimer = setTimeout(function () {
      cssomDebounceTimer = null;
      if (active) {
        scheduleVarRescan();
        scheduleRepair(!isIncremental);
      }
    }, DEBOUNCE_MS);
  }, { passive: true });

  window.addEventListener("contentvisibilityautostatechange", function (ev) {
    if (active && ev && ev.target && ev.target.nodeType === 1) { dirtyNodes.add(ev.target); scheduleRepair(false); }
  }, { passive: true });
  window.addEventListener("pageshow", function (ev) {
    if (ev && ev.persisted) { lastThemeKey = ""; scheduleRepair(true); }
  }, { passive: true });
  window.addEventListener("pagehide", function () {
    if (sharedSampleCanvas) {
      try { sharedSampleCanvas.width = 0; sharedSampleCanvas.height = 0; } catch (_) {}
      sharedSampleCanvas = null;
      sharedSampleCtx = null;
    }
    if (canvas2dSampleCanvas) {
      try { canvas2dSampleCanvas.width = 0; canvas2dSampleCanvas.height = 0; } catch (_) {}
      canvas2dSampleCanvas = null;
      canvas2dSampleCtx = null;
    }
  }, { passive: true });

  // Unified Core Noir Lifecycle Bridge (called directly by WNHost.enable/disable/reload/destroy & WNContainer._makeContainer)
  window.__noirCoreLifecycle = {
    onState: function (event) {
      try {
        if (event === "disable" || event === "destroy") {
          teardownAll();
        } else if (event === "reload") {
          lastThemeKey = "";
          fullScanNeeded = true;
          scheduleRepair(true);
        } else if (event === "enable") {
          fullScanNeeded = true;
          scheduleRepair(true);
        }
      } catch (_) {}
    },
    // Core finished (re)writing a stylesheet: computed colours changed without any element mutation, so earlier
    // audit verdicts may be stale. Trailing 120 ms debounce; the gap between forced re-audits backs off
    // (300 ms -> 1 s -> 3 s -> 10 s) because CSS-in-JS apps can complete styles indefinitely, and nothing runs
    // while the page is hidden (one catch-up audit on becoming visible) — battery matters on iOS.
    onStylesUpdated: function () {
      try {
        if (!active || stylesRescanTimer) return;
        if (document.visibilityState === "hidden") { stylesRescanPendingHidden = true; return; }
        var now = performance.now ? performance.now() : Date.now();
        var n = stylesRescanCount;
        var minGap = n < 10 ? 300 : n < 30 ? 1000 : n < 60 ? 3000 : 10000;
        var wait = Math.max(120, minGap - (now - lastStylesRescanAt));
        stylesRescanTimer = setTimeout(runStylesRescan, wait);
      } catch (_) {}
    },
    onSubContainer: function (subRoot) {
      try {
        if (!active || !subRoot) return;
        var tv = cachedThemeVars(document);
        if (!tv) return;
        if (typeof ShadowRoot !== "undefined" && subRoot instanceof ShadowRoot) {
          if (trackedShadowRoots.has(subRoot) || trackedShadowRoots.size < MAX_SHADOW_ROOTS) {
            attachShadowTracking(subRoot, window, tv);
          }
        } else if (subRoot.nodeType === 9 && subRoot !== document) {
          trackedFrameDocs.add(subRoot);
          repairRoot(subRoot, subRoot.defaultView || window, tv, false, null, null, activePassId);
        }
      } catch (_) {}
    }
  };

  try {
    if (window !== window.top && (window.innerWidth === 0 || window.innerHeight === 0)) {
      var onVisibleResize = function () {
        if (window.innerWidth > 0 && window.innerHeight > 0) { window.removeEventListener("resize", onVisibleResize); scheduleRepair(true); }
      };
      window.addEventListener("resize", onVisibleResize, { passive: true });
    }
  } catch (_) {}

  window.__noirEnhance = {
    repairNow: function () { fullScanNeeded = true; runRepair(); },
    teardown: teardownAll,
    isActive: function () { return active; },
    parseColor: parseColor,
    contrastRatio: contrastRatio,
    rgbToOklch: rgbToOklch,
    oklchToRgb: oklchToRgb,
    liftTextGradientOklch: liftTextGradientOklch,
    remapDarkMidGray: remapDarkMidGray,
    classifyPixelsByClusters: classifyPixelsByClusters,
    resolveTimgAttr: resolveTimgAttr,
    isProductCutoutHeuristic: isProductCutoutHeuristic,
    syncLightMatOverlays: syncLightMatOverlays,
    syncCanvasDim: syncCanvasDim,
    normalizeHost: normalizeHost,
    detectNativeDarkMode: function () { return detectNativeDarkMode(document, window); },
    trackedCounts: function () { return { shadows: trackedShadowRoots.size, frames: trackedFrameDocs.size, colorCache: colorCache.size, imgCache: imageUrlCache.size }; },
    getTransparentMode: getActiveTransparentMode,
    getCutoutMode: getActiveTransparentMode,
    getPrefs: function () { return Object.assign({}, prefs); },
    setTransparentMode: function (mode, scope) {
      var m = normalizeMode(mode, "");
      if (!m) return;
      var prevMode = getActiveTransparentMode();
      if (scope === "default") prefs.defaultMode = m;
      else {
        var h = normalizeHost(window.location && window.location.hostname);
        if (h) prefs.perSite[h] = m;
        else prefs.defaultMode = m;
      }
      persistPrefsCache();
      try {
        if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local && chrome.storage.local.set) {
          var obj = {}; obj[PREFS_KEY] = Object.assign({}, prefs);
          chrome.storage.local.set(obj);
        }
      } catch (_) {}
      applyTransparentModeToExisting();
      if (isLightMatMode(prevMode) !== isLightMatMode(m) || (m !== "original" && prevMode === "original")) {
        fullScanNeeded = true;
        scheduleRepair(true);
      }
    },
    setCutoutMode: function (mode, scope) {
      window.__noirEnhance.setTransparentMode(mode, scope);
    }
  };

  /*__NOIR_DEV_FORENSICS_START__*/
  // Dev/test-only hooks (stripped from release with the forensics block) used by run_jsc_v2_tests.js.
  window.__noirDevHooks = {
    runIncrementalPass: function (nodes) { (nodes || []).forEach(function (n) { dirtyAttrNodes.add(n); }); runRepair(); },
    isImageQueued: function (img) { return queuedImages.has(img); },
    collectMutation: function (m) { collectDirtyFromMutation(m, []); },
    isSubframe: function () { return IS_SUBFRAME; },
    plannedSurfaceRgb: plannedSurfaceRgb,
    rasterBehind: function (el) { var r = el.getClientRects()[0]; return r ? rasterBehind(el, r.left + Math.min(r.width / 2, 12), r.top + r.height / 2, window, null) : null; },
    rasterVerdict: function (el) { return rasterInkVerdict.has(el) ? rasterInkVerdict.get(el) : "unset"; },
    planSmall: function (el) {
      var cs = window.getComputedStyle(el), a = {}, rm = [], r = el.getBoundingClientRect(), tv = cachedThemeVars(document);
      var w = planSmallControlMarks(el, cs, parseColor(cs.backgroundColor), window, tv, {}, r, a, rm);
      return { wrote: w, attrs: a, remove: rm, hiddenOnly: hasOnlyVisuallyHiddenText(el, cs, window, {}), kidsHidden: childrenAllHidden(el), light: !!tv.isLightTheme, sig: nodeAuditSig.get(el) || null };
    },
    labelWatch: function (el) { return { has: labelGlyphWatch.has(el), key: labelGlyphWatch.get(el) || null, now: labelGlyphPaintKey(el), size: labelGlyphWatch.size }; },
    planLabel: function (el) {
      var cs = window.getComputedStyle(el), a = {}, rm = [], r = el.getBoundingClientRect(), tv = cachedThemeVars(document), pa = window.getComputedStyle(el, "::after");
      var w = planLabelGlyphs(el, cs, window, tv, {}, r, a, rm);
      return { wrote: w, attrs: a, remove: rm, masked: isMaskedGlyph(pa), content: pa.content, mw: pa.width, mh: pa.height, paint: pa.backgroundColor, raster: !!rasterBehind(el, r.left + Math.min(r.width / 2, 24), r.top + r.height / 2, window, null), memo: glyphCorePaint.get(el) || null, sig: nodeAuditSig.get(el) || null };
    },
    reaudit: function (el) { nodeAuditSig.delete(el); dirtyAttrNodes.add(el); runRepair(); },
    unrevealed: function (el) { return { has: unrevealedSmall.has(el), size: unrevealedSmall.size }; }
  };
  window.__noirDumpForensics = function (reset) {
    if (reset) { devPerfStats.slices = 0; devPerfStats.maxSliceMs = 0; devPerfStats.totalSliceMs = 0; devPerfStats.writesFlushed = 0; devPerfStats.pendingStyleMs = 0; devPerfStats.maxPendingStyleMs = 0; devPerfStats.maxSliceInclPendingMs = 0; }
    return {
      active: active,
      nativeDarkFloorOnly: nativeDarkFloorOnly,
      perf: Object.assign({}, devPerfStats, { passLog: devPerfStats.passLog.slice() }),
      counts: window.__noirEnhance.trackedCounts(),
      tagged: {
        selected: document.querySelectorAll ? document.querySelectorAll("[data-noir-selected]").length : 0,
        transparentInputs: document.querySelectorAll ? document.querySelectorAll("[data-noir-input-transparent]").length : 0,
        cutoutSlots: document.querySelectorAll ? document.querySelectorAll("[data-noir-timg-slot]").length : 0,
        cutoutImgs: document.querySelectorAll ? document.querySelectorAll("[data-noir-timg]").length : 0,
        gradText: document.querySelectorAll ? document.querySelectorAll("[data-noir-grad-text]").length : 0
      }
    };
  };
  /*__NOIR_DEV_FORENSICS_END__*/

  // Synchronously hydrate cached prefs at 0ms before loadPrefs()/startObservers() to eliminate startup mode flash & redundant double scans
  try {
    var rawCachedPrefs = window.localStorage && window.localStorage.getItem("__noirPrefsCacheV1");
    if (rawCachedPrefs) prefs = normalizePrefs(JSON.parse(rawCachedPrefs));
  } catch (_) {}
  loadPrefs();
  try {
    if (!window.__noirCutoutKeyHooked) {
      window.__noirCutoutKeyHooked = true;
      window.addEventListener("keydown", function (ev) {
        if (ev.altKey && ev.shiftKey && (ev.key === "C" || ev.key === "c")) {
          var next = VALID_MODES[(VALID_MODES.indexOf(getActiveTransparentMode()) + 1) % VALID_MODES.length];
          window.__noirEnhance.setTransparentMode(next);
          persistPrefsCache();
        }
      }, { passive: true });
    }
  } catch (_) {}

  if (document.readyState === "loading") {
    var bodyWaiter = null;
    if (document.body) { startObservers(); }
    else if (typeof MutationObserver !== "undefined" && document.documentElement) {
      bodyWaiter = new MutationObserver(function () {
        if (document.body) { bodyWaiter.disconnect(); bodyWaiter = null; startObservers(); }
      });
      bodyWaiter.observe(document.documentElement, { childList: true });
      setTimeout(function () { if (bodyWaiter) { try { bodyWaiter.disconnect(); } catch (_) {} bodyWaiter = null; } }, 2500);
    }
    document.addEventListener("DOMContentLoaded", function () {
      if (bodyWaiter) { try { bodyWaiter.disconnect(); } catch (_) {} bodyWaiter = null; }
      startObservers();
      scheduleRepair(true);
    }, { once: true, passive: true });
  } else {
    startObservers();
    scheduleRepair(true);
  }
})();
