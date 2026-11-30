const fs=require('node:fs'),path=require('node:path');
const sharp=require('../../sofa-motion-candidate-v02/tools/image-io/node_modules/sharp');
const root=path.resolve(__dirname,'..'),ev=path.join(root,'evidence');
const read=p=>JSON.parse(fs.readFileSync(path.join(ev,p),'utf8'));
const maxShift=(a,b,predicate=()=>true)=>{let max=0;for(let i=0;i<a.length;i+=2)if(predicate(a[i],a[i+1]))max=Math.max(max,Math.hypot(b[i]-a[i],b[i+1]-a[i+1]));return max;};
(async()=>{
 const current=read('native-observation.json'),old=read('v06-reference-observation.json');
 const get=(s,id)=>s.drawables.find(d=>d.id===id);
 const bodyA=get(current.poses.A,'ArtMeshLayer'),bodyB=get(current.poses.B,'ArtMeshLayer');
 const result={scope:'A/B/C static native MOC3 observations only; not a motion acceptance',AEqualsC:fs.readFileSync(path.join(ev,'01-A自然阅读.png')).equals(fs.readFileSync(path.join(ev,'03-C回收阅读.png'))),
   outsideArm:{body:maxShift(bodyA.vertices,bodyB.vertices),face:maxShift(bodyA.vertices,bodyB.vertices,(x,y)=>y<340),holdingHand:maxShift(bodyA.vertices,bodyB.vertices,(x,y)=>x<420&&y>490&&y<690),skirt:maxShift(bodyA.vertices,bodyB.vertices,(x,y)=>y>780)},
   meshes:current.poses.A.drawables.map(a=>({id:a.id,opacityA:a.opacity,opacityB:get(current.poses.B,a.id).opacity,maxCanvasDisplacement:maxShift(a.vertices,get(current.poses.B,a.id).vertices)})),
   observedParameters:current.poses.B.parameters,
   restVsV06:{bodyMaxCanvasDisplacement:maxShift(JSON.parse(fs.readFileSync(path.resolve(root,'../sofa-three-pose-candidate-v06/evidence/native-observation.json'),'utf8')).poses.A.drawables.find(x=>x.id==='ArtMeshLayer').vertices,bodyA.vertices)}};
 fs.writeFileSync(path.join(ev,'v07-static-checks.json'),JSON.stringify(result,null,2));
 const bg='#302b37',label=(s,w,h=40)=>Buffer.from(`<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="${bg}"/><text x="16" y="27" fill="#f2e5ef" font-size="20" font-family="Microsoft YaHei">${s}</text></svg>`);
 const names=['01-A自然阅读.png','02-B抬手回应.png','03-C回收阅读.png'];
 async function sheet(file,inputs,labels,crop,width){
   const pieces=[];let height=0;
   for(let i=0;i<inputs.length;i++){let s=sharp(path.join(ev,inputs[i]));if(crop)s=s.extract(crop);const b=await s.resize({width}).png().toBuffer();const m=await sharp(b).metadata();height=m.height+40;pieces.push({input:b,left:i*width,top:40},{input:label(labels[i],width),left:i*width,top:0});}
   await sharp({create:{width:width*inputs.length,height,channels:4,background:bg}}).composite(pieces).png().toFile(path.join(ev,file));
 }
 await sheet('04-ABC对照.png',names,['A 自然阅读','B 小幅抬手回应','C 回收阅读'],null,543);
 await sheet('05-肩根上臂与肘部.png',names,['A 肩根/上臂','B 肩根参与/肘袖弯曲','C 回到阅读'],{left:620,top:315,width:240,height:380},400);
 await sheet('06-手腕与持书.png',names,['A 腕袖与持书','B 腕袖与持书','C 腕袖与持书'],{left:290,top:380,width:430,height:340},430);
 await sheet('07-v06与v07局部对比.png',['v06-B同机位.png','02-B抬手回应.png'],['v06 B（同参数、同机位）','v07 B（局部肩臂结构）'],{left:600,top:300,width:290,height:410},580);
 console.log(JSON.stringify({AEqualsC:result.AEqualsC,outsideArm:result.outsideArm,restVsV06:result.restVsV06,upperarm:result.meshes.find(x=>x.id==='ArtMeshImage_6'),forearm:result.meshes.find(x=>x.id==='ArtMeshImage_3')}));
})();
