#!/usr/bin/env python3
"""Contact sheets of every pixel regression in a capture tree: WITHOUT (left) | WITH (right) crop around each flagged
text box, labelled. tools/triage.py CAPTURE_DIR OUT_DIR [--max 12]  ->  OUT_DIR/<slug>.png + index.txt
Crops use the same viewport snapshot the measurement used (shotWithout/shotWith) and the text's page Y."""
import json, os, sys
from PIL import Image, ImageDraw

def main():
    cap, out = sys.argv[1], sys.argv[2]
    mx = int(sys.argv[sys.argv.index("--max") + 1]) if "--max" in sys.argv else 12
    os.makedirs(out, exist_ok=True)
    index = []
    for slug in sorted(os.listdir(cap)):
        d = os.path.join(cap, slug)
        try:
            c = json.load(open(os.path.join(d, "capture.json")))
        except Exception:
            continue
        regs = c.get("regressions", [])[:mx]
        if not regs:
            continue
        tiles = []
        for r in regs:
            try:
                a = Image.open(os.path.join(d, f"without_{r['shotWithout']}.png")).convert("RGB")
                b = Image.open(os.path.join(d, f"with_{r['shotWith']}.png")).convert("RGB")
            except Exception:
                continue
            s = a.size[0] / 1280.0
            def crop(img, shot):
                vy = (r["pageY"] - shot * 765) * s
                # the last viewport of a page may be scroll-clamped, so the nominal offset can overshoot: clamp
                top = max(0, min(int(vy - 70 * s), img.size[1] - int(160 * s))); bot = min(img.size[1], int(top + 160 * s))
                return img.crop((0, top, img.size[0], bot)).resize((640, int((bot - top) * 640 / img.size[0])))
            ca, cb = crop(a, r["shotWithout"]), crop(b, r["shotWith"])
            t = Image.new("RGB", (1290, max(ca.size[1], cb.size[1]) + 18), (255, 0, 255))
            t.paste(ca, (0, 18)); t.paste(cb, (650, 18))
            ImageDraw.Draw(t).text((4, 3), f"\"{r['text'][:60]}\"  {r['without']} -> {r['with']}  (v{r['shotWithout']}/{r['shotWith']})", fill=(255, 255, 255))
            tiles.append(t)
        if not tiles:
            continue
        H = sum(t.size[1] + 6 for t in tiles)
        sheet = Image.new("RGB", (1290, H), (40, 40, 40)); y = 0
        for t in tiles:
            sheet.paste(t, (0, y)); y += t.size[1] + 6
        p = os.path.join(out, slug[:60] + ".png"); sheet.save(p)
        index.append(f"{len(c.get('regressions', []))}\t{c['entry']}\t{p}")
    open(os.path.join(out, "index.txt"), "w").write("\n".join(index) + "\n")
    print("\n".join(index))

if __name__ == "__main__":
    main()
