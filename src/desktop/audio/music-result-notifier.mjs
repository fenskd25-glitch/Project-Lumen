// Original DSH inbox is the authority; recovery never injects another message.
export function createMusicResultNotifier({agents,sessions}) {
  const inFlight=new Map();
  const messageId=r=>'gva-music-result-'+r.jobId;
  const noticeText=r=>JSON.stringify({type:'gva-music-result',jobId:r.jobId,status:r.state,code:r.code??null});
  function target(record){
    const agent=agents.get(record.owner),session=sessions.get(record.owner);
    if(!agent||!session||agent.session!==session||session.id!==record.owner)throw Error('RESULT_SESSION_UNAVAILABLE');
    return {agent,session};
  }
  function evidence(record,session){
    const id=messageId(record),found=[];
    for(const event of session.snapshotEvents()){
      if(event.type==='agent/inbox/spliced')for(const message of event.data.inserted||[])if(message.id===id)found.push(message);
      if(event.type==='user/message'&&event.data.id===id)found.push(event.data);
    }
    if(found.some(m=>m.role!=='user'||m.source?.kind!=='context'||m.content?.length!==1||m.content[0].type!=='text'||m.content[0].text!==noticeText(record)))throw Error('RESULT_EVIDENCE_CONFLICT');
    return found.length>0;
  }
  function dispatch(record,allowInject){
    const key=messageId(record)+':'+allowInject;if(inFlight.has(key))return inFlight.get(key);
    const promise=(async()=>{
      const {agent,session}=target(record);const exists=evidence(record,session);
      if(!exists){
        if(!allowInject)throw Error('RESULT_EVIDENCE_MISSING');
        agent.inject({id:messageId(record),role:'user',source:{kind:'context'},content:[{type:'text',text:noticeText(record)}]});
      }
      if(await sessions.flush(session)!==true)throw Error('RESULT_NOT_DURABLE');
      if(target(record).session!==session||!evidence(record,session))throw Error('RESULT_NOT_IN_SESSION');
      return {delivered:true,messageId:messageId(record),sessionId:session.id,reconciled:!allowInject};
    })();
    inFlight.set(key,promise);
    void promise.finally(()=>inFlight.delete(key)).catch(()=>{});
    return promise;
  }
  const deliver=record=>dispatch(record,true);
  deliver.prepare=record=>{const {session}=target(record);return {exists:evidence(record,session)};};
  deliver.reconcile=record=>dispatch(record,false);
  return deliver;
}
export async function runResultRetry(service){
  try{return await service.flushResults()}catch(error){service.recordNotificationError(error);return null;}
}
