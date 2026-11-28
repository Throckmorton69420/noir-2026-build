# 40-category dark-mode audit — Noir 2026.2.4 patched (2026-11-27)

Legend: **C** = Core Noir (patched webpack bundle) · **E** = noir-enhance.js · **P** = noir-prepaint.js · **B** = noir-main-bridge.js
Evidence: JSC = run_jsc_v2/v3 tests · WK = test_webkit gates · LEG = legibility matrix (11 fixtures × 6 combos, 42 in full) · PX = pixel/capture

| # | Category | Mechanism | Evidence |
|---|---|---|---|
| 1 | Pre-paint / FOUC | P shield at document_start, theme-color + color-scheme metas, zero-gap handoff | WK lifecycle, frames p95 |
| 2 | Native dark detection | E nativeDark gate (scheme, root/body luminance, theme attrs) → floor-only | LEG native-dark |
| 3 | OLED surface hierarchy | E surface tags (card/button/glass), border replacement for shadows | WK grader |
| 4 | Colour science / contrast | E OKLCH adaptive floor, alpha/gradient-aware bg candidates, AA (AAA w/ prefers-contrast) | JSC 17-27, LEG |
| 5 | Custom props / modern colours | C var rewrite; E color-mix/oklch/oklab/p3/light-dark parsing | WK 05-modern-css-colors |
| 6 | CORS & constructable sheets | C native fetch for cross-origin CSS; B adoptedStyleSheets identity diff | JSC B3, WK |
| 7 | Shadow DOM | B closed-root capture + E open-root tracking | JSC B1, WK 03 |
| 8 | Dark SVG / transparent images | E svg-icon/svg-lift (incl. near-black hues, multi-colour wordmark parts), 64×32 sampler, 7 modes | **WK svg-logo/* (new)**, JSC |
| 9 | Media / canvas / WebGL / maps | E protects media & maps; B WebGL light canvases from drawn pixels; E canvas dim under light text | **JSC B4, 29 (new)** |
| 10 | iframes | manifest all_frames + match_about_blank; E frame adopted/unadopted backdrop | WK offscreen-iframe |
| 11 | Forms / autofill / caret / selection | E rules (autofill inset, caret, ::selection, placeholder #8c8c8c) | WK grader |
| 12 | Pseudo-elements / text stroke / inline | E pseudo fades + C stroke remap (probe: stroke 18.8:1) | probe cascade-edges |
| 13 | SPA / mutations / perf / print | E rAF-batched passes ≤2.8 ms, WeakMap caches, history hooks; all styles `@media screen` | JSC perf, WK |
| 14 | OLED smear | antiSmear #010101 option | JSC |
| 15 | CSP | E securitypolicyviolation → background insertCSS fallback | static contract |
| 16 | backdrop-filter glass | E data-noir-glass translucent black + border | WK grader |
| 17 | QR / barcodes | C QR guard + E data-noir-qr quiet zone | JSC C |
| 18 | @property | E CSSPropertyRule initial-value override | static contract |
| 19 | @layer cascade | **P declares `@layer noir-floor` first; E duplicates the legibility floor into it (new)** | **LEG cascade-edges (mutation-checked)** |
| 20 | background-clip:text | E/probe skip clip-text, never darkens | WK 06 |
| 21 | SVG internals | E internal `<style>` rewrite, `<use>`→`<symbol>`, gradient stops | — (code review) |
| 22 | Math (KaTeX/MathJax/MathML) | E MATH_SELECTOR protected, currentColor borders | LEG docs-code |
| 23 | border-image / column-rule / tables / focus | E colrule, table-collapse; C focus outline (probe 4.9:1) | probe cascade-edges |
| 24 | text-shadow halos | E light-shadow strip on lightened text | WK grader |
| 25 | Author filters | E brightness(0) → composed invert | JSC |
| 26 | View transitions | P ::view-transition-* backgrounds | static |
| 27 | content-visibility | E contentvisibilityautostatechange + IO rootMargin | static |
| 28 | HDR | hdrLimit → dynamic-range-limit: standard | static |
| 29 | PDF / SVG docs / text | P skips pdf/svg docs, plain-text pre styling | static |
| 30 | Editors / terminals | E protected zones + floor; C cursor (probe 5.3:1) | LEG docs-code, probe |
| 31 | CAPTCHA / payments / Apple Pay | E protected widgets, apple-pay white-outline | static |
| 32 | Swatches | E swatch ring, never inverted | JSC |
| 33 | Callouts / stripes / skeletons | E semantic tints + skeleton shimmer | WK grader |
| 34 | Blend-mode overlays | E blend-reset | WK grader |
| 35 | HTML4 attributes | C bgcolor/text/link + E font[color] | probe cascade-edges |
| 36 | BFCache | E pageshow persisted → re-sync | static |
| 37 | Fullscreen / ::backdrop | E backdrop scrim + :fullscreen | static |
| 38 | CSSOM insertRule | B patched insertRule/deleteRule → throttled event | JSC B2 |
| 39 | Canvas fingerprint side effects | single offscreen 64×32 sampler, try/catch, never page canvases (B reads only the page's own WebGL frame, no new contexts) | static |
| 40 | Memory / Jetsam | LRU colour cache, 256 KB canvas cap, freed on pagehide, ≤2.8 ms slices | JSC perf |

Known limits: harness cannot read cross-origin `<img>` pixels (Safari can) → classify those in Safari or by capture review;
`@layer` floor covers the document, not shadow trees (their layer order is per tree).
