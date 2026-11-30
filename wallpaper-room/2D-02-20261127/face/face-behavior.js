// Presentation only: existing events + existing local reply rules, no model calls.
function createHeheFaceController(planEmotion){
 let dialog=false,activity='sofa-reading-v01',busy=false,bookUntil=0,replyUntil=0;
 let reply={name:'neutral',mouth:0,brow:0},override=null,last=performance.now();
 let values={ParamMouthForm:0,ParamBrowForm:0,ParamGaze:.85};
 let nextGlance=last+10000+Math.random()*6000,glanceUntil=0;
 let selected='neutral',gazeReason='reading';
 function classify(text){
  const result=planEmotion(text);
  let mood=result.emotion;
  // Only a small addition for explicit, mild self-expressed helplessness.
  if(mood==='neutral'&&/(?:我(?:有点|也)?无奈|真拿你没办法|唉[，。…])/.test(text))mood='pout';
  if(['happy','excited','love','shy','playful'].includes(mood))return {name:'smile',mouth:.8,brow:0};
  if(['thinking','confused'].includes(mood))return {name:'thinking',mouth:0,brow:.9};
  if(['pout','angry','grumpy','sweat','sad','gloomy'].includes(mood))return {name:'wry',mouth:-.8,brow:.55};
  return {name:'neutral',mouth:0,brow:0};
 }
 function onReply(text){reply=classify(text);replyUntil=performance.now()+6000;busy=false;}
 function event(value){
  if(value.t==='turn-start')busy=true;
  else if(value.t==='turn-end')busy=false;
  else if(value.t==='assistant'&&value.text)onReply(value.text);
 }
 function setContext(value){dialog=!!value.dialog;activity=value.activity||activity;}
 function open(entry){if(entry==='book')bookUntil=performance.now()+1700;else bookUntil=0;}
 function sample(now,speech){
  const dt=Math.min(.1,Math.max(0,(now-last)/1000));last=now;
  const speaking=['preparing','playing','waiting','paused'].includes(speech.phase);
  const currentDialog=override?.dialog??dialog,currentActivity=override?.activity??activity;
  let expression=busy?{name:'thinking',mouth:0,brow:.72}:speaking||now<replyUntil?reply:{name:'neutral',mouth:0,brow:0};
  let gaze;
  if(now<bookUntil){gaze=1;gazeReason='book-click';}
  else if(speaking||currentDialog||busy){gaze=0;gazeReason=speaking?'speech':'dialogue';}
  else{
   if(now>=nextGlance){glanceUntil=now+1500+Math.random()*700;nextGlance=now+10000+Math.random()*7000;}
   gaze=now<glanceUntil?-.35:currentActivity.includes('reading')?.85:0;
   gazeReason=now<glanceUntil?'quiet-room-glance':currentActivity.includes('reading')?'reading':'idle';
  }
  if(override){
   const poses={neutral:{name:'neutral',mouth:0,brow:0},smile:{name:'smile',mouth:1,brow:0},thinking:{name:'thinking',mouth:0,brow:1},wry:{name:'wry',mouth:-1,brow:.65}};
   expression=poses[override.expression]||expression;
   if(override.gaze){gaze=({viewer:0,book:1,room:-1})[override.gaze];gazeReason='review';}
  }
  selected=expression.name;
  for(const [id,target] of Object.entries({ParamMouthForm:expression.mouth,ParamBrowForm:expression.brow,ParamGaze:gaze})){
   values[id]+=(target-values[id])*(1-Math.exp(-dt/(id==='ParamGaze'?.28:.24)));
   if(Math.abs(target-values[id])<.0005)values[id]=target;
  }
  return {...values};
 }
 return {event,setContext,open,sample,onReply,finished:()=>{replyUntil=performance.now()+900;},state:()=>({expression:selected,gazeReason,dialog,activity,busy,...values}),classify,setReview:value=>{override=value;},resume:()=>{override=null;}};
}
