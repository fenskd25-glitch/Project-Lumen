const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const root=__dirname,out=path.join(root,'evidence'),pause=ms=>new Promise(r=>setTimeout(r,ms));
async function hostSnapshot(){
 const tokenFile=path.join(process.env.DSH_HOME||'E:\\zhengshi,live2d_pet\\whale-deployment\\data','dsh-live2d-pet-desktop.json');
 const {token}=JSON.parse(fs.readFileSync(tokenFile,'utf8'));
 const r=await fetch((process.env.P0B_HOST_ORIGIN||'http://127.0.0.1:3080')+'/dsh-pet/state',{headers:{'X-DSH-Pet-Desk':token}});
 assert(r.ok,'Host state unavailable');const s=await r.json();
 return {sessionId:s.sessionId,status:s.status};
}
async function main(){
 const runtime=JSON.parse(fs.readFileSync(path.join(root,'run/runtime.json'))),before=await hostSnapshot();
 assert(before.sessionId,'Primary session missing');assert(before.status!=='running','Primary session is working');
 const profile=path.join(out,'edge-interaction-'+Date.now());
 const child=spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore'});
 const portFile=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(portFile);i++)await pause(100);
 const port=fs.readFileSync(portFile,'utf8').split(/\r?\n/)[0],tabs=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
 const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let seq=0;const pending=new Map(),errors=[],events=[],requests=[],responses=[];
 ws.onmessage=e=>{const v=JSON.parse(e.data);if(v.id&&pending.has(v.id)){const p=pending.get(v.id);pending.delete(v.id);v.error?p.j(Error(JSON.stringify(v.error))):p.r(v.result);}
  if(v.method==='Runtime.exceptionThrown')errors.push(v.params.exceptionDetails);
  if(v.method==='Network.eventSourceMessageReceived'){try{const m=JSON.parse(v.params.data);if(['assistant','turn-start','turn-end'].includes(m.t))events.push(m);}catch{}}
  if(v.method==='Network.requestWillBeSent'&&v.params.request.url.endsWith('/action'))requests.push(JSON.parse(v.params.request.postData||'{}'));
  if(v.method==='Network.responseReceived'&&v.params.response.url.endsWith('/message'))responses.push({requestId:v.params.requestId,status:v.params.response.status});
 };
 const send=(method,params={})=>new Promise((r,j)=>{const id=++seq;pending.set(id,{r,j});ws.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const click=async(x,y)=>{await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});await pause(250);};
 const clickElement=async id=>{const p=await run(`(()=>{const r=document.getElementById(${JSON.stringify(id)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);await click(p.x,p.y);};
 const shot=async name=>{const s=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name),Buffer.from(s.data,'base64'));};
 const report={at:new Date().toISOString(),url:runtime.url,before,checks:[],turns:[],errors};
 const check=(name,value)=>{report.checks.push({name,passed:!!value});assert(value,name);};
 async function message(entry,text){
  await run('document.getElementById("message").focus()');await send('Input.insertText',{text});const start=Date.now();await clickElement('send');
  let reply='';
  for(let i=0;i<150;i++){
   await pause(1000);reply=await run('document.getElementById("reply").hidden?"":document.getElementById("reply").textContent');
   if(reply.includes('紫藤书签'))break;
   const status=await run('document.getElementById("send-status").textContent');
   if(status&&!['正在发送…','正在回应…'].includes(status))throw Error(status);
  }
  check(entry+'收到真实回复',reply.includes('紫藤书签'));
  for(let i=0;i<30&&!events.some(e=>e.t==='turn-end'&&e.sessionId===before.sessionId&&e.ts>=start);i++){if((await hostSnapshot()).status!=='running')break;await pause(1000);}
  await pause(300);
  report.turns.push({entry,text,reply,elapsedMs:Date.now()-start,sessionId:(await run('window.heheScene.getState()')).host.sessionId});
  await shot(entry==='actor'?'第一阶段-01-人物回复.png':'第一阶段-02-书本回复.png');
  console.log(entry+' real reply received',JSON.stringify({sessionId:report.turns.at(-1).sessionId,characters:reply.length,elapsedMs:report.turns.at(-1).elapsedMs}));
 }
 try{
  await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await send('Emulation.setDeviceMetricsOverride',{width:1920,height:1080,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:runtime.url});
  for(let i=0;i<100;i++){await pause(100);if(await run('!!window.heheScene&&!!window.heheLive2D?.ready'))break;}
  check('原Live2D实例正常加载',await run('window.heheLive2D?.ready===true'));
  check('原主会话已连接',(await run('window.heheScene.getState()')).host.sessionId===before.sessionId);
  if(await run('!document.getElementById("bubble").hidden'))await clickElement('close-bubble');
  for(const [name,x,y] of [['背景',1320,178],['茶几',954,638],['人物透明区',760,214]]){
   await click(x,y);check(name+'不触发',await run('document.getElementById("bubble").hidden'));
  }
  await run('window.__firstBubble=document.getElementById("bubble")');
  const bookRect=await run('(()=>{const r=document.getElementById("book").getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height};})()');
  await click(bookRect.left+2,bookRect.top+2);check('书本多边形外角不触发',await run('document.getElementById("bubble").hidden'));
  await clickElement('book');check('独立书本入口打开气泡',await run('!document.getElementById("bubble").hidden'));
  await send('Input.insertText',{text:'书本入口草稿'});await clickElement('close-bubble');
  await click(986,302);check('人物入口打开同一气泡',await run('document.getElementById("bubble")===window.__firstBubble&&!window.__firstBubble.hidden&&document.querySelectorAll("#bubble").length===1'));
  check('两个入口保留同一输入草稿',await run('document.getElementById("message").value==="书本入口草稿"'));
  await run('document.getElementById("message").value=""');
  console.log('Targeted UI checks passed. Starting two authorized Host turns.');
  await message('actor','禾禾，我们做一个临时对话小测试：这轮的暗号是“紫藤书签”。请用一句话回应，并带上这个暗号；这不是需要长期记住的偏好。');
  await clickElement('close-bubble');await clickElement('book');
  check('书本重开后保留人物入口回复',await run('document.getElementById("reply").textContent.includes("紫藤书签")'));
  await message('book','我改为点书本来找你了。刚才的小测试暗号是什么？只需在一句话里告诉我。');
  report.after=await hostSnapshot();check('前后仍为同一主会话',report.after.sessionId===before.sessionId&&report.turns.every(t=>t.sessionId===before.sessionId));
  report.messageResponses=[];
  for(const r of responses){const b=await send('Network.getResponseBody',{requestId:r.requestId});report.messageResponses.push({status:r.status,...JSON.parse(b.body)});}
  check('两次发送均由原Host接受',report.messageResponses.length===2&&report.messageResponses.every(r=>r.status===200&&r.ok&&r.sessionId===before.sessionId));
  check('两个入口都走原有会话事件流',events.filter(e=>e.t==='assistant'&&e.text?.includes('紫藤书签')&&e.sessionId===before.sessionId).length>=2);
  check('无页面异常',errors.length===0);report.entryActions=requests.filter(r=>r.type==='open-dialog');report.events=events.map(({t,sessionId,turn,messageId,reason})=>({t,sessionId,turn,messageId,reason}));report.passed=true;
  await clickElement('close-bubble');
  console.log(JSON.stringify({passed:report.passed,checks:report.checks.length,turns:report.turns.length,sessionId:before.sessionId,errors:errors.length},null,2));
 }catch(e){report.passed=false;report.failure=e.message;throw e;}
 finally{fs.writeFileSync(path.join(out,'第一阶段-交互闭环验收.json'),JSON.stringify(report,null,2));await send('Browser.close').catch(()=>{});ws.close();child.unref();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
