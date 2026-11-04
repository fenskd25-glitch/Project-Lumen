import { keys,text,safeId,fail } from '../workflow/schema.js'
export const STATUSES=['idle','waiting','running','succeeded','failed','paused']
export function definition(body,config){
  keys(body,['name','type','enabled','trigger','action','maxRetries'])
  const name=text(body.name,120,true)
  if(!['manual','schedule','condition'].includes(body.type)||typeof body.enabled!=='boolean')fail('invalid_automation_definition')
  keys(body.action,['kind','workflowKey'])
  if(body.action.kind!=='n8n_workflow'||typeof body.action.workflowKey!=='string'||!Object.hasOwn(config.workflows,body.action.workflowKey))fail('workflow_not_approved')
  const approved=config.workflows[body.action.workflowKey]
  if(!['read_only','safe_local'].includes(approved.riskLevel))fail('action_not_allowed_in_mvp')
  const trigger=body.trigger
  if(body.type==='manual')keys(trigger,[])
  if(body.type==='schedule'){keys(trigger,['intervalMs']);if(!Number.isSafeInteger(trigger.intervalMs)||trigger.intervalMs<60000||trigger.intervalMs>86400000)fail('invalid_automation_schedule')}
  if(body.type==='condition'){keys(trigger,['condition']);if(!['service_unavailable','workflow_failed'].includes(trigger.condition))fail('invalid_automation_condition')}
  const maxRetries=body.maxRetries??0;if(![0,1].includes(maxRetries)||maxRetries===1&&approved.idempotent!==true)fail('invalid_retry_policy')
  return {name,type:body.type,enabled:body.enabled,trigger:{...trigger},action:{...body.action},riskLevel:approved.riskLevel,maxRetries}
}
export function target(body){keys(body,['id']);if(!safeId(body.id))fail('invalid_automation_id');return body.id}
export function normalizedResponse(body){
  keys(body,['ok','summary']);if(typeof body.ok!=='boolean')fail('n8n_invalid_response')
  return {ok:body.ok,summary:text(body.summary,500,true)}
}
