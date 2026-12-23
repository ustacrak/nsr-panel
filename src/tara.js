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
  // Kâğıdı düz A4'e çevirir (150 dpi): PDF temiz görünür, yeniden de okunabilir
  function duzlestir(k, resim) {
    const w = 1240, h2 = 1754, c = document.createElement('canvas'), W = resim.width, H = resim.height, s = resim.data;
    c.width = w; c.height = h2;
    const cx = c.getContext('2d'), d = cx.createImageData(w, h2), q = d.data;
    for (let y = 0, i = 0; y < h2; y++) for (let x = 0; x < w; x++, i += 4) {
      const p = k.yer((x + 0.5) * K.EN / w, (y + 0.5) * K.BOY / h2), a = Math.floor(p[0]), b = Math.floor(p[1]);
      q[i + 3] = 255;
      if (a < 0 || b < 0 || a >= W - 1 || b >= H - 1) { q[i] = q[i + 1] = q[i + 2] = 255; continue; }
      const fx = p[0] - a, fy = p[1] - b, j = (b * W + a) * 4, j2 = j + W * 4;
      for (let z = 0; z < 3; z++) q[i + z] = (s[j + z] * (1 - fx) + s[j + 4 + z] * fx) * (1 - fy) + (s[j2 + z] * (1 - fx) + s[j2 + 4 + z] * fx) * fy;
    }
    cx.putImageData(d, 0, 0);
    return c;
  }
  // ---------- yayınevi formu (QR'sız) ----------
  const hedef = () => { const [o, s] = T.hedef.split('|'), ot = N().veri().oturumlar.find((x) => x.id === o); return ot && ot.sinavlar.some((x) => x.id === s) ? { oturum: ot, sinav: ot.sinavlar.find((x) => x.id === s) } : null; };
  // Tanıtılmış formlardan biriyse okur ve öğrencinin optiğine yazar; değilse hata (kod FORM_YENI)
  async function formAl(c, zorla) {
    const he = hedef(), r = TN.tuvalGri(c), b = await TN.bul(r, T.sonForm);
    if (!b) throw Object.assign(new Error('Bu formu tanımıyorum.'), { kod: 'FORM_YENI' });
    const k = globalThis.Sablon.hizala(b.F, r, b.kaba), o = globalThis.Sablon.oku(b.F, k);
    if (!zorla && o.supheli > 0.2 * o.bolumler.reduce((t, x) => t + x.soru, 0)) throw Object.assign(new Error('Görüntü net değil, sabit tut.'), { kod: 'NET_DEGIL' });
    T.sonForm = b.sablon.id;
    const { og, uyari } = TN.ogrenciBul(N().veri().ogrenciler, o.no, o.ad), s = { z: Date.now(), kod: null, oturum: he.oturum.id, form: b.sablon.ad };
    if (og && !zorla && T.gorulen.has('f:' + T.hedef + ':' + og.no)) return { ayni: true, og };
    s.ata = (kisi, not) => {
      const f = globalThis.Sablon.form(b.sablon);
      he.sinav.form = f;
      (he.oturum.optik = he.oturum.optik || {})[kisi.no] = { sinavId: he.sinav.id, k: o.kitapcik, c: o.cevaplar, s: o.supheli, z: new Date().toISOString() };
      const eski = T.sayfalar.findIndex((x) => x !== s && x.anahtar === 'f:' + T.hedef + ':' + kisi.no);
      if (eski >= 0) T.sayfalar.splice(eski, 1);
      s.anahtar = 'f:' + T.hedef + ':' + kisi.no; T.gorulen.add(s.anahtar);
      s.baslik = kisi.ad + ' · ' + kisi.sube; s.bekleyen = null;
      const bos = o.cevaplar.join('').split(' ').length - 1;
      s.not = b.sablon.ad + (bos ? ' · ' + bos + ' boş' : '') + (o.supheli ? ' · ' + o.supheli + ' soruya bak' : '') + (not ? ' · ' + not : '');
      s.tur = o.supheli || not ? 'uyari' : 'tamam';
      N().degisti();
    };
    if (og) s.ata(og, uyari); else {
      if (!zorla && !T.kisisiz) { T.kisisiz = 1; throw Object.assign(new Error('Öğrenciyi okuyamadım, sabit tut.'), { kod: 'NET_DEGIL' }); }
      s.baslik = 'Kimin optiği?'; s.not = 'Formda ' + [o.no && 'numara ' + o.no, o.ad && '"' + o.ad + '"'].filter(Boolean).join(', ') + (o.no || o.ad ? ' yazıyor, listede yok.' : 'numara ve isim işaretlenmemiş.'); s.tur = 'uyari'; s.bekleyen = true; s.okunan = o.no;
    }
    T.kisisiz = 0;
    const duz = document.createElement('canvas'), g = k.im; duz.width = g.w; duz.height = g.h;
    const x = duz.getContext('2d'), d = x.createImageData(g.w, g.h); for (let i = 0, j = 0; j < g.g.length; i += 4, j++) { d.data[i] = d.data[i + 1] = d.data[i + 2] = g.g[j]; d.data[i + 3] = 255; } x.putImageData(d, 0, 0);
    s.jpeg = await jpeg(duz, 0.75); s.w = g.w; s.h = g.h;
    T.sayfalar.push(s);
    return { s };
  }
  // Yeni formu tanıtır; bitince aynı kâğıt okunur, kamera açıksa sürer
  function tanit(c, kamerali) {
    const he = hedef();
    if (!he) { N().bildir('Önce yukarıdan bu optiklerin hangi sınava ait olduğunu seç.'); return; }
    TN.ac(c, he, async () => {
      try { await formAl(c, true); } catch (e) { console.warn(e); }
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
    if (k) { isle(s, k); T.gorulen.add(anahtar(k.kod)); }
    const ayni = k && !(k.kod.tur === 'optik' && !k.kod.no) ? T.sayfalar.findIndex((x) => x.kod && anahtar(x.kod) === anahtar(k.kod)) : -1;
    if (ayni >= 0) T.sayfalar[ayni] = s; else T.sayfalar.push(s);
    return s;
  }
  const anahtar = (k) => [k.tur, k.oturum, k.salon || '', k.ozet || k.form, k.no || ''].join(':');
  function isle(s, k, no) {
    try {
      const r = k.kod.tur === 'yoklama' ? KT.yoklamaIsle(N().veri(), k) : KT.optikIsle(N().veri(), k, no);
      s.baslik = r.baslik; s.oturum = r.oturum.id; s.bekleyen = null; s.tur = 'tamam';
      if (r.tur === 'yoklama') {
        s.not = (r.yok ? r.yok + ' kişi yok' : 'Herkes var') + (r.belirsiz ? ' · ' + r.belirsiz + ' işarete bak' : '') + (r.onay ? '' : ' · "Yoklama bitti" kutusu boş');
        if (r.belirsiz || !r.onay) s.tur = 'uyari';
      } else { s.not = 'Optik' + (r.bos ? ' · ' + r.bos + ' boş' : '') + (r.supheli ? ' · ' + r.supheli + ' soruya bak' : ''); if (r.supheli) s.tur = 'uyari'; }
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
            try { s = (await formAl(c, true)).s; } catch (e) { if (!e.kod) throw e; }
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
    ileti('Kâğıdın tamamını kareye al', '');
    N().ciz();
    await T.video.play().catch(() => {});
    T.akis.getVideoTracks()[0].addEventListener('ended', kameraKapat);
    dongu();
  }
  function kameraKapat() {
    clearTimeout(T.zm);
    if (T.akis) T.akis.getTracks().forEach((t) => t.stop());
    T.akis = null; T.video = null; T.onceki = '';
  }
  function ileti(m, tur) {
    T.ileti = m; T.iletiTur = tur;
    const e = document.querySelector('.kamera-ileti');
    if (e) { e.textContent = m; e.className = 'kamera-ileti ' + tur; }
  }
  async function dongu() {
    clearTimeout(T.zm);
    const v = T.video;
    if (!v) return;
    if (N().yol().ekran !== 'tara') { kameraKapat(); return; }
    if (v.readyState >= 2 && !document.hidden && Date.now() > T.sure && hedef()) {
      if (!TN.liste().length) ileti('Bu form yeni. Tamamı görünürken "Bu formu tanıt"a bas', 'uyari');
      else {
        try {
          const y = await formAl(tuval(v, v.videoWidth, v.videoHeight, 2400), false);
          if (y.ayni) ileti(y.og.ad + ' alındı, sıradakini göster', 'tamam');
          else {
            T.sure = Date.now() + 700;
            if (navigator.vibrate) navigator.vibrate(y.s.tur === 'tamam' ? 60 : [60, 60, 60]);
            N().ciz(); ileti(y.s.baslik + ' · ' + y.s.not, y.s.tur);
          }
        } catch (e) {
          if (!e.kod) console.error(e);
          if (Date.now() > T.sure + 900) ileti(e.kod === 'FORM_YENI' ? 'Formun tamamını kareye al. Yeni bir formsa "Bu formu tanıt"a bas' : e.message, e.kod === 'FORM_YENI' ? '' : 'uyari');
        }
      }
    } else if (v.readyState >= 2 && !document.hidden && Date.now() > T.sure) {
      try {
        const k = O.bul(pikseller(tuval(v, v.videoWidth, v.videoHeight, 1400)), { boylar: [1400] });
        const a = anahtar(k.kod);
        if (T.gorulen.has(a) && !(k.kod.tur === 'optik' && !k.kod.no)) ileti('Bu kâğıt alındı, sıradakini göster', 'tamam');
        else if (T.onceki !== a) { T.onceki = a; ileti('Sabit tut…', 'tamam'); } else {
          const s = await sayfaAl(tuval(v, v.videoWidth, v.videoHeight, 3200), false);
          T.onceki = ''; T.sure = Date.now() + 900;
          if (navigator.vibrate) navigator.vibrate(s.tur === 'tamam' ? 60 : [60, 60, 60]);
          N().ciz();
          ileti(s.baslik + ' · ' + s.not, s.tur);
        }
      } catch (e) {
        if (!e.kod) console.error(e);
        if (Date.now() > T.sure + 1200) ileti(e.kod === 'KOSE_YOK' ? e.message : 'Kâğıdın tamamını kareye al. Yayınevi optiğiyse yukarıdan sınavını seç', e.kod === 'KOSE_YOK' ? 'uyari' : '');
        T.onceki = '';
      }
    }
    T.zm = setTimeout(dongu, 90);
  }
  async function elleCek() {
    const v = T.video;
    if (!v) return;
    await sayfaAl(tuval(v, v.videoWidth, v.videoHeight, 3200), true);
    N().ciz();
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
    kok.append(N().alan('Ne tarıyorsun?', h('select', { 'data-test': 'tara-hedef', value: hedef() ? T.hedef : '', onchange: (e) => { T.hedef = e.target.value; T.onceki = ''; N().ciz(); } },
      h('option', { value: '' }, 'Panelin bastığı kâğıtlar (QR\'lı)'), sinavlar.length ? h('optgroup', { label: 'Yayınevi optikleri, sınavı:' }, sinavlar.map(([k, ad]) => h('option', { value: k }, ad))) : null)));
    if (hedef()) kok.append(h('div', { sinif: 'taninan', 'data-test': 'taninan-formlar' }, TN.liste().length ? [h('span', { sinif: 'ikincil' }, 'Tanıdığım formlar:'), TN.liste().map((f) => h('span', { sinif: 'rozet-salon tamam' }, f.ad,
      h('button', { type: 'button', sinif: 'bag', title: 'Bu form tanımını başka bilgisayara ya da telefona ver', onclick: () => N().ver('form-' + f.ad.replace(/[^\p{L}\p{N}]+/gu, '-') + '.json', new TextEncoder().encode(JSON.stringify({ nsrForm: 1, sablon: f })), 'application/json') }, 'paylaş'),
      h('button', { type: 'button', sinif: 'bag tehlike', 'aria-label': f.ad + ' formunu sil', onclick: () => TN.sil(f.id) }, 'sil')))]
      : h('span', { sinif: 'ikincil' }, 'Henüz tanıdığım form yok. İlk formu göster (dolu da olabilir), "Bu formu tanıt"a bas; numara, isim ve dersler nerede diye sorarım. Sonrakileri kendim okurum.')));
    if (T.akis) {
      const kare = h('div', { sinif: 'kamera' }, T.video, h('div', { sinif: 'kamera-ileti ' + T.iletiTur, role: 'status' }, T.ileti));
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
    const f = N().formAl(formBul(o, x.sinavId)), c = x.optik.c.slice();
    let k = x.optik.k;
    const ok = await N().pencere({
      baslik: x.ad + ' · cevaplar', tamam: 'Kaydet', test: 'cevap-pencere',
      govde: h('div', null, h('p', { sinif: 'ipucu' }, 'Boş soru boşluk, iki şık işaretli soru * ile gösterilir.'),
        N().alan('Kitapçık', h('input', { type: 'text', maxlength: 1, value: k, oninput: (e) => { k = e.target.value.trim().toUpperCase(); } })),
        f.bolumler.map((b, i) => N().alan(b.ad + ' (' + b.soru + ')', h('input', { type: 'text', sinif: 'cevap', maxlength: b.soru, value: c[i] || '', spellcheck: 'false', 'data-test': 'cevap-' + i, oninput: (e) => { c[i] = e.target.value; } })))),
    });
    if (!ok) return;
    x.optik.c = f.bolumler.map((b, i) => (c[i] || '').toUpperCase().replace(/[^A-E* ]/g, ' ').padEnd(b.soru).slice(0, b.soru));
    x.optik.k = k; x.optik.s = 0;
    N().degisti(); N().ciz();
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
