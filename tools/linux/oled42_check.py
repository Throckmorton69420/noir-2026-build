#!/usr/bin/env python3
"""r15: grade the repo's 42-assertion OLED benchmark (oled-audit-suite/OLED-BENCHMARK-SPEC.md) from o42-* jobs.
In-page assertions come from oled-audit-suite/injected-auditor.js (runInPageOledAudit, run by the harness probe
"oled42" after the 800 px lazy-layer scroll and up to 3 portal triggers). Screenshot assertions are computed here:
  #1  INVALID_CAPTURE when visible text elements < 50 (live pages; small fixtures are reported, not failed)
  #5  the page CANVAS is exact #000000: the dominant colour of the screenshot at the points where nothing but
      <html>/<body> paints (the probe samples a 32 px grid with elementFromPoint); cards and bands are surfaces
  #6  no 32x32 px non-media cell that is LIGHT and NEUTRAL (mean Y > 0.35, mean max-min < 40): a white div, a light
      card, an unthemed frame. Media (img, video, canvas, picture, iframe, svg, url() backgrounds) are masked;
      saturated brand fills (a colour swatch, a brand button) are colour, not an unconverted surface
  #14 text the composite cannot judge (over a picture or gradient) is judged on the pixels of its first line box:
      4th-96th luminance percentile contrast >= 0.9 x (4.5, 3 large)
  Pages where Core stands down for the page's own dark design (native dark) report #5 #6 #8 #9 #39 as n/a: the
  author's dark design (canvas deepened to black, surfaces, controls, light islands) is kept by design (STATE.md R8);
  its TEXT is still held to #14 (r15 native-dark text floor).
  #22 every candidate logo crop keeps >= 2.5:1 between its ink and the ground around it
Usage: oled42_check.py DIR [--json OUT] [--live]   (--live: #1 fails the page instead of reporting it)"""
import json, os, sys, collections
from PIL import Image

def lin(v):
    v /= 255.0
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
LUT = [lin(v) for v in range(256)]
def Y(p): return 0.2126 * LUT[p[0]] + 0.7152 * LUT[p[1]] + 0.0722 * LUT[p[2]]
def cr(a, b): return (max(a, b) + 0.05) / (min(a, b) + 0.05)

def screen(png, au):
    im = Image.open(png).convert("RGB"); W, H = im.size
    s = W / float(au.get("vw") or W)
    mask = Image.new("1", (W, H), 0); mp = mask.load()
    for x, y, w, h in au.get("media") or []:
        for yy in range(max(0, int(y * s)), min(H, int((y + h) * s))):
            for xx in range(max(0, int(x * s)), min(W, int((x + w) * s))): mp[xx, yy] = 1
    px = im.load(); hist = collections.Counter(); islands = []
    C = int(32 * s)
    for cy in range(0, H - C + 1, C):
        for cx in range(0, W - C + 1, C):
            n = 0; ys = 0.0; chs = 0; nl = 0
            for yy in range(cy, cy + C, 2):
                for xx in range(cx, cx + C, 2):
                    if mp[xx, yy]: continue
                    p = px[xx, yy]; yv = Y(p); n += 1; ys += yv; hist[p] += 1; chs += max(p) - min(p); nl += yv > 0.35
            # a SURFACE: most of the cell is light (big light glyphs on black leave most of their cell dark)
            if n >= (C * C // 4) * 0.9 and ys / n > 0.35 and nl / n > 0.6 and chs / n < 40: islands.append((cx / s, cy / s, round(ys / n, 3)))
    dom = hist.most_common(1)[0] if hist else ((0, 0, 0), 0)
    cv = collections.Counter(px[min(W - 1, int(x * s)), min(H - 1, int(y * s))] for x, y in au.get("canvasPts") or [])
    canvas = cv.most_common(1)[0][0] if cv else None
    ptxt = []
    for t in (au.get("metrics") or {}).get("pixelText") or []:
        x0, y0, x1, y1 = int(t["x"] * s), int(t["y"] * s), int((t["x"] + t["w"]) * s), int((t["y"] + t["h"]) * s)
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W, x1), min(H, y1)
        if x1 - x0 < 4 or y1 - y0 < 4: continue
        ys = sorted(Y(px[xx, yy]) for yy in range(y0, y1) for xx in range(x0, x1))
        rr = cr(ys[int(len(ys) * 0.04)], ys[min(len(ys) - 1, int(len(ys) * 0.96))])
        ptxt.append((t, rr))
    logos = []
    for L in (au.get("metrics") or {}).get("candidateLogos") or []:
        r = L.get("rect") or {}; x0, y0, w, h = int(r.get("x", 0) * s), int(r.get("y", 0) * s), int(r.get("w", 0) * s), int(r.get("h", 0) * s)
        if w < 6 or h < 6 or x0 < 2 or y0 < 2 or x0 + w > W - 2 or y0 + h > H - 2: continue
        ground = sorted(Y(px[xx, yy]) for xx, yy in [(x0 - 2, y0 + h // 2), (x0 + w + 1, y0 + h // 2), (x0 + w // 2, y0 - 2), (x0 + w // 2, y0 + h + 1)])
        g = ground[1]
        ys = sorted(Y(px[xx, yy]) for yy in range(y0, y0 + h, 2) for xx in range(x0, x0 + w, 2))
        ink = max(cr(ys[int(len(ys) * 0.02)], g), cr(ys[int(len(ys) * 0.98)], g))
        logos.append({"src": (L.get("src") or "")[-60:], "rect": [r.get("x"), r.get("y"), r.get("w"), r.get("h")], "ink": round(ink, 2)})
    return dom, islands, logos, canvas, ptxt

out = sys.argv[1]; live = "--live" in sys.argv; rows = []; fails = 0
for f in sorted(os.listdir(out)):
    if not (f.startswith("o42-") and f.endswith(".json")): continue
    j = json.load(open(os.path.join(out, f))); au = j.get("oled42")
    if isinstance(au, str):
        try: au = json.loads(au)
        except Exception: au = {"err": au}
    png = os.path.join(out, f[:-5] + ".png"); row = {"job": f[:-5], "regs": [], "notes": []}
    if not isinstance(au, dict) or au.get("err") or not os.path.exists(png):
        row["regs"].append(("NO_AUDIT", str((au or {}).get("err") if isinstance(au, dict) else au)[:120])); rows.append(row); continue
    if (au.get("textEls") or 0) < 50:
        (row["regs"] if live else row["notes"]).append(("A1_INVALID_CAPTURE", "%d visible text elements" % (au.get("textEls") or 0)))
    for r in au.get("regressions") or []:
        row["regs"].append((r.get("id"), "%s %s %s" % (r.get("severity"), r.get("selector"), (r.get("message") or "")[:140])))
    # r15b: #35/#36 are judged on Noir's own content world (harness oled42noir); the page-world counters only ever saw the
    # page's scripts (Noir runs in its own world), so their findings become notes.
    nt = j.get("oled42noir")
    if isinstance(nt, str):
        try: nt = json.loads(nt)
        except Exception: nt = None
    if isinstance(nt, dict):
        keep = []
        for k, m in row["regs"]:
            if k in ("G36_STYLE_READS_DURING_SCROLL", "G35_FORCED_SYNC_LAYOUT_THRASHING"): row["notes"].append(("page " + k, "page's own scripts, not Noir: " + m[:80]))
            else: keep.append((k, m))
        row["regs"] = keep
        # #36 is judged on the spec's own setup: a smooth scroll on the page at rest (harness pure36), Noir's reads counted
        # in its world, the auditor's threshold (15). The lazy-layer scroll during Noir's first pass is kept as a note.
        p36 = j.get("pure36") or {}
        pr = (p36.get("noir") or {}).get("reads") if isinstance(p36, dict) else None
        pm = (p36.get("page") or {}).get("m", 0) if isinstance(p36, dict) else 0
        if pr is None: row["regs"].append(("G36_STYLE_READS_DURING_SCROLL", "pure-scroll phase did not run"))
        elif pr > 15 and not pm: row["regs"].append(("G36_STYLE_READS_DURING_SCROLL", "Noir called getComputedStyle %d times during a smooth scroll at rest" % pr))
        elif pr > 15: row["notes"].append(("G36 mounts", "%d reads while the page mounted %d nodes" % (pr, pm)))
        if (nt.get("styleReadsDuringScroll") or 0) > 15: row["notes"].append(("G36 first pass", "%d reads during the lazy-layer scroll in Noir's first pass" % nt["styleReadsDuringScroll"]))
        row["pure36"] = pr
        if (nt.get("interleavedReadAfterWriteCount") or 0) > 25: row["regs"].append(("G35_FORCED_SYNC_LAYOUT_THRASHING", "Noir: %d getComputedStyle-after-write cycles" % nt["interleavedReadAfterWriteCount"]))
        row["noirTel"] = nt
    dom, islands, logos, canvas, ptxt = screen(png, au)
    core = j.get("core") or {}
    standdown = isinstance(core.get("core"), dict) and core["core"].get("active") is False and core.get("nd") == "1"
    if standdown:
        keep = []
        for k, m in row["regs"]:
            if k in ("B8_ROOT_NOT_OLED_BLACK", "B8_COLOR_SCHEME_NOT_DARK", "H39_CSSOM_INSERTRULE_IGNORED", "B6_LIGHT_ISLAND", "C9_CONTROL_MERGED_INTO_BG"): row["notes"].append(("n/a " + k, "native-dark stand-down: " + m[:80]))
            else: keep.append((k, m))
        row["regs"] = keep
    for x, y, v in islands[:6]: (row["notes"] if standdown else row["regs"]).append((("n/a " if standdown else "") + "B6_LIGHT_ISLAND", ("native-dark stand-down (author design): " if standdown else "") + "32px cell at %d,%d Y=%.2f" % (x, y, v)))
    if canvas is not None and canvas != (0, 0, 0) and not standdown: row["regs"].append(("B5_CANVAS_NOT_000", "canvas %s (dominant overall %s)" % (canvas, dom[0])))
    elif canvas is not None and canvas != (0, 0, 0): row["notes"].append(("n/a B5_CANVAS", "native-dark stand-down canvas %s" % (canvas,)))
    for t, rr in ptxt:
        need = 0.9 * (3.0 if t.get("large") else 4.5)
        if rr < need: row["regs"].append(("D14_TEXT_OVER_MEDIA", "%.2f:1 (pixels) '%s' at %d,%d" % (rr, t.get("text"), t["x"], t["y"])))
    row["pixelText"] = len(ptxt)
    for L in logos:
        if L["ink"] < 2.5: row["regs"].append(("E22_LOGO_INVISIBLE", "%s ink %.2f:1 at %s" % (L["src"], L["ink"], L["rect"])))
    row["triggered"] = au.get("triggered"); row["textEls"] = au.get("textEls"); row["tel"] = au.get("telemetry")
    rows.append(row)
for r in rows:
    fails += len(r["regs"])
    print("%-40s %3d regressions  text %s  portals %s  pixel-judged %s" % (r["job"], len(r["regs"]), r.get("textEls"), r.get("triggered"), r.get("pixelText")))
    for k, m in r["regs"]: print("   FAIL %-32s %s" % (k, m))
    for k, m in r["notes"]: print("   note %-32s %s" % (k, m))
by = collections.Counter(k for r in rows for k, _ in r["regs"])
print("BY ASSERTION", dict(by.most_common()))
print("FAILS", fails)
if "--json" in sys.argv: json.dump(rows, open(sys.argv[sys.argv.index("--json") + 1], "w"), indent=1)
