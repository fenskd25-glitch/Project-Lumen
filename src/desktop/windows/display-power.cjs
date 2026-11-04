// Native monitor state, sampled by Main's existing poll; no independent timer.
const GUID=Buffer.from('5695e66f4a70a0478f24c28d936fda47','hex');
function observeDisplay({win,powerMonitor,ffi,origin,readToken,fetchImpl=fetch,now=Date.now}){
 const user=ffi.load('user32.dll');
 const register=user.func('intptr_t __stdcall RegisterPowerSettingNotification(intptr_t hwnd, const void *guid, uint32_t flags)');
 const unregister=user.func('int __stdcall UnregisterPowerSettingNotification(intptr_t handle)');
 let awake=true,display='unknown',lastSent=-Infinity;
 const suspend=()=>{awake=false;lastSent=-Infinity;},resume=()=>{awake=true;display='unknown';lastSent=-Infinity;};
 powerMonitor.on('suspend',suspend);powerMonitor.on('resume',resume);
 win.hookWindowMessage(0x218,(w,l)=>{
  if(w.readUInt32LE(0)!==0x8013)return;
  const ptr=l.length===8?l.readBigUInt64LE(0):BigInt(l.readUInt32LE(0));
  const b=Buffer.from(ffi.decode(ptr,'uint8_t',24));
  if(!b.subarray(0,16).equals(GUID)||b.readUInt32LE(16)!==4)return;
  display=({0:'off',1:'on',2:'dim'})[b.readUInt32LE(20)]??'unknown';lastSent=-Infinity;
 });
 const handle=register(win.getNativeWindowHandle().readBigUInt64LE(0),GUID,0);
 if(!handle)throw Error('DISPLAY_POWER_REGISTRATION_FAILED');
 return{
  poll(){
   if(now()-lastSent<5000)return false;lastSent=now();
   const token=readToken();
   if(token)void fetchImpl(origin+'/dsh-pet/g06/computer-state',{method:'POST',headers:{'Content-Type':'application/json','X-DSH-PET-DESK':token},body:JSON.stringify({awake,display}),signal:AbortSignal.timeout(5000)}).then(r=>{if(!r.ok)throw Error();}).catch(()=>console.warn('IDLE_CHAT_COMPUTER_STATE_UNAVAILABLE'));
   return true;
  },
  getState:()=>({awake,display}),
  dispose(){unregister(handle);win.unhookWindowMessage(0x218);powerMonitor.removeListener('suspend',suspend);powerMonitor.removeListener('resume',resume);},
 };
}
module.exports={observeDisplay};
