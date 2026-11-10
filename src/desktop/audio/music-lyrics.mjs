import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const normalize=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[\p{P}\p{Z}\s]/gu,'');
const MAX_BYTES=256*1024;
export function parseLrc(text){
  if(typeof text!=='string'||Buffer.byteLength(text)>MAX_BYTES)return [];
  const offset=Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000;
  const cues=[];
  for(const line of text.split(/\r?\n/)){
    const times=[...line.matchAll(/\[(\d{1,3}):([0-5]\d(?:\.\d{1,3})?)\]/g)];
    if(!times.length)continue;
    const words=line.slice(times.at(-1).index+times.at(-1)[0].length).replace(/<\d+:\d+(?:\.\d+)?>/g,'').trim().slice(0,500);
    for(const time of times)cues.push({time:Math.max(0,Number(time[1])*60+Number(time[2])+offset),text:words});
  }
  return cues.sort((a,b)=>a.time-b.time).slice(0,5000);
}

// Metadata only leaves the machine. No audio, paths, desktop passes or claim tokens.
export function createMusicLyrics({fetchImpl=globalThis.fetch,now=Date.now,loadLibrary=()=>JSON.parse(fs.readFileSync(path.join(os.homedir(),'lumen-Singing','gva','library.json'),'utf8'))}={}){
  const cache=new Map(),pending=new Map();let retryAt=0;
  async function remote(song){
    const key=JSON.stringify([song.title,song.artist,song.duration]);
    const saved=cache.get(key);if(saved&&saved.until>now())return saved.value;
    if(pending.has(key))return pending.get(key);
    if(now()<retryAt)return {status:'unavailable',cues:[]};
    const work=(async()=>{
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
      let result={status:'not-found',cues:[]};
      try{
        const url=new URL('https://lrclib.net/api/get');
        url.searchParams.set('track_name',String(song.title).slice(0,200));url.searchParams.set('artist_name',String(song.artist).slice(0,200));
        if(Number.isFinite(song.duration)&&song.duration>0)url.searchParams.set('duration',String(song.duration));
        const response=await fetchImpl(url,{signal:controller.signal,redirect:'error',headers:{'User-Agent':'lumenLyrics/1.0 (https://github.com/3Asterism/dsh-whale-girl-live2d-custom)','Accept':'application/json'}});
        if(response.status===429){retryAt=now()+Math.max(60,Math.min(3600,Number(response.headers.get('retry-after'))||60))*1000;throw Error('RATE_LIMIT');}
        if(response.status===404)throw Error('NOT_FOUND');
        if(!response.ok)throw Error('PROVIDER_UNAVAILABLE');
        const chunks=[];let bytes=0;
        for await(const chunk of response.body){bytes+=chunk.length;if(bytes>MAX_BYTES){controller.abort();throw Error('RESPONSE_LIMIT');}chunks.push(chunk);}
        const value=JSON.parse(Buffer.concat(chunks).toString('utf8'));
        const records=Array.isArray(value)?value:[value];
        if(!records.every(item=>item&&typeof item==='object'))throw Error('INVALID_RESPONSE');
        // Preserve version text and duration: original lyrics must not time a DJ remix.
        const candidates=records.filter(item=>normalize(item.trackName)===normalize(song.title)&&normalize(item.artistName)===normalize(song.artist)&&(!Number.isFinite(song.duration)||song.duration<=0||Math.abs(item.duration-song.duration)<=2));
        if(candidates.length===1){
          const item=candidates[0];
          if(item.instrumental===true)result={status:'instrumental',cues:[]};
          else{const cues=parseLrc(item.syncedLyrics);if(cues.some(cue=>cue.text))result={status:'synced',source:'LRCLIB',cues};}
        }
      }catch(error){result={status:error.message==='NOT_FOUND'?'not-found':'unavailable',cues:[]};}
      finally{clearTimeout(timer);}
      if(cache.size>=64)cache.delete(cache.keys().next().value);
      cache.set(key,{value:result,until:now()+(result.status==='synced'||result.status==='instrumental'?86400000:300000)});
      return result;
    })();
    pending.set(key,work);try{return await work;}finally{pending.delete(key);}
  }
  return async filePath=>{
    try{
      const song=loadLibrary().songs?.find(item=>item.path===filePath);
      if(!song)return {status:'not-found',cues:[]};
      if(song.instrumental===true||/(?:纯音乐|伴奏|\binstrumental\b)/i.test(song.title))return {status:'instrumental',cues:[]};
      const sidecar=filePath.slice(0,-path.extname(filePath).length)+'.lrc';
      try{
        const stat=fs.lstatSync(sidecar);
        if(stat.isFile()&&!stat.isSymbolicLink()&&stat.size<=MAX_BYTES){const cues=parseLrc(fs.readFileSync(sidecar,'utf8'));if(cues.some(cue=>cue.text))return {status:'synced',source:'local',cues};}
      }catch{}
      if(!song.title||!song.artist)return {status:'not-found',cues:[]};
      return await remote(song);
    }catch{return {status:'unavailable',cues:[]};}
  };
}
