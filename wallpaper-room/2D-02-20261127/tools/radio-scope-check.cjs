const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const files=['scene.js','actor-live2d.js','natural-blink.js','speech-lipsync.js','launch.cjs','bubble.css','scene.json'];
const untouched={};for(const name of files){const backup=['run/before-radio-A','run/before-face-C'].map(p=>path.join(root,p,name)).find(p=>fs.existsSync(p));assert(backup,'Missing baseline: '+name);untouched[name]=hash(path.join(root,name))===hash(backup);assert(untouched[name],name+' changed');}
const source=JSON.parse(fs.readFileSync(path.join(root,'radio/source.json'),'utf8'));
const installedPluginUnchanged=hash(path.join(source.installed,'lib/client.js'))===source.sourceSHA256;assert(installedPluginUnchanged);
const result={at:new Date().toISOString(),untouched,installedPluginUnchanged,scope:'Only radio controls, adapter, existing room server routes and page imports. No formal Host configuration changes.'};
fs.writeFileSync(path.join(root,'evidence/Radio-范围保留检查.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
