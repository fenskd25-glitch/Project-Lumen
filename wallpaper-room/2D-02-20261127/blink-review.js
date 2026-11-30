// Explicit inspection mode only. Records the actual renderer; does not drive a pose.
export function recordBlinkReview({app,core,blink,parameters,parameterInfo}){
 const started=performance.now(),samples=[],cycles=[],snapshots={},uploads=[];
 const isLively=!!window.chrome?.webview;
 const base='/blink-review/';
 const upload=(name,body,type)=>fetch(base+name,{method:'POST',headers:{'Content-Type':type},body}).then(r=>{if(!r.ok)throw Error('review upload '+name);});
 function snapshot(name,values){
  snapshots[name]=values;
  uploads.push(new Promise(resolve=>app.view.toBlob(resolve,'image/png')).then(blob=>upload(name+'.png',blob,'image/png')));
 }
 let lastCompleted=0;
 function capture(){
  const values=parameters(),state=blink.state();
  if(!Number.isFinite(values.ParamEyeLOpen))return;
  samples.push({ms:performance.now()-started,...values,phase:state.phase});
  if(!snapshots.open&&values.ParamEyeLOpen===1)snapshot('open',values);
  if(!snapshots.half&&values.ParamEyeLOpen>.35&&values.ParamEyeLOpen<.65)snapshot('half',values);
  if(!snapshots.closed&&values.ParamEyeLOpen===0)snapshot('closed',values);
  if(state.completed!==lastCompleted){lastCompleted=state.completed;cycles.push({...state.lastCycle,nextAt:state.nextAt});}
 }
 app.renderer.on('postrender',capture);
 const chunks=[],stream=app.view.captureStream(30),mime=MediaRecorder.isTypeSupported('video/webm;codecs=vp9')?'video/webm;codecs=vp9':'video/webm';
 const recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:850000});
 recorder.ondataavailable=e=>chunks.push(e.data);
 const videoDone=new Promise(resolve=>recorder.onstop=()=>{stream.getTracks().forEach(t=>t.stop());upload('model.webm',new Blob(chunks,{type:mime}),mime).then(resolve);});
 recorder.start();setTimeout(()=>recorder.stop(),30000);
 setTimeout(async()=>{
  app.renderer.off('postrender',capture);
  await Promise.all([...uploads,videoDone]);
  const ranges=Object.fromEntries(Object.keys(parameterInfo).map(id=>[id,{min:Math.min(...samples.map(s=>s[id])),max:Math.max(...samples.map(s=>s[id]))}]));
  const starts=cycles.map(c=>c.start),intervals=starts.slice(1).map((v,i)=>v-starts[i]);
  const report={at:new Date().toISOString(),source:isLively?'Lively WebView2 actual renderer':'browser actual renderer',userAgent:navigator.userAgent,durationMs:performance.now()-started,sampleCount:samples.length,parameterInfo,ranges,completedBlinks:cycles.length,intervalsMs:intervals,maxEyeDifference:Math.max(...samples.map(s=>Math.abs(s.ParamEyeLOpen-s.ParamEyeROpen))),snapshots,canvas:[app.view.width,app.view.height],cycles,samples};
  await upload('report.json',JSON.stringify(report),'application/json');
 },120000);
}
