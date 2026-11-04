import fs from 'node:fs';import path from 'node:path';import {randomUUID} from 'node:crypto';
import {TurnStore,sha,loadBindings,readBindingSnapshot} from '../shared/continuity.mjs';
import {SessionRegistration} from '../shared/registration.mjs';
const need=(v,c)=>{if(!v)throw Error(c);};
const valid=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(v);
const same=(a,b)=>a&&b&&['characterId','userId','instanceId'].every(k=>a[k]===b[k]);
const prefix='session-6c756d65-';
// Native JSONL materializes an absent top-level delegationDepth as 0. Use
// that documented storage value, while retaining every other field/value.
export const headerDigest=header=>{const stored=JSON.parse(JSON.stringify(header));stored.delegationDepth??=0;return sha(JSON.stringify(Object.fromEntries(Object.keys(stored).sort().map(k=>[k,stored[k]]))));};
const endpoint=sessionId=>({channel:'dsh',subject:sessionId,kind:'private'});
export function reservedId(identity,creationId,entry){const h=sha(JSON.stringify([identity,creationId,entry]));return prefix+h.slice(0,4)+'-4'+h.slice(4,7)+'-a'+h.slice(7,10)+'-'+h.slice(10,22);}

export class SessionReservations {
  #ctx;#bootstrap;#character;#identity;#store;#bindings;#agentOptions;#cwd;
  static async create(options){need(options.ctx?.get?.('agentLoop')?.g04ReservationAdmission==='w82-before-turn-v1','NATIVE_ADMISSION_GATE_REQUIRED');const service=new SessionReservations(options);service.#identity=(await options.bootstrap.resolveIdentity(options.characterId)).identity;return service;}
  constructor({ctx,bootstrap,characterId,storeRoot,bindingsFile,agentOptions,cwd}){
    need(valid(characterId)&&ctx?.agents&&ctx?.sessions&&ctx?.sessionPersistence,'NATIVE_SESSION_RUNTIME_REQUIRED');
    this.#ctx=ctx;this.#bootstrap=bootstrap;this.#character=characterId;this.#store=new TurnStore(storeRoot);
    this.#bindings=bindingsFile;this.#agentOptions=agentOptions;this.#cwd=fs.realpathSync(cwd);
  }
  async identity(){const current=await this.#bootstrap.resolveIdentity(this.#character);need(same(current.identity,this.#identity),'PRINCIPAL_CHANGED');return current;}
  #key(kind,id){need(valid(id),'STABLE_ID_REQUIRED');return JSON.stringify(['w82',kind,id]);}
  #read(kind,id,ownLock=false){const file=this.#store.file(this.#key(kind,id));need(ownLock||!fs.existsSync(file+'.lock'),'RESERVATION_UNCERTAIN');need(fs.existsSync(file),'RESERVATION_NOT_FOUND');const value=JSON.parse(fs.readFileSync(file,'utf8'));need(same(value.identity,this.#identity),'RESERVATION_OWNER_MISMATCH');return value;}
  #exists(kind,id){return fs.existsSync(this.#store.file(this.#key(kind,id)));}
  async prepareGroup(groupId){await this.identity();if(this.#exists('group',groupId))return this.#read('group',groupId);
    return this.#store.transaction(this.#key('group',groupId),async(prior,save)=>{need(!prior,'GROUP_CONFLICT');const row={groupId,identity:this.#identity,phase:'pending'};save(row);return row;});}
  async restoreGroup(groupId){await this.identity();const group=this.#read('group',groupId);need(group.phase==='pending'||group.phase==='active','RESERVATION_GROUP_CLOSED');return group;}
  async reserve(groupId,input){
    need(input&&Object.keys(input).length===2&&valid(input.creationId)&&['desktop','dsh'].includes(input.entry),'EXACT_CREATION_SCOPE_REQUIRED');
    await this.identity();const group=this.#read('group',groupId);need(group.phase==='pending','RESERVATION_GROUP_CLOSED');
    const {creationId,entry}=input,sessionId=reservedId(this.#identity,creationId,entry);
    if(this.#exists('session',sessionId)){const row=this.#read('session',sessionId);need(row.groupId===groupId&&row.creationId===creationId&&row.entry===entry&&row.phase==='reserved','CREATION_CONFLICT');await this.inspect(groupId,{sessionId,creationId,entry});return {sessionId,revision:row.revision};}
    // Never call controller.create({sessionId}): it can adopt a cold/live ID.
    need(!this.#ctx.sessions.get(sessionId)&&!await this.#ctx.sessionPersistence.stat(sessionId),'SESSION_ALREADY_EXISTS');
    return this.#store.transaction(this.#key('session',sessionId),async(prior,save)=>{
      need(!prior,'CREATION_CONFLICT');const row={identity:this.#identity,groupId,creationId,entry,sessionId,phase:'creating'};save(row);
      const controller=this.#ctx.get('sessionController');need(typeof controller?.agents?.composeAgent==='function','NATIVE_PRESET_COMPOSITION_REQUIRED');
      const composition=await controller.agents.composeAgent();
      const handle=await this.#ctx.agents.create({sessionId,meta:{cwd:this.#cwd,...composition.agentPreset===undefined?{}:{agentPreset:composition.agentPreset}},agentOptions:this.#agentOptions,setup:composition.setup});
      need(handle.agent.session.id===sessionId,'NATIVE_CREATION_MISMATCH');
      need(await this.#ctx.sessions.flush(handle.agent.session),'NATIVE_DURABILITY_BARRIER_MISSING');
      const observed=await this.#ctx.sessionPersistence.stat(sessionId);
      need(observed?.header.id===sessionId&&observed.sizeBytes>0&&!observed.header.parentSession&&!observed.header.isSeeded&&!observed.header.origin,'NATIVE_SESSION_NOT_DURABLE_TOP_LEVEL');
      row.headerDigest=headerDigest(observed.header);row.revision='header-'+row.headerDigest;row.phase='reserved';save(row);
      return {sessionId,revision:row.revision};
    });
  }
  async inspect(groupId,input,ownGroupLock=false){
    await this.identity();const row=this.#read('session',input.sessionId),group=this.#read('group',groupId,ownGroupLock);
    need(row.groupId===groupId&&row.creationId===input.creationId&&row.entry===input.entry&&row.phase==='reserved','CREATION_PROVENANCE_MISMATCH');
    need(group.phase==='pending','RESERVATION_GROUP_CLOSED');
    const snapshot=await this.#ctx.sessionPersistence.stat(row.sessionId);
    need(snapshot?.sizeBytes>0&&headerDigest(snapshot.header)===row.headerDigest,'NATIVE_SESSION_CHANGED');
    return {...row,exists:true,topLevel:true,reserved:true};
  }
  sessionPort(groupId,ownGroupLock=false){return {createNew:scope=>this.reserve(groupId,scope),inspectCreated:scope=>this.inspect(groupId,scope,ownGroupLock)};}
  #checkBinding(sessionId,identity){
    const bindings=loadBindings(this.#bindings),owner=bindings.resolve(endpoint(sessionId)),snapshot=readBindingSnapshot(this.#bindings);
    need(owner.owner===identity.userId&&same(snapshot.value.owners.find(o=>o.id===owner.owner)?.identity,identity),'COMMITTED_SESSION_OWNER_MISMATCH');return owner;
  }
  assertDispatch(session){
    if(!session.id.startsWith(prefix))return;
    const row=this.#read('session',session.id),group=this.#read('group',row.groupId);
    need(row.phase==='reserved'&&group.phase==='active'&&group.sessions?.includes(session.id),'RESERVATION_NOT_CONFIRMED');
    need(headerDigest(session.header)===row.headerDigest,'NATIVE_SESSION_CHANGED');this.#checkBinding(session.id,row.identity);
  }
  async verifyDispatch(session){if(!session.id.startsWith(prefix))return;await this.identity();this.assertDispatch(session);}
  async cancel(groupId){await this.identity();const group=this.#read('group',groupId);need(group.phase!=='active','ALREADY_REGISTERED');return this.#store.transaction(this.#key('group',groupId),async(prior,save)=>{need(same(prior.identity,this.#identity),'RESERVATION_OWNER_MISMATCH');save({...prior,phase:'cancelled'});return {phase:'cancelled',trustedBound:false};});}
  async confirmGroup(groupId,run){
    await this.identity();const group=this.#read('group',groupId);need(group.phase!=='cancelled','CONFIRMATION_CANCELLED');
    // One existing TurnStore gate covers BOTH sessions through consent, W7
    // publication/readback and release. No half-active pair after an exception.
    return this.#store.transaction(this.#key('group',groupId),async(prior,save)=>{
      need(same(prior.identity,this.#identity),'RESERVATION_OWNER_MISMATCH');
      const result=await run();
      if(result.phase==='cancelled'){save({...prior,phase:'cancelled'});return result;}
      need(result.trustedBound===true&&result.phase==='published','W7_COMMIT_REQUIRED');
      const sessions=result.sessions.map(s=>s.sessionId);
      for(const sessionId of sessions){const row=this.#read('session',sessionId);need(row.groupId===groupId,'RESERVATION_GROUP_MISMATCH');this.#checkBinding(sessionId,this.#identity);}
      const next={...prior,phase:'active',sessions,publication:result.publication};save(next);
      need(fs.readFileSync(this.#store.file(this.#key('group',groupId)),'utf8')===JSON.stringify(next),'RELEASE_READBACK_FAILED');
      return {...result,dispatchAllowed:true};
    });
  }
}

// Same request contract as the frozen H2 panel. No identity/session fields
// accepted from the renderer. Reuses W7 instead of implementing registration.
export class ReservationEnrollment {
  #reservations;#bootstrap;#character;#bindings;#root;#dialog;#publication;#drafts=new Set();
  constructor({reservations,bootstrap,characterId,bindingsFile,storeRoot,dialog,onPublication}){this.#reservations=reservations;this.#bootstrap=bootstrap;this.#character=characterId;this.#bindings=bindingsFile;this.#root=storeRoot;this.#dialog=dialog;this.#publication=onPublication;}
  async view(){const {identity}=await this.#reservations.identity(),requestId='w82-'+randomUUID();this.#drafts.add(requestId);return {status:'ready',requestId,identity,currentSession:null,operation:'登记两个受控新会话；不认领历史会话',trustedBound:false};}
  async resume(requestId){await this.#reservations.restoreGroup(requestId);this.#drafts.add(requestId);return {status:'ready',requestId,identity:(await this.#reservations.identity()).identity,restored:true};}
  async #registration(requestId,ownGroupLock=false){
    const subject=await this.#reservations.identity();let denied=false;
    const registration=new SessionRegistration({bindingsFile:this.#bindings,storeRoot:this.#root,characterId:this.#character,instanceId:subject.identity.instanceId,
      sessions:this.#reservations.sessionPort(requestId,ownGroupLock),onPublication:this.#publication,
      authority:{authorizeIdentity:async scope=>{const verified=await this.#reservations.identity();return {...verified,approved:same(scope.identity,verified.identity)};},
        confirmTarget:async scope=>{const verified=await this.#reservations.identity();need(same(verified.identity,scope.identity),'PRINCIPAL_CHANGED');
          need(typeof this.#dialog?.showMessageBox==='function','LOCAL_CONFIRMATION_REQUIRED');
          const answer=await this.#dialog.showMessageBox({type:'question',title:'确认可信会话登记',message:'绑定以下两个新会话？',
            detail:[...Object.entries(scope.identity).map(([k,v])=>`${k}: ${v}`),...scope.sessions.map(s=>`${s.entry}: ${s.sessionId}`),`namespace: ${scope.profileId}`,'仅登记归属，不读写记忆、不授予额外工具权限。'].join('\n'),buttons:['取消','确认登记'],defaultId:0,cancelId:0,noLink:true});
          denied=answer?.response!==1;return {approved:!denied,identity:verified.identity,scopeDigest:scope.scopeDigest,evidenceId:'w82-confirm-'+randomUUID()};},}});
    return {registration,input:{requestId,...subject.identity},denied:()=>denied};
  }
  async action(body){
    need(body&&Object.keys(body).length===2&&['prepare','confirm','cancel'].includes(body.action)&&valid(body.requestId),'EXACT_ACTION_REQUIRED');
    need(this.#drafts.has(body.requestId),'HOST_PREPARATION_REQUIRED');
    const id=body.requestId;
    if(body.action==='prepare'){await this.#reservations.prepareGroup(id);const {registration,input}=await this.#registration(id);return registration.prepare(input);}
    if(body.action==='cancel')return this.#reservations.cancel(id);
    return this.#reservations.confirmGroup(id,async()=>{
      const {registration,input,denied}=await this.#registration(id,true);const prepared=await registration.prepare(input);
      try{return await registration.confirm({...input,scopeDigest:prepared.scopeDigest});}
      catch(error){if(denied()&&error.message==='EXACT_TARGET_CONFIRMATION_REQUIRED')return {phase:'cancelled',trustedBound:false};throw error;}
    });
  }
}

export function registerEnrollmentRoutes({guard,json,host}){
  need(typeof guard?.route==='function'&&typeof guard?.rejected==='function','AUTHENTICATED_GUARD_REQUIRED');
  guard.route('exact','/dsh-pet/session-registration-host',async(req,res)=>{
    const reply=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value));};
    try{if(req.method==='GET')return reply(200,await host.view());if(req.method!=='POST')return reply(405,{ok:false,error:'METHOD_NOT_ALLOWED'});
      const body=await json(req,res);if(!body)return;reply(200,{ok:true,result:await host.action(body)});
    }catch{reply(409,{ok:false,error:'REGISTRATION_REFUSED'});}
  });
}

