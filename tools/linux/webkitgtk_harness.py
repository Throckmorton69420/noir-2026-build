#!/usr/bin/python3.12
"""Real-WebKit (WebKitGTK 2.5x) page driver for Noir. Evidence tier: "verified in WebKitGTK" (real WebKit engine;
not Safari: no Adaptive Dark Mode, no Safari extension host, chrome.* is a simulation).
Usage:  xvfb-run -a /usr/bin/python3.12 tools/linux/webkitgtk_harness.py JOBS.json
JOBS.json: {"dist": DIST_DIR, "repo": REPO, "jobs": [ {id, url, out, ...}, ... ]}  (run by tools/linux/noir_runner.py)
Job keys:
  inject   "split" (iOS/Safari Web Extension manifest order: prepaint[all frames] -> shared[top] -> main[top] ->
           frame[all] -> enhance[all], background injects shared into a frame on request) | "standalone" (Mac
           Extension bundle, every frame like SFSafariContentScript) | "off"
  world    "noir" (isolated content world, as Safari runs content scripts; default) | "page"
  late     inject at document end (the background's fallback path)        dup  inject the whole set twice
  bg       {"delay": ms, "mode": "ok"|"fail"|"never"|"empty"}  simulated background replies over runtime.connect ports
  cfgDelay ms before chrome.storage.local.get answers;  cfg: stored config (null -> DEFAULT_CONFIG)
  vp "WxH", ua "mac"|"iphone"|"ipad";  wait s;  lazy: scroll the page in 800px steps first;  scroll: px for a 2nd shot
  full     full-document snapshot;  probes: ["core","legibility","audit"];  extra: JS evaluated in the noir world
  switch   {"at": ms, "theme": id}: the user picks another theme mid-page (the background's configUpdated broadcast,
           delivered in every frame; the stored config now names the new theme)
  kind     "page" | "popup" (loads popup.html with a simulated background)"""
import sys, os, json, gi, time
gi.require_version("Gtk", "3.0"); gi.require_version("WebKit2", "4.1"); gi.require_foreign("cairo")
from gi.repository import Gtk, WebKit2, GLib

SPEC = json.load(open(sys.argv[1]))
DIST, REPO, JOBS = SPEC["dist"], SPEC["repo"], SPEC["jobs"]
rd = lambda p: open(p, encoding="utf-8").read()
SRC = {k: rd(os.path.join(DIST, "content", k + ".js")) for k in ("noir-prepaint", "shared", "main", "frame", "noir-enhance", "standalone")}
# NOIR_DEVBUILD=1 (debug only, never in a sweep): run the unstripped noir-enhance.js so __noirDevHooks can be probed.
if os.environ.get("NOIR_DEVBUILD") == "1": SRC["noir-enhance"] = rd(os.path.join(REPO, "noir-enhance.js"))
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
    return r"""(function(){if(window.__noirMock)return;window.__noirMock=1;var CFG=%s,BG=%s,CFGD=%d,TOP=%s,SW=%s,APX=%s;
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
function reply(t,p,cb){__bgLog.push(t);if(BG.mode==="never")return;var d=BG.delay|0;if(BG.jitter)d+=Math.random()*BG.jitter;if(BG.frameDelay&&window!==window.top)d+=BG.frameDelay|0;
 setTimeout(function(){if(BG.mode==="fail"){cb({success:false});return}if(BG.mode==="empty"&&t==="injectContentScriptIntoFrame"){cb({success:true,response:{}});return}var r;try{r=answer(t,p)}catch(e){__harnessErrs.push("stub "+t+" "+e)}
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
window.browser=window.chrome;
/* r14 "appext": the macOS App Extension world (SFSafariContentScript): no chrome.*, native messages through
   safari.extension.dispatchMessage and replies on safari.self "message" ({callbackID, response}). APX.drop = how many
   first getConfig replies are lost (a reply that never reaches a page committed by a link click); APX.mode "never". */
if(APX){try{delete window.chrome;delete window.browser}catch(e){window.chrome=undefined;window.browser=undefined}var SL=[],drops=APX.drop|0;
 window.safari={extension:{baseURI:"data:,",setContextMenuEventUserInfo:function(){},dispatchMessage:function(n,m){__bgLog.push("nat:"+n);
  if(APX.mode==="never")return;if(n==="getConfig"&&drops>0){drops--;return}var r;
  switch(n){case"getConfig":r={config:JSON.stringify(CFG||{})};break;case"getActiveTabURL":r={rawURL:TOP};break;case"getBrowserPrivateModeActive":r={result:false};break;
   case"fetch":r={error:true,message:"offline"};break;default:r=undefined}
  if(m&&m.callbackID)setTimeout(function(){SL.slice().forEach(function(f){try{f({name:"response",message:{callbackID:m.callbackID,response:r}})}catch(e){__harnessErrs.push("nat "+e)}})},APX.delay|0)}},
  self:{isPopup:false,addEventListener:function(t,f){if(t==="message")SL.push(f)}}}}
if(SW&&CFG&&CFG.global)setTimeout(function(){CFG=JSON.parse(JSON.stringify(CFG));CFG.global.theme=SW.theme;CFG.updatedAt=(CFG.updatedAt|0)+1;
 (window.__rtL||[]).forEach(function(f){try{f({destination:"configManager",type:"configUpdated"},{},function(){})}catch(e){__harnessErrs.push("sw "+e)}})},SW.at|0);
})();""" % (json.dumps(cfg), json.dumps(bg), int(job.get("cfgDelay", 0)), json.dumps(job.get("topUrl", job["url"])), json.dumps(job.get("switch")), json.dumps(job.get("appext")))


# r12 frame tracker (job "ftrack"): every subframe records each change of its theming state, so a frame that ends
# half-themed shows how it got there. Read with NOIR_EXTRA / extra: frames[i].__ftr (same noir world).
FTRACK = r"""(function(){if(window===window.top||window.__ftr)return;var T=window.__ftr={ev:[],t0:performance.now()},last="";
function snap(){var d=document,cs=d.querySelectorAll("style.noir"),len=0;for(var i=0;i<cs.length;i++)len+=(cs[i].textContent||"").length;
 var n=0;try{for(var j=0;j<d.styleSheets.length;j++){var o=d.styleSheets[j].ownerNode;if(o&&o.classList&&o.classList.contains("noir")){try{n+=d.styleSheets[j].cssRules.length}catch(e){}}}}catch(e){}
 var p=d.querySelector(".dek")||d.querySelector("p"),c=p?getComputedStyle(p).color:"",bc=d.body?getComputedStyle(d.body).backgroundColor:"";
 var st=window.__noirCoreState,rv="",es="";try{rv=getComputedStyle(d.documentElement).getPropertyValue("--noir-base-bg").trim()}catch(e){}
 try{var q=d.querySelector("style[data-noir-enhance]");es=q?(q.textContent.match(/option, optgroup \{ background-color: ([^;]+)/)||[,"?"])[1]+"/"+q.textContent.length:""}catch(e){}
 var fgs=d.querySelectorAll("[data-noir-fg]").length,veil=d.getElementById("noir-prepaint-veil")?"V":"";
 return JSON.stringify([d.readyState,st?(st.active?1:0)+":"+(st.theme&&st.theme.id||st.theme||"")+(st.handoff?":H":""):"-",cs.length,len,n,c,bc,
  !!window.NoirLoaded,(window.__bgLog||[]).length,(window.__harnessErrs||[]).length,(window.__noirEnhance&&window.__noirEnhance.pending)?(window.__noirEnhance.pending()?1:0):"-",rv,es,fgs,veil,(window.__noirEnhance&&window.__noirEnhance.isActive&&window.__noirEnhance.isActive())?1:0])}
function tick(){try{var s=snap();if(s!==last){last=s;T.ev.push([Math.round(performance.now()-T.t0),s])}}catch(e){T.ev.push([-1,String(e)])}}
tick();var iv=setInterval(tick,20);setTimeout(function(){clearInterval(iv);iv=setInterval(tick,150)},8000);
try{new MutationObserver(function(){tick()}).observe(document,{subtree:true,childList:true,characterData:true})}catch(e){}})();"""

# r12 perf probe (top frame, Noir's content world, before Noir's scripts). Main-thread load is sampled with a 10 ms timer:
# its lateness is time the thread spent on other tasks (page + Noir + rendering), and lateness past 50 ms per sample is
# blocked time (TBT-like). Noir's own scheduling is counted by wrapping this world's observer / timer / rAF entry points
# (the page world is untouched). Phases: load = until window load + 2 s; idle = after that, normalised per second.
PERF_RAW = r"""(function(){if(window!==window.top||window.__noirPerf)return;var ST=setTimeout,NOW=function(){return performance.now()};
var P=window.__noirPerf={t0:NOW(),load:-1,ph:[{lat:0,blk:0,ms:0,mo:0,moRec:0,io:0,raf:0,to:0,iv:0,fr:0,fmax:0,f50:0},{lat:0,blk:0,ms:0,mo:0,moRec:0,io:0,raf:0,to:0,iv:0,fr:0,fmax:0,f50:0}],cut:-1};
addEventListener("load",function(){P.load=NOW()-P.t0;P.cut=P.load+2000},true);
function ph(){return P.cut>=0&&NOW()-P.t0>P.cut?P.ph[1]:P.ph[0]}
var last=NOW();function tk(){var t=NOW(),late=t-last-10,q=ph();q.ms+=t-last;last=t;if(late>0){q.lat+=late;if(late>50)q.blk+=late-50}if(t-P.t0<30000)ST(tk,10)}ST(tk,10);
try{var MO=window.MutationObserver;window.MutationObserver=function(cb){return new MO(function(r,o){var q=ph();q.mo++;q.moRec+=r.length;return cb.call(this,r,o)})};window.MutationObserver.prototype=MO.prototype}catch(e){}
try{var IO=window.IntersectionObserver;window.IntersectionObserver=function(cb,o){return new IO(function(e,ob){ph().io++;return cb.call(this,e,ob)},o)};window.IntersectionObserver.prototype=IO.prototype}catch(e){}
var RAF=window.requestAnimationFrame;window.__noirPerfRaw={raf:function(f){return RAF.call(window,f)}};var lf=-1;function fl(t){var q=ph();if(lf>=0){var g=t-lf;q.fr++;if(g>q.fmax)q.fmax=g;if(g>50){q.f50++;if(!P.longs)P.longs=[];if(P.longs.length<80)P.longs.push([Math.round(t-P.t0),Math.round(g)])}}lf=t;if(NOW()-P.t0<30000)RAF.call(window,fl)}if(!"__NORAF__")RAF.call(window,fl);window.requestAnimationFrame=function(f){ph().raf++;return RAF.call(window,f)};
if("__MUTDBG__"){P.ev=[];var EV=function(k){if(NOW()-P.t0>300&&P.ev.length<3000)P.ev.push([Math.round(NOW()-P.t0),k])};var MO0=window.MutationObserver;new MO0(function(rs){rs.forEach(function(r){var t=r.target;EV(r.type+":"+(t.nodeType===1?t.tagName+(t.id?"#"+t.id:"")+(r.attributeName?"@"+r.attributeName:""):(t.parentNode?t.parentNode.tagName:"?")+"/text"))})}).observe(document,{subtree:true,childList:true,attributes:true,characterData:true});addEventListener("load",function(e){var t=e.target;if(t&&t.tagName)EV("load:"+t.tagName+":"+String(t.currentSrc||t.src||"").split("/").pop())},true);addEventListener("error",function(e){var t=e.target;if(t&&t.tagName)EV("error:"+t.tagName+":"+String(t.src||"").split("/").pop())},true);["insertRule","deleteRule","replaceSync","replace"].forEach(function(m){var o=CSSStyleSheet.prototype[m];if(o)CSSStyleSheet.prototype[m]=function(){EV("css."+m);return o.apply(this,arguments)}});var CSD=CSSStyleDeclaration.prototype;["setProperty","removeProperty"].forEach(function(m){var o=CSD[m];CSD[m]=function(a){if(this.parentRule)EV("rule."+m+":"+a+"="+String(arguments[1]||"").slice(0,40));return o.apply(this,arguments)}});try{document.fonts.addEventListener("loadingdone",function(){EV("fonts")})}catch(e){}var AS=Element.prototype.attachShadow;Element.prototype.attachShadow=function(){var r=AS.apply(this,arguments);try{new MO0(function(rs){rs.forEach(function(x){EV("shadow:"+x.type)})}).observe(r,{subtree:true,childList:true,attributes:true,characterData:true})}catch(e){}return r}}
window.setTimeout=function(f,d){ph().to++;return ST.apply(window,arguments)};
var SI=window.setInterval;window.setInterval=function(f,d){ph().iv++;return SI.apply(window,arguments)};
})();"""
PERF = PERF_RAW.replace("\"__NORAF__\"", "true" if os.environ.get("PERF_NORAF") else "false").replace("\"__MUTDBG__\"", "true" if os.environ.get("PERF_MUTDBG") else "false")

def scripts_for(job):
    """[(source, all_frames)] in manifest order."""
    mode = job.get("inject", "split"); m = mock_js(job)
    if mode == "off": return [(PERF, False)] if "perf" in job.get("probes", []) else []
    # Safari App Extension content scripts (SFSafariContentScript) run in every frame, iframes included
    if mode == "standalone": return [(m + "\n" + SRC["standalone"], True)]
    sub_only = lambda s: "if(window!==window.top){" + s + "}"
    # r13 manifest: shared.js in all frames (a subframe's copy waits for frame.js to boot it); the background's
    # injectContentScriptIntoFrame executes shared.js again in the frame, as background.js does (no guard there)
    sh_all = os.environ.get("NOIR_SHARED_TOP_ONLY") is None
    out = [(m, True), (SRC["noir-prepaint"], True), (SRC["shared"], sh_all), (SRC["main"], False),
           (sub_only(MAIN_EXPORT + ";window.__noirInjectShared=function(){" + SRC["shared"] + "\n}"), True),
           (SRC["frame"], True), (SRC["noir-enhance"], True)]
    if job.get("dup"): out = out + out[1:]
    if job.get("idelay"):  # r12 stress: each all-frames script runs in a subframe after a random 0..idelay ms delay
        D = int(job["idelay"])
        wrap = lambda s: ("(function(){var f=function(){" + s + "\n};if(window!==window.top){if(window.__idl==null)window.__idl=Math.random()*%d;"
                          "setTimeout(f,window.__idl)}else f()})();" % D)  # one delay per frame keeps manifest order
        out = [out[0]] + [(wrap(s), a) if a else (s, a) for s, a in out[1:]]
    if job.get("ftrack"): out = [(FTRACK, True)] + out
    if "perf" in job.get("probes", []): out = [(PERF, False)] + out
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

FLASH = ("window.__trackId=%s;" % json.dumps(os.environ.get("NOIR_TRACK_ID", ""))) + "(function(){if(window!==window.top||window.__noirFlash)return;var F=window.__noirFlash={t0:performance.now(),max:0,maxAt:-1,firstDark:-1,s:[]};" + PROBE.split("var h=document.documentElement,b=document.body,out={")[0].replace("(function(){","",1) + "var last=-1e9;function tick(){var t=performance.now()-F.t0;if(t>6500)return;if(t-last>=120&&document.body){last=t;var g=lightGrid();F.s.push([Math.round(t),g.frac]);if(g.frac>F.max){F.max=g.frac;F.maxAt=Math.round(t)}if(F.firstDark<0&&g.n&&g.frac<.1)F.firstDark=Math.round(t)}var cs=window.__noirCoreState,k=(cs?String(cs.active):'none')+'/'+(document.getElementById('noir-prepaint-shield')?'S':'-')+(document.getElementById('noir-prepaint-veil')?'V':'-')+'/'+document.querySelectorAll('style.noir').length+(window.__trackId&&document.getElementById(window.__trackId)?'/'+getComputedStyle(document.getElementById(window.__trackId)).color:'')+'/en'+(window.__noirEnhance&&window.__noirEnhance.isActive&&window.__noirEnhance.isActive()?1:0);if(k!==F.lk){F.lk=k;(F.ev=F.ev||[]).push(Math.round(t)+':'+k)}__rq(tick)}var __rq=window.__noirPerfRaw?window.__noirPerfRaw.raf:requestAnimationFrame.bind(window);__rq(tick)})();"

Gtk.Settings.get_default().set_property("gtk-application-prefer-dark-theme", True)
ctx = WebKit2.WebContext.get_default()
proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
if proxy:
    ctx.get_website_data_manager().set_network_proxy_settings(WebKit2.NetworkProxyMode.CUSTOM, WebKit2.NetworkProxySettings.new(proxy, ["localhost", "127.0.0.1"]))
# DOCUMENT_VIEWER turns the back/forward cache off; the bf jobs (A2) need the browser model
ctx.set_cache_model(WebKit2.CacheModel.WEB_BROWSER if any(j.get("bf") for j in JOBS) else WebKit2.CacheModel.DOCUMENT_VIEWER)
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
        if "audit" in job.get("probes", []) or "oled42" in job.get("probes", []):
            ucm.add_script(WebKit2.UserScript.new(AUD + ";installPreNavigationProbes();", WebKit2.UserContentInjectedFrames.TOP_FRAME, WebKit2.UserScriptInjectionTime.START, None, None))
            # r15b: the auditor's style-read / read-after-write counters (#35 #36) wrap the PAGE world's getComputedStyle and
            # setProperty, which never see Noir's calls (Noir runs in its own content world, as in Safari): all they counted
            # were the page's own scripts. The same probes go into Noir's world, and oled42_check judges #35/#36 on those.
            if world and "oled42" in job.get("probes", []):
                ucm.add_script(WebKit2.UserScript.new_for_world(AUD + ";installPreNavigationProbes();", WebKit2.UserContentInjectedFrames.TOP_FRAME, WebKit2.UserScriptInjectionTime.START, world, None, None))
        for src, allf in scripts_for(job):
            fr = WebKit2.UserContentInjectedFrames.ALL_FRAMES if allf else WebKit2.UserContentInjectedFrames.TOP_FRAME
            us = WebKit2.UserScript.new_for_world(src, fr, when, world, None, None) if world else WebKit2.UserScript.new(src, fr, when, None, None)
            ucm.add_script(us)
    wv = WebKit2.WebView.new_with_user_content_manager(ucm)
    s = wv.get_settings(); s.set_enable_developer_extras(True); s.set_enable_write_console_messages_to_stdout(bool(job.get("console")))
    # r15b: composited rendering (iPhone Safari composites transformed tiles on the GPU); job hw=True or NOIR_HWACCEL=1
    if job.get("hw") or os.environ.get("NOIR_HWACCEL"):
        try: s.set_hardware_acceleration_policy(WebKit2.HardwareAccelerationPolicy.ALWAYS)
        except Exception as e: (state.setdefault("hwErr", []).append(str(e)))
    # NOIR_PIXELS=extension: Safari's extension world reads cross-origin <img> pixels (archive C13 / 2026.2.4-r17:
    # test_webkit.swift uses webSecurityEnabled=false). Default stays "tainted" = the structural fallback path.
    if (job.get("pixels") or os.environ.get("NOIR_PIXELS", "tainted")) == "extension": s.set_disable_web_security(True)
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
    job = JOBS[state["i"]]; state["job"] = job; state["res"] = {"id": job["id"], "url": job["url"]}; state["loaded"] = False; state["bfstage"] = 0
    os.makedirs(os.path.dirname(job["out"]), exist_ok=True)
    wv = make_view(job)
    state["timer"] = GLib.timeout_add(int(job.get("timeout", 60)) * 1000, lambda: (finish({"timeout": True}), False)[1])
    wv.load_uri(job["url"])
    return False

def on_load(view, ev):
    job0 = state["job"]
    # r15 (A2, back/forward cache): load A, follow a link to B, go Back, then judge A as the cache restored it.
    if job0.get("bf") and ev == WebKit2.LoadEvent.FINISHED and state.get("bfstage", 0) < 2:
        st = state.get("bfstage", 0); i = state["i"]
        if st == 0:
            state["bfstage"] = 1
            GLib.timeout_add(int(job0.get("wait", 3) * 1000), lambda: (state["i"] == i and state["wv"].evaluate_javascript("document.getElementById('go').click();1", -1, None, None, None, None), False)[1])
        elif st == 1:
            state["bfstage"] = 2
            GLib.timeout_add(1500, lambda: (state["i"] == i and state["wv"].go_back(), False)[1])
        return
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

# A fixture that scripts interaction (swipes, scrolls) marks <html data-fixture-run="busy"> until its last step: the
# page is judged at rest, after the script, never mid-scroll (keyview-xo's matrix cells were probed during its scroll).
SETTLE_JS = ("(function(){if(document.documentElement.getAttribute(\"data-fixture-run\")===\"busy\")return JSON.stringify(\"busy\");function p(w,d){var e;try{e=w.__noirEnhance}catch(_){return false}"
             "if(e&&e.pending&&e.pending())return true;try{if(d>0&&(!w.innerWidth||!w.innerHeight))return false}catch(_){}try{if(d>0&&(w.document.readyState!==\"complete\"||!w.__noirCoreState))return true}catch(_){}if(d>2)return false;var f;try{f=w.frames}catch(_){return false}"
             "for(var i=0;i<f.length&&i<20;i++){try{void f[i].document;if(p(f[i],d+1))return true}catch(_){}}return false}"
             "return JSON.stringify(p(window,0))})()")
def settle():
    """Probe once Noir's enhance pass has no queued work (bounded by settleMax s past the wait): verdicts are judged
    after they land, whatever this software renderer's frame rate; the time it took is kept as settleMs."""
    job = state["job"]; i = state["i"]; t0 = time.time(); lim = float(job.get("settleMax", 8))
    world = None if job.get("world", "noir") == "page" else "noir"
    if job.get("kind") == "popup" or job.get("inject") == "off" or job.get("nosettle"): return probe()
    rest = [t0]
    def chk(r):
        if state["i"] != i: return
        if r == "busy": rest[0] = time.time()   # the settle budget counts from the end of the fixture's script
        if (r is True and time.time() - rest[0] < lim) or (r == "busy" and time.time() - t0 < 16): GLib.timeout_add(150, lambda: (state["i"] == i and run_js(SETTLE_JS, world, chk), False)[1]); return
        state["res"]["settleMs"] = int((time.time() - rest[0]) * 1000); state["res"]["settled"] = r is False
        if rest[0] > t0: state["res"]["scriptMs"] = int((rest[0] - t0) * 1000)   # time spent waiting for the fixture's own script
        GLib.timeout_add(250, lambda: (state["i"] == i and probe(), False)[1])
    run_js(SETTLE_JS, world, chk)
def web_rss():
    """RSS (kB) of this harness's newest WebKitWebProcess: the one serving the current view."""
    best = None
    for d in os.listdir("/proc"):
        if not d.isdigit(): continue
        try:
            st = open("/proc/%s/stat" % d).read(); comm = st[st.index("(") + 1:st.rindex(")")]; f = st[st.rindex(")") + 2:].split()
            if int(f[1]) != os.getpid() or not comm.startswith("WebKitWebProces"): continue
            start = int(f[19]); rss = int([l for l in open("/proc/%s/status" % d) if l.startswith("VmRSS")][0].split()[1])
            if best is None or start > best[0]: best = (start, rss)
        except Exception: pass
    return best[1] if best else None

def probe():
    job = state["job"]; world = None if job.get("world", "noir") == "page" else "noir"
    extra = ("window.__noirExtra=" + json.dumps(job["extra"]) + ";") if job.get("extra") else ""
    steps = []
    if job.get("kind") == "popup":
        steps.append(("popup", None, POPUP_PROBE))
    else:
        steps.append(("core", world, extra + PROBE))
        if "legibility" in job.get("probes", []): steps.append(("legibility", None, "(function(){" + LEG + "})()"))
        if "perf" in job.get("probes", []):
            steps.append(("perf", world, "(function(){var P=window.__noirPerf;if(!P)return JSON.stringify(null);var o=JSON.parse(JSON.stringify(P));o.end=performance.now()-P.t0;"
                          "var F=window.__noirFlash;o.firstDark=F?F.firstDark:null;return JSON.stringify(o)})()"))
            state["res"]["rssKB"] = web_rss()
        if "oled42" in job.get("probes", []): steps.append(("oled42", None, OLED42_START))
        if "audit" in job.get("probes", []): steps.append(("audit", None, "(function(){try{return JSON.stringify(collectAudit?collectAudit():null)}catch(e){return JSON.stringify({err:String(e)})}})()"))
    i = state["i"]
    def go(k):
        if state["i"] != i: return
        if k >= len(steps): return snap()
        name, w, js = steps[k]
        if name == "oled42":   # async: start the 42-assertion audit in the page world, then poll for its result
            t1 = time.time()
            def poll(_r=None):
                if state["i"] != i: return
                def got(r):
                    if state["i"] != i: return
                    if r in (None, "null") and time.time() - t1 < 30: GLib.timeout_add(300, lambda: (poll(), False)[1]); return
                    state["res"]["oled42"] = r if r not in (None, "null") else {"err": "audit timed out"}
                    if not world: go(k + 1); return
                    run_js(NOIR_TEL, world, lambda t: (state["res"].__setitem__("oled42noir", t), pure36(lambda: go(k + 1))))
                run_js("JSON.stringify(window.__oled42||null)", None, got)
            run_js(js, None, lambda r: GLib.timeout_add(300, lambda: (poll(), False)[1]))
            return
        run_js(js, w, lambda r: (state["res"].__setitem__(name, r), go(k + 1)))
    # r15b — benchmark #36 as the spec states it: a programmatic smooth scroll on the page at rest (after the audit), with
    # Noir's own style reads counted in its world and the page's node mounts counted alongside ("zero getComputedStyle
    # calls during pure scroll ticks when no new DOM nodes mount"). The auditor's lazy-layer scroll (#2) runs 600 ms after
    # load, during Noir's first pass, so the counts taken there are first-pass work, not scroll ticks.
    def pure36(done):
        def start(_r=None):
            if state["i"] != i: return
            run_js("(function(){var t=window.__OLED_TELEMETRY__;if(!t)return 0;t.styleReadsDuringScroll=0;t.__t0=t.styleReadsTotal;return 1})()", world, lambda _r: run_js(PURE36, None, lambda _r: GLib.timeout_add(250, lambda: (poll(), False)[1])))
        t1 = time.time()
        def poll():
            if state["i"] != i: return
            def got(r):
                if state["i"] != i: return
                if r in (None, "null") and time.time() - t1 < 12: GLib.timeout_add(150, lambda: (poll(), False)[1]); return
                def fin(t):
                    try: a = json.loads(r) if isinstance(r, str) else r
                    except Exception: a = None
                    try: b = json.loads(t) if isinstance(t, str) else t
                    except Exception: b = None
                    state["res"]["pure36"] = {"page": a, "noir": b}
                    # back to the top and at rest before the screenshot (the audit's rects are for the top of the page)
                    t2 = time.time()
                    def rest(_r=None):
                        if state["i"] != i: return
                        def chk(v):
                            if state["i"] != i: return
                            if (v is True or v == "busy") and time.time() - t2 < float(job.get("settleMax", 8)): GLib.timeout_add(150, lambda: (rest(), False)[1]); return
                            state["res"]["pure36"]["restMs"] = int((time.time() - t2) * 1000); done()
                        run_js(SETTLE_JS, world, chk)
                    run_js("scrollTo(0,0);1", None, lambda _r: GLib.timeout_add(400, lambda: (rest(), False)[1]))
                GLib.timeout_add(200, lambda: (run_js("(function(){var t=window.__OLED_TELEMETRY__;return JSON.stringify(t?{reads:t.styleReadsDuringScroll,total:t.styleReadsTotal-(t.__t0||0)}:null)})()", world, fin), False)[1])
            run_js("JSON.stringify(window.__s36&&window.__s36.done?window.__s36:null)", None, got)
        run_js("scrollTo(0,0);1", None, lambda _r: GLib.timeout_add(700, lambda: (start(), False)[1]))
    go(0)
    return False

# The repo's 42-assertion OLED benchmark (oled-audit-suite/injected-auditor.js runInPageOledAudit) in the page world, after
# the lazy-layer scroll (job lazy=True) and after opening up to 3 portal / overlay triggers ([aria-haspopup],
# [aria-expanded="false"], <summary>; never a link that navigates or a submit button). Media rects ride along so the
# screenshot assertions (#5 #6 #22) can mask them (tools/linux/oled42_check.py).
OLED42_START = r"""(function(){window.__oled42=null;var n=0,q=document.querySelectorAll('[aria-haspopup]:not([aria-haspopup="false"]),[aria-expanded="false"],summary');
for(var i=0;i<q.length&&n<3;i++){var e=q[i],h=e.getAttribute('href');if(e.tagName==='A'&&h&&h.charAt(0)!=='#')continue;if(e.closest('form')&&(e.type==='submit'||(e.tagName==='BUTTON'&&!e.getAttribute('type'))))continue;
 var r=e.getBoundingClientRect();if(r.width<2||r.height<2)continue;try{e.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));if(e.focus)e.focus();e.click();n++}catch(_){}}
setTimeout(function(){try{runInPageOledAudit().then(function(r){var m=[];[].forEach.call(document.querySelectorAll('img,video,canvas,picture,iframe,svg image'),function(e){var b=e.getBoundingClientRect();if(b.width>4&&b.height>4&&b.bottom>0&&b.top<innerHeight)m.push([b.left,b.top,b.width,b.height])});
 [].forEach.call(document.querySelectorAll('body *'),function(e){if(m.length>400)return;var s=getComputedStyle(e).backgroundImage;if(!s||s.indexOf('url(')<0)return;var b=e.getBoundingClientRect();if(b.width>=24&&b.height>=24&&b.bottom>0&&b.top<innerHeight)m.push([b.left,b.top,b.width,b.height])});
 [].forEach.call(document.querySelectorAll('svg'),function(e){var b=e.getBoundingClientRect();if(b.width>4&&b.height>4&&b.bottom>0&&b.top<innerHeight)m.push([b.left,b.top,b.width,b.height])});
 function al(c){if(!c||c==='transparent')return 0;var q=c.match(/,\s*([\d.]+)\s*\)$/);if(/^rgba/.test(c)&&q)return +q[1];q=c.match(/\/\s*([\d.]+)(%?)\s*\)$/);return q?(+q[1])/(q[2]?100:1):1}
 var cv=[];for(var y=16;y<innerHeight;y+=32)for(var x=16;x<innerWidth;x+=32){var c=document.elementFromPoint(x,y);while(c&&c.nodeType===1&&c!==document.documentElement&&c!==document.body){var cs=getComputedStyle(c);if(cs.backgroundImage!=='none'||al(cs.backgroundColor)>0.02){c=null;break}c=c.parentElement}if(c)cv.push([x,y])}r.canvasPts=cv;
 r.media=m.slice(0,600);r.triggered=n;r.dpr=devicePixelRatio;r.vw=innerWidth;r.vh=innerHeight;var c=0;r.textEls=r.metrics.textElementsChecked;window.__oled42=r},function(e){window.__oled42={err:String(e)}})}catch(e){window.__oled42={err:String(e)}}},500);return 1})()"""

PURE36 = r"""(function(){var S=window.__s36={m:0,frames:0,done:false,y:0};try{new MutationObserver(function(rs){rs.forEach(function(x){for(var j=0;j<x.addedNodes.length;j++){var n=x.addedNodes[j];if(n.nodeType===1&&!/^noir|^data-noir/.test(n.id||"")&&!(n.tagName==="STYLE"&&(n.hasAttribute("data-noir-enh")||/noir/.test(n.className||""))))S.m++}})}).observe(document,{childList:true,subtree:true})}catch(_){}
var H=Math.max(document.documentElement.scrollHeight,document.body?document.body.scrollHeight:0)-innerHeight,T=Math.max(0,Math.min(H,3000)),D=1500,t0=performance.now();
function f(){var p=Math.min(1,(performance.now()-t0)/D);scrollTo(0,Math.round(T*p));S.frames++;S.y=scrollY;if(p<1)requestAnimationFrame(f);else setTimeout(function(){S.done=true},150)}requestAnimationFrame(f);return 1})()"""

# r15b: Noir's own style reads during scroll and read-after-write cycles, counted in Noir's content world.
NOIR_TEL = r"""(function(){var t=window.__OLED_TELEMETRY__;return JSON.stringify(t?{styleReadsDuringScroll:t.styleReadsDuringScroll,styleReadsTotal:t.styleReadsTotal,interleavedReadAfterWriteCount:t.interleavedReadAfterWriteCount}:null)})()"""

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
    if job.get("nosnap"): return finish({})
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
