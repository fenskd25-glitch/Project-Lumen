const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{spawn}=require('node:child_process');
const project='E:/dhs提示词/wallpaper-room/2D-02-20261127',root=path.join(project,'A-reading-head-angle-candidate-v02');
const wait=ms=>new Promise(r=>setTimeout(r,ms)),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png','.moc3':'application/octet-stream'};
const server=http.createServer((req,res)=>{const f=path.join(project,decodeURIComponent(new URL(req.url,'http://localhost').pathname));fs.readFile(f,(e,b)=>{if(e){res.writeHead(404).end();return;}res.setHeader('Content-Type',mime[path.extname(f)]||'application/octet-stream');res.end(b);});});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/A-reading-head-angle-candidate-v02/preview.html';
 const profile=path.join(root,'work/headless-review');fs.mkdirSync(profile,{recursive:true});
 const child=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--disable-background-timer-throttling','--disable-renderer-backgrounding','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore',windowsHide:true});
 let tabs;for(let i=0;i<80;i++){try{const p=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split(/\r?\n/)[0];tabs=await fetch('http://127.0.0.1:'+p+'/json/list').then(r=>r.json());if(tabs.some(t=>t.type==='page'))break;}catch{}await wait(100);}
 const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});let seq=0;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.j(Error(JSON.stringify(m.error))):p.r(m.result);}};
 const send=(method,params={})=>new Promise((r,j)=>{const id=++seq;pending.set(id,{r,j});ws.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value};
 try{
  await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1710,height:866,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url});
  for(let i=0;i<150;i++){await wait(120);const s=await run('({ready:window.angleReview?.ready,error:window.angleReviewError})');if(s.error)throw Error(s.error);if(s.ready)break;}
  const ready=await run('({ready:window.angleReview?.ready,models:window.angleReview?.models.map(x=>({width:x.m.width,height:x.m.height,parameters:x.m.internalModel.coreModel._parameterIds}))})');console.log(JSON.stringify(ready));if(!ready.ready)throw Error('Model not ready');
  for(const [tag,v]of[['minus30',-30],['zero',0],['plus30',30]]){
   await run('angleReview.render('+v+')');fs.writeFileSync(path.join(root,'evidence/SDK-compare-'+tag+'.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  }
  if(process.argv.includes('--movie')){
   await run(fs.readFileSync(path.join(root,'work/record-browser.js'),'utf8'));
   const data=await run('recordTurn()');fs.writeFileSync(path.join(root,'evidence/head-turn-compare.webm'),Buffer.from(data.split(',')[1],'base64'));console.log('movie saved');
  }
  fs.writeFileSync(path.join(root,'evidence/sdk-review.json'),JSON.stringify({at:new Date().toISOString(),source:'Actual exported v01 and v02 MOC3',renderer:'Existing pixi-live2d-display / Cubism Core',...ready},null,2));
 }finally{await send('Browser.close').catch(()=>{});ws.close();server.close();child.unref();}
})().catch(e=>{console.error(e.message);server.close();process.exitCode=1});

