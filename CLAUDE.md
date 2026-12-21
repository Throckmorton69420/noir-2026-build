# Noir 2026.3 Patched Build — Project Invariants

## Storage & Workspace Rule (Internal SSD Space Preservation)
- **Primary workspace:** Work off Google Drive first if a local Google Drive mount or Drive MCP is configured; otherwise work directly off the external SSD at `"/Volumes/Samsung PSSD T9 Media/Noir/noir-2026-build"` (1.3 TiB free vs. ~25 GiB free on the internal MacBook SSD).
- **Keep builds, archives, scratch files, and git history on the external SSD** (avoid writing build caches or archives to `/Users/shashankpandya/Downloads`). The only internal-SSD target is `/Applications/Patched-Noir.app`, which macOS Safari requires in `/Applications` to load the extensions.

## What This Repo Builds
Patched **Noir 2026.3** (build 377) Safari dark-mode extension unifying Core Noir (`WNHost`/`WNContainer`/`WNColorMapper3`/`WNImageManager`) with a zero-thrash 120Hz OLED & transparent-image engine across three targets:
1. macOS WebExtension: `/Applications/Patched-Noir.app/Contents/PlugIns/Extension.appex` (`shared.js`)
2. macOS App Extension: `/Applications/Patched-Noir.app/Contents/PlugIns/Mac Extension.appex` (`standalone.js`)
3. iOS/iPadOS unsigned `.ipa` (for Feather sideloading): `Noir-2026.3-Fixed-iOS.ipa` (`shared.js`)

## Source vs. Generated Files
- **Edit only source files:**
  - `tools/patch_core_engine.py` — 34 surgical Core Noir webpack patches (+ QR/protected-SVG, giant decorative watermark, own-plate SVG badge, and opaque-photograph guards; Patch 19 exposes author originals as `--noir-o-bg`/`--noir-o-fg` plus gradient images `--noir-o-bi` and borders `--noir-o-bd`, Patch 20 keeps author `mix-blend-mode` except multiply/darken/color-burn, Patch 21 makes the inline-style scan and declaration check realm-independent so frame/srcdoc documents keep their own Core's tags, Patch 22 themes append-only CSS-in-JS sheets incrementally, Patch 23 measures native dark after mount and stands Core down on already-dark pages, Patch 24 emits single-alias variable variants without a var() fallback, Patch 25 declares `dark only` on Core's root rule and `light only` on inverted PDFs against Safari 27.3 Adaptive Dark Mode, Patch 26 keeps `WNHost.enable()` from publishing an active state over a `disable()` that ran inside it, Patch 27 carries the author subtractive blend as `--noir-o-mbm`, Patch 28 lifecycle ownership, Patch 29 deferred subframe boot of shared.js, Patch 30 bounds a macOS subframe's native tab-URL wait with a local fallback, Patch 31 re-sends the macOS App Extension config request until a reply arrives, Patch 32 maps colour tokens registered only with `@property`, Patch 33 keeps mapped text inside sRGB and at 5:1 against a dark theme background, Patch 34 keeps a mapped border at min(its own contrast on white, 3.2:1) against a dark theme background) applied cleanly to `base_core/shared.core.js` and `base_core/standalone.core.js`.
  - `noir-prepaint.js` — `document_start` FOUC shield, r11 load veil (`#noir-prepaint-veil`: canvas background + light text on every element, in the `noir-floor` layer, lifted two frames after Core publishes `active:true`, dropped at once on stand-down/release; skipped under light themes, plain-text documents and origins flagged `__noirNativeDarkV1`), Stage 0 `img[data-noir-timg]` treatment CSS, inline `noir-main-bridge.js` loader, `window.__noirPrepaintRelease`.
  - `noir-main-bridge.js` — MAIN-world bridge (closed Shadow DOM, throttled incremental `__noir_cssom_mutated`, non-Noir `adoptedStyleSheets` identity diff, pastel WebGL canvas adaptation).
  - `noir-enhance.js` — v4 lazy engine (~2.6k lines, 7 attributes in `DATA_ATTRS`): Core CSS owns every colour; enhance decides only what CSS can't — text floor, transparent-image polarity (continuous pixel evidence → invert / author plate, one verdict per visual group via `resolveTimg`), motion guard (nothing boxed behind spinners incl. JS/WAAPI rotation), flattened author surfaces, text over media (re-judged on scroll idle when the media's dimming changes), small pseudo ink marks (`data-noir-ink`: author separation capped at 3:1, author paint and borders over media), CSS glyph images (url() icons / sprite logos / knockout text: hue-preserving invert only where their ink vanishes), decorative light washes dimmed, gradient swatches keep the author image. ≤300-element regions planned via IntersectionObserver near the viewport, post-paint read slices ≤2.8 ms, writes at slice end. `window.__noirCoreLifecycle`. r11 native-dark deepen pass (`data-noir-deep`): when Core stands down for a page's own dark mode (Patch 23, L < .05), only surfaces painted in the page's own canvas colour are taken to the theme's black; brand colours, controls and media keep the site's design.
  - `noir-diag-bar.js`, `SafariExtensionViewUserScript.js`, `patch_noir_all.py`, `verify_all.py`, `run_jsc_v4_tests.js` (JSC: colour maths, pixel classifier, verdict policy, modes, lifecycle), `test_webkit.swift`, `fixtures/general-classes.html` + `tools/bench/general_probe.js` (spinner / logo / sibling-group / text-over-media gate).
- **Continuity tracker:** `STATE.md` (verified state, next steps, debug aids) + local git history. Read it before starting work.
- **Read-only baselines (keep untouched):** `base_core/shared.core.js`, `base_core/standalone.core.js`, `Noir-iOS-base.ipa`.
- **Generated artifacts (do not hand-edit; rebuilt by `patch_noir_all.py`):** `shared.js`, `standalone.core.patched.js`, `standalone.js`, `noir-prepaint.built.js`, `noir-enhance.release.js`, `Noir-2026.3-Fixed-macOS.zip`, `Noir-2026.3-Fixed-iOS.ipa`.

## Exact Build & Verification Commands
Run sequentially from `"/Volumes/Samsung PSSD T9 Media/Noir/noir-2026-build"` (always quote paths containing spaces):
```bash
python3 patch_noir_all.py && python3 verify_all.py
```
- Always run `patch_noir_all.py` before `verify_all.py` if `.zip`/`.ipa` archives are absent (`verify_all.py` checks 3-way SHA-256 parity against the `.ipa` and `.zip`).
- Apple JavaScriptCore CLI: `/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc`.
- Real-WebKit gate (after the build, which syncs `/Applications/Patched-Noir.app`):
  `mkdir -p .build && swiftc -O test_webkit.swift -o .build/test_webkit && ./.build/test_webkit "$PWD"` → exit 0 = all gates pass; report in `.build/webkit_scorecard.json`.
- Legibility invariant (never less legible than without Noir), full settings matrix — 6 themes incl. custom dark+Dim Images and custom light × 7 transparent modes × antiSmear/hdrLimit — over `fixtures/*.html` + torture page (~15 min):
  `./.build/test_webkit --legibility full "$PWD"` (or `quick`, optional fixture-name filter) → report in `.build/legibility_report.json`. The default run includes the quick matrix.
- Live-site report (report-only, real network; Core's native `fetch` is emulated): `NOIR_LIVE_SETTLE_MS=5000 ./.build/test_webkit --live urls.txt "$PWD"` → `.build/live_report.json`; `NOIR_LIVE_FREEZE=1` disables CSS animations in both runs.
- **Legibility rule:** every text element's WCAG contrast with Noir must be ≥ min(contrast without Noir, 4.5 normal / 3.0 large). Fix regressions in `planTextContrast`/background modelling, never by special-casing fixtures.
- Page capture (replaces driving Safari): `python3 tools/capture.py URL_OR_FIXTURE …` → `.build/capture/<slug>/` (side_N.png without|with, summary.md, capture.json). Don't relaunch/drive the user's Safari: the unsigned extension needs their password after every launch.
- OLED audit (Gemini's oled-audit-suite auditor run differentially in real WebKit, report-only): `./.build/test_webkit --audit urls-nightmare.txt "$PWD"` → `.build/audit_report.json`. DOM-only: confirm text-over-image flags with `tools/capture.py`.
- Performance (report-only): `NOIR_STANDALONE=.build/standalone.dev.js ./.build/test_webkit --perf urls-perf.txt "$PWD"` → scroll p95 without/with Noir, engine slices, idle self-mutations.
- Deep crawl (report-only): `python3 tools/crawl.py .build/crawl/_seeds.txt --per-site 6 --menus --workers 4` → `.build/crawl/SUMMARY.md`; contact sheets: `python3 tools/triage.py .build/crawl/capture .build/crawl/triage`.
- Edge-case torture suite (11 graded cards, driven by `test_webkit`) (sibling folder on external SSD, quote path): `"/Volumes/Samsung PSSD T9 Media/Noir/Noir and Dark Reader/torture-test.html"` and `"/Volumes/Samsung PSSD T9 Media/Noir/Noir and Dark Reader/noir-audit-grader.js"`.

## Cloud (Linux) verification — evidence tier "verified in WebKitGTK" / "verified by static/unit check"
Run from the repo root on a Linux VM with WebKitGTK 4.1 (`python3.12` + gi) and Pillow (system `python3`):
```bash
python3 tools/linux/stage_linux.py "$PWD"                          # regenerate shared/standalone/prepaint/enhance/background/popup outputs
node tools/linux/run_jsc_node.js run_jsc_v4_tests.js "$PWD"       # the 16 JSC suites under Node (unit tier)
/usr/bin/python3.12 tools/linux/noir_runner.py fixtures --procs 7   # also: races | xo | popup | matrix | legibility | smoke
python3 tools/linux/compare_legibility.py /home/claude/wk/run       # on vs off; add --matrix for the 6x7 theme x mode matrix
python3 tools/linux/repack_r8.py "$PWD" R7_MAC_ZIP R7_IPA OUT_DIR  # Linux rcodesign repack of the .zip/.ipa bundles
```
These do **not** replace the macOS gates. Before shipping, on the Mac: `python3 patch_noir_all.py && python3 verify_all.py`
(Apple `jsc` syntax checks + 3-way SHA-256 parity), `codesign --verify --deep --strict /Applications/Patched-Noir.app`,
and `mkdir -p .build && swiftc -O test_webkit.swift -o .build/test_webkit && ./.build/test_webkit "$PWD"` (+ `--legibility full`).
Safari 27.3 Adaptive Dark Mode, live sites and on-device timing stay "unverified (requires native Safari/macOS/device)".

## Non-Negotiable Architecture Rules
- **Zero hostname hacks:** `location.hostname.includes(...)` or site-specific branching fails `verify_all.py` static contracts and breaks generalizability.
- **Zero CORS image re-fetches:** Never set `crossOrigin="anonymous"` to re-fetch tainted images; rely on the single reusable 64×32 canvas plus structural fallback.
- **Zero telemetry in release:** `patch_noir_all.py` strips `/*__NOIR_DEV_FORENSICS_START__*/.../*__NOIR_DEV_FORENSICS_END__*/` into `noir-enhance.release.js`.
- **120Hz ProMotion & iOS memory budgets:** Keep rAF slices `<= 3.2ms` (both `noir-enhance.js` at `2.8ms` and Core Noir `WNImageManager` at `3ms`), `SpeculativeMats = 0` (a transparent-image mat/pill is applied only from pixel evidence of vanishing ink — never pre-load or from product context; unreadable cross-origin pixels get the author's own backdrop colour as a plate, never a guessed mat), Core Noir scratch canvas capped at aspect-preserving `256×256` (256 KB), and free `sharedSampleCanvas` on `teardownAll`/`pagehide`.
- **Zero-gap prepaint handoff:** Release `#noir-prepaint-shield` in `WNHost.disable()`/`destroy()` only; on `enable()`, let `noir-enhance.js` inject `style[data-noir-enhance]` first and then remove the shield so cutouts never flash black for 1 frame. The load veil is lifted only after Core's sheet has painted (two rAF after `__noirCoreState.active===true`, 400 ms timer fallback for background tabs).
- **Theme & mode fidelity:** Support all Noir themes (`Black`, `Dark`, `Sepia`, `Gray`, custom), all 7 transparent-image modes (`smart`, `studio-gray`, `light-pill`, `white-mat`, `neutral-pad`, `halo`, `original`), `antiSmear` (`#010101`), `hdrLimit`, native `Dim Images`, and per-site disable.
- **Confirmation boundary:** Ask before uploading builds to external services or deleting non-temporary user files.

## Standing Changelog & Nomenclature Standard
- **Changelog:** Record every verified release/fix batch in reverse-chronological order in `CHANGELOG.md` using `<upstream_version>-r<revision>` (e.g., `2026.3-r11`) with root causes and exact verification metrics.
- **Git commits:** Use scoped conventional commits (`fix(enhance): ...`, `fix(core): ...`, `feat(bridge): ...`, `build(packaging): ...`, `test(jsc): ...`, `docs(changelog): ...`).
- **Core patches (`tools/patch_core_engine.py`):** Number patches sequentially (`Patch 1`..`Patch N`) and keep the file docstring and `CLAUDE.md` patch count synchronized.
- **Backups & release archives (external SSD only):** Keep baseline rollback at `"/Volumes/Samsung PSSD T9 Media/Noir/backups/Patched-Noir.app.bak"` (dated snapshots as `Patched-Noir.app.<YYYYMMDD-HHMM>.bak`), and package releases as `Noir-<upstream_version>-Fixed-macOS.zip` (with `ditto --norsrc`) and `Noir-<upstream_version>-Fixed-iOS.ipa`.
