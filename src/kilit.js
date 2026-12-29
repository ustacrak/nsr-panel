/* Oturmuş formdan okuma: hangi yuvarlak ne kadar dolu, hangisi bu karede güvenilir görünüyor. DOM yok; globalThis.Kilit. Oturtma: oturt.js.
   Tek karede göremediğini uydurmaz: her kare bir "gözlem"dir. Aynı kâğıdın gözlemleri birleşir; karar birleşimden verilir.
   gözlem: {net: [Float32Array (satir × sutun; 1 = tam karalanmış, NaN = kare dışı)], halka: [Float32Array güven; ESIK üstü görünüyor], blok: [0–1 görünürlük], keskin, yer, kose, im()} */
(function () {
  'use strict';
  const S = globalThis.Sablon;
  const O = globalThis.Oturt, ESIK = 4.5, CEVRE = 0.28; // güven sınırı: altındaki yuvarlak bu karede görünmedi sayılır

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
  const yaricap = (F) => { const rs = F.sablon.alanlar.map((a, i) => (F.halkaR && F.halkaR[i]) || a.r).sort((p, q) => p - q); return rs[rs.length >> 1]; };
  // Yuvarlakların şablondaki yerleri ve denetim parçalarının onlara etkisi (form başına bir kez)
  function hazirla(F) {
    if (F.hucre) return F.hucre;
    const M = O.sablon(F), D = M.evre[2].l, yan = 55; // şablon pikseli
    // Parçanın çevresi: bir bölge topluca zayıfsa oradaki yuvarlaklar başka satıra kaymış olabilir
    F.cevre = D.map((d) => { const l = []; let t = 0; D.forEach((e, z) => { const u = (d.x - e.x) ** 2 + (d.y - e.y) ** 2; if (u < 260 ** 2) { const g = Math.exp(-u / 24200) * e.ayirt; l.push(z, g); t += g; } }); for (let z = 1; z < l.length; z += 2) l[z] /= t; return l; });
    F.hucre = F.sablon.alanlar.map((a) => { const l = []; for (let i = 0; i < a.satir; i++) for (let j = 0; j < a.sutun; j++) { const [x, y] = S.merkez(a, i, j), es = []; let t = 0; D.forEach((d, z) => { const u = (d.x - x) ** 2 + (d.y - y) ** 2; if (u < (3 * yan) ** 2) { const g = Math.exp(-u / (2 * yan * yan)) * (0.1 + d.ayirt); es.push(z, g); t += g; } }); for (let z = 1; z < es.length; z += 2) es[z] /= t; l.push([x, y, es]); } return l; });
    // Satır aralarının ortası (ilk satırın üstü ve son satırın altı dahil) ve şablondaki koyuluğu: oturuş yarım satır kaydıysa işaretler buraya düşer
    F.ara = F.sablon.alanlar.map((a) => {
      const l = []; if (a.satir < 3 || a.ters) return l; const W = F.es.w, H = F.es.h, g = F.es.g, q = yaricap(F);
      for (let i = -1; i < a.satir; i++) for (let j = 0; j < a.sutun; j++) {
        const p = S.merkez(a, Math.max(0, i), j), z = S.merkez(a, Math.max(0, i) + 1 < a.satir ? Math.max(0, i) + 1 : a.satir - 2, j), dy = Math.abs(z[1] - p[1]) / 2 * (i < 0 ? -1 : 1), dx = (z[0] - p[0]) / 2 * (i < 0 ? -1 : 1), x = p[0] + (i === a.satir - 1 ? -dx : dx), y = p[1] + dy;
        let t = 0, n = 0; for (const [u, v] of HALKA) { const X = Math.round(x + u * q), Y = Math.round(y + v * q); if (X >= 0 && Y >= 0 && X < W && Y < H) { t += g[Y * W + X]; n++; } }
        l.push([i, j, x, y, n ? 1 - t / n / 255 : 1]);
      }
      return l;
    });
    return F.hucre;
  }
  const HALKA = [[0, 0]]; for (const [q, n] of [[0.38, 6], [0.7, 10]]) for (let i = 0; i < n; i++) HALKA.push([Math.cos(i / n * 6.2832 + q) * q, Math.sin(i / n * 6.2832 + q) * q]);

  // r: gri fotoğraf. o: {onceki: [yer] önceki karelerden, yalniz: yalnız onlara bak, aday: Oturt.adaylar sonucu} → gözlem ya da {neden, puan}
  function kilitle(F, r, o = {}) {
    const s = O.oturt(F, r, o);
    if (!s || s.puan < 0.26) return { neden: s && s.puan > 0.2 ? 'KAYIK' : 'FORM_YENI', puan: s ? s.puan : 0 };
    if (!o.hak && !o.yalniz && s.zayif < F.oturt.iyi * 0.6) return { neden: 'KAYIK', puan: s.puan }; // tek fotoğraf ve bir köşesi yerine oturmadı: yanlış okumaktansa yeniden çekilsin
    const M = O.sablon(F), f = O.foto(r), dn = s.parca, al = F.sablon.alanlar, N = O.nokta(s.yer), net = [], halka = [], blok = [], g = f.ham.g, w = r.w, X = r.w - 2, Y = r.h - 2, R = yaricap(F);
    let gorunen = 0, hepsi = 0;
    const hu = hazirla(F), cevre = F.cevre.map((l) => { let t = 0; for (let z = 0; z < l.length; z += 2) t += l[z + 1] * dn[l[z]].iyi; return t; });
    hu.forEach((l, n) => {
      const v = new Float32Array(l.length), q = new Float32Array(l.length); let gor = 0;
      l.forEach(([x, y, es], i) => {
        let t = 0, iyi = 0, cev = 0; for (let z = 0; z < es.length; z += 2) { const d = dn[es[z]]; cev += es[z + 1] * cevre[es[z]]; iyi += es[z + 1] * (d.iyi - Math.max(0, d.kotu - d.iyi - 0.1)); }
        // yuvarlağın içi: eğriye göre yerel eksenlerle
        const c = N(x, y), a = N(x + R, y), b = N(x, y + R), ax = a[0] - c[0], ay = a[1] - c[1], bx = b[0] - c[0], by = b[1] - c[1];
        for (const [p, k] of HALKA) { const u = c[0] + ax * p + bx * k - 0.5, z = c[1] + ay * p + by * k - 0.5; if (!(u >= 1 && z >= 1 && u < X && z < Y)) { t = NaN; break; } const e = u | 0, h = z | 0, fx = u - e, fy = z - h, j = h * w + e; t += (g[j] * (1 - fx) + g[j + 1] * fx) * (1 - fy) + (g[j + w] * (1 - fx) + g[j + w + 1] * fx) * fy; }
        v[i] = 1 - t / HALKA.length / 255; q[i] = t === t ? Math.max(0, Math.min(30, (iyi - 0.2) * 90, (cev - CEVRE) * 200)) : 0; hepsi++; if (q[i] > ESIK) { gor++; gorunen++; }
      });
      // Aralıkta, iki yanındaki yuvarlaktan da koyu bir işaret: burada satırlar kaymış. O çevre bu karede görülmedi sayılır (kâğıt reddedilmez)
      const S0 = al[n].sutun, kaydi = new Set();
      for (const [i, j, x, y, taban] of F.ara[n]) {
        const c = N(x, y), a = N(x + R, y), b = N(x, y + R); let t = 0;
        for (const [p, k] of HALKA) { const u = Math.round(c[0] + (a[0] - c[0]) * p + (b[0] - c[0]) * k - 0.5), z = Math.round(c[1] + (a[1] - c[1]) * p + (b[1] - c[1]) * k - 0.5); if (u < 0 || z < 0 || u >= w || z >= r.h) { t = NaN; break; } t += g[z * w + u]; }
        const d = 1 - t / HALKA.length / 255, ust = i >= 0 ? v[i * S0 + j] : 0, alt = i + 1 < al[n].satir ? v[(i + 1) * S0 + j] : 0;
        if (d > 0.36 && d > taban + 0.22 && d > (ust || 0) + 0.12 && d > (alt || 0) + 0.12) for (let e = i - 1; e <= i + 2; e++) kaydi.add(e);
      }
      kaydi.forEach((e) => { for (let j = 0; j < S0; j++) if (e >= 0 && e < al[n].satir && q[e * S0 + j] > ESIK) { q[e * S0 + j] = 0; gor--; } });
      net.push(v); halka.push(q); blok.push(gor / l.length);
    });
    if (gorunen < hepsi * 0.25) return { neden: 'KAYIK', puan: s.puan };
    const ref = F.ref, yer = { m: s.yer.m, p: Array.from(s.yer.p), w: s.yer.w, h: s.yer.h };
    return { net: olcekle(bosCikar(al, net, halka)), halka, blok, keskin: s.puan * 40, yer, puan: s.puan, uyum: s.uyum, zayif: s.zayif, im: () => O.duzlestir(f, s.yer, ref.w, ref.h), kose: [[0, 0], [ref.w, 0], [ref.w, ref.h], [0, ref.h]].map(([x, y]) => N(x, y)) };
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
    const al = F.sablon.alanlar, r = yaricap(F), hep = al.map((a) => { const l = []; for (let i = 0; i < a.satir; i++) for (let j = 0; j < a.sutun; j++) { const c = S.merkez(a, i, j); l.push([...c, ...c]); } return l; });
    const o = olc(al, hep, () => [0, 0], F.ref, harita(F.ref, r), r, () => false);
    return Object.assign(o, { net: olcekle(bosCikar(al, o.net)), im: F.ref });
  }
  function koyu(im, x, y, r) {
    let t = 0, n = 0; const X = Math.round(x), Y = Math.round(y), k = Math.ceil(r);
    for (let q = -k; q <= k; q++) for (let p = -k; p <= k; p++) if (p * p + q * q <= r * r) { const a = X + p, b = Y + q; t += a < 0 || b < 0 || a >= im.w || b >= im.h ? 255 : im.g[b * im.w + a]; n++; }
    return 1 - t / n / 255;
  }
  // Boş yuvarlağın koyuluğu aynı fotoğraftan: aynı harfi/rakamı taşıyanların alt çeyreği (dolular etkilemez)
  function bosCikar(al, net, halka) { // halka verilirse taban yalnız güvenilir görünenlerden
    const ceyrek = (l, o) => { const s = l.filter((v) => v === v).sort((p, q) => p - q); return s.length ? s[Math.floor((s.length - 1) * o)] : NaN; };
    const gor = (n, z) => !halka || halka[n][z] > ESIK, genel = ceyrek(net.flatMap((v, n) => [...v].filter((k, z) => gor(n, z))), 0.4);
    return net.map((v, n) => {
      const a = al[n], c = new Float32Array(v.length), harf = (i, j) => ((a.tur === 'cevap') !== !!a.ters ? j : i), gr = new Map();
      v.forEach((k, z) => { const h = harf(Math.floor(z / a.sutun), z % a.sutun); if (!gr.has(h)) gr.set(h, []); if (gor(n, z)) gr.get(h).push(k); });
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
  // İki gözlemin işaretleri ortak görünen yerlerde ne kadar örtüşüyor → 0–1, karşılaştırılamıyorsa -1. bak(b): yalnız bu bölümler
  function ayniMi(g, h, bak) {
    let n = 0, u = 0;
    g.net.forEach((v, b) => { if (bak && !bak(b)) return; const z = h.net[b], q = g.halka[b], k = h.halka[b]; for (let i = 0; i < v.length; i++) { if (!(q[i] > ESIK && k[i] > ESIK)) continue; const x = v[i], y = z[i]; if (x > 0.75 || y > 0.75) { n++; if (Math.min(x, y) > 0.35) u++; } } });
    return n < 6 ? -1 : u / n;
  }
  // Aynı öğrencinin kâğıdı mı → örtüşme (0,5 ve üstü: aynı) | -1 bilinmiyor. Aynı sınavda cevaplar benzer (doğrular ortak): 69 gerçek kâğıtta iki ayrı
  // öğrencinin cevapları %89'a kadar örtüştü, numara ve isimleri en çok %50. Bu yüzden önce kimliğe bakılır; cevaba ancak kimlik yoksa ve sıkı bakılır.
  // no: iki okumanın kesin numaraları (biri kesin değilse boş) · yakin: arada kâğıt değişmedi, kamera kıpırdamadan duruyor
  function ayniKagit(F, g, h, no, yakin) {
    const t = F.sablon.alanlar.map((a) => a.tur), v = ayniMi(g, h); if (v < 0) return v;
    const k = ayniMi(g, h, (b) => ['no', 'ad', 'tc'].includes(t[b])), c = ayniMi(g, h, (b) => t[b] === 'cevap');
    if (no && no[0] && no[1] && no[0] !== no[1]) return Math.min(v, 0.4); // iki kesin numara ayrı: adları benzese de iki ayrı öğrenci
    if (k >= 0.6) return Math.max(v, 0.5);
    if (k >= 0) return k >= 0.3 && c >= 0.93 ? v : Math.min(v, 0.4); // yarım tutan kimlik (parmak, bulanıklık) ancak birebir cevapla aynı kâğıttır; şüphede iki kâğıt sayılır, kaybolmaz
    return c >= (yakin ? 0.6 : 0.93) ? Math.max(v, 0.5) : Math.min(v, 0.4);
  }
  // Gözlemler → tek gözlem: her yuvarlak onu gören karelerin ortalaması. İyi oturan kare gevşek oturanı ezer; görünmeyen yer (parmak, parlama) sayılmaz sayılır.
  function birlestir(l) {
    if (l.length === 1) return l[0];
    const iyi = Math.max(...l.map((g) => g.uyum)), ag = l.map((g) => (g.uyum / iyi) ** 8);
    const b = l[0].net.map((v, n) => {
      const net = new Float32Array(v.length), halka = new Float32Array(v.length);
      for (let i = 0; i < v.length; i++) {
        let t = 0, w = 0; l.forEach((g, z) => { const x = g.net[n][i], q = g.halka[n][i]; if (x !== x) return; const a = (0.02 + Math.min(1, q / 30)) * ag[z]; t += a * x; w += a; if (q > halka[i]) halka[i] = q; });
        net[i] = w ? t / w : NaN;
      }
      return { net, halka };
    });
    const en = l.reduce((p, q) => (q.keskin * q.blok.reduce((t, v) => t + v, 0) > p.keskin * p.blok.reduce((t, v) => t + v, 0) ? q : p));
    return Object.assign({}, en, { net: b.map((x) => x.net), halka: b.map((x) => x.halka), blok: b.map((x) => x.halka.reduce((t, v) => t + (v > ESIK), 0) / x.halka.length) });
  }

  const farkli = (p, q) => { let t = 0; for (let i = 0; i < p.length; i++) if (Math.abs(p[i] - q[i]) > 0.5) t++; return t; };
  const tutar = (g, h) => g.net.every((v, b) => !farkli(v, h.net[b])); // iki okuma her yuvarlakta anlaşıyor
  // Aynı sayfanın ayrı incelikteki okumaları → tek gözlem. Bölüm bölüm bakılır: en iyi oturan okuma ve onu tutanlar alınır, kayık oturanlar dışarıda kalır.
  // (Çoğunluğa bakılmaz: ayrı incelikler aynı yanlış yere kayabiliyor, ama uyumları düşük kalıyor.) zayifBolum: en iyiyi ikiden az okumanın tuttuğu bölümler
  function uzlastir(l) {
    const g = Object.assign({}, birlestir(l)), en = l.reduce((p, q) => (q.uyum > p.uyum ? q : p)), zayifBolum = [];
    for (const a of ['net', 'halka', 'blok']) g[a] = g[a].slice();
    g.net.forEach((_, n) => {
      const k = l.filter((y) => farkli(en.net[n], y.net[n]) <= 2); if (k.length < 3) zayifBolum.push(n);
      if (k.length < l.length) { const y = birlestir(k); g.net[n] = y.net[n]; g.halka[n] = y.halka[n]; g.blok[n] = y.blok[n]; }
    });
    return Object.assign(g, { im: en.im, kose: en.kose, zayifBolum });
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
  globalThis.Kilit = { hazirla, kilitle, kendisi, ayniMi, ayniKagit, birlestir, uzlastir, tutar, karar };
})();
