"""Dual-origin fixture server: origin A (page) and origin B (third-party CDN, NO CORS headers), so <canvas> taint
matches real cross-origin product images.  Usage: python3 xo_server.py REPO DIST PORT_A PORT_B
A  /fixtures/x.html?xo=1  -> fixture with every "assets/" reference and the token {{XO}} pointed at origin B
A  /dist/...              -> the assembled extension dist (popup.html)
B  /assets/...            -> files as stored
B  /cdn/<path w/o ext>    -> extension-less CDN route (Content-Type from the stored file)
B  /fx/<fixture>.html  -> a fixture page served from B (cross-origin iframe)
B  /fmt/<path>.webp|.avif -> the stored PNG/JPEG re-encoded on the fly (alpha kept)"""
import os, sys, io, threading, mimetypes, glob
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlsplit, parse_qs
REPO, DIST, PA, PB = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
FIX = os.path.join(REPO, "fixtures")
_cache = {}
def send(h, code, body, ctype, extra=None):
    h.send_response(code); h.send_header("Content-Type", ctype); h.send_header("Content-Length", str(len(body)))
    h.send_header("Cache-Control", "no-store")
    for k, v in (extra or {}).items(): h.send_header(k, v)
    h.end_headers(); h.wfile.write(body)
import threading
_lock = threading.Lock()
class A(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        u = urlsplit(self.path); q = parse_qs(u.query); p = u.path
        if p.startswith("/dist/"): f = os.path.join(DIST, p[6:])
        else: f = os.path.join(REPO, p.lstrip("/"))
        f = os.path.normpath(f)
        if not os.path.isfile(f): return send(self, 404, b"nf", "text/plain")
        b = open(f, "rb").read()
        if f.endswith(".html"):
            s = b.decode("utf-8")
            xo = "http://127.0.0.1:%d" % PB
            if q.get("xo") == ["1"]:
                s = s.replace('"assets/', '"' + xo + '/assets/').replace("'assets/", "'" + xo + "/assets/").replace("(assets/", "(" + xo + "/assets/").replace(", assets/", ", " + xo + "/assets/")
            s = s.replace("{{XO}}", xo).replace("{{SELF}}", "http://127.0.0.1:%d" % PA)
            # test_webkit.swift's noir-ext://fixtures/<p> = a CROSS-ORIGIN fixtures/assets/<p>: origin B, no CORS
            s = s.replace("noir-ext://fixtures/", xo + "/assets/")
            b = s.encode()
        send(self, 200, b, mimetypes.guess_type(f)[0] or "application/octet-stream")
class B(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        p = urlsplit(self.path).path
        if p.startswith("/cdn/"):
            base = os.path.join(FIX, p[5:])
            c = [x for x in glob.glob(base + ".*") if os.path.isfile(x)]
            if not c: return send(self, 404, b"nf", "text/plain")
            return send(self, 200, open(c[0], "rb").read(), mimetypes.guess_type(c[0])[0])
        if p.startswith("/fmt/"):
            stem, ext = os.path.splitext(p[5:]); ext = ext.lstrip(".")
            c = [x for x in glob.glob(os.path.join(FIX, stem) + ".*") if os.path.isfile(x) and not x.endswith((".webp", ".avif"))]
            if not c or ext not in ("webp", "avif"): return send(self, 404, b"nf", "text/plain")
            k = (c[0], ext)
            with _lock:   # encoders are not thread-safe; concurrent AVIF encodes stalled pdp-xo loads past 60s at --procs 10
                if k not in _cache:
                    from PIL import Image
                    im = Image.open(c[0]); im = im.convert("RGBA") if im.mode in ("RGBA", "LA", "P") else im.convert("RGB")
                    bio = io.BytesIO(); im.save(bio, ext.upper(), quality=90); _cache[k] = bio.getvalue()
            return send(self, 200, _cache[k], "image/" + ext)
        if p.startswith("/fx/"):   # a fixture page served FROM origin B (cross-origin iframe content)
            f = os.path.normpath(os.path.join(FIX, p[4:]))
            if not os.path.isfile(f): return send(self, 404, b"nf", "text/plain")
            s = open(f, encoding="utf-8").read().replace("{{XO}}", "http://127.0.0.1:%d" % PB)
            return send(self, 200, s.encode(), "text/html; charset=utf-8")
        f = os.path.normpath(os.path.join(FIX, p.lstrip("/")))
        if not os.path.isfile(f): return send(self, 404, b"nf", "text/plain")
        send(self, 200, open(f, "rb").read(), mimetypes.guess_type(f)[0] or "application/octet-stream")
sa = ThreadingHTTPServer(("127.0.0.1", PA), A); sb = ThreadingHTTPServer(("127.0.0.1", PB), B)
threading.Thread(target=sb.serve_forever, daemon=True).start()
print("serving A=%d B=%d" % (PA, PB), flush=True); sa.serve_forever()
