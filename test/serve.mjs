import http from 'node:http';
import fsn from 'node:fs';
import pathn from 'node:path';
const PUB = '/tmp/nl/proj/public';
const MIME = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.pdf': 'application/pdf' };
process.env.ADMIN_USER = process.env.ADMIN_USER || 'tester';
process.env.ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'correct-horse-battery';
const site = (await import('../netlify/functions/site.mjs')).default;
const port = Number(process.env.PORT || 8899);
http.createServer(async (req, res) => {
  if (req.method === 'GET' || req.method === 'HEAD') {
    const fp = pathn.join(PUB, decodeURIComponent(req.url.split('?')[0]));
    if (fp.startsWith(PUB) && fsn.existsSync(fp) && fsn.statSync(fp).isFile()) {
      res.writeHead(200, { 'content-type': MIME[pathn.extname(fp)] || 'application/octet-stream' });
      res.end(fsn.readFileSync(fp)); return;
    }
  }
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const r = await site(new Request('http://localhost:' + port + req.url, { method: req.method, headers: req.headers, body }), { ip: '9.9.9.9' });
  const h = {}; r.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; });
  const sc = r.headers.getSetCookie ? r.headers.getSetCookie() : [];
  if (sc.length) h['set-cookie'] = sc;
  res.writeHead(r.status, h);
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, () => console.log('listening ' + port));
