// Bounded acceptance receiver. Runs the existing engine in the actual Lively
// wallpaper, captures Lively itself, then restores the production entry script.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{execFile}=require('node:child_process');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:58133',base='http://127.0.0.1:58135';
const lively='C:/Users/10790/AppData/Local/Programs/Lively Wallpaper/Lively.exe';
const native=path.join(root,'radio/native.js'),original=fs.readFileSync(native),entry='if(window.chrome?.webview)void startMusicEngine();';
if(!original.toString().includes(entry))throw Error('Native entry differs from expected production version');
const cli=args=>new Promise((resolve,reject)=>execFile(lively,args,{windowsHide:true},(error,out)=>error?reject(error):resolve(out)));
const screenshot=name=>cli(['screenshot','--file',path.join(root,'evidence','Radio-Lively-'+name+'.jpg'),'--monitor','1']);
let finished=false;
const server=http.createServer(async(req,res)=>{
 if(req.headers.origin===origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Headers','Content-Type');}
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 if(req.method!=='POST'||req.headers.origin!==origin){res.writeHead(404);res.end();return;}
 try{
  const chunks=[];for await(const c of req)chunks.push(c);const value=JSON.parse(Buffer.concat(chunks).toString());
  if(req.url==='/mark'){
   const names=['playing-a','paused','resumed','reopened','playing-b','combined','final-paused'];
   if(!names.includes(value.name))throw Error('Unknown capture');
   await screenshot(value.name);console.log('Captured '+value.name);res.end('ok');return;
  }
  if(req.url==='/report'){
   fs.writeFileSync(path.join(root,'evidence/Radio-Lively-实测.json'),JSON.stringify(value,null,2));
   console.log(JSON.stringify({checks:value.checks,errors:value.errors}));res.end('ok');
   await finish();return;
  }
  res.writeHead(404);res.end();
 }catch(error){console.error(error.message);res.writeHead(500);res.end(error.message);}
});
async function finish(){
 if(finished)return;finished=true;clearTimeout(timeout);fs.writeFileSync(native,original);
 await cli(['setwp','--file','reload','--monitor','1']);await new Promise(r=>setTimeout(r,1800));await screenshot('最终预览');
 server.close();console.log('Production entry restored; native review ended.');
}
const timeout=setTimeout(()=>{console.error('Native review timed out');void finish();},150000);
server.listen(58135,'127.0.0.1',async()=>{
 const response=await fetch(origin+'/dsh-music/prefs').then(r=>r.json());
 const stored=response.prefs['dsh-music-qq-playback'];const playback=typeof stored==='string'?JSON.parse(stored):stored;
 const queue=['003joRpF3wA7e8','002SYLBY0IYu4L'].map(id=>playback.queue.find(song=>String(song.songmid||song.id)===id));
 if(queue.some(song=>!song)){console.error('Saved QQ review queue missing');await finish();return;}
 const hook=`if(window.chrome?.webview)void startMusicEngine().then(async()=>{
  const {runRadioReview}=await import('/radio/native-review.js');
  const report=await runRadioReview({source:'Actual Lively WebView2 wallpaper, original QQ music engine',queue:${JSON.stringify(queue)},capture:async name=>{await fetch('${base}/mark',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});}});
  await fetch('${base}/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(report)});
 });`;
 fs.writeFileSync(native,original.toString().replace(entry,hook));
 console.log('Actual Lively radio review started');
 try{await cli(['setwp','--file','reload','--monitor','1']);}catch(error){console.error(error.message);await finish();}
});
