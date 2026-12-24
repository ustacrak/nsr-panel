/* Yeni optik formu tanıtma sihirbazı ve tanıtılmış formların saklanması. globalThis.Tanit.
   veri.sablonlar: [{id, ad, w, h, ref (düz gri JPEG, base64), alanlar}] */
(function () {
  'use strict';
  const S = globalThis.Sablon, N = () => globalThis.NSR, h = (...a) => N().h(...a);
  const hazir = new Map(); // id → Sablon.yukle sonucu
  let w = null; // açık sihirbaz

  const tuvalGri = (c) => { const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (d[i] * 77 + d[i + 1] * 151 + d[i + 2] * 28) >> 8; return { g, w: c.width, h: c.height }; };
  function griTuval(r) {
    const c = document.createElement('canvas'); c.width = r.w; c.height = r.h;
    const x = c.getContext('2d'), d = x.createImageData(r.w, r.h);
    for (let i = 0, j = 0; j < r.g.length; i += 4, j++) { d.data[i] = d.data[i + 1] = d.data[i + 2] = r.g[j]; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0);
    return c;
  }
  async function yukle(s) {
    if (hazir.has(s.id)) return hazir.get(s.id);
    const b = await createImageBitmap(new Blob([Uint8Array.from(atob(s.ref), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }));
    const c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
    c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0, s.w, s.h);
    const F = S.yukle(s, tuvalGri(c));
    hazir.set(s.id, F);
    return F;
  }
  const liste = () => N().veri().sablonlar || [];

  // ---------- adımlar ----------
  const DERSLER = ['Türkçe', 'Sosyal Bilimler', 'Temel Matematik', 'Fen Bilimleri', 'Edebiyat - Sosyal 1', 'Sosyal Bilimler 2', 'Matematik', 'Yabancı Dil', 'İnkılap Tarihi', 'Din Kültürü'];
  const ADIM = {
    no: { soru: 'Öğrenci numarası nerede?', yardim: 'Rakam yuvarlaklarının (0–9) etrafına kutu çiz. Üstteki yazı kutucuklarını alma.', yok: 'Bu formda numara yok' },
    ad: { soru: 'İsim hangi kutuda?', yardim: 'Harf yuvarlaklarının etrafına kutu çiz: ilk harf satırından son harf satırına kadar.', yok: 'Bu formda isim kodlaması yok' },
    kitapcik: { soru: 'Kitapçık türü nerede?', yardim: 'Yalnız A, B (C, D) yuvarlaklarını çevrele.', yok: 'Kitapçık yok' },
    cevap: { soru: 'Cevaplar nerede?', yardim: 'Bir dersin tek sütununu çevrele: yalnız yuvarlaklar, soru numaraları dışarıda kalsın.', yok: 'Dersler bitti' },
  };
  // c: fotoğrafın tuvali, sinav: {oturum, sinavId} (tanıtma bitince bu form ona bağlanır), bitti: kaydedince çağrılır
  function ac(c, sinav, bitti) {
    const ref = S.hazirla(tuvalGri(c));
    w = { ref, resim: griTuval(ref), adim: 'no', alanlar: [], secim: null, ders: 0, bolum: '', ad: '', sinav, bitti, buyuk: false, sonuc: null };
    N().git('form');
    if (N().yol().ekran === 'form') N().ciz();
  }
  const ileri = { no: 'ad', ad: 'kitapcik', kitapcik: 'cevap' };
  function sonraki() { w.secim = null; w.adim = ileri[w.adim] || 'cevap'; N().ciz(); }
  function dersAdi() { return w.bolum || DERSLER.find((d) => !w.alanlar.some((a) => a.ad === d)) || 'Ders'; }

  function secimYap(x, y, gen, boy, bek) {
    const z = S.izgaraBul(w.ref, x, y, gen, boy, bek);
    if (!z) { N().bildir('Burada yuvarlak bulamadım. Kutuyu yalnız yuvarlakları içine alacak biçimde yeniden çiz.'); w.secim = { kutu: [x, y, gen, boy], z: null }; } else w.secim = { kutu: [x, y, gen, boy], z };
    N().ciz();
  }
  function kabul() {
    const z = w.secim.z, a = { tur: w.adim, ad: w.adim === 'cevap' ? dersAdi() : w.adim, satir: z.satir, sutun: z.sutun, x0: z.x0, y0: z.y0, x1: z.x1, y1: z.y1, r: z.r, rw: z.rw, rh: z.rh };
    if (w.adim === 'no' || w.adim === 'ad') a.ters = w.adim === 'no' ? z.sutun === 10 && z.satir !== 10 : z.sutun >= 26 && z.satir < 26;
    if (w.adim === 'cevap') a.ters = z.satir <= 5 && z.sutun > 5;
    if (w.adim === 'no') a.ilk = w.secim.ilk || 0;
    w.alanlar.push(a); w.bolum = '';
    if (w.adim === 'cevap') { w.secim = null; N().ciz(); } else sonraki();
  }

  function cizim() { // resmin üstüne: alanlar, seçim, sürüklenen kutu
    const g = document.querySelector('#form-tuval');
    if (!g) return;
    g.width = w.ref.w; g.height = w.ref.h;
    const x = g.getContext('2d');
    x.drawImage(w.resim, 0, 0);
    const halka = (a, renk) => { x.strokeStyle = renk; x.lineWidth = 2.5; for (let i = 0; i < a.satir; i++) for (let j = 0; j < a.sutun; j++) { const [p, q] = S.merkez(a, i, j); x.beginPath(); x.ellipse(p, q, a.rw || a.r, a.rh || a.r, 0, 0, 7); x.stroke(); } };
    w.alanlar.forEach((a) => {
      halka(a, 'rgba(20,101,91,.75)');
      x.font = '600 24px sans-serif'; const m = a.tur === 'cevap' ? a.ad : { no: 'Numara', ad: 'İsim', kitapcik: 'Kitapçık' }[a.tur], X = Math.min(a.x0, a.x1) - 14, Y = Math.min(a.y0, a.y1) - (a.rh || a.r) - 8;
      x.fillStyle = 'rgba(20,101,91,.92)'; x.fillRect(X, Y - 26, x.measureText(m).width + 14, 32); x.fillStyle = '#fff'; x.fillText(m, X + 7, Y - 2);
    });
    if (w.secim && w.secim.z) {
      const z = w.secim.z; halka(z, '#c2410c');
      for (const [p, q] of [[z.x0, z.y0], [z.x1, z.y1]]) { x.fillStyle = '#c2410c'; x.beginPath(); x.arc(p, q, 11, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(p, q, 4, 0, 7); x.fill(); }
    }
    if (w.surukle && w.surukle.kutu) { const k = w.surukle.kutu; x.strokeStyle = '#c2410c'; x.lineWidth = 4; x.setLineDash([12, 8]); x.strokeRect(...k); x.fillStyle = 'rgba(194,65,12,.08)'; x.fillRect(...k); x.setLineDash([]); }
    if (w.sonuc) for (const [p, q] of w.sonuc.isaret) { x.strokeStyle = '#1d4ed8'; x.lineWidth = 5; x.beginPath(); x.arc(p, q, 15, 0, 7); x.stroke(); }
  }
  function isaretci(g) {
    const yer = (e) => { const b = g.getBoundingClientRect(); return [(e.clientX - b.left) * w.ref.w / b.width, (e.clientY - b.top) * w.ref.h / b.height]; };
    g.addEventListener('pointerdown', (e) => {
      if (w.adim === 'son') return;
      const [x, y] = yer(e), z = w.secim && w.secim.z, tut = (g.getBoundingClientRect().width < 700 ? 60 : 30);
      const uc = z ? [[z.x0, z.y0], [z.x1, z.y1]].findIndex((p) => Math.hypot(p[0] - x, p[1] - y) < tut) : -1;
      w.surukle = uc >= 0 ? { uc } : { bas: [x, y] };
      try { g.setPointerCapture(e.pointerId); } catch (_) { /* eski tarayıcı */ }
      e.preventDefault();
    });
    g.addEventListener('pointermove', (e) => {
      if (!w.surukle) return;
      const [x, y] = yer(e), z = w.secim && w.secim.z;
      if (w.surukle.uc >= 0) { if (w.surukle.uc) { z.x1 = x; z.y1 = y; } else { z.x0 = x; z.y0 = y; } } else { const [a, b] = w.surukle.bas; w.surukle.kutu = [Math.min(a, x), Math.min(b, y), Math.abs(x - a), Math.abs(y - b)]; }
      cizim();
    });
    const birak = () => { const s = w.surukle; w.surukle = null; if (s && s.kutu && s.kutu[2] > 15 && s.kutu[3] > 8) secimYap(...s.kutu); else cizim(); };
    g.addEventListener('pointerup', birak); g.addEventListener('pointercancel', () => { w.surukle = null; cizim(); });
  }

  function formEkrani() {
    if (!w) { N().git('tara'); return null; }
    const A = ADIM[w.adim], z = w.secim && w.secim.z, son = w.adim === 'son';
    const g = h('canvas', { id: 'form-tuval', 'data-test': 'form-tuval', 'aria-label': 'Formun resmi' });
    const kok = h('section', { sinif: 'ekran tanit', 'data-test': 'tanit' });
    const ust = h('div', { sinif: 'tanit-ust' });
    const dugme = (ad, f, oz) => h('button', Object.assign({ type: 'button', sinif: 'dugme', onclick: f }, oz), ad);
    if (!son) {
      const n = w.alanlar.filter((a) => a.tur === 'cevap').length;
      ust.append(h('h1', { 'data-test': 'tanit-soru' }, w.adim === 'cevap' && n ? 'Sıradaki ders sütunu nerede?' : A.soru), h('p', { sinif: 'ipucu' }, z ? 'Turuncu daireler yuvarlakların üstünde mi? Değilse iki uçtaki dolu noktayı sürükle ya da sayıları düzelt.' : A.yardim));
      if (z) {
        const say = (k, ad) => h('label', { sinif: 'say-alan' }, h('input', { type: 'number', min: 1, max: 100, value: String(z[k]), 'data-test': 'say-' + k, onchange: (e) => { const v = Math.max(1, Math.min(100, Number(e.target.value) || 1)); secimYap(...w.secim.kutu, Object.assign({ satir: z.satir, sutun: z.sutun }, { [k]: v })); } }), ad);
        const cevap = w.adim === 'cevap', adlar = [...new Set(DERSLER.concat(w.alanlar.filter((a) => a.tur === 'cevap').map((a) => a.ad)))];
        ust.append(h('div', { sinif: 'eylemler' },
          cevap ? h('input', { type: 'text', list: 'dersler', value: dersAdi(), 'aria-label': 'Dersin adı', 'data-test': 'ders-adi', onfocus: (e) => e.target.select(), oninput: (e) => { w.bolum = e.target.value.trim(); } }) : null,
          cevap ? h('datalist', { id: 'dersler' }, adlar.map((d) => h('option', { value: d }))) : null,
          say('satir', cevap ? 'soru' : 'satır'), say('sutun', cevap ? 'şık' : 'sütun'),
          w.adim === 'no' ? h('select', { sinif: 'dar', value: String(w.secim.ilk || 0), 'aria-label': 'İlk rakam', 'data-test': 'ilk-rakam', onchange: (e) => { w.secim.ilk = Number(e.target.value); } }, h('option', { value: '0' }, 'En üstte 0'), h('option', { value: '1' }, 'En üstte 1')) : null,
          dugme(cevap ? 'Doğru, dersi ekle' : 'Doğru, devam', kabul, { sinif: 'dugme ana-dugme', 'data-test': 'tanit-kabul' })));
        if (cevap) ust.append(h('p', { sinif: 'ikincil' }, 'Ders iki sütuna bölünmüşse ikinci sütuna da aynı adı ver.'));
      }
      ust.append(h('div', { sinif: 'eylemler' },
        w.adim !== 'cevap' ? dugme(A.yok, sonraki, { 'data-test': 'tanit-yok' }) : n ? dugme('Dersler bitti', () => { w.secim = null; w.adim = 'son'; w.sonuc = dene(); N().ciz(); }, { 'data-test': 'tanit-bitti', sinif: 'dugme' + (z ? '' : ' ana-dugme') }) : null,
        w.alanlar.length ? h('button', { type: 'button', sinif: 'bag', onclick: () => { const a = w.alanlar.pop(); w.secim = null; w.adim = a.tur; N().ciz(); } }, 'Son işareti geri al') : null,
        h('button', { type: 'button', sinif: 'bag', onclick: () => { w.buyuk = !w.buyuk; N().ciz(); } }, w.buyuk ? 'Küçült' : 'Büyüt'),
        h('button', { type: 'button', sinif: 'bag tehlike', 'data-test': 'tanit-vazgec', onclick: () => { w = null; N().git('tara'); } }, 'Vazgeç')));
    } else {
      const r = w.sonuc;
      ust.append(h('h1', null, 'Doğru okudum mu?'), h('p', { sinif: 'ipucu' }, 'Mavi halkalar bu formda gördüğüm işaretler. Doğruysa forma ad ver ve kaydet; sonrakileri yalnız kameraya göster.'),
        h('table', { sinif: 'tablo', 'data-test': 'tanit-sonuc' }, h('tbody', null, [['Numara', r.no || '—'], ['İsim', r.ad || '—'], ['Kitapçık', r.kitapcik || '—']].concat(r.bolumler.map((b, i) => [b.ad + ' (' + b.soru + ')', r.cevaplar[i].replace(/ /g, '·')])).map(([a, b]) => h('tr', null, h('td', null, a), h('td', { sinif: 'cevap-yazi' }, b))))),
        h('div', { sinif: 'eylemler' }, h('input', { type: 'text', value: w.ad, placeholder: 'Formun adı, örnek: X Yayınları TYT', 'aria-label': 'Formun adı', 'data-test': 'form-adi', oninput: (e) => { w.ad = e.target.value; } }),
          dugme('Kaydet', kaydet, { sinif: 'dugme ana-dugme', 'data-test': 'tanit-kaydet' }), h('button', { type: 'button', sinif: 'bag', 'data-test': 'tanit-geri', onclick: () => { w.sonuc = null; w.adim = 'cevap'; N().ciz(); } }, 'Yanlış, geri dön')));
    }
    kok.append(ust, h('div', { sinif: 'form-kay' + (w.buyuk ? ' buyuk' : ''), 'data-kay': 'form' }, g));
    isaretci(g);
    setTimeout(cizim, 0);
    return kok;
  }
  const dene = () => S.oku(S.yukle({ alanlar: w.alanlar }, w.ref), S.kendisi(w.ref));
  async function kaydet() {
    const veri = N().veri(), ad = w.ad.trim() || 'Form ' + (liste().length + 1);
    const b = await new Promise((coz) => w.resim.toBlob(coz, 'image/jpeg', 0.72));
    const u = new Uint8Array(await b.arrayBuffer()); let s = '';
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
    const y = { id: globalThis.Motor.kimlik(), ad, w: w.ref.w, h: w.ref.h, ref: btoa(s), alanlar: w.alanlar };
    (veri.sablonlar = veri.sablonlar || []).push(y);
    const bitti = w.bitti; w = null;
    N().degisti(); N().git('tara');
    N().bildir(ad + ' tanındı. Sıradaki formu kameraya göster.');
    if (bitti) bitti(y);
  }

  // ---------- okuma ----------
  // Fotoğraftaki form hangisi? En çok benzeyen tanıtılmış form → {sablon, F, kaba} ya da null
  async function bul(r, once) {
    let en = null;
    for (const s of liste().slice().sort((a, b) => (b.id === once) - (a.id === once))) {
      const F = await yukle(s), kaba = S.kabaca(F, r);
      if (kaba.puan > 0.2 && (!en || kaba.puan > en.kaba.puan)) en = { sablon: s, F, kaba };
      if (en && en.kaba.puan > 0.4 && en.sablon.id === once) break;
    }
    return en;
  }
  function oku(b, r) { return S.oku(b.F, S.hizala(b.F, r, b.kaba)); }

  // Okunan numara/isimden öğrenciyi bulur → {og, uyari}
  const sade = (s) => String(s).toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ç/g, 'C').replace(/Ğ/g, 'G').replace(/Ö/g, 'O').replace(/Ş/g, 'S').replace(/Ü/g, 'U').replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim();
  function fark(a, b) { // düzenleme uzaklığı
    let o = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const y = [i]; for (let j = 1; j <= b.length; j++) y[j] = Math.min(o[j] + 1, y[j - 1] + 1, o[j - 1] + (a[i - 1] !== b[j - 1])); o = y; }
    return o[b.length];
  }
  function ogrenciBul(ogrenciler, no, ad) {
    const a = sade(ad), uzak = (o) => { const b = sade(o.ad); return Math.min(fark(a, b), fark(a, b.slice(0, Math.max(a.length, 6)))); }; // formda yer yetmeyip kesilmiş ad
    const n = no && ogrenciler.find((o) => o.no === no);
    if (n) return { og: n, uyari: a.length > 3 && uzak(n) > Math.max(3, a.length * 0.4) ? 'Numara ' + n.ad + ' adına kayıtlı ama formda "' + ad + '" yazıyor' : '' };
    if (a.length < 4) return { og: null, uyari: '' };
    const s = ogrenciler.map((o) => [uzak(o), o]).sort((p, q) => p[0] - q[0]);
    if (s[0] && s[0][0] <= Math.max(1, a.length * 0.2) && (!s[1] || s[1][0] > s[0][0])) return { og: s[0][1], uyari: no ? 'Numara (' + no + ') listede yok, isimden bulundu' : '' };
    return { og: null, uyari: '' };
  }
  function sil(id) { const v = N().veri(); v.sablonlar = liste().filter((s) => s.id !== id); hazir.delete(id); N().degisti(); N().ciz(); }

  globalThis.Tanit = { yukle, ac, formEkrani, liste, bul, oku, ogrenciBul, sil, tuvalGri };
})();
