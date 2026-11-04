import fs from 'node:fs';
import path from 'node:path';
import {TurnStore,readBindingSnapshot,loadBindings,sha} from './continuity.mjs';
import {targetFor} from './recovery-verification.mjs';
const need=(ok,code)=>{if(!ok)throw Error(code);},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const identityKeys=['characterId','userId','instanceId'];
const reasons=new Set(['NO_AUTHORIZATION','REVOKED','ENABLED','SHARING_OWNER_MISMATCH','SHARING_DESKTOP_ANCHOR_REQUIRED','SHARING_ENDPOINT_MISMATCH','SHARING_SCOPE_CHANGED','BINDING_REVISION_REAUTHORIZATION_REQUIRED','AUTHORIZATION_STORAGE_UNCERTAIN','AUTHORIZATION_FILE_REFUSED','AUTHORIZATION_READ_CHANGED','AUTHORIZATION_FORMAT','AUTHORIZATION_CHECKSUM','AUTHORIZATION_SCOPE_FORMAT','AUTHORIZATION_COMMIT_MISMATCH','SHARING_PRINCIPAL_UNAVAILABLE','AUTHORIZATION_OPERATION_CANCELLED']);
const safe=error=>reasons.has(error?.message)?error.message:'AUTHORIZATION_READ_UNAVAILABLE';
const stamp=file=>{try{const s=fs.statSync(file,{bigint:true});return [s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].join(':');}catch(error){if(error.code==='ENOENT')return 'absent';throw error;}};
// One small permission record in the existing W7 TurnStore. No new database,
// polling, timers, memory contents or independent identity registry.
export class SharingAuthorization {
 constructor({runtime,home,bootstrap,confirm,characterId,store}){
  Object.assign(this,{runtime,home,bootstrap,confirm,characterId});
  this.store=store??new TurnStore(path.join(home,'g04'));
  this.key=JSON.stringify(['im-sharing-authorization-v1',characterId]);this.file=this.store.file(this.key);
  this.commitKey=JSON.stringify(['im-sharing-authorization-commit-v1',characterId]);this.commitFile=this.store.file(this.commitKey);
  this.epoch=0;this.blocked=true;this.reason='NO_AUTHORIZATION';this.runtime.routingActive=false;
  this.ready=this.restore();
 }
 read(){
  need(!fs.existsSync(this.file+'.lock')&&!fs.existsSync(this.file+'.failure.json'),'AUTHORIZATION_STORAGE_UNCERTAIN');
  this.storagePaths();
  if(!fs.existsSync(this.file)){need(!fs.existsSync(this.commitFile),'AUTHORIZATION_COMMIT_MISMATCH');return null;}
  const stat=fs.lstatSync(this.file);need(stat.isFile()&&!stat.isSymbolicLink()&&stat.nlink===1&&stat.size<=32768,'AUTHORIZATION_FILE_REFUSED');
  const signature=stamp(this.file)+'|'+stamp(this.commitFile);if(this.cachedRecord?.signature===signature)return this.cachedRecord.value;
  const value=JSON.parse(fs.readFileSync(this.file,'utf8')),commit=JSON.parse(fs.readFileSync(this.commitFile,'utf8'));need(signature===stamp(this.file)+'|'+stamp(this.commitFile)&&!fs.existsSync(this.file+'.lock'),'AUTHORIZATION_READ_CHANGED');this.validateRecord(value);need(commit.version===1&&commit.revision===value.revision&&commit.checksum===value.checksum,'AUTHORIZATION_COMMIT_MISMATCH');
  this.cachedRecord={signature,value};return value;
 }
 storagePaths(){for(const [file,limit] of [[this.file,32768],[this.commitFile,4096]]){let s;try{s=fs.lstatSync(file);}catch(error){if(error.code==='ENOENT')continue;throw error;}need(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.size<=limit,'AUTHORIZATION_FILE_REFUSED');}}
 validateRecord(value){
  need(value&&same(Object.keys(value).sort(),['checksum','revision','scope','state','version'])&&value.version===2&&Number.isSafeInteger(value.revision)&&value.revision>0&&['enabled','revoked'].includes(value.state),'AUTHORIZATION_FORMAT');
  const {checksum,...body}=value;need(checksum===sha(JSON.stringify(body)),'AUTHORIZATION_CHECKSUM');
  need(value.state==='revoked'||value.scope&&same(Object.keys(value.scope).sort(),['bindingDigest','bindingGeneration','desktopAnchor','endpoints','identity','namespace','scope'])&&value.scope.scope==='desktop-weixin-private'&&Array.isArray(value.scope.endpoints)&&value.scope.endpoints.length===2&&Number.isSafeInteger(value.scope.bindingGeneration)&&value.scope.bindingGeneration>0,'AUTHORIZATION_SCOPE_FORMAT');
 }
 scopeStamp(scope){
  const files=[this.runtime.bindingsFile,path.join(this.home,'lumen-primary-session.json')];
  const publication=this.store.file(JSON.stringify(['binding-publication-v1',path.basename(this.runtime.bindingsFile).toLowerCase()]));
  files.push(publication,publication+'.lock',publication+'.failure.json');
  for(const e of scope.endpoints){const c=e.channelIdentity.channel;if(c==='dsh')continue;const bot=c==='weixin'?e.channelIdentity.accountId:'qq_'+sha(e.channelIdentity.accountId).slice(0,24),dir=path.join(this.home,'integrations','dsh-'+c);files.push(path.join(dir,'config.json'),path.join(dir,c==='weixin'?'accounts':'bots',bot,'state.json'));}
  return files.map(f=>stamp(f)).join('|');
 }
 currentScope(identity){
  const snapshot=readBindingSnapshot(this.runtime.bindingsFile),bindings=loadBindings(this.runtime.bindingsFile);
  const owner=snapshot.value.owners.find(o=>o.confirmed===true&&o.id===identity?.userId&&identityKeys.every(k=>typeof identity[k]==='string'&&o.identity?.[k]===identity[k]));
  need(owner,'SHARING_OWNER_MISMATCH');
  const primary=JSON.parse(fs.readFileSync(path.join(this.home,'lumen-primary-session.json'),'utf8'));
  const anchors=snapshot.value.owners.flatMap(o=>o.endpoints.filter(e=>e.subject===primary.sessionId).map(e=>({o,e})));
  const local={channel:'dsh',accountId:identity.instanceId,senderId:identity.userId},anchor=anchors[0]?.e;
  need(primary.version===1&&anchors.length===1&&anchors[0].o.id===owner.id&&anchor.channel==='dsh'&&anchor.kind==='private'&&(!Object.hasOwn(anchor,'channelIdentity')||same(anchor.channelIdentity,local)),'SHARING_DESKTOP_ANCHOR_REQUIRED');
  const desktop={...structuredClone(anchor),channelIdentity:local};
  const t=targetFor(this.home,'weixin'),matches=snapshot.value.owners.flatMap(o=>o.endpoints.filter(e=>e.subject===t.sessionId).map(e=>({o,e}))),e=matches[0]?.e;
  need(matches.length===1&&matches[0].o.id===owner.id&&e.channel==='dsh'&&e.kind==='private'&&same(e.channelIdentity,{channel:'weixin',accountId:t.accountId,senderId:t.senderId}),'SHARING_ENDPOINT_MISMATCH');
  return {scope:'desktop-weixin-private',identity:structuredClone(identity),namespace:{agentKind:'deepseek-harness',profileId:owner.profileId},desktopAnchor:primary.sessionId,endpoints:[desktop,structuredClone(e)],bindingDigest:snapshot.digest,bindingGeneration:bindings.generation};
 }
 // Once this namespace has received shared data, revocation must not reopen a
 // legacy non-participant route to that same namespace. No record migration.
 protectsNamespace(){if(['draining','persisting'].includes(this.enabling?.operation.phase))return true;try{return !!this.read()?.scope;}catch{return true;}}
 allowsLocalDesktop(sessionId){try{return this.read()?.scope?.desktopAnchor===sessionId;}catch{return false;}}
 assertRecord(){
  need(!this.blocked,'SHARING_BLOCKED');const record=this.read();need(record?.state==='enabled','SHARING_NOT_AUTHORIZED');
  const token=this.scopeStamp(record.scope);
  if(!this.scopeCache||this.scopeCache.token!==token||!same(this.scopeCache.identity,this.identity)||!same(this.scopeCache.scope,record.scope)){
   const current=this.currentScope(this.identity);
   need(same(current.identity,record.scope.identity)&&same(current.namespace,record.scope.namespace)&&same(current.endpoints,record.scope.endpoints)&&current.desktopAnchor===record.scope.desktopAnchor,'SHARING_SCOPE_CHANGED');
   // Existing Continuity binds in-flight work to an exact publication digest.
   // A later generation is not an identity accusation; it requires a fresh grant.
   need(current.bindingDigest===record.scope.bindingDigest&&current.bindingGeneration===record.scope.bindingGeneration,'BINDING_REVISION_REAUTHORIZATION_REQUIRED');
   this.scopeCache={token,identity:structuredClone(this.identity),scope:record.scope};
  }
  return record;
 }
 check(source){
  if(this.blocked)return false;
  let record;try{record=this.assertRecord();}
  catch(error){this.blocked=true;this.runtime.routingActive=false;this.reason=safe(error);return false;}
  return !source||(source.authorizationRevision===undefined||source.authorizationRevision===record.revision)&&record.scope.endpoints.some(e=>e.subject===source.sessionId&&same(e.channelIdentity,{channel:source.channel,accountId:source.accountId,senderId:source.senderId}));
 }
 async principal(){try{const verified=await this.bootstrap.resolveIdentity(this.characterId);need(verified?.identity?.characterId===this.characterId,'SHARING_PRINCIPAL_UNAVAILABLE');this.identity=structuredClone(verified.identity);return this.identity;}catch{this.blocked=true;this.runtime.routingActive=false;this.reason='SHARING_PRINCIPAL_UNAVAILABLE';throw Error('SHARING_PRINCIPAL_UNAVAILABLE');}}
 async validate(){await this.ready;await this.principal();need(this.check(),'SHARING_ACCESS_REFUSED');return true;}
 async restore(){const epoch=this.epoch;try{const record=this.read();if(record?.state!=='enabled'){this.reason=record?'REVOKED':'NO_AUTHORIZATION';return false;}await this.principal();need(epoch===this.epoch,'AUTHORIZATION_OPERATION_CANCELLED');this.blocked=false;this.assertRecord();this.runtime.routingActive=true;this.reason='ENABLED';return true;}catch(error){this.blocked=true;this.runtime.routingActive=false;this.reason=safe(error);return false;}}
 enable(){
  need(!this.enabling&&!this.disabling,'AUTHORIZATION_CHANGE_BUSY');
  const operation={phase:'checking'};const promise=this.doEnable(operation);this.enabling={operation,promise};
  return promise.finally(()=>{if(this.enabling?.promise===promise)this.enabling=null;});
 }
 async doEnable(operation){
  const startEpoch=this.epoch;await this.ready;const identity=await this.principal();need(startEpoch===this.epoch,'AUTHORIZATION_OPERATION_CANCELLED');this.read();
  if(this.check())return this.status();
  const epoch=++this.epoch;this.blocked=true;this.runtime.routingActive=false;const scope=this.currentScope(identity);
  operation.phase='confirming';const object={action:'enable-three-entry-memory',identity,sessions:scope.endpoints.map(e=>({sessionId:e.subject,...e.channelIdentity,namespace:scope.namespace,memoryScope:scope.scope,bindingGeneration:scope.bindingGeneration})),bindingDigest:scope.bindingDigest},scopeDigest=sha(JSON.stringify(object)),answer=await this.confirm(Object.freeze({...object,scopeDigest}));
  need(answer?.approved===true&&answer.scopeDigest===scopeDigest,'EXPLICIT_SHARING_CONFIRMATION_REQUIRED');need(epoch===this.epoch&&!this.disabling,'AUTHORIZATION_OPERATION_CANCELLED');
  await this.principal();need(epoch===this.epoch&&same(scope,this.currentScope(this.identity)),'SHARING_CONTEXT_CHANGED');
  operation.phase='draining';await this.runtime.beforeSharedActivation?.();
  need(epoch===this.epoch&&!this.disabling,'AUTHORIZATION_OPERATION_CANCELLED');await this.principal();need(same(scope,this.currentScope(this.identity)),'SHARING_CONTEXT_CHANGED');
  operation.phase='persisting';
  try{
   this.storagePaths();
   await this.store.transaction(this.key,(prior,save)=>{need(epoch===this.epoch,'AUTHORIZATION_OPERATION_CANCELLED');if(prior)this.validateRecord(prior);const body={version:2,revision:(prior?.revision??0)+1,state:'enabled',scope};save({...body,checksum:sha(JSON.stringify(body))});const disk=JSON.parse(fs.readFileSync(this.file,'utf8'));this.validateRecord(disk);need(same(disk,{...body,checksum:sha(JSON.stringify(body))}),'AUTHORIZATION_READBACK_FAILED');this.commit(disk);});
   need(epoch===this.epoch&&!this.disabling,'AUTHORIZATION_OPERATION_CANCELLED');this.blocked=false;this.cachedRecord=null;this.assertRecord();this.runtime.routingActive=true;this.reason='ENABLED';return this.status();
  }catch(error){this.blocked=true;this.runtime.routingActive=false;this.reason='AUTHORIZATION_ENABLE_FAILED';throw error;}
 }
 disable(){
  this.epoch++;this.blocked=true;this.runtime.routingActive=false;this.reason='REVOKING';
  if(this.disabling)return this.disabling;
  const promise=this.doDisable();this.disabling=promise;return promise.finally(()=>{if(this.disabling===promise)this.disabling=null;});
 }
 async doDisable(){
  await this.ready;
  // A confirmation is never waited on. A synchronous store commit already in
  // progress is allowed to settle, while epoch invalidation forbids activation.
  if(this.enabling?.operation.phase==='persisting')await this.enabling.promise.catch(()=>{});
  try{
   const prior=this.read();if(prior?.state==='revoked'){this.reason='REVOKED';return this.status();}
   this.storagePaths();
   await this.store.transaction(this.key,(value,save)=>{if(value)this.validateRecord(value);const body={version:2,revision:(value?.revision??0)+1,state:'revoked',scope:value?.scope??null};save({...body,checksum:sha(JSON.stringify(body))});const disk=JSON.parse(fs.readFileSync(this.file,'utf8'));this.validateRecord(disk);need(disk.state==='revoked'&&disk.revision===body.revision,'REVOCATION_READBACK_FAILED');this.commit(disk);});
   this.cachedRecord=null;need(this.read()?.state==='revoked','REVOCATION_READBACK_FAILED');this.reason='REVOKED';return this.status();
  }catch(error){this.blocked=true;this.runtime.routingActive=false;this.reason='REVOCATION_PERSISTENCE_FAILED';throw error;}
 }
 async status(){
  await this.ready;let record,readState='available';try{record=this.read();if(record?.state==='enabled'&&!this.blocked){await this.principal();this.check();}}catch(error){this.blocked=true;this.runtime.routingActive=false;this.reason=safe(error);readState='read_unavailable';}
  const enabled=readState==='available'&&record?.state==='enabled'&&this.check();
  return {version:1,readState,persistedState:record?.state??(readState==='available'?'absent':'unknown'),enabled:enabled===true,revision:record?.revision??null,reason:this.reason,ownerHash:record?.scope?sha(record.scope.identity.userId).slice(0,16):null,endpoints:record?.scope?.endpoints.map(e=>({channel:e.channelIdentity.channel,sessionHash:sha(e.subject).slice(0,16)}))??[],namespaceProfileHash:record?.scope?sha(record.scope.namespace.profileId).slice(0,16):null,bindingGeneration:record?.scope?.bindingGeneration??null};
 }
 commit(record){const value={version:1,revision:record.revision,checksum:record.checksum};this.store.save(this.commitKey,value);need(same(JSON.parse(fs.readFileSync(this.commitFile,'utf8')),value),'AUTHORIZATION_COMMIT_MISMATCH');}
 guardCore(core){const authorization=this;return new Proxy(core,{get(target,key){const fn=Reflect.get(target,key);if(typeof fn!=='function')return fn;if(['getMemoryRevision','shutdown'].includes(key))return fn.bind(target);return async(...args)=>{await authorization.validate();const source=authorization.runtime.operationSource();need(source&&authorization.check(source),'SHARING_SOURCE_NOT_GRANTED');const record=authorization.assertRecord(),epoch=authorization.epoch,revision=record.revision,namespace=args.find(a=>a?.namespace)?.namespace??args.find(a=>a?.agentKind&&a?.profileId);need(same(namespace,record.scope.namespace),'SHARING_NAMESPACE_NOT_GRANTED');const result=await fn.apply(target,args);need(epoch===authorization.epoch&&authorization.assertRecord().revision===revision,'SHARING_OPERATION_REVOKED');return result;};}});}
}
