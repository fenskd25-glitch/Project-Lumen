const fs=require('node:fs'),path=require('node:path');
process.chdir(path.resolve(__dirname,'..'));
for(const f of ['actor.js','review.js'])fs.copyFileSync(f,'run/'+f+'.seam-backup');
let actor=fs.readFileSync('actor.js','utf8');
actor=actor.replace('ready:true,source:url,kind:','reviewCore:core,ready:true,source:url,kind:');
fs.writeFileSync('actor.js',actor);
const pose=JSON.parse(fs.readFileSync('evidence/v02-运行检查.json','utf8')).frames.find(f=>f.time>=2.75).parameters;
const handler=`if(name==='greetingSeamReview'){
 const api=window.heheLive2D,c=api.reviewCore,pose=${JSON.stringify(pose)};
 api.setPose(pose);await wait(250);
 await post('seam-drawables.json',c.getDrawableIds().map((id,i)=>({id,index:i,opacity:c.getDrawableOpacity(i)})));
 const nativeUpdate=c.update.bind(c);let hidden=[];
 c.update=()=>{nativeUpdate();for(const id of hidden){const i=c.getDrawableIndex(id);if(i>=0)c._model.drawables.opacities[i]=0;}};
 for(const [label,ids] of [['full',[]],['no-patch',['ArtMeshImage_5']],['no-body',['BodyFaceOriginal']],['no-sleeve',['ArtMeshLayer10']]]){
  hidden=ids;await wait(200);await shot('seam-'+label);
 }
 c.update=nativeUpdate;api.resume();
}
`;
let review=fs.readFileSync('review.js','utf8');
review=review.replace("if(name==='greetingReload')",handler+"if(name==='greetingReload')");
fs.writeFileSync('review.js',review);
