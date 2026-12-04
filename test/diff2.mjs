import fs from 'node:fs'; import * as T from './harness.mjs'; const { call, seed } = T;
await T.login(); const t = await T.csrf(); const E = await import('../netlify/functions/lib/engine.mjs');
const [c, id, path] = process.argv.slice(2); const cf = c === "services" ? 'services' : 'blog'; const r = seed.collections[cf][id];
let o = { t, id, title: r.title, summary: r.summary, body: E.html2text(r.body) };
if (cf === 'blog') { const m = /^(\d{4}-\d{2}-\d{2})\s*·\s*(.*)$/u.exec(r.meta); Object.assign(o, { date: m[1], cat: m[2].trim(), gi: r.gi || '' }); r.slides.forEach((s, i) => { o['cap[' + i + ']'] = s[1]; }); }
await call('/admin/?a=save&c=' + c, { method: 'POST', form: T.F(o) });
const now = await (await call(path)).text();
const old = seed.pages[path + 'index.html'].split('https://rasheedresearch.com').join(T.B).split('https://brown-snake-328819.hostingersite.com').join(T.B);
fs.writeFileSync('/tmp/nl/old.html', old.replace(/></g, '>\n<')); fs.writeFileSync('/tmp/nl/new.html', now.replace(/></g, '>\n<'));
