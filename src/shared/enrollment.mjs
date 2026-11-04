// Workspace-only orchestration. No route/CLI registration or production adapter.
// authority and sessions are trusted SERVER ports, never request-body objects.
// These ports do not exist in the formal host yet; missing ports fail closed.
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {TurnStore,sha,readBindingSnapshot,loadBindings,publishBindings}
  from './continuity.mjs';

const need=(condition,reason)=>{if(!condition)throw Error(reason);};
const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(value);
const endpoint=(channel,subject)=>({channel,subject,kind:'private'});
const immutable=value=>Object.freeze(structuredClone(value));
const exact=(value,fields)=>value&&Object.keys(value).length===fields.length&&fields.every(k=>Object.hasOwn(value,k));

export class ControlledEnrollment {
  #authority; #sessions; #store; #file; #now; #ttl; #onPublication; #identity;
  constructor({bindingsFile,storeRoot,authority,sessions,now=Date.now,ttlMs=600000,onPublication=()=>{},identity=null}={}) {
    need(authority&&typeof authority.authorizeSubject==='function'&&typeof authority.confirmTarget==='function','TRUSTED_CONFIRMATION_PORT_REQUIRED');
    need(sessions&&typeof sessions.createNew==='function'&&typeof sessions.inspectCreated==='function','CONTROLLED_SESSION_PORT_REQUIRED');
    need(Number.isSafeInteger(ttlMs)&&ttlMs>0&&ttlMs<=600000,'CONFIRMATION_TTL_INVALID');
    // Never accept new authority/session callbacks through prepare or confirm.
    const relative=path.relative(path.resolve(path.dirname(bindingsFile)),path.resolve(storeRoot));
    need(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative),'ENROLLMENT_STORE_MUST_BE_PRIVATE_BINDING_CHILD');
    if(identity)need(exact(identity,['characterId','userId','instanceId'])&&Object.values(identity).every(id),'IDENTITY_TRIPLET_REQUIRED');
    this.#identity=identity?immutable(identity):null;
    this.#authority=authority;this.#sessions=sessions;this.#store=new TurnStore(storeRoot);
    this.#file=bindingsFile;this.#now=now;this.#ttl=ttlMs;this.#onPublication=onPublication;
  }
  #sameIdentity(value){return !this.#identity||value&&['characterId','userId','instanceId'].every(k=>value[k]===this.#identity[k]);}
  #key(requestId){need(id(requestId),'REQUEST_ID_REQUIRED');return JSON.stringify(['controlled-enrollment-v1',requestId]);}
  #current(){return readBindingSnapshot(this.#file,{allowInitial:true});}
  #alive(state){const now=this.#now();need(Number.isSafeInteger(now)&&now>=state.createdAt&&now<state.expiresAt,'CONFIRMATION_EXPIRED_OR_CLOCK_INVALID');}
  #view(state){return {requestId:state.requestId,subjectId:state.subjectId,profileId:state.profileId,
    ...(state.identity?{identity:structuredClone(state.identity)}:{}),sessions:structuredClone(state.sessions),scopeDigest:state.scopeDigest,expiresAt:state.expiresAt,phase:state.phase};}
  async #authorized(subjectId,requestId){
    // Authentication alone MUST NOT implement this port as "return true".
    // It must resolve a previously explicitly confirmed logical subject.
    need(!this.#identity||this.#identity.userId===subjectId,'IDENTITY_SUBJECT_CONFLICT');
    const result=await this.#authority.authorizeSubject(immutable({subjectId,requestId,action:'create-independent-session-pair',...(this.#identity?{identity:this.#identity}:{})}));
    need(result?.approved===true&&result.subjectId===subjectId&&id(result.evidenceId),'SUBJECT_CONFIRMATION_REQUIRED');
    need(this.#sameIdentity(result.identity),'IDENTITY_AUTHORITY_MISMATCH');
    return result.evidenceId;
  }
  #unchanged(state){need(this.#current().digest===state.baseDigest,'ENROLLMENT_BINDING_CHANGED');}
  async #inspect(state){
    for(const target of state.sessions){
      const result=await this.#sessions.inspectCreated(immutable({sessionId:target.sessionId,creationId:target.creationId,entry:target.entry}));
      // This proves controlled creation only, NOT human identity. Human consent
      // is a separate callback bound to the complete immutable scope digest.
      need(result?.exists===true&&result.topLevel===true&&result.reserved===true&&result.sessionId===target.sessionId
        &&result.creationId===target.creationId&&result.entry===target.entry
        &&result.revision===target.revision,'CONTROLLED_SESSION_PROVENANCE_REQUIRED');
    }
  }
  #replay(state){
    need(state.phase==='published','ENROLLMENT_UNCERTAIN');
    const bindings=loadBindings(this.#file);
    need(bindings.digest===state.publication.digest,'ENROLLMENT_NO_LONGER_CURRENT');
    for(const session of state.sessions){const owner=bindings.resolve(endpoint('dsh',session.sessionId));
      need(owner.owner===state.subjectId&&owner.profileId===state.profileId,'ENROLLMENT_OWNER_CHANGED');}
    return {...this.#view(state),replay:true,publication:structuredClone(state.publication)};
  }
  #completedReplay(key,subjectId,scopeDigest){
    const file=this.#store.file(key);
    if(!fs.existsSync(file))return null;
    need(!fs.existsSync(file+'.lock'),'ENROLLMENT_UNCERTAIN');
    const bytes=fs.readFileSync(file,'utf8'),state=JSON.parse(bytes);
    need(state.subjectId===subjectId&&this.#sameIdentity(state.identity),'ENROLLMENT_REQUEST_CONFLICT');
    if(state.phase!=='published')return null;
    need(scopeDigest===undefined||state.scopeDigest===scopeDigest,'CONFIRMATION_SCOPE_MISMATCH');
    const result=this.#replay(state);
    need(!fs.existsSync(file+'.lock')&&fs.readFileSync(file,'utf8')===bytes,'ENROLLMENT_UNCERTAIN');
    return result;
  }
  async prepare(input){
    need(exact(input,['requestId','subjectId']),'EXPLICIT_SUBJECT_AND_REQUEST_ONLY');
    const {requestId,subjectId}=input;need(id(subjectId),'LOGICAL_SUBJECT_REQUIRED');
    const key=this.#key(requestId);
    // No durable writes or session creation before the trusted port authorizes.
    const evidenceId=await this.#authorized(subjectId,requestId);
    const replay=this.#completedReplay(key,subjectId);if(replay)return replay;
    return this.#store.transaction(key,async(state,save)=>{
      if(state){need(state.subjectId===subjectId&&this.#sameIdentity(state.identity),'ENROLLMENT_REQUEST_CONFLICT');
        if(state.phase==='published')return this.#replay(state);
        need(state.phase==='awaiting-confirmation','ENROLLMENT_UNCERTAIN');this.#alive(state);this.#unchanged(state);
        await this.#inspect(state);return {...this.#view(state),replay:true};}
      const before=this.#current();
      const currentOwner=before.value.owners.find(o=>o.id===subjectId);
      need(!currentOwner||this.#sameIdentity(currentOwner.identity),'EXISTING_IDENTITY_CONFLICT');
      for(const owner of before.value.owners)for(const e of owner.endpoints)
        need(e.channel!=='desktop'||e.subject!=='local-desktop'||owner.id===subjectId,'DESKTOP_ALREADY_OWNED');
      state={version:1,phase:'creating',requestId,subjectId,evidenceId,...(this.#identity?{identity:this.#identity}:{}),
        profileId:currentOwner?.profileId??'g04-user-'+sha(this.#identity?JSON.stringify(this.#identity):subjectId).slice(0,32),
        baseDigest:before.digest,createdAt:this.#now(),sessions:[],nonce:randomUUID()};
      need(Number.isSafeInteger(state.createdAt),'CLOCK_INVALID');state.expiresAt=state.createdAt+this.#ttl;save(state);
      // Never accept a historical sessionId from a request, even an admin's.
      for(const entry of ['desktop','dsh']){
        this.#alive(state);this.#unchanged(state);
        const creationId=sha(JSON.stringify([requestId,state.nonce,entry]));
        const created=await this.#sessions.createNew(immutable({creationId,entry}));
        need(created&&id(created.sessionId)&&id(created.revision),'NEW_SESSION_RESULT_INVALID');
        need(!state.sessions.some(s=>s.sessionId===created.sessionId),'DISTINCT_SESSIONS_REQUIRED');
        for(const owner of before.value.owners)for(const e of owner.endpoints)
          need(e.channel!=='dsh'||e.subject!==created.sessionId,'SESSION_ALREADY_BOUND');
        state.sessions.push({entry,creationId,sessionId:created.sessionId,revision:created.revision});save(state);
      }
      await this.#inspect(state);this.#unchanged(state);
      state.scopeDigest=sha(JSON.stringify({version:1,action:'bind-new-independent-pair',subjectId,...(state.identity?{identity:state.identity}:{}),profileId:state.profileId,
        baseDigest:state.baseDigest,requestId,nonce:state.nonce,sessions:state.sessions,expiresAt:state.expiresAt}));
      state.phase='awaiting-confirmation';save(state);
      return {...this.#view(state),replay:false};
    });
  }
  async confirm(input){
    need(exact(input,['requestId','subjectId','scopeDigest']),'EXACT_CONFIRMATION_SCOPE_REQUIRED');
    const {requestId,subjectId,scopeDigest}=input;need(id(subjectId)&&typeof scopeDigest==='string'&&/^[a-f0-9]{64}$/.test(scopeDigest),'CONFIRMATION_SCOPE_INVALID');
    const key=this.#key(requestId);await this.#authorized(subjectId,requestId);
    const replay=this.#completedReplay(key,subjectId,scopeDigest);if(replay)return replay;
    return this.#store.transaction(key,async(state,save)=>{
      need(state&&state.subjectId===subjectId&&this.#sameIdentity(state.identity)&&state.scopeDigest===scopeDigest,'CONFIRMATION_SCOPE_MISMATCH');
      if(state.phase==='published')return this.#replay(state);
      need(state.phase==='awaiting-confirmation','ENROLLMENT_UNCERTAIN');this.#alive(state);this.#unchanged(state);await this.#inspect(state);
      const scope=immutable(this.#view(state));
      const confirmation=await this.#authority.confirmTarget(scope);
      need(confirmation?.approved===true&&confirmation.subjectId===subjectId&&confirmation.scopeDigest===scopeDigest
        &&id(confirmation.evidenceId)&&this.#sameIdentity(confirmation.identity),'EXACT_TARGET_CONFIRMATION_REQUIRED');
      // Consent may take time; revalidate expiry, creation provenance and the
      // entire base revision before acquiring the existing publication gate.
      this.#alive(state);this.#unchanged(state);await this.#inspect(state);
      const next=this.#current().value;
      let owner=next.owners.find(o=>o.id===subjectId);
      need(!owner||this.#sameIdentity(owner.identity),'EXISTING_IDENTITY_CONFLICT');
      if(!owner){owner={...(state.identity?{identity:state.identity}:{}),id:subjectId,profileId:state.profileId,confirmed:true,
        evidence:'controlled-confirmation:'+confirmation.evidenceId,endpoints:[]};next.owners.push(owner);}
      for(const e of [endpoint('desktop','local-desktop'),...state.sessions.map(s=>endpoint('dsh',s.sessionId))])
        if(!owner.endpoints.some(existing=>existing.channel===e.channel&&existing.subject===e.subject))owner.endpoints.push(e);
      state.phase='publishing';state.confirmationEvidenceId=confirmation.evidenceId;save(state);
      await publishBindings(this.#file,next,{expectedDigest:state.baseDigest,onStage:this.#onPublication,beforeRelease:receipt=>{
        state.publication=receipt;state.phase='published';save(state);
        need(fs.readFileSync(this.#store.file(key),'utf8')===JSON.stringify(state),'ENROLLMENT_ACK_READBACK_FAILED');
        return {file:path.relative(path.dirname(this.#file),this.#store.file(key)),digest:sha(JSON.stringify(state))};
      }});
      need(state.phase==='published'&&state.publication,'ENROLLMENT_COMMIT_NOT_ACKNOWLEDGED');
      // Receipt is persisted before publication unlock; failure keeps BOTH
      // reservations closed and must block W6, not merely the next enrollment.
      return {...this.#view(state),replay:false,publication:structuredClone(state.publication)};
    });
  }
}
