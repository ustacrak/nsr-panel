/* Okuma işçisi: kamera karelerini ayrı iş parçacığında okur, görüntü donmaz. Kaynağı sayfadaki "kod-okuma" ve "kod-qr" betikleridir.
   Birkaç işçi aynı anda çalışır (akis.js). İşçi açılamazsa (IsciKur) aynı kod ana iş parçacığında çalışır.
   gelen: {tur: 'form', sablon, ref} | {tur: 'formlar', idler} | {tur: 'kare', r: gri {g, w, h}, once: 'form'|'qr', yalniz} | {tur: 'oku', is} | {tur: 'incele', resim (gri)} | {tur: 'paketle', r, kalite}
   Başka cihaza yardım (ag.js): kare 'jpeg' olarak gelir, sikistir verilirse yanıttaki resimler de JPEG döner.
   giden: {tip: 'form', id, g: Kilit gözlemi} | {tip: 'qr', kod, kose} | {tip: 'okuma', okuma, duz} | {tip: 'bolge', im, bolumler: [alan], r} | {tip: 'hata', kod, ileti, puan} */
(function () {
  'use strict';
  const O = globalThis.Okuyucu, S = globalThis.Sablon, K = globalThis.Kagit, L = globalThis.Kilit;
  const DUZ = [1240, 1754];
  function kur(gonder) {
    const F = new Map(); let son = null;
    // Tanınan formlardan hangisi: en çok benzeyenden başlayarak yerleştirilir
    function form(r) {
      const l = [...F].map(([id, f]) => ({ id, f, yer: S.ilkYer(f, r) })).filter((x) => x.yer.length && x.yer[0].puan > 0.2).sort((a, b) => b.yer[0].puan - a.yer[0].puan);
      let en = { tip: 'hata', kod: 'FORM_YENI', ileti: '', puan: l.length ? l[0].yer[0].puan : 0 };
      for (const x of l.slice(0, 3)) {
        const g = L.kilitle(x.f, r, x.yer);
        if (!g.neden) return { tip: 'form', id: x.id, g };
        if (en.kod !== 'KAYIK') en = { tip: 'hata', kod: g.neden, ileti: '', puan: x.yer[0].puan };
      }
      return en;
    }
    function qr(r) {
      try {
        const k = O.bul(r, { boylar: [1400, 1000] });
        son = { k, r };
        return { tip: 'qr', kod: k.kod, kose: [[0, 0], [K.EN, 0], [K.EN, K.BOY], [0, K.BOY]].map(([x, y]) => k.yer(x, y)) };
      } catch (e) { return { tip: 'hata', kod: e.kod || 'HATA', ileti: String(e.message || e) }; }
    }
    const tasi = (x) => (x.tip === 'form' ? [x.g.im.g.buffer, ...x.g.net.map((v) => v.buffer), ...x.g.halka.map((v) => v.buffer)] : []);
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
      if (m.tur === 'im') { gonder({ tip: 'im', im: sonIm && await paketIm(sonIm) }); return; }
      if (m.tur === 'kare') m.r = await gri(m.jpeg);
      let x = null; isle(m, (y) => { x = y; });
      if (x.tip === 'form') { const g = x.g, im = g.keskin * g.blok.reduce((t, v) => t + v, 0) > (m.esik || 0) ? await paketIm(g.im) : null; sonIm = g.im; // eldeki resim daha netse yollama
        x = { tip: 'form', id: x.id, g: { net: g.net, halka: g.halka, blok: g.blok, keskin: g.keskin, im } }; }
      else if (x.tip === 'okuma') { const d = x.duz.data; x.duz = { w: x.duz.w, h: x.duz.h, jpeg: await jpegYap(d instanceof Uint8ClampedArray ? d : new Uint8ClampedArray(d.buffer, d.byteOffset, d.length), x.duz.w, x.duz.h, 0.82) }; }
      gonder(x);
    }
    return (m) => {
      if (m.jpeg || m.sikistir || m.tur === 'paketle') agli(m).catch((e) => gonder({ tip: 'hata', kod: 'YOK', ileti: String(e.message || e) })); else isle(m, gonder);
    };
    function isle(m, gonder) {
      try {
        if (m.tur === 'incele') {
          const B = globalThis.Bolge, x = B.incele(S.hazirla(m.resim)), l = x.bolumler.map(B.alan);
          l.forEach((a) => { if (a.satir === 10) a.ilk = B.ilkRakam(x.im, a); });
          gonder({ tip: 'bolge', im: x.im, bolumler: l, r: x.r, duz: !!x.donusum });
        } else if (m.tur === 'form') { const f = S.yukle(m.sablon, m.ref); L.hazirla(f); F.set(m.sablon.id, f); } else if (m.tur === 'formlar') { for (const id of [...F.keys()]) if (!m.idler.includes(id)) F.delete(id); } else if (m.tur === 'kare') {
          son = null;
          let x = null;
          for (const t of m.yalniz ? [m.once] : m.once === 'qr' ? ['qr', 'form'] : ['form', 'qr']) {
            const y = t === 'qr' ? qr(m.r) : form(m.r);
            if (y.tip !== 'hata') { x = y; break; }
            // tanıdığı form ama bulanık: karekod aramaya vakit harcama, sıradaki kareye geç
            if (!x || y.kod === 'KAYIK' || y.kod === 'KOSE_YOK') x = y;
            if (t === 'form' && y.kod === 'KAYIK' && y.puan > 0.5) break;
          }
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
