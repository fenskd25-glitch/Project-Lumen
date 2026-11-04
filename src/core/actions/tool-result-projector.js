import {createHash} from 'node:crypto'
import {safeId,text,fail} from '../workflow/schema.js'

/** Pure projection of normalized results; never retain payload text or credentials. */
export function createToolResultProjector() {
  const projectors=new Map()
  function registerProjector(toolId,projector) {
    if(typeof toolId!=='string'||toolId.length>96||!/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z][a-zA-Z0-9]*)+$/.test(toolId)||typeof projector!=='function'||projectors.has(toolId)||projectors.size>=32)fail('tool_projection_invalid')
    projectors.set(toolId,projector)
  }
  registerProjector('github.listIssues',data=>{
    const issues=data?.issues
    if(!Array.isArray(issues)||issues.length>10||issues.some(issue=>!Number.isSafeInteger(issue?.number)||issue.number<1))fail('tool_projection_invalid')
    const numbers=issues.slice(0,3).map(issue=>'#'+issue.number).join('、')
    return `读取到 ${issues.length} 条 issue${numbers?'（'+numbers+'）':''}；单页读取，已过滤 PR。`
  })
  function project({toolId,result,taskId,turnId,actionId}) {
    if(typeof toolId!=='string'||toolId.length>96||!/^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z][a-zA-Z0-9]*)+$/.test(toolId)||
      !safeId(taskId)||!safeId(actionId)||typeof turnId!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(turnId)||
      result?.success!==true||result.source!==toolId||result.error!==null)fail('tool_projection_invalid')
    const description=projectors.has(toolId)?projectors.get(toolId)(structuredClone(result.data)):'工具读取成功；结果已归一化。'
    if(typeof description!=='string')fail('tool_projection_invalid')
    const summary=text(Array.from(toolId+'：'+description).slice(0,160).join(''),160,true)
    const id=type=>createHash('sha256').update(JSON.stringify([taskId,turnId,actionId,toolId,type])).digest('hex')
    const event=(type,payload)=>({version:1,id:id(type),taskId,type,source:'system',payload})
    return {summary,startEvent:event('task_started',{summary:'开始收集明确任务所需的工具资料。'}),
      event:event('phase_changed',{status:'researching',currentStep:summary})}
  }
  return Object.freeze({registerProjector,project})
}
export const toolResultProjection=createToolResultProjector().project
