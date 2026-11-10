import fs from 'node:fs';
import { byteRange } from './local-music-files.mjs';
import { pipeline } from 'node:stream/promises';
import { createMusicLyrics } from './music-lyrics.mjs';
export function registerMusicHostRoutes({route,json,broker,files,resolveSession,lyrics=createMusicLyrics()}) {
  let streams=0;const active=new Set();
  const reply=(res,status,value)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));};
  route('prefix','/dsh-pet/sing-song/lyrics',async(req,res)=>{
    if(req.method!=='GET'){res.statusCode=405;res.end();return;}
    try{
      const owner=await resolveSession(req),url=new URL(req.url,'http://127.0.0.1:3080');
      const id=url.pathname.slice('/dsh-pet/sing-song/lyrics/'.length),token=url.searchParams.get('token');
      const ref=broker.streamPermit(owner,id,token),file=files.resolve(ref,owner);
      const value=await lyrics(file.path);
      // A lookup may finish after stop, replacement or a primary-session change.
      if(await resolveSession(req)!==owner||broker.streamPermit(owner,id,token)!==ref)throw Error('STALE_CLAIM');
      files.resolve(ref,owner);
      res.setHeader('Referrer-Policy','no-referrer');reply(res,200,value);
    }catch{reply(res,403,{status:'unavailable',cues:[]});}
  });
  route('exact','/dsh-pet/sing-song/control',async(req,res)=>{
    if(req.method!=='POST'){res.statusCode=405;res.end();return;}
    try{const owner=await resolveSession(req),body=await json(req,res);if(!body)return;
      const value=await broker.control(owner,body.requestId,body.action).done;reply(res,200,value);
    }catch(error){reply(res,409,{error:error.code||'CONTROL_REJECTED'});}
  });
  route('exact','/dsh-pet/sing-song/audio-lease',async(req,res)=>{
    if(req.method!=='POST'){res.statusCode=405;res.end();return;}
    try{const owner=await resolveSession(req),body=await json(req,res);if(!body)return;
      if(body.action==='release'){
        const state=broker.inspect();if(state.owner!==owner)throw Error('LEASE_OWNER');
        reply(res,200,{released:broker.releaseReservation(body.leaseId)});return;
      }
      if(!['tts','native-sing'].includes(body.kind))throw Error('INVALID_KIND');
      const lease=broker.reserve({ownerSessionId:owner,jobId:crypto.randomUUID(),kind:body.kind,replaceTts:body.kind==='tts'});
      reply(res,200,{leaseId:lease.id});
    }catch{reply(res,409,{error:'AUDIO_BUSY_OR_UNVERIFIED'});}
  });
  route('prefix','/dsh-pet/sing-song/stream',async(req,res)=>{
    if(!['GET','HEAD'].includes(req.method)){res.statusCode=405;res.end();return;}
    let file,input,stage='session';
    try{
      const owner=await resolveSession(req),url=new URL(req.url,'http://127.0.0.1:3080');
      const id=url.pathname.slice('/dsh-pet/sing-song/stream/'.length);
      stage='claim';
      const ref=broker.streamPermit(owner,id,url.searchParams.get('token'));
      if(streams>=2)throw Error('STREAM_LIMIT');
      stage='source';file=files.open(ref,owner);stage='range';const range=byteRange(req.headers.range,file.size);
      res.statusCode=range.status;res.setHeader('Content-Type',file.mime);res.setHeader('Accept-Ranges','bytes');
      res.setHeader('Content-Length',String(range.end-range.start+1));res.setHeader('Referrer-Policy','no-referrer');
      if(range.status===206)res.setHeader('Content-Range',`bytes ${range.start}-${range.end}/${file.size}`);
      if(req.method==='HEAD'){fs.closeSync(file.fd);file=null;res.end();return;}
      stage='stream';input=fs.createReadStream(file.path,{fd:file.fd,autoClose:true,start:range.start,end:range.end,highWaterMark:65536});file=null;
      streams++;active.add(input);input.once('close',()=>{streams--;active.delete(input);});
      const abort=()=>input.destroy();req.once('aborted',abort);
      try{await pipeline(input,res);}finally{req.removeListener('aborted',abort);input.destroy();}
    }catch(error){if(file)fs.closeSync(file.fd);if(!res.headersSent){
      const code=error.message==='INVALID_RANGE'?'INVALID_RANGE':error.message==='STREAM_LIMIT'?'STREAM_LIMIT':stage==='source'?(['EACCES','EPERM'].includes(error.code)?'SOURCE_ACCESS_DENIED':error.code==='ENOENT'?'SOURCE_NOT_FOUND':error.message==='INVALID_FILE_REFERENCE'?'SOURCE_REFERENCE_INVALID':'SOURCE_READ_FAILED'):stage==='claim'?'STREAM_CLAIM_REJECTED':stage==='session'?'SESSION_REQUIRED':'STREAM_READ_FAILED';
      res.statusCode=error.message==='INVALID_RANGE'?416:403;res.setHeader('X-GVA-Stream-Error',code);res.end();
    }else res.destroy();}
  });
  return {broker,streamCount:()=>streams,close:()=>{for(const stream of active)stream.destroy();}};
}
