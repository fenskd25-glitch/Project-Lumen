import{createHash}from'node:crypto';import{isDeepStrictEqual}from'node:util';

// Only call from the existing server-side ctx.on('session/event', (session,event)).
// A tool result, chat text, renderer packet or arbitrary turn/end is not a task.
export function createTaskEventAdapter({resolveTarget,resolveTaskTerminal=()=>null}){
  return async(session,event)=>{
    const target=await resolveTarget();
    if(!target?.sessionId||session?.id!==target.sessionId||typeof session.snapshotEvents!=='function')return null;
    if(!Number.isSafeInteger(event?.seq)||event.seq<0||!Number.isSafeInteger(event.time))return null;
    const recorded=session.snapshotEvents(event.seq).find(row=>row.seq===event.seq);
    if(!isDeepStrictEqual(recorded,event))return null;
    let id,type,errorCode;const d=event.data;
    if(event.type==='goal/change'){
      if(d?.kind!=='goal/change'||d.version!==1||d.operation!=='complete'||d.goal?.phase!=='complete'||typeof d.goal.id!=='string'||!d.goal.id||!Number.isSafeInteger(d.goal.revision)||d.goal.revision<1)return null;
      id=d.goal.id;type='task_completed';
    }else if(event.type==='turn/end'&&['completed','error'].includes(d?.reason?.kind)){
      // Existing business owner must prove this exact turn finalized a task.
      // No generic DSH turn-to-goal success/failure inference is made here.
      const task=await resolveTaskTerminal(session,event);
      if(!task||task.sessionId!==session.id||task.turn!==d.turn||task.final!==true||task.recoverable===true||typeof task.id!=='string'||!task.id||typeof task.evidenceId!=='string'||!task.evidenceId)return null;
      if(d.reason.kind==='completed'&&task.status==='completed')type='task_completed';
      else if(d.reason.kind==='error'&&task.status==='failed')type='task_failed';else return null;
      id=task.id;
      if(type==='task_failed'&&typeof d.reason.error?.code==='string'&&/^[A-Z][A-Z0-9_-]{0,63}$/.test(d.reason.error.code))errorCode=d.reason.error.code;
    }else return null;
    const taskId=createHash('sha256').update(JSON.stringify([session.id,id])).digest('hex');
    const sessionHash=createHash('sha256').update(session.id).digest('hex');
    return{id:taskId,type,source:'dsh_task_terminal',importance:.9,confidence:1,timestamp:event.time,metadata:{taskId,sessionHash,...(errorCode?{errorCode}:{})}};
  };
}
