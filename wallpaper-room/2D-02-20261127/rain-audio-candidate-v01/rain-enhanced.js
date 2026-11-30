// Canvas rain in scene coordinates. One physical input: rainfallMmPerHour.
// Added to the existing PIXI shared ticker; it never handles pointer events.
(()=>{
 const X=680,W=520,H=302,canvas=document.getElementById('rain-window'),ctx=canvas.getContext('2d');
 const mask=document.createElement('canvas');mask.width=W;mask.height=H;const mc=mask.getContext('2d',{willReadFrequently:true});
 const panes=[];
 const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
 // Inset from the actual photographed wooden frames. The left pane follows
 // the curtain edge; warm/green foreground objects are removed below.
 panes.push([[750,0],[772,0],[772,81],[735,81]]);
 panes.push([[732,93],[772,93],[772,183],[702,183],[702,174],[716,164],[721,150],[724,126]]);
 panes.push([[701,196],[772,196],[772,281],[730,281],[730,222],[720,215],[713,205]]);
 for(const [l,r] of [[781,859],[870,970],[1001,1096],[1107,1170]])for(const [t,b] of [[0,81],[93,183],[196,281]])panes.push(rect(l,t,r-l,b-t));
 let target=8,current=8,clock=0,lastDraw=0,frames=0,elapsed=0,ready=false,maskPixels;
 let rng=174213;const random=()=>{rng^=rng<<13;rng^=rng>>>17;rng^=rng<<5;return (rng>>>0)/4294967296;};
 const between=(a,b)=>a+(b-a)*random();
 const drops=Array.from({length:320},()=>newDrop(true)),beads=[];
 function newDrop(initial=false){const layer=random()<.5?0:random()<.68?1:2;return {x:between(704,1180),y:initial?between(-22,302):between(-24,-2),layer,speed:between([36,92,172][layer],[72,150,258][layer]),length:between([2.4,5.5,10][layer],[5.5,11,19][layer]),alpha:between([.08,.13,.2][layer],[.17,.28,.42][layer]),width:between([.45,.55,.75][layer],[.7,.85,1.1][layer]),phase:between(0,Math.PI*2)};}
 const inside=(x,y)=>x>=X&&x<X+W&&y>=0&&y<H&&maskPixels[(Math.floor(y)*W+Math.floor(x-X))*4+3]>220;
 function newBead(){let x,y;do{x=between(718,1168);y=between(8,274);}while(!inside(x,y));return {x,y,startY:y,phase:between(0,Math.PI*2),speed:between(.8,3.2),radius:between(1.3,2.6),trail:between(12,28)};}
 function resize(){const ratio=Math.min(2,devicePixelRatio*document.getElementById('scene').getBoundingClientRect().width/1672);canvas.width=Math.round(W*ratio);canvas.height=Math.round(H*ratio);canvas.dataset.pixelRatio=ratio;}
 async function init(){
  const bg=document.getElementById('background');await bg.decode();
  mc.translate(-X,0);mc.fillStyle='#fff';for(const p of panes){mc.beginPath();mc.moveTo(...p[0]);for(const xy of p.slice(1))mc.lineTo(...xy);mc.closePath();mc.fill();}mc.resetTransform();
  const sample=document.createElement('canvas');sample.width=W;sample.height=H;const sc=sample.getContext('2d',{willReadFrequently:true});sc.drawImage(bg,X,0,W,H,0,0,W,H);
  const pixels=sc.getImageData(0,0,W,H).data,m=mc.getImageData(0,0,W,H);
  for(let y=0;y<H;y++)for(let lx=0;lx<W;lx++){
   const x=lx+X,i=(y*W+lx)*4;
   const foreground=(x<851&&y>=218)||(x>=1038&&y>=197);
   if(foreground&&!(pixels[i+2]>pixels[i]*1.5&&pixels[i+2]>pixels[i+1]*1.2))m.data[i+3]=0;
  }
  mc.putImageData(m,0,0);maskPixels=m.data;
  while(beads.length<28)beads.push(newBead());resize();ready=true;
  PIXI.Ticker.shared.add(tick);document.addEventListener('visibilitychange',()=>{lastDraw=0;});addEventListener('resize',resize);
 }
 function tick(){
  if(document.hidden||!ready)return;const now=performance.now();if(lastDraw&&now-lastDraw<32)return;
  const realDt=lastDraw?(now-lastDraw)/1000:1/30,dt=Math.min(.08,realDt);lastDraw=now;clock+=dt;frames++;elapsed+=realDt;
  current+=(target-current)*(1-Math.exp(-dt/.75));if(target===0&&current<.015)current=0;
  render(dt);
 }
 function render(dt){
  const ratio=Number(canvas.dataset.pixelRatio);ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,canvas.width,canvas.height);if(current===0)return;
  const wet=Math.min(1,Math.log1p(current)/Math.log(31)),n=Math.round(300*Math.pow(wet,1.2));
  ctx.setTransform(ratio,0,0,ratio,-X*ratio,0);
  ctx.fillStyle=`rgba(9,15,34,${wet*.19})`;ctx.fillRect(X,0,W,H);
  const glow=ctx.createLinearGradient(X,0,X+W,H);glow.addColorStop(0,`rgba(141,168,212,${.012*wet})`);glow.addColorStop(.7,'rgba(141,168,212,0)');glow.addColorStop(1,`rgba(170,185,211,${.022*wet})`);ctx.fillStyle=glow;ctx.fillRect(X,0,W,H);
  const wind=5+Math.sin(clock*.23)*3;
  ctx.strokeStyle='rgb(183,206,237)';ctx.lineCap='butt';
  for(let i=0;i<n;i++){
   const d=drops[i],speed=d.speed*(.8+3.2*wet);d.y+=speed*dt;d.x+=(wind+Math.sin(clock*.65+d.phase)*2)*(d.layer+1)*dt;
   if(d.y-d.length>H||d.x>1190)Object.assign(d,newDrop());
   const length=d.length*(.68+.45*wet);ctx.globalAlpha=d.alpha*(.15+.85*Math.sqrt(wet));ctx.lineWidth=d.width;
   ctx.beginPath();ctx.moveTo(d.x-wind*length/speed*(d.layer+1),d.y-length);ctx.lineTo(d.x,d.y);ctx.stroke();
  }
  ctx.globalAlpha=1;const count=Math.round(wet*28);
  for(let i=0;i<count;i++){
   const b=beads[i];b.y+=b.speed*(.25+.75*Math.pow(.5+.5*Math.sin(clock*.65+b.phase),2))*(.6+wet)*dt;
   if(b.y>280||!inside(b.x,b.y))Object.assign(b,newBead());const x=b.x+Math.sin(clock*.35+b.phase)*.5;
   ctx.strokeStyle='rgba(184,211,239,.16)';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(x-.4,b.y-b.trail);ctx.quadraticCurveTo(x+.7,b.y-b.trail*.4,x,b.y);ctx.stroke();
   ctx.fillStyle='rgba(12,24,49,.19)';ctx.beginPath();ctx.ellipse(x+.35,b.y+.55,b.radius,b.radius*1.6,0,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='rgba(211,230,247,.19)';ctx.beginPath();ctx.ellipse(x,b.y,b.radius,b.radius*1.45,0,0,Math.PI*2);ctx.fill();
   ctx.strokeStyle='rgba(221,238,251,.4)';ctx.lineWidth=.55;ctx.beginPath();ctx.ellipse(x-.25,b.y-.3,b.radius*.7,b.radius*1.05,0,Math.PI,Math.PI*1.75);ctx.stroke();
  }
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0);ctx.globalCompositeOperation='source-over';
 }
 const state=()=>{const wet=Math.min(1,Math.log1p(current)/Math.log(31));return {ready,rainfallMmPerHour:target,currentMmPerHour:current,dropCount:Math.round(300*Math.pow(wet,1.2)),beadCount:Math.round(wet*28),outsideDim:wet*.19,fps:elapsed?frames/elapsed:0,beads:beads.slice(0,Math.round(wet*28)).map(b=>({x:b.x,y:b.y})),bounds:{x:X,y:0,width:W,height:H}};};
 window.heheRain={setRainfall(value,{immediate=false}={}){target=Math.max(0,Number(value)||0);if(immediate){current=target;if(ready)render(0);}return state();},getState:state,capture:()=>canvas.toDataURL('image/png'),captureMask:()=>{const m=document.createElement('canvas');m.width=canvas.width;m.height=canvas.height;m.getContext('2d').drawImage(mask,0,0,m.width,m.height);return m.toDataURL('image/png');}};
 init().catch(error=>{console.error('RAIN_INIT',error);window.heheRain.error=error.message;});
})();
