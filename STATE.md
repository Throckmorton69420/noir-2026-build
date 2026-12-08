# STATE — Noir 2026.2.4 patched build   (updated 2026-12-08, r18)

## Goal
Zero-lag, zero-pop-in OLED dark mode across macOS Extension.appex, Mac Extension.appex and the unsigned iOS .ipa,
never less legible than without Noir. Invariants: CLAUDE.md. History: CHANGELOG.md.

## r18 (2026-12-08) — live sweep clean. Evidence: .build/r18/ (cap_full*, gates_full.log, tri_sheet.png)
- Harness stalls were never the sites: the ad-hoc-signed test_webkit triggered a macOS "WebCrypto Master Key"
  keychain prompt per rebuild. NavWaiter now supplies the key; NavWaiter.wait is cancellation-aware (watchdog works).
- Core: 24 patches. P23 native dark measured after mount; P24 single-alias variants without var() fallback.
- Engine: scheduler starvation (MessageChannel + rAF fallback, in-frame catch-up ≤20 % of the page's frame), cascade
  truth (lost colour writes dropped/latched), composed parentOf (assignedSlot), failed url() is not media,
  inherited base follows parent, glyph-capped lifts, negativeLosesCopy (uninvert), solid-gradient fills, external-sprite ink.
- Verified: test_webkit 147/147, legibility full 15×42 0 regressions, JSC 6/6, verify_all 0. Live 39 sites:
  38 valid, 0 hangs, last sweep 7 text / 2 img flags, all inspected as rotating/animating content. Perf = r17.

## Key commands
- Bundles: `python3 tools/bench/devbuild.py [--no-core]` → .build/dev.js (forensics) + .build/rel.js.
  Baselines: .build/r18/standalone.r17.js (r17), .build/r17/standalone.r16.js.
- Partial gates: `NOIR_STANDALONE=.build/rel.js NOIR_GATES_ONLY=pixelGates,gemini,nativeDark ./.build/test_webkit "$PWD"`
  (sections: bgCutouts svgLogos generalProbe pixelGates nativeDark auditRound gemini lifecycle).
- Probe a live page in the noir world: `NOIR_STANDALONE=.build/dev.js NOIR_PROBE_URL=… NOIR_PROBE_SETTLE_MS=5000
  ./.build/test_webkit --probe SCRIPT.js black "$PWD"`. Guard scripts with
  `if (!(window.__noirCoreLifecycle||window.__noirDevHooks)) return …` (probe runs in both worlds) and return an object.
- Element at a point: `tools/bench/whatis.py URL PAGE_Y X [--sel CSS]` (dev bundle; layer model + records).
- Paired captures: `python3 tools/bench/capsweep.py LIST OUTDIR --bundle .build/rel.js --workers 3 --timeout 280`;
  list of record: .build/r18/sweep.txt (39 sites). Crops: `tools/bench/crop.py CAPDIR SHOT X Y W H OUT --pad 40`.
- capture.py takes URLs only (no --out flag: extra args are read as URLs).
- First-pass lag: `.build/r17/vpbench.sh`. Root-variable restyle cost: `.build/r18/p_ab2.js` (paired median).

## Open (with evidence)
- None known from the 39-site sweep (remaining flags inspected: personalised/rotating content between runs).
- Real Safari after relaunch not driven by Claude (computer-use grants Safari read-only): user checks once.
- 16×16 colour-swatch <img> on apple shop get hue-preserving invert (design choice, not a legibility loss).

## How P1 perf was attributed (reuse, don't guess)
- `python3 .build/r9/mkprof2.py OUT.js` = profiling dev bundle; `NOIR_STANDALONE=OUT.js ./.build/test_webkit --perf
  LIST "$PWD"`; `python3 .build/r9/profsum2.py .build/perf_report.json`. Final numbers from un-instrumented bundles,
  paired, ≥2 runs. Core-only bundle: `python3 .build/r9/mkcoreonly.py OUT.js`.

## Known limits / harness fidelity
- Gates run the tainted path unless NOIR_PIXELS=extension; captures default to extension (Safari parity).
- performance.now() is 1 ms granular in WebKit: slice numbers are integers.
- iOS: no simulator runs (user preference); iOS JS = macOS JS (SHA parity).
- Safari relaunch disables the unsigned extension until the user's script + password: relaunch only when needed,
  batched, with a push notification first.
- A silent capture "hang": sample the process (`sample PID 3`) before blaming the engine — main thread idle in the run
  loop = waiting on a dialog or a callback.
- Yahoo scroll cost = style recalc of the page's own per-frame mutations over Core's sheets (architectural).

## Dead ends (don't repeat)
- r10: per-slice predictive deadline, 2× headroom, chunk deferral after writes, Core JS throttling for Yahoo.
- r15-style per-symptom attributes / context guesses: fix the model (pixel evidence, author originals, layer chain).
- Grid fallback over hit-test stacks: pseudo boxes make text "hit" where its text box isn't.
- r18: MessageChannel alone for catch-up (a page's task backlog starves messages too: needs the rAF fallback).
- r18: Patch 24 anchored to whole-value aliases only (left 45 embedded aliases; generalised to one embedded ref).
