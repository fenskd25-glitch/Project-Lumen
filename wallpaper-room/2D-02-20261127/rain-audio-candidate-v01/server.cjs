const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{EventEmitter}=require('node:events');
const root=__dirname,parent=path.resolve(root,'..'),formal='http://127.0.0.1:58133';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.ogg':'audio/ogg','.wav':'audio/wav','.png':'image/png','.json':'application/json; charset=utf-8'};
async function createPreview(port=58138){
 const events=new EventEmitter();let origin;
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,origin),name=url.pathname.slice(1)||'index.html';
  try{
   if(req.method==='GET'&&url.pathname==='/health'){res.setHeader('Content-Type',types['.json']);res.end(JSON.stringify({ok:true,kind:'independent-rain-audio-preview',pid:process.pid,formal}));return;}
   if(req.method==='POST'&&url.pathname==='/_review/report'){
    const chunks=[];for await(const c of req)chunks.push(c);const report=JSON.parse(Buffer.concat(chunks).toString());fs.writeFileSync(path.join(root,'run/preview-last-report.json'),JSON.stringify(report,null,2));events.emit('report',report);res.end('ok');return;
   }
   const local=['index.html','rain-audio.js','rain-audio.css','preview-bridge.js','preview-control.js','review.js','actor-hd.js','rain-enhanced.js','weather-environment.js','audio/rain-loop.wav','audio/Rain-ezwa-original.ogg'];
   if(req.method==='POST'&&url.pathname==='/_preview/command'){const chunks=[];for await(const c of req)chunks.push(c);events.emit('command',JSON.parse(Buffer.concat(chunks).toString()));res.end('ok');return;}
   if(req.method==='GET'&&/^candidate-assets\/[a-z-]+\.png$/.test(name)){const file=path.join(root,'assets',path.basename(name));res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);return;}
   if(req.method==='GET'&&(local.includes(name)||name==='review-speech.wav')){
    const file=name==='review-speech.wav'?path.join(parent,'evidence/C-组合检查语音.wav'):path.join(root,name);
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);return;
   }
   // The formal wallpaper remains the sole QQ music engine and Host session owner.
   const headers={};for(const key of ['range','content-type','accept'])if(req.headers[key])headers[key]=req.headers[key];if(req.method==='POST')headers.origin=formal;
   const upstream=http.request(formal+url.pathname+url.search,{method:req.method,headers},response=>{res.writeHead(response.statusCode,{...response.headers,'cache-control':'no-store'});response.pipe(res);});
   upstream.on('error',()=>{if(!res.headersSent){res.writeHead(502,{'Content-Type':types['.json']});res.end(JSON.stringify({error:'正式房间预览服务未连接'}));}else res.end();});req.pipe(upstream);res.on('close',()=>upstream.destroy());
  }catch(error){res.writeHead(500,{'Content-Type':types['.json']});res.end(JSON.stringify({error:error.message}));}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});origin='http://127.0.0.1:'+server.address().port;
 return {origin,events,close:()=>server.close()};
}
module.exports={createPreview};
