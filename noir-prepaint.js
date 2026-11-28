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
  var canvasHex = cachedThemeBg || (cachedAntiSmear ? "#010101" : "#000000");

  function injectPrepaintStyle() {
    if (cachedIsLightTheme) return;
    if (document.getElementById(PREPAINT_ID)) return;
    var root = document.documentElement;
    if (!root) return;
    var style = document.createElement("style");
    style.id = PREPAINT_ID;
    style.className = "stylus";
    style.setAttribute("data-noir-prepaint", "1");
    style.setAttribute("media", "screen");
    if (isPlainText) {
      style.textContent =
        "@media screen{" +
        ":root,html,body{background-color:" + canvasHex + "!important;color:#e5e5e5!important;color-scheme:dark!important}" +
        "pre{background-color:" + canvasHex + "!important;color:#e5e5e5!important}" +
        "}";
    } else {
      // Stage 0 Zero-Pop-In: OLED canvas + high-specificity studio cutout slot/img mats & light-mat overlay contrast ready before first paint
      style.textContent =
        "@media screen{" +
        ":root{background-color:" + canvasHex + "!important;color-scheme:dark!important;--noir-surface-0:" + canvasHex + ";--noir-surface-1:color-mix(in srgb," + canvasHex + " 94%,#ffffff);--noir-surface-2:color-mix(in srgb," + canvasHex + " 89%,#ffffff)}" +
        "::view-transition-old(root),::view-transition-new(root),::view-transition-group(root){background-color:" + canvasHex + "!important}" +
        "html body [data-noir-timg-slot=\"studio-gray\"],html body img[data-noir-timg=\"studio-gray\"]{background-color:#d8dce2!important;background-image:none!important;border-radius:10px!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important}" +
        "html body [data-noir-timg-slot=\"light-pill\"],html body img[data-noir-timg=\"light-pill\"]{background-color:#e6e8ec!important;background-image:none!important;border-radius:10px!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important}" +
        "html body [data-noir-timg-slot=\"white-mat\"],html body img[data-noir-timg=\"white-mat\"]{background-color:#ffffff!important;background-image:none!important;border-radius:10px!important;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.08)!important}" +
        "html body [data-noir-timg-slot=\"neutral-pad\"],html body img[data-noir-timg=\"neutral-pad\"]{background-color:#2c2f36!important;background-image:none!important;border-radius:10px!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.14)!important}" +
        "html body [data-noir-timg-bg=\"studio-gray\"]{background-color:#d8dce2!important;border-radius:10px!important}html body [data-noir-timg-bg=\"light-pill\"]{background-color:#e6e8ec!important;border-radius:10px!important}html body [data-noir-timg-bg=\"white-mat\"]{background-color:#ffffff!important;border-radius:10px!important}html body [data-noir-timg-bg=\"neutral-pad\"]{background-color:#2c2f36!important;border-radius:10px!important}" +
        ":root:not(#_):not(#_):not(#_) [data-noir-on-light-mat=\"1\"],:root:not(#_):not(#_):not(#_) [data-noir-on-light-mat=\"1\"] *:not([data-noir-dark-btn=\"1\"]):not([data-noir-dark-btn=\"1\"] *){color:#111111!important;-webkit-text-fill-color:#111111!important}" +
        ":root:not(#_):not(#_):not(#_) [data-noir-on-light-mat=\"1\"]{border-color:rgba(0,0,0,0.32)!important}" +
        ":root:not(#_):not(#_):not(#_) [data-noir-on-light-mat=\"1\"]::before,:root:not(#_):not(#_):not(#_) [data-noir-on-light-mat=\"1\"]::after,:root:not(#_):not(#_):not(#_) [data-noir-on-light-mat=\"1\"] *:not([data-noir-dark-btn=\"1\"]):not([data-noir-dark-btn=\"1\"] *)::before,:root:not(#_):not(#_):not(#_) [data-noir-on-light-mat=\"1\"] *:not([data-noir-dark-btn=\"1\"]):not([data-noir-dark-btn=\"1\"] *)::after{color:#111111!important;-webkit-text-fill-color:#111111!important}" +
        ":root:not(#_):not(#_):not(#_) [data-noir-on-light-mat=\"1\"] svg:not([data-noir-dark-btn=\"1\"] *),:root:not(#_):not(#_):not(#_) svg[data-noir-on-light-mat=\"1\"]{color:#111111!important;filter:brightness(0)!important}" +
        ":root:not(#_):not(#_):not(#_) [data-noir-on-light-mat=\"1\"] svg:not([data-noir-dark-btn=\"1\"] *) [fill]:not([fill=\"none\"]):not([fill=\"transparent\"]):not([fill^=\"url(\"]),:root:not(#_):not(#_):not(#_) svg[data-noir-on-light-mat=\"1\"] [fill]:not([fill=\"none\"]):not([fill=\"transparent\"]):not([fill^=\"url(\"]){fill:#111111!important}" +
        ":root:not(#_):not(#_):not(#_) [data-noir-on-light-mat=\"1\"] svg:not([data-noir-dark-btn=\"1\"] *) [stroke]:not([stroke=\"none\"]):not([stroke=\"transparent\"]):not([stroke^=\"url(\"]),:root:not(#_):not(#_):not(#_) svg[data-noir-on-light-mat=\"1\"] [stroke]:not([stroke=\"none\"]):not([stroke=\"transparent\"]):not([stroke^=\"url(\"]){stroke:#111111!important}" +
        "}";
    }
    try { (document.head || root).appendChild(style); } catch (_) {}
  }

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

  var hostDisabled = false;
  try {
    hostDisabled = window.sessionStorage && window.sessionStorage.getItem("__noirHostDisabled") === "1";
  } catch (_) {}

  // Cascade-layer order is fixed by FIRST appearance, and for !important declarations an EARLIER layer wins over
  // later layers and over all unlayered rules. Tailwind v4's "!" utilities are !important inside @layer utilities,
  // which beats any unlayered !important an extension injects. Declaring Noir's legibility-floor layer before the page's
  // own stylesheets lets those few floor rules (duplicated into it by noir-enhance) outrank author layers. Theme-
  // independent: the floor also runs under light themes. Kept for the page's lifetime (an empty statement paints nothing).
  if (!hostDisabled && document.documentElement && !document.querySelector("style[data-noir-layer-order]")) {
    try {
      var layerOrder = document.createElement("style");
      layerOrder.setAttribute("data-noir-layer-order", "1");
      layerOrder.textContent = "@layer noir-floor;";
      document.documentElement.insertBefore(layerOrder, document.documentElement.firstChild);
    } catch (_) {}
  }

  if (!hostDisabled && !cachedIsLightTheme) {
    injectPrepaintStyle();
    if (document.head) {
      ensureMetaTag("theme-color", canvasHex);
      ensureMetaTag("color-scheme", "dark");
    } else if (typeof MutationObserver !== "undefined" && document.documentElement) {
      var headWaiter = new MutationObserver(function () {
        if (document.head) {
          headWaiter.disconnect();
          if (document.getElementById(PREPAINT_ID)) {
            ensureMetaTag("theme-color", canvasHex);
            ensureMetaTag("color-scheme", "dark");
          }
        }
      });
      headWaiter.observe(document.documentElement, { childList: true });
      setTimeout(function () { try { headWaiter.disconnect(); } catch (_) {} }, 2500);
    }
  }

  function verifyNoirOrRelease() {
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
    if (!hasNoir && !enhActive && !isPlainText) {
      removePrepaintShield();
      restoreMetaTags();
      try { window.sessionStorage && window.sessionStorage.setItem("__noirHostDisabled", "1"); } catch (_) {}
    } else if (hasNoir || enhActive) {
      try { window.sessionStorage && window.sessionStorage.removeItem("__noirHostDisabled"); } catch (_) {}
    }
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
    if (!hostDisabled && inlineBridge && document.documentElement) {
      var inlineScript = document.createElement("script");
      inlineScript.setAttribute("data-noir-bridge", "1");
      inlineScript.setAttribute("data-noir-nonce", BRIDGE_NONCE);
      inlineScript.textContent = inlineBridge;
      (document.head || document.documentElement).appendChild(inlineScript);
      inlineRan = !inlineScript.hasAttribute("data-noir-nonce");
      if (inlineScript.parentNode) inlineScript.parentNode.removeChild(inlineScript);
    }
    if (!hostDisabled && !inlineRan && bridgeUrl && document.documentElement) {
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

  window.__noirPrepaintRelease = function () {
    removePrepaintShield();
    if (window.__noirCoreState && window.__noirCoreState.active === false) {
      restoreMetaTags();
      try { window.sessionStorage && window.sessionStorage.setItem("__noirHostDisabled", "1"); } catch (_) {}
    } else if (window.__noirCoreState && window.__noirCoreState.active === true) {
      try { window.sessionStorage && window.sessionStorage.removeItem("__noirHostDisabled"); } catch (_) {}
    }
  };

  window.__noirPrepaint = {
    ensureMeta: ensureMetaTag,
    restoreMeta: restoreMetaTags,
    removeShield: removePrepaintShield,
    applyShield: injectPrepaintStyle,
    isPlainText: isPlainText,
    bridgeNonce: BRIDGE_NONCE
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      setTimeout(verifyNoirOrRelease, 1200);
    }, { once: true, passive: true });
  } else {
    setTimeout(verifyNoirOrRelease, 1200);
  }
})();
