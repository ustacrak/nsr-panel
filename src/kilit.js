/* Hızlı ve kesin yerleştirme: fotoğraftaki yuvarlakları doğrudan bulup formun ızgarasını onlara kilitler. DOM yok; globalThis.Kilit.
   Tek karede göremediğini uydurmaz: her kare bir "gözlem"dir (hangi yuvarlak ne kadar dolu, hangisi hiç görünmedi).
   Aynı kâğıdın gözlemleri birleşir; karar birleşimden verilir.
   gözlem: {net: [Float32Array (satir × sutun; NaN görünmedi)], blok: [0–1 görünürlük], net0: keskinlik, kose, im} */
(function () {
  'use strict';
  const S = globalThis.Sablon;
  const ESIK = 4.5; // halka belirginliği: bundan sonrası yuvarlak

  // Homografiyle hızlı düzleştirme (satır satır artımlı); kare dışı 255 değil "yok": gor 0
  function carpit(r, m, w, h) {
    const g = new Uint8Array(w * h), R = r.g, rw = r.w, X = r.w - 2, Y = r.h - 2;
    for (let y = 0, i = 0; y < h; y++) {
      let a = m[1] * y + m[2], b = m[4] * y + m[5], c = m[7] * y + 1;
      for (let x = 0; x < w; x++, i++, a += m[0], b += m[3], c += m[6]) {
        const u = a / c, v = b / c;
        if (u < 0 || v < 0 || u > X || v > Y) { g[i] = 255; continue; }
        const p = u | 0, q = v | 0, fx = u - p, fy = v - q, k = q * rw + p;
        g[i] = (R[k] * (1 - fx) + R[k + 1] * fx) * (1 - fy) + (R[k + rw] * (1 - fx) + R[k + rw + 1] * fx) * fy;
      }
    }
    return { g, w, h };
  }
  // Bütün sayfada halka belirginliği, iki pikselde bir. Çoğu yer ilk birkaç yönde elenir.
  function harita(im, r) {
    const N = 20, W = im.w, m = S.koyulastir(im), w = W >> 1, h = im.h >> 1, P = new Uint8Array(w * h), k = Math.ceil((Math.ceil(r * 1.42 + 0.5) + 2) / 2);
    const ic = new Int32Array(N), dis = new Int32Array(N); for (let z = 0; z < N; z++) { const a = 2 * Math.PI * ((z * 7) % N) / N, q = r * 1.42 + 0.5; ic[z] = Math.round(Math.sin(a) * r) * W + Math.round(Math.cos(a) * r); dis[z] = Math.round(Math.sin(a) * q) * W + Math.round(Math.cos(a) * q); }
    for (let y = k; y < h - k; y++) for (let x = k, i = 2 * y * W + 2 * k; x < w - k; x++, i += 2) {
      let kotu = 0, t = 0, z = 0;
      for (; z < N; z++) { const f = m[i + ic[z]] - m[i + dis[z]]; if (f <= 5 && ++kotu > 6) break; t += f > 40 ? 40 : f; }
      if (z === N && t > 0) P[y * w + x] = Math.min(255, (N - kotu) / N * t / N * 6);
    }
    return { P, w, h, al: (x, y) => { const a = (x + 1) >> 1, b = (y + 1) >> 1; return a < 0 || b < 0 || a >= w || b >= h ? 0 : P[b * w + a] / 6; } };
  }
  // Çevresindeki en belirgin (4 piksel): aramanın çekim alanını genişletir
  const DISARI = 255; // haritada "karenin dışında, bilinmiyor"
  function genis(H, r, m, pay) {
    const { P, w, h } = H, a = new Uint8Array(w * h), b = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 2, i = y * w + 2; x < w - 2; x++, i++) a[i] = Math.max(P[i - 2], P[i - 1], P[i], P[i + 1], P[i + 2]);
    for (let i = 2 * w; i < w * h - 2 * w; i++) b[i] = Math.min(254, Math.max(a[i - 2 * w], a[i - w], a[i], a[i + w], a[i + 2 * w]));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const X = 2 * x, Y = 2 * y, d = m[6] * X + m[7] * Y + 1, u = (m[0] * X + m[1] * Y + m[2]) / d, v = (m[3] * X + m[4] * Y + m[5]) / d; if (u < pay || v < pay || u > r.w - pay || v > r.h - pay) b[y * w + x] = DISARI; }
    return b;
  }

  // Şablonun bir kez hesaplananları: blok uçlarının çevresinde başka yuvarlak benzeri var mı
  function hazirla(F) {
    if (F.kilit) return F.kilit;
    const al = F.sablon.alanlar, rs = al.map((a, i) => (F.halkaR && F.halkaR[i]) || a.r).sort((p, q) => p - q), r = rs[rs.length >> 1], H = harita(F.ref, r), uclar = [];
    al.forEach((a, n) => {
      const N = a.satir, M = a.sutun;
      if (N * M < 15 || Math.max(N, M) < 5) return;
      const dik = N >= M, sat = dik ? N : M, sut = dik ? M : N, yer = (i, j) => { // ızgaranın dışına da taşar
        const [x0, y0] = S.merkez(a, 0, 0), ix = N > 1 ? S.merkez(a, N - 1, 0) : [x0, y0], jx = M > 1 ? S.merkez(a, 0, M - 1) : [x0, y0], s = N > 1 ? i / (N - 1) : 0, t = M > 1 ? j / (M - 1) : 0;
        if (i >= 0 && j >= 0 && i < N && j < M) return S.merkez(a, i, j);
        return [x0 + (ix[0] - x0) * s + (jx[0] - x0) * t, y0 + (ix[1] - y0) * s + (jx[1] - y0) * t];
      };
      for (const son of [0, 1]) {
        const l = [], derin = Math.min(6, sat - 1);
        for (let i = -2; i < derin; i++) for (let j = -1; j <= sut; j++) {
          const z = son ? sat - 1 - i : i, [x, y] = dik ? yer(z, j) : yer(j, z);
          let g = 1;
          if (i < 0 || j < 0 || j === sut) { let k = 0; for (let p = -4; p <= 4; p += 2) for (let q = -4; q <= 4; q += 2) k = Math.max(k, H.al(x + p, y + q)); g = k > 3 || x < 4 || y < 4 || x > F.ref.w - 4 || y > F.ref.h - 4 ? 0 : -1; }
          if (g) l.push(x, y, g);
        }
        uclar.push({ l });
      }
    });
    return (F.kilit = { r, nokta: uclar.flatMap((u) => u.l) });
  }

  // Sayfanın bütün blok uçları birlikte oylar: tek uç yan sıraya kayabilir, hepsi birden kayamaz.
  // → {m: ref → im, pay: ikinci en iyi yerleşime üstünlük (0–1)} ya da null
  // Karenin dışına düşen yuvarlak "yok" değil "bilinmiyor"dur: yoksa kesik kâğıtta sayfa bir sıra kayık daha iyi görünür.
  function sayfaAra(K, H, w, h, r, m) {
    const olc = Math.hypot(m[0], m[3]), G = genis(H, r, m, (K.r * 1.42 + 3) * olc), W = H.w, l = K.nokta, n = l.length / 3, T = l.reduce((t, v, i) => t + (i % 3 === 2 && v > 0 ? 1 : 0), 0);
    const bak = (x, y, g) => { const a = (x + 1) >> 1, b = (y + 1) >> 1, v = a < 0 || b < 0 || a >= W || b >= H.h ? DISARI : G[b * W + a]; return v === DISARI ? (g > 0 ? 0.75 : 0) : g * (v > 48 ? 1 : v / 48); };
    // üst ve alt yarı ayrı ayrı kaydırılır (eğik duran kâğıtta altı üstünden farklı kayar)
    const tepeler = (ust) => {
      const s = [], U = 78, b = []; for (let i = 0; i < l.length; i += 3) if ((l[i + 1] < h / 2) === ust) b.push(l[i], l[i + 1], l[i + 2]);
      for (let oy = -U; oy <= U; oy += 4) for (let ox = -U; ox <= U; ox += 4) { let t = 0; for (let i = 0; i < b.length; i += 3) t += bak(b[i] + ox, b[i + 1] + oy, b[i + 2]); s.push([ox, oy, t]); }
      s.sort((p, q) => q[2] - p[2]);
      const c = []; for (const q of s) { if (c.length === 5) break; if (!c.some((z) => Math.hypot(z[0] - q[0], z[1] - q[1]) < 14)) c.push(q); }
      return c;
    };
    // köşeleri küçük adımlarla oynat
    const puan = (k) => { const m = S.homografi([[0, 0, ...k[0]], [w, 0, ...k[1]], [w, h, ...k[2]], [0, h, ...k[3]]]); if (!m) return -1e9; let t = 0; for (let i = 0; i < l.length; i += 3) { const x = l[i], y = l[i + 1], d = m[6] * x + m[7] * y + 1; t += bak((m[0] * x + m[1] * y + m[2]) / d, (m[3] * x + m[4] * y + m[5]) / d, l[i + 2]); } return t; };
    const uydur = (o) => {
      let k = o.k, e = o.e;
      const hamle = []; for (const u of [[0, 1, 2, 3], [0, 1], [1, 2], [2, 3], [3, 0], [0], [1], [2], [3]]) for (const d of [0, 1]) hamle.push([u, d]);
      for (const a of [16, 8, 4, 2]) for (let tur = 0; tur < 4; tur++) { let iyi = false; for (const [u, d] of hamle) for (const v of [a, -a]) { const y = k.map((p, i) => (u.includes(i) ? (d ? [p[0], p[1] + v] : [p[0] + v, p[1]]) : p)), q = puan(y); if (q > e + 0.5) { e = q; k = y; iyi = true; break; } } if (!iyi) break; }
      return { k, e };
    };
    const bas = [], U = tepeler(true), A = tepeler(false);
    for (const u of U) for (const a of A) if (Math.hypot(u[0] - a[0], u[1] - a[1]) < 70) { // blok uçları sayfanın ~%35 ve ~%85'inde: kenara uzat
      const k = [[0, 0], [w, 0], [w, h], [0, h]].map(([x, y]) => { const t = (y / h - 0.35) / 0.5; return [x + u[0] + (a[0] - u[0]) * t, y + u[1] + (a[1] - u[1]) * t]; });
      bas.push({ k, e: puan(k) });
    }
    if (!bas.length) return { oran: 0, pay: 0 };
    bas.sort((p, q) => q.e - p.e); bas.length = Math.min(6, bas.length);
    const son = bas.map(uydur).sort((p, q) => q.e - p.e), b = son[0], orta = (k) => [k.reduce((t, p) => t + p[0], 0) / 4, k.reduce((t, p) => t + p[1], 0) / 4], ob = orta(b.k);
    const ikinci = son.find((q) => { const o = orta(q.k); return Math.hypot(o[0] - ob[0], o[1] - ob[1]) > 11; });
    return { m: S.homografi([[0, 0, ...b.k[0]], [w, 0, ...b.k[1]], [w, h, ...b.k[2]], [0, h, ...b.k[3]]]), oran: b.e / T, pay: ikinci ? (b.e - ikinci.e) / T : 1, n };
  }

  // r: gri fotoğraf. bas: ilkYer sonucu ya da aynı kâğıdın önceki yeri → gözlem ya da {neden}
  function kilitle(F, r, bas) {
    const K = hazirla(F), ref = F.ref, z = bas || S.ilkYer(F, r);
    if (!z.length || z[0].puan < 0.2) return { neden: 'FORM_YENI', puan: z.length ? z[0].puan : 0 };
    let en = null;
    // 1) bütün sayfa: blok uçları birlikte. Gerekirse öbür yönler ve kabaca hizalama da denenir.
    for (const b of z.slice(0, 2)) {
      const im = S.duzIsik(carpit(r, b.m, ref.w, ref.h), 60), H = harita(im, K.r), s = sayfaAra(K, H, ref.w, ref.h, r, b.m);
      if (!en || s.oran > en.s.oran) en = { m: b.m, im, H, s };
      if (s.oran > 0.7 && s.pay > 0.05) break;
      if (z[0].puan > 0.6 && z[1] && z[1].puan < z[0].puan - 0.25) break;
    }
    const s = en.s; let { m, im, H } = en;
    if (s.oran < 0.4 || s.pay < 0.012) return { neden: 'KAYIK', puan: z[0].puan, oran: s.oran, pay: s.pay };
    // büyük kayma varsa bir kez daha düzleştir: halkalar yuvarlak, ölçek doğru olsun
    const kayma = Math.max(...[[0, 0], [ref.w, 0], [ref.w, ref.h], [0, ref.h]].map(([x, y]) => { const p = S.H(s.m, x, y); return Math.hypot(p[0] - x, p[1] - y); }));
    let d = s.m;
    if (kayma > 16) { m = S.carp(m, s.m); im = S.duzIsik(carpit(r, m, ref.w, ref.h), 60); H = harita(im, K.r); d = [1, 0, 0, 0, 1, 0, 0, 0]; }
    // 2) her yuvarlak: beklenen yerin çevresindeki en belirgin halka → sayfanın kıvrımı
    const al = F.sablon.alanlar, hep = al.map((a) => { const l = []; for (let i = 0; i < a.satir; i++) for (let j = 0; j < a.sutun; j++) { const c = S.merkez(a, i, j); l.push([c[0], c[1], ...S.H(d, c[0], c[1])]); } return l; });
    let f = () => [0, 0];
    for (const [cap, der, tol] of [[11, 2, 6], [9, 3, 4], [5, 4, 3]]) {
      const dg = [];
      for (const l of hep) for (const c of l) {
        const k = f(c[0], c[1]), x = c[2] + k[0], y = c[3] + k[1]; let e = ESIK, X = 0, Y = 0;
        for (let q = -cap; q <= cap; q += 2) for (let p = -cap; p <= cap; p += 2) { const v = H.al(x + p, y + q); if (v > e) { e = v; X = p; Y = q; } }
        if (e > ESIK) { const gx = Math.round((x + X) / 2) * 2, gy = Math.round((y + Y) / 2) * 2; const sol = H.al(gx - 2, gy), sag = H.al(gx + 2, gy), ust = H.al(gx, gy - 2), alt = H.al(gx, gy + 2), t = (a, b) => { const q = a - 2 * e + b; return q < 0 ? Math.max(-1, Math.min(1, (a - b) / q)) : 0; }; dg.push([c[0], c[1], gx + t(sol, sag) - c[2], gy + t(ust, alt) - c[3], Math.min(1, e / 12)]); }
      }
      if (dg.length < 60) return { neden: 'KAYIK', puan: z[0].puan };
      f = S.egri(dg, ref.w, ref.h, der, tol);
    }
    // 3) blok blok: yuvarlaklar gerçekten orada mı
    // blokların dışındaki boş yerde yuvarlak görünüyorsa sayfa bir sıra kayık oturmuştur
    let dn = 0, dv = 0; for (let i = 0; i < K.nokta.length; i += 3) if (K.nokta[i + 2] < 0) { const x = K.nokta[i], y = K.nokta[i + 1], p = S.H(d, x, y), k = f(x, y), q = S.H(m, p[0], p[1]); if (q[0] < 9 || q[1] < 9 || q[0] > r.w - 9 || q[1] > r.h - 9) continue; dn++; if (H.al(p[0] + k[0], p[1] + k[1]) > ESIK * 1.5) dv++; }
    const dis = dn ? dv / dn : 1;
    const { net, halka, blok, keskin, kare, bulunan } = olc(al, hep, f, im, H, K.r, (x, y) => { const q = S.H(m, x, y); return q[0] < 3 || q[1] < 3 || q[0] > r.w - 3 || q[1] > r.h - 3; });
    // blok uçları: en dıştaki sıra boş kâğıda düşüyor ama bir içerideki duruyorsa ızgara bir sıra kaymıştır
    let uc = 0, ucKotu = 0;
    al.forEach((a, n) => {
      const N = a.satir, M = a.sutun, h = halka[n], v = net[n]; if (N * M < 15) return;
      const hat = (dik, k) => { let g = 0, t = 0; for (let i = 0; i < (dik ? M : N); i++) { const z = dik ? k * M + i : i * M + k; if (v[z] === v[z]) { t++; if (h[z] > ESIK) g++; } } return t > 2 ? g / t : -1; };
      for (const [dik, d, i] of [[1, 0, 1], [1, N - 1, N - 2], [0, 0, 1], [0, M - 1, M - 2]]) { if ((dik ? N : M) < 3) continue; const x = hat(dik, d), y = hat(dik, i); if (x < 0 || y < 0.7) continue; uc++; if (x < 0.3) ucKotu++; }
    });
    const oranB = kare ? bulunan / kare : 0;
    if (oranB < 0.85 || dis > 0.12 || (ucKotu > 1 && ucKotu > uc * 0.12) || (s.pay < 0.05 && dis > 0.06)) return { neden: 'KAYIK', puan: z[0].puan, oran: s.oran, pay: s.pay, dis, oranB, uc: [ucKotu, uc] };
    return { net: olcekle(bosCikar(al, net)), halka, blok, keskin, im, m, yer: hep.map((l) => l.map((c) => [c[4], c[5]])), kose: [[0, 0], [ref.w, 0], [ref.w, ref.h], [0, ref.h]].map(([x, y]) => S.H(m, x, y)), puan: z[0].puan, oran: s.oran, pay: s.pay, dis, oranB, uc: [ucKotu, uc] };
  }
  // Bilinen yerlerdeki yuvarlakların koyuluğu ve belirginliği. disari(x, y): fotoğrafın karesine sığmamış mı
  function olc(al, hep, f, im, H, r, disari) {
    const net = [], blok = [], hepsi = [], halka = []; let kare = 0, bulunan = 0;
    al.forEach((a, n) => {
      let gor = 0; const v = new Float32Array(a.satir * a.sutun), hr = new Float32Array(v.length);
      hep[n].forEach((c, i) => {
        const k = f(c[0], c[1]), x = c[2] + k[0], y = c[3] + k[1], yok = disari(x, y); let e = 0;
        c[4] = x; c[5] = y;
        if (!yok) { kare++; for (let q = -2; q <= 2; q += 2) for (let p = -2; p <= 2; p += 2) e = Math.max(e, H.al(x + p, y + q)); }
        if (e > ESIK) { gor++; bulunan++; }
        hr[i] = e; hepsi.push(e); v[i] = yok ? NaN : koyu(im, x, y, r * 0.66);
      });
      blok.push(gor / hr.length); net.push(v); halka.push(hr);
    });
    hepsi.sort((p, q) => p - q);
    return { net, halka, blok, keskin: hepsi[hepsi.length >> 1], kare, bulunan };
  }
  // Tanıtılan formun kendisi: yerleri bilinir, aranmaz
  function kendisi(F) {
    const al = F.sablon.alanlar, K = hazirla(F), hep = al.map((a) => { const l = []; for (let i = 0; i < a.satir; i++) for (let j = 0; j < a.sutun; j++) { const c = S.merkez(a, i, j); l.push([...c, ...c]); } return l; });
    const o = olc(al, hep, () => [0, 0], F.ref, harita(F.ref, K.r), K.r, () => false);
    return Object.assign(o, { net: olcekle(bosCikar(al, o.net)), im: F.ref });
  }
  function koyu(im, x, y, r) {
    let t = 0, n = 0; const X = Math.round(x), Y = Math.round(y), k = Math.ceil(r);
    for (let q = -k; q <= k; q++) for (let p = -k; p <= k; p++) if (p * p + q * q <= r * r) { const a = X + p, b = Y + q; t += a < 0 || b < 0 || a >= im.w || b >= im.h ? 255 : im.g[b * im.w + a]; n++; }
    return 1 - t / n / 255;
  }
  // Boş yuvarlağın koyuluğu aynı fotoğraftan: aynı harfi/rakamı taşıyanların alt çeyreği (dolular etkilemez)
  function bosCikar(al, net) {
    const ceyrek = (l, o) => { const s = l.filter((v) => v === v).sort((p, q) => p - q); return s.length ? s[Math.floor((s.length - 1) * o)] : NaN; };
    const genel = ceyrek(net.flatMap((v) => [...v]), 0.4);
    return net.map((v, n) => {
      const a = al[n], c = new Float32Array(v.length), harf = (i, j) => ((a.tur === 'cevap') !== !!a.ters ? j : i), gr = new Map();
      v.forEach((k, z) => { const h = harf(Math.floor(z / a.sutun), z % a.sutun); if (!gr.has(h)) gr.set(h, []); gr.get(h).push(k); });
      for (const [h, l] of gr) gr.set(h, l.length >= 5 ? Math.max(genel - 0.08, Math.min(genel + 0.08, ceyrek(l, 0.3))) : genel);
      v.forEach((k, z) => { c[z] = k - gr.get(harf(Math.floor(z / a.sutun), z % a.sutun)); });
      return c;
    });
  }
  // 1 = bu fotoğrafta tam karalanmış yuvarlak; kalem rengi ve ışık farkı ortadan kalkar
  function olcekle(net) {
    const s = net.flatMap((v) => [...v]).filter((v) => v > 0.25).sort((p, q) => p - q), tam = Math.max(0.3, Math.min(0.65, s.length > 4 ? s[s.length >> 1] : 0.45));
    return net.map((v) => v.map((k) => k / tam));
  }

  // ---------- birleştirme ----------
  const DOLU = 0.6, IZ = 0.18;
  // İki gözlem aynı kâğıt mı: işaretlerin ortak görünen yerlerde örtüşme oranı → 0–1, karşılaştırılamıyorsa -1
  function ayniMi(g, h) {
    let n = 0, u = 0;
    g.net.forEach((v, b) => { const z = h.net[b], q = g.halka[b], k = h.halka[b]; for (let i = 0; i < v.length; i++) { if (!(q[i] > ESIK && k[i] > ESIK)) continue; const x = v[i], y = z[i]; if (x > 0.75 || y > 0.75) { n++; if (Math.min(x, y) > 0.35) u++; } } });
    return n < 6 ? -1 : u / n;
  }
  // Gözlemler → tek gözlem: her yuvarlak onu gören karelerin ortalaması. Halkası seçilmeyen yer (parmak, parlama) sayılmaz sayılır.
  function birlestir(l) {
    if (l.length === 1) return l[0];
    const b = l[0].net.map((v, n) => {
      const net = new Float32Array(v.length), halka = new Float32Array(v.length);
      for (let i = 0; i < v.length; i++) {
        let t = 0, w = 0; for (const g of l) { const x = g.net[n][i]; if (x !== x) continue; const a = (g.halka[n][i] > ESIK ? 1 : 0.03) * Math.min(1, g.keskin / 18) ** 2 * (0.3 + g.blok[n]); t += a * x; w += a; if (g.halka[n][i] > halka[i]) halka[i] = g.halka[n][i]; }
        net[i] = w ? t / w : NaN;
      }
      return { net, halka };
    });
    const en = l.reduce((p, q) => (q.keskin * q.blok.reduce((t, v) => t + v, 0) > p.keskin * p.blok.reduce((t, v) => t + v, 0) ? q : p));
    return Object.assign({}, en, { net: b.map((x) => x.net), halka: b.map((x) => x.halka), blok: b.map((x) => x.halka.reduce((t, v) => t + (v > ESIK), 0) / x.halka.length) });
  }

  // ---------- karar ----------
  // Bir sıranın (soru, hane) dolulukları → {s: sıra | -1 boş | -2 birden çok, kesin, iz: silik adayı}
  function sec(f) {
    const s = [...f].map((v, i) => [v === v ? v : 0, i]).sort((p, q) => q[0] - p[0]), [a, i] = s[0], b = s[1] ? s[1][0] : 0, c = s[2] ? s[2][0] : 0;
    if (a < IZ) return { s: -1, kesin: a < 0.15 };
    if (a >= DOLU) return b >= DOLU ? { s: -2, kesin: true } : { s: i, kesin: b < 0.38 };
    if (c > a * 0.5 && c > 0.12) return { s: -1, kesin: false }; // sıranın üstünden çizgi geçmiş
    return b > a * 0.6 ? { s: -2, kesin: false } : { s: i, kesin: a >= 0.3 && b < 0.12 && b < a * 0.35, iz: true }; // tik, nokta, çizik: belirgin ve tekse kesin, silikse bakılmalı
  }
  const ALFABE = { 29: 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ', 26: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 32: 'ABCÇDEFGĞHIİJKLMNOÖPQRSŞTUÜVWXYZ' };
  const SECENEK = { sinif: ['9', '10', '11', '12', 'M'], oturum: ['1', '2', '3', '4'], alan: ['SÖZ', 'SAY', 'EA', 'DİL'], kitapcik: [...'ABCDEFGH'], sube: [...'ABCDEFGHIİJKLMNOPRSTUVYZ'] };
  const SUBE2 = 'ABCDEFGHIİJKLMNOÖPRS'; // iki sütunlu şube: sol A–İ, sağ J–S
  // → {cevaplar: [bölüm], bolumler, kitapcik, no, noIz (silik haneler de sayılırsa), ad, tc, sinif, sube, grup, oturum, alan, noVar, supheli, suph, eksik: [görünmeyen bölüm adları], isaret}
  function karar(F, g) {
    const harf = 'ABCDEFGH', bol = new Map(), suph = [], isaret = [], eksik = [], o = { kitapcik: '', no: '', noIz: '', ad: '', tc: '', sinif: '', sube: '', grup: '', oturum: '', alan: '', noVar: false };
    F.sablon.alanlar.forEach((a, n) => {
      const v = g.net[n], hl = g.halka[n], M = a.sutun, isa = (i, j) => { const y = a.ters ? S.merkez(a, j, i) : S.merkez(a, i, j); isaret.push(y); }, al = (i, j) => (a.ters ? v[j * M + i] : v[i * M + j]), gor = (i, j) => (a.ters ? hl[j * M + i] : hl[i * M + j]) > ESIK;
      const N = a.ters ? a.sutun : a.satir, K = a.ters ? a.satir : a.sutun, sira = (l) => Array.from({ length: l }, (_, i) => i);
      if (g.blok[n] < 0.55) eksik.push(a.tur === 'cevap' ? a.ad : a.tur);
      if (a.tur === 'cevap') {
        let c = '';
        for (const i of sira(N)) {
          const s = sec(sira(K).map((j) => al(i, j))), gorunen = sira(K).filter((j) => gor(i, j)).length; // hiç görünmeyen satıra boş denmez
          if (s.s >= 0) isa(i, s.s); c += s.s >= 0 ? harf[s.s] : s.s === -2 ? '*' : ' ';
          if (!s.kesin || gorunen < K * 0.5) suph.push([a.ad, (bol.get(a.ad) || '').length + i]);
        }
        bol.set(a.ad, (bol.get(a.ad) || '') + c);
      } else if (['no', 'ad', 'tc', 'grup'].includes(a.tur)) {
        let kati = '', iz = '';
        for (const j of sira(K)) {
          const s = sec(sira(N).map((i) => al(i, j))), yaz = (x) => (x === -1 ? ' ' : x === -2 ? '?' : a.tur === 'ad' ? (ALFABE[N] || ALFABE[29])[x] || ' ' : String((x + (a.ilk || 0)) % 10));
          if (s.s >= 0 && !s.iz) isa(s.s, j);
          kati += s.iz || (s.s === -2 && !s.kesin) ? ' ' : yaz(s.s); iz += yaz(s.s);
        }
        const sade = (x) => (a.tur === 'ad' ? x.replace(/\s+/g, ' ').trim() : x.trim());
        if (a.tur === 'no') { o.noVar = true; o.no = sade(kati).replace(/^0+(?=\d)/, ''); o.noIz = sade(iz).replace(/^0+(?=\d)/, ''); } else o[a.tur] = sade(kati);
      } else {
        const s = sec(v);
        if (s.s >= 0) { isa(...(a.ters ? [s.s % M, Math.floor(s.s / M)] : [Math.floor(s.s / M), s.s % M])); o[a.tur] = a.tur === 'sube' && M === 2 ? SUBE2[(s.s % M) * a.satir + Math.floor(s.s / M)] || '' : (SECENEK[a.tur] || SECENEK.kitapcik)[s.s] || ''; }
      }
    });
    const ad = [...bol.keys()], n = F.sablon.alanlar.findIndex((a) => a.tur === 'no');
    o.noGor = n >= 0 && g.blok[n] > 0.9; o.noKesin = o.noGor && !/[ ?]/.test(o.noIz) && o.no === o.noIz; // bütün haneler göründü ve net
    return Object.assign(o, { cevaplar: [...bol.values()], bolumler: [...bol].map(([b, c]) => ({ ad: b, soru: c.length })), supheli: suph.length, suph: suph.map(([b, i]) => [ad.indexOf(b), i]), eksik: [...new Set(eksik)], isaret });
  }
  globalThis.Kilit = { hazirla, kilitle, kendisi, ayniMi, birlestir, karar };
})();
