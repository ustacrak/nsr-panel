/* Yeni bir optik formda yuvarlakları kendisi bulur, bölümlere ayırır, kâğıdı bu sıralara göre düzleştirir. DOM yok; globalThis.Bolge.
   bölüm: {satir, sutun, kose: [sol üst, sağ üst, sağ alt, sol alt yuvarlağın merkezi], r} */
(function () {
  'use strict';
  const S = globalThis.Sablon;
  const ortanca = (l) => l.slice().sort((a, b) => a - b)[l.length >> 1];

  // ---------- yuvarlak bulma ----------
  // Çizgi halkası ya da dolu daire: çevresi dışına göre koyu olan yerler → [{x, y, p}]
  // hizli: yalnız düzleştirme için kaba bakış
  function yuvarlaklar(ref, bilinenR, hizli) {
    const { w, h } = ref, olc = S.halka(ref);
    const tara = (r, adim) => {
      const { puan, pay: k } = olc(r), P = new Float32Array(w * h);
      for (let y = k; y < h - k; y += adim) for (let x = k; x < w - k; x += adim) P[y * w + x] = puan(y * w + x);
      const c = [], q = Math.max(3, Math.round(r * 0.9));
      for (let y = k; y < h - k; y += adim) for (let x = k; x < w - k; x += adim) {
        const p = P[y * w + x]; if (p < 5) continue;
        let en = true;
        for (let b = -q; b <= q && en; b += adim) for (let a = -q; a <= q; a += adim) { const z = P[(y + b) * w + x + a]; if (z > p || (z === p && (b < 0 || (b === 0 && a < 0)))) { en = false; break; } }
        if (en) c.push({ x, y, p });
      }
      return c;
    };
    // yarıçap: en çok, en güçlü yuvarlağı veren
    let R = bilinenR;
    if (!R) {
      const top = (r, adim) => tara(r, adim).reduce((s, z) => s + Math.min(25, z.p), 0) * Math.sqrt(r);
      let en = null;
      for (let q = 5; q <= 19; q += 1.5) { const v = top(q, 4); if (!en || v > en.v) en = { v, q }; }
      R = en.q; en = null;
      for (const q of [R - 1.5, R - 0.75, R, R + 0.75, R + 1.5]) { const v = top(q, 3); if (!en || v > en.v) en = { v, q }; }
      R = en.q;
    }
    const { puan, pay } = olc(R), k = pay + 3;
    // verilen noktada gerçekten yuvarlak (boş ya da dolu) var mı
    const varMi = (x, y) => { x = Math.round(x); y = Math.round(y); if (x < k || y < k || x >= w - k || y >= h - k) return false; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) if (puan((y + b) * w + x + a) >= 5) return true; return false; };
    return { r: R, liste: tara(R, hizli ? 2 : 1), varMi };
  }

  // ---------- ızgaralar ----------
  // Komşu aralığı düzenli olan yuvarlakları bir araya getirir → bölümler
  function bolumler(yv) {
    const { r, liste: c } = yv, kutu = r * 5, H = new Map();
    c.forEach((z, i) => { const k = Math.floor(z.x / kutu) + ':' + Math.floor(z.y / kutu); if (!H.has(k)) H.set(k, []); H.get(k).push(i); });
    const yakin = (z) => { const l = [], a = Math.floor(z.x / kutu), b = Math.floor(z.y / kutu); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of H.get((a + i) + ':' + (b + j)) || []) l.push(k); return l; };
    // sağ ve alt komşular (hepsi; hangisinin ızgaraya ait olduğunu aralık söyler)
    const sag = [], alt = [];
    c.forEach((z, i) => {
      for (const j of yakin(z)) {
        const dx = c[j].x - z.x, dy = c[j].y - z.y;
        if (dx > r * 1.9 && dx < r * 4.6 && Math.abs(dy) < dx * 0.16) sag.push([i, j, dx]);
        if (dy > r * 1.9 && dy < r * 4.6 && Math.abs(dx) < dy * 0.16) alt.push([i, j, dy]);
      }
    });
    // Bir formda birkaç ayrı aralık olabilir (isim sık, dersler seyrek): en sık görülenlerin her biri ayrı denenir
    const tepe = (l) => {
      const h = new Float32Array(Math.ceil(r * 4.6) + 4); for (const [, , v] of l) { const k = Math.round(v); h[k] += 1; h[k - 1] += 0.6; h[k + 1] += 0.6; }
      const t = []; [...h.keys()].sort((p, q) => h[q] - h[p]).forEach((k) => { if (t.length < 3 && h[k] > Math.max(12, h[t[0] || k] * 0.08) && !t.some((q) => Math.abs(q - k) < q * 0.09)) t.push(k); });
      return t.length ? t : [Math.round(r * 2.6)];
    };
    const TX = tepe(sag), TY = tepe(alt), DX = TX[0], DY = TY[0], hepsi = [];
    for (const dx of TX) for (const dy of TY) {
      const ko = c.map(() => [null, null, null, null]); // sağ, sol, alt, üst
      const bagla = (l, d, e) => { for (const [i, j, v] of l) { const f = Math.abs(v - d); if (f > d * 0.13) continue; if (!ko[i][e] || f < ko[i][e][1]) ko[i][e] = [j, f]; if (!ko[j][e + 1] || f < ko[j][e + 1][1]) ko[j][e + 1] = [i, f]; } };
      bagla(sag, dx, 0); bagla(alt, dy, 2);
      const gor = new Uint8Array(c.length), l = [];
      for (let i = 0; i < c.length; i++) if (!gor[i]) { const z = izgara(c, ko, gor, i); if (z) l.push(z); }
      hepsi.push(...birlestir(l, dx, dy, r).flatMap((z) => ayikla(z, yv.varMi)).filter((z) => z.satir * z.sutun >= 10 && z.satir > 1 && z.sutun > 1));
    }
    // en çok yuvarlağı açıklayan kazanır
    const b0 = [], alan = (q, z) => { const K = (k) => { const X = k.kose.map((n) => n[0]), Y = k.kose.map((n) => n[1]); return [Math.min(...X) - r, Math.min(...Y) - r, Math.max(...X) + r, Math.max(...Y) + r]; }, A = K(q), B = K(z); return Math.max(0, Math.min(A[2], B[2]) - Math.max(A[0], B[0])) * Math.max(0, Math.min(A[3], B[3]) - Math.max(A[1], B[1])) / ((B[2] - B[0]) * (B[3] - B[1])); };
    hepsi.sort((p, q) => q.nokta.length * q.dolu - p.nokta.length * p.dolu).forEach((z) => { if (!b0.some((q) => alan(q, z) > 0.12)) b0.push(z); });
    const b = buyut(b0, yv.varMi, r);
    return { DX, DY, r, bolumler: b.map((z) => Object.assign(z, { r })).sort((p, q) => p.kose[0][1] - q.kose[0][1] || p.kose[0][0] - q.kose[0][0]) };
  }
  // Noktalara satır/sütun numarası verir (genişlik öncelikli yürüyüş), sonra x = a + b·j + c·i + d·i·j oturtur
  function izgara(c, ko, gor, bas) {
    const sira = [[bas, 0, 0]], nokta = []; gor[bas] = 1;
    for (let k = 0; k < sira.length; k++) {
      const [i, s, t] = sira[k]; nokta.push([s, t, c[i].x, c[i].y]);
      [[0, 1], [0, -1], [1, 0], [-1, 0]].forEach(([a, b], e) => { const q = ko[i][e]; if (q && !gor[q[0]]) { gor[q[0]] = 1; sira.push([q[0], s + a, t + b]); } });
    }
    return nokta.length < 2 ? null : oturt(nokta);
  }
  function oturt(nokta) {
    let s0 = Math.min(...nokta.map((p) => p[0])), s1 = Math.max(...nokta.map((p) => p[0])), t0 = Math.min(...nokta.map((p) => p[1])), t1 = Math.max(...nokta.map((p) => p[1]));
    // kenarda tek tük kalan yanlış satır/sütun
    for (let d = true; d;) {
      d = false;
      const say = (e, v) => nokta.filter((p) => p[e] === v).length, W = t1 - t0 + 1, Y = s1 - s0 + 1;
      if (Y > 1 && W > 2) { if (say(0, s0) < W * 0.4) { nokta = nokta.filter((p) => p[0] !== s0); s0++; d = true; } else if (say(0, s1) < W * 0.4) { nokta = nokta.filter((p) => p[0] !== s1); s1--; d = true; } }
      if (!d && W > 1 && Y > 2) { if (say(1, t0) < Y * 0.4) { nokta = nokta.filter((p) => p[1] !== t0); t0++; d = true; } else if (say(1, t1) < Y * 0.4) { nokta = nokta.filter((p) => p[1] !== t1); t1--; d = true; } }
      if (nokta.length < 2) return null;
    }
    const satir = s1 - s0 + 1, sutun = t1 - t0 + 1;
    const f = (e) => { // sağlamlaştırılmış en küçük kareler
      const T = (p) => [1, p[1] - t0, p[0] - s0, (p[1] - t0) * (p[0] - s0)].map((v, i) => ((i === 1 || i === 3) && sutun < 2) || ((i === 2 || i === 3) && satir < 2) || (i === 3 && (satir < 3 || sutun < 3)) ? 0 : v);
      let ag = nokta.map(() => 1), k = null;
      for (let z = 0; z < 6; z++) {
        const A = [0, 1, 2, 3].map((i) => { const q = [0, 0, 0, 0, 0]; q[i] = 1e-6; return q; });
        nokta.forEach((p, n) => { const b = T(p); for (let i = 0; i < 4; i++) { for (let j = 0; j < 4; j++) A[i][j] += ag[n] * b[i] * b[j]; A[i][4] += ag[n] * b[i] * p[e]; } });
        for (let i = 0; i < 4; i++) { let q = i; for (let j = i + 1; j < 4; j++) if (Math.abs(A[j][i]) > Math.abs(A[q][i])) q = j; [A[i], A[q]] = [A[q], A[i]]; for (let j = 0; j < 4; j++) if (j !== i) { const g = A[j][i] / A[i][i]; for (let u = i; u < 5; u++) A[j][u] -= g * A[i][u]; } }
        k = A.map((q, i) => q[4] / q[i]);
        ag = nokta.map((p) => { const b = T(p), u = (b.reduce((t, v, i) => t + v * k[i], 0) - p[e]) / 4; return u * u < 1 ? (1 - u * u) ** 2 : 0.01; });
      }
      return (j, i) => k[0] + k[1] * j + k[2] * i + k[3] * i * j;
    };
    const X = f(2), Y = f(3), n = (i, j) => [X(j, i), Y(j, i)];
    return { satir, sutun, nokta: nokta.map((p) => [p[0] - s0, p[1] - t0, p[2], p[3]]), dolu: nokta.length / (satir * sutun), kose: [n(0, 0), n(0, sutun - 1), n(satir - 1, sutun - 1), n(satir - 1, 0)] };
  }
  // Yuvarlak taşımayan satır/sütunları (soru numarası, başlık yazısı) atar; ortadaysa bölümü oradan böler
  function ayikla(b, varMi) {
    const V = Array.from({ length: b.satir }, (_, i) => Array.from({ length: b.sutun }, (_, j) => varMi(...yer(b, i, j))));
    const parcala = (s0, s1, t0, t1) => {
      if (s1 < s0 || t1 < t0) return [];
      const W = t1 - t0 + 1, Y = s1 - s0 + 1;
      const sut = Array.from({ length: W }, (_, j) => { let n = 0; for (let i = s0; i <= s1; i++) n += V[i][t0 + j]; return n / Y; }), sat = Array.from({ length: Y }, (_, i) => { let n = 0; for (let j = t0; j <= t1; j++) n += V[s0 + i][j]; return n / W; });
      const esik = 0.68, kb = (l) => { const c = []; let bas = -1; l.forEach((v, i) => { if (v >= esik && bas < 0) bas = i; if ((v < esik || i === l.length - 1) && bas >= 0) { c.push([bas, v >= esik ? i : i - 1]); bas = -1; } }); return c; };
      const cs = kb(sut);
      if (cs.length !== 1 || cs[0][1] - cs[0][0] + 1 !== W) return cs.flatMap(([a, z]) => parcala(s0, s1, t0 + a, t0 + z));
      // tek satırlık eksik (hepsi karalanmış, buruşuk) bölmez; iki satır üst üste eksikse böler
      const yumusak = sat.map((v, i) => (v < esik && i > 0 && i < Y - 1 && sat[i - 1] >= esik && sat[i + 1] >= esik && v >= 0.25 ? 1 : v)), ss = kb(yumusak);
      if (ss.length !== 1 || ss[0][1] - ss[0][0] + 1 !== Y) return ss.flatMap(([a, z]) => parcala(s0 + a, s0 + z, t0, t1));
      const nokta = []; for (let i = s0; i <= s1; i++) for (let j = t0; j <= t1; j++) { const n = b.nokta.find((q) => q[0] === i && q[1] === j); if (n && V[i][j]) nokta.push([i, j, n[2], n[3]]); }
      if (nokta.length < Math.max(2, W * Y * 0.45)) return [];
      return [{ satir: Y, sutun: W, dolu: nokta.length / (W * Y), nokta: nokta.map((n) => [n[0] - s0, n[1] - t0, n[2], n[3]]), kose: [yer(b, s0, t0), yer(b, s0, t1), yer(b, s1, t1), yer(b, s1, t0)] }];
    };
    return parcala(0, b.satir - 1, 0, b.sutun - 1);
  }
  // Kenarda silik kalmış satır/sütunu geri alır; komşu dersler aynı boydaysa daha hoşgörülü bakar
  function buyut(l, varMi, r) {
    const oran = (b, e, v) => { let n = 0; const N = e ? b.satir : b.sutun; for (let k = 0; k < N; k++) n += varMi(...(e ? yer(b, k, v) : yer(b, v, k))); return n / N; };
    const uzat = (b, e, son) => { const s = [0, b.satir - 1], t = [0, b.sutun - 1]; if (e) t[son ? 1 : 0] += son ? 1 : -1; else s[son ? 1 : 0] += son ? 1 : -1; const k = [yer(b, s[0], t[0]), yer(b, s[0], t[1]), yer(b, s[1], t[1]), yer(b, s[1], t[0])]; b.satir = s[1] - s[0] + 1; b.sutun = t[1] - t[0] + 1; b.kose = k; b.nokta = b.nokta.map((n) => [n[0] - s[0], n[1] - t[0], n[2], n[3]]); };
    const carp = (b, e, v) => l.some((q) => q !== b && icinde(q, { kose: [0, 1, 2, 3].map((k) => (e ? yer(b, (b.satir - 1) * (k % 2), v) : yer(b, v, (b.sutun - 1) * (k % 2)))) }, r));
    for (const b of l) {
      if (b.satir < 4 || b.sutun < 2) continue;
      const kardes = l.filter((q) => q !== b && q.satir >= 5 && Math.abs(q.kose[0][1] - b.kose[0][1]) < r * 5 && Math.abs(q.satir - b.satir) <= 2);
      const ayni = (n, k) => kardes.filter((q) => q[k] === n).length >= 2;
      for (const [e, son] of [[1, 1], [1, 0], [0, 1], [0, 0]]) for (let z = 0; z < 2; z++) {
        const v = son ? (e ? b.sutun : b.satir) : -1, hedef = (e ? b.sutun : b.satir) + 1, o = oran(b, e, v);
        if (o < (ayni(hedef, e ? 'sutun' : 'satir') ? 0.3 : 0.72) || carp(b, e, v)) break;
        uzat(b, e, son);
      }
    }
    return l;
  }
  const icinde = (q, z, r) => { const X = q.kose.map((k) => k[0]), Y = q.kose.map((k) => k[1]), x = z.kose.reduce((t, k) => t + k[0], 0) / 4, y = z.kose.reduce((t, k) => t + k[1], 0) / 4; return x > Math.min(...X) - r && x < Math.max(...X) + r && y > Math.min(...Y) - r && y < Math.max(...Y) + r; };
  const yer = (b, i, j) => { const u = b.sutun > 1 ? j / (b.sutun - 1) : 0, v = b.satir > 1 ? i / (b.satir - 1) : 0, k = b.kose; return [0, 1].map((e) => (k[0][e] * (1 - u) + k[1][e] * u) * (1 - v) + (k[3][e] * (1 - u) + k[2][e] * u) * v); };
  // Arada işaretlenmiş/silik yuvarlak yüzünden kopmuş parçalar: biri öbürünün ızgarasına tam oturuyorsa birleşir
  function birlestir(b, DX, DY, r) {
    b = b.slice().sort((p, q) => q.satir * q.sutun - p.satir * p.sutun);
    for (let d = true; d;) {
      d = false;
      dis: for (let x = 0; x < b.length; x++) for (let y = x + 1; y < b.length; y++) {
        const A = b[x], B = b[y];
        if (A.nokta.length < 6 || (A.satir < 2 && A.sutun < 2)) break;
        const ex = A.sutun > 1 ? [(A.kose[1][0] - A.kose[0][0]) / (A.sutun - 1), (A.kose[1][1] - A.kose[0][1]) / (A.sutun - 1)] : [DX, 0], ey = A.satir > 1 ? [(A.kose[3][0] - A.kose[0][0]) / (A.satir - 1), (A.kose[3][1] - A.kose[0][1]) / (A.satir - 1)] : [0, DY];
        const det = ex[0] * ey[1] - ex[1] * ey[0], ol = B.nokta.map((p) => { const u = p[2] - A.kose[0][0], v = p[3] - A.kose[0][1]; return [(ex[0] * v - ex[1] * u) / det, (u * ey[1] - v * ey[0]) / det, p[2], p[3]]; });
        const ay = ol.map((p) => [Math.round(p[0]), Math.round(p[1])]);
        if (ol.filter((p, i) => Math.abs(p[0] - ay[i][0]) < 0.24 && Math.abs(p[1] - ay[i][1]) < 0.24).length < ol.length * 0.8) continue;
        const sMin = Math.min(...ay.map((p) => p[0])), sMax = Math.max(...ay.map((p) => p[0])), tMin = Math.min(...ay.map((p) => p[1])), tMax = Math.max(...ay.map((p) => p[1]));
        const icS = sMin >= 0 && sMax < A.satir, icT = tMin >= 0 && tMax < A.sutun, bosS = Math.max(sMin - A.satir, -1 - sMax), bosT = Math.max(tMin - A.sutun, -1 - tMax);
        // içinde ya da alt alta aynı sütunlarda, en çok bir satır boşlukla
        if (!((icT && (icS || bosS <= 1)) || (icS && bosT <= 0))) continue;
        const dolu = new Set(A.nokta.map((p) => p[0] + ':' + p[1])), C = oturt(A.nokta.concat(ol.map((p, i) => [ay[i][0], ay[i][1], p[2], p[3]]).filter((p) => !dolu.has(p[0] + ':' + p[1]))));
        if (!C || C.dolu < 0.6) continue;
        b[x] = C; b.splice(y, 1); d = true; break dis;
      }
    }
    return b.filter((z) => z.satir * z.sutun >= 3 && z.dolu >= 0.6);
  }

  // ---------- düzleştirme ----------
  // Bütün bölümlerin satırları yatay, sütunları dikey olacak dönüşüm (ref → düz); en az iki büyük bölüm gerekir
  function duzeltme(b, w, h) {
    const l = b.filter((z) => z.satir >= 4 && z.sutun >= 3);
    if (!l.length || l.reduce((t, z) => t + z.nokta.length, 0) < 40) return null;
    let m = [1, 0, 0, 0, 1, 0, 0, 0];
    for (let tur = 0; tur < 12; tur++) {
      const es = [];
      for (const z of l) {
        const p = z.nokta.map((n) => [n[0], n[1], ...S.H(m, n[2], n[3])]), ax = dogru(p.map((n) => [n[1], n[2]])), ay = dogru(p.map((n) => [n[0], n[3]]));
        z.nokta.forEach((n) => es.push([n[2], n[3], ax(n[1]), ay(n[0]), 1]));
      }
      // sayfanın yeri ve ölçüsü sabit kalsın
      for (const [x, y] of [[0, 0], [w, 0], [w, h], [0, h]]) es.push([x, y, ...S.H(m, x, y), 0.02]);
      const y = S.homografi(es); if (!y) return null; m = y;
    }
    return m;
  }
  // Bölümlerin yuvarlakları düz ızgaradan ne kadar sapıyor → yumuşak kayma alanı (x, y) → [dx, dy]
  function kivrim(b, w, h) {
    const d = [];
    for (const z of b) if (z.satir >= 4 && z.sutun >= 3) for (const n of z.nokta) { const [x, y] = yer(z, n[0], n[1]); d.push([x, y, n[2] - x, n[3] - y, 1]); }
    if (d.length < 80) return null;
    for (const x of [0, w / 2, w]) for (const y of [0, h / 2, h]) if (x !== w / 2 || y !== h / 2) d.push([x, y, 0, 0, d.length * 0.004]);
    const f = S.egri(d, w, h, 4, 5), B = 16, kw = Math.ceil(w / B) + 2, kh = Math.ceil(h / B) + 2, a = new Float32Array(kw * kh * 2), sinir = (v) => Math.max(-25, Math.min(25, v));
    for (let j = 0; j < kh; j++) for (let i = 0; i < kw; i++) { const k = f(i * B, j * B); a[(j * kw + i) * 2] = sinir(k[0]); a[(j * kw + i) * 2 + 1] = sinir(k[1]); }
    return (x, y) => { const i = Math.floor(x / B), j = Math.floor(y / B), u = x / B - i, v = y / B - j, q = (j * kw + i) * 2, s = kw * 2, al = (e) => (a[q + e] * (1 - u) + a[q + 2 + e] * u) * (1 - v) + (a[q + s + e] * (1 - u) + a[q + s + 2 + e] * u) * v; return [al(0), al(1)]; };
  }
  function dogru(p) { const n = p.length, a = p.reduce((t, q) => t + q[0], 0) / n, b = p.reduce((t, q) => t + q[1], 0) / n; let s = 0, t = 0; for (const q of p) { s += (q[0] - a) * (q[1] - b); t += (q[0] - a) ** 2; } const e = t ? s / t : 0; return (x) => b + e * (x - a); }

  // ---------- tahmin: hangi bölüm ne? ----------
  // Yalnız öneridir; hoca dokunup değiştirir.
  function tahmin(b) {
    const say = (z) => z.satir * z.sutun, sol = (z) => z.kose[0][0], ust = (z) => z.kose[0][1];
    b.forEach((z) => { z.tur = ''; z.ad = ''; });
    b = b.filter((z) => z.dolu > 0.8 || z.satir === 1); // delik deşik olana ad önerilmez
    const ad = b.filter((z) => z.satir >= 26 && z.satir <= 33 && z.sutun >= 8).sort((p, q) => say(q) - say(p))[0];
    if (ad) ad.tur = 'ad';
    const no = b.filter((z) => !z.tur && z.satir === 10 && z.sutun >= 3 && z.sutun <= 10).sort((p, q) => ust(p) - ust(q))[0];
    if (no) no.tur = 'no';
    // öteki kimlik bölümleri ölçülerinden bellidir
    const tek = (tur, uy) => { const z = b.filter((q) => !q.tur && uy(q)).sort((p, q) => ust(p) - ust(q) || sol(p) - sol(q))[0]; if (z) { z.tur = tur; z.ad = tur; } };
    tek('tc', (z) => z.satir === 10 && z.sutun === 11); tek('sube', (z) => z.sutun <= 2 && z.satir >= 8 && z.satir <= 29); tek('sinif', (z) => z.sutun === 1 && z.satir >= 4 && z.satir <= 6); tek('grup', (z) => z.satir === 10 && z.sutun === 3);
    const ders = b.filter((z) => !z.tur && (z.sutun === 5 || z.sutun === 4) && z.satir >= 5 && z.satir !== 10 || (!z.tur && z.sutun === 5 && z.satir === 10));
    const cok = ders.length ? ortanca(ders.map((z) => z.sutun)) : 5;
    const D = ders.filter((z) => z.sutun === cok).sort((p, q) => (Math.abs(ust(p) - ust(q)) > 60 ? ust(p) - ust(q) : sol(p) - sol(q)));
    const adlar = D.length === 4 ? ['Türkçe', 'Sosyal Bilimler', 'Temel Matematik', 'Fen Bilimleri'] : D.length === 6 && cok === 4 ? ['Türkçe', 'İnkılap Tarihi', 'Din Kültürü', 'Yabancı Dil', 'Matematik', 'Fen Bilimleri'] : [];
    D.forEach((z, i) => { z.tur = 'cevap'; z.ad = adlar[i] || 'Ders ' + (i + 1); });
    const kt = b.filter((z) => !z.tur && ((z.satir === 1 && z.sutun >= 2 && z.sutun <= 4) || (z.sutun === 1 && z.satir >= 2 && z.satir <= 4))).sort((p, q) => say(q) - say(p) || sol(p) - sol(q))[0];
    if (kt) kt.tur = 'kitapcik';
  }
  // Tek geniş aralıklı yuvarlak dizisi (kitapçık A B C D): ızgaraya girmeyenlerden aynı hizada, eşit aralıklı 2–5'li
  function diziler(yv, b, DX) {
    const { r, liste } = yv, bos = liste.filter((z) => z.p > 7 && !b.some((q) => { const X = q.kose.map((k) => k[0]), Y = q.kose.map((k) => k[1]); return z.x > Math.min(...X) - r * 1.5 && z.x < Math.max(...X) + r * 1.5 && z.y > Math.min(...Y) - r * 1.5 && z.y < Math.max(...Y) + r * 1.5; }));
    const izg = liste.filter((z) => !bos.includes(z)).map((z) => z.p), iyi = izg.length ? ortanca(izg) * 0.55 : 10, a = bos.filter((z) => z.p >= iyi), aday = [];
    for (const s of a) for (const s2 of a) {
      const d = s2.x - s.x, e = s2.y - s.y;
      if (d < DX * 1.2 || d > DX * 5 || Math.abs(e) > d * 0.06 + 1) continue;
      const l = [s, s2], bul = (x, y) => a.find((z) => Math.hypot(z.x - x, z.y - y) < Math.max(3, d * 0.06));
      if (bul(s.x - d, s.y - e) || bul(s.x + d / 2, s.y + e / 2)) continue; // dizinin başı değil ya da arası atlanmış
      for (let q; l.length < 6 && (q = bul(l[l.length - 1].x + d, l[l.length - 1].y + e)); ) l.push(q);
      // yazı içindeki harfler: iki yanında ya da arasında başka yuvarlak benzerleri olur
      const cevre = liste.filter((z) => !l.includes(z) && Math.abs(z.y - s.y) < r * 1.6 && z.x > s.x - r * 3 && z.x < l[l.length - 1].x + r * 3).length;
      if (l.length >= 2 && l.length <= 5 && cevre === 0) aday.push(l);
    }
    aday.sort((p, q) => q.length - p.length);
    const c = [], kul = new Set();
    for (const l of aday) {
      if (l.some((z) => kul.has(z))) continue;
      // karalanmış ya da silik uç: dizinin devamında zayıf da olsa yuvarlak varsa al
      const uzat = (p, q) => ({ x: 2 * p.x - q.x, y: 2 * p.y - q.y });
      if (l.length > 2) { for (let u; l.length < 5 && yv.varMi((u = uzat(l[l.length - 1], l[l.length - 2])).x, u.y); ) l.push(u); for (let u; l.length < 5 && yv.varMi((u = uzat(l[0], l[1])).x, u.y); ) l.unshift(u); }
      l.forEach((z) => kul.add(z)); const z = oturt(l.map((k, n) => [0, n, k.x, k.y])); if (z) c.push(Object.assign(z, { r })); }
    // iki yuvarlaklı diziler çoğu kez yazıdır: yalnız daha uzunu yoksa göster
    const uzun = c.filter((z) => z.sutun > 2);
    return (uzun.length ? uzun : c).slice(0, 6);
  }

  // Düz gri form resmi → {im (daha da düzleştirilmiş), bolumler}
  function incele(ref, duzelt) {
    let yv = yuvarlaklar(ref, 0, duzelt !== false), b = bolumler(yv), im = ref, m = null;
    const ilkR = yv.r;
    if (duzelt !== false && (m = duzeltme(b.bolumler, ref.w, ref.h))) {
      const k = [[0, 0], [ref.w, 0], [ref.w, ref.h], [0, ref.h]].map(([x, y]) => S.H(m, x, y)), x0 = (k[0][0] + k[3][0]) / 2, x1 = (k[1][0] + k[2][0]) / 2, y0 = (k[0][1] + k[1][1]) / 2, y1 = (k[2][1] + k[3][1]) / 2;
      const o = 1200 / Math.min(x1 - x0, y1 - y0), w = Math.round((x1 - x0) * o), h = Math.round((y1 - y0) * o);
      const ters = S.homografi([[0, 0], [ref.w, 0], [ref.w, ref.h], [0, ref.h], [ref.w / 2, ref.h / 2]].map(([x, y]) => { const q = S.H(m, x, y); return [(q[0] - x0) * o, (q[1] - y0) * o, x, y]; }));
      im = S.carpit(ref, ters, w, h); m = ters; yv = yuvarlaklar(im, ilkR * o, true); b = bolumler(yv);
      const f = kivrim(b.bolumler, w, h);
      if (f) { // kıvrık kâğıt: sıralar dümdüz olana kadar yumuşakça gerilir (tek seferde kaynaktan, bulanmasın)
        const g = new Uint8Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [dx, dy] = f(x, y), p = S.H(ters, x + dx, y + dy); g[y * w + x] = S.pik(ref, p[0], p[1]); }
        im = { g, w, h };
      }
      yv = yuvarlaklar(im, ilkR * o); b = bolumler(yv);
    } else if (duzelt !== false) { yv = yuvarlaklar(ref, ilkR); b = bolumler(yv); }
    const l = b.bolumler.concat(diziler(yv, b.bolumler, b.DX));
    tahmin(l);
    return { im, donusum: m, bolumler: l, r: yv.r, liste: yv.liste };
  }
  // Bulunan bölüm → şablon alanı
  function alan(z) {
    const k = z.kose;
    return { tur: z.tur || '', ad: z.ad || '', satir: z.satir, sutun: z.sutun, x0: k[0][0], y0: k[0][1], x1: k[2][0], y1: k[2][1], kose: k, r: z.r, rw: z.r, rh: z.r };
  }
  // Numara sütunları 0'la mı 1'le mi başlıyor: 1 rakamının mürekkebi en azdır
  function ilkRakam(im, a) {
    if (a.satir !== 10) return 0;
    const ic = (i) => ortanca(Array.from({ length: a.sutun }, (_, j) => { const [x, y] = S.merkez(a, i, j).map(Math.round), r = Math.round(a.r * 0.6); let t = 0; for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) t += 255 - (im.g[(y + q) * im.w + x + p] ?? 255); return t; }));
    return ic(0) < ic(1) * 0.93 ? 1 : 0;
  }
  globalThis.Bolge = { alan, ilkRakam, incele, yuvarlaklar, bolumler, duzeltme, tahmin, yer };
})();
