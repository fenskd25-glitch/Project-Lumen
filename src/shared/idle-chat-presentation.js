const marker='LUMEN_IDLE_CHAT_V1 ';
export function idleChatScheduleTurn(session,turn){
 const rows=session.snapshotEvents(0);let start=-1;
 for(let i=rows.length-1;i>=0;i--)if(rows[i].type==='turn/start'&&rows[i].data.turn===turn){start=i;break;}
 if(start<0)return null;
 const inputs=rows.slice(start+1).filter(e=>e.type==='user/message'&&['user','schedule'].includes(e.data.source?.kind));
 if(!inputs.length||inputs.some(e=>e.data.source.kind!=='schedule'))return null;
 const prompts=[];
 for(const e of inputs){
  const text=e.data.content.filter(c=>c.type==='text').map(c=>c.text).join('\n');
  const batch=text.split('\n').find(l=>l.startsWith('reminders_json: ')),single=text.split('\n').find(l=>l.startsWith('reminder_prompt_json: '));
  try{if(batch)prompts.push(...JSON.parse(batch.slice('reminders_json: '.length)).map(r=>r.reminder_prompt));else if(single)prompts.push(JSON.parse(single.slice('reminder_prompt_json: '.length)));else return null;}catch{return null;}
 }
 if(!prompts.length||prompts.some(p=>typeof p!=='string'||!p.startsWith(marker)))return null;
 try{const meta=prompts.map(p=>JSON.parse(p.split('\n')[0].slice(marker.length)));if(meta.some(m=>!Number.isFinite(m.createdAt)||!Number.isFinite(m.expiresAt)))return null;const decision=meta.length===1&&meta[0].decision===true;return{expiresAt:Math.min(...meta.map(m=>m.expiresAt)),...(decision?meta[0]:{})};}catch{return null;}
}

export function conversationMessageMeta(message){
 if(message?.source?.kind!=='schedule')return null;
 const view={snapshotEvents:()=>[{type:'turn/start',data:{turn:1}},{type:'user/message',data:message}]};
 const meta=idleChatScheduleTurn(view,1);return meta?.decision===true&&typeof meta.opportunityId==='string'?meta:null;
}
