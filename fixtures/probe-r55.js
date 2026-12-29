(function(){try{var R={},n=window.__noirEnhance;
function box(e){var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
["wm","band","let","b1","b2"].forEach(function(id){var e=document.getElementById(id);if(e)R[id]={r:box(e),t:e.getAttribute("data-noir-timg")}});
["h2","hpp","hx"].forEach(function(id){var e=document.getElementById(id);if(e){var rg=document.createRange();rg.selectNodeContents(e);var q=rg.getBoundingClientRect();R[id]={r:[Math.round(q.left),Math.round(q.top),Math.round(q.width),Math.round(q.height)],c:getComputedStyle(e).color}}});
var xf=document.getElementById("xf");if(xf&&xf.shadowRoot)["fh","fp"].forEach(function(id){var e=xf.shadowRoot.getElementById(id);if(e){var rg=document.createRange();rg.selectNodeContents(e);var q=rg.getBoundingClientRect();R[id]={r:[Math.round(q.left),Math.round(q.top),Math.round(q.width),Math.round(q.height)],c:getComputedStyle(e).color}}});
var rs=document.getElementById("rs");if(rs&&rs.shadowRoot){var e=rs.shadowRoot.getElementById("rcph");if(e){var rg=document.createRange();rg.selectNodeContents(e);var q=rg.getBoundingClientRect();R.rcph={r:[Math.round(q.left),Math.round(q.top),Math.round(q.width),Math.round(q.height)],c:getComputedStyle(e).color}}}
R.scr=window.__noirScreenN|0;R.errs=(window.__harnessErrs||[]).slice(0,5);
return JSON.stringify(R)}catch(e){return JSON.stringify({err:String(e)})}})()
