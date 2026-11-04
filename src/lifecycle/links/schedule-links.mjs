import { createHash } from 'node:crypto';
import { copyFile } from 'node:fs/promises';
import { ROOT_CONTEXT, trace, SpanStatusCode } from '@opentelemetry/api';
import { TracerProvider } from '@opentelemetry/sdk-trace';

const hash = value => createHash('sha256').update(String(value)).digest('hex');

// Composition port only. The caller supplies the existing P1 bootstrap's
// processor/exporter and existing G04-scoped H01 service; none is recreated.
export function installScheduleLinks(ctx, { observation, traceFile, registeredTasks, withEpisodeService, onResult }) {
  const provider = new TracerProvider({ spanProcessors: [observation.processor] });
  const tracer = provider.getTracer('lumen.schedule.integration', '1.0.0');
  const starts = new Map(), pending = new Map(), records = [];
  const key = (sessionId, turn) => JSON.stringify([sessionId, turn]);
  const context = state => trace.setSpan(ROOT_CONTEXT, state.span);
  const attrs = state => ({ 'dsh.session_hash': hash(state.session.id), 'dsh.turn': state.turn,
    'dsh.request_hash': hash(state.message.id), 'schedule.message_id': state.message.id,
    'request.source': 'schedule', 'request.id_basis': 'native-message-id-no-rpc-id' });
  function child(state, name, attributes = {}) {
    return tracer.startSpan(name, { attributes: { ...attrs(state), ...attributes } }, context(state));
  }
  async function correlate() {
    const catalog = await ctx.schedule.catalog();
    for (const state of pending.values()) {
      if (!state.terminal || state.finalizing) continue;
      const matches = catalog.filter(row => row.sessionId === state.session.id && row.lastDelivery?.messageId === state.message.id);
      if (!matches.length) continue; // Wait for the existing schedule/changed acknowledgment.
      state.finalizing = true;
      const result = { sessionId: state.session.id, turn: state.turn, messageId: state.message.id,
        rpcRequestId: null, nativeRunId: null, traceId: state.span.spanContext().traceId,
        deliveries: matches.map(row => ({ scheduleId: row.id, ...row.lastDelivery })), episode: null };
      const linked = child(state, 'schedule.delivery.link', {
        'schedule.ids': matches.map(row => row.id), 'schedule.delivery_verified': true,
        'schedule.scheduled_at': matches.map(row => row.lastDelivery.scheduledAt),
      }); linked.end();
      try {
        // Do not select one task out of an ambiguous recurring reminder batch.
        const task = matches.length === 1 ? registeredTasks.get(matches[0].id) : null;
        if (task) {
          if (task.sessionId !== state.session.id) throw Error('SCHEDULE_TASK_SESSION_MISMATCH');
          // Immutable evidence snapshot of already exported real spans; later
          // capture spans must not invalidate the hash recorded by frozen H01.
          if (task.traceEvidencePath) { await provider.forceFlush(); await copyFile(traceFile, task.traceEvidencePath); }
          const span = child(state, 'memos.episode.capture', { 'schedule.id': matches[0].id });
          try {
            result.episode = await withEpisodeService(state.session, state.message.id,
              service => service.onSessionEvent(state.session, state.terminal, task));
            span.setStatus({ code: SpanStatusCode.OK });
          } catch (error) { span.setStatus({ code: SpanStatusCode.ERROR }); throw error; }
          finally { span.end(); }
        }
      } catch (error) { result.error = String(error.message); }
      await provider.forceFlush(); records.push(result); pending.delete(key(state.session.id, state.turn));
      await onResult?.(result);
    }
  }
  const releases = [ctx.on('session/event', (session, event) => {
    if (event.type === 'turn/start') { starts.set(session.id, event); return; }
    const state = pending.get(key(session.id, event.data.turn));
    if (!state || event.data.turn !== undefined && event.data.turn !== state.turn) return;
    if (event.type === 'tool/call') state.tools.set(event.data.callId,
      child(state, 'dsh.tool', { 'tool.name': event.data.name, 'tool.call_id': event.data.callId }));
    if (event.type === 'tool/result') {
      const id = event.data.message?.toolCallId ?? event.data.callId, span = state.tools.get(id);
      span?.setStatus({ code: event.data.message?.isError ? SpanStatusCode.ERROR : SpanStatusCode.OK });
      span?.end(event.time); state.tools.delete(id);
    }
    if (event.type === 'turn/end') {
      state.terminal = event;
      for (const span of state.tools.values()) { span.setStatus({ code: SpanStatusCode.ERROR }); span.end(event.time); }
      state.span.setAttribute('dsh.terminal', event.data.reason.kind);
      state.span.setStatus({ code: event.data.reason.kind === 'completed' ? SpanStatusCode.OK : SpanStatusCode.ERROR });
      state.span.end(event.time); starts.delete(session.id);
      void correlate().catch(error => ctx.logger.warn('schedule-links: ' + error.message));
    }
  }), ctx.on('agent/inbox/claimed', ({ agent, message, turn }) => {
    if (message.source?.kind !== 'schedule') return;
    const start = starts.get(agent.session.id);
    if (!start || start.data.turn !== turn) throw Error('SCHEDULE_NATIVE_TURN_START_REQUIRED');
    const state = { session: agent.session, message, turn, tools: new Map() };
    state.span = tracer.startSpan('dsh.schedule.turn', { startTime: start.time, attributes: attrs(state) });
    pending.set(key(agent.session.id, turn), state);
  }), ctx.on('schedule/changed', () => {
    void correlate().catch(error => ctx.logger.warn('schedule-links: ' + error.message));
  })];
  return { records, provider, processor: observation.processor, exporter: observation.exporter,
    async dispose() { for (const release of releases) release(); await provider.forceFlush(); } };
}
