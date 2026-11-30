const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+path.join(root,'evidence/hand-inspection-profile'),'--no-first-run','about:blank'],{stdio:'ignore',windowsHide:true});
 await sleep(1200);const port=fs.readFileSync(path.join(root,'evidence/hand-inspection-profile/DevToolsActivePort'),'utf8').split(/\r?\n/)[0];
 const tabs=await fetch(`http://127.0.0.1:${port}/json/list`).then(r=>r.json()),ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((a,b)=>{ws.onopen=a;ws.onerror=b});let n=0;const p=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data),q=p.get(m.id);if(q){p.delete(m.id);m.error?q.reject(m.error):q.resolve(m.result)}};const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++n;p.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}))});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
 try{
  await send('Page.navigate',{url:JSON.parse(fs.readFileSync(path.join(root,'runtime.json'),'utf8')).url+'?cuff'});for(let i=0;i<60;i++){if(await run('!!window.poseReady'))break;await sleep(100)}
  const poses=JSON.parse(fs.readFileSync(path.join(root,'poses.json'),'utf8')).poses;
  for(const [pose,hide,name] of [['A',['ArtMeshImage_8'],'cuff-A-depth-no-front-lip.png'],['A',['ArtMeshImage_8','__patchAboveBody'],'cuff-A-fixed-patch.png'],['B',['ArtMeshImage_8','__patchAboveBody'],'cuff-B-fixed-patch.png']]){
   const png=await run(`(()=>{renderPose(${JSON.stringify(poses[pose])});const d=poseModel.internalModel.coreModel._model.drawables;for(const id of ${JSON.stringify(hide)})if(!id.startsWith('__'))d.opacities[d.ids.indexOf(id)]=0;if(${JSON.stringify(hide)}.includes('__patchAboveBody')){let order=Array.from(d.ids).map((id,i)=>({id,i,order:d.renderOrders[i]})).sort((a,b)=>a.order-b.order);const patch=order.find(x=>x.id==='ArtMeshImage_5');order=order.filter(x=>x!==patch);order.splice(order.findIndex(x=>x.id==='ArtMeshLayer')+1,0,patch);order.forEach((x,i)=>{d.renderOrders[x.i]=i});}else if(${JSON.stringify(hide)}.includes('__onlyMask')){for(let i=0;i<d.ids.length;i++){d.opacities[i]=d.ids[i]==='SoftArmMask'?1:0;if(d.ids[i]==='SoftArmMask')d.dynamicFlags[i]|=1}}poseApp.renderer.render(poseApp.stage);return poseApp.view.toDataURL('image/png')})()`);
   fs.writeFileSync(path.join(root,'evidence',name),Buffer.from(png.split(',')[1],'base64'));
  }
  const debug=await run(`(()=>{const c=poseModel.internalModel.coreModel,d=c._model.drawables,i=d.ids.indexOf('SoftArmMask');return {uv:Array.from(d.vertexUvs[i]),vertices:Array.from(c.getDrawableVertices?c.getDrawableVertices(i):d.vertexPositions[i]),flags:d.dynamicFlags[i],texture:d.textureIndices[i]}})()`);fs.writeFileSync(path.join(root,'evidence/mask-debug.json'),JSON.stringify(debug,null,2));
 }finally{await send('Browser.close');ws.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
