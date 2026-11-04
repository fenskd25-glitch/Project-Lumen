// Browser-side adapter uses exactly the current voice/director interfaces.
export function createRendererExpression({perform,PRI,speakReplyWithText,show,readState,post}){
 return async packet=>{
  if(packet?.t!=='g06-expression'||!packet.presentation||typeof packet.presentation.text!=='string'||packet.presentation.text.length>100)return{ok:false,reason:'invalid_packet'};
  const {id,generation,presentation:p}=packet;
  const state=readState();
  if(state.userBusy||state.voiceBusy||state.quiet){if(packet.reason==='user_returned')await post({action:'ack',id,generation,status:'busy',state:readState()});return{ok:false,reason:'renderer_busy'};}
  const permit=await post({action:'permit',id,generation,state});
  if(!permit?.ok)return permit;
  const current=readState();
  if(current.userBusy||current.voiceBusy||current.quiet){if(packet.reason==='user_returned')await post({action:'ack',id,generation,status:'busy',state:readState()});return{ok:false,reason:'renderer_busy'};}
  if(!perform({id,pri:PRI.FINISH,tier:'core',mood:p.emotion,habit:false,sticker:false})){if(packet.reason==='user_returned')await post({action:'ack',id,generation,status:'cancelled',state:readState()});return{ok:false,reason:'director_suppressed'};}
  let result;
  try{result=await speakReplyWithText(p.text,p.emotion,{show,foot:packet.reason==='user_returned'?'主动回应':'任务结果'})}catch{result={status:'failed'}}
  // disabled means actual text-only display through existing voice helper.
  return post({action:'ack',id,generation,status:result?.status??'failed',state:readState()});
 };
}

