import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

const MAX_BYTES=65536
function noLinks(file,io){
  for(let p=path.resolve(file);;p=path.dirname(p)){
    try{if(io.lstatSync(p).isSymbolicLink())throw Error('routine_path_invalid')}
    catch(e){if(e.code!=='ENOENT')throw e}
    if(path.dirname(p)===p)break
  }
}
// Same temporary-file + rename convention as existing stores; fail closed,
// fsync before replace, no direct-write fallback or overwriting corrupt data.
export function createRoutineStore(file,{io=fs,id=randomUUID}={}) {
  let expected
  function load(){
    noLinks(file,io)
    let stat
    try{stat=io.lstatSync(file)}catch(e){if(e.code==='ENOENT'){expected=null;return null}throw Error('routine_store_unavailable')}
    if(!stat.isFile()||stat.size>MAX_BYTES)throw Error('routine_archive_invalid')
    try{const text=io.readFileSync(file,'utf8'),s=JSON.parse(text);if(!s||typeof s!=='object'||Array.isArray(s))throw Error();expected=text;return s}catch{throw Error('routine_archive_invalid')}
  }
  function unchanged(){
    noLinks(file,io)
    try{const current=io.readFileSync(file,'utf8');if(expected===null || current!==expected)throw Error('routine_store_changed')}
    catch(e){if(e.code==='ENOENT'&&expected===null)return;throw Error('routine_store_changed')}
  }
  return {load,save(state){
    const text=JSON.stringify(state);if(Buffer.byteLength(text)>MAX_BYTES)throw Error('routine_archive_limit')
    if(expected===undefined)load()
    unchanged()
    noLinks(file,io);io.mkdirSync(path.dirname(file),{recursive:true,mode:0o700});noLinks(file,io)
    const tmp=file+'.'+id()+'.tmp';let fd,created=false
    try{
      fd=io.openSync(tmp,'wx',0o600);created=true;io.writeFileSync(fd,text);io.fsyncSync(fd);io.closeSync(fd);fd=undefined
      unchanged();io.renameSync(tmp,file);expected=text
    }finally{if(fd!==undefined)io.closeSync(fd);if(created)try{io.unlinkSync(tmp)}catch{}}
  }}
}
