import { getStore } from '@netlify/blobs';
import fsn from 'node:fs';
import pathn from 'node:path';
import seed from './seed.mjs';

// ---- backend: Netlify Blobs (real) or a local folder (RR_LOCAL_STORE, used only by the offline test harness) ----
function localStore(dir) {
  const f = (k) => pathn.join(dir, encodeURIComponent(k));
  fsn.mkdirSync(dir, { recursive: true });
  return {
    async get(k, o = {}) {
      try { const b = fsn.readFileSync(f(k)); if (o.type === 'json') return JSON.parse(b.toString('utf8')); if (o.type === 'arrayBuffer') return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); return b.toString('utf8'); } catch { return null; }
    },
    async set(k, v) { fsn.writeFileSync(f(k), typeof v === 'string' ? v : Buffer.from(v)); },
    async delete(k) { try { fsn.unlinkSync(f(k)); } catch { /* ignore */ } },
    async list(o = {}) { const names = fsn.readdirSync(dir).map(decodeURIComponent).filter((n) => !o.prefix || n.startsWith(o.prefix)); return { blobs: names.map((key) => ({ key })) }; },
  };
}
export function openStore() {
  if (process.env.RR_LOCAL_STORE) return localStore(process.env.RR_LOCAL_STORE);
  return getStore({ name: 'rr-site', consistency: 'strong' });
}

export const COLLECTIONS = ['works', 'services', 'blog'];

export async function getColl(store, name) {
  const v = await store.get('c:' + name, { type: 'json' });
  return v || structuredClone(seed.collections[name]);
}
export async function putColl(store, name, data) { await store.set('c:' + name, JSON.stringify(data)); }
export async function getOffer(store) {
  const v = await store.get('offer', { type: 'json' });
  return v || { ...seed.offer };
}
export async function putOffer(store, o) { await store.set('offer', JSON.stringify(o)); }

// ---- page overlay: seed pages + changes stored in Blobs ----
async function getIndex(store) { return (await store.get('pgindex', { type: 'json' })) || {}; }

// every page path the site currently has (seed minus deletions, plus overlay writes)
export async function pageKeys(store) {
  const idx = await getIndex(store); const keys = new Set(Object.keys(seed.pages));
  for (const [p, st] of Object.entries(idx)) { if (st === 0) keys.delete(p); else keys.add(p); }
  return [...keys];
}

// read one public page (cheap path for visitors)
export async function readPage(store, path) {
  const idx = await getIndex(store);
  if (idx[path] === 0) return null;
  if (idx[path] === 1) { const v = await store.get('pg:' + path); if (v !== null) return v; }
  return Object.prototype.hasOwnProperty.call(seed.pages, path) ? seed.pages[path] : null;
}

export class VFS {
  constructor(store) { this.store = store; this.pages = new Map(); this.orig = new Map(); this.index = {}; }
  async load() {
    this.index = await getIndex(this.store);
    for (const [p, s] of Object.entries(seed.pages)) this.pages.set(p, s);
    const jobs = [];
    for (const [p, st] of Object.entries(this.index)) {
      if (st === 0) this.pages.delete(p);
      else jobs.push(this.store.get('pg:' + p).then((v) => { if (v !== null) this.pages.set(p, v); }));
    }
    await Promise.all(jobs);
    for (const [p, s] of this.pages) this.orig.set(p, s);
    return this;
  }
  read(p) { return this.pages.has(p) ? this.pages.get(p) : null; }
  write(p, s) { this.pages.set(p, s); }
  del(p) { this.pages.delete(p); }
  list() { return [...this.pages.keys()].filter((p) => p.endsWith('.html')).sort(); }
  async commit() {
    const jobs = []; const index = { ...this.index }; let changed = 0;
    for (const [p, s] of this.pages) {
      if (this.orig.get(p) !== s) { jobs.push(this.store.set('pg:' + p, s)); index[p] = 1; changed++; }
    }
    for (const p of this.orig.keys()) {
      if (!this.pages.has(p)) {
        changed++;
        if (Object.prototype.hasOwnProperty.call(seed.pages, p)) index[p] = 0; else delete index[p];
        jobs.push(this.store.delete('pg:' + p));
      }
    }
    await Promise.all(jobs);
    if (changed) await this.store.set('pgindex', JSON.stringify(index));
    return changed;
  }
}

export async function snapshot(store) {
  // keep one restore point per 30 minutes and the last 10 of them
  const last = await store.get('bk-last', { type: 'json' });
  if (last && Date.now() - last.t < 30 * 60 * 1000) return false;
  const idx = await getIndex(store); const pages = {};
  for (const [p, st] of Object.entries(idx)) if (st === 1) pages[p] = await store.get('pg:' + p);
  const c = {}; for (const n of COLLECTIONS) c[n] = await getColl(store, n);
  const snap = { t: Date.now(), index: idx, pages, c, offer: await getOffer(store) };
  const key = 'bk:' + new Date().toISOString().replace(/[:.]/g, '-');
  await store.set(key, JSON.stringify(snap)); await store.set('bk-last', JSON.stringify({ t: snap.t }));
  const all = (await store.list({ prefix: 'bk:' })).blobs.map((b) => b.key).sort();
  while (all.length > 10) await store.delete(all.shift());
  return true;
}
export { seed };
