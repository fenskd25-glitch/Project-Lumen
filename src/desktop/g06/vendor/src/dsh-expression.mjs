import{createProactiveContext}from'../stage/lib/proactive/prompt-contract.js';
import{createHash}from'node:crypto';

// Provider/context are server-owned ports. There is no network listener, persona
// copy, synthetic user message, model client, memory write or player here.
export function createDshExpressionAdapter({resolveContext,dispatchIntent}){
  if(typeof resolveContext!=='function'||typeof dispatchIntent!=='function')throw Error('DSH_EXPRESSION_PORTS_REQUIRED');
  return{
    resolveRuntimeContext:async intent=>{
      const context=await resolveContext(intent);
      if(!context?.trusted?.sessionId||!context.relationship)throw Error('DSH_TRUSTED_CONTEXT_UNAVAILABLE');
      if(intent?.event?.sessionHash&&createHash('sha256').update(context.trusted.sessionId).digest('hex')!==intent.event.sessionHash)throw Error('DSH_TARGET_CHANGED');
      return context;
    },
    generate:async(target,userText,options)=>{
      if(userText!=='')throw Error('PROACTIVE_IS_NOT_USER_INPUT');
      const context=createProactiveContext(options.proactiveIntent);
      const result=await dispatchIntent({target,context,signal:options.signal,source:context.reason==='user_returned'?'activity-notification':'task-notification',relationship:options.relationship});
      if(typeof result?.text!=='string')throw Error('DSH_EXPRESSION_RESULT_INVALID');
      return result;
    }
  };
}
