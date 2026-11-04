import{createHash}from'node:crypto';
import{isDeepStrictEqual}from'node:util';
import{validProactiveExpression}from'./vendor/stage/lib/proactive/prompt-contract.js';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const need=(ok,code)=>{if(!ok)throw Error(code)};
const owner=s=>JSON.stringify([s.principalId,s.installationId,s.namespace,s.sessionId]);
export const workflowTaskId=(sessionId,runId)=>createHash('sha256').update(JSON.stringify([sessionId,'workflow:'+runId])).digest('hex');

// One process-local permission, not another task registry. Restart/dispose revokes it.
// Only trusted host code supplies scope, native Session/Agent and claimed events.
export function createRequestPermission({sessions,agents,config,now=Date.now,diagnostic=()=>{}}){
 let grant=null;
 function diagnose(stage,reason,due){
  // 没有授权也要留痕：最常见的阻断就是「还没发钥匙」，静默会让排查无从下手。
  const record={stage,grant:!!grant,correlation:createHash('sha256').update(JSON.stringify(grant?[grant.owner,grant.requestId]:['no-grant',stage])).digest('hex')};
  if(typeof reason==='string'&&/^[a-zA-Z0-9_]{1,80}$/.test(reason))record.reason=reason;
  if(typeof due==='boolean')record.due=due;
  try{diagnostic(record)}catch{}
 }
 const revoke=reason=>{const had=!!grant;diagnose('permission_revoked',reason);grant=null;return had};
 const UNBOUND_TTL_MS=120000;
 function current(){
  if(grant?.terminalAt!==undefined&&now()-grant.terminalAt>=300000)revoke('TERMINAL_EXPIRED');
  // 授权后一直没人开口：两分钟内没绑定就作废，不能悬着等某个不相干的回合。
  if(grant&&grant.turn===undefined&&now()-grant.at>=UNBOUND_TTL_MS)revoke('GRANT_UNUSED');
  return grant}
 function status(){const g=current();return g?{active:true,requestId:g.requestId,sessionId:g.session.id,phase:g.taskId?'bound':'authorized',taskId:g.taskId??null}:{active:false}}
 function authorize(scope,session,{requestId,successText}){
  need(!current(),'REQUEST_PERMISSION_ACTIVE');
  need(['principalId','installationId','namespace','sessionId'].every(k=>typeof scope[k]==='string'&&scope[k]),'TRUSTED_SCOPE_REQUIRED');
  need(sessions.get(session.id)===session&&scope.sessionId===session.id,'NATIVE_SESSION_REQUIRED');
  need(uuid.test(requestId)&&validProactiveExpression(successText),'INVALID_REQUEST_PERMISSION');
  const c=config().g06TaskFeedback;
  need(c?.enabled!==true&&(!c?.allowedTaskIds||c.allowedTaskIds.length===0),'STATIC_PERMISSION_CONFLICT');
  const rows=session.snapshotEvents(0);
  need(!rows.some(e=>e.data?.source?.rpcId===requestId||e.data?.inserted?.some(m=>m.source?.rpcId===requestId)),'REQUEST_ALREADY_SUBMITTED');
  grant={owner:owner(scope),session,requestId,successText,at:now()};
  // 当前这一轮还没结束时直接绑定：预授权的语义是「从现在起的那一轮」，
  // 不必强求用户再发一条消息（桌宠/前端拿不到提交时的 rpcId）。
  const lastStart=rows.findLast(e=>e.type==='turn/start'),lastEnd=rows.findLast(e=>e.type==='turn/end');
  if(lastStart&&(!lastEnd||lastStart.seq>lastEnd.seq)&&lastStart.data?.turn!==undefined){
   grant.turn=lastStart.data.turn;grant.claimSeq=rows.at(-1).seq;
  }
  return status();
 }
 function verify(scope){const g=current();if(g&&owner(scope)!==g.owner){revoke('SCOPE_MISMATCH');return false}return true}
 function claim({agent,message,turn}){
  const g=current();if(!g||agent?.session!==g.session)return;
  diagnose('claim_received');
  if(agents.get(agent.id)!==agent||sessions.get(agent.session.id)!==agent.session){diagnose('claim_rejected','NATIVE_SESSION_REQUIRED');return;}
  if(message?.source?.kind!=='user'){diagnose('claim_rejected','USER_SOURCE_REQUIRED');return;}
  // 前端（桌宠）拿不到 DSH 提交消息时的 rpcId，所以不再要求相等：
  // 授权之后、同一原生会话里的第一条用户消息即绑定，一次性，未绑定 120 秒自动失效。
  const rows=g.session.snapshotEvents(0),start=rows.findLast(e=>e.type==='turn/start');
  if(!Number.isSafeInteger(turn)||start?.data?.turn!==turn||!rows.some(e=>e.type==='agent/inbox/spliced'&&e.data?.inserted?.some(m=>isDeepStrictEqual(m,message)))){diagnose('claim_rejected','CLAIM_PROOF_REQUIRED');revoke('CLAIM_PROOF_REQUIRED');return}
  if(g.turn!==undefined&&g.turn!==turn){diagnose('claim_rejected','TURN_MISMATCH');revoke('TURN_MISMATCH');return}
  g.turn=turn;g.claimSeq=rows.at(-1).seq;diagnose('claim_accepted');
 }
 function observe(session,event){
  const g=current();if(!g||session!==g.session||sessions.get(session.id)!==session)return;
  const binding=event.type==='tool-workflow/run-start';
  if(binding)diagnose('binding_started');
  const rows=session.snapshotEvents(0).filter(e=>e.seq<=event.seq);
  if(!isDeepStrictEqual(rows.find(e=>e.seq===event.seq),event)){if(binding)diagnose('binding_rejected','EVENT_PROOF_REQUIRED');return;}
  if(event.type==='turn/end'&&event.data?.turn===g.turn){
   if(!g.taskId||event.data.reason?.kind!=='completed')revoke('TURN_UNBOUND_OR_NOT_COMPLETED');return;
  }
  if(event.type==='tool-workflow/run-end'&&event.data?.runId===g.runId){
   if(event.data.stopReason!=='completed')revoke('RUN_NOT_COMPLETED');else g.terminalAt=event.time;return;
  }
  if(event.type!=='tool-workflow/run-start'||g.turn===undefined||event.seq<=g.claimSeq||g.taskId){if(binding)diagnose('binding_rejected','CLAIM_ORDER_OR_EXISTING_BINDING');return;}
  const start=rows.findLast(e=>e.type==='turn/start');if(start?.data?.turn!==g.turn){diagnose('binding_rejected','TURN_MISMATCH');return;}
  const calls=new Map();
  for(const e of rows.filter(e=>e.seq>start.seq&&e.seq<event.seq)){
   if(e.type==='tool/call'&&e.data?.turn===g.turn)calls.set(e.data.callId,e.data);
   if(e.type==='tool/result')calls.delete(e.data?.message?.toolCallId??e.data?.message?.source?.callId);
  }
  const matches=[...calls.values()].filter(call=>{try{const a=JSON.parse(call.arguments);return call.name==='workflow'&&a.run_in_background!==true&&a.meta?.name===event.data?.name}catch{return false}});
  if(matches.length!==1||!uuid.test(event.data?.runId)||rows.filter(e=>e.type==='tool-workflow/run-start'&&e.data?.runId===event.data.runId).length!==1){diagnose('binding_rejected','WORKFLOW_PROOF_REQUIRED');return;}
  g.runId=event.data.runId;g.taskId=workflowTaskId(session.id,g.runId);diagnose('binding_succeeded');
 }
 function view(){
  const base=config(),g=current();if(!g?.taskId)return base;
  return{...base,g06TaskFeedback:{enabled:true,allowedEvents:['task_completed'],allowedTaskIds:[g.taskId],successTextByTaskId:{[g.taskId]:g.successText}}};
 }
 return{authorize,verify,claim,observe,view,status,revoke,diagnose};
}
