window.recordTurn=async()=>{
const c=document.createElement('canvas');c.width=1680;c.height=768;const ctx=c.getContext('2d'),parts=[];
const media=new MediaRecorder(c.captureStream(30),{mimeType:'video/webm;codecs=vp9',videoBitsPerSecond:7000000});
media.ondataavailable=e=>parts.push(e.data);const stopped=new Promise(r=>media.onstop=r);media.start();const start=performance.now();
await new Promise(resolve=>{function draw(now){
 const elapsed=(now-start)/1000,v=-30*Math.sin(Math.min(elapsed,8)/8*Math.PI*2);angleReview.render(v);
 ctx.fillStyle='#26232b';ctx.fillRect(0,0,c.width,c.height);ctx.font='19px Microsoft YaHei';ctx.fillStyle='#eedfeb';ctx.fillText('v01 · 原头部 X 形态',12,26);ctx.fillText('v02 · 颈部、头壳与发根联动',852,26);
 ctx.drawImage(angleReview.canvas,0,40);
 ctx.font='15px Microsoft YaHei';ctx.fillText('实际 MOC3 · ParamAngleX '+v.toFixed(1)+' · 同取景 / 同倍率',12,760);
 if(elapsed<8)requestAnimationFrame(draw);else resolve();
}requestAnimationFrame(draw);});
media.stop();await stopped;return await new Promise(r=>{const reader=new FileReader();reader.onload=()=>r(reader.result);reader.readAsDataURL(new Blob(parts,{type:'video/webm'}));});
};
