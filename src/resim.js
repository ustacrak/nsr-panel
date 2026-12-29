/* Okunan optiklerin resmi bu cihazda saklanır (IndexedDB, Depo.ekYaz): sayfa yenilense, liste silinse de "Optik" düğmesi kâğıdı gösterir.
   Sınav kaydına, yedeğe, kayıt dosyasına ve cihaz eşitlemesine girmez. Gri, küçük JPEG; en çok SINIR kâğıt, dolunca en eskiler gider. globalThis.Resim */
(function () {
  'use strict';
  let SINIR = 600; const UZUN = 1600, KALITE = 0.6, ON = 'resim|';
  const N = () => globalThis.NSR, depo = () => N().depo;
  const ad = (o, no) => ON + o + '|' + no;
  let dizin = null, sira = Promise.resolve(); // dizin: [[ad, zaman]] eskiden yeniye; sira: yazmalar tek tek, arkada
  const arka = (f) => { const p = sira.then(f).catch(() => { /* kota dolu ya da depo yok: sessizce atla */ }); sira = p; return p; };
  async function dizinAl() {
    if (dizin) return dizin;
    const k = await depo().ekOku('resimdizin').catch(() => null), var_ = new Set(await depo().ekAdlar(ON).catch(() => [])), z = new Map(((k && k.l) || []).map((x) => [x[0], x[1]]));
    dizin = [...var_].map((a) => [a, z.get(a) || 0]).sort((p, q) => p[1] - q[1]); // dizinde olmayan (yarım kalmış) en eski sayılır
    return dizin;
  }
  const dizinYaz = () => depo().ekYaz('resimdizin', { l: dizin });
  // Resmi küçültüp griye çevirir: uzun kenar UZUN, JPEG KALITE
  async function kucult(jpeg, w, h) {
    const b = await createImageBitmap(new Blob([jpeg], { type: 'image/jpeg' })), e = Math.min(1, UZUN / Math.max(b.width, b.height)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.width * e)); c.height = Math.max(1, Math.round(b.height * e));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.filter = 'grayscale(1)'; x.drawImage(b, 0, 0, c.width, c.height); b.close();
    const blob = await new Promise((coz) => c.toBlob(coz, 'image/jpeg', KALITE)), ba = new Uint8Array(await blob.arrayBuffer()), g = { jpeg: ba, w: c.width, h: c.height };
    c.width = c.height = 0; return g;
  }
  // r: {jpeg, w, h, kutular}; kutular: bölüm × soru → [x, y, w, h] oran
  function yaz(o, no, r) {
    return arka(async () => {
      const a = ad(o, no), g = await kucult(r.jpeg, r.w, r.h), d = await dizinAl();
      await depo().ekYaz(a, { jpeg: g.jpeg, w: g.w, h: g.h, kutular: r.kutular, z: Date.now() });
      const i = d.findIndex((x) => x[0] === a); if (i >= 0) d.splice(i, 1); d.push([a, Date.now()]);
      while (d.length > SINIR) await depo().ekYaz(d.shift()[0], null);
      await dizinYaz();
    });
  }
  const oku = async (o, no) => { try { await sira; return await depo().ekOku(ad(o, no)); } catch (e) { return null; } };
  function sil(o, no) {
    return arka(async () => { const a = ad(o, no), d = await dizinAl(), i = d.findIndex((x) => x[0] === a); await depo().ekYaz(a, null); if (i >= 0) { d.splice(i, 1); await dizinYaz(); } });
  }
  // Öğrenci numarası değişti: resim yeni numaraya geçer (yenide resim varsa yerine geçer)
  function tasi(o, eski, yeni) {
    if (eski === yeni) return sira;
    return arka(async () => { const r = await depo().ekOku(ad(o, eski)); if (!r) return; const a = ad(o, yeni), d = await dizinAl(); await depo().ekYaz(a, r); await depo().ekYaz(ad(o, eski), null); const sirala = (x) => x[0] !== a && x[0] !== ad(o, eski); dizin = d.filter(sirala).concat([[a, r.z || Date.now()]]); await dizinYaz(); });
  }
  // Silinmiş sınavın ya da optiğin resimleri gider (silme geri alınabildiği için kayıt açılırken bir kez bakılır)
  let supurdu = false;
  function supur() {
    if (supurdu) return sira; supurdu = true;
    return arka(async () => {
      const ot = (N().veri().oturumlar || []), d = await dizinAl(), gidecek = d.filter(([a]) => { const [, o, no] = a.split('|'), t = ot.find((x) => x.id === o); return !t || !t.optik || !t.optik[no]; });
      for (const [a] of gidecek) await depo().ekYaz(a, null);
      if (gidecek.length) { dizin = d.filter((x) => !gidecek.includes(x)); await dizinYaz(); }
    });
  }
  function hepsiniSil() { return arka(async () => { for (const a of await depo().ekAdlar(ON)) await depo().ekYaz(a, null); dizin = []; await dizinYaz(); }); }
  globalThis.Resim = { yaz, oku, sil, tasi, supur, hepsiniSil, _sinir: (n) => { SINIR = n; }, _bekle: () => sira };
})();
