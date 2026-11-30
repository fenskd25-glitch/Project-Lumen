// One bounded inspection run. Not a product server or a startup entry.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),origin='http://127.0.0.1:58133';
const idle=process.argv.includes('--idle'),prefix=idle?'C-idle-Lively-':'C-Lively-';
const server=http.createServer(async(req,res)=>{
 if(req.headers.origin===origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Headers','Content-Type');}
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
 if(req.url==='/review.js'){res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-store'});fs.createReadStream(path.join(root,idle?'face/native-idle-review.js':'face/native-review.js')).pipe(res);return;}
 if(req.method==='POST'&&req.headers.origin===origin){
  const names={'/report':prefix+'实测.json','/video':prefix+'实际画布.webm'};
  const file=names[req.url]||(/^\/image\/[a-z-]+$/.test(req.url)?prefix+req.url.slice(7)+'.png':null);
  if(file){const chunks=[];for await(const chunk of req)chunks.push(chunk);fs.writeFileSync(path.join(root,'evidence',file),Buffer.concat(chunks));res.end('ok');return;}
  if(req.url==='/done'){res.end('done');console.log('Native face/gaze review received');server.close();return;}
 }
 res.writeHead(404);res.end();
});
server.listen(58135,'127.0.0.1',()=>console.log('Native review receiver ready on 58135'));
