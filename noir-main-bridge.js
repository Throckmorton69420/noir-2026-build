/* Noir MAIN-World Bridge: Closed Shadow DOM, Per-rAF Throttled CSSOM Bridge, & Pastel WebGL Shader Adaptation
 * Loaded synchronously inline at document_start when CSP permits, or via web_accessible_resources fallback.
 */
(function noirMainWorldBridge() {
  "use strict";
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.__noirMainBridgeLoaded) return;
  window.__noirMainBridgeLoaded = true;

  var BRIDGE_NONCE = "";
  try {
    var curSc = document.currentScript || document.querySelector("script[data-noir-bridge]");
    if (curSc && curSc.getAttribute) {
      BRIDGE_NONCE = curSc.getAttribute("data-noir-nonce") || "";
      curSc.removeAttribute("data-noir-nonce");
    }
  } catch (_) {}

  var closedShadowRoots = [];
  var closedObservers = new WeakMap();
  var pastelWebGLCanvases = new Set();
  var currentShadowCss = "";
  var bridgeActive = false;
  var cssomRafPending = false;

  function pruneClosedRoots() {
    for (var i = closedShadowRoots.length - 1; i >= 0; i--) {
      var sr = closedShadowRoots[i];
      if (!sr || !sr.host || !sr.host.isConnected) {
        var obs = sr ? closedObservers.get(sr) : null;
        if (obs) { try { obs.disconnect(); } catch (_) {} closedObservers.delete(sr); }
        closedShadowRoots.splice(i, 1);
      }
    }
  }

  function srgbLin(c) {
    var v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }
  function parseRgbSimple(str) {
    if (!str || str === "transparent" || str === "none") return null;
    var m = String(str).match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\/\s]+([\d.]+))?\s*\)$/i);
    if (!m) return null;
    return { r: parseFloat(m[1]), g: parseFloat(m[2]), b: parseFloat(m[3]), a: m[4] !== undefined ? parseFloat(m[4]) : 1 };
  }
  function relLum(c) {
    return 0.2126 * srgbLin(c.r) + 0.7152 * srgbLin(c.g) + 0.0722 * srgbLin(c.b);
  }

  function scanClosedNodes(nodes) {
    if (!nodes || !nodes.length || !bridgeActive) return;
    var reads = [];
    var lim = Math.min(nodes.length, 200);
    for (var i = 0; i < lim; i++) {
      var el = nodes[i];
      if (!el || el.nodeType !== 1) continue;
      var tag = el.tagName ? el.tagName.toLowerCase() : "";
      if (tag === "style" || tag === "script" || tag === "img" || tag === "video" || tag === "canvas" || tag === "svg") continue;
      var cs = null;
      try { cs = window.getComputedStyle(el); } catch (_) {}
      if (!cs || cs.display === "none") continue;
      var bg = parseRgbSimple(cs.backgroundColor);
      var fg = parseRgbSimple(cs.color);
      var needSurf = !!(bg && bg.a >= 0.45 && relLum(bg) > 0.45);
      var needText = !!(fg && fg.a >= 0.5 && relLum(fg) < 0.25);
      if (needSurf || needText) reads.push({ el: el, surf: needSurf, text: needText });
    }
    if (!reads.length) return;
    var flush = function () {
      for (var j = 0; j < reads.length; j++) {
        var r = reads[j];
        if (!r.el.isConnected) continue;
        if (r.surf && r.el.getAttribute("data-noir-surface") !== "card") r.el.setAttribute("data-noir-surface", "card");
        if (r.text && r.el.getAttribute("data-noir-text") !== "base") r.el.setAttribute("data-noir-text", "base");
      }
    };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(flush);
    else flush();
  }

  // Per-rAF throttled CSSOM notification (advisory only — NEVER echoes BRIDGE_NONCE to MAIN world!)
  var lastCssomEmitMs = 0;
  function notifyCssomMutated(isStructural) {
    if (!bridgeActive || cssomRafPending) return;
    var now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (!isStructural && now - lastCssomEmitMs < 180) return;
    cssomRafPending = true;
    var emit = function () {
      cssomRafPending = false;
      lastCssomEmitMs = typeof performance !== "undefined" ? performance.now() : Date.now();
      try {
        document.dispatchEvent(new CustomEvent("__noir_cssom_mutated", { detail: { incremental: !isStructural } }));
      } catch (_) {}
    };
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(emit);
    else setTimeout(emit, 16);
  }

  function applyCssToClosedRoot(sr, cssText) {
    if (!sr || !cssText) return;
    try {
      var st = sr.querySelector("style[data-noir-enhance]");
      if (!st) {
        st = document.createElement("style");
        st.className = "stylus";
        st.setAttribute("data-noir-enhance", "1");
        st.setAttribute("media", "screen");
        st.textContent = cssText;
        sr.appendChild(st);
      } else {
        if (st.className !== "stylus") st.className = "stylus";
        if (st.textContent !== cssText) st.textContent = cssText;
      }
      if (sr.children && sr.children.length) {
        var initList = [];
        for (var c = 0; c < Math.min(sr.children.length, 60); c++) initList.push(sr.children[c]);
        scanClosedNodes(initList);
      }
      if (typeof MutationObserver !== "undefined" && !closedObservers.has(sr)) {
        var obs = new MutationObserver(function (muts) {
          if (!bridgeActive) return;
          // Re-ensure our sheet: `shadowRoot.innerHTML = template` (Lit/vanilla web components) and
          // framework re-renders replace ALL children, silently deleting style[data-noir-enhance].
          try {
            if (currentShadowCss && !sr.querySelector("style[data-noir-enhance]")) {
              var rst = document.createElement("style");
              rst.className = "stylus";
              rst.setAttribute("data-noir-enhance", "1");
              rst.setAttribute("media", "screen");
              rst.textContent = currentShadowCss;
              sr.appendChild(rst);
            }
          } catch (_) {}
          var dirty = [];
          for (var i = 0; i < muts.length; i++) {
            var m = muts[i];
            if (m.type === "attributes") {
              if (m.attributeName && m.attributeName.indexOf("data-noir-") === 0) continue;
              if (m.target && m.target.nodeType === 1) dirty.push(m.target);
            } else if (m.type === "childList" && m.addedNodes) {
              for (var k = 0; k < m.addedNodes.length; k++) {
                if (m.addedNodes[k].nodeType === 1) dirty.push(m.addedNodes[k]);
              }
            }
          }
          if (dirty.length) scanClosedNodes(dirty);
        });
        obs.observe(sr, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class"] });
        closedObservers.set(sr, obs);
      }
    } catch (_) {}
  }

  function removeCssFromClosedRoots() {
    for (var i = closedShadowRoots.length - 1; i >= 0; i--) {
      var sr = closedShadowRoots[i];
      if (!sr || !sr.host || !sr.host.isConnected) {
        closedShadowRoots.splice(i, 1);
        continue;
      }
      try {
        var st = sr.querySelector("style[data-noir-enhance]");
        if (st && st.parentNode) st.parentNode.removeChild(st);
        var els = sr.querySelectorAll("[data-noir-surface], [data-noir-text]");
        for (var j = 0; j < els.length; j++) {
          els[j].removeAttribute("data-noir-surface");
          els[j].removeAttribute("data-noir-text");
        }
      } catch (_) {}
    }
    pastelWebGLCanvases.forEach(function (c) {
      if (c && c.isConnected) c.removeAttribute("data-noir-canvas-adapt");
      else pastelWebGLCanvases.delete(c);
    });
    lumCanvases.forEach(function (c) { if (c) { c.removeAttribute("data-noir-canvas-lum"); c.removeAttribute("data-noir-webgl"); } });
    lumCanvases.clear();
  }


  // ---- WebGL light-canvas detection (clearColor + sampled pixels) ----
  var glStates = new WeakMap();
  var sampledGlStates = new Set();   // states only (no canvas refs): bounded by canvases ever drawn
  // ms after a canvas's first draw; then every SAMPLE_EVERY ms while it keeps drawing ON SCREEN (scroll-revealed
  // scenes change long after load). One batch = one GPU sync at the end of a frame the page already rendered.
  var SAMPLE_AT = [250, 1000, 3000];
  var SAMPLE_EVERY = 4000;
  function glState(cv) {
    var st = glStates.get(cv);
    if (!st) { st = { clear: false, pixel: null, pend: null, n: 0, t0: 0, last: 0, pending: false }; glStates.set(cv, st); if (sampledGlStates.size < 256) sampledGlStates.add(st); }
    return st;
  }
  function defaultFboBound(gl) {
    try {
      if (typeof gl.getParameter !== "function") return true;
      if (gl.FRAMEBUFFER_BINDING !== undefined && gl.getParameter(gl.FRAMEBUFFER_BINDING) !== null) return false;
    } catch (_) {}
    return true;
  }
  function applyPastel(cv, st) {
    // Sampled pixels (what was really drawn) outrank the clear colour once a verdict exists.
    var want = st.pixel !== null ? st.pixel : !!st.clear;
    if (want === pastelWebGLCanvases.has(cv)) return;
    if (want) {
      pastelWebGLCanvases.add(cv);
      if (bridgeActive && cv.getAttribute("data-noir-canvas-adapt") !== "1") cv.setAttribute("data-noir-canvas-adapt", "1");
    } else {
      pastelWebGLCanvases.delete(cv);
      if (cv.hasAttribute("data-noir-canvas-adapt")) cv.removeAttribute("data-noir-canvas-adapt");
    }
  }
  function scheduleGlSample(gl) {
    var cv = gl && gl.canvas;
    if (!cv || cv.tagName !== "CANVAS") return;          // OffscreenCanvas: never on screen directly
    if (bridgeActive && cv.getAttribute("data-noir-webgl") !== "1") { try { cv.setAttribute("data-noir-webgl", "1"); lumCanvases.add(cv); } catch (_) {} }
    var st = glState(cv);
    if (st.pending) return;
    var now = performance.now();
    if (!st.t0) st.t0 = now;
    // If clearColor already marked this canvas light, verify its first drawn frame immediately via microtask
    // so static/on-demand colorful 3D WebGL renders are never left photo-negatived waiting for a 250ms draw.
    var urgentVerify = !!(st.clear && st.pixel === null && st.n === 0);
    if (!urgentVerify && (st.n < SAMPLE_AT.length ? (now - st.t0 < SAMPLE_AT[st.n]) : (now - st.last < SAMPLE_EVERY))) return;
    st.pending = true;
    Promise.resolve().then(function () {
      st.pending = false;
      st.last = performance.now();
      try { if (sampleGl(gl, cv, st)) st.n++; } catch (_) {}
    });
  }
  var lumCanvases = new Set();
  function publishLum(cv, grid) {
    if (!bridgeActive || /^-*$/.test(grid)) return;
    if (cv.getAttribute("data-noir-canvas-lum") === grid) return;
    cv.setAttribute("data-noir-canvas-lum", grid);
    lumCanvases.add(cv);
    try { document.dispatchEvent(new CustomEvent("__noir_canvas_lum")); } catch (_) {}
  }
  var px1 = new Uint8Array(4);
  // Returns true when a sample was actually taken (skips don't consume the early schedule).
  function sampleGl(gl, cv, st) {
    if (typeof gl.isContextLost === "function" && gl.isContextLost()) return false;
    // Multi-pass scenes often leave an offscreen framebuffer bound after their final blit (stripe.com hero wave:
    // every frame ends with an FBO bound, so the canvas was never classified and stayed white). Read the DEFAULT
    // framebuffer (the canvas) anyway: bind null for reading, then restore the page's binding exactly.
    var fbTarget = 0, prevFb = null;
    try {
      if (typeof gl.getParameter === "function") {
        var useRead = gl.READ_FRAMEBUFFER !== undefined && gl.READ_FRAMEBUFFER_BINDING !== undefined;  // WebGL2 reads READ_FRAMEBUFFER
        fbTarget = useRead ? gl.READ_FRAMEBUFFER : gl.FRAMEBUFFER;
        prevFb = gl.getParameter(useRead ? gl.READ_FRAMEBUFFER_BINDING : gl.FRAMEBUFFER_BINDING);
      }
    } catch (_) { return false; }
    if (prevFb !== null && prevFb !== undefined && (typeof gl.bindFramebuffer !== "function" || fbTarget === undefined)) return false;
    if (prevFb === undefined) prevFb = null;
    // WebGL2: reading into a client array with a PIXEL_PACK_BUFFER bound is INVALID_OPERATION — never leave a GL
    // error for the page's own getError() to find.
    try { if (gl.PIXEL_PACK_BUFFER_BINDING !== undefined && gl.getParameter(gl.PIXEL_PACK_BUFFER_BINDING) !== null) return false; } catch (_) { return false; }
    var w = gl.drawingBufferWidth | 0, h = gl.drawingBufferHeight | 0;
    if (w < 32 || h < 32) return false;
    if (st.n >= SAMPLE_AT.length && typeof cv.getBoundingClientRect === "function") {
      var vr = cv.getBoundingClientRect(), vh = window.innerHeight || 0;
      if (vh && (vr.bottom < 0 || vr.top > vh)) return false;  // off screen: nothing to keep legible
    }
    // Mark WebGL canvas so noir-enhance distinguishes unsampled WebGL canvases from 2D canvases.
    try { if (bridgeActive && cv.getAttribute("data-noir-webgl") !== "1") { cv.setAttribute("data-noir-webgl", "1"); lumCanvases.add(cv); } } catch (_) {}
    // 8x5 grid, rows top-down (GL rows are bottom-up). Each cell -> one char of data-noir-canvas-lum:
    // "-" = mostly transparent, else hex digit of luminance*15 — noir-enhance dims a canvas only where LIGHT text
    // actually sits on a bright cell (stripe.com hero wave under the headline / nav).
    var counted = 0, light = 0, colorful = 0, grid = "";
    if (prevFb !== null) gl.bindFramebuffer(fbTarget, null);
    try {
    for (var gy = 0; gy < 5; gy++) {
      for (var gx = 0; gx < 8; gx++) {
        gl.readPixels(Math.floor((gx + 0.5) * w / 8), Math.max(0, h - 1 - Math.floor((gy + 0.5) * h / 5)), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px1);
        var al = px1[3] / 255;
        // >= 50% coverage dominates what's seen: 65%-alpha white over Noir's black is still a light-grey field
        // under Core-lightened text (stripe.com "Create a card" render). Below that the page shows through.
        if (al < 0.5) { grid += "-"; continue; }
        counted++;
        var r = px1[0] / 255 / al, g = px1[1] / 255 / al, b = px1[2] / 255 / al;   // un-premultiply
        var lum = 0.2126 * r + 0.7152 * g + 0.0722 * b, sat = Math.max(r, g, b) - Math.min(r, g, b);
        // Composited luminance over Noir's black base decides what text on it competes with.
        var seen = Math.min(1, lum * al);
        grid += Math.min(15, Math.round(seen * 15)).toString(16);
        if (lum > 0.72 && sat < 0.25) light++;
        else if (sat >= 0.25 && lum > 0.12 && lum < 0.88) colorful++;
      }
    }
    } finally { if (prevFb !== null) { try { gl.bindFramebuffer(fbTarget, prevFb); } catch (_) {} } }
    publishLum(cv, grid);
    if (counted < 20) return true;                           // mostly transparent: keep the previous verdict
    // Never photo-negative colorful 3D product renders or maps (>= 15% chromatic pixels) on a light WebGL backdrop.
    var verdict = (light / counted >= 0.5 && colorful / counted < 0.15) ? true : ((light / counted < 0.3 || colorful / counted >= 0.15) ? false : null);
    if (verdict === null) return true;
    // First verdict applies at once; a flip needs two consecutive agreeing samples (animated scenes).
    if (st.pixel === null || verdict === st.pixel) { st.pend = null; st.pixel = verdict; }
    else if (st.pend === verdict) { st.pend = null; st.pixel = verdict; }
    else st.pend = verdict;
    applyPastel(cv, st);
    return true;
  }

  function syncPastelWebGLCanvases() {
    pastelWebGLCanvases.forEach(function (c) {
      if (!c || !c.isConnected) { pastelWebGLCanvases.delete(c); return; }
      if (bridgeActive) {
        if (c.getAttribute("data-noir-canvas-adapt") !== "1") c.setAttribute("data-noir-canvas-adapt", "1");
      } else if (c.hasAttribute("data-noir-canvas-adapt")) {
        c.removeAttribute("data-noir-canvas-adapt");
      }
    });
  }

  document.addEventListener("__noir_shadow_css_sync", function (ev) {
    try {
      var detail = ev && ev.detail;
      if (!detail || typeof detail !== "object") return;
      if (!BRIDGE_NONCE || detail.nonce !== BRIDGE_NONCE) return;
      if (detail.teardown) {
        bridgeActive = false;
        currentShadowCss = "";
        removeCssFromClosedRoots();
        return;
      }
      if (typeof detail.css === "string" && detail.css.length <= 65536) {
        if (!bridgeActive) {
          // Samples taken before activation published nothing: re-arm so the next frame publishes at once.
          sampledGlStates.forEach(function (st) { st.last = 0; if (st.n < SAMPLE_AT.length) st.t0 = 1; });
        }
        bridgeActive = true;
        currentShadowCss = detail.css;
        pruneClosedRoots();
        for (var i = closedShadowRoots.length - 1; i >= 0; i--) {
          applyCssToClosedRoot(closedShadowRoots[i], currentShadowCss);
        }
        syncPastelWebGLCanvases();
      }
    } catch (_) {}
  });

  try {
    if (Element.prototype.attachShadow && !Element.prototype.attachShadow.__noirMainPatched) {
      var origAttach = Element.prototype.attachShadow;
      var wrappedAttach = function (init) {
        var sr = origAttach.call(this, init);
        // r58: an OPEN root attached after Noir walked its host (a web component that hydrates late: CVS's footer) is
        // invisible to the content world, whose own attachShadow wrapper never sees the page's calls. Its host is
        // announced once the page has filled it, so Noir styles and walks the new root.
        if (sr && init && init.mode === "open") {
          var annHost = this;
          var announce = function () { try { if (annHost.isConnected) annHost.dispatchEvent(new CustomEvent("__noir_shadow_open", { bubbles: true, composed: true })); } catch (_) {} };
          if (typeof queueMicrotask === "function") queueMicrotask(announce); else Promise.resolve().then(announce);
          setTimeout(announce, 120);
        }
        if (sr && init && init.mode === "closed") {
          pruneClosedRoots();
          if (closedShadowRoots.length < 40) closedShadowRoots.push(sr);
          // Defer to a microtask: callers almost always populate the root right after attachShadow()
          // (`root.innerHTML = ...` in the same script), which would wipe a synchronously appended sheet.
          // A microtask still runs before the next rendering update, so there is no unstyled frame.
          if (currentShadowCss) {
            var applyLater = function () { if (bridgeActive && currentShadowCss) applyCssToClosedRoot(sr, currentShadowCss); };
            if (typeof queueMicrotask === "function") queueMicrotask(applyLater);
            else Promise.resolve().then(applyLater);
          }
        }
        notifyCssomMutated();
        return sr;
      };
      wrappedAttach.__noirMainPatched = true;
      Element.prototype.attachShadow = wrappedAttach;
    }
  } catch (_) {}

  function isNoirOwnedSheet(sheet) {
    try {
      if (!sheet) return false;
      if (sheet.__noir__) return true;
      var owner = sheet.ownerNode;
      if (owner && owner.nodeType === 1) {
        if (owner.classList && owner.classList.contains("noir")) return true;
        if (owner.hasAttribute && (owner.hasAttribute("data-noir-enhance") || owner.hasAttribute("data-noir-var-override") || owner.hasAttribute("data-noir-prepaint"))) return true;
      }
    } catch (_) {}
    return false;
  }

  // r15: Core <-> CSSOM contract. Core re-resolves a page sheet only when it receives "noir-style-update" — sent by its
  // own page-world helper (dist/noirhelper.js, injected as <script src=extension-URL>). When that script never runs
  // (page CSP; the https harness), CSS-in-JS rules added with insertRule after Core's first read (emotion/MUI "speedy"
  // sheets: empty <style>, rules only in the CSSOM) were never themed: whole card grids stayed white (live: myunidays
  // 385 of 1136 rules mirrored). Until the helper announces itself ("noir-helper-ready") the bridge sends the helper's
  // exact events itself; afterwards the helper owns them (no double dispatch). Core coalesces them per microtask.
  var noirHelperReady = false;
  try { document.addEventListener("noir-helper-ready", function () { noirHelperReady = true; }, { once: true }); } catch (_) {}
  function coreStyleUpdate(sheet, type, index, nested) {
    if (noirHelperReady || !sheet) return;
    try {
      var on = sheet.ownerNode;
      if (on && on.classList && on.classList.contains("noir")) return;
      var detail = { type: type };
      if (index !== undefined) detail.index = index;
      if (nested) detail.nested = true;
      if (!on || type === "replace") detail.standalone = !on;
      if (nested && !on) return;
      (on && type !== "replace" ? on : document).dispatchEvent(new CustomEvent("noir-style-update", { detail: detail }));
    } catch (_) {}
  }

  try {
    if (typeof CSSStyleSheet !== "undefined" && CSSStyleSheet.prototype) {
      ["insertRule", "deleteRule", "replace", "replaceSync"].forEach(function (method) {
        var orig = CSSStyleSheet.prototype[method];
        if (typeof orig === "function" && !orig.__noirMainPatched) {
          var wrapped = function () {
            var res = orig.apply(this, arguments);
            if (!isNoirOwnedSheet(this)) {
              notifyCssomMutated();
              var sh = this;
              if (method === "insertRule") coreStyleUpdate(sh, "insert", arguments[1]);
              else if (method === "deleteRule") coreStyleUpdate(sh, "delete", arguments[0]);
              else if (method === "replaceSync") coreStyleUpdate(sh, "replace");
              else if (res && typeof res.then === "function") res.then(function () { coreStyleUpdate(sh, "replace"); }, function () {});
            }
            return res;
          };
          wrapped.__noirMainPatched = true;
          CSSStyleSheet.prototype[method] = wrapped;
        }
      });
    }
  } catch (_) {}

  try {
    if (typeof CSSGroupingRule !== "undefined" && CSSGroupingRule.prototype) {
      ["insertRule", "deleteRule"].forEach(function (method) {
        var orig = CSSGroupingRule.prototype[method];
        if (typeof orig !== "function" || orig.__noirMainPatched) return;
        var wrapped = function () {
          var res = orig.apply(this, arguments);
          var ps = this.parentStyleSheet;
          if (ps && !isNoirOwnedSheet(ps)) { notifyCssomMutated(); coreStyleUpdate(ps, method === "insertRule" ? "insert" : "delete", undefined, true); }
          return res;
        };
        wrapped.__noirMainPatched = true;
        CSSGroupingRule.prototype[method] = wrapped;
      });
    }
  } catch (_) {}

  try {
    [typeof Document !== "undefined" ? Document.prototype : null, typeof ShadowRoot !== "undefined" ? ShadowRoot.prototype : null].forEach(function (proto) {
      if (!proto) return;
      var desc = Object.getOwnPropertyDescriptor(proto, "adoptedStyleSheets");
      if (desc && typeof desc.set === "function" && !desc.set.__noirMainPatched) {
        var origSet = desc.set;
        var origGet = desc.get;
        var wrappedSet = function (sheets) {
          var prevNonNoir = [];
          try {
            var cur = origGet ? origGet.call(this) : null;
            if (cur) for (var i = 0; i < cur.length; i++) if (!isNoirOwnedSheet(cur[i])) prevNonNoir.push(cur[i]);
          } catch (_) {}
          var res = origSet.call(this, sheets);
          var hasNewPageSheet = false;
          try {
            if (sheets) {
              var nextNonNoir = [];
              for (var j = 0; j < sheets.length; j++) {
                if (!isNoirOwnedSheet(sheets[j])) nextNonNoir.push(sheets[j]);
              }
              if (nextNonNoir.length !== prevNonNoir.length) {
                hasNewPageSheet = true;
              } else {
                for (var k = 0; k < nextNonNoir.length; k++) {
                  if (nextNonNoir[k] !== prevNonNoir[k]) { hasNewPageSheet = true; break; }
                }
              }
            }
          } catch (_) { hasNewPageSheet = true; }
          if (hasNewPageSheet) {
            notifyCssomMutated(false);
            if (!noirHelperReady) {
              try { this.dispatchEvent(new CustomEvent("noir-set-adopted-styles")); } catch (_) {}
            }
          }
          return res;
        };
        wrappedSet.__noirMainPatched = true;
        Object.defineProperty(proto, "adoptedStyleSheets", {
          configurable: true,
          enumerable: desc.enumerable,
          get: desc.get,
          set: wrappedSet
        });
      }
    });
  } catch (_) {}

  try {
    [
      typeof WebGLRenderingContext !== "undefined" ? WebGLRenderingContext.prototype : null,
      typeof WebGL2RenderingContext !== "undefined" ? WebGL2RenderingContext.prototype : null
    ].forEach(function (proto) {
      if (!proto || typeof proto.clearColor !== "function" || proto.clearColor.__noirMainPatched) return;
      var origClear = proto.clearColor;
      var wrappedClear = function (r, g, b, a) {
        try {
          var cv = this && this.canvas;
          if (cv && cv.tagName === "CANVAS" && typeof cv.setAttribute === "function" && defaultFboBound(this)) {
            var cr = Math.max(0, Math.min(1, Number(r) || 0));
            var cg = Math.max(0, Math.min(1, Number(g) || 0));
            var cb = Math.max(0, Math.min(1, Number(b) || 0));
            var ca = a === undefined ? 1 : Math.max(0, Math.min(1, Number(a)));
            var lum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;
            var sat = Math.max(cr, cg, cb) - Math.min(cr, cg, cb);
            if (bridgeActive && cv.getAttribute("data-noir-webgl") !== "1") { cv.setAttribute("data-noir-webgl", "1"); lumCanvases.add(cv); }
            var st = glState(cv);
            st.clear = (ca >= 0.8 && lum > 0.72 && sat < 0.18);
            applyPastel(cv, st);
          }
        } catch (_) {}
        return origClear.apply(this, arguments);
      };
      // A canvas that clears TRANSPARENT and then draws light art (stripe.com card render) never reveals itself
      // through clearColor. Sample what was actually drawn: a microtask queued by the page's draw call runs once
      // its synchronous frame code finishes — before compositing, so the drawing buffer is still intact even
      // without preserveDrawingBuffer. Sparse 5x4 grid of 1x1 reads, at most SAMPLE_AT.length times per canvas.
      ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced", "drawRangeElements"].forEach(function (m) {
        var orig = proto[m];
        if (typeof orig !== "function" || orig.__noirMainPatched) return;
        var wrappedDraw = function () {
          var res = orig.apply(this, arguments);
          try { scheduleGlSample(this); } catch (_) {}
          return res;
        };
        wrappedDraw.__noirMainPatched = true;
        proto[m] = wrappedDraw;
      });
      wrappedClear.__noirMainPatched = true;
      proto.clearColor = wrappedClear;
    });
  } catch (_) {}

  try {
    if (typeof window.history !== "undefined" && window.history) {
      ["pushState", "replaceState"].forEach(function (method) {
        var orig = window.history[method];
        if (typeof orig !== "function" || orig.__noirMainPatched) return;
        var wrapped = function () {
          var res = orig.apply(this, arguments);
          try { document.dispatchEvent(new CustomEvent("__noir_spa_nav")); } catch (_) {}
          return res;
        };
        wrapped.__noirMainPatched = true;
        window.history[method] = wrapped;
      });
    }
  } catch (_) {}
})();
