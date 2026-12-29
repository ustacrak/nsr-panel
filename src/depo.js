// Kalıcı depo, iki katman:
//  1) IndexedDB: her değişiklikte anında (emniyet). Kayıtlar panelin durduğu KLASÖR YOLUNA göre anahtarlanır.
//  2) Klasördeki Sistem/Kayit/sinav-kayit.txt: asıl kayıt. Klasör tutamacı IndexedDB'de saklanır; izin tıklamayla gelir.
//     Uzantı bilerek .txt: Chrome .js yazımını .exe gibi Safe Browsing'e sorar ve engelleyebilir. Kökteki eski kayıtlar bir kez devralınır.
// iz: eşitleme damgaları (esit.js), kayıtla birlikte saklanır ki eski bir klasör yenisinin üstüne yazmasın.
// Yerel kayıt: {surum, veri, iz, temel (son eşitlenen dosya kimliği), kirli, zaman, tutamac, indirilen}
(function () {
  'use strict';
  const AD = 'sinav-yerlesim', DEPO = 'ana', ESKI = 'ana';
  const DOSYA = 'sinav-kayit.txt', KAYIT_KL = 'Sistem/Kayit', GELEN = 'Dosyalar/Gelen', GIDEN = 'Dosyalar/Giden';
  const ESKILER = [['Kayit', 'sinav-kayit.txt'], ['', 'sinav-kayit.txt'], ['', 'sinav-kayit.js']]; // önceki sürümlerin düzenleri
  const ON = 'globalThis.SINAV_KAYIT = ', SON = ';\n';
  const BEKLEME = 400, TEKRARLAR = [400, 1200]; // ms

  function hataYap(kod, ileti) {
    const e = new Error(ileti || kod);
    e.kod = kod;
    return e;
  }
  const simdi = () => new Date().toISOString();
  function kimlikUret() {
    const b = new Uint8Array(8);
    globalThis.crypto.getRandomValues(b);
    return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  }

  // ---------- yol: bu HTML'in durduğu klasör ----------
  const yolBilgi = (() => {
    const h = String(location.href).split('#')[0].split('?')[0];
    const i = h.lastIndexOf('/');
    let ad = '';
    try { ad = decodeURIComponent(h.slice(i + 1)); } catch (_) { ad = h.slice(i + 1); }
    return { anahtar: 'k:' + h.slice(0, i + 1), htmlAd: ad || 'index.html' };
  })();

  // Android uygulaması: kayıt uygulamanın kendi dosyasında durur (NSRMobil köprüsü). Klasör seçilmez, izin sorulmaz.
  const MOBIL = globalThis.NSRMobil && globalThis.NSRMobil.kayitYaz ? globalThis.NSRMobil : null;
  function mobilKlasor() {
    const yok = () => { const e = new Error('Dosya yok'); e.name = 'NotFoundError'; return e; };
    const dosya = {
      kind: 'file', name: DOSYA,
      async getFile() { return new File([MOBIL.kayitOku() || ''], DOSYA); },
      async createWritable() { let g = ''; return { async write(x) { g = x; }, async close() { if (!MOBIL.kayitYaz(g)) throw new Error('Telefona yazılamadı'); }, async abort() { /* yazılan yok */ } }; },
    };
    const klasor = (yol) => ({
      kind: 'directory', name: 'Telefon', async queryPermission() { return 'granted'; }, async requestPermission() { return 'granted'; },
      async getDirectoryHandle(a) { return klasor(yol ? yol + '/' + a : a); },
      async getFileHandle(a) { if (yol === KAYIT_KL && a === DOSYA) return dosya; throw yok(); },
      async removeEntry() { /* yok */ },
    });
    return klasor('');
  }
  // Tek onayla kayıt: tarayıcı klasörü sormadan seçtirmez, ama hazır adla "Kaydet" dedirtebilir. Seçilen tek dosya (S.R.dosya) kayıt klasörü gibi kullanılır.
  function dosyaKlasoru(d) {
    const yok = () => { const e = new Error('Dosya yok'); e.name = 'NotFoundError'; return e; };
    const klasor = (yol) => ({
      kind: 'directory', name: d.name, queryPermission: (o) => d.queryPermission(o), requestPermission: (o) => d.requestPermission(o),
      async getDirectoryHandle(a) { return klasor(yol ? yol + '/' + a : a); },
      async getFileHandle(a) { if (yol === KAYIT_KL && a === DOSYA) return d; throw yok(); },
      async removeEntry() { /* yok */ },
    });
    return klasor('');
  }
  // ---------- IndexedDB ----------
  let dbSoz = null;
  function dbAc() {
    if (dbSoz) return dbSoz;
    dbSoz = new Promise((coz, red) => {
      let ist;
      try { ist = globalThis.indexedDB.open(AD, 1); } catch (e) { red(hataYap('KAYIT_YOK', 'Tarayıcı depolamayı açmadı')); return; }
      ist.onupgradeneeded = () => { ist.result.createObjectStore(DEPO); };
      ist.onsuccess = () => coz(ist.result);
      ist.onerror = () => red(hataYap('KAYIT_YOK', 'Depo açılamadı'));
      ist.onblocked = () => red(hataYap('KAYIT_YOK', 'Depo başka sekme tarafından kilitli'));
    });
    dbSoz.catch(() => { dbSoz = null; });
    return dbSoz;
  }
  function idbOku(anahtar) {
    return dbAc().then((db) => new Promise((coz, red) => {
      const i = db.transaction(DEPO, 'readonly').objectStore(DEPO).get(anahtar);
      i.onsuccess = () => coz(i.result || null);
      i.onerror = () => red(hataYap('KAYIT_YOK', 'Okunamadı'));
    }));
  }
  // Tek readwrite işlemi: oku, yap(kayit) → {yaz?, sil?}
  function idbIslem(anahtar, yap) {
    return dbAc().then((db) => new Promise((coz, red) => {
      let hata = null;
      const t = db.transaction(DEPO, 'readwrite');
      t.oncomplete = () => (hata ? red(hata) : coz());
      t.onerror = () => red(hata || hataYap('KAYIT_YOK', 'Yazılamadı'));
      t.onabort = () => red(hata || hataYap('KAYIT_YOK', 'Yazma iptal oldu'));
      const oku = t.objectStore(DEPO).get(anahtar);
      oku.onsuccess = () => {
        try {
          const s = yap(oku.result || null);
          if (s.yaz) t.objectStore(DEPO).put(s.yaz, anahtar);
          if (s.sil) t.objectStore(DEPO).delete(anahtar);
        } catch (e) {
          hata = e;
          try { t.abort(); } catch (_) { /* zaten bitti */ }
        }
      };
    })).catch((e) => { throw e && e.kod ? e : hataYap('KAYIT_YOK', (e && e.message) || 'Yazılamadı'); });
  }

  // ---------- durum ----------
  const S = {
    R: { surum: 0, veri: null, iz: null, temel: null, kirli: false, zaman: '', tutamac: null, dosya: null, indirilen: null },
    surum: 0,
    degisim: 0,          // her kaydet() çağrısında artar
    yerelKirli: false, yerelYaziyor: false, yerelSoz: null,
    zm: 0, yaziyor: false, tekrar: false, deneme: 0,
    cakisma: null,
    engel: false, izinli: false,
    dinleyiciler: [],
  };
  function yay(d) { for (const f of S.dinleyiciler) { try { f(d); } catch (e) { console.error(e); } } }

  // Yerel kaydı (S.R) IndexedDB'ye yazar; art arda istekler birleşir.
  function yerelIste() {
    S.yerelKirli = true;
    if (!S.yerelYaziyor) {
      S.yerelYaziyor = true;
      S.yerelSoz = (async () => {
        try {
          while (S.yerelKirli) {
            S.yerelKirli = false;
            const hedef = S.surum;
            await idbIslem(yolBilgi.anahtar, (k) => {
              if ((k ? k.surum : 0) !== hedef) throw hataYap('ESKI_SEKME', 'Başka sekme değiştirdi');
              return { yaz: Object.assign({}, S.R, { surum: hedef + 1 }, MOBIL || S.R.dosya ? { tutamac: null } : null) };
            });
            S.surum = hedef + 1;
            S.R.surum = S.surum;
          }
        } catch (e) {
          if (e && e.kod === 'ESKI_SEKME') S.engel = true; // eski sekme dosyaya da yazmaz
          throw e;
        } finally { S.yerelYaziyor = false; }
      })();
    }
    return S.yerelSoz;
  }

  const yerelArka = () => yerelIste().catch(() => {});

  // ---------- kayıt dosyası biçimi ----------
  function kayitDogrula(o) {
    if (!o || typeof o !== 'object' || typeof o.kimlik !== 'string') throw hataYap('BOZUK_DOSYA', 'Kayıt dosyası bozuk');
    if (o.kimlik === 'bos' || o.veri == null) return null;
    const r = globalThis.Motor.veriDogrula(o.veri);
    if (!r.tamam) throw hataYap('BOZUK_DOSYA', 'Kayıt dosyası bozuk');
    return { kimlik: o.kimlik, zaman: o.zaman || '', veri: r.veri, iz: o.iz && typeof o.iz === 'object' && o.iz.k ? o.iz : null };
  }
  // eval yok: önek/sonek soyulup JSON.parse
  function kayitCoz(metin) {
    if (!/\S/.test(metin)) return null;
    if (!/^\s*globalThis\.SINAV_KAYIT\s*=/.test(metin)) throw hataYap('BOZUK_DOSYA', 'Kayıt dosyası bozuk');
    const i = metin.indexOf('{'), j = metin.lastIndexOf('}');
    let o;
    try { o = JSON.parse(metin.slice(i, j + 1)); } catch (e) { throw hataYap('BOZUK_DOSYA', 'Kayıt dosyası bozuk'); }
    return kayitDogrula(o);
  }
  function kayitMetni(veri, kimlik) {
    return ON + JSON.stringify({ kimlik, zaman: simdi(), bicim: 1, veri, iz: S.R.iz || undefined }) + SON;
  }
  function betikKaydi() {
    const o = globalThis.SINAV_KAYIT;
    if (!o) return null;
    try { return kayitDogrula(o); } catch (e) { return { bozuk: true }; }
  }

  // ---------- klasör tutamacı ----------
  async function izinSor() {
    if (!S.R.tutamac) return 'yok';
    let p; try { p = await S.R.tutamac.queryPermission({ mode: 'readwrite' }); } catch (e) { p = 'prompt'; }
    S.izinli = p === 'granted'; return p;
  }
  const yoksaNull = (e) => { if (e && e.name === 'NotFoundError') return null; throw e; };
  // kl: 'Dosyalar/Gelen' gibi alt klasör yolu ya da '' (kök)
  async function altKlasor(kl, olustur) {
    let k = S.R.tutamac;
    for (const p of kl.split('/').filter(Boolean)) k = await k.getDirectoryHandle(p, { create: !!olustur });
    return k;
  }
  // klasör ya da dosya yoksa null
  async function dosyaAl(kl, ad) {
    const k = await altKlasor(kl, false).catch(yoksaNull);
    const fh = k && await k.getFileHandle(ad).catch(yoksaNull);
    return fh ? fh.getFile() : null;
  }
  async function dosyaOku() {
    for (const [kl, ad] of [[KAYIT_KL, DOSYA], ...ESKILER]) {
      const f = await dosyaAl(kl, ad);
      const k = f && kayitCoz(await f.text());
      if (k) return k;
    }
    return null;
  }
  // Dosyadaki kaydın kimliği; dosya yok ya da boşsa 'bos'
  async function dosyaKimligi(kl, ad) {
    const f = await dosyaAl(kl, ad);
    if (!f || !f.size) return 'bos';
    const m = /"kimlik"\s*:\s*"([^"]*)"/.exec(await f.slice(0, 160).text());
    return m ? m[1] : '?';
  }

  // Karar: yerel kayıt ile dosya (null = boş) karşılaştırılır.
  function karar(dosya) {
    const R = S.R;
    const yerelVar = R.veri != null;
    if (dosya && dosya.bozuk) return 'bozuk';
    if (!dosya) return yerelVar ? 'yerel' : 'yok';
    if (!yerelVar) return 'dosya';
    if (dosya.kimlik === R.temel) return R.kirli ? 'yerel' : 'dosya';
    if (dosya.kimlik === R.indirilen) return 'yerel';
    if (!R.kirli) return 'dosya';
    return 'cakisma';
  }

  // Kararı uygular. → {kaynak, veri, kirli}
  async function uygula(dosya) {
    const R = S.R;
    let kaynak = karar(dosya);
    if (kaynak === 'yok' && !R.veri) {
      // eski tek 'ana' kaydı: klasör kaydı ve dosya boşken bir kez devralınır
      const eski = await idbOku(ESKI).catch(() => null);
      if (eski && eski.veri && eski.veri.bicim === 1) {
        const r = globalThis.Motor.veriDogrula(eski.veri);
        if (r.tamam) {
          R.veri = r.veri; R.kirli = true; R.zaman = simdi();
          await idbIslem(ESKI, () => ({ sil: true })).catch(() => {});
          yerelArka();
          return { kaynak: 'yerel', veri: R.veri, kirli: true, devralindi: true };
        }
      }
    }
    S.cakisma = null;
    // Açılışta değişen yoksa yerel kayda yazılmaz: yoksa açık duran öbür sekme "eski sekme" sayılırdı.
    if (kaynak === 'dosya') {
      const ayni = R.veri && R.temel === dosya.kimlik && !R.kirli;
      R.veri = dosya.veri; R.iz = dosya.iz; R.temel = dosya.kimlik; R.kirli = false; R.zaman = dosya.zaman;
      if (!ayni) yerelArka();
      return { kaynak, veri: R.veri, kirli: false };
    }
    if (kaynak === 'yerel') {
      const ayni = R.kirli && (!dosya || R.temel === dosya.kimlik);
      if (dosya) R.temel = dosya.kimlik;
      R.kirli = true;
      if (!ayni) yerelArka();
      return { kaynak, veri: R.veri, kirli: true };
    }
    if (kaynak === 'cakisma') {
      S.cakisma = { dosya, yerelZaman: R.zaman };
      return { kaynak, veri: R.veri, kirli: true, cakisma: { yerelZaman: R.zaman, dosyaZaman: dosya.zaman } };
    }
    if (kaynak === 'bozuk') { S.engel = true; return { kaynak, veri: R.veri, kirli: R.kirli }; }
    return { kaynak: 'yok', veri: null, kirli: false };
  }

  // Dosyayı (izin varsa tutamaçtan, yoksa betik olarak yüklenmiş kaydı) okuyup kararı uygular.
  async function karariVer() {
    const izin = await izinSor();
    let dosya;
    if (izin === 'granted') {
      try { dosya = await dosyaOku(); } catch (e) { if (e && e.kod === 'BOZUK_DOSYA') dosya = { bozuk: true }; else throw e; }
    } else dosya = betikKaydi();
    const sonuc = await uygula(dosya);
    sonuc.izin = izin;
    sonuc.zaman = S.R.zaman;
    return sonuc;
  }

  // ---------- dosyaya yazma ----------
  function zamanla() {
    clearTimeout(S.zm);
    S.zm = setTimeout(dosyaYaz, BEKLEME);
  }
  async function dosyaYaz() {
    clearTimeout(S.zm);
    if (S.yaziyor) { S.tekrar = true; return; }
    if (S.engel || !S.R.kirli) return;
    S.yaziyor = true;
    try {
      do {
        S.tekrar = false;
        if (!S.R.kirli) break;
        yay({ tur: 'kaydediliyor' });
        await tekYaz();
        S.deneme = 0;
      } while (S.tekrar);
    } catch (e) {
      if (e && e.kod === 'CAKISMA') {
        try { S.cakisma = { dosya: await dosyaOku(), yerelZaman: S.R.zaman }; } catch (_) { S.cakisma = null; }
        yay({ tur: 'cakisma', hata: e });
      } else if (!(e && e.kod) && S.deneme < TEKRARLAR.length) {
        // antivirüs, eşitleme gibi kısa süreli kilitler: az sonra yeniden
        clearTimeout(S.zm);
        S.zm = setTimeout(dosyaYaz, TEKRARLAR[S.deneme++]);
      } else { S.deneme = 0; yay({ tur: 'yazilamadi', hata: e }); }
    } finally { S.yaziyor = false; }
  }
  async function tekYaz() {
    const R = S.R;
    if (!R.tutamac) throw hataYap('KLASOR_YOK', 'Klasör seçilmedi');
    if ((await izinSor()) !== 'granted') throw hataYap('IZIN_YOK', 'Klasöre yazma izni yok');
    const sayac = S.degisim;
    const kl = await altKlasor(KAYIT_KL, true); // klasör taşınmışsa burada NotFoundError
    const fh = await kl.getFileHandle(DOSYA, { create: true });
    let mevcut = await dosyaKimligi(KAYIT_KL, DOSYA), eski = null;
    for (const e of ESKILER) if (mevcut === 'bos') { mevcut = await dosyaKimligi(e[0], e[1]); eski = e; }
    const beklenen = R.temel || 'bos';
    if (mevcut !== beklenen && mevcut !== R.indirilen) throw hataYap('CAKISMA', 'Dosya başka yerde değişmiş');
    const kimlik = kimlikUret();
    const w = await fh.createWritable();
    try { await w.write(kayitMetni(R.veri, kimlik)); await w.close(); } catch (e) { try { await w.abort(); } catch (_) { /* yazma başarısız */ } throw e; }
    if (eski && mevcut !== 'bos') await altKlasor(eski[0], false).then((k) => k.removeEntry(eski[1])).catch(() => {}); // içeriği yeni dosyaya geçti
    R.temel = kimlik;
    R.kirli = S.degisim !== sayac;
    R.indirilen = null;
    yerelArka();
    yay({ tur: 'kaydedildi', zaman: simdi() });
    if (R.kirli) S.tekrar = true;
  }

  // Klasöre yazılabilir mi? Deneme sitesinde ve tarayıcıdan açılan sürümde (yayin/web.mjs) klasör yok.
  const KLASOR_OLUR = () => !!MOBIL || typeof globalThis.showDirectoryPicker === 'function' && !document.querySelector('meta[name="sinav-deneme"], meta[name="nsr-web"]');

  // ---------- dış API ----------
  const Depo = {
    apiVar: KLASOR_OLUR(),
    htmlAd: yolBilgi.htmlAd,
    kayitDosyaAdi: DOSYA,

    // Açılış → {apiVar, izin, klasorAd, kaynak, veri, kirli, cakisma?, devralindi?}
    async ac() {
      Depo.apiVar = KLASOR_OLUR();
      const k = await idbOku(yolBilgi.anahtar);
      if (k) { S.R = Object.assign(S.R, k); S.surum = k.surum || 0; S.R.surum = S.surum; }
      if (MOBIL) S.R.tutamac = mobilKlasor(); else if (S.R.dosya) S.R.tutamac = dosyaKlasoru(S.R.dosya);
      const sonuc = await karariVer();
      sonuc.apiVar = Depo.apiVar;
      sonuc.klasorAd = S.R.tutamac ? S.R.tutamac.name : '';
      sonuc.tutamacVar = !!S.R.tutamac;
      if (sonuc.kirli && sonuc.izin === 'granted' && sonuc.kaynak !== 'cakisma') { S.degisim++; zamanla(); }
      return sonuc;
    },

    // Kullanıcı tıklamasıyla çağrılır → {tamam, iptal?, neden?, ...karar}
    async klasorSec() {
      let t;
      try { t = await globalThis.showDirectoryPicker({ id: 'sinav-yerlesim', mode: 'readwrite' }); } catch (e) {
        // Chrome aynı hatayı üç durumda verir: vazgeçildi, izin verilmedi, klasör yasak (Masaüstü'nün kendisi gibi)
        if (e && e.name === 'AbortError') return { tamam: false, neden: 'VAZGECILDI' };
        return { tamam: false, neden: 'SECILEMEDI' };
      }
      try { await t.getFileHandle(yolBilgi.htmlAd); } catch (e) { return { tamam: false, neden: 'YANLIS_KLASOR', klasorAd: t.name }; }
      S.engel = false;
      S.R.tutamac = t; S.R.dosya = null;
      const sonuc = await karariVer();
      yerelArka();
      sonuc.tamam = true; sonuc.klasorAd = t.name;
      if (sonuc.kirli && sonuc.kaynak !== 'cakisma') { S.degisim++; zamanla(); }
      return sonuc;
    },

    // Kullanıcı tıklamasıyla: "Kaydet" penceresi, adı ve yeri hazır. Ad tarihli: var olan bir kaydın üstüne yazılmasın
    async dosyaSec(ad) {
      let d;
      try { d = await globalThis.showSaveFilePicker({ id: 'nsr-kayit', startIn: 'documents', suggestedName: ad, types: [{ description: 'NSR Panel kaydı', accept: { 'text/plain': ['.txt'] } }] }); } catch (e) { return { tamam: false, neden: e && e.name === 'AbortError' ? 'DOSYA_VAZGECILDI' : 'SECILEMEDI' }; }
      S.engel = false; S.R.dosya = d; S.R.tutamac = dosyaKlasoru(d); S.R.kirli = S.R.veri != null; S.R.temel = null;
      const sonuc = await karariVer(); yerelArka();
      sonuc.tamam = true; sonuc.klasorAd = d.name;
      if (S.R.veri != null) { S.degisim++; zamanla(); }
      return sonuc;
    },
    dosyaVar: () => typeof globalThis.showSaveFilePicker === 'function' && !MOBIL && !document.querySelector('meta[name="sinav-deneme"]'),
    tekDosya: () => !!S.R.dosya,
    kayitCoz, // kayıt dosyası yedek gibi de yüklenebilir

    // Kullanıcı tıklamasıyla: kayıtlı klasör için yazma izni iste
    async izinIste() {
      if (!S.R.tutamac) return { tamam: false, neden: 'KLASOR_YOK' };
      let p = 'denied';
      try { p = await S.R.tutamac.requestPermission({ mode: 'readwrite' }); } catch (e) { p = 'denied'; }
      if (p !== 'granted') return { tamam: false, neden: 'IZIN_YOK' };
      S.engel = false;
      const sonuc = await karariVer();
      sonuc.tamam = true; sonuc.klasorAd = S.R.tutamac.name;
      if (sonuc.kirli && sonuc.kaynak !== 'cakisma') { S.degisim++; zamanla(); }
      return sonuc;
    },

    // Klasör tutamacı: yalnız izin verilmişse
    async klasor() { return !MOBIL && !S.R.dosya && (await izinSor()) === 'granted' ? S.R.tutamac : null; },
    // Excel'in arandığı klasörler: Dosyalar/Gelen, sonra önceki sürümlerin yerleri
    async excelKlasorleri() {
      const t = await Depo.klasor();
      return t ? (await Promise.all([GELEN, 'Excel', ''].map((k) => altKlasor(k, false).catch(yoksaNull)))).filter(Boolean) : null;
    },
    // Dosyalar/Gelen içindeki taranmış PDF ve fotoğraflar (File[]); izin yoksa null
    async gelenTaramalar() {
      if (!await Depo.klasor()) return null;
      const k = await altKlasor(GELEN, false).catch(yoksaNull), c = [];
      if (k) for await (const [ad, t] of k.entries()) if (t.kind === 'file' && /\.(pdf|jpe?g|png)$/i.test(ad)) c.push(await t.getFile());
      return c.sort((a, b) => a.lastModified - b.lastModified);
    },
    // Panelin hazırladığı dosya: Dosyalar/Giden. Klasöre yazılamıyorsa false (arayüz indirir)
    async gidenYaz(ad, bayt) { return Depo.dosyaYaz(GIDEN + '/' + ad, bayt); },
    async dosyaYaz(yol, bayt) {
      if (!await Depo.klasor()) return false;
      const i = yol.lastIndexOf('/');
      try {
        const w = await (await (await altKlasor(yol.slice(0, Math.max(0, i)), true)).getFileHandle(yol.slice(i + 1), { create: true })).createWritable();
        await w.write(bayt); await w.close();
        return true;
      } catch (e) { console.warn('Klasöre yazılamadı: ' + yol + ' ' + (e && e.name)); return false; }
    },
    klasorAd() { return S.R.tutamac ? S.R.tutamac.name : ''; },

    // Çakışma bilgisi (iki kaydın zamanı)
    cakisma() { return S.cakisma ? { yerelZaman: S.cakisma.yerelZaman, dosyaZaman: S.cakisma.dosya ? S.cakisma.dosya.zaman : '', dosyaVeri: S.cakisma.dosya ? S.cakisma.dosya.veri : null, yerelVeri: S.R.veri } : null; },
    // secim: 'yerel' | 'dosya' → seçilen veriyi döndürür (arayüz seçilmeyeni yedek indirir)
    async cakismaCoz(secim) {
      const c = S.cakisma;
      if (!c) return { veri: S.R.veri };
      S.cakisma = null;
      const R = S.R;
      if (secim === 'dosya' && c.dosya) {
        R.veri = c.dosya.veri; R.iz = c.dosya.iz; R.temel = c.dosya.kimlik; R.kirli = false; R.zaman = c.dosya.zaman;
        yerelArka();
        return { veri: R.veri };
      }
      if (c.dosya) R.temel = c.dosya.kimlik;
      R.kirli = true;
      yerelArka();
      S.degisim++;
      zamanla();
      return { veri: R.veri };
    },

    // Her değişiklikte: yerel kayıt hemen, dosya ~400 ms sonra birleştirilerek
    kaydet(veri) {
      S.R.veri = veri; S.R.kirli = true; S.R.zaman = simdi(); S.degisim++;
      const p = yerelIste();
      if (S.R.tutamac && !S.cakisma) zamanla(); else if (!S.R.tutamac) yay({ tur: 'yazilamadi', hata: hataYap('KLASOR_YOK', 'Klasör seçilmedi') });
      return p;
    },
    hemenYaz() { if (S.R.kirli && S.R.tutamac && !S.cakisma) return dosyaYaz(); return Promise.resolve(); },
    yenidenDene() { if (S.cakisma) return Promise.resolve(); S.tekrar = false; return dosyaYaz(); },
    iz() { return S.R.iz || null; },
    izKoy(iz) { S.R.iz = iz; }, // sonraki kaydet() ile yazılır
    // Klasör taşındıysa ya da adı değiştiyse kayıt eski yolun altında kalır. → [{anahtar, veri, zaman}], en yenisi önce
    async baskaKayitlar() {
      const db = await dbAc(), l = await new Promise((coz) => {
        const c = [], i = db.transaction(DEPO, 'readonly').objectStore(DEPO).openCursor();
        i.onsuccess = () => { const k = i.result; if (!k) { coz(c); return; } if (/^k:/.test(k.key) && k.key !== yolBilgi.anahtar && k.value && k.value.veri) c.push({ anahtar: k.key, veri: k.value.veri, zaman: k.value.zaman || '' }); k.continue(); };
        i.onerror = () => coz(c);
      });
      return l.filter((x) => globalThis.Motor.veriDogrula(x.veri).tamam).sort((a, b) => (a.zaman < b.zaman ? 1 : -1));
    },
    // Bu cihaza özgü küçük kayıtlar (eşitleme ayarı): klasöre yazılmaz, kopyalanan klasörle gitmez
    async ekOku(ad) { return idbOku(ad + ':' + yolBilgi.anahtar); },
    ekYaz(ad, v) { return idbIslem(ad + ':' + yolBilgi.anahtar, () => (v == null ? { sil: true } : { yaz: v })); },
    // Bu cihazdaki ek kayıtların adları (ad, verilen önekle başlayanlar); değerler okunmaz
    async ekAdlar(onek) {
      const db = await dbAc(), son = ':' + yolBilgi.anahtar;
      return new Promise((coz) => {
        const l = [], i = db.transaction(DEPO, 'readonly').objectStore(DEPO).openKeyCursor(IDBKeyRange.bound(onek, onek + '\uffff'));
        i.onsuccess = () => { const k = i.result; if (!k) { coz(l); return; } if (typeof k.key === 'string' && k.key.endsWith(son)) l.push(k.key.slice(0, -son.length)); k.continue(); };
        i.onerror = () => coz(l);
      });
    },
    bekleyen() { return !!(S.R.tutamac && S.izinli && S.R.kirli); },
    dinle(f) { S.dinleyiciler.push(f); },

    // API'siz tarayıcı: kayıt dosyası indirilir (sinav-kayit.txt)
    kayitDosyasi() {
      const kimlik = kimlikUret();
      S.R.indirilen = kimlik;
      yerelArka();
      return kayitMetni(S.R.veri, kimlik);
    },
    // Çakışmada seçilmeyen kaydın yedeği
    yedekMetni(veri) { return JSON.stringify(veri); },
  };

  globalThis.Depo = Depo;
})();
