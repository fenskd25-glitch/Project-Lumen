import fs from 'node:fs';
import path from 'node:path';
import {Continuity, TurnStore, loadBindings, sha} from './continuity.mjs';

// One DSH host process, one core. Routes only look this up; they cannot install
// their own second capture engine. No user identities are inferred by registry.
const SLOT = Symbol.for('lumen.g04.host.v1');
const unavailable=()=>{throw Error('G04_HOST_UNAVAILABLE');};
const BLOCKED=Object.freeze({unavailable:true,desktop:unavailable,wechatEndpoint:unavailable});
export function currentHost() {return globalThis[SLOT] ?? null;}
export function blockHost(){if(!currentHost()||currentHost().unavailable)globalThis[SLOT]=BLOCKED;}
export function publishHost(host) {
  if (currentHost()&&!currentHost().unavailable) throw Error('G04_HOST_ALREADY_INSTALLED');
  globalThis[SLOT] = host;
  return () => {if (currentHost() === host) globalThis[SLOT]=BLOCKED;};
}
export function registerHostHooks(ctx, host, legacy) {
  return [ctx.on('agent/pre-step', (payload, next) => host.handles(payload.agent.session)
    ? host.beforeStep(payload, next) : legacy.beforeStep(payload, next)),
  ctx.on('session/event', (session, event) => host.handles(session)
    ? host.onSessionEvent(session, event) : legacy.onSessionEvent(session, event))];
}
const defer = () => {let resolve, reject; const promise = new Promise((a,b) => {resolve=a;reject=b;}); return {promise,resolve,reject};};
const foreground = s => s?.id && !s.header?.parentSession && !s.header?.delegationDepth
  && !s.header?.isSeeded && !/subagent|fork|workflow|team|schedule|job|webhook|cron/i.test(
    typeof s.header?.origin === 'string' ? s.header.origin : s.header?.origin?.kind ?? '');

export class HostService {
  constructor({core, bindingsFile, storeRoot, createRecallMessage, applyFeedback,contextMaxChars=6000,recallTimeoutMs=3000,previewTimeoutMs=60000}) {
    this.bindingsFile = bindingsFile;
    this.core = core;
    this.store = new TurnStore(storeRoot);
    this.createRecallMessage = createRecallMessage;
    this.applyFeedback = applyFeedback;
    this.recallTimeoutMs=recallTimeoutMs;
    this.running = new Map();
    if (!Number.isSafeInteger(previewTimeoutMs) || previewTimeoutMs < 1 || previewTimeoutMs > 120000) throw Error('PREVIEW_TIMEOUT_INVALID');
    this.previewTimeoutMs=previewTimeoutMs;
    this.previews=new Map();
    // Load now, refuse startup on invalid binding; reload on EACH operation so
    // unbinding cannot silently keep using an old in-memory alias.
    this.bindings;
    const owner = this;
    this.continuity = new Continuity({core, store: this.store, contextMaxChars,get bindings() {return owner.bindings;}});
    // Continuity constructor copies properties, so make this getter live.
    Object.defineProperty(this.continuity, 'bindings', {get: () => this.bindings});
  }
  get bindings() {
    const bindings=loadBindings(this.bindingsFile);
    for(const owner of bindings.claims){
      // Immutable owner ledger survives unbinding/restart: another user must get
      // a new namespace, never inherit a former owner's retained private memory.
      const file=path.join(this.store.root,'namespace-'+sha(owner.profileId)+'.json');
      const claim=JSON.stringify({ownerHash:sha(owner.id),profileId:owner.profileId});
      if(!fs.existsSync(file)){
        const fd=fs.openSync(file,'wx',0o600);
        try{fs.writeFileSync(fd,claim);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
      }
      if(fs.readFileSync(file,'utf8')!==claim)throw Error('NAMESPACE_OWNER_REASSIGNMENT_REFUSED');
    }
    return bindings;
  }
  wechatEndpoint(chat) {
    const config = JSON.parse(fs.readFileSync(this.bindingsFile, 'utf8'));
    const mappings = (config.wechatRoutes ?? []).filter(row => row.chatId === chat.id);
    if (chat.kind !== 'private' || mappings.length !== 1 || mappings[0].confirmed !== true)
      throw Error('WECHAT_STABLE_ID_MAPPING_REQUIRED');
    const endpoint = {channel:'wechat',subject:mappings[0].stableSubject,kind:'private'};
    this.bindings.resolve(endpoint);
    return endpoint;
  }
  handles(session) {return !!foreground(session);}
  sessionIdentity(sessionId) {
    if (typeof sessionId !== 'string' || !sessionId.trim()) throw Error('SESSION_ID_REQUIRED');
    const bindings = this.bindings;
    // Explicit native-session binding is authoritative. A derived alias never
    // establishes ownership, even when it predates this check or survives restart.
    const native = {channel:'dsh',subject:sessionId,kind:'private'};
    const owner = bindings.resolve(native);
    const file = path.join(this.store.root, 'session-' + sha(sessionId) + '.json');
    const endpoint = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')).endpoint : native;
    const persisted = bindings.resolve(endpoint);
    if (persisted.owner !== owner.owner || persisted.profileId !== owner.profileId)
      throw Error('SESSION_OWNER_CONFLICT');
    return {bindings,owner,endpoint,file};
  }
  endpoint(session) {return this.sessionIdentity(session.id).endpoint;}
  namespaceFor(session) {
    const owner = this.bindings.resolve(this.endpoint(session));
    return {agentKind: 'deepseek-harness', profileId: owner.profileId};
  }
  currentEpisode(session) {return [...this.running.values()].find(s => s.sessionId === session.id)?.episodeId;}
  async desktop({sessionId, eventId, text, prompt}) {
    // Only the existing guarded desktop route invokes this with its server-side
    // local principal. Body-supplied owner/channel/alias is never accepted.
    const endpoint = {channel: 'desktop', subject: 'local-desktop', kind: 'private'};
    if (typeof eventId !== 'string' || !eventId.trim()) throw Error('STABLE_REQUEST_ID_REQUIRED');
    const identity = this.sessionIdentity(sessionId);
    const desktopOwner = identity.bindings.resolve(endpoint);
    if (identity.owner.owner !== desktopOwner.owner || identity.owner.profileId !== desktopOwner.profileId)
      throw Error('SESSION_OWNER_MISMATCH');
    const sessionFile = identity.file;
    if (!fs.existsSync(sessionFile)) {
      const fd = fs.openSync(sessionFile, 'wx', 0o600);
      try {fs.writeFileSync(fd, JSON.stringify({endpoint}));fs.fsyncSync(fd);} finally {fs.closeSync(fd);}
    }
    // Durable dispatch gate, separate from generation/capture and delivery.
    return this.store.transaction(JSON.stringify(['dispatch', endpoint.subject, eventId]), async (prior, save) => {
      const fingerprint = sha(JSON.stringify([this.bindings.digest, sessionId, text]));
      if (prior) {
        if (prior.fingerprint !== fingerprint || prior.phase !== 'queued') throw Error('DISPATCH_UNCERTAIN_OR_CONFLICT');
        return {queued: true, replay: true};
      }
      save({fingerprint, phase: 'dispatching'});
      await prompt();
      save({fingerprint, phase: 'queued'});
      return {queued: true, replay: false};
    });
  }
  previewKey(requestId) {return JSON.stringify(['active-preview','local-desktop',requestId]);}
  async activePreview({sessionId,requestId,text,prompt,signal}) {
    // Authentication belongs to the guarded route. Identity still comes ONLY
    // from the W2 confirmed native-session binding, never the source label.
    const identity=this.sessionIdentity(sessionId);
    const desktop=identity.bindings.resolve({channel:'desktop',subject:'local-desktop',kind:'private'});
    if(identity.owner.owner!==desktop.owner || identity.owner.profileId!==desktop.profileId) throw Error('SESSION_OWNER_MISMATCH');
    const bindingDigest=identity.bindings.digest;
    if([...this.previews.values()].some(p=>p.sessionId===sessionId)) throw Error('PREVIEW_SESSION_BUSY');
    return this.store.transaction(this.previewKey(requestId),async(prior,save)=>{
      const fingerprint=sha(JSON.stringify([bindingDigest,sessionId,text]));
      if(prior){
        if(prior.fingerprint!==fingerprint || prior.phase!=='ready') throw Error('PREVIEW_UNCERTAIN_OR_CONFLICT');
        return {...prior.result,replay:true};
      }
      if(signal?.aborted) throw Error('PREVIEW_ABORTED');
      save({phase:'awaiting',fingerprint});
      const pending={...defer(),sessionId,text};
      pending.promise.catch(()=>{});
      const deadline=defer();deadline.promise.catch(()=>{});
      const cancel=reason=>{pending.cancel?.();pending.reject(Error(reason));deadline.reject(Error(reason));};
      const aborted=()=>cancel('PREVIEW_ABORTED');
      this.previews.set(requestId,pending);
      const timer=setTimeout(()=>cancel('PREVIEW_TIMEOUT'),this.previewTimeoutMs);
      signal?.addEventListener('abort',aborted,{once:true});
      let ready=false;
      try{
        const [,result]=await Promise.race([
          Promise.all([this.desktop({sessionId,eventId:requestId,text,prompt}),pending.promise]),deadline.promise,
        ]);
        if(signal?.aborted || this.bindings.digest!==bindingDigest) throw Error('PREVIEW_BINDING_CHANGED_OR_ABORTED');
        const preview={requestId,sessionId,text:result.text,sourceIds:result.sources.map(s=>s.id),autoSend:false,replay:false};
        save({phase:'ready',fingerprint,result:preview});
        ready=true;
        return preview;
      }finally{
        if(!ready){pending.cancel?.();pending.reject(Error('PREVIEW_INCOMPLETE'));}
        clearTimeout(timer);signal?.removeEventListener('abort',aborted);this.previews.delete(requestId);
      }
    });
  }
  async beforeStep(payload, next) {
    const decision = await next(); // Preserve authoritative policy rejection.
    if (decision.kind !== 'enter' || payload.step !== 1) return decision;
    const session = payload.agent.session;
    const key = session.id + ':' + payload.turn;
    if (this.running.has(key)) return {kind: 'reject'};
    const admitted = decision.messages.filter(m => m.source?.kind === 'user');
    if (admitted.length !== 1 || !admitted[0].id) return {kind: 'reject'};
    const text = admitted[0].content.filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
    const requestId=admitted[0].source.rpcId;
    const preview=typeof requestId==='string'?this.previews.get(requestId):undefined;
    // A late/replayed preview after timeout or restart must not regenerate or
    // capture. There is deliberately no history lookup or automatic recovery.
    if(typeof requestId==='string' && fs.existsSync(this.store.file(this.previewKey(requestId))) &&
      (!preview || preview.sessionId!==session.id || preview.text!==text)) return {kind:'reject'};
    let endpoint;
    try {endpoint = this.endpoint(session);} catch {return {kind: 'reject'};}
    // DSH's persisted user-message id is the generation/capture identity. The
    // route request id only gates dispatch; it is not guessed from message text.
    const eventId = admitted[0].id;
    const started = defer(), answer = defer(), abort = new AbortController();
    const signal = AbortSignal.any([payload.signal, abort.signal]);
    // An abort/dispose may happen while recall is still pending.
    answer.promise.catch(() => {});
    const state = {started, answer, abort, signal, texts: new Map(), tools: new Map(), sessionId:session.id, done: null};
    const aborted = () => answer.reject(signal.reason);
    signal.addEventListener('abort', aborted, {once: true});
    this.running.set(key, state);
    state.done = this.continuity.reply({endpoint, eventId, text, signal,
      beforeRecall: this.applyFeedback ? namespace => this.applyFeedback(this.core, text, namespace,
        {canMutate: () => !signal.aborted}) : undefined,
      generate: async request => {
      signal.throwIfAborted();
      state.episodeId = request.episodeId;
      started.resolve({request});
      return answer.promise;
    }});
    // Observe all failures immediately; a repeated completed turn is rejected at
    // pre-step rather than asking the Agent to regenerate an already cached reply.
    state.done.then(result => started.resolve({cached: result}), error => started.resolve({error}));
    const release = () => {signal.removeEventListener('abort', aborted);if(this.running.get(key)===state)this.running.delete(key);};
    state.done.then(release, release);
    if(preview){
      preview.cancel=()=>{abort.abort(Error('PREVIEW_CANCELLED'));answer.reject(Error('PREVIEW_CANCELLED'));};
      state.done.then(preview.resolve,preview.reject);
    }
    let timer;
    const deadlineAt = Date.now() + this.recallTimeoutMs;
    const begin = await Promise.race([started.promise,new Promise(resolve=>{
      timer=setTimeout(()=>{
        const error=Object.assign(Error('MEMORY_DEADLINE'),{deadlineAt,timeoutMs:this.recallTimeoutMs});
        abort.abort(error);resolve({error});
      },this.recallTimeoutMs);
    })]);
    clearTimeout(timer);
    if (!begin.request || signal.aborted) {
      abort.abort(begin.error instanceof Error ? begin.error : Error('AGENT_NOT_ADMITTED'));
      answer.reject(signal.reason); answer.promise.catch(() => {});
      return {kind: 'reject'};
    }
    return { ...decision, messages: [...decision.messages,
      ...(begin.request.memoryContext ? [this.createRecallMessage(begin.request.memoryContext)] : [])] };
  }
  onSessionEvent(session, event) {
    const state = this.running.get(session.id + ':' + event.data?.turn);
    if (!state) return;
    if (event.type === 'assistant/message') {
      const message = event.data.message;
      if (message?.id) state.texts.set(message.id, (message.content ?? []).filter(c => c.type === 'text').map(c => c.text).join(''));
    }
    if (event.type === 'tool/call' && event.data.callId) {
      state.tools.set(event.data.callId,{name:event.data.name,toolCallId:event.data.callId,input:event.data.arguments,startedAt:event.time});
    }
    if (event.type === 'tool/result' && state.tools.has(event.data.callId)) {
      const tool=state.tools.get(event.data.callId);
      tool.output=(event.data.message?.content??[]).filter(c=>c.type==='text').map(c=>c.text).join('\n');
      tool.errorCode=event.data.error?.code;
      tool.endedAt=event.time;
    }
    if (event.type === 'turn/end') {
      if (event.data.reason?.kind !== 'completed') {state.abort.abort(Error('AGENT_ABNORMAL_END'));state.answer.reject(Error('AGENT_ABNORMAL_END'));}
      else state.answer.resolve({finish: 'stop', text: [...state.texts.values()].join('\n'),toolCalls:[...state.tools.values()]});
    }
  }
  async flush() {return Promise.all([...this.running.values()].map(s => s.done));}
  async dispose() {
    for(const preview of this.previews.values()){preview.cancel?.();preview.reject(Error('HOST_DISPOSED'));}
    for (const state of this.running.values()) {state.abort.abort(Error('HOST_DISPOSED'));state.answer.reject(Error('HOST_DISPOSED'));}
    await Promise.allSettled([...this.running.values()].map(s => s.done));
  }
}
