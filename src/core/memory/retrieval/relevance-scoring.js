const groups=[['音乐','纯音乐','无歌词','music','instrumental'],['压力','放松','舒缓','stress','relax'],['陪伴','关系','Lumen','relationship','companionship']]
const groupsFor=text=>groups.map((g,i)=>g.some(term=>text.toLowerCase().includes(term))?i:-1).filter(i=>i>=0)
/** Query interpretation only, after Host admission. Never changes selectors,
 * stored values or authority. Ambiguous subjects/categories do not expand. */
export function normalizeMemoryQuery(query){
  const q=query.trim().replace(/\s+/g,'')
  const other=/项目|任务|公司|团队|朋友|别人|他的|她的|你的|你自己/.test(q)
  if(/目标|(?:长期|长远|人生|未来)(?:计划|想实现|想做成)/.test(q)){
    const personal=/(?:我的|我自己的|本人的)(?:长期|长远|人生|未来)(?:目标|计划)|我(?:长期|长远|未来)想(?:实现|做成)/.test(q)
    return {topic:'user_goal',eligible:personal&&!other,form:null}
  }
  if(/音乐|歌曲|曲子|器乐|纯音乐|人声|歌词/.test(q)&&/我|本人|朋友|他的|她的|你的|别人/.test(q)){
    const instrumental=/不带人声|没有人声|无人声|无歌词|器乐|纯音乐/.test(q)
    const vocal=/有人声|带人声|人声|带歌词|有歌词|声乐/.test(q.replace(/不带人声|没有人声|无人声|无歌词/g,''))
    const preference=/喜好|偏好|口味|喜欢|爱听|我.*压力|放松|舒缓/.test(q)
    return {topic:'user_music',eligible:preference&&!other&&!/不喜欢|不爱听|讨厌/.test(q)&&!(instrumental&&vocal),form:instrumental?'instrumental':vocal?'vocal':null}
  }
  return null
}
export function semanticMatch(query,description,record={}){
  if(record.type==='fact'){
    const scope=normalizeMemoryQuery(query)
    if(scope){
      if(!scope.eligible)return 0
      if(scope.topic==='user_goal')return record.key==='long_term_goal'&&!/^(?:项目|任务|公司|团队|朋友|他|她)/.test(description)?1:0
      if(record.key!=='music_preference')return 0
      if(!scope.form)return 1 // Retrieve the confirmed preference; do not infer its genre.
      if(/不喜欢|讨厌|不爱/.test(description))return 0
      const instrumental=/纯音乐|器乐|无歌词|无人声/.test(description)
      const vocal=/人声|声乐|哼唱|清唱|阿卡贝拉/.test(description.replace(/无人声|没有人声|不带人声/g,''))
      return scope.form==='instrumental'?(instrumental&&!vocal?1:0):(vocal&&!instrumental?1:0)
    }
  }
  const a=groupsFor(query),b=groupsFor(description)
  if(a.length){
    if(!/推荐|偏好|喜欢|我的|适合我|我.*压力|压力.*大|放松|舒缓|陪伴|关系|recommend|prefer|relax|my\b/i.test(query))return 0
    return a.some(i=>b.includes(i))?1:0
  }
  const tokens=query.toLowerCase().match(/[a-z]{3,}|[\u4e00-\u9fff]{2,}/g)||[]
  return tokens.some(t=>description.toLowerCase().includes(t))?.7:0
}
export function relevanceScore({semanticMatch,importance,confidence,recency,usageFrequency}){
  if(![semanticMatch,importance,confidence,recency,usageFrequency].every(v=>Number.isFinite(v)&&v>=0&&v<=1))throw Error('memory_retrieval_score_invalid')
  // No recency/usage score can make an unrelated record eligible.
  if(semanticMatch<.5||confidence<.6)return 0
  return .5*semanticMatch+.2*importance+.2*confidence+.08*recency+.02*usageFrequency
}
