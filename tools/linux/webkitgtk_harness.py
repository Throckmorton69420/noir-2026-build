#!/usr/bin/python3.12
"""Real-WebKit (WebKitGTK) harness for Noir's Mac Extension bundle (standalone.js).
Usage (Debian/Ubuntu, python3.12 with gi):
  apt-get install libwebkit2gtk-4.1-0 gir1.2-webkit2-4.1 python3-gi python3-gi-cairo xvfb xauth fonts-dejavu-core
  xvfb-run -a /usr/bin/python3.12 tools/linux/webkitgtk_harness.py BUILD_DIR OUT_DIR URL [URL...]
env: NOIR_OFF=1 (no injection), NOIR_THEME=black, NOIR_WAIT=6, NOIR_LATE=1 (inject at document end, like the
background fallback), NOIR_DEFAULTCFG=1 (no stored config: DEFAULT_CONFIG "auto"), HOOKDIS=1 (log every
stylesheet `disabled` write and every __noirCoreState write with a stack).
Writes OUT_DIR/<n>.png and OUT_DIR/<n>.json (page probe). Evidence level: real WebKit engine, not Safari
(no Adaptive Dark Mode, no Safari extension APIs; `chrome` is a stub)."""
import sys, os, json, gi
gi.require_version("Gtk", "3.0"); gi.require_version("WebKit2", "4.1")
gi.require_foreign("cairo")
from gi.repository import Gtk, WebKit2, GLib

B, OUT, URLS = sys.argv[1], sys.argv[2], sys.argv[3:]
os.makedirs(OUT, exist_ok=True)
OFF = os.environ.get("NOIR_OFF") == "1"
THEME = os.environ.get("NOIR_THEME", "black")
WAIT = float(os.environ.get("NOIR_WAIT", "6"))
LATE = os.environ.get("NOIR_LATE") == "1"   # inject at document_end (models the background fallback path)

Gtk.Settings.get_default().set_property("gtk-application-prefer-dark-theme", True)
cfg = {"global": {"enabled": "on", "ignoreBuiltInDarkMode": False, "keyboardShortcutsEnabled": True, "darkenPDFs": False,
                  "theme": THEME, "secondaryTheme": None}, "sites": {}, "updatedAt": 1}
mock = (open(os.path.join(os.path.dirname(os.path.abspath(__file__)),"disable_trace_hook.js")).read() if os.environ.get("HOOKDIS")=="1" else "") + """window.__harnessErrs=[];window.addEventListener("error",function(e){window.__harnessErrs.push(String(e.message)+" @"+e.lineno+":"+e.colno)});window.addEventListener("unhandledrejection",function(e){window.__harnessErrs.push("rej "+String(e.reason&&e.reason.stack||e.reason))});(function(){var CFG=%s;window.chrome={runtime:{id:"noir-test",getURL:function(p){return "data:text/javascript,"},
sendMessage:function(m,cb){var r={error:"no background"};if(cb)setTimeout(function(){cb(r)},0);return Promise.resolve(r)},
onMessage:{addListener:function(){}},connect:function(){return{onMessage:{addListener:function(){}},onDisconnect:{addListener:function(){}},postMessage:function(){},disconnect:function(){}}},lastError:null},
storage:{local:{get:function(k,cb){var o={};if(CFG&&(k==="config"||(Array.isArray(k)&&k.indexOf("config")>=0)))o.config=CFG;if(cb)setTimeout(function(){cb(o)},0);return Promise.resolve(o)},set:function(o,cb){if(cb)setTimeout(cb,0);return Promise.resolve()}},onChanged:{addListener:function(){}}}};})();""" % ("null" if os.environ.get("NOIR_DEFAULTCFG")=="1" else json.dumps(cfg))
bundle = open(os.path.join(B, "standalone.js"), encoding="utf-8").read()

PROBE = r"""(function(){
var _cx=document.createElement("canvas").getContext("2d");function rgb(c){_cx.clearRect(0,0,1,1);_cx.fillStyle="#000";_cx.fillStyle=c;_cx.fillRect(0,0,1,1);var d=_cx.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255]}
function L(c){var m=rgb(c);var f=function(x){x/=255;return x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4)};return .2126*f(+m[0])+.7152*f(+m[1])+.0722*f(+m[2])}
function cr(a,b){var x=Math.max(a,b),y=Math.min(a,b);return (x+.05)/(y+.05)}
function bgOf(e){for(;e;e=e.parentElement){var s=getComputedStyle(e),m=rgb(s.backgroundColor);if(String(s.backgroundColor)!=="rgba(0, 0, 0, 0)"&&m[3]>0.5)return s.backgroundColor}return getComputedStyle(document.documentElement).colorScheme.indexOf("dark")>=0?"rgb(18,18,18)":"rgb(255,255,255)"}
var h=document.documentElement,b=document.body,out={url:location.href,title:document.title,
 core:window.__noirCoreState||null,enh:!!(window.__noirEnhance&&window.__noirEnhance.isActive&&window.__noirEnhance.isActive()),
 shield:!!document.getElementById("noir-prepaint-shield"),
 meta:[].map.call(document.querySelectorAll('meta[name="color-scheme"]'),function(m){return m.content}),
 htmlBg:getComputedStyle(h).backgroundColor,bodyBg:b?getComputedStyle(b).backgroundColor:null,
 htmlScheme:getComputedStyle(h).colorScheme,controls:[],lowText:[]};
[].slice.call(document.querySelectorAll("input:not([type=hidden]),textarea,select,button,[contenteditable=true],[role=textbox]"),0,40).forEach(function(e){var r=e.getBoundingClientRect();if(r.width<2||r.height<2)return;var s=getComputedStyle(e),fg=s.webkitTextFillColor||s.color,bg=bgOf(e);
 out.controls.push({tag:e.tagName,type:e.type||"",id:e.id||e.name||"",fg:fg,bg:bg,ownBg:s.backgroundColor,scheme:s.colorScheme,cr:+cr(L(fg),L(bg)).toFixed(2),ph:e.placeholder||""})});
var w=document.createTreeWalker(b||h,NodeFilter.SHOW_TEXT),n,k=0;
while((n=w.nextNode())&&k<4000){k++;var t=n.nodeValue.trim();if(t.length<2)continue;var e=n.parentElement;if(!e)continue;var r=e.getBoundingClientRect();if(r.width<1||r.height<1||r.bottom<0||r.top>innerHeight*2)continue;
 var s=getComputedStyle(e);if(s.visibility==="hidden"||+s.opacity<0.1)continue;var fg=s.webkitTextFillColor&&!/rgba\(0, 0, 0, 0\)/.test(s.webkitTextFillColor)?s.webkitTextFillColor:s.color,bg=bgOf(e);
 if(/url\(|gradient/.test(s.backgroundImage))continue;var c=cr(L(fg),L(bg));if(c<3)out.lowText.push({t:t.slice(0,40),tag:e.tagName,fg:fg,bg:bg,cr:+c.toFixed(2)})}
out.lowText=out.lowText.slice(0,25);
out.imgs=[].slice.call(document.querySelectorAll("img"),0,60).map(function(e){var s=getComputedStyle(e),r=e.getBoundingClientRect(),p=e.parentElement,ps=p?getComputedStyle(p):null;return {src:(e.currentSrc||e.src).slice(-40),timg:e.getAttribute("data-noir-timg"),w:Math.round(r.width),h:Math.round(r.height),filter:s.filter,bg:s.backgroundColor,mbm:s.mixBlendMode,pbg:ps&&ps.backgroundColor,psw:p&&p.getAttribute("data-noir-swatch"),psf:p&&p.getAttribute("data-noir-surface")}});
out.defs=[].slice.call(document.querySelectorAll("svg[data-noir-enhance] filter")).map(function(f){return f.outerHTML.slice(0,1500)});
out.fecs=[].slice.call(document.querySelectorAll("svg[data-noir-enhance] filter, svg[data-noir-enhance] feFlood, svg[data-noir-enhance] feComposite")).slice(0,6).map(function(e){var s=getComputedStyle(e);return e.tagName+" fc="+s.floodColor+" fo="+s.floodOpacity+" cif="+s.colorInterpolationFilters+" filt="+s.filter+" disp="+s.display});
out.dbg={screen:matchMedia("screen").matches,dark:matchMedia("(prefers-color-scheme: dark)").matches,ready:document.readyState,
 styles:[].map.call(document.querySelectorAll("style"),function(s){return {id:s.id,cls:s.className,media:s.media,dis:s.disabled,sdis:s.sheet?s.sheet.disabled:null,rules:s.sheet?s.sheet.cssRules.length:-1,len:s.textContent.length,par:s.parentNode&&s.parentNode.nodeName}}),
 hostStatus:(function(){try{return JSON.stringify(window.__noirCoreState)}catch(e){return String(e)}})(), errs:window.__harnessErrs||[],dis:(window.__disLog||[]).slice(-60)};try{out.extra=eval(window.__noirExtra||"null")}catch(e){out.extra=String(e)};return JSON.stringify(out)})()"""
if os.environ.get("NOIR_EXTRA"):
    PROBE = "window.__noirExtra=" + json.dumps(os.environ["NOIR_EXTRA"]) + ";" + PROBE

ucm = WebKit2.UserContentManager()
if not OFF:
    when = WebKit2.UserScriptInjectionTime.END if LATE else WebKit2.UserScriptInjectionTime.START
    ucm.add_script(WebKit2.UserScript.new(mock + "\n" + bundle, WebKit2.UserContentInjectedFrames.TOP_FRAME, when, None, None))
ctx = WebKit2.WebContext.get_default()
proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
dm = ctx.get_website_data_manager()
if proxy:
    dm.set_network_proxy_settings(WebKit2.NetworkProxyMode.CUSTOM, WebKit2.NetworkProxySettings.new(proxy, ["localhost", "127.0.0.1"]))
wv = WebKit2.WebView.new_with_user_content_manager(ucm)
s = wv.get_settings(); s.set_enable_developer_extras(True); s.set_enable_write_console_messages_to_stdout(True)
s.set_user_agent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Safari/605.1.15")
VP = os.environ.get("NOIR_VP", "1280x900").split("x"); VW, VH = int(VP[0]), int(VP[1])
if VW < 500:   # phone: iPhone Safari UA so responsive pages pick their mobile layout
    s.set_user_agent("Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1")
elif os.environ.get("NOIR_IPAD") == "1":
    s.set_user_agent("Mozilla/5.0 (iPad; CPU OS 27_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1")
SCROLL = int(os.environ.get("NOIR_SCROLL", "0"))   # after the first snapshot: scroll by this many px, wait, snapshot again (lazy loads)
FULL = os.environ.get("NOIR_FULL") == "1"
win = Gtk.OffscreenWindow(); win.set_default_size(VW, VH); win.add(wv); win.show_all()
state = {"i": -1}

def next_url():
    state["i"] += 1
    if state["i"] >= len(URLS): Gtk.main_quit(); return
    wv.load_uri(URLS[state["i"]])

def on_load(view, ev):
    if ev == WebKit2.LoadEvent.FINISHED:
        GLib.timeout_add(int(WAIT * 1000), probe)

def on_fail(view, ev, uri, err):
    print("LOAD-FAIL", uri, err.message, flush=True); GLib.idle_add(next_url); return True

def probe():
    i = state["i"]
    def got_js(v, res):
        try:
            r = v.evaluate_javascript_finish(res); data = json.loads(r.to_string())
        except Exception as e:
            data = {"error": str(e)}
        json.dump(data, open(os.path.join(OUT, f"{i}.json"), "w"), indent=1)
        v.get_snapshot(WebKit2.SnapshotRegion.FULL_DOCUMENT if FULL else WebKit2.SnapshotRegion.VISIBLE, WebKit2.SnapshotOptions.NONE, None, got_snap)
    def got_snap(v, res):
        try:
            surf = v.get_snapshot_finish(res); surf.write_to_png(os.path.join(OUT, f"{i}{state.get('sfx','')}.png"))
        except Exception as e:
            print("snap fail", e, flush=True)
        if SCROLL and not state.get("sfx"):
            state["sfx"] = "s"
            v.evaluate_javascript("window.scrollBy(0,%d);1" % SCROLL, -1, None, None, None, None)
            GLib.timeout_add(int(WAIT * 1000), lambda: (v.get_snapshot(WebKit2.SnapshotRegion.VISIBLE, WebKit2.SnapshotOptions.NONE, None, got_snap), False)[1])
            return
        state["sfx"] = ""
        print("DONE", i, URLS[i], flush=True); next_url()
    wv.evaluate_javascript(PROBE, -1, None, None, None, got_js)
    return False

wv.connect("load-changed", on_load); wv.connect("load-failed", on_fail)
GLib.timeout_add(150000 * max(1, len(URLS)), lambda: Gtk.main_quit())
GLib.idle_add(next_url); Gtk.main()
