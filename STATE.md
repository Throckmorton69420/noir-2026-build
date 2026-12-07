# STATE — Noir 2026.2.4 patched build   (updated 2026-12-07, r17)

## Goal
Zero-lag, zero-pop-in OLED dark mode across macOS Extension.appex, Mac Extension.appex and the unsigned iOS .ipa,
never less legible than without Noir. Invariants: CLAUDE.md. History: CHANGELOG.md.

## r17 (2026-12-07) — real pixel path. Evidence: .build/r17/ (cap_dev3 vs cap_r16b, partial*.json, vpbench*.log)
- Harness grades Safari's extension world: captures default NOIR_PIXELS=extension (cross-origin <img> readable);
  `tainted` grades the structural fallback. Image-ink metric = masked 1/99-pct contrast inside each image.
- Engine: one sampler (samplePlaced); copyOver (media under copy = its backdrop; SVG shapes kept dark `flip`);
  CSS-background media sampled; over-media floor = min(AA, author contrast). Order: clearly-better author pairing,
  then Core if it meets the floor, then adapt only on media Noir changed. Unknown pixels use the author's pairing
  (canvas: Core). `uninvert` drops a foreign negative that hides recoloured SVG ink. Viewport-first first pass.
- Core: 22 patches. Patch 22 = append-only CSS-in-JS sheets themed incrementally (cssom-heavy long frames 48 → 0).
- Gates added: pixels/media-copy-{extension,tainted}-{black/smart,gray/studio-gray}, perf/cssom-append-bursts-…,
  cssom/appended-css-in-js-rules-themed; verify_all prepaint↔enhance timg parity.
- Verified: test_webkit 144/144, legibility full 15 fixtures × 42 combos 0 regressions, JSC 6/6, verify_all 0.
  Live (extension path, 9 targeted sites): r16 17 text / 9 img → r17 10 / 5 (rest inspected: video / carousel timing).
  Perf (paired, repeated): no consistent r17↔r16 difference; yahoo still architectural (+0.2–0.5 s p95, noisy).

## Key commands (r17)
- Bundles: `python3 tools/bench/devbuild.py [--no-core]` → .build/dev.js (forensics) + .build/rel.js; r15 baseline
  .build/r16/standalone.r15.js.
- Partial gates: `NOIR_STANDALONE=.build/rel.js NOIR_GATES_ONLY=auditRound,generalProbe,bgCutouts,closedShadow
  ./.build/test_webkit "$PWD"` → .build/webkit_partial.json.
- Probe a live page in the noir world (dev bundle exposes window.__noirDevHooks verdict/layer/surface and
  el.__noirOverMedia forensics): `NOIR_STANDALONE=.build/dev.js NOIR_PROBE_URL=https://… NOIR_PROBE_SETTLE_MS=5000
  ./.build/test_webkit --probe SCRIPT.js black "$PWD"` (examples .build/r16/p_*.js).
- Paired captures: `python3 tools/bench/capsweep.py LIST OUTDIR --bundle .build/rel.js --workers 3` (kills hung
  sites by process group). Crops: `tools/bench/crop.py CAPDIR SHOT X Y W H OUT --pad 40`; element at a point:
  `tools/bench/whatis.py` (`--sel CSS`). r16 baseline bundle: .build/r17/standalone.r16.js.
- First-pass lag: `.build/r17/vpbench.sh` (settle recorder: lagP50/P95, vpSettleMs, dcl/enhStyle/firstEnh).

## Open (with evidence)
- Capture hangs (harness/site, both bundles): bbc, guardian, ars, npr; zara / uniqlo / apple shop invalid-flagged.
- tailwindcss.com native-dark site re-darkened by upstream Core after mount (detection at document_start, no body;
  Core never disables once mounted) → swatches flattened. Needs a post-mount native-dark re-check in Core.
- target "Ask Target" stacked animated label (~3.1:1); shopify decorative carousel back-cards (pre-existing).
- persol first-pass lag is page jank (35 long frames without Noir); enhance gets ~11 slices/s there.
- Real-Safari batched check (when the user has Safari open): studentbeans search overlay, unidays spinner (iOS),
  atlassian, persol, rei logo, etsy price pills.

## Next
- Post-mount native-dark detection (tailwind) as a Core patch, gated on a fixture.
- Real-Safari batched check (above).

## How P1 perf was attributed (reuse, don't guess)
- `python3 .build/r9/mkprof2.py OUT.js` = profiling dev bundle (wraps enhance fns + callbacks, times forced flushes);
  `NOIR_STANDALONE=OUT.js ./.build/test_webkit --perf LIST "$PWD"`; `python3 .build/r9/profsum2.py .build/perf_report.json`.
- Function wrapping inflates scroll numbers: final numbers from un-instrumented bundles, paired, ≥2 runs.
- Core-only bundle: `python3 .build/r9/mkcoreonly.py OUT.js`.

## Known limits / harness fidelity
- Gates run the tainted path unless NOIR_PIXELS=extension; captures default to extension (Safari parity).
- performance.now() is 1 ms granular in WebKit: slice numbers are integers.
- iOS: no simulator runs (user preference); iOS JS = macOS JS (SHA parity).
- Safari relaunch disables the unsigned extension until the user runs their script + password → never relaunch.
- Yahoo scroll cost = style recalc of the page's own per-frame mutations over Core's sheets (architectural; needs
  Web Inspector timelines). Persol slices read 4 ms at 1 ms clock granularity (budget 2.8).

## Dead ends (don't repeat)
- r10: per-slice predictive deadline, 2× headroom, chunk deferral after writes, Core JS throttling for Yahoo.
- r15-style per-symptom attributes / context guesses (75 attrs): replaced by v4 models; don't reintroduce site
  heuristics — fix the model (pixel evidence, author originals via Patch 19, composed layer chain).
- Grid fallback over hit-test stacks: pseudo boxes (stretched-link ::after) make text "hit" where its text box isn't;
  always require the copy's own box to overlap the media.
