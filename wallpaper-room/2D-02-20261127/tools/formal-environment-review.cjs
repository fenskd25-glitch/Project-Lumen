const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{execFile}=require('node:child_process');
const root=path.resolve(__dirname,'..'),file=path.join(root,'environment/weather-environment.js'),original=fs.readFileSync(file),out=path.join(root,'environment/evidence');fs.mkdirSync(out,{recursive:true});
const lively='C:/Users/10790/AppData/Local/Programs/Lively Wallpaper/Lively.exe',cli=args=>new Promise((resolve,reject)=>execFile(lively,args,{windowsHide:true},error=>error?reject(error):resolve()));
let finished=false;async function finish(){if(finished)return;finished=true;clearTimeout(timeout);fs.writeFileSync(file,original);await cli(['setwp','--file','reload','--monitor','1']);server.close();}
const server=http.createServer(async(req,res)=>{
 if(req.headers.origin==='http://127.0.0.1:58133'){res.setHeader('Access-Control-Allow-Origin',req.headers.origin);res.setHeader('Access-Control-Allow-Headers','Content-Type');}
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 if(req.method!=='POST'||req.url!=='/report'){res.writeHead(404);res.end();return;}
 const chunks=[];for await(const c of req)chunks.push(c);const value=JSON.parse(Buffer.concat(chunks).toString());fs.writeFileSync(path.join(out,'native-integration.json'),JSON.stringify(value,null,2));console.log(JSON.stringify(value));
 await cli(['screenshot','--file',path.join(out,'formal-live.jpg'),'--monitor','1']);res.end('ok');await finish();
});
const timeout=setTimeout(()=>{console.error('Native integration observation timed out');void finish();},45000);
server.listen(58135,'127.0.0.1',async()=>{
 const observe=async()=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const deadline=performance.now()+24000;while(!(window.heheEnvironment?.snapshot().ready&&window.heheScene&&window.heheMusicEngine&&window.heheLive2D?.ready)&&performance.now()<deadline)await wait(100);
  const report={isLively:!!window.chrome?.webview,state:window.heheScene?.getState(),environment:window.heheEnvironment?.snapshot(),ambience:window.heheAmbience?.snapshot(),rain:window.heheRain?.getState(),model:window.heheLive2D?.ready,parametersA:window.heheLive2D?.parameters(),nativeMusic:!!document.querySelector('script[src="radio/native.js"]'),ttsOwner:document.querySelector('script[src*="58134/speech-lipsync.js"]')?.src,previewScripts:!!document.querySelector('script[src*="preview-control"],script[src*="preview-bridge"]'),previewMenu:!!document.getElementById('candidate-weather-controls')};
  const actor=document.getElementById('actor'),bubble=document.getElementById('bubble'),r=actor.getBoundingClientRect(),x=r.x+r.width*.5,y=r.y+r.height*.2;
  actor.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:x,clientY:y}));await wait(400);report.actorBubble=!bubble.hidden;
  document.getElementById('close-bubble').click();await wait(200);document.getElementById('book').click();await wait(400);report.bookBubble=!bubble.hidden;report.singleBubble=document.querySelectorAll('#bubble').length===1;document.getElementById('close-bubble').click();await wait(200);
  document.getElementById('radio-hit').click();report.radioBubble=!document.getElementById('radio-bubble').hidden;
  const music=window.heheMusicEngine;report.musicBefore=music.snapshot();if(!report.musicBefore.playing)music.control('play');await wait(1500);report.musicDuring=music.snapshot();await wait(700);report.musicLater=music.snapshot();if(!report.musicBefore.playing)music.control('pause');window.heheRadio.close();
  report.parametersB=window.heheLive2D.parameters();report.finalState=window.heheScene.getState();
  await fetch('http://127.0.0.1:58135/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(report)});
 };
 fs.writeFileSync(file,original.toString()+`\nif(window.chrome?.webview)void (${observe.toString()})();\n`);await cli(['setwp','--file','reload','--monitor','1']);console.log('Native formal integration observation started');
});
