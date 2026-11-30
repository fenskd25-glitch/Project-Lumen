const fs=require('node:fs');
let r=fs.readFileSync('review.js','utf8');
r=r.replace('api.resume();\n}',`for(const [label,id] of [['support','ArtMeshLayer4'],['removal','SoftArmMask']]){
 c.update=()=>{nativeUpdate();const op=c._model.drawables.opacities;for(let i=0;i<op.length;i++)op[i]=c.getDrawableIds()[i]===id?1:0;};
 await wait(250);await shot('seam-mask-'+label);
}
c.update=nativeUpdate;api.resume();
}`);
fs.writeFileSync('review.js',r);
