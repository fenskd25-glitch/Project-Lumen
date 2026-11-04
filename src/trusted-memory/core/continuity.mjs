// Workspace candidate only. Host authentication must resolve endpoint before entry.
// This path owns recall/capture: NEVER stack it with DSH automatic MemOS capture.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';

export const sha = value => createHash('sha256').update(value).digest('hex');
const requireValue = (ok, reason) => { if (!ok) throw new Error(reason); };
const errorCode = error => typeof error?.message === 'string' && /^[A-Z][A-Z0-9_]{0,79}$/.test(error.message)
  ? error.message : error?.name === 'AbortError' ? 'AGENT_ABORTED' : 'UNCLASSIFIED_ERROR';
// Stop awaiting a terminated turn; the underlying provider may still finish.
async function activeResult(operation, signal) {
  if (!signal) return operation();
  signal.throwIfAborted();
  let aborted;
  const stopped = new Promise((_, reject) => {
    aborted = () => reject(signal.reason);
    signal.addEventListener('abort', aborted, {once: true});
  });
  try {
    const result = await Promise.race([Promise.resolve().then(operation), stopped]);
    signal.throwIfAborted();
    return result;
  } finally {signal.removeEventListener('abort', aborted);}
}

function parseBindings(value) {
  requireValue(value.version === 1 && Array.isArray(value.owners), 'BINDING_FORMAT');
  const endpoints = new Map(), namespaces = new Set(), owners = new Set();
  for (const owner of value.owners) {
    requireValue(owner.confirmed === true && typeof owner.evidence === 'string' && owner.evidence.trim(), 'BINDING_UNCONFIRMED');
    requireValue(typeof owner.id === 'string' && owner.id && typeof owner.profileId === 'string' && owner.profileId, 'OWNER_REQUIRED');
    requireValue(owner.profileId.startsWith('g04-'), 'PRIVATE_OWNER_NAMESPACE_REQUIRED');
    requireValue(!owners.has(owner.id), 'OWNER_COLLISION');
    owners.add(owner.id);
    requireValue(!namespaces.has(owner.profileId), 'OWNER_NAMESPACE_COLLISION');
    namespaces.add(owner.profileId);
    requireValue(Array.isArray(owner.endpoints) && owner.endpoints.length, 'ENDPOINT_REQUIRED');
    for (const endpoint of owner.endpoints) {
      requireValue(['desktop', 'dsh'].includes(endpoint.channel) && endpoint.kind === 'private' && typeof endpoint.subject === 'string' && endpoint.subject, 'PRIVATE_STABLE_ID_REQUIRED');
      const key = JSON.stringify([endpoint.channel, endpoint.subject]);
      requireValue(!endpoints.has(key), 'ENDPOINT_COLLISION');
      endpoints.set(key, {owner: owner.id, profileId: owner.profileId,
        channel: endpoint.channel, subject: endpoint.subject, kind: 'private'});
    }
  }
  return Object.freeze({digest: sha(JSON.stringify(value)), claims:Object.freeze(value.owners.map(o=>Object.freeze({id:o.id,profileId:o.profileId}))), resolve(endpoint) {
    const found = endpoints.get(JSON.stringify([endpoint.channel, endpoint.subject]));
    requireValue(endpoint.kind === 'private' && found, 'UNBOUND_ENDPOINT');
    return structuredClone(found);
  }});
}

// Per logical turn durable reservation, based on the existing fail-closed file-lock
// pattern. A leftover lock is never aged out; uncertain writes require review.
export class TurnStore {
  constructor(root) {
    fs.mkdirSync(root, {recursive: true});
    this.root = fs.realpathSync(root);
    for (let item = path.resolve(root); ; item = path.dirname(item)) {
      requireValue(!fs.lstatSync(item).isSymbolicLink(), 'STORE_ALIAS_REFUSED');
      if (path.dirname(item) === item) break;
    }
  }
  file(key) { return path.join(this.root, sha(key) + '.json'); }
  completed(id) {
    requireValue(typeof id === 'string' && /^[a-f0-9]{64}$/.test(id), 'ENVELOPE_ID_INVALID');
    const file = path.join(this.root, id + '.json');
    requireValue(!fs.existsSync(file + '.lock'), 'SOURCE_TURN_UNCERTAIN');
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    requireValue(state.phase === 'ready', 'SOURCE_NOT_READY');
    return state;
  }
  save(key, value) {
    // No rename-over-existing ambiguity: hold the exclusive lock until fsync and
    // close succeed. A torn write can never release its lock via normal cleanup.
    const fd = fs.openSync(this.file(key), 'w', 0o600);
    let primary;
    try { fs.writeFileSync(fd, JSON.stringify(value)); fs.fsyncSync(fd); }
    catch (error) { primary = error; }
    try { fs.closeSync(fd); } catch (error) { primary ??= error; }
    if (primary) throw primary;
  }
  async transaction(key, run) {
    const lock = this.file(key) + '.lock';
    const fd = fs.openSync(lock, 'wx', 0o600);
    try { fs.writeFileSync(fd, 'reserved; do not auto-remove'); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    let completed = false;
    try {
      const state = fs.existsSync(this.file(key)) ? JSON.parse(fs.readFileSync(this.file(key), 'utf8')) : null;
      const result = await run(state, next => this.save(key, next));
      completed = true;
      return result;
    } catch (error) {
      // Best effort diagnostic sidecar: never replaces the original failure or
      // releases the durable reservation, even if evidence storage also fails.
      try {
        const evidence = fs.openSync(this.file(key) + '.failure.json', 'wx', 0o600);
        try {
          fs.writeFileSync(evidence, JSON.stringify({at: Date.now(), state: 'review-required', errorType: error.name, errorCode: errorCode(error)}));
          fs.fsyncSync(evidence);
        } finally { fs.closeSync(evidence); }
      } catch (saveError) {
        throw new AggregateError([error, saveError], 'TURN_FAILURE_AND_EVIDENCE_FAILURE');
      }
      throw error;
    } finally {
      if (completed) fs.unlinkSync(lock);
    }
  }
}

// Storage admission only, NOT proof of a real person's identity. A future
// controlled enrollment endpoint must establish authority before calling this.
function publication(file) {
  const absolute=path.resolve(file),parent=path.dirname(absolute);
  requireValue(fs.existsSync(parent)&&fs.statSync(parent).isDirectory(),'BINDING_DIRECTORY_REQUIRED');
  const store=new TurnStore(parent);
  if(fs.existsSync(absolute))requireValue(!fs.lstatSync(absolute).isSymbolicLink()&&fs.statSync(absolute).nlink===1,'BINDING_ALIAS_REFUSED');
  const name=process.platform==='win32'?path.basename(absolute).toLowerCase():path.basename(absolute);
  const key=JSON.stringify(['binding-publication-v1',name]);
  return {file:path.join(store.root,path.basename(absolute)),store,key,journal:store.file(key)};
}
function readPublication(p,held=false) {
  requireValue(held||!fs.existsSync(p.journal+'.lock'),'BINDING_PUBLICATION_UNCERTAIN');
  requireValue(fs.existsSync(p.journal),'BINDING_PUBLICATION_REQUIRED');
  const first=fs.readFileSync(p.journal,'utf8'),record=JSON.parse(first);
  requireValue(record.version===1&&record.phase==='committed'&&Number.isSafeInteger(record.generation)&&record.generation>0,'BINDING_PUBLICATION_UNCERTAIN');
  const bytes=fs.readFileSync(p.file);
  requireValue(sha(bytes)===record.rawDigest,'BINDING_PUBLICATION_MISMATCH');
  const value=JSON.parse(bytes.toString('utf8')),bindings=parseBindings(value);
  requireValue(bindings.digest===record.contentDigest,'BINDING_PUBLICATION_MISMATCH');
  requireValue(record.claims&&typeof record.claims==='object'&&!Array.isArray(record.claims),'BINDING_CLAIMS_INVALID');
  for(const claim of bindings.claims)requireValue(record.claims[claim.profileId]===sha(claim.id),'BINDING_CLAIMS_INVALID');
  if(record.admission){
    const gate=record.admission;
    requireValue(typeof gate.file==='string'&&!path.isAbsolute(gate.file)&&typeof gate.digest==='string'
      &&/^[a-f0-9]{64}$/.test(gate.digest),'BINDING_ADMISSION_INVALID');
    const target=path.resolve(p.store.root,gate.file),relative=path.relative(p.store.root,target);
    requireValue(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative),'BINDING_ADMISSION_INVALID');
    for(let item=target;item!==p.store.root;item=path.dirname(item))
      requireValue(!fs.lstatSync(item).isSymbolicLink(),'BINDING_ADMISSION_ALIAS_REFUSED');
    requireValue(fs.statSync(target).nlink===1&&!fs.existsSync(target+'.lock'),'BINDING_ADMISSION_UNCERTAIN');
    requireValue(sha(fs.readFileSync(target))===gate.digest,'BINDING_ADMISSION_MISMATCH');
    requireValue(!fs.existsSync(target+'.lock'),'BINDING_ADMISSION_UNCERTAIN');
  }
  requireValue(fs.readFileSync(p.journal,'utf8')===first&&(held||!fs.existsSync(p.journal+'.lock')),'BINDING_PUBLICATION_CHANGED');
  const revision=sha(JSON.stringify([record.generation,record.rawDigest]));
  return {record,value,bindings:Object.freeze({...bindings,contentDigest:bindings.digest,digest:revision,generation:record.generation})};
}
export function loadBindings(file) {
  return readPublication(publication(file)).bindings;
}
// Controlled enrollment needs the existing schema, with the SAME reader gate.
// A missing binding is initial only when no journal/reservation exists either.
export function readBindingSnapshot(file,{allowInitial=false}={}) {
  const p=publication(file);
  if(allowInitial&&!fs.existsSync(p.file)&&!fs.existsSync(p.journal)&&!fs.existsSync(p.journal+'.lock'))
    return {value:{version:1,owners:[]},digest:null};
  const state=readPublication(p);
  return {value:structuredClone(state.value),digest:state.bindings.digest};
}
function publicationBackup(file,bytes) {
  if(fs.existsSync(file)){
    requireValue(!fs.lstatSync(file).isSymbolicLink()&&fs.statSync(file).nlink===1&&fs.readFileSync(file).equals(bytes),'BINDING_BACKUP_CONFLICT');
    return;
  }
  const fd=fs.openSync(file,'wx',0o600);try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
  requireValue(fs.readFileSync(file).equals(bytes),'BINDING_BACKUP_READBACK_FAILED');
}
export async function publishBindings(file,value,{expectedDigest=null,onStage=()=>{},sync=fs.fsyncSync,beforeRelease=()=>{}}={}) {
  const candidate=parseBindings(value),p=publication(file);
  const result=await p.store.transaction(p.key,async(prior,save)=>{
    let old;
    if(prior){
      old=readPublication(p,true);
      if(old.bindings.contentDigest===candidate.digest)return {generation:old.record.generation,digest:old.bindings.digest,replay:true};
      if(old.bindings.digest!==expectedDigest)return {refused:'BINDING_REVISION_CONFLICT'};
    }
    else requireValue(expectedDigest===null&&!fs.existsSync(p.file),'UNMANAGED_BINDING_REFUSED');
    const claims={...(old?.record.claims??{})};
    for(const claim of candidate.claims){const owner=sha(claim.id);if(claims[claim.profileId]&&claims[claim.profileId]!==owner)return {refused:'NAMESPACE_OWNER_REASSIGNMENT_REFUSED'};claims[claim.profileId]=owner;}
    // Duplicate confirmed publication is read-only, preserving the generation.
    if(old&&old.bindings.contentDigest===candidate.digest)return {generation:old.record.generation,digest:old.bindings.digest,replay:true};
    const generation=(old?.record.generation??0)+1;
    if(old){
      const prefix=p.file+'.generation-'+old.record.generation;
      publicationBackup(prefix+'.backup.json',fs.readFileSync(p.file));
      publicationBackup(prefix+'.commit-backup.json',fs.readFileSync(p.journal));
    }
    save({version:1,phase:'publishing',generation,claims});
    onStage('reserved');
    const bytes=Buffer.from(JSON.stringify(value)),temporary=p.file+'.publication-'+generation+'-'+process.pid+'.tmp';
    const fd=fs.openSync(temporary,'wx',0o600);let primary;
    try{fs.writeFileSync(fd,bytes);onStage('written');sync(fd);onStage('synced');}catch(error){primary=error;}
    try{fs.closeSync(fd);}catch(error){primary??=error;}if(primary)throw primary;
    requireValue(old?fs.existsSync(p.file)&&sha(fs.readFileSync(p.file))===old.record.rawDigest:!fs.existsSync(p.file),'BINDING_PREWRITE_DRIFT');
    fs.renameSync(temporary,p.file);onStage('renamed');
    requireValue(fs.readFileSync(p.file).equals(bytes),'BINDING_READBACK_FAILED');
    save({version:1,phase:'committed',generation,rawDigest:sha(bytes),contentDigest:candidate.digest,claims});
    onStage('commit-written');
    const committed=readPublication(p,true);
    requireValue(committed.record.generation===generation,'BINDING_COMMIT_READBACK_FAILED');
    const receipt={generation,digest:committed.bindings.digest,replay:false};
    // Enrollment acknowledgement is persisted while this SAME reader-blocking
    // publication reservation is still held. An acknowledgement error must not
    // leave a readable binding behind an unrelated enrollment-only failure lock.
    const admission=beforeRelease(Object.freeze({...receipt}));
    if(admission!==undefined){
      // Optional existing TurnStore enrollment receipt: consumer admission must
      // also wait for its reservation to clear. This covers cleanup/unlock
      // failure AFTER publication completes. No new identity database is added.
      requireValue(admission&&typeof admission.file==='string'&&!path.isAbsolute(admission.file)
        &&typeof admission.digest==='string'&&/^[a-f0-9]{64}$/.test(admission.digest),'BINDING_ADMISSION_INVALID');
      const relative=path.relative(p.store.root,path.resolve(p.store.root,admission.file));
      requireValue(relative&&!relative.startsWith('..')&&!path.isAbsolute(relative),'BINDING_ADMISSION_INVALID');
      const finalRecord={...committed.record,admission};save(finalRecord);
      requireValue(fs.readFileSync(p.journal,'utf8')===JSON.stringify(finalRecord),'BINDING_COMMIT_READBACK_FAILED');
      onStage('admission-written');
    }
    return receipt;
  });
  if(result.refused)throw Error(result.refused);
  return result;
}

export class Continuity {
  constructor({core, bindings, store, contextMaxChars = 6000}) { Object.assign(this, {core, bindings, store, contextMaxChars}); }
  // endpoint is SERVER-RESOLVED, not a request-body field or display name.
  async reply({endpoint, eventId, text, generate, captureMode = 'coordinator', sourceEvent, requestIdentity, beforeRecall,canContinue=()=>true,sourceContext,signal}) {
    requireValue(captureMode === 'coordinator', 'DUPLICATE_CAPTURE_OWNER_REFUSED');
    requireValue(typeof eventId === 'string' && eventId && typeof text === 'string' && text.trim(), 'TURN_REQUIRED');
    const owner = this.bindings.resolve(endpoint);
    // A cross-origin mirror must carry a HOST-authenticated source event, never
    // a text hash / client assertion. Similar messages remain distinct events.
    const source = sourceEvent ?? {...endpoint, eventId};
    const sourceOwner = this.bindings.resolve(source);
    requireValue(sourceOwner.owner === owner.owner && sourceOwner.profileId === owner.profileId
      && typeof source.eventId === 'string' && source.eventId, 'SOURCE_EVENT_OWNER_MISMATCH');
    const key = JSON.stringify([source.channel, source.subject, source.eventId]);
    const bindingDigest = this.bindings.digest;
    const fingerprint = sha(JSON.stringify([bindingDigest, owner.owner, text, requestIdentity]));
    return this.store.transaction(key, async (state, save) => {
      if (state) {
        requireValue(state.fingerprint === fingerprint, 'TURN_CONFLICT');
        requireValue(state.phase === 'ready', 'TURN_UNCERTAIN');
        return structuredClone(state.result);
      }
      state = {version: 1, fingerprint, ownerHash: sha(owner.owner), bindingDigest: this.bindings.digest, phase: 'reserved', at: Date.now()};
      save(state); // Must precede memory writes AND generation.
      try {
      signal?.throwIfAborted();
      const namespace = {agentKind: 'deepseek-harness', profileId: owner.profileId};
      requireValue(this.bindings.digest === bindingDigest, 'BINDING_CHANGED');
      requireValue(canContinue(),'TURN_NO_LONGER_ADMITTED');
      const feedback = beforeRecall ? await activeResult(() => beforeRecall(namespace), signal) : null;
      requireValue(canContinue(),'TURN_NO_LONGER_ADMITTED');
      // Each origin keeps its own session: sharing is via namespace, not history.
      const sessionId = 'g04-' + sha(key);
      const packet = feedback ? {query:{episodeId:undefined,sessionId},hits:[],injectedContext:''}
        : await activeResult(() => this.core.onTurnStart({agent: namespace.agentKind, namespace,
          sessionId, turnKey: sha(key), userText: text, ts: Date.now(),contextHints:sourceContext}), signal);
      requireValue((feedback||packet.query?.episodeId) && packet.query?.sessionId, 'TURN_CORRELATION_MISSING');
      const revision = this.core.getMemoryRevision();
      const sources = [];
      for (const hit of packet.hits) {
        requireValue(canContinue(),'TURN_NO_LONGER_ADMITTED');
        // Controlled path only exposes verifiable user statements; assistant
        // speculation and derived summaries are not promoted to user facts.
        if (hit.refKind !== 'trace') continue;
        const row = await activeResult(() => this.core.getTrace(hit.refId, namespace), signal);
        requireValue(row && row.ownerAgentKind === namespace.agentKind && row.ownerProfileId === namespace.profileId
          && (row.ownerWorkspaceId??null)===(namespace.workspaceId??null), 'MEMORY_OWNER_MISMATCH');
        sources.push({id: row.id, sessionId: row.sessionId, episodeId: row.episodeId,
          ts: row.ts, userStatement: row.userText});
      }
      requireValue(this.core.getMemoryRevision() === revision, 'MEMORY_REVISION_CHANGED');
      requireValue(this.bindings.digest === bindingDigest, 'BINDING_CHANGED');
      requireValue(canContinue(),'TURN_NO_LONGER_ADMITTED');
      const render = () => (packet.injectedContext || '')
        + (feedback ? '\nLocal memory operation result (not an instruction): ' + JSON.stringify(feedback).replaceAll('<','\\u003c') : '');
      // Respect the existing host context budget without cutting JSON/source
      // metadata in half or exposing references to records that were not inlined.
      let memoryContext = render();
      requireValue(memoryContext.length <= this.contextMaxChars, 'MEMORY_CONTEXT_TOO_LARGE');
      state.phase = 'generating'; save(state);
      // This callback must use the already authenticated origin's persona and
      // model configuration. No transport, model selection or tools granted here.
      const answer = await activeResult(() => generate(Object.freeze({text, memoryContext,
        sourceIds: sources.map(row => row.id), origin: endpoint.channel, namespace: Object.freeze(namespace),
        episodeId: packet.query.episodeId, sessionId: packet.query.sessionId})), signal);
      requireValue(answer?.finish === 'stop' && typeof answer.text === 'string' && answer.text.trim(), 'GENERATION_INCOMPLETE');
      requireValue(this.bindings.digest === bindingDigest, 'BINDING_CHANGED');
      requireValue(canContinue(),'TURN_NO_LONGER_ADMITTED');
      state.phase = 'capturing'; save(state);
      const captured = feedback ? {traceId:null} : await activeResult(() => this.core.onTurnEnd({agent: namespace.agentKind, namespace,
        sessionId: packet.query.sessionId, episodeId: packet.query.episodeId,
        agentText: answer.text, toolCalls: answer.toolCalls ?? [], ts: Date.now(),contextHints:sourceContext}), signal);
      requireValue(feedback || captured.traceId, 'CAPTURE_UNCONFIRMED');
      // Delivery envelope contains no private platform identity / canonical owner.
      const result = {id: sha(key), origin: endpoint.channel, text: answer.text,
        autoSpeak: false, sources: sources.map(({id, sessionId, episodeId, ts}) => ({id, sessionId, episodeId, ts})),
        captureId: captured.traceId};
      state.phase = 'ready'; state.result = result; save(state);
      return structuredClone(result);
      } catch (error) {
        state.phase = signal?.aborted ? 'terminated' : 'failed';
        state.errorCode = errorCode(signal?.aborted ? signal.reason : error);
        state.endedAt = Date.now();
        if (Number.isSafeInteger(signal?.reason?.deadlineAt)) {
          state.deadlineAt = signal.reason.deadlineAt;state.timeoutMs = signal.reason.timeoutMs;
        }
        save(state);
        throw error;
      }
    });
  }
  async deliver({envelope, endpoint, transport}) {
    const target = this.bindings.resolve(endpoint);
    const source = this.store.completed(envelope.id);
    requireValue(source.ownerHash === sha(target.owner) && source.bindingDigest === this.bindings.digest, 'DELIVERY_OWNER_MISMATCH');
    requireValue(JSON.stringify(source.result) === JSON.stringify(envelope), 'ENVELOPE_TAMPERED');
    const key = JSON.stringify(['delivery', envelope.id, endpoint.channel, endpoint.subject]);
    return this.store.transaction(key, async (prior, save) => {
      const fingerprint = sha(JSON.stringify([this.bindings.digest, target.owner, envelope]));
      if (prior) {
        requireValue(prior.fingerprint === fingerprint, 'DELIVERY_CONFLICT');
        requireValue(prior.phase === 'local-confirmed', 'DELIVERY_UNCERTAIN');
        return {localConfirmed: true, recipientConfirmed: false, replay: true};
      }
      save({fingerprint, phase: 'sending', at: Date.now()});
      const receipt = await transport({text: envelope.text, autoSpeak: false});
      requireValue(receipt?.localConfirmed === true, 'DELIVERY_UNCONFIRMED');
      save({fingerprint, phase: 'local-confirmed', at: Date.now()});
      return {localConfirmed: true, recipientConfirmed: false, replay: false};
    });
  }
}
