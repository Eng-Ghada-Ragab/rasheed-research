import * as T from './harness.mjs'; const { call, ok } = T;
await T.login(); const t = await T.csrf();
const big = new Uint8Array(8 * 1024 * 1024 + 123); big.set(Buffer.from('%PDF-1.4\n')); for (let i = 9; i < big.length; i++) big[i] = i % 251;
const p = await T.upload(t, 'doc', big); const r = await call(p); const b = new Uint8Array(await r.res.arrayBuffer());
ok(r.status === 200 && b.length === big.length && T.md5(Buffer.from(b)) === T.md5(Buffer.from(big)), '8MB PDF via 3 chunks round trip identical');
await call('/admin/?a=home');
const bad = new Uint8Array(1000); bad.set(Buffer.from('MZ')); let e = null; try { await T.upload(t, 'doc', bad); } catch (x) { e = x.message; } ok(e && e.includes('PDF'), 'non-pdf rejected');
T.report();
