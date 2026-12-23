import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/motor.js';

const M = globalThis.Motor;

// ---------- Test için rastgele okul üretimi ----------
function rng(tohum) {
  let a = tohum >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const SUBE_ADLARI = ['9/A', '9/B', '9/C', '9/D', '10/A', '10/B', '10/C', '11/A', '11/B', '12/A', '12/B'];

function salonUret(r, i) {
  const s = M.yeniSalon({ ad: 'Salon ' + (i + 1), satir: 3 + Math.floor(r() * 5), sutun: 3 + Math.floor(r() * 5), kisi: 2 });
  const tur = Math.floor(r() * 3); // 0: hepsi 2, 1: karışık, 2: 1-2-3
  for (let k = 0; k < s.hucreler.length; k++) {
    const c = k % s.sutun;
    if (tur === 1) s.hucreler[k] = 1 + Math.floor(r() * 2);
    if (tur === 2) s.hucreler[k] = 1 + Math.floor(r() * 3);
    if (c === 2 && s.sutun > 4) s.hucreler[k] = 0; // koridor
    if (r() < 0.04) s.hucreler[k] = 0;
  }
  s.yon = r() < 0.5 ? 'satir' : 'sutun';
  s.baslangic = r() < 0.5 ? 'sol' : 'sag';
  s.masa = ['sol', 'orta', 'sag'][Math.floor(r() * 3)];
  return s;
}

function okulUret(tohum) {
  const r = rng(tohum * 7919 + 13);
  const veri = M.bosVeri();
  const ns = 2 + Math.floor(r() * 4);
  for (let i = 0; i < ns; i++) veri.salonlar.push(salonUret(r, i));
  const siraBasi = [0, 0, 1, 2][Math.floor(r() * 4)];
  const doldurma = r() < 0.5 ? 'sirayla' : 'esit';
  const kapSalon = veri.salonlar.map((s) => M.kapasite(s, siraBasi));
  const toplamKap = kapSalon.reduce((a, b) => a + b, 0);

  const nSube = 3 + Math.floor(r() * 5);
  const subeAd = SUBE_ADLARI.slice().sort(() => r() - 0.5).slice(0, nSube);
  const sinavSayisi = 1 + Math.floor(r() * 3);
  const kurallar = ['karma', 'rastgele', 'liste', 'sinif'];
  const sinavlar = [];
  for (let i = 0; i < sinavSayisi; i++) {
    sinavlar.push({ id: 'sv' + i, turId: null, ad: 'Sınav ' + (i + 1), sure: 40, subeler: [], cikarilan: [],
      kural: kurallar[Math.floor(r() * 4)], listeSira: r() < 0.5 ? 'no' : 'ad' });
  }
  if (tohum % 3 === 0 && sinavSayisi >= 3) { // dört kural aynı oturumda
    sinavlar.forEach((s, i) => { s.kural = kurallar[i]; });
  }
  subeAd.forEach((ad, i) => sinavlar[i % sinavSayisi].subeler.push(ad));
  // sınıf kuralı: şubeye ayrı salon ver, öğrenci sayısını salona sığdır
  const sinifSalon = new Map();
  let bos = veri.salonlar.map((_, i) => i);
  for (const sv of sinavlar) {
    if (sv.kural !== 'sinif') continue;
    for (const ad of sv.subeler) {
      const adayi = bos.find((i) => kapSalon[i] >= 6);
      if (adayi == null) { sv.kural = 'karma'; break; }
      bos = bos.filter((i) => i !== adayi);
      veri.salonlar[adayi].sube = ad;
      sinifSalon.set(ad, adayi);
    }
  }
  // öğrenci sayıları: toplam yer sığar
  let kalanKap = toplamKap - 3 * ns; // sabit/kilit payı
  const hedefToplam = Math.max(subeAd.length * 2, Math.floor(kalanKap * (0.55 + r() * 0.4)));
  const ogr = [];
  let no = 100 + Math.floor(r() * 50);
  const ad1 = ['Ayşe', 'Mehmet', 'Şule', 'Çağan', 'İpek', 'Ömer', 'Ünal', 'Zeynep', 'Işıl', 'Ali'];
  const ad2 = ['Yılmaz', 'Çelik', 'Öztürk', 'İnce', 'Şahin', 'Ağaoğlu', 'Demir', 'Koç'];
  subeAd.forEach((ad, i) => {
    let n = Math.max(1, Math.floor(hedefToplam / subeAd.length * (0.7 + r() * 0.6)));
    const sv = sinavlar.find((s) => s.subeler.includes(ad));
    if (sv.kural === 'sinif') n = Math.min(n, kapSalon[sinifSalon.get(ad)] - 3);
    n = Math.max(1, n);
    for (let k = 0; k < n; k++) {
      no += 1 + Math.floor(r() * 3);
      ogr.push({ no: String(no), ad: ad1[Math.floor(r() * 10)] + ' ' + ad2[Math.floor(r() * 8)] + ' ' + no, sube: ad, sabit: null });
    }
  });
  // toplam yer yetmiyorsa kırp (sınıf şubelerini bozmadan)
  while (ogr.length > kalanKap) {
    const j = ogr.findIndex((o) => sinavlar.find((s) => s.subeler.includes(o.sube)).kural !== 'sinif');
    if (j < 0) break;
    ogr.splice(j, 1);
  }
  veri.ogrenciler = ogr;

  const oturum = { id: 'o' + tohum, tarih: '2026-12-20', saat: '10:15', ders: null,
    salonIds: veri.salonlar.map((s) => s.id),
    ayar: { siraBasi, doldurma, oncekindenKacin: r() < 0.3 }, sinavlar, yerlesim: null };
  if (r() < 0.4) oturum.salonIds.reverse();
  veri.oturumlar.push(oturum);

  // sabitler: sınıf salonlarına ve birbirine dokunmayacak şekilde
  const kul = new Set();
  const adaylar = ogr.slice().sort(() => r() - 0.5).slice(0, Math.min(ns * 2, Math.floor(ogr.length / 8)));
  adaylar.forEach((o, i) => {
    const tip = ['yer', 'salon', 'on'][i % 3];
    if (tip === 'yer') {
      const sl = veri.salonlar[Math.floor(r() * ns)];
      if (sl.sube) return;
      const ks = M.koltuklar(sl, siraBasi);
      const k = ks[Math.floor(r() * ks.length)];
      const a = sl.id + '|' + k.hucre + '|' + k.koltuk;
      if (kul.has(a)) return;
      kul.add(a);
      o.sabit = { tip: 'yer', salonId: sl.id, hucre: k.hucre, koltuk: k.koltuk };
    } else if (tip === 'salon') {
      const sl = veri.salonlar.find((s) => !s.sube);
      const sv = sinavlar.find((s) => s.subeler.includes(o.sube));
      if (sl && sv.kural !== 'sinif') o.sabit = { tip: 'salon', salonId: sl.id };
    } else {
      o.sabit = { tip: 'on' };
    }
  });
  return { veri, oturum };
}

// ---------- Ortak denetimler ----------
function kontrol(veri, oturum, y, etiket) {
  const salonlar = new Map(y.salonlar.map((s) => [s.id, s]));
  const kullanilabilir = new Map();
  for (const s of y.salonlar) kullanilabilir.set(s.id, new Map(M.koltuklar(s, y.siraBasi).map((k) => [k.hucre + '|' + k.koltuk, k])));
  const kat = M.katilanlar(veri, oturum);
  const gor = new Set(), dolu = new Set();
  for (const a of y.atamalar) {
    assert.ok(!gor.has(a.no), etiket + ': kişi iki yerde ' + a.no);
    gor.add(a.no);
    const anahtar = a.salonId + '|' + a.hucre + '|' + a.koltuk;
    assert.ok(!dolu.has(anahtar), etiket + ': aynı koltukta iki kişi');
    dolu.add(anahtar);
    const k = kullanilabilir.get(a.salonId) && kullanilabilir.get(a.salonId).get(a.hucre + '|' + a.koltuk);
    assert.ok(k, etiket + ': kullanılamayan koltuk');
    assert.equal(a.yerNo, k.yerNo, etiket + ': yerNo yanlış');
    assert.ok(oturum.salonIds.includes(a.salonId), etiket + ': oturumda olmayan salon');
  }
  for (const a of y.acikta) {
    assert.ok(!gor.has(a.no), etiket + ': hem atanmış hem açıkta');
    gor.add(a.no);
    assert.ok(a.neden && a.neden.length > 3, etiket + ': açıkta nedeni yok');
  }
  assert.equal(y.atamalar.length + y.acikta.length, kat.length, etiket + ': atanan + açıkta != katılan');
  assert.equal(gor.size, kat.length);
  return { salonlar, kat };
}

function sabitMi(o) { return !!(o && o.sabit && o.sabit.tip); }

function kuralKontrol(veri, oturum, y, etiket) {
  const sira = new Map(oturum.salonIds.map((id, i) => [id, i]));
  const ogrNo = new Map(veri.ogrenciler.map((o) => [o.no, o]));
  const sinav = new Map(oturum.sinavlar.map((s) => [s.id, s]));
  // sabitler
  for (const a of y.atamalar) {
    const o = ogrNo.get(a.no);
    if (!o.sabit) continue;
    if (o.sabit.tip === 'yer') {
      assert.equal(a.salonId, o.sabit.salonId, etiket + ': sabit yer salonu');
      assert.equal(a.hucre, o.sabit.hucre, etiket + ': sabit yer hücresi');
      assert.equal(a.koltuk, o.sabit.koltuk, etiket + ': sabit yer koltuğu');
    } else if (o.sabit.tip === 'salon') {
      assert.equal(a.salonId, o.sabit.salonId, etiket + ': sabit salon');
    }
  }
  // sınıf
  for (const a of y.atamalar) {
    const sv = sinav.get(a.sinavId);
    const o = ogrNo.get(a.no);
    if (sv.kural === 'sinif' && !sabitMi(o)) {
      const sl = y.salonlar.find((s) => s.id === a.salonId);
      assert.equal(sl.sube, a.sube, etiket + ': sınıf kuralı kendi salonunda değil');
    }
  }
  // liste: (salon sırası, yerNo) ilerler
  for (const sv of oturum.sinavlar) {
    if (sv.kural !== 'liste') continue;
    const l = y.atamalar.filter((a) => a.sinavId === sv.id && !sabitMi(ogrNo.get(a.no)));
    l.sort((a, b) => {
      if (sv.listeSira === 'ad') return a.ad.localeCompare(b.ad, 'tr', { numeric: true }) || Number(a.no) - Number(b.no);
      return Number(a.no) - Number(b.no);
    });
    for (let i = 1; i < l.length; i++) {
      const p = [sira.get(l[i - 1].salonId), l[i - 1].yerNo], q = [sira.get(l[i].salonId), l[i].yerNo];
      assert.ok(p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]), etiket + ': liste sırası yerNo ile uyumsuz');
    }
  }
}

function yetiyorMu(veri, oturum) {
  const sy = M.sayac(veri, oturum);
  return sy.acik === 0;
}

// ---------- Testler ----------
test('80 (TOHUM_SAYISI ile artırılabilir) farklı tohumla rastgele okul: temel değişmezler', () => {
  let yerlesen = 0, acikSayisi = 0, calisan = 0;
  for (let t = 1; t <= (Number(process.env.TOHUM_SAYISI) || 80); t++) {
    const { veri, oturum } = okulUret(t);
    const once = JSON.stringify(veri);
    const y = M.yerlestir(veri, oturum, t * 31 + 5);
    assert.equal(JSON.stringify(veri), once, 'tohum ' + t + ': girdi değişmiş');
    const etiket = 'tohum ' + t;
    kontrol(veri, oturum, y, etiket);
    kuralKontrol(veri, oturum, y, etiket);
    if (yetiyorMu(veri, oturum)) {
      assert.equal(y.acikta.length, 0, etiket + ': yer yetiyor ama açıkta var: ' + JSON.stringify(y.acikta.slice(0, 3)));
      calisan++;
    }
    // determinizm
    const y2 = M.yerlestir(veri, oturum, t * 31 + 5);
    assert.deepEqual(y2.atamalar, y.atamalar, etiket + ': aynı tohum farklı sonuç');
    assert.deepEqual(y2.acikta, y.acikta);
    assert.deepEqual(y2.uyarilar, y.uyarilar);
    assert.equal(y.imza, M.imza(veri, oturum));
    yerlesen += y.atamalar.length; acikSayisi += y.acikta.length;
  }
  assert.ok(calisan >= 0.85 * (Number(process.env.TOHUM_SAYISI) || 80), 'çoğu okulda yer yetmeliydi: ' + calisan);
  console.log('  yerleşen=' + yerlesen + ' açıkta=' + acikSayisi + ' yeterli-okul=' + calisan);
});

test('dört kural aynı oturumda ve sabitlerle (el yapımı)', () => {
  const veri = M.bosVeri();
  const a = M.yeniSalon({ ad: 'Sınıf 9A', satir: 5, sutun: 5, kisi: 2, sube: '9/A' });
  const b = M.yeniSalon({ ad: 'B', satir: 5, sutun: 5, kisi: 2 });
  const c = M.yeniSalon({ ad: 'C', satir: 5, sutun: 5, kisi: 2 });
  veri.salonlar.push(a, b, c);
  const subeler = ['9/A', '9/B', '9/C', '9/D', '9/E'];
  let n = 1;
  for (const s of subeler) for (let i = 0; i < 12; i++) veri.ogrenciler.push({ no: String(n++), ad: 'Öğr ' + n, sube: s, sabit: null });
  veri.ogrenciler[13].sabit = { tip: 'yer', salonId: c.id, hucre: 12, koltuk: 1 };
  veri.ogrenciler[14].sabit = { tip: 'salon', salonId: c.id };
  veri.ogrenciler[15].sabit = { tip: 'on' };
  const sv = (id, kural, subeler) => ({ id, turId: null, ad: id, sure: 40, subeler, cikarilan: [], kural, listeSira: 'no' });
  const oturum = { id: 'o', tarih: '2026-12-20', saat: '10:15', ders: null, salonIds: [a.id, b.id, c.id],
    ayar: { siraBasi: 0, doldurma: 'sirayla', oncekindenKacin: false },
    sinavlar: [sv('s1', 'sinif', ['9/A']), sv('s2', 'liste', ['9/B']), sv('s3', 'rastgele', ['9/C']), sv('s4', 'karma', ['9/D', '9/E'])], yerlesim: null };
  veri.oturumlar.push(oturum);
  const y = M.yerlestir(veri, oturum, 99);
  kontrol(veri, oturum, y, 'el yapımı');
  kuralKontrol(veri, oturum, y, 'el yapımı');
  assert.equal(y.acikta.length, 0);
  const ony = y.atamalar.find((x) => x.no === veri.ogrenciler[15].no);
  assert.equal(ony.hucre < 5, true, 'öndeki sıraya konmalı');
  // sorunlar karma öğrenci içerir
  const s = M.sorunlar(y, oturum);
  assert.equal(typeof s.ayniSira, 'number');
});

test('girdi yetersizse kimse sessizce kaybolmaz; sınıf kuralı salonsuz şube nedenli açıkta', () => {
  const veri = M.bosVeri();
  const a = M.yeniSalon({ ad: 'A', satir: 2, sutun: 2, kisi: 1 }); // 4 yer
  veri.salonlar.push(a);
  for (let i = 1; i <= 7; i++) veri.ogrenciler.push({ no: String(i), ad: 'K' + i, sube: i <= 5 ? '9/A' : '9/B', sabit: null });
  const sv = (id, kural, subeler) => ({ id, turId: null, ad: id, sure: 40, subeler, cikarilan: [], kural, listeSira: 'no' });
  const oturum = { id: 'o', tarih: '2026-12-20', saat: '10:15', ders: null, salonIds: [a.id],
    ayar: { siraBasi: 0, doldurma: 'sirayla', oncekindenKacin: false },
    sinavlar: [sv('s1', 'sinif', ['9/B']), sv('s2', 'karma', ['9/A'])], yerlesim: null };
  veri.oturumlar.push(oturum);
  const y = M.yerlestir(veri, oturum, 3);
  kontrol(veri, oturum, y, 'yetersiz');
  assert.equal(y.atamalar.length, 4);
  assert.equal(y.acikta.length, 3);
  assert.ok(y.acikta.filter((x) => x.sinavId === 's1').every((x) => /salon/.test(x.neden)));
  assert.ok(M.denetle(veri, oturum).some((d) => d.onem === 'hata'));
  const sy = M.sayac(veri, oturum);
  assert.equal(sy.acik, 3);
});

// ---------- Ayrım kalitesi ----------
function duzenKur(sutun, satir, kisi, salonSayisi, subeSayisi, subeBoyu, ekAyar, siraBasi) {
  const veri = M.bosVeri();
  const salonlar = [];
  for (let i = 0; i < salonSayisi; i++) {
    const s = M.yeniSalon({ ad: 'S' + (i + 1), satir, sutun, kisi });
    if (sutun >= 5) for (let r = 0; r < satir; r++) s.hucreler[r * sutun + 2] = 0;
    salonlar.push(s); veri.salonlar.push(s);
  }
  const adlar = ['9/A', '9/B', '10/A', '10/B', '11/A', '11/B'].slice(0, subeSayisi);
  let n = 1;
  for (const s of adlar) for (let i = 0; i < subeBoyu; i++) veri.ogrenciler.push({ no: String(n++), ad: 'O' + n, sube: s, sabit: null });
  const oturum = { id: 'o', tarih: '2026-12-20', saat: '10:15', ders: null, salonIds: salonlar.map((s) => s.id),
    ayar: Object.assign({ siraBasi: siraBasi || 0, doldurma: 'esit', oncekindenKacin: false }, ekAyar || {}),
    sinavlar: [{ id: 's1', turId: null, ad: 'S', sure: 40, subeler: adlar, cikarilan: [], kural: 'karma', listeSira: 'no' }], yerlesim: null };
  veri.oturumlar.push(oturum);
  return { veri, oturum };
}

test('ayrım rahatsa ayniSira, yanSira, onArka hep 0', () => {
  const durumlar = [
    // [sutun, satir, kisi, salon, sube, boy, doldurma, siraBasi]
    [7, 6, 2, 3, 4, 30, 'esit', 0],
    [7, 6, 2, 3, 4, 30, 'sirayla', 0],
    [7, 6, 2, 3, 6, 20, 'esit', 0],
    [7, 6, 2, 3, 6, 20, 'sirayla', 0],
    [6, 5, 3, 3, 4, 30, 'esit', 0],
    [6, 5, 3, 2, 4, 25, 'sirayla', 2],
    [8, 6, 1, 3, 4, 30, 'esit', 0],
    [5, 6, 2, 2, 5, 7, 'esit', 1],
    [7, 6, 2, 1, 4, 15, 'esit', 0],
    [4, 4, 2, 2, 4, 12, 'esit', 0],
  ];
  const ozet = [];
  for (const [sutun, satir, kisi, ns, nsube, boy, dold, sb] of durumlar) {
    for (let tohum = 1; tohum <= 3; tohum++) {
      const { veri, oturum } = duzenKur(sutun, satir, kisi, ns, nsube, boy, { doldurma: dold }, sb);
      const y = M.yerlestir(veri, oturum, tohum * 17);
      kontrol(veri, oturum, y, 'rahat');
      assert.equal(y.acikta.length, 0);
      const s = M.sorunlar(y, oturum);
      ozet.push([sutun, satir, kisi, ns, nsube, boy, dold, sb, tohum, s.ayniSira, s.yanSira, s.onArka].join(','));
      assert.deepEqual([s.ayniSira, s.yanSira, s.onArka], [0, 0, 0], 'rahat düzende sorun kaldı: ' + ozet[ozet.length - 1]);
      assert.equal(s.kisiler.length, 0);
    }
  }
});

// ---------- Sınıf düzeyine göre kurallar ----------
// Koridorlu gerçek okul: 9–12, düzey başına 5 şube × 30, derslik 36 yer
function okulKur(kural, ek, salonSay = 20, subeDuzeyi = 5) {
  const veri = M.bosVeri();
  const adlar = ['9', '10', '11', '12'].flatMap((d) => ['A', 'B', 'C', 'D', 'E'].slice(0, subeDuzeyi).map((h) => d + '/' + h));
  ['9', '10', '11', '12'].flatMap((d) => 'ABCDE'.split('').map((h) => d + '/' + h)).slice(0, salonSay).forEach((ad) => {
    const s = M.yeniSalon({ ad, satir: 6, sutun: 5, kisi: 2, sube: ad });
    s.hucreler = s.hucreler.map((k, i) => ((i % 5) % 2 ? 0 : k));
    veri.salonlar.push(s);
  });
  let n = 100;
  for (const s of adlar) for (let i = 0; i < 30; i++) veri.ogrenciler.push({ no: String(++n), ad: 'O' + n, sube: s, sabit: null });
  const oturum = { id: 'o', tarih: '2026-12-22', saat: '10:15', ders: null, salonIds: veri.salonlar.map((s) => s.id),
    ayar: { siraBasi: 0, doldurma: 'esit', oncekindenKacin: false },
    sinavlar: [Object.assign({ id: 's1', turId: null, ad: 'S', sure: 40, subeler: adlar, cikarilan: [], kural, listeSira: 'no' }, ek)], yerlesim: null };
  veri.oturumlar.push(oturum);
  return { veri, oturum };
}
function salonDuzeyleri(y) {
  const h = new Map();
  for (const a of y.atamalar) { if (!h.has(a.salonId)) h.set(a.salonId, new Set()); h.get(a.salonId).add(M.duzey(a.sube)); }
  return [...h.values()];
}
const yanYanaYok = (y, o, etiket) => { const s = M.sorunlar(y, o); assert.deepEqual([s.ayniSira, s.yanSira, s.onArka], [0, 0, 0], etiket + ': aynı şube komşu'); return s; };

test('duzey: her salonda tek sınıf düzeyi, aynı şube yan yana yok', () => {
  for (const doldurma of ['esit', 'sirayla']) for (const tohum of [1, 2, 3]) {
    const { veri, oturum } = okulKur('duzey');
    oturum.ayar.doldurma = doldurma;
    const y = M.yerlestir(veri, oturum, tohum);
    kontrol(veri, oturum, y, 'duzey');
    assert.equal(y.acikta.length, 0);
    assert.ok(salonDuzeyleri(y).every((d) => d.size === 1), doldurma + ': karışık salon var');
    assert.deepEqual(y.uyarilar, []);
    yanYanaYok(y, oturum, 'duzey ' + doldurma);
  }
});

test('ayri: 12\'ler kendi arasında, kalanı tam karma', () => {
  for (const tohum of [1, 2, 3]) {
    const { veri, oturum } = okulKur('ayri', { ayriDuzeyler: ['12'] });
    const y = M.yerlestir(veri, oturum, tohum);
    kontrol(veri, oturum, y, 'ayri');
    assert.equal(y.acikta.length, 0);
    const d = salonDuzeyleri(y);
    assert.ok(d.every((x) => !x.has('12') || x.size === 1), '12 başkasıyla aynı salonda');
    assert.ok(d.filter((x) => !x.has('12')).every((x) => x.size === 3), 'kalan salonlarda 9, 10, 11 birlikte olmalı');
    yanYanaYok(y, oturum, 'ayri');
    // 12'ler kendi dersliklerinde kalır
    const ad = new Map(veri.salonlar.map((s) => [s.id, s.ad]));
    assert.ok(y.atamalar.filter((a) => M.duzey(a.sube) === '12').every((a) => ad.get(a.salonId).startsWith('12/')));
  }
});

test('capraz: yan yana hep farklı düzey ve farklı şube', () => {
  for (const tohum of [1, 2, 3]) {
    const { veri, oturum } = okulKur('capraz');
    const y = M.yerlestir(veri, oturum, tohum);
    kontrol(veri, oturum, y, 'capraz');
    assert.equal(yanYanaYok(y, oturum, 'capraz').ayniDuzey, 0);
  }
  // karma kuralı düzeye bakmaz: sayaç 0 kalır, yanlış uyarı vermez
  const { veri, oturum } = okulKur('karma');
  assert.equal(M.sorunlar(M.yerlestir(veri, oturum, 1), oturum).ayniDuzey, 0);
});

test('salon yetmeyince düzeyler paylaşır: herkes yerleşir, uyarı salonu söyler', () => {
  const { veri, oturum } = okulKur('duzey', {}, 9, 2); // 4 düzey × 60 = 240 öğrenci; düzey başına 2 salon → 8, 9 salon yeter
  let y = M.yerlestir(veri, oturum, 5);
  assert.ok(salonDuzeyleri(y).every((d) => d.size === 1));
  oturum.salonIds = oturum.salonIds.slice(0, 7); // 252 yer, 7 salon: bir düzey bölünmek zorunda
  y = M.yerlestir(veri, oturum, 5);
  kontrol(veri, oturum, y, 'dar');
  assert.equal(y.acikta.length, 0);
  assert.ok(y.uyarilar.some((u) => /başka sınıflarla birlikte: .+Ayrı otursunlar istiyorsan salon ekle/.test(u)), JSON.stringify(y.uyarilar));
});

test('ortak oturum: 12 sınavı duzey, 9 sınavı karma → 12 ayrı; imza ve denetim', () => {
  const { veri, oturum } = okulKur('duzey', { subeler: ['12/A', '12/B', '12/C'] });
  oturum.sinavlar.push({ id: 's2', turId: null, ad: 'T', sure: 40, subeler: ['9/A', '9/B', '10/A'], cikarilan: [], kural: 'karma', listeSira: 'no' });
  const y = M.yerlestir(veri, oturum, 2);
  kontrol(veri, oturum, y, 'ortak');
  assert.ok(salonDuzeyleri(y).every((d) => !d.has('12') || d.size === 1));
  const eski = M.imza(veri, oturum);
  oturum.sinavlar[0].kural = 'ayri'; oturum.sinavlar[0].ayriDuzeyler = ['12'];
  const i1 = M.imza(veri, oturum); assert.notEqual(i1, eski);
  oturum.sinavlar[0].ayriDuzeyler = []; assert.notEqual(M.imza(veri, oturum), i1);
  assert.ok(M.denetle(veri, oturum).some((d) => /Ayrı oturacak sınıf seçilmedi/.test(d.mesaj)));
  oturum.sinavlar[0].kural = 'duzey'; oturum.sinavlar[0].subeler = ['12/A'];
  assert.ok(M.denetle(veri, oturum).some((d) => /yalnız 12\/A giriyor/.test(d.mesaj)));
});

test('yeni kurallar rastgele okullarda temel değişmezleri bozmaz', () => {
  for (let t = 1; t <= 60; t++) {
    const { veri, oturum } = okulUret(t);
    const yeni = ['duzey', 'ayri', 'capraz'];
    oturum.sinavlar.forEach((s, i) => { if (s.kural === 'karma' || s.kural === 'rastgele') { s.kural = yeni[(t + i) % 3]; s.ayriDuzeyler = ['12', '9']; } });
    const y = M.yerlestir(veri, oturum, t);
    kontrol(veri, oturum, y, 'yeni ' + t); kuralKontrol(veri, oturum, y, 'yeni ' + t);
    if (yetiyorMu(veri, oturum)) assert.equal(y.acikta.length, 0, 'yeni ' + t + ': yer var, açıkta var');
    assert.deepEqual(M.yerlestir(veri, oturum, t).atamalar, y.atamalar);
  }
});

test('tek şube imkânsız: dürüstçe sıfırdan büyük sayılır', () => {
  const { veri, oturum } = duzenKur(4, 5, 2, 1, 1, 30, {}, 0); // 30 öğrenci, 4*5*2 = 40 koltuk
  veri.salonlar[0].hucreler.fill(2);
  const y = M.yerlestir(veri, oturum, 4);
  kontrol(veri, oturum, y, 'tek şube');
  const s = M.sorunlar(y, oturum);
  assert.ok(s.ayniSira + s.yanSira + s.onArka > 0, JSON.stringify(s));
  assert.ok(s.kisiler.length > 0);
  // tamamen dolu salon
  const d = duzenKur(4, 5, 2, 1, 1, 40, {}, 0);
  const y2 = M.yerlestir(d.veri, d.oturum, 4);
  const s2 = M.sorunlar(y2, d.oturum);
  assert.ok(s2.ayniSira > 0 && s2.onArka > 0);
});

test('sorunlar: elle kurulmuş yerleşimde sayımlar', () => {
  const salon = M.yeniSalon({ ad: 'X', satir: 2, sutun: 3, kisi: 2 });
  const y = { salonlar: [salon], siraBasi: 0, atamalar: [], acikta: [], uyarilar: [] };
  const koy = (no, hucre, koltuk, sube) => y.atamalar.push({ no, ad: no, sube, sinavId: 's1', salonId: salon.id, hucre, koltuk, yerNo: 1 });
  koy('1', 0, 0, '9/A'); koy('2', 0, 1, '9/A'); // aynı sıra
  koy('3', 1, 0, '9/A');                          // 2 ile yan sıra (hücre 0 koltuk1 - hücre 1 koltuk0)
  koy('4', 3, 0, '9/A');                          // 1 ile ön/arka
  koy('5', 5, 1, '9/B');
  const oturum = { sinavlar: [{ id: 's1', kural: 'karma' }] };
  const s = M.sorunlar(y, oturum);
  assert.deepEqual([s.ayniSira, s.yanSira, s.onArka], [1, 1, 1]);
  assert.deepEqual(s.kisiler, ['1', '2', '3', '4']);
  oturum.sinavlar[0].kural = 'liste';
  assert.deepEqual([M.sorunlar(y, oturum).ayniSira], [0]);
});

// ---------- Geçmiş: herkes her sınavda farklı yerde ----------
function artArda(kural, ek, n, sec, degis) {
  const { veri, oturum: sablon } = okulKur(kural, ek);
  veri.oturumlar = [];
  if (sec) { sablon.sinavlar[0].subeler = sablon.sinavlar[0].subeler.filter(sec); sablon.salonIds = veri.salonlar.filter((s) => sec(s.sube)).map((s) => s.id); }
  sablon.ayar.oncekindenKacin = true;
  if (degis) degis(veri, sablon);
  const kisi = new Map();
  for (let i = 0; i < n; i++) {
    const o = JSON.parse(JSON.stringify(sablon));
    o.id = 'o' + i; o.tarih = '2027-01-' + String(i + 1).padStart(2, '0');
    veri.oturumlar.push(o);
    o.yerlesim = M.yerlestir(veri, o, 50 + i);
    kontrol(veri, o, o.yerlesim, kural + ' ' + i);
    if (M.karmaMi(kural)) yanYanaYok(o.yerlesim, o, kural + ' ' + i);
    for (const a of o.yerlesim.atamalar) { if (!kisi.has(a.no)) kisi.set(a.no, []); kisi.get(a.no).push(a); }
  }
  const enCok = (f) => Math.max(...[...kisi.values()].map((l) => { const c = {}; for (const a of l) c[f(a)] = (c[f(a)] || 0) + 1; return Math.max(...Object.values(c)); }));
  return { veri, salon: enCok((a) => a.salonId), yer: enCok((a) => a.salonId + '|' + a.hucre + '|' + a.koltuk) };
}

test('art arda 10 sınav: aynı şube yan yana gelmeden herkes farklı salonda', () => {
  for (const [kural, ek, salon] of [['karma', {}, 1], ['capraz', {}, 1], ['rastgele', {}, 1], ['ayri', { ayriDuzeyler: ['12'] }, 2], ['duzey', {}, 2]]) {
    const r = artArda(kural, ek, 10);
    assert.ok(r.salon <= salon, kural + ': biri aynı salona ' + r.salon + ' kez düştü');
    assert.equal(r.yer, 1, kural + ': aynı yere iki kez düşen var');
  }
});

test('salon sınavdan azsa tekrar eşit dağılır (5 salon, 10 sınav → en çok 3)', () => {
  const r = artArda('karma', {}, 10, (s) => s.startsWith('12/'));
  assert.ok(r.salon <= 3, 'en çok ' + r.salon);
});

test('kendi sınıflarında: salon aynı, yer her sınavda farklı', () => {
  assert.equal(artArda('sinif', {}, 6).yer, 1);
});

test('gecmis ve tekrarlar: öbür bütün sınavlar sayılır, kendisi sayılmaz; kapalıyken bakılmaz', () => {
  const { veri } = artArda('karma', {}, 3);
  const [o0, o1, o2] = veri.oturumlar, no = veri.ogrenciler[0].no;
  assert.equal(M.gecmis(veri, o1).get(no).length, 2);
  assert.deepEqual(M.gecmis(veri, o2).get(no).map((y) => y.son), [false, true]);
  assert.deepEqual(M.tekrarlar(veri, o0), { bakilan: 600, salon: 0, yer: 0 });
  const kapali = JSON.parse(JSON.stringify(o2)); kapali.ayar.oncekindenKacin = false;
  const tek = { ...veri, oturumlar: [kapali] };
  assert.deepEqual(M.yerlestir(veri, kapali, 9).atamalar, M.yerlestir(tek, kapali, 9).atamalar);
});

test('sabit yer geçmişten önce gelir', () => {
  const { veri } = artArda('karma', {}, 3, null, (v) => { v.ogrenciler[5].sabit = { tip: 'yer', salonId: v.salonlar[2].id, hucre: 0, koltuk: 1 }; });
  for (const o of veri.oturumlar) { const a = o.yerlesim.atamalar.find((x) => x.no === veri.ogrenciler[5].no); assert.deepEqual([a.salonId, a.hucre, a.koltuk], [veri.salonlar[2].id, 0, 1]); }
});

// ---------- Süre ----------
test('SURE: 20 salon / 600 öğrenci / 20 şube < 2 sn', () => {
  const veri = M.bosVeri();
  const salonlar = [];
  for (let i = 0; i < 20; i++) {
    const s = M.yeniSalon({ ad: 'Salon ' + (i + 1), satir: 6, sutun: 6, kisi: 2 });
    for (let r = 0; r < 6; r++) s.hucreler[r * 6 + 2] = 0;
    salonlar.push(s); veri.salonlar.push(s);
  }
  const subeAdlari = [];
  for (const sinif of [9, 10, 11, 12]) for (const h of 'ABCDE') subeAdlari.push(sinif + '/' + h);
  let n = 1;
  for (const s of subeAdlari) for (let i = 0; i < 30; i++) veri.ogrenciler.push({ no: String(n++), ad: 'O' + n, sube: s, sabit: null });
  const oturum = { id: 'o', tarih: '2026-12-20', saat: '10:15', ders: null, salonIds: salonlar.map((s) => s.id),
    ayar: { siraBasi: 0, doldurma: 'esit', oncekindenKacin: false },
    sinavlar: [{ id: 's1', turId: null, ad: 'S', sure: 40, subeler: subeAdlari, cikarilan: [], kural: 'karma', listeSira: 'no' }], yerlesim: null };
  veri.oturumlar.push(oturum);
  assert.equal(veri.ogrenciler.length, 600);
  const t0 = process.hrtime.bigint();
  const y = M.yerlestir(veri, oturum, 1);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  const s = M.sorunlar(y, oturum);
  console.log('  SURE ms=' + ms.toFixed(0) + ' kapasite=' + salonlar.reduce((a, b) => a + M.kapasite(b, 0), 0) + ' sorun=' + JSON.stringify([s.ayniSira, s.yanSira, s.onArka]));
  kontrol(veri, oturum, y, 'sure');
  assert.ok(ms < 2000, 'çok yavaş: ' + ms + ' ms');
  assert.deepEqual([s.ayniSira, s.yanSira, s.onArka], [0, 0, 0]);
});

// ---------- Küçük işlevler ----------
test('subeDuzelt sözleşme örnekleri', () => {
  for (const g of ['9-A', '9 a', '9/A', '9A', '9. Sınıf / A Şubesi', 'AL - 9. Sınıf / A Şubesi (ALANI YOK)', ' 9-a ', '9.A', '09/A']) {
    assert.equal(M.subeDuzelt(g), g === '09/A' ? '9/A' : '9/A', JSON.stringify(g));
  }
  assert.equal(M.subeDuzelt('10 i'), '10/İ');
  assert.equal(M.subeDuzelt('12-c'), '12/C');
  assert.equal(M.subeDuzelt('12. sınıf / c şubesi'), '12/C');
  assert.equal(M.subeDuzelt('Hazırlık'), 'Hazırlık');
  assert.equal(M.subeDuzelt('  Karışık sınıf  '), 'Karışık sınıf');
  assert.equal(M.subeDuzelt(''), '');
  assert.equal(M.subeDuzelt(null), '');
});

test('subeler doğal sırada', () => {
  const l = ['12/C', '9/B', '10/A', '9/A', '9/A', '12/A'].map((s) => ({ sube: s }));
  assert.deepEqual(M.subeler(l), [{ ad: '9/A', sayi: 2 }, { ad: '9/B', sayi: 1 }, { ad: '10/A', sayi: 1 }, { ad: '12/A', sayi: 1 }, { ad: '12/C', sayi: 1 }]);
});

test('koltuklar: numaralama, yön, başlangıç, sıra başı kısıtı', () => {
  const s = M.yeniSalon({ ad: 'X', satir: 2, sutun: 3, kisi: 2 });
  s.hucreler[1] = 0; // koridor
  s.hucreler[0] = 3;
  let k = M.koltuklar(s, 0);
  assert.deepEqual(k.map((x) => x.yerNo), k.map((_, i) => i + 1));
  assert.deepEqual(k.slice(0, 5).map((x) => [x.satir, x.sutun, x.koltuk]), [[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 2, 0], [0, 2, 1]]);
  assert.equal(k.length, 3 + 2 + 2 * 3);
  // sütun yönü: aynı sıradakiler art arda
  s.yon = 'sutun';
  k = M.koltuklar(s, 0);
  assert.deepEqual(k.slice(0, 5).map((x) => [x.satir, x.sutun, x.koltuk]), [[0, 0, 0], [0, 0, 1], [0, 0, 2], [1, 0, 0], [1, 0, 1]]);
  // sağdan başlangıç: sütunlar ve koltuklar ters
  s.yon = 'satir'; s.baslangic = 'sag';
  k = M.koltuklar(s, 0);
  assert.deepEqual(k.slice(0, 4).map((x) => [x.sutun, x.koltuk]), [[2, 1], [2, 0], [0, 2], [0, 1]]);
  // kısıt
  s.baslangic = 'sol';
  assert.deepEqual(M.koltuklar(s, 2).slice(0, 2).map((x) => x.koltuk), [0, 2]);
  assert.deepEqual(M.koltuklar(s, 1).slice(0, 2).map((x) => x.koltuk), [1, 0]);
  assert.equal(M.kapasite(s, 1), 1 + 1 + 3);
  assert.equal(M.kapasite(s, 2), 2 + 2 + 6);
});

test('salon işlevleri: yeniSalon, boyutlandir, salonCogalt', () => {
  const s = M.yeniSalon({ ad: 'A', satir: 2, sutun: 2, kisi: 2 });
  s.hucreler[0] = 0;
  const b = M.boyutlandir(s, 3, 3, 1);
  assert.equal(b.hucreler.length, 9);
  assert.deepEqual(b.hucreler, [0, 2, 1, 2, 2, 1, 1, 1, 1]);
  assert.equal(s.hucreler.length, 4);
  const c = M.salonCogalt(s, ['9/A', 'Salon 5', '9-b'], null);
  assert.equal(c.length, 3);
  assert.deepEqual(c.map((x) => x.sube), ['9/A', '', '9/B']);
  assert.equal(new Set(c.map((x) => x.id)).size, 3);
  assert.ok(!c.some((x) => x.id === s.id));
  const d = M.salonCogalt(s, ['9/A', '9/B'], ['9/B']);
  assert.deepEqual(d.map((x) => x.sube), ['', '9/B']);
});

test('katilanlar: çıkarılan, çift sınav; sayac; bitis', () => {
  const veri = M.bosVeri();
  veri.salonlar.push(M.yeniSalon({ ad: 'A', satir: 2, sutun: 2, kisi: 1 }));
  veri.ogrenciler.push({ no: '1', ad: 'a', sube: '9/A' }, { no: '2', ad: 'b', sube: '9/A' }, { no: '3', ad: 'c', sube: '9/B' });
  const oturum = { id: 'o', tarih: '2026-12-20', saat: '10:15', salonIds: [veri.salonlar[0].id], ayar: { siraBasi: 0, doldurma: 'sirayla', oncekindenKacin: false },
    sinavlar: [
      { id: 'a', ad: 'x', sure: 165, subeler: ['9/A'], cikarilan: ['2'], kural: 'karma', listeSira: 'no' },
      { id: 'b', ad: 'y', sure: 180, subeler: ['9/A', '9/B'], cikarilan: [], kural: 'karma', listeSira: 'no' }] };
  const k = M.katilanlar(veri, oturum);
  assert.deepEqual(k.map((x) => [x.ogrenci.no, x.sinav.id]), [['1', 'a'], ['2', 'b'], ['3', 'b']]);
  assert.deepEqual(M.sayac(veri, oturum), { ogrenci: 3, yer: 4, acik: 0 });
  assert.equal(M.oturumBitis(oturum), '13:15');
  assert.equal(M.bitis('23:30', 60), '00:30');
  assert.ok(M.denetle(veri, oturum).some((d) => /birden çok sınavda/.test(d.mesaj)));
});

test('denetle: yer yetmiyor, sinif salonu yok, çakışan oturum', () => {
  const veri = M.bosVeri();
  const s1 = M.yeniSalon({ ad: 'S1', satir: 1, sutun: 2, kisi: 1 });
  veri.salonlar.push(s1);
  for (let i = 1; i <= 5; i++) veri.ogrenciler.push({ no: String(i), ad: 'o' + i, sube: '9/A', sabit: null });
  const mk = (id, saat, kural) => ({ id, tarih: '2026-12-20', saat, salonIds: [s1.id], ayar: { siraBasi: 0, doldurma: 'sirayla', oncekindenKacin: false },
    sinavlar: [{ id: id + 's', ad: 'x', sure: 60, subeler: ['9/A'], cikarilan: [], kural, listeSira: 'no' }] });
  const o1 = mk('o1', '10:00', 'sinif'), o2 = mk('o2', '10:30', 'karma');
  veri.oturumlar.push(o1, o2);
  const d = M.denetle(veri, o1);
  assert.ok(d.some((x) => x.onem === 'hata' && /salonu seçili değil/.test(x.mesaj)));
  assert.ok(d.some((x) => /S1 salonu kullanılıyor/.test(x.mesaj)));
  assert.ok(d.some((x) => /5 öğrenci aynı saatte/.test(x.mesaj)));
  const d2 = M.denetle(veri, o2);
  assert.ok(d2.some((x) => /yer yetmiyor/.test(x.mesaj)));
  o2.salonIds = []; o2.sinavlar[0].subeler = [];
  assert.ok(M.denetle(veri, o2).length >= 2);
});

test('yerDegistir ve aciktanYerlestir', () => {
  const { veri, oturum } = duzenKur(4, 4, 2, 1, 2, 10, {}, 0);
  oturum.salonIds = [veri.salonlar[0].id];
  const y = M.yerlestir(veri, oturum, 1);
  const once = JSON.stringify(y);
  const a = y.atamalar[0], b = y.atamalar[5];
  const y2 = M.yerDegistir(y, { salonId: a.salonId, hucre: a.hucre, koltuk: a.koltuk }, { salonId: b.salonId, hucre: b.hucre, koltuk: b.koltuk });
  assert.equal(JSON.stringify(y), once, 'girdi değişmemeli');
  assert.equal(y2.atamalar.find((x) => x.no === a.no).yerNo, b.yerNo);
  assert.equal(y2.atamalar.find((x) => x.no === b.no).yerNo, a.yerNo);
  // boş yere taşı
  const kullan = new Set(y.atamalar.map((x) => x.yerNo));
  const bos = M.koltuklar(y.salonlar[0], 0).find((k) => !kullan.has(k.yerNo));
  const y3 = M.yerDegistir(y, { salonId: a.salonId, hucre: a.hucre, koltuk: a.koltuk }, { salonId: a.salonId, hucre: bos.hucre, koltuk: bos.koltuk });
  assert.equal(y3.atamalar.length, y.atamalar.length);
  assert.equal(y3.atamalar.find((x) => x.no === a.no).yerNo, bos.yerNo);
  // açıktan yerleştir
  const y4 = { ...y3, acikta: [{ no: 'x1', ad: 'Açık', sube: '9/A', sinavId: 's1', neden: 'deneme' }] };
  const y5 = M.aciktanYerlestir(y4, 'x1', { salonId: a.salonId, hucre: a.hucre, koltuk: a.koltuk });
  assert.equal(y5.atamalar.length, y4.atamalar.length + 1);
  assert.equal(y5.acikta.length, 0);
  // dolu yere yerleştirilmez
  const dolu = y3.atamalar[3];
  const y6 = M.aciktanYerlestir(y4, 'x1', { salonId: dolu.salonId, hucre: dolu.hucre, koltuk: dolu.koltuk });
  assert.equal(y6.acikta.length, 1);
});

test('bayatMi: değişiklikte true, elle yer değişikliğinde false', () => {
  const { veri, oturum } = duzenKur(4, 4, 2, 1, 2, 8, {}, 0);
  oturum.yerlesim = M.yerlestir(veri, oturum, 1);
  assert.equal(M.bayatMi(veri, oturum), false);
  const a = oturum.yerlesim.atamalar[0], b = oturum.yerlesim.atamalar[1];
  assert.equal(oturum.yerlesim.elle, false);
  oturum.yerlesim = M.yerDegistir(oturum.yerlesim, a, b);
  assert.equal(oturum.yerlesim.elle, true);
  assert.equal(M.bayatMi(veri, oturum), false);
  const kopya = () => JSON.parse(JSON.stringify(veri));
  let v = kopya(); v.ogrenciler[0].ad = 'Değişti';
  assert.equal(M.bayatMi(v, v.oturumlar[0] && Object.assign(v.oturumlar[0], { yerlesim: oturum.yerlesim })), true);
  v = kopya(); v.oturumlar[0].yerlesim = oturum.yerlesim; v.salonlar[0].hucreler[0] = 0;
  assert.equal(M.bayatMi(v, v.oturumlar[0]), true);
  v = kopya(); v.oturumlar[0].yerlesim = oturum.yerlesim; v.oturumlar[0].ayar.doldurma = 'sirayla';
  assert.equal(M.bayatMi(v, v.oturumlar[0]), true);
  v = kopya(); v.oturumlar[0].yerlesim = oturum.yerlesim; v.ogrenciler.pop();
  assert.equal(M.bayatMi(v, v.oturumlar[0]), true);
  v = kopya(); v.oturumlar[0].yerlesim = oturum.yerlesim; v.oturumlar[0].sinavlar[0].kural = 'rastgele';
  assert.equal(M.bayatMi(v, v.oturumlar[0]), true);
  assert.equal(M.bayatMi(veri, { ...oturum, yerlesim: null }), false);
});

test('bosVeri: varsayılanlar', () => {
  const v = M.bosVeri();
  assert.equal(v.bicim, 1);
  assert.deepEqual(v.turler.map((t) => [t.ad, t.saat, t.sure, t.kaynak]),
    [['TYT', '10:15', 165, 'saat'], ['AYT', '10:15', 180, 'saat'], ['YDT', '15:45', 120, 'saat'], ['Yazılı', '08:30', 40, 'ders']]);
  assert.equal(v.dersler.length, 8);
  assert.deepEqual(v.dersler.map((d) => d.saat), ['08:30', '09:20', '10:10', '11:00', '12:30', '13:20', '14:10', '15:00']);
  assert.ok(M.kimlik() !== M.kimlik());
  assert.deepEqual(['b', 'a', 'ç', 'c', 'ı', 'i', '10', '9'].sort(M.trSirala), ['9', '10', 'a', 'b', 'c', 'ç', 'ı', 'i']);
});

test('veriDogrula: bozuk reddedilir, eksikler dolar', () => {
  assert.equal(M.veriDogrula(null).tamam, false);
  assert.equal(M.veriDogrula([]).tamam, false);
  assert.equal(M.veriDogrula({ foo: 1 }).tamam, false);
  assert.equal(M.veriDogrula('{bozuk').tamam, false);
  assert.equal(M.veriDogrula({ bicim: 1, salonlar: 5 }).tamam, false);
  assert.equal(M.veriDogrula({ bicim: 1, salonlar: [{ id: 'x', satir: 2, sutun: 2, hucreler: [1] }] }).tamam, false);
  assert.equal(M.veriDogrula({ bicim: 1, ogrenciler: [{ no: 1, ad: 'a' }, { no: '1', ad: 'b' }] }).tamam, false);
  const r = M.veriDogrula({ bicim: 1, okul: 'X', ogrenciler: [{ no: 5, ad: 'a' }] });
  assert.equal(r.tamam, true);
  assert.equal(r.veri.ogrenciler[0].no, '5');
  assert.equal(r.veri.turler.length, 4);
  assert.deepEqual(r.veri.oturumlar, []);
  const tam = M.bosVeri();
  assert.equal(M.veriDogrula(JSON.parse(JSON.stringify(tam))).tamam, true);
});

test('excelListesi: Sınıf ve Şube ayrı sütunlardaysa birleşir; tek Sınıf sütunu şubedir', () => {
  const oku = (...satirlar) => globalThis.Motor.excelListesi([{ ad: 'Sayfa1', satirlar }]);
  const ayri = oku(['No', 'Adı Soyadı', 'Sınıf', 'Şube'], ['7', 'Can Er', '12', 'A'], ['8', 'Ela Er', '9. Sınıf', 'b'], ['9', 'Su Er', '10', '10/C']);
  assert.deepEqual(ayri.ogrenciler.map((o) => o.sube), ['12/A', '9/B', '10/C']);
  assert.equal(ayri.hatalar.length, 0);
  const tek = oku(['No', 'Ad Soyad', 'Sınıf'], ['7', 'Can Er', '11.Sınıf/C'], ['8', 'Ela Er', '9-A']);
  assert.deepEqual(tek.ogrenciler.map((o) => o.sube), ['11/C', '9/A']);
});
