#!/usr/bin/env python3
"""Mutation check for the r8..r11 guards (Linux, cloud VM).

Each mutant undoes one guard in its source file, regenerates the release files (stage_linux.py) where the guard lives
in a source, runs the one check that should catch it, and restores every touched file byte-for-byte. A mutant is
KILLED when its check reports the defect the guard prevents; SURVIVED otherwise.

    python3 tools/linux/mutants.py [--only NAME[,NAME]] [--keep]

Checks:
  jsc            the 16 JSC suites (tools/linux/run_jsc_node.js) must fail
  static:<re>    a release file must still contain the guard (pure static guard, no runtime scenario in WebKitGTK)
  runner:...     a WebKitGTK runner job set; a predicate over its summary.json must find the defect
Evidence tier of a kill: [UNIT] for jsc/static, [WK] for runner.
"""
import json, os, re, shutil, subprocess, sys, tempfile, time

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PY_WK = "/usr/bin/python3.12"
# copy_contrast.py needs PIL, which only the system python3 has (r14 final run: every copy-contrast mutant "survived"
# because the check could not run). A check that cannot run is an ERROR, never a survivor.
PY_PIL = "/usr/bin/python3" if os.path.exists("/usr/bin/python3") else sys.executable
GEN = ["shared.js", "standalone.js", "standalone.core.patched.js", "noir-prepaint.built.js", "noir-enhance.release.js",
       "background.js", "popup.js", "popup.css"]


def leak_jobs(summary, flash_max=0.05):
    bad = []
    for k, v in summary.items():
        c = v.get("core") if isinstance(v, dict) else None
        if not isinstance(c, dict) or k.endswith("-off"):
            continue
        f = c.get("flash") or {}
        lg = c.get("light") or {}
        if (f.get("max") or 0) > flash_max or (lg.get("frac") or 0) > 0.05:
            bad.append(k)
    return bad


def pred_leak(s):
    return leak_jobs(s)


def pred_ipad_as_mac(s):
    return [k for k, v in s.items() if isinstance(v, dict) and "Mac" in ((v.get("popup") or {}).get("cls") or "")]


def pred_not_deepened(s):
    out = []
    for k, v in s.items():
        c = (v or {}).get("core") if isinstance(v, dict) else None
        if not isinstance(c, dict) or k.endswith("-off"):
            continue
        if c.get("htmlBg") not in ("rgb(0, 0, 0)", "rgb(1, 1, 1)") and not str(c.get("htmlBg", "")).startswith("oklch(0 "):
            out.append(f"{k} htmlBg={c.get('htmlBg')}")
    return out


def pred_scheme_not_only(s):
    out = []
    for k, v in s.items():
        c = (v or {}).get("core") if isinstance(v, dict) else None
        if isinstance(c, dict) and (c.get("core") or {}).get("active") and "only" not in str(c.get("htmlScheme")):
            out.append(f"{k} scheme={c.get('htmlScheme')}")
    return out


def pred_not_settled(s):
    return [k for k, v in s.items() if isinstance(v, dict) and v.get("settled") is False]


def pred_legibility_fail(out_dir, matrix=False):
    # r15: the comparator judges copy over media from the screenshots with PIL; under an interpreter without PIL those
    # elements were skipped silently (a mutant that only broke copy over media could pass).
    r = subprocess.run([PY_PIL, os.path.join(REPO, "tools/linux/compare_legibility.py"), out_dir] + (["--matrix"] if matrix else []),
                       capture_output=True, text=True)
    m = re.search(r"TOTAL failing elements: (\d+)", r.stdout)
    if not m:
        return ["comparator output not understood: " + r.stdout[-200:]]
    return [ln.strip() for ln in r.stdout.splitlines() if re.search(r"fail\s+[1-9]", ln)] if m.group(1) != "0" else []


def pred_frames_nobg(s):
    """r13: with the background failing or never answering, every frame still gets Core (the race settles: SETTLE_JS
    holds a frame without __noirCoreState as pending)."""
    jobs = [k for k in s if k.startswith("race-iframes-xo-bg") and isinstance(s[k], dict)]
    if len(jobs) < 3:
        raise RuntimeError(f"only {len(jobs)} background race jobs")
    return [k for k in jobs if s[k].get("settled") is not True]


def pred_frames_standalone(s):
    """r14 Patch 30: in the Mac bundle (standalone.js in every frame) a subframe whose tab-URL request fails or never
    answers still boots Core from its ancestors' URL (SETTLE_JS holds a frame without __noirCoreState as pending)."""
    jobs = [k for k in s if k.startswith("race-iframes-xo-standalone") and isinstance(s[k], dict)]
    if not jobs:
        raise RuntimeError("no standalone iframe race job")
    return [k for k in jobs if s[k].get("settled") is not True]


def pred_frames_reveal(s):
    """r14 defect 4: a zero-size frame shown after load (a modal, a lazy widget) boots Core and is dark: the revealed
    same-origin frame reports an active Core state and the run settles (SETTLE_JS holds a shown frame without Core)."""
    jobs = [k for k in s if k.startswith("r14-frames-reveal") and isinstance(s[k], dict)]
    if not jobs:
        raise RuntimeError("no frames-reveal job")
    bad = []
    for k in jobs:
        ex = (s[k].get("core") or {}).get("extra") or []
        f1 = ex[1] if len(ex) > 1 and isinstance(ex[1], dict) else {}
        if s[k].get("settled") is not True or not f1.get("cs"):
            bad.append(k)
    return bad


def pred_appext_config(s):
    """r14 Patch 31: in the macOS App Extension world a page whose first getConfig replies are lost still themes:
    Core is active on every appext-cfgdrop job (native-dark-grey stands down by design and is left out)."""
    jobs = [k for k in s if "-appext-cfgdrop" in k and "native-dark" not in k and isinstance(s[k], dict)]
    if not jobs:
        raise RuntimeError("no appext-cfgdrop job")
    return [k for k in jobs if not (((s[k].get("core") or {}).get("core") or {}).get("active"))]


def pred_kv_switch(s):
    """r14: after a theme switch no picture near view (on screen, inside the carousel's visible box)
    is left at opacity 0 by a hidden-off-screen mark from the old theme's watcher, and no picture that the new theme
    does not key keeps that mark anywhere on the page."""
    out, n = [], 0
    for k, v in s.items():
        if not k.startswith("kvts-") or not isinstance(v, dict):
            continue
        n += 1
        try: rows = json.loads((v.get("core") or {}).get("extra"))
        except Exception as ex:
            out.append(f"{k} no state ({ex})"); continue
        for r in rows:
            if r[4] and r[3] == 0: out.append(f"{k} {r[0]} hidden near view (timg={r[1]} koff={r[2]})")
            # a picture the new theme does not key carries no hidden-off-screen mark at all (it is never re-watched)
            elif r[2] is not None and r[1] != "stage": out.append(f"{k} {r[0]} left marked hidden (timg={r[1]} koff={r[2]})")
    if n < 2:
        return [f"kv-switch: only {n} jobs"]
    return out


def pred_keyview(s):
    """r13: keyed pictures out of view are not painted (no re-filtering off screen), and a keyed picture is shown,
    still keyed, once it scrolls into view. Expects the carousel state written by fixtures/keyview-xo.html."""
    out, n = [], 0
    for k, v in s.items():
        if not k.startswith("kv-") or not isinstance(v, dict):
            continue
        n += 1
        try:
            d = json.loads((v.get("core") or {}).get("extra"))
            B = {r[0]: r for r in d["before"]}; A = {r[0]: r for r in d["after"]}
        except Exception as ex:
            out.append(f"{k} no carousel state ({ex})"); continue
        # row: [file, data-noir-timg, data-noir-koff, painted, filter, visibility (accessibility tree)]
        # r14: before the carousel is touched only the slide in view is painted (the next slide's object filter costs a
        # full run per scroller repaint); a swipe arms the carousel and shows the slides within one width of the visible
        # box in the same task as the scroll, so no frame shows an empty slide; slides two or more away stay hidden.
        SHOWN, HIDDEN = [None, "visible", "key"], ["stage", "1", "hidden", "none", "visible"]
        if B["black-green"][2:5] != SHOWN: out.append(f"{k} main before {B['black-green'][2:]}")
        if B["black-green.webp"][1:6] != HIDDEN: out.append(f"{k} next slide before touch {B['black-green.webp'][1:]}")
        if B["havana-w"][1:6] != HIDDEN: out.append(f"{k} far slide before {B['havana-w'][1:]}")
        if A["black-green.webp"][2:5] != SHOWN: out.append(f"{k} slide after swipe {A['black-green.webp'][2:]}")
        if A["havana-w"][2:5] != SHOWN: out.append(f"{k} new neighbour after swipe {A['havana-w'][2:]}")
        if A["black-green-w"][1:6] != HIDDEN: out.append(f"{k} far slide after swipe {A['black-green-w'][1:]}")
        if d.get("flash"): out.append(f"{k} {d['flash']} hidden-in-view slide frames during the swipe ({d.get('frames')} frames)")
        # r14: KEY_ARM_MS after the last swipe the carousel is disarmed: the slide in view stays, its neighbours hide again.
        R = {r[0]: r for r in d.get("rest") or []}
        if not R: out.append(f"{k} no rest state")
        else:
            if R["black-green.webp"][2:5] != SHOWN: out.append(f"{k} slide in view at rest {R['black-green.webp'][2:]}")
            if R["havana-w"][1:6] != HIDDEN: out.append(f"{k} neighbour at rest {R['havana-w'][1:]}")
        # r14 final: the page scrolls far down and back. A document scroll arms no clip, so only the observer can hide
        # the carousel slide while it is out of reach and show it again when the page returns (r13-key-reveal).
        P = d.get("page") or {}
        if not P.get("back"): out.append(f"{k} no page-scroll state")
        else:
            if P["deep"][2:5] != SHOWN: out.append(f"{k} deep picture after page scroll {P['deep'][2:]}")
            if P["away"][1:6] != HIDDEN: out.append(f"{k} slide out of page reach {P['away'][1:]}")
            if P["back"][2:5] != SHOWN: out.append(f"{k} slide after page returns {P['back'][2:]}")
    if n < 3:
        return [f"keyview: only {n} jobs"]
    return out


MUTANTS = [
    # ---- r8 ----
    dict(name="r8-p23-adm-scope", tier="r8 Patch 23", file="tools/patch_core_engine.py",
         old="'const off=[],mOff=[];let v=!1,lcv=1,adm=null;'", new="'const off=[],mOff=[];let v=!1,lcv=1;'",
         also=[("'if(!(hb0&&hb0[3]>.5)&&!(bb0&&bb0[3]>.5)&&!/dark/.test(cs0)&&!/dark/.test(mc||\"\")){adm=",
                "'let adm=null;if(!(hb0&&hb0[3]>.5)&&!(bb0&&bb0[3]>.5)&&!/dark/.test(cs0)&&!/dark/.test(mc||\"\")){adm=")],
         check="jsc"),
    dict(name="r8-p23b-pageconfig-guard", tier="r8 Patch 23b", file="tools/patch_core_engine.py",
         old="this.__noirNDLightAt=0,this.pageConfig&&this.updateState()?.catch?.(()=>{{}}),this.rootContainer?.enforce?.())}}\", patched, 1)",
         new="this.__noirNDLightAt=0,this.updateState()?.catch?.(()=>{{}}),this.rootContainer?.enforce?.())}}\", patched, 1)",
         check="jsc"),
    dict(name="r8-p25-dark-only", tier="r8 Patch 25", file="tools/patch_core_engine.py",
         old="'color-scheme: ${this.theme.isDarkTheme?\"dark;color-scheme: dark only\":\"light only\"};'",
         new="'color-scheme: ${this.theme.isDarkTheme?\"dark\":\"light only\"};'",
         check="jsc"),
    dict(name="r8-p26-generation", tier="r8 Patch 26", file="tools/patch_core_engine.py",
         old="'__ng===this.__noirGen&&this.enabled&&this.rootContainer?.enabled&&('",
         new="'(1)&&('",
         check="jsc"),
    dict(name="r8-bg-independent-steps", tier="r8 background fallback", file="background.js", restage=False,
         old='const s=(a,f)=>Promise.resolve().then(()=>l({tabId:e,allFrames:a},{file:"dist/content/"+f})).catch(()=>{});',
         new='const s=(a,f)=>l({tabId:e,allFrames:a},{file:"dist/content/"+f});',
         check="jsc"),
    dict(name="r8-popup-runtime-platform", tier="r8/r11 popup 8816", file="popup.js", restage=False,
         old='||(p==="MacIntel"&&c)?"iOS"', new='?"iOS"',
         check=("runner", "popup", "ipad0", pred_ipad_as_mac)),
    dict(name="r8-popup-initializing-opacity", tier="r8 popup.css", file="popup.css", restage=False,
         old="[v-cloak]{opacity:0}", new="[v-cloak]{opacity:0}#container.Mac.webExtension.initializing{opacity:0}",
         check=r"static:!#container\.Mac\.webExtension\.initializing\{opacity:0\}@popup.css"),
    # ---- r11 ----
    dict(name="r11-nd-gate-L05", tier="r11 Patch 23 gate", file="tools/patch_core_engine.py",
         old="lcv<.05&&innerWidth>0", new="lcv<.0035&&innerWidth>0",
         check="jsc"),
    dict(name="r11-veil", tier="r11 load veil", file="noir-prepaint.js",
         old="var veilAllowed = !cachedIsLightTheme && !isPlainText && !cachedNativeDark;",
         new="var veilAllowed = false;",
         check=("runner", "races", "cfgslow", pred_leak)),
    dict(name="r11-p27-handoff", tier="r11 Patch 27", file="tools/patch_core_engine.py",
         old="patched = patched.replace(_ho_old, '(this.destroy(!0),this.broadcastEvent(\"noir-destroyed\")', 1)",
         new="patched = patched.replace(_ho_old, '(this.destroy(),this.broadcastEvent(\"noir-destroyed\")', 1)",
         check="jsc"),   # r14: the race-dup light gap shows only when injections interleave (killed 4 of 6 runs); the JSC assert is exact
    dict(name="r11-svgfill-textbox", tier="r11 svgFill hit test", file="noir-enhance.js",
         old="function svgFill(svg, under, inv, tr) {", new="function svgFill(svg, under, inv, tr) { tr = null;",
         check=("runner", "r14", "r14-shape-copy", "copy-contrast", {"R14FX": "shape-copy"})),   # r14: the split promo bar (copy on each half of one SVG); audit-r8 never reached the hit test
    dict(name="r11-offscreen-image-jobs", tier="r11 batch 5 runSlice drain", file="noir-enhance.js",
         old="        if (first && imageJobs.length) { runImageJob(imageJobs.shift()); continue; }\n", new="",
         check=("runner", "matrix", "pdp-eyewear-black-", pred_not_settled)),
    dict(name="r11-light-theme-shape-copy", tier="r11 batch 5 planSvg", file="noir-enhance.js",
         old="    var copy = copyOver(svg, rect);", new="    var copy = themeVars.isLightTheme ? [] : copyOver(svg, rect);",
         check=("runner", "r14", "r14-shape-copy", "copy-contrast", {"R14FX": "shape-copy"})),   # r14: badges in sepia / custom-paper; media-copy's light cells passed without the judge
    dict(name="r14-svg-copy-floor", tier="r14 copy over media Noir changed meets the contrast floor itself (no 0.02 slack, 8-bit headroom)", file="noir-enhance.js",
         old='else if (smp.alt ? sc >= tgt : sc + 0.02 >= tgt) choice = "cur";\n      else if (sa + 0.02 < tgt && smp.alt) {\n        var ad = adaptiveContrastColor(fgCur, fgCur.a, bc, tgt + 0.05, true);',
         new='else if (sc + 0.02 >= tgt) choice = "cur";\n      else if (sa + 0.02 < tgt && smp.alt) {\n        var ad = adaptiveContrastColor(fgCur, fgCur.a, bc, tgt, true);',
         check=("runner", "r14", "r14-shape-copy", "copy-contrast", {"R14FX": "shape-copy"})),
    dict(name="r11-deepen", tier="r11 native-dark deepen", file="noir-enhance.js",
         old="    nativeDarkFlag(true);\n    var key = t.r", new="    nativeDarkFlag(true); deepStop(); return;\n    var key = t.r",
         check=("runner", "fixtures", "native-dark-grey", pred_not_deepened)),
    dict(name="r11-p25-runtime-scheme", tier="r8 Patch 25 (runtime)", file="tools/patch_core_engine.py",
         old="'color-scheme: ${this.theme.isDarkTheme?\"dark;color-scheme: dark only\":\"light only\"};'",
         new="'color-scheme: ${this.theme.isDarkTheme?\"dark\":\"light only\"};'",
         also=[("if(\"color-scheme\"==={prop_v}){out_v}=this.theme.isDarkTheme?\"dark only\":\"light only\";",
                "if(\"color-scheme\"==={prop_v}){out_v}=this.theme.isDarkTheme?\"dark\":\"light only\";")],
         check="jsc"),   # r15: runtime survives (enhance pins the root scheme too); the JSC string assert is exact
    # Patch 25 alone survives at runtime because enhance pins the root scheme too (two independent layers); the pair
    # must be needed together:
    dict(name="r11-p25+enhance-root-pin", tier="Patch 25 + enhance root pin", file="tools/patch_core_engine.py",
         old="'color-scheme: ${this.theme.isDarkTheme?\"dark;color-scheme: dark only\":\"light only\"};'",
         new="'color-scheme: ${this.theme.isDarkTheme?\"dark\":\"light only\"};'",
         also=[("if(\"color-scheme\"==={prop_v}){out_v}=this.theme.isDarkTheme?\"dark only\":\"light only\";",
                "if(\"color-scheme\"==={prop_v}){out_v}=this.theme.isDarkTheme?\"dark\":\"light only\";")],
         extra=[("noir-enhance.js", 'rootSel + " { color-scheme: dark !important; color-scheme: dark only !important;"',
                 'rootSel + " { color-scheme: dark !important;"')],
         check=("runner", "fixtures", "news-article", pred_scheme_not_only)),
    # ---- r12 ----
    # The enhance root pin on its own: a cross-origin sheet (Core cannot read or rewrite it) pins html:root light with more
    # specificity than Core's :root rule, so only the pin's !important keeps the scheme dark.
    dict(name="r12-enhance-root-pin", tier="r12 enhance root pin alone", file="noir-enhance.js",
         old='rootSel + " { color-scheme: dark !important; color-scheme: dark only !important;"',
         new='rootSel + " {"',
         check=("runner", "fixtures", "fx-scheme-xo", pred_scheme_not_only)),
    dict(name="r12-p28-owner", tier="r12 Patch 28 lifecycle owner", file="tools/patch_core_engine.py",
         old='OWNER_HELPER = "function __noirOwns(h){var o=window.__noirCoreOwner;return!o||o===h||!!o.destroyed}"',
         new='OWNER_HELPER = "function __noirOwns(h){return!0}"',
         check="jsc"),
    dict(name="r12-p28-disable-guard", tier="r12 Patch 28 disable() guard", file="tools/patch_core_engine.py",
         old="this.rootContainer?.disable();if(this.destroyed||!__noirOwns(this))return;window.__noirCoreState=",
         new="this.rootContainer?.disable();window.__noirCoreState=",
         check="jsc"),
    dict(name="r12-theme-switch-reset", tier="r12 enhance theme-switch reset", file="noir-enhance.js",
         old="    if (switched) dropThemeState(); else if (changed && active) resetVerdicts();",
         new="    if (changed && active) resetVerdicts();",
         check=("runner", "themeswitch", "tsw", "themeswitch")),
    dict(name="r12-media-io-reset", tier="r12 media re-judged after a theme switch", file="noir-enhance.js",
         old="    if (mediaIO) { try { mediaIO.disconnect(); } catch (_) {} mediaIO = newMediaIO(); }\n", new="",
         check=("runner", "themeswitch", "tsw", "themeswitch")),
    dict(name="r12-switch-queued-reset", tier="r12 regions waiting at a theme switch are planned again", file="noir-enhance.js",
         old="    regions.forEach(function (r) { r.gen = 0; r.queued = false; r.patch = null; });\n",
         new="    regions.forEach(function (r) { r.gen = 0; });\n",
         check=("runner", "ifstress", "ifs-01", "ifstress"), repeat=2),
    dict(name="r12-obj-morph-steps", tier="r12 object filter dilations are blur steps, not feMorphology", file="noir-enhance.js",
         old="    if (exact) return fe(doc, \"feMorphology\", { \"in\": inn, operator: \"dilate\", radius: r, result: out }, f);\n",
         new="    return fe(doc, \"feMorphology\", { \"in\": inn, operator: \"dilate\", radius: r, result: out }, f);\n",
         check="jsc"),
    dict(name="r12-obj-step-cap", tier="r12 at most 3 blur steps per dilation", file="noir-enhance.js",
         old="var k = Math.min(GROW_MAX_STEPS, Math.max(1, Math.ceil(r / GROW_STEP))),",
         new="var k = Math.max(1, Math.ceil(r / GROW_STEP)),", check="jsc"),
    dict(name="r12-obj-soft-floor", tier="r12 a soft studio floor is backdrop for the opening", file="noir-enhance.js",
         old="fe(doc, \"feFuncA\", { type: \"linear\", slope: \"-10\", intercept: \"1.5\" }, fe(doc, \"feComponentTransfer\", { \"in\": \"W\", result: \"Wn\" }, f));",
         new="fe(doc, \"feColorMatrix\", { type: \"matrix\", \"in\": \"W\", values: ALPHA_NOT, result: \"Wn\" }, f);", check="jsc"),
    dict(name="r12-gray-dark-band", tier="r12 dark author band kept dark", file="noir-enhance.js",
         old="  function darkBandTone(el, L, p) {\n", new="  function darkBandTone(el, L, p) {\n    return null;\n",
         check=("runner", "matrix", "audit-r8", "legibility-matrix")),
    dict(name="r13-frame-local", tier="r13 a frame builds its own starter pack when the background is silent", file="frame.js",
         old="e=l();if(!e)return;", new="return;",
         check=("runner", "races", "iframes-xo-bg", pred_frames_nobg)),
    dict(name="r14-frame-empty", tier="r14 a frame whose background answers without a starter pack still gets Core", file="frame.js",
         old="e=t&&t.starterPack}catch(e){}", new="e=t&&t.starterPack;if(!e)return}catch(e){}",
         check=("runner", "races", "iframes-xo-bg", pred_frames_nobg)),
    dict(name="r14-p30-standalone-tab", tier="r14 Patch 30 a Mac-bundle subframe boots Core when the tab URL never comes", file="tools/patch_core_engine.py",
         old="if(u)return u;const h=/^https?:/i;", new="if(u)return u;throw 0;const h=/^https?:/i;",
         check=("runner", "races", "iframes-xo-standalone", pred_frames_standalone)),
    dict(name="r13-frame-core", tier="r13 shared.js in every frame (manifest) waits for frame.js to boot it", file="tools/linux/webkitgtk_harness.py",
         old='sh_all = os.environ.get("NOIR_SHARED_TOP_ONLY") is None', new="sh_all = False",
         check=("runner", "races", "iframes-xo-bg", pred_frames_nobg)),
    dict(name="r13-key-offscreen", tier="r13 keyed pictures out of view are not painted", file="noir-enhance.js",
         old="    keyWatch(el, !!keyVal);\n", new="    keyWatch(el, false);\n",
         check=("runner", "keyview", "kv-", pred_keyview)),
    dict(name="r13-key-reveal", tier="r13 a keyed picture is shown once it scrolls into view", file="noir-enhance.js",
         old="        if (show) { if (el.hasAttribute(\"data-noir-koff\")) el.removeAttribute(\"data-noir-koff\"); }\n",
         new="        if (show) { }\n",
         check=("runner", "keyview", "kv-", pred_keyview)),
    dict(name="r13-key-a11y", tier="r13 a keyed picture out of view stays in the accessibility tree", file="noir-enhance.js",
         old="{ filter: none !important; opacity: 0 !important; }", new="{ filter: none !important; visibility: hidden !important; }",
         check=("runner", "keyview", "kv-", pred_keyview)),
    dict(name="r14-key-neighbour", tier="r14 the slide next to the one in view stays shown (no empty frame on a swipe)", file="noir-enhance.js",
         old="    if (fresh.length) keyRejudge(fresh);\n", new="",
         check=("runner", "keyview", "kv-", pred_keyview)),
    dict(name="r14-key-release", tier="r14 a theme switch leaves no picture hidden by a dropped watcher", file="noir-enhance.js",
         old='    keyedEls.forEach(function (el) { try { if (el.hasAttribute("data-noir-koff")) el.removeAttribute("data-noir-koff"); } catch (_) {} });\n', new="",
         check=("runner", "themeswitch", "kvts-", pred_kv_switch),
         # r15: both callers (dropThemeState, teardownAll) run cleanRoot over the document and every tracked root, which
         # strips data-noir-koff (DATA_ATTRS) from every element keyedEls can hold; the line is a second layer with no
         # observable effect, so the mutant is equivalent and is not scored.
         equivalent="cleanRoot strips data-noir-koff in both callers"),
    dict(name="r14-art-sibling", tier="r14 copy in a sibling block over an art layer is judged against the art", file="noir-enhance.js",
         old="      if (sh) hosts.push(sh);\n", new="\n",
         check=("runner", "r14", "r14-tiles-xo", "copy-contrast")),
    dict(name="r14-art-late", tier="r14 CSS art that arrives after the first pass re-judges its copy", file="noir-enhance.js",
         old="\n    startArtWatch();", new="",
         check=("runner", "r14", "r14-tiles-xo", "copy-contrast")),
    dict(name="r14-grid-veto", tier="r14 product photos under a label are keyed like their grid neighbours", file="noir-enhance.js",
         old='    if (over && kind !== "stage" && kind !== "merge") kind = "none";', new='    if (over) kind = "none";',
         check=("runner", "r14", "r14-plp-xo", "grid-consistent")),
    dict(name="r14-key-label", tier="r14 copy over a keyed tainted photo is judged against the keyed ground", file="noir-enhance.js",
         old='krec && krec.timg === "stage" ? keyBackdrop(M) : null;', new='null;',
         check=("runner", "r14", "r14-plp-xo", "copy-contrast")),
    dict(name="r14-key-model", tier="r14 copy over a keyed photo read through Safari's pixel path is judged on the ground the object filter paints (light low-chroma ramp, un-matte), not on the file", file="noir-enhance.js",
         old="var ks = s0 * (1 - c);", new="var ks = 0;",
         check=("runner", "r14", "r14-plp-xo", "copy-contrast", {"NOIR_PIXELS": "extension"})),
    dict(name="r14-frame-reveal", tier="r14 defect 4 a zero-size frame boots Core when it is shown after load", file="frame.js",
         old='window.addEventListener("resize",a)', new='0',
         check=("runner", "r14", "r14-frames-reveal", pred_frames_reveal)),
    dict(name="r14-p31-config-resend", tier="r14 Patch 31 a lost App Extension config reply no longer leaves the page unthemed", file="tools/patch_core_engine.py",
         old="k++<4&&setTimeout(q,600*k)", new="0",
         check=("runner", "races", "appext-cfgdrop", pred_appext_config)),
    dict(name="r14-key-armed-reach", tier="r14 a carousel's hidden neighbour slide is not painted until the carousel is touched", file="noir-enhance.js",
         old="k = keyArmed.has(a) ? 1 : 0", new="k = 1",
         check=("runner", "keyview", "kv-", pred_keyview)),
    dict(name="r14-key-scroll-arm", tier="r14 a swipe shows the next slide in the scroll event itself (no empty frame)", file="noir-enhance.js",
         old='  document.addEventListener("scroll", onKeyScroll, { passive: true, capture: true });\n', new="",
         check=("runner", "keyview", "kv-", pred_keyview)),
    dict(name="r14-p34-border-floor", tier="r14 Patch 34 a border keeps min(its own contrast, 3.2:1) on dark themes (CSS navy ring)", file="tools/patch_core_engine.py",
         old="Math.min(3.2,1.05/(Y0+.05))", new="0",
         check=("runner", "r14", "r14-rings", "rings")),
    dict(name="r14-e3-ring-rule", tier="r14 E3 an opaque photo is keyed only when a uniform light backdrop surrounds its perimeter (lifestyle slide in a product gallery)", file="noir-enhance.js",
         old="return st.ringBg >= RING_STUDIO && st.ringDev <= 0.03 && st.inkShare", new="return st.inkShare",
         check=("runner", "r14", "r14-gal", "gallery", {"NOIR_PIXELS": "extension"})),
    dict(name="r14-e3-opaque-merge", tier="r14 E3 a readable opaque photo is keyed only when mergeable (lifestyle slide in a product gallery)", file="noir-enhance.js",
         old='return mergeable(st) ? "merge" : "none-light";', new='return "merge";',
         check=("runner", "r14", "r14-gal", "gallery", {"NOIR_PIXELS": "extension"})),
    dict(name="r15-deep-light", tier="r15 see-through openings (clear demo lenses) are not a light object surface (persol variant thumbnails)", file="noir-enhance.js",
         old="st.deepLight <= 0.15 && !isWash(st)", new="st.boxLight <= 0.3 && !isWash(st)",
         check=("runner", "r14", "r15-sw", "swatch", {"NOIR_PIXELS": "extension", "R14FX": "none", "R14GL": "0", "R14RG": "0"})),
    dict(name="r15-ring-studio", tier="r15 a tight studio crop (temples on the ring) is still a studio shot", file="noir-enhance.js",
         old="var RING_STUDIO = 0.8;", new="var RING_STUDIO = 0.9;",
         check="jsc"),
    dict(name="r15-deep-light-white", tier="r15 a white object's light area inside its box keeps it from being keyed (white sneaker)", file="noir-enhance.js",
         old="st.deepLight <= 0.15 && !isWash(st)", new="!isWash(st)",
         check="jsc"),
    dict(name="r15-shadow-edge", tier="r15 a surface separated only by its shadow keeps an edge on a black page (torture #9/#11)", file="noir-enhance.js",
         old='want = "edge"; val = themeVars && themeVars.text ? "color-mix(in srgb, " + themeVars.text + " " + (ia ? 34 : 20)', new='want = null; val = themeVars && themeVars.text ? "color-mix(in srgb, " + themeVars.text + " " + (ia ? 34 : 20)',
         check=("runner", "oled42", "o42-oled-torture", "oled42", {"O42FX": "oled-torture"})),
    dict(name="r15-elevation-oklch", tier="r15 hasElevation reads Core's oklch() shadow colours", file="noir-enhance.js",
         old="var c = parseColor((sh.match(/(?:rgba?|hsla?|oklch|oklab|lch|lab|color)\\([^)]*\\)|#[0-9a-f]{3,8}/i)", new="var c = parseColor((sh.match(/rgba?\\([^)]*\\)|#[0-9a-f]{3,8}/i)",
         check=("runner", "oled42", "o42-oled-torture", "oled42", {"O42FX": "oled-torture"})),
    dict(name="r15-dark-swatch-ring", tier="r15 a near-black colour swatch keeps its ring (torture #27)", file="noir-enhance.js",
         old="(!(themeVars && themeVars.isLightTheme) && relativeLuminance(blend(L.authOwn, WHITE)) < 0.04))", new="false)",
         check=("runner", "oled42", "o42-oled-torture", "oled42", {"O42FX": "oled-torture"})),
    dict(name="r15-brightness-ink", tier="r15 an author brightness(0) silhouette is drawn as light ink (torture #24)", file="noir-enhance.js",
         old='/brightness\\(\\s*0*(\\.0*)?%?\\s*\\)/.test(L.cs.filter || "") && !INVERT_RE', new='/brightnessX/.test(L.cs.filter || "") && !INVERT_RE',
         check=("runner", "oled42", "o42-oled-torture", "oled42", {"O42FX": "oled-torture"})),
    dict(name="r15-control-floor", tier="r15 an interactive fill keeps the 1.2:1 surface tier on a dark page (dashboard pill)", file="noir-enhance.js",
         old="? Math.max(Math.min(authD, 3), 1.2) : Math.min(authD, 3)) * 0.97) {", new="? Math.min(authD, 3) : Math.min(authD, 3)) * 0.97) {",
         check=("runner", "oled42", "o42-dashboard", "oled42", {"O42FX": "dashboard"})),
    dict(name="r15-nd-text-floor", tier="r15 text the author left below AA on its own dark design is lifted (native-dark floor)", file="noir-enhance.js",
         old="      ndTextFloor(e, c);\n", new="",
         check=("runner", "oled42", "o42-modern-css-xo", "oled42", {"O42FX": "modern-css-xo"})),
    dict(name="r15-thin-ink", tier="r15 thin glyph ink smeared by the sampler is looked at closer (MediaWiki math fallback SVG in Safari)", file="noir-enhance.js",
         old="if (st.opaqueShare < 0.02 && (nw > d.width * 1.9", new="if (false && (nw > d.width * 1.9",
         check=("runner", "r14", "r15-nm", "nightmare", {"NOIR_PIXELS": "extension"})),
    dict(name="r15-canvas-auth", tier="r15 copy over a canvas nobody read keeps the author's pairing (Stripe-style hero)", file="noir-enhance.js",
         old='} else if (M.tagName === "CANVAS" && M.hasAttribute("data-noir-canvas-adapt")) {', new='} else if (M.tagName === "CANVAS") {',
         check=("runner", "r14", "r15-nm", "nightmare", {"NOIR_PIXELS": "extension"})),
    dict(name="r15-label-surface", tier="r15 a light diagram node under its label is that label's surface on a dark theme (Mermaid)", file="noir-enhance.js",
         old="labelSurfaces(svg, !mediaUnder);", new="labelSurfaces(svg, false);",
         check=("runner", "r14", "r15-nm", "nightmare", {"NOIR_PIXELS": "extension"})),
    dict(name="r15-author-paints", tier="r15 an icon laid on a photo keeps its author paints (listing wishlist heart)", file="noir-enhance.js",
         old="authorPaints(svg, !!mediaUnder && !themeVars.isLightTheme);", new="authorPaints(svg, false);",
         check=("runner", "r14", "r15-nm", "nightmare", {"NOIR_PIXELS": "extension"})),
    dict(name="r15-csp-mirror", tier="r15 Noir's refused <style> text is mirrored into an adopted sheet on a strict-CSP page", file="noir-prepaint.js",
         old="if (ev && /^style-src/.test(ev.effectiveDirective || ev.violatedDirective || \"\")) cspStart();", new="if (false) cspStart();",
         check=("runner", "oled42", "o42-csp-lifecycle", "csp", {"O42FX": "csp-lifecycle"})),
    dict(name="r15-dim-copy", tier="r15 dark copy over unreadable media the theme dims is judged against the dimmed light ground (custom Navy Buy)", file="noir-enhance.js",
         old="if (dk0 < 0.97 && relativeLuminance(fgAuth) < 0.18)", new="if (false)",
         check=("runner", "matrix", "dim-copy-xo", "legibility-matrix")),   # r15b: tiles-xo Buy is now also held by the pill ground
    dict(name="r15-pill-unread", tier="r15 an outlined control on a picture whose pixels cannot be read gets a theme ground (tiles-xo Buy, tainted path)", file="noir-enhance.js",
         old="if (!smp && !scr.length && TL.authOwn.a < 0.05", new="if (false && !scr.length && TL.authOwn.a < 0.05",
         check=("runner", "oled42", "o42-tiles-xo", "oled42", {"O42FX": "tiles-xo"})),
    dict(name="r15b-scroll-quiet", tier="r15b no planning (style reads) while the page scrolls (benchmark #36)", file="noir-enhance.js",
         old="    if (scrollBusy()) {\n", new="    if (false) {\n",
         check=("runner", "oled42", "o42-general-classes", "oled42", {"O42FX": "general-classes"})),
    dict(name="r15b-pill-own-ground", tier="r15b a re-judged pill keeps its own ground (scrolled away and back)", file="noir-enhance.js",
         old="      if (ao.a < 0.03 && ownPillGround(E)) continue;\n", new="",
         check=("runner", "oled42", "o42-tiles-xo", "oled42", {"O42FX": "tiles-xo"})),
    dict(name="r15b-sticky-release", tier="r15b sticky copy over a passing picture is released once the scroll stops", file="noir-enhance.js",
         old="    if (stickyOver.size && lastScrollAt > stickyCheckAt) { try { recheckStickyCopy(); } catch (_) {} }\n", new="",
         check=("runner", "oled42", "o42-tiles-xo", "oled42", {"O42FX": "tiles-xo"})),
    dict(name="r14-p34-border-wire", tier="r14 Patch 34 is wired into WNColorMapper3.mapBorder", file="tools/patch_core_engine.py",
         old="f'__noirBorderFloor({_bm.group(5)},{_be},{_bt}.bgColorPole?.oklch)'", new="_bm.group(5)",
         check="jsc"),
    dict(name="r14-p32-property-rule", tier="r14 Patch 32 a token registered only with @property is mapped like a declared token", file="tools/patch_core_engine.py",
         old='case"CSSPropertyRule":', new='case"CSSPropertyRuleX":',
         check=("runner", "legibility", "modern-css", "legibility-matrix")),
    dict(name="r14-p33-text-gamut", tier="r14 Patch 33 mapped text is cut into sRGB (hue and lightness kept), not clipped per channel", file="tools/patch_core_engine.py",
         old="'x.C=fit(x.L,x.C);'", new="''",
         check="jsc"),
    dict(name="r14-p33-text-floor", tier="r14 Patch 33 text on a dark theme reaches 5:1 against the theme background (UA link on Gray)", file="tools/patch_core_engine.py",
         old='if(!b||!(b.L<.5)||!(x.L>b.L))return c;', new='if(!0)return c;',
         check=("runner", "matrix", "frame-reply-edge", "legibility-matrix")),
    dict(name="r14-letterbox", tier="r14 copy on a contained photo's empty bars is not copy over the photo", file="noir-enhance.js",
         old='b = imgContentRect(M, M.getBoundingClientRect());', new='b = M.getBoundingClientRect();',
         check=("runner", "r14", "r14-plp-xo", "copy-contrast")),
    dict(name="r14-editorial", tier="r14 an unpriced campaign photo in a priced product grid keeps its colours", file="noir-enhance.js",
         old='    if (slot === "editorial") return "none-light";', new='',
         check=("runner", "r14", "r14-plp-xo", "grid-consistent")),
    dict(name="r14-slot-words", tier="r14 a priced product tile is keyed whatever words its alt text carries", file="noir-enhance.js",
         old='if (slot !== "product" && docLike(img, src))', new='if (docLike(img, src))',
         check=("runner", "r14", "r14-plp-xo", "grid-consistent")),
]


def pred_grid_consistent(out_dir):
    """plp-xo: every product photo (data-cc-grid=product) gets one verdict across the grid, and editorial photos
    are never keyed. Reads the probe's img list from each r14-plp-xo job (not the off job)."""
    import glob as _g, json as _j
    bad = []
    for f in sorted(_g.glob(os.path.join(out_dir, "r14-plp-xo-*.json"))):
        if "-off-" in f: continue
        try: d = _j.load(open(f))
        except Exception: continue
        pr = d.get("extra") or (d.get("core") or {}).get("extra") or {}
        if isinstance(pr, str):
            try: pr = _j.loads(pr)
            except Exception: pr = {}
        ims = pr.get("imgs") or []
        prod = set(i[1] for i in ims if i[4] == "product")
        ed = [i for i in ims if i[4] == "editorial" and i[1] == "stage"]
        if len(prod) != 1 or ed: bad.append(os.path.basename(f) + " product=%s editorial-keyed=%d" % (sorted(map(str, prod)), len(ed)))
    return (not bad), "; ".join(bad[:4]) or "ok"


def pred_ifstress(out_dir):
    """Same-origin frame theming under randomized timing: every frame must end like the majority of its theme's runs
    (core theme, sheets, text colour, body, enhance marks, veil gone, enhance active)."""
    import glob as _g, collections as _c
    TH = ["defaultTheme", "black", "gray", "sepia", "custom-navy", "custom-paper"]
    K = lambda L: (L[1], L[2], L[5], L[6], L[13], L[14], L[15])
    rows, fin = [], _c.defaultdict(_c.Counter)
    for f in sorted(_g.glob(os.path.join(out_dir, "ifs-*.json"))):
        j = os.path.basename(f)[:-5]; th = [t for t in TH if "-" + t + "-" in j][0]
        try:
            L = json.loads(json.loads(json.load(open(f))["core"]["extra"])[-1][1]); k = K(L)
        except Exception:
            k = ("ERR",)
        rows.append((j, th, k)); fin[th][k] += 1
    if len(rows) < 50:
        raise RuntimeError("ifstress: only %d results" % len(rows))
    exp = {t: max([k for k in c if k[0] == "1:" + t] or [None], key=lambda k: c[k] if k else 0) for t, c in fin.items()}
    return [j for j, t, k in rows if k != exp[t]]


def pred_themeswitch(out_dir):
    """Every mid-page switch A->B must end exactly like a fresh load of B (frame core theme, frame text colour, frame body,
    enhance marks, enhance active; top html/body backgrounds)."""
    import glob as _g
    def last(d):
        try:
            ev = json.loads((d.get("core") or {}).get("extra")); L = json.loads(ev[-1][1]); return (L[1], L[5], L[6], L[13], L[15])
        except Exception as ex:
            return ("ERR", str(ex))
    top = lambda d: ((d.get("core") or {}).get("htmlBg"), (d.get("core") or {}).get("bodyBg"))
    R, bad = {}, []
    files = _g.glob(os.path.join(out_dir, "tsw*-*.json"))
    for f in files:
        j = os.path.basename(f)[:-5]
        if j.startswith("tsw-ref-"):
            d = json.load(open(f)); R[j[8:]] = (last(d), top(d))
    if len(R) < 6:
        raise RuntimeError("themeswitch: reference loads missing (%d of 6); the job filter must include tsw-ref-*" % len(R))
    # media-copy (tswm-*): the marks on the top page (copy over pictures, scrims, cutouts) must equal the fresh load's
    RM = {}
    for f in files:
        j = os.path.basename(f)[:-5]
        if j.startswith("tswm-ref-"):
            RM[j[9:]] = (json.load(open(f)).get("core") or {}).get("extra")
    for f in files:
        j = os.path.basename(f)[:-5]
        if j.startswith("tswm-") and not j.startswith("tswm-ref-"):
            if (json.load(open(f)).get("core") or {}).get("extra") != RM.get(j.split("-to-", 1)[1]):
                bad.append(j)
    for f in files:
        j = os.path.basename(f)[:-5]
        if j.startswith("tsw-ref-") or j.startswith("tswm-"):
            continue
        b = j.split("-to-", 1)[1]; d = json.load(open(f))   # tsw-* (switch at 2.5 s) and tswl-* (5.5 s, plan settled)
        if (last(d), top(d)) != R.get(b):
            bad.append(j)
    return bad


def sh(cmd, **kw):
    return subprocess.run(cmd, cwd=REPO, capture_output=True, text=True, **kw)


def stage():
    r = sh([sys.executable, "tools/linux/stage_linux.py", REPO])
    return r.returncode == 0, (r.stdout + r.stderr)[-600:]


def run_check(check, repeat=1):
    if check == "jsc":
        r = sh(["node", "tools/linux/run_jsc_node.js", "run_jsc_v4_tests.js", REPO])
        ok = "ALL 16 JSC v4 SUITES PASSED" in r.stdout
        tail = [ln for ln in (r.stdout + r.stderr).splitlines() if "FAIL" in ln or "Error" in ln][:3]
        return (not ok), "; ".join(tail) or "suites passed"
    if isinstance(check, str) and check.startswith("static:"):
        spec = check[len("static:"):]
        neg = spec.startswith("!")
        pat, fn = spec.lstrip("!").rsplit("@", 1)
        found = re.search(pat, open(os.path.join(REPO, fn), encoding="utf-8").read()) is not None
        killed = found if neg else not found
        return killed, f"pattern {'present' if found else 'absent'} in {fn}"
    _, suite, filt, pred = check[:4]
    env = dict(os.environ, **(check[4] if len(check) > 4 else {}))   # e.g. NOIR_PIXELS=extension (Safari's pixel path)
    detail = ""
    for i in range(repeat):
        out = tempfile.mkdtemp(prefix="mut-", dir="/tmp")
        r = sh([PY_WK, "tools/linux/noir_runner.py", suite, "--filter", filt, "--out", out], timeout=900, env=env)
        if pred == "copy-contrast":   # r14: copy judged on the rendered pixels against the page without Noir
            cc = sh([PY_PIL, "tools/linux/copy_contrast.py", out])
            bad = [ln for ln in cc.stdout.splitlines() if ln.startswith("FAIL ")]   # not the "FAILS n" total line
            if "FAILS" not in cc.stdout:
                shutil.rmtree(out, ignore_errors=True)
                return None, "copy_contrast produced no verdict: " + (cc.stderr or "")[-300:]
        elif pred == "rings":   # r14 final: thin rings and outline icons stay visible on dark themes (ring_check.py)
            rc = sh([PY_PIL, "tools/linux/ring_check.py", out])
            bad = [ln for ln in rc.stdout.splitlines() if ln.startswith("FAIL ")]
            if "FAILS" not in rc.stdout:
                shutil.rmtree(out, ignore_errors=True)
                return None, "ring_check produced no verdict: " + (rc.stderr or "")[-300:]
        elif pred == "gallery":   # r14 E3: a product gallery keys studio shots and shows a lifestyle photo as published
            gc = sh([PY_PIL, "tools/linux/gallery_check.py", out])
            bad = [ln for ln in gc.stdout.splitlines() if ln.startswith("FAIL")]
            if "FAILS" not in gc.stdout:
                shutil.rmtree(out, ignore_errors=True)
                return None, "gallery_check produced no verdict: " + (gc.stderr or "")[-300:]
        elif pred == "swatch":   # r15: colour-variant thumbnails keyed like the main photo (swatch_check.py)
            gc = sh([PY_PIL, "tools/linux/swatch_check.py", out])
            bad = [ln for ln in gc.stdout.splitlines() if ln.startswith("FAIL")]
            if "FAILS" not in gc.stdout:
                shutil.rmtree(out, ignore_errors=True)
                return None, "swatch_check produced no verdict: " + (gc.stderr or "")[-300:]
        elif pred == "csp":   # r15: a strict-CSP page renders dark (oled42 findings other than the bridge's H40 report)
            gc = sh([PY_PIL, "tools/linux/oled42_check.py", out])
            bad = [ln.strip() for ln in gc.stdout.splitlines() if ln.strip().startswith("FAIL") and "H40_CSP" not in ln]
            if "FAILS" not in gc.stdout:
                shutil.rmtree(out, ignore_errors=True)
                return None, "oled42_check produced no verdict: " + (gc.stderr or "")[-300:]
        elif pred == "nightmare":   # r15: Nightmare-tier reproductions (nightmare_check.py)
            gc = sh([PY_PIL, "tools/linux/nightmare_check.py", out])
            bad = [ln for ln in gc.stdout.splitlines() if ln.startswith("FAIL")]
            if "FAILS" not in gc.stdout:
                shutil.rmtree(out, ignore_errors=True)
                return None, "nightmare_check produced no verdict: " + (gc.stderr or "")[-300:]
        elif pred == "oled42":   # r15: the 42-assertion OLED benchmark (oled42_check.py) on the jobs of the filter
            gc = sh([PY_PIL, "tools/linux/oled42_check.py", out])
            bad = [ln.strip() for ln in gc.stdout.splitlines() if ln.strip().startswith("FAIL")]
            if "FAILS" not in gc.stdout:
                shutil.rmtree(out, ignore_errors=True)
                return None, "oled42_check produced no verdict: " + (gc.stderr or "")[-300:]
        elif pred == "grid-consistent":
            okg, msg = pred_grid_consistent(out)
            bad = [] if okg else [msg]
        elif pred in ("legibility", "legibility-matrix"):
            bad = pred_legibility_fail(out, pred == "legibility-matrix")
        elif pred in ("themeswitch", "ifstress"):
            try:
                bad = (pred_themeswitch if pred == "themeswitch" else pred_ifstress)(out)
            except RuntimeError as ex:      # an invalid check never counts as a kill
                shutil.rmtree(out, ignore_errors=True)
                return False, str(ex)
        else:
            try:
                s = json.load(open(os.path.join(out, "summary.json")))
            except Exception as ex:
                shutil.rmtree(out, ignore_errors=True)
                return False, f"runner failed: {ex} {r.stderr[-300:]}"
            try:
                bad = pred(s)
            except RuntimeError as ex:      # an invalid check never counts as a kill
                shutil.rmtree(out, ignore_errors=True)
                return False, str(ex)
        shutil.rmtree(out, ignore_errors=True)
        if bad:
            return True, f"run {i + 1}: " + ", ".join(map(str, bad[:4]))
        detail = f"{repeat} run(s) clean"
    return False, detail


def main():
    only = None
    if "--only" in sys.argv:
        only = set(sys.argv[sys.argv.index("--only") + 1].split(","))
    results = []
    for m in MUTANTS:
        if only and m["name"] not in only:
            continue
        if m.get("equivalent"):
            results.append((m["name"], m["tier"], "EQUIV", m["equivalent"]))
            print(results[-1], flush=True)
            continue
        path = os.path.join(REPO, m["file"])
        snap = {p: open(os.path.join(REPO, p), "rb").read() for p in set(GEN + [m["file"]] + [x[0] for x in m.get("extra", [])])}
        src = open(path, encoding="utf-8").read()
        if src.count(m["old"]) != 1:
            results.append((m["name"], m["tier"], "SKIP", f"anchor count {src.count(m['old'])}"))
            print(results[-1], flush=True)
            continue
        src = src.replace(m["old"], m["new"], 1)
        for o, n in m.get("also", []):
            if src.count(o) == 1:
                src = src.replace(o, n, 1)
        t0 = time.time()
        try:
            open(path, "w", encoding="utf-8").write(src)
            for xf, xo, xn in m.get("extra", []):
                xp = os.path.join(REPO, xf)
                xs = open(xp, encoding="utf-8").read()
                if xs.count(xo) == 1:
                    open(xp, "w", encoding="utf-8").write(xs.replace(xo, xn, 1))
            if m.get("restage", True):
                ok, log = stage()
                if not ok:
                    results.append((m["name"], m["tier"], "KILLED", "build refused: " + log.strip().splitlines()[-1]))
                    print(results[-1], flush=True)
                    continue
            killed, detail = run_check(m["check"], m.get("repeat", 1))
            results.append((m["name"], m["tier"], "ERROR" if killed is None else "KILLED" if killed else "SURVIVED", detail))
        finally:
            for p, b in snap.items():
                open(os.path.join(REPO, p), "wb").write(b)
        print(results[-1], f"{time.time() - t0:.0f}s", flush=True)
    ok, _ = stage()
    clean = sh(["git", "diff", "--quiet", "--"] + GEN).returncode == 0
    print(f"\nrestored, restage ok={ok}")
    k = sum(r[2] == "KILLED" for r in results)
    eq = sum(r[2] == "EQUIV" for r in results)
    print(f"{k}/{len(results) - eq} killed" + (f" ({eq} equivalent, not scored)" if eq else ""))
    for r in results:
        print(f"  {r[2]:8} {r[0]:32} {r[1]:26} {r[3]}")
    json.dump(results, open(os.path.join(REPO, ".build", "mutants.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
