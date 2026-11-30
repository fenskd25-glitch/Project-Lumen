// Routes in the EXISTING room server. Audio and lyrics stay with dsh-music-player.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
function createRadioRoutes(root){
 let state=null,seenAt=0;const controls=new Set(),views=new Set();
 const json=(res,code,value)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 const snapshot=()=>({online:controls.size>0&&Date.now()-seenAt<4000,...state});
 const event=(res,value)=>res.write('data: '+JSON.stringify(value)+'\n\n');
 const sse=(req,res,set)=>{res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});res.write(': connected\n\n');set.add(res);req.on('close',()=>set.delete(res));};
 async function handle(req,res,url,origin){
  if(url.pathname.startsWith('/dsh-music/')){
   if(!['GET','HEAD'].includes(req.method)&&!(req.method==='POST'&&url.pathname==='/dsh-music/prefs')){json(res,405,{error:'这里只转发原音乐插件的播放接口。'});return true;}
   const headers={};for(const key of ['range','accept','content-type'])if(req.headers[key])headers[key]=req.headers[key];
   const upstream=http.request({hostname:'127.0.0.1',port:3080,path:url.pathname+url.search,method:req.method,headers},r=>{res.writeHead(r.statusCode,{...r.headers,'cache-control':'no-store'});r.pipe(res);});
   upstream.on('error',()=>{if(!res.headersSent)json(res,502,{error:'现有 QQ 音乐服务暂时未连接。'});else res.end();});
   req.pipe(upstream);res.on('close',()=>upstream.destroy());return true;
  }
  if(!url.pathname.startsWith('/radio/'))return false;
  if(req.method==='GET'&&url.pathname==='/radio/state'){json(res,200,snapshot());return true;}
  if(req.method==='GET'&&url.pathname==='/radio/events'){sse(req,res,views);event(res,snapshot());return true;}
  if(req.method==='GET'&&url.pathname==='/radio/engine-events'){sse(req,res,controls);return true;}
  if(req.method==='POST'){
   if(req.headers.origin!==origin){json(res,403,{error:'请从当前壁纸操作收音机。'});return true;}
   const chunks=[];for await(const c of req)chunks.push(c);const value=JSON.parse(Buffer.concat(chunks).toString());
   if(url.pathname==='/radio/state'){state=value;seenAt=Date.now();for(const view of views)event(view,snapshot());json(res,200,{ok:true});return true;}
   if(url.pathname==='/radio/control'){
    if(!['play','pause','resume','next','prev'].includes(value.action)){json(res,400,{error:'未知音乐操作。'});return true;}
    if(!snapshot().online){json(res,409,{error:'请等待 Lively 壁纸中的音乐引擎连接。'});return true;}
    for(const control of controls)event(control,{action:value.action});json(res,202,{accepted:true});return true;
   }
  }
  const files=['radio.css','ui.js','native.js','native-review.js','react.js','react-dom.js','dsh-music-player.js'];
  const name=url.pathname.slice(7);
  if(req.method==='GET'&&files.includes(name)){
   res.writeHead(200,{'Content-Type':name.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8','Cache-Control':'no-store'});fs.createReadStream(path.join(root,'radio',name)).pipe(res);return true;
  }
  json(res,404,{error:'not found'});return true;
 }
 return {handle,close(){for(const res of [...controls,...views])res.end();}};
}
module.exports={createRadioRoutes};
