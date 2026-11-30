/* One candidate-only action. Existing blink, face, voice and hit testing keep their owners. */
(()=>{
 const duration=7.8, clamp=x=>Math.max(0,Math.min(1,x));
 const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
 const envelope=(t,a,b,c,d)=>smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)));
 const zero={ParamGreetingHead:0,ParamGreetingBody:0,ParamGreetingArm:0,ParamGreetingWrist:0};
 function at(t){
  if(t<0||t>=duration)return {...zero,hairL:0,hairR:0};
  const head=envelope(t,.2,1.35,5.8,7.55),body=envelope(t,.9,2.25,5.5,7.4);
  const arm=envelope(t,1.9,3.25,4.85,6.6),wrist=envelope(t,3.15,3.55,4.4,4.85)*Math.sin((t-3.15)*Math.PI*2*1.05)*.65;
  const lag=envelope(t-.18,.9,2.25,5.5,7.4)-body;
  return {ParamGreetingHead:head,ParamGreetingBody:body*.85,ParamGreetingArm:arm*.96,ParamGreetingWrist:wrist,hairL:lag*.55,hairR:-lag*.45};
 }
 let started=null,count=0,completed=0,dialogGreeted=false,last={...zero,hairL:0,hairR:0},stage='idle';
 function play(){if(started!==null)return false;started=performance.now();count++;stage='notice';return true;}
 function sample(now=performance.now()){
  if(started===null)return last={...zero,hairL:0,hairR:0};
  const t=(now-started)/1000;last=at(t);
  stage=t<1.4?'notice':t<2.6?'lean':t<3.3?'raise':t<4.9?'wave':t<6.6?'lower':'restore';
  if(t>=duration){started=null;stage='idle';completed++;window.dispatchEvent(new Event('hehe:greeting-finished'));}
  return last;
 }
 function bind(face){
  const original=face.open;
  face.open=function(entry){const result=original.call(face,entry);if(entry==='actor'&&!dialogGreeted){dialogGreeted=true;play();}return result;};
  const bubble=document.getElementById('bubble');
  new MutationObserver(()=>{if(bubble.hidden)dialogGreeted=false;}).observe(bubble,{attributes:true,attributeFilter:['hidden']});
 }
 window.heheGreeting={bind,play,sample,at,duration,state:()=>({playing:started!==null,stage,count,completed,elapsed:started===null?0:(performance.now()-started)/1000,parameters:{...last}})};
})();
