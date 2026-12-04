import * as T from './harness.mjs'; const { call, ok, seed } = T;
// 1. public pages
let bad = 0;
for (const p of Object.keys(seed.pages)) { const url = p === '/sitemap.xml' ? p : p.replace(/index\.html$/, ''); const r = await call(url); const body = await r.text(); if (r.status !== 200 || body.length < 200) { bad++; console.log('bad', p, r.status); } }
ok(bad === 0, 'all ' + Object.keys(seed.pages).length + ' seed pages served 200');
let r = await call('/nope/'); ok(r.status === 404, '404 for unknown page');
r = await call('/blog'); ok(r.status === 301, '/blog redirects to /blog/');
let hbody = await (await call('/')).text(); ok(hbody.includes('noindex'), 'noindex present by default');
ok(!hbody.includes('hostingersite.com'), 'staging host rewritten to request origin');
r = await call('/robots.txt'); ok((await r.text()).includes('Disallow: /'), 'robots disallow by default');
r = await call('/offer-data'); const o = await r.res.json(); ok(o.visible === true && o.end.startsWith('2026-12-31'), 'offer-data');
// 2. auth
r = await call('/admin/'); ok(r.status === 303 && r.res.headers.get('location').includes('a=login'), 'admin redirects to login when anonymous');
r = await call('/admin/?a=list&c=works', { auth: false }); ok(r.status === 303, 'list needs login');
let f = T.F({ u: 'tester', p: 'wrong' }); r = await call('/admin/?a=login', { method: 'POST', form: f, auth: false }); ok((await r.text()).includes('غير صحيحة'), 'wrong password rejected');
ok(await T.login() === 303, 'login ok'); const t = await T.csrf(); ok(t.length === 48, 'csrf token');
r = await call('/admin/?a=del&c=works', { method: 'POST', form: T.F({ id: 'ai', t: 'bad' }) }); ok(r.status === 400, 'csrf required on delete');
r = await call('/admin/api/upload?kind=img&uid=' + 'a'.repeat(24) + '&i=0&n=1', { method: 'POST', body: new Uint8Array([1, 2, 3]) }); ok(r.status === 400, 'upload csrf required');
r = await call('/admin/api/upload?kind=img&uid=' + 'a'.repeat(24) + '&i=0&n=1', { method: 'POST', headers: { 'x-csrf': t }, body: new Uint8Array([1, 2, 3]) }); ok(r.status === 400, 'non-image rejected');
for (const [a, c] of [['home', ''], ['offer', ''], ['list', 'works'], ['list', 'services'], ['list', 'articles'], ['edit', 'works'], ['edit', 'services'], ['edit', 'articles']]) { r = await call(`/admin/?a=${a}${c ? '&c=' + c : ''}`); const b = await r.text(); ok(r.status === 200 && b.includes('لوحة التحكم'), 'admin page ' + a + ' ' + c); }
r = await call('/admin/?a=edit&c=works&id=ai'); ok((await r.text()).includes('Plagiarism Reduction'), 'edit existing work form prefilled');
T.report();
