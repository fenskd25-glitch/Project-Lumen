const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
for(const name of ['server.cjs','launch.cjs']){
 let s=fs.readFileSync(path.join(root,name),'utf8').replaceAll('58140','58142').replaceAll('independent-sofa-v02-preview','independent-sofa-arm-v04-preview');
 if(name==='server.cjs')s=s.replace("'speech-preview.js'].includes(name)","'speech-preview.js','pose-review.html'].includes(name)");
 fs.writeFileSync(path.join(root,name),s);
}
let actor=fs.readFileSync(path.join(root,'actor.js'),'utf8').replaceAll('GuQingHe-Sofa-Body-v02.model3.json','GuQingHe-Sofa-Arm-v04.model3.json');
fs.writeFileSync(path.join(root,'actor.js'),actor);
let html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace('沙发肩臂 v02','局部肩臂 v04');fs.writeFileSync(path.join(root,'index.html'),html);
const model=JSON.parse(fs.readFileSync(path.join(root,'model/runtime/GuQingHe-Sofa-Body-v02.model3.json'),'utf8').replace(/^\uFEFF/,''));
fs.writeFileSync(path.join(root,'model/runtime/GuQingHe-Sofa-Arm-v04.model3.json'),JSON.stringify(model,null,2));
fs.writeFileSync(path.join(root,'review.js'),'// P1 dedicated observation is connected after native motion export.\n');
console.log('Independent v04 configured at port 58142.');
