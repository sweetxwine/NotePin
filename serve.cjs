// Preview server.  node serve.cjs          → this computer only
//                  node serve.cjs --phone  → also from a phone on the same Wi-Fi
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const pinApi = require('./api/pin.js');

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff': 'font/woff' };
const files = new Set(['index.html', 'style.css', 'photos.css', 'studio.css', 'store.js', 'pinterest.js', 'app.js', 'experience.js', 'hero-studio.svg', 'sw.js', 'manifest.webmanifest', 'icon.svg', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'fonts/young-serif.woff', 'fonts/dm-sans.woff', 'fonts/handwriting.woff']);
const port = Number(process.env.PORT || 8000);
const phone = process.argv.includes('--phone');

http.createServer((req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (name === 'api/pin') return pinApi(req, res);
  if (!files.has(name)) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(path.join(__dirname, name), (err, body) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  });
}).on('error', err => {
  console.error(err.code === 'EADDRINUSE' ? 'Port ' + port + ' is already in use. NotePin may already be running at http://localhost:' + port : err.message);
  process.exit(1);
}).listen(port, phone ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('NotePin is available at http://localhost:' + port);
  if (phone) for (const a of Object.values(os.networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log('On your phone, try      http://' + a.address + ':' + port);
});
