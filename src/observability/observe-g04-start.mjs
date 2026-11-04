// Observe the existing G04 source transaction; never change its input or admission.
export function observeG04Start(core,pilot) {
 const descriptor=Object.getOwnPropertyDescriptor(core,'onTurnStart'),original=descriptor.value;
 core.onTurnStart=function(...args){
  const input=args[0],operation=()=>original.apply(this,args);
  return pilot.prepare(input,operation);
 };
 return()=>Object.defineProperty(core,'onTurnStart',descriptor);
}
