#!/usr/bin/env python3
"""r15 A2: grade bf-* jobs (fixtures/bfcache-a.html restored from the back/forward cache). Pass: the page was really
restored from the cache (a second pageshow with persisted=true after a persisted pagehide), Noir's Core is active on
the restored page, the canvas is the theme's (black on Black) and the copy is light. Usage: bf_check.py DIR"""
import json, os, re, sys
out = sys.argv[1]; fails = 0; seen = 0
def L(c):
    m = re.match(r"oklch\(([\d.]+)", c or ""); return float(m.group(1)) if m else None
for f in sorted(os.listdir(out)):
    if not (f.startswith("bf-") and f.endswith(".json")): continue
    j = json.load(open(os.path.join(out, f))); ex = (j.get("core") or {}).get("extra") or {}; seen += 1
    bf = json.loads(ex.get("bf") or "{}"); shows = bf.get("shows") or []
    restored = len(shows) >= 2 and shows[-1].get("persisted") and ex.get("hide") == "true"
    lt, lb = L(ex.get("text")), L(ex.get("body"))
    bad = []
    if not restored: bad.append("not restored from the cache (%s)" % shows)
    if not ex.get("core"): bad.append("Core off after restore")
    if lt is None or lt < 0.7: bad.append("copy not light: %s" % ex.get("text"))
    if "-black-" in f and (lb is None or lb > 0.001): bad.append("canvas not black: %s" % ex.get("body"))
    fails += bool(bad)
    print("%s %-28s restored=%s core=%s body=%s text=%s %s" % ("FAIL" if bad else "ok  ", f[:-5], bool(restored), ex.get("core"), ex.get("body"), ex.get("text"), "; ".join(bad)))
if not seen: print("FAIL no bf jobs"); fails += 1
print("FAILS", fails)
