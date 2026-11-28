#!/usr/bin/env python3
"""Real-Safari legibility check (uses the user's installed, enabled Patched-Noir).

Loads a URL in Safari's FRONT window (open a dedicated test window first), scrolls through the page running
legibility-probe.js at each viewport (the probe hit-tests, so it only measures what is on screen), merges the
records (worst ratio per element) and compares them with a no-Noir baseline captured by
`test_webkit --dump-control URL out.json` — same invariant as the harness:
    with Noir >= min(without Noir, 4.5 | 3.0 large) * 0.98

Usage: tools/safari_legibility.py URL baseline.json [settle_seconds] [--keep-url]
Requires Safari > Develop > "Allow JavaScript from Apple Events" (already on for this user).
"""
import json, os, subprocess, sys, time

BUILD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def osa(script):
    r = subprocess.run(["osascript", "-"], input=script, capture_output=True, text=True, timeout=120)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.strip())
    return r.stdout.strip()

def js(code):
    esc = code.replace("\\", "\\\\").replace('"', '\\"')
    return osa(f'tell application "Safari" to do JavaScript "{esc}" in current tab of front window')

def main():
    url, base_path = sys.argv[1], sys.argv[2]
    settle = float(sys.argv[3]) if len(sys.argv) > 3 and not sys.argv[3].startswith("--") else 6.0
    if "--keep-url" not in sys.argv:
        osa(f'tell application "Safari" to set URL of current tab of front window to "{url}"')
        time.sleep(settle)
    probe = open(os.path.join(BUILD, "legibility-probe.js")).read()
    wrapped = "(function(){" + probe + "})()"
    height = int(float(js("String(Math.max(document.documentElement.scrollHeight, document.body.scrollHeight))") or 0))
    view = int(float(js("String(innerHeight)") or 800))
    merged = {}
    y = 0
    while True:
        js(f"window.scrollTo(0,{y}); 'ok'")
        time.sleep(0.9)
        out = json.loads(js(wrapped))
        for rec in out.get("recs", []):
            k = rec.get("k")
            if not k:
                continue
            prev = merged.get(k)
            if prev is None or ("r" in rec and ("r" not in prev or rec["r"] < prev["r"])):
                merged[k] = rec
        y += int(view * 0.85)
        if y >= height or y > 30000:
            break
    js("window.scrollTo(0,0); 'ok'")
    base = json.load(open(base_path))
    fails, compared = [], 0
    for k, b in base.items():
        if "r" not in b or k not in merged or "r" not in merged[k] or merged[k].get("t") != b.get("t"):
            continue
        compared += 1
        req = min(b["r"], 3.0 if b.get("L") == 1 else 4.5)
        if merged[k]["r"] < req * 0.98:
            fails.append({"text": b.get("t"), "without": b["r"], "with": merged[k]["r"], "fgWith": merged[k].get("fg"), "bgWith": merged[k].get("bg"), "key": k})
    print(f"SAFARI {url}: {len(merged)} measured, {compared} compared → {len(fails)} regressions")
    for f in fails[:15]:
        print(f"   \"{f['text']}\" {f['without']}→{f['with']}  with: {f['fgWith']} on {f['bgWith']}")
    out_path = os.path.join(BUILD, ".build", "safari", "report_" + url.split("//")[-1].strip("/").replace("/", "_") + ".json")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    json.dump({"url": url, "measured": len(merged), "compared": compared, "regressions": fails}, open(out_path, "w"), indent=1)
    return 0 if not fails else 1

if __name__ == "__main__":
    sys.exit(main())
