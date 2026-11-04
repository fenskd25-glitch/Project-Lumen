import path from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { DSH_HOME, PACKAGE_ROOT } from '../paths.js'
import { STATES, TERMINAL, SOURCES, ARTIFACT_TYPES, TRANSITIONS, EVENT_FIELDS, parseEvent, text, keys, object, safeId, fail, relativeFile } from './schema.js'
import { loadWorkflow, saveWorkflow } from './store.js'

const copy = value => structuredClone(value)
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value==='object' ? Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])])) : value
const empty = () => ({version:1,revision:0,current:null,artifacts:[],events:[],recent:[],dedupe:[]})
const timestamp = value => Number.isFinite(value) && value >= 0
function validateState(value, root) {
  keys(value,['version','revision','current','artifacts','events','recent','dedupe'])
  if (value.version!==1 || !Number.isSafeInteger(value.revision) || value.revision<0 ||
      !['artifacts','events','recent','dedupe'].every(k=>Array.isArray(value[k])) || value.artifacts.length>20 || value.events.length>40 || value.recent.length>10 || value.dedupe.length>80) throw Error()
  if (value.current) {
    const t=value.current;keys(t,['version','id','title','status','source','createdAt','updatedAt','startedAt','completedAt','currentStep','problem','nextStep','progress'])
    if(t.version!==1||!safeId(t.id)||!STATES.includes(t.status)||!SOURCES.includes(t.source)||t.progress!==null||
      !timestamp(t.createdAt)||!timestamp(t.updatedAt)||t.startedAt!==null&&!timestamp(t.startedAt)||t.completedAt!==null&&!timestamp(t.completedAt))throw Error()
    t.title=text(t.title,120,true);t.currentStep=text(t.currentStep,160);t.nextStep=text(t.nextStep,160)
    if(t.problem!==null)t.problem=text(t.problem,500,true)
    if(TERMINAL.includes(t.status)!==(t.completedAt!==null)||['blocked','waiting_user'].includes(t.status)&&(!t.problem||!t.nextStep))throw Error()
  } else if(value.current!==null||value.artifacts.length||value.events.length)throw Error()
  for(const a of value.artifacts){
    keys(a,['version','id','taskId','type','title','summary','createdAt','updatedAt','status','source','metadata'])
    if(a.version!==1||!safeId(a.id)||a.taskId!==value.current?.id||!ARTIFACT_TYPES.includes(a.type)||!['active','resolved','archived'].includes(a.status)||!SOURCES.includes(a.source)||!timestamp(a.createdAt)||!timestamp(a.updatedAt))throw Error()
    a.title=text(a.title,120,true);a.summary=text(a.summary,500);keys(a.metadata,['path','kind','suite','result','counts'])
    if(a.metadata.path!==undefined)a.metadata.path=relativeFile(a.metadata.path,root)
    if(a.metadata.kind!==undefined&&!['added','modified','deleted'].includes(a.metadata.kind))throw Error()
    if(a.metadata.suite!==undefined)a.metadata.suite=text(a.metadata.suite,160,true)
    if(a.metadata.result!==undefined&&!['passed','failed','partial'].includes(a.metadata.result))throw Error()
    if(a.metadata.counts!==undefined){keys(a.metadata.counts,['passed','failed','total']);if(Object.keys(a.metadata.counts).length!==3||!Object.values(a.metadata.counts).every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000)||a.metadata.counts.passed+a.metadata.counts.failed>a.metadata.counts.total)throw Error()}
  }
  for(const e of value.events){keys(e,['version','id','source','type','timestamp','taskId']);if(e.version!==1||(e.type==='task_created'?!safeId(e.id):!(/^[a-f0-9]{64}$/.test(e.id)))||e.taskId!==value.current?.id||!['task_created',...Object.keys(EVENT_FIELDS)].includes(e.type)||!SOURCES.includes(e.source)||!timestamp(e.timestamp))throw Error()}
  for(const t of value.recent){keys(t,['id','title','status','createdAt','completedAt','summary']);if(!safeId(t.id)||!TERMINAL.includes(t.status)||!timestamp(t.createdAt)||!timestamp(t.completedAt))throw Error();t.title=text(t.title,120,true);t.summary=text(t.summary,500)}
  for(const d of value.dedupe){keys(d,['id','hash']);if(typeof d.id!=='string'||!/^[a-f0-9]{64}$/.test(d.id)||typeof d.hash!=='string'||!/^[a-f0-9]{64}$/.test(d.hash))throw Error()}
  return value
}

/** Observable work stages only; no executor, Agent, Memory, delivery or animation dependencies. */
export function createWorkflowManager({file=path.join(DSH_HOME,'dsh-live2d-pet-workflow.json'),root=PACKAGE_ROOT,
  now=Date.now,attention,write=saveWorkflow}={}) {
  const loaded=loadWorkflow(file,v=>validateState(v,root))
  let state=loaded.state||empty(),loadError=loaded.error,writeError=false,disposed=false,notice=null,pendingWrite=false
  function commit(next) {
    if(disposed)fail('workflow_disposed')
    // Preserve corrupt files for manual recovery, do not overwrite on a subsequent mutation.
    if(loadError)fail('workflow_state_load_error')
    next.revision=state.revision+1;pendingWrite=true
    try {write(file,next);state=next;writeError=false} catch {writeError=true;fail('workflow_state_write_error')}
    finally {pendingWrite=false}
  }
  function transition(t,target){if(t.status!==target&&!TRANSITIONS[t.status].includes(target))fail('invalid_workflow_transition');t.status=target;t.updatedAt=now();if(t.startedAt===null&&target!=='idle')t.startedAt=now();if(TERMINAL.includes(target))t.completedAt=now()}
  function artifact(next,type,title,summary,source,metadata={}) {
    next.artifacts.push({version:1,id:randomUUID(),taskId:next.current.id,type,title,summary:text(Array.from(summary).slice(0,500).join(''),500),createdAt:now(),updatedAt:now(),status:'active',source,metadata})
    // Retain active problems first; bounds still apply if there are more than 20 problems.
    while(next.artifacts.length>20){let index=next.artifacts.findIndex(a=>a.type!=='problem'||a.status!=='active');if(index<0)index=0;next.artifacts.splice(index,1)}
  }
  function decision(){
    if(!notice||now()>=notice.expiresAt){notice=null;return null}
    if(notice.decision?.decision==='suppress')return copy(notice)
    notice.decision=attention?.decide({source:'workflow',type:notice.type,priority:notice.priority,createdAt:notice.createdAt,expiresAt:notice.expiresAt,requiresReply:notice.type==='waiting_user'}) ||
      {version:1,decision:'suppress',attention:'unknown',reason:'attention_unavailable',priority:notice.priority,retryAfterMs:null,expiresAt:notice.expiresAt}
    return copy(notice)
  }
  function announce(type){
    notice=null // A newer observable event supersedes an older deferred notice.
    if(!['task_completed','blocked','waiting_user','test_failed'].includes(type))return
    notice={id:randomUUID(),taskId:state.current.id,type,createdAt:now(),expiresAt:now()+300000,priority:type==='waiting_user'?'high':type==='test_failed'?'low':'normal',decision:null}
    decision() // No generation; an allow authorizes a lightweight UI notification only.
  }
  const publicState=()=>({version:1,revision:state.revision,workMode:state.current&&!TERMINAL.includes(state.current.status)?'active':'idle',
    current:copy(state.current),artifacts:copy(state.artifacts),recent:copy(state.recent),notification:decision()})
  return {
    createTask(body){keys(body,['title','source']);const title=text(body.title,120,true),source=body.source??'user';if(!SOURCES.includes(source))fail('invalid_workflow_source')
      if(state.current&&!TERMINAL.includes(state.current.status))fail('task_already_active')
      const next=copy(state);next.current={version:1,id:randomUUID(),title,status:'idle',source,createdAt:now(),updatedAt:now(),startedAt:null,completedAt:null,currentStep:'',problem:null,nextStep:'',progress:null};next.artifacts=[];next.events=[]
      next.events.push({version:1,id:randomUUID(),source,type:'task_created',timestamp:now(),taskId:next.current.id});commit(next);notice=null;return publicState()
    },
    ingest(body){
      const event=parseEvent(body,root),hash=createHash('sha256').update(JSON.stringify(canonical(event))).digest('hex'),prior=state.dedupe.find(d=>d.id===event.id)
      if(prior){if(prior.hash!==hash)fail('workflow_event_id_conflict');return {...publicState(),deduped:true}}
      if(!state.current||state.current.id!==event.taskId)fail('workflow_task_not_found')
      if(TERMINAL.includes(state.current.status))fail('workflow_task_terminal')
      const next=copy(state),t=next.current,p=event.payload
      if(event.type==='task_started'){if(t.status!=='idle')fail('invalid_workflow_transition');transition(t,'planning');artifact(next,'plan','任务计划',p.summary||'已开始规划。',event.source)}
      if(event.type==='phase_changed'){transition(t,p.status);if(p.status==='researching')artifact(next,'research_note','研究阶段',p.currentStep||'正在检查相关信息。',event.source)}
      if(event.type==='file_changed'){if(!['implementing','fixing'].includes(t.status))fail('invalid_workflow_transition');artifact(next,'change_summary','文件变更',p.summary||p.path,event.source,{path:p.path,kind:p.kind})}
      if(event.type==='test_started'){transition(t,'testing');t.currentStep=p.suite}
      if(['test_passed','test_failed'].includes(event.type)){
        if(t.status!=='testing')fail('invalid_workflow_transition')
        artifact(next,'test_result',p.suite,p.summary|| (event.type==='test_failed'?'测试未通过。':'测试通过。'),event.source,{suite:p.suite,result:p.result||(event.type==='test_failed'?'failed':'passed'),...(p.counts?{counts:p.counts}:{})})
        if(event.type==='test_failed'){transition(t,'fixing');t.problem=p.summary||'测试未通过。';t.nextStep='修复后重新测试。';artifact(next,'problem','测试问题',t.problem,event.source)}
        else if(p.result!=='partial') {t.problem=null;t.nextStep='检查剩余结果与限制。';for(const a of next.artifacts)if(a.type==='problem'&&a.title==='测试问题'&&a.status==='active'){a.status='resolved';a.updatedAt=now()}}
      }
      if(['problem_detected','waiting_user','blocked'].includes(event.type)){
        if(event.type!=='problem_detected')transition(t,event.type)
        t.problem=p.problem||p.summary;t.nextStep=p.nextStep;artifact(next,'problem',event.type==='waiting_user'?'需要你提供信息':event.type==='blocked'?'这一步卡住了':'发现问题',t.problem+'\n下一步：'+t.nextStep,event.source)
      }
      if(event.type==='task_completed'){
        transition(t,'completed');t.currentStep='已完成';t.nextStep='';t.problem=null
        artifact(next,'completion_summary','完成摘要',[p.summary,p.testSummary&&'测试：'+p.testSummary,p.limitations&&'限制：'+p.limitations].filter(Boolean).join('\n'),event.source)
        next.recent.push({id:t.id,title:t.title,status:t.status,createdAt:t.createdAt,completedAt:t.completedAt,summary:text(p.summary,500)});next.recent=next.recent.slice(-10)
      }
      if(event.type==='task_cancelled'){transition(t,'cancelled');t.currentStep='已取消';next.recent.push({id:t.id,title:t.title,status:t.status,createdAt:t.createdAt,completedAt:t.completedAt,summary:p.summary||''});next.recent=next.recent.slice(-10)}
      if(p.currentStep!==undefined)t.currentStep=p.currentStep;if(p.nextStep!==undefined)t.nextStep=p.nextStep
      t.updatedAt=now();next.events.push({version:1,id:event.id,taskId:t.id,source:event.source,type:event.type,timestamp:now()});next.events=next.events.slice(-40)
      next.dedupe.push({id:event.id,hash});next.dedupe=next.dedupe.slice(-80)
      commit(next);announce(event.type);return publicState()
    },
    resolveArtifact(body){keys(body,['taskId','id']);if(!safeId(body.id)||state.current?.id!==body.taskId)fail('workflow_artifact_not_found');if(TERMINAL.includes(state.current.status))fail('workflow_task_terminal');const next=copy(state),a=next.artifacts.find(a=>a.id===body.id);if(!a||a.type!=='problem')fail('workflow_artifact_not_found');a.status='resolved';a.updatedAt=now();commit(next);return publicState()},
    archiveTask(body){keys(body,['taskId']);if(state.current?.id!==body.taskId)fail('workflow_task_not_found');if(!TERMINAL.includes(state.current.status))fail('workflow_task_active');const next=copy(state);next.current=null;next.artifacts=[];next.events=[];commit(next);notice=null;return publicState()},
    acknowledgeNotice(body){keys(body,['id']);if(!safeId(body.id)||notice?.id!==body.id||decision()?.decision.decision!=='allow')fail('workflow_notice_not_ready');notice=null;return{acknowledged:true}},
    view:publicState,
    inspect(){return {activeTaskId:state.current&&!TERMINAL.includes(state.current.status)?state.current.id:null,status:state.current?.status||'idle',currentStep:state.current?.currentStep||'',eventCount:state.events.length,artifactCount:state.artifacts.length,pendingWrite,lastEventType:state.events.at(-1)?.type||null,state_load_error:loadError,state_write_error:writeError,disposed}},
    dispose(){disposed=true;notice=null;state=empty()},
  }
}
