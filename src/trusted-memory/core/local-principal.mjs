// SERVER-ONLY candidate. Never expose initialize() or a credential provider to HTTP.
import fs from 'node:fs';import path from 'node:path';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {TurnStore} from './continuity.mjs';
const need=(x,code)=>{if(!x)throw Error(code);};
const hash=x=>createHash('sha256').update(x).digest('hex');
const valid=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(x);
const key='g04-local-principal/installation';
const journalKey='g04-local-principal-initialization-v1';
export class LocalPrincipal {
  #provider;#protection;#confirm;#store;#root;#homeDigest;#entropy;
  constructor({installationRoot,privateRoot,credentials,protection,confirmLocal}) {
    need(typeof credentials?.modifyRecord==='function','CREDENTIAL_PROVIDER_REQUIRED');
    need(typeof protection?.protect==='function'&&typeof protection?.unprotect==='function','PROTECTED_STORAGE_REQUIRED');
    this.#root=fs.realpathSync(installationRoot);
    const child=path.relative(this.#root,path.resolve(privateRoot));need(child&&!child.startsWith('..')&&!path.isAbsolute(child),'PRIVATE_INSTALLATION_CHILD_REQUIRED');
    this.#provider=credentials;this.#protection=protection;this.#confirm=confirmLocal;
    this.#store=new TurnStore(privateRoot);
    this.#homeDigest=hash(this.#root.toLowerCase());this.#entropy=Buffer.from('g04-local-principal-v1:'+this.#homeDigest);
  }
  #anchor(){
    const file=this.#store.file(journalKey);need(!fs.existsSync(file+'.lock'),'INITIALIZATION_UNCERTAIN');
    need(fs.existsSync(file),'LOCAL_PRINCIPAL_NOT_INITIALIZED');
    const bytes=fs.readFileSync(file,'utf8');let state;try{state=JSON.parse(bytes);}catch{throw Error('INITIALIZATION_UNCERTAIN');}
    need(state.phase==='confirmed'&&state.homeDigest===this.#homeDigest,'INITIALIZATION_UNCERTAIN');return {state,bytes,file};
  }
  async #readFresh(){
    let record;await this.#provider.modifyRecord(key,async current=>{record=current;return undefined;});return record;
  }
  async #decode(record,anchor){
    need(record?.kind==='grant'&&record.payload?.version===1&&typeof record.payload.sealed==='string','PRINCIPAL_CREDENTIAL_MISSING_OR_INVALID');
    const sealed=record.payload.sealed;need(/^[A-Za-z0-9+/=]+$/.test(sealed)&&sealed.length<=60000,'PRINCIPAL_CREDENTIAL_INVALID');
    if(anchor)need(hash(sealed)===anchor.sealedHash,'PRINCIPAL_CREDENTIAL_CONFLICT');
    let value;const clear=await this.#protection.unprotect(Buffer.from(sealed,'base64'),this.#entropy);
    try{value=JSON.parse(clear.toString('utf8'));}catch{throw Error('PRINCIPAL_CREDENTIAL_INVALID');}finally{clear.fill(0);}
    need(value.version===1&&value.homeDigest===this.#homeDigest&&value.scope==='windows-current-user-machine-installation'
      &&valid(value.principalId)&&valid(value.installationId)&&valid(value.confirmationId)&&/^[a-f0-9]{64}$/.test(value.secret),'PRINCIPAL_CREDENTIAL_INVALID');
    if(anchor)need(['principalId','installationId','confirmationId'].every(k=>value[k]===anchor[k]),'PRINCIPAL_CREDENTIAL_CONFLICT');
    // Only non-secret, server-verified facts leave this class.
    return {principalId:value.principalId,installationId:value.installationId,evidenceId:value.confirmationId,scope:value.scope,homeDigest:this.#homeDigest};
  }
  async verify(...args){
    need(args.length===0,'CLIENT_IDENTITY_NOT_ACCEPTED');
    const {state,bytes,file}=this.#anchor();const subject=await this.#decode(await this.#readFresh(),state);
    need(!fs.existsSync(file+'.lock')&&fs.readFileSync(file,'utf8')===bytes,'INITIALIZATION_CHANGED');return subject;
  }
  async initialize(...args){
    need(args.length===0,'CLIENT_IDENTITY_NOT_ACCEPTED');
    const file=this.#store.file(journalKey);
    if(fs.existsSync(file)||fs.existsSync(file+'.lock'))return this.verify();
    // No rotation/replacement when a credential exists without its anchor.
    need(!await this.#readFresh(),'UNANCHORED_CREDENTIAL_REFUSED');
    need(typeof this.#confirm==='function','LOCAL_MANAGEMENT_CONFIRMATION_REQUIRED');
    const scope={operation:'initialize-local-installation-principal',installationRoot:this.#root,homeDigest:this.#homeDigest,
      trustScope:'当前Windows账户、本机、此DSH安装；不是自然人认证；不建立会话绑定或启用共享',challenge:randomUUID()};
    const scopeDigest=hash(JSON.stringify(scope));
    const answer=await this.#confirm(Object.freeze({...scope,scopeDigest}));
    if(answer?.approved!==true)return {status:'cancelled',trusted:false};
    need(answer.scopeDigest===scopeDigest,'EXACT_LOCAL_CONFIRMATION_REQUIRED');
    await this.#store.transaction(journalKey,async(prior,save)=>{
      need(!prior,'INITIALIZATION_CONFLICT');
      save({phase:'initializing',homeDigest:this.#homeDigest});
      const record=await this.#provider.modifyRecord(key,async current=>{
        need(!current,'PRINCIPAL_ALREADY_EXISTS');
        const value={version:1,principalId:'principal-'+randomUUID(),installationId:'installation-'+randomUUID(),homeDigest:this.#homeDigest,
          confirmationId:'local-confirm-'+randomUUID(),scope:'windows-current-user-machine-installation',secret:randomBytes(32).toString('hex')};
        const clear=Buffer.from(JSON.stringify(value));let sealed;
        try{sealed=(await this.#protection.protect(clear,this.#entropy)).toString('base64');}finally{clear.fill(0);}
        return {kind:'grant',payload:{version:1,sealed}};
      });
      const subject=await this.#decode(record);
      // Re-read actual provider state, not just modifyRecord's return value.
      const committed=await this.#readFresh();need(JSON.stringify(committed)===JSON.stringify(record),'PRINCIPAL_READBACK_FAILED');
      const anchor={phase:'confirmed',principalId:subject.principalId,installationId:subject.installationId,confirmationId:subject.evidenceId,
        homeDigest:this.#homeDigest,sealedHash:hash(record.payload.sealed)};
      save(anchor);need(fs.readFileSync(file,'utf8')===JSON.stringify(anchor),'INITIALIZATION_READBACK_FAILED');
    });
    return this.verify();
  }
  async resolveIdentity(characterId){
    need(valid(characterId),'TRUSTED_CHARACTER_REQUIRED');const subject=await this.verify();
    return {identity:{characterId,userId:subject.principalId,instanceId:subject.installationId},evidenceId:subject.evidenceId,scope:subject.scope};
  }
}

// Use the existing W3 guard. Authentication admits a request to THIS local
// installation principal; it does not identify a separate human/browser user.
export async function resolveAuthenticatedLocalSubject({guard,bootstrap,req,res}) {
  need(typeof guard?.rejected==='function'&&guard.rejected(req,res)===false,'HOST_AUTHENTICATION_REQUIRED');
  return bootstrap.verify(); // principalId in headers/body is never consulted.
}
