#!/usr/bin/env python3
"""r15b — benchmark #15, relative gray-ramp monotonicity (OLED-BENCHMARK-SPEC.md): inside one component, the title, the
body copy and the muted caption keep their order, L(heading) >= L(body) > L(muted) > L(background), i.e. muted copy is
never brighter than the headline and the three are not crushed to one grey.

Judged against the author: the legibility matrix pairs every themed job (mx-<fixture>-<theme>-<mode>) with the same
fixture without Noir (mx-off-<fixture>); the probe records each text element's path, contrast against its own ground and
colours. A component is a heading (h1-h6) with a body paragraph (p, >= 40 chars) and a muted element that the AUTHOR made
clearly quieter than the body (author contrast <= 0.9 x body's) yet readable (>= 2:1; a stroked
headline with a fill matching its ground is not muted copy), all three on one ground in both runs, found under the
heading's parent (or one level up). Under Noir the order must hold, with distance from the ground measured as contrast:
r(h) >= 0.95 r(b), r(b) >= 1.05 r(m), r(m) > 1.2. Prints FAIL lines and "FAILS n"; exit 1 on any failure.
Usage: ramp_check.py OUTDIR"""
import json, os, re, sys, glob

def recs(path):
    try: j = json.load(open(path))
    except Exception: return None
    L = j.get("legibility")
    if isinstance(L, str):
        try: L = json.loads(L)
        except Exception: return None
    if not isinstance(L, dict): return None
    return {r["k"]: r for r in L.get("recs") or [] if isinstance(r, dict) and r.get("k") and isinstance(r.get("r"), (int, float))}

def last(k): return k.rsplit("/", 1)[-1]
def tag(k): return re.sub(r"\[\d+\]$", "", last(k))
def parent(k): return k.rsplit("/", 1)[0]

MUTED = re.compile(r"^(small|time|figcaption|cite|span|div|p|dd|li|footer)$")

def components(off):
    out = []
    for hk, h in off.items():
        if not re.match(r"^h[1-6]$", tag(hk)): continue
        for up in (1, 2):
            base = hk
            for _ in range(up): base = parent(base)
            inside = [k for k in off if k.startswith(base + "/") and k != hk and not k.startswith(hk + "/")]
            body = [k for k in inside if tag(k) == "p" and len(off[k].get("t") or "") >= 40 and not re.match(r"^h[1-6]$", tag(k))]
            if not body: continue
            b = max(body, key=lambda k: off[k]["r"])
            # the author's muted copy: clearly quieter than the body, same ground, not a link or a heading
            mut = [k for k in inside if k != b and MUTED.match(tag(k)) and not k.startswith(b + "/") and not b.startswith(k + "/")
                   and 2.0 <= off[k]["r"] <= 0.9 * off[b]["r"] and off[k].get("bg") == off[b].get("bg") == h.get("bg")]
            if not mut: continue
            if off[hk]["r"] < 0.95 * off[b]["r"]: break   # the author's own heading is quieter than its body: no ramp to keep
            out.append((hk, b, mut))
            break
    return out

def main():
    out = sys.argv[1]; fails = 0; judged = 0
    offs = {}
    for f in glob.glob(os.path.join(out, "mx-off-*.json")):
        offs[os.path.basename(f)[7:-5]] = recs(f)
    for f in sorted(glob.glob(os.path.join(out, "mx-*.json"))):
        name = os.path.basename(f)[3:-5]
        if name.startswith("off-"): continue
        fx = next((n for n in sorted(offs, key=len, reverse=True) if name.startswith(n + "-")), None)
        if not fx or not offs.get(fx): continue
        th = recs(f)
        if not th: continue
        for hk, b, muts in components(offs[fx]):
            if hk not in th or b not in th: continue
            for m in muts:
                if m not in th: continue
                gh, gb, gm = th[hk].get("bg"), th[b].get("bg"), th[m].get("bg")
                if not (gh == gb == gm): continue          # Noir put them on different grounds: not one ramp
                judged += 1
                rh, rb, rm = th[hk]["r"], th[b]["r"], th[m]["r"]
                bad = []
                if rh < 0.95 * rb: bad.append("heading %.2f < body %.2f" % (rh, rb))
                if rb < 1.05 * rm: bad.append("body %.2f not above muted %.2f" % (rb, rm))
                if rm <= 1.2: bad.append("muted %.2f on its ground" % rm)
                if bad:
                    fails += 1
                    print("FAIL %-44s %s | %s | %s : %s" % (name, last(hk), last(b), m.split("/", 3)[-1][-40:], "; ".join(bad)))
    print("judged %d ramps" % judged)
    print("FAILS %d" % fails)
    sys.exit(1 if fails else 0)

if __name__ == "__main__":
    main()
