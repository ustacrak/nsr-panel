import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/motor.js';
import '../src/sablon.js';
import '../src/oturt.js';
import '../src/kilit.js';
import '../src/hazir.js';
const S = globalThis.Sablon;
// 900x700 beyaz sayfa, 10 soru × 5 şık halka; dolu: [soru, şık]
function sayfa(dolu) {
  const w = 900, h = 700, g = new Uint8Array(w * h).fill(250);
  const daire = (cx, cy, r, ic, v) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y); if (d <= r && d >= ic) g[(cy + y) * w + cx + x] = v; } };
  for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) daire(200 + j * 40, 150 + i * 36, 12, 10, 170);
  for (const [i, j] of dolu) daire(200 + j * 40, 150 + i * 36, 11, 0, 60);
  return { g, w, h };
}
test('ızgara dolu formda da bulunur; formun kendisi doğru okunur', () => {
  const im = sayfa([[0, 0], [1, 4], [3, 2], [3, 3], [9, 1]]), z = S.izgaraBul(im, 170, 125, 230, 370);
  assert.deepEqual([z.satir, z.sutun], [10, 5]);
  assert.ok(Math.abs(z.x0 - 200) < 1.5 && Math.abs(z.y1 - (150 + 9 * 36)) < 1.5);
  const F = S.yukle({ alanlar: [{ tur: 'cevap', ad: 'X', ...z }] }, im), r = globalThis.Kilit.karar(F, globalThis.Kilit.kendisi(F));
  assert.deepEqual(r.cevaplar, ['AE *     B']);
  assert.deepEqual(S.form(F.sablon), { sik: 5, bolumler: [{ ad: 'X', soru: 10 }] });
});
test('aynı adlı iki sütun tek ders sayılır; boş yerde ızgara yok', () => {
  const im = sayfa([]), z = S.izgaraBul(im, 170, 125, 230, 370);
  assert.deepEqual(S.form({ alanlar: [{ tur: 'cevap', ad: 'T', ...z }, { tur: 'cevap', ad: 'T', ...z }] }).bolumler, [{ ad: 'T', soru: 20 }]);
  assert.equal(S.izgaraBul(im, 500, 500, 200, 150), null);
});

// Hazır ProNET formu: sentetik resmi işaretlenir, eğik ve kaymış "fotoğrafı" okunur; iki kare birleşir, başka kâğıt karışmaz
const L = globalThis.Kilit, { sablon, ref } = globalThis.Hazir.liste()[0], F = S.yukle(sablon, ref), bol = (t, ad) => sablon.alanlar.find((a) => a.tur === t && (!ad || a.ad === ad));
function doldur(isaret) {
  const g = ref.g.slice();
  for (const [a, i, j] of isaret) { const [x, y] = S.merkez(a, i, j).map(Math.round); for (let q = -8; q <= 8; q++) for (let p = -8; p <= 8; p++) if (p * p + q * q <= 64) g[(y + q) * ref.w + x + p] = 60; }
  return { g, w: ref.w, h: ref.h };
}
const foto = (im, k) => { // koyu masanın üstünde
  const m = S.homografi([[k[0][0], k[0][1], 0, 0], [k[1][0], k[1][1], im.w, 0], [k[2][0], k[2][1], im.w, im.h], [k[3][0], k[3][1], 0, im.h]]), f = S.carpit(im, m, 1500, 2000);
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const [a, b] = S.H(m, x, y); if (a < 0 || b < 0 || a > im.w || b > im.h) f.g[y * f.w + x] = 80; }
  return f;
};
const kisi = (no, kayma) => [...String(no).padStart(7)].flatMap((c, j) => (c === ' ' ? [] : [[bol('no'), +c, j]])).concat([...'10000000146'].map((c, j) => [bol('tc'), +c, j]), [[bol('sinif'), 3, 0], [bol('sube'), 6, 1], [bol('alan'), 0, 1], [bol('kitapcik'), 0, 2]], ['Türkçe', 'Temel Matematik'].flatMap((d) => Array.from({ length: 40 }, (_, i) => [bol('cevap', d), i, (i * 3 + kayma) % 5])));
test('hazır form: numara, T.C., sınıf, şube, alan, kitapçık ve cevaplar eğik fotoğraftan okunur', () => {
  const im = doldur(kisi(4152, 0)), A = L.kilitle(F, foto(im, [[190, 120], [1330, 170], [1290, 1850], [120, 1800]])), B = L.kilitle(F, foto(im, [[150, 200], [1300, 130], [1380, 1790], [180, 1860]]));
  assert.ok(!A.neden && !B.neden, A.neden || B.neden);
  const o = L.karar(F, L.birlestir([A, B]));
  assert.deepEqual([o.no, o.tc, o.sinif, o.sube, o.alan, o.kitapcik, o.oturum, o.supheli], ['4152', '10000000146', '12', 'Ö', 'SAY', 'C', '', 0]);
  assert.equal(o.cevaplar[0], Array.from({ length: 40 }, (_, i) => 'ABCDE'[(i * 3) % 5]).join('')); assert.equal(o.cevaplar[1].trim(), '');
  const C = L.kilitle(F, foto(doldur(kisi(286, 2)), [[190, 120], [1330, 170], [1290, 1850], [120, 1800]]));
  assert.ok(L.ayniMi(A, B) > 0.9 && L.ayniMi(A, C) < 0.4);
});
test('altı kareden taşan kâğıtta ya doğru okunur ya reddedilir; satır kaymaz', () => {
  const im = doldur(kisi(286, 1));
  for (const d of [60, 140, 230, 320]) { const g = L.kilitle(F, foto(im, [[150, 60 + d], [1350, 60 + d], [1350, 1760 + d], [150, 1760 + d]])); if (g.neden) continue; const o = L.karar(F, g), s = new Set(o.suph.map(String)); [...o.cevaplar[0]].forEach((c, i) => assert.ok(c === 'ABCDE'[(i * 3 + 1) % 5] || s.has('0,' + i), d + ' ' + i + c)); }
});
test('dosyada olmayan formda uydurma okuma yok', () => { const g = L.kilitle(F, sayfa([[1, 1]])); assert.ok(g.neden); });

// Elde, üst üste deste, ahşap masa, telefon yan, kâğıt kıvrık: kenar aranırsa yanlış kâğıdın kenarı bulunur
const ELDE = (im, alt, tohum) => {
  const W = 1280, H = 720, g = new Uint8Array(W * H); let t = tohum; const rast = () => (t = (t * 16807) % 2147483647) / 2147483647;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[y * W + x] = 95 + 30 * Math.sin(x / 7 + Math.sin(y / 60) * 2) + 25 * (Math.floor(x / 190) % 2);
  const koy = (k, dx, dy, aci, s, egri) => { const c = Math.cos(aci) * s, q = Math.sin(aci) * s; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = x - W / 2 - dx, Y = y - H / 2 - dy; let u = (c * X + q * Y) / (s * s) + k.w / 2, v = (-q * X + c * Y) / (s * s) + k.h / 2; u += egri * Math.sin(v / k.h * Math.PI) * 22; v += egri * Math.sin(u / k.w * Math.PI) * 14;
    const a = Math.floor(u), b = Math.floor(v); if (a < 0 || b < 0 || a >= k.w - 1 || b >= k.h - 1) continue; const p = u - a, r = v - b, i = b * k.w + a; g[y * W + x] = (k.g[i] * (1 - p) + k.g[i + 1] * p) * (1 - r) + (k.g[i + k.w] * (1 - p) + k.g[i + k.w + 1] * p) * r; } };
  koy(alt, 34, -14, -Math.PI / 2 + 0.05, 0.42, 0); koy(im, 6, 5, -Math.PI / 2 - 0.03, 0.42, 1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, el = Math.hypot((x - 1010) / 90, (y - 600) / 60) < 1 ? 120 : g[i]; g[i] = Math.max(0, Math.min(255, el * (0.72 + 0.25 * x / W) + (rast() - 0.5) * 14)); }
  return { g, w: W, h: H };
};
test('elde, yan duran, kıvrık kâğıt deste üstünden okunur; alttaki kâğıt karışmaz', () => {
  const r = ELDE(doldur(kisi(4152, 0)), doldur(kisi(286, 2)), 7), g = L.kilitle(F, r); assert.ok(!g.neden, g.neden);
  const o = L.karar(F, g), s = new Set(o.suph.map(String)); assert.deepEqual([o.no, o.tc, o.sinif, o.alan, o.kitapcik], ['4152', '10000000146', '12', 'SAY', 'C']);
  [...o.cevaplar[0]].forEach((c, i) => assert.ok(c === 'ABCDE'[(i * 3) % 5] || s.has('0,' + i), i + ' ' + c));
  const iz = L.kilitle(F, ELDE(doldur(kisi(286, 2)), doldur(kisi(4152, 0)), 9), { onceki: [g.yer], yalniz: true }); // sıradaki kâğıt aynı yerde: baştan aranmaz
  assert.ok(!iz.neden, iz.neden); assert.equal(L.karar(F, iz).no, '286'); assert.ok(L.ayniMi(g, iz) < 0.4);
});
test('silik işaretli numara sınıf ve şubeden seçilir, çelişkide uydurulmaz', async () => {
  globalThis.NSR = { veri: () => ({}) }; await import('../src/tanit.js'); const T = globalThis.Tanit, l = [{ no: '707', ad: 'Ali Veli', sube: '10/K' }, { no: '70', ad: 'Can Su', sube: '9/A' }], kr = { no: '70', noIz: '707', noGor: true, noKesin: false, ad: '', sinif: '10', sube: 'K' };
  assert.equal(T.ogrenciBul(l, kr).og.no, '707'); assert.equal(T.ogrenciBul(l, { ...kr, sinif: '9', sube: 'A' }).og.no, '70'); assert.equal(T.ogrenciBul(l, { ...kr, sinif: '12' }).og, null);
});
// Aynı sınavda doğru cevaplar ortaktır: benzer cevaplı iki kâğıt tek kâğıtta erimesin (gerçek bir taramada 69 kâğıt 3'e inmişti)
test('cevapları neredeyse aynı iki öğrenci karışmaz, aynı kâğıdın iki karesi birleşir', async () => {
  await import('../src/akis.js');
  const tcsiz = (no) => kisi(no, 0).filter(([a]) => a.tur !== 'tc'), K1 = [[190, 120], [1330, 170], [1290, 1850], [120, 1800]], K2 = [[150, 200], [1300, 130], [1380, 1790], [180, 1860]], oku = (no, k) => L.kilitle(F, foto(doldur(tcsiz(no)), k));
  const A = oku(4152, K1), A2 = oku(4152, K2), B = oku(286, K1), no = (g) => L.karar(F, g).no;
  assert.ok(L.ayniMi(A, B) >= 0.5, 'cevaplar gerçekten benzer olmalı'); assert.ok(L.ayniKagit(F, A, B, [no(A), no(B)]) < 0.5); assert.ok(L.ayniKagit(F, A, B) < 0.5); assert.ok(L.ayniKagit(F, A, A2, [no(A), no(A2)]) >= 0.5);
  const h = globalThis.Akis.kur({ adet: 0, formlar: () => [F], kimMi: () => true, yaz: () => {}, degisti: () => {} }); await h.hazirla();
  for (const g of [A, B, A2]) h.topla(null, { id: F.sablon.id, g }); assert.equal(h.kagitlar.length, 3, 'dosyadan gelen her sayfa ayrı kâğıttır');
});
test('numara tutuyor, isim kısmen uyuyorsa sorun sayılmaz; bambaşkaysa sorulur', async () => {
  globalThis.NSR = { veri: () => ({}) }; await import('../src/tanit.js'); const B = globalThis.Tanit.ogrenciBul;
  const l = [['811', 'KEMAL TUNA AKDOĞAN'], ['812', 'SELİM ATA GÖRGÜLÜ'], ['813', 'SELİM TAŞ'], ['814', 'PELİN ŞİMŞİR'], ['815', 'DERYA NUR ÖZBEK']].map(([no, ad]) => ({ no, ad, sube: '12/A' }));
  const oku = (no, ad, ek) => B(l, { no, noIz: no, noGor: true, noKesin: true, ad, sinif: '12', sube: 'A', ...ek });
  for (const [no, ad] of [['811', 'KEMAL AKDOĞAN'], ['811', 'KEMAL T AKDOĞAN'], ['811', 'AKDOĞAN KEMAL'], ['812', 'ATA GÖRGÜLÜ'], ['812', 'SELIM A GORGULU'], ['814', 'PELİN ŞİMŞİ'], ['815', 'NUR ÖZBEK'], ['815', ''], ['811', 'KEMA AKDOĞAN']]) { const r = oku(no, ad); assert.deepEqual([r.og && r.og.no, r.uyari], [no, ''], ad); }
  const f = oku('811', 'BURAK TOPRAK'); assert.equal(f.og, null); assert.match(f.uyari, /811.*KEMAL TUNA AKDOĞAN.*BURAK TOPRAK/);
  const k = oku('812', 'SELİM TAŞ'); assert.ok(!k.og || k.og.no === '813', 'başka öğrencinin adı yazıyorsa numaraya sessizce yazılmaz'); assert.notEqual(k.uyari, '');
  assert.equal(oku('811', 'BURAK TOPRAK', { noKesin: false }).og, null);
});
