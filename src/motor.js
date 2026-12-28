/* Sınav yerleşim motoru: DOM yok, girdiyi değiştirmez. Klasik betik; globalThis.Motor. */
(function () {
  'use strict';

  // ---------- Küçük yardımcılar ----------
  const kolator = new Intl.Collator('tr', { numeric: true });
  function trSirala(a, b) { return kolator.compare(String(a), String(b)); }
  function kimlik() {
    return (Date.now() % 1679616).toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function kopya(x) { return JSON.parse(JSON.stringify(x)); }
  function iki(n) { return (n < 10 ? '0' : '') + n; }
  function dkSaat(t) { return iki(Math.floor(t / 60) % 24) + ':' + iki(t % 60); }
  function dkCoz(s) {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(s || ''));
    return m ? (+m[1]) * 60 + (+m[2]) : 0;
  }
  function bitis(saat, dakika) {
    const t = (((dkCoz(saat) + (dakika | 0)) % 1440) + 1440) % 1440;
    return dkSaat(t);
  }
  function enUzunSure(oturum) {
    let m = 0;
    for (const s of oturum.sinavlar || []) m = Math.max(m, s.sure | 0);
    return m;
  }
  function oturumBitis(oturum) { return bitis(oturum.saat, enUzunSure(oturum)); }

  function bosVeri() {
    const dersler = [];
    let t = 8 * 60 + 30;
    for (let i = 1; i <= 8; i++) {
      dersler.push({ no: i, saat: dkSaat(t), sure: 40 });
      t += 40 + (i === 4 ? 50 : 10);
    }
    return {
      bicim: 1, okul: '', salonlar: [], ogrenciler: [],
      turler: [
        { id: kimlik(), ad: 'TYT', saat: '10:15', sure: 165, kaynak: 'saat' },
        { id: kimlik(), ad: 'AYT', saat: '10:15', sure: 180, kaynak: 'saat' },
        { id: kimlik(), ad: 'YDT', saat: '15:45', sure: 120, kaynak: 'saat' },
        { id: kimlik(), ad: 'Yazılı', saat: '08:30', sure: 40, kaynak: 'ders' },
      ],
      dersler, oturumlar: [],
    };
  }

  // ---------- Şube adı ----------
  const HARF = 'A-Za-zÇĞİÖŞÜçğıöşü';
  const subeOnbellek = new Map();
  const reEokul = new RegExp('(\\d{1,2})\\s*\\.?\\s*[sS][ıiİI]n[ıiİI]f\\s*[\\/\\-]?\\s*([' + HARF + ']{1,3}\\d?)\\s*[ŞşSs]ube');
  const reSinifli = new RegExp('^(\\d{1,2})\\s*\\.?\\s*[sS][ıiİI]n[ıiİI]f\\s*[\\/\\-]?\\s*([' + HARF + ']{1,2}\\d?)$');
  const reKisa = new RegExp('^(\\d{1,2})\\s*[-\\/. ]*\\s*([' + HARF + ']{1,2}\\d?)$');
  function subeDuzelt(s) {
    const ham = String(s == null ? '' : s);
    if (subeOnbellek.has(ham)) return subeOnbellek.get(ham);
    const t = ham.replace(/\s+/g, ' ').trim();
    let sonuc = t;
    const m = reEokul.exec(t) || reSinifli.exec(t) || reKisa.exec(t);
    if (m) sonuc = (+m[1]) + '/' + m[2].toLocaleUpperCase('tr');
    if (subeOnbellek.size > 5000) subeOnbellek.clear();
    subeOnbellek.set(ham, sonuc);
    return sonuc;
  }
  const reSubeBicim = new RegExp('^\\d{1,2}\\/[' + HARF + ']{1,2}\\d?$');

  function subeler(ogrenciler) {
    const sayim = new Map();
    for (const o of ogrenciler || []) {
      const s = subeDuzelt(o.sube);
      sayim.set(s, (sayim.get(s) || 0) + 1);
    }
    return [...sayim.entries()].map(([ad, sayi]) => ({ ad, sayi })).sort((a, b) => trSirala(a.ad, b.ad));
  }

  // ---------- Sınıf düzeyi ve karma kuralları ----------
  // '12/A' → '12'; başında sayı olmayan şube → 'Diğer'
  function duzey(sube) {
    const m = /^\d{1,2}/.exec(subeDuzelt(sube));
    return m ? String(+m[0]) : 'Diğer';
  }
  // Aynı şubeden olanları yan yana getirmeyen kurallar:
  //  karma: hepsi karışır · capraz: yan yana farklı düzey · duzey: her düzey kendi salonlarında
  //  ayri: yalnız sinav.ayriDuzeyler kendi salonlarında, kalanlar karışır
  const KARMALAR = new Set(['karma', 'capraz', 'duzey', 'ayri']);
  function karmaMi(kural) { return KARMALAR.has(kural || 'karma'); }
  // Öğrencinin salon havuzu: düzey adı ya da '' (ortak havuz)
  function havuzAdi(sinav, sube) {
    const d = duzey(sube);
    if (sinav.kural === 'duzey') return d;
    return sinav.kural === 'ayri' && (sinav.ayriDuzeyler || []).includes(d) ? d : '';
  }
  function duzeyYaz(d) { return d === 'Diğer' ? 'Diğer şubeler' : d + '. sınıflar'; }

  // ---------- Salon ----------
  function yeniSalon(o) {
    o = o || {};
    const satir = o.satir || 5, sutun = o.sutun || 6;
    const kisi = o.kisi == null ? 2 : o.kisi;
    return {
      id: kimlik(), ad: o.ad || 'Salon', satir, sutun,
      hucreler: new Array(satir * sutun).fill(kisi),
      masa: 'sol', kapi: 'sag-on', yon: 'satir', baslangic: 'sol',
      sube: o.sube ? subeDuzelt(o.sube) : '',
    };
  }
  function salonCogalt(salon, adlar, subeAdlari) {
    const gecerli = subeAdlari ? new Set(subeAdlari.map(subeDuzelt)) : null;
    return (adlar || []).map((ad) => {
      const k = kopya(salon);
      k.id = kimlik();
      k.ad = ad;
      const d = subeDuzelt(ad);
      k.sube = (gecerli ? gecerli.has(d) : reSubeBicim.test(d)) ? d : '';
      return k;
    });
  }
  function boyutlandir(salon, satir, sutun, kisi) {
    const k = kopya(salon);
    k.satir = satir; k.sutun = sutun;
    k.hucreler = new Array(satir * sutun);
    for (let r = 0; r < satir; r++) {
      for (let c = 0; c < sutun; c++) {
        k.hucreler[r * sutun + c] = (r < salon.satir && c < salon.sutun) ? salon.hucreler[r * salon.sutun + c] : kisi;
      }
    }
    return k;
  }

  function kullanilanKoltuklar(kap, sinir) {
    if (!sinir || sinir >= kap) return Array.from({ length: kap }, (_, i) => i);
    if (kap === 3) return sinir === 2 ? [0, 2] : [1];
    return [0];
  }
  function koltuklar(salon, siraBasi) {
    const cikti = [];
    const sag = salon.baslangic === 'sag';
    const sutunlar = Array.from({ length: salon.sutun }, (_, i) => i);
    if (sag) sutunlar.reverse();
    const satirlar = Array.from({ length: salon.satir }, (_, i) => i);
    const ekle = (r, c) => {
      const h = r * salon.sutun + c;
      const kap = salon.hucreler[h] | 0;
      if (kap <= 0) return;
      let ks = kullanilanKoltuklar(kap, siraBasi | 0);
      if (sag) ks = ks.slice().reverse();
      for (const k of ks) cikti.push({ hucre: h, koltuk: k, satir: r, sutun: c, yerNo: cikti.length + 1 });
    };
    if (salon.yon === 'sutun') { for (const c of sutunlar) for (const r of satirlar) ekle(r, c); }
    else { for (const r of satirlar) for (const c of sutunlar) ekle(r, c); }
    return cikti;
  }
  function kapasite(salon, siraBasi) { return koltuklar(salon, siraBasi).length; }

  function salonlarOturum(veri, oturum) {
    const gor = new Set(), cikti = [];
    for (const id of oturum.salonIds || []) {
      if (gor.has(id)) continue;
      const s = (veri.salonlar || []).find((x) => x.id === id);
      if (s) { gor.add(id); cikti.push(s); }
    }
    return cikti;
  }

  // ---------- Katılanlar, sayaç, denetim ----------
  function katilanlar(veri, oturum) {
    const gor = new Set(), cikti = [];
    for (const sv of oturum.sinavlar || []) {
      const subeKume = new Set((sv.subeler || []).map(subeDuzelt));
      const cik = new Set((sv.cikarilan || []).map(String));
      for (const o of veri.ogrenciler || []) {
        if (gor.has(o.no) || cik.has(o.no) || !subeKume.has(subeDuzelt(o.sube))) continue;
        gor.add(o.no);
        cikti.push({ ogrenci: o, sinav: sv });
      }
    }
    return cikti;
  }
  function siraBasiAl(oturum) { return (oturum.ayar && oturum.ayar.siraBasi) | 0; }

  function sayac(veri, oturum) {
    const kat = katilanlar(veri, oturum);
    const salonlar = salonlarOturum(veri, oturum);
    const sb = siraBasiAl(oturum);
    const kap = new Map(salonlar.map((s) => [s.id, kapasite(s, sb)]));
    let yer = 0;
    for (const v of kap.values()) yer += v;
    const sinifSube = new Map();
    let digerler = 0;
    for (const k of kat) {
      if (k.sinav.kural === 'sinif') {
        const s = subeDuzelt(k.ogrenci.sube);
        sinifSube.set(s, (sinifSube.get(s) || 0) + 1);
      } else digerler++;
    }
    let acik = 0, sinifYerlesen = 0;
    for (const [s, n] of sinifSube) {
      let k = 0;
      for (const sl of salonlar) if (sl.sube && subeDuzelt(sl.sube) === s) k += kap.get(sl.id);
      sinifYerlesen += Math.min(n, k);
      acik += Math.max(0, n - k);
    }
    acik += Math.max(0, digerler - Math.max(0, yer - sinifYerlesen));
    return { ogrenci: kat.length, yer, acik };
  }

  function cakisir(a, b) {
    if (!a.tarih || a.tarih !== b.tarih) return false;
    const a0 = dkCoz(a.saat), a1 = a0 + enUzunSure(a);
    const b0 = dkCoz(b.saat), b1 = b0 + enUzunSure(b);
    return a0 < b1 && b0 < a1;
  }

  function denetle(veri, oturum) {
    const m = [];
    const hata = (mesaj) => m.push({ onem: 'hata', mesaj });
    const uyari = (mesaj) => m.push({ onem: 'uyari', mesaj });
    const salonlar = salonlarOturum(veri, oturum);
    const kat = katilanlar(veri, oturum);
    const sinavlar = oturum.sinavlar || [];

    if (!sinavlar.some((s) => (s.subeler || []).length)) hata('Hiçbir şube seçilmemiş. Sınava girecek şubeleri seç.');
    else if (!kat.length) uyari('Seçilen şubelerde öğrenci yok. Önce Öğrenciler sekmesinden listeyi yükle.');
    if (!salonlar.length) hata('Hiçbir salon seçilmemiş. Sınavın yapılacağı salonları seç.');

    let sinifSorunu = false;
    for (const sv of sinavlar) {
      if (sv.kural !== 'sinif') continue;
      const gor = new Set();
      for (const k of kat) {
        if (k.sinav !== sv) continue;
        const s = subeDuzelt(k.ogrenci.sube);
        if (gor.has(s)) continue;
        gor.add(s);
        if (!salonlar.some((sl) => sl.sube && subeDuzelt(sl.sube) === s)) {
          sinifSorunu = true;
          hata('"Kendi sınıflarında" seçili ama ' + s + ' şubesinin salonu seçili değil. Salonu seç; salon listede yoksa Salonlar sekmesinde şubesini ayarla.');
        }
      }
    }
    for (const sv of sinavlar) {
      if (sv.kural === 'ayri' && !(sv.ayriDuzeyler || []).length) uyari('Ayrı oturacak sınıf seçilmedi; hepsi karışık oturacak.');
    }
    const havuzSube = new Map();
    for (const k of kat) {
      const a = havuzAdi(k.sinav, k.ogrenci.sube);
      if (!a) continue;
      if (!havuzSube.has(a)) havuzSube.set(a, new Set());
      havuzSube.get(a).add(subeDuzelt(k.ogrenci.sube));
    }
    for (const [a, s] of havuzSube) {
      if (s.size === 1) uyari(duzeyYaz(a) + ' ayrı oturacak ama yalnız ' + [...s][0] + ' giriyor; aynı şubeden olanlar yan yana gelebilir.');
    }
    const sy = sayac(veri, oturum);
    if (sy.acik > 0 && salonlar.length && !sinifSorunu) {
      hata(sy.acik + ' öğrenciye yer yetmiyor (' + sy.ogrenci + ' öğrenci, ' + sy.yer + ' yer). Başka salon da seç' + (oturum.ayar && oturum.ayar.siraBasi ? ' ya da Diğer ayarlar bölümünden sırada oturan sayısını artır.' : '.'));
    }

    // aynı öğrenci iki sınavda
    const sayim = new Map();
    for (const sv of sinavlar) {
      const subeKume = new Set((sv.subeler || []).map(subeDuzelt));
      const cik = new Set((sv.cikarilan || []).map(String));
      for (const o of veri.ogrenciler || []) {
        if (!cik.has(o.no) && subeKume.has(subeDuzelt(o.sube))) sayim.set(o.no, (sayim.get(o.no) || 0) + 1);
      }
    }
    const ciftSinav = [...sayim.values()].filter((n) => n > 1).length;
    if (ciftSinav) uyari(ciftSinav + ' öğrenci bu saatte birden çok sınavda seçili. Yalnızca ilk sınavına yerleştirilir; fazla olanı o sınavdan çıkar.');

    // başka oturumla çakışma
    for (const diger of veri.oturumlar || []) {
      if (diger.id === oturum.id || !cakisir(oturum, diger)) continue;
      const ortakSalon = (diger.salonIds || []).filter((id) => (oturum.salonIds || []).includes(id));
      if (ortakSalon.length) {
        const adlar = ortakSalon.map((id) => { const s = (veri.salonlar || []).find((x) => x.id === id); return s ? s.ad : id; });
        hata('Aynı saatte başka bir oturumda da ' + adlar.join(', ') + ' salonu kullanılıyor (' + diger.saat + '). Salonu ya da saati değiştir.');
      }
      const benim = new Set(kat.map((k) => k.ogrenci.no));
      const ortak = katilanlar(veri, diger).filter((k) => benim.has(k.ogrenci.no));
      if (ortak.length) {
        const adlar = ortak.slice(0, 3).map((k) => k.ogrenci.ad).join(', ');
        hata(ortak.length + ' öğrenci aynı saatte başka bir oturumda da sınavda (' + adlar + (ortak.length > 3 ? ' ...' : '') + '). Saati ya da şubeleri değiştir.');
      }
    }

    // sabit öğrencinin salonu
    const salonKume = new Set(salonlar.map((s) => s.id));
    let sabitEksik = 0;
    for (const k of kat) {
      const sb = k.ogrenci.sabit;
      if (sb && sb.salonId && !salonKume.has(sb.salonId)) sabitEksik++;
    }
    if (sabitEksik) uyari('Yeri sabitlenen ' + sabitEksik + ' öğrencinin salonu bu sınavda seçili değil; normal yerleştirilecekler. Salonu seç ya da sabitlemeyi kaldır.');
    return m;
  }

  // Öğrencilerin öbür sınavlarda oturduğu yerler: no → [{salonId, satir, sutun, koltuk, son}]
  // son: bu sınavdan hemen önceki sınav
  function gecmis(veri, oturum) {
    const zaman = (o) => (o.tarih || '') + ' ' + (o.saat || ''), bu = zaman(oturum);
    const harita = new Map();
    for (const o of (veri.oturumlar || []).filter((x) => x.id !== oturum.id && x.yerlesim).sort((a, b) => (zaman(a) < zaman(b) ? -1 : 1))) {
      const sutun = new Map((o.yerlesim.salonlar || []).map((s) => [s.id, s.sutun]));
      for (const a of o.yerlesim.atamalar || []) {
        const n = sutun.get(a.salonId);
        if (!n) continue;
        if (!harita.has(a.no)) harita.set(a.no, []);
        const l = harita.get(a.no);
        if (zaman(o) < bu) for (const y of l) y.son = false;
        l.push({ salonId: a.salonId, satir: Math.floor(a.hucre / n), sutun: a.hucre % n, koltuk: a.koltuk, son: zaman(o) < bu });
      }
    }
    return harita;
  }
  // Yerleşmiş sınavda daha önce oturduğu salona / tam aynı yere düşenler; bakilan: geçmişi olan öğrenci sayısı
  function tekrarlar(veri, oturum) {
    const g = gecmis(veri, oturum), sutun = new Map(oturum.yerlesim.salonlar.map((s) => [s.id, s.sutun]));
    const r = { bakilan: 0, salon: 0, yer: 0 };
    for (const a of oturum.yerlesim.atamalar) {
      const l = g.get(a.no);
      if (!l) continue;
      const n = sutun.get(a.salonId), burada = l.filter((y) => y.salonId === a.salonId);
      r.bakilan++;
      if (burada.length) r.salon++;
      if (burada.some((y) => y.satir * n + y.sutun === a.hucre && y.koltuk === a.koltuk)) r.yer++;
    }
    return r;
  }

  // ---------- Rastgelelik ----------
  function rastgeleUret(tohum) {
    let a = tohum >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function karistir(dizi, rnd) {
    for (let i = dizi.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = dizi[i]; dizi[i] = dizi[j]; dizi[j] = t;
    }
    return dizi;
  }
  function hash(metin) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < metin.length; i++) {
      const ch = metin.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }

  function imza(veri, oturum) {
    const ay = Object.assign({ siraBasi: 0, doldurma: 'sirayla', oncekindenKacin: false }, oturum.ayar || {});
    const o = {
      sl: salonlarOturum(veri, oturum).map((s) => [s.id, s.ad, s.satir, s.sutun, s.hucreler.join(''), s.yon, s.baslangic, s.sube]),
      ay: [ay.siraBasi, ay.doldurma, !!ay.oncekindenKacin],
      sv: (oturum.sinavlar || []).map((s) => [s.id, s.kural, s.listeSira].concat(s.kural === 'ayri' ? [(s.ayriDuzeyler || []).slice().sort()] : [])),
      ka: katilanlar(veri, oturum).map((k) => [k.ogrenci.no, k.ogrenci.ad, k.ogrenci.sube, k.sinav.id, k.ogrenci.sabit || null]),
    };
    return hash(JSON.stringify(o));
  }
  function bayatMi(veri, oturum) {
    if (!oturum.yerlesim) return false;
    return imza(veri, oturum) !== oturum.yerlesim.imza;
  }

  // ---------- Komşuluk ağırlığı (sorunlar için) ----------
  function sayiKars(x, y) {
    if (/^\d+$/.test(x) && /^\d+$/.test(y)) {
      const d = Number(x) - Number(y);
      if (d) return d;
    }
    return trSirala(x, y);
  }

  // ---------- Yerleştirme ----------
  function yerlestir(veri, oturum, tohum) {
    if (tohum == null) tohum = Math.floor(Math.random() * 2147483647);
    const rnd = rastgeleUret(tohum);
    const ayar = Object.assign({ siraBasi: 0, doldurma: 'sirayla', oncekindenKacin: false }, oturum.ayar || {});
    const salonlar = salonlarOturum(veri, oturum);
    const siId = new Map(salonlar.map((s, i) => [s.id, i]));

    // koltuklar
    const S = [];
    const salonKoltuk = salonlar.map(() => []);
    const anahtar = new Map();
    salonlar.forEach((sl, si) => {
      for (const k of koltuklar(sl, ayar.siraBasi)) {
        const id = S.length;
        S.push({ si, hucre: k.hucre, koltuk: k.koltuk, satir: k.satir, sutun: k.sutun, yerNo: k.yerNo, kap: sl.hucreler[k.hucre] });
        salonKoltuk[si].push(id);
        anahtar.set(si + '|' + k.satir + '|' + k.sutun + '|' + k.koltuk, id);
      }
    });
    // komşuluklar (düz dizi: [komşu, ağırlık, komşu, ağırlık...])
    const nb = S.map(() => []);
    const bagla = (i, j, w) => { nb[i].push(j, w); nb[j].push(i, w); };
    S.forEach((s, i) => {
      for (let k2 = s.koltuk + 1; k2 < s.kap; k2++) {
        const j = anahtar.get(s.si + '|' + s.satir + '|' + s.sutun + '|' + k2);
        if (j != null) bagla(i, j, k2 - s.koltuk === 1 ? 100 : 40);
      }
      if (s.koltuk === s.kap - 1) {
        const j = anahtar.get(s.si + '|' + s.satir + '|' + (s.sutun + 1) + '|0');
        if (j != null) bagla(i, j, 20);
      }
      for (let k2 = 0; k2 < 3; k2++) {
        const j = anahtar.get(s.si + '|' + (s.satir + 1) + '|' + s.sutun + '|' + k2);
        if (j != null) bagla(i, j, k2 === s.koltuk ? 30 : 10);
      }
    });

    // öğrenciler
    const kat = katilanlar(veri, oturum);
    const P = kat.map((k) => ({ ogr: k.ogrenci, sinav: k.sinav, kural: k.sinav.kural || 'karma', sube: subeDuzelt(k.ogrenci.sube) }));
    const nP = P.length;
    const grupId = new Map();
    const grupBilgi = [];
    const grup = new Int32Array(nP);
    P.forEach((p, i) => {
      const a = p.sinav.id + '|' + p.sube;
      if (!grupId.has(a)) { grupId.set(a, grupBilgi.length); grupBilgi.push({ sinavId: p.sinav.id, sube: p.sube, duzey: duzey(p.sube), capraz: p.kural === 'capraz' }); }
      grup[i] = grupId.get(a);
    });
    const G = grupBilgi.length;
    const tekSinav = new Set(P.map((p) => p.sinav.id)).size <= 1;
    const simG = new Float64Array(G * G);
    for (let a = 0; a < G; a++) {
      for (let b = 0; b < G; b++) {
        const x = grupBilgi[a], y = grupBilgi[b];
        let v;
        if (tekSinav || x.sinavId === y.sinavId) v = x.sube === y.sube ? 1 : (tekSinav ? 0 : 0.5);
        else v = x.sube === y.sube ? 0.3 : 0;
        if ((x.capraz || y.capraz) && x.duzey === y.duzey) v = Math.max(v, 0.6);
        simG[a * G + b] = v;
      }
    }
    const kar = new Uint8Array(nP);
    P.forEach((p, i) => { kar[i] = karmaMi(p.kural) ? 1 : 0; });

    const hv = P.map((p) => havuzAdi(p.sinav, p.sube));

    // Önceki sınavlar (oncekindenKacin): kim hangi salonda, sırada, koltukta kaç kez oturmuş
    const nS = salonlar.length, kacin = !!ayar.oncekindenKacin;
    const pozNo = new Map(); // salondan bağımsız konum: hep aynı köşeye düşmesin
    const poz = S.map((s) => { const a = s.satir + '|' + s.sutun + '|' + s.koltuk; if (!pozNo.has(a)) pozNo.set(a, pozNo.size); return pozNo.get(a); });
    const nSatir = salonlar.reduce((m, s) => Math.max(m, s.satir), 0);
    const salonSay = new Float32Array(nP * nS), salonEnAz = new Float32Array(nP);
    const yerSay = new Uint8Array(kacin ? nP * S.length : 0), pozSay = new Uint8Array(kacin ? nP * pozNo.size : 0), satirSay = new Uint8Array(nP * nSatir);
    if (kacin) {
      const g = gecmis(veri, oturum);
      P.forEach((p, i) => {
        for (const y of g.get(p.ogr.no) || []) {
          const a = y.satir + '|' + y.sutun + '|' + y.koltuk, si = siId.get(y.salonId);
          if (y.satir < nSatir) satirSay[i * nSatir + y.satir]++;
          if (pozNo.has(a)) pozSay[i * pozNo.size + pozNo.get(a)]++;
          if (si == null) continue;
          salonSay[i * nS + si] += y.son ? 1.5 : 1; // eşitlikte en son oturduğu salon daha kötü
          const id = anahtar.get(si + '|' + a);
          if (id != null) yerSay[i * S.length + id]++;
        }
      });
    }
    // Toplamı 10'u geçmez: iki kişinin geçmişi, bir yan yana şube çiftinden (en az 20) hep ucuz kalır.
    const gecmisCeza = (p, seat) => {
      if (!kacin || P[p].kural === 'liste') return 0;
      let c = (yerSay[p * S.length + seat] ? 1 : 0) + (pozSay[p * pozNo.size + poz[seat]] ? 0.5 : 0) + 0.1 * Math.min(3, satirSay[p * nSatir + S[seat].satir]);
      const f = salonSay[p * nS + S[seat].si] - salonEnAz[p];
      if (P[p].kural !== 'sinif' && f > 0) c += 6.5 * Math.min(1, f) + 0.5 * Math.min(3, f);
      return c;
    };
    // aday koltuklardan geçmişe göre en iyisi (eşitlerde ilk); adaylar karışık gelmeli
    const enIyi = (p, koltuklar) => {
      let n = 0;
      if (kacin) for (let k = 1; k < koltuklar.length; k++) if (gecmisCeza(p, koltuklar[k]) < gecmisCeza(p, koltuklar[n])) n = k;
      return n;
    };
    const maliyet = (p, seat) => {
      let c = gecmisCeza(p, seat);
      const l = nb[seat];
      const kp = kar[p], gp = grup[p] * G;
      for (let x = 0; x < l.length; x += 2) {
        const q = dolu[l[x]];
        if (q >= 0 && q !== p && (kp | kar[q])) c += l[x + 1] * simG[gp + grup[q]];
      }
      return c;
    };

    // durum
    const dolu = new Int32Array(S.length).fill(-1);
    const konum = new Int32Array(nP).fill(-1);
    const durum = new Uint8Array(nP); // 0 bekliyor, 1 yerleşti, 2 açıkta
    const sabitMi = new Uint8Array(nP);
    const kilit = new Int32Array(nP).fill(-1);
    const acikta = [];
    const uyarilar = [];
    const yerlestirKoy = (p, seat) => { dolu[seat] = p; konum[p] = seat; durum[p] = 1; };
    const acigaAl = (p, neden) => {
      durum[p] = 2;
      acikta.push({ no: P[p].ogr.no, ad: P[p].ogr.ad, sube: P[p].ogr.sube, sinavId: P[p].sinav.id, neden });
    };
    const serbestler = (si) => salonKoltuk[si].filter((i) => dolu[i] < 0);

    // 1) sabitler
    const yerSabitleri = [], onSabitleri = [];
    P.forEach((p, i) => {
      const sb = p.ogr.sabit;
      if (!sb || !sb.tip) return;
      if (sb.tip === 'yer') yerSabitleri.push(i);
      else if (sb.tip === 'on') onSabitleri.push(i);
      else if (sb.tip === 'salon') {
        if (siId.has(sb.salonId)) kilit[i] = siId.get(sb.salonId);
        else uyarilar.push(p.ogr.ad + ': sabitlenen salon bu sınavda seçili değil, normal yerleştirildi.');
      }
    });
    const yerAnahtar = (i) => {
      const sb = P[i].ogr.sabit;
      const si = siId.get(sb.salonId);
      if (si == null) return null;
      const sl = salonlar[si];
      return { si, r: Math.floor(sb.hucre / sl.sutun), c: sb.hucre % sl.sutun, k: sb.koltuk };
    };
    const ikinciTur = [];
    for (const i of yerSabitleri) {
      const a = yerAnahtar(i);
      if (!a) { uyarilar.push(P[i].ogr.ad + ': sabitlenen salon bu sınavda seçili değil, normal yerleştirildi.'); continue; }
      const id = anahtar.get(a.si + '|' + a.r + '|' + a.c + '|' + a.k);
      if (id != null && dolu[id] < 0) { yerlestirKoy(i, id); sabitMi[i] = 1; }
      else ikinciTur.push(i);
    }
    for (const i of ikinciTur) {
      const a = yerAnahtar(i);
      let en = -1, ed = Infinity;
      for (const j of salonKoltuk[a.si]) {
        if (dolu[j] >= 0) continue;
        const s = S[j];
        const d = Math.abs(s.satir - a.r) * 1000 + Math.abs(s.sutun - a.c) * 50 + Math.abs(s.koltuk - a.k);
        if (d < ed) { ed = d; en = j; }
      }
      if (en < 0) { uyarilar.push(P[i].ogr.ad + ': sabitlenen salonda boş yer kalmadı, normal yerleştirildi.'); continue; }
      yerlestirKoy(i, en); sabitMi[i] = 1;
      if (S[en].hucre !== P[i].ogr.sabit.hucre) uyarilar.push(P[i].ogr.ad + ': sabitlenen yer kullanılamadığı için en yakın boş yere (' + salonlar[S[en].si].ad + ', yer ' + S[en].yerNo + ') konuldu.');
    }
    for (const i of onSabitleri) {
      const sb = P[i].ogr.sabit;
      const izinli = sb.salonId && siId.has(sb.salonId) ? [siId.get(sb.salonId)] : salonlar.map((_, k) => k);
      let enOn = Infinity, aday = [];
      for (const si of izinli) {
        for (const j of salonKoltuk[si]) {
          if (dolu[j] >= 0) continue;
          if (S[j].satir < enOn) { enOn = S[j].satir; aday = [j]; }
          else if (S[j].satir === enOn) aday.push(j);
        }
      }
      if (!aday.length) { uyarilar.push(P[i].ogr.ad + ': ön sıra için boş yer kalmadı, normal yerleştirildi.'); continue; }
      yerlestirKoy(i, aday[Math.floor(rnd() * aday.length)]); sabitMi[i] = 1;
    }

    // salon kilitli öğrenciler için yer ayır (liste önce yer kaplamasın)
    const ayrilan = salonlar.map(() => 0);
    P.forEach((p, i) => { if (durum[i] === 0 && kilit[i] >= 0 && p.kural !== 'sinif') ayrilan[kilit[i]]++; });

    // 2) sınıfına göre
    const sinifGrup = new Map();
    P.forEach((p, i) => {
      if (durum[i] !== 0 || p.kural !== 'sinif') return;
      const a = kilit[i] >= 0 ? 'k' + kilit[i] : 's' + p.sube;
      if (!sinifGrup.has(a)) sinifGrup.set(a, []);
      sinifGrup.get(a).push(i);
    });
    for (const uyeler of sinifGrup.values()) {
      const ilk = uyeler[0];
      const adaySalonlar = kilit[ilk] >= 0 ? [kilit[ilk]]
        : salonlar.map((s, k) => k).filter((k) => salonlar[k].sube && subeDuzelt(salonlar[k].sube) === P[ilk].sube);
      if (!adaySalonlar.length) {
        for (const p of uyeler) acigaAl(p, P[p].sube + ' şubesi için salon seçilmemiş.');
        continue;
      }
      let havuz = [];
      for (const si of adaySalonlar) havuz = havuz.concat(serbestler(si));
      karistir(havuz, rnd);
      karistir(uyeler, rnd);
      for (const p of uyeler) {
        if (!havuz.length) { acigaAl(p, 'Şubenin salonunda yer kalmadı.'); continue; }
        const n = enIyi(p, havuz);
        yerlestirKoy(p, havuz[n]);
        havuz.splice(n, 1);
      }
    }

    // 3) liste
    const hedefler = (kalanYer, m, doldurma) => {
      const T = kalanYer.map(() => 0);
      const toplam = kalanYer.reduce((a, b) => a + b, 0);
      m = Math.min(m, toplam);
      if (doldurma === 'esit' && toplam > 0) {
        const kesir = [];
        let dagit = 0;
        kalanYer.forEach((f, s) => {
          const x = m * f / toplam;
          T[s] = Math.floor(x); dagit += T[s];
          kesir.push([x - T[s], s]);
        });
        kesir.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
        for (let k = 0; dagit < m; k = (k + 1) % kesir.length) {
          const s = kesir[k][1];
          if (T[s] < kalanYer[s]) { T[s]++; dagit++; }
        }
      } else {
        let kalan = m;
        kalanYer.forEach((f, s) => { T[s] = Math.min(f, kalan); kalan -= T[s]; });
      }
      return T;
    };
    // Havuzları (ortak + ayrı oturan düzeyler) salonlara böler → T[havuz][salon] kişi sayısı.
    // Her salon tek havuza verilir; salon yetmezse artanlar olabildiğince az salonda başka havuzla paylaşır.
    const havuzPlani = (kisi, yer, puan) => {
      const B = kisi.length;
      if (B === 1) return [hedefler(yer, kisi[0], ayar.doldurma)];
      const buyukten = kisi.map((_, b) => b).sort((a, b) => kisi[b] - kisi[a]);
      let en = null;
      for (let dene = 0; dene < 200 && !(en && en.eksik === 0); dene++) {
        const sahip = yer.map(() => -1), kap = kisi.map(() => 0);
        for (const b of dene ? karistir(buyukten.slice(), rnd) : buyukten) {
          while (kap[b] < kisi[b]) {
            const bos = yer.map((_, s) => s).filter((s) => sahip[s] < 0 && yer[s] > 0);
            if (!bos.length) break;
            const gerek = kisi[b] - kap[b];
            const sigar = (s) => (yer[s] >= gerek ? 1 : 0);
            // önce uygun salon; sonra kalanı alan en küçük, yoksa en büyük
            if (dene) karistir(bos, rnd);
            bos.sort((x, y) => (dene ? 0 : puan(b, y) - puan(b, x)) || sigar(y) - sigar(x) || (sigar(x) ? yer[x] - yer[y] : dene ? 0 : yer[y] - yer[x]));
            sahip[bos[0]] = b; kap[b] += yer[bos[0]];
          }
        }
        const eksik = kisi.reduce((t, n, b) => t + Math.max(0, n - kap[b]), 0);
        if (!en || eksik < en.eksik) en = { sahip, kap, eksik };
      }
      const { sahip, kap } = en;
      if (!en.eksik && ayar.doldurma === 'esit') {
        yer.forEach((y, s) => {
          if (sahip[s] >= 0 || y <= 0) return;
          let b = 0;
          for (let k = 1; k < B; k++) if (kisi[k] * kap[b] > kisi[b] * kap[k]) b = k;
          sahip[s] = b; kap[b] += y;
        });
      }
      const T = kisi.map(() => yer.map(() => 0));
      const kalanY = yer.slice(), kendi = kisi.map((n, b) => Math.min(n, kap[b]));
      const pay = kap.map((k, b) => k - kendi[b]);
      kisi.forEach((n, b) => {
        let e = n - kendi[b];
        while (e > 0) {
          let s = -1;
          const al = (x) => (sahip[x] < 0 || sahip[x] === b ? 0 : Math.min(e, pay[sahip[x]], kalanY[x]));
          for (let x = 0; x < yer.length; x++) if (al(x) > 0 && (s < 0 || al(x) > al(s))) s = x;
          if (s < 0) break;
          const m = al(s);
          T[b][s] += m; kalanY[s] -= m; pay[sahip[s]] -= m; e -= m;
        }
      });
      kendi.forEach((n, b) => {
        hedefler(kalanY.map((y, s) => (sahip[s] === b ? y : 0)), n, ayar.doldurma).forEach((m, s) => { T[b][s] += m; });
      });
      return T;
    };
    for (const sv of oturum.sinavlar || []) {
      if (sv.kural !== 'liste') continue;
      const uyeler = [];
      P.forEach((p, i) => { if (durum[i] === 0 && p.sinav === sv) uyeler.push(i); });
      if (!uyeler.length) continue;
      const kars = sv.listeSira === 'ad'
        ? (a, b) => trSirala(P[a].ogr.ad, P[b].ogr.ad) || sayiKars(P[a].ogr.no, P[b].ogr.no)
        : (a, b) => sayiKars(P[a].ogr.no, P[b].ogr.no) || trSirala(P[a].ogr.ad, P[b].ogr.ad);
      uyeler.sort(kars);
      const serbest = [];
      const normal = [];
      for (const p of uyeler) {
        if (kilit[p] >= 0) {
          const f = serbestler(kilit[p]);
          ayrilan[kilit[p]]--;
          if (f.length) yerlestirKoy(p, f[0]); else acigaAl(p, 'Salonda yer kalmadı.');
        } else normal.push(p);
      }
      const bos = salonlar.map((_, si) => {
        const f = serbestler(si);
        return f.slice(0, Math.max(0, f.length - ayrilan[si]));
      });
      const T = hedefler(bos.map((f) => f.length), normal.length, ayar.doldurma);
      let n = 0;
      bos.forEach((f, si) => { for (let k = 0; k < T[si] && n < normal.length; k++) yerlestirKoy(normal[n++], f[k]); });
      for (; n < normal.length; n++) acigaAl(normal[n], 'Salonlarda yer kalmadı.');
    }

    // 4) karma + rastgele
    const havuz = [];
    P.forEach((p, i) => { if (durum[i] === 0) havuz.push(i); });
    if (havuz.length) {
      const serbest = salonlar.map((_, si) => serbestler(si));
      const zorunlu = salonlar.map(() => []);
      let serbestHavuz = [];
      for (const p of havuz) { if (kilit[p] >= 0) zorunlu[kilit[p]].push(p); else serbestHavuz.push(p); }
      zorunlu.forEach((z, si) => { while (z.length > serbest[si].length) acigaAl(z.pop(), 'Salonda yer kalmadı.'); });
      const kalanYer = serbest.map((f, si) => f.length - zorunlu[si].length);
      const toplamYer = kalanYer.reduce((a, b) => a + b, 0);
      karistir(serbestHavuz, rnd);
      while (serbestHavuz.length > toplamYer) acigaAl(serbestHavuz.pop(), 'Salonlarda yer kalmadı.');
      const havuzlar = [...new Set(serbestHavuz.map((p) => hv[p]))];
      const puan = (b, s) => {
        const sube = salonlar[s].sube;
        let c = 0;
        if (sube) { const d = duzey(sube); c = (havuzlar[b] ? d === havuzlar[b] : !havuzlar.includes(d)) ? 1 : 0; }
        for (const p of zorunlu[s].concat(salonKoltuk[s].map((i) => dolu[i]).filter((q) => q >= 0))) c += hv[p] === havuzlar[b] ? 0.1 : -0.1;
        if (kacin) { // havuz da hep aynı salonlarda kalmasın
          const uye = serbestHavuz.filter((p) => hv[p] === havuzlar[b]);
          c -= Math.round(8 * uye.reduce((t, p) => t + salonSay[p * nS + s], 0) / uye.length) / 2;
        }
        return c;
      };
      const puanlar = havuzlar.length > 1 ? havuzlar.map((_, b) => salonlar.map((_, s) => puan(b, s))) : null;
      const T = havuzPlani(havuzlar.map((a) => serbestHavuz.filter((p) => hv[p] === a).length), kalanYer, (b, s) => puanlar[b][s]);

      const salonOf = new Int32Array(nP).fill(-1);
      zorunlu.forEach((z, si) => { for (const p of z) salonOf[p] = si; });
      const gruplar = new Map();
      for (const p of serbestHavuz.concat(...zorunlu)) {
        const a = kar[p] ? 'k' + grup[p] : 'r';
        if (!gruplar.has(a)) gruplar.set(a, []);
        gruplar.get(a).push(p);
      }
      const gl = [...gruplar.values()].sort((a, b) => b.length - a.length);
      const kalan = T.map((x) => x.slice());
      for (const g of gl) {
        for (const p of g) {
          if (salonOf[p] >= 0) continue;
          const b = havuzlar.indexOf(hv[p]), kb = kalan[b];
          let en = -1, er = -1;
          for (let s = 0; s < kb.length; s++) {
            if (kb[s] <= 0) continue;
            const r = kb[s] / T[b][s];
            if (r > er) { er = r; en = s; }
          }
          salonOf[p] = en;
          kb[en]--;
        }
        if (!kacin) continue;
        // Şubenin salonlara dağılımı aynı kalır; içindekiler, az gittikleri salona düşecek biçimde değiş tokuş edilir.
        const uye = g.filter((p) => kilit[p] < 0), b = havuzlar.indexOf(hv[g[0]]);
        const kare = (p, s) => salonSay[p * nS + s] * salonSay[p * nS + s];
        for (let degisti = true, tur = 0; degisti && tur < 30; tur++) {
          degisti = false;
          for (let x = 0; x < uye.length; x++) for (let y = x + 1; y < uye.length; y++) {
            const p = uye[x], q = uye[y], sp = salonOf[p], sq = salonOf[q];
            if (sp !== sq && kare(p, sq) + kare(q, sp) < kare(p, sp) + kare(q, sq)) { salonOf[p] = sq; salonOf[q] = sp; degisti = true; }
          }
        }
        for (const p of uye) {
          let m = Infinity;
          for (let s = 0; s < nS; s++) if (T[b][s] > 0) m = Math.min(m, salonSay[p * nS + s]);
          salonEnAz[p] = m;
        }
      }

      const bosL = serbest.map((f) => f.slice());
      const al = (s, n) => { const v = bosL[s][n]; bosL[s][n] = bosL[s][bosL[s].length - 1]; bosL[s].pop(); return v; };
      // rastgeleler
      const rast = havuz.filter((p) => durum[p] === 0 && P[p].kural === 'rastgele');
      karistir(rast, rnd);
      for (const p of rast) {
        const s = salonOf[p];
        yerlestirKoy(p, al(s, kacin ? enIyi(p, karistir(bosL[s], rnd)) : Math.floor(rnd() * bosL[s].length)));
      }
      // karmalar: dengeli sıralı açgözlü
      const sirali = [];
      for (const g of gl) {
        if (!kar[g[0]]) continue;
        g.forEach((p, j) => sirali.push([(j + rnd()) / g.length, p]));
      }
      for (const [, p] of sirali.sort((a, b) => a[0] - b[0])) {
        const s = salonOf[p];
        const liste = bosL[s];
        let enC = Infinity, en = [];
        for (let n = 0; n < liste.length; n++) {
          const c = maliyet(p, liste[n]);
          if (c < enC) { enC = c; en = [n]; } else if (c === enC) en.push(n);
        }
        yerlestirKoy(p, al(s, en[Math.floor(rnd() * en.length)]));
      }
      // forced olanlar (zorunlu) karma/rastgele yukarıdaki gruplara girmediyse yerleştir
      for (const p of havuz) {
        if (durum[p] !== 0) continue;
        const s = salonOf[p];
        if (s < 0 || !bosL[s].length) { acigaAl(p, 'Salonda yer kalmadı.'); continue; }
        yerlestirKoy(p, al(s, 0));
      }

      // tavlama: yalnız karma öğrenciler oynar; salon değişimi aynı havuz içinde
      const M = [];
      for (const p of serbestHavuz.concat(...zorunlu)) if (durum[p] === 1 && kar[p]) M.push(p);
      if (M.length) {
        const oyna = new Uint8Array(nP);
        for (const p of M) oyna[p] = 1;
        const adayKume = salonlar.map(() => []);
        const adayHepsi = [];
        S.forEach((s, i) => {
          if (dolu[i] < 0 || oyna[dolu[i]]) { adayKume[s.si].push(i); adayHepsi.push(i); }
        });
        const kotu = () => { let t = 0; for (const p of M) t += maliyet(p, konum[p]); return t; };
        const N = Math.min(500000, 4000 + 700 * M.length);
        const T0 = 30, T1 = 0.5;
        for (let it = 0; it < N; it++) {
          if ((it & 1023) === 0 && kotu() === 0) break;
          const sicak = T0 * Math.pow(T1 / T0, it / N);
          const a = M[Math.floor(rnd() * M.length)];
          const sa = konum[a];
          const ca = maliyet(a, sa);
          if (ca === 0 && rnd() < 0.8) continue;
          const aynisalon = rnd() < 0.7;
          const liste = aynisalon ? adayKume[S[sa].si] : adayHepsi;
          const t = liste[Math.floor(rnd() * liste.length)];
          if (t === sa) continue;
          if (kilit[a] >= 0 && S[t].si !== kilit[a]) continue;
          const b = dolu[t];
          if (b < 0) {
            if (S[t].si !== S[sa].si) continue;
            const delta = maliyet(a, t) - ca;
            if (delta <= 0 || rnd() < Math.exp(-delta / sicak)) { dolu[sa] = -1; dolu[t] = a; konum[a] = t; }
          } else {
            if (kilit[b] >= 0 && S[sa].si !== kilit[b]) continue;
            if (hv[a] !== hv[b] && S[t].si !== S[sa].si) continue;
            const eski = ca + maliyet(b, t);
            dolu[sa] = b; dolu[t] = a; konum[a] = t; konum[b] = sa;
            const yeni = maliyet(a, t) + maliyet(b, sa);
            const delta = yeni - eski;
            if (!(delta <= 0 || rnd() < Math.exp(-delta / sicak))) {
              dolu[sa] = a; dolu[t] = b; konum[a] = sa; konum[b] = t;
            }
          }
        }
      }
    }

    // unutulan olursa sessizce kaybolmasın
    for (let p = 0; p < nP; p++) if (durum[p] === 0) acigaAl(p, 'Yerleştirilemedi.');
    // ayrı oturması istenen düzey başkasıyla aynı salona düştüyse söyle
    for (const a of [...new Set(hv)].filter(Boolean).sort(trSirala)) {
      const karisik = salonlar.filter((_, si) => {
        const ic = salonKoltuk[si].map((i) => dolu[i]).filter((q) => q >= 0);
        return ic.some((q) => hv[q] === a) && ic.some((q) => duzey(P[q].sube) !== a);
      });
      if (karisik.length) uyarilar.push(duzeyYaz(a) + ' şu salonlarda başka sınıflarla birlikte: ' + karisik.map((s) => s.ad).join(', ') + '. Ayrı otursunlar istiyorsan salon ekle.');
    }
    if (acikta.length) uyarilar.push(acikta.length + ' öğrenci yerleştirilemedi, "Yerleşmeyenler" listesine bakın.');

    // çıktı
    const atamalar = [];
    for (let p = 0; p < nP; p++) {
      if (durum[p] !== 1) continue;
      const s = S[konum[p]];
      atamalar.push({
        no: P[p].ogr.no, ad: P[p].ogr.ad, sube: P[p].ogr.sube, sinavId: P[p].sinav.id,
        salonId: salonlar[s.si].id, hucre: s.hucre, koltuk: s.koltuk, yerNo: s.yerNo,
      });
    }
    const salonSira = new Map(salonlar.map((s, i) => [s.id, i]));
    atamalar.sort((a, b) => salonSira.get(a.salonId) - salonSira.get(b.salonId) || a.yerNo - b.yerNo);
    return {
      zaman: new Date().toISOString(), tohum, imza: imza(veri, oturum),
      salonlar: kopya(salonlar), siraBasi: ayar.siraBasi,
      atamalar, acikta, uyarilar, elle: false,
    };
  }

  // ---------- Sorunlar ----------
  function sorunlar(yerlesim, oturum) {
    const kural = new Map((oturum.sinavlar || []).map((s) => [s.id, s.kural || 'karma']));
    const sl = new Map(yerlesim.salonlar.map((s) => [s.id, s]));
    const harita = new Map();
    const konumBul = (a) => {
      const s = sl.get(a.salonId);
      return { s, r: Math.floor(a.hucre / s.sutun), c: a.hucre % s.sutun, kap: s.hucreler[a.hucre] };
    };
    for (const a of yerlesim.atamalar) {
      const k = konumBul(a);
      harita.set(a.salonId + '|' + k.r + '|' + k.c + '|' + a.koltuk, a);
    }
    const sonuc = { ayniSira: 0, yanSira: 0, onArka: 0, ayniDuzey: 0, kisiler: [] };
    const kisi = new Set();
    const say = (a, b, alan) => {
      if (!b) return;
      const ka = kural.get(a.sinavId), kb = kural.get(b.sinavId);
      // yan yana aynı düzey: yalnız "farklı sınıflar" kuralında sayılır
      if (alan !== 'onArka' && (ka === 'capraz' || kb === 'capraz') && duzey(a.sube) === duzey(b.sube)) sonuc.ayniDuzey++;
      if (a.sinavId !== b.sinavId || subeDuzelt(a.sube) !== subeDuzelt(b.sube)) return;
      if (!karmaMi(ka) && !karmaMi(kb)) return;
      sonuc[alan]++; kisi.add(a.no); kisi.add(b.no);
    };
    for (const a of yerlesim.atamalar) {
      const k = konumBul(a);
      const on = a.salonId + '|';
      for (let k2 = a.koltuk + 1; k2 < k.kap; k2++) say(a, harita.get(on + k.r + '|' + k.c + '|' + k2), 'ayniSira');
      if (a.koltuk === k.kap - 1) say(a, harita.get(on + k.r + '|' + (k.c + 1) + '|0'), 'yanSira');
      say(a, harita.get(on + (k.r + 1) + '|' + k.c + '|' + a.koltuk), 'onArka');
    }
    sonuc.kisiler = [...kisi].sort(sayiKars);
    return sonuc;
  }

  // ---------- Elle değişiklik ----------
  function ayniYer(x, y) { return x.salonId === y.salonId && x.hucre === y.hucre && x.koltuk === y.koltuk; }
  function yerNoBul(y, h) {
    const sl = y.salonlar.find((s) => s.id === h.salonId);
    if (!sl) return null;
    const k = koltuklar(sl, y.siraBasi).find((x) => x.hucre === h.hucre && x.koltuk === h.koltuk);
    return k ? k.yerNo : null;
  }
  function atamaSirala(y) {
    const sira = new Map(y.salonlar.map((s, i) => [s.id, i]));
    y.atamalar.sort((a, b) => sira.get(a.salonId) - sira.get(b.salonId) || a.yerNo - b.yerNo);
  }
  function yerDegistir(yerlesim, a, b) {
    const n = kopya(yerlesim);
    const fa = n.atamalar.find((x) => ayniYer(x, a));
    const fb = n.atamalar.find((x) => ayniYer(x, b));
    if (ayniYer(a, b) || (!fa && !fb)) return n;
    const na = yerNoBul(n, a), nb = yerNoBul(n, b);
    if (na == null || nb == null) return n;
    if (fa) { fa.salonId = b.salonId; fa.hucre = b.hucre; fa.koltuk = b.koltuk; fa.yerNo = nb; }
    if (fb) { fb.salonId = a.salonId; fb.hucre = a.hucre; fb.koltuk = a.koltuk; fb.yerNo = na; }
    n.elle = true;
    atamaSirala(n);
    return n;
  }
  function aciktanYerlestir(yerlesim, no, hedef) {
    const n = kopya(yerlesim);
    const i = n.acikta.findIndex((x) => x.no === no);
    if (i < 0) return n;
    const yn = yerNoBul(n, hedef);
    if (yn == null || n.atamalar.some((x) => ayniYer(x, hedef))) return n;
    const [k] = n.acikta.splice(i, 1);
    n.atamalar.push({ no: k.no, ad: k.ad, sube: k.sube, sinavId: k.sinavId, salonId: hedef.salonId, hucre: hedef.hucre, koltuk: hedef.koltuk, yerNo: yn });
    n.elle = true;
    atamaSirala(n);
    return n;
  }

  // ---------- Liste okuma ----------
  function kok(s) {
    return s.toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/[^a-z]/g, '');
  }
  const BASLIK = {
    sira: ['sno', 'sirano', 'sira', 'sn'],
    no: ['no', 'okulno', 'numara', 'numarasi', 'ogrencino', 'ogrencinumarasi', 'okulnumarasi', 'ogrno'],
    ad: ['ad', 'adi', 'isim', 'ogrenciadi'],
    soyad: ['soyad', 'soyadi', 'soyisim'],
    cins: ['cinsiyet', 'cinsiyeti', 'cins'],
    adsoyad: ['adsoyad', 'adisoyadi', 'adsoyadi', 'adisoyad', 'ogrenciadsoyad', 'ogrenciadisoyadi', 'isimsoyisim', 'adisoyisim'],
    sinif: ['sinif', 'sinifi', 'sinifduzeyi', 'duzey'],
    sube: ['sube', 'subesi', 'sinifsube', 'sinifsubesi', 'sinifisubesi'],
  };
  function baslikAlani(hucre) {
    const k = kok(hucre);
    if (!k) return null;
    for (const [alan, liste] of Object.entries(BASLIK)) if (liste.includes(k)) return alan;
    return null;
  }
  function subeBenzer(h) { return reKisa.test(h) || reEokul.test(h); }

  function tahmin(satirlar, haric) {
    const sonuc = { no: -1, ad: -1, soyad: -1, sube: -1, sira: -1 };
    let adaylar = satirlar.filter((r) => r.filter((x) => x).length >= 2);
    if (!adaylar.length) adaylar = satirlar.filter((r) => r.some((x) => x));
    const nc = adaylar.reduce((m, r) => Math.max(m, r.length), 0);
    const sutunlar = [];
    for (let c = 0; c < nc; c++) {
      if (haric.has(c)) continue;
      const degerler = adaylar.map((r) => r[c] || '').filter((x) => x);
      if (!degerler.length) continue;
      const oran = (f) => degerler.filter(f).length / degerler.length;
      sutunlar.push({
        c, degerler,
        sayisal: oran((x) => /^\d+$/.test(x)) >= 0.7,
        subeli: oran(subeBenzer) >= 0.6,
        metinli: oran((x) => /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(x) && !/^\d+$/.test(x)) >= 0.7,
      });
    }
    const sayisaller = sutunlar.filter((s) => s.sayisal);
    const ardisik = (s) => {
      const v = adaylar.map((r) => r[s.c]).filter((x) => /^\d+$/.test(x || '')).map(Number);
      if (v.length < 3) return false;
      let ok = 0;
      for (let i = 1; i < v.length; i++) if (v[i] === v[i - 1] + 1) ok++;
      return ok >= 0.8 * (v.length - 1);
    };
    const siraAdaylari = sayisaller.filter(ardisik);
    if (sayisaller.length > 1 && siraAdaylari.length) sonuc.sira = siraAdaylari[0].c;
    const noAdaylari = sayisaller.filter((s) => s.c !== sonuc.sira);
    const kisa = noAdaylari.find((s) => s.degerler.every((x) => x.length <= 8));
    const noSutun = kisa || noAdaylari[0];
    if (noSutun) sonuc.no = noSutun.c;
    const subeSutun = sutunlar.find((s) => s.subeli && !s.sayisal);
    if (subeSutun) sonuc.sube = subeSutun.c;
    const metinler = sutunlar.filter((s) => s.metinli && !s.subeli && !s.sayisal);
    if (metinler.length) {
      sonuc.ad = metinler[0].c;
      const ikinci = metinler[1];
      if (ikinci) {
        const kelime = (s) => s.degerler.reduce((t, x) => t + x.split(' ').length, 0) / s.degerler.length;
        const benzersiz = new Set(ikinci.degerler.map((x) => x.toLocaleLowerCase('tr'))).size;
        const cinsiyet = ikinci.degerler.every((x) => /^(e|k|erkek|kiz|kız|bay|bayan)$/i.test(x));
        if (!cinsiyet && benzersiz >= Math.min(4, ikinci.degerler.length) && kelime(ikinci) <= 2 && kelime(metinler[0]) <= 2.5) sonuc.soyad = ikinci.c;
      }
    }
    return sonuc;
  }

  // ---------- Excel'den öğrenci listesi ----------
  const reUnvanSube = new RegExp('^(\\d{1,2})\\s*[-\\/. ]?\\s*([' + HARF + ']{1,2})\\s*(şubesi|sınıfı|şube|sınıf)?$', 'i');
  const reEtiketSube = /(?:şube|sube|sınıf|sinif)\s*[:\-]\s*(\S+)/i;
  const reAltBilgi = /toplam|mevcut|müdür|mudur|imza|öğretmen|ogretmen|onay|tarih|sayfa|düzenleyen|başkan|rehber|yazdır|kaşe/i;

  // başlık/unvan satırından şube ("AL - 9. Sınıf / A Şubesi", "Şube: 9/A", "9/A")
  function unvanSubesi(satir) {
    const dolu = [...new Set(satir.filter((x) => x))]; // birleşik başlık hücresi her sütuna yayılmış olabilir
    if (!dolu.length || dolu.length > 3) return '';
    for (const h of dolu) {
      let m = reEokul.exec(h);
      if (m) return subeDuzelt(m[0]);
      m = reEtiketSube.exec(h);
      if (m) { const d = subeDuzelt(m[1]); if (reSubeBicim.test(d)) return d; }
      m = reUnvanSube.exec(h);
      if (m && (dolu.length === 1 || m[3])) return subeDuzelt(m[1] + '/' + m[2]);
    }
    return '';
  }
  function baslikHaritasi(satir) {
    const bul = {};
    satir.forEach((h, c) => { const a = baslikAlani(h); if (a && !(a in bul)) bul[a] = c; });
    const anahtarlar = Object.keys(bul).filter((a) => a !== 'sira' && a !== 'cins');
    if (anahtarlar.length < 2 || !('ad' in bul || 'adsoyad' in bul || 'no' in bul)) return null;
    return {
      no: 'no' in bul ? bul.no : -1,
      ad: 'adsoyad' in bul ? bul.adsoyad : ('ad' in bul ? bul.ad : -1),
      soyad: 'adsoyad' in bul ? -1 : ('soyad' in bul ? bul.soyad : -1),
      // "Sınıf" tek başınaysa şube sütunudur (9/A); ikisi de varsa 12 + A birleştirilir
      sube: 'sube' in bul ? bul.sube : ('sinif' in bul ? bul.sinif : -1),
      sinif: 'sube' in bul && 'sinif' in bul ? bul.sinif : -1,
    };
  }

  // e-Okul raporunun üst yazısından okul adı: "… VALİLİĞİ Merkez / X Lisesi Müdürlüğü …"
  function raporOkulu(liste) {
    for (const sf of liste) for (const r of sf.satirlar.slice(0, 8)) for (const x of r) {
      const m = /\/\s*([^\/]{3,80}?)\s+Müdürlüğü/.exec(x);
      if (m) return m[1];
    }
    return '';
  }
  // Birkaç Excel'i tek listede toplar. dosyalar: [{ad, sayfalar, degisim}]; aynı numara iki dosyadaysa yeni dosyadaki kalır.
  function excelBirlestir(dosyalar) {
    const ogrenciler = [], hatalar = [], okunan = [], gor = new Map();
    let okul = '';
    for (const d of dosyalar.slice().sort((a, b) => b.degisim - a.degisim)) {
      const r = excelListesi(d.sayfalar);
      okul = okul || r.okul;
      for (const h of r.hatalar) hatalar.push(dosyalar.length > 1 ? Object.assign({}, h, { sayfa: d.ad }) : h);
      if (r.ogrenciler.length) okunan.push({ ad: d.ad, sayi: r.ogrenciler.length });
      for (const o of r.ogrenciler) {
        const e = gor.get(o.no);
        if (!e) { gor.set(o.no, { o, dosya: d.ad }); ogrenciler.push(o); } else if (e.o.ad !== o.ad || e.o.sube !== o.sube) {
          hatalar.push({ sayfa: d.ad, satir: 0, metin: o.no + ' ' + o.ad + ' ' + o.sube, neden: 'Bu numara ' + e.dosya + ' dosyasında farklı (' + e.o.ad + ', ' + e.o.sube + '); yeni olan o dosya, o alındı.' });
        }
      }
    }
    return { ogrenciler, hatalar, okunan: okunan.sort((a, b) => trSirala(a.ad, b.ad)), okul };
  }

  // "AYŞE NUR ÇELİK" → "Ayşe Nur Çelik"; karışık yazılmış ada dokunmaz
  function adDuzelt(ad) {
    if (ad !== ad.toLocaleUpperCase('tr') || !/\p{L}{2}/u.test(ad)) return ad;
    return ad.toLocaleLowerCase('tr').replace(/(^|[\s\-'.])(\p{L})/gu, (_, o, h) => o + h.toLocaleUpperCase('tr'));
  }
  function excelListesi(sayfalar) {
    const ogrenciler = [], hatalar = [];
    const gorulen = new Map();
    const liste = [];
    for (const sf of sayfalar || []) {
      const satirlar = (sf.satirlar || []).map((r) => r.map((x) => String(x == null ? '' : x).replace(/\s+/g, ' ').trim()));
      if (satirlar.some((r) => r.some((x) => x))) liste.push({ ad: String(sf.ad || ''), satirlar });
    }
    // 1. geçiş: başlık satırları
    for (const sf of liste) {
      sf.baslik = [];
      sf.satirlar.forEach((r, i) => { const h = baslikHaritasi(r); if (h) sf.baslik.push({ i, sut: h }); });
    }
    // başlık hiçbir sayfada yoksa içerikten tahmin
    if (!liste.some((sf) => sf.baslik.length)) {
      for (const sf of liste) {
        const g = tahmin(sf.satirlar, new Set());
        if (g.no >= 0 && g.ad >= 0) sf.baslik.push({ i: -1, sut: { no: g.no, ad: g.ad, soyad: g.soyad, sube: g.sube } });
      }
    }
    if (!liste.some((sf) => sf.baslik.length)) {
      if (liste.length) hatalar.push({ sayfa: liste[0].ad, satir: 1, metin: '', neden: 'Sütunlar tanınmadı. İlk satıra Okul No, Ad Soyad, Şube yaz.' });
      return { ogrenciler, hatalar, okul: '' };
    }
    for (const sf of liste) {
      const sayfaAdSube = (() => { const d = subeDuzelt(sf.ad); return reSubeBicim.test(d) ? d : ''; })();
      sf.baslik.forEach((b, k) => {
        const rows = sf.satirlar;
        const bas = b.i + 1;
        const son = k + 1 < sf.baslik.length ? sf.baslik[k + 1].i : rows.length;
        const sut = Object.assign({}, b.sut);
        // başlık tanınmayan sütunları içerikten tamamla
        if (sut.no < 0 || sut.ad < 0) {
          const kullanilan = new Set(Object.values(sut).filter((x) => x >= 0));
          const g = tahmin(rows.slice(bas, son), kullanilan);
          if (sut.no < 0) sut.no = g.no;
          if (sut.ad < 0) { sut.ad = g.ad; if (sut.soyad < 0) sut.soyad = g.soyad; }
          if (sut.sube < 0) sut.sube = g.sube;
        }
        if (sut.no < 0 || sut.ad < 0) {
          hatalar.push({ sayfa: sf.ad, satir: Math.max(b.i, 0) + 1, metin: '', neden: 'Sütunlar tanınmadı. İlk satıra Okul No, Ad Soyad, Şube yaz.' });
          return;
        }
        // blok şubesi: başlığın üstündeki unvan satırları
        let blokSube = '';
        const ust = k ? sf.baslik[k - 1].i + 1 : 0;
        const alt = b.i < 0 ? Math.min(rows.length, 6) : b.i;
        for (let r = alt - 1; r >= ust && !blokSube; r--) blokSube = unvanSubesi(rows[r]);
        if (!blokSube) blokSube = sayfaAdSube;

        const gecerliSatir = (r) => {
          const n = (c) => (c >= 0 && c < r.length ? r[c] : '');
          return /\d/.test(n(sut.no)) && /[A-Za-zÇĞİÖŞÜçğıöşü]/.test((n(sut.ad) + ' ' + n(sut.soyad)));
        };
        let sonOgrenci = -1;
        for (let i = bas; i < son; i++) if (gecerliSatir(rows[i])) sonOgrenci = i;
        for (let i = bas; i < son; i++) {
          const r = rows[i];
          if (!r.some((x) => x)) continue;
          const al = (c) => (c >= 0 && c < r.length ? r[c] : '');
          const no = al(sut.no).replace(/^(\d+)[.,]0+$/, '$1');
          const ad = (al(sut.ad) + ' ' + al(sut.soyad)).replace(/\s+/g, ' ').trim();
          const noTamam = /\d/.test(no) && no.length <= 20;
          const adTamam = /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(ad);
          const metin = r.filter((x) => x).join(' | ');
          const hata = (neden) => hatalar.push({ sayfa: sf.ad, satir: i + 1, metin, neden });
          if (!(noTamam && adTamam)) {
            if (reAltBilgi.test(metin)) continue;
            const doluSayi = [al(sut.no), al(sut.ad), al(sut.soyad), al(sut.sube)].filter((x) => x).length;
            if (doluSayi < 2 && i > sonOgrenci) continue; // son öğrenciden sonraki tek hücreli satır: alt bilgi
            if (doluSayi < 1) continue;
            if (adTamam) hata('Okul numarası yok.');
            else if (noTamam) hata('Ad soyad yok.');
            continue;
          }
          let sube = '';
          const ham = al(sut.sube);
          const duzey = sut.sinif >= 0 ? (/^\s*(\d{1,2})/.exec(al(sut.sinif)) || [])[1] : '';
          if (ham) {
            sube = subeDuzelt(duzey && !/^\d/.test(ham) ? duzey + '/' + ham : ham);
            if (!duzey && /^[A-Za-zÇĞİÖŞÜçğıöşü]$/.test(ham) && /^\d/.test(blokSube)) sube = blokSube.split('/')[0] + '/' + ham.toLocaleUpperCase('tr');
          } else sube = blokSube;
          if (!sube) { hata('Şube yok. Şube sütununu doldur ya da sayfa adını 9-A gibi yaz.'); continue; }
          if (gorulen.has(no)) {
            const g = gorulen.get(no);
            hata('Bu numara daha önce geçiyor (' + g.sayfa + ', satır ' + g.satir + ').');
            continue;
          }
          gorulen.set(no, { sayfa: sf.ad, satir: i + 1 });
          ogrenciler.push({ no, ad: adDuzelt(ad), sube, sabit: null });
        }
      });
    }
    return { ogrenciler, hatalar, okul: raporOkulu(liste) };
  }

  function listeBirlestir(mevcut, yeni, tumuyle) {
    const eskiHarita = new Map((mevcut || []).map((o) => [o.no, o]));
    const yeniHarita = new Map((yeni || []).map((o) => [o.no, o]));
    const eklenen = [], guncellenen = [], silinen = [];
    const guncel = (o) => {
      const e = eskiHarita.get(o.no);
      if (!e) return Object.assign({ sabit: null }, kopya(o));
      const g = kopya(e);
      if (e.ad !== o.ad || e.sube !== o.sube) {
        g.ad = o.ad; g.sube = o.sube;
        guncellenen.push({ no: o.no, onceki: kopya(e), yeni: kopya(g) });
      }
      return g;
    };
    let sonuc;
    if (tumuyle) {
      sonuc = (yeni || []).map((o) => { if (!eskiHarita.has(o.no)) eklenen.push(kopya(o)); return guncel(o); });
      for (const e of mevcut || []) if (!yeniHarita.has(e.no)) silinen.push(kopya(e));
    } else {
      sonuc = (mevcut || []).map((e) => (yeniHarita.has(e.no) ? guncel(yeniHarita.get(e.no)) : kopya(e)));
      for (const o of yeni || []) if (!eskiHarita.has(o.no)) { eklenen.push(kopya(o)); sonuc.push(guncel(o)); }
    }
    return { sonuc, eklenen, guncellenen, silinen };
  }

  // ---------- Yedek doğrulama ----------
  function veriDogrula(nesne) {
    const red = (neden) => ({ tamam: false, neden, veri: null });
    if (typeof nesne === 'string') { try { nesne = JSON.parse(nesne); } catch (e) { return red('Dosya okunamadı, yedek dosyası değil.'); } }
    if (!nesne || typeof nesne !== 'object' || Array.isArray(nesne)) return red('Bu dosya bir Sınav Yerleşim yedeği değil.');
    if (nesne.bicim !== 1) return red('Bu dosya bir Sınav Yerleşim yedeği değil ya da başka bir sürümden.');
    const bos = bosVeri();
    const v = kopya(nesne);
    for (const a of ['salonlar', 'ogrenciler', 'turler', 'dersler', 'oturumlar']) {
      if (v[a] == null) v[a] = a === 'turler' || a === 'dersler' ? bos[a] : [];
      else if (!Array.isArray(v[a])) return red('Yedekteki "' + a + '" bölümü bozuk.');
    }
    if (v.kimlikler != null && (typeof v.kimlikler !== 'object' || Array.isArray(v.kimlikler))) delete v.kimlikler;
    v.okul = typeof v.okul === 'string' ? v.okul : '';
    for (const s of v.salonlar) {
      if (!s || typeof s !== 'object' || !s.id || !Array.isArray(s.hucreler) || !(s.satir > 0) || !(s.sutun > 0) || s.hucreler.length !== s.satir * s.sutun) {
        return red('Yedekteki bir salonun düzeni bozuk.');
      }
      s.ad = s.ad == null ? 'Salon' : String(s.ad);
      s.masa = s.masa || 'sol'; s.kapi = s.kapi || 'sag-on'; s.yon = s.yon === 'sutun' ? 'sutun' : 'satir';
      s.baslangic = s.baslangic === 'sag' ? 'sag' : 'sol'; s.sube = s.sube || '';
    }
    const nolar = new Set();
    for (const o of v.ogrenciler) {
      if (!o || typeof o !== 'object' || o.no == null || o.ad == null) return red('Yedekteki bir öğrenci kaydı bozuk.');
      o.no = String(o.no); o.ad = String(o.ad); o.sube = String(o.sube == null ? '' : o.sube);
      if (nolar.has(o.no)) return red('Yedekte aynı okul numarası birden çok kez geçiyor (' + o.no + ').');
      nolar.add(o.no);
      if (o.sabit === undefined) o.sabit = null;
    }
    for (const o of v.oturumlar) {
      if (!o || typeof o !== 'object' || !o.id) return red('Yedekteki bir oturum bozuk.');
      o.salonIds = Array.isArray(o.salonIds) ? o.salonIds : [];
      o.sinavlar = Array.isArray(o.sinavlar) ? o.sinavlar : [];
      o.ayar = Object.assign({ siraBasi: 0, doldurma: 'sirayla', oncekindenKacin: false }, o.ayar || {});
      if (o.yerlesim === undefined) o.yerlesim = null;
      for (const sv of o.sinavlar) {
        sv.subeler = Array.isArray(sv.subeler) ? sv.subeler : [];
        sv.cikarilan = Array.isArray(sv.cikarilan) ? sv.cikarilan.map(String) : [];
        sv.kural = sv.kural || 'karma'; sv.listeSira = sv.listeSira || 'no';
        if (sv.ayriDuzeyler != null) sv.ayriDuzeyler = Array.isArray(sv.ayriDuzeyler) ? sv.ayriDuzeyler.map(String) : [];
      }
    }
    return { tamam: true, neden: '', veri: v };
  }

  // ---------- Excel sayfaları ----------
  // zaman: alt başlıkta görünecek tarih/saat yazısı
  function excelSayfalari(veri, oturum, zaman) {
    const y = oturum.yerlesim;
    if (!y) return [];
    const sinavlar = (oturum.sinavlar || []).map((s) => s.ad || '').filter(Boolean).join(' + ');
    const alt = [veri.okul, zaman || oturum.tarih + ' ' + oturum.saat].filter(Boolean).join(' · ');
    const ust = (ad, kisi) => [[ad ? ad + ' · ' + sinavlar : sinavlar], [alt + ' · ' + kisi + ' öğrenci']];
    const sinavAd = new Map((oturum.sinavlar || []).map((s) => [s.id, s.ad || '']));
    const salonAd = new Map(y.salonlar.map((s) => [s.id, s.ad]));
    const sayfalar = [];
    const tum = y.atamalar.slice().sort((a, b) => trSirala(subeDuzelt(a.sube), subeDuzelt(b.sube)) || sayiKars(a.no, b.no));
    sayfalar.push({
      ad: 'Tüm liste', genislikler: [10, 12, 32, 26, 20, 9], baslikSatiri: 2, rapor: true, orta: [0, 1, 5],
      satirlar: ust('', tum.length).concat([['Şube', 'No', 'Ad Soyad', 'Sınav', 'Salon', 'Yer']],
        tum.map((a) => [a.sube, a.no, a.ad, sinavAd.get(a.sinavId) || '', salonAd.get(a.salonId) || '', a.yerNo])),
    });
    if (y.acikta && y.acikta.length) {
      sayfalar.push({
        ad: 'Yerleşmeyenler', genislikler: [12, 32, 10, 26, 42], baslikSatiri: 2, rapor: true, orta: [0, 2],
        satirlar: ust('Yerleşmeyenler', y.acikta.length).concat([['No', 'Ad Soyad', 'Şube', 'Sınav', 'Neden']],
          y.acikta.map((a) => [a.no, a.ad, a.sube, sinavAd.get(a.sinavId) || '', a.neden])),
      });
    }
    return sayfalar;
  }

  globalThis.Motor = {
    bosVeri, kimlik, trSirala, subeDuzelt, duzey, karmaMi, havuzAdi, subeler, yeniSalon, salonCogalt, boyutlandir,
    koltuklar, kapasite, katilanlar, sayac, denetle, gecmis, tekrarlar, yerlestir, sorunlar,
    yerDegistir, aciktanYerlestir, bayatMi, imza, excelListesi, excelBirlestir, listeBirlestir,
    bitis, oturumBitis, veriDogrula, excelSayfalari,
  };
})();
