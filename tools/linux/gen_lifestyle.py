#!/usr/bin/env python3
"""r14 E3 fixture assets (deterministic): two opaque photos for a product page's MAIN gallery.
  lifestyle-sky.jpg       a worn-outdoors shot: blown-out sky along the top edge, dark sea, light sand ground along the
                          bottom edge, a dark figure in a white shirt. Its light ground does NOT surround the picture
                          (left/right edges cross the sea): an editorial photo, shown as published.
  lifestyle-seamless.jpg  the same figure on a white studio seamless that surrounds the picture on every edge: a studio
                          shot, keyed like any product photo on its backdrop.
Usage: gen_lifestyle.py OUT_DIR"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "..", "..", "fixtures", "assets", "xo")
rng = np.random.default_rng(1414)
W, H = 1200, 900

def figure(im, shirt=(250, 250, 250)):
    d = ImageDraw.Draw(im)
    d.ellipse((540, 170, 660, 300), fill=(52, 38, 30))             # head
    d.rectangle((560, 230, 640, 262), fill=(18, 18, 20))           # sunglasses band
    d.rounded_rectangle((470, 300, 730, 640), 60, fill=shirt)      # white shirt (a large light area INSIDE the picture)
    d.rectangle((500, 640, 700, 860), fill=(34, 40, 58))           # trousers
    return im

# 1) sky / sea / sand
y = np.arange(H)[:, None, None]
sky = np.array([251, 252, 254]) * (1 - y / 340 * 0.06)
sea = np.array([38, 78, 118]) + 0 * y
sand = np.array([234, 226, 210]) + 0 * y
img = np.where(y < 330, sky, np.where(y < 560, sea, sand)) * np.ones((1, W, 1))
img = np.clip(img + rng.normal(0, 3, (H, W, 3)), 0, 255).astype(np.uint8)
im = figure(Image.fromarray(img, "RGB")).filter(ImageFilter.GaussianBlur(1.2))
im.save(os.path.join(OUT, "lifestyle-sky.jpg"), quality=88)

# 2) the same figure on a studio seamless (with a soft contact shadow)
img = np.full((H, W, 3), 247.0)
yy, xx = np.mgrid[0:H, 0:W]
img -= 40 * np.exp(-(((xx - 600) / 210) ** 2 + ((yy - 868) / 22) ** 2))[..., None]
img = np.clip(img + rng.normal(0, 1.5, (H, W, 3)), 0, 255).astype(np.uint8)
im = figure(Image.fromarray(img, "RGB")).filter(ImageFilter.GaussianBlur(1.2))
im.save(os.path.join(OUT, "lifestyle-seamless.jpg"), quality=88)
print("ok")
