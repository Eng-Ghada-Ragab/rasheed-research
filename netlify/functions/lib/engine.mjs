// Site engine (JS port of the tested PHP engine). Works on a virtual file system `fs`:
//   fs.read(path) -> string|null, fs.write(path, str), fs.del(path), fs.list() -> sorted array of .html paths
// Paths look like "/blog/research-gap/index.html" and "/sitemap.xml".
export const h = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const hq = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
const chars = (s) => Array.from(String(s));
export const mbsub = (s, n) => chars(s).slice(0, n).join('');
export const clean = (s, max = 300) => {
  s = String(s ?? '').replace(/\s+/gu, ' ').trim();
  s = s.replace(/"/g, '”').replace(/[<>]/g, '');
  return mbsub(s, max);
};
const q = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const rx = (src, flags = 'su') => new RegExp(src, flags);
const OLD_HOST = 'https://rasheedresearch.com';

// ---------- card patterns ----------
export function cardPats(href) {
  const k = q(href);
  return {
    A: '<a class="[^"]*" href="' + k + '">.*?</a>',
    L: '<li><a href="' + k + '">.*?</a></li>',
    S: '<div class="sc[^"]*"><img[^>]*><div class="t">(?:(?!<div class="sc).)*?<a class="m" href="' + k + '">[^<]*</a></div></div>',
  };
}
export function deleteCards(html, href) {
  const P = cardPats(href);
  for (const k of ['S', 'L', 'A']) html = html.replace(rx(P[k], 'gsu'), '');
  return html;
}
export function replaceCards(html, href, kind, fn) {
  return html.replace(rx(cardPats(href)[kind], 'gsu'), (m) => fn(m));
}
// insert `neu` after the run of adjacent sibling cards starting with the card of basehref
export function insertAfterRun(html, basehref, kind, sibpat, neu, atStart = false) {
  const m = rx(cardPats(basehref)[kind], 'su').exec(html);
  if (!m) return [html, false];
  const start = m.index;
  let pos = start + m[0].length;
  if (atStart) return [html.slice(0, start) + neu + html.slice(start), true];
  const sib = rx(sibpat, 'suy');
  for (;;) {
    sib.lastIndex = pos;
    const mm = sib.exec(html);
    if (!mm) break;
    pos += mm[0].length;
  }
  return [html.slice(0, pos) + neu + html.slice(pos), true];
}
const repAll = (s, a, b) => (a === '' ? s : s.split(a).join(b));
export function rep(html, old, neu) {
  if (old === '' || old === neu) return html;
  const e = h(neu);
  const pairs = [['>' + old + '<', '>' + e + '<'], ['"' + old + '"', '"' + e + '"'], ['/ ' + old + '</p>', '/ ' + e + '</p>'], ['>' + old + ' |', '>' + e + ' |'], ['"' + old + ' |', '"' + e + ' |'], ['«' + old + '»', '«' + e + '»']];
  for (const [a, b] of pairs) html = repAll(html, a, b);
  return html;
}
const one = (s, re, fn) => s.replace(re, (...a) => fn(...a));

// ---------- WORKS ----------
export function workCard(r) {
  const t = h(r.title), im = r.imgs[0], n = r.pkn !== undefined ? r.pkn : r.imgs.length;
  return '<a class="pk" href="/portfolio/work/' + r.id + '/"><div class="pki" style="--bg:url(\'' + im + '\')"><img loading="lazy" src="' + im + '" alt="' + t + '"><span class="pkc">' + h(r.catlabel) + '</span><span class="pkn">' + n + ' معاينة</span></div><div class="pkb"><h3>' + t + '</h3><p class="en" dir="ltr">' + h(r.en) + '</p><p>' + h(r.spec) + '</p><div class="pkf"><span>' + h(r.form) + '</span><i>عرض العمل ←</i></div></div></a>';
}
export function workSlides(r) {
  let o = ''; const n = r.imgs.length, t = h(r.title);
  r.imgs.forEach((im, i) => { o += '<div class="sl"><div class="sm" style="--bg:url(\'' + im + '\')"><img' + (i ? ' loading="lazy"' : '') + ' src="' + im + '" alt="' + t + ' - ' + (i + 1) + '"></div><p class="sd" style="direction:ltr">' + (i + 1) + ' / ' + n + '</p></div>'; });
  return o;
}
export function workPage(html, old, r) {
  const t = h(r.title), en = h(r.en), lead = h(r.lead), desc = h(mbsub(r.lead, 150));
  const ttl = t + ' | ' + en + ' | سابقة الأعمال';
  html = html.replace(rx('<title>.*?</title>'), () => '<title>' + ttl + '</title>');
  html = html.replace(/(<meta name="description" content=")[^"]*(")/u, (m, a, b) => a + desc + b);
  html = html.replace(/(<meta property="og:title" content=")[^"]*(")/u, (m, a, b) => a + ttl + b);
  html = html.replace(/(<meta property="og:description" content=")[^"]*(")/u, (m, a, b) => a + desc + b);
  const abs = OLD_HOST + r.imgs[0];
  html = html.replace(rx('<script type="application/ld\\+json">\\{"@context":"https://schema.org","@type":"CreativeWork".*?</script>'), () => '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'CreativeWork', name: r.title, alternateName: r.en, image: abs, inLanguage: 'ar' }) + '</script>');
  html = html.replace(rx('(<p class="crumb">.*?/ )[^<]*(</p>)'), (m, a, b) => a + t + b);
  html = html.replace(rx('<span class="w2m">.*?</span>'), () => '<span class="w2m">' + h(r.spec + ' · ' + r.form) + '</span>');
  html = html.replace(rx('<h1>.*?</h1><p class="wen" dir="ltr" lang="en">.*?</p><p class="wlead">.*?</p>'), () => '<h1>' + t + '</h1><p class="wen" dir="ltr" lang="en">' + en + '</p><p class="wlead">' + lead + '</p>');
  html = html.replace(rx('<div class="sl-track" id="slt">.*?</div><button type="button" class="sa sn"'), () => '<div class="sl-track" id="slt">' + workSlides(r) + '</div><button type="button" class="sa sn"');
  html = html.replace(rx('<div class="sdots" id="sdt"></div></div>(?:<p class="wdl">.*?</p>)?'), () => {
    let dl = '';
    if (r.doc) dl = '<p class="wdl"><a class="btn" style="display:block;text-align:center;margin:12px 0;background:var(--teal);color:#fff" href="' + hq(r.doc) + '" target="_blank" rel="noopener">لتحميل الملف بالكامل (PDF) ↓</a></p>';
    return '<div class="sdots" id="sdt"></div></div>' + dl;
  });
  html = html.replace(rx('<h3>المخرجات المنفّذة</h3><ul>.*?</ul>'), () => '<h3>المخرجات المنفّذة</h3><ul>' + r.deliv.map((d) => '<li>' + h(d) + '</li>').join('') + '</ul>');
  html = html.replace(rx('<ul class="wd">.*?</ul>'), () => '<ul class="wd"><li><b>القسم:</b> ' + h(r.catlabel) + '</li><li><b>التخصص:</b> ' + h(r.spec) + '</li><li><b>الشكل:</b> ' + h(r.form) + '</li></ul>');
  html = html.replace(/(<textarea id="simt"[^>]*>[^«]*)«[^»]*»/u, (m, a) => a + '«' + t + '»');
  return html;
}
export function sitemap(fs, url, add) {
  let s = fs.read('/sitemap.xml'); if (s === null) return;
  const e = '<url><loc>' + OLD_HOST + url + '</loc></url>';
  if (add) { if (!s.includes(e)) s = s.replace('</urlset>', () => e + '</urlset>'); } else s = repAll(s, e, '');
  fs.write('/sitemap.xml', s);
}
function pfcFix(card, r) {
  const im = r.imgs[0], t = h(r.title);
  card = card.replace(/src="[^"]*"/u, () => 'src="' + im + '"');
  card = card.replace(/alt="[^"]*"/u, () => 'alt="' + t + '"');
  return card.replace(rx('<span>.*?</span>'), () => '<span>' + t + '</span>');
}
export function workApply(fs, r) {
  const f = '/portfolio/work/' + r.id + '/index.html'; const hh = fs.read(f); if (hh === null) return false;
  fs.write(f, workPage(hh, r, r)); const href = '/portfolio/work/' + r.id + '/';
  for (const p of fs.list()) {
    const s = fs.read(p);
    if (!s.includes('href="' + href + '"') || p === f) continue;
    const n = replaceCards(s, href, 'A', (c) => (c.startsWith('<a class="pfc') ? pfcFix(c, r) : (c.startsWith('<a class="pk"') ? workCard(r) : c)));
    if (n !== s) fs.write(p, n);
  }
  return true;
}
export function workDelete(fs, id) {
  const href = '/portfolio/work/' + id + '/', dir = '/portfolio/work/' + id;
  for (const p of fs.list()) {
    if (p.startsWith(dir + '/')) continue;
    const s = fs.read(p); if (!s.includes('href="' + href + '"')) continue;
    const n = deleteCards(s, href); if (n !== s) fs.write(p, n);
  }
  for (const p of fs.list()) if (p.startsWith(dir + '/')) fs.del(p);
  sitemap(fs, href, false); return true;
}
export function workAdd(fs, r, base) {
  const bh = fs.read('/portfolio/work/' + base.id + '/index.html'); if (bh === null) return false;
  let n = workPage(bh, base, r); n = repAll(n, '/portfolio/work/' + base.id + '/', '/portfolio/work/' + r.id + '/');
  fs.write('/portfolio/work/' + r.id + '/index.html', n);
  for (const rel of ['/portfolio/index.html', '/portfolio/' + r.cat + '/index.html']) {
    const s = fs.read(rel); if (s === null) continue;
    const m = /<a class="pk" href="(\/portfolio\/work\/[^"]+\/)">/u.exec(s); if (!m) continue;
    const [s2, ok] = insertAfterRun(s, m[1], 'A', '<a class="pk" href="/portfolio/work/[^"]*/">.*?</a>', workCard(r));
    if (ok) fs.write(rel, s2);
  }
  sitemap(fs, '/portfolio/work/' + r.id + '/', true); return true;
}
export function stats(fs, L) {
  if (!L || typeof L !== 'object') return false;
  const p = '/portfolio/index.html'; const s = fs.read(p); if (s === null) return false;
  let n = 0, imgs = 0; const cats = new Set(), specs = new Set();
  for (const r of Object.values(L)) { if (!r || !r.id) continue; n++; imgs += (r.imgs || []).length; if (r.cat) cats.add(r.cat); if (r.spec) specs.add(r.spec); }
  const reps = [['نموذجاً مختاراً', n], ['تصنيفات للخدمات', cats.size], ['تخصصات علمية', specs.size], ['معاينة بصرية', imgs]];
  let out = s;
  for (const x of reps) out = out.replace(rx('<b>\\d+</b><span>' + q(x[0]) + '</span>', 'u'), () => '<b>' + x[1] + '</b><span>' + x[0] + '</span>');
  if (out !== s) fs.write(p, out);
  return true;
}

// ---------- services & articles (variant based) ----------
export function repAllPages(fs, fn, skip = []) {
  for (const p of fs.list()) { if (skip.includes(p)) continue; const s = fs.read(p); const n = fn(s, p); if (n !== null && n !== undefined && n !== s) fs.write(p, n); }
}
export function applyVariants(s, rec, neu) {
  for (const o of rec.tv || []) s = rep(s, o, neu.title);
  for (const o of rec.tvp || []) s = rep(s, o, (rec.prefix || '') + neu.title);
  for (const o of rec.sv || []) s = rep(s, o, neu.summary);
  if (neu.gi !== undefined) for (const o of rec.giv || []) s = rep(s, o, neu.gi);
  if (neu.img) for (const o of rec.iv || []) s = repAll(s, o, neu.img);
  return s;
}
export function setBody(s, type, body) {
  const look = type === 'services' ? '<section class="stp">' : '<div class="cta2">';
  return s.replace(rx('<div class="art">.*?(' + q(look) + ')'), (m, a) => '<div class="art">' + body + '</div>' + a);
}
export function slidesHtml(title, slides) {
  let o = '';
  slides.forEach((sl, i) => { o += '<div class="sl"><div class="sm" style="--bg:url(\'' + sl[0] + '\')"><img' + (i ? ' loading="lazy"' : '') + ' src="' + sl[0] + '" alt="' + h(title) + ' - ' + (i + 1) + '"></div><p class="sd">' + h(sl[1]) + '</p></div>'; });
  return o;
}
const SLT = '<div class="sl-track" id="slt">.*?</div><button type="button" class="sa sn"';
export function editItem(fs, rec, neu) {
  const base = rec.type === 'services' ? '/services/' : '/blog/'; const page = base + rec.id + '/index.html';
  const newrec = { ...rec }; newrec.title = neu.title; newrec.summary = neu.summary;
  const tch = neu.title !== rec.title, sch = neu.summary !== rec.summary, gch = neu.gi !== undefined && neu.gi !== (rec.gi || '');
  const vrec = { ...rec }; if (!tch) { vrec.tv = []; vrec.tvp = []; } if (!sch) vrec.sv = []; if (!gch) vrec.giv = [];
  const newv = { ...neu }; if (!gch) delete newv.gi;
  repAllPages(fs, (s) => applyVariants(s, vrec, newv));
  let s = fs.read(page);
  if (neu.body !== undefined) s = setBody(s, rec.type, neu.body);
  if (rec.type === 'blog' && neu.slides !== undefined) s = s.replace(rx(SLT), () => '<div class="sl-track" id="slt">' + slidesHtml(neu.title, neu.slides) + '</div><button type="button" class="sa sn"');
  fs.write(page, s);
  newrec.tv = tch ? [neu.title] : rec.tv; newrec.sv = sch ? [neu.summary] : rec.sv;
  if (neu.body !== undefined) newrec.body = neu.body; if (neu.slides !== undefined) newrec.slides = neu.slides;
  if (neu.gi !== undefined && gch) { newrec.gi = neu.gi; newrec.giv = [neu.gi]; }
  if (neu.img) { newrec.iv = [neu.img]; if (rec.type === 'blog') newrec.cover = neu.img; }
  if (rec.tvp && rec.tvp.length) newrec.tvp = tch ? [(rec.prefix || '') + neu.title] : rec.tvp;
  return newrec;
}
export function homeBackfill(fs) {
  const home = '/index.html', blog = '/blog/index.html';
  const hh = fs.read(home), b = fs.read(blog); if (hh === null || b === null) return false;
  const map = new Map(), order = [];
  for (const m of b.matchAll(rx('<a class="ac" href="(/blog/[^"]+/)">.*?</a>', 'gsu'))) { if (!map.has(m[1])) { map.set(m[1], m[0]); order.push(m[1]); } }
  if (!order.length) return false;
  const want = order.slice(0, 3);
  const open = '<div class="bgrid">', close = '</div><div class="morebar">';
  const start = hh.indexOf(open); if (start < 0) return false;
  const end = hh.indexOf(close, start); if (end < 0) return false;
  const inner = hh.slice(start + open.length, end);
  const have = [...inner.matchAll(/<a class="ac" href="(\/blog\/[^"]+\/)">/gu)].map((m) => m[1]);
  if (JSON.stringify(have) === JSON.stringify(want)) return false;
  fs.write(home, hh.slice(0, start) + open + want.map((x) => map.get(x)).join('') + hh.slice(end));
  return true;
}
export function deleteItem(fs, rec) {
  const base = rec.type === 'services' ? '/services/' : '/blog/'; const href = base + rec.id + '/', dir = href;
  for (const p of fs.list()) {
    if (p.startsWith(dir)) continue;
    const s = fs.read(p); if (!s.includes('href="' + href + '"')) continue;
    const n = deleteCards(s, href); if (n !== s) fs.write(p, n);
  }
  for (const p of fs.list()) if (p.startsWith(dir)) fs.del(p);
  sitemap(fs, href, false); if (rec.type === 'blog') homeBackfill(fs); return true;
}
export function addService(fs, base, neu) {
  const bp = '/services/' + base.id + '/index.html'; const page = fs.read(bp); const href = '/services/' + neu.id + '/';
  if (page === null) return false;
  let s = applyVariants(page, base, neu); s = repAll(s, '/services/' + base.id + '/', href);
  s = setBody(s, 'services', neu.body);
  s = s.replace(rx('<section class="faq2">.*?</section>'), '');
  s = s.replace(rx('<script type="application/ld\\+json">\\[\\{"@context":"https://schema.org","@type":"Service".*?</script>'), () => '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@type': 'Service', name: neu.title, provider: { '@type': 'Organization', name: 'Rasheed Research Hub' } }) + '</script>');
  const bli = '<li><a href="/services/' + base.id + '/">' + base.title + '</a></li>';
  s = s.replace('<ul class="oth">', () => '<ul class="oth">' + bli);
  fs.write('/services/' + neu.id + '/index.html', s);
  const li = '<li><a href="' + href + '">' + h(neu.title) + '</a></li>';
  for (const p of fs.list().filter((x) => /^\/services\/[^/]+\/index\.html$/.test(x))) {
    if (p === '/services/' + neu.id + '/index.html') continue; const t = fs.read(p);
    const m = /<li><a href="(\/services\/[^"]+\/)">/u.exec(t); if (!m) continue;
    const [t2, ok] = insertAfterRun(t, m[1], 'L', '<li><a href="/services/[^"]*/">.*?</a></li>', li); if (ok) fs.write(p, t2);
  }
  { // services index card
    const p = '/services/index.html'; const t = fs.read(p); const m = rx(cardPats('/services/' + base.id + '/').A).exec(t || '');
    if (m) { let c = applyVariants(m[0], base, neu); c = repAll(c, '/services/' + base.id + '/', href); c = c.replace(/(<span>)[^<]*(<\/span><i>)/u, (x, a, b) => a + 'اطلب الخدمة' + b);
      const [t2, ok] = insertAfterRun(t, '/services/' + base.id + '/', 'A', '<a class="pk svp" href="/services/[^"]*/">.*?</a>', c); if (ok) fs.write(p, t2); }
  }
  { // home card
    const p = '/index.html'; const t = fs.read(p); const m = rx(cardPats('/services/' + base.id + '/').S).exec(t || '');
    if (m) { let c = applyVariants(m[0], base, neu); c = repAll(c, '/services/' + base.id + '/', href); c = c.replace(/<span class="k">.*?<\/span>/u, () => '<span class="k">' + h(neu.label) + '</span>');
      const [t2, ok] = insertAfterRun(t, '/services/' + base.id + '/', 'S', '<div class="sc[^"]*"><img[^>]*><div class="t">(?:(?!<div class="sc).)*?<a class="m" href="/services/[^"]*/">[^<]*</a></div></div>', c); if (ok) fs.write(p, t2); }
  }
  sitemap(fs, href, true); return true;
}
export function blogCard(rec, meta) {
  const t = h(rec.title);
  return '<a class="ac" href="/blog/' + rec.id + '/"><div class="im"><img src="' + rec.cover + '" alt="' + t + '"></div><div class="b"><div class="meta">' + h(meta) + '</div><h3>' + t + '</h3><p>' + h(rec.summary) + '</p><span>اقرأ المزيد ←</span></div></a>';
}
export function addArticle(fs, base, neu) {
  const href = '/blog/' + neu.id + '/'; const page = fs.read('/blog/' + base.id + '/index.html'); if (page === null) return false;
  let s = applyVariants(page, base, { title: neu.title, summary: neu.summary, img: neu.cover, gi: neu.gi !== undefined && neu.gi !== '' ? neu.gi : (base.gi || '') });
  s = repAll(s, '/blog/' + base.id + '/', href);
  s = setBody(s, 'blog', neu.body);
  s = s.replace(rx(SLT), () => '<div class="sl-track" id="slt">' + slidesHtml(neu.title, neu.slides) + '</div><button type="button" class="sa sn"');
  s = s.replace(rx('<section class="aq".*?</section><script src="/aq.js"></script>'), '');
  s = s.replace(rx('<div class="art"><h3>جاهز للخطوة التالية؟</h3>.*?</div>'), '');
  s = repAll(s, '"datePublished":"' + base.meta.slice(0, 10) + '"', '"datePublished":"' + neu.date + '"');
  fs.write(href + 'index.html', s);
  const meta = neu.date + ' · ' + neu.cat; const rec = { id: neu.id, title: neu.title, summary: neu.summary, cover: neu.cover };
  for (const rel of ['/blog/index.html', '/index.html']) {
    const t = fs.read(rel); const m = /<a class="ac" href="(\/blog\/[^"]+\/)">/u.exec(t || ''); if (!m) continue;
    let [t2, ok] = insertAfterRun(t, m[1], 'A', '', blogCard(rec, meta), true);
    if (ok && rel === '/index.html') {
      const all = [...t2.matchAll(/<a class="ac" href="(\/blog\/[^"]+\/)">.*?<\/a>/gsu)]; const orig = [...t.matchAll(/<a class="ac" href="(\/blog\/[^"]+\/)">.*?<\/a>/gsu)].length;
      if (all.length > orig) { const last = all[all.length - 1][1]; t2 = deleteCards(t2, last); }
    }
    if (ok) fs.write(rel, t2);
  }
  sitemap(fs, href, true); return true;
}

// ---------- body text <-> html ----------
export function inline(s) {
  s = String(s).replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (m, tag) => {
    tag = tag.toLowerCase(); if (!['b', 'strong', 'em', 'i', 'br'].includes(tag)) return '';
    return m.startsWith('</') ? '</' + tag + '>' : '<' + tag + '>';
  });
  s = s.replace(/<(?![/a-zA-Z])/g, '&lt;');
  return s.trim().replace(/\s+/gu, ' ');
}
export function text2html(t) {
  t = String(t ?? '').replace(/\r/g, ''); const blocks = t.trim().split(/\n{2,}/); const o = [];
  for (let b of blocks) {
    b = b.trim(); if (b === '') continue; const lines = b.split('\n');
    if (b.startsWith('- ')) { o.push('<ul>' + lines.map((l) => '<li>' + inline(l.replace(/^- /, '')) + '</li>').join('') + '</ul>'); continue; }
    let li = '';
    for (let l of lines) {
      l = l.trim();
      if (l.startsWith('- ')) { li += '<li>' + inline(l.slice(2)) + '</li>'; continue; }
      if (li !== '') { o.push('<ul>' + li + '</ul>'); li = ''; }
      if (l === '') continue;
      if (l.startsWith('#### ')) o.push('<h4>' + inline(l.slice(5)) + '</h4>');
      else if (l.startsWith('### ')) o.push('<h3>' + inline(l.slice(4)) + '</h3>');
      else if (l.startsWith('## ')) o.push('<h2>' + inline(l.slice(3)) + '</h2>');
      else if (l.startsWith('> ')) o.push('<div class="callout" style="text-align:center"><b>' + inline(l.slice(2)) + '</b></div>');
      else o.push('<p>' + inline(l) + '</p>');
    }
    if (li !== '') o.push('<ul>' + li + '</ul>');
  }
  return o.join('\n');
}
export function html2text(hh) {
  hh = String(hh ?? '').replace(/\r/g, ''); const o = [];
  for (const x of hh.matchAll(rx('<(p|h2|h3|h4|ul|div class="callout"[^>]*)>(.*?)</(?:p|h2|h3|h4|ul|div)>', 'gsu'))) {
    const tag = x[1], inn = x[2];
    if (tag === 'p') o.push(inn); else if (tag === 'h2') o.push('## ' + inn); else if (tag === 'h3') o.push('### ' + inn); else if (tag === 'h4') o.push('#### ' + inn);
    else if (tag === 'ul') o.push([...inn.matchAll(rx('<li>(.*?)</li>', 'gsu'))].map((z) => '- ' + z[1]).join('\n'));
    else o.push('> ' + inn.replace(/<\/?b>/g, ''));
  }
  return o.join('\n\n');
}
export function slug(s, fallback) {
  s = String(s).replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase();
  return s !== '' ? s.slice(0, 40) : fallback;
}
