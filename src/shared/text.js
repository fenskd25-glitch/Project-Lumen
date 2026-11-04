/** 会话消息里的文本抽取。 */

/** 从消息的 content 块数组里抽纯文本（消息块可能是 text / reasoning / image / tool-call）。 */
export function blocksToText(content, { includeReasoning = false } = {}) {
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const b of content) {
    if (!b || typeof b !== 'object') continue
    if (b.type === 'text' && typeof b.text === 'string') parts.push(b.text)
    // 思考块默认不进正文：这条文本既喂给气泡也喂给朗读，混进去就会被念出来。
    else if (includeReasoning && b.type === 'reasoning' && typeof b.text === 'string') parts.push(b.text)
  }
  return parts.join('')
}

export function textOf(message) {
  if (!message) return ''
  return blocksToText(message.content).trim()
}
