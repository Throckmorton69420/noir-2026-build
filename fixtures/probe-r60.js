(function(){try{var R={},n=window.__noirEnhance;
function box(e){var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
function col(id){var e=document.getElementById(id);if(!e)return null;var cs=getComputedStyle(e);return {c:cs.webkitTextFillColor&&cs.webkitTextFillColor!==cs.color?cs.webkitTextFillColor:cs.color,r:box(e),fg:e.getAttribute("data-noir-fg")}}
["pph","ppp","mc","cc","uc"].forEach(function(k){R[k]=col(k)});R.pp=box(document.getElementById("pp"));R.cardbg=getComputedStyle(document.querySelector(".card")).backgroundColor;
R.fc=n&&n.finalCheck?n.finalCheck():null;R.scr=window.__noirScreenN|0;R.errs=(window.__harnessErrs||[]).slice(0,5);
return JSON.stringify(R)}catch(e){return JSON.stringify({err:String(e)})}})()
