const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{EventEmitter}=require('node:events');
const root=__dirname,parent=path.dirname(root),formal='http://127.0.0.1:58133';
const types={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.wav':'audio/wav','.webm':'video/webm'};
async function createPreview(port=58142){
 let origin,paused=false;const events=new EventEmitter();
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,origin),name=decodeURIComponent(url.pathname).slice(1)||'index.html';
  const json=v=>{res.writeHead(200,{'Content-Type':types['.json'],'Cache-Control':'no-store'});res.end(JSON.stringify(v));};
  try{
   if(name==='health')return json({ok:true,kind:'independent-sofa-arm-v04-preview',pid:process.pid,formal});
   if(name==='_preview/command'&&req.method==='POST'){let b='';for await(const c of req)b+=c;events.emit('command',JSON.parse(b));return json({ok:true});}
   if(name.startsWith('_review/')&&req.method==='POST'){
    const chunks=[];for await(const c of req)chunks.push(c);const bytes=Buffer.concat(chunks),file=path.basename(name);
    fs.writeFileSync(path.join(root,'evidence',file),bytes);if(file.endsWith('.json'))events.emit('report',JSON.parse(bytes));return json({ok:true});
   }
   // Candidate activity state is isolated; messages still use the existing Host session.
   if(name==='action'&&req.method==='POST'){
    let b='';for await(const c of req)b+=c;const action=JSON.parse(b);paused=action.type==='open-dialog';
    const state=await fetch(formal+'/state').then(r=>r.json());return json({...state,paused,dialogue:{visible:paused,inline:true}});
   }
   if(name==='state'){const state=await fetch(formal+'/state').then(r=>r.json());return json({...state,paused,dialogue:{visible:paused,inline:true}});}
   let file;
   if(['index.html','actor.js','greeting-motion.js','review.js','speech-preview.js','pose-review.html'].includes(name))file=path.join(root,name);
   else if(name==='review-speech.wav')file=path.join(parent,'evidence/C-组合检查语音.wav');
   else if(name.startsWith('model/')&&!name.includes('..'))file=path.join(root,'model/runtime',name.slice(6));
   if(file){res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});return fs.createReadStream(file).pipe(res);}
   const headers={};for(const key of ['range','content-type','accept'])if(req.headers[key])headers[key]=req.headers[key];if(req.method==='POST')headers.origin=formal;
   const upstream=http.request(formal+url.pathname+url.search,{method:req.method,headers},response=>{res.writeHead(response.statusCode,{...response.headers,'cache-control':'no-store'});response.pipe(res);});
   upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502);res.end();});req.pipe(upstream);res.on('close',()=>upstream.destroy());
  }catch(error){if(!res.headersSent)res.writeHead(500,{'Content-Type':types['.json']});res.end(JSON.stringify({error:error.message}));}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});origin='http://127.0.0.1:'+server.address().port;
 return {origin,events,close:()=>server.close()};
}
module.exports={createPreview};
