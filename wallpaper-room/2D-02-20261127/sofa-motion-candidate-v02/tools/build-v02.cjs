const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),old=path.resolve(root,'../greeting-candidate-v01');
fs.mkdirSync(path.join(root,'animation'),{recursive:true});
const tracks={
 ParamGreetingHead:[[0,0],[.12,0],[.7,.9],[1.2,1],[3.7,.86],[4.3,.9],[5.45,.08],[6.2,0]],
 ParamGreetingBody:[[0,0],[.38,0],[1.1,.58],[1.65,.76],[3.8,.7],[4.55,.55],[5.8,0],[6.2,0]],
 ParamSofaShoulder:[[0,0],[.48,0],[1.18,.82],[1.75,.61],[2.45,.68],[3.05,.59],[3.8,.52],[4.7,.17],[5.5,0],[6.2,0]],
 ParamSofaUpperArm:[[0,0],[.65,0],[1.4,.57],[2.05,.88],[2.65,.79],[3.55,.8],[4.25,.55],[5.35,0],[6.2,0]],
 ParamGreetingArm:[[0,0],[.75,0],[1.32,.18],[1.95,.83],[2.35,.94],[2.85,.91],[3.45,.94],[3.9,.82],[4.55,.32],[5.4,0],[6.2,0]],
 ParamSofaArmDepth:[[0,0],[1.1,0],[2.1,.64],[2.65,.76],[3.45,.62],[4.3,.4],[5.35,0],[6.2,0]],
 ParamGreetingWrist:[[0,0],[1.65,0],[2.05,-.1],[2.43,.55],[2.9,-.4],[3.42,.32],[3.85,-.1],[4.25,0],[6.2,0]],
 ParamHairL:[[0,0],[.4,0],[1.15,-.12],[1.65,.13],[2.3,-.05],[3.8,0],[4.7,.14],[5.35,-.1],[5.85,.035],[6.2,0]],
 ParamHairR:[[0,0],[.5,0],[1.25,.16],[1.8,-.12],[2.4,.04],[3.8,0],[4.8,-.13],[5.4,.075],[5.9,-.025],[6.2,0]]
};
// Explicit asymmetric keys; cubic handles ease each local change without a looping oscillator.
const curves=Object.entries(tracks).map(([Id,keys])=>{
 const Segments=[...keys[0]];
 for(let i=1;i<keys.length;i++){
  const [t0,v0]=keys[i-1],[t1,v1]=keys[i],dt=t1-t0;
  Segments.push(1,t0+dt*.32,v0,t1-dt*.32,v1,t1,v1);
 }
 return {Target:'Parameter',Id,Segments};
});
const motion={Version:3,Meta:{Duration:6.2,Fps:30,Loop:false,AreBeziersRestricted:true,CurveCount:curves.length,TotalSegmentCount:curves.reduce((n,c)=>n+(c.Segments.length-2)/7,0),TotalPointCount:curves.reduce((n,c)=>n+1+(c.Segments.length-2)/7*3,0),UserDataCount:0,TotalUserDataSize:0},FadeInTime:.18,FadeOutTime:.22,Curves:curves};
fs.writeFileSync(path.join(root,'animation/SofaGreeting-v02.motion3.json'),JSON.stringify(motion,null,2));
fs.writeFileSync(path.join(root,'animation/动作分镜与控制.json'),JSON.stringify({duration:6.2,tracks,source:'Cubism PRO native CMO3 rig + standard Cubism motion3 Bezier curves',stages:['注意与抬头','肩带启动、身体前倾','上臂带动肘部抬起','不等速两次腕部招呼','肘腕落下','肩带与身体依次恢复']},null,2));
const jsonPath=path.join(root,'model/runtime/GuQingHe-Sofa-Body-v02.model3.json');
const model=JSON.parse(fs.readFileSync(jsonPath,'utf8').replace(/^\uFEFF/,''));
model.FileReferences.Motions={Greeting:[{File:'SofaGreeting-v02.motion3.json',FadeInTime:.18,FadeOutTime:.22}]};
fs.copyFileSync(path.join(root,'animation/SofaGreeting-v02.motion3.json'),path.join(root,'model/runtime/SofaGreeting-v02.motion3.json'));
fs.writeFileSync(jsonPath,JSON.stringify(model,null,2));
for(const name of ['index.html','speech-preview.js','review.js'])fs.copyFileSync(path.join(old,name),path.join(root,name));
let server=fs.readFileSync(path.join(old,'server.cjs'),'utf8').replaceAll('58139','58140').replaceAll('independent-greeting-preview','independent-sofa-v02-preview');
fs.writeFileSync(path.join(root,'server.cjs'),server);
let launch=fs.readFileSync(path.join(old,'launch.cjs'),'utf8').replaceAll('58139','58140').replaceAll('independent-greeting-preview','independent-sofa-v02-preview');
fs.writeFileSync(path.join(root,'launch.cjs'),launch);
let actor=fs.readFileSync(path.join(old,'actor.js'),'utf8').replaceAll('Generated_artwork.model3.json','GuQingHe-Sofa-Body-v02.model3.json');
actor=actor.replaceAll("'ParamGreetingWrist']","'ParamGreetingWrist','ParamSofaShoulder','ParamSofaUpperArm','ParamSofaArmDepth']");
actor=actor.replace('window.heheGreeting.bind(face);','window.heheGreeting.bind(face);window.heheGreeting.bindModel(model);');
actor=actor.replace("core.setParameterValueById(id,poseOverride?.[id]??greeting[id]);", "{if(poseOverride?.[id]!==undefined)core.setParameterValueById(id,poseOverride[id]);else if(!window.heheGreeting.state().playing)core.setParameterValueById(id,0);}");
fs.writeFileSync(path.join(root,'actor.js'),actor);
fs.writeFileSync(path.join(root,'greeting-motion.js'),`(()=>{
 const duration=6.2,ids=${JSON.stringify(Object.keys(tracks).filter(x=>!x.startsWith('ParamHair')))},zero=Object.fromEntries(ids.map(x=>[x,0]));
 let model=null,started=null,count=0,completed=0,dialogGreeted=false,stage='idle';
 function play(){if(started!==null||!model)return false;started=performance.now();count++;stage='notice';model.motion('Greeting',0,3);return true;}
 function sample(now=performance.now()){
  if(started===null)return {...zero,hairL:0,hairR:0};
  const t=(now-started)/1000;
  stage=t<.8?'notice':t<1.6?'lean':t<2.35?'raise':t<3.9?'wave':t<5.4?'lower':'restore';
  if(t>=duration+.25){started=null;stage='idle';completed++;}
  return {...zero,hairL:0,hairR:0};
 }
 function bind(face){const old=face.open;face.open=function(entry){const result=old.call(face,entry);if(entry==='actor'&&!dialogGreeted){dialogGreeted=true;play();}return result;};const bubble=document.getElementById('bubble');new MutationObserver(()=>{if(bubble.hidden)dialogGreeted=false;}).observe(bubble,{attributes:true,attributeFilter:['hidden']});}
 window.heheGreeting={bind,bindModel:v=>model=v,play,sample,duration,state:()=>({playing:started!==null,stage,count,completed,elapsed:started===null?0:(performance.now()-started)/1000,runtime:'CubismMotionManager: Greeting/0'})};
})();`);
console.log('v02 native rig preview + actual CubismMotionManager playback prepared at port 58140');
