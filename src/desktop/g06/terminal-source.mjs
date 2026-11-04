// Native turn/end alone is never proof of business completion/final failure.
export function resolveGoalTerminal(session,event){
 if(event.type!=='turn/end'||event.data?.reason?.kind!=='completed')return null;
 const rows=session.snapshotEvents(0).filter(e=>e.seq<event.seq);let start=-1;
 for(let i=rows.length-1;i>=0;i--)if(rows[i].type==='turn/start'&&rows[i].data?.turn===event.data.turn){start=i;break;}
 if(start<0)return null;
 const changes=rows.slice(start+1).filter(e=>e.type==='goal/change'&&e.data?.kind==='goal/change'&&e.data.version===1);
 const last=changes.at(-1),d=last?.data;
 if(d?.operation!=='complete'||d.goal?.phase!=='complete'||typeof d.goal.id!=='string'||!Number.isSafeInteger(d.goal.revision)||d.goal.revision<1)return null;
 return{id:d.goal.id,sessionId:session.id,turn:event.data.turn,status:'completed',final:true,recoverable:false,evidenceId:`goal-change:${last.seq}:${d.goal.revision}`};
}
// Final failures need an existing task-owner committed record + request/turn link.
// No installed generic API supplies that proof; deliberately no heuristic fallback.
