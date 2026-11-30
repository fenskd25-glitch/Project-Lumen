// Candidate-only sample replay; real /state, mapping and rain modules remain unchanged.
(()=>{
 let sample=null,original;const label=document.getElementById('preview-label');
 const clearAutoFocus=()=>{if(document.activeElement?.id==='actor')document.activeElement.blur();};setTimeout(clearAutoFocus,350);addEventListener('focus',()=>requestAnimationFrame(clearAutoFocus));
 const bind=setInterval(()=>{if(!window.heheScene)return;clearInterval(bind);original=window.heheScene.getState;window.heheScene.getState=()=>{const state=original();return sample?{...state,weather:sample}:state;};},50);
 function weather(code,isDay=false){sample=code===null?null:{status:'sample',source:'controlled-WMO-replay',code,condition:code===0?'clear':code===2||code===3?'cloudy':[71,73,75,77,85,86].includes(code)?'snow':code===45||code===48?'fog':'rain',is_day:isDay,fetched_at:'audio-sample-'+code};label.hidden=!sample;label.textContent=sample?'独立候选 · '+HeheWeatherMapping.mapWeather(sample).phenomenon+'样本（非城市实况）':'';if(code===null)window.heheEnvironment?.restoreLiveWetness();}
 const select=document.getElementById('preview-weather');select.onchange=()=>{const value=select.value;if(value==='live')weather(null);else if(value==='day')weather(0,true);else if(value.startsWith('wet-')){weather(0);setTimeout(()=>{window.heheEnvironment.previewAge(Number(value.slice(4)));label.textContent+=' · 水痕时间快进';},100);}else weather(Number(value));};
 window.rainAudioPreview={weather};
 window.livelyPropertyListener=async(name,value)=>{
  if(name==='rainAudioSample')weather(Number(value));
  if(name==='rainAudioLive')weather(null);
  if(name==='rainAudioControls'){const bubble=document.getElementById('ambience-bubble');if(Boolean(value)===bubble.hidden)document.getElementById('ambience-hit').click();}
  if(name==='rainAudioReview'){const {review}=await import('/review.js');await review();}
  if(name==='rainAudioReload')location.reload();
  if(name==='rainAudioDay')weather(0,!!value);
  if(name==='rainAudioDryAge'){window.heheEnvironment.previewAge(Number(value));label.textContent='独立候选 · 停雨水痕时间快进 '+value+' 秒';}
  if(name==='rainAudioInspect')await fetch('/_review/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'after-reload',label:value,isLively:!!window.chrome?.webview,ambience:window.heheAmbience.snapshot(),weather:window.rainWeather.snapshot().weather,environment:window.heheEnvironment?.snapshot(),model:window.heheLive2D?.ready,parameters:window.heheLive2D?.parameters(),rain:window.heheRain.getState()})});
  if(name==='rainAudioRestore'){
   const before=JSON.parse(localStorage.getItem('hehe-rain-review-before'));window.heheAmbience.setVolume(before.volume);window.heheAmbience.setEnabled(before.enabled);localStorage.removeItem('hehe-rain-review-before');weather(null);
  }
 };
})();
