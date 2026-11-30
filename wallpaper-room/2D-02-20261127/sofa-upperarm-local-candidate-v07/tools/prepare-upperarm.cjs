const fs=require('node:fs'),path=require('node:path');
const sharp=require('../../sofa-motion-candidate-v02/tools/image-io/node_modules/sharp');
const psd=require('../../sofa-motion-candidate-v02/tools/image-io/node_modules/ag-psd');
const root=path.resolve(__dirname,'..'),assets=path.join(root,'assets');
psd.initializeCanvas(undefined,(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}));
(async()=>{
 const original=path.join(assets,'292a5b78c5bfde0fa923b369d1609e7d2b13dfc0091be2e7c880ac88e90df50e-716x1415.png');
 const {polygon}=JSON.parse(fs.readFileSync(path.join(assets,'separation-polygon.json')));
 const points=polygon.map(([x,y])=>`${x-151},${y-19}`).join(' ');
 const svg=(background,fill)=>Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="716" height="1415"><rect width="100%" height="100%" fill="${background}"/><polygon points="${points}" fill="${fill}" shape-rendering="crispEdges"/></svg>`);
 const alpha=await sharp(svg('black','white')).removeAlpha().extractChannel(0).raw().toBuffer();
 const {data,info}=await sharp(original).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const arm=Buffer.from(data),body=Buffer.from(data),mask=Buffer.alloc(data.length);
 for(let i=0;i<alpha.length;i++){const keep=alpha[i]>=128;arm[i*4+3]=keep?data[i*4+3]:0;const px=i%info.width+151, py=Math.floor(i/info.width)+19; const seam=py<420?900:740+(Math.min(py,520)-420)*0.40; body[i*4+3]=(keep && px>seam)?0:data[i*4+3];mask[i*4]=mask[i*4+1]=mask[i*4+2]=255;mask[i*4+3]=keep?data[i*4+3]:0;}
 const raw={width:info.width,height:info.height,channels:4};
 await sharp(body,{raw}).png().toFile(path.join(assets,'BodyFaceOriginal-upperarm-separated.png'));
 const bounds={left:687,top:362,width:127,height:196};
 await sharp(arm,{raw}).extract({left:bounds.left-151,top:bounds.top-19,width:bounds.width,height:bounds.height}).png().toFile(path.join(assets,'FreeUpperArmSleeve-v07.png'));
 await sharp(mask,{raw}).png().toFile(path.join(assets,'UpperArmExtractionMask-v07.png'));
 const pngs=[['FreeUpperArmSleeveV07','FreeUpperArmSleeve-v07.png',bounds.left,bounds.top],['UpperArmExtractionMaskV07','UpperArmExtractionMask-v07.png',151,19]];
 const children=[];
 for(const[name,file,left,top]of pngs){const {data:d,info:i}=await sharp(path.join(assets,file)).ensureAlpha().raw().toBuffer({resolveWithObject:true});children.push({name,left,top,right:left+i.width,bottom:top+i.height,imageData:{width:i.width,height:i.height,data:new Uint8ClampedArray(d)}});}
 fs.writeFileSync(path.join(assets,'UpperArm-v07-local.psd'),psd.writePsdBuffer({width:1086,height:1448,children},{generateThumbnail:false,noBackground:true,trimImageData:true}));
 fs.writeFileSync(path.join(assets,'placement.json'),JSON.stringify({body:{left:151,top:19,width:716,height:1415},upperarm:bounds,source:'Original body pixels only; no generated artwork',polygon},null,2));
 console.log(JSON.stringify({upperarm:bounds,sourcePixelsUnchanged:true,files:pngs.map(x=>x[1])}));
})();
