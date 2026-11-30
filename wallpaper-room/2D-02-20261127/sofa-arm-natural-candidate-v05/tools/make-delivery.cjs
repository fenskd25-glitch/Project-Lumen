const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const sharp=require('../../sofa-motion-candidate-v02/tools/image-io/node_modules/sharp'),root=path.resolve(__dirname,'..'),base=path.resolve(root,'../sofa-arm-foundation-candidate-v04');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
(async()=>{
 const background='#302b35',files=['01-rest','02-middle','03-raised','04-return'],parts=[];
 for(let i=0;i<files.length;i++)parts.push({input:await sharp(path.join(root,'evidence',files[i]+'.png')).resize(300,400).flatten({background}).toBuffer(),left:i*300,top:0});
 await sharp({create:{width:1200,height:400,channels:4,background}}).composite(parts).png().toFile(path.join(root,'evidence/四个实际状态.png'));
 await sharp(path.join(root,'evidence/03-raised.png')).extract({left:455,top:305,width:210,height:215}).flatten({background}).png().toFile(path.join(root,'evidence/腕袖连接近景.png'));
 const closeups=[];
 for(let i=0;i<3;i++){
  const name=['02-middle','03-raised','return-mid'][i];
  closeups.push({input:await sharp(path.join(root,'evidence',name+'.png')).extract({left:430,top:285,width:285,height:305}).flatten({background}).toBuffer(),left:i*285,top:0});
 }
 await sharp({create:{width:855,height:305,channels:4,background}}).composite(closeups).png().toFile(path.join(root,'evidence/肩肘腕-抬起停留回收.png'));
 const fingers=[];
 for(let i=0;i<3;i++)fingers.push({input:await sharp(path.join(root,'evidence','finger-'+[0,.5,1][i]+'.png')).extract({left:450,top:300,width:175,height:180}).flatten({background}).resize(350,360).toBuffer(),left:i*350,top:0});
 await sharp({create:{width:1050,height:360,channels:4,background}}).composite(fingers).png().toFile(path.join(root,'evidence/手指-放松中间展开.png'));
 const header=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="44"><rect width="1120" height="44" fill="#302b35"/><text x="200" y="31" fill="white" font-family="Microsoft YaHei" font-size="23">v04 · 3.8 秒</text><text x="760" y="31" fill="white" font-family="Microsoft YaHei" font-size="23">v05 · 4.9 秒</text></svg>');
 await sharp(header).png().toFile(path.join(root,'evidence/comparison-header.png'));
 const report=JSON.parse(fs.readFileSync(path.join(root,'evidence/P1-runtime-review.json')));
 const sourceHashes=JSON.parse(fs.readFileSync(path.join(root,'reference/v04-hashes.json'))).map(x=>({path:x.path,unchanged:hash(x.path)===x.hash}));
 const mocReused=hash(path.join(root,'model/runtime/GuQingHe-Sofa-Arm-v05.moc3'))===hash(path.join(base,'model/runtime/GuQingHe-Sofa-Arm-v04.moc3'));
 const motion=JSON.parse(fs.readFileSync(path.join(root,'model/runtime/P1ArmGesture.motion3.json'))),curveInfo=motion.Curves.map(c=>{
  let p=2,last=[c.Segments[0],c.Segments[1]],flat=0,count=0;
  while(p<c.Segments.length){const kind=c.Segments[p++];if(kind!==1)break;const [x1,y1,x2,y2,x3,y3]=c.Segments.slice(p,p+6);p+=6;count++;if(Math.abs(y1-last[1])<1e-7&&Math.abs(y3-y2)<1e-7)flat++;last=[x3,y3];}
  return {id:c.Id,segments:count,flatBothEnds:flat};
 });
 const forms=JSON.parse(fs.readFileSync(path.join(root,'evidence/P1-local-forms.json')));
 const changedByFinger=forms.result[0].geometry.meshes.filter((m,i)=>Math.abs(m.checksum-forms.result[2].geometry.meshes[i].checksum)>1e-5).map(m=>m.index);
 fs.writeFileSync(path.join(root,'evidence/交付核对.json'),JSON.stringify({nativeLively:report.nativeLively,motionDuration:motion.Meta.Duration,frameSamples:report.frames.length,final:report.final,checks:report.checks,errors:report.errors,mocReused,sourceHashes,curveInfo,changedByFinger,modelChanged:true,localFormResults:forms.result.map(x=>({value:x.finger,meshes:x.geometry.meshes.filter(m=>m.index>=10)}))},null,2));
 console.log(JSON.stringify({nativeLively:report.nativeLively,frameSamples:report.frames.length,mocReused,baseFilesUnchanged:sourceHashes.every(x=>x.unchanged),curveInfo}));
})().catch(e=>{console.error(e);process.exitCode=1;});
