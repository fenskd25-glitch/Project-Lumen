/** Remove explicit reasoning envelopes, never infer reasoning from ordinary prose. */
export function finalReplyText(value) {
  if (typeof value !== 'string') return ''
  let text = value.trim()
  for (;;) {
    const tag = /^<(think|analysis|reasoning)>/i.exec(text)
    if (tag) {
      const close = `</${tag[1].toLowerCase()}>`
      const at = text.toLowerCase().indexOf(close, tag[0].length)
      if (at < 0) return ''
      text = text.slice(at + close.length).trim()
      continue
    }
    if (/^🤔[ \t]*思考[:：]/.test(text)) {
      // Exact AstrBot result_decorate Plain envelope; the answer follows this divider.
      const envelope = /^🤔[ \t]*思考[:：][\s\S]*?\r?\n[ \t]*────[ \t]*\r?\n/.exec(text)
      if (!envelope) return ''
      text = text.slice(envelope[0].length).trim()
      continue
    }
    return text
  }
}
