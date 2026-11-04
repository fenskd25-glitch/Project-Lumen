import {isDeepStrictEqual} from 'node:util'
import {object,toolError,validateData,toolResource} from './contract.js'

// Internal trusted Host constraints. These are not Renderer fields or a new Tool Contract.
export function constrainToolInput(tool,constraints={}) {
  if(!object(constraints)||tool.inputSchema.type!=='object')throw toolError('tool_grant_invalid')
  const schema=structuredClone(tool.inputSchema)
  for(const [field,rule] of Object.entries(constraints)){
    const base=schema.properties[field]
    if(!Object.hasOwn(schema.properties,field)||!base||!object(rule)||!Object.keys(rule).length||Object.keys(rule).some(k=>!['equals','minimum','maximum'].includes(k)))throw toolError('tool_grant_invalid')
    if(['minimum','maximum'].some(k=>Object.hasOwn(rule,k))){
      if(!['integer','number'].includes(base.type))throw toolError('tool_grant_invalid')
      for(const key of ['minimum','maximum'])if(Object.hasOwn(rule,key)){
        const value=rule[key]
        if(!Number.isFinite(value)||base.type==='integer'&&!Number.isSafeInteger(value)||value<base.minimum||value>base.maximum)throw toolError('tool_grant_invalid')
        base[key]=value
      }
      if(base.minimum>base.maximum)throw toolError('tool_grant_invalid')
    }
    if(Object.hasOwn(rule,'equals')){
      if(!['string','integer','number','boolean'].includes(base.type))throw toolError('tool_grant_invalid')
      validateData(base,rule.equals,8192,'tool_grant_invalid')
      base.enum=[structuredClone(rule.equals)]
    }
    if(!schema.required.includes(field))schema.required.push(field)
  }
  return schema
}

/** Validate a grounder's structured proposal. No NLP, grants, execution or persistence. */
export function validateGrounding(result,tools) {
  if(!object(result)||!['none','clarify','ready'].includes(result.status))throw toolError('tool_grounding_invalid')
  if(result.status!=='ready')return structuredClone(result)
  if(Object.keys(result).some(k=>!['status','toolId','resource','arguments','constraints','input','exactLimit'].includes(k)))throw toolError('tool_grounding_invalid')
  const tool=tools.getTool(result.toolId)
  if(!tool||!object(result.constraints))throw toolError('tool_grounding_invalid')
  const input=validateData(tool.inputSchema,result.arguments,8192,'tool_grounding_invalid')
  if(Object.hasOwn(result,'input')&&!isDeepStrictEqual(input,result.input))throw toolError('tool_grounding_invalid')
  if(toolResource(tool,input)!==result.resource||!tool.resourceScope.allowed.includes(result.resource))throw toolError('tool_grounding_invalid')
  const schema=constrainToolInput(tool,result.constraints)
  validateData(schema,input,8192,'tool_grounding_invalid')
  return {...structuredClone(result),arguments:input}
}
