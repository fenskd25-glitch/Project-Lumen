const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const sharp=require('../../sofa-motion-candidate-v02/tools/image-io/node_modules/sharp');
const root=path.resolve(__dirname,'..'),work=path.join(root,'work-cuff-volume'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+path.join(work,'evidence/bake-profile'),'--no-first-run','about:blank'],{stdio:'ignore',windowsHide:true});
 await sleep(1200);const port=fs.readFileSync(path.join(work,'evidence/bake-profile/DevToolsActivePort'),'utf8').split(/\r?\n/)[0];const tabs=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json());
 const ws=new WebSocket(tabs.find(x=>x.type==='page').webSocketDebuggerUrl);await new Promise((a,b)=>{ws.onopen=a;ws.onerror=b});let n=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data),q=pending.get(m.id);if(q){pending.delete(m.id);m.error?q.reject(m.error):q.resolve(m.result)}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++n;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
 try{
  await send('Page.navigate',{url:JSON.parse(fs.readFileSync(path.join(root,'runtime.json'),'utf8')).url+'?cuff'});for(let i=0;i<80;i++){const x=await run('({ready:!!window.poseReady,error:window.poseError})');if(x.error)throw Error(x.error);if(x.ready)break;await sleep(100)}
  const A=JSON.parse(fs.readFileSync(path.join(root,'poses.json'),'utf8')).poses.A;
  const g=await run(`(()=>{renderPose(${JSON.stringify(A)});const c=poseModel.internalModel.coreModel,d=c._model.drawables,i=d.ids.indexOf('ArtMeshImage_3');return {vertices:Array.from(poseModel.internalModel.getDrawableVertices(i)),uv:Array.from(d.vertexUvs[i]),indices:Array.from(d.indices[i])}})()`);
  const config=JSON.parse(fs.readFileSync(path.join(work,'runtime/GuQingHe-Sofa-v07-cuff-depth.model3.json'),'utf8'));
  const a=await sharp(path.join(work,'runtime',config.FileReferences.Textures[0])).ensureAlpha().raw().toBuffer({resolveWithObject:true}),s=await sharp(path.join(work,'assets/Forearm-cuff-volume.png')).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const roughX=Math.floor(Math.min(...g.uv.filter((_,i)=>i%2===0))*a.info.width),roughY=Math.floor((1-Math.max(...g.uv.filter((_,i)=>i%2===1)))*a.info.height),samples=[[100,110],[160,100],[180,140]];let best={error:Infinity};
  for(let y=Math.max(0,roughY-10);y<=roughY+10;y++)for(let x=Math.max(0,roughX-10);x<=roughX+10;x++){let error=0;for(const [xx,yy]of samples){const si=(yy*202+xx)*4,ai=((y+yy)*a.info.width+x+xx)*4;for(let c=0;c<3;c++)error+=Math.abs(a.data[ai+c]-s.data[si+c]);}if(error<best.error)best={x,y,error};}
  if(best.error>24)throw Error('Atlas/source placement mismatch: '+JSON.stringify(best));
  const uv=g.uv.map((v,i)=>i%2?((1-v)*a.info.height-best.y)/183:(v*a.info.width-best.x)/202);
  const png=await run(`(async()=>{const texture=await new Promise((resolve,reject)=>{const t=PIXI.Texture.from('work-cuff-volume/assets/Cuff-front-lip.png');if(t.baseTexture.valid)resolve(t);else{t.baseTexture.once('loaded',()=>resolve(t));t.baseTexture.once('error',reject)}});const app=new PIXI.Application({width:1086,height:1448,backgroundAlpha:0,antialias:true,preserveDrawingBuffer:true,autoStart:false});const mesh=new PIXI.SimpleMesh(texture,new Float32Array(${JSON.stringify(g.vertices)}),new Float32Array(${JSON.stringify(uv)}),new Uint16Array(${JSON.stringify(g.indices)}),PIXI.DRAW_MODES.TRIANGLES);app.stage.addChild(mesh);app.renderer.render(app.stage);const png=app.view.toDataURL('image/png');app.destroy(true,{children:true,texture:false,baseTexture:false});return png})()`);
  const full=Buffer.from(png.split(',')[1],'base64'),trim=await sharp(full).trim().toBuffer({resolveWithObject:true});fs.writeFileSync(path.join(work,'assets/Cuff-front-lip-native-rest.png'),trim.data);
  const placement={left:-trim.info.trimOffsetLeft,top:-trim.info.trimOffsetTop,width:trim.info.width,height:trim.info.height,atlas:best,method:'Native forearm triangles and UVs; rest pose only, artwork extracted for a local overlay'};fs.writeFileSync(path.join(work,'assets/front-lip-native-placement.json'),JSON.stringify(placement,null,2));console.log(JSON.stringify(placement));
 }finally{await send('Browser.close').catch(()=>{});ws.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
