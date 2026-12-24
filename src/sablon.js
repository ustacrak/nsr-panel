/* Yayınevi optik formları: şablonun ölçüleri, kâğıdın fotoğraftaki ilk yeri, görüntü araçları. Okuma: kilit.js. DOM yok; globalThis.Sablon.
   Gri resim: {g: Uint8Array, w, h}. Şablon: {id, ad, w, h, alanlar} + düzleştirilmiş boş formun gri resmi (ref).
   alan: {tur: 'cevap'|'no'|'ad'|'kitapcik'|'tc'|'sinif'|'sube'|'alan'|'oturum'|'grup', ad, satir, sutun, x0, y0, x1, y1 (ilk ve son yuvarlağın merkezi, ref pikseli), r, ters}
     cevap: satır = soru, sütun = şık · no: sütun = hane, satır = rakam (ilk: 0 ya da 1) · kitapcik: tek satır ya da tek sütun
     ad: sütun = harf sırası, satır = harf · ters: satır ile sütun yer değiştirmiş basım
   Tanıtılan ilk form dolu olabilir: boş yuvarlağın koyuluğu komşularının ortancasından alınır. */
(function () {
  'use strict';
  const REF_EN = 1200; // düzleştirilmiş resmin kısa kenarı (piksel)

  // ---------- küçük görüntü araçları ----------
  function kucult(r, o) { // o ≥ 1 kat
    if (o <= 1) return r;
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
    return { g, w, h };
  }
  function pik(r, x, y) {
    if (x < 0 || y < 0 || x > r.w - 1 || y > r.h - 1) return 255;
    const a = Math.min(r.w - 2, Math.floor(x)), b = Math.min(r.h - 2, Math.floor(y)), fx = x - a, fy = y - b, i = b * r.w + a;
    return (r.g[i] * (1 - fx) + r.g[i + 1] * fx) * (1 - fy) + (r.g[i + r.w] * (1 - fx) + r.g[i + r.w + 1] * fx) * fy;
  }
  const H = (m, x, y) => { const d = m[6] * x + m[7] * y + 1; return [(m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d]; };
  // eşleşmeler [x, y, u, v] → u = H(x, y); en küçük kareler, ölçeklenmiş
  function homografi(n) {
    const S = 1000, A = Array.from({ length: 8 }, () => new Float64Array(9));
    for (const [X, Y, U, V, ag = 1] of n) {
      const x = X / S, y = Y / S, u = U / S, v = V / S;
      for (const [s, t] of [[[x, y, 1, 0, 0, 0, -u * x, -u * y], u], [[0, 0, 0, x, y, 1, -v * x, -v * y], v]]) for (let i = 0; i < 8; i++) { A[i][8] += ag * s[i] * t; for (let j = 0; j < 8; j++) A[i][j] += ag * s[i] * s[j]; }
    }
    for (let i = 0; i < 8; i++) {
      let p = i;
      for (let j = i + 1; j < 8; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
      [A[i], A[p]] = [A[p], A[i]];
      if (Math.abs(A[i][i]) < 1e-12) return null;
      for (let j = 0; j < 8; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k < 9; k++) A[j][k] -= f * A[i][k]; }
    }
    const c = A.map((s, i) => s[8] / s[i]);
    return [c[0], c[1], c[2] * S, c[3], c[4], c[5] * S, c[6] / S, c[7] / S];
  }
  // hedef boyutta düzleştirilmiş gri resim; m: hedef → kaynak
  function carpit(r, m, w, h) {
    const g = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = H(m, x, y); g[y * w + x] = pik(r, p[0], p[1]); }
    return { g, w, h };
  }
  // Işık farkını siler: her piksel yerel beyaza bölünür (0 siyah, 255 kâğıt beyazı)
  function duzIsik(r, kutu) {
    const kw = Math.ceil(r.w / kutu), kh = Math.ceil(r.h / kutu), b = new Float32Array(kw * kh);
    const say = new Uint32Array(256), ad = kutu >= 50 ? 5 : 2;
    for (let j = 0; j < kh; j++) for (let i = 0; i < kw; i++) {
      say.fill(0);
      let n = 0;
      for (let y = Math.max(0, (j - 1) * kutu); y < Math.min(r.h, (j + 2) * kutu); y += ad) for (let x = Math.max(0, (i - 1) * kutu); x < Math.min(r.w, (i + 2) * kutu); x += ad) { say[r.g[y * r.w + x]]++; n++; }
      let t = 0, v = 255;
      for (; v > 0; v--) { t += say[v]; if (t >= n * 0.15) break; }
      b[j * kw + i] = Math.max(30, v);
    }
    const g = new Uint8Array(r.w * r.h), kol = new Int32Array(r.w), pay = new Float32Array(r.w), sat = new Float32Array(kw + 1);
    for (let x = 0; x < r.w; x++) { const fx = Math.max(0, Math.min(kw - 1.001, x / kutu - 0.5)); kol[x] = Math.floor(fx); pay[x] = fx - kol[x]; }
    for (let y = 0, i = 0; y < r.h; y++) {
      const fy = Math.max(0, Math.min(kh - 1.001, y / kutu - 0.5)), j = Math.floor(fy), ay = fy - j, j2 = Math.min(kh - 1, j + 1);
      for (let k = 0; k < kw; k++) sat[k] = 255 / (b[j * kw + k] * (1 - ay) + b[j2 * kw + k] * ay);
      sat[kw] = sat[kw - 1];
      for (let x = 0; x < r.w; x++, i++) { const v = r.g[i] * (sat[kol[x]] * (1 - pay[x]) + sat[kol[x] + 1] * pay[x]); g[i] = v > 255 ? 255 : v; }
    }
    return { g, w: r.w, h: r.h };
  }

  // ---------- kâğıdın dört köşesi ----------
  // Kâğıdın dört kenarına doğru oturtur: köşeye değen parlak cisim, kıvrık uç, el yanıltmaz → 4 köşe ya da null
  function kenarlar(b, w, h, n) {
    const rnd = rastgele();
    const dogru = (p) => { // y = a + e·x; en çok noktanın uyduğu
      const l = []; p.forEach((v, i) => { if (v >= 0) l.push([i, v]); });
      if (l.length < 20) return null;
      let en = null;
      for (let t = 0; t < 250; t++) {
        const q = l[Math.floor(rnd() * l.length)], z = l[Math.floor(rnd() * l.length)];
        if (Math.abs(q[0] - z[0]) < p.length * 0.12) continue;
        const e = (z[1] - q[1]) / (z[0] - q[0]), a = q[1] - e * q[0];
        if (Math.abs(e) > 0.6) continue;
        let s = 0; for (const [i, v] of l) if (Math.abs(a + e * i - v) < 1.6) s++;
        if (!en || s > en.s) en = { s, a, e };
      }
      if (!en || en.s < l.length * 0.45) return null;
      let N = 0, X = 0, Y = 0, XX = 0, XY = 0;
      for (const [i, v] of l) if (Math.abs(en.a + en.e * i - v) < 2) { N++; X += i; Y += v; XX += i * i; XY += i * v; }
      const e = (N * XY - X * Y) / (N * XX - X * X || 1);
      return { a: (Y - e * X) / N, e };
    };
    const S = dogru(b.sol), G = dogru(b.sag), U = dogru(b.ust), A = dogru(b.alt);
    if (!S || !G || !U || !A) return null;
    const kes = (d, y, dx, dy) => { const X = (d.a + dx + d.e * (y.a + dy)) / (1 - d.e * y.e); return [X, y.a + dy + y.e * X]; }; // d: x = a + e·y, y: y = a + e·x
    const k = [kes(S, U, 0, 0), kes(G, U, 1, 0), kes(G, A, 1, 1), kes(S, A, 0, 1)], alan = Math.abs(k.reduce((t, a, i) => { const c = k[(i + 1) % 4]; return t + a[0] * c[1] - c[0] * a[1]; }, 0)) / 2;
    const pay = Math.max(w, h) * 0.04;
    if (alan < w * h * 0.2 || n < alan * 0.6 || n > alan * 1.25 || k.some(([x, y]) => x < -pay || y < -pay || x > w + pay || y > h + pay)) return null;
    return k;
  }
  // En büyük aydınlık bölgenin köşeleri [sol üst, sağ üst, sağ alt, sol alt]; bulunamazsa null (kâğıt kareyi dolduruyor ya da zemin beyaz)
  function kagitKoseleri(r) {
    const k = kucult(r, Math.max(1, Math.max(r.w, r.h) / 400)), o = r.w / k.w, N = k.w * k.h;
    const say = new Uint32Array(256);
    for (const v of k.g) say[v]++;
    let top = 0; for (let i = 0; i < 256; i++) top += i * say[i];
    let w0 = 0, s0 = 0, en = -1, esik = 128;
    for (let i = 0; i < 256; i++) { w0 += say[i]; if (!w0) continue; const w1 = N - w0; if (!w1) break; s0 += i * say[i]; const d = s0 / w0 - (top - s0) / w1, v = w0 * w1 * d * d; if (v > en) { en = v; esik = i; } }
    const isa = new Uint8Array(N), yig = new Int32Array(N);
    let enB = null;
    for (let i = 0; i < N; i++) {
      if (isa[i] || k.g[i] <= esik) continue;
      const b = { sol: new Int16Array(k.h).fill(-1), sag: new Int16Array(k.h).fill(-1), ust: new Int16Array(k.w).fill(-1), alt: new Int16Array(k.w).fill(-1) };
      let u = 0, n = 0; const uc = [[Infinity], [-Infinity], [-Infinity], [Infinity]];
      yig[u++] = i; isa[i] = 1;
      while (u) {
        const j = yig[--u], x = j % k.w, y = (j - x) / k.w; n++;
        if (b.sol[y] < 0 || x < b.sol[y]) b.sol[y] = x; if (x > b.sag[y]) b.sag[y] = x; if (b.ust[x] < 0 || y < b.ust[x]) b.ust[x] = y; if (y > b.alt[x]) b.alt[x] = y;
        if (x + y < uc[0][0]) uc[0] = [x + y, x, y]; if (x - y > uc[1][0]) uc[1] = [x - y, x, y];
        if (x + y > uc[2][0]) uc[2] = [x + y, x, y]; if (x - y < uc[3][0]) uc[3] = [x - y, x, y];
        for (const [a, d] of [[x > 0, -1], [x < k.w - 1, 1], [y > 0, -k.w], [y < k.h - 1, k.w]]) if (a && !isa[j + d] && k.g[j + d] > esik) { isa[j + d] = 1; yig[u++] = j + d; }
      }
      if (!enB || n > enB.n) enB = { n, uc, b };
    }
    if (!enB) return null;
    const dort = kenarlar(enB.b, k.w, k.h, enB.n);
    if (dort) return dort.map(([x, y]) => [x * o, y * o]);
    const p = enB.uc.map((q) => [q[1], q[2]]), alan = Math.abs(p.reduce((t, a, i) => { const b = p[(i + 1) % 4]; return t + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
    // dörtgeni iyi dolduran ve karenin en az %20'si olan bölge
    if (alan < N * 0.2 || enB.n < alan * 0.6) return null;
    return p.map(([x, y]) => [(x + 0.5) * o, (y + 0.5) * o]);
  }
  const uz = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

  // Boş formun fotoğrafı/taraması → düzleştirilmiş, ışığı eşitlenmiş gri resim (şablonun ref'i)
  function hazirla(r) {
    const k = kagitKoseleri(r) || [[0, 0], [r.w - 1, 0], [r.w - 1, r.h - 1], [0, r.h - 1]];
    const en = (uz(k[0], k[1]) + uz(k[3], k[2])) / 2, boy = (uz(k[0], k[3]) + uz(k[1], k[2])) / 2;
    const o = REF_EN / Math.min(en, boy), w = Math.round(en * o), h = Math.round(boy * o);
    const m = homografi([[0, 0, ...k[0]], [w, 0, ...k[1]], [w, h, ...k[2]], [0, h, ...k[3]]]);
    return duzIsik(carpit(r, m, w, h), 60);
  }

  // ---------- hizalama ----------
  // Şablonda ayırt edici küçük parçalar (kenarı iki yönde de olan)
  // uzak verilirse: çevresinde kendine çok benzeyen parça (yan yana yuvarlak sıraları) elenir, yoksa bir sıra kayık oturur
  function parcalar(ref, boy, sutun, satir, uzak) {
    const c = [];
    const gx = (x, y) => Math.abs(ref.g[y * ref.w + x + 1] - ref.g[y * ref.w + x - 1]), gy = (x, y) => Math.abs(ref.g[(y + 1) * ref.w + x] - ref.g[(y - 1) * ref.w + x]);
    const y2 = boy >> 1, kw = (ref.w - 2 * y2 - 4) / sutun, kh = (ref.h - 2 * y2 - 4) / satir;
    for (let j = 0; j < satir; j++) for (let i = 0; i < sutun; i++) {
      let en = null, enP = 0;
      const aday = [];
      for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) {
        const cx = Math.round(y2 + 2 + (i + (a + 0.5) / 3) * kw), cy = Math.round(y2 + 2 + (j + (b + 0.5) / 3) * kh);
        let sx = 0, sy = 0;
        for (let y = cy - y2; y < cy + y2; y += 2) for (let x = cx - y2; x < cx + y2; x += 2) { sx += gx(x, y); sy += gy(x, y); }
        if (uzak) aday.push([Math.min(sx, sy), cx, cy]);
        if (Math.min(sx, sy) > enP) { enP = Math.min(sx, sy); en = [cx, cy]; }
      }
      if (uzak) {
        let enB = 0.8; en = null;
        for (const [g, cx, cy] of aday) {
          if (g < y2 * y2 * 2.5) continue;
          const z = ikinciTepe(ref, cx, cy, boy, uzak);
          if (z < enB) { enB = z; en = [cx, cy, 1 - z]; }
        }
        if (en) c.push(en);
      } else if (en && enP > y2 * y2 * 5) c.push(en);
    }
    return c;
  }
  function ikinciTepe(ref, cx, cy, boy, uzak) {
    let en = 0;
    for (let oy = -uzak; oy <= uzak; oy += 1) for (let ox = -uzak; ox <= uzak; ox += 1) {
      if (Math.abs(ox) < 4 && Math.abs(oy) < 4) continue;
      const a = ara(ref, ref, cx, cy, boy, 0, 1, ox, oy);
      if (a && a[2] > en) { en = a[2]; if (en >= 0.8) return en; }
    }
    return en;
  }
  // ref'teki parçayı düzleştirilmiş fotoğrafta ±ara piksel içinde arar → [dx, dy, benzerlik]
  function ara(ref, im, cx, cy, boy, uzak, adim, ox, oy) {
    const y2 = boy >> 1, d = [], s = Math.max(1, Math.round(boy / 16));
    let t = 0, tt = 0;
    for (let y = -y2; y < y2; y += s) for (let x = -y2; x < y2; x += s) { const v = ref.g[(cy + y) * ref.w + cx + x]; d.push([x, y, v]); t += v; tt += v * v; }
    const n = d.length, sd = Math.sqrt(tt - t * t / n);
    if (sd < 1) return null;
    let en = [0, 0, -1];
    for (let dy = -uzak; dy <= uzak; dy += adim) for (let dx = -uzak; dx <= uzak; dx += adim) {
      const X = cx + ox + dx, Y = cy + oy + dy;
      if (X - y2 < 0 || Y - y2 < 0 || X + y2 >= im.w || Y + y2 >= im.h) continue;
      let u = 0, uu = 0, tu = 0;
      for (let i = 0; i < n; i++) { const q = d[i], v = im.g[(Y + q[1]) * im.w + X + q[0]]; u += v; uu += v * v; tu += v * q[2]; }
      const p = (tu - t * u / n) / (sd * Math.sqrt(Math.max(1, uu - u * u / n)));
      if (p > en[2]) en = [ox + dx, oy + dy, p];
    }
    return en;
  }
  const carp = (a, b) => { // a∘b
    const A = [...a, 1], B = [...b, 1], c = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) c.push(A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]);
    return c.map((x) => x / c[8]).slice(0, 8);
  };

  const K4 = 5;
  const kabaBellek = new WeakMap();
  function kabaRef(ref) {
    let k = kabaBellek.get(ref);
    if (!k) { const r = kucult(ref, K4); k = { r, kat: [20, 11, 6].map((o) => [o, kucult(ref, o)]), yakin: parcalar(r, 28, 9, 12, 6) }; kabaBellek.set(ref, k); }
    return k;
  }
  const rastgele = () => { let s = 7; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; };
  // Bütün sayfanın benzerliği (köşeler → şablon); bulanık katta bloklar ve başlıklar konuşur, yuvarlak sıraları değil
  function tamBenzerlik(rk, im, o, k) {
    const m = homografi([[0, 0, ...k[0]], [rk.w, 0, ...k[1]], [rk.w, rk.h, ...k[2]], [0, rk.h, ...k[3]]]);
    if (!m) return -1;
    let n = 0, a = 0, b = 0, aa = 0, bb = 0, ab = 0;
    for (let y = 0; y < rk.h; y++) for (let x = 0; x < rk.w; x++) {
      const d = m[6] * (x + 0.5) + m[7] * (y + 0.5) + 1, u = (m[0] * (x + 0.5) + m[1] * (y + 0.5) + m[2]) / d / o - 0.5, v = (m[3] * (x + 0.5) + m[4] * (y + 0.5) + m[5]) / d / o - 0.5;
      const p = rk.g[y * rk.w + x], q = pik(im, u, v);
      n++; a += p; b += q; aa += p * p; bb += q * q; ab += p * q;
    }
    return (ab - a * b / n) / Math.sqrt(Math.max(1, (aa - a * a / n) * (bb - b * b / n)));
  }
  // Dört köşeyi küçük adımlarla oynatıp benzerliği büyütür
  function koseUydur(rk, im, o, k, adim, son) {
    let en = tamBenzerlik(rk, im, o, k);
    const mx = k.reduce((t, q) => t + q[0], 0) / 4, my = k.reduce((t, q) => t + q[1], 0) / 4, boy = uz(k[0], k[2]) / 2;
    const hamle = [(q, s) => [q[0] + s, q[1]], (q, s) => [q[0], q[1] + s], (q, s) => [q[0] + (q[0] - mx) * s / boy, q[1] + (q[1] - my) * s / boy], (q, s) => [q[0] - (q[1] - my) * s / boy, q[1] + (q[0] - mx) * s / boy]]
      .map((f) => (s) => k.map((q) => f(q, s)));
    for (let i = 0; i < 4; i++) for (let e = 0; e < 2; e++) hamle.push((s) => k.map((q, j) => (j === i ? (e ? [q[0], q[1] + s] : [q[0] + s, q[1]]) : q)));
    for (let a = adim; a >= son; a /= 1.8) for (let tur = 0; tur < 6; tur++) {
      let iyi = false;
      for (const f of hamle) for (const s of [a, -a]) { const y = f(s), p = tamBenzerlik(rk, im, o, y); if (p > en + 1e-4) { en = p; k = y; iyi = true; break; } }
      if (!iyi) break;
    }
    return { k, puan: en };
  }
  // Kilit için hızlı ilk yer: kâğıdın köşeleri ve yönü → [{m: şablon → fotoğraf, puan}] en olası önce. Fotoğraf başına bir kez küçültülür.
  const kucukBellek = new WeakMap();
  function ilkYer(F, r) {
    let k = kucukBellek.get(r);
    if (!k) { const kr0 = kucult(r, Math.max(1, Math.min(r.w, r.h) / 420)); k = { o: r.w / kr0.w, kr: kirp(duzIsik(kr0, 40)), kose: kagitKoseleri(kr0) }; k.im = kucult(k.kr, 6); k.oi = k.kr.w / k.im.w; kucukBellek.set(r, k); }
    const ref = F.es, rk = kabaRef(ref).kat[0][1], tam = [[0, 0], [k.kr.w - 1, 0], [k.kr.w - 1, k.kr.h - 1], [0, k.kr.h - 1]], c = [];
    // bir kenarı kareden taşmış kâğıt: görünen kenarları form oranına göre uzatılmış hâli de denenir
    const quad = [tam];
    if (k.kose) {
      quad.unshift(k.kose);
      const pw = k.kr.w * 0.02, ph = k.kr.h * 0.02, dis = [(p) => p[1] < ph, (p) => p[0] > k.kr.w - pw, (p) => p[1] > k.kr.h - ph, (p) => p[0] < pw];
      for (let e = 0; e < 4; e++) {
        const a = k.kose[e], b = k.kose[(e + 1) % 4], c2 = k.kose[(e + 2) % 4], d2 = k.kose[(e + 3) % 4]; if (!dis[e](a) || !dis[e](b)) continue;
        const en = (uz(a, b) + uz(d2, c2)) / 2, boy = (uz(a, d2) + uz(b, c2)) / 2, oran = ref.h / ref.w;
        for (const o of [oran, 1 / oran]) { const f = en * o / boy; if (f > 1.02 && f < 1.45) { const u = (p, q) => [q[0] + (p[0] - q[0]) * f, q[1] + (p[1] - q[1]) * f], y = k.kose.slice(); y[e] = u(a, d2); y[(e + 1) % 4] = u(b, c2); quad.unshift(y); } }
      }
    }
    for (const k0 of quad) for (let d = 0; d < 4; d++) {
      const q = [0, 1, 2, 3].map((i) => k0[(i + d) % 4]);
      if (Math.abs(Math.log((uz(q[0], q[1]) / uz(q[0], q[3])) / (ref.w / ref.h))) > 0.45) continue;
      c.push({ q, puan: tamBenzerlik(rk, k.im, k.oi, q) + (k0 === tam ? 0 : 0.08), tam: k0 === tam });
    }
    c.sort((a, b) => b.puan - a.puan);
    if (c[0] && c[0].tam) { const u = koseUydur(rk, k.im, k.oi, c[0].q, k.kr.w * 0.06, k.kr.w * 0.008); c[0] = { q: u.k, puan: u.puan, tam: true }; } // kenarı görünmeyen kâğıt
    return c.map((x) => { const b = homografi([[0, 0, ...x.q[0]], [ref.w, 0, ...x.q[1]], [ref.w, ref.h, ...x.q[2]], [0, ref.h, ...x.q[3]]]); return b && { puan: x.puan, m: [k.o * b[0], k.o * b[1], k.o * b[2], k.o * b[3], k.o * b[4], k.o * b[5], b[6], b[7]] }; }).filter(Boolean);
  }
  // Kaymaların düzgün alanı: dugum [x, y, dx, dy, ağırlık] → (x, y) noktasındaki kayma
  function alan(dugum, yaricap) {
    return (x, y) => {
      let w = 1e-6, a = 0, b = 0;
      for (const e of dugum) { const u = Math.exp(-((e[0] - x) ** 2 + (e[1] - y) ** 2) / (2 * yaricap * yaricap)) * e[4]; w += u; a += u * e[2]; b += u * e[3]; }
      return [a / w, b / w];
    };
  }
  // Pürüzsüz kayma: kâğıt yumuşak kıvrılır, bütün sayfaya tek bir düşük dereceli eğri oturur. Aykırı eşleşmeler (bir sıra
  // kayık parçalar) ağırlığını kaybeder. dugum [x, y, dx, dy, ağırlık]
  function egri(dugum, w, h, derece, tol) {
    const terim = (x, y) => { const u = 2 * x / w - 1, v = 2 * y / h - 1, c = []; for (let i = 0; i <= derece; i++) for (let j = 0; i + j <= derece; j++) c.push(u ** i * v ** j); return c; };
    const B = dugum.map((e) => terim(e[0], e[1])), n = B[0].length;
    let ag = dugum.map((e) => e[4]), K = null;
    for (let tur = 0; tur < 12; tur++) {
      const A = Array.from({ length: n }, (_, i) => { const s = new Float64Array(n + 2); s[i] = 1e-3; return s; });
      B.forEach((b, z) => { const g = ag[z]; if (g > 0) for (let i = 0; i < n; i++) { const q = g * b[i]; for (let j = 0; j < n; j++) A[i][j] += q * b[j]; A[i][n] += q * dugum[z][2]; A[i][n + 1] += q * dugum[z][3]; } });
      for (let i = 0; i < n; i++) {
        let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[p][i])) p = j;
        [A[i], A[p]] = [A[p], A[i]];
        for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; if (f) for (let k = i; k < n + 2; k++) A[j][k] -= f * A[i][k]; }
      }
      K = A.map((s, i) => [s[n] / s[i], s[n + 1] / s[i]]);
      const T = tol * Math.max(1, 4 - tur * 0.5); // önce hoşgörülü, sonra sıkı
      ag = dugum.map((e, z) => { let a = 0, b = 0; B[z].forEach((q, i) => { a += q * K[i][0]; b += q * K[i][1]; }); const u = Math.hypot(a - e[2], b - e[3]) / T; return u < 1 ? e[4] * (1 - u * u) ** 2 : 0; });
    }
    const f = (x, y) => { let a = 0, b = 0; terim(x, y).forEach((q, i) => { a += q * K[i][0]; b += q * K[i][1]; }); return [a, b]; };
    f.uyan = ag.filter((g) => g > 0).length / dugum.length;
    return f;
  }
  // Yuvarlak ölçer: (x, y) merkezli r yarıçaplı halka ya da dolu daire ne kadar belirgin (0 yok; 5'ten sonrası yuvarlak)
  function koyulastir(im) { // hafif yumuşatılmış koyuluk
    const { w, h, g } = im, m = new Uint8Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; m[i] = Math.min(110, 255 - (g[i] * 4 + (g[i - 1] + g[i + 1] + g[i - w] + g[i + w]) * 2 + g[i - w - 1] + g[i - w + 1] + g[i + w - 1] + g[i + w + 1]) / 16); }
    return m;
  }
  function halka(im) {
    const { w, h } = im, m = koyulastir(im), N = 20;
    return (r) => {
      const cev = (q) => Array.from({ length: N }, (_, k) => Math.round(Math.sin(2 * Math.PI * k / N) * q) * w + Math.round(Math.cos(2 * Math.PI * k / N) * q)), ic = cev(r), dis = cev(r * 1.42 + 0.5), pay = Math.ceil(r * 1.5) + 1;
      // her yönde halka, dışından koyu mu: kaç yön uyuyor ve ortalama fark
      const puan = (i) => { let u = 0, t = 0; for (let k = 0; k < N; k++) { const f = m[i + ic[k]] - m[i + dis[k]]; if (f > 5) u++; t += Math.min(40, f); } return u < N * 0.7 ? 0 : (u / N) * t / N; };
      const yer = (x, y) => { x = Math.round(x); y = Math.round(y); return x < pay || y < pay || x >= w - pay || y >= h - pay ? 0 : puan(y * w + x); };
      return { puan, yer, pay };
    };
  }
  // ---------- yuvarlakların yerini bulma (tanıtırken) ----------
  // Satır/sütun sayısı biliniyorsa: eşit aralıklı çizgilerin mürekkebe en iyi oturduğu yer (soluk ya da bulanık baskı)
  function profilUydur(ref, x, y, w, h, bek) {
    const px = new Float64Array(w), py = new Float64Array(h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const v = Math.min(70, 255 - ref.g[(y + j) * ref.w + x + i]); px[i] += v / h; py[j] += v / w; } // koyu işaretler baskın çıkmasın
    const uydur = (p, n, dar) => {
      const L = p.length, T = new Float64Array(L + 1);
      for (let i = 0; i < L; i++) T[i + 1] = T[i] + p[i];
      const ort = (a, b) => { a = Math.max(0, Math.round(a)); b = Math.min(L, Math.round(b)); return b > a ? (T[b] - T[a]) / (b - a) : 0; };
      let en = null;
      if (n === 1) { const r = Math.min(L / 2, dar * 0.5); for (let c = r; c <= L - r; c++) { const s = ort(c - r, c + r); if (!en || s > en.s) en = { s, a: c, d: 0, r }; } return en; }
      const dMax = L / (n - 0.25), dMin = dMax * 0.72;
      for (let d = dMin; d <= dMax; d += Math.max(0.1, 0.4 / n)) for (const o of [0.3, 0.36, 0.42]) {
        const rr = d * o;
        for (let a = rr * 0.7; a + d * (n - 1) <= L - rr * 0.7; a += 0.5) {
          let ic = 0, ar = 0, enAz = Infinity;
          for (let k = 0; k < n; k++) { const s = ort(a + k * d - rr, a + k * d + rr); ic += s; enAz = Math.min(enAz, s); if (k) ar += ort(a + (k - 1) * d + rr, a + k * d - rr); }
          const s = ic / n - ar / (n - 1) + 0.3 * enAz;
          if (!en || s > en.s) en = { s, a, d, r: rr };
        }
      }
      return en;
    };
    const X = uydur(px, bek.sutun, h / bek.satir), Y = uydur(py, bek.satir, w / bek.sutun);
    if (!X || !Y) return null;
    const rw = X.r, rh = Math.min(Y.r, rw * 1.25);
    return { satir: bek.satir, sutun: bek.sutun, x0: x + X.a, x1: x + X.a + X.d * (bek.sutun - 1), y0: y + Y.a, y1: y + Y.a + Y.d * (bek.satir - 1), r: Math.min(rw, rh), rw: Math.min(rw, rh * 2.2), rh, tahmin: true };
  }
  // Kabaca çizilen kutunun içindeki yuvarlak/kutucuk ızgarası → {satir, sutun, x0, y0, x1, y1, r} ya da null
  // bek {satir, sutun} verilirse o sayılara uyan aranır; bulunamazsa çizilen kutu eşit bölünür
  function izgaraBul(ref, x, y, w, h, bek) {
    x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y)); w = Math.min(ref.w - x, Math.round(w)); h = Math.min(ref.h - y, Math.round(h));
    if (w < 12 || h < 8) return null;
    const v = [];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) v.push(ref.g[(y + j) * ref.w + x + i]);
    const s = v.slice().sort((a, b) => a - b), beyaz = s[Math.floor(s.length * 0.9)], koyu = s[Math.floor(s.length * 0.03)];
    let en = null;
    for (const oran of [0.5, 0.35, 0.65, 0.22, 0.14, 0.09]) { // soluk baskıda dolu yuvarlaklar çok koyu kalır: düşük eşikler onun için
      const esik = beyaz - (beyaz - koyu) * oran, isa = new Uint8Array(w * h), b = [], yig = [];
      for (let i = 0; i < isa.length; i++) {
        if (isa[i] || v[i] > esik) continue;
        let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0; yig.push(i); isa[i] = 1;
        while (yig.length) {
          const j = yig.pop(), a = j % w, c = (j - a) / w; n++;
          if (a < x0) x0 = a; if (a > x1) x1 = a; if (c < y0) y0 = c; if (c > y1) y1 = c;
          for (let q = -1; q <= 1; q++) for (let z = -1; z <= 1; z++) { const a2 = a + z, c2 = c + q, k = c2 * w + a2; if (a2 >= 0 && c2 >= 0 && a2 < w && c2 < h && !isa[k] && v[k] <= esik) { isa[k] = 1; yig.push(k); } }
        }
        b.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0 + 1, h: y1 - y0 + 1, n });
      }
      // harfler yuvarlağın içinde kalır: büyük parçalar yuvarlaktır
      const aday = b.filter((q) => q.w >= 9 && q.h >= 7 && q.w < 70 && q.h < 70 && q.w / q.h < 3.2 && q.h / q.w < 2.2);
      if (!aday.length) continue;
      const say = aday.map((q) => aday.filter((z) => Math.abs(z.w - q.w) <= 0.2 * q.w + 1 && Math.abs(z.h - q.h) <= 0.2 * q.h + 1).length * q.w * q.h); // en çok yer kaplayan boy: harfler değil yuvarlaklar
      const tip = aday[say.indexOf(Math.max(...say))];
      const es = aday.filter((z) => Math.abs(z.w - tip.w) <= 0.25 * tip.w + 1.5 && Math.abs(z.h - tip.h) <= 0.25 * tip.h + 1.5);
      const kume = (l, bosluk) => { const t = l.slice().sort((p, q) => p - q), c = [[t[0]]]; for (const k of t.slice(1)) if (k - c[c.length - 1][c[c.length - 1].length - 1] > bosluk) c.push([k]); else c[c.length - 1].push(k); return c.map((k) => [k.reduce((p, q) => p + q, 0) / k.length, k.length]); };
      let X = kume(es.map((z) => z.x), tip.w * 0.5), Y = kume(es.map((z) => z.y), tip.h * 0.5);
      // tek tük yanlış parça: satır/sütun çoğunluğu taşımalı
      X = X.filter((k) => k[1] >= Math.max(1, Y.length * 0.3)); Y = Y.filter((k) => k[1] >= Math.max(1, X.length * 0.3));
      if (!X.length || !Y.length) continue;
      const adim = (k) => { const f = k.slice(1).map((q, i) => q[0] - k[i][0]).sort((p, q) => p - q); return f.length ? f[f.length >> 1] : 0; };
      const sutun = X.length > 1 ? Math.round((X[X.length - 1][0] - X[0][0]) / adim(X)) + 1 : 1, satir = Y.length > 1 ? Math.round((Y[Y.length - 1][0] - Y[0][0]) / adim(Y)) + 1 : 1;
      const dolu = es.length / (satir * sutun);
      if (dolu < 0.5 || dolu > 1.3) continue;
      if (bek && (satir !== bek.satir || sutun !== bek.sutun)) continue;
      const puan = satir * sutun * Math.min(1, dolu) * tip.w * tip.h;
      if (!en || puan > en.puan * 1.02) en = { puan, satir, sutun, x0: x + X[0][0], x1: x + X[X.length - 1][0], y0: y + Y[0][0], y1: y + Y[Y.length - 1][0], r: Math.min(tip.w, tip.h) / 2, rw: tip.w / 2, rh: tip.h / 2 };
    }
    if (!en && bek) en = profilUydur(ref, x, y, w, h, bek);
    return en;
  }
  // satır i, sütun j · kose [sol üst, sağ üst, sağ alt, sol alt] varsa ızgara hafif eğik olabilir
  const merkez = (a, i, j) => a.kose ? [0, 1].map((e) => { const u = a.sutun > 1 ? j / (a.sutun - 1) : 0, v = a.satir > 1 ? i / (a.satir - 1) : 0, k = a.kose; return (k[0][e] * (1 - u) + k[1][e] * u) * (1 - v) + (k[3][e] * (1 - u) + k[2][e] * u) * v; }) : [a.sutun > 1 ? a.x0 + (a.x1 - a.x0) * j / (a.sutun - 1) : a.x0, a.satir > 1 ? a.y0 + (a.y1 - a.y0) * i / (a.satir - 1) : a.y0];

  // ---------- okuma ----------
  function koyuluk(im, x, y, rw, rh) {
    let t = 0, n = 0;
    const a = Math.max(2, rw * 0.62), b = Math.max(2, rh * 0.62);
    for (let v = -b; v <= b; v += 1) for (let u = -a; u <= a; u += 1) if ((u / a) ** 2 + (v / b) ** 2 <= 1) { t += pik(im, x + u, y + v); n++; }
    return 1 - t / n / 255;
  }
  // Koyuyu sınırlar: öğrencinin işareti hizalamada basılı çizgiden baskın çıkmasın
  const kirp = (r) => ({ g: r.g.map((v) => (v < 150 ? 150 : v)), w: r.w, h: r.h });
  // Tanıtılan dolu formu boşaltır: dolu yuvarlağın yerine aynı sıradaki en yakın boş yuvarlak konur
  function bosalt(ref, alanlar) {
    const g = ref.g.slice();
    for (const a of alanlar) {
      const rw = a.rw || a.r, rh = a.rh || a.r, v = tabanlar(ref, a, true), X = Math.ceil(rw * 1.3), Y = Math.ceil(rh * 1.3);
      for (let i = 0; i < a.satir; i++) for (let j = 0; j < a.sutun; j++) {
        if (!v[i][j]) continue;
        let en = null;
        for (let i2 = 0; i2 < a.satir; i2++) for (let j2 = 0; j2 < a.sutun; j2++) { if (v[i2][j2]) continue; const ayni = ((a.tur === 'cevap') !== !!a.ters ? j2 === j : i2 === i) ? 0 : 500, u = ayni + Math.abs(i2 - i) + Math.abs(j2 - j); if (!en || u < en[0]) en = [u, i2, j2]; }
        if (!en) continue;
        const [x, y] = merkez(a, i, j).map(Math.round), [x2, y2] = merkez(a, en[1], en[2]).map(Math.round);
        for (let q = -Y; q <= Y; q++) for (let p = -X; p <= X; p++) if (x + p >= 0 && y + q >= 0 && x + p < ref.w && y + q < ref.h && x2 + p >= 0 && y2 + q >= 0 && x2 + p < ref.w && y2 + q < ref.h) g[(y + q) * ref.w + x + p] = ref.g[(y2 + q) * ref.w + x2 + p];
      }
    }
    return { g, w: ref.w, h: ref.h };
  }
  // Şablonu okumaya hazırlar (bir kez; sonuç saklanır)
  function yukle(sablon, ref) {
    // halka çizgisinin yarıçapı: r dıştan ölçülmüş olabilir; şablonda en belirgin çıkan alınır
    const olc = halka(ref), halkaR = sablon.alanlar.map((a) => {
      let en = [8, 0]; // [en az belirginlik, yarıçap]
      for (const o of [0.7, 0.8, 0.87, 0.94, 1, 1.07]) { const h = olc(a.r * o); let t = 0, n = 0; for (let i = 0; i < a.satir; i += a.satir > 12 ? 3 : 1) for (let j = 0; j < a.sutun; j++) { t += Math.min(25, h.yer(...merkez(a, i, j))); n++; } if (t / n > en[0]) en = [t / n, a.r * o]; }
      return en[1];
    });
    return { sablon, ref, halkaR, es: kirp(bosalt(ref, sablon.alanlar)) };
  }
  const ortanca = (l) => l.slice().sort((a, b) => a - b)[l.length >> 1];
  // Alandaki her yuvarlağın boş hâldeki koyuluğu. Aynı harf/rakamı taşıyan sıra boyunca ortanca; ilk form dolu olsa da doğru çıkar.
  function tabanlar(ref, a, doluMu) {
    const rw = a.rw || a.r, rh = a.rh || a.r, v = Array.from({ length: a.satir }, (_, i) => Array.from({ length: a.sutun }, (_, j) => koyuluk(ref, ...merkez(a, i, j), rw, rh)));
    const hepsi = ortanca(v.flat()), boyuna = (a.tur === 'cevap') !== !!a.ters; // cevap: aynı harf sütun boyunca; no/ad: aynı rakam satır boyunca
    return v.map((s, i) => s.map((k, j) => { const es = a.tur === 'kitapcik' ? v.flat() : boyuna ? v.map((z) => z[j]) : v[i], o = es.length > 3 ? ortanca(es) : hepsi; return doluMu ? k - o >= 0.1 : k - o < 0.1 ? k : o; }));
  }
  // Bir sorunun formdaki yeri (sayfaya oranla) → [x, y, w, h]; düzeltme ekranı o satırı gösterir
  function satirKutusu(sablon, bolum, i) {
    const adlar = [...new Set(sablon.alanlar.filter((a) => a.tur === 'cevap').map((a) => a.ad))];
    for (const a of sablon.alanlar) {
      if (a.tur !== 'cevap' || a.ad !== adlar[bolum]) continue;
      const n = a.ters ? a.sutun : a.satir;
      if (i >= n) { i -= n; continue; }
      const p = a.ters ? merkez(a, 0, i) : merkez(a, i, 0), q = a.ters ? merkez(a, a.satir - 1, i) : merkez(a, i, a.sutun - 1), r = (a.rw || a.r) * 1.7;
      return [(Math.min(p[0], q[0]) - r) / sablon.w, (Math.min(p[1], q[1]) - r) / sablon.h, (Math.abs(p[0] - q[0]) + 2 * r) / sablon.w, (Math.abs(p[1] - q[1]) + 2 * r) / sablon.h];
    }
    return null;
  }
  // Şablonun bölümleri (sınavın optik form tanımı)
  function form(sablon) {
    const b = new Map(); let sik = 5;
    for (const a of sablon.alanlar) if (a.tur === 'cevap') { b.set(a.ad, (b.get(a.ad) || 0) + (a.ters ? a.sutun : a.satir)); sik = a.ters ? a.satir : a.sutun; }
    return { sik, bolumler: [...b].map(([ad, soru]) => ({ ad, soru })) };
  }
  globalThis.Sablon = { hazirla, yukle, ilkYer, izgaraBul, satirKutusu, H, homografi, carpit, carp, pik, egri, halka, koyulastir, merkez, form, kagitKoseleri, duzIsik };
})();
