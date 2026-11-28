#!/usr/bin/env python3
"""Pixel-truth legibility sweep in real Safari (the user's installed, enabled Patched-Noir).

The DOM probe (legibility-probe.js) cannot see what a raster paints, so text over images/canvases/video is
excluded there — which is exactly where a light-art regression hid (stripe.com bento heading, #eaeaea on white).
This tool measures what is actually on screen instead:
  1. In the page, collect tight glyph boxes of every visible text node in the viewport (Range rects).
  2. Capture Safari's front window (`screencapture -l <CGWindowID>`; Safari's AppleScript window id is it).
  3. Per box: background = median of a ring just outside the box; ink = 95th-percentile contrast pixel
     inside it; ratio = WCAG contrast(ink, background).
  4. Scroll and repeat; report boxes under the threshold with a crop of each for review.

Usage: tools/safari_pixel_check.py URL [settle_s] [--threshold 3.0] [--keep-url]
Output: .build/safari/pixel_<host>/report.json and crop_*.png (a crop per flagged box).
Report-only: a low box can be the design itself (disabled text, decorative fades) — compare with the
no-Noir DOM baseline (`test_webkit --dump-control`) before calling it a Noir regression.
"""
import json, os, subprocess, sys, time
from PIL import Image

BUILD = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from safari_legibility import osa, js  # noqa: E402

COLLECT = r"""(function(){
var out=[], vw=innerWidth, vh=innerHeight, n=0;
var w=document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
function key(el){var p=[];for(var e=el;e&&e.nodeType===1;e=e.parentElement){var i=1,s=e.previousElementSibling;while(s){if(s.localName===e.localName)i++;s=s.previousElementSibling;}p.push(e.localName+'['+i+']');}return p.reverse().join('/');}
while(w.nextNode() && n<600){var t=w.currentNode, s=t.nodeValue.trim(); if(s.length<2) continue;
 var el=t.parentElement; if(!el) continue; var cs=getComputedStyle(el);
 if(cs.visibility!=='visible'||parseFloat(cs.opacity)===0) continue;
 var r=document.createRange(); r.selectNodeContents(t); var rs=r.getClientRects(); if(!rs.length) continue; var b=rs[0];
 if(b.width<6||b.height<6||b.bottom<=2||b.top>=vh-2||b.right<=0||b.left>=vw) continue;
 var cx=Math.min(Math.max(b.left+Math.min(b.width/2,10),0),vw-1), cy=Math.min(Math.max(b.top+b.height/2,0),vh-1);
 var hit=document.elementFromPoint(cx,cy);
 // Covered by something unrelated (modal, sticky header over it) -> what's on screen isn't this text.
 var pe=cs.pointerEvents==='none'; if(!pe && hit && hit!==el && !el.contains(hit) && !hit.contains(el)) continue;
 out.push({k:key(el),t:s.slice(0,40),x:b.left,y:b.top,w:b.width,h:b.height,fs:parseFloat(cs.fontSize)||16,fw:cs.fontWeight}); n++;}
return JSON.stringify({vw:vw,vh:vh,ow:outerWidth,oh:outerHeight,dpr:devicePixelRatio,sy:scrollY,boxes:out});})()"""


def lin(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def lum(p):
    return 0.2126 * lin(p[0]) + 0.7152 * lin(p[1]) + 0.0722 * lin(p[2])


def ratio(a, b):
    la, lb = lum(a), lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def measure(img, x0, y0, x1, y1, ring):
    W, H = img.size
    x0, y0, x1, y1 = max(0, x0), max(0, y0), min(W - 1, x1), min(H - 1, y1)
    if x1 - x0 < 4 or y1 - y0 < 4:
        return None
    px = img.load()
    border = []
    for x in range(max(0, x0 - ring), min(W, x1 + ring + 1), 2):
        for y in (max(0, y0 - ring), min(H - 1, y1 + ring)):
            border.append(px[x, y][:3])
    for y in range(max(0, y0 - ring), min(H, y1 + ring + 1), 2):
        for x in (max(0, x0 - ring), min(W - 1, x1 + ring)):
            border.append(px[x, y][:3])
    if not border:
        return None
    border.sort(key=lum)
    bg = border[len(border) // 2]
    inner = []
    step = 1 if (x1 - x0) * (y1 - y0) < 40000 else 2
    for y in range(y0, y1 + 1, step):
        for x in range(x0, x1 + 1, step):
            inner.append(ratio(px[x, y][:3], bg))
    inner.sort()
    ink = inner[int(len(inner) * 0.95)]
    # Is the box's own background uniform? (ring spread) — a busy raster makes the number approximate.
    spread = ratio(border[int(len(border) * 0.1)], border[int(len(border) * 0.9)])
    return round(ink, 2), bg, round(spread, 2)


def main():
    url = sys.argv[1]
    settle = float(sys.argv[2]) if len(sys.argv) > 2 and not sys.argv[2].startswith("--") else 8.0
    thr = float(sys.argv[sys.argv.index("--threshold") + 1]) if "--threshold" in sys.argv else 3.0
    host = url.split("//")[-1].strip("/").replace("/", "_")
    outdir = os.path.join(BUILD, ".build", "safari", "pixel_" + host)
    os.makedirs(outdir, exist_ok=True)
    if "--keep-url" not in sys.argv:
        osa(f'tell application "Safari" to set URL of current tab of front window to "{url}"')
        time.sleep(settle)
    wid = osa('tell application "Safari" to get id of front window')
    height = int(float(js("String(Math.max(document.documentElement.scrollHeight, document.body.scrollHeight))") or 0))
    view = int(float(js("String(innerHeight)") or 800))
    worst, y, shot = {}, 0, 0
    while True:
        js(f"window.scrollTo(0,{y}); 'ok'")
        time.sleep(1.0)
        info = json.loads(js(COLLECT))
        png = os.path.join(outdir, f"shot_{shot}.png")
        subprocess.run(["screencapture", "-x", "-o", "-l", str(wid), png], check=True)
        img = Image.open(png).convert("RGB")
        scale = img.size[0] / float(info["ow"])
        top = img.size[1] - info["vh"] * scale          # web content is the bottom-aligned vh rows
        for b in info["boxes"]:
            x0, y0 = int(b["x"] * scale), int(top + b["y"] * scale)
            x1, y1 = int((b["x"] + b["w"]) * scale), int(top + (b["y"] + b["h"]) * scale)
            m = measure(img, x0, y0, x1, y1, ring=int(3 * scale))
            if not m:
                continue
            r, bg, spread = m
            rec = dict(b, r=r, bg=list(bg), spread=spread, shot=shot, box=[x0, y0, x1, y1])
            prev = worst.get(b["k"] + "|" + b["t"])
            if prev is None or r > prev["r"]:     # best view of the same text (animations, partial scroll)
                worst[b["k"] + "|" + b["t"]] = rec
        shot += 1
        y += int(view * 0.85)
        if y >= height or y > 30000:
            break
    js("window.scrollTo(0,0); 'ok'")
    low = sorted([v for v in worst.values() if v["r"] < thr], key=lambda v: v["r"])
    for i, v in enumerate(low[:40]):
        x0, y0, x1, y1 = v["box"]
        im = Image.open(os.path.join(outdir, f"shot_{v['shot']}.png"))
        pad = 12
        im.crop((max(0, x0 - pad), max(0, y0 - pad), x1 + pad, y1 + pad)).save(os.path.join(outdir, f"crop_{i}.png"))
        v["crop"] = f"crop_{i}.png"
    json.dump({"url": url, "measured": len(worst), "threshold": thr, "low": low}, open(os.path.join(outdir, "report.json"), "w"), indent=1)
    print(f"PIXEL {url}: {len(worst)} text boxes measured on screen, {len(low)} below {thr}:1")
    for v in low[:25]:
        print(f"   {v['r']:>5}  spread {v['spread']:>5}  \"{v['t']}\"  bg {tuple(v['bg'])}  {v.get('crop','')}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
