const fs=require('node:fs'),path=require('node:path'),root=path.resolve(__dirname,'..');
const m=JSON.parse(fs.readFileSync(path.join(root,'animation/P1ArmGesture-native.motion3.json'),'utf8'));
m.Meta.Loop=false;m.FadeInTime=.14;m.FadeOutTime=.18;
fs.writeFileSync(path.join(root,'model/runtime/P1ArmGesture.motion3.json'),JSON.stringify(m,null,2));
const file=path.join(root,'model/runtime/GuQingHe-Sofa-Arm-v04.model3.json'),j=JSON.parse(fs.readFileSync(file,'utf8'));
j.FileReferences.Motions={ArmGesture:[{File:'P1ArmGesture.motion3.json',FadeInTime:.14,FadeOutTime:.18}],Greeting:[{File:'SofaGreeting-v02.motion3.json',FadeInTime:.18,FadeOutTime:.22}]};fs.writeFileSync(file,JSON.stringify(j,null,2));
console.log(JSON.stringify({source:'Cubism PRO native CAN3 export',seconds:m.Meta.Duration,tracks:m.Curves.map(c=>c.Id),loop:false}));
