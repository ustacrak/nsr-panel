/* Cihazlar: aynı ağdaki telefon ve bilgisayarlar. globalThis.Ag.
   Merkez, telefon uygulamasıdır (tarayıcı bağlantı kabul edemez); öbürleri ona bağlanır. Merkez her değişikliği ötekilere dağıtır (Esit).
   Kamera tararken kareler boştaki cihazlara da gider, okunmuş hâli döner (yardimcilar → Akis).
   Çerçeve: [9][düz JSON] el sıkışma | [0][şifreli] oturum iletisi | [1][bağlantı: 4 bayt][iv][şifreli paket] okuma işi (merkez telefon içeriğe bakmadan aktarır)
   Anahtar: grup anahtarı 32 bayt, eşleşirken telefonda yazan kodla şifrelenip verilir. Oturum anahtarı her bağlantıda iki rastgele sayıdan türetilir. */
(function () {
  'use strict';
  const E = globalThis.Esit, KAPI = 47815, SURUM = 1, MOTOR = '3|', /* okuma motoru farklı cihaz (1.5.0) kare okumaya katılmaz */ N = () => globalThis.NSR, h = (...a) => N().h(...a), kripto = globalThis.crypto;
  const mobil = () => (globalThis.NSRMobil && globalThis.NSRMobil.agAc ? globalThis.NSRMobil : null);
  // k: bu cihazın eşitleme ayarı {grup, anahtar, cihaz, ad, merkez, adres}; hatlar: açık bağlantılar; hat: istemcinin merkeze bağlantısı
  const A = { k: null, hatlar: new Map(), hat: null, cihazlar: [], hata: '', son: 0, iz: null, kod: null, basladi: false, deneme: 0, dinle: [], taraniyor: false };

  // ---------- küçük işler ----------
  const kod64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768)); return btoa(s); };
  const coz64 = (s) => { const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < b.length; i++) b[i] = t.charCodeAt(i); return b; };
  const rast = (n) => kripto.getRandomValues(new Uint8Array(n)), yazi = (s) => new TextEncoder().encode(s), oku = (b) => new TextDecoder().decode(b);
  const birles = (...l) => { const c = new Uint8Array(l.reduce((t, x) => t + x.length, 0)); let i = 0; for (const x of l) { c.set(x, i); i += x.length; } return c; };
  const sureli = (soz, ms) => Promise.race([soz, new Promise((_, at) => setTimeout(() => at(new Error('zaman')), ms))]);
  const kimlik = (n) => [...rast(n)].map((x) => '0123456789abcdefghijklmnopqrstuv'[x & 31]).join('');
  const sikisir = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';
  const akit = async (b, t) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(t)).arrayBuffer());
  async function turet(ham, tuz, ad) {
    const k = await kripto.subtle.importKey('raw', ham, 'HKDF', false, ['deriveKey']);
    return kripto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: tuz, info: yazi(ad) }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  // Kod kısa: yavaş türetme, ağı dinleyen birinin sonradan denemesini boşa çıkarır
  async function koddan(kod, tuz) {
    const k = await kripto.subtle.importKey('raw', yazi(kod), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await kripto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: tuz, iterations: 210000 }, k, 256));
  }

  // ---------- taşıma: tarayıcıda WebSocket, uygulamada Java köprüsü ----------
  // → {yolla(bayt), kapat()}; olay(tur, bayt): 'ac' | 'veri' | 'kapan'
  const kopru = new Map(); let kopruSira = Promise.resolve();
  function dis(ip, olay) {
    const m = mobil();
    if (m) {
      const c = m.agBaglan(ip); if (!c) { setTimeout(() => olay('kapan'), 0); return { yolla() {}, kapat() {} }; }
      kopru.set(c, olay);
      return { yolla: (b) => m.agGonder(c, kod64(b)), kapat: () => m.agKes(c) };
    }
    let w, bitti = false; const kapan = () => { if (!bitti) { bitti = true; olay('kapan'); } };
    try { w = new WebSocket('ws://' + ip + ':' + KAPI + '/'); } catch (e) { setTimeout(kapan, 0); return { yolla() {}, kapat() {} }; }
    w.binaryType = 'arraybuffer';
    w.onopen = () => olay('ac'); w.onmessage = (e) => olay('veri', new Uint8Array(e.data)); w.onclose = kapan; w.onerror = kapan;
    return { yolla: (b) => { if (w.readyState === 1) w.send(b); }, kapat: () => { try { w.close(); } catch (e) { /* zaten kapalı */ } kapan(); } };
  }
  // Uygulamadan gelen olaylar sırayla işlenir (büyük ileti ayrı okunur)
  globalThis.nsrAg = (tur, c, b64, n) => {
    kopruSira = kopruSira.then(async () => {
      let b = null; if (b64) b = coz64(b64); else if (n) b = new Uint8Array(await (await fetch('/ag/' + n)).arrayBuffer());
      if (kopru.has(c)) { const f = kopru.get(c); if (tur === 'kapan') kopru.delete(c); f(tur, b); return; }
      if (!A.k || !A.k.merkez) return;
      if (tur === 'ac') {
        const m = mobil(), t = hatKur({ yolla: (x) => m.agGonder(c, kod64(x)), kapat: () => m.agKes(c) }, c); A.hatlar.set(c, t);
        t.zm = setTimeout(() => { if (!t.uye) t.tel.kapat(); }, 12000);
      } else if (A.hatlar.has(c)) { const t = A.hatlar.get(c); if (tur === 'veri') t.geldi(b); else { A.hatlar.delete(c); hatKapandi(t); } }
    }).catch((e) => console.warn(e));
  };

  // ---------- şifreli hat ----------
  // c: merkezin gözünde bağlantı no; istemcide 0
  function hatKur(tel, c) {
    const t = { tel, c, uye: false, gs: 0, as: 0, ga: null, aa: null, sik: false, giris: Promise.resolve(), cikis: Promise.resolve(), isle: c ? merkezIsle : istemciIsle };
    const iv = (n) => { const b = new Uint8Array(12); new DataView(b.buffer).setUint32(4, Math.floor(n / 4294967296)); new DataView(b.buffer).setUint32(8, n >>> 0); return b; };
    t.anahtarla = async (ham, nc, nh) => { const tuz = birles(nc, nh), m = await turet(ham, tuz, 'm'), k = await turet(ham, tuz, 'c'); [t.ga, t.aa] = c ? [m, k] : [k, m]; t.gs = t.as = 0; };
    t.duz = (x) => tel.yolla(birles([9], yazi(JSON.stringify(x))));
    t.ver = (x) => (t.cikis = t.cikis.then(async () => {
      let b = yazi(typeof x === 'string' ? x : JSON.stringify(x)), s = 0; if (t.sik && b.length > 1500) { b = await akit(b, new CompressionStream('deflate-raw')); s = 1; }
      tel.yolla(birles([0], new Uint8Array(await kripto.subtle.encrypt({ name: 'AES-GCM', iv: iv(t.gs++) }, t.ga, birles([s], b)))));
    }).catch((e) => console.warn(e)));
    t.geldi = (b) => { t.giris = t.giris.then(async () => {
      if (b[0] === 1) { if (t.uye) isGeldi(t, b); return; }
      let x; if (b[0] === 9) x = Object.assign(JSON.parse(oku(b.subarray(1))), { duz: true }); else if (b[0] === 0 && t.aa) {
        let d; try { d = new Uint8Array(await kripto.subtle.decrypt({ name: 'AES-GCM', iv: iv(t.as++) }, t.aa, b.subarray(1))); } catch (e) { x = { t: 'cozulmedi', duz: true }; }
        if (d) x = JSON.parse(oku(d[0] ? await akit(d.subarray(1), new DecompressionStream('deflate-raw')) : d.subarray(1)));
      }
      if (x) await t.isle(t, x);
    }).catch((e) => { console.warn(e); tel.kapat(); }); };
    return t;
  }

  // ---------- merkez ----------
  const say = () => { const v = N().veri(); return v.ogrenciler.length + v.salonlar.length + v.oturumlar.length; };
  async function merkezIsle(t, x) {
    if (x.duz) {
      if (x.t === 'cozulmedi') {
        if (t.kodlu && A.kod && ++A.kod.yanlis >= 5) kodYenile(); // deneyerek bulunmasın
        t.duz({ t: t.kodlu ? 'yanlis' : 'yabanci' }); setTimeout(() => t.tel.kapat(), 300); return;
      }
      if ((x.t !== 'merhaba' && x.t !== 'esle') || t.aa) { t.tel.kapat(); return; }
      const red = (n) => { t.duz({ t: n }); setTimeout(() => t.tel.kapat(), 300); };
      if (x.v !== SURUM) { red('surum'); return; }
      if (x.t === 'merhaba' && x.grup !== A.k.grup) { red('yabanci'); return; }
      if (x.t === 'esle' && (!A.kod || Date.now() > A.kod.bitis)) { red('kapali'); return; }
      const nc = coz64(x.n), nh = rast(16); t.kodlu = x.t === 'esle'; t.sik = sikisir && !!x.s;
      await t.anahtarla(t.kodlu ? await koddan(A.kod.kod, birles(nc, nh)) : coz64(A.k.anahtar), nc, nh);
      t.duz({ t: 'merhaba', n: kod64(nh), s: sikisir }); return;
    }
    if (!t.uye) {
      if (x.t !== 'ben') { t.tel.kapat(); return; }
      if (t.kodlu) { A.kod.yeni = x.ad; t.ver({ t: 'grup', grup: A.k.grup, anahtar: A.k.anahtar, ad: A.k.ad, dolu: say() }); ciz(); return; }
      for (const [c, y] of A.hatlar) if (y !== t && y.cihaz === x.cihaz) { A.hatlar.delete(c); y.tel.kapat(); hatKapandi(y); } // aynı cihaz yeniden bağlandı
      Object.assign(t, { uye: true, cihaz: x.cihaz, ad: x.ad, isci: x.isci || 0 }); clearTimeout(t.zm); mobil().agIzin(t.c);
      t.ver({ t: 'tamam', cihaz: A.k.cihaz, ad: A.k.ad }); if (A.kod && A.kod.yeni === x.ad) { N().bildir(x.ad + ' bağlandı.'); A.kod.yeni = ''; } listeYay(); return;
    }
    await ortakIsle(t, x);
  }
  // Bağlı cihazların listesi değişti: herkese söyle
  function listeYay() {
    const l = [{ b: 0, cihaz: A.k.cihaz, ad: A.k.ad, isci: isciSayisi() }, ...[...A.hatlar.values()].filter((t) => t.uye).map((t) => ({ b: t.c, cihaz: t.cihaz, ad: t.ad, isci: t.isci }))];
    A.cihazlar = l.filter((x) => x.b);
    for (const t of A.hatlar.values()) if (t.uye) t.ver({ t: 'cihazlar', l: l.filter((x) => x.b !== t.c) });
    mobil().ekranAcik(A.cihazlar.length > 0); haber();
  }
  function kodYenile() { const g = rast(8); if (A.kod) Object.assign(A.kod, { gizli: g, kod: E.kodYaz(A.kod.ip, g), yanlis: 0, bitis: Date.now() + 6e5 }); ciz(); }
  function kodAc(ip) { A.kod = { ip, gizli: rast(8), yanlis: 0, bitis: Date.now() + 6e5 }; A.kod.kod = E.kodYaz(ip, A.kod.gizli); }

  // ---------- istemci ----------
  const HATA = {
    ulasilamadi: 'Telefona ulaşılamadı. İkisi aynı Wi-Fi\'da mı, telefonda NSR Panel açık mı? Okul ağı cihazları birbirinden ayırıyorsa telefonun kişisel erişim noktasını (hotspot) aç, bu cihazı ona bağla ve telefonda çıkan yeni kodu yaz.',
    kapali: 'Telefonda kod ekranı kapalı ya da süresi dolmuş. Telefonda Yeni cihaz ekle\'ye bas, çıkan kodu yaz.',
    yanlis: 'Kod yanlış. Telefondaki kodu yeniden yaz.', surum: 'İki cihazdaki NSR Panel\'in sürümü farklı. İkisini de güncelle.', yabanci: 'Telefondaki eşitleme sıfırlanmış. Telefonda Yeni cihaz ekle\'ye bas, çıkan kodu buraya yaz.',
  };
  function istemciIsle(t, x) { return t.uye ? ortakIsle(t, x) : t.karsi(x); }
  // Bağlanır, tanışır. kod verilirse eşleşir → {grup, anahtar, ad, dolu}; verilmezse üye olur → hat
  function tanis(ip, kod, ms) {
    let t; const nc = rast(16);
    const s = new Promise((coz, at) => {
      const hata = (k) => { const e = new Error(HATA[k] || k); e.kod = k; at(e); if (t) t.tel.kapat(); };
      const tel = dis(ip, (tur, b) => {
        if (tur === 'ac') t.duz({ t: kod ? 'esle' : 'merhaba', v: SURUM, n: kod64(nc), grup: kod ? undefined : A.k.grup, s: sikisir });
        else if (tur === 'veri') t.geldi(b); else { t.kapali = true; if (t.uye) hatKapandi(t); else hata('ulasilamadi'); }
      });
      t = hatKur(tel, 0);
      t.karsi = async (x) => {
        if (x.duz && x.t !== 'merhaba') { hata(x.t === 'cozulmedi' ? (kod ? 'yanlis' : 'yabanci') : x.t); return; }
        if (x.duz) { t.sik = sikisir && x.s; await t.anahtarla(kod ? await koddan(kod, birles(nc, coz64(x.n))) : coz64(A.k.anahtar), nc, coz64(x.n)); t.ver({ t: 'ben', cihaz: kod ? '' : A.k.cihaz, ad: kod ? adOner() : A.k.ad, isci: isciSayisi() }); return; }
        if (x.t === 'grup') { coz(x); setTimeout(() => t.tel.kapat(), 200); } else if (x.t === 'tamam') { t.uye = true; t.cihaz = x.cihaz; t.ad = x.ad; coz(t); }
      };
    });
    return sureli(s, ms || 8000).catch((e) => { if (t) t.tel.kapat(); if (e.kod) throw e; throw Object.assign(new Error(HATA.ulasilamadi), { kod: 'ulasilamadi' }); });
  }
  let bagZm = 0, baglaniyor = false;
  async function baglan() {
    clearTimeout(bagZm);
    if (!A.k || A.k.merkez || A.hat || baglaniyor || !A.basladi) return;
    baglaniyor = true;
    try { hatTamam(await tanis(A.k.adres, null, 6000)); } catch (e) {
      A.hata = e.kod === 'ulasilamadi' ? 'ulasilamadi' : e.message; A.deneme++;
      if (e.kod === 'ulasilamadi') bagZm = setTimeout(baglan, Math.min(20000, 1500 * 1.6 ** A.deneme));
    } finally { baglaniyor = false; haber(); }
  }
  function hatTamam(t) { if (t.kapali) return; A.hat = t; A.hata = ''; A.deneme = 0; tara(); t.ver({ t: 'oz', oz: E.topluOzet(iz()) }); haber(); }
  function hatKapandi(t) {
    clearTimeout(t.zm);
    for (const [i, b] of bekleyen) if (t === A.hat || b.b === t.c) { bekleyen.delete(i); b.coz(null); }
    if (t === A.hat) { A.hat = null; A.cihazlar = []; bagZm = setTimeout(baglan, 800); haber(); } else if (t.uye && A.k && A.k.merkez) listeYay();
  }
  // Telefonun adresi değiştiyse aynı ağdaki bütün adreslere bakar
  async function ara() {
    if (A.araniyor || !A.k || A.k.merkez) return;
    const on = A.k.adres.split('.').slice(0, 3).join('.'), l = Array.from({ length: 254 }, (_, i) => on + '.' + (i + 1)); let bulundu = null;
    A.araniyor = true; clearTimeout(bagZm); ciz();
    const isci = async () => { while (l.length && !bulundu && !A.hat) { const ip = l.shift(); try { const t = await tanis(ip, null, 1800); if (bulundu || A.hat) t.tel.kapat(); else { bulundu = ip; A.k.adres = ip; sakla(); hatTamam(t); } } catch (e) { /* o adreste merkez yok */ } } };
    await Promise.all(Array.from({ length: 32 }, isci));
    A.araniyor = false; if (!A.hat) { bagZm = setTimeout(baglan, 5000); N().bildir('Telefon bu ağda bulunamadı. Telefonda NSR Panel açık mı?'); }
    haber();
  }

  // ---------- eşitleme ----------
  const depo = () => N().depo;
  function iz() {
    let i = depo().iz();
    if (!i || i.v !== 1 || i.grup !== A.k.grup) { i = E.basla(N().veri(), A.k.cihaz, A.k.merkez ? 2 : 1); i.grup = A.k.grup; depo().izKoy(i); }
    if (A.iz && A.iz !== i) setTimeout(() => { if (A.hat) A.hat.ver({ t: 'oz', oz: E.topluOzet(iz()) }); else for (const t of A.hatlar.values()) if (t.uye) t.ver({ t: 'bak' }); }, 0); // kayıt dosyadan yeniden yüklendi
    A.iz = i; return i;
  }
  // Burada değişenleri damgalar ve gönderir
  let taraZm = 0;
  function tara() {
    clearTimeout(taraZm); taraZm = 0; if (!A.k || !A.basladi) return;
    const i = iz(), l = E.fark(i, N().veri(), A.k.cihaz);
    if (l.length) { dagit(l, null); depo().izKoy(i); N().kayitYaz(); }
  }
  function degisti() { if (A.k && A.basladi && !taraZm) taraZm = setTimeout(tara, 250); }
  function dagit(yollar, haric) { const hd = A.k.merkez ? [...A.hatlar.values()].filter((t) => t.uye && t !== haric) : A.hat && A.hat !== haric ? [A.hat] : []; if (hd.length) farkVer(hd, yollar); }
  function farkVer(hd, yollar) { // büyük kayıt ~1 MB'lık parçalarla gider
    let p = [], n = 0; const ver = () => { if (p.length) { const m = '{"t":"fark","k":[' + p.join() + ']}'; hd.forEach((t) => t.ver(m)); } p = []; n = 0; };
    for (const x of E.al(iz(), N().veri(), yollar)) { const s = JSON.stringify(x); p.push(s); n += s.length; if (n > 1e6) ver(); }
    ver();
  }
  async function ortakIsle(t, x) {
    if (x.t === 'fark') {
      tara(); const kabul = E.uygula(iz(), N().veri(), x.k); A.son = Date.now();
      if (kabul.length) { const y = kabul.map((g) => g[0]); depo().izKoy(A.iz); if (A.k.merkez) dagit(y, t); N().uzaktan(y); }
      haber();
    } else if (x.t === 'oz') { tara(); if (x.oz === E.topluOzet(iz())) { t.ver({ t: 'esit' }); A.son = Date.now(); haber(); } else t.ver({ t: 'damgaVer' }); }
    else if (x.t === 'esit') { A.son = Date.now(); haber(); } else if (x.t === 'damgaVer') { tara(); t.ver({ t: 'damga', d: E.damgalar(iz()) }); }
    else if (x.t === 'damga') { tara(); const k = E.karsilastir(iz(), x.d); t.ver({ t: 'iste', y: k.iste }); farkVer([t], k.ver); A.son = Date.now(); haber(); }
    else if (x.t === 'iste') farkVer([t], x.y); else if (x.t === 'bak') t.ver({ t: 'oz', oz: E.topluOzet(iz()) });
    else if (x.t === 'cihazlar') { A.cihazlar = x.l; for (const [i, b] of bekleyen) if (!x.l.some((c) => c.b === b.b)) { bekleyen.delete(i); b.coz(null); } haber(); } else if (x.t === 'hal') { t.isci = x.isci; if (x.ad) t.ad = x.ad; if (A.k.merkez) listeYay(); }
  }

  // ---------- okuma yardımı: iş gönderme ----------
  const bekleyen = new Map(); let isNo = 0, isAnahtar = null;
  async function isAnahtari() { if (!isAnahtar || isAnahtar.g !== A.k.grup) isAnahtar = { g: A.k.grup, s: turet(coz64(A.k.anahtar), yazi(A.k.grup), 'is') }; return isAnahtar.s; }
  async function isYolla(b, x) {
    const v = rast(12), s = new Uint8Array(await kripto.subtle.encrypt({ name: 'AES-GCM', iv: v }, await isAnahtari(), E.paketle(x))), t = A.k.merkez ? A.hatlar.get(b) : A.hat;
    if (!t || !t.uye) return false;
    const u = new Uint8Array(5); u[0] = 1; new DataView(u.buffer).setUint32(1, A.k.merkez ? 0 : b);
    t.tel.yolla(birles(u, v, s)); return true;
  }
  // → yanıt ya da null (cihaz gitti, süre doldu)
  function sor(b, x, ms) {
    return new Promise((coz) => {
      const i = ++isNo, zm = setTimeout(() => { bekleyen.delete(i); coz(null); }, ms || 12000);
      bekleyen.set(i, { b, coz: (y) => { clearTimeout(zm); coz(y); } });
      isYolla(b, Object.assign({ i }, x)).then((o) => { if (!o && bekleyen.has(i)) { bekleyen.get(i).coz(null); bekleyen.delete(i); } }).catch((e) => { console.warn(e); bekleyen.delete(i); clearTimeout(zm); coz(null); });
    });
  }
  async function isGeldi(t, b) {
    try {
      const kim = A.k.merkez ? t.c : new DataView(b.buffer, b.byteOffset).getUint32(1), x = E.ac(new Uint8Array(await kripto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(5, 17) }, await isAnahtari(), b.subarray(17))));
      if (x.y !== undefined) { const s = bekleyen.get(x.i); if (s) { bekleyen.delete(x.i); s.coz(x.y); } return; }
      let y; try { y = x.tur === 'resim' ? await globalThis.Tara.sayfaVer(x.o, x.no) : await yardimEt(kim + ':' + x.s, x); } catch (e) { console.warn(e); y = null; }
      isYolla(kim, { i: x.i, y: y || { tip: 'hata', kod: 'YOK' } });
    } catch (e) { console.warn(e); }
  }
  // Kareyi yollamak için sıkıştırma ayrı işçide: kamera görüntüsü takılmaz
  let paketci = null;
  function paketle(r) {
    if (!paketci) { paketci = { sira: Promise.resolve(), coz: null }; paketci.w = globalThis.Tara.isciAc((x) => { const c = paketci.coz; paketci.coz = null; if (c) c(x); }, () => { const c = paketci.coz; paketci.coz = null; if (c) c({}); }); }
    return (paketci.sira = paketci.sira.then(() => new Promise((coz) => { paketci.coz = coz; paketci.w.ver({ tur: 'paketle', r, kalite: 0.8 }); })).then((x) => x.jpeg || null));
  }
  // Yardıma hazır cihazların işçileri → [{ad, kim, sor(m)}]; sor null dönerse kare burada okunur
  function yardimcilar(idler) {
    const l = []; if (!cizebilir) return l;
    for (const c of A.cihazlar) for (let s = 0; s < (c.isci || 0); s++) l.push({ ad: c.cihaz + ':' + c.b + ':' + s, kim: c.cihaz, sor: async (m) => {
      if (m.tur === 'im') return sor(c.b, { s, tur: 'im' }, 5000);
      if (m.tur === 'oku') return sor(c.b, { s, tur: 'oku', is: m.is });
      const j = await paketle(m.r); if (!j) return null;
      const y = await sor(c.b, { s, tur: 'kare', jpeg: j, once: m.once, esik: m.esik, idler: idler().map((id) => MOTOR + id) });
      return !y || y.kod === 'YOK' || y.kod === 'FORM_YOK' || y.kod === 'ISCI' ? null : y;
    } });
    return l;
  }

  // ---------- okuma yardımı: iş yapma ----------
  const cizebilir = typeof OffscreenCanvas === 'function' && typeof Worker === 'function';
  const isciSayisi = () => { const n = navigator.hardwareConcurrency || 4; return !cizebilir || A.taraniyor ? 0 : mobil() ? Math.max(1, Math.min(3, Math.floor(n / 3))) : Math.max(1, Math.min(6, n - 2)); };
  const Y = { isciler: [], yer: new Map(), son: 0, zm: 0, yapilan: 0 };
  function yardimIsci() {
    const i = { coz: null, sira: Promise.resolve(), imza: '', sahip: '' }, geldi = (x) => { const c = i.coz; i.coz = null; if (c) c(x); };
    i.w = globalThis.Tara.isciAc(geldi, () => geldi({ tip: 'hata', kod: 'ISCI' })); i.sor = (m) => new Promise((coz) => { i.coz = coz; i.w.ver(m); }); return i;
  }
  async function yardimEt(anahtar, x) {
    const TN = globalThis.Tanit, tumu = TN.tumu(), imza = tumu.map((f) => f.id).join();
    if (x.tur === 'kare' && x.idler.some((id) => !tumu.some((f) => MOTOR + f.id === id))) return { tip: 'hata', kod: 'FORM_YOK' };
    if (!Y.yer.has(anahtar)) { if (Y.isciler.length < Math.max(1, isciSayisi())) Y.isciler.push(yardimIsci()); Y.yer.set(anahtar, { i: Y.isciler[Y.yer.size % Y.isciler.length], jpeg: null }); }
    const y = Y.yer.get(anahtar), i = y.i; Y.son = Date.now(); clearTimeout(Y.zm); Y.zm = setTimeout(birakIscileri, 90000);
    const is = async () => {
      if (i.imza !== imza) { i.imza = imza; i.w.ver({ tur: 'formlar', idler: tumu.map((f) => f.id) }); for (const f of await Promise.all(tumu.map(TN.yukle))) i.w.ver({ tur: 'form', sablon: { id: f.sablon.id, ad: f.sablon.ad, w: f.sablon.w, h: f.sablon.h, alanlar: f.sablon.alanlar, qr: f.sablon.qr }, ref: { g: f.ref.g, w: f.ref.w, h: f.ref.h } }); }
      if (x.tur === 'kare') { y.jpeg = x.jpeg; i.sahip = anahtar; Y.yapilan++; return i.sor({ tur: 'kare', jpeg: x.jpeg, once: x.once, esik: x.esik, sikistir: true }); }
      if (!y.jpeg) return null;
      if (x.tur === 'im') return i.sahip === anahtar ? i.sor({ tur: 'im', sikistir: true }) : null;
      if (i.sahip !== anahtar) { await i.sor({ tur: 'kare', jpeg: y.jpeg, once: 'qr', yalniz: true }); i.sahip = anahtar; } // işçi bu arada başka telefonun karesine baktı
      return i.sor({ tur: 'oku', is: x.is, sikistir: true });
    };
    return (i.sira = i.sira.then(is, is));
  }
  function birakIscileri() { for (const i of Y.isciler) if (i.w.birak) i.w.birak(); Y.isciler = []; Y.yer.clear(); }
  // Kamera bu cihazda açılınca başkasına yardım etmez
  function taramaHali(v) { if (A.taraniyor === v) return; A.taraniyor = v; if (!A.k) return; if (A.k.merkez) { if (A.basladi) listeYay(); } else if (A.hat) A.hat.ver({ t: 'hal', isci: isciSayisi() }); }
  // Başka cihazda taranan kâğıdın resmi (o cihazda sayfa hâlâ listedeyse) → {jpeg, w, h, kutular}
  async function resimIste(o, no) {
    if (!A.cihazlar.length) return null;
    return new Promise((coz) => { let n = A.cihazlar.length; for (const c of A.cihazlar) sor(c.b, { tur: 'resim', o, no }, 2500).then((y) => { if (y && y.jpeg) coz(y); else if (!--n) coz(null); }); });
  }

  // ---------- aç, kapat ----------
  const adOner = () => { if (A.k && A.k.ad) return A.k.ad; if (mobil()) { try { return JSON.parse(mobil().agBilgi()).ad || 'Telefon'; } catch (e) { return 'Telefon'; } } const u = navigator.userAgent; return 'Bilgisayar (' + (/Windows/.test(u) ? 'Windows' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : 'Linux') + ')'; };
  const ipler = () => { try { return JSON.parse(mobil().agBilgi()).ipler || []; } catch (e) { return []; } };
  const sakla = () => depo().ekYaz('ag', A.k).catch((e) => console.warn(e));
  let kilit = null;
  // Aynı panel iki sekmede açıksa yalnız öndeki bağlanır
  function sekmeAl() {
    if (mobil() || !navigator.locks) return Promise.resolve();
    return new Promise((coz) => { navigator.locks.request('nsr-ag:' + location.pathname, { steal: true }, () => { coz(); return new Promise((b) => { kilit = b; }); }).catch((e) => { coz(); if (e && e.name === 'AbortError') { kilit = null; dur(); A.hata = 'sekme'; haber(); } }); });
  }
  async function basla() {
    if (A.basladi || A.aciliyor) return; A.aciliyor = true;
    try { if (!A.k) A.k = await depo().ekOku('ag'); } catch (e) { A.k = null; } finally { A.aciliyor = false; }
    if (!A.k) return;
    await sekmeAl(); A.basladi = true; A.hata = ''; tara();
    if (A.k.merkez) { const m = mobil(); if (!m) { A.k = null; A.basladi = false; return; } m.agKapat(); A.hatlar.clear(); const e = m.agAc(); if (e) A.hata = 'Bağlantı kapısı açılamadı (' + e + '). Uygulamayı kapatıp yeniden aç.'; haber(); } else baglan();
  }
  function dur() {
    A.basladi = false; clearTimeout(bagZm); clearTimeout(taraZm); taraZm = 0; const t = A.hat; A.hat = null; if (t) t.tel.kapat();
    if (A.k && A.k.merkez && mobil()) { mobil().agKapat(); mobil().ekranAcik(false); }
    A.hatlar.clear(); A.cihazlar = []; birakIscileri(); for (const b of bekleyen.values()) b.coz(null); bekleyen.clear();
  }
  async function merkezOl() { A.k = { grup: kimlik(10), anahtar: kod64(rast(32)), cihaz: kimlik(5), ad: adOner(), merkez: true }; await sakla(); await basla(); kodEkrani(); }
  async function ayril() {
    const ok = await N().pencere({ baslik: A.k.merkez ? 'Eşitleme kapansın mı?' : 'Bu cihaz ayrılsın mı?', govde: h('p', null, 'Kayıtlar bu cihazda olduğu gibi kalır, yalnız artık öbürleriyle eşitlenmez.' + (A.k.merkez ? ' Yeniden açarsan cihazları baştan eklemen gerekir.' : '')), tamam: A.k.merkez ? 'Kapat' : 'Ayır', tehlike: true, test: 'ag-ayril-pencere' });
    if (!ok) return; dur(); if (kilit) { kilit(); kilit = null; } A.k = null; A.iz = null; A.kod = null; A.hata = ''; await depo().ekYaz('ag', null); depo().izKoy(null); N().kayitYaz(); haber();
  }
  async function eslen(metin) {
    const k = E.kodCoz(metin); if (!k) throw new Error('Kod eksik ya da hatalı. Telefonda yazan ' + '12 harf ve rakamı aynen yaz.');
    const g = await tanis(k.ip, k.kod, 9000), veri = N().veri();
    if (A.k && A.k.grup === g.grup && !A.k.merkez) { dur(); A.k.adres = k.ip; await sakla(); await basla(); return; }
    let al = false;
    if (E.doluMu(veri) && g.dolu) {
      const sec = (v, b, a, s) => h('label', { sinif: 'kural' }, h('input', { type: 'radio', name: 'ag-bir', checked: s, 'data-test': 'ag-' + v, onchange: () => { al = v === 'al'; } }), h('span', { sinif: 'kural-metin' }, h('strong', null, b), h('span', { sinif: 'ikincil' }, a)));
      const ok = await N().pencere({ baslik: 'İki cihazda da kayıt var', tamam: 'Devam', test: 'ag-bir-pencere', govde: h('div', { sinif: 'kurallar' }, sec('birlestir', 'Birleştir', 'İkisindeki öğrenci, salon ve sınavlar bir araya gelir.', true), sec('al', g.ad + ' üzerindekini al', 'Bu cihazdaki kayıt yedek dosyası olarak iner, sonra telefondakiyle değişir.', false)) });
      if (!ok) return;
    }
    if (A.k) dur();
    if (al) { await N().yedekIndir(); const b = globalThis.Motor.bosVeri(); for (const a of E.YEREL) if (veri[a] !== undefined) b[a] = veri[a]; N().veriKoy(b); }
    A.k = { grup: g.grup, anahtar: g.anahtar, cihaz: kimlik(5), ad: adOner(), merkez: false, adres: k.ip }; A.iz = null; depo().izKoy(null);
    await sakla(); await basla(); N().bildir(g.ad + ' ile bağlandı. Kayıtlar eşitleniyor.');
  }

  // ---------- görünüm ----------
  function haber() { for (const f of A.dinle) { try { f(); } catch (e) { console.error(e); } } ozetYaz(); ciz(); }
  function ciz() { if (N() && N().yol().ekran === 'cihazlar') N().yenidenCiz(); }
  function durum() {
    if (!A.k) return { acik: false, bagli: false, metin: '' };
    const n = A.cihazlar.length, bagli = A.k.merkez ? A.basladi && !A.hata : !!A.hat;
    return { acik: true, bagli, n, merkez: A.k.merkez, metin: A.hata === 'sekme' ? 'Öbür sekmede bağlı' : A.k.merkez ? (A.hata ? 'Bağlantı açılamadı' : n ? n + ' cihaz bağlı' : 'Bağlı cihaz yok') : bagli ? n + ' cihaz bağlı' : 'Telefona bağlı değil' };
  }
  function ozetYaz() { const e = document.querySelector('#ag-durum'); if (!e) return; const d = durum(); e.hidden = !d.acik; e.textContent = d.metin; e.className = 'ag-durum' + (d.bagli && d.n ? ' bagli' : ''); }
  function qr(metin) {
    const q = globalThis.qrcode(0, 'M'); q.addData(metin); q.make(); const n = q.getModuleCount(), o = 6, c = document.createElement('canvas'); c.width = c.height = (n + 8) * o; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + 4) * o, (i + 4) * o, o, o);
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Bağlanma kodunun karekodu'); return c;
  }
  function kodEkrani(ip) { const l = ipler(); if (!l.length) { A.kod = null; N().bildir('Telefon bir ağa bağlı değil. Wi-Fi\'yı ya da kişisel erişim noktasını aç.'); ciz(); return; } kodAc(ip || l[0][1]); ciz(); }
  // Öbür telefondaki karekodu kamerayla okur
  async function qrOkut() {
    let akis; try { akis = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } }); } catch (e) { N().bildir('Kamera açılamadı. Kodu elle yaz.'); return; }
    const v = document.createElement('video'), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); v.muted = true; v.setAttribute('playsinline', ''); v.srcObject = akis; v.className = 'ag-video'; let son = null;
    const p = N().pencere({ baslik: 'Karekodu göster', govde: v, tamam: 'Vazgeç', iptal: null, test: 'ag-qr' }); v.play().catch(() => {});
    const d = v.closest('dialog'), zm = setInterval(() => {
      if (v.readyState < 2) return; const o = 640 / Math.max(v.videoWidth, v.videoHeight); c.width = Math.round(v.videoWidth * o); c.height = Math.round(v.videoHeight * o); x.drawImage(v, 0, 0, c.width, c.height);
      const q = globalThis.jsQR(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' }); if (q && /^NSR1:/.test(q.data)) { son = q.data; clearInterval(zm); d.querySelector('[data-test=pencere-tamam]').click(); }
    }, 200);
    await p; clearInterval(zm); akis.getTracks().forEach((t) => t.stop()); if (son) kodla(son);
  }
  let yazilan = '', bekliyor = false, eslemeHata = '';
  async function kodla(m) { if (bekliyor) return; bekliyor = true; eslemeHata = ''; ciz(); try { await eslen(m); yazilan = ''; A.kodYaz = false; } catch (e) { if (!e.kod) console.warn(e); eslemeHata = e.message; } bekliyor = false; ciz(); }
  function kodGirisi() {
    return h('div', null, h('div', { sinif: 'ag-kod-gir' }, h('input', { type: 'text', value: yazilan, placeholder: 'XXXX-XXXX-XXXX', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Telefondaki kod', 'data-k': 'ag-kod', 'data-test': 'ag-kod', oninput: (e) => { yazilan = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') kodla(yazilan); } }),
      h('button', { type: 'button', sinif: 'dugme ana-dugme', disabled: bekliyor, 'data-test': 'ag-baglan', onclick: () => kodla(yazilan) }, bekliyor ? 'Bağlanıyor…' : 'Bağlan'), mobil() ? h('button', { type: 'button', sinif: 'dugme', onclick: qrOkut }, 'Karekod okut') : null),
    eslemeHata ? h('p', { sinif: 'hata-yazi', role: 'alert', 'data-test': 'ag-hata' }, eslemeHata) : null);
  }
  function ekran() {
    const kok = h('section', { sinif: 'ekran dar', 'data-test': 'cihazlar' }, h('a', { sinif: 'geri', href: '#/ayarlar' }, '← Ayarlar'), h('h1', null, 'Cihazlar')), m = mobil(), d = durum();
    if (!A.k) {
      kok.append(h('p', { sinif: 'ipucu' }, 'Aynı ağdaki telefon ve bilgisayarlar tek kayıt kullanır: birinde yaptığın değişiklik öbürlerinde de görünür. Kamera tararken bağlı cihazların hepsi okumaya yardım eder.'));
      if (m) kok.append(h('div', { sinif: 'blok' }, h('h2', null, 'Bu telefonda başlat'), h('p', { sinif: 'ipucu' }, 'Öbür cihazlar bu telefona bağlanır. Bir kez açman yeter.'), h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'ag-ac', onclick: merkezOl }, 'Eşitlemeyi aç')), h('div', { sinif: 'blok' }, h('h2', null, 'Başka telefona bağlan'), kodGirisi()));
      else kok.append(h('div', { sinif: 'blok' }, h('h2', null, 'Telefona bağlan'), h('ol', { sinif: 'adimlar' }, h('li', null, 'Bu bilgisayar ile telefonu aynı Wi-Fi\'ya bağla.'), h('li', null, 'Telefonda NSR Panel uygulamasını aç: Ayarlar → Cihazlar → ', h('strong', null, 'Eşitlemeyi aç'), '.'), h('li', null, 'Telefonda çıkan kodu buraya yaz. Tarayıcı yerel ağ için izin sorarsa ', h('strong', null, 'İzin ver'), '\'e bas.')), kodGirisi()));
      return kok;
    }
    kok.append(h('p', { sinif: 'ag-hal' + (d.bagli ? ' bagli' : ''), role: 'status', 'data-test': 'ag-hal' }, A.araniyor ? 'Telefon ağda aranıyor…' : A.k.merkez ? (A.hata || (d.n ? d.metin : 'Açık, bağlı cihaz yok.')) : d.bagli ? A.hat.ad + ' telefonuna bağlı' : A.hata === 'ulasilamadi' ? 'Telefona ulaşılamıyor, arada bir yeniden deneniyor.' : A.hata === 'sekme' ? 'Panel başka sekmede de açık, orada bağlı.' : A.hata || 'Bağlanıyor…',
      d.bagli && d.n && A.son ? h('span', { sinif: 'ikincil' }, ' · son eşitleme ' + new Date(A.son).toTimeString().slice(0, 5)) : null));
    if (A.cihazlar.length) kok.append(h('div', { sinif: 'liste', 'data-test': 'ag-liste' }, A.cihazlar.map((c) => h('div', { sinif: 'satir tarama', 'data-test': 'ag-cihaz' }, h('span', { sinif: 'satir-orta' }, h('strong', null, c.ad), h('span', { sinif: 'ikincil' }, c.isci ? 'Kâğıt okumaya yardım eder' : 'Kayıtları eşitliyor'))))));
    if (A.k.merkez) {
      if (A.kod && Date.now() < A.kod.bitis) {
        const l = ipler(); if (l.length && !l.some((x) => x[1] === A.kod.ip)) kodAc(l[0][1]);
        kok.append(h('div', { sinif: 'blok ag-ekle', 'data-test': 'ag-ekle' }, h('h2', null, 'Yeni cihaz ekle'), h('p', null, 'Bilgisayarda: Ayarlar → Cihazlar, bu kodu yaz. Başka telefonda: karekodu okut.'), h('p', { sinif: 'ag-kod', 'data-test': 'ag-kod-goster' }, E.kodGoster(A.kod.kod)), qr('NSR1:' + A.kod.kod),
          l.length > 1 ? N().alan('Bağlanacak cihaz hangi ağda?', h('select', { value: A.kod.ip, onchange: (e) => kodEkrani(e.target.value) }, l.map((x) => h('option', { value: x[1] }, (/^(ap|swlan|wlan1)/.test(x[0]) ? 'Bu telefonun erişim noktası' : /^wlan/.test(x[0]) ? 'Wi-Fi' : x[0]) + ' (' + x[1] + ')')))) : null,
          h('p', { sinif: 'ikincil' }, 'Kod 10 dakika geçerli.'), h('button', { type: 'button', sinif: 'dugme', onclick: () => { A.kod = null; ciz(); } }, 'Kodu kapat')));
      } else kok.append(h('div', { sinif: 'eylemler' }, h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'ag-yeni', onclick: () => kodEkrani() }, 'Yeni cihaz ekle')));
      kok.append(h('p', { sinif: 'ipucu' }, 'Eşitleme bu telefonda NSR Panel açıkken çalışır. Kapalıyken yapılanlar açılınca kendiliğinden birleşir.'));
    } else if (!d.bagli) kok.append(h('div', { sinif: 'eylemler' }, A.hata === 'sekme' ? null : h('button', { type: 'button', sinif: 'dugme ana-dugme', onclick: () => { A.deneme = 0; baglan(); } }, 'Yeniden dene'), h('button', { type: 'button', sinif: 'dugme', disabled: !!A.araniyor, 'data-test': 'ag-ara', onclick: ara }, 'Ağda ara'), h('button', { type: 'button', sinif: 'bag', 'data-test': 'ag-kod-yaz', onclick: () => { A.kodYaz = !A.kodYaz; ciz(); } }, 'Yeni kod yaz')),
      A.kodYaz ? kodGirisi() : '', h('p', { sinif: 'ipucu' }, 'Telefonda NSR Panel açık ve aynı Wi-Fi\'da olmalı. Bu sırada çalışmaya devam edebilirsin, bağlanınca birleşir.'));
    kok.append(h('div', { sinif: 'blok' }, N().alan('Bu cihazın adı', h('input', { type: 'text', value: A.k.ad, maxlength: 40, 'data-k': 'ag-ad', 'data-test': 'ag-ad', onchange: (e) => { A.k.ad = e.target.value.trim() || adOner(); sakla(); if (A.k.merkez) listeYay(); else if (A.hat) A.hat.ver({ t: 'hal', ad: A.k.ad, isci: isciSayisi() }); } })), h('button', { type: 'button', sinif: 'dugme tehlike', 'data-test': 'ag-ayril', onclick: ayril }, A.k.merkez ? 'Eşitlemeyi kapat' : 'Bu cihazı ayır')));
    return kok;
  }
  // Pencere öne gelince hemen bağlan
  if (typeof document !== 'undefined') {
    const uyan = () => { if (document.hidden || !A.k) return; if (!A.basladi && A.hata === 'sekme') { basla(); return; } if (!A.hat && !A.k.merkez) { A.deneme = 0; baglan(); } };
    document.addEventListener('visibilitychange', uyan); globalThis.addEventListener('focus', uyan); globalThis.addEventListener('online', uyan);
  }

  globalThis.Ag = { basla, degisti, durum, ekran, ozetYaz, yardimcilar, taramaHali, resimIste, dinle: (f) => A.dinle.push(f), yapilan: () => Y.yapilan, _: A };
})();
