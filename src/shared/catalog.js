// Provider-facing copies only. Actions keeps the authoritative schema privately.
// JSON Schema annotations explain bounds; they never replace or change them.
export function describeCapabilityTool(tool,inputSchema,resources) {
  const descriptor=structuredClone(tool),schema=structuredClone(inputSchema),rules=[]
  for(const [field,property] of Object.entries(schema.properties||{})){
    const constraints=[]
    if(property.enum)constraints.push('allowed values '+JSON.stringify(property.enum))
    if(property.minimum!==undefined)constraints.push('minimum='+property.minimum)
    if(property.maximum!==undefined)constraints.push('maximum='+property.maximum)
    if(!constraints.length)continue
    const hint=field+': '+constraints.join('; ')+'. These are strict per-request permission limits. Never exceed or replace them with API defaults.'
    property.description=hint.slice(0,1600)
    rules.push(field+': '+constraints.join('; '))
  }
  descriptor.inputSchema=schema
  descriptor.resourceScope.allowed=[...resources]
  if(rules.length)descriptor.description+=' Strict Host capability constraints (not suggestions or API defaults): '+rules.join(' | ').slice(0,2400)+'. All arguments must satisfy these rules; the Host independently rejects violations. Do not request broader limits.'
  return descriptor
}
