const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:58139',wait=ms=>new Promise(r=>setTimeout(r,ms));
const command=(Name,Value=true)=>fetch(origin+'/_preview/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({Type:18,Name,Value})});
const run=(file,args)=>new Promise((resolve,reject)=>{const p=spawn(file,args,{windowsHide:true,stdio:['ignore','ignore','pipe']});let error='';p.stderr.on('data',b=>error+=b);p.on('exit',code=>code?reject(Error(error)):resolve());});
(async()=>{
 await command('greetingReload');await wait(3500);
 const runtime=JSON.parse(fs.readFileSync(path.join(root,'run/runtime.json'),'utf8'));
 await run('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(root,'tools/show-preview.ps1'),'-ChildWindow',String(runtime.window)]);
 const ffmpeg='C:/Users/10790/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe';
 const recording=run(ffmpeg,['-y','-v','error','-f','gdigrab','-framerate','15','-offset_x','140','-offset_y','55','-video_size','1640x950','-i','desktop','-t','24','-c:v','libx264','-preset','ultrafast','-crf','22',path.join(root,'evidence/Lively-完整招呼-两次互动.mp4')]);
 await wait(400);await command('greetingReview');await recording;
 const report=JSON.parse(fs.readFileSync(path.join(root,'evidence/定向验收.json'),'utf8'));console.log(JSON.stringify({checks:report.checks,errors:report.errors,final:report.final},null,2));
 await run(ffmpeg,['-y','-v','error','-i',path.join(root,'evidence/完整招呼-两次互动.webm'),'-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p',path.join(root,'evidence/完整招呼-两次互动.mp4')]);
})().catch(e=>{console.error(e);process.exitCode=1;});
