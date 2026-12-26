(function(){function T(id){var e=document.getElementById(id);var g=document.createRange();g.selectNodeContents(e);var r=g.getClientRects()[0]||e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
var o={};["xh","xc","xp"].forEach(function(i){var e=document.getElementById(i);o[i]={r:T(i),c:getComputedStyle(e).color,fg:e.getAttribute("data-noir-fg")}});return JSON.stringify(o)})()

/* r40b probe: one expression (see probe-r40.js). */
