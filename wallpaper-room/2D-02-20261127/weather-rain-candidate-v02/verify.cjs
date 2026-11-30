const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=__dirname,read=name=>JSON.parse(fs.readFileSync(path.join(root,name),'utf8').replace(/^\uFEFF/,''));
const {mapWeather}=require('./weather-map.js'),review=read('evidence/Lively-weather-review.json');
const byLabel=Object.fromEntries(review.reports.map(r=>[r.label,r]));
for(const r of review.reports){assert(r.isLively);assert(r.modelReady);assert.equal(r.pointerEvents,'none');assert.deepEqual(r.targets,{radio:'radio-hit',book:'book',actor:'actor'});assert.equal(r.mapping.measuredRainfallMmPerHour,null);}
const actual=byLabel[0],restored=byLabel[8];assert.equal(actual.mode,'live');assert.equal(actual.weather.status,'fresh');assert.equal(actual.weather.source,'open-meteo');assert.equal(restored.mode,'live');assert.equal(restored.weather.upstreamRequests,1);
assert.equal(restored.rain.rainfallMmPerHour,mapWeather(restored.weather).rendererPresetValue);
const samples=[1,2,3,4,5].map(k=>byLabel[k]);assert.deepEqual(samples.map(s=>s.mapping.category),['none','light','moderate','heavy','storm']);assert.equal(samples[0].rain.dropCount,0);assert.equal(samples[0].rain.beadCount,0);
for(let i=1;i<samples.length;i++){assert(samples[i].rain.dropCount>samples[i-1].rain.dropCount);assert(samples[i].rain.beadCount>samples[i-1].rain.beadCount);}
assert(byLabel[99].rain.currentMmPerHour>byLabel[2].rain.currentMmPerHour);assert(byLabel[99].rain.currentMmPerHour<byLabel[99].rain.rainfallMmPerHour);
assert.equal(mapWeather({code:71,condition:'snow'}).rendererPresetValue,0);assert.equal(mapWeather({code:3,condition:'cloudy'}).rendererPresetValue,0);
const moved=byLabel[7].rain.beads.filter((b,i)=>{const a=byLabel[5].rain.beads[i];return a&&b.x===a.x&&b.y>a.y;}).length;assert(moved>0);
const manifest=read('source-manifest.json'),untouched={};for(const [file,hash] of Object.entries(manifest.hashes)){untouched[file]=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')===hash;assert(untouched[file],file+' changed');}
const summary={at:new Date().toISOString(),liveP1Weather:true,city:actual.weather.city,observedAt:actual.weather.observed_at,actualCode:actual.weather.code,actualTemperature:actual.weather.outdoor_celsius,actualCategory:actual.mapping.category,upstreamRequests:restored.weather.upstreamRequests,cacheMinutes:restored.weather.cacheTtlMs/60000,measuredRainfallAvailable:false,sampleCategories:samples.map(s=>({code:s.weather.code,category:s.mapping.category,drops:s.rain.dropCount,beads:s.rain.beadCount})),smoothTransition:{from:byLabel[2].rain.currentMmPerHour,intermediate:byLabel[99].rain.currentMmPerHour,target:byLabel[99].rain.rainfallMmPerHour},trackedBeadsMovingDown:moved,liveModeRestored:true,filesUnchanged:untouched};
fs.writeFileSync(path.join(root,'evidence/verification.json'),JSON.stringify(summary,null,2));console.log(JSON.stringify(summary));
