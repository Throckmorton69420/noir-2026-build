(function(){var o=[];[].forEach.call(document.querySelectorAll("[id^='t-'],[id^='b-'],[data-cc]"),function(e){var r=e.getBoundingClientRect(),cs=getComputedStyle(e);
o.push({id:e.id||e.getAttribute("data-cc"),x:r.left,y:r.top,w:r.width,h:r.height,fg:cs.color,op:cs.opacity})});
var im=[].map.call(document.querySelectorAll("img"),function(i){return [(i.getAttribute("src")||"").split("/").pop(),i.getAttribute("data-noir-timg"),i.hasAttribute("data-noir-koff")?1:0,getComputedStyle(i).filter.slice(0,60),i.getAttribute("data-cc-grid")]});
return JSON.stringify({dpr:devicePixelRatio,els:o,imgs:im})})()
