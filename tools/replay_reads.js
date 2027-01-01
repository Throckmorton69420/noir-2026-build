#!/usr/bin/env node
// r60 — replay a Mac run's picture reads in the cloud.
// node tools/replay_reads.js <build dir> <exported Noir log .json> [--host substr]
// Every "img-read" entry holds the pixels the Mac's screen read handed the classifier, the grounds it was given and the
// page's facts. This runs them through this build's classifier and verdict and prints, per picture, the verdict the Mac
// gave and the one this build gives, with the read statistics the thresholds look at. The log stays where it is; nothing
// is written. (A log holds the user's browsing: keep copies out of the repository.)
const fs = require("fs"), vm = require("vm"), path = require("path");
const [build, logPath] = process.argv.slice(2);
const hostArg = process.argv.indexOf("--host") > 0 ? process.argv[process.argv.indexOf("--host") + 1] : null;
if (!build || !logPath) { console.log("usage: replay_reads.js <build> <log.json> [--host s]"); process.exit(2); }
const ctx = vm.createContext({ console, Uint8ClampedArray, Float32Array, Uint8Array, Int32Array, Map, Set, WeakMap, WeakSet, Math, JSON, Date, Promise, Error, URL, Symbol });
ctx.print = () => {}; ctx.read = f => fs.readFileSync(f, "utf8"); ctx.readFile = f => fs.readFileSync(f, "utf8");
ctx.load = f => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f }); ctx.arguments = [build]; ctx.setTimeout = () => 0; ctx.quit = c => process.exit(c);
const suite = fs.readFileSync(path.join(build, "run_jsc_v4_tests.js"), "utf8");
vm.runInContext(suite.split("\nvar E = window.__noirEnhance;")[0] + "\nvar E = window.__noirEnhance;", ctx, { filename: "env" });
const E = ctx.E, log = JSON.parse(fs.readFileSync(logPath, "utf8"));
function col(s) { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(s || ""); return m ? { r: +m[1], g: +m[2], b: +m[3], a: 1 } : { r: 0, g: 0, b: 0, a: 1 }; }
const seen = new Set(); let n = 0, same = 0;
for (const e of (log.entries || log)) {
  if (e.k !== "img-read" || !e.d || !e.d.px) continue;
  if (hostArg && String(e.host || "").indexOf(hostArg) < 0) continue;
  const d = e.d, key = (e.host || "") + d.el + d.src + d.f.w + "x" + d.f.h + d.px.length;
  if (seen.has(key)) continue; seen.add(key);
  const px = new Uint8ClampedArray(Buffer.from(d.px, "base64"));
  if (px.length !== d.pw * d.ph * 4) continue;
  const st = E.classifyImagePixels(px, d.pw, d.ph, col(d.cur), col(d.auth));
  st.screen = true;
  const kind = E.classifyImage(st, !!d.f.motion, { width: d.f.w, height: d.f.h });
  const v = E.decidePicture(kind, st, d.f, { w: d.pw, h: d.ph, data: px });
  n++; if (v === d.verdict) same++;
  const r = x => typeof x === "number" ? +x.toFixed(3) : x;
  console.log([(e.host || "").padEnd(18), (d.el || "").slice(0, 34).padEnd(34), (d.f.w + "x" + d.f.h).padEnd(10), ("mac " + d.kind + ">" + d.verdict).padEnd(28), "now " + kind + ">" + v,
    JSON.stringify({ op: r(st.opaqueShare), lum: r(st.lumMean), ink: r(st.inkShare), col: r(st.colour), van: r(st.vanish), vch: r(st.vanishChrom), ring: [r(st.ringBg), r(st.ringMean), r(st.ringDev)], parts: st.parts, mb: r(st.mainBody), blob: r(st.inkBlob), fill: r(st.bodyFill), rows: d.ph, edge: r(st.edgeLight), det: r(st.detail), lv: st.achromLevels, ldev: r(st.lumDev) })].join(" "));
}
console.log(n + " reads, " + same + " same verdict as the Mac gave, " + (n - same) + " changed by this build");
