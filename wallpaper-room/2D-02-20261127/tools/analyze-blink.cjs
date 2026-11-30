const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=path.join(__dirname,'../evidence'),raw=JSON.parse(fs.readFileSync(path.join(out,'Lively-自然眨眼-实测.json'),'utf8')),ids=Object.keys(raw.parameterInfo);
const samples=raw.samples.filter(s=>ids.every(id=>Number.isFinite(s[id])));
const ranges=Object.fromEntries(ids.map(id=>[id,{min:Math.min(...samples.map(s=>s[id])),max:Math.max(...samples.map(s=>s[id]))}]));
let closedEpisodes=0,restoredEpisodes=0,monotonicViolations=0;
for(let i=0;i<samples.length;i++){
 const s=samples[i],p=samples[i-1];
 if(s.phase==='closed'&&p?.phase!=='closed')closedEpisodes++;
 if(s.phase==='wait'&&p?.phase==='opening'&&s.ParamEyeLOpen===1&&s.ParamEyeROpen===1)restoredEpisodes++;
 if(p&&p.phase===s.phase&&((s.phase==='closing'&&s.ParamEyeLOpen>p.ParamEyeLOpen+1e-7)||(s.phase==='opening'&&s.ParamEyeLOpen<p.ParamEyeLOpen-1e-7)))monotonicViolations++;
}
const eyeDifference=Math.max(...samples.map(s=>Math.abs(s.ParamEyeLOpen-s.ParamEyeROpen))),durations=raw.cycles.map(c=>c.end-c.start);
assert.equal(raw.source,'Lively WebView2 actual renderer');assert(raw.durationMs>=120000);assert.equal(eyeDifference,0);
for(const id of ['ParamEyeLOpen','ParamEyeROpen'])assert.deepEqual(ranges[id],{min:0,max:1});
assert(closedEpisodes>=10&&restoredEpisodes===raw.completedBlinks);assert.equal(monotonicViolations,0);
for(const id of ['ParamBreath','ParamAngleZ','ParamHairL','ParamHairR'])assert(ranges[id].max-ranges[id].min>.1,id+' stopped');
const before=fs.readFileSync(path.join(__dirname,'../run/before-blink-A2/actor-live2d.js'),'utf8'),after=fs.readFileSync(path.join(__dirname,'../actor-live2d.js'),'utf8');
const hitCode=s=>s.slice(s.indexOf('  const hitCanvas='),s.indexOf("  model.internalModel.on('beforeModelUpdate'"));
assert.equal(hitCode(before),hitCode(after));
const result={status:'PASS',source:raw.source,durationMs:raw.durationMs,recordedFrames:raw.samples.length,validFrames:samples.length,excludedStartupFrames:raw.samples.length-samples.length,exclusionReason:'首次渲染回调发生时尚未获得模型更新参数；原始记录保留不改写',completedBlinks:raw.completedBlinks,closedEpisodes,restoredEpisodes,monotonicViolations,maxEyeDifference:eyeDifference,intervalMs:{min:Math.min(...raw.intervalsMs),max:Math.max(...raw.intervalsMs)},cycleMs:{min:Math.min(...durations),max:Math.max(...durations)},parameterInfo:raw.parameterInfo,ranges,snapshots:raw.snapshots,hitTestSourceUnchanged:true,rawFile:'Lively-自然眨眼-实测.json',at:raw.at};
fs.writeFileSync(path.join(out,'Lively-自然眨眼-验收.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
