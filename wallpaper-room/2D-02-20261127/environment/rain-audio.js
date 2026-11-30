// Independent ambience channel. Never changes the QQ music Audio or its volume.
(()=>{
 const presets={none:{gain:0,hz:1800},light:{gain:.14,hz:2200},moderate:{gain:.28,hz:4200},heavy:{gain:.44,hz:6500},storm:{gain:.52,hz:7200}};
 const storageKey='hehe-rain-ambience-v1',saved=JSON.parse(localStorage.getItem(storageKey)||'null');
 let enabled=saved?.enabled??true,volume=saved?.volume??.55,category='none',context,buffer,gain,filter,analyser,source,loading,lastTarget=-1,sourceStarts=0,startTime=0,speaking=false,error='';
 const hit=document.getElementById('ambience-hit'),bubble=document.getElementById('ambience-bubble'),toggle=document.getElementById('ambience-enabled'),slider=document.getElementById('ambience-volume'),percent=document.getElementById('ambience-percent'),status=document.getElementById('ambience-status');
 const persist=()=>localStorage.setItem(storageKey,JSON.stringify({enabled,volume}));
 function render(){toggle.checked=enabled;slider.value=Math.round(volume*100);percent.value=Math.round(volume*100)+'%';status.textContent=error||(!enabled?'环境音已关闭':category==='none'?'当前无雨，保持安静':speaking?'禾禾说话中，雨声轻声陪伴':'随实时天气自动播放');}
 async function load(){
  if(loading)return loading;
  context=new AudioContext();gain=context.createGain();gain.gain.value=0;filter=context.createBiquadFilter();filter.type='lowpass';filter.Q.value=.5;analyser=context.createAnalyser();analyser.fftSize=2048;filter.connect(gain);gain.connect(analyser);analyser.connect(context.destination);
  loading=fetch('environment/audio/rain-loop.wav').then(r=>r.arrayBuffer()).then(bytes=>context.decodeAudioData(bytes)).then(value=>{buffer=value;});return loading;
 }
 async function start(){await load();await context.resume();if(source||!enabled||category==='none'||volume===0)return;source=context.createBufferSource();source.buffer=buffer;source.loop=true;source.connect(filter);source.start();sourceStarts++;startTime=context.currentTime;}
 function update(){
  const mapped=window.rainWeather?.snapshot().mapping;if(mapped)category=mapped.category==='unknown'?'none':mapped.category;
  const speech=window.heheSpeech?.audio;speaking=!!speech&&!speech.paused&&!speech.ended;
  const preset=presets[category]||presets.none,target=enabled?preset.gain*volume*(speaking?.32:1):0;
  if(target>0&&!source)void start().catch(e=>{error=e.message;render();});
  if(gain&&target!==lastTarget){gain.gain.setTargetAtTime(target,context.currentTime,target>lastTarget?.65:.85);filter.frequency.setTargetAtTime(preset.hz,context.currentTime,.8);lastTarget=target;}
  if(source&&target===0&&gain.gain.value<.0001){source.stop();source.disconnect();source=null;}
  render();
 }
 function setEnabled(value){enabled=!!value;persist();update();}
 function setVolume(value){volume=Math.max(0,Math.min(1,value));persist();update();}
 function close(){bubble.hidden=true;hit.setAttribute('aria-expanded','false');}
 hit.onclick=event=>{event.stopPropagation();bubble.hidden=!bubble.hidden;hit.setAttribute('aria-expanded',String(!bubble.hidden));if(context?.state==='suspended')void context.resume();};
 document.getElementById('ambience-close').onclick=close;toggle.onchange=()=>setEnabled(toggle.checked);slider.oninput=()=>setVolume(Number(slider.value)/100);
 document.addEventListener('click',event=>{if(!bubble.hidden&&!bubble.contains(event.target)&&!hit.contains(event.target))close();});addEventListener('keydown',event=>{if(event.key==='Escape')close();});
 render();PIXI.Ticker.shared.add(update);
 window.heheAmbience={setEnabled,setVolume,close,snapshot(){
  let rms=0;if(analyser){const pcm=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(pcm);rms=Math.sqrt(pcm.reduce((sum,v)=>sum+v*v,0)/pcm.length);}
  return {enabled,volume,category,context:context?.state||'not-started',playing:!!source,sourceStarts,position:source?(context.currentTime-startTime)%buffer.duration:0,loopSeconds:buffer?.duration||0,gain:gain?.gain.value||0,targetGain:enabled?(presets[category]?.gain||0)*volume*(speaking?.32:1):0,filterHz:filter?.frequency.value||0,rms,speaking,error};
 }};
 addEventListener('pagehide',()=>{source?.stop();void context?.close();});
})();
