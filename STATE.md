# STATE — Noir 2026.2.4 patched build   (updated 2026-11-27, final)

## Goal
Zero-lag, zero-pop-in OLED dark mode across macOS Extension.appex, Mac Extension.appex and the
unsigned iOS .ipa, with one owner pipeline (Core Noir + prepaint/bridge/enhance). Invariants: CLAUDE.md.

## Verified (command → result)  — final run 2026-11-27 14:16
- `python3 patch_noir_all.py && python3 verify_all.py` → exit 0: 7/7 JSC syntax; Tier-1 16 sections
  (incl. lifecycle, write re-queue, hidden reveal, mask ink, Dark-theme AA boost, onSubContainer,
  srcset swap); Tier-1b bridge + Core QR guard; Tier-2 TP=59 TN=41 FP=0 FN=0, CutoutPopInFrames=0,
  maxSliceMs 1.13 ms; Core patch contracts 4c/8/9/10/11/12; 3-way SHA-256 parity; archives; codesign.
- `./.build/test_webkit "$PWD"` (real WebKit) → exit 0, 26/26 gates: Black/Dark/Gray 11/11 grader +
  3x stability each, offscreen-iframe repaired without scroll, lifecycle 14/14, popup round-trip,
  Sepia sanity. Control (no Noir) 2/11. Baseline before fixes: Black 8/11, Dark 7/11, Gray 10/11, 16/20 gates.
- New regression tests were mutation-checked (each fix reverted → its test fails).
- Rollback backup: `../backups/Patched-Noir.app.bak` (signature verified).

## In progress / next  (updated 2026-11-27 evening)
- Committed: legibility floor (all themes), bg-image cutout modes, Increase Contrast AAA, Core Patch 14
  (onStyleDidComplete -> re-audit), raster layers transparent to the floor, invisible/stagger text judged as
  revealed, script-filled text re-audited (childList text + characterData), canvas-bg fallback, full-depth walk.
- Verified after LAST edit: verify_all.py exit 0 (TP=59 TN=41, maxSlice 0.49 ms, parity, codesign).
- NOT re-run after the last 4 fixes: test_webkit default run (48/48 before), full 42-combo matrix (0 before),
  live report (Black/Dark 0 on 8 sites; Sepia: GitHub/Python 0, Apple 74→6 → last fix targets those 6;
  final Apple check was a network failure, 0 elements loaded). Next: rerun those three, then commit STATE.
- Real Safari (macOS/iOS) spot-check not done. No Drive upload of this build (ask first).

## Known limits (not defects)
- Sepia is a light theme: dark-mode grader thresholds don't apply (gated separately).
- Harness page uses http:// origin: WebKit blocks custom-scheme scripts on https pages as mixed
  content, whereas Safari exempts its extension scheme (needed for Noir's own dist/noirhelper.js).

## Dead ends (don't repeat) — see also CLAUDE.md / prompt history
- Observing body style/class; prepaint release inside WNHost.enable(); per-axis 256 canvas clamp;
  syncVariantSwatchCohort in write loops; light-mat sync on every mutation; CORS re-fetch.
- Assuming flaky WebKit failures are harness noise: every one traced to a real race
  (dropped write flush, innerHTML wiping closed-root sheet, rAF suspended in offscreen iframes).

## Key commands / debug aids
- Build+verify: `python3 patch_noir_all.py && python3 verify_all.py`
- WebKit: `mkdir -p .build && swiftc -O test_webkit.swift -o .build/test_webkit && ./.build/test_webkit "$PWD"`
  → report `.build/webkit_scorecard.json`; failing grader runs print a `diag:` line.
- Probe: `./.build/test_webkit --probe file.js [theme] "$PWD"` (body returns a JSON string);
  env `NOIR_PROBE_REPEAT=N`, `NOIR_TRACE_JS=file` (page-world doc-start), `NOIR_STANDALONE=file`
  (e.g. dev bundle with forensics; `__noirDumpForensics().perf.passLog`,
  `<html data-noir-dev-watch="selector">` logs classifier/apply/clean for one element).
