const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),sharp=require('./image-io/node_modules/sharp'),psd=require('./image-io/node_modules/ag-psd');
psd.initializeCanvas(undefined,(width,height)=>({width,height,data:new Uint8ClampedArray(width*height*4)}));
(async()=>{
 const assets=path.join(root,'assets');fs.mkdirSync(assets,{recursive:true});
 const source='C:/Users/10790/.codex/generated_images/01a1456f-99e8-7762-89e0-7752d34cf645/exec-90935092-6961-4a1c-9746-826ac7f921b5.png';
 fs.copyFileSync(source,path.join(assets,'GreetingPalm-imagegen.png'));
 // Editable vector masks belong to the Cubism rig; the generated hand artwork is untouched.
 const outline='M350 1355 L354 1180 Q250 1090 202 940 Q145 812 114 632 Q101 576 137 575 Q202 576 246 682 L289 786 Q310 796 312 720 L317 490 Q320 285 351 221 Q388 151 415 182 Q437 200 425 270 L412 566 Q407 627 429 625 Q445 628 452 559 L500 258 Q529 149 560 117 Q593 101 597 146 Q602 170 589 232 L536 602 Q528 642 549 643 Q563 643 571 603 L666 253 Q686 204 712 214 Q744 225 726 289 L638 646 Q624 700 647 704 Q662 710 685 645 L766 464 Q800 401 825 410 Q853 425 832 478 L728 741 Q681 878 649 1000 L611 1124 L603 1355 Z';
 const handMask=`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><path fill="white" d="${outline}"/></svg>`;
 fs.writeFileSync(path.join(assets,'GreetingPalm-contour.svg'),handMask);
 const softMask='<svg xmlns="http://www.w3.org/2000/svg" width="1086" height="1448"><defs><filter id="edge" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="3"/></filter></defs><path fill="white" filter="url(#edge)" d="M513 530 L645 530 L652 562 L742 548 L790 514 L820 550 L826 655 L792 715 L699 717 L632 685 L606 639 L513 623 Z"/></svg>';
 fs.writeFileSync(path.join(assets,'Underarm-soft-mask.svg'),softMask);
 async function layer(name,input,w,h,left,top){
  const {data,info}=await sharp(input).resize(w,h).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  return {name,left,top,right:left+w,bottom:top+h,imageData:{width:info.width,height:info.height,data:new Uint8ClampedArray(data)}};
 }
 const children=[await layer('GreetingPalmV02',source,108,162,576,457),await layer('GreetingPalmContourV02',Buffer.from(handMask),108,162,576,457),await layer('UnderarmSoftMaskV02',Buffer.from(softMask),1086,1448,0,0)];
 const doc={width:1086,height:1448,children};
 const bytes=psd.writePsdBuffer(doc,{generateThumbnail:false,noBackground:true,trimImageData:true});
 fs.writeFileSync(path.join(assets,'Sofa-v02-local-repairs.psd'),bytes);
 console.log(JSON.stringify({file:path.join(assets,'Sofa-v02-local-repairs.psd'),layers:children.map(x=>x.name),bytes:bytes.length}));
})();
