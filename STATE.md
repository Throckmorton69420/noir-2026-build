# STATE — Noir 2026.2.4 patched build   (updated 2026-12-01, r13)

## Goal
Zero-lag, zero-pop-in OLED dark mode across macOS Extension.appex, Mac Extension.appex and the
unsigned iOS .ipa, never less legible than without Noir. Invariants: CLAUDE.md. History: CHANGELOG.md.

## r13 (2026-12-01) — Core-vs-Enhance ownership II. Evidence: .build/r13/ (probes/, gates_*.log, mutants.log, perf_table.md, capfinal2/)
- Verified: verify_all exit 0 (TP59/TN41/FP0/FN0, 3-way SHA, codesign); test_webkit 119/119; quick legibility 0 regressions;
  audit-round 54/54, frozen r12 bundle 47/54 (fails all 7 r13/* gates); mutants 15/18 + 2/2 pair mutants (`.build/r13/mutants.py`;
  survivors are redundant defences, each pair killed); perf flat (`.build/r13/perf_table.md`); captures `.build/r13/capfinal2/`.
- Engine: SVG badge on its own light plate keeps its ink; translucent-light screenshots -> data-noir-timg="backing";
  collapsed link pills / translucent icon plates -> elevated surface; masked glyphs over raster media pinned to author
  paint ("au"); labelled-control glyphs/borders follow the label (fg / data-noir-edge-fg) + bounded watch re-planned on
  the glyph's own transitionrun; Core-paint memo refresh reads a transitioning glyph's TARGET (was: start = our own tag -> aesop arrow
  lost fg); knockout text lift contrast(1/3) brightness(1.5) (never darkens); cross-origin chrome
  sprite logo -> mono-dark via author read; sprite pseudo glyphs -> "lift". Harness serves noir-ext://fixtures/ (CORS-less).
- Pushed bc59526 to origin main. Uploaded (user-authorized) 2026-12-01 to My Drive root via Drive for desktop:
  `Noir-2026.2.4-Fixed-macOS-2026-12-01-bc59526.zip` (91947a8b…947e, 12731524 B),
  `Noir-2026.2.4-Fixed-iOS-2026-12-01-bc59526.ipa` (f8c2ca4f…9930, 15512925 B); SHA-256 matched locally, byte sizes matched in Drive. Older builds untouched.
- Open (logged, not fixed): Core flips fills of plain `fill=` SVG plate badges (only var() fills survive; Core-side);
  rasterBehind 133-174 ms per load incl. is the remaining total-time hot spot; stripe hero-card backing is pixel-path
  only (harness reads cross-origin art structurally — confirm in Safari); Squarespace white AI band + JS-timed progressive tab fade (r12 flags it too); live-Safari check of
  Vision Pro delayed flip (needs Dim Images); persol mat frames need ~2 s after jumps (r11 limit).

## r12 (2026-12-01, 8e65299) — sRGB scrims, gradient swatches, dimmed-media ink, rails, dots, capture validity
- verify_all 0, test_webkit 112/112, mutants 16/16, captures 7/7 valid. Builds uploaded to Drive (user-authorized),
  `…-2026-12-01-8e65299.zip/.ipa`. Git: private repo github.com/Throckmorton69420/noir-2026-build.

## r11 (2026-11-30) — sr-only controls, revealed pagination, mat frames, lost-write fix. Evidence: .build/PLAN_R11.md
- Verified: verify_all exit 0 (TP59/TN41/FP0/FN0, 3-way SHA, codesign); test_webkit 106/106 (zero flakes, polls
  replace fixed settles); quick legibility 0 regressions; r10 bundle fails all 6 r11/* gates; mutants 18/18 killed
  (`.build/r11/mutants.py`); captures `.build/r11cap/final/` AirPods 0, Aesop 0, Persol 0, Stripe 1 (pre-existing).
- Engine: glyph Core-paint memo (state-keyed, broker `enhanceOnly` refresh) -> no latch, no ping-pong;
  releaseMatGlyphs on mat exit; hidden-label small controls; self dots + bars + group propagation; unrevealed set
  (scale(0) before reveal) drained per repair/scroll/follow-up chain; mat frames (data-noir-timg-frame) for controls
  straddling a cutout mat inside an author-light shell; withNoirSheetsOff now disables var-override sheet;
  superseded writes re-dirty their planner (`src`) -> switch thumb 24/24.
- Perf r10 -> r11 (2 runs, `.build/r11/perfsum.py`): engine max within +1 ms; nike/persol p95 flat; yahoo totals
  swing 334-604 ms between loads (bisect: not attributable), idle Noir mutations 43/60 -> 1/7.
- r10 (condensed): planSmallControlMarks (masked glyph ink + dot groups), split perf instrumentation (.build/r10/mkdev.py).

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
- Real-Safari spot check of r9-r11 (AirPods hero scrim + gallery dots, Aesop, Persol grid hearts/badges, stripe.com)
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
