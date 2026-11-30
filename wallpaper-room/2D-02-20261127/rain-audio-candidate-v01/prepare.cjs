const fs=require('node:fs'),path=require('node:path');
const root=__dirname,parent=path.resolve(root,'..');
let html=fs.readFileSync(path.join(parent,'index.html'),'utf8');
html=html.replace('<title>禾禾 · 沙发阅读样片</title>','<title>禾禾 · 环境雨声独立候选</title>')
 .replace('</head>','<link rel="stylesheet" href="rain-audio.css"></head>')
 .replace('<canvas id="weather-window"','<img id="room-hd" src="candidate-assets/room-clear-night-hd.png" aria-hidden="true"><canvas id="outdoor-window" aria-hidden="true"></canvas><canvas id="weather-window"')
 .replace('<canvas id="rain-window" aria-hidden="true"></canvas>','<canvas id="rain-window" aria-hidden="true"></canvas><canvas id="glass-residue" aria-hidden="true"></canvas>')
 .replace('<script src="actor-live2d.js">','<script src="preview-bridge.js"></script><script src="actor-live2d.js">')
 .replace('<script type="module" src="radio/native.js"></script>','')
 .replace('</body>',`<button id="ambience-hit" type="button" aria-label="环境雨声" aria-expanded="false" aria-controls="ambience-bubble"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14a4 4 0 0 1-.5-8 6 6 0 0 1 11-1A4.5 4.5 0 0 1 18 14M8 17l-1 3m6-3-1 3m6-3-1 3"/></svg></button>
 <aside id="ambience-bubble" hidden aria-label="环境雨声控制"><button id="ambience-close" type="button" aria-label="收起环境音">×</button><label class="ambience-row"><span>环境雨声</span><input id="ambience-enabled" type="checkbox" role="switch"></label><label class="ambience-volume">音量<input id="ambience-volume" type="range" min="0" max="100" step="1" aria-label="雨声音量"><output id="ambience-percent"></output></label><p id="ambience-status" aria-live="polite"></p></aside>
 <div id="preview-label" hidden></div><script src="weather-environment.js"></script><script src="rain-audio.js"></script><script src="preview-control.js"></script></body>`);
fs.writeFileSync(path.join(root,'index.html'),html);
// Candidate-only rain tuning; preserve the accepted formal renderer source.
const rain=fs.readFileSync(path.join(parent,'window-rain.js'),'utf8')
 .replace('d.speed*(.6+.7*wet)','d.speed*(.8+3.2*wet)')
 .replace('while(beads.length<8)','while(beads.length<28)')
 .replaceAll('Math.round(wet*8)','Math.round(wet*28)')
 .replace('radius:between(1,2.1),trail:between(5,15)','radius:between(1.3,2.6),trail:between(12,28)');
fs.writeFileSync(path.join(root,'rain-enhanced.js'),rain);
html=html.replace('src="window-rain.js"','src="rain-enhanced.js"');
// Rendering quality only: the copied actor's geometry and animation logic stay intact.
const actor=fs.readFileSync(path.join(parent,'actor-live2d.js'),'utf8').replace('resolution:1.5','resolution:2.5');fs.writeFileSync(path.join(root,'actor-hd.js'),actor);
fs.writeFileSync(path.join(root,'index.html'),html.replace('src="actor-live2d.js"','src="actor-hd.js"'));
let page=fs.readFileSync(path.join(root,'index.html'),'utf8');page=page.replace('<p id="ambience-status" aria-live="polite"></p>','<p id="ambience-status" aria-live="polite"></p><details id="candidate-weather-controls"><summary>候选天气演示</summary><select id="preview-weather" aria-label="候选天气演示"><option value="live">恢复实时天气</option><option value="0">晴朗夜空</option><option value="day">晴朗白天</option><option value="2">多云</option><option value="3">阴天</option><option value="45">雾</option><option value="61">小雨</option><option value="63">中雨</option><option value="65">大雨</option><option value="73">下雪</option><option value="99">雷阵雨伴冰雹</option><option value="wet-30">停雨 30 秒的水痕</option><option value="wet-300">停雨 5 分钟的水痕</option><option value="wet-700">停雨约 12 分钟</option></select></details>');fs.writeFileSync(path.join(root,'index.html'),page);
console.log('Independent rain audio page prepared; parent source files unchanged.');
