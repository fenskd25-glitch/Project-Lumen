import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {pathToFileURL} from 'node:url';

// JSON is an inspectable payload, never commit evidence. The existing immutable
// files remain; a small native SQLite ledger supplies the Windows commit point.
// No rename/directory-fsync emulation and no success inferred from an ended field.
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
function recoveryFailure(error){
 if((error.errcode&255)===5||(error.errcode&255)===6){const wrapped=new Error('COMMIT_RECOVERY_BUSY',{cause:error});wrapped.code='COMMIT_RECOVERY_BUSY';wrapped.retryable=true;return wrapped;}
 return error;
}
// Caller owns this private GVA requests directory (service.verifyPrivate runs
// first). Never recover a supplied arbitrary database, a link, or a shared file.
// SQLite owns the journal protocol and lock negotiation; we never edit/delete a
// journal ourselves. This entry performs no DDL or application-row mutation.
export function initializeCommitDirectory(dir){
 const dbFile=path.join(dir,'.gva-commits.sqlite'),journal=dbFile+'-journal';
 if(fs.lstatSync(dir).isSymbolicLink())throw Error('STORAGE_UNSAFE');
 for(const p of [dbFile,journal])if(fs.existsSync(p)){const st=fs.lstatSync(p);if(st.isSymbolicLink()||!st.isFile()||st.nlink!==1)throw Error('COMMIT_LEDGER_UNSAFE');}
 if(!fs.existsSync(journal))return;
 if(!fs.existsSync(dbFile))throw Error('COMMIT_LEDGER_UNRECOGNIZED');
 const header=Buffer.alloc(16),fd=fs.openSync(dbFile,'r');try{fs.readSync(fd,header,0,16,0)}finally{fs.closeSync(fd)}
 if(header.toString('binary')!=='SQLite format 3\0')throw Error('COMMIT_LEDGER_UNRECOGNIZED');
 // URI mode=rw refuses a missing DB instead of silently creating one if it
 // disappears between the ownership/header checks and SQLite's open.
 const db=new DatabaseSync(pathToFileURL(dbFile).href+'?mode=rw',{readOnly:false,timeout:250});let first,transaction=false;
 try{
  db.exec('PRAGMA synchronous=EXTRA; BEGIN EXCLUSIVE');transaction=true;
  if(db.prepare('PRAGMA journal_mode').get().journal_mode!=='delete')throw Error('COMMIT_MODE_UNAVAILABLE');
  if(db.prepare('PRAGMA quick_check').get().quick_check!=='ok')throw Error('COMMIT_LEDGER_CORRUPT');
  const columns=db.prepare('PRAGMA table_info(commits)').all();
  if(columns.length!==2||columns[0].name!=='name'||columns[0].pk!==1||columns[1].name!=='digest'||columns[1].notnull!==1)throw Error('COMMIT_LEDGER_UNRECOGNIZED');
  db.exec('COMMIT');transaction=false;
 }catch(error){first=recoveryFailure(error);if(transaction)try{db.exec('ROLLBACK')}catch{}throw first;}
 finally{try{db.close()}catch(error){if(!first)throw error;}}
}
function ledger(file,write,fn){
 const dir=path.dirname(file),dbFile=path.join(dir,'.gva-commits.sqlite');
 for(const p of [dir,dbFile,dbFile+'-journal'])if(fs.existsSync(p)&&fs.lstatSync(p).isSymbolicLink())throw Error('STORAGE_UNSAFE');
 if(!write&&!fs.existsSync(dbFile))throw Error('RECORD_UNCOMMITTED');
 if(!write)initializeCommitDirectory(dir);
 const db=new DatabaseSync(dbFile,{readOnly:!write,timeout:5000});
 try{
  if(write){
   if(db.prepare('PRAGMA journal_mode=DELETE').get().journal_mode!=='delete')throw Error('COMMIT_MODE_UNAVAILABLE');
   db.exec('PRAGMA synchronous=EXTRA');
   if(db.prepare('PRAGMA synchronous').get().synchronous!==3)throw Error('COMMIT_SYNC_UNAVAILABLE');
   db.exec('CREATE TABLE IF NOT EXISTS commits (name TEXT PRIMARY KEY, digest TEXT NOT NULL)');
  }
  return fn(db,path.basename(file));
 }catch(error){throw recoveryFailure(error);
 }finally{db.close();}
}
function confirm(file,bytes){
 ledger(file,true,(db,name)=>{
  db.exec('BEGIN IMMEDIATE');
  try{db.prepare('INSERT OR REPLACE INTO commits VALUES (?,?)').run(name,digest(bytes));db.exec('COMMIT');}
  catch(error){try{db.exec('ROLLBACK')}catch{}throw error;}
 });
}
export function saveCommittedNew(file,value){
 const bytes=Buffer.from(JSON.stringify(value,null,2));
 // Invalidate a prior filename's commit before reuse (e.g. active fence).
 if(fs.existsSync(file))throw Error('EEXIST');
 ledger(file,true,(db,name)=>db.prepare('DELETE FROM commits WHERE name=?').run(name));
 const fd=fs.openSync(file,'wx',0o600);let first;
 try{fs.writeFileSync(fd,bytes);fs.fsyncSync(fd);}catch(error){first=error;throw error;}
 finally{try{fs.closeSync(fd)}catch(error){if(!first)throw error;}}
 confirm(file,bytes);
}
export function readCommitted(file){
 if(fs.lstatSync(file).isSymbolicLink())throw Error('STORAGE_UNSAFE');
 const bytes=fs.readFileSync(file),expected=ledger(file,false,(db,name)=>db.prepare('SELECT digest FROM commits WHERE name=?').get(name)?.digest);
 if(!expected||digest(bytes)!==expected)throw Error('RECORD_UNCOMMITTED');
 return JSON.parse(bytes);
}
// Only the still-live writer, holding the original intended record/ACK, may
// retry. Restart does not adopt a complete-looking uncommitted JSON payload.
export function retryCommit(file,value){
 const expected=Buffer.from(JSON.stringify(value,null,2));
 if(fs.lstatSync(file).isSymbolicLink()||!fs.readFileSync(file).equals(expected))throw Error('COMMIT_DRIFT');
 const fd=fs.openSync(file,'r+');try{fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
 confirm(file,expected);return readCommitted(file);
}
