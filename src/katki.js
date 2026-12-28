/* Geliştirmeye katkı: hoca isterse okunan kâğıtların cevap bölümü ve sınıf mevcutları geliştiriciye gider. Kendiliğinden hiçbir şey gönderilmez;
   her seferinde ne gideceği gösterilir. Ad, numara, T.C. gönderilmez: resimden yalnız cevap yuvarlaklarının olduğu yer kesilir.
   Yeni tanıtılan form da hocanın onayıyla gider: önce boşaltılır, hoca elle yazılanları boyar (formSor). Pakette okul adı ya da öğrenci bilgisi yok.
   Adres surum.json "katki" alanından gelir, boşsa bölüm görünmez. globalThis.Katki. Alan taraf: yayin/katki/. */
(function () {
  'use strict';
  const N = () => globalThis.NSR, h = (...a) => N().h(...a), EN = 30;
  const m = document.querySelector('meta[name="nsr-katki"]'), adres = () => (m && /^https?:\/\//.test(m.content) ? m.content : '');
  const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
  // Bölümün bütün sorularını içine alan dikdörtgen (oran)
  function sinir(s, b, n) {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (let i = 0; i < n; i++) { const k = s.kutu(b, i); if (!k) continue; x0 = Math.min(x0, k[0]); y0 = Math.min(y0, k[1]); x1 = Math.max(x1, k[0] + k[2]); y1 = Math.max(y1, k[1] + k[3]); }
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1); return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null;
  }
  function kes(im, [x, y, w, h2]) {
    const c = document.createElement('canvas'); c.width = Math.round(im.width * w); c.height = Math.round(im.height * h2); c.getContext('2d').drawImage(im, -Math.round(im.width * x), -Math.round(im.height * y));
    return c.toDataURL('image/jpeg', 0.8).split(',')[1];
  }
  // Önce elle düzeltilenler, sonra emin olunamayanlar: en çok işe yarayan kâğıtlar
  async function kagitlar(sayfalar) {
    const l = [], v = N().veri();
    for (const s of sayfalar) {
      const o = v.oturumlar.find((x) => x.id === s.oturum), op = o && o.optik && o.optik[s.no]; if (!s.jpeg || !s.kutu || !op || s.katki === op.z) continue;
      l.push({ s, op, sira: op.elle ? 2 : op.s ? 1 : 0 });
    }
    l.sort((a, b) => b.sira - a.sira); const cik = [];
    for (const { s, op } of l.slice(0, EN)) {
      const im = await createImageBitmap(new Blob([s.jpeg], { type: 'image/jpeg' })), bolum = [];
      for (let b = 0; b < op.c.length; b++) { const k = sinir(s, b, op.c[b].length); if (k) bolum.push({ cevap: op.c[b], jpeg: kes(im, k) }); }
      im.close(); if (bolum.length) cik.push({ s, z: op.z, form: s.kagit ? s.kagit.sablon.ad : 'panel', elle: !!op.elle, supheli: (op.q || []).map((q) => (Array.isArray(q) ? q.slice(0, 2) : q)), bolum });
    }
    return cik;
  }
  // ---------- yeni form ----------
  // Tanıtılan form çoğu zaman dolu bir öğrenci kâğıdıdır: gitmeden önce işaretler boşaltılır, elle yazılanlar hocaya boyatılır, o da onaylar.
  const KIMLIK = ['no', 'ad', 'tc', 'grup', 'sube', 'sinif', 'cevap'], YAZI = 60;
  async function gri(f) {
    const b = await createImageBitmap(new Blob([Uint8Array.from(atob(f.ref), (c) => c.charCodeAt(0))], { type: 'image/jpeg' })), c = document.createElement('canvas');
    c.width = f.w; c.height = f.h; c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0, f.w, f.h); b.close(); return globalThis.Tanit.tuvalGri(c);
  }
  // Önce Sablon.bosalt (dolu yuvarlağın yerine boşu koyar), sonra kesin silme: aynı harf/rakamı taşıyan yuvarlaklardan en açığı bütün eşlerinin üstüne konur
  // (silik kurşun kalem izi de kalmaz). → {g, w, h, silinen}
  function temizle(r, alanlar) {
    const S = globalThis.Sablon, t = S.bosalt(r, alanlar), g = t.g.slice(); let silinen = 0;
    for (const a of alanlar) {
      if (!KIMLIK.includes(a.tur)) continue;
      const rw = a.rw || a.r, rh = a.rh || a.r, X = Math.ceil(rw * 1.3), Y = Math.ceil(rh * 1.3), boyuna = (a.tur === 'cevap') !== !!a.ters; // boyuna: aynı harf sütun boyunca
      const v = Array.from({ length: a.satir }, (_, i) => Array.from({ length: a.sutun }, (_, j) => S.koyuluk(t, ...S.merkez(a, i, j), rw, rh)));
      const iyi = (p, q) => { const x = (S.merkez(a, p, q)); return x[0] - X >= 0 && x[1] - Y >= 0 && x[0] + X < r.w && x[1] + Y < r.h; };
      for (let i = 0; i < a.satir; i++) for (let j = 0; j < a.sutun; j++) {
        let en = [v[i][j], i, j];
        for (let p = 0; p < a.satir; p++) for (let q = 0; q < a.sutun; q++) if ((boyuna ? q === j : p === i) && v[p][q] < en[0] && iyi(p, q)) en = [v[p][q], p, q];
        if (v[i][j] - en[0] < 0.04 || !iyi(i, j) || (en[1] === i && en[2] === j)) continue;
        const [x, y] = S.merkez(a, i, j).map(Math.round), [x2, y2] = S.merkez(a, en[1], en[2]).map(Math.round);
        for (let q = -Y; q <= Y; q++) for (let p = -X; p <= X; p++) g[(y + q) * r.w + x + p] = t.g[(y2 + q) * r.w + x2 + p];
        silinen++;
      }
    }
    return { g, w: r.w, h: r.h, silinen };
  }
  const tuvalYap = (r) => {
    const c = document.createElement('canvas'); c.width = r.w; c.height = r.h; const x = c.getContext('2d'), d = x.createImageData(r.w, r.h);
    for (let i = 0, j = 0; j < r.g.length; i += 4, j++) { d.data[i] = d.data[i + 1] = d.data[i + 2] = r.g[j]; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); return c;
  };
  const kutu = (a) => { const X = [a.x0, a.x1].concat((a.kose || []).map((k) => k[0])), Y = [a.y0, a.y1].concat((a.kose || []).map((k) => k[1])), p = (a.r || 10) * 1.8; return [Math.min(...X) - p, Math.min(...Y) - p, Math.max(...X) - Math.min(...X) + 2 * p, Math.max(...Y) - Math.min(...Y) + 2 * p]; };
  const yv = (v) => Math.round(v * 100) / 100;
  // Pakete yalnız bilinen alanlar girer (sunucu da aynısını süzer)
  const alanTemiz = (a) => { const o = { tur: a.tur, ad: String(a.ad || a.tur).slice(0, 40), satir: a.satir, sutun: a.sutun }; for (const k of ['x0', 'y0', 'x1', 'y1', 'r', 'rw', 'rh']) o[k] = yv(a[k] == null ? a.r : a[k]); if (a.ters) o.ters = true; if (a.ilk != null) o.ilk = a.ilk; if (a.kose) o.kose = a.kose.map((k) => [yv(k[0]), yv(k[1])]); return o; };
  async function yolla(paket) { // → kod. Hata fırlatır
    const y = await fetch(adres(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(paket), credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(120000) }), c = await y.json().catch(() => ({}));
    if (!y.ok || !c.kod) throw new Error('yanıt ' + y.status); return c.kod;
  }
  // elle: hoca form listesinden kendisi istedi (vazgeçmek bir daha sorulmamasına yol açmaz)
  async function formSor(f, elle) {
    if (!adres() || !f || !f.ref || (!elle && f.paylas)) return;
    let r; try { r = await gri(f); } catch (e) { console.warn(e); return; }
    const t = temizle(r, f.alanlar), taban = tuvalYap(t), c = h('canvas', { width: t.w, height: t.h, sinif: 'form-onizle', 'data-test': 'form-onizle', 'aria-label': 'Gönderilecek formun resmi' });
    const kor = new Path2D(); kor.rect(0, 0, t.w, t.h); for (const a of f.alanlar) kor.rect(...kutu(a)); // fırça yalnız tanınan bölümlerin dışında boyar (evenodd)
    const cizgiler = []; let kalem = 0.025 * t.w, onay = false, ad = f.ad;
    const ciz = () => {
      const x = c.getContext('2d'); x.globalAlpha = 1; x.drawImage(taban, 0, 0); x.save(); x.clip(kor, 'evenodd'); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = x.lineJoin = 'round';
      for (const z of cizgiler) { x.lineWidth = z.k; x.beginPath(); z.p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); if (z.p.length === 1) x.lineTo(z.p[0][0] + 0.01, z.p[0][1]); x.stroke(); }
      x.restore();
      return x;
    };
    const goster = () => { const x = ciz(); x.strokeStyle = '#2563eb'; x.lineWidth = Math.max(2, t.w / 400); x.setLineDash([8, 6]); x.globalAlpha = 0.75; for (const a of f.alanlar) x.strokeRect(...kutu(a)); x.setLineDash([]); x.globalAlpha = 1; };
    let cizen = null; const yer = (e) => { const b = c.getBoundingClientRect(); return [(e.clientX - b.left) * t.w / b.width, (e.clientY - b.top) * t.h / b.height]; };
    c.addEventListener('pointerdown', (e) => { cizen = { k: kalem, p: [yer(e)] }; cizgiler.push(cizen); try { c.setPointerCapture(e.pointerId); } catch (_) { /* eski tarayıcı */ } e.preventDefault(); goster(); });
    c.addEventListener('pointermove', (e) => { if (!cizen) return; cizen.p.push(yer(e)); goster(); });
    const birak = () => { cizen = null; }; c.addEventListener('pointerup', birak); c.addEventListener('pointercancel', birak);
    goster();
    const boy = (ad2, oran, ts) => h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': ts, 'aria-pressed': String(oran === 0.025), onclick: (e) => { kalem = oran * t.w; e.target.parentNode.querySelectorAll('[aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', String(b === e.target))); } }, ad2);
    const kap = h('div', { sinif: 'form-onizle-kap' }, c);
    const govde = h('div', { sinif: 'form-paylas' },
      h('p', null, 'Bu form başka okulların da işine yarayabilir. Gidecek resim aşağıdadır: işaretli yuvarlaklar boşaltıldı' + (t.silinen ? ' (' + t.silinen + ' işaret silindi)' : '') + '. Kendiliğinden hiçbir şey gitmez.'),
      h('p', { sinif: 'uyari-yazi' }, 'Ekranda öğrencinin adı, numarası ya da imzası kaldıysa parmağınla ya da fareyle üstünü boya. Mavi çizgili yerler formun tanınan bölümleridir, boyanmaz.'),
      h('div', { sinif: 'eylemler' }, boy('İnce', 0.012, 'firca-ince'), boy('Orta', 0.025, 'firca-orta'), boy('Kalın', 0.05, 'firca-kalin'), h('button', { type: 'button', sinif: 'dugme kucuk', 'data-test': 'firca-geri', onclick: () => { cizgiler.pop(); goster(); } }, 'Geri al'), h('button', { type: 'button', sinif: 'bag', 'data-test': 'firca-buyut', onclick: (e) => { const b = kap.classList.toggle('buyuk'); e.target.textContent = b ? 'Küçült' : 'Büyüt'; } }, 'Büyüt')),
      kap,
      h('label', { sinif: 'alan-yazi' }, h('span', null, 'Formun adı (okul adı ya da kişi adı yazma)'), h('input', { type: 'text', value: ad, maxlength: String(YAZI), 'data-test': 'form-paylas-ad', oninput: (e) => { ad = e.target.value; } })),
      h('label', { sinif: 'onay' }, h('input', { type: 'checkbox', 'data-test': 'form-onay', onchange: (e) => { onay = e.target.checked; } }), h('span', null, 'Üstünde öğrenci adı, numarası ya da imza kalmadı')));
    const tamam = await N().pencere({ baslik: 'Bu formu başka okullar da kullansın mı?', govde, tamam: 'Gönder', iptal: 'Hayır', test: 'form-paylas-pencere', kontrol: () => { if (onay && ad.trim()) return true; N().bildir(onay ? 'Formun bir adı olsun.' : 'Önce "Üstünde öğrenci adı, numarası ya da imza kalmadı" kutusunu işaretle.'); return false; } });
    if (!tamam) { if (!elle && !f.paylas) { f.paylas = 'hayir'; N().degisti(); } return; }
    ciz(); const b = await new Promise((cz) => c.toBlob(cz, 'image/jpeg', 0.8)), u = new Uint8Array(await b.arrayBuffer());
    const qr = f.qr != null ? { qr: f.qr } : {}, paket = { bicim: 1, tur: 'form', surum: globalThis.Guncelle.surum, form: Object.assign({ ad: ad.trim().slice(0, YAZI), w: t.w, h: t.h, ref: b64(u), alanlar: f.alanlar.map(alanTemiz) }, qr) };
    N().bildir('Form gönderiliyor…');
    try { const kod = await yolla(paket); f.paylas = 'gitti'; N().degisti(); N().ciz(); await N().pencere({ baslik: 'Gönderildi, teşekkürler', govde: h('p', { 'data-test': 'form-kod' }, 'İncelenip uygun bulunursa herkese güncellemeyle gelir. Sonradan silinmesini istersen şu kodu ilet: ', h('strong', null, kod)), tamam: 'Tamam', iptal: null }); }
    catch (e) { console.warn('Form gönderilemedi: ' + e.message); if (!f.paylas) { f.paylas = 'bekliyor'; N().degisti(); } N().bildir('Şimdi gönderilemedi (internet yok ya da alıcı kapalı). Form listesindeki "Başka okullarla paylaş" ile sonra yeniden dene.'); }
  }
  // form listesi için: hocanın kendi formunun yanındaki düğme (adres yoksa ya da gittiyse çıkmaz)
  const paylasDugme = (f) => (!adres() || f.hazir ? null : f.paylas === 'gitti' ? h('span', { sinif: 'ikincil' }, 'paylaşıldı') : h('button', { type: 'button', sinif: 'bag', 'data-test': 'form-paylas', title: 'Bu formu başka okulların da kullanması için incelemeye gönder', onclick: () => formSor(f, true) }, 'Başka okullarla paylaş'));
  const siniflar = (v) => globalThis.Motor.subeler(v.ogrenciler).map((x) => ({ sube: x.ad, mevcut: v.ogrenciler.filter((o) => o.sube === x.ad).length }));
  async function ac() {
    const resim = (b, ad) => h('img', { src: 'data:image/jpeg;base64,' + b, alt: ad });
    const sayfalar = globalThis.Tara.sayfalar(), kg = await kagitlar(sayfalar), yeni = sayfalar.filter((s) => s.jpeg && s.tuval && !s.katki).slice(0, 5).map((s) => ({ s, jpeg: b64(s.jpeg), sec: false })), sn = siniflar(N().veri()), sec = { kagit: kg.length > 0, sinif: false };
    const onay = (ad, test, o, k) => h('label', { sinif: 'onay' }, h('input', { type: 'checkbox', checked: o[k], 'data-test': test, onchange: (e) => { o[k] = e.target.checked; } }), h('span', null, ad));
    const govde = h('div', { sinif: 'katki' }, h('p', null, 'Yalnız işaretlediklerin gider. Öğrenci adı, numarası ve T.C. kimlik numarası gönderilmez.'),
      kg.length ? h('div', null, onay(kg.length + ' optiğin cevap bölümü ve okunan cevaplar', 'katki-kagit', sec, 'kagit'), h('div', { sinif: 'katki-resim', 'data-test': 'katki-resim' }, kg.map((k) => k.bolum.map((b, i) => resim(b.jpeg, k.form + ' ' + (i + 1) + '. bölüm')))))
        : h('p', { sinif: 'ikincil' }, 'Gönderilecek optik yok. Önce Tara ekranında kâğıt okut; resimler panel kapanınca silinir.'),
      sn.length ? onay('Sınıf adları ve mevcutları: ' + sn.slice(0, 6).map((x) => x.sube + ' ' + x.mevcut).join(', ') + (sn.length > 6 ? '… (' + sn.length + ' sınıf)' : ''), 'katki-sinif', sec, 'sinif') : null,
      yeni.length ? h('div', null, h('p', { sinif: 'uyari-yazi' }, 'Tanınmayan sayfalar bütün hâliyle gider. Üstünde ad ya da numara varsa işaretleme, boş bir formu gönder.'), yeni.map((y, i) => h('div', { sinif: 'katki-sayfa' }, onay('Tanınmayan sayfa ' + (i + 1), 'katki-sayfa', y, 'sec'), resim(y.jpeg, 'Tanınmayan sayfa ' + (i + 1))))) : null);
    const tamam = await N().pencere({ baslik: 'Geliştirmeye katkı', govde, tamam: 'Gönder', test: 'katki-pencere', kontrol: () => { if (sec.kagit || sec.sinif || yeni.some((y) => y.sec)) return true; N().bildir('Göndermek için en az birini işaretle.'); return false; } });
    if (!tamam) return;
    const kgs = sec.kagit ? kg : [], yn = yeni.filter((y) => y.sec), paket = { bicim: 1, surum: globalThis.Guncelle.surum, siniflar: sec.sinif ? sn : [], kagitlar: kgs.map((k) => ({ form: k.form, elle: k.elle, supheli: k.supheli, bolum: k.bolum.map((b) => ({ cevap: b.cevap, jpeg: b.jpeg })) })), sayfalar: yn.map((y) => y.jpeg) };
    N().bildir('Gönderiliyor…');
    try { // text/plain: dosyadan açılan panelde ön istek gerekmez
      const y = await fetch(adres(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(paket), credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(120000) }), c = await y.json(); if (!y.ok || !c.kod) throw new Error('yanıt ' + y.status);
      kgs.forEach((k) => { k.s.katki = k.z; }); yn.forEach((x) => { x.s.katki = 'sayfa'; });
      await N().pencere({ baslik: 'Gönderildi, teşekkürler', govde: h('p', { 'data-test': 'katki-kod' }, 'Sonradan silinmesini istersen şu kodu ilet: ', h('strong', null, c.kod)), tamam: 'Tamam', iptal: null });
    } catch (e) { console.warn('Katkı gönderilemedi: ' + e.message); N().bildir('Gönderilemedi. İnternet bağlantısını denetleyip yeniden dene.'); }
  }
  const bolum = () => (adres() ? h('div', { sinif: 'blok' }, h('h2', null, 'Geliştirmeye katkı'), h('p', { sinif: 'ipucu' }, 'Okumanın iyileşmesi için örnek gönderebilirsin. Kendiliğinden hiçbir şey gitmez; ne gideceğini önce görürsün.'), h('div', { sinif: 'eylemler' }, h('button', { type: 'button', sinif: 'dugme', 'data-test': 'katki-ac', onclick: ac }, 'Gör ve gönder'))) : '');
  globalThis.Katki = { bolum, formSor, paylasDugme, temizle, adresVar: () => !!adres() };
})();
