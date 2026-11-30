(()=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms));
 const post=(file,value)=>fetch('/_review/'+file,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
 const errors=[];addEventListener('error',e=>errors.push(e.message));addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 async function capture(name){const bytes=await fetch(window.heheLive2D.capture()).then(r=>r.blob());await fetch('/_review/'+name+'.png',{method:'POST',body:bytes});}
 function clickActor(){
  const r=document.querySelector('#actor canvas').getBoundingClientRect(),x=r.left+r.width*.53,y=r.top+r.height*.28;
  if(!window.heheLive2D.hitTest(x,y))throw Error('目标点击点未命中人物可见轮廓');
  document.getElementById('actor').dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:x,clientY:y}));
 }
 async function review(){
  while(!window.heheLive2D?.ready||!window.heheScene)await wait(100);
  const initialSession=window.heheScene.getState().host.sessionId,canvas=document.querySelector('#actor canvas'),frames=[];
  const stream=canvas.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:5000000}),chunks=[];
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  const done=new Promise(resolve=>recorder.onstop=resolve);recorder.start();
  await capture('01-before');
  for(let round=1;round<=2;round++){
   if(!document.getElementById('bubble').hidden){document.getElementById('close-bubble').click();await wait(1150);}
   const before=window.heheGreeting.state().count;clickActor();
   while(window.heheGreeting.state().count===before)await wait(50);
   const origin=performance.now();let marked=false,combination=false;
   if(round===2){await window.heheSpeech.playCached();window.heheFace.setReview({expression:'smile',gaze:'viewer'});}
   while(performance.now()-origin<8350){
    const s=window.heheGreeting.state();frames.push({round,time:(performance.now()-origin)/1000,greeting:s,parameters:window.heheLive2D.parameters(),geometry:window.heheLive2D.geometry().checksum,bubbles:document.querySelectorAll('#bubble:not([hidden])').length,speech:window.heheSpeech.state()});
    if(!marked&&s.stage==='wave'){marked=true;await capture('02-wave-'+round);await post('mark-'+round+'.json',{kind:'mark',round,phase:'wave'});if(round===1)clickActor();}
    if(!combination&&round===2&&window.heheSpeech.state().mouth>.35){combination=true;await capture('03-combination');}
    await wait(33);
   }
   const finishDeadline=performance.now()+3000;
   while(window.heheGreeting.state().playing&&performance.now()<finishDeadline)await wait(33);
   await capture('04-after-'+round);
  }
  window.heheFace.resume();document.getElementById('close-bubble').click();await wait(1200);recorder.stop();await done;
  await fetch('/_review/完整招呼-两次互动.webm',{method:'POST',body:new Blob(chunks,{type:'video/webm'})});
  const parameters=window.heheLive2D.parameters(),s=window.heheGreeting.state(),p=frames.filter(x=>x.round===2);
  const checks={nativeLively:!!window.chrome?.webview,twoActions:s.count===2&&s.completed===2,oneBubble:frames.every(f=>f.bubbles===1),restored:['ParamGreetingBody','ParamGreetingHead','ParamGreetingArm','ParamGreetingWrist'].every(id=>Math.abs(parameters[id])<.001),armRaised:frames.some(f=>f.parameters.ParamGreetingArm>.9),bodyLean:frames.some(f=>f.parameters.ParamGreetingBody>.8),sameSession:initialSession===window.heheScene.getState().host.sessionId,blinkCombined:p.some(f=>f.parameters.ParamEyeLOpen<.4),audioMouthCombined:p.some(f=>f.parameters.ParamMouthOpenY>.35),hairContinuous:new Set(p.map(f=>f.parameters.ParamHairL.toFixed(3))).size>30,geometryMoves:new Set(frames.map(f=>f.geometry)).size>30};
  await post('定向验收.json',{kind:'review-complete',checks,errors,parameters:window.heheLive2D.parameterInfo,final:s,frames});
 }
 window.livelyPropertyListener=async(name,value)=>{
  if(name==='greetingReview')await review().catch(error=>post('定向验收错误.json',{kind:'review-error',error:error.stack,errors}));
  if(name==='greetingPlay')clickActor();
  if(name==='greetingClose')document.getElementById('close-bubble').click();
  if(name==='greetingInspect')await post('当前状态.json',{kind:'inspect',ready:window.heheLive2D?.ready,error:window.heheLive2D?.error,model:window.heheLive2D?.parameters?.(),greeting:window.heheGreeting?.state(),native:!!window.chrome?.webview,errors});
  if(name==='greetingReload')location.reload();
 };
})();
