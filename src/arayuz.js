// Arayüz: tek sayfa uygulama. Kullanıcı verisi yalnız textContent / özellik olarak yazılır (innerHTML yok).
(function () {
  'use strict';
  const M = globalThis.Motor, D = globalThis.Depo, X = globalThis.Xlsx, EO = globalThis.ExcelOku;

  let veri = null;
  const ui = {
    acik: new Set(),      // açık <details> anahtarları
    cikarAra: {},         // sınav id → arama metni
    gerial: {},           // oturum id → yerleşim kopyaları
    salonSec: {},         // oturum id → seçili salon id
    salonOto: new Set(),  // salonlarını panelin seçtiği yeni oturumlar (hoca dokununca çıkar)
    secili: null,         // sonuç ekranında seçili koltuk
    secAcik: null,        // yerleşemeyenlerden seçilen no
    vurgu: null,          // aranan öğrencinin no'su
    ara: '',              // sonuç ekranı arama metni
    liste: { mesaj: '', hatalar: [], okuyor: false, bilinen: false }, // Excel okuma durumu
    kapi: null,           // açılış kapısı: 'ilk' | 'sonraki' | null
    kapiMesaj: '',
    cakismaAcik: false,
    ogrAra: '', ogrSube: '', ogrSayfa: 1,
    arac: 2,              // salon düzenleyicide seçili araç
    surukle: null,
    onceki: null,         // önceki yol
  };

  // ---------- küçük yardımcılar ----------
  const $ = (s, k) => (k || document).querySelector(s);
  const kopya = (x) => JSON.parse(JSON.stringify(x));
  const p2 = (n) => String(n).padStart(2, '0');
  const trKucuk = (s) => String(s || '').toLocaleLowerCase('tr');
  const trSirala = (a, b) => M.trSirala(a, b);

  const BOOL = ['disabled', 'checked', 'hidden', 'open', 'draggable', 'selected', 'multiple', 'required', 'readOnly'];
  function ekle(e, cocuklar) {
    for (const x of cocuklar) {
      if (x === null || x === undefined || x === false) continue;
      if (Array.isArray(x)) ekle(e, x);
      else e.append(x.nodeType ? x : document.createTextNode(String(x)));
    }
  }
  function h(etiket, oz, ...cocuklar) {
    const e = document.createElement(etiket);
    let deger;
    if (oz) {
      for (const k of Object.keys(oz)) {
        const v = oz[k];
        if (v === null || v === undefined || v === false) continue;
        if (k === 'sinif') e.className = v;
        else if (k === 'stil') Object.assign(e.style, v);
        else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
        else if (k === 'value') deger = v;
        else if (BOOL.includes(k)) e[k] = !!v;
        else e.setAttribute(k, v === true ? '' : String(v));
      }
    }
    ekle(e, cocuklar);
    if (deger !== undefined) e.value = deger;
    return e;
  }

  // ---------- tarih ----------
  const GUN = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const GUN_TAM = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const AY_TAM = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const tarihNesne = (t) => { const [y, m, d] = String(t).split('-').map(Number); return new Date(y, m - 1, d); };
  function gunYaz(t) { const d = tarihNesne(t); return GUN[d.getDay()] + ' ' + d.getDate() + ' ' + AY[d.getMonth()]; }
  function gunTam(t) { const d = tarihNesne(t); return d.getDate() + ' ' + AY_TAM[d.getMonth()] + ' ' + d.getFullYear() + ' ' + GUN_TAM[d.getDay()]; }
  function bugun() { const d = new Date(); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  function yarin() { const d = new Date(); d.setDate(d.getDate() + 1); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); }
  const saatGecerli = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  const tarihGecerli = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(tarihNesne(s));

  // "9'ların", "11'lerin"
  function lerEki(n) { return [6, 9, 0].includes(Number(n) % 10) ? 'ların' : 'lerin'; }

  // ---------- şube renkleri ----------
  const YAPAN = 'yapım: ustacirak';
  // Deneme sitesi (yayinla.sh ekler): klasör yok, kayıt yalnız ziyaretçinin tarayıcısında
  const WEB = !!document.querySelector('meta[name="nsr-web"]'); // indirilmeden, sitesinden açılan panel
  const DENEME = !!document.querySelector('meta[name="sinav-deneme"]');
  const RENKLER = Array.from({ length: 12 }, (_, i) => 'var(--s' + i + ')'); // iki temanın renkleri stil.css'te
  let renkHarita = new Map();
  function renkleriHazirla() {
    renkHarita = new Map();
    M.subeler(veri.ogrenciler).forEach((s, i) => renkHarita.set(s.ad, RENKLER[i % RENKLER.length]));
  }
  function renk(sube) {
    if (!renkHarita.has(sube)) renkHarita.set(sube, RENKLER[renkHarita.size % RENKLER.length]);
    return renkHarita.get(sube);
  }

  // ---------- kayıt: Depo (IndexedDB anında + klasördeki dosya) ----------
  const kayit = { durum: '', zaman: '', hata: null, apiVar: false, hazir: false, engel: false, hataGoster: true };
  const saatYaz = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : p2(d.getHours()) + ':' + p2(d.getMinutes()); };
  const zamanYaz = (iso) => { const d = new Date(iso); return isNaN(d) ? 'bilinmiyor' : d.getDate() + ' ' + AY[d.getMonth()] + ' ' + saatYaz(iso); };

  // Yazma hatası izinle mi ilgili, yoksa geçici bir sorun mu (disk, kilit)?
  const klasorYok = () => !!kayit.hata && kayit.hata.name === 'NotFoundError'; // klasör taşınmış/silinmiş
  const izinSorunu = (e) => !e || e.kod === 'IZIN_YOK' || e.kod === 'KLASOR_YOK';
  function durumGuncelle() {
    const e = $('#durum');
    if (!e) return;
    const d = kayit.durum;
    let metin = '', kirmizi = false;
    if (d === 'kaydediliyor') metin = 'Kaydediliyor…';
    else if (d === 'kaydedildi') metin = (globalThis.NSRMobil ? 'Kaydedildi' : D.tekDosya() ? 'Dosyaya kaydedildi' : 'Klasöre kaydedildi') + (kayit.zaman ? ' ' + saatYaz(kayit.zaman) : '');
    else if (d === 'yazilamadi') { metin = globalThis.NSRMobil ? 'Kaydedilemedi' : 'Klasöre kaydedilmiyor'; kirmizi = true; }
    else if (d === 'cakisma') { metin = 'Kayıtlar çakıştı'; kirmizi = true; }
    else if (d === 'yerel') metin = 'Bu tarayıcıda saklandı';
    e.textContent = metin;
    e.className = 'durum' + (kirmizi ? ' hata' : '');
    const kb = $('#kaydi-ac');
    kb.hidden = !((kayit.apiVar || D.tekDosya()) && (d === 'yazilamadi' || (d === 'yerel' && D.klasorAd()))) || !!globalThis.NSRMobil && d !== 'yazilamadi';
    kb.className = 'dugme kucuk' + (d === 'yazilamadi' ? ' hata-dugme' : '');
    kb.textContent = d === 'yerel' ? (D.tekDosya() ? 'Dosyaya da yaz' : 'Klasöre de yaz') : klasorYok() ? 'Klasörü göster' : 'Yeniden dene';
    $('#cakisma-bag').hidden = d !== 'cakisma';
    const serit = $('#serit');
    serit.hidden = !(kayit.hazir && !kayit.apiVar) || !!globalThis.NSRMobil || WEB;
  }
  function kayitIste() {
    if (kayit.engel) return;
    D.kaydet(veri).catch((e) => {
      if (e && e.kod === 'ESKI_SEKME') kayit.engel = true;
      kayitHatasi(e);
    });
  }
  function degisti() { kayitIste(); baslikGuncelle(); globalThis.Ag.degisti(); }
  // Başka cihazdan gelen değişiklik kayda işlendi (Ag): kaydet, ekranı yenile. Hoca bir kutuya yazıyorsa bitirmesini bekle.
  let uzakBekler = false;
  function uzaktan(yollar) {
    kayitIste(); renkleriHazirla();
    for (const y of yollar) if (y[0] === 'f') globalThis.Tanit.unut(y.slice(2));
    if (yol().ekran === 'tara' && globalThis.Tara.uzaktan()) return;
    const e = document.activeElement;
    if (e && $('#ana').contains(e) && (e.tagName === 'TEXTAREA' || (e.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'file'].includes(e.type)))) {
      if (!uzakBekler) { uzakBekler = true; e.addEventListener('blur', () => { uzakBekler = false; setTimeout(yenidenCiz, 0); }, { once: true }); }
      baslikGuncelle(); return;
    }
    yenidenCiz();
  }

  function kayitHatasi(e) {
    if (e && e.kod === 'ESKI_SEKME') {
      kayit.durum = 'yazilamadi'; durumGuncelle();
      pencere({
        baslik: 'Sayfayı yenile',
        govde: h('p', null, 'Bu panel başka bir sekmede de açık ve orada değişiklik yapılmış. Burada yaptığın son değişiklik kaydedilmedi. Sayfayı yenile, sonra tekrar yap.'),
        tamam: 'Sayfayı yenile', iptal: null, test: 'eski-sekme', kontrol: () => { location.reload(); return false; },
      });
    } else if (kayit.hataGoster) {
      kayit.hataGoster = false;
      pencere({
        baslik: 'Bilgiler kaydedilemedi',
        govde: h('p', null, 'Tarayıcı bilgileri saklamıyor (gizli pencere ya da dolu disk olabilir). Çalışmaya devam edebilirsin ama sayfayı kapatınca kaybolabilir. Ayarlar sayfasından yedek indir.'),
        tamam: 'Tamam', iptal: null, test: 'kayit-yok',
      });
    }
  }
  D.dinle((d) => {
    if (!kayit.apiVar && !D.tekDosya()) kayit.durum = 'yerel';
    else if (d.tur === 'yazilamadi' && izinSorunu(d.hata)) { kayit.durum = 'yerel'; kayit.izin = 'yok'; } // klasör yok ya da izin verilmedi: kayıt tarayıcıda, sorun değil
    else {
      kayit.durum = d.tur;
      if (d.zaman) kayit.zaman = d.zaman;
    }
    kayit.hata = d.hata || null;
    durumGuncelle();
    if (d.tur === 'cakisma' && (kayit.apiVar || D.tekDosya()) && !kayit.engel) cakismaSor();
    if (d.tur === 'yazilamadi' && kayit.apiVar && !izinSorunu(d.hata)) { bildir(yazmaSebebi(d.hata)); ui.yazmaHatasi = true; }
    if (d.tur === 'kaydedildi' && ui.yazmaHatasi) { ui.yazmaHatasi = false; bildir('Klasöre kaydedildi.'); }
  });
  // Tarayıcının hatası → hocanın yapabileceği iş. Ayraçtaki ad, sorunu bildirirken işe yarar.
  function yazmaSebebi(e) {
    const ad = (e && e.name) || 'Error';
    const m = {
      NotFoundError: 'Klasör taşınmış ya da silinmiş. Kayıt bu bilgisayarda duruyor. Klasöre de yazılsın istersen yukarıdaki düğmeyle klasörü yeniden göster.',
      QuotaExceededError: 'Disk dolu. Yer açıp Yeniden dene\'ye bas.',
      AbortError: 'Tarayıcı ya da antivirüs kayıt dosyasını engelledi. Yeniden dene\'ye bas.',
    }[ad] || 'Klasöre yazılamadı. Dosya başka programda açık ya da klasör salt okunur olabilir. Yeniden dene\'ye bas.';
    return m + ' (' + ad + ')';
  }

  // Klasör kaydıyla yerel kayıt farklıysa: hangisi kalsın? Seçilmeyen yedek olarak iner.
  async function cakismaSor() {
    const c = D.cakisma();
    if (!c || ui.cakismaAcik) return;
    ui.cakismaAcik = true;
    const dosyaKalsin = await pencere({
      baslik: 'Kayıtlar farklı. Hangisi kalsın?',
      govde: h('div', { 'data-test': 'cakisma-govde' },
        h('p', null, 'Klasördeki kayıt başka yerde değişmiş, bu tarayıcıda da yeni değişiklikler var.'),
        h('ul', null,
          h('li', null, 'Bu tarayıcıdaki: son değişiklik ' + zamanYaz(c.yerelZaman)),
          h('li', null, 'Klasördeki: ' + zamanYaz(c.dosyaZaman)),
        ),
        h('p', { sinif: 'ikincil' }, 'Kalmayan kayıt yedek dosyası olarak iner. Hiçbir şey kaybolmaz.')),
      tamam: 'Klasördeki kalsın', iptal: 'Buradaki kalsın', test: 'cakisma',
    });
    const secim = dosyaKalsin ? 'dosya' : 'yerel';
    const atilan = dosyaKalsin ? c.yerelVeri : c.dosyaVeri;
    const r = await D.cakismaCoz(secim);
    if (atilan) indir('sinav-yedek-' + (dosyaKalsin ? 'bu-tarayici' : 'klasor') + '-' + bugun() + '.json', new Blob([JSON.stringify(atilan)], { type: 'application/json' }));
    if (r.veri && r.veri !== veri) veri = r.veri;
    ui.cakismaAcik = false;
    kayit.durum = secim === 'dosya' ? 'kaydedildi' : 'kaydediliyor';
    durumGuncelle();
    renkleriHazirla();
    ciz();
    bildir(dosyaKalsin ? 'Klasördeki kayıt açıldı. Öbürü yedek olarak indi.' : 'Buradaki kayıt kaldı. Klasördeki yedek olarak indi.');
  }

  // Klasör seçildi ya da yazma izni istendi (Ayarlar → Kayıt yeri, üstteki düğme)
  // sessiz: hoca başka bir şeye tıklarken izin geldi, ekranı yerinden oynatma
  async function sonucIsle(r, sessiz) {
    if (!r.tamam) {
      if (r.neden === 'DOSYA_VAZGECILDI') return false; // pencereyi kapattı: kayıt tarayıcıda sürüyor
      let m = 'İzin verilmedi. Tarayıcı sorunca İzin ver\'e bas (seçili gelen "İzin Verme" değil).';
      if (r.neden === 'YANLIS_KLASOR') m = 'Seçtiğin klasörde ' + D.htmlAd + ' yok. "' + beklenenKlasor() + '" klasörünü seç.';
      else if (r.neden === 'VAZGECILDI') m = yerSorunu() || 'Klasör açılmadı. "' + beklenenKlasor() + '" klasörünü seç, sonra çıkan soruda İzin ver\'e bas (seçili gelen "İzin Verme" değil).';
      else if (r.neden === 'SECILEMEDI') m = 'Klasör seçilemedi. Tekrar dene.';
      else if (r.neden === 'KLASOR_YOK') m = 'Önce klasörü seç.';
      bildir(m);
      return false;
    }
    kayit.izin = 'granted';
    $('#eski-kayit').hidden = true;
    if (r.kaynak === 'cakisma') { baslikGuncelle(); ciz({ gezin: true }); await cakismaSor(); }
    else {
      if (r.veri && r.veri !== veri) { veri = r.veri; renkleriHazirla(); }
      kayit.durum = r.kirli ? 'kaydediliyor' : (r.zaman ? 'kaydedildi' : '');
      if (r.zaman && !r.kirli) kayit.zaman = r.zaman;
      baslikGuncelle(); durumGuncelle();
      if (!sessiz) ciz({ gezin: true }); else if (yol().ekran === 'ayarlar') ciz();
    }
    listeKontrol('acilis').then(() => globalThis.Tara.gelenKontrol());
    return true;
  }
  async function kaydiAc() {
    if (klasorYok()) { sonucIsle(await D.klasorSec()); return; }
    if (!izinSorunu(kayit.hata)) { kayit.durum = 'kaydediliyor'; durumGuncelle(); await D.yenidenDene(); return; }
    sonucIsle(await (D.klasorAd() ? D.izinIste() : D.klasorSec()));
  }
  function beklenenKlasor() {
    let p = [];
    try { p = decodeURIComponent(location.pathname).split('/').filter(Boolean); } catch (_) { /* adres çözülemedi */ }
    return p.length > 1 ? p[p.length - 2] : 'NSR-Panel';
  }
  // Windows zip'in içinden açınca her seferinde başka bir geçici klasör kullanır: kayıt bir sonraki açılışta bulunmaz
  const zipte = () => /\/AppData\/Local\/Temp\//i.test(location.pathname);
  // Tarayıcının hiç izin vermediği yerler: zip'in içi (geçici klasör), Masaüstü/Belgeler/İndirilenler'in kendisi
  function yerSorunu() {
    let y = '';
    try { y = decodeURIComponent(location.pathname); } catch (_) { return ''; }
    if (zipte()) return 'Panel zip\'in içinden açılmış. Önce zip\'i klasöre çıkar, paneli oradan aç.';
    if (/^\/[A-Z]:\/Users\//i.test(y) && ['desktop', 'masaüstü', 'documents', 'belgeler', 'downloads', 'indirilenler'].includes(trKucuk(beklenenKlasor()))) {
      return 'Panel doğrudan ' + beklenenKlasor() + ' içinde duruyor; tarayıcı buraya yazmaya izin vermez. Orada NSR-Panel adlı bir klasör aç, dosyaların hepsini içine taşı, paneli oradan aç.';
    }
    return '';
  }
  const klasorlu = () => kayit.izin === 'granted' && !globalThis.NSRMobil && !D.tekDosya(); // Gelen klasörü okunabiliyor
  // Tek onay: ad ve yer hazır gelir, hoca yalnız Kaydet'e basar
  const dosyayaYaz = async () => sonucIsle(await D.dosyaSec('NSR-Panel-kayit-' + bugun() + '.txt'));
  // Önceki açılışta dosya ya da klasör seçilmişti; tarayıcı izni her açılışta yeniden ister ve bunun için bir tıklama bekler: ilk tıklamada sorulur
  function izinIlkTikta() {
    document.addEventListener('click', async (e) => { if (kayit.izin === 'granted' || (e.target.closest && e.target.closest('[data-test=kaydi-ac], [data-test=klasor-izin], [data-test=klasor-sec], [data-test=dosya-sec]'))) return; const r = await D.izinIste(); if (r.tamam) sonucIsle(r, true); }, { once: true, capture: true });
  }
  // Ayarlar → Kayıt yeri. Kayıt hep bu tarayıcıda durur; klasör isteğe bağlı ikinci yerdir.
  function kayitBolumu() {
    if (globalThis.NSRMobil) return null;
    const ad = D.klasorAd(), acik = kayit.izin === 'granted';
    return h('div', { sinif: 'blok', 'data-test': 'kayit-yeri' }, h('h2', null, 'Kayıt yeri'),
      h('p', null, 'Her değişiklik kendiliğinden bu bilgisayara kaydedilir. Paneli hep aynı tarayıcıyla aç; başka tarayıcıda ya da bilgisayarda bu kayıtlar görünmez.'),
      ui.kur ? h('button', { type: 'button', sinif: 'dugme', 'data-test': 'kur', onclick: async () => { const k = ui.kur; ui.kur = null; await k.prompt(); ciz(); } }, 'Bilgisayara kur') : null, // simgesi masaüstüne gelir
      ad ? h('p', { sinif: 'ipucu', 'data-test': 'kayit-ek' }, (acik ? 'Ayrıca ' + (D.tekDosya() ? 'dosyaya da' : 'klasöre de') + ' yazılıyor: ' : 'Yazma izni bu açılışta verilmedi: ') + ad)
        : D.dosyaVar() ? h('p', { sinif: 'ipucu' }, 'Bilgisayarda dosya olarak da dursun istersen düğmeye bas, açılan pencerede yalnız Kaydet\'e bas. Adı ve yeri (Belgeler) hazır gelir, sonraki değişiklikler aynı dosyaya kendiliğinden yazılır.') : null,
      h('div', { sinif: 'eylemler' },
        ad && !acik ? h('button', { type: 'button', sinif: 'dugme', 'data-test': 'klasor-izin', onclick: async () => sonucIsle(await D.izinIste()) }, D.tekDosya() ? 'Dosyaya da yaz' : 'Klasöre de yaz') : null,
        !ad && D.dosyaVar() ? h('button', { type: 'button', sinif: 'dugme', 'data-test': 'dosya-sec', onclick: dosyayaYaz }, 'Dosyaya da kaydet') : null,
        kayit.apiVar ? h('button', { type: 'button', sinif: 'bag', 'data-test': 'klasor-sec', onclick: async () => sonucIsle(await D.klasorSec()) }, ad && !D.tekDosya() ? 'Başka klasör seç' : 'Bunun yerine klasör göster') : null));
  }
  // Panel yeni bir yerde boş açıldı ama bu tarayıcıda eski yerindeki kaydı duruyor: getirmeyi öner
  const bosMu = (v) => !v.ogrenciler.length && !v.salonlar.length && !v.oturumlar.length;
  async function eskiKayitBak() {
    if (!bosMu(veri) || DENEME) return;
    const l = (await D.baskaKayitlar().catch(() => [])).filter((x) => !bosMu(x.veri)), e = $('#eski-kayit');
    if (!l.length || !bosMu(veri)) return;
    const x = l[0], v = x.veri;
    e.hidden = false;
    e.replaceChildren(h('span', null, 'Bu bilgisayarda başka bir klasördeki panelin kaydı var: ' + [v.okul, v.ogrenciler.length + ' öğrenci', v.oturumlar.length + ' sınav', 'son değişiklik ' + zamanYaz(x.zaman)].filter(Boolean).join(' · ')),
      h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': 'eski-getir', onclick: () => {
        e.hidden = true; if (!bosMu(veri)) { bildir('Burada artık kayıt var, eskisi getirilmedi.'); return; }
        veri = M.veriDogrula(JSON.parse(JSON.stringify(v))).veri; renkleriHazirla(); degisti(); git('sinavlar'); ciz(); bildir('Kayıt buraya kopyalandı.');
      } }, 'Buraya getir'),
      h('button', { type: 'button', sinif: 'bag', onclick: () => { e.hidden = true; } }, 'Boş başla'));
  }

  // ---------- pencere (dialog), bildirim ----------
  function pencere({ baslik, govde, tamam = 'Tamam', iptal = 'Vazgeç', tehlike = false, kontrol, test }) {
    return new Promise((coz) => {
      const d = h('dialog', { sinif: 'pencere', 'data-test': test || 'pencere' });
      let bitti = false;
      const kapat = (s) => { if (bitti) return; bitti = true; d.close(); d.remove(); coz(s); };
      const tamamB = h('button', {
        type: 'button', sinif: 'dugme ' + (tehlike ? 'tehlike-dolu' : 'ana-dugme'), 'data-test': 'pencere-tamam',
        onclick: () => { if (kontrol && kontrol() === false) return; kapat(true); },
      }, tamam);
      const iptalB = iptal ? h('button', { type: 'button', sinif: 'dugme', 'data-test': 'pencere-iptal', autofocus: tehlike, onclick: () => kapat(false) }, iptal) : null;
      d.addEventListener('cancel', (e) => { e.preventDefault(); if (iptal) kapat(false); });
      d.append(h('h2', null, baslik), h('div', { sinif: 'pencere-govde' }, govde), h('div', { sinif: 'pencere-alt' }, iptalB, tamamB));
      document.body.append(d);
      d.showModal();
    });
  }
  const soru = (baslik, metin, tamam, tehlike) => pencere({ baslik, govde: h('p', null, metin), tamam, tehlike: !!tehlike });

  let toastZaman = 0;
  function bildir(metin, eylem) {
    const t = $('#toast');
    t.replaceChildren(...[h('span', null, metin), eylem ? h('button', { type: 'button', sinif: 'bag', 'data-test': 'toast-eylem', onclick: () => { t.replaceChildren(); eylem.fn(); } }, eylem.ad) : null].filter(Boolean));
    clearTimeout(toastZaman);
    toastZaman = setTimeout(() => t.replaceChildren(), 7000);
  }

  // Eşitleme açıksa yalnız o işlem geri alınır; arada başka cihazdan gelenler kalır
  function geriAlici(anlik) {
    const sonra = globalThis.Ag.durum().acik ? JSON.stringify(veri) : null;
    return () => { if (sonra) globalThis.Esit.geri(veri, JSON.parse(anlik), JSON.parse(sonra)); else veri = JSON.parse(anlik); renkleriHazirla(); degisti(); ciz(); };
  }
  // Değişiklik + "Geri al" bildirimi
  function geriAlinabilir(mesaj, islem) {
    const anlik = JSON.stringify(veri);
    islem();
    const geri = geriAlici(anlik);
    degisti();
    ciz();
    bildir(mesaj, { ad: 'Geri al', fn: geri });
  }

  // ---------- yol (hash) ----------
  function yol() {
    const p = (location.hash || '#/sinavlar').replace(/^#\/?/, '').split('/');
    return { ekran: p[0] || 'sinavlar', id: p[1] ? decodeURIComponent(p[1]) : null };
  }
  function git(hedef) {
    if (location.hash === '#/' + hedef) ciz({ gezin: true });
    else location.hash = '#/' + hedef;
  }

  // Boş kalmış taslağı sil
  function terket(eski) {
    if (!eski) return;
    if (eski.ekran === 'sinav' && eski.id) {
      const o = veri.oturumlar.find((x) => x.id === eski.id);
      if (o && !o.yerlesim && o.sinavlar.every((s) => !s.subeler.length)) {
        veri.oturumlar = veri.oturumlar.filter((x) => x !== o);
        degisti();
      }
    }
  }

  // ---------- çizim ----------
  const ODAK = 'input,select,textarea,button,summary,a[href]';
  function odakAl() {
    const ana = $('#ana'), ae = document.activeElement;
    const o = { ys: window.scrollY, kay: {} };
    ana.querySelectorAll('[data-kay]').forEach((e) => { o.kay[e.dataset.kay] = [e.scrollLeft, e.scrollTop]; });
    if (ae && ana.contains(ae)) {
      o.k = ae.getAttribute('data-k');
      if (!o.k) o.i = [...ana.querySelectorAll(ODAK)].indexOf(ae);
      try { o.s = [ae.selectionStart, ae.selectionEnd]; } catch (_) { /* bazı türlerde yok */ }
    }
    return o;
  }
  function odakVer(o) {
    const ana = $('#ana');
    let e = null;
    if (o.k) e = [...ana.querySelectorAll('[data-k]')].find((x) => x.getAttribute('data-k') === o.k);
    else if (o.i >= 0) e = [...ana.querySelectorAll(ODAK)][o.i];
    if (e) {
      e.focus({ preventScroll: true });
      if (o.s && o.s[0] !== null) { try { e.setSelectionRange(o.s[0], o.s[1]); } catch (_) { /* tür desteklemiyor */ } }
    }
    ana.querySelectorAll('[data-kay]').forEach((x) => { const v = o.kay[x.dataset.kay]; if (v) { x.scrollLeft = v[0]; x.scrollTop = v[1]; } });
    window.scrollTo(0, o.ys);
  }

  // Alan bırakılınca (change) yeniden çiz; ama fare basılıyken değil: yoksa tıklanan düğme DOM'dan gider, tık kaybolur.
  function yenidenCiz() {
    if (ui.basili) ui.bekleyenCiz = true; else ciz();
  }
  function bekleyeniCiz() {
    ui.basili = false;
    if (ui.bekleyenCiz) { ui.bekleyenCiz = false; setTimeout(ciz, 0); }
  }

  function ciz(secenek) {
    const gezin = secenek && secenek.gezin;
    const r = yol();
    const onceki = odakAl();
    let ic = null;
    try {
      if (r.ekran === 'sinav') ic = sinavEkrani(r.id);
      else if (r.ekran === 'sonuc') ic = sonucEkrani(r.id);
      else if (r.ekran === 'salonlar') ic = salonlarEkrani();
      else if (r.ekran === 'salon') ic = salonEkrani(r.id);
      else if (r.ekran === 'ogrenciler') ic = ogrencilerEkrani();
      else if (r.ekran === 'ayarlar') ic = ayarlarEkrani();
      else if (r.ekran === 'cihazlar') ic = globalThis.Ag.ekran();
      else if (r.ekran === 'tara') ic = globalThis.Tara.taraEkrani();
      else if (r.ekran === 'form') ic = globalThis.Tanit.formEkrani();
      else if (r.ekran === 'katilim') ic = globalThis.Tara.katilimEkrani(r.id);
      else if (r.ekran === 'eksik') ic = globalThis.Tara.eksikEkrani(r.id);
      else ic = sinavlarEkrani();
    } catch (e) {
      console.error(e);
      ic = h('section', { sinif: 'ekran' }, h('h1', null, 'Bir şey ters gitti'), h('p', null, 'Sayfayı yenile. Sorun sürerse Ayarlar sayfasından yedek indir.'));
    }
    if (ic === null) return; // yönlendirme yapıldı
    renkleriHazirla();
    $('#ana').replaceChildren(ic);
    baslikGuncelle();
    if (gezin) { window.scrollTo(0, 0); } else odakVer(onceki);
    ui.onceki = r;
    document.body.setAttribute('data-ekran', r.ekran);
  }

  // ---------- üst çubuk ----------
  const SEKMELER = [['sinavlar', 'Sınavlar'], ['salonlar', 'Salonlar'], ['ogrenciler', 'Öğrenciler'], ['tara', 'Tara'], ['ayarlar', 'Ayarlar']];
  function baslikKur() {
    $('#ust').replaceChildren(
      h('div', { sinif: 'ust-sat' },
        h('div', { sinif: 'marka', 'data-test': 'okul' }),
        h('div', { sinif: 'ust-sag' },
          h('a', { id: 'ag-durum', sinif: 'ag-durum', href: '#/cihazlar', hidden: true, 'data-test': 'ag-durum' }),
          h('span', { id: 'durum', 'data-test': 'durum', sinif: 'durum', role: 'status' }),
          h('button', { type: 'button', sinif: 'dugme kucuk hata-dugme', id: 'kaydi-ac', hidden: true, 'data-test': 'kaydi-ac', onclick: kaydiAc }, 'Kaydı aç'),
          h('button', { type: 'button', sinif: 'dugme kucuk hata-dugme', id: 'cakisma-bag', hidden: true, 'data-test': 'cakisma-coz', onclick: cakismaSor }, 'Seç'))),
      h('div', { id: 'serit', sinif: 'serit', hidden: true, 'data-test': 'serit' },
        DENEME ? h('span', null, 'Deneme sitesi, adlar uydurma. Yaptıkların yalnız bu tarayıcıda kalır. ', h('a', { sinif: 'geri', href: 'NSR-Panel.zip' }, 'Paketi indir'), ' · ', h('a', { sinif: 'geri', href: 'NSR-Panel.apk' }, 'Android uygulaması'))
          : h('span', null, 'Bu tarayıcı klasöre kendiliğinden kaydedemez; bilgiler bu tarayıcıda saklanır. Klasöre kendiliğinden kaydetsin istersen Chrome ya da Edge ile aç.'),
        DENEME ? null : h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': 'klasor-oku', onclick: () => ui.klasorInput.click() }, 'Klasörü oku'),
        DENEME ? null : h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': 'kayit-indir', onclick: () => indir(D.kayitDosyaAdi, new Blob([D.kayitDosyasi()], { type: 'text/plain' })) }, 'Kayıt dosyasını indir')),
      h('div', { sinif: 'serit', hidden: !zipte(), 'data-test': 'zip-uyari' }, h('span', null, 'Panel zip\'in içinden açılmış, kapatınca kayıtlar kaybolur. Zip\'i önce klasöre çıkar, paneli oradan aç.')),
      h('div', { id: 'eski-kayit', sinif: 'serit guncelle', hidden: true, 'data-test': 'eski-kayit' }),
      h('div', { id: 'guncelle', sinif: 'serit guncelle', hidden: true, 'data-test': 'guncelle-serit' }),
      h('nav', { sinif: 'sekmeler', 'aria-label': 'Bölümler' },
        SEKMELER.map(([k, ad]) => h('a', { href: '#/' + k, 'data-sekme': k, 'data-test': 'sekme-' + k }, ad))));
  }
  function baslikGuncelle() {
    if (!veri) return;
    const r = yol();
    const aktif = { sinav: 'sinavlar', sonuc: 'sinavlar', katilim: 'sinavlar', form: 'tara', eksik: 'tara', salon: 'salonlar', cihazlar: 'ayarlar' }[r.ekran] || r.ekran;
    $('.marka').textContent = veri.okul || 'NSR Panel';
    document.querySelectorAll('#ust [data-sekme]').forEach((a) => {
      if (a.dataset.sekme === aktif) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    durumGuncelle(); globalThis.Ag.ozetYaz();
  }

  // ---------- ortak parçalar ----------
  function bosDurum(metin, dugme, hedef) {
    return h('div', { sinif: 'bos' }, h('p', null, metin), dugme ? h('button', { type: 'button', sinif: 'dugme ana-dugme', onclick: () => (typeof hedef === 'function' ? hedef() : git(hedef)) }, dugme) : null);
  }
  function geriBag(metin, hedef) {
    return h('a', { sinif: 'geri', href: '#/' + hedef }, '← ' + metin);
  }
  // Kullanıcının istediği çıktı: telefonda İndirilenler/paylaş, klasör açıksa Dosyalar/Giden, yoksa tarayıcı indirir
  async function ver(ad, bayt, tur, paylas) {
    const mobil = globalThis.NSRMobil;
    if (mobil) {
      let s = '';
      for (let i = 0; i < bayt.length; i += 32768) s += String.fromCharCode.apply(null, bayt.subarray(i, i + 32768));
      if (paylas) mobil.paylas(ad, tur, btoa(s));
      else { const y = mobil.kaydet(ad, tur, btoa(s)); bildir(y ? 'Kaydedildi: ' + y : 'Kaydedilemedi. Paylaş ile dene.'); }
      return;
    }
    if (await D.gidenYaz(ad, bayt)) { bildir('Hazır: Dosyalar / Giden / ' + ad); return; }
    indir(ad, new Blob([bayt], { type: tur }));
    bildir(ad + ' indirildi.');
  }
  function yazdirPenceresi() { if (globalThis.NSRMobil) globalThis.NSRMobil.yazdir(); else window.print(); }
  function indir(ad, blob) {
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: ad });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
  function dosyaAdi(oz) {
    return String(oz).toLocaleLowerCase('tr').replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
      .replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  }
  function yedekIndir() {
    return ver('nsr-yedek-' + bugun() + '.json', new TextEncoder().encode(JSON.stringify(veri)), 'application/json');
  }

  const salonBul = (id) => veri.salonlar.find((s) => s.id === id);
  const oturumBul = (id) => veri.oturumlar.find((o) => o.id === id);
  const turBul = (id) => veri.turler.find((t) => t.id === id);
  const sinavAdlari = (o) => o.sinavlar.map((s) => s.ad).join(' + ');
  const kisiYaz = (n) => n + ' kişi';

  // Input yardımcıları: yazarken kaydeder, bırakınca (change) yeniden çizer.
  function alan(etiket, girdi, ipucu) {
    return h('label', { sinif: 'alan' }, h('span', { sinif: 'etiket' }, etiket), girdi, ipucu ? h('span', { sinif: 'ipucu' }, ipucu) : null);
  }
  function metinGirdi(nesne, anahtar, oz) {
    return h('input', Object.assign({
      type: 'text', value: nesne[anahtar] || '', autocomplete: 'off',
      oninput: (e) => { nesne[anahtar] = e.target.value; degisti(); },
    }, oz || {}));
  }

  // =====================================================================
  // SINAVLAR (liste)
  // =====================================================================
  function yeniSinavNesnesi(tur) {
    return { id: M.kimlik(), turId: tur ? tur.id : null, ad: tur ? tur.ad : 'Sınav', sure: tur ? tur.sure : 40, subeler: [], cikarilan: [], kural: 'karma', listeSira: 'no' };
  }
  function yeniSinavAc() {
    const tur = veri.turler[0];
    const o = {
      id: M.kimlik(), tarih: yarin(), saat: tur ? tur.saat : '10:15', ders: null,
      salonIds: [],
      ayar: { siraBasi: 0, doldurma: 'esit', oncekindenKacin: true },
      sinavlar: [yeniSinavNesnesi(tur)], yerlesim: null,
    };
    if (tur && tur.kaynak === 'ders') turUygula(o, o.sinavlar[0], tur, true);
    veri.oturumlar.push(o);
    ui.salonOto.add(o.id);
    degisti();
    git('sinav/' + o.id);
  }

  function adim(no, bitti, baslik, dugme, eylem, ana, kapali, aciklama) {
    return h('li', { sinif: 'adim' + (bitti ? ' bitti' : '') },
      h('span', { sinif: 'adim-no', 'aria-hidden': 'true' }, bitti ? '' : String(no)),
      h('span', { sinif: 'adim-ad' }, baslik, bitti ? h('span', { sinif: 'gizli-metin' }, ' (yapıldı)') : null, aciklama && !bitti ? h('span', { sinif: 'ikincil adim-not' }, aciklama) : null),
      h('button', { type: 'button', sinif: 'dugme' + (ana ? ' ana-dugme' : ''), disabled: kapali, 'data-test': 'adim-' + no, onclick: eylem }, dugme));
  }

  function sinavlarEkrani() {
    const sa = veri.salonlar.length > 0, og = veri.ogrenciler.length > 0, si = veri.oturumlar.length > 0;
    const kok = h('section', { sinif: 'ekran' });
    kok.append(h('div', { sinif: 'ekran-ust' }, h('h1', null, 'Sınavlar'),
      sa && og ? h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'yeni-sinav', onclick: yeniSinavAc }, 'Yeni sınav') : null));
    if (!(sa && og && si)) {
      kok.append(h('ol', { sinif: 'rehber', 'data-test': 'rehber' },
        adim(1, sa, 'Salonları kur', sa ? 'Salonlara git' : 'Salon ekle', () => git('salonlar'), !sa),
        adim(2, og, 'Öğrenci listesini ver', og ? 'Listeye git' : 'Listeyi oku', () => { git('ogrenciler'); if (!og) listeKontrol('elle'); }, sa && !og, false, 'e-Okul\'dan indirdiğin sınıf listeleri olduğu gibi olur. Listeyi oku\'ya bas ya da dosyayı buraya sürükle.'),
        adim(3, si, 'Sınavı ekle', 'Yeni sınav', yeniSinavAc, sa && og && !si, !(sa && og))));
    }
    if (!si) return kok;

    const sirali = veri.oturumlar.slice().sort((a, b) => (a.tarih + a.saat).localeCompare(b.tarih + b.saat));
    const bugunS = bugun();
    const yaklasan = [], gecmis = [];
    for (const o of sirali) (o.tarih >= bugunS ? yaklasan : gecmis).push(o);
    gecmis.reverse();
    if (yaklasan.length) kok.append(h('div', { sinif: 'liste', 'data-test': 'oturum-listesi' }, yaklasan.map(oturumSatiri)));
    else kok.append(h('p', { sinif: 'ipucu' }, 'Yaklaşan sınav yok.'));
    if (gecmis.length) {
      kok.append(h('details', { sinif: 'gecmis', open: ui.acik.has('gecmis'), ontoggle: (e) => acikTut('gecmis', e.target.open) },
        h('summary', null, 'Geçmiş sınavlar (' + gecmis.length + ')'),
        h('div', { sinif: 'liste' }, gecmis.map(oturumSatiri))));
    }
    return kok;
  }
  function acikTut(k, a) { if (a) ui.acik.add(k); else ui.acik.delete(k); }

  function oturumSatiri(o) {
    const kisi = M.katilanlar(veri, o).length;
    let durum, sinif;
    if (!o.yerlesim) { durum = 'Yerleştirilmedi'; sinif = 'rozet'; }
    else if (M.bayatMi(veri, o)) { durum = 'Liste değişti'; sinif = 'rozet uyari'; }
    else { durum = 'Yerleştirildi'; sinif = 'rozet tamam'; }
    return h('div', { sinif: 'satir', 'data-test': 'oturum' },
      h('button', { type: 'button', sinif: 'satir-ana', onclick: () => git((o.yerlesim ? 'sonuc/' : 'sinav/') + o.id) },
        h('span', { sinif: 'satir-gun' }, gunYaz(o.tarih)),
        h('span', { sinif: 'satir-orta' },
          h('strong', null, sinavAdlari(o) || 'Sınav'),
          h('span', { sinif: 'ikincil' }, o.saat + ' – ' + M.oturumBitis(o) + ' · ' + kisiYaz(kisi) + ' · ' + o.salonIds.length + ' salon')),
        h('span', { sinif: sinif }, durum)),
      h('span', { sinif: 'satir-eylem' },
        h('button', { type: 'button', sinif: 'dugme kucuk', onclick: () => git('sinav/' + o.id) }, 'Düzenle'),
        h('button', { type: 'button', sinif: 'dugme kucuk tehlike', 'data-test': 'oturum-sil', onclick: () => geriAlinabilir('Sınav silindi.', () => { veri.oturumlar = veri.oturumlar.filter((x) => x !== o); }) }, 'Sil')));
  }

  // =====================================================================
  // SINAV EDİTÖRÜ
  // =====================================================================
  function turUygula(o, s, tur, ilk) {
    s.turId = tur.id; s.ad = tur.ad; s.sure = tur.sure;
    if (tur.kaynak === 'ders') {
      const d = veri.dersler.find((x) => x.no === o.ders) || veri.dersler[0];
      if (d) { s.sure = d.sure; if (ilk) { o.ders = d.no; o.saat = d.saat; } }
    } else if (ilk) { o.saat = tur.saat; o.ders = null; }
  }

  function sinifSalonlariSec(o) {
    const sinifli = o.sinavlar.filter((s) => s.kural === 'sinif');
    if (!sinifli.length) return;
    const subeler = new Set(sinifli.flatMap((s) => s.subeler));
    const ids = veri.salonlar.filter((s) => s.sube && subeler.has(s.sube)).map((s) => s.id);
    if (!ids.length) return;
    o.salonIds = sinifli.length === o.sinavlar.length ? ids : o.salonIds.concat(ids.filter((i) => !o.salonIds.includes(i)));
  }

  // Yetecek kadar salon: zorunlular (kendi sınıfında oturanlar, sabitler), sonra giren şubelerin derslikleri, sonra diğerleri
  function salonOner(o) {
    const kat = M.katilanlar(veri, o);
    if (!kat.length) return [];
    const zorunlu = new Set(), kendi = new Set();
    for (const { ogrenci, sinav } of kat) {
      (sinav.kural === 'sinif' ? zorunlu : kendi).add(ogrenci.sube);
      if (ogrenci.sabit && ogrenci.sabit.salonId) zorunlu.add(ogrenci.sabit.salonId);
    }
    // ayrı oturan düzeyler: her birine yetecek kadar salon, önce kendi düzeyinin derslikleri
    const havuz = new Map();
    for (const { ogrenci, sinav } of kat) {
      if (sinav.kural === 'sinif') continue;
      const a = M.havuzAdi(sinav, ogrenci.sube);
      havuz.set(a, (havuz.get(a) || 0) + 1);
    }
    if (havuz.size > 1) {
      const bos = veri.salonlar.filter((s) => !(s.sube && zorunlu.has(s.sube)));
      const sec = new Set(veri.salonlar.filter((s) => !bos.includes(s) || zorunlu.has(s.id)).map((s) => s.id));
      const kalan = new Set(bos);
      for (const [a, n] of [...havuz].sort((x, y) => (x[0] === '') - (y[0] === '') || y[1] - x[1])) {
        const uygun = (s) => (!s.sube ? 1 : (a ? M.duzey(s.sube) === a : !havuz.has(M.duzey(s.sube))) ? 0 : 2);
        let yer = 0;
        for (const s of [...kalan].sort((x, y) => uygun(x) - uygun(y))) {
          if (yer >= n) break;
          yer += M.kapasite(s, o.ayar.siraBasi); kalan.delete(s); sec.add(s.id);
        }
      }
      return veri.salonlar.filter((s) => sec.has(s.id)).map((s) => s.id);
    }
    const oncelik = (s) => (zorunlu.has(s.id) || (s.sube && zorunlu.has(s.sube)) ? 0 : s.sube && kendi.has(s.sube) ? 1 : 2);
    const secilen = new Set();
    let yer = 0;
    for (const d of [0, 1, 2]) for (const s of veri.salonlar) {
      if (oncelik(s) !== d || (d && yer >= kat.length)) continue;
      secilen.add(s.id);
      yer += M.kapasite(s, o.ayar.siraBasi);
    }
    return veri.salonlar.filter((s) => secilen.has(s.id)).map((s) => s.id);
  }

  function sinavEkrani(id) {
    const o = oturumBul(id);
    if (!o) { git('sinavlar'); return null; }
    if (ui.salonOto.has(id)) {
      const oneri = salonOner(o);
      if (oneri.join() !== o.salonIds.join()) { o.salonIds = oneri; degisti(); }
    }
    const kok = h('section', { sinif: 'ekran dar' });
    kok.append(geriBag('Sınavlar', 'sinavlar'));
    kok.append(h('h1', null, o.yerlesim ? 'Sınavı düzenle' : 'Yeni sınav'));
    o.sinavlar.forEach((s, i) => {
      kok.append(turBolumu(o, s, i));
      if (i === 0) kok.append(zamanBolumu(o));
      kok.append(sinavAyrinti(o, s, i));
    });
    kok.append(h('div', { sinif: 'blok' }, h('button', {
      type: 'button', sinif: 'dugme', 'data-test': 'baska-sinav',
      onclick: () => { const son = veri.turler.find((x) => x.id === o.sinavlar[o.sinavlar.length - 1].turId); const t = son && son.kaynak === 'ders' ? son : veri.turler.find((x) => x !== son) || veri.turler[0]; const s = yeniSinavNesnesi(t); if (t) turUygula(o, s, t, false); o.sinavlar.push(s); degisti(); ciz(); },
    }, 'Bu saate başka sınav ekle')));
    kok.append(salonBolumu(o));
    kok.append(digerAyarlar(o));
    const den = M.denetle(veri, o);
    if (den.length && o.salonIds.length && M.sayac(veri, o).ogrenci) {  // boşken alt çubuk ne yapılacağını zaten söylüyor
      kok.append(h('ul', { sinif: 'kontrol', 'data-test': 'kontrol' }, den.map((d) => h('li', { sinif: d.onem === 'hata' ? 'hata' : 'uyari' }, d.mesaj))));
    }
    kok.append(altCubuk(o, den));
    return kok;
  }

  function turBolumu(o, s, i) {
    const ilk = i === 0;
    const butonlar = veri.turler.map((t) => h('button', {
      type: 'button', sinif: 'sec' + (s.turId === t.id ? ' secili' : ''), 'aria-pressed': String(s.turId === t.id), 'data-test': 'tur',
      onclick: () => { turUygula(o, s, t, ilk); degisti(); ciz(); },
    }, t.ad));
    butonlar.push(h('button', {
      type: 'button', sinif: 'sec' + (s.turId === null ? ' secili' : ''), 'aria-pressed': String(s.turId === null), 'data-test': 'tur',
      onclick: () => { s.turId = null; degisti(); ciz(); },
    }, 'Başka'));
    const t = turBul(s.turId);
    const adGoster = !t || t.kaynak === 'ders';
    return h('div', { sinif: 'blok' },
      h('h2', null, ilk ? 'Hangi sınav?' : (i + 1) + '. sınav'),
      h('div', { sinif: 'secenekler' }, butonlar),
      adGoster ? alan('Sınavın adı', metinGirdi(s, 'ad', { 'data-k': 'ad-' + s.id, placeholder: '9. sınıf Matematik', 'data-test': 'sinav-ad', onchange: yenidenCiz })) : null,
      !ilk ? h('button', { type: 'button', sinif: 'bag tehlike', onclick: () => { o.sinavlar.splice(i, 1); degisti(); ciz(); } }, 'Bu sınavı kaldır') : null);
  }

  function zamanBolumu(o) {
    const s0 = o.sinavlar[0], t0 = turBul(s0.turId);
    const dersli = t0 && t0.kaynak === 'ders';
    return h('div', { sinif: 'blok' },
      h('h2', null, 'Ne zaman?'),
      h('div', { sinif: 'yan' },
        alan('Gün', h('input', {
          type: 'date', value: o.tarih, 'data-k': 'tarih', 'data-test': 'tarih',
          oninput: (e) => { if (tarihGecerli(e.target.value)) { o.tarih = e.target.value; degisti(); } }, onchange: yenidenCiz,
        })),
        dersli
          ? alan('Hangi ders saati?', h('select', {
            'data-k': 'ders', 'data-test': 'ders', value: String(o.ders),
            onchange: (e) => { const d = veri.dersler.find((x) => x.no === Number(e.target.value)); if (d) { o.ders = d.no; o.saat = d.saat; o.sinavlar.forEach((s) => { const t = turBul(s.turId); if (t && t.kaynak === 'ders') s.sure = d.sure; }); degisti(); } ciz(); },
          }, veri.dersler.map((d) => h('option', { value: String(d.no) }, d.no + '. ders · ' + d.saat))))
          : alan('Saat', h('input', {
            type: 'time', value: o.saat, 'data-k': 'saat', 'data-test': 'saat',
            oninput: (e) => { if (saatGecerli(e.target.value)) { o.saat = e.target.value; degisti(); } }, onchange: yenidenCiz,
          })),
        alan('Süre (dakika)', h('input', {
          type: 'number', min: 5, max: 600, step: 5, value: String(s0.sure), 'data-k': 'sure-' + s0.id, 'data-test': 'sure',
          oninput: (e) => { const n = Number(e.target.value); if (n >= 5 && n <= 600) { s0.sure = n; degisti(); } }, onchange: yenidenCiz,
        }))),
      h('p', { sinif: 'ipucu', 'data-test': 'saat-aralik' }, o.saat + ' – ' + M.oturumBitis(o) + ' arası'));
  }

  function sinavAyrinti(o, s, i) {
    const kok = h('div', { sinif: 'blok' });
    kok.append(h('h2', null, i === 0 ? 'Hangi şubeler girecek?' : s.ad + ' · şubeler'));
    if (i > 0) {
      kok.append(alan('Süre (dakika)', h('input', {
        type: 'number', min: 5, max: 600, step: 5, value: String(s.sure), 'data-k': 'sure-' + s.id,
        oninput: (e) => { const n = Number(e.target.value); if (n >= 5 && n <= 600) { s.sure = n; degisti(); } }, onchange: yenidenCiz,
      })));
    }
    kok.append(subeSecici(o, s));
    kok.append(cikarBolumu(o, s));
    kok.append(h('h2', { sinif: 'alt-baslik' }, 'Nasıl oturtulsun?'));
    kok.append(kuralSecici(o, s));
    kok.append(formBolumu(o, s));
    return kok;
  }

  function subeSecici(o, s) {
    const tum = M.subeler(veri.ogrenciler);
    if (!tum.length) return bosDurum('Öğrenci listesi boş. Önce listeyi yükle.', 'Öğrencilere git', 'ogrenciler');
    const baska = new Set();
    o.sinavlar.forEach((x) => { if (x !== s) x.subeler.forEach((b) => baska.add(b)); });
    const gruplar = new Map();
    for (const b of tum) {
      const n = parseInt(b.ad, 10);
      const k = Number.isFinite(n) ? n : 0;
      if (!gruplar.has(k)) gruplar.set(k, []);
      gruplar.get(k).push(b);
    }
    const degis = () => { if (o.sinavlar.some((x) => x.kural === 'sinif')) sinifSalonlariSec(o); degisti(); ciz(); };
    const cikti = [];
    for (const [k, liste] of [...gruplar.entries()].sort((a, b) => a[0] - b[0])) {
      const secilebilir = liste.filter((b) => !baska.has(b.ad));
      const hepsiSecili = secilebilir.length > 0 && secilebilir.every((b) => s.subeler.includes(b.ad));
      cikti.push(h('div', { sinif: 'grup' },
        h('div', { sinif: 'grup-ust' },
          h('strong', null, k ? k + '. sınıf' : 'Diğer'),
          secilebilir.length ? h('button', {
            type: 'button', sinif: 'bag', 'data-test': 'sinif-hepsi',
            onclick: () => { if (hepsiSecili) s.subeler = s.subeler.filter((x) => !secilebilir.some((b) => b.ad === x)); else secilebilir.forEach((b) => { if (!s.subeler.includes(b.ad)) s.subeler.push(b.ad); }); degis(); },
          }, hepsiSecili ? (k ? k + "'" + lerEki(k) + ' hepsini bırak' : 'Hepsini bırak') : (k ? k + "'" + lerEki(k) + ' hepsi' : 'Hepsi')) : null),
        h('div', { sinif: 'secenekler' }, liste.map((b) => {
          const sec = s.subeler.includes(b.ad), kapali = baska.has(b.ad);
          return h('button', {
            type: 'button', sinif: 'sec' + (sec ? ' secili' : ''), 'aria-pressed': String(sec), disabled: kapali, 'data-test': 'sube', 'data-sube': b.ad,
            title: kapali ? 'Bu şube bu saatteki başka sınavda' : null,
            onclick: () => { if (sec) s.subeler = s.subeler.filter((x) => x !== b.ad); else s.subeler.push(b.ad); degis(); },
          }, b.ad, h('span', { sinif: 'say' }, String(b.sayi)));
        }))));
    }
    return h('div', { sinif: 'gruplar' }, cikti);
  }

  function cikarBolumu(o, s) {
    const anahtar = 'cikar-' + s.id;
    const secili = new Set(s.subeler);
    const adaylar = veri.ogrenciler.filter((x) => secili.has(x.sube));
    const ara = trKucuk(ui.cikarAra[s.id] || '');
    const sonuc = ara ? adaylar.filter((x) => trKucuk(x.ad).includes(ara) || x.no.includes(ara)).slice(0, 8) : [];
    const cik = new Set(s.cikarilan);
    const degis = (no) => { if (cik.has(no)) s.cikarilan = s.cikarilan.filter((x) => x !== no); else s.cikarilan.push(no); degisti(); ciz(); };
    const ad = (no) => { const x = veri.ogrenciler.find((y) => y.no === no); return x ? x.ad + ' (' + x.sube + ')' : no; };
    return h('details', { sinif: 'katla', open: ui.acik.has(anahtar), ontoggle: (e) => acikTut(anahtar, e.target.open), 'data-test': 'cikar' },
      h('summary', null, s.cikarilan.length ? s.cikarilan.length + ' öğrenci çıkarıldı' : 'Sınava girmeyecek öğrenci var mı?'),
      h('div', { sinif: 'katla-ic' },
        h('input', {
          type: 'text', placeholder: 'Ad ya da numara yaz', value: ui.cikarAra[s.id] || '', 'data-k': 'cikar-ara-' + s.id, 'aria-label': 'Çıkarılacak öğrenciyi ara', autocomplete: 'off',
          oninput: (e) => { ui.cikarAra[s.id] = e.target.value; ciz(); },
        }),
        sonuc.map((x) => h('label', { sinif: 'onay' }, h('input', { type: 'checkbox', checked: cik.has(x.no), onchange: () => degis(x.no) }), x.ad + ' · ' + x.sube + ' · ' + x.no)),
        ara && !sonuc.length ? h('p', { sinif: 'ipucu' }, 'Seçili şubelerde bu adla öğrenci yok.') : null,
        s.cikarilan.length ? h('div', { sinif: 'secenekler' }, s.cikarilan.map((no) => h('button', { type: 'button', sinif: 'sec secili', title: 'Geri ekle', onclick: () => degis(no) }, ad(no) + '  ×'))) : null));
  }

  const KURALLAR = [
    ['karma', 'Bütün şubeler karışsın', 'Hepsi aynı salonlarda karışır. Aynı şubeden olanlar yan yana gelmez.'],
    ['ayri', 'Seçtiğim sınıflar ayrı, diğerleri karışsın', 'Örneğin 12\'ler 12\'lerle oturur, kalanlar tamamen karışır. Aynı şubeden olanlar yan yana gelmez.'],
    ['duzey', 'Her sınıf kendi arasında karışsın', '9\'lar 9\'larla, 12\'ler 12\'lerle aynı salonda. Aynı şubeden olanlar yan yana gelmez.'],
    ['capraz', 'Yan yana farklı sınıflar otursun', '9\'un yanına 10, 11 ya da 12 gelir. Aynı şubeden olanlar da yan yana gelmez.'],
    ['rastgele', 'Tamamen rastgele', 'Kim nereye otururse otursun.'],
    ['liste', 'Listedeki sırayla', 'Numaraya ya da ada göre sırayla otursunlar.'],
    ['sinif', 'Kendi sınıflarında', 'Her şube kendi salonuna otursun.'],
  ];
  function kuralSecici(o, s) {
    return h('div', { sinif: 'kurallar', role: 'radiogroup' }, KURALLAR.map(([k, ad, aciklama]) => h('label', { sinif: 'kural' + (s.kural === k ? ' secili' : '') },
      h('input', {
        type: 'radio', name: 'kural-' + s.id, value: k, checked: s.kural === k, 'data-test': 'kural-' + k, 'data-k': 'kural-' + s.id + '-' + k,
        onchange: () => { s.kural = k; if (k === 'ayri' && !(s.ayriDuzeyler || []).length) s.ayriDuzeyler = duzeyler(s).slice(-1); if (k === 'sinif') sinifSalonlariSec(o); degisti(); ciz(); },
      }),
      h('span', { sinif: 'kural-metin' }, h('strong', null, ad), h('span', { sinif: 'ikincil' }, aciklama),
        k === 'liste' && s.kural === 'liste' ? h('select', {
          'data-k': 'liste-sira-' + s.id, 'aria-label': 'Sıralama', value: s.listeSira,
          onchange: (e) => { s.listeSira = e.target.value; degisti(); ciz(); },
        }, h('option', { value: 'no' }, 'Okul numarasına göre'), h('option', { value: 'ad' }, 'Ada göre')) : null,
        k === 'ayri' && s.kural === 'ayri' ? ayriSecici(s) : null))));
  }
  // Sınava giren düzeyler (şube seçilmediyse okuldakiler), küçükten büyüğe
  function duzeyler(s) {
    const l = s.subeler.length ? s.subeler : M.subeler(veri.ogrenciler).map((b) => b.ad);
    return [...new Set(l.map(M.duzey))].sort((a, b) => (a === 'Diğer') - (b === 'Diğer') || a - b).filter((d, i, t) => d !== 'Diğer' || t.length > 1);
  }
  function ayriSecici(s) {
    const secili = s.ayriDuzeyler || [];
    return h('span', { sinif: 'secenekler ayri-sec', role: 'group', 'aria-label': 'Ayrı oturacak sınıflar' }, duzeyler(s).map((d) => {
      const v = secili.includes(d);
      return h('button', {
        type: 'button', sinif: 'sec' + (v ? ' secili' : ''), 'aria-pressed': String(v), 'data-test': 'ayri-duzey', 'data-k': 'ayri-' + s.id + '-' + d,
        onclick: () => { s.ayriDuzeyler = v ? secili.filter((x) => x !== d) : secili.concat(d); degisti(); ciz(); },
      }, d === 'Diğer' ? d : d + "'" + (lerEki(d) === 'ların' ? 'lar' : 'ler'));
    }));
  }

  // Optik formun bölümleri; TYT, AYT, YDT, LGS hazır gelir
  function formBolumu(o, s) {
    const f = formAl(s), anahtar = 'form-' + s.id;
    const yaz = (yeni) => { s.form = yeni; degisti(); ciz(); };
    const sigar = !!K.optik(f);
    return h('details', { sinif: 'katla', open: ui.acik.has(anahtar), ontoggle: (e) => acikTut(anahtar, e.target.open), 'data-test': 'form-bolumu' },
      h('summary', null, 'Optik form: ' + f.bolumler.reduce((t, b) => t + b.soru, 0) + ' soru'),
      h('div', { sinif: 'katla-ic' },
        h('div', { sinif: 'secenekler' }, Object.keys(K.FORMLAR).map((k) => h('button', { type: 'button', sinif: 'sec', 'data-test': 'form-' + k, onclick: () => yaz(kopya(K.FORMLAR[k])) }, k))),
        f.bolumler.map((b, i) => h('div', { sinif: 'form-satir' },
          h('input', { type: 'text', value: b.ad, 'aria-label': 'Bölüm adı', 'data-k': 'fb-' + s.id + i, onchange: (e) => { b.ad = e.target.value.trim() || 'Bölüm'; yaz(f); } }),
          h('input', { type: 'number', min: 1, max: 100, value: String(b.soru), 'aria-label': 'Soru sayısı', 'data-k': 'fs-' + s.id + i, 'data-test': 'form-soru', onchange: (e) => { b.soru = Math.max(1, Math.min(100, Math.round(Number(e.target.value)) || 1)); yaz(f); } }),
          f.bolumler.length > 1 ? h('button', { type: 'button', sinif: 'bag tehlike', onclick: () => { f.bolumler.splice(i, 1); yaz(f); } }, 'Sil') : null)),
        h('div', { sinif: 'eylemler' }, h('button', { type: 'button', sinif: 'dugme kucuk', onclick: () => { f.bolumler.push({ ad: 'Yeni bölüm', soru: 10 }); yaz(f); } }, 'Bölüm ekle'),
          h('select', { sinif: 'dar', 'aria-label': 'Şık sayısı', value: String(f.sik), onchange: (e) => { f.sik = Number(e.target.value); yaz(f); } }, h('option', { value: '4' }, '4 şık (A–D)'), h('option', { value: '5' }, '5 şık (A–E)'))),
        sigar ? null : h('p', { sinif: 'hata-yazi' }, 'Bu kadar soru bir sayfaya sığmıyor.')));
  }

  function salonBolumu(o) {
    const secili = o.salonIds.map(salonBul).filter(Boolean);
    const siraOnemli = o.ayar.doldurma === 'sirayla' || o.sinavlar.some((s) => s.kural === 'liste');
    const digerleri = veri.salonlar.filter((s) => !o.salonIds.includes(s.id));
    const toplam = secili.reduce((t, s) => t + M.kapasite(s, o.ayar.siraBasi), 0);
    const tasi = (i, d) => { const j = i + d; if (j < 0 || j >= o.salonIds.length) return; const a = o.salonIds; [a[i], a[j]] = [a[j], a[i]]; ui.salonOto.delete(o.id); degisti(); ciz(); };
    const kok = h('div', { sinif: 'blok' }, h('h2', null, 'Hangi salonlarda?'));
    if (!veri.salonlar.length) { kok.append(bosDurum('Henüz salon yok. Önce salonu kur.', 'Salon ekle', 'salonlar')); return kok; }
    kok.append(h('div', { sinif: 'yan-ara' },
      h('span', { sinif: 'ikincil', 'data-test': 'salon-toplam' }, secili.length + ' salon · ' + toplam + ' yer'),
      h('button', {
        type: 'button', sinif: 'bag', 'data-test': 'salon-hepsi',
        onclick: () => { ui.salonOto.delete(o.id); o.salonIds = secili.length === veri.salonlar.length ? [] : veri.salonlar.map((s) => s.id); degisti(); ciz(); },
      }, secili.length === veri.salonlar.length ? 'Hepsini bırak' : 'Hepsini seç')));
    const satir = (s, i) => h('div', { sinif: 'salon-satir' },
      h('label', { sinif: 'onay' },
        h('input', {
          type: 'checkbox', checked: i >= 0, 'data-test': 'salon-sec', 'data-ad': s.ad,
          onchange: (e) => { ui.salonOto.delete(o.id); if (e.target.checked) o.salonIds.push(s.id); else o.salonIds = o.salonIds.filter((x) => x !== s.id); degisti(); ciz(); },
        }),
        h('span', null, h('strong', null, s.ad), h('span', { sinif: 'ikincil' }, ' ' + M.kapasite(s, o.ayar.siraBasi) + ' yer' + (s.sube && s.sube !== s.ad ? ' · ' + s.sube : '')))),
      i >= 0 && siraOnemli ? h('span', { sinif: 'satir-eylem' },
        h('button', { type: 'button', sinif: 'dugme kucuk', disabled: i === 0, 'aria-label': s.ad + ' yukarı', onclick: () => tasi(i, -1) }, '↑'),
        h('button', { type: 'button', sinif: 'dugme kucuk', disabled: i === o.salonIds.length - 1, 'aria-label': s.ad + ' aşağı', onclick: () => tasi(i, 1) }, '↓')) : null);
    secili.forEach((s, i) => kok.append(satir(s, i)));
    digerleri.forEach((s) => kok.append(satir(s, -1)));
    if (siraOnemli && secili.length > 1) kok.append(h('p', { sinif: 'ipucu' }, 'Salonlar bu sırayla doldurulur. Sırayı ↑ ↓ ile değiştir.'));
    return kok;
  }

  function digerAyarlar(o) {
    const a = o.ayar;
    return h('details', { sinif: 'katla blok', open: ui.acik.has('diger'), ontoggle: (e) => acikTut('diger', e.target.open), 'data-test': 'diger-ayarlar' },
      h('summary', null, 'Diğer ayarlar'),
      h('div', { sinif: 'katla-ic' },
        alan('Sırada kaç kişi otursun?', h('select', {
          'data-k': 'sirabasi', 'data-test': 'sirabasi', value: String(a.siraBasi),
          onchange: (e) => { a.siraBasi = Number(e.target.value); degisti(); ciz(); },
        }, h('option', { value: '0' }, 'Salon nasıl çizildiyse öyle'), h('option', { value: '1' }, 'Sırada 1 kişi (aralıklı)'), h('option', { value: '2' }, 'Sırada en çok 2 kişi'))),
        alan('Salonlar nasıl dolsun?', h('select', {
          'data-k': 'doldurma', 'data-test': 'doldurma', value: a.doldurma,
          onchange: (e) => { a.doldurma = e.target.value; degisti(); ciz(); },
        }, h('option', { value: 'esit' }, 'Salonlara eşit dağıt'), h('option', { value: 'sirayla' }, 'Önce ilk salonu doldur'))),
        h('label', { sinif: 'onay' }, h('input', {
          type: 'checkbox', checked: a.oncekindenKacin, 'data-test': 'onceki-kacin',
          onchange: (e) => { a.oncekindenKacin = e.target.checked; degisti(); ciz(); },
        }), 'Herkes her sınavda farklı salona ve yere otursun (bütün sınavlara bakar)')));
  }

  function altCubuk(o, den) {
    const say = M.sayac(veri, o);
    const hata = den.filter((d) => d.onem === 'hata').length, uyari = den.length - hata;
    let neden = null;
    if (!say.ogrenci) neden = 'Önce şube seç.';
    else if (!o.salonIds.length) neden = 'Önce salon seç.';
    const var_ = !!o.yerlesim;
    const bay = var_ && M.bayatMi(veri, o);
    return h('div', { sinif: 'alt-cubuk', 'data-test': 'alt-cubuk' },
      h('div', { sinif: 'sayac' },
        h('strong', { 'data-test': 'sayac' }, say.ogrenci + ' öğrenci · ' + say.yer + ' yer'),
        !neden && say.acik ? h('span', { sinif: 'hata-yazi' }, say.acik + ' kişiye yer yok. ' + (o.ayar.siraBasi ? 'Salon ekle ya da sırada oturan sayısını artır.' : 'Başka salon da seç.')) : null,
        !neden && !say.acik && (hata || uyari) ? h('span', { sinif: hata ? 'hata-yazi' : 'uyari-yazi' }, (hata ? hata + ' sorun' : '') + (hata && uyari ? ', ' : '') + (uyari ? uyari + ' uyarı' : '') + ' aşağıda') : null,
        neden ? h('span', { sinif: 'ikincil' }, neden) : null,
        var_ && !bay ? h('span', { sinif: 'ikincil' }, 'Bu sınav yerleştirildi.') : null),
      h('span', { sinif: 'alt-eylem' },
        var_ ? h('button', { type: 'button', sinif: 'dugme', 'data-test': 'sonucu-gor', onclick: () => git('sonuc/' + o.id) }, 'Sonucu gör') : null,
        h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'yerlestir', disabled: !!neden, onclick: () => yerlestirIste(o) }, var_ ? 'Yeniden yerleştir' : 'Yerleştir')));
  }

  // ---------- yerleştirme ----------
  function elleDegisti(o) {
    if (!o.yerlesim || M.bayatMi(veri, o)) return false;
    if (o.yerlesim.elle != null) return o.yerlesim.elle; // eski kayıtta yok: yeniden hesaplayıp karşılaştır
    const yeni = M.yerlestir(veri, o, o.yerlesim.tohum);
    const anahtar = (y) => y.atamalar.map((a) => a.no + '>' + a.salonId + ':' + a.hucre + ':' + a.koltuk).sort().join('|');
    return anahtar(yeni) !== anahtar(o.yerlesim);
  }
  async function yerlestirIste(o) {
    if (o.yerlesim && elleDegisti(o)) {
      const tamam = await soru('Elle yaptığın değişiklikler silinsin mi?', 'Yeniden yerleştirirsen elle değiştirdiğin yerler kaybolur. Geri al düğmesi eski yerleşimi getirir.', 'Yeniden yerleştir', true);
      if (!tamam) return;
    }
    yerlestirCalistir(o);
  }
  function yerlestirCalistir(o) {
    bildir('Yerleştiriliyor…');
    document.body.classList.add('mesgul');
    setTimeout(() => {
      try {
        if (o.yerlesim) (ui.gerial[o.id] = ui.gerial[o.id] || []).push(kopya(o.yerlesim));
        o.yerlesim = M.yerlestir(veri, o, Math.floor(Math.random() * 2147483647));
        ui.secili = null; ui.secAcik = null; ui.vurgu = null;
        degisti();
        $('#toast').replaceChildren();
        git('sonuc/' + o.id);
      } catch (e) {
        console.error(e);
        bildir('Yerleştirilemedi. Salon ve şube seçimini kontrol edip tekrar dene.');
      } finally { document.body.classList.remove('mesgul'); }
    }, 30);
  }

  // =====================================================================
  // KROKİ (sonuç, salon düzenleyici ve sabit yer seçimi ortak)
  // =====================================================================
  // o: { siraBasi, koltukYap(info) → öğe, duzen:bool }
  function krokiCiz(salon, o) {
    const kol = M.koltuklar(salon, o.siraBasi || 0);
    const harita = new Map(kol.map((k) => [k.hucre + ':' + k.koltuk, k]));
    const izgara = h('div', { sinif: 'izgara', stil: { gridTemplateColumns: 'repeat(' + salon.sutun + ', auto)' } });
    for (let r = 0; r < salon.satir; r++) {
      for (let c = 0; c < salon.sutun; c++) izgara.append(hucreOge(salon, r * salon.sutun + c, harita, o));
    }
    return krokiCevre(salon, izgara, o);
  }
  function hucreOge(salon, idx, harita, o) {
    const v = salon.hucreler[idx];
    const r = Math.floor(idx / salon.sutun), c = idx % salon.sutun;
    if (!v) {
      return h('div', {
        sinif: 'bosluk' + (o.duzen ? ' boyanir' : ''), 'data-h': o.duzen ? idx : null, 'data-test': o.duzen ? 'hucre' : null,
        tabindex: o.duzen ? 0 : null, role: o.duzen ? 'button' : null, 'aria-label': o.duzen ? 'Boşluk, ' + (r + 1) + '. sıra ' + (c + 1) + '. sütun' : null,
      });
    }
    const sira = h('div', {
      sinif: 'sira k' + v + (o.duzen ? ' boyanir' : ''), 'data-h': o.duzen ? idx : null, 'data-test': o.duzen ? 'hucre' : null,
      tabindex: o.duzen ? 0 : null, role: o.duzen ? 'button' : null, 'aria-label': o.duzen ? v + ' kişilik sıra, ' + (r + 1) + '. sıra ' + (c + 1) + '. sütun' : null,
    });
    for (let k = 0; k < v; k++) {
      const bilgi = harita.get(idx + ':' + k);
      sira.append(o.koltukYap({ idx, k, r, c, yerNo: bilgi ? bilgi.yerNo : null, kullanilir: !!bilgi }));
    }
    return sira;
  }
  function krokiCevre(salon, izgara, o) {
    const slot = (konum) => h('div', { sinif: 'slot ' + konum },
      salon.masa === konum ? h('div', { sinif: 'masa', 'data-test': 'masa' }, 'Öğretmen masası') : null,
      salon.kapi === konum + '-on' ? h('div', { sinif: 'kapi', 'data-test': 'kapi' }, 'Kapı') : null);
    const alt = (konum) => h('div', { sinif: 'slot ' + konum }, salon.kapi === konum + '-arka' ? h('div', { sinif: 'kapi', 'data-test': 'kapi' }, 'Kapı') : null);
    const arkada = /-arka$/.test(salon.kapi);
    const k = h('div', { sinif: 'kroki' },
      h('div', { sinif: 'tahta' }, h('span', null, 'Tahta')),
      h('div', { sinif: 'ust-satir' }, slot('sol'), slot('orta'), slot('sag')),
      izgara,
      arkada ? h('div', { sinif: 'ust-satir alt-satir' }, alt('sol'), alt('orta'), alt('sag')) : null);
    return h('div', { sinif: 'kroki-kay', 'data-kay': o.kay || 'kroki', tabindex: 0, 'aria-label': 'Sınıf krokisi' }, k);
  }

  // =====================================================================
  // SONUÇ
  // =====================================================================
  async function optikYazdir(o) {
    let salon = '', n = 1;
    const say = (id) => o.yerlesim.atamalar.filter((a) => !id || a.salonId === id).length;
    const sigar = (k) => o.sinavlar.every((s) => K.optik(Object.assign({}, formAl(s), k > 1 ? { sayfada: k } : null)));
    const form = o.sinavlar.map((s) => { const f = formAl(s); return h('li', null, s.ad + ': ' + f.bolumler.map((b) => b.ad + ' ' + b.soru).join(', ')); });
    const secim = h('div', null), ciz = () => {
      const yaprak = o.yerlesim.salonlar.filter((s) => !salon || s.id === salon).reduce((t, s) => t + Math.ceil(say(s.id) / n), 0) + 3 * o.sinavlar.length;
      secim.replaceChildren(h('div', { sinif: 'secenekler', role: 'group', 'aria-label': 'Bir sayfaya kaç optik' }, [1, 2, 3, 4].map((k) => h('button', { type: 'button', sinif: 'sec' + (n === k ? ' secili' : ''), disabled: !sigar(k), 'aria-pressed': String(n === k), 'data-test': 'optik-sayfada-' + k, onclick: () => { n = k; ciz(); } }, k === 1 ? '1 (tam sayfa)' : String(k)))),
        h('p', { sinif: 'ipucu', 'data-test': 'optik-kagit' }, yaprak + ' yaprak kâğıt çıkar.' + (n > 1 ? ' Kesme çizgisinden kes. Yatay ya da dikey ayarlaman gerekmez, formlar kâğıda kendiliğinden yerleşir.' : '')),
        [2, 3, 4].some((k) => !sigar(k)) ? h('p', { sinif: 'ipucu' }, 'Seçilemeyenlere bu sınavın soruları sığmıyor: yuvarlaklar doldurulamayacak kadar küçülürdü.') : '');
    };
    ciz();
    const ok = await pencere({
      baslik: 'Optik form yazdır', tamam: 'Yazdır', test: 'optik-yazdir',
      govde: h('div', null, h('ul', { sinif: 'ikincil' }, form), h('p', { sinif: 'ipucu' }, 'Soru sayılarını sınavı düzenlerken değiştirebilirsin. Her forma öğrencinin adı ve salonu basılır; sona üç yedek eklenir.'),
        alan('Hangi salonlar?', h('select', { 'data-test': 'optik-salon', onchange: (e) => { salon = e.target.value; ciz(); } },
          h('option', { value: '' }, 'Hepsi (' + say('') + ' form)'), o.yerlesim.salonlar.map((s) => h('option', { value: s.id }, s.ad + ' (' + say(s.id) + ' form)')))),
        h('p', { sinif: 'alan-ad' }, 'Bir sayfaya kaç optik?'), secim),
    });
    if (ok) yazdirKur(o, 'optik', salon, n);
  }
  // Kâğıdın görünüşü: beş küçük önizleme; renksiz yazıcıda da ayırt edilir
  function tasarimSecici() {
    return h('div', { sinif: 'tasarimlar', role: 'radiogroup', 'aria-label': 'Kâğıt tasarımı' }, h('span', { sinif: 'ikincil' }, 'Tasarım'),
      h('div', null, TASARIMLAR.map(([k, ad]) => h('button', {
        type: 'button', role: 'radio', 'aria-checked': String(tasarim() === k), title: ad, 'data-test': 'tasarim-' + k, sinif: 'tasarim ts-' + k + (tasarim() === k ? ' secili' : ''),
        onclick: () => { veri.tasarim = k; degisti(); ciz(); document.querySelector('[data-test=yazdir-menu]').open = true; },
      }, h('i', { sinif: 'm-bas' }), h('i', { sinif: 'm-ic' }, ['9', '10', '11', '12'].map((d) => h('b', { 'data-d': d }))), h('span', null, ad)))));
  }
  const gerialYigin = (o) => (ui.gerial[o.id] = ui.gerial[o.id] || []);

  function sonucEkrani(id) {
    const o = oturumBul(id);
    if (!o) { git('sinavlar'); return null; }
    if (!o.yerlesim) { git('sinav/' + id); return null; }
    const y = o.yerlesim;
    const bayat = M.bayatMi(veri, o);
    if (!ui.salonSec[o.id] || !y.salonlar.some((s) => s.id === ui.salonSec[o.id])) ui.salonSec[o.id] = y.salonlar.length ? y.salonlar[0].id : null;
    const salon = y.salonlar.find((s) => s.id === ui.salonSec[o.id]);
    const harita = new Map(y.atamalar.map((a) => [a.salonId + ':' + a.hucre + ':' + a.koltuk, a]));
    const sorun = M.sorunlar(y, o);
    const sorunlu = new Set(sorun.kisiler);
    const cokSinav = o.sinavlar.length > 1;
    const sinavAd = new Map(o.sinavlar.map((s) => [s.id, s.ad]));

    const kok = h('section', { sinif: 'ekran' });
    kok.append(h('div', { sinif: 'ekran-ust' },
      h('div', null, h('h1', null, sinavAdlari(o)),
        h('p', { sinif: 'ikincil' }, h('a', { sinif: 'geri', href: '#/sinavlar' }, '← Sınavlar'), '  ·  ' + gunYaz(o.tarih) + ' · ' + o.saat + ' – ' + M.oturumBitis(o))),
      h('div', { sinif: 'eylemler' },
        h('details', { sinif: 'menu', 'data-test': 'yazdir-menu' },
          h('summary', { sinif: 'dugme ana-dugme', 'data-test': 'yazdir' }, 'Yazdır'),
          h('div', { sinif: 'menu-liste' },
            [['kroki', 'Salon krokileri (yoklamalı)'], ['sube', 'Şube listeleri'], ['hepsi', 'İkisi birden'], ['optik', 'Optik formlar']].map(([k, ad]) =>
              h('button', { type: 'button', 'data-test': 'yazdir-' + k, onclick: (e) => { e.target.closest('details').open = false; (k === 'optik' ? optikYazdir(o) : yazdirKur(o, k)); } }, ad)),
            tasarimSecici())),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'excel', onclick: () => excelIndir(o) }, 'Excel'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'katilim-ac', onclick: () => git('katilim/' + o.id) }, 'Yoklama ve optik'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'geri-al', disabled: !gerialYigin(o).length, onclick: () => geriAlSonuc(o) }, 'Geri al'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'yeniden-dagit', onclick: () => yerlestirIste(o) }, 'Yeniden dağıt'),
        h('button', { type: 'button', sinif: 'dugme', onclick: () => git('sinav/' + o.id) }, 'Düzenle'))));

    if (bayat) {
      kok.append(h('div', { sinif: 'uyari-kutu', 'data-test': 'bayat' },
        h('span', null, 'Liste ya da ayarlar değişti. Aşağıdaki yerleşim eski hâliyle duruyor.'),
        h('button', { type: 'button', sinif: 'dugme', onclick: () => yerlestirIste(o) }, 'Yeniden dağıt')));
    }

    // ayrım özeti
    let ozetEl = null;
    if (o.sinavlar.some((s) => M.karmaMi(s.kural))) {
      const yan = sorun.ayniSira + sorun.yanSira;
      const ayni = o.sinavlar.some((s) => s.kural === 'capraz') ? (sorun.ayniDuzey ? ' · ' + sorun.ayniDuzey + ' çift aynı sınıftan yan yana' : ' · Yan yanalar hep farklı sınıftan') : '';
      const yazi = (yan ? yan + ' çift yan yana kaldı' : 'Yan yana aynı şubeden kimse yok') + (sorun.onArka ? ' · ' + sorun.onArka + ' çift ön arkaya geldi' : '') + ayni;
      ozetEl = h('p', { sinif: 'ozet ' + (yan || sorun.onArka || sorun.ayniDuzey ? 'uyari-yazi' : 'tamam-yazi'), 'data-test': 'ayrim-ozet' }, yazi);
    }
    let tekrarEl = null;
    if (o.ayar.oncekindenKacin) {
      const t = M.tekrarlar(veri, o);
      const yer = t.yer ? t.yer + ' kişi aynı yere düştü' : 'aynı yere düşen yok';
      if (t.bakilan) tekrarEl = h('p', { sinif: 'ikincil ozet', 'data-test': 'tekrar-ozet' }, t.salon ? t.salon + ' kişi daha önce de bu salonda oturmuş, ' + yer : 'Kimse daha önce oturduğu salona düşmedi');
    }
    if (y.uyarilar && y.uyarilar.length) kok.append(h('ul', { sinif: 'kontrol', 'data-test': 'yerlesim-uyari' }, y.uyarilar.map((u) => h('li', { sinif: 'uyari' }, u))));

    // yerleşemeyenler
    if (y.acikta.length) {
      kok.append(h('div', { sinif: 'acikta', 'data-test': 'acikta' },
        h('strong', null, y.acikta.length + ' kişi yerleşemedi'),
        h('span', { sinif: 'ikincil' }, 'Birini seç, sonra krokide boş bir yere tıkla.'),
        h('div', { sinif: 'acikta-liste' }, y.acikta.map((a) => h('button', {
          type: 'button', sinif: 'sec' + (ui.secAcik === a.no ? ' secili' : ''), 'aria-pressed': String(ui.secAcik === a.no), 'data-test': 'acikta-kisi',
          onclick: () => { ui.secAcik = ui.secAcik === a.no ? null : a.no; ui.secili = null; ciz(); },
        }, a.ad + ' · ' + a.sube + ' — ' + a.neden)))));
    }

    // öğrenci ara
    const ara = trKucuk(ui.ara.trim());
    const bulunan = ara ? y.atamalar.filter((a) => trKucuk(a.ad).includes(ara) || a.no.includes(ara)).slice(0, 6) : [];
    kok.append(h('div', { sinif: 'sonuc-orta' }, ozetEl || tekrarEl ? h('div', null, ozetEl, tekrarEl) : null, h('div', { sinif: 'ara-kutu' },
      h('input', {
        type: 'text', placeholder: 'Öğrenci ara (ad ya da numara)', value: ui.ara, 'data-k': 'sonuc-ara', 'data-test': 'sonuc-ara', 'aria-label': 'Öğrenci ara', autocomplete: 'off',
        oninput: (e) => { ui.ara = e.target.value; ciz(); },
      }),
      ara ? h('div', { sinif: 'ara-sonuc' }, bulunan.length ? bulunan.map((a) => {
        const sl = y.salonlar.find((s) => s.id === a.salonId);
        return h('button', {
          type: 'button', sinif: 'dugme', 'data-test': 'ara-sonuc',
          onclick: () => { ui.salonSec[o.id] = a.salonId; ui.vurgu = a.no; ciz(); const e = document.querySelector('.koltuk.vurgu'); if (e) e.scrollIntoView({ block: 'center', inline: 'center' }); },
        }, a.ad + ' · ' + a.sube + ' · ' + (sl ? sl.ad : '') + ', yer ' + a.yerNo);
      }) : h('span', { sinif: 'ikincil' }, 'Bu adla öğrenci yok.')) : null)));

    // salon seçici
    kok.append(h('div', { sinif: 'salon-sec', role: 'tablist', 'aria-label': 'Salonlar' }, y.salonlar.map((s) => {
      const dolu = y.atamalar.filter((a) => a.salonId === s.id).length;
      return h('button', {
        type: 'button', role: 'tab', sinif: 'sekme-d' + (s.id === ui.salonSec[o.id] ? ' secili' : ''), 'aria-selected': String(s.id === ui.salonSec[o.id]), 'data-test': 'salon-sekme',
        onclick: () => { ui.salonSec[o.id] = s.id; ciz(); },
      }, s.ad, h('span', { sinif: 'say' }, dolu + '/' + M.kapasite(s, y.siraBasi)));
    })));

    // durum satırı
    let durum = 'Yeri değiştirmek için bir öğrenciye tıkla, sonra gideceği yere tıkla. Sürükleyip bırakabilirsin.';
    if (ui.secili) {
      const a = harita.get(ui.secili.salonId + ':' + ui.secili.hucre + ':' + ui.secili.koltuk);
      durum = (a ? a.ad : 'Boş yer') + ' seçili. Şimdi gideceği yere tıkla. Vazgeçmek için aynı yere tekrar tıkla.';
    } else if (ui.secAcik) {
      const a = y.acikta.find((x) => x.no === ui.secAcik);
      durum = (a ? a.ad : '') + ' seçili. Şimdi boş bir yere tıkla.';
    }
    const durumEl = h('p', { sinif: 'ipucu' + (ui.secili || ui.secAcik ? ' durum-secili' : ''), 'aria-live': 'polite', 'data-test': 'sonuc-durum' }, durum);
    if (ui.secili || ui.secAcik) kok.append(durumEl);

    if (salon) {
      const secimOnce = ui.secili;
      kok.append(krokiCiz(salon, {
        siraBasi: y.siraBasi,
        koltukYap: (info) => koltukOge(o, y, salon, info, harita, sorunlu, cokSinav, sinavAd, secimOnce),
      }));
    }
    if (!(ui.secili || ui.secAcik)) kok.append(durumEl);
    return kok;
  }

  function koltukOge(o, y, salon, info, harita, sorunlu, cokSinav, sinavAd, secili) {
    if (!info.kullanilir) return h('span', { sinif: 'koltuk yok', 'aria-hidden': 'true' });
    const a = harita.get(salon.id + ':' + info.idx + ':' + info.k);
    const sec = secili && secili.salonId === salon.id && secili.hucre === info.idx && secili.koltuk === info.k;
    const yer = { salonId: salon.id, hucre: info.idx, koltuk: info.k };
    const b = h('button', {
      type: 'button',
      sinif: 'koltuk ' + (a ? 'dolu' : 'bos') + (sec ? ' secili' : '') + (a && ui.vurgu === a.no ? ' vurgu' : '') + (a && sorunlu.has(a.no) ? ' sorunlu' : ''),
      'data-test': 'koltuk', 'data-hucre': info.idx, 'data-koltuk': info.k, 'data-yerno': info.yerNo, 'data-no': a ? a.no : null,
      'aria-label': a ? 'Yer ' + info.yerNo + ', ' + a.ad + ', ' + a.sube + (sec ? ', seçili' : '') : 'Yer ' + info.yerNo + ', boş',
      'aria-pressed': sec ? 'true' : null,
      title: a && sorunlu.has(a.no) ? 'Yanında ya da önünde aynı şubeden biri var' : null,
      draggable: !!a, stil: a ? { background: renk(a.sube) } : null,
      onclick: () => koltukTikla(o, yer),
      ondragstart: (e) => { ui.surukle = yer; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', a ? a.no : ''); b.classList.add('suruklenen'); },
      ondragend: () => { b.classList.remove('suruklenen'); },
      ondragover: (e) => { if (ui.surukle) { e.preventDefault(); b.classList.add('hedef'); } },
      ondragleave: () => b.classList.remove('hedef'),
      ondrop: (e) => { e.preventDefault(); b.classList.remove('hedef'); const k = ui.surukle; ui.surukle = null; if (k) yerDegistirIste(o, k, yer); },
    }, h('span', { sinif: 'k-no' }, String(info.yerNo)),
    a ? [h('span', { sinif: 'k-ad' }, a.ad), h('span', { sinif: 'k-alt' }, a.no + ' · ' + a.sube), cokSinav ? h('span', { sinif: 'k-sinav' }, sinavAd.get(a.sinavId) || '') : null] : null);
    return b;
  }

  function atamaBul(y, yer) { return y.atamalar.find((a) => a.salonId === yer.salonId && a.hucre === yer.hucre && a.koltuk === yer.koltuk); }
  const ayniYer = (p, q) => p && q && p.salonId === q.salonId && p.hucre === q.hucre && p.koltuk === q.koltuk;

  function koltukTikla(o, yer) {
    const y = o.yerlesim;
    ui.vurgu = null;
    const dolu = atamaBul(y, yer);
    if (ui.secAcik) {
      if (dolu) { bildir('Orası dolu. Boş bir yer seç.'); return; }
      gerialYigin(o).push(kopya(y));
      try { o.yerlesim = M.aciktanYerlestir(y, ui.secAcik, yer); } catch (e) { gerialYigin(o).pop(); bildir('Buraya yerleştirilemedi.'); return; }
      ui.secAcik = null; degisti(); ciz();
      return;
    }
    if (!ui.secili) {
      if (!dolu) { bildir('Önce yeri değişecek öğrenciye tıkla.'); return; }
      ui.secili = yer; ciz();
      return;
    }
    if (ayniYer(ui.secili, yer)) { ui.secili = null; ciz(); return; }
    const kaynak = ui.secili;
    ui.secili = null;
    yerDegistirIste(o, kaynak, yer);
  }

  function yerDegistirIste(o, a, b) {
    const y = o.yerlesim;
    if (ayniYer(a, b)) { ciz(); return; }
    if (!atamaBul(y, a) && !atamaBul(y, b)) { ciz(); return; }
    gerialYigin(o).push(kopya(y));
    if (gerialYigin(o).length > 50) gerialYigin(o).shift();
    try { o.yerlesim = M.yerDegistir(y, a, b); } catch (e) { gerialYigin(o).pop(); bildir('Bu değişiklik yapılamadı.'); ciz(); return; }
    ui.secili = null;
    degisti(); ciz();
  }

  function geriAlSonuc(o) {
    const yigin = gerialYigin(o);
    if (!yigin.length) return;
    o.yerlesim = yigin.pop();
    ui.secili = null; ui.secAcik = null; ui.vurgu = null;
    degisti(); ciz();
  }

  function excelIndir(o) {
    try {
      const bayt = X.olustur(M.excelSayfalari(veri, o, gunTam(o.tarih) + ' · ' + o.saat + ' – ' + M.oturumBitis(o)));
      ver('sinav-yerlesim-' + o.tarih + '-' + o.saat.replace(':', '') + '.xlsx', bayt, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    } catch (e) {
      console.error(e);
      bildir('Excel dosyası hazırlanamadı. Sayfayı yenileyip tekrar dene.');
    }
  }

  // =====================================================================
  // YAZDIRMA
  // =====================================================================
  // Her sayfa dikey A4. Kroki ve optik milimetrik sabit düzendedir (kagit.js): kamera okuyucu aynı ölçülerle okur.
  const K = globalThis.Kagit, KT = globalThis.Katilim;
  const TASARIMLAR = [['sade', 'Sade'], ['sinif', 'Sınıf renkli'], ['lacivert', 'Lacivert'], ['defter', 'Defter'], ['kontrast', 'Yüksek kontrast']];
  const tasarim = () => (TASARIMLAR.some(([k]) => k === veri.tasarim) ? veri.tasarim : 'sade');
  const mm = (x) => x.toFixed(2) + 'mm';
  const konum = (x, y, w, h) => ({ left: mm(x), top: mm(y), width: mm(w), height: mm(h) });
  function svg(etiket, oz, ...ic) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', etiket);
    for (const k of Object.keys(oz)) e.setAttribute(k, oz[k]);
    e.append(...ic);
    return e;
  }
  function qrOge(metin) {
    const q = globalThis.qrcode(0, 'M');
    q.addData(metin); q.make();
    const n = q.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + c + ' ' + r + 'h1v1h-1z';
    const e = svg('svg', { viewBox: '0 0 ' + n + ' ' + n, 'shape-rendering': 'crispEdges', class: 'p-qr' }, svg('path', { d, fill: '#000' }));
    Object.assign(e.style, konum(K.QR.x, K.QR.y, K.QR.boy, K.QR.boy));
    return e;
  }
  const isaretler = () => K.ISARET.merkez.map(([x, y]) => h('div', { sinif: 'p-isaret', stil: konum(x - K.ISARET.boy / 2, y - K.ISARET.boy / 2, K.ISARET.boy, K.ISARET.boy) }));
  function baskiSayfa(o, test, ad, govde, kose, kod) {
    return h('section', { sinif: 'sayfa ts-' + tasarim() + (kod ? ' okunur' : ''), 'data-test': 'sayfa-' + test, 'data-kod': kod || null },
      kod ? [isaretler(), qrOge(kod)] : null, kose,
      h('div', { sinif: 'b-baslik' },
        veri.okul ? h('div', { sinif: 'b-okul' }, veri.okul) : null,
        h('div', { sinif: 'b-ad' }, ad),
        h('div', { sinif: 'b-sinav' }, sinavAdlari(o)),
        h('div', { sinif: 'b-zaman' }, gunTam(o.tarih) + ' · ' + o.saat + ' – ' + M.oturumBitis(o))),
      govde, h('div', { sinif: 'b-yapan' }, YAPAN));
  }
  // Kroki sağ üst köşe: salonda hangi sınıftan kaç kişi var
  function sinifSayilari(atamalar) {
    const say = new Map();
    for (const a of atamalar) { const d = M.duzey(a.sube); say.set(d, (say.get(d) || 0) + 1); }
    const satirlar = [...say].sort((a, b) => trSirala(a[0], b[0])).map(([d, n]) => [d === 'Diğer' ? d : d + '. sınıf', n]);
    if (satirlar.length > 1) satirlar.push(['Toplam', atamalar.length]);
    return h('table', { sinif: 'b-sayilar', 'data-test': 'sinif-sayilari' }, h('tbody', null, satirlar.map(([ad, n]) => h('tr', { 'data-d': parseInt(ad, 10) || null }, h('td', null, ad), h('td', null, String(n))))));
  }
  // Kroki altı: salona sırayla giren üç gözetmen kendi satırını elle doldurur
  function gozetmenler() {
    return h('table', { sinif: 'p-gozetmen', 'data-test': 'gozetmenler' },
      h('thead', null, h('tr', null, ['Gözetmen öğretmen', 'Adı soyadı', 'Ders / saat', 'İmza'].map((x) => h('th', null, x)))),
      h('tbody', null, [1, 2, 3].map((n) => h('tr', null, h('td', null, n + '. gözetmen'), h('td'), h('td'), h('td')))));
  }
  // Ad üstte, soyadı altta: bütün koltuklar aynı hizada durur
  function adSatirlari(ad) {
    const i = ad.trim().lastIndexOf(' ');
    return i < 0 ? [ad] : [ad.slice(0, i), ad.slice(i + 1)];
  }
  function baskiKroki(salon, y, atamalar, sinavAdi) {
    const kisi = new Map(atamalar.map((a) => [a.hucre + ':' + a.koltuk, a]));
    const d = K.kroki(salon, M.koltuklar(salon, y.siraBasi || 0));
    return h('div', { sinif: 'p-kroki' },
      h('div', { sinif: 'p-tahta' }, 'Tahta'),
      d.siralar.map((s) => h('div', { sinif: 'p-sira', stil: konum(s.x, s.y, s.w, s.h) })),
      d.yerler.map((s) => {
        const a = kisi.get(s.hucre + ':' + s.koltuk);
        if (s.yerNo == null) return null;
        const k = s.kutu, alt = k.b + 1.9;
        return h('div', { sinif: 'p-koltuk' + (a ? ' dolu' : '') + (s.koltuk ? ' ara' : ''), stil: konum(s.x, s.y, s.w, s.h), 'data-d': a ? M.duzey(a.sube) : null },
          h('div', { sinif: 'p-ust' }, h('b', null, String(s.yerNo)), a ? h('span', null, a.sube) : null),
          a ? [
            h('div', { sinif: 'p-ic', stil: { bottom: mm(alt) } }, adSatirlari(a.ad).map((x) => h('div', { sinif: 'p-ad' }, x)), sinavAdi ? h('div', { sinif: 'p-sinav' }, sinavAdi(a)) : null),
            h('div', { sinif: 'p-alt', stil: { height: mm(alt), right: mm(k.b + 2) } }, h('span', null, a.no), h('i', null, 'yok')),
            h('div', { sinif: 'p-yok', stil: konum(k.x - s.x, k.y - s.y, k.b, k.b) })] : null);
      }),
      h('div', { sinif: 'p-onay-yazi', stil: { right: mm(K.EN - K.ONAY.x + 1.5), top: mm(K.ONAY.y), height: mm(K.ONAY.b) } }, 'Gelmeyenin "yok" kutusunu karala. Yoklama bitince burayı da işaretle:'),
      h('div', { sinif: 'p-yok', stil: konum(K.ONAY.x, K.ONAY.y, K.ONAY.b, K.ONAY.b) }),
      gozetmenler());
  }

  // ---------- optik form ----------
  // Şıkların tamamı tek resim: 600 sayfada aynısı kullanılır, tarayıcı yavaşlamaz
  function formResmi(form, yedek) {
    const d = K.optik(form), harf = 'ABCDE', RENK = '#b5564e', B = d.buyut;
    const yaz = (x, y, s, oz) => svg('text', Object.assign({ x, y, 'font-size': 2.5, 'text-anchor': 'middle', fill: '#c4857f', 'font-family': 'Arial, sans-serif' }, oz), s);
    let yol = ''; // bütün yuvarlaklar tek çizgi, bir sıranın harfleri tek yazı: yüzlerce sayfa hızlı basılsın
    const daire = (x, y, r) => { yol += 'M' + (x - r).toFixed(2) + ' ' + y.toFixed(2) + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0'; };
    const harfler = (xs, y, m, oz) => yaz(xs.map((x) => x.toFixed(2)).join(' '), y, m, oz);
    const s = svg('svg', { xmlns: 'http://www.w3.org/2000/svg', viewBox: '0 0 210 297', width: '210mm', height: '297mm' });
    d.basliklar.forEach((b) => s.append(
      svg('rect', { x: b.x + 0.5, y: b.y + 0.2, width: d.sutunEn - 2, height: d.adim * 1.05, fill: '#f0d9d6' }),
      yaz(b.x + 2, b.y + d.adim * 0.78, form.bolumler[b.bolum].ad, { 'text-anchor': 'start', fill: '#000', 'font-size': 3 * B, 'font-weight': 700 })));
    d.sorular.forEach((q) => {
      s.append(yaz(q.x + d.noX, q.y + B, String(q.no), { 'text-anchor': 'end', fill: '#000', 'font-size': 2.9 * B }));
      const xs = Array.from({ length: form.sik }, (_, i) => q.x + d.sikX(i));
      xs.forEach((x) => daire(x, q.y, d.r));
      s.append(harfler(xs, q.y + 0.9 * B, harf.slice(0, form.sik), { 'font-size': 2.5 * B }));
    });
    const kt = K.kitapcik(form), kx = [0, 1, 2, 3].map((n) => kt.x + n * kt.ara);
    s.append(yaz(kt.x - kt.r - 2, kt.y + 1.1 * B, 'Kitapçık türü', { 'text-anchor': 'end', fill: '#000', 'font-size': 3.2 * Math.min(B, 1.3) }));
    kx.forEach((x) => daire(x, kt.y, kt.r));
    s.append(harfler(kx, kt.y + 0.9 * B, K.KITAPCIK.harf, { 'font-size': 2.5 * B }));
    if (yedek) {
      const N = K.NO_IZGARA;
      s.append(yaz(N.x + (N.hane - 1) * N.dx / 2, N.y - 4.4, 'Öğrenci no (sola yaslı)', { fill: '#000', 'font-size': 2.9 }));
      const nx = Array.from({ length: N.hane }, (_, a) => N.x + a * N.dx);
      for (let i = 0; i < 10; i++) { nx.forEach((x) => daire(x, N.y + i * N.dy, N.r)); s.append(harfler(nx, N.y + i * N.dy + 0.8, String(i).repeat(N.hane), { 'font-size': 2.1 })); }
    }
    s.append(svg('path', { d: yol, fill: 'none', stroke: RENK, 'stroke-width': 0.22 }));
    return URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(s)], { type: 'image/svg+xml' }));
  }
  function baskiOptik(o, sinav, ozet, resim, a, salonAd) {
    const satir = (ad, d) => h('div', null, h('span', null, ad), h('b', null, d));
    return h('section', { sinif: 'sayfa okunur optik', 'data-test': 'sayfa-optik' }, isaretler(), qrOge(K.kodYaz('O', o.id, ozet, a ? a.no : '-')),
      h('img', { sinif: 'o-form', src: resim, alt: '' }),
      h('div', { sinif: 'o-bas' + (a ? '' : ' yedek') },
        h('div', { sinif: 'o-ad' }, a ? a.ad : 'Ad soyad: ……………………………'),
        h('div', { sinif: 'o-bilgi' }, a ? [satir('No', a.no), satir('Sınıf', a.sube), salonAd ? satir('Salon', salonAd + ' / ' + a.yerNo) : null] : satir('Sınıf', '………')),
        h('div', { sinif: 'o-sinav' }, [veri.okul, sinav.ad, gunTam(o.tarih)].filter(Boolean).join(' · '))),
      h('div', { sinif: 'b-yapan' }, YAPAN));
  }
  // Küçük formları bir A4'e dizer, arasına kesme çizgisi koyar. Sayfa hep dikeydir, gerekiyorsa formlar yan durur
  function cokluSayfa(n, formlar) {
    const k = K.KUCUK[n];
    return h('section', { sinif: 'sayfa coklu', 'data-test': 'sayfa-coklu' }, formlar.map((f, i) => {
      if (!f) return null;
      const [x, y] = k.hucre[i]; f.className = 'okunur optik o-kucuk o-' + n + 'li'; f.style.transform = 'translate(' + (x + (k.yan ? K.BOY * k.olcek : 0)) + 'mm,' + y + 'mm)' + (k.yan ? ' rotate(90deg)' : '') + ' scale(' + k.olcek + ')';
      return f;
    }), [...new Set(k.hucre.map((c) => c[1]))].filter((y) => y > 0).map((y) => h('i', { sinif: 'kes', stil: { left: 0, right: 0, top: y + 'mm', borderTopWidth: '.2mm' } })),
    [...new Set(k.hucre.map((c) => c[0]))].filter((x) => x > 0).concat(n === 3 ? [35 + K.BOY * k.olcek] : []).map((x) => h('i', { sinif: 'kes', stil: { top: 0, bottom: 0, left: x + 'mm', borderLeftWidth: '.2mm' } })));
  }
  // Sınavın optik formu yoksa türüne göre hazır düzen
  function formAl(s) {
    const m = /tyt|ayt|ydt|lgs/i.exec(s.ad);
    return s.form || (m ? kopya(K.FORMLAR[m[0].toUpperCase()]) : { sik: 5, bolumler: [{ ad: s.ad || 'Sorular', soru: 20 }] });
  }
  // sutunlar: [başlık, sınıf]; satirlar: hücre yazıları
  function baskiTablo(sutunlar, satirlar) {
    return h('div', { sinif: 'p-liste' }, h('table', null,
      h('thead', null, h('tr', null, sutunlar.map(([ad, sinif]) => h('th', { sinif }, ad)))),
      h('tbody', null, satirlar.map((r) => h('tr', null, r.map((x, i) => h('td', { sinif: sutunlar[i][1] }, x)))))));
  }

  // Sayfaları görünmez çizip ölçer, sığana kadar yazıyı küçültür (yazı tipi hangi bilgisayarda ne ise ona göre).
  const YAZI_BOYLARI = Array.from({ length: 41 }, (_, i) => 13 - i * 0.25); // 13 → 3 punto
  function sigdir(kap) {
    kap.classList.add('olc');
    for (const sayfa of kap.children) {
      const liste = sayfa.querySelector('.p-liste');
      if (liste) listeSigdir(sayfa, liste); else if (sayfa.querySelector('.p-kroki')) krokiSigdir(sayfa);
      // uzun okul/sınav adı başlık alanından taşmasın
      const b = sayfa.querySelector('.okunur > .b-baslik');
      for (let f = 1; b && f > 0.5 && b.scrollHeight > b.clientHeight; f -= 0.05) b.style.fontSize = 16 * f + 'pt';
    }
    kap.classList.remove('olc');
  }
  // Türkçe hece sınırlarına görünmez tire koyar: bölünürse "Abdurrah-man" olur
  function hecele(soz) {
    return soz.replace(/([aeıİioöuüâîû][^aeıİioöuüâîû]*)(?=[^aeıİioöuüâîû][aeıİioöuüâîû])/gi, '$1\u00AD');
  }
  function krokiSigdir(sayfa) {
    // Her koltuğun kaldırdığı en büyük boy; sayfanın boyu çoğunluğa göre, uzun adlı koltuk tek başına küçülür.
    const boy = new Map(), koltuklar = [...sayfa.querySelectorAll('.p-koltuk.dolu')];
    const dene = (boylar) => {
      for (const f of boylar) {
        const kalan = koltuklar.filter((k) => !boy.has(k));
        if (!kalan.length) return;
        sayfa.style.setProperty('--f', f + 'pt');
        const sigan = kalan.filter((k) => { const ic = k.children[1]; return ic.scrollHeight <= ic.clientHeight && [...ic.children, k.children[0], k.children[2]].every((x) => x.scrollWidth <= x.clientWidth); });
        for (const k of sigan) boy.set(k, f);
      }
    };
    dene(YAZI_BOYLARI.filter((f) => f >= 5.5));
    for (const k of koltuklar) {
      if (boy.has(k)) continue;
      k.classList.add('bol'); // okunmaz küçüklük yerine uzun söz alt satıra bölünsün
      for (const ad of k.querySelectorAll('.p-ad')) ad.textContent = ad.textContent.replace(/\S{8,}/g, hecele);
    }
    dene(YAZI_BOYLARI.filter((f) => f <= 6.5));
    const al = (k) => boy.get(k) || 3;
    const sayfaBoy = koltuklar.map(al).sort((a, b) => a - b)[Math.floor(koltuklar.length * 0.25)];
    sayfa.style.setProperty('--f', sayfaBoy + 'pt');
    for (const k of koltuklar) if (al(k) < sayfaBoy) k.style.setProperty('--f', al(k) + 'pt');
  }
  function listeSigdir(sayfa, liste) {
    const tablo = liste.firstChild;
    let satir = 0;
    const satirYaz = () => sayfa.style.setProperty('--satir', satir.toFixed(3) + 'mm');
    satirYaz();
    for (const f of YAZI_BOYLARI) {
      sayfa.style.setProperty('--f', f + 'pt');
      if (tablo.offsetHeight <= liste.clientHeight && tablo.offsetWidth <= liste.clientWidth) break;
    }
    // Kalan yeri satırlara paylaştır (en çok 9 mm); iki satıra inen hücre varsa sığana kadar kıs
    satir = Math.min(9, (liste.clientHeight - 2) / tablo.rows.length * 25.4 / 96);
    satirYaz();
    while (satir > 0 && tablo.offsetHeight > liste.clientHeight) { satir = Math.max(0, satir - 0.1); satirYaz(); }
  }

  // salonId: yalnız optikte, tek salonun formları
  // sayfada: yalnız optikte, bir A4'e kaç form
  function yazdirKur(o, tur, salonId, sayfada) {
    const y = o.yerlesim;
    const kap = $('#yazdir');
    const cokSinav = o.sinavlar.length > 1;
    const sinavAd = new Map(o.sinavlar.map((s) => [s.id, s.ad]));
    const sinavAdi = cokSinav ? (a) => sinavAd.get(a.sinavId) || '' : null;
    const istenen = (t) => tur === t || tur === 'hepsi';
    const sayfalar = [], salonAd = new Map(y.salonlar.map((s) => [s.id, s.ad]));

    if (istenen('kroki')) {
      for (const s of y.salonlar) {
        const liste = y.atamalar.filter((a) => a.salonId === s.id);
        if (liste.length) sayfalar.push(baskiSayfa(o, 'kroki', s.ad, baskiKroki(s, y, liste, sinavAdi), sinifSayilari(liste), K.kodYaz('Y', o.id, s.id, KT.baskiKaydet(o, s, y.siraBasi, liste))));
      }
    }
    if (tur === 'optik') {
      const formlar = new Map(), tek = new Map(), n = sayfada > 1 ? sayfada : 1;
      for (const s of o.sinavlar) {
        s.form = formAl(s);
        if (!K.optik(Object.assign({}, s.form, n > 1 ? { sayfada: n } : null))) { bildir(s.ad + ': sorular bir sayfaya sığmıyor.'); return; }
        const f = n > 1 ? Object.assign({}, s.form, { sayfada: n }) : s.form;
        formlar.set(s.id, [s, KT.formKaydet(o, s, n), formResmi(f, false)]);
        tek.set(s.id, n > 1 ? KT.formKaydet(o, s) : formlar.get(s.id)[1]);
      }
      const kisi = (a) => baskiOptik(o, ...formlar.get(a.sinavId), a, salonAd.get(a.salonId));
      for (const sl of y.salonlar) {
        const l = y.atamalar.filter((a) => a.salonId === sl.id && (!salonId || a.salonId === salonId));
        if (n === 1) { l.forEach((a) => sayfalar.push(kisi(a))); continue; }
        // Deste kesilip parçalar üst üste konunca sıra bozulmasın: aynı köşeden çıkanlar art arda gelir
        const yaprak = Math.ceil(l.length / n); for (let i = 0; i < yaprak; i++) sayfalar.push(cokluSayfa(n, Array.from({ length: n }, (_, k) => (l[k * yaprak + i] ? kisi(l[k * yaprak + i]) : null))));
      }
      // her sınav için üç yedek (hep tam sayfa: numara ızgarası küçük forma sığmaz): listede olmayan ya da formunu bozan öğrenciye
      for (const [s] of formlar.values()) { const r = formResmi(s.form, true); for (let i = 0; i < 3; i++) sayfalar.push(baskiOptik(o, s, tek.get(s.id), r, null)); }
    }
    if (istenen('sube')) {
      const subeler = new Map();
      const ekle = (a, salon, yer) => {
        if (!subeler.has(a.sube)) subeler.set(a.sube, []);
        subeler.get(a.sube).push([a.no, a.ad].concat(cokSinav ? [sinavAdi(a)] : [], [salon, yer]));
      };
      for (const a of y.atamalar) ekle(a, salonAd.get(a.salonId) || '', String(a.yerNo));
      for (const a of y.acikta) ekle(a, 'Yerleşemedi', '—');
      const sutunlar = [['No', 'orta'], ['Ad soyad', '']].concat(cokSinav ? [['Sınav', 'sinav']] : [], [['Salon', 'kalin'], ['Yer', 'yer']]);
      for (const sube of [...subeler.keys()].sort(trSirala)) {
        const liste = subeler.get(sube).sort((p, q) => (Number(p[0]) - Number(q[0])) || trSirala(p[0], q[0]));
        sayfalar.push(baskiSayfa(o, 'sube', sube, baskiTablo(sutunlar, liste)));
      }
    }
    if (!sayfalar.length) { bildir('Yazdırılacak yerleşim yok.'); return; }
    kap.replaceChildren(...sayfalar);
    sigdir(kap);
    degisti(); // basılan kâğıtların düzeni kayda geçti; tarayınca buna bakılır
    const resim = [...new Set([...kap.querySelectorAll('img')].map((x) => x.src))].map((u) => { const g = new Image(); g.src = u; return g.decode().catch(() => {}); });
    Promise.all(resim).then(() => setTimeout(yazdirPenceresi, 80));
  }
  window.addEventListener('afterprint', () => { $('#yazdir').replaceChildren(); });

  // =====================================================================
  // SALONLAR
  // =====================================================================
  function salonEkle() {
    const s = M.yeniSalon({ ad: 'Salon ' + (veri.salonlar.length + 1), satir: 6, sutun: 4, kisi: 2, sube: '' });
    veri.salonlar.push(s);
    degisti();
    git('salon/' + s.id);
  }
  function salonSil(s) {
    geriAlinabilir('Salon silindi.', () => {
      veri.salonlar = veri.salonlar.filter((x) => x !== s);
      veri.oturumlar.forEach((o) => { o.salonIds = o.salonIds.filter((i) => i !== s.id); });
    });
  }

  function salonlarEkrani() {
    const kok = h('section', { sinif: 'ekran' });
    kok.append(h('div', { sinif: 'ekran-ust' }, h('h1', null, 'Salonlar'),
      veri.salonlar.length ? h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'salon-ekle', onclick: salonEkle }, 'Salon ekle') : null));
    if (!veri.salonlar.length) {
      kok.append(h('div', { sinif: 'bos' }, h('p', null, 'Henüz salon yok. Sınıfın sıra düzenini çiz; sonra aynısından istediğin kadar çoğaltabilirsin.'),
        h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'salon-ekle', onclick: salonEkle }, 'Salon ekle')));
      return kok;
    }
    kok.append(h('div', { sinif: 'liste', 'data-test': 'salon-listesi' }, veri.salonlar.map((s) => h('div', { sinif: 'satir', 'data-test': 'salon' },
      h('button', { type: 'button', sinif: 'satir-ana', onclick: () => git('salon/' + s.id) },
        h('span', { sinif: 'satir-orta' }, h('strong', null, s.ad),
          h('span', { sinif: 'ikincil' }, s.satir + ' sıra × ' + s.sutun + ' sütun · ' + M.kapasite(s, 0) + ' yer' + (s.sube ? ' · ' + s.sube + ' sınıfı' : '')))),
      h('span', { sinif: 'satir-eylem' },
        h('button', { type: 'button', sinif: 'dugme kucuk', onclick: () => git('salon/' + s.id) }, 'Düzenle'),
        h('button', { type: 'button', sinif: 'dugme kucuk tehlike', 'data-test': 'salon-sil', onclick: () => salonSil(s) }, 'Sil'))))));
    return kok;
  }

  function enSikKisi(s) {
    const sayim = [0, 0, 0, 0];
    s.hucreler.forEach((v) => { sayim[v]++; });
    let k = 2, en = -1;
    for (let v = 1; v <= 3; v++) if (sayim[v] > en && sayim[v] > 0) { en = sayim[v]; k = v; }
    return k;
  }
  const duzenKoltuk = (b) => h('span', { sinif: 'koltuk duzen' + (b.kullanilir ? '' : ' yok') }, b.yerNo ? String(b.yerNo) : '');

  function salonEkrani(id) {
    const s = salonBul(id);
    if (!s) { git('salonlar'); return null; }
    const idx = veri.salonlar.indexOf(s);
    const kisi = enSikKisi(s);
    const sayiGirdi = (etiket, deger, en, ks, anahtar, uygula) => alan(etiket, h('input', {
      type: 'number', min: en, max: ks, value: String(deger), 'data-k': anahtar, 'data-test': anahtar,
      onchange: (e) => { const n = Math.max(en, Math.min(ks, Math.round(Number(e.target.value)) || en)); uygula(n); degisti(); yenidenCiz(); },
    }));
    const yenidenBoyut = (satir, sutun) => {
      const yeni = M.boyutlandir(s, satir, sutun, kisi);
      yeni.id = s.id;
      veri.salonlar[idx] = yeni;
    };
    const subeler = M.subeler(veri.ogrenciler).map((b) => b.ad);
    if (s.sube && !subeler.includes(s.sube)) subeler.push(s.sube);

    const kok = h('section', { sinif: 'ekran' });
    kok.append(geriBag('Salonlar', 'salonlar'), h('h1', null, 'Salon düzeni'));
    const duzen = h('div', { sinif: 'salon-duzen' });
    kok.append(duzen);
    duzen.append(h('div', { sinif: 'sd-form' },
      alan('Salonun adı', metinGirdi(s, 'ad', { 'data-k': 'salon-ad', 'data-test': 'salon-ad' })),
      h('div', { sinif: 'yan' },
        sayiGirdi('Kaç sıra var? (tahtadan arkaya)', s.satir, 1, 15, 'salon-satir', (n) => yenidenBoyut(n, s.sutun)),
        sayiGirdi('Kaç sütun var? (yan yana)', s.sutun, 1, 12, 'salon-sutun', (n) => yenidenBoyut(s.satir, n)),
        sayiGirdi('Sırada kaç kişi oturur?', kisi, 1, 3, 'salon-kisi', (n) => { s.hucreler = s.hucreler.map((v) => (v ? n : 0)); }))));

    // araçlar + kroki
    const araclar = [[0, 'Boşluk (koridor)'], [1, '1 kişilik'], [2, '2 kişilik'], [3, '3 kişilik']];
    duzen.append(h('div', { sinif: 'sd-kroki' },
      h('h2', null, 'Sıraları düzenle'),
      h('p', { sinif: 'ipucu' }, 'Araç seç, sonra sıraya tıkla. Basılı tutup sürükleyerek de boyayabilirsin.'),
      h('div', { sinif: 'secenekler', role: 'radiogroup', 'aria-label': 'Araç' }, araclar.map(([v, ad]) => h('button', {
        type: 'button', sinif: 'sec' + (ui.arac === v ? ' secili' : ''), 'aria-pressed': String(ui.arac === v), 'data-test': 'arac-' + v,
        onclick: () => { ui.arac = v; ciz(); },
      }, ad))),
      salonKrokisiDuzen(s),
      h('p', { sinif: 'ipucu', 'data-test': 'salon-yer' }, M.kapasite(s, 0) + ' yer')));

    duzen.append(h('div', { sinif: 'sd-ek' },
      h('h2', null, 'Masa, kapı, numaralar'),
      h('div', { sinif: 'yan' },
        alan('Öğretmen masası', h('select', { 'data-k': 'masa', 'data-test': 'salon-masa', value: s.masa, onchange: (e) => { s.masa = e.target.value; degisti(); ciz(); } },
          h('option', { value: 'sol' }, 'Solda'), h('option', { value: 'orta' }, 'Ortada'), h('option', { value: 'sag' }, 'Sağda'))),
        alan('Kapı', h('select', { 'data-k': 'kapi', 'data-test': 'salon-kapi', value: s.kapi, onchange: (e) => { s.kapi = e.target.value; degisti(); ciz(); } },
          h('option', { value: 'yok' }, 'Çizme'), h('option', { value: 'sol-on' }, 'Sol ön'), h('option', { value: 'sag-on' }, 'Sağ ön'), h('option', { value: 'sol-arka' }, 'Sol arka'), h('option', { value: 'sag-arka' }, 'Sağ arka')))),
      h('div', { sinif: 'yan' },
        alan('Yer numaraları', h('select', { 'data-k': 'yon', 'data-test': 'salon-yon', value: s.yon, onchange: (e) => { s.yon = e.target.value; degisti(); ciz(); } },
          h('option', { value: 'satir' }, 'Sıra sıra (yan yana)'), h('option', { value: 'sutun' }, 'Sütun sütun (önden arkaya)'))),
        alan('Numara nereden başlasın?', h('select', { 'data-k': 'baslangic', 'data-test': 'salon-baslangic', value: s.baslangic, onchange: (e) => { s.baslangic = e.target.value; degisti(); ciz(); } },
          h('option', { value: 'sol' }, 'Soldan'), h('option', { value: 'sag' }, 'Sağdan')))),
      alan('Bu salon hangi şubenin sınıfı?', h('select', { 'data-k': 'salon-sube', 'data-test': 'salon-sube', value: s.sube, onchange: (e) => { s.sube = e.target.value; degisti(); ciz(); } },
        h('option', { value: '' }, 'Hiçbiri'), subeler.map((b) => h('option', { value: b }, b))),
      'Yalnızca "Kendi sınıflarında" seçeneği için gerekir.')));

    kok.append(h('div', { sinif: 'alt-cubuk sade' },
      h('span', { sinif: 'alt-eylem' },
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'salon-cogalt', onclick: () => cogaltPenceresi(s) }, 'Çoğalt'),
        h('button', { type: 'button', sinif: 'dugme tehlike', 'data-test': 'salon-sil', onclick: () => { salonSil(s); git('salonlar'); } }, 'Sil'),
        h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'salon-tamam', onclick: () => git('salonlar') }, 'Tamam'))));
    return kok;
  }

  function salonKrokisiDuzen(s) {
    const secenek = { siraBasi: 0, duzen: true, koltukYap: duzenKoltuk, kay: 'duzen' };
    const kr = krokiCiz(s, secenek);
    const izg = kr.querySelector('.izgara');
    let boyuyor = false, degisen = false, son = { x: 0, y: 0 };
    const hedef = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY); return el && el.closest ? el.closest('[data-h]') : null; };
    const boya = (el) => {
      if (!el) return;
      const i = Number(el.dataset.h);
      if (s.hucreler[i] === ui.arac) return;
      s.hucreler[i] = ui.arac;
      degisen = true;
      const harita = new Map(M.koltuklar(s, 0).map((k) => [k.hucre + ':' + k.koltuk, k]));
      el.replaceWith(hucreOge(s, i, harita, secenek));
    };
    izg.addEventListener('pointerdown', (e) => {
      const el = e.target.closest('[data-h]');
      if (!el || (e.button !== undefined && e.button > 0)) return;
      e.preventDefault();
      boyuyor = true; degisen = false; son = { x: e.clientX, y: e.clientY };
      try { izg.setPointerCapture(e.pointerId); } catch (_) { /* gerekmez */ }
      boya(el);
    });
    izg.addEventListener('pointermove', (e) => {
      if (!boyuyor) return;
      // hızlı sürüklemede aradaki hücreler atlanmasın: son noktadan şimdiye 6 px adımla git
      const dx = e.clientX - son.x, dy = e.clientY - son.y;
      const adim = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 6));
      for (let i = 1; i <= adim; i++) boya(hedef({ clientX: son.x + dx * i / adim, clientY: son.y + dy * i / adim }));
      son = { x: e.clientX, y: e.clientY };
    });
    const bitir = () => { if (!boyuyor) return; boyuyor = false; if (degisen) { degisti(); ciz(); } };
    izg.addEventListener('pointerup', bitir);
    izg.addEventListener('pointercancel', bitir);
    izg.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const el = e.target.closest('[data-h]');
      if (!el) return;
      e.preventDefault();
      boya(el); degisti(); ciz();
    });
    return kr;
  }

  async function cogaltPenceresi(s) {
    const salonsuz = M.subeler(veri.ogrenciler).map((b) => b.ad).filter((ad) => !veri.salonlar.some((x) => x.sube === ad));
    const ta = h('textarea', { rows: 6, 'data-test': 'cogalt-adlar', placeholder: 'Her satıra bir salon adı yaz\nSalon 2\nSalon 3', 'aria-label': 'Salon adları' });
    const hata = h('p', { sinif: 'hata-yazi', hidden: true }, 'En az bir ad yaz.');
    const govde = h('div', null,
      h('p', null, 'Bu salonun aynısından kaç tane gerekiyorsa adlarını alt alta yaz.'),
      ta, hata,
      salonsuz.length ? h('button', { type: 'button', sinif: 'dugme', 'data-test': 'cogalt-subeler', onclick: () => { ta.value = salonsuz.join('\n'); hata.hidden = true; } }, 'Salonu olmayan şubeleri yaz (' + salonsuz.join(', ') + ')') : null);
    const ok = await pencere({ baslik: 'Salonu çoğalt', govde, tamam: 'Çoğalt', kontrol: () => { if (!ta.value.trim()) { hata.hidden = false; return false; } return true; } });
    if (!ok) return;
    const adlar = ta.value.split('\n').map((x) => x.trim()).filter(Boolean);
    const yeni = M.salonCogalt(s, adlar);
    veri.salonlar.splice(veri.salonlar.indexOf(s) + 1, 0, ...yeni);
    degisti();
    git('salonlar');
    bildir(yeni.length + ' salon eklendi.');
  }

  // =====================================================================
  // ÖĞRENCİLER
  // =====================================================================
  function sabitYazi(og) {
    const sb = og.sabit;
    if (!sb) return '';
    if (sb.tip === 'on') return 'Ön sırada';
    const sl = salonBul(sb.salonId);
    if (sb.tip === 'salon') return (sl ? sl.ad : 'Silinmiş salon') + ' salonunda';
    return (sl ? sl.ad : 'Silinmiş salon') + ', sabit yer';
  }

  function ogrencilerEkrani() {
    const ld = veri.listeDosya;
    const kok = h('section', { sinif: 'ekran' });
    kok.append(h('div', { sinif: 'ekran-ust' }, h('h1', null, 'Öğrenciler'),
      h('div', { sinif: 'eylemler' },
        h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'excel-oku', onclick: () => listeKontrol('elle') }, ld ? 'Excel\'i yeniden oku' : 'Excel\'i oku'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'excel-sec', onclick: () => listeSecPenceresi() }, 'Excel seç'))));

    const mesaj = ui.liste.mesaj;
    if (ld) kok.append(h('p', { 'data-test': 'liste-bilgi' }, h('strong', null, ld.ad), ' · ' + veri.ogrenciler.length + ' öğrenci · son okuma ' + zamanYaz(ld.okuma)));
    else if (!veri.ogrenciler.length) kok.append(h('p', { 'data-test': 'liste-bos' }, klasorlu() ? 'e-Okul\'dan indirdiğin sınıf listelerini (Excel) olduğu gibi Dosyalar içindeki Gelen klasörüne koy, buraya dön. İstersen ogrenci-listesi.xlsx dosyasını elle doldur.' : 'e-Okul\'dan indirdiğin sınıf listelerini (Excel) olduğu gibi buraya sürükle ya da Excel\'i oku düğmesiyle seç. Birden çok dosyayı birlikte seçebilirsin.'),
      h('p', null, h('button', { type: 'button', sinif: 'bag', 'data-test': 'bos-liste', onclick: () => indir('ogrenci-listesi.xlsx', new Blob([X.olustur([{ ad: 'Liste', genislikler: [14, 36, 10], satirlar: [['Okul No', 'Ad Soyad', 'Şube']], baslikSatiri: 0 }])])) }, 'Elle doldurmak için boş liste indir')));
    if (mesaj) kok.append(h('p', { sinif: 'hata-yazi', 'data-test': 'liste-mesaj' }, mesaj));
    kok.append(h('p', { sinif: 'ipucu' }, 'Öğrenci eklemek, silmek, şube değiştirmek için Excel\'i düzenleyip kaydet. ' + (klasorlu() ? 'Panel kendiliğinden görür.' : 'Sonra Excel\'i yeniden oku düğmesine bas.')));
    if (ui.liste.hatalar.length) {
      kok.append(h('div', { sinif: 'hata-blok', 'data-test': 'liste-hatalar' },
        h('strong', { sinif: 'uyari-yazi' }, ui.liste.hatalar.length + ' satır okunamadı'),
        h('ul', { sinif: 'kontrol' }, ui.liste.hatalar.slice(0, 60).map((x) => h('li', { sinif: 'uyari' },
          (x.satir ? 'Satır ' + x.satir : 'Çakışma') + (x.sayfa ? ' (' + x.sayfa + ')' : '') + ': ' + x.neden + (x.metin ? ' — ' + String(x.metin).slice(0, 60) : ''))))));
    }
    if (!veri.ogrenciler.length) return kok;

    const subeler = M.subeler(veri.ogrenciler);
    const ara = trKucuk(ui.ogrAra.trim());
    let liste = veri.ogrenciler.filter((x) => (!ui.ogrSube || x.sube === ui.ogrSube) && (!ara || trKucuk(x.ad).includes(ara) || x.no.includes(ara)));
    liste = liste.slice().sort((a, b) => trSirala(a.sube, b.sube) || (Number(a.no) - Number(b.no)) || trSirala(a.no, b.no));
    const goster = liste.slice(0, ui.ogrSayfa * 100);
    kok.append(h('div', { sinif: 'ara-sat' },
      h('input', { type: 'text', placeholder: 'Ad ya da numara ara', value: ui.ogrAra, 'data-k': 'ogr-ara', 'data-test': 'ogr-ara', 'aria-label': 'Öğrenci ara', autocomplete: 'off', oninput: (e) => { ui.ogrAra = e.target.value; ui.ogrSayfa = 1; ciz(); } }),
      h('select', { 'aria-label': 'Şube', 'data-k': 'ogr-sube', 'data-test': 'ogr-sube', value: ui.ogrSube, onchange: (e) => { ui.ogrSube = e.target.value; ui.ogrSayfa = 1; ciz(); } },
        h('option', { value: '' }, 'Tüm şubeler (' + veri.ogrenciler.length + ')'), subeler.map((b) => h('option', { value: b.ad }, b.ad + ' (' + b.sayi + ')')))));
    if (!liste.length) { kok.append(h('p', { sinif: 'ipucu' }, 'Bu aramayla öğrenci yok.')); return kok; }
    kok.append(h('div', { sinif: 'tablo-kay', 'data-kay': 'ogrenciler' }, h('table', { sinif: 'tablo ekran-tablo', 'data-test': 'ogrenci-tablosu' },
      h('thead', null, h('tr', null, h('th', null, 'No'), h('th', null, 'Ad soyad'), h('th', null, 'Şube'), h('th', null, 'Sabit yer'), h('th', null, ''))),
      h('tbody', null, goster.map((og) => h('tr', { 'data-test': 'ogrenci', 'data-no': og.no },
        h('td', null, og.no), h('td', { 'data-test': 'ogrenci-ad' }, og.ad), h('td', null, og.sube), h('td', { sinif: 'ikincil' }, sabitYazi(og)),
        h('td', { sinif: 'islem' },
          h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': 'sabitle', onclick: () => sabitlePenceresi(og) }, og.sabit ? 'Sabit yer ✓' : 'Yerini sabitle'))))))));
    if (liste.length > goster.length) kok.append(h('button', { type: 'button', sinif: 'dugme', onclick: () => { ui.ogrSayfa++; ciz(); } }, 'Devamını göster (' + (liste.length - goster.length) + ' kişi daha)'));
    return kok;
  }

  // ---------- Excel listesi ----------
  const EXCEL_KILIT = 'Excel\'i kaydedip kapat, sonra buraya dön.';

  // Klasördeki aday Excel dosyaları (panelin indirdikleri ve ~$ kilit dosyaları hariç); izin yoksa null
  async function klasordekiExcel() {
    const kl = await D.excelKlasorleri();
    if (!kl) return null;
    const cikti = new Set();
    for (const t of kl) for await (const [ad, hnd] of t.entries()) {
      if (hnd.kind !== 'file' || /^~\$/.test(ad) || !/\.(xlsx|xls)$/i.test(ad) || /^(sinav-yerlesim|yoklama)-.*\.xlsx$/i.test(ad)) continue;
      cikti.add(ad);
    }
    return [...cikti].sort(trSirala);
  }
  async function excelBul(ad) {
    for (const t of await D.excelKlasorleri()) { const fh = await t.getFileHandle(ad).catch(() => null); if (fh) return fh; }
    return null;
  }
  function listeMesaji(m, bildirim) {
    ui.liste.mesaj = m;
    if (bildirim) bildir(m);
    if (yol().ekran === 'ogrenciler') ciz();
  }

  // Klasördeki Excel'lerin hepsi birlikte okunur (e-Okul'dan sınıf sınıf inse de olur); veri.listeHaric okunmaz.
  // neden: 'acilis' | 'odak' | 'elle'
  async function listeKontrol(neden) {
    if (ui.liste.okuyor || !veri) return;
    if (!await D.klasor()) { if (neden === 'elle') ui.excelInput.click(); return; }
    ui.liste.okuyor = true;
    try {
      const haric = veri.listeHaric || [], ld = veri.listeDosya;
      const adlar = async () => (await klasordekiExcel()).filter((x) => !haric.includes(x));
      let secilen = await adlar();
      // Excel kaydederken dosya bir an kaybolur: eksik görünüyorsa az sonra bir daha bak
      if (neden === 'odak' && ld && (ld.dosyalar || []).some((x) => !secilen.includes(x) && !haric.includes(x))) {
        await new Promise((r) => setTimeout(r, 1500));
        secilen = await adlar();
      }
      if (!secilen.length) {
        if (neden === 'elle' || (neden === 'acilis' && !veri.ogrenciler.length)) listeMesaji('Gelen klasöründe liste yok. e-Okul\'dan indirdiğin sınıf listesini ya da doldurduğun ogrenci-listesi.xlsx dosyasını Dosyalar içindeki Gelen klasörüne koy.', neden === 'elle');
        return;
      }
      const dosyalar = [];
      for (const ad of secilen) dosyalar.push(await (await excelBul(ad)).getFile().catch(() => null));
      if (dosyalar.includes(null)) { listeMesaji(EXCEL_KILIT, neden === 'elle'); return; }
      if (neden !== 'elle' && ld && ld.imza === listeImzasi(dosyalar) && ui.liste.bilinen) return;
      await listeOku(dosyalar, neden);
    } catch (e) {
      console.error(e);
      listeMesaji('Excel okunamadı. Dosyayı kaydedip tekrar dene.', neden === 'elle');
    } finally { ui.liste.okuyor = false; }
  }
  const listeImzasi = (dosyalar) => dosyalar.map((f) => f.name + '|' + f.lastModified + '|' + f.size).sort().join('\n');

  // Elle seçilen dosyalar (klasör dışı ya da izinsiz mod)
  async function listeDosyadan(dosyalar) {
    if (ui.liste.okuyor) return;
    ui.liste.okuyor = true;
    try { await listeOku(dosyalar, 'elle'); } finally { ui.liste.okuyor = false; }
  }

  // Biri bile okunamazsa hiçbiri uygulanmaz: yoksa o dosyadaki öğrenciler silinmiş sanılır
  async function listeOku(dosyalar, neden) {
    const okunan = [];
    for (const f of dosyalar) {
      let bayt;
      try { bayt = await f.arrayBuffer(); } catch (e) { listeMesaji(EXCEL_KILIT, neden === 'elle'); return; }
      try { okunan.push({ ad: f.name, degisim: f.lastModified, sayfalar: EO.oku(new Uint8Array(bayt)) }); } catch (e) {
        listeMesaji((dosyalar.length > 1 ? f.name + ': ' : '') + ((e && e.message) || 'Excel dosyası okunamadı.'), neden === 'elle'); return;
      }
    }
    ui.liste.bilinen = true;
    const r = M.excelBirlestir(okunan);
    await listeUygula({
      ad: (r.okunan.length ? r.okunan : okunan).map((x) => x.ad).join(' + '), dosyalar: dosyalar.map((f) => f.name),
      imza: listeImzasi(dosyalar), boyut: dosyalar.reduce((t, f) => t + f.size, 0),
    }, r, neden);
  }

  // r: M.excelBirlestir sonucu
  async function listeUygula(kaynak, r, neden) {
    ui.liste.hatalar = r.hatalar || [];
    ui.liste.mesaj = '';
    const bilgi = Object.assign({}, kaynak, { okuma: new Date().toISOString() });
    if (!r.ogrenciler.length) {
      veri.listeDosya = bilgi;
      ui.liste.mesaj = 'Excel\'de öğrenci bulunamadı. Liste olduğu gibi kaldı. Okul No, Ad Soyad, Şube sütunlarını doldurup kaydet.';
      degisti(); ciz();
      if (neden === 'elle') bildir(ui.liste.mesaj);
      return;
    }
    const ilk = veri.ogrenciler.length === 0;
    if (!veri.okul && r.okul) veri.okul = r.okul;
    let b = M.listeBirlestir(veri.ogrenciler, r.ogrenciler, true);
    if (b.silinen.length) {
      const adlar = b.silinen.slice(0, 8).map((x) => x.ad + ' (' + x.sube + ')');
      const sil = await pencere({
        baslik: b.silinen.length + ' öğrenci Excel\'de yok. Listeden silinsin mi?',
        govde: h('div', { 'data-test': 'silme-govde' }, h('ul', null, adlar.map((a) => h('li', null, a))), b.silinen.length > 8 ? h('p', { sinif: 'ikincil' }, '… ve ' + (b.silinen.length - 8) + ' kişi daha') : null),
        tamam: 'Sil', iptal: 'Listede kalsınlar', tehlike: true, test: 'silme-onay',
      });
      if (!sil) b = M.listeBirlestir(veri.ogrenciler, r.ogrenciler, false);
    }
    const degisenYok = !b.eklenen.length && !b.guncellenen.length && !b.silinen.length;
    const ld0 = veri.listeDosya;
    if (degisenYok && !ilk && neden !== 'elle' && ld0 && ld0.imza === bilgi.imza) { ciz(); return; } // değişen yok: kayda dokunma
    veri.ogrenciler = b.sonuc;
    veri.listeDosya = bilgi;
    degisti();
    const parca = [];
    if (b.eklenen.length) parca.push(b.eklenen.length + ' yeni');
    if (b.guncellenen.length) parca.push(b.guncellenen.length + ' değişen');
    if (b.silinen.length) parca.push(b.silinen.length + ' silinen');
    if (ilk) bildir('Liste okundu: ' + veri.ogrenciler.length + ' öğrenci.');
    else if (!degisenYok) bildir('Liste güncellendi: ' + parca.join(', '));
    else if (neden === 'elle') bildir('Liste güncel: ' + veri.ogrenciler.length + ' öğrenci.');
    ciz();
  }

  async function listeSecPenceresi() {
    const adaylar = await klasordekiExcel();
    if (!adaylar) { ui.excelInput.click(); return; }
    if (!adaylar.length) {
      const dis = await pencere({ baslik: 'Klasörde Excel dosyası yok', govde: h('p', null, 'Excel dosyasını Dosyalar içindeki Gelen klasörüne koy ya da başka yerden seç.'), tamam: 'Başka yerden seç', test: 'excel-yok' });
      if (dis) ui.excelInput.click();
      return;
    }
    const haric = new Set(veri.listeHaric || []);
    const govde = h('div', null, h('p', { sinif: 'ikincil' }, 'İşaretli olanların hepsi birlikte okunur.'), h('div', { sinif: 'kurallar' }, adaylar.map((ad) => h('label', { sinif: 'kural' },
      h('input', { type: 'checkbox', checked: !haric.has(ad), 'data-test': 'excel-secenek', onchange: (e) => { if (e.target.checked) haric.delete(ad); else haric.add(ad); } }),
      h('span', { sinif: 'kural-metin' }, h('strong', null, ad))))));
    const ok = await pencere({ baslik: 'Hangi Excel\'ler okunsun?', govde, tamam: 'Tamam', test: 'excel-sec-pencere' });
    if (!ok) return;
    veri.listeHaric = adaylar.filter((ad) => haric.has(ad));
    degisti();
    listeKontrol('elle');
  }

  async function sabitlePenceresi(og) {
    const durum = og.sabit ? { tip: og.sabit.tip, salonId: og.sabit.salonId || (veri.salonlar[0] && veri.salonlar[0].id), hucre: og.sabit.hucre, koltuk: og.sabit.koltuk } : { tip: 'yok', salonId: veri.salonlar[0] && veri.salonlar[0].id };
    const govde = h('div');
    const ciz2 = () => {
      const secenekler = [['yok', 'Sabit değil, sınav yerleştirmeyle otursun'], ['on', 'Ön sıralarda otursun'], ['salon', 'Şu salonda otursun'], ['yer', 'Tam şu yerde otursun']];
      const ic = [h('div', { sinif: 'kurallar' }, secenekler.map(([k, ad]) => h('label', { sinif: 'kural' + (durum.tip === k ? ' secili' : '') },
        h('input', { type: 'radio', name: 'sabit-tip', value: k, checked: durum.tip === k, 'data-test': 'sabit-' + k, onchange: () => { durum.tip = k; ciz2(); } }),
        h('span', { sinif: 'kural-metin' }, h('strong', null, ad)))))];
      if ((durum.tip === 'salon' || durum.tip === 'yer')) {
        if (!veri.salonlar.length) ic.push(h('p', { sinif: 'hata-yazi' }, 'Önce Salonlar sayfasından salon ekle.'));
        else {
          ic.push(h('select', { 'aria-label': 'Salon', 'data-test': 'sabit-salon', value: durum.salonId, onchange: (e) => { durum.salonId = e.target.value; durum.hucre = undefined; ciz2(); } },
            veri.salonlar.map((s) => h('option', { value: s.id }, s.ad))));
        }
      }
      if (durum.tip === 'yer' && salonBul(durum.salonId)) {
        const sl = salonBul(durum.salonId);
        ic.push(h('p', { sinif: 'ipucu' }, 'Koltuğa tıkla.'));
        ic.push(krokiCiz(sl, {
          siraBasi: 0, kay: 'sabit',
          koltukYap: (b) => {
            if (!b.kullanilir) return h('span', { sinif: 'koltuk yok' });
            const sec = durum.hucre === b.idx && durum.koltuk === b.k;
            return h('button', { type: 'button', sinif: 'koltuk duzen' + (sec ? ' secili' : ''), 'data-test': 'sabit-koltuk', 'aria-label': 'Yer ' + b.yerNo, onclick: () => { durum.hucre = b.idx; durum.koltuk = b.k; ciz2(); } }, String(b.yerNo));
          },
        }));
      }
      govde.replaceChildren(...ic);
    };
    ciz2();
    const hata = h('p', { sinif: 'hata-yazi', hidden: true }, 'Önce bir koltuk seç.');
    const kapsayici = h('div', null, govde, hata);
    const ok = await pencere({
      baslik: og.ad + ' için yer', govde: kapsayici, tamam: 'Kaydet',
      kontrol: () => {
        if (durum.tip === 'yer' && durum.hucre === undefined) { hata.hidden = false; return false; }
        if ((durum.tip === 'salon' || durum.tip === 'yer') && !salonBul(durum.salonId)) { hata.textContent = 'Salon seç.'; hata.hidden = false; return false; }
        return true;
      },
    });
    if (!ok) return;
    if (durum.tip === 'yok') og.sabit = null;
    else if (durum.tip === 'on') og.sabit = { tip: 'on' };
    else if (durum.tip === 'salon') og.sabit = { tip: 'salon', salonId: durum.salonId };
    else og.sabit = { tip: 'yer', salonId: durum.salonId, hucre: durum.hucre, koltuk: durum.koltuk };
    degisti(); ciz();
  }

  // =====================================================================
  // AYARLAR
  // =====================================================================
  // Yalnız bu cihazın görünüşü: sınav kaydına ve eşitlemeye girmez (index.html'deki Tema)
  function temaBolumu() {
    const T = globalThis.Tema;
    return h('div', { sinif: 'blok' }, h('h2', null, 'Görünüm'),
      h('div', { sinif: 'secenekler', role: 'group', 'aria-label': 'Görünüm' }, [['cihaz', 'Cihazla aynı'], ['acik', 'Açık'], ['koyu', 'Koyu']].map(([k, ad]) => h('button', {
        type: 'button', sinif: 'sec' + (T.secim() === k ? ' secili' : ''), 'aria-pressed': String(T.secim() === k), 'data-test': 'tema-' + k, 'data-k': 'tema-' + k, onclick: () => { T.sec(k); ciz(); },
      }, ad))),
      h('p', { sinif: 'ipucu' }, 'Yalnız bu cihazda geçerlidir. Kâğıtlar hep beyaz basılır.'));
  }
  function ayarlarEkrani() {
    const kok = h('section', { sinif: 'ekran dar' });
    kok.append(h('h1', null, 'Ayarlar'));
    kok.append(h('div', { sinif: 'blok' }, alan('Okulun adı (çıktıların başında yazar)', metinGirdi(veri, 'okul', { 'data-k': 'okul', 'data-test': 'okul-ad', placeholder: 'Örnek: Atatürk Anadolu Lisesi' }))));
    kok.append(temaBolumu());
    kok.append(kayitBolumu() || '');

    // türler
    const turSatir = (t) => h('div', { sinif: 'ayar-satir', 'data-test': 'tur-satir' },
      alan('Sınav', metinGirdi(t, 'ad', { 'data-k': 'tur-ad-' + t.id })),
      alan('Saat', h('input', { type: 'time', value: t.saat, 'data-k': 'tur-saat-' + t.id, oninput: (e) => { if (saatGecerli(e.target.value)) { t.saat = e.target.value; degisti(); } } })),
      alan('Süre (dk)', h('input', { type: 'number', min: 5, max: 600, value: String(t.sure), 'data-k': 'tur-sure-' + t.id, oninput: (e) => { const n = Number(e.target.value); if (n >= 5 && n <= 600) { t.sure = n; degisti(); } } })),
      alan('Saat nereden gelsin?', h('select', { 'data-k': 'tur-kaynak-' + t.id, value: t.kaynak, onchange: (e) => { t.kaynak = e.target.value; degisti(); ciz(); } },
        h('option', { value: 'saat' }, 'Her zaman bu saatte'), h('option', { value: 'ders' }, 'Ders saatlerinden seçilir'))),
      h('button', { type: 'button', sinif: 'dugme kucuk tehlike', onclick: () => geriAlinabilir('Sınav türü silindi.', () => { veri.turler = veri.turler.filter((x) => x !== t); }) }, 'Sil'));
    kok.append(h('div', { sinif: 'blok' }, h('h2', null, 'Sınav türleri'),
      veri.turler.map(turSatir),
      h('button', { type: 'button', sinif: 'dugme', 'data-test': 'tur-ekle', onclick: () => { veri.turler.push({ id: M.kimlik(), ad: 'Yeni sınav', saat: '09:00', sure: 60, kaynak: 'saat' }); degisti(); ciz(); } }, 'Sınav türü ekle')));

    // dersler
    const dersSatir = (d) => h('div', { sinif: 'ayar-satir kisa', 'data-test': 'ders-satir' },
      alan('Ders', h('input', { type: 'number', min: 1, max: 20, value: String(d.no), 'data-k': 'ders-no-' + d.no, oninput: (e) => { const n = Number(e.target.value); if (n >= 1) { d.no = n; degisti(); } } })),
      alan('Başlangıç', h('input', { type: 'time', value: d.saat, 'data-k': 'ders-saat-' + d.no, oninput: (e) => { if (saatGecerli(e.target.value)) { d.saat = e.target.value; degisti(); } } })),
      alan('Süre (dk)', h('input', { type: 'number', min: 5, max: 240, value: String(d.sure), 'data-k': 'ders-sure-' + d.no, oninput: (e) => { const n = Number(e.target.value); if (n >= 5) { d.sure = n; degisti(); } } })),
      h('button', { type: 'button', sinif: 'dugme kucuk tehlike', 'aria-label': d.no + '. ders sil', onclick: () => geriAlinabilir('Ders silindi.', () => { veri.dersler = veri.dersler.filter((x) => x !== d); }) }, 'Sil'));
    kok.append(h('details', { sinif: 'katla blok', open: ui.acik.has('dersler'), ontoggle: (e) => acikTut('dersler', e.target.open) },
      h('summary', null, 'Ders saatleri (' + veri.dersler.length + ' ders)'),
      h('div', { sinif: 'katla-ic' }, veri.dersler.map(dersSatir),
        h('button', { type: 'button', sinif: 'dugme', onclick: () => { const son = veri.dersler[veri.dersler.length - 1]; veri.dersler.push({ no: son ? son.no + 1 : 1, saat: '08:30', sure: 40 }); degisti(); ciz(); } }, 'Ders ekle'))));

    // eşitleme
    const ag = globalThis.Ag.durum();
    kok.append(h('div', { sinif: 'blok' }, h('h2', null, 'Cihazlar'),
      h('p', { sinif: 'ipucu' }, 'Telefon ve bilgisayarlar aynı Wi-Fi\'da birbirine bağlanır: kayıtlar kendiliğinden eşitlenir, kâğıtları birlikte okurlar.'),
      h('div', { sinif: 'eylemler' }, h('a', { sinif: 'dugme' + (ag.acik ? '' : ' ana-dugme'), href: '#/cihazlar', 'data-test': 'cihazlar-ac' }, ag.acik ? 'Cihazları gör' : 'Cihaz bağla'), ag.acik ? h('span', { sinif: 'ikincil' }, ag.metin) : null)));

    kok.append(globalThis.Paylas.bolum() || '');
    kok.append(globalThis.Katki.bolum());
    kok.append(globalThis.Bildirim.bolum());
    // yedek
    const dosya = h('input', { type: 'file', accept: '.json,.txt,application/json,text/plain', hidden: true, 'data-test': 'yedek-dosya', onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) yedekYukle(f); } });
    kok.append(h('div', { sinif: 'blok' }, h('h2', null, 'Yedek'),
      h('p', { sinif: 'ipucu' }, 'Bilgisayar değiştirmeden, tarayıcı verilerini silmeden önce ve sınav haftalarında bir yedek indir.'),
      h('div', { sinif: 'eylemler' },
        h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'yedek-indir', onclick: yedekIndir }, 'Yedek indir'),
        h('button', { type: 'button', sinif: 'dugme', 'data-test': 'yedek-yukle', onclick: () => dosya.click() }, 'Yedek yükle'), dosya)));

    kok.append(h('div', { sinif: 'blok tehlike-blok' }, h('h2', null, 'Her şeyi sil'),
      h('p', { sinif: 'ipucu' }, 'Salonlar, öğrenciler ve sınavlar silinir. Önce yedek indirmeni öneririz.'),
      h('button', { type: 'button', sinif: 'dugme tehlike', 'data-test': 'hepsini-sil', onclick: hepsiniSil }, 'Her şeyi sil')));
    kok.append(h('p', { sinif: 'ikincil' }, 'NSR Panel ' + globalThis.Guncelle.surum + ' ', h('button', { type: 'button', sinif: 'bag', 'data-test': 'guncelle-bak', onclick: async () => {
      const s = await globalThis.Guncelle.kontrol(true);
      if (s === false) bildir('Bakılamadı. İnternet bağlantısını kontrol et.'); else if (s) { guncelleGoster(s); window.scrollTo(0, 0); } else bildir('En yeni sürüm sende: ' + globalThis.Guncelle.surum);
    } }, 'Güncelleme var mı bak')));
    return kok;
  }

  async function hepsiniSil() {
    const ok = await soru('Her şey silinsin mi?', (globalThis.Ag.durum().acik ? 'Eşitlenen öbür cihazlardan da silinir. ' : '') + 'Bütün salonlar, öğrenciler ve sınavlar silinecek. Bu işlem geri alınamaz. Yedeğin varsa sonra geri yükleyebilirsin.', 'Her şeyi sil', true);
    if (!ok) return;
    veri = M.bosVeri(); globalThis.Resim.hepsiniSil();
    ui.gerial = {}; ui.salonSec = {}; ui.secili = null; ui.secAcik = null; ui.ogrAra = ''; ui.ogrSube = '';
    degisti();
    git('sinavlar');
    bildir('Her şey silindi.');
  }

  function hataPenceresi(baslik, metin) {
    return pencere({ baslik, govde: h('p', null, metin), tamam: 'Tamam', iptal: null, test: 'hata-pencere' });
  }

  async function yedekYukle(dosya) {
    let nesne;
    try { const m = await dosya.text(); nesne = /^\s*globalThis\.SINAV_KAYIT/.test(m) ? (D.kayitCoz(m) || {}).veri : JSON.parse(m); }
    catch (e) { hataPenceresi('Bu dosya okunamadı', 'Burada indirdiğin yedek dosyasını (.json) seç.'); return; }
    const r = M.veriDogrula(nesne);
    if (!r.tamam) { hataPenceresi('Bu bir yedek dosyası değil', (r.neden ? r.neden + ' ' : '') + 'Burada indirdiğin yedek dosyasını (.json) seç.'); return; }
    const v = r.veri;
    const ok = await pencere({
      baslik: 'Yedek yüklensin mi?',
      govde: h('div', null,
        h('p', null, 'Yedekte şunlar var:'),
        h('ul', { 'data-test': 'yedek-ozet' },
          v.okul ? h('li', null, 'Okul: ' + v.okul) : null,
          h('li', null, v.ogrenciler.length + ' öğrenci'), h('li', null, v.salonlar.length + ' salon'), h('li', null, v.oturumlar.length + ' sınav')),
        h('p', { sinif: 'uyari-yazi' }, 'Şu an ekrandaki bilgilerin yerine geçecek.' + (globalThis.Ag.durum().acik ? ' Eşitlenen öbür cihazlarda da.' : ''))),
      tamam: 'Yedeği yükle', tehlike: true,
    });
    if (!ok) return;
    const anlik = JSON.stringify(veri);
    veri = v;
    ui.gerial = {}; ui.salonSec = {}; ui.secili = null; ui.secAcik = null;
    const geri = geriAlici(anlik);
    degisti();
    git('sinavlar');
    bildir('Yedek yüklendi.', { ad: 'Geri al', fn: geri });
  }

  // =====================================================================
  // BAŞLAT
  // =====================================================================
  async function odakKontrol() { await listeKontrol('odak'); globalThis.Tara.gelenKontrol(); }
  // Sürüklenen ya da başka uygulamadan gelen dosya: türüne göre doğru yere
  async function disDosya(dosyalar) {
    const tur = (d) => (/\.json$/i.test(d.name) ? 'yedek' : /\.(xlsx?|csv)$/i.test(d.name) ? 'liste' : /\.(pdf|jpe?g|png)$/i.test(d.name) || /^image\/|pdf$/.test(d.type) ? 'tarama' : '');
    const al = (t) => dosyalar.filter((d) => tur(d) === t);
    for (const d of al('yedek')) {
      let j = null; try { j = JSON.parse(await d.text()); } catch (e) { /* aşağıda yedek olarak söylenir */ }
      if (j && j.nsrForm && j.sablon && Array.isArray(j.sablon.alanlar) && typeof j.sablon.ref === 'string') { veri.sablonlar = (veri.sablonlar || []).filter((x) => x.id !== j.sablon.id).concat(j.sablon); degisti(); git('tara'); bildir(j.sablon.ad + ' formu eklendi.'); } else { git('ayarlar'); await yedekYukle(d); }
    }
    if (al('liste').length) { git('ogrenciler'); await listeDosyadan(al('liste')); }
    if (al('tarama').length) { git('tara'); await globalThis.Tara.dosyaVer(al('tarama')); }
    if (dosyalar.some((d) => !tur(d))) bildir('Bu dosya türü tanınmadı: ' + dosyalar.find((d) => !tur(d)).name);
  }
  function guncelleGoster(s) {
    if (!s) return;
    const e = $('#guncelle');
    e.hidden = false;
    e.replaceChildren(h('span', null, 'Yeni sürüm hazır: ' + s.surum + (s.not ? ' · ' + s.not : '')),
      h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': 'guncelle', onclick: async (o) => {
        if (globalThis.NSRMobil) { location.href = s.sayfa; return; }
        o.target.disabled = true; o.target.textContent = 'Güncelleniyor…';
        await D.hemenYaz();
        if (D.klasorAd() && kayit.izin !== 'granted') await sonucIsle(await D.izinIste());
        try { await globalThis.Guncelle.uygula(s); location.reload(); } catch (x) {
          if (x.html) { indir('NSR Panel.html', new Blob([x.html], { type: 'text/html' })); e.replaceChildren(h('span', null, 'Yeni panel indirildi. İndirilenler\'deki NSR Panel.html dosyasını eskisinin yerine koy, sayfayı yenile.')); return; }
          console.error(x); o.target.disabled = false; o.target.textContent = 'Yeniden dene'; bildir(x.message); }
      } }, 'Güncelle'),
      h('button', { type: 'button', sinif: 'bag', onclick: () => { e.hidden = true; } }, 'Sonra'));
  }
  async function basla() {
    if (!M || !D || !X || !EO) { document.body.textContent = 'Sayfa eksik yüklendi. Klasörü yeniden indir.'; return; }
    baslikKur();
    ui.excelInput = h('input', { type: 'file', accept: '.xlsx,.xls,.csv', multiple: true, hidden: true, 'data-test': 'excel-dosya', onchange: (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) listeDosyadan(f); } });
    document.body.append(ui.excelInput);
    // Klasöre yazamayan tarayıcı (Firefox, Safari): klasörün tamamı seçilir, Gelen içindekiler okunur
    ui.klasorInput = h('input', { type: 'file', webkitdirectory: '', hidden: true, 'data-test': 'klasor-dosya', onchange: (e) => {
      const f = [...e.target.files].filter((x) => /(^|\/)Gelen\/[^/]+$/.test(x.webkitRelativePath || '') && !/^~\$/.test(x.name) && /\.(xlsx?|csv|pdf|jpe?g|png)$/i.test(x.name));
      e.target.value = '';
      if (f.length) disDosya(f); else bildir('Gelen klasöründe okunacak dosya yok. ' + beklenenKlasor() + ' klasörünü seç.');
    } });
    document.body.append(ui.klasorInput);
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // tarayıcı yer açarken kaydı silmesin
    globalThis.NSR = { h, depo: D, veri: () => veri, degisti, ciz, git, yol, bildir, pencere, alan, ver, formAl, yedekIndir, yenidenCiz, uzaktan, kayitYaz: kayitIste, veriKoy: (v) => { veri = v; renkleriHazirla(); } };
    globalThis.nsrGeri = () => { const p = document.querySelector('dialog[open]'); if (!p) return false; p.dispatchEvent(new Event('cancel', { cancelable: true })); return true; };
    globalThis.nsrDosya = async (ad, tur, url) => disDosya([new File([await (await fetch(url)).arrayBuffer()], ad, { type: tur })]);
    let r = { kaynak: 'yok', veri: null, izin: 'yok', apiVar: D.apiVar, kirli: false };
    try { r = await D.ac(); } catch (e) { kayitHatasi(e); }
    document.body.append(h('div', { sinif: 'yapan' }, YAPAN));
    kayit.apiVar = !!r.apiVar; kayit.izin = r.izin;
    kayit.hazir = true;
    if (r.kaynak === 'bozuk') {
      kayit.engel = true;
      pencere({ baslik: 'Kayıt dosyası okunamadı', govde: h('p', null, 'Kayıt dosyası (sinav-kayit) bozuk görünüyor. Üzerine yazmamak için bu oturumda değişiklikler kaydedilmeyecek. Dosyayı yedekten değiştir ya da sil, sonra sayfayı yenile.'), tamam: 'Tamam', iptal: null, test: 'bozuk-kayit' });
    }
    veri = r.veri || M.bosVeri(); globalThis.TcKimlik.topla(veri);
    if (!r.apiVar && !r.tutamacVar) kayit.durum = 'yerel';
    else if (r.izin !== 'granted') kayit.durum = 'yerel';
    else if (!r.kirli && r.zaman) { kayit.durum = 'kaydedildi'; kayit.zaman = r.zaman; }
    window.addEventListener('hashchange', () => { terket(ui.onceki); ciz({ gezin: true }); });
    document.addEventListener('pointerdown', () => { ui.basili = true; }, true);
    document.addEventListener('pointerup', () => setTimeout(bekleyeniCiz, 0), true);
    document.addEventListener('pointercancel', bekleyeniCiz, true);
    document.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    document.addEventListener('drop', (e) => { const f = e.dataTransfer ? [...e.dataTransfer.files] : []; if (f.length) { e.preventDefault(); disDosya(f); } });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && (ui.secili || ui.secAcik || ui.vurgu) && !document.querySelector('dialog[open]')) { ui.secili = null; ui.secAcik = null; ui.vurgu = null; ciz(); }
    });
    // pencere gizlenirken bekleyen yazma hemen; dönünce Excel yeniden bakılır
    document.addEventListener('visibilitychange', () => { if (document.hidden) D.hemenYaz(); else odakKontrol(); });
    window.addEventListener('pagehide', () => { D.hemenYaz(); });
    window.addEventListener('focus', odakKontrol);
    window.addEventListener('beforeunload', (e) => { if (D.bekleyen()) { e.preventDefault(); e.returnValue = ''; } });
    renkleriHazirla();
    ciz({ gezin: true });
    document.documentElement.setAttribute('data-hazir', '1');
    if (r.kaynak === 'cakisma') await cakismaSor();
    if (r.izin === 'granted') { await listeKontrol('acilis'); globalThis.Tara.gelenKontrol(); }
    globalThis.Ag.basla(); eskiKayitBak(); if (r.tutamacVar && r.izin !== 'granted') izinIlkTikta();
    globalThis.Guncelle.kontrol().then(guncelleGoster);
  }
  if (WEB) window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ui.kur = e; if (veri && yol().ekran === 'ayarlar') ciz(); });
  basla();
})();
