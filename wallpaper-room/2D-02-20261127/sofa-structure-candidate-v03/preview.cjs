const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),{spawn}=require('node:child_process');
const root=__dirname,port=58141;fs.mkdirSync(path.join(root,'run'),{recursive:true});
const types={'.js':'text/javascript','.json':'application/json','.png':'image/png','.html':'text/html;charset=utf-8'};
const server=http.createServer(async(req,res)=>{
 const name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
 if(req.method==='POST'){
  const chunks=[];for await(const c of req)chunks.push(c);const b=Buffer.concat(chunks);
  const out=name==='/result'?'runtime-comparison.json':path.basename(name);
  fs.writeFileSync(path.join(root,'evidence',out),b);res.end('ok');return;
 }
 const file=name.startsWith('/vendor/')?path.join(root,'..',name.slice(1)):path.join(root,name==='/'?'validation.html':name.slice(1));
 if(!fs.existsSync(file)){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
});
server.listen(port,'127.0.0.1',()=>{
 if(process.argv.includes('--server-only')){console.log('http://127.0.0.1:'+port+'/');return;}
 const player='C:/Users/10790/AppData/Local/Programs/Lively Wallpaper/Plugins/WebView2/Lively.Player.WebView2.exe';
 const child=spawn(player,['--wallpaper-url','http://127.0.0.1:'+port+'/','--wallpaper-type','online','--wallpaper-geometry','1500x950','--wallpaper-user-data',path.join(root,'run/webview-profile'),'--wallpaper-volume','0'],{windowsHide:true,stdio:['pipe','pipe','pipe'],cwd:path.dirname(player)});
 let buffer='';child.stdout.on('data',b=>{buffer+=b;let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i);buffer=buffer.slice(i+1);try{const e=JSON.parse(line);if(e.Type===0){fs.writeFileSync(path.join(root,'run/runtime.json'),JSON.stringify({pid:process.pid,playerPid:child.pid,window:e.Hwnd,url:'http://127.0.0.1:'+port+'/'},null,2));console.log('http://127.0.0.1:'+port+'/');}}catch{}}});child.on('exit',()=>server.close());
});
