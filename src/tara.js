/* Tarama ve yoklama ekranları. arayuz.js'in verdiği yardımcılarla çalışır (globalThis.NSR). */
(function () {
  'use strict';
  const O = globalThis.Okuyucu, KT = globalThis.Katilim, K = globalThis.Kagit, P = globalThis.Pdf, M = globalThis.Motor, TN = globalThis.Tanit;
  const N = () => globalThis.NSR;
  const h = (...a) => N().h(...a);
  const T = { akis: null, video: null, sayfalar: [], gorulen: new Set(), onceki: '', ileti: '', iletiTur: '', islem: '', zm: 0, sure: 0, hedef: '', sonForm: '', mesgul: false };
  const mobil = () => globalThis.NSRMobil || null;

  // ---------- resim → sayfa ----------
  function tuval(kaynak, w, h2, enUzun) {
    const o = Math.min(1, (enUzun || Infinity) / Math.max(w, h2)), c = document.createElement('canvas');
    c.width = Math.round(w * o); c.height = Math.round(h2 * o);
    c.getContext('2d', { willReadFrequently: true }).drawImage(kaynak, 0, 0, c.width, c.height);
    return c;
  }
  const pikseller = (c) => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
  const jpeg = (c, kalite) => new Promise((coz) => c.toBlob(async (b) => coz(new Uint8Array(await b.arrayBuffer())), 'image/jpeg', kalite));
  function rgbaTuval(q) { const c = document.createElement('canvas'); c.width = q.w; c.height = q.h; c.getContext('2d').putImageData(new ImageData(q.data, q.w, q.h), 0, 0); return c; }
  function griTuval(g) { const d = new Uint8ClampedArray(g.w * g.h * 4); for (let i = 0, j = 0; j < g.g.length; i += 4, j++) { d[i] = d[i + 1] = d[i + 2] = g.g[j]; d[i + 3] = 255; } return rgbaTuval({ data: d, w: g.w, h: g.h }); }
  // PDF temiz görünür, yeniden de okunabilir (150 dpi)
  const duzlestir = (k, resim) => rgbaTuval({ data: O.duzlestir(k, resim, 1240, 1754), w: 1240, h: 1754 });

  // ---------- yayınevi formu (QR'sız) ----------
  const hedef = () => { const [o, s] = T.hedef.split('|'), ot = N().veri().oturumlar.find((x) => x.id === o); return ot && ot.sinavlar.some((x) => x.id === s) ? { oturum: ot, sinav: ot.sinavlar.find((x) => x.id === s) } : null; };
  const formAnahtar = (no) => 'f:' + T.hedef + ':' + no;
  // Okunmuş yayınevi formunu öğrenciye yazar, sayfayı listeye koyar. o: Sablon.oku sonucu, im: düz gri resim
  async function formYaz(sablon, o, im) {
    const he = hedef(), { og, uyari } = TN.ogrenciBul(N().veri().ogrenciler, o.no, o.ad), s = { z: Date.now(), kod: null, oturum: he.oturum.id, supheli: o.supheli, kutu: (b, i) => globalThis.Sablon.satirKutusu(sablon, b, i) };
    T.sonForm = sablon.id;
    s.ata = (kisi, not) => {
      he.sinav.form = globalThis.Sablon.form(sablon);
      (he.oturum.optik = he.oturum.optik || {})[kisi.no] = { sinavId: he.sinav.id, k: o.kitapcik, c: o.cevaplar, s: o.supheli, q: o.suph, z: new Date().toISOString() };
      const eski = T.sayfalar.findIndex((x) => x !== s && x.anahtar === formAnahtar(kisi.no));
      if (eski >= 0) T.sayfalar.splice(eski, 1);
      s.anahtar = formAnahtar(kisi.no); s.no = kisi.no; T.gorulen.add(s.anahtar);
      s.baslik = kisi.ad + ' · ' + kisi.sube; s.bekleyen = null;
      const bos = o.cevaplar.join('').split(' ').length - 1;
      s.not = sablon.ad + (bos ? ' · ' + bos + ' boş' : '') + (o.supheli ? ' · ' + o.supheli + ' soruya bak' : '') + (not ? ' · ' + not : '');
      s.tur = o.supheli || not ? 'uyari' : 'tamam';
      N().degisti();
    };
    if (og) s.ata(og, uyari); else { s.baslik = 'Kimin optiği?'; s.not = 'Formda ' + [o.no && 'numara ' + o.no, o.ad && '"' + o.ad + '"'].filter(Boolean).join(', ') + (o.no || o.ad ? ' yazıyor, listede yok.' : 'numara ve isim işaretlenmemiş.'); s.tur = 'uyari'; s.bekleyen = true; s.okunan = o.no; s.anahtar = formAnahtar('?' + o.no + '|' + o.ad); T.gorulen.add(s.anahtar); }
    s.jpeg = await jpeg(griTuval(im), 0.75); s.w = im.w; s.h = im.h;
    T.sayfalar.push(s);
    return s;
  }
  // Dosyadan gelen sayfa: tanıtılmış formlardan biriyse okur; değilse hata (kod FORM_YENI)
  async function formAl(c) {
    const r = TN.tuvalGri(c), b = await TN.bul(r, T.sonForm);
    if (!b) throw Object.assign(new Error('Bu formu tanımıyorum.'), { kod: 'FORM_YENI' });
    const k = globalThis.Sablon.hizala(b.F, r, b.kaba);
    return { s: await formYaz(b.sablon, globalThis.Sablon.oku(b.F, k), k.im) };
  }
  // Yeni formu tanıtır; bitince aynı kâğıt okunur, kamera açıksa sürer
  function tanit(c, kamerali) {
    const he = hedef();
    if (!he) { N().bildir('Önce yukarıdan bu optiklerin hangi sınava ait olduğunu seç.'); return; }
    TN.ac(c, he, async () => {
      try { await formAl(c); } catch (e) { console.warn(e); }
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
    if (k) T.gorulen.add(anahtar(k.kod));
    const ayni = k && !(k.kod.tur === 'optik' && !k.kod.no) ? T.sayfalar.findIndex((x) => x.kod && anahtar(x.kod) === anahtar(k.kod)) : -1;
    if (ayni >= 0) T.sayfalar[ayni] = s; else T.sayfalar.push(s);
    return s;
  }
  // Panelin bastığı formda bir sorunun yeri (sayfaya oranla)
  function basiliKutu(form, b, i) { const d = K.optik(form), q = d.sorular.find((x) => x.bolum === b && x.no === i + 1); return q && [(q.x + d.sikX(0) - 3) / K.EN, (q.y - 2.9) / K.BOY, (d.sikX(form.sik - 1) - d.sikX(0) + 6) / K.EN, 5.8 / K.BOY]; }
  const anahtar = (k) => [k.tur, k.oturum, k.salon || '', k.ozet || k.form, k.no || ''].join(':');
  function isle(s, k, no, okuma) {
    try {
      const r = k.kod.tur === 'yoklama' ? KT.yoklamaIsle(N().veri(), k, okuma) : KT.optikIsle(N().veri(), k, no, okuma);
      s.baslik = r.baslik; s.oturum = r.oturum.id; s.bekleyen = null; s.tur = 'tamam';
      if (r.tur === 'yoklama') {
        s.not = (r.yok ? r.yok + ' kişi yok' : 'Herkes var') + (r.belirsiz ? ' · ' + r.belirsiz + ' işarete bak' : '') + (r.onay ? '' : ' · "Yoklama bitti" kutusu boş');
        if (r.belirsiz || !r.onay) s.tur = 'uyari';
      } else { s.not = 'Optik' + (r.bos ? ' · ' + r.bos + ' boş' : '') + (r.supheli ? ' · ' + r.supheli + ' soruya bak' : ''); if (r.supheli) s.tur = 'uyari'; s.no = r.no; const kd = globalThis.Katilim.okumaIsi(N().veri(), k.kod); s.kutu = kd && ((b, i) => basiliKutu(kd.form, b, i)); }
      s.supheli = r.supheli || r.belirsiz || 0;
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
  // PDF ve fotoğrafları okur → {sayfa, okunan, sorun}
  async function dosyaTara(dosyalar) {
    const say = { sayfa: 0, okunan: 0, sorun: 0 };
    for (const f of dosyalar) {
      let resimler;
      if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
        resimler = P.resimler(new Uint8Array(await f.arrayBuffer()));
        if (!resimler.length) { N().bildir(f.name + ': PDF\'in içinde fotoğraf yok. Kâğıtları telefonla ya da tarayıcıyla (JPEG) tarayıp yeniden ver.'); say.sorun++; continue; }
      } else resimler = [f];
      for (const r of resimler) {
        T.islem = f.name + ' okunuyor… ' + (say.sayfa + 1) + '. sayfa';
        if (N().yol().ekran === 'tara') N().ciz();
        await new Promise((c) => setTimeout(c, 0));
        say.sayfa++;
        try {
          const c = await resimDosyasi(r); let s = null;
          if (hedef()) {
            try { s = (await formAl(c)).s; } catch (e) { if (!e.kod) throw e; }
          }
          if (!s) { s = await sayfaAl(c, true); if (!s.kod) { s.tuval = c; s.not = hedef() ? (TN.liste().length ? 'Tanıtılan formlara benzemiyor ya da net değil.' : 'Bu form henüz tanıtılmadı.') : 'QR yok. Yayınevi optiğiyse yukarıdan sınavı seç, sonra formu tanıt.'; } }
          if (s.tur === 'tamam') say.okunan++; else say.sorun++; } catch (e) { console.error(e); say.sorun++; }
      }
    }
    T.islem = '';
    return say;
  }
  async function dosyaVer(dosyalar) {
    const s = await dosyaTara(dosyalar);
    N().ciz();
    if (s.sayfa) N().bildir(s.sayfa + ' sayfa okundu' + (s.sorun ? ', ' + s.sorun + ' tanesine bakman gerek.' : '.'));
  }
  // Dosyalar/Gelen klasörüne konan yeni taramalar kendiliğinden okunur
  let bakiyor = false;
  async function gelenKontrol() {
    const veri = N().veri();
    if (bakiyor || !veri || !veri.oturumlar.length) return;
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
    T.durum = null; T.formlar = '';
    ileti('Kâğıdın tamamını kareye al', '');
    N().ciz();
    await T.video.play().catch(() => {});
    T.akis.getVideoTracks()[0].addEventListener('ended', kameraKapat);
    isciAc(); kareGonder(); canliCiz();
  }
  function kameraKapat() {
    clearTimeout(T.zm); cancelAnimationFrame(T.cizZm);
    if (T.akis) T.akis.getTracks().forEach((t) => t.stop());
    T.akis = null; T.video = null; T.mesgul = false; T.durum = null;
  }
  function ileti(m, tur) {
    T.ileti = m; T.iletiTur = tur;
    const e = document.querySelector('.kamera-ileti');
    if (e) { e.textContent = m; e.className = 'kamera-ileti ' + tur; }
  }

  // İşçi: okuma ayrı iş parçacığında, görüntü akmaya devam eder
  let isci = null, yanit = null;
  function isciAc() {
    if (isci) return;
    const geldi = (x) => { const f = yanit; yanit = null; if (f) f(x); };
    try {
      const kod = ['kod-qr', 'kod-okuma'].map((i) => document.getElementById(i).textContent).join('\n;\n');
      const u = URL.createObjectURL(new Blob([kod], { type: 'text/javascript' })), w = new Worker(u);
      w.onmessage = (e) => geldi(e.data);
      w.onerror = (e) => { console.warn('Okuma işçisi açılamadı: ' + e.message); w.terminate(); yerel(); geldi({ tip: 'hata', kod: 'ISCI', ileti: '' }); };
      isci = { ver: (m, tasi) => w.postMessage(m, tasi || []) };
    } catch (e) { yerel(); }
    function yerel() { const f = globalThis.IsciKur((x) => setTimeout(() => geldi(x), 0)); isci = { ver: (m) => setTimeout(() => f(m), 0) }; T.formlar = ''; }
  }
  const sor = (m, tasi) => new Promise((coz) => { yanit = coz; isci.ver(m, tasi); });
  async function formlariVer() {
    const l = TN.liste(), im = l.map((f) => f.id).join();
    if (im === T.formlar) return;
    isci.ver({ tur: 'formlar', idler: l.map((f) => f.id) });
    for (const f of l) { const F = await TN.yukle(f); isci.ver({ tur: 'form', sablon: { id: f.id, ad: f.ad, w: f.w, h: f.h, alanlar: f.alanlar }, ref: { g: F.ref.g, w: F.ref.w, h: F.ref.h } }); }
    T.formlar = im;
  }

  // ---------- akarken okuma ----------
  // Kareler sürekli işçiye gider. Tanınan kâğıt hemen kaydedilir; aynı kâğıt daha net görülürse kaydı kendiliğinden iyileşir.
  async function kareGonder() {
    clearTimeout(T.zm);
    const v = T.video;
    if (!v) return;
    if (N().yol().ekran !== 'tara') { kameraKapat(); return; }
    if (v.readyState >= 2 && !document.hidden && !T.mesgul) {
      T.mesgul = true;
      try { await kareIsle(v); } catch (e) { console.error(e); }
      T.mesgul = false;
    }
    if (T.video) T.zm = setTimeout(kareGonder, 30);
  }
  function goster(tip, ad, alt, kose, olcu) { T.durum = { tip, ad, alt, kose, olcu, z: performance.now() }; }
  function kaydedildi(s, kose, olcu, yeni) {
    goster(s.tur === 'tamam' ? 'tamam' : 'uyari', s.baslik, s.supheli ? s.supheli + ' soruya bak' : s.bekleyen ? s.not : '', kose, olcu);
    if (yeni) { if (navigator.vibrate) navigator.vibrate(s.tur === 'tamam' ? 60 : [60, 60, 60]); ileti('✓ ' + s.baslik + ' · ' + s.not, s.tur); listeYenile(); } else ileti('✓ ' + s.baslik + ' kaydedildi, sıradakini göster', 'tamam');
  }
  const elleMi = (s) => { const o = N().veri().oturumlar.find((x) => x.id === s.oturum); return !!(o && o.optik && s.no && o.optik[s.no] && o.optik[s.no].elle); };
  async function kareIsle(v) {
    const he = hedef();
    if (he && !TN.liste().length) { ileti('Bu form yeni. Tamamı görünürken "Bu formu tanıt"a bas', 'uyari'); return; }
    if (he) await formlariVer();
    const c = tuval(v, v.videoWidth, v.videoHeight, 2200), r = pikseller(c), olcu = [c.width, c.height], hedefi = T.hedef;
    const y = await sor({ tur: 'kare', resim: { data: r.data, width: r.width, height: r.height }, hedef: !!he, once: T.sonForm }, [r.data.buffer]);
    if (!T.video || T.hedef !== hedefi) return; // bu arada kapandı ya da sınav değişti
    if (y.tip === 'hata') {
      if (!['QR_YOK', 'KOSE_YOK', 'FORM_YENI', 'FORM_YOK', 'KAYIK', 'ISCI'].includes(y.kod)) console.error(y.ileti);
      if (T.durum && performance.now() - T.durum.z > 1500) T.durum = null;
      if (!T.durum) ileti(y.kod === 'QR_YOK' ? 'Kâğıdın tamamını göster. Yayınevi optiğiyse yukarıdan sınavını seç' : y.kod === 'FORM_YENI' ? 'Formun tamamını göster. Yeni bir formsa "Bu formu tanıt"a bas' : y.ileti || '', '');
      return;
    }
    if (y.tip === 'form') {
      const sb = TN.liste().find((f) => f.id === y.id), soru = y.o.bolumler.reduce((t, x) => t + x.soru, 0);
      if (!sb) return;
      const { og } = TN.ogrenciBul(N().veri().ogrenciler, y.o.no, y.o.ad), a = formAnahtar(og ? og.no : '?' + y.o.no + '|' + y.o.ad), eski = T.sayfalar.find((x) => x.anahtar === a);
      if (eski && (y.o.supheli >= (eski.supheli || 0) || elleMi(eski))) { kaydedildi(eski, y.kose, olcu, false); return; }
      // çok bulanık ya da kimliği okunamayan kare: birkaç kare daha bekle, düzelmezse olduğu gibi al
      if (!eski && (y.o.supheli > soru * 0.12 || !og) && (T.bekle = (T.bekle || 0) + 1) < 4) { goster('bakiliyor', '', '', y.kose, olcu); ileti(og ? 'Netleşmesini bekliyorum…' : 'Numarayı okumaya çalışıyorum…', ''); return; }
      T.bekle = 0;
      kaydedildi(await formYaz(sb, y.o, y.im), y.kose, olcu, true);
      return;
    }
    const a = anahtar(y.kod), yedek = y.kod.tur === 'optik' && !y.kod.no, eski = yedek ? null : T.sayfalar.find((x) => x.kod && anahtar(x.kod) === a);
    if (eski && (!eski.supheli || elleMi(eski) || (eski.deneme = (eski.deneme || 0) + 1) > 6)) { kaydedildi(eski, y.kose, olcu, false); return; }
    if (!eski) goster('bakiliyor', '', '', y.kose, olcu);
    const o = await sor({ tur: 'oku', is: KT.okumaIsi(N().veri(), y.kod) });
    if (o.tip !== 'okuma' || !T.video) return;
    const sp = o.okuma ? (o.okuma.supheli ? o.okuma.supheli.length : o.okuma.yerler.filter((x) => x.durum === 'belirsiz').length) : 0;
    if (eski && sp >= eski.supheli) { kaydedildi(eski, y.kose, olcu, false); return; }
    if (yedek && o.okuma) { const t = T.sayfalar.find((x) => x.yedekNo === y.kod.oturum + o.okuma.no + o.okuma.cevaplar.join('')); if (t) { kaydedildi(t, y.kose, olcu, false); return; } }
    const dz = rgbaTuval(o.duz), s = { z: Date.now(), kod: y.kod, baslik: '', not: '', tur: 'tamam', w: dz.width, h: dz.height, jpeg: await jpeg(dz, 0.82), deneme: eski ? eski.deneme : 0 };
    if (yedek && o.okuma) s.yedekNo = y.kod.oturum + o.okuma.no + o.okuma.cevaplar.join('');
    isle(s, { kod: y.kod }, null, o.okuma || undefined);
    if (s.bekleyen) { s.bekleyen = true; s.ata = (kisi) => isle(s, { kod: y.kod }, kisi.no, o.okuma); }
    ekle(s);
    kaydedildi(s, y.kose, olcu, true);
  }

  // Görüntünün üstü: kâğıdın çerçevesi canlı izlenir; kaydedilenin ortasında tik durur
  let koseler = null, koseZ = 0;
  function canliCiz() {
    const v = T.video, u = T.ustu;
    if (!v) return;
    T.cizZm = requestAnimationFrame(canliCiz);
    const an = performance.now();
    if (an - koseZ < 80 || v.readyState < 2 || !u.isConnected) return;
    koseZ = an;
    const k = v.videoWidth / 320, c = tuval(v, v.videoWidth, v.videoHeight, Math.max(v.videoWidth, v.videoHeight) / k), q = globalThis.Sablon.kagitKoseleri(TN.tuvalGri(c));
    const canli = q ? q.map((p) => [p[0] * v.videoWidth / c.width, p[1] * v.videoHeight / c.height]) : null;
    let d = T.durum;
    const dk = d && d.kose.map((p) => [p[0] * v.videoWidth / d.olcu[0], p[1] * v.videoHeight / d.olcu[1]]), orta = (l) => [l.reduce((t, p) => t + p[0], 0) / 4, l.reduce((t, p) => t + p[1], 0) / 4];
    // kâğıt değişti ya da çekildi: tik eski kâğıda aittir, yenisinin üstünde durmasın
    if (d && (an - d.z > 2600 || (canli && Math.hypot(orta(canli)[0] - orta(dk)[0], orta(canli)[1] - orta(dk)[1]) > v.videoWidth * 0.16))) d = T.durum = null;
    const hedefK = d && !canli ? dk : canli;
    koseler = hedefK && koseler ? koseler.map((p, i) => [p[0] + (hedefK[i][0] - p[0]) * 0.6, p[1] + (hedefK[i][1] - p[1]) * 0.6]) : hedefK;
    const W = u.clientWidth, H = u.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (u.width !== Math.round(W * dpr)) { u.width = Math.round(W * dpr); u.height = Math.round(H * dpr); }
    const x = u.getContext('2d'), o = Math.min(W / v.videoWidth, H / v.videoHeight), ox = (W - v.videoWidth * o) / 2, oy = (H - v.videoHeight * o) / 2;
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, W, H);
    u.dataset.durum = d ? d.tip : koseler ? 'kagit' : '';
    if (!koseler) return;
    const p = koseler.map((z) => [ox + z[0] * o, oy + z[1] * o]), renk = !d || d.tip === 'bakiliyor' ? '#ffffff' : d.tip === 'tamam' ? '#22c55e' : '#f59e0b';
    x.beginPath(); p.forEach((z, i) => (i ? x.lineTo(...z) : x.moveTo(...z))); x.closePath();
    if (d && d.tip !== 'bakiliyor') { x.fillStyle = d.tip === 'tamam' ? 'rgba(34,197,94,.22)' : 'rgba(245,158,11,.22)'; x.fill(); }
    x.lineWidth = 4; x.lineJoin = 'round'; x.strokeStyle = renk; x.stroke();
    if (!d || d.tip === 'bakiliyor') return;
    const [cx, cy] = orta(p), R = Math.max(30, Math.min(64, Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) * 0.17));
    x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fillStyle = renk; x.fill();
    x.beginPath(); x.moveTo(cx - R * 0.45, cy + R * 0.02); x.lineTo(cx - R * 0.12, cy + R * 0.36); x.lineTo(cx + R * 0.48, cy - R * 0.34); x.lineWidth = R * 0.2; x.lineCap = 'round'; x.strokeStyle = '#fff'; x.stroke();
    x.font = '600 16px sans-serif'; x.textAlign = 'center';
    [d.ad, d.alt].filter(Boolean).forEach((m, i) => { const g = Math.min(W - 16, x.measureText(m).width + 20), y = cy + R + 12 + i * 30; x.fillStyle = 'rgba(16,22,20,.82)'; x.fillRect(cx - g / 2, y, g, 27); x.fillStyle = '#fff'; x.fillText(m, cx, y + 19, g - 12); });
  }
  async function elleCek() {
    const v = T.video;
    if (!v) return;
    await sayfaAl(tuval(v, v.videoWidth, v.videoHeight, 3200), true);
    listeYenile();
  }

  // ---------- PDF ----------
  function pdfAdi() {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    const o = N().veri().oturumlar.find((x) => T.sayfalar.some((s) => s.oturum === x.id));
    return 'tarama-' + (o ? o.sinavlar.map((s) => s.ad).join('-').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40) + '-' : '') + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.pdf';
  }
  async function pdfVer(paylas) {
    await N().ver(pdfAdi(), P.yaz(T.sayfalar), 'application/pdf', paylas);
  }

  // ---------- Tara ekranı ----------
  function taraEkrani() {
    const kok = h('section', { sinif: 'ekran dar', 'data-test': 'tara' });
    kok.append(h('h1', null, 'Tara'));
    kok.append(h('p', { sinif: 'ipucu' }, 'Yoklama kâğıtlarını ve optik formları sırayla kameraya göster. Hangi sınav, hangi salon olduğunu panel kendisi anlar.'));
    const sinavlar = N().veri().oturumlar.flatMap((o) => o.sinavlar.map((s) => [o.id + '|' + s.id, s.ad + ' · ' + o.tarih.split('-').reverse().join('.')]));
    kok.append(N().alan('Ne tarıyorsun?', h('select', { 'data-test': 'tara-hedef', value: hedef() ? T.hedef : '', onchange: (e) => { T.hedef = e.target.value; T.durum = null; T.bekle = 0; N().ciz(); } },
      h('option', { value: '' }, 'Panelin bastığı kâğıtlar (QR\'lı)'), sinavlar.length ? h('optgroup', { label: 'Yayınevi optikleri, sınavı:' }, sinavlar.map(([k, ad]) => h('option', { value: k }, ad))) : null)));
    if (hedef()) kok.append(h('div', { sinif: 'taninan', 'data-test': 'taninan-formlar' }, TN.liste().length ? [h('span', { sinif: 'ikincil' }, 'Tanıdığım formlar:'), TN.liste().map((f) => h('span', { sinif: 'rozet-salon tamam' }, f.ad,
      h('button', { type: 'button', sinif: 'bag', title: 'Bu form tanımını başka bilgisayara ya da telefona ver', onclick: () => N().ver('form-' + f.ad.replace(/[^\p{L}\p{N}]+/gu, '-') + '.json', new TextEncoder().encode(JSON.stringify({ nsrForm: 1, sablon: f })), 'application/json') }, 'paylaş'),
      h('button', { type: 'button', sinif: 'bag tehlike', 'aria-label': f.ad + ' formunu sil', onclick: () => TN.sil(f.id) }, 'sil')))]
      : h('span', { sinif: 'ikincil' }, 'Henüz tanıdığım form yok. İlk formu göster (dolu da olabilir), "Bu formu tanıt"a bas; numara, isim ve dersler nerede diye sorarım. Sonrakileri kendim okurum.')));
    if (T.akis) {
      const kare = h('div', { sinif: 'kamera' }, T.video, T.ustu, h('div', { sinif: 'kamera-ileti ' + T.iletiTur, role: 'status' }, T.ileti));
      kok.append(kare, h('div', { sinif: 'eylemler' },
        hedef() ? h('button', { type: 'button', sinif: 'dugme' + (TN.liste().length ? '' : ' ana-dugme'), 'data-test': 'form-tanit', onclick: () => { const c = tuval(T.video, T.video.videoWidth, T.video.videoHeight, 3200); kameraKapat(); tanit(c, true); } }, 'Bu formu tanıt')
          : h('button', { type: 'button', sinif: 'dugme', 'data-test': 'elle-cek', onclick: elleCek }, 'Elle çek'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'kamera-kapat', onclick: () => { kameraKapat(); N().ciz(); } }, 'Kamerayı kapat')));
      setTimeout(() => { if (T.video && T.video.paused) T.video.play().catch(() => {}); }, 0); // yeniden çizimde video yerinden oynar
    } else {
      const dosya = h('input', { type: 'file', accept: '.pdf,image/*', multiple: true, hidden: true, 'data-test': 'tarama-dosya', onchange: (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) dosyaVer(f); } });
      kok.append(h('div', { sinif: 'eylemler' },
        h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'kamera-ac', onclick: kameraAc }, 'Kamerayı aç'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'tarama-yukle', onclick: () => dosya.click() }, 'PDF ya da fotoğraf yükle'), dosya));
    }
    if (T.islem) kok.append(h('p', { sinif: 'ikincil', role: 'status' }, T.islem));
    kok.append(listeOge());
    return kok;
  }
  // Yalnız liste yenilenir: kamera görüntüsü yerinden oynamaz
  function listeYenile() { const e = document.querySelector('#tarama-liste'); if (e) e.replaceWith(listeOge()); }
  async function sayfaDuzelt(s) {
    const o = N().veri().oturumlar.find((x) => x.id === s.oturum);
    if (!o || !o.optik || !o.optik[s.no]) { N().bildir('Bu optik silinmiş.'); return; }
    const y = await globalThis.Duzelt.ac(o, s.no, s);
    if (!y) return;
    if (y.sil) { T.sayfalar.splice(T.sayfalar.indexOf(s), 1); if (s.kod) T.gorulen.delete(anahtar(s.kod)); T.gorulen.delete(s.anahtar); } else {
      const og = N().veri().ogrenciler.find((x) => x.no === y.no);
      s.no = y.no; s.supheli = 0; s.tur = 'tamam'; s.baslik = og.ad + ' · ' + og.sube; s.not = 'Elle düzeltildi'; if (s.anahtar) s.anahtar = formAnahtar(y.no);
    }
    listeYenile();
  }
  function listeOge() {
    const kok = h('div', { id: 'tarama-liste' });
    if (T.sayfalar.length) {
      const og = N().veri().ogrenciler;
      kok.append(h('h2', { sinif: 'alt-baslik' }, T.sayfalar.length + ' sayfa'),
        h('div', { sinif: 'eylemler' },
          h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'pdf-kaydet', onclick: () => pdfVer(false) }, 'PDF kaydet'),
          mobil() ? h('button', { type: 'button', sinif: 'dugme', onclick: () => pdfVer(true) }, 'PDF paylaş') : null,
          h('button', { type: 'button', sinif: 'bag tehlike', onclick: () => { T.sayfalar = []; T.gorulen.clear(); N().ciz(); } }, 'Listeyi temizle')),
        h('div', { sinif: 'liste' }, T.sayfalar.map((s, i) => h('div', { sinif: 'satir tarama ' + s.tur, 'data-test': 'tarama' },
          h('span', { sinif: 'satir-orta' }, h('strong', null, s.baslik), h('span', { sinif: s.tur === 'uyari' ? 'uyari-yazi' : 'ikincil' }, s.not),
            s.bekleyen ? h('span', { sinif: 'secenekler' }, h('input', { type: 'text', inputmode: 'numeric', placeholder: 'Öğrenci no', value: s.okunan, 'aria-label': 'Öğrenci no', oninput: (e) => { s.okunan = e.target.value.trim(); } }),
              h('button', { type: 'button', sinif: 'dugme kucuk', onclick: () => { if (!og.some((x) => x.no === s.okunan)) { N().bildir('Bu numara listede yok.'); return; } if (s.ata) s.ata(og.find((x) => x.no === s.okunan), ''); else isle(s, s.bekleyen, s.okunan); N().ciz(); } }, 'Bu öğrenci')) : null),
          h('span', { sinif: 'satir-eylem' },
            s.tuval ? h('button', { type: 'button', sinif: 'dugme kucuk ana-dugme', 'data-test': 'sayfa-tanit', onclick: () => { if (!hedef()) { tanit(s.tuval); return; } T.sayfalar.splice(i, 1); tanit(s.tuval, false); } }, 'Bu formu tanıt') : null,
            s.no && s.oturum ? h('button', { type: 'button', sinif: 'dugme kucuk' + (s.supheli ? ' ana-dugme' : ''), 'data-test': 'sayfa-duzelt', onclick: () => sayfaDuzelt(s) }, s.supheli ? 'Kontrol et' : 'Düzelt') : null,
            s.oturum ? h('button', { type: 'button', sinif: 'dugme kucuk', onclick: () => N().git('katilim/' + s.oturum) }, 'Yoklama') : null,
            h('button', { type: 'button', sinif: 'dugme kucuk tehlike', 'aria-label': s.baslik + ' sayfasını sil', onclick: () => { T.sayfalar.splice(i, 1); if (s.kod) T.gorulen.delete(anahtar(s.kod)); if (s.anahtar) T.gorulen.delete(s.anahtar); N().ciz(); } }, 'Sil')))).reverse()));
    }
    return kok;
  }

  // ---------- Yoklama ekranı ----------
  const DURUM = { girdi: 'Girdi', girmedi: 'Girmedi', belirsiz: 'Bakılacak', bekliyor: 'Okunmadı' };
  const suzgec = {};
  function katilimEkrani(id) {
    const veri = N().veri(), o = veri.oturumlar.find((x) => x.id === id);
    if (!o || !o.yerlesim) { N().git('sinavlar'); return null; }
    const l = KT.liste(veri, o), oz = KT.ozet(l), s = suzgec[id] || (oz.belirsiz ? 'belirsiz' : oz.girmedi ? 'girmedi' : 'hepsi');
    const kok = h('section', { sinif: 'ekran', 'data-test': 'katilim' });
    const txt = h('input', { type: 'file', accept: '.txt,.dat', hidden: true, 'data-test': 'optik-txt', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) txtYukle(o, f); } });
    kok.append(h('a', { sinif: 'geri', href: '#/sonuc/' + id }, '← ' + o.sinavlar.map((x) => x.ad).join(' + ')),
      h('div', { sinif: 'ekran-ust' }, h('h1', null, 'Yoklama ve optik'), h('div', { sinif: 'eylemler' },
        h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'taramaya-git', onclick: () => N().git('tara') }, 'Kâğıt tara'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'okulizyon', onclick: () => okulizyon(o) }, 'Okulizyon dosyası'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'yoklama-excel', onclick: () => excel(o, l) }, 'Excel'),
        h('button', { type: 'button', sinif: 'dugme', onclick: () => txt.click() }, 'Optik okuyucu dosyası yükle'), txt)));
    kok.append(h('div', { sinif: 'ozetler', role: 'tablist' }, [['girdi', oz.girdi], ['girmedi', oz.girmedi], ['belirsiz', oz.belirsiz], ['bekliyor', oz.bekliyor], ['hepsi', l.length]].map(([k, n]) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(s === k), sinif: 'ozet-kutu ' + k + (s === k ? ' secili' : ''), 'data-test': 'ozet-' + k, onclick: () => { suzgec[id] = k; N().ciz(); },
    }, h('b', null, String(n)), k === 'hepsi' ? 'Hepsi' : DURUM[k]))));
    const okunan = (o.yoklama || { salon: {} }).salon, dolu = o.yerlesim.salonlar.filter((x) => o.yerlesim.atamalar.some((a) => a.salonId === x.id));
    if (oz.optik) kok.append(h('p', { sinif: 'ikincil', 'data-test': 'optik-sayisi' }, oz.optik + ' optik okundu.'));
    kok.append(h('details', { sinif: 'katla', open: !Object.keys(okunan).length }, h('summary', null, 'Yoklama kâğıdı okunan salonlar: ' + dolu.filter((x) => okunan[x.id]).length + ' / ' + dolu.length),
      h('div', { sinif: 'secenekler katla-ic' }, dolu.map((x) => { const y = okunan[x.id]; return h('span', { sinif: 'rozet-salon' + (y ? (y.onay && !y.belirsiz ? ' tamam' : ' uyari') : ''), title: y ? (y.onay ? '' : 'Bitti kutusu işaretlenmemiş, herkes var sayıldı') : 'Okunmadı' }, x.ad + (y ? ' · ' + y.yok + ' yok' + (y.onay ? '' : ' (bitti işareti yok)') : '')); }))));
    const g = s === 'hepsi' ? l : l.filter((x) => x.durum === s);
    if (!g.length) { kok.append(h('p', { sinif: 'ipucu' }, 'Bu listede kimse yok.')); return kok; }
    const yaz = (no, d) => { KT.elleYaz(o, no, d); N().degisti(); N().ciz(); };
    kok.append(h('div', { sinif: 'tablo-kay', 'data-kay': 'katilim' }, h('table', { sinif: 'tablo ekran-tablo katilim-tablo' },
      h('thead', null, h('tr', null, ['No', 'Ad soyad', 'Şube', 'Salon / yer', 'Durum', ''].map((x) => h('th', null, x)))),
      h('tbody', null, g.map((x) => h('tr', { 'data-test': 'katilim-satir', 'data-no': x.no, 'data-durum': x.durum },
        h('td', null, x.no), h('td', null, x.ad), h('td', null, x.sube), h('td', null, x.salon + (x.yerNo ? ' / ' + x.yerNo : '')),
        h('td', null, h('span', { sinif: 'durum-r ' + x.durum }, DURUM[x.durum]), x.durum === 'belirsiz' ? h('div', { sinif: 'ikincil' }, x.neden) : x.neden === 'elle' ? h('div', { sinif: 'ikincil' }, 'elle') : null,
          x.optik ? h('button', { type: 'button', sinif: 'bag', 'data-test': 'cevaplar', onclick: () => cevapPenceresi(o, x) }, x.optik.s ? 'Optik: ' + x.optik.s + ' soruya bak' : 'Optik') : null),
        h('td', { sinif: 'islem' }, x.durum !== 'girdi' ? h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': 'girdi-yap', onclick: () => yaz(x.no, 'var') }, 'Girdi') : null,
          x.durum !== 'girmedi' ? h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': 'girmedi-yap', onclick: () => yaz(x.no, 'yok') }, 'Girmedi') : null,
          x.neden === 'elle' ? h('button', { type: 'button', sinif: 'bag', onclick: () => yaz(x.no, null) }, 'Geri al') : null)))))));
    return kok;
  }
  const formBul = (o, sinavId) => o.sinavlar.find((s) => s.id === sinavId);

  async function cevapPenceresi(o, x) {
    if (await globalThis.Duzelt.ac(o, x.no, T.sayfalar.find((s) => s.oturum === o.id && s.no === x.no))) N().ciz();
  }

  // ---------- Okulizyon ----------
  function sinavSec(o, secili, degis) {
    return o.sinavlar.length > 1 ? N().alan('Hangi sınav?', h('select', { value: secili, 'data-test': 'oz-sinav', onchange: (e) => degis(e.target.value) }, o.sinavlar.map((s) => h('option', { value: s.id }, s.ad)))) : null;
  }
  async function okulizyon(o) {
    const veri = N().veri(), d = JSON.parse(JSON.stringify(veri.optikDuzen || KT.VARSAYILAN()));
    let sid = o.sinavlar[0].id;
    const govde = h('div', { sinif: 'okulizyon' });
    const kisiler = () => KT.liste(veri, o).filter((x) => x.sinavId === sid && x.optik && x.durum !== 'girmedi');
    const ciz = () => {
      const f = N().formAl(formBul(o, sid)), l = kisiler(), hata = KT.cakisan(d, f);
      const optiksiz = KT.liste(veri, o).filter((x) => x.sinavId === sid && !x.optik && x.durum === 'girdi').length;
      const sayi = (v, yaz, t) => h('input', { type: 'number', min: 0, max: 999, value: String(v), 'data-test': t, 'aria-label': t, onchange: (e) => { yaz(Math.max(0, Number(e.target.value) || 0)); ciz(); } });
      const sabit = d.alanlar.map((a) => h('tr', null, h('td', null, KT.ALANLAR[a.a]), h('td', null, sayi(a.b, (v) => { a.b = v; }, 'bas-' + a.a)), h('td', null, sayi(a.u, (v) => { a.u = v; }, 'uzun-' + a.a))));
      const cevap = KT.duzenTablosu(d, f).slice(-f.bolumler.length).map((x, i) => h('tr', null, h('td', null, x.ad), h('td', null, i ? String(x.b) : sayi(d.cevap, (v) => { d.cevap = v; }, 'bas-cevap')), h('td', null, String(x.u))));
      govde.replaceChildren(...[
        sinavSec(o, sid, (v) => { sid = v; ciz(); }),
        h('p', { 'data-test': 'oz-sayi' }, h('strong', null, l.length + ' öğrencinin optiği'), ' dosyaya yazılacak.', optiksiz ? h('span', { sinif: 'uyari-yazi' }, ' ' + optiksiz + ' kişi sınava girmiş görünüyor ama optiği yok.') : null),
        h('details', { sinif: 'katla', open: !veri.optikDuzen }, h('summary', null, 'Sütun düzeni (Okulizyon\'a bir kez tanıtılır)'), h('div', { sinif: 'katla-ic' },
          h('ol', { sinif: 'ikincil' }, h('li', null, 'Okulizyon\'da Sınav Yükleme sayfasını aç, "Optik form seçiniz" yanındaki + ile yeni form ekle.'), h('li', null, 'Aşağıdaki başlangıç ve uzunlukları oraya aynen yaz. Hazır bir formun varsa buradaki sayıları ona göre değiştir.')),
          h('table', { sinif: 'tablo' }, h('thead', null, h('tr', null, ['Alan', 'Başlangıç', 'Uzunluk'].map((x) => h('th', null, x)))), h('tbody', null, sabit, cevap)))),
        hata ? h('p', { sinif: 'hata-yazi', 'data-test': 'oz-hata' }, hata) : null,
        l.length && !hata ? h('pre', { sinif: 'onizleme', 'data-test': 'oz-onizleme' }, KT.txtYaz(d, f, l.slice(0, 3))) : null,
        h('p', { sinif: 'ipucu' }, 'Sonra Okulizyon: Sınav Yükleme → sınavı seç → optik formu seç → Dosyaları Seç → Gönder → Değerlendir.')].filter(Boolean));
    };
    ciz();
    const ok = await N().pencere({
      baslik: 'Okulizyon dosyası', govde, tamam: 'Dosyayı hazırla', test: 'okulizyon-pencere',
      kontrol: () => { if (KT.cakisan(d, N().formAl(formBul(o, sid)))) return false; if (!kisiler().length) { N().bildir('Bu sınavda okunmuş optik yok.'); return false; } return true; },
    });
    if (!ok) return;
    veri.optikDuzen = d; N().degisti();
    const s = formBul(o, sid);
    N().ver('okulizyon-' + s.ad.replace(/[^\p{L}\p{N}]+/gu, '-') + '-' + o.tarih + '.txt', KT.win1254(KT.txtYaz(d, N().formAl(s), kisiler())), 'text/plain');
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

  globalThis.Tara = { taraEkrani, katilimEkrani, dosyaVer, gelenKontrol, kameraKapat };
})();
