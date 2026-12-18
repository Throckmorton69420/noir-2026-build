#!/usr/bin/python3
"""Scores filter_ab.py output: per picture and bucket, mean |diff| (0-255), share of pixels off by > 32 and by > 96,
and the keyed share (pixels darker than 40) of each graph. Usage: python3 filter_ab_diff.py OUT_DIR"""
import sys, os, json
from PIL import Image, ImageChops, ImageStat
D = sys.argv[1]; im = Image.open(os.path.join(D, "ab.png")).convert("RGB"); L = json.load(open(os.path.join(D, "layout.json")))
print("%-34s %4s %6s %7s %7s %7s %7s" % ("picture", "size", "mean", ">32", ">96", "keyF", "keyX"))
worst = 0
for e in L:
    s, y = e["size"], e["y"]
    a = im.crop((0, y, s, y + s)).convert("L"); b = im.crop((s + 10, y, 2 * s + 10, y + s)).convert("L")
    d = ImageChops.difference(a, b); h = d.histogram(); n = s * s
    mean = sum(i * c for i, c in enumerate(h)) / n; p32 = sum(h[33:]) / n; p96 = sum(h[97:]) / n
    ka = sum(a.histogram()[:40]) / n; kb = sum(b.histogram()[:40]) / n
    worst = max(worst, p32)
    print("%-34s %4d %6.2f %6.2f%% %6.2f%% %6.1f%% %6.1f%%" % (e["img"][-34:], s, mean, 100 * p32, 100 * p96, 100 * ka, 100 * kb))
print("worst share off by >32: %.2f%%" % (100 * worst))
