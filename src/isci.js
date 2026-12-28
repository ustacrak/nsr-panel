/* Okuma işçisi: kamera karelerini ayrı iş parçacığında okur, görüntü donmaz. Kaynağı sayfadaki "kod-okuma" ve "kod-qr" betikleridir.
   Birkaç işçi aynı anda çalışır (akis.js). İşçi açılamazsa (IsciKur) aynı kod ana iş parçacığında çalışır.
   gelen: {tur: 'form', sablon, ref} | {tur: 'formlar', idler} | {tur: 'kare', r: gri {g, w, h}, once: 'form'|'qr', yalniz, tek} | {tur: 'oku', is} | {tur: 'incele', resim (gri)} | {tur: 'paketle', r, kalite}
   Başka cihaza yardım (ag.js): kare 'jpeg' olarak gelir, sikistir verilirse yanıttaki resimler de JPEG döner.
   giden: {tip: 'form', id, g: Kilit gözlemi} | {tip: 'qr', kod, kose} | {tip: 'okuma', okuma, duz} | {tip: 'bolge', im, bolumler: [alan], r, qr: {kalip, yer} | null} | {tip: 'hata', kod, ileti, puan} */
(function () {
  'use strict';
  const O = globalThis.Okuyucu, S = globalThis.Sablon, K = globalThis.Kagit, L = globalThis.Kilit, Y = globalThis.YayinQr;
  const DUZ = [1240, 1754];
  // Dosyadan gelen sayfanın ikinci karesi yok: aynı sayfa dört ayrı incelikte okunup birleştirilir [küçültme, yumuşatma]. Tek okumada
  // formun bir bölümü bir sıra kayık oturabiliyor; ötekiler bunu ezer. Siyah-beyaz (1 bit) taramada gri ton yoktur, kenarlar tırtıklıdır: yumuşatılır.
  // Okumalar bir bölümde birbirini tutmazsa ikinci dörtlü de denenir; yine tutmazsa o bölüm "net okunamadı" sayılır.
  const INCELIK = [[1, 0], [1.6, 0], [1.3, 0], [2, 0], [1, 1], [1.15, 0], [1.8, 0], [1.45, 1]], YUMUSAK = [[1.6, 1], [1, 4], [2, 1], [1.6, 2], [1.3, 2], [1, 2], [1.8, 2], [1, 6]];
  function ikiTonlu(r) { let koyu = 0, ara = 0; for (let i = 0; i < r.g.length; i += 7) { const v = r.g[i]; if (v < 235) { koyu++; if (v > 45) ara++; } } return koyu > 200 && ara < koyu * 0.68; } // ölçülen: 1 bit 0,45–0,58 (küçültülünce kenarlar grileşir), gri/renkli 0,85+
  function yumusat(r, kez) {
    for (; kez > 0; kez--) {
      const q = r.g, w = r.w, g = new Uint8Array(q.length).fill(255);
      for (let y = 1; y < r.h - 1; y++) for (let i = y * w + 1, s = i + w - 2; i < s; i++) g[i] = (q[i - w - 1] + q[i - w] + q[i - w + 1] + q[i - 1] + q[i] + q[i + 1] + q[i + w - 1] + q[i + w] + q[i + w + 1]) / 9;
      r = { g, w, h: r.h };
    }
    return r;
  }
  function kur(gonder) {
    const F = new Map(); let son = null;
    let sonSayfa = null; // taranmış yığında kâğıtlar hep aynı yere düşer: önceki sayfanın yeri baştan aramayı atlatır
    let iz = null, iyi = 0; // son okunan formun yeri: sıradaki karede kâğıt büyük olasılıkla oradadır. iyi: bu ışıkta ulaşılan uyum
    // Yayınevi karekodu: form henüz belli değilken karede aranır, uyan formlar önce denenir (ipucu; desen uymazsa hepsine dönülür). qrIp: bu kâğıt için adaylar (form oturunca silinir), qrBekle: panelin kendi kâğıdı görülünce atlanacak kare sayısı
    let qrIp = null, qrBekle = 0;
    const KAMERA_QR = 1250; // kamerada karekod penceresinin en uzun kenarı: karekodun modülü en az ~3 piksel kalmalı (küçültme okumayı bozuyor); 1500'lük karede pencere zaten bu kadar
    function qrAday(r, tek) {
      const l = [...F].map(([id, f]) => ({ id, qr: f.sablon.qr })).filter((x) => x.qr);
      if (!l.length) return null;
      if (!tek) { if (qrIp) return qrIp; if (qrBekle > 0) { qrBekle--; return null; } }
      const q = Y.bul(r, { boy: tek ? 1600 : KAMERA_QR, en: tek ? 4 : 2, yerler: [...F.values()].filter((f) => f.sablon.qr && f.sablon.qr.yer).map((f) => { const y = f.sablon.qr.yer; return [(y[0] + y[2]) / 2 / f.sablon.w, (y[1] + y[3]) / 2 / f.sablon.h]; }) }), a = q && !q.panel ? Y.adaylar(l, q.metin) : [];
      qrIp = a.length ? a : null; if (q && q.panel) qrBekle = 4; // panelin kendi kâğıdı: birkaç kare boyunca yayınevi karekodu aranmaz
      return qrIp;
    }
    // Tanınan formlardan hangisi: önce son görülen yer, tutmazsa ya da gevşek oturduysa baştan arama. esik: eldeki resim daha netse resim çıkarılmaz.
    // tek: arkası gelmeyecek fotoğraf; acele edilmez, bütün varsayımlar denenir
    function form(r, esik, tek) {
      if (tek) iz = null;
      if (tek) return sayfa(r);
      const ver = (id, g) => {
        iz = { id, w: r.w, yer: g.yer }; qrIp = null; iyi = Math.max(iyi * 0.997, g.uyum); son = null; sonIm = g.im;
        g.im = g.keskin * g.uyum * g.blok.reduce((t, v) => t + v, 0) > (esik || 0) ? sonIm() : null; return { tip: 'form', id, g };
      };
      let en = null, red = { tip: 'hata', kod: 'FORM_YENI', ileti: '', puan: 0 };
      if (iz && F.has(iz.id) && iz.w === r.w) { const g = L.kilitle(F.get(iz.id), r, { onceki: [iz.yer], yalniz: true }); if (!g.neden) { if (g.uyum > iyi * 0.93) return ver(iz.id, g); en = [iz.id, g]; } }
      if (iz && F.has(iz.id) && iz.w === r.w) { // kâğıt değişti ama telefon yerinde: aynı yön ve boyda ara
        const f = F.get(iz.id), g = L.kilitle(f, r, { aday: globalThis.Oturt.adaylar(f, r, iz.yer), hak: 1 });
        if (!g.neden) { if (!en || g.uyum > en[1].uyum) en = [iz.id, g]; }
        if (en) return ver(...en);
      }
      const ip = qrAday(r, false);
      const dene = (xs) => { // adayı olan formlardan en iyi ikisi; oturum sağlamsa true (daha fazla bakılmaz)
        const l = xs.map(([id, f]) => ({ id, f, aday: globalThis.Oturt.adaylar(f, r) })).filter((x) => x.aday.length).sort((a, b) => b.aday[0].puan - a.aday[0].puan);
        for (const x of l.slice(0, 2)) {
          const g = L.kilitle(x.f, r, { aday: x.aday, hak: 3 });
          if (!g.neden) { if (!en || g.uyum > en[1].uyum) en = [x.id, g]; if (g.zayif > globalThis.Oturt.SAGLAM) return true; continue; }
          if (g.puan > red.puan) red = { tip: 'hata', kod: g.neden, ileti: '', puan: g.puan };
        }
        return false;
      };
      if (!(ip && dene(ip.map((id) => [id, F.get(id)]).filter((x) => x[1]))) ) dene(ip ? [...F].filter(([id]) => !ip.includes(id)) : [...F]);
      if (!en && [...F.values()].some((f) => f.sablon.qr)) iz = null; // kâğıt gitti: sıradaki kâğıt karekoduyla yeniden aranır (düzeni aynı iki form eski izde karışırdı)
      return en ? ver(...en) : red;
    }
    function sayfa(r) {
      const l = [], red = { tip: 'hata', kod: 'FORM_YENI', ileti: '', puan: 0 }; let id = null, enIyi = null;
      let deneme = 0;
      const ip = qrAday(r, true); qrIp = null;
      for (const [k, n] of ikiTonlu(r) ? YUMUSAK : INCELIK) {
        if (deneme === 2 && l.length === 2 && l.every((g) => g.zayif > F.get(id).oturt.iyi * 0.98) && L.tutar(l[0], l[1])) break; // ikisi de sapasağlam ve aynı şeyi okudu
        if (deneme++ === 4) { if (!l.length) break; if (!L.uzlastir(l).zayifBolum.length) break; }
        const q = yumusat(k > 1 ? S.kucult(r, k) : r, n), oran = r.w / q.w; let en = null;
        if (sonSayfa && F.has(sonSayfa.id) && (id ? id === sonSayfa.id : !ip || ip.includes(sonSayfa.id)) && Math.abs(sonSayfa.w - r.w) < 12 && Math.abs(sonSayfa.h - r.h) < 12) {
          const f = F.get(sonSayfa.id), g = L.kilitle(f, q, { onceki: [Object.assign({}, sonSayfa.yer, { m: sonSayfa.yer.m.map((v) => v / oran) })], yalniz: true });
          if (!g.neden && g.zayif > f.oturt.iyi * 0.9) en = [sonSayfa.id, g];
        }
        const dene = (xs) => { for (const [no, f] of xs) { const g = L.kilitle(f, q, { aday: globalThis.Oturt.adaylar(f, q, null, true) }); if (g.neden) { if (g.puan > red.puan) { red.kod = g.neden; red.puan = g.puan; } } else if (!en || g.uyum > en[1].uyum) en = [no, g]; } };
        if (en) { /* önceki sayfanın yerine sağlam oturdu */ } else if (id) dene([[id, F.get(id)]]); else { // karekodun işaret ettiği formlar önce; oturuş sağlam değilse (ya da hiç oturmadıysa) kalanlar da denenir
          if (ip) dene(ip.map((n) => [n, F.get(n)]).filter((x) => x[1]));
          if (!en || !ip || en[1].zayif <= globalThis.Oturt.SAGLAM) dene(ip ? [...F].filter(([n]) => !ip.includes(n)) : [...F]);
        }
        if (!en) continue;
        id = en[0]; if (!enIyi || en[1].uyum > enIyi.uyum) enIyi = { uyum: en[1].uyum, yer: Object.assign({}, en[1].yer, { m: Array.from(en[1].yer.m, (v) => v * oran) }) }; en[1].kose = en[1].kose.map(([x, y]) => [x * oran, y * oran]); l.push(en[1]);
      }
      if (!l.length) return red;
      const g = L.uzlastir(l); if (l.length === 2 && deneme === 2) g.zayifBolum = [];
      for (const n of g.zayifBolum) { g.blok[n] = Math.min(g.blok[n], 0.5); g.halka[n] = new Float32Array(g.halka[n].length); } // görülmemiş sayılır: her sorusu "kontrol et"
      sonSayfa = { id, yer: enIyi.yer, w: r.w, h: r.h };
      son = null; sonIm = g.im; g.im = sonIm(); return { tip: 'form', id, g };
    }
    function qr(r, boylar) {
      try {
        const k = O.bul(r, { boylar: boylar || [1400, 1000] });
        son = { k, r };
        return { tip: 'qr', kod: k.kod, kose: [[0, 0], [K.EN, 0], [K.EN, K.BOY], [0, K.BOY]].map(([x, y]) => k.yer(x, y)) };
      } catch (e) { return { tip: 'hata', kod: e.kod || 'HATA', ileti: String(e.message || e), kagit: e.kagit }; }
    }
    const tasi = (x) => (x.tip === 'form' ? [...(x.g.im ? [x.g.im.g.buffer] : []), ...x.g.net.map((v) => v.buffer), ...x.g.halka.map((v) => v.buffer)] : []);
    // ---------- ağdan gelen ve ağa giden resim ----------
    async function gri(jpeg) {
      const b = await createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' })), c = new OffscreenCanvas(b.width, b.height), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0); b.close();
      const d = x.getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 151 + d[i + 2] * 28) >> 8;
      return { g, w: c.width, h: c.height };
    }
    async function jpegYap(rgba, w, h, kalite) { const c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0); return new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: kalite })).arrayBuffer()); }
    function rgba(r) { const d = new Uint8ClampedArray(r.g.length * 4); for (let i = 0, j = 0; j < r.g.length; i += 4, j++) { d[i] = d[i + 1] = d[i + 2] = r.g[j]; d[i + 3] = 255; } return d; }
    let sonIm = null; const paketIm = async (im) => ({ w: im.w, h: im.h, jpeg: await jpegYap(rgba(im), im.w, im.h, 0.75) });
    async function agli(m) {
      if (m.tur === 'paketle') { gonder({ tip: 'paket', jpeg: await jpegYap(rgba(m.r), m.r.w, m.r.h, m.kalite) }); return; }
      if (m.tur === 'kare') m.r = await gri(m.jpeg);
      let x = null; isle(m, (y) => { x = y; });
      if (x.tip === 'form') { const g = x.g; x = { tip: 'form', id: x.id, g: { net: g.net, halka: g.halka, blok: g.blok, keskin: g.keskin, uyum: g.uyum, zayif: g.zayif, kose: g.kose, im: g.im && await paketIm(g.im) } }; }
      else if (x.tip === 'okuma') { const d = x.duz.data; x.duz = { w: x.duz.w, h: x.duz.h, jpeg: await jpegYap(d instanceof Uint8ClampedArray ? d : new Uint8ClampedArray(d.buffer, d.byteOffset, d.length), x.duz.w, x.duz.h, 0.82) }; }
      gonder(x);
    }
    return (m) => {
      if (m.tur === 'im') { const im = sonIm && sonIm(); if (m.sikistir && im) paketIm(im).then((i) => gonder({ tip: 'im', im: i })); else gonder({ tip: 'im', im }); } else if (m.jpeg || m.sikistir || m.tur === 'paketle') agli(m).catch((e) => gonder({ tip: 'hata', kod: 'YOK', ileti: String(e.message || e) })); else isle(m, gonder);
    };
    function isle(m, gonder) {
      try {
        if (m.tur === 'incele') {
          const B = globalThis.Bolge, x = B.incele(S.hazirla(m.resim)), l = x.bolumler.map(B.alan);
          l.forEach((a) => { if (a.satir === 10) a.ilk = B.ilkRakam(x.im, a); });
          let qr = null; try { const d = Y.bul(x.im, { boy: 1800, tam: true }), q = d || Y.bul(m.resim, { boy: 2400 }); qr = q && !q.panel ? Y.kayit({ metin: q.metin, yer: d ? q.yer : null }) : null; } catch (_) { /* karekod olmasa da form tanınır */ } // tanıtma tek seferlik: küçültmeden aranır. yer: yalnız düzleştirilmiş resimde bulunduysa (fotoğraf pikselinin formda anlamı yok)
          gonder({ tip: 'bolge', im: x.im, bolumler: l, r: x.r, duz: !!x.donusum, qr });
        } else if (m.tur === 'form') { const f = S.yukle(m.sablon, m.ref); L.hazirla(f); F.set(m.sablon.id, f); } else if (m.tur === 'formlar') { for (const id of [...F.keys()]) if (!m.idler.includes(id)) F.delete(id); } else if (m.tur === 'kare') {
          son = null;
          let x = null;
          for (const t of m.yalniz ? [m.once] : m.once === 'qr' ? ['qr', 'form'] : ['form', 'qr']) {
            const y = t === 'qr' ? qr(m.r) : form(m.r, m.esik, m.tek);
            if (y.tip !== 'hata') { x = y; break; }
            // tanıdığı form ama bulanık: karekod aramaya vakit harcama, sıradaki kareye geç
            if (!x || y.kod === 'KAYIK' || y.kod === 'KOSE_YOK') x = y;
            if (t === 'qr' && m.tek && y.kod === 'KOSE_YOK') break; // karekodu okundu: panelin kendi kâğıdı
            if (t === 'form' && y.kod === 'KAYIK') break;
          }
          if (m.tek && x.tip === 'hata' && x.kod !== 'KOSE_YOK') { const y = qr(m.r, [2200, 3000]); if (y.tip === 'qr' || y.kod === 'KOSE_YOK') x = y; } // ince basılmış karekod
          gonder(x, tasi(x));
        } else if (m.tur === 'oku') {
          if (!son) { gonder({ tip: 'hata', kod: 'HATA', ileti: 'Kare yok.' }); return; }
          const { k, r } = son, i = m.is;
          const okuma = !i ? null : i.tur === 'yoklama' ? O.yoklamaOku(k, i.salon, i.koltuklar) : O.optikOku(k, i.form, i.yedek);
          gonder({ tip: 'okuma', okuma, duz: { data: O.duzlestir(k, r, DUZ[0], DUZ[1]), w: DUZ[0], h: DUZ[1] } });
        }
      } catch (e) { gonder({ tip: 'hata', kod: e.kod || 'HATA', ileti: String(e.message || e) }); }
    }
  }
  globalThis.IsciKur = kur;
  if (typeof document === 'undefined' && typeof globalThis.postMessage === 'function' && typeof process === 'undefined') { const f = kur((x, t) => globalThis.postMessage(x, t || [])); globalThis.onmessage = (e) => f(e.data); }
})();
