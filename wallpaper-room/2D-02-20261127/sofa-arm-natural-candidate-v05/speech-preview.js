// One Audio plays the existing TTS result. The mouth follows its PCM and clock.
(()=>{
 const audio=new Audio();audio.preload='auto';
 let queue=Promise.resolve(),envelope=null,step=.01,reference=1,phase='idle',mouth=0,lastTime=performance.now(),currentText='',lastError=null;
 const request=async(path,body)=>{const r=await fetch('http://127.0.0.1:58134'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const v=await r.json();if(!r.ok)throw Error(v.error||'语音播放未完成');return v;};
 async function analyse(bytes){
  const context=new OfflineAudioContext(1,1,44100);
  const buffer=await context.decodeAudioData(bytes.slice(0));
  const hop=Math.round(buffer.sampleRate*step),windowSize=Math.round(buffer.sampleRate*.025),data=[];
  for(let start=0;start<buffer.length;start+=hop){
   let sum=0,count=0;
   for(let channel=0;channel<buffer.numberOfChannels;channel++){
    const pcm=buffer.getChannelData(channel),end=Math.min(start+windowSize,pcm.length);
    for(let i=start;i<end;i++){sum+=pcm[i]*pcm[i];count++;}
   }
   data.push(Math.sqrt(sum/count));
  }
  const sorted=[...data].sort((a,b)=>a-b);
  return {values:data,reference:Math.max(.01,sorted[Math.floor(sorted.length*.95)]||.01),duration:buffer.duration};
 }
 function level(){
  if(phase!=='playing'||audio.paused||audio.ended||!envelope)return 0;
  const position=audio.currentTime/step,i=Math.floor(position),t=position-i;
  const rms=(envelope[i]||0)*(1-t)+(envelope[i+1]||0)*t;
  const floor=Math.max(.0025,reference*.035);
  return rms<=floor?0:Math.min(1,Math.sqrt((rms-floor)/(reference-floor))*.95);
 }
 function sample(now=performance.now()){
  const target=level(),dt=Math.min(.1,Math.max(0,(now-lastTime)/1000));lastTime=now;
  mouth+=(target-mouth)*(1-Math.exp(-dt/(target>mouth?.035:.055)));
  if(target===0&&mouth<.012)mouth=0;
  return Math.max(0,Math.min(1,mouth));
 }
 async function play(text){
  currentText=text;lastError=null;phase='preparing';let leaseId,url;
  try{
   const result=await request('/speech',{text});leaseId=result.leaseId;
   const bytes=Uint8Array.from(atob(result.audioBase64),c=>c.charCodeAt(0));
   window.dispatchEvent(new CustomEvent('hehe:speech-audio',{detail:{text,mimeType:result.mimeType||'audio/wav',audioBase64:result.audioBase64}}));
   const analysis=await analyse(bytes.buffer);envelope=analysis.values;reference=analysis.reference;
   url=URL.createObjectURL(new Blob([bytes],{type:result.mimeType||'audio/wav'}));audio.src=url;
   await new Promise((resolve,reject)=>{
    audio.onplaying=()=>{phase='playing';};
    audio.onpause=()=>{if(!audio.ended)phase='paused';};
    audio.onwaiting=()=>{phase='waiting';};
    audio.onended=()=>{phase='ended';resolve();};
    audio.onerror=()=>reject(Error('语音音频无法播放。'));
    audio.play().catch(reject);
   });
  }catch(error){lastError=error.message;phase='failed';console.error('HEHE_SPEECH',error);}
  finally{
   audio.pause();audio.removeAttribute('src');audio.load();envelope=null;
   if(url)URL.revokeObjectURL(url);
   if(leaseId)await request('/speech/release',{leaseId});
   if(phase!=='failed')phase='idle';
   window.dispatchEvent(new CustomEvent('hehe:speech-finished',{detail:{text,error:lastError}}));
  }
 }
 function enqueue(text,{preview=false}={}){
  // Browser previews do not speak over the actual wallpaper.
  if(!preview&&!window.chrome?.webview)return Promise.resolve({skipped:'preview'});
  const clean=String(text||'').replace(/```[\s\S]*?```/g,'，代码部分请看文字。').replace(/!\[[^\]]*\]\([^)]*\)/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/https?:\/\/\S+/g,'').replace(/[*#`>|]/g,'').trim();
  if(!clean)return queue;
  queue=queue.then(()=>play(Array.from(clean).slice(0,600).join('')));
  return queue;
 }
 async function playCached(){
 const analysis=await analyse(await fetch('/review-speech.wav').then(r=>r.arrayBuffer()));envelope=analysis.values;reference=analysis.reference;audio.src='/review-speech.wav';
 audio.onplaying=()=>{phase='playing';};audio.onpause=()=>{phase=audio.ended?'idle':'paused';};audio.onended=()=>{phase='idle';envelope=null;};await audio.play();
}
window.heheSpeech={enqueue:()=>Promise.resolve({skipped:'independent-preview-mirror'}),playCached,sample,audio,state:()=>({phase,mouth,target:level(),audioTime:audio.currentTime,duration:Number.isFinite(audio.duration)?audio.duration:0,paused:audio.paused,text:currentText,error:lastError})};
})();
