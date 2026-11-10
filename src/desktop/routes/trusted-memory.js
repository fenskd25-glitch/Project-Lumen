import {randomUUID} from 'node:crypto'
// Finite diagnostic codes only: never return raw exception text or stack.
const observationErrors=new Set(['PRIMARY_SESSION_REQUIRED','NATIVE_SESSION_REQUIRED','MEMORY_SESSION_BUSY','TRUSTED_PRIVATE_SOURCE_REQUIRED','CREDENTIAL_PROVIDER_REQUIRED','INSTALLED_NATIVE_FFI_REQUIRED','LOCAL_PRINCIPAL_NOT_INITIALIZED','INITIALIZATION_UNCERTAIN','INITIALIZATION_CHANGED','PRINCIPAL_CREDENTIAL_MISSING_OR_INVALID','PRINCIPAL_CREDENTIAL_INVALID','PRINCIPAL_CREDENTIAL_CONFLICT','PROTECTED_STORAGE_REQUIRED','PRIVATE_INSTALLATION_CHILD_REQUIRED','TRUSTED_CHARACTER_REQUIRED'])
// Every call is registered through the existing fail-closed guard.route.
export function registerTrustedMemoryRoutes({route,ctx,json,bridge}) {
  route('exact','/dsh-pet/g04-memory',async(req,res)=>{
    const respond=(code,value)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(value))}
    let service
    try {service=ctx.get?.('g04TrustedMemory')??ctx.g04TrustedMemory} catch {}
    if(!service)return respond(503,{ok:false,error:'G04_MEMORY_SERVICE_UNAVAILABLE'})
    let phase='request',confirmationId,confirmationStart
    const trace=(stage,details={})=>console.info('[g04-confirmation]',JSON.stringify({version:1,correlationId:confirmationId,at:new Date().toISOString(),stage,elapsedMs:Date.now()-confirmationStart,...details}))
    try {
      if(req.method==='GET'){
        phase='read-observations'
        const observations=await service.readObservedSources()
        let sharingAuthorization={readState:'read_unavailable',enabled:false}
        try{sharingAuthorization=await service.sharingAuthorizationStatus()}catch{}
        let memory={state:'read_unavailable'},capture={state:'read_unavailable',reason:'AUXILIARY_CAPTURE_UNAVAILABLE'}
        try{const value=service.status();memory=Object.fromEntries(['loaded','registrationAvailable','memoryHooks','bindingsPresent','sharingEnabled','sharingScope','desktopMemoryEnabled','nativeDshMemoryEnabled','observedSessionCount'].filter(k=>typeof value[k]==='boolean'||typeof value[k]==='number'&&Number.isFinite(value[k])||k==='sharingScope'&&['im-private','desktop-weixin-private'].includes(value[k])).map(k=>[k,value[k]]))}catch{}
        try{const value=await service.identityCaptureStatus();capture={state:'available',...Object.fromEntries(['loaded','active','timerActive','attachCount','observations','events'].filter(k=>typeof value[k]==='boolean'||Number.isSafeInteger(value[k])&&value[k]>=0).map(k=>[k,value[k]]))}}catch{}
        const available=observations.state!=='read_unavailable'
        return respond(available?200:503,{ok:available,memory,observations,capture,sharingAuthorization})
      }
      if(req.method!=='POST')return respond(405,{ok:false,error:'METHOD_NOT_ALLOWED'})
      const body=await json(req,res);if(!body)return
      if(body.action==='verify-recovery'){
        if(typeof service.verifyRecovery!=='function')return respond(503,{ok:false,error:'G04_RECOVERY_VERIFICATION_UNAVAILABLE'})
        const result=await service.verifyRecovery(body)
        return respond(result.http,result.value)
      }
      if(Object.keys(body).some(key=>key!=='action'))return respond(400,{ok:false,error:'CLIENT_IDENTITY_FIELDS_REFUSED'})
      let result
      if(body.action==='capture-start')result=await service.startIdentityCapture()
      else if(body.action==='capture-stop')result=await service.stopIdentityCapture()
      else if(body.action==='observe-desktop'){
        phase='resolve-primary'
        const primary=await bridge.resolvePrimary();if(!primary)throw Error('PRIMARY_SESSION_REQUIRED')
        phase='observe-desktop'
        result=await service.observeDesktop(primary,'local-observation-'+randomUUID())
      } else if(body.action==='register'){
        const registered=await service.registerObserved()
        result={trustedBound:registered.trustedBound,receipt:registered.receipt}
      } else if(body.action==='enable-sharing'){
        phase='enable-sharing';confirmationId=randomUUID();confirmationStart=Date.now()
        const cancellation=new AbortController(),onAbort=()=>cancellation.abort(),onClose=()=>{if(!res.writableEnded)onAbort()}
        req.on('aborted',onAbort);res.on('close',onClose)
        try{trace('authenticated_request');if(req.aborted)cancellation.abort();result=await service.enableSharing({correlationId:confirmationId,signal:cancellation.signal})}
        finally{req.removeListener('aborted',onAbort);res.removeListener('close',onClose)}
      }
      else if(body.action==='disable-sharing')result=await service.disableSharing()
      else return respond(400,{ok:false,error:'ACTION_REFUSED'})
      if(confirmationId)try{trace('http_mapped',{http:200})}catch{}
      respond(200,{ok:true,result})
    }catch(error){
      if(confirmationId){
        const allowed=['INTERACTIVE_WINDOWS_SESSION_REQUIRED','CONFIRMATION_SCOPE_REFUSED','CONFIRMATION_SCOPE_TOO_LARGE','LOCAL_CONFIRMATION_TIMEOUT','LOCAL_CONFIRMATION_UNAVAILABLE','LOCAL_CONFIRMATION_RESPONSE_LIMIT','LOCAL_CONFIRMATION_RESULT_INVALID','LOCAL_CONFIRMATION_CANCELLED','LOCAL_CONFIRMATION_DIAGNOSTIC_UNAVAILABLE','AUTHORIZATION_CHANGE_BUSY','AUTHORIZATION_OPERATION_CANCELLED','EXPLICIT_SHARING_CONFIRMATION_REQUIRED','SHARING_PRINCIPAL_UNAVAILABLE','SHARING_OWNER_MISMATCH','SHARING_ENDPOINT_MISMATCH','SHARING_CONTEXT_CHANGED','SHARING_DESKTOP_ANCHOR_REQUIRED']
        try{trace('http_mapped',{http:409,reason:allowed.includes(error?.message)?error.message:'UNCLASSIFIED_FAILURE',errorType:error instanceof TypeError?'TypeError':'Error'})}catch{}
      }
      if(phase==='read-observations'){
        const reason=['CONFIRMED_OWNER_REQUIRED','ORIGINAL_DSH_ANCHOR_REQUIRED','TRUSTED_PRINCIPAL_UNAVAILABLE','OBSERVATION_SCOPE_CHANGED'].includes(error?.message)?error.message:'SOURCE_READ_UNAVAILABLE'
        return respond(['CONFIRMED_OWNER_REQUIRED','ORIGINAL_DSH_ANCHOR_REQUIRED'].includes(reason)?403:503,{ok:false,error:'G04_OBSERVATION_REFUSED',reason})
      }
      if(phase==='resolve-primary'||phase==='observe-desktop'){
        const reason=observationErrors.has(error?.message)?error.message:/^DPAPI_OPERATION_REFUSED_\d+$/.test(error?.message??'')?'PRINCIPAL_DECRYPTION_REFUSED':'INTERNAL_FAILURE'
        return respond(409,{ok:false,error:'G04_OPERATION_REFUSED',phase,reason})
      }
      respond(409,{ok:false,error:'G04_OPERATION_REFUSED'})
    }
  })
}
