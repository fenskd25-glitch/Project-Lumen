export async function recordFaceReview({app,parameters}){
 const base='http://127.0.0.1:58135',start=performance.now(),samples=[];
 const post=(url,body,type)=>fetch(base+url,{method:'POST',headers:{'Content-Type':type},body});
 window.heheFace.setReview({dialog:false,activity:'sofa-reading-v01'});
 const capture=()=>{const p=parameters();if(Number.isFinite(p.ParamGaze))samples.push({ms:performance.now()-start,...p,face:window.heheFace.state()});};
 app.renderer.on('postrender',capture);
 const chunks=[],stream=app.view.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:800000});
 recorder.ondataavailable=e=>chunks.push(e.data);
 const done=new Promise(resolve=>recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());post('/video',new Blob(chunks,{type:'video/webm'}),'video/webm').then(resolve);});
 recorder.start();await new Promise(r=>setTimeout(r,20500));recorder.stop();app.renderer.off('postrender',capture);window.heheFace.resume();await done;
 const glances=samples.filter(s=>s.face.gazeReason==='quiet-room-glance');
 const report={at:new Date().toISOString(),source:'Lively WebView2 actual renderer',isLively:!!window.chrome?.webview,durationMs:performance.now()-start,sampleCount:samples.length,glanceSamples:glances.length,glanceStartMs:glances[0]?.ms,glanceEndMs:glances.at(-1)?.ms,minGaze:Math.min(...samples.map(s=>s.ParamGaze)),finalGaze:samples.at(-1)?.ParamGaze,samples};
 await post('/report',JSON.stringify(report),'application/json');await post('/done','','text/plain');
}
