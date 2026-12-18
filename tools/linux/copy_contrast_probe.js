(function(){var o=[];[].forEach.call(document.querySelectorAll("[id^='t-'],[id^='b-'],[data-cc]"),function(e){var r=e.getBoundingClientRect(),cs=getComputedStyle(e);
o.push({id:e.id||e.getAttribute("data-cc"),x:r.left,y:r.top,w:r.width,h:r.height,fg:cs.color,op:cs.opacity})});return JSON.stringify({dpr:devicePixelRatio,els:o})})()
