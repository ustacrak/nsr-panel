/* Tarama ve yoklama ekranları. arayuz.js'in verdiği yardımcılarla çalışır (globalThis.NSR). */
(function () {
  'use strict';
  const A = globalThis.Akis, O = globalThis.Okuyucu, KT = globalThis.Katilim, K = globalThis.Kagit, P = globalThis.Pdf, M = globalThis.Motor, TN = globalThis.Tanit;
  const N = () => globalThis.NSR;
  const h = (...a) => N().h(...a);
  // akis: kamera; sayfalar: okunan kâğıtlar; hedef: elle seçilen "oturum|sınav" (boşsa panel kendi bulur)
  const T = { akis: null, video: null, sayfalar: [], ileti: '', iletiTur: '', islem: '', hedef: '', kacan: 0, ipucu: [], toplu: null, ozet: null };
  const mobil = () => globalThis.NSRMobil || null;

  // ---------- resim → sayfa ----------
  function tuval(kaynak, w, h2, enUzun) {
    const o = Math.min(1, (enUzun || Infinity) / Math.max(w, h2)), c = document.createElement('canvas');
    c.width = Math.round(w * o); c.height = Math.round(h2 * o);
    c.getContext('2d', { willReadFrequently: true }).drawImage(kaynak, 0, 0, c.width, c.height);
    return c;
  }
  const pikseller = (c) => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
  const jpeg = (c, kalite) => new Promise((coz, at) => c.toBlob((b) => { if (b) b.arrayBuffer().then((x) => coz(new Uint8Array(x)), at); else at(new Error('Resim hazırlanamadı')); }, 'image/jpeg', kalite));
  function rgbaTuval(q) { const c = document.createElement('canvas'); c.width = q.w; c.height = q.h; c.getContext('2d').putImageData(new ImageData(q.data, q.w, q.h), 0, 0); return c; }
  function griTuval(g) { const d = new Uint8ClampedArray(g.w * g.h * 4); for (let i = 0, j = 0; j < g.g.length; i += 4, j++) { d[i] = d[i + 1] = d[i + 2] = g.g[j]; d[i + 3] = 255; } return rgbaTuval({ data: d, w: g.w, h: g.h }); }
  // PDF temiz görünür, yeniden de okunabilir (150 dpi)
  const duzlestir = (k, resim) => rgbaTuval({ data: O.duzlestir(k, resim, 1240, 1754), w: 1240, h: 1754 });

  // ---------- hangi sınav ----------
  const oturumlar = () => N().veri().oturumlar;
  const bugun = (geri) => { const d = new Date(Date.now() - (geri || 0) * 864e5), p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  // Seçilmediyse: bugünkü tek sınav, tek kayıtlı sınav ya da son günlerdeki tek sınav
  function hedef() {
    const [o, s] = T.hedef.split('|'), sec = oturumlar().find((x) => x.id === o);
    if (sec) return { oturum: sec, sinav: sec.sinavlar.find((x) => x.id === s) || sec.sinavlar[0] };
    if (T.ipucu.length) { const o = T.ipucu.length === 1 && oturumlar().find((x) => x.id === T.ipucu[0]); return o && o.sinavlar.length ? { oturum: o, sinav: o.sinavlar[0] } : null; } // aynı dosyadaki yoklama kâğıdı söyledi
    const l = oturumlar(), g = bugun(), adaylar = [l.filter((x) => x.tarih === g), l, l.filter((x) => x.tarih <= g && x.tarih >= bugun(4))].find((x) => x.length === 1);
    return adaylar && adaylar[0].sinavlar.length ? { oturum: adaylar[0], sinav: adaylar[0].sinavlar[0] } : null;
  }
  // Öğrencinin o oturumdaki kendi sınavı (aynı saatte 12'ler TYT, 9'lar başka sınava giriyor olabilir)
  function sinavi(he, no) {
    const y = he.oturum.yerlesim, a = y && (y.atamalar.find((x) => x.no === no) || (y.acikta || []).find((x) => x.no === no));
    return (a && he.oturum.sinavlar.find((x) => x.id === a.sinavId)) || he.sinav;
  }
  // Sınav belli değilse öğrencinin oturduğu sınavdan anlaşılır
  function hedefi(no) {
    const he = hedef(); if (he) return he;
    const l = oturumlar().filter((o) => { if (T.ipucu.length && !T.ipucu.includes(o.id)) return false; const y = o.yerlesim; return y && (y.atamalar.some((a) => a.no === no) || (y.acikta || []).some((a) => a.no === no)); }), yakin = l.filter((o) => o.tarih <= bugun() && o.tarih >= bugun(4)), t = l.length === 1 ? l : yakin;
    return t.length === 1 ? { oturum: t[0], sinav: t[0].sinavlar[0] } : null;
  }
  // Ekranda özeti gösterilecek sınav: seçilen ya da en son okunan kâğıdınki
  function aktifOturum() { const he = hedef(); if (he) return he.oturum; const s = T.sayfalar.filter((x) => x.oturum).pop(); return s ? oturumlar().find((x) => x.id === s.oturum) || null : null; }
  const oturumAdi = (o) => o.sinavlar.map((s) => s.ad).join(' + ') + ' · ' + o.tarih.split('-').reverse().join('.');

  // ---------- yayınevi formu (QR'sız) ----------
  const BILGI = ['tc', 'sinif', 'sube', 'alan', 'oturum', 'grup'];
  // İki okumanın dolu yerleri tutmuyorsa başka kâğıttır
  function baskaKagit(a, b) { let n = 0, e = 0; a.forEach((x, i) => { const y = b[i] || ''; for (let j = 0; j < Math.max(x.length, y.length); j++) { const p = x[j] || ' ', q = y[j] || ' '; if (p === ' ' && q === ' ') continue; n++; if (p === q) e++; } }); return n >= 8 && e / n < 0.9; }
  // Kâğıdı (Akis: karelerin birleşimi) öğrenciye yazar, listeye koyar. Daha net kare geldikçe yeniden çağrılır, kaydı iyileştirir.
  function kagitYaz(k) {
    if (k.atla) return null;
    const kr = k.kr, imza = JSON.stringify([kr.cevaplar, kr.no, kr.noIz, kr.ad, kr.kitapcik, kr.suph.length, kr.eksik, BILGI.map((b) => kr[b])]);
    let s = k.s; const yeni = !s;
    if (yeni && k.sablon.indirilen) globalThis.Formlar.kullan(k.sablon.id); // hazır formlardan hangisi son kullanılan
    if (yeni) { s = k.s = { z: Date.now(), kod: null, kagit: k, dosyadan: !!k.dosyadan, w: k.sablon.w, h: k.sablon.h, kutu: (b, i) => globalThis.Sablon.satirKutusu(k.sablon, b, i) }; T.sayfalar.push(s); }
    else if (!T.sayfalar.includes(s)) { k.atla = true; return s; } // hoca listeden sildi
    else if (elleMi(s) || s.elle || (k.imza === imza && !(k.tamam && k.im))) return s;
    const degisti = k.imza !== imza; k.imza = imza;
    if (degisti) { if (T.toplu) { T.toplu.yerles.add(s); s.baslik = s.baslik || 'Optik'; } else yerlestir(s); }
    if (k.im) { const im = k.im; k.im = null; s.resim = (im.jpeg ? Promise.resolve(im.jpeg) : jpeg(griTuval(im), 0.75)).then((j) => { s.jpeg = j; s.w = im.w; s.h = im.h; resimEsitle(s); }); }
    if (yeni) duyur(s); else if (degisti) listeYenile();
    return s;
  }
  function yerlestir(s) {
    const kr = s.kagit.kr, { og, uyari } = TN.ogrenciBul(N().veri().ogrenciler, kr), he = og ? hedefi(og.no) : hedef();
    s.supheli = kr.supheli; s.okunan = kr.no; s.bekleyen = null; s.sinavBekliyor = !he; s.tur = 'uyari';
    s.ata = (kisi, not, zorla) => ata(s, kisi, not, zorla);
    if (!he) { s.baslik = og ? og.ad + ' · ' + og.sube : 'Kimin optiği?'; s.not = 'Hangi sınavın olduğunu seçince kaydedilecek'; return; }
    s.oturum = he.oturum.id;
    if (og) { ata(s, og, uyari); return; }
    birak(s);
    s.baslik = 'Kimin optiği?'; s.bekleyen = true;
    s.not = uyari || 'Formda ' + [kr.no && 'numara ' + kr.no, kr.ad && '"' + kr.ad + '"', kr.sinif && kr.sinif + (kr.sube ? '/' + kr.sube : '')].filter(Boolean).join(', ') + (kr.no || kr.ad ? ' okunuyor, listede bulamadım.' : 'numara ve isim işaretlenmemiş.');
  }
  // Optiği öğrenciye yazılmış kâğıdın resmi bu cihazda saklanır (Resim); numara ya da resim değişince yenilenir, kayıt ve okuma beklemez
  const resimKutular = (s, k) => k.c.map((c, b) => Array.from({ length: c.length }, (_, i) => s.kutu(b, i)));
  function resimEsitle(s) {
    const o = s.oturum && s.no && oturumlar().find((x) => x.id === s.oturum), k = o && o.optik && o.optik[s.no];
    if (!s.jpeg || !s.w || !s.kutu || !k || s.bekleyen || (s.kagit && k.z !== s.kz && !(s.ez && k.z === s.ez)) || (s._rk === s.oturum + '|' + s.no && s._rj === s.jpeg)) return;
    const eski = s._rk; s._rk = s.oturum + '|' + s.no; s._rj = s.jpeg;
    try {
      globalThis.Resim.supur();
      if (eski && eski !== s._rk) globalThis.Resim.sil(...eski.split('|'));
      globalThis.Resim.yaz(s.oturum, s.no, { jpeg: s.jpeg, w: s.w, h: s.h, kutular: resimKutular(s, k) });
    } catch (e) { console.debug(e); }
  }
  // Bu kâğıdın daha önce yazdığı kaydı geri alır (numarası sonradan daha iyi okunduysa)
  function birak(s) { const o = oturumlar().find((x) => x.id === s.oturum); if (o && o.optik && s.no && o.optik[s.no] && o.optik[s.no].z === s.kz) { delete o.optik[s.no]; globalThis.Resim.sil(s.oturum, s.no); } s._rk = null; s.no = ''; }
  function ata(s, kisi, not, zorla) {
    const k = s.kagit, kr = k.kr, he = s.oturum && zorla ? { oturum: oturumlar().find((x) => x.id === s.oturum), sinav: null } : hedefi(kisi.no); if (!he || !he.oturum) return;
    he.sinav = he.sinav || he.oturum.sinavlar[0];
    const op = (he.oturum.optik = he.oturum.optik || {}), var0 = op[kisi.no];
    s.oturum = he.oturum.id;
    if (var0 && var0.z !== s.kz && !zorla && baskaKagit(var0.c, kr.cevaplar)) { // üstüne yazma, sor
      birak(s); s.baslik = kisi.ad + ' · ikinci kâğıt mı?'; s.not = 'Bu öğrencinin başka cevaplı bir optiği okunmuş. Numara yanlış kodlanmış olabilir: kâğıt kimin?'; s.tur = 'uyari'; s.bekleyen = true; s.okunan = kisi.no; return;
    }
    if (s.no && s.no !== kisi.no) birak(s);
    const eski = T.sayfalar.findIndex((x) => x !== s && x.no === kisi.no && x.oturum === s.oturum); if (eski >= 0) T.sayfalar.splice(eski, 1);
    s.no = kisi.no; s.bekleyen = null; s.baslik = kisi.ad + ' · ' + kisi.sube;
    if (zorla) s.elle = true;
    if (var0 && var0.elle && !zorla) { s.supheli = 0; s.tur = 'tamam'; s.not = 'Elle düzeltilmiş hâli duruyor'; s.ez = var0.z; resimEsitle(s); return; } // kayıt kalır, kâğıdın resmi eklenir
    const sinav = sinavi(he, kisi.no), b = {}; for (const t of BILGI) if (k.sablon.alanlar.some((a) => a.tur === t)) b[t] = kr[t];
    sinav.form = globalThis.Sablon.form(k.sablon);
    s.kz = new Date().toISOString() + '#' + T.sayfalar.indexOf(s);
    op[kisi.no] = Object.assign({ sinavId: sinav.id, k: kr.kitapcik, c: kr.cevaplar, s: kr.supheli, q: kr.suph, z: s.kz }, Object.keys(b).length ? { b } : null);
    const bos = kr.cevaplar.join('').split(' ').length - 1, yarim = kr.eksik.filter((e) => kr.bolumler.some((x) => x.ad === e)), sb = kr.sinif && kr.sube ? kr.sinif + '/' + kr.sube : kr.sinif || kr.sube;
    const baska = kr.sinif && kr.sube && M.subeDuzelt(kisi.sube) !== sb;
    s.bilgi = [sb, kr.alan, kr.kitapcik && kr.kitapcik + ' kitapçığı', globalThis.TcKimlik.yazi(kr.tc)].filter(Boolean).join(' · ');
    // Kimliği numara ve isimden kesinleşen ya da hocanın seçtiği öğrencinin T.C.'si/telefonu saklanır
    const tcAyri = (!not || zorla) && globalThis.TcKimlik.ogren(N().veri(), kisi.no, kr.tc) === 'farkli';
    s.not = [bos ? bos + ' boş' : '', kr.supheli ? kr.supheli + ' soruya bak' : '', yarim.length ? yarim.join(', ') + (s.dosyadan ? ' net okunamadı, kâğıtla karşılaştır' : ' kareye sığmadı, yeniden göster') : '', baska ? 'formda ' + sb + ' yazıyor' : '', tcAyri ? 'T.C. numarası önceki kayıttan farklı' : '', not].filter(Boolean).join(' · ') || 'Tamam';
    s.tur = kr.supheli || yarim.length || not || tcAyri ? 'uyari' : 'tamam';
    resimEsitle(s);
    N().degisti();
  }
  // Sahibi bulunamayan kâğıtlar sırayla gösterilir; ilk: önce bu kâğıt
  function sahipSor(ilk) {
    const l = T.sayfalar.filter((s) => s.bekleyen && (!ilk || !ilk.oturum || s.oturum === ilk.oturum)), i = Math.max(0, l.indexOf(ilk));
    globalThis.Sahip.ac(l.slice(i).concat(l.slice(0, i)), (s, o) => { if (s.ata) s.ata(o, '', true); else isle(s, s.bekleyen, o.no); }, (s) => { const o = oturumlar().find((x) => x.id === s.oturum); return new Set(Object.keys((o && o.optik) || {})); });
  }
  // Hangi sınav olduğu sonradan seçildi: bekleyen kâğıtlar yerleşir
  function bekleyenleriYerlestir() { T.sayfalar.filter((s) => s.sinavBekliyor).forEach(yerlestir); }

  // ---------- okuma havuzu ----------
  let havuz = null, yerelMi = false;
  function isciAc(geldi, yedege) {
    const yerel = () => { yerelMi = true; const f = globalThis.IsciKur((x) => setTimeout(() => geldi(x), 0)); return (m) => setTimeout(() => f(m), 0); };
    const i = {};
    try {
      const u = URL.createObjectURL(new Blob([['kod-qr', 'kod-okuma'].map((id) => document.getElementById(id).textContent).join('\n;\n')], { type: 'text/javascript' })), w = new Worker(u);
      w.onmessage = (e) => geldi(e.data);
      w.onerror = (e) => { console.warn('Okuma işçisi açılamadı: ' + e.message); w.terminate(); w.onerror = null; i.ver = yerel(); yedege(); };
      i.ver = (m, tasi) => w.postMessage(m, tasi || []); i.birak = () => { w.terminate(); URL.revokeObjectURL(u); };
    } catch (e) { i.ver = yerel(); }
    return i;
  }
  async function havuzAc() {
    if (!havuz) havuz = A.kur({
      get adet() { return yerelMi ? 1 : Math.max(1, Math.min(T.toplu && !mobil() ? 8 : 3, Math.floor((navigator.hardwareConcurrency || 4) * (T.toplu ? 0.75 : 0.5)))); },
      isciAc, formlar: () => Promise.all(TN.tumu().map(TN.yukle)), kimMi: (kr) => !!TN.ogrenciBul(N().veri().ogrenciler, kr).og,
      yaz: kagitYaz, qr: qrIsle, kacti: () => { T.kacan++; titre([60, 60, 60]); ileti('Az önceki kâğıdı okuyamadım, bir daha göster', 'uyari'); sayacYaz(); },
      degisti: (p) => { if (p && p === havuz.parca() && !p.kagit && !p.qrS && p.hata) ileti(p.hata === 'BOS' ? 'Bu form boş' : p.hata === 'FORM_YENI' && p.islenen > 3 ? 'Kâğıdın tamamını göster. Yeni bir formsa "Bu formu tanıt"a bas' : 'Okuyorum, sabit tut…', ''); sayacYaz(); },
    });
    await havuz.hazirla(); yardimBak();
  }
  // Aynı ağdaki cihazlar kare okumaya katılır (ag.js)
  function yardimBak() { if (!havuz) return; havuz.yardim(T.akis ? globalThis.Ag.yardimcilar(havuz.formlar) : []); sayacYaz(); }
  const titre = (d) => { if (navigator.vibrate) navigator.vibrate(d); };
  function duyur(s) { if (T.toplu) return; // toplu okumada sonuç en son gösterilir
    // yeni kâğıt kaydedildi (önümüzdeki ya da arkadaki)
    titre(s.tur === 'tamam' ? 60 : [60, 60, 60]); ileti((s.bekleyen || s.sinavBekliyor ? '' : '✓ ') + s.baslik + (s.tur === 'tamam' ? '' : s.no && s.supheli ? ' · ' + s.supheli + ' soruya bak' : ' · ' + s.not), s.tur); listeYenile();
  }
  // Tek resmi (dosya, tanıtılan ilk kâğıt) okur → sayfa ya da null
  async function tuvalOku(c) {
    await havuzAc();
    const y = await havuz.tek(TN.tuvalGri(tuval(c, c.width, c.height, 2400)), true);
    if (y.tip !== 'form') return null;
    const k = havuz.topla(null, y);
    if (!k) { const s = { z: Date.now(), kod: null, baslik: 'Boş form', not: 'Üstünde işaret yok', tur: 'uyari', w: c.width, h: c.height, jpeg: await jpeg(c, 0.75) }; T.sayfalar.push(s); return s; }
    kagitYaz(k); if (k.s.resim) await k.s.resim;
    return k.s;
  }
  // Yeni formu tanıtır; bitince aynı kâğıt okunur, kamera açıksa sürer
  function tanit(c, kamerali) {
    TN.ac(c, hedef(), async (form) => {
      globalThis.Katki.formSor(form).catch((e) => console.warn(e)); // adres varsa "başka okullar da kullansın mı?"; hoca yanıtlarken okuma sürer
      try { if (!await tuvalOku(c)) N().bildir('Form kaydedildi ama bu fotoğraf yeterince net değil, kâğıdı yeniden göster.'); } catch (e) { console.warn(e); }
      const l = T.sayfalar.filter((s) => s.tuval); // aynı dosyada tanınmayan öbür sayfalar da bu formdansa şimdi okunur
      for (const s of l) { islemYaz('Bekleyen sayfalar okunuyor… ' + (l.indexOf(s) + 1) + ' / ' + l.length); try { const y = await tuvalOku(await s.tuval()); if (y) { y.sf = s.sf; T.sayfalar.splice(T.sayfalar.indexOf(s), 1); } } catch (e) { console.warn(e); } }
      T.islem = '';
      N().ciz();
      if (kamerali) kameraAc();
    });
  }
  // Bir kareyi okur, kayda işler, listeye ekler. zorla: kâğıt tanınmasa da sayfa olarak alınır
  async function sayfaAl(c, zorla) {
    const resim = pikseller(c);
    let k = null, hata = null;
    try { k = O.bul(resim); } catch (e) { hata = e; if (!zorla) throw e; }
    const s = { z: Date.now(), kod: k ? k.kod : null, baslik: 'Tanınmayan sayfa', not: hata ? hata.message : '', tur: hata ? 'uyari' : 'tamam' };
    const d = k ? duzlestir(k, resim) : c;
    s.jpeg = await jpeg(d, 0.82); s.w = d.width; s.h = d.height;
    if (k) isle(s, k);
    return ekle(s);
  }
  function ekle(s) {
    const k = s.kod && { kod: s.kod };
    const ayni = k && !(k.kod.tur === 'optik' && !k.kod.no) ? T.sayfalar.findIndex((x) => x.kod && anahtar(x.kod) === anahtar(k.kod)) : -1;
    if (ayni >= 0) T.sayfalar[ayni] = s; else T.sayfalar.push(s);
    return s;
  }
  // Panelin bastığı formda bir sorunun yeri (sayfaya oranla)
  function basiliKutu(form, b, i) { const d = K.optik(form), q = d.sorular.find((x) => x.bolum === b && x.no === i + 1); const e = 3 * d.buyut; return q && [(q.x + d.sikX(0) - e) / K.EN, (q.y - 0.97 * e) / K.BOY, (d.sikX(form.sik - 1) - d.sikX(0) + 2 * e) / K.EN, 1.94 * e / K.BOY]; }
  const anahtar = (k) => [k.tur, k.oturum, k.salon || '', k.ozet || k.form, k.no || ''].join(':');
  function isle(s, k, no, okuma) {
    try {
      const op0 = k.kod.tur === 'optik' && (oturumlar().find((x) => x.id === k.kod.oturum) || {}).optik, once = op0 ? Object.assign({}, op0) : {};
      const r = k.kod.tur === 'yoklama' ? KT.yoklamaIsle(N().veri(), k, okuma) : KT.optikIsle(N().veri(), k, no, okuma);
      const e = r.tur === 'optik' && once[r.no]; // elle düzeltilmiş kâğıt yeniden okunursa düzeltme kalır
      if (e && e.elle && !baskaKagit(e.c, r.oturum.optik[r.no].c)) { r.oturum.optik[r.no] = e; r.supheli = 0; r.bos = e.c.join('').split(' ').length - 1; }
      s.baslik = r.baslik; s.oturum = r.oturum.id; s.bekleyen = null; s.tur = 'tamam';
      if (r.tur === 'yoklama') {
        s.not = (r.yok ? r.yok + ' kişi yok' : 'Herkes var') + (r.belirsiz ? ' · ' + r.belirsiz + ' işarete bak' : '') + (r.onay ? '' : ' · "Yoklama bitti" kutusu boş');
        if (r.belirsiz || !r.onay) s.tur = 'uyari';
      } else { s.not = 'Optik' + (r.bos ? ' · ' + r.bos + ' boş' : '') + (r.supheli ? ' · ' + r.supheli + ' soruya bak' : ''); if (r.supheli) s.tur = 'uyari'; s.no = r.no; const kd = globalThis.Katilim.okumaIsi(N().veri(), k.kod); s.kutu = kd && ((b, i) => basiliKutu(kd.form, b, i)); }
      s.supheli = r.supheli || r.belirsiz || 0;
      resimEsitle(s);
      N().degisti();
    } catch (e) {
      if (!e.kod) console.error(e);
      s.baslik = k.kod.tur === 'yoklama' ? 'Yoklama kâğıdı' : 'Optik form'; s.not = e.message; s.tur = 'uyari';
      if (e.kod === 'OGRENCI_YOK') { s.bekleyen = k; s.okunan = e.okunan || ''; }
      if (e.kod === 'SINAV_YOK') s.not = 'Bu cihazda bu sınav yok. PDF\'i kaydedip panele ver, orada okunur.';
    }
  }

  // ---------- dosyadan ----------
  async function resimDosyasi(b) {
    const r = await createImageBitmap(b instanceof Blob ? b : new Blob([b], { type: 'image/jpeg' }));
    const c = tuval(r, r.width, r.height, 3200);
    r.close();
    return c;
  }
  // Üstünde bir şey olmayan sayfa (arkalı önlü taramada kâğıdın arkası): kenarlar sayılmaz
  function bosSayfa(g) {
    const n = 80, w = Math.floor(g.w / n), h2 = Math.floor(g.h / n); let koyu = 0, t = 0;
    for (let y = 5; y < n - 5; y++) for (let x = 5; x < n - 5; x++) { let en = 255, top = 0; for (let b = 0; b < h2; b += 3) for (let a = 0; a < w; a += 3) { const v = g.g[(y * h2 + b) * g.w + x * w + a]; top += v; if (v < en) en = v; } const or = top / (Math.ceil(w / 3) * Math.ceil(h2 / 3)); t++; if (or - en > 60) koyu++; }
    return koyu < t * 0.012;
  }
  // Dosyadaki sayfalar tek tek açılır: [{ad, adet, sayfa(i) → tuval, kapat}]; açılamayan dosya için null
  async function dosyaAc(f) {
    if (!(/\.pdf$/i.test(f.name) || f.type === 'application/pdf')) return { adet: 1, sayfa: () => resimDosyasi(f), kapat() {} };
    const b = new Uint8Array(await f.arrayBuffer()), yedek = P.resimler(b);
    try { return await P.ac(b.slice(), 2600); } catch (e) {
      console.warn(e);
      if (yedek.length) return { adet: yedek.length, sayfa: (i) => resimDosyasi(yedek[i]), kapat() {} };
      N().bildir(f.name + (e && e.name === 'PasswordException' ? ' şifreli, açamadım. Şifresiz kaydedip yeniden ver.' : ' açılamadı. Dosya bozuk olabilir, yeniden tarayıp ver.')); return null;
    }
  }
  const donuk = (k) => { const a = Math.atan2(k[1][1] - k[0][1], k[1][0] - k[0][0]) * 180 / Math.PI; return Math.abs(a) > 45; };
  function islemYaz(m) { T.islem = m; const e = document.querySelector('[data-test=islem]'); if (e) e.firstChild.textContent = m; else if (N().yol().ekran === 'tara') N().ciz(); }
  // Fotoğraflar tek dosya gibi birlikte okunur (işçiler paylaşır), PDF'ler ayrı ayrı → [{name, adet, sayfa(i), kapat}] ya da açılacak dosya
  const pdfMi = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
  function grupla(dosyalar) {
    const foto = dosyalar.filter((f) => !pdfMi(f)), l = dosyalar.filter(pdfMi).map((f) => ({ name: f.name, ac: () => dosyaAc(f) }));
    if (foto.length) l.unshift({ name: foto.length === 1 ? foto[0].name : foto.length + ' fotoğraf', ac: async () => ({ adet: foto.length, ad: (i) => foto[i].name || (i + 1) + '. fotoğraf', sayfa: (i) => resimDosyasi(foto[i]), kapat() {} }) });
    return l;
  }
  // PDF ve fotoğrafları okur. Sayfaların türü (yoklama, optik, boş) ve yönü kendiliğinden bulunur; sıra ve karışıklık önemsiz.
  // Optikler hemen okunur ama en son öğrenciye yazılır: aynı dosyadaki yoklama kâğıtları hangi sınav olduğunu söyler. → T.ozet
  async function dosyaTara(dosyalar) {
    const oz = { ad: dosyalar.length === 1 ? dosyalar[0].name : dosyalar.length + ' dosya', sayfa: 0, yoklama: 0, optik: 0, arka: 0, bosForm: 0, donen: 0, bak: [], kayip: [], sorun: 0, sinavlar: [], durdu: false };
    if (T.toplu) return oz;
    const top = T.toplu = { yerles: new Set(), dur: false }; let kap = 0;
    try {
      await havuzAc();
      for (const f of grupla(dosyalar)) {
        const d = await f.ac(); if (!d) { oz.sorun++; continue; }
        const bas = kap; kap += d.adet; let i = 0, biten = 0;
        const oku = async () => {
          while (i < d.adet && !top.dur) {
            const n = i++, no = bas + n + 1;
            // Açılamayan sayfa sessizce kaybolmaz: iki kez daha denenir, olmazsa adıyla yazılır
            let c = null; for (let k = 0; !c && k < 3; k++) { if (k) await new Promise((r) => setTimeout(r, 400 * k)); try { c = await d.sayfa(n); } catch (e) { console.debug(e); } }
            try { if (!c) throw null; await sayfaOku(c, no, oz); c.width = c.height = 0; } catch (e) { if (e) console.error(e); oz.sorun++; oz.kayip.push(d.ad ? d.ad(n) : f.name + ' ' + (n + 1) + '. sayfa'); }
            oz.sayfa++; biten++; islemYaz(f.name + ': ' + biten + ' / ' + d.adet + ' sayfa');
          }
        };
        islemYaz(f.name + ': ' + d.adet + ' sayfa'); await new Promise((c) => setTimeout(c, 0));
        try { await Promise.all(Array.from({ length: Math.min(havuz.isciSay() + 1, d.adet) }, oku)); } finally { d.kapat(); }
      }
    } finally {
      oz.durdu = top.dur; T.ipucu = oz.sinavlar; T.toplu = null;
      top.yerles.forEach(yerlestir);
      T.ipucu = []; T.islem = '';
      T.sayfalar.sort((a, b) => (a.toplu === top && b.toplu === top ? a.sf - b.sf : 0));
      for (const s of T.sayfalar) if (s.toplu === top && s.tur !== 'tamam') oz.bak.push(s.sf);
      oz.bak = [...new Set(oz.bak)].sort((a, b) => a - b); oz.sorun += oz.bak.length; T.ozet = oz;
    }
    return oz;
  }
  // Bir A4'e basılmış küçük optikler kesilmeden taranmışsa her biri ayrı okunur → [işçi yanıtı] ya da null (böyle bir sayfa değil)
  async function cokluOku(c, g) {
    const nler = [...new Set(oturumlar().flatMap((o) => Object.values(o.formlar || {}).map((f) => f.sayfada)).filter((n) => K.KUCUK[n]))]; if (!nler.length || Math.abs(Math.max(g.w, g.h) / Math.min(g.w, g.h) - 1.414) > 0.12) return null;
    let en = [], enKotu = 0;
    for (const n of nler) {
      const kes = async (b) => {
        const [x0, y0, x1, y1] = c.width > c.height ? [b[1], b[0], b[3], b[2]] : b, w = Math.round((x1 - x0) * c.width), h2 = Math.round((y1 - y0) * c.height), t = document.createElement('canvas'); t.width = w; t.height = h2; t.getContext('2d', { willReadFrequently: true }).drawImage(c, -Math.round(x0 * c.width), -Math.round(y0 * c.height));
        const k = TN.tuvalGri(tuval(t, w, h2, 2400)); return bosSayfa(k) ? null : havuz.dosya(k, true);
      }, dar = K.bolmeler(n, 0.006), genis = K.bolmeler(n, 0.03);
      const l = await Promise.all(dar.map(async (b, i) => { const y = await kes(b); return y && y.tip === 'hata' ? kes(genis[i]) : y; })); // geniş: sayfa cama kayık konmuşsa
      const iyi = l.filter((y) => y && y.tip === 'qr' && y.kod.tur === 'optik'); if (iyi.length > en.length) { en = iyi; enKotu = l.filter((y) => y && !iyi.includes(y)).length; }
      if (en.length > 1) break;
    }
    en.kotu = enKotu; // dolu ama okunamayan parça sayısı
    return en.length ? en : null; // tek kişilik son yaprak ya da kesilip cama konmuş tek form da böyle okunur
  }
  async function sayfaOku(c, no, oz) {
    const top = T.toplu, g = TN.tuvalGri(tuval(c, c.width, c.height, 2400));
    if (bosSayfa(g)) { oz.arka++; return; }
    const al = (s) => { s.sf = no; s.toplu = top; }, coklu = await cokluOku(c, g);
    if (coklu) { oz.optik += coklu.length; coklu.forEach((y) => { if (y.s) al(y.s); }); if (coklu.kotu) oz.bak.push(no); return; }
    const y = await havuz.dosya(g);
    if (y.kose && donuk(y.kose) || y.g && donuk(y.g.kose)) oz.donen++;
    if (y.tip === 'qr') {
      if (y.kod.tur === 'yoklama') { oz.yoklama++; if (!oz.sinavlar.includes(y.kod.oturum) && oturumlar().some((o) => o.id === y.kod.oturum)) oz.sinavlar.push(y.kod.oturum); } else oz.optik++;
      if (y.s) al(y.s);
    } else if (y.tip === 'form') {
      const k = havuz.topla(null, y);
      if (!k) { oz.bosForm++; return; }
      oz.optik++; const yeni = !k.s; k.dosyadan = true; kagitYaz(k); if (k.s) { if (yeni) al(k.s); if (k.s.resim) await k.s.resim; }
    } else {
      const s = { z: Date.now(), kod: null, baslik: 'Tanınmayan sayfa', not: '', tur: 'uyari', w: c.width, h: c.height, jpeg: await jpeg(c, 0.82) };
      if (y.kagit) { s.baslik = y.kagit.tur === 'yoklama' ? 'Yoklama kâğıdı' : 'Optik form'; s.not = y.ileti + ' Bu sayfayı kenarları kesilmeden yeniden tara.'; } else { s.not = 'Bu form henüz tanıtılmadı ya da sayfa net değil.'; s.tuval = () => resimDosyasi(s.jpeg); }
      al(s); T.sayfalar.push(s);
    }
  }
  // Okuma sürerken gelen dosyalar (galeriden paylaşılan fotoğraflar tek tek gelir) atılmaz, sıraya girer ve bitince birlikte okunur
  const sirada = [];
  async function dosyaVer(dosyalar) {
    if (T.toplu) { sirada.push(...dosyalar); return; }
    const once = T.ozet, s = await dosyaTara(dosyalar);
    if (s.durdu) sirada.length = 0;
    if (sirada.length) { const d = sirada.splice(0); await dosyaVer(d); const y = T.ozet; if (y && y !== once) { for (const k of ['sayfa', 'yoklama', 'optik', 'arka', 'bosForm', 'donen', 'sorun']) y[k] += s[k]; y.ad = 'Fotoğraflar ve dosyalar'; y.kayip = s.kayip.concat(y.kayip); y.bak = [...new Set(s.bak.concat(y.bak.map((n) => n + s.sayfa)))]; N().ciz(); } return; }
    N().ciz();
    if (s.sayfa) N().bildir(s.sayfa + ' sayfa okundu' + (s.sorun ? ', ' + s.sorun + ' tanesine bakman gerek.' : '.'));
  }
  // Toplu okumanın sonucu: ne geldi, ne eksik, sırada ne var
  function ozetOge() {
    const z = T.ozet; if (!z) return null;
    const o = aktifOturum(), okunan = o && o.yoklama ? o.yoklama.salon : {}, salon = o && o.yerlesim ? o.yerlesim.salonlar.filter((x) => o.yerlesim.atamalar.some((a) => a.salonId === x.id)) : [], yok = z.yoklama ? salon.filter((x) => !okunan[x.id]) : [];
    const l = o && o.yerlesim ? KT.liste(N().veri(), o) : [], eksik = z.optik ? l.filter((x) => !x.optik && x.durum === 'girdi').length : 0, sat = (m, sinif) => h('li', sinif ? { sinif } : null, m);
    return h('div', { sinif: 'toplu-ozet', role: 'status', 'data-test': 'toplu-ozet' }, h('strong', null, z.ad + ': ' + z.sayfa + ' sayfa' + (z.durdu ? ' (yarıda durduruldu)' : '')),
      h('ul', null, sat([z.yoklama + ' yoklama', z.optik + ' optik', z.bosForm && z.bosForm + ' boş optik', z.arka && z.arka + ' boş sayfa'].filter(Boolean).join(', ')),
        z.donen ? sat(z.donen + ' ters ya da yan sayfa düzeltildi') : null,
        yok.length ? sat('Yoklaması gelmeyen salon: ' + yok.map((x) => x.ad).join(', '), 'uyari-yazi') : null,
        eksik ? sat(eksik + ' öğrenci sınava girmiş ama optiği yok', 'uyari-yazi') : null,
        T.sayfalar.some((s) => s.bekleyen) ? h('li', { sinif: 'uyari-yazi' }, T.sayfalar.filter((s) => s.bekleyen).length + ' kâğıdın sahibi bulunamadı ', h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': 'ozet-sahip', onclick: () => sahipSor(null) }, 'Kâğıtlara bak')) : null,
        z.kayip.length ? h('li', { sinif: 'uyari-yazi', 'data-test': 'ozet-kayip' }, 'Açılamadı, yeniden yükle: ' + z.kayip.slice(0, 10).join(', ') + (z.kayip.length > 10 ? ' ve ' + (z.kayip.length - 10) + ' tane daha' : '')) : null,
        z.bak.length ? sat('Bakılacak sayfa: ' + z.bak.slice(0, 30).join(', ') + (z.bak.length > 30 ? '…' : ''), 'uyari-yazi') : null),
      h('div', { sinif: 'eylemler' }, o && l.some((x) => x.optik) ? h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'ozet-okulizyon', onclick: () => okulizyon(o) }, 'Okulizyon dosyası') : null,
        o && z.yoklama ? h('button', { type: 'button', sinif: 'dugme', onclick: () => N().git('katilim/' + o.id) }, 'Yoklama') : null,
        h('button', { type: 'button', sinif: 'bag', onclick: () => { T.ozet = null; N().ciz(); } }, 'Kapat')));
  }
  // Dosyalar/Gelen klasörüne konan yeni taramalar kendiliğinden okunur
  let bakiyor = false;
  async function gelenKontrol() {
    const veri = N().veri();
    if (bakiyor || T.toplu || !veri || !veri.oturumlar.length) return;
    bakiyor = true;
    try {
      const l = await N().depo.gelenTaramalar();
      if (!l) return;
      const okunan = new Set(veri.okunanTaramalar || []), yeni = l.filter((f) => !okunan.has(f.name + '|' + f.lastModified + '|' + f.size));
      if (!yeni.length) return;
      const s = await dosyaTara(yeni);
      veri.okunanTaramalar = [...okunan, ...yeni.map((f) => f.name + '|' + f.lastModified + '|' + f.size)].slice(-400);
      N().degisti();
      if (['tara', 'katilim'].includes(N().yol().ekran)) N().ciz();
      N().bildir('Gelen klasöründen ' + s.sayfa + ' sayfa okundu' + (s.sorun ? ', ' + s.sorun + ' tanesine bakman gerek.' : '.'), { ad: 'Göster', fn: () => N().git('tara') });
    } catch (e) { console.error(e); } finally { bakiyor = false; }
  }

  // ---------- kamera ----------
  async function kameraAc() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { N().bildir('Bu tarayıcı kamerayı açamıyor. Fotoğraf ya da PDF yükle.'); return; }
    try {
      T.akis = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } } });
    } catch (e) {
      N().bildir(e && e.name === 'NotFoundError' ? 'Kamera bulunamadı. Fotoğraf ya da PDF yükle.' : 'Kameraya izin verilmedi. Tarayıcının ayarından izin ver ya da fotoğraf yükle.');
      return;
    }
    T.video = document.createElement('video');
    T.video.setAttribute('playsinline', ''); T.video.muted = true; T.video.srcObject = T.akis;
    T.video.setAttribute('data-test', 'kamera');
    T.ustu = document.createElement('canvas'); T.ustu.className = 'kamera-ustu';
    T.sonKare = 0; T.sure = 40; T.gozcu = A.gozcu(); T.hepsi = false; koseler = null;
    ileti('Kâğıdın tamamını kareye al', '');
    N().ciz();
    await T.video.play().catch(() => {});
    if (!T.akis) return;
    globalThis.Ag.taramaHali(true);
    const yol = T.akis.getVideoTracks()[0];
    yol.addEventListener('ended', kameraKapat);
    try { const y = yol.getCapabilities ? yol.getCapabilities() : {}; if (y.focusMode && y.focusMode.includes('continuous')) await yol.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); if (y.torch) { T.isikVar = true; N().ciz(); } } catch (e) { /* bu telefonda ayarlanamıyor */ }
    await havuzAc();
    havuz.yeniParca();
    if (T.video) akar();
  }
  function kameraKapat() { // sırada bekleyen kareler arkada okunmaya devam eder
    cancelAnimationFrame(T.cizZm);
    if (T.akis) { T.akis.getTracks().forEach((t) => t.stop()); if (havuz) havuz.yeniParca(); }
    T.akis = null; T.video = null; T.isikVar = T.isik = false; globalThis.Ag.taramaHali(false);
  }
  function ileti(m, tur) {
    T.ileti = m; T.iletiTur = tur;
    const e = document.querySelector('.kamera-ileti');
    if (e) { e.textContent = m; e.className = 'kamera-ileti ' + tur; }
  }

  const elleMi = (s) => { const o = oturumlar().find((x) => x.id === s.oturum); return !!(o && o.optik && s.no && o.optik[s.no] && o.optik[s.no].elle); };
  // Panelin kendi bastığı kâğıt (karekodlu): aynı işçiye "şimdi oku" denir
  async function qrIsle(y, sor, p) {
    const a = anahtar(y.kod), yedek = y.kod.tur === 'optik' && !y.kod.no, eski = yedek ? null : T.sayfalar.find((x) => x.kod && anahtar(x.kod) === a);
    if (eski && (!eski.supheli || elleMi(eski) || (eski.deneme = (eski.deneme || 0) + 1) > 6)) { p.qrS = eski; p.qrTamam = true; return; }
    const o = await sor({ tur: 'oku', is: KT.okumaIsi(N().veri(), y.kod) });
    if (o.tip !== 'okuma') return;
    const sp = o.okuma ? (o.okuma.supheli ? o.okuma.supheli.length : o.okuma.yerler.filter((x) => x.durum === 'belirsiz').length) : 0;
    if (eski && (sp >= eski.supheli || !T.sayfalar.includes(eski))) { p.qrS = eski; return; }
    const im = yedek && o.okuma ? y.kod.oturum + o.okuma.no + o.okuma.cevaplar.join('') : '', t = im && T.sayfalar.find((x) => x.yedekNo === im);
    if (t) { p.qrS = t; p.qrTamam = true; return; }
    const s = { z: Date.now(), kod: y.kod, baslik: '', not: '', tur: 'tamam', w: o.duz.w, h: o.duz.h, deneme: eski ? eski.deneme : 0 };
    if (im) s.yedekNo = im;
    isle(s, { kod: y.kod }, null, o.okuma || undefined);
    if (s.bekleyen) { s.bekleyen = true; s.ata = (kisi) => isle(s, { kod: y.kod }, kisi.no, o.okuma); }
    ekle(s); p.qrS = s; p.qrTamam = !s.supheli;
    duyur(s);
    s.jpeg = o.duz.jpeg || await jpeg(rgbaTuval(o.duz), 0.82); resimEsitle(s);
  }

  // ---------- akan görüntü ----------
  // Her ~80 ms: küçük kareden kıpırtı; uygun anlarda büyük kare sıraya girer. Üstte okunan kâğıdın çerçevesi ve tik.
  let koseler = null, sonBakis = 0;
  function akar() {
    const v = T.video, u = T.ustu;
    if (!v) return;
    T.cizZm = requestAnimationFrame(akar);
    if (N().yol().ekran !== 'tara') { kameraKapat(); return; }
    const an = performance.now();
    if (an - sonBakis < 80 || v.readyState < 2 || document.hidden) return;
    sonBakis = an;
    const c = tuval(v, v.videoWidth, v.videoHeight, 320 * Math.max(1, v.videoHeight / v.videoWidth)), g = T.gozcu(TN.tuvalGri(c));
    if (g.degisti) { havuz.yeniParca(); T.sonKare = 0; } // yeni kâğıt: ilk kare beklemeden
    const p = havuz.parca(), doydu = havuz.doydu(p), n = havuz.bekleyen(p);
    // kâğıt okunduysa ara sıra bakılır (değişmiş olabilir); okunmadıysa sabit anlarda sık sık
    const ara = doydu ? 350 : p.islenen > 8 && !p.iyi ? 500 : g.sabit ? 100 : 260;
    if (an - T.sonKare > Math.max(ara, T.sure * 3, g.hareketli ? 300 : 0) && n < (doydu ? 1 : 5)) {
      T.sonKare = an;
      const r = TN.tuvalGri(tuval(v, v.videoWidth, v.videoHeight, havuz.turu() === 'qr' ? 2200 : 1500)); // karekodlu kâğıtta küçük işaretler var
      havuz.ver(r, A.keskinlik(r));
      T.sure = T.sure * 0.7 + (performance.now() - an) * 0.3;
    }
    havuz.bitenler();
    if (u.isConnected) { const p = havuz.parca(); ustuneCiz(v, u, p.kose && Date.now() - p.koseZ < 3000 ? p.kose.map((z) => [z[0] * v.videoWidth, z[1] * v.videoWidth]) : null, p); }
  }
  function ustuneCiz(v, u, canli, pr) {
    const s = pr.kagit ? pr.kagit.s : pr.qrS, d = s && { tip: s.tur === 'tamam' ? 'tamam' : 'uyari', ad: s.baslik, alt: s.supheli ? s.supheli + ' soruya bak' : s.bekleyen ? 'Kimin olduğunu sonra seç' : '' };
    if (s && T.ondeki !== s) ileti((s.bekleyen || s.sinavBekliyor ? '' : '✓ ') + s.baslik + (s.no && s.supheli ? ' · ' + s.supheli + ' soruya bak' : ''), s.tur);
    T.ondeki = s;
    koseler = canli ? (koseler ? koseler.map((p, i) => [p[0] + (canli[i][0] - p[0]) * 0.4, p[1] + (canli[i][1] - p[1]) * 0.4]) : canli) : d ? koseler : null;
    const W = u.clientWidth, H = u.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (u.width !== Math.round(W * dpr)) { u.width = Math.round(W * dpr); u.height = Math.round(H * dpr); }
    const x = u.getContext('2d'), o = Math.min(W / v.videoWidth, H / v.videoHeight), ox = (W - v.videoWidth * o) / 2, oy = (H - v.videoHeight * o) / 2;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    u.dataset.durum = d ? d.tip : koseler ? 'kagit' : '';
    const kose = koseler || (d && [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9]].map(([a, b]) => [a * v.videoWidth, b * v.videoHeight]));
    if (!kose) return;
    const p = kose.map((z) => [ox + z[0] * o, oy + z[1] * o]), renk = !d ? '#ffffff' : d.tip === 'tamam' ? '#22c55e' : '#f59e0b';
    x.beginPath(); p.forEach((z, i) => (i ? x.lineTo(...z) : x.moveTo(...z))); x.closePath();
    if (d) { x.fillStyle = d.tip === 'tamam' ? 'rgba(34,197,94,.22)' : 'rgba(245,158,11,.22)'; x.fill(); }
    x.lineWidth = 4; x.lineJoin = 'round'; x.strokeStyle = renk; if (koseler) x.stroke();
    if (!d) return;
    const cx = p.reduce((t, z) => t + z[0], 0) / 4, cy = p.reduce((t, z) => t + z[1], 0) / 4, R = Math.max(30, Math.min(64, Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) * 0.17));
    x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fillStyle = renk; x.fill();
    x.beginPath(); x.moveTo(cx - R * 0.45, cy + R * 0.02); x.lineTo(cx - R * 0.12, cy + R * 0.36); x.lineTo(cx + R * 0.48, cy - R * 0.34); x.lineWidth = R * 0.2; x.lineCap = 'round'; x.strokeStyle = '#fff'; x.stroke();
    x.font = '600 16px sans-serif'; x.textAlign = 'center';
    [d.ad, d.alt].filter(Boolean).forEach((m, i) => { const g = Math.min(W - 16, x.measureText(m).width + 20), y = cy + R + 12 + i * 30; x.fillStyle = 'rgba(16,22,20,.82)'; x.fillRect(cx - g / 2, y, g, 27); x.fillStyle = '#fff'; x.fillText(m, cx, y + 19, g - 12); });
  }
  function sayacMetni() { const a = havuz ? havuz.arkada() : 0, y = havuz && T.akis ? havuz.yardimci() : 0; return [T.sayfalar.length + ' kâğıt', a ? a + ' tanesi arkada okunuyor' : '', T.kacan ? T.kacan + ' okunamadı' : '', y ? y + ' cihaz yardım ediyor' : ''].filter(Boolean).join(' · '); }
  function sayacYaz() { const e = document.querySelector('.kamera-sayac'); if (e) e.textContent = sayacMetni(); }
  async function elleCek() {
    const v = T.video;
    if (!v) return;
    const c = tuval(v, v.videoWidth, v.videoHeight, 3200);
    if (!await tuvalOku(c)) { const s = await sayfaAl(c, true); if (!s.kod) s.tuval = async () => c; }
    listeYenile();
  }

  // ---------- PDF ----------
  function pdfAdi() {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    const o = N().veri().oturumlar.find((x) => T.sayfalar.some((s) => s.oturum === x.id));
    return 'tarama-' + (o ? o.sinavlar.map((s) => s.ad).join('-').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40) + '-' : '') + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.pdf';
  }
  async function pdfVer(paylas) {
    await N().ver(pdfAdi(), P.yaz(T.sayfalar.filter((s) => s.jpeg)), 'application/pdf', paylas);
  }

  // ---------- Tara ekranı ----------
  function taraEkrani() {
    const kok = h('section', { sinif: 'ekran dar', 'data-test': 'tara' });
    if (!havuz) setTimeout(() => havuzAc().catch((e) => console.warn(e)), 400); // işçiler kamera açılmadan hazır olsun
    if (!T.akis) kok.append(h('h1', null, 'Tara'));
    if (!T.akis) kok.append(h('p', { sinif: 'ipucu' }, 'Kâğıtları art arda kameraya göster, tik beklemeden sıradakine geçebilirsin: okunmayanlar arkada okunur. Yazıcıda topluca tarattığın PDF\'i de yükleyebilirsin: yoklama ve optik karışık, sayfalar ters ya da yan olabilir, panel ayırır.'));
    bekleyenleriYerlestir();
    const he = hedef(), degis = (x) => { T.hedef = x; bekleyenleriYerlestir(); N().ciz(); };
    const kamYer = h('div'); kok.append(kamYer);
    if (oturumlar().length) kok.append(N().alan('Optikler hangi sınavın?', h('select', { 'data-test': 'tara-hedef', value: T.hedef, onchange: (e) => degis(e.target.value) },
      h('option', { value: '' }, he && !T.hedef ? 'Kendiliğinden: ' + oturumAdi(he.oturum) : 'Kendiliğinden: öğrencinin yerleştiği sınav'), oturumlar().filter((o) => o.sinavlar.length).flatMap((o) => (o.yerlesim ? [[o.id + '|' + o.sinavlar[0].id, oturumAdi(o)]] : o.sinavlar.map((s) => [o.id + '|' + s.id, s.ad + ' · ' + o.tarih.split('-').reverse().join('.')]))).map(([k, ad]) => h('option', { value: k }, ad)))));
    const askida = T.sayfalar.filter((s) => s.sinavBekliyor).length;
    if (askida) kok.append(h('div', { sinif: 'soru-serit', role: 'status', 'data-test': 'sinav-sor' }, h('strong', null, askida + ' optik okundu. Hangi sınavın?'), h('div', { sinif: 'eylemler' }, oturumlar().filter((o) => o.sinavlar.length).slice(-6).reverse().map((o) => h('button', { type: 'button', sinif: 'dugme', onclick: () => degis(o.id + '|' + o.sinavlar[0].id) }, oturumAdi(o))))));
    if (T.akis) {
      kamYer.append(h('div', { sinif: 'kamera' }, T.video, T.ustu, h('div', { sinif: 'kamera-sayac', 'data-test': 'sayac' }, sayacMetni()), h('div', { sinif: 'kamera-ileti ' + T.iletiTur, role: 'status' }, T.ileti)), h('div', { sinif: 'eylemler' },
        h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'kamera-kapat', onclick: () => { kameraKapat(); N().ciz(); } }, 'Bitti'),
        T.isikVar ? h('button', { type: 'button', sinif: 'dugme', 'aria-pressed': String(!!T.isik), onclick: async (e) => { T.isik = !T.isik; e.target.setAttribute('aria-pressed', String(T.isik)); try { await T.akis.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: T.isik }] }); } catch (_) { /* yanmadı */ } } }, 'Işık') : null,
        h('button', { type: 'button', sinif: 'bag', 'data-test': 'elle-cek', onclick: elleCek }, 'Elle çek'),
        h('button', { type: 'button', sinif: 'bag', 'data-test': 'form-tanit', onclick: () => { const c = tuval(T.video, T.video.videoWidth, T.video.videoHeight, 3200); kameraKapat(); tanit(c, true); } }, 'Bu formu tanıt')));
      setTimeout(() => { if (T.video && T.video.paused) T.video.play().catch(() => {}); }, 0); // yeniden çizimde video yerinden oynar
    } else {
      const secici = (accept, test) => h('input', { type: 'file', accept, multiple: true, hidden: true, 'data-test': test, onchange: (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) dosyaVer(f); } });
      const dosya = secici('.pdf,image/*', 'tarama-dosya'), foto = secici('image/*', 'foto-dosya');
      kok.append(h('div', { sinif: 'eylemler' },
        h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'kamera-ac', onclick: kameraAc }, 'Kamerayı aç'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'foto-yukle', onclick: () => foto.click() }, 'Fotoğrafları yükle'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'tarama-yukle', onclick: () => dosya.click() }, 'PDF yükle'), dosya, foto),
        h('p', { sinif: 'ipucu' }, 'Birden çok fotoğraf ya da PDF birlikte seçilebilir, sırası önemli değil. ' + (matchMedia('(pointer: coarse)').matches ? 'Galeride fotoğrafları seçip Paylaş → NSR Panel de olur.' : 'Bilgisayarda Ctrl ile birden çok seç ya da hepsini buraya sürükle.')));
      kok.append(h('details', { sinif: 'katla', 'data-test': 'taninan-formlar' }, h('summary', null, 'Tanıdığım optikler: ' + TN.tumu().slice(0, 6).map((f) => f.ad).join(', ') + (TN.tumu().length > 6 ? ' ve ' + (TN.tumu().length - 6) + ' tane daha' : '')), h('div', { sinif: 'taninan katla-ic' }, TN.tumu().map((f) => h('span', { sinif: 'rozet-salon tamam' }, f.ad, f.hazir ? h('span', { sinif: 'ikincil' }, ' hazır') : [globalThis.Katki.paylasDugme(f), 
        h('button', { type: 'button', sinif: 'bag', title: 'Bu form tanımını başka bilgisayara ya da telefona ver', onclick: () => N().ver('form-' + f.ad.replace(/[^\p{L}\p{N}]+/gu, '-') + '.json', new TextEncoder().encode(JSON.stringify({ nsrForm: 1, sablon: f })), 'application/json') }, 'paylaş'),
        h('button', { type: 'button', sinif: 'bag tehlike', 'aria-label': f.ad + ' formunu sil', onclick: () => TN.sil(f.id) }, 'sil')])), h('span', { sinif: 'ikincil' }, 'Başka bir yayınevinin optiğiyse kamerayı aç, kâğıdı gösterip "Bu formu tanıt"a bas; bir kez tanıtman yeter.'))));
      kok.append(globalThis.Formlar.arayuz());
    }
    if (T.islem) kok.append(h('p', { sinif: 'islem', role: 'status', 'data-test': 'islem' }, h('span', null, T.islem), T.toplu ? h('button', { type: 'button', sinif: 'bag', 'data-test': 'toplu-dur', onclick: () => { T.toplu.dur = true; } }, 'Durdur') : null));
    else if (!T.akis) kok.append(ozetOge() || '');
    const ak = aktifOturum();
    if (ak && ak.yerlesim) { const l = KT.liste(N().veri(), ak), n = l.filter((x) => x.optik).length; if (n) kok.append(h('div', { sinif: 'eksik-serit' }, h('span', { 'data-test': 'optik-durum' }, h('strong', null, n + ' / ' + l.length), ' öğrencinin optiği okundu'), h('button', { type: 'button', sinif: 'dugme' + (T.akis ? '' : ' ana-dugme'), 'data-test': 'eksik-ac', onclick: () => N().git('eksik/' + ak.id) }, 'Eksik yoklaması'))); }
    kok.append(listeOge());
    return kok;
  }
  // Yalnız liste yenilenir: kamera görüntüsü yerinden oynamaz
  function listeYenile() {
    if (T.toplu) return;
    if (N().yol().ekran !== 'tara') return;
    const e = document.querySelector('#tarama-liste');
    if (e && e.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') { document.activeElement.addEventListener('blur', () => setTimeout(listeYenile, 200), { once: true }); return; } // hoca numara yazıyor
    if (e) e.replaceWith(listeOge());
    const o = aktifOturum(), d = document.querySelector('[data-test=optik-durum] strong'), l = o && o.yerlesim ? KT.liste(N().veri(), o) : [], n = l.filter((x) => x.optik).length;
    if (d) d.textContent = n + ' / ' + l.length;
    const e2 = document.querySelector('[data-test=sinav-sor] strong'), ask = T.sayfalar.filter((s) => s.sinavBekliyor).length;
    if (e2) e2.textContent = ask + ' optik okundu. Hangi sınavın?';
    if ((n && !d) || !!ask !== !!e2) N().ciz();
    sayacYaz();
  }
  const sayfaUnut = (s) => { if (s.kagit && havuz) havuz.unut(s.kagit); }; // silinen kâğıt yeniden gösterilirse baştan okunur
  async function sayfaDuzelt(s) {
    const o = N().veri().oturumlar.find((x) => x.id === s.oturum);
    if (!o || !o.optik || !o.optik[s.no]) { N().bildir('Bu optik silinmiş.'); return; }
    const y = await globalThis.Duzelt.ac(o, s.no, s);
    if (!y) return;
    if (y.sil) { T.sayfalar.splice(T.sayfalar.indexOf(s), 1); sayfaUnut(s); } else {
      const og = N().veri().ogrenciler.find((x) => x.no === y.no);
      s.no = y.no; s.supheli = 0; s.tur = 'tamam'; s.baslik = og.ad + ' · ' + og.sube; s.not = 'Elle düzeltildi'; s.elle = true; resimEsitle(s);
    }
    listeYenile();
  }
  function listeOge() {
    const kok = h('div', { id: 'tarama-liste' });
    if (T.sayfalar.length) {
      const og = N().veri().ogrenciler, hepsi = T.sayfalar, l = T.akis && !T.hepsi && hepsi.length > 15 ? hepsi.filter((s, i) => i >= hepsi.length - 8 || s.bekleyen) : hepsi;
      kok.append(h('h2', { sinif: 'alt-baslik' }, hepsi.length + ' sayfa'),
        h('div', { sinif: 'eylemler' },
          h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'pdf-kaydet', onclick: () => pdfVer(false) }, 'PDF kaydet'),
          mobil() ? h('button', { type: 'button', sinif: 'dugme', onclick: () => pdfVer(true) }, 'PDF paylaş') : null,
          h('button', { type: 'button', sinif: 'bag tehlike', onclick: () => { T.sayfalar = []; T.kacan = 0; T.ozet = null; if (havuz) havuz.sifirla(); N().ciz(); } }, 'Listeyi temizle')),
        h('div', { sinif: 'liste' }, l.map((s) => h('div', { sinif: 'satir tarama ' + s.tur, 'data-test': 'tarama' },
          h('span', { sinif: 'satir-orta' }, h('strong', null, s.baslik), s.sf ? h('span', { sinif: 'ikincil' }, s.sf + '. sayfa') : null, s.bilgi ? h('span', { sinif: 'ikincil', 'data-test': 'sayfa-bilgi' }, s.bilgi) : null, h('span', { sinif: s.tur === 'uyari' ? 'uyari-yazi' : 'ikincil' }, s.not),
            s.bekleyen ? h('span', { sinif: 'secenekler' }, h('input', { type: 'text', inputmode: 'numeric', placeholder: 'Öğrenci no', value: s.okunan, 'aria-label': 'Öğrenci no', oninput: (e) => { s.okunan = e.target.value.trim(); } }),
              h('button', { type: 'button', sinif: 'dugme kucuk', onclick: () => { if (!og.some((x) => x.no === s.okunan)) { N().bildir('Bu numara listede yok.'); return; } if (s.ata) s.ata(og.find((x) => x.no === s.okunan), '', true); else isle(s, s.bekleyen, s.okunan); N().ciz(); } }, 'Bu öğrenci')) : null, s.bekleyen ? globalThis.Sahip.kucuk(s, () => sahipSor(s)) : null),
          h('span', { sinif: 'satir-eylem' },
            s.tuval ? h('button', { type: 'button', sinif: 'dugme kucuk ana-dugme', 'data-test': 'sayfa-tanit', onclick: async () => { const c = await s.tuval(); T.sayfalar.splice(T.sayfalar.indexOf(s), 1); tanit(c, false); } }, 'Bu formu tanıt') : null,
            s.no && s.oturum ? h('button', { type: 'button', sinif: 'dugme kucuk' + (s.supheli ? ' ana-dugme' : ''), 'data-test': 'sayfa-duzelt', onclick: () => sayfaDuzelt(s) }, s.supheli ? 'Kontrol et' : 'Düzelt') : null,
            s.oturum && s.kod && s.kod.tur === 'yoklama' ? h('button', { type: 'button', sinif: 'dugme kucuk', onclick: () => N().git('katilim/' + s.oturum) }, 'Yoklama') : null,
            h('button', { type: 'button', sinif: 'dugme kucuk tehlike', 'aria-label': s.baslik + ' sayfasını sil', onclick: () => { T.sayfalar.splice(T.sayfalar.indexOf(s), 1); sayfaUnut(s); N().ciz(); } }, 'Sil')))).reverse()), l.length < hepsi.length ? h('button', { type: 'button', sinif: 'bag', onclick: () => { T.hepsi = true; listeYenile(); } }, 'Hepsini göster (' + hepsi.length + ')') : '');
    }
    return kok;
  }

  // ---------- Yoklama ekranı ----------
  const DURUM = { girdi: 'Girdi', girmedi: 'Girmedi', belirsiz: 'Bakılacak', bekliyor: 'Okunmadı' };
  const suzgec = {};
  function katilimEkrani(id) {
    const veri = N().veri(), o = veri.oturumlar.find((x) => x.id === id);
    if (!o || !o.yerlesim) { N().git('sinavlar'); return null; }
    const l = KT.liste(veri, o), oz = KT.ozet(l), s = suzgec[id] || (oz.bak ? 'belirsiz' : oz.girmedi ? 'girmedi' : 'hepsi');
    const kok = h('section', { sinif: 'ekran', 'data-test': 'katilim' });
    const txt = h('input', { type: 'file', accept: '.txt,.dat', hidden: true, 'data-test': 'optik-txt', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) txtYukle(o, f); } });
    kok.append(h('a', { sinif: 'geri', href: '#/sonuc/' + id }, '← ' + o.sinavlar.map((x) => x.ad).join(' + ')),
      h('div', { sinif: 'ekran-ust' }, h('h1', null, 'Yoklama ve optik'), h('div', { sinif: 'eylemler' },
        h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'taramaya-git', onclick: () => { T.hedef = o.id + '|' + o.sinavlar[0].id; N().git('tara'); } }, 'Kâğıt tara'),
        h('button', { type: 'button', sinif: 'dugme', onclick: () => N().git('eksik/' + id) }, 'Eksik yoklaması'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'okulizyon', onclick: () => okulizyon(o) }, 'Okulizyon dosyası'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'yoklama-excel', onclick: () => excel(o, l) }, 'Excel'),
        h('button', { type: 'button', sinif: 'dugme', onclick: () => txt.click() }, 'Optik okuyucu dosyası yükle'), txt)));
    kok.append(h('div', { sinif: 'ozetler', role: 'tablist' }, [['girdi', oz.girdi], ['girmedi', oz.girmedi], ['belirsiz', oz.bak], ['bekliyor', oz.bekliyor], ['hepsi', l.length]].map(([k, n]) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(s === k), sinif: 'ozet-kutu ' + k + (s === k ? ' secili' : ''), 'data-test': 'ozet-' + k, onclick: () => { suzgec[id] = k; N().ciz(); },
    }, h('b', null, String(n)), k === 'hepsi' ? 'Hepsi' : DURUM[k]))));
    const okunan = (o.yoklama || { salon: {} }).salon, dolu = o.yerlesim.salonlar.filter((x) => o.yerlesim.atamalar.some((a) => a.salonId === x.id));
    if (oz.optik) kok.append(h('p', { sinif: 'ikincil', 'data-test': 'optik-sayisi' }, oz.optik + ' optik okundu.'));
    kok.append(h('details', { sinif: 'katla', open: !Object.keys(okunan).length }, h('summary', null, 'Yoklama kâğıdı okunan salonlar: ' + dolu.filter((x) => okunan[x.id]).length + ' / ' + dolu.length),
      h('div', { sinif: 'secenekler katla-ic' }, dolu.map((x) => { const y = okunan[x.id]; return h('span', { sinif: 'rozet-salon' + (y ? (y.onay && !y.belirsiz ? ' tamam' : ' uyari') : ''), title: y ? (y.onay ? '' : 'Bitti kutusu işaretlenmemiş, herkes var sayıldı') : 'Okunmadı' }, x.ad + (y ? ' · ' + y.yok + ' yok' + (y.onay ? '' : ' (bitti işareti yok)') : '')); }))));
    const g = s === 'hepsi' ? l : l.filter((x) => (s === 'belirsiz' ? x.bak.length : x.durum === s)); // bakılacak kişi ayrıca "Girdi"de de sayılır
    if (!g.length) { kok.append(h('p', { sinif: 'ipucu' }, 'Bu listede kimse yok.')); return kok; }
    const yaz = (no, d) => { KT.elleYaz(o, no, d); N().degisti(); N().ciz(); };
    // Optikten okunanlar: yalnız listede en az bir kişide varsa sütun açılır
    const bosluk = (x) => { const c = x.optik.c.join(''), bos = c.split(' ').length - 1; return h('span', null, (c.length - bos) + ' işaretli', h('span', { sinif: 'ikincil' }, ' · ' + bos + ' boş')); };
    const ek = [
      ['Kitapçık', 'kitapcik', (x) => x.optik.k, (x) => (x.optik.k ? h('b', null, x.optik.k) : x.kitapsiz ? h('span', { sinif: 'uyari-yazi' }, 'yok') : '')],
      ['Alan', 'alan', (x) => x.optik.b && x.optik.b.alan, (x) => (x.optik.b || {}).alan || ''],
      ['Cevaplar', 'cevap', (x) => x.optik.c && x.optik.c.length, bosluk],
      ['T.C.', 'tc', (x) => globalThis.TcKimlik.tcsi(veri, x.no, (x.optik.b || {}).tc), (x) => globalThis.TcKimlik.tcsi(veri, x.no, (x.optik.b || {}).tc) || h('span', { sinif: 'ikincil' }, 'yok')],
    ].filter(([, , var_]) => g.some((x) => x.optik && var_(x)));
    kok.append(h('div', { sinif: 'tablo-kay', 'data-kay': 'katilim' }, h('table', { sinif: 'tablo ekran-tablo katilim-tablo' },
      h('thead', null, h('tr', null, ['No', 'Ad soyad', 'Şube'].concat(ek.map((x) => x[0]), ['Salon / yer', 'Durum', '']).map((x) => h('th', null, x)))),
      h('tbody', null, g.map((x) => h('tr', { 'data-test': 'katilim-satir', 'data-no': x.no, 'data-durum': x.durum },
        h('td', null, x.no), h('td', { sinif: 'k-ad' }, x.ad), h('td', null, x.sube), ek.map(([baslik, ad, , yaz_]) => h('td', { sinif: 'k-' + ad, 'data-baslik': baslik, 'data-test': 'k-' + ad }, x.optik ? yaz_(x) : null)), h('td', { sinif: 'k-salon' }, x.salon + (x.yerNo ? ' / ' + x.yerNo : '')),
        h('td', { sinif: 'k-durum' }, h('span', { sinif: 'durum-r ' + x.durum }, DURUM[x.durum]), x.bak.length ? h('div', { sinif: 'uyari-yazi', 'data-test': 'bak-neden' }, x.bak.join(' · ')) : null, x.neden === 'elle' ? h('div', { sinif: 'ikincil' }, 'elle') : null,
          x.optik ? h('button', { type: 'button', sinif: x.optik.s || x.kitapsiz ? 'dugme kucuk ana-dugme' : 'bag', 'data-test': 'cevaplar', onclick: () => cevapPenceresi(o, x) }, x.optik.s || x.kitapsiz ? 'Kontrol et' : 'Optiği gör') : null),
        h('td', { sinif: 'islem' }, x.durum !== 'girdi' ? h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': 'girdi-yap', onclick: () => yaz(x.no, 'var') }, 'Girdi') : null,
          x.durum !== 'girmedi' ? h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': 'girmedi-yap', onclick: () => yaz(x.no, 'yok') }, 'Girmedi') : null,
          x.neden === 'elle' ? h('button', { type: 'button', sinif: 'bag', onclick: () => yaz(x.no, null) }, 'Geri al') : null)))))));
    return kok;
  }
  // ---------- Eksik yoklaması: tarama bitince optiği okunmayanlar ----------
  function eksikEkrani(id) {
    const veri = N().veri(), o = oturumlar().find((x) => x.id === id);
    if (!o || !o.yerlesim) { N().git('tara'); return null; }
    const l = KT.liste(veri, o), eksik = l.filter((x) => !x.optik), kok = h('section', { sinif: 'ekran dar', 'data-test': 'eksik' }), sahipsiz = T.sayfalar.filter((s) => s.oturum === id && s.bekleyen && s.ata), a = havuz ? havuz.arkada() : 0;
    const yaz = (nolar, d) => { nolar.forEach((no) => KT.elleYaz(o, no, d)); N().degisti(); N().ciz(); };
    kok.append(h('a', { sinif: 'geri', href: '#/tara' }, '← Tara'), h('h1', null, 'Eksik yoklaması'), h('p', { sinif: 'ikincil' }, oturumAdi(o)),
      h('p', { sinif: 'eksik-ozet', 'data-test': 'eksik-ozet' }, h('strong', null, (l.length - eksik.length) + ' / ' + l.length), ' optik okundu. ', eksik.length ? eksik.length + ' öğrencinin optiği yok.' : 'Eksik yok.'),
      a ? h('p', { sinif: 'ikincil', role: 'status' }, a + ' kâğıt hâlâ arkada okunuyor.') : '');
    if (sahipsiz.length) kok.append(h('h2', { sinif: 'alt-baslik' }, 'Sahibi bulunamayan ' + sahipsiz.length + ' kâğıt'), h('div', { sinif: 'liste' }, sahipsiz.map((s) => h('div', { sinif: 'satir tarama uyari', 'data-test': 'sahipsiz' }, h('span', { sinif: 'satir-orta' }, h('strong', null, s.baslik), h('span', { sinif: 'uyari-yazi' }, s.not),
      h('select', { 'aria-label': 'Bu kâğıt kimin', 'data-test': 'sahip-sec', onchange: (e) => { const k = veri.ogrenciler.find((x) => x.no === e.target.value); if (k) { s.ata(k, '', true); N().ciz(); } } }, h('option', { value: '' }, 'Bu kâğıt kimin?'), eksik.map((x) => h('option', { value: x.no }, x.ad + ' · ' + x.sube + ' · ' + x.no))), globalThis.Sahip.kucuk(s, () => sahipSor(s)))))));
    const salonlar = [...new Set(l.map((x) => x.salon))];
    for (const s of salonlar) {
      const e = eksik.filter((x) => x.salon === s), n = l.filter((x) => x.salon === s).length; if (!e.length) continue;
      kok.append(h('div', { sinif: 'eksik-bas' }, h('h2', { sinif: 'alt-baslik' }, (s || 'Salonu yok') + ' · ' + e.length + ' eksik'), h('span', { sinif: 'ikincil' }, (n - e.length) + ' / ' + n + ' okundu'),
        e.length > 1 ? h('button', { type: 'button', sinif: 'bag', 'data-test': 'hepsi-girmedi', onclick: () => yaz(e.map((x) => x.no), 'yok') }, 'Hepsi girmedi') : null),
      h('div', { sinif: 'liste' }, e.map((x) => { const d = x.neden === 'elle' ? x.durum : ''; return h('div', { sinif: 'satir tarama' + (d === 'girmedi' ? '' : ' uyari'), 'data-test': 'eksik-satir', 'data-no': x.no }, h('span', { sinif: 'satir-orta' }, h('strong', null, x.ad), h('span', { sinif: 'ikincil' }, [x.sube, x.no, x.yerNo && x.yerNo + '. yer', x.neden !== 'elle' && x.neden === 'yoklama' && 'yoklama kâğıdında yok yazıyor', d === 'girdi' && 'girdi ama kâğıdı yok'].filter(Boolean).join(' · '))),
        h('span', { sinif: 'satir-eylem' }, [['girmedi', 'yok', 'Girmedi'], ['girdi', 'var', 'Girdi']].map(([k, v, ad]) => h('button', { type: 'button', sinif: 'dugme kucuk' + (d === k ? ' ana-dugme' : ''), 'aria-pressed': String(d === k), 'data-test': 'eksik-' + k, onclick: () => yaz([x.no], d === k ? null : v) }, ad)))); })));
    }
    kok.append(h('div', { sinif: 'eylemler' }, h('button', { type: 'button', sinif: 'dugme', onclick: () => { N().git('tara'); setTimeout(kameraAc, 50); } }, 'Eksikleri tara'), h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'eksik-okulizyon', onclick: () => okulizyon(o) }, 'Okulizyon dosyası'), h('button', { type: 'button', sinif: 'bag', onclick: () => N().git('katilim/' + id) }, 'Bütün yoklama')));
    return kok;
  }
  // Başka cihaz bu kâğıdın resmini istiyor
  async function sayfaVer(o, no) {
    const s = T.sayfalar.find((x) => x.oturum === o && x.no === no && x.jpeg), ot = oturumlar().find((x) => x.id === o); if (!ot || !ot.optik || !ot.optik[no]) return null;
    if (s && s.kutu) return { jpeg: s.jpeg, w: s.w, h: s.h, kutular: resimKutular(s, ot.optik[no]) };
    const r = await globalThis.Resim.oku(o, no); return r ? { jpeg: r.jpeg, w: r.w, h: r.h, kutular: r.kutular } : null; // listede yoksa bu cihazda saklanan resim
  }
  // Başka cihazdan kayıt geldi: kamera açıkken yalnız liste yenilenir
  function uzaktan() { if (T.akis) listeYenile(); return !!T.akis; }
  const formBul = (o, sinavId) => o.sinavlar.find((s) => s.id === sinavId);

  async function cevapPenceresi(o, x) {
    let s = T.sayfalar.find((y) => y.oturum === o.id && y.no === x.no && y.jpeg && y.kutu);
    const sakli = (r) => ({ jpeg: r.jpeg, w: r.w, h: r.h, kutu: (b, i) => (r.kutular[b] || [])[i] });
    globalThis.Resim.supur();
    if (!s) { const r = await globalThis.Resim.oku(o.id, x.no); if (r) s = sakli(r); } // bu cihazda saklanan resim
    if (!s) { const r = await globalThis.Ag.resimIste(o.id, x.no); if (r) s = sakli(r); } // kâğıt telefonda tarandıysa resmi oradan gelir
    if (o.optik[x.no] && await globalThis.Duzelt.ac(o, x.no, s)) N().ciz();
  }

  // ---------- Okulizyon ----------
  function sinavSec(o, secili, degis) {
    return o.sinavlar.length > 1 ? N().alan('Hangi sınav?', h('select', { value: secili, 'data-test': 'oz-sinav', onchange: (e) => degis(e.target.value) }, o.sinavlar.map((s) => h('option', { value: s.id }, s.ad)))) : null;
  }
  // 12/C ile 12/Ç gibi, Türkçe harf kalkınca aynı olan şubeler → "12/C ve 12/Ç" ya da ''
  function subeCakisir(l) {
    const m = new Map(), sade = (x) => x.toLocaleUpperCase('tr').replace(/[ÇĞİÖŞÜ]/g, (c) => ({ 'Ç': 'C', 'Ğ': 'G', 'İ': 'I', 'Ö': 'O', 'Ş': 'S', 'Ü': 'U' })[c]);
    for (const x of new Set(l.map((k) => M.subeDuzelt(k.sube)))) { const k = sade(x); if (m.has(k)) return m.get(k) + ' ve ' + x; m.set(k, x); }
    return '';
  }
  async function okulizyon(o) {
    const veri = N().veri(), d = KT.duzenTamamla(JSON.parse(JSON.stringify(veri.optikDuzen || KT.VARSAYILAN())));
    let sid = o.sinavlar[0].id, acik = !veri.optikDuzen, kayan = null; const kimHepsi = new Set(); // kayan: {ad: [kayan alanlar], once: önceki düzen}
    const govde = h('div', { sinif: 'okulizyon' });
    const kisiler = () => KT.liste(veri, o).filter((x) => x.sinavId === sid && x.optik && x.durum !== 'girmedi');
    const ciz = () => {
      const f = N().formAl(formBul(o, sid)), l = kisiler(), hata = KT.cakisan(d, f);
      const optiksiz = KT.liste(veri, o).filter((x) => x.sinavId === sid && !x.optik && x.durum === 'girdi'), kitapsiz = l.filter((x) => x.kitapsiz), suph = l.filter((x) => x.optik.s);
      // Kim olduğu yazılır; dokununca o öğrencinin optiği açılır, dönünce burası yenilenir
      const kimler = (kl, metin, test) => (kl.length ? h('div', { sinif: 'oz-kimler', 'data-test': test }, h('p', { sinif: 'uyari-yazi' }, metin), h('div', { sinif: 'secenekler' }, kl.slice(0, kimHepsi.has(test) ? kl.length : 8).map((x) => (x.optik ? h('button', { type: 'button', sinif: 'dugme kucuk', 'data-no': x.no, onclick: async () => { await cevapPenceresi(o, x); ciz(); } }, x.ad + ' · ' + x.sube + (test === 'oz-suph' ? ' · ' + x.optik.s + ' soru' : '')) : h('span', { sinif: 'rozet-salon uyari' }, x.ad + ' · ' + x.sube))),
        kl.length > 8 && !kimHepsi.has(test) ? h('button', { type: 'button', sinif: 'bag', onclick: () => { kimHepsi.add(test); ciz(); } }, 'Hepsi (' + kl.length + ')') : null)) : null);
      const sayi = (v, yaz, t) => h('input', { type: 'number', min: 0, max: 999, value: String(v), 'data-test': t, 'aria-label': t, onchange: (e) => { const once = JSON.stringify(d), ne = t.replace(/^(bas|uzun)-/, ''), a0 = d.alanlar.find((x) => x.a === ne), yeniMi = !!a0 && !a0.u; yaz(Math.max(0, Number(e.target.value) || 0)); const l = KT.duzenYerlestir(d, f, ne, yeniMi && a0.u > 0); kayan = l.length ? { ad: l, once } : null; ciz(); } });
      const tik = (v) => h('td', { sinif: 'oz-tik' + (v ? ' var' : '') }, v ? '✓' : '—');
      const sabit = d.alanlar.map((a) => h('tr', null, tik(a.u), h('td', null, KT.ALANLAR[a.a]), h('td', null, sayi(a.b, (v) => { a.b = v; }, 'bas-' + a.a)), h('td', null, sayi(a.u, (v) => { a.u = v; }, 'uzun-' + a.a))));
      const cevap = KT.duzenTablosu(d, f).slice(-f.bolumler.length).map((x, i) => h('tr', null, tik(true), h('td', null, x.ad), h('td', null, i ? String(x.b) : sayi(d.cevap, (v) => { d.cevap = v; }, 'bas-cevap')), h('td', null, String(x.u))));
      const odak = govde.contains(document.activeElement) ? document.activeElement.dataset.test : '', kay = govde.closest('dialog') ? govde.closest('dialog').scrollTop : 0;
      govde.replaceChildren(...[
        sinavSec(o, sid, (v) => { sid = v; ciz(); }),
        h('p', { 'data-test': 'oz-sayi' }, h('strong', null, l.length + ' öğrencinin optiği'), ' dosyaya yazılacak.', null),
        kimler(kitapsiz, kitapsiz.length + ' öğrencinin kitapçık türü okunmadı. Okulizyon cevap anahtarını buna göre seçer; dokun, kâğıda bakıp seç.', 'oz-kitapcik'),
        kimler(suph, suph.length + ' öğrencide emin olamadığım sorular var. Dokun, kâğıda bakıp düzelt.', 'oz-suph'),
        kimler(optiksiz, optiksiz.length + ' kişi sınava girmiş görünüyor ama optiği yok.', 'oz-optiksiz'),
        d.alanlar.some((a) => a.a === 'tc' && a.u) ? h('p', { sinif: 'ikincil', 'data-test': 'oz-tc' }, ((t) => t + ' öğrencinin T.C. numarası yazılacak' + (t < l.length ? ', ' + (l.length - t) + ' öğrencininki bilinmiyor.' : '.'))(l.filter((x) => globalThis.TcKimlik.tcsi(veri, x.no, (x.optik.b || {}).tc)).length)) : null,
        h('details', { sinif: 'katla', open: acik, 'data-test': 'oz-duzen', ontoggle: (e) => { if (e.target.isConnected) acik = e.target.open; } }, h('summary', null, 'Sütun düzeni (Okulizyon\'a bir kez tanıtılır)'), h('div', { sinif: 'katla-ic' },
          h('ol', { sinif: 'ikincil' }, h('li', null, 'Okulizyon\'da Sınav Yükleme sayfasını aç, "Optik form seçiniz" yanındaki + ile yeni form ekle.'), h('li', null, 'Açılan "Optik Form" penceresinde aşağıda ✓ olan satırların kutusunu işaretle, Baş. ve Uz. sayılarını aynen yaz. ', h('strong', null, 'Sağdaki Test-1, Test-2… kutularını da işaretle: işaretlenmezse cevaplar okunmaz.')), h('li', null, 'Adı, Soyadı ve Sınıf kutularını boş bırak; onların yerine Ad, Soyad ile Sınıf-Sınıf ve Sınıf-Şube kullanılır. Sonra Kaydet.')),
          h('table', { sinif: 'tablo' }, h('thead', null, h('tr', null, ['İşaretle', 'Alan', 'Baş.', 'Uz.'].map((x) => h('th', null, x)))), h('tbody', null, sabit, cevap)),
          kayan ? h('p', { sinif: 'uyari-yazi', role: 'status', 'data-test': 'oz-kayan' }, 'Üst üste binmesin diye kaydırdım: ' + kayan.ad.join(', ') + '. Okulizyon\'daki tanımı da yeni sayılara göre değiştir. ', h('button', { type: 'button', sinif: 'bag', 'data-test': 'oz-geri', onclick: () => { const e = JSON.parse(kayan.once); d.alanlar = e.alanlar; d.cevap = e.cevap; kayan = null; ciz(); } }, 'Geri al')) : null)),
        hata ? h('p', { sinif: 'hata-yazi', 'data-test': 'oz-hata' }, hata) : null,
        N().alan('İsimlerdeki harfler', h('select', { value: d.harf || 'sade', 'data-test': 'oz-harf', onchange: (e) => { d.harf = e.target.value; ciz(); } }, h('option', { value: 'sade' }, 'Türkçe harfsiz (AYSE CELIK), her sistem okur'), h('option', { value: 'tr' }, 'Türkçe harfli (AYŞE ÇELİK)'))),
        d.harf !== 'tr' && subeCakisir(l) ? h('p', { sinif: 'uyari-yazi', 'data-test': 'oz-sube' }, 'Okulda ' + subeCakisir(l) + ' şubeleri var; Türkçe harfsiz yazınca ikisi aynı görünür. Türkçe harfli seç.') : null,
        l.length && !hata ? h('pre', { sinif: 'onizleme', 'data-test': 'oz-onizleme' }, KT.txtYaz(d, f, l.slice(0, 3), veri)) : null,
        h('p', { sinif: 'ipucu' }, 'Sonra Okulizyon: Sınav Yükleme → sınavı seç → optik formu seç → Dosyaları Seç → Gönder → Değerlendir. Yayınevi denemelerinde cevap anahtarı seçtiğin sınavla gelir, buraya eklemen gerekmez.')].filter(Boolean));
      if (odak) { const e = govde.querySelector('[data-test="' + odak + '"]'); if (e) e.focus({ preventScroll: true }); } if (govde.closest('dialog')) govde.closest('dialog').scrollTop = kay;
    };
    ciz();
    const ok = await N().pencere({
      baslik: 'Okulizyon dosyası', govde, tamam: 'Dosyayı hazırla', test: 'okulizyon-pencere',
      kontrol: () => { if (KT.cakisan(d, N().formAl(formBul(o, sid)))) return false; if (!kisiler().length) { N().bildir('Bu sınavda okunmuş optik yok.'); return false; } return true; },
    });
    if (!ok) return;
    veri.optikDuzen = d; N().degisti();
    const s = formBul(o, sid);
    N().ver('okulizyon-' + s.ad.replace(/[^\p{L}\p{N}]+/gu, '-') + '-' + o.tarih + '.txt', KT.win1254(KT.txtYaz(d, N().formAl(s), kisiler(), veri)), 'text/plain');
  }
  // Okulun kendi optik okuyucusunun dosyası (aynı sütun düzeninde)
  async function txtYukle(o, f) {
    const veri = N().veri(), d = veri.optikDuzen || KT.VARSAYILAN();
    let sid = o.sinavlar[0].id;
    const b = new Uint8Array(await f.arrayBuffer());
    let metin;
    try { metin = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { metin = new TextDecoder('windows-1254').decode(b); }
    const govde = h('div'), oku = () => KT.txtOku(d, N().formAl(formBul(o, sid)), metin);
    const no = new Set(veri.ogrenciler.map((x) => x.no));
    const ciz = () => {
      const l = oku(), bilinen = l.filter((x) => no.has(x.no));
      govde.replaceChildren(...[sinavSec(o, sid, (v) => { sid = v; ciz(); }), h('p', null, l.length + ' satırın ' + bilinen.length + ' tanesinde numara listedeki öğrenciyle eşleşti.'),
        h('pre', { sinif: 'onizleme' }, metin.split(/\r?\n/).slice(0, 3).join('\n')),
        bilinen.length < l.length ? h('p', { sinif: 'uyari-yazi' }, 'Eşleşme azsa sütunlar farklıdır: Okulizyon dosyası penceresindeki sütun düzenini optik okuyucununkine göre değiştir.') : null].filter(Boolean));
    };
    ciz();
    if (!await N().pencere({ baslik: 'Optik okuyucu dosyası', govde, tamam: 'Yükle', test: 'txt-pencere' })) return;
    let n = 0;
    o.optik = o.optik || {};
    for (const x of oku()) if (no.has(x.no)) { o.optik[x.no] = { sinavId: sid, k: x.k, c: x.c, s: 0, z: new Date().toISOString() }; n++; }
    N().degisti(); N().ciz();
    N().bildir(n + ' öğrencinin optiği yüklendi.');
  }

  function excel(o, l) {
    const X = globalThis.Xlsx, ad = new Map(o.sinavlar.map((s) => [s.id, s.ad]));
    const ust = (b, n) => [[b + ' · ' + o.sinavlar.map((s) => s.ad).join(' + ')], [[N().veri().okul, o.tarih + ' ' + o.saat, n + ' öğrenci'].filter(Boolean).join(' · ')]];
    const sayfa = (b, g) => ({ ad: b, genislikler: [10, 12, 32, 24, 20, 8, 14], baslikSatiri: 2, rapor: true, orta: [0, 1, 5], satirlar: ust(b, g.length).concat([['Şube', 'No', 'Ad Soyad', 'Sınav', 'Salon', 'Yer', 'Durum']], g.map((x) => [x.sube, x.no, x.ad, ad.get(x.sinavId) || '', x.salon, x.yerNo, DURUM[x.durum]])) });
    const sirali = l.slice().sort((a, b) => M.trSirala(a.sube, b.sube) || M.trSirala(a.no, b.no));
    N().ver('yoklama-' + o.tarih + '-' + o.saat.replace(':', '') + '.xlsx', X.olustur([sayfa('Girmeyenler', sirali.filter((x) => x.durum === 'girmedi')), sayfa('Yoklama', sirali)]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  globalThis.Ag.dinle(yardimBak);
  globalThis.Tara = { sayfalar: () => T.sayfalar, isciAc, sayfaVer, uzaktan, _havuz: () => havuz, taraEkrani, katilimEkrani, eksikEkrani, dosyaVer, gelenKontrol, kameraKapat };
})();
