const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const root=__dirname,out=path.join(root,'evidence'),pause=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const profile=path.join(out,'edge-face-'+Date.now());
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
  for(let i=0;i<150&&!await run('!!window.heheLive2D?.ready');i++)await pause(100);
  assert(await run('window.heheLive2D.ready'));
  const info=await run('window.heheLive2D.parameterInfo');
  for(const [id,range] of Object.entries({ParamMouthForm:{min:-1,max:1},ParamBrowForm:{min:0,max:1},ParamGaze:{min:-1,max:1}}))assert.deepEqual(info[id],range);
  const base={ParamBreath:0,ParamAngleZ:0,ParamHairL:0,ParamHairR:0,ParamEyeLOpen:1,ParamEyeROpen:1,ParamMouthOpenY:0,ParamMouthForm:0,ParamBrowForm:0,ParamGaze:0};
  const states={neutral:{},smile:{ParamMouthForm:1},thinking:{ParamBrowForm:1},wry:{ParamMouthForm:-1,ParamBrowForm:.65},book:{ParamGaze:1},room:{ParamGaze:-1},'smile-speaking':{ParamMouthForm:1,ParamMouthOpenY:.8},'smile-blink':{ParamMouthForm:1,ParamEyeLOpen:0,ParamEyeROpen:0},'book-blink':{ParamGaze:1,ParamEyeLOpen:0,ParamEyeROpen:0}};
  const poses=[];
  for(const [label,pose] of Object.entries(states)){
   await run('window.heheLive2D.setPose('+JSON.stringify({...base,...pose})+')');await pause(140);
   poses.push({label,parameters:await run('window.heheLive2D.parameters()'),geometry:await run('window.heheLive2D.geometry()')});
   const png=await run('window.heheLive2D.capture()');fs.writeFileSync(path.join(out,'C-browser-'+label+'.png'),Buffer.from(png.split(',')[1],'base64'));
  }
  assert.equal(new Set(poses.slice(0,4).map(p=>p.geometry.checksum)).size,4);
  assert.notEqual(poses[0].geometry.checksum,poses[4].geometry.checksum);
  assert.notEqual(poses[1].geometry.checksum,poses[6].geometry.checksum);
  assert.notEqual(poses[1].geometry.checksum,poses[7].geometry.checksum);
  const rules=await run('Object.fromEntries(["今天很安静。","我很开心。","让我想想。","唉，真拿你没办法。"].map(text=>[text,window.heheFace.classify(text).name]))');
  assert.deepEqual(Object.values(rules),['neutral','smile','thinking','wry']);
  await run('window.heheLive2D.resume();window.heheFace.setReview({expression:"wry",gaze:"book"})');await pause(1200);
  const transition=await run('(async()=>{window.heheFace.setReview({expression:"smile",gaze:"viewer"});const rows=[];for(let i=0;i<50;i++){rows.push(window.heheLive2D.parameters());await new Promise(r=>setTimeout(r,33));}return rows;})()');
  let maxStep=0;for(let i=1;i<transition.length;i++)maxStep=Math.max(maxStep,Math.abs(transition[i].ParamMouthForm-transition[i-1].ParamMouthForm));
  assert(maxStep<.4,'Abrupt expression transition');assert(transition.at(-1).ParamMouthForm>.97);
  assert.deepEqual(errors,[]);
  fs.writeFileSync(path.join(out,'C-浏览器定向验收.json'),JSON.stringify({at:new Date().toISOString(),info,poses,rules,maxMouthFormStep:maxStep,errors,scope:'Only new expression/gaze geometry and dynamic combinations; no click/chat regression suite'},null,2));
  console.log(JSON.stringify({poses:poses.length,fourExpressionsDistinct:true,rules,maxMouthFormStep:maxStep,errors:errors.length}));
 }finally{await send('Browser.close').catch(()=>{});ws.close();child.unref();}
})().catch(e=>{console.error(e);process.exitCode=1;});
