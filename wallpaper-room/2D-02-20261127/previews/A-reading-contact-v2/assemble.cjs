const path = require('node:path');
const fs = require('node:fs/promises');
const io = path.resolve(__dirname, '../../sofa-motion-candidate-v02/tools/image-io/node_modules');
const sharp = require(path.join(io,'sharp'));
const {writePsdBuffer, readPsd} = require(path.join(io,'ag-psd'));
const out = file => path.join(__dirname,file);
const width=1672, height=941;
const raw={width,height,channels:4};
const transparent=()=>sharp({create:{width,height,channels:4,background:'#00000000'}});
const bgPath=path.join(__dirname,'..','A_v3.png');
const pathMask = d => Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1672" height="941" viewBox="0 0 836 470.5"><path fill="white" d="'+d+'"/></svg>');
// Trace the painted A_v3 contours at half scale, then rasterize at native size.
const back = pathMask('M415 246 L417 181 Q417 161 437 160 Q446 158 458 162 L780 257 Q806 263 802 292 L775 472 L722 472 L718 424 L686 410 L537 438 L427 336 Z');
const seat = pathMask('M237 362 Q240 346 253 343 L405 329 Q417 328 427 337 L539 440 L550 471 L263 471 Q240 419 237 390 Z');
const front = pathMask('M363 471 L664 415 Q680 411 688 413 Q697 414 705 419 L717 425 L725 439 L729 471 Z');

async function assemble(){
  const bg=await sharp(bgPath).ensureAlpha().raw().toBuffer();
  const source=out('禾禾与书.png');
  const pose={left:286,top:164,width:918};
  const partHeight=height-pose.top;
  const actorPixels=await sharp(source).resize(pose.width,pose.width).extract({left:0,top:0,width:pose.width,height:partHeight}).png().toBuffer();
  const actor=await transparent().composite([{input:actorPixels,left:pose.left,top:pose.top}]).png().toBuffer();
  const actorAlpha=await sharp(actor).extractChannel('alpha').toBuffer({resolveWithObject:false});
  async function maskChannel(mask){return sharp(mask).ensureAlpha().extractChannel('alpha').raw().toBuffer();}
  async function contact(surface,dx,dy,softness,opacity){
    const blur=await sharp(actorAlpha).removeAlpha().greyscale().blur(softness).raw().toBuffer();
    const mask=await maskChannel(surface);
    const layer=Buffer.alloc(width*height*4);
    for(let y=dy;y<height;y++) for(let x=dx;x<width;x++){
      const i=y*width+x, from=(y-dy)*width+x-dx;
      const a=Math.round(blur[from]*mask[i]/255*opacity);
      if(a) {const j=i*4;layer[j]=42;layer[j+1]=31;layer[j+2]=48;layer[j+3]=a;}
    }
    return sharp(layer,{raw}).png().toBuffer();
  }
  const softHair=await contact(back,21,17,14,.40);
  const closeHair=await contact(back,6,5,4,.26);
  const softSeat=await contact(seat,8,14,9,.40);
  const closeSeat=await contact(seat,3,6,3,.46);
  const flatten=(a,b)=>sharp(a).composite([{input:b}]).png().toBuffer();
  const hair=await flatten(softHair,closeHair), cushion=await flatten(softSeat,closeSeat);
  const armPixels=Buffer.from(bg);
  const armMask=await maskChannel(front);
  for(let i=0;i<width*height;i++)armPixels[i*4+3]=armMask[i];
  const arm=await sharp(armPixels,{raw}).png().toBuffer();
  const stack=[hair,cushion,actor,arm];
  const finalRaw=await sharp(bg,{raw}).composite(stack.map(input=>({input}))).raw().toBuffer();
  const seg=await sharp(actor).extractChannel('alpha').raw().toBuffer();
  const h=await sharp(hair).extractChannel('alpha').raw().toBuffer();
  const s=await sharp(cushion).extractChannel('alpha').raw().toBuffer();
  for(let i=0;i<width*height;i++) if(!seg[i]&&!h[i]&&!s[i])bg.copy(finalRaw,i*4,i*4,i*4+4);
  await sharp(finalRaw,{raw}).png().toFile(out('A_膝上阅读_v2.png'));
  const rawLayer=async png=>sharp(png).ensureAlpha().raw().toBuffer();
  const imageData=data=>({width,height,data:new Uint8ClampedArray(data.buffer,data.byteOffset,data.length)});
  const children=[{name:'01 房间原底图 A_v3',imageData:imageData(bg)}];
  const names=['02 发束与靠背投影','03 坐垫承重阴影','04 禾禾与膝上书','05 原底图近侧扶手'];
  for(let i=0;i<stack.length;i++)children.push({name:names[i],imageData:imageData(await rawLayer(stack[i]))});
  const psd=writePsdBuffer({width,height,children,imageData:imageData(finalRaw)},{generateThumbnail:false});
  await fs.writeFile(out('A_膝上阅读_v2.psd'),psd);
  const structure=readPsd(psd,{skipLayerImageData:true,skipCompositeImageData:true,skipThumbnail:true});
  let changed=0;
  for(let i=0;i<width*height;i++) if(!seg[i]&&!h[i]&&!s[i]&&[0,1,2].some(k=>bg[i*4+k]!==finalRaw[i*4+k]))changed++;
  console.log({pose,backgroundPixelsChangedOutsideActorAndShadows:changed,layers:structure.children.map(c=>c.name)});
}
assemble().catch(e=>{console.error(e);process.exitCode=1;});
