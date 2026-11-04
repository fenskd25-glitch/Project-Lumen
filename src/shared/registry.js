import {randomUUID} from 'node:crypto'
import {validateToolContract,validateData,toolError,toolResource} from './contract.js'
import {createToolAdapter} from './adapter.js'

export function createToolRegistry({now=Date.now}={}) {
  const entries=new Map();let dispatch=null
  const failure=(source,error)=>({success:false,data:null,source:typeof source==='string'&&entries.has(source)?source:null,timestamp:now(),error})
  async function executeAuthorized(id,input,{signal,authorized,expiresAt}) {
    const entry=entries.get(id)
    if(!entry)return failure(id,'tool_not_found')
    if(!authorized())return failure(id,'tool_not_authorized')
    if(signal.aborted)return failure(id,'tool_cancelled')
    const {contract,adapter}=entry
    let clean
    try { clean=validateData(contract.inputSchema,input,8192,'tool_input_invalid');if(!contract.resourceScope.allowed.includes(toolResource(contract,clean)))return failure(id,'tool_resource_denied') }
    catch { return failure(id,'tool_input_invalid') }
    const controller=new AbortController();let timer,abort
    try {
      const work=async()=>{
        if(await adapter.validate(structuredClone(clean))!==true)throw toolError('tool_input_invalid')
        controller.signal.throwIfAborted()
        if(!authorized())throw toolError('tool_not_authorized')
        const raw=await adapter.execute(clean,{signal:controller.signal})
        controller.signal.throwIfAborted()
        if(!authorized())throw toolError('tool_not_authorized')
        const data=validateData(contract.resultSchema,await adapter.normalizeResult(raw),32768,'tool_result_invalid')
        controller.signal.throwIfAborted()
        if(!authorized())throw toolError('tool_not_authorized')
        return {success:true,data,source:id,timestamp:now(),error:null}
      }
      const interrupted=new Promise((_,reject)=>{
        abort=()=>{controller.abort();reject(toolError('tool_cancelled'))}
        signal.addEventListener('abort',abort,{once:true})
        const remaining=Math.max(0,expiresAt-now()),timeout=Math.min(contract.timeoutMs,remaining)
        timer=setTimeout(()=>{controller.abort();reject(toolError(remaining<=contract.timeoutMs?'tool_not_authorized':'tool_timeout'))},timeout)
      })
      return await Promise.race([interrupted,work()])
    } catch(error) {
      return failure(id,['tool_input_invalid','tool_result_invalid','tool_not_authorized','tool_timeout','tool_cancelled'].includes(error.reason)?error.reason:'tool_adapter_failed')
    } finally { clearTimeout(timer);signal.removeEventListener('abort',abort) }
  }
  return Object.freeze({
    registerTool(description,implementation) {
      const contract=validateToolContract(description),adapter=createToolAdapter(implementation)
      if(entries.has(contract.id))throw toolError('tool_duplicate')
      if(entries.size>=32)throw toolError('tool_registry_full')
      entries.set(contract.id,{contract,adapter});return structuredClone(contract)
    },
    getTool(id) { const entry=entries.get(id);return entry?structuredClone(entry.contract):null },
    // Only trusted Actions assembly receives this private runner. Public execution
    // always dispatches to the existing capability/policy/limit/audit boundary.
    bindActions(invoke) {
      if(dispatch||typeof invoke!=='function')throw toolError('tool_actions_binding_invalid')
      dispatch=invoke;return executeAuthorized
    },
    async executeTool(id,input,{capability,actionId=randomUUID(),createdAt=now()}={}) {
      if(!dispatch)return failure(id,'tool_not_authorized')
      try{
        const result=await dispatch(capability,{version:1,id:actionId,kind:'tool.execute',source:'user',riskLevel:'L1',arguments:{toolId:id,input},createdAt})
        return result.data?.success!==undefined?result.data:failure(id,result.errorCode||'tool_not_authorized')
      }catch{return failure(id,'tool_adapter_failed')}
    },
  })
}
