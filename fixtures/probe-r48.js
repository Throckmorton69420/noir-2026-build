(function(){function R(e){if(!e)return null;var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}function T(e){if(!e)return null;var g=document.createRange();g.selectNodeContents(e);var r=g.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
var o={};function q(i){return document.getElementById(i)}
["ci","ci2","wv","hr","cd","cdi","bd","br"].forEach(function(i){var e=q(i);if(e)o[i]={r:R(e),s:e.getAttribute("data-noir-timg")||e.getAttribute("data-noir-surface"),f:getComputedStyle(e).filter}});
["nv1","nv2","hh","cdt"].forEach(function(i){var e=q(i);if(e)o["t_"+i]={r:T(e),c:getComputedStyle(e).color,fg:e.getAttribute("data-noir-fg")}});
var c=q("cd").getBoundingClientRect();o.cdz=[Math.round(c.left+330),Math.round(c.top+90),180,120];
[5,30,57].forEach(function(n){var h=q("xs"+n),p=h&&h.shadowRoot&&h.shadowRoot.getElementById("p");if(p)o["p"+n]={r:R(p),t:T(p),s:p.getAttribute("data-noir-surface"),bg:getComputedStyle(p).backgroundColor,sheet:!!h.shadowRoot.querySelector("style[data-noir-enhance], style.stylus")}});
var b=q("br").getBoundingClientRect();o.brz=[Math.round(b.right-60),Math.round(b.top+2),40,4];
return JSON.stringify(o)})()
