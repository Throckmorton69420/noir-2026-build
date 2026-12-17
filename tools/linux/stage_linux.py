"""Linux staging of Noir build outputs (no /Applications, no JSC, no codesign).
Regenerates the committed generated files from source exactly as patch_noir_all.py main() does, except background.js
and popup.js, whose upstream inputs live in /Applications/Noir.app: those get the r8 deltas applied to the r7 outputs.
Syntax is checked with `node --check` instead of JSC."""
import os, sys, json, subprocess, importlib.util, tempfile
B = sys.argv[1]
sys.path.insert(0, os.path.join(B, "tools"))
def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
pce = load("pce", os.path.join(B, "tools/patch_core_engine.py"))
pna = load("pna", os.path.join(B, "patch_noir_all.py"))
def node_check(js, name):
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False) as f: f.write(js); t = f.name
    r = subprocess.run(["node", "--check", t], capture_output=True, text=True); os.remove(t)
    if r.returncode: raise SystemExit(f"SYNTAX FAIL {name}: {r.stderr[:800]}")
    print(f"node --check OK: {name}")
rd = lambda p: open(os.path.join(B, p), encoding="utf-8").read()
def wr(p, s):
    open(os.path.join(B, p), "w", encoding="utf-8").write(s); print(f"wrote {p} ({len(s):,} B)")
st = pce.patch_core_js(rd("base_core/standalone.core.js"), "standalone.core.js")
sh = pce.patch_core_js(rd("base_core/shared.core.js"), "shared.core.js")
node_check(st, "standalone.core.patched.js"); node_check(sh, "shared.js")
wr("standalone.core.patched.js", st); wr("shared.js", sh)
pre = rd("noir-prepaint.js").replace('/*__NOIR_INLINE_BRIDGE__*/""', json.dumps(rd("noir-main-bridge.js")))
enh = pna.strip_dev_forensics(rd("noir-enhance.js"))
for n, s in [("noir-prepaint.built.js", pre), ("noir-enhance.release.js", enh), ("noir-enhance.js", rd("noir-enhance.js")), ("noir-main-bridge.js", rd("noir-main-bridge.js")), ("noir-diag-bar.js", rd("noir-diag-bar.js"))]: node_check(s, n)
wr("noir-prepaint.built.js", pre); wr("noir-enhance.release.js", enh)
sa = pna.build_standalone(st, pre, enh); node_check(sa, "standalone.js"); wr("standalone.js", sa)
# r8 deltas on the r7 generated background.js / popup.js
bg = rd("background.js")
r7_fb = 'l({tabId:e,allFrames:!0},{file:"dist/content/noir-prepaint.js"}).then(()=>l({tabId:e,allFrames:!0},{file:"dist/content/shared.js"})).then(()=>Promise.all([l({tabId:e,allFrames:!1},{file:"dist/content/main.js"}),l({tabId:e,allFrames:!0},{file:"dist/content/frame.js"})])).then(()=>l({tabId:e,allFrames:!0},{file:"dist/content/noir-enhance.js"})).catch(()=>{})'
if pna.FALLBACK_INJECT_JS not in bg:
    assert bg.count(r7_fb) == 1, "r7 fallback not found"
    bg = bg.replace(r7_fb, pna.FALLBACK_INJECT_JS, 1)
node_check(bg, "background.js"); wr("background.js", bg)
pj = rd("popup.js")
if pna.POPUP_PLATFORM_NEW not in pj:
    prev = pna.POPUP_PLATFORM_R8 if pna.POPUP_PLATFORM_R8 in pj else pna.POPUP_PLATFORM_OLD
    assert pj.count(prev) == 1, "popup 8816 not found"
    pj = pj.replace(prev, pna.POPUP_PLATFORM_NEW, 1)
node_check(pj, "popup.js"); wr("popup.js", pj)
pc = rd("popup.css"); i = pc.find("#noir-cutout-bar{")
wr("popup.css", (pc[:i].rstrip() if i != -1 else pc) + "\n" + pna.POPUP_CUTOUT_CSS.strip() + "\n")
