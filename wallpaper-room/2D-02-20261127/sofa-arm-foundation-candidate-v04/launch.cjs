const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{EventEmitter}=require('node:events');
const root=__dirname,player='C:/Users/10790/AppData/Local/Programs/Lively Wallpaper/Plugins/WebView2/Lively.Player.WebView2.exe';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const show=hwnd=>new Promise((resolve,reject)=>{const p=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.resolve(root,'../rain-candidate-v01/tools/show-preview.ps1'),'-ChildWindow',String(hwnd)],{windowsHide:true,stdio:['ignore','ignore','pipe']});let error='';p.stderr.on('data',b=>error+=b);p.on('exit',code=>code?reject(Error(error)):resolve());});
async function launch(){
 const existing=await fetch('http://127.0.0.1:58142/health').then(r=>r.json()).catch(()=>null);
 if(existing?.kind==='independent-sofa-arm-v04-preview'){await show(JSON.parse(fs.readFileSync(path.join(root,'run/runtime.json'))).window);console.log('已显示招呼动作独立候选');return;}
 const scene=await require('./server.cjs').createPreview(),events=new EventEmitter();
 const child=spawn(player,['--wallpaper-url',scene.origin+'/','--wallpaper-type','online','--wallpaper-geometry','1640x950','--wallpaper-user-data',path.join(root,'run/webview-profile'),'--wallpaper-volume','100'],{windowsHide:true,stdio:['pipe','pipe','pipe'],cwd:path.dirname(player)});
 const log=fs.createWriteStream(path.join(root,'run/player.log'),{flags:'a'});let buffer='';
 const send=v=>child.stdin.write(JSON.stringify(v)+'\n'),message=test=>new Promise(resolve=>{const f=v=>{if(test(v)){events.off('message',f);resolve(v);}};events.on('message',f);});
 scene.events.on('command',send);
 child.stdout.on('data',b=>{buffer+=b;let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);log.write(line+'\n');try{events.emit('message',JSON.parse(line));}catch{}}});child.stderr.on('data',b=>log.write(b));
 child.on('exit',()=>{scene.close();log.end();});
 const h=await message(v=>v.Type===0);await show(h.Hwnd);
 fs.writeFileSync(path.join(root,'run/runtime.json'),JSON.stringify({pid:process.pid,playerPid:child.pid,window:h.Hwnd,url:scene.origin+'/',independent:true},null,2));console.log(scene.origin);
 const capture=async name=>{const file=path.join(root,'evidence',name+'.png'),done=message(v=>v.Type===3&&v.FileName===path.basename(file));send({Type:6,Format:'png',FilePath:file});await done;};
 if(process.argv.includes('--review')){
  scene.events.on('report',r=>{if(r.kind==='mark')void capture('Lively-wave-'+r.round);if(r.kind==='review-complete'||r.kind==='review-error'){console.log(JSON.stringify({kind:r.kind,checks:r.checks,error:r.error}));void capture('Lively-final');}});
  await wait(5000);await capture('Lively-before');send({Type:18,Name:'greetingReview',Value:true});
 }
}
launch().catch(error=>{console.error(error);process.exitCode=1;});
