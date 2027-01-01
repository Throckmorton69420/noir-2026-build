// r62 probe (a function body, awaited): waits for Noir to go idle, then makes one pass's stale colour write on the
// third badge (dark digits for a ground that is not painted), waits for the settle check, repeats the stale write once
// (the colour owner must keep its word), and reports what is painted. Runs in Noir's world (window.__noirEnhance).
var E = window.__noirEnhance;
function sl(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
function T(e) { var g = document.createRange(); g.selectNodeContents(e); var r = g.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; }
for (var i = 0; i < 80 && E.pending(); i++) await sl(250);
var d = document.getElementById("d3"), before = getComputedStyle(d).color;
if (E.testRuleWrite) E.testRuleWrite(d, "rgb(2, 2, 2)");   // a build without the hook (r61) makes no write: the gates then fail on it
await sl(400);
var stale = getComputedStyle(d).color, waited = 0;
for (i = 0; i < (E.testRuleWrite ? 60 : 0); i++) { await sl(250); waited += 250; if (getComputedStyle(d).color !== stale) break; }
var settled = getComputedStyle(d).color;
if (E.testRuleWrite) E.testRuleWrite(d, "rgb(2, 2, 2)");
await sl(1200);
var o = { hook: !!E.testRuleWrite, before: before, stale: stale, settled: settled, waited: waited, end: getComputedStyle(d).color };
["d1", "d2", "d3", "bb", "bf", "bl", "sp"].forEach(function (k) { var e = document.getElementById(k), c = getComputedStyle(e); o[k] = { r: T(e), c: c.color, bg: c.backgroundColor, fg: e.getAttribute("data-noir-fg") }; });
try { o.fc = E.finalCheck().settleDbg; } catch (x) { o.fc = null; }
return JSON.stringify(o);
