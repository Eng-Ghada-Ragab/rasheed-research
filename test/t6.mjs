const site = (await import('../netlify/functions/site.mjs')).default;
const B = 'http://localhost:8888';
const paths = ['/', '/services/research-writing', '/services/brochure-design', '/services/plagiarism-reduction', '/services/presentation-design', '/services/training-kits', '/services/flashcards', '/services/infographic-design', '/services/mendeley-citation', '/blog/research-from-scratch', '/blog/citation-mistakes', '/blog/infographic-learning',
  '/services/research-writing/', '/blog/research-from-scratch/', '/services/', '/blog/', '/sitemap.xml', '/robots.txt', '/services', '/blog'];
for (const p of paths) {
  const r = await site(new Request(B + p), { ip: '9.9.9.9' });
  console.log(String(r.status).padEnd(4), p.padEnd(34), 'location=' + (r.headers.get('location') || '-'));
}
