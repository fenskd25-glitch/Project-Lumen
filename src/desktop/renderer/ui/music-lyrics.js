// An optional view of the shared Audio clock; never starts or controls audio.
export function createLyricsView(doc=document){
  const el=doc.createElement('div');
  el.setAttribute('aria-label','歌曲歌词');
  el.style.cssText='position:fixed;left:50%;bottom:72px;transform:translateX(-50%);width:max-content;max-width:80vw;text-align:center;white-space:pre-wrap;overflow-wrap:anywhere;pointer-events:none;z-index:2147483000;color:#fff;font:600 clamp(20px,2vw,32px)/1.5 "Microsoft YaHei",sans-serif;text-shadow:0 2px 4px #000,0 0 8px #000;padding:8px 18px;border-radius:12px;background:rgba(12,20,30,.35)';
  el.hidden=true;doc.body.append(el);
  return {show(text,next){el.textContent=text+(next?'\n'+next:'');el.hidden=!text;},hide(){el.hidden=true;},dispose(){el.remove();}};
}

export function attachMusicLyrics(audio,{fetchImpl=globalThis.fetch,createView=createLyricsView}={}){
  const source=audio.getAttribute('src')||'';
  const controller=new AbortController();let disposed=false,view=null,cues=[];
  function update(){
    if(disposed||audio.ended||audio.getAttribute('src')!==source){view?.hide();return;}
    let index=-1;for(let i=0;i<cues.length&&cues[i].time<=audio.currentTime;i++)index=i;
    if(index<0||!cues[index].text){view?.hide();return;}
    view??=createView();view.show(cues[index].text,cues[index+1]?.text||'');
  }
  const events=['timeupdate','seeking','seeked','playing'];
  const dispose=()=>{if(disposed)return;disposed=true;clearTimeout(timer);controller.abort();for(const event of events)audio.removeEventListener(event,update);for(const event of ['ended','error','emptied'])audio.removeEventListener(event,dispose);view?.dispose();};
  const timer=setTimeout(()=>controller.abort(),8000);
  for(const event of events)audio.addEventListener(event,update);
  for(const event of ['ended','error','emptied'])audio.addEventListener(event,dispose);
  const ready=(async()=>{
    try{
      if(!/^\/dsh-pet\/sing-song\/stream\/[a-f0-9-]{36}\?token=[a-f0-9]{36}$/.test(source))return;
      const response=await fetchImpl(source.replace('/stream/','/lyrics/'),{credentials:'same-origin',signal:controller.signal});
      if(!response.ok)return;
      const value=await response.json();
      if(disposed||value.status!=='synced'||!Array.isArray(value.cues))return;
      cues=value.cues.filter(cue=>Number.isFinite(cue.time)&&cue.time>=0&&typeof cue.text==='string').slice(0,5000).sort((a,b)=>a.time-b.time);
      update();
    }catch{}finally{clearTimeout(timer);}
  })();
  return {dispose,ready};
}
