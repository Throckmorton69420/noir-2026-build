/* Noir Pre-Paint FOUC Shield, Stage 0 Cutout Slot Guard & Early Document Guard (document_start)
 * Offline, zero-telemetry, Safari WebKit MV2/AppExt safe. Target <= 0.4ms macOS / 0.8ms iOS.
 */
(function noirPrepaintBootstrap() {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.__noirPrepaintLoaded) return;
  window.__noirPrepaintLoaded = true;

  var ct = "";
  try { ct = String(document.contentType || "").toLowerCase(); } catch (_) {}
  if (ct === "application/pdf") { window.__noirSkipDocument = "pdf"; return; }
  if (ct === "image/svg+xml") { window.__noirSkipDocument = "svg"; return; }

  var PREPAINT_ID = "noir-prepaint-shield";
  var isPlainText = ct === "text/plain" || ct === "application/json" || ct === "application/xml" || ct === "text/xml";

  // Passive, offline, zero-telemetry early ring buffer (absorbed by noir-enhance.js).
  try {
    var DIAG_PRE_MAX = 80;
    if (!Array.isArray(window.__noirDiagBuf)) window.__noirDiagBuf = [];
    window.__noirDiagPush = function (kind, data) {
      try {
        var b = window.__noirDiagBuf;
        if (!Array.isArray(b)) return;
        b.push({ t: Date.now(), src: "prepaint", k: String(kind || "event"), d: data || null });
        if (b.length > DIAG_PRE_MAX) b.splice(0, b.length - DIAG_PRE_MAX);
      } catch (_) {}
    };
  } catch (_) {}

  var cachedAntiSmear = false;
  var cachedIsLightTheme = false;
  var cachedThemeBg = "";
  try {
    var rawCache = window.localStorage && window.localStorage.getItem("__noirPrefsCacheV1");
    if (rawCache) {
      var parsedCache = JSON.parse(rawCache);
      if (parsedCache) {
        if (parsedCache.antiSmear) cachedAntiSmear = true;
        if (parsedCache.isLightTheme) cachedIsLightTheme = true;
        if (typeof parsedCache.themeBg === "string") {
          var tb = parsedCache.themeBg.trim();
          var rgbM = tb.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/);
          if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(tb) || (rgbM && +rgbM[1] <= 255 && +rgbM[2] <= 255 && +rgbM[3] <= 255)) {
            cachedThemeBg = tb;
          }
        }
      }
    }
  } catch (_) {}
  var cachedThemeText = "";
  var cachedNativeDark = false;
  var cachedSiteDisabled = false;
  var cachedThemeUpdatedAt = 0;
  try {
    var pc2 = window.localStorage && JSON.parse(window.localStorage.getItem("__noirPrefsCacheV1") || "null");
    if (pc2 && typeof pc2.themeText === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(pc2.themeText.trim())) cachedThemeText = pc2.themeText.trim();
    if (pc2 && typeof pc2.themeUpdatedAt === "number" && isFinite(pc2.themeUpdatedAt)) cachedThemeUpdatedAt = pc2.themeUpdatedAt;
    cachedNativeDark = !!(window.localStorage && window.localStorage.getItem("__noirNativeDarkV1") === "2");
    if (!cachedNativeDark && window.localStorage && window.localStorage.getItem("__noirNativeDarkV1") === "1") {
      try { window.localStorage.removeItem("__noirNativeDarkV1"); } catch (_) {}
    }
    cachedSiteDisabled = !!(window.localStorage && window.localStorage.getItem("__noirSiteDisabledV1") === "1");
  } catch (_) {}
  var canvasHex = cachedThemeBg || (cachedAntiSmear ? "#010101" : "#000000");

  function injectPrepaintStyle() {
    if (document.getElementById(PREPAINT_ID)) return;
    var root = document.documentElement;
    if (!root) return;
    var style = document.createElement("style");
    style.id = PREPAINT_ID;
    style.className = "stylus";
    style.setAttribute("data-noir-prepaint", "1");
    style.setAttribute("media", "screen");
    if (cachedIsLightTheme) {
      style.textContent = "@media screen{:root{color-scheme:light only!important}}";
    } else if (isPlainText) {
      style.textContent =
        "@media screen{" +
        ":root,html,body{background-color:" + canvasHex + "!important;color:#e5e5e5!important;color-scheme:dark!important;color-scheme:dark only!important}" +
        "pre{background-color:" + canvasHex + "!important;color:#e5e5e5!important}" +
        "}";
    } else {
      // Stage 0 Zero-Pop-In: OLED canvas + transparent-image treatments ready before first paint
      style.textContent =
        "@media screen{" +
        ":root,html,body{background-color:" + canvasHex + "!important;color-scheme:dark!important;color-scheme:dark only!important;--noir-surface-0:" + canvasHex + ";--noir-surface-1:color-mix(in srgb," + canvasHex + " 94%,#ffffff);--noir-surface-2:color-mix(in srgb," + canvasHex + " 89%,#ffffff)}" +
        "::view-transition-old(root),::view-transition-new(root),::view-transition-group(root){background-color:" + canvasHex + "!important}" +
        // Stage 0: image treatments exist the moment their attribute lands (same values as noir-enhance's sheet).
        "html body img[data-noir-timg=\"invert\"]{filter:invert(1) hue-rotate(180deg) var(--noir-img-filter,brightness(1))!important}" +
        "html body img[data-noir-timg=\"plate\"]{background-color:var(--noir-enh-bg,#ffffff)!important;filter:var(--noir-img-filter,none)!important}" +
        "html body img[data-noir-timg=\"studio-gray\"]{background-color:#c4c8ce!important;background-image:none!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important;filter:var(--noir-img-filter,none)!important}" +
        "html body img[data-noir-timg=\"light-pill\"]{background-color:#e6e8ec!important;background-image:none!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important;filter:var(--noir-img-filter,none)!important}" +
        "html body img[data-noir-timg=\"white-mat\"]{background-color:#ffffff!important;background-image:none!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important;filter:var(--noir-img-filter,none)!important}" +
        "html body img[data-noir-timg=\"neutral-pad\"]{background-color:#2c2f36!important;background-image:none!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.14)!important;filter:var(--noir-img-filter,none)!important}" +
        "html body img[data-noir-timg=\"wash\"]{filter:brightness(0.1) var(--noir-img-filter,brightness(1))!important}" +
        "html body img[data-noir-timg=\"backdrop\"]{filter:brightness(0.32) saturate(0.85) var(--noir-img-filter,brightness(1))!important}" +
        "html body img[data-noir-timg=\"stage\"]{background-color:var(--noir-enh-bg,#c4c8ce)!important;background-image:none!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important;filter:var(--noir-img-filter,none)!important;mix-blend-mode:normal!important}" +
        "html body img[data-noir-timg=\"merge\"]{background-color:#d8dce2!important;background-image:none!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important;filter:var(--noir-img-filter,none)!important;mix-blend-mode:normal!important}" +
        "html body img[data-noir-timg=\"dim\"]{filter:brightness(0.84) var(--noir-img-filter,brightness(1))!important}" +
        "html body img[data-noir-timg=\"dim-rim\"]{filter:brightness(0.84) drop-shadow(1px 0 0 rgba(255,255,255,0.5)) drop-shadow(-1px 0 0 rgba(255,255,255,0.5)) drop-shadow(0 1px 0 rgba(255,255,255,0.5)) drop-shadow(0 -1px 0 rgba(255,255,255,0.5)) var(--noir-img-filter,brightness(1))!important}" +
        "html body img[data-noir-timg=\"outline\"]{filter:drop-shadow(1px 0 0 #fff) drop-shadow(-1px 0 0 #fff) drop-shadow(0 1px 0 #fff) drop-shadow(0 -1px 0 #fff) var(--noir-img-filter,brightness(1))!important;background-color:transparent!important}" +
        "html body img[data-noir-timg=\"halo\"]{filter:drop-shadow(0 0 0.75px rgba(255,255,255,0.55)) var(--noir-img-filter,brightness(1))!important;background-color:transparent!important}" +
        "}";
    }
    try { (document.head || root).appendChild(style); } catch (_) {}
  }

  // r11 load veil. The shield above darkens only the root canvas; until Core has its config and its sheet is painted,
  // the page's own white surfaces (body, cards, headers of a slow SPA) paint white over it: the light flash reported
  // on Radiopaedia-style pages, measured at 0.4-1.0 of the viewport for 150-2600 ms in WebKitGTK when the config reply is
  // slow. The veil is the classic fallback: every element gets the canvas as its background and a light text colour
  // until Core is active and its sheet has painted. It sits in the noir-floor layer that this script declares before
  // any page sheet, so its !important outranks author !important (incl. Tailwind "!" utilities); inline !important
  // still wins, which is acceptable for a few hundred ms. background-image is left alone, so photos and gradients
  // show. Not used under a light theme, for plain-text documents (the shield already themes them), or on an origin
  // where Core last stood down for the page's own dark mode (its brand colours would flash neutral).
  var VEIL_ID = "noir-prepaint-veil";
  var veilAllowed = !cachedIsLightTheme && !isPlainText && !cachedNativeDark && !cachedSiteDisabled;
  var veilWanted = veilAllowed;
  function injectVeil() {
    if (!veilWanted || document.getElementById(VEIL_ID) || !document.documentElement) return;
    var v = document.createElement("style");
    v.id = VEIL_ID;
    v.setAttribute("data-noir-prepaint", "1");
    var fg = cachedThemeText || "#e5e5e5";
    v.textContent = "@layer noir-floor{@media screen{html,body,body :not(iframe){background-color:" + canvasHex +
      "!important;color:" + fg + "!important;border-color:color-mix(in srgb," + fg + " 22%," + canvasHex + ")!important;" +
      "-webkit-text-fill-color:currentColor!important;caret-color:" + fg + "!important}body ::placeholder{color:color-mix(in srgb," + fg + " 60%," + canvasHex + ")!important}}}";
    try { (document.head || document.documentElement).appendChild(v); } catch (_) {}
  }
  var veilTimer = 0;
  function hasActiveNoirSheet() {
    try {
      var styles = document.querySelectorAll("style.noir");
      for (var i = 0; i < styles.length; i++) {
        if (!styles[i].disabled && (!styles[i].sheet || !styles[i].sheet.disabled) && styles[i].textContent && styles[i].textContent.trim().length > 0) return true;
      }
    } catch (_) {}
    return false;
  }
  function diagPre(kind, data) {
    try { if (typeof window.__noirDiagPush === "function") window.__noirDiagPush(kind, data); } catch (_) {}
  }
  function removeVeil(reason) {
    veilWanted = false;
    if (veilTimer) { clearTimeout(veilTimer); veilTimer = 0; }
    try {
      var el = document.getElementById(VEIL_ID);
      if (el && el.parentNode) { el.parentNode.removeChild(el); diagPre("veil-removed", { r: reason || "done" }); }
    } catch (_) {}
  }
  var PERM_OFF_REASONS = { alwaysOff: 1, forceAlwaysDisabled: 1, disabledUntilTimestamp: 1, activeDarkMode: 1, darkModeNotEnabled: 1 };
  var inactiveTimer = 0;
  function cancelInactiveTimer() { if (inactiveTimer) { clearTimeout(inactiveTimer); inactiveTimer = 0; } }
  function isPermanentInactive(v) {
    if (!v || v.active !== false) return false;
    if (v.destroy || v.nd) return true;
    return !!(v.reason && PERM_OFF_REASONS[v.reason]);
  }
  function releaseForInactive(reason) {
    cancelInactiveTimer();
    handoffDone();
    removePrepaintShield();
    removeVeil(reason || "core-inactive");
    restoreMetaTags();
  }
  function scheduleInactiveRelease(v) {
    if (isPermanentInactive(v)) { releaseForInactive(v.destroy ? "core-destroy" : (v.reason || "core-nd")); return; }
    if (inactiveTimer) return;
    inactiveTimer = setTimeout(function () {
      inactiveTimer = 0;
      var st = window.__noirCoreState;
      if (st && st.active === true) return;
      if (hasActiveNoirSheet()) return;
      releaseForInactive("core-inactive-settled");
    }, 350);
  }
  // Lift the veil only once Core has painted a non-empty style.noir sheet + two frames (dark-to-dark handover),
  // with a 2400ms ceiling so cold-start wake-ups on iOS Safari 27.3 never flash white prematurely or leave a page stuck veiled.
  function liftVeilAfterPaint() {
    if (veilTimer) return;
    var raf = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
    var started = Date.now();
    function check() {
      if (!veilWanted) { veilTimer = 0; return; }
      var timedOut = Date.now() - started >= 2400;
      if (hasActiveNoirSheet() || timedOut) {
        var r = hasActiveNoirSheet() ? "core-sheet" : "timeout-2400ms";
        raf(function () {
          raf(function () {
            if (!veilWanted) return;
            if (!timedOut && !hasActiveNoirSheet()) { veilTimer = setTimeout(check, 50); return; }
            removeVeil(r);
          });
        });
        veilTimer = setTimeout(function () {
          if (!veilWanted) return;
          if (!timedOut && !hasActiveNoirSheet()) { veilTimer = setTimeout(check, 50); return; }
          removeVeil(r + "-bg");
        }, 120);
        return;
      }
      veilTimer = setTimeout(check, 50);
    }
    veilTimer = setTimeout(check, 32);
  }
  try {
    var coreStateVal = window.__noirCoreState;
    Object.defineProperty(window, "__noirCoreState", {
      configurable: true, enumerable: false,
      get: function () { return coreStateVal; },
      set: function (v) {
        // r35: Core's reload() republishes the same state for every style update (50 identical writes within 2 ms on
        // google.com in the r34 export). A write that changes nothing is stored and otherwise ignored.
        var same = false;
        try { same = !!(v && coreStateVal && v.active === coreStateVal.active && !!v.handoff === !!coreStateVal.handoff && !!v.destroy === !!coreStateVal.destroy && (v.reason || null) === (coreStateVal.reason || null) && !!v.nd === !!coreStateVal.nd); } catch (_) {}
        coreStateVal = v;
        if (same && v.active === true && !veilWanted) return;
        try {
          if (v && v.active === true) {
            cancelInactiveTimer();
            diagPre("core-state", { active: true, sheet: hasActiveNoirSheet() });
            handoffDone();
            liftVeilAfterPaint();
          } else if (v && v.active === false && !v.handoff) {
            diagPre("core-state", { active: false, nd: !!(v.nd), reason: v.reason || null, destroy: !!(v.destroy) });
            scheduleInactiveRelease(v);
          }
        } catch (_) {}
      }
    });
  } catch (_) {}

  function ensureMetaTag(name, content) {
    if (window !== window.top) return;
    var head = document.head;
    if (!head) return;
    try {
      var metas = head.querySelectorAll('meta[name="' + name + '"]');
      var own = head.querySelector('meta[data-noir-meta="' + name + '"]');
      for (var i = 0; i < metas.length; i++) {
        if (metas[i] !== own) {
          if (!metas[i].hasAttribute("data-noir-orig-content")) {
            metas[i].setAttribute("data-noir-orig-content", metas[i].getAttribute("content") || "");
          }
          if (metas[i].getAttribute("content") !== content) metas[i].setAttribute("content", content);
        }
      }
      if (!own && metas.length === 0) {
        own = document.createElement("meta");
        own.setAttribute("name", name);
        own.setAttribute("content", content);
        own.setAttribute("data-noir-meta", name);
        head.appendChild(own);
      } else if (own && own.getAttribute("content") !== content) {
        // Write only on change: a color-scheme meta write invalidates the whole document's style, and this runs on
        // every repair pass (measured: ~20 rewrites per 3 s scroll, 60-100 ms recalc each on large pages).
        own.setAttribute("content", content);
      }
    } catch (_) {}
  }

  function removePrepaintShield() {
    try {
      var el = document.getElementById(PREPAINT_ID);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    } catch (_) {}
  }

  function restoreMetaTags() {
    if (window !== window.top) return;
    try {
      var own = document.querySelectorAll("meta[data-noir-meta]");
      for (var i = 0; i < own.length; i++) {
        if (own[i].parentNode) own[i].parentNode.removeChild(own[i]);
      }
      var orig = document.querySelectorAll("meta[data-noir-orig-content]");
      for (var j = 0; j < orig.length; j++) {
        orig[j].setAttribute("content", orig[j].getAttribute("data-noir-orig-content") || "");
        orig[j].removeAttribute("data-noir-orig-content");
      }
    } catch (_) {}
  }

  // Cascade-layer order is fixed by FIRST appearance, and for !important declarations an EARLIER layer wins over
  // later layers and over all unlayered rules. Tailwind v4's "!" utilities are !important inside @layer utilities,
  // which beats any unlayered !important an extension injects. Declaring Noir's legibility-floor layer before the page's
  // own stylesheets lets those few floor rules (duplicated into it by noir-enhance) outrank author layers. Theme-
  // independent: the floor also runs under light themes. Kept for the page's lifetime (an empty statement paints nothing).
  if (document.documentElement && !document.querySelector("style[data-noir-layer-order]")) {
    try {
      var layerOrder = document.createElement("style");
      layerOrder.setAttribute("data-noir-layer-order", "1");
      layerOrder.textContent = "@layer noir-floor;";
      document.documentElement.insertBefore(layerOrder, document.documentElement.firstChild);
    } catch (_) {}
  }

  var prepaintScheme = cachedIsLightTheme ? "light only" : "dark only";
  diagPre("init", { disabled: cachedSiteDisabled, nd: cachedNativeDark, light: cachedIsLightTheme, bg: canvasHex, head: !!document.head, rs: document.readyState });
  if (!cachedSiteDisabled) {
    injectPrepaintStyle();
    injectVeil();
    // `only` on both poles: Safari 27.3 Adaptive Dark Mode recolours (luminance-inverts) any page it judges light unless its
    // scheme carries `only` (or `light dark`); plain `dark` is not a documented opt-out. Script cannot see ADM's output, so
    // the opt-out has to be declared, before first paint, on every path that themes the page.
    if (document.head) {
      if (!cachedIsLightTheme) ensureMetaTag("theme-color", canvasHex);
      ensureMetaTag("color-scheme", prepaintScheme);
    } else if (typeof MutationObserver !== "undefined" && document.documentElement) {
      var headWaiter = new MutationObserver(function () {
        if (document.head) {
          headWaiter.disconnect();
          if (document.getElementById(PREPAINT_ID)) {
            if (!cachedIsLightTheme) ensureMetaTag("theme-color", canvasHex);
            ensureMetaTag("color-scheme", prepaintScheme);
          }
        }
      });
      headWaiter.observe(document.documentElement, { childList: true });
      setTimeout(function () { try { headWaiter.disconnect(); } catch (_) {} }, 2500);
    }
  }
  try {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.local && typeof chrome.storage.local.get === "function") {
      chrome.storage.local.get(["noirThemeMetaV1"], function (res) {
        if (chrome.runtime && chrome.runtime.lastError) return;
        var tm = res && res.noirThemeMetaV1;
        if (!tm || typeof tm !== "object") return;
        var uAt = typeof tm.updatedAt === "number" && isFinite(tm.updatedAt) ? tm.updatedAt : 0;
        if (uAt <= cachedThemeUpdatedAt) return;
        cachedThemeUpdatedAt = uAt;
        var nextBg = (typeof tm.themeBg === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(tm.themeBg.trim())) ? tm.themeBg.trim() : "";
        var nextText = (typeof tm.themeText === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(tm.themeText.trim())) ? tm.themeText.trim() : "";
        var nextLight = !!tm.isLightTheme;
        if (nextBg !== cachedThemeBg || nextLight !== cachedIsLightTheme || nextText !== cachedThemeText) {
          cachedThemeBg = nextBg; cachedIsLightTheme = nextLight; cachedThemeText = nextText;
          canvasHex = cachedThemeBg || (cachedAntiSmear ? "#010101" : "#000000");
          prepaintScheme = cachedIsLightTheme ? "light only" : "dark only";
          try {
            if (window.localStorage) {
              var curC = JSON.parse(window.localStorage.getItem("__noirPrefsCacheV1") || "{}") || {};
              curC.themeBg = cachedThemeBg; curC.themeText = cachedThemeText; curC.isLightTheme = cachedIsLightTheme; curC.themeUpdatedAt = cachedThemeUpdatedAt;
              window.localStorage.setItem("__noirPrefsCacheV1", JSON.stringify(curC));
            }
          } catch (_) {}
          veilAllowed = !cachedIsLightTheme && !isPlainText && !cachedNativeDark && !cachedSiteDisabled;
          if (!cachedSiteDisabled && (!window.__noirCoreState || window.__noirCoreState.active !== true)) {
            var oldSh = document.getElementById(PREPAINT_ID);
            if (oldSh) { removePrepaintShield(); injectPrepaintStyle(); }
            var oldVeil = document.getElementById(VEIL_ID);
            if (oldVeil) {
              if (oldVeil.parentNode) oldVeil.parentNode.removeChild(oldVeil);
              if (veilAllowed) { veilWanted = true; injectVeil(); }
              else { veilWanted = false; if (veilTimer) { clearTimeout(veilTimer); veilTimer = 0; } }
            }
            if (document.head && document.getElementById(PREPAINT_ID)) {
              if (!cachedIsLightTheme) ensureMetaTag("theme-color", canvasHex);
              ensureMetaTag("color-scheme", prepaintScheme);
            }
          }
        }
      });
    }
  } catch (_) {}

  var verifyStartedAt = 0;
  var verifyTimer = 0;
  function scheduleVerify(delayMs) {
    if (verifyTimer) clearTimeout(verifyTimer);
    verifyTimer = setTimeout(verifyNoirOrRelease, delayMs);
  }
  function verifyNoirOrRelease() {
    verifyTimer = 0;
    if (!verifyStartedAt) verifyStartedAt = Date.now();
    if (window.__noirCoreState && window.__noirCoreState.active === true) return;
    if (!window.__noirCoreState && document.readyState !== "complete" && !window.__noirPrepaintWaitedLoad) {
      window.__noirPrepaintWaitedLoad = true;
      window.addEventListener("load", function () { scheduleVerify(300); }, { once: true, passive: true });
      return;
    }
    var hasNoir = false;
    try {
      var styles = document.querySelectorAll("style.noir");
      for (var i = 0; i < styles.length; i++) {
        if (!styles[i].disabled && (!styles[i].sheet || !styles[i].sheet.disabled) && styles[i].textContent && styles[i].textContent.trim().length > 0) {
          hasNoir = true;
          break;
        }
      }
    } catch (_) {}
    var enhActive = !!(window.__noirEnhance && window.__noirEnhance.isActive && window.__noirEnhance.isActive());
    if (hasNoir || enhActive || isPlainText) return;
    if (!window.__noirCoreState && Date.now() - verifyStartedAt < 8000) {
      scheduleVerify(300);
      return;
    }
    diagPre("verify-release", { coreState: !!window.__noirCoreState, waitedMs: Date.now() - verifyStartedAt, hasNoir: hasNoir, enhActive: enhActive });
    removePrepaintShield();
    removeVeil("verify-release");
    restoreMetaTags();
  }

  var BRIDGE_NONCE = "";
  try {
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      var arr = new Uint32Array(4);
      crypto.getRandomValues(arr);
      BRIDGE_NONCE = "nb-" + arr[0].toString(36) + "-" + arr[1].toString(36) + "-" + arr[2].toString(36) + "-" + arr[3].toString(36);
    }
  } catch (_) {}
  if (!BRIDGE_NONCE) BRIDGE_NONCE = "nb-" + Math.random().toString(36).slice(2) + "-" + Date.now().toString(36);

  try {
    var bridgeUrl = "";
    if (typeof chrome !== "undefined" && chrome.runtime && typeof chrome.runtime.getURL === "function") {
      bridgeUrl = chrome.runtime.getURL("dist/content/noir-main-bridge.js");
    } else if (typeof safari !== "undefined" && safari.extension && safari.extension.baseURI) {
      bridgeUrl = safari.extension.baseURI + "dist/content/noir-main-bridge.js";
    }
    var inlineBridge = "/* Noir MAIN-World Bridge: Closed Shadow DOM, Per-rAF Throttled CSSOM Bridge, & Pastel WebGL Shader Adaptation\n * Loaded synchronously inline at document_start when CSP permits, or via web_accessible_resources fallback.\n */\n(function noirMainWorldBridge() {\n  \"use strict\";\n  if (typeof window === \"undefined\" || typeof document === \"undefined\") return;\n  if (window.__noirMainBridgeLoaded) return;\n  window.__noirMainBridgeLoaded = true;\n\n  var BRIDGE_NONCE = \"\";\n  try {\n    var curSc = document.currentScript || document.querySelector(\"script[data-noir-bridge]\");\n    if (curSc && curSc.getAttribute) {\n      BRIDGE_NONCE = curSc.getAttribute(\"data-noir-nonce\") || \"\";\n      curSc.removeAttribute(\"data-noir-nonce\");\n    }\n  } catch (_) {}\n\n  var closedShadowRoots = [];\n  var closedObservers = new WeakMap();\n  var pastelWebGLCanvases = new Set();\n  var currentShadowCss = \"\";\n  var bridgeActive = false;\n  var cssomRafPending = false;\n\n  function pruneClosedRoots() {\n    for (var i = closedShadowRoots.length - 1; i >= 0; i--) {\n      var sr = closedShadowRoots[i];\n      if (!sr || !sr.host || !sr.host.isConnected) {\n        var obs = sr ? closedObservers.get(sr) : null;\n        if (obs) { try { obs.disconnect(); } catch (_) {} closedObservers.delete(sr); }\n        closedShadowRoots.splice(i, 1);\n      }\n    }\n  }\n\n  function srgbLin(c) {\n    var v = c / 255;\n    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);\n  }\n  function parseRgbSimple(str) {\n    if (!str || str === \"transparent\" || str === \"none\") return null;\n    var m = String(str).match(/^rgba?\\(\\s*([\\d.]+)[,\\s]+([\\d.]+)[,\\s]+([\\d.]+)(?:[,\\/\\s]+([\\d.]+))?\\s*\\)$/i);\n    if (!m) return null;\n    return { r: parseFloat(m[1]), g: parseFloat(m[2]), b: parseFloat(m[3]), a: m[4] !== undefined ? parseFloat(m[4]) : 1 };\n  }\n  function relLum(c) {\n    return 0.2126 * srgbLin(c.r) + 0.7152 * srgbLin(c.g) + 0.0722 * srgbLin(c.b);\n  }\n\n  function scanClosedNodes(nodes) {\n    if (!nodes || !nodes.length || !bridgeActive) return;\n    var reads = [];\n    var lim = Math.min(nodes.length, 200);\n    for (var i = 0; i < lim; i++) {\n      var el = nodes[i];\n      if (!el || el.nodeType !== 1) continue;\n      var tag = el.tagName ? el.tagName.toLowerCase() : \"\";\n      if (tag === \"style\" || tag === \"script\" || tag === \"img\" || tag === \"video\" || tag === \"canvas\" || tag === \"svg\") continue;\n      var cs = null;\n      try { cs = window.getComputedStyle(el); } catch (_) {}\n      if (!cs || cs.display === \"none\") continue;\n      var bg = parseRgbSimple(cs.backgroundColor);\n      var fg = parseRgbSimple(cs.color);\n      var needSurf = !!(bg && bg.a >= 0.45 && relLum(bg) > 0.45);\n      var needText = !!(fg && fg.a >= 0.5 && relLum(fg) < 0.25);\n      if (needSurf || needText) reads.push({ el: el, surf: needSurf, text: needText });\n    }\n    if (!reads.length) return;\n    var flush = function () {\n      for (var j = 0; j < reads.length; j++) {\n        var r = reads[j];\n        if (!r.el.isConnected) continue;\n        if (r.surf && r.el.getAttribute(\"data-noir-surface\") !== \"card\") r.el.setAttribute(\"data-noir-surface\", \"card\");\n        if (r.text && r.el.getAttribute(\"data-noir-text\") !== \"base\") r.el.setAttribute(\"data-noir-text\", \"base\");\n      }\n    };\n    if (typeof requestAnimationFrame === \"function\") requestAnimationFrame(flush);\n    else flush();\n  }\n\n  // Per-rAF throttled CSSOM notification (advisory only \u2014 NEVER echoes BRIDGE_NONCE to MAIN world!)\n  var lastCssomEmitMs = 0;\n  function notifyCssomMutated(isStructural) {\n    if (!bridgeActive || cssomRafPending) return;\n    var now = typeof performance !== \"undefined\" ? performance.now() : Date.now();\n    if (!isStructural && now - lastCssomEmitMs < 180) return;\n    cssomRafPending = true;\n    var emit = function () {\n      cssomRafPending = false;\n      lastCssomEmitMs = typeof performance !== \"undefined\" ? performance.now() : Date.now();\n      try {\n        document.dispatchEvent(new CustomEvent(\"__noir_cssom_mutated\", { detail: { incremental: !isStructural } }));\n      } catch (_) {}\n    };\n    if (typeof requestAnimationFrame === \"function\") requestAnimationFrame(emit);\n    else setTimeout(emit, 16);\n  }\n\n  function applyCssToClosedRoot(sr, cssText) {\n    if (!sr || !cssText) return;\n    try {\n      var st = sr.querySelector(\"style[data-noir-enhance]\");\n      if (!st) {\n        st = document.createElement(\"style\");\n        st.className = \"stylus\";\n        st.setAttribute(\"data-noir-enhance\", \"1\");\n        st.setAttribute(\"media\", \"screen\");\n        st.textContent = cssText;\n        sr.appendChild(st);\n      } else {\n        if (st.className !== \"stylus\") st.className = \"stylus\";\n        if (st.textContent !== cssText) st.textContent = cssText;\n      }\n      if (sr.children && sr.children.length) {\n        var initList = [];\n        for (var c = 0; c < Math.min(sr.children.length, 60); c++) initList.push(sr.children[c]);\n        scanClosedNodes(initList);\n      }\n      if (typeof MutationObserver !== \"undefined\" && !closedObservers.has(sr)) {\n        var obs = new MutationObserver(function (muts) {\n          if (!bridgeActive) return;\n          // Re-ensure our sheet: `shadowRoot.innerHTML = template` (Lit/vanilla web components) and\n          // framework re-renders replace ALL children, silently deleting style[data-noir-enhance].\n          try {\n            if (currentShadowCss && !sr.querySelector(\"style[data-noir-enhance]\")) {\n              var rst = document.createElement(\"style\");\n              rst.className = \"stylus\";\n              rst.setAttribute(\"data-noir-enhance\", \"1\");\n              rst.setAttribute(\"media\", \"screen\");\n              rst.textContent = currentShadowCss;\n              sr.appendChild(rst);\n            }\n          } catch (_) {}\n          var dirty = [];\n          for (var i = 0; i < muts.length; i++) {\n            var m = muts[i];\n            if (m.type === \"attributes\") {\n              if (m.attributeName && m.attributeName.indexOf(\"data-noir-\") === 0) continue;\n              if (m.target && m.target.nodeType === 1) dirty.push(m.target);\n            } else if (m.type === \"childList\" && m.addedNodes) {\n              for (var k = 0; k < m.addedNodes.length; k++) {\n                if (m.addedNodes[k].nodeType === 1) dirty.push(m.addedNodes[k]);\n              }\n            }\n          }\n          if (dirty.length) scanClosedNodes(dirty);\n        });\n        obs.observe(sr, { childList: true, subtree: true, attributes: true, attributeFilter: [\"style\", \"class\"] });\n        closedObservers.set(sr, obs);\n      }\n    } catch (_) {}\n  }\n\n  function removeCssFromClosedRoots() {\n    for (var i = closedShadowRoots.length - 1; i >= 0; i--) {\n      var sr = closedShadowRoots[i];\n      if (!sr || !sr.host || !sr.host.isConnected) {\n        closedShadowRoots.splice(i, 1);\n        continue;\n      }\n      try {\n        var st = sr.querySelector(\"style[data-noir-enhance]\");\n        if (st && st.parentNode) st.parentNode.removeChild(st);\n        var els = sr.querySelectorAll(\"[data-noir-surface], [data-noir-text]\");\n        for (var j = 0; j < els.length; j++) {\n          els[j].removeAttribute(\"data-noir-surface\");\n          els[j].removeAttribute(\"data-noir-text\");\n        }\n      } catch (_) {}\n    }\n    pastelWebGLCanvases.forEach(function (c) {\n      if (c && c.isConnected) c.removeAttribute(\"data-noir-canvas-adapt\");\n      else pastelWebGLCanvases.delete(c);\n    });\n    lumCanvases.forEach(function (c) { if (c) { c.removeAttribute(\"data-noir-canvas-lum\"); c.removeAttribute(\"data-noir-webgl\"); } });\n    lumCanvases.clear();\n  }\n\n\n  // ---- WebGL light-canvas detection (clearColor + sampled pixels) ----\n  var glStates = new WeakMap();\n  var sampledGlStates = new Set();   // states only (no canvas refs): bounded by canvases ever drawn\n  // ms after a canvas's first draw; then every SAMPLE_EVERY ms while it keeps drawing ON SCREEN (scroll-revealed\n  // scenes change long after load). One batch = one GPU sync at the end of a frame the page already rendered.\n  var SAMPLE_AT = [250, 1000, 3000];\n  var SAMPLE_EVERY = 4000;\n  function glState(cv) {\n    var st = glStates.get(cv);\n    if (!st) { st = { clear: false, pixel: null, pend: null, n: 0, t0: 0, last: 0, pending: false }; glStates.set(cv, st); if (sampledGlStates.size < 256) sampledGlStates.add(st); }\n    return st;\n  }\n  function defaultFboBound(gl) {\n    try {\n      if (typeof gl.getParameter !== \"function\") return true;\n      if (gl.FRAMEBUFFER_BINDING !== undefined && gl.getParameter(gl.FRAMEBUFFER_BINDING) !== null) return false;\n    } catch (_) {}\n    return true;\n  }\n  function applyPastel(cv, st) {\n    // Sampled pixels (what was really drawn) outrank the clear colour once a verdict exists.\n    var want = st.pixel !== null ? st.pixel : !!st.clear;\n    if (want === pastelWebGLCanvases.has(cv)) return;\n    if (want) {\n      pastelWebGLCanvases.add(cv);\n      if (bridgeActive && cv.getAttribute(\"data-noir-canvas-adapt\") !== \"1\") cv.setAttribute(\"data-noir-canvas-adapt\", \"1\");\n    } else {\n      pastelWebGLCanvases.delete(cv);\n      if (cv.hasAttribute(\"data-noir-canvas-adapt\")) cv.removeAttribute(\"data-noir-canvas-adapt\");\n    }\n  }\n  function scheduleGlSample(gl) {\n    var cv = gl && gl.canvas;\n    if (!cv || cv.tagName !== \"CANVAS\") return;          // OffscreenCanvas: never on screen directly\n    if (bridgeActive && cv.getAttribute(\"data-noir-webgl\") !== \"1\") { try { cv.setAttribute(\"data-noir-webgl\", \"1\"); lumCanvases.add(cv); } catch (_) {} }\n    var st = glState(cv);\n    if (st.pending) return;\n    var now = performance.now();\n    if (!st.t0) st.t0 = now;\n    // If clearColor already marked this canvas light, verify its first drawn frame immediately via microtask\n    // so static/on-demand colorful 3D WebGL renders are never left photo-negatived waiting for a 250ms draw.\n    var urgentVerify = !!(st.clear && st.pixel === null && st.n === 0);\n    if (!urgentVerify && (st.n < SAMPLE_AT.length ? (now - st.t0 < SAMPLE_AT[st.n]) : (now - st.last < SAMPLE_EVERY))) return;\n    st.pending = true;\n    Promise.resolve().then(function () {\n      st.pending = false;\n      st.last = performance.now();\n      try { if (sampleGl(gl, cv, st)) st.n++; } catch (_) {}\n    });\n  }\n  var lumCanvases = new Set();\n  function publishLum(cv, grid) {\n    if (!bridgeActive || /^-*$/.test(grid)) return;\n    if (cv.getAttribute(\"data-noir-canvas-lum\") === grid) return;\n    cv.setAttribute(\"data-noir-canvas-lum\", grid);\n    lumCanvases.add(cv);\n    try { document.dispatchEvent(new CustomEvent(\"__noir_canvas_lum\")); } catch (_) {}\n  }\n  var px1 = new Uint8Array(4);\n  // Returns true when a sample was actually taken (skips don't consume the early schedule).\n  function sampleGl(gl, cv, st) {\n    if (typeof gl.isContextLost === \"function\" && gl.isContextLost()) return false;\n    // Multi-pass scenes often leave an offscreen framebuffer bound after their final blit (stripe.com hero wave:\n    // every frame ends with an FBO bound, so the canvas was never classified and stayed white). Read the DEFAULT\n    // framebuffer (the canvas) anyway: bind null for reading, then restore the page's binding exactly.\n    var fbTarget = 0, prevFb = null;\n    try {\n      if (typeof gl.getParameter === \"function\") {\n        var useRead = gl.READ_FRAMEBUFFER !== undefined && gl.READ_FRAMEBUFFER_BINDING !== undefined;  // WebGL2 reads READ_FRAMEBUFFER\n        fbTarget = useRead ? gl.READ_FRAMEBUFFER : gl.FRAMEBUFFER;\n        prevFb = gl.getParameter(useRead ? gl.READ_FRAMEBUFFER_BINDING : gl.FRAMEBUFFER_BINDING);\n      }\n    } catch (_) { return false; }\n    if (prevFb !== null && prevFb !== undefined && (typeof gl.bindFramebuffer !== \"function\" || fbTarget === undefined)) return false;\n    if (prevFb === undefined) prevFb = null;\n    // WebGL2: reading into a client array with a PIXEL_PACK_BUFFER bound is INVALID_OPERATION \u2014 never leave a GL\n    // error for the page's own getError() to find.\n    try { if (gl.PIXEL_PACK_BUFFER_BINDING !== undefined && gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) !== null) return false; } catch (_) { return false; }\n    var w = gl.drawingBufferWidth | 0, h = gl.drawingBufferHeight | 0;\n    if (w < 32 || h < 32) return false;\n    if (st.n >= SAMPLE_AT.length && typeof cv.getBoundingClientRect === \"function\") {\n      var vr = cv.getBoundingClientRect(), vh = window.innerHeight || 0;\n      if (vh && (vr.bottom < 0 || vr.top > vh)) return false;  // off screen: nothing to keep legible\n    }\n    // Mark WebGL canvas so noir-enhance distinguishes unsampled WebGL canvases from 2D canvases.\n    try { if (bridgeActive && cv.getAttribute(\"data-noir-webgl\") !== \"1\") { cv.setAttribute(\"data-noir-webgl\", \"1\"); lumCanvases.add(cv); } } catch (_) {}\n    // 8x5 grid, rows top-down (GL rows are bottom-up). Each cell -> one char of data-noir-canvas-lum:\n    // \"-\" = mostly transparent, else hex digit of luminance*15 \u2014 noir-enhance dims a canvas only where LIGHT text\n    // actually sits on a bright cell (stripe.com hero wave under the headline / nav).\n    var counted = 0, light = 0, colorful = 0, grid = \"\";\n    if (prevFb !== null) gl.bindFramebuffer(fbTarget, null);\n    try {\n    for (var gy = 0; gy < 5; gy++) {\n      for (var gx = 0; gx < 8; gx++) {\n        gl.readPixels(Math.floor((gx + 0.5) * w / 8), Math.max(0, h - 1 - Math.floor((gy + 0.5) * h / 5)), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1);\n        var al = px1[3] / 255;\n        // >= 50% coverage dominates what's seen: 65%-alpha white over Noir's black is still a light-grey field\n        // under Core-lightened text (stripe.com \"Create a card\" render). Below that the page shows through.\n        if (al < 0.5) { grid += \"-\"; continue; }\n        counted++;\n        var r = px1[0] / 255 / al, g = px1[1] / 255 / al, b = px1[2] / 255 / al;   // un-premultiply\n        var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b, sat = Math.max(r, g, b) - Math.min(r, g, b);\n        // Composited luminance over Noir's black base decides what text on it competes with.\n        var seen = Math.min(1, lum * al);\n        grid += Math.min(15, Math.round(seen * 15)).toString(16);\n        if (lum > 0.72 && sat < 0.25) light++;\n        else if (sat >= 0.25 && lum > 0.12 && lum < 0.88) colorful++;\n      }\n    }\n    } finally { if (prevFb !== null) { try { gl.bindFramebuffer(fbTarget, prevFb); } catch (_) {} } }\n    publishLum(cv, grid);\n    if (counted < 20) return true;                           // mostly transparent: keep the previous verdict\n    // Never photo-negative colorful 3D product renders or maps (>= 15% chromatic pixels) on a light WebGL backdrop.\n    var verdict = (light / counted >= 0.5 && colorful / counted < 0.15) ? true : ((light / counted < 0.3 || colorful / counted >= 0.15) ? false : null);\n    if (verdict === null) return true;\n    // First verdict applies at once; a flip needs two consecutive agreeing samples (animated scenes).\n    if (st.pixel === null || verdict === st.pixel) { st.pend = null; st.pixel = verdict; }\n    else if (st.pend === verdict) { st.pend = null; st.pixel = verdict; }\n    else st.pend = verdict;\n    applyPastel(cv, st);\n    return true;\n  }\n\n  function syncPastelWebGLCanvases() {\n    pastelWebGLCanvases.forEach(function (c) {\n      if (!c || !c.isConnected) { pastelWebGLCanvases.delete(c); return; }\n      if (bridgeActive) {\n        if (c.getAttribute(\"data-noir-canvas-adapt\") !== \"1\") c.setAttribute(\"data-noir-canvas-adapt\", \"1\");\n      } else if (c.hasAttribute(\"data-noir-canvas-adapt\")) {\n        c.removeAttribute(\"data-noir-canvas-adapt\");\n      }\n    });\n  }\n\n  document.addEventListener(\"__noir_shadow_css_sync\", function (ev) {\n    try {\n      var detail = ev && ev.detail;\n      if (!detail || typeof detail !== \"object\") return;\n      if (!BRIDGE_NONCE || detail.nonce !== BRIDGE_NONCE) return;\n      if (detail.teardown) {\n        bridgeActive = false;\n        currentShadowCss = \"\";\n        removeCssFromClosedRoots();\n        return;\n      }\n      if (typeof detail.css === \"string\" && detail.css.length <= 65536) {\n        if (!bridgeActive) {\n          // Samples taken before activation published nothing: re-arm so the next frame publishes at once.\n          sampledGlStates.forEach(function (st) { st.last = 0; if (st.n < SAMPLE_AT.length) st.t0 = 1; });\n        }\n        bridgeActive = true;\n        currentShadowCss = detail.css;\n        pruneClosedRoots();\n        for (var i = closedShadowRoots.length - 1; i >= 0; i--) {\n          applyCssToClosedRoot(closedShadowRoots[i], currentShadowCss);\n        }\n        syncPastelWebGLCanvases();\n      }\n    } catch (_) {}\n  });\n\n  try {\n    if (Element.prototype.attachShadow && !Element.prototype.attachShadow.__noirMainPatched) {\n      var origAttach = Element.prototype.attachShadow;\n      var wrappedAttach = function (init) {\n        var sr = origAttach.call(this, init);\n        // r58: an OPEN root attached after Noir walked its host (a web component that hydrates late: CVS's footer) is\n        // invisible to the content world, whose own attachShadow wrapper never sees the page's calls. Its host is\n        // announced once the page has filled it, so Noir styles and walks the new root.\n        if (sr && init && init.mode === \"open\") {\n          var annHost = this;\n          var announce = function () { try { if (annHost.isConnected) annHost.dispatchEvent(new CustomEvent(\"__noir_shadow_open\", { bubbles: true, composed: true })); } catch (_) {} };\n          if (typeof queueMicrotask === \"function\") queueMicrotask(announce); else Promise.resolve().then(announce);\n          setTimeout(announce, 120);\n        }\n        if (sr && init && init.mode === \"closed\") {\n          pruneClosedRoots();\n          if (closedShadowRoots.length < 40) closedShadowRoots.push(sr);\n          // Defer to a microtask: callers almost always populate the root right after attachShadow()\n          // (`root.innerHTML = ...` in the same script), which would wipe a synchronously appended sheet.\n          // A microtask still runs before the next rendering update, so there is no unstyled frame.\n          if (currentShadowCss) {\n            var applyLater = function () { if (bridgeActive && currentShadowCss) applyCssToClosedRoot(sr, currentShadowCss); };\n            if (typeof queueMicrotask === \"function\") queueMicrotask(applyLater);\n            else Promise.resolve().then(applyLater);\n          }\n        }\n        notifyCssomMutated();\n        return sr;\n      };\n      wrappedAttach.__noirMainPatched = true;\n      Element.prototype.attachShadow = wrappedAttach;\n    }\n  } catch (_) {}\n\n  function isNoirOwnedSheet(sheet) {\n    try {\n      if (!sheet) return false;\n      if (sheet.__noir__) return true;\n      var owner = sheet.ownerNode;\n      if (owner && owner.nodeType === 1) {\n        if (owner.classList && owner.classList.contains(\"noir\")) return true;\n        if (owner.hasAttribute && (owner.hasAttribute(\"data-noir-enhance\") || owner.hasAttribute(\"data-noir-var-override\") || owner.hasAttribute(\"data-noir-prepaint\"))) return true;\n      }\n    } catch (_) {}\n    return false;\n  }\n\n  // r15: Core <-> CSSOM contract. Core re-resolves a page sheet only when it receives \"noir-style-update\" \u2014 sent by its\n  // own page-world helper (dist/noirhelper.js, injected as <script src=extension-URL>). When that script never runs\n  // (page CSP; the https harness), CSS-in-JS rules added with insertRule after Core's first read (emotion/MUI \"speedy\"\n  // sheets: empty <style>, rules only in the CSSOM) were never themed: whole card grids stayed white (live: myunidays\n  // 385 of 1136 rules mirrored). Until the helper announces itself (\"noir-helper-ready\") the bridge sends the helper's\n  // exact events itself; afterwards the helper owns them (no double dispatch). Core coalesces them per microtask.\n  var noirHelperReady = false;\n  try { document.addEventListener(\"noir-helper-ready\", function () { noirHelperReady = true; }, { once: true }); } catch (_) {}\n  function coreStyleUpdate(sheet, type, index, nested) {\n    if (noirHelperReady || !sheet) return;\n    try {\n      var on = sheet.ownerNode;\n      if (on && on.classList && on.classList.contains(\"noir\")) return;\n      var detail = { type: type };\n      if (index !== undefined) detail.index = index;\n      if (nested) detail.nested = true;\n      if (!on || type === \"replace\") detail.standalone = !on;\n      if (nested && !on) return;\n      (on && type !== \"replace\" ? on : document).dispatchEvent(new CustomEvent(\"noir-style-update\", { detail: detail }));\n    } catch (_) {}\n  }\n\n  try {\n    if (typeof CSSStyleSheet !== \"undefined\" && CSSStyleSheet.prototype) {\n      [\"insertRule\", \"deleteRule\", \"replace\", \"replaceSync\"].forEach(function (method) {\n        var orig = CSSStyleSheet.prototype[method];\n        if (typeof orig === \"function\" && !orig.__noirMainPatched) {\n          var wrapped = function () {\n            var res = orig.apply(this, arguments);\n            if (!isNoirOwnedSheet(this)) {\n              notifyCssomMutated();\n              var sh = this;\n              if (method === \"insertRule\") coreStyleUpdate(sh, \"insert\", arguments[1]);\n              else if (method === \"deleteRule\") coreStyleUpdate(sh, \"delete\", arguments[0]);\n              else if (method === \"replaceSync\") coreStyleUpdate(sh, \"replace\");\n              else if (res && typeof res.then === \"function\") res.then(function () { coreStyleUpdate(sh, \"replace\"); }, function () {});\n            }\n            return res;\n          };\n          wrapped.__noirMainPatched = true;\n          CSSStyleSheet.prototype[method] = wrapped;\n        }\n      });\n    }\n  } catch (_) {}\n\n  try {\n    if (typeof CSSGroupingRule !== \"undefined\" && CSSGroupingRule.prototype) {\n      [\"insertRule\", \"deleteRule\"].forEach(function (method) {\n        var orig = CSSGroupingRule.prototype[method];\n        if (typeof orig !== \"function\" || orig.__noirMainPatched) return;\n        var wrapped = function () {\n          var res = orig.apply(this, arguments);\n          var ps = this.parentStyleSheet;\n          if (ps && !isNoirOwnedSheet(ps)) { notifyCssomMutated(); coreStyleUpdate(ps, method === \"insertRule\" ? \"insert\" : \"delete\", undefined, true); }\n          return res;\n        };\n        wrapped.__noirMainPatched = true;\n        CSSGroupingRule.prototype[method] = wrapped;\n      });\n    }\n  } catch (_) {}\n\n  try {\n    [typeof Document !== \"undefined\" ? Document.prototype : null, typeof ShadowRoot !== \"undefined\" ? ShadowRoot.prototype : null].forEach(function (proto) {\n      if (!proto) return;\n      var desc = Object.getOwnPropertyDescriptor(proto, \"adoptedStyleSheets\");\n      if (desc && typeof desc.set === \"function\" && !desc.set.__noirMainPatched) {\n        var origSet = desc.set;\n        var origGet = desc.get;\n        var wrappedSet = function (sheets) {\n          var prevNonNoir = [];\n          try {\n            var cur = origGet ? origGet.call(this) : null;\n            if (cur) for (var i = 0; i < cur.length; i++) if (!isNoirOwnedSheet(cur[i])) prevNonNoir.push(cur[i]);\n          } catch (_) {}\n          var res = origSet.call(this, sheets);\n          var hasNewPageSheet = false;\n          try {\n            if (sheets) {\n              var nextNonNoir = [];\n              for (var j = 0; j < sheets.length; j++) {\n                if (!isNoirOwnedSheet(sheets[j])) nextNonNoir.push(sheets[j]);\n              }\n              if (nextNonNoir.length !== prevNonNoir.length) {\n                hasNewPageSheet = true;\n              } else {\n                for (var k = 0; k < nextNonNoir.length; k++) {\n                  if (nextNonNoir[k] !== prevNonNoir[k]) { hasNewPageSheet = true; break; }\n                }\n              }\n            }\n          } catch (_) { hasNewPageSheet = true; }\n          if (hasNewPageSheet) {\n            notifyCssomMutated(false);\n            if (!noirHelperReady) {\n              try { this.dispatchEvent(new CustomEvent(\"noir-set-adopted-styles\")); } catch (_) {}\n            }\n          }\n          return res;\n        };\n        wrappedSet.__noirMainPatched = true;\n        Object.defineProperty(proto, \"adoptedStyleSheets\", {\n          configurable: true,\n          enumerable: desc.enumerable,\n          get: desc.get,\n          set: wrappedSet\n        });\n      }\n    });\n  } catch (_) {}\n\n  try {\n    [\n      typeof WebGLRenderingContext !== \"undefined\" ? WebGLRenderingContext.prototype : null,\n      typeof WebGL2RenderingContext !== \"undefined\" ? WebGL2RenderingContext.prototype : null\n    ].forEach(function (proto) {\n      if (!proto || typeof proto.clearColor !== \"function\" || proto.clearColor.__noirMainPatched) return;\n      var origClear = proto.clearColor;\n      var wrappedClear = function (r, g, b, a) {\n        try {\n          var cv = this && this.canvas;\n          if (cv && cv.tagName === \"CANVAS\" && typeof cv.setAttribute === \"function\" && defaultFboBound(this)) {\n            var cr = Math.max(0, Math.min(1, Number(r) || 0));\n            var cg = Math.max(0, Math.min(1, Number(g) || 0));\n            var cb = Math.max(0, Math.min(1, Number(b) || 0));\n            var ca = a === undefined ? 1 : Math.max(0, Math.min(1, Number(a)));\n            var lum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;\n            var sat = Math.max(cr, cg, cb) - Math.min(cr, cg, cb);\n            if (bridgeActive && cv.getAttribute(\"data-noir-webgl\") !== \"1\") { cv.setAttribute(\"data-noir-webgl\", \"1\"); lumCanvases.add(cv); }\n            var st = glState(cv);\n            st.clear = (ca >= 0.8 && lum > 0.72 && sat < 0.18);\n            applyPastel(cv, st);\n          }\n        } catch (_) {}\n        return origClear.apply(this, arguments);\n      };\n      // A canvas that clears TRANSPARENT and then draws light art (stripe.com card render) never reveals itself\n      // through clearColor. Sample what was actually drawn: a microtask queued by the page's draw call runs once\n      // its synchronous frame code finishes \u2014 before compositing, so the drawing buffer is still intact even\n      // without preserveDrawingBuffer. Sparse 5x4 grid of 1x1 reads, at most SAMPLE_AT.length times per canvas.\n      [\"drawArrays\", \"drawElements\", \"drawArraysInstanced\", \"drawElementsInstanced\", \"drawRangeElements\"].forEach(function (m) {\n        var orig = proto[m];\n        if (typeof orig !== \"function\" || orig.__noirMainPatched) return;\n        var wrappedDraw = function () {\n          var res = orig.apply(this, arguments);\n          try { scheduleGlSample(this); } catch (_) {}\n          return res;\n        };\n        wrappedDraw.__noirMainPatched = true;\n        proto[m] = wrappedDraw;\n      });\n      wrappedClear.__noirMainPatched = true;\n      proto.clearColor = wrappedClear;\n    });\n  } catch (_) {}\n\n  try {\n    if (typeof window.history !== \"undefined\" && window.history) {\n      [\"pushState\", \"replaceState\"].forEach(function (method) {\n        var orig = window.history[method];\n        if (typeof orig !== \"function\" || orig.__noirMainPatched) return;\n        var wrapped = function () {\n          var res = orig.apply(this, arguments);\n          try { document.dispatchEvent(new CustomEvent(\"__noir_spa_nav\")); } catch (_) {}\n          return res;\n        };\n        wrapped.__noirMainPatched = true;\n        window.history[method] = wrapped;\n      });\n    }\n  } catch (_) {}\n})();\n";
    var inlineRan = false;
    if (inlineBridge && document.documentElement) {
      var inlineScript = document.createElement("script");
      inlineScript.setAttribute("data-noir-bridge", "1");
      inlineScript.setAttribute("data-noir-nonce", BRIDGE_NONCE);
      inlineScript.textContent = inlineBridge;
      (document.head || document.documentElement).appendChild(inlineScript);
      inlineRan = !inlineScript.hasAttribute("data-noir-nonce");
      if (inlineScript.parentNode) inlineScript.parentNode.removeChild(inlineScript);
    }
    if (!inlineRan && bridgeUrl && document.documentElement) {
      var bridgeScript = document.createElement("script");
      bridgeScript.src = bridgeUrl;
      bridgeScript.setAttribute("data-noir-bridge", "1");
      bridgeScript.setAttribute("data-noir-nonce", BRIDGE_NONCE);
      bridgeScript.onload = bridgeScript.onerror = function () {
        if (bridgeScript.parentNode) bridgeScript.parentNode.removeChild(bridgeScript);
      };
      (document.head || document.documentElement).appendChild(bridgeScript);
    }
  } catch (_) {}

  // r11 hand-off hold (Core Patch 27): an old WNHost destroyed because a newer copy of the scripts started keeps the
  // page dark until the new one decides. Its sheet is already gone, so re-apply the shield and veil (the veil only
  // where it was allowed at load). The new instance's enable() lifts the veil, its disable() releases both; if
  // neither arrives the normal verify path releases them, so a hand-off can never leave a page stuck veiled.
  var handoffTimer = 0;
  function handoffDone() { if (handoffTimer) { clearTimeout(handoffTimer); handoffTimer = 0; } }
  function holdForHandoff() {
    try {
      injectPrepaintStyle();
      if (veilAllowed) { veilWanted = true; if (veilTimer) { clearTimeout(veilTimer); veilTimer = 0; } injectVeil(); }
      handoffDone();
      handoffTimer = setTimeout(function () {
        handoffTimer = 0;
        var st = window.__noirCoreState;
        if (st && st.active === true) return;
        removeVeil();
        verifyNoirOrRelease();
      }, 3000);
    } catch (_) {}
  }

  window.__noirPrepaintRelease = function () {
    var st = window.__noirCoreState;
    if (st && st.active === false && !st.handoff) {
      scheduleInactiveRelease(st);
      return;
    }
    handoffDone();
    removePrepaintShield();
    removeVeil();
    if (st && st.active === false) {
      restoreMetaTags();
    }
  };

  window.__noirPrepaint = {
    ensureMeta: ensureMetaTag,
    restoreMeta: restoreMetaTags,
    removeShield: removePrepaintShield,
    removeVeil: removeVeil,
    holdForHandoff: holdForHandoff,
    applyShield: injectPrepaintStyle,
    isPlainText: isPlainText,
    bridgeNonce: BRIDGE_NONCE
  };

  // r15 (OLED benchmark #40) — a strict Content-Security-Policy (style-src with a nonce or hash, no 'unsafe-inline')
  // refuses every <style> element Noir inserts after it is parsed: Core's sheets carry their text but no sheet, Core's
  // theme variables never resolve, and the page stays light (upstream Core only records injectionBlockedByCSP). A
  // constructable stylesheet adopted by the document is not governed by style-src [WK: csp-lifecycle]. Once the page
  // refuses a style, the text of every refused Noir <style> (class token "noir" or a data-noir attribute) is mirrored, in
  // document order and under its media, into one adopted sheet that follows their edits; no refused Noir style, no sheet.
  // The page's own refused styles are its policy and are left alone.
  var cspSheet = null, cspTimer = 0, cspMO = null;
  function noirStyle(s) {
    if (/(^|\s)noir(\s|$)/.test(s.className || "")) return true;
    for (var i = 0; i < s.attributes.length; i++) if (s.attributes[i].name.indexOf("data-noir") === 0) return true;
    return false;
  }
  function cspMirror() {
    cspTimer = 0;
    var parts = [], list = document.getElementsByTagName("style");
    for (var i = 0; i < list.length; i++) {
      var st = list[i];
      if (st.sheet || !noirStyle(st)) continue;
      var t = st.textContent || "";
      if (!t) continue;
      var m = (st.getAttribute("media") || "").trim();
      parts.push(m && m !== "all" ? "@media " + m + " {\n" + t + "\n}" : t);
    }
    var css = parts.join("\n");
    try {
      var cur = document.adoptedStyleSheets || [];
      if (!css) { if (cspSheet && cur.indexOf(cspSheet) !== -1) document.adoptedStyleSheets = cur.filter(function (x) { return x !== cspSheet; }); return; }
      if (!cspSheet) cspSheet = new CSSStyleSheet();
      cspSheet.replaceSync(css);
      if (cur.indexOf(cspSheet) === -1) document.adoptedStyleSheets = cur.concat([cspSheet]);
    } catch (_) {}
  }
  function cspKick() { if (!cspTimer) cspTimer = setTimeout(cspMirror, 0); }
  function cspStart() {
    if (cspMO || typeof CSSStyleSheet !== "function" || !("adoptedStyleSheets" in document)) return;
    cspMO = new MutationObserver(function (recs) {
      for (var i = 0; i < recs.length; i++) {
        var n = recs[i].target, e = n.nodeType === 1 ? n : n.parentNode;
        if (recs[i].type === "childList") {
          if (e && e.localName === "style") { cspKick(); return; }
          var ad = recs[i].addedNodes, rm = recs[i].removedNodes;
          for (var a = 0; a < ad.length; a++) if (ad[a].localName === "style") { cspKick(); return; }
          for (var r = 0; r < rm.length; r++) if (rm[r].localName === "style") { cspKick(); return; }
        } else if (e && e.localName === "style") { cspKick(); return; }
      }
    });
    cspMO.observe(document, { childList: true, subtree: true, characterData: true });
    cspMirror();
  }
  document.addEventListener("securitypolicyviolation", function (ev) {
    if (ev && /^style-src/.test(ev.effectiveDirective || ev.violatedDirective || "")) cspStart();
  }, { passive: true });

  window.addEventListener("pageshow", function (ev) {
    if (!ev || !ev.persisted) return;
    diagPre("pageshow", { persisted: true, hasCore: !!(window.__noirCoreState && window.__noirCoreState.active) });
    if (window.__noirCoreState && window.__noirCoreState.active === false) return;
    if (document.documentElement && document.documentElement.getAttribute("data-noir-native-dark") === "1") return;
    injectPrepaintStyle();
    verifyStartedAt = Date.now();
    scheduleVerify(1200);
  }, { passive: true });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      verifyStartedAt = Date.now();
      scheduleVerify(1200);
    }, { once: true, passive: true });
  } else {
    verifyStartedAt = Date.now();
    scheduleVerify(1200);
  }
})();
