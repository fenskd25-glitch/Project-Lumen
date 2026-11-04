import fs from 'node:fs'
// Reuse strict atomic writes; Automation's bounded UTF-8 history needs a larger read cap.
export { saveWorkflow as saveAutomation } from '../workflow/store.js'
export function loadAutomation(file,validate){
  try{if(fs.statSync(file).size>262144)throw Error();return{state:validate(JSON.parse(fs.readFileSync(file,'utf8'))),error:false}}
  catch(error){return{state:null,error:error.code!=='ENOENT'}}
}
