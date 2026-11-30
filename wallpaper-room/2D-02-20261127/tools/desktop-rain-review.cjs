// One bounded observation of the actual desktop rain. No chat or music tests.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{execFile}=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:58133',base='http://127.0.0.1:58135';
const file=path.join(root,'window-rain.js'),original=fs.readFileSync(file);
const lively='C:/Users/10790/AppData/Local/Programs/Lively Wallpaper/Lively.exe';
const cli=args=>new Promise((resolve,reject)=>execFile(lively,args,{windowsHide:true},error=>error?reject(error):resolve()));
let finished=false;
async function finish(){if(finished)return;finished=true;clearTimeout(timeout);fs.writeFileSync(file,original);await cli(['setwp','--file','reload','--monitor','1']);server.close();console.log('Normal dynamic rain entry restored.');}
const server=http.createServer(async(req,res)=>{
 if(req.headers.origin===origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Headers','Content-Type');}
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 if(req.method!=='POST'||req.url!=='/report'||req.headers.origin!==origin){res.writeHead(404);res.end();return;}
 const chunks=[];for await(const c of req)chunks.push(c);const data=JSON.parse(Buffer.concat(chunks).toString());
 for(const [name,label] of [['frameA','A'],['frameB','B']]){const bytes=Buffer.from(data[name].split(',')[1],'base64');fs.writeFileSync(path.join(root,'evidence','Desktop-rain-'+label+'.png'),bytes);data[name+'SHA256']=crypto.createHash('sha256').update(bytes).digest('hex');delete data[name];}
 data.framesDiffer=data.frameASHA256!==data.frameBSHA256;
 fs.writeFileSync(path.join(root,'evidence/Desktop-rain-实测.json'),JSON.stringify(data,null,2));console.log(JSON.stringify(data));
 await cli(['screenshot','--file',path.join(root,'evidence/Desktop-rain-实机.jpg'),'--monitor','1']);res.end('ok');await finish();
});
const timeout=setTimeout(()=>{console.error('Desktop observation timed out');void finish();},45000);
server.listen(58135,'127.0.0.1',async()=>{
 const inspection=async()=>{
  const wait=ms=>new Promise(r=>setTimeout(r,ms));while(!window.heheRain?.getState().ready)await wait(100);await wait(1400);
  const before=window.heheRain.getState(),frameA=window.heheRain.capture();await wait(1800);const after=window.heheRain.getState(),frameB=window.heheRain.capture();
  const s=document.getElementById('scene').getBoundingClientRect(),at=(x,y)=>document.elementFromPoint(s.x+x*s.width/1672,s.y+y*s.height/941)?.id;
  const actor=document.getElementById('actor').getBoundingClientRect(),book=document.getElementById('book').getBoundingClientRect();
  await fetch('http://127.0.0.1:58135/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({isLively:!!window.chrome?.webview,before,after,frameA,frameB,modelReady:window.heheLive2D?.ready,pointerEvents:getComputedStyle(document.getElementById('rain-window')).pointerEvents,targets:{radio:at(495,316),book:document.elementFromPoint(book.x+book.width/2,book.y+book.height/2)?.id,actor:document.elementFromPoint(actor.x+actor.width/2,actor.y+actor.height*.2)?.id}})});
 };
 fs.writeFileSync(file,original.toString()+`\nif(window.chrome?.webview)void (${inspection.toString()})();\n`);
 console.log('Desktop rain observation started.');await cli(['setwp','--file','reload','--monitor','1']);
});
