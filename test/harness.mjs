import fs from 'node:fs'; import crypto from 'node:crypto';
process.env.RR_LOCAL_STORE = process.env.RR_LOCAL_STORE || '/tmp/nl/store-' + Date.now();
process.env.ADMIN_USER = 'tester'; process.env.ADMIN_PASSWORD = 'correct-horse-battery';
const REAL = process.env.RR_BASE;
const site = REAL ? null : (await import('../netlify/functions/site.mjs')).default;
export const B = process.env.RR_BASE || 'http://localhost:8888';
export const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
let cookie = '';
export async function call(path, { method = 'GET', form = null, body = null, headers = {}, auth = true } = {}) {
  const h = { ...headers }; if (auth && cookie) h.cookie = cookie;
  const init = { method, headers: h }; if (form) init.body = form; else if (body) init.body = body;
  const res = REAL ? await fetch(B + path, { ...init, redirect: 'manual', duplex: 'half' }) : await site(new Request(B + path, init), { ip: '9.9.9.9' });
  const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  return { res, status: res.status, text: async () => await res.text(), sc };
}
export function jar(sc) { for (const c of sc) { const [kv] = c.split(';'); const [k, v] = kv.split('='); const rest = cookie.split('; ').filter((x) => x && !x.startsWith(k + '=')); if (v !== '') rest.push(k + '=' + v); cookie = rest.join('; '); } }
export async function login() {
  const f = new FormData(); f.set('u', 'tester'); f.set('p', 'correct-horse-battery');
  const r = await call('/admin/?a=login', { method: 'POST', form: f, auth: false }); jar(r.sc); return r.status;
}
export async function csrf() { const html = await (await call('/admin/?a=home')).text(); return /name="t" value="([a-f0-9]+)"/.exec(html)[1]; }
export function F(o) { const f = new FormData(); for (const [k, v] of Object.entries(o)) { if (Array.isArray(v)) v.forEach((x) => f.append(k, x)); else f.set(k, v); } return f; }
export async function upload(t, kind, bytes) {
  const uid = crypto.randomBytes(12).toString('hex'); const CH = 3 * 1024 * 1024; const n = Math.max(1, Math.ceil(bytes.length / CH)); let last;
  for (let i = 0; i < n; i++) { const r = await call(`/admin/api/upload?kind=${kind}&uid=${uid}&i=${i}&n=${n}`, { method: 'POST', headers: { 'x-csrf': t, 'content-type': 'application/octet-stream' }, body: bytes.subarray(i * CH, (i + 1) * CH) }); last = await r.res.json(); if (last.error) throw new Error(last.error); }
  return last.path;
}
export const seed = (await import('../netlify/functions/lib/seed.mjs')).default;
export let pass = 0, fail = 0;
export function ok(c, m) { if (c) { pass++; console.log('PASS', m); } else { fail++; console.log('FAIL', m); } }
export function report() { console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); }
export async function pageMd5s() { const o = {}; for (const p of Object.keys(seed.pages)) { const r = await call(p === '/sitemap.xml' ? p : p.replace(/index\.html$/, '')); o[p] = md5(await r.text()); } return o; }
