import fs from 'node:fs';

const textOf=message=>(message?.content??[]).filter(b=>b.type==='text').map(b=>b.text??'').join('\n').trim().slice(0,1200);
const timeOf=event=>{const value=typeof event.time==='number'?event.time:Date.parse(event.time);return Number.isFinite(value)?value:null;};
const questionLike=text=>/[?？]|(?:为什么|怎么|如何|能否|是否)|[吗呢][。！!\s]*$/u.test(text);

// Read-only view of the existing native Session. Notices, schedules, H02 JSON
// and delivery ACKs never become human messages or replies in this view.
export function assembleConversationState({session,proactiveState={},now=Date.now}){
 const rounds=new Map();let turn=0;
 for(const event of session.snapshotEvents(0)){
  if(event.type==='turn/start'){turn=event.data.turn;continue;}
  const number=event.data?.turn??turn;
  if(event.type==='user/message'&&event.data.source?.kind==='user'){
   const text=textOf(event.data);if(!text)continue;
   const round=rounds.get(number)??{turn:number,user:[],assistant:null};
   round.user.push({id:event.data.id,seq:event.seq,turn:number,at:timeOf(event),text});rounds.set(number,round);
  }else if(event.type==='assistant/message'&&rounds.has(number)){
   const text=textOf(event.data.message);if(text)rounds.get(number).assistant={id:event.data.message.id,seq:event.seq,turn:number,at:timeOf(event),text};
  }
 }
 const recent=[...rounds.values()].slice(-2),users=recent.flatMap(r=>r.user),assistants=recent.map(r=>r.assistant).filter(Boolean),lastUser=users.at(-1)??null,lastAssistant=assistants.at(-1)??null;
 const waiting=lastUser&&(!lastAssistant||lastAssistant.seq<lastUser.seq),delivered=proactiveState.lastDeliveredProactive;
 const delivery=delivered&&Number.isFinite(delivered.timestamp)?{id:delivered.id,text:typeof delivered.text==='string'?delivered.text.slice(0,400):null,at:delivered.timestamp}:null;
 const realUserAfterDelivery=delivery?[...rounds.values()].flatMap(r=>r.user).some(m=>m.at!==null&&m.at>delivery.at):null;
 const lastAt=Math.max(lastUser?.at??0,lastAssistant?.at??0)||null;
 return{source:'native-session-current-conversation',session_id:session.id,observed_at:now(),recent_rounds:recent,last_user_message:lastUser,last_assistant_reply:lastAssistant,
  awaiting_assistant_reply:!!waiting,unanswered_user_question:waiting&&questionLike(lastUser.text)?{message_id:lastUser.id,text:lastUser.text,basis:'question-like input with no later assistant reply in native records'}:null,
  last_proactive_delivery:delivery,user_input_after_proactive_delivery:realUserAfterDelivery,reply_scope:'same native Session; ACK is delivery only',
  elapsed_since_exchange_ms:lastAt===null?null:Math.max(0,now()-lastAt),elapsed_since_proactive_ms:delivery?Math.max(0,now()-delivery.at):null,
  memory_query:(lastUser?.text??lastAssistant?.text??'').slice(0,200),source_refs:[...users,...assistants].map(m=>m.id).filter(Boolean),
  notice:'当前对话优先。问句待回复只表示原生记录中未见后续助手回复，不证明已有回复是否解决问题；不知道就保留未知。'};
}

export function readCurrentConversation({session,stateFile,now=Date.now}){
 let state={};if(stateFile){try{state=JSON.parse(fs.readFileSync(stateFile,'utf8'));}catch{}}
 return assembleConversationState({session,proactiveState:state,now});
}
