import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/motor.js';
import '../src/kagit.js';
import '../src/tckimlik.js';
import '../src/katilim.js';
import '../src/pdf.js';
const { Kagit: K, Katilim: KT, Motor: M, Pdf } = globalThis;

function okul() {
  const v = M.bosVeri();
  v.salonlar = [M.yeniSalon({ ad: 'A', satir: 2, sutun: 2, kisi: 1 }), M.yeniSalon({ ad: 'B', satir: 2, sutun: 2, kisi: 1 })];
  for (let i = 1; i <= 8; i++) v.ogrenciler.push({ no: String(i), ad: 'Işıl ' + i, sube: i % 2 ? '9/A' : '9/B', sabit: null });
  const o = { id: 'o', tarih: '2027-01-01', saat: '10:00', salonIds: v.salonlar.map((s) => s.id), ayar: { siraBasi: 0, doldurma: 'esit' }, sinavlar: [{ id: 's', ad: 'X', sure: 40, subeler: ['9/A', '9/B'], cikarilan: [], kural: 'karma', listeSira: 'no' }], yerlesim: null };
  v.oturumlar.push(o); o.yerlesim = M.yerlestir(v, o, 1);
  return { v, o };
}
test('kâğıt düzeni: kutular koltuğun içinde, çakışma yok, sayfaya sığar', () => {
  for (const [satir, sutun, kisi] of [[1, 1, 1], [6, 5, 2], [8, 4, 2], [10, 6, 1], [7, 3, 3], [12, 8, 1]]) {
    const s = M.yeniSalon({ satir, sutun, kisi }), d = K.kroki(s, M.koltuklar(s, 0));
    assert.equal(d.yerler.length, satir * sutun * kisi);
    assert.ok(d.son <= K.KROKI.son + 0.01, 'taşma');
    for (const y of d.yerler) {
      assert.ok(y.x >= 17 && y.x + y.w <= 193.01);
      assert.ok(y.kutu.b >= 2.5 && y.kutu.x > y.x && y.kutu.x + y.kutu.b < y.x + y.w && y.kutu.y > y.y && y.kutu.y + y.kutu.b < y.y + y.h, `${satir}x${sutun}x${kisi}`);
    }
  }
});
test('hazır optik formlar bir sayfaya sığar, soru sayısı tam', () => {
  for (const [ad, n] of [['TYT', 125], ['AYT', 166], ['YDT', 80], ['LGS', 90]]) {
    const d = K.optik(K.FORMLAR[ad]);
    assert.equal(d.sorular.length, n);
    assert.ok(d.sorular.every((q) => q.y + d.r < K.OPTIK.son + 0.1), ad);
    assert.equal(new Set(d.sorular.map((q) => q.x.toFixed(1) + '|' + q.y.toFixed(1))).size, n);
  }
  assert.equal(K.optik({ sik: 5, bolumler: [{ ad: 'x', soru: 250 }] }), null);
});
test('QR yazısı gidip gelir, yabancı QR reddedilir', () => {
  assert.deepEqual(K.kodCoz(K.kodYaz('Y', 'a', 'b', 'c')), { tur: 'yoklama', oturum: 'a', salon: 'b', ozet: 'c' });
  assert.deepEqual(K.kodCoz(K.kodYaz('O', 'a', 'f', '-')), { tur: 'optik', oturum: 'a', form: 'f', no: '' });
  for (const x of ['', 'https://ornek.com', 'NSR1:Y:a', 'NSR2:Y:a:b:c', 'NSR1:Z:a:b:c']) assert.equal(K.kodCoz(x), null);
});
test('kim girdi: yoklama, optik, çelişki ve elle düzeltme', () => {
  const { v, o } = okul(), g = (n) => KT.liste(v, o).find((x) => x.no === n).durum;
  const A = o.yerlesim.atamalar.filter((a) => a.salonId === v.salonlar[0].id).map((a) => a.no), B = o.yerlesim.atamalar.filter((a) => a.salonId === v.salonlar[1].id).map((a) => a.no);
  assert.equal(g(A[0]), 'bekliyor');
  const op = { sinavId: 's', k: 'A', c: ['A'], s: 0 };
  o.optik = { [A[0]]: op };
  assert.equal(g(A[0]), 'girdi'); assert.equal(g(A[1]), 'girmedi'); assert.equal(g(B[0]), 'bekliyor', 'öbür salon okunmadı');
  o.yoklama = { salon: {}, kisi: { [A[0]]: { d: 'yok' }, [A[1]]: { d: 'var' }, [A[2]]: { d: 'yok' }, [B[0]]: { d: 'var' }, [B[1]]: { d: 'belirsiz' } } };
  assert.equal(g(A[0]), 'belirsiz', 'yok yazıyor ama optiği var'); assert.equal(g(A[1]), 'belirsiz', 'var ama optiği yok');
  assert.equal(g(A[2]), 'girmedi'); assert.equal(g(B[0]), 'girdi'); assert.equal(g(B[1]), 'belirsiz');
  KT.elleYaz(o, A[0], 'yok'); assert.equal(g(A[0]), 'girmedi');
  KT.elleYaz(o, A[0], null); assert.equal(g(A[0]), 'girdi', 'elle kayıt silinince yalnız optik kalır');
});
test('optik dosyası: sabit sütun, Türkçe karakter, geri okuma', () => {
  const f = { sik: 5, bolumler: [{ ad: 'T', soru: 3 }, { ad: 'M', soru: 2 }] }, d = Object.assign(KT.VARSAYILAN(), { harf: 'tr' });
  const t = KT.txtYaz(d, f, [{ no: '45', ad: 'Şule Işık', sube: '11/Ç', optik: { k: 'B', c: ['A E', '*D'] } }]);
  assert.equal(t, '45        ŞULE IŞIK                11ÇB A E*D\r\n');
  assert.deepEqual(KT.txtOku(d, f, t), [{ no: '45', k: 'B', c: ['A E', '*D'] }]);
  assert.deepEqual([...KT.win1254('ŞİĞşığÇç')], [0xDE, 0xDD, 0xD0, 0xFE, 0xFD, 0xF0, 0xC7, 0xE7]);
  assert.equal(KT.cakisan(d, f), ''); d.alanlar[1].u = 30; assert.match(KT.cakisan(d, f), /üst üste/);
  const y = KT.txtYaz(KT.VARSAYILAN(), f, [{ no: '45', ad: 'Şule Işık Çağrı Gökçe İpek Ünlü', sube: '11/A', optik: { k: 'B', c: ['A E', '*D'] } }]); // varsayılan: Türkçe harfsiz, sütun kaymaz
  assert.equal(y, '45        SULE ISIK CAGRI GOKCE IPE11AB A E*D\r\n'); assert.ok(KT.win1254(y).every((x) => x < 128));
});
test('PDF: yazılan JPEG sayfalar aynen geri çıkar, JPEG olmayan PDF boş döner', () => {
  const j = [1, 2, 3].map((n) => { const b = new Uint8Array(20000).fill(n); b.set([0xFF, 0xD8, 0xFF]); return b; });
  const c = Pdf.resimler(Pdf.yaz(j.map((jpeg) => ({ jpeg, w: 1240, h: 1754 }))));
  assert.equal(c.length, 3); c.forEach((x, i) => assert.deepEqual(x.subarray(0, 20000), j[i]));
  assert.deepEqual(Pdf.resimler(new TextEncoder().encode('%PDF-1.4 stream\nabc\nendstream')), []);
});
test('eski yerleşimin kâğıdı reddedilir; baskı kaydı en çok 5 tutulur', () => {
  const { v, o } = okul(), s = v.salonlar[0];
  assert.throws(() => KT.yoklamaIsle(v, { kod: { tur: 'yoklama', oturum: 'o', salon: s.id, ozet: 'yok' } }), /eski bir yerleşimden/);
  assert.throws(() => KT.yoklamaIsle(v, { kod: { tur: 'yoklama', oturum: 'zz', salon: s.id, ozet: 'yok' } }), /bu kayıtta yok/);
  for (let i = 0; i < 8; i++) KT.baskiKaydet(o, s, 0, [{ hucre: i % 4, koltuk: 0, no: String(i) }]);
  assert.equal(Object.keys(o.baski[s.id]).length, 5);
});
test('sütun düzeni: binen alanlar kendiliğinden kayar, sıra korunur, yeni alan boş yere girer', () => {
  const f = { bolumler: [{ ad: 'X', soru: 40 }, { ad: 'Y', soru: 40 }] }, bas = (d) => Object.fromEntries(d.alanlar.filter((x) => x.u).map((x) => [x.a, x.b]).concat([['cevap', d.cevap]]));
  const d = KT.VARSAYILAN(); d.alanlar.find((x) => x.a === 'ad').u = 30;
  assert.deepEqual(KT.duzenYerlestir(d, f, 'ad'), ['Sınıf-Sınıf', 'Sınıf-Şube', 'Kitapçık', 'Cevaplar']); assert.deepEqual(bas(d), { no: 1, ad: 11, sinif: 41, sube: 43, kitapcik: 44, cevap: 45 }); assert.equal(KT.cakisan(d, f), '');
  d.alanlar.find((x) => x.a === 'tc').u = 11; assert.deepEqual(KT.duzenYerlestir(d, f, 'tc', true), ['Cevaplar']); assert.equal(bas(d).tc, 45); assert.equal(d.cevap, 56);
  d.cevap = 100; d.alanlar.find((x) => x.a === 'grup').u = 3; assert.deepEqual(KT.duzenYerlestir(d, f, 'grup', true), []); assert.equal(bas(d).grup, 56);
  d.alanlar.find((x) => x.a === 'sube').b = 5; KT.duzenYerlestir(d, f, 'sube'); assert.equal(bas(d).sube, 5); assert.equal(KT.cakisan(d, f), '');
});
test('bakılacaklar: emin olunamayan soru ve okunamayan kitapçık da sayılır, kişi yine "girdi"dir', () => {
  const og = ['1', '2', '3', '4'].map((no) => ({ no, ad: 'O' + no, sube: '9/A' })), at = og.map((x, i) => ({ ...x, sinavId: 's', salonId: 'l', hucre: i, koltuk: 0, yerNo: i + 1 })), op = (k, s) => ({ sinavId: 's', k, c: ['AB'], s, q: [] });
  const o = { id: 'o', sinavlar: [{ id: 's' }], yerlesim: { salonlar: [{ id: 'l', ad: 'L' }], atamalar: at, acikta: [] }, optik: { 1: op('A', 0), 2: op('B', 2), 3: op('', 0) } }, l = KT.liste({ ogrenciler: og, oturumlar: [o] }, o);
  assert.deepEqual(l.slice(0, 3).map((x) => [x.durum, x.bak]), [['girdi', []], ['girdi', ['2 soruya bak']], ['girdi', ['Kitapçık türü okunmadı']]]); assert.equal(KT.ozet(l).bak, l.filter((x) => x.bak.length).length); assert.ok(l[2].kitapsiz);
  o.optik[1].k = ''; o.optik[2].k = ''; assert.ok(!KT.liste({ ogrenciler: og, oturumlar: [o] }, o)[2].kitapsiz, 'kimse işaretlemediyse sınavda kitapçık yoktur');
});
