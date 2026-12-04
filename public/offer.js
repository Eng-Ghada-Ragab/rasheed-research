(function(){var o=document.getElementById('offer');if(!o)return;var timer=null;function p(n){return String(n).padStart(2,'0')}
function run(end,show){if(timer)clearInterval(timer);if(!show||isNaN(end)){o.hidden=true;return}
function t(){var d=end-Date.now();if(d<=0){o.hidden=true;return false}o.hidden=false;var s=Math.floor(d/1000);document.getElementById('of-h').textContent=Math.floor(s/3600)+' ساعة';document.getElementById('of-m').textContent=p(Math.floor(s%3600/60))+' دقيقة';document.getElementById('of-s').textContent=p(s%60)+' ثانية';return true}
if(t()){timer=setInterval(function(){if(!t()){clearInterval(timer)}},1000)}}
function hide(){if(timer)clearInterval(timer);o.hidden=true}
fetch('/offer-data',{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){
if(!d||d.default){hide();return}
var n=o.firstChild;if(n&&n.nodeType===3&&d.text){n.nodeValue=d.text+' '}
run(new Date(d.end).getTime(),d.visible)}).catch(hide)})();
