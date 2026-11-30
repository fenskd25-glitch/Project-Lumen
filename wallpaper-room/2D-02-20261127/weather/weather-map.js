// P1 supplies a WMO phenomenon code, NOT a measured rainfall rate.
// Values below select the already-approved renderer presets only.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.HeheWeatherMapping=api;})(globalThis,()=>{
 const categories={none:{label:'无雨',value:0},light:{label:'小雨',value:1.5},moderate:{label:'中雨',value:8},heavy:{label:'大雨',value:18},storm:{label:'强阵雨 / 暴雨视觉档',value:30}};
 const codeCategories={0:'none',1:'none',2:'none',3:'none',45:'none',48:'none',51:'light',53:'light',55:'light',56:'light',57:'light',61:'light',63:'moderate',65:'heavy',66:'light',67:'heavy',71:'none',73:'none',75:'none',77:'none',80:'light',81:'moderate',82:'storm',85:'none',86:'none',95:'moderate',96:'moderate',97:'storm',99:'storm'};
 const phenomena={0:'晴',1:'大部晴朗',2:'多云',3:'阴',45:'雾',48:'雾凇',51:'轻毛毛雨',53:'中等毛毛雨',55:'密集毛毛雨',56:'轻冻毛毛雨',57:'密集冻毛毛雨',61:'小雨',63:'中雨',65:'大雨',66:'轻冻雨',67:'强冻雨',71:'小雪',73:'中雪',75:'大雪',77:'雪粒',80:'小阵雨',81:'中阵雨',82:'强阵雨',85:'小阵雪',86:'强阵雪',95:'雷暴',96:'雷暴伴小冰雹',97:'强雷暴',99:'雷暴伴大冰雹'};
 function mapWeather(weather={}){
  const category=codeCategories[weather.code],preset=categories[category];
  const dryShade=weather.condition==='fog'?.055:weather.condition==='cloudy'?.035:weather.condition==='snow'?.02:0;
  return {basis:'weather-code',measuredRainfallMmPerHour:null,code:weather.code,phenomenon:phenomena[weather.code]||'未知现象',category:category||'unknown',label:preset?.label||'未取得天气类别',rendererPresetValue:preset?.value??null,environmentShade:(weather.is_day===false?.015:0)+(category==='none'?dryShade:0)};
 }
 return {mapWeather,categories};
});
