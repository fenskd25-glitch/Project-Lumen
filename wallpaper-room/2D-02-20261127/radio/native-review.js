// One bounded integration review. Imported only by a review runner, never on idle.
export async function runRadioReview({source,queue:savedQueue,capture=async()=>{}}){
 const api=window.heheMusicEngine,wait=ms=>new Promise(r=>setTimeout(r,ms));
 const until=async(fn,label,timeout=25000)=>{const start=performance.now();while(!fn()){if(performance.now()-start>timeout)throw Error(label+'超时');await wait(100);}};
 const samples=[],marks=[],checks={},errors=[];let phase='loading';
 const sample=()=>{const s=api.snapshot();samples.push({ms:Math.round(performance.now()),phase,id:s.currentId,time:s.position,playing:s.playing,ready:s.readyState,lyricIndex:s.lyricIndex,lyricCount:s.lyricCount,lyricLineTime:s.lyricLine?.t,lyricLineEnd:s.lyricLine?.end,...api.signal(),parameters:window.heheLive2D?.parameters?.()});};
 const timer=setInterval(sample,100),mark=async name=>{phase=name;marks.push({name,state:api.snapshot()});await capture(name);};
 const hit=document.getElementById('radio-hit'),bubble=document.getElementById('radio-bubble'),play=document.getElementById('radio-play');
 const clickAt=(x,y)=>{const el=document.elementFromPoint(x,y);el?.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:x,clientY:y}));return el?.id;};
 const point=(x,y)=>{const scene=document.getElementById('scene').getBoundingClientRect();return [scene.x+x*scene.width/1672,scene.y+y*scene.height/941];};
 const oldVolume=api.audio.volume;
 try{
  await until(()=>api.snapshot().prefsReady&&window.heheLive2D?.ready,'原插件/Live2D加载');await wait(800);
  checks.source=source;checks.realLively=!!window.chrome?.webview;
  checks.radioHit=clickAt(...point(493,316))==='radio-hit';
  checks.opensRadioOnly=!bubble.hidden&&document.getElementById('bubble').hidden;
  checks.backgroundNotRadio=clickAt(...point(1250,830))!=='radio-hit'&&bubble.hidden;
  checks.furnitureNotRadio=clickAt(...point(390,370))!=='radio-hit'&&bubble.hidden;
  checks.transparentCornerNotRadio=clickAt(...point(451,290))!=='radio-hit'&&bubble.hidden;
  hit.click();await wait(250);
  const terms=['稻香 周杰伦','青花瓷 Demo'];const queue=savedQueue||[];
  if(!savedQueue)for(const term of terms){const v=await fetch('/dsh-music/qq/search?w='+encodeURIComponent(term)).then(r=>r.json());const song=v.results?.find(s=>String(s.songmid||s.id)===(queue.length?'002SYLBY0IYu4L':'003joRpF3wA7e8'));if(!song)throw Error(v.error||'QQ测试曲目未找到');queue.push(song);}
  api.audio.volume=.18;api.selectQQ(queue[0],queue,'QQ 音乐');
  await until(()=>api.audio.readyState>=3&&!api.audio.paused&&api.audio.currentTime>.7,'QQ真实音频播放');
  await until(()=>api.snapshot().lyricCount>0,'QQ歌词');await wait(3000);await mark('playing-a');
  checks.actualAudioA=api.audio.readyState>=3&&api.audio.currentTime>2;
  play.click();await wait(500);const pausedTime=api.audio.currentTime;await wait(1200);
  checks.pause=api.audio.paused&&Math.abs(api.audio.currentTime-pausedTime)<.05;await mark('paused');
  play.click();await until(()=>!api.audio.paused&&api.audio.currentTime>pausedTime+1,'继续播放');await mark('resumed');checks.resume=true;
  const beforeClose=api.audio.currentTime;window.heheRadio.close();await wait(1600);
  checks.closeKeepsPlaying=!api.audio.paused&&api.audio.currentTime>beforeClose+1;
  hit.click();await wait(650);checks.reopenMatches=window.heheRadio.state().currentId===api.snapshot().currentId&&window.heheRadio.state().playing;await mark('reopened');
  const first=api.snapshot().currentId;document.getElementById('radio-next').click();
  await until(()=>api.snapshot().currentId!==first&&api.audio.readyState>=3&&api.audio.currentTime>.8&&!api.audio.paused,'原插件下一首');
  await until(()=>api.snapshot().lyricCount>0,'第二首歌词');await wait(6000);await mark('playing-b');
  checks.next=api.snapshot().currentId==='qq:002SYLBY0IYu4L';checks.titleChanged=document.getElementById('radio-title').textContent===api.snapshot().title;
  await until(()=>document.getElementById('radio-lyric').textContent===api.snapshot().lyric&&!!api.snapshot().lyric,'歌词显示同步',3000);checks.lyricMatches=true;
  if(window.chrome?.webview){
   const ttsStart=api.audio.currentTime;phase='music-with-tts';
   await window.heheSpeech.enqueue('我陪你听一会儿音乐。');await wait(600);
   checks.ttsCoexists=window.heheSpeech.state().phase==='idle'&&api.audio.currentTime>ttsStart&&!api.audio.paused;
   checks.realMouthDuringTTS=samples.some(s=>s.phase==='music-with-tts'&&s.parameters?.ParamMouthOpenY>.15);
  }else checks.ttsCoexists='待正式 Lively 地址实测；不改变原语音服务的来源限制。';
  checks.live2dContinues=['ParamBreath','ParamAngleZ','ParamHairL','ParamHairR'].every(id=>new Set(samples.map(s=>s.parameters?.[id]).filter(Number.isFinite)).size>2);
  await mark('combined');
  window.heheRadio.control('pause');await wait(600);await mark('final-paused');
  checks.realSignalA=samples.some(s=>s.id==='qq:003joRpF3wA7e8'&&s.rms>.001);
  checks.realSignalB=samples.some(s=>s.id==='qq:002SYLBY0IYu4L'&&s.rms>.001);
  checks.lyricCursorMoves=new Set(samples.filter(s=>s.lyricCount>0&&s.id==='qq:002SYLBY0IYu4L').map(s=>s.lyricIndex)).size>1;
  checks.blinkContinues=samples.some(s=>s.parameters?.ParamEyeLOpen<.2);
 }catch(error){errors.push(error.message);api.control('pause');}
 finally{clearInterval(timer);api.audio.volume=oldVolume;}
 return {at:new Date().toISOString(),source,checks,errors,marks,samples};
}
