// Node adapter for run_jsc_v4_tests.js: provides JSC's print/load/read/arguments in a fresh vm context.
const fs = require("fs"), vm = require("vm"), path = require("path");
const [testFile, buildDir] = process.argv.slice(2);
const ctx = vm.createContext({ console, Uint8ClampedArray, Float32Array, Uint8Array, Int32Array, Map, Set, WeakMap, WeakSet, Math, JSON, Date, Promise, Error, URL, Symbol });
ctx.print = (...a) => console.log(...a);
ctx.read = f => fs.readFileSync(f, "utf8");
ctx.load = f => vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
ctx.arguments = [buildDir];
ctx.setTimeout = (fn, ms) => { return 0; }; // overridden by the suite where it needs timers
ctx.quit = c => process.exit(c);
try {
  vm.runInContext(fs.readFileSync(testFile, "utf8"), ctx, { filename: path.basename(testFile) });
} catch (e) { console.log("FAILED:", e && e.stack || e); process.exit(1); }
