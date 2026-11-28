#!/usr/bin/env python3
"""Capture pages with and without Noir — the replacement for driving the user's Safari.

Runs the real-WebKit harness (same engine and the same built standalone.js Safari's Mac Extension injects) on each
URL or fixture, then composes per-viewport side-by-sides and a summary. Nothing touches the user's browser.

Usage:
  tools/capture.py URL_OR_FIXTURE [...]            # or: tools/capture.py --list urls.txt
  env NOIR_CAPTURE_THEME=black|defaultTheme|gray|sepia  NOIR_CAPTURE_MODE=smart|studio-gray|...  NOIR_LIVE_SETTLE_MS=6000

Output: .build/capture/<slug>/
  side_<n>.png     viewport n: WITHOUT Noir (left) | WITH Noir (right), half scale — open only the ones you need
  without_<n>.png / with_<n>.png   full-resolution viewport snapshots
  capture.json     pixel regressions (text, ratios, viewport index), console errors both runs, Noir internals
  summary.md       the short version: regressions grouped by viewport, console errors, internals
"""
import json, os, subprocess, sys
from PIL import Image

BUILD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get("NOIR_CAPTURE_OUT") or os.path.join(BUILD, ".build", "capture")


def compose(d):
    n = 0
    while os.path.exists(os.path.join(d, f"without_{n}.png")) and os.path.exists(os.path.join(d, f"with_{n}.png")):
        a, b = Image.open(os.path.join(d, f"without_{n}.png")), Image.open(os.path.join(d, f"with_{n}.png"))
        w, h = a.size[0] // 2, a.size[1] // 2
        side = Image.new("RGB", (w * 2 + 8, h), (255, 0, 255))
        side.paste(a.convert("RGB").resize((w, h)), (0, 0))
        side.paste(b.convert("RGB").resize((w, h)), (w + 8, 0))
        side.save(os.path.join(d, f"side_{n}.png"))
        n += 1
    return n


def summarize(d):
    c = json.load(open(os.path.join(d, "capture.json")))
    regs = c.get("regressions", [])
    lines = [f"# {c['entry']}  (theme {c['theme']}, mode {c['mode']})", "",
             f"- {c['boxes']} on-screen text boxes measured; **{len(regs)} pixel regressions** "
             f"(with Noir < 0.85 x min(without, 4.5|3.0))"]
    h = c.get("hydration", {})
    if h and not h.get("valid", True) and c["entry"].startswith("http"):
        lines.insert(1, f"**INVALID_CAPTURE: {h.get('why')}** (title \"{h.get('title')}\") — the counts below prove nothing.\n")
    i = c.get("internals", {})
    if i:
        lines.append(f"- Noir: coreActive={i.get('coreActive')} enhActive={i.get('enhActive')} shield={i.get('shieldPresent')} "
                     f"bodyBg={i.get('bodyBg')} surfaces={i.get('surfaceTagged')}")
    by = {}
    for r in regs:
        by.setdefault(r.get("shotWith", 0), []).append(r)
    for shot in sorted(by):
        lines.append(f"\n## viewport {shot} → side_{shot}.png")
        for r in by[shot][:12]:
            lines.append(f"- \"{r['text']}\" {r['without']} → {r['with']} (bg spread {r.get('spreadWith')})")
    for k in ("consoleWithout", "consoleWith"):
        try:
            logs = json.loads(c.get(k) or "[]")
        except Exception:
            logs = []
        if logs:
            lines.append(f"\n## console ({k[7:].lower()} Noir): {len(logs)}")
            lines += [f"- {l}" for l in logs[:15]]
    open(os.path.join(d, "summary.md"), "w").write("\n".join(lines) + "\n")
    return len(regs)


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        return 2
    if args[0] == "--list":
        entries = [l.strip() for l in open(args[1]) if l.strip() and not l.startswith("#")]
    else:
        entries = args
    os.makedirs(OUT, exist_ok=True)
    lst = os.path.join(OUT, f"_entries.{os.getpid()}.txt")
    open(lst, "w").write("\n".join(entries) + "\n")
    env = dict(os.environ)
    env.setdefault("NOIR_LIVE_SETTLE_MS", "6000")
    r = subprocess.run([os.path.join(BUILD, ".build", "test_webkit"), "--capture", lst, OUT, BUILD], env=env,
                       capture_output=True, text=True)
    dirs = [l.split("→ ")[-1].strip() for l in r.stdout.splitlines() if l.startswith("== capture")]
    if r.returncode != 0 or not dirs:
        print(r.stdout[-2000:], r.stderr[-2000:])
        return r.returncode or 2
    for d in dirs:
        n = compose(d)
        regs = summarize(d)
        print(f"{d}: {n} viewports, {regs} pixel regressions → summary.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
