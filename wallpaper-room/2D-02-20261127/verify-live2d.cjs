const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const root=__dirname,out=path.join(root,'evidence'),pause=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 const runtime=JSON.parse(fs.readFileSync(path.join(root,'run/runtime.json')));
 const profile=path.join(out,'edge-live2d-'+Date.now());
 const child=spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore'});
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await pause(100);
 const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0];
 const tabs=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json()),ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let seq=0;const pending=new Map(),errors=[],resources=[];
 ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id&&pending.has(x.id)){const p=pending.get(x.id);pending.delete(x.id);x.error?p.j(Error(JSON.stringify(x.error))):p.r(x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);if(x.method==='Network.responseReceived')resources.push({url:x.params.response.url,status:x.params.response.status});};
 const send=(method,params={})=>new Promise((r,j)=>{const id=++seq;pending.set(id,{r,j});ws.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const shot=async name=>{const d=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name),Buffer.from(d.data,'base64'));};
 try{
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:runtime.url});
 for(let i=0;i<160;i++){await pause(150);if(await run('!!window.heheLive2D?.ready || !!window.heheLive2D?.error'))break;}
 const status=await run('({ready:window.heheLive2D?.ready,error:window.heheLive2D?.error,source:window.heheLive2D?.source,kind:window.heheLive2D?.kind})');assert(status.ready,JSON.stringify({status,errors}));
 assert.equal(await run('document.querySelectorAll("#actor img").length'),0);
 const probe=async values=>{await run('window.heheLive2D.setPose('+JSON.stringify(values)+')');await pause(300);return run('({parameters:window.heheLive2D.parameters(),geometry:window.heheLive2D.geometry(),frame:window.heheLive2D.frame})');};
 const base={ParamBreath:0,ParamAngleZ:0,ParamHairL:0,ParamHairR:0},samples={base:await probe(base)};
 for(const name of Object.keys(base)){samples[name]=await probe({...base,[name]:1});assert.notEqual(samples[name].geometry.checksum,samples.base.geometry.checksum,name+' did not deform the actual mesh');}
 await run('window.heheLive2D.resume()');await pause(500);await shot('Live2D-01-房间.png');
 await send('Input.dispatchMouseEvent',{type:'mousePressed',x:986,y:302,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:986,y:302,button:'left',clickCount:1});await pause(400);assert.equal(await run('document.getElementById("bubble").hidden'),false);assert.equal(await run('document.querySelector("#reader")'),null);await shot('Live2D-02-气泡.png');
 await run('document.getElementById("close-bubble").click()');await pause(300);
 const data=await run(`(async()=>{const canvas=document.querySelector('#actor canvas'),stream=canvas.captureStream(30),chunks=[];const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp9'});recorder.ondataavailable=e=>chunks.push(e.data);const done=new Promise(r=>recorder.onstop=r);recorder.start();await new Promise(r=>setTimeout(r,7000));recorder.stop();await done;stream.getTracks().forEach(t=>t.stop());const blob=new Blob(chunks,{type:'video/webm'});return await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(blob);});})()`);
 fs.writeFileSync(path.join(out,'Live2D-模型实际播放.webm'),Buffer.from(data.split(',')[1],'base64'));
 assert.deepEqual(errors,[]);
 const result={at:new Date().toISOString(),url:runtime.url,status,viewport:[1920,1080],staticCharacterImages:0,samples,modelResources:resources.filter(r=>r.url.includes('/model/')),errors,inlineBookBubble:true,blinkReady:false,mouthReady:false};
 fs.writeFileSync(path.join(out,'Live2D-实际验收.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({ready:status.ready,kind:status.kind,actualGeometryParameters:Object.keys(samples).slice(1),modelResources:result.modelResources,errors:errors.length,inlineBookBubble:true,recordingSeconds:7},null,2));
 }finally{await send('Browser.close').catch(()=>{});ws.close();child.unref();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
