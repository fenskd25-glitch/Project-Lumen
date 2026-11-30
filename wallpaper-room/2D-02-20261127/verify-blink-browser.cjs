const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const root=__dirname,out=path.join(root,'evidence'),pause=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 const profile=path.join(out,'edge-blink-'+Date.now()),runtime=JSON.parse(fs.readFileSync(path.join(root,'run/runtime.json')));
 const child=spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore'});
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await pause(100);
 const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0],tabs=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json()),ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id&&pending.has(x.id)){const p=pending.get(x.id);pending.delete(x.id);x.error?p.j(Error(JSON.stringify(x.error))):p.r(x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);};
 const send=(method,params={})=>new Promise((r,j)=>{const id=++seq;pending.set(id,{r,j});ws.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 try{
  await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:runtime.url});
  for(let i=0;i<100;i++){await pause(100);if(await run('!!window.heheLive2D?.ready||!!window.heheLive2D?.error'))break;}
  assert(await run('window.heheLive2D.ready'),await run('JSON.stringify(window.heheLive2D)'));
  const info=await run('window.heheLive2D.parameterInfo');
  for(const id of ['ParamEyeLOpen','ParamEyeROpen'])assert.deepEqual(info[id],{min:0,max:1});
  const poses=[];
  for(const [label,value] of [['open',1],['half',.5],['closed',0]]){
   await run('window.heheLive2D.setPose('+JSON.stringify({ParamBreath:0,ParamAngleZ:0,ParamHairL:0,ParamHairR:0,ParamEyeLOpen:value,ParamEyeROpen:value})+')');await pause(250);
   poses.push({label,parameters:await run('window.heheLive2D.parameters()'),geometry:await run('window.heheLive2D.geometry()')});
   const png=await run('window.heheLive2D.capture()');fs.writeFileSync(path.join(out,'浏览器-眨眼-'+label+'.png'),Buffer.from(png.split(',')[1],'base64'));
  }
  assert(new Set(poses.map(p=>p.geometry.checksum)).size===3,'Eye parameters did not deform actual geometry');
  await run('window.heheLive2D.resume()');
  const samples=await run('(async()=>{const data=[];for(let i=0;i<270;i++){data.push(window.heheLive2D.parameters());await new Promise(r=>setTimeout(r,33));}return data;})()');
  const left=samples.map(p=>p.ParamEyeLOpen),difference=Math.max(...samples.map(p=>Math.abs(p.ParamEyeLOpen-p.ParamEyeROpen)));
  assert.equal(Math.min(...left),0);assert.equal(Math.max(...left),1);assert.equal(difference,0);assert.deepEqual(errors,[]);
  const result={at:new Date().toISOString(),parameterInfo:info,poses,natural:{samples:samples.length,min:Math.min(...left),max:Math.max(...left),maxEyeDifference:difference},errors,scope:'Blink only; no dialogue or click regression run'};
  fs.writeFileSync(path.join(out,'自然眨眼-浏览器定向验收.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({loaded:true,parameterInfo:info,geometryChanged:true,natural:result.natural,errors:errors.length},null,2));
 }finally{await send('Browser.close').catch(()=>{});ws.close();child.unref();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
