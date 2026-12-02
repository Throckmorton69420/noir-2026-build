# STATE — Noir 2026.2.4 patched build   (updated 2026-12-01, r15)

## Goal
Zero-lag, zero-pop-in OLED dark mode across macOS Extension.appex, Mac Extension.appex and the
unsigned iOS .ipa, never less legible than without Noir. Invariants: CLAUDE.md. History: CHANGELOG.md.

## r15 (2026-12-01) — architectural pass: Core CSSOM contract, image plates, ink-based mats, author scrims. Evidence: .build/r15/
- Verified: verify_all exit 0 (TP54/TN47/FP0/FN0, SpeculativeMats 0, 3-way SHA, codesign); test_webkit 128/128 (+6 r15
  gates; typing-p95 gate flaked once, 5/5 + final run pass); legibility full 0; captures `.build/r15/capfinal/` 0 regs on
  studentbeans/unidays/persol x2/airpods/stripe/aesop/squarespace, vision-pro 0 in 3/4 runs (hero-fade timing).
- Boundaries: bridge sends Core's own `noir-style-update` until `noir-helper-ready` (helper blocked -> CSS-in-JS rules
  never themed); `data-noir-plate` = author light backdrop of one image (pixel-free; readable pixels also need >= 4 %
  vanishing ink); mats only from vanishing ink (opaque L < .08) >= 0.40, no speculative/pre-load/tainted/context mats,
  cohorts fill only unknown siblings; author light scrim over light media kept + copy inked (dark/unreadable media: old
  alpha guarantee); raster DOM walk sees `<picture>`/display:contents imgs; hit stack ignored where text isn't painted.
- Open: (1) first full pass on heavy mutating pages is slow (persol: list grows 6.8k -> 8k, ~100 el/s for 15 s, done ~18 s;
  same with r14 bridge) -> mid-page copy over media gets its ink late; needs viewport-first ordering of the in-flight
  pass. (2) studentbeans WHITE search overlay not reproduced (dark in harness r14+r15, desktop + 390 px iPhone UA);
  real-Safari look needed. (3) unidays spinner: iOS-only state, covered by the animated-glyph rule, unverified live.
  (4) bridge fallback multiplies Core re-resolves on insertRule-heavy pages; onStylesUpdated backoff caps rescans —
  perf run not done this round.

## r14 (2026-12-01) — light-wash backdrops, Core Patch 18, clean sampler, cheaper hit model. Evidence: .build/r14/
- Verified: verify_all exit 0 (TP59/TN41/FP0/FN0, JSC C2, 3-way SHA, codesign); test_webkit 122/122; quick legibility 0;
  audit-round 57/57, frozen r13 bundle 55/57 (fails both behavioral r14/* gates); mutants 6/6 (`.build/r14/mutants.py`);
  rasterBehind incl. 1223 -> 952 ms (-22 %, paired profiled, 3 sites x 2 runs); slices/scroll p95 flat (perf_*.json);
  captures `.build/r14/capfinal/` 6/6 valid, 0 regs except squarespace "Blog" author fade (pre-existing).
- Engine: decorative edge-free light backdrop <img> under copy -> data-noir-timg="wash" (brightness .1; the existing
  isBlurredOrDimMedia reads it as dimmed media; the wash job re-runs ink revalidation); tainted shared sampler dropped on
  SecurityError (was: one cross-origin draw sent every later image on the page to the structural path); raster hit model:
  box containment before the dimming walk, ctx-scoped clip cache + hit-stack reuse, one ctx per rasterCoversText/recheck loop.
- Core Patch 18 (17 -> 18): __noirIsOwnPlateSvg in __noirIsProtectedSvg — plain fill= badges on their own white plate keep paint.
- Squarespace "Offer services" = site reveal timing (computed white / opacity 1 off and on; unrevealed in both at +650 ms).
- Open: real-Safari check of the squarespace wash (pixel path; harness can't read its CDN), stripe hero-card backing,
  Vision Pro delayed flip with Dim Images; squarespace decorative black AI dots nearly invisible on the dimmed band.

## r13 (bc59526) — own-plate badges, translucent screenshots, collapsed plates, glyphs over media. 119/119; pushed + on Drive.

## r12 (8e65299) / r11 — sRGB scrims, gradient swatches, dimmed-media ink, rails, dots, capture validity; sr-only
  controls, revealed pagination, mat frames, lost-write fix (details: CHANGELOG.md, .build/PLAN_R11.md).

### How P1 was attributed (reuse this, don't guess)
- `python3 .build/r9/mkprof2.py OUT.js` = dev bundle that wraps every enhance function + every rAF/timer/MO/IO/RO/
  listener callback, AND times every getComputedStyle/getBoundingClientRect/elementsFromPoint call (forced flushes),
  with stacks for flushes >= 5 ms. Run `NOIR_STANDALONE=OUT.js ./.build/test_webkit --perf LIST "$PWD"` and
  summarize with `python3 .build/r9/profsum2.py .build/perf_report.json` (part = pre/CORE/enh).
- Function wrapping inflates scroll numbers: final numbers come from un-instrumented dev bundles
  (`python3 .build/r9/mkdev.py <rev|WT> OUT.js`), r8 vs r9 paired, >= 2 runs each.
- Dev bundles now split every chunk slice: page-pending style+layout (taken first) vs engine time
  (`maxSliceMs` = engine, `maxSliceInclPendingMs`, `maxPendingStyleMs` in the --perf line).
- Core-only bundle (prepaint+Core, no enhance): `python3 .build/r9/mkcoreonly.py OUT.js`.

### Open (with evidence)
- yahoo.com scroll p95: Core alone (no enhance) already adds +94/+98 ms over no-Noir (2 runs); full r9 adds
  +54..+308 ms in the same noise (baseline itself 51-263 ms). Engine JS during the scroll ~80 ms / 3 s, max slice
  3-4 ms. Remaining cost = style recalc over Core's rewritten sheets on a page that mutates every frame
  (architectural: Core duplicates author rules). Needs Safari Web Inspector timelines, not harness runs.
- Nike/Yahoo load: page hydration leaves 50-250 ms of pending style that our first read pays (the browser
  would do the same recalc at the next frame). Not engine work; reported separately.
- Persol engine slice reads 4 ms (1 ms clock: 3.0-4.99 actual vs 2.8 budget). Shorter slices cost +25..40% total
  (per-slice cache resets) -> blocked unless read caches become pass-scoped (needs a staleness story for our writes).
- Mat frames for rows scrolled in by large jumps converge within ~2 s (700 ms capture shot misses them; 2000 ms
  converges, `.build/r11cap/final_slow/`). Faster path would be an IO on straddle candidates (not needed for scroll).
- r11 `src` write-supersession fix is evidenced by repeated loads (24/24), not by a deterministic mutant.
- Yahoo Core-only: 19 ms Core JS / 3.3 s scroll, 0 flushes, 0 idle Core mutations -> pure style-recalc cost of the
  page's own mutations over Core's sheets (architectural; needs Web Inspector timelines).
- harness pixel tool keeps the BEST contrast per text across viewports: it hid the AirPods hero defect on r8.

## Previous rounds (condensed; details in CHANGELOG.md)
- r8 (862cfe9): audit of Gemini r3-r7, 8 defects (stripe/startups hero, sprite buttons, watermark dimming,
  gradient-mask polarity, corner badges, raster ink vertical coverage, canvas recheck bounds, taint memo).
- Safari-report round 2 (0e608ce): WebGL FBO sampling, Apple localnav, knock-out logos, Shopify header
  (Core patch 15), React hydration (Core patch 16: managed styles outside <body>), Nike scroll thumbs.
- Deep crawl / sweep / OLED-audit rounds: QR "2fa" in hashes, slotted text, author-dark text over photos,
  meta-rewrite style invalidation (scroll p95 stripe 100->23 ms), @layer floor, SVG logo lifts.

## Known limits / harness fidelity
- Harness can't read cross-origin <img> pixels (Safari's extension world can) -> cross-origin images take the
  structural fallback there (now memoized per origin). stripe.com pixel flags over such images are harness-only.
- iOS: no simulator runs (user preference); iOS JS = macOS JS (SHA parity).
- Safari relaunch disables the unsigned extension until the user runs their script + password -> never relaunch
  without asking; batch real-Safari checks.
- performance.now() is 1 ms granular in WebKit: slice numbers are integers.

## Next
- Viewport-first ordering for the in-flight full pass (r15 open 1); perf run (r15 open 4).
- Real-Safari spot check of r15 (studentbeans search overlay + logo plates, unidays rows/spinner, persol, AirPods hero)
  and of r9-r11 (AirPods hero scrim + gallery dots, Aesop, Persol grid hearts/badges, stripe.com)
  when the user next has Safari open — one batched session.
- Yahoo: Web Inspector timeline of a scroll with Core only vs Core+enhance.

## Dead ends (don't repeat)
- r10: per-slice max-element predictive deadline (tick straddle halves slices, +25-40% total); 2x average-cost
  headroom (no effect); chunk deferral after Noir writes (pending distribution unchanged); Core JS throttling for
  Yahoo (profile shows no Core JS to throttle).
- Torture-suite 01_light_* flake = missing __noirTestSyncPostPaint in grade_torture_suite.js (fixed r10), not engine.
- Tweaking rasterBehind thresholds for the AirPods hero (3 rounds): the cause was Core flipping the author's LIGHT
  translucent scrim; fixed by the scrim alpha guarantee + authoritative in-view hit-test.
- Debounce/scheduling-constant tweaks for scroll cost: the cost was forced style/layout flushes (Core patch 2
  inline getComputedStyle, watermark rect reads, sheet toggles, sync image decode), found only by flush profiling.
- Hydration bisect for "slow loads": prepaint @layer <style> is NOT the cause; Core's in-body managed styles were.
- Observing body style/class; prepaint release inside WNHost.enable(); per-axis 256 clamp; syncVariantSwatchCohort
  in write loops; light-mat sync on every mutation; CORS re-fetch; transitionend re-audit.
- r14: inverting light washes (lifts their dark parts); mean-step / 2nd-difference smoothness tests (flag colour-stop
  creases, pass disc subjects) — use the spike-vs-neighbours edge test.
- r13: re-planning watched glyphs from class mutations (bodyObserver never observes class/style — use the glyph's own
  transitionrun); reading pseudo paint with our sheet off without the transition target (reads our own tag).
- Killing the Mac Extension process to reload scripts (Safari caches them until relaunch).
- Treating "Noir inactive right after Safari launch" as an engine bug (it's the unsigned-extension toggle).

## Key commands
- Build+verify: `python3 patch_noir_all.py && python3 verify_all.py`
- WebKit: `swiftc -O test_webkit.swift -o .build/test_webkit && ./.build/test_webkit "$PWD"`
  (`NOIR_GATES_ONLY=auditRound` = r8-r13 fixture gates, `svgLogo` = logo gates; `NOIR_STANDALONE=bundle.js` swaps the bundle for any mode)
- Capture: `NOIR_CAPTURE_OUT=DIR NOIR_LIVE_SETTLE_MS=7000 python3 tools/capture.py URL…` (INVALID_CAPTURE: HTTP>=400,
  auth/challenge redirect, error title/h1 — unit test `python3 tools/test_capture_validity.py`)
- Perf: `NOIR_STANDALONE=DEV.js ./.build/test_webkit --perf .build/r9/perf-sites.txt "$PWD"`
- Probe: `NOIR_PROBE_URL=… (or NOIR_PROBE_PAGE=fixture.html) ./.build/test_webkit --probe f.js black "$PWD"`
  (`NOIR_PROBE_OFF=1` = same page without Noir; `NOIR_PROBE_SNAP=prefix` = before/after PNGs)
