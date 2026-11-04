import fs from 'node:fs';
import {HostService} from './core/host-service.mjs';
const need=(value,code)=>{if(!value)throw Error(code);};

// No event subscriptions or core creation here. The existing bridge delegates
// its single hook to this adapter only for guarded desktop-origin requests.
export class DesktopMemory {
 constructor({controlledHost,reservations,options,bindingsFile,storeRoot,primaryFile,requestOrigins,sharingEnabled}){
  Object.assign(this,{controlledHost,reservations,primaryFile,requestOrigins,sharingEnabled});
  this.active=new Map();
  this.host=new HostService({...options,bindingsFile,storeRoot});
  this.host.endpoint=session=>({channel:'dsh',subject:session.id,kind:'private'});
  this.host.namespaceFor=session=>this.namespaceFor(session);
  this.host.continuity={reply:args=>controlledHost.withMemorySession(args.endpoint.subject,args.eventId,async proof=>{
   this.checkPrimary(args.endpoint.subject);
   need(!this.active.has(args.endpoint.subject),'DESKTOP_MEMORY_TURN_BUSY');
   this.active.set(args.endpoint.subject,proof);
   try{return await proof.router.reply({session:proof.session,text:args.text,generate:args.generate});}
   finally{if(this.active.get(args.endpoint.subject)===proof)this.active.delete(args.endpoint.subject);}
  })};
 }
 checkPrimary(sessionId){
  need(this.sharingEnabled()===false,'DESKTOP_SHARED_MODE_CONFLICT');
  const saved=JSON.parse(fs.readFileSync(this.primaryFile,'utf8'));
  need(saved.version===1&&saved.sessionId===sessionId,'DESKTOP_PRIMARY_REQUIRED');
 }
 async withDesktopRequest({sessionId,requestId},operation){
  need(typeof requestId==='string'&&requestId&&typeof operation==='function','DESKTOP_REQUEST_REQUIRED');
  this.checkPrimary(sessionId);
  return this.controlledHost.withMemorySession(sessionId,requestId,async()=>{
   const key=JSON.stringify([sessionId,requestId]),prior=this.requestOrigins.get(key);
   need(!prior||prior.desktopOnly===true,'DESKTOP_REQUEST_SOURCE_CONFLICT');
   this.requestOrigins.set(key,Object.freeze({sessionId,desktopOnly:true}));
   try{return await operation();}catch(error){this.requestOrigins.delete(key);throw error;}
  });
 }
 async beforeStep(payload,next){
  const decision=await next();if(decision.kind!=='enter')return decision;
  const session=payload.agent.session;
  if(payload.step!==1){
   if(!this.active.has(session.id))return decision;
   try{this.namespaceFor(session);return decision;}catch{return{kind:'reject'};}
  }
  const messages=decision.messages.filter(m=>m.source?.kind==='user');
  if(messages.length!==1)return decision;
  const key=JSON.stringify([session.id,messages[0].source.rpcId]),origin=this.requestOrigins.get(key);
  if(!origin?.desktopOnly)return decision;
  try{
   this.checkPrimary(session.id);this.reservations.assertDispatch(session);
   const admitted=await this.host.beforeStep(payload,async()=>decision);
   const running=this.host.running.get(session.id+':'+payload.turn);
   if(running)running.done.finally(()=>this.requestOrigins.delete(key)).catch(()=>{});
   else this.requestOrigins.delete(key);
   return admitted;
  }catch{this.requestOrigins.delete(key);return{kind:'reject'};}
 }
 namespaceFor(session){
  this.checkPrimary(session?.id);this.reservations.assertDispatch(session);
  const proof=this.active.get(session.id);need(proof,'DESKTOP_ACTIVE_TURN_REQUIRED');
  return proof.router.namespaceFor(proof.session);
 }
 admitMemoryTool(session){try{this.namespaceFor(session);return true;}catch{return false;}}
 currentEpisode(session){return this.host.currentEpisode(session);}
 onSessionEvent(session,event){this.host.onSessionEvent(session,event);}
 dispose(){return this.host.dispose();}
}
