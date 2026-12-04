import * as T from './harness.mjs';
const { call, ok, seed, report } = T;

const ORIGIN = 'http://localhost:8888';
const urlOf = (p) => p.replace(/index\.html$/, '');
const pages = Object.keys(seed.pages).filter((p) => p.endsWith('/index.html'));
const one = (s, re) => (s.match(re) || []).length;
const first = (s, re) => (re.exec(s) || [, ''])[1];

// ---------- 1. every page: one canonical, one robots, complete social set ----------
let canonBad = [], robotsBad = [], socialBad = [], hostBad = [], ldBad = [];
const titles = new Map(), descs = new Map();
const bodies = new Map();
for (const p of pages) {
  const path = urlOf(p);
  const r = await call(path);
  const b = await r.text();
  bodies.set(path, b);
  const canon = first(b, /<link rel="canonical" href="([^"]*)">/);
  if (r.status !== 200 || one(b, /rel="canonical"/g) !== 1 || canon !== ORIGIN + path) canonBad.push(path + ' -> ' + canon);
  const rob = first(b, /<meta name="robots" content="([^"]*)">/);
  if (one(b, /name="robots"/g) !== 1 || !rob.startsWith('noindex')) robotsBad.push(path + ' -> ' + rob);
  const need = ['og:type', 'og:site_name', 'og:locale', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt'];
  const tw = ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'];
  const miss = need.filter((k) => one(b, new RegExp('property="' + k + '"', 'g')) !== 1).concat(tw.filter((k) => one(b, new RegExp('name="' + k + '"', 'g')) !== 1));
  if (miss.length) socialBad.push(path + ' missing/dup: ' + miss.join(','));
  if (b.includes('hostingersite.com')) hostBad.push(path);
  for (const m of b.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) { try { JSON.parse(m[1]); } catch { ldBad.push(path); } }
  const t = first(b, /<title>([\s\S]*?)<\/title>/).trim(), d = first(b, /<meta name="description" content="([^"]*)"/);
  titles.set(t, (titles.get(t) || 0) + 1); descs.set(d, (descs.get(d) || 0) + 1);
  if (!t || !d) canonBad.push(path + ' empty title/desc');
}
ok(canonBad.length === 0, `canonical self-referencing on all ${pages.length} pages` + (canonBad.length ? ' :: ' + canonBad.slice(0, 4).join(' | ') : ''));
ok(robotsBad.length === 0, 'exactly one robots meta per page, noindex on preview' + (robotsBad.length ? ' :: ' + robotsBad.slice(0, 4).join(' | ') : ''));
ok(socialBad.length === 0, 'complete og + twitter set on every page' + (socialBad.length ? ' :: ' + socialBad.slice(0, 4).join(' | ') : ''));
ok(hostBad.length === 0, 'no staging host left in any page');
ok(ldBad.length === 0, 'every JSON-LD block parses' + (ldBad.length ? ' :: ' + [...new Set(ldBad)].join(',') : ''));
ok([...titles.values()].every((n) => n === 1), `titles unique across pages (${titles.size} distinct / ${pages.length})`);
ok([...descs.values()].every((n) => n === 1), `descriptions unique across pages (${descs.size} distinct / ${pages.length})`);

// ---------- 2. structured data shape ----------
const home = bodies.get('/');
const flat = (b) => [...b.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => { const j = JSON.parse(m[1]); return Array.isArray(j) ? j : [j]; });
const homeLd = flat(home);
const org = homeLd.find((x) => x['@type'] === 'Organization');
const site = homeLd.find((x) => x['@type'] === 'WebSite');
ok(!!org && org.url === ORIGIN + '/' && org.logo === ORIGIN + '/uploads/logo.png' && !!org.email && !!org.telephone && Array.isArray(org.contactPoint), 'home: Organization with absolute url/logo/email/phone/contactPoint');
ok(!!site && site.url === ORIGIN + '/', 'home: WebSite node');
const art = bodies.get('/blog/research-gap/');
const artLd = flat(art);
const post = artLd.find((x) => x['@type'] === 'BlogPosting');
ok(!!post && post.url === ORIGIN + '/blog/research-gap/' && post.mainEntityOfPage === ORIGIN + '/blog/research-gap/' && !!post.publisher && !!post.image && post.inLanguage === 'ar', 'article: BlogPosting url/mainEntityOfPage/publisher/image');
ok(artLd.some((x) => x['@type'] === 'BreadcrumbList' && x.itemListElement.length === 3), 'article: BreadcrumbList with 3 levels');
const svc = bodies.get('/services/research-writing/');
const svcLd = flat(svc);
const serv = svcLd.find((x) => x['@type'] === 'Service');
ok(!!serv && serv.url === ORIGIN + '/services/research-writing/' && Array.isArray(serv.areaServed), 'service: Service with url + areaServed');
ok(svcLd.some((x) => x['@type'] === 'FAQPage'), 'service: FAQPage kept');
const work = bodies.get('/portfolio/work/ai/');
const workLd = flat(work);
ok(workLd.some((x) => x['@type'] === 'CreativeWork' && x.url === ORIGIN + '/portfolio/work/ai/'), 'work: CreativeWork url set');

// ---------- 3. share image + 404 ----------
ok(home.includes(ORIGIN + '/uploads/share.jpg'), 'home shares /uploads/share.jpg');
ok(art.includes(ORIGIN + '/uploads/new_cover_gap.png'), 'article shares its own cover image');
ok(work.includes(ORIGIN + '/uploads/portfolio/ai-f1.webp'), 'work shares its first slide image');
ok(!/og:image" content="[^"]*logo\.png/.test(art), 'article does not share the logo as its og:image');
ok(/og:image:width" content="1200"/.test(home) && /og:image:height" content="630"/.test(home), 'share image declares 1200x630');
let r = await call('/nope/');
const nf = await r.text();
ok(r.status === 404 && /name="robots" content="noindex/.test(nf) && /<h1/.test(nf) && nf.includes('الصفحة غير موجودة'), 'real 404 page: status 404, noindex, branded');

// ---------- 4. robots.txt (preview) ----------
r = await call('/robots.txt');
ok((await r.text()).includes('Disallow: /'), 'robots disallow all on preview');

// ---------- 5. redirects ----------
const red = async (p) => { const x = await call(p); return { s: x.status, l: x.res.headers.get('location') }; };
for (const [from, to] of [['/services/research-writing', '/services/research-writing/'], ['/blog/research-from-scratch', '/blog/research-from-scratch/'], ['/blog', '/blog/'], ['/services', '/services/'], ['/services/research-writing.html', '/services/research-writing/'], ['/blog/citation-mistakes', '/blog/'], ['/blog/infographic-learning', '/blog/'], ['/blog/citation-mistakes/', '/blog/']]) {
  const x = await red(from);
  ok(x.s === 301 && x.l === ORIGIN + to, `301 ${from} -> ${to}` + (x.s !== 301 ? ` (got ${x.s} ${x.l})` : ''));
}

// ---------- 6. sitemap (preview origin) ----------
r = await call('/sitemap.xml');
const sm = await r.text();
const locs = [...sm.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]);
ok(r.status === 200 && /xml/.test(r.res.headers.get('content-type') || ''), 'sitemap served as xml');
ok(locs.length === pages.length, `sitemap lists every page (${locs.length} vs ${pages.length})`);
ok(pages.every((p) => locs.includes(ORIGIN + urlOf(p))), 'every page URL present in sitemap');
ok(!locs.some((u) => u.includes('/admin') || u.includes('/404') || u.includes('/offer-data')), 'sitemap has no admin/404/utility URLs');
const lms = [...sm.matchAll(/<loc>([^<]*)<\/loc>\s*<lastmod>([^<]*)<\/lastmod>/g)];
ok(lms.length === 3 && lms.every((m) => /^\/blog\/[^/]+\/$/.test(m[1].replace(ORIGIN, '')) && /^\d{4}-\d{2}-\d{2}$/.test(m[2])), 'lastmod present on the 3 articles only, ISO dates');

// ---------- 7. article publish/delete against sitemap ----------
await T.login(); const t = await T.csrf();
const cover = '/uploads/cms/' + 'c'.repeat(20) + '.jpg';
r = await call('/admin/?a=save&c=articles', { method: 'POST', form: T.F({ t, id: '', base: 'research-gap', title: 'SEO Smoke', summary: 's', date: '2026-12-04', cat: 'c', body: 'x', gi: 'g', img_path: cover, sg_paths: '' }) });
ok(r.status === 303, 'publish article');
let sm2 = await (await call('/sitemap.xml')).text();
ok(sm2.includes('<loc>' + ORIGIN + '/blog/seo-smoke/</loc>') && /<loc>[^<]*\/blog\/seo-smoke\/<\/loc>\s*<lastmod>2026-12-04<\/lastmod>/.test(sm2), 'new article appears in sitemap with its publish date');
const newPage = await (await call('/blog/seo-smoke/')).text();
ok(/rel="canonical" href="http:\/\/localhost:8888\/blog\/seo-smoke\/"/.test(newPage) && /twitter:card/.test(newPage) && !newPage.includes('hostingersite.com'), 'new article page gets canonical + social tags');
ok(/<meta name="robots" content="noindex/.test(newPage), 'new article noindex on preview');
r = await call('/admin/?a=del&c=articles', { method: 'POST', form: T.F({ t, id: 'seo-smoke' }) });
ok(r.status === 303, 'delete article');
const sm3 = await (await call('/sitemap.xml')).text();
ok(sm3 === sm, 'sitemap back to baseline byte-for-byte after delete');

// ---------- 8. production mode: indexable, prod origin, robots with sitemap ----------
process.env.INDEXABLE = '1';
r = await call('/');
const prodHome = await r.text();
ok(!/name="robots" content="noindex/.test(prodHome), 'INDEXABLE=1: noindex removed from home');
ok(/<meta name="robots" content="index, follow/.test(prodHome), 'INDEXABLE=1: index,follow meta present');
ok(/rel="canonical" href="https:\/\/rasheedresearch.com\/"/.test(prodHome), 'INDEXABLE=1: canonical on production domain');
ok(!r.res.headers.get('x-robots-tag'), 'INDEXABLE=1: no x-robots-tag header');
let noindexLeft = [];
for (const p of pages) { const b = await (await call(urlOf(p))).text(); if (/content="noindex/.test(b)) noindexLeft.push(urlOf(p)); }
ok(noindexLeft.length === 0, 'INDEXABLE=1: no page is noindex' + (noindexLeft.length ? ' :: ' + noindexLeft.slice(0, 5).join(',') : ''));
r = await call('/robots.txt');
const rb = await r.text();
ok(/Allow: \//.test(rb) && /Disallow: \/admin\//.test(rb) && rb.includes('Sitemap: https://rasheedresearch.com/sitemap.xml'), 'INDEXABLE=1: robots allows site, blocks admin, points at sitemap');
r = await call('/sitemap.xml');
const psm = await r.text();
ok([...psm.matchAll(/<loc>([^<]*)<\/loc>/g)].every((m) => m[1].startsWith('https://rasheedresearch.com/')), 'INDEXABLE=1: sitemap URLs on production domain');
r = await call('/nope/');
ok(/content="noindex/.test(await r.text()), 'INDEXABLE=1: 404 stays noindex');
process.env.INDEXABLE = '';

report();
