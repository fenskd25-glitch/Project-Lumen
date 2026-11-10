// Actions confer intent; a title containing 唱/翻唱 is still just a title.
const prefix=/^(?:(?:Lumen|Lumen)[，,:：\s]*)?(?:(?:请|麻烦|能不能|可以|你能|你可以|能否)(?:你)?\s*)?(?:(?:给我|帮我|为我)\s*)?(?:你\s*)?/;
const singing=/^(?:(?:我想听你|想听你|听你|用你的声音|用Lumen的声音)\s*)?(?:重新)?(?:翻唱|清唱|演唱|唱(?:一下|一首|首|一段|段)?|sing\b)\s*([\s\S]*)$/i;
const music=/^(?:(?:随便|随机)\s*)?(?:我想听|想听|播放|放|听|来点)(?:一下|一首|首|一曲|个)?\s*([\s\S]*)$/;
const generic=/^(?:(?:一|这|那)?首)?(?:歌(?:曲)?|音乐)(?:听(?:听|一下)?)?$/;
const quoted=/^[《「『“"'‘]/;

function target(value,forSinging=false){
  const text=String(value||'').trim();
  const bracket=/^[《「『“"]([^》」』”"\n]{1,60})[》」』”"]/.exec(text);
  if(bracket){
    if(forSinging)return bracket[1].trim();
    const suffix=text.slice(bracket[0].length).trim();
    if(!suffix||/^(?:给我听|听一下|听听|好不好|好吗|吧|吗|[，,。！？!?；;]|(?:使用|用)?低内存模式)/.test(suffix))return bracket[1].trim();
    return `${bracket[1]} ${suffix}`.trim();
  }
  const title=(forSinging?text.split(/[，,。！？!?；;\n]/,1)[0]:text).replace(/\s*(?:使用|用)?低内存模式[\s\S]*$/,'')
    .replace(/\s*(?:不要|不)复用[\s\S]*$/,'')
    .replace(/(?:给我听|听一下|听听|好不好|好吗|吧)\s*$/,'').trim();
  if(!title||forSinging&&title.length>60||generic.test(title.replace(/[，,。.!！?？]/g,'')))return undefined;
  return title;
}

export function routeRequest(text){
  const value=String(text||'').normalize('NFKC').trim();
  const command=value.replace(/^(?:使用|用)?低内存模式[，,\s]*/,'').replace(prefix,'').replace(/^(?:使用|用)?低内存模式[，,\s]*/,'');
  if(!command||/^(?:不要|不用|别|不许|禁止)/.test(command))return {kind:'chat',text};
  if(/^(?:会不会唱|唱歌好听吗|喜欢唱|能唱吗|唱歌怎么样|唱吗)[?？]?$/.test(command))return {kind:'chat',text};
  const sing=singing.exec(command);
  if(sing)return {kind:'singing',text,song:target(sing[1],true)};
  const play=music.exec(command);
  if(play){
    const raw=play[1].trim(),artist=!quoted.test(raw)&&/^(.+?)的(?:歌(?:曲)?|音乐)(?:听(?:听|一下)?)?[。.!！?？]*$/.exec(raw);
    return artist?{kind:'music',text,artist:artist[1].trim()}:{kind:'music',text,song:target(raw)};
  }
  if(/^(?:点歌|来一首)/.test(command))return {kind:'ambiguous',text};
  return {kind:'chat',text};
}

export function detectSingingRequest(text){return routeRequest(text).kind==='singing';}
export function extractSong(text){return routeRequest(text).song;}
