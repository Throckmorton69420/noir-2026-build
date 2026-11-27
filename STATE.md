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

## In progress / next
- Nothing blocked. Optional: user-facing live Safari spot-check on macOS/iOS.
- Uploaded (user-approved) 2026-11-27 to My Drive root, SHA-256 matched: `Noir-2026.2.4-Fixed-macOS-2026-11-27-c9d528d.zip`,
  `Noir-2026.2.4-Fixed-iOS-2026-11-27-c9d528d.ipa`. Older canonical-name builds left untouched.
- Feature gap (not regression): CSS background-image product cutouts use Core's legacy invert, not the
  7 transparent-image modes (enhance mats only cover <img>).

## Known limits (not defects)
- Sepia is a light theme: dark-mode grader thresholds don't apply (gated separately).
- Closed shadow roots under Sepia stay unthemed (bridge only ships dark CSS).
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
