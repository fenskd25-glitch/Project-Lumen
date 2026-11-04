import {AsyncLocalStorage} from 'node:async_hooks';
import {createHash} from 'node:crypto';
import {ROOT_CONTEXT,trace,SpanStatusCode} from '@opentelemetry/api';
import {TracerProvider,RandomIdGenerator} from '@opentelemetry/sdk-trace';

const hash=value=>createHash('sha256').update(String(value)).digest('hex');
const safeCodes=new Set(['TRANSPORT','TIMEOUT','ABORTED','LLM_TIMEOUT','MEMOS_DSH_HOST_LLM_TIMEOUT','CONTEXT_OVERFLOW','EMPTY_RESPONSE','NO_ADAPTER']);
const usageKeys={inputTokens:'tokens.input_non_cached',cacheReadTokens:'tokens.cache_read',cacheWriteTokens:'tokens.cache_write',outputTokens:'tokens.output',totalTokens:'tokens.total_reported'};

// One explicitly selected request; this is an observer, not another dispatcher.
export function installObservation(ctx,{sessionId,requestId,spanProcessors=[]}) {
 const scope=new AsyncLocalStorage(),ids=new RandomIdGenerator();
 const provider=new TracerProvider({spanProcessors,idGenerator:{generateSpanId:()=>ids.generateSpanId(),generateTraceId:()=>scope.getStore()?.seed??ids.generateTraceId()}});
 const tracer=provider.getTracer('lumen.p1.metadata','1.0.0');
 let turn=null;
 const contextFor=span=>trace.setSpan(ROOT_CONTEXT,span);
 const err=(span,error)=>{span.setStatus({code:SpanStatusCode.ERROR});span.setAttributes({'error.type':error?.name==='AbortError'?'AbortError':error?.name==='MemosError'?'MemosError':error?.name==='LlmError'?'LlmError':'unknown','error.code':safeCodes.has(error?.code)?error.code:'unknown'});};
 const start=(name,parent,attributes={},startTime)=>tracer.startSpan(name,{attributes,...startTime===undefined?{}:{startTime}},parent);
 const attrs=()=>({'dsh.session_hash':hash(sessionId),'dsh.request_hash':hash(requestId),'dsh.turn':turn.number});
 const service={
  route(route,operation){
   if(!turn||route.sessionId!==sessionId)return operation();
   return scope.run({turn,context:scope.getStore()?.context??turn.context,phase:'memos'},operation);
  },
  async memory(name,input,operation){
   const active=scope.getStore();
   const hints=input?.contextHints;
   const belongs=active?.turn===turn||(turn&&hints?.dshSessionId===sessionId&&hints?.dshTurn===turn.number)||(turn&&input?.turnKey===sessionId+':'+turn.number);
   if(!turn||!belongs)return operation();
   const span=start(name,active?.context??turn.context,{...attrs(),'operation.phase':turn.ended?'background':'foreground'});
   try{
    const result=await scope.run({turn,context:contextFor(span),phase:'memos'},operation);
    if(Array.isArray(result?.hits))span.setAttribute('memory.result_count',result.hits.length);
    if(typeof result?.injectedContext==='string')span.setAttribute('memory.context_chars',result.injectedContext.length);
    span.setStatus({code:SpanStatusCode.OK});return result;
   }catch(error){err(span,error);throw error;}finally{span.end();}
  },
  provider,
 };
 const releases=[ctx.provide('lumenObservation',service)];
 releases.push(ctx.on('session/event',(session,event)=>{
  if(session.id!==sessionId)return;
  const d=event.data;
  if(event.type==='turn/start'&&!turn){
   const seed=hash('dsh.turn:'+sessionId+':'+d.turn).slice(0,32);
   const span=scope.run({seed},()=>start('dsh.turn',ROOT_CONTEXT,{'dsh.session_hash':hash(sessionId),'dsh.request_hash':hash(requestId),'dsh.turn':d.turn},event.time));
   turn={number:d.turn,span,context:contextFor(span),ended:false,steps:new Map()};
  }
  if(!turn)return;
  if(event.type==='user/message'&&d.source?.rpcId===requestId)turn.span.setAttribute('dsh.request_verified',true);
  if(d.turn!==undefined&&d.turn!==turn.number)return;
  if(event.type==='step/start')turn.steps.set(d.step,start('dsh.agent.step',turn.context,{...attrs(),'dsh.step':d.step},event.time));
  if(event.type==='step/end'){turn.steps.get(d.step)?.end(event.time);turn.steps.delete(d.step);}
  if(event.type==='assistant/message'){
   const span=start('answer.ready',turn.context,{...attrs(),'dsh.step':d.step,'answer.delivery':'not-observed'},event.time);span.setStatus({code:SpanStatusCode.OK});span.end(event.time);
  }
  if(event.type==='turn/end'&&!turn.ended){
   turn.ended=true;turn.span.setAttribute('dsh.terminal',d.reason?.kind??'unknown');turn.span.setStatus({code:d.reason?.kind==='completed'?SpanStatusCode.OK:SpanStatusCode.ERROR});turn.span.end(event.time);
  }
 }));
 releases.push(ctx.on('agent/pre-step',(p,next)=>{
  if(!turn||p.agent.session.id!==sessionId||p.turn!==turn.number)return next();
  return scope.run({turn,context:turn.context,phase:'agent'},next);
 },true));
 releases.push(ctx.on('llm/stream',(options,next)=>{
  const active=scope.getStore();
  if(!turn||(options.sessionId!==sessionId&&active?.turn!==turn))return next();
  return (async function*(){
   const parent=active?.context??contextFor(turn.steps.get(options.step)??turn.span);
   const role=active?.phase==='memos'?'memory_auxiliary':'main';
   const span=start('llm.generation',parent,{...attrs(),'model.role':role,'model.id':options.model,'model.provider':options.provider,'usage.observed':false});
   let iterator,failed=false;
   const childScope={turn,context:contextFor(span),phase:role==='memory_auxiliary'?'memos':'agent'};
   try{
    iterator=scope.run(childScope,next)[Symbol.asyncIterator]();
    while(true){
     const item=await scope.run(childScope,()=>iterator.next());if(item.done)break;
     const chunk=item.value;
     if(chunk.type==='usage'){
      span.setAttribute('usage.observed',true);
      for(const [key,attribute]of Object.entries(usageKeys))if(Number.isFinite(chunk.usage?.[key]))span.setAttribute(attribute,chunk.usage[key]);
     }
     if(chunk.type==='finish'&&['error','aborted'].includes(chunk.reason?.kind)){failed=true;err(span,{name:'LlmError',code:chunk.reason.failure?.code});}
     yield chunk;
    }
    if(span.isRecording()){span.setAttribute('stream.completed',true);if(!failed)span.setStatus({code:SpanStatusCode.OK});}
   }catch(error){err(span,error);throw error;}finally{
    try{await iterator?.return?.();}finally{span.end();}
   }
  })();
 },true));
 ctx.on('dispose',async()=>{for(const release of releases.reverse())if(typeof release==='function')release();await provider.shutdown();});
 return service;
}

export default {name:'lumen-observability-pilot',apply(ctx,config){return installObservation(ctx,config);}};
