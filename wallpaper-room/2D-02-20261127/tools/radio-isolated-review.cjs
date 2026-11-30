// Temporary Chromium integration, explicitly NOT a Lively acceptance result.
const {app,BrowserWindow}=require('electron'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),runtime=path.join(root,'run/runtime.json');
app.setPath('userData',path.join(root,'run/radio-isolated-profile'));
app.commandLine.appendSwitch('autoplay-policy','no-user-gesture-required');
let scene,win;
app.whenReady().then(async()=>{
 const originalRuntime=fs.readFileSync(runtime);
 scene=await require('../server.cjs').createScene({port:0,native:false});fs.writeFileSync(runtime,originalRuntime);
 win=new BrowserWindow({show:false,width:1920,height:1080,webPreferences:{backgroundThrottling:false}});
 win.webContents.on('console-message',(_,level,message)=>{if(level>=2)console.log('renderer:',message.slice(0,200));if(message.startsWith('RADIO_SHOT:'))void win.webContents.capturePage().then(im=>fs.writeFileSync(path.join(root,'evidence','Radio-隔离-'+message.slice(11)+'.png'),im.toPNG()));});
 await win.loadURL(scene.origin);
 if(process.argv.includes('--hits-only')){
  await new Promise(r=>setTimeout(r,1000));
  const result=await win.webContents.executeJavaScript(`(()=>{
   const scene=document.getElementById('scene').getBoundingClientRect(),hit=document.getElementById('radio-hit'),bubble=document.getElementById('radio-bubble');
   const points=[[scene.x+1250*scene.width/1672,scene.y+830*scene.height/941],[innerWidth-20,20]];
   return {viewport:[innerWidth,innerHeight],points:points.map(([x,y])=>{hit.click();const el=document.elementFromPoint(x,y);el?.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:x,clientY:y}));const result={x,y,target:el?.id,hidden:bubble.hidden};window.heheRadio.close();return result;})};
  })()`);
  fs.writeFileSync(path.join(root,'evidence/Radio-背景点击定向检查.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));scene.close();win.destroy();app.quit();return;
 }
 await win.webContents.executeJavaScript("import('/radio/native.js').then(async m=>{await m.startMusicEngine();return true;})");
 const result=await win.webContents.executeJavaScript("import('/radio/native-review.js').then(m=>m.runRadioReview({source:'Isolated Electron Chromium, original QQ music engine; NOT Lively acceptance',capture:async name=>{console.info('RADIO_SHOT:'+name);await new Promise(r=>setTimeout(r,100));}}))");
 fs.writeFileSync(path.join(root,'evidence/Radio-隔离集成实测.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify({checks:result.checks,errors:result.errors,source:result.source}));
 await new Promise(r=>setTimeout(r,600));scene.close();win.destroy();app.quit();
}).catch(error=>{console.error(error);scene?.close();win?.destroy();app.exit(1);});
