# STATE — Noir 2026.3.2 patched build   (updated 2027-01-02, 2026.3.2-r66)

## r66 (2027-01-02)
- planTextOverMedia: an "adapt" pick on a dark ground (band, else the sampled range; every ground below 0.4) is lifted with
  pickReadable to max(target, 7), like screenFixTarget. Screen fixes (fixS) are already at that floor.
- pickReadable: the own-hue fallback floor is min(crisp, max(floor, 4.5)).
- copyGroundSig: the media's verdict comes from record.get(me).timg when set (pending writes), else the attribute.
- Gate r66 (3, viewport 1920x1080, page-world recorder of each title's colours, flushed to #r66log at 13 s) in Swift
  runR66Gates and macgates.sh; JSC suite AD1-AD3.

## r65 (2027-01-02)
- hitAllOn(el): a constructed sheet (* { pointer-events: auto !important }) adopted for a synchronous hit grid, then
  dropped. Used by screenMasks (boxes over a picture in pointer-events:none layers are masked; opacity < 0.05 masks nothing)
  and by copyMediaUnder for copy the hit test misses (cached 1 s per line), so copyGroundSig sees the picture's verdict.
- askBackdrop(img, src, kind): after planImage (and the huge path) shows a decorative picture as drawn, a media scan that
  already passed it runs again, once per file, so judgeBackdrop can darken it.
- Gate r65 (2, viewport 1920x1080) in Swift runR65Gates and macgates.sh; JSC suite AC1-AC3.

## r64 (2027-01-02)
- classifyImagePixels: a dark colour (ink luminance < 0.08) drawn at AA for white and under 3:1 on the current ground is
  lost ink (USPS's navy wordmark was neither lost nor visible, so it stayed navy on black).
- clearSides(sp) and grounded art in flatLineArtPix: three clear light sides (the fourth carries the art) stand in for the
  ring; grounded art allows at most a tenth dark ink. The flat-line-art invert no longer needs its lost ink achromatic.
- Gate r64 (3) in Swift runR64Gates and macgates.sh; JSC suite AB1-AB3.

## r63 (2027-01-01)
- pickReadable (own hue at crisp, then at floor); letteringStrip(st, rows) for reads under 8 rows; screenBandPart for bands
  under sticky headers; screenOverflowAdd/Drain (a full read queue keeps the picture as a guess); flatWhiteGround rule 8 at
  spot size (backdrop; invert only flat line art).
- trackSurface + gradientMean: a mark-sized SVG tile painted by a light gradient takes a flipped surface; rule 10 logoCardPix
  inverts logo cards (f.logo, flat light art on a light ground); the spot rule skips f.logo.
- finalSoon: the settle check waits only for hasWork/scrollBusy (not for screen reads); the screen sweep still waits.
- Gates r63 (4) and r63q (2) in Swift runR63Gates and macgates.sh; JSC suite M1-M5. tools/replay_reads.js prints lv/ldev.

## r62 (2027-01-01)
- Settle check (settleCheck/settleStep/settleDecide, paintedRange, groundIsOwn/ByTree, insetFill): every line against the
  ground its boxes paint once idle and after scrolls; claims held by queueFg via rec.scrRange/scrSig.
- All 22 r61 lost lines traced: ESPN 6 and Apple 1 fixed; GitHub 7, Shopify 2, Airbnb 3, USPS 1, Radiopaedia 1, Pirate
  Ship 1 are saved-page or measure artefacts (CHANGELOG). r62: tuned 1/981, untuned 14/4979, none worse than r61.
- r52 gate waits for the logo verdict (Swift waitFor; WebKitGTK job "until"). testRuleWrite export for the r62 gate.

## r61 (2027-01-01)
- Light pseudo panels darkened from the screen (screenFinalGlare, data-noir-scrim pb/pa); background-clip:text is no ground.
- Measure at reading pace (SCROLLSTEP=1000 in sites/tools/runmx.py; harness scrollStep), dialog dimmers counted apart
  (textprobe "dim", paired.py). r61: tuned 1/981, untuned 21/4892, 8 behind dimmers.
- Picture files can't be fetched in the cloud session (network refuses the sites' picture servers).

## r60 (2027-01-01): shared causes, not sites
- One owner per colour (queueFg): a screen fix outranks rule writes until copyGroundSig changes.
- Final check: idle sweep reads every visible line off the screen; fixes only where the model's ground differs (>=1.25:1) from the screen's.
- Picture verdict = decidePicture(kind, stats, pictureFacts, pixels), pure; "img-read" log entries carry the classifier's pixels;
  tools/replay_reads.js <build> <log.json> replays a Mac log (logs stay out of the repo).
- Measure per build (site corpus tools/paired.py + glare.py): r59 and r60 both 28-29 of 5,790 originally readable lines lost;
  no light-box change. Light boxes (Target skyline, ::before panels) and Nike lettering wait on live reads from the next log.

## Goal
Zero-lag, zero-pop-in OLED dark mode across macOS Extension.appex, Mac Extension.appex and the unsigned iOS .ipa,
never less legible than without Noir. Invariants: CLAUDE.md. History: CHANGELOG.md (r8-r32 entries are there; this file
skipped r8-r32 and now restarts at r33).

## Current build: 2026.3.2-r43 (branch `duet/2026.3.2-r31`; r43 on top of r42; r33 code commit `b194073` on top of `aa1ba78`, r34 `c3cdc12`, r35 `f435df1`, r36 `da0fbb9` + `08aa925` and docs)
- Version string `2026.3.2-r43` in `noir-enhance.js`, `patch_noir_all.py` (payload, `IOS_IPA_OUT`, `MAC_ZIP_OUT`),
  `verify_all.py` and `run_jsc_v4_tests.js` (`NOIR_VERSION`). Outputs: `Noir-2026.3.2-r43-Fixed-iOS.ipa` (reproducible since r34),
  `Noir-2026.3.2-r43-Fixed-macOS.zip` (ditto; carries file times, not byte-reproducible).
- Upstream base: Noir 2026.3.2 (`base_core/shared.core.js`, `base_core/standalone.core.js`), patched by
  `tools/patch_core_engine.py`. Lineage: `main` (r7) -> r8..r31 (`d248472`) -> r32 (`563fa99`, `aa1ba78`) -> r33.
  The paused `duet/2026.3-r8` branch (r8-r15b, PR #1) is a separate lineage; its Core Patches 25-34 are NOT in this
  build. r33 ports its Patch 23 `adm` scope fix (the cause of the light-then-dark loads on r32); r35 ports its hand-off
  destroy and lifecycle owner (r8 Patches 27/28) as Patch 8b.

## Invariants (checked by verify_all.py unless noted)
- Stage-0 parity prepaint <-> enhance: `stage` #c4c8ce, `merge` #d8dce2, `neutral-pad` #2c2f36 (never the r27 charcoal).
- `DATA_ATTRS` <= 8: data-noir-fg, timg, deep-css, qr, swatch, surface, scrim, ink. The deep engine's data-noir-deep /
  data-noir-ndfg are removed by `deepStop()` (ledger check resolves `setAttribute(CONST, ...)` since r33).
- Inline custom properties are all in `INLINE_PROPS` (teardown): r33 adds `--noir-enh-bd-b`, `--noir-enh-bd-a`.
- No hostname / class / site special cases; no CORS re-fetch (`crossOrigin` never set, checked case-insensitively);
  no network telemetry; diagnostics stay on the device (ring buffer, export only on a user tap). Exported addresses are
  origin + path for http(s), the scheme alone otherwise (content side `diagBareUrl`, background `bareUrl`).
- Core patch contracts 4b/4c/6/7/8/8b/9/25/10/11/12/13/15/16/19/20 + QR guard; Patch 23 `__noirMeasureDark` re-enables every
  sheet it disabled (Suite 27 F8 runs it from the built `shared.js` and `standalone.js`).
- 3-way SHA-256 parity of the shipped JS across Extension.appex / Mac Extension.appex / .ipa; codesign deep strict.

## r33 results
- Headless JSC (Node shim in the cloud VM): 27/27 suites. Suite 27's eight checks fail on `aa1ba78`, pass on r33.
- WebKitGTK (real WebKit engine, not Safari; harness outside the repo): `fixtures/gates/r33.html` 5/10 gates on r32
  (page light, all `style.noir` sheets disabled), 10/10 on r33; 25-fixture sweep: viewport >20% light on 23/25 (r32),
  0/25 (r33).
- Static/build: `node --check` on every shipped JS file; verify_all sections 1-3a (contracts, ledger, telemetry strip,
  Core contracts); cloud rebuild reproduces patch_noir_all's derived files; `test_webkit.swift` `runR33Gates()` parses
  clean with tree-sitter-swift (no Swift compiler in the VM).

## r34
- `darkBorderLift()` floor 3:1 (2.4:1 disabled), up from 2.6:1: the Mac WKWebView tab underline sat at 2.99:1. Suite 28
  uses the Mac's computed values. Open: why Core maps `#0a84ff` (border) to 2.99:1 on Apple WebKit and 3.31:1 on
  WebKitGTK, and `#2a2a2a` to a lighter grey on the Mac; the Mac command prints the tags and raw computed sides.

## r59
- r58 Mac run: r48 card photo inverted on the Mac only. Cause: screenMasks missed copy written before the picture and
  raised over it (grid rows missed it; copyOver needs DOM order); its dark glyph pixels made the photo flat line art.
  Fix: overlayCopy (every text box in mediaHost that paints over the picture, hit test excludes copy under it), masks
  padded by shadowReach/textReach, grid sized by the picture. Cloud repro: r59 card with an outlined title.
- screenPicPainted: a wait ends after 1.5 s (max 6 times): r53's cross-origin SVG wordmark could stay a guess.
- Gemini r58: see-through JPEG reads retaken then forced opaque (screenSeeThrough), reads set transition:none (Nike band,
  not reproduced); letteringStrip -> invert (Nike lettering); glareGround -> backdrop / invert (Target skyline); halo
  dropped when the screen shows one light ground (screenGround share, Target banner); copy reads wait for easing pictures
  under the copy and sign the picture's filter/opacity; copy queue 240 + sweep of unread on-screen copy when idle (CVS
  right column); crisp floor 7:1 at every size (Student Aid).
- Gate r59.html (7) + probe-r59.js + assets/r59; /home/claude/lt/r59_gtk_gates.py; Swift runR59Gates; JSC Suite 52 (H1-H6).

## r58
- r57 Mac run: two gates failed that passed in the cloud. r57's probe ran in the page world in test_webkit.swift (GTK
  runs probes in Noir's world): r55-r58 probes now run in noirWorld and verify_all.py fails any probe that asks
  window.__noirEnhance outside it ("PROBE WORLDS OK"). r40: the Mac's noir-ext:// files arrive late; pictures are now read
  only once painted (a deferred picture stays a guess), copy waits for the pictures under it, and copy and pictures take
  turns in the read queue.
- Cloud fidelity: xo_server XO_DELAY (late third-party files), harness NOIR_SCR_NOISE (screen-grab noise), macgates.sh
  MACLIKE=1 (both). Every gate r33-r58 passes in both modes.
- Screen reads: a third grab over the first ground measures the capture's noise, averages the grabs, drops a read when the
  scene changed (screenSteady); unmix smooths within the noise, snaps opaque/clear within it, greys chroma inside it; a
  blank read is retaken up to 3 times; a copy ground is the densest colour neighbourhood; a read with no ground is retaken.
  While its grounds are on, a box carries the inert data-noir-timg="keep" (Core's inline manager skips it) and no slice
  runs (SCR.styledN): Core had copied the grounds into --noir-inline-* and left a black box after the read.
- Gemini r57: CSS colour words parse (Stripe tiles); passed-over CSS pictures re-read on scroll, unread ones guessed
  inverted only at <= 48 px (Etsy badges); closed-when-sampled CSS pictures read (r52 logo); wideGlassField -> wash and
  noise-proof unmix (Nike band, lettering); flatLineArt -> invert (Target skyline); bridge announces late open shadow
  roots (__noir_shadow_open, CVS footer, not reproduced); diag path token scrub (page, background, stored entries).
- Not reproduced: CVS right footer column (saved page does not hydrate), Student Aid "Get Repayment Tips" (hero not
  rendered in the saved page; Gemini's log showed that span at 5.9:1 on black).

## r57
- Tiles (stage, merge, mats) set no border-radius, in enhance and Stage 0: the author's shape stays (Target's 50% circles).
- screenQueuePic: a verdict given after a pass (screenSkip == src) is a guess: queued and read under any treatment
  (q.guess). screenRescan also checks left/right (sideways rows).
- glyphStats tainted path waits for bgImage(url) to load before queueing the read.
- lightBoxPixels: light >= 40% and >= 1.1x dark (was 55%), mid <= 25%: 16 px link icons on white squares.
- plateGlyphs(svg, plate, shapes): selfPlate SVGs whose author pair read (3:1) and shown pair does not: neutral plate
  -> dark (flipped, or as shown), lost ink -> flipRGB(author); brand plate -> author pair. data-noir-surface="glyph"
  (fill --noir-enh-bg, stroke --noir-enh-bd). trackSurface's colour (trackCol) is the plate shown.
- Copy reads: copyGroundSig (box colours under the copy) stored with each read; screenCheckCopy drops a read whose
  ground changed; copyChainEasing defers reads while a colour transition runs (up to 8 x 400 ms).
- Gates r57 (XO_NOFETCH=1 in GTK, 14 s like the Mac harness).

## r56
- Screen crops point-sampled (NoirDiagStore.m NDScreenBlocks: draw 1:1, pick cell centres; Swift harness same; background
  imageSmoothingEnabled=false; GTK harness same). verify_all stripe test. GTK harness env NOIR_SCR_AREA=1 emulates an
  averaging crop (stress test only).
- screenMasks/screenFill: overlays and copy masked out of reads; mediaScanned cleared after a read.
- Glyph (CSS picture) reads: glyphStats(box) -> screenQueuePic(box, url, false, true); screenStyle glyph mode keeps the
  background image; screenPix per box only (sprites).
- lightBoxPixels (pixel test) for glare: planImage no-flip branch "screen-glare"; glyphInverts on screen stats.
- planText L.media branch: screenNoteCopy + screenCheckCopy. screenFixTarget = crisp floor on dark grounds.
- Placeholder: ::placeholder fill rule; planPlaceholder walks parentOf + shadowRoot, bounded by the field's bar.
- Exports: screenFill, lightBoxPixels, pictureState(el). Gates r56 (XO_NOFETCH=1 in GTK).

## r55
- Screen pixels: noir-enhance asks for crops of the visible area (appext: "noirScreenCapture" -> NoirDiagStore.m
  NDScreenCapture via SFSafariPage getScreenshotOfVisibleArea; webext: background noirScreen + captureVisibleTab).
  Request rects [x,y,w,h,tw,th] CSS px, reply base64 RGBA blocks. Harness: Swift NativeScreen (takeSnapshot), GTK
  __noirScreenQ + python screen_pump (get_snapshot).
- Pictures: tainted + shown as drawn (timg none/outline/unread-mark) + >= 50% on screen + unobstructed -> two reads over
  grey 0 and 40 -> screenUnmix -> screenPix/screenBySrc; pixelStats returns screen stats (st.screen) for tainted urls.
  planImage: storeBadge only without screen pixels; no-flip bypass when screenLost >= 0.25 on a dark shown ground.
- Copy: planTextOverMedia candidates -> screenRunCopy -> screenGround (dominant non-text colour) -> screenFixCopy and
  screenCheckCopy on later plans. Skips hidden copy, faded (< 0.95 opacity), clip-text.
- hiddenCopyProof: placeholder/aria-label word match; composedContains for light-DOM containers; hide-skip diag.

## r54
- From the r53 Safari run. The macOS App Extension reads no pixels of cross-origin <img> (log: Nike strips "kept" via
  the unreadable path); pixel rules never run live there. Gates use tainted noir-ext:// assets for this reason.
- hiddenCopyProof: anyOver() walks shadow roots of the searched tree (3 levels, 40 hosts).
- exposeBuried: a static flex/grid item with z-index < 0 counts.
- treatPicture rule 7: unreadable + strip + width >= 50% vw + light page + logoNamed (alt/title/aria/file) -> invert.
- storeBadge(): app store badges -> "none" before any rule, never grouped.
- diag "img-why" for every picture verdict (whyPic path).
- Open: Nike generic white bands (unreadable, no markup clue); Zillow wordmark (no verdict logged in r53).

## r53
- From the r52 Safari run (Gemini). hitStackOf(): elementsFromPoint of the copy's own root (shadow roots), used by
  hiddenCopyProof and painterUnder.
- exposeBuried(): a positioned layer with z-index < 0 makes every ancestor up to its stacking root (formsStack) that
  paints now but was bare for the author (body when the author's html was bare) "flat" (buriedOver -> planSurface).
- treatPicture rule 6: wideFlatField (opaque, achromatic, light even ring, ink <= 20%, not shaded) on a strip or a picture
  >= 60% of the viewport: invert when ink is lost, wash when blank.
- classify: wordmark-sized with lost achromatic ink and colour < 0.5 -> invert (r51: 0.35); wordmark-sized, all ink lost
  (visible chromatic < 0.05), parts >= 3, few tones, not an object -> invert.
- Gates r53 (5); JSC Suite 46.

## r52
- From the r51 Safari run (Gemini). authorFgKnown(): the author's stated colour or null (authorFg keeps black as fallback).
- planText: copy whose stated author pair is under 1.1:1 is hidden in its ground colour (rec.hidden) only with
  hiddenCopyProof() (on screen; hit test reaches the ground with nothing painting between; ground has no image or
  gradient; copy centre inside a text field's box, field in the ground or 3 levels up, shadow roots included), and no
  stroke, text-shadow or painterUnder() (non-ancestor painter; off screen, earlier siblings covering the centre).
  Without the proof it hid hero headings on 13 corpus sites.
- repairSweep: hidden copy skipped; rec.over copy re-judged once (k 0), never forced; copy over a sibling picture
  (overlayMediaUnder) goes back to patchNode.
- glyphInverts: opaqueShare >= 0.85 with visible content is not inverted. textureGround: <=600x180 box with hidden text
  and no picture element is a glyph.
- Gates r52 (5); JSC Suite 45.

## r51
- From the r50 Safari run (Gemini) checked against its screenshots and log, each finding traced to its general cause.
- repairSweep(): after load (3 s, 7 s), on scroll idle and in the prune timer, reads what is painted: light boxes planned
  again, copy under 3:1 on its painter re-judged (picture-model copy by the picture model), then forced (7 / 5.5 for copy
  the author drew crisp). Noir's own surface colour is the shown ground (a shade over a host background).
- Late <link rel=stylesheet> restyles on load. Follow-parent boxes lift (not flat). Marks over the author's inline
  !important are checked (shade when lost). A changed surface re-judges its subtree once per pass.
- Picture model: noirGroundBand counts page/Core grounds covering the picture; a layer between that is a surface hands the
  copy to the text floor (toFloor / floorGen), from every caller.
- Pixel classifier: achromatic ink below AA where the author had AA counts as lost (by the ink's own colour); a two-tone
  wordmark whose lost ink is grey is inverted.
- Gates: r51 (5) on Mac and WebKitGTK (XO_NOFETCH=1 in the cloud: Core cannot read the late sheet, as in Safari); JSC Suite 44.

## r50
- Testing: cloud macgates runner (all Mac gates, Mac waits/viewports, r35/r35b async). Gemini's report checked against its
  screenshots and log.
- Pipeline audit: five contradiction classes, one final decision each. noirGroundBand() arbiter ends planTextOverMedia;
  planText floor scores Noir's lift too; invertedAncestor(el, true) for copy (own negatives count, parity).
- Surfaces: tintControl() (translucent controls get 1.2), onOwnAttrs() rewrites stripped Noir attributes (<= 6), transitions
  finished before the inline read-back, "shade" surface (inset box-shadow) when no background declaration can win.
- planPlaceholder() (data-noir-scrim="ph"); pictureUnderCopy() + coreNegativeBg() for small pictures under copy.
- Gates: r50 (5) on Mac and WebKitGTK; JSC Suite 43.

## r49
- mediaSample: texture factor (pixels x surface colour), canvas grid dimmed (backdrop K, wrapper filters); texture
  flips re-judge copy. paintedBackdrop skips the stack for pictures in a fixed layer.
- Outranked writes: slottedRules() in shadow CSS (+ floor layer), slot root gets the sheet; shadow layer order first;
  escalateBg() inline !important once (author inline bg never touched; dropped with the surface / teardown).
- Diagnostics: auditCopy() (low-contrast, dark-copy-over-media, flat-control, lost-outline); richer bg-lost.
- Gates: r49 (4) on Mac and WebKitGTK; JSC Suite 42.

## r48
- Shadow roots: cap 600, `ensureShadowSheet()` on every write into a root, sheet restored after a re-render removes it.
- Pictures: `<input type="image">` planned as a picture (`isImageInput`, pixels via `bgImage`); rule 5 flat light controls
  and marks invert; `judgeBackdrop()` dims light decorative pictures under copy or filling their card (timg `backdrop`,
  0.32, Stage-0 parity); `lightFillPicture()` extends `textureGround()` to light cover pictures.
- Diagnostics: `diagAudit()` (kind `audit`), lifecycle `bg-lost`, `csp-style`, `shadow-sheet-restored/blocked`, `backdrop`.
- Gates: r48 (5) on Mac and WebKitGTK; JSC Suite 41; r36/r40/r41 accept dimmed decorative art.

## r47
- Cascade: inline !important (mark layer + text-fill "i"), layered !important (floor layer), negatives, hover/focus,
  late sheets. Surfaces: fieldShape, own-picture cards, mediaCovers, textureGround. Classifier alpha fix.
- Gates: r47 (5) on Mac and WebKitGTK; JSC Suite 40.

## r46
- First-principles pass: `treatPicture()` (4 picture rules), one copy-over-unknown-pixels rule, `auditCoverage()`.
- Unread-stylesheet fallbacks: nested same-colour boxes, `missedLightBorder()`, SVG text floor, `elevated()` step,
  `lightSolidLayers()`, re-judge under new lifts, `overlayMediaUnder()`, `coreMissedCopyOver()`, pill copy floor.
- Gates: r46 (5) on Mac and WebKitGTK; JSC Suite 39. Corpus: XO (cross-origin sheets via background fetch) and NF
  (no fetch) runs in /home/claude/sites (not in the repo).

## r45
- startObservers: observedBody; a rootObserver (documentElement childList) notices a swapped <body>; the body observer
  moves to it and activate()/the root observer rebuild regions (bodySwapped).
- seeThroughBg(M): non-media element with a non-JPEG CSS background url, curBase dark, own fill < 0.5 alpha; dark author
  copy over it -> Core colour (halo only without scrims).
- planImage: readable stage/merge with aspect >= 3 off product grids -> none; readable opaque (opaqueShare > 0.94) with
  edgeLight > 0.8, thumbSized -> dim-photo.
- effective(dim-photo): group slots (groupFor's sibling count) >= 3 -> dim-rim (dim + four 1 px rgba(255,255,255,.5)
  drop-shadows); enhance and Stage-0 both carry the rule.

## r44
- clippedRect(M, r): media rect intersected with up to 10 ancestors whose overflow is not visible (stops at body or a
  fixed ancestor); mostlyOver() and copyOver() judge copy against it (Google Maps title below a clipped hero photo).
- planImage: readable `stage` cutout <=160x160, not over copy, not moving, off product pages and outside product grid
  slots -> unread-mark (NIH topic icons, Chase offer art).
- r44 gates live in fixtures/gates/r43.html (ids ph/pt/ps/ct) and run as runR44Gates().

## r43
- markSized(): logoSized || iconSized || <=64x64 || (h<=80 && w>=1.8h && w<=400). plate/unknown/stage marks (readable or
  tainted) -> unread-mark; tainted none-light <=64px -> unread-mark; effective(unread-mark) never plate (gl>=2 -> outline).
- trackSurface(): text-free inline SVG, first shape >=85% of the box, light (lum>=0.6) and near-neutral (chroma<=24),
  other shapes after it -> data-noir-surface=shape with a dark fill (trackOwned; labelSurfaces/inkShapes leave it).
- WebKitGTK runners: WEBKIT_DISABLE_DMABUF_RENDERER=1 (the web process crashed on load after the VM restart).
- Mac file tools list no .json: the Mac command copies Gemini's *-diag.json to .txt so the logs can be read.

## r42
- lightWashFill rewrites every colour form in gradient stops (GRAD_COLOR_RE: rgb/hsl/oklch/oklab/lab/lch/color()/hex);
  white near-achromatic fades 40-119 px tall are covered (compact sticky headers); coloured short gradients are not.
- Core Patch 27: inverted-picture feColorMatrix offset from the alpha column (R' = A - ...), not the bias column; the
  bias form gave (1,1,1,0) on transparent pixels, painted white by a premultiplied pipeline (Safari). Contract in
  verify_all.py / verify_cloud.py; JSC Suite 35 R3 does the arithmetic. WebKitGTK filters straight alpha, so the
  white square only shows on the Mac: r42 gate css-picture-negative-no-white-square checks it in WKWebView.
- Inline SVG wider than 800 px or 60% of the viewport never gets a tile (plate/stage/merge); charts are not objects.
- weather.com's grey chart card (Safari only, 196/199/206 ~ the product-tile grey) is not reproduced in WebKitGTK
  with the live markup and CSS; the r39 log for that tab has no entries (Capture was turned off by Export JSON).

## r41
- Dark-scheme <picture> sources (media or data-media) applied while Noir is dark (darkSrcs map, restored on teardown /
  light theme); kind "dark-art" -> timg null. No r35 ground under art >= 60% of the window; dark copy over unground
  see-through unreadable IMG -> Core colour + halo. Empty absolute overlays over media: pseudo ink as authored, Core's
  negative of a pseudo glyph undone (tokens kb/ka, props --noir-enh-bi-b/-a).
- WebKitGTK: NOIR_PREFER_LIGHT=1 runs the harness with the system appearance light (default dark).

## r40
- Safari (App Extension) reads almost no picture pixels: decisions for unreadable art matter most. New: dim-photo ->
  timg "dim" (thumbnail-sized, light author page); readable plate/stage marks -> unread-mark (outline); pointer-events:none
  copy judged over media (apple.com); no halo over JPEG/video art; coloured lifts use the 7/5.5 crisp floor.
- WebKitGTK async probes: /tmp/wks harness has job "async_extra" (function body awaited); runner /tmp/wkasync.sh.

## r39
- Engine-independent edges: halo = eight 1px zero-blur black text-shadows + soft glow; unreadable-mark outline = four
  1px zero-blur white drop-shadows. Blurred 0.5-1px shadows are near-invisible in Safari's WebKit (Retina/CG).

## r38
- Mac Extension has ONE injected load command: libNoirDiagStore.dylib (in the group bridge's slot); the store links the
  bridge (-needed_library). Header room after the bridge was 56 bytes, a second command needs 88 (r37 failure).
  `tools/macho_check.py` does the load-command edit and the dyld-style chain check (pure Python, testable in the cloud).
- prepare_patched_mac_app() builds on Patched-Noir.app.staging and swaps only after the chain resolves.
- Popup fallback without the store: collect from open tabs (noirDiagCollect), save via the active tab (noirDiagSaveFile).

## r37
- macOS Safari runs `Mac Extension.appex` (Safari App Extension, no background page). Its diagnostics live in
  `tools/mac/NoirDiagStore.m` -> `Contents/Frameworks/libNoirDiagStore.dylib` (built by `patch_noir_all.py` with
  `xcrun clang`, LC_LOAD_DYLIB into Mac Extension only): store `~/Library/Group Containers/group.NoirApp.data.patched/
  NoirDiag/store.jsonl`; messages `noirDiagPushBatch|Stats|Get|Export|Clear|SetEnabled`; Export writes
  `~/Downloads/noir-diag-all-tabs-<ms>.json`. Test entry `NoirDiagHandleJSON` (env `NOIR_DIAG_DIR`, `NOIR_DIAG_DOWNLOADS`).
- Unreadable logo/icon-sized pictures: `unread-mark` -> `data-noir-timg="outline"` (no plate), unless a readable row peer decides.
- `background-clip:text` gradients Core darkened: `data-noir-surface="gtext"` with the author gradient, stops lifted to 3:1.
- Probes for `callAsyncJavaScript` are one expression called as `return <file>`.
- Open: confirm on the Mac that the popup shows "Logs: N" and Export JSON saves a file; Mac-run reports not reproduced in
  snapshots (apple.com staying light, Wordle/Radiopaedia grey, Google Maps flash) need a live check.

## r36
- Copy over a canvas/video nobody read (stripe.com's WebGL wave with no bridge frame yet) keeps Core's light colour with a
  dark halo (`data-noir-fg="h"`, the author blend on that box goes normal); canvas grids' see-through cells include the
  page; decorative canvas layers: z-index decides paint order (`paintsAbove`), denser grid with a top row (nav);
  `hasCopyText` skips one-glyph ticker spans, invisible measuring copy and sr-only labels.
- Inline logo strips: lost plain fills recoloured per shape (`data-noir-surface="shape"`), never a whole-row plate.
- Author pairing under 1.5:1 on the text's own box falls back to the backdrop's author colour (apple.com outlined Buy).
- `placeholderPulse` (shimmering skeletons) and `lightWashFill` (large opaque light gradient washes, then
  `rejudgeSubtree`) in `coreMissedSurface`/`coreMissedFill`.
- A broken `<img>` is no media; the unknown-pixel author pairing keeps another media's halo.
- Core Patch 26: `updateState` returns until `pageConfig.config` exists; `shouldBeEnabled()` answers `this.enabled` until then.
- Tests: JSC Suite 30 (C1-C9); gates `fixtures/gates/r36.html` (9) and `r36b.html` (7) in WebKitGTK and `test_webkit.swift`
  (`runR36Gates`, `runR36bGates`, `NOIR_GATES_ONLY=r36` runs both).
- Site matrix (cloud, WebKitGTK, Firecrawl snapshots of 65 pages: scripts stripped, external images dead):
  `/home/claude/sites` tools; numbers in CHANGELOG. Not live sites and not Safari 27.3.1.
- Open: WKWebView r36 gates on the Mac; a live Safari check of stripe.com's WebGL wave with the main-world bridge.

## r35
- Diagnostics: one shared store in the background page's IndexedDB (`noirDiag`/`kv`/`entries`, 3000 entries, 7 days;
  `chrome.storage.local` `__noirDiagStoreV1` only as fallback, since storage writes are broadcast to every tab);
  pages push batches with entry ids; every tab exports the same store; closed tabs kept. Popup shows open/closed tabs.
- Core Patch 8b: hand-off destroy publishes `{handoff:true}` and calls prepaint `holdForHandoff()`; only `__noirCoreOwner`
  publishes (`__noirOwns`). Prepaint skips repeated identical states. Core Patch 25 retires the old page config on an
  in-app navigation (r34: N navigations -> N host reloads per config update).
- `__noirSiteDisabledV1` is set only by a disable with a Core reason (not `blockedByCSP`); native dark and enable clear it.
- Dark copy over unreadable see-through media (not JPEG/BMP, not page-wide): `plate` with the author ground under the
  picture (`darkCopyOverUnreadable`). Shadow-only card edge: elevation read before our edge stands (`authorElevated`).
- Evidence: JSC 29/29 (Suite 29 red on r34 / pre-fix builds); WebKitGTK r35 gates 2/6 (r34) -> 6/6, r35b 10/12 -> 12/12;
  hand-off races hold the shield until enhance is active; sweeps and speed r34 vs r35 in CHANGELOG. Fixture is a same-origin page written to marketing-page
  patterns (stripe.com was not reachable from the VM); nothing here is a live-site or Safari 27.3.1 result.
- Open: the macOS WKWebView r35 gates and a live Safari 27.3.1 check of stripe.com (Mac command runs the gates); a new
  all-tabs export after a day of browsing should show the same count from every tab and no `init disabled:true` on sites
  that are on.

## Open: needs the Mac or a device
- WKWebView r33 gates: Mac runs on r33 8/10 (both tab gates: accent 2.99:1). r34 lifts it; needs a Mac run to confirm.
- Live Safari 27.3.1 on iPhone/iPad: page loads dark from the first paint (no light-then-dark), headings stable, load
  speed; a fresh diagnostic export from the same pharmacy page to compare with the r32 one (31/32 tabs reporting
  `no-payload` is expected for suspended background tabs).
- Leads from the r32 export to re-check on r33 (likely the same sheet toggling, not yet proven): a modal wrapper whose
  `edge` surface toggles every 0.2-1 s, and a solid button / status badge set and cleared in the same flush.

## History before r33 (kept for reference)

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
- Mac update + build + verify + gates + .ipa to iCloud, tree left clean: `bash tools/mac_update.sh [r33,r35,r36|all]`
- Real-WebKit gate (run in host Terminal): `mkdir -p .build && swiftc -O test_webkit.swift -o .build/test_webkit && ./.build/test_webkit "$PWD"`
- r33 gates only (partial run, exit code 3 by design): `NOIR_GATES_ONLY=r33 ./.build/test_webkit "$PWD"`
- Bundles: `python3 tools/bench/devbuild.py [--no-core]` → `.build/dev.js` (forensics) + `.build/rel.js`.
- Partial gates: `NOIR_STANDALONE=.build/rel.js NOIR_GATES_ONLY=pixelGates,gemini,nativeDark ./.build/test_webkit "$PWD"`
- Paired captures: `python3 tools/bench/capsweep.py LIST OUTDIR --bundle .build/rel.js --workers 3 --timeout 280`
- First-pass lag: `.build/r17/vpbench.sh`. Root-variable restyle cost: `.build/r18/p_ab2.js` (paired median).

## Known limits / harness fidelity
- Gates run the tainted path unless `NOIR_PIXELS=extension`; captures default to extension (Safari parity).
- `performance.now()` is 1 ms granular in WebKit: slice numbers are integers.
- iOS: no simulator runs (user preference); iOS JS = macOS JS (SHA parity).
- Safari relaunch disables the unsigned extension until the user's script + password: relaunch only when needed, batched, with a push notification first.
