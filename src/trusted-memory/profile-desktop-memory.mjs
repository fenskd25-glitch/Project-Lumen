import path from 'node:path';
import {DesktopMemory} from './desktop-memory.mjs';
export const name='g04-desktop-memory';
export const inject=['g04ControlledProfile','g04MemoryCore'];
export function apply(ctx){
 const home=process.env.DSH_HOME;if(!home)throw Error('DSH_HOME_REQUIRED');
 const capability=ctx.g04MemoryCore,controlled=ctx.g04ControlledProfile;
 if(!capability.desktopOptions||!capability.requestOrigins||!capability.sharingEnabled)throw Error('DESKTOP_MEMORY_BRIDGE_REQUIRED');
 const adapter=new DesktopMemory({controlledHost:controlled.host,reservations:controlled.reservations,
  options:capability.desktopOptions,requestOrigins:capability.requestOrigins,sharingEnabled:capability.sharingEnabled,
  bindingsFile:path.join(home,'g04/bindings.json'),storeRoot:path.join(home,'g04/memory-turns'),primaryFile:path.join(home,'lumen-primary-session.json')});
 const unprovide=ctx.provide('g04DesktopMemory',adapter);
 ctx.effect(()=>async()=>{await adapter.dispose();unprovide();},'g04.desktop-memory()');
}
