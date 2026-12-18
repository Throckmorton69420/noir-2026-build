#!/usr/bin/env python3
"""r14 fixture art (synthetic, no third-party assets): light studio tiles with product shapes as a big-tech home
page draws them (the light ground is baked into the art), a dark tile, a gift hero. Writes fixtures/assets/t14/."""
import os, sys, random
from PIL import Image, ImageDraw, ImageFilter
root = sys.argv[1] if len(sys.argv) > 1 else "."
out = os.path.join(root, "fixtures/assets/t14"); os.makedirs(out, exist_ok=True)
BG = (245, 245, 247)
def rr(d, box, r, fill): d.rounded_rectangle(box, r, fill=fill)
# 1. tablet fan on a light ground
im = Image.new("RGB", (1200, 800), BG); d = ImageDraw.Draw(im)
for i, c in enumerate([(236, 222, 92), (232, 98, 120), (92, 128, 214), (205, 206, 210)]):
    layer = Image.new("RGBA", (1200, 800), (0, 0, 0, 0)); ld = ImageDraw.Draw(layer)
    rr(ld, (470, 300, 730, 640), 26, c + (255,)); layer = layer.rotate(35 - i * 14, center=(600, 640), resample=Image.BICUBIC)
    im.paste(layer, (0, 0), layer)
rr(d, (430, 600, 800, 700), 14, (40, 40, 44)); rr(d, (450, 610, 780, 690), 10, (70, 70, 76))
im.save(os.path.join(out, "tile-tablet.png"))
# 2. laptop on a light ground (the light ground fills the upper copy area)
im = Image.new("RGB", (1200, 800), BG); d = ImageDraw.Draw(im)
rr(d, (300, 420, 900, 760), 18, (60, 60, 64))
for k in range(7):
    x = 320 + k * 82; g = Image.linear_gradient("L").resize((70, 320))
    col = Image.merge("RGB", (g.point(lambda v: 200 + v // 5), g.point(lambda v: 230), g.point(lambda v: 40 + v // 4)))
    im.paste(col, (x, 435))
d.rectangle((240, 760, 960, 790), fill=(200, 202, 206))
im.save(os.path.join(out, "tile-laptop.png"))
# 3. gift hero on a light ground
im = Image.new("RGB", (1600, 700), BG); d = ImageDraw.Draw(im)
d.ellipse((620, 80, 980, 440), fill=(236, 40, 34))
for k in range(-20, 20): d.line((620 + k * 22, 80, 620 + k * 22 + 360, 440), fill=(110, 0, 40), width=9)
mask = Image.new("L", im.size, 0); ImageDraw.Draw(mask).ellipse((620, 80, 980, 440), fill=255)
base = Image.new("RGB", im.size, BG); base.paste(im, (0, 0), mask); im = base; d = ImageDraw.Draw(im)
d.rectangle((790, 80, 810, 440), fill=(245, 245, 247)); d.rectangle((620, 250, 980, 270), fill=(245, 245, 247))
im.save(os.path.join(out, "hero-gift.png"))
# 4. watch on black
im = Image.new("RGB", (1200, 800), (0, 0, 0)); d = ImageDraw.Draw(im)
rr(d, (420, 150, 640, 420), 50, (176, 140, 98)); rr(d, (440, 170, 620, 400), 38, (120, 10, 20))
d.ellipse((490, 230, 570, 310), fill=(230, 40, 50)); rr(d, (700, 150, 920, 420), 50, (150, 118, 82))
d.ellipse((740, 200, 880, 360), fill=(40, 90, 50)); rr(d, (470, 0, 590, 150), 10, (60, 50, 40)); rr(d, (470, 420, 590, 800), 10, (60, 50, 40))
im.save(os.path.join(out, "tile-watch.png"))
print("ok", sorted(os.listdir(out)))
