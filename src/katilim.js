/* Yoklama + optik: okunan kâğıdı kayda işler, kim girdi kim girmedi, Okulizyon/optik okuyucu dosyası. DOM yok; globalThis.Katilim.
   oturum.baski[salonId][özet] = {salon, siraBasi, yerler: [[hucre, koltuk, no]]}   basılan her krokinin fotoğrafı
   oturum.yoklama = {salon: {id: {zaman, onay, yok, belirsiz}}, kisi: {no: {d: 'var'|'yok'|'belirsiz', el?}}}
   oturum.formlar[özet] = {sinavId, sik, bolumler}, oturum.optik[no] = {sinavId, k, c: [bölüm cevapları], s: şüpheli sayısı, z} */
(function () {
  'use strict';
  const M = globalThis.Motor, K = globalThis.Kagit;
  function hata(kod, ileti) { const e = new Error(ileti); e.kod = kod; return e; }
  const simdi = () => new Date().toISOString();

  function baskiKaydet(oturum, salon, siraBasi, atamalar) {
    const o = K.oturmaOzeti(atamalar);
    const b = ((oturum.baski = oturum.baski || {})[salon.id] = oturum.baski[salon.id] || {});
    if (!b[o]) {
      b[o] = { salon: { id: salon.id, ad: salon.ad, satir: salon.satir, sutun: salon.sutun, hucreler: salon.hucreler, yon: salon.yon, baslangic: salon.baslangic }, siraBasi: siraBasi || 0, yerler: atamalar.map((a) => [a.hucre, a.koltuk, a.no]), z: simdi() };
      const eski = Object.keys(b).sort((x, y) => (b[x].z < b[y].z ? -1 : 1));
      while (eski.length > 5) delete b[eski.shift()];
    }
    return o;
  }
  // sayfada: bir A4'e kaç form basılıyor (küçük formun düzeni ayrıdır)
  function formKaydet(oturum, sinav, sayfada) {
    const f = Object.assign({}, sinav.form, sayfada > 1 ? { sayfada } : null), o = K.formOzeti(f);
    (oturum.formlar = oturum.formlar || {})[o] = Object.assign({ sinavId: sinav.id, sik: f.sik, bolumler: f.bolumler }, sayfada > 1 ? { sayfada } : null);
    return o;
  }

  const oturumBul = (veri, kod) => {
    const o = (veri.oturumlar || []).find((x) => x.id === kod.oturum);
    if (!o) throw hata('SINAV_YOK', 'Bu kâğıdın sınavı bu kayıtta yok.');
    return o;
  };
  // k: Okuyucu.bul sonucu. → {tur, oturum, baslik, yok, belirsiz, onay}
  // okuma: işçinin (isci.js) önceden yaptığı okuma; yoksa burada okunur
  function yoklamaIsle(veri, k, okuma) {
    const o = oturumBul(veri, k.kod), b = ((o.baski || {})[k.kod.salon] || {})[k.kod.ozet];
    if (!b) throw hata('ESKI_KAGIT', 'Bu yoklama kâğıdı eski bir yerleşimden kalma. Krokiyi yeniden yazdır.');
    const r = okuma || globalThis.Okuyucu.yoklamaOku(k, b.salon, M.koltuklar(b.salon, b.siraBasi));
    const kim = new Map(b.yerler.map((y) => [y[0] + ':' + y[1], y[2]]));
    const y = (o.yoklama = o.yoklama || { salon: {}, kisi: {} });
    const say = { yok: 0, belirsiz: 0, var: 0 };
    for (const x of r.yerler) {
      const no = kim.get(x.hucre + ':' + x.koltuk);
      if (!no) continue;
      const d = x.durum === 'isaretli' ? 'yok' : x.durum === 'belirsiz' ? 'belirsiz' : 'var';
      say[d]++;
      if (!(y.kisi[no] && y.kisi[no].el)) y.kisi[no] = { d };
    }
    y.salon[k.kod.salon] = { zaman: simdi(), onay: r.onay !== 'bos', yok: say.yok, belirsiz: say.belirsiz };
    return { tur: 'yoklama', oturum: o, baslik: b.salon.ad, yok: say.yok, belirsiz: say.belirsiz, onay: r.onay !== 'bos' };
  }
  // no verilirse (yedek formda elle seçilen öğrenci) o kullanılır
  function optikIsle(veri, k, no, okuma) {
    const o = oturumBul(veri, k.kod), f = (o.formlar || {})[k.kod.form];
    if (!f) throw hata('ESKI_KAGIT', 'Bu optik formun düzeni kayıtta yok. Formu yeniden yazdır.');
    const r = okuma || globalThis.Okuyucu.optikOku(k, f, !k.kod.no);
    const n = no || k.kod.no || r.no;
    const og = (veri.ogrenciler || []).find((x) => x.no === n);
    if (!og) throw Object.assign(hata('OGRENCI_YOK', n ? n + ' numaralı öğrenci listede yok.' : 'Formda öğrenci numarası okunamadı.'), { okunan: n });
    (o.optik = o.optik || {})[n] = { sinavId: f.sinavId, k: r.kitapcik, c: r.cevaplar, s: r.supheli.length, q: r.supheli.map((x) => [x.bolum, x.no - 1]), z: simdi() };
    return { tur: 'optik', oturum: o, baslik: og.ad + ' · ' + og.sube, supheli: r.supheli.length, no: n, bos: r.cevaplar.join('').split(' ').length - 1 };
  }

  // İşçiye verilecek okuma işi: bu kâğıtta neye bakılacak (kâğıt bu kayıtta yoksa null)
  function okumaIsi(veri, kod) {
    const o = (veri.oturumlar || []).find((x) => x.id === kod.oturum);
    if (!o) return null;
    if (kod.tur === 'yoklama') { const b = ((o.baski || {})[kod.salon] || {})[kod.ozet]; return b ? { tur: 'yoklama', salon: b.salon, koltuklar: M.koltuklar(b.salon, b.siraBasi) } : null; }
    const f = (o.formlar || {})[kod.form];
    return f ? { tur: 'optik', form: f, yedek: !kod.no } : null;
  }

  // ---------- kim girdi kim girmedi ----------
  // → [{no, ad, sube, sinavId, salon, yerNo, durum, neden, optik}], durum: girdi | girmedi | belirsiz | bekliyor
  function liste(veri, oturum) {
    const y = oturum.yerlesim;
    if (!y) return [];
    const salonAd = new Map(y.salonlar.map((s) => [s.id, s.ad]));
    const yk = oturum.yoklama || { salon: {}, kisi: {} }, op = oturum.optik || {};
    // optiği olmayan ancak kendi salonunun optikleri okunduysa "girmedi" sayılır; tarama sürerken yanıltmasın
    const optikli = new Set(y.atamalar.filter((a) => op[a.no]).map((a) => a.sinavId + '|' + (salonAd.get(a.salonId) || '')));
    const kisi = (a, salon, yerNo) => {
      const k = yk.kisi[a.no], f = op[a.no];
      let durum = 'bekliyor', neden = '';
      if (k && k.el) { durum = k.d === 'yok' ? 'girmedi' : 'girdi'; neden = 'elle'; }
      else if (k && k.d === 'yok') { durum = f ? 'belirsiz' : 'girmedi'; neden = f ? 'Yoklamada yok yazıyor ama optiği var' : 'yoklama'; }
      else if (f) { durum = 'girdi'; neden = 'optik'; }
      else if (k && k.d === 'belirsiz') { durum = 'belirsiz'; neden = 'Kutudaki işaret net değil'; }
      else if (optikli.has(a.sinavId + '|' + salon)) { durum = k ? 'belirsiz' : 'girmedi'; neden = k ? 'Yoklamada var ama optiği okunmadı' : 'optiği yok'; }
      else if (k) { durum = 'girdi'; neden = 'yoklama'; }
      return { no: a.no, ad: a.ad, sube: a.sube, sinavId: a.sinavId, salon, yerNo, durum, neden, optik: f || null };
    };
    const l = y.atamalar.map((a) => kisi(a, salonAd.get(a.salonId) || '', a.yerNo)).concat((y.acikta || []).map((a) => kisi(a, '', '')));
    // bak: hocanın bakması gerekenler (yoklama çelişkisi, emin olunamayan soru, okunamayan kitapçık). Kitapçık, sınavda başkaları işaretlediyse aranır
    const kitapcikli = new Set(l.filter((x) => x.optik && x.optik.k).map((x) => x.optik.sinavId || x.sinavId));
    for (const x of l) {
      x.bak = x.durum === 'belirsiz' ? [x.neden] : []; if (!x.optik) continue;
      if (x.optik.s) x.bak.push(x.optik.s + ' soruya bak'); x.kitapsiz = !x.optik.k && kitapcikli.has(x.optik.sinavId || x.sinavId); if (x.kitapsiz) x.bak.push('Kitapçık türü okunmadı');
    }
    return l;
  }
  function ozet(l) {
    const r = { girdi: 0, girmedi: 0, belirsiz: 0, bekliyor: 0, optik: 0, bak: 0 };
    for (const x of l) { r[x.durum]++; if (x.optik) r.optik++; if (x.bak.length) r.bak++; }
    return r;
  }
  function elleYaz(oturum, no, d) { // d: 'var' | 'yok' | null (elle kaydı sil)
    const y = (oturum.yoklama = oturum.yoklama || { salon: {}, kisi: {} });
    if (d) y.kisi[no] = { d, el: true }; else delete y.kisi[no];
  }

  // ---------- optik dosyası (.txt): sabit sütunlu, Okulizyon ve optik okuyucu programları ----------
  // Adlar Okulizyon'un "Optik Form" penceresindekiyle aynı (29 Ara 2026 ekran görüntüsü). "Sınıf" kutusu sınıf ve şubeyi birlikte ister, bizde ayrıdır: Sınıf-Sınıf ve Sınıf-Şube
  const ALANLAR = { no: 'Öğrenci No', ad: 'Ad, Soyad', sinif: 'Sınıf-Sınıf', sube: 'Sınıf-Şube', kitapcik: 'Kitapçık', tc: 'T.C.Kimlik Nu.', alan: 'Alan', oturum: 'Oturum', grup: 'Grup no' };
  const EK = ['tc', 'alan', 'oturum', 'grup']; // formda varsa; uzunluğu 0 olan dosyaya yazılmaz
  const VARSAYILAN = () => ({ alanlar: [{ a: 'no', b: 1, u: 10 }, { a: 'ad', b: 11, u: 25 }, { a: 'sinif', b: 36, u: 2 }, { a: 'sube', b: 38, u: 1 }, { a: 'kitapcik', b: 39, u: 1 }].concat(EK.map((a) => ({ a, b: 1, u: 0 }))), cevap: 41 });
  const duzenTamamla = (d) => { for (const a of EK) if (!d.alanlar.some((x) => x.a === a)) d.alanlar.push({ a, b: 1, u: 0 }); return d; };
  // Okulizyon'da "optik form" tanımlarken girilecek tablo → [{ad, b, u}]
  function duzenTablosu(duzen, form) {
    const l = duzen.alanlar.filter((x) => x.u > 0).map((x) => ({ ad: ALANLAR[x.a], b: x.b, u: x.u }));
    let b = duzen.cevap;
    form.bolumler.forEach((x, i) => { l.push({ ad: 'Test-' + (i + 1) + ' (' + x.ad + ')', b, u: x.soru }); b += x.soru; });
    return l;
  }
  function cakisan(duzen, form) { // üst üste binen alan var mı
    const t = duzenTablosu(duzen, form).sort((p, q) => p.b - q.b);
    for (let i = 1; i < t.length; i++) if (t[i].b < t[i - 1].b + t[i - 1].u) return t[i - 1].ad + ' ile ' + t[i].ad + ' üst üste biniyor.';
    return t.length && t[0].b < 1 ? 'Başlangıç en az 1 olmalı.' : '';
  }
  // Bir alan değişince üst üste binenler kendiliğinden kayar: değişen yerinde kalır, ona ya da birbirine binenler sırayı bozmadan sağa gider.
  // Uzunluğu ilk kez verilen alan boş yere, yoksa cevapların önüne konur. ne: alan adı ya da 'cevap'. → kayanların adları
  function duzenYerlestir(duzen, form, ne, yeniMi) {
    const cv = { a: 'cevap', b: duzen.cevap, u: form.bolumler.reduce((t, x) => t + x.soru, 0) }, l = duzen.alanlar.filter((x) => x.u > 0).map((x) => ({ a: x.a, b: Math.max(1, x.b), u: x.u })).concat(cv), sabit = l.find((x) => x.a === ne);
    const bin = (p, q) => p.b < q.b + q.u && q.b < p.b + p.u, eski = new Map(l.map((x) => [x.a, x.b]));
    if (sabit && yeniMi && ne !== 'cevap') {
      const o = l.filter((x) => x !== sabit); let b = 1; for (const x of o.slice().sort((p, q) => p.b - q.b)) { if (x === cv || x.b - b >= sabit.u) break; b = Math.max(b, x.b + x.u); } sabit.b = b;
    }
    const kondu = sabit ? [sabit] : [];
    for (const x of l.filter((y) => y !== sabit).sort((p, q) => p.b - q.b)) { for (let e; (e = kondu.find((y) => bin(x, y)));) x.b = e.b + e.u; kondu.push(x); }
    for (const x of l) if (x === cv) duzen.cevap = x.b; else duzen.alanlar.find((y) => y.a === x.a).b = x.b;
    return l.filter((x) => x.a !== ne && x.b !== eski.get(x.a)).sort((p, q) => p.b - q.b).map((x) => (x === cv ? 'Cevaplar' : ALANLAR[x.a]));
  }
  const buyuk = (s) => String(s).toLocaleUpperCase('tr');
  // Türkçe harfsiz yazım: her kodlamada aynı bayttır. Windows-1254 dosyayı UTF-8 sanan sistem okuyamaz, UTF-8 dosyada da sütunlar bayt sayan sistemde kayar
  const TR = { 'Ç': 'C', 'Ğ': 'G', 'İ': 'I', 'Ö': 'O', 'Ş': 'S', 'Ü': 'U', 'Â': 'A', 'Î': 'I', 'Û': 'U' };
  const sadeHarf = (s) => [...s].map((c) => TR[c] || (c.charCodeAt(0) < 127 ? c : ' ')).join('');
  // kisiler: [{no, ad, sube, optik}] (optiği olanlar) → metin (CRLF)
  // veri verilirse kodlanmamış T.C. saklanandan tamamlanır
  function txtYaz(duzen, form, kisiler, veri) {
    return kisiler.map((x) => {
      const m = /^(\d{1,2})\/(.+)$/.exec(M.subeDuzelt(x.sube)) || [null, '', x.sube];
      const deger = { no: x.no, ad: buyuk(x.ad), sinif: m[1], sube: buyuk(m[2]), kitapcik: x.optik.k || ' ' }, b = x.optik.b || {};
      for (const e of EK) deger[e] = b[e] || '';
      deger.tc = globalThis.TcKimlik.tcsi(veri, x.no, b.tc);
      const satir = [];
      const koy = (b, u, v) => { for (let i = 0; i < u; i++) satir[b - 1 + i] = v[i] || ' '; };
      for (const f of duzen.alanlar) if (f.u > 0) koy(f.b, f.u, duzen.harf === 'tr' ? String(deger[f.a]) : sadeHarf(String(deger[f.a])));
      let c = duzen.cevap;
      form.bolumler.forEach((s, i) => { koy(c, s.soru, x.optik.c[i] || ''); c += s.soru; });
      return Array.from(satir, (c) => c || ' ').join('');
    }).join('\r\n') + '\r\n';
  }
  // Aynı düzendeki dosyayı okur → [{no, k, c}]
  function txtOku(duzen, form, metin) {
    const al = (s, b, u) => s.slice(b - 1, b - 1 + u);
    const alan = (a) => duzen.alanlar.find((x) => x.a === a) || { b: 1, u: 0 };
    return metin.split(/\r?\n/).filter((s) => s.trim()).map((s) => {
      let b = duzen.cevap;
      const c = form.bolumler.map((x) => { const v = al(s, b, x.soru).padEnd(x.soru); b += x.soru; return v.toUpperCase().replace(/[^A-E* ]/g, ' '); });
      return { no: al(s, alan('no').b, alan('no').u).trim().replace(/^0+(?=\d)/, ''), k: al(s, alan('kitapcik').b, alan('kitapcik').u).trim(), c };
    });
  }
  const O1254 = { 'Ğ': 0xD0, 'İ': 0xDD, 'Ş': 0xDE, 'ğ': 0xF0, 'ı': 0xFD, 'ş': 0xFE };
  const win1254 = (s) => Uint8Array.from(s, (c) => O1254[c] || (c.charCodeAt(0) < 256 ? c.charCodeAt(0) : 63));

  globalThis.Katilim = { okumaIsi, baskiKaydet, formKaydet, yoklamaIsle, optikIsle, liste, ozet, elleYaz, ALANLAR, VARSAYILAN, duzenTamamla, duzenTablosu, duzenYerlestir, cakisan, txtYaz, txtOku, win1254 };
})();
