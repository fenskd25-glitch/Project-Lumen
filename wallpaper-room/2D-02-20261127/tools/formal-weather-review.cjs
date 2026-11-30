// Bounded integration observation in the existing desktop wallpaper; restores the production entry.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{execFile}=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.join(root,'weather/evidence'),origin='http://127.0.0.1:58133';
const file=path.join(root,'weather/weather-bind.js'),original=fs.readFileSync(file),reports=[];
const lively='C:/Users/10790/AppData/Local/Programs/Lively Wallpaper/Lively.exe';
const cli=args=>new Promise((resolve,reject)=>execFile(lively,args,{windowsHide:true},error=>error?reject(error):resolve()));
let finished=false;
async function finish(){if(finished)return;finished=true;clearTimeout(timeout);fs.writeFileSync(file,original);await cli(['setwp','--file','reload','--monitor','1']);server.close();console.log('Production weather entry restored.');}
const server=http.createServer(async(req,res)=>{
 if(req.headers.origin===origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Headers','Content-Type');}
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 if(req.method!=='POST'||req.headers.origin!==origin){res.writeHead(404);res.end();return;}
 const chunks=[];for await(const c of req)chunks.push(c);const data=JSON.parse(Buffer.concat(chunks).toString());
 if(req.url==='/capture'){await cli(['screenshot','--file',path.join(out,data.name+'.jpg'),'--monitor','1']);res.end('ok');return;}
 if(req.url!=='/report'){res.writeHead(404);res.end();return;}
 reports.push(data);fs.writeFileSync(path.join(out,'formal-Lively-review.json'),JSON.stringify({reports},null,2));console.log(data.label);
 res.end('ok');if(data.label==='finished'||data.label==='error')await finish();
});
const timeout=setTimeout(()=>{console.error('Integration observation timed out');void finish();},65000);
server.listen(58135,'127.0.0.1',async()=>{
 const inspect=async()=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms)),post=(route,data)=>fetch('http://127.0.0.1:58135/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  const capture=name=>post('capture',{name});
  let sample=null,readState;
  try{
   const until=performance.now()+25000;
   while(!(window.rainWeather?.snapshot().ready&&window.heheScene?.getState()?.weather&&window.heheLive2D?.ready&&window.heheMusicEngine)&&performance.now()<until)await wait(100);
   readState=window.heheScene.getState;window.heheScene.getState=()=>{const state=readState();return sample?{...state,weather:sample}:state;};
   const report=(label,extra={})=>post('report',{label,isLively:!!window.chrome?.webview,...window.rainWeather.snapshot(),modelReady:window.heheLive2D?.ready,parameters:window.heheLive2D?.parameters(),...extra});
   await wait(1200);await report('actual-weather');await capture('01-formal-real-weather');
   const bubble=document.getElementById('bubble'),actor=document.getElementById('actor'),book=document.getElementById('book');
   if(!bubble.hidden){document.getElementById('close-bubble').click();await wait(300);}
   const rect=actor.getBoundingClientRect();let point;
   for(const py of [.2,.3,.4]){for(const px of [.5,.4,.6]){const x=rect.x+rect.width*px,y=rect.y+rect.height*py;if(window.heheLive2D.hitTest(x,y)&&document.elementFromPoint(x,y)?.closest('#actor')){point={x,y};break;}}if(point)break;}
   if(!point)throw Error('未找到人物可见点击点');
   actor.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:point.x,clientY:point.y}));await wait(500);
   const actorOpen=!bubble.hidden,actorSession=readState().host.sessionId;
   document.getElementById('close-bubble').click();await wait(300);book.click();await wait(500);
   const bookOpen=!bubble.hidden,bookSession=readState().host.sessionId;
   document.getElementById('close-bubble').click();await wait(300);
   document.getElementById('radio-hit').click();await wait(300);
   const radioOpen=!document.getElementById('radio-bubble').hidden,musicBefore=window.heheMusicEngine.snapshot();
   window.heheRadio.control(musicBefore.playing?'pause':'play');await wait(1800);
   const musicActive=window.heheMusicEngine.snapshot();await wait(900);const musicLater=window.heheMusicEngine.snapshot();
   window.heheRadio.control(musicBefore.playing?'play':'pause');await wait(300);const musicRestored=window.heheMusicEngine.snapshot();window.heheRadio.close();
   await report('interactions',{actorOpen,bookOpen,sameBubble:document.querySelectorAll('#bubble').length===1,sameSession:actorSession===bookSession,radioOpen,musicBefore,musicActive,musicLater,musicRestored});
   const setSample=code=>{sample={status:'integration-sample',source:'controlled-WMO-replay',condition:code===0?'clear':'rain',code,is_day:false,city:'接入检查样本，不代表城市实际降雨',fetched_at:'sample-'+code};};
   setSample(61);await wait(3600);await report('sample-light');await capture('02-formal-sample-light');
   setSample(63);await wait(220);await report('sample-transition');await wait(3600);await report('sample-moderate');
   setSample(65);await wait(3600);await report('sample-heavy');await capture('03-formal-sample-heavy');await wait(1800);await report('sample-heavy-later');
   sample=null;window.heheScene.getState=readState;await wait(7200);await report('finished');
  }catch(error){if(readState)window.heheScene.getState=readState;await post('report',{label:'error',error:String(error),stack:error.stack});}
 };
 fs.writeFileSync(file,original.toString()+`\nif(window.chrome?.webview)void (${inspect.toString()})();\n`);
 console.log('Formal desktop weather integration observation started.');await cli(['setwp','--file','reload','--monitor','1']);
});
