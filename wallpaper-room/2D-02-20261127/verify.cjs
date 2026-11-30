const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const root=__dirname,evidence=path.join(root,'evidence'),pause=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 const runtime=JSON.parse(fs.readFileSync(path.join(root,'run/runtime.json'))),profile=path.join(evidence,'edge-verify-'+Date.now());
 const child=spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore'});
 const portFile=path.join(profile,'DevToolsActivePort');for(let n=0;n<100&&!fs.existsSync(portFile);n++)await pause(100);
 const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0],tabs=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
 const tab=tabs.find(x=>x.type==='page'),ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
 let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const v=JSON.parse(e.data);if(v.id&&pending.has(v.id)){const q=pending.get(v.id);pending.delete(v.id);v.error?q.reject(Error(JSON.stringify(v.error))):q.resolve(v.result);}if(v.method==='Runtime.exceptionThrown')errors.push(v.params.exceptionDetails.text);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const v=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(v.exceptionDetails)throw Error(JSON.stringify(v.exceptionDetails));return v.result.value;};
 const screenshot=async name=>{const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(evidence,(process.argv.includes('--bubble')?'气泡-':'')+name),Buffer.from(shot.data,'base64'));};
 const click=async selector=>{const p=await evaluate(`(()=>{const b=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};})()`);await send('Input.dispatchMouseEvent',{type:'mousePressed',...p,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',...p,button:'left',clickCount:1});await pause(250);};
 try{
 await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:runtime.url});
 for(let n=0;n<100;n++){await pause(100);if(await evaluate('!!window.heheScene && [...document.images].every(i=>i.complete&&i.naturalWidth>0)'))break;}
 const initial=await evaluate('window.heheScene.getState()');
 const images=await evaluate(`Object.fromEntries([...document.images].map(i=>[i.id,{size:[i.naturalWidth,i.naturalHeight],loaded:i.complete&&i.naturalWidth>0}]))`);
 assert(Object.values(images).every(i=>i.loaded));
 const alpha=await evaluate(`(()=>{const i=document.getElementById('reading-pose'),c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let transparent=0,visible=0,x0=c.width,y0=c.height,x1=0,y1=0;for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){const a=d[(y*c.width+x)*4+3];if(!a)transparent++;else if(a>16){visible++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}}return {transparent,visible,bounds:[x0,y0,x1,y1]};})()`);
 assert(alpha.transparent>0);await screenshot('01-实际预览-工具.png');
 await evaluate('document.body.classList.add("quiet")');await screenshot('02-实际预览-全景.png');await evaluate('document.body.classList.remove("quiet")');
 let flow={tested:false};
 if(process.argv.includes('--bubble')){
  let submissions=0;await send('Network.enable');ws.addEventListener('message',event=>{const v=JSON.parse(event.data);if(v.method==='Network.requestWillBeSent'&&v.params.request.url.endsWith('/message'))submissions++;});
  for(const selector of ['#open-reader','#desk-notebook','#actor']){
   await click(selector);assert.equal(await evaluate('document.getElementById("bubble").hidden'),false);assert.equal(await evaluate('document.querySelector("#reader")'),null);assert.equal((await evaluate('window.heheScene.getState()')).dialogue.inline,true);await click('#close-bubble');
  }
  await click('#open-reader');await send('Input.insertText',{text:'中文输入草稿，不发送'});await click('#close-bubble');await click('#open-reader');assert.equal(await evaluate('document.getElementById("message").value'),'中文输入草稿，不发送');
  await evaluate('document.getElementById("message").value=""');await screenshot('05-输入框.png');assert.equal(submissions,0);await click('#close-bubble');assert.equal((await evaluate('window.heheScene.getState()')).page,initial.page);
  flow={tested:true,inlineBubble:true,bookPanelRemoved:true,entryPoints:3,draftRetained:true,userSubmissions:submissions,readingPositionRetained:true};
 }
 if(process.argv.includes('--flow')){
  await click('#open-reader');await click('#next-page');await click('#next-page');assert.equal((await evaluate('window.heheScene.getState()')).page,2);
  await click('#close-reader');await click('#open-dialog');
  for(let n=0;n<40;n++){await pause(100);if((await evaluate('window.heheScene.getState()')).paused)break;}
  const dialog=await evaluate('window.heheScene.getState()');assert.equal(dialog.paused,true);assert.equal(dialog.page,2);await pause(600);await screenshot('03-实际预览-抬眼.png');
  await click('#resume');for(let n=0;n<30;n++){await pause(100);if(!(await evaluate('window.heheScene.getState()')).paused)break;}
  const resumed=await evaluate('window.heheScene.getState()');assert.equal(resumed.paused,false);assert.equal(resumed.page,2);
  await send('Page.reload');await pause(1200);const reloaded=await evaluate('window.heheScene.getState()');assert.equal(reloaded.page,2);assert.equal(reloaded.bookId,initial.bookId);
  await click('#open-reader');await screenshot('04-实际预览-正文恢复.png');
  await click('#previous-page');await click('#previous-page');await click('#close-reader');
  flow={tested:true,actualNotebookOpened:dialog.notebook.visible,dialogPage:dialog.page,resumedPage:resumed.page,reloadedPage:reloaded.page,bookId:reloaded.bookId,readingUnderstanding:false};
 }
 assert.deepEqual(errors,[]);
 const audit=fs.readFileSync(path.join(root,'run/audit.jsonl'),'utf8').trim().split('\n').map(s=>JSON.parse(s));
 const result={at:new Date().toISOString(),url:runtime.url,viewport:[1920,1080],initial,images,actorAlpha:alpha,flow,errors,userSubmissions:audit.filter(x=>x.type==='user_submit').length,live2d:false,weatherConnected:false};
 fs.writeFileSync(path.join(evidence,process.argv.includes('--bubble')?'气泡验收.json':process.argv.includes('--flow')?'验收.json':'画面核对.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{await send('Browser.close').catch(()=>{});ws.close();child.unref();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
