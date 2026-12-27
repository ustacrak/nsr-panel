/* Geliştirmeye katkı: hoca isterse okunan kâğıtların cevap bölümü ve sınıf mevcutları geliştiriciye gider. Kendiliğinden hiçbir şey gönderilmez;
   her seferinde ne gideceği gösterilir. Ad, numara, T.C. gönderilmez: resimden yalnız cevap yuvarlaklarının olduğu yer kesilir.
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
  async function kes(im, [x, y, w, h2]) {
    const c = document.createElement('canvas'); c.width = Math.round(im.width * w); c.height = Math.round(im.height * h2); c.getContext('2d').drawImage(im, -Math.round(im.width * x), -Math.round(im.height * y));
    return new Uint8Array(await (await new Promise((coz) => c.toBlob(coz, 'image/jpeg', 0.8))).arrayBuffer());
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
      for (let b = 0; b < op.c.length; b++) { const k = sinir(s, b, op.c[b].length); if (k) bolum.push({ cevap: op.c[b], jpeg: await kes(im, k) }); }
      im.close(); if (bolum.length) cik.push({ s, z: op.z, form: s.kagit ? s.kagit.sablon.ad : 'panel', elle: !!op.elle, supheli: (op.q || []).map((q) => (Array.isArray(q) ? q.slice(0, 2) : q)), bolum });
    }
    return cik;
  }
  const siniflar = (v) => globalThis.Motor.subeler(v.ogrenciler).map((x) => ({ sube: x.ad, mevcut: v.ogrenciler.filter((o) => o.sube === x.ad).length }));
  async function ac() {
    const resim = (u, ad) => { const url = URL.createObjectURL(new Blob([u], { type: 'image/jpeg' })); adresler.push(url); return h('img', { src: url, alt: ad, loading: 'lazy' }); }, adresler = [];
    const sayfalar = globalThis.Tara.sayfalar(), kg = await kagitlar(sayfalar), yeni = sayfalar.filter((s) => s.jpeg && s.tuval && !s.katki).slice(0, 5).map((s) => ({ s, sec: false })), sn = siniflar(N().veri()), sec = { kagit: kg.length > 0, sinif: false };
    const onay = (ad, test, o, k) => h('label', { sinif: 'onay' }, h('input', { type: 'checkbox', checked: o[k], 'data-test': test, onchange: (e) => { o[k] = e.target.checked; } }), h('span', null, ad));
    const govde = h('div', { sinif: 'katki' }, h('p', null, 'Yalnız işaretlediklerin gider. Öğrenci adı, numarası ve T.C. kimlik numarası gönderilmez.'),
      kg.length ? h('div', null, onay(kg.length + ' optiğin cevap bölümü ve okunan cevaplar', 'katki-kagit', sec, 'kagit'), h('div', { sinif: 'katki-resim', 'data-test': 'katki-resim' }, kg.map((k) => k.bolum.map((b, i) => resim(b.jpeg, k.form + ' ' + (i + 1) + '. bölüm')))))
        : h('p', { sinif: 'ikincil' }, 'Gönderilecek optik yok. Önce Tara ekranında kâğıt okut; resimler panel kapanınca silinir.'),
      sn.length ? onay('Sınıf adları ve mevcutları: ' + sn.slice(0, 6).map((x) => x.sube + ' ' + x.mevcut).join(', ') + (sn.length > 6 ? '… (' + sn.length + ' sınıf)' : ''), 'katki-sinif', sec, 'sinif') : null,
      yeni.length ? h('div', null, h('p', { sinif: 'uyari-yazi' }, 'Tanınmayan sayfalar bütün hâliyle gider. Üstünde ad ya da numara varsa işaretleme, boş bir formu gönder.'), yeni.map((y, i) => h('div', { sinif: 'katki-sayfa' }, onay('Tanınmayan sayfa ' + (i + 1), 'katki-sayfa', y, 'sec'), resim(y.s.jpeg, 'Tanınmayan sayfa ' + (i + 1))))) : null);
    const tamam = await N().pencere({ baslik: 'Geliştirmeye katkı', govde, tamam: 'Gönder', test: 'katki-pencere', kontrol: () => { if (sec.kagit || sec.sinif || yeni.some((y) => y.sec)) return true; N().bildir('Göndermek için en az birini işaretle.'); return false; } });
    adresler.forEach((u) => URL.revokeObjectURL(u)); if (!tamam) return;
    const kgs = sec.kagit ? kg : [], yn = yeni.filter((y) => y.sec), paket = { bicim: 1, surum: globalThis.Guncelle.surum, siniflar: sec.sinif ? sn : [], kagitlar: kgs.map((k) => ({ form: k.form, elle: k.elle, supheli: k.supheli, bolum: k.bolum.map((b) => ({ cevap: b.cevap, jpeg: b64(b.jpeg) })) })), sayfalar: yn.map((y) => b64(y.s.jpeg)) };
    N().bildir('Gönderiliyor…');
    try { // text/plain: dosyadan açılan panelde ön istek gerekmez
      const y = await fetch(adres(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(paket), credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(120000) }), c = await y.json(); if (!y.ok || !c.kod) throw new Error('yanıt ' + y.status);
      kgs.forEach((k) => { k.s.katki = k.z; }); yn.forEach((x) => { x.s.katki = 'sayfa'; });
      await N().pencere({ baslik: 'Gönderildi, teşekkürler', govde: h('p', { 'data-test': 'katki-kod' }, 'Sonradan silinmesini istersen şu kodu ilet: ', h('strong', null, c.kod)), tamam: 'Tamam', iptal: null });
    } catch (e) { console.warn('Katkı gönderilemedi: ' + e.message); N().bildir('Gönderilemedi. İnternet bağlantısını denetleyip yeniden dene.'); }
  }
  const bolum = () => (adres() ? h('div', { sinif: 'blok' }, h('h2', null, 'Geliştirmeye katkı'), h('p', { sinif: 'ipucu' }, 'Okumanın iyileşmesi için örnek gönderebilirsin. Kendiliğinden hiçbir şey gitmez; ne gideceğini önce görürsün.'), h('div', { sinif: 'eylemler' }, h('button', { type: 'button', sinif: 'dugme', 'data-test': 'katki-ac', onclick: ac }, 'Gör ve gönder'))) : '');
  globalThis.Katki = { bolum };
})();
