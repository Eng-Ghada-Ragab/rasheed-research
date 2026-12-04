import * as T from './harness.mjs';
const { call, login, csrf, F, ok, report, seed, md5 } = T;
await login();
const t = await csrf();
const before = await (await call('/blog/')).text();
const beforeHome = await (await call('/')).text();
console.log('blog has override:', before.includes('بطاقات صفحة المقالات'), 'len', before.length);
const cover = '/uploads/cms/' + 'a'.repeat(20) + '.jpg';
let r = await call('/admin/?a=save&c=articles', { method: 'POST', form: F({ t, id: '', base: 'research-gap', title: 'REPRO TEST', summary: 's', date: '2026-12-04', cat: 'c', body: 'x', gi: 'g', img_path: cover, sg_paths: '' }) });
console.log('add', r.status);
const afterAdd = await (await call('/blog/')).text();
console.log('after add override:', afterAdd.includes('بطاقات صفحة المقالات'), 'len', afterAdd.length);
r = await call('/admin/?a=del&c=articles', { method: 'POST', form: F({ t, id: 'repro-test' }) });
console.log('del', r.status);
const afterDel = await (await call('/blog/')).text();
const afterHome = await (await call('/')).text();
console.log('after del override:', afterDel.includes('بطاقات صفحة المقالات'), 'len', afterDel.length);
console.log('blog identical to before:', afterDel === before, 'md5 before', md5(before), 'after', md5(afterDel));
console.log('home identical to before:', afterHome === beforeHome, 'md5', md5(beforeHome), md5(afterHome));
if (afterDel !== before) {
  let i = 0; while (i < before.length && i < afterDel.length && before[i] === afterDel[i]) i++;
  console.log('blog first diff at', i);
  console.log('before:', JSON.stringify(before.slice(Math.max(0, i - 80), i + 200)));
  console.log('after :', JSON.stringify(afterDel.slice(Math.max(0, i - 80), i + 200)));
}
if (afterHome !== beforeHome) {
  let i = 0; while (i < beforeHome.length && i < afterHome.length && beforeHome[i] === afterHome[i]) i++;
  console.log('home first diff at', i);
  console.log('before:', JSON.stringify(beforeHome.slice(Math.max(0, i - 80), i + 200)));
  console.log('after :', JSON.stringify(afterHome.slice(Math.max(0, i - 80), i + 200)));
}
report();
