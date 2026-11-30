const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{EventEmitter}=require('node:events');
const {createP1Input}=require('./p1-input.cjs');
const root=__dirname,parent=path.resolve(root,'..'),formal='http://127.0.0.1:58133';
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png'};
async function createWeatherPreview(port=58137){
 const p1=createP1Input(),events=new EventEmitter();let origin;const first=await p1.snapshot();
 fs.writeFileSync(path.join(root,'evidence/real-p1-weather.json'),JSON.stringify(first,null,2));
 console.log(JSON.stringify({weatherStatus:first.status,city:first.city,code:first.code,observed_at:first.observed_at,requests:first.upstreamRequests}));
 const reply=(res,code,value)=>{res.writeHead(code,{'Content-Type':types['.json'],'Cache-Control':'no-store'});res.end(JSON.stringify(value));};
 const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,origin),name=url.pathname.slice(1)||'index.html';
  try{
   if(req.method==='GET'&&url.pathname==='/health')return reply(res,200,{ok:true,kind:'independent-P1-weather-rain-candidate',pid:process.pid});
   if(req.method==='GET'&&url.pathname==='/state'){
    const [state,weather]=await Promise.all([fetch(formal+'/state').then(r=>r.json()),p1.snapshot()]);return reply(res,200,{...state,weather});
   }
   if(req.method==='POST'&&url.pathname==='/_weather/report'){
    const chunks=[];for await(const c of req)chunks.push(c);const data=JSON.parse(Buffer.concat(chunks).toString());events.emit('report',data);return reply(res,200,{ok:true});
   }
   if(['/events','/action','/message','/radio/state','/radio/events','/radio/control'].includes(url.pathname)){
    const headers={};if(req.headers['content-type'])headers['content-type']=req.headers['content-type'];if(req.method==='POST')headers.origin=formal;
    const upstream=http.request(formal+url.pathname+url.search,{method:req.method,headers},r=>{res.writeHead(r.statusCode,{...r.headers,'cache-control':'no-store'});r.pipe(res);});upstream.on('error',()=>{if(!res.headersSent)reply(res,502,{error:'原场景未连接'});else res.end();});req.pipe(upstream);res.on('close',()=>upstream.destroy());return;
   }
   const local=['index.html','weather-map.js','weather-bind.js','weather.css'];
   const shared=['scene.css','bubble.css','scene.js','scene.json','actor-live2d.js','natural-blink.js','speech-lipsync.js','window-rain.js','window-rain.css','radio/ui.js','radio/radio.css','vendor/pixi.min.js','vendor/cubism4.min.js','vendor/live2dcubismcore.min.js'];
   let file;if(local.includes(name))file=path.join(root,name);else if(shared.includes(name)||/^assets\/[a-z-]+\.png$/.test(name))file=path.join(parent,name);else if(/^model\/(GuQingHe-Sofa\.(model3\.json|cdi3\.json|moc3)|GuQingHe-Sofa\.2048\/texture_00\.png)$/.test(name))file=path.join(parent,'live2d/runtime-v5',name.slice(6));
   if(req.method!=='GET'||!file||!fs.existsSync(file))return reply(res,404,{error:'not found'});
   res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
  }catch(error){reply(res,500,{error:error.message});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});origin='http://127.0.0.1:'+server.address().port;
 return {origin,events,close:()=>server.close()};
}
module.exports={createWeatherPreview};
