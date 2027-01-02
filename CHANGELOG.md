# Changelog — Noir 2026.3 Patched Build

All notable changes to the patched Noir Safari extension (macOS WebExtension, macOS App Extension, and iOS/iPadOS `.ipa`) are documented here in reverse-chronological order.

## Nomenclature Standard
- **Release tags / changelog versions:** `<upstream_version>-r<revision>` (e.g., `2026.3-r1`).
- **Release archives (Samsung T9 repo root):** `Noir-<upstream_version>-Fixed-macOS.zip` and `Noir-<upstream_version>-Fixed-iOS.ipa`.
- **Rollback backups:** `"/Volumes/Samsung PSSD T9 Media/Noir/backups/Patched-Noir.app.bak"` (clean baseline) and `Patched-Noir.app.<YYYYMMDD-HHMM>.bak` for dated snapshots.
- **Core engine patches (`tools/patch_core_engine.py`):** Strictly sequential integer IDs (`Patch 1`..`Patch N`) kept in sync with the module docstring and `CLAUDE.md`.
- **Git commits:** Conventional scoped format `<type>(<scope>): <concise summary>` (e.g., `fix(enhance): ...`, `fix(core): ...`, `build(packaging): ...`, `docs(changelog): ...`).

---

## [2026.3.2-r66] - 2027-01-02
The r65 Mac run passed every check but one: on r65's own page (fixtures/gates/r65.html) the darkened card's title came out
rgb(150, 150, 150) on the card, 2.77:1. Gemini's r65 Safari round showed the same card on stripe.com: the card is dark now,
its title a slate blue at 3.06:1. fixtures/gates/r66.html (two darkened cards, a muted title and a navy one, with every
colour each title takes recorded frame by frame) fails 1 of its 3 checks on r65 and passes 3 of 3 on r66.
- **Large copy over a darkened picture aimed for 3:1.** When a picture under copy turns into a backdrop (darkened with
  brightness(0.32)), the copy over it is judged again on the darkened ground. A new colour the model made there aimed for
  the bare 3:1 that large text needs, a 161 grey, and the screen read that lifts it to the crisp 7:1 came half a second
  later in the cloud and never came in time on the Mac. A colour the model makes for copy on a dark ground now aims for
  the same crisp floor a screen fix does, so the title reads from the frame the card darkens.
- **The own-hue step of a screen fix stopped at 3:1 for large copy.** pickReadable keeps the copy's own hue at a lower
  floor when the crisp one would wash the hue out (r63: a blue link on a mid-blue button stays blue at 4.5:1). For large
  copy that floor was 3:1, so Stripe's slate title kept its hue at 3.06:1. The own-hue floor is now never below 4.5:1.
- **A read of the copy's ground matched a picture whose verdict was written in the same slice.** copyGroundSig now reads
  the picture's pending verdict from the record, as authorGround does since r48, so a colour chosen on the picture as it
  was drawn is not held once the picture has a new verdict.
- Gate r66 (3, viewport 1920x1080) in Swift runR66Gates and the cloud gate set; JSC suite AD1-AD3; mac_update.sh gates
  through r66.
- Measured: JSC 59/59, cloud verify OK, every cloud gate passes (34 of 34, normal and Mac-like), the 14 fixtures unchanged,
  the 65 saved pages the same as r65 site by site (tuned 1 of 981 lines lost, untuned 17 of 4979; Google's saved page
  shows 3 more lost lines on r65 too when measured today), no new light boxes. The r65 Gemini log's 106 picture reads
  replay to the same verdicts as on r65.
- Left for the next round: Target's "Deals" QR banner is darkened since r65 (its copy reads; the QR code is two-tone grey
  on dark now). Stripe's animated Pay button in the Embed payments card never reached the engine in the log; the next
  Gemini round captures its frames.

## [2026.3.2-r65] - 2027-01-02
Gemini's r64 Safari round. Confirmed fixed: USPS's "USPS.COM" wordmark (light, header and footer) and Target's footer
skyline (dark, with white lettering and a red bullseye). Nike, Zillow, Stripe's marketplace icons, CVS's ExtraCare card
and Student Aid stayed right; Reddit, Etsy and YouTube clean. One regression, closed here. fixtures/gates/r65.html fails
1 of its 2 checks on r64 and passes 2 of 2 on r65.
- **Stripe's "Embed payments in your platform" card was a white box.** Stripe draws the whole card in a layer hit testing
  skips (pointer-events: none on the card, its background picture and the product graphic over it). In r64 the card's
  picture was read from the screen for the first time: the read saw the graphic's dark dashboard as the picture's own
  pixels, found no light ground and kept the picture as drawn. Three general fixes:
  - While a read's masks are found, every box takes hit tests (a style sheet adopted for the moment and then dropped;
    no element is written and nothing paints in between). Boxes laid over a picture are now masked out of its read
    whatever their pointer-events, and a read that is mostly covered is passed over.
  - Copy that hit testing skips now finds the picture under it, so a screen read of that copy is dropped when the
    picture's verdict changes, and the copy is judged again on the darkened picture (the card's title turned light).
  - The media scan darkens a decorative picture under its card's content only once the picture has a verdict, and it
    could run first and never again (a card whose copy comes before its picture in the markup). A picture shown as
    drawn that the scan already passed is now scanned again, once per picture file.
- CVS's footer right column (muted grey, about 8:1) and Nike's grey spacer band above "NIKE TRAINING" are as intended.

## [2026.3.2-r64] - 2027-01-02
Gemini's r63 Safari round, closed in the cloud. Gemini confirmed Nike's lettering and band, Zillow's spot pictures,
Stripe's marketplace tiles and CVS's ExtraCare card fixed, and Student Aid, Reddit, Etsy and YouTube clean. Two findings
were still wrong. fixtures/gates/r64.html fails 2 of its 3 checks on r63 and passes 3 of 3 on r64. Gemini's 101 picture
reads replayed through r64: the Target skyline changes (backdrop to invert), the rest as before.
- **USPS's navy "USPS.COM" wordmark.** Navy (#333366) drawn for white shows 1.8:1 on black: above the 1.6:1 that counted a
  pixel lost, yet far below readable, so the wordmark was neither lost nor visible and was left navy on black. A dark
  colour (ink luminance under 0.08) that the author drew at AA and that shows under 3:1 on the current ground now counts
  as lost ink. The wordmark is inverted with its hue turned back: a light lavender-blue.
- **Target's footer skyline.** Its buildings, vans and lettering stand on the picture's bottom edge, so its ring was only
  73 per cent light ground and it missed the flat-line-art rule; it was darkened as a backdrop and its black lettering
  and red bullseye sank into the grey. Art with three clear light sides (the fourth carrying the art) now counts as on its
  own white ground, with at most a tenth dark ink; and flat line art is inverted even when part of its lost ink is a
  colour (the invert turns hues back, so the red stays red). A shaded picture standing on an edge is never a negative
  (gate r64/a-shaded-picture-grounded-on-one-edge-is-never-a-negative).
- **Target's "Deals" QR code** is part of the 1200 x 300 "Deals: now just a text away" banner, one raster that is
  inverted as a whole (a cream field). The code shows light modules on dark. Many phone scanners read inverted codes,
  but not every one does. Left as is: one raster cannot be half inverted, and drawing the banner as drawn would put a
  cream box back on the page. Noir's QR guard keeps a picture whose own name or label says QR code as drawn; this one is named for nothing.

## [2026.3.2-r63] - 2027-01-01
The r62 Mac run and Gemini's Safari round, closed in the cloud. fixtures/gates/r63.html fails 4 of 4 checks on r62 and
passes 4 of 4 on r63; fixtures/gates/r63q.html fails 4 of 4 on r62 and passes 4 of 4. Gemini's 53 picture reads replayed
through r63: 49 give the verdict the Mac gave, 4 change (Nike's lettering, Zillow's three spot pictures), as intended.
- **The blue button (the one failed Mac check).** On the Mac the screen showed the button's fill lighter than the cloud's
  (Core caps a blue fill's darkness in WebKitGTK), so no blue reached the crisp 7:1 and the pick fell back to white
  (6.69:1). pickReadable now tries the copy's own hue at the crisp aim, then its own hue at its floor, then the
  fallbacks, and the settle check and the screen fix both use it. The cloud test reproduces the Mac's fill with
  picture-painted fills, which go through the same screen path the Mac took.
- **Nike's "NIKE TRAINING" lettering.** A 1824 x 124 strip is read in 64 x 4; its letters merged into one part beside the
  swoosh patch, so it missed the lettering rule and was outlined (hollow black letters). Below 8 rows, two parts of thin
  stroke ink with no solid blob now count as lettering: inverted.
- **Nike's white band under the sticky header.** The band was passed over as covered (under half of it on screen, under
  the header). A band wider than half the window whose full width shows is now read on the rows where hit tests reach
  it: dimmed as a wash.
- **Target's footer skyline.** It loaded with a row of carousel tiles; the read queue (24) was full, and the picture was
  dropped without being marked a guess, so its guessed verdict was taken for a read one and no later scroll read it.
  A full queue now passes the picture over as a guess and keeps it, and the queue reads it once it drains.
- **Zillow's spot pictures.** 160 x 160 art on an exactly flat white ground passed as thumbnails shot on white and were
  dimmed to light cream boxes. Art on a flat pure-white ground (no noise in its ring, outside a product grid) is now
  darkened like the skyline; only flat line art is ever inverted (a shaded picture never becomes a negative).
- **The settle check no longer waits for screen reads.** It reads styles, not the screen, yet it waited for every
  screen read in flight; with more pictures read (the point above), ESPN's video row kept the reader busy and the check
  ran seconds after the last write, so the 65-page measure caught the duration digits dark again (6 lines, in some runs).
  It now waits only for planning and scrolling: fixed in 3 runs of 3.
- **Stripe's App Marketplace tile.** Five of the six tiles are solid colours Core darkens; the sixth is painted by a light
  lavender gradient Core cannot reach, and Core lightened its black mark, so it showed a faint light mark on a light
  tile. A light gradient filling a mark-sized picture is now its surface: the gradient's mean colour, lightness flipped,
  hue kept (reproduced on the saved Stripe page and on r63q).
- **CVS's ExtraCare card.** A logo card (markup says logo; flat light art on its own light ground; a red wordmark on
  white) was dimmed to a light grey box (r45). It is now inverted with its hues kept: a dark card, the wordmark a
  lighter red. Colourful shaded art named for a brand is never inverted.
- **Nike's swoosh box.** The tilted white box is part of the "NIKE TRAINING" picture (the replayed read holds the black
  letters and the white patch together), so the lettering's inversion darkens it too.
- **Left as drawn, by design.** CVS's right footer column (grey at about 8:1 on black, the author's secondary shade);
  Stripe's grey card panels (white headings at about 8:1); Target's dimmed QR code (dark modules on grey, scannable).
- **Measured on all 65 saved pages (reading pace).** Tuned 1 of 981 lines lost, untuned 14 of 4979, the same as r62;
  no site worse, light-box area unchanged.

## [2026.3.2-r62] - 2027-01-01
Every line the 65-page measure still lost on r61 (22) traced to its cause. fixtures/gates/r62.html fails 4 of 5 checks on
r61 and passes 5 of 5 on r62.
- **The settle check.** Once Noir is idle (after each batch of writes, and again when copy comes on screen after a
  scroll), every line of copy on the page, on screen or not, is checked against the ground its boxes' computed styles
  paint now: background colours composited down to the first opaque box, a gradient bounded by its darkest and lightest
  stop, an inset shadow that covers the box (Noir's own shade) as a fill, and, where a picture lies under the copy in an
  ancestor's box, the whole range the picture could be (black to white). Copy under 2:1 there takes the polarity that
  reads across the range; copy below 0.8 of its floor on a ground known for certain (the boxes under it on screen, or in
  the tree off screen, are its own) takes its own hue at the lightness that reads (7:1 on a dark ground). The colour
  owner holds that colour while those boxes paint the same. Runs in 12 ms slices; copy mid-transition is looked at later.
- **ESPN's duration badges (6 lines).** A pass chose dark digits for a lifted grey pill; the lift was then not painted
  and the pill stayed Core's see-through black over the thumbnail. Now repaired (15:1 on the saved page).
- **Apple's outline "Buy" button (1 line).** Core filled the transparent button with the light theme's blue (a variable
  scoped to the light theme); Apple's blue link sat on it at 2.8:1. The link keeps its blue at 7:1 (reproduced on the
  r62 test page: r61 3.15, r62 7.05, also far below the screen).
- **Lines that are not Noir's to fix (15).** GitHub 7: three sign-in notices the live site hides, shown together on the
  saved page; their styles read 8:1, the 1x cloud renderer draws 14 px light text thin (4.34 in pixels). Shopify 2: the
  back cards of a stacked deck, one under the front card, one under the page's own 60% veil that marks it inactive.
  Airbnb 3: the saved page's broken layout clips three labels into 16 px boxes. USPS 1 (tuned): a search panel the page
  hides (max-height 0); the measured box shows the alert bar's edge. Radiopaedia 1: a fixed footer line the full-page
  shot does not hold at that place. Pirate Ship 1: the shot shows the footer (the page stayed scrolled), so the box holds
  an icon, not the line.
- **The r52 logo check waits for what it reads.** It read no verdict once under load after a fixed 17 s wait. The Mac
  harness (test_webkit.swift waitFor) and the WebKitGTK harness (job "until") now poll Noir's own world until the engine
  is idle and the logo link carries its verdict (up to 45 s more), so a slow Mac waits longer instead of failing.
- **Measure (reading pace).** r62 loses 1 of 981 originally readable lines on the 12 tuned pages (r61: 1) and 14 of
  4,979 on the 53 others (r61: 21 of 4,892; The Verge now runs and loses none), no site worse than r61; light boxes
  unchanged. Gates r33-r62 pass on WebKitGTK normally and the Mac way (late files, noisy screen grabs); the 14 saved test
  pages match r61.

## [2026.3.2-r61] - 2027-01-01
What the cloud could still settle before the next Mac and Safari round. fixtures/gates/r61.html fails 2 of 8 checks on
r60 and passes 8 of 8 on r61.
- **Light panels no element owns.** A box whose ::before or ::after paints a light panel (a raster, a gradient, a colour)
  glared on the dark page; the page model walks elements, not pseudo layers. The final check now also takes one coarse
  read of the viewport, finds flat light regions large enough to read as a box, and at each one's centre darkens the
  pseudo layer that paints it (data-noir-scrim="pb"/"pa", filter like a backdrop). Pictures keep their own rules, a busy
  region (a photo) is never taken, and copy the screen had fixed on that ground is read again.
- **Backgrounds clipped to text are ink.** A box with background-clip: text paints its gradient inside its glyphs only;
  layerOf() took the gradient's average as the ground of everything in the box. Shopify's white headline was darkened to
  near-black on black below the fold. Such a background is no ground now (colour, gradient or picture).
- **Measure.** The 65-page measure scrolls at a reading pace (one screen a second; the old 0.14 s passed content Noir
  plans when it comes near, so below-the-fold verdicts were judged unplanned), and copy behind a page's own open-dialog
  dimmer is counted apart. At that pace: r61 loses 1 of 981 originally readable lines on the 12 tuned pages and 21 of
  4,892 on the 52 others (r60: 22); 8 more lines sit behind the pages' own dimmers. Light boxes unchanged (the ones left
  are saved-page artefacts: an icon blown up by a missing stylesheet, a gradient over a missing picture).
- **Pictures in the measure: not possible here.** The saved pages' picture files come from the sites' own servers, and
  this session's network refuses them; nothing was fetched another way. Picture verdicts are checked on the Mac's
  logged reads (tools/replay_reads.js) instead.

## [2026.3.2-r60] - 2027-01-01
The r59 Mac run (every page r33-r58 passed) and Gemini's r59 Safari run, read for their shared causes instead of per site.
The new test page fixtures/gates/r60.html fails 3 of 6 checks on r59 and passes 6 of 6 on r60.
### The causes, and what changed for each
- **Several parts set one colour; the last writer won.** The text floor, the media model, the halo and the screen check each
  proposed a colour for the same copy from their own evidence. A fix the screen had shown to be needed was undone by the
  next rule pass: Student Aid's label read 5.9:1 on load after load and was never brought to the floor; Stripe's card copy
  read 1.2:1 on white again and again (both in the r59 log). Now queueFg() is the colour's one owner: what the screen
  showed outranks every rule while the ground it read is unchanged. A rule's colour is taken only when it also reads on
  that ground; a changed ground (new picture, new verdict, new background) drops the screen's word and the copy is read
  again. On the r60 page the owner held the screen's fix against 6 rule writes that would have undone it.
- **Nothing checked the final screen.** The page model judges copy against the ground it thinks is behind it (the
  element's own backgrounds and ancestors). Grounds it cannot see (a panel painted by a card's ::before, a raster it did
  not read) left light copy on light panels. The final check: once the engine is idle, every line of copy on screen is
  read off the screen, once per place it is scrolled to. Where the screen's ground agrees with the model's, the model's
  colour stands (an author's muted caption stays muted); where it differs, the copy is brought to the floor on the ground
  the screen shows and the owner keeps that fix. Copy under something that paints over it (a dialog's dimmer) is left as
  drawn; a transparent link stretched over a card is not a cover.
- **Picture thresholds were checked only on pictures drawn for test pages.** The live Target skyline and Nike lettering
  missed rules that fire on the test pictures, and the log held no read statistics to say why. The picture verdict is now
  decidePicture(kind, read, facts, pixels): a pure function of the screen read and the page's facts (size, product
  context, logo name, control) gathered once by pictureFacts(). Every screen read is logged whole ("img-read": the pixels
  the classifier saw, the grounds it was given, the facts, both verdicts), and tools/replay_reads.js replays a Mac log's
  reads through this build's classifier and decision. Logs stay on the device and in /tmp here; none is committed.
- **Measurement.** Every build is measured on all 65 saved pages: lines readable on the original page that are not
  readable with Noir (tuned and untuned sites apart), and light boxes left on the dark page (tools/paired.py,
  tools/glare.py in the site corpus). r59: 28 of 5,790 lines (3 of 929 on the 12 tuned pages, 25 of 4,861 on the 52
  others), nearly all copy behind a page's own pop-up dimmer in the saved pages.
### Tests
- fixtures/gates/r60.html + probe-r60.js; Swift runR60Gates (6 gates); JSC Suite r60 (I1-I4); GTK r60 gates.

## [2026.3.2-r59] - 2026-12-31
The r58 Mac run (one gate failed on the Mac only: r48's card photo inverted) and Gemini's r58 Safari run. The new test
page fixtures/gates/r59.html fails 5 of 7 checks on r58 and passes 7 of 7 on r59.
### Why the Mac inverted r48's card photo and the cloud did not
- A picture's screen read masks what the page lays over it. r56-r58 found that copy with a coarse 8 x 4 grid of hit
  tests and with copy that FOLLOWS the picture in the markup. r48's card title is written before its background picture
  and raised over it by z-index, and sits between the grid's rows, so its glyphs stayed in the read. On the Mac they
  carried dark pixels (glyph edges, the halo), the light photo read as flat line art with dark lines, and r58's
  flatLineArt rule inverted it; r57 (no such rule) dimmed it, r55 (area-averaged reads) read it another way: three
  verdicts from one unmasked title. Now every line of copy in the picture's container that paints over it is masked,
  whatever its place in the markup (a hit test leaves out copy under the picture), each mask reaches as far as its box
  paints (text shadows, halos, strokes, box shadows), and the hit grid follows the picture's size. The cloud reproduces
  the Mac's verdict by giving the title an outline (r59 page): r58 inverts the photo, r59 dims it.
- r53's cross-origin wordmark (outline on one Mac run, invert on the next): a picture waiting for its decode was read
  only when the decode promise settled; one that never settled stayed a guess. A wait now ends after 1.5 s and the
  picture is read as it shows.
### Gemini's r58 findings
- Nike band under the menu (white): its read unmixed as see-through glass, so it was outlined, never dimmed. A JPEG
  cannot be see-through: such a read is taken again, then taken as opaque; reads switch transitions off on the box (a
  transition animated the read's grounds between grabs). Not reproduced in the cloud; the guard is unit-tested.
- Nike "NIKE TRAINING" (hollow letters, swoosh patch): lettering in a see-through strip (many marks, most of the strip
  clear, lost achromatic ink, not one object) is inverted, never outlined.
- Target footer skyline (white box): an opaque picture on its own white ground, larger than a mark, on a light page and
  not a product, is darkened like a backdrop (inverted when its ink is lost achromatic ink, as in a chart). Photos are
  never inverted by this rule.
- Target "Deals: now just a text away" (hollow letters on a cream box): the halo skipped the screen check. When the
  screen shows the copy on one light ground, the colour that reads there is used, without the halo. A copy read also
  waits while the picture under it eases its filter or opacity, and the picture's shown filter is part of the read's
  signature (copy read mid-darkening was given dark ink that then sat on the darkened banner).
- CVS footer right column (near-black copy): a footer of ~70 lines over its background picture filled the 40-line copy
  read queue; the lines past it were only queued again after another scroll. The queue holds 240, and once it is empty
  every line on screen that was never read is queued.
- Student Aid "Get Repayment Tips" (dim blue, 5.9:1): large copy was held at 5.5:1 while body copy got 7:1. The crisp
  floor is 7:1 at every size (planText, the repair sweep and screen fixes).
- Stripe "Register now": 7.1:1 on its button in Gemini's own log; left as is.

## [2026.3.2-r58] - 2026-12-31
The r57 Mac run (two gates that passed in the cloud failed on the Mac) and Gemini's r57 Safari run. Each cause was
reproduced in the cloud before it was fixed; the new test page fixtures/gates/r58.html passes 1 of 6 checks on r57 and
6 of 6 on r58, in the cloud's normal mode and in its new Mac-like mode.
### Why the cloud passed what the Mac failed, and what changed so it no longer can
- r57 "a picture passed over once is read when it comes on screen" read none/none on the Mac: test_webkit.swift ran the
  r57 probe in the page's world, where window.__noirEnhance does not exist; the WebKitGTK harness always runs probes in
  Noir's world. The r55-r58 probes now run in Noir's world, and verify_all.py fails any probe that asks Noir but is
  called elsewhere.
- r40 dark copy on light unreadable art (1.17:1): the Mac's noir-ext:// files arrive late. A picture was read before it
  painted (the read saw the empty tile and inverted the hero), and the copy over it was judged on that empty tile. Now a
  picture is read only once its file has loaded and decoded, a line of copy is read only once the pictures under it have
  painted (their state is part of the read's signature), and the copy is brought to the crisp target. The cloud's
  third-party server can now delay its files (XO_DELAY) and its screen grabs can carry noise (NOIR_SCR_NOISE);
  macgates.sh MACLIKE=1 runs every gate that way.
### Gemini's r57 findings
- Nike, white band and hollow "NIKE TRAINING" letters: a native screen grab is colour-managed and dithered, so an opaque
  white band unmixed as glass (outlined, left white) and dark lettering's edges as shaded art (outlined, hollow). The
  unmix now measures the capture's own noise from a third grab over the first ground, averages the two grabs, smooths
  each grab within that noise, treats channel moves inside it as opaque or clear and chroma inside it as grey. The third
  grab also drops a read when the scene changed mid-read (a fade, a slide), and reads again. A light see-through band
  with no ink is now dimmed as a wash.
- Stripe, Squarespace and WIX tiles (also Jotform and Webflow): their SVGs write fill="white" and fill="black". Noir's
  colour parser did not know CSS colour words, so the plate-and-ink rule never saw the pair. All CSS colour words parse.
- Etsy, App Store and Google Play badges as white boxes: a CSS picture passed over off screen was guessed inverted (an
  unreadable picture was assumed to be dark ink) and CSS pictures were never read again. A passed-over CSS picture is now
  read when it scrolls in, and an unread one is guessed inverted only at icon size (48 px or less).
- Target, footer skyline as a white box: flat line art on its own white ground (even light ring, light main tone, a small
  share of crisp dark ink, few mid-tones) is now inverted, any width. Photos and shaded pictures on white are not.
- CVS, right footer column: late-hydrating web components open their shadow roots after Noir has walked the host, and
  the content world never sees the page's attachShadow calls. The page-world bridge now announces each open root and
  Noir styles and walks it. Not reproduced in the cloud (the saved CVS page does not hydrate); see "Not reproduced".
- Exported log: page addresses kept their whole path, and a sign-in page carried a session token in it. Path segments
  that look like tokens, ids or addresses are now replaced by an ellipsis, on the page side, in the background, and for
  entries an older build already stored.
### Found while running every check the Mac's way
- A screen read's temporary grounds were taken by Core for the page's own inline colours: Core kept a black copy of
  them after the read, so a CSS-picture icon was judged a black box and its verdict never came (r57's CVS-style icon in
  the Mac-like run; likely why CVS's footer icons were logged as inverted yet showed white). While its grounds are on, a
  box now carries Noir's inert "keep" tag, which Core skips, and no planning pass runs during a read.
- A CSS picture whose file was found closed only when sampled (not by its address) was guessed and never read (r52's
  footer logo). It is now read from the screen like any closed file, and a screen read of a CSS picture decides
  whichever way the file was found closed.
- A late picture deferred until it painted lost its "guess" mark, so the guess's own treatment then barred its read
  (r40's hero over a late file). It keeps the mark and is read whatever its guess shows.
- Pictures and copy now take turns in the read queue, a copy read finds its ground in the densest colour neighbourhood
  (a noisy grab spread one ground across neighbouring bins and no ground was found), and a read that found no ground is
  taken again.
- A screen read that showed nothing at all (a late CSS picture read before the page painted it) is taken again, up to
  three times, before a blank read is believed (r56's CSS store badges in the Mac-like run).
### Not reproduced
- CVS, right footer column ("How are we doing?", "CVS on the Go"): the saved CVS page does not hydrate its web
  components. The late-shadow-root fix above covers the likely cause; Gemini's next run checks it.
- Student Aid, "Get Repayment Tips": the saved page does not render the hero; Gemini's log recorded that label at 5.9:1
  on black. Gemini's next run checks it.
### Checks
- JSC: 51 suites (new Suite 51, G1-G9). verify_cloud sections 1-3a, including the new probe-world check.
- WebKitGTK: every gate page r33-r58 passes in the normal run and in the Mac-like run (late files, noisy grabs).
- The 14 fixture pages look the same as r55's; the 65 saved sites: none worse than r57 (Netflix one line better; Google's
  search page is a known load flake in the batch run and matches r57 on its own).
- test_webkit.swift: runR58Gates added; parses with the same 403 tree-sitter baseline.

## [2026.3.2-r57] - 2026-12-31
Three findings from Gemini's r55 Safari run that r56 did not close, reproduced on a new test page (fixtures/gates/r57.html)
before fixing: 1 of its 5 checks passes on r56, 5 of 5 on r57.
### Causes and fixes
- Target, the light square behind "Store Events": Target draws its round category pictures with the picture's own 50%
  corner radius. Noir's studio tile set a 10 px radius on the picture, so a round picture became a light square. Tiles
  and mats no longer set any radius (enhance and Stage 0). The picture was also never read: it was last in a row that
  scrolls sideways, so the first read passed it over, it got a guessed tile, and r56 never read a picture under a tile.
  A verdict given without a read is now a guess that is read when the picture comes on screen, sideways included.
- CVS, white squares beside "Privacy policy" and similar links: a 16 px external-link icon drawn on its own white square.
  As an image it was already inverted. As a CSS picture it missed the light-box test (its strokes cover about 45% of the
  box; the test wanted 55% light); the test now asks that light is the box's main tone. Drawn inline, Core treats a
  shape under 32 px as ink, so the white square and its dark arrow both stayed light. A CSS picture's read also now
  waits for its file to arrive.
- Stripe, dark logos on dark-grey tiles (WIX, Squarespace and the like): the logos are inline SVGs on a white rounded
  plate. Noir's track rule darkened the plate and left the black wordmark black. Any inline SVG drawn on its own plate
  now keeps a readable pair: where the author's plate and ink read (3:1) and the shown pair does not, a neutral plate
  takes the dark theme's polarity and the lost ink takes its author colour with the lightness flipped (black to white,
  navy to light blue). A brand-coloured plate gets the author's whole pairing back.
- Stripe's "Register now" button: in our engines its label reads at 7:1 (light purple on the darkened pill). A read of
  the ground under a label is now dropped when the boxes under the label change colour after it, and is not taken while
  a colour transition is running (the button eases its background over 0.3 s), so a stale read cannot pick dark copy.

---

## [2026.3.2-r56] - 2026-12-31
From the r55 Mac run (build, signing, the native screen code and all 48 suites passed; four WebKit gates failed only on
the Mac: r48 hero and card, r54 logo strip, r55 white band) and Gemini's r55 Safari run (12,889 log entries,
screenshots in noir-test-r55 on the Desktop). Screen reading ran in Safari, but Reddit, Nike, Zillow, Etsy, USPS and
CVS were still wrong.
### Causes and fixes
- The Mac's screen crop averaged pixels (CoreGraphics' medium interpolation): thin dark lettering on white became a grey
  smear, so a white band read as a shaded object. All four Mac-only gate failures came from this, and so did Nike's
  white band and its outlined "NIKE TRAINING" lettering. The App Extension's library now draws each crop 1:1 and takes
  one screenshot pixel per block pixel; the Web Extension and both test harnesses sample the same way. verify_all checks
  it on the Mac: 1-pixel black and white stripes must come back black and white.
- A read counted whatever the page lays over a picture (its copy, a graphic) as the picture's own pixels. Those boxes
  are now found with a grid of hit tests and the copy's text boxes, and filled from the picture around them, so a read
  gives the same evidence as a readable file. A picture judged from a read is judged again by the media scan.
- Pictures the page keeps out of hit testing (pointer-events: none under a stretched link) were never read: they are
  hit-tested as themselves for the read. Why a read was passed over is logged (img-scr-pass).
- Zillow's white store badges sat on a footer whose author colour the record holds as black, so the "page did not change"
  shortcut showed them as drawn. A light box with crisp dark ink that glares on the dark ground shown under it is now
  judged as art drawn for a light page, which inverts it (a dark badge stays as drawn).
- Etsy's badges are CSS background pictures, which were never read. CSS picture boxes are now read from the screen too,
  and judged on those pixels.
- CVS's footer copy lies over a large CSS background picture, where Noir left the colour to Core; Core never read the
  component's stylesheet, so the copy stayed near-black on black. Copy over a CSS background picture is now checked
  against the screen's ground like copy over an <img>.
- USPS's banner heading was lifted only to the bare 3:1 floor. Screen fixes on a dark ground now reach the crisp floor
  (7:1, 5.5:1 for large text).
- Reddit's doubled "Search Reddit": the page hides its input's placeholder (color: transparent) and draws its own centred
  words; Noir's light text fill for fields was inherited by the placeholder and painted it anyway. A placeholder's fill
  now follows its own colour, and the page's own words are found across shadow trees and anywhere on the field's bar.
### Checks
- New gates r56 (6), all failing on r55 and passing on r56; the r48 hero gate accepts "wash" as well as "backdrop"
  (both dim a decorative picture; a read sees it as the readable path does). JSC Suite 49.

## [2026.3.2-r55] - 2026-12-29
From the r54 Mac run (every suite and every gate from r33 to r54 passed) and Gemini's r54 Safari run (log of 9212
entries, screenshots in noir-test-r54 on the Desktop). Etsy's "Save big" photo is fixed (r54). Reddit, Nike, Zillow,
USPS and CVS were still wrong. The log shows one cause behind most of them: Noir judged pictures and copy it could not
see. Safari's macOS App Extension cannot read the pixels of pictures from other hosts, so those verdicts came from
markup; Zillow's badges turned out to be white art (the store-badge rule assumed black), and Nike's bands and Zillow's
wordmark had nothing in the markup to go by.
### New: screen pixels
- Noir asks its own app for what is on screen. The Safari App Extension takes a screenshot of the visible part of the
  page (SFSafariPage), crops the boxes the page asked for and sends back small RGBA blocks to that page only; the Web
  Extension does the same with tabs.captureVisibleTab of its own active tab. Nothing is fetched, stored or sent anywhere.
- Pictures whose pixels cannot be read are read from the screen once they are on screen and still shown as drawn: twice,
  over black and then dark grey set under the picture for a frame, which gives every pixel's colour and transparency.
  They are then judged exactly like readable pictures, and the store-badge and "page did not change" shortcuts step aside.
- Copy over pictures is checked against the ground the screen shows around its glyphs (a panel drawn by a pseudo
  element, a see-through part of a background picture). Copy that does not read there takes its hue at a lightness that
  does. Copy the author drew in its own ground's colour is never read or changed.
### Fixed
- **Reddit's doubled "Search Reddit".** A second placeholder that repeats its field's placeholder word for word stays
  hidden wherever the field's box lies, and a light-DOM container around a component is no longer taken for a painter.
  When copy drawn in its ground's colour is not kept hidden, the log now says which check stopped it ("hide-skip").
- **Nike's white bands and the black lettering on transparent art, Zillow's wordmark and white store badges**: judged
  from screen pixels (offline, the same pictures served so the page cannot read them: all four fail on r54, pass on r55).
### Not reproduced offline
- **USPS's banner heading and CVS's footer copy.** The offline pages built from the log did not show the failure, so the
  screen check of copy is the fix in place; the next run's "copy-screen" log entries show what it measured on those sites.
### Diagnostics
- "img-screen" (a picture read from the screen), "copy-screen" (the ground measured around copy and the contrast),
  "hide-skip" (why copy drawn in its ground's colour was shown).
### Tests
- Gates r55 (5) on Mac and WebKitGTK; both harnesses answer the screen request with their web view's own snapshot.
  JSC Suite 48. verify_all.py runs the native crop on a test picture.

---

## [2026.3.2-r54] - 2026-12-29
From the r53 Mac run (every suite and every gate from r33 to r53 passed) and Gemini's r53 Safari run (log of 6637
entries, screenshots in noir-test-r53 on the Desktop). Zillow's hero photo is fixed (r53). Four r53 fixes worked on
their offline pages but not on the live sites; the log and the live markup show why, and each live case is rebuilt.
### Why r53 missed
- Safari's macOS App Extension cannot read the pixels of most pictures served from other hosts (Nike, Zillow and Etsy
  serve theirs from CDNs). r53's Nike strip rule and Zillow wordmark rule read pixels, so they never ran live. Those
  pictures are judged from their markup instead, and the log now says which path decided every picture.
- Reddit's search field sits inside a component nested in the search box's own shadow root, one level deeper than r53
  looked, so the proof that the copy sits in a text field failed.
- Etsy's photo is a flex item. z-index works there without positioning, and r53 only looked at positioned boxes.
### Fixed
- **Reddit's doubled "Search Reddit".** Fields inside nested shadow roots now count. Offline (field one shadow root
  deeper, as on Reddit): 15.3:1 to 1.0:1.
- **Etsy's "Save big" photo.** Flex and grid items with a negative z-index are buried content too. Offline: black to
  the photo.
- **Nike's logo bands ("Jordan Logo", "ACG Logo").** A picture whose pixels cannot be read but whose markup says it is a
  logo, laid as a wide strip on a light page, is inverted: the white field goes dark and the mark goes light.
- **Zillow's white App Store and Google Play badges.** They took their row's inverted verdict (a readable icon beside
  them). App store badges are now shown as drawn and never take their row's verdict. Offline, the same row: white boxes
  to dark badges.
### Still open
- **Nike's plain white bands** (alt "Nike. Just Do It", no logo in the markup): their pixels cannot be read and nothing
  in the page says they are blank white rather than a photo, so they are left as drawn rather than risk darkening real
  photos.
- **Zillow's wordmark.** No verdict was logged for it in the r53 run. The new picture log records the path for every
  picture, so the next run shows where it stops.
### Diagnostics
- "img-why" entries: the verdict, the path (store badge, no flipped ground, a picture beside it, readable pixels or
  not, and the rule that decided), the alt text (first 40 characters) and the size, for every picture.
### Tests
- Gates r54 (4) on Mac and WebKitGTK; JSC Suite 47.

---

## [2026.3.2-r53] - 2026-12-29
From the r52 Mac run (every suite and every gate from r33 to r52 passed) and Gemini's r52 Safari run (log of 5322
entries, screenshots in noir-test-r52 on the Desktop). Each finding was rebuilt offline from the log and the screenshots,
traced to a general cause and fixed for every page that has it.
### Fixed
- **Reddit's second "Search Reddit" (still doubled in r52).** The placeholder lives inside a shadow root, and the page's
  hit test stops at the shadow host, so r52's proof never saw the search field. Hit tests now run in the copy's own
  tree. Offline (the bar inside a shadow root): 15.3:1 to 1.0:1.
- **Etsy's "Save big" card on plain black.** Its photo is stacked behind the card (z-index below 0). On the author's
  page it shows through the bare containers and the page canvas; Core paints both the html and the body, so the body's
  colour became a box drawn above the photo. Containers the author left bare (the body included) between such content
  and its stacking root are now see-through; a container the author painted keeps its colour.
- **Nike's white bands.** Wide flat light fields (banner strips, spacers: one even light colour round the edge, small
  flat ink) are page furniture drawn for a white page: inverted when their ink is lost (the black Jumpman goes light on
  a dark band), dimmed as a wash when blank. Shaded art and product pictures are untouched.
- **Zillow's wordmark.** Near-black lettering beside a dark-blue house got at most a 1px outline and read as black on
  black. A wordmark whose lost ink is dark lettering, with up to half its ink in a colour that still reads (r51 allowed a
  third), or whose ink is all lost, is now inverted with its hue kept: the house stays blue, the lettering turns light.
  Built with the exact colours on Gemini's screenshot: 14.2:1. A mark whose vivid colours are most of its ink (a red and
  blue block beside a word) keeps its exact colours and the outline.
### Not fixed here
- **Zillow's hero photo and footer badges.** Zillow's image server is blocked from the cloud, so I could not read the
  badge files or the hero's markup. The hero photo may be the same stacked-behind case as Etsy's (now fixed); the
  badges did not turn white in any offline rebuild I made (black, knocked-out and padded badges all stay dark).
### Tests
- Gates r53 (5) on Mac and WebKitGTK. JSC Suite 46. The r40 two-colour mark gate (a Zillow-style mark) now accepts the
  inverted mark as well as an outline; it still requires no tile and readable ink (now 14.2:1).

---

## [2026.3.2-r52] - 2026-12-29
From the r51 Mac run (every suite and every gate from r33 to r51 passed) and Gemini's r51 Safari run (log of 3675
entries, screenshots in noir-test-r51 on the Desktop). Each finding was checked against the screenshots and the log, not
against Gemini's marks, traced to a general cause, rebuilt offline and fixed for every page that has it.
### Fixed
- **Copy the author hides by drawing it in its own ground's colour (Reddit's second "Search Reddit").** Core maps text
  and backgrounds on separate curves, so a placeholder drawn in the bar's own colour came out readable and doubled the
  visible one. Hiding copy can lose words, so it now needs proof: both author colours stated and under 1.1:1 apart, no
  stroke, shadow or other painter (a sibling picture, on or off screen) drawing it, the ground seen painting under it
  on screen with no picture of its own, and the copy drawn inside a text field's own box (the placeholder pattern).
  Offline: 15.3:1 to 1.0:1. Inferred from the log; Reddit itself cannot be loaded from the cloud. A first, looser version
  hid real headings on 13 saved sites (Chase, Zillow, Target, Nike, USPS and others); the sweep caught it before release
  and every one is back to its r51 result.
- **Titles over photos greyed by the r51 repair pass (Etsy interest cards).** The pass measured copy over a sibling
  picture against the black page and forced it to grey. Copy the picture model decided is judged again once and never
  forced; copy over a sibling picture goes back to the picture model. Offline: 2.55:1 to 10.8:1.
- **Black store badges turned into white boxes (Etsy footer).** Art that carries its own opaque ground with readable
  lettering is no longer inverted.
- **A logo link whose picture is its content laid on black as a texture (USPS footer).** A small box with hidden words and
  no picture element inside is judged as a glyph (inverted when its pixels cannot be read). Offline: 1.0:1 to 12.7:1.
### Checked, no change needed
- **Student Aid logo (Gemini: PROBLEM).** Measured on Gemini's own screenshot: "Federal" is now light grey at 8.6:1 (it
  was 3.7:1 in r50). r51 already fixed it; the mark was wrong.
- **Stripe "Register now".** Light purple on a dark button reads at about 7:1; the saved Stripe page gives the same colour.
### Tests
- Gates r52 (5) on Mac and WebKitGTK, including outlined copy, copy over a picture below the fold and a white hero
  heading beside a search field staying visible.
  JSC Suite 45.

---

## [2026.3.2-r51] - 2026-12-29
From the r50 Mac run (every suite and every gate from r33 to r50 passed) and Gemini's r50 Safari run (log of 1395
entries, screenshots in noir-test-r50 on the Desktop). Each finding was checked against the screenshots and the log, not
against Gemini's OK or PROBLEM marks, traced to a general cause, rebuilt offline and fixed for every page that has it.
### Fixed
- **Copy and boxes a page restyles after load (USPS tracking).** Core did not translate a stylesheet Safari loaded late,
  so navy headings and links stayed navy on black (1.79:1) and the accordion bars stayed white. A repair sweep now reads
  what is actually painted once the page settles (after load, when scrolling stops, and every 15 s): light boxes are
  planned again and copy under 3:1 on its box is judged again, and forced to a readable colour if it still fails. A
  stylesheet link added late restyles the page once it has loaded. Offline copy: 1.79 to 5.54, boxes white to dark.
- **A search form whose author !important background outranks Noir (Reddit).** The bar lost its grey step and its inner
  box was made see-through, showing a hidden second "Search Reddit" under it. Marks over the author's own inline
  !important are now checked and become a shade when lost; a box that follows its lifted parent keeps covering what lies
  under it; a changed surface re-judges what sits on it.
- **Prices on a cream pill over a photo (Etsy).** The pill was painted and darkened after its price had been judged over
  the photo, and the picture model then declined the copy (a surface lies between) without handing it to anyone, so the
  old near-black colour stayed (1.17:1 offline). Copy the picture model hands back is now judged by the text floor, from
  every caller; the sweep re-judges picture-model copy; the final check counts page and Core grounds that cover the
  picture. Offline: 13.4:1.
- **Grey wordmark drawn for white (Student Aid).** The grey lettering and the small "An Office of..." line showed 3.7 and
  3:1 on black and were left as drawn. Achromatic ink below AA where the author had AA now counts as lost (judged by the
  ink's own colour, not its blend at the sampler's size), and a two-tone wordmark whose lost ink is all grey is inverted
  like flat ink, keeping its brand colour's hue. Offline: 3.6 to 7.3, green kept.
- **A closed component's !important host (r50 gate, regressed during r51 work).** The sweep read the host's computed
  background (light) instead of Noir's shade over it and forced dark copy; Noir's own surface colour is now the ground.
### Tests
- New gate page fixtures/gates/r51.html (5 gates) on the Mac harness and WebKitGTK; JSC Suite 44 (A1-A7).
- Cloud: every Mac gate r33 to r51 the Mac's way, the 14 fixtures and the 65-site corpus compared with r50.

## [2026.3.2-r50] - 2026-12-28
From the r49 Mac run (every check passed except two r35b wave-copy checks: 1.34 and 2.67, down from 15.55 and 9.96)
and Gemini's r49 Safari run (log of 613 entries, screenshots in noir-test-r49 on the Desktop).
### Changed in how the work is done
- **The cloud now runs every Mac gate the way the Mac runs it.** r49's regression was missed because the cloud gate
  script never ran r35, r35b or r44, and waited 7 s after load where the Mac harness waits 0.6 to 6 s. The new cloud
  runner takes each gate's own wait and viewport from `test_webkit.swift` and runs all of them on every build. On r49 it
  shows the same two failures as the Mac (1.32 and 2.66).
- **One final judgment per line of copy.** Before fixing more cases, every path that picks a text colour or a surface
  colour was mapped (the text floor, copy over pictures, pill grounds, shapes and labels, glyphs, clipped text; surfaces,
  inks, scrims, picture treatments and backdrops). Five kinds of contradiction were found, and each now has one place
  that has the last word:
  1. a ground that changes after its copy was judged (re-judged when it flips);
  2. a re-judgment that ignored a ground Noir itself painted (the r35b bug: fixed by the final check below);
  3. a picture judged as drawn rather than as shown (r49);
  4. the text floor scored only on Core's colour where Noir had lifted the surface;
  5. copy judged without the negatives (invert filters) above it, Noir's own included.
- Gemini's report is no longer taken as the result: the screenshots and the log were read here, and two of its "fixed"
  items (Etsy's "Get inspired" pill, Reddit's doubled label) were not.
### Fixed
- **Copy over a picture after a re-judgment** (`noirGroundBand()`, last step of `planTextOverMedia()`): r49 re-judged copy
  when a picture became a texture. The re-judgment ignored Noir's own pill ground already under the copy and put the
  author's navy on it (stripe.com-style wave, r35b). The final check composes every ground Noir painted between the copy
  and the picture and keeps the verdict only if it reads there; otherwise the current colour or an adapted one is used.
- **Copy on a surface Noir lifted** (`planText()`): the contrast floor now holds on Noir's lifted colour as well as on Core's.
- **Faint tinted controls** (`tintControl()`): a button drawn as a 5% tint of its page (Etsy's "Get inspired") keeps that
  alpha under Core, which on a black page is no shape at all. It now gets the same 1.2:1 step as other controls.
- **Pages that take Noir's marks off** (`onOwnAttrs()`): Etsy's button component reset its attributes on re-render, so
  the lift and its colour went (log: bg-lost, attribute and variable gone). Noir's own attributes are watched for that
  case only and written back, up to 6 times per element. A background transition no longer fakes a lost write either:
  it is finished before the inline test reads the colour back.
- **Backgrounds no declaration can win** (`shade` surface): a component's own `!important` (a closed shadow root styling
  its host or its slotted children) beats every page rule, inline `!important` included (Reddit's search bar: black).
  Where that happens, Noir paints the same colour as an inset box-shadow, a property those rules do not set.
- **Reddit's "Search Reddit" shown twice** (`planPlaceholder()`): Noir's placeholder floor made visible a placeholder the
  page hides on purpose because it draws the same words itself over the field. Such fields keep the author's rule.
- **Copy on a small picture** (`pictureUnderCopy()`): a badge link sized in pixels to cover its words (an app-store badge
  with text on it) was not seen as a picture under copy, so nothing judged its copy (1.07:1). The copy is now paired with
  the picture as shown: the author's colour when Core leaves the picture as drawn, Core's when Core shows its negative.
- **Copy under Noir's own negative** (`invertedAncestor(el, true)`): copy inside an element whose picture Noir inverts as a
  whole flips with it, so it keeps the author's pairing. The copy audit also reads colours through those negatives (the
  app-store badges were reported as dark copy when they render light on the flipped badge).
### Tests
- r50 gates (5) on the Mac and in the cloud; JSC Suite 43 (Z1 to Z6). Default Mac gate list ends with r50.

## [2026.3.2-r49] - 2026-12-28
From Gemini's r48 Safari run (6 pages, Capture on; screenshots and a 783-entry log in noir-test-r48 on the Desktop).
r48 installed and passed every check on the Mac. Fixed in Safari: USPS "Create New Account", Wordle's gear, stripe.com's
wave (dimmed behind its nav and headline). The log's new records (bg-lost, backdrop) named the causes of the rest.
### Fixed
- **Copy over a picture Noir darkened** (`mediaSample()`): the copy-over-picture rule judged the picture as drawn, not as
  shown. Student Aid's band (r48 made it a dark texture) kept its heading, paragraph and links in the author's near-black
  (new in r48), and stripe.com's "Resources" kept the author's navy over the dimmed wave. A texture's pixels are now
  taken times its dark surface colour, a canvas's luminance grid is dimmed by its backdrop verdict and its wrappers'
  filters, and a picture turned into a texture has its copy judged again.
- **Pictures in a fixed layer** (`inFixedLayer()` in `paintedBackdrop()`): Student Aid's chat button was inverted, then
  turned back into a white slab once the teal hero scrolled under the fixed widget and a hover re-planned it. The page
  passing under a fixed layer is no longer taken for its backdrop.
- **Rules that outrank Noir's surface colour** (Reddit's search bar: written dark grey, shown black, log `bg-lost` with
  Noir's sheet present):
  - An element slotted into a component is styled by the component's `::slotted()` rules, and for `!important` the
    component's context wins over the page's whatever the specificity, even over an inline `!important`. Noir's
    attributes are now honoured from inside every component it styles (`slottedRules()`, in the floor layer too), and
    the component a slotted element is shown in gets Noir's sheet on the write.
  - In a shadow root, Noir's floor layer is now declared first (`style.noir-layer-order`), as noir-prepaint does in the
    document, so a component's own layered `!important` no longer outranks it.
  - A surface write that still does not paint goes in once as an inline `!important` declaration (`escalateBg()`),
    only where the author's inline style sets no background; it follows the surface's value and is removed with it and
    at teardown. `bg-lost` now records whether Noir's rule matches, its variable, transitions, animations, the inline
    style and what the inline test showed.
### Added
- **Copy audit** (`auditCopy()`, diagnostics only): every visible line of copy in the window, not only the 7x5 grid: copy
  under 3:1 on its opaque ground, dark copy over a picture or canvas on the dark page, and a control whose light author
  fill became the page (`flat-control`) or whose outline vanished (`lost-outline`). For Etsy's "Get inspired", which
  r48's log did not reach.
- `fixtures/gates/r49.html`, `probe-r49.js`; `runR49Gates()` (4 gates; `mac_update.sh` runs r49). WebKitGTK: r48 build
  0/4, r49 4/4. JSC Suite 42 (Y1-Y6).
### Still open
- Etsy "Get inspired": no Noir record in the r48 log; the copy audit reports it in the next run.

---

## [2026.3.2-r48] - 2026-12-28
From Gemini's r47 Safari run (6 pages, Capture on; report, screenshots and a 2,803-entry log in noir-test-r47 on the
Desktop). r47 installed and passed every check on the Mac. Fixed in Safari: USPS "Create New Account" and Wordle's gear.
The four pages still wrong traced to four general causes; each is fixed as a rule, not a site case.
### Fixed
- **Web components past the 40th** (`MAX_SHADOW_ROOTS`, `ensureShadowSheet()`): r20 put Noir's sheet in at most 40 shadow
  roots per page. Component-built pages (Reddit, Etsy) have hundreds, so from root 41 on copy was planned through its
  `<slot>` and surfaces were written with no Noir sheet in their root: nothing showed, and the "cascade not ours" latch
  then dropped the write. This is the likely cause of Reddit's search bar (written dark grey, dropped again, five times in
  the log) and Etsy's "Get inspired" (a colour written on its slot, faint text on screen); the new `bg-lost` record
  names the root and its sheet, so the next run confirms it. The cap is 600 (WebKit parses identical `<style>` text in many roots once), every root Noir
  writes into is given its sheet at the write even past the cap, and a component re-render that removes the sheet gets
  it back.
- **Buttons drawn as pictures** (`isImageInput()`, `planImage()`): `<input type="image">` was never planned (Student Aid's
  "Hi! Need help?" chat pill: a white pill, black outline and lettering, no Noir attribute on it or its parents). It is
  now a picture like `<img>`; its file is sampled through the page's cache like a CSS background picture, and the
  input's own box is cleared under a filter.
- **Flat light controls and marks** (`flatLightArt()`, `treatPicture()` rule 5): a picture that is a control (an image
  input, the only content of a link or button) or a mark, drawn as light flat art with dark ink, is inverted like flat
  ink instead of left a white slab. Products, photos and pictures with copy over them are excluded.
- **Decorative backgrounds** (`judgeBackdrop()`, timg `backdrop`, brightness 0.32 in enhance and Stage-0): stripe.com's
  wave behind its nav and headline, and the "Embed payments" and issuing bento cards' background pictures, were shown as
  drawn (bright slabs; "Pricing" white on the light wave). A picture the markup calls decoration (alt="", aria-hidden,
  role=presentation, a muted looping clip) that lies under copy, or is laid as its card's background layer (taken out of
  the flow, covering the card) under painted content, is darkened
  when it is light (pixels where readable, the bridge's WebGL grid for canvases, else the author's own pairing) and the
  card's copy is judged again over it. Pictures with a verdict of their own and copy on the author's own light ground
  (frosted panels, stacked washes) keep theirs. The verdict written in a slice counts before its flush (`authorGround()`).
- **Light background pictures that fill their box** (`lightFillPicture()`, surface `texture`): Student Aid's light band
  under its hero is one non-repeating picture (r47's texture rule took tiled ones only). A light picture sized to cover
  its box is multiplied into a dark surface like a texture.
### Added
- **Audit diagnostics** (`diagAudit()`, local only, off with Capture): after load, on scroll idle and every 15 s, a grid
  across the window is resolved to the deepest element (through open shadow roots); a light box, a large picture left as
  drawn, or copy under 3:1 is logged with its ancestor chain (tag, classes, computed background, picture, colour, filter,
  opacity, Noir's attributes) and whether Noir's sheet is in its shadow root. Also logged: why a surface write was dropped
  (`bg-lost`), a page policy refusing inline styles (`csp-style`), a sheet a component removed or the page refused. The
  next Safari run no longer needs Web Inspector (Gemini cannot use it).
- `fixtures/gates/r48.html`, `probe-r48.js`, `assets/r48/`; `runR48Gates()` (5 gates; `mac_update.sh` runs r48).
  WebKitGTK: r47 build 0/5, r48 5/5. JSC Suite 41 (X1-X6).
### Changed gates
- r36 (wave copy), r40 (dark copy on light art) and r41 (hero-wide art): decorative art under copy is now shown dimmed with
  Core's light copy. The gates still require every line to read (4.5:1); they accept the art dimmed as well as drawn.

---

## [2026.3.2-r47] - 2026-12-28
From Gemini's r46 Safari run (8 pages, Capture on; report and screenshots in noir-test-r46 on the Desktop). r46 installed
and passed every check on the Mac. Clean in Safari: Northwell (home, search, inputs, photo frame) and NIH (wordmark,
topic icons). The rest traced to a few general causes, each fixed as a rule.
### Fixed: where Noir's colours lost the cascade
- **Inline `!important`** (`inlineImportant()`): USPS's "Create New Account" has `background-color: #fff !important;
  color: rgb(0, 75, 135) !important` in its style attribute, which outranks every stylesheet rule. Noir's lift was
  written and never painted. The surface now goes in as a solid image layer over the inline colour ("mark" paints colour
  and a same-colour gradient layer) and the label through `-webkit-text-fill-color` (`data-noir-fg="i"`, descendants
  reset to `currentColor`). Core's record of the framework's dark fill no longer vetoes the lift, the "cascade not ours"
  latch no longer drops it, and a mark's own layer is not read back as the author's gradient.
- **Layered `!important`**: Noir's surface rules are duplicated into the first-declared `@layer noir-floor`, as the
  text floor already was.
- **Negatives** (`invertedAncestor()` in `planSurface()`, `negativeLosesCopy()`): a lift under a `filter: invert()` is
  shown flipped (Wordle's gear: a white square with a black gear). No Noir surface is painted under a negative, and an
  icon control's negative with no picture inside is removed (Core already themes its SVG ink).
- **Hover and focus**: controls are planned again 140 ms after `focusin`/`focusout`/`pointerover`/`pointerout`.
- **Late stylesheets**: a `<link rel=stylesheet>` that loads, or a page `<style>` added, after activation re-plans what
  is near (`restyled()`); a late sheet Core cannot fetch used to stay unplanned until the 15 s audit.
### Fixed: surfaces the r46 rules still skipped
- **Fill-only pills and fields** (`fieldShape()`): Reddit's search pill (#eaedef on a white header) vanished into the
  black header; control-sized rounded boxes and boxes holding a text field keep the 1.2:1 surface tier.
- **Cards with their own picture or smaller media** (`coreMissedSurface()`, `mediaCovers()`): Stripe's "Embed payments"
  (white under a line pattern) and "issuing program" (light grey around its visual) stayed light. A box's own background
  picture no longer stops a missed lift, and media inside stops it only when it covers the box.
- **Light repeating textures** (`textureGround()`, surface `texture`): Student Aid's light chevron band. A repeated
  background tile is multiplied into a dark surface colour (`background-blend-mode: multiply`): the pattern stays, dark
  on dark, whatever its pixels.
- **Dark copy Core never recoloured over a canvas or video** (Stripe's "Resources" and "Pricing" over the wave): the halo
  path lifts it, as for pictures; sticky overlays are hit-tested too.
- **Pixel classifier**: the author composite of a translucent pixel used the already-blended value (anti-aliased ink read
  low against the page it was drawn for); it now uses the pixel's own luminance.
### Added
- `fixtures/gates/r47.html`, `probe-r47.js`, `assets/r47/`; `runR47Gates()` (5 gates; `mac_update.sh` runs r47).
  WebKitGTK: r46 build 1/5, r47 5/5. JSC Suite 40 (W1-W7). `verify_all.py`: a pinned text fill must reset descendants.
### Needs element details from the next Safari run
- Etsy "Get inspired" (inside `clg-button`'s shadow root): not reproduced by constructed or variable-driven shadow
  styles, which Noir handles.
- Student Aid's "Hi! Need help?" pill sits in a chat service's own frame, painted black around a white button.

## [2026.3.2-r46] - 2026-12-27
A first-principles pass over the enhance layer instead of more per-site patches. Every heuristic added since r33 was
reviewed; the special cases were folded into a few general rules, and the r44 Safari run's open items were reasoned
from those rules against a wider corpus (65 saved sites served with their stylesheets on another origin, read through
the background fetch as Safari does, plus a stress run where no cross-site stylesheet can be read).
### Changed (design)
- **One picture rule set (`treatPicture()`)** replaces the r37-r45 chain of picture exceptions: (1) a light ground only
  under copy that needs it or under a presented product; (2) ink that vanished gets an outline; (3) light opaque
  pictures are dimmed; (4) everything else is shown as drawn. Inline SVG and group escalation give an outline, never a
  white tile (only a copy backdrop keeps its plate).
- **One rule for copy over pictures whose pixels are unknown** (`planTextOverMedia()`, `authorGround()`,
  `scrimSolid()`): the author's pairing only where everything under the copy is the author's (opaque art, a restored
  ground, a solid light scrim); elsewhere Core's light colour, with the halo where the picture can be light. Replaces the
  r36/r40/r41/r45 branches (`seeThroughBg`, `seeThroughAsDrawn` removed).
- **Coverage audit (`auditCoverage()`)**: 16 viewport samples on the prune timer, on scroll idle and after activation
  find painted content no observer planned (swapped bodies, late subtrees) and plan it.
### Fixed (styles Core cannot read: script-inserted rules, shadow styles, late or unfetchable sheets, script-set inline styles)
- **A light box inside a surface Noir lifted, in the same author colour** (USPS "Create New Account" on the white
  sign-in card) was skipped and stayed a white slab; it now takes the lifted colour (`coreMissedSurface()`).
- **Light borders Core never read** (`missedLightBorder()`): a card's light edge became a bright line and a photo's white
  ring (white on the white page) a glaring circle (Northwell portraits). The border keeps the author's contrast against
  the dark backdrop, at most 3:1; a white-on-white ring disappears.
- **SVG `<text>` is copy** (`floorSvgText()` in every path): an SVG wordmark from an unread rule stayed dark blue on
  black (NIH). Labels meet the copy floor whatever the shapes' verdict; an SVG drawn only in text is never a picture.
- **Surfaces lifted off the page by a shadow alone** (`elevated()`): a white chat pill with a soft shadow melted into
  the black page (Student Aid). On near-black pages it takes the smallest visible step of lightness.
- **White gradient layers** (`lightSolidLayers()`): a box painted white by its colour and a solid gradient layer kept the
  layer over the lifted colour; the write now clears both.
- **Copy judged before its backdrop turned dark** is judged again when Noir lifts a missed surface (`rejudgeSubtree()`):
  with no readable stylesheet, jobs.northwell.edu's job list stayed dark grey on black.
- **Overlay copy over a picture the DOM searches miss** (`overlayMediaUnder()`): positioned copy asks the renderer what
  lies under it; dark copy Core never recoloured over a picture on a now-dark page takes the theme's light colour
  (`coreMissedCopyOver()`); copy on Noir's pill ground meets the floor (`pillGround()`).
### Added
- `fixtures/gates/r46.html`, `probe-r46.js`, `assets/r46/late.css`; `runR46Gates()` (5 gates; `mac_update.sh` runs
  r46). WebKitGTK: r45 build 1/5, r46 5/5. JSC Suite 39 (V1-V9). `ExtResourceHandler` serves `.css` as `text/css`.
### Results
- Every WebKitGTK gate r33-r46 passes; 25 older fixture pages unchanged; JSC 39/39; cloud verify OK.
- Corpus with readable cross-site sheets: no site worse than r45 (animated Stripe and Shopify mock-ups vary run to run).
- Stress run, no cross-site sheet readable (light share r45 -> r46): Northwell 0.86 -> 0.01, ESPN 0.58 -> 0.01, Best Buy
  0.45 -> 0.01, CVS pharmacy 0.11 -> 0.01, Stripe 0.53 -> 0.17; text legibility equal or better except Apple Vision Pro,
  whose snapshot has dead hero images and scroll-driven layers (unchanged with readable sheets).

## [2026.3.2-r45] - 2026-12-27
From Gemini's r44 targeted Safari run (16 pages, Capture on; report, screenshots and the exported log in noir-test-r44
on the Desktop). r44 installed and passed every check on the Mac. Fixed in Safari by r44: the Google Maps place title and
the text under the photo, NIH's topic icons, Google's Wikipedia icons, Mayo's logo, Student Aid's cards, the
armconverter underline and Reddit's "Following" tab.
### Fixed
- **A page that replaces its `<body>` after load was never planned (`startObservers()`, `activate()`):** the
  tools.usps.com tracking page logged no plan at all (no flip, no picture), and its navy "USPS Tracking" heading,
  accordion titles and wordmark stayed dark on black. The body observer and the regions belonged to the body the page
  loaded with; the results came in as a new body. The observer now follows `document.body` (a root observer notices the
  swap) and the new body is planned from scratch.
- **Dark copy over a see-through CSS background picture (`seeThroughBg()`, `planTextOverMedia()`):** jobs.northwell.edu's
  category labels sit over a map pattern layer behind a translucent column; with no pixels to read, the author's dark
  grey came back (reason `media`) on the black page. As r41 did for pictures, copy drawn dark over a CSS background
  picture whose page is now dark takes Core's light colour (with the halo when no author layer is between).
- **Decorative strips on the grey studio tile (`planImage()`):** cvs.com's confetti band was staged as a light slab. A
  readable cutout three times as wide as tall (or tall), outside product grids, is shown as drawn.
- **White promo pictures (`planImage()`):** cvs.com's ExtraCare card (a readable opaque picture with a white edge) stood
  as a pure white box; it is dimmed like r40's unreadable white thumbnails.
- **Dark icons among dimmed thumbnails (new `dim-rim`):** Best Buy's star and "My" icons in its deal strip, dark ink on
  black. Dimmed thumbnails in a strip of 3 or more slots also get a faint 1 px light rim; a lone dimmed picture is
  dimmed only (the r37 colour-mark gate caught the rim on a lone mark).
### Added
- `fixtures/gates/r45.html`, `r45b.html`, `probe-r45.js`, `assets/r45/`; `runR45Gates()` (5 gates; `mac_update.sh`
  runs r45). WebKitGTK: r44 build 0/5, r45 5/5. JSC Suite 38 (U1-U4). The r40 thumbnail gate accepts `dim-rim`.
### By design (no change)
- Chase's three offer cards and its credit-card tile are pictures with their text drawn in; they are dimmed, not
  recoloured. armconverter's current breadcrumb is the author's faded "current page" style, and the white line under
  the focused code box is its focus underline.
### Open (needs element details from Safari; the next Gemini run reads them in Web Inspector)
- verified.usps.com's white "Create New Account" button (Noir wrote a dark fill that does not show), Etsy's "Get
  inspired" text, Stripe's white "Accept and optimize payments" card, Reddit's search border, Student Aid's chat pill
  and header logo, NIH's header wordmark, Wordle's gear tile, Northwell's search inputs and photo ring.

## [2026.3.2-r44] - 2026-12-27
From the logs of Gemini's r42 Safari run (Capture on; `*-diag.json` read through the .txt copies the r43 Mac command
made). r43 installed and passed every check on the Mac (37 suites after this release; all WebKit gates through r43).
### Fixed
- **Dark copy below a clipped photo kept its dark author colour (`clippedRect()`, `mostlyOver()`, `copyOver()`):** the
  log for Google Maps names it: the place title (`h1.DUwDvf`, #1f1f1f), its subtitle, the category button and the rating
  row got `data-noir-fg` with reason `media`. The hero photo sits in a fixed-height header with `overflow: hidden`, but
  its own box runs far below the clip, over the copy; Noir judged the copy as lying on the photo and kept the author's
  dark grey on black. The picture's box is now cut to every clipping ancestor (up to 10, stopping at a fixed layer)
  before copy is judged over it. The same rule covers carousels whose off-screen slides overlap the cards beside them;
  the Northwell category labels and the Student Aid cards carry the same `media` reason in the log.
- **Grey studio tile behind small illustrations on pages that sell nothing (`planImage()`):** NIH's topic icons
  (`property-microscope.png`) and Chase's offer art got `stage` (#c4c8ce) in the log. A readable cutout up to 160 px is
  now outlined instead of staged unless the page is a product page or the picture sits in a product grid slot. Product
  cutouts keep the tile (r33 gates unchanged).
### Added
- `fixtures/gates/r43.html` gains a clipped header photo with copy below it and a 100 px readable cutout;
  `runR44Gates()` (2 gates; `mac_update.sh` runs r44). WebKitGTK: r43 build fails copy-below-clipped-photo (title 1.22:1),
  r44 passes both (15.24:1 / 7.42:1). JSC Suite 37 (T1-T2).

## [2026.3.2-r43] - 2026-12-27
From Gemini's r42 targeted Safari run (21 sites, Capture kept on; report.md and screenshots in noir-test-r42 on the
Desktop). weather.com's hourly chart card is dark in Safari now (r42's no-tile rule for wide SVG charts).
### Fixed
- **White and grey boxes behind icons and logos (`planImage()`, `planSvg()`, `effective()`, new `markSized()`):** the run
  still showed tiles behind airbnb's category icons in the compact search pill, figma's marquee logos (NETFLIX, zoom,
  GitHub), wikipedia's wordmark, wordle's gear and mayo's logo; the r39 log names them (`plate`/`stage` on airbnb's
  48 px PNGs, chase's and mayo's SVG logos, wikipedia's wordmark). r37/r40 outlined only marks under 48x48 or in
  `logoSized()` bands; a 48 px icon or a 120x60 mark fell through to a plate, and a mark whose row had readable peers was
  plated with them. Marks (up to 64 px, or wide up to 80 px tall and 400 px wide) now take the light outline whether
  their pixels can be read or not; unreadable 64 px icons that the format rules called photos are outlined too (dark
  glyph on a dark pill); a row never plates an unreadable mark. Square pictures over 64 px (product thumbnails) keep
  their tiles.
- **weather.com's dew point gauge: a white pill on the dark card (`trackSurface()`):** the gauge is an inline SVG whose
  first shape is a light #f3f4f6 capsule filling the box, the coloured value drawn over it; Core keeps light fills
  light. A light near-neutral shape filling a text-free inline SVG under other shapes gets a dark surface fill; the
  value keeps its colour.
### Added
- `fixtures/gates/r43.html` + `probe-r43.js` + `assets/r43/`; `runR43Gates()` (3 gates; `mac_update.sh` runs r43).
  WebKitGTK: r42 build 0/3, r43 3/3. JSC Suite 36 (S1-S2); Suite 29 M5 and Suite 35 R4 follow the no-plate policy.
- WebKitGTK harness note: after this session's VM restart the web process crashed on every page until
  `WEBKIT_DISABLE_DMABUF_RENDERER=1` (runners export it; no product change).
### Open (needs the r42 logs, which the next Mac command copies to .txt)
- Dim dark text on black: the Google Maps place title (#242424 on black, author colour kept) and its subtitles; Northwell
  category labels; USPS tracking heading and accordions; Student Aid and NIH wordmarks; Etsy "Get inspired"; Stripe's
  hero subtitle; Best Buy "My"; Reddit "Following". None reproduces on the saved pages in WebKitGTK; the Safari logs
  (Capture on this time) say which rule kept each colour.
- Light boxes: Student Aid's "Hi! Need help?" chat pill, verified.usps "Create New Account", Northwell's black inputs
  and white photo ring, Best Buy's opaque menu scrim, CVS extracare card, Google's Wikipedia favicon.

## [2026.3.2-r42] - 2026-12-27
The r39 Safari report (61 sites) gone through again, finding by finding, with Gemini's Safari screenshots.
### Fixed
- **airbnb.com header: dark top, white bottom; the sticky header on scroll white with a pale "Become a host"
  (`lightWashFill()`):** the header's search band is a var() fallback holding
  `linear-gradient(in srgb, var(--a) 39.9%, color-mix(in srgb, var(--b) 54%, var(--a)) 100%)`. Core leaves it (a var()
  inside a var() fallback with color-mix) and Noir's own light-wash fill rewrote only `rgb()` stops, while Safari keeps
  the color-mix() stop as `color(srgb ...)`: the top went dark, the bottom stayed white (Gemini's screenshot 1). The fill
  also needed 120 px of height, so the compact sticky header (80-96 px) stayed white (screenshots 2 and 3). Every colour
  form a computed stop can hold is now rewritten (rgb, hsl, oklch, oklab, lab, lch, color(), hex), and white or
  near-white fades 40-119 px tall are covered; short coloured gradients (buttons, badges) are left as drawn.
  Reproduced in WebKitGTK by the new fixture: r41 1/3, r42 3/3.
- **White squares behind icons and glyphs that Core shows as a negative (Core Patch 27):** Core draws its negative of a
  CSS picture as an SVG wrapper whose feColorMatrix added +1 from the bias column. Safari filters premultiplied pixels,
  so every transparent pixel came out (1,1,1,0) and the whole filter region painted white: espn.com's play glyph as a
  solid white square in Gemini's screenshot, and the same box behind any dark CSS icon Core inverts. The +1 now comes
  from the alpha column (R' = A - ...): the same result for opaque pixels, and transparent pixels stay transparent in
  premultiplied and straight-alpha pipelines alike. WebKitGTK filters straight alpha, so the square never showed here;
  the new Mac gate `r42/css-picture-negative-no-white-square` checks it in WKWebView.
- **No picture tile on page-wide SVG charts:** an inline SVG wider than 800 px or 60% of the window (weather.com's
  2336 px hourly chart) is never given a plate or product tile; its strokes are judged as before.
### Added
- `fixtures/gates/r42.html` + `probe-r42.js`; `test_webkit.swift` `runR42Gates()` (4 gates); `mac_update.sh` runs r42
  by default. JSC Suite 35 (R1-R3, including the matrix arithmetic). `verify_all.py` Patch 27 contract.
- **Evidence:** JSC 35/35; cloud verify; WebKitGTK r33 10/10, r36 9/9, r36b 7/7, r37 3/3, r40 4/4, r41 3/3 (system
  light and dark), r42 4/4 (r41 build 2/4). 65-site scroll-through matrix against r41: unchanged except shopify.com,
  whose hero words animate (a second run of both builds gave identical results).
### Not reproduced here (needs one Safari visit with Capture on)
- weather.com's hourly chart card is a flat grey (196,199,206, square corners) in Safari only. The live markup and CSS
  render it dark under Noir in WebKitGTK at 1280 and 1920 px, in view and scrolled to; the grey matches Noir's product
  tile colour, which Noir gives only to pictures and inline SVG (r42 now keeps it off wide charts). The r39 log for that
  tab has no entries because Export JSON turned Capture off (fixed in r40), so the element is not named anywhere.

## [2026.3.2-r41] - 2026-12-26
The four r39 Safari findings r40 left open, worked from the live pages (espn.com, weather.com), the outlook.com page's
saved copy (the live address now answers 404), and new fixtures that reproduce three of them in WebKitGTK.
### Fixed
- **espn.com quick-link icons and team logos white-boxed or black on black (`noir-enhance.js` `syncDarkSources()`,
  `darkArt()`):** espn ships the art it drew for dark pages as `<picture><source media="(prefers-color-scheme: dark)">`,
  or keeps that query in `data-media` until its own script decides (a white glyph on transparency, beside a dark glyph on
  a white JPEG for light pages). That query follows the system appearance, not the page Noir darkened, so with macOS in
  light mode the light art stayed: white boxes and dark marks. While Noir keeps the page dark those sources now apply
  (and light-only ones do not), and the chosen art is shown as drawn (no outline, plate or tile). The `media` attributes
  are put back when Noir stands down or the theme turns light. Generic: any site that ships dark-scheme sources.
- **outlook.com's product hero: a white slab across the top (`darkCopyOverUnreadable()`, `planTextOverMedia()`):** the hero
  art is a see-through PNG as wide as its container with the copy on its transparent half; r35's light ground under
  see-through art with dark copy turned it into a white band on a wide window (Gemini's "blank half"). No ground goes under
  art 60% of the window wide or more; dark copy over such art keeps Core's light colour with the halo.
- **espn.com play buttons (`planInk()`, new `authorGlyph()`):** the button is an empty box over the whole video still, its
  `::before` a translucent white disc and its `::after` an SVG glyph. Core darkened the disc, so the dark glyph sat on a
  black disc; and where Core shows its own negative of the glyph (an SVG wrapper that filters it) that negative was drawn
  for the page, not for the photo. Over a picture both pseudo boxes are now the author's: the disc's own paint and, when
  Core inverted the glyph, the author's glyph again (`data-noir-ink` tokens `kb`/`ka`, no new attribute).
### Added
- `fixtures/gates/r41.html` + `probe-r41.js` + `assets/r41/` (original art; every picture cross-origin through
  noir-ext://); `test_webkit.swift` `runR41Gates()` (3 gates, `NOIR_GATES_ONLY=r41`; `mac_update.sh` runs it by
  default). WebKitGTK with the system in light mode: r40 0/3, r41 3/3; with it in dark mode r41 3/3. JSC Suite 34 (Q1-Q4).
- **Evidence:** JSC 34/34; cloud verify; WebKitGTK r33 10/10, r36 9/9, r36b 7/7, r37 3/3, r40 4/4, r41 3/3. 65-site scroll-through matrix against r40: unchanged except shopify.com 88% -> 90% of text boxes legible.
### Not reproduced (no change made)
- weather.com's light-grey hourly chart card: the live page's card is a Tailwind `bg-white` box that WebKitGTK renders dark
  under Noir; the faint labels are the past hours, which the site itself draws at 45% opacity. Without Gemini's screenshot
  of the Safari card there is no difference left to fix.
- Airbnb's header turning white on scroll: class, inline style and stylesheet-rule changes are all handled in the r40
  fixture; the cause in Safari is not visible without the page.

## [2026.3.2-r40] - 2026-12-26
From the r39 64-site Safari run (Gemini, Dec 26: report.md and screenshots in noir-test-r39 on the Desktop; 61 sites
loaded). In Safari's App Extension Noir can read almost no picture's pixels, so most of these came from guesses made
without pixels.
### Fixed
- **apple.com heroes stayed light with pale grey text ("iPhone", "HomeView", "AirPods Pro 3", iPhone Duo, Persol's
  arrow block) (`scanMedia()`):** apple.com's tile copy is `pointer-events: none` (clicks go to a stretched link), so hit
  testing never returned it and it was never judged over the hero picture: it kept Core's light colour on the light art.
  Copy that hit testing skips is now judged when it paints over the media at that point; over art Noir cannot read it
  gets the author's pairing back (dark on the light picture). WebKitGTK `r40.html`: 1.25:1 -> 15.5:1.
- **Wordmarks with dark lettering: white tile or black on black (Zillow, Slack, Booking.com, Wordle's gear, ...)
  (`planImage()`, `planSvg()`):** a readable two-colour mark (a colour emblem beside dark lettering) was plated white or
  staged grey; it now gets the r39 light outline. Inline marks whose every paint vanished on the page, or whose dark
  lettering vanished beside a visible colour emblem, have those fills inked whatever the recorded author colour says
  (Core can recolour a variable, so the recorded colour is not always the author's).
- **Glaring white product thumbnails (Amazon, Target, Best Buy, Walmart, Home Depot, eBay, Etsy, CVS, IKEA) (`planImage()`,
  new `data-noir-timg="dim"`, same rule in Stage-0 prepaint):** a thumbnail-sized picture Noir cannot read, on a page the
  author drew light, is dimmed (`brightness(0.84)`, colours kept): white becomes a soft grey. A cutout peer in its row
  still gives it the studio tile; readable white-backed photos keep the r28 merge tile.
- **Dark navy headings (tools.usps.com "USPS Tracking", Northwell labels) (`planText()`):** coloured copy Noir lifts now
  gets the same floor as grey copy (7:1 body, 5.5:1 large) instead of the 3:1 large-text minimum. WebKitGTK `r40b.html`
  (heading from a cross-origin stylesheet): 3.0 -> 5.5:1.
- **Harsh black outline on white hero text (dropbox, chase, cloudflare) (`planTextOverMedia()`):** the halo is no longer
  added over a picture that has no see-through pixels (JPEG, video): the author's light copy was made for it.
- **macOS popup: Export JSON turned Capture off every other time; only 3,000 logs kept (`noir-diag-bar.js`,
  `NoirDiagStore.m`):** the status text changes length and moved the buttons, so a second click on Export landed on
  Capture. The status now has its own line. The native store keeps 15,000 entries (3,000 filled in about 30 sites).
### Added
- `fixtures/gates/r40.html` + `probe-r40.js` (same-origin art as data: URIs, cross-origin through noir-ext://),
  `r40b.html` + `probe-r40b.js` + `assets/r40/`; `test_webkit.swift` `runR40Gates()` (4 gates, `NOIR_GATES_ONLY=r40`;
  `mac_update.sh` runs it by default). WebKitGTK: r39 0/4, r40 4/4. JSC Suite 33 (P1-P6).
- **Evidence:** JSC 33/33; cloud verify; WebKitGTK r33 10/10, r36 9/9, r36b 7/7, r37 3/3, r40 4/4. 65-site scroll-through matrix against r37: unchanged except amazon.com 77% -> 78% of text boxes legible and one netflix.com carousel box (same colours, caught mid-slide).
### Not fixed here (not reproducible without the pages, or the site's own art)
- weather.com's light hourly chart, ESPN's white play-button squares, Outlook's blank hero half, Airbnb's header turning
  white on scroll (CSS-in-JS, class and inline-style changes are handled in the fixture), Persol's late studio tiles
  (the r28 mode), Wordle's grey splash, embedded light-mode screenshots inside brand illustrations.

## [2026.3.2-r39] - 2026-12-26
### Fixed
- **Copy over a bright decorative canvas still under 3:1 in Safari's WebKit (`noir-enhance.js` halo rule):** the r36 halo was made only of blurred `text-shadow`s. Linux WebKit draws a 1px blur as a nearly solid rim, Safari's WebKit (Core Graphics, Retina) draws it as a faint haze, so on stripe.com's bright wave the copy measured 2.97:1 (headline) and 2.94:1 (copy) in the user's Dec 26 Mac run, against 9.18 and 18.82 on black. The halo now starts with eight 1px offsets with no blur (a solid black rim drawn the same in every engine), then the soft glow. WebKitGTK: headline on the wave 5.78 -> 11.47:1, copy 8.97 -> 12.95:1; invisible on black as before.
- **Dark logos Noir cannot read still faint in Safari (`data-noir-timg="outline"`, enhance and Stage-0 prepaint):** the r37 outline was stacked 0.5-1px blurred white drop-shadows: 4.8-7.9:1 in Linux WebKit but 2.57-2.78:1 on the Mac. It is now four 1px white drop-shadows with no blur (a solid 1px light outline). WebKitGTK: 20.2-21:1; still no tile behind the mark, colour marks unchanged.
### Evidence
- JSC 32/32 (C5 follows the new halo); cloud verify; WebKitGTK r36 9/9, r36b 7/7, r37 3/3. Nine-site scroll-through check against r38: stripe.com 54% -> 58% of text boxes legible, apple, chase, slack, usps and zillow unchanged. Not verified here: Safari's own rendering (the Mac gates measure it).

## [2026.3.2-r38] - 2026-12-26
### Fixed
- **r37's Mac log store never loaded, so Export JSON failed on the Mac (`patch_noir_all.py`, `tools/macho_check.py`):** r37 added a second library load command to `Mac Extension.appex`, but the binary had 56 bytes of header room left after the group bridge and the command needed 88. The build printed a warning, installed the app anyway, and the popup said "Export failed: native store not loaded" (the user's Dec 26 Mac run). Now `Mac Extension` has one load command, for `libNoirDiagStore.dylib`, in the slot the group bridge used (rewritten in place, so no new room is needed; a clean binary has room for it), and the store links `libNoirMacGroupBridge.dylib` itself (`-needed_library`, resolved through the extension's own `@executable_path/../../../../Frameworks` rpath and the store's `@loader_path`), so the bridge still loads into the extension. Checked here on a real `Mac Extension` binary from an earlier build (both slices): the rewrite, the append on a clean copy (152/136 bytes free, 88 needed), and the dyld-style resolution of both libraries.
- **A broken native build can no longer replace the installed app (`prepare_patched_mac_app()`):** everything native is now done on `/Applications/Patched-Noir.app.staging`. If the store does not compile, does not get its load command, or its chain does not resolve in every slice, the build stops with "BUILD FAILED ... The installed Patched-Noir.app was not changed." Only after the check passes is the installed app replaced.
- **Export JSON never just fails (`noir-diag-bar.js`, `noir-enhance.js`):** if the native store does not answer, the popup asks every open tab for its in-page log (`sendMessageToAllContentScripts`), merges the answers by entry id, asks the active tab to save the file through the page (`sendMessageToContentScript`, a download Safari may ask to allow), copies it (the clipboard write starts inside the click), and if neither works shows the JSON selected in the popup. The status says how many logs from how many tabs, what happened, and that closed tabs are not included. Copy Log, Clear and Capture use the same path. The native calls now give up after 4 s (was 10 s).
### Added
- **`verify_all.py`:** resolves `Mac Extension -> libNoirDiagStore -> libNoirMacGroupBridge` in every slice, checks with `otool` that the store loads the bridge, and starts the `Mac Extension` binary for a few seconds with `DYLD_PRINT_LIBRARIES=1`: dyld must load both libraries from the app and report no "Library not loaded".
- **Tests:** JSC Suite 32 (N1 a tab answers collect/save/clear, N2 the popup fallback, N3 the build order). `fixtures/gates/r38-popup.html`: the popup with no native store and two answering tabs; WebKitGTK: "Logs: 3 from 2 open tabs", Export saved a 3-entry file through the active tab. JSC 32/32; cloud verify; WebKitGTK r36 9/9, r36b 7/7, r37 3/3. `mac_update.sh` runs r37's gates by default.
- **Not verified in the cloud:** compiling and loading the store on macOS (no Mac here; the build and `verify_all.py` do both on the Mac), and Export inside Safari.

## [2026.3.2-r37] - 2026-12-26
### Fixed
- **macOS had no shared log and no working Export JSON (`tools/mac/NoirDiagStore.m`, `noir-enhance.js`, `noir-diag-bar.js`, `patch_noir_all.py`):** macOS Safari runs `Mac Extension.appex` ("Patched Noir"), a Safari App Extension. It has no background page and no `chrome.runtime`, so r35's shared IndexedDB store, the diagnostics bar and Export JSON (all in the Web Extension, which macOS Safari does not even list) did nothing on the Mac, and each tab's entries were lost with the tab (found by the user's Dec 25 Mac run). A small native library, compiled by `patch_noir_all.py` with the Mac's own clang and loaded into `Mac Extension.appex` only, now keeps one store for every tab in the app group container (`~/Library/Group Containers/group.NoirApp.data.patched/NoirDiag/store.jsonl`; 3000 entries, 7 days, de-duplicated by entry id), so the count is the same from any tab and survives tab close and a Safari restart. It wraps the extension's message handler and the popup's `noir` script message handler: only messages whose names start with `noirDiag` are taken, every other message goes to Noir's own handler unchanged. Pages send batches through `safari.extension.dispatchMessage` when `chrome.runtime` is absent. The popup now shows the bar on the Mac (Logs count with the number of sites, Capture, Copy Log, Export JSON, Clear); Export JSON is written by the extension itself to `~/Downloads/noir-diag-all-tabs-<ms>.json` (a `~/Downloads` read-write exception was added to the ad-hoc entitlements), and the popup says "Saved to Downloads" only after the file is on disk, "Export failed: <reason>" otherwise, or where a fallback copy went. If the library is not loaded the bar says so.
- **White tiles behind logos and icons whose pixels cannot be read (`noir-enhance.js` `planImage()`, `effective()`, `resolveTimg()`; `noir-prepaint.js`):** a cross-origin picture without CORS cannot be read in this world (every third-party logo on the Mac), and an unreadable logo- or icon-sized picture was plated: a white tile behind the mark (the Mac run: stripe, wegmans, usps sign-in, pirateship, espn, amazon, ebay, walmart, chase, mayoclinic, ...). It now gets a light outline (`data-noir-timg="outline"`, stacked white drop-shadows, same rule in Stage-0 prepaint): dark wordmarks read on black through their edge, colour and light marks keep their look, and no tile is drawn. A row whose readable member was plated or inverted still decides for its unreadable members; moving marks are left alone; large unreadable pictures keep the existing rules. WebKitGTK, cross-origin fixture: r36 plated all five marks (ground 1.0), r37 outlines them (ground 0.001, ink 4.8-7.9:1); a colour mark is unchanged.
- **shopify.com's rotating words at 1.5:1 (`planSurface()` `clipTextGradient()`):** a `background-clip: text` gradient was darkened by Core as if it were a background, so every stop was near black on black (4.1:1 without Noir). The author gradient comes back with each stop kept where it reads (>= 3:1) on the backdrop and lifted, hue kept, where it does not (`data-noir-surface="gtext"`). A CSS comment between a colour and its stop (`#71717a/**/25%`) becomes a space, so it is not read as an 8-digit hex.
- **The r36 WebKit gates crashed on the Mac (`fixtures/probe-r36*.js`, `test_webkit.swift`):** `callAsyncJavaScript` takes a function body, and the probes were a bare expression, so they returned nothing ("HARNESS ERROR: unexpected JS result: nil"). The probes are one expression and the Swift harness calls them as `return <file>`; the WebKitGTK harness still evaluates them as an expression.
### Added
- **`tools/mac_update.sh`** (see r36) and **tests:** JSC Suite 31 (M1-M5): the page's batches go through `safari.extension.dispatchMessage` without `chrome.runtime`, the popup bar's native commands and honest outcomes, the native library only takes `noirDiag*` messages and forwards the rest, build/load/sign/entitlement in `patch_noir_all.py`, the outline verdict (alone, in a row with a plated readable peer, moving), the clip-text gradient path. `verify_all.py` checks that `libNoirDiagStore.dylib` is built for arm64 and x86_64, signed, loaded by `Mac Extension.appex` only, that the extension may write `~/Downloads`, and drives the store end to end through its `NoirDiagHandleJSON` entry point in a temporary folder (two tabs' batches with a repeated entry give 3, export writes the file, capture off ignores pushes, Clear empties it). `fixtures/gates/r37.html` + `fixtures/probe-r37.js` + `fixtures/assets/r37/` (cross-origin wordmarks, an icon, a logo row, a colour mark); `test_webkit.swift` `runR37Gates()` (3 gates; `NOIR_GATES_ONLY=r37`). WebKitGTK: r36 2/3, r37 3/3.
- **Evidence:** JSC 31/31; cloud verify; WebKitGTK r36 9/9, r36b 7/7, r37 3/3 on r37. Not verified in the cloud: the native library (no macOS here; it is compiled and its store tested on the Mac by `patch_noir_all.py` and `verify_all.py`), the wrapped Safari handlers inside Safari, and live Safari 27.3.1.

## [2026.3.2-r36] - 2026-12-26
### Fixed
- **stripe.com hero: copy over a WebGL wave that nobody read (`noir-enhance.js` `planTextOverMedia()`):** r15 restored the author's pairing (navy, made for the light page) over any canvas whose pixels were unknown. stripe.com's wave is a bright band over a mostly see-through canvas, so on the black page the navy headline sat at 1.1:1 beside the band, and the Google button's light glass came back as a grey slab (the user's Dec 25 screenshot). Copy over a canvas or video with no pixel evidence now keeps Core's colour; plain light copy with no box of its own gets a dark halo (`data-noir-fg="h"`: a stacked black text-shadow, the author's `mix-blend-mode` on that box and on the nearest blending ancestor turned to normal), so it reads on black and on the bright band. Mid-tone copy is lifted, hue kept, to 4.5:1 over the theme background first. Over a sampled canvas where no single colour reads on both ends, the same halo replaces a failing flat colour.
- **Canvas grids skipped their see-through cells (`mediaSample()`):** a cell the bridge marks transparent now adds the page under the canvas to the sample, so copy that straddles the band and the page is judged against both.
- **A decorative canvas layer missed the copy around it (`scanMedia()`):** a pointer-events:none canvas is absent from hit stacks, and stripe.com's sits after the headline in the DOM with a lower z-index. Copy at a point the canvas box holds counts when it paints above the canvas (`paintsAbove`: z-index under the common ancestor, else document order); the grid is denser (8 x 7) with a row along the top edge (the nav over the wave: "Pricing", "Sign in"); the per-media copy budget is no longer spent on one-glyph ticker spans or invisible measuring copy (`hasCopyText`).
- **White tiles behind inline logo marks (`planSvg()` per-shape ink):** a logo strip whose plain fills vanished on black was plated as a whole (white rounded tiles, all but one logo in the screenshot). Lost plain fills are now recoloured per shape (`data-noir-surface="shape"`, the author fill flipped, hue kept); a strip is never plated because one member needed it; label surfaces leave the inked shapes alone. A mark over a see-through cell of a decorative canvas has the page as its backdrop (`layerMediaClearAt`).
- **apple.com: navigation labels turned black on the black bar (`hasCopyText()`):** the words sit beside the SVG label art in a visually hidden 1 px clipped box (the sr-only pattern) whose text range is full size, so they passed for copy laid over the SVG and the label art was inverted as a surface under copy. Visually hidden text (box <= 2 px with clipping, `clip: rect()`, or a near-full `clip-path: inset()`) is not copy.
- **apple.com outlined "Buy" buttons at 2.9:1 (`planText()`):** the buttons set `--sk-button-background: transparent`; the recorded author fill for the box was the brand blue, so the floor took the 1.1:1 author pairing as the author's own contrast and kept Core's blue on navy. An author pairing under 1.5:1 on the text's own box, where the same ink reads (>= 3:1) on the backdrop's author colour, uses that backdrop. Scroll-through matrix: apple.com 81% -> 97% of text boxes at AA.
- **Shimmering placeholders stayed light (`placeholderPulse()` in `coreMissedSurface()`):** an infinite, non-rotating animation on a text-free, media-free box of at least 40 x 24 that is not a progress bar is a surface Core missed (walmart's tile skeletons).
- **Large pastel washes stayed light (`lightWashFill()` in `coreMissedFill()`):** a large element (>= min(320 px, 30% vw) x 120 px) whose gradient stops are all opaque and light gets each stop darkened to the page's own surface step, and its subtree is judged again (`rejudgeSubtree`) so its copy is re-planned against the new fill instead of keeping a colour picked for the light wash (cvs.com's band: copy went black on the darkened wash before the re-judge). cvs.com: 30% -> 62% of text boxes at AA, bright share 0.63 -> 0.01.
- **A broken picture held the copy around it (`scanMedia()`, `planTextOverMedia()`):** an `<img>` that loaded with no pixels paints nothing and is no longer media; the unknown-pixel author pairing no longer undoes a halo another media (the live canvas) gave the same copy this pass. stripe.com with its wave's fallback picture broken: headline navy on black (r36 before this fix) -> light.
- **Core threw before a page's config arrived (`tools/patch_core_engine.py` Patch 26):** `WNHost.updateState()` and direct `shouldBeEnabled()` calls read `pageConfig.config.disabledUntilTimestamp` of a fresh page config (first load, or the new one Patch 25 makes on an in-app navigation) before its stored config loaded: a `TypeError` in the content script on early rechecks (adobe.com and justflipacoin.com in WebKitGTK, r34 and r36). `updateState()` now returns until the config exists (its arrival calls `updateState()`), and `shouldBeEnabled()` answers the host's current state until then, so nothing is switched on or off on a guess.
### Added
- **Tests:** JSC **Suite 30** (C1-C9): canvas see-through cells, `layerMediaClearAt`, `hasCopyText` (ticker digits, opacity 0, sr-only labels), `readsOnBlack`, the halo rule and blend neutralising, per-shape logo ink and `resolveTimg`, paint order and copy budget, the outlined-button fallback, the broken-picture and halo-keep guards and Patch 26 in the built bundles. C1-C7 fail on r35.
- **Fixtures:** `fixtures/gates/r36.html` + `fixtures/probe-r36.js` (stripe.com patterns: header nav over the wave, knockout Sign-in, background and hard-light foreground headline copies, a pointer-events:none canvas layer after the headline, a logo strip with var() fallback fills and a self-backed oval) and `fixtures/gates/r36b.html` + `fixtures/probe-r36b.js` (SVG nav labels with sr-only words, an outlined var() button, pulse and shimmer skeletons, a conic pastel wash). Same-origin pages written to those patterns; they copy no site's markup and prove nothing about a live site. `test_webkit.swift`: `runR36Gates()` (9 gates) and `runR36bGates()` (7); `NOIR_GATES_ONLY=r36` runs both. WebKitGTK: r36 gates 5/9 on r34, 9/9 on r36; r36b gates 6/7 on r34 (nav labels inverted), 7/7 on r36 (only the nav pattern reproduces in a fixture; the skeleton, wash and Buy fixes are shown by the site matrix).
- **`verify_all.py`:** Patch 26 contracts.
- **`tools/mac_update.sh`:** one Mac run that saves any local edits to tracked files in a named stash (nothing discarded), fast-forwards the branch, builds, verifies, runs the WebKit gates, copies the `.ipa` to iCloud Drive > Downloads > Latest IPAs, and, if the build's generated files differ from the committed copies, saves that diff to `.build/generated-diff.txt` and restores them, so the next pull cannot abort. The r36 pull on the Mac aborted on local changes to `noir-enhance.js`, `noir-enhance.release.js`, `standalone.js` and `noir-diag-bar.js`. Nothing in the build writes `noir-enhance.js` or `noir-diag-bar.js`, so those edits came from outside the build; the cloud build reproduces the committed generated files byte for byte.
- **Evidence (cloud VM, WebKitGTK, not Safari):** 65 pages snapshotted with Firecrawl (every site from his lists that Firecrawl could fetch, plus high-traffic sites; reddit, old.reddit, nytimes, x.com, linkedin and instagram refused), scripts stripped except small theme scripts, stylesheets inlined, external images dead, then rendered off / r34 / r36 with a scroll through the whole page before measuring (so lazy below-the-fold work is done, as for a reader), 1280 px wide. Per text box: 99th-percentile pixel contrast against the dominant backdrop. r36 vs r34: better on apple.com (81% -> 97%), apple.com/apple-vision-pro (81% -> 86%), cvs.com (30% -> 62%), walmart.com (bright share 0.48 -> 0.01), ajronline.org, netflix.com and stripe.com (57% -> 58%; the hero now reads); equal on the other 56; worse on none. iPhone size (390 x 844, iPhone user agent, 16 of the pages): better on apple.com (83% -> 97%), cvs.com (43% -> 65%), walmart.com (bright share 0.29 -> 0.02) and etsy.com, equal elsewhere (stripe.com's four lower boxes are prices inside a moving carousel slide, the same computed colours in both builds, caught at another animation step). Speed (6 fixtures x 3 runs x 2 alternating rounds, one build at a time): main-thread blocking 23016 ms (r34) vs 22712 ms (r36), first dark within 5 ms of r34 on four fixtures and 12-27 ms sooner on two. JSC 30/30; cloud verify sections 1-3a. Not verified: WKWebView r36 gates on the Mac, live Safari 27.3.1 (the VM cannot reach the sites; stripe.com's WebGL wave needs the main-world bridge, which the WebKitGTK harness does not inject).

## [2026.3.2-r35] - 2026-12-26
### Fixed
- **Each tab kept its own diagnostic log, and closing a tab lost it (`patch_noir_all.py` `CSP_BG_HANDLER` in `background.js`, `noir-enhance.js`, `noir-diag-bar.js`):** the export from one tab pulled the live ring buffers of the tabs that answered at that moment, so two tabs exported different counts (the Dec 25 all-tabs export: 13 tabs, google 78 entries vs nytimes 14) and a closed or suspended tab's entries were gone. The background page now keeps one shared store (3000 entries, 7 days) in the extension's own IndexedDB, so every tab exports the same store and a closed tab's entries stay. Not in `chrome.storage.local`: a write there is broadcast as `storage.onChanged`, old and new value, to the content scripts of every tab that listens (noir-enhance does, for prefs), so the store would have been copied into every open tab several times a second while pages log. `chrome.storage.local` (`__noirDiagStoreV1`) is only the fallback where IndexedDB is missing, written at most every 3 s; a storage copy from an earlier r35 build is moved into IndexedDB once. Pages send their entries in batches (`noirDiagPushBatch`: every 1.5 s, and at once when the page is hidden or closed); each entry carries an id, so pulling live tabs at export time adds no duplicates. Prepaint entries logged after enhance started now reach the store too. Clear empties the store and its storage; the capture on/off choice survives a background restart. The popup line shows the open and closed tab counts.
- **A second copy of Noir's scripts released the dark shield and the page's color-scheme opt-out (`tools/patch_core_engine.py` Patch 8b, ported from the paused r8 lineage's Patches 27/28):** when a new copy starts (background fallback injection, a back/forward-cache restore, an extension update), the old WNHost destroys itself. That destroy published `{active:false, destroy:true}`: prepaint removed the shield and veil and restored the page's own color-scheme meta, so Safari 27.3's Adaptive Dark Mode could take the page, and enhance tore everything down, until the new copy enabled (google.com in the export: destroy at 105 ms, then 50 state writes in 2 ms). A hand-off destroy now publishes `{handoff:true}` and asks prepaint's existing `holdForHandoff()` to keep the page dark; enhance keeps its work; a real destroy is unchanged. Only the instance that last enabled may publish Core's state (`__noirCoreOwner` / `__noirOwns`), so an old copy's late `disable()` / `reload()` cannot overwrite the new copy's. WebKitGTK duplicate-injection races: on r34 the shield and veil were gone 186 ms into the load with enhance not yet active, and enhance tore down and restarted once (app-dynamic); on r35 they are held until enhance is active, like a single-copy load, with no teardown.
- **Core re-themed the whole page once per earlier in-app navigation (`tools/patch_core_engine.py` Patch 25):** every page config registers an update handler on Core's config manager and never removes it, and WNHost makes a new page config on each single-page-app URL change. Each retired config kept its handler, still bound to the host, so after N in-app navigations one config update ran `host.reload()` (a full re-theme of every style manager) N times in a row: the cause of the 50 identical Core states within 2 ms on google.com and gemini.google.com in the export, and of growing work the longer an app tab stays open. The host now retires the old config before making the new one. Built bundles, 20 in-app navigations then one config update: 21 reloads before, 1 after.
- **Repeated identical Core states redid the work (`noir-prepaint.js`):** prepaint also stores an unchanged state and skips the work and the log entry (50 writes -> 1 entry).
- **A passing Core disable was remembered as "site off" (`noir-enhance.js` `onState("disable")`):** every disable that was not native dark set `__noirSiteDisabledV1`, including reasonless ones (a settings reload, a page torn down mid-switch). The next load of the site then skipped the shield, the veil and the color-scheme opt-out, so it painted light and Safari's Adaptive Dark Mode recoloured it until Core enabled (studentaid.gov in the export: `init disabled:true`, Core active 24 ms later). Only a disable Core gives a reason for (site or schedule off; not a CSP block) is remembered now; native dark and enable still clear it.
- **Dark copy over see-through pictures this world cannot read (`noir-enhance.js` `planImage()` + `darkCopyOverUnreadable()`):** copy laid over a picture is that copy's backdrop, so Noir leaves the picture as drawn and restores the author's copy colour when the pixels are unreadable (cross-origin, no CORS). For a picture with transparency that pairing broke: the author drew navy copy for the picture over a light page, Noir made the page black, every see-through pixel showed black, and the copy sat dark on dark (the r35 fixture's translucent product screenshot: 1.35:1). When copy drawn dark (luminance < 0.18) sits over such a picture that may carry transparency (anything but a JPEG or BMP, including CDN addresses with no file type) and is not page-wide, the picture gets the page's own author colour under it (the existing `plate` treatment): opaque pixels hide it (an opaque picture looks exactly as before), see-through ones show the ground the author designed on, and the author's copy colour holds. A first version used the studio tile (#c4c8ce); a coloured translucent layer over that grey came out darker than designed. Light copy gets nothing (it reads on black). WebKitGTK, r35 fixture, text-box pixel contrast: screenshot copy 1.10:1 -> 12.50:1, blob copy 1.48:1 -> 9.12:1; glass panel (12.89:1), stacked washes (5.23:1), hero copy unchanged.
- **Dark copy straight on a see-through CSS background picture (`noir-enhance.js` `planTextOverMedia()`):** the same failure for a section that paints its decorative picture (a wave or mesh PNG) as a CSS background behind its heading: the author colour was restored over black (r35b fixture: 1.17:1 heading, 2.51:1 paragraph). Such sections are usually page-wide, so no light ground goes under the picture; dark copy with no fill of its own gets its own ground instead, the theme background at 85% inside its own box (the treatment an outlined control over a picture already had), with Core's light colour: 14.17:1 and 8.47:1. Only when the picture's pixels are unreadable, it may be see-through (not JPEG/BMP), the copy was drawn dark, and the backdrop under the section flipped from light to dark.
- **Shadow-only cards lost and regained their outline on every restyle (`noir-enhance.js` `planSurface()` + `authorElevated()`):** a white card the author separated from a white section only by its shadow gets a hairline edge on a dark page, drawn as an inset `box-shadow` that replaces the author's shadow. The next pass read the computed shadow, found no elevation, removed the edge, saw the author's shadow again and put the edge back: one style write per Core restyle, flickering outlines and extra recalc work (studentaid.gov cards and chat container in the export: edge, clear 27 ms later, again 0.5-1 s later; the r32 export's modal wrapper toggled the same way). While our edge is applied, the elevation read before it was applied stands. WebKitGTK, r35 fixture with CSS-in-JS churn for 3.6 s: r34 12 writes ending without the edge, r35 1 write.
### Added
- **Tests:** **Suite 29** (one collector): L1-L7 shared store (L7: with IndexedDB nothing goes through `chrome.storage`, the store survives a background restart and Clear empties it) (same export from either tab and after a background restart, closed tab kept, no duplicates, Clear, capture off persists, page batches with ids), H1-H3 run the WNHost lifecycle methods cut from the built `shared.js` and `standalone.js` (hand-off holds, real destroy releases, a non-owner cannot write), H4 prepaint dedup, P1 Patch 25 from the built bundles, T1 the ground rule, S1 the site-off flag. On r34 14 of 15 fail (L4, Clear, already worked); all pass on r35. Suites 18 and 26 adjusted for the shared store; Suite 14's site-flag string check follows the new rule.
- **Fixture:** `fixtures/gates/r35.html` + `fixtures/assets/r35/` + `fixtures/probe-r35.js`, a same-origin harness page written to the patterns of marketing pages such as stripe.com (animated gradient canvas, colour-burn headline, glass panel with backdrop blur, stacked translucent washes over a photo, a translucent screenshot PNG and a soft colour blob served cross-origin, a shadow-only card under CSS-in-JS style churn). It copies no site's markup or images and proves nothing about a live site. `test_webkit.swift` gains `runR35Gates()` (6 gates; `NOIR_GATES_ONLY=r35`, `r33,r35` runs both). WebKitGTK mirror of those gates: r34 2/6, r35 6/6. `fixtures/gates/r35b.html` + `fixtures/probe-r35b.js` add twelve more text boxes over layered backgrounds (mesh gradients, a see-through CSS background picture, a glass card over a dark band, translucent SVG shapes, a translucent text colour, a gradient pseudo overlay, a see-through UI card picture, a fade footer drawn with 8-digit hex alphas as stripe.com's navigation footer is, an SVG wordmark); `runR35Gates()` requires 4.5:1 on each. WebKitGTK: r34 10/12 at 4.5:1 (see-through CSS background heading 1.17, paragraph 2.51), r35 12/12. Suite 29 gains W1 (the CSS-background rule's limits).
- **`verify_all.py`:** Patch 8 enable regex allows the owner assignment; Patch 8b contracts (hand-off flag, hold, owner helper, three ownership checks).
- **Evidence (cloud VM):** headless JSC 29/29 (Suite 29: 14 of 15 checks red on r34 at first, P1/L7/W1 added later and red on the build before their fix); cloud verify sections 1-3a (static contracts, attribute ledger, telemetry strip, Core contracts incl. 8b and 25). WebKitGTK (real WebKit, not Safari): r35 gates 2/6 on r34, 6/6 on r35; r35b text boxes 10/12 at 4.5:1 on r34, 12/12 on r35; duplicate-injection races hold the shield and veil until enhance is active (r34 released them at 186 ms). Final sweeps against r34: 104 fixture runs with 1 difference (a probe timing difference that reruns show both ways), 78 cross-origin runs with 1 (the r35 blob copy now on its author ground, which the page-background heuristic counts as low), 36 race runs, no Noir-on run light in either build. Speed, 6 pages x 3 runs, builds run one after the other: main-thread blocking 6616 ms (r34) vs 6329 ms (r35), first dark sooner on all 6 pages. `runR35Gates()` parses clean with tree-sitter-swift (no Swift compiler in the VM). Not verified: the WKWebView r35 gates on the Mac and live Safari 27.3.1; the cloud cannot reach stripe.com, cvs.com or the other sites in his export (proxy refusal), so the per-site list in the report comes from his export and the fixtures.

## [2026.3.2-r34] - 2026-12-24
### Fixed
- **Tab underline left under 3:1 on Apple WebKit (`noir-enhance.js` `darkBorderLift()`):** a side counted as collapsed only below 2.6:1, so a side between 2.6:1 and 3:1 (WCAG 1.4.11's floor for component boundaries) was kept. Core maps the same author colour differently on Apple WebKit and WebKitGTK: the r33 fixture's `#0a84ff` tab underline (own border and `::after` bar) came out at `rgb(0, 88, 208)` = 3.31:1 in WebKitGTK and at `rgb(0, 87, 176)` = 2.99:1 in WKWebView on macOS (the user's Mac run, computed and snapshot values agree), where both r33 tab gates failed. The floor is now 3:1 (2.4:1 for a disabled control, its own lift target); a side under it is lifted to 3.2:1 with its hue kept (the Mac input becomes `rgb(8, 92, 181)`, 3.21:1). Readable sides, zero-width sides and single-side dividers keep their shape; the own-write stability check is unchanged. Why Core's mapping differs between the engines is not yet known.
- **`.ipa` hashes changed on every rebuild (`patch_noir_all.py`):** `zip -qr` stored each file's extraction/write time and extra time/uid fields, so two builds of identical files got different SHA-256s (r33: `f10980fd699d`, then `60c2560dfef6`, with the same 3-way JS hashes). Every entry now gets one fixed timestamp, no extra fields (`zip -X`) and a sorted order, so the same inputs give the same `.ipa`. The macOS `.zip` (made by `ditto` from the signed app) still carries file times and is not byte-reproducible.
### Added
- **Tests:** **Suite 28** feeds `darkBorderLift()` the exact computed colours from the Mac run (top `rgb(115, 115, 115)`, bottom `rgb(0, 87, 176)`) and checks: accent lifted to >= 3:1 with blue hue, readable top kept, transparent sides kept, own write stable, the WebKitGTK accent (3.31:1) untouched, a single-side divider stays single, a disabled control at ~2.6:1 untouched. It fails on r33 (`r33 returned null`) and passes on r34.
- **Evidence (cloud VM):** headless JSC 28/28; WebKitGTK r33 fixture 10/10 on r34; 25-fixture WebKitGTK sweep identical between r33 and r34 (0 of 25 differ; none light). Not verified yet: the WKWebView tab gates on the Mac with r34, live Safari 27.3.1.

## [2026.3.2-r33] - 2026-12-24
### Fixed
- **Pages stayed light after Core's native-dark check, then switched dark later (`tools/patch_core_engine.py` Patch 23 `__noirMeasureDark`, built into `shared.js` and `standalone.js`):** the measurement turns Noir's sheets, the prepaint shield and (since r31) the veil off while it reads the page, and turns them back on in `finally`. `adm` (its temporary `color-scheme: light only` probe) was declared with `let` inside the `try`, so `finally` threw a `ReferenceError` before the re-enable loop ran. Every page measured after `DOMContentLoaded` kept Core "active" with all of its sheets, the shield and the veil disabled (a light page) until a later Core reload re-enabled them, and `__noirNDAt` was never set, so every recheck measured, and disabled everything, again. The throw escaped into Patch 5's `try` and was silent. This matches the r32 iPhone export from a pharmacy page (light first, then dark; `data-noir-fg` set and cleared ~250 ms apart on headings; repeated restyles). `adm` is now declared next to `off` / `mOff`. Present since r3 in this lineage (the paused r8 branch had fixed it); r31 widened it by adding the veil to the list.
- **A small box's own border and its `::before` / `::after` rings shared one property (`noir-enhance.js` `planInk()`):** r31's `bb` / `ba` tokens wrote the pseudo-element lifts to `--noir-enh-bd`, the property the element's own border lift uses, and the token list had no `bd` entry, so `::after` showed `::before`'s colour and the element's own collapsed border was never lifted when a pseudo ring was present. `::before` now uses `--noir-enh-bd-b` and `::after` `--noir-enh-bd-a` (both in `INLINE_PROPS`, so teardown removes them); zero new `DATA_ATTRS`.
- **Product-page answer kept for the document's lifetime (`noir-enhance.js` `pageIsProduct()`):** a positive answer was cached per document, so after a single-page app moved from a product page to an article or gallery, every photo there was still staged. The answer is now keyed by `location.pathname + search`.
- **Diagnostic export kept local paths and `data:` payloads (`noir-enhance.js` `diagExportPayload()`, `patch_noir_all.py` `noirDiagGet` in `background.js`):** both sides now keep origin + path for `http(s)` pages and the scheme alone for any other (`file:`, `data:`, `blob:`, `javascript:`, `about:`). r32's fallback kept a `file:` tab's local path (with the home folder), a `data:` tab's payload and garbled `blob:` addresses; the content side exported `"null" + path` for `file:` pages. `__noirEnhance.diagBareUrl` exposes the rule for tests.
- **A failed copy showed nothing (`noir-diag-bar.js` `copyText()`):** when the Share Sheet was refused and both the clipboard API and `execCommand` failed, neither button gave feedback. They now show "Copy failed".
- **Activation retry budget not restored on navigation (`noir-enhance.js`):** after r32 bounded the retries, a budget spent on one page's missing Core sheet carried over; the `pageshow` (bfcache) handler and the SPA route handler now reset it.
- **`verify_all.py` guards that could not fail:** the no-`crossOrigin` check stripped everything after any `//` on a line (so a `crossOrigin` after an `"http://..."` string on the same line passed) and was case-sensitive; it now drops only whole-line comments and matches case-insensitively. The attribute-ledger check saw only string-literal `setAttribute("data-noir-…")` calls; it now resolves `setAttribute(CONST, …)` through the file's `data-noir-*` constants, and allows an attribute outside `DATA_ATTRS` only if the deep engine's `deepStop()` removes it.
### Added
- **Tests:** **Suite 27** (behavioural, one collector so every failure prints): independent element/`::before`/`::after` border lifts, per-URL product page, content and background URL scrubbing across schemes, failed-copy feedback, retry budget after a route change, and `__noirMeasureDark` from the built `shared.js` and `standalone.js` re-enabling every sheet. All eight checks fail on r32 (`aa1ba78`) and pass on r33. Suites 1-26 unchanged except Suite 25's `bb` / `ba` property names and a single `NOIR_VERSION` constant for the version asserts.
- **WebKit fixtures:** `fixtures/gates/r33.html` + `fixtures/probe-r33.js` + `fixtures/assets/r33/studio.jpg`: copy over a readable (`data:`) and a harness-tainted (`noir-ext://`, no CORS) studio product photo on its tile, a tab with a dark top side and a bright bottom accent (own border and `::after` bar), and a modal with native radios, checkboxes, a `select`, a box whose top side is light and right/bottom/left sides collapse, and a ring with a `border-color` transition. `test_webkit.swift` gains `runR33Gates()` (10 gates; `NOIR_GATES_ONLY=r33`).
- **Evidence (cloud VM):** headless JSC 27/27 suites; WebKitGTK (real WebKit, not Safari) on the r33 fixture: r32 build 5/10 gates (page left light, Core sheets disabled), r33 10/10 (the ring-stability part of the last gate runs only in WKWebView); WebKitGTK sweep of 25 fixtures: more than 20% of the viewport light on 23/25 with r32, 0/25 with r33. Not verified: WKWebView on the Mac, live Safari 27.3.1 on iPhone/iPad.

### Tests (follow-up, same day; no shipped file changed, so the version stays r33)
- **`test_webkit.swift` r33 tab gates:** the first Mac run (WKWebView) passed 8/10 r33 gates and failed both tab gates (`r33/tab-own-border-top-visible-bottom-accent-kept`, `r33/tab-after-bar-top-visible-bottom-accent-kept`), which pass in WebKitGTK with the bottom accent at 3.31:1 in sRGB. Their contrast was judged on snapshot bytes, which pass through the Mac display's colour conversion. The gates now judge contrast on the computed border colours (exact sRGB from `fixtures/probe-r33.js`, new `tabCss` field) and keep the snapshot for what it shows reliably: the bottom band is blue and both bands stand out from the bar (>= 2:1). The cause of the Mac failure is not yet measured; the next run prints every value from `.build/webkit_partial.json`.
- **Five unused-value warnings** in `test_webkit.swift` (r11/r12 gates, `runBgCutouts`) removed.

## [2026.3.2-r32] - 2026-12-24
### Fixed
- **Copy over product photos judged against phantom keyed pixels (`noir-enhance.js`):** `lumRange()` / `mediaRange()` still ran the r14 model of the removed SVG key filter (`objKeyAlpha()`, `keyOut()`, `keyBackdrop()`) on every `stage` picture, so text over a staged photo was planned as if its white studio ground were the `#c4c8ce` tile. Since r16 `stage` / `merge` are plain CSS backgrounds under the unfiltered picture; the dead model is removed and copy is judged on the file's own pixels over the tile. Unreadable (cross-origin) staged pictures now report the tile-to-white range, so planned copy must read on both. The stale r10 SVG-filter comment in `buildEnhanceCSS()` is rewritten.
- **Share Sheet text fallback could still add a duplicate title item on iOS (`noir-diag-bar.js`):** the `navigator.share({ text })` fallback no longer passes `title: fname` (r29 fixed only the file share).
- **Border lift judged only the first visible side (`noir-enhance.js` `darkBorderLift()`):** r31 stopped at the first visible side and wrote that side's lift to all four, so a dark top side overwrote a bright bottom accent (tab indicator, focus bar), and a readable first side left collapsed later sides invisible. Every side is now judged on its own and `--noir-enh-bd` carries a 1-4 colour `border-color` list (collapsed sides lifted to `>= 3.2:1`, `2.4:1` disabled; readable sides keep their colour). Uniform borders still get one colour; zero new `DATA_ATTRS`.
- **Unbounded activation loop while Core's sheet is briefly absent (`noir-enhance.js` `activate()`):** the retry counter was reset at the top of every `activate()`, so the r26 `no-sheet` wait never reached the `150/400/1000/2000ms` ladder and re-armed a frame callback every frame (fresh theme reads at up to 120Hz) for as long as the sheet was gone. The counter now resets only after activation passes every wait.
- **Diagnostic export could carry URL fragments and credentials (`patch_noir_all.py` `noirDiagGet`, built into `background.js`):** tab URLs for tabs that did not answer were cut with `split("?")` only, keeping `#access_token=...` fragments and `user:password@`. They are now origin + path only (with a parser-free fallback for JSC).
- **Docs/tests:** the r31 entry below now says the modal ring is an `outline` (it never was a `box-shadow`); the `planText()` crispness comment says `>= 4.5:1`; Suite 21's label names the r28 studio-gray mats it asserts.
- **Tests:** Added **Suite 26** (behavioural): copy-over-tile luminance, tainted stage range, title-free share calls, per-side border lift (uniform, accent kept, late collapsed sides, divider, disabled, no flip-flop), diagnostic URL scrubbing, and bounded activation backoff. Each check fails on the r31 code.

## [2026.3.2-r31] - 2026-12-24
### Fixed
- **Invisible radio buttons, checkboxes, and custom `::before`/`::after` rings on modals (`noir-enhance.js`):**
  - Added `accent-color: #60a5fa !important` on `input[type="radio"]` and `input[type="checkbox"]` on dark themes.
  - Added `bb` / `ba` tokens reusing existing `data-noir-ink` and `--noir-enh-bd` (zero new `DATA_ATTRS`) to lift collapsed pseudo-element borders (`::before`/`::after`) on small boxes (`<= 64px`) to `>= 3.2:1` (`2.4:1` if disabled) via `pseudoBorderFor()` / `darkBorderLift()`.
  - Added non-media control border lift for `input[type="radio"]`, `input[type="checkbox"]`, `select`, `[role="radio"]`, `[role="checkbox"]`, `[role="switch"]`, `[role="combobox"]`, and small boxes (`8–40px`).
  - Added a subtle `outline: 1px solid rgba(255, 255, 255, 0.14); outline-offset: -1px;` separation ring on `dialog`, `[popover]`, `[role="dialog"]`, and `[aria-modal="true"]` on dark themes (an outline, so author `box-shadow` elevation is untouched).
- **Tests:** Added **Suite 25** covering all r31 radio/checkbox/pseudo-border/modal fixes.

## [2026.3.2-r30] - 2026-12-24
### Fixed
- **Invisible `<option>` / `<optgroup>` dropdowns (`noir-enhance.js`):** Added `!important` dark-surface `background-color` (`inputSurf`) and `color` (`tv.text`) overrides so author/Core rules cannot render black-on-black or white-on-white dropdown menus.
- **Invisible text boxes, `<select>`, and custom ARIA controls (`noir-enhance.js`):**
  - Extended `color-scheme: dark only !important` to `option`, `optgroup`, `[role="searchbox"]`, `[role="combobox"]`, `[role="listbox"]`, `[role="option"]`.
  - Extended `isTextControl()` to include `searchbox` and `combobox`.
  - Added a low-specificity dark-theme `color`/`-webkit-text-fill-color` floor on enabled `select`, `textarea`, and text-like `input` controls.
  - Stopped `planSurface()` from flattening borderless transparent text/select controls on dark themes (assigns a 28% hairline `edge` instead) and removed the `!isTextControl(el)` exclusion on shadow-elevated controls.
  - Extended `INTERACTIVE_FILL_SELECTOR` to include `[role="combobox"]`, `[role="listbox"]`, `[role="option"]`, `[role="searchbox"]`, `[role="checkbox"]`, `[role="radio"]`.
- **Tests:** Added **Suite 24** verifying all r30 form/option/ARIA visibility fixes.

## [2026.3.2-r29] - 2026-12-24
### Fixed
- **Duplicate `text *.txt` export on iOS Share Sheet (`noir-diag-bar.js`):** Removed `title: fname` from `navigator.share({ files: [file] })` so iOS Safari `27.3.1` Save to Files exports only `noir-diag-*.json` without a companion `.txt` file containing the filename string.
- **Silent `activate()` stall & missing `enhance` logs (`noir-enhance.js`):**
  - Logged `enhance-boot` immediately after `diagAbsorbPrepaint()`.
  - Added `activate-wait` (`not-active`, `veil`, `no-tv`, `no-sheet`) and `activate-err` (`try/catch`) lifecycle/error logs so activation can never die silently.
  - Added bounded `setTimeout` backoff (`150ms, 400ms, 1000ms, 2000ms`) after the initial 8 rAF retries in `scheduleActivateBackoff()`.
  - Added `readThemeVarsFresh()` dark-canvas fallback (`html`/`body` computed `backgroundColor`, `lum < 0.25`) when `hasActiveCoreSheet(doc)` is true but `--noir-base-bg` is absent.
- **Multi-tab diagnostic capture visibility (`patch_noir_all.py`, `noir-diag-bar.js`):** `noirDiagGet` now reports `totalTabs` and `missedTabs` (with `lastError` / `no-payload` / `timeout` reasons), and the diagnostic bar displays `Logs: N (responded/total tabs)` when tabs are unreachable or suspended.
- **Dark-surface medium-gray legibility (`noir-enhance.js`):** Lowered `planText()`'s low-chroma crispness boost threshold from `>= 7:1` to `>= 4.5:1` on dark surfaces (`lum < 0.15`), lifting readable headings/counts (e.g. `Men's Persol Eyeglasses (65)`) above muddy dark-gray floors while leaving genuinely dim placeholders/disabled copy untouched.
- **Tests:** Added **Suite 23** covering all r29 fixes.

## [2026.3.2-r28] - 2026-12-23
### Fixed
- **Reverted `stage` / `merge` dark mats back to studio gray (regression fix from r27):** Restored `stage` to `#c4c8ce` (border `rgba(0,0,0,0.08)`) and `merge` to `#d8dce2` (border `rgba(0,0,0,0.08)`) across `noir-prepaint.js` (Stage-0 parity) and `noir-enhance.js` (`buildEnhanceCSS`, `applyVerdict`, `objectTile`, `setTimg`), keeping `neutral-pad` as `#2c2f36`. Dark eyewear frames no longer vanish into dark charcoal rectangles.
- **Diagnostic log capture integrity:**
  - Added `diagSrcTail(el)` (pathname filename only, no query string or PII, capped at 40 chars).
  - Fixed `setTimg()` and `flushWrites()` so `data-noir-timg` flips log resolved color value (`v`), `src` tail, author background (`ab`), and computed background (`cb`) instead of `null`.
  - Fixed `queueFg()` to log reason (`media` vs `contrast`), `ab`, and `cb`.
  - Scoped `flushWrites()` and `src-swap` dedup keys by transition (`from->to`) and `src` tail so distinct sibling images/elements aren't collapsed inside `DIAG_DEDUP_MS`.
  - Added deduplicated `img-skip` logging in `decide()` for visible `<img>` elements (`>= 80x80`) that land on `none-light` / `none`.
  - Added `diagSnapshot("pageshow")` (persisted bfcache restore) and `diagSnapshot("spa-nav")`.
  - Increased `noirDiagGet` cross-tab aggregation timeout in `patch_noir_all.py` from `1200ms` to `2000ms`.
- **Tests:** Updated Suite 14 and Suite 21 assertions for studio-gray mats and added **Suite 22** covering r28 studio-gray restoration, Stage-0 parity, and diagnostic log integrity.

## [2026.3.2-r27] - 2026-12-23

### Fixed
- **Light-gray `#c4c8ce` / `#d8dce2` hero product mats & OLED dark↔light flash on carousel swipe / variant switch** (`noir-enhance.js`, `noir-prepaint.js`): On Persol PDP (`ScreenRecording_12-23-2026 22-11-45_1.mov` + `noir-diag-www.persol.com-1798081939051.json`), `smart` mode painted huge light-gray `#c4c8ce` (`stage`) and `#d8dce2` (`merge`) rectangles over `#010101` OLED black, popping in 1.3–7.7s after init and flashing wildly against dark lifestyle slides (`3/6`) and the OLED-black Color Options modal. Switched `smart` mode `stage` default to OLED-native dark charcoal `#2c2f36` (`rgba(255,255,255,0.12)` inset ring) and `merge` to `#23262c` (`rgba(255,255,255,0.08)` inset ring) with exact Stage-0 parity in `noir-prepaint.js`, leaving explicit `studio-gray` / `light-pill` / `white-mat` / `neutral-pad` modes unchanged.
- **Sticky bottom bar `edge -> clear` flicker & semi-transparent `<input>` text** (`noir-enhance.js`): Preserved `edge` on `fixed`/`sticky` bars on dark themes while author bg is light (`>= 0.35`) and current bg is dark (`< 0.2`) (stopping `po-sticky-bottom-bar` from clearing `edge` at `t=1798081924866`); extended `planText()` opaque `fgAlpha = 1` guard to `isTextControl(el)` (stopping `<input>` `rgba(255,255,255,0.75)`).

### Tests & Verification
- Updated Suites 14/18/19/20 and added **Suite 21** to `run_jsc_v4_tests.js`.

---

## [2026.3.2-r26] - 2026-12-23

### Fixed
- **Transparent floating overlay pills (`SORT & FILTER`) over scrolled content** (`noir-enhance.js`): Added `floatingPillCtx(el, L)` checking `position: fixed`/`sticky` on `el` or up to 3 non-opaque ancestors plus `backdrop-filter`, raised `floatingPillGround()` alpha to `0.96`, and prevented `planSurface()` from replacing floating pills, fixed/sticky controls, `backdrop-filter` elements, or interactive controls lacking `--noir-o-bg` with `flat` (`background-color: transparent !important`).
- **White `lift`/`mark` polarity bug on dark themes** (`noir-enhance.js`): `planSurface()` no longer calls `liftToward(base, lum)` on light surfaces (`rgb(253, 253, 253)` stayed white when `lum < L(base)`). Skips emitting lifts when parent luminance `>= 0.4`, darkens light bases via `darkenToward(base, Math.min(lum, 0.25))`, and enforces a final polarity guard rejecting any `lift`/`mark` with luminance `> 0.35` on dark themes.
- **Stark `#ffffff` header bars and product tiles containing `<img>` on OLED black** (`noir-enhance.js`): Removed the blanket `img`/`picture` veto from `coreMissedSurface()` (preserving QR and `video`/`canvas`/`iframe`/`object`/`embed` vetoes) and invalidated/re-queued descendant `<img>` elements into `imageJobs` whenever `core-missed` darkens their container.
- **Spurious `theme-change` storm & `ab: null` thrash** (`noir-enhance.js`): Added `hasActiveCoreSheet(doc)` and stopped `onState("reload")` from wiping `themeKey = ""` when already active with `appliedKey`. Deferred `activate()`/`restyled()` re-plans during transient `sheet: false` windows, preserved `edge` on fixed/sticky buttons when `--noir-o-bg` is absent, and guarded `planImage()` from downgrading `invert`/`stage`/`merge` to `none-light` during a transient `sheet: false` flicker.
- **Semi-transparent foreground text on floating pills** (`noir-enhance.js`): `planText()` now emits opaque `alpha = 1` foreground text when `darkTheme` and `fg.a < 0.9` on a floating pill or lifted backdrop so scrolled content never bleeds through labels.

### Adversarial Review & Recursive Fix
- Hostile review of Pass 1 caught that `core-missed` descendant `<img>` re-queueing lacked a `qrLike()` skip and duplicate-job check (nested `core-missed` containers could enqueue duplicate `imageJobs` for the same `<img>` or disturb QR quiet zones); added both guards and tightened Suite 20.

### Tests & Verification
- Updated Suite 18/19 version checks to `2026.3.2-r26` and added **Suite 20** to `run_jsc_v4_tests.js`.

---

## [2026.3.2-r25] - 2026-12-23

### Fixed
- **Transient startup `disable()` tearing down shield & veil before `enable()`** (`tools/patch_core_engine.py` Patch 8, `noir-prepaint.js`): On `www.labcorp.com` and `patient.labcorp.com` (iOS Safari `27.3.1`), Core fired `disable()` with no permanent disabled reason and `nd: false` 8–33ms after init, stripping `#noir-prepaint-shield` and `#noir-prepaint-veil` just 9–35ms before `enable()`. Patch 8 now emits `nd` and `reason` on `disable()` and `destroy: !0` on `destroy()`; `noir-prepaint.js` holds shield/veil for a `350ms` grace window on transient `disable()` (cancelling immediately on `enable()`), releases immediately on permanent reasons (`alwaysOff`, `forceAlwaysDisabled`, `disabledUntilTimestamp`, `activeDarkMode`, `darkModeNotEnabled`, `nd`, `destroy`), delegates `window.__noirPrepaintRelease()` through `scheduleInactiveRelease()`, and re-checks `hasActiveNoirSheet()` inside `liftVeilAfterPaint()`'s second `rAF` and `120ms` timer.
- **Form-field & action-button dark text on transient white containers, dim headings & placeholder contrast** (`noir-enhance.js`): Guarded `planText()` from pinning `rgb(0, 0, 0) !important` onto form controls (`TEXTAREA`/`SELECT`/`INPUT`/editable), `BUTTON`/`role="button"` action controls, and elements inside gradient-backed containers (`bgHasGrad`) while their surface is still transiently white on dark themes; lifted low-chroma high-contrast (`>= 7`) dark text on OLED backgrounds (`bgLumNow < 0.15`) to `7.0` (normal) / `5.5` (large headings) instead of bare `4.5`/`3.0`; raised `::placeholder` to `#a3a3a3 !important` and added `!important` to `caret-color: #ffffff !important`.
- **`core-missed` ↔ `flat` ↔ `clear` surface thrash** (`noir-enhance.js`): `coreMissedSurface()` now returns `null` when its parent is already `lift` or `mark` and `contrastRatio(L.auth, P.auth) < 1.06`.

### Adversarial Review & Recursive Fix
- Hostile review of Pass 1 caught that `isTextControl(el)` alone missed `button.orbi-input__action` mic/history buttons inside `div.orbi-input` on `patient.labcorp.com`; extended the guard to `BUTTON`, `role="button"`, and `bgHasGrad` containers with zero hostname or class-name hacks.
- Verified `rgbToOklch` returns `{ L, C, H }`, `bgLumNow < 0.15` excludes `mark` backdrops (`~0.24`), and double invocation of `scheduleInactiveRelease()` is idempotent via `if (inactiveTimer) return;`.

### Tests & Verification
- Updated Suite 18 version check to `2026.3.2-r25` and added **Suite 19** to `run_jsc_v4_tests.js`.

---

## [2026.3.2-r24] - 2026-12-22

### Fixed
- **False native-dark bailout from `#noir-prepaint-veil` during load** (`tools/patch_core_engine.py`, Patch 23): `__noirMeasureDark` previously disabled `style.noir`, `style[data-noir-enhance]`, and `#noir-prepaint-shield`, but left `#noir-prepaint-veil` active. Measuring the dark veil caused Core to falsely classify light pages as native-dark, disable itself, and drop users onto white pages or Safari 27.3 Adaptive Dark Mode dark gray until refresh. `#noir-prepaint-veil` is now disabled during measurement.
- **Bare `<meta name="color-scheme" content="dark">` stand-down** (`tools/patch_core_engine.py`, Patch 5): Only explicit `"only dark"` short-circuits without measurement; bare `"dark"` is now verified through `__noirMeasureDark` so misconfigured light/UA-gray pages do not bypass OLED theming.
- **Stale poisoned `__noirNativeDarkV1` cache & premature `900ms` veil drop** (`noir-prepaint.js`, `noir-enhance.js`): Bumped the native-dark localStorage marker from `"1"` to `"2"` (auto-clearing poisoned `"1"` entries from earlier builds) and raised the `liftVeilAfterPaint()` fallback ceiling from `900ms` to `2400ms` (still lifting in 2 rAFs immediately once `hasActiveNoirSheet()` is true).
- **All-tab diagnostic log aggregation & fan-out** (`patch_noir_all.py`, `noir-diag-bar.js`): `noirDiagGet` now queries all open tabs (`chrome.tabs.query({}, ...)`) with a bounded `1200ms` timeout so frozen/suspended tabs never hang export, tags every entry with `tabId` and `host`, sorts chronologically (capped at 900 merged entries), and fans out `noirDiagClear` / `noirDiagSetEnabled` to all open tabs.

### Tests & Verification
- Updated Suite 16 (`2400ms` veil ceiling) and added **Suite 18** to `run_jsc_v4_tests.js`.

---

## [2026.3.2-r23] - 2026-12-21

### Fixed
- **iOS Share Sheet transient user activation & `AbortError` clipboard clobber** (`noir-diag-bar.js`): Prefetched `lastPayload` inside `refresh()` so tapping **Export JSON** on iOS/iPadOS calls `navigator.share(...)` synchronously inside the click handler (preserving WebKit transient user activation across extension IPC), and ignored `AbortError` in `.catch()` so canceling the Share Sheet no longer overwrites the clipboard.
- **Stale `#noir-prepaint-veil` on remote `noirThemeMetaV1` update** (`noir-prepaint.js`): Synced `veilAllowed` / `veilWanted` and removed or rebuilt `#noir-prepaint-veil` alongside `#noir-prepaint-shield` when remote theme metadata arrives before Core activates.
- **bfcache `pageshow` diagnostic visibility** (`noir-prepaint.js`): Emitted `diagPre("pageshow", ...)` on `ev.persisted === true` restores so bfcache flashes can be distinguished from cold loads in exported JSON logs.

### Tests & Verification
- Added **Suite 17** to `run_jsc_v4_tests.js`.

---

## [2026.3.2-r22] - 2026-12-21

### Fixed
- **iOS Safari 27.3 `Export JSON` opening blank `safari-web-extension://<uuid>` tab** (`noir-diag-bar.js`): On iOS/iPadOS, triggering `<a download>` on a `blob:` URL inside a WebExtension popup opens a dead tab instead of downloading. Added `isIOSLike` detection to use the native **Share Sheet** (`navigator.share({ files: [new File(...)] })` for **Save to Files** / AirDrop / Copy) with automatic clipboard fallback; desktop macOS keeps Blob downloads.
- **Cold-load white flash & early veil lift before Core paints** (`noir-prepaint.js`): Pinned `html, body` background-color inside `#noir-prepaint-shield` (previously `:root` only), and updated `liftVeilAfterPaint()` to wait for a real non-empty active `style.noir` sheet (+ 2 rAFs, capped at 900ms) instead of blindly stripping the veil after 2 rAFs while Core's non-persistent iOS background page is waking up.
- **Prepaint timing visibility & `activate` log spam** (`noir-prepaint.js`, `noir-enhance.js`): Wired `window.__noirDiagPush` calls (`init`, `core-state`, `veil-removed`, `verify-release`) so the next on-device log export captures exact prepaint/Core/ADM handover timing, and gated `diagSnapshot("activate")` on `!wasActive || changed` so repeated `startObservers()` runs (like the 12x burst on `patient.nimblerx.com`) stop flooding the log.

### Tests & Verification
- Added **Suite 16** to `run_jsc_v4_tests.js`.

---

## [2026.3.2-r21] - 2026-12-20

### Fixed
- **Collection grid `#ffffff` cards vs. PDP `stage` mismatch** (`noir-enhance.js`): Fixed `kindByFormat()` discarding `gridSlot() === "product"` whenever `productContext()` was `false` (collection pages without `og:type="product"` or `schema.org/Product` microdata), and extended `gridSlot()` to recognize 2-column mobile product rows (`same === 1 && priced >= 1`).
- **PDP hero tile inconsistency & double-dimmed swatches** (`noir-enhance.js`, `noir-prepaint.js`): Allowed large product heroes (`> 45%` of viewport) classified as `stage`/`merge` to keep their tile consistently even with overlaid badges/counters (`1 / 7`, `2 / 7`, `TRY THEM ON`), triggered media-copy re-scans in `setTimg()` on `stage`/`merge` transitions (not just `plate`), and removed redundant `brightness(0.92)` / `brightness(0.90)` double-dimming when composing `var(--noir-img-filter, none)` (exact Stage-0 parity).
- **Badge flip & dim text during scroll** (`noir-enhance.js`): Debounced `rec.bgLost` latching in `layerOf()` (requires 2 consecutive non-scrolling mismatches instead of permanently latching on a single transient scroll/restyle frame), and enforced plain AA contrast in `planText()` when text sits on our own lifted surfaces (`coreMissedSurface` / `darkBandTone` / `floatingPillGround`).
- **Transparent sticky/fixed outlined pill** (`noir-enhance.js`): Added `floatingPillGround()` in `planSurface()` to give transparent/translucent sticky or fixed compact interactive pills (`SORT & FILTER`) an opaque/near-opaque theme-matched ground (`rgba(bg, 0.94)` via `data-noir-surface="lift"` — zero new `DATA_ATTRS`), and extended `el_isPill()` to recognize label spans inside outlined pill buttons.

### Added
- **Passive, 100% offline, zero-telemetry diagnostic log capture ring buffer** (`noir-prepaint.js`, `noir-enhance.js`, `background.js`, `noir-diag-bar.js`): Bounded ring buffer (`DIAG_PRE_MAX = 80` in prepaint, `DIAG_MAX = 450` in enhance, `60` in background) with 500ms flip deduplication, zero `getComputedStyle` calls during scroll, and safe throwing-storage guards. Captures settings snapshots, lifecycle events (`src-swap`, `restyled`, `prefs-update`, `activate`), and verdict flips (`data-noir-timg`, `data-noir-surface`, `data-noir-scrim`, `data-noir-fg`). Added **Copy Log**, **Export JSON** (Blob download + iOS clipboard fallback), **Clear**, and **Capture** toggle inside `#noir-diag-bar`.

### Notes
- **Right-edge repeating black-and-white vertical stripe in `.mov` recording:** Verified via `ffprobe` (`884x1920`, HEVC `yuv420p10le`) and `PIL` pixel sampling that the stripe runs through the iOS status bar / Dynamic Island region outside Safari's web content viewport (absent from both `.heic` screenshots). It is an iOS Screen Recording capture artifact, not a Noir CSS issue.

### Tests & Verification
- Updated **Suite 14** stage/merge filter assertions and added **Suite 15** to `run_jsc_v4_tests.js`.

---

## [2026.3.2-r20] - 2026-12-20

### Fixed
- **Core `Images` dimming/grayscale inside `data-noir-timg` mats** (`tools/patch_core_engine.py`, `noir-enhance.js`, `noir-prepaint.js`): Exported `--noir-img-filter` on `:root` from Core Patch 4b when `this.imageFilter` is active (keeping `img:not([data-noir-timg]):not([data-noir-qr])` intact). Updated `matCSS()` (`studio-gray`, `light-pill`, `white-mat`, `neutral-pad`) and `plate` to `filter: var(--noir-img-filter, none) !important`, and composed `var(--noir-img-filter, brightness(1))` onto `invert`, `wash`, `stage`, `merge`, and `halo` with exact Stage-0 parity. QR codes (`[data-noir-qr="1"]`) remain `filter: none !important`.
- **Disabled-site prepaint flash** (`noir-enhance.js`, `noir-prepaint.js`): Added per-origin `__noirSiteDisabledV1` flag (written only when `onState("disable")` fires without `data-noir-native-dark="1"`, cleared on `onState("enable")` / `activate()`). When set, `noir-prepaint.js` skips `#noir-prepaint-shield`, `#noir-prepaint-veil`, and `color-scheme` meta injection while still installing the bridge/accessor so re-enabling works immediately.
- **Cross-origin `themeBg` cache invalidation** (`noir-enhance.js`, `noir-prepaint.js`): Added `chrome.storage.local.noirThemeMetaV1` (`{ themeBg, themeText, isLightTheme, updatedAt }`) synced on theme changes and via `storage.onChanged`, plus an `updatedAt`-gated read in `noir-prepaint.js` so switching themes globally updates stale per-origin `localStorage.__noirPrefsCacheV1` and `#noir-prepaint-shield` immediately.

### Tests & Verification
- Added **Suite 14** to `run_jsc_v4_tests.js` and updated `verify_all.py` Stage-0 `matCSS` parity expectation and `r20` targets.
- `python3 patch_noir_all.py && python3 verify_all.py` exited `0`: **ALL 14 JSC v4 SUITES PASSED**, fault injection OK, 9/9 JS syntax checks OK, Stage-0 parity OK, Core Patch contracts OK, 3-way SHA-256 parity OK, archive integrity OK, `codesign --verify --deep --strict` OK.

---

## [2026.3.2-r19] — 2026-12-20 (iPadOS Popup Platform Fix, DEFAULT_CONFIG Fallback, Active-Tab Isolation & CSP CSS Race Fix)

Triggered by live iPadOS Safari screenshot on `reddit.com` (popup showed only `<h1>Noir</h1>` on warm dark `#292825` macOS chrome with blank body below; Reddit stayed in its own built-in dark mode `#1a1a1b`). Audited by two independent fresh-context adversarial reviewers (`Saboteur` and `Blast-Radius Auditor`), and all confirmed CRITICAL/WARNING items were fixed in one pass.

### Fixed
- **iOS/iPadOS `CURRENT_PLATFORM` mismatch (`patch_noir_all.py`):**
  - `build_popup_js(existing_js_path, ios_target=False)` now patches module `8816` (`CURRENT_PLATFORM:"macOS"` → `CURRENT_PLATFORM:"iOS"`) **exclusively for the iOS `.ipa` bundle** while preserving `"macOS"` on macOS `Patched-Noir.app`.
  - Stops iPadOS/iPhone popups from receiving `#container.Mac.webExtension` (`width: 370px; height: 540px; overflow: hidden;` + `#292825` macOS background), Mac-only `showMultipleExtensionEnvironmentsWarning`, Mac-only keyboard-shortcut defaults, and skipped 800ms touch highlight delays.
- **Blank-popup resilience & null guards (`patch_noir_all.py`):**
  - Wrapped `WNConfigManager.loadConfig()` in `try/catch` and added `this.config||this.assignConfig(o)` (`DEFAULT_CONFIG` fallback) so failed native/storage config reads never leave `St.shared.config === undefined` (which previously caused `loadPageConfig()` to return early after `awaitConfig()` timed out while `finally` flipped `isReady = true`).
  - Guarded `ScopeSelect.methods.makePresentableURL` against `null`/`undefined`, guarded `ScopeSelect.computed.availableScopeLevels()` with `if(!this.tabURL||!this.tabURL.url)return[]`, and populated `globalConfig`/`resolvedConfig`/`themes` inside `loadPageConfig()` even when `!this.tabURL?.url`.
  - Updated `build_popup_html()` to use case-insensitive `re.subn(r'</body>', ..., flags=re.I)` with explicit failure if `</body>` is missing.
- **Active-tab URL leak & `CSP_BG_HANDLER` race (`patch_noir_all.py`, `noir-diag-bar.js`):**
  - Removed the blind tier-4 `chrome.tabs.query({}, ...)` fallback from `__noirFindActiveTab()` in `background.js` (which could leak an unrelated inactive tab's URL into the popup on iPadOS Stage Manager / Split View) and wrapped every nested async callback in `try/catch`.
  - Updated `sendMessageToActiveTab` in `background.js` to check `chrome.runtime.lastError` and guard `typeof a.id === "number"`.
  - Serialized `removeCSS` → `insertCSS` inside `CSP_BG_HANDLER` (waiting for `removeCSS`'s callback before calling `insertCSS`) so concurrent removal can no longer wipe the newly inserted sheet.
  - Added multi-tier `queryActiveTabUrl(cb)` (`active+currentWindow` → `active+lastFocusedWindow` → `active`, no blind all-tabs leak) in `noir-diag-bar.js` for both `refreshActiveHost()` and `loadAll()`.
- **Manifest version & permission hardening (`patch_noir_all.py`):**
  - `build_manifest()` now guarantees `"scripting"` in `permissions`, and iOS `manifest.json` version is updated from `"2026.3"` to `"2026.3.2"`.

### Added
- **Suite 13 in `run_jsc_v4_tests.js`:** verifies `background.js` active-tab isolation (never returns an unrelated inactive tab), `lastError` handling, serialized `removeCSS`→`insertCSS`, `popup.js` `DEFAULT_CONFIG` fallback + `ScopeSelect` guards + `loadPageConfig` fallback, and `noir-diag-bar.js` `queryActiveTabUrl`.
- **Expanded `verify_all.py`:** added `popup.js` and `background.js` to JSC syntax checks (now 9 files), added iOS IPA `manifest.json` order/`web_accessible_resources`/`"scripting"`/`version == "2026.3.2"` checks, and enforced `CURRENT_PLATFORM:"iOS"` in iOS `popup.js` vs `CURRENT_PLATFORM:"macOS"` in macOS `popup.js`.

### Verification
- `python3 patch_noir_all.py && python3 verify_all.py` → exit 0:
  - `13/13` JSC v4 suites + throwing `localStorage`/`sessionStorage` fault injection + 9-file JSC syntax OK.
  - Static contracts, `DATA_ATTRS <= 8`, Stage-0 parity, Core patch contracts, archive integrity (`iOS .ipa + macOS .zip`), `codesign --verify --deep --strict`, and `Patched-Noir.app` identity/dylib/entitlements OK.
  - 3-way SHA-256 parity across `Extension.appex`, `Mac Extension.appex`, and `Noir-2026.3.2-r19-Fixed-iOS.ipa`:
    - `noir-prepaint.built.js`: `2199e7f80fe7`
    - `noir-main-bridge.js`: `184d4936243d`
    - `noir-enhance.release.js`: `7b398d7b46fa`
    - `shared.js`: `050695194f5c`
    - `standalone.js`: `60280ce677dc`
    - `noir-diag-bar.js`: `faddc9b7de76`
  - Built deliverables: `/Applications/Patched-Noir.app` (`2026.3.2` build `379`), `Noir-2026.3.2-r19-Fixed-macOS.zip` (`12,999,578` B), `Noir-2026.3.2-r19-Fixed-iOS.ipa` (`15,475,969` B, copied to `~/Library/Mobile Documents/com~apple~CloudDocs/Downloads/Latest IPAs/`).
  - Verified all 8 `popup.js` `./assets/*.svg` references exist in the iOS IPA (`missing: []`).

### Known Gaps & Notes
- **Why `reddit.com` showed `#1a1a1b` instead of OLED black:** Reddit's native dark mode paints a dark canvas with light text, so Noir intentionally stands down when `ignoreBuiltInDarkMode` is `false` (default). Turn on **Ignore Dark Mode** per-site on `reddit.com` to force OLED black.
- **Live on-device check pending:** Reinstall `Noir-2026.3.2-r19-Fixed-iOS.ipa` on iPad via Feather and confirm the popup renders with full iPad width/layout and settings controls.
- Remaining architectural follow-up items from `r18` remain open (`Images` filter bypass on `[data-noir-timg]`, `enabled: false` prepaint veil caching, and cross-origin `__noirPrefsCacheV1` invalidation).

## [2026.3.2-r18] — 2026-12-19 (Shaded Cutout Auto-Adapt Studio Gray, Inline SVG Pill Guard, Zero-Flash Restyle & 9-Layer Matrix)

### Fixed
- **Shaded product cutouts in `Smart Auto-Adapt` (`noir-enhance.js`, `noir-prepaint.js`, `run_jsc_v4_tests.js`):**
  - `classify()` now returns `"stage"` instead of `"none-light"` for shaded product cutouts (e.g., Persol eyewear, watches, apparel, and swatches), so `Smart Auto-Adapt` no longer drops dark or tortoiseshell frames onto bare OLED black where contrast and color accuracy degrade.
  - Updated the `stage` CSS rule identically in both `noir-enhance.js` and `noir-prepaint.js` (Stage-0 parity) from near-black `#16181d` / `rgba(255,255,255,0.06)` / `filter: none` to muted studio gray `#c4c8ce` / `rgba(0,0,0,0.08)` / `filter: brightness(0.92)`.
  - Updated `objectTile(mode)` so `"smart"` returns `#c4c8ce`, `"light-pill"` `#e6e8ec`, `"white-mat"` `#ffffff`, `"neutral-pad"` `#2c2f36`, and `"halo"` `null` (no longer deriving near-black `#16181d` from `themeVars.bg`).
  - Updated `run_jsc_v4_tests.js` Suite 3 (`blackSunglasses`, `tortoiseSunglasses`, `navyGlasses` -> `"stage"`).
- **Inline `<svg>` navbar tall-pill regression (`noir-enhance.js`, `run_jsc_v4_tests.js`):**
  - Caught live on `apple.com/shop/buy-iphone` during `r17` Safari popup testing: explicit mat modes turned inline navbar `<svg>` glyphs (Apple logo, Search, Bag) into tall vertical gray/white rounded pills.
  - Updated `resolveTimg(kind, g, motion, mode, isSvg)` to reject opaque explicit mats when `eff === "none" && (kind !== "none-light" || isSvg)`. `applyVerdict(el)` now passes `isSvg` (`el.localName.toLowerCase() === "svg"`), and `__noirEnhance.resolveTimg` exposes the 5th argument.
  - Added `assert(R("none-light", null, false, m, true) === null, ...)` in `run_jsc_v4_tests.js` Suite 5.
- **Zero-flash same-theme restyle (`noir-enhance.js`):**
  - Changed `resetVerdicts(clearAttrs)` to strip `data-noir-timg` only when `clearAttrs === true` (`dropThemeState()` passes `true`); same-theme Core restyles (e.g., changing Background Images) keep existing attributes until re-planned regions update them.

### Changed
- Bumped release nomenclature from `2026.3.2-r17` to `2026.3.2-r18` across `patch_noir_all.py`, `verify_all.py`, `noir-enhance.js`, and packaged targets (`/Applications/Patched-Noir.app`, `Noir-2026.3.2-r18-Fixed-macOS.zip`, `Noir-2026.3.2-r18-Fixed-iOS.ipa`).

### 9-Setting Interaction & Conflict Matrix (Audit Snapshot)
- **Safari 27.3 Adaptive Dark Mode (ADM):** Core, prepaint, and enhance align on `color-scheme: "dark only"`. *Known gap:* `noir-prepaint.js` writes `meta[name="color-scheme"]` before Core confirms `Enabled Mode = Off` or `Auto` + light OS.
- **Enabled Mode (`Auto`/`On`/`Off`):** *Known gap:* `noir-prepaint.js` caches `__noirPrefsCacheV1` and `__noirNativeDarkV1` but not `enabled: false`, so disabled sites can briefly flash the dark veil before Core replies.
- **Theme (`Black`/`Dark`/`Sepia`/custom):** `antiSmear` pins `#010101` when `bgLum < 0.005`. *Known gap:* switching Theme does not invalidate per-origin `localStorage.__noirPrefsCacheV1` across other origins (1-frame old `themeBg` flash).
- **Theme Colors (`Dynamic`/`Default`/custom):** Fixed in `r18` so shaded cutouts stage on `#c4c8ce` instead of dropping onto OLED black.
- **Background Images (`Show`/`Hide`/`Dim`):** Fixed in `r18` (`resetVerdicts(false)` preserves existing `data-noir-timg` during same-theme restyles).
- **Images (`this.imageFilter`):** *Known architectural conflict:* Core Patch 4b emits `img:not([data-noir-timg]):not([data-noir-qr]) { filter: ${this.imageFilter}; }`, so matted images (`studio-gray`, `light-pill`, `white-mat`, `stage`, `merge`, `halo`) bypass Core's dimming/grayscale filter.
- **Default Mode (`smart` + 6 explicit modes):** Fixed in `r18` (shaded cutouts -> `stage` `#c4c8ce` in `smart`; inline `<svg>` UI glyphs protected from opaque mat pills).
- **Anti-Smear OLED (`#010101`):** Active for main document and Shadow DOM `:host` when `bgLum < 0.005`; `objectTile()` no longer derives `#16181d` from `themeVars.bg`.
- **Limit Blinding HDR Media (`hdrLimit`):** Emits `dynamic-range-limit: standard !important` on `img, video, picture, canvas` in `common` (applies on light/Sepia themes as well as dark).

### Tests & Verification
- `python3 patch_noir_all.py && python3 verify_all.py` -> exit 0:
  - `12/12` JSC v4 suites + throwing `localStorage`/`sessionStorage` fault injection + 7-file JSC syntax OK.
  - Static contracts, `DATA_ATTRS <= 8`, Stage-0 parity, Core patch contracts (`4b/4c/6/7/8/9/10/11/12/13/15/16/19/20 + QR`), archive integrity (`iOS .ipa + macOS .zip`), `codesign --verify --deep --strict`, and `Patched-Noir.app` identity/dylib/entitlements OK.
  - 3-way SHA-256 parity across `Extension.appex`, `Mac Extension.appex`, and `Noir-2026.3.2-r18-Fixed-iOS.ipa`:
    - `noir-prepaint.built.js`: `2199e7f80fe7`
    - `noir-main-bridge.js`: `184d4936243d`
    - `noir-enhance.release.js`: `7b398d7b46fa`
    - `shared.js`: `050695194f5c`
    - `standalone.js`: `60280ce677dc`
    - `noir-diag-bar.js`: `80306ef9fa66`
  - Built deliverables: `standalone.core.patched.js` (`1,358,978` B), `shared.js` (`265,669` B), `/Applications/Patched-Noir.app` (`2026.3.2` build `379`), `Noir-2026.3.2-r18-Fixed-macOS.zip` (`12,998,834` B), `Noir-2026.3.2-r18-Fixed-iOS.ipa` (`15,475,589` B, copied to `~/Library/Mobile Documents/com~apple~CloudDocs/Downloads/Latest IPAs/`).

### Known Gaps
- `r18` has not yet been live-verified in Safari (restarting Safari resets `Developer -> Allow unsigned extensions` and unchecks ad-hoc signed extensions). After re-enabling **Noir**, visually confirm `persol.com` eyeglasses on `#c4c8ce` studio gray under `Smart Auto-Adapt` and `apple.com/shop/buy-iphone` navbar `<svg>` icons without tall pills.
- Follow-up engineering backlog: apply `Images` dimming/brightness inside `data-noir-timg` mats (or separate mat fill from image filter), cache `enabled: false` to prevent prepaint dark-veil flashes on disabled sites, and invalidate cross-origin `__noirPrefsCacheV1` on theme changes.

## [2026.3.2-r17] — 2026-12-19 (Explicit Transparent-Image Mode Routing, Reliable Pref Relay, ADM Alignment & Dead-Code Removal)

### Fixed
- **Explicit user modes vs. `smart` auto-adapt (`noir-enhance.js`, `run_jsc_v4_tests.js`):**
  - Updated `resolveTimg()` so `eff !== "none"` gating applies only when `mode === "smart"`.
  - Explicit modes (`studio-gray`, `light-pill`, `white-mat`, `neutral-pad`, `halo`) now evaluate directly from transparent/cutout eligibility so static `none-light` shaded cutouts respond to user toggles while moving elements remain unboxed and non-eligible opaque images (`none`) stay untouched.
  - Updated `run_jsc_v4_tests.js` Suite 5 accordingly (replacing the old `R("none-light", ..., m) === null` lock-in).
- **Reliable pref delivery & re-application (`patch_noir_all.py`, `noir-diag-bar.js`, `noir-enhance.js`):**
  - Added a `noirEnhance` / `noirPrefsUpdated` (`relay: true`) relay in `background.js` (via `patch_noir_all.py`) that persists `noirCutoutPrefsV1` to `chrome.storage.local` and fans out updates to all tabs so changes never drop when the popup closes.
  - Updated `applyPrefsUpdate()` to track `pendingPrefsReapply` when `!active` and flush it on activation.
  - Updated `reapplyImageModes()` and `resetVerdicts()` to clear stale `data-noir-timg` attributes (resetting `rec.timg`/`rec.timgBg`) and trigger a fresh re-scan (`gen++; requeueNear(); schedule();`).
  - Synced per-origin `__noirPrefsCacheV1` on `applyPrefsUpdate()` and on empty `chrome.storage.local` loads to prevent stale cache drift.
  - Updated `noir-diag-bar.js` to display `This site (<host>)` and refresh `activeHost` live via `chrome.tabs.onActivated`, `chrome.tabs.onUpdated`, `focus`, and `visibilitychange`.
- **Core / Enhance / Safari 27.3 Adaptive Dark Mode alignment (`tools/patch_core_engine.py`, `noir-enhance.js`):**
  - Updated Core `_parseDeclaration` rewrites (`shared.js` / `standalone.js`) to emit `color-scheme: "dark only"` (matching `noir-prepaint.js` and `noir-enhance.js`).
  - Enabled `antiSmear` (`#010101`) for Shadow DOM `:host` variables alongside the main document while keeping the `html, body` pin scoped to `!isShadow`.

### Removed
- Removed all remaining dead SVG object filter and keying code from `noir-enhance.js`: `data-noir-koff` CSS/comments, `keyIO`/`keyedEls`/`keyWatch`/`onKeyScroll`/`onKeyEngage`, `buildObjectFilter`/`objectFilter`/`objectFilterGraph`/`objectLumRamp`, and `--noir-enh-key` (`INLINE_PROPS` now 7 entries; `DATA_ATTRS` remains 8).

### Changed
- Bumped release nomenclature from `2026.3.2-r16` to `2026.3.2-r17` across `patch_noir_all.py`, `verify_all.py`, `noir-enhance.js`, and packaged targets (`/Applications/Patched-Noir.app`, `Noir-2026.3.2-r17-Fixed-macOS.zip`, `Noir-2026.3.2-r17-Fixed-iOS.ipa`).

### Tests & Verification
- Added Suite 12 to `run_jsc_v4_tests.js`: E2E integration covering `noir-diag-bar.js` relay + host refresh, `background.js` relay & persistence, Core `dark only` + `DefaultIgnoredSelectors` exclusion, dead-code removal, and live `reapplyImageModes()` stale `data-noir-timg` clearing.
- `python3 patch_noir_all.py && python3 verify_all.py` -> exit 0:
  - `12/12` JSC v4 suites + throwing `localStorage`/`sessionStorage` fault injection + 7-file JSC syntax OK.
  - Static contracts, `DATA_ATTRS <= 8`, Stage-0 parity, Core patch contracts (`4b/4c/6/7/8/9/10/11/12/13/15/16/19/20 + QR`), and `codesign --verify --deep --strict` OK.
  - 3-way SHA-256 parity across `Extension.appex`, `Mac Extension.appex`, and `Noir-2026.3.2-r17-Fixed-iOS.ipa`:
    - `noir-prepaint.built.js`: `2abe0445d99a`
    - `noir-main-bridge.js`: `184d4936243d`
    - `noir-enhance.release.js`: `0eadadc93d4e`
    - `shared.js`: `050695194f5c`
    - `standalone.js`: `52f12570bc9c`
    - `noir-diag-bar.js`: `80306ef9fa66`
  - Built deliverables: `/Applications/Patched-Noir.app` (2026.3.2 build 379), `Noir-2026.3.2-r17-Fixed-macOS.zip` (`12,998,402` bytes), `Noir-2026.3.2-r17-Fixed-iOS.ipa` (`15,475,370` bytes, copied to `~/Library/Mobile Documents/com~apple~CloudDocs/Downloads/Latest IPAs/`).

### Known Gaps
- Live Safari toolbar popup toggle verification and the full 21-URL live sweep require Safari to reload the rebuilt `Extension.appex` (`Cmd+Q` -> reopen Safari).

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
