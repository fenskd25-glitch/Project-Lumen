// Existing G04 checks remain authoritative. This port is for already registered,
// authorized native Schedule deliveries, not arbitrary user/model-supplied scope.
export function scopedScheduleEpisodes({ controlledHost, runtime, core, resources, persistence, sessions, createTaskEpisodes }) {
  return (session, messageId, operation) => controlledHost.withMemorySession(session.id, messageId, ({ namespace }) =>
    runtime.desktop(session.id, messageId, async () => {
      await runtime.sharingAuthorization.validate();
      const record = runtime.sharingAuthorization.assertRecord();
      if (record.scope.desktopAnchor !== session.id) throw Error('AUTHORIZED_DESKTOP_ANCHOR_REQUIRED');
      const guarded = runtime.sharingAuthorization.guardCore(core);
      const bound = {
        openSession: args => guarded.openSession(args), onTurnStart: args => guarded.onTurnStart(args),
        onTurnEnd: args => guarded.onTurnEnd(args), closeEpisode: id => guarded.closeEpisode(id, namespace),
        searchMemory: args => guarded.searchMemory(args), getTrace: (id, ns) => guarded.getTrace(id, ns),
        updateTrace: (id, patch, ns) => guarded.updateTrace(id, patch, ns),
      };
      return operation(createTaskEpisodes({ core: bound, repos: resources, persistence, sessions,
        scope: { agent: 'deepseek-harness', namespace } }));
    }));
}
