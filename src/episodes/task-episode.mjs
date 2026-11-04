import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const hash = value => createHash('sha256').update(value).digest('hex');
const samePath = (a, b) => path.resolve(a) === path.resolve(b);
const body = episode => JSON.stringify(episode);

// Called only with an existing G04-admitted task scope. No identity enrollment
// or permission decision is made here. Persistence is the native DSH reader.
export function createTaskEpisodes({ core, repos, persistence, scope, sessions }) {
  const key = eventId => `h01:task-event:${hash(JSON.stringify([scope.namespace, eventId]))}`;
  async function events(sessionId) {
    const handle = await persistence.open(sessionId, 'read');
    try {
      if (handle.header.id !== sessionId) throw Error('SOURCE_SESSION_MISMATCH');
      return (await handle.read(handle.inheritedEventCount)).events;
    } finally { await handle.close(); }
  }
  async function artifact(file) {
    const bytes = await readFile(file);
    return { path: path.resolve(file), sha256: hash(bytes) };
  }
  async function traceEvidence(file, sessionId, turn) {
    if (!file) return null;
    const bytes = await readFile(file);
    const spans = bytes.toString('utf8').trim().split('\n').map(line => JSON.parse(line));
    const matching = spans.filter(s => s.attributes?.['dsh.session_hash'] === hash(sessionId)
      && s.attributes?.['dsh.turn'] === turn);
    return matching.length ? { path: path.resolve(file), sha256: hash(bytes),
      trace_ids: [...new Set(matching.map(s => s.traceId))], span_ids: matching.map(s => s.spanId) } : null;
  }
  async function terminal(sessionId, turn, task) {
    // Only explicitly registered file-delivery tasks, never arbitrary chat.
    if (!task?.artifactPath) return null;
    const rows = await events(sessionId);
    const start = rows.find(e => e.type === 'turn/start' && e.data.turn === turn);
    const end = rows.find(e => e.type === 'turn/end' && e.data.turn === turn && e.seq > start?.seq);
    if (!start || !end) return null;
    const eventId = `${sessionId}:${turn}:${end.seq}`;
    const saved = repos.kv.get(key(eventId), null);
    if (saved) return { ...saved, duplicate: true };
    const batch = rows.filter(e => e.seq >= start.seq && e.seq <= end.seq);
    const writes = batch.filter(e => e.type === 'tool/call' && e.data.name === 'write').map(e => {
      const args = JSON.parse(e.data.arguments);
      const result = batch.find(r => r.type === 'tool/result' && r.seq > e.seq && r.data.message?.toolCallId === e.data.callId);
      return { event: e, args, result };
    }).filter(w => samePath(w.args.file_path, task.artifactPath));
    const reason = end.data.reason.kind;
    let outcome = reason === 'completed' ? 'unverified' : reason === 'cancelled' || reason === 'interrupted'
      || reason === 'aborted' && end.data.reason.reason?.kind === 'user' ? 'cancelled' : 'failed';
    const artifacts = [];
    const write = writes.at(-1);
    if (reason === 'completed' && write?.result?.data.message.isError === false) {
      const ref = await artifact(task.artifactPath);
      if (ref.sha256 === hash(write.args.content)) {
        artifacts.push({ ...ref, kind: 'artifact', call_id: write.event.data.callId, seq: write.result.seq });
        outcome = 'success';
      }
    }
    if (outcome === 'unverified') return null;
    // A checkpoint reference is a real local evidence document, not an
    // unverified model-supplied Git SHA. It is kept separate from the deliverable.
    const checkpoint = task.checkpointPath ? await artifact(task.checkpointPath) : null;
    const source = { session_id: sessionId, turn, start_seq: start.seq, end_seq: end.seq,
      event_digest: hash(JSON.stringify(batch)), checkpoint,
      trace_evidence: await traceEvidence(task.traceEvidencePath, sessionId, turn) };
    const draft = { event_id: eventId, title: task.title, summary: `${task.title}: ${outcome}`,
      occurred_at: new Date(end.time).toISOString(), source_type: 'system_observed', source_ref: source,
      project_ref: task.projectRef, artifact_refs: artifacts, outcome,
      confidence: { basis: 'native-terminal-and-artifact-verification', value: 1 }, corrections: [] };
    const memorySession = `h01-task:${hash(eventId)}`;
    await core.openSession({ agent: scope.agent, namespace: scope.namespace, sessionId: memorySession });
    const prepared = await core.onTurnStart({ agent: scope.agent, namespace: scope.namespace,
      sessionId: memorySession, userText: task.title, turnKey: eventId, ts: end.time });
    const captured = await core.onTurnEnd({ agent: scope.agent, namespace: scope.namespace,
      sessionId: memorySession, episodeId: prepared.query.episodeId, agentText: body(draft),
      toolCalls: [], ts: end.time, contextHints: { h01EventId: eventId } });
    if (!captured.traceId) throw Error('EPISODE_CAPTURE_MISSING');
    const episode = { ...draft, episode_id: captured.episodeId };
    repos.episodes.updateMeta(captured.episodeId, { verifiedTask: episode });
    await core.closeEpisode(captured.episodeId);
    const record = { episode, traceId: captured.traceId };
    repos.kv.set(key(eventId), record);
    return record;
  }
  async function verifySource(episode) {
    const s = episode.source_ref;
    const rows = (await events(s.session_id)).filter(e => e.seq >= s.start_seq && e.seq <= s.end_seq);
    if (hash(JSON.stringify(rows)) !== s.event_digest) return false;
    for (const correction of episode.corrections) {
      const entry = (await events(correction.session_id)).find(e => e.seq === correction.seq && e.type === 'user/message');
      const text = (entry?.data.message ?? entry?.data)?.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
      if (text !== correction.text) return false;
    }
    // A correction may retract a final artifact. Preserve its original hash
    // as history; only effective artifact references are verified for recall.
    for (const ref of episode.artifact_refs) {
      try { if ((await artifact(ref.path)).sha256 !== ref.sha256) return false; }
      catch (error) { if (error.code === 'ENOENT') return false; throw error; }
    }
    return true;
  }
  async function recall(query) {
    const packet = await core.searchMemory({ ...query, agent: scope.agent, namespace: scope.namespace });
    const records = [], seen = new Set();
    for (const hit of packet.hits) {
      if (hit.refKind !== 'trace') continue;
      const trace = await core.getTrace(hit.refId, scope.namespace);
      if (!trace || seen.has(trace.episodeId)) continue;
      const episode = repos.episodes.getById(trace.episodeId)?.meta.verifiedTask;
      if (episode && await verifySource(episode)) {
        records.push({ episode, traceId: trace.id }); seen.add(trace.episodeId);
      }
    }
    // Selection/ranking/limits belong to existing MemOS. No fallback or rescore.
    // Native rendered context has already passed the existing count/character
    // budget. Do not inject full metadata/correction history as a parallel view.
    // Withhold it if any returned task source could not be verified.
    const taskHits = packet.hits.filter(h => h.refKind === 'trace' &&
      repos.episodes.getById(repos.traces.getById(h.refId)?.episodeId)?.meta.verifiedTask);
    const verifiedIds = new Set(records.map(r => r.traceId));
    return { records, injectedContext: taskHits.every(h => verifiedIds.has(h.refId)) ? packet.injectedContext : '',
      explanation: packet.explanation };
  }
  async function correct(eventId, correction) {
    const saved = repos.kv.get(key(eventId), null);
    if (!saved) return null;
    const source = (await events(correction.sessionId)).find(e => e.seq === correction.seq && e.type === 'user/message');
    const text = (source?.data.message ?? source?.data)?.content.filter(c => c.type === 'text').map(c => c.text).join('\n');
    if (!text || text !== correction.text) throw Error('EXPLICIT_CORRECTION_SOURCE_REQUIRED');
    const revision = { source_type: 'user_explicit', session_id: correction.sessionId, seq: source.seq,
      occurred_at: new Date(source.time).toISOString(), text, patch: correction.patch };
    const episode = { ...saved.episode, ...correction.patch,
      original_source_type: saved.episode.original_source_type ?? saved.episode.source_type,
      source_type: 'user_explicit', confidence: { basis: 'explicit-user-correction', value: 1 },
      corrections: [...saved.episode.corrections, revision] };
    // Only effective task result/description/artifacts can be corrected.
    for (const field of Object.keys(correction.patch)) {
      if (!['summary', 'outcome', 'occurred_at', 'artifact_refs'].includes(field)) throw Error('CORRECTION_FIELD_NOT_SUPPORTED');
    }
    const updated = await core.updateTrace(saved.traceId, { agentText: body(episode), summary: episode.summary }, scope.namespace);
    if (!updated) throw Error('CORRECTION_OWNER_MISMATCH');
    repos.episodes.updateMeta(episode.episode_id, { verifiedTask: episode });
    const record = { episode, traceId: saved.traceId };
    repos.kv.set(key(eventId), record);
    return record;
  }
  async function onSessionEvent(session, event, task) {
    if (event.type !== 'turn/end' || !task?.artifactPath) return null;
    // The existing scoped durability barrier must finish before native read.
    if (await sessions.flush(session) !== true) return null;
    return terminal(session.id, event.data.turn, task);
  }
  return { terminal, onSessionEvent, recall, correct };
}
