(()=>{
 const controls=document.getElementById('rain-demo'),slider=document.getElementById('rainfall'),output=document.getElementById('rain-value');
 function setRainfall(value,options){const state=window.heheRain.setRainfall(value,options);slider.value=state.rainfallMmPerHour;output.textContent=state.rainfallMmPerHour+' mm/h';for(const b of controls.querySelectorAll('[data-rain]'))b.setAttribute('aria-pressed',Number(b.dataset.rain)===state.rainfallMmPerHour);}
 for(const button of controls.querySelectorAll('[data-rain]'))button.onclick=()=>setRainfall(Number(button.dataset.rain));slider.oninput=()=>setRainfall(Number(slider.value));
 document.getElementById('rain-hide').onclick=()=>controls.hidden=true;addEventListener('keydown',e=>{if(e.key.toLowerCase()==='h'&&!e.target.matches('input,textarea'))controls.hidden=!controls.hidden;});
 // This is a silent candidate mirror. The existing wallpaper remains the owner
 // of music and automatic TTS; do not start another music/TTS instance here.
 window.heheSpeech.enqueue=()=>Promise.resolve({skipped:'silent-rain-candidate'});
 if(new URLSearchParams(location.search).has('clean'))document.body.classList.add('rain-clean');
 setRainfall(Number(new URLSearchParams(location.search).get('rain')??8),{immediate:true});
 window.livelyPropertyListener=(name,value)=>{
  if(name==='rainfallMmPerHour')setRainfall(Number(value),{immediate:true});
  if(name==='rainControls'){document.body.classList.toggle('rain-clean',!value);if(document.activeElement===document.getElementById('actor'))document.activeElement.blur();}
  if(name==='inspectRain'){
   const s=document.getElementById('scene').getBoundingClientRect(),at=(x,y)=>document.elementFromPoint(s.x+x*s.width/1672,s.y+y*s.height/941)?.id;
   const book=document.getElementById('book').getBoundingClientRect(),actor=document.getElementById('actor').getBoundingClientRect();
   const interactionTargets={radio:at(495,316),book:document.elementFromPoint(book.x+book.width/2,book.y+book.height/2)?.id,actor:document.elementFromPoint(actor.x+actor.width*.5,actor.y+actor.height*.2)?.id};
   void fetch('/_rain/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({label:value,isLively:!!window.chrome?.webview,viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},rain:window.heheRain.getState(),parameters:window.heheLive2D?.parameters(),modelReady:window.heheLive2D?.ready,interactionTargets,canvasPointerEvents:getComputedStyle(document.getElementById('rain-window')).pointerEvents,effect:window.heheRain.capture(),mask:value===0?window.heheRain.captureMask():undefined})});
  }
 };
})();
