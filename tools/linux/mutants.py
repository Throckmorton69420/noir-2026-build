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
    r = subprocess.run([sys.executable, os.path.join(REPO, "tools/linux/compare_legibility.py"), out_dir] + (["--matrix"] if matrix else []),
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
        if B["black-green"][2:5] != [None, "visible", "key"]:
            out.append(f"{k} main before {B['black-green'][2:]}")
        if B["black-green.webp"][1:6] != ["stage", "1", "hidden", "none", "visible"]:
            out.append(f"{k} hidden slide before {B['black-green.webp'][1:]}")
        if A["black-green.webp"][2:5] != [None, "visible", "key"]:
            out.append(f"{k} slide after swipe {A['black-green.webp'][2:]}")
        if A["black-green"][2:6] != ["1", "hidden", "none", "visible"]:
            out.append(f"{k} main after swipe {A['black-green'][2:]}")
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
         check=("runner", "races", "dup", pred_leak), repeat=2),
    dict(name="r11-svgfill-textbox", tier="r11 svgFill hit test", file="noir-enhance.js",
         old="function svgFill(svg, under, inv, tr) {", new="function svgFill(svg, under, inv, tr) { tr = null;",
         check=("runner", "fixtures", "audit-r8", "legibility")),
    dict(name="r11-offscreen-image-jobs", tier="r11 batch 5 runSlice drain", file="noir-enhance.js",
         old="        if (first && imageJobs.length) { runImageJob(imageJobs.shift()); continue; }\n", new="",
         check=("runner", "matrix", "pdp-eyewear-black-", pred_not_settled)),
    dict(name="r11-light-theme-shape-copy", tier="r11 batch 5 planSvg", file="noir-enhance.js",
         old="    var copy = copyOver(svg, rect);", new="    var copy = themeVars.isLightTheme ? [] : copyOver(svg, rect);",
         check=("runner", "matrix", "media-copy", "legibility-matrix")),
    dict(name="r11-deepen", tier="r11 native-dark deepen", file="noir-enhance.js",
         old="    nativeDarkFlag(true);\n    var key = t.r", new="    nativeDarkFlag(true); deepStop(); return;\n    var key = t.r",
         check=("runner", "fixtures", "native-dark-grey", pred_not_deepened)),
    dict(name="r11-p25-runtime-scheme", tier="r8 Patch 25 (runtime)", file="tools/patch_core_engine.py",
         old="'color-scheme: ${this.theme.isDarkTheme?\"dark;color-scheme: dark only\":\"light only\"};'",
         new="'color-scheme: ${this.theme.isDarkTheme?\"dark\":\"light only\"};'",
         also=[("if(\"color-scheme\"==={prop_v}){out_v}=this.theme.isDarkTheme?\"dark only\":\"light only\";",
                "if(\"color-scheme\"==={prop_v}){out_v}=this.theme.isDarkTheme?\"dark\":\"light only\";")],
         check=("runner", "fixtures", "news-article", pred_scheme_not_only)),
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
         old="if(!(e=l()))return", new="return",
         check=("runner", "races", "iframes-xo-bg", pred_frames_nobg)),
    dict(name="r13-frame-core", tier="r13 shared.js in every frame (manifest) waits for frame.js to boot it", file="tools/linux/webkitgtk_harness.py",
         old='sh_all = os.environ.get("NOIR_SHARED_TOP_ONLY") is None', new="sh_all = False",
         check=("runner", "races", "iframes-xo-bg", pred_frames_nobg)),
    dict(name="r13-key-offscreen", tier="r13 keyed pictures out of view are not painted", file="noir-enhance.js",
         old="    keyWatch(el, !!keyVal);\n", new="    keyWatch(el, false);\n",
         check=("runner", "keyview", "kv-", pred_keyview)),
    dict(name="r13-key-reveal", tier="r13 a keyed picture is shown once it scrolls into view", file="noir-enhance.js",
         old="        if (entries[i].isIntersecting) { if (el.hasAttribute(\"data-noir-koff\")) el.removeAttribute(\"data-noir-koff\"); }\n",
         new="        if (entries[i].isIntersecting) { }\n",
         check=("runner", "keyview", "kv-", pred_keyview)),
    dict(name="r13-key-a11y", tier="r13 a keyed picture out of view stays in the accessibility tree", file="noir-enhance.js",
         old="{ filter: none !important; opacity: 0 !important; }", new="{ filter: none !important; visibility: hidden !important; }",
         check=("runner", "keyview", "kv-", pred_keyview)),
    dict(name="r14-art-sibling", tier="r14 copy in a sibling block over an art layer is judged against the art", file="noir-enhance.js",
         old="      if (sh) hosts.push(sh);\n", new="\n",
         check=("runner", "r14", "r14-tiles-xo", "copy-contrast")),
    dict(name="r14-art-late", tier="r14 CSS art that arrives after the first pass re-judges its copy", file="noir-enhance.js",
         old="\n    startArtWatch();", new="",
         check=("runner", "r14", "r14-tiles-xo", "copy-contrast")),
]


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
    _, suite, filt, pred = check
    detail = ""
    for i in range(repeat):
        out = tempfile.mkdtemp(prefix="mut-", dir="/tmp")
        r = sh([PY_WK, "tools/linux/noir_runner.py", suite, "--filter", filt, "--out", out], timeout=900)
        if pred == "copy-contrast":   # r14: copy judged on the rendered pixels against the page without Noir
            cc = sh([sys.executable, "tools/linux/copy_contrast.py", out])
            bad = [ln for ln in cc.stdout.splitlines() if ln.startswith("FAIL")]
            if "FAILS" not in cc.stdout:
                shutil.rmtree(out, ignore_errors=True)
                return False, "copy_contrast produced no verdict: " + (cc.stderr or "")[-300:]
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
            results.append((m["name"], m["tier"], "KILLED" if killed else "SURVIVED", detail))
        finally:
            for p, b in snap.items():
                open(os.path.join(REPO, p), "wb").write(b)
        print(results[-1], f"{time.time() - t0:.0f}s", flush=True)
    ok, _ = stage()
    clean = sh(["git", "diff", "--quiet", "--"] + GEN).returncode == 0
    print(f"\nrestored, restage ok={ok}")
    k = sum(r[2] == "KILLED" for r in results)
    print(f"{k}/{len(results)} killed")
    for r in results:
        print(f"  {r[2]:8} {r[0]:32} {r[1]:26} {r[3]}")
    json.dump(results, open(os.path.join(REPO, ".build", "mutants.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
