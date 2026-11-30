const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const root = __dirname;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1) || 'index.html';
  const file = path.join(root, name);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(0, '127.0.0.1', function () {
  const url = `http://127.0.0.1:${this.address().port}/`;
  fs.writeFileSync(path.join(root, 'runtime.json'), JSON.stringify({ pid: process.pid, url, kind: 'independent-three-static-poses-v06' }));
  console.log(url);
});
