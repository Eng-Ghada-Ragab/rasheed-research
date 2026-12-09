// SEO layer for the ported site.
// - seoPage(): rewrites <head> so every public page has one canonical, one robots
//   directive, a complete Open Graph + Twitter card set, and consistent JSON-LD.
// - buildSitemap(): renders sitemap.xml from the live page set on every request,
//   so a page that exists is listed and a page that is gone is not.

export const SITE_NAME = 'Rasheed Research Hub';
export const EMAIL = 'rasheedresearchhub@gmail.com';
export const PHONE = '+201113728359';
export const SHARE_IMAGE = '/uploads/share.jpg';
export const SHARE_W = 1200;
export const SHARE_H = 630;
export const GA_ID = 'G-KV36TY6LBL';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const absUrl = (u, origin) => (!u ? '' : /^https?:\/\//i.test(u) ? u : origin + (u.startsWith('/') ? u : '/' + u));

// ---------- sitemap ----------
// paths: ['/', '/blog/', ...] with trailing slashes; dates: { '/blog/x/': '2026-02-09' }
export function orderSitemapPaths(paths) {
  const top = ['/', '/blog/', '/portfolio/', '/services/'];
  const seen = new Set();
  const out = [];
  for (const p of top) if (paths.includes(p)) { out.push(p); seen.add(p); }
  const rest = paths.filter((p) => !seen.has(p)).sort();
  // group: section children before deep children, stable and readable
  const byDepth = (p) => p.split('/').filter(Boolean).length;
  rest.sort((a, b) => byDepth(a) - byDepth(b) || (a < b ? -1 : a > b ? 1 : 0));
  return out.concat(rest);
}

export function buildSitemap(origin, entries) {
  let o = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';
  for (const e of entries) {
    o += '  <url>\n    <loc>' + esc(origin + e.path) + '</loc>\n';
    if (e.lastmod) o += '    <lastmod>' + esc(e.lastmod) + '</lastmod>\n';
    o += '  </url>\n';
  }
  return o + '</urlset>\n';
}

// ---------- JSON-LD ----------
function patchObj(o, c) {
  if (!o || typeof o !== 'object') return;
  const t = o['@type'];
  if (t === 'Organization') {
    o['@id'] = c.origin + '/#organization';
    o.url = c.origin + '/';
    o.logo = c.origin + '/uploads/logo.png';
    if (!o.description) o.description = c.homeDesc;
    if (!o.email) o.email = EMAIL;
    if (!o.telephone) o.telephone = PHONE;
    if (!o.contactPoint) o.contactPoint = [{ '@type': 'ContactPoint', contactType: 'customer service', telephone: PHONE, email: EMAIL, areaServed: ['SA', 'AE', 'KW', 'QA', 'EG'], availableLanguage: ['ar', 'en'] }];
  }
  if (t === 'BlogPosting' || t === 'Article' || t === 'NewsArticle') {
    o.url = c.canonical;
    o.mainEntityOfPage = c.canonical;
    if (!o.headline) o.headline = c.title;
    o.image = absUrl(o.image || c.img, c.origin);
    o.inLanguage = o.inLanguage || 'ar';
    if (!o.publisher) o.publisher = { '@type': 'Organization', '@id': c.origin + '/#organization', name: SITE_NAME, logo: { '@type': 'ImageObject', url: c.origin + '/uploads/logo.png' } };
    if (!o.author) o.author = { '@type': 'Organization', name: SITE_NAME, url: c.origin + '/' };
  }
  if (t === 'Service') {
    o.url = c.canonical;
    if (!o.areaServed) o.areaServed = ['SA', 'AE', 'KW', 'QA', 'EG'];
    if (!o.provider) o.provider = { '@type': 'Organization', '@id': c.origin + '/#organization', name: SITE_NAME, url: c.origin + '/' };
    else if (typeof o.provider === 'object') o.provider['@id'] = o.provider['@id'] || c.origin + '/#organization';
  }
  if (t === 'CreativeWork') {
    if (!o.url) o.url = c.canonical;
    if (o.image) o.image = absUrl(o.image, c.origin);
    o.inLanguage = o.inLanguage || 'ar';
  }
  if (t === 'FAQPage') { /* already complete */ }
}

function patchLd(head, c) {
  return head.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (m, body) => {
    let j; try { j = JSON.parse(body); } catch { return m; }
    const arr = Array.isArray(j);
    const list = arr ? j : [j];
    for (const o of list) patchObj(o, c);
    return '<script type="application/ld+json">' + JSON.stringify(arr ? list : list[0]) + '</script>';
  });
}

function breadcrumb(c) {
  const seg = c.path.split('/').filter(Boolean);
  const items = [{ name: 'الرئيسية', url: c.origin + '/' }];
  if (c.path.startsWith('/blog/') && c.path !== '/blog/') items.push({ name: 'المقالات', url: c.origin + '/blog/' });
  else if (c.path.startsWith('/services/') && c.path !== '/services/') items.push({ name: 'الخدمات', url: c.origin + '/services/' });
  else if (c.path.startsWith('/portfolio/')) items.push({ name: 'سابقة الأعمال', url: c.origin + '/portfolio/' });
  if (items.length < 2 || seg.length === 0) return null;
  items.push({ name: c.crumbTitle, url: c.canonical });
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: x.url })),
  };
}

// ---------- head ----------
export function seoPage(html, { path, origin, indexable = true, is404 = false, image = '' }) {
  const at = html.indexOf('</head>');
  if (at < 0) return html;
  let head = html.slice(0, at);
  const body = html.slice(at);

  const title = (/<title>([\s\S]*?)<\/title>/.exec(head) || [, ''])[1].trim();
  const desc = (/<meta name="description" content="([^"]*)"/.exec(head) || [, ''])[1];
  const oldImg = (/<meta property="og:image" content="([^"]*)"/.exec(head) || [, ''])[1];
  const oldType = (/<meta property="og:type" content="([^"]*)"/.exec(head) || [, ''])[1];
  const homeDesc = desc;

  const canonical = origin + path;
  const isArticle = /^\/blog\/[^/]+\/$/.test(path);
  const isSection = ['/blog/', '/services/', '/portfolio/'].includes(path);
  // the caller passes the record's own artwork for articles and works; everything else shares the branded card
  const img = absUrl(image || oldImg || SHARE_IMAGE, origin);
  const usingShare = img === absUrl(SHARE_IMAGE, origin);
  const ogType = is404 ? 'website' : isArticle ? 'article' : 'website';
  const crumbTitle = title.split('|')[0].trim() || title;

  head = head
    .replace(/<link rel="canonical"[^>]*>/g, '')
    .replace(/<meta name="robots"[^>]*>/g, '')
    .replace(/<meta name="description"[^>]*>/g, '')
    .replace(/<meta property="og:[^"]*"[^>]*>/g, '')
    .replace(/<meta name="twitter:[^"]*"[^>]*>/g, '');

  const c = { origin, path, canonical, title, desc, img, homeDesc, crumbTitle };
  head = patchLd(head, c);

  if (path === '/' ) {
    head += '<script type="application/ld+json">' + JSON.stringify({
      '@context': 'https://schema.org', '@type': 'WebSite', '@id': origin + '/#website', url: origin + '/',
      name: SITE_NAME, inLanguage: 'ar', publisher: { '@id': origin + '/#organization' },
    }) + '</script>';
  }
  const bc = breadcrumb(c);
  if (bc) head += '<script type="application/ld+json">' + JSON.stringify(bc) + '</script>';

  const robots = (!indexable || is404) ? 'noindex, nofollow' : 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';
  let tags = '';
  if (desc) tags += '<meta name="description" content="' + esc(desc) + '">';
  tags += '<link rel="canonical" href="' + esc(canonical) + '">';
  tags += '<meta name="robots" content="' + robots + '">';
  tags += '<meta property="og:type" content="' + ogType + '">';
  tags += '<meta property="og:site_name" content="' + esc(SITE_NAME) + '">';
  tags += '<meta property="og:locale" content="ar_SA">';
  tags += '<meta property="og:title" content="' + esc(title) + '">';
  if (desc) tags += '<meta property="og:description" content="' + esc(desc) + '">';
  tags += '<meta property="og:url" content="' + esc(canonical) + '">';
  tags += '<meta property="og:image" content="' + esc(img) + '">';
  if (usingShare) tags += '<meta property="og:image:width" content="' + SHARE_W + '"><meta property="og:image:height" content="' + SHARE_H + '">';
  tags += '<meta property="og:image:alt" content="' + esc(SITE_NAME + ' - ' + crumbTitle) + '">';
  tags += '<meta name="twitter:card" content="summary_large_image">';
  tags += '<meta name="twitter:title" content="' + esc(title) + '">';
  if (desc) tags += '<meta name="twitter:description" content="' + esc(desc) + '">';
  tags += '<meta name="twitter:image" content="' + esc(img) + '">';
  tags += '<meta name="twitter:image:alt" content="' + esc(SITE_NAME + ' - ' + crumbTitle) + '">';

  // Google Analytics 4 (gtag.js). Only on the real public site, so preview or
  // non-indexable deploys don't send hits into the client's GA4 property.
  if (indexable) tags += '<script async src="https://www.googletagmanager.com/gtag/js?id=' + GA_ID + '"></script>'
    + '<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag("js",new Date());gtag("config","' + GA_ID + '");</script>';

  return head + tags + body;
}
