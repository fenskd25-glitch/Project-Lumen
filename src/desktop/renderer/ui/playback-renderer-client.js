import { GvaError } from './playback-errors.js'
// One existing polling client and one injected voice.js player. No new Audio.
export function createPlaybackRendererClient({fetchImpl=globalThis.fetch,play,storage=globalThis.sessionStorage,pollMs=1000,nextPath='/dsh-pet/sing-song/next',ackPath='/dsh-pet/sing-song/ack',releasePath='/dsh-pet/sing-song/release'}={}){
  if(typeof fetchImpl!=='function'||typeof play!=='function')throw new GvaError('CONFIG','playing','player required');
  let suspended=false,running=false,current=null,polling=false,lastError=null,stopReceipt=null;
  const clientId=globalThis.crypto.randomUUID();
  const storageKey='gva-playback-recovery-v1';
  const saveRecovery=(request,stopped)=>{storage?.setItem(storageKey,JSON.stringify({requestId:request.requestId,claimToken:request.claimToken,clientId,stopped}));};
  const clearRecovery=()=>storage?.removeItem(storageKey);
  let recovery=storage?.getItem(storageKey);recovery=recovery?JSON.parse(recovery):null;
  const headers={'Content-Type':'application/json','X-GVA-Client':clientId};
  async function send(path,body){
    const response=await fetchImpl(path,{method:'POST',credentials:'same-origin',headers,body:JSON.stringify(body),keepalive:true});
    if(!response.ok)throw Error('HOST_REJECTED_'+response.status);return response;
  }
  const ack=(job,value)=>send(ackPath,{requestId:job.request.requestId,claimToken:job.request.claimToken,...value});
  async function releaseStopped(job){
    saveRecovery(job.request,true);
    stopReceipt=job;
    await send(releasePath,{requestId:job.request.requestId,claimToken:job.request.claimToken,stopped:true});
    if(stopReceipt===job)stopReceipt=null;
    clearRecovery();
  }
  function begin(request){
    if(current)throw Error('LOCAL_PLAYER_BUSY');
    const ttl=request.deadlineAt-Date.now();if(!Number.isFinite(ttl)||ttl<=0)throw Error('INVALID_DEADLINE');
    const job={request,abort:new AbortController(),controls:null,managedStop:false};current=job;
    saveRecovery(request,false);
    const timeout=setTimeout(()=>job.abort.abort(),ttl);
    job.done=(async()=>{
      try{
        const payload=request.type==='local-stream'?{...request,streamUrl:'/dsh-pet/sing-song/stream/'+request.requestId+'?token='+request.claimToken}:request;
        await play(payload,{signal:job.abort.signal,onStarted:()=>{job.startedAck=ack(job,{ok:true,phase:'playing'});return job.startedAck;},registerControls:value=>{job.controls=value}});
        if(!job.managedStop){if(job.abort.signal.aborted||!job.startedAck)throw Error('PLAYBACK_UNCONFIRMED');await job.startedAck;await ack(job,{ok:true,phase:'ended'});clearRecovery();}
      }catch(error){
        lastError=error.message;
        const diagnostic={...error.playbackDiagnostic};
        if(request.type==='local-stream'&&!job.managedStop){
          // Failure-only HEAD probe: no song body, URL or capability is logged.
          // This observes a later response, not the original media GET status.
          try{const response=await fetchImpl('/dsh-pet/sing-song/stream/'+request.requestId+'?token='+request.claimToken,{method:'HEAD',credentials:'same-origin',signal:AbortSignal.timeout(1500)});
            diagnostic.httpProbeStatus=response.status;diagnostic.httpProbeContentType=response.headers?.get?.('content-type');diagnostic.streamError=response.headers?.get?.('x-gva-stream-error');
          }catch(probeError){diagnostic.httpProbeError=probeError.name==='TimeoutError'?'TIMEOUT':'NETWORK_ERROR';}
        }
        // play() settles only after the shared player's cleanup. Preserve the
        // stopped receipt if delivery fails; a primary switch cannot erase it.
        if(!job.managedStop)try{saveRecovery(job.request,true);await ack(job,{ok:false,phase:'failed',stopped:true,error:error.message,diagnostic});clearRecovery();}
        catch(ackError){lastError=ackError.message;try{await releaseStopped(job)}catch(releaseError){lastError=releaseError.message;}}
      }
      finally{clearTimeout(timeout);if(current===job)current=null;}
    })();
  }
  async function stopJob(job){job.managedStop=true;job.abort.abort();await job.done;}
  function prepareForPageHide(){
    if(!current)return true;
    const job=current;
    try{
      if(job.controls?.stopAndConfirm?.()!==true)return false;
      job.managedStop=true;saveRecovery(job.request,true);stopReceipt=job;
      return true;
    }catch(error){lastError=error.message;return false;}
  }
  async function reconcile(){
    if(!recovery)return {kind:'none'};
    const response=await fetchImpl(recovery.stopped===true?releasePath:'/dsh-pet/sing-song/reconcile',{
      method:'POST',credentials:'same-origin',headers:{...headers,'X-GVA-Client':recovery.clientId},
      body:JSON.stringify({requestId:recovery.requestId,claimToken:recovery.claimToken,stopped:recovery.stopped===true})
    });
    if(!response.ok)throw Error('RECOVERY_REJECTED');
    const result=await response.json();
    if(recovery.stopped===true||result.kind==='absent'){clearRecovery();recovery=null;}
    return result;
  }
  async function pollOnce(){
    if(polling||suspended)return false;polling=true;
    try{
      if(recovery){await reconcile();return false;}
      if(stopReceipt){await releaseStopped(stopReceipt);return false;}
      const response=await fetchImpl(nextPath,{method:'GET',credentials:'same-origin',headers:{'X-GVA-Client':clientId,...(current?{'X-GVA-Active-Request':current.request.requestId,'X-GVA-Active-Token':current.request.claimToken}:{})}});
      if(!response.ok&&response.status!==204)throw Error('POLL_REJECTED_'+response.status);
      if(response.status===204)return false;
      const request=await response.json();
      if(!request.requestId||!request.claimToken)throw Error('INVALID_HOST_REQUEST');
      if(request.kind==='play'){
        if(suspended){await releaseStopped({request});return false;}
        if(!Number.isFinite(request.deadlineAt)||request.deadlineAt<=Date.now()){
          // Nothing was handed to Audio, so a stopped receipt is truthful.
          await releaseStopped({request});lastError='INVALID_DEADLINE';return false;
        }
        begin(request);return true;
      }
      const job=current;
      if(!job||job.request.requestId!==request.requestId||job.request.claimToken!==request.claimToken)throw Error('ACTIVE_REQUEST_MISMATCH');
      if(request.kind==='cancel'){
        await stopJob(job);await releaseStopped(job);return true;
      }
      if(request.kind!=='control')return false;
      const command=request.control;if(!command?.id)throw Error('INVALID_CONTROL');
      try{
        if(command.action==='stop'){await stopJob(job);saveRecovery(job.request,true);await ack(job,{ok:true,phase:'stopped',stopped:true,controlId:command.id});clearRecovery();}
        else{
          if(!job.controls||!['pause','resume'].includes(command.action))throw Error('CONTROL_UNAVAILABLE');
          await job.controls[command.action]();await ack(job,{ok:true,phase:command.action==='pause'?'paused':'playing',controlId:command.id});
        }
      }catch(error){await stopJob(job);await ack(job,{ok:false,phase:'failed',stopped:true,error:error.message});lastError=error.message;}
      return true;
    }finally{polling=false;}
  }
  async function start(){if(running)return;running=true;while(running){try{await pollOnce()}catch(error){lastError=error.message;if(current){const job=current;await stopJob(job);try{await releaseStopped(job)}catch{}}}if(running)await new Promise(resolve=>setTimeout(resolve,pollMs));}}
  async function cancelCurrent(){if(!current){if(stopReceipt)await releaseStopped(stopReceipt);return false;}const job=current;await stopJob(job);await releaseStopped(job);return true;}
  async function stop(){running=false;await cancelCurrent();}
  return {start,stop,suspend:()=>{suspended=true;return cancelCurrent()},resume:()=>{suspended=false},pollOnce,cancelCurrent,reconcile,prepareForPageHide,isBusy:()=>!!current,error:()=>lastError,whenIdle:()=>current?.done||Promise.resolve()};
}
