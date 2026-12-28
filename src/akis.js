/* Akarken okuma: kareler sıraya girer, birkaç işçi arkada okur, aynı kâğıdın kareleri birleşir. DOM yok; globalThis.Akis.
   parça: kameranın önünde duran bir kâğıt (kare göndermeye ara verilmeden). Hoca sıradakine geçse de eski parçanın kareleri okunmaya devam eder.
   yardımcı: başka cihazdaki işçi (ag.js); yanıt gelmezse kare burada okunur.
   kâğıt: karelerin birleşimi {id (form), n: kaç kare, birlesik, kr: karar, im, s: yazıldığı sayfa, tamam} */
(function () {
  'use strict';
  const L = globalThis.Kilit, SINIR = 24, KARE = 5;
  // o: {adet, isciAc(geldi, bozuldu) → {ver(m, tasi)}, formlar() → [F], kimMi(kr) → öğrenci belli mi, yaz(kagit), qr(yanit, sor, parca) → söz, kacti(parca), degisti()}
  function kur(o) {
    const isciler = [], uzaklar = [], kuyruk = [], istek = [], kagitlar = [];
    let parca = null, parcaNo = 0, imza = '', once = 'form', kapali = false, iyi = 0; // iyi: bu kamerayla ulaşılan uyum
    const F = new Map();

    // ---------- işçiler ----------
    function isciKur() {
      const i = { mesgul: false, coz: null, sure: 0 };
      const geldi = (x) => { const c = i.coz; i.coz = null; if (c) c(x); };
      i.w = o.isciAc(geldi, () => geldi({ tip: 'hata', kod: 'ISCI', ileti: '' }));
      i.sor = (m, tasi) => new Promise((coz) => { i.coz = coz; i.w.ver(m, tasi); });
      isciler.push(i); formVer(i);
    }
    function formVer(i) {
      i.w.ver({ tur: 'formlar', idler: [...F.keys()] });
      for (const [id, f] of F) i.w.ver({ tur: 'form', sablon: { id, ad: f.sablon.ad, w: f.sablon.w, h: f.sablon.h, alanlar: f.sablon.alanlar, qr: f.sablon.qr }, ref: { g: f.ref.g, w: f.ref.w, h: f.ref.h } });
    }
    async function hazirla() { // tanınan formlar değiştiyse işçilere de öğretir
      const l = await o.formlar(), im = l.map((f) => f.sablon.id).join();
      if (im !== imza) { imza = im; F.clear(); l.forEach((f) => F.set(f.sablon.id, f)); isciler.forEach(formVer); }
      while (isciler.length < o.adet) isciKur();
    }

    // ---------- sıra ----------
    const bekleyen = (p) => kuyruk.reduce((t, x) => t + (x.p === p), 0);
    const doydu = (p) => !!(p.kagit && p.kagit.tamam) || p.qrTamam;
    function yeniParca() {
      if (parca) { if (!parca.gelen) return parca; parca.acik = false; }
      return (parca = { no: ++parcaNo, acik: true, gelen: 0, islenen: 0, icerde: 0, iyi: 0, gorundu: false, kagit: null, qrTamam: false, son: 0, z: Date.now() });
    }
    function ver(r, keskin) {
      const p = parca || yeniParca();
      p.gelen++; p.son = Date.now();
      kuyruk.push({ r, keskin, p });
      if (kuyruk.length > SINIR) { // en çok karesi bekleyen kâğıdın en bulanığı düşer, hiçbir kâğıt karesiz kalmaz
        const say = new Map(); kuyruk.forEach((x) => say.set(x.p, (say.get(x.p) || 0) + 1 + (doydu(x.p) ? 9 : 0)));
        const cok = Math.max(...say.values()), l = kuyruk.filter((x) => say.get(x.p) === cok).sort((a, b) => a.keskin - b.keskin);
        kuyruk.splice(kuyruk.indexOf(l[0]), 1);
      }
      dagit();
    }
    function sec(uzak) {
      let en = null;
      for (const x of kuyruk) { if (uzak && x.yerel) continue; // önce hiç okunmamış kâğıtlar, sonra eskiler sırayla; bitmiş kâğıdın kareleri en son
        const p = x.p, puan = (doydu(p) ? 0 : 1000) + (!p.iyi && p.islenen + p.icerde < 2 ? 700 : p === parca && p.islenen + p.icerde < 2 ? 300 : 0) - Math.min(400, p.no - kuyruk[0].p.no) + Math.min(0.9, x.keskin / 100);
        if (!en || puan > en[0]) en = [puan, x];
      }
      if (en) kuyruk.splice(kuyruk.indexOf(en[1]), 1);
      return en && en[1];
    }
    function dagit() {
      if (kapali) return;
      const an = Date.now(), bos = [...isciler, ...uzaklar].filter((i) => !i.mesgul && !i.gitti && !(i.dinlen > an)).sort((a, b) => a.sure - b.sure); // hızlı olan önce
      for (const i of bos) {
        const is = i.kim ? null : istek.shift(), x = is ? null : sec(!!i.kim);
        if (!is && !x) { if (i.kim) continue; return; }
        i.mesgul = true;
        (is ? is(i) : isle(i, x)).catch((e) => console.error(e)).then(() => { i.mesgul = false; bitenler(); dagit(); });
      }
    }
    async function isle(i, x) {
      const p = x.p, t0 = Date.now(), en = x.r.w; let geri = false; p.icerde++;
      try {
        const y = await i.sor({ tur: 'kare', r: x.r, once, esik: p.kagit ? p.kagit.imNet : 0 }, i.kim ? undefined : [x.r.g.buffer]);
        if (kapali) return;
        if (!y) { geri = true; x.yerel = true; kuyruk.push(x); i.dinlen = Date.now() + 4000; setTimeout(dagit, 4050); return; } // cihaz gitti ya da formu bilmiyor: kare kaybolmaz
        const g = Date.now() - t0; i.sure = i.sure ? i.sure * 0.7 + g * 0.3 : g; if (i.kim) say.uzak++; else say.yerel++;
        p.sonuc = y.tip === 'hata' ? y : null; const kose = y.g ? y.g.kose : y.kose; if (kose && t0 >= (p.koseZ || 0)) { p.koseZ = t0; p.kose = kose.map((k) => [k[0] / en, k[1] / en]); }
        if (y.tip === 'form' && !y.g.im && !(p.kagit && p.kagit.id === y.id && ayni(p.kagit, y.g, null, true) >= 0.5)) { const r = await i.sor({ tur: 'im' }); if (kapali) return; if (r && r.im) y.g.im = r.im; } // eldekinden net değildi, resim gelmedi; ama kâğıt değişmiş
        if (y.tip === 'form') { once = 'form'; topla(p, y); } else if (y.tip === 'qr') { once = 'qr'; p.iyi++; await o.qr(y, i.sor, p); } else if (y.kod !== 'ISCI') { p.hata = y.kod; if (y.kod === 'KAYIK' || y.kod === 'KOSE_YOK') p.gorundu = true; }
      } finally { p.icerde--; if (!geri) { p.islenen++; if (!kapali) o.degisti(p); } }
    }
    const say = { yerel: 0, uzak: 0 };
    // l: [{ad, kim, sor}] başka cihazlardaki işçiler; listeden düşen elindeki işi bitirince gider
    function yardim(l) {
      for (let n = uzaklar.length - 1; n >= 0; n--) if (!l.some((x) => x.ad === uzaklar[n].ad)) { uzaklar[n].gitti = true; uzaklar.splice(n, 1); }
      for (const x of l) if (!uzaklar.some((u) => u.ad === x.ad)) uzaklar.push({ ad: x.ad, kim: x.kim, mesgul: false, sure: 0, sor: (m) => x.sor(m) });
      dagit();
    }
    // Sıraya girmeden tek resim (dosyadan): → işçinin yanıtı
    const tek = (r, yalniz) => new Promise((coz) => { istek.push(async (i) => coz(await i.sor({ tur: 'kare', r, once: 'form', yalniz, tek: true }, [r.g.buffer]))); dagit(); });

    // Dosyadaki bir sayfa: karekodluysa (yoklama, panelin optiği) hemen işlenir, değilse yayınevi formu olarak okunur → yanıt; karekodluda y.s listedeki kâğıt
    const dosya = (r, yalniz) => new Promise((coz) => { istek.push(async (i) => { let y = { tip: 'hata', kod: 'HATA' }; try { y = await i.sor({ tur: 'kare', r, once: 'qr', yalniz, tek: true }, [r.g.buffer]); if (y.tip === 'qr') { const p = {}; await o.qr(y, i.sor, p); y.s = p.qrS || null; } } finally { coz(y); } }); dagit(); });

    // ---------- aynı kâğıdın kareleri ----------
    const net = (g) => g.keskin * g.uyum * g.blok.reduce((t, v) => t + v, 0);
    const ayni = (k, g, kr, yakin) => L.ayniKagit(k.F, k.birlesik, g, kr && [k.kr.noKesin ? k.kr.no : '', kr.noKesin ? kr.no : ''], yakin);
    function bul(p, id, g, kr) {
      let en = null, bilinmez = null;
      for (const k of kagitlar) if (k.id === id) { const v = ayni(k, g, kr, k === p.kagit); if (v < 0) bilinmez = k === p.kagit || (kr.no && k.kr.no === kr.no && k.kr.ad === kr.ad) ? k : bilinmez; else if (v >= 0.5 && (!en || v > en[0])) en = [v, k]; }
      return en ? en[1] : bilinmez;
    }
    // p: parça ya da null (dosyadan). → kâğıt, boş formsa null
    function topla(p, y) {
      const f = F.get(y.id), g = y.g; if (!f) return null;
      const ilk = L.karar(f, g);
      if (ilk.isaret.length < 3 + ilk.supheli * 0.15) { if (p) { p.iyi++; p.hata = 'BOS'; } return null; }
      let k = p ? bul(p, y.id, g, ilk) : null; // dosyadan gelen her sayfa ayrı kâğıttır
      if (p) { // gevşek oturan ya da yarısı seçilmeyen kare (el, sallantı, üst üste iki kâğıt) daha iyisi varken karışmaz; hep böyle geliyorsa eldekiyle yetinilir
        const gevsek = (iyi ? g.uyum < iyi * 0.9 : g.zayif < 0.31) || ilk.supheli > 0.4 * ilk.bolumler.reduce((t, b) => t + b.soru, 0);
        if (gevsek && !(k && k.tamam) && (p.gevsek = (p.gevsek || 0) + 1) < 7) { p.gorundu = true; if (k) { p.iyi++; p.kagit = k; k.parcalar.add(p); k.son = Date.now(); } else p.hata = 'KAYIK'; return k; }
        iyi = Math.max(iyi * 0.997, g.uyum);
      }
      if (!k) kagitlar.push(k = { id: y.id, F: f, n: 0, goz: [], birlesik: null, kr: null, im: null, imNet: 0, sablon: f.sablon, s: null, tamam: false, parcalar: new Set() });
      if (p) { p.iyi++; p.kagit = k; k.parcalar.add(p); }
      k.son = Date.now();
      if (k.tamam) return k;
      k.n++; const v = net(g);
      if (g.im && v > k.imNet) { k.im = g.im; k.imNet = v; k.sablon = f.sablon; }
      g.im = null; k.goz.push(g);
      if (k.goz.length > KARE) k.goz.splice(k.goz.reduce((e, q, i) => (net(q) < net(k.goz[e]) ? i : e), 0), 1);
      k.birlesik = L.birlestir(k.goz); k.kr = L.karar(f, k.birlesik);
      const soru = k.kr.bolumler.reduce((t, b) => t + b.soru, 0), dersGor = !k.kr.eksik.some((e) => k.kr.bolumler.some((b) => b.ad === e)), kim = o.kimMi(k.kr);
      const temiz = dersGor && kim && !k.kr.supheli;
      if (p && (temiz ? k.n >= 2 : k.n >= 8 || (dersGor && kim && k.n >= (k.kr.supheli <= soru * 0.15 ? 3 : 5)))) bitir(k); // daha çok kare bir şey değiştirmiyor
      if (p && (k.s || (dersGor && kim && (k.kr.supheli <= soru * 0.25 || k.n >= 2)) || k.tamam)) { o.yaz(k); if (k.tamam) k.im = null; }
      return k;
    }
    function bitir(k) {
      k.tamam = true; k.goz = [];
      for (const p of k.parcalar) { const l = kuyruk.filter((x) => x.p === p); l.slice(0, -1).forEach((x) => kuyruk.splice(kuyruk.indexOf(x), 1)); } // son kare kalır: arada kâğıt değişmiş olabilir
    }
    // Hoca geçip gitti, bekleyen karesi de kalmadı: elde ne varsa yaz; hiç okunamadıysa haber ver
    const biten = (p) => !bekleyen(p) && !p.icerde && (!p.acik || Date.now() - p.son > 2500);
    function bitenler() {
      for (const k of kagitlar) if (!k.s && !k.atla && k.parcalar.size && [...k.parcalar].every(biten)) { k.goz = []; o.yaz(k); }
      for (const p of parcalar) if (!p.acik && biten(p)) { parcalar.delete(p); if (!p.iyi && p.gorundu && p.gelen >= 3) o.kacti(p); }
    }
    const parcalar = new Set(), yeni = () => { const p = yeniParca(); parcalar.add(p); return p; };
    // Şu an önde duran dışında okunmayı bekleyen kâğıt sayısı
    const arkada = () => { const s = new Set(); kuyruk.forEach((x) => { if (x.p !== parca && !doydu(x.p)) s.add(x.p); }); parcalar.forEach((p) => { if (p !== parca && p.icerde && !doydu(p)) s.add(p); }); return s.size; };
    return {
      hazirla, isciSay: () => isciler.length, ver, tek, dosya, turu: () => once, yardim, say, formlar: () => [...F.keys()], yardimci: () => new Set(uzaklar.map((i) => i.kim)).size, topla, yeniParca: yeni, bitenler, arkada, bekleyen, doydu, kagitlar,
      parca: () => parca || yeni(), bosta: () => !kuyruk.length && !istek.length && isciler.concat(uzaklar).every((i) => !i.mesgul),
      unut: (k) => { const i = kagitlar.indexOf(k); if (i >= 0) kagitlar.splice(i, 1); }, sifirla: () => { kuyruk.length = 0; kagitlar.length = 0; parcalar.clear(); parca = null; },
    };
  }
  // Karenin netliği: kenarların dikliği (seyrek örnek)
  function keskinlik(r) {
    const { g, w, h } = r; let t = 0, n = 0;
    for (let y = 8; y < h - 8; y += 5) for (let x = 8 + (y % 4), i = y * w + x; x < w - 8; x += 5, i += 5) { t += Math.abs(g[i] - g[i + 2]) + Math.abs(g[i] - g[i + 2 * w]); n++; }
    return t / n;
  }
  // Küçük karelerden: önümüzdeki kâğıt değişti mi, el sabit mi
  function gozcu() {
    let eski = null, calkanti = 0;
    return (kucuk) => {
      // 10×10'luk bölgelerin ortalaması: sık baskının kıpırtısı hareket sayılmasın
      const W = Math.floor(kucuk.w / 10), H = Math.floor(kucuk.h / 10), b = new Float32Array(W * H); let fark = 0;
      for (let y = 0; y < H * 10; y++) for (let x = 0, i = y * kucuk.w, k = Math.floor(y / 10) * W; x < W * 10; x++, i++) b[k + Math.floor(x / 10)] += kucuk.g[i] / 100;
      if (eski && eski.length === b.length) { for (let i = 0; i < b.length; i++) fark += Math.abs(b[i] - eski[i]); fark /= b.length; }
      eski = b;
      const buyuk = fark > 9; let degisti = false;
      if (buyuk) calkanti++; else { degisti = calkanti > 0; calkanti = 0; } // yersiz bölünme zararsız: kareler sonra yine birleşir
      return { degisti, sabit: fark < 4, hareketli: buyuk, fark };
    };
  }
  globalThis.Akis = { kur, keskinlik, gozcu };
})();
