const fs=require('node:fs'),path=require('node:path');
const sharp=require('../../sofa-motion-candidate-v02/tools/image-io/node_modules/sharp');
const root=path.resolve(__dirname,'..'),ev=path.join(root,'evidence'),before=path.join(root,'review-before-hand-fix');
(async()=>{
 const items=[
  [path.join(before,'01-A自然阅读.png'),'修正前：阅读手重叠'],
  [path.join(ev,'01-A自然阅读.png'),'修正后：保留原阅读手'],
  [path.join(before,'02-B抬手回应.png'),'修正前：书面残留旧手指'],
  [path.join(ev,'02-B抬手回应.png'),'修正后：单只五指张掌']
 ];
 const layers=[];for(let i=0;i<items.length;i++){const x=(i%2)*460,y=Math.floor(i/2)*540;layers.push({input:Buffer.from(`<svg width="460" height="40"><rect width="460" height="40" fill="#302b37"/><text x="10" y="27" font-family="Microsoft YaHei" font-size="19" fill="#f3e6ee">${items[i][1]}</text></svg>`),left:x,top:y});layers.push({input:await sharp(items[i][0]).extract({left:480,top:390,width:230,height:250}).resize({width:460}).png().toBuffer(),left:x,top:y+40});}
 await sharp({create:{width:920,height:1080,channels:4,background:'#302b37'}}).composite(layers).png().toFile(path.join(ev,'08-手部去重前后.png'));
 const old=JSON.parse(fs.readFileSync(path.join(before,'native-observation.json'),'utf8')),now=JSON.parse(fs.readFileSync(path.join(ev,'native-observation.json'),'utf8'));
 const checks={};for(const name of ['A','B','C']){let max=0;for(const d of old.poses[name].drawables){const n=now.poses[name].drawables.find(x=>x.id===d.id);for(let i=0;i<d.vertices.length;i++)max=Math.max(max,Math.abs(d.vertices[i]-n.vertices[i]));}checks[name]={maxVertexAxisChangeFromDeliveredV07:max,oldOriginalHandOpacity:old.poses[name].drawables.find(x=>x.id==='ArtMeshImage_4').opacity,newOriginalHandOpacity:now.poses[name].drawables.find(x=>x.id==='ArtMeshImage_4').opacity,newRaisedPalmOpacity:now.poses[name].drawables.find(x=>x.id==='GreetingPalm').opacity};}
 fs.writeFileSync(path.join(ev,'hand-repair-checks.json'),JSON.stringify({scope:'static A/B/C only',geometryNotRescaled:true,checks},null,2));console.log(JSON.stringify(checks));
})();
