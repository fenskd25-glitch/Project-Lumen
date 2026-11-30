const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const root=__dirname,out=path.join(root,'evidence'),pause=ms=>new Promise(r=>setTimeout(r,ms));
async function main(){
 const runtime=JSON.parse(fs.readFileSync(path.join(root,'run/runtime.json')));
 const profile=path.join(out,'edge-hit-test-'+Date.now());
 const child=spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','about:blank'],{stdio:'ignore'});
 const file=path.join(profile,'DevToolsActivePort');for(let i=0;i<100&&!fs.existsSync(file);i++)await pause(100);
 const port=fs.readFileSync(file,'utf8').split(/\r?\n/)[0],tabs=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
 const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
 let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const v=JSON.parse(e.data);if(v.id&&pending.has(v.id)){const p=pending.get(v.id);pending.delete(v.id);v.error?p.j(Error(JSON.stringify(v.error))):p.r(v.result);}if(v.method==='Runtime.exceptionThrown')errors.push(v.params.exceptionDetails);};
 const send=(method,params={})=>new Promise((r,j)=>{const id=++seq;pending.set(id,{r,j});ws.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
 const cases=[['面部',986,302,true],['手中书本',926,425,true],['靴子',878,742,true],['矩形左上透明区',760,214,false],['矩形右下透明区',1170,748,false],['前景茶几遮挡处',954,638,false],['沙发',1290,510,false],['书桌本子原热点',300,490,false],['窗外',1320,178,false]];
 const results=[];
 try{
  await send('Runtime.enable');await send('Page.enable');
  for(const [width,height,ratio] of [[1920,1080,1],[1280,720,2/3]]){
   await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:runtime.url});
   for(let i=0;i<100;i++){await pause(100);if(await run('!!window.heheScene&&!!window.heheLive2D?.ready&&[...document.images].every(i=>i.complete)'))break;}
   assert(await run('window.heheLive2D.ready'));
   if(await run('!document.getElementById("bubble").hidden')){await run('document.getElementById("close-bubble").click()');await pause(200);}
   assert.equal(await run('document.querySelector("#open-reader,#open-dialog,#desk-notebook")'),null);
   for(const [name,baseX,baseY,expected] of cases){
    const x=baseX*ratio,y=baseY*ratio;
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});await pause(230);
    const opened=await run('!document.getElementById("bubble").hidden');
    results.push({viewport:[width,height],name,point:[x,y],expected,opened});assert.equal(opened,expected,name+' '+width);
    if(opened){await run('document.getElementById("close-bubble").click()');await pause(180);}
   }
  }
  assert.deepEqual(errors,[]);
  const report={at:new Date().toISOString(),url:runtime.url,checks:results,errors,passed:results.length};
  fs.writeFileSync(path.join(out,'人物轮廓点击验收.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
 }finally{await send('Browser.close').catch(()=>{});ws.close();child.unref();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
