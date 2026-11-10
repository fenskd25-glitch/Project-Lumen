import { randomBytes, randomUUID, createHash } from 'node:crypto'
import { GvaError } from '../renderer/ui/playback-errors.js'

const DEFAULT_MAX_BYTES = 32 * 1024 * 1024
const DEFAULT_TIMEOUT_MS = 30000
const DEFAULT_CLAIM_TIMEOUT_MS = 30000
const DEFAULT_MAX_PENDING = 4

function validatePayload(payload, maxBytes) {
  if (!payload || payload.mimeType !== 'audio/wav') {
    throw new GvaError('INVALID_PAYLOAD', 'playing', 'playback payload must be audio/wav')
  }
  const value = String(payload.audioBase64 || '')
  if (!value || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) {
    throw new GvaError('INVALID_PAYLOAD', 'playing', 'audioBase64 is not valid base64')
  }
  const bytes = Buffer.from(value, 'base64')
  if (bytes.length === 0 || bytes.length > maxBytes) {
    throw new GvaError('INVALID_PAYLOAD', 'playing', `audio payload must be between 1 and ${maxBytes} bytes`)
  }
  if (bytes.subarray(0, 4).toString('ascii') !== 'RIFF' || bytes.subarray(8, 12).toString('ascii') !== 'WAVE') {
    throw new GvaError('INVALID_PAYLOAD', 'playing', 'audio payload is not a WAV file')
  }
  return {
    audioBase64: value,
    mimeType: 'audio/wav',
    byteLength: bytes.length,
    duration: payload.duration ?? null,
    sampleRate: payload.sampleRate ?? null,
    channels: payload.channels ?? null,
  }
}

/**
 * Host-side one-time playback queue. The owner session is assigned by the host
 * tool, never by the renderer or model. A request can be claimed once, and only
 * a matching claim token can settle it.
 */
export function createPlaybackBroker({timeoutMs=30000,claimTimeoutMs=30000,musicTimeoutMs=20*60*1000,controlTimeoutMs=15000,maxBytes=DEFAULT_MAX_BYTES}={}) {
  const pending=new Map(),history=new Map(),stoppedClaims=new Map();let lease=null,closed=false;
  const fail=(code)=>{throw new GvaError(code,'playing',code)};
  const key=(owner,job)=>JSON.stringify([owner,job]);
  const safeMessage=value=>String(value||'playback failed').replace(/(?:https?:\/\/|file:\/\/|\/dsh-pet\/)\S+/gi,'[audio-source]').replace(/(?:[A-Za-z]:[\\/])[^\r\n]*/g,'[local-path]').replace(/(?:token|authorization|api[_-]?key|cookie)\s*[=:]\s*\S+/gi,'[redacted]').replace(/[\r\n]/g,' ').slice(0,180);
  function safeDiagnostic(value,message){
    const d={message:safeMessage(message)};if(!value||typeof value!=='object')return d;
    if(['source-reference','audio-src','audio-play','audio-decode','audio-network','audio-source','audio-playback'].includes(value.stage))d.stage=value.stage;
    if(['NotAllowedError','NotSupportedError','SecurityError','AbortError','InvalidStateError','NetworkError','MediaError','Error'].includes(value.errorName))d.errorName=value.errorName;
    for(const [k,max]of [['mediaErrorCode',4],['networkState',3],['readyState',4],['httpProbeStatus',599]])if(Number.isInteger(value[k])&&value[k]>=0&&value[k]<=max)d[k]=value[k];
    const mime=typeof value.httpProbeContentType==='string'?value.httpProbeContentType.split(';')[0]:null;
    if(['audio/flac','audio/wav','audio/mpeg','audio/ogg','text/html','application/json'].includes(mime))d.httpProbeContentType=mime;
    if(['SESSION_REQUIRED','STREAM_CLAIM_REJECTED','SOURCE_READ_FAILED','SOURCE_ACCESS_DENIED','SOURCE_NOT_FOUND','SOURCE_REFERENCE_INVALID','INVALID_RANGE','STREAM_READ_FAILED','STREAM_LIMIT'].includes(value.streamError))d.streamError=value.streamError;
    if(['TIMEOUT','NETWORK_ERROR'].includes(value.httpProbeError))d.httpProbeError=value.httpProbeError;
    return d;
  }
  function reserve({ownerSessionId,jobId,kind='sing_song',replaceTts=false}) {
    if(closed)fail('BROKER_CLOSED');if(!ownerSessionId||!jobId)fail('SESSION_REQUIRED');
    if(lease){
      if(lease.owner===ownerSessionId&&lease.job===jobId&&lease.kind===kind)return lease;
      if(!(replaceTts&&kind==='tts'&&lease.kind==='tts'&&lease.owner===ownerSessionId&&!pending.size))fail('BUSY');
    }
    lease={id:randomUUID(),owner:ownerSessionId,job:jobId,kind};return lease;
  }
  function releaseReservation(id){if(lease?.id!==id||pending.size)return false;lease=null;return true;}
  function cleanup(r){
    clearTimeout(r.timer);clearTimeout(r.control?.timer);pending.delete(r.requestId);
    if(r.claimToken)stoppedClaims.set(r.requestId,{claimToken:r.claimToken,clientId:r.clientId});
    if(lease?.id===r.leaseId)lease=null;
  }
  function record(r,state,error){
    try{
      r.observe?.({state,requestId:r.requestId,jobId:r.jobId,owner:r.owner,claimToken:r.claimToken,clientId:r.clientId??null,handoff:r.claimToken?'claimed':'not-exposed',code:error?.code??null,...(error?.diagnostic?{diagnostic:error.diagnostic}:{})});
      return true;
    }catch(cause){
      clearTimeout(r.timer);r.state='uncertain';r.persistenceError=cause;
      if(r.control){clearTimeout(r.control.timer);r.control.reject(cause);r.control=null;}
      if(!r.settled){r.settled=true;r.reject(cause);}
      return false;
    }
  }
  function settle(r,error,proofStopped=true){
    if(!record(r,proofStopped?(error?(error.code==='CANCELLED'?'cancelled':'failed'):'ended'):'uncertain',error)){
      // Audio occupancy is distinct from result durability. A verified stop
      // releases audio resources but NEVER resolves the task as successful.
      if(proofStopped)cleanup(r);return false;
    }
    if(!r.settled){r.settled=true;r.error=error||null;if(error)r.reject(error);else r.resolve({played:true,status:'completed',requestId:r.requestId});}
    if(r.control){clearTimeout(r.control.timer);r.control.reject(error||new Error('TASK_ENDED'));r.control=null;}
    if(proofStopped){r.state=error?'failed':'ended';cleanup(r);}else{clearTimeout(r.timer);r.state='uncertain';}
    return true;
  }
  function submit({ownerSessionId,jobId,requestId,payload,observe,kind=payload?.type==='local-stream'?'play_music':'sing_song'}={}){
    if(!ownerSessionId||!jobId)fail('SESSION_REQUIRED');
    const jobKey=key(ownerSessionId,jobId),fingerprint=createHash('sha256').update(JSON.stringify([kind,payload])).digest('hex');
    if(history.has(jobKey)){const old=history.get(jobKey);if(old.fingerprint!==fingerprint)fail('REQUEST_CONFLICT');return old.ticket;}
    if(history.size>=1000)fail('REQUEST_HISTORY_FULL');
    let normalized;
    if(payload?.type==='local-stream'){
      if(!/^[a-f0-9-]{36}$/.test(payload.fileRef||'')||!['audio/flac','audio/ogg','audio/mpeg','audio/wav'].includes(payload.mimeType))fail('INVALID_PAYLOAD');
      if(Object.keys(payload).some(k=>!['type','fileRef','mimeType'].includes(k)))fail('INVALID_PAYLOAD');
      normalized={...payload};
    }else normalized={type:'wav',...validatePayload(payload,maxBytes)};
    const held=reserve({ownerSessionId,jobId,kind});
    let resolve,reject;const done=new Promise((a,b)=>{resolve=a;reject=b});void done.catch(()=>{});
    const r={requestId:requestId||randomUUID(),jobId,owner:ownerSessionId,kind,payload:normalized,leaseId:held.id,state:'pending',expiresAt:Date.now()+timeoutMs,resolve,reject,done,settled:false,control:null,claimToken:null,observe};
    const ticket={requestId:r.requestId,jobId,done};history.set(jobKey,{ticket,fingerprint});pending.set(r.requestId,r);
    if(!record(r,'queued'))fail('STATE_PERSIST_FAILED');
    r.timer=setTimeout(()=>settle(r,new GvaError('PLAYBACK_TIMEOUT','playing','unclaimed timeout'),true),timeoutMs);
    return ticket;
  }
  function match(owner,id,token){const r=pending.get(id);if(!r)fail('LATE_ACK');if(r.owner!==owner||!token||r.claimToken!==token)fail('ACK_MISMATCH');return r;}
  function claim(owner,clientId){
    if(closed||!owner||typeof clientId!=='string'||clientId.length<16)return null;
    const r=[...pending.values()].find(v=>v.owner===owner);if(!r)return null;
    if(r.state==='pending'){
      if(Date.now()>=r.expiresAt){settle(r,new GvaError('PLAYBACK_TIMEOUT','playing','unclaimed timeout'),true);return null;}
      r.state='claimed';r.clientId=clientId;r.claimToken=randomBytes(18).toString('hex');clearTimeout(r.timer);
      if(!record(r,'claimed'))fail('STATE_PERSIST_FAILED');
      const lifetime=r.kind==='play_music'?musicTimeoutMs:claimTimeoutMs;r.deadlineAt=Date.now()+lifetime;
      r.timer=setTimeout(()=>settle(r,new GvaError('PLAYBACK_TIMEOUT','playing','claimed timeout: stop confirmation required'),false),lifetime);
      return {kind:'play',requestId:r.requestId,jobId:r.jobId,claimToken:r.claimToken,deadlineAt:r.deadlineAt,...r.payload};
    }
    if(r.clientId!==clientId)return null;
    return {kind:r.state==='uncertain'?'cancel':r.control?'control':'heartbeat',requestId:r.requestId,claimToken:r.claimToken,deadlineAt:r.deadlineAt,state:r.state,control:r.control?{id:r.control.id,action:r.control.action}:null};
  }
  function ack({ownerSessionId,requestId,claimToken,clientId,ok,phase,controlId,error,stopped,diagnostic}={}){
    const r=match(ownerSessionId,requestId,claimToken);
    if(r.clientId!==clientId)fail('ACK_MISMATCH');
    if(r.state==='uncertain'){
      if(!['stopped','failed'].includes(phase)||stopped!==true)fail('LATE_ACK');
      if(!record(r,'failed',r.error||new GvaError('CANCELLED','playing','stopped after uncertainty'))){cleanup(r);fail('STATE_PERSIST_FAILED');}
      r.state='failed';cleanup(r);return {ok:false,status:'stopped'};
    }
    if(ok!==true){const cause=new GvaError('PLAYBACK_FAILED','playing',safeMessage(error));cause.diagnostic=safeDiagnostic(diagnostic,error);if(!settle(r,cause,stopped===true))fail('STATE_PERSIST_FAILED');return {ok:false};}
    if(phase==='ended'){
      if(r.state!=='playing')fail('ACK_MISMATCH');if(!settle(r,null,true))fail('STATE_PERSIST_FAILED');return {ok:true,status:'completed'};
    }
    if(phase==='playing'&&!controlId&&r.state==='claimed'){if(!record(r,'playing'))fail('STATE_PERSIST_FAILED');r.state='playing';return {ok:true,status:'playing'};}
    if(!r.control||r.control.id!==controlId)fail('ACK_MISMATCH');
    const expected={pause:'paused',resume:'playing',stop:'stopped'}[r.control.action];if(phase!==expected)fail('ACK_MISMATCH');
    if(phase==='stopped'&&stopped!==true)fail('STOP_UNCONFIRMED');
    if(phase!=='stopped'&&!record(r,phase))fail('STATE_PERSIST_FAILED');
    const command=r.control;clearTimeout(command.timer);r.control=null;r.state=phase;
    if(phase==='stopped'&&!settle(r,new GvaError('CANCELLED','playing','stopped with acknowledgement'),true)){
      command.reject(new GvaError('STATE_PERSIST_FAILED','playing','stop result not persisted'));fail('STATE_PERSIST_FAILED');
    }
    command.resolve({status:phase,requestId});
    return {ok:true,status:phase};
  }
  function control(owner,id,action){
    const r=pending.get(id);if(!r||r.owner!==owner||!['pause','resume','stop'].includes(action))fail('CONTROL_REJECTED');
    if(r.control||r.state==='uncertain')fail('CONTROL_PENDING');
    if(action==='pause'&&r.state!=='playing'||action==='resume'&&r.state!=='paused')fail('CONTROL_REJECTED');
    if(r.state==='pending'&&action==='stop'){if(!settle(r,new GvaError('CANCELLED','playing','cancelled before claim'),true))fail('STATE_PERSIST_FAILED');return {done:Promise.resolve({status:'stopped',requestId:id})};}
    let resolve,reject;const done=new Promise((a,b)=>{resolve=a;reject=b});void done.catch(()=>{});
    r.control={id:randomUUID(),action,resolve,reject};r.control.timer=setTimeout(()=>settle(r,new GvaError('CONTROL_TIMEOUT','playing','stop confirmation required'),false),controlTimeoutMs);
    if(action==='stop'){if(!record(r,'stopping'))fail('STATE_PERSIST_FAILED');r.state='stopping';}
    return {controlId:r.control.id,done};
  }
  function cancel(owner,id=null){let count=0;for(const r of pending.values()){if(r.owner!==owner||id&&r.requestId!==id)continue;if(r.state==='pending'){settle(r,new GvaError('CANCELLED','playing','cancelled before claim'),true);}else if(r.state!=='uncertain'&&!r.control){control(owner,r.requestId,'stop');}count++;}return count;}
  function release(input){
    if(typeof input==='string')return cancel(input);
    // A stop receipt may outlive the current primary session. Its capability
    // permits only releasing this exact claim, never reading/controlling it.
    const r=pending.get(input.requestId);
    if(!r){
      const stopped=stoppedClaims.get(input.requestId);
      if(!stopped)fail('LATE_ACK');
      if(stopped.claimToken!==input.claimToken||stopped.clientId!==input.clientId)fail('ACK_MISMATCH');
      if(input.stopped!==true)fail('STOP_UNCONFIRMED');
      return 0;
    }
    if(!input.claimToken||r.claimToken!==input.claimToken)fail('ACK_MISMATCH');
    if(r.clientId!==input.clientId)fail('ACK_MISMATCH');
    if(input.stopped!==true)fail('STOP_UNCONFIRMED');
    if(!settle(r,r.error||new GvaError('CANCELLED','playing','page released after player stopped'),true))fail('STATE_PERSIST_FAILED');return 1;
  }
  function reconcilePrimary(owner,clientId,requestId,token){
    for(const r of pending.values()){
      if(r.owner===owner)continue;
      if(r.state==='pending')settle(r,new GvaError('SESSION_CHANGED','playing','unclaimed session changed'),true);
      else if(r.state!=='uncertain')settle(r,new GvaError('SESSION_CHANGED','playing','claimed session changed: stop confirmation required'),false);
    }
    if(!requestId)return null;
    const r=pending.get(requestId);
    if(!r||r.clientId!==clientId||!token||r.claimToken!==token)fail('ACK_MISMATCH');
    if(r.owner!==owner)return {kind:'cancel',requestId:r.requestId,claimToken:r.claimToken,reason:'SESSION_CHANGED'};
    return null;
  }
  function streamPermit(owner,id,token){const r=match(owner,id,token);if(!['claimed','playing','paused'].includes(r.state)||r.payload.type!=='local-stream')fail('STREAM_REFUSED');return r.payload.fileRef;}
  function restoreUncertain(snapshot,observe){
    if(pending.size||lease)fail('BUSY');
    const held=reserve({ownerSessionId:snapshot.owner,jobId:snapshot.jobId,kind:'play_music'});
    const r={...snapshot,kind:'play_music',jobId:snapshot.jobId,owner:snapshot.owner,state:'uncertain',leaseId:held.id,observe,settled:true,control:null,resolve(){},reject(){},payload:null};
    r.requestId ||= randomUUID();pending.set(r.requestId,r);record(r,'uncertain');
    return r.requestId;
  }
  function reconcileClaim({requestId,claimToken,clientId}){
    const r=pending.get(requestId);
    if(!r)return {kind:'absent'};
    if(!claimToken||r.claimToken!==claimToken||r.clientId!==clientId)fail('ACK_MISMATCH');
    if(r.state!=='uncertain')settle(r,new GvaError('PAGE_RECONNECTED','playing','old page stop proof required'),false);
    return {kind:'blocked',requestId:r.requestId,state:'uncertain',stopProofRequired:true};
  }
  return {submit,claim,ack,cancel,release,control,reserve,releaseReservation,streamPermit,reconcilePrimary,restoreUncertain,reconcileClaim,
    close(){closed=true;for(const r of pending.values())settle(r,new GvaError('CANCELLED','playing','broker closed'),r.state==='pending');if(!pending.size)lease=null;},
    pendingCount:()=>pending.size,stateOf:id=>pending.get(id)?.state||null,
    inspect:()=>({busy:!!lease,kind:lease?.kind||null,owner:lease?.owner||null,requestId:[...pending.keys()][0]||null,uncertain:[...pending.values()].some(r=>r.state==='uncertain')})};
}
