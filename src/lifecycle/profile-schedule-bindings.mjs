// Operator-reviewed native Schedule IDs only. The existing integration owns
// approval hashes, desktop scope, task context, and tool/path enforcement.
export default {
  name:'lumen-character-schedule-bindings',
  inject:['lumenScheduleIntegration'],
  async apply(ctx,config={}){
    for(const {scheduleId,approvalId} of config.bindings??[]){
      await ctx.lumenScheduleIntegration.bindSchedule(scheduleId,approvalId);
      ctx.logger.info(`character-schedule-binding: bound ${scheduleId} -> ${approvalId}`);
    }
  },
};
