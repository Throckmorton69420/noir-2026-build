"""Photographic-style eyewear packshots for the cross-origin PDP fixture (no real brand art): shaded acetate with
specular bands, semi-transparent tinted lenses (partial alpha, as real transparent packshots have), metal hinges, a
soft contact shadow, sensor noise. Writes PNG (alpha) and JPEG on #fff / #f6f6f6 into fixtures/assets/xo/."""
import os, sys, numpy as np
from PIL import Image, ImageFilter, ImageDraw
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
W, H, S = 1200, 600, 2
rng = np.random.default_rng(7)
def rrect_mask(w, h, box, r, width=None):
    m = Image.new("L", (w, h), 0); d = ImageDraw.Draw(m)
    if width: d.rounded_rectangle(box, r, outline=255, width=width)
    else: d.rounded_rectangle(box, r, fill=255)
    return np.asarray(m, dtype=np.float32) / 255
def frame(name, base, lens, lens_a, pattern=None):
    w, h = W * S, H * S
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    def lr(cx): return [cx - 190 * S, 180 * S, cx + 190 * S, 430 * S]
    rims = np.zeros((h, w), np.float32); lenses = np.zeros((h, w), np.float32)
    for cx in (360 * S, 840 * S):
        rims = np.maximum(rims, rrect_mask(w, h, lr(cx), 70 * S, width=34 * S))
        b = lr(cx); lenses = np.maximum(lenses, rrect_mask(w, h, [b[0] + 20 * S, b[1] + 20 * S, b[2] - 20 * S, b[3] - 20 * S], 52 * S))
    bridge = rrect_mask(w, h, [540 * S, 205 * S, 660 * S, 245 * S], 16 * S)
    temples = rrect_mask(w, h, [70 * S, 200 * S, 175 * S, 228 * S], 10 * S) + rrect_mask(w, h, [1025 * S, 200 * S, 1130 * S, 228 * S], 10 * S)
    acetate = np.clip(rims + bridge + temples, 0, 1)
    hinge = rrect_mask(w, h, [150 * S, 205 * S, 185 * S, 222 * S], 4 * S) + rrect_mask(w, h, [1015 * S, 205 * S, 1050 * S, 222 * S], 4 * S)
    # shading: vertical falloff + specular band along the top of the rims
    shade = 0.75 + 0.5 * (1 - yy / h)
    spec = np.exp(-((yy - 200 * S) / (7 * S)) ** 2) * 0.9 + np.exp(-((yy - 405 * S) / (5 * S)) ** 2) * 0.35
    col = np.zeros((h, w, 3), np.float32)
    base = np.array(base, np.float32)
    if pattern == "havana":
        n = np.asarray(Image.fromarray((rng.random((h // 24, w // 24)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
        mix = np.clip((n - 0.45) * 3, 0, 1)[..., None]
        c1, c2 = np.array([92, 52, 22], np.float32), np.array([200, 140, 60], np.float32)
        col = c1 * (1 - mix) + c2 * mix
    else:
        col[:] = base
    col = col * shade[..., None] + spec[..., None] * 200
    lensc = np.array(lens, np.float32)[None, None, :] * (0.85 + 0.3 * (1 - yy / h))[..., None]
    lens_spec = np.clip(np.exp(-(((xx % (480 * S)) - (150 * S) - (yy - 220 * S) * 0.4) / (6 * S)) ** 2) * (yy < 300 * S) * (yy > 200 * S), 0, 1) * 0.5
    lensc = lensc + lens_spec[..., None] * 255
    metal = np.array([205, 205, 210], np.float32) * (0.7 + 0.4 * (1 - (yy % (17 * S)) / (17 * S)))[..., None]
    rgb = np.zeros((h, w, 3), np.float32); a = np.zeros((h, w), np.float32)
    la = lenses * (1 - acetate) * lens_a
    rgb = lensc * la[..., None]; a = la.copy()
    rgb = rgb * (1 - acetate[..., None]) + col * acetate[..., None]; a = np.maximum(a, acetate)
    hm = np.clip(hinge, 0, 1); rgb = rgb * (1 - hm[..., None]) + metal * hm[..., None]; a = np.maximum(a, hm)
    # contact shadow (alpha only, black)
    sh = Image.fromarray((np.clip(rrect_mask(w, h, [180 * S, 470 * S, 1020 * S, 520 * S], 25 * S), 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(28 * S))
    sha = np.asarray(sh, np.float32) / 255 * 0.42
    out_a = a + sha * (1 - a)
    rgb_p = rgb * a[..., None]  # premultiplied; shadow colour black
    rgb_u = np.where(out_a[..., None] > 1e-4, rgb_p / np.maximum(out_a[..., None], 1e-4), 0)
    rgb_u += rng.normal(0, 2.2, rgb_u.shape) * (out_a[..., None] > 0.05)
    img = np.dstack([np.clip(rgb_u, 0, 255), np.clip(out_a * 255, 0, 255)]).astype(np.uint8)
    im = Image.fromarray(img, "RGBA").resize((W, H), Image.LANCZOS)
    im.save(os.path.join(OUT, name + ".png"))
    for bgn, bg in (("w", (255, 255, 255)), ("f6", (246, 246, 246))):
        b = Image.new("RGBA", im.size, bg + (255,)); b.alpha_composite(im); b.convert("RGB").save(os.path.join(OUT, "%s-%s.jpg" % (name, bgn)), quality=88)
    sw = im.crop((150, 150, 600, 470)).resize((180, 128), Image.LANCZOS)
    sw.save(os.path.join(OUT, name + "-sw.png"))
    b = Image.new("RGBA", sw.size, (255, 255, 255, 255)); b.alpha_composite(sw); b.convert("RGB").save(os.path.join(OUT, name + "-sw.jpg"), quality=88)
frame("black-green", [22, 22, 24], [40, 70, 50], 0.86)
frame("havana", [0, 0, 0], [70, 55, 35], 0.8, "havana")
frame("grey", [70, 72, 76], [55, 58, 62], 0.85)
frame("navy", [18, 26, 58], [45, 55, 80], 0.85)
frame("crystal", [210, 214, 218], [120, 120, 125], 0.45)
# a lifestyle photo (opaque, no backdrop) and an infographic with dark text on white (must stay legible)
g = np.linspace(0, 1, 1200)[None, :, None] * np.array([40, 80, 140]) + np.linspace(1, 0, 600)[:, None, None] * np.array([200, 150, 90])
Image.fromarray(np.clip(g + rng.normal(0, 6, (600, 1200, 3)), 0, 255).astype(np.uint8)).save(os.path.join(OUT, "lifestyle.jpg"), quality=85)
inf = Image.new("RGB", (900, 500), "white"); d = ImageDraw.Draw(inf)
for i, t in enumerate(["Lens: crystal green G-15", "UV protection: 100%", "Frame: acetate, 52-20-145", "Made in Italy"]):
    d.text((40, 40 + 100 * i), t, fill=(20, 20, 20), font_size=44)
inf.save(os.path.join(OUT, "spec-sheet.png"))
print("ok")
