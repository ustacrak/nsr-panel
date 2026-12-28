// Yayınevi formunun karekodu: kalıp, eşleme, işçide aday daraltma ve desene dönüş. Uydurma form: ProNET düzeni + çizilmiş karekod.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import '../src/motor.js';
import '../src/kagit.js';
import '../src/sablon.js';
import '../src/bolge.js';
import '../src/oturt.js';
import '../src/kilit.js';
import '../src/hazir.js';
import '../src/okuyucu.js';
import '../src/yayinqr.js';
import '../src/isci.js';
for (const a of ['jsqr.min.js', 'qrcode.min.js']) vm.runInThisContext(readFileSync(new URL('../src/kitaplik/' + a, import.meta.url), 'utf8'));
const S = globalThis.Sablon, Y = globalThis.YayinQr, K = globalThis.Kagit, L = globalThis.Kilit, { sablon: PS, ref: PR } = globalThis.Hazir.liste()[0];
const bol = (t, ad) => PS.alanlar.find((a) => a.tur === t && (!ad || a.ad === ad));

test('kalıp: seri, öğrenci no ve sorgu değerleri maskelenir; sabit kısım kalır', () => {
  assert.equal(Y.kalip('https://yayin.example/o/tyt-a/20481'), 'https://yayin.example/o/tyt-a/*');
  assert.equal(Y.kalip('https://yayin.example/o/tyt-a?no=20481&ad=ali#x1'), 'https://yayin.example/o/tyt-a?no=*&ad=*#*');
  assert.equal(Y.kalip('YAYIN-TYT-2026-000123'), 'YAYIN-TYT-*-*');
  assert.equal(Y.kalip('https://yayin.example/q/3f9a1c7b2d4e'), 'https://yayin.example/q/*');
  assert.equal(Y.kalip('Ali Veli 9A 1234'), null, 'boşluklu serbest yazı kalıplanmaz');
  assert.equal(Y.kalip(K.kodYaz('Y', 'oturum', 'salon', 'abc123')), null, 'panelin kendi karekodu girmez');
  assert.equal(Y.kayit({ metin: '12345678', yer: null }), null, 'yalnız seri: ayırt edici sabit kısım yok');
  assert.equal(Y.kayit({ metin: 'https://yayin.example/o/tyt-a/20481', yer: [1, 2, 3, 4] }).kalip, 'https://yayin.example/o/tyt-a/*');
  assert.ok(!JSON.stringify(Y.kayit({ metin: 'https://yayin.example/o/tyt-a/20481?ogr=ahmet', yer: null })).match(/20481|ahmet/));
});
test('eşleme: tam eşitlik > maskeli aynı > joker > ortak kök; aynı kalıp birden çok forma uyarsa hepsi aday', () => {
  const l = [{ id: 'a', qr: { kalip: 'https://yayin.example/o/tyt-a/*' } }, { id: 'b', qr: { kalip: 'https://yayin.example/o/tyt-b/*' } }, { id: 'c', qr: { kalip: 'https://yayin.example/o/*' } }, { id: 'sabit', qr: { kalip: 'KITAP-SABIT-KOD' } }, { id: 'yok' }];
  assert.deepEqual(Y.adaylar(l, 'https://yayin.example/o/tyt-a/90417'), ['a'], 'maskeli aynı');
  assert.deepEqual(Y.adaylar(l, 'https://yayin.example/o/tyt-b/7'), ['b'], 'kısa seri maskelenmez ama joker uyar');
  assert.deepEqual(Y.adaylar(l, 'KITAP-SABIT-KOD'), ['sabit'], 'harfi harfine');
  assert.deepEqual(Y.adaylar(l, 'https://yayin.example/o/ayt/55555'), ['c'], 'yalnız ortak kök');
  assert.deepEqual(Y.adaylar(l, 'https://baska.example/x'), []);
  assert.deepEqual(Y.adaylar([{ id: 'p', qr: { kalip: 'https://yayin.example/o/tyt?f=*' } }, { id: 'q', qr: { kalip: 'https://yayin.example/o/tyt?f=*&k=B' } }], 'https://yayin.example/o/tyt?f=12&k=A').sort(), ['p', 'q'], 'sorgu farklıysa ortak kök: ikisi de aday, desen ayırır');
  assert.deepEqual(Y.adaylar([{ id: 'p', qr: { kalip: 'https://yayin.example/o/*' } }, { id: 'q', qr: { kalip: 'https://yayin.example/o/*' } }], 'https://yayin.example/o/xyz').sort(), ['p', 'q'], 'aynı kalıp: ikisi de aday');
});

// ---- resim: doldurulmuş ProNET + karekod ----
function doldur(isaret, qrMetin) {
  const g = PR.g.slice();
  for (const [a, i, j] of isaret) { const [x, y] = S.merkez(a, i, j).map(Math.round); for (let q = -8; q <= 8; q++) for (let p = -8; p <= 8; p++) if (p * p + q * q <= 64) g[(y + q) * PR.w + x + p] = 60; }
  const im = { g, w: PR.w, h: PR.h };
  if (qrMetin) qrCiz(im, qrMetin, 30, 96);
  return im;
}
function qrCiz(im, metin, x0, y0, m = 5) { // x0, y0: karekodun sol üstü; çevresine 2 modül beyaz
  const q = globalThis.qrcode(0, 'M'); q.addData(metin); q.make(); const n = q.getModuleCount();
  for (let y = -2 * m; y < (n + 2) * m; y++) for (let x = -2 * m; x < (n + 2) * m; x++) { const i = Math.floor(y / m), j = Math.floor(x / m), koyu = i >= 0 && j >= 0 && i < n && j < n && q.isDark(i, j); im.g[(y0 + y) * im.w + x0 + x] = koyu ? 20 : 250; }
}
const kisi = (kayma) => ['Türkçe', 'Temel Matematik'].flatMap((d) => Array.from({ length: 40 }, (_, i) => [bol('cevap', d), i, (i * 3 + kayma) % 5]));
const foto = (im, k) => {
  const m = S.homografi([[k[0][0], k[0][1], 0, 0], [k[1][0], k[1][1], im.w, 0], [k[2][0], k[2][1], im.w, im.h], [k[3][0], k[3][1], 0, im.h]]), f = S.carpit(im, m, 1500, 2000);
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const [a, b] = S.H(m, x, y); if (a < 0 || b < 0 || a > im.w || b > im.h) f.g[y * f.w + x] = 80; }
  return f;
};
const KOSE = [[190, 120], [1330, 170], [1290, 1850], [120, 1800]];
// Çift yönlü çalışan işçi: gönder(mesaj) → son yanıt
function isci(formlar) {
  let son = null; const f = globalThis.IsciKur((x) => { son = x; });
  f({ tur: 'formlar', idler: formlar.map((x) => x.sablon.id) });
  for (const x of formlar) f({ tur: 'form', sablon: x.sablon, ref: x.ref });
  return { kare: (r, ek) => { son = null; f({ tur: 'kare', r, once: 'form', ...ek }); return son; } };
}
// A ve B: düzen birebir aynı (deseni ayıramaz), yalnız karekodun bağlantısı farklı
const mk = (id, metin, qr) => ({ sablon: { ...PS, id, hazir: false, ...(qr ? { qr } : {}) }, ref: doldur([], metin) });
const A0 = mk('A', 'https://yayin.example/o/tyt-a/10001', { kalip: 'https://yayin.example/o/tyt-a/*', yer: [30, 96, 180, 246] });
const B0 = mk('B', 'https://yayin.example/o/tyt-b/10001', { kalip: 'https://yayin.example/o/tyt-b/*', yer: [30, 96, 180, 246] });

test('düzeni aynı iki form: karekod doğru formu seçer; seri numarası her kâğıtta farklı olsa da', () => {
  const w = isci([A0, B0]), bos = { g: new Uint8Array(1500 * 2000).fill(120), w: 1500, h: 2000 };
  for (const [seri, id] of [['90417', 'A'], ['31337', 'B'], ['55512', 'B'], ['20202', 'A']]) {
    assert.equal(w.kare(bos).tip, 'hata', 'kâğıt arada kameradan çıktı');
    const y = w.kare(foto(doldur(kisi(1), 'https://yayin.example/o/tyt-' + id.toLowerCase() + '/' + seri), KOSE));
    assert.equal(y.tip, 'form', y.kod); assert.equal(y.id, id, seri);
    assert.deepEqual(L.karar(isciForm(id), y.g).cevaplar[0].slice(0, 5), 'BEADG'.replace(/./g, (c, i) => 'ABCDE'[(i * 3 + 1) % 5]));
  }
});
function isciForm(id) { return S.yukle({ ...PS, id }, PR); }
test('karşılaştırma: aynı iki form karekodsuz tanıtılmışsa ayırt edilemez (karekodun işe yaradığını gösterir)', () => {
  const w = isci([{ sablon: { ...A0.sablon, qr: undefined }, ref: A0.ref }, { sablon: { ...B0.sablon, qr: undefined }, ref: B0.ref }]), bos = { g: new Uint8Array(1500 * 2000).fill(120), w: 1500, h: 2000 }, sonuc = [];
  for (const [seri, id] of [['90417', 'A'], ['31337', 'B'], ['55512', 'B'], ['20202', 'A']]) { w.kare(bos); sonuc.push(w.kare(foto(doldur(kisi(1), 'https://yayin.example/o/tyt-' + id.toLowerCase() + '/' + seri), KOSE)).id === id); }
  assert.ok(sonuc.includes(false), 'karekodsuz: ' + sonuc);
});
test('karekodsuz eski form: davranış değişmez (kalıpsız formlar desenle tanınır)', () => {
  const eski = isci([{ sablon: { ...PS, id: 'E', hazir: false }, ref: PR }]);
  let y = eski.kare(foto(doldur(kisi(2), null), KOSE)); assert.equal(y.tip, 'form'); assert.equal(y.id, 'E');
  y = eski.kare(foto(doldur(kisi(2), 'https://yayin.example/o/tyt-a/1'), KOSE)); assert.equal(y.id, 'E', 'karekod var ama form kalıpsız');
  const karma = isci([A0, { sablon: { ...PS, id: 'E', hazir: false }, ref: doldur([], null) }]);
  y = karma.kare(foto(doldur(kisi(2), null), KOSE)); assert.equal(y.tip, 'form', 'karekodsuz kâğıt, karekodlu form kayıtlıyken de okunur'); assert.ok(['A', 'E'].includes(y.id));
});
test('karekod yanlış forma işaret ediyorsa desen düzeltir', () => {
  // X: başka düzen (10 satır × 5 şık, 900×700); karekodu A'nın kalıbını taşıyan ama ProNET basılı kâğıt; ve kalıbı X'e uyan sahte karekodlu ProNET kâğıdı
  const g = new Uint8Array(900 * 700).fill(250); for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) for (let y = -12; y <= 12; y++) for (let x = -12; x <= 12; x++) { const d = Math.hypot(x, y); if (d <= 12 && d >= 10) g[(150 + i * 36 + y) * 900 + 200 + j * 40 + x] = 170; }
  const Xim = { g, w: 900, h: 700 }, z = S.izgaraBul(Xim, 170, 125, 230, 370), X = { sablon: { id: 'X', ad: 'X', w: 900, h: 700, alanlar: [{ tur: 'cevap', ad: 'X', ...z }], qr: { kalip: 'https://yayin.example/o/tyt-x/*', yer: null } }, ref: Xim };
  const w = isci([A0, X]);
  const y = w.kare(foto(doldur(kisi(3), 'https://yayin.example/o/tyt-x/80808'), KOSE)); // karekod X diyor, kâğıt ProNET (A)
  assert.equal(y.tip, 'form', y.kod); assert.equal(y.id, 'A');
  const t = w.kare(foto(doldur(kisi(3), null), KOSE), { tek: true }); assert.equal(t.id, 'A', 'tek fotoğraf');
  const s = w.kare(foto(doldur(kisi(3), 'https://yayin.example/o/tyt-x/80808'), KOSE), { tek: true }); assert.equal(s.id, 'A', 'tek fotoğraf, yanlış karekod');
});
test('tek fotoğraf (dosya): karekod aynı düzenli formu ayırır', () => {
  const w = isci([A0, B0]);
  for (const id of ['B', 'A', 'B']) { const y = w.kare(foto(doldur(kisi(4), 'https://yayin.example/o/tyt-' + id.toLowerCase() + '/' + Math.floor(Math.random() * 90000 + 10000)), KOSE), { tek: true }); assert.equal(y.tip, 'form', y.kod); assert.equal(y.id, id); }
});
test('panelin kendi karekodu yayınevi eşlemesine girmez', () => {
  const im = { g: new Uint8Array(900 * 900).fill(250), w: 900, h: 900 }; qrCiz(im, K.kodYaz('Y', 'oturum1', 'salonA', 'abc123'), 100, 100, 6);
  assert.deepEqual(Y.bul(im, { boy: 900, tam: true }), { panel: true });
  const y = isci([A0]).kare(im); assert.equal(y.tip, 'hata');
});
test('tanıtma: fotoğraftaki karekodun kalıbı çıkar; öğrenciye özel parça ve düz metin kayda girmez', () => {
  let son = null; const f = globalThis.IsciKur((x) => { son = x; });
  f({ tur: 'incele', resim: foto(doldur(kisi(1), 'https://yayin.example/o/tyt-a/90417?ogr=ahmet'), KOSE) });
  assert.equal(son.tip, 'bolge', son.ileti); assert.ok(son.qr, 'karekod bulundu');
  assert.equal(son.qr.kalip, 'https://yayin.example/o/tyt-a/*?ogr=*'); assert.ok(!JSON.stringify(son.qr).match(/90417|ahmet/));
  assert.ok(son.qr.yer && son.qr.yer[2] > son.qr.yer[0] && son.qr.yer[0] < son.im.w / 4, 'yer: düzleştirilmiş formda sol üst');
  f({ tur: 'incele', resim: foto(doldur(kisi(1), null), KOSE) }); assert.equal(son.qr, null, 'karekodsuz form');
});
test('kısa form kodu (gerçek formda yalnız "129" yazar) tam eşitlikle tanınır', () => {
  const Y = globalThis.YayinQr; assert.deepEqual(Y.kayit({ metin: '129', yer: null }), { kalip: '129', yer: null });
  const l = [{ id: 'a', qr: { kalip: '129' } }, { id: 'b', qr: { kalip: '128' } }]; assert.deepEqual(Y.adaylar(l, '129'), ['a']); assert.deepEqual(Y.adaylar(l, '1290'), []); assert.deepEqual(Y.adaylar(l, '130'), []);
  assert.equal(Y.kayit({ metin: '10452', yer: null }), null, 'öğrenci numarası olabilecek uzun rakam alınmaz');
});
