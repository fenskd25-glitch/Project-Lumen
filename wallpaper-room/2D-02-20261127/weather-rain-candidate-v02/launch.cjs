const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{EventEmitter}=require('node:events');
const root=__dirname,player='C:/Users/10790/AppData/Local/Programs/Lively Wallpaper/Plugins/WebView2/Lively.Player.WebView2.exe';
const events=new EventEmitter(),wait=ms=>new Promise(r=>setTimeout(r,ms));
async function launch(){
 const scene=await require('./server.cjs').createWeatherPreview();
 const log=fs.createWriteStream(path.join(root,'run/player.log'),{flags:'a'});
 const child=spawn(player,['--wallpaper-url',scene.origin+'/','--wallpaper-type','online','--wallpaper-geometry','1640x950','--wallpaper-user-data',path.join(root,'run/webview-profile'),'--wallpaper-volume','0'],{windowsHide:true,stdio:['pipe','pipe','pipe'],cwd:path.dirname(player)});
 const send=value=>child.stdin.write(JSON.stringify(value)+'\n');let buffer='';
 const awaitMessage=test=>new Promise(resolve=>{const listener=v=>{if(test(v)){events.off('message',listener);resolve(v);}};events.on('message',listener);});
 child.stdout.on('data',bytes=>{buffer+=bytes.toString();let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i).trim();buffer=buffer.slice(i+1);log.write(line+'\n');try{events.emit('message',JSON.parse(line));}catch{}}});child.stderr.on('data',b=>log.write(b));
 child.on('exit',code=>{log.end();scene.close();console.log('Weather candidate closed',code);});
 const hwnd=await awaitMessage(v=>v.Type===0);
 await new Promise((resolve,reject)=>{const p=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.resolve(root,'../rain-candidate-v01/tools/show-preview.ps1'),'-ChildWindow',String(hwnd.Hwnd)],{windowsHide:true,stdio:'ignore'});p.on('exit',code=>code===0?resolve():reject(Error('Window placement failed')));});
 fs.writeFileSync(path.join(root,'run/runtime.json'),JSON.stringify({pid:process.pid,playerPid:child.pid,window:hwnd.Hwnd,url:scene.origin+'/',independent:true},null,2));console.log(scene.origin);
 await wait(4000);send({Type:18,Name:'weatherControls',Value:true});
 if(process.argv.includes('--review')){
  const reports=[];
  async function inspect(label){const promise=new Promise(resolve=>scene.events.once('report',resolve));send({Type:12,Name:'inspectWeather',Value:label});const value=await promise;reports.push(value);return value;}
  async function capture(name){const file=path.join(root,'evidence',name+'.png'),promise=awaitMessage(v=>v.Type===3&&v.FileName===path.basename(file));send({Type:6,Format:'png',FilePath:file});await promise;console.log('Captured '+name);}
  await inspect(0);await capture('01-real-weather');
  for(const [i,code] of [3,61,63,65,82].entries()){
   send({Type:12,Name:'weatherSampleCode',Value:code});
   if(code===63){await wait(180);await inspect(99);}
   await wait(3400);await inspect(i+1);await capture(`sample-${code}`);
  }
  await wait(1800);await inspect(7);
  send({Type:18,Name:'weatherLive',Value:true});await wait(6500);await inspect(8);await capture('02-real-restored');
  fs.writeFileSync(path.join(root,'evidence/Lively-weather-review.json'),JSON.stringify({source:'Installed Lively WebView2 independent window; live P1 data plus labelled sample replay',reports},null,2));
  console.log('Live weather restored; review complete. Original desktop unchanged.');
 }
 process.on('SIGINT',()=>child.stdin.end());
}
launch().catch(error=>{console.error(error);process.exitCode=1;});
