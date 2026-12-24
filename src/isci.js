/* Okuma işçisi: kamera karelerini ayrı iş parçacığında okur, görüntü donmaz. Kaynağı sayfadaki "kod-okuma" ve "kod-qr" betikleridir.
   İşçi açılamazsa (IsciKur) aynı kod ana iş parçacığında çalışır.
   gelen: {tur: 'form', sablon, ref} | {tur: 'formlar', idler} | {tur: 'kare', resim, hedef, once} | {tur: 'oku', is}
   giden: {tip: 'qr', kod, kose} | {tip: 'form', id, o, im, kose} | {tip: 'okuma', okuma, duz} | {tip: 'hata', kod, ileti} */
(function () {
  'use strict';
  const O = globalThis.Okuyucu, S = globalThis.Sablon, K = globalThis.Kagit;
  const DUZ = [1240, 1754];
  function kur(gonder) {
    const F = new Map(); let son = null;
    return (m) => {
      try {
        if (m.tur === 'form') F.set(m.sablon.id, S.yukle(m.sablon, m.ref));
        else if (m.tur === 'formlar') { for (const id of [...F.keys()]) if (!m.idler.includes(id)) F.delete(id); } else if (m.tur === 'kare') {
          const r = O.griYap(m.resim);
          son = null;
          if (m.hedef) {
            let en = null;
            for (const [id, f] of [...F].sort((a, b) => (b[0] === m.once) - (a[0] === m.once))) {
              const kaba = S.kabaca(f, r);
              if (kaba.puan > 0.2 && (!en || kaba.puan > en.kaba.puan)) en = { id, f, kaba };
              if (en && en.id === m.once && en.kaba.puan > 0.4) break;
            }
            if (!en) { gonder({ tip: 'hata', kod: 'FORM_YENI', ileti: 'Bu formu tanımıyorum.' }); return; }
            const k = S.hizala(en.f, r, en.kaba), o = S.oku(en.f, k), w = k.im.w, h = k.im.h;
            gonder({ tip: 'form', id: en.id, o, im: k.im, kose: [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => S.H(k.m, x, y)) });
          } else {
            const k = O.bul(r, { boylar: [1400, 1000] });
            son = { k, resim: m.resim };
            gonder({ tip: 'qr', kod: k.kod, kose: [[0, 0], [K.EN, 0], [K.EN, K.BOY], [0, K.BOY]].map(([x, y]) => k.yer(x, y)) });
          }
        } else if (m.tur === 'oku' && son) {
          const { k, resim } = son, i = m.is;
          const okuma = !i ? null : i.tur === 'yoklama' ? O.yoklamaOku(k, i.salon, i.koltuklar) : O.optikOku(k, i.form, i.yedek);
          gonder({ tip: 'okuma', okuma, duz: { data: O.duzlestir(k, resim, DUZ[0], DUZ[1]), w: DUZ[0], h: DUZ[1] } });
        }
      } catch (e) { gonder({ tip: 'hata', kod: e.kod || 'HATA', ileti: String(e.message || e) }); }
    };
  }
  globalThis.IsciKur = kur;
  if (typeof document === 'undefined') { const f = kur((x) => globalThis.postMessage(x)); globalThis.onmessage = (e) => f(e.data); }
})();
