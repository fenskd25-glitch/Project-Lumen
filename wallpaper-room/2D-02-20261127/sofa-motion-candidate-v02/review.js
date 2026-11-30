(()=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),errors=[];
 addEventListener('error',e=>errors.push(e.message));
 addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 const post=(file,value)=>fetch('/_review/'+file,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
 const shot=async name=>fetch('/_review/'+name+'.png',{method:'POST',body:await fetch(window.heheLive2D.capture()).then(r=>r.blob())});
 const full=name=>fetch('/_preview/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({Type:6,Format:'png',FilePath:'E:/dhs提示词/wallpaper-room/2D-02-20261127/sofa-motion-candidate-v02/evidence/'+name+'.png'})});
 async function review(){
  while(!window.heheLive2D?.ready||!window.heheLive2D.frame)await wait(100);
  const canvas=document.querySelector('#actor canvas'),recorder=new MediaRecorder(canvas.captureStream(30),{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:6000000}),chunks=[],frames=[];
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
  const done=new Promise(r=>recorder.onstop=r);recorder.start();
  await shot('01-rest');await full('Lively-v02-rest');
  window.heheFace.open('actor');
  const start=performance.now();let raise=false,wave=false,lower=false,voice=false;
  while(performance.now()-start<6900){
   const time=(performance.now()-start)/1000,p=window.heheLive2D.parameters();frames.push({time,parameters:p});
   if(!raise&&time>1.65){raise=true;await shot('02-raise-mid');}
   if(!wave&&time>2.75){wave=true;await shot('03-wave');await full('Lively-v02-wave');}
   if(!voice&&time>3){voice=true;window.heheFace.setReview({expression:'smile',gaze:'viewer'});void window.heheSpeech.playCached();}
   if(!lower&&time>4.65){lower=true;await shot('04-lower-mid');}
   await wait(33);
  }
  window.heheFace.resume();await shot('05-return');await full('Lively-v02-return');
  recorder.stop();await done;
  await fetch('/_review/肩臂联动-v02.webm',{method:'POST',body:new Blob(chunks,{type:'video/webm'})});
  const ids=['ParamGreetingArm','ParamSofaShoulder','ParamSofaUpperArm','ParamSofaArmDepth','ParamGreetingWrist'];
  const ranges=Object.fromEntries(ids.map(id=>[id,{min:Math.min(...frames.map(f=>f.parameters[id])),max:Math.max(...frames.map(f=>f.parameters[id]))}]));
  await post('v02-运行检查.json',{kind:'v02-focused-review',nativeLively:!!window.chrome?.webview,runtime:window.heheGreeting.state(),ranges,final:window.heheLive2D.parameters(),errors,frames,appearanceAcceptance:'必须由实际画面判断，本文件只记录运行事实'});
 }
 window.livelyPropertyListener=async(name)=>{
  if(name==='greetingReview')await review().catch(e=>post('v02-运行错误.json',{error:e.stack,errors}));
  if(name==='greetingPlay')window.heheFace.open('actor');
  if(name==='greetingInspect')await post('当前状态.json',{ready:window.heheLive2D?.ready,error:window.heheLive2D?.error,parameters:window.heheLive2D?.parameters?.(),greeting:window.heheGreeting?.state(),native:!!window.chrome?.webview,errors});
  if(name==='greetingReload')location.reload();
 };
})();

