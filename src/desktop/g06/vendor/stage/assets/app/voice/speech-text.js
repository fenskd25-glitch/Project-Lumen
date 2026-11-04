/** Conservative output-only extraction. Presentation.text always remains the display text. */
const MAX_DIRECTION_CHARS = 40
const prefix = '(?:(?:轻轻|轻|微微|稍微|缓缓|默默|悄悄|忽然|突然|有些|有点|略显|略微|忍不住|不禁|我|她|他)\\s*)*'
const actions = [
  '(?:笑|微笑|轻笑|苦笑)(?:了)?(?:一(?:下|声|笑))?',
  '叹(?:气|息|了?(?:一)?口气)(?:了)?',
  '(?:看|望|瞥)(?:了)?(?:你|他|她)(?:一眼)?',
  '(?:歪|点|摇)(?:了)?(?:歪|点|摇)?头',
  '眨(?:了)?(?:眨)?眼(?:睛)?',
  '(?:趴|靠)(?:在)?(?:桌边|桌上|桌旁|椅背|窗边)(?:发呆)?',
  '(?:抱)(?:着)?(?:手臂|胳膊|枕头)',
  '(?:哼)(?:了)?(?:一声)?',
  '(?:沉默|无奈|害羞|脸红|撇嘴|发呆|叹气)(?:了)?(?:一下|片刻)?',
]
const chineseDirection = new RegExp(`^${prefix}(?:${actions.join('|')})[。！!…]*$`, 'u')
const englishDirection = /^(?:(?:softly|quietly|gently)\s+)?(?:smiles?|laughs?|sighs?|blushes?|nods?|shrugs?|looks? away|looks? at you|shakes? (?:her |his |my )?head|tilts? (?:her |his |my )?head)[.!…]*$/i

function isDirection(content, text, start, end) {
  const value = content.trim()
  if (!value || Array.from(value).length > MAX_DIRECTION_CHARS) return false
  // Inline argument / word explanations are not stage directions, even for cue words.
  const before = text.slice(0, start), after = text.slice(end)
  if (/[A-Za-z0-9_]$/.test(before) || /(?:读作|写作|记作|词语|符号|参数)\s*$/.test(before) ||
      /^\s*(?:表示|指的是|的意思|这个字|这个词)/.test(after)) return false
  return chineseDirection.test(value) || englishDirection.test(value)
}

export function extractSpeechText(displayText) {
  if (typeof displayText !== 'string') return ''
  let output = '', removed = false
  for (let i = 0; i < displayText.length;) {
    const open = displayText[i], close = open === '（' ? '）' : open === '(' ? ')' : null
    if (close) {
      // Keep nested/unfinished parentheses intact (including technical O(n) explanations).
      const stack = [close]; let end = i + 1
      for (; end < displayText.length && stack.length; end++) {
        const char = displayText[end]
        if (char === '(' || char === '（') stack.push(char === '(' ? ')' : '）')
        else if (char === stack.at(-1)) stack.pop()
      }
      if (!stack.length) {
        const content = displayText.slice(i + 1, end - 1)
        if (isDirection(content, displayText, i, end)) removed = true
        else output += displayText.slice(i, end)
        i = end; continue
      }
    } else if (open === '*' && displayText[i - 1] !== '*' && displayText[i + 1] !== '*') {
      const end = displayText.indexOf('*', i + 1)
      if (end > i && displayText[end + 1] !== '*' && isDirection(displayText.slice(i + 1, end), displayText, i, end + 1)) {
        removed = true; i = end + 1; continue
      }
    }
    output += displayText[i++]
  }
  const speech = output.replace(/\s+/gu, ' ').trim()
  // A punctuation-only remainder of a stage direction is not an utterance.
  return removed && /^[\s。！？!?,，；;：:…、.]*$/u.test(speech) ? '' : speech
}
