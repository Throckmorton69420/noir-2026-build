#!/usr/bin/env python3
"""r14 defect 11 (USPS): grade thin navy rings / outline icons on a dark theme from r14-rings-* screenshots.
A ring must stay visible (some ring pixel reaches contrast >= 3 against the median ground around it) and must not sit
on a light box (share of light pixels inside its box <= 0.35). Mail scans (m1) are reported, not graded: a scan keeps
its own light paper. Usage: ring_check.py OUT_DIR"""
import json, os, sys
from PIL import Image

def lum(p):
    def c(v):
        v /= 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * c(p[0]) + 0.7152 * c(p[1]) + 0.0722 * c(p[2])

def cr(a, b):
    a, b = max(a, b), min(a, b)
    return (a + 0.05) / (b + 0.05)

out = sys.argv[1]; fails = 0
for f in sorted(os.listdir(out)):
    if not (f.startswith("r14-rings-") and f.endswith(".json")): continue
    j = json.load(open(os.path.join(out, f))); ex = (j.get("core") or {}).get("extra") or {}
    png = os.path.join(out, f[:-5] + ".png")
    if not os.path.exists(png) or not isinstance(ex, dict):
        print("FAIL", f[:-5], "no screenshot or probe"); fails += 1; continue
    im = Image.open(png).convert("RGB"); W, H = im.size
    dark = "defaultTheme" not in f or True
    for id_, r in ex.items():
        x0, y0, x1, y1 = int(r["x"]), int(r["y"]), int(r["x"] + r["w"]), int(r["y"] + r["h"])
        if x1 <= 0 or y1 <= 0 or x0 >= W or y0 >= H or r["w"] < 2: continue
        px = [lum(im.getpixel((x, y))) for y in range(max(0, y0), min(H, y1)) for x in range(max(0, x0), min(W, x1))]
        ring = [lum(im.getpixel((x, y))) for x in range(max(0, x0 - 6), min(W, x1 + 6)) for y in (max(0, y0 - 6), min(H - 1, y1 + 5))]
        ground = sorted(ring)[len(ring) // 2]
        light = sum(1 for v in px if v > 0.6) / max(1, len(px))
        best = max(cr(v, ground) for v in px)
        if id_ == "m1":
            print("info %-34s %-6s t=%-8s mean lum %.2f ground %.3f" % (f[:-5], id_, r["t"], sum(px) / len(px), ground)); continue
        bad = ground < 0.2 and (light > 0.35 or best < 3)
        fails += bad
        print("%s %-34s %-6s t=%-8s light %.2f best %.1f ground %.3f" % ("FAIL" if bad else "ok  ", f[:-5], id_, r["t"], light, best, ground))
print("FAILS", fails)
