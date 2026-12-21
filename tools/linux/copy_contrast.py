#!/usr/bin/env python3
"""r14: contrast of copy against the pixels actually rendered behind it (screenshot), not against computed styles,
so copy over art (which the legibility probe skips) is judged too. For each probed element: the text colour is its
computed colour; the backdrop is the dominant colour of the screenshot inside its box (glyph pixels are a minority).
  copy_contrast.py OUTDIR [--min 4.5]  -> prints id, ratio, fg, bg per job; FAIL lines where ratio < min."""
import sys, json, glob, os, re, collections
from PIL import Image
D = sys.argv[1]; MIN = float(sys.argv[sys.argv.index("--min") + 1]) if "--min" in sys.argv else 4.5
def lin(c): c /= 255; return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def L(rgb): return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])
def parse(c):
    m = re.match(r"rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?", c)
    if m: return [float(m.group(i)) for i in (1, 2, 3)], float(m.group(4) or 1)
    m = re.match(r"oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*/\s*([\d.]+))?", c)
    if m:
        import math
        l, C, h = float(m.group(1)), float(m.group(2)), math.radians(float(m.group(3)))
        a, b = C * math.cos(h), C * math.sin(h)
        l_, m_, s_ = (l + .3963377774 * a + .2158037573 * b) ** 3, (l - .1055613458 * a - .0638541728 * b) ** 3, (l - .0894841775 * a - 1.2914855480 * b) ** 3
        r, g, bb = 4.0767416621 * l_ - 3.3077115913 * m_ + .2309699292 * s_, -1.2684380046 * l_ + 2.6097574011 * m_ - .3413193965 * s_, -.0041960863 * l_ - .7034186147 * m_ + 1.7076147010 * s_
        enc = lambda v: 255 * (12.92 * v if v <= .0031308 else 1.055 * max(v, 0) ** (1 / 2.4) - .055)
        return [min(255, max(0, enc(v))) for v in (r, g, bb)], float(m.group(4) or 1)
    return None, 1
def rows(D):
  for f in sorted(glob.glob(os.path.join(D, "*.json"))):
    if f.endswith("summary.json"): continue
    j = json.load(open(f)); ex = j.get("extra") or (j.get("core") or {}).get("extra")
    if not ex: continue
    ex = json.loads(ex) if isinstance(ex, str) else ex
    if not isinstance(ex, dict) or not ex.get("els"): continue  # other probes (rings, gallery) have their own graders
    png = f[:-5] + ".png"
    if not os.path.exists(png): continue
    im = Image.open(png).convert("RGB"); s = ex.get("dpr", 1)
    for e in ex.get("els") or []:
        if e["w"] < 2 or e["h"] < 2: continue
        box = (int(e["x"] * s), int(e["y"] * s), int((e["x"] + e["w"]) * s), int((e["y"] + e["h"]) * s))
        crop = im.crop(box); px = list(crop.get_flattened_data()) if hasattr(crop, 'get_flattened_data') else list(crop.getdata())
        q = collections.Counter((p[0] // 8, p[1] // 8, p[2] // 8) for p in px)
        k = q.most_common(1)[0][0]; sel = [p for p in px if (p[0] // 8, p[1] // 8, p[2] // 8) == k]
        bg = [sum(p[i] for p in sel) / len(sel) for i in range(3)]
        fg, a = parse(e["fg"]); a *= float(e.get("op") or 1)
        if fg is None: continue
        fg = [fg[i] * a + bg[i] * (1 - a) for i in range(3)]
        l1, l2 = L(fg), L(bg); r = (max(l1, l2) + .05) / (min(l1, l2) + .05)
        yield os.path.basename(f)[:-5], e["id"], r, fg, bg
# Pass = at least AA, or no worse than the page without Noir (the author's own pairing over the same art): the
# floor is min(MIN, off - 0.3). Off jobs are r14-<fx>-off-<vp>.
R = list(rows(D)); off = {}
for j, i, r, fg, bg in R:
    m = re.match(r"r14-(.+)-off-(\w+)$", j)
    if m: off[(m.group(1), m.group(2), i)] = r
fails = 0
for j, i, r, fg, bg in R:
    if "-off-" in j: continue
    m = re.match(r"r14-(.+)-(black|defaultTheme|\w+)-(\w+)$", j)
    o = off.get((m.group(1), m.group(3), i)) if m else None
    floor = min(MIN, o - 0.3) if o is not None else MIN
    bad = r < floor; fails += bad
    print("%-4s %-34s %-16s %5.2f (off %s) fg=%s bg=%s" % ("FAIL" if bad else "ok", j, i, r, "%.2f" % o if o is not None else "-", [round(v) for v in fg], [round(v) for v in bg]))
print("FAILS", fails)
