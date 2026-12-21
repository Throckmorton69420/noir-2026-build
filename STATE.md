# STATE — Noir 2026.3 patched build   (updated 2026-12-19, 2026.3-r15b)

## Goal
Zero-lag, zero-pop-in OLED dark mode across macOS Extension.appex, Mac Extension.appex and the unsigned iOS .ipa,
never less legible than without Noir. Invariants: CLAUDE.md. History: CHANGELOG.md.

## Historical Lessons Applied (from Archive; G01–G17 / C01–C13)
**Spans covered.** Read in full from the user's Mac archive (noir-ordered-archive-2026-12-18): 00_master_timeline.txt,
00_claude_sessions_ordered.txt, 00_gemini_threads_ordered.txt (Gemini threads G01–G17: titles and dates only). Sessions
were matched to commits by timestamp: C09 -> c7a6534 (2026.2.4-r14), C10 -> cfcf762 (r15), C11 -> an uncommitted v4
rewrite (Dec 6–7), C12 -> a3fbff4..a8d118d (r16), C13 -> 2c9ec47..a1de9ff (r17, r18); for those the committed STATE.md
and CHANGELOG sections r14–r18 were read in full from git history. **Not covered:** the raw C10, C12 and C13 session
logs (31.5, 42 and 45 MB: the Mac file tool reads ~1 MB and copies at most 30 MB: "The file is too large to be read",
"Not attached: the file could not be searched whole for keys and passwords... It may be too large") and C11 (12.5 MB),
which the tool withheld ("it may hold a key or password"; only the user can attach it). C01–C08 come from this repo's
78 commits Nov 27–Dec 17, CHANGELOG, STATE and FORENSICS_REPORT.

| # | Lesson (archive code) | What happened | Applied in r14 |
|---|---|---|---|
| H1 | Harness blind spot (C13, 2026.2.4-r17) | r16 was "verified" in a harness that could not read cross-origin `<img>` pixels; Safari's extension world can (test_webkit.swift runs with webSecurityEnabled=false), so the shipped pixel path was never graded | WebKitGTK harness gains `NOIR_PIXELS=extension` (set_disable_web_security). On r14d7 it found 20 copy failures the tainted path hid: every "N colors" label on plp-xo at contrast 1.33–1.48, the user's persol screenshot. Fixed (lumRange models the object filter); r14 suite, xo suite and mutants now run on both paths [WK] |
| H2 | Stalls blamed on the engine (C13, r18) | harness stalls were keychain prompts, not Noir | a run that does not settle is diagnosed before it is called a defect: frames-hidden-xo "unsettled" was SETTLE_JS waiting on zero-size frames that by design boot only when shown; the check now skips them and a reveal job proves a shown frame boots [WK] |
| H3 | Dead ends repeated (C13, r18 STATE) | per-slice predictive deadline, 2x headroom, chunk deferral after writes, Core JS throttling, grid fallback over hit-test stacks, MessageChannel alone for catch-up | none reused; r14 perf work is cost removal only (koff margins, no new schedulers) |
| H4 | Per-symptom attribute creep (C10 r15 -> C11 v4 rewrite) | each symptom got its own data- attribute and branch until the engine was rewritten | r14 adds no new per-site or per-symptom attribute; data-noir-koff is fixed (margins, release on theme switch), not multiplied; grid rule is structural (repeated priced siblings) |
| H5 | Core-vs-Enhance ownership war (2026.2.4-r12/r13 titles; r16 "8-ID enhance specificity") | competing selectors and escalating specificity | no selectors, !important or hardcoded greys added; keyed grounds come from objectTile only, copy is judged against what that owner paints |
| H6 | Punting real pages (2026.2.4-r10 Persol/Yahoo "documented as blocked"; 92ca901 "noise-bound") | user-reported pages left open as pre-existing | the persol label and USPS white-frame reports each get a root cause and a fixture (plp-xo; Patch 30 + race-iframes-xo-standalone) |
| H7 | Mock confidence / verification drift (C01–C13 "0 regressions" every release) | passes in toy captures while Safari failed | every claim carries [WK]/[UNIT]/[DEVICE]; Persol, Apple, USPS, Google remain [DEVICE]; final build re-runs everything after the last change with 3-way SHA parity |

## 2026.3-r15 (2026-12-18) — Persol variant thumbnails, the 42-assertion OLED benchmark, Nightmare tier

Tiers: **[WK]** WebKitGTK 2.52 on the tested staging (both pixel paths unless stated: tainted = cross-origin pixels
unreadable, readable = `NOIR_PIXELS=extension`, Safari's extension world); **[WK-REPRO]** the same on a faithful
two-origin reproduction of a live site's structure (never the live site); **[UNIT]** static/JSC; **[DEVICE]** needs Safari
27.3, macOS or a device. No r14/r14b work was reset: Patches 23–34, NOIR_PIXELS, E3, E10 and every keep-list item stand.

### r15 findings
| ID | Finding | Tag | Evidence |
|---|---|---|---|
| P1 | persol.com PO8004V (user's iPhone, after r14b): the four colour-variant thumbnails kept light grey plates (232,233,237) while the main photo was keyed | CONFIRMED BUG, fixed | Root cause on Safari's readable path: clear demo lenses let the studio ground show through the frame, `boxLight` 0.31–0.34 failed `<= 0.3`, and the tight crops put only 0.88–0.90 of the ring on the backdrop (`>= 0.9`). Now `deepLight` (backdrop pixels with no object pixel within 2 samples: eyewear 0.02–0.08, white objects 0.28–0.43) and `RING_STUDIO = 0.8`. pdp-swatch-xo (the user's own thumbnails at 64 px): hero 1.000, all 8 thumbnails 0.917–1.000 keyed, swatch_check FAILS 0 on both paths [WK]; 32 px sampler vectors in JSC suite 16 [UNIT]; the old rule reproduces the screenshot (s1-0 keyed 0.000); mutants r15-deep-light, r15-ring-studio, r15-deep-light-white killed. On the phone [DEVICE] |
| P2 | persol promo banner is dark slate (38,41,48), not #000 | BY DESIGN | the author's #262930 band is a dark surface; Core keeps it a dark surface (black theme rgb(40,40,40)), not a light island (B6 clean) [WK]; the exact device colour [DEVICE] |
| O1 | oled-torture (hard gate): shadow-only buttons and cards merged into #000, a near-black colour swatch lost its ring, a `brightness(0)` icon stayed black | CONFIRMED BUG, fixed | 6 regressions -> 0 on mac and iPhone [WK]; mutants r15-shadow-edge, r15-elevation-oklch, r15-dark-swatch-ring, r15-brightness-ink killed. A shadow-only surface keeps its fill and takes a hairline edge on every dark theme: an earlier r15 step lifted it on lighter dark themes and the full sweep caught the Gray theme's muted card copy at 3.99:1 (author 7.7); legibility matrix 15 -> 0 [WK] |
| O2 | 42-assertion benchmark on every fixture (injected-auditor.js + oled42_check.py screenshot assertions) | CONFIRMED BUGS, fixed | 164 findings -> 2 (tainted) / 0 (readable) [WK]; auditor false positives fixed in the auditor, each documented in a comment there (frame-local rects, text over CSS art, occluded logos, outlined text, color()/oklch() rings) |
| O3 | text the author left below AA on its own dark design (native-dark stand-down) | CONFIRMED BUG, fixed | deep-pass text floor `data-noir-ndfg` (hue kept; clip-text gradients; mask icons) [WK]; mutant r15-nd-text-floor killed |
| O4 | copy over media below AA after the relative floor; outlined pill over two-tone art | CONFIRMED BUG, fixed | same hue at an AA lightness, else an 85% theme-ground scrim for a pill: b-laptop-2 4.31 -> 4.59, b-watch-2 (readable) 1.39 -> 6.22 [WK] |
| O5 | interactive fills one tier above the page on dark themes | CONFIRMED BUG, fixed | mutant r15-control-floor killed [WK] |
| A2 | back/forward cache | CLEAN | new `bfcache` suite: load, follow a link, Back; page restored from the cache (pageshow and pagehide persisted), Core active, #000 canvas, light copy, bf_check FAILS 0 on 4 jobs [WK]. The harness had kept no page cache (DOCUMENT_VIEWER); bf jobs use WEB_BROWSER |
| A3 | prerendering | UNVERIFIED (disposition) | WebKitGTK 2.52: `document.prerendering` undefined, speculation rules supported; Noir has no prerender code, its scripts run at document_start on any load. Safari 27.3's prerender and content-script timing [DEVICE] |
| A8 | sandboxed iframe with no ancestorOrigins and no referrer | UNVERIFIED (disposition, unchanged from r14) | themes from its own URL, so a parent the user disabled can still have such a frame themed; srcdoc sandboxed frame renders dark (R9) [WK]; Safari [DEVICE] |
| N0 | Nightmare/Perf URLs live | BLOCKED (cannot run here) | every host refused at this VM's network proxy (HTTP 403 "this session's network settings don't allow this host"): reddit, shoelace, logitech, ikea, shadcn, mui, airbnb, wikipedia, katex, mermaid, yahoo, stripe, dailymail; persol, apple, usps, google refused earlier (persol scrape also denied by the safety check, not retried) |
| N1 | MediaWiki math fallback SVG (black glyph ink inside `<img>`) invisible on Safari's readable path | CONFIRMED BUG, fixed | the 64x12 sample smeared 1.5 px strokes below the opaque cut (0.4% opaque -> "none"). Faint ink with nothing opaque is re-read through the same 64x32 sampler in tiles at up to 4x (`sampleTiled`) -> invert [WK-REPRO]; mutant r15-thin-ink killed. Tainted path: white plate (legible; a light island by design there) |
| N2 | Stripe-style hero: navy headline over a light WebGL/2D canvas lightened onto it (2.96:1) | CONFIRMED BUG, fixed | copy over a canvas nobody read keeps the author's pairing; only a canvas the bridge darkened keeps Core's colours. 7.2–11.4:1 [WK-REPRO]; mutant r15-canvas-auth killed |
| N3 | Mermaid flowchart: labels lightened on light lavender nodes (1.2–1.5:1, dark themes) and darkened with their darkened nodes (1.04:1, Sepia and Paper) | CONFIRMED BUG, fixed | a shape under its own label (`<text>` or foreignObject) is that label's surface: where the label's ink reads below 3:1 on it, the shape takes its fill with the lightness flipped (hue kept) when that is the theme's polarity and clearly better, `data-noir-surface="shape"` (planSvg owns it; svg children are never planSurface'd). nightmare-xo matrix 14 -> 0, nightmare_check 0 [WK-REPRO]; mutant r15-label-surface killed |
| N4 | Airbnb-style wishlist heart over a listing photo recoloured to 72% white (1.4–1.65:1 on a light photo) | CONFIRMED BUG, fixed | an svg laid straight on a photo gets its inline author paints back (`data-noir-surface="paint"`, values from its own style declaration); stylesheet paints keep Core's [WK-REPRO]; mutant r15-author-paints killed |
| N5 | strict-CSP nonce page (benchmark #40) | CONFIRMED BUG, fixed (r15b) | csp-lifecycle: the page's CSP refuses the `<style>` elements Core and enhance insert, so the body stayed white. A constructable sheet adopted through `document.adoptedStyleSheets` is not governed by `style-src` [WK]: on the first `style-src` violation the prepaint mirrors every refused Noir `<style>` (text, its `media`) into one adopted sheet (`replaceSync`) and keeps it in step with a MutationObserver. csp-lifecycle: 9 -> 1 auditor finding per viewport, legibility matrix 21 -> 0 cells, #000 canvas, focus ring judged [WK]; mutant r15-csp-mirror killed. The one finding left is the auditor's H40 report itself (see #40). The page's nonce is never copied onto Noir's styles: that would defeat the site's policy. Safari [DEVICE] |
| N6 | tiles-xo on the custom-navy theme: outlined "Buy" in the author's blue over its art 2.69:1 where the floor is 2.70 (pixel judge, 7 matrix cells) | CONFIRMED BUG, fixed (r15b) | root cause: custom-navy dims images (`brightness`), so on the tainted path the copy had no backdrop sample and kept the author's blue over art Core had darkened. Copy over a dimmed picture with no readable sample is now planned against the dim level as its backdrop (dark author ink only). tiles-xo matrix 7 -> 0, Gray theme still 0 (the shadow-only edge from O1 is unchanged) [WK]. tiles-xo's outlined Buy is now also held by the pill ground (D14t), so the rule has its own fixture, dim-copy-xo (plain blue link and grey caption, no pill): 7 custom-navy cells fail without it, 0 with it; mutant r15-dim-copy killed there. The first try (keying a tainted background image) changed nothing and was removed |
| S1 | scroll away and back (found by the new #36 smooth-scroll phase, which returns to the top before the screenshot) | CONFIRMED BUG, fixed (r15b) | (a) tiles-xo mac tainted: the outlined "Buy" fell back to 3.56:1. The re-judge when its picture came back into view read Noir's own pill ground as the author's scrim and restored "transparent" over it; our own ground is now skipped as a scrim and kept (`ownPillGround`). (b) tiles-xo iPhone: the sticky frosted nav turned light (Y 0.54–0.56 across the top): while a picture passed under it its links were judged over that picture and the author's light glass was restored, and nothing released it when the page scrolled back. Restored author scrims are now owned by the copy that needed them (released with the last owner), and copy in a fixed or sticky box is re-checked once the scroll stops. tiles-xo, media-copy, keyview-xo clean on both viewports; full benchmark both paths only H40 [WK]; mutants r15b-pill-own-ground, r15b-sticky-release killed |
| G36 | benchmark #36, style reads during scroll | CONFIRMED BUG (newly measurable), fixed (r15b) | the auditor wraps the PAGE world's `getComputedStyle`, which never sees Noir's calls (Noir runs in its own content world, as in Safari): every G36 report so far was the fixtures' own scripts (stack traces: keyview-xo.html:65/69). The harness now installs the same counters in Noir's world and adds the spec's own setup: a 1.5 s programmatic smooth scroll on the page at rest, with the page's node mounts counted (`pure36`); oled42_check judges #36 there with the auditor's threshold (15) and keeps the first-pass lazy-scroll count as a note. Measured that way Noir read styles up to 1,156 times in one smooth scroll (lazy region planning as regions came near). Now nothing is planned while the page or a large scroller scrolls: work waits for 150 ms of quiet (the one exception is the verdict for an `<img>` already on screen, so it never shows undecided), tickers and small scrollers do not count, and past 4 s of continuous deferral one slice runs. Also: a verify job keeps this generation's ancestor layers, `object-fit` is read once per picture per generation, a clip's overflow once per 2 s arming window. All 82 benchmark jobs: 0–7 reads per smooth scroll (71 at 0), #36 PASS [WK]; mutant r15b-scroll-quiet killed (1,188 reads without the gate). Regions are planned a viewport ahead at rest, so a fling longer than a screen can show Core-only colours until it stops [DEVICE feel] |
| D14t | tiles-xo (mac, tainted): outlined "Buy" over the watch art 3.56:1 | CONFIRMED BUG, fixed (r15b) | no pixels to judge on the tainted path: a transparent pill over media nobody can read now gets the theme scrim (theme background at 85%, same as the readable path's pill scrim). oled42 tiles-xo 1 -> 0 [WK]; mutant r15-pill-unread killed |

### r15b final verification (build ff1f00a staging = the r15b packages; same VM, same runner)
| Check | r15 (8df5820) | r15b (ff1f00a) | Tier |
|---|---|---|---|
| Full sweep (`noir_runner.py all`) | 2804 jobs, 0 missing/timeouts/unsettled | 2804 jobs, 0 missing/timeouts/unsettled, + 52 for the new dim-copy-xo fixture | [WK] |
| Legibility, fixtures / matrix (6 themes x 7 image modes) | 0 / 28 (21 csp-lifecycle N5, 7 tiles custom-navy N6) | 0 / 0 | [WK] |
| copy_contrast / ring_check / swatch_check / nightmare_check | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 (both paths) | [WK] |
| gallery_check, readable / tainted | 0 / 4 (R12) | 0 / 4: the one g-life slide in 4 cells, not resolvable without pixels (R12b) | [WK] |
| 42-assertion benchmark, tainted / readable (82 jobs each) | 19 / 18 | 2 / 2: the H40 report on csp-lifecycle mac + iPhone only (#40, N5) | [WK] |
| #15 gray-ramp (ramp_check, matrix vs the author's page), tainted / readable | not implemented | 0 of 3,143 / 1 of 3,143 in one run, intermittent (R15i), 0 in 1,400 reruns | [WK] |
| #36 smooth scroll at rest, Noir's style reads (82 jobs) | not measurable (page-world counters) | 0–7, 71 of 82 at 0 | [WK] |
| BFCache (bf_check) | 0 of 4 | 0 of 4 | [WK] |
| JSC v4 | 16/16 | 16/16 (suite 9 adds the Patch 25 runtime asserts) | [UNIT] |
| pdp-xo after-load blocked, 6 interleaved rounds x 6 runs | — | r14b mean 2,003 ms vs r15 2,003 ms (noise; see CHANGELOG r15b) | [WK] |

Mutants (`mutants.py`, 74 on the ff1f00a staging): 72 of 73 scored killed in the full run, r14-key-release equivalent (not
scored: `cleanRoot` strips `data-noir-koff` in both callers). The survivor, r15-dim-copy, survived because tiles-xo's "Buy" is now
also held by the pill ground; it got its own fixture (dim-copy-xo: a plain blue link and a grey caption over origin-B art,
no pill) whose 7 custom-navy cells fail without the rule and pass with it, and is killed there. 73 of 73 scored killed.
r11-p25-runtime-scheme is now killed by a JSC assert. dim-copy-xo itself: 52 jobs over every suite, all graders 0, both paths [WK].
Packages (repack_r8.py on the ff1f00a staging): every shipped script in the iOS .ipa and both macOS extensions is
byte-identical to the dist (noir-enhance.js b2e82d43..., standalone.js b8ee7ef1..., noir-prepaint.js 0fabc6df...,
shared.js c924c761...); 3-way SHA-256 parity OK; no dev forensics in release [UNIT]. macOS zip sha256
1a35ab3454df6671b51aa9cf819cc9e6fe8d5da1a0ed23b7d497a9bccf02df3b; iOS ipa sha256
f857c472ded826db82aad6a3c2693979cd251dc294d11a29cf35fbe4ffcbe330 (stored zip of the ipa:
1e03d78242958bc2ee9d8871509e6de71c5c8bd8c797ea3a936b3b24e2b5dc7d). Ad-hoc rcodesign re-sign, not `codesign --verify --deep --strict`.
**Still needs the Mac [DEVICE]:** `python3 patch_noir_all.py`, `python3 verify_all.py`,
`codesign --verify --deep --strict /Applications/Patched-Noir.app`, `test_webkit` (swiftc build, then run), and live Safari
27.3 with Adaptive Dark Mode: persol PO8004V thumbnails, the Nightmare sites, a strict-CSP site (GitHub) for the adopted
sheet and whether Safari reports its extension-URL bridge script, scroll feel on a 120 Hz panel (#36), USPS, Apple AirPods
Max 2 hero, Google Doodle scrims.

### r15 final verification (build 8df5820 staging = the r15 packages; r14b = 7618c0e; same VM, same runner)
| Check | r14b | r15 | Tier |
|---|---|---|---|
| Full sweep (`noir_runner.py all`) | 2464 jobs, 0 missing/timeouts/unsettled | 2804 jobs (oled42, nightmare, swatch, csp jobs added), 0 missing/timeouts/unsettled | [WK] |
| Legibility, fixtures | 0 | 0 | [WK] |
| Legibility, matrix (6 themes x 7 image modes, 51 fixtures per cell) | 0 | 28: 21 on csp-lifecycle (N5, page stays light) and 7 on tiles-xo custom-navy (N6, 2.69 vs 2.70) | [WK] |
| copy_contrast / ring_check | 0 / 0 | 0 of 212 / 0 (best 3.2) | [WK] |
| gallery_check, readable path / tainted path | 0 / 4 (R12) | 0 / 4 (unchanged, R12) | [WK] |
| swatch_check (persol thumbnails), both paths | not tested | 0 / 0 | [WK] |
| nightmare_check, both paths | not tested | 0 / 0 | [WK-REPRO] |
| 42-assertion benchmark, tainted / readable | not run | 1 (tiles-xo D14 tainted) + 18 csp-lifecycle / 18 csp-lifecycle | [WK] |
| BFCache (bf_check) | not tested | 0 of 4 | [WK] |
| JSC v4 | 16/16 | 16/16 (suite 16 adds the thumbnail vectors) | [UNIT] |
| pdp-xo after-load blocked, 3 x 18 runs each, interleaved | 2004 / 2061 / 2083 ms (1671 in r14b's own run; this VM is slower today) | 2060 / 2170 / 2235 ms | [WK]; Noir's own script work on pdp-xo is 41–58 ms per load (dev counters), the rest is software paint of the object filter; GPU [DEVICE]. No cost-free reduction found |

Mutants (`mutants.py`, 68 on the 8df5820 staging): 65 killed in the full run; r12-switch-queued-reset survived its 2 race
runs (ifstress) and was killed on a single rerun, so 66 of 68 count as killed. Survivors as in r14b: r11-p25-runtime-scheme
(expected) and r14-key-release (equivalent). All 13 r15 mutants killed.
Packages (repack_r8.py on the 8df5820 staging): every shipped script in the iOS .ipa and both macOS extensions is
byte-identical to the r15 dist (noir-enhance.js ce92a632..., standalone.js a2cc5d7b...); 3-way SHA-256 parity OK; no dev
forensics in release [UNIT]. macOS zip sha256 634b9be489153a050330df0851e8ff269f506001bf041e6b3ad05779dd316276; iOS ipa sha256
1856b850cbaf767fd276acd79e52df92665f03d2a6f06a794800a126c406dced (stored zip of the ipa:
caba1d042343af635f4b3cde8e3444e2e6797b2724a81297c39747d8df508269). The macOS app is ad-hoc re-signed with rcodesign; that is
not `codesign --verify --deep --strict`.
**Still needs the Mac [DEVICE]:** `python3 patch_noir_all.py`, `python3 verify_all.py`,
`codesign --verify --deep --strict /Applications/Patched-Noir.app`, `test_webkit` (swiftc build, then run), and live Safari
27.3 with Adaptive Dark Mode: persol PO8004V thumbnails and promo band, the Nightmare sites, the strict-CSP case, USPS,
Apple AirPods Max 2 hero, Google Doodle scrims.

### OLED benchmark, 42 assertions (fixtures, black theme, mac + iPhone viewports)
Pass = 0 findings on every fixture on both pixel paths unless the cell says otherwise.
| # | Assertion | Result |
|---|---|---|
| 1 | Hydration / bot-wall gate | implemented (A1); fixtures are small by design (note only); live pages unreachable here |
| 2 | Scroll-triggered lazy layers | implemented (harness scrolls before the audit) [WK] |
| 3 | Portal / overlay triggers | implemented (up to 3 triggers opened; shadcn body portal in nightmare-xo) [WK] |
| 4 | Shadow DOM + same-origin frame traversal | implemented [WK] |
| 5 | True-OLED canvas #000 | PASS [WK] (csp-lifecycle too since r15b, N5) |
| 6 | Light-island detector | PASS [WK] (tainted-path math plate is a light island by design, N1) |
| 7 | Pre-paint white flash | PASS [WK] (flash probe, perf suite); Safari first paint [DEVICE] |
| 8 | Overscroll / root canvas / color-scheme | PASS [WK]; rubber-band bleed [DEVICE] |
| 9 | Control boundary vs backdrop | PASS [WK] |
| 10 | Floating layer separation | PASS [WK] |
| 11 | Bento / sibling cards | PASS [WK] |
| 12 | Dividers, table cells, hairlines | PASS [WK] (legibility matrix, ring_check; not an auditor code) |
| 13 | Frosted glass polarity | PASS [WK] |
| 14 | Composited contrast | PASS [WK] (D14t fixed in r15b) |
| 15 | Gray-ramp monotonicity | PASS [WK] since r15b: `tools/linux/ramp_check.py` grades every themed matrix job against the same fixture without Noir: title (h1–h6), body (p, 40+ chars) and the copy the author made clearly quieter (<= 0.9 x body contrast, >= 2:1) on one ground must keep L(h) >= L(b) > L(m) > L(bg) (contrast as distance from the ground). Default path: 3,143 ramps over 6 themes x 7 modes, 0 broken; readable path (NOIR_PIXELS=extension): 3,143 ramps, 1 broken cell in one run (R15i), 0 in 1,400 reruns [WK]. The checker catches a planted break (byline made brighter than the headline) [UNIT] |
| 16 | Halation ceiling | PASS [WK] |
| 17 | background-clip:text survival | PASS [WK] |
| 18 | Light text-shadow halo | PASS [WK] |
| 19 | ::selection visibility | PASS [WK] |
| 20 | Caret, placeholder, autofill | PASS [WK] |
| 21 | Link vs prose | PASS [WK] |
| 22 | Transparent dark logo | PASS [WK] |
| 23 | Image display-mode switching | [UNIT] (JSC image modes); not in the auditor |
| 24 | SVG mechanisms (currentColor, use, internal style, masks) | PASS [WK]; Mermaid internal style and KaTeX currentColor svg [WK-REPRO] |
| 25 | Photos not inverted | PASS [WK] |
| 26 | QR / barcode | [UNIT] (JSC); not in the auditor |
| 27 | Colour swatches | PASS [WK] (+ P1) |
| 28 | White scrims / fades | PASS [WK] |
| 29 | KaTeX / MathML strokes | PASS [WK]; MediaWiki math images [WK-REPRO] (N1) |
| 30 | Code, diffs, editor cursor | PASS [WK] (legibility docs-code) |
| 31 | Callouts, badges, skeletons | PASS [WK] (legibility grader) |
| 32 | :focus-visible ring | PASS [WK] (cascade-edges probe; csp-lifecycle since r15b) |
| 33 | Load overhead | pdp-xo: see r15 final verification (same-VM r14b vs r15) |
| 34 | Long tasks | PASS [WK] (software renderer); Safari [DEVICE] |
| 35 | Forced sync layout | PASS [WK] |
| 36 | Style reads during scroll | PASS [WK] since r15b, measured in Noir's own world on a smooth scroll at rest: 0–7 reads on all 82 jobs (G36). Frame-drop budget on a 120 Hz panel [DEVICE] |
| 37 | MutationObserver self-loop | PASS [WK] (every sweep job settles) |
| 38 | Memory / Jetsam | [UNIT] (caps in code); Safari [DEVICE] |
| 39 | CSSOM insertRule | PASS [WK] (cssom-heavy) |
| 40 | Strict CSP nonce page | PASS on the spec's criterion [WK] (no violation stops the OLED sheet: N5). The auditor still records H40 reports: Noir's first `<style>` inserts at document_start are refused before any refusal is known, plus the harness's `data:` bridge-script stub. Whether Safari reports its extension-URL bridge script [DEVICE] |
| 41 | BFCache + print exclusion | BFCache PASS [WK] (A2); print: every Noir rule sits in `@media screen` [UNIT] |
| 42 | .ipa / .app parity | 3-way SHA-256 parity [UNIT]; `codesign --verify --deep --strict` [DEVICE] |

### AUDIT-40 extras
| Item | Result |
|---|---|
| BFCache (A2) | PASS [WK] |
| Prerendering (A3) | disposition above; [DEVICE] |
| @media print disengage | [UNIT] all Noir sheets are screen-only |
| @layer noir-floor | [WK] (r14 legibility cascade-edges, mutation-checked) |
| content-visibility | no dedicated handler in the code (AUDIT-40 #27's `contentvisibilityautostatechange` is not present); regions are planned by IntersectionObserver when they render; csp-lifecycle's section not judged (N5) — UNVERIFIED |
| hdrLimit | [UNIT] `dynamic-range-limit: standard` on media when the pref is on |
| Apple Pay / CAPTCHA white outline | [UNIT] protected-widget rule; live widgets [DEVICE] |
| HTML4 bgcolor / text / link / font[color] | [WK] cascade-edges probe; Core bgcolor + enhance legacyColorAttr |
| Fullscreen ::backdrop | [UNIT] |
| antiSmear #010101 | [UNIT] (JSC) |
| Sandboxed iframe (A8) | disposition above |
| ipa / app parity | see #42 |

### Nightmare tier (live hosts blocked, N0) — what was checked instead
| Site | Element | Result |
|---|---|---|
| reddit.com | shreddit-post custom element, open shadow root, slotted title, vote pills | PASS [WK-REPRO] |
| shoelace.style | panel and button inside shadow roots, styled through ::part | PASS [WK-REPRO] |
| persol.com/usa | variant thumbnails / promo band | P1 fixed [WK] from the user's own pixels; P2 by design; live [DEVICE] |
| logitech.com, ikea.com | product tiles, white-backed cutouts, swatches, labels over photos | PASS [WK] (plp-xo, tiles-xo, pdp-swatch-xo) |
| ui.shadcn.com | HSL-triplet tokens, card, body portal | PASS [WK-REPRO] |
| mui.com | emotion insertRule sheets, Paper elevation by shadow | PASS [WK] (cssom-heavy H39; oled-torture shadow-only surfaces O1) |
| airbnb.com | wishlist heart over a listing photo | N4 fixed [WK-REPRO] |
| en.wikipedia.org (Quadratic formula) | math fallback SVGs, wikitable | N1 fixed (readable path); wikitable PASS [WK-REPRO] |
| katex.org | frac-line border, currentColor sqrt svg | PASS [WK-REPRO]; oled-torture katex block F29 PASS |
| mermaid.js.org | flowchart nodes, foreignObject and `<text>` labels, edges | N3 fixed [WK-REPRO] |
| stripe.com | WebGL gradient hero under navy copy | N2 fixed [WK-REPRO]; partner wordmarks: logos fixture E22 PASS |
| dailymail.co.uk, yahoo.com | mutation storms, ad frames | not reproduced beyond cssom-heavy / app-dynamic / iframes-xo; live [DEVICE] |
| USPS Informed Delivery, Apple AirPods Max 2 hero, Google Doodle scrims | — | [DEVICE] (USPS rings fixed in r14, rings-and-mail-xo [WK]) |

## 2026.3-r14 findings by area (runbook taxonomy A-H)

Tags: [CONFIRMED BUG] (reproduced, then fixed unless stated), [UNVERIFIED RISK] (plausible, not reproduced here or not
fixable without a device), [CLEAN] (exercised, no defect). Tiers: [WK] WebKitGTK 2.52, [UNIT] static/unit, [DEVICE].

| ID | Area | Finding | Tag | Evidence |
|---|---|---|---|---|
| A1 | Navigation | Mac App Extension asked for its config once; a lost reply kept Core off until refresh (USPS white after a link click) | CONFIRMED BUG, fixed (Patch 31) | races appext-cfgdrop, r14-mpa-* [WK]; Safari dropping the reply [DEVICE] (R5) |
| A2 | Navigation | bfcache `pageshow` restore | UNVERIFIED RISK in r14; CLEAN in r15 | r15 `bfcache` suite (see r15 A2) [WK] |
| A3 | Navigation | `document.prerendering` / `prerenderingchange` not observed by any script | UNVERIFIED RISK | code read [UNIT]; Safari's prerender support and content-script timing there [DEVICE] |
| A5 | Load order | r13 #1/#2: frame.js returned silently on a reply without a starter pack and waited 3 s | CONFIRMED BUG, fixed | reply bounded at 1.2 s, any bad reply falls back to the local pack; races [WK] |
| A6 | Ownership | enable/disable re-entrancy (Patches 26, 28) | CLEAN | ifswitch, themeswitch, ifstress sweeps [WK] |
| A8 | Frames | r13 #3: local tab URL from ancestorOrigins/referrer | CONFIRMED BUG, fixed in part | top document, then top-most http(s) ancestor origin, then referrer, then the base URL [WK]; a sandboxed frame with no ancestorOrigins and no referrer still themes from its own URL, so a parent the user disabled can still have its frames themed [UNVERIFIED RISK, DEVICE] |
| A8b | Frames | r13 #4: hidden frames | CLEAN | zero-size frames wait for a resize; frames-hidden-xo ?reveal=1 boots on show [WK] (R3) |
| A8c | Frames | r13 #5: about:blank, srcdoc, document.write, sandboxed, javascript: frames | CLEAN | frame-reply-edge-xo, 8 jobs, r13 and r14 identical [WK]; Safari injection rules [DEVICE] (R9) |
| A8d | Frames | Mac bundle subframe awaited the native tab URL with no bound | CONFIRMED BUG, fixed (Patch 30) | race-iframes-xo-standalone [WK] (R2) |
| B1-B2 | ADM | `dark only` on Core's root rule (Patch 25), double-inversion | CLEAN in WK | scheme-xo [WK]; Safari 27.3 Adaptive Dark Mode timing [DEVICE] |
| B3 | Native dark | stand-down on light-dark() pages keeps the author's own low-contrast dark text and light islands | UNVERIFIED RISK (by design) | modern-css-xo [WK] (R8) |
| C2-C3 | Modern CSS | token registered only with `@property` lost its mapped variant (brand button 2.8:1 in light themes) | CONFIRMED BUG, fixed (Patch 32) | modern-css-xo matrix 0 failing [WK] (R8) |
| C6 | Legibility | Core lifts a saturated text colour to a new lightness but keeps its chroma: UA link blue on the Gray theme became oklch(0.814 0.28 264), far outside sRGB, and the engine's per-channel clip painted it at 3.41:1 (frame-reply-edge-xo, all 7 gray cells) | CONFIRMED BUG, fixed (Patch 33) | chroma cut into sRGB (hue and L kept) alone gave 4.30; with a 5:1 floor against the theme background on dark themes, 0 failing in all 42 frame-reply-edge cells [WK]; JSC unit asserts [UNIT]; mutants r14-p33-text-gamut and r14-p33-text-floor killed (R10) |
| A8e | Frames | 4 fixture and 56 matrix "failures" in frames-hidden-xo (hero text 1.07:1) | CLEAN (probe artifact) | the text sits in 0x0 news-article frames that paint nothing; r13 shipped gives the same 4. The probe now skips zero-size frames, and the reveal job shows the same frame and judges it: hero text 16.29:1 with Core on [WK] (R3) |
| C1, C4, C5 | Cascade | layered `!important`, adoptedStyleSheets, open shadow roots | CLEAN | cascade-edges, app-dynamic, oled-torture in the matrix [WK] |
| D1 | Legibility | labels over keyed product photos on Safari's pixel path (persol "5 colors") | CONFIRMED BUG, fixed | plp-xo/tiles-xo FAILS 0 on both pixel paths [WK] (R1) |
| D1b | Legibility | CSS-border navy ring maps to the theme border tone (1.7-2.0) | CONFIRMED BUG, fixed (Patch 34) | Core's border owner keeps a mapped border at min(its contrast on white, 3.2:1) against a dark theme ground: ring 3.2 in black and defaultTheme, ring_check FAILS 4 -> 0 on both pixel paths; quiet separators (#e5e7eb, ~1.2:1 on white) stay quiet [WK]; JSC asserts [UNIT]; mutants r14-p34-border-floor and r14-p34-border-wire killed (R11) |
| E1 | Images | thin navy ring with a white plate | CLEAN on image and SVG rings | both pixel paths [WK] (R6); the user's Safari [DEVICE] |
| E3 | Images | r13 #9 lifestyle photos keyed on product pages | CONFIRMED BUG, fixed on Safari's pixel path; tainted path documented | gallery-life-xo, NOIR_PIXELS=extension: studio shot keyed 1.000, worn-outdoors photo (blown sky, light sand) 0.000, figure on a studio seamless 0.000, FAILS 0 in all 4 cells [WK]; mutants r14-e3-ring-rule and r14-e3-opaque-merge killed. Tainted path: both lifestyle shots keyed; no correct per-pixel fix exists there (R12). Which path persol runs in Safari is [DEVICE] |
| E5 | Images | scanned mail stays as scanned | CLEAN | rings-and-mail-xo, mean lum 0.71 [WK] |
| E10 | Carousels | r13 #6/#7/#8: sideways blind spot, stuck koff on theme switch, a11y | CONFIRMED BUG, fixed | keyview flash 0, kvts after a switch none hidden in view, koff uses opacity so slides stay in the accessibility tree [WK] (R7) |
| G1 | Performance | r13 #10 pdp-xo object-filter cost; the r14 clip reach had regressed it | CONFIRMED BUG (regression), fixed back to r13 cost; not lowered | 18-run medians equal to r13 shipped (after-load 1671 ms both) [WK] (R7); remaining cost is software paint, GPU cost [DEVICE] |
| H1-H2 | Packaging | repack parity and SHA | see the repack row at the end of r14 | 3-way SHA [UNIT]; `codesign --deep --strict` [DEVICE] |

## 2026.3-r14 (2026-12-18) — hypothesis and evidence log
Tiers: **[WK]** WebKitGTK 2.52, **[UNIT]** static/unit, **[DEVICE]** needs native Safari/macOS/device.

| # | Hypothesis | Evidence | Result |
|---|---|---|---|
| R1 | "5 colors" labels vanish over product tiles (persol) because the copy judge misreads the keyed ground | tainted path: plp-xo labels ok; pixel path (Safari's): 20 FAIL, fg #333 on painted ground 29–75, contrast 1.33–1.48. Debug: sampled file pixels lum 0.48–0.64 (linear) were treated as unkeyed while the filter's light low-chroma ramp (.50–.92 sRGB luma) and white un-matte paint them ~73/255 [WK] | confirmed, fixed: lumRange applies the filter's K = Kh + Ks - KhKs and U = src - K over the key backdrop; both paths FAILS 0; mutant r14-key-model killed [WK] |
| R2 | Mac-bundle subframes stay white (USPS) because standalone.js awaits the tab URL with no bound | race-iframes-xo-standalone: frame 0 Core off, bg white on r14d6; Patch 30 (1.2 s bound + local tab URL) -> Core on, bg black, settled in 8 ms [WK]; mutant r14-p30-standalone-tab killed [WK] | confirmed, fixed |
| R3 | A hidden frame shown later stays light | frames-hidden-xo?reveal=1: the revealed same-origin frame boots Core (active, black) and the cross-origin one paints dark (no light rows in a 1700 px shot) [WK]; mutant r14-frame-reveal killed [WK] | rejected as a defect; harness settle check fixed to skip zero-size frames |
| R4 | Pixel path regresses other pages | xo suite on r14d8, NOIR_PIXELS=extension: 0 failing elements (compare_legibility); low-contrast counts no higher than the tainted path on any job [WK] | rejected |
| R5 | USPS "white until refresh after a link click" = the Mac App Extension's getRemoteConfig had no retry/bound; one lost native reply left Core in state "loading" for the page | Harness `appext` mock (safari.extension.dispatchMessage, replies on safari.self "message"); `races appext-cfgdrop` on r14d8: Core inactive on every fixture, iframes-xo body white, light frac 1. Patch 31 (resend getConfig at 600/1200/1800/2400 ms, first reply wins) on r14d9: every appext and appext-cfgdrop job settled with Core active; r14-mpa-{split,appext,appext-cfgdrop,bgslow} page B (news-article after an auto link click) black, light frac 0 [WK]; mutant r14-p31-config-resend KILLED. Whether Safari really drops the reply is [DEVICE] | confirmed (mechanism [WK], trigger [DEVICE]) |
| R6 | Thin navy ring keeps a white square plate | rings-and-mail-xo (xo PNG rings, same-origin PNG, check ring, pkg icon, inline SVG ring): every image/SVG ring t=invert, light share <=0.09, best contrast 10.4-14.4, both pixel paths (tainted and NOIR_PIXELS=extension) [WK]. CSS border ring (`border:2px solid #1b2a4e`, radius 50%) reads 1.7 (black) / 2.0 (defaultTheme): Core's border polarity maps author borders to the theme border tone by design (separators stay quiet). Lifting "icon-like" borders would be a shape heuristic in Core = engine creep (G-lesson H4); left as [UNVERIFIED RISK] at the time; fixed at the root by Patch 34 without a shape rule (R11) | image plate rejected; CSS ring fixed (R11) |
| R7 | r13 defect 10 (pdp-xo 500/571 ms filter cost) and the r14 clip reach | 6-run medians, procs 1, alternated, same machine (this VM now measures higher absolute numbers than the r13 STATE rows): r13 shipped 1672 / 1896 / 788 ms (load blocked / after-load blocked / worst frame); r14 with the widened reach (r14d9) 2486 / 1332 worst: a regression, the hidden neighbour slide's object filter re-ran on every scroller repaint; ablation with no reach 1339 after-load. Fix: a carousel's reach (one clip width on each side) is armed only by a touch, pointer, wheel, key, focus, scroll, transition or animation inside it (2 s, re-armed while used) and judged in that same event; the IO scrollMargin is 0. r14d10: 1686 / 1684 / 792 ms; keyview kv-mac/iphone/ipad flash 0, next slide hidden before touch, shown after the swipe, far slide hidden [WK]. Final build (r14d12), 18 runs each, interleaved with r13 shipped: load blocked 1581 vs 1592, after-load blocked 1671 vs 1671 (IQR 1413-1909 vs 1282-2023), worst frame 830 vs 794 ms; 6-run medians on this VM swing by about 400 ms between batches (r13 shipped measured 1879, 2084 and 1671 in three batches), so the earlier "1684 vs 1896" was noise, not a gain. The page with no extension is ~16-23 / 94-112 / 157-170 ms. Split: in the after-load phase the probe counts no mutation, observer, rAF or timer callbacks, only ~100 ms frames while the page scrolls, so the remaining cost is painting filtered content in WebKitGTK's software renderer, not script; image mode "original" still costs 1570 ms after load. Safari composites these layers on the GPU, so the real-device cost is [DEVICE] | regression found and fixed; r13 cost restored, not lowered [WK]; on-device paint cost [DEVICE] |
| R8 | Pages written with 2023-2026 CSS (light-dark(), oklch(), color-mix(), relative colour, @property, @layer, @scope, :has(), @container) map wrong | fixtures/modern-css-xo.html, legibility matrix: sepia and paper "Primary action" 2.77 / 2.78 (button kept its brand fill, text mapped to the theme's): `--brand` is set only by `@property ... initial-value`, and Core's parseStyleRule dropped CSSPropertyRule, so no `--noir-bg-brand` existed. Patch 32 reads the rule's initial value as a `:root` declaration: sepia 4.48, paper 6.04, every cell 0 failing [WK]; mutant r14-p32-property-rule added. Native-dark pages (black/dark themes): Core stands down (light-dark() canvas is dark), deep pass blackens the canvas; the author's own dark-mode text stays as authored (h2 2.04 with no extension, 2.57 under Noir; -webkit-text-fill-color copy 1.36 / 1.7) and the author's light islands (cream @container box, #fafafa block) stay light with legible text (11.1, 15.6). Re-colouring an author's dark design is not Core's job and would give enhance a second owner for `color` (guardrail 3) | Patch 32 confirmed, fixed [WK]; author dark-mode contrast left as authored [UNVERIFIED RISK] |
| R9 | r13 defect 5: about:blank, srcdoc, document.write, javascript: and sandboxed frames inject twice or not at all | fixtures/frame-reply-edge-xo.html (A about:blank + document.open/write after load, B srcdoc, C about:blank with appended nodes, D same-origin page rewritten by document.write at 1.5 s, E sandboxed srcdoc, F javascript: URL), runner r14-fedge-{split,dup,late,appext}-{mac,iphone}: frames A-D and F have Core on, black ground, light text; E is unreadable from the probe but its box has light share 0.00; r13 shipped gives the same [WK]. Safari's own about:blank / srcdoc injection rules are [DEVICE] | clean [WK] |
| R10 | Text Core maps on dark themes can paint darker than Core computed | Core's WNColorMapper3.mapText keeps the source chroma at the new lightness; for blues and reds at L ~0.8 that colour is outside sRGB and WebKit clips each channel, so the painted lightness drops (UA link on Gray: 3.41:1 on rgb(80,84,81)). Patch 33 (inside Patch 7's mapText wrapper, one owner for `color`): chroma is reduced by bisection until the colour is inside sRGB, hue and lightness kept; then, on dark themes only (bg pole L < 0.5) and only for text already lighter than the pole, lightness is raised until 5:1 against the pole (alpha blended, cap L 0.98). 5:1 rather than 4.5:1 because Core lifts some surfaces above the pole (the frame body here is rgb(80,84,81) against a pole of rgb(73,77,74)). Light themes are untouched | fixed [WK], [UNIT] |
| R11 | The CSS-border navy ring (R6, 1.7 / 2.0) can be fixed at the root, inside Core's border owner, without a shape heuristic | Core maps every author border to the theme border tone, which is right for quiet separators and wrong for a border that carries meaning (a 2 px navy ring that is the whole icon). The rule that separates them needs no shape: a border keeps the contrast it had on the page it was drawn for, capped at 3.2:1 (WCAG 1.4.11 non-text 3:1 plus margin) against the dark theme ground. #e5e7eb on white is 1.24:1, so it stays at the quiet tone; #1b2a4e is 14:1, so it is lifted to 3.2. Patch 34 lives in Core's mapBorder wrapper (one owner for border-color), dark themes only. ring_check 4 -> 0, best 3.2 on both pixel paths; legibility matrix unchanged [WK]; JSC asserts [UNIT]; mutants r14-p34-border-floor, r14-p34-border-wire killed | confirmed, fixed [WK], [UNIT] |
| R15i | Intermittent: the headline inside iframes-xo's same-origin frame read 3.06:1 (rgb 99,99,99 on the theme ground) in 1 cell of the readable-path matrix (defaultTheme white-mat), and once more in a 112-load rerun (defaultTheme studio-gray) | OBSERVED TWICE, NOT REPRODUCIBLE BY ANY FORCED ORDER (open, intermittent) | 3.06:1 is exactly the large-text lift (3.0 x 1.01) of the author's #111 against the theme ground, written by the enhance text floor when it judged the heading while the heading still showed its author colour on a dark ground. Forced orders, on the new fixture frame-late-ink-xo (same-origin frames that record every colour their heading shows for 5 s) and on iframes-xo itself, readable path, defaultTheme white-mat / smart / all 7 modes [WK]: (1) the heading's author colour arriving 300–1,200 ms after load as a late stylesheet, an inline style, a class switch and an `!important` rule; (2) 4,000- and 20,000-rule author sheets with the heading's rule last, so Core is still mapping when it reports active; (3) the frames' background replies held 300, 600, 800, 1,500, 2,000, 3,000, 4,000 and 7,000 ms (new harness option `bg.frameDelay`); (4) config replies held 600–2,000 ms; (5) mid-load config updates and theme switches at 300–2,500 ms; (6) the prepaint load veil removed the instant it appears (what its 30-frame timeout does), with and without a late sheet; (7) a frame with no ground of its own until 400 / 1,500 ms. In every case the recorder shows the veil colour, then Core's mapped colour within one frame of Core seeing the rule, and never the author colour under Noir's lift or a 3:1 lift; without the veil the author's #111 shows (on its own ground) until Core maps it, and the enhance pass never plans before that. Plus 1,400 unforced reruns (traced, untraced, CPU-loaded): 0. So the cause is not any of these orders; it still meets large-text AA (3:1). frame-late-ink-xo stays in the suite as a guard (52 jobs, every grader 0 on both paths) |
| R12b | The 4 tainted-path gallery_check reports (r15b re-examination) | NOT RESOLVABLE IN THE CLOUD, by design ([DEVICE] decides which path Safari runs) | The 4 reports are one slide, g-life, in 4 cells (black and defaultTheme, mac and iPhone; gallery_check grades it without `--tainted`, its own flag for this path). g-studio and g-life are the same kind of input there: opaque origin-B pictures in one product gallery, with no readable pixel, so any rule that keys one keys the other. Every non-pixel signal was re-checked: (1) no browser API returns a tainted image's pixels to a page or content script (canvas `getImageData`, `createImageBitmap`, WebGL `texImage2D`, OffscreenCanvas all refuse or taint) [WK]; (2) a re-fetch by the extension would read them but breaks the zero-CORS-re-fetch invariant; (3) the SVG filter can only act per pixel; the global "does the light region surround the frame" test needs a reduction, and blurred global gates are dead end H3; a geodesic fill from the border still keys a sky that meets three edges; (4) alt text, file names, slide order, aspect ratio and format are content guesses (g-life's alt says "worn at the beach" only because the fixture says so), which the guardrails forbid as per-symptom heuristics. On the readable path (Safari's extension world, NOIR_PIXELS=extension) all three slides are graded and pass (r14x7: FAILS 0) [WK]. Whether Safari's content world reads cross-origin pixels on a given site is [DEVICE] |
| R12 | A lifestyle photo inside the main product gallery is keyed when its ground is light (E3) | gallery-life-xo (og:type product, three slides from origin B: studio shot on #f6, a worn-outdoors photo with a blown sky along the top and light sand along the bottom, a figure on a white studio seamless). Readable pixels (Safari's path when the content-script world can read the image): classify() keeps an opaque photo as a merge only when the ring is one uniform light ground (ringBg >= .9, ringDev <= .03) and the light area is not enclosed by the subject (enclosedLight <= .2, boxLight <= .3): studio 1.000 keyed, outdoors 0.000, seamless 0.000 [WK]; mutants that drop the ring rule or make every opaque photo a merge both fail gallery_check (killed). Tainted pixels (structural fallback): both lifestyle shots keyed 1.000. There the only signal is the SVG object filter, which keys each light, low-chroma pixel; telling a studio backdrop from a sky or a white shirt is a global or topological property (does the light region reach the frame and only the frame), not a per-pixel one. Blurred global gates in the filter are dead end H3; a geodesic fill from the border costs a reconstruction per image and still keys a sky that touches three edges; a CORS re-fetch is forbidden. So no correct fix exists on the tainted path; the readable path is the fix, and whether Safari reads cross-origin pixels in the content-script world on persol is [DEVICE] (the r14 archive's C13 evidence ran with webSecurityEnabled=false) | fixed on the readable path [WK]; tainted path documented, no correct fix |
| R13 | r11-svgfill-textbox and r11-light-theme-shape-copy survive because no check reaches their code | fixtures/shape-copy.html: copy on inline SVG badges (navy, green, sun, red) and two split promo bars, judged on rendered pixels in all six themes. The tr=null mutant fails the navy split bar (1.39), the light-theme mutant fails sepia and paper badges (1.44): both killed [WK]. The fixture also found a real gap: over changed media the copy judge accepted a colour within 0.02 of the 4.5:1 floor, and gray's #111827 split bar measured 4.50 (4.497). The acceptance has no slack when the sample is from changed media and the adaptive colour aims 0.05 above the floor: 4.54 [WK]; mutant r14-svg-copy-floor killed. In dark themes the mixed-polarity bar is flipped whole (navy half becomes light lavender, copy 4.53): legible, and whole-SVG flip is the design | gap closed; floor bug confirmed, fixed [WK] |
| R14 | The 2 unsettled keyview matrix cells are Noir still working, not the fixture | The fixture swipes and scrolls until ~11 s after load, so the 8 s settle budget, counted from load, ended while the page was still being driven. The fixture now marks `<html data-fixture-run="busy">` until its last step; the harness waits for it (up to 16 s), then gives Noir its 8 s from that point and reports scriptMs apart. keyview-xo matrix 42/42 settled, legibility 0 failing; kv- 3/3; r13-key-reveal and r14-key-neighbour still killed [WK] | rejected as a defect; harness fixed |

### r14 final verification (r14b = commit 7618c0e's staging, the build in the r14b packages; r14 = r14d12, r13 shipped = r13d5; same VM, same runner)
| Check | r13 shipped | r14 (r14d12) | r14b final | Tier |
|---|---|---|---|---|
| Full sweep (`noir_runner.py all`) | 2396 jobs, 0 missing/timeouts, 3 unsettled | 2346 jobs, 0 missing/timeouts, 2 unsettled | 2464 jobs (gallery and shape-copy jobs added), 0 missing/timeouts, 0 unsettled | [WK] |
| Legibility, fixtures | 4 failing elements | 0 | 0 | [WK] |
| Legibility, matrix (6 themes x 7 image modes) | 76 failing elements | 0 (44 fixtures per cell) | 0 (46 fixtures per cell) | [WK] |
| Copy over photos and shapes (copy_contrast) | 0 | 0 | 0 of 212 judged elements (shape-copy in all six themes: gray split bar 4.50 -> 4.54) | [WK] |
| ring_check (CSS-border navy ring) | FAILS 4 (1.7 / 2.0) | FAILS 4 | FAILS 0, best 3.2 on both pixel paths (Patch 34) | [WK] |
| Main-gallery lifestyle photo (gallery_check, Safari's pixel path) | not tested | not tested | studio 1.000 keyed, lifestyle 0.000, seamless 0.000; FAILS 0 | [WK]; which path persol runs [DEVICE] |
| Carousel (keyview) | 6 failing | 0 (2 matrix cells unsettled) | 0, 42/42 matrix cells settled | [WK] |
| Frame races, priced grid, popup | 2 failing | 0 / ok | 0 / ok | [WK] |
| JSC v4 | 16/16 | 16/16 | 16/16 (Patch 27 handoff and Patch 34 asserts added) | [UNIT] |
| Mutants (`mutants.py`) | not run as a whole | 46 of 50 killed | 53 of 55 killed | [WK]/[UNIT] |
| pdp-xo cost, 18 runs | 1592 / 1671 / 794 ms | 1581 / 1671 / 830 ms | not re-measured: Patch 34 adds one clamp per mapped border | [WK]; GPU [DEVICE] |
Mutant survivors (2): r11-p25-runtime-scheme (expected: the enhance root pin is a second layer; the pair mutant is killed) and
r14-key-release (equivalent: cleanRoot strips data-noir-koff on every switch and teardown). r11-svgfill-textbox and
r11-light-theme-shape-copy are killed by the shape-copy fixture (R13). r11-p27-handoff survived one full run (2 runs clean)
after being killed in 3 earlier runs and 2 of 3 single reruns: its race-dup check sees the light gap only when two injections
interleave, so it now uses an exact JSC assert on the handoff call (killed).
Sweep notes: the `pred_leak` / `pred_not_deepened` lists from sweep_cmp name extension-off and native-dark jobs and match
earlier sweeps (they are predicates for the races and native-dark suites, not failures of the whole sweep). copy_contrast
crashed on the new gallery and ring probes during the sweep compare, which reported an empty list; fixed (7dd1727) and rerun.
Packages (repack_r8.py at b2f0a68; no shipped file changed since 7618c0e): every shipped script in the iOS .ipa and both macOS
extensions is byte-identical to the r14d13 dist assembled from the tested staging; 3-way SHA-256 parity OK; no dev forensics in
release [UNIT]. macOS zip sha256 cc40fdee291212bc21dfa4b2b9f692caecd2cef513563292ca25d18826e8c6c6; iOS ipa sha256
24a2d6e0de68b49331da7b4deabf02c98466098323afb386106822d84d3cf780 (stored zip of the ipa: 68a8c4fd36d90b7972c63c17c5fe3fbbb0e6a0c0b3b7925ba869f3ef1d53aa1b).
The macOS app is ad-hoc re-signed with rcodesign (its verify: OK). That is not `codesign --verify --deep --strict` on a Mac,
which stays [DEVICE] (handoff commands in CLAUDE.md).

## 2026.3-r13 (2026-12-18) — hypothesis and evidence log
Tiers: **[WK]** WebKitGTK 2.52, **[UNIT]** static/unit, **[DEVICE]** needs native Safari/macOS/device. Details: CHANGELOG.

| # | Hypothesis | Evidence | Result |
|---|---|---|---|
| K1 | WebKit re-runs the object filter on every frame | element toggling far from / over the picture every 150 ms: no extra filter runs; next to it: ~2 extra [WK] | rejected: re-runs follow engine repaints of the picture's area |
| K2 | The repaints come from Noir writes | filter markup copied onto a static page, no extension: still 2-4 repaints of ~0.9-1.0 s [WK]; MUTDBG trace: one ~2 s after load with no DOM/style/font/load event [WK] | rejected: engine-driven |
| K3 | pdp-xo pays for the clipped carousel slide too | main only ~0.51-0.64 s per repaint; main + clipped slide ~0.95-1.03 s; clipped slide not painted ~0.59-0.62 s [WK] | confirmed |
| K4 | Out-of-view keyed pictures can skip the filter without changing what is seen | data-noir-koff (filter none, opacity 0) + IntersectionObserver: on-screen pixels r12 vs r13 0 differ at matching state [WK]; keyview 3/3 [WK]; mutants offscreen/reveal/a11y killed [WK] | confirmed, fixed |
| K5 | Cache the keyed result in a canvas | no CanvasRenderingContext2D.filter in WebKitGTK; -webkit-canvas() on img shows nothing [WK] | rejected (not verifiable, WebKit-only API) |
| K6 | visibility:hidden is a safe way to skip painting | it removes the picture from the accessibility tree (VoiceOver cannot reach it); opacity 0 keeps it [WK] | rejected, replaced |
| P3 | r12 P2 "+12 % after load" was r12 code | the flash probe samples during the after-load window and inflated every build; probe off: r7 828 / r12 866 / r13 836 ms over 12 fixtures [WK] | corrected |
| F1 | Embedded frames stay light when the background fails or never answers (full-run triage; also r12) | frames got Core only via the background's injectContentScriptIntoFrame; races iframes-xo bgfail/bgnever unsettled, screenshot: dark page, light frames [WK]. Fix: shared.js in all frames (manifest), deferred boot in subframes (Patch 29), frame.js local starter pack after 3 s -> both settle, frames dark [WK]; mutants r13-frame-local, r13-frame-core killed [WK] | confirmed, fixed |

pdp-xo (median, 6 runs, three builds rotated over both core pairs): after load blocked 957 -> 500 ms, worst frame 942 ->
571 ms, load phase 1,299 -> 834 ms (r7: 8 / 74 / 93 ms) [WK]. Open: the in-view picture's 2-3 engine repaints in
software rendering [WK]; Safari GPU path, fast-swipe blank frame [DEVICE].
Frame fix cost (frames-hidden-xo, 8 zero-size frames, before -> after, medians of 12): load 334 -> 199 ms, after load
26 -> 25 ms [WK]. Final build: full suite 1,995 jobs, 0 failing elements, matrix 0 failing [WK]; themeswitch 102/102,
ifswitch 36/36, ifstress 1,000/0 stuck [WK]; JSC 16/16, release clean, parity [UNIT]. Open [DEVICE]: Safari all_frames /
about:blank behaviour for shared.js, real background failures, the 3 s local-pack wait.

## 2026.3-r12 (2026-12-18) — hypothesis and evidence log
Tiers: **[WK]** WebKitGTK 2.52, **[UNIT]** static/unit, **[DEVICE]** needs native Safari/macOS/device. Details: CHANGELOG.

| # | Hypothesis | Evidence | Result |
|---|---|---|---|
| G1 | Gray's purple header is Core lifting an author-dark band above the theme text's 4.5:1 ceiling, not the gray palette | gray matrix row 7/7 failing in r11; tone the lifted band back (darkBandTone) -> 0/7 [WK]; mutant killed [WK] | confirmed, fixed |
| I1 | Sepia iframe flake: a stale re-injected Core instance disables the live one | mutants removing the owner or the disable guard are killed by the stress suites [WK]; owner behaviour [UNIT] | confirmed, fixed |
| I2 | A theme switch in a frame keeps per-element verdicts and the `queued` flag, so waiting regions never re-run | drop state + re-queue -> themeswitch 60/60 [WK]; mutants removing either reset killed [WK] | confirmed, fixed |
| I3 | The media observer keeps old entries, so copy over pictures is never judged again after a switch | tswm 30/30 mismatched with the reset removed [WK]; re-created -> 30/30 matched [WK] | confirmed, fixed |
| I4 | Making the runner wait would hide the flake | no waits added; ifstress 1,000 runs, randomized injection/reply delays and CPU contention: 0 stuck [WK] | stress clean |
| P1 | pdp-xo multi-second frames are the object filter re-run on repaint (feMorphology O(radius)/pixel) | ablation: graph without blurs/morphology ~0.5 s frames; blur+threshold steps -> ~1 s worst frame from ~4 s [WK] | confirmed, reduced |
| P2 | r12 code raised after-load cost on ordinary pages (+12 % pooled vs r7) | ablation r7 / r12 / r12+r7 enhance / r12+r7 prepaint, 7 fixtures x 4 runs: all within 3 %, no extension callbacks in those frames [WK] | rejected (noise) |
| M1 | `will-change` on keyed pictures avoids filter re-runs | idle blocked rose to 4.5-5.9 s [WK] | rejected (dead end) |

Full run: 1,942 jobs, matrix 0/42 failing cells, 0 failing fixture elements [WK]. Mutants killed: enhance root pin
alone, Patch 28 owner and disable guard, theme-switch reset, queued reset, media IO reset, gray dark band [WK];
object filter step count, step cap, soft floor [UNIT]. Open: pdp-xo filter cost in software rendering [WK]; every
Safari/ADM/device behaviour [DEVICE].

## 2026.3-r11 (2026-12-17) — hypothesis and evidence log
Evidence tiers used everywhere below: **[WK]** verified in WebKitGTK 2.52 (Linux, xvfb), **[UNIT]** verified by
static/unit check (JSC suites under node, verify_linux), **[DEVICE]** unverified, requires native Safari/macOS/device.

### Runner (tools/linux)
`python3 tools/linux/noir_runner.py <suite> [--filter X] [--out DIR] [--procs N]`, suites: smoke, fixtures, xo, races,
popup, matrix, legibility. It assembles dist (assemble_dist.py), serves origin A (repo, `{{XO}}`/`{{SELF}}` tokens) and
origin B (no CORS: `/cdn/<file w/o ext>`, `/fmt/<x>.webp|.avif`, `/fx/<fixture>.html` for cross-origin iframes) with
xo_server.py, runs prepaint → shared → main → frame (all_frames) → enhance in WebKitGTK with a realistic background
port (webkitgtk_harness.py), and writes PNGs (top + scrolled) and summary.json per job at 390×844 (iPhone UA),
820×1180 (iPad UA) and 1280×900. Filter lab: tools/linux/lab/filter-lab.html renders every stage of the object filter.
Interpreter: `/usr/bin/python3.12` (gi bindings). AVIF does not decode in this WebKitGTK: AVIF rows are [DEVICE].

### Image filter (persol PO3019S report)
| # | Hypothesis | Evidence | Result |
|---|---|---|---|
| H1 | r10 plates/none-light cross-origin pictures by extension, so CDN routes (.webp/.avif/extension-less) land in white boxes | pdp-xo before: main cutout and webp plated white, swatch JPGs white [WK] | confirmed, fixed |
| H2 | One object filter (key white backdrop by luminance opening + un-matte + dark tile + rim) works on tainted images | lab + pdp-xo: frame on dark tile, rim visible [WK] | confirmed |
| H3 | Blur-based global gates (solid-mass vs strokes; studio ring) can tell a studio shot from a document | r11a lab: 8-bit tails amplified by a steep ramp drew concentric bands, keyed parts of the spec sheet [WK] | **rejected (dead end)** |
| H4 | A thin-ink morphology veto keeps documents white | r11b: cut unkeyed boxes around a frame's thin bridge/temples; a whole-picture density blur stayed below 1/255 [WK] | **rejected (dead end)** |
| H5 | Which pictures are product objects is a markup question: schema.org Product / og:type product / swatch control; size guides, charts, documents (alt or file name) are shown as published; photos on other pages untouched | pdp-xo: swatches keyed, spec sheet white and legible, lifestyle unchanged [WK]; unit cases [UNIT] | adopted |
| H6 | A studio floor gradient under a swatch stays a light bar because the soft key's zone only reaches rz from the hard key | lab swX vs swY: three geodesic steps through light low-chroma area remove the bar, highlights ringed by dark frame survive [WK] | fixed |
| H7 | ADD TO BAG went grey because surface separation lifted an author-black control | before: #2a2a2a [WK]; after: black with a theme-text hairline (`surface=edge`) [WK] | fixed |
Known limits: a clear crystal frame is un-matted to a translucent grey outline (physically what clear acetate shows
on black) [WK]; product pages whose lifestyle photos have large blown-out whites get those keyed [WK, by design].

### Popup (iPad blank on ajronline.org)
| # | Hypothesis | Evidence | Result |
|---|---|---|---|
| H8 | The iPad popover reports `navigator.maxTouchPoints` 0, so the r8 check (`MacIntel && t>1`) says macOS and the Mac popover sizing (html 370×540 overflow:hidden, body absolute) clips the iPad popover to its "Noir" title | harness iPad with 0 touch points: `#container.Mac`, html 370×540 hidden, body absolute [WK]; the clip itself is iPad Safari popover sizing [DEVICE] | fixed in r11: platform also from `CSS.supports(-webkit-touch-callout)` (iOS WebKit only) or `any-pointer:coarse`; Mac sizing rules switched off under `any-pointer:coarse` |
| H9 | `#container.iPad{width:420px}` overflows a compact (split view / slide over) sheet | 320 px: rows cut on the right; at 320 labels ran into values [WK] | fixed: iPad width auto under 420 px, labels and values ellipsize under 380 px [WK] |
Harness: the popup now gets a real `parseURL` (main.js export), `{url}` replies like background.js, a `statusChanged`
reply to `requestStatus`, and navigator.platform/maxTouchPoints/touch-callout per device. All 20 popup jobs
(iPhone 390, iPad popover 375, iPad split 320, iPad 0-touch 420, Mac 320 × ok/slow 2.5 s/fail/never) render the
main view with the tab host [WK]. Background `fail` leaves one unhandled rejection (fire-and-forget
`sendMessageToActiveTab`), harmless.

### Native-dark sites (Defect 1)
| # | Hypothesis | Evidence | Result |
|---|---|---|---|
| H10 | r9's gate (stand down only below L .0035) sends dark-grey designs through Core's light→dark mapper, which re-tones colours that are already dark | palettes without meta: GitHub-green "Code" dulled, the selected white "All" chip turned grey with white text, Reddit teal desaturated [WK] | confirmed; gate back to r8's L < .05 (plus light text, ≤ 8 % light viewport) |
| H11 | OLED black on such pages needs exactly one colour replaced: the page's own canvas colour → theme black, on html/body and on large non-interactive surfaces painted in it; every other colour kept, so text on the canvas only gains contrast and the card hierarchy stays | enhance deepen pass: palettes (meta and no meta), grey #121212, #0b0c10, wrapper canvas #202124 (search-results-like), hydrating page: canvas rgb(0,0,0), Code green, selected chip white, teal card kept, panels keep tone, 0 low-contrast text [WK] | adopted |
| H12 | A page that switches to light after load must hand back to Core with no deepen leftovers | native-dark-dynamic?toLight: Core active, 0 `[data-noir-deep]`, canvas black via Core [WK] | confirmed |
Design rules: Core publishes the theme only on an `activeDarkMode` stand-down (`__noirCoreState.nd`); neutral dark
themes (Dark, Black) deepen to black (#010101 with anti-smear), tinted themes to their own colour; interactive and
pointer elements and `role=button/tab/...` keep their colour so author :hover/:active states hold; rAF slices ≤ 2.8 ms;
CSP fallback through the background `insertCSS` channel [UNIT]; teardown on Core enable/destroy. The r9
`html, body {…!important}` pin stays: it is emitted only while Core is active, i.e. on pages Core themes anyway. The
real GitHub/Google/YouTube/Reddit/Docs pages are [DEVICE] (blocked from the VM); fixtures reproduce their palettes.

### Light flash on slow and re-injected pages (Radiopaedia report)
| # | Hypothesis | Evidence | Result |
|---|---|---|---|
| H13 | The prepaint shield darkens only the root canvas, so a page's own white surfaces (body, cards, headers) paint white until Core has its config and sheet | races, before: 13 of 70 jobs light at 0.4-1.0 of the viewport for 150-2600 ms (cfgslow, bgnever, bgslow, late, page) [WK] | confirmed; fixed by the prepaint load veil (canvas background + theme text on every element in the noir-floor layer, lifted two frames after Core publishes active, kept off under light themes, plain text and origins last seen native-dark): first dark sample ~100 ms, 0 leaks [WK] |
| H14 | With the scripts injected twice (background fallback, bfcache, update) the old WNHost destroys itself on the new one's `noir-initialized` and released the shield and veil, so the page is light for 250-450 ms until the new instance enables | dup race event log: `false/--/0` at ~250 ms, `true` at 500-700 ms, light frac 0.98-1.0 in 3-6 of 7 dup jobs per run [WK] | confirmed; Core Patch 27: a hand-off destroy publishes `{handoff:true}` and prepaint re-holds shield + veil until the new instance enables or disables (3 s safety release); 0 leaks in 3 dup runs [WK] |
| H15 | The pixel-free contrast probe cannot judge text over pictures | fx13: 60 over-media elements unjudged before [WK] | new pixel path: 4th/96th luminance percentile spread inside the glyph box (Range union) in the screenshot, rule on ≥ 0.9·min(off, 3) [WK, pixel estimate] |
| H16 | An inline-SVG masthead link was darkened because svgFill sampled shapes that are not under the text | gates audit-r8: rgb(54,54,54) at 1.28:1 [WK] | fixed: svgFill hit-tests 6 points of the text box against each shape (getScreenCTM + isPointInFill); link now Core white [WK] |
| H17 | Earlier r11 runs never exercised the .webp/.avif/extension-less cross-origin routes | origin B server ran under python3.12 without PIL and answered 500 silently | fixed: runner starts the server with a PIL-capable python [WK] |

### Mac hand-off (not replaced by the Linux runner)
The Linux repack (`python3 tools/linux/repack_r8.py "$PWD" R7_MAC_ZIP R7_IPA OUT_DIR`, rcodesign ad-hoc) only swaps
the web files into the r7 bundles. These gates still need his Mac: `python3 patch_noir_all.py && python3 verify_all.py`,
`codesign --verify --deep --strict /Applications/Patched-Noir.app`,
`swiftc -O test_webkit.swift -o .build/test_webkit && ./.build/test_webkit "$PWD"` (and `--legibility full`).
Safari 27.3 adaptive dark mode (ADM), live sites and device timing are [DEVICE].

### Checkpoint batch 4 (evidence)
races 70/70 dark with no light sample > .05 over 6.5 s [WK]; 3× dup races 0 leaks [WK]; fixtures 146 jobs: pixel-
and probe-judged legibility vs the Noir-off run 0 failing elements [WK]; controls < 4.5:1 none, active pages whose root
scheme lacks `only` none [WK static of the ADM opt-out; ADM itself DEVICE]; JSC 16/16 [UNIT].

### Batch 5 (hypotheses and evidence)
| # | Hypothesis | Evidence | Result |
|---|---|---|---|
| H18 | Dark copy over a light hero stays lightened because media are registered only when the walk reaches the IMG and scanned only after the whole on-screen walk | general-classes 21 cells and media-copy 14 cells failed, randomly per run [WK]; trace: verdict 1-3 s after first dark frame | fixed: register on-screen media at region start, scan them first, re-judge once after the walk; general-classes 42/42, media-copy 42/42 [WK] |
| H19 | Under sepia/paper the copy on a badge shape is darkened while Core recolours the shape | media-copy sepia/custom-paper cells [WK] | fixed: planSvg judges copy over shapes under light themes too [WK] |
| H20 | Matrix flakes (blank/stale probes, 60 s timeouts, native-dark "light surface 58-67 %") are harness faults | late timers from timed-out jobs probed the next page; concurrent AVIF encodes stalled origin B; transparent html read as white | fixed in harness (job-bound timers, URL check + retry, encode lock, canvas propagation) [WK] |
| H21 | Harness verdict timing depends on this software renderer (~3 fps at 1280×2400 on general-classes, 263 ms/frame off vs 370 on) | cad.py frame cadence [WK] | probes now wait on `__noirEnhance.pending()` in every same-origin frame (≤ 8 s); latency on real GPUs is [DEVICE] |
| H22 | pdp-eyewear never settled: the batch-5 runSlice rewrite dropped the off-screen `runImageJob` step, so with images below the fold media and image work stayed queued forever | trace: q 0, cursor none, mediaQueue 14, imageJobs 2 after 6 s [WK] | fixed: step restored; queues drain to 0 [WK]; JSC 16/16 [UNIT] |
| H23 | gates-r9 "light surface 7 %" is a translucent author scrim over a light photo, i.e. part of the picture | elementsFromPoint stack: scrim (α .56) then IMG [WK] | light grid treats translucent layers over media as media; gates dark themes 0 failing [WK] |
| H24 | gates-audit-r8 under Gray: the purple masthead becomes oklch(.68) with rgb(33,33,33) link text | Core's gray palette inverts lightness between the theme bg (#494D4A) and text (#E1E0E1); link contrast ≈ 6:1, unchanged since r7 [WK] | accepted as Core palette behaviour (legible); the only remaining comparator flag (7 cells, 1 element each) |

| H25 | A same-origin iframe can be probed while Core is active there but its author sheet is not yet rewritten | 2 frames in ~400 matrix jobs showed author text colours (rgb(99,99,99)) with Core active [WK]; stress 252 jobs under 3× parallel load at 2.5 s and 8 s waits: 0 [WK] | settle now also waits for every same-origin frame to be complete with Core published; not reproducible on demand, kept open as a watch item |

### Checkpoint batch 5 (evidence, 2026-12-17)
Full runner (`all`, 1,892 WebKitGTK jobs, 10 procs, 21 min): fixtures 146 jobs 0 failing elements vs Noir-off [WK];
cross-origin 108 jobs [WK]; races 70 jobs dark with no light sample > .05 [WK]; popup 20 jobs main view rendered [WK];
6×7 matrix, 36 fixtures × 42 cells: 1,504 of 1,512 results clean, 34 of 42 cells fully clean. Remaining flags: Gray × 7 modes on gates-audit-r8 (H24,
Core palette, legible ≈ 6:1) and one sepia×studio-gray iframes-xo run (8 flags in all) (H25, re-run clean 6 times). Mutants 15 of 16
killed; the survivor `r11-p25-runtime-scheme` is expected (the enhance root pin is a second layer) and its pair mutant is
killed [WK][UNIT]. JSC 16/16 [UNIT]. Bundles rebuilt (Noir-2026.3-r11-Fixed-macOS.zip, -iOS.ipa), rcodesign ad-hoc,
3-way SHA-256 parity incl. popup.js, popup.css, background.js [UNIT].

### Open (r11)
[DEVICE] only: Safari 27.3 ADM, live sites (blocked from the VM), real GPU timing, codesign/test_webkit on his Mac.
Watch: H25 iframe timing flake. Decision recorded: H24 Gray masthead left to Core.

## 2026.3-r10 (2026-12-17) — One Image Model for OLED Black, Engine Ownership Map
Field report on r9 (persol.com PO3019S on iPhone): product photos and swatches were boxed in white plates or left as
white rectangles, and the black brand header came out grey. r10 audits every engine from first principles and gives each
layer exactly one owner.

### Architecture map (load order, ownership)
| # | Script (world, timing) | Owns | Writes |
|---|---|---|---|
| 0 | `noir-prepaint.js` (all frames, document_start) | first frame: `#noir-prepaint-shield`, `color-scheme: dark only`, Stage-0 copy of every `img[data-noir-timg=X]` rule | `<style id=noir-prepaint-shield>`, `<meta color-scheme>` |
| 1 | Core `shared.js` / `standalone.js` (webpack, Patches 1–33) | page colours: author bg/fg/border tiers, `WNImageManager` for CSS background-images, Core image filter on `img:not([data-noir-timg]):not([data-noir-qr])`, mix-blend rewrite | Core sheets, `--noir-o-bg/fg/bd/bi/mbm` (author originals, Patch 19/27) |
| 2 | `main.js` / `frame.js` | messaging, per-site config, frame propagation | — |
| 3 | `noir-enhance.js` (content world, after Core) | what Core cannot see: per-image verdicts, surfaces Core missed, swatches, scrims, text over media | `data-noir-timg/surface/swatch/...`, `--noir-enh-*`, its own `<style>` + one `<svg>` per key filter |
| 4 | `noir-main-bridge.js` (page world) | CSSOM/adoptedStyleSheets/WebGL hooks that only the page world can reach | — |
| — | Safari 27.3 Adaptive Dark Mode | nothing on a Noir page: prepaint, Core (Patch 2/25) and enhance all declare `dark only` before first paint; Patch 23 stands Noir down only on true-black native-dark pages | — |

Overlaps and their single owner:
- **`<img>` pixels** — enhance owns every tagged image (`data-noir-timg`); Core's image filter excludes them (Patch 4b). Untagged images keep Core's filter.
- **Author `mix-blend-mode: multiply`** — Core rewrites it to `normal` (needed on black); Patch 27 records the original in `--noir-o-mbm` so enhance knows the image's white was meant as backdrop (merge).
- **CSS background-images** — Core `WNImageManager`; enhance only reads glyph ink (`glyphStats`), never re-fetches.
- **Surfaces** — Core tiers first; enhance lifts only where Core missed or where a control loses its shape. r10: an author-black large surface (header, footer, promo band) stays true black.
- **Stage-0 vs enhance** — the prepaint copy is declaration-identical (`verify_all.py` parity check), so the first frame and the settled frame match.

Observers and timers: prepaint 1 MutationObserver; enhance 3 MutationObservers, 3 IntersectionObserver sites (lazy regions), 1 interval, rAF slices ≤ 2.8 ms; bridge 1 MutationObserver; Core `WNImageManager` slices ≤ 3 ms. Races closed: Stage-0/enhance parity (no flash), filters hosted under `documentElement` (WebKit ignores `<filter>` under `<head>`, which painted merged photos unfiltered white), Patch 23 measurement re-enables Noir sheets in `finally`.

### Image model (enhance)
- **stage**: a cutout on black keeps its own pixels plus a rim light built from its own alpha inside an SVG filter.
- **merge**: a white or light-backed photo has its backdrop keyed out (ramp `.015–.30`, un-matte) so the product sits on black with its contact shadow.
- **plate** only for marks (several separate glyphs) and wordmark-sized art whose ink is lost on black. A dark product cutout (one connected body: `mainBody ≥ .75`, `parts ≤ 3`, blob-like ink, not a solid block) is staged, never plated.
- Guards: white products (`enclosedLight`, `boxLight`), text screenshots (`inkBlob`), full-bleed photos (no studio ring) keep their pixels.
- Cross-origin pixels are unreadable (no CORS re-fetch, ever): author multiply → merge, JPEG → none-light, PNG → stage (logo-sized → unknown), SVG/GIF → unknown.

### Verified (Linux, WebKitGTK 2.52)
16/16 JSC suites, `verify_all.py` (incl. Patch 27 and r10 stage/merge contracts), pdp-eyewear at 390×844, 820×1180 (iPad UA) and 1280×900, scrolled and lazy-loaded; 14 earlier fixtures at 1280 and 4 at 390 compared with r10-pre: only intended changes (author-black bars stay black).
Still needs his devices: real Safari 27.3 with ADM, live sites (blocked from the cloud VM), `codesign --verify`, `test_webkit.swift`.

## 2026.3-r9 (2026-12-17) — Native-Dark Sites Back to OLED Black, r8 Media Scheme Revert
- Field report: r8 worse than r7. r7's dark-site measurement always crashed, so r7 themed every dark-grey site to true black; r8 fixed the crash and Noir began standing down there, leaving those sites grey.
- (superseded in r11: gate back to L < .05 plus enhance deepen) Patch 23 now stands down only when the page canvas is already OLED black (L < .0035). Grey native-dark sites get Noir; true-black sites keep their own rendering. Meta `color-scheme: dark` and Site Assist rules still stand down as in r7.
- `noir-enhance.js`: `video, canvas, picture` back to `color-scheme: normal` (r7).
- Every other r8 fix re-checked and kept. Suite 14 added; 15/15 suites pass; WebKitGTK sweep over 17 fixtures.
- Still needs his Mac: real Safari 27.3 with ADM on, live sites (google.com etc. cannot be reached from the cloud VM), `codesign --verify`, `patch_noir_all.py` + `verify_all.py` against /Applications/Noir.app, `test_webkit.swift`.

## 2026.3-r8 (2026-12-17) — Fallback Chain Isolation, iPadOS Popup Platform, Navy-Ring Plates, Partial-Dark Stand-Down
- Core Patch 23: `__noirMeasureDark` no longer throws in `finally{}` (r7 `adm` scope bug), so Noir's sheets and the prepaint shield come back on after every dark check. This was the main cause of white pages until refresh.
- Core Patch 26: `WNHost.enable()` never publishes `active:true` over a `disable()` that ran inside it or while it waited for `document.head`.
- Safari 27.3 Adaptive Dark Mode: prepaint, enhance and Core (Patch 2, Patch 25) declare `dark only`; PDFs and media `light only`.
- Core Patch 23b: `pageshow` / SPA re-measure wait for `pageConfig`.
- `background.js` fallback injection: every step settles on its own, so one failed frame no longer leaves the page white until refresh.
- `popup.js` module `8816`: platform detected at runtime, so the `.ipa` popup renders as iOS/iPadOS instead of `#container.Mac`.
- `noir-enhance.js`: dark anti-aliased rims next to chromatic pixels no longer count as dark ink, so thin navy rings invert instead of getting `#ffffff` plates.
- Core Patch 23 light-sample tolerance 25% → 8%; Core Patch 7 never darkens text already light on the dark pole.
- Verified on Linux: 14/14 JSC v4 suites under Node, core patch dry-run, syntax, static and fault-injection checks, and a real WebKit engine (WebKitGTK 2.52) on all 14 fixtures. Built on Linux with `tools/linux/repack_r8.py` and hash-verified with `tools/linux/verify_sig.py`. **Pending on macOS**: `codesign --verify --deep --strict`, `python3 patch_noir_all.py && python3 verify_all.py`, `test_webkit`, live Safari 27.3 on iPhone/iPad/Mac.
- Still needs a device: google.com itself, Safari 27.3 Adaptive Dark Mode (Apple-only), tainted cross-origin images.

## 2026.3-r7 (2026-12-16) — Multi-Engine & Adaptive Dark Mode Race Elimination, Textbox Legibility & BODY Surface Fix
- **Fixed Core `WNRootStyleManager` & `noir-enhance.js` textbox illegibility (`tools/patch_core_engine.py` Patch 4, `noir-enhance.js`)**:
  - **Patch 4**: Restored `input, textarea, select, button { background-color: ${bg_str_v}; }` and `html, body { background-color: ${bg_str_v}; }` (when not iframe), removing the `textarea, input { background-color: transparent; }` override that let light/parent backgrounds bleed through textboxes and dropped `button`.
  - **`noir-enhance.js`**: Added `[role="textbox"]` to `buildEnhanceCSS()` dark `color-scheme` and `caret-color: #ffffff`, included `el.isContentEditable || el.getAttribute("role") === "textbox"` in `isTextControl()`, and updated `planSurface()` so text controls are only flattened when `L.authOwn.a < 0.05 && curD > 1.02 && !L.media` (preserving author-styled fills and focus `box-shadow`s).
- **Fixed Safari 27.3 Adaptive Dark Mode false-positive disable & 4s suppression (`tools/patch_core_engine.py` Patch 23)**:
  - Added `const hasCanv = !!(hb&&hb[3]>.5||bb&&bb[3]>.5);` and changed empty-grid fallback from `null===y&&(y=lcv)` to `null===y&&(y=hasCanv?lcv:-1)` in `__noirMeasureDark` so `color-scheme: light dark` pages with transparent `html`/`body` no longer count empty pixels as opaque dark surfaces and falsely disable Noir.
  - Removed the 4000ms `__noirNDLightAt` suppression on `window.load`, keeping only a 150ms dedup guard (`!this.__noirNDAt||performance.now()-this.__noirNDAt>150`).
- **Fixed `BODY` missed-surface fallback, `adoptedStyleSheets` sync & slow-startup shield timeout (`noir-enhance.js`, `noir-main-bridge.js`, `noir-prepaint.js`)**:
  - Updated `planSurface()` and `coreMissedSurface(el, L, p, isBody)` in `noir-enhance.js` so `BODY` bypasses the descendant `img/video/canvas/iframe` veto and recovers `themeVars.bg` when Core misses a light `BODY` color (e.g., `color-mix()` / unparsed syntax).
  - Updated `Document.prototype.adoptedStyleSheets` and `ShadowRoot.prototype.adoptedStyleSheets` setters in `noir-main-bridge.js` to dispatch `noir-set-adopted-styles` when `hasNewPageSheet && !noirHelperReady`.
  - Extended `verifyNoirOrRelease()` timeout in `noir-prepaint.js` from `4000ms` to `8000ms` before releasing `#noir-prepaint-shield` and restoring meta tags when `!window.__noirCoreState`.
- **Verified**: `python3 patch_noir_all.py && python3 verify_all.py` → exit 0 (`11/11` JSC v4 suites incl. Suite 11, fault injection, 7-file JSC syntax OK, static & Core patch contracts, 3-way SHA-256 parity across `Extension.appex`/`Mac Extension.appex`/`Noir-2026.3-Fixed-iOS.ipa` (`15,417,711` B), `Noir-2026.3-Fixed-macOS.zip` (`12,740,958` B), `codesign --verify --deep --strict`, `Patched-Noir.app` identity/dylib/entitlements).
- **Pending host-Terminal / on-device verification**: `test_webkit` (`WKWebView` `WebContent` XPC service blocked in agent Seatbelt sandbox) and live iPadOS/iOS/macOS Safari visual verification.

## 2026.3-r6 (2026-12-16) — iPadOS Blank Popup Fix, Partial Dark-Mode / `radiopaedia.org` Light-Mode Fix & Full-Stack Reliability Audit
- **Fixed iPadOS blank Noir popup (`patch_noir_all.py`: `build_popup_css`, `build_popup_js`, `build_background`)**:
  - Removed `body:has(#container.Mac.webExtension.initializing){opacity:0;pointer-events:none}` from `popup.css`, which hid the entire popup `<body>` (including Vue's `LoadingSheet`) whenever `isReady === false` (triggered on iPadOS because upstream module `8816` hardcodes `CURRENT_PLATFORM: "macOS"` -> `#container.Mac.webExtension`).
  - Added `__noirFindActiveTab(cb, needUrl)` multi-tier tab lookup in `background.js` (`active+currentWindow` -> `active+lastFocusedWindow` -> `active` -> any tab with `.url || .pendingUrl`) across `getActiveTabURL` (`c(e)`), `sendMessageToActiveTab`, `getBrowserPrivateModeActive`, `setActiveTabIcon`, and `getNumberOfTabsInWindow`, fixing failures in iPadOS Stage Manager / Split View / popover focus where `currentWindow` returns empty or lacks `.url`.
  - Hardened `popup.js`: wrapped `getLocalConfig()` in `try/catch` + `chrome.runtime?.lastError` guard, added a `1200ms` timeout to `awaitConfig()`, wrapped `prepareForDisplay()` (`getActiveTabURL` + `getBrowserPrivateModeActive`) in `try/catch` with an `800ms` `isReady` safety timeout and fallback `loadPageConfig()`, and wrapped `loadPageConfig()` in `try/finally` so `this.isReady = !0` always fires.
- **Fixed inconsistent light-mode rendering on partial dark-mode sites (`tools/patch_core_engine.py` Patch 5 & Patch 23, `patch_noir_all.py` `build_background`)**:
  - **Patch 5**: Removed the blind `else if(this.status.wnStyleContainsDarkModeStyling){dyn_v=!0;}` bypass so pages with partial `@media (prefers-color-scheme: dark)` rules (e.g., `radiopaedia.org` or embedded widgets) must pass `__noirMeasureDark(_mc)` instead of falsely disabling Noir.
  - **Patch 23 (`__noirMeasureDark`)**: Changed `ft` from boolean `!!(fg && L(fg) > .35)` (where 1 stray white button flipped `ft = true`) to a counter `let ft = (fg && L(fg) > .35) ? 2 : 0;` requiring `ft >= 2`, and composited translucent wrappers (`c[3] > .5`) against `lcv` (`c[3] >= .98 ? L(c) : c[3] * L(c) + (1 - c[3]) * lcv`) instead of dropping `alpha <= 0.85` to dark `lcv`.
  - **`background.js` `onDOMContentLoaded` fallback**: Serialized `noir-prepaint.js` -> `shared.js` -> `Promise.all([main.js, frame.js])` -> `noir-enhance.js` so `shared.js` always defines `window.WNHost` before `main.js`/`frame.js` execute.
- **Fixed `pruneIntervalId` leak in `noir-enhance.js`**: Added `pruneIntervalId = 0`, guarded interval creation in `startObservers()`, and cleared it in `teardownAll()`.
- **Verified**: `python3 patch_noir_all.py && python3 verify_all.py` → exit 0 (`10/10` JSC v4 suites incl. Suite 10 for iPadOS popup & `background.js` tab lookup + updated Suite 9 for Patch 5/23; fault injection; 7-file JSC syntax OK + `background.js`/`popup.js` JSC syntax OK; static & Core patch contracts; 3-way SHA-256 parity across `Extension.appex`/`Mac Extension.appex`/`Noir-2026.3-Fixed-iOS.ipa` (`15,417,474` B), `Noir-2026.3-Fixed-macOS.zip` (`12,740,452` B), `codesign --verify --deep --strict`, `Patched-Noir.app` identity/dylib/entitlements).
- **Pending host-Terminal / on-device verification**: `test_webkit` (`WKWebView` `WebContent` XPC service blocked in agent Seatbelt sandbox) and live iPadOS/iOS/macOS Safari visual verification.

## 2026.3-r5 (2026-12-15) — Fix Darkened Text/Links on Dark-Styled Pages & macOS 27.3 Safari
- **Prevented `WNColorMapper3.mapText` from darkening already-light text (`tools/patch_core_engine.py` Patch 7)**:
  - Upstream `WNColorMapper3.mapText`'s tent function `q(Lr)` (peaking at `Lr = 0.8`) plunged already-light colors (`Lr >= 0.60`, e.g. `#bdc1c6` -> `#585858`, `#8ab4f8` -> `#3c629f`, `#e8eaed` -> `#bcbcbc`) into dark, low-contrast muddy tones whenever Noir ran on pages with dark-mode styles (`light-dark()`, `prefers-color-scheme: dark`, `ignoreBuiltInDarkMode`, or dark headers/cards).
  - Updated `Patch 7` so on dark themes (`bgColorPole.Lr <= 0.5`), when `tc.Lr >= 0.6` and `_out.LCha.L < tc.oklch.L`, `mapText` preserves the input OKLCH `L/C/h` (with alpha rescue `0.15..0.72 -> 0.72`).
- **Viewport light-text fallback in native-dark detection (`tools/patch_core_engine.py` Patch 23)**:
  - Removed the `L(getComputedStyle(body).color) > 0.35` precondition that skipped the `5x5` `elementsFromPoint` check when `body` had muted/inherited dark color (`#9aa0a6` or `#000`), checking `L(color) > 0.35` across sampled viewport elements instead.
- **Verified**: `python3 patch_noir_all.py && python3 verify_all.py` → exit 0 (`9/9` JSC v4 suites, fault injection, 7-file syntax OK, static & Core patch contracts, 3-way SHA-256 parity across `Extension.appex`/`Mac Extension.appex`/`Noir-2026.3-Fixed-iOS.ipa` (`15,416,974` B), `Noir-2026.3-Fixed-macOS.zip` (`12,739,463` B), `codesign --verify --deep --strict`, `Patched-Noir.app` identity/dylib/entitlements).
- **Pending host-Terminal / on-device verification**: `test_webkit` runtime (`WKWebView` `WebContent` XPC blocked in agent Seatbelt sandbox) and live Safari 27.3 visual check on `google.com`.

## 2026.3-r4 (2026-12-15) — iOS Navigation/SPA/bfcache Light-Mode Fix, Thin Navy Ring Classification & Background Fallback Sync
- **Eliminated all-white light-mode navigation & bfcache bugs on iPhone Safari (`noir-prepaint.js`, `noir-main-bridge.js`, `noir-enhance.js`, `tools/patch_core_engine.py` Patch 23 & 23b, `patch_noir_all.py`)**:
  - `noir-prepaint.js`: Removed `sessionStorage.__noirHostDisabled` reads/writes and `hostDisabled` gating (eliminating cross-page light-mode poisoning after temporary disables/transitions); extended `verifyNoirOrRelease()` timeout to a bounded 4000ms retry loop when `!window.__noirCoreState`; added `pageshow` (`ev.persisted`) bfcache re-application handler.
  - `noir-main-bridge.js`: Hooked `window.history.pushState` and `replaceState` in MAIN world (with `__noirMainPatched` guard) to dispatch `document.dispatchEvent(new CustomEvent("__noir_spa_nav"))`.
  - `noir-enhance.js`: Added bounded `activateRetryCount` retries (up to 8 frames) when `readThemeVarsFresh(document)` is initially unavailable, removed `__noirHostDisabled` cleanup, made `__noirHistoryHooked` (`popstate` + `__noir_spa_nav`) unconditionally call `scheduleActivate()` even when `active` was false, and reset `themeKey = ""` cleanly in `applyPrefsUpdate`.
  - `tools/patch_core_engine.py` (`Patch 23` & `Patch 23b`): Wired `pageshow` (`e.persisted`), `popstate`, and `__noir_spa_nav` into `WNHost.registerObservers()` and reset `__noirNDAt`/`__noirNDLightAt` + called `updateState()`/`rootContainer?.enforce?.()` inside `updateTabURLIfNeeded()`.
  - `patch_noir_all.py` (`build_background`): Injected `dist/content/noir-prepaint.js` and `dist/content/noir-enhance.js` into `background.js`'s `onDOMContentLoaded` fallback injection sequence.
- **Eliminated misplaced `#ffffff` plates on thin single-hue colored/dark-navy UI rings (`noir-enhance.js`)**:
  - Added `achromDarkShare` and 12-bin `hueBins`/`singleHue` tracking + `sparseStroke` (`opaqueShare < 0.28`) in `classifyImagePixels()`.
  - Updated `classify()` so `st.sparseStroke && st.singleHue && st.achromDarkShare < 0.15` routes to `"invert"` instead of `"plate"`, inverting thin dark-navy circular rings cleanly on OLED black while keeping red Alert rings as `"none-light"` and multi-color/dark-ink thin logos on `"plate"`.
- **Verified**: `python3 patch_noir_all.py && python3 verify_all.py` → exit 0 (`8/8` JSC v4 suites incl. thin dark-navy ring, red Alert ring, two-color thin logo, `__noir_spa_nav`, and prepaint/main-bridge invariants; fault injection; 7-file syntax OK; static & Core patch contracts; 3-way SHA-256 parity across `Extension.appex`/`Mac Extension.appex`/`Noir-2026.3-Fixed-iOS.ipa` (`15,416,499` B), `Noir-2026.3-Fixed-macOS.zip` (`12,739,052` B), `codesign --verify --deep --strict`, `Patched-Noir.app` identity/dylib/entitlements).
- **Pending host-Terminal / on-device verification**: `test_webkit` (`WKWebView` `WebContent` XPC service blocked in agent Seatbelt sandbox) and live iPhone Safari verification on `informeddelivery.usps.com`.

## 2026.3-r3 (2026-12-14) — Shaded Product Plate Fix, Overlay Sampling & Load-Speed Optimization
- **Eliminated `#ffffff` plates on shaded/colored product cutouts & swatches (`noir-enhance.js`)**:
  - Moved the `shaded` check in `classify()` outside `if (st.colour < 0.12)` and routed shaded cutouts (monochrome and colored: tortoiseshell, amber, navy, charcoal) to `"none-light"` instead of `"plate"`/`"invert"`.
  - Added perceptual `Math.sqrt(lum)` 32-bit `lumBins`/`lumLevels` tracking in `classifyImagePixels()` and required `st.lumLevels >= 3` alongside `st.detail >= 0.015 && st.lumDev >= 0.015`, keeping flat 2-color thin-stroke logos on `"plate"` while keeping 3D shaded cutouts clean on OLED black.
- **Bottom-edge media overlay text detection (`noir-enhance.js`)**:
  - Updated `scanMedia()` `yFracs` from 3 rows (`[0.167, 0.5, 0.833]`) to 4 rows (`[0.16, 0.48, 0.78, 0.93]`) to catch bottom-edge card labels (e.g. `"5 colors"`, `"6 colors"`).
- **Page-load latency & Adaptive Dark Mode style-recalc elimination (`noir-enhance.js`, `tools/patch_core_engine.py` Patch 23)**:
  - Raised `pixelStats()` async `img.decode()` threshold from `65536` (`256x256`) to `524288` (`~724x724`) to prevent async decode waterfalls on already-loaded product thumbnails and swatches.
  - `Patch 23`: skipped injecting `:root{color-scheme:light only!important}` (`adm`) when `html` or `body` already has an opaque background (`hb0[3] > .5 || bb0[3] > .5`), and added `__noirNDLightAt` to skip redundant `window.load` sheet-toggle full-doc style recalcs when `DOMContentLoaded` already measured an explicitly light opaque page (`!v && lcv >= 0.25`) within `4000ms` (`MutationObserver` & `matchMedia` remain active).
- **Verified**: `python3 patch_noir_all.py && python3 verify_all.py` → exit 0 (6/6 JSC v4 suites incl. `navyGlasses` & `thin2ColorLogo`, fault injection, 7-file syntax OK, static & Core patch contracts, 3-way SHA-256 parity across `Extension.appex`/`Mac Extension.appex`/`Noir-2026.3-Fixed-iOS.ipa` (`15,415,485` B), `Noir-2026.3-Fixed-macOS.zip` (`12,737,027` B), `codesign --verify --deep --strict`, `Patched-Noir.app` identity/dylib/entitlements).

## 2026.3-r2 (2026-12-14) — Shaded Product Cutouts & Safari 27.3 Adaptive Dark Mode Harmony
- **Transparent product cutout photo-negative fix (`noir-enhance.js`, `tools/patch_core_engine.py` Patch 17)**:
  - `classifyImagePixels()` now detects dark rich hues (`mx > 16 && diff > 10 && diff / mx > 0.22` — tortoiseshell, dark green/amber lenses, navy) and tracks a 32-bit `achromLevels` luminance-bin bitmask for non-chromatic opaque pixels.
  - `classify()` routes shaded multi-tone cutouts (`(achromLevels >= 4 && lumDev >= 0.025 && detail >= 0.008) || (detail >= 0.015 && lumDev >= 0.03)`) to `"plate"` (or `"none"` if moving) while flat monochrome ink continues to invert cleanly.
  - `Patch 17` (`WNImageAnalyzerV2._analyzeImage` & `shouldInvertImage`) tracks 32-bit `lumLevels` and blocks Core's CSS `background-image: url(...)` photo-negative filter on large (`> 48x48`) multi-tone cutouts (`lumLevels >= 5`).
- **Safari 27.3 Adaptive Dark Mode conflict & race-condition elimination (`noir-prepaint.js`, `tools/patch_core_engine.py` Patch 23)**:
  - `verifyNoirOrRelease()` in `noir-prepaint.js` now defers until `window.load` (+300ms) when `!window.__noirCoreState && document.readyState !== "complete"`, preventing premature removal of `#noir-prepaint-shield` and `<meta name="color-scheme">` on slow/deferred pages.
  - `Patch 23 (__noirMeasureDark)` now temporarily forces `:root{color-scheme:light only!important}` during its synchronous measurement whenever the page itself declared no `dark` `color-scheme`, ensuring Safari 27.3 Adaptive Dark Mode stands down and never tricks Noir into thinking a light site has native dark mode when Noir is toggled on or re-checked.
- **Verified**: `python3 patch_noir_all.py && python3 verify_all.py` → exit 0 (6/6 JSC v4 suites incl. `blackSunglasses` & `tortoiseSunglasses`, fault injection, 7-file syntax OK, static & Core patch contracts, 3-way SHA-256 parity across `Extension.appex`/`Mac Extension.appex`/`Noir-2026.3-Fixed-iOS.ipa`, `codesign --verify --deep --strict`, `Patched-Noir.app` identity/dylib/entitlements).

## 2026.3-r1 (2026-12-14) — Migrated to upstream Noir 2026.3 (build 377)
- **Upstream 2026.3 changes adopted**:
  - Replaced legacy `WNColor._modifyBGHSL` (Patch 1) with upstream `WNColorMapper3.mapBG` (OKLCH perceptual mapper, `#ffffff -> oklch(0.000 0.000 0.0 / 1)` `#000000` OLED, smooth surface tiers, and vastly improved Sepia/light themes).
  - Updated Patch 2 in `WNStyleDeclaration._parseDeclaration` to preserve `this.theme.isDarkTheme ? "dark" : "light only"` for `color-scheme`.
  - Updated Patch 7 in `WNColorMapper3.mapText` to lift low-alpha (`0.15..0.72 -> 0.72`) text on dark themes (`bgColorPole.Lr <= 0.5`).
  - Patches `3, 4, 4b, 4c, 5, 6, 8..24` all ported cleanly to 2026.3 `shared.core.js` and `standalone.core.js`.
  - Updated `patch_noir_all.py` to inject `<script src="./js/noir-diag-bar.js"></script>` into `popup.html` for both macOS extensions and iOS `.ipa`, and sync `2026.3` `main.js`, `frame.js`, `popup.js`, `popup.css`, `popup.html`, and `background.js` into `Noir-2026.3-Fixed-iOS.ipa` while preserving iOS `manifest.json` icon paths and setting `"version": "2026.3"`.
- **Verified**: `patch_noir_all.py` + `verify_all.py` exit 0 (JSC 6/6 + fault injection, 7-file syntax OK, static contracts, Core patch contracts, 3-way SHA-256 parity across `Extension.appex`/`Mac Extension.appex`/`Noir-2026.3-Fixed-iOS.ipa`, `unzip -tq` on `.ipa` + `Noir-2026.3-Fixed-macOS.zip`, `codesign --verify --deep --strict`). `noir-enhance` `parseColor` verified in JSC on `WNColorMapper3` `oklch(...)` outputs.
- **Pending host-Terminal / on-device verification**: `test_webkit` (`WKWebView` `WebContent` XPC service blocked in agent Seatbelt sandbox) and live Safari / iPhone sideload testing.

## Key commands
- Build & verify: `python3 patch_noir_all.py && python3 verify_all.py`
- Real-WebKit gate (run in host Terminal): `mkdir -p .build && swiftc -O test_webkit.swift -o .build/test_webkit && ./.build/test_webkit "$PWD"`
- Bundles: `python3 tools/bench/devbuild.py [--no-core]` → `.build/dev.js` (forensics) + `.build/rel.js`.
- Partial gates: `NOIR_STANDALONE=.build/rel.js NOIR_GATES_ONLY=pixelGates,gemini,nativeDark ./.build/test_webkit "$PWD"`
- Paired captures: `python3 tools/bench/capsweep.py LIST OUTDIR --bundle .build/rel.js --workers 3 --timeout 280`
- First-pass lag: `.build/r17/vpbench.sh`. Root-variable restyle cost: `.build/r18/p_ab2.js` (paired median).

## Known limits / harness fidelity
- Gates run the tainted path unless `NOIR_PIXELS=extension`; captures default to extension (Safari parity).
- `performance.now()` is 1 ms granular in WebKit: slice numbers are integers.
- iOS: no simulator runs (user preference); iOS JS = macOS JS (SHA parity).
- Safari relaunch disables the unsigned extension until the user's script + password: relaunch only when needed, batched, with a push notification first.

## r15b open item: Smart auto-adapt on product grids (Persol, Dec 19) — NOT fixed
Reported on iPhone (live persol.com, r15b): grid photos zoomed from the top-left and cut off, a light halo around the frames, washed colours; the product page hero and swatches render correctly; carousel tiles differ from plain tiles.
Work stopped when the promotional credit window closed (Sun Dec 20, 9 PM ET). Shipped scripts unchanged; packages still ff1f00a.
- fixtures/plp-carousel-xo.html: 2-column grid, colour carousels (translate3d track) and layered tiles (will-change/translateZ), object-fit:contain on #f6f6f6.
- Harness: job hw=True or NOIR_HWACCEL=1 sets hardware acceleration ALWAYS.
- Halo reproduces [WK]: the object filter's white rim (rimA 0.34, dilate(U) minus U, flooded white) draws a light outline around keyed frames, at scale 1 and at GDK_SCALE=3 with hw accel.
- Zoom does NOT reproduce [WK] (WebKitGTK here falls back to software GL; no DRI3). Leading hypothesis, unverified [DEVICE]: iOS Safari evaluates the CSS-referenced SVG filter (primitiveUnits userSpaceOnUse) at device pixel scale on composited/transformed layers, so carousel/layered tiles are magnified from the top-left while the untransformed PDP hero is not.
- Next: make keying geometry-safe on composited ancestors (no userSpaceOnUse radii there, or skip url() keying inside transformed/will-change layers), drop or tone the white rim, measure keyed-colour ΔE against the source, then full regression + mutants and rebuild.
