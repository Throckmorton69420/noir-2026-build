# STATE — Noir 2026.2.4 patched build   (updated 2026-11-28, OLED-audit-suite round)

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

## User Safari-report round (2026-11-28, 7e00102) — IN PROGRESS
Repro: `.build/reported.txt` (9 URLs) via `NOIR_CAPTURE_OUT=.build/reported python3 tools/capture.py --list …`;
contact sheets `tools/triage.py`. Probe templates: .build/probe_txt.tpl.js (colour chain + author colour),
.build/probe_under.tpl.js (hit-test stack + covering media), .build/p_stall.js (scroll-step hang detector).
FIXED (committed 7e00102, 76/76 gates): stripe/startups image-filled hero words (Core patch 2 inline clip); AirPods
"Get the highlights" (clipped sibling video no longer counts as raster); AirPods battery cards + squarespace hero/cards
(hit-test raster detection, editorial cards >=200x120); persol pages 0; badge-on-own-pill guard; slice 0.83 ms.
A re-check loop that froze stripe/startups was caught by the stall probe before shipping (snapshot iteration).
OPEN (user screenshots; next session):
 1. stripe.com/startups hero: WebGL gradient canvas stays WHITE -> nav/paragraph lightened onto it (1.28:1). Either
    dim the canvas (bridge lum grid / canvas-dim) or ink nav via raster rule (hit-test sees canvas when in view).
 2. Apple ribbon covered by a black band in captures (transient at load; probe at +1.5 s shows ribbon fine). Apple
    play-pause button wrongly tagged data-noir-swatch (SWATCH_SELECTOR too broad).
 3. Stripe enterprise URBN / Le Monde logo badges: light-grey container + white knocked-out glyphs (locate the <img>
    in EnterpriseHubTicker rows; probe scroll missed it).
 4. Dark wordmarks over dark: supabase (stripe customer cards), old.reddit wordmark + "MY SUBREDDITS" (old.reddit is a
    bot wall in the harness — use user screenshots), Lovable/Instacart fine.
 5. Persol sticky header: transparent header over bright product cards on scroll (nav text collides).
 6. The Verge: giant white display SVG wordmark overlapping nav — check without Noir first (may be site design).
 7. Vision Pro scroll-scrubbed section: dark headline over darkened blur + white bar at top.
 8. Product tile glare (Nike/Persol studio-gray mats at full luminance) — design option (dim mats ~0.85?).
 9. Nike sidebar / old.reddit stacked bars: #000-on-#000 boundary collapse.
10. "Pages load slowly, piece by piece, bg colour flips late" — measure Core-vs-enhance first paint timeline.

## Deep-crawl round (2026-11-28, after 0ac7c15)
- `tools/crawl.py seeds.txt --per-site 6 --menus --workers 4`: links per seed (test_webkit --links), ~6 internal pages per
  site (one per section; locale/container-aware), full-page with/without capture + a menus-open pass (first header/nav
  menu clicked, top viewport). 13 seeds -> 85 pages (79 valid; 6 INVALID = bot walls/unhydrated, never counted as
  passes). `tools/triage.py CAPDIR OUT` -> per-page contact sheets of every flag (without | with crops).
- Real bugs found + fixed (all generic, gated, mutation-checked): QR pattern matched "2fa" inside hex image hashes
  (enhance + Core patch) -> product photo got a white quiet-zone mat; slotted text in web components planned against
  the host colour (floor now plans/writes on the <slot>); author-dark text over photos (raster behind, invisible to
  the bg walk) restored via batched author-colour read, but never through an own pill/chip (alpha >= .3); swatch
  colours (Core ignore-list by structure + author colour pinned); SPA churn tracker drain gated.
- Gemini gates (NOIR_GATES_ONLY=gemini): selection visible, print colours screen-only, QR decodes (CoreImage; fixture
  QR regenerated, the hand-written matrix was invalid), typing frame p95, swatch fidelity, BFCache matches first visit.
  Focus rings NOT gated (off-screen window can't take key focus; :focus-visible never matches with or without Noir).
- Shadow @layer: Core rewrites component layered rules itself (probed); floor layer now also in shadow sheets (appended
  — prepending would let a component's later unlayered !important win ties). No failing case found.
- Verified: verify_all exit 0; test_webkit 74/74 + audit-round 11/11; legibility 0 regressions; re-capture of all 15
  flagged pages: Shoelace/shadcn/Persol-icons 0; Yahoo deals 34 -> 2 (onboarding popover mid-fade).
- Fixed after real-Safari check: light-mat sync capped at 200 mats in DOCUMENT order before culling, so long grids
  (persol: 204 mats, ~3 variant images per card) never inked labels in later rows even on screen. Now culls to the
  viewport first, then caps. Live replay: rows 4/8 and 0/3 inked -> 8/8 and 3/3. (Earlier "lazy image" theory wrong.)
- Residual: Logitech "SHOP THE SOLUTION" behind a modal backdrop; Stripe cross-origin art.
- Yahoo perf (open): baseline p95 itself 24-200 ms between loads (different ads/video per load). 6 paired runs: median
  50 -> 117 ms; later baselines ~120. Engine JS during a 3 s scroll ~300 ms in <=5 ms slices; Core-only and
  enhance-without-CSS runs inconclusive inside the noise. Needs Safari Web Inspector Timelines, not more harness runs.

## Sweep + performance round (2026-11-28, after 8d202e2)
- Pixel-capture sweep of all 13 urls-nightmare.txt sites, every flag eyeballed (tools: .build/crops.py pattern).
  Real bugs fixed (generic): Core patch 14 — rewritten `background` shorthand emitted as background-image/-color
  longhand (it reset a background-clip:text set by ANOTHER author rule: MUI gradient words were solid boxes);
  gradient-text lift + floor now also run on native-dark pages (MUI 2.5 -> legible); div:empty backdrop layers
  scanned (Airbnb header panel stayed white: gradient inside a var() fallback Core can't parse); switch thumbs
  darkened onto a dark track get a light fill; editorial tiles judge the PAINTED text's author colour (Persol CTA).
- PERFORMANCE root cause (pre-existing since early rounds): prepaint ensureMetaTag rewrote Noir's own color-scheme /
  theme-color <meta> on every repair -> full-document style invalidation each time. Scroll p95 with Noir:
  stripe 100->23, ikea 102->18, wikipedia 95->23, dailymail 147->18, airbnb ->19 ms (= without Noir).
  `./.build/test_webkit --perf urls-perf.txt "$PWD"` (NOIR_STANDALONE=.build/standalone.dev.js for slice stats).
- Open: yahoo.com scroll p95 ~+30-40 ms vs without (page mutates every frame; 3 scheduling fixes tried, no
  measurable gain, reverted). Daily Mail: Core re-applies one inline style per page carousel tick (cheap).
- Pixel tool now skips unpainted text (opacity 0, sr-only clips, collapsed overflow) in both runs.
- Gates: 65/65 (new: switch thumb, meta-rewrite perf gate); every new gate mutation-checked
  (NOIR_GATES_ONLY=auditRound + .build/make_mutants.py). verify_all exit 0; legibility 0 regressions.
- Harness-unverifiable -> real Safari: stripe "Embed payments" card + checkout illustration (cross-origin art).

## OLED-audit-suite round (2026-11-28) — Gemini's 42-assertion suite, run in OUR real WebKit
- `./.build/test_webkit --audit urls-nightmare.txt "$PWD"` → .build/audit_report.json. Runs oled-audit-suite/injected-auditor.js
  without vs WITH Noir; reports only findings new with Noir + light islands (32px cells Y>0.35, media excluded);
  bot walls / unhydrated shells = INVALID_CAPTURE (also in capture.py summaries). Its Playwright runner is NOT used:
  Playwright can't load a Safari extension (its mock storage keys aren't Noir's) and its WebKit isn't Safari's.
- Auditor is DOM-only: D14 "#111 on black" over photos and E24 brightness(0) on light mats are false positives —
  settle with `tools/capture.py` (pixel truth). Auditor copy patched: box-shadow rings count as edges; <defs> skipped.
- Engine fixes (all generic): in-flow shadowed cards elevated on true black (+ full scan now visits text parents'
  containers); filled icon buttons + pills with transparent borders elevated; SVG classifier ignores <defs>/<symbol>
  template shapes (MathJax sprites were marked dark icons); inked inputs get a dark placeholder; legibility floor now
  runs on native-dark pages (Core still restyles them: MUI button 2.37 → 4.66:1); editorial photo tiles (cover img with
  overlaid text) ink only text whose AUTHOR colour was dark (Noir sheets toggled off+on in one task, cached) —
  persol.com 20 → 0 real pixel regressions.
- Verified: verify_all exit 0; test_webkit 63/63 gates (4 new: svg-sprite, in-flow cards, filled pill, icon button);
  legibility quick matrix 12 fixtures (+ oled-torture) × 6 combos → 0 regressions.
- Not gated: native-dark floor (Core switches off on fully native-dark fixtures; evidence = live mui.com) and the
  editorial-tile author-colour rule (fixture images are same-origin → different path; evidence = live persol.com).
- Accepted: disabled buttons at opacity .5 read as faint (C9); Airbnb hero letter-animation spans (D14 noise).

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
- Capture sweep of urls-nightmare.txt (`tools/capture.py --list urls-nightmare.txt`), review side_*.png + summary.md.
- One coordinated real-Safari check only if a capture can't settle it (cross-origin <img> classification). No simulator.
- Uploaded (user-approved) 2026-11-28 to My Drive root, SHA-256 matched: `Noir-2026.2.4-Fixed-macOS-2026-11-28-c83275b.zip`,
  `Noir-2026.2.4-Fixed-iOS-2026-11-28-c83275b.ipa` (current). Earlier: 8d202e2 pair. Older Drive builds (~70 files) left untouched.

## Dead ends (don't repeat)
- Observing body style/class; prepaint release inside WNHost.enable(); per-axis 256 clamp; syncVariantSwatchCohort
  in write loops; light-mat sync on every mutation; CORS re-fetch; transitionend re-audit.
- Killing the Mac Extension process to reload scripts (Safari caches them until relaunch).
- Treating "Noir inactive right after Safari launch" as an engine bug (it's the unsigned-extension toggle).

## Key commands
- Build+verify: `python3 patch_noir_all.py && python3 verify_all.py`
- WebKit: `swiftc -O test_webkit.swift -o .build/test_webkit && ./.build/test_webkit "$PWD"`
- Pixel: `NOIR_LIVE_SETTLE_MS=7000 ./.build/test_webkit --pixel list.txt "$PWD"`
- OLED audit: `NOIR_LIVE_SETTLE_MS=6000 ./.build/test_webkit --audit urls-nightmare.txt "$PWD"`
- Probe: `NOIR_PROBE_URL=… ./.build/test_webkit --probe f.js black "$PWD"`; dev bundle: build
  `.build/standalone.dev.js` (unstripped enhance) and pass `NOIR_STANDALONE=` for `__noirDevHooks`.
