// Temporary native inspection, never enabled in the normal wallpaper path.
export async function recordSpeechReview({app,parameters,parameterInfo}){
 const base='http://127.0.0.1:58134',plan=await fetch(base+'/review-plan').then(r=>r.json());
 if(!plan)return;
 const started=performance.now(),samples=[],events=[],clips=[],snapshots={},uploads=[];
 const upload=(name,body,type)=>fetch(base+'/review/'+name,{method:'POST',headers:{'Content-Type':type},body});
 const relative=()=>performance.now()-started;
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const audio=window.heheSpeech.audio;
 window.addEventListener('hehe:speech-audio',e=>clips.push(e.detail));
 function snapshot(name){snapshots[name]=parameters();uploads.push(new Promise(resolve=>app.view.toBlob(resolve,'image/png')).then(blob=>upload(name+'.png',blob,'image/png')));}
 const capture=()=>{
  const p=parameters(),s=window.heheSpeech.state();
  if(!Number.isFinite(p.ParamMouthOpenY))return;
  samples.push({ms:relative(),...p,...s});
  if(!snapshots.idle&&s.phase==='idle'&&p.ParamMouthOpenY===0)snapshot('idle');
  if(!snapshots.open&&s.phase==='playing'&&p.ParamMouthOpenY>.75)snapshot('open');
 };
 app.renderer.on('postrender',capture);
 for(const name of ['playing','pause','waiting','ended','error'])audio.addEventListener(name,()=>events.push({type:name,ms:relative(),audioTime:audio.currentTime,duration:audio.duration,text:window.heheSpeech.state().text}));
 const stream=app.view.captureStream(30),chunks=[],mime='video/webm;codecs=vp9';
 const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1200000});
 recorder.ondataavailable=e=>chunks.push(e.data);
 const videoDone=new Promise(resolve=>recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());upload('model.webm',new Blob(chunks,{type:mime}),mime).then(resolve);});
 let videoStartMs=null;
 audio.addEventListener('playing',()=>{if(videoStartMs===null){videoStartMs=relative();recorder.start();}},{once:true});
 let pausedOnce=false;
 const pauseTimer=setInterval(()=>{
  if(!pausedOnce&&!audio.paused&&audio.currentTime>.9){pausedOnce=true;audio.pause();setTimeout(()=>void audio.play(),650);}
 },30);
 await wait(900);
 const tasks=plan.texts.map(text=>window.heheSpeech.enqueue(text));
 await Promise.all(tasks);
 clearInterval(pauseTimer);
 await wait(1200);
 if(recorder.state==='recording')recorder.stop();
 app.renderer.off('postrender',capture);
 if(videoStartMs!==null)await videoDone;
 await Promise.all(uploads);
 const report={at:new Date().toISOString(),source:'Lively WebView2 actual renderer',isLively:!!window.chrome?.webview,planId:plan.id,durationMs:relative(),videoStartMs,parameterInfo,snapshots,events,samples,clips};
 await upload('report.json',JSON.stringify(report),'application/json');
}
