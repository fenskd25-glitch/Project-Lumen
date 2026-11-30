const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const profile=path.join(root,'run','inspection-edge'),portfile=path.join(profile,'DevToolsActivePort');
 const child=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore',windowsHide:true});
 let tabs;
 for(let i=0;i<80;i++){try{const port=fs.readFileSync(portfile,'utf8').split(/\r?\n/)[0];tabs=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());if(tabs.some(t=>t.type==='page'))break;}catch{}await wait(100);}
 if(!tabs)throw Error('Inspection browser did not expose its current debug port.');
 const ws=new WebSocket(tabs.find(x=>x.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});let seq=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.j(Error(JSON.stringify(m.error))):p.r(m.result);}};
 const send=(method,params={})=>new Promise((r,j)=>{let id=++seq;pending.set(id,{r,j});ws.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 try{
  await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:'http://127.0.0.1:58142/'+(process.argv[2]||'pose-review.html')});
  for(let i=0;i<150;i++){await wait(150);let state=await run('({done:window.reviewDone,error:window.reviewError})');if(state.error)throw Error(state.error);if(state.done)break;}
  fs.writeFileSync(path.join(root,'evidence',process.argv[3]||'probe-native-sheet.png'),Buffer.from((await send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  console.log(JSON.stringify(await run('({done:window.reviewDone,error:window.reviewError,ready:window.heheLive2D?.ready})')));
 }finally{await send('Browser.close').catch(()=>{});ws.close();child.unref();}
})().catch(e=>{console.error(e);process.exitCode=1;});
