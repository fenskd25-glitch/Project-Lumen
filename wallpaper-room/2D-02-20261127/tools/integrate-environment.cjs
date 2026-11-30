const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),candidate=path.join(root,'rain-audio-candidate-v01'),backup=path.join(root,'run/before-environment-integration');
if(fs.existsSync(backup))throw Error('Integration backup already exists');
fs.mkdirSync(backup,{recursive:true});
for(const name of ['index.html','server.cjs'])fs.copyFileSync(path.join(root,name),path.join(backup,name));
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const preserve=['scene.js','scene.css','bubble.css','natural-blink.js','actor-live2d.js','speech-lipsync.js','radio/native.js','radio/ui.js','radio-host.cjs','radio/dsh-music-player.js','weather/p1-input.cjs','weather/weather-map.js','weather/weather-bind.js','window-rain.js','launch.cjs'];
fs.writeFileSync(path.join(backup,'preserved.json'),JSON.stringify(preserve.map(file=>({file,sha256:hash(path.join(root,file))})),null,2));
const files=['environment/rain.js','environment/actor-hd.js','environment/weather-environment.js','environment/rain-audio.js','environment/environment.css','environment/assets/clear-night.png','environment/assets/outdoor-day.png','environment/audio/rain-loop.wav'];
for(const file of files)fs.mkdirSync(path.dirname(path.join(root,file)),{recursive:true});
const copy=(from,to)=>fs.copyFileSync(path.join(candidate,from),path.join(root,to));
copy('rain-enhanced.js','environment/rain.js');copy('actor-hd.js','environment/actor-hd.js');
copy('assets/room-clear-night-hd.png','environment/assets/clear-night.png');copy('assets/outdoor-day-source.png','environment/assets/outdoor-day.png');copy('audio/rain-loop.wav','environment/audio/rain-loop.wav');copy('audio/来源与许可.md','environment/audio/来源与许可.md');copy('audio/source-and-processing.json','environment/audio/source-and-processing.json');
fs.writeFileSync(path.join(root,'environment/weather-environment.js'),fs.readFileSync(path.join(candidate,'weather-environment.js'),'utf8').replace('candidate-assets/outdoor-day-source.png','environment/assets/outdoor-day.png'));
fs.writeFileSync(path.join(root,'environment/rain-audio.js'),fs.readFileSync(path.join(candidate,'rain-audio.js'),'utf8').replace('audio/rain-loop.wav','environment/audio/rain-loop.wav'));
fs.writeFileSync(path.join(root,'environment/environment.css'),fs.readFileSync(path.join(candidate,'rain-audio.css'),'utf8').split('\n').filter(line=>!line.includes('#preview-label')&&!line.includes('#candidate-weather-controls')).join('\n'));
const source=fs.readFileSync(path.join(candidate,'index.html'),'utf8');
const controls=source.slice(source.indexOf('<button id="ambience-hit"'),source.indexOf('<div id="preview-label"')).replace(/<details id="candidate-weather-controls">[\s\S]*?<\/details>/,'');
let html=fs.readFileSync(path.join(root,'index.html'),'utf8')
 .replace('</head>','<link rel="stylesheet" href="environment/environment.css"></head>')
 .replace('<canvas id="weather-window"','<img id="room-hd" src="environment/assets/clear-night.png" aria-hidden="true"><canvas id="outdoor-window" aria-hidden="true"></canvas><canvas id="weather-window"')
 .replace('<canvas id="rain-window" aria-hidden="true"></canvas>','<canvas id="rain-window" aria-hidden="true"></canvas><canvas id="glass-residue" aria-hidden="true"></canvas>')
 .replace('src="actor-live2d.js"','src="environment/actor-hd.js"').replace('src="window-rain.js"','src="environment/rain.js"')
 .replace('</body>',controls+'<script src="environment/weather-environment.js"></script><script src="environment/rain-audio.js"></script></body>');
fs.writeFileSync(path.join(root,'index.html'),html);
let server=fs.readFileSync(path.join(root,'server.cjs'),'utf8').replace("const types={","const types={'.wav':'audio/wav',").replace('const allowed=[','const allowed=['+files.map(file=>JSON.stringify(file)).join(',')+',');fs.writeFileSync(path.join(root,'server.cjs'),server);
fs.writeFileSync(path.join(root,'environment/integration.json'),JSON.stringify({at:new Date().toISOString(),candidate,backup,files,weather:'Existing P1 via /state; real weather only',music:'Existing native dsh-music-player',tts:'Existing speech adapter, no preview suppression'},null,2));
console.log(JSON.stringify({integrated:files.length,backup}));
