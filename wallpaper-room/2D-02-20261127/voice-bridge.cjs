// Wallpaper audio adapter: reuses the installed desktop speech module unchanged.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=__dirname,origin='http://127.0.0.1:58133',port=58134;
const data=process.env.DSH_HOME||'E:/zhengshi,live2d_pet/whale-deployment/data';
const readToken=()=>JSON.parse(fs.readFileSync(path.join(data,'dsh-live2d-pet-desktop.json'),'utf8')).token;
const speech=require('E:/zhengshi,live2d_pet/whale-girl/desktop/windows/speech.cjs').createSpeech({configPath:path.join(data,'tts.json')});
const lease=async body=>{
 const r=await fetch('http://127.0.0.1:3080/dsh-pet/sing-song/audio-lease',{method:'POST',headers:{'Content-Type':'application/json','X-DSH-Pet-Desk':readToken()},body:JSON.stringify(body)});
 const v=await r.json();if(!r.ok)throw Error('现有语音播放器暂不可用。');return v;
};
const server=http.createServer(async(req,res)=>{
 const reply=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 if(req.headers.origin===origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Headers','Content-Type');res.setHeader('Access-Control-Allow-Methods','POST, GET, OPTIONS');}
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 const url=new URL(req.url,'http://127.0.0.1:'+port);
 try{
  if(req.method==='GET'&&url.pathname==='/health')return reply(200,{ok:true,pid:process.pid,kind:'existing-tts-wallpaper-adapter'});
  if(req.method==='GET'&&['/speech-lipsync.js','/speech-review.js'].includes(url.pathname)){
   res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});return fs.createReadStream(path.join(root,url.pathname.slice(1))).pipe(res);
  }
  if(req.headers.origin!==origin)return reply(403,{error:'请从当前壁纸播放语音。'});
  if(req.method==='GET'&&url.pathname==='/review-plan'){
   const file=path.join(root,'run/speech-review-plan.json');
   return reply(200,fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null);
  }
  if(req.method==='POST'&&url.pathname.startsWith('/review/')){
   const files={'report.json':'Lively-口型实测.json','model.webm':'Lively-口型实际播放.webm','idle.png':'Lively-口型静默.png','open.png':'Lively-口型说话.png'};
   const name=files[url.pathname.slice(8)];if(!name)return reply(404,{error:'not found'});
   const chunks=[];for await(const chunk of req)chunks.push(chunk);fs.writeFileSync(path.join(root,'evidence',name),Buffer.concat(chunks));return reply(200,{ok:true});
  }
  if(req.method==='POST'&&(url.pathname==='/speech'||url.pathname==='/speech/release')){
   let body='';for await(const chunk of req)body+=chunk;const value=JSON.parse(body);
   if(url.pathname==='/speech/release')return reply(200,await lease({action:'release',leaseId:value.leaseId}));
   if(typeof value.text!=='string'||!value.text.trim())return reply(400,{error:'没有朗读内容。'});
   const {leaseId}=await lease({kind:'tts'});
   try{const result=await speech.speak(value.text);if(!result.audioBase64)throw Error('现有语音服务没有返回音频。');return reply(200,{...result,leaseId});}
   catch(error){await lease({action:'release',leaseId});throw error;}
  }
  reply(404,{error:'not found'});
 }catch(error){reply(500,{error:error.message});}
});
server.on('error',error=>{if(error.code==='EADDRINUSE')process.exit(0);throw error;});
server.listen(port,'127.0.0.1',()=>{fs.writeFileSync(path.join(root,'run/voice-runtime.json'),JSON.stringify({pid:process.pid,port,origin,startedAt:new Date().toISOString()},null,2));});
