(function(){function R(id){var e=document.getElementById(id);if(!e)return null;var r=e.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
function T(id){var e=document.getElementById(id);if(!e)return null;var g=document.createRange();g.selectNodeContents(e);var r=g.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}
var o={nav:["n1","n2","n3"].map(function(i){var s=document.querySelector("#"+i+" svg");var r=s.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]}),
navTimg:["n1","n2","n3"].map(function(i){return document.querySelector("#"+i+" svg").getAttribute("data-noir-timg")}),
navBar:R("gn"),b1:T("b1"),b2:T("b2"),b2box:R("b2"),skels:["s1","s2","s3"].map(R),wash:R("w"),wh:T("wh"),wp:T("wp")};return JSON.stringify(o)})()

/* r36 probe: one expression. test_webkit.swift calls it as `return <file>` (callAsyncJavaScript takes a function body; a bare IIFE returned nil on the Mac, Dec 26); the WebKitGTK harness evaluates it as an expression. */
