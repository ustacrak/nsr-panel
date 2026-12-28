import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/motor.js';
import '../src/tckimlik.js';
import '../src/katilim.js';
import '../src/esit.js';
import '../src/kagit.js';
import '../src/sablon.js';
const T = globalThis.TcKimlik, KT = globalThis.Katilim;
// Uydurma ama kuralı tutan numara
const tc = (dokuz) => { const d = [...String(dokuz)].map(Number), t = d.filter((_, i) => i % 2 === 0).reduce((a, b) => a + b), c = d.filter((_, i) => i % 2).reduce((a, b) => a + b), on = (((t * 7 - c) % 10) + 10) % 10; return dokuz + '' + on + ((t + c + on) % 10); };
const A = tc(123456789), B = tc(987654321);
test('T.C. ile telefon ayrılır, yanlış kodlanan T.C. sayılmaz', () => {
  assert.deepEqual(T.ayir('10000000146'), { tc: '10000000146' }); assert.deepEqual(T.ayir(A), { tc: A });
  assert.deepEqual(T.ayir('05321234567'), { tel: '05321234567' }); assert.deepEqual(T.ayir('5321234567'), { tel: '05321234567' });
  for (const x of ['12345678901', '1000000014', '100?0000146', '100 0000146', '00000000000']) assert.ok(T.ayir(x).bozuk, x); assert.deepEqual(T.ayir('  '), {});
});
test('bir kez okunan T.C. saklanır; çelişen ve başkasınınki üstüne yazmaz, hoca yazarsa değişir', () => {
  const v = globalThis.Motor.bosVeri(); assert.equal(T.ogren(v, '45', A), 'yeni'); assert.equal(T.ogren(v, '45', A), 'ayni'); assert.equal(T.ogren(v, '45', B), 'farkli'); assert.equal(T.ogren(v, '46', A), 'farkli');
  assert.equal(T.ogren(v, '45', '05321234567'), 'yeni'); assert.equal(T.ogren(v, '46', '05321234567'), 'yeni'); assert.equal(T.ogren(v, '47', '123'), '');
  assert.equal(T.sahibi(v, A), '45'); assert.equal(T.sahibi(v, '05321234567'), '', 'kardeşlerin ortak telefonu kimseyi göstermez');
  assert.equal(T.ogren(v, '45', B, true), 'yeni'); assert.equal(T.tcsi(v, '45', ''), B);
  assert.deepEqual(globalThis.Motor.veriDogrula(JSON.parse(JSON.stringify(v))).veri.kimlikler, v.kimlikler);
});
test('Okulizyon dosyası: kodlamayan ya da telefon yazan öğrencinin T.C.si saklanandan gelir, telefon T.C. diye yazılmaz', () => {
  const v = globalThis.Motor.bosVeri(); T.ogren(v, '1', A); const d = KT.VARSAYILAN(); Object.assign(d.alanlar.find((x) => x.a === 'tc'), { b: 60, u: 11 });
  const f = { bolumler: [{ ad: 'X', soru: 2 }] }, k = (no, t) => ({ no, ad: 'A', sube: '9/A', optik: { k: 'A', c: ['AB'], b: { tc: t } } }), al = (x) => KT.txtYaz(d, f, [x], v).slice(59, 70);
  assert.equal(al(k('1', '')).trim(), A); assert.equal(al(k('1', '05321234567')).trim(), A); assert.equal(al(k('2', '05321234567')).trim(), ''); assert.equal(al(k('2', B)), B);
});
test('eşitleme: iki cihazın öğrendiği T.C.ler birleşir', () => {
  const E = globalThis.Esit, a = globalThis.Motor.bosVeri(), b = globalThis.Motor.bosVeri(); T.ogren(a, '1', A); T.ogren(b, '2', B);
  const ia = E.yeni(), ib = E.yeni(), ya = E.fark(ia, a, 'aa'); E.fark(ib, b, 'bb'); assert.ok(ya.includes('t|1'));
  E.uygula(ib, b, E.al(ia, a, ['t|1'])); assert.deepEqual(b.kimlikler, { 1: { tc: A }, 2: { tc: B } });
});
test('saklanan T.C. kâğıdın sahibini bulur; isim başkasınınsa bulmaz', async () => {
  const v = globalThis.Motor.bosVeri(); T.ogren(v, '45', A); globalThis.NSR = { veri: () => v }; await import('../src/tanit.js'); const F = globalThis.Tanit.ogrenciBul;
  const l = [{ no: '45', ad: 'ELİF NUR DEMİR', sube: '9/A' }, { no: '46', ad: 'CAN KOÇ', sube: '9/B' }], kr = { no: '', noIz: '', noGor: true, noKesin: false, ad: '', tc: A, sinif: '', sube: '' };
  assert.equal(F(l, kr).og.no, '45'); assert.equal(F(l, { ...kr, ad: 'ELİF DEMİR' }).og.no, '45'); assert.equal(F(l, { ...kr, ad: 'BURAK TOPRAK' }).og, null);
  assert.equal(F(l, { ...kr, no: '46', noIz: '46', noKesin: true, ad: 'CAN KOÇ' }).og.no, '46');
});
