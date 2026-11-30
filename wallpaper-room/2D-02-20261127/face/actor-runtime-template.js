/* The room uses one Cubism instance. All motion below changes model parameters. */
(async()=>{
 const status=document.querySelector('.detail'),mount=document.getElementById('actor');
 let app,model,error=null,frame=0,poseOverride=null,head=0;
 const url='/model/GuQingHe-Sofa.model3.json';
 window.heheLive2D={ready:false,error:null,source:url};
 try{
  app=new PIXI.Application({width:382.5,height:510,backgroundAlpha:0,antialias:true,autoDensity:true,resolution:1.5,preserveDrawingBuffer:true,powerPreference:'low-power'});
  app.ticker.maxFPS=30;app.view.setAttribute('aria-label','禾禾 Live2D 人物');mount.append(app.view);
  PIXI.live2d.Live2DModel.registerTicker(PIXI.Ticker);
  model=await PIXI.live2d.Live2DModel.from(url,{autoInteract:false,autoUpdate:true});
  const w=model.width,h=model.height;model.scale.set(510/h);model.position.set((382.5-w*model.scale.x)/2,0);
  app.stage.addChild(model);
  const core=model.internalModel.coreModel;
  const ids=['ParamBreath','ParamAngleZ','ParamHairL','ParamHairR','ParamEyeLOpen','ParamEyeROpen','ParamMouthOpenY','ParamMouthForm','ParamBrowForm','ParamGaze'];
  let renderedParameters={};
  model.internalModel.eyeBlink=undefined;
  const blink=window.createHeheBlink();
  const face=createHeheFaceController(planExistingEmotion);window.heheFace=face;
  window.addEventListener('hehe:speech-audio',event=>face.onReply(event.detail.text));
  window.addEventListener('hehe:speech-finished',()=>face.finished());
  const hitCanvas=document.createElement('canvas');hitCanvas.width=hitCanvas.height=1;
  const hitContext=hitCanvas.getContext('2d',{willReadFrequently:true});
  function alphaAt(image,x,y){
   const r=image.getBoundingClientRect();
   if(x<r.left||x>=r.right||y<r.top||y>=r.bottom)return 0;
   const width=image.naturalWidth||image.width,height=image.naturalHeight||image.height;
   hitContext.clearRect(0,0,1,1);
   hitContext.drawImage(image,Math.floor((x-r.left)/r.width*width),Math.floor((y-r.top)/r.height*height),1,1,0,0,1,1);
   return hitContext.getImageData(0,0,1,1).data[3];
  }
  const hitTest=(x,y)=>alphaAt(app.view,x,y)>25&&alphaAt(document.getElementById('table'),x,y)<=25;
  model.internalModel.on('beforeModelUpdate',()=>{
   const now=performance.now(),t=now/1000;
   head+=((document.body.classList.contains('attentive')?.2:-.2)-head)*.04;
   const values=poseOverride||{ParamBreath:(1+Math.sin(t*1.35))/2,ParamAngleZ:head+Math.sin(t*.53)*.15,ParamHairL:Math.sin(t*.8)*.65,ParamHairR:Math.sin(t*.74+.9)*.6};
   for(const [id,v] of Object.entries(values))core.setParameterValueById(id,v);
   const eyeOpen=blink.sample(now);
   for(const id of ['ParamEyeLOpen','ParamEyeROpen'])core.setParameterValueById(id,poseOverride?.[id]??eyeOpen);
   core.setParameterValueById('ParamMouthOpenY',poseOverride?.ParamMouthOpenY??window.heheSpeech.sample(now));
   for(const [id,value] of Object.entries(face.sample(now,window.heheSpeech.state())))core.setParameterValueById(id,poseOverride?.[id]??value);
   renderedParameters=Object.fromEntries(ids.map(id=>[id,core.getParameterValueById(id)]));
   frame++;
  });
  const parameters=()=>({...renderedParameters});
  const parameterInfo=Object.fromEntries(ids.map(id=>{const i=core.getParameterIndex(id);return [id,{min:core.getParameterMinimumValue(i),max:core.getParameterMaximumValue(i)}];}));
  const geometry=()=>{let sum=0,count=0;const meshes=[];for(let m=0;m<core.getDrawableCount();m++){const vertices=core.getDrawableVertices(m);let local=0;for(let i=0;i<vertices.length;i++)local+=vertices[i]*(i+1);sum+=local*(m+1);count+=vertices.length/2;meshes.push({index:m,count:vertices.length/2,checksum:local});}return {count,checksum:sum,meshes};};
  window.heheLive2D={ready:true,source:url,kind:'Cubism-MOC3-v5',parameters,parameterInfo,geometry,hitTest,blink:blink.state,get frame(){return frame;},setPose:values=>{poseOverride=values;},resume:()=>{poseOverride=null;},capture:()=>app.view.toDataURL('image/png')};
  status.textContent='Live2D · 基础表情 / 视线 / 眨眼 / 语音口型';
  if(new URLSearchParams(location.search).has('blinkReview'))void import('/blink-review.js').then(({recordBlinkReview})=>recordBlinkReview({app,core,blink,parameters,parameterInfo}));
  if(new URLSearchParams(location.search).has('speechReview'))void import('http://127.0.0.1:58134/speech-review.js').then(({recordSpeechReview})=>recordSpeechReview({app,parameters,parameterInfo}));
 }catch(e){error=e.message;window.heheLive2D={ready:false,error,source:url};status.textContent='Live2D 加载未完成';console.error('HEHE_LIVE2D_LOAD',e);}
 document.addEventListener('visibilitychange',()=>{if(app)document.hidden?app.ticker.stop():app.ticker.start();});
})();
