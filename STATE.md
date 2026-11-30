# STATE — Noir 2026.2.4 patched build   (updated 2026-11-30, r9)

## Goal
Zero-lag, zero-pop-in OLED dark mode across macOS Extension.appex, Mac Extension.appex and the
unsigned iOS .ipa, never less legible than without Noir. Invariants: CLAUDE.md. History: CHANGELOG.md.

## r9 (2026-11-30) — real-page frame budget + 3 visual items. Plan/evidence: .build/PLAN_R9.md
- Verified: verify_all exit 0 (TP59/TN41/FP0/FN0, 3-way SHA); test_webkit 97/97; quick legibility 0 regressions;
  captures `.build/r9cap/final3/` AirPods 0, Aesop 0, Persol 0, Stripe 1 (pre-existing `.env`).
- P1: engine max slice 3-4 ms on persol/nike/yahoo (r8 11-33 ms); Nike scroll p95 delta +21/+13 -> +1/-1 ms.
- V1 AirPods hero: light-scrim alpha guarantee (Core flipped the author's white scrim). V2 Aesop: badge rule, card-3
  mat/cohort, footer icons, masked chevrons. V3 Stripe: targets no longer on the live page.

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
- aesop.com: inactive carousel dot (button ::before darkened onto black) and back-to-top arrow still faint.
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
- Real-Safari spot check of r9 (AirPods hero scrim, Aesop carousel/footer, Persol grid, stripe.com) when the user
  next has Safari open — one batched session.
- Yahoo: Web Inspector timeline of a scroll with Core only vs Core+enhance.

## Dead ends (don't repeat)
- Tweaking rasterBehind thresholds for the AirPods hero (3 rounds): the cause was Core flipping the author's LIGHT
  translucent scrim; fixed by the scrim alpha guarantee + authoritative in-view hit-test.
- Debounce/scheduling-constant tweaks for scroll cost: the cost was forced style/layout flushes (Core patch 2
  inline getComputedStyle, watermark rect reads, sheet toggles, sync image decode), found only by flush profiling.
- Hydration bisect for "slow loads": prepaint @layer <style> is NOT the cause; Core's in-body managed styles were.
- Observing body style/class; prepaint release inside WNHost.enable(); per-axis 256 clamp; syncVariantSwatchCohort
  in write loops; light-mat sync on every mutation; CORS re-fetch; transitionend re-audit.
- Killing the Mac Extension process to reload scripts (Safari caches them until relaunch).
- Treating "Noir inactive right after Safari launch" as an engine bug (it's the unsigned-extension toggle).

## Key commands
- Build+verify: `python3 patch_noir_all.py && python3 verify_all.py`
- WebKit: `swiftc -O test_webkit.swift -o .build/test_webkit && ./.build/test_webkit "$PWD"`
  (`NOIR_GATES_ONLY=auditRound` = r8/r9 fixture gates only; `NOIR_STANDALONE=bundle.js` swaps the bundle for any mode)
- Capture: `NOIR_CAPTURE_OUT=DIR NOIR_LIVE_SETTLE_MS=7000 python3 tools/capture.py URL…`
- Perf: `NOIR_STANDALONE=DEV.js ./.build/test_webkit --perf .build/r9/perf-sites.txt "$PWD"`
- Probe: `NOIR_PROBE_URL=… (or NOIR_PROBE_PAGE=fixture.html) ./.build/test_webkit --probe f.js black "$PWD"`
  (`NOIR_PROBE_OFF=1` = same page without Noir; `NOIR_PROBE_SNAP=prefix` = before/after PNGs)
