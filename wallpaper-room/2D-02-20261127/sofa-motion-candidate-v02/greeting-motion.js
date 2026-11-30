(()=>{
 const duration=6.2,ids=["ParamGreetingHead","ParamGreetingBody","ParamSofaShoulder","ParamSofaUpperArm","ParamGreetingArm","ParamSofaArmDepth","ParamGreetingWrist","ParamSofaArmReveal"],zero=Object.fromEntries(ids.map(x=>[x,0]));
 let model=null,started=null,count=0,completed=0,dialogGreeted=false,stage='idle';
 function play(){if(started!==null||!model)return false;started=performance.now();count++;stage='notice';model.motion('Greeting',0,3);return true;}
 function sample(now=performance.now()){
  if(started===null)return {...zero,hairL:0,hairR:0};
  const t=(now-started)/1000;
  stage=t<.8?'notice':t<1.6?'lean':t<2.35?'raise':t<3.9?'wave':t<5.4?'lower':'restore';
  if(t>=duration+.25){started=null;stage='idle';completed++;}
  return {...zero,hairL:0,hairR:0};
 }
 function bind(face){const old=face.open;face.open=function(entry){const result=old.call(face,entry);if(entry==='actor'&&!dialogGreeted){dialogGreeted=true;play();}return result;};const bubble=document.getElementById('bubble');new MutationObserver(()=>{if(bubble.hidden)dialogGreeted=false;}).observe(bubble,{attributes:true,attributeFilter:['hidden']});}
 window.heheGreeting={bind,bindModel:v=>model=v,play,sample,duration,state:()=>({playing:started!==null,stage,count,completed,elapsed:started===null?0:(performance.now()-started)/1000,runtime:'CubismMotionManager: Greeting/0'})};
})();
