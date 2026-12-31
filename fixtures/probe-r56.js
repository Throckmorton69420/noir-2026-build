(function(){try{var R={},n=window.__noirEnhance;
function box(e){var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
function tbox(e){var rg=document.createRange();rg.selectNodeContents(e);var q=rg.getBoundingClientRect();return [Math.round(q.left),Math.round(q.top),Math.round(q.width),Math.round(q.height)]}
function st(e){return n&&n.pictureState?n.pictureState(e):null}
["zb1","zb2","pm","nvi"].forEach(function(id){var e=document.getElementById(id);if(e)R[id]={r:box(e),t:e.getAttribute("data-noir-timg"),st:st(e)}});
["eb1","eb2"].forEach(function(id){var e=document.getElementById(id);if(e)R[id]={r:box(e),t:e.getAttribute("data-noir-timg"),st:st(e)}});
var h=document.getElementById("nvh");if(h)R.nvh={r:tbox(h),c:getComputedStyle(h).color};
var sr=document.getElementById("sr");if(sr&&sr.shadowRoot){var xi=sr.shadowRoot.querySelector("x-in"),fin=xi&&xi.shadowRoot?xi.shadowRoot.getElementById("fin"):null,cph=sr.shadowRoot.getElementById("cph");
 if(fin){var b=box(fin);R.fin={r:[b[0],b[1],150,b[3]],scrim:fin.getAttribute("data-noir-scrim")}} if(cph)R.cph={r:tbox(cph),c:getComputedStyle(cph).color}}
var xf=document.getElementById("xf2");if(xf&&xf.shadowRoot)["fa","fb","fc"].forEach(function(id){var e=xf.shadowRoot.getElementById(id);if(e){var cs=getComputedStyle(e);R[id]={r:tbox(e),c:cs.color,f:cs.webkitTextFillColor}}});
R.scr=window.__noirScreenN|0;R.errs=(window.__harnessErrs||[]).slice(0,5);
return JSON.stringify(R)}catch(e){return JSON.stringify({err:String(e)})}})()
