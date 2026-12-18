#!/usr/bin/python3.12
"""r12 object filter A/B: shipped blur-threshold graph vs the r11 feMorphology graph, in WebKitGTK.
Usage: xvfb-run -a /usr/bin/python3.12 tools/linux/lab/filter_ab.py REPO OUT_DIR img1 img2 ...  (paths under fixtures/)
Writes OUT_DIR/ab.png and OUT_DIR/layout.json; tools/linux/lab/filter_ab_diff.py scores the pairs."""
import sys, os, json, threading, functools, http.server
import gi
gi.require_version("Gtk", "3.0"); gi.require_version("WebKit2", "4.1"); gi.require_foreign("cairo")
from gi.repository import Gtk, WebKit2, GLib
REPO, OUT, IMGS = sys.argv[1], sys.argv[2], sys.argv[3:]
ST = os.environ.get("ST", "")
os.makedirs(OUT, exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        p = path.split("?")[0]
        if p == "/noir-enhance.js": return os.path.join(REPO, "noir-enhance.js")
        if p == "/ab.html": return os.path.join(REPO, "tools/linux/lab/filter-ab.html")
        return os.path.join(REPO, "fixtures", p.lstrip("/"))
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
url = "http://127.0.0.1:%d/ab.html?imgs=%s" % (srv.server_address[1], ",".join("/" + i for i in IMGS)) + ("&st=" + ST if ST else "")
w = Gtk.OffscreenWindow(); wv = WebKit2.WebView(); w.add(wv); w.set_default_size(760, 900); w.show_all()
def snap():
    def got(v, r):
        v.get_snapshot_finish(r).write_to_png(os.path.join(OUT, "ab.png"))
        wv.evaluate_javascript("JSON.stringify(window.__ab)", -1, None, None, None, lambda v2, r2: (open(os.path.join(OUT, "layout.json"), "w").write(v2.evaluate_javascript_finish(r2).to_string()), Gtk.main_quit()))
    wv.get_snapshot(WebKit2.SnapshotRegion.FULL_DOCUMENT, WebKit2.SnapshotOptions.NONE, None, got)
    return False
wv.connect("load-changed", lambda v, e: e == WebKit2.LoadEvent.FINISHED and GLib.timeout_add(3000, snap))
wv.load_uri(url); GLib.timeout_add(120000, Gtk.main_quit); Gtk.main()
