// playwright-oled-runner.mjs
// Master 42-Assertion OLED Dark Mode Benchmark & Safari (.ipa / .app) Bundle Parity Verifier

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { webkit, chromium } from 'playwright';

import { installPreNavigationProbes, runInPageOledAudit } from './injected-auditor.js';
import {
  decodePngBuffer,
  cropPng,
  analyzeViewportHistogramAndIslands,
  verifySelectionPixelDiff,
  verifyLogoCropVisibility,
  verifyQrCodeScannable
} from './pixel-analyzer.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ============================================================================
// FULL GAUNTLET URL LIST (Claude's List Fixed + Nightmare Dynamic/Layered Tier)
// ============================================================================
const TEST_URLS = [
  // Local deterministic 42-case torture page (Part 3)
  `file://${path.resolve(__dirname, 'oled-torture-test.html')}`,

  // Nightmare Tier: Shadow DOM, Portals, E-Commerce Swatches/Wordmarks, Math & Glass
  'https://shoelace.style',
  'https://reddit.com',
  'https://persol.com',
  'https://logitech.com',
  'https://stripe.com',
  'https://shadcn.com',
  'https://wikipedia.org',
  'https://katex.org',
  'https://js.org',
  'https://ikea.com',
  'https://reddit.com',

  // Original Baseline Sites
  'https://mozilla.org',
  'https://github.com',
  'https://ycombinator.com',
  'https://apple.com',
  'https://python.org',
  'https://bbc.com',
  'https://tailwindcss.com',
  'https://theverge.com',
  'https://web.dev'
];

// ============================================================================
// ASSERTION #42: iOS/iPadOS (.ipa) & macOS (.app) Bundle Parity Verifier
// ============================================================================
function verifyAppleBundlesParity(ipaPath, macAppPath) {
  const issues = [];
  if (!ipaPath && !macAppPath) {
    return { skipped: true, issues: ['Pass --ipa <path.ipa> --app <path.app> to verify binary bundle parity'] };
  }

  const hashTree = (dir) => {
    const map = new Map();
    if (!fs.existsSync(dir)) return map;
    const walk = (d) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(js|css|html|json)$/i.test(entry.name)) {
          const rel = path.relative(dir, full);
          const digest = crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
          map.set(rel, digest);
        }
      }
    };
    walk(dir);
    return map;
  };

  let tmpIpaDir = null;
  try {
    let iosResourcesDir = null;
    let macResourcesDir = null;

    if (ipaPath && fs.existsSync(ipaPath)) {
      tmpIpaDir = fs.mkdtempSync('/tmp/oled-ipa-audit-');
      execSync(`unzip -q "${ipaPath}" -d "${tmpIpaDir}"`);
      const appexMatch = execSync(`find "${tmpIpaDir}" -name "*.appex" -maxdepth 4`).toString().trim().split('\n')[0];
      if (appexMatch) iosResourcesDir = appexMatch;
      else issues.push('H42_IPA_MISSING_APPEX: No Safari Web Extension .appex found inside .ipa Payload');
    } else if (ipaPath) {
      issues.push(`H42_IPA_NOT_FOUND: ${ipaPath} does not exist`);
    }

    if (macAppPath && fs.existsSync(macAppPath)) {
      const appexMatch = execSync(`find "${macAppPath}" -name "*.appex" -maxdepth 4`).toString().trim().split('\n')[0];
      if (appexMatch) macResourcesDir = path.join(appexMatch, 'Contents', 'Resources');
      else issues.push('H42_MAC_APP_MISSING_APPEX: No .appex found inside macOS .app PlugIns');
    } else if (macAppPath) {
      issues.push(`H42_MAC_APP_NOT_FOUND: ${macAppPath} does not exist`);
    }

    if (iosResourcesDir && macResourcesDir) {
      const iosHashes = hashTree(iosResourcesDir);
      const macHashes = hashTree(macResourcesDir);

      for (const [file, hash] of macHashes.entries()) {
        if (!iosHashes.has(file)) {
          issues.push(`H42_PARITY_MISSING_IN_IOS: Web extension asset "${file}" exists in macOS .app but is missing from iOS .ipa`);
        } else if (iosHashes.get(file) !== hash) {
          issues.push(`H42_PARITY_HASH_MISMATCH: Asset "${file}" differs between iOS .ipa and macOS .app!`);
        }
      }

      // Check manifest.json required flags (#10, #1) and Transparent Image Mode UI (#23)
      const manifestPath = path.join(macResourcesDir, 'manifest.json');
      if (fs.existsSync(manifestPath)) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const csList = manifest.content_scripts || [];
        const hasDocStart = csList.some((c) => c.run_at === 'document_start');
        const hasAllFrames = csList.some((c) => c.all_frames === true);
        if (!hasDocStart) issues.push('H42_MANIFEST_NO_DOC_START: content_scripts missing "run_at": "document_start"');
        if (!hasAllFrames) issues.push('H42_MANIFEST_NO_ALL_FRAMES: content_scripts missing "all_frames": true');
      }
    }
  } catch (err) {
    issues.push(`H42_PARITY_CHECK_ERROR: ${err.message}`);
  } finally {
    if (tmpIpaDir) fs.rmSync(tmpIpaDir, { recursive: true, force: true });
  }

  return { skipped: false, issues };
}

// ============================================================================
// EXTENSION LOADER HELPER (WebKit Script/CSS Injection OR Chromium Extension)
// ============================================================================
async function attachExtensionToContext(context, extDir) {
  if (!extDir || !fs.existsSync(extDir)) return;
  const manifestPath = path.join(extDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) return;

  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  // Inject mock browser.storage.local bridge if running pure WebKit content scripts standalone
  await context.addInitScript(() => {
    if (!window.browser) {
      const store = JSON.parse(localStorage.getItem('__EXT_MOCK_STORAGE__') || '{"transparentImageMode":"smart-adapt"}');
      const listeners = [];
      window.browser = window.chrome = {
        storage: {
          local: {
            get: async (keys) => store,
            set: async (patch) => {
              const changes = {};
              for (const [k, v] of Object.entries(patch)) {
                changes[k] = { oldValue: store[k], newValue: v };
                store[k] = v;
              }
              localStorage.setItem('__EXT_MOCK_STORAGE__', JSON.stringify(store));
              listeners.forEach((fn) => fn(changes, 'local'));
            }
          },
          onChanged: { addListener: (fn) => listeners.push(fn) }
        },
        runtime: {
          getURL: (p) => p,
          sendMessage: async () => ({}),
          onMessage: { addListener: () => {} }
        }
      };
    }
  });

  for (const cs of manifest.content_scripts || []) {
    for (const cssRel of cs.css || []) {
      const cssCode = fs.readFileSync(path.join(extDir, cssRel), 'utf8');
      await context.addInitScript((code) => {
        const inject = () => {
          const s = document.createElement('style');
          s.setAttribute('data-oled-ext-injected', 'true');
          s.textContent = code;
          (document.head || document.documentElement).appendChild(s);
        };
        if (document.documentElement) inject();
        else document.addEventListener('DOMContentLoaded', inject, { once: true });
      }, cssCode);
    }
    for (const jsRel of cs.js || []) {
      const jsCode = fs.readFileSync(path.join(extDir, jsRel), 'utf8');
      await context.addInitScript({ content: jsCode });
    }
  }
}

// ============================================================================
// SINGLE-URL FULL 42-ASSERTION BENCHMARK
// ============================================================================
async function auditSingleUrl(browser, url, extDir) {
  const report = {
    url,
    status: 'PASS',
    loadOverheadMs: null,
    scrollDroppedFramePct: 0,
    typingMaxLatencyMs: 0,
    idleMutations5s: 0,
    oledBlackCoveragePct: 0,
    regressions: []
  };

  // 1. Measure Baseline FCP/DCL WITHOUT extension (#33)
  let baselineDcl = 0;
  if (!url.startsWith('file://')) {
    const baseCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
    const basePage = await baseCtx.newPage();
    try {
      const t0 = Date.now();
      await basePage.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
      baselineDcl = Date.now() - t0;
    } catch (_) {}
    await baseCtx.close();
  }

  // 2. Open Test Context WITH Safari WebKit Engine + Extension + Pre-Navigation Probes
  const dpr = 2;
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: dpr,
    colorScheme: 'light', // Force light OS preference so sites don't hide behind native dark mode!
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_2) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
  });

  await ctx.addInitScript(installPreNavigationProbes);
  await attachExtensionToContext(ctx, extDir);

  const page = await ctx.newPage();

  try {
    const tStart = Date.now();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const extDcl = Date.now() - tStart;
    await page.waitForTimeout(1200);

    if (baselineDcl > 0) {
      report.loadOverheadMs = extDcl - baselineDcl;
      if (report.loadOverheadMs > 180) {
        report.regressions.push({
          id: 'G33_PAGE_LOAD_SLOWDOWN',
          category: 'PERFORMANCE',
          severity: 'high',
          message: `Extension added +${report.loadOverheadMs}ms overhead to DOMContentLoaded (baseline=${baselineDcl}ms, ext=${extDcl}ms)`
        });
      }
    }

    // --- Assertion #2 & #36: Scroll Lazy Layers + Measure 120Hz/60Hz Frame Drops ---
    const scrollStats = await page.evaluate(async () => {
      const frameDeltas = [];
      let rafRunning = true;
      let last = performance.now();
      const loop = (now) => {
        frameDeltas.push(now - last);
        last = now;
        if (rafRunning) requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);

      const maxScroll = Math.min(document.documentElement.scrollHeight, 3600);
      for (let y = 0; y <= maxScroll; y += 600) {
        window.scrollTo({ top: y, behavior: 'instant' });
        await new Promise((r) => setTimeout(r, 180));
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 300));
      rafRunning = false;

      const dropped = frameDeltas.filter((d) => d > 24).length; // >24ms jank threshold
      return {
        totalFrames: frameDeltas.length,
        droppedPct: frameDeltas.length ? +((dropped / frameDeltas.length) * 100).toFixed(2) : 0
      };
    });
    report.scrollDroppedFramePct = scrollStats.droppedPct;
    if (scrollStats.droppedPct > 5.0) {
      report.regressions.push({
        id: 'G36_SCROLL_FRAME_DROPS',
        category: 'PERFORMANCE',
        severity: 'high',
        message: `${scrollStats.droppedPct}% jank frames (>24ms) recorded during page scroll`
      });
    }

    // --- Assertion #3: Trigger Dynamic Portals / Dropdowns / Popovers ---
    await page.evaluate(async () => {
      const trigger = document.querySelector('[aria-haspopup="true"], [aria-expanded="false"], summary');
      if (trigger && typeof trigger.click === 'function') {
        try {
          trigger.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
        } catch (_) {}
      }
    });
    await page.waitForTimeout(250);

    // --- Run In-Page Deep DOM / ShadowRoot / APCA / Adjacency Audit (Part 1) ---
    const domAudit = await page.evaluate(runInPageOledAudit);

    // --- Assertion #1: Hydration & Bot-Wall Gate (NEVER pass a blocked/empty shell!) ---
    const botWallRegex = /(just a moment|verify you are human|access denied|attention required|enable javascript and cookies)/i;
    if (
      !url.startsWith('file://') &&
      (domAudit.metrics.textElementsChecked < 35 || domAudit.mainHeight < 250 || botWallRegex.test(domAudit.title))
    ) {
      report.status = 'INVALID_CAPTURE';
      report.regressions.push({
        id: 'A1_BOT_WALL_OR_UNHYDRATED_SHELL',
        category: 'TEST_INTEGRITY',
        severity: 'critical',
        message: `Capture rejected: only ${domAudit.metrics.textElementsChecked} text elements (title="${domAudit.title}"). Do NOT count as 0 regressions!`
      });
      await ctx.close();
      return report;
    }

    report.regressions.push(...domAudit.regressions);

    // --- Assertions #5, #6, #22, #26: Full-Viewport Pixel Screenshot Analysis ---
    const fullShotBuf = await page.screenshot({ fullPage: false, type: 'png' });
    const fullPng = decodePngBuffer(fullShotBuf);

    // Gather media bounding boxes to mask out of UI canvas histogram
    const mediaBoxes = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('img, video, canvas, picture, [style*="background-image"]'))
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { x: r.x, y: r.y, w: r.width, h: r.height };
        })
        .filter((r) => r.w > 20 && r.h > 20);
    });

    const hist = analyzeViewportHistogramAndIslands(fullPng, mediaBoxes, dpr);
    report.oledBlackCoveragePct = +(hist.exactOledBlackRatio * 100).toFixed(1);

    if (hist.muddyGrayRatio > hist.exactOledBlackRatio && hist.muddyGrayRatio > 0.25) {
      report.regressions.push({
        id: 'B5_MUDDY_DARK_GRAY_NOT_TRUE_OLED',
        category: 'OLED_FIDELITY',
        severity: 'high',
        message: `Viewport is dominated by muddy dark gray (${(hist.muddyGrayRatio * 100).toFixed(1)}%) instead of True OLED #000000 (${report.oledBlackCoveragePct}%)`
      });
    }

    if (hist.lightIslands.length > 0) {
      report.regressions.push({
        id: 'B6_UNCONVERTED_WHITE_ISLANDS',
        category: 'OLED_FIDELITY',
        severity: 'high',
        message: `${hist.lightIslands.length} bright unconverted UI patch(es) (32x32px, Y>0.38) found at (${hist.lightIslands[0].x},${hist.lightIslands[0].y})`
      });
    }

    // --- Assertion #22: CORS-Immune Screenshot-Crop Wordmark / Dark Logo Check ---
    for (const logo of domAudit.metrics.candidateLogos.slice(0, 12)) {
      if (logo.rect.w < 12 || logo.rect.h < 10) continue;
      const liveCrop = cropPng(fullPng, logo.rect, dpr);
      let rawPng = null;
      if (logo.src && /\.png(\?|$)/i.test(logo.src) && logo.src.startsWith('http')) {
        try {
          const resp = await ctx.request.get(logo.src, { timeout: 4000 });
          if (resp.ok()) rawPng = decodePngBuffer(await resp.body());
        } catch (_) {}
      }
      const logoCheck = verifyLogoCropVisibility(rawPng, liveCrop);
      if (logoCheck.vanishedOnOled) {
        report.regressions.push({
          id: 'E22_TRANSPARENT_WORDMARK_VANISHED',
          category: 'GRAPHICS_ICONS',
          severity: 'critical',
          message: `Logo/wordmark vanished into #000000 (visiblePixels=${(logoCheck.liveVisiblePixelRatio * 100).toFixed(2)}%, alt="${logo.alt}", src="${logo.src.slice(0, 65)}")`
        });
      }
    }

    // --- Assertion #26: QR Code Camera Scannability Verification ---
    for (const qr of domAudit.metrics.candidateQrCodes) {
      const padRect = {
        x: Math.max(0, qr.x - 10),
        y: Math.max(0, qr.y - 10),
        w: qr.w + 20,
        h: qr.h + 20
      };
      const qrCrop = cropPng(fullPng, padRect, dpr);
      const qrRes = verifyQrCodeScannable(qrCrop);
      if (!qrRes.scannableByStandardCamera) {
        report.regressions.push({
          id: 'E26_QR_CODE_UNSCANNABLE',
          category: 'GRAPHICS_ICONS',
          severity: 'critical',
          message: `QR/2FA code at (${qr.x},${qr.y}) failed camera decode (likely inverted or missing #ffffff quiet zone)`
        });
      }
    }

    // --- Assertion #19: Physical Pixel-Diff ::selection Verification ---
    if (domAudit.metrics.selectionTargets.length > 0) {
      const target = domAudit.metrics.selectionTargets[0];
      await page.evaluate(() => window.getSelection().removeAllRanges());
      const unselPng = decodePngBuffer(await page.screenshot({ fullPage: false, type: 'png' }));
      const beforeCrop = cropPng(unselPng, target, dpr);

      await page.evaluate(({ x, y }) => {
        const el = document.elementFromPoint(x + 10, y + 10);
        if (el) {
          const range = document.createRange();
          range.selectNodeContents(el);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
        }
      }, target);
      await page.waitForTimeout(100);

      const selPng = decodePngBuffer(await page.screenshot({ fullPage: false, type: 'png' }));
      const afterCrop = cropPng(selPng, target, dpr);
      const selDiff = verifySelectionPixelDiff(beforeCrop, afterCrop);

      if (!selDiff.passed) {
        report.regressions.push({
          id: 'D19_SELECTION_PIXEL_DIFF_INVISIBLE',
          category: 'TYPOGRAPHY',
          severity: 'critical',
          message: `Selecting text produced near-zero visual pixel change (changedRatio=${selDiff.changedRatio}, maxΔRGB=${selDiff.maxChannelDelta})—black highlight bug!`
        });
      }
      await page.evaluate(() => window.getSelection().removeAllRanges());
    }

    // --- Assertion #32: Keyboard :focus-visible Ring Survival ---
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    const focusRingOk = await page.evaluate(() => {
      const active = document.activeElement;
      if (!active || active === document.body) return true;
      const cs = window.getComputedStyle(active);
      const ow = cs.outlineStyle !== 'none' ? parseFloat(cs.outlineWidth) || 0 : 0;
      return ow >= 1 || cs.boxShadow !== 'none';
    });
    if (!focusRingOk) {
      report.regressions.push({
        id: 'F32_FOCUS_VISIBLE_RING_MISSING',
        category: 'TYPOGRAPHY',
        severity: 'medium',
        message: 'Keyboard Tab focus on active element has neither outline nor box-shadow ring'
      });
    }

    // --- Assertion #34: Simulated Rapid Typing & Click Latency Budget ---
    const typingLatency = await page.evaluate(async () => {
      let input = document.querySelector('input[type="text"], input[type="search"], textarea');
      let tempCreated = false;
      if (!input) {
        input = document.createElement('input');
        input.type = 'text';
        input.style.cssText = 'position:fixed;top:4px;left:4px;z-index:99999;';
        document.body.appendChild(input);
        tempCreated = true;
      }
      input.focus();
      let maxKeyLatency = 0;
      for (let i = 0; i < 12; i++) {
        const t0 = performance.now();
        input.value += 'a';
        input.dispatchEvent(new InputEvent('input', { bubbles: true, data: 'a' }));
        await new Promise((r) => requestAnimationFrame(r));
        const dt = performance.now() - t0;
        if (dt > maxKeyLatency) maxKeyLatency = dt;
      }
      if (tempCreated) input.remove();
      return +maxKeyLatency.toFixed(1);
    });
    report.typingMaxLatencyMs = typingLatency;
    if (typingLatency > 45) {
      report.regressions.push({
        id: 'G34_INPUT_TYPING_LAG',
        category: 'PERFORMANCE',
        severity: 'critical',
        message: `Input keystroke-to-next-frame latency spiked to ${typingLatency}ms (budget <= 45ms)`
      });
    }

    // --- Assertion #23: Live Transparent-Image Display Mode Switching Check ---
    if (url.startsWith('file://') && domAudit.metrics.candidateLogos.length > 0) {
      const logoRect = domAudit.metrics.candidateLogos[0].rect;
      await page.evaluate(() => window.browser?.storage?.local?.set({ transparentImageMode: 'light-pill' }));
      await page.waitForTimeout(250);
      const pillShot = cropPng(decodePngBuffer(await page.screenshot({ type: 'png' })), logoRect, dpr);

      await page.evaluate(() => window.browser?.storage?.local?.set({ transparentImageMode: 'smart-adapt' }));
      await page.waitForTimeout(250);
      const adaptShot = cropPng(decodePngBuffer(await page.screenshot({ type: 'png' })), logoRect, dpr);

      const modeDiff = verifySelectionPixelDiff(pillShot, adaptShot);
      if (!modeDiff.passed) {
        report.regressions.push({
          id: 'E23_TRANSPARENT_IMAGE_MODE_SWITCH_NOOP',
          category: 'GRAPHICS_ICONS',
          severity: 'critical',
          message: "Switching transparentImageMode ('light-pill' -> 'smart-adapt') did not live-update transparent logos on page!"
        });
      }
    }

    // --- Assertion #37: 3-Second Idle MutationObserver Self-Trigger Loop Audit ---
    const idleMutations = await page.evaluate(async () => {
      const tel = window.__OLED_TELEMETRY__;
      if (!tel) return 0;
      tel.mutationBatchesAfterIdle = 0;
      tel.idleMonitoringActive = true;
      await new Promise((r) => setTimeout(r, 3000));
      tel.idleMonitoringActive = false;
      return tel.mutationBatchesAfterIdle;
    });
    report.idleMutations5s = idleMutations;
    if (idleMutations > 40) {
      report.regressions.push({
        id: 'G37_IDLE_MUTATION_LOOP',
        category: 'PERFORMANCE',
        severity: 'critical',
        message: `${idleMutations} DOM mutations fired while page was completely idle for 3s (observer self-triggering loop!)`
      });
    }

    // --- Assertion #41: @media print Exclusion Check ---
    await page.emulateMedia({ media: 'print' });
    const printBgLum = await page.evaluate(() => {
      const cs = window.getComputedStyle(document.body || document.documentElement);
      const m = cs.backgroundColor.match(/\d+/g);
      if (!m) return 1;
      return (+m[0] + +m[1] + +m[2]) / (3 * 255);
    });
    if (printBgLum < 0.1) {
      report.regressions.push({
        id: 'H41_PRINT_MEDIA_FORCED_BLACK',
        category: 'ARCHITECTURE',
        severity: 'medium',
        message: '@media print still forces #000000 black background (will ruin PDF export / printing in Safari)'
      });
    }
    await page.emulateMedia({ media: 'screen' });

    if (report.regressions.length > 0) report.status = 'FAIL';
  } catch (err) {
    report.status = 'ERROR';
    report.regressions.push({
      id: 'RUNNER_NAVIGATION_ERROR',
      category: 'TEST_INTEGRITY',
      severity: 'critical',
      message: err.message
    });
  } finally {
    await ctx.close();
  }

  return report;
}

// ============================================================================
// CLI ENTRYPOINT
// ============================================================================
async function main() {
  const args = process.argv.slice(2);
  const getArg = (flag) => {
    const idx = args.indexOf(flag);
    return idx !== -1 && args[idx + 1] ? args[idx + 1] : null;
  };

  const extDir = getArg('--ext'); // Path to unpacked Safari Web Extension Resources folder
  const ipaPath = getArg('--ipa');
  const macAppPath = getArg('--app');
  const engineName = getArg('--engine') || 'webkit'; // Defaults to Safari WebKit!
  const localOnly = args.includes('--local-only');
  const parityOnly = args.includes('--parity-only');

  console.log('====================================================================');
  console.log(' OLED DARK MODE 42-ASSERTION BENCHMARK (WebKit / Safari Engine)');
  console.log('====================================================================');

  const parity = verifyAppleBundlesParity(ipaPath, macAppPath);
  if (!parity.skipped) {
    console.log(`\n[Bundle Parity (.ipa vs .app)] -> ${parity.issues.length === 0 ? 'PASS' : 'FAIL'}`);
    parity.issues.forEach((i) => console.log(`  ❌ ${i}`));
  }
  if (parityOnly) process.exit(parity.issues.length > 0 ? 1 : 0);

  const browserType = engineName === 'chromium' ? chromium : webkit;
  const browser = await browserType.launch({ headless: true });

  const urlsToRun = localOnly ? [TEST_URLS[0]] : TEST_URLS;
  const allResults = [];
  let totalRegressions = 0;
  let invalidCaptures = 0;

  for (const url of urlsToRun) {
    const res = await auditSingleUrl(browser, url, extDir);
    allResults.push(res);
    if (res.status === 'INVALID_CAPTURE') invalidCaptures++;
    totalRegressions += res.regressions.length;

    const badge = res.status === 'PASS' ? '✅ PASS' : res.status === 'INVALID_CAPTURE' ? '⚠️ INVALID_CAPTURE' : '❌ FAIL';
    console.log(
      `\n${badge} ${url}\n   OLED #000: ${res.oledBlackCoveragePct}% | LoadΔ: ${res.loadOverheadMs ?? 'N/A'}ms | KeyLag: ${res.typingMaxLatencyMs}ms | ScrollDrop: ${res.scrollDroppedFramePct}% | Regressions: ${res.regressions.length}`
    );
    for (const reg of res.regressions.slice(0, 8)) {
      console.log(`   - [${reg.severity.toUpperCase()}] ${reg.id}: ${reg.message}`);
    }
    if (res.regressions.length > 8) {
      console.log(`   ... and ${res.regressions.length - 8} more regressions (see oled-audit-report.json)`);
    }
  }

  await browser.close();

  const outPath = path.resolve(__dirname, 'oled-audit-report.json');
  fs.writeFileSync(outPath, JSON.stringify({ timestamp: new Date().toISOString(), parity, results: allResults }, null, 2));
  console.log(`\nFull JSON report written to: ${outPath}`);

  if (totalRegressions > 0 || invalidCaptures > 0 || parity.issues.length > 0) {
    process.exit(1);
  }
}

main();
