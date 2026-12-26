(function(){function R(id){var e=document.getElementById(id);if(!e)return null;var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
function T(id){var e=document.getElementById(id);if(!e)return null;var g=document.createRange();g.selectNodeContents(e);var q=g.getClientRects();if(!q.length)return R(id);var r=q[0];return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
function A(id){var e=document.getElementById(id);if(!e)return null;var o={};[].forEach.call(e.attributes,function(a){if(/^data-noir/.test(a.name))o[a.name]=a.value});var c=getComputedStyle(e);o.color=c.color;o.bg=c.backgroundColor;o.filter=c.filter;return o}
var o={};["zm","sm","sp","t1","t2","t3","hdr","bk"].forEach(function(i){o[i]={r:R(i),a:A(i)}});["h3t","h3p","h4t","h4p","host"].forEach(function(i){o[i]={r:T(i),a:A(i)}});
o.bkp=[].map.call(document.querySelectorAll("#bk path"),function(p){return getComputedStyle(p).fill+"|"+p.getAttribute("data-noir-surface")});return JSON.stringify(o)})()

/* r40 probe: one expression (test_webkit.swift calls it as `return <file>`; the WebKitGTK harness evaluates it). */
