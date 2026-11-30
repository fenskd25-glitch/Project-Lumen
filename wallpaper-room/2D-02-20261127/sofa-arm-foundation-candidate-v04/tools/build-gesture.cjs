const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
const tracks={
 ParamSofaShoulder:[[0,0],[.15,0],[.55,.08],[1.2,.14],[1.85,.12],[2.5,.08],[3.5,0],[3.8,0]],
 ParamSofaUpperArm:[[0,0],[.25,0],[.8,.09],[1.4,.18],[1.85,.2],[2.2,.18],[2.9,.08],[3.7,0],[3.8,0]],
 ParamSofaArmDepth:[[0,0],[.4,0],[.95,.08],[1.5,.15],[1.9,.2],[2.35,.16],[3.1,.05],[3.8,0]],
 ParamGreetingArm:[[0,0],[.25,0],[.65,.12],[1.1,.34],[1.5,.48],[2.05,.48],[2.45,.41],[2.95,.16],[3.5,.015],[3.8,0]],
 ParamGreetingWrist:[[0,0],[.25,0],[.45,-.08],[.9,-.12],[1.35,-.02],[1.65,.12],[1.95,.22],[2.2,.16],[2.5,.08],[2.9,-.09],[3.3,-.06],[3.8,0]],
 ParamSofaArmReveal:[[0,0],[.15,0],[.35,.12],[.65,.85],[.9,1],[2.8,1],[3.05,.9],[3.3,.35],[3.55,.05],[3.7,0],[3.8,0]]
};
const curves=Object.entries(tracks).map(([Id,k])=>{const Segments=[...k[0]];for(let i=1;i<k.length;i++){let [t,v]=k[i-1],[u,w]=k[i],d=u-t;Segments.push(1,t+d*.34,v,u-d*.34,w,u,w);}return {Target:'Parameter',Id,Segments};});
const motion={Version:3,Meta:{Duration:3.8,Fps:30,Loop:false,AreBeziersRestricted:true,CurveCount:curves.length,TotalSegmentCount:curves.reduce((n,c)=>n+(c.Segments.length-2)/7,0),TotalPointCount:curves.reduce((n,c)=>n+1+(c.Segments.length-2)/7*3,0),UserDataCount:0,TotalUserDataSize:0},FadeInTime:.14,FadeOutTime:.18,Curves:curves};
fs.writeFileSync(path.join(root,'animation/P1ArmGesture-draft.motion3.json'),JSON.stringify(motion,null,2));
fs.writeFileSync(path.join(root,'animation/控制与动作分镜.json'),JSON.stringify({duration:3.8,fps:30,tracks,source:'PSD2Live MCP authored clip; draft prepared for native Cubism timeline integration',stages:[['放松与离书',0,.65],['肩臂启动与小幅抬起',.65,1.5],['停留与轻微转腕',1.5,2.2],['减速回收',2.2,3.55],['恢复持书坐姿',3.55,3.8]]},null,2));
console.log('Draft: 3.8s, six existing local-control tracks.');
