const REASONS=Object.freeze({activity_return:'user_returned',care:'long_work',project_check:'project_updated',routine_reminder:'routine_due',task_result:'task_completed',task_failure:'task_failed'})
export const PROACTIVE_CONSTRAINTS=Object.freeze({maxChars:100,noQuestions:true,noTasks:true,noMemoryWrites:true,tone:'brief_non_coercive_non_anxious'})
export function createProactiveContext(intent) {
  if (!intent || !Object.hasOwn(REASONS,intent.intent) || REASONS[intent.intent]!==intent.reason ||
      Object.keys(intent).some(k=>!['intent','reason','event','communicationStyle'].includes(k))||
      intent.communicationStyle!==undefined&&(intent.intent!=='care'||intent.communicationStyle!=='optional_suggestions')) throw Error('invalid_proactive_context')
  const event=intent.event ?? {type:intent.reason}
  const task=['task_completed','task_failed'].includes(intent.reason)
  const returned=intent.reason==='user_returned'
  const allowed=returned?['type','eventId','sessionHash']:task?['type','taskId','sessionHash',...(intent.reason==='task_failed'?['errorCode']:[])]:['type','durationSeconds']
  if (!event || event.type!==intent.reason || Object.keys(event).some(k=>!allowed.includes(k)) ||
      returned&&(!/^[a-f0-9]{64}$/.test(event.eventId??'')||!/^[a-f0-9]{64}$/.test(event.sessionHash??'')) ||
      task&&(!/^[a-f0-9]{64}$/.test(event.taskId??'')||!/^[a-f0-9]{64}$/.test(event.sessionHash??'')) ||
      event.errorCode!==undefined&&!/^[A-Z][A-Z0-9_-]{0,63}$/.test(event.errorCode)||
      event.durationSeconds!==undefined && (!Number.isFinite(event.durationSeconds)||event.durationSeconds<0||event.durationSeconds>86400)) throw Error('invalid_proactive_context')
  const {sessionHash,...expressionEvent}=event
  return {intent:intent.intent,reason:intent.reason,event:expressionEvent,constraints:{...PROACTIVE_CONSTRAINTS,...(intent.communicationStyle?{communicationStyle:intent.communicationStyle}:{})}}
}
export function validProactiveExpression(text) {
  return typeof text==='string' && text.trim().length>0 && Array.from(text).length<=100 &&
    !/^LLM 响应错误|^\s*[\[{]/.test(text) && !/[?？]|(?:创建|新建|生成|安排).{0,8}(?:任务|待办)|必须|否则|不然/.test(text)
}
