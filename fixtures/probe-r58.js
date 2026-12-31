(function(){try{var R={},n=window.__noirEnhance;
function box(e){var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
function st(e){try{return n&&n.pictureState?n.pictureState(e):null}catch(_){return null}}
["band","glass","let","sky","sph","b1","b2"].forEach(function(id){var e=document.getElementById(id);if(e)R[id]={r:box(e),t:e.getAttribute("data-noir-timg"),f:getComputedStyle(e).filter,why:(st(e)||{}).why||null}});
["w1","w2","w3"].forEach(function(id){var s=document.getElementById(id);if(!s)return;var r=s.querySelector("rect"),p=s.querySelector("path");R[id]={rect:getComputedStyle(r).fill,path:getComputedStyle(p).fill,ps:p.getAttribute("data-noir-surface")}});
var lf=document.getElementById("lf");if(lf&&lf.shadowRoot){var h=lf.shadowRoot.getElementById("lfh"),q=lf.shadowRoot.getElementById("lfp"),c=lf.shadowRoot.querySelector(".col");R.lf={h:getComputedStyle(h).color,p:getComputedStyle(q).color,bg:getComputedStyle(c).backgroundColor,sheet:!!lf.shadowRoot.querySelector("style[data-noir-enhance],style.noir")}}else R.lf=null;
R.y=Math.round(window.scrollY);R.scr=window.__noirScreenN|0;R.errs=(window.__harnessErrs||[]).slice(0,5);
return JSON.stringify(R)}catch(e){return JSON.stringify({err:String(e)})}})()
