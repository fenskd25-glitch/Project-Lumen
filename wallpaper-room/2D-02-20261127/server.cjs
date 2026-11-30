const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {createRadioRoutes}=require('./radio-host.cjs');
const {createP1Input}=require('./weather/p1-input.cjs');
const root=__dirname,run=path.join(root,'run');
const book=JSON.parse(fs.readFileSync(path.join(root,'book.json'),'utf8'));
const types={'.wav':'audio/wav','.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.json':'application/json; charset=utf-8'};
async function createScene({sendMessage,getHost=()=>({online:false}),subscribeMessages,native=false,audit=()=>{},port=58133}={}){
 fs.mkdirSync(run,{recursive:true});
 const file=path.join(run,'room-state.json');
 let saved=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{activityId:'sofa-reading-v01',bookId:book.id,page:0};
 const persist=()=>fs.writeFileSync(file,JSON.stringify(saved,null,2));
 let dialogOpen=false;const peers=new Set();
 const unsubscribe=subscribeMessages?.(message=>{for(const res of peers)res.write('data: '+JSON.stringify(message)+'\n\n');});
 const snapshot=()=>({...saved,paused:dialogOpen,native,host:{online:!!getHost().online,sessionId:getHost().sessionId},dialogue:{visible:dialogOpen,inline:true},readingUnderstanding:false});
 persist();let origin;const radio=createRadioRoutes(root),weather=createP1Input();
 const server=http.createServer(async(req,res)=>{
  const reply=(code,value)=>{res.writeHead(code,{'Content-Type':types['.json'],'Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  try{
   const url=new URL(req.url,origin);
   if(await radio.handle(req,res,url,origin))return;
   if(req.method==='GET'&&url.pathname==='/health')return reply(200,{ok:true,kind:'hehe-sofa-live2d-sample',pid:process.pid,native,hostOnline:!!getHost().online});
   if(req.method==='GET'&&url.pathname==='/state')return reply(200,{...snapshot(),weather:await weather.snapshot()});
   if(req.method==='GET'&&url.pathname==='/events'){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive'});res.write('data: {"t":"connected"}\n\n');peers.add(res);req.on('close',()=>peers.delete(res));return;
   }
   if(req.method==='POST'&&url.pathname==='/message'){
    if(req.headers.origin!==origin)return reply(403,{error:'请从当前气泡输入框发送。'});
    let body='';for await(const chunk of req)body+=chunk;const value=JSON.parse(body);
    if(typeof value.text!=='string'||!value.text.trim())return reply(400,{error:'请输入消息。'});
    if(!sendMessage)return reply(409,{error:'现有对话服务尚未连接。'});
    return reply(200,await sendMessage(value.text));
   }
   const reviewFiles={'/blink-review/report.json':'Lively-自然眨眼-实测.json','/blink-review/open.png':'Lively-眨眼-睁眼.png','/blink-review/half.png':'Lively-眨眼-中间态.png','/blink-review/closed.png':'Lively-眨眼-闭眼.png','/blink-review/model.webm':'Lively-自然眨眼-实际播放.webm'};
   if(req.method==='POST'&&reviewFiles[url.pathname]){
    if(req.headers.origin!==origin)return reply(403,{error:'origin'});
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    fs.writeFileSync(path.join(root,'evidence',reviewFiles[url.pathname]),Buffer.concat(chunks));return reply(200,{ok:true});
   }
   if(req.method==='POST'&&url.pathname==='/action'){
    if(req.headers.origin!==origin)return reply(403,{error:'请从当前样片页面操作。'});
    let text='';for await(const chunk of req)text+=chunk;
    const v=JSON.parse(text);
    if(v.type==='open-dialog'){
     dialogOpen=true;audit('bubble_open',{page:saved.page,entry:v.entry==='book'?'book':'actor'});
    }else if(v.type==='return-reading'){
     dialogOpen=false;audit('reading_resumed',{page:saved.page});
    }else if(v.type==='page'&&Number.isInteger(v.page)&&v.page>=0&&v.page<book.pages.length){
     saved={...saved,page:v.page};persist();audit('reader_position',{page:saved.page});
    }else return reply(400,{error:'未知操作。'});
    return reply(200,snapshot());
   }
   if(req.method!=='GET')return reply(405,{error:'method'});
   const name=decodeURIComponent(url.pathname).replace(/^\/+/, '')||'index.html';
   const modelName=name.startsWith('model/')?name.slice(6):null;
   if(modelName&&/^(GuQingHe-Sofa\.(model3\.json|cdi3\.json|moc3)|GuQingHe-Sofa\.2048\/texture_00\.png)$/.test(modelName)){
    const modelFile=path.join(root,'live2d','runtime-v5',modelName);
    res.writeHead(200,{'Content-Type':types[path.extname(modelFile)]||'application/octet-stream','Cache-Control':'no-store'});return fs.createReadStream(modelFile).pipe(res);
   }
   const allowed=["environment/rain.js","environment/actor-hd.js","environment/weather-environment.js","environment/rain-audio.js","environment/environment.css","environment/assets/clear-night.png","environment/assets/outdoor-day.png","environment/audio/rain-loop.wav",'index.html','scene.css','bubble.css','scene.js','actor-live2d.js','natural-blink.js','blink-review.js','window-rain.js','window-rain.css','weather/weather-map.js','weather/weather-bind.js','weather/weather.css','scene.json','book.json','vendor/pixi.min.js','vendor/cubism4.min.js','vendor/live2dcubismcore.min.js'];
   if(!allowed.includes(name)&&!/^assets\/[a-z-]+\.png$/.test(name))return reply(404,{error:'not found'});
   const asset=path.join(root,name);if(!fs.existsSync(asset))return reply(404,{error:'not found'});
   res.writeHead(200,{'Content-Type':types[path.extname(asset)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(asset).pipe(res);
  }catch(error){reply(500,{error:error.message});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 origin=`http://127.0.0.1:${server.address().port}`;
 fs.writeFileSync(path.join(run,'runtime.json'),JSON.stringify({pid:process.pid,url:origin+'/',native,root,startedAt:new Date().toISOString()},null,2));
 return {origin,close:()=>{radio.close();unsubscribe?.();for(const res of peers)res.end();server.close();},snapshot};
}
module.exports={createScene};
if(require.main===module)createScene().then(x=>console.log(x.origin)).catch(e=>{console.error(e);process.exitCode=1;});
