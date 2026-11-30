const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const {createScene}=require('./server.cjs');
const prior=path.resolve(__dirname,'../P0-B/candidate');
const {createHostClient}=require(path.join(prior,'host-client.cjs'));
const run=path.join(__dirname,'run');fs.mkdirSync(run,{recursive:true});
app.setPath('userData',path.join(run,'electron-data'));
// Starts the local voice adapter even when an existing preview instance is reused.
const voice=spawn('D:/node.exe',[path.join(__dirname,'voice-bridge.cjs')],{detached:true,stdio:'ignore',windowsHide:true});voice.unref();
if(!app.requestSingleInstanceLock()){app.quit();return;}
let host,scene;
function openPreview(){if(scene)spawn('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',[scene.origin],{detached:true,stdio:'ignore'}).unref();}
const audit=(type,data={})=>fs.appendFileSync(path.join(run,'audit.jsonl'),JSON.stringify({at:new Date().toISOString(),type,...data})+'\n');
app.on('second-instance',openPreview);
app.whenReady().then(async()=>{
 const tokenFile=path.join(process.env.DSH_HOME||'E:\\zhengshi,live2d_pet\\whale-deployment\\data','dsh-live2d-pet-desktop.json');
 const readToken=()=>{try{return JSON.parse(fs.readFileSync(tokenFile,'utf8')).token;}catch{return null;}};
 host=createHostClient({origin:process.env.P0B_HOST_ORIGIN||'http://127.0.0.1:3080',readToken,audit});
 scene=await createScene({native:true,getHost:host.getState,audit,sendMessage:host.send,
  subscribeMessages:listener=>{host.events.on('message',listener);return()=>host.events.off('message',listener);},
 });
 audit('scene_ready',{origin:scene.origin});void host.start();
 if(process.argv.includes('--open'))openPreview();
}).catch(error=>{audit('startup_error',{error:error.message});app.quit();});
app.on('window-all-closed',()=>{});
app.on('will-quit',()=>{host?.stop();scene?.close();});
