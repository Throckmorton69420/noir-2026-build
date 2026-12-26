(function(){function R(id){var e=document.getElementById(id);if(!e)return null;var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
var ids=["wm1","ic1","r1","r2","r3","mc"],o={};ids.forEach(function(i){var e=document.getElementById(i);o[i]={r:R(i),timg:e?e.getAttribute("data-noir-timg"):null,done:!!(e&&e.complete&&e.naturalWidth)}});return JSON.stringify(o)})()

/* r37 probe: one expression (test_webkit.swift calls it as `return <file>`; the WebKitGTK harness evaluates it). */
