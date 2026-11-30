const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),base=path.resolve(root,'../sofa-arm-foundation-candidate-v04');
for(const d of ['model/runtime/GuQingHe-Sofa-Arm-v05.2048','animation','reference','evidence','run'])fs.mkdirSync(path.join(root,d),{recursive:true});
for(const name of ['index.html','actor.js','greeting-motion.js','review.js','speech-preview.js','server.cjs','launch.cjs']){
 let s=fs.readFileSync(path.join(base,name),'utf8').replaceAll('58142','58143').replaceAll('sofa-arm-foundation-candidate-v04','sofa-arm-natural-candidate-v05').replaceAll('independent-sofa-arm-v04-preview','independent-sofa-arm-v05-preview').replaceAll('GuQingHe-Sofa-Arm-v04','GuQingHe-Sofa-Arm-v05');
 fs.writeFileSync(path.join(root,name),s);
}
for(const name of ['editor-control.ps1','native-sequence.ps1','show-preview.ps1','capture-browser.cjs']){
 const s=fs.readFileSync(path.join(base,'tools',name),'utf8').replaceAll('58142','58143');fs.writeFileSync(path.join(root,'tools',name),s);
}
fs.copyFileSync(path.join(base,'model/GuQingHe-Sofa-Arm-v04.cmo3'),path.join(root,'model/GuQingHe-Sofa-Arm-v05.cmo3'));
fs.copyFileSync(path.join(base,'animation/GuQingHe-Sofa-Arm-v04.can3'),path.join(root,'reference/GuQingHe-Sofa-Arm-v04.can3'));
for(const ext of ['moc3','cdi3.json','model3.json']){
 const name='GuQingHe-Sofa-Arm-v04.'+ext,out='GuQingHe-Sofa-Arm-v05.'+ext;
 if(ext==='model3.json')fs.writeFileSync(path.join(root,'model/runtime',out),fs.readFileSync(path.join(base,'model/runtime',name),'utf8').replaceAll('GuQingHe-Sofa-Arm-v04','GuQingHe-Sofa-Arm-v05'));
 else fs.copyFileSync(path.join(base,'model/runtime',name),path.join(root,'model/runtime',out));
}
fs.copyFileSync(path.join(base,'model/runtime/GuQingHe-Sofa-Arm-v04.2048/texture_00.png'),path.join(root,'model/runtime/GuQingHe-Sofa-Arm-v05.2048/texture_00.png'));
for(const n of ['SofaGreeting-v02.motion3.json','P1ArmGesture.motion3.json'])fs.copyFileSync(path.join(base,'model/runtime',n),path.join(root,'reference',n));
fs.copyFileSync(path.join(base,'model/runtime/SofaGreeting-v02.motion3.json'),path.join(root,'model/runtime/SofaGreeting-v02.motion3.json'));
const tracked=['model/GuQingHe-Sofa-Arm-v04.cmo3','model/GuQingHe-Sofa-Arm-v04.psd2live','model/runtime/GuQingHe-Sofa-Arm-v04.moc3','model/runtime/P1ArmGesture.motion3.json','animation/GuQingHe-Sofa-Arm-v04.can3'];
fs.writeFileSync(path.join(root,'reference/v04-hashes.json'),JSON.stringify(tracked.map(p=>({path:path.join(base,p),hash:crypto.createHash('sha256').update(fs.readFileSync(path.join(base,p))).digest('hex')})),null,2));
fs.writeFileSync(path.join(root,'打开P1自然动作候选.cmd'),'@echo off\r\ncd /d "%~dp0"\r\nnode launch.cjs\r\n');
console.log('v05 isolated, v04 wrist-fixed source retained.');
