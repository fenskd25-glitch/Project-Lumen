const fs=require('node:fs'),path=require('node:path');
const sharp=require('../../sofa-motion-candidate-v02/tools/image-io/node_modules/sharp');
const root=path.resolve(__dirname,'..'),work=path.join(root,'work-cuff-volume');
(async()=>{
 await sharp(path.join(work,'assets/cuff-volume-imagegen.png')).resize(808,732).png().toFile(path.join(work,'evidence/generated-cuff-alignment.png'));
 const w=990,h=780;let g=`<svg width="${w}" height="${h}">`;
 for(let x=500;x<=665;x+=10)g+=`<path d="M ${(x-500)*6} 0 V ${h}" stroke="#10e3ff" opacity=".4"/><text x="${(x-500)*6+2}" y="18" fill="blue" font-size="14">${x}</text>`;
 for(let y=515;y<=645;y+=10)g+=`<path d="M 0 ${(y-515)*6} H ${w}" stroke="#10e3ff" opacity=".4"/><text x="2" y="${(y-515)*6+15}" fill="blue" font-size="14">${y}</text>`;
 g+='</svg>';
 await sharp(path.join(root,'assets/292a5b78c5bfde0fa923b369d1609e7d2b13dfc0091be2e7c880ac88e90df50e-716x1415.png')).extract({left:349,top:496,width:165,height:130}).resize(w,h).composite([{input:Buffer.from(g)}]).png().toFile(path.join(work,'evidence/reading-hand-grid.png'));
 const original=await sharp(path.join(root,'assets/BodyFaceOriginal-upperarm-separated.png')).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const handPath='M530 543 Q529 540 540 540 C556 539 568 543 581 546 L582 535 C604 540 614 550 625 565 C635 577 641 584 640 598 C639 609 634 618 626 625 C602 619 579 610 552 596 Q538 590 536 585 Q534 582 540 582 L573 595 C551 585 529 582 523 575 Q521 572 522 571 Q524 569 530 570 L578 582 C550 573 523 573 519 567 Q517 565 518 561 Q520 558 527 559 C542 558 567 560 585 565 C574 558 541 557 533 550 Q529 547 530 543 Z';
 const handSvg=Buffer.from(`<svg width="716" height="1415"><g transform="translate(-151,-19)"><path d="${handPath}" fill="white"/></g></svg>`);
 const clearSvg=Buffer.from(`<svg width="716" height="1415"><g transform="translate(-151,-19)" fill="white"><path d="${handPath}" stroke="white" stroke-width="1.4"/><path d="M633 563 L655 579 L650 623 L622 643 L606 630 L607 611 L616 592 L622 575 Z"/></g></svg>`);
 const hm=await sharp(handSvg).ensureAlpha().extractChannel(3).raw().toBuffer(),cm=await sharp(clearSvg).ensureAlpha().extractChannel(3).raw().toBuffer();
 const oldArmAlpha=await sharp(path.join(root,'assets/b04af938dfba03adc55ad9a98243df810533aad0199399f24983016f6346b485-202x183.png')).ensureAlpha().extractChannel(3).raw().toBuffer();
 for(let y=0;y<183;y++)for(let x=0;x<202;x++){let a=0;for(let yy=Math.max(0,y-2);yy<=Math.min(182,y+2);yy++)for(let xx=Math.max(0,x-2);xx<=Math.min(201,x+2);xx++)a=Math.max(a,oldArmAlpha[yy*202+xx]);const k=(y+520-19)*716+x+609-151;cm[k]=Math.max(cm[k],a);}
 const hand=Buffer.from(original.data),body=Buffer.from(original.data);for(let i=0;i<hm.length;i++){hand[i*4+3]=Math.round(hand[i*4+3]*hm[i]/255);if(!hand[i*4+3])hand[i*4]=hand[i*4+1]=hand[i*4+2]=0;body[i*4+3]=Math.round(body[i*4+3]*(1-cm[i]/255));}
 const raw={width:716,height:1415,channels:4};
 await sharp(body,{raw}).png().toFile(path.join(work,'assets/BodyFace-cuff-and-hand-separated.png'));
 const cleanPatch=await sharp(path.join(root,'assets/f06f15490c7423a8032becdbff10089dcb8c65bd9f1a4b0d8ed9dc17b3d5a81d-340x233.png')).ensureAlpha().raw().toBuffer();
 for(let y=0;y<233;y++)for(let x=0;x<340;x++){const j=(y*340+x)*4,k=(y+498-19)*716+x+501-151;cleanPatch[j+3]=Math.round(cleanPatch[j+3]*cm[k]/255);if(!cleanPatch[j+3])cleanPatch[j]=cleanPatch[j+1]=cleanPatch[j+2]=0;}
 await sharp(cleanPatch,{raw:{width:340,height:233,channels:4}}).png().toFile(path.join(work,'assets/Fixed-arm-underpaint.png'));
 const handBounds={left:512,top:532,width:136,height:96};
 await sharp(hand,{raw}).extract({left:handBounds.left-151,top:handBounds.top-19,width:handBounds.width,height:handBounds.height}).png().toFile(path.join(work,'assets/ReadingHand-original-pixels.png'));
 const old=await sharp(path.join(root,'assets/b04af938dfba03adc55ad9a98243df810533aad0199399f24983016f6346b485-202x183.png')).ensureAlpha().raw().toBuffer();
 const gen=await sharp(path.join(work,'assets/cuff-volume-imagegen.png')).resize(202,183).ensureAlpha().raw().toBuffer();
 const sleeve=Buffer.from(old);
 const ramp=(v,a,b)=>Math.max(0,Math.min(1,(v-a)/(b-a)));
 for(let y=0;y<183;y++)for(let x=0;x<202;x++){const i=(y*202+x)*4,t=ramp(y,35,43)*(1-ramp(y,125,139))*(1-ramp(x,39,60));if(!t)continue;const a=old[i+3]/255,b=gen[i+3]/255,c=a*(1-t)+b*t;for(let k=0;k<3;k++)sleeve[i+k]=c?Math.round((old[i+k]*a*(1-t)+gen[i+k]*b*t)/c):0;sleeve[i+3]=Math.round(c*255);}
 const cavitySvg=Buffer.from('<svg width="202" height="183"><defs><radialGradient id="inside" cx="35%" cy="45%" r="80%"><stop stop-color="#75556d"/><stop offset="1" stop-color="#a7839b"/></radialGradient></defs><path d="M22 54 C28 67 26 86 17 102 Q9 112 0 114 L0 56 Q11 48 22 54 Z" fill="url(#inside)"/></svg>');
 const cavity=await sharp(cavitySvg).ensureAlpha().raw().toBuffer();
 for(let i=0;i<202*183;i++){const j=i*4,a=sleeve[j+3]/255,b=cavity[j+3]/255*(1-a),c=a+b;for(let k=0;k<3;k++)sleeve[j+k]=c?Math.round((sleeve[j+k]*a+cavity[j+k]*b)/c):0;sleeve[j+3]=Math.round(c*255);}
 await sharp(sleeve,{raw:{width:202,height:183,channels:4}}).png().toFile(path.join(work,'assets/Forearm-cuff-volume.png'));
 const lipPath='M22 51 C33 54 36 68 32 85 C27 103 17 114 7 118 L1 114 C14 110 21 99 25 82 C29 66 28 57 21 55 Z';
 const lipMask=await sharp(Buffer.from(`<svg width="202" height="183"><path d="${lipPath}" fill="white"/></svg>`)).ensureAlpha().extractChannel(3).raw().toBuffer();
 const lip=Buffer.from(sleeve);for(let i=0;i<lipMask.length;i++){lip[i*4+3]=Math.round(lip[i*4+3]*lipMask[i]/255);if(!lip[i*4+3])lip[i*4]=lip[i*4+1]=lip[i*4+2]=0;}
 await sharp(lip,{raw:{width:202,height:183,channels:4}}).png().toFile(path.join(work,'assets/Cuff-front-lip.png'));
 const ah=await sharp(path.join(work,'assets/ReadingHand-original-pixels.png')).trim().toBuffer({resolveWithObject:true});
 const placement={handFileBounds:handBounds,handTrim:{left:handBounds.left-ah.info.trimOffsetLeft,top:handBounds.top-ah.info.trimOffsetTop,width:ah.info.width,height:ah.info.height},forearmSource:{left:609,top:520,width:202,height:183},handPath,lipPath,cuffEditRegion:{x:[0,60],y:[35,139]},source:'Existing hand pixels; generated cuff opening only, original outer sleeve pixels retained'};
 fs.writeFileSync(path.join(work,'assets/placement.json'),JSON.stringify(placement,null,2));
 console.log(JSON.stringify(placement));
})();
