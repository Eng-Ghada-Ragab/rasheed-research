import { handleAdmin, handleUpload } from './lib/admin.mjs';
import { openStore, readPage, pageKeys, VFS, getOffer, getColl, seed } from './lib/store.mjs';
import { seoPage, buildSitemap, orderSitemapPaths, SHARE_IMAGE } from './lib/seo.mjs';

export const config = { path: '/*', preferStatic: true };

const MIME = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', pdf: 'application/pdf' };
const STAGING = 'https://brown-snake-328819.hostingersite.com';
const PROD = 'https://rasheedresearch.com';
const indexable = () => process.env.INDEXABLE === '1';
const seoOn = () => process.env.SEO !== '0';
function origin(req) { return indexable() ? (process.env.SITE_URL || PROD).replace(/\/$/, '') : new URL(req.url).origin; }

// old-site URLs that no longer have a page of their own
const GONE = {
'/blog/citation-mistakes': '/blog/choose-research-title/',
  '/blog/infographic-learning': '/services/infographic-design/',
};

function transform(html, req, path, image = '') {
  const o = origin(req);
  html = html.split(STAGING).join(o).split(PROD).join(o);
  if (seoOn()) html = seoPage(html, { path, origin: o, indexable: indexable(), is404: path === '/404.html', image });
  else if (indexable()) html = html.replace('<meta name="robots" content="noindex,nofollow">', '');
  return html;
}
function htmlHeaders(extra = {}) {
  const h = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate', ...extra };
  if (!indexable()) h['x-robots-tag'] = 'noindex, nofollow';
  return h;
}
const HTML = (body, status = 200, extra = {}) => new Response(body, { status, headers: htmlHeaders(extra) });
const XML = (body) => new Response(body, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' } });

async function sitemap(store, req) {
  const keys = await pageKeys(store);
  const paths = keys.filter((k) => k.endsWith('/index.html')).map((k) => k.slice(0, -10));
  const blog = await getColl(store, 'blog');
  const dates = {};
  for (const r of Object.values(blog || {})) if (r && r.meta) dates['/blog/' + r.id + '/'] = String(r.meta).slice(0, 10);
  const entries = orderSitemapPaths(paths).map((p) => ({ path: p, lastmod: dates[p] }));
  return buildSitemap(origin(req), entries);
}

export default async (req, ctx) => {
  const url = new URL(req.url); let path = decodeURIComponent(url.pathname);
  if (path === '/admin') return Response.redirect(url.origin + '/admin/', 301);
  if (path === '/admin/api/upload') return handleUpload(req);
  if (path === '/admin/') return handleAdmin(req, ctx);
  if (path === '/offer-data') {
    const o = await getOffer(openStore());
    return new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }
  if (path === '/robots.txt') {
    const body = indexable()
      ? 'User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /admin/api/\nDisallow: /offer-data\n\nSitemap: ' + origin(req) + '/sitemap.xml\n'
      : 'User-agent: *\nDisallow: /\n';
    return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' } });
  }
  if (path === '/sitemap.xml') return XML(await sitemap(openStore(), req));
  let m = /^\/uploads\/(cms|docs)\/([a-f0-9]{20}\.(jpg|png|webp|pdf))$/.exec(path);
  if (m) {
    const b = await openStore().get('f:' + path, { type: 'arrayBuffer' });
    if (!b) return HTML(await notFound(req), 404);
    return new Response(b, { headers: { 'content-type': MIME[m[3]], 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  if (path.endsWith('/index.html')) return Response.redirect(url.origin + path.slice(0, -10) + url.search, 301);
  if (GONE[path.replace(/\/$/, '')]) return Response.redirect(url.origin + GONE[path.replace(/\/$/, '')] + url.search, 301);
  if (path === '/404.html') return HTML(await notFound(req), 404);
  if (/\.html$/i.test(path)) return Response.redirect(url.origin + path.slice(0, -5) + '/' + url.search, 301);
  if (!path.endsWith('/')) { if (/\.[a-z0-9]{2,5}$/i.test(path)) return HTML(await notFound(req), 404); return Response.redirect(url.origin + path + '/' + url.search, 301); }
  const store = openStore();
  const html = await readPage(store, path + 'index.html');
  if (html === null) return HTML(await notFound(req), 404);
  return HTML(transform(html, req, path, await shareArt(store, path)));
};

async function shareArt(store, path) {
  let m = /^\/blog\/([^/]+)\/$/.exec(path);
  if (m) { const blog = await getColl(store, 'blog'); const r = blog && blog[m[1]]; return (r && r.cover) || ''; }
  m = /^\/portfolio\/work\/([^/]+)\/$/.exec(path);
  if (m) { const works = await getColl(store, 'works'); const r = works && works[m[1]]; return (r && r.imgs && r.imgs[0]) || ''; }
  return '';
}

async function notFound(req) { return transform(seed.notfound, req, '/404.html'); }
