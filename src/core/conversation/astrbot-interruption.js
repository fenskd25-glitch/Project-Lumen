import { astrbotCredential } from '../../desktop/g06/vendor/stage/lib/ai/astrbot-credential.js'

/** Existing chat-scope stop endpoint. No dashboard credentials or history writes. */
export async function stopAstrbotSession(settings, { request = fetch, credential = astrbotCredential, interruptedReply, onHistoryFailure } = {}) {
  const signal = AbortSignal.timeout(1500)
  let abort
  const expired = new Promise((_, reject) => { abort = () => reject(Error('stop_timeout')); signal.addEventListener('abort',abort,{once:true}) })
  try {
    const key = await Promise.race([credential(settings),expired])
    signal.throwIfAborted()
    if (typeof key !== 'string' || !key.trim()) return false
    const response = await request(`${settings.baseUrl}/api/v1/chat/sessions/${encodeURIComponent(settings.sessionId)}/stop`, {
      method: 'POST', headers: { 'X-API-Key': key }, redirect: 'error', signal,
      ...(interruptedReply ? { headers: {'X-API-Key':key,'Content-Type':'application/json'},body:JSON.stringify(interruptedReply) } : {}),
    })
    if (!response.ok) return false
    const result = await response.json()
    if (interruptedReply && ['invalid_reference','conversation_missing','conversation_owner','latest_not_plain_reply','unsupported_content','reply_hash_mismatch','conversation_active','history_conflict','storage_unavailable'].includes(result.history_reason)) onHistoryFailure?.(result.history_reason)
    return result.status === 'ok' && (interruptedReply ? result.data?.history_marked === true : Number.isInteger(result.data?.stopped_count) && result.data.stopped_count > 0)
  } finally { signal.removeEventListener('abort',abort) }
}
