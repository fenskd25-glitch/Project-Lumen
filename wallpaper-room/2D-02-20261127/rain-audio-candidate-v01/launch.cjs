const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process'),{EventEmitter}=require('node:events');
const root=__dirname,player='C:/Users/10790/AppData/Local/Programs/Lively Wallpaper/Plugins/WebView2/Lively.Player.WebView2.exe',ffmpeg='C:/Users/10790/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const show=window=>new Promise((resolve,reject)=>{const p=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.resolve(root,'../rain-candidate-v01/tools/show-preview.ps1'),'-ChildWindow',String(window)],{windowsHide:true,stdio:['ignore','ignore','pipe']});let error='';p.stderr.on('data',b=>error+=b);p.on('exit',code=>code===0?resolve():reject(Error('独立窗口显示失败：'+error)));});
async function launch(){
 const existing=await fetch('http://127.0.0.1:58138/health').then(r=>r.json()).catch(()=>null);
 if(existing?.kind==='independent-rain-audio-preview'){const runtime=JSON.parse(fs.readFileSync(path.join(root,'run/runtime.json'),'utf8'));await show(runtime.window);console.log('已显示现有雨声候选 '+runtime.url);return;}
 const scene=await require('./server.cjs').createPreview(),events=new EventEmitter();
 const child=spawn(player,['--wallpaper-url',scene.origin+'/','--wallpaper-type','online','--wallpaper-geometry','1640x950','--wallpaper-user-data',path.join(root,'run/webview-profile'),'--wallpaper-volume','100'],{windowsHide:true,stdio:['pipe','pipe','pipe'],cwd:path.dirname(player)});
 const log=fs.createWriteStream(path.join(root,'run/player.log'),{flags:'a'});let buffer='';
 const send=value=>child.stdin.write(JSON.stringify(value)+'\n'),message=test=>new Promise(resolve=>{const listener=v=>{if(test(v)){events.off('message',listener);resolve(v);}};events.on('message',listener);});
 scene.events.on('command',send);
 child.stdout.on('data',bytes=>{buffer+=bytes.toString();let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i).trim();buffer=buffer.slice(i+1);log.write(line+'\n');try{events.emit('message',JSON.parse(line));}catch{}}});child.stderr.on('data',b=>log.write(b));
 child.on('exit',code=>{log.end();scene.close();console.log('Rain audio candidate closed',code);});
 const hwnd=await message(v=>v.Type===0);
 await show(hwnd.Hwnd);
 fs.writeFileSync(path.join(root,'run/runtime.json'),JSON.stringify({pid:process.pid,playerPid:child.pid,window:hwnd.Hwnd,url:scene.origin+'/',independent:true,volume:100},null,2));console.log(scene.origin);
 const capture=async name=>{const file=path.join(root,'evidence',name+'.png'),done=message(v=>v.Type===3&&v.FileName===path.basename(file));send({Type:6,Format:'png',FilePath:file});await done;};
 if(process.argv.includes('--review')){
  const stopFile=path.join(root,'run/record.stop'),readyFile=path.join(root,'run/record.ready');for(const file of [stopFile,readyFile])if(fs.existsSync(file))fs.unlinkSync(file);
  const audioLog=fs.openSync(path.join(root,'run/audio-record.log'),'w');
  const recorder=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(root,'tools/record-loopback.ps1'),'-Output',path.join(root,'evidence/system-loopback.wav'),'-StopFile',stopFile,'-ReadyFile',readyFile],{windowsHide:true,stdio:['ignore',audioLog,audioLog]});
  const recorderDone=new Promise(resolve=>recorder.on('exit',resolve));
  const deadline=Date.now()+12000;while(!fs.existsSync(readyFile)&&Date.now()<deadline&&recorder.exitCode===null)await wait(100);
  const video=spawn(ffmpeg,['-y','-v','error','-f','gdigrab','-framerate','15','-offset_x','140','-offset_y','55','-video_size','1640x950','-i','desktop','-t','135','-c:v','libx264','-preset','ultrafast','-crf','24',path.join(root,'evidence/preview-video.mp4')],{windowsHide:true,stdio:['pipe','ignore','pipe']});video.stderr.on('data',b=>fs.appendFileSync(path.join(root,'run/video-record.log'),b));const videoDone=new Promise(resolve=>video.on('exit',resolve));
  scene.events.on('report',value=>{if(value.kind==='mark'){fs.appendFileSync(path.join(root,'evidence/marks.jsonl'),JSON.stringify(value)+'\n');console.log(value.name);if(['real-weather','heavy','qq-and-rain','voice-and-rain','manual-off-weather-refresh'].includes(value.name))void capture(value.name);}else if(value.kind==='review-complete')fs.writeFileSync(path.join(root,'evidence/Lively-rain-audio-review.json'),JSON.stringify(value,null,2));});
  const reviewed=new Promise(resolve=>{const fn=v=>{if(v.kind==='review-complete'){scene.events.off('report',fn);resolve(v);}};scene.events.on('report',fn);});
  await wait(4000);const startedAt=new Date().toISOString();fs.writeFileSync(path.join(root,'run/review-record-start.json'),JSON.stringify({startedAt,loopbackReady:fs.existsSync(readyFile)}));
  send({Type:18,Name:'rainAudioReview',Value:true});const result=await reviewed;console.log(JSON.stringify({checks:result.checks,errors:result.errors}));
  fs.writeFileSync(stopFile,'stop');video.stdin.write('q');await Promise.all([recorderDone,videoDone]);fs.closeSync(audioLog);
  const afterReload=new Promise(resolve=>{const fn=v=>{if(v.kind==='after-reload'){scene.events.off('report',fn);resolve(v);}};scene.events.on('report',fn);});
  send({Type:18,Name:'rainAudioReload',Value:true});await wait(4500);send({Type:18,Name:'rainAudioInspect',Value:true});
  const persistence=await afterReload;fs.writeFileSync(path.join(root,'evidence/manual-off-after-reload.json'),JSON.stringify(persistence,null,2));
  send({Type:18,Name:'rainAudioRestore',Value:true});await wait(800);await capture('final-live-preview');
  console.log('Review complete; live weather and original preference restored. Independent preview stays open.');
 }
 process.on('SIGINT',()=>child.stdin.end());
}
launch().catch(error=>{console.error(error);process.exitCode=1;});
