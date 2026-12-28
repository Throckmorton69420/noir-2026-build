(function(){function R(e){if(!e)return null;var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}function T(e){if(!e)return null;var g=document.createRange();g.selectNodeContents(e);var r=g.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
var o={};function q(i){return document.getElementById(i)}
["ch","sf","sr","si","bd"].forEach(function(i){var e=q(i);if(e)o[i]={r:R(e),ti:e.getAttribute("data-noir-timg"),fg:e.getAttribute("data-noir-fg"),s:e.getAttribute("data-noir-surface"),sc:e.getAttribute("data-noir-scrim"),bg:getComputedStyle(e).backgroundColor,sh:getComputedStyle(e).boxShadow}});
["cht","sft","sc","bdt"].forEach(function(i){var e=q(i);if(e)o["t_"+i]={r:T(e),c:getComputedStyle(e).color}});
var h=q("xd"),b=h&&h.shadowRoot&&h.shadowRoot.getElementById("b");if(b)o.xb={r:R(b),t:T(b),s:b.getAttribute("data-noir-surface"),bg:getComputedStyle(b).backgroundColor,n:h.getAttribute("data-stripped")};
var si=q("si").getBoundingClientRect();o.phz=[Math.round(si.left+16),Math.round(si.top+8),120,24];
return JSON.stringify(o)})()
