const fs=require('node:fs'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),base='http://127.0.0.1:58138',formal='http://127.0.0.1:58133',out=path.join(root,'evidence'),wait=ms=>new Promise(r=>setTimeout(r,ms));
const ffmpeg='C:/Users/10790/AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe/ffmpeg-9.0.2-full_build/bin/ffmpeg.exe';
const command=(Name,Value=true,Type=18)=>fetch(base+'/_preview/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({Type,Name,Value})});
let serial=100;const reports=[];
async function inspect(label){const id=++serial;await command('rainAudioInspect',id,12);const deadline=Date.now()+6000;while(Date.now()<deadline){const file=path.join(root,'run/preview-last-report.json');if(fs.existsSync(file)){const value=JSON.parse(fs.readFileSync(file));if(value.label===id){value.label=label;reports.push(value);console.log(label,JSON.stringify(value.environment));return value;}}await wait(100);}throw Error('Native inspection timeout: '+label);}
async function capture(name){const file=path.join(out,name+'.png');await fetch(base+'/_preview/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({Type:6,Format:'png',FilePath:file})});await wait(500);}
const radio=action=>fetch(formal+'/radio/control',{method:'POST',headers:{'Content-Type':'application/json',Origin:formal},body:JSON.stringify({action})});
async function run(){
 const music=await fetch(formal+'/radio/state').then(r=>r.json());
 const stop=path.join(root,'run/environment-record.stop'),ready=path.join(root,'run/environment-record.ready');for(const file of [stop,ready])if(fs.existsSync(file))fs.unlinkSync(file);
 const audioLog=fs.openSync(path.join(root,'run/environment-audio.log'),'w');
 const recorder=spawn('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File',path.join(root,'tools/record-loopback.ps1'),'-Output',path.join(out,'environment-loopback.wav'),'-StopFile',stop,'-ReadyFile',ready],{windowsHide:true,stdio:['ignore',audioLog,audioLog]});const audioDone=new Promise(resolve=>recorder.on('exit',resolve));
 while(!fs.existsSync(ready)&&recorder.exitCode===null)await wait(100);
 const video=spawn(ffmpeg,['-y','-v','error','-f','gdigrab','-framerate','15','-offset_x','140','-offset_y','55','-video_size','1640x950','-i','desktop','-t','70','-c:v','libx264','-preset','ultrafast','-crf','23',path.join(out,'environment-video.mp4')],{windowsHide:true,stdio:['pipe','ignore','pipe']});const videoDone=new Promise(resolve=>video.on('exit',resolve));video.stderr.on('data',b=>fs.appendFileSync(path.join(root,'run/environment-video.log'),b));
 try{
  await wait(1300);await inspect('real-clear-night');await capture('HD-01-clear-night');
  await command('rainAudioSample',61,12);await wait(4500);await inspect('light-rain');
  await command('rainAudioSample',73,12);await wait(7000);await inspect('snow');await capture('HD-02-snow');
  await command('rainAudioSample',99,12);await wait(5800);await radio('play');await wait(2300);await inspect('hail-with-QQ-and-rain');await capture('HD-03-hail');
  await command('rainAudioSample',0,12);await wait(900);await inspect('rain-stopping');await wait(6500);await inspect('rain-stopped-water-remains');await capture('HD-04-after-rain');
  await command('rainAudioDryAge',300,12);await wait(500);await inspect('wet-five-minutes-fast-forward');await capture('HD-05-drying');
  await command('rainAudioDryAge',700,12);await wait(500);await inspect('wet-dry-fast-forward');await capture('HD-06-dry');
 }finally{await radio(music.playing?'play':'pause');fs.writeFileSync(stop,'stop');video.stdin.write('q');await Promise.all([audioDone,videoDone]);fs.closeSync(audioLog);}
 const merged=spawnSync(ffmpeg,['-y','-v','error','-i',path.join(out,'environment-video.mp4'),'-i',path.join(out,'environment-loopback.wav'),'-map','0:v','-map','1:a','-c:v','copy','-c:a','aac','-b:a','192k','-shortest',path.join(out,'高清候选-雨雪冰雹与声音-实机.mp4')],{windowsHide:true});if(merged.status!==0)throw Error(merged.stderr.toString());
 await command('rainAudioSample',45,12);await wait(5000);await inspect('fog');await capture('HD-07-fog');
 await command('rainAudioDay',true);await wait(800);await inspect('day-transition');
 await wait(74000);await inspect('daylight');await capture('HD-08-daylight');
 await command('rainAudioLive');await command('rainAudioReload');await wait(4500);await inspect('final-real-weather');await capture('HD-09-final-preview');
 fs.writeFileSync(path.join(out,'environment-native-review.json'),JSON.stringify({at:new Date().toISOString(),reports,musicRestored:await fetch(formal+'/radio/state').then(r=>r.json())},null,2));console.log('Environment extension review complete; actual weather restored.');
}
run().catch(error=>{fs.writeFileSync(path.join(out,'environment-native-review-partial.json'),JSON.stringify({reports,error:String(error)},null,2));console.error(error);process.exitCode=1;});
