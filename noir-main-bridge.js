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

  try {
    if (typeof CSSStyleSheet !== "undefined" && CSSStyleSheet.prototype) {
      ["insertRule", "deleteRule", "replace", "replaceSync"].forEach(function (method) {
        var orig = CSSStyleSheet.prototype[method];
        if (typeof orig === "function" && !orig.__noirMainPatched) {
          var wrapped = function () {
            var res = orig.apply(this, arguments);
            if (!isNoirOwnedSheet(this)) notifyCssomMutated();
            return res;
          };
          wrapped.__noirMainPatched = true;
          CSSStyleSheet.prototype[method] = wrapped;
        }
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
          if (hasNewPageSheet) notifyCssomMutated(false);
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
          if (cv && cv.tagName === "CANVAS" && typeof cv.setAttribute === "function") {
            var isDefaultFbo = true;
            try { if (typeof this.getParameter === "function" && this.FRAMEBUFFER_BINDING !== undefined && this.getParameter(this.FRAMEBUFFER_BINDING) !== null) isDefaultFbo = false; } catch (_) {}
            if (isDefaultFbo) {
              var cr = Math.max(0, Math.min(1, Number(r) || 0));
              var cg = Math.max(0, Math.min(1, Number(g) || 0));
              var cb = Math.max(0, Math.min(1, Number(b) || 0));
              var ca = a === undefined ? 1 : Math.max(0, Math.min(1, Number(a)));
              var lum = 0.2126 * cr + 0.7152 * cg + 0.0722 * cb;
              var sat = Math.max(cr, cg, cb) - Math.min(cr, cg, cb);
              var wantPastel = (ca >= 0.8 && lum > 0.72 && sat < 0.18);
              var wasPastel = pastelWebGLCanvases.has(cv);
              if (wantPastel !== wasPastel) {
                if (wantPastel) {
                  pastelWebGLCanvases.add(cv);
                  if (bridgeActive && cv.getAttribute("data-noir-canvas-adapt") !== "1") cv.setAttribute("data-noir-canvas-adapt", "1");
                } else {
                  pastelWebGLCanvases.delete(cv);
                  if (cv.hasAttribute("data-noir-canvas-adapt")) cv.removeAttribute("data-noir-canvas-adapt");
                }
              }
            }
          }
        } catch (_) {}
        return origClear.apply(this, arguments);
      };
      wrappedClear.__noirMainPatched = true;
      proto.clearColor = wrappedClear;
    });
  } catch (_) {}
})();
