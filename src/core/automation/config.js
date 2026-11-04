import fs from 'node:fs'
import path from 'node:path'
import { DSH_HOME } from '../paths.js'
import { keys, text, fail } from '../workflow/schema.js'
export const CONFIG_PATH=path.join(DSH_HOME,'dsh-live2d-pet-automation-config.json')
export function loopbackEndpoint(value) {
  let url;try{url=new URL(value)}catch{fail('n8n_invalid_config')}
  if(!['http:','https:'].includes(url.protocol)||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||url.username||url.password||url.search||url.hash||url.pathname!=='/')fail('n8n_invalid_config')
  if(url.hostname==='localhost')url.hostname='127.0.0.1'
  return url.origin
}
export function validateConfig(value) {
  keys(value,['version','endpoint','timeoutMs','workflows'])
  if(value.version!==1)fail('n8n_invalid_config')
  const endpoint=loopbackEndpoint(value.endpoint??'http://127.0.0.1:5678'),timeoutMs=value.timeoutMs??10000
  if(!Number.isInteger(timeoutMs)||timeoutMs<50||timeoutMs>30000)fail('n8n_invalid_config')
  const workflows=value.workflows??{};if(!workflows||Array.isArray(workflows)||typeof workflows!=='object'||Object.keys(workflows).length>30)fail('n8n_invalid_config')
  const approved={}
  for(const [key,w] of Object.entries(workflows)){
    text(key,64,true);if(!/^[a-z][a-z0-9_.-]{0,63}$/.test(key))fail('n8n_invalid_config')
    keys(w,['approved','webhookPath','riskLevel','authEnv','idempotent'])
    if(w.approved!==true||!['read_only','safe_local','external_side_effect'].includes(w.riskLevel)||!/^\/webhook\/[A-Za-z0-9_-]{1,128}$/.test(w.webhookPath)||w.authEnv!==undefined&&!/^DSH_N8N_[A-Z0-9_]{1,64}$/.test(w.authEnv)||w.idempotent!==undefined&&typeof w.idempotent!=='boolean')fail('n8n_invalid_config')
    approved[key]={...w}
  }
  return {version:1,endpoint,timeoutMs,workflows:approved}
}
export function readAutomationConfig(file=CONFIG_PATH){
  try{if(fs.statSync(file).size>32768)fail('n8n_invalid_config');return validateConfig(JSON.parse(fs.readFileSync(file,'utf8')))}
  catch(e){if(e.code==='ENOENT')return validateConfig({version:1,workflows:{}});fail('n8n_invalid_config')}
}
