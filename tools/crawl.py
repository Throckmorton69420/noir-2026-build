#!/usr/bin/env python3
"""Deep crawl: capture several INTERNAL pages per site (not just home pages), then a menus-open pass.

  tools/crawl.py seeds.txt [--per-site 6] [--menus]
Stages (all in the real-WebKit harness, same standalone.js Safari injects; nothing touches the user's browser):
  1. test_webkit --links: load each seed, collect same-origin links.
  2. pick up to N pages per site, one per distinct first path segment (category/product/article/docs...), skipping
     auth/cart/legal/asset URLs.
  3. tools/capture.py on every picked page (without|with Noir, full-page scroll, pixel regressions).
  4. --menus: the same pages again with the first header/nav menu opened, top viewport only.
Output: .build/crawl/{links.json,pages.txt,capture/,capture-menus/,SUMMARY.md}
"""
import json, os, re, subprocess, sys
from urllib.parse import urlparse

BUILD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(BUILD, ".build", "crawl")
SKIP = re.compile(r"login|log-in|signin|sign-in|signup|sign-up|register|account|logout|auth|cart|checkout|basket|bag\b|"
                  r"privacy|terms|cookie|legal|careers|jobs|press|investor|sitemap|\.(pdf|jpe?g|png|zip|svg|xml|mp4)(\?|$)", re.I)


LOCALE = re.compile(r"[a-z]{2}([-_][a-z]{2})?|usa|intl", re.I)


def pick(seed, links, n):
    """Up to n pages, one per section: the first non-locale path segment, or the second when most links share one
    container segment (wikipedia /wiki/X, reddit /r/X). Namespaced/edit pages (Special:, ?action=) are skipped."""
    cands = []
    for l in links:
        u = urlparse(l["u"])
        path = u.path.rstrip("/")
        if not path or SKIP.search(l["u"]) or ":" in path or "action=" in u.query or "index.php" in path:
            continue
        segs = [p for p in path.split("/") if p]
        while len(segs) > 1 and LOCALE.fullmatch(segs[0]):
            segs = segs[1:]
        cands.append((segs, l["u"]))
    if not cands:
        return [seed]
    firsts = {}
    for segs, _ in cands:
        firsts[segs[0].lower()] = firsts.get(segs[0].lower(), 0) + 1
    top = max(firsts.values())
    deep = top > 0.5 * len(cands)
    seen, picked = set(), []
    for segs, url in sorted(cands, key=lambda c: (-min(len(c[0]), 3), c[1])):
        key = "/".join(x.lower() for x in segs[:2]) if deep else segs[0].lower()
        if key in seen:
            continue
        seen.add(key)
        picked.append(url)
        if len(picked) >= n:
            break
    return [seed] + picked


def run(cmd, env=None):
    e = dict(os.environ); e.update(env or {})
    return subprocess.run(cmd, env=e, capture_output=True, text=True)


def summarize(dirs, title):
    lines = [f"## {title}", ""]
    total = 0
    for d in dirs:
        try:
            c = json.load(open(os.path.join(d, "capture.json")))
        except Exception:
            continue
        regs = c.get("regressions", [])
        h = c.get("hydration", {})
        bad = h and not h.get("valid", True)
        total += len(regs)
        tag = " **INVALID**" if bad else ""
        menu = f" menu={c.get('menu')!r}" if c.get("menu") else ""
        lines.append(f"- {c['entry']}: {len(regs)} regressions{tag}{menu} → {os.path.basename(d)}")
        for r in regs[:4]:
            lines.append(f"    - \"{r['text']}\" {r['without']} → {r['with']} (v{r.get('shotWith')})")
    lines.insert(1, f"total regressions: {total}")
    return lines


def main():
    a = sys.argv[1:]
    seeds_file = a[0]
    n = int(a[a.index("--per-site") + 1]) if "--per-site" in a else 6
    os.makedirs(OUT, exist_ok=True)
    seeds = [l.strip() for l in open(seeds_file) if l.strip() and not l.startswith("#")]
    lf = os.path.join(OUT, "links.json")
    if not os.path.exists(lf) or "--relink" in a:
        sl = os.path.join(OUT, "_seeds.txt"); open(sl, "w").write("\n".join(seeds) + "\n")
        r = run([os.path.join(BUILD, ".build", "test_webkit"), "--links", sl, lf, BUILD], {"NOIR_LIVE_SETTLE_MS": "5000"})
        print(r.stdout[-1500:])
    links = json.load(open(lf))
    pages = []
    for s in seeds:
        rec = links.get(s, {})
        pages += pick(rec.get("final", s), rec.get("links", []), n)
    pf = os.path.join(OUT, "pages.txt"); open(pf, "w").write("\n".join(pages) + "\n")
    print(f"{len(pages)} pages → {pf}")
    report = ["# Deep crawl", ""]
    workers = int(a[a.index("--workers") + 1]) if "--workers" in a else 4

    def sweep(outdir, extra_env):
        # N parallel harness processes (separate WebKit instances); pages dealt round-robin.
        chunks = [pages[i::workers] for i in range(workers)]
        procs = []
        for i, ch in enumerate(chunks):
            if not ch:
                continue
            lf2 = os.path.join(OUT, f"_chunk{i}{'_m' if extra_env.get('NOIR_CAPTURE_OPEN_MENU') else ''}.txt")
            open(lf2, "w").write("\n".join(ch) + "\n")
            e = dict(os.environ); e.update({"NOIR_CAPTURE_OUT": outdir, "NOIR_LIVE_SETTLE_MS": "6000"}); e.update(extra_env)
            procs.append(subprocess.Popen([sys.executable, os.path.join(BUILD, "tools", "capture.py"), "--list", lf2], env=e,
                                          stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True))
        dirs = []
        for p in procs:
            o, _ = p.communicate()
            dirs += [l.split(":")[0] for l in o.splitlines() if " viewports, " in l]
        return dirs

    report += summarize(sweep(os.path.join(OUT, "capture"), {}), "Full-page pass")
    if "--menus" in a:
        report += [""] + summarize(sweep(os.path.join(OUT, "capture-menus"), {"NOIR_CAPTURE_OPEN_MENU": "1", "NOIR_CAPTURE_SHOTS": "1"}),
                                   "Menu-open pass (top viewport)")
    open(os.path.join(OUT, "SUMMARY.md"), "w").write("\n".join(report) + "\n")
    print("\n".join(report[:60]))


if __name__ == "__main__":
    sys.exit(main())
