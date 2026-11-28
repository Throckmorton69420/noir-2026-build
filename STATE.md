# STATE — Noir 2026.2.4 patched build   (updated 2026-11-27, 40-item audit round)

## Goal
Zero-lag, zero-pop-in OLED dark mode across macOS Extension.appex, Mac Extension.appex and the
unsigned iOS .ipa, never less legible than without Noir. Invariants: CLAUDE.md.

## Verified (command → result) — final build of this round
- `python3 patch_noir_all.py && python3 verify_all.py` → exit 0 (JSC tiers incl. tests 26-29, bridge B1-B4,
  Core contracts, 3-way SHA parity, archives, codesign, .ipa executables now 0755).
- `./.build/test_webkit "$PWD"` → 48/48 gates; quick legibility matrix 0 regressions on all 9 pages.
- New tests mutation-checked: 28 (heading over mat), 29 (canvas dim), B4 (WebGL sampling).
- Real Safari (stripe.com, Mac Extension): bento card titles, hero headline + "Pricing" nav now legible
  (screenshots); heading over light art inked #111; WebGL card/globe adapted; hero wave dimmed under text.

## 40-item audit round (see AUDIT-40.md for the full matrix)
- Verified: `verify_all.py` exit 0; `test_webkit` 57/57 gates (5 new svg-logo gates); 11 fixtures × 6 combos → 0 regressions.
- Real gap closed: @layer — prepaint declares `@layer noir-floor` first; enhance duplicates the legibility floor into it
  (author layered !important, e.g. Tailwind v4 `!text-*`, beat the floor). Fixture cascade-edges, mutation-checked.
- SVG logos: near-black hued paint (<~1.6:1 on black) counts as dark; multi-colour marks lift only near-black achromatic
  parts; light-plate guard is area-based (>=50%); lifts are attributes (teardown-safe; old inline fill leaked).
- `tools/capture.py URL…` → .build/capture/<slug>/ side-by-side PNGs, pixel regressions, console, internals.
  Replaces driving Safari (user: slow, quota-heavy; relaunch disables the unsigned extension).

## Previous round's engine fixes (all generic)
- Light-mat overlay: text candidates now include h1-h6/label/strong/td/... (headings over light art were
  never inked). Cap 260 → 400.
- Bridge WebGL detection from DRAWN pixels (microtask after the page's draw = before compositing): 8x5 grid,
  >=50% alpha counted, pixels outrank clearColor, 2-sample hysteresis, re-sampled every 4 s on screen,
  re-armed on activation, FBO/PIXEL_PACK_BUFFER safe (never leaves a GL error).
- Canvas dim: bridge publishes `data-noir-canvas-lum`; noir-enhance dims (brightness .55) a non-adapted canvas
  only where LIGHT text sits on a bright cell (bounded hit-tests, throttled 600 ms). Dark themes only.
- .ipa packaging: Mach-O files get 0755 (base .ipa stored 0644).

## Tooling added
- `legibility-probe.js`: element not hit at its own point = hidden (clipped slides); pointer-events:none text
  over inert media excluded.
- `test_webkit --pixel list.txt` → `.build/pixel_report.json`: rendered-pixel contrast with vs without Noir
  per text box (sees text over images/canvas). Report-only.
- Harness emulates Safari's CSP/mixed-content exemption for the bridge's src fallback (bridge now runs on https).
- `tools/safari_legibility.py`, `tools/safari_pixel_check.py` (needs Screen Recording for the shell — not granted),
  `tools/safari_relaunch.py` (saves/reopens tabs).

## Known limits / harness fidelity
- Harness can't read cross-origin <img> pixels (Safari's extension world can) → cross-origin images fall back to
  "opaque" there; pixel-mode flags over such images (stripe.com: "Embed payments", URL bar) are harness-only.
  Remaining stripe.com pixel flags (22) were each checked in Safari: legible.
- iOS: no simulator runs (user preference); iOS JS = macOS JS (SHA parity).
- Safari relaunch disables the unsigned extension until the user runs their script + password → never relaunch
  without asking; batch real-Safari checks.

## Next
- Capture sweep of more live sites (`tools/capture.py --list urls.txt`), review side_*.png + summary.md.
- One coordinated real-Safari check only if a capture can't settle it (cross-origin <img> classification). No simulator.
- Drive upload of this build only if asked.

## Dead ends (don't repeat)
- Observing body style/class; prepaint release inside WNHost.enable(); per-axis 256 clamp; syncVariantSwatchCohort
  in write loops; light-mat sync on every mutation; CORS re-fetch; transitionend re-audit.
- Killing the Mac Extension process to reload scripts (Safari caches them until relaunch).
- Treating "Noir inactive right after Safari launch" as an engine bug (it's the unsigned-extension toggle).

## Key commands
- Build+verify: `python3 patch_noir_all.py && python3 verify_all.py`
- WebKit: `swiftc -O test_webkit.swift -o .build/test_webkit && ./.build/test_webkit "$PWD"`
- Pixel: `NOIR_LIVE_SETTLE_MS=7000 ./.build/test_webkit --pixel list.txt "$PWD"`
- Probe: `NOIR_PROBE_URL=… ./.build/test_webkit --probe f.js black "$PWD"`; dev bundle: build
  `.build/standalone.dev.js` (unstripped enhance) and pass `NOIR_STANDALONE=` for `__noirDevHooks`.
