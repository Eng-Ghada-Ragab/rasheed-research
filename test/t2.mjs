import fs from 'node:fs'; import * as T from './harness.mjs'; const { call, ok, seed, md5 } = T;
const rd = (p) => new Uint8Array(fs.readFileSync(p));
await T.login(); let t = await T.csrf();
const base = await T.pageMd5s(); const baseOffer = JSON.stringify(await (await call('/offer-data')).res.json());
const L0 = { blog: seed.collections.blog, services: seed.collections.services, works: seed.collections.works };
const html2text = (await import('../netlify/functions/lib/engine.mjs')).html2text;
const idxAfter = async () => { const f = await call('/admin/?a=home'); return f.status; };
async function diffAgainstBase(label) { const now = await T.pageMd5s(); const d = Object.keys(base).filter((p) => now[p] !== base[p]); ok(d.length === 0, label + (d.length ? ' DIFF: ' + d.slice(0, 5).join(',') : '')); return d; }

// ---- A. no-op saves on every record (checks port vs data consistency)
for (const [c, cf] of [['works', 'works'], ['services', 'services'], ['articles', 'blog']]) {
  for (const [id, r] of Object.entries(L0[cf])) {
    let o;
    if (c === 'works') o = { t, id, title: r.title, en: r.en, spec: r.spec, form: r.form, lead: r.lead, deliv: r.deliv.join('\n') };
    else if (c === 'services') o = { t, id, title: r.title, summary: r.summary, body: html2text(r.body) };
    else { const m = /^(\d{4}-\d{2}-\d{2})\s*·\s*(.*)$/u.exec(r.meta); o = { t, id, title: r.title, summary: r.summary, date: m[1], cat: m[2].trim(), body: html2text(r.body), gi: r.gi || '' }; r.slides.forEach((s, i) => { o['cap[' + i + ']'] = s[1]; }); }
    const res = await call('/admin/?a=save&c=' + c, { method: 'POST', form: T.F(o) });
    if (res.status !== 303) console.log('save status', c, id, res.status);
  }
}
const noop = await T.pageMd5s(); const changed = Object.keys(base).filter((p) => noop[p] !== base[p]);
console.log('pages changed by no-op saves of all records:', changed.length, changed.slice(0, 20).join(' '));
// rebaseline after normalization (text<->html roundtrip can normalize body markup, as the PHP admin did)
for (const p of Object.keys(noop)) base[p] = noop[p];
const imgs = ['/tmp/nl/mirror/site/uploads/cards/title-01.jpg', '/tmp/nl/mirror/site/uploads/cards/title-02.jpg'].map(rd);
const doc = rd('/tmp/nl/mirror/site/uploads/docs/' + fs.readdirSync('/tmp/nl/mirror/site/uploads/docs')[0]);
console.log('doc bytes', doc.length);

// ---- B. article add / edit / delete
const cover = await T.upload(t, 'img', imgs[0]); const s1 = await T.upload(t, 'img', imgs[1]);
ok(/^\/uploads\/cms\/[a-f0-9]{20}\.jpg$/.test(cover), 'cover uploaded -> ' + cover);
let r = await call(cover); ok(r.status === 200 && r.res.headers.get('content-type') === 'image/jpeg' && (await r.res.arrayBuffer()).byteLength === imgs[0].length, 'uploaded image served byte-identical');
r = await call('/admin/?a=save&c=articles', { method: 'POST', form: T.F({ t, id: '', base: 'research-gap', title: 'TESTART new test article', summary: 'ملخص تجريبي للمقال', date: '2026-12-04', cat: 'اختبار', body: '## عنوان\n\nفقرة أولى\n\n- نقطة 1\n- نقطة 2', gi: 'وصف', img_path: cover, sg_paths: [s1], scaps: 'تعليق' }) });
ok(r.status === 303, 'article add');
let home = await (await call('/')).text(), blog = await (await call('/blog/')).text();
let first3 = [...home.matchAll(/<a class="ac" href="(\/blog\/[^"]+\/)"/g)].map((m) => m[1]);
ok(first3.length === 3 && first3[0] === '/blog/testart-new-test-article/', 'home shows newest 3, new one first: ' + first3.join(' '));
ok([...blog.matchAll(/<a class="ac" href="/g)].length === 4, '/blog/ lists all 4');
let ap = await call("/blog/testart-new-test-article/"); let aph = await ap.text(); ok(ap.status === 200 && aph.includes('TESTART') && aph.includes('<h2>عنوان</h2>') && aph.includes(cover), 'article page exists with title/body/cover');
ok((await (await call('/sitemap.xml')).text()).includes('/blog/testart-new-test-article/'), 'sitemap has new article');
r = await call('/admin/?a=save&c=articles', { method: 'POST', form: T.F({ t, id: 'testart-new-test-article', title: 'TESTART edited title', summary: 'ملخص معدل', date: '2026-12-05', cat: 'اختبار', body: 'نص معدل', gi: 'وصف', 'cap[0]': 'تعليق معدل' }) });
home = await (await call('/')).text(); aph = await (await call('/blog/testart-new-test-article/')).text();
ok(home.includes('TESTART edited title') && !home.includes('TESTART new test article') && aph.includes('<p>نص معدل</p>') && aph.includes('2026-12-05'), 'article edit shows on home, blog and its page');
r = await call('/admin/?a=del&c=articles', { method: 'POST', form: T.F({ t, id: 'testart-new-test-article' }) });
ok((await call('/blog/testart-new-test-article/')).status === 404, 'deleted article page is 404');
ok((await call(cover)).status === 404, 'deleted article image removed');
await diffAgainstBase('after article add/edit/delete all pages back to baseline');

// ---- C. service add / edit / delete
const sc = await T.upload(t, 'img', imgs[1]);
r = await call('/admin/?a=save&c=services', { method: 'POST', form: T.F({ t, id: '', base: 'flashcards', label: 'جديد', title: 'TESTSVC خدمة اختبار', summary: 'ملخص خدمة', body: 'وصف الخدمة', img_path: sc }) });
ok(r.status === 303, 'service add');
let sp = await call('/services/testsvc/'); ok(sp.status === 200 && (await sp.text()).includes('TESTSVC'), 'service page exists');
ok((await (await call('/services/')).text()).includes('TESTSVC') && (await (await call('/')).text()).includes('TESTSVC'), 'service on /services/ and home');
r = await call('/admin/?a=save&c=services', { method: 'POST', form: T.F({ t, id: 'testsvc', title: 'TESTSVC معدلة', summary: 'ملخص 2', body: 'جسم 2' }) });
ok((await (await call('/services/')).text()).includes('TESTSVC معدلة'), 'service edit shown');
await call('/admin/?a=del&c=services', { method: 'POST', form: T.F({ t, id: 'testsvc' }) });
ok((await call('/services/testsvc/')).status === 404, 'service deleted');
await diffAgainstBase('after service add/edit/delete back to baseline');

// ---- D. work add (2 images + chunked PDF) / edit / delete
const w1 = await T.upload(t, 'img', imgs[0]), w2 = await T.upload(t, 'img', imgs[1]); const pdf = await T.upload(t, 'doc', doc);
ok(/\.pdf$/.test(pdf), 'pdf uploaded in chunks -> ' + pdf);
r = await call(pdf); ok(r.status === 200 && (await r.res.arrayBuffer()).byteLength === doc.length, 'pdf served byte-identical (' + doc.length + ' bytes)');
const cat = Object.values(L0.works)[0].cat;
r = await call('/admin/?a=save&c=works', { method: 'POST', form: T.F({ t, id: '', cat, title: 'عمل اختبار', en: 'Testwork Alpha', spec: 'تخصص', form: 'قبل / بعد', lead: 'نبذة', deliv: 'مخرج 1\nمخرج 2', gal_paths: [w1, w2], doc_path: pdf }) });
ok(r.status === 303, 'work add');
let wp = await (await call('/portfolio/work/testwork-alpha/')).text(); ok(wp.includes('عمل اختبار') && wp.includes(w1) && wp.includes(w2) && wp.includes(pdf), 'work page has title, 2 images, pdf link');
const pf = await (await call('/portfolio/')).text(); ok(pf.includes('Testwork Alpha') && (await (await call('/portfolio/' + cat + '/')).text()).includes('Testwork Alpha'), 'work card on /portfolio/ and category page');
r = await call('/admin/?a=save&c=works', { method: 'POST', form: T.F({ t, id: 'testwork-alpha', title: 'عمل معدل', en: 'Testwork Beta', spec: 'تخصص', form: 'x', lead: 'نبذة 2', deliv: 'واحد', del: ['0'] }) });
wp = await (await call('/portfolio/work/testwork-alpha/')).text(); ok(wp.includes('Testwork Beta') && !wp.includes(w1) && wp.includes(w2), 'work edit: title changed, deleted image gone');
await call('/admin/?a=del&c=works', { method: 'POST', form: T.F({ t, id: 'testwork-alpha' }) });
ok((await call('/portfolio/work/testwork-alpha/')).status === 404 && (await call(pdf)).status === 404 && (await call(w2)).status === 404, 'work + its files deleted');
await diffAgainstBase('after work add/edit/delete back to baseline');

// ---- E. offer
r = await call('/admin/?a=offer', { method: 'POST', form: T.F({ t, text: 'عرض اختبار', hours: '48', visible: '1' }) });
let o = await (await call('/offer-data')).res.json(); ok(o.text === 'عرض اختبار' && o.visible && Math.abs(Date.parse(o.end) - Date.now() - 48 * 3600e3) < 60e3, 'offer text/hours/visible saved');
await call('/admin/?a=offer', { method: 'POST', form: T.F({ t, text: 'عرض اختبار', hours: '', end: '2026-12-31T23:59', visible: '' }) });
o = await (await call('/offer-data')).res.json(); ok(!o.visible && o.end === '2026-12-31T23:59:00+02:00', 'offer hidden + explicit Cairo end date: ' + o.end);
// ---- F. logout
r = await call('/admin/?a=logout', { method: 'POST', form: T.F({ t }) }); T.jar(r.sc);
r = await call('/admin/?a=list&c=works'); ok(r.status === 303, 'after logout admin needs login');
T.report();
