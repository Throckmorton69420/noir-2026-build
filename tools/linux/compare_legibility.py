"""Legibility comparator: Noir-on vs Noir-off per text element (legibility probe records, keyed by element path).
Pass rule (spec r11): ratio_on >= 0.98 * min(ratio_off, 3 if large else 4.5). Records the probe skipped (over media)
are counted, not judged. Usage: compare_legibility.py OUTDIR [--pair fx-:off-] -> prints per-job verdicts, writes
OUTDIR/legibility-verdicts.json, exit 1 when any judged element fails."""
import json, glob, os, sys
out = sys.argv[1]
on_p, off_p = (sys.argv[sys.argv.index("--pair") + 1].split(":") if "--pair" in sys.argv else ("fx-", "off-"))
res, bad = {}, 0
for f in sorted(glob.glob(os.path.join(out, on_p + "*.json"))):
    jid = os.path.basename(f)[:-5]; base = jid[len(on_p):]
    g = os.path.join(out, off_p + base + ".json")
    if not os.path.exists(g): continue
    try: a, b = json.load(open(f)).get("legibility") or {}, json.load(open(g)).get("legibility") or {}
    except Exception: continue
    off = {r["k"] + "|" + r.get("t", ""): r for r in b.get("recs", []) if "r" in r}
    judged = fails = skipped = 0; worst = []
    for r in a.get("recs", []):
        if "r" not in r: skipped += 1; continue
        o = off.get(r["k"] + "|" + r.get("t", ""))
        if not o: continue
        judged += 1
        need = 0.98 * min(o["r"], 3.0 if r.get("L") else 4.5)
        if r["r"] + 1e-9 < need:
            fails += 1; worst.append({"t": r.get("t", "")[:40], "on": r["r"], "off": o["r"], "need": round(need, 2), "fg": r.get("fg"), "bg": r.get("bg")})
    res[base] = {"judged": judged, "fails": fails, "skipped": skipped, "worst": worst[:6]}
    bad += fails
    print("%-44s judged %3d  fail %2d  skip %2d %s" % (base, judged, fails, skipped, "" if not fails else json.dumps(worst[:2])))
json.dump(res, open(os.path.join(out, "legibility-verdicts.json"), "w"), indent=1)
print("TOTAL failing elements:", bad)
sys.exit(1 if bad else 0)
