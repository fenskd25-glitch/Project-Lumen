import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

/** Fail-closed atomic rename; never fall back to truncating the last good state. */
export function saveWorkflow(file, state) {
  fs.mkdirSync(path.dirname(file), { recursive:true })
  const temporary = file + '.' + randomUUID() + '.tmp'
  try { fs.writeFileSync(temporary, JSON.stringify(state), {mode:0o600}); fs.renameSync(temporary,file) }
  finally { try { fs.unlinkSync(temporary) } catch {} }
}
export function loadWorkflow(file, validate) {
  try {
    if (fs.statSync(file).size > 131072) throw Error()
    return {state:validate(JSON.parse(fs.readFileSync(file,'utf8'))), error:false}
  } catch (error) { return {state:null,error:error.code !== 'ENOENT'} }
}
