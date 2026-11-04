import {validAttentionEvent,validAttentionDecision,isTaskFeedback} from './attention-contract.js'
const INTENTS=Object.freeze({user_returned:'activity_return',long_work:'care',project_updated:'project_check',routine_due:'routine_reminder',task_completed:'task_result',task_failed:'task_failure'})

/** Pure intent policy. Budget persistence and reservation belong to the existing Host manager. */
export function planProactiveIntent(event, decision, budget, now = Date.now()) {
  const reject=reason=>({accepted:false,reason,intent:null})
  if (!validAttentionEvent(event)||!validAttentionDecision(decision)) return reject('invalid_attention')
  if (!decision.shouldInterrupt) return reject(decision.reason)
  if (!Number.isInteger(budget?.used)||budget.used<0||!Number.isInteger(budget.dailyLimit)||budget.dailyLimit<1) return reject('invalid_budget')
  if (!isTaskFeedback(event)&&budget.used>=Math.min(3,budget.dailyLimit)) return reject('daily_limit')
  if (!isTaskFeedback(event)&&budget.lastTriggeredAt && now-budget.lastTriggeredAt<decision.cooldown) return reject('attention_cooldown')
  return {accepted:true,intent:{intent:INTENTS[event.type],reason:event.type,
    event:{type:event.type,...event.metadata}},reason:event.type}
}
