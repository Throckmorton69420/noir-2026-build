#!/usr/bin/env python3
"""r14 E3: grade a product page's main gallery (fixtures/gallery-life-xo.html) from r14-gal-* screenshots.
For each slide the source photo is resampled to the slide's rect; "keyed" = share of the photo's light pixels
(lum > .8) rendered dark (lum < .35), i.e. cut out of the picture onto the theme.
  g-studio  must be keyed (>= .6)     the studio backdrop surrounds the object
  g-life    must not be keyed (<= .03) an editorial photo: its light sky and sand do not surround it
  g-seam    reported                  a figure on a studio seamless (keying it is correct)
On the tainted pixel path (NOIR_PIXELS unset: no pixel reads) no pixel statistic exists and every unpriced gallery
slide takes the per-pixel object filter, so g-life is reported, not graded (STATE.md E3). Usage: gallery_check.py DIR [--tainted]"""
import json, os, sys
from PIL import Image

ASSETS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "fixtures", "assets", "xo")
SRC = {"g-studio": "black-green-f6.jpg", "g-life": "lifestyle-sky.jpg", "g-seam": "lifestyle-seamless.jpg"}

def lum(p):
    def c(v):
        v /= 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * c(p[0]) + 0.7152 * c(p[1]) + 0.0722 * c(p[2])

out = sys.argv[1]; tainted = "--tainted" in sys.argv; fails = 0; seen = 0
for f in sorted(os.listdir(out)):
    if not (f.startswith("r14-gal-") and f.endswith(".json")) or "-off-" in f: continue
    j = json.load(open(os.path.join(out, f))); ex = (j.get("core") or {}).get("extra") or {}
    png = os.path.join(out, f[:-5] + ".png")
    if not os.path.exists(png) or not isinstance(ex, dict) or not ex:
        print("FAIL", f[:-5], "no screenshot or probe"); fails += 1; continue
    seen += 1
    im = Image.open(png).convert("RGB"); W, H = im.size
    for id_, r in ex.items():
        x0, y0, w, h = int(round(r["x"])), int(round(r["y"])), int(round(r["w"])), int(round(r["h"]))
        if w < 8 or h < 8 or x0 < 0 or y0 < 0 or x0 + w > W or y0 + h > H:
            print("FAIL %-34s %-8s off screen" % (f[:-5], id_)); fails += 1; continue
        src = Image.open(os.path.join(ASSETS, SRC[id_])).convert("RGB").resize((w, h), Image.BILINEAR)
        light = keyed = 0
        for yy in range(2, h - 2, 2):
            for xx in range(2, w - 2, 2):
                if lum(src.getpixel((xx, yy))) > 0.8:
                    light += 1
                    if lum(im.getpixel((x0 + xx, y0 + yy))) < 0.35: keyed += 1
        k = keyed / max(1, light)
        if id_ == "g-studio": bad = k < 0.6
        elif id_ == "g-life": bad = (k > 0.03) and not tainted
        else: bad = False
        fails += bad
        tag = "FAIL" if bad else ("info" if id_ == "g-seam" or (id_ == "g-life" and tainted) else "ok  ")
        print("%s %-34s %-8s t=%-6s keyed %.3f" % (tag, f[:-5], id_, r.get("t", ""), k))
if not seen: print("FAIL no r14-gal jobs"); fails += 1
print("FAILS", fails)
