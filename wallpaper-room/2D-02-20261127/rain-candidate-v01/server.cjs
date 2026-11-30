const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{EventEmitter}=require('node:events');
const root=__dirname,parent=path.resolve(root,'..'),formal='http://127.0.0.1:58133';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png'};
async function createRainPreview(port=58136){
 const events=new EventEmitter();let origin;
 const json=(res,code,value)=>{res.writeHead(code,{'Content-Type':types['.json'],'Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,origin),name=url.pathname.slice(1)||'index.html';
  if(req.method==='GET'&&url.pathname==='/health')return json(res,200,{ok:true,kind:'independent-rain-candidate',pid:process.pid});
  if(req.method==='POST'&&url.pathname==='/_rain/report'){
   const chunks=[];for await(const c of req)chunks.push(c);const value=JSON.parse(Buffer.concat(chunks).toString());
   if(value.effect)fs.writeFileSync(path.join(root,'evidence','effect-'+value.label+'.png'),Buffer.from(value.effect.split(',')[1],'base64'));
   if(value.mask)fs.writeFileSync(path.join(root,'evidence','window-mask.png'),Buffer.from(value.mask.split(',')[1],'base64'));
   delete value.effect;delete value.mask;events.emit('report',value);return json(res,200,{ok:true});
  }
  if(['/state','/events','/action','/message','/radio/state','/radio/events','/radio/control'].includes(url.pathname)){
   const headers={};if(req.headers['content-type'])headers['content-type']=req.headers['content-type'];if(req.method==='POST')headers.origin=formal;
   const upstream=http.request(formal+url.pathname+url.search,{method:req.method,headers},r=>{res.writeHead(r.statusCode,{...r.headers,'cache-control':'no-store'});r.pipe(res);});
   upstream.on('error',()=>{if(!res.headersSent)json(res,502,{error:'原项目服务未连接。'});else res.end();});req.pipe(upstream);res.on('close',()=>upstream.destroy());return;
  }
  const candidate=['index.html','rain.css','rain.js','demo.js'];
  const shared=['scene.css','bubble.css','scene.js','scene.json','actor-live2d.js','natural-blink.js','speech-lipsync.js','radio/ui.js','radio/radio.css','vendor/pixi.min.js','vendor/live2dcubismcore.min.js','vendor/cubism4.min.js'];
  let file;
  if(candidate.includes(name))file=path.join(root,name);
  else if(shared.includes(name)||/^assets\/[a-z-]+\.png$/.test(name))file=path.join(parent,name);
  else if(/^model\/(GuQingHe-Sofa\.(model3\.json|cdi3\.json|moc3)|GuQingHe-Sofa\.2048\/texture_00\.png)$/.test(name))file=path.join(parent,'live2d/runtime-v5',name.slice(6));
  if(req.method!=='GET'||!file||!fs.existsSync(file))return json(res,404,{error:'not found'});
  res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});origin='http://127.0.0.1:'+server.address().port;
 return {origin,events,close:()=>server.close()};
}
module.exports={createRainPreview};
