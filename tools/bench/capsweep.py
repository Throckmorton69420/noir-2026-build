#!/usr/bin/env python3
"""Parallel paired capture sweep (r17): tools/capture.py per URL with a hard per-site timeout that kills the whole
process group (the old perl-alarm loop orphaned test_webkit). Pixel path defaults to Safari's extension world
(cross-origin <img> readable); NOIR_PIXELS=tainted grades the structural fallback instead.

Usage: tools/bench/capsweep.py LIST OUTDIR [--bundle FILE] [--workers 3] [--timeout 300]
Prints one line per site and writes OUTDIR/_sweep.json {url: {regs, imgRegs, valid, secs} | {error}}.
"""
import argparse, concurrent.futures as cf, json, os, signal, subprocess, sys, time

BUILD = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def one(url, out, bundle, timeout):
    env = dict(os.environ, NOIR_CAPTURE_OUT=out)
    if bundle:
        env["NOIR_STANDALONE"] = bundle
    t0 = time.time()
    p = subprocess.Popen([sys.executable, os.path.join(BUILD, "tools", "capture.py"), url], env=env,
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True)
    try:
        so, _ = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        p.communicate()
        return url, {"error": "timeout", "secs": round(time.time() - t0)}
    line = next((l for l in so.splitlines() if "pixel regressions" in l), None)
    if not line:
        return url, {"error": "failed", "tail": so[-600:], "secs": round(time.time() - t0)}
    d = line.split(":")[0]
    try:
        c = json.load(open(os.path.join(d, "capture.json")))
    except Exception:
        return url, {"error": "no capture.json", "secs": round(time.time() - t0)}
    return url, {"dir": d, "regs": len(c.get("regressions", [])), "imgRegs": len(c.get("imageRegressions", [])),
                 "valid": c.get("validity", {}).get("valid", True), "why": c.get("validity", {}).get("why", ""),
                 "pixelPath": c.get("pixelPath"), "secs": round(time.time() - t0)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("list"); ap.add_argument("out")
    ap.add_argument("--bundle"); ap.add_argument("--workers", type=int, default=3); ap.add_argument("--timeout", type=int, default=300)
    a = ap.parse_args()
    urls = [l.strip() for l in open(a.list) if l.strip() and not l.startswith("#")]
    os.makedirs(a.out, exist_ok=True)
    res = {}
    with cf.ThreadPoolExecutor(a.workers) as ex:
        for url, r in ex.map(lambda u: one(u, a.out, a.bundle and os.path.abspath(a.bundle), a.timeout), urls):
            res[url] = r
            if "error" in r:
                print(f"{url}: {r['error'].upper()} ({r['secs']} s)", flush=True)
            else:
                print(f"{url}: text {r['regs']} img {r['imgRegs']}{'' if r['valid'] else ' INVALID ' + r['why']} ({r['secs']} s)", flush=True)
    json.dump(res, open(os.path.join(a.out, "_sweep.json"), "w"), indent=1, sort_keys=True)
    ok = [r for r in res.values() if "error" not in r and r["valid"]]
    print(f"SWEEP DONE: {len(ok)} valid, text regs {sum(r['regs'] for r in ok)}, img regs {sum(r['imgRegs'] for r in ok)}, "
          f"errors {sum(1 for r in res.values() if 'error' in r)}", flush=True)


if __name__ == "__main__":
    main()
