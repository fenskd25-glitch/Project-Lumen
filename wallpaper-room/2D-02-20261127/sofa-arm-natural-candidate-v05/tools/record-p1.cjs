const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),ffmpeg='C:/Users/10790/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe',wait=ms=>new Promise(r=>setTimeout(r,ms));
const run=(exe,args)=>new Promise((resolve,reject)=>{const p=spawn(exe,args,{windowsHide:true,stdio:['ignore','ignore','pipe']});let error='';p.stderr.on('data',v=>error+=v);p.on('exit',c=>c?reject(Error(error)):resolve());});
(async()=>{
 const runtime=JSON.parse(fs.readFileSync(path.join(root,'run/runtime.json'),'utf8')),started=Date.now();
 await fetch(runtime.url+'_preview/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({Type:18,Name:'armReview',Value:true})});
 await wait(8500);
 const file=path.join(root,'evidence/P1-runtime-review.json');for(let i=0;i<50&&(!fs.existsSync(file)||fs.statSync(file).mtimeMs<started);i++)await wait(200);
 if(!fs.existsSync(file)||fs.statSync(file).mtimeMs<started)throw Error('Lively did not return a fresh recording. Existing evidence was not replaced.');
 if(fs.existsSync(path.join(root,'evidence/P1-arm-motion.webm')))await run(ffmpeg,['-y','-v','error','-i',path.join(root,'evidence/P1-arm-motion.webm'),'-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p',path.join(root,'evidence/P1-arm-motion.mp4')]);
 if(fs.existsSync(file)){const r=JSON.parse(fs.readFileSync(file));console.log(JSON.stringify({nativeLively:r.nativeLively,checks:r.checks,ranges:r.ranges,errors:r.errors}));}else console.log('Review report not received; inspect candidate logs.');
})().catch(e=>{console.error(e);process.exitCode=1;});

