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
        "html body img[data-noir-timg=\"studio-gray\"]{background-color:#c4c8ce!important;background-image:none!important;border-radius:10px!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important;filter:var(--noir-img-filter,none)!important}" +
        "html body img[data-noir-timg=\"light-pill\"]{background-color:#e6e8ec!important;background-image:none!important;border-radius:10px!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important;filter:var(--noir-img-filter,none)!important}" +
        "html body img[data-noir-timg=\"white-mat\"]{background-color:#ffffff!important;background-image:none!important;border-radius:10px!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important;filter:var(--noir-img-filter,none)!important}" +
        "html body img[data-noir-timg=\"neutral-pad\"]{background-color:#2c2f36!important;background-image:none!important;border-radius:10px!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.14)!important;filter:var(--noir-img-filter,none)!important}" +
        "html body img[data-noir-timg=\"wash\"]{filter:brightness(0.1) var(--noir-img-filter,brightness(1))!important}" +
        "html body img[data-noir-timg=\"backdrop\"]{filter:brightness(0.32) saturate(0.85) var(--noir-img-filter,brightness(1))!important}" +
        "html body img[data-noir-timg=\"stage\"]{background-color:var(--noir-enh-bg,#c4c8ce)!important;background-image:none!important;border-radius:10px!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important;filter:var(--noir-img-filter,none)!important;mix-blend-mode:normal!important}" +
        "html body img[data-noir-timg=\"merge\"]{background-color:#d8dce2!important;background-image:none!important;border-radius:10px!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important;filter:var(--noir-img-filter,none)!important;mix-blend-mode:normal!important}" +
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
    var inlineBridge = /*__NOIR_INLINE_BRIDGE__*/"";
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
