/* Hazır (yayınevi) optik formları: boş form bir kez tanıtılır, dolu formlar onunla karşılaştırılıp okunur. DOM yok; globalThis.Sablon.
   Gri resim: {g: Uint8Array, w, h}. Şablon: {id, ad, w, h, alanlar} + düzleştirilmiş boş formun gri resmi (ref).
   alan: {tur: 'cevap'|'no'|'ad'|'kitapcik', ad, satir, sutun, x0, y0, x1, y1 (ilk ve son yuvarlağın merkezi, ref pikseli), r, ters}
     cevap: satır = soru, sütun = şık · no: sütun = hane, satır = rakam (ilk: 0 ya da 1) · kitapcik: tek satır ya da tek sütun
     ad: sütun = harf sırası, satır = harf · ters: satır ile sütun yer değiştirmiş basım
   Tanıtılan ilk form dolu olabilir: boş yuvarlağın koyuluğu komşularının ortancasından alınır. */
(function () {
  'use strict';
  const REF_EN = 1200; // düzleştirilmiş resmin kısa kenarı (piksel)

  function hata(kod, ileti) { const e = new Error(ileti); e.kod = kod; return e; }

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
    const say = new Uint32Array(256);
    for (let j = 0; j < kh; j++) for (let i = 0; i < kw; i++) {
      say.fill(0);
      let n = 0;
      for (let y = Math.max(0, (j - 1) * kutu); y < Math.min(r.h, (j + 2) * kutu); y += 2) for (let x = Math.max(0, (i - 1) * kutu); x < Math.min(r.w, (i + 2) * kutu); x += 2) { say[r.g[y * r.w + x]]++; n++; }
      let t = 0, v = 255;
      for (; v > 0; v--) { t += say[v]; if (t >= n * 0.15) break; }
      b[j * kw + i] = Math.max(30, v);
    }
    const g = new Uint8Array(r.w * r.h);
    for (let y = 0; y < r.h; y++) {
      const fy = Math.max(0, Math.min(kh - 1.001, y / kutu - 0.5)), j = Math.floor(fy), ay = fy - j, j2 = Math.min(kh - 1, j + 1);
      for (let x = 0; x < r.w; x++) {
        const fx = Math.max(0, Math.min(kw - 1.001, x / kutu - 0.5)), i = Math.floor(fx), ax = fx - i, i2 = Math.min(kw - 1, i + 1);
        const w = (b[j * kw + i] * (1 - ax) + b[j * kw + i2] * ax) * (1 - ay) + (b[j2 * kw + i] * (1 - ax) + b[j2 * kw + i2] * ax) * ay;
        g[y * r.w + x] = Math.min(255, r.g[y * r.w + x] * 255 / w);
      }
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
  function saglam(es, tol, rnd) { // RANSAC homografi
    let en = null;
    for (let t = 0; t < 400 && es.length >= 4; t++) {
      const s = new Set();
      while (s.size < 4) s.add(Math.floor(rnd() * es.length));
      const m = homografi([...s].map((i) => es[i]));
      if (!m) continue;
      let n = 0;
      for (const e of es) { const p = H(m, e[0], e[1]); if (Math.hypot(p[0] - e[2], p[1] - e[3]) < tol) n++; }
      if (!en || n > en.n) en = { n, m };
      if (en.n > es.length * 0.9) break;
    }
    if (!en) return null;
    let ic = es.filter((e) => { const p = H(en.m, e[0], e[1]); return Math.hypot(p[0] - e[2], p[1] - e[3]) < tol; });
    if (ic.length < 6) return null;
    const m = homografi(ic) || en.m;
    ic = es.filter((e) => { const p = H(m, e[0], e[1]); return Math.hypot(p[0] - e[2], p[1] - e[3]) < tol; });
    return { m, ic };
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
  // Fotoğraf bu forma benziyor mu, nasıl duruyor → {puan 0–1, m}; küçük boyda hızlı bakış
  function kabaca(F, r) {
    const ref = F.es;
    const kr0 = kucult(r, Math.max(1, Math.min(r.w, r.h) / 700)), ko = r.w / kr0.w, kr = kirp(duzIsik(kr0, 40)), { r: kref, kat, yakin } = kabaRef(ref);
    const kose = kagitKoseleri(kr0), tam = [[0, 0], [kr.w - 1, 0], [kr.w - 1, kr.h - 1], [0, kr.h - 1]];
    const birim = Math.min(kr.w, kr.h) / Math.min(ref.w, ref.h); // fotoğraf pikseli / şablon pikseli
    const im = kat.map(([o]) => { const z = Math.max(1, o * birim * 0.9); const q = kucult(kr, z); return [kr.w / q.w, q]; });
    let en = null;
    for (const k0 of kose ? [kose, tam] : [tam]) {
      for (let e = 0; e < 4; e++) { // dört yön: kâğıt ters ya da yan tutulmuş olabilir; önce son bulunan yön
        const d = (e + (F.yon || 0)) % 4;
        let k = [0, 1, 2, 3].map((i) => k0[(i + d) % 4]);
        if (Math.abs(Math.log((uz(k[0], k[1]) / uz(k[0], k[3])) / (ref.w / ref.h))) > 0.5) continue;
        const u = koseUydur(kat[0][1], im[0][1], im[0][0], k, kr.w * (k0 === tam ? 0.06 : 0.02), kr.w * 0.004);
        if (!en || u.puan > en.puan) { en = u; en.d = d; }
        if (!e && F.yon != null && u.puan > 0.75) break;
      }
      if (en && en.puan > 0.6) break;
    }
    if (!en || en.puan < 0.25) return { puan: 0, m: null };
    F.yon = en.d;
    for (const i of [1, 2]) en = koseUydur(kat[i][1], im[i][1], im[i][0], en.k, kr.w * (i === 1 ? 0.006 : 0.003), kr.w * (i === 1 ? 0.0015 : 0.0007));
    let m = homografi([[0, 0, ...en.k[0]], [kref.w, 0, ...en.k[1]], [kref.w, kref.h, ...en.k[2]], [0, kref.h, ...en.k[3]]]);
    // son bakış: ayırt edici parçalar yerinde mi
    const duz = kirp(duzIsik(carpit(kr0, m, kref.w, kref.h), 14));
    const es = yakin.map(([x, y]) => { const a = ara(kref, duz, x, y, 28, 2, 1, 0, 0); return a && a[2] > 0.35 ? [x, y, x + a[0], y + a[1], a[2]] : null; }).filter(Boolean);
    const s = saglam(es, 1.6, rastgele());
    if (!s) return { puan: 0, m: null };
    m = carp(m, s.m);
    return { puan: s.ic.length / yakin.length * s.ic.reduce((t, e) => t + e[4], 0) / s.ic.length, tam: en.puan, m: [ko * m[0], ko * m[1], ko * m[2], ko * m[3], ko * m[4], ko * m[5], m[6], m[7]] };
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
  // Ortanca süzgeci: komşularından belirgin ayrılan düğüm yanlış eşleşmedir
  function ayikla(dugum, yaricap, tol) {
    return dugum.filter((e) => {
      const k = dugum.filter((z) => z !== e && Math.hypot(z[0] - e[0], z[1] - e[1]) < yaricap);
      if (k.length < 3) return true;
      const o = (n) => k.map((z) => z[n]).sort((a, b) => a - b)[k.length >> 1];
      return Math.hypot(e[2] - o(2), e[3] - o(3)) < tol;
    });
  }
  const GUVEN = 0.045; // uçları görülemeyen blokta; uçlar görülürse 1
  const inceBellek = new WeakMap();
  function inceRef(ref) {
    let k = inceBellek.get(ref);
    if (!k) { k = { b6: kucult(ref, 6), b3: kucult(ref, 3), parca: parcalar(ref, 56, 11, 15) }; inceBellek.set(ref, k); }
    return k;
  }
  // Yuvarlak ölçer: (x, y) merkezli r yarıçaplı halka ya da dolu daire ne kadar belirgin (0 yok; 5'ten sonrası yuvarlak)
  function halka(im) {
    const { w, h, g } = im, m = new Uint8Array(w * h), N = 20;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; m[i] = Math.min(110, 255 - (g[i] * 4 + (g[i - 1] + g[i + 1] + g[i - w] + g[i + w]) * 2 + g[i - w - 1] + g[i - w + 1] + g[i + w - 1] + g[i + w + 1]) / 16); }
    return (r) => {
      const cev = (q) => Array.from({ length: N }, (_, k) => Math.round(Math.sin(2 * Math.PI * k / N) * q) * w + Math.round(Math.cos(2 * Math.PI * k / N) * q)), ic = cev(r), dis = cev(r * 1.42 + 0.5), pay = Math.ceil(r * 1.5) + 1;
      // her yönde halka, dışından koyu mu: kaç yön uyuyor ve ortalama fark
      const puan = (i) => { let u = 0, t = 0; for (let k = 0; k < N; k++) { const f = m[i + ic[k]] - m[i + dis[k]]; if (f > 5) u++; t += Math.min(40, f); } return u < N * 0.7 ? 0 : (u / N) * t / N; };
      const yer = (x, y) => { x = Math.round(x); y = Math.round(y); return x < pay || y < pay || x >= w - pay || y >= h - pay ? 0 : puan(y * w + x); };
      return { puan, yer, pay };
    };
  }
  // Bloğun bir ucunun fotoğraftaki yeri: uçtaki satırlar yuvarlak dolu, dışı (satır ve sütun olarak) boş olmalı.
  // Böylece bir sıra ya da bir sütun kayma ayırt edilir. → {ox, oy, pay: en yakın kayık yerleşime üstünlük (satır cinsinden)}
  function ucBul(uc, n, m, son, hr, hi, taban, uzak, d) { // d: satırlar yan yana diziliyse 1
    const l = [], N1 = Math.max(1, m - 1);
    for (let i = -2; i < 4; i++) for (let j = -1; j <= m; j++) {
      const z = son ? n - 1 - i : i, t = z / (n - 1), u = j / N1, a = uc(0, 0), b = uc(0, m - 1), c = uc(n - 1, 0), e = uc(n - 1, m - 1), K = (k) => (a[k] * (1 - u) + b[k] * u) * (1 - t) + (c[k] * (1 - u) + e[k] * u) * t, x = K(0), y = K(1);
      let g = 1; if (i < 0 || j < 0 || j === m) { g = 0; for (let p = -2; p <= 2; p += 2) for (let q = -2; q <= 2; q += 2) g = Math.max(g, hr.yer(x + p, y + q)); g = g > 3 ? 0 : -1; }
      if (g) l.push([x + taban[0], y + taban[1], g]);
    }
    const puan = (ox, oy) => { let t = 0; for (const [x, y, k] of l) t += k * Math.min(8, hi.yer(x + ox, y + oy)); return t / 8 / m; };
    const s = []; let en = [0, 0, -1e9];
    const ux = d ? uzak * 1.8 : uzak, uy = d ? uzak : uzak * 1.8;
    for (let oy = -uy; oy <= uy; oy += 2) for (let ox = -ux; ox <= ux; ox += 2) { const p = puan(ox, oy) - 0.004 * Math.hypot(ox, oy); s.push([ox, oy, p]); if (p > en[2]) en = s[s.length - 1]; }
    const [ex, ey] = en; let oteki = -1e9; for (const q of s) if (Math.hypot(q[0] - ex, q[1] - ey) > uzak * 0.5 && q[2] > oteki) oteki = q[2];
    let X = 0, Y = 0, W = 0; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const g = Math.max(0, puan(ex + a, ey + b) - en[2] * 0.6) ** 2; W += g; X += g * (ex + a); Y += g * (ey + b); }
    return { ox: W ? X / W : ex, oy: W ? Y / W : ey, pay: en[2] < 3.25 ? 0 : en[2] - oteki };
  }
  // Bir bloğun satırlarını (soru, rakam, harf) sırayla izler: her satır komşusundan en çok 1–2 piksel farklı kayar.
  // Basılı soru numarası ve bloğun iki ucu ayırt edicidir; bütün sıra birden kaymış olamaz. → [[dx, dy]] (satır başına)
  // kesin: kay, kesin oturan bloklardan geliyor; ondan ayrılmanın bedeli artar
  function siraIzle(a, ref, im, kay, kesin, olc, rr) {
    const yatay = a.tur === 'cevap' ? !a.ters : a.tur === 'kitapcik' ? a.satir >= a.sutun : !a.ters; // satırlar alt alta mı
    const n = yatay ? a.satir : a.sutun, m = yatay ? a.sutun : a.satir;
    if (n < 5) return null;
    const uc = (i, j) => (yatay ? merkez(a, i, j) : merkez(a, j, i));
    const p0 = uc(0, 0), p1 = uc(n - 1, m - 1), e = yatay ? 1 : 0, d = 1 - e; // e: satırların dizildiği eksen, d: satır boyunca
    const adim = Math.abs(p1[e] - p0[e]) / (n - 1), en = m > 1 ? Math.abs(p1[d] - p0[d]) / (m - 1) : adim;
    const d0 = Math.max(2, Math.min(p0[d], p1[d]) - en * (a.tur === 'cevap' ? 2.1 : 0.7)), d1 = Math.min((d ? ref.h : ref.w) - 3, Math.max(p0[d], p1[d]) + en * 0.7);
    const yari = adim * 0.52, uzak = Math.round(adim * 1.25), DX = [-4, -2, 0, 2, 4], nE = 2 * uzak + 1, nS = nE * DX.length;
    const al = (r2, x, y) => { const X = Math.round(x), Y = Math.round(y); return X < 0 || Y < 0 || X >= r2.w || Y >= r2.h ? 255 : r2.g[Y * r2.w + X]; };
    const su = Math.max(2, (d1 - d0) / 110), sv = Math.max(1.5, yari / 6);
    const maliyet = [], taban = [], orta = (d0 + d1) / 2, kb = Array.from({ length: n }, (_, i) => { const c = uc(i, 0)[e]; return kay(d ? c : orta, d ? orta : c).slice(); });
    // iki ucun yeri yuvarlaklardan kesin görülüyorsa yol oraya çivilenir
    let civi = false;
    if (olc && rr) {
      const hr = olc.ref(rr), hi = olc.im(rr), u0 = ucBul(uc, n, m, false, hr, hi, kb[0], uzak, d), u1 = ucBul(uc, n, m, true, hr, hi, kb[n - 1], uzak, d);
      if (globalThis.AYIKLA) globalThis.AYIKLA(a, kb, u0, u1);
      civi = Math.min(u0.pay, u1.pay) * m > 2.4 && Math.hypot(kb[0][0] + u0.ox - kb[n - 1][0] - u1.ox, kb[0][1] + u0.oy - kb[n - 1][1] - u1.oy) < adim * 1.5;
      if (civi) kb.forEach((k, i) => { const t = i / (n - 1); k[0] += u0.ox * (1 - t) + u1.ox * t; k[1] += u0.oy * (1 - t) + u1.oy * t; });
    }
    for (let i = 0; i < n; i++) {
      const c = uc(i, 0)[e], q = [], k = kb[i]; let t = 0, tt = 0;
      taban.push([Math.round(k[d]), Math.round(k[e])]);
      for (let u = d0; u <= d1; u += su) for (let v = -yari; v <= yari; v += sv) { const b = d ? al(ref, c + v, u) : al(ref, u, c + v); q.push(u, v, b); t += b; tt += b * b; }
      const N = q.length / 3, sd = Math.sqrt(Math.max(1, tt - t * t / N)), s = new Float32Array(nS);
      for (let g = 0; g < DX.length; g++) for (let f = 0; f < nE; f++) {
        const ox = taban[i][0] + DX[g], oy = taban[i][1] + f - uzak; let w = 0, ww = 0, wt = 0;
        for (let z = 0; z < q.length; z += 3) { const u = q[z] + ox, v = c + q[z + 1] + oy, b = d ? al(im, v, u) : al(im, u, v); w += b; ww += b * b; wt += b * q[z + 2]; }
        s[g * nE + f] = (wt - t * w / N) / (sd * Math.sqrt(Math.max(1, ww - w * w / N))) - (kesin ? 0.12 : 0.05) * ((f - uzak) / adim) ** 2; // genel hizalamadan uzaklaşmanın küçük bedeli
      }
      if (civi && (i === 0 || i === n - 1)) for (let g = 0; g < DX.length; g++) for (let f = 0; f < nE; f++) if (Math.abs(f - uzak) > 2 || Math.abs(DX[g]) > 2) s[g * nE + f] -= 1e3;
      maliyet.push(s);
    }
    // en iyi yol (Viterbi); durum mutlak kaymadır, satırlar arası fark cezalı
    let on = maliyet[0].slice(); const iz = [];
    for (let i = 1; i < n; i++) {
      const y = new Float32Array(nS).fill(-1e9), gel = new Int32Array(nS), fx = taban[i][0] - taban[i - 1][0], fy = taban[i][1] - taban[i - 1][1];
      for (let g = 0; g < DX.length; g++) for (let f = 0; f < nE; f++) {
        const u = g * nE + f; let eb = -1e9, eg = 0;
        for (let g2 = Math.max(0, g - 1); g2 <= Math.min(DX.length - 1, g + 1); g2++) for (let k = -2; k <= 2; k++) {
          const f2 = f + fy + k; if (f2 < 0 || f2 >= nE) continue;
          const c = on[g2 * nE + f2] - 0.05 * Math.abs(k) - 0.04 * Math.abs(DX[g] - DX[g2] + fx) / 2;
          if (c > eb) { eb = c; eg = g2 * nE + f2; }
        }
        y[u] = eb + maliyet[i][u]; gel[u] = eg;
      }
      iz.push(gel); on = y;
    }
    let s = on.indexOf(Math.max(...on)); const yol = [], enSon = on[s], fs = s % nE;
    // bir sıra kayık yerleşim de neredeyse bu kadar iyiyse sonuç güvenilmez
    let oteki = -1e9; on.forEach((v, z) => { if (Math.abs(z % nE - fs) > adim * 0.6 && v > oteki) oteki = v; });
    const guven = civi ? 1 : (enSon - oteki) / n;
    for (let i = n - 1; i >= 0; i--) { yol.push([taban[i][0] + DX[Math.floor(s / nE)], taban[i][1] + s % nE - uzak]); if (i) s = iz[i - 1][s]; }
    yol.reverse();
    const duz = yol.map((_, i) => { let x = 0, y = 0, w = 0; for (let k = -2; k <= 2; k++) if (yol[i + k]) { const g = 3 - Math.abs(k); x += yol[i + k][0] * g; y += yol[i + k][1] * g; w += g; } return [x / w, y / w]; });
    return { yatay, guven, kay: duz.map(([x, y]) => (d ? [y, x] : [x, y])) };
  }

  // Fotoğraftaki formu şablona oturtur → {im (şablon boyutunda düz resim), kay(x, y) → [dx, dy] yerel düzeltme, benzerlik}
  // En dar yuvarlak aralığı bilinir: ince arama bunun yarısını geçerse yan sıraya kayar.
  // Kıvrık kâğıt: önce çok büyük parçalar (blok sınırları, başlıklar), sonra küçükler; her adım öncekinin çevresinde arar.
  function hizala(F, r, kaba) {
    const ref = F.es, aralik = F.aralik, en = kaba || kabaca(F, r);
    if (en.puan < 0.2) throw hata('FORM_YOK', 'Bu kâğıt tanıtılan formlara benzemiyor ya da tamamı karede değil.');
    const m = carp(en.m, [1 / K4, 0, 0, 0, 1 / K4, 0, 0, 0]), ham = duzIsik(carpit(r, m, ref.w, ref.h), 60), im = kirp(ham), { b6, b3, parca } = inceRef(ref);
    const adimla = (kr, ki, o, boy, sx, sy, uzak, once, esik) => {
      const c = [], y2 = boy >> 1;
      for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) {
        const x = Math.round(y2 + 1 + (kr.w - boy - 2) * (sx > 1 ? i / (sx - 1) : 0.5)), y = Math.round(y2 + 1 + (kr.h - boy - 2) * (sy > 1 ? j / (sy - 1) : 0.5)), k0 = once ? once(x * o, y * o) : [0, 0];
        const ox = Math.round(k0[0] / o), oy = Math.round(k0[1] / o), a = ara(kr, ki, x, y, boy, uzak, 1, ox, oy);
        if (!a || a[2] < esik) continue;
        // tepe noktasını alt piksele taşı
        const s = (dx, dy) => { const z = ara(kr, ki, x, y, boy, 0, 1, a[0] + dx, a[1] + dy); return z ? z[2] : -1; };
        const tepe = (e, f) => { const d = e - 2 * a[2] + f; return e > -1 && f > -1 && d < 0 ? Math.max(-0.5, Math.min(0.5, 0.5 * (e - f) / d)) : 0; };
        c.push([x * o, y * o, (a[0] + tepe(s(-1, 0), s(1, 0))) * o, (a[1] + tepe(s(0, -1), s(0, 1))) * o, a[2]]);
      }
      return c;
    };
    const buyuk = ayikla(adimla(b6, kucult(im, 6), 6, 72, 4, 6, 4, null, 0.3), 420, 9);
    if (buyuk.length < 6) throw hata('FORM_YOK', 'Form tam oturmadı. Kâğıdı düz tutup yeniden dene.');
    const enCok = Math.max(3, (aralik || 26) * 0.36), kb = alan(buyuk, 170);
    const orta = ayikla(adimla(b3, kucult(im, 3), 3, 76, 6, 9, Math.max(1, Math.round(enCok / 3)), kb, 0.35), 300, 7).concat(buyuk.map((e) => [e[0], e[1], e[2], e[3], e[4] * 0.15]));
    const ko = alan(orta, 105), uz1 = Math.max(3, Math.min(8, Math.floor(enCok)));
    let kucuk = parca.map(([x, y]) => { const k = ko(x, y), a = ara(ref, im, x, y, 56, uz1, 1, Math.round(k[0]), Math.round(k[1])); return a && a[2] > 0.4 ? [x, y, a[0], a[1], a[2]] : null; }).filter(Boolean);
    kucuk = ayikla(kucuk, 260, 5);
    if (kucuk.length < parca.length * 0.35) throw hata('FORM_YOK', 'Form tam oturmadı. Kâğıdı düz tutup yeniden dene.');
    const kay = egri(kucuk.concat(orta.map((e) => [e[0], e[1], e[2], e[3], e[4] * 0.5])), ref.w, ref.h, 3, Math.max(4, (aralik || 26) * 0.3));
    const bellek = (f) => { const c = new Map(); return (r) => { const k = Math.round(r * 2) / 2; if (!c.has(k)) c.set(k, f(k)); return c.get(k); }; };
    const olc = { ref: F.halka || (F.halka = bellek(halka(ref))), im: bellek(halka(ham)) };
    const sira = F.sablon.alanlar.map((a, i) => siraIzle(a, ref, im, kay, false, olc, F.halkaR[i]));
    // Kararsız blok: kesin oturan bloklardan geçen eğriyle bir kez daha bakılır. Yine kararsızsa reddedilir, tahmin edilmez.
    const kesin = sira.map((s, i) => [s, i]).filter(([s]) => s && s.guven >= 0.055);
    if (kesin.length >= 2 && kesin.length < sira.filter(Boolean).length) {
      const dugum = kesin.flatMap(([s, i]) => { const a = F.sablon.alanlar[i]; return s.kay.map((k, z) => [...(s.yatay ? merkez(a, z, (a.sutun - 1) / 2) : merkez(a, (a.satir - 1) / 2, z)), k[0], k[1], 1]); });
      const kay2 = egri(dugum.concat(kucuk.map((e) => [e[0], e[1], e[2], e[3], 0.15])), ref.w, ref.h, 3, Math.max(4, (aralik || 26) * 0.3));
      sira.forEach((s, i) => { if (s && s.guven < 0.055) { const y = siraIzle(F.sablon.alanlar[i], ref, im, kay2, true, olc, F.halkaR[i]); if (y.guven > s.guven) sira[i] = y; } });
    }
    // isim yardımcı bilgidir: belirsizse yalnız o okunmaz (oku)
    if (sira.some((s, i) => s && s.guven < GUVEN && F.sablon.alanlar[i].tur !== 'ad')) throw Object.assign(hata('KAYIK', 'Form tam oturmadı. Kâğıdı düz tut, gölge düşürme.'), { guven: sira.map((s) => s && s.guven) });
    return { im: ham, kay, sira, benzerlik: kucuk.length / parca.length, m };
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
  const aralik = (sablon) => Math.min(...sablon.alanlar.flatMap((a) => [a.sutun > 1 ? Math.abs(a.x1 - a.x0) / (a.sutun - 1) : 99, a.satir > 1 ? Math.abs(a.y1 - a.y0) / (a.satir - 1) : 99]));
  // satır i, sütun j · kose [sol üst, sağ üst, sağ alt, sol alt] varsa ızgara hafif eğik olabilir
  const merkez = (a, i, j) => a.kose ? [0, 1].map((e) => { const u = a.sutun > 1 ? j / (a.sutun - 1) : 0, v = a.satir > 1 ? i / (a.satir - 1) : 0, k = a.kose; return (k[0][e] * (1 - u) + k[1][e] * u) * (1 - v) + (k[3][e] * (1 - u) + k[2][e] * u) * v; }) : [a.sutun > 1 ? a.x0 + (a.x1 - a.x0) * j / (a.sutun - 1) : a.x0, a.satir > 1 ? a.y0 + (a.y1 - a.y0) * i / (a.satir - 1) : a.y0];

  // ---------- okuma ----------
  function koyuluk(im, x, y, rw, rh) {
    let t = 0, n = 0;
    const a = Math.max(2, rw * 0.62), b = Math.max(2, rh * 0.62);
    for (let v = -b; v <= b; v += 1) for (let u = -a; u <= a; u += 1) if ((u / a) ** 2 + (v / b) ** 2 <= 1) { t += pik(im, x + u, y + v); n++; }
    return 1 - t / n / 255;
  }
  // Bir sorunun şıkları: boş formdakine göre ne kadar karardı → {s: indeks | -1 boş | -2 çift, kesin}
  function sec(net) {
    const s = net.map((v, i) => [v, i]).sort((p, q) => q[0] - p[0]), taban = Math.max(0, s[s.length >> 1][0]), t = s[0][0] - taban, i = s[1] ? s[1][0] - taban : 0;
    if (t < 0.15) return { s: -1, kesin: t < 0.09 };
    if (i > 0.15 && i > t * 0.55) return { s: -2, kesin: i > t * 0.7 };
    return { s: s[0][1], kesin: t > 0.22 && i < t * 0.42 };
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
    return { sablon, ref, halkaR, es: kirp(bosalt(ref, sablon.alanlar)), aralik: aralik(sablon), taban: sablon.alanlar.map((a) => tabanlar(ref, a)) };
  }
  const ortanca = (l) => l.slice().sort((a, b) => a - b)[l.length >> 1];
  // Alandaki her yuvarlağın boş hâldeki koyuluğu. Aynı harf/rakamı taşıyan sıra boyunca ortanca; ilk form dolu olsa da doğru çıkar.
  function tabanlar(ref, a, doluMu) {
    const rw = a.rw || a.r, rh = a.rh || a.r, v = Array.from({ length: a.satir }, (_, i) => Array.from({ length: a.sutun }, (_, j) => koyuluk(ref, ...merkez(a, i, j), rw, rh)));
    const hepsi = ortanca(v.flat()), boyuna = (a.tur === 'cevap') !== !!a.ters; // cevap: aynı harf sütun boyunca; no/ad: aynı rakam satır boyunca
    return v.map((s, i) => s.map((k, j) => { const es = a.tur === 'kitapcik' ? v.flat() : boyuna ? v.map((z) => z[j]) : v[i], o = es.length > 3 ? ortanca(es) : hepsi; return doluMu ? k - o >= 0.1 : k - o < 0.1 ? k : o; }));
  }
  const ALFABE = { 29: 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ', 26: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 32: 'ABCÇDEFGĞHIİJKLMNOÖPQRSŞTUÜVWXYZ' };
  // k: hizala sonucu → {cevaplar: [bölüm], bolumler: [{ad, soru}], kitapcik, no, ad, noVar, supheli, isaret: [[x, y]]}
  function oku(F, k) {
    const harf = 'ABCDEFGH', bol = new Map(), isaret = [], suph = []; let no = '', ad = '', kitapcik = '', supheli = 0, noVar = false;
    F.sablon.alanlar.forEach((a, ai) => {
      const tb = F.taban[ai], iz = k.sira && k.sira[ai];
      if (a.tur === 'ad' && iz && iz.guven < GUVEN) return;
      const rw = a.rw || a.r, rh = a.rh || a.r;
      const net = (i, j) => { const [x, y] = merkez(a, i, j), d = iz ? iz.kay[iz.yatay ? i : j] : k.kay(x, y); return koyuluk(k.im, x + d[0], y + d[1], rw, rh) - tb[i][j]; };
      const n = a.ters ? a.sutun : a.satir, m = a.ters ? a.satir : a.sutun, al = (i, j) => (a.ters ? net(j, i) : net(i, j)), koy = (i, j) => isaret.push(a.ters ? merkez(a, j, i) : merkez(a, i, j));
      if (a.tur === 'cevap') {
        let c = '';
        for (let i = 0; i < n; i++) { const s = sec(Array.from({ length: m }, (_, j) => al(i, j))); if (s.s >= 0) koy(i, s.s); c += s.s >= 0 ? harf[s.s] : s.s === -2 ? '*' : ' '; if (!s.kesin) { supheli++; suph.push([a.ad, (bol.get(a.ad) || '').length + i]); } }
        bol.set(a.ad, (bol.get(a.ad) || '') + c); // aynı adlı parçalar tek bölümdür
      } else if (a.tur === 'no' || a.tur === 'ad') {
        const abc = ALFABE[n] || ALFABE[29];
        for (let j = 0; j < m; j++) {
          const s = sec(Array.from({ length: n }, (_, i) => al(i, j)));
          if (s.s >= 0) koy(s.s, j);
          if (a.tur === 'no') { noVar = true; no += s.s >= 0 ? String((s.s + (a.ilk || 0)) % 10) : s.s === -2 ? '?' : ' '; } else ad += s.s >= 0 ? abc[s.s] || ' ' : ' ';
        }
      } else {
        const l = []; for (let i = 0; i < a.satir; i++) for (let j = 0; j < a.sutun; j++) l.push(net(i, j));
        const s = l.length > 1 ? sec(l) : { s: l[0] > 0.2 ? 0 : -1 };
        if (s.s >= 0) { kitapcik = harf[s.s]; isaret.push(merkez(a, Math.floor(s.s / a.sutun), s.s % a.sutun)); }
      }
    });
    return { cevaplar: [...bol.values()], bolumler: [...bol].map(([b, c]) => ({ ad: b, soru: c.length })), kitapcik, no: no.trim().replace(/^0+(?=\d)/, ''), ad: ad.replace(/\s+/g, ' ').trim(), noVar, supheli, isaret, suph: suph.map(([b, i]) => [[...bol.keys()].indexOf(b), i]) };
  }
  // Tanıtılan formun kendisini okur (sihirbazın son adımı)
  const kendisi = (ref) => ({ im: ref, kay: () => [0, 0] });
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
  globalThis.Sablon = { hazirla, yukle, kabaca, hizala, kendisi, izgaraBul, satirKutusu, H, homografi, carpit, pik, egri, halka, merkez, oku, form, kagitKoseleri, duzIsik };
})();
