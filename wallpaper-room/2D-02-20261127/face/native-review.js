export async function recordFaceReview({app,parameters,parameterInfo}){
 const base='http://127.0.0.1:58135',started=performance.now(),samples=[],markers=[],snapshots={},clips=[],audioEvents=[];
 const upload=(url,body,type)=>fetch(base+url,{method:'POST',headers:{'Content-Type':type},body});
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const now=()=>performance.now()-started,face=window.heheFace,audio=window.heheSpeech.audio;
 const mark=label=>markers.push({label,ms:now(),parameters:parameters(),face:face.state()});
 const capture=()=>{const p=parameters();if(Number.isFinite(p.ParamGaze))samples.push({ms:now(),...p,face:face.state(),speech:window.heheSpeech.state()});};
 const shot=async name=>{snapshots[name]={ms:now(),parameters:parameters(),face:face.state()};const blob=await new Promise(resolve=>app.view.toBlob(resolve,'image/png'));await upload('/image/'+name,blob,'image/png');};
 app.renderer.on('postrender',capture);
 const chunks=[],stream=app.view.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:1000000});
 recorder.ondataavailable=e=>chunks.push(e.data);
 const videoDone=new Promise(resolve=>recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());upload('/video',new Blob(chunks,{type:'video/webm'}),'video/webm').then(resolve);});
 const videoStartMs=now();recorder.start();
 const onAudio=e=>clips.push(e.detail);window.addEventListener('hehe:speech-audio',onAudio);
 for(const type of ['playing','pause','ended','waiting','error'])audio.addEventListener(type,()=>audioEvents.push({type,ms:now(),audioTime:audio.currentTime,duration:audio.duration}));
 for(const expression of ['neutral','smile','thinking','wry']){
  face.setReview({expression,gaze:'viewer'});mark('expression-'+expression+'-start');await wait(1500);await shot(expression);await wait(500);
 }
 for(const gaze of ['viewer','book','room']){face.setReview({expression:'neutral',gaze});mark('gaze-'+gaze+'-start');await wait(1600);await shot(gaze);await wait(400);}
 // Context fixtures use the production controller; do not send a Host chat turn.
 face.setReview({dialog:false,activity:'sofa-reading-v01'});face.event({t:'turn-end'});mark('reading-start');await wait(1500);mark('reading-stable');
 face.setReview({dialog:true});face.open('actor');mark('dialogue-start');await wait(1500);mark('dialogue-stable');
 face.open('book');mark('book-click-start');await wait(1300);mark('book-click-stable');await wait(1700);mark('book-click-returned-to-viewer');
 face.setReview({dialog:false});mark('return-reading-start');await wait(1500);mark('return-reading-stable');
 face.setReview({dialog:true});face.event({t:'turn-start'});mark('turn-thinking');await wait(1600);mark('turn-thinking-stable');
 const text='我很开心能陪着你。窗外的雨还没有停，我们先读几页书，等一会儿再聊聊今天遇到的事情。';
 face.event({t:'assistant',text});mark('tts-request');await window.heheSpeech.enqueue(text);face.event({t:'turn-end'});mark('tts-finished');
 await wait(1900);await shot('after-speech');mark('restored-neutral');
 face.resume();recorder.stop();app.renderer.off('postrender',capture);window.removeEventListener('hehe:speech-audio',onAudio);await videoDone;
 const report={at:new Date().toISOString(),source:'Lively WebView2 actual renderer',isLively:!!window.chrome?.webview,videoStartMs,durationMs:now(),parameterInfo,snapshots,markers,samples,clips,audioEvents,scope:'Expression poses and existing event/state fixtures replayed locally; actual TTS, blink and other dynamics continue. No Host messages or extra LLM classification calls.'};
 await upload('/report',JSON.stringify(report),'application/json');await upload('/done','','text/plain');
}
