import{validProactiveExpression}from'./vendor/stage/lib/proactive/prompt-contract.js';
// Runtime observations, not identity or ownership assertions.
export function readDshRuntime({bridge,broker,sessionId,renderer,now=Date.now}){
 const native=bridge.stateOf(sessionId),audio=broker.inspect();
 const fresh=renderer?.sessionId===sessionId&&Number.isFinite(renderer.at)&&now()-renderer.at>=0&&now()-renderer.at<=15000;
 const s=fresh?renderer:null;
 return {appScene:renderer?.sessionId===sessionId?(renderer.appScene??'unknown'):'unknown',aiBusy:native?.status!=='idle',playbackBusy:audio.busy===true||audio.uncertain===true,
 voiceBusy:s?.voiceBusy===true,userBusy:!s||s.userBusy===true||s.quiet===true,
 idleSeconds:s&&Number.isFinite(s.idleSeconds)&&s.idleSeconds>=0?s.idleSeconds:undefined};
}
export function createTrustedContext({bridge,controlledProfile}){
 if(typeof controlledProfile?.host?.withMemorySession!=='function')throw Error('G04_CONTROLLED_PROFILE_REQUIRED');
 return async()=>{const id=await bridge.resolvePrimary();if(!id)throw Error('PRIMARY_REQUIRED');
  // Existing host rechecks bootstrap, W8 active, W7 owner and durable native header.
  // namespaceFor is metadata resolution only; no MemOS read/write is called.
  return controlledProfile.host.withMemorySession(id,'g06-context-check',async({namespace})=>({trusted:{sessionId:id},relationship:{source:'g04-published-owner',namespace}}));};
}
export function terminalSummary({context,source,signal},{successText}={}){
 if(signal?.aborted)throw Error('CANCELLED');
 if(source!=='task-notification'||!['task_result','task_failure'].includes(context?.intent))throw Error('INTENT_REFUSED');
 // Bounded factual feedback, not a forged user message or another LLM/memory hook.
 if(context.intent==='task_result'&&successText!==undefined&&!validProactiveExpression(successText))throw Error('INVALID_TASK_SUCCESS_TEXT');
 return {text:context.intent==='task_result'?(successText??'这项任务已经完成。'):'这项任务最终失败了，错误记录已保留。',warnings:[]};
}

export function activityReturnSummary({context,source,signal}){
 if(signal?.aborted)throw Error('CANCELLED');
 if(source!=='activity-notification'||context?.intent!=='activity_return'||context.reason!=='user_returned')throw Error('INTENT_REFUSED');
 return{text:'回来啦。',warnings:[]};
}
