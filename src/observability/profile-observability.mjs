import fs from 'node:fs';
import path from 'node:path';
import {AsyncLocalStorage} from 'node:async_hooks';
import {createHash} from 'node:crypto';
import {SimpleSpanProcessor} from '@opentelemetry/sdk-trace';
import {installObservation} from './observability.mjs';
import {observeG04Start} from './observe-g04-start.mjs';
const hash=value=>createHash('sha256').update(String(value)).digest('hex');

export function installProductionObservation(ctx,{outputFile},port) {
 if(!path.isAbsolute(outputFile))throw Error('P1_LOCAL_OUTPUT_REQUIRED');
 fs.mkdirSync(path.dirname(outputFile),{recursive:true});fs.closeSync(fs.openSync(outputFile,'a'));
 const scope=new AsyncLocalStorage(),starts=new Map(),running=new Map(),requests=new Map(),sourceIndex=new Map(),exportIndex=new Map();
 const exportKey=a=>JSON.stringify([a['dsh.session_hash'],a['dsh.turn'],a['dsh.request_hash']]);
 const exporter={export(spans,done){
  try{
   const rows=spans.map(s=>{const r=exportIndex.get(exportKey(s.attributes));return{name:s.name,traceId:s.spanContext().traceId,spanId:s.spanContext().spanId,parentSpanId:s.parentSpanContext?.spanId??null,startTime:s.startTime,endTime:s.endTime,duration:s.duration,status:s.status,attributes:{...s.attributes,'dsh.request_verified':!!r,'dsh.request_verification':r?'native.inbox.claimed':'unverified',...(r?{'dsh.channel':r.origin.channel,'dsh.source_event_hash':hash(r.origin.eventId),'dsh.source_session_hash':hash(r.sourceSessionId)}:{})}};});
   fs.appendFileSync(outputFile,rows.map(row=>JSON.stringify(row)+'\n').join(''));done({code:0});
  }catch{done({code:1,error:Error('P1_LOCAL_EXPORT_FAILED')});}
 },async shutdown(){}};
 const processor=new SimpleSpanProcessor({exporter});
 const forInput=input=>sourceIndex.get(input?.turnKey)??(typeof input?.sessionId==='string'&&input.sessionId.startsWith('g04-')?sourceIndex.get(input.sessionId.slice(4)):undefined);
 const memory=(r,name,input,operation)=>scope.run(r,()=>r.service.memory(name,{contextHints:{dshSessionId:r.sessionId,dshTurn:r.turn}},operation));
 const service={
  route(route,operation){const r=scope.getStore()??running.get(route.sessionId);return r?scope.run(r,()=>r.service.route(route,operation)):operation();},
  memory(name,input,operation){const r=forInput(input)??scope.getStore();return r?memory(r,name,input,operation):operation();},
 };
 const releases=[ctx.provide('lumenObservation',service)];
 function create(session,event,message,origin){
  const sessionId=session.id,turn=event.data.turn,requestId=message.source.rpcId;
  const key=JSON.stringify([sessionId,turn,requestId]);if(requests.has(key))return;
  const sourceSessionId=origin.sourceSessionId??sessionId;
  const sourceKey=hash(JSON.stringify(['dsh',sourceSessionId,origin.eventId]));
  const r={key,sessionId,turn,requestId,sourceSessionId,sourceKey,origin:Object.freeze({...origin}),eventHandler:null,dispose:null,service:null};
  const local=new Proxy(ctx,{get(target,name){
   if(name==='provide')return (_name,value)=>{r.service=value;return()=>{};};
   if(name==='on')return (eventName,handler,...args)=>{
    if(eventName==='session/event'){r.eventHandler=handler;return()=>{r.eventHandler=null;};}
    if(eventName==='dispose'){r.dispose=handler;return()=>{};}
    let wrapped=handler;
    if(eventName==='llm/stream')wrapped=(options,next)=>{
     const active=scope.getStore();return active===r||!active&&running.get(options.sessionId)===r?handler(options,next):next();
    };
    return target.on(eventName,wrapped,...args);
   };
   const value=Reflect.get(target,name);return typeof value==='function'?value.bind(target):value;
  }});
  requests.set(key,r);sourceIndex.set(sourceKey,r);running.set(sessionId,r);
  exportIndex.set(JSON.stringify([hash(sessionId),turn,hash(requestId)]),r);
  installObservation(local,{sessionId,requestId,spanProcessors:[processor]});
  // Replay only the actual start to this observer; no native event or user message is created.
  r.eventHandler(session,event);
 }
 releases.push(ctx.on('session/event',(session,event)=>{
  if(event.type==='turn/start'){starts.set(session.id,event);return;}
  const r=running.get(session.id);if(!r)return;
  if(event.data?.turn!==undefined&&event.data.turn!==r.turn)return;
  r.eventHandler?.(session,event);
  if(event.type==='turn/end'){running.delete(session.id);starts.delete(session.id);}
 }));
 releases.push(ctx.on('agent/inbox/claimed',({agent,message,turn})=>{
  const session=agent.session,event=starts.get(session.id),rpcId=message.source?.rpcId;
  if(event?.data.turn!==turn||message.source?.kind!=='user'||typeof rpcId!=='string')return;
  const origin=port.requestOrigins.get(JSON.stringify([session.id,rpcId]));
  if(!origin||origin.sessionId!==session.id||!['dsh','weixin'].includes(origin.channel)||typeof origin.eventId!=='string')return;
  // G04's first-step contract accepts one user origin per turn; never merge another origin.
  if(running.has(session.id))return;
  create(session,event,message,origin);
 }));
 releases.push(ctx.on('agent/pre-step',(payload,next)=>{
  const r=running.get(payload.agent.session.id);return r?.turn===payload.turn?scope.run(r,next):next();
 },true));
 ctx.on('dispose',async()=>{
  for(const release of releases.reverse())release();
  for(const r of requests.values())await r.service.provider.forceFlush();
  for(const r of requests.values())await r.dispose();
  requests.clear();running.clear();starts.clear();sourceIndex.clear();exportIndex.clear();
 });
 return {prepare(input,operation){const r=forInput(input);return r&&input.sessionId==='g04-'+r.sourceKey?memory(r,'memos.prepare',input,operation):operation();},processor,exporter,requests,service};
}

export default {name:'lumen-observability-production-bootstrap',apply(root,config){
 root.inject(['llm','g04MemoryCore'],ctx=>{
  const pilot=installProductionObservation(ctx,config,ctx.g04MemoryCore);
  ctx.provide('lumenObservationBootstrap',Object.freeze({processor:pilot.processor,exporter:pilot.exporter,outputFile:config.outputFile}));
  ctx.effect(()=>observeG04Start(ctx.g04MemoryCore.core,pilot));
 });
}};
