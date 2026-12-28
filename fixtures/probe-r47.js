(function(){function R(e){if(!e)return null;var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}function T(e){if(!e)return null;var g=document.createRange();g.selectNodeContents(e);var r=g.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
var o={},xb=document.getElementById("xb"),sr=xb&&xb.shadowRoot;function q(id){return document.getElementById(id)||(sr&&sr.getElementById(id))}
["c1","ib","ly","hc","xa","tb","pl","hd","hv","em","is","bd","lg"].forEach(function(i){var e=q(i);if(e)o[i]={r:R(e),bg:getComputedStyle(e).backgroundColor,s:e.getAttribute("data-noir-surface")||e.getAttribute("data-noir-timg")}});
["ib","ly","xb","xb2","pl","hv","emt","ist"].forEach(function(i){var e=q(i);if(e)o["t_"+i]={r:T(e),c:getComputedStyle(e).color,fg:e.getAttribute("data-noir-fg")}});
var sl=sr&&sr.querySelector("slot");o.slot={fg:sl&&sl.getAttribute("data-noir-fg"),c:sl&&getComputedStyle(sl).color};
return JSON.stringify(o)})()
