// injected-auditor.js
// Browser-side pre-paint instrumentation + deep DOM/Shadow/Iframe OLED audit engine

export function installPreNavigationProbes() {
  if (window.__OLED_PROBES_INSTALLED__) return;
  window.__OLED_PROBES_INSTALLED__ = true;

  const telemetry = {
    shadowRoots: [],
    foucFrames: [],
    longTasks: [],
    inpEvents: [],
    styleReadsTotal: 0,
    styleReadsDuringScroll: 0,
    interleavedReadAfterWriteCount: 0,
    mutationBatchesAfterIdle: 0,
    securityPolicyViolations: [],
    isScrolling: false,
    dirtyWriteInCurrentTick: false,
    idleMonitoringActive: false
  };

  window.__OLED_TELEMETRY__ = telemetry;

  // 1. Capture BOTH open and closed Shadow Roots for complete traversal (#4)
  const origAttachShadow = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (init) {
    const root = origAttachShadow.call(this, init);
    telemetry.shadowRoots.push({ host: this, root, mode: init && init.mode });
    return root;
  };

  // 2. Catch CSP blockers (#40)
  window.addEventListener('securitypolicyviolation', (e) => {
    telemetry.securityPolicyViolations.push({
      blockedURI: e.blockedURI,
      violatedDirective: e.violatedDirective,
      sourceFile: e.sourceFile
    });
  });

  // 3. Detect forced synchronous layout thrashing: getComputedStyle right after style write (#35)
  const origGetComputedStyle = window.getComputedStyle;
  const origSetProperty = CSSStyleDeclaration.prototype.setProperty;
  let clearTickScheduled = false;

  const scheduleTickReset = () => {
    if (!clearTickScheduled) {
      clearTickScheduled = true;
      queueMicrotask(() => {
        telemetry.dirtyWriteInCurrentTick = false;
        clearTickScheduled = false;
      });
    }
  };

  CSSStyleDeclaration.prototype.setProperty = function (...args) {
    telemetry.dirtyWriteInCurrentTick = true;
    scheduleTickReset();
    return origSetProperty.apply(this, args);
  };

  window.getComputedStyle = function (el, pseudo) {
    telemetry.styleReadsTotal++;
    if (telemetry.isScrolling) telemetry.styleReadsDuringScroll++;
    if (telemetry.dirtyWriteInCurrentTick) {
      telemetry.interleavedReadAfterWriteCount++;
      telemetry.dirtyWriteInCurrentTick = false;
    }
    return origGetComputedStyle.call(window, el, pseudo);
  };

  let scrollTimer = null;
  window.addEventListener(
    'scroll',
    () => {
      telemetry.isScrolling = true;
      clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        telemetry.isScrolling = false;
      }, 120);
    },
    { passive: true }
  );

  // 4. Pre-paint FOUC white-frame detector across first 45 frames (#7)
  let frameCount = 0;
  const checkFoucFrame = () => {
    try {
      const root = document.documentElement;
      const body = document.body;
      if (root) {
        const rootBg = origGetComputedStyle.call(window, root).backgroundColor;
        const bodyBg = body ? origGetComputedStyle.call(window, body).backgroundColor : 'rgba(0, 0, 0, 0)';
        telemetry.foucFrames.push({
          frame: frameCount,
          ts: performance.now(),
          readyState: document.readyState,
          rootBg,
          bodyBg
        });
      }
    } catch (_) {}
    frameCount++;
    if (frameCount < 45) requestAnimationFrame(checkFoucFrame);
  };
  requestAnimationFrame(checkFoucFrame);

  // 5. LongTask & Event Timing (INP) observers (#34)
  if (typeof PerformanceObserver !== 'undefined') {
    try {
      const ltObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          telemetry.longTasks.push({
            duration: entry.duration,
            startTime: entry.startTime,
            name: entry.name
          });
        }
      });
      ltObs.observe({ type: 'longtask', buffered: true });
    } catch (_) {}

    try {
      const evObs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > 16) {
            telemetry.inpEvents.push({
              name: entry.name,
              duration: entry.duration,
              processingStart: entry.processingStart,
              startTime: entry.startTime
            });
          }
        }
      });
      evObs.observe({ type: 'event', durationThreshold: 16, buffered: true });
    } catch (_) {}
  }

  // 6. Idle MutationObserver self-trigger loop counter (#37)
  const idleObs = new MutationObserver((mutations) => {
    if (telemetry.idleMonitoringActive) {
      telemetry.mutationBatchesAfterIdle += mutations.length;
    }
  });
  const attachIdleObserver = () => {
    if (document.documentElement) {
      idleObs.observe(document.documentElement, {
        attributes: true,
        childList: true,
        subtree: true
      });
    } else {
      requestAnimationFrame(attachIdleObserver);
    }
  };
  attachIdleObserver();
}

// ============================================================================
// MAIN IN-PAGE AUDIT ENGINE (Executed after hydration & lazy-scroll)
// ============================================================================
export async function runInPageOledAudit() {
  const regressions = [];
  const metrics = {
    textElementsChecked: 0,
    interactiveControlsChecked: 0,
    floatingLayersChecked: 0,
    svgsChecked: 0,
    candidateLogos: [],
    candidatePhotos: [],
    candidateQrCodes: [],
    candidateSwatches: [],
    selectionTargets: []
  };

  const addRegression = (id, category, severity, message, element, extra = {}) => {
    let selector = 'document';
    let rect = null;
    if (element && element.nodeType === 1) {
      const tag = element.tagName.toLowerCase();
      const elId = element.id ? `#${element.id}` : '';
      const cls =
        typeof element.className === 'string' && element.className.trim()
          ? '.' + element.className.trim().split(/\s+/).slice(0, 2).join('.')
          : '';
      selector = `${tag}${elId}${cls}`;
      const r = element.getBoundingClientRect();
      rect = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    }
    regressions.push({ id, category, severity, message, selector, rect, ...extra });
  };

  // --- Color Math Helpers (sRGB, Relative Luminance Y, WCAG, APCA Lc, OKLCH approx) ---
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 1;
  colorCanvas.height = 1;
  const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
  const colorCache = new Map();

  function parseCssColor(str) {
    if (!str || str === 'transparent' || str === 'none' || str === 'rgba(0, 0, 0, 0)') {
      return { r: 0, g: 0, b: 0, a: 0 };
    }
    if (colorCache.has(str)) return colorCache.get(str);

    // Fast-path standard rgb/rgba
    const m = str.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,/\s]+([\d.%]+))?\s*\)$/i);
    if (m) {
      let a = 1;
      if (m[4] !== undefined) {
        a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
      }
      const parsed = { r: +m[1], g: +m[2], b: +m[3], a: Number.isNaN(a) ? 1 : a };
      colorCache.set(str, parsed);
      return parsed;
    }

    // Fallback for color(display-p3 ...), oklch(), lab(), color-mix(), named colors
    try {
      colorCtx.clearRect(0, 0, 1, 1);
      colorCtx.fillStyle = str;
      colorCtx.fillRect(0, 0, 1, 1);
      const [r, g, b, alphaByte] = colorCtx.getImageData(0, 0, 1, 1).data;
      const parsed = { r, g, b, a: +(alphaByte / 255).toFixed(4) };
      colorCache.set(str, parsed);
      return parsed;
    } catch (_) {
      return { r: 0, g: 0, b: 0, a: 0 };
    }
  }

  function blendColors(fg, bg) {
    const a = fg.a + bg.a * (1 - fg.a);
    if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
    return {
      r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
      g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
      b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
      a
    };
  }

  function srgbToLinear(c) {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function relLuminance(rgb) {
    return 0.2126 * srgbToLinear(rgb.r) + 0.7152 * srgbToLinear(rgb.g) + 0.0722 * srgbToLinear(rgb.b);
  }

  function wcagContrast(c1, c2) {
    const y1 = relLuminance(c1);
    const y2 = relLuminance(c2);
    const lighter = Math.max(y1, y2);
    const darker = Math.min(y1, y2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  // APCA-W3 0.0.98G-4g Lc perceptual contrast (#14)
  function apcaContrast(txt, bg) {
    const Ytxt =
      0.2126729 * Math.pow(txt.r / 255, 2.4) +
      0.7151522 * Math.pow(txt.g / 255, 2.4) +
      0.072175 * Math.pow(txt.b / 255, 2.4);
    const Ybg =
      0.2126729 * Math.pow(bg.r / 255, 2.4) +
      0.7151522 * Math.pow(bg.g / 255, 2.4) +
      0.072175 * Math.pow(bg.b / 255, 2.4);

    const txtC = Ytxt > 0.022 ? Ytxt : Ytxt + Math.pow(0.022 - Ytxt, 1.414);
    const bgC = Ybg > 0.022 ? Ybg : Ybg + Math.pow(0.022 - Ybg, 1.414);

    let Sapc = 0;
    if (Math.abs(bgC - txtC) < 0.0005) return 0;
    if (bgC > txtC) {
      Sapc = (Math.pow(bgC, 0.56) - Math.pow(txtC, 0.57)) * 1.14;
      return Sapc < 0.1 ? 0 : (Sapc - 0.027) * 100;
    } else {
      Sapc = (Math.pow(bgC, 0.65) - Math.pow(txtC, 0.62)) * 1.14;
      return Sapc > -0.1 ? 0 : (Sapc + 0.027) * 100;
    }
  }

  function rgbChromaApprox(c) {
    const max = Math.max(c.r, c.g, c.b) / 255;
    const min = Math.min(c.r, c.g, c.b) / 255;
    return max - min;
  }

  // Walk up DOM + ShadowRoot host boundaries to compute true alpha-composited backdrop (#14)
  function getEffectiveBackground(el) {
    const layers = [];
    let curr = el;
    while (curr && curr.nodeType === 1) {
      const cs = window.getComputedStyle(curr);
      const bg = parseCssColor(cs.backgroundColor);
      const op = parseFloat(cs.opacity);
      if (bg.a > 0) {
        layers.push({ r: bg.r, g: bg.g, b: bg.b, a: bg.a * (Number.isNaN(op) ? 1 : op) });
        if (bg.a * op >= 0.99) break;
      }
      if (curr.parentElement) {
        curr = curr.parentElement;
      } else {
        const rootNode = curr.getRootNode && curr.getRootNode();
        curr = rootNode && rootNode.host ? rootNode.host : null;
      }
    }
    // Base browser canvas fallback if everything is transparent
    let composite = { r: 0, g: 0, b: 0, a: 1 };
    const docBg = parseCssColor(window.getComputedStyle(document.documentElement).backgroundColor);
    if (docBg.a > 0) composite = blendColors(docBg, { r: 255, g: 255, b: 255, a: 1 });
    for (let i = layers.length - 1; i >= 0; i--) {
      composite = blendColors(layers[i], composite);
    }
    return composite;
  }

  // r15 (harness): the computed-style composite cannot see a picture or gradient under the text. Such text is judged
  // on the rendered pixels by legibility-probe.js (the "legibility" probe), never by this composite.
  function backdropHasImage(el, rect) {
    if (el.ownerDocument !== document) return false;   // frame text: its rect is in the frame's viewport
    let curr = el;
    while (curr && curr.nodeType === 1) {
      const cs = window.getComputedStyle(curr);
      if (cs.backgroundImage && cs.backgroundImage !== 'none') return true;
      if (parseCssColor(cs.backgroundColor).a >= 0.99) break;
      curr = curr.parentElement || (curr.getRootNode && curr.getRootNode().host) || null;
    }
    const cx = rect.left + rect.width / 2, cy = rect.top + Math.min(rect.height / 2, 12);
    if (cy < 0 || cy > window.innerHeight || cx < 0 || cx > window.innerWidth) {
      // out of view: geometry instead of hit testing
      if (!backdropHasImage.media) backdropHasImage.media = Array.from(document.querySelectorAll('body *')).filter((m) => /^(IMG|VIDEO|CANVAS|PICTURE|svg)$/i.test(m.tagName) || /url\(|gradient\(/.test(window.getComputedStyle(m).backgroundImage)).map((m) => [m, m.getBoundingClientRect()]);
      return backdropHasImage.media.some(([m, r]) => !m.contains(el) && !el.contains(m) && cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom);
    }
    const stack = document.elementsFromPoint ? document.elementsFromPoint(cx, cy) : [];
    return stack.some((e) => !e.contains(el) && (/^(IMG|VIDEO|CANVAS|PICTURE|svg|IFRAME)$/i.test(e.tagName) || /url\(|gradient\(/.test(window.getComputedStyle(e).backgroundImage)));
  }

  function isVisible(el, cs, rect) {
    if (!rect || rect.width < 2 || rect.height < 2) return false;
    if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) return false;
    return true;
  }

  // --- Recursive Collector across Document, Open/Closed Shadow DOMs, and Same-Origin Iframes (#4) ---
  const allElements = [];
  const visitedRoots = new Set();

  function collectFromRoot(root) {
    if (!root || visitedRoots.has(root)) return;
    visitedRoots.add(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
    let node = root.nodeType === 1 ? root : walker.nextNode();
    while (node) {
      allElements.push(node);
      if (node.shadowRoot) collectFromRoot(node.shadowRoot);
      if (node.tagName === 'IFRAME') {
        try {
          if (node.contentDocument && node.contentDocument.documentElement) {
            collectFromRoot(node.contentDocument.documentElement);
          }
        } catch (_) {}
      }
      node = walker.nextNode();
    }
  }

  collectFromRoot(document.documentElement);
  if (window.__OLED_TELEMETRY__ && window.__OLED_TELEMETRY__.shadowRoots) {
    for (const entry of window.__OLED_TELEMETRY__.shadowRoots) {
      if (entry.root) collectFromRoot(entry.root);
    }
  }

  // --- Assertion #8: Root Canvas, Overscroll & Meta Theme-Color Check ---
  const rootCs = window.getComputedStyle(document.documentElement);
  const bodyCs = document.body ? window.getComputedStyle(document.body) : null;
  const rootBg = parseCssColor(rootCs.backgroundColor);
  const bodyBg = bodyCs ? parseCssColor(bodyCs.backgroundColor) : { r: 0, g: 0, b: 0, a: 0 };
  const effectiveCanvas =
    bodyBg.a > 0
      ? blendColors(bodyBg, rootBg.a > 0 ? rootBg : { r: 255, g: 255, b: 255, a: 1 })
      : rootBg;

  if (relLuminance(effectiveCanvas) > 0.005) {
    addRegression(
      'B8_ROOT_NOT_OLED_BLACK',
      'OLED_FIDELITY',
      'high',
      `Root/body canvas is rgb(${Math.round(effectiveCanvas.r)},${Math.round(effectiveCanvas.g)},${Math.round(effectiveCanvas.b)}) instead of #000000`,
      document.documentElement
    );
  }

  if (!String(rootCs.colorScheme).includes('dark')) {
    addRegression(
      'B8_COLOR_SCHEME_NOT_DARK',
      'OLED_FIDELITY',
      'medium',
      `:root computed color-scheme is "${rootCs.colorScheme}" (native WebKit scrollbars/controls may render light)`,
      document.documentElement
    );
  }

  // --- Assertion #7: Pre-Paint FOUC Frame Check ---
  if (window.__OLED_TELEMETRY__ && window.__OLED_TELEMETRY__.foucFrames.length > 0) {
    const whiteFrame = window.__OLED_TELEMETRY__.foucFrames.find((f) => {
      const c = parseCssColor(f.rootBg);
      return c.a > 0.5 && relLuminance(c) > 0.25;
    });
    if (whiteFrame) {
      addRegression(
        'B7_PREPAINT_WHITE_FOUC',
        'OLED_FIDELITY',
        'high',
        `Flash of white detected on frame #${whiteFrame.frame} (${Math.round(whiteFrame.ts)}ms, rootBg=${whiteFrame.rootBg})`,
        document.documentElement
      );
    }
  }

  // --- Element-by-Element Deep Inspection ---
  const interactiveSelector =
    'button, [role="button"], input:not([type="hidden"]), textarea, select, [role="combobox"], [role="tab"], [role="switch"]';

  for (const el of allElements) {
    const cs = window.getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    if (!isVisible(el, cs, rect)) continue;

    const tag = el.tagName.toLowerCase();

    // 1. Direct Text Node Contrast, Halation, Text-Clip, Text-Shadow & Link Distinguishability (#14–#21)
    let hasDirectText = false;
    let directTextSample = '';
    for (const child of el.childNodes) {
      if (child.nodeType === 3 && child.nodeValue && child.nodeValue.trim().length > 0) {
        hasDirectText = true;
        directTextSample += child.nodeValue.trim() + ' ';
      }
    }

    if (hasDirectText) {
      metrics.textElementsChecked++;
      const webkitFill = cs.webkitTextFillColor;
      const bgClip = cs.webkitBackgroundClip || cs.backgroundClip;

      // #17: Gradient / background-clip: text check
      if (bgClip === 'text') {
        const bgImg = cs.backgroundImage;
        if (!bgImg || bgImg === 'none') {
          addRegression(
            'D17_BG_CLIP_TEXT_WIPED',
            'TYPOGRAPHY',
            'critical',
            'Element with background-clip:text had its background-image stripped, turning headline invisible',
            el
          );
        } else {
          const colorMatches = bgImg.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/g) || [];
          // r15 (harness): only over a dark ground; a clip-text gradient on a light card or picture is read against that
          const pg = el.parentElement ? getEffectiveBackground(el.parentElement) : { r: 0, g: 0, b: 0, a: 1 };
          if (colorMatches.length > 0 && !(el.parentElement && backdropHasImage(el.parentElement, el.parentElement.getBoundingClientRect())) && relLuminance(pg) < 0.2) {
            const maxStopLum = Math.max(...colorMatches.map((c) => relLuminance(parseCssColor(c))));
            if (maxStopLum < 0.18) {
              addRegression(
                'D17_BG_CLIP_GRADIENT_TOO_DARK',
                'TYPOGRAPHY',
                'high',
                `background-clip:text gradient stops are all too dark (max Y=${maxStopLum.toFixed(3)}) over OLED black`,
                el
              );
            }
          }
        }
      } else {
        const strokeW = parseFloat(cs.webkitTextStrokeWidth) || 0;
        const rawFgStr = strokeW >= 0.5 && parseCssColor(cs.webkitTextStrokeColor).a > 0 && parseCssColor(webkitFill || cs.color).a < 0.05
          ? cs.webkitTextStrokeColor   // r15: outlined text is drawn by its stroke
          : webkitFill && webkitFill !== 'rgba(0, 0, 0, 0)' && webkitFill !== 'transparent' ? webkitFill : cs.color;
        const fgRaw = parseCssColor(rawFgStr);
        const effBg = getEffectiveBackground(el);
        const effFg = blendColors(fgRaw, effBg);
        const ratio = wcagContrast(effFg, effBg);
        const lc = Math.abs(apcaContrast(effFg, effBg));
        const fontSize = parseFloat(cs.fontSize) || 16;
        const fontWeight = parseInt(cs.fontWeight, 10) || 400;
        const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
        const minWcag = isLarge ? 3.0 : 4.5;
        const minLc = isLarge ? 45 : 60;

        const overMedia = backdropHasImage(el, rect);
        if (overMedia) {
          metrics.pixelJudgedText = (metrics.pixelJudgedText || 0) + 1;
          if (!metrics.pixelText) metrics.pixelText = [];
          // the first line box of the first text node (the element's own box carries padding and other children)
          let lb = null;
          try {
            const tn = Array.from(el.childNodes).find((n) => n.nodeType === 3 && n.nodeValue.trim());
            const rg = document.createRange(); rg.selectNodeContents(tn); lb = rg.getClientRects()[0] || null;
          } catch (_) {}
          // judged only where the text is what the viewer sees (not under a fixed banner or another layer)
          let seen = false;
          if (lb) { const t = document.elementFromPoint(lb.left + Math.min(lb.width / 2, 8), lb.top + lb.height / 2); seen = !!t && (t === el || el.contains(t)); }
          if (lb && seen && metrics.pixelText.length < 200 && lb.top >= 0 && lb.bottom <= window.innerHeight && lb.width >= 4)
            metrics.pixelText.push({ x: Math.round(lb.left), y: Math.round(lb.top), w: Math.round(Math.min(lb.width, window.innerWidth - lb.left)), h: Math.round(lb.height), large: isLarge, text: directTextSample.slice(0, 30).trim() });
        }
        if (!overMedia && ratio < minWcag && lc < minLc) {
          addRegression(
            'D14_TEXT_CONTRAST_FAIL',
            'TYPOGRAPHY',
            ratio < 2.2 ? 'critical' : 'high',
            `Low text contrast (WCAG ${ratio.toFixed(2)}:1, APCA Lc ${lc.toFixed(0)}) fg=${rawFgStr} on bg=rgb(${Math.round(effBg.r)},${Math.round(effBg.g)},${Math.round(effBg.b)}) text="${directTextSample.slice(0, 35).trim()}"`,
            el
          );
        }

        // #16: Anti-Halation check on long-form paragraphs
        if ((tag === 'p' || tag === 'li' || tag === 'article') && directTextSample.length > 220) {
          if (effFg.r === 255 && effFg.g === 255 && effFg.b === 255 && relLuminance(effBg) === 0) {
            addRegression(
              'D16_PURE_WHITE_BODY_HALATION',
              'TYPOGRAPHY',
              'low',
              'Long-form paragraph uses pure #FFFFFF on #000000 (causes OLED halation; prefer #e5e5e5–#ededed)',
              el
            );
          }
        }

        // #18: Leftover light letterpress text-shadow halo
        if (cs.textShadow && cs.textShadow !== 'none' && relLuminance(effFg) > 0.5) {
          const shadowColors = cs.textShadow.match(/rgba?\([^)]+\)|#[0-9a-fA-F]{3,8}/g) || [];
          for (const sc of shadowColors) {
            const parsedSc = parseCssColor(sc);
            if (parsedSc.a > 0.35 && relLuminance(parsedSc) > 0.45) {
              addRegression(
                'D18_LIGHT_TEXT_SHADOW_HALO',
                'TYPOGRAPHY',
                'medium',
                `Light text retains bright light-mode text-shadow (${cs.textShadow}), causing double-vision blur`,
                el
              );
              break;
            }
          }
        }

        // #21: Inline link vs prose distinguishability
        if (tag === 'a' && el.parentElement && (el.parentElement.tagName === 'P' || el.parentElement.tagName === 'LI')) {
          const parentCs = window.getComputedStyle(el.parentElement);
          const hasUnderline = cs.textDecorationLine.includes('underline') || parseFloat(cs.borderBottomWidth) >= 1;
          const weightDiff = Math.abs(
            (parseInt(cs.fontWeight, 10) || 400) - (parseInt(parentCs.fontWeight, 10) || 400)
          );
          if (!hasUnderline && weightDiff < 150) {
            const pColor = parseCssColor(parentCs.color);
            const deltaRGB = Math.hypot(effFg.r - pColor.r, effFg.g - pColor.g, effFg.b - pColor.b);
            if (deltaRGB < 28) {
              addRegression(
                'D21_INLINE_LINK_INDISTINGUISHABLE',
                'TYPOGRAPHY',
                'medium',
                `Inline link without underline has near-identical color to surrounding prose (ΔRGB=${deltaRGB.toFixed(1)})`,
                el
              );
            }
          }
        }
      }

      // Collect sample nodes for pixel-diff ::selection test (#19)
      if (
        metrics.selectionTargets.length < 5 &&
        (tag === 'p' || tag === 'h1' || tag === 'h2' || tag === 'code' || tag === 'span') &&
        rect.top >= 0 &&
        rect.bottom <= window.innerHeight &&
        rect.width > 80 &&
        directTextSample.length >= 12
      ) {
        metrics.selectionTargets.push({
          x: Math.max(0, Math.round(rect.x)),
          y: Math.max(0, Math.round(rect.y)),
          w: Math.min(300, Math.round(rect.width)),
          h: Math.min(80, Math.round(rect.height)),
          tag,
          inShadow: el.getRootNode() !== document
        });

        // Also check CSS ::selection rule directly (#19)
        const selCs = window.getComputedStyle(el, '::selection');
        if (selCs && selCs.backgroundColor && selCs.backgroundColor !== 'rgba(0, 0, 0, 0)') {
          const selBg = parseCssColor(selCs.backgroundColor);
          if (selBg.a > 0.1 && relLuminance(selBg) < 0.02) {
            addRegression(
              'D19_BLACK_SELECTION_HIGHLIGHT',
              'TYPOGRAPHY',
              'critical',
              `::selection background is near-black (${selCs.backgroundColor}) on #000000, making selected text invisible`,
              el
            );
          }
        }
      }
    }

    // 2. Interactive Control Adjacency & Edge Delineation (#9)
    if (el.matches && el.matches(interactiveSelector) && rect.width >= 24 && rect.height >= 20) {
      metrics.interactiveControlsChecked++;
      const hasBgImage = cs.backgroundImage && cs.backgroundImage !== 'none';
      const parentBg = el.parentElement ? getEffectiveBackground(el.parentElement) : effectiveCanvas;
      const ownBg = getEffectiveBackground(el);
      const deltaYBg = Math.abs(relLuminance(ownBg) - relLuminance(parentBg));

      const bTop = parseFloat(cs.borderTopWidth) || 0;
      const bBottom = parseFloat(cs.borderBottomWidth) || 0;
      const bLeft = parseFloat(cs.borderLeftWidth) || 0;
      const bRight = parseFloat(cs.borderRightWidth) || 0;
      const maxBorderW = Math.max(bTop, bBottom, bLeft, bRight);

      let borderContrast = 1;
      if (maxBorderW >= 0.75) {
        const bColStr = bBottom >= 0.75 ? cs.borderBottomColor : cs.borderTopColor;
        const bCol = blendColors(parseCssColor(bColStr), parentBg);
        borderContrast = wcagContrast(bCol, parentBg);
      }

      const outlineW = cs.outlineStyle !== 'none' ? parseFloat(cs.outlineWidth) || 0 : 0;

      // Inputs, selects, textareas, and bordered/filled buttons must not vanish into #000000
      // r15 (harness): a control that paints no box of its own (transparent, borderless: a search field inside a
      // framed shell) is drawn by its container; it cannot collapse into anything.
      const ownBox = parseCssColor(cs.backgroundColor).a > 0.05 || maxBorderW >= 0.75 || (cs.boxShadow && cs.boxShadow !== 'none');
      const requiresVisibleBox = ownBox && (
        tag === 'input' ||
        tag === 'textarea' ||
        tag === 'select' ||
        el.getAttribute('role') === 'combobox' ||
        (tag === 'button' && parseCssColor(cs.backgroundColor).a > 0));

      // A light box-shadow ring (0 0 0 1px rgba(255,255,255,.1), common dark-mode hairline) is a visible edge too.
      const ringVisible = (cs.boxShadow.match(/(?:rgba?|color|oklch|oklab|lab|lch)\([^)]+\)/g) || []).some((c) => {
        const pc = parseCssColor(c);
        return pc.a >= 0.08 && relLuminance(pc) > 0.2;
      });
      if (requiresVisibleBox && !hasBgImage && deltaYBg < 0.012 && borderContrast < 1.16 && outlineW < 1 && !ringVisible) {
        addRegression(
          'C9_CONTROL_MERGED_INTO_BG',
          'ADJACENCY',
          'high',
          `Interactive <${tag}> surface & border collapsed into backdrop (ΔY=${deltaYBg.toFixed(4)}, borderContrast=${borderContrast.toFixed(2)}:1)`,
          el
        );
      }

      // #20: Caret & Placeholder checks on text inputs
      if (tag === 'input' || tag === 'textarea' || el.isContentEditable) {
        const caret = parseCssColor(cs.caretColor);
        if (caret.a > 0 && relLuminance(caret) < 0.15) {
          addRegression(
            'D20_DARK_CARET_ON_BLACK',
            'TYPOGRAPHY',
            'high',
            `Input caret-color (${cs.caretColor}) is invisible against dark input background`,
            el
          );
        }
        if (el.getAttribute('placeholder')) {
          const phCs = window.getComputedStyle(el, '::placeholder');
          if (phCs && phCs.color) {
            const phCol = blendColors(parseCssColor(phCs.color), ownBg);
            const phRatio = wcagContrast(phCol, ownBg);
            if (phRatio < 2.5) {
              addRegression(
                'D20_PLACEHOLDER_ILLEGIBLE',
                'TYPOGRAPHY',
                'medium',
                `::placeholder contrast (${phRatio.toFixed(2)}:1) is too dark on OLED input`,
                el
              );
            }
          }
        }
      }
    }

    // 3. Floating / Sticky Z-Index Layers & Backdrop-Filter Glass (#10, #13)
    const pos = cs.position;
    const zIndex = parseInt(cs.zIndex, 10) || 0;
    const backdropFilter = cs.webkitBackdropFilter || cs.backdropFilter;
    const hasBackdropBlur = backdropFilter && backdropFilter !== 'none';

    if ((pos === 'fixed' || pos === 'sticky' || (pos === 'absolute' && zIndex >= 10)) && rect.width > 120 && rect.height > 32) {
      metrics.floatingLayersChecked++;
      const rawBg = parseCssColor(cs.backgroundColor);

      // #13: Frosted glass milky white check
      if (hasBackdropBlur && rawBg.a > 0.15 && rawBg.a < 0.95 && relLuminance(rawBg) > 0.35) {
        addRegression(
          'C13_MILKY_WHITE_BACKDROP_GLASS',
          'ADJACENCY',
          'high',
          `Frosted glass surface retains translucent light fill (${cs.backgroundColor}) instead of translucent OLED dark`,
          el
        );
      }

      // #10: Sticky/fixed header relying solely on invisible box-shadow over #000000
      if (
        (pos === 'fixed' || pos === 'sticky') &&
        cs.boxShadow !== 'none' &&
        rawBg.a >= 0.95 &&
        relLuminance(rawBg) < 0.005
      ) {
        const bBottomW = parseFloat(cs.borderBottomWidth) || 0;
        const bTopW = parseFloat(cs.borderTopWidth) || 0;
        const bCol = parseCssColor(bBottomW > 0 ? cs.borderBottomColor : cs.borderTopColor);
        const hasVisibleEdge = (bBottomW >= 1 || bTopW >= 1) && bCol.a > 0.08 && relLuminance(bCol) > 0.015;
        if (!hasVisibleEdge && !hasBackdropBlur) {
          addRegression(
            'C10_FLOATING_SHADOW_LOST_ON_OLED',
            'ADJACENCY',
            'medium',
            'Sticky/fixed surface is #000000 and relies only on box-shadow with no hairline border separation on #000000',
            el
          );
        }
      }
    }

    // 4. Sibling Card / Bento Grid Collapse Check (#11)
    if ((cs.display === 'grid' || cs.display === 'flex') && el.children.length >= 3) {
      const parentEffBg = getEffectiveBackground(el);
      let collapsedCards = 0;
      for (const card of Array.from(el.children).slice(0, 6)) {
        const cardCs = window.getComputedStyle(card);
        const cardRadius = parseFloat(cardCs.borderTopLeftRadius) || 0;
        const cardPad = parseFloat(cardCs.paddingTop) || 0;
        if (cardRadius >= 6 && cardPad >= 12 && cardCs.boxShadow !== 'none') {
          const cardBg = getEffectiveBackground(card);
          const cardBorderW = parseFloat(cardCs.borderTopWidth) || 0;
          const cardBorderCol = blendColors(parseCssColor(cardCs.borderTopColor), parentEffBg);
          const cardRing = (cardCs.boxShadow.match(/(?:rgba?|color|oklch|oklab|lab|lch)\([^)]+\)/g) || []).some((c) => {
            const pc = parseCssColor(c);
            return pc.a >= 0.08 && relLuminance(pc) > 0.2;
          });
          if (
            Math.abs(relLuminance(cardBg) - relLuminance(parentEffBg)) < 0.008 &&
            (cardBorderW < 0.75 || wcagContrast(cardBorderCol, parentEffBg) < 1.15) && !cardRing
          ) {
            collapsedCards++;
          }
        }
      }
      if (collapsedCards >= 3) {
        addRegression(
          'C11_BENTO_CARD_GRID_COLLAPSED',
          'ADJACENCY',
          'high',
          `${collapsedCards} sibling shadowed cards collapsed to the exact same #000000 shade as their grid wrapper with no border`,
          el
        );
      }
    }

    // 5. Pseudo-Element & Element White Gradient Fade-Out Scrims (#28)
    for (const pseudo of [null, '::before', '::after']) {
      const targetCs = pseudo ? window.getComputedStyle(el, pseudo) : cs;
      const bgImg = targetCs.backgroundImage;
      if (
        bgImg &&
        bgImg.includes('gradient') &&
        (bgImg.includes('rgba(255, 255, 255') || bgImg.includes('rgb(255, 255, 255'))
      ) {
        if (bgImg.includes('0)') || bgImg.includes('transparent')) {
          const clip = targetCs.webkitBackgroundClip || targetCs.backgroundClip;
          if (clip !== 'text') {
            addRegression(
              'F28_WHITE_GRADIENT_SCRIM_LEFTOVER',
              'PSEUDO_GRADIENT',
              'high',
              `${pseudo || 'Element'} retains white edge-fade gradient (${bgImg.slice(0, 90)}...) over OLED black`,
              el
            );
          }
        }
      }
    }

    // 6. KaTeX / MathJax Fraction Bars & Square-Root Vinculums (#29)
    if (
      el.classList &&
      (el.classList.contains('frac-line') || el.classList.contains('vlist-t2') || el.closest('.katex, mjx-container'))
    ) {
      const bbW = parseFloat(cs.borderBottomWidth) || 0;
      const btW = parseFloat(cs.borderTopWidth) || 0;
      if ((bbW > 0 || btW > 0) && rect.height <= 4 && rect.width >= 6) {
        const strokeColor = parseCssColor(bbW > 0 ? cs.borderBottomColor : cs.borderTopColor);
        const bg = getEffectiveBackground(el);
        const cRatio = wcagContrast(blendColors(strokeColor, bg), bg);
        if (cRatio < 4.0) {
          addRegression(
            'F29_MATH_FRACTION_BAR_VANISHED',
            'MATH_CODE',
            'critical',
            `KaTeX/Math border-drawn bar darkened to low contrast (${cRatio.toFixed(2)}:1), erasing math notation`,
            el
          );
        }
      }
    }

    // 7. SVG Fills, CSS Mask Icons & brightness(0) Icon Trap (#24)
    const maskImg = cs.webkitMaskImage || cs.maskImage;
    if (maskImg && maskImg !== 'none' && rect.width <= 64 && rect.height <= 64) {
      const maskFill = parseCssColor(cs.backgroundColor);
      if (maskFill.a > 0.5 && relLuminance(maskFill) < 0.08) {
        const pBg = el.parentElement ? getEffectiveBackground(el.parentElement) : effectiveCanvas;
        if (relLuminance(pBg) < 0.08) {
          addRegression(
            'E24_CSS_MASK_ICON_CRUSHED_BLACK',
            'GRAPHICS_ICONS',
            'high',
            `CSS mask-image icon had its background-color crushed to dark (${cs.backgroundColor}) on dark backdrop`,
            el
          );
        }
      }
    }

    if (cs.filter && cs.filter.includes('brightness(0)') && !cs.filter.includes('invert(') && rect.width <= 240) {
      const pBg = getEffectiveBackground(el.parentElement || document.body);
      if (relLuminance(pBg) < 0.08) {
        addRegression(
          'E24_BRIGHTNESS_ZERO_ICON_BLACK',
          'GRAPHICS_ICONS',
          'high',
          `Icon/logo has filter: "${cs.filter}" without invert(1), forcing pitch-black silhouette on #000000`,
          el
        );
      }
    }

    if (tag === 'svg' && rect.width <= 360 && rect.height <= 160) {
      metrics.svgsChecked++;
      const svgBg = getEffectiveBackground(el);
      if (relLuminance(svgBg) < 0.05 && (!cs.filter || cs.filter === 'none')) {
        // Shapes in <defs>/<symbol>/<mask> are templates (default black fill, painted via <use>): skip them.
        const shapes = Array.from(el.querySelectorAll('path, rect, circle, polygon, text')).filter(
          (sh) => !sh.closest('defs, symbol, mask, clipPath, pattern, marker')
        );
        let darkShapeCount = 0;
        let lightShapeCount = 0;
        for (const s of Array.from(shapes).slice(0, 20)) {
          const scs = window.getComputedStyle(s);
          const fill = parseCssColor(scs.fill);
          const stroke = parseCssColor(scs.stroke);
          if (fill.a > 0.5) {
            if (relLuminance(fill) < 0.08) darkShapeCount++;
            else if (relLuminance(fill) > 0.25) lightShapeCount++;
          }
          if (stroke.a > 0.5) {
            if (relLuminance(stroke) < 0.08) darkShapeCount++;
            else if (relLuminance(stroke) > 0.25) lightShapeCount++;
          }
        }
        if (darkShapeCount > 0 && lightShapeCount === 0) {
          addRegression(
            'E24_INLINE_SVG_BLACK_ON_BLACK',
            'GRAPHICS_ICONS',
            'high',
            `Inline <svg> contains only dark fills/strokes (${darkShapeCount} shapes, Y<0.08) over #000000 with no filter`,
            el
          );
        }
      }
    }

    // 8. Collect Candidate Assets for Playwright Pixel-Crop Verification (#22, #25, #26, #27)
    if (rect.top >= 0 && rect.bottom <= window.innerHeight && rect.left >= 0 && rect.right <= window.innerWidth) {
      const idClsAlt = `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''} ${el.getAttribute('alt') || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('src') || ''}`.toLowerCase();

      // Candidate QR Codes (#26)
      if (
        (tag === 'img' || tag === 'canvas' || tag === 'svg') &&
        Math.abs(rect.width - rect.height) <= 16 &&
        rect.width >= 64 &&
        rect.width <= 360 &&
        /(qr|totp|2fa|barcode|authenticator)/.test(idClsAlt)
      ) {
        metrics.candidateQrCodes.push({
          x: Math.round(rect.x),
          y: Math.round(rect.y),
          w: Math.round(rect.width),
          h: Math.round(rect.height),
          filter: cs.filter
        });
      }

      // Candidate Product Color Swatches (#27)
      if (
        rect.width >= 14 &&
        rect.width <= 56 &&
        rect.height >= 14 &&
        rect.height <= 56 &&
        !hasDirectText &&
        (/(swatch|color-option|color-picker|colour)/i.test(idClsAlt) || (tag === 'input' && el.type === 'color'))
      ) {
        const swatchBg = parseCssColor(cs.backgroundColor);
        const bWidth = Math.max(parseFloat(cs.borderTopWidth) || 0, parseFloat(cs.outlineWidth) || 0);
        metrics.candidateSwatches.push({
          selector: tag,
          bg: cs.backgroundColor,
          lum: relLuminance(swatchBg),
          borderWidth: bWidth,
          filter: cs.filter,
          rect: { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) }
        });
        if (swatchBg.a > 0.8 && relLuminance(swatchBg) < 0.04 && bWidth < 0.75 && cs.boxShadow === 'none') {
          addRegression(
            'E27_DARK_SWATCH_NO_RING',
            'GRAPHICS_ICONS',
            'medium',
            `Dark product color swatch (${cs.backgroundColor}) has no visible perimeter ring on #000000`,
            el
          );
        }
      }

      // Candidate Logos / Wordmarks vs Natural Photos (#22, #25)
      if (tag === 'img' && el.complete && el.naturalWidth > 0) {
        const src = el.currentSrc || el.src || '';
        const isLikelyLogo =
          rect.height <= 140 &&
          rect.width <= 460 &&
          (/\.(svg|png|webp|gif)(\?|$)/i.test(src) ||
            src.startsWith('data:image/') ||
            /(logo|brand|wordmark|partner|badge|header)/i.test(idClsAlt) ||
            Boolean(el.closest('header, nav, footer, [class*="logo" i], [class*="brand" i]')));

        const topEl = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        const occluded = el.ownerDocument === document && topEl && topEl !== el && !el.contains(topEl) && !topEl.contains(el);
        // (a frame's rects are in the frame's viewport: the screenshot crop is for the top document's pictures)
        if (isLikelyLogo && !occluded && el.ownerDocument === document && metrics.candidateLogos.length < 25) {
          metrics.candidateLogos.push({
            src,
            alt: el.getAttribute('alt') || '',
            filter: cs.filter,
            effBg: getEffectiveBackground(el),
            rect: { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) }
          });
        } else if (rect.width >= 140 && rect.height >= 140 && !isLikelyLogo) {
          // #25: Photo Do-Not-Invert check
          let inheritedInvert = false;
          let anc = el;
          while (anc && anc.nodeType === 1) {
            const acs = window.getComputedStyle(anc);
            if (acs.filter && acs.filter.includes('invert(')) {
              inheritedInvert = !inheritedInvert; // double invert cancels out, single invert corrupts!
            }
            anc = anc.parentElement;
          }
          if (inheritedInvert) {
            addRegression(
              'E25_PHOTO_CORRUPTED_BY_INVERT',
              'GRAPHICS_ICONS',
              'critical',
              `Photograph <img> (${Math.round(rect.width)}x${Math.round(rect.height)}) has net odd invert() filter applied`,
              el
            );
          }
        }
      }
    }
  }

  // --- Assertion #39: Live CSSOM insertRule() Empty <style> Tag Probe ---
  const probeId = 'oled-cssom-insertrule-probe';
  const probeStyle = document.createElement('style');
  const probeDiv = document.createElement('div');
  probeDiv.id = probeId;
  probeDiv.textContent = 'CSSOM Probe';
  probeDiv.style.cssText = 'position:fixed;bottom:0;right:0;width:10px;height:10px;pointer-events:none;z-index:-1;';
  document.head.appendChild(probeStyle);
  document.body.appendChild(probeDiv);
  try {
    // Populate strictly via insertRule so probeStyle.textContent remains ""
    probeStyle.sheet.insertRule(`#${probeId} { background-color: rgb(252, 252, 252); color: rgb(15, 15, 15); }`, 0);
    await new Promise((r) => setTimeout(r, 180));
    const probeBg = parseCssColor(window.getComputedStyle(probeDiv).backgroundColor);
    if (relLuminance(probeBg) > 0.5) {
      addRegression(
        'H39_CSSOM_INSERTRULE_IGNORED',
        'ARCHITECTURE',
        'high',
        `Empty <style> populated via CSSStyleSheet.insertRule() stayed white (rgb(${probeBg.r},${probeBg.g},${probeBg.b}))—production Styled-Components/Emotion will fail`,
        null
      );
    }
  } catch (_) {
  } finally {
    probeDiv.remove();
    probeStyle.remove();
  }

  // --- Telemetry & Performance Assertions (#34, #35, #37, #40) ---
  const tel = window.__OLED_TELEMETRY__ || {};
  if ((tel.interleavedReadAfterWriteCount || 0) > 25) {
    addRegression(
      'G35_FORCED_SYNC_LAYOUT_THRASHING',
      'PERFORMANCE',
      'critical',
      `Detected ${tel.interleavedReadAfterWriteCount} interleaved getComputedStyle-after-style-write layout thrashing cycles`,
      null
    );
  }
  if ((tel.styleReadsDuringScroll || 0) > 15) {
    addRegression(
      'G36_STYLE_READS_DURING_SCROLL',
      'PERFORMANCE',
      'high',
      `Extension called getComputedStyle ${tel.styleReadsDuringScroll} times during scroll ticks, hurting 120Hz ProMotion smoothness`,
      null
    );
  }
  const severeLongTasks = (tel.longTasks || []).filter((t) => t.duration > 50);
  if (severeLongTasks.length > 3) {
    const worst = Math.max(...severeLongTasks.map((t) => t.duration));
    addRegression(
      'G34_MAIN_THREAD_LONGTASK_SPIKE',
      'PERFORMANCE',
      'high',
      `${severeLongTasks.length} main-thread LongTasks >50ms detected (worst=${Math.round(worst)}ms)`,
      null
    );
  }
  if ((tel.securityPolicyViolations || []).length > 0) {
    addRegression(
      'H40_CSP_VIOLATION_TRIGGERED',
      'ARCHITECTURE',
      'medium',
      `${tel.securityPolicyViolations.length} CSP violation(s) recorded (${tel.securityPolicyViolations[0].violatedDirective}): ${[...new Set(tel.securityPolicyViolations.map((v) => v.violatedDirective + ' ' + String(v.blockedURI).slice(0, 60) + ' @' + String(v.sourceFile).slice(-60)))].slice(0, 6).join(' | ')}`,
      null
    );
  }

  return {
    url: location.href,
    title: document.title,
    mainHeight: (document.querySelector('main, #app, #root, body') || document.documentElement).getBoundingClientRect()
      .height,
    metrics,
    telemetry: {
      styleReadsTotal: tel.styleReadsTotal || 0,
      styleReadsDuringScroll: tel.styleReadsDuringScroll || 0,
      interleavedReadAfterWriteCount: tel.interleavedReadAfterWriteCount || 0,
      longTaskCount: severeLongTasks.length,
      cspViolations: (tel.securityPolicyViolations || []).length
    },
    regressions
  };
}
