// Deliberately bounded JSON Schema subset, not a permissive general validator.
export const toolError = reason => Object.assign(new Error(reason), {reason})
const fail = reason => { throw toolError(reason) }
export const object = value => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype,null].includes(Object.getPrototypeOf(value))
const own = (value,key) => Object.hasOwn(value,key)
const fields = (value,names) => object(value) && Object.keys(value).every(key => names.includes(key))
const names = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/
const forbidden = /^(?:url|endpoint|method|headers?|authorization|token|api_?key|__proto__|constructor|prototype)$/i
export const resourceName = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,127}$/.test(value) && !value.split('/').some(p => !p || p==='.' || p==='..')
export function toolResource(tool,input) {
  const scope=tool.resourceScope
  if(scope.fixed)return scope.fixed
  if(scope.field)return input[scope.field]
  const parts=scope.fields.map(field=>input[field])
  if(parts.some(part=>typeof part!=='string'||part.includes('/')||!resourceName(part)))fail('tool_resource_denied')
  return parts.join('/')
}
function schema(value,input,depth=0) {
  if(depth>5 || !fields(value,['type','properties','required','additionalProperties','items','maxItems','maxLength','minLength','minimum','maximum','enum']) ||
    !['object','array','string','integer','number','boolean'].includes(value.type)) fail('tool_schema_invalid')
  const allowed={object:['properties','required','additionalProperties'],array:['items','maxItems'],string:['minLength','maxLength','enum'],integer:['minimum','maximum','enum'],number:['minimum','maximum','enum'],boolean:['enum']}
  if(Object.keys(value).some(key=>key!=='type'&&!allowed[value.type].includes(key))) fail('tool_schema_invalid')
  if(value.type==='object') {
    if(!object(value.properties)||Object.keys(value.properties).length>20||value.additionalProperties!==false||!Array.isArray(value.required)||new Set(value.required).size!==value.required.length||value.required.some(key=>!own(value.properties,key))) fail('tool_schema_invalid')
    for(const [key,child] of Object.entries(value.properties)) {
      if(!names.test(key)||['constructor','prototype'].includes(key)||input&&forbidden.test(key)) fail('tool_schema_invalid')
      schema(child,input,depth+1)
    }
  } else if(value.type==='array') {
    if(!Number.isInteger(value.maxItems)||value.maxItems<1||value.maxItems>100) fail('tool_schema_invalid')
    schema(value.items,input,depth+1)
  } else if(value.type==='string') {
    if(!Number.isInteger(value.maxLength)||value.maxLength<1||value.maxLength>8000||value.minLength!==undefined&&(!Number.isInteger(value.minLength)||value.minLength<0||value.minLength>value.maxLength)) fail('tool_schema_invalid')
  } else if(['number','integer'].includes(value.type)) {
    if(!Number.isFinite(value.minimum)||!Number.isFinite(value.maximum)||value.minimum>value.maximum) fail('tool_schema_invalid')
  }
  if(value.enum!==undefined&&(!Array.isArray(value.enum)||!value.enum.length||value.enum.length>100||value.enum.some(item=>!matches(value,item,true)))) fail('tool_schema_invalid')
}
function matches(s,value,skipEnum=false) {
  if(!skipEnum&&s.enum&&!s.enum.includes(value))return false
  if(s.type==='object')return object(value)&&s.required.every(key=>own(value,key))&&Object.keys(value).every(key=>own(s.properties,key)&&matches(s.properties[key],value[key]))
  if(s.type==='array')return Array.isArray(value)&&value.length<=s.maxItems&&value.every(item=>matches(s.items,item))
  if(s.type==='string')return typeof value==='string'&&Array.from(value).length>=(s.minLength??0)&&Array.from(value).length<=s.maxLength&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)
  if(s.type==='boolean')return typeof value==='boolean'
  return typeof value==='number'&&Number.isFinite(value)&&(s.type!=='integer'||Number.isSafeInteger(value))&&value>=s.minimum&&value<=s.maximum
}
export function validateData(s,value,bytes,reason) {
  let encoded,clean
  try { encoded=JSON.stringify(value); if(!matches(s,value)||!encoded||Buffer.byteLength(encoded)>bytes)fail(reason);clean=JSON.parse(encoded);if(!matches(s,clean))fail(reason) }
  catch { fail(reason) }
  return clean
}
export function validateToolContract(value) {
  const keys=['id','name','description','inputSchema','permissionLevel','resourceScope','timeoutMs','resultSchema']
  if(!fields(value,keys)||Object.keys(value).length!==keys.length||typeof value.id!=='string'||! /^[a-z][a-zA-Z0-9]*(?:\.[a-zA-Z][a-zA-Z0-9]*)+$/.test(value.id)||value.id.length>96)fail('tool_contract_invalid')
  for(const key of ['name','description'])if(typeof value[key]!=='string'||!value[key].trim()||value[key].length>(key==='name'?80:500))fail('tool_contract_invalid')
  // L1 here is a trusted registered read, not a grant to arbitrary HTTP or writes.
  if(value.permissionLevel!=='L1')fail('tool_permission_unsupported')
  if(!Number.isInteger(value.timeoutMs)||value.timeoutMs<20||value.timeoutMs>20000)fail('tool_contract_invalid')
  schema(value.inputSchema,true);schema(value.resultSchema,false)
  const scope=value.resourceScope
  if(!fields(scope,['field','fields','fixed','allowed'])||Object.keys(scope).length!==2||!Array.isArray(scope.allowed)||!scope.allowed.length||scope.allowed.length>30||new Set(scope.allowed).size!==scope.allowed.length||scope.allowed.some(v=>!resourceName(v)))fail('tool_scope_invalid')
  if(own(scope,'fixed')){
    if(!resourceName(scope.fixed)||scope.allowed.length!==1||scope.allowed[0]!==scope.fixed)fail('tool_scope_invalid')
    return JSON.parse(JSON.stringify(value))
  }
  const components=scope.field?[scope.field]:scope.fields
  if(!Array.isArray(components)||components.length<1||components.length>3||new Set(components).size!==components.length||components.some(field=>typeof field!=='string'||!names.test(field)||value.inputSchema.type!=='object'||!value.inputSchema.required.includes(field)||value.inputSchema.properties[field]?.type!=='string'))fail('tool_scope_invalid')
  for(const resource of scope.allowed){const parts=scope.field?[resource]:resource.split('/');if(parts.length!==components.length||parts.some((part,i)=>!matches(value.inputSchema.properties[components[i]],part)))fail('tool_scope_invalid')}
  return JSON.parse(JSON.stringify(value))
}
export function validateToolAction(body,registry) {
  const keys=['version','id','kind','source','riskLevel','arguments','createdAt']
  if(!fields(body,keys)||Object.keys(body).length!==keys.length||body.version!==1||body.kind!=='tool.execute'||! /^[A-Za-z0-9_-]{1,96}$/.test(body.id||'')||!Number.isSafeInteger(body.createdAt)||body.createdAt<0)fail('action_invalid_request')
  if(body.source!=='user')fail('action_source_not_allowed')
  if(body.riskLevel!=='L1')fail('action_permission_denied')
  if(!fields(body.arguments,['toolId','input'])||Object.keys(body.arguments).length!==2)fail('action_invalid_request')
  const tool=registry?.getTool(body.arguments.toolId)
  if(!tool)fail('tool_not_found')
  const input=validateData(tool.inputSchema,body.arguments.input,8192,'tool_input_invalid')
  const resource=toolResource(tool,input)
  if(!tool.resourceScope.allowed.includes(resource))fail('tool_resource_denied')
  return {intent:{...body,arguments:{toolId:tool.id,input}},tool,resource}
}
