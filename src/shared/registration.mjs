// Candidate only. These authority/session ports MUST be supplied by a trusted
// host adapter; HTTP authentication alone cannot implement human confirmation.
import fs from 'node:fs';
import path from 'node:path';
import {ControlledEnrollment} from './enrollment.mjs';
import {TurnStore,loadBindings,readBindingSnapshot,publishBindings,sha} from './continuity.mjs';

const fields=['characterId','userId','instanceId'];
const valid=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(x);
const need=(ok,code)=>{if(!ok)throw Error(code);};
const same=(a,b)=>a&&b&&fields.every(k=>a[k]===b[k]);
const immutable=x=>Object.freeze(structuredClone(x));

export class SessionRegistration {
  constructor({bindingsFile,storeRoot,characterId,instanceId,authority,sessions,onPublication=()=>{}}={}) {
    need(valid(characterId)&&valid(instanceId),'TRUSTED_CHARACTER_INSTANCE_REQUIRED');
    need(authority&&typeof authority.authorizeIdentity==='function'&&typeof authority.confirmTarget==='function','TRUSTED_CONFIRMATION_PORT_REQUIRED');
    need(sessions&&typeof sessions.createNew==='function'&&typeof sessions.inspectCreated==='function','CONTROLLED_SESSION_PORT_REQUIRED');
    const relative=path.relative(path.resolve(path.dirname(bindingsFile)),path.resolve(storeRoot));
    need(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative),'PRIVATE_REGISTRATION_STORE_REQUIRED');
    Object.assign(this,{bindingsFile,storeRoot,characterId,instanceId,authority,sessions,onPublication});
  }
  identity(input,extra=[]) {
    const expected=['requestId',...fields,...extra];
    need(input&&Object.keys(input).length===expected.length&&expected.every(k=>Object.hasOwn(input,k)),'EXACT_REGISTRATION_FIELDS_REQUIRED');
    need(valid(input.requestId)&&fields.every(k=>valid(input[k])),'IDENTITY_TRIPLET_REQUIRED');
    need(input.characterId===this.characterId&&input.instanceId===this.instanceId,'IDENTITY_CONTEXT_CONFLICT');
    return Object.fromEntries(fields.map(k=>[k,input[k]]));
  }
  async authorize(identity,requestId,action) {
    const answer=await this.authority.authorizeIdentity(immutable({identity,requestId,action}));
    need(answer?.approved===true&&same(answer.identity,identity)&&valid(answer.evidenceId),'IDENTITY_NOT_CONFIRMED');
    return answer;
  }
  core(identity) {
    return new ControlledEnrollment({bindingsFile:this.bindingsFile,storeRoot:this.storeRoot,identity,
      sessions:this.sessions,onPublication:this.onPublication,authority:{
        authorizeSubject:async scope=>{
          const answer=await this.authorize(identity,scope.requestId,'register-new-pair');
          return {...answer,subjectId:identity.userId};
        },
        confirmTarget:async scope=>{
          const answer=await this.authority.confirmTarget(immutable({...scope,action:'register-new-pair'}));
          return {...answer,subjectId:answer?.identity?.userId};
        },
      }});
  }
  view(result) {return {...result,...result.identity,trustedBound:result.phase==='published',source:'controlled-create'};}
  async prepare(input) {
    const identity=this.identity(input);
    return this.view(await this.core(identity).prepare({requestId:input.requestId,subjectId:identity.userId}));
  }
  async confirm(input) {
    const identity=this.identity(input,['scopeDigest']);
    return this.view(await this.core(identity).confirm({requestId:input.requestId,subjectId:identity.userId,scopeDigest:input.scopeDigest}));
  }
  async target(input,action) {
    const identity=this.identity(input,['entry','sessionId']);
    need(['desktop','dsh'].includes(input.entry)&&valid(input.sessionId),'EXACT_SESSION_REQUIRED');
    await this.authorize(identity,input.requestId,action);
    const snapshot=readBindingSnapshot(this.bindingsFile);
    const bindings=loadBindings(this.bindingsFile),owner=bindings.resolve({channel:'dsh',subject:input.sessionId,kind:'private'});
    need(owner.owner===identity.userId,'SESSION_OWNER_MISMATCH');
    const stored=snapshot.value.owners.find(o=>o.id===identity.userId);
    need(same(stored?.identity,identity),'STORED_IDENTITY_CONFLICT');
    need(typeof this.sessions.inspectBound==='function','BOUND_SESSION_AUTHORITY_REQUIRED');
    const native=await this.sessions.inspectBound(immutable({sessionId:input.sessionId,entry:input.entry}));
    need(native?.exists===true&&native.sessionId===input.sessionId&&native.entry===input.entry&&same(native.identity,identity),'NATIVE_OWNER_UNVERIFIED');
    const scope={action,requestId:input.requestId,identity,entry:input.entry,sessionId:input.sessionId,
      profileId:owner.profileId,bindingDigest:snapshot.digest};
    scope.scopeDigest=sha(JSON.stringify(scope));
    const answer=await this.authority.confirmTarget(immutable(scope));
    need(answer?.approved===true&&same(answer.identity,identity)&&answer.scopeDigest===scope.scopeDigest&&valid(answer.evidenceId),'EXACT_TARGET_CONFIRMATION_REQUIRED');
    const currentNative=await this.sessions.inspectBound(immutable({sessionId:input.sessionId,entry:input.entry}));
    need(currentNative?.exists===true&&currentNative.sessionId===input.sessionId&&currentNative.entry===input.entry&&same(currentNative.identity,identity),'NATIVE_OWNER_CHANGED');
    need(readBindingSnapshot(this.bindingsFile).digest===snapshot.digest,'BINDING_CHANGED');
    return {identity,snapshot,scope};
  }
  async verify(input) {
    const {identity,scope}=await this.target(input,'verify');
    return {...identity,entry:scope.entry,sessionId:scope.sessionId,profileId:scope.profileId,trustedBound:true,phase:'verified'};
  }
  async unbind(input) {
    // No ownership assertion or namespace is accepted from the request.
    const {identity,snapshot,scope}=await this.target(input,'unbind');
    const next=structuredClone(snapshot.value),owner=next.owners.find(o=>o.id===identity.userId);
    owner.endpoints=owner.endpoints.filter(e=>!(e.channel==='dsh'&&e.subject===input.sessionId)
      &&!(input.entry==='desktop'&&e.channel==='desktop'&&e.subject==='local-desktop'));
    next.owners=next.owners.filter(o=>o.endpoints.length);
    const store=new TurnStore(this.storeRoot),key=JSON.stringify(['w7-unbind-v1',input.requestId]);
    const result=await store.transaction(key,async(prior,save)=>{
      need(!prior,'UNBIND_REQUEST_ALREADY_USED');
      let result;
      await publishBindings(this.bindingsFile,next,{expectedDigest:snapshot.digest,onStage:this.onPublication,beforeRelease:publication=>{
        result={...identity,entry:input.entry,sessionId:input.sessionId,trustedBound:false,phase:'unbound',publication};
        const record={phase:'published',scope,result};save(record);
        need(fs.readFileSync(store.file(key),'utf8')===JSON.stringify(record),'UNBIND_READBACK_FAILED');
        return {file:path.relative(path.dirname(this.bindingsFile),store.file(key)),digest:sha(JSON.stringify(record))};
      }});
      need(result,'UNBIND_UNCONFIRMED');
      return result;
    });
    let absent=false;
    try{loadBindings(this.bindingsFile).resolve({channel:'dsh',subject:input.sessionId,kind:'private'});}
    catch(error){if(error.message==='UNBOUND_ENDPOINT')absent=true;else throw error;}
    need(absent,'UNBIND_UNCONFIRMED');
    return result;
  }
}

// Host integration must pass the EXISTING W3 guard, never a bare webserver route.
export function registerSessionRegistrationRoutes({guard,registration,json}) {
  need(guard&&typeof guard.route==='function'&&typeof guard.rejected==='function','AUTHENTICATED_GUARD_REQUIRED');
  need(registration instanceof SessionRegistration&&typeof json==='function','REGISTRATION_SERVICE_REQUIRED');
  guard.route('exact','/dsh-pet/session-registration',async(req,res)=>{
    const reply=(status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
    if(req.method!=='POST')return reply(405,{ok:false,error:'METHOD_NOT_ALLOWED'});
    const body=await json(req,res);if(!body)return;
    try{
      const {action,...input}=body;
      need(['prepare','confirm','verify','unbind'].includes(action),'ACTION_INVALID');
      reply(200,{ok:true,result:await registration[action](input)});
    }catch{return reply(409,{ok:false,error:'REGISTRATION_REFUSED'});}
  });
}
