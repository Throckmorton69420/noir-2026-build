// r35b gates probe (page world): wait for Noir's passes on fixtures/gates/r35b.html, then report the text boxes for
// pixel judging in test_webkit.swift. Same-origin harness fixture written to marketing-page patterns (see the note at
// the top of r35b.html); it proves nothing about a live site or Safari 27.3.1.
function g(id) { return document.getElementById(id); }
function txt(id) { var e = g(id), rg = document.createRange(); rg.selectNodeContents(e); var r = rg.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; }
await new Promise(function (r) { setTimeout(r, 3500); });
var out = { boxes: {} };
["meshh", "meshp", "waveh", "wavep", "glassh", "glassp", "svgtext", "fadetext", "pseudotext", "uitext", "fadelink"].forEach(function (id) { out.boxes[id] = txt(id); });
var sv = document.querySelector("#svglabel text").getBoundingClientRect();
out.boxes.svglabel = [sv.left, sv.top, sv.width, sv.height];
return JSON.stringify(out);
