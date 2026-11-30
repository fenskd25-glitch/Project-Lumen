// Candidate extension: original P1, mapping, rain renderer and foreground mask are unchanged.
(()=>{
 const outside=document.getElementById('outdoor-window'),glass=document.getElementById('glass-residue'),oc=outside.getContext('2d'),gc=glass.getContext('2d');
 const day=new Image();day.src='candidate-assets/outdoor-day-source.png';
 const key='hehe-weather-glass-v1',holdSeconds=90,dryingSeconds=600;
 let mask,ready=false,cloud=0,cloudTarget=0,wet=0,dryAge=0,lastTime=performance.now(),clock=0,previousCode=null,wasLiquid=false,live=true,saveAt=0,daylight=0,dayTarget=0;
 let snowLevel=0,hailLevel=0,fog=0,frost=0,snowCurrent=0,hailCurrent=0,fogCurrent=0,frostCurrent=0,packet=null;
 const flakes=Array.from({length:140},()=>({x:Math.random()*520,y:Math.random()*302,r:.6+Math.random()*1.2,speed:8+Math.random()*22,p:Math.random()*6.28}));
 const hail=Array.from({length:90},()=>({x:Math.random()*520,y:Math.random()*302,r:.65+Math.random()*.9,speed:150+Math.random()*150,p:Math.random()*6.28}));
 const beads=Array.from({length:48},(_,i)=>({x:30+(i*73)%460,y:24+(i*53)%245,length:20+(i%5)*8,r:1.1+(i%4)*.35}));
 function restoreWet(){const s=JSON.parse(localStorage.getItem(key)||'null');if(!s){wet=0;dryAge=0;return;}const elapsed=Math.max(0,(Date.now()-s.savedAt)/1000);wet=Math.max(0,s.wet-Math.max(0,elapsed-Math.max(0,holdSeconds-s.dryAge))/dryingSeconds);dryAge=s.dryAge+elapsed;}
 restoreWet();
 const persist=()=>{if(live)localStorage.setItem(key,JSON.stringify({wet,dryAge,savedAt:Date.now()}));};
 function configure(weather){
  packet=weather;live=weather.status!=='sample'&&weather.status!=='integration-sample';const code=weather.code;
  const snow=[71,73,75,77,85,86].includes(code),ice=[96,99].includes(code),rain=HeheWeatherMapping.mapWeather(weather).rendererPresetValue>0;
  wasLiquid=rain||ice;snowLevel=snow?(code===71||code===77?30:code===73||code===85?70:125):0;hailLevel=ice?(code===96?35:80):0;
  fog=code===45?.32:code===48?.4:0;frost=[48,56,57,66,67].includes(code)?.12:0;
  cloudTarget=code===0?0:code===1?.15:code===2?.4:code===3?.75:code>=45?.86:.3;dayTarget=weather.is_day?1:0;
  if(previousCode===null){cloud=cloudTarget;daylight=dayTarget;}previousCode=code;
 }
 function applyMask(ctx,canvas){ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='source-over';}
 function draw(dt){
  const weather=window.rainWeather?.snapshot().weather;if(weather)configure(weather);
  cloud+=(cloudTarget-cloud)*(1-Math.exp(-dt/18));daylight+=(dayTarget-daylight)*(1-Math.exp(-dt/25));
  const gradual=1-Math.exp(-dt/2);snowCurrent+=(snowLevel-snowCurrent)*gradual;hailCurrent+=(hailLevel-hailCurrent)*gradual;fogCurrent+=(fog-fogCurrent)*gradual;frostCurrent+=(frost-frostCurrent)*gradual;
  if(wasLiquid){const strength=Math.min(1,Math.log1p(window.rainWeather.snapshot().mapping.rendererPresetValue||0)/Math.log(31)),cap=.35+.65*strength;if(wet<cap)wet=Math.min(cap,wet+dt*(.4+.6*strength)/12);dryAge=0;}else{dryAge+=dt;if(dryAge>holdSeconds)wet=Math.max(0,wet-dt/dryingSeconds);}
  if(performance.now()-saveAt>5000){saveAt=performance.now();persist();}
  for(const canvas of [outside,glass]){const base=document.getElementById('rain-window');if(canvas.width!==base.width||canvas.height!==base.height){canvas.width=base.width;canvas.height=base.height;}}
  const ratio=outside.width/520;oc.clearRect(0,0,outside.width,outside.height);gc.clearRect(0,0,glass.width,glass.height);
  oc.save();oc.scale(ratio,ratio);
  if(day.complete&&day.naturalWidth&&daylight>.001){oc.globalAlpha=daylight;oc.drawImage(day,680/1672*day.naturalWidth,0,520/1672*day.naturalWidth,302/941*day.naturalHeight,0,0,520,302);oc.globalAlpha=1;}
  oc.fillStyle=daylight>.5?`rgba(104,121,138,${cloud*.32})`:`rgba(42,55,80,${cloud*.32})`;oc.fillRect(0,0,520,302);
  for(let i=0;i<3;i++){const x=80+i*170+Math.sin(clock*.013+i)*35,y=45+i*15,g=oc.createRadialGradient(x,y,10,x,y,140);g.addColorStop(0,`rgba(99,116,141,${cloud*.1})`);g.addColorStop(1,'rgba(99,116,141,0)');oc.fillStyle=g;oc.fillRect(0,0,520,302);}
  if(fogCurrent>.001){oc.fillStyle=`rgba(184,194,205,${fogCurrent})`;oc.fillRect(0,0,520,302);}
  if(frostCurrent>.001){const f=oc.createRadialGradient(260,151,65,260,151,300);f.addColorStop(0,'rgba(201,224,235,0)');f.addColorStop(1,`rgba(201,224,235,${frostCurrent})`);oc.fillStyle=f;oc.fillRect(0,0,520,302);}
  oc.fillStyle='#e4edf8';
  for(let i=0;i<Math.round(snowCurrent);i++){const s=flakes[i];s.y+=s.speed*dt;s.x+=Math.sin(clock*.6+s.p)*5*dt;if(s.y>306){s.y=-4;s.x=Math.random()*520;}oc.globalAlpha=.22+.42*(s.r/1.8);oc.beginPath();oc.ellipse(s.x,s.y,s.r,s.r*.85,0,0,Math.PI*2);oc.fill();}
  for(let i=0;i<Math.round(hailCurrent);i++){const h=hail[i];h.y+=h.speed*dt;h.x+=13*dt;if(h.y>282){h.y=-4;h.x=Math.random()*520;}oc.globalAlpha=.7;oc.fillStyle='#dce7f1';oc.beginPath();oc.arc(h.x,h.y,h.r,0,Math.PI*2);oc.fill();oc.strokeStyle='#c4d7ec';oc.lineWidth=.6;oc.beginPath();oc.moveTo(h.x-.5,h.y-3);oc.lineTo(h.x,h.y);oc.stroke();}
  oc.restore();applyMask(oc,outside);
  if(wet>.001){gc.save();gc.scale(ratio,ratio);for(const b of beads.slice(0,Math.round(48*Math.sqrt(wet)))){b.y+=(.3+wet)*dt;if(b.y>280)b.y=20;gc.strokeStyle=`rgba(3,9,20,${wet*.18})`;gc.lineWidth=1.3;gc.beginPath();gc.moveTo(b.x+.5,b.y-b.length);gc.quadraticCurveTo(b.x+1.2,b.y-5,b.x+.5,b.y);gc.stroke();gc.strokeStyle=`rgba(186,210,232,${wet*.32})`;gc.lineWidth=.8;gc.beginPath();gc.moveTo(b.x-.3,b.y-b.length);gc.quadraticCurveTo(b.x+.6,b.y-5,b.x,b.y);gc.stroke();gc.strokeStyle=`rgba(213,231,245,${wet*.42})`;gc.beginPath();gc.ellipse(b.x,b.y,b.r,b.r*1.7,0,.2,Math.PI*1.8);gc.stroke();}gc.restore();applyMask(gc,glass);}
 }
 async function init(){while(!window.heheRain?.getState().ready)await new Promise(r=>setTimeout(r,80));mask=new Image();mask.src=window.heheRain.captureMask();await mask.decode();ready=true;PIXI.Ticker.shared.add(()=>{const now=performance.now(),dt=Math.min(.08,(now-lastTime)/1000);lastTime=now;clock+=dt;draw(dt);});}
 window.heheEnvironment={restoreLiveWetness:restoreWet,snapshot:()=>({ready,code:packet?.code,sourceStatus:packet?.status,cloud,cloudTarget,daylight,snowCount:Math.round(snowCurrent),hailCount:Math.round(hailCurrent),fog:fogCurrent,frost:frostCurrent,wetness:wet,dryAgeSeconds:dryAge,holdSeconds,dryingSeconds,activeRain:window.heheRain?.getState().currentMmPerHour||0,nightImage:document.getElementById('room-hd').naturalWidth,actorCanvas:document.querySelector('#actor canvas')?.width}),previewAge(seconds){if(live)return;dryAge=seconds;wet=seconds<=holdSeconds?1:Math.max(0,1-(seconds-holdSeconds)/dryingSeconds);}};
 addEventListener('pagehide',persist);init().catch(error=>console.error('WEATHER_ENVIRONMENT',error));
})();
