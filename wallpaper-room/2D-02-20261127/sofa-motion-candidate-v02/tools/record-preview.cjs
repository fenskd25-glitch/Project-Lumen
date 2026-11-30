const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:58140';
const ffmpeg='C:/Users/10790/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe';
const run=args=>new Promise((resolve,reject)=>{
 const p=spawn(ffmpeg,args,{windowsHide:true,stdio:['ignore','ignore','pipe']});let errors='';
 p.stderr.on('data',b=>errors+=b);p.on('exit',code=>code?reject(Error(errors)):resolve());
});
(async()=>{
 const movie=run(['-y','-v','error','-f','gdigrab','-framerate','30','-offset_x','140','-offset_y','55','-video_size','1640x950','-i','desktop','-t','10','-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p',path.join(root,'evidence/Lively-v02-肩臂连续动作.mp4')]);
 await new Promise(r=>setTimeout(r,600));
 await fetch(origin+'/_preview/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({Type:18,Name:'greetingReview',Value:true})});
 await movie;
 await run(['-y','-v','error','-i',path.join(root,'evidence/肩臂联动-v02.webm'),'-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p',path.join(root,'evidence/肩臂联动-v02.mp4')]);
 const d=JSON.parse(fs.readFileSync(path.join(root,'evidence/v02-运行检查.json'),'utf8'));
 console.log(JSON.stringify({nativeLively:d.nativeLively,runtime:d.runtime,ranges:d.ranges,errors:d.errors}));
})().catch(e=>{console.error(e);process.exitCode=1;});
