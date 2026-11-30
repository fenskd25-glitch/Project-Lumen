const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=__dirname,parent=path.resolve(root,'..'),p1=path.resolve(parent,'../P1');
for(const name of ['run','evidence'])fs.mkdirSync(path.join(root,name),{recursive:true});
let html=fs.readFileSync(path.join(parent,'index.html'),'utf8');
html=html.replace('<title>禾禾 · 沙发阅读样片</title>','<title>禾禾 · 实时天气雨幕独立候选</title>')
 .replace('</head>','<link rel="stylesheet" href="weather.css"></head>')
 .replace('<canvas id="rain-window"','<canvas id="weather-window" aria-hidden="true"></canvas>\n   <canvas id="rain-window"')
 .replace('<script type="module" src="radio/native.js"></script>','')
 .replace('</body>',`<aside id="weather-info"><strong id="weather-condition">正在读取 P1 天气…</strong><div id="weather-detail"></div><small id="weather-source"></small></aside><script src="weather-map.js"></script><script src="weather-bind.js"></script></body>`);
fs.writeFileSync(path.join(root,'index.html'),html);
const paths=['index.html','server.cjs','scene.js','actor-live2d.js','natural-blink.js','speech-lipsync.js','bubble.css','scene.css','scene.json','window-rain.js','window-rain.css','radio/native.js','radio/ui.js','radio/radio.css','assets/room-backplate.png','live2d/runtime-v5/GuQingHe-Sofa.moc3'].map(name=>path.join(parent,name));
paths.push(path.join(p1,'candidate/weather.cjs'),path.join(p1,'private-run/weather-config.json'));
fs.writeFileSync(path.join(root,'source-manifest.json'),JSON.stringify({createdAt:new Date().toISOString(),hashes:Object.fromEntries(paths.map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]))},null,2));
console.log('Independent P1 weather/rain candidate prepared; original files and city config untouched.');
