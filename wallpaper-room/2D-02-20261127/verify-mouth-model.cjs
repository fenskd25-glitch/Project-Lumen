const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const root=__dirname,out=path.join(root,'evidence'),pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const profile=path.join(out,'edge-mouth-'+Date.now());
 const child=spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','about:blank'],{stdio:'ignore'});
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await pause(100);
 const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0],tabs=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
 const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);
 let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const x=JSON.parse(e.data);if(x.id){const p=pending.get(x.id);pending.delete(x.id);x.error?p.reject(Error(JSON.stringify(x.error))):p.resolve(x.result);}if(x.method==='Runtime.exceptionThrown')errors.push(x.params.exceptionDetails);};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 try{
  await send('Runtime.enable');await send('Page.enable');await send('Page.navigate',{url:'http://127.0.0.1:58133/'});
  for(let i=0;i<100&&!await run('!!window.heheLive2D?.ready');i++)await pause(100);
  assert(await run('window.heheLive2D.ready'));
  assert.deepEqual(await run('window.heheLive2D.parameterInfo.ParamMouthOpenY'),{min:0,max:1});
  const poses=[];
  for(const value of [0,.5,1]){
   await run('window.heheLive2D.setPose('+JSON.stringify({ParamBreath:0,ParamAngleZ:0,ParamHairL:0,ParamHairR:0,ParamEyeLOpen:1,ParamEyeROpen:1,ParamMouthOpenY:value})+')');await pause(200);
   poses.push({value,parameters:await run('window.heheLive2D.parameters()'),geometry:await run('window.heheLive2D.geometry()')});
   const png=await run('window.heheLive2D.capture()');fs.writeFileSync(path.join(out,'浏览器-口型-'+value+'.png'),Buffer.from(png.split(',')[1],'base64'));
  }
  assert.equal(new Set(poses.map(p=>p.geometry.checksum)).size,3,'Mouth does not deform exported geometry');
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'口型模型-定向验收.json'),JSON.stringify({at:new Date().toISOString(),poses,errors},null,2));
  console.log(JSON.stringify({mouthRange:[0,1],distinctGeometry:3,errors:errors.length}));
 }finally{await send('Browser.close').catch(()=>{});ws.close();child.unref();}
})().catch(e=>{console.error(e);process.exitCode=1;});
