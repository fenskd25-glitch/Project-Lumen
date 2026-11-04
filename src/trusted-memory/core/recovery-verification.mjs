import fs from'node:fs';import path from'node:path';import{createHash}from'node:crypto';
import{readBindingSnapshot}from'./continuity.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),fingerprint=x=>sha(x).slice(0,16);
const reasons=new Set(['INVALID_VERIFICATION_REQUEST','CONFIRMED_OWNER_REQUIRED','TARGET_OWNER_CONFLICT','SHARING_MUST_BE_DISABLED','EXACT_CONFIGURED_ACCOUNT_REQUIRED','PRIVATE_SESSION_MAPPING_REQUIRED','SESSION_IDENTITY_REFUSED','SESSION_STATE_UNAVAILABLE','SESSION_BUSY','RECOVERY_CALLBACK_UNAVAILABLE','RECOVERY_CALLBACK_FAILED','STORE_REGISTRATION_MISSING','VERIFICATION_SCOPE_CHANGED']);
const need=(ok,reason)=>{if(!ok)throw Error(reason);};
// Decode only the sessions member; skip message bodies, pending text and context tokens.
function sessionMap(text){let i=0;const ws=()=>{while(i<text.length&&/\s/.test(text[i]))i++;};
 const stringEnd=()=>{i++;while(i<text.length){const c=text[i++];if(c==='\\')i++;else if(c==='"')return;}throw Error('PRIVATE_SESSION_MAPPING_REQUIRED');};
 const skip=()=>{ws();if(text[i]==='"'){stringEnd();return;}if(text[i]==='{'||text[i]==='['){const end=text[i++]==='{'?'}':']';while(i<text.length){ws();if(text[i]===end){i++;return;}if(text[i]==='"')stringEnd();else if(text[i]==='{'||text[i]==='[')skip();else i++;}throw Error('PRIVATE_SESSION_MAPPING_REQUIRED');}while(i<text.length&&!/[\s,}\]]/.test(text[i]))i++;};
 ws();need(text[i++]==='{','PRIVATE_SESSION_MAPPING_REQUIRED');while(i<text.length){ws();if(text[i]==='}')break;const s=i;stringEnd();const key=JSON.parse(text.slice(s,i));ws();need(text[i++]===':','PRIVATE_SESSION_MAPPING_REQUIRED');ws();const v=i;skip();if(key==='sessions')return JSON.parse(text.slice(v,i));ws();if(text[i]===',')i++;else need(text[i]==='}','PRIVATE_SESSION_MAPPING_REQUIRED');}throw Error('PRIVATE_SESSION_MAPPING_REQUIRED');
}
export function targetFor(home,channel){
 need(channel==='weixin','INVALID_VERIFICATION_REQUEST');
 const root=path.join(home,'integrations','dsh-'+channel),config=JSON.parse(fs.readFileSync(path.join(root,'config.json'),'utf8'));
 const list=channel==='weixin'?config.accounts:config.bots;need(Array.isArray(list)&&list.length===1,'EXACT_CONFIGURED_ACCOUNT_REQUIRED');
 const bot=list[0],platform=channel==='weixin'?bot.accountId:bot.appId,senderId=channel==='weixin'?bot.ownerUserId:bot.ownerUserOpenid;
 need([platform,senderId].every(x=>typeof x==='string'&&x.trim()&&x!=='*'),'EXACT_CONFIGURED_ACCOUNT_REQUIRED');
 need(bot.botId===(channel==='weixin'?'wx_':'qq_')+sha(platform).slice(0,24),'EXACT_CONFIGURED_ACCOUNT_REQUIRED');
 const state=path.join(root,channel==='weixin'?'accounts':'bots',bot.botId,'state.json'),map=sessionMap(fs.readFileSync(state,'utf8'));
 const sessionId=map[(channel==='weixin'?'p2p:':'c2c:')+senderId];need(typeof sessionId==='string'&&sessionId,'PRIVATE_SESSION_MAPPING_REQUIRED');
 return{channel,accountId:channel==='weixin'?bot.botId:bot.appId,senderId,sessionId};
}
// Read existing ingress observations only. Never call ingress, restore, register or confirm.
export function createSourceObservationReader({runtime,home,bootstrap,characterId}){
 const channels=['dsh','weixin'],sourceReasons=new Set([...reasons,'NATIVE_SESSION_REQUIRED','TRUSTED_PRIVATE_SOURCE_REQUIRED']),safe=error=>sourceReasons.has(error?.message)?error.message:'SOURCE_READ_UNAVAILABLE';
 const unavailable=reason=>({version:1,state:'read_unavailable',reason,sources:channels.map(channel=>({channel,state:'read_unavailable'})),sourceInputsValidated:false,registrationGate:'not_executed'});
 return async()=>{
  const scope=async()=>{
   let verified;try{verified=await bootstrap.resolveIdentity(characterId);}catch{throw Error('TRUSTED_PRINCIPAL_UNAVAILABLE');}
   const identity=verified?.identity;let snapshot;try{snapshot=readBindingSnapshot(runtime.bindingsFile);}catch{throw Error('CONFIRMED_OWNER_REQUIRED');}
   const owner=snapshot.value.owners.find(o=>o.confirmed===true&&o.id===identity?.userId&&['characterId','userId','instanceId'].every(k=>o.identity?.[k]===identity[k]));
   need(owner&&typeof owner.profileId==='string'&&owner.profileId.startsWith('g04-'),'CONFIRMED_OWNER_REQUIRED');
   let primary;try{primary=JSON.parse(fs.readFileSync(path.join(home,'lumen-primary-session.json'),'utf8'));}catch{throw Error('ORIGINAL_DSH_ANCHOR_REQUIRED');}
   need(primary?.version===1&&owner.endpoints.some(e=>e.channel==='dsh'&&e.kind==='private'&&e.subject===primary.sessionId),'ORIGINAL_DSH_ANCHOR_REQUIRED');
   return{identity,snapshot,owner,primary:primary.sessionId,digest:sha(JSON.stringify([identity,owner.profileId,snapshot.digest,primary.sessionId]))};
  };
  const admitted=await scope();let map,entries;
  try{map=runtime.contexts;need(map instanceof Map,'SOURCE_READ_UNAVAILABLE');entries=[...map.entries()];}catch{return unavailable('SOURCE_READ_UNAVAILABLE');}
  const dsh=entries.filter(([key,v])=>v?.channel==='dsh'&&v.sessionId===key&&admitted.owner.endpoints.some(e=>e.channel==='dsh'&&e.kind==='private'&&e.subject===key));
  const targets=new Map(),sources=[];
  for(const channel of channels){
   let target;
   try{target=channel==='dsh'?{channel,sessionId:dsh.length===1?dsh[0][0]:admitted.primary,accountId:admitted.identity.instanceId,senderId:admitted.identity.userId}:targetFor(home,channel);targets.set(channel,target);}catch(error){sources.push({channel,state:'read_unavailable',reason:safe(error)});continue;}
   const value=map.get(target.sessionId),base={channel,sessionHash:fingerprint(target.sessionId),accountHash:fingerprint(target.accountId),senderHash:fingerprint(target.senderId)};
   if(channel==='dsh'&&dsh.length>1){sources.push({...base,state:'conflict',reason:'SOURCE_AMBIGUOUS'});continue;}
   if(!value){sources.push({...base,state:'unobserved',sourceVerified:false});continue;}
   const missing=['sessionId','channel','accountId','senderId','eventId','kind'].filter(k=>typeof value[k]!=='string'||!value[k]);
   if(missing.length){sources.push({...base,state:'conflict',reason:'SOURCE_FIELDS_MISSING',missingFields:missing,sourceVerified:false});continue;}
   if(['sessionId','channel','accountId','senderId'].some(k=>value[k]!==target[k])||value.kind!=='private'){sources.push({...base,state:'conflict',reason:'SOURCE_IDENTITY_MISMATCH',sourceVerified:false});continue;}
   let verified;try{verified=runtime.source(target.sessionId,value);}catch(error){sources.push({...base,state:'conflict',reason:safe(error),sourceVerified:false});continue;}
   const endpoint={channel:'dsh',subject:verified.sessionId,kind:'private',channelIdentity:{channel:verified.channel,accountId:verified.accountId,senderId:verified.senderId}};
   let conflict=false;
   for(const row of admitted.snapshot.value.owners)for(const e of row.endpoints){
    const exactIdentity=e.channelIdentity&&JSON.stringify(e.channelIdentity)===JSON.stringify(endpoint.channelIdentity);
    const legacyAnchor=row.id===admitted.identity.userId&&e.channel==='dsh'&&e.kind==='private'&&!Object.hasOwn(e,'channelIdentity')&&channel==='dsh';
    if(e.subject===endpoint.subject&&(row.id!==admitted.identity.userId||!legacyAnchor&&!exactIdentity)||exactIdentity&&row.id!==admitted.identity.userId)conflict=true;
   }
   if(conflict){sources.push({...base,state:'conflict',reason:'CHANNEL_OWNER_CONFLICT',sourceVerified:false});continue;}
   sources.push({...base,state:'observed',sourceVerified:true,identityMatchesConfiguredSource:true,nativeSessionVerified:true,eventHash:fingerprint(verified.eventId),eventAssociation:'stored_ingress_event',observationTime:'not_stored',requestAssociation:'not_stored_in_observation',ownerBinding:channel==='dsh'?'existing_anchor':admitted.owner.endpoints.some(e=>e.subject===target.sessionId)?'existing_endpoint':'not_yet_confirmed'});
  }
  const fresh=await scope();need(fresh.digest===admitted.digest,'OBSERVATION_SCOPE_CHANGED');
  try{
   if(runtime.contexts!==map||map.size!==entries.length||entries.some(([key,v])=>map.get(key)!==v))return unavailable('SOURCE_OBSERVATION_CHANGED');
   for(const[channel,target]of targets)if(channel!=='dsh'&&JSON.stringify(targetFor(home,channel))!==JSON.stringify(target))return unavailable('EXPECTED_SOURCE_CHANGED');
  }catch{return unavailable('SOURCE_READ_UNAVAILABLE');}
  const shape=entries.length===2&&new Set(entries.map(([,v])=>v?.channel)).size===2&&entries.every(([,v])=>channels.includes(v?.channel));
  const failed=sources.some(s=>s.state==='read_unavailable'),found=sources.some(s=>s.state==='observed'),conflict=sources.some(s=>s.state==='conflict');
  return{version:1,state:failed?'read_unavailable':conflict?'conflict':found?'records_found':'no_observations',sources,sourceSetMatchesRegistrationShape:shape,sourceInputsValidated:shape&&sources.every(s=>s.state==='observed'),registrationGate:'not_executed',explicitConfirmation:'not_evaluated',bindingDigest:admitted.snapshot.digest};
 };
}

export function createRecoveryVerification({runtime,controller,sessions,agents,home,bootstrap,characterId}){
 return async body=>{
  const stages=[];let requestHash,sessionHash,beforeRegistered,callbackInvoked=false;
  const mark=stage=>stages.push({stage,at:Date.now()});
  try{
   need(body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).every(k=>['action','channel','requestId'].includes(k))&&body.action==='verify-recovery'&&body.channel==='weixin'&&typeof body.requestId==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(body.requestId),'INVALID_VERIFICATION_REQUEST');
   const requestId=body.requestId,channel=body.channel;requestHash=fingerprint(requestId);mark('verification_received');
   const scope=async()=>{
    const verified=await bootstrap.resolveIdentity(characterId),identity=verified.identity,snapshot=readBindingSnapshot(runtime.bindingsFile);
    const owner=snapshot.value.owners.find(o=>o.confirmed===true&&o.id===identity.userId&&['characterId','userId','instanceId'].every(k=>o.identity?.[k]===identity[k]));
    need(owner&&typeof owner.profileId==='string'&&owner.profileId.startsWith('g04-'),'CONFIRMED_OWNER_REQUIRED');
    need(runtime.routingActive===false,'SHARING_MUST_BE_DISABLED');const target=targetFor(home,channel);
    for(const row of snapshot.value.owners)for(const endpoint of row.endpoints){
     const identityMatch=endpoint.channelIdentity&&['channel','accountId','senderId'].every(k=>endpoint.channelIdentity[k]===target[k]);
     if(endpoint.subject===target.sessionId||identityMatch)need(row.id===owner.id&&endpoint.channel==='dsh'&&endpoint.kind==='private'&&identityMatch,'TARGET_OWNER_CONFLICT');
    }
    return{target,digest:sha(JSON.stringify([identity.characterId,identity.userId,identity.instanceId,owner.profileId,snapshot.digest,target]))};
   };
   const admitted=await scope(),id=admitted.target.sessionId;sessionHash=fingerprint(id);mark('owner_scope_verified');
   const inspected=await controller.inspect(id),meta=inspected?.meta;
   need(meta?.id===id&&typeof meta.cwd==='string'&&path.isAbsolute(meta.cwd)&&!meta.parentSession&&!meta.delegationDepth&&!meta.origin,'SESSION_IDENTITY_REFUSED');
   const projection=await controller.projections({sessionId:id},new AbortController().signal),inbox=projection?.values?.inbox;
   need(inbox&&Array.isArray(inbox['next-turn'])&&Array.isArray(inbox['next-step']),'SESSION_STATE_UNAVAILABLE');
   let openTurn=false;for(const event of inspected.events??[]){if(event.type==='turn/start')openTurn=true;else if(event.type==='turn/end')openTurn=false;}
   need(!openTurn&&inbox['next-turn'].length===0&&inbox['next-step'].length===0&&agents?.get(id)?.status!=='running','SESSION_BUSY');
   beforeRegistered=!!sessions.get(id);mark('session_preflight_verified');
   if(!beforeRegistered){
    need(typeof runtime.restoreSession==='function','RECOVERY_CALLBACK_UNAVAILABLE');callbackInvoked=true;mark('recovery_callback_started');
    try{await runtime.restoreSession(id);}catch{throw Error('RECOVERY_CALLBACK_FAILED');}mark('recovery_callback_returned');
   }else mark('existing_registration_reused');
   const live=sessions.get(id);need(live?.id===id,'STORE_REGISTRATION_MISSING');
   need(live.header?.id===meta.id&&live.header?.cwd===meta.cwd&&live.header?.agentPreset===meta.agentPreset&&!live.header?.parentSession&&!live.header?.delegationDepth,'SESSION_IDENTITY_REFUSED');mark('session_store_registered');
   let fresh;try{fresh=await scope();}catch{throw Error('VERIFICATION_SCOPE_CHANGED');}
   need(fresh.digest===admitted.digest,'VERIFICATION_SCOPE_CHANGED');mark('verification_completed');
   return{http:200,value:{ok:true,verification:{requestHash,sessionHash,channel,beforeRegistered,afterRegistered:true,callbackInvoked,stages,memoryAdmissionGranted:false}}};
  }catch(error){const reason=reasons.has(error?.message)?error.message:'SESSION_STATE_UNAVAILABLE';mark('verification_rejected');const http=reason==='INVALID_VERIFICATION_REQUEST'?400:['CONFIRMED_OWNER_REQUIRED','TARGET_OWNER_CONFLICT'].includes(reason)?403:409;
   return{http,value:{ok:false,error:'G04_RECOVERY_VERIFICATION_REFUSED',reason,requestHash,sessionHash,beforeRegistered,callbackInvoked,stages}};
  }
 };
}
