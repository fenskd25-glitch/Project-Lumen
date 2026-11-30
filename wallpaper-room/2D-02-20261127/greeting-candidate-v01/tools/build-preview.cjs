const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),parent=path.dirname(root);
let html=fs.readFileSync(path.join(parent,'index.html'),'utf8');
html=html.replace(/<title>.*?<\/title>/,'<title>禾禾 · 招呼动作独立候选</title>');
html=html.replace('environment/actor-hd.js','actor.js').replace('<script src="actor.js">','<script src="greeting-motion.js"></script><script src="actor.js">');
html=html.replace('<script type="module" src="radio/native.js"></script>','');
html=html.replace('http://127.0.0.1:58134/speech-lipsync.js','speech-preview.js');
html=html.replace('</body>','<script src="review.js"></script></body>');
fs.writeFileSync(path.join(root,'index.html'),html);
let actor=fs.readFileSync(path.join(parent,'environment/actor-hd.js'),'utf8');
actor=actor.replace('/model/GuQingHe-Sofa.model3.json','/model/Generated_artwork.model3.json');
actor=actor.replace("'ParamGaze'];","'ParamGaze','ParamGreetingBody','ParamGreetingHead','ParamGreetingArm','ParamGreetingWrist'];");
actor=actor.replace('window.heheFace=face;','window.heheFace=face;window.heheGreeting.bind(face);');
actor=actor.replace('for(const [id,v] of Object.entries(values))core.setParameterValueById(id,v);',`const greeting=window.heheGreeting.sample(now);
   values.ParamHairL=Math.max(-1,Math.min(1,(values.ParamHairL||0)+greeting.hairL));
   values.ParamHairR=Math.max(-1,Math.min(1,(values.ParamHairR||0)+greeting.hairR));
   for(const [id,v] of Object.entries(values))core.setParameterValueById(id,v);
   for(const id of ['ParamGreetingBody','ParamGreetingHead','ParamGreetingArm','ParamGreetingWrist'])core.setParameterValueById(id,poseOverride?.[id]??greeting[id]);`);
fs.writeFileSync(path.join(root,'actor.js'),actor);
let speech=fs.readFileSync(path.join(parent,'speech-lipsync.js'),'utf8');
speech=speech.replace('window.heheSpeech={enqueue,sample,audio,state:',`async function playCached(){
 const analysis=await analyse(await fetch('/review-speech.wav').then(r=>r.arrayBuffer()));envelope=analysis.values;reference=analysis.reference;audio.src='/review-speech.wav';
 audio.onplaying=()=>{phase='playing';};audio.onpause=()=>{phase=audio.ended?'idle':'paused';};audio.onended=()=>{phase='idle';envelope=null;};await audio.play();
}
window.heheSpeech={enqueue:()=>Promise.resolve({skipped:'independent-preview-mirror'}),playCached,sample,audio,state:`);
fs.writeFileSync(path.join(root,'speech-preview.js'),speech);
console.log('Built candidate-only runtime. Formal source files unchanged.');
