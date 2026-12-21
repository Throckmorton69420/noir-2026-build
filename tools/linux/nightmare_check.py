#!/usr/bin/env python3
"""r15: grade fixtures/nightmare-xo.html (reproductions of the Nightmare-tier sites' structures, tier WK-REPRO) from
r15-nm-* screenshots. "dark": a panel the page paints white (shadcn card, Shoelace ::part panel, Reddit post, wikitable,
Mermaid node) must not stay a light island: median luminance <= .06. "ink": glyphs, rules and icons (MediaWiki math
<img>, KaTeX frac-line and currentColor svg, Mermaid labels and edge, Stripe copy over its gradient canvas, the
listing's heart and title) must stand out: >= 1% of the rect's pixels at >= 3:1 against the rect's median.
All themes graded here are dark ones (black, defaultTheme). Usage: nightmare_check.py DIR"""
import json, os, sys
from PIL import Image
DARK = {"sc-card", "sl1", "rd1", "wt", "mm-n1", "mm-n2"}

def lum(p):
    def c(v):
        v /= 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * c(p[0]) + 0.7152 * c(p[1]) + 0.0722 * c(p[2])

out = sys.argv[1]; fails = seen = 0
for f in sorted(os.listdir(out)):
    if not (f.startswith("r15-nm-") and f.endswith(".json")): continue
    j = json.load(open(os.path.join(out, f))); ex = (j.get("core") or {}).get("extra") or {}
    png = os.path.join(out, f[:-5] + ".png")
    if not os.path.exists(png) or not isinstance(ex, dict) or not ex:
        print("FAIL", f[:-5], "no screenshot or probe"); fails += 1; continue
    seen += 1; im = Image.open(png).convert("RGB"); W, H = im.size
    for id_, r in ex.items():
        x0, y0, w, h = int(r["x"]), int(r["y"]), int(r["w"] + .999), int(r["h"] + .999)
        if h < 6: y0, h = y0 - 3, h + 6  # a stroked line's box has no height: take the stroke around it
        if w < 6: x0, w = x0 - 3, w + 6
        if w < 2 or h < 2 or x0 < 0 or y0 < 0 or x0 + w > W or y0 + h > H:
            print("FAIL %-28s %-8s off screen %s" % (f[:-5], id_, (x0, y0, w, h))); fails += 1; continue
        L = sorted(lum(im.getpixel((x, y))) for y in range(y0, y0 + h) for x in range(x0, x0 + w))
        med = L[len(L) // 2]
        if id_ in DARK:
            bad = med > 0.06
            print("%s %-28s %-8s median lum %.3f" % ("FAIL" if bad else "ok  ", f[:-5], id_, med))
        else:
            cr = [(max(l, med) + .05) / (min(l, med) + .05) for l in L]
            share = sum(1 for c in cr if c >= 3) / len(cr); bad = share < 0.01
            print("%s %-28s %-8s ink %.3f max %.2f t=%s c=%s" % ("FAIL" if bad else "ok  ", f[:-5], id_, share, max(cr), r.get("t", ""), r.get("c", "")))
        fails += bad
if not seen: print("FAIL no r15-nm jobs"); fails += 1
print("FAILS", fails)
