/* Yeni optik formu tanıtma sihirbazı ve tanıtılmış formların saklanması. globalThis.Tanit.
   veri.sablonlar: [{id, ad, w, h, ref (düz gri JPEG, base64), alanlar, qr?: {kalip, yer} (yayinqr.js)}] */
(function () {
  'use strict';
  const S = globalThis.Sablon, L = globalThis.Kilit, N = () => globalThis.NSR, h = (...a) => N().h(...a);
  const hazir = new Map(); // id → Sablon.yukle sonucu
  let w = null; // açık sihirbaz: {ref, resim, kip: 'bekle'|'sec'|'ciz'|'ayar'|'son', bolumler: [alan], secili, …}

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
    if (s.hazir) { const F = S.yukle(s, globalThis.Hazir.liste().find((x) => x.sablon.id === s.id).ref); hazir.set(s.id, F); return F; }
    const b = await createImageBitmap(new Blob([Uint8Array.from(atob(s.ref), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }));
    const c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
    c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0, s.w, s.h);
    const F = S.yukle(s, tuvalGri(c));
    hazir.set(s.id, F);
    return F;
  }
  const liste = () => N().veri().sablonlar || [];
  const tumu = () => liste().concat(globalThis.Hazir.liste().map((x) => x.sablon)); // hocanın tanıttıkları + baştan bilinenler

  // ---------- tanıtma ----------
  // Panel kâğıdı düzleştirip bölümleri kendisi bulur; hoca kutuya dokunup ne olduğunu seçer.
  const DERSLER = ['Türkçe', 'Sosyal Bilimler', 'Temel Matematik', 'Fen Bilimleri', 'Edebiyat - Sosyal 1', 'Sosyal Bilimler 2', 'Matematik', 'Yabancı Dil', 'İnkılap Tarihi', 'Din Kültürü'];
  const TUR = { no: 'Numara', ad: 'İsim', kitapcik: 'Kitapçık', cevap: 'Ders', tc: 'T.C.', sinif: 'Sınıf', sube: 'Şube', alan: 'Alan', oturum: 'Oturum', grup: 'Grup no' };
  const RENK = { no: '#1d4ed8', ad: '#7e22ce', kitapcik: '#be185d', cevap: '#14655b', tc: '#0e7490', sinif: '#4d7c0f', sube: '#4d7c0f', alan: '#92400e', oturum: '#92400e', grup: '#0e7490', '': '#6b7280' };
  // Düzleştirme ve arama birkaç saniye sürer: ekran donmasın diye işçide yapılır, olmazsa burada
  function incele(resim) {
    return new Promise((coz, at) => {
      const geldi = (x) => (x.tip === 'bolge' ? coz(x) : at(new Error(x.ileti || 'incelenemedi')));
      const yerel = () => setTimeout(() => globalThis.IsciKur(geldi)({ tur: 'incele', resim }), 50);
      try {
        const u = URL.createObjectURL(new Blob([['kod-qr', 'kod-okuma'].map((i) => document.getElementById(i).textContent).join('\n;\n')], { type: 'text/javascript' })), i = new Worker(u);
        const kapat = () => { i.terminate(); URL.revokeObjectURL(u); };
        i.onmessage = (e) => { kapat(); geldi(e.data); };
        i.onerror = () => { kapat(); yerel(); };
        i.postMessage({ tur: 'incele', resim });
      } catch (_) { yerel(); }
    });
  }
  // c: fotoğrafın tuvali, sinav: {oturum, sinavId} (tanıtma bitince bu form ona bağlanır), bitti: kaydedince çağrılır
  async function ac(c, sinav, bitti) {
    const ham = tuvalGri(c), ben = { ref: null, resim: null, kip: 'bekle', bolumler: [], secili: -1, ad: '', sinav, bitti, buyuk: false, sonuc: null, onizleme: c };
    w = ben;
    N().git('form');
    if (N().yol().ekran === 'form') N().ciz();
    let x;
    try { x = await incele(ham); } catch (e) { console.warn(e); const ref = S.hazirla(ham); x = { im: ref, bolumler: [] }; }
    if (w !== ben) return; // bu arada vazgeçildi
    Object.assign(ben, { ref: x.im, qr: x.qr || null, resim: griTuval(x.im), bolumler: x.bolumler, kip: x.bolumler.length ? 'sec' : 'ciz', onizleme: null });
    if (N().yol().ekran === 'form') N().ciz();
  }
  const dersler = () => w.bolumler.filter((a) => a.tur === 'cevap');
  const siradakiDers = (haric) => DERSLER.find((d) => !dersler().some((a) => a !== haric && a.ad === d)) || 'Ders ' + (dersler().length + 1);
  function turVer(a, tur) {
    if (tur && tur !== 'cevap') w.bolumler.forEach((b) => { if (b !== a && b.tur === tur) { b.tur = ''; b.ad = ''; } }); // bunlardan formda bir tane olur
    a.ad = tur === 'cevap' ? (a.tur === 'cevap' && a.ad) || siradakiDers(a) : tur;
    a.tur = tur;
    if (tur === 'no' && a.ilk == null) a.ilk = 0;
    N().ciz();
  }
  // Kayda girecek alanlar: aynı adlı ders parçaları soldan sağa, yukarıdan aşağıya sıralanır
  function alanlar() {
    const sira = Object.keys(TUR);
    return w.bolumler.filter((a) => a.tur).map((a) => Object.assign({}, a, { ad: a.ad || a.tur, x0: a.kose[0][0], y0: a.kose[0][1], x1: a.kose[2][0], y1: a.kose[2][1],
      ters: ['no', 'tc', 'grup'].includes(a.tur) ? a.sutun === 10 && a.satir !== 10 : a.tur === 'ad' ? a.sutun >= 26 && a.satir < 26 : a.tur === 'cevap' ? a.satir <= 5 && a.sutun > 5 : false }))
      .sort((p, q) => sira.indexOf(p.tur) - sira.indexOf(q.tur) || (Math.abs(p.y0 - q.y0) > 60 ? p.y0 - q.y0 : p.x0 - q.x0));
  }
  function kutuCiz(x, y, gen, boy) { // elle çizilen kutudan yeni bölüm
    const z = S.izgaraBul(w.ref, x, y, gen, boy);
    if (!z) { N().bildir('Burada yuvarlak bulamadım. Kutuyu yalnız yuvarlakları içine alacak biçimde yeniden çiz.'); cizim(); return; }
    const a = { tur: '', ad: '', satir: z.satir, sutun: z.sutun, r: z.r, rw: z.rw, rh: z.rh, kose: [[z.x0, z.y0], [z.x1, z.y0], [z.x1, z.y1], [z.x0, z.y1]], kutu: [x, y, gen, boy] };
    const orta = (b) => S.merkez(b, (b.satir - 1) / 2, (b.sutun - 1) / 2), o = orta(a);
    w.bolumler = w.bolumler.filter((b) => { const k = cerceve(b), m = orta(b); return !(o[0] > k[0] && o[0] < k[2] && o[1] > k[1] && o[1] < k[3]) && !(m[0] > x && m[0] < x + gen && m[1] > y && m[1] < y + boy); }); // yerine geçtiği
    w.bolumler.push(a); w.secili = w.bolumler.length - 1; w.kip = 'sec';
    N().ciz();
  }
  function sayiVer(a, k, v) { // satır/sütun sayısı: önce o sayıya uyan ızgara aranır, yoksa sondan eklenir/çıkarılır
    v = Math.max(1, Math.min(100, Number(v) || 1));
    if (v === a[k]) return;
    const z = a.kutu && S.izgaraBul(w.ref, ...a.kutu, Object.assign({ satir: a.satir, sutun: a.sutun }, { [k]: v }));
    if (z) Object.assign(a, { r: z.r, rw: z.rw, rh: z.rh, kose: [[z.x0, z.y0], [z.x1, z.y0], [z.x1, z.y1], [z.x0, z.y1]] });
    else if (a[k] > 1) {
      const o = (v - 1) / (a[k] - 1), ote = (p, q) => [p[0] + (q[0] - p[0]) * o, p[1] + (q[1] - p[1]) * o], q = a.kose;
      a.kose = k === 'satir' ? [q[0], q[1], ote(q[1], q[2]), ote(q[0], q[3])] : [q[0], ote(q[0], q[1]), ote(q[3], q[2]), q[3]];
    } else { const d = a.r * 2.6 * (v - 1), e = k === 'satir' ? [0, d] : [d, 0], q = a.kose, t = (p) => [p[0] + e[0], p[1] + e[1]]; a.kose = k === 'satir' ? [q[0], q[1], t(q[1]), t(q[0])] : [q[0], t(q[0]), t(q[3]), q[3]]; }
    a[k] = v;
    N().ciz();
  }

  // ---------- resim ----------
  const cerceve = (a) => { const X = a.kose.map((k) => k[0]), Y = a.kose.map((k) => k[1]), p = a.r * 1.8; return [Math.min(...X) - p, Math.min(...Y) - p, Math.max(...X) + p, Math.max(...Y) + p]; };
  const etiket = (a) => (a.tur === 'cevap' ? a.ad : TUR[a.tur] || '?');
  function cizim() {
    const g = document.querySelector('#form-tuval');
    if (!g || !w || !w.ref) return;
    if (g.width !== w.ref.w || g.height !== w.ref.h) { g.width = w.ref.w; g.height = w.ref.h; }
    const x = g.getContext('2d'), o = w.ref.w / Math.max(1, g.getBoundingClientRect().width); // o: ekran pikseli başına resim pikseli
    x.drawImage(w.resim, 0, 0);
    if (w.sonuc) { for (const [p, q] of w.sonuc.isaret) { x.strokeStyle = '#1d4ed8'; x.lineWidth = 5; x.beginPath(); x.arc(p, q, 15, 0, 7); x.stroke(); } return; }
    w.bolumler.forEach((a, n) => {
      const sec = n === w.secili, renk = RENK[a.tur], [x0, y0, x1, y1] = cerceve(a);
      if (w.kip === 'ayar' && !sec) return;
      x.fillStyle = renk; x.globalAlpha = a.tur ? 0.13 : 0.07; x.fillRect(x0, y0, x1 - x0, y1 - y0); x.globalAlpha = 1;
      if (sec) { x.strokeStyle = '#c2410c'; x.lineWidth = Math.max(2, 1.2 * o); for (let i = 0; i < a.satir; i++) for (let j = 0; j < a.sutun; j++) { const [p, q] = S.merkez(a, i, j); x.beginPath(); x.ellipse(p, q, a.rw || a.r, a.rh || a.r, 0, 0, 7); x.stroke(); } }
      x.strokeStyle = sec ? '#c2410c' : renk; x.lineWidth = (sec ? 3 : 2) * o; x.setLineDash(a.tur ? [] : [6 * o, 4 * o]); x.strokeRect(x0, y0, x1 - x0, y1 - y0); x.setLineDash([]);
      if (w.kip === 'ayar') { for (const [p, q] of a.kose) { x.fillStyle = '#c2410c'; x.beginPath(); x.arc(p, q, 9 * o, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(p, q, 3 * o, 0, 7); x.fill(); } return; }
      // etiket: kutunun üst kenarına oturur, sığmazsa küçülür
      let m = etiket(a), b = 14 * o; const yaz = () => { x.font = '700 ' + b + 'px system-ui, sans-serif'; return x.measureText(m).width; };
      let e = yaz(); const yer = x1 - x0 - 8 * o; if (e > yer) { b = Math.max(10 * o, b * yer / e); e = yaz(); while (e > yer && m.length > 3) { m = m.replace(/.…?$/, '') + '…'; e = yaz(); } }
      const ex = Math.max(0, Math.min(w.ref.w - e - 8 * o, x0)), ey = Math.max(0, y0 - b * 0.75);
      x.fillStyle = sec ? '#c2410c' : renk; x.fillRect(ex, ey, e + 8 * o, b * 1.45); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(m, ex + 4 * o, ey + b * 0.76);
    });
    if (w.surukle && w.surukle.kutu) { const k = w.surukle.kutu; x.strokeStyle = '#c2410c'; x.lineWidth = 2 * o; x.setLineDash([6 * o, 4 * o]); x.strokeRect(...k); x.fillStyle = 'rgba(194,65,12,.08)'; x.fillRect(...k); x.setLineDash([]); }
  }
  function isaretci(g) {
    const yer = (e) => { const b = g.getBoundingClientRect(); return [(e.clientX - b.left) * w.ref.w / b.width, (e.clientY - b.top) * w.ref.h / b.height, w.ref.w / b.width]; };
    g.addEventListener('click', (e) => {
      if (w.kip !== 'sec') return;
      const [x, y, o] = yer(e), pay = 10 * o, u = w.bolumler.map((a, n) => { const k = cerceve(a); return [n, x > k[0] - pay && x < k[2] + pay && y > k[1] - pay * 1.6 && y < k[3] + pay, Math.hypot(Math.max(k[0] - x, 0, x - k[2]), Math.max(k[1] - y, 0, y - k[3])), (k[2] - k[0]) * (k[3] - k[1])]; }).filter((q) => q[1]).sort((p, q) => p[2] - q[2] || p[3] - q[3]);
      w.secili = u.length ? u[0][0] : -1; N().ciz();
    });
    g.addEventListener('pointerdown', (e) => {
      if (w.kip !== 'ciz' && w.kip !== 'ayar') return;
      const [x, y, o] = yer(e);
      if (w.kip === 'ayar') { const u = w.bolumler[w.secili].kose.map((k, n) => [Math.hypot(k[0] - x, k[1] - y), n]).sort((p, q) => p[0] - q[0])[0]; if (u[0] > 32 * o) return; const k = w.bolumler[w.secili].kose[u[1]]; w.surukle = { uc: u[1], fark: [k[0] - x, k[1] - y] }; } else w.surukle = { bas: [x, y] };
      try { g.setPointerCapture(e.pointerId); } catch (_) { /* eski tarayıcı */ }
      e.preventDefault();
    });
    g.addEventListener('pointermove', (e) => {
      if (!w || !w.surukle) return;
      const [x, y] = yer(e), s = w.surukle;
      if (s.bas) { const [a, b] = s.bas; s.kutu = [Math.min(a, x), Math.min(b, y), Math.abs(x - a), Math.abs(y - b)]; } else w.bolumler[w.secili].kose[s.uc] = [x + s.fark[0], y + s.fark[1]];
      cizim();
    });
    g.addEventListener('pointerup', () => { const s = w.surukle; w.surukle = null; if (s && s.kutu && s.kutu[2] > 15 && s.kutu[3] > 8) kutuCiz(...s.kutu); else if (s) cizim(); });
    g.addEventListener('pointercancel', () => { w.surukle = null; cizim(); });
  }

  // ---------- ekran ----------
  function formEkrani() {
    if (!w) { N().git('tara'); return null; }
    const kok = h('section', { sinif: 'ekran tanit', 'data-test': 'tanit' }), ust = h('div', { sinif: 'tanit-ust' });
    const dugme = (ad, f, oz) => h('button', Object.assign({ type: 'button', sinif: 'dugme', onclick: f }, oz), ad), bag = (ad, f, oz) => dugme(ad, f, Object.assign({ sinif: 'bag' }, oz));
    const koy = (...l) => ust.append(...l.filter(Boolean));
    const vazgec = () => bag('Vazgeç', () => { w = null; N().git('tara'); }, { sinif: 'bag tehlike', 'data-test': 'tanit-vazgec' });
    const kipe = (k) => () => { w.kip = k; w.sonuc = null; N().ciz(); };
    if (w.kip === 'bekle') {
      const c = w.onizleme; c.setAttribute('aria-hidden', 'true');
      kok.append(h('div', { sinif: 'tanit-ust' }, h('h1', { role: 'status' }, 'Kâğıt düzleştiriliyor, bölümler aranıyor…'), h('p', { sinif: 'ipucu' }, 'Birkaç saniye sürer.'), h('div', { sinif: 'eylemler' }, vazgec())), h('div', { sinif: 'form-kay incele' }, c));
      return kok;
    }
    const a = w.bolumler[w.secili];
    if (w.kip === 'son') {
      const r = w.sonuc;
      koy(h('h1', null, 'Doğru okudum mu?'), h('p', { sinif: 'ipucu' }, 'Mavi halkalar bu formda gördüğüm işaretler. Doğruysa forma ad ver ve kaydet; sonrakileri yalnız kameraya göster.'),
        h('table', { sinif: 'tablo', 'data-test': 'tanit-sonuc' }, h('tbody', null, [['Numara', r.no || '—'], ['İsim', r.ad || '—'], ['Kitapçık', r.kitapcik || '—']].concat(['tc', 'sinif', 'sube', 'alan', 'oturum', 'grup'].filter((t) => w.bolumler.some((b) => b.tur === t)).map((t) => [TUR[t], r[t] || '—']), r.bolumler.map((b, i) => [b.ad + ' (' + b.soru + ')', r.cevaplar[i].replace(/ /g, '·')])).map(([p, q]) => h('tr', null, h('td', null, p), h('td', { sinif: 'cevap-yazi' }, q))))),
        h('div', { sinif: 'eylemler' }, h('input', { type: 'text', value: w.ad, placeholder: 'Formun adı, örnek: X Yayınları TYT', 'aria-label': 'Formun adı', 'data-test': 'form-adi', oninput: (e) => { w.ad = e.target.value; } }),
          dugme('Kaydet', kaydet, { sinif: 'dugme ana-dugme', 'data-test': 'tanit-kaydet' }), bag('Yanlış, geri dön', kipe('sec'), { 'data-test': 'tanit-geri' })));
    } else if (w.kip === 'ciz') {
      koy(h('h1', { 'data-test': 'tanit-soru' }, w.bolumler.length ? 'Eksik bölümü çevrele' : 'Bölümleri kendim bulamadım'), h('p', { sinif: 'ipucu' }, 'Parmağınla yalnız yuvarlakların etrafına kutu çiz; soru numaraları ve başlık dışarıda kalsın.' + (w.bolumler.length ? '' : ' Ya da vazgeçip kâğıdı düz ve aydınlıkta yeniden çek.')),
        h('div', { sinif: 'eylemler' }, w.bolumler.length ? dugme('Geri', kipe('sec')) : null, vazgec()));
    } else if (w.kip === 'ayar' && a) {
      const say = (k, ad) => h('label', { sinif: 'say-alan' }, h('input', { type: 'number', min: 1, max: 100, value: String(a[k]), 'data-test': 'say-' + k, onchange: (e) => sayiVer(a, k, e.target.value) }), ad), ders = a.tur === 'cevap';
      koy(h('h1', null, etiket(a) === '?' ? 'Bölümü düzelt' : etiket(a) + ': düzelt'), h('p', { sinif: 'ipucu' }, 'Turuncu daireler yuvarlakların üstünde olmalı. Sayıyı değiştir ya da köşelerdeki noktaları sürükle.'),
        h('div', { sinif: 'eylemler' }, say('satir', ders ? 'soru' : 'satır'), say('sutun', ders ? 'şık' : 'sütun'), dugme('Tamam', kipe('sec'), { sinif: 'dugme ana-dugme', 'data-test': 'ayar-tamam' })));
    } else if (a) {
      const sec = (t, ad) => h('button', { type: 'button', sinif: 'tur-sec' + (a.tur === t ? ' secili' : ''), 'aria-pressed': String(a.tur === t), 'data-test': 'tur-' + (t || 'yok'), onclick: () => turVer(a, t) }, ad);
      const adlar = [...new Set(DERSLER.concat(dersler().map((b) => b.ad)))];
      koy(h('h1', { 'data-test': 'tanit-soru' }, 'Bu bölüm ne?'), h('div', { sinif: 'tur-liste', role: 'group', 'aria-label': 'Bölümün türü' }, sec('no', 'Numara'), sec('ad', 'İsim'), sec('kitapcik', 'Kitapçık'), sec('cevap', 'Ders'), ['tc', 'sinif', 'sube', 'alan', 'oturum', 'grup'].map((t) => sec(t, TUR[t])), sec('', 'Kullanma')),
        a.tur === 'cevap' ? h('div', { sinif: 'eylemler' }, h('select', { 'aria-label': 'Hangi ders', 'data-test': 'ders-sec', onchange: (e) => { if (e.target.value === '*') { a.ad = ''; a.baska = true; } else { a.ad = e.target.value; a.baska = false; } N().ciz(); } }, adlar.filter(Boolean).map((d) => h('option', { value: d, selected: !a.baska && d === a.ad }, d)), h('option', { value: '*', selected: !!a.baska }, 'Başka ad…')),
          a.baska ? h('input', { type: 'text', value: a.ad, placeholder: 'Dersin adı', 'aria-label': 'Dersin adı', 'data-test': 'ders-adi', oninput: (e) => { a.ad = e.target.value.trim(); cizim(); } }) : null) : null,
        a.tur === 'no' ? h('div', { sinif: 'eylemler' }, h('select', { 'aria-label': 'En üstteki rakam', 'data-test': 'ilk-rakam', onchange: (e) => { a.ilk = Number(e.target.value); } }, h('option', { value: '0', selected: !a.ilk }, 'En üstte 0'), h('option', { value: '1', selected: a.ilk === 1 }, 'En üstte 1'))) : null,
        h('div', { sinif: 'eylemler' }, dugme('Tamam', () => { w.secili = -1; N().ciz(); }, { sinif: 'dugme ana-dugme', 'data-test': 'bolum-tamam' }), h('span', { sinif: 'ikincil', 'data-test': 'bolum-sayi' }, a.tur === 'cevap' ? Math.max(a.satir, a.sutun) + ' soru, ' + Math.min(a.satir, a.sutun) + ' şık' : a.satir + ' satır, ' + a.sutun + ' sütun'), bag('Sayı yanlış', kipe('ayar'), { 'data-test': 'bolum-ayar' })),
        a.tur === 'cevap' && dersler().filter((b) => b.ad === a.ad).length > 1 ? h('p', { sinif: 'ikincil' }, 'Aynı adı taşıyan sütunlar tek ders sayılır; sorular soldan sağa sürer.') : null);
    } else {
      const n = dersler().length;
      koy(h('h1', { 'data-test': 'tanit-soru' }, 'Bölümleri buldum, doğru mu?'), h('p', { sinif: 'ipucu' }, 'Yanlış ya da "?" olan kutuya dokun, ne olduğunu seç. Gri kalanlar okunmaz.'),
        h('div', { sinif: 'eylemler' }, dugme('Doğru, devam', () => { w.kip = 'son'; w.sonuc = dene(); N().ciz(); }, { sinif: 'dugme ana-dugme', 'data-test': 'tanit-bitti', disabled: !n }), bag('Eksik bölüm ekle', kipe('ciz'), { 'data-test': 'bolum-ekle' }), bag(w.buyuk ? 'Küçült' : 'Büyüt', () => { w.buyuk = !w.buyuk; N().ciz(); }), vazgec()),
        n ? null : h('p', { sinif: 'ikincil' }, 'Devam etmek için en az bir ders seç.'));
    }
    const g = h('canvas', { id: 'form-tuval', width: w.ref.w, height: w.ref.h, 'data-test': 'form-tuval', 'data-kip': w.kip, 'aria-label': 'Formun resmi' });
    kok.append(ust, h('div', { sinif: 'form-kay' + (w.buyuk ? ' buyuk' : ''), 'data-kay': 'form' }, g));
    isaretci(g);
    setTimeout(cizim, 0);
    return kok;
  }
  const dene = () => { const F = S.yukle({ alanlar: alanlar() }, w.ref); return L.karar(F, L.kendisi(F)); };
  async function kaydet() {
    const veri = N().veri(), ad = w.ad.trim() || 'Form ' + (liste().length + 1);
    const b = await new Promise((coz) => w.resim.toBlob(coz, 'image/jpeg', 0.72));
    const u = new Uint8Array(await b.arrayBuffer()); let s = '';
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
    const y = { id: globalThis.Motor.kimlik(), ad, w: w.ref.w, h: w.ref.h, ref: btoa(s), alanlar: alanlar().map((a) => { const b = Object.assign({}, a), y = (v) => Math.round(v * 100) / 100; delete b.kutu; delete b.baska; b.kose = a.kose.map((k) => k.map(y)); for (const k of ['x0', 'y0', 'x1', 'y1', 'r', 'rw', 'rh']) b[k] = y(b[k]); return b; }) };
    if (w.qr) y.qr = w.qr; // formun üstündeki karekodun kalıbı: kamera formu buradan daha çabuk tanır
    (veri.sablonlar = veri.sablonlar || []).push(y);
    const bitti = w.bitti; w = null;
    N().degisti(); N().git('tara');
    N().bildir(ad + ' tanındı. Sıradaki formu kameraya göster.');
    if (bitti) bitti(y);
  }

  // ---------- kimin kâğıdı ----------
  // Okunan numara/isimden öğrenciyi bulur → {og, uyari}
  const sade = (s) => String(s).toLocaleUpperCase('tr').replace(/İ/g, 'I').replace(/Ç/g, 'C').replace(/Ğ/g, 'G').replace(/Ö/g, 'O').replace(/Ş/g, 'S').replace(/Ü/g, 'U').replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim();
  function fark(a, b) { // düzenleme uzaklığı
    let o = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const y = [i]; for (let j = 1; j <= b.length; j++) y[j] = Math.min(o[j] + 1, y[j - 1] + 1, o[j - 1] + (a[i - 1] !== b[j - 1])); o = y; }
    return o[b.length];
  }
  // kr: Kilit.karar sonucu. Numara, silik haneli numara, isim ve sınıf birlikte değerlendirilir; uydurmaz, emin değilse sorar.
  function ogrenciBul(ogrenciler, kr) {
    const a = sade(kr.ad || ''), yaz = a.length > 3;
    const uzak = (o) => { const b = sade(o.ad), p = b.split(' '), t = [p[p.length - 1]].concat(p.slice(0, -1)).join(' '); return Math.min(...[b, t].flatMap((x) => [fark(a, x), fark(a, x.slice(0, Math.max(a.length, 6)))])); }; // "Soyadı Adı" sırası, formda yeri yetmeyip kesilmiş ad
    // Formdaki ismin ne kadarı öğrencinin adında geçiyor (0–1, kelime kelime): tek harf baş harf sayılır, kesik kelime başıyla, uzun kelime bir iki harf hatayla tutar
    const tutan = (m, o) => { const w = m.split(' ').filter(Boolean), b = sade(o.ad).split(' '), u = (x, y) => x === y || (x.length === 1 ? y[0] === x : (x.length >= 3 && y.startsWith(x)) || (Math.min(x.length, y.length) >= 4 && fark(x, y) <= (x.length > 6 ? 2 : 1))); const boy = (l) => l.reduce((t, x) => t + x.length, 0); return boy(w.filter((x) => b.some((y) => u(x, y)))) / boy(w); };
    const benzer = (o) => uzak(o) <= Math.max(2, a.length * 0.3);
    const sinif = (o) => { const m = /^(\d+)[^\p{L}\d]*(.*)$/u.exec(o.sube || ''); return !!m && (!kr.sinif || m[1] === kr.sinif) && (!kr.sube || m[2] === kr.sube); };
    const bul = (no) => (no ? ogrenciler.find((o) => o.no === no) : null), net = bul(kr.no), silik = kr.noIz !== kr.no ? bul(kr.noIz) : null;
    const baskasi = (o) => tutan(a, o) < 1 && ogrenciler.some((x) => x !== o && tutan(a, x) === 1); // formdaki isim bütünüyle başka bir öğrencinin adı
    if (yaz) for (const o of [net, silik]) if (o && benzer(o) && !baskasi(o)) return { og: o, uyari: '' };
    // T.C. ya da telefon daha önce saklandıysa kimin olduğunu söyler; formdaki isim başkasınınsa tek başına yetmez
    const kn = globalThis.TcKimlik ? globalThis.TcKimlik.sahibi(N().veri(), kr.tc) : '', t = kn && ogrenciler.find((o) => o.no === kn);
    if (t && (!yaz || tutan(a, t) >= 0.3) && !(net && net !== t && kr.noKesin !== false && (!yaz || tutan(a, net) >= tutan(a, t)))) return { og: t, uyari: '' };
    if (net && kr.noKesin !== false) { // numara kesin. İsim kısmen tutuyorsa (ikinci adını yazmamış, kısaltmış) sorun yok; bambaşkaysa ya da başka birinin adıysa sorulur
      const p = yaz ? tutan(a, net) : 1; if (p === 1 || (p >= 0.3 && !baskasi(net))) return { og: net, uyari: '' };
      if (a.replace(/ /g, '').length < 5) return { og: net, uyari: 'Formdaki isim okunamadı' };
    }
    const ayri = net && yaz && tutan(a, net) < 0.3 ? 'Numara ' + net.no + ' ' + net.ad + ' adına kayıtlı ama formda "' + kr.ad + '" yazıyor.' : '';
    if (yaz) {
      const s = ogrenciler.map((o) => [uzak(o) + (sinif(o) ? 0 : 0.5), o]).sort((p, q) => p[0] - q[0]);
      if (s[0] && s[0][0] <= Math.max(1.5, a.length * 0.2) && (!s[1] || s[1][0] > s[0][0])) return { og: s[0][1], uyari: kr.no ? 'Numara (' + kr.no + ') tutmuyor, isimden bulundu' : 'Numara yok, isimden bulundu' };
    }
    if (net && kr.noKesin !== false) return { og: null, uyari: ayri || 'Numara ' + net.no + ' ' + net.ad + ' adına kayıtlı ama formda başka bir öğrencinin adı ("' + kr.ad + '") yazıyor.' };
    if (ayri) return { og: null, uyari: ayri };
    if (net && kr.noGor && !silik) return { og: net, uyari: 'Numarada silik işaret var, ' + kr.no + ' okundu' };
    if (silik && kr.noGor && kr.sinif) { const u = [net, silik].filter((o) => o && sinif(o)); if (u.length === 1) return { og: u[0], uyari: 'Numarada silik işaret var, ' + u[0].no + ' okundu' }; }
    // hanelerden biri görünmüyor ya da çift: tek aday varsa ve sınıfı tutuyorsa
    const k = kr.noIz || '';
    if (/[ ?]/.test(k) && k.replace(/[ ?]/g, '').length >= 2 && kr.sinif && kr.sube) { const re = new RegExp('^' + k.replace(/[ ?]/g, '\\d') + '$'), u = ogrenciler.filter((o) => re.test(o.no) && sinif(o)); if (u.length === 1) return { og: u[0], uyari: 'Numaranın bir hanesi okunamadı, sınıfından bulundu' }; }
    return { og: null, uyari: '' };
  }
  const unut = (id) => hazir.delete(id); // form başka cihazda değişti
  function sil(id) { const v = N().veri(); v.sablonlar = liste().filter((s) => s.id !== id); hazir.delete(id); N().degisti(); N().ciz(); }

  globalThis.Tanit = { unut, yukle, ac, formEkrani, liste, tumu, ogrenciBul, sil, tuvalGri, TUR };
})();
