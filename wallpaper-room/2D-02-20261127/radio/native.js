// Only Lively owns this engine. Browser previews are remote controls, not players.
export async function startMusicEngine(){
 const script=src=>new Promise((resolve,reject)=>{const el=document.createElement('script');el.src=src;el.onload=resolve;el.onerror=reject;document.head.appendChild(el);});
 const post=value=>fetch('/radio/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
 try{
  await script('/radio/react.js');await script('/radio/react-dom.js');
  let plugin;const prior=window.__ModuleLoader__;
  window.__ModuleLoader__={load:({factory})=>{plugin=factory(name=>name==='react'?window.React:window.ReactDOM);}};
  await script('/radio/dsh-music-player.js');window.__ModuleLoader__=prior;
  const disposers=[];
  // Reuse the original engine effects; replace only the full-size DSH widgets.
  const slots={inject:()=>()=>{},register:()=>()=>{}};
  plugin.apply({get:name=>name==='slots'?slots:undefined,effect:fn=>{const off=fn();if(typeof off==='function')disposers.push(off);}});
  const api=plugin.wallpaper;window.heheMusicEngine=api;
  const publish=()=>{const state=api.snapshot();window.dispatchEvent(new CustomEvent('hehe:music-state',{detail:{online:true,...state}}));return post(state).catch(()=>{});};
  let previous='';
  disposers.push(api.subscribe(()=>{const s=api.snapshot(),key=JSON.stringify([s.currentId,s.playing,s.lyric,s.lyricIndex,s.error,s.duration]);if(key!==previous){previous=key;void publish();}}));
  const events=new EventSource('/radio/engine-events');
  events.onmessage=e=>{api.control(JSON.parse(e.data).action);void publish();};
  setInterval(publish,500);void publish();
  window.addEventListener('pagehide',()=>{events.close();for(const off of disposers.reverse())off();});
  return api;
 }catch(error){console.error('收音机引擎接入失败',error);void post({error:'音乐插件连接失败：'+error.message});}
}
if(window.chrome?.webview)void startMusicEngine();
