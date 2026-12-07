#!/usr/bin/env python3
"""What is at a page point, as the engine sees it (dev bundle forensics). Scrolls the page (mounting lazy content) to
PAGE_Y - 300, hit-tests (X, PAGE_Y) and prints each stack element: tag/class, computed colour/fill/background/filter,
data-noir-* attributes, the engine's verdict and layer model.
Usage: tools/bench/whatis.py URL_OR_FIXTURE PAGE_Y X [--theme black] [--bundle .build/dev.js] [--pixels tainted]
  [--sel CSS]: instead of the hit-test stack, the selector match nearest (X, PAGE_Y) and its ancestors."""
import json, os, subprocess, sys
B = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
a = sys.argv[1:]
def opt(k, d):
    if k in a: i = a.index(k); v = a[i + 1]; del a[i:i + 2]; return v
    return d
theme, bundle, pixels, sel = opt("--theme", "black"), opt("--bundle", ".build/dev.js"), opt("--pixels", "extension"), opt("--sel", "")
url, py, px = a[0], float(a[1]), float(a[2])
js = r"""
var PY = %f, PX = %f, SEL = %s;
for (var yy = 0; yy < PY; yy += 700) { scrollTo(0, yy); await new Promise(function (r) { setTimeout(r, 350); }); }
scrollTo(0, Math.max(0, PY - 300)); await new Promise(function (r) { setTimeout(r, 2500); });
var vy = PY - scrollY, H = window.__noirDevHooks, out = ["scrollY=" + scrollY + " vy=" + vy];
function col(c) { return c ? "rgba(" + [c.r, c.g, c.b].map(Math.round).join(",") + "," + (+(c.a === undefined ? 1 : c.a).toFixed(2)) + ")" : null; }
var st = document.elementsFromPoint(PX, vy).slice(0, 8);
if (SEL) { var best = null, bd = 1e9; [].forEach.call(document.querySelectorAll(SEL), function (e) { var r = e.getBoundingClientRect(); var d = Math.hypot(r.left + r.width / 2 - PX, r.top + r.height / 2 - vy); if (r.width && d < bd) { bd = d; best = e; } });
  st = []; for (var q = best, k = 0; q && k < 8; q = q.parentElement, k++) st.push(q); out.push("sel match dist=" + Math.round(bd)); }
st.forEach(function (e) {
  var c = getComputedStyle(e), cn = e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className;
  var s = e.tagName + "." + String(cn).slice(0, 40) + " color=" + c.color + " bg=" + c.backgroundColor + (c.backgroundImage !== "none" ? " bi=" + c.backgroundImage.slice(0, 50) : "") +
    (e instanceof SVGElement ? " fill=" + c.fill + " stroke=" + c.stroke : "") + (c.filter !== "none" ? " filter=" + c.filter : "") + (c.opacity !== "1" ? " op=" + c.opacity : "") +
    " oBg=" + c.getPropertyValue("--noir-o-bg").trim() + " oFg=" + c.getPropertyValue("--noir-o-fg").trim() +
    (e.tagName === "IMG" ? " src=" + String(e.currentSrc).slice(-60) : "") +
    " noir=[" + [].map.call(e.attributes, function (x) { return x.name + "=" + x.value.slice(0, 300); }).filter(function (x) { return x.indexOf("noir") >= 0; }).join(",") + "]";
  try { if (H) { s += "\n     rec=" + JSON.stringify(H.verdict(e)); var L = H.layer(e); s += " L.cur=" + col(L.cur) + " L.auth=" + col(L.auth) + " media=" + L.media + " motion=" + L.motion; } } catch (x) { s += " err=" + x; }
  var svgs = e.querySelectorAll ? e.querySelectorAll("svg") : [];
  if (svgs.length && svgs.length < 4) [].forEach.call(svgs, function (sv) { var p = sv.querySelector("path,circle,rect,line,polyline"); var pc = p ? getComputedStyle(p) : null;
    s += "\n     svg-inside rec=" + (H ? JSON.stringify(H.verdict(sv)) : "") + " timg=" + sv.getAttribute("data-noir-timg") + (pc ? " fill=" + pc.fill + " stroke=" + pc.stroke + " pfillattr=" + p.getAttribute("fill") + " pstrokeattr=" + p.getAttribute("stroke") : ""); });
  out.push(s);
});
return JSON.stringify({ o: out });
""" % (py, px, json.dumps(sel))
p = os.path.join(B, ".build", "r17", "_whatis.js"); open(p, "w").write(js)
env = dict(os.environ, NOIR_STANDALONE=os.path.join(B, bundle), NOIR_PIXELS=pixels, NOIR_PROBE_SETTLE_MS=os.environ.get("NOIR_PROBE_SETTLE_MS", "5000"))
if url.startswith("http"): env["NOIR_PROBE_URL"] = url
else: env["NOIR_PROBE_PAGE"] = os.path.join(B, url)
r = subprocess.run([os.path.join(B, ".build", "test_webkit"), "--probe", p, theme, B], env=env, capture_output=True, text=True, timeout=240)
for l in r.stdout.splitlines():
    if l.startswith("PROBE[noirWorld]"):
        try: print("\n".join(json.loads(l.split(": ", 1)[1])["o"]))
        except Exception: print(l[:3000])
    elif "ERROR" in l: print(l[:2000])
