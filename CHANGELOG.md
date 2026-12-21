# Changelog — Noir 2026.3 Patched Build

All notable changes to the patched Noir Safari extension (macOS WebExtension, macOS App Extension, and iOS/iPadOS `.ipa`) are documented here in reverse-chronological order.

## Nomenclature Standard
- **Release tags / changelog versions:** `<upstream_version>-r<revision>` (e.g., `2026.3-r1`).
- **Release archives (Samsung T9 repo root):** `Noir-<upstream_version>-Fixed-macOS.zip` and `Noir-<upstream_version>-Fixed-iOS.ipa`.
- **Rollback backups:** `"/Volumes/Samsung PSSD T9 Media/Noir/backups/Patched-Noir.app.bak"` (clean baseline) and `Patched-Noir.app.<YYYYMMDD-HHMM>.bak` for dated snapshots.
- **Core engine patches (`tools/patch_core_engine.py`):** Strictly sequential integer IDs (`Patch 1`..`Patch N`) kept in sync with the module docstring and `CLAUDE.md`.
- **Git commits:** Conventional scoped format `<type>(<scope>): <concise summary>` (e.g., `fix(enhance): ...`, `fix(core): ...`, `build(packaging): ...`, `docs(changelog): ...`).

---

## [2026.3-r15b] — 2026-12-19 (strict-CSP pages, custom-navy copy over dimmed art, tainted pill copy, benchmark #36: no planning while scrolling)

Evidence tiers as in r15. Built on r15 without resetting it; no Core patch added or changed (still Patches 1–34).

### Fixed
- **Strict-CSP pages turn dark** (`noir-prepaint.js`): a page whose `style-src` refuses the `<style>` elements Noir inserts
  stayed white. On the first `style-src` violation the prepaint mirrors every refused Noir `<style>` into one constructable
  sheet adopted through `document.adoptedStyleSheets` (`replaceSync`, `@media` kept), which `style-src` does not govern in
  WebKit, and keeps it in step with the page. csp-lifecycle: 9 -> 1 benchmark finding per viewport (the auditor's own CSP
  report), legibility matrix 21 -> 0 [WK]. The page's nonce is never copied onto Noir's styles.
- **Copy over a dimmed picture keeps its contrast on custom-navy** (`planTextOverMedia`): with no readable sample, copy over
  a picture the theme dims is now planned against that dim level as its backdrop (dark author ink only). tiles-xo outlined
  "Buy" 2.69 -> over 2.70 on all 7 cells; the Gray theme stays clean [WK]. New fixture dim-copy-xo (a plain blue link and a
  grey caption over origin-B art, no pill): 7 custom-navy cells fail without this rule, 0 with it.
- **A transparent pill over media nobody can read gets the theme scrim** on the tainted path, as on the readable path
  (tiles-xo 3.56:1 -> 0 benchmark findings) [WK].
- **No planning while the page scrolls** (benchmark #36): Noir's enhance pass waits for 150 ms of scroll quiet before
  it reads styles again (the page or a scroller of at least a quarter of the viewport; the verdict for an `<img>` already
  on screen still runs; past 4 s of continuous scrolling one slice runs). Also a verify job keeps this generation's
  ancestor layers, `object-fit` is read once per picture per generation, and a clip's overflow once per 2 s arming
  window. Smooth scroll at rest: up to 1,156 -> 0–7 style reads on all 82 benchmark jobs [WK].

- **Scrolling away and back keeps the fixes**: a pill's own theme ground is no longer mistaken for an author scrim when
  its picture is judged again (tiles-xo "Buy" stayed at its ground instead of 3.56:1), and an author scrim restored for copy
  over a picture is released with the last copy that needed it, with copy in a fixed or sticky box re-checked once the
  scroll stops (a sticky frosted nav no longer stays light after a picture passed under it) [WK].

### Tests
- Benchmark #35/#36 now measure Noir: the auditor's counters wrapped the page world's `getComputedStyle` and never saw
  Noir's calls (every earlier G36 report was the fixture's own script). The harness installs them in Noir's content world
  too and adds the spec's own #36 setup (a smooth scroll on the page at rest, page node mounts counted);
  `oled42_check.py` judges #35/#36 on those counts. The smooth-scroll phase returns to the top and waits for Noir to
  settle before the screenshot, so every benchmark job also checks scroll-away-and-back. New mutants r15b-scroll-quiet,
  r15b-pill-own-ground, r15b-sticky-release (all killed).
- `mutants.py`: the legibility-matrix predicate now grades with Pillow (pixel-judged items were skipped before); new
  mutants r15-csp-mirror, r15-dim-copy, r15-pill-unread; a JSC assert on Patch 25's runtime string kills
  r11-p25-runtime-scheme; r14-key-release is marked equivalent (both callers already strip `data-noir-koff` through
  `cleanRoot`) and is no longer scored.
- Full run on the final build (ff1f00a): 2,804 sweep jobs + 52 for dim-copy-xo, 0 timeouts; legibility fixtures and the
  6 x 7 matrix 0 on both pixel paths; copy, rings, swatches, Nightmare 0; gallery tainted 4 (R12, unchanged); benchmark
  2 findings per path, both the H40 report on csp-lifecycle; BFCache 0; JSC 16/16; mutants 73 of 73 scored killed.
- Benchmark #15 (gray-ramp monotonicity): `tools/linux/ramp_check.py` grades each themed matrix job against the same
  fixture without Noir: title, body and the copy the author made quieter keep L(h) >= L(b) > L(m) > L(bg). Default path
  0 of 3,143 ramps broken; readable path one intermittent frame-heading lift (STATE R15i), not reproduced in 1,400 reruns.
- New fixture frame-late-ink-xo (same-origin frames whose heading colour arrives late in 9 ways, each recording every
  colour its heading shows) and harness option `bg.frameDelay` (holds only subframes' background replies): seven forced
  orders for the intermittent frame-heading lift (STATE R15i), none reproduces it [WK].
- The 4 tainted-path gallery reports (one lifestyle slide in 4 cells) re-examined: no signal short of pixels or a
  forbidden re-fetch separates it from a studio shot (STATE R12b).
- pdp-xo after-load blocked time, 6 interleaved rounds of 6 runs each: r14b mean 2,003 ms, r15 mean 2,003 ms (medians 1,980 /
  2,016). The 106 ms gap in the r15 report was run-to-run noise [WK].

## [2026.3-r15] — 2026-12-18 (Persol variant thumbnails, the 42-assertion OLED benchmark, Nightmare-tier patterns)

Evidence tiers: [WK] WebKitGTK 2.52 (both pixel paths unless stated), [WK-REPRO] the same on a two-origin reproduction of a
live site's structure (never the live site: every Nightmare/Perf host is refused by this VM's network), [UNIT] static/JSC,
[DEVICE] needs native Safari, macOS or a device. No Core patch was added or changed (still Patches 1–34).

### Fixed
- **Product colour-variant thumbnails are keyed like the main photo** (`classifyImagePixels`, `mergeable`): see-through
  parts of an object (clear demo lenses, the gap between temple and rim) were counted as a light object surface, and tight
  crops whose temples run off the edge failed the 0.9 ring rule, so persol's four thumbnails kept their light plates
  (user's iPhone, Dec 18). A light AREA inside the box (`deepLight`, backdrop pixels with no object pixel within 2
  samples) now decides, and the ring rule is 0.8 (`RING_STUDIO`). The user's thumbnails at 64 px: all keyed 0.917–1.000
  on both paths [WK]; JSC vectors [UNIT].
- **Surfaces separated only by a shadow keep an edge on dark themes**; a near-black colour swatch keeps its ring; an
  author `brightness(0)` icon is drawn as light ink; an interactive fill keeps one 1.2:1 tier on a dark page
  (oled-torture hard gate: 6 regressions -> 0 [WK]).
- **Text the author left below AA on its own dark design is lifted** during the native-dark stand-down (hue kept; clip-text
  gradients and mask icons too) [WK].
- **Copy over media reaches AA where the same hue can**; an outlined pill over two-tone art gets an 85% theme-ground
  scrim [WK].
- **Thin glyph ink in a transparent image is looked at closer**: a MediaWiki math fallback SVG (black glyphs inside
  `<img>`) was sampled at 64x12, its strokes fell under the opaque cut, and it stayed black on black on Safari's readable
  path. Faint ink with nothing opaque is re-read through the same 64x32 sampler in tiles at up to 4x [WK-REPRO].
- **Copy over a canvas nobody read keeps the author's pairing** (a Stripe-style WebGL/2D gradient hero: navy headline was
  lightened onto the light canvas at 2.96:1) [WK-REPRO].
- **A diagram node under its own label takes the theme's surface polarity** where the label no longer reads on it
  (Mermaid: labels lightened on light lavender nodes at 1.2–1.5:1 on dark themes, darkened with their darkened nodes at
  1.04:1 on Sepia and Paper) [WK-REPRO].
- **An icon laid on a photo keeps its inline author paints** (a listing's wishlist heart had turned 72% white) [WK-REPRO].

### Tooling
- `oled42` suite: the repo's 42-assertion benchmark (injected-auditor.js, harness corrections documented in comments) plus
  screenshot assertions in `tools/linux/oled42_check.py` (#000 canvas, light islands, logo crops, text over media pixels).
- `bfcache` suite and `bf_check.py`: load, follow a link, go Back, judge the restored page (A2).
- `fixtures/pdp-swatch-xo.html` + `swatch_check.py`; `fixtures/nightmare-xo.html` + `nightmare_check.py`;
  `fixtures/csp-lifecycle.html`; 13 new mutants (r15-*).

### Known open
- Strict-CSP nonce page: Core's inserted `<style>` elements are refused, the page stays light (upstream Core only reports
  "blocked by CSP") [WK]; Safari [DEVICE].
- tiles-xo outlined "Buy" 3.56:1 on the tainted path only; on the custom-navy theme 2.69:1 against a 2.70 floor since
  shadow-only surfaces take an edge instead of a lighter fill (the lighter fill took Gray-theme muted card copy to 3.99).
- pdp-xo after-load blocked time measured same-VM against r14b: 2,155 vs 2,049 ms (3 x 18 runs each).

## [2026.3-r14] — 2026-12-18 (in progress: legible copy over product photos, frames that boot everywhere)

Evidence tiers: [WK] WebKitGTK 2.52, [UNIT] static/unit, [DEVICE] needs native Safari, macOS or a device.

### Fixed
- **Thin rings drawn with a CSS border stay visible on dark themes** (Patch 34, `tools/patch_core_engine.py`):
  Core's `WNColorMapper3.mapBorder` maps every author border to the theme's quiet border tone, so a 2 px navy
  `border-radius:50%` ring (USPS-style status icon) painted at 1.7:1 (black) / 2.0:1 (Dark) on its ground. On dark themes
  only, a mapped border is now lifted (hue kept, lift only) to min(the contrast the author's border had on white, 3.2:1)
  against the theme background: WCAG 1.4.11's 3:1 for graphics plus headroom for 8-bit rendering. A hairline the author
  drew faint (#e5e5e5, 1.26:1) keeps its quiet tone, a 10 % alpha border stays faint, light themes are untouched.
  ring_check FAILS 4 -> 0 on both pixel paths (best 3.2) [WK]; JSC asserts [UNIT]; mutants r14-p34-border-floor and
  r14-p34-border-wire killed.
- **Copy over a shape or picture Noir changed meets the contrast floor after rendering** (`planTextOverMedia`): Core's
  own colour was accepted 0.02 below the floor and the adapted colour aimed exactly at it, so 8-bit rendering of text and
  fill left a promo bar's copy at 4.497:1 on the Gray theme. Over changed media Core's colour must now meet the floor
  itself and the adapted colour aims 0.05 above it. shape-copy FAILS 1 -> 0 [WK]; mutant r14-svg-copy-floor killed.
- **Labels over keyed product photos stay readable on Safari's pixel path** (`noir-enhance.js` lumRange, objKeyAlpha,
  keyOut): the copy judge modelled the object filter as "linear luminance >= 0.8 becomes the key colour", while the
  filter keys a light low-chroma ramp too and un-mattes against white. A studio ground at file luminance 0.48–0.64 was
  judged light and the author's #333 was restored on a ~73/255 painted ground (persol "5 colors"). Found only once the
  harness read cross-origin pixels like Safari's extension world (see Tooling). plp-xo/tiles-xo FAILS 0 on both pixel
  paths [WK]; Safari itself [DEVICE].
- **Product grids keyed consistently** (`gridSlot`): a tile is a product when it sits among same-tag/class sibling cards
  of which two or more carry a price (any currency) or schema Product markup; an unpriced campaign photo in the grid
  keeps its colours; alt-text words no longer veto a priced tile [WK].
- **Embedded frames in the Mac bundle no longer stay white** (Patch 30, `standalone.js`): a subframe awaited the native
  tab URL with no bound; now 1.2 s, then the top page / top-most http(s) ancestor / referrer [WK].
- **frame.js never returns silently**: the background reply is bounded at 1.2 s (was 3 s) and the local starter pack
  uses the top-most http(s) ancestor origin and the document base URL for about:blank/srcdoc frames [WK].
- **data-noir-koff** (out-of-view keyed pictures): one reach rule for writes and the observer (half a viewport
  vertically, one viewport sideways), released on theme switch and teardown. Inside a carousel the slides within one
  clip width are shown only once the carousel is touched, scrolled, focused or animates (armed 2 s, judged in that same
  event), so no swipe shows an empty slide and the hidden neighbour no longer re-runs the object filter on every
  repaint. An earlier r14 step (always-on clip reach) raised pdp-xo after-load blocking to 2486 ms; armed reach brings
  it back to r13's cost (18-run medians 1671 ms for both). It is not lower than r13: the rest is software paint in the
  test renderer; the Safari GPU cost is [DEVICE].
- **Colour tokens registered only with `@property`** (Patch 32): Core skipped `CSSPropertyRule`, so a token whose
  value lives in `initial-value` had no mapped variant and a brand button kept its fill under theme-coloured text
  (2.8:1 in sepia/paper). The initial value now maps like a `:root` declaration (4.48 / 6.04) [WK].
- **Coloured text stays as light as Core chose** (Patch 33): a link or other saturated text lifted to a new
  lightness kept its full chroma, fell outside sRGB, and was painted darker by the engine's clip (UA link on the Gray
  theme 3.41:1). Chroma is now cut into sRGB with hue and lightness kept, and on dark themes text that already reads
  light reaches 5:1 against the theme background (frame-reply-edge-xo: all 42 cells pass) [WK].
- **Letterboxed photos**: copy on contain/scale-down bars is judged on the box backdrop, not the picture [WK].
- **Mac bundle pages no longer stay white until a refresh** (Patch 31, `standalone.js` getRemoteConfig): the App
  Extension asked the app for its config once and waited forever; a lost reply left Core off for the whole page (the
  informeddelivery.usps.com "white after a link click" report). It now asks again at 0.6/1.2/1.8/2.4 s and takes the
  first answer [WK mechanism; DEVICE trigger].
- **Navy line-art rings**: no white plate on image or SVG rings on either pixel path [WK]. A CSS-border ring stays at
  Core's quiet border tone (known risk, documented in STATE.md R6).

### Tooling
- **Patch 27 handoff mutant** is checked by an exact JSC assert; the race-dup jobs saw its light gap only when two injections interleaved. **copy_contrast** skips ring and gallery probes instead of crashing on a full sweep.
- **Fixtures for the checks that no longer reached their code**: `shape-copy.html` (copy on inline SVG badges and two
  split promo bars, judged on the rendered pixels in all six themes) reaches svgFill's per-glyph hit test and planSvg's
  light-theme judge: r11-svgfill-textbox and r11-light-theme-shape-copy, which survived since r13, are killed again.
  `gallery-life-xo.html` + `gallery_check.py` (assets from `gen_lifestyle.py`): a product page's main gallery with a
  studio shot, a worn-outdoors photo (blown sky along the top, light sand along the bottom) and a figure on a studio
  seamless; mutants r14-e3-ring-rule and r14-e3-opaque-merge killed.
- **Scripted fixtures are judged at rest**: a fixture that swipes or scrolls marks `<html data-fixture-run="busy">`
  until its last step; the harness waits for it (up to 16 s) and then gives Noir its normal 8 s settle budget, and
  reports the script time apart (`scriptMs`). keyview-xo matrix: 42/42 cells settled (2 did not before).
- `NOIR_PIXELS=extension` in the WebKitGTK harness (disable-web-security) grades the readable-pixel path Safari uses
  (archive C13 / 2026.2.4-r17 lesson). Default stays the tainted structural path; both are run.
- SETTLE_JS skips zero-size frames (they boot when shown); new reveal job `r14-frames-reveal-*`.
- Fixtures: plp-xo (priced grid, color-count labels, editorial tile, letterbox caption); frames-hidden-xo `?reveal=1`;
  rings-and-mail-xo (USPS-like dashboard) with `ring_check.py`; mpa-nav-xo (auto link click to a second page).
- Harness `appext` mock: runs standalone.js as the Mac App Extension (no `chrome`, `safari.extension.dispatchMessage`),
  with `drop` to lose the first N config replies. New runner jobs r14-rings-*, r14-mpa-*, races appext/appext-cfgdrop.
- Mutants added and killed [WK]: r14-key-model (pixel path), r14-p30-standalone-tab, r14-frame-reveal, r14-grid-veto,
  r14-key-label, r14-p31-config-resend, r14-letterbox, r14-editorial, r14-slot-words, r14-key-neighbour, r14-frame-empty. r14-key-release
  survives (equivalent: no observable state differs in the current fixtures).
- legibility-probe.js skips zero-size frames (they paint nothing); the 4 frames-hidden-xo "failures" were text inside
  0x0 frames (r13 identical). The reveal job now also shows a news-article frame and judges it with the probe (16.29:1).
- Mutant harness: copy_contrast.py runs under the system python3 (it needs PIL); a check that cannot run is ERROR, not
  SURVIVED. The 5 copy-over-photo mutants had "survived" the final run only because their check never ran; all killed on
  rerun [WK]. keyview-xo scrolls the page three screens down and back (page state): the slide must hide out of reach and
  show again on return, which only the IntersectionObserver can do; r13-key-reveal killed again [WK]. r14-key-neighbour
  retargeted (its scrollMargin anchor went with armed koff) to the same-task re-judge on arming; killed [WK].
  Final: 46/50 killed. Survivors: r11-p25-runtime-scheme (expected), r14-key-release (equivalent), r11-svgfill-textbox and
  r11-light-theme-shape-copy (survive on r13 0633e1d too: check drift since r11, not an r14 regression; open).
- keyview-xo records a rest state 6.5 s after the swipe: with no interaction the carousel disarms and only the slide in
  view stays painted. Mutants added and killed: r14-key-armed-reach, r14-key-scroll-arm, r14-p32-property-rule,
  r14-p33-text-gamut (JSC), r14-p33-text-floor [WK].
- Fixtures: frame-reply-edge-xo (about:blank + document.write, srcdoc, appended about:blank, a page rewritten by
  document.write, sandboxed srcdoc, javascript: URL) with jobs r14-fedge-{split,dup,late,appext}-{mac,iphone};
  modern-css-xo (light-dark(), oklch, color-mix, relative colour, @property, @layer, nesting, :has(), @container,
  @scope, system colours, background-clip:text, -webkit-text-fill-color, accent-color, mask icon, dialog).
- Themeswitch kvts check counts a slide as near view only inside the carousel's visible box.
- Mutants added: r14-key-armed-reach, r14-key-scroll-arm, r14-p32-property-rule.

## [2026.3-r13] — 2026-12-18 (product page: filter only the pictures that can be seen)

r12 left pdp-xo blocking ~1 s after load in WebKitGTK. This round finds the cause and removes the unchanged work.
Evidence tiers: [WK] WebKitGTK 2.52, [UNIT] static/unit, [DEVICE] needs native Safari, macOS or a device.

### Cause (all [WK])
- WebKit re-runs a keyed picture's whole object filter (about 40 primitives over its box) whenever the engine repaints
  part of it. It does not re-run it on every frame: a small element toggling far from or over the picture every 150 ms
  added no filter runs; one toggling next to it added about two. The repaints come from the engine (tiles, the
  scroller's layer), not from Noir: the generated filter markup copied onto a static page with no extension still
  repaints 2-4 times at ~0.9-1.0 s each.
- A carousel's other slides sit in the same layer as the slide in view. pdp-xo keyed its hidden second shot too, so
  every repaint paid for two filters: main shot alone ~0.51-0.64 s per repaint, main plus the clipped slide
  ~0.95-1.03 s, the clipped slide not painted ~0.59-0.62 s. Swatches cost almost nothing.

### Fixed
- **Keyed pictures out of view run no filter** (`noir-enhance.js` keyWatch/keyInView/onKeyIntersect): a keyed picture
  that is out of view (half a viewport of margin above and below) or clipped by a scroller gets `data-noir-koff`:
  `filter: none; opacity: 0`. An IntersectionObserver (the scroller's clip counts) removes it as the picture comes into
  view, so it is shown keyed and never painted unkeyed (white). Opacity, not visibility: a hidden picture would leave
  the accessibility tree, so VoiceOver could not reach or scroll to it. The key and its out-of-view state are queued
  in the same flush; the attribute is stripped on pagehide teardown and dropped with the observer on a theme switch.
  Without IntersectionObserver nothing is hidden. Works the same on any engine: no hostname or engine branching.
- On-screen output is unchanged: pdp-xo and pdp-eyewear snapshots, r12 vs r13, 0 pixels differ when the page state
  matches (two runs of the same build differ by 690-738 px on a thumbnail that loads late; r12 vs r13 at the same
  state: 0). [WK]
- **Embedded frames stay dark when the background fails or never answers** (found in the r13 full run; also in r12).
  A subframe got Core (`shared.js`) only when `frame.js` asked the background (`injectContentScriptIntoFrame`), so a
  background that replied with failure or not at all left every embedded frame light under a dark page (WebKitGTK
  races `bgfail`, `bgnever` on iframes-xo). Now the manifest loads `shared.js` in all frames. In a subframe the bundle
  only registers a boot function (Patch 29: no module runs, so a hidden or zero-size frame pays the parse alone);
  `frame.js` (now a repo file, forked from r7) boots it, takes the background's starter pack when it answers within
  3 s, and otherwise builds the pack itself (parsed tab and frame URLs, no site assist, as the top frame uses for a site
  with none). The top frame boots at once, as before. The background's executeScript of `shared.js` and its fallback
  injection steps are unchanged; a second copy only re-registers the boot function, and Core boots once per frame.
  Races iframes-xo `bgfail` and `bgnever` now settle with every frame dark [WK]; mutants `r13-frame-local` (no local
  pack) and `r13-frame-core` (shared.js top frame only, as before) killed [WK]. `repack_r8.py` writes the manifest
  (Extension.appex on macOS, the .ipa) and ships `frame.js` under the parity check.
- Cost of `shared.js` in every frame: fixture `frames-hidden-xo` (one visible frame and eight zero-size frames, four
  of them cross-origin), r13 before vs after the frame fix, 12 runs each, cores swapped, medians: load-phase blocked
  334 -> 199 ms, after load 26 -> 25 ms, worst frame 94 -> 93 ms; iframes-xo load 298 -> 234 ms, after load 0 -> 0 ms;
  news-article (no frames) 122 -> 116 ms, 110 -> 107 ms. The static copy costs nothing measurable and replaces the
  background's executeScript of the same bundle. [WK]

### Performance (WebKitGTK, 13 fixtures x 3 runs, three builds rotated over both core pairs, pooled, flash probe off)
| | r7 | r12 | r13 |
|---|---|---|---|
| pdp-xo load-phase blocked (median) | 93 ms | 1,299 ms | 834 ms |
| pdp-xo after load: blocked / worst frame (median) | 8 / 74 ms | 957 / 942 ms | 500 / 571 ms |
| pdp-xo frames over 400 ms after load (per run) | 0 | 2-3 | 2-3 |
| 12 other fixtures after load: blocked (sum of per-page means) / worst frame | 828 / 190 ms | 866 / 194 ms | 836 / 181 ms |
| 12 other fixtures load-phase blocked (sum of per-page means) | 1,289 ms | 1,339 ms | 1,428 ms |
Per-page load-phase spread run to run is about +-50 %. A follow-up on four fixtures with no pictures, where no r13
code runs (native-dark, slow-hydrate, search-results, app-dynamic; 12 runs each, cores swapped): load-phase 203 ms
(r12) vs 213 ms (r13), mixed per page; after load 285 ms vs 260 ms. The load-phase difference above is noise. [WK]
Correction to r12: the r12 "+12 % after load on ordinary pages" came from the flash probe, which samples the page
during the after-load window and inflated every build, r7 included. With the probe off the three builds are within
5 % after load. Perf jobs keep the probe unless `PERF_NOFLASH=1`; the r13 numbers use `PERF_NOFLASH=1`. [WK]

### Added
- Fixture `keyview-xo` and runner suite `keyview` (mac, iPhone, iPad): before and after a carousel swipe, the slide in
  view is keyed and painted, the clipped slide runs no filter and is transparent, both stay visible to the
  accessibility tree. Mutants `r13-key-offscreen` (hidden slide keyed again), `r13-key-reveal` (slide never shown),
  `r13-key-a11y` (visibility back) killed. [WK]
- Runner switches `PERFFX` (fixture list), `PERF_NOFLASH`, `PERF_NORAF`, `PERF_MUTDBG` (mutation, load, stylesheet and
  font event trace in the perf window).

### Verification (final r13 build)
- Full suite: 1,995 jobs (fixtures, cross-origin, races, popup, matrix, legibility, keyview): 0 failing fixture
  elements, matrix 0 failing cells (0/38 per cell), no script errors. Unsettled: only race `iframes-xo-standalone`,
  which runs the old top-frame-only manifest on purpose (same as r12). [WK]
- themeswitch 102/102, ifswitch 36/36 frames on the expected theme, ifstress 1,000 randomized runs 0 stuck. [WK]
- JSC unit suites 16/16. Release `noir-enhance.release.js` has no dev forensics markers; 3-way SHA-256 parity of the
  shipped files (frame.js included) across macOS Extension.appex, Mac Extension.appex and the .ipa. [UNIT]

### Rejected
- Caching the keyed result in a canvas: WebKitGTK has no `CanvasRenderingContext2D.filter`, and `-webkit-canvas()`
  on an img showed nothing. It would also lean on a WebKit-only legacy API. Not verifiable here.

### Open
- pdp-xo still pays ~0.5 s after load and ~0.8 s during load for the one picture in view: WebKitGTK software
  rendering re-runs its filter on 2-3 engine repaints (one ~2 s after load with no DOM, style, font or load event).
  Safari's GPU filter path and its repaint pattern [DEVICE].
- On a fast swipe the incoming slide can be blank for a frame until the observer fires [DEVICE].
- Safari's handling of `all_frames` + `match_about_blank` for `shared.js`, real background failure modes, and whether
  3 s is the right wait before a frame builds its own starter pack [DEVICE].

## [2026.3-r12] — 2026-12-18 (gray header, atomic frame theme switch, product-page repaint cost)

Review of r11 found three open items: the gray theme lifted an author-dark header band to a purple tint behind the theme's
text, a same-origin iframe under sepia sometimes stayed on its first theme, and pdp-xo idled with multi-second frames.
Evidence tiers: [WK] WebKitGTK 2.52, [UNIT] static/unit, [DEVICE] needs native Safari, macOS or a device.

### Fixed
- **Gray theme purple header** (`noir-enhance.js` darkBandTone/darkenToward): a large author band that was darker
  than the luminance at which the theme text keeps 4.5:1, and that Core lifted above it (the tinted header), is
  toned back in its own hue to about 1.35x luminance separation from its parent, never above that ceiling. The gray
  palette is unchanged elsewhere. Gray matrix row 0/7 failing cells (r11: 7/7); probe clean on all fixtures. [WK]
  Mutant `r12-gray-dark-band` killed. [WK]
- **Same-origin iframe stuck on its first theme** (three causes, each instrumented):
  1. A re-injected Core instance in the same window could disable or destroy the live one. Core Patch 28 adds one
     lifecycle owner per window (`__noirCoreOwner`); a stale instance's disable, reload and destroy are no-ops. [WK][UNIT]
  2. A theme switch in a frame kept per-element bases and verdicts and the regions' `queued` flag, so regions that
     were waiting were never re-queued. The switch now drops all theme state and re-queues (idempotent). [WK]
  3. The media IntersectionObserver kept its old entries, so on-screen media copy was never judged again. It is
     re-created on a switch. [WK]
  - Load veil guard: the veil is removed after 30 activation retries. [WK]
  - Stress (no runner waits added): `ifstress` 1,000 runs with randomized injection delays and CPU contention, 0 stuck;
    `themeswitch` 60/60, `tswm` (media copy) 30/30 matched. [WK] Mutants `r12-enhance-root-pin`, `r12-p28-owner`,
    `r12-p28-disable-guard`, `r12-theme-switch-reset`, `r12-switch-queued-reset`, `r12-media-io-reset` killed. [WK]
- **Product page repaint cost** (`noir-enhance.js` buildObjectFilter/growMask): WebKitGTK re-runs an image's SVG
  filter on every repaint, and feMorphology costs O(radius) per pixel, so pdp-xo idled with ~4 s frames. The luminance
  opening and all zone dilations now use feGaussianBlur plus an alpha threshold (constant cost per pixel, at most 3
  steps of sigma <= 8); only the 1-1.5 px rim keeps feMorphology. pdp-xo idle: worst frame ~4 s -> ~1 s, blocked
  ~9.2 s -> ~0.9 s (r7: 0). Lab A/B against the r11 graph, 60 picture x size cells: mean difference 0.14/255, worst
  2.1 % of pixels off by > 32 (it removes an r11 light bar under a crystal bridge). [WK] Mutants `r12-obj-morph-steps`,
  `r12-obj-step-cap`, `r12-obj-soft-floor` killed. [UNIT] Safari's GPU filter path [DEVICE].

- **Matrix coverage: slow-hydrate had no judged text** (`tools/linux/noir_runner.py`): the Noir-off reference was
  probed at 1.5 s, before the fixture's content lands (1.8 s), so no element matched and 42 cells were empty. The
  reference now waits 3.5 s: 32 texts judged per cell, 0 failing. [WK]

### Performance (WebKitGTK, r7 vs r12, 13 fixtures x 3 runs, both core assignments swapped and pooled)
| | r7 | r12 |
|---|---|---|
| Load-phase blocked, 12 fixtures without pdp-xo | 5,689 ms | 5,389 ms |
| pdp-xo load-phase blocked | 252 ms | 1,392 ms |
| pdp-xo after load: blocked / worst frame | 26 ms / 92 ms | 1,102 ms / 1,040 ms (r11: ~9.2 s / ~4 s) |
| After load, 12 fixtures without pdp-xo | 6,417 ms | 7,209 ms |
The after-load difference on ordinary pages is not attributable to r12 code: an ablation (r12 with r7's enhance, r12
with r7's prepaint, 7 fixtures x 4 runs) put all four builds within 3 % of each other, r12-with-r7-enhance highest;
those frames run no extension callbacks. [WK] pdp-xo's cost is the product-picture filter that r7 does not have;
peak memory there is +90 MB over r7 in software rendering, the same as r11's graph (+78 MB). [WK]; Safari [DEVICE].

### Added
- Runner suites `ifstress`, `themeswitch`, `tswl`, `tswm`, `perf`; perf probe (frame gaps, long-frame timeline);
  filter A/B lab (`tools/linux/lab/filter-ab.html`, `filter_ab.py`, `filter_ab_diff.py`); fixture `scheme-xo`.

### Full run (r12, 1,942 WebKitGTK jobs)
- Matrix 6x7: 0 failing cells of 42 (37 fixtures per cell; r11: 8 failing cells). Fixtures, cross-origin, races,
  popup: 0 failing elements. Audit: no new findings except light canvases under the light themes on the new
  scheme-xo fixture, as on every other fixture. [WK]

### Open
- pdp-xo still blocks ~1.1 s after load and ~1.4 s during load in WebKitGTK software rendering (r7 ~0 / ~0.25 s; r7
  does not key product pictures). Remaining cost is the ~45-primitive graph re-run on repaint. [WK]; Safari [DEVICE].

### Dead ends (do not retry)
- `will-change: transform/filter` on keyed pictures (idle blocked time rose to 4.5-5.9 s). Rim via blur steps
  (lab mean difference rose to 1.64/255).

## [2026.3-r11] — 2026-12-17 (one object filter for product pictures, Linux WebKitGTK runner)

Field report on r10 (persol PO3019S, iPhone): the black frame vanished into OLED black, the four swatches sat in white
square plates, ADD TO BAG turned grey. Evidence tiers: [WK] WebKitGTK, [UNIT] static/unit, [DEVICE] needs his devices.

### Fixed
- **Light flash while a page loads** (`noir-prepaint.js`): a load veil (canvas background and theme text colour on
  every element, in the noir-floor layer) covers the page until Core is active and its sheet has painted two frames.
  Not used under light themes, plain text, or on an origin last seen in its own dark mode. Races: 13 of 70 jobs
  flashed light before, 0 after; first dark frame ~100 ms. [WK]
- **Light flash when the scripts run twice** (Core Patch 27, `noir-prepaint.js` `holdForHandoff`): the old WNHost's
  hand-off destroy keeps the shield and veil until the new instance decides; a real destroy is unchanged. Dup races:
  3-6 light jobs per run before, 0 in 3 runs after. [WK]
- **Masthead link darkened over an inline SVG** (`noir-enhance.js` svgFill): only shapes under the text box count. [WK]
- **Harness**: light-grid and 6.5 s flash timeline probes, pixel contrast for text over pictures (glyph box), 6×7
  matrix comparator, origin B served with image re-encoding working (webp/avif routes had returned 500). [WK]
- **Cross-origin product pictures** (`noir-enhance.js`): any format (.webp, .avif, extension-less CDN routes) reaches
  one bounded SVG object filter: luminance opening keys the white backdrop (highlights and thin white strokes survive),
  a soft low-chroma key follows contact shadows and studio floors through three geodesic steps, the un-matte keeps
  shadows dark, a dark neutral tile (theme canvas + 1.1 % luminance) keeps a black frame's silhouette, a hairline rim
  from the object's own alpha. Three size buckets × tile, one `<svg>` per root, deduplicated. No pixel readback, no
  CORS, no crossOrigin. [WK] pdp-xo iPhone/iPad/Mac; [UNIT] graph wiring.
- **Which pictures**: decided from markup (schema.org Product JSON-LD or microdata, og:type product, swatch inside a
  control). Size guides, charts and documents (alt/title/file name) and photos on other pages are left as published. [UNIT][WK]
- **setTimg** is one atomic write (attribute plus custom properties). **authorMultiplied** reads cached layers only (no
  `getComputedStyle` walk). [UNIT]
- **ADD TO BAG**: a large author-black control keeps true black with a theme-text hairline (`data-noir-surface=edge`). [WK]
- **iPad popup blank (only the "Noir" title)**: an iPad popover can report zero touch points, so the r8 platform
  check fell back to macOS and the Mac popover sizing clipped it. Platform now also comes from
  `-webkit-touch-callout` support (iOS WebKit only) and `any-pointer:coarse`; the Mac html/body sizing is off on
  touch hardware. [WK] with emulated iPad navigator; the popover clip itself [DEVICE].
- **iPad compact width**: the popup no longer overflows a 320 px split-view sheet; long labels and values ellipsize. [WK]
- **Native dark-grey sites clobbered (r9 regression)** (`tools/patch_core_engine.py` Patch 23, `noir-enhance.js`):
  measured native dark is back to r8's principled gate (canvas L < .05, light text, ≤ 8 % light viewport); r9's
  L < .0035 had Core re-tone already-dark designs (brand buttons dulled, selected chips lost their state, tinted
  canvases desaturated). OLED black on those pages now comes from a deepen pass that replaces only the page's canvas
  colour with the theme black (html/body and large non-interactive surfaces in that colour); cards, controls, brand and
  state colours are kept. Stand-down publishes the theme (`__noirCoreState.nd`). [WK] six native-dark fixtures incl.
  hydration and a dark→light switch; [UNIT] suite 14; live sites [DEVICE].
- Removed `fixtures/proto-*.html`; fixtures no longer use brand look-alikes.
- **Dark copy over a light hero lightened for 1-3 s** (`noir-enhance.js`): on-screen media hosts are registered when
  their region starts and their copy is judged before the rest of the on-screen walk, then once more after the walk.
  general-classes 42/42 and media-copy 42/42 matrix cells [WK].
- **Copy on badge shapes under light themes (sepia, paper)** (`noir-enhance.js` planSvg): Core recolours the shape
  there too, so the copy is judged against the shape as rendered; the shape stays Core's. media-copy 42/42 [WK].
- **Off-screen image verdicts never ran after the walk** (`noir-enhance.js` runSlice, introduced earlier in r11 and
  fixed before release): with images waiting below the fold the slice loop kept media and image work queued forever
  (perpetual frames, `pending()` never false). Now drained in order; pdp-eyewear settles [WK].
- `__noirEnhance.pending()` (dev and harness): true while enhance still has queued work.
- Harness: steps bound to their job (late timers from a timed-out job no longer probe the next page), URL-mismatch and
  retry, settle on `pending()` in every same-origin frame, CSS canvas propagation in the light grid, translucent scrims
  over media judged as media, xo_server serialises image re-encoding (AVIF stalls). Repack ships popup.css and checks
  popup.js/popup.css/background.js parity. [WK][UNIT]
- Mutants for the batch 5 guards (`r11-offscreen-image-jobs`, `r11-light-theme-shape-copy`): both killed. [WK]
- Full run, batch 5: 1,892 WebKitGTK jobs; fixtures, cross-origin, races and popup clean; matrix 1,504/1,512 results, 34/42 cells fully clean (Gray
  masthead is Core's palette, legible; one intermittent iframe timing flag). [WK]

### Added
- `tools/linux/noir_runner.py`, `xo_server.py`, `assemble_dist.py`, `stage_linux.py`, `run_jsc_node.js`,
  `gen_eyewear.py`, `lab/filter-lab.html`; fixtures pdp-xo, iframes-xo, slow-hydrate, search-box, native-dark-palettes(-nometa), native-dark-wrapper, native-dark-dynamic.

### Dead ends (do not retry)
- Blurred global gates inside the filter (8-bit banding); thin-ink morphology veto (cuts boxes around temples).

## [2026.3-r10] — 2026-12-17 (One Image Model for OLED Black, Engine Ownership Map)

Field report on r9 (persol.com product page on iPhone): product photos boxed in white plates or left as white rectangles, swatch buttons white, and the black brand header rendered grey. Root causes, from reading the engines together:

- The transparent-image engine had two answers for a product on black: leave it (`none-light`, white-backed JPEGs stay white boxes) or give it back its author backdrop (`plate`, a white box). Neither is OLED black.
- Merged SVG filters were defined under `<head>`; WebKit does not resolve a `<filter>` in a non-rendered subtree, so the image painted unfiltered.
- A dark product cutout at thumbnail size read as "flat colourful ink lost on black" and got a white plate.
- Surface separation lifted an author-black header to `#282828` to imitate its light-page contrast.

### Added
- **`stage` and `merge` image verdicts (`noir-enhance.js`)**: cutouts stay on black with a rim light built from the object's own alpha; white/light-backed photos have their backdrop keyed out by an SVG filter with an un-matte, keeping contact shadows dark. Each filter gets its own `<svg>` under `documentElement` (or the shadow root).
- **Core Patch 27 (`tools/patch_core_engine.py`)**: records the author's `multiply|darken|color-burn` in `--noir-o-mbm` before Core rewrites it, so enhance can merge cross-origin photos without reading pixels.
- **Format rules for cross-origin images** (`kindByFormat`): no pixel read, no CORS re-fetch.
- **Object-vs-mark test**: connected components of the opaque mask (`mainBody`, `parts`, `bodyFill`) separate a product cutout from a wordmark.
- Stage-0 prepaint copies of the `stage`/`merge` rules; `verify_all.py` checks for Patch 27, the r10 rules and filter hosting.
- Suite 15 extended: merge on white and `#f6` backdrops, white-shoe and text-screenshot guards, full-bleed photo, dark eyewear cutout → stage, multi-letter wordmark → plate, format rules, filter matrix.

### Fixed
- White plates around dark product cutouts and colour swatches.
- White-backed product photos left as white rectangles on black.
- Author-black large surfaces (header, footer, promo band) lifted to grey; buttons and small controls keep their lift.
- Swatch-classed buttons that hold a product image are no longer treated as colour swatches.

### Verified
16/16 JSC suites under Node; `verify_all.py`; WebKitGTK 2.52 screenshots of the eyewear PDP at iPhone, iPad and desktop sizes, scrolled with lazy images; regression pass over 18 earlier fixture renders. Live sites could not be reached from the cloud VM.

## [2026.3-r9] — 2026-12-17 (Native-Dark Sites Back to OLED Black, r8 Media Scheme Revert)

Field report on r8: worse than r7. Root cause, from reading the three engines together (Noir Core, the enhance/transparent-image engine with the prepaint shield, Safari 27.3 Adaptive Dark Mode):

- r7's `__noirMeasureDark` always threw in `finally{}` (the `adm` scope bug fixed in r8), and `pageHasActiveDarkMode` swallowed the throw. So in the field r7 never stood down on a measured native-dark page: every dark-grey site (`#121212`, `#0d1117`, `#1f1f1f`, `#202124`) went through Noir and came out true black.
- r8 fixed the throw, so the measurement started working, and Noir began standing down on those sites. They stayed dark grey instead of OLED black, and a page could flip from Noir black to its own grey once the measurement ran after DOMContentLoaded. r8's tighter `l/k<=.08` did not change this, because it only looks at light samples.
- Adaptive Dark Mode is not involved on Noir-themed pages: every Noir path declares `dark only` before first paint, ADM leaves dark and `only` schemes alone, and script cannot read ADM's output, so Noir's measurement cannot be skewed by it.

### Fixed
- **Dark-grey native-dark sites left grey, not OLED black — r8 regression (`tools/patch_core_engine.py` Patch 23)**: a measured page now counts as native dark only when its canvas is already OLED black (relative luminance `< .0035`, about `#0b0b0b`), on top of the light-text and `l/k<=.08` viewport checks. Grey dark sites are themed by Noir again (r7 behaviour, now on purpose); true-black sites keep their own rendering, which saves Core's full restyle there. Pages that declare `<meta name="color-scheme" content="dark">` and Site Assist's built-in dark-mode rules still stand Noir down, as in r7.
- **`video, canvas, picture { color-scheme: light only }` reverted to r7's `normal` (`noir-enhance.js`)**: under a `dark only` root it made light islands for media UA colours (controls, letterboxing) and bought nothing, since ADM never runs on a Noir-themed page.

### Kept from r8 (each re-checked)
- Patch 23 `adm` scope fix, Patch 23b `pageConfig` guards, Patch 26 enable()/disable() generation guard, `dark only` declarations (prepaint, enhance, Core Patch 2/25), the per-step background fallback chain, the runtime iPadOS popup platform, the navy-ring fringe rule and the Patch 7 mid-grey text guard.

### Tests & Verification
- `run_jsc_v4_tests.js` Suite 14 (new): runs `__noirMeasureDark` from both bundles on `#000`/`#0a0a0a` (native, stand down) and `#121212`/`#0d1117`/`#1f1f1f`/`#202124` (themed), plus a black canvas with a light viewport (themed); pins the media `normal` rule. 15/15 suites pass under Node.
- `verify_all.py`: pins the OLED-black canvas gate in both Core bundles and the media `normal` rule.
- New fixtures: `fixtures/search-results.html` (search results page: logo, pill search box, chips, ad label, visited links), `fixtures/native-dark-grey.html`, `fixtures/native-dark-black.html`.

---

## [2026.3-r8] — 2026-12-17 (Dark-Check Sheet Restore, Start-Up Race, Adaptive Dark Mode Opt-Out, Fallback Chain Isolation, iPadOS Popup Platform, Navy-Ring Plates, Partial-Dark Stand-Down, Mid-Grey Text)

### Fixed
- **White / light pages that only went dark after a refresh — r7 regression (`tools/patch_core_engine.py` Patch 23)**: `__noirMeasureDark` declared `let adm` inside `try{}`, but `finally{}` read it, so `finally` threw `ReferenceError: adm is not defined` before its loop that re-enables Noir's sheets. Every `style.noir` sheet, `style[data-noir-enhance]` and `#noir-prepaint-shield` stayed `disabled` while `__noirCoreState.active` stayed `true`. Found by tracing `disabled` writes in a real WebKit engine (WebKitGTK 2.52); `adm` is now declared with `off`/`mOff`, and the `finally` block guards each restore separately.
- **Core reporting "on" with every sheet off (`tools/patch_core_engine.py` new Patch 26)**: `rootContainer.enable()` creates the style managers synchronously, and a manager's first style resolve re-enters `updateState()` → `shouldBeEnabled()`. When that (correctly) found native dark and called `disable()`, control returned to `enable()`, which then wrote `__noirCoreState={active:true}` and fired `onState("enable")` over the disable. The same happened when `enable()` was parked on `await <domReady>` and a `disable()` ran meanwhile. `enable()` now takes a generation number, gives up if a `disable()` ran while it waited, and only publishes the active state when the host and its root container are still enabled. Repro: WebKitGTK, `fixtures/native-dark.html`, default `auto` config.
- **Darkened text and controls under Safari 27.3 Adaptive Dark Mode (`noir-prepaint.js`, `noir-enhance.js`, `tools/patch_core_engine.py` Patch 2 and new Patch 25)**: ADM recolours pages it judges light at paint time and skips only schemes that carry `only` (or `light dark`). Noir's dark output said plain `dark`, so ADM could invert it a second time. The prepaint shields, the prepaint meta, enhance's root, control and iframe rules, enhance's active meta, Core's root rule and Core's mapping of author `color-scheme` now all declare `dark only` (plain `dark` first, for engines without `only`); the inverted-PDF rule and `video, canvas, picture` use `light only`.
- **Unhandled rejection on SPA start-up (`tools/patch_core_engine.py` Patch 23b)**: the `pageshow` and `updateTabURLIfNeeded` re-measure called `updateState()` before `pageConfig` existed (`history.pushState` during start-up threw in `shouldBeEnabled`). Both now wait for `pageConfig`.
- **White pages until refresh (`patch_noir_all.py` `build_background` → `background.js`)**: the `webNavigation.onDOMContentLoaded` fallback chain ended in a single `.catch`, so one rejected `executeScript` step (e.g. `allFrames` prepaint on an unscriptable subframe) silently skipped `shared.js`, `main.js`, `frame.js` and `noir-enhance.js`. Each step now settles on its own (`FALLBACK_INJECT_JS`), keeping the r6 order prepaint → shared → (main ∥ frame) → enhance.
- **Blank / broken iPadOS popup (`patch_noir_all.py` `build_popup_js` → `popup.js`)**: upstream popup module `8816` hardcodes `CURRENT_PLATFORM:"macOS"`, and the `.ipa` ships that popup, so iPad rendered `#container.Mac` and took Mac-only branches (the r6 timeouts only masked this). The popup now detects iOS/iPadOS at runtime (`iPhone|iPad|iPod`, or `MacIntel` with `maxTouchPoints > 1`). Core's own `8816` copy is left alone on purpose: its only platform branch is the iPad `disablePopupIfNeeded` path.
- **White plates on thin dark-navy rings (`noir-enhance.js` `classifyImagePixels`)**: near-black anti-aliased rims around a chromatic ring counted as dark achromatic ink (`achromDarkShare` 0.61), so the ring was plated with `#ffffff`. Dark achromatic pixels that touch a chromatic pixel (8-neighbour) are now treated as fringe and left out of `achromDarkShare`. Separate dark ink still plates; red rings are unchanged.
- **Partial dark sites falling back to light (`tools/patch_core_engine.py` Patch 23)**: `__noirMeasureDark` treated viewports with up to 25% light samples as natively dark and stood Noir down. Threshold tightened to `l/k<=.08`.
- **Mid-grey text darkened on dark backgrounds (`tools/patch_core_engine.py` Patch 7)**: the text-lightness guard only protected `Lr >= .6`, so the mapper's tent curve pulled greys such as `#8c8c8c` on `#000000` from L 0.64 to 0.58. Guard is now `Lr >= Math.min(.6, bgLr + .35)`, so text that already reads light on the dark pole is never darkened.
- **Docs**: `CLAUDE.md` generated-artifact names now `Noir-2026.3-Fixed-macOS.zip` / `Noir-2026.3-Fixed-iOS.ipa`.

### Tests & Verification
- `run_jsc_v4_tests.js`: Suite 9/10 assertions updated; new Suite 12 (fringed navy ring inverts, fringed red ring never plates, dark ink inside a ring still plates, popup platform detection for iPad/iPadOS-desktop/iPhone/Mac, Patch 7 and Patch 23 contracts in `shared.js` and `standalone.core.patched.js`) and Suite 13 (fallback chain settles under every single-step failure and keeps order). New assertions fail on r7 and pass on r8.
- `verify_all.py`: pins the per-step fallback in `background.js` and the runtime platform check in the macOS and iOS `popup.js`.
- `run_jsc_v4_tests.js` Suite 14: runs the extracted `__noirMeasureDark` from both Core bundles against a stub DOM (normal and error path) and asserts every sheet comes back enabled and the ADM probe is removed (the r7 code throws `adm is not defined` here); runs the extracted `WNHost.enable()/disable()` with a container that disables its host from inside `enable()` and asserts the published state stays `active:false` with only a `disable` event; pins Patch 23b, Patch 25 and the `dark only` declarations in prepaint and enhance.
- `verify_all.py`: pins the Patch 23 `adm` scope, Patch 26, Patch 2/25 and the prepaint/enhance `dark only` declarations; the Patch 8 contract accepts the Patch 26 guarded publish.
- **Real WebKit engine (WebKitGTK 2.52, Linux, offscreen)**: `standalone.js` injected at document start (and at document end, to model the fallback path) with a stub `chrome`, on all 14 `fixtures/` pages, black theme and default `auto` config. After r8: 13/13 light fixtures dark with enhance active, 0 unhandled errors, every text control at or above 4.5:1; the only sub-3:1 text left is stroked transparent-fill text and text over photos (intended); `native-dark.html` stands down with `__noirCoreState.active=false`. Before the fixes the same harness showed all Noir sheets left disabled after the dark check, and `active:true` with every sheet off on `native-dark.html`.
- Linux cloud VM (headless): `run_jsc_v4_tests.js` under a Node shim → 14/14 suites pass; `tools/patch_core_engine.py` dry-run on copies of `base_core/` (24 patches, idempotent); `node --check` on all 10 shipped JS files; `py_compile` on the three build scripts; `verify_all.py` static, Core-patch, background-handler and fault-injection sections → pass.
- **Not run (macOS-only)**: full `python3 patch_noir_all.py && python3 verify_all.py` (native JSC, `/Applications` app, `codesign`, `otool`, zip/ipa packaging, 3-way SHA-256 parity), `test_webkit.swift`, and live Safari 27.3 on iOS/iPadOS/macOS.
- **Builds (Linux)**: `tools/linux/repack_r8.py` rebuilt both outputs from the r7 builds (every shipped r7 script matched its r7 repo output byte for byte first): the 8 changed scripts were swapped into both macOS extensions and the .ipa, the dylib, each PlugIns `.appex` and `Patched-Noir.app` were re-signed ad hoc with `rcodesign` and `PATCHED_ENTITLEMENTS`, and `tools/linux/verify_sig.py` (code pages, Info.plist, requirements, CodeResources and entitlements slots, sealed files, nested cdhashes) passed on the result after a fresh unzip. 3-way SHA-256 parity OK on all 6 shipped scripts. `Noir-2026.3-Fixed-macOS.zip` 12,758,082 B (sha256 3404f3e0…a1f), `Noir-2026.3-Fixed-iOS.ipa` 15,419,179 B (sha256 2026c3e3…41e). `rcodesign verify` is not used: it reports CMS errors on any ad-hoc signature, including the Apple-signed r7 app.
- **Still needs a device**: google.com itself (blocked from this VM), Safari 27.3 Adaptive Dark Mode (Apple-only, not in WebKitGTK), tainted cross-origin images.

---

## [2026.3-r7] — 2026-12-16 (Multi-Engine & Adaptive Dark Mode Race Elimination, Textbox Legibility & BODY Surface Fix)

### Fixed
- **Textbox & control legibility (`tools/patch_core_engine.py` Patch 4, `noir-enhance.js`):**
  - Restored `html, body { background-color: ...; }` (non-iframe) and `input, textarea, select, button { background-color: ...; }` in Patch 4 (`WNRootStyleManager`), removing the `textarea, input { background-color: transparent; }` override that bled light/parent backgrounds into inputs and dropped `button`.
  - Extended `noir-enhance.js` (`buildEnhanceCSS()` and `isTextControl()`) to cover `[role="textbox"]` and `contenteditable` editors, and restricted `planSurface()` input flattening to `L.authOwn.a < 0.05 && curD > 1.02 && !L.media` so author-styled inputs and focus `box-shadow`s remain intact.
- **Safari 27.3 Adaptive Dark Mode false-positive disable & `window.load` suppression (`tools/patch_core_engine.py` Patch 23):**
  - Updated `__noirMeasureDark` to check `hasCanv = !!(hb&&hb[3]>.5||bb&&bb[3]>.5)` and fall back empty grid samples to `-1` when transparent (`null===y&&(y=hasCanv?lcv:-1)`), preventing `color-scheme: light dark` pages with transparent `html`/`body` from falsely disabling Noir.
  - Removed the `4000ms` `__noirNDLightAt` suppression on `window.load`, keeping only a `150ms` dedup guard (`__noirNDAt`).
- **`BODY` missed-surface fallback, `adoptedStyleSheets` sync & slow-startup shield timeout (`noir-enhance.js`, `noir-main-bridge.js`, `noir-prepaint.js`):**
  - Updated `planSurface()` and `coreMissedSurface(el, L, p, isBody)` so `BODY` bypasses the descendant media veto and falls back to `themeVars.bg` when Core misses a light `BODY` background.
  - Dispatched `noir-set-adopted-styles` from `Document.prototype.adoptedStyleSheets` and `ShadowRoot.prototype.adoptedStyleSheets` setters in `noir-main-bridge.js` when `hasNewPageSheet && !noirHelperReady`.
  - Extended `verifyNoirOrRelease()` timeout in `noir-prepaint.js` from `4000ms` to `8000ms` for slow extension startup.

### Tests & Verification
- Added Suite 11 to `run_jsc_v4_tests.js` covering Patch 4, Patch 23, `noir-main-bridge.js`, `noir-prepaint.js`, and `noir-enhance.js` fixes.
- `python3 patch_noir_all.py && python3 verify_all.py` -> exit 0 (`11/11` JSC v4 suites, fault injection, 7-file syntax OK, static & Core patch contracts, 3-way SHA-256 parity across `Extension.appex`/`Mac Extension.appex`/`Noir-2026.3-Fixed-iOS.ipa` (`15,417,711` B), `Noir-2026.3-Fixed-macOS.zip` (`12,740,958` B), `codesign --verify --deep --strict`).
- Sandbox-blocked: `test_webkit` runtime (`WKWebView` `WebContent` XPC) and live macOS/iOS/iPadOS Safari verification.

## [2026.3-r6] — 2026-12-16 (iPadOS Blank Popup Fix, Partial Dark-Mode / `radiopaedia.org` Light-Mode Fix & Full-Stack Reliability Audit)

### Fixed
- **Blank Noir popup on iPadOS (`patch_noir_all.py`: `build_popup_css`, `build_popup_js`, `build_background`):**
  - Removed `body:has(#container.Mac.webExtension.initializing){opacity:0;pointer-events:none}` from `popup.css`, which hid the entire `<body>` (including Vue's `LoadingSheet`) whenever `isReady === false` (affecting iPadOS too because upstream module `8816` hardcodes `CURRENT_PLATFORM: "macOS"` -> `#container.Mac.webExtension`).
  - Added `__noirFindActiveTab(cb, needUrl)` multi-tier tab lookup in `background.js` (`active+currentWindow` -> `active+lastFocusedWindow` -> `active` -> any tab with `.url || .pendingUrl`) across `getActiveTabURL` (`c(e)`), `sendMessageToActiveTab`, `getBrowserPrivateModeActive`, `setActiveTabIcon`, and `getNumberOfTabsInWindow` for iPadOS Stage Manager / Split View / popover focus.
  - Hardened `popup.js`: wrapped `getLocalConfig()` in `try/catch` + `lastError` guard, added a `1200ms` timeout to `awaitConfig()`, wrapped `prepareForDisplay()` (`getActiveTabURL` + `getBrowserPrivateModeActive`) in `try/catch` with an `800ms` `isReady` safety timeout and fallback `loadPageConfig()`, and wrapped `loadPageConfig()` in `try/finally` so `this.isReady = !0` always fires.
- **Inconsistent light-mode rendering on partial dark-mode sites (`tools/patch_core_engine.py` Patch 5 & Patch 23, `patch_noir_all.py` `build_background`):**
  - **Patch 5**: Removed the blind `else if(this.status.wnStyleContainsDarkModeStyling){dyn_v=!0;}` bypass so pages with partial `@media (prefers-color-scheme: dark)` rules (such as `radiopaedia.org` or embedded widgets) must pass `__noirMeasureDark(_mc)` instead of falsely disabling Noir.
  - **Patch 23 (`__noirMeasureDark`)**: Changed `ft` from boolean `!!(fg && L(fg) > .35)` (where 1 stray white button flipped `ft = true`) to a counter `let ft = (fg && L(fg) > .35) ? 2 : 0;` requiring `ft >= 2`, and composited translucent wrappers (`c[3] > .5`) against `lcv` (`c[3] >= .98 ? L(c) : c[3] * L(c) + (1 - c[3]) * lcv`) instead of dropping `alpha <= 0.85` to dark `lcv`.
  - **`background.js` fallback injection**: Serialized `noir-prepaint.js` -> `shared.js` -> `Promise.all([main.js, frame.js])` -> `noir-enhance.js` in `onDOMContentLoaded` so `shared.js` always defines `window.WNHost` before `main.js`/`frame.js` run.
- **`pruneIntervalId` observer leak (`noir-enhance.js`):** Guarded `setInterval` creation in `startObservers()` and cleared `pruneIntervalId` in `teardownAll()`.

### Tests & Verification
- Updated Suite 9 (`Patch 5` & `Patch 23` `ft >= 2` / `c[3] > .5`) and added Suite 10 (iPadOS `popup.css`/`popup.js` + `background.js` `__noirFindActiveTab` & sequential injection) in `run_jsc_v4_tests.js`.
- `python3 patch_noir_all.py && python3 verify_all.py` -> exit 0 (`10/10` JSC v4 suites, fault injection, 7-file syntax OK + `background.js`/`popup.js` JSC syntax OK, static & Core patch contracts, 3-way SHA-256 parity across `Extension.appex`/`Mac Extension.appex`/`Noir-2026.3-Fixed-iOS.ipa` (`15,417,474` B), `Noir-2026.3-Fixed-macOS.zip` (`12,740,452` B), `codesign --verify --deep --strict`).
- Sandbox-blocked: `test_webkit` runtime (`WKWebView` `WebContent` XPC) and live iPadOS/iOS/macOS Safari checks.

## [2026.3-r5] — 2026-12-15 (Fix darkened text/links on dark-styled pages & macOS 27.3 Safari)

### Fixed
- **`WNColorMapper3.mapText` darkening already-light text (`tools/patch_core_engine.py` Patch 7):**
  - Upstream `mapText`'s `q(Lr)` tent curve (peaking at `Lr = 0.8`) mapped already-light colors (`Lr >= 0.60` such as `#bdc1c6`, `#8ab4f8`, `#e8eaed`) down to dark muddy tones (`#585858`, `#3c629f`, `#bcbcbc`). Updated `Patch 7` so on dark themes (`bgColorPole.Lr <= 0.5`), when `tc.Lr >= 0.6` and `_out.LCha.L < tc.oklch.L`, `mapText` preserves the input `L/C/h` (retaining `0.15..0.72 -> 0.72` alpha rescue).
- **Native-dark viewport light-text fallback (`tools/patch_core_engine.py` Patch 23):**
  - Updated `__noirMeasureDark` so a non-light `body` color (`L <= 0.35`) no longer aborts the `5x5` viewport check; instead, sampled `elementsFromPoint` elements are checked for `L(color) > 0.35`.

### Tests & Verification
- Added Suite 9 to `run_jsc_v4_tests.js` verifying `Patch 7` light-text preservation and `Patch 23` viewport light-text detection.
- `python3 patch_noir_all.py && python3 verify_all.py` -> exit 0 (`9/9` JSC v4 suites, fault injection, 7-file syntax OK, static & Core patch contracts, 3-way SHA-256 parity across `Extension.appex`/`Mac Extension.appex`/`Noir-2026.3-Fixed-iOS.ipa` (`15,416,974` B), `Noir-2026.3-Fixed-macOS.zip` (`12,739,463` B), `codesign --verify --deep --strict`).
- Sandbox-blocked: `test_webkit` runtime (`WKWebView` `WebContent` XPC) and live macOS 27.3 Safari check.

## [2026.3-r4] — 2026-12-15 (iOS navigation/SPA/bfcache light-mode fix, thin dark-navy ring inversion & background fallback sync)

### Fixed
- **All-white light-mode navigations & bfcache regressions on iPhone Safari (`noir-prepaint.js`, `noir-main-bridge.js`, `noir-enhance.js`, `tools/patch_core_engine.py` Patch 23 & 23b, `patch_noir_all.py`):**
  - Removed `sessionStorage.__noirHostDisabled` cross-page poisoning from `noir-prepaint.js` and `noir-enhance.js`, extended `verifyNoirOrRelease()` to a bounded 4000ms retry when `!window.__noirCoreState`, and added a `pageshow` (`ev.persisted`) bfcache handler.
  - Hooked `history.pushState` and `history.replaceState` in `noir-main-bridge.js` (`__noirMainPatched`) to dispatch `__noir_spa_nav`.
  - Updated `noir-enhance.js` (`activate` bounded retries up to 8 frames when theme vars are not yet ready, unconditional `__noirHistoryHooked` activation on `popstate` + `__noir_spa_nav`, clean `themeKey = ""` reset in `applyPrefsUpdate`).
  - Updated `tools/patch_core_engine.py` (`Patch 23` & `Patch 23b`) to register `pageshow`, `popstate`, and `__noir_spa_nav` in `WNHost.registerObservers()` and reset `__noirNDAt`/`__noirNDLightAt` + re-enforce Noir inside `WNHost.updateTabURLIfNeeded()`.
  - Updated `patch_noir_all.py` (`build_background`) so `background.js`'s `onDOMContentLoaded` fallback injection injects `noir-prepaint.js` and `noir-enhance.js` alongside `shared.js`/`main.js`/`frame.js`.
- **Misplaced `#ffffff` plates on thin dark-navy UI rings (`noir-enhance.js`):**
  - Added `achromDarkShare`, 12-bin `hueBins`/`singleHue`, and `sparseStroke` (`opaqueShare < 0.28`) to `classifyImagePixels()`, and routed `st.sparseStroke && st.singleHue && st.achromDarkShare < 0.15` to `"invert"` in `classify()` so thin dark-navy rings invert cleanly on OLED black without affecting red Alert rings (`"none-light"`) or multi-color/dark-ink thin logos (`"plate"`).

### Tests & Verification
- Added Suites 7 & 8 to `run_jsc_v4_tests.js` (thin dark-navy ring -> `"invert"`, red Alert ring -> `"none-light"`, two-color thin logo -> `"plate"`, `__noir_spa_nav` activation, and `noir-prepaint.js`/`noir-main-bridge.js` invariants).
- `python3 patch_noir_all.py && python3 verify_all.py` -> exit 0 (`8/8` JSC v4 suites, fault injection, 7-file syntax OK, static & Core patch contracts, 3-way SHA-256 parity across `Extension.appex`/`Mac Extension.appex`/`Noir-2026.3-Fixed-iOS.ipa` (`15,416,499` B), `Noir-2026.3-Fixed-macOS.zip` (`12,739,052` B), `codesign --verify --deep --strict`).
- Sandbox-blocked: `test_webkit` runtime (`WKWebView` `WebContent` XPC) and live iPhone Safari testing.

## [2026.3-r3] — 2026-12-14 (Shaded product cutout plate fix, bottom-edge overlay sampling & load-speed optimization)

### Fixed
- **Giant `#ffffff` white boxes (`plate`) on shaded/colored product cutouts & card swatches (`noir-enhance.js`):**
  - Moved the `shaded` check in `classify()` outside `if (st.colour < 0.12)` and routed shaded monochrome & colored product cutouts directly to `"none-light"` instead of `"plate"`/`"invert"`.
  - Added perceptual `Math.sqrt(lum)` 32-bit `lumBins` / `lumLevels` tracking in `classifyImagePixels()` and required `st.lumLevels >= 3 && st.detail >= 0.015 && st.lumDev >= 0.015` in `classify()`, preventing flat 2-color thin-stroke logos (`thin2ColorLogo`) from being misclassified as shaded while keeping 3D eyewear/product cutouts clean on OLED black.
- **Invisible bottom-edge overlay labels on media cards (`noir-enhance.js`):**
  - Expanded `scanMedia()` `yFracs` from 3 rows (`[0.167, 0.5, 0.833]`) to 4 rows (`[0.16, 0.48, 0.78, 0.93]`) so bottom-edge labels (e.g., `"5 colors"`, `"6 colors"`) are reliably sampled and contrast-adjusted.
- **Slow page load & redundant full-document style recalcs (`noir-enhance.js`, `tools/patch_core_engine.py` Patch 23):**
  - Raised `pixelStats()` async `img.decode()` threshold from `65536` (`256x256`) to `524288` (`~724x724`), avoiding unnecessary async decode waterfalls on already-loaded product thumbnails and swatches.
  - `Patch 23` (`NATIVE_DARK_METHODS`) now skips injecting `:root{color-scheme:light only!important}` (`adm`) when `html` or `body` already has an opaque background (`hb0[3] > .5 || bb0[3] > .5`), and records `__noirNDLightAt` to skip the redundant `window.load` sheet-toggle full-doc style recalc when `DOMContentLoaded` already measured an explicitly light opaque page (`!v && lcv >= 0.25`) within `4000ms` (`MutationObserver` and `matchMedia` remain active).

### Tests & Verification
- Updated `navyGlasses` (3-tone shading -> `"none-light"`) and added `thin2ColorLogo` (flat 2-color thin-stroke -> `"plate"`) in `run_jsc_v4_tests.js`.
- `python3 patch_noir_all.py && python3 verify_all.py` → exit 0: 6/6 JSC v4 suites, fault injection, 7-file JSC syntax OK, static & Core patch contracts, 3-way SHA-256 parity across `Extension.appex`, `Mac Extension.appex`, and `Noir-2026.3-Fixed-iOS.ipa` (`15,415,485` B), `Noir-2026.3-Fixed-macOS.zip` (`12,737,027` B), `codesign --verify --deep --strict` OK, and `Patched-Noir.app` bundle identity/dylib/entitlements OK.

---

## [2026.3-r2] — 2026-12-14 (Shaded product cutout photo-negative fix & Safari 27.3 Adaptive Dark Mode harmony)

### Fixed
- **Transparent product cutouts photo-negative inverted (`noir-enhance.js`, `tools/patch_core_engine.py` Patch 17):**
  - `classifyImagePixels()` now detects dark rich hues (`mx > 16 && diff > 10 && diff / mx > 0.22`) so tortoiseshell/amber/dark-green sunglasses and dark-colored products register as chromatic instead of falling below `colour < 0.12`.
  - Added 32-bit `achromLevels` luminance-bin tracking in `classifyImagePixels()` and a shaded-cutout guard in `classify()` (`(achromLevels >= 4 && lumDev >= 0.025 && detail >= 0.008) || (detail >= 0.015 && lumDev >= 0.03)`) so shaded black/gray product cutouts (e.g. Persol `PO3411V`, `PO3406V`) receive an author `"plate"` instead of `"invert"`, while flat monochrome logos/icons keep inverting cleanly.
  - Updated Core `Patch 17` (`WNImageAnalyzerV2._analyzeImage` & `shouldInvertImage`) to track 32-bit `lumLevels` and skip photo-negative inversion when `width > 48 || height > 48` and `lumLevels >= 5`.
- **Safari 27.3 Adaptive Dark Mode timing race & measurement conflict (`noir-prepaint.js`, `tools/patch_core_engine.py` Patch 23):**
  - `verifyNoirOrRelease()` in `noir-prepaint.js` now defers until `window.load` (+300ms) when `!window.__noirCoreState && document.readyState !== "complete"`, preventing premature removal of `#noir-prepaint-shield` and `<meta name="color-scheme">` before Core `WNHost.updateState()` finishes.
  - `Patch 23 (__noirMeasureDark)` now temporarily injects `:root{color-scheme:light only!important}` during its synchronous measurement when the page itself has no `dark` `color-scheme`, forcing Safari 27.3 Adaptive Dark Mode to stand down so toggling Noir ON or re-checking never misreads Adaptive Dark Mode as native dark mode.

### Tests & Verification
- Added `blackSunglasses` and `tortoiseSunglasses` cutout unit tests to `run_jsc_v4_tests.js`.
- `python3 patch_noir_all.py && python3 verify_all.py` → exit 0: 6/6 JSC v4 suites, fault injection, 7-file JSC syntax OK, static & Core patch contracts, 3-way SHA-256 parity across `Extension.appex`, `Mac Extension.appex`, and `Noir-2026.3-Fixed-iOS.ipa` (`15,414,990` B), `Noir-2026.3-Fixed-macOS.zip` (`12,736,058` B), `codesign --verify --deep --strict` OK, and `Patched-Noir.app` bundle identity/dylib/entitlements OK.

---

## [2026.3-r1] — 2026-12-14 (Upstream Noir 2026.3 build 377 migration: OKLCH mapper, macOS & iOS IPA)

Migrated from Noir `2026.2.4-r18` to upstream `/Applications/Noir.app` (`2026.3`, build `377`), backing up the prior app to `/Volumes/Samsung PSSD T9 Media/Noir/backups/Patched-Noir.app.20261214.bak`.

### Core (`tools/patch_core_engine.py`)
- **Adopted `WNColorMapper3` (Patch 1)**: Replaced the legacy `WNColor._modifyBGHSL` override with upstream's OKLCH perceptual color mapper (`WNColorMapper3.mapBG`, `WNColorLCH`), which maps `#ffffff -> oklch(0.000 0.000 0.0 / 1)` (`#000000` OLED) with smooth surface tiers and significantly cleaner Sepia/light themes while keeping legacy `WNColorMapper` as fallback.
- **Patch 2 (`WNStyleDeclaration._parseDeclaration`)**: Updated regex to match and preserve `this.theme.isDarkTheme ? "dark" : "light only"` for `color-scheme` while keeping `background-clip: text` / `url()` mask foreground polarity and protected-SVG guards.
- **Patch 7 (`WNColorMapper3.mapText`)**: Migrated low-alpha (`0.15..0.72 -> 0.72`) text rescue to `WNColorMapper3.mapText` on dark themes (`bgColorPole.Lr <= 0.5`).
- **Patches 3–24**: Verified all remaining anchors (`3, 4, 4b, 4c, 5, 6, 8..24`) against `2026.3` `base_core/shared.core.js` (247,041 B) and `base_core/standalone.core.js` (1,340,404 B).

### Packaging (`patch_noir_all.py`, `verify_all.py`)
- Updated outputs to `Noir-2026.3-Fixed-macOS.zip` (12,727,152 B) and `Noir-2026.3-Fixed-iOS.ipa` (15,413,549 B).
- Added `build_popup_html()` to inject `<script src="./js/noir-diag-bar.js"></script>` into `popup.html` for both macOS extensions and iOS `.ipa`.
- Synced `2026.3` `dist/content/main.js`, `dist/content/frame.js`, `dist/popup/js/popup.js`, `popup.css`, `popup.html`, and `background.js` into `Noir-2026.3-Fixed-iOS.ipa` while preserving iOS `manifest.json` icon paths and setting `"version": "2026.3"`.

### Verification
- `python3 patch_noir_all.py && python3 verify_all.py` → exit 0: JSC 6/6 + fault injection, 7-file JSC syntax OK, static contracts & Core patch contracts OK, 3-way SHA-256 parity across `Extension.appex`, `Mac Extension.appex`, and `Noir-2026.3-Fixed-iOS.ipa`, `unzip -tq` archive integrity OK, `codesign --verify --deep --strict` OK.
- `noir-enhance.release.js` `parseColor` verified in JSC on `WNColorMapper3` `oklch(...)` outputs.
- Note: `test_webkit` compiled cleanly (`swiftc -O`), but runtime execution in the agent sandbox is blocked by macOS Seatbelt (`WebContent` XPC denial); run `./.build/test_webkit "$PWD"` in host Terminal and verify on-device iPhone sideload + live Safari.

---

## [2026.2.4-r18] — 2026-12-08 (live sweep clean: harness stalls, cascade truth, composed backdrops, starvation)

r17 ended with 4 live sites that never finished capturing and 21 text / 12 image flags on 27 valid sites. r18 found
the stalls were the harness (a keychain dialog per rebuild), then fixed every remaining engine flag at its model.

### Harness (`test_webkit.swift`)
- **No keychain prompts**: `NavWaiter` supplies the WebCrypto master key (`_webCryptoMasterKeyForWebView:`). The
  ad-hoc-signed binary was a new keychain client on every rebuild, and pages that store CryptoKeys (npr, guardian, bbc,
  ars) waited on a macOS "allow access" dialog until the capture timed out. Root cause of every r16/r17 "capture hang".
- `NavWaiter.wait` is cancellation-aware: the 25 s load watchdog really ends a page that never fires didFinish.
- Text occlusion: graded only on its visible run (10-point hit row); `pointer-events: none` copy counts as covered only
  under a fixed / sticky layer that does not contain it. Capture validity: content height = Range union of the
  content-bearing app root (MDN, apple shop, zara no longer flagged invalid).
- native-dark gates (Patch 23), image `mk` masks recorded.

### Core (`tools/patch_core_engine.py`, 24 patches)
- **Patch 23**: native dark measured after mount; Core stands down on pages already dark (tailwindcss.com).
- **Patch 24**: single-alias variable variants are emitted without a var() fallback (exact; consumers fall back the
  same way). persol root-variable restyle median 985 → 780 ms (paired, 7 sets).

### Engine (`noir-enhance.js`)
- **Scheduler starvation**: post-paint hops and catch-up slices run as MessageChannel tasks with a rAF fallback; a
  page whose own task backlog starves every task source gets its catch-up slices inside the next frame (each ≤ 2.8 ms,
  together ≤ 20 % of the page's own long frame). Zero-area regions sort last; on-screen image verdicts first.
- **Cascade truth**: a colour write of ours that is not what paints (a layered `!important` rule — Core's own site
  rules — or a base taken mid-transition) is dropped and latched; text is judged on the real paint (guardian CTA).
- **Composed backdrops**: `parentOf` follows `assignedSlot`, so slotted copy is planned on the web component's shadow
  surface (etsy price badges in `clg-signal`).
- **Failed url() media**: a background url() that never loads (url("") → the page itself) is not media; stale
  over-media verdicts on it are dropped and it is never scanned as media (twilio heading navy on black → white).
- **Inherited base colours follow their parent**: an override's base taken from an inherited colour is re-taken when
  the parent's colour changes (Core recolours inline author colours asynchronously: airtable headings were stuck on an
  adapted 85-grey planned against the pre-Core dark ink; now Core's 231).
- **Glyph-capped lifts**: a small control's separation lift stops where its own currentColor icon would drop below
  min(author glyph contrast, 3:1) (npr play button 1.9 → 3.1:1).
- **Foreign negative that loses the copy** (`negativeLosesCopy`): a full invert over a dark backdrop painted outside
  it, with no media, is removed (`uninvert`) when it hides more copy than it keeps (apple shop cards).
- Fill model for solid-gradient surface fills Core could not read (`--noir-enh-fill`); external-sprite icons inked by
  coverage (`data-noir-timg="ink"`); sibling media stop at an opaque layer of the copy's own chain.

### Verification
- `test_webkit` **147/147** (release bundle byte-identical to the shipped `standalone.js`); new gates: media-copy
  pixel cases for the npr-style glyph control, slotted web-component price badges and copy on `url("")`;
  `gemini/bfcache-back-restores-theme` now compares Noir's state with the first visit (example.com ships native dark).
- Legibility full: 15 fixtures × 42 combos, **0 regressions**. JSC 6/6. `verify_all.py` exit 0 (3-way SHA parity,
  archive integrity, codesign deep strict).
- Live sweep, 39 sites, extension pixel path (`.build/r18/sweep.txt`): **38 valid, 0 hangs** (r17 baseline: 27 valid,
  4 hangs, 21 text / 12 image flags). Three r18 sweeps: 16/5 → 5/2 → 7/2; every remaining flag inspected — runs at
  different frames of rotating or animating content (shopify carousel, tailwind curve draw, dropbox blur-in, spotify
  promos, airtable photo late in one run), atlassian's text is 1.6:1 without Noir (fade-in placeholder).
- Perf, paired ×2 vs r17 (`.build/r18/perf_*`): persol, react.dev, airbnb unchanged (p95 18–19 ms, 0 long frames);
  yahoo / dailymail swing ±800 ms between runs of the same bundle (no consistent difference; architectural, as r17).

## [2026.2.4-r17] — 2026-12-07 (real pixel path, unified sampler, append-only CSS-in-JS, viewport-first)

r16 was verified in a harness that could not read cross-origin `<img>` pixels, while Safari's extension world can.
The engine's main path (pixel evidence) had therefore only been graded on its structural fallback. r17 closes that
gap first, then fixes what the real path exposed.

### Verification (harness, `test_webkit.swift`, `tools/capture.py`)
- **Extension pixel path**: captures default to `NOIR_PIXELS=extension` (WKWebView `webSecurityEnabled=false` = Safari's
  extension world reading cross-origin rasters); `tainted` still grades the structural fallback. Every capture records
  `pixelPath`.
- **Image-ink metric**: internal 1st/99th-percentile luminance contrast inside each on-screen image, masked by a 10×8
  hit-test grid (only cells where the image itself is on top; corner cells skipped for rounded clips). A regression is
  with < 0.7 × min(without, 3) where without ≥ 2. Overlaid price pills and rounded card corners no longer read as ink loss.
- **New gates** (`runPixelGates`, also `NOIR_GATES_ONLY=pixelGates`): `fixtures/media-copy.html` (price pills, copy on
  shapes / badges, transparent logo row, scrimmed hero, CSS-background panel, glyph icons, an SVG logo under a foreign
  negative, chips) × extension and tainted paths × black/smart and gray/studio-gray, with no text or image-ink
  regressions. `fixtures/cssom-heavy.html` (emotion-style speedy sheet: 2,000 rules, then 25-rule bursts every 120 ms)
  gates long frames ≤ 3 and that appended rules are themed.
- `verify_all.py`: Stage-0 prepaint `img[data-noir-timg]` rules must equal enhance's (8 verdicts, identical declarations).
- `legibility-probe.js`: text whose hit stack shows a painted SVG under it is over-media, whether the SVG is hit
  directly or inside a hit shadow host. The DOM cannot composite filtered or shadow-root fills, and it had measured
  "Gifts under $25" against the page in both runs. That copy is graded by rendered pixels. A pixel-graded fixture
  (`media-copy`) meets the coverage gate with ≥ 10 DOM-measured texts.

### Engine (`noir-enhance.js`)
- **One sampler**: `samplePlaced` draws every raster the engine reads (`<img>`, CSS glyph images, CSS-background media)
  into the shared 64×32 canvas. Taint is recorded per origin in one place (`urlTainted`), and the three copies of
  canvas setup and taint handling are gone.
- **Copy on its own backdrop**: an image or SVG shape with copy laid over it (`copyOver`: direct-text elements of the
  media's container whose glyph box mostly lies on it and paints after it) is that copy's backdrop. It stays as drawn
  (images), or is kept dark like every surface (SVG shapes, `flip`), and the copy is judged against it. CSS-background
  media is sampled (`bgImage` + `bgPlace`) and copy inside it counts as over-media. Glyph boxes use the text's line
  boxes (`textRect`), not a flex container's box.
- **Over-media policy**: the floor is min(AA, contrast without Noir), from `mediaSample` returning both the rendered and
  the author's luminance range. In order:
  1. The author's pairing wins when it is clearly more legible.
  2. Otherwise Core's colours stay when they meet the floor.
  3. Only media Noir changed (dimmed / flipped / plated) can get a third, adapted colour.
  4. With unknown pixels the author's pairing is used, except on a bridge-darkened canvas.
- An adapted colour that reaches the floor is always taken; before, it also had to gain more than 0.3:1, which skipped
  small but needed steps such as 4.27 → 4.5.
- **Exact flip model** (`flipRGB`): Noir's `invert(1) hue-rotate(180deg)` is modelled with the sRGB filter matrix,
  matching WebKit's paint (#ffdd65 → rgb(70,36,0)), instead of a plain negative. It is used by SVG fills, image
  sampling and the `uninvert` test.
- **`uninvert`**: a foreign negative on an SVG (Core site data `filter: invert(100%) hue-rotate(180deg)`) over fills Core
  already recoloured as ink flipped the ink twice. When the negative is what loses the ink, it is removed (rei logo: image regs 2 → 0).
- **Group fallback**: only a member judged on the same flipped backdrop vouches for unreadable siblings. A self-backed
  ghost logo on its own dark tile no longer spares the dark logos next to it a plate.
- **Scheduler**:
  - The first pass is viewport-first: queued regions are sorted by viewport distance, and image jobs or media scans
    wait while on-screen regions are pending.
  - `onRegionIntersect` no longer forces a computed-style read per region (persol: ~5k forced reads, ~180 ms).
- Dead code removed (`rgbToHsl`, `LEVEL`, `glyphReadable`); one shared `INVERT_RE`.
- Stage-0 prepaint gains the `wash` and `halo` rules, so the first paint matches enhance for all 8 verdicts.

### Core (`tools/patch_core_engine.py`, 22 patches)
- **Patch 22 — append-only CSS-in-JS sheets themed incrementally**: every `insertRule` burst re-translated the whole
  sheet and rewrote Core's managed copy (O(N) delete + insert). An identity check on the already-themed rules now
  translates only the appended ones and appends them, falling back to the full resolve on any other change.
  `cssom-heavy.html`: long frames 48 in 3.5 s → 0 (worst 103 → 39 ms), with identical theming (120/120 cards, 3,250 rules).

### Measured (2026-12-07)
- Targeted live captures, extension path (airtable, spotify, shopify, hubspot, tailwind, rei, target, dropbox, coinbase):
  r16 17 text / 9 image regressions → r17 10 / 5. The remaining text flags were inspected:
  - looping-video backdrop measured in different shots (spotify);
  - carousel and promo items with no engine record (airtable, hubspot);
  - shopify animated carousel back-cards;
  - tailwind native-dark swatches (see open items);
  - target animated stacked labels.
- `media-copy.html`: r16 5 text / 1 image regression → 0 / 0 on both pixel paths.
- First-pass lag (settle bench, first-screen elements): no difference r16 ↔ r17.
  - persol p50 ≈ 5 s / p95 ≈ 9.5 s; ikea p50 ≈ 1.3–1.7 s.
  - Persol is frame-starved by the page itself: 35 long frames / 5.6 s without Noir, Core-only ≈ 7.8 s. Enhance got
    172 slices in 15 s (894 ms total).
- `test_webkit` full: **144/144** gates (incl. 6 new r17 gates). `--legibility full`: 15 fixtures × 42 combos →
  **0 regressions**. Coverage on every pre-r17 fixture equals r16's; media-copy is 35 %, the rest being pixel-graded.
  JSC 6/6. `verify_all.py` exit 0 (3-way SHA parity).
- `--perf urls-perf.txt` (report-only, release bundles, scroll p95 without → with Noir; repeated paired runs):
  - stripe, ikea, wikipedia and mui are flat on both builds.
  - airbnb: flat in 3 of 4 r17 runs; one outlier per build (r17 +38, r16 +43 ms).
  - dailymail: r17 +4 / +16 ms vs r16 +377 / +33 ms.
  - reddit: about +20 ms on both.
  - yahoo: +224 / +510 ms for r17 vs +163 / +320 ms for r16. This is architectural (its own per-frame mutations
    restyled over Core's sheets), and its no-Noir baseline swings 58–102 ms between runs.
  - No consistent r17 ↔ r16 difference beyond that noise.

### Open
- tailwindcss.com: a natively dark site is re-darkened by upstream Core after mount (Core never disables once mounted;
  native-dark detection runs at `document_start` before `<body>`). Swatches are flattened.
- target "Ask Target" stacked animated label (~3.1:1); shopify decorative carousel back-cards.
- Real-Safari check pending: studentbeans search overlay, unidays spinner (iOS), atlassian, persol.

---

## [2026.2.4-r16] — 2026-12-07 (v4 engine: Core owns every colour, enhance decides only what CSS can't)

`noir-enhance.js` rewritten (7,040 → 2,655 lines; 75 → 7 owned attributes). r15 had accreted per-symptom
attributes and context guesses whose interactions caused the regressions the last rounds kept patching. v4 keeps
Core Noir as the single colour authority. Enhance runs small explicit models over ≤300-element regions planned near
the viewport, with post-paint read slices ≤2.8 ms and writes flushed at slice end.

### Engine models (`noir-enhance.js`)
- **Text floor**: every text ≥ min(author contrast, 4.5 / 3.0), hue-preserving; strict after channel rounding (the old
  0.5 % slack let a Gray-theme `-webkit-text-fill-color` trap sit at 4.48:1; picks now aim 1 % over).
- **Transparent images**: continuous pixel evidence → invert / author plate, one verdict per visual group, nothing
  boxed behind motion. New: light translucent glass drawn for a white card (UI screenshots: band `rgba(235,239,244,.72)`
  turned mid-grey, L 0.41) is pixel evidence for the author plate (`drift`); dark soft shadows are not.
- **Text over media**: author colour and scrims kept unless a pixel sample proves better. New: re-judged on scroll
  idle when the media's own opacity / brightness chain changes (scroll-driven classes change no observed attribute;
  dimmed sticky media copy was left inked dark, 2.33:1 → 5.90:1).
- **Surfaces**: separation capped at 3:1 of the author's; flattening behind motion; text controls one surface with
  their container. Light themes (Sepia, custom light) keep Core's poles — enhance only restores swatches there.
- **Model 6 — pseudo ink marks** (`data-noir-ink`): small / thin / masked empty pseudos keep min(author separation, 3:1);
  over media the author paint; the judge reads Core's paint under our own (no ping-pong on re-plans). Control borders
  over media return to the author colour (Core turned a cream CTA outline dark olive on a dark photo: 2.22 → ≥3:1).
- **Model 7 — CSS glyph images**: url() backgrounds on text-less boxes / empty pseudos / knockout text (sprite logos,
  rail arrows, product cut-outs). Drawn for the author's light backdrop that Core darkened: hue-preserving invert only
  where the visible sprite region's ink vanishes (unreadable pixels: backdrop polarity alone); never a plate. Knockout
  text no longer inverts art that already reads (amber 3.05 → passes ≥4.5). Original mode tags `keep`. A glyph Core
  had already photo-negatived (its inline-image manager won the race) shows the author's inline image again.
- **Swatches**: gradient / two-tone swatches restore the author's image (`data-noir-swatch="g"`, max channel error 202 → ≤24),
  keyed on the author gradient (`--noir-o-bi`) rather than Core's current composite (a late-mounted row lost its tag
  when its `transitionend` re-plan caught Core mid-restyle).
- **Washes**: decorative page-sized light, smooth, achromatic images dimmed (curvature metric, not first difference).

### Capture-driven fixes (paired v4 / r15 captures over `tools/bench/diverse.txt`)
- **Copy over media must lie mostly on the media** (≥50 % of its text box): hit-testing reaches an element through its
  pseudo boxes (stretched-link `::after` over a whole card) and a paragraph's last line can graze an illustration —
  rei category labels and the khanacademy intro were inked with the author's dark colour on black (1.16:1). The layer
  chain is composed / slot-aware (etsy shadow-DOM price pills, target buttons); pairs that stop overlapping are released.
- **Author colour through an invalid `var()`**: `color: var(--x)` with `--x` invalid at computed-value time inherits,
  but Core's mirrored `--noir-o-fg` became empty → black. Empty now inherits the nearest ancestor's (Bootstrap
  `--bs-heading-color: inherit`; patagonia hero headline black on a photo, 7.99 → 2.5).
- **Fixed overlays in collapsed wrappers are planned**: a 0-px static parent of `position: fixed` content (cookie
  banners mounted at the end of `<body>`) was observed at the page bottom and never planned; such regions now observe
  their children, like `display: contents` (hubspot white buttons lost all separation on the dark banner).
- **Enhance rules outrank author ID chains**: the document prefix carries eight ID weights on `:root` (was two); a
  4-ID `!important` author rule (rewritten by Core) kept hubspot's lifted cookie buttons black. A surface the author
  drew as one with its parent, split only by our own lift of that parent, now follows it (`flat`; no two-tone banner).
- **Motion**: a finished finite entrance animation (kept by `fill: forwards`) no longer counts as motion;
  `animationend` re-plans, and patch re-plans drop their subtree's cached layers.
- **Hue-preserving surface lifts**: a chromatic card Core darkened too close to the page is lifted along its own hue
  toward white instead of replaced by neutral grey (apple.com dark-purple cards turned grey 40,40,40 → 67,17,79).
- **Sibling media under images**: a positioned photo / video sibling painted under a logo is its backdrop — an
  unreadable cross-origin white logo no longer gets the card's placeholder grey as a plate (airtable ebay logo).
- **Copy under an inverting filter is Core's**: Core's site rules invert card overlays (apple.com
  `.rf-ccard-content-info`) so its light text reads dark over light art; the media model inked that copy with the
  author's dark colour, which the filter then flipped back to light (Apple Shop "Ways to save" 16.83 → 1.31). Text whose
  ancestor carries an inverting filter (not one of ours) is left to Core by both the floor and the media model.
- **Plates re-judge their copy**: a plate change re-queues the image's text-over-media scan, and a scan of media not
  laid out yet (lazy art, 0 px) no longer marks it scanned for the generation.

### Core (`tools/patch_core_engine.py`, 21 patches)
- Patch 19 also exports author gradient images (`--noir-o-bi`) and borders (`--noir-o-bd`), registered non-inheriting.
- Patch 21: realm-independent inline-style scan / declaration check (frame and srcdoc documents keep their Core tags).
- Patches 4b/4c/6/9 selectors reduced to the v4 attributes.

### Closed shadow roots
- Light themes: the bridge's `card`/`base` tags had no rule (the light-theme CSS branch returned before them) — closed
  roots stayed white on Sepia.

### Tests
- `test_webkit.swift`: r8–r15 attribute gates converted to rendered-pixel outcomes (contrast, separation, legibility,
  nothing boxed behind spinners; `Vis` helper); general-classes probe in the default run; partial runs
  (`NOIR_GATES_ONLY=auditRound,bgCutouts,closedShadow,…`) write `.build/webkit_partial.json`. The r13 ring negative
  control no longer demands a lift of a ring invisible without Noir too (no legibility requirement).
- `run_jsc_v4_tests.js` replaces v2/v3/torture-grader JSC suites (6 suites; classifier now covers glass/shadow drift).
- `fixtures/general-classes.html` + `general_probe.js`: inherited author colour through an invalid var() over a dark
  photo, a fixed banner in a collapsed wrapper far below the fold, and a cross-origin white logo over a sibling photo
  (served by the harness's `noir-ext://fixtures/` origin). Each new check fails on a mutant without its fix.

### Verified
- `test_webkit` default: **134/134** (audit-round 63/63, bg-cutouts 3/3, sepia closed shadow, 3× stability).
- `run_jsc_v4_tests.js` 6/6; `verify_all.py` exit 0 (static contracts, 3-way SHA, archives, codesign deep strict).
- Settle bench (2-sample mean ms, Core-only / v4 / r15): persol 9575/11038/13912, nike 3430/3580/6252, yahoo
  5088/5992/6413, ikea 1860/2870/4741, verge 4830/5366/6644, bestbuy 4254/4300/5820, github 1942/2223/3040.
- Legibility full matrix (6 themes × 7 modes × antiSmear/hdrLimit = 42 combos) over 12 fixtures + torture page:
  **26/26 gates, 0 regressions** (528 text boxes; coverage 79–100 %).
- Paired captures (v4 vs r15, black/smart) over 35 sites of `tools/bench/diverse.txt`; after the capture-driven fixes:
  rei 15 → 0, etsy 2 → 0, patagonia 1 → 0, khanacademy 1 → 0, duolingo 2 → 0, warbyparker 2 → 0, hubspot 1 → 0
  (carousel timing), Apple Shop 30 → 6 (r15: 12; the remaining 6 are also flagged in r15). Pre-existing in r15 too:
  target "Ask Target", atlassian (author 1.62:1), tailwind, shopify decorative back-cards. Harness hangs in both
  bundles: bbc, guardian, ars, npr; zara / uniqlo / apple shop carry the INVALID_CAPTURE flag (0-px main / 403).

---

## [2026.2.4-r15] — 2026-12-01 (Architectural pass: Core CSSOM contract, image plates, ink-based mats, author scrims)

Triggered by real-world reports outside the capture list (Student Beans, UNiDAYS iOS, Persol listings/PDP, AirPods Max).
Diagnosed as four conflicts between Core Noir and `noir-enhance.js`, fixed at the boundary that owns each decision
instead of adding per-site compensations. Every live claim below was probed in real WebKit (`.build/r15/probes/`).

### Fixed — Core ↔ CSSOM contract (`noir-main-bridge.js`)
- **CSS-in-JS rules inserted after Core's first read were never themed** (UNiDAYS: MUI/emotion "speedy" sheet — empty
  `<style>`, 1,136 rules via `insertRule`; Core's managed copy mirrored 385, so offer rows `rgb(237,240,242)` and cards
  `#fff` stayed light). Core re-resolves a sheet only on `noir-style-update`, sent by its own page-world helper
  (`dist/noirhelper.js`, an extension `<script src>`); when that script does not run (page CSP; the https harness) the
  events never come. Proven by dispatching one event by hand: managed rules 385 → 740, rows black. The bridge (already
  wrapping `insertRule/deleteRule/replace/replaceSync`, now also `CSSGroupingRule.insert/deleteRule`) sends the helper's
  exact events until `noir-helper-ready` is seen, then stops (no double dispatch). Result: 741 managed, 0 missing.

### Fixed — image model (`noir-enhance.js`)
- **Image plates (`data-noir-plate`, replaces logo guessing).** A tight, text-free light backdrop the author painted under
  exactly one image — the `<img>`'s own background+padding (Student Beans `bg-white-300` 56×56 logo `<img>`), or a wrapper
  hugging it (74×74 white card badges, search-result tiles) — is part of that image, not a page surface. Core darkened
  it and the dark logo inside vanished; the logos were 1:1, extension-less, cross-origin CDN PNGs, so every pixel/URL/alt
  heuristic in `runAsyncImageJob` returned before classifying. A plate (author bg L ≥ .5 read with Noir off, now-dark,
  ≤ 1.6×image+40 px, ≤ 260 px, one `<img>`, no text/svg/video) keeps the light-pill tone `#e6e8ec`; no pixels needed.
  Plated images get no mat of their own; surface/elevation planning skips plates.
- **Mats only from vanishing ink; all speculative mats removed.** Persol cutouts measured 0.00–0.34 vanishing ink
  (opaque px with L < .08, i.e. < 2.6:1 on black; 120 live cutouts) — thin frames, even black acetate, read clearly on
  black — yet every one got a bright `#c4c8ce` box because (a) `readElementPlan` cached `product-cutout` for loaded product
  images **without sampling**, (b) Stage-1 `collectFastCutoutCandidate/flushFastCutoutBatch` pre-matted unloaded ones,
  (c) the classifier returned `product-cutout` for any transparent image when `maybeCutout`, (d) tainted pixels fell back
  to `product-cutout`, (e) CSS-background products ditto, and (f) cohorts spread a sibling's mat over siblings judged
  clean. Now: `product-cutout` needs vanishing ink ≥ 0.40 (`CUTOUT_BACKING_MIN`; solid dark goods/mono marks run 0.6+),
  `mixed-dark` logos need some vanishing ink; (a)(b) deleted, (d)(e) leave unreadable products as drawn, cohorts only
  fill siblings whose pixels are unknown. Translucent shadows and mid-greys no longer count as "dark".
- **No mats on animated glyphs.** A mat on a spinning image rotates with it (UNiDAYS iOS: tilted grey square behind the
  loading spinner); animated images/parents are never matted or plated.

### Fixed — text over media (`noir-enhance.js`)
- **Author light scrim over light media is kept** (AirPods Max hero: Core flipped the author's `rgba(255,255,255,.56)`
  gradient-masked scrim and r9–r12's alpha guarantee raised it to a flat grey band across the white product video).
  When every line on the scrim was author-dark and the readable media rows under the band have mean L ≥ .45, the
  author's scrim colour is restored (`data-noir-scrim="author"`), `rasterBehind` sees through it, and the copy keeps its
  dark ink. Dark or unreadable media keep the flip + sRGB alpha guarantee (r12 hero B: 16:1 vs 2.9:1 author pairing).
  Media without a decoded frame (hero `<video>`) defers the verdict (≤ 6 retries) instead of settling on the slab.
- **Copy over `<picture>`/`pointer-events:none` banners inked** (Persol "Clarity born from calm"; exposed once the banner
  JPG stopped being mis-matted): the DOM walk now judges the positioned, painted `<img>` inside a static `<picture>` or
  `display:contents` wrapper (skipping a 0×0 art-directed sibling), and `peNoneMediaUnder` searches outward from the
  text instead of the first 8 media of `<body>`.
- **Raster ink only from a stack that shows the text**: an in-view hit-test whose stack does not contain the text — row
  clipped inside an animating `overflow:hidden` list, unrevealed `visibility:hidden` caption, or `pointer-events:none`
  copy whose pe:none row surfaces the stack cannot see (UNiDAYS ticker rows were inked onto their black rows over the
  page's backdrop image) — is ignored and the DOM model decides; off-screen, an opaque surface between the text and the
  media container means the text sits on it.
- **Image plates vs readable pixels**: when an image's pixels are readable, a plate also needs ≥ 4 % vanishing ink (a
  selected swatch's light state fill around a beige cutout stays a page surface — Persol PDP).

### Tests
- `fixtures/gates/r15.html` + `fixtures/probe-r15.js`, 6 pixel-judged gates: CSS-in-JS late insert themed by Core;
  cross-origin logos keep author light plates (own-bg `<img>` and hugging badge), the card around them does not;
  ink-free cutout unmatted / solid dark cutout matted; spinner never matted/plated; author scrim kept + copy inked;
  copy over `<picture>` pe:none photo inked.
- Re-specified to the new model: r9 `light-scrim-over-bright-media-kept-copy-inked`, r12 hero A (author scrim + ink,
  hero B unchanged); JSC grader Archetype 9 → `09_no_speculative_mat_*` (TN), Archetype 11 cutout = solid dark product
  + new `11_5sig_thin_frame_tn` (101 fixtures), `CutoutPopInFrames` → `SpeculativeMats = 0`; JSC v2 #22: unreadable CSS
  background product → no mat in any mode. CLAUDE.md invariant updated accordingly.
- Harness: `NOIR_PROBE_WIDTH` / `NOIR_PROBE_UA` (phone layout probes).

### Verification
- `python3 patch_noir_all.py && python3 verify_all.py` → exit 0: TP=54 TN=47 FP=0 FN=0, SpeculativeMats=0, 3-way SHA-256
  parity, archive integrity, CODESIGN DEEP STRICT OK.
- `./.build/test_webkit "$PWD"` → 128/128 (122 + 6 r15), quick legibility matrix 0 regressions. One earlier full run
  failed only `gemini/typing-frame-p95-within-8ms-of-baseline` (p95 28 vs 17 ms); 5/5 isolated reruns pass (+0…6 ms) and
  the final full rerun is 128/128 — timing flake, recorded.
- `./.build/test_webkit --legibility full "$PWD"` → 12 pages × 42 setting combos, 0 regressions.
- Live captures (`.build/r15/capfinal/`, PNGs inspected): studentbeans 0 (logo tiles + search-overlay results on light
  plates), myunidays 0 (rows themed, logos plated), persol listing 0 (cutouts on black, banner copy inked), persol PDP 0
  (swatches unboxed), apple airpods-max 0 (author hero scrim + ink); regression set stripe/enterprise 0, aesop 0,
  squarespace 0, apple-vision-pro 0 in 3/4 runs (1 run: "Book a demo" 3.55 vs 3.83 over the hero's animating fade;
  r14 bundle 0 in its run — timing, tracked with the existing Vision Pro delayed-flip item).
- Before/after reproduction: `.build/r15/base/` (r14), `.build/r15/search_r14_after.png` vs `search_after.png`,
  `.build/r15/msearch*_after.png` (390 px iPhone UA).

### Not reproduced / open
- First full pass on heavy, constantly-mutating pages is slow (Persol: list grows 6.8k → 8k elements, ~100 el/s for
  ~15 s, finishes ~18 s — same with the r14 bridge): mid-page copy over media gets its ink late (Persol banner copy is
  clean at 12–22 s settle, light-on-light at 7 s). Needs viewport-first ordering of the in-flight pass.
- Student Beans **white** search overlay: dark in the harness with both r14 and r15 (desktop and 390-px iPhone UA); only
  the result logos differed (black/invisible in r14, plated in r15). Likely a Safari-only path (e.g. the helper blocked
  by CSP, which the bridge fallback now covers) — needs one real-Safari look.
- UNiDAYS spinner: no live repro in the harness (iOS-only loading state); fixed by the general animated-glyph rule.

---

## [2026.2.4-r14] — 2026-12-01 (Light-Wash Backdrops, Core Own-Plate Badges (Patch 18), Clean Sampler After Taint, Cheaper Raster Hit Model)

Each item probed live in real WebKit with and without Noir before any change (`.build/r14/probes/`).

### Fixed — `noir-enhance.js`
- **Light-wash backdrop images (squarespace.com "Getting started has never been easier with AI"):** the white band is a decorative full-bleed `<img class="curve-background__image">` (absolute, `alt=""`, `pointer-events:none`, 1280×1049 over its section) whose webp ramps white → beige → black; Noir left it as drawn (a photo, to Noir) and inked the copy over it, so the dark page carried a pure-white band. New pixel kind `light-wash` for a decorative backdrop `<img>` that covers ≥ 80 % of its positioned container under copy (dark themes only, ≥ 480×240): ≥ 25 % light pixels, ≤ 15 % chromatic, opaque, and **edge-free** (≤ 0.5 % of 64×32 neighbour steps are edges, i.e. > .04 and ≥ 3× the steps two pixels either side — a ramp or colour-stop crease changes slope gradually; any subject draws edges). It is **dimmed** (`brightness(.1)`), never inverted: an invert turned the ramp's black foot light under white copy (verified in a forced preview). The existing single media-dimming model (`isBlurredOrDimMedia`) then reads it as dimmed media, so the copy keeps the theme's light text; the wash job triggers the existing ink revalidation so copy inked before the verdict is re-judged immediately. Squarespace's real image (test-only CORS read): light 37 %, chroma 0 %, edges 0 % → wash. Pixel path only: unreadable cross-origin art stays as drawn (the harness can't read squarespace's CDN; Safari's extension world can).
- **Tainted sample canvas (latent since the shared 64×32 sampler):** one cross-origin `drawImage` clears the shared canvas's origin-clean flag for good (`clearRect` never restores it), so every later readback on the page threw `SecurityError` and fell to the structural fallback. The sampler is dropped on `SecurityError` and recreated clean (`dropTaintedSampler`).
- **Raster hit model cost (`rasterBehind`):** the visible-box containment test now runs before the ancestor dimming walk (`isBlurredOrDimMedia`, up to 14 ancestors) in all three media paths (off-screen, DOM-walk siblings, pointer-events:none media); one clip/rect cache per ctx (planner slice, or one synchronous recheck loop: ink revalidation, off-screen recheck, pending-canvas loop) instead of three fresh WeakMaps per media per point; `rasterCoversText` shares one ctx across all its points and line boxes; identical hit points within one ctx reuse their `elementsFromPoint` stack.

### Fixed — Core (`tools/patch_core_engine.py`, Patch 18; 17 → 18 patches)
- **Own-plate SVG badges with plain `fill=` attributes:** Patch 3's attribute path rewrote each fill on its own (dark glyph → light, plate rect ≥ 32 → dark), so a payment badge drawn as dark frame + white plate + dark glyph came out as a photo negative, and Enhance's r13 own-plate test (computed fills) no longer saw a plate; only `var()` fills survived. `__noirIsOwnPlateSvg` joins `__noirIsProtectedSvg` (both cores, via the shared helper line): a logo-sized SVG (≤ 460×160) whose light achromatic attribute-filled shape covers ≥ 50 % of the drawn extent (getBBox union) and holds a smaller dark shape's centre keeps every paint. Attribute colours are checked first (no layout); geometry only when the SVG has both a light and a dark attribute fill, once per SVG (re-evaluated when its element count changes). Enhance's r13 `svgHasOwnLightPlate` is not superseded: it still decides lifting for `var()`/CSS fills that Core never rewrites.
- JSC contract test `run_jsc_v3_regressions.js` C2 (run by `verify_all.py`): positive badge, small light detail, dark badge, ring around an empty disc, illustration size cap, `var()` fills, streaming parse.

### Investigated — no Noir change
- **Squarespace "Offer services" dark-on-dark in r13 `side_1.png`:** site scroll-reveal timing. Probe (capture cadence: settle, top, jump to y=765, shot at +650 ms; `.build/r14/probes/sq_offer*.js`): the heading's computed `color` is `rgb(255, 255, 255)` with ancestor opacity product 1.00 at every 100 ms sample from 0 to 3.2 s, identical with and without Noir; at +650 ms the card is not painted in either run (the without-Noir run shows the same unrevealed tile); at +2.5 s both runs show the revealed card with white text (`sq_offer5_side.png`). The r13 grader kept the best contrast across viewports, which is why `side_2` recovered it.

### Harness
- `fixtures/gates/r14.html` + `fixtures/probe-r14.js`: 3 pixel-judged `r14/*` gates — (a) a decorative wash ramping white → beige → black whose art arrives 2 s late (copy inked first; a cross-origin image is drawn into the sampler before it): band and foot dark, copy light and not inked; (b) negative controls: a light but textured photo in the same structure and the same wash cross-origin stay as drawn (copy inked); (c) plain-`fill=` badge on its own white plate keeps plate (L > .8) and dark glyph (L < .1).
- `fixtures/assets/r14/wash.png` (served cross-origin via `noir-ext://fixtures/`).

### Gates & verification (`2026.2.4-r14`)
- `python3 patch_noir_all.py && python3 verify_all.py` exit 0 — TP59/TN41/FP0/FN0, JSC C2 (Patch 18) pass, 3-way SHA-256 parity (standalone.js `416c80846c40`, shared.js `c190685066ce`, enhance release `bd89d797d8d5`), archive integrity, CODESIGN DEEP STRICT OK.
- `test_webkit` full: 122/122 gates; quick legibility 0 regressions on all 12 fixtures. Audit round 57/57; frozen r13 bundle (`bc59526`, isolated worktree) 55/57 — fails both behavioral `r14/*` gates, passes the negative-control gate (by design).
- Mutants (`.build/r14/mutants.py`, auto-revert): 6/6 killed — wash inverts, no edge test, no ink revalidation on verdict, no taint drop, no Core own-plate guard, hit cache keyed on x only. First round: two survivors (an explicit "wash = Noir-darkened media" clause and a bespoke ink release) were redundant with the existing dimming model / revalidation and were removed; the late-art gate then exposed the real ordering gap, closed by re-running the existing revalidation.
- Perf, paired with frozen r13 (`.build/r14/prof_*`, `perf_*`): `rasterBehind` inclusive (load + 3 s scroll, function profiler, 2 runs each) nike 330 → 243 ms, persol 176 → 162, yahoo 106 → 71; total 1223 → 952 ms (−22 %). Un-instrumented dev bundles: engine max slice median 5 ms both (yahoo 7 runs: r13 5/7/3/6/3/5/5, r14 4/5/6/12/6/4/4 — the 12 did not reproduce); scroll p95 with Noir medians nike 25 → 25 ms, persol 19.5 → 19.5 (4 runs), yahoo 460 → 390 (7 runs, baseline itself 96–413).
- Live captures (`.build/r14/capfinal/`, 6 sites, all `validity.valid`): 0 pixel regressions on Stripe enterprise, AirPods Max, Vision Pro, Aesop, Persol; Squarespace 1 ("Blog" tab 1.76 → 1.48 — the author's progressive tab fade, flagged since r12). Every `side_*.png` inspected. Squarespace's band still renders white in the harness: its CDN image is cross-origin-tainted there (Safari's extension world reads it); forced preview of the shipped treatment: `.build/r14/probes/sq_wash2_after.png`.

### Known limits / deferred
- Squarespace's decorative black "AI dots" sit on the dimmed band nearly invisibly (decorative, not text or a control; no watcher added).
- Real-Safari spot check still pending: Squarespace wash (pixel path), Stripe hero-card backing (pixel path), Vision Pro delayed flip with Dim Images.

---

## [2026.2.4-r13] — 2026-12-01 (Core-vs-Enhance Ownership II: Own-Plate Badges, Translucent Screenshots, Collapsed Plates, Glyphs over Media, Knockout Lift, Structural Sprites)

The items r12 deferred, each probed live in real WebKit with and without Noir before any change (`.build/r13/probes/`; CSP on stripe.com blocks page helper scripts, so the probes run in the harness's page world).

### Fixed — `noir-enhance.js` (Core patches unchanged, still 17)
- **Payment badge on its own white plate (stripe.com/enterprise Apple Pay):** the badge is a black frame + white plate + black "Pay" drawn at 73×46 inside a 247×49 SVG box, with `fill="var(--paymentMethodLogoColor, #000)"` (Core leaves var() fills alone). The light-plate test compared the plate with the *SVG box* (24 %, "not a plate"), so Enhance lifted the frame and glyph to `#e8e8e8` — light "Pay" on white. Plates are now also judged against the drawn extent (union of painted shapes) and must hold dark ink (a smaller dark shape's centre on them); such a mark is left as drawn.
- **Translucent light screenshots (stripe.com/enterprise hero cards):** the card art is a light UI screenshot with ~27 % of pixels white at alpha .72, drawn for the card's white backing. Core darkened the backing, so the panels read as grey glass and the cards behind showed through. New pixel kind `translucent-light` (< 8 % clear pixels, ≥ 12 % translucent, ≥ 80 % of those light, mean ≥ .6, ≥ 120×80) → `data-noir-timg="backing"`: white behind the image itself (no mat padding/radius) in light-mat modes; dark-pad modes, halo and original leave it alone. Pixel path only: cross-origin art in the harness takes the structural path (Safari's extension world reads it).
- **Collapsed control plates (apple.com "Buy", AirPods paddles):** the relational-elevation rule for dark-filled buttons now also covers button-shaped links (own opaque fill, radius ≥ 6, horizontal padding ≥ 8, label ≤ 32 chars) and translucent icon-button plates (alpha ≥ .5, icon-sized, rounded): `#1d1d1f` → page black and `rgba(210,210,215,.64)` → `rgba(17,17,17,.64)` on black both get the elevated surface + hairline ring.
- **Masked glyphs over media (apple.com/apple-vision-pro gallery pause):** the glyph planner judged a pseudo glyph against the page black even when the control sits on a video/image. Over raster media (same hit-test model as raster ink) the author's paint is the legible one (Noir leaves the raster as drawn): one batched author read, pinned via `--noir-enh-glyph-au-<side>` + `data-noir-glyph-<side>="au"` when Core flipped its polarity. Works both ways (author dark on light video; author white on dark media that Core darkened).
- **Glyphs and borders of labelled controls (aesop.com header "Search", hero "Discover gifts"):** masked pseudo glyphs of short-label `a`/`button`/`summary` controls were never planned (the planner only took text-free controls). Core paints the mask's background with background polarity (cream → `rgb(10,10,0)`) while the label stays light. The glyph now follows its label (`fg` = currentColor) when the polarities differ and it fails 3:1 on its backdrop, or the control sits over media; over media a 1–3 px border drawn in the label's polarity follows it too (`data-noir-edge-fg`).
- **Glyphs whose paint follows an ancestor's state (aesop.com hero carousel CTA arrow):** the arrow's mask paint changes when a slide is activated (a class on a non-control ancestor, which the mutation collector deliberately ignores) through a 0.25 s `background-color` transition. Untagged labelled glyphs are kept in a bounded watch (≤ 120) keyed by their pseudo paints; the glyph's own `transitionrun` (one capture listener, filtered to the watch, removed on teardown) schedules a drain 300 ms later that re-plans only the controls whose paint changed. A plan that lands mid-transition reads the running transition's target colour (`getAnimations`) instead of the interpolated one. Root cause of the live miss: the r11 Core-paint memo refresh reads the glyph with our sheet off, which *starts* a transition back to Core's paint, so the read returned the transition's start — our own tagged cream — and the planner dropped `fg` one pass later (arrow `rgb(10,10,0)` on the dark photo). The refresh now reads the transition target as well, and a control whose tag is removed joins the watch.
- **Author glyph reads memoised by colour signature:** controls sharing an author colour signature reuse one author read (≤ 500 entries), so carousels and product grids (persol.com) don't issue one broker read per tile.
- **Knockout text never darkened (stripe.com/startups "20,000+"):** image-filled text on a darkened backdrop was inverted (`invert(1) hue-rotate(180deg)`), which turns warm bright art dark (amber → brown; live 3.34 → 2.36 when the reveal mask swept onto the orange part). Now a monotone, hue-keeping lift (`contrast(1/3) brightness(1.5)`: x' = .5x + .5 per channel) that never darkens a pixel and floors above 3:1 on black; navy art still clears 4.5:1.
- **Unreadable chrome sprite logos (old.reddit, structural path):** a cross-origin sprite logo got a 0.65 px halo around its dark wordmark. One author read of its header: author-light and Core-dark now → `mono-dark` (hue-preserving invert), as r12 did for sampled sprites.
- **Sprite pseudo glyphs (old.reddit collapsed-rail arrow, ~1.9:1):** `url()` sprite glyphs (≤ 48 px, no mask) on a host whose author surface was light and is dark now get the never-darkening lift (`data-noir-glyph-<side>="lift"`); thin strips (one axis ≤ 32 px, no children) are planned too.

### Harness
- `ExtResourceHandler` serves `noir-ext://fixtures/<path>` from `fixtures/assets/` (no CORS header): a genuinely cross-origin image for fixture pages, so the structural (no-pixels) path is gated exactly like a CDN sprite.
- `fixtures/gates/r13.html` + `fixtures/probe-r13.js`: 7 pixel-judged `r13/*` gates (sprite logo + rail arrow, own-plate badge + ring negative control, translucent screenshot, link pill + translucent paddle, glyphs over light/dark media, labelled-control glyphs incl. a carousel-activated arrow and a transitioning arrow whose control state changes, knockout text).

### Gates & verification (`2026.2.4-r13`)
- `python3 patch_noir_all.py && python3 verify_all.py` exit 0 — TP59/TN41/FP0/FN0, 3-way SHA-256 parity (standalone.js `f7e8a95c45cf`, enhance release `314aca33d2dd`), archive integrity, CODESIGN DEEP STRICT OK.
- `test_webkit` full: 119/119 gates; quick legibility 0 regressions on all 12 fixtures. Audit round 54/54; frozen r12 bundle 47/54 — passes every older gate and fails all 7 `r13/*`.
- Mutants (`.build/r13/mutants.py`): 15/18 single mutants killed; the 3 survivors are redundant defences, each pair proven necessary by a double mutant (memo target read + watch-on-removal; transitionrun trigger + repair-pass drain), and `pseudo_paint_target` alone (only matters when a plan lands mid-transition).
- Paired perf (frozen r12 vs r13 dev bundles, 2 runs each): engine max slice 3–5 ms both; scroll p95 nike 19/19 vs 19/20 ms, persol 19/19 vs 19/19, yahoo noisy both (r12 212/245, r13 305/129); total enhance per load nike 354/408 → 411/380, persol 380/399 → 386/403, yahoo 464/477 → 495/395 (no new cost; r12's yahoo rise not reproduced as an r13 regression).
- Live captures (`.build/r13/capfinal2/`, 7 sites, all valid): 0 pixel regressions on Aesop, Stripe enterprise, Vision Pro, AirPods Max, Persol; Stripe startups 1 (".env", pre-existing clip edge); Squarespace 4–5 = the author's JS-timed progressive fade of the later "Grow your business" tabs — frozen r12 flags the same tabs (with-Noir 1.42/1.93 vs r13 1.32/1.79), so pre-existing. Live probes: Aesop hero arrow stays `fg` (cream) through slide changes; Vision Pro "Buy" and AirPods paddles keep their edge; Stripe Apple Pay keeps black "Pay" on white.

### Deferred to r14
- Core flips plain `fill=` attributes of SVG badges drawn on their own white plate (only `var()` fills survive): Core-side ownership.
- `rasterBehind` hit-testing is the largest remaining per-load cost (~133–174 ms inclusive on persol/yahoo).
- Stripe hero-card backing is pixel-path only (cross-origin art takes the structural path in the harness) — confirm in Safari; Squarespace progressive tab fade and white AI band; live-Safari check of the Vision Pro delayed flip (Dim Images on).

---

## [2026.2.4-r12] — 2026-12-01 (Core-vs-Enhance Ownership: sRGB Scrims, Colour-Data Swatches, Dimmed-Media Ink, Rails, Dots, Capture Validity)

Antigravity's r11 real-WebKit audit (.build/r12/antigravity_audit.md) plus live probes: AirPods Max 2 hero scrim slab and charcoal colour swatches, Vision Pro delayed ink over blurred/dimmed sticky media, old.reddit collapsed rail + sprite logo (login wall in WKWebView → fixture), Squarespace/Aesop invisible pagination, and false "0 regressions" on error/login pages.

### Fixed — Core-vs-Enhance ownership (`noir-enhance.js`; Core patches unchanged, still 17)
- **Hero scrim slab (apple.com/airpods-max):** Core owns the scrim flip at the author's alpha; Enhance only guarantees the flipped text. r9 computed the required alpha in *linear* luminance (`L = 1 − a`), but WebKit composites in sRGB (black@.56 over white = sRGB .44 → L .16), so it raised `rgba(0,0,0,.56)` to `.86` — a hard black band. The need is now solved exactly in sRGB against a worst-case white frame (`scrimAlphaNeeded`, 0.01 steps, custom property `--noir-scrim-a`); `#e8e8e8` small text needs `.60`, large text needs no raise. The r9 78/86/92 ladder is removed; the top-line fade mask no longer depends on a raise.
- **Colour swatches painted as gradients (apple.com colour nav):** Core rewrites gradient stops (starlight 204,190,177 → 62,51,41). The swatch pin (`data-noir-swatch-bg`) now also pins gradient-only author `background-image` (`="2"`, `--noir-enh-swatch-bgi`), read once per swatch with Noir sheets off; swatches mounted at 0×0 are judged when they lay out.
- **Ink over blurred/dimmed sticky media (apple.com/apple-vision-pro, live Safari):** one media-dimming model for every raster-ink path: the walk now covers every *media-only* ancestor (up to the first that also contains the text) with cumulative opacity and `blur()`/`brightness(<.75)` (percent values parsed); clear glass layers (`backdrop-filter` blur/dim) between text and media count as dimming and make the hit-test authoritative; ink is revalidated on scroll (trailing 250 ms) and ~1 s after it lands, not only on canvas verdicts.
- **Collapsed full-height rail (old.reddit `.grippy`):** the overlay-scroll-thumb rule (`data-noir-mark`, grey 140 paint) now rejects strips spanning ≥ 80 % of the viewport or carrying their own border — rail/handle edges are surfaces Core rightly darkened.
- **Dark chrome sprite logos:** a sampled sprite logo in header/nav/brand context whose glyphs are mostly dark now gets the hue-preserving invert (`smart-invert`) instead of a 0.65 px halo that left the wordmark dark-on-dark; no mat/pill, no position shift.
- **Self-painted pagination dots with a fill child (squarespace.com):** hosts of empty layers are added to the initial scan; an absolutely positioned text-free fill inside the mark's box is part of the mark; fully faded members are ignored; the group verdict cache is keyed by interpretation (a dot's own fill child shared the group key and poisoned the verdict on 1 load in 3).
- **Square pagination dashes (aesop.com):** 2–3 px bars with square ends qualify as bars (never as dots), pseudo-element bars are allowed, and a run of ≥ 3 dashes forms a group.
- **Hit-test-invisible backdrop media (squarespace.com "Getting started" band):** `elementsFromPoint` skips `pointer-events:none` layers, so text over such a backdrop image resolved to the Core-darkened section beneath it. Media inside the surface the hit-test stops at (pointer-events:none, covering the point, not dimmed) is now the raster the text sits on. Found because the new scroll revalidation dropped r11's correct ink (capture: 21 → 1.01 white-on-white).
- **Canvas adapt vs. ink ordering:** inked text over a light colourful canvas counts as the Core-light text it is, so the canvas is adapted whichever verdict lands first (r8 WebGL gate missed 1 of 2 full-suite runs before).

### Added — capture validity (`tools/capture.py`, `test_webkit.swift`)
- `INVALID_CAPTURE` classifier (`classify_capture`): main-frame HTTP status ≥ 400, redirect to an auth/challenge path (`/login`, `/signin`, `/auth`, `/challenge`, locale-prefixed), or an error-page `<title>`/`<h1>`; never generic "Log in" links. The harness now records `httpStatus`, `finalURL` and `h1`. Unit test `tools/test_capture_validity.py`.

### Gates & verification
- `fixtures/gates/r12.html` + `fixtures/probe-r12.js`: 6 pixel-judged `r12/*` gates; r9 scrim gate updated to the sRGB model. Frozen r11 bundle fails all 6 (41/47 audit-round); r12 47/47.
- `python3 patch_noir_all.py && python3 verify_all.py` exit 0 — TP59/TN41/FP0/FN0, 3-way SHA-256 parity, archive integrity, CODESIGN DEEP STRICT OK. macOS zip `fb2335b9…674d`, iOS ipa `817bf84d…cde9`.
- `test_webkit` full: 112/112 gates, quick legibility 0 regressions on all 12 fixtures. Mutants 16/16 killed (`.build/r12/mutants.py`). `tools/test_capture_validity.py` 14/14.
- Paired perf (frozen r11 vs r12 dev bundles, 2 runs each): engine max slice 3–5 ms both; scroll p95 nike 20/21 vs 19/20 ms, persol 19/15 vs 19/19, yahoo 253/212 vs 329/202 (no regression). Total enhance time per load rose on yahoo (~403 → 485 ms, both sessions) and persol (+12 %, inside its 321–555 ms spread) — scroll-driven ink revalidation; watch in r13.
- Live captures (`.build/r12/capfinal/`, 7 sites): all valid (HTTP 200, no false INVALID_CAPTURE); 0 pixel regressions on AirPods Max, Vision Pro, Stripe enterprise, Squarespace, Persol, Aesop; Stripe startups 1 (".env", pre-existing clip-edge artifact).

### Deferred to r13
- Stripe (Cluster A): enterprise Apple Pay tile / hero card backing, startups "20,000+" (".env" is a clip-edge harness artifact); Vision Pro "Buy" pill (author `#1d1d1f` → page black, shape lost) and gallery pause control (faint light glyph on the light card); AirPods paddle plate on black; Aesop hero CTA arrow; Squarespace white AI band; old.reddit live cross-origin sprite logo (structural path, no pixels); grippy sprite arrow ~1.9:1.

---

## [2026.2.4-r11] — 2026-11-30 (Small-Control Re-evaluation, Revealed Pagination, Mat Frames, Lost-Write Fix)

r10 left two live defects (apple.com/airpods-max gallery pagination black on its dark pill; persol.com PLP wishlist hearts and corner badges straddling the studio-gray mat edge) and three engine gaps in `planSmallControlMarks`/`syncLightMatOverlays`. Each live defect was diagnosed from the rendered DOM (`elementsFromPoint`, computed styles, author vs. Noir runs) before any change.

### Fixed — engine correctness (`noir-enhance.js`)
- **Stale light-mat glyph ink:** a control leaving a light mat (or turning into a dark button) kept `data-noir-glyph-*="fg"`, i.e. `currentColor` = the mat's `#111` (invisible once the overlay colour is gone; e.g. icon buttons with `color: transparent`). `releaseMatGlyphs` now drops the mat's glyph tags on the overlay and its descendants and re-plans them against their new backdrop.
- **Frozen glyph verdicts → oscillation-free re-evaluation:** `if (el.hasAttribute(an)) continue` latched the first tag forever. Core's own glyph paint is now memoised while untagged, keyed by the element's state (audit signature + parent class). A tagged glyph is re-judged from that memo plus the live backdrop and ink, and the tag never changes either input, so re-judging cannot ping-pong. A state change keeps the tag until one batched broker read with only noir-enhance's sheets disabled refreshes Core's paint, so Core's ink never flashes. Indicator-dot groups are re-judged too (`filter` never changes the computed fill).
- **Visually-hidden labels:** icon buttons and dots whose only text is an `.sr-only`/clipped label were skipped. The gate is now `!text || hasOnlyVisuallyHiddenText(...)`, behind the cheap empty-text short-circuit.
- **Lost planned writes (root cause of the switch-thumb / logo flakes):** when a newer pass superseded a deferred write flush, `invalidatePlannedWrites` re-dirtied the write's *target* (a switch's thumb `<span>`, an SVG `<path>`, a slot wrapper), which cannot re-plan it, so the write was lost. Writes planned for another element now record their planner (`src`), and invalidation re-dirties it. Switch thumb: 13/14 and 11/12 loads tagged → 24/24.
- **Author-read broker read Core-darkened CSS variables:** `withNoirSheetsOff` left enhance's own `style[data-noir-var-override]` enabled, so variable-driven author colours (e.g. `--bg-color-base-secondary: #F5F5F5`) read back as `#000`.

### Fixed — visual (general rules, no host/selector/copy special cases)
- **Gallery pagination on a darkened pill (apple.com/airpods-max):** `ul[role=tablist] > li > a` dots (8×8, self-painted `rgba(29,29,31,.6)`, visually-hidden "Item N" label) and an active 48×8 pill with a `::after` progress fill, over a light glass pill painted by a *separate* fixed element. r10 missed them six ways, each fixed: hidden-label text gate; self paint required no children (→ only visually-hidden children); the bar shape was rejected (→ accepted as a group member when ≥ 2 real dots exist); self dots were judged against their own fill (→ the backdrop beneath); the mid-animation progress pseudo was judged as the mark (→ an element's own paint wins); and the dots were first audited at 0.04×0.04 px (`scale()` before reveal), then never re-planned because only an ancestor's inline style changes. Small controls with no layout yet now go into a bounded set that is re-checked at every repair, after scrolls, and on a follow-up chain that continues while a staggered reveal makes progress. A group verdict re-dirties members planned on a different verdict.
- **Controls straddling a cutout mat (persol.com PLP):** the author's light surface is the 270×270 media shell, the cutout image is 270×173, and the heart/badge band crosses the image's top edge, so they sat half on the mat and half on Core-black. **Mat frames:** when a small control straddles a light mat inside the mat's scope, and the nearest opaque surface holding both was light in the author's CSS (broker read, cached per structural signature) but is dark now, the mat extends to that frame (`data-noir-timg-slot` + `data-noir-timg-frame`). That recreates the author's own composition and nothing wider: forms, tables, and headings/paragraphs over 24 chars are excluded, and visible text inside the frame is capped at 60 chars (off-screen carousel slides don't count). Frame apply/removal re-plans everything inside. The image's own mat drops its edge shadow inside a frame (no seam). Frames follow the transparent-image mode and are removed for dark/halo/original modes.

### Fixed — test harness
- Fixed settles → bounded condition polls (150 ms, ≤ 3–4.5 s): `svg-logo` gates (`test_webkit.swift`), round-2 logo lifts (`probe-report-round2.js`), r8 WebGL canvas dim (`probe-audit-r8.js`), switch thumb. `NOIR_GATES_ONLY=svgLogo`.

### Added
- `fixtures/gates/r11.html` + `fixtures/probe-r11.js`, six pixel-judged gates: `r11/sr-only-labelled-masked-glyph-legible`, `r11/mat-exit-releases-glyph-ink`, `r11/glyph-state-change-rejudged-no-pingpong` (MutationObserver: ≤ 3 tag changes, quiet ≥ 1.5 s), `r11/revealed-pill-pagination-dots-legible-and-distinct` (separate translucent pill, staggered scale(~0) reveal, dot-sized progress pseudo), `r11/straddling-card-controls-on-one-light-surface` (CSS-var author surface, off-screen slide labels, seam check), `r11/dots-on-light-frame-stay-dark` (negative). The r10 bundle (ff548ea) fails all six. Mutants (`.build/r11/mutants.py`): 18/18 distinct changes each fail their own gate (first sweep 12/17; the survivors were closed with coverage, or reverted when equivalent).

### Verification Metrics (`2026.2.4-r11`)
- `python3 patch_noir_all.py && python3 verify_all.py` → exit 0: TP=59 TN=41 FP=0 FN=0, CutoutPopInFrames=0, 3-way SHA-256 parity (noir-enhance.release.js 70a14c64a6bf, standalone.js 5fa2ca9487d3, shared.js 8d083ad3b3ac), archive integrity + CODESIGN DEEP STRICT OK.
- `./.build/test_webkit "$PWD"` → **106/106 gates, exit 0**; quick legibility 0 regressions.
- Paired perf, un-wrapped dev bundles, r10 → r11 (2 runs each): engine max slice nike 4/4 → 3/3, persol 4/25 → 4/4, yahoo 3/6 → 4/6; incl.-pending max nike 58/250 → 92/57, persol 50/44 → 50/40, yahoo 70/19 → 116/100; total enhance nike 432/410 → 401/335, persol 397/387 → 399/364, yahoo 350/388 → 604/454; scroll p95 (without→with) nike 24→58, 19→22 → 45→20, 22→21; persol 20→20, 19→20 → 19→21, 19→20; yahoo 139→457, 192→467 → 88→168, 175→355. Yahoo re-run (bisect, r10 / r11 / r11 without the unrevealed set): totals 334/419, 347/365, 452/350, so the yahoo total swing is page variance, not attributable to r11. Idle Noir mutations on yahoo 43/60 → 1/7.
- Live captures `.build/r11cap/final/`: AirPods 0, Aesop 0, Persol 0, Stripe 1 (pre-existing harness-only `.env` chip). AirPods dots + active pill light on the dark pill; Persol hearts/badges on full-frame mats. Rows scrolled in by the capture's 900 px jumps converge within 2 s (`final_slow/`).

## [2026.2.4-r10] — 2026-11-30 (Small-Control Glyphs & Indicator Dots, Apples-to-Apples Perf Attribution)

r9 left three visual classes open on aesop.com, and its perf table compared r8 measured unsplit against r9 measured split. r10 diagnoses each visual class from the live DOM, fixes it with one general planner, and re-measures r8/r9/r10 under identical instrumentation.

### Fixed — visual (general rules, no host/selector special cases)
- **Masked glyph inside a light-mat overlay stayed Core-white (aesop bookmark icons on studio-gray mats):** the icon is a `::after` painted by `background-color` through a `url()` mask, in the same rule as the mask, so Core Patch 2 gave the `#000` paint foreground polarity (`#fff`). The overlay ink only set `color`. `syncLightMatOverlays` now collects masked pseudo glyphs inside kept overlays during its read phase and tags them `data-noir-glyph-*="fg"` (paint = `currentColor` = the overlay's `#111`).
- **Masked glyph darkened onto its own dark button (aesop back-to-top arrow):** a cream glyph paint in a rule *without* the mask got background polarity (`rgb(10,10,0)` on `#0d0d0d`). `planSmallControlMarks` (small text-free elements): a `url()`-masked pseudo glyph below 3:1 against its real backdrop (the control's own fill, else the effective background) is repainted with `currentColor` when that clears 3:1, else a light/dark ink (`data-noir-glyph-before|after = fg|lt|dk`).
- **Carousel indicator dots vanished on OLED black (aesop inactive dot):** dots are foreground marks, but Core gave them background polarity (`#666` → `#2d2d2d`, `rgba(51,51,51,.25)` → `rgba(13,13,13,.25)`). It now applies to a *group* of two or more same-shaped siblings (or li-wrapped bullets) that are small, round, flat, neutral and borderless, and not inside label/form/menu roles, when no member reaches 3:1 and inversion helps every member. Matching dots get `data-noir-dot` → `filter: invert(1) hue-rotate(180deg)`. That keeps the alpha and the active/inactive ordering, and follows later state changes without a re-audit. Bordered custom radios and colourful legend dots are excluded (negative controls are gated).

### Perf attribution (Stage 0, identical split instrumentation injected into r8 by `.build/r10/mkdev.py`)
| site | engine max r8 → r9 (ms, 2 runs) | incl.-pending max r8 → r9 | scroll p95 Δ r8 → r9 |
|---|---|---|---|
| persol | 10/11 → 5/4 | 20/23 → 46/23 | 0/0 → −1/0 |
| nike | 4/5 → 4/4 | 35/11 → 56/255 | +17/+23 → +3/+1 |
| yahoo | 8/8 → 4/4 | 21/45 → 80/36 | noise (base 91/464) → +70/+48 |
- **Chunk-start pending flush = mixed.** Flushing before each Noir-world callback (page-pending) vs after it (Noir-induced), scroll window totals/max for r9: Nike page 1254/263 ms vs Noir 713/263; Persol 1369/73 vs 502/58; Yahoo 939/86 vs 335/80. Same on r8. Hydration alone produces up to 263 ms recalcs that any first read pays. Noir's own `<style>` writes independently trigger whole-document recalcs of the same size. A write→read deferral (chunk deferred past the next paint after a Noir write) left the Nike distribution unchanged (56/10/263/255/270/57 vs 55/292/271/58), so it was reverted.

### Evaluated and reverted (measured)
- **Predictive chunk deadline** (elapsed + costliest element so far): on WebKit's 1 ms clock a single tick straddle sets the max to 1 ms, which halved every slice (Persol 130 → 241–290 slices). Total engine time rose +25…40% (per-slice cache resets), and the max was still 3–4 ms.
- **Average-cost headroom** (2× the pass-wide mean element cost): no effect (Persol 4/4 vs 4/4).
- The chunk runner is byte-identical to r9.

### Blocked (with proof)
- **Persol 4.0 ms slice reading:** `performance.now()` is 1 ms granular, so a "4" means 3.0–4.99 ms against the 2.8 ms budget. Forcing readings ≤ 3 needs shorter effective slices, which was measured at +25…40% total engine time (above the ≤ 105% bound).
- **yahoo.com Core-only scroll p95:** one Core-only profile (`.build/r10/prof_core.js`) shows Core JS during a 3.3 s scroll at 19 ms total (max 4 ms) with 0 forced flushes. A Core-only idle census found 0 Noir mutations vs 44 page mutations (20 inline `style`) in 3 s. The cost is browser style recalc of the page's own per-frame mutations over Core's rewritten, duplicated sheets. There is no Core JS to coalesce or throttle, so no Core patch was attempted.

### Fixed — test harness
- `grade_torture_suite.js` now sets `__noirTestSyncPostPaint` like the v2/v3 suites. Since r9 moved chunk continuations to `nextFramePostPaint` (rAF → `setTimeout`), a slice that hit its deadline under a JIT/GC pause parked its continuation on a `setTimeout` that `runPass` never drains. `01_light_*` flaked (9/10 runs failed on both r9 and r10 engines; 0/10 with the flag).

### Added
- `fixtures/gates/r10.html` + `fixtures/probe-r10.js`, gates `r10/*` judged on rendered pixels (mask paint and CSS filters are invisible to `getComputedStyle`): `light-mat-masked-glyph-inked-dark`, `indicator-dots-visible-and-distinct` (active ≥ 3:1, inactive ≥ 1.4:1, active vs inactive ≥ 1.5:1, radio/legend negatives untouched), `bordered-circle-masked-glyph-legible`. The r9 bundle fails all three. Each mutant (`.build/r10/mutants.py`) fails only its own gate.

### Verification Metrics (`2026.2.4-r10`)
- `python3 patch_noir_all.py && python3 verify_all.py` → exit 0: TP=59 TN=41 FP=0 FN=0, CutoutPopInFrames=0, 3-way SHA-256 parity (shared.js 8d083ad3b3ac, standalone.js 2aaf6783c58b, noir-enhance.release.js a5b8ea28b652), archive integrity + CODESIGN deep strict OK.
- `./.build/test_webkit "$PWD"` → 99/100 in the full run. `svg-logo/multi-colour-wordmark-parts-lifted` (fixed 2.2 s settle) passed 2/2 isolated reruns, so it is a timing flake. Quick legibility: 0 regressions (104 measured × 6 combos).
- Paired perf, un-wrapped dev bundles, r9 → r10 (engine max / incl.-pending max / total ms, 2 runs): nike 3/3 → 5/3, 58/52 → 50/57, 358/382 → 347/370; persol 4/3 → 4/4, 25/18 → 20/48, 335/332 → 324/334; yahoo 4/3 → 3/4, 125/84 → 22/79, 444/505 → 494/463. Scroll p95 Δ: nike +3/0 → +2/0, persol 0/0 → 0/0, yahoo +131/+464 → +404/+263. Yahoo's baseline swings 71–139 ms between runs, and Core-only already adds +94…+204 ms.
- Live captures `.build/r10cap/final/`: AirPods 0, Aesop 0, Persol 0, Stripe 1 (pre-existing harness-only `.env` chip, 12.43 → 1.78). side_0/side_1 inspected by eye on every site. Pre-existing and unchanged vs r9 (pixel-identical crops): AirPods gallery pagination dots dark on the Core-darkened pill, Persol hearts straddling the mat edge.

## [2026.2.4-r9] — 2026-11-30 (Real-Page Frame Budget, Light-Scrim Heroes, Product-Card Cohorts)

r8 met its synthetic budget (maxSliceMs < 1 ms on fixtures) while real pages ran 12–33 ms slices and nike.com scrolled at +13–21 ms p95. r9 profiles real pages first. A dev profiler bundle (`.build/r9/mkprof2.py`) times every enhance function, every observer/timer/listener callback, and every forced style/layout flush (stacks for flushes of 5 ms or more), then attributes each flush to prepaint, Core or enhance.

### Fixed — performance (root causes in order of measured cost, r8 profile)
- **Core Patch 2 forced a style recalc per inline declaration (`tools/patch_core_engine.py`):** the background-clip probe called `getComputedStyle(el)` for every inline style Core parsed, interleaved with Core's own writes inside its MutationObserver (nike 496 ms, persol 405 ms, yahoo 412 ms of forced recalcs; single flushes up to 292 ms). It now runs only when the inline declaration paints a `url()`/gradient background, memoized per element; the protected-SVG test is lazy.
- **Core Patch 3 watermark helper read layout for every inline-styled SVG shape:** the masthead selector test now precedes `getBoundingClientRect` (nike 124–159 ms, yahoo 209 ms of forced layout).
- **Four separate Noir-sheet toggles (`withNoirSheetsOff`) → one author-read broker (`noir-enhance.js`):** author colours (editorial text, swatches, watermarks, image-filled text, scrims) are read in one toggle at most every 600 ms (2 s after 3 toggles within 10 s), cached per element and per structural signature. Raster-ink verdicts wait for the read instead of latching "not dark" (persol: 45 toggles / 510 ms during load → 15 / 167 ms).
- **`readThemeVars` in observers/load handlers** forced a full-document recalc mid-task (up to 61 ms, 252 calls on nike): cached from `runRepair`, invalidated on teardown/prefs.
- **Synchronous image decode inside `drawImage`:** large images are `img.decode()`d off-thread before sampling (nike scroll: sampling 1027 ms / 242 calls, max 25 ms → ~1 ms per image); origins whose pixels proved unreadable are memoized and skip the draw.
- **Read/write thrash and in-frame reads:** image-queue writes are batched after each batch of jobs; image jobs, light-mat sync, chunk continuations and debounced repairs run right after paint (`nextFramePostPaint`, cancellable) so their reads find clean style/layout and rAF callbacks stay short. The chunk deadline is checked after every element (skipped elements also read styles).
- Dev bundles now split each chunk slice into page-pending style/layout (taken first) and engine time.

### Fixed — visual (each diagnosed from the live DOM/computed styles in real WebKit)
- **V1 apple.com/airpods-max hero "AirPods Max 2" / "Listening. Remastered." (open since r6):** the author's light translucent scrim `rgba(255,255,255,.56)` (gradient-masked, over the hero video) is legible by construction for any frame; Core flipped it to `rgba(0,0,0,.56)` + light text → ~2:1 over a bright frame, and the eyebrow sat where the mask was ~4% opaque. Light scrims that Core flipped (author colour read through the broker) over media now get `data-noir-scrim` = the alpha guaranteeing ≥ 4.5:1 (3:1 large) for the flipped text against a white frame (78/86/92%), and a gradient mask is replaced by one that is fully opaque from the topmost line down. The in-view hit-test is authoritative in `rasterBehind`: a surface above the media ends the check, instead of the sibling walk inking text dark onto the dark scrim. Earlier rounds tuned `rasterBehind` thresholds, which was the wrong layer.
- **V2 aesop.com carousel — one card of four without a mat:** a two-line corner badge (28 px tall) failed the `< 28 px` badge rule, so `hasTextOverImage` vetoed that card's cutout and excluded it from the card cohort. Badges may now be < 48 px tall (the area cap of 8% of the image is unchanged).
- **aesop.com badge inked `#0a0a0a` on black:** raster ink treated an un-matted transparent image as a light raster (`isTransparentUnmattedImg`).
- **aesop.com light footer icons on a light pill:** the tainted-image fallback guessed `mixed-dark` for any chrome SVG; it now checks the author backdrop first (dark author backdrop = already drawn for dark).
- **aesop.com size-select chevrons invisible:** a pseudo-element painted through a `url()` mask (icon glyph) was treated as a light surface and repainted with the dark card colour (`isPseudoGlyph`).
- **QR false positive on `data:` URIs:** the QR metadata regex scanned base64 payloads (`/qr+`), giving opaque images a white quiet-zone background.

### Added
- `fixtures/gates/r9.html` + `fixtures/probe-r9.js`, gates `r9/*` in `runAuditRoundGates`: light scrim raised + mask replaced + text not inked; author dark scrim untouched; 2-line badge keeps cutout mat and cohort; masked pseudo glyph not repainted. Each gate mutation-checked (scrim write, authoritative hit-test, mask replacement, badge rule, glyph guard: every mutant fails its gate).
- `test_webkit.swift --perf` reports the slice split and per-phase profiler dumps (`profLoad` / `profScroll`) when a profiler bundle is loaded.

### Verification Metrics (`2026.2.4-r9`)
- `python3 patch_noir_all.py && python3 verify_all.py` -> exit 0: TP=59 TN=41 FP=0 FN=0, CutoutPopInFrames=0, 3-way SHA-256 parity (shared.js 8d083ad3b3ac, standalone.js aacdb93455a7), archive integrity + CODESIGN deep strict OK.
- `./.build/test_webkit "$PWD"` -> **97/97 gates** (incl. 4 new r9 gates); default quick legibility matrix: 0 regressions across 12 fixture sets (torture 104 measured, 99% coverage). `gemini/typing-frame-p95-within-8ms-of-baseline` re-run isolated 2x: PASS (p95 16 vs 27 ms, 20 vs 20 ms).
- Mutation checks: reverting the badge, scrim, surfaceOnTop, pseudo-glyph or mask fix each fails its r9 gate.
- Perf (un-instrumented dev bundle, `--perf .build/r9/perf-sites.txt`, 2 runs): engine max slice persol 3/4 ms, nike 3/3 ms, yahoo 3/3 ms (r8: 24/19, 11/33, 19/14). Scroll p95 off->on: persol 18->19 / 19->19, nike 19->20 / 20->19 (r8 delta +21/+13 ms), yahoo 108->218 / 93->260 (Core-only bundle already +94/+98 ms). Idle: 0 Noir mutations on all three.
- Live captures `.build/r9cap/final3/`: apple.com/airpods-max 0 pixel regressions over 291 text boxes (hero title + subtitle on the guaranteed scrim, checked visually in side_0.png); aesop curated-sets 0/110; persol sunglasses 0/220; stripe.com/startups 1/322 (pre-existing `.env` chip over a cross-origin image, harness-only structural fallback).

### Not fixed / not reproducible (measured)
- yahoo.com scroll p95: Core alone (prepaint + Core, no enhance) already adds +94/+98 ms over no-Noir; the full r9 build adds +82..+308 ms in the same noise (the no-Noir baseline alone varies 51–263 ms). Engine JS during the 3 s scroll is ~80 ms with 3–4 ms max slices. The remaining cost is style recalc over Core's rewritten sheets on a page that mutates every frame (Core architecture).
- V3 stripe.com/startups: the live page no longer contains the GAMMA wordmark or the "Access financial benefits" card (full-page text/alt/aria search). The rest of the page captures clean apart from the pre-existing `.env` chip.
- aesop.com: the inactive carousel dot (a button `::before` darkened onto black) and the back-to-top arrow are still faint.

---

## [2026.2.4-r8] — 2026-11-29 (Independent Audit of r3–r7: 8 Confirmed Defects Fixed)

Hostile audit of `0e608ce..862481d`. Each defect reproduced in real WebKit (`fixtures/gates/audit-r8.html` + `fixtures/probe-audit-r8.js`, live probes) and gated in `test_webkit.swift` `runAuditRoundGates` (`r8/*`); every gate mutation-checked (`.build/r8/mut8.py`: the gate fails with its fix reverted).

### Fixed
- **Stripe Startups hero regressed to a grey slab (r4 chromatic guard) (`noir-enhance.js`):** the bridge's chromatic guard correctly stops photo-negating colourful WebGL scenes, but a white backdrop with a colourful wave then only got `brightness(0.55)` (white → `#8c8c8c`; nav/body text ~2.5:1). `syncCanvasDim()` now gives a mostly-light canvas (≥ 50% of opaque grid cells ≥ `0xB`) that has light text over it the full adaptation (`data-noir-canvas-dim="adapt"`); 3D product viewers (no text over them) stay un-inverted.
- **Sprite-button classifier deleted inline icons (r7) (`noir-enhance.js`):** any non-zero `px` background offset or `repeat-x/y` made a text element a "sprite button" with `background-image: none` — link icons at `0 4px` and bottom-anchored dotted underlines vanished. Now only negative-offset sprite slices or repeating strips not anchored at the bottom qualify.
- **Watermark dimming hit illustrations, missed the real watermark (r3/r4) (`noir-enhance.js`, Core Patch 3):** `readSvgPlan()` set `opacity: .16` on any ≥ 320×120 `aria-hidden` SVG with one bright shape (judged before Core's rewrite landed), and the Core guard protected every `aria-hidden` SVG, so illustration light plates stayed light on black; an external-CSS masthead watermark was not caught at all. Core guard is now masthead-only (`header`, `nav`, `[role=banner]`); enhance runs a deferred author-vs-current check (author pair < 1.6:1, now ≥ +0.6 and the fill itself lightened by Noir).
- **Gradient-masked containers stayed white (Core Patch 2, pre-r3) and r7 widened mask inversion (`tools/patch_core_engine.py`, `noir-enhance.js`):** any `mask-image` flipped a background to text polarity, so white carousels with fade masks stayed white on black; r7 widened `data-noir-mask-invert` to 600×180 for any mask. Both now require an image (`url()`) mask beyond icon size.
- **Corner product badges cost cutouts their mats (r7 `hasTextOverImage()`):** short single-line labels inside or overlapping the image ("Sustainable Materials") counted as editorial copy. Badge labels (< 32 chars, < 28 px tall, < 8% of the image) are excluded.
- **Raster ink judged only the text's vertical centre (pre-r3) (`rasterCoversRect()`):** a label straddling an image's top edge was inked `#0a0a0a` with half of it on black. Coverage is now also tested at 20% / 80% of the line height.
- **Unbounded pending canvas-text rechecks (r7) (`syncCanvasDim()`):** up to 200 elements × up to 18 hit-tests per run (scroll-driven), never expiring. Now on-screen only, ≤ 24 per run, dropped after 5 attempts.
- **Tainted 2D canvases re-sampled every second (r5) (`sample2dCanvasGrid()`):** each try re-created the scratch canvas and threw `SecurityError`. Tainted canvases are memoized.

### Verification Metrics (`2026.2.4-r8`)
- `python3 patch_noir_all.py && python3 verify_all.py`: exit 0 — Tier 1/1B incl. updated PASS C (masthead-only watermark guard + aria-hidden illustration negative), Tier 2 torture suite `TP=59 TN=41 FP=0 FN=0`, `CutoutPopInFrames=0`, `maxSliceMs` 0.66–0.99 ms (idle; one run under concurrent WebKit load hit 8.8 ms — load-induced, r7 also varies), 3-way SHA-256 parity (`standalone.js` `9cc7e688a713`, `shared.js` `df4acc82241d`), archive integrity, `CODESIGN DEEP STRICT OK`.
- `./.build/test_webkit "$PWD"`: **93/93 gates** (6 new `r8/*`), quick legibility matrix 12 fixtures × 6 combos → **0 regressions**.
- Mutation check: D1, D2, D3, D4, D5, D8 mutants each fail their `r8/*` gate. D6/D7 are bounded-work fixes without a visual gate.
- Live captures (`.build/r8cap`): stripe.com/startups hero dark + legible (was grey slab on r7), stripe.com/billing headline light, stripe.com/enterprise 0 flags, apple.com/apple-vision-pro 0 flags. Residual: apple.com/airpods-max "AirPods Max 2" over the hero video + Core-darkened scrim (pre-existing).
- Perf (`--perf` persol + nike, dev bundles): r8 total enhance work equal to r7 (427 vs 435 ms); max enhance slice 12–25 ms on both pages is PRE-EXISTING (0e608ce: 23 ms) — follow-up.

---

## [2026.2.4-r7] — 2026-11-29 (Real-Safari Remaining 6 Bug Classes: Sprite Buttons, Decorative Mats, Hero Logos, Canvas Re-check, Dynamic Re-Enable & Sibling Cohorts)

### Fixed (General Root-Cause Fixes Verified Across Tier-1, Tier-1b & 100-Fixture Tier-2 WebKit Suite)
- **Legacy UI sprite backgrounds & small dropdown icons (`noir-enhance.js`):**
  - Tightened `isPhotoUrlBackground(el, cs)` to require photo-sized rendered bounds (`width >= 120 && height >= 60`), reject explicit small `background-size` in either axis, and exclude negative-offset CSS sprites and UI icon URLs (`arrow`/`chevron`/`caret`/`dropdown`/`sprite`/`icon`) when not `cover`/`contain` — preventing `old.reddit.com` `"MY SUBREDDITS"` (`droparrowgray.gif`) from inking `#0a0a0a` on `#000000`.
  - Added general CSS sprite-button classifier (`data-noir-sprite-btn="1"` + empty matching-URL child cap `data-noir-sprite-cap="1"`) for compact (`16–56px` tall) buttons/bars with visible text and `repeat-x`/`repeat-y` or negative-offset sprite `url()` backgrounds — replacing bright white `old.reddit.com` sidebar Submit/Create sprite boxes with dark button surfaces.
- **Decorative transparent graphics overlapping readable card copy (`noir-enhance.js`):**
  - Expanded `hasTextOverImage(img, win, ctx)` to detect partial overlap (`>= 25%` of text area, excluding small opaque pill badges) down to `140×100px` and applied it across all `object-fit` modes in `isProductCutoutHeuristic()` and `runAsyncImageJob()` — preventing opaque `#c4c8ce` `studio-gray` mats over card copy (e.g., Stripe Startups).
  - Updated `classifyPixelsByClusters()` to keep vibrant colorful non-ecommerce graphics (`!maybeCutout && colorfulRatio >= 0.30 && darkLowSatRatio < 0.15`) unmatted (`opaque`).
- **Dark brand marks & wide hero logos on dark surfaces (`noir-enhance.js`):**
  - Added `hasOnlyVisuallyHiddenText()` helper (detecting `text-indent <= -999`, `font-size: 0`, `.visuallyhidden`/`.sr-only`, `clip: rect(1px...)`, and `<= 2×2px` child spans).
  - Widened CSS `mask-image` dark-fill inversion (`8×8` to `600×180`, hidden-text-safe), `planBackgroundCutout()` hero/brand logo bounds (`600×180`), `readSvgPlan()` (`600×160`, up to 96 shapes), `liftDarkPartsOfMultiChroma()` (`460×160`), and `runAsyncImageJob()` logo/cross-origin fallback bounds (`600×160`) — fixing pitch-black wordmarks (`GAMMA`, `" Vision Pro"`).
- **Delayed/unsampled hero canvas & pre-reveal media text contrast (`noir-enhance.js`):**
  - Increased `rasterBehind()` `elementsFromPoint` scan depth from `12` to `24` and added `pendingCanvasTextEls` tracking so light text over unsampled/pre-reveal hero media (e.g., Apple AirPods Max 2 hero) is re-checked as soon as `__noir_canvas_lum` arrives in `syncCanvasDim()`.
- **Dynamic `Re-Enable Now` stale ink verdict reset (`noir-enhance.js`):**
  - Reset `rasterInkVerdict`, `authorDarkCache`, `rasterRecheckedOnce`, `pendingRasterText`, `swatchAuthorDone`, `pendingSwatchAuthor`, and `pendingCanvasTextEls` in `teardownAll()`.
  - Re-verify `rasterCoversText()` on cached `rv === true` entries in `planTextContrast()` so mid-scroll re-enable over blurred/dimmed media (e.g., Apple Vision Pro scroll overlay) stays crisp white instead of reverting to black-on-black.
- **Sibling swatch & product-card cohort unity + `h4–h6` initial scan (`noir-enhance.js`):**
  - Stamped `data-noir-swatch-cohort="1"` in `syncVariantSwatchCohort()` (walking up to 6 ancestors, slot-aware) and added `syncProductCardCohort()` (`data-noir-card-cohort="1"`) to unify 2–4+ card product rows (e.g., Aesop Curated Sets, Persol swatches) while guarding `clearStaleMat()` against stripping cohort-unified mats.
  - Added `h4, h5, h6` to `INITIAL_SCAN_SELECTOR` so dark-navy (`#0a2540`) sub-headings (e.g., Stripe Enterprise) are always audited on initial pass.

### Verification
- `python3 verify_all.py`: 100% green — Tier-1 JSC (PASS 1–39, zero swallowed exceptions), Tier-1b Bridge & Core Guards, Tier-2 100-fixture WebKit Torture Suite (`TP=59 TN=41 FP=0 FN=0`, `1.0000 / 1.0000 / 1.0000 / 1.0000`, `CutoutPopInFrames=0`, `maxSliceMs=0.79ms`), 3-way SHA-256 parity across `Extension.appex` / `Mac Extension.appex` / `Noir-2026.2.4-Fixed-iOS.ipa`, `CODESIGN DEEP STRICT OK`.

---

## [2026.2.4-r6] — 2026-11-29 (Real-Safari 13-Site Visual Audit & Photo/Overlay/Wordmark Root-Cause Fixes)

### Fixed (Diagnosed from 26 Real-Safari Before/After Screenshots)
- **White text & white SVG wordmarks over dark photo cards (`noir-enhance.js`):**
  - Reverted the `r4` `isEditorialMat` narrowing (`&& matEl.getAttribute("data-noir-timg-kind") !== "product-cutout"`), which had bypassed `authorTextIsDark()` on `object-fit: cover` photo cards and forcibly inked author-white headings/descriptions/SVG wordmarks pitch black on Squarespace (`Website Editing`, `Business Email`, `Domains`, `Post your ideas`, `Showcase your work`), Aesop (`Cold-weather companions`), Persol B&W editorial (`Up to 50% off`), and Stripe customer cards (`runway`, `supabase`, `Linear`, `IIElevenLabs`).
  - Upgraded `hasTextOverImage()` to detect overlaid `svg` wordmarks and `div` captions so `object-fit: cover` editorial photos are not classified as product cutouts.
  - Tightened Frame-0 `collectFastCutoutCandidate()` to require real e-commerce signals (`isPdp || isEcommCdn || hasOuterProductCardText`) rather than generic `.carousel`/`.slider`/`.gallery` containers.
  - Fixed `runAsyncImageJob()`'s cross-origin `catch` branch to clear stale Frame-0 `data-noir-timg="studio-gray"` mats when `fallbackKind === "opaque"`.
- **Vibrant colorful transparent artwork matted gray (`noir-enhance.js`):** Tightened `isDark` in `classifyPixelsByClusters()` to `(lowSat && lum < DARK_INK_LUMINANCE) || (lum < 0.05 && maxCh < 95)` so vibrant purple/blue/magenta transparent graphics (e.g., Stripe Startups card graphic) are no longer counted as dark ink and given an opaque `#c4c8ce` `studio-gray` mat.
- **Blurred / translucent sticky photo overlays (`noir-enhance.js`):** Added `isBlurredOrDimMedia()` in `rasterBehind()` (`opacity < 0.65`, `filter: blur(...)`, or `brightness < 0.75`) so Noir never inks text `#0a0a0a` over blurred/translucent sticky photos that darkened over Noir's black canvas (e.g., Apple Vision Pro blurred scroll section).
- **Repeating pattern / SVG background false-positive inking (`noir-enhance.js`):** Added `isPhotoUrlBackground()` in `rasterBehind()` requiring `background-repeat: no-repeat` and excluding `data:image/svg+xml` patterns so repeating dot-grids/sprites never trigger `#0a0a0a` inking on `#000000` black.
- **Wide monochrome hero & header wordmarks (`noir-enhance.js`):** Widened `isLogoSized` in `readSvgPlan()` (`w <= 460 && h <= 115`, up to 64 shapes) and `isSmallLogo` in `runAsyncImageJob()` (`w <= 460 && h <= 115`) while keeping giant decorative watermarks strictly at `h >= 120`, fixing wide dark wordmarks (e.g., `" Vision Pro"`, `"Aēsop."`).

### Verification Metrics (`2026.2.4-r6`)
- `python3 patch_noir_all.py`: exit 0 (`Noir-2026.2.4-Fixed-macOS.zip` 12,616,808 B; `Noir-2026.2.4-Fixed-iOS.ipa` 15,455,654 B).
- `python3 verify_all.py`: exit 0 — Tier 1 (PASS 1–33 + zero swallowed exceptions), Tier 1B (B1–B5 + C + D), Tier 2 Torture Suite **100/100** (`TP=59 TN=41 FP=0 FN=0`, `CutoutPopInFrames=0`, `maxSliceMs=0.61ms`), 3-Way SHA-256 Parity (`626c6502079a` / `b721f82e9346` / `82b5dad89ab1` / `6c819a9280d3` / `3886c5b581cd` / `1bb64822334a`), Archive Integrity, and `CODESIGN DEEP STRICT OK`.
- Live Safari verification via Computer Use paused pending Mac unlock (`SCREEN_LOCKED`).

---

## [2026.2.4-r5] — 2026-11-29 (Adversarial Review Hardening & Frame-1 WebGL / Canvas Taint Isolation)

### Fixed (Caught via 4-Lens Hostile Adversarial Review)
- **Frame-1 static/on-demand WebGL chromatic guard (`noir-main-bridge.js`):** In `scheduleGlSample()`, added an `urgentVerify` fast path (`st.clear && st.pixel === null && st.n === 0`) so light-cleared WebGL canvases sample their first drawn frame immediately via microtask before frame 1 composites. Eliminates the 250ms flash—and permanent photo-negation on static/on-demand 3D product viewers—when a colorful 3D scene clears white.
- **Tainted 2D `<canvas>` isolation (`noir-enhance.js`):** Moved `sample2dCanvasGrid()` off `sharedSampleCanvas` onto a dedicated 8×5 `canvas2dSampleCanvas` that is discarded immediately on `SecurityError` and freed in `teardownAll()`/`pagehide`. Prevents a single cross-origin-tainted 2D canvas (e.g., map tile or ad canvas) from permanently poisoning `sharedSampleCanvas` for all logo and product-cutout classification on the page.
- **Retina `@2x` CSS sprite-sheet cropping (`noir-enhance.js`):** Extended `sampleSpriteDrawable()` to scale `sx`/`sy`/`w`/`h` by `naturalWidth / backgroundSizePx` when `background-size` uses explicit pixel dimensions.
- **Dynamic stale-attribute cleanup (`noir-enhance.js`):** Cleared stale `data-noir-svg-watermark` when a giant decorative SVG shrinks or its fill darkens, and cleared stale `data-noir-bg-grad` on intermediate nested pill wrappers when `!hasMidGrad`.
- **Patch 17 maintainability (`tools/patch_core_engine.py`):** Documented the empirical rationale for the `48px` / `5%` / `360×140` / `18%` opaque-photograph thresholds.

### Verification Metrics (`2026.2.4-r5`)
- `python3 patch_noir_all.py`: exit 0 (`Noir-2026.2.4-Fixed-macOS.zip` 12,615,827 B; `Noir-2026.2.4-Fixed-iOS.ipa` 15,455,164 B).
- `python3 verify_all.py`: exit 0 — Tier 1 (PASS 1–33 + zero swallowed exceptions), Tier 1B (B1–B5 incl. frame-1 static WebGL chromatic guard + C + D), Tier 2 Torture Suite **100/100** (`TP=59 TN=41 FP=0 FN=0`, `CutoutPopInFrames=0`, `maxSliceMs=0.95ms`), 3-Way SHA-256 Parity (`626c6502079a` / `b721f82e9346` / `ec5f7f84b6b3` / `6c819a9280d3` / `a87556e25620` / `1bb64822334a`), Archive Integrity, and `CODESIGN DEEP STRICT OK`.
- Real WebKit (`./.build/test_webkit --legibility quick "$PWD"`, user host run on `r4`): **24/24 gates passed, 0 regressions** across all 12 fixture suites (`app-dynamic`, `cascade-edges`, `dashboard`, `docs-code`, `ecommerce`, `email-inline`, `forms-auth`, `logos`, `native-dark`, `news-article`, `oled-torture`, `torture`).

---

## [2026.2.4-r4] — 2026-11-29 (Deep Regression Audit, Photo-Negation Protection & Dual-System Hardening)

### Fixed (Core Photo-Negation, `r3` Regressions & Edge-Case Gaps)
- **Core Patch 17 — Opaque Photograph Protection (`tools/patch_core_engine.py`):** Extended `WNImageAnalyzerV2._analyzeImage` to return `transparentRatio` and guarded `WNImageAnalyzerV2.shouldInvertImage` so Core Noir never photo-negatives opaque B&W portraits, grayscale editorial photos, or low-saturation product photographs (`transparentRatio < 0.05` for images `> 48px`, or `transparentRatio < 0.18` for large images `> 360×140px`). Genuine transparent dark logos/wordmarks and tiny `<= 48px` monochrome UI icons still invert cleanly.
- **WebGL Chromatic Guard & Immediate Tagging (`noir-main-bridge.js`):**
  - Added a chromatic pixel guard (`colorful / counted < 0.15` where `sat >= 0.25 && lum > 0.12 && lum < 0.88`) to `data-noir-canvas-adapt="1"` so colorful 3D product renders and maps on white WebGL backdrops are never blindly photo-negatived while still publishing their 8×5 `data-noir-canvas-lum` grid.
  - Tagged WebGL canvases with `data-noir-webgl="1"` immediately on first draw (`scheduleGlSample`) and `clearColor`, with full cleanup on teardown in `removeCssFromClosedRoots()`.
- **2D `<canvas>` Luminance Restoration (`noir-enhance.js`):** Restored 2D `<canvas>` support in `canvasIsLightAt()` via `sample2dCanvasGrid()` (1s-TTL `WeakMap` cache on `sharedSampleCanvas`, `try/catch` for tainted canvases) while keeping unsampled WebGL canvases (`data-noir-webgl="1"`) safely gated.
- **Selective Gradient-Only Pill Input Reset (`noir-enhance.js`):** Replaced the `r3` blanket `[data-noir-input-transparent="1"]:not([data-noir-fade-mask="1"]) { background-image: none !important; }` rule (which stripped `url()` magnifying-glass icons inside search inputs) with selective `data-noir-bg-grad="1"` tagging on nested pill inputs/wrappers whose `backgroundImage` contains `gradient(` without `url(`.
- **Multi-Line Wrapped Heading Protection (`noir-enhance.js`):** Upgraded `rasterCoversText()` to verify ALL wrapped line boxes (`el.getClientRects()`, up to 6 lines) via `rasterCoversRect()`, preventing multi-line headings that wrap off a photo onto `#000000` black from being inked `#0a0a0a`.
- **CSS Sprite-Sheet Logo Handling (`noir-enhance.js`):** Added `parseSpriteOffsetPx()` and `sampleSpriteDrawable()` (with clamped source coordinates to prevent `IndexSizeError`) in `planBackgroundCutout()`, keyed sprite caches by `url#bgPos#WxH`, and mapped sprite-sheet logos to `"colorful-art"` (`halo`) instead of padding-altering `light-pill`/`white-mat`.
- **External-CSS Giant Decorative SVG Watermark Dimming (`noir-enhance.js`):** Added `data-noir-svg-watermark="1"` (`opacity: 0.16 !important;`) in `readSvgPlan()` for giant decorative header/banner/`aria-hidden` SVGs (`>= 320×120px`) whose external-CSS fill was Core-lightened (`L > 0.55`).
- **`withNoirSheetsOff()` Mutation Feedback Guard (`noir-enhance.js`):** Wrapped `withNoirSheetsOff()` with `isFlushingWrites = true` and drained `headObserver.takeRecords()` in `finally` before restoring `isFlushingWrites`, preventing toggling `.disabled` on `style.noir` from triggering `headObserver` -> `scheduleRepair(true)` loops.
- **`isEditorialMat` Product-Cutout Narrowing (`noir-enhance.js`):** Excluded `data-noir-timg-kind="product-cutout"` from `isEditorialMat` in `syncLightMatOverlays()` so overlays on `object-fit: cover` product cutouts still receive dark inking.

### Added / Updated
- **Regression tests:** Updated PASS 33 in `run_jsc_v2_tests.js` (selective gradient reset + `url()` search-icon preservation + watermark CSS), and added PASS B5 (WebGL chromatic guard + `data-noir-webgl` teardown) and PASS D (Core Patch 17 `WNImageAnalyzerV2.shouldInvertImage` opaque-photo protection) in `run_jsc_v3_regressions.js`.
- **Documentation:** Updated `CLAUDE.md` Core patch count (16 → 17) and `CHANGELOG.md`.

### Verification Metrics (`2026.2.4-r4`)
- `python3 patch_noir_all.py`: exit 0 (`standalone.core.patched.js` 1,375,592 B; `shared.js` 251,061 B; `Noir-2026.2.4-Fixed-macOS.zip` 12,613,633 B; `Noir-2026.2.4-Fixed-iOS.ipa` 15,454,072 B).
- `python3 verify_all.py`: exit 0 — Tier 1 (PASS 1–33 + zero swallowed exceptions), Tier 1B (B1–B5 + C + D), Tier 2 Torture Suite **100/100** (`TP=59 TN=41 FP=0 FN=0`, `CutoutPopInFrames=0`, `maxSliceMs=1.57ms`), PDP/LCA/Fault-Injection, Syntax, Static Contracts, Core Patch Contracts, 3-Way SHA-256 Parity (`6a2f54d0d883` / `ccd4369eb5a5` / `426f3bd80ed2` / `6c819a9280d3` / `419817fb9032` / `1bb64822334a`), Archive Integrity, and `CODESIGN DEEP STRICT OK`.
- `swiftc -O test_webkit.swift -o .build/test_webkit`: exit 0 (runtime execution of `.build/test_webkit` remains blocked inside the agent Seatbelt sandbox by `com.apple.coreservices.launchservicesd` XPC denial; run `./.build/test_webkit --legibility quick "$PWD"` directly in host Terminal for live WebKit verification).

---

## [2026.2.4-r3] — 2026-11-28 (Forensic Audit & Direct Fix Takeover)

### Fixed (Real-Safari Regressions & Dual-System Conflicts)
- **Dark-plate SVG badges (`noir-enhance.js`):** Added `isDarkPlateShape()` (`>= 45%` SVG area) in `readSvgPlan` and `liftDarkPartsOfMultiChroma`. Dark-plate badges with light/white foreground glyphs (e.g., Stripe Enterprise URBN / Le Monde black rounded squares) are no longer lifted to `#e8e8e8` (which produced illegible white-on-light-gray); they now keep their dark plate + white glyphs intact with a subtle `data-noir-svg-badge="1"` edge halo.
- **Decorative colorful transparent PNGs (`noir-enhance.js`):** Tightened `classifyPixelsByClusters` so non-ecommerce transparent artwork with near-zero dark pixels (`darkRatio < 0.05 && fDarkEdge < 0.12 && !hasDarkCluster`, e.g., Stripe Startups purple-pink diagonal graphic) stays `"opaque"` instead of receiving an opaque `#c4c8ce` `studio-gray` mat.
- **Straddling text & white SVG wordmarks on photo cards (`noir-enhance.js`):**
  - Tightened `rectsOverlapMat` for wide text blocks (`cw > 140px`) from `0.45` to `0.78` area overlap plus 12px horizontal edge containment, preventing text straddling `#000000` black + a light mat from being inked `#111111` over black.
  - Fixed `authorTextIsDark` for `<svg>` elements to inspect painted child shapes (`path, circle, rect, polygon, ...` outside `<defs>/<symbol>/<mask>`) instead of the `<svg>` root's default `fill: rgb(0, 0, 0)`, which had misclassified white SVG wordmarks (e.g., Runway, Supabase, Linear, ElevenLabs) as dark and inverted them to pitch black via `filter: brightness(0)`.
  - Widened `isEditorialMat` in `syncLightMatOverlays` to any `object-fit: cover` `<img>` so cover-fit photo cards with SVG wordmarks always verify author darkness before inking.
- **False-positive `rasterBehind` / `data-noir-text="ink"` (`noir-enhance.js`):**
  - Added `canvasIsLightAt(cv, px, py)` consulting the bridge's 8×5 `data-noir-canvas-lum` grid so transparent (`-`), dark (`< 8/15`), or unsampled WebGL canvases never prematurely ink hero headlines `#0a0a0a` on `#000000` (e.g., Stripe Billing hero).
  - Added `rasterCoversText(el, r, win, ctx)` verifying both left and right endpoints (plus center for `width > 120px`) so headings spanning `#000000` black + a raster (e.g., Apple Vision Pro `" Vision"`) are never inked black-on-black.
  - Ensured `syncCanvasDim` always calls `revalidateRasterInk()` even on early return.
- **Small dark CSS `background-image` header logos (`noir-enhance.js`):** Added a dedicated header/nav chrome branch in `planBackgroundCutout` (`24×16`–`320×100px`) supporting CSS image-replacement logos (`text-indent <= -999` or `font-size: 0px`, e.g., old.reddit `#header-img` wordmark).
- **Giant decorative header watermarks (`noir-enhance.js` + `tools/patch_core_engine.py`):**
  - Gated `readSvgPlan`'s inline `<style>` dark-fill rewrite behind `isLogoSized` (`<= 240×120px`) so giant decorative background SVGs (e.g., The Verge header watermark) are not turned bright `#e5e5e5`.
  - Added `window.__noirIsDecorativeWatermarkSvg` (with `viewBox.baseVal` fallback) to Core Patch 3 (`__noirIsProtectedSvg`) so Core Noir does not blast giant `aria-hidden` / header-banner watermarks to bright white behind white nav text.
- **Composer pill light gradients (`noir-enhance.js`):** Added `[data-noir-input-transparent="1"]:not([data-noir-fade-mask="1"]) { background-image: none !important; }` and extended the `isNestedPillInput` intermediate-wrapper loop to catch gradient-bearing wrappers (e.g., ChatGPT `"Ask anything"` composer pill).
- **macOS codesign & zip cleanliness (`patch_noir_all.py`):** Switched `ditto` from `--sequesterRsrc` to `--norsrc` so packaged macOS zips do not embed `._` / `FinderInfo` resource forks that fail `codesign --verify --deep --strict`.

### Added / Updated
- **Regression tests:** Added PASS 30–33 in `run_jsc_v2_tests.js` and decorative watermark tests in `run_jsc_v3_regressions.js`.
- **Documentation & nomenclature:** Created `CHANGELOG.md`, updated `tools/patch_core_engine.py` docstring (13 → 16 patches), and documented the changelog & nomenclature standard in `CLAUDE.md`.

### Verification Metrics (`2026.2.4-r3`)
- `python3 patch_noir_all.py`: exit 0 (`Noir-2026.2.4-Fixed-macOS.zip` 12,604,110 B; `Noir-2026.2.4-Fixed-iOS.ipa` 15,449,277 B).
- `python3 verify_all.py`: exit 0 — Tier 1 (PASS 1–33 + zero swallowed exceptions), Tier 1B (B1–B4 + C), Tier 2 Torture Suite **100/100** (`TP=59 TN=41 FP=0 FN=0`, `CutoutPopInFrames=0`, `maxSliceMs=0.58ms`), PDP/LCA/Fault-Injection, Syntax, Static Contracts, Core Patch Contracts, 3-Way SHA-256 Parity, Archive Integrity, and `CODESIGN DEEP STRICT OK`.
- `swiftc -O test_webkit.swift -o .build/test_webkit`: exit 0 (runtime execution of `.build/test_webkit` is blocked inside the agent Seatbelt sandbox by `com.apple.coreservices.launchservicesd` XPC denial; run directly in Terminal on host macOS for live WebKit grading).

---

## [2026.2.4-r2] — 2026-11-27 to 2026-11-28 (Claude Code Multi-Session: `b485e21..0e608ce`)

### Kept (Verified Improvements)
- **Core Noir Patches 12–16 (`tools/patch_core_engine.py`):** Late-parse `DOMContentLoaded` inline scan (Patch 12), `WNHost.onStyleDidComplete` -> `onStylesUpdated` bridge (Patch 13), `background` shorthand → longhand rewrite preserving `background-clip: text` (Patch 14), Shopify `.gradient` `var(--noir-bg-gradient-background, transparent)` (Patch 15), and out-of-`<body>` managed `<style>` placement fixing React hydration `#418/#423/#425` (Patch 16).
- **Core QR / 2D-barcode SVG guard (`__noirIsQrSvg`):** Shared metadata + structural black/white module-grid detector across Core and Enhance.
- **Perceptual legibility & Cascade (`noir-enhance.js`, `noir-prepaint.js`):** `@layer noir-floor` cascade layer, adaptive OKLCH legibility floor across all themes (Black/Dark/Gray/Sepia/custom), CSS `background-image` cutout mode pipeline, subframe `rAF` + 50ms fallback, and in-flight full-pass merging (preventing restart starvation).
- **MAIN-world bridge (`noir-main-bridge.js`):** Microtask-deferred closed Shadow DOM sheet injection (surviving `innerHTML` re-renders) and FBO-safe rate-limited WebGL `readPixels` 8×5 luminance grid.
- **Test tooling:** Fixed `test_webkit.swift` (`WKErrorDomain Code=5`), added `run_jsc_v3_regressions.js`, `legibility-probe.js`, `tools/capture.py`, `tools/crawl.py`, and `tools/triage.py`.

### Regressions / Issues Introduced (Repaired in `2026.2.4-r3`)
- Dark-plate SVG badges lifted to white-on-light-gray (`readSvgPlan`).
- Bright decorative transparent PNGs given `studio-gray` mats (`classifyPixelsByClusters`).
- Wide text straddling `#000` + mat inked `#111` (`rectsOverlapMat` at `0.45`), and white SVG wordmarks over photo cards inverted to black (`authorTextIsDark` reading `<svg>` default black fill).
- Single-point `rasterBehind` over unsampled/dark WebGL canvases inking hero headlines dark-on-black.
- Giant decorative header watermark inverted to bright white behind white nav text.
- Nested composer pill gradient left visible (`[data-noir-input-transparent="1"]` missing `background-image: none`).
- `noir-enhance.js` grew from 3,636 → 5,017 lines; `.build/` grew to 5.4 GB of scratch captures; `/Applications/Patched-Noir.app` failed `codesign --verify --deep --strict` due to FinderInfo/fpfs xattrs; `tools/patch_core_engine.py` docstring drifted (still listed 13 of 16 patches).

---

## [2026.2.4-r1] — 2026-11-27 (Pre-Transfer Baseline: `b485e21`)

- Initial unified Noir 2026.2.4 patched architecture: 11 Core Noir patches in `tools/patch_core_engine.py`, zero-thrash `noir-enhance.js` (3,636 lines) / `noir-prepaint.js` / `noir-main-bridge.js`, 100/100 Tier 2 fixtures (`CutoutPopInFrames=0`, `maxSliceMs=1.03ms`), 3-way SHA-256 parity across `Extension.appex` / `Mac Extension.appex` / `Noir-2026.2.4-Fixed-iOS.ipa`, and `codesign --verify --deep --strict` clean.
