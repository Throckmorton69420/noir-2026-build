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
import json, os, re, subprocess, sys
from urllib.parse import urlparse

BUILD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get("NOIR_CAPTURE_OUT") or os.path.join(BUILD, ".build", "capture")


def compose(d):
    from PIL import Image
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


# r12: high-precision INVALID_CAPTURE signals. A page that is an error, a login/sign-in wall or a challenge must never
# report "0 regressions". Only strong signals count: the main-frame HTTP status, a redirect whose final PATH is an
# auth/challenge route, or an error-page <title>/<h1>. Never generic header links ("Log in", "Sign in") — those appear
# on nearly every valid page.
AUTH_PATH = re.compile(r"^/(?:[a-z]{2}(?:[-_][a-z]{2})?/)?(?:account/)?(?:login|log-in|signin|sign-in|sign_in|auth|authenticate|challenge|captcha)(?:[/?#._-]|$)", re.I)
ERROR_TEXT = re.compile(r"^\s*(?:(?:error\s*)?(?:404|403|410|500|502|503)\b.*|.*\b(?:page|content)\s+(?:not\s+found|cannot\s+be\s+found|could\s*n[o']t\s+be\s+found|does\s*n[o']t\s+exist)\b.*|not\s+found|.*\bthis page (?:is|was) (?:not available|removed)\b.*)\s*$", re.I)


def classify_capture(entry, hydration):
    """Return (valid, why) for one capture. `hydration` = the harness record: title, h1, textNodes, mainH, valid, why,
    httpStatus, finalURL. Pure function (unit-tested in tools/test_capture_validity.py)."""
    h = hydration or {}
    if not str(entry).startswith("http"):
        return True, ""                                    # local fixtures: always valid
    st = h.get("httpStatus")
    if isinstance(st, int) and st >= 400:
        return False, f"HTTP {st}"
    fin = h.get("finalURL") or ""
    if fin:
        fp, ep = urlparse(fin), urlparse(entry)
        if AUTH_PATH.match(fp.path or "/") and not AUTH_PATH.match(ep.path or "/"):
            return False, f"redirected to auth/challenge route {fp.path}"
    for k in ("title", "h1"):
        t = (h.get(k) or "").strip()
        if t and len(t) <= 120 and ERROR_TEXT.match(t):
            return False, f"error page ({k}: {t[:60]})"
    if h and not h.get("valid", True):
        return False, h.get("why") or "harness validity check failed"
    return True, ""


def summarize(d):
    c = json.load(open(os.path.join(d, "capture.json")))
    regs = c.get("regressions", [])
    lines = [f"# {c['entry']}  (theme {c['theme']}, mode {c['mode']})", "",
             f"- {c['boxes']} on-screen text boxes measured; **{len(regs)} pixel regressions** "
             f"(with Noir < 0.85 x min(without, 4.5|3.0))"]
    h = c.get("hydration", {})
    valid, why = classify_capture(c["entry"], h)
    c["validity"] = {"valid": valid, "why": why}
    json.dump(c, open(os.path.join(d, "capture.json"), "w"), indent=2, sort_keys=True)
    if not valid:
        lines.insert(1, f"**INVALID_CAPTURE: {why}** (title \"{h.get('title')}\", final URL {h.get('finalURL')}) — the counts below prove nothing.\n")
    i = c.get("internals", {})
    if i:
        lines.append(f"- Noir: coreActive={i.get('coreActive')} enhActive={i.get('enhActive')} shield={i.get('shieldPresent')} "
                     f"bodyBg={i.get('bodyBg')} surfaces={i.get('surfaceTagged')}")
    iregs = c.get("imageRegressions", [])
    lines.insert(3, f"- {c.get('images', 0)} on-screen images measured; **{len(iregs)} image-ink regressions** "
                    f"(with Noir < 0.7 x min(without, 3.0)); pixel path: {c.get('pixelPath', 'tainted')}")
    for r in iregs[:12]:
        lines.append(f"- IMG {r['src']} {r['without']} → {r['with']} (viewport {r.get('shotWith')}, box {r.get('box')})")
    by = {}
    for r in regs:
        by.setdefault(r.get("shotWith", 0), []).append(r)
    for shot in sorted(by):
        lines.append(f"\n## viewport {shot} → side_{shot}.png")
        for r in by[shot][:12]:
            lines.append(f"- \"{r['text']}\" {r['without']} → {r['with']} (bg spread {r.get('spreadWith')}, box {r.get('box')})")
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
        v = json.load(open(os.path.join(d, "capture.json"))).get("validity", {})
        tag = "" if v.get("valid", True) else f" INVALID_CAPTURE ({v.get('why')})"
        ir = len(json.load(open(os.path.join(d, "capture.json"))).get("imageRegressions", []))
        print(f"{d}: {n} viewports, {regs} pixel regressions, {ir} image regressions{tag} → summary.md")
    return 0


if __name__ == "__main__":
    sys.exit(main())
