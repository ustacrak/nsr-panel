/* Baştan tanınan yayınevi formları: tanıtmaya gerek yok. Resim değil, yalnız ölçü (1200 × 1700'lük düz A4). globalThis.Hazir.
   blok: [tür, ad, satır, sütun, x0, y0, x1, y1] ilk ve son yuvarlağın merkezi · koyu: [x0, y0, x1, y1, gri] basılı koyu yerler */
(function () {
  'use strict';
  const PRONET = {
    id: 'hazir-pronet-yks1', ad: 'ProNET YKS-1', w: 1200, h: 1700, r: 9.3,
    blok: [
      ['no', 'no', 10, 7, 317, 164, 470, 395], ['kitapcik', 'kitapcik', 1, 4, 293, 471, 445, 471], ['oturum', 'oturum', 1, 2, 648, 471, 750, 471],
      ['alan', 'alan', 1, 4, 927, 470, 1082, 469], ['tc', 'tc', 10, 11, 41, 574, 294, 801], ['sinif', 'sinif', 5, 1, 345, 574, 345, 675], ['sube', 'sube', 10, 2, 370, 574, 395, 801],
      ['grup', 'grup', 10, 3, 420, 574, 471, 801], ['ad', 'ad', 29, 18, 41, 901, 471, 1605],
      ['cevap', 'Türkçe', 40, 5, 547, 624, 649, 1605], ['cevap', 'Sosyal Bilimler', 40, 5, 699, 623, 801, 1606], ['cevap', 'Temel Matematik', 40, 5, 852, 622, 953, 1609], ['cevap', 'Fen Bilimleri', 40, 5, 1004, 621, 1107, 1613],
    ],
    koyu: [
      [8, 68, 1192, 75, 120], [8, 1640, 1192, 1646, 120], [8, 68, 14, 1646, 120], [1186, 68, 1192, 1646, 120],
      [27, 96, 171, 241, 110], [306, 94, 483, 123, 150], [511, 94, 1122, 148, 150], [513, 358, 604, 405, 150], [25, 447, 255, 488, 150], [511, 447, 595, 498, 150], [818, 447, 898, 497, 150],
      [27, 502, 306, 531, 150], [332, 502, 409, 531, 150], [411, 502, 484, 531, 150], [489, 502, 509, 603, 150], [24, 828, 484, 858, 150],
      [511, 502, 663, 551, 150], [666, 502, 815, 551, 150], [818, 502, 965, 551, 150], [968, 502, 1121, 551, 150], [511, 555, 663, 603, 150], [666, 555, 815, 603, 150], [818, 555, 965, 603, 150], [968, 555, 1121, 603, 150],
    ],
    serit: [1144, 1168, 157, 1609, 58, 10], // sağdaki siyah okuma çizgileri: x0, x1, ilk y, son y, sayı, boy
  };
  function kur(t) {
    const g = new Uint8Array(t.w * t.h).fill(255), dik = (x0, y0, x1, y1, v) => { for (let y = Math.round(y0); y < y1; y++) g.fill(v, y * t.w + Math.round(x0), y * t.w + Math.round(x1)); };
    t.koyu.forEach((k) => dik(...k));
    const [a, b, c, d, n, e] = t.serit; for (let i = 0; i < n; i++) { const y = c + (d - c) * i / (n - 1); dik(a, y - e / 2, b, y + e / 2, 25); }
    const alanlar = t.blok.map(([tur, ad, satir, sutun, x0, y0, x1, y1]) => ({ tur, ad, satir, sutun, x0, y0, x1, y1, r: t.r, rw: t.r, rh: t.r, ilk: 0 }));
    for (const z of alanlar) for (let i = 0; i < z.satir; i++) for (let j = 0; j < z.sutun; j++) {
      const [x, y] = globalThis.Sablon.merkez(z, i, j), R = Math.ceil(t.r) + 2;
      for (let q = -R; q <= R; q++) for (let p = -R; p <= R; p++) { const X = Math.round(x) + p, Y = Math.round(y) + q, u = Math.abs(Math.hypot(X - x, Y - y) - t.r); if (u < 1.3) g[Y * t.w + X] = Math.min(g[Y * t.w + X], u < 0.8 ? 165 : 210); }
    }
    return { sablon: { id: t.id, ad: t.ad, w: t.w, h: t.h, alanlar, hazir: true }, ref: { g, w: t.w, h: t.h } };
  }
  let l = null;
  globalThis.Hazir = { liste: () => l || (l = [PRONET].map(kur)) };
})();
