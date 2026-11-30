// Observation commands are confined to this independent P1 candidate.
(()=>{
 const wait=ms=>new Promise(r=>setTimeout(r,ms)),errors=[];
 addEventListener('error',e=>errors.push(e.message));addEventListener('unhandledrejection',e=>errors.push(String(e.reason)));
 const post=(file,value)=>fetch('/_review/'+file,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
 const shot=async name=>fetch('/_review/'+name+'.png',{method:'POST',body:await fetch(window.heheLive2D.capture()).then(r=>r.blob())});
 const full=name=>fetch('/_preview/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({Type:6,Format:'png',FilePath:'E:/dhs提示词/wallpaper-room/2D-02-20261127/sofa-arm-natural-candidate-v05/evidence/'+name+'.png'})});
 async function review(){
  while(!window.heheLive2D?.ready||!window.heheLive2D.frame)await wait(100);
  const canvas=document.querySelector('#actor canvas'),stream=canvas.captureStream(30),recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:8000000}),chunks=[],frames=[];
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};const done=new Promise(r=>recorder.onstop=r);
  recorder.start();await shot('01-rest');await full('Lively-P1-rest');await wait(350);
  window.heheGreeting.play();const start=performance.now();let middle=false,raised=false,returning=false;
  while(performance.now()-start<window.heheGreeting.duration*1000+700){
   const time=(performance.now()-start)/1000,p=window.heheLive2D.parameters();frames.push({time,parameters:p});
   if(!middle&&time>1.35){middle=true;await shot('02-middle');}
   if(!raised&&time>2.6){raised=true;await shot('03-raised');await full('Lively-P1-raised');}
   if(!returning&&time>3.9){returning=true;await shot('return-mid');}
   await wait(30);
  }
  await shot('04-return');await full('Lively-P1-return');recorder.stop();await done;stream.getTracks().forEach(t=>t.stop());
  await fetch('/_review/P1-arm-motion.webm',{method:'POST',body:new Blob(chunks,{type:'video/webm'})});
  const ids=['ParamSofaShoulder','ParamSofaUpperArm','ParamSofaArmDepth','ParamGreetingArm','ParamGreetingWrist','ParamSofaArmReveal','ParamSofaFingerOpen'];
  const ranges=Object.fromEntries(ids.map(id=>[id,{min:Math.min(...frames.map(f=>f.parameters[id])),max:Math.max(...frames.map(f=>f.parameters[id]))}]));
  await post('P1-runtime-review.json',{kind:'review-complete',nativeLively:!!window.chrome?.webview,geometry:window.heheLive2D.geometry(),runtime:window.heheGreeting.state(),ranges,final:window.heheLive2D.parameters(),checks:{actualMotionPlayback:true,oneShotReturned:!window.heheGreeting.state().playing},errors,frames,appearance:'See captured actual model frames and continuous video; data alone is not visual acceptance.'});
 }
 async function combination(){
  window.heheFace.setReview({expression:'smile',gaze:'viewer'});window.heheGreeting.play();await window.heheSpeech.playCached();await wait(900);await shot('05-combination');await post('P1-combination.json',{nativeLively:!!window.chrome?.webview,parameters:window.heheLive2D.parameters(),speech:window.heheSpeech.state(),motion:window.heheGreeting.state(),errors});window.heheFace.resume();
 }
 async function localForms(){
  const fixed={ParamBreath:.5,ParamAngleZ:0,ParamHairL:0,ParamHairR:0,ParamEyeLOpen:1,ParamEyeROpen:1,ParamMouthOpenY:0,ParamMouthForm:0,ParamBrowForm:0,ParamGaze:0,ParamGreetingBody:0,ParamGreetingHead:0,ParamGreetingArm:.47,ParamGreetingWrist:.1,ParamSofaShoulder:.6,ParamSofaUpperArm:.55,ParamSofaArmDepth:.31,ParamSofaArmReveal:1};
  const result=[];
  for(const value of [0,.5,1]){window.heheLive2D.setPose({...fixed,ParamSofaFingerOpen:value});await wait(200);await shot('finger-'+value);result.push({finger:value,geometry:window.heheLive2D.geometry(),parameters:window.heheLive2D.parameters()});}
  for(const arm of [.3,.47,.8]){window.heheLive2D.setPose({...fixed,ParamGreetingArm:arm,ParamGreetingWrist:.1,ParamSofaShoulder:0,ParamSofaUpperArm:0,ParamSofaArmDepth:0,ParamSofaFingerOpen:1});await wait(200);await shot('greeting-local-'+arm);}
  window.heheLive2D.resume();await post('P1-local-forms.json',{nativeLively:!!window.chrome?.webview,result,errors});
 }
 window.livelyPropertyListener=async(name)=>{
  if(name==='armReview'||name==='greetingReview')await review().catch(e=>post('P1-runtime-error.json',{error:e.stack,errors}));
  if(name==='armCombination')await combination().catch(e=>post('P1-combination-error.json',{error:e.stack,errors}));
  if(name==='armLocalForms')await localForms().catch(e=>post('P1-local-forms-error.json',{error:e.stack,errors}));
  if(name==='armPlay'||name==='greetingPlay')window.heheGreeting.play();
  if(name==='greetingReload')location.reload();
  if(name==='armCleanCapture'){document.activeElement?.blur();await wait(350);await full('Lively-P1-final');}
 };
 addEventListener('keydown',e=>{if(e.key.toLowerCase()==='r'&&!e.target.closest('textarea,input'))window.heheGreeting.play();});
})();
