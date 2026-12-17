#!/usr/bin/python3.12
"""Real-WebKit (WebKitGTK 2.5x) page driver for Noir. Evidence tier: "verified in WebKitGTK" (real WebKit engine;
not Safari: no Adaptive Dark Mode, no Safari extension host, chrome.* is a simulation).
Usage:  xvfb-run -a /usr/bin/python3.12 tools/linux/webkitgtk_harness.py JOBS.json
JOBS.json: {"dist": DIST_DIR, "repo": REPO, "jobs": [ {id, url, out, ...}, ... ]}  (run by tools/linux/noir_runner.py)
Job keys:
  inject   "split" (iOS/Safari Web Extension manifest order: prepaint[all frames] -> shared[top] -> main[top] ->
           frame[all] -> enhance[all], background injects shared into a frame on request) | "standalone" (Mac
           Extension bundle, top frame) | "off"
  world    "noir" (isolated content world, as Safari runs content scripts; default) | "page"
  late     inject at document end (the background's fallback path)        dup  inject the whole set twice
  bg       {"delay": ms, "mode": "ok"|"fail"|"never"}  simulated background replies over runtime.connect ports
  cfgDelay ms before chrome.storage.local.get answers;  cfg: stored config (null -> DEFAULT_CONFIG)
  vp "WxH", ua "mac"|"iphone"|"ipad";  wait s;  lazy: scroll the page in 800px steps first;  scroll: px for a 2nd shot
  full     full-document snapshot;  probes: ["core","legibility","audit"];  extra: JS evaluated in the noir world
  kind     "page" | "popup" (loads popup.html with a simulated background)"""
import sys, os, json, gi, time
gi.require_version("Gtk", "3.0"); gi.require_version("WebKit2", "4.1"); gi.require_foreign("cairo")
from gi.repository import Gtk, WebKit2, GLib

SPEC = json.load(open(sys.argv[1]))
DIST, REPO, JOBS = SPEC["dist"], SPEC["repo"], SPEC["jobs"]
rd = lambda p: open(p, encoding="utf-8").read()
SRC = {k: rd(os.path.join(DIST, "content", k + ".js")) for k in ("noir-prepaint", "shared", "main", "frame", "noir-enhance", "standalone")}
LEG = rd(os.path.join(REPO, "legibility-probe.js"))
AUD = rd(os.path.join(REPO, "oled-audit-suite/injected-auditor.js")).replace("export async function", "async function").replace("export function", "function")
UA = {"mac": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Safari/605.1.15",
      "iphone": "Mozilla/5.0 (iPhone; CPU iPhone OS 27_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1",
      "ipad0": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Safari/605.1.15",
      "ipad": "Mozilla/5.0 (iPad; CPU OS 27_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.3 Mobile/15E148 Safari/604.1"}
NAV = {k: "(function(){try{var d=function(n,v){Object.defineProperty(Navigator.prototype,n,{get:function(){return v},configurable:true})};d('platform',%r);d('maxTouchPoints',%d)}catch(e){}})();" % v
       for k, v in {"ipad": ("MacIntel", 5), "ipad0": ("MacIntel", 0), "iphone": ("iPhone", 5), "mac": ("MacIntel", 0)}.items()}
for _k in ("ipad", "ipad0", "iphone"):  # iOS WebKit alone parses -webkit-touch-callout
    NAV[_k] += "(function(){var o=CSS.supports.bind(CSS);CSS.supports=function(a,b){return /touch-callout/.test(String(a))||o.apply(null,arguments)}})();"
# main.js with its final IIFE turned into an export: the frame starter pack uses the same parseURL + Site Assist lookup.
MAIN_TAIL = "n&&i&&function(){const a=r(window.location.href),o=a,{key:e,info:t}=s.lookup(a),c=new i(e,t);new n(o,a,c)}()"
assert SRC["main"].count(MAIN_TAIL) == 1, "main.js tail changed"
MAIN_EXPORT = SRC["main"].replace(MAIN_TAIL, "window.__noirStubMods={parse:r,lookup:function(u){return s.lookup(u)}}")

def mock_js(job):
    cfg = job.get("cfg", "DEFAULT")
    if cfg == "DEFAULT":
        cfg = {"global": {"enabled": "on", "ignoreBuiltInDarkMode": False, "keyboardShortcutsEnabled": True, "darkenPDFs": False,
                          "theme": job.get("theme", "black"), "secondaryTheme": None}, "sites": {}, "updatedAt": 1}
        if job.get("settings"): cfg["settings"] = job["settings"]
    bg = job.get("bg", {"delay": 30, "mode": "ok"})
    return r"""(function(){if(window.__noirMock)return;window.__noirMock=1;var CFG=%s,BG=%s,CFGD=%d,TOP=%s;
window.__harnessErrs=window.__harnessErrs||[];window.__bgLog=[];
addEventListener("error",function(e){__harnessErrs.push(String(e.message)+" @"+(e.filename||"").slice(-30)+":"+e.lineno)});
addEventListener("unhandledrejection",function(e){__harnessErrs.push("rej "+String(e.reason&&e.reason.stack||e.reason).slice(0,200))});
function parsed(u){try{return window.__noirStubMods?window.__noirStubMods.parse(u):null}catch(e){return null}}
function answer(t,p){switch(t){
 case"getNativeConfig":return {config:JSON.stringify(CFG||{})};
 case"getStyleAssist":return null;
 case"getActiveTabURL":return {url:parsed(TOP)};
 case"getBrowserPrivateModeActive":return false;
 case"getNumberOfTabsInWindow":return 3;
 case"getConfig":return CFG;
 case"sendMessageToActiveTab":if(p&&p.type==="requestStatus"&&BG.status!=="never")setTimeout(function(){var st={type:"statusChanged",tabURL:parsed(TOP),
   status:{enabled:BG.status!=="off",pageContainsDarkMode:false,disabledReason:BG.status==="off"?"activeDarkMode":null,pageContainsBackgroundImages:false,invertedImageCount:0,hasPDFEmbed:false}};
   (window.__rtL||[]).forEach(function(f){try{f(st,{},function(){})}catch(e){__harnessErrs.push("rt "+e)}})},(BG.delay|0)+60);return undefined;
 case"injectContentScriptIntoFrame":
   if(window.__noirInjectShared)window.__noirInjectShared();
   var tu=parsed(TOP),fu=parsed(p&&p.rawFrameURL||location.href);if(!tu||!fu)return {starterPack:null};
   return {starterPack:{tabURL:tu,frameURL:fu,rawSiteAssist:window.__noirStubMods.lookup(fu)}};
 default:return undefined}}
function reply(t,p,cb){__bgLog.push(t);if(BG.mode==="never")return;var d=BG.delay|0;if(BG.jitter)d+=Math.random()*BG.jitter;
 setTimeout(function(){if(BG.mode==="fail"){cb({success:false});return}var r;try{r=answer(t,p)}catch(e){__harnessErrs.push("stub "+t+" "+e)}
 cb(r===undefined?{success:true}:{success:true,response:r})},d)}
function Port(name){var L=[],D=[],self=this;this.name=name;this.onMessage={addListener:function(f){L.push(f)},removeListener:function(){}};
 this.onDisconnect={addListener:function(f){D.push(f)}};this.disconnect=function(){L=[]};
 this.postMessage=function(m){reply(m&&m.type||name,m&&m.payload,function(r){L.slice().forEach(function(f){try{f(r)}catch(e){__harnessErrs.push("port "+e)}})})}}
window.chrome={runtime:{id:"noir-test",getURL:function(p){return "data:text/javascript,"},lastError:null,
 connect:function(o){return new Port(o&&o.name)},
 sendMessage:function(m,cb){return new Promise(function(res){reply(m&&m.type,m&&m.payload,function(r){var v=r&&r.response;if(cb)cb(v);res(v)})})},
 onMessage:{addListener:function(f){(window.__rtL=window.__rtL||[]).push(f)},removeListener:function(){}}},
 storage:{local:{get:function(k,cb){var o={};if(CFG&&(k==="config"||(Array.isArray(k)&&k.indexOf("config")>=0)||k==null))o.config=CFG;
   return new Promise(function(res){setTimeout(function(){if(cb)cb(o);res(o)},CFGD)})},
  set:function(o,cb){return new Promise(function(res){setTimeout(function(){if(cb)cb();res()},0)})}},onChanged:{addListener:function(){}}},
 i18n:{getMessage:function(k){return k},getUILanguage:function(){return "en"}},
 tabs:{query:function(q,cb){var t=[{id:1,url:TOP,active:true}];if(cb)cb(t);return Promise.resolve(t)}}};
window.browser=window.chrome;})();""" % (json.dumps(cfg), json.dumps(bg), int(job.get("cfgDelay", 0)), json.dumps(job.get("topUrl", job["url"])))

def scripts_for(job):
    """[(source, all_frames)] in manifest order."""
    mode = job.get("inject", "split"); m = mock_js(job)
    if mode == "off": return []
    if mode == "standalone": return [(m + "\n" + SRC["standalone"], False)]
    sub_only = lambda s: "if(window!==window.top){" + s + "}"
    out = [(m, True), (SRC["noir-prepaint"], True), (SRC["shared"], False), (SRC["main"], False),
           # a frame gets shared.js only when frame.js asks the background (injectContentScriptIntoFrame)
           (sub_only(MAIN_EXPORT + ";window.__noirInjectShared=function(){if(window.NoirLoaded)return;" + SRC["shared"] + "\n}"), True),
           (SRC["frame"], True), (SRC["noir-enhance"], True)]
    if job.get("dup"): out = out + out[1:]
    return out

PROBE = r"""(function(){
var _cx=document.createElement("canvas").getContext("2d");function rgb(c){_cx.clearRect(0,0,1,1);_cx.fillStyle="rgba(0,0,0,0)";_cx.fillStyle=c;_cx.fillRect(0,0,1,1);var d=_cx.getImageData(0,0,1,1).data;return [d[0],d[1],d[2],d[3]/255]}
function L(c){var m=rgb(c);var f=function(x){x/=255;return x<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4)};return .2126*f(+m[0])+.7152*f(+m[1])+.0722*f(+m[2])}
function cr(a,b){var x=Math.max(a,b),y=Math.min(a,b);return (x+.05)/(y+.05)}
function bgOf(e){for(;e;e=e.parentElement){var s=getComputedStyle(e),m=rgb(s.backgroundColor);if(m[3]>0.5)return s.backgroundColor}if(document.body&&rgb(getComputedStyle(document.body).backgroundColor)[3]>0.5&&rgb(getComputedStyle(document.documentElement).backgroundColor)[3]===0)return getComputedStyle(document.body).backgroundColor;return getComputedStyle(document.documentElement).colorScheme.indexOf("dark")>=0?"rgb(18,18,18)":"rgb(255,255,255)"}
function overMedia(e){for(var d=0;e&&d<12;e=e.parentElement,d++){var s=getComputedStyle(e);if(/url\(|gradient/.test(s.backgroundImage))return true}return false}
function scrimOver(x,y){var st=document.elementsFromPoint(x,y);for(var k=0;k<st.length&&k<12;k++){var t=st[k];if(/^(IMG|VIDEO|CANVAS|PICTURE)$/i.test(t.tagName))return k>0;if(rgb(getComputedStyle(t).backgroundColor)[3]>=0.95)return false}return false}
function lightGrid(){var W=innerWidth,H=innerHeight,n=0,l=0,ex=[];for(var i=0;i<8;i++)for(var j=0;j<12;j++){var e=document.elementFromPoint((i+.5)*W/8,(j+.5)*H/12);if(!e||/^(IMG|VIDEO|CANVAS|PICTURE|SVG|IFRAME|EMBED|OBJECT)$/i.test(e.tagName)||overMedia(e)||scrimOver((i+.5)*W/8,(j+.5)*H/12))continue;n++;var bg=bgOf(e);if(L(bg)>.2){l++;if(ex.length<6)ex.push(e.tagName+(e.id?"#"+e.id:"")+(typeof e.className=="string"&&e.className?"."+e.className.split(" ")[0]:"")+" "+bg)}}return {frac:n?+(l/n).toFixed(3):0,n:n,ex:ex}}
var h=document.documentElement,b=document.body,out={url:location.href,title:document.title,
 core:window.__noirCoreState||null,enh:!!(window.__noirEnhance&&window.__noirEnhance.isActive&&window.__noirEnhance.isActive()),deep:(window.__noirEnhance&&window.__noirEnhance.deepState)?window.__noirEnhance.deepState():null,nd:h.getAttribute("data-noir-native-dark"),deepEls:document.querySelectorAll("[data-noir-deep]").length,
 shield:!!document.getElementById("noir-prepaint-shield"),meta:[].map.call(document.querySelectorAll('meta[name="color-scheme"]'),function(m){return m.content}),
 htmlBg:getComputedStyle(h).backgroundColor,bodyBg:b?getComputedStyle(b).backgroundColor:null,htmlScheme:getComputedStyle(h).colorScheme,light:lightGrid(),flash:window.__noirFlash||null,controls:[],lowText:[],textNodes:0,textOverMedia:0};
[].slice.call(document.querySelectorAll("input:not([type=hidden]),textarea,select,button,[contenteditable=true],[role=textbox]")).forEach(function(e){var r=e.getBoundingClientRect();if(r.width<2||r.height<2)return;var s=getComputedStyle(e),fg=s.webkitTextFillColor&&!/rgba\(0, 0, 0, 0\)/.test(s.webkitTextFillColor)?s.webkitTextFillColor:s.color,bg=bgOf(e);
 out.controls.push({tag:e.tagName,type:e.type||"",id:e.id||e.name||"",txt:(e.value||e.textContent||"").trim().slice(0,24),fg:fg,bg:bg,ownBg:s.backgroundColor,scheme:s.colorScheme,cr:+cr(L(fg),L(bg)).toFixed(2),ph:e.placeholder||"",phc:e.placeholder?getComputedStyle(e,"::placeholder").color:""})});
var w=document.createTreeWalker(b||h,NodeFilter.SHOW_TEXT),n;
while(n=w.nextNode()){var t=n.nodeValue.trim();if(t.length<2)continue;var e=n.parentElement;if(!e)continue;var r=e.getBoundingClientRect();if(r.width<1||r.height<1)continue;
 var s=getComputedStyle(e);if(s.visibility==="hidden"||+s.opacity<0.1)continue;out.textNodes++;if(overMedia(e)){out.textOverMedia++;continue}
 var fg=s.webkitTextFillColor&&!/rgba\(0, 0, 0, 0\)/.test(s.webkitTextFillColor)?s.webkitTextFillColor:s.color,bg=bgOf(e),c=cr(L(fg),L(bg));
 if(c<3)out.lowText.push({t:t.slice(0,40),tag:e.tagName,fg:fg,bg:bg,cr:+c.toFixed(2)})}
out.lowCount=out.lowText.length;out.lowText=out.lowText.slice(0,40);
out.imgs=[].slice.call(document.querySelectorAll("img")).slice(0,80).map(function(e){var s=getComputedStyle(e),r=e.getBoundingClientRect(),p=e.parentElement,ps=p?getComputedStyle(p):null;return {src:(e.currentSrc||e.src).slice(-48),timg:e.getAttribute("data-noir-timg"),w:Math.round(r.width),h:Math.round(r.height),filter:s.filter,mask:s.webkitMaskImage||s.maskImage||"",bg:s.backgroundColor,mbm:s.mixBlendMode,pbg:ps&&ps.backgroundColor}});
out.dbg={dark:matchMedia("(prefers-color-scheme: dark)").matches,ready:document.readyState,errs:window.__harnessErrs||[],bg:(window.__bgLog||[]).slice(0,40),
 filters:document.querySelectorAll("svg[data-noir-enhance] filter").length,styles:document.querySelectorAll("style").length};
try{out.extra=window.__noirExtra?eval(window.__noirExtra):null}catch(e){out.extra=String(e)};return JSON.stringify(out)})()"""

FLASH = ("window.__trackId=%s;" % json.dumps(os.environ.get("NOIR_TRACK_ID", ""))) + "(function(){if(window!==window.top||window.__noirFlash)return;var F=window.__noirFlash={t0:performance.now(),max:0,maxAt:-1,firstDark:-1,s:[]};" + PROBE.split("var h=document.documentElement,b=document.body,out={")[0].replace("(function(){","",1) + "var last=-1e9;function tick(){var t=performance.now()-F.t0;if(t>6500)return;if(t-last>=120&&document.body){last=t;var g=lightGrid();F.s.push([Math.round(t),g.frac]);if(g.frac>F.max){F.max=g.frac;F.maxAt=Math.round(t)}if(F.firstDark<0&&g.n&&g.frac<.1)F.firstDark=Math.round(t)}var cs=window.__noirCoreState,k=(cs?String(cs.active):'none')+'/'+(document.getElementById('noir-prepaint-shield')?'S':'-')+(document.getElementById('noir-prepaint-veil')?'V':'-')+'/'+document.querySelectorAll('style.noir').length+(window.__trackId&&document.getElementById(window.__trackId)?'/'+getComputedStyle(document.getElementById(window.__trackId)).color:'')+'/en'+(window.__noirEnhance&&window.__noirEnhance.isActive&&window.__noirEnhance.isActive()?1:0);if(k!==F.lk){F.lk=k;(F.ev=F.ev||[]).push(Math.round(t)+':'+k)}requestAnimationFrame(tick)}requestAnimationFrame(tick)})();"

Gtk.Settings.get_default().set_property("gtk-application-prefer-dark-theme", True)
ctx = WebKit2.WebContext.get_default()
proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
if proxy:
    ctx.get_website_data_manager().set_network_proxy_settings(WebKit2.NetworkProxyMode.CUSTOM, WebKit2.NetworkProxySettings.new(proxy, ["localhost", "127.0.0.1"]))
ctx.set_cache_model(WebKit2.CacheModel.DOCUMENT_VIEWER)
state = {"i": -1, "wv": None, "win": None}

def make_view(job):
    if state["win"]: state["win"].destroy()
    ucm = WebKit2.UserContentManager()
    world = None if job.get("world", "noir") == "page" else "noir"
    when = WebKit2.UserScriptInjectionTime.END if job.get("late") else WebKit2.UserScriptInjectionTime.START
    ua = job.get("ua", "iphone" if int(job.get("vp", "1280x900").split("x")[0]) < 500 else "mac")
    if ua in NAV:  # iPadOS Safari reports MacIntel + touch points; WebKitGTK reports Linux, so mirror the device.
        ucm.add_script(WebKit2.UserScript.new(NAV[ua], WebKit2.UserContentInjectedFrames.ALL_FRAMES, WebKit2.UserScriptInjectionTime.START, None, None))
    if job.get("kind") == "popup":
        # the real background answers getActiveTabURL with parseURL(tab.url); give the popup the same parser
        ucm.add_script(WebKit2.UserScript.new(mock_js(job), WebKit2.UserContentInjectedFrames.TOP_FRAME, WebKit2.UserScriptInjectionTime.START, None, None))
        ucm.add_script(WebKit2.UserScript.new("try{" + MAIN_EXPORT + "\n}catch(e){(window.__harnessErrs=window.__harnessErrs||[]).push('mainexport '+e)}", WebKit2.UserContentInjectedFrames.TOP_FRAME, WebKit2.UserScriptInjectionTime.START, None, None))
    else:
        if "flash" in job.get("probes", []):
            ucm.add_script(WebKit2.UserScript.new_for_world(FLASH, WebKit2.UserContentInjectedFrames.TOP_FRAME, WebKit2.UserScriptInjectionTime.START, world, None, None) if world else WebKit2.UserScript.new(FLASH, WebKit2.UserContentInjectedFrames.TOP_FRAME, WebKit2.UserScriptInjectionTime.START, None, None))
        if "audit" in job.get("probes", []):
            ucm.add_script(WebKit2.UserScript.new(AUD + ";installPreNavigationProbes();", WebKit2.UserContentInjectedFrames.TOP_FRAME, WebKit2.UserScriptInjectionTime.START, None, None))
        for src, allf in scripts_for(job):
            fr = WebKit2.UserContentInjectedFrames.ALL_FRAMES if allf else WebKit2.UserContentInjectedFrames.TOP_FRAME
            us = WebKit2.UserScript.new_for_world(src, fr, when, world, None, None) if world else WebKit2.UserScript.new(src, fr, when, None, None)
            ucm.add_script(us)
    wv = WebKit2.WebView.new_with_user_content_manager(ucm)
    s = wv.get_settings(); s.set_enable_developer_extras(True); s.set_enable_write_console_messages_to_stdout(bool(job.get("console")))
    W, H = [int(x) for x in job.get("vp", "1280x900").split("x")]
    s.set_user_agent(UA[job.get("ua", "iphone" if W < 500 else "mac")])
    win = Gtk.OffscreenWindow() if os.environ.get("NOIR_OFFSCREEN") else Gtk.Window(); win.set_default_size(W, H); win.add(wv); win.show_all()
    state["win"], state["wv"] = win, wv
    wv.connect("load-changed", on_load); wv.connect("load-failed", on_fail)
    return wv

def run_js(js, world, cb):
    wv = state["wv"]
    wv.evaluate_javascript(js, -1, world, None, None, lambda v, res: cb(_fin(v, res)))
def _fin(v, res):
    try:
        r = v.evaluate_javascript_finish(res); s = r.to_string()
        try: return json.loads(s)
        except Exception: return s
    except Exception as e: return {"error": str(e)[:300]}

def next_job():
    state["i"] += 1
    if state["i"] >= len(JOBS): Gtk.main_quit(); return False
    job = JOBS[state["i"]]; state["job"] = job; state["res"] = {"id": job["id"], "url": job["url"]}; state["loaded"] = False
    os.makedirs(os.path.dirname(job["out"]), exist_ok=True)
    wv = make_view(job)
    state["timer"] = GLib.timeout_add(int(job.get("timeout", 60)) * 1000, lambda: (finish({"timeout": True}), False)[1])
    wv.load_uri(job["url"])
    return False

def on_load(view, ev):
    if ev == WebKit2.LoadEvent.FINISHED and not state["loaded"]:
        state["loaded"] = True
        job = state["job"]
        i = state["i"]   # every deferred step is bound to its job: a late timer from a timed-out job must not probe the next one
        if job.get("lazy"):
            GLib.timeout_add(600, lambda: (state["i"] == i and lazy_scroll(0), False)[1])
        else:
            GLib.timeout_add(int(job.get("wait", 4) * 1000), lambda: (state["i"] == i and settle(), False)[1])

def lazy_scroll(y):
    job = state["job"]; i = state["i"]
    state["wv"].evaluate_javascript("scrollTo(0,%d);Math.max(document.documentElement.scrollHeight,document.body?document.body.scrollHeight:0)" % y, -1, None, None, None,
        lambda v, res: state["i"] == i and _lazy_next(y, _fin(v, res)))
def _lazy_next(y, H):
    i = state["i"]
    H = min(int(H) if isinstance(H, (int, float)) else 0, 6000)
    if y + 800 <= H: GLib.timeout_add(300, lambda: (state["i"] == i and lazy_scroll(y + 800), False)[1])
    else:
        state["wv"].evaluate_javascript("scrollTo(0,0);1", -1, None, None, None, None)
        GLib.timeout_add(int(state["job"].get("wait", 4) * 1000), lambda: (state["i"] == i and settle(), False)[1])

def on_fail(view, ev, uri, err):
    if uri == state["job"]["url"]: finish({"loadFail": err.message})
    return False

SETTLE_JS = ("(function(){function p(w,d){var e;try{e=w.__noirEnhance}catch(_){return false}"
             "if(e&&e.pending&&e.pending())return true;try{if(d>0&&(w.document.readyState!==\"complete\"||!w.__noirCoreState))return true}catch(_){}if(d>2)return false;var f;try{f=w.frames}catch(_){return false}"
             "for(var i=0;i<f.length&&i<20;i++){try{void f[i].document;if(p(f[i],d+1))return true}catch(_){}}return false}"
             "return JSON.stringify(p(window,0))})()")
def settle():
    """Probe once Noir's enhance pass has no queued work (bounded by settleMax s past the wait): verdicts are judged
    after they land, whatever this software renderer's frame rate; the time it took is kept as settleMs."""
    job = state["job"]; i = state["i"]; t0 = time.time(); lim = float(job.get("settleMax", 8))
    world = None if job.get("world", "noir") == "page" else "noir"
    if job.get("kind") == "popup" or job.get("inject") == "off" or job.get("nosettle"): return probe()
    def chk(r):
        if state["i"] != i: return
        if r is True and time.time() - t0 < lim: GLib.timeout_add(150, lambda: (state["i"] == i and run_js(SETTLE_JS, world, chk), False)[1]); return
        state["res"]["settleMs"] = int((time.time() - t0) * 1000); state["res"]["settled"] = r is not True
        GLib.timeout_add(250, lambda: (state["i"] == i and probe(), False)[1])
    run_js(SETTLE_JS, world, chk)
def probe():
    job = state["job"]; world = None if job.get("world", "noir") == "page" else "noir"
    extra = ("window.__noirExtra=" + json.dumps(job["extra"]) + ";") if job.get("extra") else ""
    steps = []
    if job.get("kind") == "popup":
        steps.append(("popup", None, POPUP_PROBE))
    else:
        steps.append(("core", world, extra + PROBE))
        if "legibility" in job.get("probes", []): steps.append(("legibility", None, "(function(){" + LEG + "})()"))
        if "audit" in job.get("probes", []): steps.append(("audit", None, "(function(){try{return JSON.stringify(collectAudit?collectAudit():null)}catch(e){return JSON.stringify({err:String(e)})}})()"))
    i = state["i"]
    def go(k):
        if state["i"] != i: return
        if k >= len(steps): return snap()
        name, w, js = steps[k]
        run_js(js, w, lambda r: (state["res"].__setitem__(name, r), go(k + 1)))
    go(0)
    return False

POPUP_PROBE = r"""(function(){var app=document.getElementById("app"),c=document.getElementById("container");
var vis=[].filter.call(document.querySelectorAll("body *"),function(e){var r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>2&&r.height>2&&s.visibility!=="hidden"&&+s.opacity>0.05&&e.childElementCount===0&&(e.textContent||"").trim()});
return JSON.stringify({cls:c?c.className:null,ready:document.readyState,textEls:vis.length,texts:vis.slice(0,30).map(function(e){return (e.textContent||"").trim().slice(0,30)}),
 rows:document.querySelectorAll(".row").length,html:(function(){var h=getComputedStyle(document.documentElement),b=getComputedStyle(document.body),w=document.querySelector("main h2");
  return {w:h.width,h:h.height,ov:h.overflow,bodyPos:b.position,scrollW:document.documentElement.scrollWidth,innerW:innerWidth,h2Top:w?Math.round(w.getBoundingClientRect().top):null,platformCls:(document.getElementById("container")||{}).className,
  over:[].filter.call(document.querySelectorAll("body *"),function(e){var r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+1&&!(e.parentElement&&e.parentElement.getBoundingClientRect().right>innerWidth+1)}).slice(0,6).map(function(e){var r=e.getBoundingClientRect();return e.tagName+"#"+e.id+"."+String(e.className).slice(0,30)+" w"+Math.round(r.width)+" r"+Math.round(r.right)})}})(),bodyH:document.body.scrollHeight,bodyBg:getComputedStyle(document.body).backgroundColor,errs:window.__harnessErrs||[],bg:(window.__bgLog||[]).slice(0,40)})})()"""

def snap():
    job = state["job"]
    region = WebKit2.SnapshotRegion.FULL_DOCUMENT if job.get("full") else WebKit2.SnapshotRegion.VISIBLE
    def got(v, res, sfx):
        try: v.get_snapshot_finish(res).write_to_png(job["out"] + sfx + ".png")
        except Exception as e: state["res"]["snapErr"] = str(e)
        if job.get("scroll") and not sfx:
            state["wv"].evaluate_javascript("scrollTo(0,%d);1" % job["scroll"], -1, None, None, None, None)
            GLib.timeout_add(1500, lambda: (state["wv"].get_snapshot(WebKit2.SnapshotRegion.VISIBLE, WebKit2.SnapshotOptions.NONE, None, lambda v2, r2: got(v2, r2, "s")), False)[1])
            return
        finish({})
    i = state["i"]
    state["wv"].get_snapshot(region, WebKit2.SnapshotOptions.NONE, None, lambda v, r: state["i"] == i and got(v, r, ""))

def finish(extra):
    if state.get("done_i") == state["i"]: return
    state["done_i"] = state["i"]
    try: GLib.source_remove(state["timer"])
    except Exception: pass
    state["res"].update(extra)
    cu = (state["res"].get("core") or {}).get("url") if isinstance(state["res"].get("core"), dict) else None
    if cu and cu.split("#")[0] != state["job"]["url"].split("#")[0] and state["job"].get("kind") != "popup": state["res"]["urlMismatch"] = cu
    json.dump(state["res"], open(state["job"]["out"] + ".json", "w"), indent=1)
    print("DONE", state["job"]["id"], flush=True)
    GLib.idle_add(next_job)

GLib.idle_add(next_job); Gtk.main()
