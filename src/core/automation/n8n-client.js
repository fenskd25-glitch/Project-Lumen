import { validateConfig } from './config.js'
import { normalizedResponse } from './schema.js'
import { fail } from '../workflow/schema.js'
/** Fixed approved webhooks only; synchronous completion contract, no generic REST proxy. */
export function createN8nBridge({config,request=fetch,env=process.env}={}){
  const trusted=validateConfig(config)
  async function json(url,{method,body,authEnv,signal}){
    const c=new AbortController(),timer=setTimeout(()=>c.abort(),trusted.timeoutMs)
    try{
      const headers={'Content-Type':'application/json','Accept':'application/json'}
      if(authEnv){if(!env[authEnv]||/[\r\n]/.test(env[authEnv]))fail('n8n_auth_unavailable');headers['X-Automation-Token']=env[authEnv]}
      const r=await request(url,{method,headers,body,redirect:'error',signal:signal?AbortSignal.any([signal,c.signal]):c.signal})
      try{
        if(!r.ok)fail(r.status===503?'n8n_unavailable':'n8n_http_error')
        if(!/^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')||''))fail('n8n_invalid_response')
        if(Number(r.headers.get('content-length'))>8192)fail('n8n_response_too_large')
        const reader=r.body.getReader();let length=0;const parts=[]
        try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>8192)fail('n8n_response_too_large');parts.push(value)}}finally{await reader.cancel().catch(()=>{})}
        try{return JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{fail('n8n_invalid_response')}
      }finally{if(r.body&&!r.body.locked)await r.body.cancel().catch(()=>{})}
    }catch(e){if(e.reason)throw e;if(signal?.aborted)fail('automation_stopped');if(c.signal.aborted)fail('n8n_timeout');fail('n8n_unavailable')}
    finally{clearTimeout(timer)}
  }
  return Object.freeze({
    async health(signal){try{const b=await json(trusted.endpoint+'/healthz',{method:'GET',signal});return {reachable:b?.status==='ok'}}catch{return{reachable:false}}},
    async invoke(workflowKey,{taskId,executionId,message},signal){
      if(!Object.hasOwn(trusted.workflows,workflowKey))fail('workflow_not_approved')
      const w=trusted.workflows[workflowKey];if(!['read_only','safe_local'].includes(w.riskLevel))fail('action_not_allowed_in_mvp')
      const result=await json(trusted.endpoint+w.webhookPath,{method:'POST',body:JSON.stringify({taskId,executionId,message}),authEnv:w.authEnv,signal})
      try{return normalizedResponse(result)}catch{fail('n8n_invalid_response')}
    },
  })
}
