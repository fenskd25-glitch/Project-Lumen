// Uses the existing scene.js /state heartbeat. No second weather polling loop.
(()=>{
 const canvas=document.getElementById('weather-window'),ctx=canvas.getContext('2d'),panel=document.getElementById('weather-info');
 const condition=document.getElementById('weather-condition'),detail=document.getElementById('weather-detail'),source=document.getElementById('weather-source');
 let sample=null,key='',lastPacket=null,mapping=null,mask=null,shade=0,targetShade=0,lastTime=performance.now(),ready=false;
 window.heheRain.setRainfall(0,{immediate:true});
 // The original wallpaper remains the audio owner while this candidate is open.
 window.heheSpeech.enqueue=()=>Promise.resolve({skipped:'weather-candidate-mirror'});
 function apply(packet){
  const weather=sample||packet;if(!weather)return;
  const nextKey=JSON.stringify([weather.status,weather.code,weather.is_day,weather.fetched_at,!!sample]);if(nextKey===key)return;key=nextKey;
  mapping=HeheWeatherMapping.mapWeather(weather);lastPacket=weather;
  if(mapping.rendererPresetValue!==null)window.heheRain.setRainfall(mapping.rendererPresetValue);
  targetShade=mapping.environmentShade;
  condition.textContent=(sample?'样本回放 · ':'实时天气 · ')+mapping.phenomenon;
  detail.textContent=(weather.city||'P1 配置城市')+' · '+(weather.outdoor_celsius??'—')+' °C · '+(weather.is_day?'白天':'夜间');
  const stamp=weather.observed_at||'尚无数据时刻';source.textContent=stamp+' · '+weather.status+'\n天气代码 '+(weather.code??'—')+'；未提供实测雨量';
  panel.dataset.mode=sample?'sample':'live';
 }
 async function init(){
  while(!window.heheRain.getState().ready)await new Promise(r=>setTimeout(r,80));
  mask=new Image();mask.src=window.heheRain.captureMask();await mask.decode();ready=true;
  PIXI.Ticker.shared.add(()=>{
   const state=window.heheScene?.getState();if(state?.weather)apply(state.weather);
   const now=performance.now(),dt=Math.min(.08,(now-lastTime)/1000);lastTime=now;shade+=(targetShade-shade)*(1-Math.exp(-dt/.8));
   const rain=document.getElementById('rain-window');if(canvas.width!==rain.width||canvas.height!==rain.height){canvas.width=rain.width;canvas.height=rain.height;}
   ctx.clearRect(0,0,canvas.width,canvas.height);if(shade<.0001)return;
   ctx.fillStyle=`rgba(13,20,39,${shade})`;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='source-over';
  });
 }
 const fixtures={
  3:{condition:'cloudy',code:3,outdoor_celsius:6.7,is_day:false,observed_at:'2026-11-11T20:45',sampleSource:'P1/private-run/closeout-xian/parsed-weather.json'},
  61:{condition:'rain',code:61,outdoor_celsius:12,is_day:true,observed_at:'2026-11-11T14:00',sampleSource:'P1/tests/life.cjs'},
  63:{condition:'rain',code:63,sampleSource:'Open-Meteo WMO controlled replay'},65:{condition:'rain',code:65,sampleSource:'Open-Meteo WMO controlled replay'},82:{condition:'rain',code:82,sampleSource:'Open-Meteo WMO controlled replay'}
 };
 function snapshot(){return {ready,mode:sample?'sample':'live',weather:lastPacket,mapping,rain:window.heheRain.getState(),environmentShade:shade,modelReady:window.heheLive2D?.ready,parameters:window.heheLive2D?.parameters(),pointerEvents:getComputedStyle(canvas).pointerEvents};}
 window.rainWeather={snapshot,preview(code){sample={status:'sample',is_day:false,outdoor_celsius:12,city:'受控样本，非实时城市降雨',...fixtures[code]};key='';apply(sample);},live(){sample=null;key='';apply(window.heheScene?.getState()?.weather);}};
 window.livelyPropertyListener=async(name,value)=>{
  if(name==='weatherSampleCode')window.rainWeather.preview(Number(value));
  if(name==='weatherLive')window.rainWeather.live();
  if(name==='weatherControls'){document.body.classList.toggle('weather-clean',!value);if(document.activeElement===document.getElementById('actor'))document.activeElement.blur();}
  if(name==='inspectWeather'){
   const s=document.getElementById('scene').getBoundingClientRect(),at=(x,y)=>document.elementFromPoint(s.x+x*s.width/1672,s.y+y*s.height/941)?.id;
   const book=document.getElementById('book').getBoundingClientRect(),actor=document.getElementById('actor').getBoundingClientRect();
   const report={label:value,isLively:!!window.chrome?.webview,...snapshot(),targets:{radio:at(495,316),book:document.elementFromPoint(book.x+book.width/2,book.y+book.height/2)?.id,actor:document.elementFromPoint(actor.x+actor.width/2,actor.y+actor.height*.2)?.id}};
   await fetch('/_weather/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(report)});
  }
 };
 init().catch(error=>{source.textContent=error.message;console.error('WEATHER_BIND',error);});
})();
