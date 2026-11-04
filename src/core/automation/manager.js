import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { DSH_HOME } from '../paths.js'
import { keys,text,safeId,fail } from '../workflow/schema.js'
import { readAutomationConfig,validateConfig } from './config.js'
import { definition,STATUSES } from './schema.js'
import { createN8nBridge } from './n8n-client.js'
import { loadAutomation,saveAutomation } from './store.js'
const empty=()=>({version:1,enabled:false,definitions:[],history:[]})
const clone=v=>structuredClone(v)
const stamp=v=>Number.isSafeInteger(v)&&v>=0
const CODES=['n8n_unavailable','n8n_timeout','n8n_http_error','n8n_invalid_response','n8n_response_too_large','n8n_auth_unavailable','n8n_execution_failed','automation_stopped','execution_interrupted','workflow_handoff_failed']
function validateState(s,cfg){
  keys(s,['version','enabled','definitions','history'])
  if(s.version!==1||typeof s.enabled!=='boolean'||!Array.isArray(s.definitions)||s.definitions.length>30||!Array.isArray(s.history)||s.history.length>50)throw Error()
  const ids=new Set()
  for(const d of s.definitions){
    keys(d,['version','id','name','type','enabled','status','trigger','action','riskLevel','maxRetries','createdAt','updatedAt','lastRunAt','nextRunAt','lastResult','lastError','attemptCount','nextRetryAt'])
    if(d.version!==1||!safeId(d.id)||ids.has(d.id)||!STATUSES.includes(d.status)||!stamp(d.createdAt)||!stamp(d.updatedAt)||![d.lastRunAt,d.nextRunAt,d.nextRetryAt].every(t=>t===null||stamp(t))||!Number.isInteger(d.attemptCount)||d.attemptCount<0||d.attemptCount>2||d.lastError!==null&&!CODES.includes(d.lastError))throw Error()
    ids.add(d.id);const parsed=definition({name:d.name,type:d.type,enabled:d.enabled,trigger:d.trigger,action:d.action,maxRetries:d.maxRetries},cfg)
    if(d.riskLevel!==parsed.riskLevel)throw Error();d.name=parsed.name
  }
  const executionIds=new Set(),counts=new Map()
  function result(r){keys(r,['executionId','automationId','taskId','status','startedAt','finishedAt','summary','errorCode']);if(!safeId(r.executionId)||!ids.has(r.automationId)||!safeId(r.taskId)||!['succeeded','failed'].includes(r.status)||!stamp(r.startedAt)||!stamp(r.finishedAt)||r.errorCode!==null&&!CODES.includes(r.errorCode))throw Error();r.summary=text(r.summary,500,true)}
  for(const r of s.history){result(r);if(executionIds.has(r.executionId))throw Error();executionIds.add(r.executionId);counts.set(r.automationId,(counts.get(r.automationId)||0)+1);if(counts.get(r.automationId)>10)throw Error()}
  for(const d of s.definitions)if(d.lastResult!==null){result(d.lastResult);if(d.lastResult.automationId!==d.id)throw Error()}
  return s
}
/** Trigger policy and bounded handoff only. No executor, model, Memory or delivery. */
export function createAutomationManager({file=path.join(DSH_HOME,'dsh-live2d-pet-automation.json'),config,workflow,
  bridge,now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout,write=saveAutomation}={}){
  let configError=false;try{config=config===undefined?readAutomationConfig():validateConfig(config)}catch{configError=true;config={version:1,endpoint:'http://127.0.0.1:5678',timeoutMs:10000,workflows:{}}}
  bridge=bridge??createN8nBridge({config})
  const loaded=loadAutomation(file,s=>validateState(s,config));let state=loaded.state||empty(),loadError=loaded.error,disposed=false,stopping=false,timer=null,ticking=false,healthJob=null,healthCache=null,healthAt=null
  const jobs=new Map(),edges=new Map();let lastEventType=null
  // Never replay an interrupted request: execution may have reached n8n already.
  for(const d of state.definitions)if(d.status==='running'){d.status='paused';d.enabled=false;d.lastError='execution_interrupted';d.nextRetryAt=null}
  function commit(next){if(disposed)fail('automation_disposed');if(configError)fail('n8n_invalid_config');if(loadError)fail('automation_state_load_error');try{write(file,next)}catch{fail('automation_state_write_error')}state=next}
  const lookup=id=>{const d=state.definitions.find(d=>d.id===id);if(!d)fail('automation_not_found');return d}
  function update(id,fn){const next=clone(state);fn(next.definitions.find(d=>d.id===id),next);commit(next)}
  function schedule(){if(!disposed&&!stopping&&state.enabled&&timer===null)timer=setTimer(()=>{timer=null;void tick().catch(()=>{}).finally(schedule)},60000)}
  function wf(taskId,type,payload={}){return workflow.ingest({version:1,id:randomUUID(),taskId,type,source:'system',payload})}
  async function health(){
    if(!state.enabled||disposed||stopping)return {n8nStatus:'disabled',n8nReachable:false}
    if(healthCache!==null&&now()-healthAt<30000)return {n8nStatus:healthCache?'connected':'unavailable',n8nReachable:healthCache}
    if(!healthJob){const job={controller:new AbortController()};healthJob=job;job.promise=bridge.health(job.controller.signal).then(r=>{if(!job.controller.signal.aborted){healthCache=r.reachable===true;healthAt=now()}return r.reachable===true}).catch(()=>false).finally(()=>{if(healthJob===job)healthJob=null})}
    const reachable=await healthJob.promise;return {n8nStatus:state.enabled?(reachable?'connected':'unavailable'):'disabled',n8nReachable:state.enabled&&reachable}
  }
  function remember(d,next,result){d.lastResult=result;d.lastError=result.errorCode;d.status=result.status;d.updatedAt=now();d.nextRetryAt=null;next.history.push(result);next.history=next.history.filter((r,i,a)=>a.slice(i).filter(x=>x.automationId===r.automationId).length<=10).slice(-50)}
  async function run(id,trigger='manual'){
    if(disposed||stopping)fail('automation_disposed');if(!state.enabled)fail('automation_disabled')
    const def=lookup(id);if(!def.enabled||def.status==='paused')fail('automation_paused');if(jobs.has(id))fail('automation_already_running')
    if(trigger==='manual'&&def.type!=='manual')fail('manual_trigger_only')
    definition({name:def.name,type:def.type,enabled:def.enabled,trigger:def.trigger,action:def.action,maxRetries:def.maxRetries},config)
    if(workflow.view().workMode==='active'){lastEventType='automation_deferred';fail('task_already_active')}
    const task=workflow.createTask({title:Array.from('自动任务 · '+def.name).slice(0,120).join(''),source:'system'}).current
    const job={id:randomUUID(),taskId:task.id,startedAt:now(),controller:new AbortController(),retryTimer:null,retryResolve:null,attemptCount:0};jobs.set(id,job);lastEventType='automation_triggered'
    job.done=new Promise(resolve=>job.resolve=resolve)
    let result
    try{
      update(id,d=>{d.status='running';d.lastRunAt=now();d.updatedAt=now();d.lastError=null;d.attemptCount=0;d.nextRetryAt=null;if(d.type==='schedule')d.nextRunAt=now()+d.trigger.intervalMs})
      wf(task.id,'task_started',{summary:'运行已授权的本地流程。'});wf(task.id,'phase_changed',{status:'implementing',currentStep:'等待流程结果'});lastEventType='automation_started'
      for(let attempt=0;attempt<=def.maxRetries;attempt++){
        job.attemptCount=attempt+1;update(id,d=>{d.attemptCount=job.attemptCount;d.nextRetryAt=null})
        try{const answer=await bridge.invoke(def.action.workflowKey,{taskId:task.id,executionId:job.id,message:def.name},job.controller.signal);if(job.controller.signal.aborted)fail('automation_stopped');if(!answer.ok)fail('n8n_execution_failed');result={status:'succeeded',summary:text(answer.summary,500,true),errorCode:null};break}
        catch(e){const code=CODES.includes(e.reason)?e.reason:'n8n_unavailable';if(job.controller.signal.aborted){result={status:'failed',summary:'自动任务已停止。',errorCode:'automation_stopped'};break}
          if(attempt<def.maxRetries&&['n8n_unavailable','n8n_timeout'].includes(code)&&config.workflows[def.action.workflowKey].idempotent===true){update(id,d=>{d.lastError=code;d.nextRetryAt=now()+5000});await new Promise(resolve=>{job.retryResolve=resolve;job.retryTimer=setTimer(()=>{job.retryTimer=null;job.retryResolve=null;resolve()},5000)});if(!job.controller.signal.aborted)continue}
          result={status:'failed',summary:'这个流程未完成，请检查本地服务或已授权流程。',errorCode:job.controller.signal.aborted?'automation_stopped':code};break
        }
      }
    }catch(e){result={status:'failed',summary:'自动任务状态交接未完成。',errorCode:'workflow_handoff_failed'}}
    const final={executionId:job.id,automationId:id,taskId:task.id,...result,startedAt:job.startedAt,finishedAt:now()}
    // One final Workflow event per execution; retries themselves do not notify.
    try{if(result.status==='succeeded'){wf(task.id,'phase_changed',{status:'testing',currentStep:'已收到结构化结果'});wf(task.id,'task_completed',{summary:result.summary,limitations:'只核验流程返回契约，不代表独立验证所有外部结果。'})}else wf(task.id,'blocked',{problem:result.summary,nextStep:'检查本地服务和流程配置，再明确重新运行。'})}
    catch{if(workflow.view().current?.id===task.id&&workflow.view().current.status==='idle'){try{wf(task.id,'task_cancelled',{summary:'执行前状态写入失败。'})}catch{}}final.status='failed';final.errorCode='workflow_handoff_failed';final.summary='流程结果无法交接到当前任务。'}
    try{update(id,(d,next)=>{remember(d,next,final);if(!d.enabled)d.status='paused'})}finally{jobs.delete(id);job.resolve();lastEventType=final.status==='succeeded'?'automation_succeeded':'automation_failed'}
    return clone(final)
  }
  async function tick(){
    if(!state.enabled||disposed||stopping||ticking)return; ticking=true
    try{for(const d of state.definitions){if(!state.enabled||disposed||stopping)break;if(!d.enabled||d.status==='paused'||jobs.has(d.id)||d.type==='manual')continue
      let due=false
      if(d.type==='schedule')due=d.nextRunAt!==null&&now()>=d.nextRunAt
      else {const condition=d.trigger.condition==='workflow_failed'?workflow.inspect().lastEventType==='test_failed':!(await health()).n8nReachable;due=condition&&edges.get(d.id)!==true;edges.set(d.id,condition)}
      if(due){try{await run(d.id,d.type)}catch(e){if(e.reason==='task_already_active')edges.delete(d.id)}}
    }}finally{ticking=false}
  }
  function abort(id){const job=jobs.get(id);if(job){job.controller.abort();if(job.retryTimer!==null){clearTimer(job.retryTimer);job.retryTimer=null}job.retryResolve?.();job.retryResolve=null}}
  const api={
    create(body){if(stopping)fail('automation_disposed');if(state.definitions.length>=30)fail('automation_limit');const parsed=definition(body,config),next=clone(state),d={version:1,id:randomUUID(),...parsed,status:parsed.enabled?'idle':'paused',createdAt:now(),updatedAt:now(),lastRunAt:null,nextRunAt:parsed.type==='schedule'?now()+parsed.trigger.intervalMs:null,lastResult:null,lastError:null,attemptCount:0,nextRetryAt:null};next.definitions.push(d);commit(next);return clone(d)},
    run:id=>run(id),tick,health,
    async setEnabled(enabled){if(typeof enabled!=='boolean')fail('invalid_automation_preference');const next=clone(state);next.enabled=enabled;commit(next);if(enabled)schedule();else{if(timer!==null)clearTimer(timer);timer=null;const h=healthJob;h?.controller.abort();healthCache=null;healthAt=null;edges.clear();const current=[...jobs.entries()];current.forEach(([id])=>abort(id));await Promise.all(current.map(([,j])=>j.done));if(h)await h.promise}return{enabled:state.enabled}},
    pause(id){lookup(id);update(id,d=>{d.enabled=false;d.status=jobs.has(id)?'running':'paused';d.updatedAt=now()});abort(id);lastEventType='automation_paused';return{ok:true}},
    resume(id){lookup(id);if(jobs.has(id))fail('automation_already_running');update(id,d=>{d.enabled=true;d.status='waiting';d.updatedAt=now();if(d.type==='schedule')d.nextRunAt=now()+d.trigger.intervalMs});edges.delete(id);return{ok:true}},
    list(){return clone(state.definitions)},
    inspect(){return{automationEnabled:state.enabled,n8nReachable:healthCache===true,n8nStatus:!state.enabled?'disabled':healthCache===true?'connected':'unavailable',automationCount:state.definitions.length,runningCount:jobs.size,lastExecutionStatus:state.history.at(-1)?.status??null,lastExecutionAt:state.history.at(-1)?.finishedAt??null,retryCount:[...jobs.values()].reduce((n,j)=>n+Math.max(0,j.attemptCount-1),0),lastEventType,state_load_error:loadError,config_error:configError,activeTimers:(timer===null?0:1)+[...jobs.values()].filter(j=>j.retryTimer!==null).length,pendingRequests:jobs.size+(healthJob?1:0)}},
    async dispose(){stopping=true;if(timer!==null)clearTimer(timer);timer=null;const h=healthJob;h?.controller.abort();const current=[...jobs.entries()];current.forEach(([id])=>abort(id));await Promise.all(current.map(([,j])=>j.done));if(h)await h.promise;disposed=true;edges.clear();healthCache=null;state=empty()},
  };schedule();return Object.freeze(api)
}
