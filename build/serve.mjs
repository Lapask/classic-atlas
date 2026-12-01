// A small web server for the finished page, reachable only from this computer.
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon' };

export function serve(root, port) {
  const server = createServer((req, res) => {
    let file, st;
    try {
      const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
      file = join(root, path.endsWith(sep) || path.endsWith('/') ? join(path, 'index.html') : path);
      if (!file.startsWith(root + sep)) throw 0;
      st = statSync(file);
      if (!st.isFile()) throw 0;
    } catch { res.writeHead(404).end('not found'); return; }
    const type = TYPES[extname(file)] ?? 'application/octet-stream', cache = 'no-cache';
    const want = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range ?? '');
    if (want && +want[2] < st.size && +want[1] <= +want[2]) {
      res.writeHead(206, { 'content-type': type, 'content-length': want[2] - want[1] + 1, 'content-range': `bytes ${want[1]}-${want[2]}/${st.size}`, 'cache-control': cache });
      createReadStream(file, { start: +want[1], end: +want[2] }).pipe(res);
      return;
    }
    res.writeHead(200, { 'content-type': type, 'content-length': st.size, 'cache-control': cache });
    createReadStream(file).pipe(res);
  });
  return new Promise((ok, bad) => { server.on('error', bad); server.listen(port, '127.0.0.1', () => ok(server)); });
}
