"""Legibility comparator: Noir-on vs Noir-off per text element (legibility probe records, keyed by element path).
Pass rule (spec r11): ratio_on >= 0.98 * min(ratio_off, 3 if large else 4.5). Text the probe skipped as over-media
is judged from the screenshots (r11 pixel path): within the text's first line box, contrast between the 4th and
96th luminance percentiles, on >= 0.9 * min(off, 3); evidence tier "verified in WebKitGTK (pixel estimate)". Usage: compare_legibility.py OUTDIR [--pair fx-:off-] -> prints per-job verdicts, writes
OUTDIR/legibility-verdicts.json, exit 1 when any judged element fails."""
import json, glob, os, sys
out = sys.argv[1]
on_p, off_p = (sys.argv[sys.argv.index("--pair") + 1].split(":") if "--pair" in sys.argv else ("fx-", "off-"))
res, bad = {}, 0
try:
    from PIL import Image
except Exception:
    Image = None
_png = {}
def pix_ratio(jid, r):
    """Luminance spread inside the text box of a screenshot: the strokes are one tail, the surface the other."""
    if Image is None or "x" not in r or r.get("w", 0) < 4 or r.get("h", 0) < 4: return None
    f = os.path.join(out, jid + ".png")
    if f not in _png:
        try: _png[f] = Image.open(f).convert("RGB")
        except Exception: _png[f] = None
    im = _png[f]
    if im is None: return None
    W, H = im.size
    x0, y0 = max(0, r["x"]), max(0, r["y"]); x1, y1 = min(W, r["x"] + r["w"]), min(H, r["y"] + r["h"])
    if x1 - x0 < 4 or y1 - y0 < 4: return None
    lin = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    lum = sorted(0.2126 * lin(p[0] / 255) + 0.7152 * lin(p[1] / 255) + 0.0722 * lin(p[2] / 255) for p in (im.crop((x0, y0, x1, y1)).get_flattened_data() if hasattr(Image.Image, "get_flattened_data") else im.crop((x0, y0, x1, y1)).getdata()))
    lo, hi = lum[int(len(lum) * 0.04)], lum[min(len(lum) - 1, int(len(lum) * 0.96))]
    return (hi + 0.05) / (lo + 0.05)
MATRIX = "--matrix" in sys.argv   # mx-<fixture>-<theme>-<mode> against mx-off-<fixture> (6x7 theme x mode matrix)
THEMES = ["defaultTheme", "black", "gray", "sepia", "custom-navy", "custom-paper"]
MODES = ["smart", "studio-gray", "light-pill", "white-mat", "neutral-pad", "halo", "original"]
DARK = {"defaultTheme", "black", "gray", "custom-navy"}
cells = {}
def pairs():
    for f in sorted(glob.glob(os.path.join(out, (on_p if not MATRIX else "mx-") + "*.json"))):
        jid = os.path.basename(f)[:-5]
        if not MATRIX:
            base = jid[len(on_p):]; yield f, jid, base, off_p + base, None; continue
        if jid.startswith("mx-off-"): continue
        cell = next(((t, m) for t in THEMES for m in MODES if jid.endswith("-%s-%s" % (t, m))), None)
        if not cell: continue
        fxn = jid[3:-len("-%s-%s" % cell)]
        yield f, jid, jid[3:], "mx-off-" + fxn, cell
for f, jid, base, offid, cell in pairs():
    g = os.path.join(out, offid + ".json")
    if not os.path.exists(g): continue
    try: a, b = json.load(open(f)).get("legibility") or {}, json.load(open(g)).get("legibility") or {}
    except Exception: continue
    off = {r["k"] + "|" + r.get("t", ""): r for r in b.get("recs", []) if "r" in r}
    offm = {r["k"] + "|" + r.get("t", ""): r for r in b.get("recs", []) if r.get("skip") == "over-media"}
    judged = fails = skipped = pixj = 0; worst = []
    for r in a.get("recs", []):
        if "r" not in r:
            o = offm.get(r["k"] + "|" + r.get("t", ""))
            pon = pix_ratio(jid, r) if (o and r.get("skip") == "over-media") else None
            poff = pix_ratio(offid, o) if pon is not None else None
            if pon is None or poff is None: skipped += 1; continue
            pixj += 1; need = 0.9 * min(poff, 3.0)
            if pon + 1e-9 < need:
                fails += 1; worst.append({"t": r.get("t", "")[:40], "pix_on": round(pon, 2), "pix_off": round(poff, 2), "need": round(need, 2), "fg": r.get("fg")})
            continue
        o = off.get(r["k"] + "|" + r.get("t", ""))
        if not o: continue
        judged += 1
        need = 0.98 * min(o["r"], 3.0 if r.get("L") else 4.5)
        if r["r"] + 1e-9 < need:
            fails += 1; worst.append({"t": r.get("t", "")[:40], "on": r["r"], "off": o["r"], "need": round(need, 2), "fg": r.get("fg"), "bg": r.get("bg")})
    lightf = None
    if cell and cell[0] in DARK:   # OLED: under a dark theme no large light surface may remain (media excluded)
        try: lightf = (json.load(open(f)).get("core") or {}).get("light", {}).get("frac")
        except Exception: lightf = None
        if lightf is not None and lightf > 0.05:
            fails += 1; worst.append({"t": "light surface %.0f%% of viewport" % (100 * lightf)})
    res[base] = {"judged": judged, "pixel_judged": pixj, "fails": fails, "skipped": skipped, "light": lightf, "worst": worst[:6]}
    if cell: cells.setdefault(cell, [0, 0]); cells[cell][0] += 1; cells[cell][1] += (1 if fails else 0)
    bad += fails
    print("%-44s judged %3d  pixel %2d  fail %2d  skip %2d %s" % (base, judged, pixj, fails, skipped, "" if not fails else json.dumps(worst[:2])))
if MATRIX:
    print("\nmatrix cells (fixtures failing / fixtures judged):")
    print("%-14s" % "" + "".join("%-13s" % m for m in MODES))
    for t in THEMES: print("%-14s" % t + "".join("%-13s" % ("%d/%d" % (cells.get((t, m), [0, 0])[1], cells.get((t, m), [0, 0])[0])) for m in MODES))
json.dump(res, open(os.path.join(out, "legibility-verdicts.json"), "w"), indent=1)
print("TOTAL failing elements:", bad)
sys.exit(1 if bad else 0)
