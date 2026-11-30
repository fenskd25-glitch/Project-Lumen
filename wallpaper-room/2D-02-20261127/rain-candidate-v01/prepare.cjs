const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const parent=path.resolve(__dirname,'..');
const core=['index.html','scene.css','scene.js','scene.json','actor-live2d.js','natural-blink.js','speech-lipsync.js','bubble.css','radio/radio.css','radio/ui.js','radio/native.js','server.cjs','radio-host.cjs','assets/room-backplate.png','assets/table-front.png','live2d/runtime-v5/GuQingHe-Sofa.model3.json','live2d/runtime-v5/GuQingHe-Sofa.moc3','live2d/runtime-v5/GuQingHe-Sofa.2048/texture_00.png'];
const hashes=Object.fromEntries(core.map(name=>[name,crypto.createHash('sha256').update(fs.readFileSync(path.join(parent,name))).digest('hex')]));
let html=fs.readFileSync(path.join(parent,'index.html'),'utf8');
html=html.replace('<title>禾禾 · 沙发阅读样片</title>','<title>禾禾 · 动态雨幕独立候选</title>')
 .replace('</head>','<link rel="stylesheet" href="rain.css"></head>')
 .replace('<button id="actor"','<canvas id="rain-window" aria-hidden="true"></canvas>\n   <button id="actor"')
 .replace('<script type="module" src="radio/native.js"></script>','')
 .replace('</body>',`<aside id="rain-demo" aria-label="雨量演示"><button id="rain-hide" aria-label="收起雨量控件">×</button><strong>窗外雨幕 · 独立候选</strong><small>演示数据 · 未接天气 API · 按 H 显隐</small><div class="rain-presets"><button data-rain="0">无雨</button><button data-rain="1.5">弱雨</button><button data-rain="8">中雨</button><button data-rain="30">强雨</button></div><label class="rain-slider"><input id="rainfall" type="range" min="0" max="40" step=".5" aria-label="rainfallMmPerHour"><output id="rain-value"></output></label></aside><script src="rain.js"></script><script src="demo.js"></script></body>`);
fs.writeFileSync(path.join(__dirname,'index.html'),html);
fs.writeFileSync(path.join(__dirname,'source-manifest.json'),JSON.stringify({source:parent,hashes,referenceVideo:'C:/Users/10790/Desktop/1000592038.mp4',createdAt:new Date().toISOString()},null,2));
console.log('Independent rain candidate prepared. Existing project files unchanged.');
