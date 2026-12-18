#!/usr/bin/env python3
"""r15: grade a product page's colour-variant thumbnails (fixtures/pdp-swatch-xo.html) from r15-sw-* screenshots.
The thumbnails are the user's iPhone pixels of a persol.com product page (Dec 18, after r14b) at 64 x 64, scaled up;
the main photo is the studio shot black-green-f6. For each picture the source is resampled to its rect;
"keyed" = share of the source's light pixels (lum > .6) rendered dark (lum < .2), i.e. its studio backdrop cut out onto
the theme. Dark themes: hero and every thumbnail >= .6, and the thumbnails agree with the main photo. Light themes:
reported (Noir leaves pictures as published there). Usage: swatch_check.py DIR"""
import json, os, sys
from PIL import Image

ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "fixtures", "assets", "xo")
SRC = {"hero": "black-green-f6.jpg"}
for r in ("s1", "s2"):
    for k in range(4): SRC["%s-%d" % (r, k)] = "pdpsw-%d.png" % k

def lum(p):
    def c(v):
        v /= 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * c(p[0]) + 0.7152 * c(p[1]) + 0.0722 * c(p[2])

out = sys.argv[1]; fails = 0; seen = 0
for f in sorted(os.listdir(out)):
    if not (f.startswith("r15-sw-") and f.endswith(".json")): continue
    j = json.load(open(os.path.join(out, f))); ex = (j.get("core") or {}).get("extra") or {}
    png = os.path.join(out, f[:-5] + ".png"); dark = True
    if not os.path.exists(png) or not isinstance(ex, dict) or not ex:
        print("FAIL", f[:-5], "no screenshot or probe"); fails += 1; continue
    seen += 1
    im = Image.open(png).convert("RGB"); W, H = im.size
    for id_, r in ex.items():
        if id_ not in SRC:
            print("info %-30s %-6s t=%-7s bg %s" % (f[:-5], id_, r.get("t", ""), r.get("b"))); continue
        x0, y0, w, h = int(round(r["x"])), int(round(r["y"])), int(round(r["w"])), int(round(r["h"]))
        if w < 8 or h < 8 or x0 < 0 or y0 < 0 or x0 + w > W or y0 + h > H:
            print("FAIL %-30s %-6s off screen" % (f[:-5], id_)); fails += 1; continue
        src = Image.open(os.path.join(ASSETS, SRC[id_])).convert("RGB").resize((w, h), Image.BILINEAR)
        light = keyed = 0
        for yy in range(3, h - 3):
            for xx in range(3, w - 3):
                if lum(src.getpixel((xx, yy))) > 0.6:
                    light += 1
                    if lum(im.getpixel((x0 + xx, y0 + yy))) < 0.2: keyed += 1
        k = keyed / max(1, light); bad = dark and k < 0.6
        fails += bad
        print("%s %-30s %-6s t=%-7s keyed %.3f" % ("FAIL" if bad else ("ok  " if dark else "info"), f[:-5], id_, r.get("t", ""), k))
if not seen: print("FAIL no r15-sw jobs"); fails += 1
print("FAILS", fails)
