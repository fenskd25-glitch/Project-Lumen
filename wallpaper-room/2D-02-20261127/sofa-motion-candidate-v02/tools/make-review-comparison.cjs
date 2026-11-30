const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const sharp=require('./image-io/node_modules/sharp'),root=path.resolve(__dirname,'..');
const ffmpeg='C:/Users/10790/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe';
const run=args=>new Promise((resolve,reject)=>{const p=spawn(ffmpeg,args,{windowsHide:true,stdio:['ignore','ignore','pipe']});let e='';p.stderr.on('data',b=>e+=b);p.on('exit',n=>n?reject(Error(e)):resolve());});
(async()=>{
 const rect={left:500,top:180,width:330,height:460};
 const before=await sharp(path.join(root,'review-before/03-wave.png')).extract(rect).resize(660,920).flatten({background:'#343039'}).toBuffer();
 const after=await sharp(path.join(root,'evidence/03-wave.png')).extract(rect).resize(660,920).flatten({background:'#343039'}).toBuffer();
 const labels=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1320" height="60"><rect width="1320" height="60" fill="#27232d"/><g font-family="Microsoft YaHei, sans-serif" font-size="28" fill="white"><text x="260" y="40">修复前</text><text x="920" y="40">修复后</text></g></svg>');
 await sharp({create:{width:1320,height:980,channels:4,background:'#343039'}}).composite([{input:labels,left:0,top:0},{input:before,left:0,top:60},{input:after,left:660,top:60}]).png().toFile(path.join(root,'evidence/前后对比-手掌与腋下.png'));
 await run(['-y','-v','error','-i',path.join(root,'review-before/肩臂联动-v02.mp4'),'-i',path.join(root,'evidence/肩臂联动-v02.mp4'),'-filter_complex',"[0:v]crop=620:720:230:100,setsar=1[a];[1:v]crop=620:720:230:100,setsar=1[b];[a][b]hstack=inputs=2,pad=1240:760:0:40:color=0x27232d,drawtext=fontfile='C\\:/Windows/Fonts/msyh.ttc':text='修复前':x=260:y=8:fontsize=24:fontcolor=white,drawtext=fontfile='C\\:/Windows/Fonts/msyh.ttc':text='修复后':x=880:y=8:fontsize=24:fontcolor=white[out]",'-map','[out]','-an','-t','7','-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p',path.join(root,'evidence/前后对比-完整招呼.mp4')]);
 await run(['-y','-v','error','-i',path.join(root,'evidence/肩臂联动-v02.mp4'),'-vf','fps=2,crop=620:650:230:100,scale=310:325,tile=4x4','-frames:v','1',path.join(root,'evidence/连续动作检查.png')]);
 console.log('Comparison image, continuous comparison movie, and pose contact sheet written.');
})().catch(e=>{console.error(e);process.exitCode=1;});
