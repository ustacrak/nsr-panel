/* Kâğıt okuyucu: fotoğraf (gri piksel) → QR, altı işaret, kutu/şık durumları. DOM yok; globalThis.Okuyucu.
   resim: {data: RGBA, width, height}. QR için globalThis.jsQR gerekir. */
(function () {
  'use strict';
  const K = globalThis.Kagit;

  function hata(kod, ileti) { const e = new Error(ileti); e.kod = kod; return e; }

  function griYap(resim) {
    const { data, width: w, height: h } = resim, g = new Uint8Array(w * h);
    for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (data[i] * 77 + data[i + 1] * 151 + data[i + 2] * 28) >> 8;
    return { g, w, h };
  }
  function kucult(r, enUzun) {
    const o = Math.max(r.w, r.h) / enUzun;
    if (o <= 1) return { g: r.g, w: r.w, h: r.h, o: 1 };
    const w = Math.round(r.w / o), h = Math.round(r.h / o), g = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const y0 = Math.floor(y * o), y1 = Math.max(y0 + 1, Math.min(r.h, Math.floor((y + 1) * o)));
      for (let x = 0; x < w; x++) {
        const x0 = Math.floor(x * o), x1 = Math.max(x0 + 1, Math.min(r.w, Math.floor((x + 1) * o)));
        let t = 0;
        for (let b = y0; b < y1; b++) for (let a = x0; a < x1; a++) t += r.g[b * r.w + a];
        g[y * w + x] = t / ((y1 - y0) * (x1 - x0));
      }
    }
    return { g, w, h, o };
  }

  // ---------- QR ----------
  function qrBul(r, boylar) {
    for (const boy of boylar) {
      const k = kucult(r, boy);
      if (k.o === 1 && boy !== boylar[0] && Math.max(r.w, r.h) < boy) continue;
      const rgba = new Uint8ClampedArray(k.w * k.h * 4);
      for (let i = 0; i < k.g.length; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = k.g[i]; rgba[i * 4 + 3] = 255; }
      const q = globalThis.jsQR(rgba, k.w, k.h, { inversionAttempts: 'dontInvert' });
      const kod = q && K.kodCoz(q.data);
      if (kod) {
        const l = q.location, n = (p) => [p.x * k.o, p.y * k.o];
        return { kod, koseler: [n(l.topLeftCorner), n(l.topRightCorner), n(l.bottomRightCorner), n(l.bottomLeftCorner)] };
      }
    }
    return null;
  }

  // ---------- dönüşüm: mm → piksel ----------
  function coz(A, b) { // Gauss, kısmi pivot
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let p = i;
      for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
      [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]];
      if (Math.abs(A[i][i]) < 1e-12) return null;
      for (let j = i + 1; j < n; j++) {
        const f = A[j][i] / A[i][i];
        for (let k = i; k < n; k++) A[j][k] -= f * A[i][k];
        b[j] -= f * b[i];
      }
    }
    for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) b[i] -= A[i][k] * b[k]; b[i] /= A[i][i]; }
    return b;
  }
  // noktalar: [[mmX, mmY, pxX, pxY, ağırlık]]; en küçük kareler. perspektif=false → doğrusal
  function donusum(noktalar, perspektif) {
    const n = perspektif ? 8 : 6;
    const A = Array.from({ length: n }, () => new Array(n).fill(0)), b = new Array(n).fill(0);
    const O = 300; // mm ve pikseli yakın ölçeğe getir
    const PO = Math.max(...noktalar.map((p) => Math.max(Math.abs(p[2]), Math.abs(p[3])))) || 1;
    for (const [mx, my, px, py, ag = 1] of noktalar) {
      const x = mx / O, y = my / O, u = px / PO, v = py / PO;
      const s1 = [x, y, 1, 0, 0, 0, -u * x, -u * y], s2 = [0, 0, 0, x, y, 1, -v * x, -v * y];
      for (const [s, t] of [[s1, u], [s2, v]]) for (let i = 0; i < n; i++) { b[i] += ag * s[i] * t; for (let j = 0; j < n; j++) A[i][j] += ag * s[i] * s[j]; }
    }
    const c = coz(A, b);
    if (!c) return null;
    const g = perspektif ? c[6] : 0, h = perspektif ? c[7] : 0;
    return (mx, my) => {
      const x = mx / O, y = my / O, d = g * x + h * y + 1;
      return [(c[0] * x + c[1] * y + c[2]) / d * PO, (c[3] * x + c[4] * y + c[5]) / d * PO];
    };
  }

  // ---------- siyah kare işaret ----------
  // (cx, cy) çevresinde, kenarı yaklaşık `kenar` piksel dolu kare; en yakını. → [x, y] ya da null
  function isaretBul(r, cx, cy, kenar, yaricap) {
    const x0 = Math.max(0, Math.floor(cx - yaricap)), x1 = Math.min(r.w - 1, Math.ceil(cx + yaricap));
    const y0 = Math.max(0, Math.floor(cy - yaricap)), y1 = Math.min(r.h - 1, Math.ceil(cy + yaricap));
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (w < kenar || h < kenar) return null;
    // yerel ortalama eşiği (pencere ~4 kenar): gölgede de çalışır
    const T = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let s = 0;
      for (let x = 0; x < w; x++) { s += r.g[(y + y0) * r.w + x + x0]; T[(y + 1) * (w + 1) + x + 1] = T[y * (w + 1) + x + 1] + s; }
    }
    const p = Math.max(4, Math.round(kenar * 2)), ikili = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = Math.max(0, x - p), b = Math.min(w, x + p + 1), c = Math.max(0, y - p), d = Math.min(h, y + p + 1);
      const ort = (T[d * (w + 1) + b] - T[c * (w + 1) + b] - T[d * (w + 1) + a] + T[c * (w + 1) + a]) / ((b - a) * (d - c));
      if (r.g[(y + y0) * r.w + x + x0] < ort * 0.72) ikili[y * w + x] = 1;
    }
    let en = null, enP = Infinity;
    const yigin = new Int32Array(w * h);
    for (let i = 0; i < ikili.length; i++) {
      if (ikili[i] !== 1) continue;
      let n = 0, u = 0, sx = 0, sy = 0, mx0 = w, mx1 = 0, my0 = h, my1 = 0, xx = 0, yy = 0, xy = 0;
      yigin[u++] = i; ikili[i] = 2;
      while (u) {
        const j = yigin[--u], x = j % w, y = (j - x) / w;
        n++; sx += x; sy += y; xx += x * x; yy += y * y; xy += x * y;
        if (x < mx0) mx0 = x; if (x > mx1) mx1 = x; if (y < my0) my0 = y; if (y > my1) my1 = y;
        if (x > 0 && ikili[j - 1] === 1) { ikili[j - 1] = 2; yigin[u++] = j - 1; }
        if (x < w - 1 && ikili[j + 1] === 1) { ikili[j + 1] = 2; yigin[u++] = j + 1; }
        if (y > 0 && ikili[j - w] === 1) { ikili[j - w] = 2; yigin[u++] = j - w; }
        if (y < h - 1 && ikili[j + w] === 1) { ikili[j + w] = 2; yigin[u++] = j + w; }
      }
      const alan = kenar * kenar;
      if (n < alan * 0.45 || n > alan * 1.9) continue;
      const bw = mx1 - mx0 + 1, bh = my1 - my0 + 1;
      if (bw > bh * 1.7 || bh > bw * 1.7) continue;
      // dolu kare: ikinci momentler alan²/12'ye denk düşer (açıdan bağımsız); içi boş ya da yazı daha büyük çıkar
      const ox = sx / n, oy = sy / n, mom = (xx / n - ox * ox + yy / n - oy * oy) / n;
      if (mom > 0.2 || mom < 0.13) continue;
      const uz = Math.hypot(ox + x0 - cx, oy + y0 - cy);
      const puan = uz + kenar * 2 * Math.abs(Math.log(n / alan));
      if (uz <= yaricap && puan < enP) { enP = puan; en = [ox + x0, oy + y0]; }
    }
    return en;
  }

  // Kâğıdı bulur → {kod, yer(mmX, mmY) → [px, py], olcek (px/mm), bulunan}
  function bul(resim, secenek) {
    const r = resim.g ? resim : griYap(resim);
    const q = qrBul(r, (secenek && secenek.boylar) || [1500, 1000, 2200, 3000]);
    if (!q) throw hata('QR_YOK', 'QR kod okunamadı.');
    const Q = K.QR, qmm = [[Q.x, Q.y], [Q.x + Q.boy, Q.y], [Q.x + Q.boy, Q.y + Q.boy], [Q.x, Q.y + Q.boy]];
    const qn = qmm.map((m, i) => [m[0], m[1], q.koseler[i][0], q.koseler[i][1], 0.2]);
    const kenarPx = (Math.hypot(q.koseler[1][0] - q.koseler[0][0], q.koseler[1][1] - q.koseler[0][1]) + Math.hypot(q.koseler[3][0] - q.koseler[0][0], q.koseler[3][1] - q.koseler[0][1])) / 2;
    const olcek = kenarPx / Q.boy;
    const M = K.ISARET.merkez, bulunan = new Array(6).fill(null);
    const eldeki = () => M.map((m, i) => bulunan[i] && [m[0], m[1], bulunan[i][0], bulunan[i][1], 1]).filter(Boolean);
    for (const i of [0, 1, 2, 3, 4, 5]) {
      const e = eldeki();
      const D = donusum(e.length >= 4 ? e : e.length >= 2 ? qn.concat(e) : qn.concat(e), e.length >= 3) || donusum(qn.concat(e), false);
      if (!D) continue;
      const [x, y] = D(M[i][0], M[i][1]);
      const [x2, y2] = D(M[i][0] + 1, M[i][1]), yerel = Math.min(olcek * 1.6, Math.max(olcek * 0.55, Math.hypot(x2 - x, y2 - y)));
      const uzak = [8, 26, 24, 24, 24, 18][i];
      bulunan[i] = isaretBul(r, x, y, K.ISARET.boy * yerel, uzak * yerel);
    }
    const eksik = [0, 1, 4, 5].filter((i) => !bulunan[i]);
    if (eksik.length) throw Object.assign(hata('KOSE_YOK', 'Kâğıdın ' + eksik.map((i) => ({ 0: 'sol üst', 1: 'sağ üst', 4: 'sol alt', 5: 'sağ alt' })[i]).join(', ') + ' köşesi görünmüyor.'), { kagit: q.kod });
    const nokta = (l) => l.map((i) => [M[i][0], M[i][1], bulunan[i][0], bulunan[i][1], 1]);
    let yer;
    if (bulunan[2] && bulunan[3]) { // kâğıt hafif kıvrıksa üst ve alt yarı ayrı
      const U = donusum(nokta([0, 1, 2, 3]), true), A = donusum(nokta([2, 3, 4, 5]), true);
      yer = (x, y) => (y < 148.5 ? U : A)(x, y);
    } else yer = donusum(nokta([0, 1, 4, 5]), true);
    return { r, kod: q.kod, yer, olcek, bulunan };
  }

  // ---------- ölçüm ----------
  function piksel(r, x, y) {
    const a = Math.max(0, Math.min(r.w - 2, Math.floor(x))), b = Math.max(0, Math.min(r.h - 2, Math.floor(y)));
    const fx = Math.max(0, Math.min(1, x - a)), fy = Math.max(0, Math.min(1, y - b)), i = b * r.w + a;
    return (r.g[i] * (1 - fx) + r.g[i + 1] * fx) * (1 - fy) + (r.g[i + r.w] * (1 - fx) + r.g[i + r.w + 1] * fx) * fy;
  }
  function ornekle(k, x, y, w, h, adim) {
    const nx = Math.max(2, Math.round(w / adim)), ny = Math.max(2, Math.round(h / adim)), c = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = k.yer(x + (i + 0.5) * w / nx, y + (j + 0.5) * h / ny); c.push(piksel(k.r, p[0], p[1])); }
    return c;
  }
  const yuzdelik = (l, y) => l.slice().sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * y))];

  // Kare kutudaki mürekkep oranı (0–1); kenar çizgisi dışarıda bırakılır
  function kutuOrani(k, b) {
    const beyaz = yuzdelik(ornekle(k, b.x - 2, b.y - 2, b.b + 4, b.b + 4, 0.5), 0.8), pay = b.b * 0.17;
    // kıvrık kâğıtta kutu 1 mm kadar kayabilir: çevrede en temiz pencereye bakılır, yoksa kenar çizgisi işaret sanılır
    let en = 1;
    for (const dx of [0, -0.45, 0.45, -0.9, 0.9]) for (const dy of [0, -0.45, 0.45, -0.9, 0.9]) {
      const ic = ornekle(k, b.x + pay + dx, b.y + pay + dy, b.b - 2 * pay, b.b - 2 * pay, 0.25);
      en = Math.min(en, ic.filter((v) => v < beyaz * 0.74).length / ic.length);
      if (!en) return 0;
    }
    return en;
  }
  const kutuDurumu = (o) => (o >= 0.11 ? 'isaretli' : o >= 0.045 ? 'belirsiz' : 'bos');

  // → {yerler: [{hucre, koltuk, yerNo, oran, durum}], onay: durum}
  function yoklamaOku(k, salon, koltuklar) {
    const d = K.kroki(salon, koltuklar);
    return {
      yerler: d.yerler.filter((y) => y.yerNo != null).map((y) => { const oran = kutuOrani(k, y.kutu); return { hucre: y.hucre, koltuk: y.koltuk, yerNo: y.yerNo, oran, durum: kutuDurumu(oran) }; }),
      onay: kutuDurumu(kutuOrani(k, K.ONAY)),
    };
  }

  // Bir satırdaki yuvarlaklardan seçileni bulur → indeks, -1 boş, -2 çift işaret; kesin: false ise elle bakılmalı
  function secim(k, merkezler, r) {
    const koyu = merkezler.map(([x, y]) => {
      const a = r * 0.62, c = r + 1.3, l = ornekle(k, x - a, y - a, 2 * a, 2 * a, 0.3);
      const beyaz = yuzdelik(ornekle(k, x - c, y - c, 2 * c, 2 * c, 0.45), 0.85); // kendi çevresi: gölge satır boyunca değişir
      return Math.max(0, 1 - l.reduce((t, v) => t + v, 0) / l.length / beyaz);
    });
    const taban = yuzdelik(koyu, 0.3); // basılı harfin koyuluğu
    const net = koyu.map((v) => v - taban), sira = net.map((v, i) => [v, i]).sort((p, q) => q[0] - p[0]);
    if (sira[0][0] < 0.13) return { s: -1, kesin: sira[0][0] < 0.08, koyu };
    if (sira[1] && sira[1][0] > 0.13 && sira[1][0] > sira[0][0] * 0.55) return { s: -2, kesin: sira[1][0] > sira[0][0] * 0.7, koyu };
    return { s: sira[0][1], kesin: sira[0][0] > 0.2 && !(sira[1] && sira[1][0] > sira[0][0] * 0.4), koyu };
  }

  // → {cevaplar: [bölüm başına 'AB E*…'], kitapcik, no (yedek formda), supheli: [{bolum, no}]}
  function optikOku(k, form, yedek) {
    const d = K.optik(form), harf = 'ABCDE';
    const cevaplar = form.bolumler.map(() => ''), supheli = [];
    for (const q of d.sorular) {
      const s = secim(k, Array.from({ length: form.sik }, (_, i) => [q.x + d.sikX(i), q.y]), d.r);
      cevaplar[q.bolum] += s.s >= 0 ? harf[s.s] : s.s === -2 ? '*' : ' ';
      if (!s.kesin) supheli.push({ bolum: q.bolum, no: q.no });
    }
    const kt = secim(k, [0, 1, 2, 3].map((i) => [K.KITAPCIK.x + i * K.KITAPCIK.ara, K.KITAPCIK.y]), 1.95);
    let no = '';
    if (yedek) {
      const N = K.NO_IZGARA;
      for (let h = 0; h < N.hane; h++) {
        const s = secim(k, Array.from({ length: 10 }, (_, i) => [N.x + h * N.dx, N.y + i * N.dy]), N.r);
        no += s.s >= 0 ? String(s.s) : s.s === -2 ? '?' : ' ';
      }
      no = no.trim();
    }
    return { cevaplar, kitapcik: kt.s >= 0 ? K.KITAPCIK.harf[kt.s] : '', no, supheli };
  }

  // Kâğıdı düz A4'e çevirir → RGBA (w × h)
  function duzlestir(k, resim, w, h) { // resim: RGBA ya da gri {g, w, h}
    const gri = resim.g, n = gri ? 1 : 4, q = new Uint8ClampedArray(w * h * 4), W = gri ? resim.w : resim.width, H = gri ? resim.h : resim.height, s = gri || resim.data;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      const p = k.yer((x + 0.5) * K.EN / w, (y + 0.5) * K.BOY / h), a = Math.floor(p[0]), b = Math.floor(p[1]);
      q[i + 3] = 255;
      if (a < 0 || b < 0 || a >= W - 1 || b >= H - 1) { q[i] = q[i + 1] = q[i + 2] = 255; continue; }
      const fx = p[0] - a, fy = p[1] - b, j = (b * W + a) * n, j2 = j + W * n, al = (z) => (s[j + z] * (1 - fx) + s[j + n + z] * fx) * (1 - fy) + (s[j2 + z] * (1 - fx) + s[j2 + n + z] * fx) * fy;
      if (gri) q[i] = q[i + 1] = q[i + 2] = al(0); else for (let z = 0; z < 3; z++) q[i + z] = al(z);
    }
    return q;
  }

  globalThis.Okuyucu = { duzlestir, griYap, bul, yoklamaOku, optikOku, kutuOrani };
})();
