(function(){try{var R={},n=window.__noirEnhance;
function box(e){var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
function tbox(e){var rg=document.createRange();rg.selectNodeContents(e);var q=rg.getBoundingClientRect();return [Math.round(q.left),Math.round(q.top),Math.round(q.width),Math.round(q.height)]}
function st(e){try{return n&&n.pictureState?n.pictureState(e):null}catch(_){return null}}
for(var i=0;i<9;i++){var e=document.getElementById("c"+i);if(e)R["c"+i]={r:box(e),t:e.getAttribute("data-noir-timg"),rad:getComputedStyle(e).borderTopLeftRadius,why:(st(e)||{}).why||null}}
["n1","n2","nb","ns","nr","t1","t2","t3"].forEach(function(id){var e=document.getElementById(id);if(e)R[id]={r:box(e),t:e.getAttribute("data-noir-timg"),why:(st(e)||{}).why||null}});
var b=document.getElementById("rb");if(b){var cs=getComputedStyle(b);R.rb={r:tbox(b),br:box(b),c:cs.color,bg:cs.backgroundColor,f:cs.webkitTextFillColor}}
R.scr=window.__noirScreenN|0;R.errs=(window.__harnessErrs||[]).slice(0,5);
return JSON.stringify(R)}catch(e){return JSON.stringify({err:String(e)})}})()
