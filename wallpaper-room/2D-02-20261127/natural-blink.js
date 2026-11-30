window.createHeheBlink=(now=performance.now(),random=Math.random)=>{
 const closeMs=140,holdMs=55,openMs=190;
 const gap=()=>2800+random()*3700,smooth=t=>t*t*(3-2*t);
 let nextAt=now+gap(),startedAt=null,value=1,phase='wait',completed=0,lastCycle=null;
 return {
  sample(time){
   if(startedAt===null){if(time<nextAt){value=1;phase='wait';return value;}startedAt=time;}
   const age=time-startedAt;
   if(age<closeMs){phase='closing';value=1-smooth(age/closeMs);}
   else if(age<closeMs+holdMs){phase='closed';value=0;}
   else if(age<closeMs+holdMs+openMs){phase='opening';value=smooth((age-closeMs-holdMs)/openMs);}
   else{completed++;lastCycle={start:startedAt,end:time};startedAt=null;nextAt=time+gap();phase='wait';value=1;}
   return value;
  },
  state:()=>({value,phase,completed,lastCycle,nextAt,durations:{closeMs,holdMs,openMs},intervalRangeMs:[2800,6500]})
 };
};
