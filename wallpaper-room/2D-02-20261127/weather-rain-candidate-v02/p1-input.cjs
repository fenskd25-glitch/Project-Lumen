// Imports the ACCEPTED P1 adapter unchanged; no new upstream API/client/timer.
const fs=require('node:fs'),path=require('node:path');
const p1=path.resolve(__dirname,'../../P1'),configFile=path.join(p1,'private-run/weather-config.json');
const {createWeather}=require(path.join(p1,'candidate/weather.cjs'));
const read=file=>JSON.parse(fs.readFileSync(file,'utf8').replace(/^\uFEFF/,''));
function createP1Input(){
 const config=read(configFile),out=path.join(__dirname,'evidence');let requests=0,lastSaved;
 const previousFile=path.join(__dirname,'run/weather-cache.json');
 const initial=fs.existsSync(previousFile)?read(previousFile):read(path.join(p1,'private-run/room-state.json')).weather;
 const weather=createWeather({readConfig:()=>read(configFile),initial,request:async(url,options)=>{
  requests++;const started=new Date().toISOString();
  try{const response=await fetch(url,options),text=await response.clone().text();
   fs.writeFileSync(path.join(out,'real-weather-response.json'),text);
   fs.writeFileSync(path.join(out,'real-weather-request.json'),JSON.stringify({url:String(url),started,finished:new Date().toISOString(),status:response.status,requests,adapter:'P1/candidate/weather.cjs',cityConfig:'P1/private-run/weather-config.json'},null,2));return response;
  }catch(error){fs.writeFileSync(path.join(out,'real-weather-error.json'),JSON.stringify({started,error:error.message,requests},null,2));throw error;}
 }});
 async function snapshot(){const value=await weather.refreshIfDue();if(value.fetched_at&&value.fetched_at!==lastSaved){fs.writeFileSync(previousFile,JSON.stringify(value,null,2));lastSaved=value.fetched_at;}return {...value,city:config.city,cacheTtlMs:45*60000,upstreamRequests:requests};}
 return {snapshot};
}
module.exports={createP1Input};
