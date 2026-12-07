# STATE — Noir 2026.2.4 patched build   (updated 2026-12-07, r16)

## Goal
Zero-lag, zero-pop-in OLED dark mode across macOS Extension.appex, Mac Extension.appex and the unsigned iOS .ipa,
never less legible than without Noir. Invariants: CLAUDE.md. History: CHANGELOG.md.

## r16 (2026-12-07) — v4 engine. Evidence: .build/r16/ (captures cap_v4/ vs cap_r15/, logs cap_all.log)
- noir-enhance.js = v4 (~2.7k lines, 7 attrs in DATA_ATTRS). Core owns every colour; enhance models: text floor,
  transparent images (pixel evidence → invert / author plate; glass `drift` → plate), text over media (scroll-idle
  re-judge, composed/slot-aware layer chain, stale-pair release, own-box overlap guard), surfaces (dark themes only +
  swatches), Model 6 ink (`data-noir-ink`), Model 7 CSS glyph images, washes, gradient swatches.
- Core: 21 patches. Patch 19 exports --noir-o-bg/-fg/-bi/-bd (bi/bd/bg registered non-inheriting by enhance).
- authorFg: empty --noir-o-fg = author `color: var(--x)` invalid at computed time → inherit nearest ancestor's
  (Bootstrap `--bs-heading-color: inherit`; patagonia hero headline was inked black).
- Copy under an inverting ancestor filter (Core site rules, e.g. apple.com .rf-ccard-content-info) is Core's: floor and
  media model skip it (`invertedAncestor`). Plate changes re-queue the image's copy scan.
- Verified (final build): test_webkit 134/134, JSC 6/6, verify_all exit 0, legibility full: see CHANGELOG r16.
  Captures: 35 sites paired; after fixes rei/etsy/patagonia/khan/duolingo/warbyparker 0, apple shop 6 (r15 12).

## Key commands (r16)
- Bundles: `python3 tools/bench/devbuild.py [--no-core]` → .build/dev.js (forensics) + .build/rel.js; r15 baseline
  .build/r16/standalone.r15.js.
- Partial gates: `NOIR_STANDALONE=.build/rel.js NOIR_GATES_ONLY=auditRound,generalProbe,bgCutouts,closedShadow
  ./.build/test_webkit "$PWD"` → .build/webkit_partial.json.
- Probe a live page in the noir world (dev bundle exposes window.__noirDevHooks verdict/layer/surface and
  el.__noirOverMedia forensics): `NOIR_STANDALONE=.build/dev.js NOIR_PROBE_URL=https://… NOIR_PROBE_SETTLE_MS=5000
  ./.build/test_webkit --probe SCRIPT.js black "$PWD"` (examples .build/r16/p_*.js).
- Paired captures: `.build/r16/capall.sh` (v4 vs r15 per site over tools/bench/diverse.txt, alarm 240 s).

## Open (with evidence)
- Capture hangs (harness/site, both bundles): bbc, guardian, ars, npr. zara (0-px main) / uniqlo (403) / apple shop
  (0-px main heuristic) invalid-flagged. Harness can't read cross-origin img pixels → full-card art gets author plates.
- Pre-existing in r15 too: target "Ask Target", atlassian "Flexible project management" (author 1.62:1), shopify
  dimmed back-cards of a decorative carousel, carousel/cookie timing flags (hubspot, warbyparker).
- r15 opens still open: viewport-first ordering of the first full pass on heavy mutating pages (persol); bridge
  fallback re-resolve cost on insertRule-heavy pages (perf run not done this round).
- Real-Safari spot check (one batched session when the user has Safari open): studentbeans search overlay, unidays
  spinner (iOS), persol, AirPods hero, etsy price pills, rei category grid, patagonia hero.

## Next
- Perf run (`--perf urls-perf.txt`) on v4 vs r15 for scroll p95 / slices (settle bench done: v4 ≈ Core-only + 0.1–1.5 s).
- Real-Safari batched check (above).

## How P1 perf was attributed (reuse, don't guess)
- `python3 .build/r9/mkprof2.py OUT.js` = profiling dev bundle (wraps enhance fns + callbacks, times forced flushes);
  `NOIR_STANDALONE=OUT.js ./.build/test_webkit --perf LIST "$PWD"`; `python3 .build/r9/profsum2.py .build/perf_report.json`.
- Function wrapping inflates scroll numbers: final numbers from un-instrumented bundles, paired, ≥2 runs.
- Core-only bundle: `python3 .build/r9/mkcoreonly.py OUT.js`.

## Known limits / harness fidelity
- Harness can't read cross-origin <img> pixels (Safari's extension world can) → structural fallback there.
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
