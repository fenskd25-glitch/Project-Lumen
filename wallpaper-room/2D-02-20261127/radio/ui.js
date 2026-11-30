(()=>{
 const hit=document.getElementById('radio-hit'),bubble=document.getElementById('radio-bubble');
 const title=document.getElementById('radio-title'),artist=document.getElementById('radio-artist'),lyric=document.getElementById('radio-lyric');
 const play=document.getElementById('radio-play'),next=document.getElementById('radio-next'),status=document.getElementById('radio-status');
 let state={online:false};
 const position=()=>{const r=hit.getBoundingClientRect();bubble.style.left=Math.max(10,Math.min(innerWidth-bubble.offsetWidth-10,r.left-45))+'px';bubble.style.top=Math.max(10,Math.min(innerHeight-bubble.offsetHeight-10,r.bottom+12))+'px';};
 const render=value=>{state=value;title.textContent=state.title||'收音机';artist.textContent=(state.artists||[]).join(' / ')||'QQ 音乐';play.textContent=state.playing?'Ⅱ':'▶';play.setAttribute('aria-label',state.playing?'暂停':'播放');next.disabled=play.disabled=!state.online;lyric.textContent=state.lyric||(state.lyricCount?'♪':'暂无歌词');status.textContent=state.error||(!state.online?'正在连接壁纸音乐…':'');status.hidden=!status.textContent;if(!bubble.hidden)position();};
 const close=()=>{bubble.hidden=true;hit.setAttribute('aria-expanded','false');};
 hit.addEventListener('click',event=>{event.stopPropagation();if(!bubble.hidden){close();return;}const chat=document.getElementById('bubble');if(!chat.hidden)document.getElementById('close-bubble').click();bubble.hidden=false;hit.setAttribute('aria-expanded','true');position();});
 document.getElementById('radio-close').onclick=close;
 document.addEventListener('click',event=>{if(!bubble.hidden&&!bubble.contains(event.target)&&!hit.contains(event.target))close();});
 addEventListener('keydown',e=>{if(e.key==='Escape')close();});addEventListener('resize',position);
 async function control(action){
  try{status.hidden=true;if(window.heheMusicEngine){window.heheMusicEngine.control(action);render({online:true,...window.heheMusicEngine.snapshot()});}
   else {const r=await fetch('/radio/control',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})});const v=await r.json();if(!r.ok)throw Error(v.error);}}
  catch(error){status.textContent=error.message;status.hidden=false;}
 }
 play.onclick=()=>control(state.playing?'pause':'play');next.onclick=()=>control('next');
 const events=new EventSource('/radio/events');events.onmessage=e=>render(JSON.parse(e.data));
 window.addEventListener('hehe:music-state',event=>render(event.detail));
 fetch('/radio/state').then(r=>r.json()).then(render).catch(()=>render({online:false}));
 window.heheRadio={state:()=>structuredClone(state),close,control};
})();
