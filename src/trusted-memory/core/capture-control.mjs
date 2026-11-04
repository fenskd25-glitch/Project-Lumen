import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {randomUUID,createHash} from 'node:crypto';
export function createCaptureControl({home,confirm,captureModule}){
 const load=async()=>captureModule??import(pathToFileURL(path.join(home,'profiles/web/node_modules/@xmanrui/dsh-im/lib/g04-capture-entry.mjs')).href);
 return {
  identityCaptureStatus:async()=>{const module=await load();return module.captureStatus();},
  stopIdentityCapture:async()=>{const module=await load();return module.stopCapture('explicit-management-stop');},
  startIdentityCapture:async()=>{
   const wx=JSON.parse(fs.readFileSync(path.join(home,'integrations/dsh-weixin/config.json'),'utf8')).accounts;
   if(wx.length!==1)throw Error('EXACT_CAPTURE_TARGETS_REQUIRED');
   const targets=[{channel:'weixin',botAccountId:wx[0].botId,senderId:wx[0].ownerUserId,kind:'private'}];
   if(targets.some(t=>[t.botAccountId,t.senderId].some(v=>typeof v!=='string'||!v||v==='*')))throw Error('EXACT_CAPTURE_TARGETS_REQUIRED');
   const bytes=[fs.readFileSync(path.join(home,'integrations/dsh-weixin/config.json'))];
   const hash=x=>createHash('sha256').update(x).digest('hex');
   const scope={action:'capture-private-identities',sessions:targets},scopeDigest=hash(JSON.stringify(scope));
   const answer=await confirm(Object.freeze({...scope,scopeDigest}));
   if(answer?.approved!==true||answer.scopeDigest!==scopeDigest)throw Error('EXPLICIT_CAPTURE_CONFIRMATION_REQUIRED');
   if(!fs.readFileSync(path.join(home,'integrations/dsh-weixin/config.json')).equals(bytes[0]))throw Error('CAPTURE_TARGETS_CHANGED');
   const expected=Object.fromEntries(targets.map(t=>[t.channel,{accountDigest:hash(t.botAccountId),senderDigest:hash(t.senderId)}]));
   const module=await load(),root=path.join(home,'g04/capture',randomUUID());
   const result=await module.startCapture({root,expected,authorize:async()=>true,ttlMs:300000});
   return{armed:true,deadline:result.deadline,scope:'one-private-event-per-channel'};
  }
 };
}
