const path=require('node:path'),{spawn}=require('node:child_process');
const root=__dirname;
function show(){spawn('explorer.exe',['http://127.0.0.1:58141/'],{windowsHide:true,stdio:'ignore'});}
(async()=>{
 const live=await fetch('http://127.0.0.1:58141/').then(r=>r.text()).then(t=>t.includes('v03 固定姿势兼容性对照')).catch(()=>false);
 if(live){show();return;}
 const child=spawn(process.execPath,[path.join(root,'preview.cjs'),'--server-only'],{cwd:root,windowsHide:true,stdio:['ignore','pipe','inherit']});
 child.stdout.once('data',show);
})();
