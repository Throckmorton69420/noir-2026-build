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
# r14: mpa-nav-xo leaves for a second page by design (its own r14-mpa-* jobs judge page B); a generic job would probe
# the wrong page and retry twice
FIX = [n for n in FIX if n != "mpa-nav-xo"]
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
                        "bgnever": {"bg": {"mode": "never"}}, "bgempty": {"bg": {"delay": 0, "mode": "empty"}}, "cfgslow": {"cfgDelay": 2500}, "late": {"late": True},
                        "dup": {"dup": True}, "standalone": {"inject": "standalone"}, "page": {"world": "page"}, "base": {}, "off": {"inject": "off"},
                        # r14: the macOS App Extension world (safari.extension messaging, no chrome.*); cfgdrop = the first
                        # two getConfig replies never arrive (USPS: white until refresh after a link click)
                        "appext": {"inject": "standalone", "appext": {"delay": 40}}, "appext-cfgdrop": {"inject": "standalone", "appext": {"delay": 40, "drop": 2}}}.items():
            J("race-%s-%s" % (n, tag), fx(n, True), vp="390x844", wait=5, probes=["flash"], **kw)
if S in ("popup", "all"):
    for v, vp, ua in (("iphone", "390x700", "iphone"), ("ipad-pop", "375x620", "ipad"), ("ipad-split", "320x620", "ipad"), ("ipad0-pop", "420x620", "ipad0"), ("mac", "320x560", "mac")):
        for tag, bg in (("ok", {"delay": 30, "mode": "ok"}), ("slow", {"delay": 2500, "mode": "ok"}), ("fail", {"delay": 0, "mode": "fail"}), ("never", {"mode": "never"})):
            J("popup-%s-%s" % (v, tag), A + "/dist/popup/popup.html", kind="popup", vp=vp, ua=ua, bg=bg, wait=3, topUrl="https://www.ajronline.org/doi/full/10.2214/AJR.24.1")
if S in ("matrix", "legibility", "all"):
    for n in FIX:
        J("mx-off-%s" % n, fx(n), inject="off", vp="1280x2400", probes=["legibility"], wait=3.5 if n == "slow-hydrate" else 1.5)  # r12: probe after its content lands (1.8 s)
        i = 0
        for t in THEMES:
            for m in (MODES if S != "legibility" else MODES[:1]):
                J("mx-%s-%s-%s" % (n, t, m), fx(n), vp="1280x2400", theme=t, settings=combo_settings(m, i), probes=["legibility"], wait=float(os.environ.get("MXWAIT","2.5"))); i += 1
if S == "ifswitch":  # r12: a frame first themed from Core's cached page config (the previous visit's theme), then the fresh config
    for k in range(int(os.environ.get("IFN", "6"))):
        for t, m in (("defaultTheme", "smart"), ("sepia", "studio-gray"), ("black", "halo"), ("custom-paper", "light-pill"), ("gray", "smart"), ("custom-navy", "white-mat")):
            J("ifw-%02d-%s-%s" % (k, t, m), fx("iframes-xo", True), vp="1280x1400", theme=t, settings=combo_settings(m, k), probes=["core"], nosettle=True, nosnap=True,
              ftrack=True, cfgDelay=900 + 150 * (k % 4), bg={"delay": 200 + 100 * k, "mode": "ok"}, wait=6.5,
              extra='(function(){try{var w=frames[0];return JSON.stringify(w.__ftr?w.__ftr.ev:null)}catch(e){return "ERR "+e}})()')
if S == "themeswitch":  # r12: the user switches theme mid-page; every frame must end exactly as a fresh load of the new theme
    EX = '(function(){try{var w=frames[0];return JSON.stringify(w.__ftr?w.__ftr.ev:null)}catch(e){return "ERR "+e}})()'
    for t in THEMES:
        J("tsw-ref-%s" % t, fx("iframes-xo", True), vp="1280x1400", theme=t, settings=combo_settings("smart", 1), probes=["core", "legibility"], ftrack=True, wait=6, extra=EX)
        for u in THEMES:
            if u != t:
                J("tsw-%s-to-%s" % (t, u), fx("iframes-xo", True), vp="1280x1400", theme=t, settings=combo_settings("smart", 1), switch={"at": 2500, "theme": u},
                  probes=["core", "legibility"], ftrack=True, wait=6, extra=EX)
                # late: after the first theme's plan has settled (media scanned, image jobs done), so every verdict is stale
                J("tswl-%s-to-%s" % (t, u), fx("iframes-xo", True), vp="1280x1400", theme=t, settings=combo_settings("smart", 1), switch={"at": 5500, "theme": u},
                  probes=["core", "legibility"], ftrack=True, wait=9, extra=EX)
if S == "themeswitch":  # r14: a switch after keyed carousel pictures were hidden off screen leaves none hidden near view
    EXK = ('(function(){var vh=innerHeight,o=[];[].forEach.call(document.querySelectorAll("img"),function(i){var r=i.getBoundingClientRect(),'
           's=i.closest(".slides"),c=s?s.getBoundingClientRect():{left:0,right:innerWidth};'
           'o.push([(i.getAttribute("src")||"").split("/").pop(),i.getAttribute("data-noir-timg"),i.getAttribute("data-noir-koff"),+getComputedStyle(i).opacity,'
           'r.bottom>0&&r.top<vh&&r.right>c.left+1&&r.left<c.right-1?1:0])});return JSON.stringify(o)})()')
    for u in [x for x in THEMES if x != "black"]:
        J("kvts-black-to-%s" % u, fx("keyview-xo", True), vp="390x844", ua="iphone", theme="black", settings=combo_settings("smart", 1), switch={"at": 5500, "theme": u},
          probes=["core"], wait=9, extra=EXK)
if S == "themeswitch":  # r12: copy over pictures (media model) after a late switch must be judged exactly like a fresh load
    EXM = ('(function(){var A=["data-noir-fg","data-noir-timg","data-noir-scrim","data-noir-ink","data-noir-surface"],o=[];'
           '[].forEach.call(document.querySelectorAll("[data-noir-fg],[data-noir-timg],[data-noir-scrim],[data-noir-ink],[data-noir-surface]"),function(e){'
           'var k=e.tagName+"."+(typeof e.className=="string"?e.className.split(" ")[0]:"")+":"+(e.textContent||"").trim().slice(0,16);'
           'A.forEach(function(a){if(e.hasAttribute(a))k+="|"+a.slice(10)+"="+e.getAttribute(a)});k+="|"+e.style.getPropertyValue("--noir-enh-fg");o.push(k)});'
           'return JSON.stringify(o.sort())})()')
    for t in THEMES:
        J("tswm-ref-%s" % t, fx("media-copy"), vp="1280x900", theme=t, settings=combo_settings("smart", 1), probes=["core"], wait=9, extra=EXM)
        for u in THEMES:
            if u != t:
                J("tswm-%s-to-%s" % (t, u), fx("media-copy"), vp="1280x900", theme=t, settings=combo_settings("smart", 1), switch={"at": 5500, "theme": u},
                  probes=["core"], wait=12, extra=EXM)
if S in ("keyview", "all"):  # r13: keyed pictures out of view are not painted; keyed and shown once in view
    for v in ("mac", "iphone", "ipad"):
        vp, ua = VPS[v]; J("kv-%s" % v, fx("keyview-xo", True), vp=vp, ua=ua, probes=["core"], wait=13, extra='document.body.getAttribute("data-kv")')
if S in ("oled42", "all"):  # r15: the repo's 42-assertion OLED benchmark (injected-auditor.js) + screenshot assertions (oled42_check.py)
    # oled-torture first (the hard gate), then every fixture. Black theme: the spec's #000 assertions are about True Black.
    names = os.environ.get("O42FX", "oled-torture," + ",".join(n for n in FIX if n != "oled-torture" and "/" not in n)).split(",")
    for n in names:
        if not os.path.exists(os.path.join(REPO, "fixtures", n + ".html")): continue
        for v, vp, ua in (("mac", os.environ.get("O42VPM", "1280x900"), "mac"), ("iphone", os.environ.get("O42VPI", "390x844"), "iphone")):
            J("o42-%s-%s" % (n, v), fx(n, n.endswith("-xo")), vp=vp, ua=ua, theme="black", settings=combo_settings("smart", 1), lazy=True, probes=["core", "oled42"], wait=3, timeout=90, console=bool(os.environ.get("O42CON")))
if S in ("bfcache",):  # r15 A2 (own suite: it needs the browser cache model): a page restored from the back/forward cache is still themed (pageshow persisted)
    BF = ('(function(){var b=window.__bf||{},c=getComputedStyle(document.body),k=getComputedStyle(document.getElementById("card")),p=getComputedStyle(document.getElementById("p1"));'
          'return {bf:document.documentElement.getAttribute("data-bf"),hide:document.documentElement.getAttribute("data-bf-hide"),url:location.pathname,body:c.backgroundColor,html:getComputedStyle(document.documentElement).backgroundColor,card:k.backgroundColor,text:p.color,core:!!(window.__noirCoreState&&window.__noirCoreState.active)}})()')
    for v, vp, ua in (("mac", "1280x900", "mac"), ("iphone", "390x844", "iphone")):
        for t in ("black", "defaultTheme"):
            J("bf-%s-%s" % (t, v), fx("bfcache-a"), vp=vp, ua=ua, theme=t, settings=combo_settings("smart", 1), bf=True, probes=["core", "legibility"], wait=3, extra=BF, timeout=60)
if S in ("r14", "all"):  # r14: copy over art and product grids, judged on the rendered pixels (tools/linux/copy_contrast.py)
    CC = open(os.path.join(HERE, "copy_contrast_probe.js")).read()
    for n in os.environ.get("R14FX", "tiles-xo,plp-xo,shape-copy").split(","):
        if not os.path.exists(os.path.join(REPO, "fixtures", n + ".html")): continue
        for v, vp, ua in (("mac", "1280x2600", "mac"), ("iphone", "390x3200", "iphone")):
            # shape-copy: Core recolours SVG fills in light themes too, so every theme is judged there
            for t in os.environ.get("R14TH", ",".join(THEMES) if n == "shape-copy" else "black,defaultTheme").split(","):
                J("r14-%s-%s-%s" % (n, t, v), fx(n, n.endswith("-xo")), vp=vp, ua=ua, theme=t, settings=combo_settings("smart", 1), probes=["core"], wait=4, extra=os.environ.get("R14XTRA") or CC)
            J("r14-%s-off-%s" % (n, v), fx(n, n.endswith("-xo")), vp=vp, ua=ua, inject="off", probes=["core"], wait=4, extra=os.environ.get("R14XTRA") or CC)
    # r14 E3: a product page's MAIN gallery mixing studio shots and a worn-outdoors photo (all unpriced, all
    # cross-origin). Graded by tools/linux/gallery_check.py from the screenshot and these rects.
    GL = ('(function(){var o={};["g-studio","g-life","g-seam"].forEach(function(id){var e=document.getElementById(id);'
          'if(!e)return;var r=e.getBoundingClientRect();o[id]={x:r.left,y:r.top,w:r.width,h:r.height,t:e.getAttribute("data-noir-timg")||""}});return o})()')
    if os.environ.get("R14GL", "1") == "1":
        for v, vp, ua in (("mac", "1280x2000", "mac"), ("iphone", "390x1400", "iphone")):
            for t in ("black", "defaultTheme"):
                J("r14-gal-%s-%s" % (t, v), fx("gallery-life-xo", True), vp=vp, ua=ua, theme=t, settings=combo_settings("smart", 1), probes=["core"], wait=4, extra=GL)
    # r15 (user's iPhone, persol PDP after r14b): colour-variant thumbnails under the price kept their light studio
    # plates while the main photo was keyed. Graded by tools/linux/swatch_check.py from the screenshot and these rects.
    SW = ('(function(){var o={},H=window.__noirDevHooks;["logo","hero","s1-0","s1-1","s1-2","s1-3","s2-0","s2-1","s2-2","s2-3","promo"].forEach(function(id){var e=document.getElementById(id);'
          'if(!e)return;var i=e.tagName==="IMG"?e:e.querySelector("img")||e;var r=i.getBoundingClientRect();o[id]={x:r.left,y:r.top,w:r.width,h:r.height,t:i.getAttribute("data-noir-timg")||"",'
          'f:getComputedStyle(i).filter,b:getComputedStyle(e).backgroundColor,v:H&&i.tagName==="IMG"?H.verdict(i):null,st:H&&i.tagName==="IMG"?H.imgStats(i):null}});return o})()')
    if os.environ.get("R15SW", "1") == "1":
        for v, vp, ua in (("mac", "1280x1600", "mac"), ("iphone", "390x1400", "iphone")):
            for t in ("black", "defaultTheme"):
                J("r15-sw-%s-%s" % (t, v), fx("pdp-swatch-xo", True), vp=vp, ua=ua, theme=t, settings=combo_settings("smart", 1), probes=["core"], wait=4, extra=SW)
    # r15 Nightmare tier: the live URLs are refused by this VM's network policy, so fixtures/nightmare-xo.html rebuilds
    # their structures (tier WK-REPRO). Graded by tools/linux/nightmare_check.py from the screenshot and these rects.
    NM = ('(function(){var o={},H=window.__noirDevHooks;["sc-card","sl1","rd1","wt","mm-n1","mm-n2","m-inl","m-disp","kx","mm-l1","mm-t2","mm-e","mm-el","ab-heart","st-h","st-l","c2-h","c2-l","ab-t"].forEach(function(id){var e=document.getElementById(id);'
          'if(!e)return;var r=e.getBoundingClientRect();o[id]={x:r.left,y:r.top,w:r.width,h:r.height,t:e.getAttribute("data-noir-timg")||"",f:getComputedStyle(e).filter,c:getComputedStyle(e).color,'
          'a:[].map.call(e.attributes,function(x){return /^data-noir/.test(x.name)?x.name+"="+x.value:""}).join(" ").trim(),v:H&&e.tagName==="IMG"?H.verdict(e):null,st:H&&e.tagName==="IMG"?H.imgStats(e):null}});return o})()')
    if os.environ.get("R15NM", "1") == "1":
        for v, vp, ua in (("mac", "1280x2400", "mac"), ("iphone", "390x2700", "iphone")):
            for t in ("black", "defaultTheme"):
                J("r15-nm-%s-%s" % (t, v), fx("nightmare-xo", True), vp=vp, ua=ua, theme=t, settings=combo_settings("smart", 1), probes=["core"], wait=4, extra=os.environ.get("NOIR_EXTRA") or NM)
    # r14 defect 11 (USPS): thin navy rings and outline icons stay visible rings on a dark theme, never a white box;
    # mail scans stay as scanned. Graded by tools/linux/ring_check.py from the screenshot and these rects.
    RG = ('(function(){var o={};["r-xo","r-so","r-ck","p-xo","r-svg","r-css","m1"].forEach(function(id){var e=document.getElementById(id);'
          'if(!e)return;var r=e.getBoundingClientRect();o[id]={x:r.left,y:r.top,w:r.width,h:r.height,t:e.getAttribute("data-noir-timg")||"",'
          'f:getComputedStyle(e).filter,b:getComputedStyle(e).backgroundColor}});return o})()')
    if os.environ.get("R14RG", "1") == "1":
        for v in ("mac", "iphone"):
            vp, ua = VPS[v]
            for t in ("black", "defaultTheme"):
                J("r14-rings-%s-%s" % (t, v), fx("rings-and-mail-xo", True), vp=vp, ua=ua, theme=t, settings=combo_settings("smart", 1), probes=["core"], wait=4, extra=RG)
    # r14 defect 11 (USPS): the document a link click opens comes up themed without a refresh (web extension and the
    # macOS App Extension world, also with lost first config replies).
    if os.environ.get("R14MPA", "1") == "1":
        for tag, kw in {"split": {}, "appext": {"inject": "standalone", "appext": {"delay": 40}},
                        "appext-cfgdrop": {"inject": "standalone", "appext": {"delay": 40, "drop": 2}}, "bgslow": {"bg": {"delay": 3000, "mode": "ok"}}}.items():
            J("r14-mpa-%s" % tag, fx("mpa-nav-xo", True), vp="390x844", probes=["core"], wait=6, navigates=True, **kw)
    # r14 defect 4: a zero-size frame boots Core when it is shown (frame.js waits for a viewport); SETTLE_JS skips a
    # zero-size frame (nothing to judge until it is shown) and holds a shown same-origin frame without Core as pending.
    FR = ('(function(){var o=[];for(var i=0;i<frames.length;i++){try{var w=frames[i],d=w.document;o.push({i:i,w:w.innerWidth,'
          'cs:!!(w.__noirCoreState&&w.__noirCoreState.active),bg:w.getComputedStyle(d.body||d.documentElement).backgroundColor})}'
          'catch(e){o.push({i:i,xo:1})}}return o})()')
    if os.environ.get("R14FR", "1") == "1":
        for v in ("mac", "iphone"):
            vp, ua = VPS[v]; J("r14-frames-reveal-%s" % v, fx("frames-hidden-xo", True) + "&reveal=1", vp=vp.split("x")[0] + "x1700", ua=ua, probes=["core", "legibility"], wait=5, extra=FR)
    # r14 defect 5: frames that get their document without a URL load (about:blank + document.write, appended nodes,
    # srcdoc, a same-origin page rewritten later, sandboxed srcdoc, javascript: URL) come up dark and readable.
    FE = ('(function(){var o={};["fa","fb","fc","fd","fe","ff"].forEach(function(id){var f=document.getElementById(id),r=f.getBoundingClientRect(),'
          'q={x:r.left,y:r.top,w:r.width,h:r.height};try{var w=f.contentWindow,d=w.document,b=d.body||d.documentElement,t=b.querySelector("p")||b;'
          'q.cs=!!(w.__noirCoreState&&w.__noirCoreState.active);q.bg=w.getComputedStyle(b).backgroundColor;q.fg=w.getComputedStyle(t).color;'
          'q.n=d.querySelectorAll("style[id^=noir],style[class*=noir],[data-noir]").length;q.url=String(d.URL).slice(0,40)}catch(e){q.xo=1}o[id]=q});'
          'o.fdw=document.body.getAttribute("data-fd");return o})()')
    if os.environ.get("R14FE", "1") == "1":
        for v in ("mac", "iphone"):
            vp, ua = VPS[v]
            for tag, kw in {"split": {}, "dup": {"dup": True}, "late": {"late": True}, "appext": {"inject": "standalone", "appext": {"delay": 40}}}.items():
                J("r14-fedge-%s-%s" % (tag, v), fx("frame-reply-edge-xo", True), vp=vp.split("x")[0] + "x1300", ua=ua, probes=["core"], wait=5, extra=FE, **kw)
if S == "perf":  # r12: cost against r7 (run once per dist); off = the same page with no extension, for the memory delta
    PF = ["news-article", "ecommerce", "pdp-xo", "iframes-xo", "app-dynamic", "dashboard", "docs-code", "search-results",
          "media-copy", "native-dark", "oled-torture", "cssom-heavy", "slow-hydrate"]
    if os.environ.get("PERFFX"): PF = os.environ["PERFFX"].split(",")  # r13: targeted perf runs
    for r in range(int(os.environ.get("PERFREPS", "3"))):
        for n in PF:
            J("pf-%s-%d" % (n, r), fx(n, n.endswith("-xo")), vp="1280x900", ua="mac", theme="black", settings=combo_settings(os.environ.get("PERFMODE", "smart"), 0), probes=(["perf"] if os.environ.get("PERF_NOFLASH") else ["perf", "flash"]) + (["core"] if os.environ.get("NOIR_EXTRA") else []), nosettle=True, nosnap=True, wait=8)
            J("pfoff-%s-%d" % (n, r), fx(n, n.endswith("-xo")), vp="1280x900", ua="mac", inject="off", probes=["perf"], nosettle=True, nosnap=True, wait=8)
if S == "ifstress":  # r12: same-origin frame theming under randomized injection / reply timing (no settle wait)
    import random; R = random.Random(int(os.environ.get("IFSEED", "12")))
    for k in range(int(os.environ.get("IFN", "1000"))):
        t, m = R.choice(THEMES), R.choice(MODES); kw = {}
        if R.random() < .2: kw["late"] = True
        if R.random() < .1: kw["dup"] = True
        if R.random() < .3: kw["cfgDelay"] = R.randint(0, 1500)
        idl, bgd, cfd = R.choice([0, 300, 1500]), R.randint(0, 2000), kw.get("cfgDelay", 0)
        # wait: a random 1.5-6 s, but never before every simulated reply can have landed (frame injection + config
        # round trips + storage) plus 2.5 s: a frame still wrong at the probe is STUCK, not merely still loading.
        floor = (idl + 3 * (bgd + 400) + cfd) / 1000.0 + 2.5
        J("ifs-%04d-%s-%s" % (k, t, m), fx("iframes-xo", True), vp="1280x1400", theme=t,
          settings=combo_settings(m, k), probes=["core"], nosettle=True, nosnap=True, ftrack=True, idelay=idl,
          bg={"delay": bgd, "jitter": 400, "mode": "ok"}, wait=round(max(R.uniform(1.5, 6.0), floor), 2),
          extra='(function(){try{var w=frames[0];return JSON.stringify(w.__ftr?w.__ftr.ev:null)}catch(e){return "ERR "+e}})()', **kw)
if a.filter: jobs = [j for j in jobs if a.filter in j["id"]]
if os.environ.get("EXTRA_JS"): [j.__setitem__("extra", open(os.environ["EXTRA_JS"]).read()) for j in jobs]
if os.environ.get("ONLYIDS"):   # debugging: run exactly these ids, in this order (repeats allowed, suffixed ~N)
    _byid = {j["id"]: j for j in jobs}; _seq = []
    for _n, _i in enumerate(open(os.environ["ONLYIDS"]).read().split()):
        if _i in _byid: _j = dict(_byid[_i]); _j["id"] = _i if _i not in [q["id"] for q in _seq] else "%s~%d" % (_i, _n); _j["out"] = os.path.join(a.out, _j["id"]); _seq.append(_j)
    jobs = _seq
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
    return bool(d.get("timeout") or (d.get("urlMismatch") and not j.get("navigates")) or d.get("loadFail"))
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
