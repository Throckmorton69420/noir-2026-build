## Part 1: Current Benchmark Flaws & Blind Spots

Claude's list leaves massive blind spots because almost every site it picked is static, server-rendered documentation—or already has a native dark mode—and its test runner is only checking text contrast on initial load.

Look closely at the numbers in your log—they expose three critical flaws in Claude's benchmark:

1. **Bot-Blocked / Unhydrated Captures:** `npmjs.com/package/react` reported only 8 text elements! That means Cloudflare/bot protection served a challenge wall or unhydrated shell, yet the script counted `0 regressions` as a "pass." Similarly, `bbc.com/news` (118 text elements) and `theverge.com` (98 text elements) barely hydrated their dynamic feeds.
2. **Wrong Wikipedia Page:** `en.wikipedia.org/wiki/Light-on-dark_color_scheme` has zero math equations, and Wikipedia, MDN, GitHub, Python Docs, Tailwind, and web.dev all ship native `prefers-color-scheme: dark` themes. They barely stress your light-to-OLED conversion engine at all! Notice that the one complex visual composition site on Claude's list (`stripe.com`, which layers WebGL/canvas gradients, bento cards, and transparent partner wordmarks like Linear, ElevenLabs, and Runway) immediately threw 28 regressions.
3. **Text-Only Checks Miss Your Actual Bugs:** Counting text elements and comparisons completely ignores Shadow DOM, black transparent logos/wordmarks, `::selection` blackouts, adjacent `#000000`-on-`#000000` UI borders, and 120Hz input/mutation lag.

### What This List & Real-World Apps Cover That Claude's List Completely Misses

- **Closed & Nested Shadow DOM + `adoptedStyleSheets`:** Zero sites in Claude's list use heavy Web Components.
- **Empty `<style>` Tag CSS-in-JS (`CSSStyleSheet.insertRule`):** Production Styled-Components/Emotion sheets that don't exist in DOM text.
- **Transparent PNG/SVG Wordmark Grids & Product Color Swatches:** E-commerce filters, black logos on white cards, frame/apparel swatches.
- **KaTeX / MathML / LaTeX SVG Equations:** Border-drawn fraction bars and black transparent math SVGs.
- **Multi-Layer Floating Portals, Sticky Glass Headers & `<iframe>` Widgets:** Z-index stacks where `box-shadow` vanishes on `#000000`.
- **Continuous Hydration & Infinite-Scroll Mutation Storms:** Where your input lag and load slowdowns actually happen.

---

## Part 2: The "Nightmare Tier" — 12 Most Challenging Public URLs to Add Right Now

Give Claude these exact URLs—each is public (no login wall), light-mode-first or multi-layered, and engineered in ways that routinely break Dark Reader and Noir:

### 1. Shadow DOM & Constructable Stylesheet Bosses

- `https://reddit.com` — Built on Lit Web Components (`shreddit-*`) with dozens of nested Shadow Roots, `adoptedStyleSheets`, floating hovercards, and infinite scroll.
- `https://shoelace.style` (or `https://webawesome.com`) — Pure Web Component UI library where every single button, input, dialog, tab, and dropdown lives inside Shadow DOM using `::part()` and shadow CSS variables. If Shadow DOM piercing or `::selection` is faked, this entire site breaks.

### 2. Dynamic E-Commerce Layers, Transparent Wordmarks & Color Swatches

- `https://persol.com` — Sticky filter/sort pill bars, translucent drawers, dark frame photos/swatches that must stay color-accurate, and subtle gray borders designed strictly for `#ffffff` backgrounds.
- `https://logitech.com` — Hero text over imagery, dark wordmark/icon SVGs, mega-menu hover layers, and gray/black hardware color-picker swatches.
- `https://ikea.com` — Massive dynamic product grid, hover image swaps, sticky filter pills, slide-over drawers, and color swatches with white-background product cutouts.

### 3. Multi-Layer Portals, Popovers, Glass & Z-Index Stacks

- `https://shadcn.com` (and `https://mui.com`) — Dense interactive dashboards with stacked cards, command palettes (`⌘K`), Radix/Floating-UI portals appended to `<body>`, data tables, skeleton loaders, and subtle `#f4f4f5` borders that vanish if crushed to `#000000`.
- `https://airbnb.com` — Sticky frosted headers, map/canvas split-views, floating category carousels with white edge-fade gradients (`linear-gradient` masks!), and multi-layer date-picker popovers.

### 4. Math, Diagrams, & Canvas/SVG Hybrids

- `https://wikipedia.org` — Replace Claude's Light-on-dark Wikipedia URL with this one. It has dozens of `.mwe-math-fallback-image-inline` black-ink SVGs, complex bordered matrices, and legacy tables.
- `https://katex.org` — Live interactive math demo where fraction bars and square-root lines are drawn via CSS `border-bottom-width` on empty spans.
- `https://js.org` — Renders live `<svg>` flowcharts containing `<foreignObject>` HTML labels, arrowheads (`marker-end`), and hardcoded node fills.

### 5. Legacy Chaos + Brutal Dynamic Ad/Widget Layers

- `https://reddit.com` — Subreddit custom CSS overrides, spritesheets, zebra comments, and inline style chaos.
- `https://dailymail.co.uk` (or `https://yahoo.com`) — The ultimate stress test for your page-load and input lag regression: thousands of DOM nodes, lazy-loaded iframes, sticky video players, third-party widgets, and nonstop `MutationObserver` churn.

---

## Part 3: Core 5 Priority Harness Upgrades (Summary Baseline)

Right now, Claude's test script can report `0 regressions` even while the page looks broken to human eyes. These 5 core upgrades establish the baseline (expanded into the full 42 programmatic assertions in Part 4 below):

1. **Hydration Gate (Stop Passing Blocked Pages):** Fail the test immediately if `textElements < 50` (catches `npmjs.com` returning an 8-element Cloudflare/shell page) and wait for `networkidle` + scroll `2000px` down to trigger lazy-loaded layers and `IntersectionObserver` elements.
2. **Adjacent Surface Separation Check (`ΔY` / Border Audit):** For every button, input, card, modal, and sticky header, compare its background luminance and border luminance against its parent/backdrop. Flag a regression if an interactive container has `#000000` bg on a `#000000` parent with `borderWidth === 0` (or invisible `#000000` border).
3. **Transparent Image / Wordmark Visibility Check:** Inspect every visible `<img>` and `<svg>` (`width < 400px`). If it has transparent pixels and dark opaque pixels (`Y < 0.25`) over a `#000000` effective background without an active filter, halo, or light pill backdrop, count it as a logo regression.
4. **`::selection` Contrast Assertion:** Programmatically run `window.getSelection().selectAllChildren(...)` and verify `getComputedStyle(el, '::selection').backgroundColor` is neither `transparent`, `#000000`, nor `< 2.0:1` contrast against `#000000`.
5. **Interaction Latency Budget (INP / Long Tasks):** Record `PerformanceObserver` `longtask` entries (`> 50ms`) during load, scroll, and a simulated click/keypress—fail any page where extension scripts block the main thread for `> 50ms`.

---

## Part 4: Full 42-Assertion Programmatic Benchmark Specification

Upgrade your automated `== live` dark-mode benchmark runner immediately. Counting text-contrast pairs on initial load produces false "0 regression" passes on broken pages, bot-blocked shells, invisible logos, crushed UI boundaries, and main-thread lag.

Implement ALL 42 of the following programmatic assertions across every test URL. A page only passes (`0 regressions`) when every applicable assertion below passes:

---

### CATEGORY A: Test Integrity, Hydration & Anti-False-Pass Gates

1. **Hydration & Bot-Wall Gate:** Fail the run as `INVALID_CAPTURE` (never `0 regressions`) if visible `textElements < 50`, if page title/body matches Cloudflare/Turnstile/CAPTCHA/403 walls ("Just a moment...", "Access Denied", "Enable JavaScript"), or if primary `<main>`/`#app`/`#root` bounding height is `< 300px`.
2. **Scroll-Triggered Lazy Layer Gate:** Programmatically scroll down in `800px` increments to `min(documentHeight, 4000px)` and back to `0`, waiting `300ms` per step so `IntersectionObserver`, `loading="lazy"` images, `content-visibility: auto` subtrees, and sticky headers transition into their scrolled states before running assertions.
3. **Interactive Portal & Overlay Trigger Check:** Programmatically hover primary nav items, focus search inputs, and click at least one dropdown/menu/modal trigger (`[aria-haspopup]`, `[aria-expanded="false"]`, `<summary>`) so dynamically mounted portals (`body > div[data-radix-popper-content-wrapper]`, Floating-UI, Headless UI, MuiPopover) are tested live.
4. **Recursive Shadow DOM & Same-Origin Iframe Traversal:** Every assertion below MUST recursively traverse all open/intercepted `el.shadowRoot` trees AND same-origin `iframe.contentDocument` / `about:blank` / `srcdoc` frames—never just top-level `document.querySelectorAll('*')`.

---

### CATEGORY B: True OLED Fidelity & Luminance Distribution Audits

5. **Viewport True-OLED Coverage Ratio (Pixel Histogram Audit):** Take a full-viewport screenshot, mask out `<img>`, `<video>`, and `<canvas>` bounding boxes, and compute the pixel histogram of remaining UI surfaces. Assert that the dominant base canvas pixel bucket is **exact `#000000` (`RGB(0,0,0)`)**—not muddy `#121212`, `#181818`, or uncrushed native dark-mode `#0d1117`.
6. **Blinding Light-Island / Unconverted Patch Detector:** Scan the masked UI screenshot in a `32x32px` grid. Flag a regression for any non-media UI region (`>= 32x32px`) whose average relative luminance `Y > 0.35` (catches missed white divs, hardcoded inline white cards, un-injected iframes, and stubborn CSS-in-JS banners).
7. **Pre-Paint White Flash (FOUC) Frame Capture:** Record background color/frames from navigation start (`responseStart` -> `DOMContentLoaded` -> `load`). Fail if `:root` or `body` paints `#ffffff` (or `Y > 0.20`) for even a single animation frame before extension styles apply.
8. **Overscroll / Gutter / Safe-Area Canvas Bleed Check:** Assert `html` and `body` computed `backgroundColor` is `#000000` AND `<meta name="theme-color">` + `color-scheme: dark` are active so Safari rubber-band overscroll and viewport gutters never flash white.

---

### CATEGORY C: Spatial, Relational & Adjacency Separation Checks (`ΔY` & Boundaries)

9. **Interactive Control Boundary Delineation (`ΔY` vs. Backdrop):** For every visible `<button>`, `[role="button"]`, `<input>`, `<textarea>`, `<select>`, `[role="combobox"]`, `[role="tab"]`, and pill/chip: compute BOTH its surface luminance delta (`ΔY_bg`) AND visible border contrast (`ΔY_border` where `borderWidth >= 1px` and `alpha > 0.05`) against its parent backdrop. Flag a regression if **both** collapse (`ΔY_bg < 0.015` AND no visible border/outline/ring), meaning the control vanished into `#000000`.
10. **Floating Layer / Z-Index Occlusion Separation Check:** Detect elements with `position: fixed | sticky | absolute` or `z-index >= 2` overlapping underlying text/content (sticky navbars, dropdowns, modals, popovers, toasts). Assert:
    - Background is **not accidentally `transparent`** (which causes scrolling text underneath to collide unreadably with navbar/menu text).
    - Perimeter has either a distinct elevated OLED surface (`#0a0a0a`–`#181818`), a crisp hairline border (`>= 1px`, `rgba(255,255,255, >=0.10)`), or preserved `backdrop-filter` glass separation because `box-shadow` alone is 100% invisible on `#000000`.
11. **Sibling Card / Bento Grid Collapse Detector:** When `>= 3` sibling container cards share a flex/grid layout and originally had distinct cards (`border-radius > 0` or `box-shadow != 'none'` or light-mode bg != parent bg), flag a regression if dark mode crushes both the parent wrapper AND the cards to `#000000` with zero border, destroying the card grid structure.
12. **Structural Divider, Table Cell & Hairline Survival:** Inspect `<hr>`, `[role="separator"]`, `<td>`, `<th>`, and containers with `1px` single-side borders (`border-bottom`, `border-right`, `border-top`). Flag if a visible light-mode divider was crushed below `contrastRatio < 1.18:1` against `#000000` (invisible `#050505` borders) OR left as a blinding `#e5e7eb` white line.
13. **Frosted Glass (`backdrop-filter`) Polarity Audit:** For every element with `backdrop-filter` / `-webkit-backdrop-filter != 'none'`, verify its translucent fill uses a dark base (`R,G,B < 35`, `0.55 <= alpha <= 0.90`) rather than milky translucent white (`rgba(255,255,255,0.6)`), which turns muddy gray over `#000000`.

---

### CATEGORY D: True Composited Contrast, Typography & Text States

14. **True Alpha-Composited Ancestor Contrast (APCA `Lc` + WCAG 2.x):** Never compare `el.color` against `el.backgroundColor` in isolation! Walk up the full DOM/Shadow tree (including `opacity` multipliers and `rgba()` alpha blending at each ancestor) to compute true composited foreground-vs-backdrop contrast:
    - Body text (`< 18.66px`): WCAG `>= 4.5:1` AND APCA `|Lc| >= 60`.
    - Large headings (`>= 24px` or `>= 18.66px bold`): WCAG `>= 3.0:1` AND APCA `|Lc| >= 45`.
    - Secondary/muted metadata/captions: WCAG `>= 3.5:1` (catches dark grays `#333`–`#666` left unadjusted on `#000000`).
15. **Relative Gray-Ramp Monotonicity (Hierarchy Preservation):** Sample primary title, body copy, and muted timestamp/caption inside the same component. Assert `L(heading) >= L(body) > L(muted) > L(background)`—ensuring dark/mid grays aren't inverted backwards (making muted footnotes brighter than headlines) or crushed flat to the same hex value.
16. **Anti-Halation / Astigmatism Bloom Ceiling:** Check long-form paragraph blocks (`<p>`, `<article>` with `> 200` chars). Warn/flag if pure `#ffffff` (`Y = 1.0`) is forced onto dense body paragraphs over `#000000` instead of comfortable off-white (`#e2e2e2`–`#efefef`), or if hyper-saturated neon text (`OKLCH C > 0.24` with low `L`) vibrates on `#000000`.
17. **WebKit `-webkit-text-fill-color` & `background-clip: text` Survival:**
    - If `-webkit-text-fill-color` is set (and NOT `transparent` for text clipping), Contrast Audit MUST evaluate `-webkit-text-fill-color` instead of `color`!
    - If `-webkit-background-clip: text` / `background-clip: text` is active with transparent fill, parse the `background-image` gradient stops (or rasterize the element's bounding box) to verify the rendered glyphs are actually visible (`Y > 0.35`) and weren't wiped out when darkening background gradients!
18. **Leftover Light `text-shadow` Halo Detector:** Flag any light text (`Y_text > 0.5`) that still carries a light, tight `text-shadow` (`Y_shadow > 0.4`, `blur <= 3px`), which creates unreadable double-vision letterpress artifacts from light mode.
19. **Text Selection (`::selection`) Visibility Assertion:** Programmatically select text (`window.getSelection()`) inside headings, paragraphs, `<pre><code>`, inputs, and Shadow DOM nodes. Assert `getComputedStyle(el, '::selection')` (and pixel diff before vs. after selection!) produces a visible highlight (`ΔE > 15` / contrast `>= 2.0:1` against `#000000` AND `>= 3.5:1` text-to-selection-bg contrast)—catching black-on-black `::selection` bugs 100% of the time.
20. **Input Caret (`caret-color`), Placeholder (`::placeholder`) & WebKit Autofill Audit:**
    - Assert focused `<input>`, `<textarea>`, and `[contenteditable="true"]` have `caret-color` luminance `Y > 0.5` (never `#000000` black cursor on `#000000`!).
    - Assert `::placeholder` contrast sits between `3.0:1` and `7.0:1` (legible, yet distinguishable from typed values).
    - Assert `:-webkit-autofill` rules don't leave blinding yellow/white boxes with white text.
21. **Link vs. Surrounding Prose Distinguishability:** Inside `<p>` and `<li>` prose blocks, assert `<a>` links without `text-decoration: underline` maintain either a hue/chroma delta (`ΔC > 0.04` or `ΔE > 12`) or font-weight distinction from surrounding body text so inline links don't vanish into plain text.

---

### CATEGORY E: Graphics, Transparent Wordmarks, Icons & Media Integrity

22. **Transparent Dark Logo / Wordmark Visibility Check (Pixel-Cluster Audit):** For every visible `<img>`, `<picture>`, CSS `background-image` logo, and `<svg>` (`width <= 500px`, `height <= 200px`):
    - Sample rendered pixels (via page screenshot crop of its exact `getBoundingClientRect()` composited over its live background—this bypasses CORS `<canvas>` taint completely!).
    - Compare against rendering the raw asset over `#ffffff`. If the asset contains dark strokes/text (`Y < 0.28`, e.g., black or dark-gray brand lettering like Logitech/Linear/ElevenLabs) over alpha transparency, and in live dark mode those glyph pixels have `< 2.5:1` contrast against the `#000000` backdrop, flag a **CRITICAL WORDMARK REGRESSION**.
23. **Transparent-Image Display Mode Switching & Persistence Test:** Programmatically toggle each user-selectable Transparent Image Display Mode (Smart Auto-Adapt, Subtle Halo/Outline, Soft Light Pill, Dimmed Neutral Pad, Untouched) via extension storage/messaging:
    - Assert open tabs update live without page reload.
    - Assert reload preserves the user's selected default mode.
    - Verify visually distinct output across modes on a dual-tone logo (colored mark + black wordmark text).
24. **SVG Multi-Mechanism Audit (`currentColor`, `<use>`, Internal `<style>`, CSS Masks):**
    - Check inline `<svg>` paths/polygons/text (including cloned `<use href="#...">` shadow trees and `<svg><style>` classes) for dark fills/strokes (`Y < 0.22`) on dark surfaces.
    - Check elements using `-webkit-mask-image` / `mask-image` icons where icon color comes from `background-color`: assert `background-color` was lifted to light (`Y > 0.5`), not crushed to `#000000` like a normal div background!
    - Check icons styled with `filter: brightness(0)` in author CSS and assert they were rewritten (`brightness(0) invert(1)`) rather than staying pitch black.
25. **Photograph, Avatar & Video Non-Corruption Check (Do-Not-Invert):** Sample natural photos (`<img>` `> 120x120px` with continuous tone histograms, `<video>`, `[class*="avatar"]`). Fail immediately if CSS `filter: invert(...)` is applied directly to the element OR inherited from an ancestor container (`html`/`body` filter), causing negative-film faces/products.
26. **Scannable QR Code & Barcode Integrity Assertion:** Detect any QR/barcode element (`canvas`/`svg`/`img`) and run an automated decoder (e.g., `jsQR` / `BarcodeDetector` on the live screenshot crop). Fail if inverted without a light `#ffffff` quiet-zone margin or if decoding fails.
27. **E-Commerce Color Swatch & Picker Fidelity Check:** Locate product color-selector swatches (`[class*="swatch" i]`, `[aria-label*="color" i]`, `<input type="color">`). Assert their RGB fill matches the unmodified baseline page (`ΔE < 2.0`—never color-inverted!) AND dark/black swatches have a visible perimeter ring (`1px` light border/outline) against `#000000`.

---

### CATEGORY F: Pseudo-Elements, Gradients, Math, Code & Semantic Tints

28. **White Gradient Scrim / "Read More" Fade-Out Polarity Check:** Inspect `backgroundImage` on elements AND `::before`/`::after` pseudo-elements for `linear-gradient` / `radial-gradient` transitioning from `rgba(..., 0)` (transparent) to `#ffffff` (`Y > 0.80`). Flag a regression if any edge-fade mask wasn't flipped to fade toward `#000000` (catches ugly white fade bars on carousels, Google Doodles, and truncated articles).
29. **KaTeX / MathJax / MathML Structural Stroke Survival:** On math containers (`.katex`, `mjx-container`, `<math>`), specifically inspect zero-height/empty spans that draw fraction vinculums (`.frac-line`), square-root top bars, and matrices via `border-bottom-width` / `border-top-width`. Fail if `border-color` contrast against `#000000` is `< 4.5:1`.
30. **Syntax Highlighting, Code Diffs & Editor Cursor Layer Audit:** Inside `<pre><code>`, Shiki, Prism, Monaco, and GitHub diffs:
    - Assert `>= 3` distinct token hues remain distinguishable (not flattened into monochrome white).
    - Assert green/red diff line backgrounds (`ins`/`del`/`.blob-code-addition`/`.blob-code-deletion`) retain subtle red vs. green hue polarity (`Y` between `0.03` and `0.15`) with `>= 4.5:1` code contrast.
    - Assert semi-transparent editor selection/highlight overlays (`rgba`) weren't converted to opaque solids that hide text underneath.
31. **Semantic Callout, Badge & Skeleton Shimmer Preservation:** Verify warning/error/success/info callouts retain semantic hue distinction rather than all crushing to identical `#000000` boxes, and skeleton loader gradients retain subtle `#0a0a0a`–`#1c1c1c` contrast rather than freezing invisible.
32. **Keyboard `:focus-visible` Ring Survival:** Programmatically `Tab` through 10 interactive elements and assert the focused element displays a visible `outline` or `box-shadow` ring (`>= 3.0:1` contrast against `#000000`).

---

### CATEGORY G: Performance, Responsiveness & WebKit Resource Budgets

33. **Page-Load Overhead Delta (`ΔFCP`, `ΔLCP`, `ΔDCL`):** Benchmark each URL 3x without the extension vs. 3x with the extension enabled:
    - Assert extension overhead adds `< 35ms` median to First Contentful Paint (`FCP`) and `< 80ms` to `DOMContentLoaded` / `LCP`.
34. **Interaction Latency Budget (Simulated INP & Input Delay):** Dispatch synthetic click, hover, rapid typing (20 keystrokes into an `<input>`), and extension toggle events while recording `PerformanceEventTiming` / frame durations. Fail if max Interaction-to-Next-Paint (`INP`) overhead exceeds `40ms` or any single extension task blocks the main thread for `> 50ms` (`PerformanceObserver` `longtask`).
35. **Forced Synchronous Layout Thrashing Detector (Read-After-Write Audit):** Instrument or profile `getComputedStyle` / `getBoundingClientRect` calls per page load and per DOM mutation batch:
    - Fail if `getComputedStyle` is called synchronously inside scroll listeners or interleaved with inline style writes (`el.style.setProperty`) in the same synchronous tick (which forces catastrophic WebKit style recalculation on every node).
36. **120Hz ProMotion Scroll Frame-Drop Budget:** Run a programmatic smooth scroll across a heavy feed (Reddit, BBC, GitHub) while recording `requestAnimationFrame` timestamps. Assert `< 2%` dropped frames (`> 16.7ms` at 60Hz / `> 10ms` jank spikes at 120Hz) and zero `getComputedStyle` calls during pure scroll ticks when no new DOM nodes mount.
37. **Infinite `MutationObserver` Self-Trigger Loop Audit:** Leave a page idle for 5 seconds after network settle. Count total `MutationObserver` invocations and style recalculations—assert observer callback count settles to `0` on an idle static page (proving the extension isn't re-triggering itself via attribute/style mutations).
38. **WebKit Memory / Jetsam Ceiling & Detached Node Leak Check:** Measure JS heap / WebContent memory before and after scrolling 5 SPA navigations or 100 feed items, then trigger GC. Fail if extension caches (`Map`/`Array` instead of `WeakMap`/`WeakSet`) retain detached `HTMLElement` references or add `> 25 MB` RAM overhead.

---

### CATEGORY H: Cross-Platform Safari Architecture & Lifecycle Resilience

39. **CSSOM `insertRule` & Empty `<style>` Tag Verification:** Inject a test `<style>` tag whose `.textContent === ""` and populate rules exclusively via `sheet.insertRule('.test { background: #fff; color: #111; }', 0)` (simulating production Styled-Components/Emotion). Assert the extension detects and darkens it immediately.
40. **Strict CSP Nonce Page Survival:** Test on a header-enforced `Content-Security-Policy: style-src 'nonce-xyz'` page (like `github.com`). Assert `0` uncaught `SecurityPolicyViolationEvent` blockers prevent OLED stylesheet application.
41. **Safari BFCache (`pageshow` `persisted`) & Print Media Exclusion:**
    - Navigate forward, then `history.back()`, and assert extension theme + `<meta name="theme-color" content="#000000">` stay intact on BFCache restore.
    - Emulate `@media print` (`page.emulateMedia({ media: 'print' })`) and assert `#000000` canvas overrides disengage cleanly so printing/PDF export renders crisp dark-on-white paper output.
42. **iOS/iPadOS `.ipa` & macOS `.app` Target Parity Check:** Automated build check verifying identical core engine JS/CSS hashes, `manifest.json` `all_frames`/`match_about_blank` settings, popup UI controls (including Transparent Image Display Mode selector), and native Swift/App Group storage bridge parity across both the iOS/iPadOS `.ipa` archive and the macOS `.app` bundle.

---

## Part 5: Ready-to-Run Audit Suite Files (`oled-audit-suite/`)

All 5 files implementing this specification are assembled and saved in `oled-audit-suite/` so Claude can run the benchmark verbatim instead of writing a simplified DOM-only script:

| File | Role & Assertions Covered |
| --- | --- |
| `oled-audit-suite/package.json` | ES module manifest configuring Playwright (`playwright`), PNG pixel parsing (`pngjs`), QR decoding (`jsqr`), and npm scripts (`audit`, `audit:torture`, `audit:parity`). |
| `oled-audit-suite/injected-auditor.js` | Browser-injected inspection engine exporting two Playwright hooks: `installPreNavigationProbes()` (runs via `context.addInitScript()` at `document_start` to intercept open/closed Shadow Roots `#4`, track pre-paint FOUC white frames `#7`, count interleaved `getComputedStyle`-after-write layout thrashing `#35`, and capture `longtask`/`INP` `#34`, idle `MutationObserver` loops `#37`, and CSP violations `#40`) and `runInPageOledAudit()` (executes recursive Shadow DOM/iframe traversal `#4`, APCA + WCAG composited contrast `#14`, gray hierarchy/halation/clip/shadow/link/caret/placeholder/selection checks `#15–#21`, adjacency `ΔY` & floating glass/bento checks `#9–#13`, pseudo-element white scrims `#28`, KaTeX border strokes `#29`, SVG/`mask-image`/`brightness(0)`/swatch/photo audits `#24–#27`, and live empty-`<style>` `CSSStyleSheet.insertRule()` probing `#39`). |
| `oled-audit-suite/pixel-analyzer.mjs` | Photon/pixel-level PNG analyzer executing the checks DOM inspection cannot fake: True `#000000` viewport pixel histogram (`#5`), `32x32px` blinding light-island scanner (`#6`), physical pixel-diff `::selection` verifier (`#19`), CORS-immune screenshot-crop transparent dark wordmark detector (`#22`), and `jsQR` standard-camera scannability verifier (`#26`). |
| `oled-audit-suite/playwright-oled-runner.mjs` | Master Playwright WebKit/Chromium benchmark & bundle-parity runner executing the local torture page, the Nightmare Tier, and the baseline URLs. Enforces Hydration & Bot-Wall Gates (`INVALID_CAPTURE`, `#1`), baseline-vs-extension DCL load overhead (`#33`), 120Hz/60Hz scroll frame-drop profiling (`#2`, `#36`), dynamic portal triggers (`#3`), live Transparent-Image Display Mode switching (`#23`), simulated typing latency (`#34`), 3-second idle `MutationObserver` loop detection (`#37`), `@media print` disengagement (`#41`), and iOS `.ipa` vs. macOS `.app` SHA-256 + `manifest.json` parity verification (`#42`). Writes full coordinates and selectors to `oled-audit-report.json`. |
| `oled-audit-suite/oled-torture-test.html` | Self-contained local torture-test webpage packing all 42 synthetic edge cases into one deterministic benchmark: CSS `@property` Houdini white traps, `@layer` cascade traps, hostile `::selection`, sticky `backdrop-filter` glass header, borderless shadow-only bento cards/buttons/inputs, `background-clip: text` gradient headline, gray ramp/halation/letterpress `text-shadow`/inline links, dynamically generated dual-tone transparent PNG wordmark (`LogiMark`), inline `<svg>` internal `<style>`, CSS `mask-image` & `brightness(0)` icons, e-commerce color swatches, a real scannable Version-1 QR code (`OLED-OK`) with white quiet zone, white gradient fade-out scrim, KaTeX border-drawn fraction bar, syntax diff tints, semantic warning callout, legacy HTML4 `bgcolor`/`<font>` table, open + closed Shadow DOM with `adoptedStyleSheets`, and an empty `<style>` tag populated strictly via `CSSStyleSheet.insertRule()`. |

### How to Run the Full 42-Assertion Benchmark

```bash
cd oled-audit-suite
npm install
npx playwright install webkit

# 1. Run local 42-case synthetic torture test first:
node playwright-oled-runner.mjs --local-only --ext "/path/to/SafariExtension/Resources"

# 2. Run full 21-site live WebKit gauntlet + verify iOS .ipa vs macOS .app parity:
node playwright-oled-runner.mjs \
  --ext "/path/to/SafariExtension/Resources" \
  --ipa "/path/to/YourApp-iOS.ipa" \
  --app "/path/to/YourApp-macOS.app"
```

### Quick Verification Checklist

- **5 files present in `oled-audit-suite/`:** `package.json`, `injected-auditor.js`, `pixel-analyzer.mjs`, `playwright-oled-runner.mjs`, and `oled-torture-test.html`.
- **Zero fake passes:** Any bot-blocked page (`INVALID_CAPTURE`), vanished transparent wordmark (`E22`), invisible black `::selection` (`D19`), collapsed `#000000`-on-`#000000` control (`C9`), or `>45ms` input typing lag (`G34`) exits with code `1` and writes exact coordinates and selectors into `oled-audit-report.json`.
