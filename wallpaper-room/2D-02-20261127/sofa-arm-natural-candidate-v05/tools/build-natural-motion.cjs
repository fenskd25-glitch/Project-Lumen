const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
const duration=4.9,tracks={
 ParamSofaShoulder:[[0,0],[.12,0],[.65,.22],[1.45,.58],[2.30,.60],[3.10,.55],[3.80,.32],[4.55,.06],[4.85,0],[duration,0]],
 ParamSofaUpperArm:[[0,0],[.27,0],[.95,.18],[1.85,.55],[2.65,.55],[3.25,.48],[3.95,.18],[4.65,0],[duration,0]],
 ParamSofaArmDepth:[[0,0],[.42,0],[1.15,.10],[2.05,.27],[2.60,.31],[3.20,.26],[4.10,.06],[4.65,0],[duration,0]],
 ParamGreetingArm:[[0,0],[.35,0],[.95,.09],[1.65,.33],[2.20,.47],[2.55,.465],[2.95,.44],[3.55,.30],[4.15,.09],[4.65,.008],[duration,0]],
 ParamGreetingWrist:[[0,0],[.48,0],[1.05,-.09],[1.55,-.11],[2.20,.16],[2.65,.20],[3.05,.10],[3.65,-.07],[4.10,-.025],[4.45,0],[duration,0]],
 ParamSofaFingerOpen:[[0,1],[.23,0],[.65,.03],[1.15,.24],[1.70,.75],[2.15,1],[2.85,1],[3.25,.62],[3.70,.16],[4.42,.12],[4.72,1],[duration,1]],
 ParamSofaArmReveal:[[0,0],[.25,0],[.57,.18],[.95,.88],[1.15,1],[3.85,1],[4.15,.89],[4.48,.30],[4.75,0],[duration,0]]
};
function slopes(k){
 const h=k.slice(1).map((v,i)=>v[0]-k[i][0]),d=h.map((v,i)=>(k[i+1][1]-k[i][1])/v),m=Array(k.length).fill(0);
 for(let i=1;i<k.length-1;i++)if(d[i-1]*d[i]>0){const w1=2*h[i]+h[i-1],w2=h[i]+2*h[i-1];m[i]=(w1+w2)/(w1/d[i-1]+w2/d[i]);}
 return m;
}
const curves=[],clipCurves=[];
for(const [Id,k] of Object.entries(tracks)){
 const m=slopes(k),Segments=[...k[0]],keys=k.map(([time,value],i)=>{
  const key={time,value,interpolation:'BEZIER'};
  if(i){const dt=time-k[i-1][0],dv=value-k[i-1][1];key.in=[2/3,dv?1-m[i]*dt/(3*dv):1];}
  if(i<k.length-1){const dt=k[i+1][0]-time,dv=k[i+1][1]-value;key.out=[1/3,dv?m[i]*dt/(3*dv):0];}
  return key;
 });
 for(let i=1;i<k.length;i++){const [t,v]=k[i-1],[u,w]=k[i],h=(u-t)/3;Segments.push(1,t+h,v+m[i-1]*h,u-h,w-m[i]*h,u,w);}
 curves.push({Target:'Parameter',Id,Segments});clipCurves.push({parameter:Id,keys});
}
const motion={Version:3,Meta:{Duration:duration,Fps:30,Loop:false,AreBeziersRestricted:true,CurveCount:curves.length,TotalSegmentCount:curves.reduce((n,c)=>n+(c.Segments.length-2)/7,0),TotalPointCount:curves.reduce((n,c)=>n+1+(c.Segments.length-2)/7*3,0),UserDataCount:0,TotalUserDataSize:0},FadeInTime:.14,FadeOutTime:.18,Curves:curves};
fs.writeFileSync(path.join(root,'animation/P1ArmNatural-draft.motion3.json'),JSON.stringify(motion,null,2));
fs.writeFileSync(path.join(root,'model/runtime/P1ArmGesture.motion3.json'),JSON.stringify(motion,null,2));
fs.writeFileSync(path.join(root,'animation/PSD2Live-motion.json'),JSON.stringify({id:'P1ArmNatural',name:'P1：连贯肩肘腕示意',duration,fps:30,loop:false,enabled:true,fade_in:.14,fade_out:.18,curves:clipCurves},null,2));
fs.writeFileSync(path.join(root,'animation/控制与动作分镜.json'),JSON.stringify({duration,tracks,source:'v05 local shoulder/upper-arm forms, elbow key 0.47, gradual finger fan, native timeline integration follows preview',stages:[['肩部启动与离书',0,1.15],['肩肘腕依次跟随',1.15,2.2],['稳定示意',2.2,2.85],['先松手指后收臂',2.85,4.65],['肩部最后回位',4.65,duration]]},null,2));
let g=fs.readFileSync(path.join(root,'greeting-motion.js'),'utf8').replace('const duration=3.8','const duration=4.9').replace("model.motion('ArmGesture',0,3);","model.motion('ArmGesture',0,3).then(ok=>{if(ok)started=performance.now();});").replace("t<.65?'release':t<1.5?'raise':t<2.2?'hold':t<3.55?'return'","t<1.15?'release':t<2.2?'raise':t<3.05?'hold':t<4.75?'return'");
fs.writeFileSync(path.join(root,'greeting-motion.js'),g);
let r=fs.readFileSync(path.join(root,'review.js'),'utf8').replace('while(performance.now()-start<4500)','while(performance.now()-start<window.heheGreeting.duration*1000+700)').replace("time>.85","time>1.35").replace('time>1.8','time>2.6').replace('time>2.85','time>3.9');fs.writeFileSync(path.join(root,'review.js'),r);
console.log('4.9s; seven tracks, local shoulder/elbow forms and gradual finger relaxation.');
