// Eşitleme çekirdeği: node --test test/esit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/motor.js';
import '../src/esit.js';
const E = globalThis.Esit, M = globalThis.Motor, kop = (x) => JSON.parse(JSON.stringify(x));
const og = (no, ad) => ({ no: String(no), ad: ad || 'Öğrenci ' + no, sube: '9/A', sabit: null });
const salon = (id) => ({ id, ad: id, satir: 1, sutun: 2, hucreler: [2, 2], masa: 'sol', kapi: 'sag-on', yon: 'satir', baslangic: 'sol', sube: '' });
const oturum = (id) => ({ id, tarih: '2026-12-24', saat: '10:15', salonIds: ['s1'], ayar: { siraBasi: 0 }, yerlesim: null, sinavlar: [{ id: 'sv', ad: 'TYT', subeler: ['9/A'], cikarilan: [] }] });
const optik = (c, z) => ({ sinavId: 'sv', k: 'A', c: [c], s: 0, z: z || 'z' });
function okul() { const v = M.bosVeri(); v.okul = 'Uydurma Lisesi'; v.ogrenciler = [1, 2, 3, 4].map((n) => og(n)); v.salonlar = [salon('s1'), salon('s2')]; v.oturumlar = [oturum('o1')]; return M.veriDogrula(v).veri; }
let sayac = 0;
class Cihaz {
  constructor(veri, sira) { this.id = 'c' + (++sayac).toString().padStart(3, '0'); this.veri = veri; this.iz = E.basla(veri, this.id, sira); }
  bak() { return E.fark(this.iz, this.veri, this.id); }
}
// Ağdaki gibi: önce kendi değişikliklerini damgala, sonra karşılaştır, parçalar JSON olarak geçer
function esitle(a, b) {
  a.bak(); b.bak();
  const k = E.karsilastir(a.iz, E.damgalar(b.iz)), v = kop(E.al(a.iz, a.veri, k.ver)), i = kop(E.al(b.iz, b.veri, k.iste));
  E.uygula(b.iz, b.veri, v); E.uygula(a.iz, a.veri, i);
  a.bak(); b.bak();
}
const tam = (a, b) => { for (let i = 0; i < 3 && E.topluOzet(a.iz) !== E.topluOzet(b.iz); i++) esitle(a, b); };
const ayni = (a, b) => { const p = E.duz(a.veri), q = E.duz(b.veri); assert.deepEqual([...p.keys()].sort(), [...q.keys()].sort()); for (const [y, v] of p) assert.equal(E.ozet(v), E.ozet(q.get(y)), y); assert.ok(M.veriDogrula(a.veri).tamam && M.veriDogrula(b.veri).tamam); };

test('boş telefon merkez, dolu bilgisayar katılır: her şey telefona geçer', () => {
  const t = new Cihaz(M.bosVeri(), 2), p = new Cihaz(okul(), 1), tur = p.veri.turler[0].id;
  esitle(t, p); ayni(t, p);
  assert.equal(t.veri.okul, 'Uydurma Lisesi'); assert.equal(t.veri.turler[0].id, tur); assert.equal(t.veri.turler.length, 4); assert.equal(E.topluOzet(t.iz), E.topluOzet(p.iz));
});
test('dolu merkeze boş bilgisayar katılır: boş olanın ayarları doluyu ezmez', () => {
  const t = new Cihaz(okul(), 2), p = new Cihaz(M.bosVeri(), 1); esitle(p, t); ayni(t, p); assert.equal(p.veri.okul, 'Uydurma Lisesi');
});
test('ikisi de çevrimdışıyken ayrı öğrencilerin optiğini okur: hepsi iki tarafta da olur', () => {
  const a = new Cihaz(okul(), 2), b = new Cihaz(M.bosVeri(), 1); esitle(a, b);
  a.veri.oturumlar[0].optik = { 1: optik('ABC'), 2: optik('BBB') }; b.veri.oturumlar[0].optik = { 3: optik('CCC') }; b.veri.oturumlar[0].yoklama = { salon: { s1: { yok: 1 } }, kisi: { 4: { d: 'yok', el: true } } };
  a.veri.oturumlar[0].tarih = '2026-12-25';
  esitle(a, b); ayni(a, b);
  assert.deepEqual(Object.keys(a.veri.oturumlar[0].optik), ['1', '2', '3']); assert.equal(a.veri.oturumlar[0].yoklama.kisi[4].d, 'yok'); assert.equal(b.veri.oturumlar[0].tarih, '2026-12-25');
});
test('aynı optik iki yerde değişirse sonraki kazanır, iki cihaz da aynı sonucu görür', async () => {
  const a = new Cihaz(okul(), 2), b = new Cihaz(M.bosVeri(), 1); a.veri.oturumlar[0].optik = { 1: optik('AAA') }; esitle(a, b);
  a.veri.oturumlar[0].optik[1] = optik('BAA'); a.bak(); await new Promise((c) => setTimeout(c, 5)); b.veri.oturumlar[0].optik[1] = Object.assign(optik('CAA'), { elle: true }); b.bak();
  esitle(a, b); ayni(a, b); assert.equal(a.veri.oturumlar[0].optik[1].c[0], 'CAA');
});
test('silinen silinmiş kalır, silip yeniden eklenen geri gelir', () => {
  const a = new Cihaz(okul(), 2), b = new Cihaz(M.bosVeri(), 1); a.veri.oturumlar[0].optik = { 1: optik('AAA') }; esitle(a, b);
  delete b.veri.oturumlar[0].optik[1]; b.veri.ogrenciler.splice(1, 1); b.veri.salonlar.pop(); esitle(a, b); ayni(a, b);
  assert.equal(a.veri.oturumlar[0].optik[1], undefined); assert.deepEqual(a.veri.ogrenciler.map((x) => x.no), ['1', '3', '4']); assert.equal(a.veri.salonlar.length, 1);
  a.veri.oturumlar[0].optik[1] = optik('DDD'); esitle(a, b); assert.equal(b.veri.oturumlar[0].optik[1].c[0], 'DDD');
});
test('silinen sınav öbür cihazda da silinir; sonradan değiştirilmişse optikleriyle kalır', async () => {
  const a = new Cihaz(okul(), 2), b = new Cihaz(M.bosVeri(), 1); a.veri.oturumlar[0].optik = { 1: optik('AAA') }; a.veri.oturumlar.push(oturum('o2')); esitle(a, b);
  a.veri.oturumlar.splice(1, 1); esitle(a, b); assert.deepEqual(b.veri.oturumlar.map((o) => o.id), ['o1']);
  a.veri.oturumlar.length = 0; a.bak(); await new Promise((c) => setTimeout(c, 5)); b.veri.oturumlar[0].saat = '11:00'; b.bak(); tam(a, b); ayni(a, b);
  assert.equal(a.veri.oturumlar[0].optik[1].c[0], 'AAA');
});
test('saati bozuk cihazın değişikliği de, ondan sonraki değişiklikler de doğru sıralanır', () => {
  const a = new Cihaz(okul(), 2), b = new Cihaz(M.bosVeri(), 1); esitle(a, b); const simdi = Date.now;
  try { Date.now = () => simdi() + 9e11; a.veri.okul = 'İleri saat'; a.bak(); } finally { Date.now = simdi; }
  esitle(a, b); b.veri.okul = 'Sonraki'; esitle(a, b); assert.equal(a.veri.okul, 'Sonraki');
});
test('yerleşim imzası bozulmaz: öğrenci ve salon sırası da taşınır', () => {
  const v = okul(); for (let i = 10; i < 40; i++) v.ogrenciler.splice(i % 3, 0, og(i)); v.salonlar = ['s3', 's1', 's2'].map((x) => M.yeniSalon({ ad: x, satir: 6, sutun: 3, kisi: 2, sube: '' })); v.oturumlar[0].salonIds = v.salonlar.map((s) => s.id);
  v.oturumlar[0].yerlesim = M.yerlestir(v, v.oturumlar[0], 5); assert.equal(M.bayatMi(v, v.oturumlar[0]), false);
  const a = new Cihaz(v, 2), b = new Cihaz(M.bosVeri(), 1); esitle(a, b); assert.equal(M.bayatMi(b.veri, b.veri.oturumlar[0]), false); ayni(a, b);
  b.veri.salonlar.reverse(); b.veri.ogrenciler.push(og(99)); esitle(a, b); assert.deepEqual(a.veri.salonlar.map((s) => s.ad), b.veri.salonlar.map((s) => s.ad)); assert.equal(a.veri.ogrenciler.at(-1).no, '99');
});
test('ekrandaki nesneler yerinde güncellenir', () => {
  const a = new Cihaz(okul(), 2), b = new Cihaz(M.bosVeri(), 1); a.veri.oturumlar[0].optik = { 1: optik('AAA') }; a.veri.oturumlar[0].sinavlar[0].form = { sik: 5, bolumler: [] }; esitle(a, b);
  const o = b.veri.oturumlar[0], s = o.sinavlar[0], g = b.veri.ogrenciler[0]; a.veri.oturumlar[0].sinavlar[0].ad = 'AYT'; a.veri.ogrenciler[0].sabit = { tip: 'on' }; esitle(a, b);
  assert.equal(o, b.veri.oturumlar[0]); assert.equal(s.ad, 'AYT'); assert.equal(s.form.sik, 5); assert.equal(o.optik[1].c[0], 'AAA'); assert.equal(g.sabit.tip, 'on');
});
test('cihaza özgü alanlar gitmez; yeniden yüklenen kayıt değişmiş sayılmaz', () => {
  const a = new Cihaz(okul(), 2), b = new Cihaz(M.bosVeri(), 1); a.veri.listeDosya = { ad: 'x.xlsx' }; a.veri.okunanTaramalar = ['q']; delete a.veri.ogrenciler[0].sabit; esitle(a, b);
  assert.equal(b.veri.listeDosya, undefined); assert.equal(b.veri.okunanTaramalar, undefined);
  a.veri = M.veriDogrula(kop(a.veri)).veri; assert.deepEqual(a.bak(), []);
});
test('geri al yalnız o işlemi geri alır, arada gelen optik kalır', () => {
  const v = okul(), once = kop(v); v.salonlar.shift(); v.oturumlar[0].salonIds = []; const sonra = kop(v); v.oturumlar[0].optik = { 3: optik('CCC') };
  E.geri(v, once, sonra); assert.deepEqual(v.salonlar.map((s) => s.id), ['s1', 's2']); assert.deepEqual(v.oturumlar[0].salonIds, ['s1']); assert.equal(v.oturumlar[0].optik[3].c[0], 'CCC');
  const o2 = kop(v), v2 = kop(v); v2.oturumlar.length = 0; const s2 = kop(v2); E.geri(v2, o2, s2); assert.equal(E.ozet(v2), E.ozet(o2));
});
test('üç cihaz merkez üzerinden rastgele çalışır, sonunda aynı kayıtta buluşur', () => {
  let t = 7; const r = (n) => (t = (t * 48271) % 2147483647) % n, m = new Cihaz(okul(), 2), l = [new Cihaz(M.bosVeri(), 1), new Cihaz(M.bosVeri(), 1)]; l.forEach((x) => esitle(m, x));
  for (let i = 0; i < 400; i++) {
    const c = [m, ...l][r(3)], v = c.veri, o = v.oturumlar[r(v.oturumlar.length || 1)];
    [() => v.ogrenciler.push(og(100 + i)), () => v.ogrenciler.length > 2 && v.ogrenciler.splice(r(v.ogrenciler.length), 1), () => o && ((o.optik = o.optik || {})[r(9)] = optik('ABCDE'[r(5)])), () => o && o.optik && delete o.optik[r(9)], () => v.oturumlar.push(oturum('n' + i)), () => v.oturumlar.length > 1 && v.oturumlar.splice(r(v.oturumlar.length), 1), () => { v.okul = 'Okul ' + i; }, () => v.salonlar.reverse(), () => o && (o.saat = '1' + r(9) + ':00'), () => esitle(m, l[r(2)])][r(10)]();
    if (r(3)) c.bak();
  }
  for (let i = 0; i < 6; i++) l.forEach((x) => esitle(m, x));
  l.forEach((x) => { ayni(m, x); assert.deepEqual(m.veri.ogrenciler.map((g) => g.no), x.veri.ogrenciler.map((g) => g.no)); });
});
test('bozuk parça kayda girmez', () => { const a = new Cihaz(okul(), 2), n = a.veri.salonlar.length, w = console.warn; console.warn = () => {}; assert.equal(E.uygula(a.iz, a.veri, [['l|x', 'zzzzzzzzzq', { id: 'x' }], ['q|1', 'zzzzzzzzzq', 1], ['o|yok|op|1', 'zzzzzzzzzq', optik('A')]]).length, 0); console.warn = w; assert.equal(a.veri.salonlar.length, n); });
test('bağlanma kodu adresi taşır, karışan harfleri kabul eder', () => {
  const g = new Uint8Array([1, 200, 33, 47, 5, 99, 250, 7]);
  for (const ip of ['192.168.1.42', '10.34.0.7', '172.20.10.5', '169.254.3.9', '192.168.43.1']) { const k = E.kodYaz(ip, g), c = E.kodCoz(E.kodGoster(k).toLowerCase().replace(/1/g, 'ı').replace(/0/g, 'o')); assert.deepEqual(c, { kod: k, ip }); }
  assert.equal(E.kodYaz('192.168.1.42', g).length, 12); assert.equal(E.kodCoz('ABC'), null); assert.equal(E.kodCoz(''), null);
});
test('ikili paket sayı dizilerini aynen taşır', () => { const x = { a: 1, g: { net: [new Float32Array([1.5, NaN]), new Float32Array(3)], j: new Uint8Array([9, 8]) }, s: 'ğüş' }; assert.deepEqual(E.ac(E.paketle(x)), x); });
test('büyük okul: 1200 öğrenci, 20 sınav, 8000 optik makul sürede', () => {
  const v = okul(); v.ogrenciler = Array.from({ length: 1200 }, (_, i) => og(i + 1)); v.oturumlar = Array.from({ length: 20 }, (_, i) => { const o = oturum('b' + i); o.optik = {}; for (let n = 1; n <= 400; n++) o.optik[n] = { sinavId: 'sv', k: 'A', c: ['ABCDE'.repeat(8), 'ABCDE'.repeat(4), 'ABCDE'.repeat(8), 'ABCDE'.repeat(4)], s: 0, q: [], z: 'z', b: { tc: '10000000146', sinif: '12' } }; return o; });
  const a = new Cihaz(v, 2), b = new Cihaz(M.bosVeri(), 1), t0 = performance.now(); a.bak(); const t1 = performance.now(); esitle(a, b); const t2 = performance.now(); ayni(a, b);
  console.log('tarama ' + Math.round(t1 - t0) + ' ms, tam eşitleme ' + Math.round(t2 - t1) + ' ms, iz ' + Math.round(JSON.stringify(a.iz).length / 1024) + ' KB, veri ' + Math.round(JSON.stringify(a.veri).length / 1024) + ' KB'); assert.ok(t1 - t0 < 400);
});
