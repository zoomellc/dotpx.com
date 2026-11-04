import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { watch } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { build, output, root } from './build.mjs';

await build();
const notFoundPage = await readFile(join(output, '404.html'));
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const port = Number(process.env.PORT || 4173);
createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1');
    const pathname = decodeURIComponent(url.pathname);
    let file = resolve(output, '.' + pathname);
    if (!file.startsWith(output + sep) && file !== output) { response.writeHead(403).end(); return; }
    if ((await stat(file)).isDirectory()) {
      if (!pathname.endsWith('/')) { response.writeHead(301, { Location: pathname + '/' + url.search }).end(); return; }
      file = join(file, 'index.html');
    }
    const data = await readFile(file);
    response.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    response.end(request.method === 'HEAD' ? undefined : data);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end(request.method === 'HEAD' ? undefined : notFoundPage);
  }
}).listen(port, '127.0.0.1', () => console.log(`Local http://127.0.0.1:${port}`));

let scheduled;
let pending = Promise.resolve();
for (const folder of ['src/content', 'assets']) {
  watch(join(root, folder), { recursive: true }, () => {
    clearTimeout(scheduled);
    scheduled = setTimeout(() => {
      pending = pending.then(build).catch(error => console.error(error.message));
    }, 200);
  });
}
