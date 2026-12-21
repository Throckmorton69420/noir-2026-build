#!/usr/bin/env python3
"""
Unified Core Engine Patcher for Noir 2026.3.
Applies surgical root-cause & integration patches directly to Noir's core engine in BOTH:
  - standalone.js (used by macOS Mac Extension.appex)
  - shared.js     (used by macOS Extension.appex and iOS/iPadOS Extension.appex)

Patches:
  1. Adopted upstream WNColorMapper3.mapBG (OKLCH perceptual mapper: #ffffff -> #000000 OLED + smooth surface tiers)
  2. background-clip: text & url() -webkit-mask-image foreground polarity (gradient fade masks keep bg polarity) + currentColor/protected SVG guard in WNStyleDeclaration._parseDeclaration (preserving 2026.3 isDarkTheme color-scheme)
     (r9: the inline clip probe reads computed style only for inline url()/gradient backgrounds, memoized per element;
     the protected-SVG test is lazy — both forced a style/layout flush per inline declaration inside Core's observer)
  3. Protected SVG (multi-color brand, QR/2D-barcode, giant masthead watermark) & currentColor exemption in WNInlineStyleManager._styleInlineStyledElement
     (r9: masthead selector test precedes the watermark's getBoundingClientRect)
  4. Borderless <textarea>/<input> transparency, OLED surface tokens, imageFilter & light-mat svg text scoping in WNRootStyleManager
  5. Native dark-mode bailout (G_native_dark) in WNHost.pageHasActiveDarkMode (ignoring Noir's own prepaint tags)
  6. WNInitStyleManager exclusion for transparent-image slots/mats & light-mat overlays
  7. WNColor._modifyTextHSL dark-theme WCAG AA floor & low-alpha text rescue (preserving Sepia)
  8. WNHost single-owner unified lifecycle bridge (enable/disable/reload/destroy -> __noirCoreState + __noirCoreLifecycle)
  9. WNInlineStyleManager DefaultIgnoredSelectors exemption for transparent-image, light-mat, QR, and swatch nodes
 10. WNContainer sub-container handoff bridge (Shadow DOM & srcdoc iframes -> __noirCoreLifecycle.onSubContainer)
 11. WNImageManager 120Hz ProMotion frame budget (3.0ms) & aspect-preserving 256x256 (256KB) iOS scratch canvas cap
 12. WNInlineStyleManager late-parse DOMContentLoaded inline scan (srcdoc iframes & frames enabled before <body>)
 13. WNHost.onStyleDidComplete forwards to __noirCoreLifecycle.onStylesUpdated (re-audit after async Core styling)
 14. WNStyleDeclaration.updatedPropertiesText: background shorthand -> longhand when image/color-only (preserves background-clip: text)
 15. Shopify .gradient special case: var(--noir-bg-gradient-background, transparent) instead of bare transparent
 16. In-<body> managed styles appended to <html> outside React hydration trees (prevents React #418/#423/#425)
 17. WNImageAnalyzerV2 opaque-photograph protection: never photo-negative opaque B&W/grayscale/low-sat photos
 18. Own-plate SVG badge guard in __noirIsProtectedSvg (Patches 2/3): a logo-sized mark drawn on its own light plate
     (plain fill= attributes: dark frame + white plate + dark glyph) keeps every paint instead of becoming a negative
 19. Author-colour contract: every rewritten stylesheet rule also carries the AUTHOR's original background-color /
     color as --noir-o-bg / --noir-o-fg (same priority, same rule => same cascade winner), so noir-enhance reads
     pre-Noir colours with one getComputedStyle instead of toggling Core's sheets off (2 full style recalcs each)
 20. Blend-mode polarity: only darkening author blend modes (multiply / darken / color-burn) are neutralised to
     `normal`; lightening and polarity-free modes (screen, lighten, difference, ...) keep the author's value
 21. Cross-realm inline scan: WNInlineStyleManager._getInlineStyledElements tests nodeType instead of
     `instanceof Element/DocumentFragment` — nodes of a same-origin srcdoc iframe adopted as a sub-container belong
     to the frame's realm; and WNStyleDeclaration accepts any declaration object (cross-realm CSSStyleProperties:
     the parent's sub-container parsed the frame body's style as EMPTY and cleared the frame Core's inline tags)
 22. Append-only CSSOM sheets (CSS-in-JS insertRule at the end) are themed incrementally: only the new rules are
     translated and appended to the managed sheet instead of re-resolving and re-inserting the whole sheet per burst
 23. Measured native-dark detection (WNHost.__noirMeasureDark): dark canvas (L < .05, r11 restores r8; r9's .0035 clobbered dark-grey designs) + light default text + mostly dark viewport (<= 8% light viewport samples). Stand-down publishes the theme so enhance deepens the page's own canvas to OLED (noir-enhance.js deepen pass)
     surfaces, read once with Noir's sheets off; re-checked after mount (DOMContentLoaded, load, OS appearance,
     theme-like html/body class/attribute changes), so a page that is dark without Noir is left alone (and regained
     when it turns light)
 24. Single-alias variable variants are emitted fallback-free: `--noir-M-a: var(--noir-M-x, var(--x))` becomes
     `--noir-M-a: var(--noir-M-x)` (also inside calc()/shorthands when that one reference is the variant's only change
     from the author value). Same value wherever --noir-M-x exists; where it doesn't, the variant is invalid and every
     consumer (`var(--noir-M-a, var(--a))`) falls back to --a, the value the old fallback produced.
     WebKit resolves var() fallbacks again on every root restyle: a page script changing one root variable (--vh,
     --header-height) on persol (984 alias variants) cost a median 985 ms → 780 ms of style recalc (paired, 7 sets)
 25. Safari 27.3 Adaptive Dark Mode opt-out (r8): Core's dark root rule declares `color-scheme: dark` then
     `color-scheme: dark only`, author color-scheme declarations map to `dark only`, and the inverted-PDF rule uses
     `light only`, so ADM never luminance-inverts Noir's output a second time
 26. WNHost enable() re-entrancy guard (r8): a disable() that runs inside rootContainer.enable() or while enable()
     waits for document.head is no longer overwritten by a stale __noirCoreState={active:true}
 27. Author subtractive-blend contract (r10): Core rewrites `mix-blend-mode: multiply | darken | color-burn` to
     `normal` (on a dark backdrop they black the element out). The author's value now rides next to it as
     --noir-o-mbm (Patch 19's helper; registered non-inheriting by enhance). It is the author's own statement that
     the element's light pixels are BACKDROP: noir-enhance keys those pixels out of white-backed product photos,
     cross-origin ones included, without reading a pixel or re-fetching anything.
 28. Lifecycle ownership (r13): see PATCH 28 below.
 29. Deferred subframe boot (r13, shared.js only): a subframe registers window.__noirBootCore; frame.js boots it.
 30. Bounded subframe tab URL (r14, standalone.js only): a macOS frame waits at most 1.2 s for the native tab URL,
     then uses the top document / top-most http(s) ancestor origin / referrer, so a silent or empty native reply no
     longer leaves the frame without Core.
 31. Resent App Extension config (r14, standalone.js only): getConfig is re-sent at 0.6/1.8/3.6/6 s until a reply
     arrives, so one lost native reply no longer leaves the page unthemed until a refresh.
"""
import os
import re
import subprocess

JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc"
PATCH_MARKER = "/*__NOIR_OLED_CORE_V3__*/"

# Patch 14 helper: which longhand a rewritten `background` shorthand value is equivalent to (null = keep shorthand).
BG_LONGHAND_HELPER = (
    "function __noirBgLonghand(v){if(!v)return null;v=String(v).trim();var it=[],d=0,st=0;"
    "for(var i=0;i<v.length;i++){var c=v[i];if(c==='(')d++;else if(c===')')d--;else if(c===','&&d===0){it.push(v.slice(st,i).trim());st=i+1}}"
    "it.push(v.slice(st).trim());"
    "function wh(s){var m=/^([a-z-]+)\\(/i.exec(s);if(!m)return null;var q=0;for(var k=m[0].length-1;k<s.length;k++){if(s[k]==='(')q++;else if(s[k]===')'){q--;if(q===0)return k===s.length-1?m[1].toLowerCase():null}}return null}"
    "var img=it.length>0;for(var j=0;j<it.length;j++){var f=wh(it[j]);if(!f||!/^(repeating-)?(linear|radial|conic)-gradient$|^url$|^(-webkit-)?image-set$/.test(f)){img=false;break}}"
    "if(img)return 'background-image';"
    "if(it.length===1){var g=wh(it[0]);if((g&&/^(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)$/.test(g))||/^#[0-9a-f]{3,8}$/i.test(it[0])||/^transparent$/i.test(it[0]))return 'background-color'}"
    "return null}"
)

# Patch 16: a "below"-anchored managed style whose anchor is an HTML <style>/<link> inside <body> (light DOM).
OUT_OF_BODY_HELPER = (
    "function __noirOutOfBodyAnchor(m){try{var a=m.anchor&&m.anchor.element,e=m.managedElement;"
    "return !!(a&&e&&document.body&&a.ownerDocument===document&&!(a instanceof SVGElement)&&!(e instanceof SVGElement)&&document.body.contains(a))}catch(_){return false}}"
)

# Patch 18: own-plate SVG badges (payment marks: dark frame + white plate + dark glyph, drawn with plain fill=
# ATTRIBUTES). Patch 3's attribute path rewrote each fill on its own (dark glyph -> text polarity light, plate rect >= 32
# -> bg polarity dark), turning the author's light plate black and the mark inside it light: the badge came out as a
# photo negative, and noir-enhance's r13 own-plate test (computed fills) no longer saw a plate. Only var() fills used to
# survive (Core leaves them alone). A logo-sized SVG (<= 460x160 CSS px) whose light, achromatic shape covers >= 50% of
# the drawn extent (union of attribute-painted shapes, getBBox user space) and holds a smaller DARK shape's centre is
# drawn on its own plate: Core leaves every paint of it alone (same rule noir-enhance applies to var() fills).
# Cheap first: attribute colours only (no layout) — the geometry reads run only when the SVG has both a light and a
# dark attribute fill, once per SVG (re-evaluated only when its element count changes, i.e. a streaming parse).
OWN_PLATE_SVG_HELPER = (
    "const _op=new WeakMap();"
    + "function _yc(s){if(!s)return null;s=String(s).trim().toLowerCase().replace(/\\s+/g,'');let r,g,b;"
    + "if(s==='white')return{y:1,c:0};if(s==='black')return{y:0,c:0};"
    + "if(s[0]==='#'){let h=s.slice(1);if(h.length===3||h.length===4)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];if(h.length<6)return null;"
    + "r=parseInt(h.slice(0,2),16);g=parseInt(h.slice(2,4),16);b=parseInt(h.slice(4,6),16);}"
    + "else{const m=s.match(/^rgba?\\(([\\d.]+),([\\d.]+),([\\d.]+)(?:,([\\d.]+))?/);if(!m||(m[4]!==undefined&&+m[4]<.5))return null;r=+m[1];g=+m[2];b=+m[3];}"
    + "if(isNaN(r)||isNaN(g)||isNaN(b))return null;const f=v=>{v/=255;return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);};"
    + "return{y:.2126*f(r)+.7152*f(g)+.0722*f(b),c:Math.max(r,g,b)-Math.min(r,g,b)};}"
    + "window.__noirIsOwnPlateSvg=function(el){try{if(!el||typeof SVGElement==='undefined')return false;"
    + "const svg=el.tagName&&el.tagName.toLowerCase()==='svg'?el:(el.ownerSVGElement||(el.closest&&el.closest('svg')));"
    + "if(!svg)return false;const cnt=svg.getElementsByTagName('*').length;const hit=_op.get(svg);if(hit&&(hit.r||hit.n===cnt))return hit.r;"
    + "let r=false;const sh=svg.querySelectorAll('rect,path,circle,ellipse,polygon');const P=[];let nl=0,nd=0;"
    + "for(let i=0;i<sh.length&&i<96;i++){const n=sh[i];if(n.closest&&n.closest('defs,symbol,mask,clipPath,pattern,marker'))continue;"
    + "const k=_yc(n.getAttribute('fill')||(n.style&&n.style.fill));if(!k)continue;"
    + "const t=k.y>=.8&&k.c<24?1:(k.y<=.06&&k.c<40?2:0);if(t===1)nl++;else if(t===2)nd++;P.push([n,t]);}"
    + "if(nl&&nd&&sh.length<=96){const R=svg.getBoundingClientRect?svg.getBoundingClientRect():null;"
    + "if(R&&R.width>=8&&R.height>=8&&R.width<=460&&R.height<=160){let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;const B=[];"
    + "for(let i=0;i<P.length;i++){const q=P[i][0].getBBox();if(!(q.width>0&&q.height>0))continue;B.push([q,P[i][1]]);"
    + "x0=Math.min(x0,q.x);y0=Math.min(y0,q.y);x1=Math.max(x1,q.x+q.width);y1=Math.max(y1,q.y+q.height);}"
    + "const ea=(x1-x0)*(y1-y0);"
    + "for(let i=0;i<B.length&&!r;i++){const L=B[i][0];if(B[i][1]!==1||L.width*L.height<.5*ea)continue;"
    + "for(let j=0;j<B.length;j++){const D=B[j][0];if(B[j][1]!==2||D.width*D.height>=L.width*L.height)continue;"
    + "const cx=D.x+D.width/2,cy=D.y+D.height/2;if(cx>=L.x&&cx<=L.x+L.width&&cy>=L.y&&cy<=L.y+L.height){r=true;break;}}}}}"
    + "_op.set(svg,{r:r,n:cnt});return r;}catch(_){return false;}};"
)

MULTI_COLOR_SVG_HELPER = (
    PATCH_MARKER
    + "if(typeof window!=='undefined'&&!window.__noirIsMultiColorSvg){"
    + "const _c=new WeakMap();"
    + "function _p(s){if(!s)return null;s=String(s).trim().toLowerCase();"
    + "if(s==='none'||s==='transparent'||s==='currentcolor'||s==='inherit'||s.startsWith('url('))return null;"
    + "let r,g,b;if(s[0]==='#'){let h=s.slice(1);if(h.length===3||h.length===4)h=h[0]+h[0]+h[1]+h[1]+h[2]+h[2];"
    + "if(h.length>=6){r=parseInt(h.slice(0,2),16);g=parseInt(h.slice(2,4),16);b=parseInt(h.slice(4,6),16);}else return null;}"
    + "else{const m=s.match(/^rgba?\\(\\s*([\\d.]+)[,\\s]+([\\d.]+)[,\\s]+([\\d.]+)/);if(!m)return null;r=+m[1];g=+m[2];b=+m[3];}"
    + "if(isNaN(r)||isNaN(g)||isNaN(b))return null;"
    + "const f=v=>{v/=255;return v<=0.04045?v/12.92:Math.pow((v+0.055)/1.055,2.4);};"
    + "const lr=f(r),lg=f(g),lb=f(b);"
    + "const l=Math.cbrt(0.4122214708*lr+0.5363325363*lg+0.0514459929*lb);"
    + "const m2=Math.cbrt(0.2119034982*lr+0.6806995451*lg+0.1073969566*lb);"
    + "const s2=Math.cbrt(0.0883024619*lr+0.2817188376*lg+0.6299787005*lb);"
    + "const A=1.9779984951*l-2.428592205*m2+0.4505937099*s2;"
    + "const B=0.0259040371*l+0.7827717662*m2-0.808675766*s2;"
    + "const C=Math.hypot(A,B);const H=(Math.atan2(B,A)*180/Math.PI+360)%360;return{C,H};}"
    + "window.__noirIsMultiColorSvg=function(el){try{if(!el||typeof SVGElement==='undefined')return false;"
    + "const svg=el.tagName&&el.tagName.toLowerCase()==='svg'?el:(el.ownerSVGElement||(el.closest&&el.closest('svg')));"
    + "if(!svg)return false;if(_c.has(svg))return _c.get(svg);"
    + "const nodes=svg.querySelectorAll('[fill],[stroke],[stop-color],[style]');"
    + "const hues=[];const lim=Math.min(nodes.length,64);"
    + "for(let i=0;i<lim;i++){const n=nodes[i];"
    + "const vals=[n.getAttribute('fill'),n.getAttribute('stroke'),n.getAttribute('stop-color'),n.style&&n.style.fill,n.style&&n.style.stroke];"
    + "for(let j=0;j<vals.length;j++){const ok=_p(vals[j]);if(ok&&ok.C>0.05){let dup=false;"
    + "for(let k=0;k<hues.length;k++){let d=Math.abs(hues[k]-ok.H);if(d>180)d=360-d;if(d<25){dup=true;break;}}"
    + "if(!dup){hues.push(ok.H);if(hues.length>=2){_c.set(svg,true);return true;}}}}}"
    + "_c.set(svg,false);return false;}catch(_){return false;}};"
    # QR / 2D-barcode SVG guard. Metadata ("QR code", qr-code, barcode, 2fa...) OR structure: square viewBox,
    # every filled shape pure black/white, >= 6 black modules (or one dense module path over a white field).
    # Negative results are re-evaluated only when the child count changes (streaming parse), so the cost
    # stays bounded and a half-parsed QR is never permanently misclassified.
    + "const _q=new WeakMap();const _qre=/qr[-_\\s]?code|(?:^|[^a-z0-9])(?:qr|2fa|totp|mfa)(?:$|[^a-z0-9])|barcode|authenticator|datamatrix/i;"
    + "function _bw(v){if(!v)return'';v=String(v).trim().toLowerCase().replace(/\\s+/g,'');"
    + "if(v==='#fff'||v==='#ffffff'||v==='white'||v==='rgb(255,255,255)')return'w';"
    + "if(v==='#000'||v==='#000000'||v==='black'||v==='rgb(0,0,0)')return'b';"
    + "if(v==='none'||v==='transparent')return'n';return'x';}"
    + "window.__noirIsQrSvg=function(el){try{if(!el||typeof SVGElement==='undefined')return false;"
    + "const svg=el.tagName&&el.tagName.toLowerCase()==='svg'?el:(el.ownerSVGElement||(el.closest&&el.closest('svg')));"
    + "if(!svg)return false;const cnt=svg.getElementsByTagName('*').length;const hit=_q.get(svg);"
    + "if(hit&&(hit.r||hit.n===cnt))return hit.r;"
    + "let r=_qre.test((svg.getAttribute('aria-label')||'')+' '+(svg.getAttribute('class')||'')+' '+(svg.id||'')+' '+(svg.getAttribute('data-testid')||''));"
    + "if(!r){const vb=svg.viewBox&&svg.viewBox.baseVal;const w=(vb&&vb.width)||parseFloat(svg.getAttribute('width'))||0,h=(vb&&vb.height)||parseFloat(svg.getAttribute('height'))||0;"
    + "if(w>0&&h>0&&Math.abs(w-h)<=0.1*Math.max(w,h)){const sh=svg.querySelectorAll('rect,path,polygon');let b=0,wh=0,bad=0,dense=0;"
    + "for(let i=0;i<sh.length&&i<400;i++){const n=sh[i];const f=_bw(n.getAttribute('fill')||(n.style&&n.style.fill));"
    + "if(f==='x'){bad++;break;}if(f==='b'){b++;if(n.tagName.toLowerCase()==='path'&&(n.getAttribute('d')||'').length>600)dense++;}else if(f==='w')wh++;}"
    + "r=bad===0&&(b>=6&&wh>=1||dense>=1&&wh>=1);}}"
    + "_q.set(svg,{r:r,n:cnt});return r;}catch(_){return false;}};"
    + "window.__noirIsDecorativeWatermarkSvg=function(el){try{if(!el||typeof SVGElement==='undefined')return false;"
    + "const svg=el.tagName&&el.tagName.toLowerCase()==='svg'?el:(el.ownerSVGElement||(el.closest&&el.closest('svg')));"
    # Masthead test FIRST (a selector match, no layout): the rect read below forced a reflow for every inline-styled SVG
    # shape Core restyled (r9 measured: nike 159 ms, yahoo 209 ms of forced layout inside Core's observer).
    + "if(!svg||!(svg.closest&&svg.closest('header,nav,[role=\"banner\"]')))return false;const r=svg.getBoundingClientRect?svg.getBoundingClientRect():null;const vb=svg.viewBox&&svg.viewBox.baseVal;"
    + "const w=(r&&r.width)||parseFloat(svg.getAttribute('width'))||(vb&&vb.width)||0,h=(r&&r.height)||parseFloat(svg.getAttribute('height'))||(vb&&vb.height)||0;"
    # Masthead context only: aria-hidden alone also marks decorative ILLUSTRATIONS, whose light plates Core must still
    # darken (r3 kept them light on black). Watermarks elsewhere are handled by noir-enhance's author-relative check.
    + "return (w>=320&&h>=120)&&!!(svg.closest&&svg.closest('header,nav,[role=\"banner\"]'));}catch(_){return false;}};"
    # Patch 18: own-plate badge guard (see OWN_PLATE_SVG_HELPER) joins the protected-SVG predicate.
    + OWN_PLATE_SVG_HELPER
    + "window.__noirIsProtectedSvg=function(el){return window.__noirIsMultiColorSvg(el)||window.__noirIsQrSvg(el)||window.__noirIsDecorativeWatermarkSvg(el)||window.__noirIsOwnPlateSvg(el);};"
    + "};"
)


# Patch 19: author-colour contract. Core keeps {originalValue, updatedValue, priority} per property; emitting the
# original next to the rewritten value in the SAME rule makes it win the cascade exactly where the rewritten colour
# wins. --noir-o-bg is registered non-inheriting (@property in noir-enhance's sheet), --noir-o-fg inherits like
# `color`. Background shorthands are exported only when they hold no url() (a quoted data: URI may carry ';'). Author
# GRADIENT background-images (no url()) are exported as --noir-o-bi and the author border (border-color / border shorthand)
# as --noir-o-bd (both registered non-inheriting by enhance) so gradient swatches and borders over media can be restored.
ORIG_PROPS_HELPER = (
    "function __noirOrigProps(p){try{var o='',b=p['background-color'],c=p.color;"
    "if(!b&&p.background&&String(p.background.originalValue||'').indexOf('url(')<0)b=p.background;"
    "if(b&&b.originalValue)o+='--noir-o-bg: '+b.originalValue+(b.priority?' !'+b.priority:'')+';';"
    "if(c&&c.originalValue)o+='--noir-o-fg: '+c.originalValue+(c.priority?' !'+c.priority:'')+';';"
    "var d=p['border-color']||p['border-top-color']||p.border||p['border-top'];if(d&&d.originalValue&&String(d.originalValue).indexOf('url(')<0)o+='--noir-o-bd: '+d.originalValue+(d.priority?' !'+d.priority:'')+';';"
    "var g=p['background-image'];if(g&&g.originalValue&&String(g.originalValue).indexOf('gradient(')>=0&&String(g.originalValue).indexOf('url(')<0)o+='--noir-o-bi: '+g.originalValue+(g.priority?' !'+g.priority:'')+';';"
    # Patch 27: the author's subtractive blend (multiply / darken / color-burn), which Core rewrites to `normal`, is
    # exported as --noir-o-mbm: the author's own statement that the element's light pixels are backdrop, not content.
    "var x=p['mix-blend-mode'];if(x&&x.originalValue&&/^\\s*(multiply|darken|color-burn)\\b/i.test(String(x.originalValue)))o+='--noir-o-mbm: '+String(x.originalValue).trim().split(/\\s/)[0].toLowerCase()+(x.priority?' !'+x.priority:'')+';';"
    "return o}catch(_){return''}}"
)


# Patch 24: a variant that only aliases another variable keeps no var() fallback (see docstring item 24).
# Patch 33 (r14): text colours that Core maps keep the author's chroma at the new lightness. A saturated blue or red lifted
# to oklch L ~0.8 lies far outside sRGB, the engine clips it per channel, and the painted text is much darker than the
# lightness the mapper chose (UA link blue on the Gray theme: oklch(0.814 0.28 264) painted at 3.4:1). Chroma is now
# reduced, hue and lightness kept, until the colour is inside sRGB, so the painted contrast is the one Core computed.
TEXT_GAMUT_HELPER = (
    # lin(L,a,b) -> linear sRGB (OKLab inverse); inG: inside sRGB (+-0.002); fit(L,C): largest in-gamut chroma at L, same hue.
    'function __noirTextGamut(c,bg,fl){try{const x=c&&c.LCha;if(!x||!(x.L>=0))return c;const F0=typeof fl==="number"?fl:5;'
    'const r=(x.h||0)*Math.PI/180,ch=Math.cos(r),sh=Math.sin(r);'
    'const lin=(L,A,B)=>{const l=(L+.3963377774*A+.2158037573*B)**3,m=(L-.1055613458*A-.0638541728*B)**3,'
    's=(L-.0894841775*A-1.291485548*B)**3;return[4.0767416621*l-3.3077115913*m+.2309699292*s,'
    '-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s]};'
    'const inG=v=>v[0]>=-.002&&v[0]<=1.002&&v[1]>=-.002&&v[1]<=1.002&&v[2]>=-.002&&v[2]<=1.002;'
    'const fit=(L,C)=>{if(!(C>1e-3)||inG(lin(L,C*ch,C*sh)))return C;let lo=0,hi=C;'
    'for(let i=0;i<14;i++){const md=(lo+hi)/2;inG(lin(L,md*ch,md*sh))?lo=md:hi=md}return lo};'
    'const Y=v=>.2126*Math.min(1,Math.max(0,v[0]))+.7152*Math.min(1,Math.max(0,v[1]))+.0722*Math.min(1,Math.max(0,v[2]));'
    'x.C=fit(x.L,x.C);'
    # Contrast floor (dark themes only): text that already reads lighter than the theme background is lifted, hue kept,
    # until it reaches 5:1 against that background (WCAG 4.5:1 plus headroom for surfaces Core lifts above the pole,
    # e.g. a frame body), alpha blended, never past L 0.98.
    'const b=bg&&typeof bg.L==="number"?bg:null;if(!b||!(b.L<.5)||!(x.L>b.L))return c;'
    'const br=(b.h||0)*Math.PI/180,Yb=Y(lin(b.L,(b.C||0)*Math.cos(br),(b.C||0)*Math.sin(br))),al=typeof x.a==="number"?Math.min(1,Math.max(0,x.a)):1;'
    'const cr=(L,C)=>{const t=al*Y(lin(L,C*ch,C*sh))+(1-al)*Yb;return(t+.05)/(Yb+.05)};'
    'if(cr(x.L,x.C)>=F0)return c;let lo=x.L,hi=.98;if(cr(hi,fit(hi,x.C))<F0){x.L=hi;x.C=fit(hi,x.C);return c}'
    'for(let i=0;i<16;i++){const md=(lo+hi)/2;cr(md,fit(md,x.C))>=F0?hi=md:lo=md}x.C=fit(hi,x.C);x.L=hi;return c}catch(_){return c}}'
    # Patch 34 (r14 final): borders keep the contrast they had. Core maps every author border to the theme's border tone
    # by its lightness alone, so a navy ring, an input outline or a table rule (14:1 against the light page Core is
    # mapping) and a #e5e5e5 hairline (1.3:1) both land near 1.5:1 on black: the ring and the outline vanish. The border's
    # own contrast against white (Core only maps light pages; alpha over white) sets a floor of min(that, 3.2:1) (WCAG 1.4.11 3:1 plus headroom for 8-bit rounding of a 2 px edge),
    # for graphics and component boundaries, through the same gamut-and-floor path as text (dark themes only, lift only,
    # hue kept). Hairlines stay quiet (their floor is their own low contrast); no shape or role guess.
    'function __noirBorderFloor(c,e,bg){try{const o=e&&e.oklch;if(!o||!(o.L>=0))return __noirTextGamut(c,bg,0);'
    'const r=(o.h||0)*Math.PI/180,A=(o.C||0)*Math.cos(r),B=(o.C||0)*Math.sin(r);'
    'const l=(o.L+.3963377774*A+.2158037573*B)**3,m=(o.L-.1055613458*A-.0638541728*B)**3,s=(o.L-.0894841775*A-1.291485548*B)**3;'
    'const k=v=>Math.min(1,Math.max(0,v)),Yo=.2126*k(4.0767416621*l-3.3077115913*m+.2309699292*s)+.7152*k(-1.2684380046*l+2.6097574011*m-.3413193965*s)+.0722*k(-.0041960863*l-.7034186147*m+1.707614701*s);'
    'const a=typeof e.a==="number"?k(e.a):1,Y0=a*Yo+(1-a);return __noirTextGamut(c,bg,Math.min(3.2,1.05/(Y0+.05)))}catch(_){return c}}'
)


ALIAS_VAR_HELPER = (
    "function __noirAliasVar(v,m,a){if(!v||v.indexOf('var(--noir-')<0)return v;"
    "var re=/var\\(\\s*--noir-([a-z]+)-([\\w-]+)\\s*,\\s*var\\(\\s*--([\\w-]+)\\s*\\)\\s*\\)/g,r,h=null,k=0;"
    "while((r=re.exec(v))){if(r[1]!==m||r[2]!==r[3])return v;h=r;k++}"
    "if(k!==1||v.split('var(--noir-').length!==2)return v;"
    "var u=v.slice(0,h.index)+'var(--'+h[3]+')'+v.slice(h.index+h[0].length);"
    "if(u.replace(/\\s+/g,'')!==String(a).replace(/\\s+/g,''))return v;"
    "return v.slice(0,h.index)+'var(--noir-'+m+'-'+h[2]+')'+v.slice(h.index+h[0].length)}"
)


# Patch 28: lifecycle ownership (see PATCH 28 below).
OWNER_HELPER = "function __noirOwns(h){var o=window.__noirCoreOwner;return!o||o===h||!!o.destroyed}"

# Patch 23: WNHost methods (class-field syntax, inserted before pageHasActiveDarkMode).
NATIVE_DARK_METHODS = (
    '__noirNDAt=0;__noirNDV=!1;__noirNDW=0;__noirNDLightAt=0;'
    '__noirMeasureDark(mc){const d=document,h=d.documentElement,b=d.body;'
    'if(!h||!b||d.readyState==="loading")return!1;'
    'if(this.__noirNDAt&&performance.now()-this.__noirNDAt<1e3)return this.__noirNDV;'
    # r8: `adm` is declared with off/mOff, outside the try. Declared inside it (r7) it was out of scope in `finally`:
    # `adm&&adm.remove()` threw a ReferenceError there, the loop that re-enables Noir's sheets never ran, and every
    # page measured after DOMContentLoaded kept Core "active" with all of its sheets and the prepaint shield disabled
    # (white page until a reload happened to measure while still loading). Reproduced in WebKitGTK 2.52.
    'const off=[],mOff=[];let v=!1,lcv=1,adm=null;'
    'try{d.querySelectorAll("style.noir,style[data-noir-enhance],#noir-prepaint-shield").forEach(s=>{s.disabled||(s.disabled=!0,off.push(s))});'
    'd.querySelectorAll(\'meta[name="color-scheme"][data-noir-meta],meta[name="color-scheme"][data-noir-orig-content]\').forEach(m=>{'
    'const cur=m.getAttribute("content");'
    'if(m.hasAttribute("data-noir-orig-content")){mOff.push([m,cur,!1]);m.setAttribute("content",m.getAttribute("data-noir-orig-content")||"")}'
    'else{mOff.push([m,cur,!0]);m.removeAttribute("name")}});'
    'let cx=null;'
    'const col=c=>{if(!c)return null;const m=c.match(/^rgba?\\(\\s*([\\d.]+)[,\\s]+([\\d.]+)[,\\s]+([\\d.]+)(?:[,\\/\\s]+([\\d.]+%?))?/);'
    'if(m)return[+m[1],+m[2],+m[3],m[4]===void 0?1:m[4].endsWith("%")?parseFloat(m[4])/100:+m[4]];'
    'try{cx||(cx=Object.assign(d.createElement("canvas"),{width:1,height:1}).getContext("2d",{willReadFrequently:!0}));'
    'cx.clearRect(0,0,1,1);cx.fillStyle="rgba(0,0,0,0)";cx.fillStyle=c;cx.fillRect(0,0,1,1);const p=cx.getImageData(0,0,1,1).data;'
    'return[p[0],p[1],p[2],p[3]/255]}catch(_){return null}};'
    'const L=c=>{const f=x=>(x/=255)<=.04045?x/12.92:Math.pow((x+.055)/1.055,2.4);return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2])};'
    'const hs0=getComputedStyle(h),bs0=getComputedStyle(b),hb0=col(hs0.backgroundColor),bb0=col(bs0.backgroundColor),cs0=(hs0.colorScheme||"normal").toLowerCase();'
    'if(!(hb0&&hb0[3]>.5)&&!(bb0&&bb0[3]>.5)&&!/dark/.test(cs0)&&!/dark/.test(mc||"")){adm=d.createElement("style");adm.textContent=":root{color-scheme:light only!important}";(d.head||h).appendChild(adm)}'
    'const hs=adm?getComputedStyle(h):hs0,bs=adm?getComputedStyle(b):bs0,hb=adm?col(hs.backgroundColor):hb0,bb=adm?col(bs.backgroundColor):bb0;'
    'let cs=cs0;"normal"===cs&&(cs=mc||"");'
    'const sd=/dark/.test(cs)&&(!/light/.test(cs)||matchMedia("(prefers-color-scheme: dark)").matches);'
    'const hasCanv=!!(hb&&hb[3]>.5||bb&&bb[3]>.5);'
    'const cv=hb&&hb[3]>.5?hb:bb&&bb[3]>.5?bb:sd?[18,18,18,1]:[255,255,255,1],fg=col(bs.color);lcv=L(cv);'
    'let ft=(fg&&L(fg)>.35)?2:0;'
    # r11: back to r8's principled gate (canvas L<.05 ~ #3f3f3f, light text, <=8% light viewport). r9's L<.0035 sent
    # dark-grey designs (#0d1117, #202124, #1f1f1f) through Core's light->dark mapper, which re-tones what is already
    # dark: brand buttons dulled, a selected white chip went grey, tinted canvases desaturated (WebKitGTK,
    # fixtures/native-dark-palettes-nometa.html). OLED black on those pages now comes from enhance's deepen pass,
    # which only replaces the page's own canvas colour and keeps every card, control and brand colour.
    'if(lcv<.05&&innerWidth>0&&innerHeight>0){const W=innerWidth,H=innerHeight;let k=0,l=0;'
    'for(let i=0;i<5;i++)for(let j=0;j<5;j++){let y=null;'
    'for(const e of d.elementsFromPoint(W*(i+.5)/5,H*(j+.5)/5)){'
    'if(/^(img|video|canvas|picture|iframe|svg|embed|object)$/i.test(e.tagName)){y=-1;break}'
    'const s=getComputedStyle(e);if(ft<2){const fc=col(s.color);if(fc&&L(fc)>.35)ft++}'
    'if(s.backgroundImage&&"none"!==s.backgroundImage){y=-1;break}'
    'const c=col(s.backgroundColor);if(c&&c[3]>.5){y=c[3]>=.98?L(c):c[3]*L(c)+(1-c[3])*lcv;break}}'
    'null===y&&(y=hasCanv?lcv:-1);y<0||(k++,y>.4&&l++)}'
    'v=ft>=2&&k>=8&&l/k<=.08}'
    '}catch(_){v=!1}finally{try{adm&&adm.remove()}catch(_){}for(const s of off){try{s.disabled=!1}catch(_){}}for(const[m,cur,rn]of mOff){try{rn&&m.setAttribute("name","color-scheme");cur===null?m.removeAttribute("content"):m.setAttribute("content",cur)}catch(_){}}}'
    'this.__noirNDAt=performance.now();this.__noirNDV=v;this.__noirNDLightAt=(!v&&lcv>=.25)?this.__noirNDAt:0;return v}'
    '__noirNDRecheck(){try{if(this.destroyed||!this.pageConfig||this.pageConfig.config.ignoreBuiltInDarkMode)return;'
    'const w="activeDarkMode"===this.status.disabledReason||"darkModeNotEnabled"===this.status.disabledReason;'
    'if(!this.enabled&&!w)return;const n=this.pageHasActiveDarkMode();(this.enabled?n:!n)&&this.updateState()}catch(_){}}'
    '__noirNDWatch(){try{if(this.__noirNDW)return;this.__noirNDW=1;'
    'const r=()=>{this.__noirNDAt=0,this.__noirNDRecheck()};'
    'document.addEventListener("DOMContentLoaded",r,{once:!0,passive:!0});window.addEventListener("load",()=>{if(!this.__noirNDAt||performance.now()-this.__noirNDAt>150)r()},{once:!0,passive:!0});'
    'const q=window.matchMedia("(prefers-color-scheme: dark)");q.addEventListener&&q.addEventListener("change",r);'
    'let t=0;const rx=/dark|light|theme|night|dim|mode/i;'
    'const mo=new MutationObserver(ms=>{for(const m of ms){const o=m.oldValue||"",n=m.target.getAttribute(m.attributeName)||"";let x=!1;'
    'if("class"===m.attributeName){const a=o.split(/\\s+/),c=n.split(/\\s+/);x=a.some(k=>k&&!c.includes(k)&&rx.test(k))||c.some(k=>k&&!a.includes(k)&&rx.test(k))}'
    'else x="style"===m.attributeName?o!==n&&/color-scheme/i.test(o+n):o!==n;'
    'if(x){clearTimeout(t),t=setTimeout(r,150);return}}});'
    'const F={attributes:!0,attributeOldValue:!0,attributeFilter:["class","style","data-theme","data-mode","data-color-mode","data-color-scheme","data-bs-theme","data-appearance"]};'
    'const o=()=>{document.documentElement&&mo.observe(document.documentElement,F),document.body&&mo.observe(document.body,F)};'
    'o(),document.addEventListener("DOMContentLoaded",o,{once:!0,passive:!0})}catch(_){}}'
)

def patch_core_js(src, label):
    """Apply all surgical patches (1..34) to a core Noir JS bundle (standalone.js core or shared.js)."""
    if PATCH_MARKER in src:
        raise RuntimeError(f"{label} already contains {PATCH_MARKER}; patch from clean base_core instead")

    patched = src

    # --- PATCH 1: WNColorMapper3.mapBG (2026.3 OKLCH perceptual mapper) ---
    # Noir 2026.3 replaced _modifyBGHSL with WNColorMapper3.mapBG, which already maps #ffffff -> oklch(0 0 0) (#000000)
    # and light grays to smooth perceptual OLED surface tiers while preserving Sepia/light themes.
    if "WNColorMapper3=class{" not in patched:
        raise RuntimeError(f"[{label}] Patch 1 check failed: WNColorMapper3 not found")

    # --- PATCH 2: WNStyleDeclaration._parseDeclaration ---
    # background-clip: text & -webkit-mask-image foreground polarity + currentColor & multi-color SVG exemption
    m_decl = re.search(
        r'_parseDeclaration\((\w+)\)\{var (\w+)=0,(\w+)=0,(\w+)=0;'
        r'if\((\w+)\(\1,(\w+)=>\{const (\w+)=\1\.getPropertyValue\(\6\)\.trim\(\);var (\w+);'
        r'if\(\7\)\{if\(\6\.startsWith\("--"\)\)\{if\(\6\.startsWith\("--noir-"\)\)return;'
        r'const \w+=\1\.getPropertyPriority\(\6\);return void this\._addVariableProperties\(\6,\7,\w+\)\}'
        r'if\("color-scheme"===\6\)\8=this\.theme\.isDarkTheme\?"dark":"light only";'
        r'else if\(\6\.includes\("color"\)&&"-webkit-print-color-adjust"!==\6\|\|"fill"===\6\|\|"stroke"===\6\|\|"stop-color"===\6\)\{'
        r'if\(\("fill"===\6\|\|"stroke"===\6\)&&\7\.startsWith\("url\("\)\)return;'
        r'let (\w+);\9=\6\.includes\("background"\)\?"bg":\6\.includes\("border"\)\|\|\6\.includes\("outline"\)\|\|\6\.includes\("text-decoration"\)\?"border":"text",'
        r'\8=this\._getModifiedColorString\(\7,\9\)\}'
        r'else if\(\6\.includes\("shadow"\)\)\8=this\._getModifiedDirtyString\(\7,"bg"\);'
        r'else if\("background-image"===\6\|\|"list-style-image"===\6\)'
        r'if\(\7\.includes\("gradient\("\)\|\|\7\.includes\("url\("\)\)\8=this\._getModifiedDirtyString\(\7,"bg"\);'
        r'else\{if\(!(\w+)\.unparsableColors\.has\(\7\.toLowerCase\(\)\)\)return;\8=\7\}'
        r'else if\("mix-blend-mode"==\6\)\8="normal";'
        r'else if\(\6\.includes\("border"\)&&"inline"!=this\.context\.origin\)\8=\7;'
        r'else\{if\("background"!==\6\)return;\8=this\._getModifiedDirtyString\(\7,"bg"\)\}\}',
        patched,
    )
    if not m_decl:
        raise RuntimeError(f"[{label}] Patch 2 failed: _parseDeclaration pattern not found")
    e_arg, a_cnt, o_cnt, i_cnt, iter_fn, prop_v, val_v, out_v, pol_v, color_cls = m_decl.groups()
    new_decl = (
        f'_parseDeclaration({e_arg}){{var {a_cnt}=0,{o_cnt}=0,{i_cnt}=0;'
        f'const _nc=(({e_arg}.getPropertyValue("-webkit-background-clip")||{e_arg}.getPropertyValue("background-clip")||"").trim().toLowerCase()==="text")'
        # Inline declarations rarely carry the clip (it lives in a class rule): ask the element (live: stripe.com/startups
        # hero words are url()-image-filled text; the inline image was cleared and the glyphs vanished).
        # Only when the inline declaration itself paints a background IMAGE (url()/gradient) — the only case the answer
        # changes — and once per element: an unconditional getComputedStyle here forced a full style recalc for every
        # inline style Core parsed, interleaved with its own writes (measured r9: nike 496 ms, persol 405 ms,
        # yahoo 412 ms of forced recalcs inside Core's MutationObserver, single flushes up to 292 ms).
        f'||!!(this.context&&this.context.origin==="inline"&&this.context.element&&/(?:url|gradient)\\(/i.test(({e_arg}.getPropertyValue("background-image")||"")+" "+({e_arg}.getPropertyValue("background")||""))&&(function(_el){{var _m=window.__noirClipTextMemo||(window.__noirClipTextMemo=new WeakMap());if(_m.has(_el))return _m.get(_el);var _v=false;try{{var _c=getComputedStyle(_el);_v=((_c.webkitBackgroundClip||_c.backgroundClip||"")+"").toLowerCase()==="text"}}catch(_){{}}_m.set(_el,_v);return _v}})(this.context.element));'
        f'const _nm=(({e_arg}.getPropertyValue("-webkit-mask-image")||{e_arg}.getPropertyValue("mask-image")||"").trim().toLowerCase());'
        # Only an IMAGE mask (url(): icon glyph / wordmark) paints its background as foreground ink. A GRADIENT mask is a
        # fade on an ordinary surface (carousel edges): text polarity kept author-white containers white on black.
        f'const _nbp=(_nc||(_nm&&_nm!=="none"&&_nm.indexOf("url(")!==-1&&_nm.indexOf("gradient(")===-1))?"text":"bg";'
        # Lazy: __noirIsProtectedSvg reads layout (getBoundingClientRect); only fill/stroke/stop-color declarations need it.
        f'let _nSvgMv;const _nSvgM=()=>(_nSvgMv===undefined?(_nSvgMv=!!(this.context&&this.context.origin==="inline"&&this.context.element&&typeof window!=="undefined"&&window.__noirIsProtectedSvg&&window.__noirIsProtectedSvg(this.context.element))):_nSvgMv);'
        f'if({iter_fn}({e_arg},{prop_v}=>{{const {val_v}={e_arg}.getPropertyValue({prop_v}).trim();var {out_v};'
        f'if({val_v}){{if(_nc&&{prop_v}.indexOf("background")===0&&{val_v}.indexOf("url(")!==-1)return;'
        f'if({prop_v}.startsWith("--")){{if({prop_v}.startsWith("--noir-"))return;'
        f'const _pr={e_arg}.getPropertyPriority({prop_v});return void this._addVariableProperties({prop_v},{val_v},_pr)}}'
        # r8: `dark only` — Safari 27.3 Adaptive Dark Mode skips elements whose scheme carries `only`; plain `dark` is not
        # a documented opt-out, so a late-themed page could be luminance-inverted a second time (white-out, dark text).
        f'if("color-scheme"==={prop_v}){out_v}=this.theme.isDarkTheme?"dark only":"light only";'
        f'else if({prop_v}.includes("color")&&"-webkit-print-color-adjust"!=={prop_v}||"fill"==={prop_v}||"stroke"==={prop_v}||"stop-color"==={prop_v}){{'
        f'if(("fill"==={prop_v}||"stroke"==={prop_v}||"stop-color"==={prop_v})&&(_nSvgM()||{val_v}.startsWith("url(")||"currentcolor"==={val_v}.toLowerCase()||"none"==={val_v}.toLowerCase()))return;'
        f'let {pol_v};{pol_v}={prop_v}.includes("background")?_nbp:{prop_v}.includes("border")||{prop_v}.includes("outline")||{prop_v}.includes("text-decoration")?"border":"text",'
        f'{out_v}=this._getModifiedColorString({val_v},{pol_v})}}'
        f'else if({prop_v}.includes("shadow")){out_v}=this._getModifiedDirtyString({val_v},"bg");'
        f'else if("background-image"==={prop_v}||"list-style-image"==={prop_v})'
        f'if({val_v}.includes("gradient(")||{val_v}.includes("url(")){out_v}=this._getModifiedDirtyString({val_v},_nbp);'
        f'else{{if(!{color_cls}.unparsableColors.has({val_v}.toLowerCase()))return;{out_v}={val_v}}}'
        f'else if("mix-blend-mode"=={prop_v}){out_v}="normal";'
        f'else if({prop_v}.includes("border")&&"inline"!=this.context.origin){out_v}={val_v};'
        f'else{{if("background"!=={prop_v})return;{out_v}=this._getModifiedDirtyString({val_v},_nbp)}}}}'
    )
    patched = patched[:m_decl.start()] + new_decl + patched[m_decl.end():]

    # --- PATCH 3: WNInlineStyleManager SVG attribute fill/stroke/stop-color exemption ---
    m_svg = re.search(
        r'if\((\w+)\.hasAttribute\("color"\)&&"mask-icon"!==\1\.rel&&this\._updateAttributeIntoStyle\(\1,"color","color","text"\),'
        r'\1\.hasAttribute\("stroke"\)\)\{var (\w+)=\1 instanceof SVGLineElement\|\|\1 instanceof SVGTextElement\?"border-color":"color";'
        r'\(\1 instanceof SVGPolygonElement\|\|\1 instanceof SVGPathElement\)&&\(\2="stroke"\);'
        r'const (\w+)=\1 instanceof SVGLineElement\|\|\1 instanceof SVGTextElement\?"border":"text";'
        r'this\._updateAttributeIntoStyle\(\1,"stroke",\2,\3\)\}'
        r'if\(\1\.hasAttribute\("fill"\)\)if\(\1 instanceof SVGTextElement\)this\._updateAttributeIntoStyle\(\1,"fill","fill","text"\);'
        r'else\{let (\w+)="text";if\(\1 instanceof SVGRectElement\)\{const (\w+)=\1\.hasAttribute\("width"\)&&\1\.getAttribute\("width"\)<32,'
        r'(\w+)=\1\.hasAttribute\("height"\)&&\1\.getAttribute\("height"\)<32;\5\|\|\6\|\|\(\4="bg"\)\}'
        r'this\._updateAttributeIntoStyle\(\1,"fill","fill",\4\)\}'
        r'\1\.hasAttribute\("stop-color"\)&&this\._updateAttributeIntoStyle\(\1,"stop-color","background-color","bg"\)',
        patched,
    )
    if not m_svg:
        raise RuntimeError(f"[{label}] Patch 3 failed: WNInlineStyleManager SVG attribute pattern not found")
    el_v, st_prop, st_pol, fl_pol, w_v, h_v = m_svg.groups()
    new_svg = (
        f'const _nMulti=typeof window!=="undefined"&&window.__noirIsProtectedSvg&&window.__noirIsProtectedSvg({el_v});'
        f'const _nSkipAttr=a=>{{const v=({el_v}.getAttribute(a)||"").trim().toLowerCase();return _nMulti||!v||v==="none"||v==="currentcolor"||v==="transparent"||v.startsWith("url(");}};'
        f'if({el_v}.hasAttribute("color")&&"mask-icon"!=={el_v}.rel&&this._updateAttributeIntoStyle({el_v},"color","color","text"),'
        f'{el_v}.hasAttribute("stroke")&&!_nSkipAttr("stroke")){{var {st_prop}={el_v} instanceof SVGLineElement||{el_v} instanceof SVGTextElement?"border-color":"color";'
        f'({el_v} instanceof SVGPolygonElement||{el_v} instanceof SVGPathElement)&&({st_prop}="stroke");'
        f'const {st_pol}={el_v} instanceof SVGLineElement||{el_v} instanceof SVGTextElement?"border":"text";'
        f'this._updateAttributeIntoStyle({el_v},"stroke",{st_prop},{st_pol})}}'
        f'if({el_v}.hasAttribute("fill")&&!_nSkipAttr("fill"))if({el_v} instanceof SVGTextElement)this._updateAttributeIntoStyle({el_v},"fill","fill","text");'
        f'else{{let {fl_pol}="text";if({el_v} instanceof SVGRectElement){{const {w_v}={el_v}.hasAttribute("width")&&{el_v}.getAttribute("width")<32,'
        f'{h_v}={el_v}.hasAttribute("height")&&{el_v}.getAttribute("height")<32;{w_v}||{h_v}||({fl_pol}="bg")}}'
        f'this._updateAttributeIntoStyle({el_v},"fill","fill",{fl_pol})}}'
        f'{el_v}.hasAttribute("stop-color")&&!_nSkipAttr("stop-color")&&this._updateAttributeIntoStyle({el_v},"stop-color","background-color","bg")'
    )
    patched = patched[:m_svg.start()] + new_svg + patched[m_svg.end():]

    # --- PATCH 4: WNRootStyleManager OLED Surface Tokens, Borderless Input Transparency & Image Filter Guard ---
    m_root = re.search(
        r'--noir-base-selection-text: #e8e6e3;\\n\\t\\t\\t\}\\n\\t\\t\\t\$\{(\w+)\?"":"html,"\} input, textarea, select, button \{ background-color: \$\{(\w+)\}; \}',
        patched,
    )
    if not m_root:
        raise RuntimeError(f"[{label}] Patch 4 failed: WNRootStyleManager input/textarea rule not found")
    is_iframe_v, bg_str_v = m_root.groups()
    new_root = (
        f'--noir-base-selection-text: #e8e6e3;\\n\\t\\t\\t\\t'
        f'--noir-surface-0: ${{{bg_str_v}}};\\n\\t\\t\\t\\t'
        f'--noir-surface-1: color-mix(in srgb, ${{{bg_str_v}}} 94%, var(--noir-base-text));\\n\\t\\t\\t\\t'
        f'--noir-surface-2: color-mix(in srgb, ${{{bg_str_v}}} 89%, var(--noir-base-text));\\n\\t\\t\\t}}\\n\\t\\t\\t'
        f'${{{is_iframe_v}?"":"html, body {{ background-color: "+{bg_str_v}+"; }} "}}'
        f'input, textarea, select, button {{ background-color: ${{{bg_str_v}}}; }}'
    )
    patched = patched[:m_root.start()] + new_root + patched[m_root.end():]

    # Patch 4b: Prevent Noir's built-in image dimming filter from clashing with managed transparent-image mats/inversions/QRs
    m_imgf = re.search(
        r'\$\{this\.imageFilter\?`img \{ filter: \$\{this\.imageFilter\}; \}`:""\}',
        patched,
    )
    if not m_imgf:
        raise RuntimeError(f"[{label}] Patch 4b failed: WNRootStyleManager imageFilter rule not found")
    patched = (
        patched[:m_imgf.start()]
        + '${this.imageFilter?`img:not([data-noir-timg]):not([data-noir-qr]) { filter: ${this.imageFilter}; }`:""}'
        + patched[m_imgf.end():]
    )

    # Patch 4c: Scope WNRootStyleManager `svg text` fill to theme text token & exclude QR codes and enhance-treated SVGs
    m_svgt = re.search(r'svg text \{ fill: rgb\(232, 230, 227\); \}', patched)
    if not m_svgt:
        raise RuntimeError(f"[{label}] Patch 4c failed: WNRootStyleManager svg text rule not found")
    patched = (
        patched[:m_svgt.start()]
        + 'svg:not([data-noir-qr]):not([data-noir-timg]) text { fill: var(--noir-base-text, rgb(232, 230, 227)); }'
        + patched[m_svgt.end():]
    )

    # --- PATCH 6: WNInitStyleManager Exclusion for Treated Transparent Images ---
    # Prevents original Noir's loading-phase `body :not(iframe) { background-color: #000 !important }` from flashing transparent cutouts black!
    m_init = re.search(
        r'html, body, body :not\(iframe\) \{',
        patched,
    )
    if not m_init:
        raise RuntimeError(f"[{label}] Patch 6 failed: WNInitStyleManager selector not found")
    patched = (
        patched[:m_init.start()]
        + 'html, body, body :where(:not(iframe):not([data-noir-timg])) {'
        + patched[m_init.end():]
    )

    # --- PATCH 7: WNColorMapper3.mapText Low-Alpha Text Rescue on Dark Themes ---
    # Lifts low-alpha (0.15..0.72) text on dark themes (bgColorPole.Lr <= 0.5) so captions/placeholders never collapse on #000000 OLED.
    # Never darkens text that already reads light on the dark pole (r8: Lr >= min(0.6, bgLr + 0.35); upstream's tent curve
    # dipped mid-greys such as #8c8c8c from L 0.64 to 0.58 on #000000, the darkest output of the whole grey ramp).
    m_txt = re.search(
        r'static mapText\((\w+),(\w+)\)\{const (\w+)=\2\.textColorPole\.oklch,(\w+)=\2\.bgColorPole\.Lr,(.*?)return (\w+)\(\1,\3,([^)]+)\)\}',
        patched,
    )
    if not m_txt:
        raise RuntimeError(f"[{label}] Patch 7 failed: WNColorMapper3.mapText pattern not found")
    tc_arg, tt_arg, t_ok, t_lr, t_mid, t_fn, t_args = m_txt.groups()
    new_txt = (
        f'static mapText({tc_arg},{tt_arg}){{'
        f'const {t_ok}={tt_arg}.textColorPole.oklch,{t_lr}={tt_arg}.bgColorPole.Lr,{t_mid}'
        f'const _isDark={t_lr}<=.5,_ea={tc_arg}.a,_e=(_isDark&&typeof _ea==="number"&&_ea>=.15&&_ea<.72)?{{oklch:{tc_arg}.oklch,Lr:{tc_arg}.Lr,a:.72}}:{tc_arg};'
        f'const _out=__noirTextGamut({t_fn}(_e,{t_ok},{t_args}),{tt_arg}.bgColorPole?.oklch);'
        f'if(_isDark&&{tc_arg}.Lr>=Math.min(.6,{t_lr}+.35)&&_out?.LCha&&{tc_arg}.oklch&&_out.LCha.L<{tc_arg}.oklch.L){{'
        f'return new _out.constructor({{L:{tc_arg}.oklch.L,C:{tc_arg}.oklch.C,h:{tc_arg}.oklch.h,a:_e.a??1}})}}'
        f'return _out}}'
    )
    patched = patched[:m_txt.start()] + new_txt + patched[m_txt.end():]

    # --- PATCH 5: WNHost.pageHasActiveDarkMode Native Dark-Mode Bailout ---
    m_dark = re.search(
        r'pageHasActiveDarkMode\(\)\{var (\w+)=!1,(\w+)=!1;'
        r'if\("never"==this\.siteAssist\.builtInDarkModeType\?\2=!1:'
        r'"dynamic"==this\.siteAssist\.builtInDarkModeType\?\1=!0:'
        r'"static"==this\.siteAssist\.builtInDarkModeType\?\2=!0:'
        r'this\.siteAssist\.builtInDarkModeSelector\?\(\(document\.documentElement\?\.matches\(this\.siteAssist\.builtInDarkModeSelector\)\|\|document\.body\?\.matches\(this\.siteAssist\.builtInDarkModeSelector\)\)&&\(\2=!0\),this\.registerDarkModeSelectorObservers\(\)\):'
        r'this\.status\.wnStyleContainsDarkModeStyling&&\(\1=!0\),\2\)return this\.status\.pageContainsDarkMode=!0,!0;'
        r'if\(\1\)\{const (\w+)=window\.matchMedia\("\(prefers-color-scheme: dark\)"\)\.matches;return this\.status\.pageContainsDarkMode=\3,\3\}'
        r'return this\.status\.pageContainsDarkMode=!1,!1\}',
        patched,
    )
    if not m_dark:
        raise RuntimeError(f"[{label}] Patch 5 failed: pageHasActiveDarkMode pattern not found")
    dyn_v, stat_v, mm_v = m_dark.groups()
    new_dark = (
        f'pageHasActiveDarkMode(){{var {dyn_v}=!1,{stat_v}=!1;'
        f'if("never"==this.siteAssist.builtInDarkModeType){stat_v}=!1;'
        f'else if("dynamic"==this.siteAssist.builtInDarkModeType){dyn_v}=!0;'
        f'else if("static"==this.siteAssist.builtInDarkModeType){stat_v}=!0;'
        f'else if(this.siteAssist.builtInDarkModeSelector){{'
        f'(document.documentElement?.matches(this.siteAssist.builtInDarkModeSelector)||document.body?.matches(this.siteAssist.builtInDarkModeSelector))&&({stat_v}=!0);'
        f'this.registerDarkModeSelectorObservers()}}'
        f'else{{try{{'
        f'const _m=document.querySelector(\'meta[name="color-scheme"]:not([data-noir-meta])\');'
        f'const _mc=(_m?(_m.getAttribute("data-noir-orig-content")||_m.getAttribute("content")||""):"").toLowerCase().trim();'
        f'if(_mc==="dark"||_mc==="only dark"||this.__noirMeasureDark(_mc)){stat_v}=!0;'
        f'}}catch(_){{}}}}'
        f'if({stat_v}){{try{{document.documentElement&&document.documentElement.setAttribute("data-noir-native-dark","1");}}catch(_){{}}return this.status.pageContainsDarkMode=!0,!0;}}'
        f'if({dyn_v}){{const {mm_v}=window.matchMedia("(prefers-color-scheme: dark)").matches;'
        f'try{{document.documentElement&&({mm_v}?document.documentElement.setAttribute("data-noir-native-dark","1"):document.documentElement.removeAttribute("data-noir-native-dark"))}}catch(_){{}}'
        f'return this.status.pageContainsDarkMode={mm_v},{mm_v}}}'
        f'try{{document.documentElement&&document.documentElement.removeAttribute("data-noir-native-dark")}}catch(_){{}}'
        f'return this.status.pageContainsDarkMode=!1,!1}}'
    )
    patched = patched[:m_dark.start()] + new_dark + patched[m_dark.end():]

    # --- PATCH 8: WNHost Single-Owner Unified Lifecycle Bridge ---
    # Synchronizes Core Noir enable/disable/reload/destroy directly with the unified transparent-image & perceptual engine (zero polling, instant prepaint release, zero race conditions).
    host_lifecycle_old = (
        'this.rootContainer.enable()}}disable(){this.enabled=!1,this.rootContainer?.disable()}'
        'reload(){if(this.destroyed)return!1;this.colorCache.clear(),this.rootContainer&&(this.rootContainer.theme=this.pageConfig.theme,this.rootContainer.reload())}'
        'destroy(){this.destroyed=!0,this.colorCache.clear(),this.rootContainer&&(this.rootContainer.destroy(),this.rootContainer=null),this.keyboardShortcutsManager&&this.keyboardShortcutsManager.disable()}'
    )
    if host_lifecycle_old not in patched:
        raise RuntimeError(f"[{label}] Patch 8 failed: WNHost lifecycle block not found")
    host_lifecycle_new = (
        'this.rootContainer.enable(),'
        'window.__noirCoreState={active:!0,theme:this.pageConfig?.theme?._primitive||null},'
        'window.__noirCoreLifecycle?.onState?.("enable",window.__noirCoreState.theme)}}'
        'disable(){this.enabled=!1,this.rootContainer?.disable(),'
        'window.__noirCoreState={active:!1,theme:null},'
        'window.__noirPrepaintRelease?.(),'
        'window.__noirCoreLifecycle?.onState?.("disable",null)}'
        'reload(){if(this.destroyed)return!1;this.colorCache.clear(),this.rootContainer&&(this.rootContainer.theme=this.pageConfig.theme,this.rootContainer.reload()),'
        'window.__noirCoreState={active:!!this.enabled,theme:this.pageConfig?.theme?._primitive||null},'
        'window.__noirCoreLifecycle?.onState?.("reload",window.__noirCoreState.theme)}'
        'destroy(){this.destroyed=!0,this.colorCache.clear(),this.rootContainer&&(this.rootContainer.destroy(),this.rootContainer=null),this.keyboardShortcutsManager&&this.keyboardShortcutsManager.disable(),'
        'window.__noirCoreState={active:!1,theme:null},'
        'window.__noirPrepaintRelease?.(),'
        'window.__noirCoreLifecycle?.onState?.("destroy",null)}'
    )
    patched = patched.replace(host_lifecycle_old, host_lifecycle_new, 1)

    # --- PATCH 9: WNInlineStyleManager Transparent-Image, Light-Mat, QR & Swatch Exemption ---
    # Prevents Core Noir's inline style rewriter from fighting [data-noir-timg], [data-noir-qr], or [data-noir-swatch].
    inline_ign_old = 'static DefaultIgnoredSelectors=['
    if inline_ign_old not in patched:
        raise RuntimeError(f"[{label}] Patch 9 failed: WNInlineStyleManager.DefaultIgnoredSelectors not found")
    inline_ign_new = (
        'static DefaultIgnoredSelectors=['
        '"[data-noir-timg]",'
        '"[data-noir-qr]","[data-noir-qr] *","[data-noir-swatch]",'
        # Swatch-like elements by structure too: enhance marks [data-noir-swatch] only AFTER Core has already rewritten
        # the inline colour (product colour swatches turned darker / white -> black).
        '"[class*=\\"swatch\\" i]","[class*=\\"color-option\\" i]","[class*=\\"colorpicker\\" i]","[aria-label*=\\"color swatch\\" i]",'
    )
    patched = patched.replace(inline_ign_old, inline_ign_new, 1)

    # --- PATCH 10: WNContainer Sub-Container Handoff Bridge (Shadow DOM & srcdoc iframes) ---
    m_sub = re.search(r'this\.enabled&&(\w+)\.enable\(\),this\.subContainers\.set\((\w+),\1\)\}', patched)
    if not m_sub:
        raise RuntimeError(f"[{label}] Patch 10 failed: WNContainer._makeContainer tail not found")
    sub_inst, sub_root = m_sub.groups()
    sub_new = (
        f'this.enabled&&{sub_inst}.enable(),this.subContainers.set({sub_root},{sub_inst}),'
        f'window.__noirCoreLifecycle?.onSubContainer?.({sub_root})}}'
    )
    patched = patched[:m_sub.start()] + sub_new + patched[m_sub.end():]

    # --- PATCH 11: WNImageManager 120Hz ProMotion Frame Budget (3.0ms) & 256KB iOS Canvas Cap ---
    # Shrinks Core Noir's scratch canvas from 1024x1024 (4MB!) to 256x256 (256KB, 16x smaller on iOS) and aligns its rAF slice to 3.0ms (120Hz safe).
    m_img_canvas = re.search(
        r'_makeCanvasIfNeeded\(\)\{if\(this\.canvasElement\)return;const (\w+)=(\w+)\.MAX_ANALYZE_PIXELS_COUNT,(\w+)=\2\.MAX_ANALYZE_PIXELS_COUNT,',
        patched,
    )
    if not m_img_canvas:
        raise RuntimeError(f"[{label}] Patch 11a failed: WNImageManager._makeCanvasIfNeeded not found")
    cw_v, cls_v, ch_v = m_img_canvas.groups()
    patched = (
        patched[:m_img_canvas.start()]
        + f'_makeCanvasIfNeeded(){{if(this.canvasElement)return;const {cw_v}=256,{ch_v}=256,'
        + patched[m_img_canvas.end():]
    )

    m_img_dim = re.search(
        r'(\w+)=Math\.ceil\((\w+)\*(\w+)\),(\w+)=Math\.ceil\((\w+)\*\3\);this\.canvasContext\.clearRect\(0,0,\1,\4\)',
        patched,
    )
    if not m_img_dim:
        raise RuntimeError(f"[{label}] Patch 11b failed: WNImageManager._getImageData dimensions not found")
    o_v, t_v, i_v, r_v, a_v = m_img_dim.groups()
    patched = (
        patched[:m_img_dim.start()]
        + f'_rw=Math.ceil({t_v}*{i_v}),_rh=Math.ceil({a_v}*{i_v}),_sc=Math.min(1,256/Math.max(_rw,_rh,1)),{o_v}=Math.max(1,Math.floor(_rw*_sc)),{r_v}=Math.max(1,Math.floor(_rh*_sc));this.canvasContext.clearRect(0,0,{o_v},{r_v})'
        + patched[m_img_dim.end():]
    )

    m_img_raf = re.search(r'performance\.now\(\)-(\w+)>=1e3/60', patched)
    if not m_img_raf:
        raise RuntimeError(f"[{label}] Patch 11c failed: WNImageManager rAF budget not found")
    raf_t = m_img_raf.group(1)
    patched = (
        patched[:m_img_raf.start()]
        + f'performance.now()-{raf_t}>=3'
        + patched[m_img_raf.end():]
    )

    # --- PATCH 12: WNInlineStyleManager late-parse inline scan (srcdoc iframes & early-enabled frames) ---
    # A manager constructed while its document is still parsing (WNContainer._makeContainerForSrcDocIFrame
    # only awaits <head>; a frame's own WNHost can enable before <body> exists) scans a partial tree. Its
    # later `onload` re-entry is skipped because subContainers.has(doc) is already true, so inline-styled
    # nodes parsed afterwards (e.g. <body style="background:#fff">) were never rewritten. One extra scan at
    # DOMContentLoaded closes the gap; Core's styleAttributeCache hash makes it idempotent and cheap.
    inl_old = 'this._createManagedElement("inline"),this._loadManagedStyle(),this._styleAllInlineStyledElements(e),this._startObserving()}'
    if patched.count(inl_old) != 1:
        raise RuntimeError(f"[{label}] Patch 12 failed: WNInlineStyleManager constructor tail not found exactly once")
    inl_new = (
        'this._createManagedElement("inline"),this._loadManagedStyle(),this._styleAllInlineStyledElements(e),this._startObserving();'
        'try{const _nd=e&&e.nodeType===9?e:e&&e.ownerDocument;'
        'if(_nd&&_nd.readyState==="loading")_nd.addEventListener("DOMContentLoaded",()=>{try{this.mutationObserver&&this._styleAllInlineStyledElements(e)}catch(_){}},{once:!0,passive:!0})}catch(_){}}'
    )
    patched = patched.replace(inl_old, inl_new, 1)

    # --- PATCH 13: WNHost.onStyleDidComplete -> __noirCoreLifecycle.onStylesUpdated ---
    # Core rewrites page colours by inserting rules into its own sheets as each stylesheet resolves (often after
    # noir-enhance's first pass). That mutates no element, so enhance's audit signatures would keep stale verdicts
    # (observed live: a light theme left text brown-on-black at 1.97:1). Forward the completion so enhance can
    # re-audit (throttled on its side).
    sdc_old = 'e.containsBackgroundImages&&(this.status.pageContainsBackgroundImages=!0),this.sendStatusToPopupIfNeeded()};'
    if patched.count(sdc_old) != 1:
        raise RuntimeError(f"[{label}] Patch 13 failed: WNHost.onStyleDidComplete tail not found exactly once")
    patched = patched.replace(
        sdc_old,
        'e.containsBackgroundImages&&(this.status.pageContainsBackgroundImages=!0),this.sendStatusToPopupIfNeeded(),'
        'this.enabled&&window.__noirCoreLifecycle?.onStylesUpdated?.()};',
        1,
    )

    # --- PATCH 14: WNStyleDeclaration.updatedPropertiesText: `background` shorthand -> longhand when image/colour-only ---
    # Core re-emits a rewritten `background: <gradient>` in its own (later) sheet. As a shorthand it resets every
    # background longhand, including a `background-clip: text` that a DIFFERENT author rule set on the same element
    # (live: mui.com gradient headline words rendered as solid blue boxes, text invisible). The author's original rule
    # still applies, so overriding only the image (or colour) longhand keeps every other author longhand intact.
    m_upt = re.search(
        r'get updatedPropertiesText\(\)\{var (\w+)="";return (\w+)\(Object\.entries\(this\.properties\),(\w+)=>\{'
        r'const\[(\w+),(\w+)\]=\3;\5\.priority\?\1\+=`\$\{\4\}: \$\{\5\.updatedValue\} !\$\{\5\.priority\};`'
        r':\1\+=`\$\{\4\}: \$\{\5\.updatedValue\};`\}\),\1\}',
        patched,
    )
    if not m_upt:
        raise RuntimeError(f"[{label}] Patch 14 failed: updatedPropertiesText pattern not found")
    acc, each_fn, ent, key, val = m_upt.groups()
    new_upt = (
        f'get updatedPropertiesText(){{var {acc}="";return {each_fn}(Object.entries(this.properties),{ent}=>{{'
        f'const[{key},{val}]={ent};const _pn="background"==={key}?(__noirBgLonghand({val}.updatedValue)||{key}):{key};'
        f'{val}.priority?{acc}+=`${{_pn}}: ${{{val}.updatedValue}} !${{{val}.priority}};`'
        f':{acc}+=`${{_pn}}: ${{{val}.updatedValue}};`}}),{acc}+__noirOrigProps(this.properties)}}'
    )  # PATCH 19 rides on the same getter: originals appended after the rewritten declarations
    patched = patched[:m_upt.start()] + new_upt + patched[m_upt.end():]

    # --- PATCH 15: Shopify `.gradient` special case: darkened variable, not `transparent` ---
    # WebKit serializes `.gradient { background: var(--gradient-background) }` as EMPTY longhands, so Core has a
    # hard-coded case that emitted `background: transparent`. Every element with .gradient went see-through — fine on
    # body sections, but sticky headers then showed the page scrolling underneath (live: persol.com header nav over
    # product cards). Core already defines the darkened variable (--noir-bg-gradient-background per colour scheme);
    # use it, with `transparent` only as the fallback when that variable does not exist.
    grad_old = 'originalValue:"var(--gradient-background)",updatedValue:"transparent",priority:""}'
    if patched.count(grad_old) != 1:
        raise RuntimeError(f"[{label}] Patch 15 failed: Core .gradient special case not found exactly once")
    patched = patched.replace(
        grad_old,
        'originalValue:"var(--gradient-background)",updatedValue:"var(--noir-bg-gradient-background, transparent)",priority:""}', 1)

    # --- PATCH 16: managed styles for in-<body> author styles go after <body>, not inside the page's React tree ---
    # Core injected its rewritten copy of every author <style>/<link> as the anchor's next SIBLING. CSS-in-JS SSR puts
    # <style> tags inside the component tree (emotion, styled-jsx), so the extra node made React hydration fail
    # (#418/#423/#425) and re-render the whole app client-side: slow, piecemeal first paint with late colour flips
    # (live: nike.com, theverge.com — errors only with Noir). The copy now lives at the end of <html>: still later in
    # cascade order than every author sheet, outside any hydration root. SVG <style> anchors keep the sibling placement.
    inj_old = ('_injectManagedElement(){switch(this.anchor.position){case"below":'
               'this.anchor.element.parentNode.insertBefore(this.managedElement,this.anchor.element.nextSibling);break;')
    inj_new = ('_injectManagedElement(){switch(this.anchor.position){case"below":'
               'if(__noirOutOfBodyAnchor(this)){this.managedElement.parentNode!==document.documentElement&&document.documentElement.appendChild(this.managedElement);break}'
               'this.anchor.element.parentNode.insertBefore(this.managedElement,this.anchor.element.nextSibling);break;')
    mov_old = 'case"below":this.managedElement.previousSibling!=this.anchor.element&&this._injectManagedElement();break;'
    mov_new = ('case"below":(__noirOutOfBodyAnchor(this)?this.managedElement.parentNode!==document.documentElement'
               ':this.managedElement.previousSibling!=this.anchor.element)&&this._injectManagedElement();break;')
    if patched.count(inj_old) != 1 or patched.count(mov_old) != 1:
        raise RuntimeError(f"[{label}] Patch 16 failed: WNBaseStyleManager below-anchor injection not found exactly once")
    patched = patched.replace(inj_old, inj_new, 1).replace(mov_old, mov_new, 1)

    # --- PATCH 17: WNImageAnalyzerV2 opaque-photograph protection ---
    # Core's WNImageAnalyzerV2.shouldInvertImage blindly photo-negatives ANY non-saturated, non-white raster
    # (including opaque B&W portraits, grayscale editorial photos, and low-saturation product photos) via
    # <filter id="noir-inverted-image-filter">. Threshold rationale:
    #   - <= 48px: standard monochrome UI icon ceiling (allowed even at 0% alpha)
    #   - < 5% transparentRatio (> 48px): opaque photograph / product card (never invert)
    #   - < 18% transparentRatio (> 360x140px): large rounded-corner B&W editorial photo whose corner mask yields ~3-12% alpha
    m_img_inv = re.search(
        r'shouldInvertImage\((\w+),(\w+)\)\{if\(!\1\)return!1;if\(\2&&\2\.width<=2\)return!1;'
        r'const (\w+)=this\._analyzeImage\(\1\);return!!\3&&\(!!\3\.hasData&&\(!\3\.isSaturated&&!\3\.isWhite\)\)\}'
        r'_analyzeImage\((\w+)\)\{(.*?)const (\w+)=(\w+)/4,(\w+)=\6-(\w+);'
        r'return\{hasData:\9<\6,isWhite:(\w+)/\8>=\.7,isSaturated:(\w+)/\8>=\.05\}\}',
        patched,
    )
    if not m_img_inv:
        raise RuntimeError(f"[{label}] Patch 17 failed: WNImageAnalyzerV2.shouldInvertImage pattern not found")
    g1, g2, g3, g4, g5, g6, g7, g8, g9, g10, g11 = m_img_inv.groups()
    new_img_inv = (
        f'shouldInvertImage({g1},{g2}){{if(!{g1})return!1;if({g2}&&{g2}.width<=2)return!1;'
        f'const {g3}=this._analyzeImage({g1});'
        f'if(!{g3}||!{g3}.hasData||{g3}.isSaturated||{g3}.isWhite)return!1;'
        f'const _tr={g3}.transparentRatio||0,_big=!!({g2}&&({g2}.width>48||{g2}.height>48));'
        f'if(_tr<.05&&(!{g2}||_big))return!1;'
        f'if({g2}&&({g2}.width>360||{g2}.height>140)&&_tr<.18)return!1;'
        f'if(_big&&({g3}.lumLevels||0)>=5)return!1;'
        f'return!0}}'
        f'_analyzeImage({g4}){{let _ab=0;'
        + re.sub(
            r'o=\.2126\*a\+\.7152\*s\+\.0722\*i,',
            'o=.2126*a+.7152*s+.0722*i,_ab|=1<<Math.min(31,(o*32)|0),',
            f'{g5}'
        )
        + f'const {g6}={g7}/4,{g8}={g6}-{g9};let _lv=0;for(let _x=_ab;_x;_x>>>=1)_lv+=_x&1;'
        f'return{{hasData:{g9}<{g6},isWhite:{g10}/{g8}>=.7,isSaturated:{g11}/{g8}>=.05,transparentRatio:{g6}?{g9}/{g6}:0,lumLevels:_lv}}}}'
    )
    patched = patched[:m_img_inv.start()] + new_img_inv + patched[m_img_inv.end():]

    # --- PATCH 20: blend-mode polarity ---
    # Core rewrote EVERY author mix-blend-mode to `normal`. Right for darkening modes (multiply / darken / colour-burn
    # on white-backed product photos go black on a dark page), wrong for lightening and polarity-free modes: a
    # `screen` pill overlay drawn over its own label (live: vercel.com "New" badges) became an opaque box over the
    # text (1:1). Only darkening modes are neutralised now.
    m_blend = re.search(r'else if\("mix-blend-mode"==(\w+)\)(\w+)="normal";', patched)
    if not m_blend:
        raise RuntimeError(f"[{label}] Patch 20 failed: mix-blend-mode rewrite not found")
    b_prop, b_out = m_blend.groups()
    # The declaration value variable is the one tested by unparsableColors just before (n / o).
    m_val = re.search(r'if\(!\w+\.unparsableColors\.has\((\w+)\.toLowerCase\(\)\)\)return;' + b_out + r'=\1\}' + re.escape(m_blend.group(0)), patched)
    if not m_val:
        raise RuntimeError(f"[{label}] Patch 20 failed: declaration value variable not found")
    b_val = m_val.group(1)
    patched = patched.replace(
        m_blend.group(0),
        f'else if("mix-blend-mode"=={b_prop}){b_out}=/^\\s*(multiply|darken|color-burn)\\b/i.test({b_val})?"normal":{b_val};', 1)

    # --- PATCH 21: cross-realm inline scan (same-origin srcdoc iframes adopted as sub-containers) ---
    m_inl = re.search(
        r'_getInlineStyledElements\((\w)\)\{var (\w)=\[\];return \1 instanceof Element&&\1\.matches\((\w)\.inlineStyleSelector\)&&\2\.push\(\1\),'
        r'\(\1 instanceof Element\|\|\1\.head\|\|\1 instanceof DocumentFragment\)', patched)
    if not m_inl:
        raise RuntimeError(f"[{label}] Patch 21 failed: _getInlineStyledElements pattern not found")
    ie, ia, ig = m_inl.groups()
    m_decl = re.search(r'\((\w) instanceof CSSStyleDeclaration\|\|"CSSStyleDeclaration"===\1\.constructor\.name\)', patched)
    if not m_decl:
        raise RuntimeError(f"[{label}] Patch 21 failed: WNStyleDeclaration realm check not found")
    dv = m_decl.group(1)
    patched = patched[:m_decl.start()] + (
        f'({dv} instanceof CSSStyleDeclaration||!!({dv}&&typeof {dv}.getPropertyValue==="function"&&typeof {dv}.length==="number"))'
    ) + patched[m_decl.end():]
    m_inl = re.search(
        r'_getInlineStyledElements\((\w)\)\{var (\w)=\[\];return \1 instanceof Element&&\1\.matches\((\w)\.inlineStyleSelector\)&&\2\.push\(\1\),'
        r'\(\1 instanceof Element\|\|\1\.head\|\|\1 instanceof DocumentFragment\)', patched)
    patched = patched[:m_inl.start()] + (
        f'_getInlineStyledElements({ie}){{var {ia}=[];return {ie}&&{ie}.nodeType===1&&{ie}.matches({ig}.inlineStyleSelector)&&{ia}.push({ie}),'
        f'({ie}&&({ie}.nodeType===1||{ie}.nodeType===9||{ie}.nodeType===11)&&typeof {ie}.querySelectorAll==="function")'
    ) + patched[m_inl.end():]

    # --- PATCH 22: append-only CSSOM sheets are themed incrementally ---
    # CSS-in-JS "speedy" sheets (emotion / MUI / styled-components) grow by insertRule on every render. Core re-parsed
    # all N source rules and then deleted and re-inserted N managed rules per burst (O(N) translation + 2N CSSOM edits
    # each time: 48 long frames / 3.5 s of jank on a 2k-rule sheet growing by 25 rules every 120 ms, vs 0 without Noir).
    # When the source rule list is the previous one plus rules at the end (same CSSRule objects in place), only the
    # new rules are translated and appended to the managed sheet; any other change (delete, insert in the middle,
    # textContent edit, fetch path, an in-place rule edit on its own) falls back to the full resolve. Known limit: an
    # in-place edit of an existing rule in the SAME burst as appended rules is not re-translated (CSS-in-JS speedy
    # sheets never edit rules in place; the next non-append change re-resolves everything).
    m22 = re.search(r'(\w)&&\(this\._createWNStyle\(this\.sourceStyleElement\.sheet\),this\.status\.resolveMethod="sheetRules",'
                    r'this\._loadManagedStyle\(\),this\.shouldCancelFetchResolve=!0\)', patched)
    if not m22 or patched.count('_onLoadStyle=()=>{this._resolveStyle()};') != 1:
        raise RuntimeError(f"[{label}] Patch 22 failed: sheetRules resolve pattern not found")
    v22 = m22.group(1)
    patched = patched[:m22.start()] + (
        f'{v22}&&(this.__noirAppend(this.sourceStyleElement.sheet)||(this._createWNStyle(this.sourceStyleElement.sheet),'
        f'this.status.resolveMethod="sheetRules",this._loadManagedStyle(),this.__noirSnap(this.sourceStyleElement.sheet)),'
        f'this.shouldCancelFetchResolve=!0)'
    ) + patched[m22.end():]
    patched = patched.replace('_onLoadStyle=()=>{this._resolveStyle()};',
        '__noirRules=null;__noirFor=null;'
        '__noirSnap(e){try{this.__noirRules=Array.prototype.slice.call(e.cssRules);this.__noirFor=this.managedStyle}catch(a){this.__noirRules=null}}'
        '__noirAppend(e){try{var a=this.__noirRules,o=this.managedStyle,t=this.managedElement&&this.managedElement.sheet;'
        'if(!a||!o||!o.root||this.__noirFor!==o||!t||!this._didLoadManagedStyleBefore)return!1;'
        'var i=e.cssRules,r=i.length,n=a.length;if(r<=n)return!1;for(var s=n-1;s>=0;s--)if(i[s]!==a[s])return!1;'
        'var l=[];for(s=n;s<r;s++)l.push(i[s]);'
        'var d=new o.root.constructor({ruleGroup:{cssRules:l},theme:o.theme,containerDelegate:o.containerDelegate}),c=d.updatedCSSRules,u=t.cssRules.length;'
        'for(s=0;s<c.length;s++)try{t.insertRule(c[s],u),u++}catch(h){}'
        'for(s=0;s<d.nodes.length;s++)o.root.nodes.push(d.nodes[s]);for(s=0;s<l.length;s++)a.push(l[s]);'
        'this.status.resolveMethod="sheetRules-append";this.containerDelegate?.host.onStyleDidComplete(this);return!0}catch(h){return!1}}'
        '_onLoadStyle=()=>{this._resolveStyle()};', 1)

    # --- PATCH 23: measured native-dark detection, re-checked after mount ---
    # Core decided "native dark" once, at document_start (no <body>, sheets unloaded), from siteAssist, top-level
    # `@media (prefers-color-scheme: dark)` groups or a color-scheme meta. Pages whose dark mode lives in CSS nesting
    # (Tailwind v4 `dark:` utilities nest the media query inside the rule), in body/html classes set by a script, or in
    # plain dark CSS were never seen, and Core never re-asked once mounted: it re-darkened already-dark pages (tailwind,
    # medium, vercel, python docs, developer.apple measured: Core active over a page that is dark without Noir).
    # The verdict is now measured from the page's own paint with Noir's sheets switched off for one synchronous read
    # (no frame in between): the canvas (html bg, else body bg, else the used color-scheme's Canvas) is dark, the
    # default text is light, and at most a quarter of a 5x5 viewport grid of resolved surfaces is light (dark-hero /
    # light-content pages stay themed). Re-checked at DOMContentLoaded, load, OS appearance change and theme-like
    # html/body class/attribute changes; a page that turns light again gets Noir back. Cached 1 s; the grid scan
    # only runs when the canvas is already dark and the text light.
    if patched.count('pageHasActiveDarkMode(){') != 1 or patched.count('registerObservers(){document.addEventListener("DOMContentLoaded",this.handleDOMContentLoaded') != 1:
        raise RuntimeError(f"[{label}] Patch 23 failed: WNHost anchors not found")
    patched = patched.replace('registerObservers(){document.addEventListener("DOMContentLoaded",this.handleDOMContentLoaded',
        'registerObservers(){this.__noirNDWatch(),window.addEventListener("pageshow",e=>{e.persisted&&this.pageConfig&&(this.__noirNDAt=0,this.__noirNDLightAt=0,this.updateState()?.catch?.(()=>{}),this.rootContainer?.enforce?.())},{passive:!0}),window.addEventListener("popstate",()=>{this.updateTabURLIfNeeded()},{passive:!0}),document.addEventListener("__noir_spa_nav",()=>{this.updateTabURLIfNeeded()},{passive:!0}),document.addEventListener("DOMContentLoaded",this.handleDOMContentLoaded', 1)
    patched = patched.replace('pageHasActiveDarkMode(){', NATIVE_DARK_METHODS + 'pageHasActiveDarkMode(){', 1)

    # --- PATCH 23b: Reset native-dark cache & enforce Noir on SPA URL changes (history.pushState/replaceState/popstate) ---
    _ut = re.compile(r'updateTabURLIfNeeded\(\)\{window\.location\.href!==this\.tabURL\.url&&\(([^}]+)\)\}')
    if len(_ut.findall(patched)) != 1:
        raise RuntimeError(f"[{label}] Patch 23b failed: updateTabURLIfNeeded anchor not found")
    patched = _ut.sub(lambda m: f"updateTabURLIfNeeded(){{window.location.href!==this.tabURL.url&&({m.group(1)},this.__noirNDAt=0,this.__noirNDLightAt=0,this.pageConfig&&this.updateState()?.catch?.(()=>{{}}),this.rootContainer?.enforce?.())}}", patched, 1)

    # r8: both re-entries above run only once the page config has loaded (a pushState during startup reached
    # shouldBeEnabled() with no pageConfig and rejected; WebKitGTK repro on fixtures/app-dynamic.html).
    # --- PATCH 24: fallback-free single-alias variable variants ---
    _av = re.compile(r'(_addVariableProperties\((\w),(\w),(\w)\)\{\w\(\w\.darkenModes,(\w)=>\{const \w=\2\.replace\("--",`--noir-\$\{\5\}-`\),\w=)this\._getModifiedDirtyString\(\3,\5\);')
    if len(_av.findall(patched)) != 1:
        raise RuntimeError(f"[{label}] Patch 24 failed: _addVariableProperties anchor not found")
    patched = _av.sub(lambda m: m.group(1) + f"__noirAliasVar(this._getModifiedDirtyString({m.group(3)},{m.group(5)}),{m.group(5)},{m.group(3)});", patched, 1)

    # --- PATCH 25: Safari 27.3 Adaptive Dark Mode opt-out on Core's own root rule and PDF embeds ---
    # ADM recolours a page it judges light at paint time (luminance inverted, hue kept). It is invisible to script and
    # skips only schemes carrying `only` (or `light dark`). Core's dark root rule said plain `dark`; on a page Core themed
    # after first paint ADM could invert Noir's dark output again. `dark` stays first for engines without `only`.
    _rr = 'color-scheme: ${this.theme.isDarkTheme?"dark":"light only"};'
    if patched.count(_rr) != 1:
        raise RuntimeError(f"[{label}] Patch 25 failed: root color-scheme rule not found")
    patched = patched.replace(_rr, 'color-scheme: ${this.theme.isDarkTheme?"dark;color-scheme: dark only":"light only"};', 1)
    # The inverted-PDF rule must never be darkened twice: `light` alone is not an ADM opt-out.
    _pdf = 'embed[type="application/pdf"] { color-scheme: light; filter: invert(100%) hue-rotate(180deg)}'
    if patched.count(_pdf) != 1:
        raise RuntimeError(f"[{label}] Patch 25 failed: inverted PDF rule not found")
    patched = patched.replace(_pdf, 'embed[type="application/pdf"] { color-scheme: light only; filter: invert(100%) hue-rotate(180deg)}', 1)

    # --- PATCH 26: WNHost enable() re-entrancy and stale-await guard ---
    # r8: WebKitGTK trace on fixtures/native-dark.html with the default "auto" config. rootContainer.enable() creates the
    # style managers synchronously; a manager's first style resolve re-enters updateState() -> shouldBeEnabled(), which
    # (correctly) finds native dark and calls disable(). Control then returned to enable(), which wrote
    # __noirCoreState={active:true} and fired onState("enable") over the disable: Core's sheets were all off while every
    # consumer (enhance, prepaint release, popup) believed Noir was active. The same lie happened when enable() was parked
    # on `await <domReady>` (no document.head at document_start) and a disable() ran meanwhile. A generation counter
    # makes a parked enable() give up, and the state is only published when this host and its container are still on.
    _en = re.compile(r'async enable\(\)\{if\(!this\.destroyed\)\{if\(!document\.head\)\{await (\w+)\(\)\}if\(this\.enabled=!0,')
    if len(_en.findall(patched)) != 1:
        raise RuntimeError(f"[{label}] Patch 26 failed: WNHost.enable anchor not found")
    patched = _en.sub(lambda m: 'async enable(){if(!this.destroyed){const __ng=this.__noirGen=(this.__noirGen|0)+1;'
                      f'if(!document.head){{await {m.group(1)}();if(__ng!==this.__noirGen||this.destroyed)return}}'
                      'if(this.enabled=!0,', patched, 1)
    _pub_old = ('this.rootContainer.enable(),'
                'window.__noirCoreState={active:!0,theme:this.pageConfig?.theme?._primitive||null},'
                'window.__noirCoreLifecycle?.onState?.("enable",window.__noirCoreState.theme)}}')
    if patched.count(_pub_old) != 1:
        raise RuntimeError(f"[{label}] Patch 26 failed: WNHost.enable state publish not found")
    patched = patched.replace(_pub_old,
                'this.rootContainer.enable(),'
                '__ng===this.__noirGen&&this.enabled&&this.rootContainer?.enabled&&('
                'window.__noirCoreState={active:!0,theme:this.pageConfig?.theme?._primitive||null},'
                'window.__noirCoreLifecycle?.onState?.("enable",window.__noirCoreState.theme))}}', 1)
    _dis_old = 'disable(){this.enabled=!1,this.rootContainer?.disable(),window.__noirCoreState={active:!1,theme:null},'
    if patched.count(_dis_old) != 1:
        raise RuntimeError(f"[{label}] Patch 26 failed: WNHost.disable anchor not found")
    # r11: a native-dark stand-down (disabledReason activeDarkMode, dark theme) publishes the theme as `nd`, so enhance can
    # deepen the page's own canvas to the theme's black without Core re-toning anything else.
    patched = patched.replace(_dis_old, 'disable(){this.__noirGen=(this.__noirGen|0)+1,this.enabled=!1,this.rootContainer?.disable(),window.__noirCoreState={active:!1,theme:null,nd:"activeDarkMode"===this.status?.disabledReason&&this.pageConfig?.theme?.isDarkTheme&&this.pageConfig.theme._primitive||null},', 1)

    # --- PATCH 27 (r11): hand-off destroy keeps the page dark ---
    # When a second copy of the content scripts runs (background.js's fallback injection, a bfcache restore, an
    # extension update), the new WNHost broadcasts "noir-initialized" and the old one destroy()s itself. The old
    # destroy published active:false and released the prepaint shield and veil, so the page painted its own light
    # surfaces for the 250-450 ms until the new instance had its config (measured: 1.0 of the viewport light in
    # WebKitGTK dup-injection races). A hand-off destroy instead publishes {handoff:true} and asks prepaint to hold
    # the shield and veil; the new instance's enable() lifts them, its disable() releases them, and prepaint's own
    # timer releases them if neither happens. A real destroy is unchanged.
    _ho_old = '(this.destroy(),this.broadcastEvent("noir-destroyed")'
    if patched.count(_ho_old) != 1:
        raise RuntimeError(f"[{label}] Patch 27 failed: handleNoirInitializedEvent destroy anchor not found")
    patched = patched.replace(_ho_old, '(this.destroy(!0),this.broadcastEvent("noir-destroyed")', 1)
    _de_old = ('destroy(){this.destroyed=!0,this.colorCache.clear(),this.rootContainer&&(this.rootContainer.destroy(),this.rootContainer=null),this.keyboardShortcutsManager&&this.keyboardShortcutsManager.disable(),'
               'window.__noirCoreState={active:!1,theme:null},window.__noirPrepaintRelease?.(),window.__noirCoreLifecycle?.onState?.("destroy",null)}')
    if patched.count(_de_old) != 1:
        raise RuntimeError(f"[{label}] Patch 27 failed: WNHost.destroy anchor not found")
    patched = patched.replace(_de_old,
        'destroy(_h){this.destroyed=!0,this.colorCache.clear(),this.rootContainer&&(this.rootContainer.destroy(),this.rootContainer=null),this.keyboardShortcutsManager&&this.keyboardShortcutsManager.disable(),'
        '_h&&window.__noirPrepaint?.holdForHandoff?'
        '(window.__noirCoreState={active:!1,theme:null,handoff:!0},window.__noirPrepaint.holdForHandoff())'
        ':(window.__noirCoreState={active:!1,theme:null},window.__noirPrepaintRelease?.(),window.__noirCoreLifecycle?.onState?.("destroy",null))}', 1)

    # --- PATCH 28 (r12): one owner for the published lifecycle state ---
    # A page or frame can hold two WNHost instances for a moment (background.js's fallback injection, a bfcache
    # restore): the new one broadcasts "noir-initialized" and the old one destroy()s itself. An async step of the OLD
    # instance (updateState() awaiting the load event, a status or config reply) can still resume after that and call
    # disable() or reload(), which published {active:false} over the NEW instance's {active:true}: enhance tore down and
    # the prepaint veil was released while the new instance's sheets stayed, leaving the frame half-themed (WebKitGTK
    # frame-tracker stress, r12). Only the instance that last published "enable" (or any live instance once that one is
    # destroyed) may publish; a destroyed instance never publishes again.
    _own = {
        'pub_enable': ('(window.__noirCoreState={active:!0,', '(window.__noirCoreOwner=this,window.__noirCoreState={active:!0,'),
        'disable': ('disable(){this.__noirGen=(this.__noirGen|0)+1,this.enabled=!1,this.rootContainer?.disable(),window.__noirCoreState=',
                    'disable(){this.__noirGen=(this.__noirGen|0)+1,this.enabled=!1,this.rootContainer?.disable();if(this.destroyed||!__noirOwns(this))return;window.__noirCoreState='),
        'reload': ('this.rootContainer.reload()),window.__noirCoreState={active:!!this.enabled,',
                   'this.rootContainer.reload());if(!__noirOwns(this))return;window.__noirCoreState={active:!!this.enabled,'),
        'destroy': ('this.keyboardShortcutsManager&&this.keyboardShortcutsManager.disable(),_h&&window.__noirPrepaint?.holdForHandoff?',
                    'this.keyboardShortcutsManager&&this.keyboardShortcutsManager.disable();if(!__noirOwns(this))return;window.__noirCoreOwner=null;_h&&window.__noirPrepaint?.holdForHandoff?'),
    }
    for _k, (_o, _n) in _own.items():
        if patched.count(_o) != 1:
            raise RuntimeError(f"[{label}] Patch 28 failed: {_k} anchor found {patched.count(_o)}x")
        patched = patched.replace(_o, _n, 1)

    # --- PATCH 29 (r13): Core in every frame without the background ---
    # A subframe used to get shared.js (Core) only when frame.js asked the background (injectContentScriptIntoFrame),
    # so a background that failed or never answered left every embedded frame light under a dark page (WebKitGTK races
    # bgfail/bgnever, iframes-xo). The manifest now loads shared.js in all frames. In a subframe the bundle only
    # registers a boot function (no module runs, so a hidden or zero-size frame pays the parse alone); frame.js boots it
    # when it wants Core, and builds the frame's starter pack locally with parseURL when the background does not answer.
    # The top frame boots at once, exactly as before. A second copy (the background's executeScript) re-registers the
    # boot function, and booting runs once per frame (NoirLoaded).
    if label == "shared.core.js":
        _t_old = (',window.NoirLoaded=!0;const{WNWebExtDelegate:s}=a(6617),{WNExtension:i}=a(4810);i.shared.load(new s);'
                  'const{WNHost:n}=a(9105),{WNSiteAssist:o}=a(3707);window.WNHost=n,window.WNSiteAssist=o})();')
        _t_new = (';const __noirBoot=()=>{window.NoirLoaded=!0;const{WNWebExtDelegate:s}=a(6617),{WNExtension:i}=a(4810);'
                  'i.shared.load(new s);const{WNHost:n}=a(9105),{WNSiteAssist:o}=a(3707);window.WNHost=n,window.WNSiteAssist=o,'
                  'window.__noirParseURL=a(3224).parseURL};window!==window.top?window.__noirBootCore=()=>{window.NoirLoaded||__noirBoot()}'
                  ':__noirBoot()})();')
        if patched.count(_t_old) != 1:
            raise RuntimeError(f"[{label}] Patch 29 failed: shared tail found {patched.count(_t_old)}x")
        patched = patched.replace(_t_old, _t_new, 1)

    # Patch 30 (r14): the macOS App Extension (standalone.js) runs in every frame. A subframe asked the native handler
    # for the tab URL and awaited it with no bound: a reply without rawURL rejected the promise (unhandled, so Core
    # never booted in that frame) and a reply that never came left the frame light for good. The wait is now bounded
    # (1.2 s) and a frame falls back to the same local tab URL frame.js builds: the top document when readable, else
    # the top-most http(s) ancestor origin, else the referrer, else its own URL.
    if label == "standalone.core.js":
        _s_old = 'a=g?await n.shared.delegate.getActiveTabURL():e;'
        _s_new = ('a=g?await(async()=>{let u;try{u=await Promise.race([n.shared.delegate.getActiveTabURL(),'
                  'new Promise(r=>setTimeout(r,1200))])}catch(_){}if(u)return u;const h=/^https?:/i;'
                  'try{const t=window.top.location.href;if(h.test(t))return m(t)}catch(_){}'
                  'try{const p=window.location.ancestorOrigins;if(p)for(let i=p.length-1;i>=0;i--)if(h.test(p[i]))return m(p[i]+"/")}catch(_){}'
                  'try{if(h.test(document.referrer))return m(document.referrer)}catch(_){}return e})():e;')
        if patched.count(_s_old) != 1:
            raise RuntimeError(f"[{label}] Patch 30 failed: standalone boot found {patched.count(_s_old)}x")
        patched = patched.replace(_s_old, _s_new, 1)

    # Patch 31 (r14): in the macOS App Extension the page's config comes only from the native handler (getConfig;
    # no local config, no bound). One reply that never reaches the page (a page committed by a link click while the
    # handler answered the old one) left the config "loading" for good: Core never enabled, the prepaint shield timed
    # out and the page stayed white until a refresh (WebKitGTK appext-cfgdrop: Core inactive on every fixture). The
    # request is now re-sent at 0.6, 1.8, 3.6 and 6 s until a reply arrives (first reply wins; a reply without config
    # still rejects, as before). No defaults are assumed, so a site the user disabled is never themed by a fallback.
    if label == "standalone.core.js":
        _c_old = 'getRemoteConfig(){return new Promise((e,a)=>{this._sendNativeMessage("getConfig",null,o=>{if(o.config){const a=JSON.parse(o.config);e(a)}else a()})})}'
        _c_new = ('getRemoteConfig(){return new Promise((e,a)=>{let d=!1,k=0;const f=o=>{if(d)return;d=!0;'
                  'try{o&&o.config?e(JSON.parse(o.config)):a()}catch(_){a()}},q=()=>{if(d)return;'
                  'this._sendNativeMessage("getConfig",null,f);k++<4&&setTimeout(q,600*k)};q()})}')
        if patched.count(_c_old) != 1:
            raise RuntimeError(f"[{label}] Patch 31 failed: getRemoteConfig found {patched.count(_c_old)}x")
        patched = patched.replace(_c_old, _c_new, 1)

    # Patch 32 (r14): a custom property that is only registered with @property (its value lives in the rule's
    # initial-value; no declaration sets it) was invisible to Core: parseStyleRule dropped CSSPropertyRule, so no
    # --noir-bg-/--noir-text- variant existed and `background: var(--brand)` fell back to the raw author colour while the
    # element's text was still mapped to the theme's text colour (fixtures/modern-css-xo.html: the brand button kept its
    # blue fill under sepia/paper text, 2.8:1). The rule's initial value is now read as a `:root` declaration of that
    # property, so it goes through the same variable path as any declared token. The page's own value stays untouched.
    import re as _re
    _pm = _re.search(r'case"CSSStyleRule":(\w)=new (\w)\(\{ruleGroup:e,theme:(\w),containerDelegate:(\w)\}\);break;', patched)
    _cm = _re.search(r'(case"CSSContainerRule":\w=new \w\(\{ruleGroup:e,theme:\w,containerDelegate:\w\}\))\}if\(', patched)
    if not _pm or not _cm or patched.count('case"CSSContainerRule":') != 1:
        raise RuntimeError(f"[{label}] Patch 32 failed: parseStyleRule switch not found")
    _u, _S, _T, _C = _pm.groups()
    _ins = (';break;case"CSSPropertyRule":{const v=e.initialValue,p=e.name;if(v&&/^--/.test(p||"")){'
            'const q=document.createElement("div").style;q.setProperty(p,v);'
            f'q.length&&({_u}=new {_S}({{ruleGroup:{{selectorText:":root",style:q}},theme:{_T},containerDelegate:{_C}}}))}}}}')
    patched = patched[:_cm.end(1)] + _ins + patched[_cm.end(1):]

    # Patch 33 (r14): see TEXT_GAMUT_HELPER. Applied inside Patch 7's mapText (const _out=__noirTextGamut(...)); only text
    # passes through it, backgrounds and borders are unchanged.
    if patched.count('const _out=__noirTextGamut(') != 1:
        raise RuntimeError(f"[{label}] Patch 33 failed: mapText gamut wrap missing")

    # Patch 34 (r14 final): see __noirBorderFloor in TEXT_GAMUT_HELPER. WNColorMapper3.mapBorder only (the legacy mapper
    # is used only with forceLegacyMapper).
    _bm = _re.search(r'static mapBorder\((\w),(\w)\)\{const (\w)=\2\.bgColorPole\.oklch,(\w)=\2\.bgColorPole\.Lr;return (\w\([^{}]*?\))\}', patched)
    if not _bm or len(_re.findall(r'static mapBorder\(\w,\w\)\{const \w=\w\.bgColorPole\.oklch', patched)) != 1:
        raise RuntimeError(f"[{label}] Patch 34 failed: WNColorMapper3.mapBorder not found")
    _be, _bt = _bm.group(1), _bm.group(2)
    patched = patched[:_bm.start(5)] + f'__noirBorderFloor({_bm.group(5)},{_be},{_bt}.bgColorPole?.oklch)' + patched[_bm.end(5):]

    # Prepend the WeakMap-cached multi-color brand SVG helper
    patched = OWNER_HELPER + "\n" + MULTI_COLOR_SVG_HELPER + "\n" + BG_LONGHAND_HELPER + "\n" + OUT_OF_BODY_HELPER + "\n" + ORIG_PROPS_HELPER + "\n" + ALIAS_VAR_HELPER + "\n" + TEXT_GAMUT_HELPER + "\n" + patched
    return patched


def verify_syntax(js_text, name):
    scratch = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".build")
    os.makedirs(scratch, exist_ok=True)
    tmp = os.path.join(scratch, f"noir_check_{name}.js")
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(js_text)
    subprocess.run([JSC, "-e", "checkSyntax(arguments[0]);", "--", tmp], check=True)
    os.remove(tmp)


def main():
    bdir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    base_dir = os.path.join(bdir, "base_core")
    os.makedirs(base_dir, exist_ok=True)

    ext_content = "/Applications/Patched-Noir.app/Contents/PlugIns/Extension.appex/Contents/Resources/dist/content"

    # Snapshot clean unpatched cores once if not already saved
    base_standalone = os.path.join(base_dir, "standalone.core.js")
    base_shared = os.path.join(base_dir, "shared.core.js")

    if not os.path.exists(base_standalone):
        raw = open(os.path.join(bdir, "standalone.js"), "r", encoding="utf-8").read()
        pre_end = "/* END NOIR PREPAINT */\n"
        if pre_end in raw:
            raw = raw[raw.index(pre_end) + len(pre_end):]
        for marker in ["/* Noir Pre-Paint FOUC Shield", "/* Noir Theme-Faithful"]:
            idx = raw.find(marker)
            if idx != -1:
                raw = raw[:idx].rstrip()
        if PATCH_MARKER in raw:
            raise RuntimeError("standalone.js already patched before base_core snapshot!")
        open(base_standalone, "w", encoding="utf-8").write(raw)
        print(f"Saved clean base snapshot: {base_standalone} ({len(raw):,} bytes)")

    if not os.path.exists(base_shared):
        raw_sh = open(os.path.join(ext_content, "shared.js"), "r", encoding="utf-8").read()
        if PATCH_MARKER in raw_sh:
            raise RuntimeError("shared.js already patched before base_core snapshot!")
        open(base_shared, "w", encoding="utf-8").write(raw_sh)
        print(f"Saved clean base snapshot: {base_shared} ({len(raw_sh):,} bytes)")

    # Patch both cores and verify JSC syntax
    st_core = patch_core_js(open(base_standalone, "r", encoding="utf-8").read(), "standalone.core.js")
    sh_core = patch_core_js(open(base_shared, "r", encoding="utf-8").read(), "shared.core.js")

    verify_syntax(st_core, "standalone_core")
    verify_syntax(sh_core, "shared_core")

    out_st = os.path.join(bdir, "standalone.core.patched.js")
    out_sh = os.path.join(bdir, "shared.js")
    open(out_st, "w", encoding="utf-8").write(st_core)
    open(out_sh, "w", encoding="utf-8").write(sh_core)
    print(f"OK: Patched & JSC-verified standalone.core.patched.js ({len(st_core):,} bytes)")
    print(f"OK: Patched & JSC-verified shared.js ({len(sh_core):,} bytes)")


if __name__ == "__main__":
    main()
