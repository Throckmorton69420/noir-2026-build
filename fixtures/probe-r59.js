(function(){try{var R={},n=window.__noirEnhance;
function box(e){var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
function st(e){try{return n&&n.pictureState?n.pictureState(e):null}catch(_){return null}}
["cdi","sky","band","let","bn"].forEach(function(id){var e=document.getElementById(id);if(e)R[id]={r:box(e),t:e.getAttribute("data-noir-timg"),why:(st(e)||{}).why||null}});
function col(id,root){var e=(root||document).getElementById(id);if(!e)return null;var cs=getComputedStyle(e);return {c:cs.color,ts:cs.textShadow,r:box(e)}}
R.cdt=col("cdt");R.bnh=col("bnh");R.bnp=col("bnp");R.sa=col("sa");R.sab=getComputedStyle(document.getElementById("sab")).backgroundColor;
var ft=document.getElementById("ft"),sr=ft&&ft.shadowRoot;
if(sr){var cs=[];sr.querySelectorAll(".fl,.fh,#rq,#rg,#rp").forEach(function(e){cs.push(getComputedStyle(e).color)});R.ft={n:cs.length,c:cs,rq:col("rq",sr),rp:col("rp",sr),bg:getComputedStyle(sr.getElementById("w")).backgroundColor}}else R.ft=null;
R.scr=window.__noirScreenN|0;R.errs=(window.__harnessErrs||[]).slice(0,5);
return JSON.stringify(R)}catch(e){return JSON.stringify({err:String(e)})}})()
