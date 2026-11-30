const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const sharp=require('../../sofa-motion-candidate-v02/tools/image-io/node_modules/sharp');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'wrist-fix/evidence');
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex').toUpperCase();
(async()=>{
 const review=JSON.parse(fs.readFileSync(path.join(root,'evidence/P1-runtime-review.json')));
 const geometry=JSON.parse(fs.readFileSync(path.join(root,'evidence/wrist-focused-geometry.json')));
 const changeScope=Object.entries(geometry.observations).map(([pose,pair])=>({pose,changes:pair.after.drawables.flatMap((a,i)=>{
  const b=pair.before.drawables[i];if(JSON.stringify(a)===JSON.stringify(b))return [];
  const sameTopology=JSON.stringify(a.triangles)===JSON.stringify(b.triangles);
  return [{id:a.id,beforeVertices:b.vertices.length/2,afterVertices:a.vertices.length/2,sameTopology,
   changedVertices:a.vertices.length===b.vertices.length?Array.from({length:a.vertices.length/2},(_,j)=>Math.hypot(a.vertices[j*2]-b.vertices[j*2],a.vertices[j*2+1]-b.vertices[j*2+1])).filter(x=>x>1e-6).length:null}];
 })}));
 const approved=JSON.parse(fs.readFileSync(path.join(root,'wrist-fix/approved-motion-hashes.json')));
 const motionPreserved=approved.map(x=>({file:path.basename(x.Path),unchanged:hash(x.Path)===x.Hash}));
 fs.writeFileSync(path.join(dir,'geometry-change-scope.json'),JSON.stringify({changeScope,motionPreserved,nativeLively:review.nativeLively,actualRuntimeMeshVertices:review.geometry.meshes.map(x=>x.count),errors:review.errors},null,2));
 for(const name of ['P1-arm-motion.mp4','P1-runtime-review.json','P1-four-states.png','P1-wrist-detail.png','P1-shoulder-underarm-detail.png'])fs.copyFileSync(path.join(root,'evidence',name),path.join(dir,name));
 const selected=[['raise_mid','抬手中段'],['return_mid','回收中段']],parts=[];
 const label=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="620" height="48"><rect width="620" height="48" fill="#302b35"/><text x="110" y="32" fill="white" font-family="Microsoft YaHei" font-size="22">修复前</text><text x="420" y="32" fill="white" font-family="Microsoft YaHei" font-size="22">修复后</text></svg>');
 parts.push({input:label,left:0,top:0});
 for(let row=0;row<selected.length;row++)for(let col=0;col<2;col++){
  const name='wrist-'+(col?'after':'before')+'-'+selected[row][0]+'.png';
  const crop=await sharp(path.join(root,'evidence',name)).extract({left:530,top:350,width:310,height:360}).flatten({background:'#302b35'}).toBuffer();
  parts.push({input:crop,left:col*310,top:48+row*360});
 }
 await sharp({create:{width:620,height:768,channels:4,background:'#302b35'}}).composite(parts).png().toFile(path.join(dir,'腕袖-抬手与回收对照.png'));
 const header=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="44"><rect width="1280" height="44" fill="#302b35"/><text x="260" y="31" fill="white" font-family="Microsoft YaHei" font-size="23">修复前</text><text x="900" y="31" fill="white" font-family="Microsoft YaHei" font-size="23">修复后</text></svg>');
 await sharp(header).png().toFile(path.join(dir,'comparison-header.png'));
 await sharp(path.join(root,'evidence/wrist-greeting-after-hold.png')).extract({left:510,top:180,width:400,height:580}).flatten({background:'#302b35'}).png().toFile(path.join(dir,'原招呼-腕袖局部回看.png'));
 const greetingFrames=[];
 for(const [i,name] of ['raise_mid','hold','return_mid','return_late'].entries())greetingFrames.push({input:await sharp(path.join(root,'evidence/wrist-greeting-after-'+name+'.png')).extract({left:510,top:180,width:400,height:580}).resize(240,348).flatten({background:'#302b35'}).toBuffer(),left:i*240,top:0});
 await sharp({create:{width:960,height:348,channels:4,background:'#302b35'}}).composite(greetingFrames).jpeg({quality:90}).toFile(path.join(dir,'原招呼-四个受影响姿势.jpg'));
 console.log(JSON.stringify({motionPreserved,changedObjects:changeScope[0].changes,nativeLively:review.nativeLively,errors:review.errors}));
})().catch(e=>{console.error(e);process.exitCode=1;});
