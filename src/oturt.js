/* Formu fotoğrafa oturtma: kâğıdın kenarına değil basılı desenine bakar. Masa, alttaki deste, tutan el, taşan kenar fark etmez. DOM yok; globalThis.Oturt.
   1) kaba arama: bulanık formun fotoğraftaki yeri, yönü, büyüklüğü (ya da bir önceki karenin yeri)
   2) kabadan inceye: bütün sayfa tek bir yumuşak eğriyle oturur (eğim, perspektif, kâğıdın kıvrımı)
   yer: {m: [a, b, c, d, e, f] kaba (şablon → fotoğraf), p: eğrinin katsayıları} · Oturt.nokta(yer) → (x, y) ⇒ [fotoğraf x, y] */
(function () {
  'use strict';
  const S = globalThis.Sablon, kucult = S.kucult;
  const KABA = 62; // kaba aramada bir nokta (şablon pikseli)
  const KIRP = 185; // öğrencinin karaladığı yuvarlak basılı desenden baskın çıkmasın
  // ---------- şablon ----------
  function sablon(F) {
    if (F.oturt) return F.oturt;
    const ref = { g: F.es.g.map((v) => (v < KIRP ? KIRP : v)), w: F.es.w, h: F.es.h }, kat = {};
    for (const o of [20, 12, 6]) kat[o] = ornekle(esitle(kucult(ref, o), Math.max(3, Math.round(PENCERE / o))), o, o > 6 ? 1500 : o > 2 ? 5000 : 7000, ref);
    const k = kucult(ref, KABA), n = k.g.length, kaba = { n, x: new Float32Array(n), y: new Float32Array(n), v: new Float32Array(n) }; // kaba arama noktaları, karışık sırayla (erken eleme)
    for (let i = 0; i < n; i++) { const z = (i * 197) % n; kaba.x[i] = (z % k.w + 0.5) * ref.w / k.w; kaba.y[i] = (Math.floor(z / k.w) + 0.5) * ref.h / k.h; kaba.v[i] = k.g[z]; }
    return (F.oturt = { w: ref.w, h: ref.h, kat, evre: EVRE.map((e) => parcalar(ref, ...e)), kaba });
  }
  // Her bölge kendi kontrastıyla: koyu başlık, soluk satır gölgesinden baskın çıkmaz. → {g: Float32Array, w, h}
  function esitle(r, k) {
    const { g, w, h } = r, W = w + 1, A = new Float64Array(W * (h + 1)), B = new Float64Array(W * (h + 1)), c = new Float32Array(w * h);
    for (let y = 0, i = 0; y < h; y++) { let a = 0, b = 0; for (let x = 0, q = (y + 1) * W + 1; x < w; x++, i++, q++) { const v = g[i]; a += v; b += v * v; A[q] = A[q - W] + a; B[q] = B[q - W] + b; } }
    for (let y = 0, i = 0; y < h; y++) { const p = Math.max(0, y - k) * W, q = Math.min(h, y + k + 1) * W, H = (q - p) / W; for (let x = 0; x < w; x++, i++) { const x0 = x < k ? 0 : x - k, x1 = x + k + 1 > w ? w : x + k + 1, n = 1 / ((x1 - x0) * H), a = (A[q + x1] - A[p + x1] - A[q + x0] + A[p + x0]) * n, b = (B[q + x1] - B[p + x1] - B[q + x0] + B[p + x0]) * n - a * a; c[i] = (g[i] - a) / (Math.sqrt(b > 0 ? b : 0) + 5); } }
    return { g: c, w, h };
  }
  const PENCERE = 110; // şablon pikseli
  // Katmandaki söz söyleyen noktalar: kenarı olanlar + seyrek düz yerler → {n, x, y, v}
  function ornekle(r, o, adet, ref) {
    const g = r.g, w = r.w, K = 10, L = 14, kova = Array.from({ length: K * L }, () => []), sec = []; // sayfanın her yerinden
    for (let y = 1; y < r.h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; kova[Math.floor(y * L / r.h) * K + Math.floor(x * K / w)].push([Math.abs(g[i + 1] - g[i - 1]) + Math.abs(g[i + w] - g[i - w]) + ((x * 7 + y * 13) % 11) * 0.02, i]); }
    for (const l of kova) { const n1 = Math.round(adet / kova.length); l.sort((a, b) => b[0] - a[0]); if (l.length <= n1) sec.push(...l); else { const u = Math.round(n1 * 0.75); sec.push(...l.slice(0, u)); const ad = (l.length - u) / (n1 - u); for (let i = u; i < l.length; i += ad) sec.push(l[Math.floor(i)]); } }
    const n = sec.length, X = new Float32Array(n), Y = new Float32Array(n), V = new Float32Array(n);
    sec.forEach(([, i], z) => { X[z] = (i % w + 0.5) * o; Y[z] = (Math.floor(i / w) + 0.5) * o; V[z] = g[i]; });
    return { n, x: X, y: Y, v: V, w: ref.w, h: ref.h };
  }

  // ---------- fotoğraf ----------
  const bellek = new WeakMap();
  // Işığı eşitlenmiş fotoğraf ve küçültülmüşleri; fotoğraf başına bir kez
  function foto(r) {
    let f = bellek.get(r); if (f) return f;
    const duz = S.duzIsik(r, Math.max(16, Math.round(Math.max(r.w, r.h) / 28)));
    const ham = duz.g.slice(); for (let i = 0; i < ham.length; i++) if (ham[i] < KIRP) duz.g[i] = KIRP;
    const kat = new Map();
    f = { duz, ham: { g: ham, w: r.w, h: r.h }, al(o) { if (o < 1.25) o = 1; else o = 2 ** (Math.round(Math.log2(o) * 3) / 3); if (!kat.has(o)) kat.set(o, o === 1 ? { r: duz, ox: 1, oy: 1 } : ((k) => ({ r: k, ox: r.w / k.w, oy: r.h / k.h }))(kucult(duz, o))); return kat.get(o); },
      es(o, s) { const k = f.al(o * s); if (!k['e' + o]) k['e' + o] = { r: esitle(k.r, Math.max(3, Math.round(PENCERE / o))), ox: k.ox, oy: k.oy }; return k['e' + o]; } };
    bellek.set(r, f); return f;
  }

  // ---------- eğri ----------
  const TERIM = [1, 3, 6, 10, 15, 21];
  function terim(x, y, w, h, n, c) { const u = 2 * x / w - 1, v = 2 * y / h - 1; let k = 0; for (let d = 0; k < n; d++) for (let j = 0; j <= d; j++) c[k++] = u ** (d - j) * v ** j; return c; }
  function nokta(yer) {
    const { m, p, w, h } = yer, n = p.length / 2, c = new Float64Array(n);
    return (x, y) => { terim(x, y, w, h, n, c); let a = x, b = y; for (let i = 0; i < n; i++) { a += c[i] * p[i]; b += c[i] * p[n + i]; } return [m[0] * a + m[1] * b + m[2], m[3] * a + m[4] * b + m[5]]; };
  }
  // Bir katmanda Gauss-Newton: şablon ile fotoğraf arasındaki fark en aza iner; tutan el gibi uymayan yerler ağırlığını kaybeder
  function ince(yer, K, I, derece, tur, o = {}) {
    const n = TERIM[derece], N = 2 * n, eski = yer.p, en = eski.length / 2, p = new Float64Array(N); for (let i = 0; i < Math.min(n, en); i++) { p[i] = eski[i]; p[n + i] = eski[en + i]; }
    const { m } = yer, { r, ox, oy } = I, g = r.g, w = r.w, c = new Float64Array(n), T = K.n, B = new Float32Array(T * n); for (let z = 0; z < T; z++) { terim(K.x[z], K.y[z], K.w, K.h, n, c); B.set(c, z * n); }
    const V = new Float32Array(T), GX = new Float32Array(T), GY = new Float32Array(T), W = new Float32Array(T).fill(1); let puan = -1, tum = -1, ic = 0;
    for (let t = 0; t <= tur; t++) {
      let sw = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, ha = 0, hb = 0, haa = 0, hbb = 0, hab = 0; ic = 0;
      for (let z = 0; z < T; z++) {
        let a = K.x[z], b = K.y[z]; for (let i = 0, q = z * n; i < n; i++, q++) { a += B[q] * p[i]; b += B[q] * p[n + i]; }
        const X = (m[0] * a + m[1] * b + m[2]) / ox - 0.5, Y = (m[3] * a + m[4] * b + m[5]) / oy - 0.5;
        if (!(X >= 1 && Y >= 1 && X < w - 2 && Y < r.h - 2)) { V[z] = NaN; continue; }
        const x0 = X | 0, y0 = Y | 0, fx = X - x0, fy = Y - y0, i = y0 * w + x0, A = g[i], A1 = g[i + 1], C = g[i + w], C1 = g[i + w + 1];
        V[z] = (A * (1 - fx) + A1 * fx) * (1 - fy) + (C * (1 - fx) + C1 * fx) * fy; ic++;
        const gx = ((g[i + 1] - g[i - 1]) * (1 - fx) + (g[i + 2] - g[i]) * fx) * (1 - fy) / 2 + ((g[i + w + 1] - g[i + w - 1]) * (1 - fx) + (g[i + w + 2] - g[i + w]) * fx) * fy / 2, gy = ((g[i + w] - g[i - w]) * (1 - fy) + (g[i + 2 * w] - g[i]) * fy) * (1 - fx) / 2 + ((g[i + w + 1] - g[i - w + 1]) * (1 - fy) + (g[i + 2 * w + 1] - g[i + 1]) * fy) * fx / 2;
        GX[z] = gx * m[0] / ox + gy * m[3] / oy; GY[z] = gx * m[1] / ox + gy * m[4] / oy;
        const q = W[z], v = V[z], s = K.v[z]; sw += q; sa += q * v; sb += q * s; saa += q * v * v; sbb += q * s * s; sab += q * v * s; ha += v; hb += s; haa += v * v; hbb += s * s; hab += v * s;
      }
      if (ic < T * 0.4) return { yer, puan: -1, ic: ic / T };
      const oa = sa / sw, ob = sb / sw, da = Math.sqrt(Math.max(1e-3, saa / sw - oa * oa)), db = Math.sqrt(Math.max(1e-3, sbb / sw - ob * ob)); puan = (sab / sw - oa * ob) / (da * db);
      tum = (hab - ha * hb / ic) / Math.sqrt(Math.max(1e-3, (haa - ha * ha / ic) * (hbb - hb * hb / ic)));
      if (t === tur) break;
      const sinir = (o.gevsek && t < tur / 2 ? 6 : 2.5), A = Array.from({ length: N }, () => new Float64Array(N + 1)), kz = db / da, top = [], J = new Float64Array(N);
      for (let z = 0; z < T; z++) { if (V[z] !== V[z]) continue; const e = (K.v[z] - ob) / db - (V[z] - oa) / da, u = Math.abs(e) / sinir; W[z] = u < 1 ? (1 - u * u) ** 2 : 0; const q = W[z]; if (!q) continue;
        const a = GX[z] / da, b = GY[z] / da; for (let i = 0, k = z * n; i < n; i++, k++) { J[i] = a * B[k]; J[n + i] = b * B[k]; }
        for (let i = 0; i < N; i++) { const s = q * J[i], R = A[i]; for (let j = i; j < N; j++) R[j] += s * J[j]; R[N] += s * e; } }
      let iz = 0; for (let i = 0; i < N; i++) { for (let j = 0; j < i; j++) A[i][j] = A[j][i]; iz = Math.max(iz, A[i][i]); }
      for (let i = 0; i < N; i++) A[i][i] += iz * 2e-3;
      for (let i = 0; i < N; i++) { const d = A[i][i]; for (let j = i + 1; j < N; j++) { const f = A[j][i] / d; if (f) for (let k = i; k <= N; k++) A[j][k] -= f * A[i][k]; } }
      let bu = 0; for (let i = N - 1; i >= 0; i--) { let s = A[i][N]; for (let j = i + 1; j < N; j++) s -= A[i][j] * J[j]; J[i] = s / A[i][i]; } for (let i = 0; i < N; i++) { p[i] += J[i]; bu = Math.max(bu, Math.abs(J[i])); }
      if (bu < 0.15) t = Math.max(t, tur - 1);
    }
    return { yer: { m, p, w: yer.w, h: yer.h }, puan, tum, ic: ic / T };
  }

  // ---------- parça parça ----------
  // [katman, parçanın yarı eni, aralık, arama payı] şablon pikseli
  const EVRE = [[20, 220, 140, 220, 2], [10, 110, 100, 100, 3], [5, 65, 75, 30, 4], [2.5, 40, 60, 9, 5]];
  // Şablonun parçaları: birim boya getirilmiş desen + ayırt ediciliği (yuvarlak ızgarasının ortası her sıraya benzer, köşesi benzemez)
  const SERT = [0, 0, 0.05, 0.02, 0.01, 0]; // derece başına
  // Resimler kenar payıyla serilir (pay: parça + arama), böylece iç döngüde sınır denetimi gerekmez.
  const ORNEK = 120; // parça başına nokta
  function parcalar(ref, o, yari, ara, pay) {
    const T = kucult(ref, o), k = Math.round(yari / o), u = Math.round(pay / o), P = k + u + 1, W = T.w + 2 * P, H = T.h + 2 * P, l = [], ox = ref.w / T.w, oy = ref.h / T.h;
    const R = { g: new Float32Array(W * H).fill(255), w: W, h: H, mas: new Uint8Array(W * H) }; for (let y = 0; y < T.h; y++) for (let x = 0; x < T.w; x++) { const i = (y + P) * W + x + P; R.g[i] = T.g[y * T.w + x]; R.mas[i] = 1; }
    const I = esitle(R, Math.max(3, Math.round(PENCERE / o))); toplam(I, R.mas);
    const yer = []; for (let y = -k; y <= k; y++) for (let x = -k; x <= k; x++) yer.push([x, y]); const ad = Math.max(1, yer.length / ORNEK), sec = []; for (let i = 0; i < yer.length; i += ad) { const j = Math.floor(i); sec.push(yer[(j * 7919) % yer.length]); }
    const nx = Math.round(ref.w / ara), ny = Math.round(ref.h / ara), K = { l, u, k, P, w: W, h: H, ox, oy };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const cx = P + Math.round((i + 0.5) * T.w / nx), cy = P + Math.round((j + 0.5) * T.h / ny), d = [], v = []; let t = 0;
      for (const [x, y] of sec) { const q = (cy + y) * W + cx + x; if (!R.mas[q]) continue; d.push(y * W + x); v.push(I.g[q]); t += I.g[q]; }
      const n = v.length; if (n < sec.length * 0.4) continue; t /= n; let q = 0; for (let z = 0; z < n; z++) { v[z] -= t; q += v[z] * v[z]; } q = Math.sqrt(q); if (q < Math.sqrt(n) * 0.12) continue;
      const p = { cx, cy, x: (cx - P + 0.5) * ox, y: (cy - P + 0.5) * oy, d: Int32Array.from(d), v: Float32Array.from(v, (z) => z / q), n, kenar: n < sec.length * 0.7 };
      const s = yuzey(p, K, I), E = 2 * u + 1; let ik = 0; for (let b = -u; b <= u; b++) for (let a = -u; a <= u; a++) if (Math.hypot(a, b) * o > 14 && s[(b + u) * E + a + u] > ik) ik = s[(b + u) * E + a + u];
      p.ayirt = Math.max(0.03, 1 - ik); l.push(p);
    }
    return K;
  }
  // Bölge toplamları: görünen nokta sayısı, değer, değerin karesi
  function toplam(I, m) {
    const { w, h, g } = I, W = w + 1, T = new Int32Array(W * (h + 1)), A = new Float64Array(T.length), B = new Float64Array(T.length);
    for (let y = 0, i = 0; y < h; y++) { let t = 0, a = 0, b = 0; for (let x = 0, q = (y + 1) * W + 1; x < w; x++, i++, q++) { if (m[i]) { const v = g[i]; t++; a += v; b += v * v; } else g[i] = 0; T[q] = T[q - W] + t; A[q] = A[q - W] + a; B[q] = B[q - W] + b; } }
    I.T = T; I.A = A; I.B = B; return I;
  }
  // Parçanın her kaymadaki benzerliği (−1…1); görünmeyen kaymalar −1
  function yuzey(P, K, I) {
    const { u, k, w } = K, E = 2 * u + 1, s = new Float32Array(E * E), { d, v, n, cx, cy } = P, { g, T, A, B } = I, W = w + 1, L = 2 * k + 1, az = L * L * (P.kenar ? 0.35 : 0.65), n4 = n & ~3;
    for (let b = -u, i = 0; b <= u; b++) for (let a = -u, q = (cy + b) * w + cx - u; a <= u; a++, q++, i++) {
      const p0 = (cy + b - k) * W + cx + a - k, p1 = p0 + L * W, t = T[p1 + L] - T[p0 + L] - T[p1] + T[p0]; if (t < az) { s[i] = -1; continue; }
      const x = A[p1 + L] - A[p0 + L] - A[p1] + A[p0], y = B[p1 + L] - B[p0 + L] - B[p1] + B[p0]; let C = 0, z = 0;
      for (; z < n4; z += 4) C += g[q + d[z]] * v[z] + g[q + d[z + 1]] * v[z + 1] + g[q + d[z + 2]] * v[z + 2] + g[q + d[z + 3]] * v[z + 3];
      for (; z < n; z++) C += g[q + d[z]] * v[z];
      s[i] = C / Math.sqrt(n * Math.max(0.02, y / t - (x / t) ** 2));
    }
    return s;
  }
  // Fotoğrafı şablonun katmanına serer (kenar payıyla) → ışığı eşitlenmiş {g, w, h, top}, mas
  function ser(f, yer, K) {
    const { w, h, ox, oy, P } = K, I = f.al(ox * olcek(yer)), g = I.r.g, W = I.r.w, H = I.r.h, c = new Float32Array(w * h), mas = new Uint8Array(w * h), N = nokta(yer), A = 8, kw = Math.ceil(w / A) + 1, kh = Math.ceil(h / A) + 1, X = new Float32Array(kw * kh), Y = new Float32Array(kw * kh);
    for (let j = 0; j < kh; j++) for (let i = 0; i < kw; i++) { const q = N((i * A - P + 0.5) * ox, (j * A - P + 0.5) * oy); X[j * kw + i] = q[0] / I.ox - 0.5; Y[j * kw + i] = q[1] / I.oy - 0.5; }
    for (let y = 0; y < h; y++) { const j = y >> 3, v = (y & 7) / A; for (let i = 0; i < kw - 1; i++) {
      const k = j * kw + i, a0 = X[k] * (1 - v) + X[k + kw] * v, a1 = X[k + 1] * (1 - v) + X[k + kw + 1] * v, b0 = Y[k] * (1 - v) + Y[k + kw] * v, b1 = Y[k + 1] * (1 - v) + Y[k + kw + 1] * v, da = (a1 - a0) / A, db = (b1 - b0) / A;
      let a = a0, b = b0; for (let x = i * A, z = y * w + x, son = Math.min(w, x + A); x < son; x++, z++, a += da, b += db) {
        if (!(a >= 0 && b >= 0 && a < W - 1 && b < H - 1)) { c[z] = 230; continue; }
        const p = a | 0, q = b | 0, fx = a - p, fy = b - q, t = q * W + p; c[z] = (g[t] * (1 - fx) + g[t + 1] * fx) * (1 - fy) + (g[t + W] * (1 - fx) + g[t + W + 1] * fx) * fy; mas[z] = 1;
      } } }
    const s = esitle({ g: c, w, h }, Math.max(3, Math.round(PENCERE / ox))); return toplam(s, mas);
  }
  // Tek parça komşu satırı kendi satırı sanabilir, çevresiyle birlikte sanmaz: benzerlikler yakındaki parçalarla ortalanır
  function komsu(K, ham, cap) {
    const n = ham[0].length;
    return K.l.map((P) => { const c = new Float32Array(n); let t = 0; K.l.forEach((q, z) => { const e = ((P.x - q.x) ** 2 + (P.y - q.y) ** 2) / (cap * cap); if (e > 1) return; const g = (1 - e) * q.ayirt, h = ham[z]; t += g; for (let i = 0; i < n; i++) c[i] += g * Math.max(0, h[i]); }); for (let i = 0; i < n; i++) c[i] /= t; return c; });
  }
  // Bir evre: her parça önce en benzediği yere bakar, sonra bütün sayfanın ortak kıvrımına uyan tepeye razı olur
  function evre(f, yer, K, derece, sert = SERT[derece], ortak = 0) {
    const I = ser(f, yer, K), u = K.u, E = 2 * u + 1, l = [], ham = K.l.map((P) => yuzey(P, K, I)), yz = ortak ? komsu(K, ham, ortak) : ham;
    for (let n = 0; n < ham.length; n++) {
      const P = K.l[n], y = yz[n], t = [];
      for (let b = 1; b < E - 1; b++) for (let a = 1; a < E - 1; a++) { const i = b * E + a, v = y[i]; if (v < 0.15) continue; if (v < y[i - 1] || v < y[i + 1] || v < y[i - E] || v < y[i + E] || v < y[i - E - 1] || v < y[i - E + 1] || v < y[i + E - 1] || v < y[i + E + 1]) continue;
        const alt = (p, q) => { const z = p - 2 * v + q; return z < 0 && p > -1 && q > -1 ? Math.max(-0.5, Math.min(0.5, (p - q) / (2 * z))) : 0; }; t.push([(a - u + alt(y[i - 1], y[i + 1])) * K.ox, (b - u + alt(y[i - E], y[i + E])) * K.oy, v]); }
      if (t.length) { t.sort((p, q) => q[2] - p[2]); l.push({ P, t: t.slice(0, 12) }); }
    }
    if (l.length < 12) return null;
    // Ortak kıvrım: önce geniş hoşgörüyle düşük derece, sonra daralarak
    const son = TERIM[derece], m = l.length, B = new Float64Array(m * son), c = new Float64Array(son), pay = u * K.ox * 1.2, tur = 9, FX = new Float64Array(son), FY = new Float64Array(son), sx = new Float64Array(m), sy = new Float64Array(m), sw = new Float64Array(m);
    l.forEach((q, i) => { terim(q.P.x, q.P.y, yer.w, yer.h, son, c); B.set(c, i * son); });
    let say = 0;
    for (let z = 0; z < tur; z++) {
      const n = z < 3 ? TERIM[Math.min(2, derece)] : son, r = pay * (1 - z / tur) + 5, T = Math.max(3, r * 0.35), ic = z ? 2 : 5; say = 0;
      for (let i = 0; i < m; i++) { let kx = 0, ky = 0; for (let j = 0, q = i * son; j < n; j++, q++) { kx += B[q] * FX[j]; ky += B[q] * FY[j]; } let e = null, p = 0; for (const q of l[i].t) { const v = q[2] - 0.5 * ((q[0] - kx) ** 2 + (q[1] - ky) ** 2) / (r * r); if (v > p) { p = v; e = q; } } if (e) { say++; sx[i] = e[0]; sy[i] = e[1]; sw[i] = e[2] * e[2] * Math.sqrt(l[i].P.ayirt); } else sw[i] = 0; }
      if (say < 12) return null;
      for (let t = 0; t < ic; t++) {
        const A = Array.from({ length: n }, (_, i) => { const q = new Float64Array(n + 2); q[i] = 1e-3; return q; }), H = z || t ? T * Math.max(1, (z ? 2 : 4) - t * 0.8) : 1e9;
        for (let i = 0; i < m; i++) {
          if (!sw[i]) continue; const o = i * son; let kx = 0, ky = 0; for (let j = 0; j < n; j++) { kx += B[o + j] * FX[j]; ky += B[o + j] * FY[j]; }
          const e = ((kx - sx[i]) ** 2 + (ky - sy[i]) ** 2) / (H * H); if (e >= 1) continue; const g = sw[i] * (1 - e) ** 2;
          for (let j = 0; j < n; j++) { const q = g * B[o + j], R = A[j]; for (let k = j; k < n; k++) R[k] += q * B[o + k]; R[n] += q * sx[i]; R[n + 1] += q * sy[i]; }
        }
        for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) A[i][j] = A[j][i];
        for (let i = 3; i < n; i++) A[i][i] += sert * A[0][0]; // kâğıt lastik değil: aynı uyumda az kıvrılan yeğlenir
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const f = A[j][i] / A[i][i]; if (f) for (let k = i; k < n + 2; k++) A[j][k] -= f * A[i][k]; }
        for (let i = n - 1; i >= 0; i--) { let a = A[i][n], b = A[i][n + 1]; for (let j = i + 1; j < n; j++) { a -= A[i][j] * FX[j]; b -= A[i][j] * FY[j]; } FX[i] = a / A[i][i]; FY[i] = b / A[i][i]; }
      }
    }
    const F = (x, y) => { terim(x, y, yer.w, yer.h, son, c); let a = 0, b = 0; for (let i = 0; i < son; i++) { a += c[i] * FX[i]; b += c[i] * FY[i]; } return [a, b]; };
    return { yer: birles(yer, F, derece), n: say }; // yeni yer: eski ile kaymanın birleşimi, aynı eğri biçiminde
  }
  // yer ∘ (x + F(x)) → yer
  function birles(yer, F, derece) {
    const n = TERIM[derece], en = yer.p.length / 2, A = Array.from({ length: n }, () => new Float64Array(n + 2)), c = new Float64Array(n), e = new Float64Array(en);
    for (let j = 0; j <= 12; j++) for (let i = 0; i <= 9; i++) { const x = i * yer.w / 9, y = j * yer.h / 12, k = F(x, y), X = x + k[0], Y = y + k[1]; terim(X, Y, yer.w, yer.h, en, e); let a = X - x, b = Y - y; for (let q = 0; q < en; q++) { a += e[q] * yer.p[q]; b += e[q] * yer.p[en + q]; }
      terim(x, y, yer.w, yer.h, n, c); for (let p = 0; p < n; p++) { for (let q = 0; q < n; q++) A[p][q] += c[p] * c[q]; A[p][n] += c[p] * a; A[p][n + 1] += c[p] * b; } }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; if (f) for (let k = i; k < n + 2; k++) A[j][k] -= f * A[i][k]; }
    const p = new Float64Array(2 * n); for (let i = 0; i < n; i++) { p[i] = A[i][n] / A[i][i]; p[n + i] = A[i][n + 1] / A[i][i]; }
    return { m: yer.m, p, w: yer.w, h: yer.h };
  }

  // ---------- kaba arama ----------
  // Kâğıt her yönde durabilir (telefon yan tutulmuş olabilir) → en olası yerler. iz: son görülen yer; verilirse yalnız ona yakın yön ve boy (kâğıt değişir, telefon pek dönmez)
  function ara(M, f, r, adet, iz) {
    const U = Math.max(r.w, r.h), c = [], { n, x: LX, y: LY, v: LV } = M.kaba, X = new Float32Array(n), Y = new Float32Array(n), XI = new Int32Array(n), YI = new Int32Array(n), ILK = Math.min(n, 70), S0 = iz && olcek(iz), A0 = iz && Math.atan2(iz.m[3], iz.m[0]);
    for (let boy = 0.42; boy < 1.5; boy *= 1.14) { // formun boyu, karenin uzun kenarına oranla
      const s = boy * U / M.h; if (iz && Math.abs(Math.log(s / S0)) > 0.22) continue;
      const I = f.al(KABA * s), g = I.r.g, w = I.r.w, h = I.r.h, pay = Math.min(M.w, M.h) * s * 0.3;
      for (let yon = 0; yon < 4; yon++) for (let e = -2; e <= 2; e++) {
        const a = yon * Math.PI / 2 + e * 0.17; if (iz && Math.cos(a - A0) < 0.9) continue;
        const co = Math.cos(a) * s, si = Math.sin(a) * s; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
        for (let i = 0; i < n; i++) { const p = LX[i] - M.w / 2, q = LY[i] - M.h / 2, x = X[i] = (co * p - si * q) / I.ox, y = Y[i] = (si * p + co * q) / I.oy; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        const px = pay / I.ox, py = pay / I.oy, ty0 = Math.min(-y0 - py, h - y1), ty1 = Math.max(-y0, h - y1 + py), tx0 = Math.min(-x0 - px, w - x1), tx1 = Math.max(-x0, w - x1 + px);
        for (let i = 0; i < n; i++) { XI[i] = Math.floor(X[i] + tx0); YI[i] = Math.floor(Y[i] + ty0); }
        for (let ty = ty0, j = 0; ty <= ty1; ty++, j++) for (let tx = tx0, z = 0; tx <= tx1; tx++, z++) {
          let k = 0, A = 0, B = 0, AA = 0, BB = 0, AB = 0, i = 0, p = 0;
          for (let son = ILK; ; son = n) {
            for (; i < son; i++) { const x = XI[i] + z, y = YI[i] + j; if (x < 0 || y < 0 || x >= w || y >= h) continue; const v = g[y * w + x], q = LV[i]; k++; A += v; B += q; AA += v * v; BB += q * q; AB += v * q; }
            p = k < 9 ? 0 : (AB - A * B / k) / Math.sqrt(Math.max(1, (AA - A * A / k) * (BB - B * B / k)));
            if (son === n || p < 0.15) break;
          }
          p *= Math.sqrt(k / n); if (i === n && k > n * 0.6 && p > 0.2) c.push([p, tx * I.ox, ty * I.oy, a, s]);
        }
      }
    }
    c.sort((p, q) => q[0] - p[0]);
    const son = [];
    for (const [p, tx, ty, a, s] of c) { if (son.length >= adet) break; if (son.some((q) => Math.hypot(q.t[0] - tx, q.t[1] - ty) < 60 * s && Math.abs(q.t[2] - a) < 0.2 && Math.abs(Math.log(q.t[3] / s)) < 0.15)) continue;
      if (!iz && son.some((q) => Math.cos(q.t[2] - a) > 0.8 && Math.abs(Math.log(q.t[3] / s)) < 0.25)) continue; // her yön ve boydan bir aday: kaba benzerlik aldatır, sıralamayı ince belirler
      const co = Math.cos(a) * s, si = Math.sin(a) * s; son.push({ t: [tx, ty, a, s], puan: p, yer: { m: [co, -si, tx - co * M.w / 2 + si * M.h / 2, si, co, ty - si * M.w / 2 - co * M.h / 2], p: new Float64Array(6), w: M.w, h: M.h } }); }
    return son;
  }
  const olcek = (yer) => { const { m, p } = yer, n = p.length / 2, a = 1 + 2 * p[1] / yer.w, d = 1 + 2 * p[n + 2] / yer.h; return Math.sqrt(Math.abs(m[0] * m[4] - m[1] * m[3]) * Math.abs(a * d)); };
  // Oturuşun puanı: bütün sayfada desenin benzerliği (−1…1), hiçbir yer bağışlanmaz
  const puanla = (M, f, yer, o) => ince(yer, M.kat[o], f.es(o, olcek(yer)), TERIM.indexOf(yer.p.length / 2), 0).tum;
  // Formun fotoğraftaki olası yerleri, en iyisi önce → [{yer, puan}]
  // tam: taranmış sayfa; form kareyi doldurur, yalnız dört yönden hangisi olduğu bilinmez
  function adaylar(F, r, iz, tam) {
    const M = sablon(F), f = foto(r);
    const l = ara(M, f, r, iz ? 5 : 12, iz).map((x) => ince(x.yer, M.kat[20], f.es(20, olcek(x.yer)), 1, 6).yer);
    const sec = [l[0], ...sirala(M, f, l.slice(1), 20).slice(0, 3).map((x) => x.yer)].filter(Boolean); // ilk bakışta en benzeyen + ince bakışta en benzeyenler
    if (tam) for (let yon = 0; yon < 4; yon++) {
      const yan = yon % 2, k = Math.min((yan ? r.h : r.w) / M.w, (yan ? r.w : r.h) / M.h), co = [1, 0, -1, 0][yon] * k, si = [0, 1, 0, -1][yon] * k;
      sec.push({ m: [co, -si, r.w / 2 - co * M.w / 2 + si * M.h / 2, si, co, r.h / 2 - si * M.w / 2 - co * M.h / 2], p: new Float64Array(6), w: M.w, h: M.h });
    }
    const s = sirala(M, f, sec.map((y) => evreler(M, f, y, [0])), 20);
    return s.length ? [...s.filter((x, i) => !i || x.puan > 0.15), { yer: sec[0], puan: 0 }, { yer: (evre(f, sec[0], M.evre[0], 2, 0.4) || { yer: sec[0] }).yer, puan: 0 }] : s;
  }
  const evreler = (M, f, yer, l, ortak = 0) => { for (const k of l) { const z = yer && evre(f, yer, M.evre[k], EVRE[k][4], undefined, ortak); ortak = 0; if (!z) return null; yer = z.yer; } return yer; };
  const sirala = (M, f, l, o) => l.filter(Boolean).map((yer) => ({ yer, puan: puanla(M, f, yer, o) })).sort((p, q) => q.puan - p.puan);
  // r: gri fotoğraf, o: {onceki: [yer], yalniz, aday, hak: en çok kaç varsayım (kamerada az, yoksa hepsi)} → {yer, puan, uyum, zayif, parca: denetle sonucu} ya da null
  function oturt(F, r, o = {}) {
    const M = sablon(F), f = foto(r);
    const bitir = (yer) => { const puan = yer ? puanla(M, f, yer, 6) : 0; if (puan < 0.2) return null; const parca = denetle(f, yer, M.evre[2]); return Object.assign({ yer, puan, parca }, uyum(parca, M)); };
    if (o.onceki && o.onceki.length) {
      const l = sirala(M, f, o.onceki.map((y) => evreler(M, f, kaba(y), [1])), 12), s = l.length && l[0].puan > 0.4 ? bitir(evreler(M, f, l[0].yer, [2, 3])) : null;
      if (s || o.yalniz) return s;
    }
    // Yuvarlak sıraları birbirine benzer, sayfanın bir köşesi bir satır kayık da oturabilir. Bu formun iyi oturduğunda
    // vardığı düzeye ulaşana dek sıradaki varsayım denenir, en iyisi kalır.
    let en = null; const l = [], yeter = () => en && en.zayif > (M.iyi ? M.iyi * 0.9 : SAGLAM), dene = (yer) => { const s = bitir(evreler(M, f, yer, [2, 3])); if (s && (!en || s.uyum + s.zayif > en.uyum + en.zayif)) en = s; };
    const ayni = (p, q) => { const a = nokta(p), b = nokta(q), s = olcek(p) * 6; return [[0.1, 0.1], [0.9, 0.1], [0.5, 0.5], [0.1, 0.9], [0.9, 0.9]].every(([x, y]) => { const u = a(x * M.w, y * M.h), v = b(x * M.w, y * M.h); return Math.hypot(u[0] - v[0], u[1] - v[1]) < s; }); };
    let hak = o.hak || 6; const ad = o.aday || adaylar(F, r);
    for (const ortak of [260, 0]) for (const x of ad) {
      if (!hak || yeter()) break; const yer = evreler(M, f, x.yer, [1, 1], ortak); if (!yer || l.some((q) => ayni(q, yer))) continue; // başka yoldan aynı yere vardı
      l.push(yer); hak--; dene(yer);
    }
    if (en && !yeter() && !o.hak) dene(evreler(M, f, kaba(en.yer), [1, 1], 180));
    if (en) M.iyi = Math.max(M.iyi || 0, en.zayif);
    return en;
  }
  const SAGLAM = 0.5; // form daha tanınmıyorken: en zayıf bölgeler bundan iyiyse sayfa kesin yerindedir
  // Parçaların yerine uyumu, ayırt edici olanlar ağır basar. Kayık oturuş genel puanda gizlenir, burada gizlenmez.
  // → {uyum: bütün sayfa, zayif: en zayıf üç bölgenin ortalaması (sayfa 3×4 bölge)}; ikisi de −1…1
  function uyum(l, M) {
    const t = new Float64Array(12), w = new Float64Array(12), n = new Float64Array(12); let T = 0, W = 0;
    for (const d of l) if (d.iyi > -1) { const z = Math.min(3, Math.floor(d.y / M.h * 4)) * 3 + Math.min(2, Math.floor(d.x / M.w * 3)); t[z] += d.ayirt * d.iyi; w[z] += d.ayirt; n[z]++; T += d.ayirt * d.iyi; W += d.ayirt; }
    const b = [...t].map((v, z) => (n[z] > 4 ? v / w[z] : 1)).sort((p, q) => p - q).slice(0, 3);
    return { uyum: W ? T / W : 0, zayif: Math.min(1, b.reduce((p, q) => p + q, 0) / 3) };
  }
  // Kâğıdın düz hâli (saklanacak resim)
  function duzlestir(f, yer, w, h) {
    const N = nokta(yer), g = f.ham.g, W = f.ham.w, H = f.ham.h, c = new Uint8Array(w * h), A = 16;
    for (let y0 = 0; y0 < h; y0 += A) for (let x0 = 0; x0 < w; x0 += A) {
      const p = N(x0 + 0.5, y0 + 0.5), q = N(x0 + A + 0.5, y0 + 0.5), s = N(x0 + 0.5, y0 + A + 0.5), t = N(x0 + A + 0.5, y0 + A + 0.5);
      for (let y = 0; y < A && y0 + y < h; y++) { const v = y / A, ax = p[0] + (s[0] - p[0]) * v, ay = p[1] + (s[1] - p[1]) * v, dx = (q[0] + (t[0] - q[0]) * v - ax) / A, dy = (q[1] + (t[1] - q[1]) * v - ay) / A; for (let x = 0; x < A && x0 + x < w; x++) {
        const a = ax + dx * x - 0.5, b = ay + dy * x - 0.5, z = (y0 + y) * w + x0 + x; if (!(a >= 0 && b >= 0 && a < W - 1 && b < H - 1)) { c[z] = 255; continue; } const i = a | 0, j = b | 0, fx = a - i, fy = b - j, k = j * W + i; c[z] = (g[k] * (1 - fx) + g[k + 1] * fx) * (1 - fy) + (g[k + W] * (1 - fx) + g[k + W + 1] * fx) * fy; } }
    }
    return { g: c, w, h };
  }
  // Önceki karenin yerinden yalnız düzlemi al: kıvrım kâğıttan kâğıda değişir
  function kaba(yer) { const p = new Float64Array(12), n = yer.p.length / 2; for (let i = 0; i < 6; i++) { p[i] = yer.p[i]; p[6 + i] = yer.p[n + i]; } return { m: Array.from(yer.m), p, w: yer.w, h: yer.h }; }
  // Oturmuş sayfanın denetimi: parça yerinde mi (iyi), yoksa bir sıra ötede mi daha çok benziyor (kotu)
  function denetle(f, yer, K) {
    const I = ser(f, yer, K), u = K.u, E = 2 * u + 1, l = [];
    for (const P of K.l) { const y = yuzey(P, K, I); let i0 = -1, i1 = -1; for (let b = -u; b <= u; b++) for (let a = -u; a <= u; a++) { const v = y[(b + u) * E + a + u], d = Math.hypot(a * K.ox, b * K.oy); if (d < 7.5) i0 = Math.max(i0, v); else if (d > 14) i1 = Math.max(i1, v); } l.push({ x: P.x, y: P.y, iyi: i0, kotu: i1, ayirt: P.ayirt }); }
    return l;
  }
  globalThis.Oturt = { SAGLAM, sablon, foto, oturt, adaylar, denetle, duzlestir, nokta, evre, ince, ara, olcek, EVRE };
})();
