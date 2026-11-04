import{createHash}from'node:crypto';import{isDeepStrictEqual}from'node:util';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Existing dsh-tool-workflow records only TOP-LEVEL runs in their parent session.
// One unambiguous foreground tool call must be pending when run-start is written.
function failureIn(rows,event,stopReason='error'){
 const starts=rows.filter(e=>e.type==='turn/start');const turn=starts.at(-1);
 if(!turn||event.type==='turn/end'&&turn.data.turn!==event.data.turn)return null;
 const batch=rows.filter(e=>e.seq>=turn.seq&&e.seq<=event.seq),calls=new Map(),runs=new Map();
 for(const e of batch){const d=e.data??{};
  if(e.type==='tool/call'&&typeof d.callId==='string'&&d.turn===turn.data.turn){
   if(calls.has(d.callId))return null;
   calls.set(d.callId,d);
  }else if(e.type==='tool/result')calls.delete(d.message?.toolCallId??d.message?.source?.callId);
  else if(e.type==='tool-workflow/run-start'){
   if(!uuid.test(d.runId??'')||runs.has(d.runId))return null;
   const matches=[...calls.values()].filter(call=>{if(call.name!=='workflow')return false;try{const args=JSON.parse(call.arguments);return args.run_in_background!==true&&args.meta?.name===d.name}catch{return false}});
   if(matches.length===1)runs.set(d.runId,{start:e,call:matches[0]});
  }
 }
 const failures=batch.filter(e=>e.type==='tool-workflow/run-end'&&e.data?.stopReason===stopReason&&runs.has(e.data.runId));
 if(event.type==='tool-workflow/run-end'&&event.data?.stopReason!==stopReason)return null;
 const selected=event.type==='tool-workflow/run-end'?failures.filter(e=>e.seq===event.seq):failures;
 if(selected.length!==1)return null;
 const end=selected[0],run=runs.get(end.data.runId);
 if(run.start.seq>=end.seq||batch.filter(e=>e.type==='tool-workflow/run-end'&&e.data?.runId===end.data.runId).length!==1||rows.filter(e=>e.type==='tool-workflow/run-start'&&e.data?.runId===end.data.runId).length!==1)return null;
 return{turn,runId:end.data.runId,start:run.start,end,callId:run.call.callId};
}
export function createWorkflowEventAdapter({sessions,persistence,resolveTarget}){
 if(typeof sessions?.get!=='function'||typeof sessions?.flush!=='function'||typeof persistence?.open!=='function'||typeof resolveTarget!=='function')throw Error('WORKFLOW_DURABLE_SOURCE_REQUIRED');
 return async(session,event)=>{
  if(!['tool-workflow/run-end','turn/end'].includes(event?.type)||sessions.get(session?.id)!==session||!Number.isSafeInteger(event.seq)||event.seq<0||!Number.isSafeInteger(event.time))return null;
  if((await resolveTarget())?.sessionId!==session.id)return null;
  const live=session.snapshotEvents(0).filter(e=>e.seq<=event.seq);
  if(!isDeepStrictEqual(live.find(e=>e.seq===event.seq),event))return null;
  const proof=failureIn(live,event)??failureIn(live,event,'completed');if(!proof)return null;
  // Use the native scoped durability barrier. False means no writer participated.
  if(await sessions.flush(session)!==true)return null;
  const handle=await persistence.open(session.id,'read');
  try{
   if(handle.header.id!==session.id||!isDeepStrictEqual({...handle.header,delegationDepth:handle.header.delegationDepth??0},{...session.header,delegationDepth:session.header.delegationDepth??0})||!Number.isSafeInteger(handle.inheritedEventCount)||proof.turn.seq<handle.inheritedEventCount)return null;
   const {events:stored}=await handle.read(proof.turn.seq,event.seq-proof.turn.seq+1);
   if(!isDeepStrictEqual(stored,live.filter(e=>e.seq>=proof.turn.seq)))return null;
   if((await resolveTarget())?.sessionId!==session.id||sessions.get(session.id)!==session)return null;
   const hash=s=>createHash('sha256').update(s).digest('hex'),taskId=hash(JSON.stringify([session.id,'workflow:'+proof.runId]));
   const succeeded=proof.end.data.stopReason==='completed';
   return{id:taskId,type:succeeded?'task_completed':'task_failed',source:'dsh_task_terminal',importance:.9,confidence:1,timestamp:proof.end.time,
    metadata:{taskId,sessionHash:hash(session.id),...(succeeded?{}:{errorCode:'WORKFLOW_ERROR'})}};
  }finally{await handle.close()}
 };
}

