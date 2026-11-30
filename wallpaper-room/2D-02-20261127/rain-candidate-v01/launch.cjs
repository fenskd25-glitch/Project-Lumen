// Directly opens the installed Lively WebView2 PLAYER in its own window.
// No setwp call, wallpaper-library edit, Host session or new music engine.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{EventEmitter}=require('node:events');
const root=__dirname,player='C:/Users/10790/AppData/Local/Programs/Lively Wallpaper/Plugins/WebView2/Lively.Player.WebView2.exe';
const events=new EventEmitter(),log=fs.createWriteStream(path.join(root,'run/player.log'),{flags:'a'}),wait=ms=>new Promise(r=>setTimeout(r,ms));
async function launch(){
 const scene=await require('./server.cjs').createRainPreview();
 const child=spawn(player,['--wallpaper-url',scene.origin+'/?rain='+(process.argv.includes('--review')?0:8),'--wallpaper-type','online','--wallpaper-geometry','1640x950','--wallpaper-user-data',path.join(root,'run/webview-profile'),'--wallpaper-volume','0'],{windowsHide:true,stdio:['pipe','pipe','pipe'],cwd:path.dirname(player)});
 const send=value=>child.stdin.write(JSON.stringify(value)+'\n');let buffered='';
 child.stdout.on('data',bytes=>{buffered+=bytes.toString();let i;while((i=buffered.indexOf('\n'))>=0){const line=buffered.slice(0,i).trim();buffered=buffered.slice(i+1);log.write(line+'\n');try{const value=JSON.parse(line);events.emit('message',value);}catch{}}});child.stderr.on('data',b=>log.write(b));
 child.on('exit',code=>{log.end();scene.close();console.log('Rain preview closed',code);});
 const awaitMessage=test=>new Promise(resolve=>{const listener=v=>{if(test(v)){events.off('message',listener);resolve(v);}};events.on('message',listener);});
 const windowMessage=await awaitMessage(v=>v.Type===0);
 await new Promise((resolve,reject)=>{const p=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(root,'tools/show-preview.ps1'),'-ChildWindow',String(windowMessage.Hwnd)],{windowsHide:true,stdio:['ignore','pipe','pipe']});p.on('exit',code=>code===0?resolve():reject(Error('Preview window placement failed')));});
 fs.writeFileSync(path.join(root,'run/runtime.json'),JSON.stringify({pid:process.pid,playerPid:child.pid,window:windowMessage.Hwnd,url:scene.origin+'/',independentPlayer:true},null,2));console.log(scene.origin);
 await wait(3500);
 send({Type:18,Name:'rainControls',Value:!process.argv.includes('--review')});
 if(process.argv.includes('--review')){
  const snapshots=[],amounts=[0,1.5,8,30];send({Type:18,Name:'rainControls',Value:false});
  for(let i=0;i<amounts.length;i++){
   send({Type:12,Name:'rainfallMmPerHour',Value:amounts[i]});await wait(2600);
   const reportPromise=new Promise(resolve=>scene.events.once('report',resolve));send({Type:12,Name:'inspectRain',Value:i});snapshots.push(await reportPromise);
   const file=path.join(root,'evidence',`${String(i+1).padStart(2,'0')}-${['no-rain','light-rain','moderate-rain','heavy-rain'][i]}.png`);
   const captured=awaitMessage(v=>v.Type===3&&v.FileName===path.basename(file));send({Type:6,Format:'png',FilePath:file,Delay:0});await captured;console.log('Captured '+path.basename(file));
  }
  await wait(2300);const moved=new Promise(resolve=>scene.events.once('report',resolve));send({Type:12,Name:'inspectRain',Value:4});snapshots.push(await moved);
  fs.writeFileSync(path.join(root,'evidence/Lively-rain-review.json'),JSON.stringify({source:'Installed Lively WebView2 player in independent preview window',snapshots},null,2));
  send({Type:18,Name:'rainControls',Value:true});send({Type:12,Name:'rainfallMmPerHour',Value:8});
  console.log('Four-state native review complete. Candidate stays open; desktop wallpaper unchanged.');
 }
 process.on('SIGINT',()=>child.stdin.end());
}
launch().catch(error=>{console.error(error);process.exitCode=1;});
