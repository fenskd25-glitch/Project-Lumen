// Static observation only. Loads the v07 native runtime assets.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const root = __dirname; const reference=process.argv.includes("--reference"); const handfix=process.argv.includes("--handfix"); const cuff=process.argv.includes("--cuff"); const evidenceDir=cuff?"work-cuff-volume/evidence":handfix?"work-hand-fix/evidence":"evidence"; fs.mkdirSync(path.join(root,evidenceDir),{recursive:true});
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--remote-debugging-port=0', '--user-data-dir=' + path.join(root, 'evidence/browser-profile'), '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  await wait(1200);
  const port = fs.readFileSync(path.join(root, 'evidence/browser-profile/DevToolsActivePort'), 'utf8').split(/\r?\n/)[0];
  const tabs = await fetch(`http://127.0.0.1:${port}/json/list`).then(r => r.json());
  const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let seq = 0;
  const pending = new Map();
  ws.onmessage = event => {
    const message = JSON.parse(event.data), target = pending.get(message.id);
    if (!target) return;
    pending.delete(message.id);
    message.error ? target.reject(Error(JSON.stringify(message.error))) : target.resolve(message.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
  const run = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  try {
    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1086, height: 1448, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: JSON.parse(fs.readFileSync(path.join(root, 'runtime.json'), 'utf8')).url + (cuff?'?cuff':handfix?'?handfix':reference?'?reference':'') });
    for (let i = 0; i < 100; i++) {
      const state=await run('({ready:!!window.poseReady,error:window.poseError})');
      if(state.error)throw Error(state.error);
      if(state.ready)break;
      await wait(100);
    }
    const poses = JSON.parse(fs.readFileSync(path.join(root, 'poses.json'), 'utf8')).poses;
    const names = { A: '01-A自然阅读.png', B: '02-B抬手回应.png', C: '03-C回收阅读.png' };
    if(cuff){for(const value of [.25,.5,.75]){const k="T"+Math.round(value*100);poses[k]=Object.fromEntries(Object.keys(poses.A).map(id=>[id,poses.A[id]+(poses.B[id]-poses.A[id])*value]));names[k]=k+"-中间袖口.png";}} const observed = {}; if(reference){for(const k of Object.keys(poses))if(k!=='B')delete poses[k];names.B='v06-B同机位.png';}
    for (const [name, values] of Object.entries(poses)) {
      const result = await run(`renderPose(${JSON.stringify(values)})`);
      fs.writeFileSync(path.join(root, evidenceDir, names[name]), Buffer.from(result.png.split(',')[1], 'base64'));
      delete result.png;
      observed[name] = result;
    }
    fs.writeFileSync(path.join(root, reference?'evidence/v06-reference-observation.json':evidenceDir+'/native-observation.json'), JSON.stringify({ source: reference?'unchanged-v06-reference-MOC3':'v07-native-MOC3', dynamicDrivers: 'disabled only in isolated observation page', poses: observed }, null, 2));
    console.log(JSON.stringify({ captured: Object.keys(poses).map(k=>names[k]), renderer: 'existing native MOC3 + existing Cubism/PIXI', width: 1086, height: 1448 }));
  } finally {
    await send('Browser.close').catch(() => {});
    ws.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
