// Reuses scene.js /state updates, the accepted v02 mapping and the existing rain mask.
(()=>{
 const canvas=document.getElementById('weather-window'),ctx=canvas.getContext('2d');
 let key='',lastPacket=null,mapping=null,mask=null,shade=0,targetShade=0,lastTime=performance.now(),ready=false;
 window.heheRain.setRainfall(0,{immediate:true});
 function apply(weather){
  if(!weather)return;
  const nextKey=JSON.stringify([weather.status,weather.code,weather.is_day,weather.fetched_at]);if(nextKey===key)return;key=nextKey;
  mapping=HeheWeatherMapping.mapWeather(weather);lastPacket=weather;
  if(mapping.rendererPresetValue!==null)window.heheRain.setRainfall(mapping.rendererPresetValue);
  targetShade=mapping.environmentShade;
 }
 async function init(){
  while(!window.heheRain.getState().ready)await new Promise(r=>setTimeout(r,80));
  mask=new Image();mask.src=window.heheRain.captureMask();await mask.decode();ready=true;
  PIXI.Ticker.shared.add(()=>{
   apply(window.heheScene?.getState()?.weather);
   const now=performance.now(),dt=Math.min(.08,(now-lastTime)/1000);lastTime=now;shade+=(targetShade-shade)*(1-Math.exp(-dt/.8));
   const rain=document.getElementById('rain-window');if(canvas.width!==rain.width||canvas.height!==rain.height){canvas.width=rain.width;canvas.height=rain.height;}
   ctx.clearRect(0,0,canvas.width,canvas.height);if(shade<.0001)return;
   ctx.fillStyle=`rgba(13,20,39,${shade})`;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='source-over';
  });
 }
 window.rainWeather={snapshot:()=>({ready,weather:lastPacket,mapping,rain:window.heheRain.getState(),environmentShade:shade,pointerEvents:getComputedStyle(canvas).pointerEvents})};
 init().catch(error=>console.error('WEATHER_BIND',error));
})();
