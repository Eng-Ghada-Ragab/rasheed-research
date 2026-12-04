(function(){
  // confirm before delete
  document.addEventListener('submit',function(e){
    var f=e.target; var m=f.getAttribute&&f.getAttribute('data-confirm');
    if(m && !window.confirm(m)){ e.preventDefault(); }
  },true);
  var form=document.querySelector('form[data-up]'); if(!form) return;
  var st=document.getElementById('upst');
  function hex(n){var a=new Uint8Array(n);crypto.getRandomValues(a);return Array.from(a).map(function(x){return ('0'+x.toString(16)).slice(-2)}).join('')}
  var T=form.querySelector('input[name=t]').value;
  function say(t){ if(st) st.textContent=t; }
  async function shrink(file){
    if(!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    try{
      var bm=await createImageBitmap(file); var max=2200; var sc=Math.min(1,max/Math.max(bm.width,bm.height));
      if(sc===1 && file.size<=1500*1024) return file;
      var c=document.createElement('canvas'); c.width=Math.round(bm.width*sc); c.height=Math.round(bm.height*sc);
      c.getContext('2d').drawImage(bm,0,0,c.width,c.height);
      var blob=await new Promise(function(r){c.toBlob(r,'image/webp',0.86)});
      if(blob && blob.type==='image/webp' && blob.size<file.size) return blob;
    }catch(e){}
    return file;
  }
  async function send(blob,kind){
    var CH=3*1024*1024; var n=Math.max(1,Math.ceil(blob.size/CH)); var uid=hex(12); var last=null;
    for(var i=0;i<n;i++){
      var r=await fetch('/admin/api/upload?kind='+kind+'&uid='+uid+'&i='+i+'&n='+n,{method:'POST',headers:{'x-csrf':T,'content-type':'application/octet-stream'},body:blob.slice(i*CH,(i+1)*CH),credentials:'same-origin'});
      var j=await r.json().catch(function(){return {error:'خطأ في الرفع'}});
      if(!r.ok||j.error) throw new Error(j.error||'فشل الرفع');
      last=j;
    }
    return last.path;
  }
  var busy=false;
  form.addEventListener('submit',async function(e){
    if(busy) return;
    var inputs=Array.prototype.slice.call(form.querySelectorAll('input[type=file]')).filter(function(i){return i.files&&i.files.length});
    if(!inputs.length) return; // nothing to upload, plain submit
    e.preventDefault(); busy=true; var btns=form.querySelectorAll('button'); btns.forEach(function(b){b.disabled=true});
    try{
      var total=inputs.reduce(function(a,i){return a+i.files.length},0), done=0;
      for(var k=0;k<inputs.length;k++){
        var inp=inputs[k]; var name=inp.name.replace('[]','');
        var kind=name==='doc'?'doc':'img';
        for(var j=0;j<inp.files.length;j++){
          say('جاري رفع الملف '+(done+1)+' من '+total+' ...');
          var f=inp.files[j]; var b=kind==='img'?await shrink(f):f;
          var p=await send(b,kind); done++;
          var h=document.createElement('input'); h.type='hidden'; h.name=(name==='gal'||name==='sg')?name+'_paths':name+'_path'; h.value=p; form.appendChild(h);
        }
        inp.disabled=true;
      }
      say('تم الرفع، جاري الحفظ ...'); form.submit();
    }catch(err){ say('تعذر الرفع: '+err.message); btns.forEach(function(b){b.disabled=false}); busy=false; inputs.forEach(function(i){i.disabled=false}); }
  });
})();
