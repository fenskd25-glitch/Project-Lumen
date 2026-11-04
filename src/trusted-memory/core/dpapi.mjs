// Reuse the installed DSH native FFI dependency. No PowerShell policy changes.
export function windowsProtection(koffi) {
  if(process.platform!=='win32')throw Error('WINDOWS_DPAPI_REQUIRED');
  if(typeof koffi?.load!=='function')throw Error('INSTALLED_NATIVE_FFI_REQUIRED');
  const blob=koffi.struct({cbData:'uint32_t',pbData:'void *'}),ptr=koffi.pointer(blob);
  const crypt=koffi.load('crypt32.dll'),kernel=koffi.load('kernel32.dll');
  const signature=[ptr,'void *',ptr,'void *','void *','uint32_t',koffi.out(ptr)];
  const protect=crypt.func('__stdcall','CryptProtectData','int',signature);
  const unprotect=crypt.func('__stdcall','CryptUnprotectData','int',signature);
  const free=kernel.func('__stdcall','LocalFree','void *',['void *']);
  const lastError=kernel.func('__stdcall','GetLastError','uint32_t',[]);
  const run=async(operation,data,entropy)=>{
    const input=Buffer.from(data),salt=Buffer.from(entropy),output={};
    if(input.length>60000||salt.length>1024)throw Error('DPAPI_INPUT_LIMIT');
    try {
      const ok=(operation==='protect'?protect:unprotect)({cbData:input.length,pbData:input},null,{cbData:salt.length,pbData:salt},null,null,1,output);
      if(!ok)throw Error('DPAPI_OPERATION_REFUSED_'+lastError()); // no native UI
      if(!output.pbData||output.cbData>65536)throw Error('DPAPI_OUTPUT_INVALID');
      return Buffer.from(koffi.decode(output.pbData,'uint8_t',output.cbData));
    }finally{input.fill(0);salt.fill(0);if(output.pbData)free(output.pbData);}
  };
  return {protect:(data,entropy)=>run('protect',data,entropy),unprotect:(data,entropy)=>run('unprotect',data,entropy)};
}
