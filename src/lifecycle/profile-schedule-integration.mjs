import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { renderReminderFraming } from '@deepseek-ai/dsh-schedule';
import { installScheduleLinks } from './links/schedule-links.mjs';
import { scopedScheduleEpisodes } from './links/episode-scope.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const marker='LUMEN_CHARACTER_TASK_V1 ';

export default {name:'lumen-character-schedule-bootstrap',inject:[
  'schedule','agents','agentLoop','sessions','sessionPersistence','tools','systemPrompt','g04TrustedMemory','g04ControlledProfile',
  'lumenEpisodeDependencies','lumenObservationBootstrap',
],async apply(ctx,config={}){
  // This is an operator-supplied approval list, not authorization inferred from
  // a reminder, a model claim or the isolated fixture's previous task Map.
  const approvals=new Map((config.approvedTasks??[]).map(row=>[row.id,Object.freeze(row)]));
  for(const row of approvals.values()){
    if(!row.source?.path||hash(fs.readFileSync(row.source.path))!==row.source.sha256)throw Error('TASK_APPROVAL_SOURCE_REQUIRED');
  }
  const registeredTasks=new Map(),authorized=new Map(),turns=new Map(),boundFrames=new Map();
  const memory=ctx.lumenEpisodeDependencies,observation=ctx.lumenObservationBootstrap;
  const {createTaskEpisodes}=await import(config.episodeModule);
  const withEpisodeService=scopedScheduleEpisodes({controlledHost:ctx.g04ControlledProfile.host,
    runtime:ctx.g04TrustedMemory.runtime,core:memory.core,resources:memory.resources,
    persistence:ctx.sessionPersistence,sessions:ctx.sessions,createTaskEpisodes});
  const links=installScheduleLinks(ctx,{observation,traceFile:observation.outputFile,registeredTasks,withEpisodeService,
    onResult:record=>ctx.emit('character/schedule-result',record)});
  const key=(id,turn)=>JSON.stringify([id,turn]);
  // Native assembly precedes pre-step. Claim makes the already bound task
  // available to assembly; the existing pre-step admission still runs unchanged.
  const claim=ctx.on('agent/inbox/claimed',({agent,message,turn})=>{
    if(message.source?.kind!=='schedule')return;
    const frame=message.content.filter(b=>b.type==='text').map(b=>b.text).join('\n');
    const approval=boundFrames.get(key(agent.session.id,frame));
    if(approval)turns.set(key(agent.session.id,turn),approval);
  });
  // Use the same admitted task as the execution guard, not the reminder label.
  const taskContext=ctx.systemPrompt.context({name:'lumen-authorized-schedule-task',order:20,text:({agent})=>{
    if(!agent)return '';
    const session=agent.session;
    const turn=session.snapshotEvents(0).filter(e=>e.type==='turn/start').at(-1)?.data.turn;
    const approval=turns.get(key(session.id,turn));
    return approval?.taskContext??'';
  }});
  const owned=message=>message?.source?.kind==='schedule'&&message.content.some(block=>block.type==='text'&&block.text.includes(marker));
  const admission=ctx.on('agent/pre-step',async(payload,next)=>{
    const decision=await next();if(decision.kind!=='enter'||payload.step!==1)return decision;
    const messages=decision.messages.filter(owned);if(!messages.length)return decision;
    const catalog=await ctx.schedule.catalog();
    const matches=catalog.filter(record=>record.sessionId===payload.agent.session.id&&messages.some(message=>
      message.content.filter(b=>b.type==='text').map(b=>b.text).join('\n')===renderReminderFraming(record)));
    const approval=matches.length===1?authorized.get(matches[0].id):null;
    if(!approval)return{kind:'reject'};
    turns.set(key(payload.agent.session.id,payload.turn),approval);
    return decision;
  },true);
  const toolGuard=ctx.tools.guard(exec=>{
    const session=exec.agent?.session;if(!session)return;
    const turn=session.snapshotEvents(0).filter(e=>e.type==='turn/start').at(-1)?.data.turn;
    const approval=turns.get(key(session.id,turn));if(!approval)return;
    if(!approval.tools.includes(exec.name))return'SCHEDULE_TASK_TOOL_NOT_AUTHORIZED';
    if(['read','write','edit'].includes(exec.name)){
      const file=exec.arguments?.file_path;
      if(typeof file!=='string'||!approval.paths.some(p=>path.resolve(p)===path.resolve(file)))return'SCHEDULE_TASK_PATH_NOT_AUTHORIZED';
    }
  });
  const terminal=ctx.on('session/event',(session,event)=>{if(event.type==='turn/end')turns.delete(key(session.id,event.data.turn));});
  ctx.provide('lumenScheduleIntegration',Object.freeze({links,shared:{memory,observation,agentLoop:ctx.agentLoop,persistence:ctx.sessionPersistence},
    async bindSchedule(scheduleId,approvalId){
      const approval=approvals.get(approvalId);if(!approval)throw Error('EXPLICIT_TASK_APPROVAL_REQUIRED');
      const record=(await ctx.schedule.catalog()).find(r=>r.id===scheduleId);
      const runtime=ctx.g04TrustedMemory.runtime;
      await runtime.sharingAuthorization.validate();
      const scope=runtime.sharingAuthorization.assertRecord().scope;
      if(!record||record.sessionId!==scope.desktopAnchor||record.prompt!==marker+approvalId)throw Error('APPROVAL_SCHEDULE_BINDING_MISMATCH');
      authorized.set(scheduleId,approval);
      boundFrames.set(key(record.sessionId,renderReminderFraming(record)),approval);
      if(approval.artifactPath)registeredTasks.set(scheduleId,{sessionId:record.sessionId,title:approval.title,
        artifactPath:approval.artifactPath,projectRef:approval.projectRef,checkpointPath:approval.checkpointPath,
        traceEvidencePath:approval.traceEvidencePath});
      return{scheduleId,sessionId:record.sessionId,source:approval.source};
    },
  }));
  ctx.effect(()=>async()=>{claim();taskContext();admission();toolGuard();terminal();await links.dispose();});
}};
