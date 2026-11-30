const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
const m=JSON.parse(fs.readFileSync(path.join(root,'animation/P1ArmNatural-native.motion3.json')));
m.Meta.Loop=false;m.FadeInTime=.14;m.FadeOutTime=.18;
fs.writeFileSync(path.join(root,'model/runtime/P1ArmGesture.motion3.json'),JSON.stringify(m,null,2));
const curves=m.Curves.filter(c=>c.Target==='Parameter').map(c=>{
 const a=c.Segments,keys=[{time:a[0],value:a[1],interpolation:'BEZIER'}];let p=2;
 while(p<a.length){const kind=a[p++];if(kind!==1)throw Error('Native export contains a non-Bezier segment; inspect its curve.');const x1=a[p++],y1=a[p++],x2=a[p++],y2=a[p++],time=a[p++],value=a[p++],prev=keys.at(-1),dt=time-prev.time,dv=value-prev.value;prev.out=[(x1-prev.time)/dt,dv?(y1-prev.value)/dv:0];keys.push({time,value,interpolation:'BEZIER',in:[(x2-prev.time)/dt,dv?(y2-prev.value)/dv:1]});}
 return {parameter:c.Id,keys};
});
fs.writeFileSync(path.join(root,'animation/PSD2Live-motion.json'),JSON.stringify({id:'P1ArmNatural',name:'P1：连贯肩肘腕示意',duration:m.Meta.Duration,fps:30,loop:false,enabled:true,fade_in:.14,fade_out:.18,curves},null,2));
console.log(JSON.stringify({nativeDuration:m.Meta.Duration,curveCount:m.Curves.length,source:'Cubism CAN3 native export, one-shot publication'}));
