/* Onaylı formlar: panel açılışta "yayin" dalındaki formlar.json'a bakar; yeni ya da değişmiş formları SHA-256 denetimiyle indirir, şemasını doğrular,
   bu cihaza kaydeder ve "hazır form" olarak ekler. Yeni panel sürümü gerekmez; çevrimdışıyken daha önce inenler durur.
   Dizinin özeti surum.json'da durur (formlar.json'a yalnız orada varsa bakılır). Hocanın kendi formlarına, sınav kaydına ve cihaz eşitlemesine karışmaz (kayıt yalnız bu cihazın deposunda: Depo.ekYaz).
   İndirilen her şey güvenilmezdir: ad vb. yalnız metin olarak gösterilir; şeması tutmayan form sessizce atlanır. globalThis.Formlar. Hazır liste: hazir.js */
(function () {
  'use strict';
  const N = () => globalThis.NSR, h = (...a) => N().h(...a);
  const SINIR = 24, ENCOK = 500, TURLER = ['no', 'ad', 'kitapcik', 'cevap', 'tc', 'sinif', 'sube', 'alan', 'oturum', 'grup'];
  // SINIR: aynı anda okunmaya hazır tutulan form sayısı. Her form 2 MB'lık gri resim demek ve her kare onlarla karşılaştırılır; fazlası kapalı bekler.
  let depo = {}, ayar = { durum: {}, kullanim: {} }, cozuk = new Map(), kuyruk = Promise.resolve(), hazirMi = false;
  const durum = { son: '', inen: 0, atlanan: 0 };

  // ---------- şema (sunucu: yayin/katki/sunucu.py ile aynı kurallar) ----------
  const sayi = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b, tam = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
  const yazi = (v, n) => typeof v === 'string' && v.length <= n && !/[\u0000-\u001f<>]/.test(v);
  function duz(v, d) { // qr kalıbı gibi serbest ama sınırlı veri
    if (typeof v === 'string') return yazi(v, 120);
    if (typeof v === 'number') return Number.isFinite(v);
    if (typeof v === 'boolean') return true;
    if (d < 3 && Array.isArray(v)) return v.length <= 16 && v.every((x) => duz(x, d + 1));
    if (d < 3 && v && typeof v === 'object') { const k = Object.keys(v); return k.length <= 8 && k.every((a) => /^[A-Za-z0-9_]{1,24}$/.test(a) && duz(v[a], d + 1)); }
    return false;
  }
  function alanGecerli(a, w, hh) {
    if (!a || typeof a !== 'object' || !TURLER.includes(a.tur) || !tam(a.satir, 1, 100) || !tam(a.sutun, 1, 100)) throw 0;
    const ad = a.ad == null ? a.tur : a.ad; if (!yazi(ad, 40) || (a.tur === 'cevap' && !ad.trim())) throw 0;
    const o = { tur: a.tur, ad, satir: a.satir, sutun: a.sutun };
    for (const k of ['x0', 'x1']) { if (!sayi(a[k], -200, w + 200)) throw 0; o[k] = a[k]; }
    for (const k of ['y0', 'y1']) { if (!sayi(a[k], -200, hh + 200)) throw 0; o[k] = a[k]; }
    for (const k of ['r', 'rw', 'rh']) { const v = a[k] == null ? a.r : a[k]; if (!sayi(v, 2, 80)) throw 0; o[k] = v; }
    if (a.ters != null) { if (typeof a.ters !== 'boolean') throw 0; o.ters = a.ters; }
    if (a.ilk != null) { if (!tam(a.ilk, 0, 9)) throw 0; o.ilk = a.ilk; }
    if (a.kose != null) { if (!Array.isArray(a.kose) || a.kose.length !== 4 || !a.kose.every((p) => Array.isArray(p) && p.length === 2 && sayi(p[0], -200, w + 200) && sayi(p[1], -200, hh + 200))) throw 0; o.kose = a.kose.map((p) => [p[0], p[1]]); }
    return o;
  }
  // → temiz kayıt | null. j: ağdan gelen, hiçbir şeyine güvenilmeyen JSON
  function gecerli(j, id) {
    try {
      if (!j || j.nsrFormlar !== 1 || j.id !== id || !/^[a-z0-9-]{3,40}$/.test(id) || !yazi(j.ad, 60) || !j.ad.trim() || !tam(j.surum, 1, 9999) || !tam(j.w, 300, 4000) || !tam(j.h, 300, 6000)) return null;
      if (typeof j.ref !== 'string' || j.ref.length > 1200000 || !j.ref.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(j.ref)) return null;
      if (!Array.isArray(j.alanlar) || !j.alanlar.length || j.alanlar.length > 40) return null;
      const alanlar = j.alanlar.map((a) => alanGecerli(a, j.w, j.h));
      if (!alanlar.some((a) => a.tur === 'cevap') || alanlar.reduce((t, a) => t + a.satir * a.sutun, 0) > 8000) return null;
      if (j.qr != null && !duz(j.qr, 0)) return null;
      return { id, ad: j.ad.trim(), surum: j.surum, w: j.w, h: j.h, ref: j.ref, alanlar, qr: j.qr == null ? undefined : j.qr };
    } catch (_) { return null; }
  }

  // ---------- hazır liste ----------
  const sozcu = (k) => ({ id: k.id, ad: k.ad, w: k.w, h: k.h, alanlar: k.alanlar.map((a) => Object.assign({ ilk: 0 }, a)), hazir: true, indirilen: true, qr: k.qr });
  // Hocanın kendi tanıttığı formla aynıysa (bölümler ve yerleri tutuyor) ikisi birden çıkmaz; hocanınki öncelikli
  const karekod = (x) => (x.qr && x.qr.kalip) || '';
  const ayni = (a, b) => !(karekod(a) && karekod(b) && karekod(a) !== karekod(b)) && a.alanlar.length === b.alanlar.length && Math.abs(a.w / a.h - b.w / b.h) < 0.03 && a.alanlar.every((p, i) => {
    const q = b.alanlar[i]; return p.tur === q.tur && p.satir === q.satir && p.sutun === q.sutun && Math.abs(p.x0 / a.w - q.x0 / b.w) < 0.03 && Math.abs(p.y0 / a.h - q.y0 / b.h) < 0.03;
  });
  function aktifler() { // kapatılmayanlar: elle açılanlar, sonra son kullanılanlar, sonra yeniler; en çok SINIR tane
    const d = ayar.durum, l = Object.values(depo).filter((k) => d[k.id] !== 'kapali');
    l.sort((p, q) => (d[q.id] === 'acik') - (d[p.id] === 'acik') || (ayar.kullanim[q.id] || 0) - (ayar.kullanim[p.id] || 0) || q.sira - p.sira);
    return l.slice(0, SINIR).map((k) => k.id);
  }
  const kendi = () => { try { return N().veri().sablonlar || []; } catch (_) { return []; } };
  // hazir.js buradan okur: {sablon, ref} listesi. Yalnız çözülmüş (resmi hazır) olanlar girer.
  function etkin() { const v = kendi(); return aktifler().filter((id) => cozuk.has(id) && !v.some((t) => t.id !== id && ayni(t, cozuk.get(id).sablon))).map((id) => cozuk.get(id)); }
  async function coz(k) {
    const b = await createImageBitmap(new Blob([Uint8Array.from(atob(k.ref), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }));
    const c = document.createElement('canvas'); c.width = k.w; c.height = k.h; c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0, k.w, k.h); b.close();
    return { sablon: sozcu(k), ref: globalThis.Tanit.tuvalGri(c) };
  }
  // Etkin olacakların resmini arka planda çözer, olmayacakları bellekten atar (ana ekran donmasın diye tek tek)
  function hazirla() {
    return (kuyruk = kuyruk.then(async () => {
      const a = new Set(aktifler());
      for (const id of [...cozuk.keys()]) if (!a.has(id)) cozuk.delete(id);
      for (const id of a) if (!cozuk.has(id)) { try { cozuk.set(id, await coz(depo[id])); } catch (e) { console.warn('Hazır form çözülemedi: ' + e.message); } await new Promise((r) => setTimeout(r, 0)); }
    }).catch((e) => console.warn(e)));
  }
  const sakla = () => N().depo.ekYaz('hazirform', { depo }).catch((e) => console.warn(e));
  let ayarZaman = 0;
  const ayarSakla = () => { clearTimeout(ayarZaman); ayarZaman = setTimeout(() => N().depo.ekYaz('hazirformayar', ayar).catch((e) => console.warn(e)), 1500); };
  function kullan(id) { if (depo[id]) { ayar.kullanim[id] = Date.now(); ayarSakla(); } } // tara.js: bu formdan kâğıt okundu

  // ---------- indirme ----------
  const ozet = async (b) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (x) => x.toString(16).padStart(2, '0')).join('');
  async function bak() {
    const kok = globalThis.Guncelle && globalThis.Guncelle.kok(); durum.son = '';
    if (!kok || !navigator.onLine || document.querySelector('meta[name="sinav-deneme"]')) return (durum.son = 'yok');
    try {
      const sr = await fetch(kok + 'surum.json', { cache: 'no-store', signal: AbortSignal.timeout(8000) }); // dizinin özeti burada (paket.mjs)
      if (!sr.ok) return (durum.son = 'yok');
      const fi = (await sr.json() || {}).formlar;
      if (!fi || fi.yol !== 'formlar.json' || !/^[0-9a-f]{64}$/.test(fi.sha256)) return (durum.son = 'yok'); // bu yayında form dizini yok
      const r = await fetch(kok + 'formlar.json', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!r.ok) return (durum.son = 'yok');
      const hb = new Uint8Array(await r.arrayBuffer());
      if (hb.length > 400000 || await ozet(hb) !== fi.sha256) return (durum.son = 'bozuk');
      const j = JSON.parse(new TextDecoder().decode(hb));
      if (!j || j.bicim !== 1 || !Array.isArray(j.formlar) || j.formlar.length > ENCOK) return (durum.son = 'bozuk');
      const dizin = j.formlar.filter((e) => e && /^[a-z0-9-]{3,40}$/.test(e.id) && e.yol === 'formlar/' + e.id + '.json' && /^[0-9a-f]{64}$/.test(e.sha256) && tam(e.boyut, 1, 1300000)), yeni = {};
      let degisti = false; durum.inen = 0; durum.atlanan = j.formlar.length - dizin.length;
      for (const [sira, e] of dizin.entries()) {
        const var_ = depo[e.id];
        if (var_ && var_.sha === e.sha256) { yeni[e.id] = Object.assign(var_, { sira }); continue; }
        try {
          const y = await fetch(kok + e.yol, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
          if (!y.ok) throw new Error('indirilemedi');
          const b = new Uint8Array(await y.arrayBuffer());
          if (b.length > 1300000 || await ozet(b) !== e.sha256) throw new Error('özet tutmadı');
          const k = gecerli(JSON.parse(new TextDecoder().decode(b)), e.id); if (!k) throw new Error('şema uymadı');
          yeni[e.id] = Object.assign(k, { sha: e.sha256, sira }); durum.inen++; degisti = true; cozuk.delete(e.id); globalThis.Tanit.unut(e.id); // değişen formun eski resmi atılır
        } catch (x) { durum.atlanan++; console.warn('Hazır form atlandı (' + e.id + '): ' + x.message); if (var_) yeni[e.id] = Object.assign(var_, { sira }); }
      }
      if (Object.keys(depo).some((id) => !yeni[id])) degisti = true; // yayından kalkmış
      depo = yeni;
      if (degisti) { await sakla(); await hazirla(); if (N().yol().ekran === 'tara' && !document.querySelector('.kamera')) N().ciz(); }
      return (durum.son = 'tamam');
    } catch (e) { return (durum.son = 'ulasilamadi'); }
  }

  // ---------- ekran ----------
  function arayuz() {
    if (!Object.keys(depo).length) return '';
    const a = new Set(aktifler()), v = kendi(), l = Object.values(depo).sort((p, q) => a.has(q.id) - a.has(p.id) || p.ad.localeCompare(q.ad, 'tr'));
    return h('details', { sinif: 'katla', 'data-test': 'hazir-formlar' }, h('summary', null, 'Hazır formlar (' + l.length + ')'), h('div', { sinif: 'katla-ic' },
      h('p', { sinif: 'ikincil' }, 'Güncellemeyle gelen, onaylanmış yayınevi formları. Aynı anda en çok ' + SINIR + ' tanesi kullanılır (en son kullanılanlar önde); kullanmadığını kapatırsan okuma hızlanır.'),
      l.map((k) => { const cift = v.some((t) => ayni(t, { w: k.w, h: k.h, alanlar: k.alanlar, qr: k.qr })); return h('label', { sinif: 'onay' }, h('input', { type: 'checkbox', checked: a.has(k.id), 'data-test': 'hazir-sec', 'aria-label': k.ad + ' formunu kullan',
        onchange: async (e) => { ayar.durum[k.id] = e.target.checked ? 'acik' : 'kapali'; ayarSakla(); await hazirla(); N().ciz(); } }), h('span', null, k.ad, cift ? h('span', { sinif: 'ikincil' }, ' · kendi tanıttığın form kullanılıyor') : !a.has(k.id) && ayar.durum[k.id] !== 'kapali' ? h('span', { sinif: 'ikincil' }, ' · sınır dolu, beklemede') : null)); })));
  }
  async function basla() {
    for (let i = 0; i < 300 && !(globalThis.NSR && globalThis.NSR.depo && document.documentElement.hasAttribute('data-hazir')); i++) await new Promise((r) => setTimeout(r, 200));
    if (!globalThis.NSR || !globalThis.NSR.depo) return;
    try {
      const k = await N().depo.ekOku('hazirform'), a = await N().depo.ekOku('hazirformayar');
      if (a && a.durum && a.kullanim) ayar = a;
      if (k && k.depo) for (const id of Object.keys(k.depo)) { const g = gecerli(Object.assign({ nsrFormlar: 1 }, k.depo[id]), id); if (g) depo[id] = Object.assign(g, { sha: k.depo[id].sha, sira: k.depo[id].sira || 0 }); }
    } catch (e) { console.warn(e); }
    await hazirla(); hazirMi = true;
    await bak();
  }
  globalThis.Formlar = { etkin, arayuz, kullan, kullanimlar: () => ayar.kullanim, bak, hazirla, gecerli, ayni, SINIR, durum, sayi: () => Object.keys(depo).length, hazirMi: () => hazirMi, acilis: basla() };
})();
