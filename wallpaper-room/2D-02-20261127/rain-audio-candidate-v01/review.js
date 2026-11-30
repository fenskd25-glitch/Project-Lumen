// Imported only on explicit native preview review; no effect on formal sources.
export async function review(){
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),a=window.heheAmbience,p=window.rainAudioPreview,samples=[],marks=[],checks={},errors=[];let phase='initial',musicBefore;
 const post=value=>fetch('/_review/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
 const until=async(fn,title,timeout=18000)=>{const deadline=performance.now()+timeout;while(!fn()){if(performance.now()>deadline)throw Error(title+'超时');await wait(100);}};
 const music=()=>window.heheRadio.state();
 const control=async action=>{const r=await fetch('/radio/control',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})});if(!r.ok)throw Error('原收音机暂不可控制');};
 const mark=async name=>{phase=name;const value={name,at:performance.now(),ambience:a.snapshot(),music:music(),speech:window.heheSpeech.state(),rain:window.heheRain.getState()};marks.push(value);await post({kind:'mark',...value});};
 const timer=setInterval(()=>samples.push({ms:performance.now(),phase,ambience:a.snapshot(),music:{id:music().currentId,playing:music().playing,position:music().position,volume:music().volume},speechPlaying:!window.heheSpeech.audio.paused}),100);
 const before=a.snapshot();localStorage.setItem('hehe-rain-review-before',JSON.stringify({enabled:before.enabled,volume:before.volume}));
 async function restoreMusic(){if(!musicBefore)return;if(music().currentId!==musicBefore.currentId){await control('prev');await wait(1200);}await control(musicBefore.playing?'play':'pause');}
 try{
  await until(()=>window.rainWeather.snapshot().ready&&music().online,'候选及原音乐连接');
  checks.nativeLively=!!window.chrome?.webview;await mark('real-weather');
  a.setEnabled(true);a.setVolume(.55);p.weather(0);await wait(500);await mark('dry');checks.drySilent=!a.snapshot().playing&&a.snapshot().rms===0;
  p.weather(61);await wait(3500);await mark('light');const light=a.snapshot();
  p.weather(63);await wait(350);await mark('transition');await wait(2800);await mark('moderate');const moderate=a.snapshot();
  p.weather(65);await wait(3200);await mark('heavy');const heavy=a.snapshot();
  checks.rainLevels=light.gain<moderate.gain&&moderate.gain<heavy.gain&&light.rms>0&&moderate.rms>0&&heavy.rms>0;
  checks.sameSourceAcrossWeather=light.sourceStarts===moderate.sourceStarts&&moderate.sourceStarts===heavy.sourceStarts;
  musicBefore=music();await control('play');await until(()=>music().playing&&music().readyState>=3,'已有 QQ 音频播放');
  document.getElementById('radio-hit').click();document.getElementById('ambience-hit').click();await wait(1800);await mark('qq-and-rain');const both=a.snapshot(),volumeBefore=music().volume;
  checks.simultaneous=music().playing&&both.rms>0;
  a.setVolume(.35);await wait(900);checks.independentVolume=music().volume===volumeBefore;a.setVolume(.55);a.close();await wait(300);checks.closeKeepsRain=a.snapshot().enabled&&a.snapshot().playing;
  await control('pause');await wait(1000);await mark('music-paused');checks.pauseKeepsRain=!music().playing&&a.snapshot().sourceStarts===both.sourceStarts&&a.snapshot().rms>0;
  await control('resume');await wait(1000);await control('next');await until(()=>music().currentId!==musicBefore.currentId&&music().playing&&music().readyState>=3,'原音乐下一首');await mark('music-next');checks.nextKeepsRain=a.snapshot().sourceStarts===both.sourceStarts&&a.snapshot().rms>0;
  // Reuse a previously generated, approved TTS sample; no new TTS/model request.
  const speech=window.heheSpeech.audio;speech.src='/review-speech.wav';await speech.play();await wait(2200);await mark('voice-and-rain');const duck=a.snapshot();checks.voiceDucking=duck.speaking&&duck.gain<heavy.gain*.55;
  await until(()=>speech.ended,'已有 TTS 样本结束');speech.removeAttribute('src');speech.load();await wait(3000);await mark('voice-finished');checks.voiceRecovery=!a.snapshot().speaking&&a.snapshot().gain>duck.gain;
  await restoreMusic();await wait(400);window.heheRadio.close();
  // Observe a natural wrap of the actual source, without seeking or restarting.
  await until(()=>samples.some((s,i)=>i>0&&s.ambience.sourceStarts===samples[i-1].ambience.sourceStarts&&s.ambience.playing&&samples[i-1].ambience.playing&&s.ambience.position<samples[i-1].ambience.position-1),'雨声实际循环',45000);
  checks.loopWithoutRestart=true;await mark('loop-crossed');
  p.weather(0);await wait(800);await mark('rain-fading');const fading=a.snapshot();await wait(6800);await mark('rain-stopped');checks.smoothStop=fading.gain>0&&fading.gain<heavy.gain&&!a.snapshot().playing;
  p.weather(63);await wait(1600);document.getElementById('ambience-hit').click();document.getElementById('ambience-enabled').click();await wait(900);p.weather(65);await wait(6800);await mark('manual-off-weather-refresh');checks.manualOffSurvivesWeather=!a.snapshot().enabled&&!a.snapshot().playing;
  document.getElementById('ambience-close').click();checks.closedBubbleRetainsOff=!a.snapshot().enabled;
  await restoreMusic();p.weather(null);
 }catch(error){errors.push(error.message);window.heheSpeech.audio.pause();await restoreMusic();}
 finally{clearInterval(timer);}
 await post({kind:'review-complete',at:new Date().toISOString(),checks,errors,marks,samples});
}
