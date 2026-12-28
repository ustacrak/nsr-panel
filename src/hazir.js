/* Baştan tanınan yayınevi formları: tanıtmaya gerek yok (güncellemeyle gelenler: formlar.js). Resim değil, yalnız ölçü (1200 × 1700'lük düz A4). globalThis.Hazir.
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
    // ince çizgiler [x0, y0, x1, y1] ve yazıların kapladığı yer (gri leke): sayfayı bir sıra kaymadan oturtan ayrıntılar
    cizgi: [
      [511, 153, 1119, 153], [511, 343, 1119, 343], [511, 153, 511, 343], [1119, 153, 1119, 343], [604, 353, 877, 353], [604, 402, 877, 402], [764, 353, 764, 402], [877, 353, 877, 402],
      [255, 447, 484, 447], [255, 488, 484, 488], [484, 447, 484, 488], [595, 444, 812, 444], [595, 497, 812, 497], [698, 444, 698, 497], [812, 444, 812, 497], [898, 443, 1120, 443], [898, 496, 1120, 496], [950, 443, 950, 496], [1004, 443, 1004, 496], [1056, 443, 1056, 496], [1120, 443, 1120, 496],
      [306, 123, 306, 407], [483, 123, 483, 407], [306, 407, 483, 407], [25, 531, 25, 814], [306, 531, 306, 814], [25, 814, 306, 814], [331, 531, 331, 814], [408, 531, 408, 814], [484, 531, 484, 814], [331, 814, 484, 814], [331, 688, 357, 688], [357, 688, 357, 814],
      [25, 858, 25, 1618], [484, 858, 484, 1618], [25, 1618, 484, 1618], [511, 603, 511, 1626], [534, 603, 534, 1626], [663, 603, 663, 1626], [686, 603, 686, 1626], [815, 603, 815, 1626], [838, 603, 838, 1626], [967, 603, 967, 1626], [990, 603, 990, 1626], [1120, 603, 1120, 1626], [511, 1626, 1120, 1626],
    ],
    leke: [[522, 181, 638, 194], [522, 216, 632, 229], [524, 254, 634, 267], [524, 290, 634, 302], [527, 324, 634, 335], [628, 358, 734, 371], [770, 358, 874, 371], [610, 383, 752, 397], [901, 359, 1124, 372], [906, 379, 1118, 392], [343, 412, 450, 422], [317, 428, 474, 439], [622, 480, 680, 489], [722, 480, 780, 489], [905, 478, 1092, 488]],
    serit: [1144, 1168, 157, 1609, 58, 10], // sağdaki siyah okuma çizgileri: x0, x1, ilk y, son y, sayı, boy
  };
  function kur(t) {
    const g = new Uint8Array(t.w * t.h).fill(255), dik = (x0, y0, x1, y1, v) => { for (let y = Math.round(y0); y < y1; y++) g.fill(v, y * t.w + Math.round(x0), y * t.w + Math.round(x1)); };
    const cek = (x0, y0, x1, y1, v) => { for (let y = Math.round(y0); y < y1; y++) for (let x = Math.round(x0); x < x1; x++) if (g[y * t.w + x] > v) g[y * t.w + x] = v; };
    for (const [tur, , N, M, x0, y0, x1, y1] of t.blok) { // satır ve sütun gölgeleri, soru numaraları
      const px = M > 1 ? (x1 - x0) / (M - 1) : 25, py = N > 1 ? (y1 - y0) / (N - 1) : 25; if (N * M < 5) continue;
      if (tur === 'cevap') for (let i = 0; i < N; i++) { const y = y0 + i * py; if (i % 2) cek(x0 - px * 1.45, y - py / 2, x1 + px / 2, y + py / 2, 236); cek(x0 - 30, y - 5, x0 - (i < 9 ? 22 : 16), y + 5, 175); }
      else for (let j = 0; j < M; j++) if (j % 2 === 0) cek(x0 + (j - 0.5) * px, y0 - py / 2, x0 + (j + 0.5) * px, y1 + py / 2, 236);
    }
    t.koyu.forEach((k) => dik(...k)); t.leke.forEach((k) => cek(...k, 195)); t.cizgi.forEach(([a, b, c, d]) => cek(a - 0.5, b - 0.5, c + 1, d + 1, 185));
    const [a, b, c, d, n, e] = t.serit; for (let i = 0; i < n; i++) { const y = c + (d - c) * i / (n - 1); dik(a, y - e / 2, b, y + e / 2, 25); }
    const alanlar = t.blok.map(([tur, ad, satir, sutun, x0, y0, x1, y1]) => ({ tur, ad, satir, sutun, x0, y0, x1, y1, r: t.r, rw: t.r, rh: t.r, ilk: 0 }));
    for (const z of alanlar) for (let i = 0; i < z.satir; i++) for (let j = 0; j < z.sutun; j++) {
      const [x, y] = globalThis.Sablon.merkez(z, i, j), R = Math.ceil(t.r) + 2; if (z.tur !== 'alan') cek(x - 3, y - 4, x + 3, y + 4, 205); // içindeki harf ya da rakam
      for (let q = -R; q <= R; q++) for (let p = -R; p <= R; p++) { const X = Math.round(x) + p, Y = Math.round(y) + q, u = Math.abs(Math.hypot(X - x, Y - y) - t.r); if (u < 1.3) g[Y * t.w + X] = Math.min(g[Y * t.w + X], u < 0.8 ? 165 : 210); }
    }
    return { sablon: { id: t.id, ad: t.ad, w: t.w, h: t.h, alanlar, hazir: true }, ref: { g, w: t.w, h: t.h } };
  }
  let l = null;
  // Gömülü formlar + güncellemeyle gelen onaylı formlar (formlar.js; yalnız resmi çözülüp hazır olanlar)
  globalThis.Hazir = { liste: () => (l || (l = [PRONET].map(kur))).concat(globalThis.Formlar ? globalThis.Formlar.etkin() : []) };
})();
