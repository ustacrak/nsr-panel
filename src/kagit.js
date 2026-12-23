/* Kâğıt düzeni (mm): basılan kroki/optik ile kamera okuyucu aynı ölçüleri kullanır. DOM yok; globalThis.Kagit.
   Sayfa dikey A4. Altı siyah kare işaret ve QR sayesinde kâğıt fotoğraftan tanınır. */
(function () {
  'use strict';
  const EN = 210, BOY = 297;
  const ISARET = { boy: 6, merkez: [[11, 11], [199, 11], [11, 148.5], [199, 148.5], [11, 286], [199, 286]] };
  const QR = { x: 18, y: 9, boy: 21 };          // QR'ın kendisi; çevresinde en az 3 mm beyaz
  const ALAN = { x: 17, w: 176 };               // işaretlerin arasında kalan içerik
  const KROKI = { y: 55, son: 243 };
  const ONAY = { x: 188, y: 246.5, b: 5 };      // "Yoklama alındı" kutusu
  const OPTIK = { y: 57, son: 280 };
  const KITAPCIK = { x: 70, y: 50.5, ara: 7, harf: 'ABCD' };
  const NO_IZGARA = { x: 152, y: 14, dx: 6, dy: 3.75, hane: 6, r: 1.45 }; // yalnız yedek formda

  function ozet(metin) { // kısa, kararlı özet (6 hane, taban 36)
    let a = 0x811c9dc5, b = 0x1b873593;
    for (let i = 0; i < metin.length; i++) {
      const c = metin.charCodeAt(i);
      a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 2246822507) ^ (b >>> 15);
    }
    return ((a >>> 0) * 4096 + ((b >>> 0) & 4095)).toString(36).slice(-6).padStart(6, '0');
  }

  // ---------- kroki ----------
  // koltuklar: Motor.koltuklar(salon, siraBasi). Her koltuğun yeri ve "yok" kutusu.
  function kroki(salon, koltuklar) {
    const agirlik = Array.from({ length: salon.sutun }, (_, c) => {
      let m = 0;
      for (let r = 0; r < salon.satir; r++) m = Math.max(m, salon.hucreler[r * salon.sutun + c]);
      return m || 0.25;
    });
    const araX = 3, araY = salon.satir > 9 ? 1.8 : 3;
    const birim = (ALAN.w - araX * (salon.sutun - 1)) / agirlik.reduce((a, b) => a + b, 0);
    const satirBoy = Math.min(27, (KROKI.son - KROKI.y - araY * (salon.satir - 1)) / salon.satir);
    const x0 = [];
    agirlik.reduce((x, a) => { x0.push(x); return x + a * birim + araX; }, ALAN.x);
    const no = new Map(koltuklar.map((k) => [k.hucre + ':' + k.koltuk, k.yerNo]));
    const siralar = [], yerler = [];
    salon.hucreler.forEach((v, hucre) => {
      if (!v) return;
      const r = Math.floor(hucre / salon.sutun), c = hucre % salon.sutun;
      const x = x0[c], y = KROKI.y + r * (satirBoy + araY), w = agirlik[c] * birim;
      siralar.push({ hucre, x, y, w, h: satirBoy });
      for (let k = 0; k < v; k++) {
        const kw = w / v, kx = x + k * kw, yerNo = no.get(hucre + ':' + k);
        const b = Math.min(5, kw * 0.27, satirBoy * 0.25);
        yerler.push({ hucre, koltuk: k, yerNo: yerNo == null ? null : yerNo, x: kx, y, w: kw, h: satirBoy, kutu: { x: kx + kw - b - 1.4, y: y + satirBoy - b - 1.4, b } });
      }
    });
    return { siralar, yerler, satirBoy, son: KROKI.y + salon.satir * (satirBoy + araY) - araY };
  }

  // ---------- optik form ----------
  // form: {sik: 4|5, bolumler: [{ad, soru}]} → {sorular: [{bolum, no, x, y}], basliklar, adim, r} ya da null (sığmıyor)
  const SUTUN = 4;
  function optik(form) {
    const boy = OPTIK.son - OPTIK.y;
    const enUzun = Math.floor(boy / 4.35);
    const bolme = Math.max(0, ...form.bolumler.map((b) => b.soru)) + 1.2 > enUzun; // yalnız tek sütuna sığmayan bölüm bölünür
    const dene = (R) => {
      let s = 0, r = 0;
      const sorular = [], basliklar = [];
      for (let b = 0; b < form.bolumler.length; b++) {
        const n = form.bolumler[b].soru;
        if (!bolme && n + 1.2 > R) return null;
        if (r && r + n + 1.2 > R) { s++; r = 0; }
        for (let i = 0; i < n;) {
          if (s >= SUTUN) return null;
          basliklar.push({ bolum: b, s, r });
          r += 1.2;
          for (; i < n && r + 1 <= R + 1e-6; i++, r++) sorular.push({ bolum: b, no: i + 1, s, r });
          if (i < n) { s++; r = 0; }
        }
        r += 0.5;
      }
      return { sorular, basliklar };
    };
    for (let R = 20; R <= enUzun; R++) {
      const d = dene(R);
      if (!d) continue;
      const adim = Math.min(5.8, boy / R), w = ALAN.w / SUTUN, r = Math.min(1.95, adim * 0.41);
      const yer = (q) => ({ x: ALAN.x + q.s * w, y: OPTIK.y + q.r * adim });
      return {
        adim, r, sutunEn: w,
        sikX: (i) => 9.5 + i * 6.5, // sütun başından şık merkezine
        sorular: d.sorular.map((q) => Object.assign({ bolum: q.bolum, no: q.no }, yer(q))).map((q) => Object.assign(q, { y: q.y + adim / 2 })),
        basliklar: d.basliklar.map((q) => Object.assign({ bolum: q.bolum }, yer(q))),
      };
    }
    return null;
  }
  const FORMLAR = {
    TYT: { sik: 5, bolumler: [{ ad: 'Türkçe', soru: 40 }, { ad: 'Sosyal Bilimler', soru: 25 }, { ad: 'Temel Matematik', soru: 40 }, { ad: 'Fen Bilimleri', soru: 20 }] },
    AYT: { sik: 5, bolumler: [{ ad: 'Edebiyat - Sosyal 1', soru: 40 }, { ad: 'Sosyal Bilimler 2', soru: 46 }, { ad: 'Matematik', soru: 40 }, { ad: 'Fen Bilimleri', soru: 40 }] },
    YDT: { sik: 5, bolumler: [{ ad: 'Yabancı Dil', soru: 80 }] },
    LGS: { sik: 4, bolumler: [{ ad: 'Türkçe', soru: 20 }, { ad: 'İnkılap Tarihi', soru: 10 }, { ad: 'Din Kültürü', soru: 10 }, { ad: 'Yabancı Dil', soru: 10 }, { ad: 'Matematik', soru: 20 }, { ad: 'Fen Bilimleri', soru: 20 }] },
  };
  const formOzeti = (f) => ozet(f.sik + '|' + f.bolumler.map((b) => b.ad + ':' + b.soru).join('|'));

  // ---------- QR yazısı ----------
  // yoklama: NSR1:Y:oturum:salon:özet · optik: NSR1:O:oturum:formÖzeti:öğrenciNo ('-' = yedek form)
  const kodYaz = (tur, ...p) => ['NSR1', tur, ...p].join(':');
  function kodCoz(metin) {
    const p = String(metin || '').split(':');
    if (p[0] !== 'NSR1' || p.length !== 5 || p.some((x) => !x)) return null;
    if (p[1] === 'Y') return { tur: 'yoklama', oturum: p[2], salon: p[3], ozet: p[4] };
    if (p[1] === 'O') return { tur: 'optik', oturum: p[2], form: p[3], no: p[4] === '-' ? '' : p[4] };
    return null;
  }
  // Basılan oturma düzeninin özeti: kâğıt basıldıktan sonra yer değişirse okurken anlaşılır
  const oturmaOzeti = (liste) => ozet(liste.map((a) => a.hucre + '.' + a.koltuk + '.' + a.no).sort().join('|'));

  globalThis.Kagit = { EN, BOY, ISARET, QR, ALAN, KROKI, ONAY, OPTIK, KITAPCIK, NO_IZGARA, FORMLAR, kroki, optik, formOzeti, oturmaOzeti, ozet, kodYaz, kodCoz };
})();
