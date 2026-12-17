#!/usr/bin/env python3
"""Parallel WebKitGTK verification runner (evidence tier: "verified in WebKitGTK").
  python3 tools/linux/noir_runner.py SUITE [--out DIR] [--procs N] [--filter SUBSTR] [--dist DIST]
Suites: smoke | fixtures | xo | races | popup | matrix | legibility | all
Assembles the shipped dist/ from the r7 bundle + repo outputs, serves fixtures on two origins (page A, CDN B with no
CORS headers), fans jobs out over N WebKitGTK processes, and writes OUT/summary.json + one PNG/JSON per job."""
import os, sys, json, subprocess, time, argparse, socket, glob, shutil
HERE = os.path.dirname(os.path.abspath(__file__)); REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
R7 = os.environ.get("NOIR_R7_DIST", "/home/claude/inputs/x/ipa/Payload/Noir.app/PlugIns/Extension.appex/dist")
ap = argparse.ArgumentParser(); ap.add_argument("suite"); ap.add_argument("--out", default="/home/claude/wk/run")
ap.add_argument("--procs", type=int, default=4); ap.add_argument("--filter", default=""); ap.add_argument("--dist", default="")
ap.add_argument("--jobs", default=""); a = ap.parse_args()
# the fixture server converts .webp/.avif routes with Pillow, which lives in the system python3, not the
# python3.12 that WebKitGTK's gi bindings need (r11: before this, every /fmt/ route 500'd silently).
SRV_PY = next((p for p in ("/usr/bin/python3", sys.executable) if subprocess.run([p, "-c", "import PIL"], capture_output=True).returncode == 0), sys.executable)
def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p
DIST = a.dist or os.path.join(a.out, "dist")
if not a.dist:
    subprocess.run([sys.executable, os.path.join(HERE, "assemble_dist.py"), REPO, R7, DIST], check=True, stdout=subprocess.DEVNULL)
PA, PB = free_port(), free_port()
srv = subprocess.Popen([SRV_PY, os.path.join(HERE, "xo_server.py"), REPO, DIST, str(PA), str(PB)], stdout=subprocess.PIPE)
srv.stdout.readline()
A = "http://127.0.0.1:%d" % PA
FIX = sorted(os.path.relpath(p, os.path.join(REPO, "fixtures"))[:-5] for p in glob.glob(os.path.join(REPO, "fixtures", "*.html")) + glob.glob(os.path.join(REPO, "fixtures", "gates", "*.html")))
THEMES = ["defaultTheme", "black", "gray", "sepia", "custom-navy", "custom-paper"]
MODES = ["smart", "studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original"]
BUILTIN = [{"textColor": "E8E6E3", "id": "defaultTheme", "backgroundColor": "111517", "name": "Dark", "imageStyle": {"brightness": 1, "grayscale": 0}, "invertIcons": True},
    {"textColor": "FFFFFF", "id": "black", "backgroundColor": "000000", "name": "Black", "imageStyle": {"brightness": 1, "grayscale": 0}, "invertIcons": True},
    {"textColor": "E1E0E1", "id": "gray", "backgroundColor": "494D4A", "name": "Gray", "imageStyle": {"brightness": 1, "grayscale": 0}, "invertIcons": True},
    {"textColor": "4B321F", "id": "sepia", "backgroundColor": "F6F0E4", "name": "Sepia", "imageStyle": {"brightness": 1, "grayscale": 0}, "invertIcons": False},
    {"textColor": "D6E2F5", "id": "custom-navy", "backgroundColor": "0B1426", "name": "Navy", "imageStyle": {"brightness": 0.8, "grayscale": 0.2}, "invertIcons": True},
    {"textColor": "2B2B2B", "id": "custom-paper", "backgroundColor": "FFFDF7", "name": "Paper", "imageStyle": {"brightness": 1, "grayscale": 0}, "invertIcons": False}]
def combo_settings(mode, i): return {"themes": BUILTIN, "noirEnhancePrefs": {"defaultMode": mode, "perSite": {}, "antiSmear": i % 2 == 0, "hdrLimit": i % 3 != 0}}
VPS = {"mac": ("1280x900", "mac"), "iphone": ("390x844", "iphone"), "ipad": ("820x1180", "ipad"), "ipadsplit": ("507x1180", "ipad")}
jobs = []
def J(id, url, **k):
    id = id.replace("/", "-"); k.update(id=id, url=url, out=os.path.join(a.out, id))
    if os.environ.get("NOIR_EXTRA") and "extra" not in k: k["extra"] = os.environ["NOIR_EXTRA"]  # debug: an expression evaluated in the probe
    jobs.append(k)
def fx(n, xo=False): return "%s/fixtures/%s.html%s" % (A, n, "?xo=1" if xo else "")
S = a.suite
if S in ("smoke",):
    J("smoke-pdp-iphone", fx("pdp-eyewear", True), vp="390x844", lazy=True, probes=["legibility"])
if S in ("fixtures", "all"):
    for n in FIX:
        for v in ("mac", "iphone"):
            vp, ua = VPS[v]; J("fx-%s-%s" % (n, v), fx(n), vp=vp, ua=ua, lazy=True, probes=["legibility"], **({"wait": 3.5} if n == "native-dark-dynamic" else {}))
            if n == "native-dark-dynamic": J("fx-%s-tolight-%s" % (n, v), fx(n) + "?toLight=1", vp=vp, ua=ua, probes=["legibility"], wait=4)
            J("off-%s-%s" % (n, v), fx(n), vp=vp, ua=ua, inject="off", probes=["legibility"])
if S in ("xo", "all"):
    for n in FIX:
        for v in ("iphone", "ipad", "mac"):
            vp, ua = VPS[v]; J("xo-%s-%s" % (n, v), fx(n, True), vp=vp, ua=ua, lazy=True, scroll=700)
if S in ("races", "all"):
    for n in [f for f in FIX if f in ("ecommerce", "news-article", "native-dark-grey", "app-dynamic", "slow-hydrate", "pdp-xo", "iframes-xo")]:
        for tag, kw in {"bgslow": {"bg": {"delay": 3000, "mode": "ok"}}, "bgfail": {"bg": {"delay": 0, "mode": "fail"}},
                        "bgnever": {"bg": {"mode": "never"}}, "cfgslow": {"cfgDelay": 2500}, "late": {"late": True},
                        "dup": {"dup": True}, "standalone": {"inject": "standalone"}, "page": {"world": "page"}, "base": {}, "off": {"inject": "off"}}.items():
            J("race-%s-%s" % (n, tag), fx(n, True), vp="390x844", wait=5, probes=["flash"], **kw)
if S in ("popup", "all"):
    for v, vp, ua in (("iphone", "390x700", "iphone"), ("ipad-pop", "375x620", "ipad"), ("ipad-split", "320x620", "ipad"), ("ipad0-pop", "420x620", "ipad0"), ("mac", "320x560", "mac")):
        for tag, bg in (("ok", {"delay": 30, "mode": "ok"}), ("slow", {"delay": 2500, "mode": "ok"}), ("fail", {"delay": 0, "mode": "fail"}), ("never", {"mode": "never"})):
            J("popup-%s-%s" % (v, tag), A + "/dist/popup/popup.html", kind="popup", vp=vp, ua=ua, bg=bg, wait=3, topUrl="https://www.ajronline.org/doi/full/10.2214/AJR.24.1")
if S in ("matrix", "legibility", "all"):
    for n in FIX:
        J("mx-off-%s" % n, fx(n), inject="off", vp="1280x2400", probes=["legibility"], wait=1.5)
        i = 0
        for t in THEMES:
            for m in (MODES if S != "legibility" else MODES[:1]):
                J("mx-%s-%s-%s" % (n, t, m), fx(n), vp="1280x2400", theme=t, settings=combo_settings(m, i), probes=["legibility"], wait=float(os.environ.get("MXWAIT","2.5"))); i += 1
if a.filter: jobs = [j for j in jobs if a.filter in j["id"]]
os.makedirs(a.out, exist_ok=True)
for f in glob.glob(os.path.join(a.out, "*.json")) + glob.glob(os.path.join(a.out, "*.png")): os.remove(f)
N = max(1, min(a.procs, len(jobs))); t0 = time.time(); procs = []
def run_batch(js, tag):
    n = max(1, min(N, len(js))); ps = []
    for k in range(n):
        spec = os.path.join(a.out, "_jobs%s%d.spec" % (tag, k))
        json.dump({"dist": DIST, "repo": REPO, "jobs": js[k::n]}, open(spec, "w"))
        ps.append(subprocess.Popen(["xvfb-run", "-a", "/usr/bin/python3.12", os.path.join(HERE, "webkitgtk_harness.py"), spec],
                                   stdout=open(os.path.join(a.out, "_log%s%d.txt" % (tag, k)), "w"), stderr=subprocess.STDOUT))
    for p in ps: p.wait()
def broken(j):   # harness failure, not a Noir verdict: no result, a load that never finished, or a probe of the wrong page
    try: d = json.load(open(j["out"] + ".json"))
    except Exception: return True
    return bool(d.get("timeout") or d.get("urlMismatch") or d.get("loadFail"))
run_batch(jobs, "")
for rnd in range(2):
    redo = [j for j in jobs if broken(j)]
    if not redo: break
    print("retry %d: %d jobs (timeouts / wrong page)" % (rnd + 1, len(redo)), flush=True)
    run_batch(redo, "r%d_" % rnd)
srv.terminate()
res = {}
for j in jobs:
    try: res[j["id"]] = json.load(open(j["out"] + ".json"))
    except Exception as e: res[j["id"]] = {"missing": str(e)}
json.dump(res, open(os.path.join(a.out, "summary.json"), "w"))
print("%d jobs in %.0fs over %d procs -> %s/summary.json" % (len(jobs), time.time() - t0, N, a.out))
