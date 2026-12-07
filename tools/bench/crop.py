#!/usr/bin/env python3
"""Crop the same CSS-px region from a capture's without_N/with_N viewports, side by side (fast PNG inspection).
Usage: tools/bench/crop.py CAPDIR SHOT X Y W H [OUT.png] [--pad 40]"""
import sys, os
from PIL import Image
a = sys.argv[1:]
pad = 40
if "--pad" in a: i = a.index("--pad"); pad = int(a[i + 1]); del a[i:i + 2]
d, shot, x, y, w, h = a[0], int(a[1]), *map(float, a[2:6])
out = a[6] if len(a) > 6 else os.path.join(d, f"crop_{shot}_{int(x)}_{int(y)}.png")
A, B = Image.open(os.path.join(d, f"without_{shot}.png")), Image.open(os.path.join(d, f"with_{shot}.png"))
s = A.size[0] / 1280.0
box = (max(0, int((x - pad) * s)), max(0, int((y - pad) * s)), min(A.size[0], int((x + w + pad) * s)), min(A.size[1], int((y + h + pad) * s)))
ca, cb = A.crop(box).convert("RGB"), B.crop(box).convert("RGB")
k = min(1.0, 700.0 / ca.size[0])
ca, cb = ca.resize((int(ca.size[0] * k), int(ca.size[1] * k))), cb.resize((int(cb.size[0] * k), int(cb.size[1] * k)))
o = Image.new("RGB", (ca.size[0] * 2 + 6, ca.size[1]), (255, 0, 255)); o.paste(ca, (0, 0)); o.paste(cb, (ca.size[0] + 6, 0)); o.save(out)
print(out)
