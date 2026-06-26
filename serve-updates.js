// Tiny static file server for local auto-update testing.
// Serves the ./release folder (latest.yml + the installer + .blockmap) on
// http://localhost:8137/ — the same URL the app checks for updates.
// Run with:  npm run serve-updates
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 8137;
const ROOT = path.join(__dirname, 'release');

const TYPES = {
  '.yml': 'text/yaml', '.yaml': 'text/yaml', '.exe': 'application/octet-stream',
  '.blockmap': 'application/octet-stream', '.json': 'application/json'
};

const server = http.createServer((req, res) => {
  // decode + strip query, prevent path traversal
  let rel = decodeURIComponent(req.url.split('?')[0]);
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT)) { res.writeHead(403); return res.end('Forbidden'); }

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404); return res.end('Not found'); }
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {                                   // support partial downloads (electron-updater uses them)
      const m = /bytes=(\d*)-(\d*)/.exec(range);
      const start = m && m[1] ? parseInt(m[1], 10) : 0;
      const end = m && m[2] ? parseInt(m[2], 10) : stat.size - 1;
      res.writeHead(206, {
        'Content-Type': type,
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1
      });
      fs.createReadStream(file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size, 'Accept-Ranges': 'bytes' });
      fs.createReadStream(file).pipe(res);
    }
    console.log(new Date().toLocaleTimeString(), req.method, rel);
  });
});

server.listen(PORT, () => {
  console.log('Update feed serving ' + ROOT);
  console.log('  -> http://localhost:' + PORT + '/   (leave this running while testing updates)');
});
