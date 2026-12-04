import crypto from 'node:crypto';
import * as E from './engine.mjs';
import { VFS, getColl, putColl, getOffer, putOffer, snapshot, openStore } from './store.mjs';

const { h, clean, text2html, html2text, slug } = E;
const ORI_END = '2026-12-31T23:59:00+02:00';
const C = { works: 'works', services: 'services', articles: 'blog' };
const M = { articles: 'المقالات', services: 'الخدمات', works: 'سابقة الأعمال' };
const SESSION_HOURS = 8;

// ---------- auth / session ----------
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const safeEq = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const sessKey = () => crypto.createHmac('sha256', process.env.ADMIN_PASSWORD || '').update('rr-session-v1').digest();
function sign(v) { return crypto.createHmac('sha256', sessKey()).update(v).digest('hex'); }
function cookies(req) { const o = {}; for (const p of (req.headers.get('cookie') || '').split(/;\s*/)) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i)] = p.slice(i + 1); } return o; }
function session(req) {
  const v = cookies(req).rrsid; if (!v || !process.env.ADMIN_PASSWORD) return null;
  const [exp, csrf, sig] = v.split('.'); if (!exp || !csrf || !sig) return null;
  const good = sign(exp + '.' + csrf);
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  if (Number(exp) < Date.now()) return null;
  return { csrf };
}
function cookieHeader(req, value, maxAge) {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return 'rrsid=' + value + '; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + secure;
}
const SEC_HEADERS = {
  'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow',
  'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; form-action 'self'; frame-ancestors 'none'",
};
const resp = (body, status = 200, extra = {}) => new Response(body, { status, headers: { ...SEC_HEADERS, ...extra } });
const redirect = (loc, extra = {}) => new Response(null, { status: 303, headers: { location: loc, 'cache-control': 'no-store', ...extra } });

// ---------- html helpers ----------
const CSS = `
:root{--ink:#2d3d47;--teal:#55788a;--teal2:#6a8fa2;--mint:#e6eef2;--ivory:#f6f4f0;--peach:#f1c9ad;--peach2:#f8e4d4;--mut:#5d6b75;--line:#dce3e8;--ok:#1e8a45;--bad:#b3382c}
*{box-sizing:border-box}
html,body{margin:0}
body{font-family:Cairo,'Noto Sans Arabic',Tahoma,sans-serif;background:var(--ivory);color:var(--ink);line-height:1.75;font-size:15px;-webkit-font-smoothing:antialiased}
a{color:var(--teal);text-decoration:none}a:hover{color:var(--ink)}
.top{position:sticky;top:0;z-index:20;background:radial-gradient(900px 400px at 12% 0,#6a8fa2 0,transparent 62%),linear-gradient(160deg,#2b3d4a,#3a5566 60%,#55788a);color:#fff;box-shadow:0 12px 30px rgba(45,61,71,.18)}
.top:before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:44px 44px;pointer-events:none}
.bar{position:relative;max-width:1120px;margin:0 auto;padding:12px 22px;display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:11px;color:#fff}
.brand img{width:44px;height:44px;border-radius:50%;background:#fff;padding:2px;display:block}
.brand b{display:block;font-size:15.5px;font-weight:800;line-height:1.35}
.brand small{display:block;font-size:11.5px;font-weight:400;opacity:.72;letter-spacing:.4px}
.nv{display:flex;gap:4px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:5px 7px;font-size:13.5px}
.nv a{padding:6px 14px;border-radius:999px;color:#fff;opacity:.85;font-weight:600;white-space:nowrap}
.nv a:hover{background:rgba(255,255,255,.13);opacity:1;color:#fff}
.nv a.on{background:#fff;color:var(--ink);opacity:1;font-weight:800}
.out{margin-inline-start:auto}
.out button{background:transparent;border:1.5px solid rgba(255,255,255,.42);color:#fff;border-radius:12px;padding:7px 18px;font-family:inherit;font-size:13.5px;font-weight:700;cursor:pointer}
.out button:hover{background:rgba(255,255,255,.14);box-shadow:none;transform:none}
main{max-width:1120px;margin:26px auto 60px;padding:0 22px}
.card{background:#fff;border:1px solid var(--line);border-radius:24px;padding:26px 28px;box-shadow:0 16px 36px rgba(45,61,71,.06);margin-bottom:20px}
.card>form{max-width:820px}
.head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap}
h1{font-size:24px;font-weight:800;margin:0 0 4px;line-height:1.4}
h2{font-size:21px;font-weight:800;margin:0 0 6px;line-height:1.4}
.sub{color:var(--mut);font-size:13.5px;margin:0}
.divider{height:1px;background:var(--line);margin:18px 0}
button,.btn{font-family:inherit;display:inline-flex;align-items:center;justify-content:center;gap:8px;background:var(--peach);color:var(--ink);border:0;border-radius:14px;padding:11px 24px;font-size:14.5px;font-weight:800;cursor:pointer;text-decoration:none;line-height:1.4;transition:transform .15s,box-shadow .15s,filter .15s}
button:hover,.btn:hover{filter:brightness(.975);transform:translateY(-1px);box-shadow:0 10px 20px rgba(45,61,71,.13);color:var(--ink)}
button:disabled{opacity:.6;cursor:default;transform:none;box-shadow:none}
.btn.gh{background:#fff;color:var(--teal);border:1.5px solid var(--line)}
.btn.gh:hover{background:var(--mint)}
.btn.sm{padding:7px 15px;font-size:13px;border-radius:11px}
button.d,.btn.d{background:#fdecea;color:var(--bad);border:1.5px solid #f2cbc5}
button.d:hover{background:#fbdcd7;box-shadow:none}
form{margin:0}
label{display:block;margin:18px 0 7px;font-weight:700;font-size:14px;color:var(--ink)}
label.chk{display:flex;align-items:center;gap:9px;font-weight:400;font-size:14px;color:var(--mut);margin:14px 0}
input[type=text],input[type=password],input[type=number],input[type=date],input[type=datetime-local],textarea,select{width:100%;background:#fff;border:1.5px solid #d9e1e6;border-radius:14px;padding:12px 16px;font-family:inherit;font-size:14.5px;color:var(--ink);line-height:1.6;transition:border-color .15s,box-shadow .15s}
input:focus,textarea:focus,select:focus{outline:0;border-color:var(--teal2);box-shadow:0 0 0 4px rgba(106,143,162,.15)}
textarea{min-height:120px;resize:vertical;line-height:1.85}
input[type=file]{width:100%;background:var(--ivory);border:1.5px dashed #cfdae0;border-radius:14px;padding:13px 16px;font-family:inherit;font-size:13.5px;color:var(--mut)}
input[type=file]:hover{border-color:var(--teal2);background:#fbfaf7}
input[type=checkbox]{width:17px;height:17px;accent-color:var(--teal);margin:0}
.hint{display:block;color:var(--mut);font-size:12.5px;font-weight:400;margin-top:4px}
.m,.e{border-radius:14px;padding:12px 18px;margin-bottom:18px;font-weight:600;font-size:14px}
.m{background:#e9f6ee;color:var(--ok);border:1px solid #c6e6d2}
.e{background:#fdecea;color:var(--bad);border:1px solid #f2cbc5}
.tw{overflow-x:auto;border:1px solid var(--line);border-radius:20px;background:#fff}
table{width:100%;border-collapse:collapse;background:#fff}
th,td{padding:14px 16px;text-align:right;font-size:14px;vertical-align:middle}
th{background:var(--mint);color:var(--teal);font-weight:800;font-size:12.5px;letter-spacing:.3px}
td{border-top:1px solid #eef2f5}
tbody tr:hover{background:#fbfaf7}
td.act{white-space:nowrap;text-align:left}
td.act>*{vertical-align:middle}
td.act form{display:inline-block;margin:0}
td.act .btn,td.act button{margin-inline-start:6px}
.g{display:flex;flex-wrap:wrap;gap:14px;margin:10px 0}
.g figure{margin:0;width:152px;font-size:12px;background:var(--ivory);border:1px solid var(--line);border-radius:16px;padding:8px;text-align:center}
.g img{width:100%;height:96px;object-fit:cover;border-radius:10px;display:block;margin-bottom:6px}
.g input[type=text]{font-size:12.5px;padding:7px 10px;border-radius:10px;margin:4px 0}
.g label{margin:4px 0 0;font-size:12px}
.stats{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:20px}
.st{display:block;background:#fff;border:1px solid var(--line);border-radius:22px;padding:20px 22px;box-shadow:0 12px 28px rgba(45,61,71,.05);color:var(--ink);transition:transform .15s,box-shadow .15s}
.st:hover{transform:translateY(-2px);box-shadow:0 18px 34px rgba(45,61,71,.1);color:var(--ink)}
.st b{display:block;font-size:33px;font-weight:800;color:var(--teal);line-height:1.25}
.st span{font-size:14px;font-weight:700;color:var(--ink)}
.st small{display:block;color:var(--mut);font-size:12.5px;font-weight:400;margin-top:2px}
.quick{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px}
.quick a{background:var(--mint);color:var(--teal);border-radius:999px;padding:8px 18px;font-size:13.5px;font-weight:700}
.quick a:hover{background:#d9e6ec;color:var(--ink)}
.login{min-height:100vh;display:grid;place-items:center;padding:26px;background:radial-gradient(720px 420px at 82% 0,var(--peach2) 0,transparent 62%),radial-gradient(600px 400px at 0 100%,var(--mint) 0,transparent 60%),var(--ivory)}
.lcard{width:100%;max-width:420px;background:#fff;border:1px solid var(--line);border-radius:26px;padding:34px 32px 26px;box-shadow:0 28px 60px rgba(45,61,71,.13);text-align:center}
.lcard img{width:78px;height:78px;border-radius:50%;background:var(--ivory);padding:3px;border:1px solid var(--line);margin:0 auto 12px;display:block}
.lcard h1{font-size:21px;margin:0 0 2px}
.lcard .sub{margin-bottom:16px;font-size:13px}
.lcard label{text-align:right}
.lcard button{width:100%;margin-top:22px;padding:13px 24px}
.lcard .e{text-align:right;margin:12px 0 0}
.foot{font-size:11.5px;color:var(--mut);margin:16px 0 0;letter-spacing:.4px}
#upst{color:var(--teal);font-weight:700;font-size:13.5px}
.actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:24px;padding-top:18px;border-top:1px solid var(--line)}
@media(max-width:760px){
.bar{padding:10px 14px;gap:10px}
.brand img{width:38px;height:38px}
.brand b{font-size:14px}
.nv{order:3;width:100%;margin:2px 0 0;overflow-x:auto;font-size:13px}
.out{margin-inline-start:auto}
main{padding:0 14px;margin:18px auto 44px}
.card{padding:18px 16px;border-radius:20px}
h1{font-size:19px}h2{font-size:18px}
.stats{grid-template-columns:repeat(3,1fr);gap:9px}
.st{padding:13px 14px;border-radius:18px}
.st b{font-size:25px}
.st span{font-size:12.5px}
.st small{font-size:11px}
.tw{border:0;background:transparent;overflow:visible}
table,tbody,tr,td{display:block;width:100%}
thead{display:none}
tbody tr{border:1px solid var(--line);border-radius:18px;padding:13px 15px;margin-bottom:10px;background:#fff}
td{border:0;padding:3px 0}
td.act{text-align:right;margin-top:8px}
td.act .btn,td.act button{margin:0 0 0 6px;padding:8px 16px;font-size:13px}
.g figure{width:calc(50% - 7px)}
.lcard{padding:26px 20px 22px}
}
`;
const page = (title, body) => '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>' + h(title) + '</title><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap"><style>' + CSS + '</style><body>' + body + '<script src="/admin/app.js"></script></body></html>';
const NAVL = [['home', '', 'الرئيسية'], ['offer', '', 'شريط العرض'], ['list', 'articles', 'المقالات'], ['list', 'services', 'الخدمات'], ['list', 'works', 'سابقة الأعمال']];
const nav = (t, a = 'home', c = '') => {
  const links = NAVL.map(([k, cc, l]) => {
    const on = (k === a || (k === 'list' && ['edit', 'save', 'del'].includes(a))) && (cc === '' || cc === c);
    return '<a class="' + (on ? 'on' : '') + '" href="?a=' + k + (cc ? '&c=' + cc : '') + '">' + l + '</a>';
  }).join('');
  return '<div class="top"><div class="bar"><a class="brand" href="?a=home"><img src="/admin/logo.png" alt=""><span><b>لوحة التحكم</b><small>Rasheed Research Hub</small></span></a><nav class="nv">' + links + '</nav><form class="out" method="post" action="?a=logout"><input type="hidden" name="t" value="' + h(t) + '"><button type="submit">خروج</button></form></div></div>';
};
const inp = (name, label, val = '', type = 'text', extra = '') => '<label>' + label + '</label><input type="' + type + '" name="' + name + '" value="' + h(val).replace(/"/g, '&quot;') + '"' + extra + '>';
const ta = (name, label, val = '', min = 120, hint = '') => '<label>' + label + (hint ? ' <span class="hint">' + hint + '</span>' : '') + '</label><textarea name="' + name + '" style="min-height:' + min + 'px">' + h(val) + '</textarea>';
const sel = (name, label, opts, cur = '') => '<label>' + label + '</label><select name="' + name + '">' + Object.entries(opts).map(([v, l]) => '<option value="' + h(v).replace(/"/g, '&quot;') + '"' + (v === cur ? ' selected' : '') + '>' + h(l) + '</option>').join('') + '</select>';
const flashHtml = (fm, fe) => (fm ? '<div class="m">' + h(fm) + '</div>' : '') + (fe ? '<div class="e">' + h(fe) + '</div>' : '');
const lines = (s) => String(s ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const uniqSlug = (base, L) => { let s = base, i = 2; while (L[s]) { s = base + '-' + i; i++; } return s; };
const hex = (n) => crypto.randomBytes(n).toString('hex');
const RE_IMG = /^\/uploads\/cms\/[a-f0-9]{20}\.(jpg|png|webp)$/;
const RE_DOC = /^\/uploads\/docs\/[a-f0-9]{20}\.pdf$/;
// the body box only holds text; if it was not changed, keep the page's original markup (videos, custom blocks)
const bodyChanged = (txt, oldHtml) => String(txt).replace(/\r/g, '').trim() !== html2text(oldHtml || '').trim();
const goodImgs = (arr) => arr.filter((p) => typeof p === 'string' && RE_IMG.test(p));

// flash messages ride in a short-lived cookie
function withFlash(res, req, m, e) {
  const v = encodeURIComponent(JSON.stringify([m || '', e || '']));
  res.headers.append('set-cookie', 'rrflash=' + v + '; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=60' + (new URL(req.url).protocol === 'https:' ? '; Secure' : ''));
  return res;
}
function takeFlash(req) {
  const v = cookies(req).rrflash; if (!v) return ['', '', false];
  try { const [m, e] = JSON.parse(decodeURIComponent(v)); return [m, e, true]; } catch { return ['', '', true]; }
}
const clearFlash = (res) => { res.headers.append('set-cookie', 'rrflash=; Path=/admin; Max-Age=0'); return res; };

// ---------- file blobs ----------
async function unlinkFiles(store, paths) {
  for (const p of paths) {
    if (typeof p !== 'string') continue;
    if (RE_IMG.test(p)) await store.delete('f:' + p);
    else if (RE_DOC.test(p)) await store.delete('f:' + p);
  }
}

// ---------- upload API (chunked, so one request stays under the function body limit) ----------
export async function handleUpload(req) {
  const s = session(req); if (!s) return json({ error: 'auth' }, 401);
  if (req.method !== 'POST' || !safeEq(req.headers.get('x-csrf') || '', s.csrf)) return json({ error: 'csrf' }, 400);
  const u = new URL(req.url); const kind = u.searchParams.get('kind'); const uid = u.searchParams.get('uid') || '';
  const i = Number(u.searchParams.get('i')); const n = Number(u.searchParams.get('n'));
  if (!['img', 'doc'].includes(kind) || !/^[a-f0-9]{16,32}$/.test(uid) || !(n >= 1 && n <= 12) || !(i >= 0 && i < n)) return json({ error: 'bad' }, 400);
  const store = openStore();
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length > 4.5 * 1024 * 1024) return json({ error: 'chunk too large' }, 413);
  await store.set('tmp:' + uid + ':' + i, buf);
  if (i < n - 1) return json({ ok: true });
  const parts = [];
  for (let k = 0; k < n; k++) { const b = await store.get('tmp:' + uid + ':' + k, { type: 'arrayBuffer' }); if (!b) return json({ error: 'missing part ' + k }, 400); parts.push(Buffer.from(b)); }
  for (let k = 0; k < n; k++) await store.delete('tmp:' + uid + ':' + k);
  const all = Buffer.concat(parts);
  let path = null, err = null;
  if (kind === 'img') {
    if (all.length > 5 * 1024 * 1024) err = 'الصورة أكبر من 5MB';
    else {
      const ext = all.slice(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'jpg' : all.slice(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])) ? 'png' : (all.slice(0, 4).toString() === 'RIFF' && all.slice(8, 12).toString() === 'WEBP') ? 'webp' : null;
      if (!ext) err = 'الصورة غير مقبولة (jpg/png/webp فقط)'; else path = '/uploads/cms/' + hex(10) + '.' + ext;
    }
  } else {
    if (all.length > 32 * 1024 * 1024) err = 'ملف PDF أكبر من 32MB';
    else if (all.slice(0, 5).toString() !== '%PDF-') err = 'الملف المرفوع ليس PDF';
    else path = '/uploads/docs/' + hex(10) + '.pdf';
  }
  if (err) return json({ error: err }, 400);
  await store.set('f:' + path, all);
  return json({ ok: true, path });
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

// ---------- main handler ----------
export async function handleAdmin(req, ctx) {
  const url = new URL(req.url); const a = url.searchParams.get('a') || 'home'; const post = req.method === 'POST';
  if (!process.env.ADMIN_PASSWORD || String(process.env.ADMIN_PASSWORD).length < 12) {
    return resp(page('إعداد', '<main><div class="card"><h2>لوحة التحكم غير مفعلة بعد</h2><p>لازم تضيف في إعدادات Netlify (Environment variables) المتغيرين: <b>ADMIN_USER</b> و <b>ADMIN_PASSWORD</b> (12 حرفا على الأقل) ثم تعيد النشر.</p></div></main>'), 503);
  }
  const store = openStore();
  const sess = session(req);
  let form = null; if (post) { try { form = await req.formData(); } catch { form = new FormData(); } }
  const F = (k) => String((form && form.get(k)) ?? '');
  const FA = (k) => (form ? form.getAll(k).map(String) : []);
  const [fm, fe, hadFlash] = takeFlash(req);
  const done = (res) => (hadFlash ? clearFlash(res) : res);
  const checkCsrf = () => { if (!sess || !safeEq(F('t'), sess.csrf)) return resp('Bad request', 400); return null; };

  // ----- login -----
  if (a === 'login') {
    let msg = '';
    if (post) {
      const ip = (ctx && ctx.ip) || req.headers.get('x-nf-client-connection-ip') || 'x';
      const lk = 'login:' + sha(ip).toString('hex').slice(0, 24);
      let L = (await store.get(lk, { type: 'json' })) || []; L = L.filter((x) => x > Date.now() - 900000);
      if (L.length >= 5) msg = 'محاولات كثيرة، حاول بعد 15 دقيقة';
      else if (safeEq(F('u'), process.env.ADMIN_USER || 'admin') && safeEq(F('p'), process.env.ADMIN_PASSWORD)) {
        await store.delete(lk);
        const exp = Date.now() + SESSION_HOURS * 3600 * 1000; const csrf = hex(24);
        return redirect('?a=home', { 'set-cookie': cookieHeader(req, exp + '.' + csrf + '.' + sign(exp + '.' + csrf), SESSION_HOURS * 3600) });
      } else { L.push(Date.now()); await store.set(lk, JSON.stringify(L)); await new Promise((r) => setTimeout(r, 400)); msg = 'بيانات الدخول غير صحيحة'; }
    }
    return resp(page('دخول', '<div class="login"><form class="lcard" method="post" action="?a=login"><img src="/admin/logo.png" alt=""><h1>لوحة تحكم موقع رشيد</h1><p class="sub">ادخلي بياناتك للوصول إلى إدارة المحتوى</p>' + (msg ? '<div class="e">' + h(msg) + '</div>' : '') + '<label for="u">اسم المستخدم</label><input id="u" type="text" name="u" autocomplete="username"><label for="p">كلمة المرور</label><input id="p" type="password" name="p" autocomplete="current-password"><button type="submit">دخول</button><p class="foot">Rasheed Research Hub</p></form></div>'));
  }
  if (!sess) return redirect('?a=login');
  const t = sess.csrf;
  if (a === 'logout' && post) { const bad = checkCsrf(); if (bad) return bad; return redirect('?a=login', { 'set-cookie': cookieHeader(req, '', 0) }); }

  // ----- offer bar -----
  if (a === 'offer') {
    const o = { visible: false, text: '🎉 عرض خاص لفترة محدودة! خصم 50% على جميع الخدمات خلال', end: ORI_END, ...(await getOffer(store)) };
    if (post) {
      const bad = checkCsrf(); if (bad) return bad; await snapshot(store);
      o.text = E.mbsub(F('text').replace(/<[^>]*>/g, '').trim(), 160);
      const hrs = parseInt(F('hours'), 10) || 0;
      if (F('restore')) o.end = ORI_END;
      else if (hrs >= 1 && hrs <= 24 * 365) o.end = new Date(Date.now() + hrs * 3600 * 1000).toISOString();
      else { const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(F('end')); if (m) o.end = m[1] + 'T' + m[2] + ':00' + cairoOffset(m[1], m[2]); }
      o.visible = !!F('visible'); await putOffer(store, o);
      return withFlash(redirect('?a=offer'), req, 'تم الحفظ');
    }
    const endMs = Date.parse(o.end); const cur = isNaN(endMs) ? '' : cairoLocal(endMs);
    const left = (!isNaN(endMs) && endMs > Date.now()) ? 'ينتهي ' + cairoLocal(endMs).replace('T', ' ') + ' بتوقيت القاهرة' : 'منتهي أو غير محدد';
    return done(resp(page('شريط العرض', nav(t, 'offer') + '<main>' + flashHtml(fm, fe) + '<div class="card"><div class="head"><div><h1>شريط العرض العلوي</h1><p class="sub">الشريط الذي يظهر أعلى صفحات الموقع.</p></div></div><div class="divider"></div><form method="post" action="?a=offer"><input type="hidden" name="t" value="' + h(t) + '">' + inp('text', 'نص العرض', o.text) + inp('hours', 'المدة بالساعات (من الآن)', '', 'number', ' min="1" max="8760" placeholder="مثال: 48"') + '<p class="hint">إن كتبت مدة بالساعات فهي التي تُستخدم، وإلا يُستخدم التاريخ المحدد أدناه.</p>' + inp('end', 'تاريخ ووقت الانتهاء (بتوقيت القاهرة)', cur, 'datetime-local') + '<label class="chk"><input type="checkbox" name="visible" value="1" ' + (o.visible ? 'checked' : '') + '> إظهار الشريط</label><label class="chk"><input type="checkbox" name="restore" value="1"> استرجاع تاريخ الانتهاء الأصلي (31 ديسمبر 2026، 11:59 مساء)</label><p class="hint">الحالة: ' + h(left) + '</p><div class="actions"><button type="submit">حفظ</button></div></form></div></main>')))
  }

  // ----- collections -----
  const c = url.searchParams.get('c') || '';
  if (c && !C[c]) return resp('Not found', 404);
  const cf = c ? C[c] : '';

  if (a === 'save' && c && post) {
    const bad = checkCsrf(); if (bad) return bad; await snapshot(store);
    const L = await getColl(store, cf); const id = F('id');
    if (id !== '' && (!/^[a-z0-9-]{1,60}$/.test(id) || !L[id])) return resp('Bad id', 400);
    const title = clean(F('title'), 200);
    const back = (m, e) => withFlash(redirect('?a=edit&c=' + c + (id ? '&id=' + id : '')), req, m, e);
    if (title === '') return back('', 'العنوان مطلوب');
    const vfs = await new VFS(store).load();
    const ok = (msg) => withFlash(redirect('?a=list&c=' + c), req, msg);
    if (c === 'works') {
      const en = clean(F('en'), 200), spec = clean(F('spec'), 120), form_ = clean(F('form'), 120), lead = clean(F('lead'), 400), deliv = lines(F('deliv'));
      const newimgs = goodImgs(FA('gal_paths')); const doc = RE_DOC.test(F('doc_path')) ? F('doc_path') : null;
      if (id === '') {
        const cats = {}; for (const w of Object.values(L)) cats[w.cat] = w.catlabel;
        const cat = F('cat'); if (!cats[cat]) return back('', 'اختر قسما صحيحا');
        if (!newimgs.length) return back('', 'أضف صورة واحدة على الأقل للعمل');
        const base = Object.values(L).find((w) => w.cat === cat);
        const nid = uniqSlug(slug(en, 'w' + hex(4)), L);
        const r = { id: nid, type: 'works', title, en, lead, catlabel: cats[cat], spec, form: form_, cat, deliv: deliv.slice(0, 12), imgs: newimgs, pkn: newimgs.length };
        if (doc) r.doc = doc;
        if (!E.workAdd(vfs, r, base)) return back('', 'تعذر إنشاء صفحة العمل');
        L[nid] = r; E.stats(vfs, L); await vfs.commit(); await putColl(store, cf, L);
        return ok('تمت الإضافة');
      }
      const r = { ...L[id], title, en, spec, form: form_, lead, deliv: deliv.slice(0, 12) };
      const del = FA('del').map((x) => parseInt(x, 10)); const imgs = [];
      const pend = [];
      L[id].imgs.forEach((im, i) => { if (!del.includes(i)) imgs.push(im); else pend.push(unlinkFiles(store, [im])); });
      await Promise.all(pend);
      for (const im of newimgs) imgs.push(im);
      if (!imgs.length) return back('', 'يجب أن يبقى للعمل صورة واحدة على الأقل');
      r.imgs = imgs; r.pkn = imgs.length;
      if (F('deldoc') && r.doc) { await unlinkFiles(store, [r.doc]); delete r.doc; }
      if (doc) { if (r.doc) await unlinkFiles(store, [r.doc]); r.doc = doc; }
      E.workApply(vfs, r); L[id] = r; E.stats(vfs, L); await vfs.commit(); await putColl(store, cf, L);
      return ok('تم الحفظ');
    }
    const summary = clean(F('summary'), 400); const body = text2html(F('body'));
    const imgs1 = goodImgs([F('img_path')]); const img = imgs1[0] || null;
    if (c === 'services') {
      if (id === '') {
        if (!img) return back('', 'صورة الغلاف مطلوبة');
        const label = clean(F('label'), 80); const bid = F('base'); if (!L[bid]) return back('', 'اختر خدمة قالب صحيحة');
        let nid = uniqSlug(slug(title, ''), L); if (nid === '') nid = 's' + hex(4);
        const neu = { id: nid, title, summary, body, img, label };
        if (!E.addService(vfs, L[bid], neu)) return back('', 'تعذر إنشاء صفحة الخدمة');
        L[nid] = { id: nid, type: 'services', title, summary, body, tv: [title], sv: [summary], iv: [img], label };
        await vfs.commit(); await putColl(store, cf, L); return ok('تمت الإضافة');
      }
      const rec = L[id]; const neu = { title, summary }; if (bodyChanged(F('body'), rec.body)) neu.body = body; if (img) neu.img = img;
      const nr = E.editItem(vfs, rec, neu); if (img && rec.iv && rec.iv[0] && rec.iv[0] !== img) await unlinkFiles(store, [rec.iv[0]]);
      L[id] = nr; await vfs.commit(); await putColl(store, cf, L); return ok('تم الحفظ');
    }
    // articles
    let date = F('date').trim(); if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = new Date().toISOString().slice(0, 10);
    const cat = clean(F('cat'), 80);
    const sg = goodImgs(FA('sg_paths')); const scaps = lines(F('scaps'));
    const newslides = sg.map((p, i) => [p, scaps[i] ?? '']);
    if (id === '') {
      if (!img) return back('', 'صورة الغلاف مطلوبة');
      const bid = F('base'); if (!L[bid]) return back('', 'اختر مقال قالب صحيح');
      let nid = uniqSlug(slug(title, ''), L); if (nid === '') nid = 'a' + hex(4);
      const gi = clean(F('gi'), 200);
      const neu = { id: nid, title, summary, body, cover: img, slides: newslides, date, cat, gi };
      if (!E.addArticle(vfs, L[bid], neu)) return back('', 'تعذر إنشاء صفحة المقال');
      L[nid] = { id: nid, type: 'blog', title, summary, meta: date + ' · ' + cat, cover: img, prefix: L[bid].prefix || '', body, slides: newslides, tv: [title], tvp: [(L[bid].prefix || '') + title], sv: [summary], iv: [img], gi, giv: [gi] };
      await vfs.commit(); await putColl(store, cf, L); return ok('تمت الإضافة');
    }
    const rec = L[id]; const caps = {}; for (const k of (form ? [...form.keys()] : [])) { const m = /^cap\[(\d+)\]$/.exec(k); if (m) caps[m[1]] = String(form.get(k)); }
    const sdel = FA('sdel').map((x) => parseInt(x, 10)); const slides = [];
    const pend = [];
    (rec.slides || []).forEach((sl, i) => { if (sdel.includes(i)) { pend.push(unlinkFiles(store, [sl[0]])); return; } slides.push([sl[0], clean(caps[i] ?? sl[1], 200)]); });
    await Promise.all(pend);
    for (const sl of newslides) slides.push(sl);
    const gi = clean(F('gi'), 200);
    const neu = { title, summary, gi }; if (bodyChanged(F('body'), rec.body)) neu.body = body; if (JSON.stringify(slides) !== JSON.stringify(rec.slides || [])) neu.slides = slides; if (img) neu.img = img;
    const nr = E.editItem(vfs, rec, neu);
    if (img && rec.cover && rec.cover !== img) await unlinkFiles(store, [rec.cover]);
    const oldmeta = String(rec.meta || ''); const newmeta = date + ' · ' + cat;
    if (oldmeta !== '' && newmeta !== oldmeta) {
      const olddate = oldmeta.slice(0, 10);
      E.repAllPages(vfs, (s) => { s = E.rep(s, oldmeta, newmeta); if (olddate !== date) s = s.split('"datePublished":"' + olddate + '"').join('"datePublished":"' + date + '"'); return s; });
    }
    nr.meta = newmeta; L[id] = nr; await vfs.commit(); await putColl(store, cf, L); return ok('تم الحفظ');
  }

  if (a === 'del' && c && post) {
    const bad = checkCsrf(); if (bad) return bad; await snapshot(store);
    const L = await getColl(store, cf); const id = F('id');
    if (L[id]) {
      const r = L[id]; const vfs = await new VFS(store).load();
      if (c === 'works') { await unlinkFiles(store, r.imgs); if (r.doc) await unlinkFiles(store, [r.doc]); E.workDelete(vfs, id); }
      else if (c === 'services') { await unlinkFiles(store, [(r.iv || [])[0] || '']); E.deleteItem(vfs, r); }
      else { await unlinkFiles(store, [r.cover || '', ...(r.slides || []).map((sl) => sl[0])]); E.deleteItem(vfs, r); }
      delete L[id]; if (c === 'works') E.stats(vfs, L);
      await vfs.commit(); await putColl(store, cf, L);
    }
    return withFlash(redirect('?a=list&c=' + c), req, 'تم الحذف');
  }

  if (a === 'list' && c) {
    const L = await getColl(store, cf); let rows = '';
    for (const [id, r] of Object.entries(L)) {
      const extra = c === 'works' ? ' <span class="hint">' + h(r.catlabel) + '</span>' : (c === 'articles' ? ' <span class="hint">' + h(r.meta || '') + '</span>' : '');
      const pub = (c === 'works' ? '/portfolio/work/' : (c === 'services' ? '/services/' : '/blog/')) + id + '/';
      rows += '<tr><td><b>' + h(r.title) + '</b>' + (c === 'works' && r.en ? ' <span class="hint" style="display:inline">' + h(r.en) + '</span>' : '') + extra + '</td><td class="act"><a class="btn sm gh" href="?a=edit&c=' + h(c) + '&id=' + h(id) + '">تعديل</a><a class="btn sm gh" href="' + h(pub) + '" target="_blank">عرض</a><form method="post" action="?a=del&c=' + h(c) + '" data-confirm="متأكد إنك عايز تحذف؟ هيتحذف من الموقع كله ولا يمكن التراجع."><input type="hidden" name="t" value="' + h(t) + '"><input type="hidden" name="id" value="' + h(id) + '"><button class="btn d sm" type="submit">حذف</button></form></td></tr>';
    }
    return done(resp(page(M[c], nav(t, a, c) + '<main>' + flashHtml(fm, fe) + '<div class="card"><div class="head"><div><h1>' + h(M[c]) + '</h1><p class="sub">' + Object.keys(L).length + ' عنصر · أي تعديل هنا يظهر على الموقع فورا</p></div><a class="btn" href="?a=edit&c=' + h(c) + '">إضافة جديد</a></div><div class="divider"></div><div class="tw"><table><tbody>' + (rows || '<tr><td><span class="hint">لا يوجد عناصر بعد</span></td></tr>') + '</tbody></table></div></div></main>')))
  }

  if (a === 'edit' && c) {
    const L = await getColl(store, cf); const id = url.searchParams.get('id') || ''; const isNew = !L[id]; const r = isNew ? null : L[id];
    let f = '<form method="post" enctype="multipart/form-data" action="?a=save&c=' + h(c) + '" data-up="1"><input type="hidden" name="t" value="' + h(t) + '"><input type="hidden" name="id" value="' + h(isNew ? '' : id) + '">';
    if (c === 'works') {
      if (isNew) { const cats = {}; for (const w of Object.values(L)) cats[w.cat] = w.catlabel; f += sel('cat', 'القسم', cats); }
      else f += '<p class="hint">القسم: ' + h(r.catlabel) + ' (لا يمكن تغييره بعد الإنشاء)</p>';
      f += inp('title', 'العنوان (عربي)', r ? r.title : '') + inp('en', 'العنوان (English)', r ? r.en : '', 'text', ' dir="ltr"') + inp('spec', 'التخصص', r ? r.spec : '') + inp('form', 'الشكل (مثال: قبل / بعد)', r ? r.form : '') + ta('lead', 'نبذة قصيرة تحت العنوان', r ? r.lead : '', 70) + ta('deliv', 'المخرجات المنفّذة', r ? (r.deliv || []).join('\n') : '', 90, 'كل سطر = نقطة');
      f += '<label>صور العمل (المعرض)</label><div class="g">';
      (r ? r.imgs : []).forEach((im, i) => { f += '<figure><img src="' + h(im) + '"><label style="font-weight:400"><input type="checkbox" name="del" value="' + i + '"> حذف</label></figure>'; });
      f += '</div>' + inp('gal[]', 'إضافة صور', '', 'file', ' multiple accept="image/jpeg,image/png,image/webp"');
      if (r && r.doc) f += '<p class="hint">ملف PDF الحالي: <a href="' + h(r.doc) + '" target="_blank">عرض</a></p><label style="font-weight:400"><input type="checkbox" name="deldoc" value="1"> إزالة ملف PDF</label>';
      f += inp('doc', 'ملف PDF كامل للتحميل (اختياري — يظهر رابط تحميله تحت معرض الصور)', '', 'file', ' accept="application/pdf"');
    } else if (c === 'services') {
      if (isNew) { const opts = {}; for (const [k, v] of Object.entries(L)) opts[k] = v.title; f += sel('base', 'قالب الصفحة (تصميم خدمة موجودة)', opts) + inp('label', 'الكلمة الصغيرة فوق العنوان في الصفحة الرئيسية (مثال: الأكثر طلبا)', ''); }
      f += inp('title', 'العنوان', r ? r.title : '') + ta('summary', 'الملخص (يظهر في البطاقات)', r ? r.summary : '', 70) + ta('body', 'المحتوى', r && r.body ? html2text(r.body) : '', 220, 'سطر فارغ بين الفقرات، ## عنوان كبير، ### عنوان، - نقطة');
      const cur = r && r.iv ? r.iv[0] : ''; if (cur) f += '<p><img src="' + h(cur) + '" style="max-width:200px;border-radius:8px"></p>';
      f += inp('img', isNew ? 'صورة الغلاف (مطلوبة)' : 'استبدال صورة الغلاف', '', 'file', ' accept="image/jpeg,image/png,image/webp"');
    } else {
      if (isNew) { const opts = {}; for (const [k, v] of Object.entries(L)) opts[k] = v.title; f += sel('base', 'قالب الصفحة (تصميم مقال موجود)', opts); }
      const meta = (r && r.meta) || (new Date().toISOString().slice(0, 10) + ' · ');
      const mm = /^(\d{4}-\d{2}-\d{2})\s*·\s*(.*)$/u.exec(meta); const pdate = mm ? mm[1] : meta.slice(0, 10); const pcat = mm ? mm[2].trim() : '';
      f += inp('title', 'العنوان', r ? r.title : '') + ta('summary', 'الملخص (يظهر في البطاقات)', r ? r.summary : '', 70) + inp('date', 'التاريخ', pdate, 'date') + inp('cat', 'التصنيف', pcat) + ta('body', 'المحتوى', r && r.body ? html2text(r.body) : '', 220, 'سطر فارغ بين الفقرات، ## عنوان كبير، ### عنوان، - نقطة') + inp('gi', 'وصف المعرض (سطر تحت عنوان معرض المقال)', r ? r.gi || '' : '');
      const cur = r ? r.cover : ''; if (cur) f += '<p><img src="' + h(cur) + '" style="max-width:200px;border-radius:8px"></p>';
      f += inp('img', isNew ? 'صورة الغلاف (مطلوبة)' : 'استبدال صورة الغلاف', '', 'file', ' accept="image/jpeg,image/png,image/webp"');
      f += '<label>شرائح العرض داخل المقال</label><div class="g">';
      (r ? r.slides || [] : []).forEach((sl, i) => { f += '<figure><img src="' + h(sl[0]) + '"><input type="text" name="cap[' + i + ']" value="' + h(sl[1]).replace(/"/g, '&quot;') + '" placeholder="التعليق"><label style="font-weight:400"><input type="checkbox" name="sdel" value="' + i + '"> حذف</label></figure>'; });
      f += '</div>' + inp('sg[]', 'إضافة شرائح (صور)', '', 'file', ' multiple accept="image/jpeg,image/png,image/webp"') + ta('scaps', 'تعليقات الشرائح الجديدة', '', 50, 'سطر لكل صورة مضافة، بنفس الترتيب');
    }
    f += '<div class="actions"><button type="submit">حفظ</button><a class="btn gh" href="?a=list&c=' + h(c) + '">رجوع</a><span id="upst"></span></div></form>';
    return done(resp(page(isNew ? 'إضافة' : 'تعديل', nav(t, a, c) + '<main>' + flashHtml(fm, fe) + '<div class="card"><div class="head"><div><h1>' + h(M[c]) + (isNew ? ' — إضافة جديد' : ' — تعديل') + '</h1><p class="sub">' + (isNew ? 'املأي الحقول ثم احفظي.' : 'التعديل يظهر على الموقع فور الحفظ.') + '</p></div></div><div class="divider"></div>' + f + '</div></main>')))
  }

  const nW = Object.keys(await getColl(store, 'works')).length, nS = Object.keys(await getColl(store, 'services')).length, nA = Object.keys(await getColl(store, 'blog')).length;
  return done(resp(page('الرئيسية', nav(t, 'home') + '<main>' + flashHtml(fm, fe) + '<div class="head"><div><h1>أهلا</h1><p class="sub">أي تعديل هنا يغير صفحات الموقع مباشرة.</p></div></div><div class="stats"><a class="st" href="?a=list&c=works"><b>' + nW + '</b><span>سابقة الأعمال</span><small>أعمال في المعرض</small></a><a class="st" href="?a=list&c=services"><b>' + nS + '</b><span>الخدمات</span><small>صفحات الخدمات</small></a><a class="st" href="?a=list&c=articles"><b>' + nA + '</b><span>المقالات</span><small>مقالات منشورة</small></a></div><div class="card"><h2>روابط سريعة</h2><p class="sub">اختاري القسم الذي تريدين تعديله.</p><div class="quick"><a href="?a=list&c=works">سابقة الأعمال</a><a href="?a=list&c=services">الخدمات</a><a href="?a=list&c=articles">المقالات</a><a href="?a=offer">شريط العرض</a></div></div></main>')))
}

// Cairo time helpers (no DST rules hard-coded: use Intl)
function cairoParts(ms) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const o = {}; for (const p of f.formatToParts(new Date(ms))) o[p.type] = p.value; return o;
}
function cairoLocal(ms) { const p = cairoParts(ms); return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute; }
function cairoOffset(date, time) {
  // offset of Africa/Cairo at the given local wall time
  const guess = Date.parse(date + 'T' + time + ':00Z');
  for (const off of [2, 3]) {
    const ms = guess - off * 3600 * 1000; if (cairoLocal(ms) === date + 'T' + time) return '+0' + off + ':00';
  }
  return '+02:00';
}
