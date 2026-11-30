// One scoped Lively inspection for the radio silhouette; no full music suite.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{execFile}=require('node:child_process');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:58133',base='http://127.0.0.1:58135';
const lively='C:/Users/10790/AppData/Local/Programs/Lively Wallpaper/Lively.exe';
const native=path.join(root,'radio/native.js'),original=fs.readFileSync(native),entry='if(window.chrome?.webview)void startMusicEngine();';
if(!original.toString().includes(entry))throw Error('Expected normal radio entry');
const cli=args=>new Promise((resolve,reject)=>execFile(lively,args,{windowsHide:true},error=>error?reject(error):resolve()));
const screenshot=()=>cli(['screenshot','--file',path.join(root,'evidence/Radio-hit-Lively-预览.jpg'),'--monitor','1']);
let finished=false;
async function finish(){
 if(finished)return;finished=true;clearTimeout(timeout);fs.writeFileSync(native,original);
 await cli(['setwp','--file','reload','--monitor','1']);server.close();console.log('Normal wallpaper entry restored.');
}
const server=http.createServer(async(req,res)=>{
 if(req.headers.origin===origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Headers','Content-Type');}
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 if(req.method!=='POST'||req.headers.origin!==origin){res.writeHead(404);res.end();return;}
 const chunks=[];for await(const c of req)chunks.push(c);const value=JSON.parse(Buffer.concat(chunks).toString());
 if(req.url==='/report'){
  fs.writeFileSync(path.join(root,'evidence/Radio-hit-Lively-验收.json'),JSON.stringify(value,null,2));
  await screenshot();console.log(JSON.stringify(value));res.end('ok');await finish();return;
 }
 res.writeHead(404);res.end();
});
const timeout=setTimeout(()=>{console.error('Inspection timed out');void finish();},75000);
server.listen(58135,'127.0.0.1',async()=>{
 const inspection=async function(){
  const api=window.heheMusicEngine,hit=document.getElementById('radio-hit'),bubble=document.getElementById('radio-bubble');
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const until=async(fn,label)=>{const start=performance.now();while(!fn()){if(performance.now()-start>25000)throw Error(label);await wait(100);}};
  const result={source:'Actual Lively WebView2 DOM hit testing and bubble events',isLively:!!window.chrome?.webview,positive:[],negative:[],errors:[]};
  const inside=[['中央',495,316],['左边缘',450,316],['右侧厚边',544,316],['上边缘',495,291],['下边缘',495,339],['左上圆角',453,295],['右上边缘',537,296],['左下圆角',453,335],['右下边缘',540,334],['左实体按键',466,326],['右实体按键',520,325],['提手上缘',494,283.5],['提手左侧',467,287],['提手右侧',522,287],['左底脚',461,342],['右底脚',531,342]];
  const outside=[['左侧书架',446,316],['右侧空白',549,316],['上方空白',494,280],['下方书架',495,347],['提手空隙',494,288],['邻近书本',442,308],['右下外侧',548,337],['左上透明角',450,283]];
  const click=(name,x,y)=>{
   window.heheRadio.close();const r=document.getElementById('scene').getBoundingClientRect();
   const cx=r.left+x*r.width/1672,cy=r.top+y*r.height/941,el=document.elementFromPoint(cx,cy);
   el?.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:cx,clientY:cy}));
   return {name,x,y,target:el?.id,opened:!bubble.hidden,chatHidden:document.getElementById('bubble').hidden};
  };
  const initiallyPlaying=api.snapshot().playing;
  try{
   await until(()=>api.snapshot().prefsReady,'原音乐状态未加载');await wait(900);
   result.clipPath=getComputedStyle(hit).clipPath;
   result.bounds={left:hit.offsetLeft,top:hit.offsetTop,width:hit.offsetWidth,height:hit.offsetHeight};
   for(const p of inside)result.positive.push(click(...p));
   for(const p of outside)result.negative.push(click(...p));
   click('中央',495,316);
   const button=document.getElementById('radio-play');
   if(!api.snapshot().playing)button.click();
   await until(()=>api.audio.readyState>=3&&!api.audio.paused&&api.audio.currentTime>.8,'音乐播放未启动');
   const t=api.audio.currentTime;await wait(1300);result.musicPlaying=api.audio.currentTime>t+.8;result.song=api.snapshot().title;
   button.click();await wait(400);result.musicPause=api.audio.paused;
   result.allVisiblePoints=result.positive.every(p=>p.target==='radio-hit'&&p.opened&&p.chatHidden);
   result.outsideExcluded=result.negative.every(p=>p.target!=='radio-hit'&&!p.opened);
   if(initiallyPlaying)api.control('resume');
  }catch(error){result.errors.push(error.message);api.control('pause');}
  await fetch('http://127.0.0.1:58135/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(result)});
 };
 const hook=`if(window.chrome?.webview)void startMusicEngine().then(${inspection.toString()});`;
 fs.writeFileSync(native,original.toString().replace(entry,hook));
 console.log('Radio silhouette inspection in Lively');
 try{await cli(['setwp','--file','reload','--monitor','1']);}catch(error){console.error(error.message);await finish();}
});
