/* Güncelleme: GitHub'daki "yayin" dalında surum.json okunur; yeni sürüm varsa arayüz sorar, onayda dosyalar değişir.
   İnternet yoksa sessizce geçer. Her dosyanın SHA-256 özeti tutmazsa hiçbir şey yazılmaz. */
(function () {
  'use strict';
  const m = document.querySelector('meta[name="nsr-surum"]');
  const surum = m ? m.content : '0.0.0', depo = m ? m.dataset.depo : '';
  const kok = () => globalThis.__guncelleKok || (depo ? 'https://raw.githubusercontent.com/' + depo + '/yayin/' : '');
  const izinli = /^(NSR Panel\.html|Sistem\/(KULLANIM\.md|surum\.json))$/;
  function yeniMi(a, b) {
    const p = a.split('.').map(Number), q = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) if ((p[i] || 0) !== (q[i] || 0)) return (p[i] || 0) > (q[i] || 0);
    return false;
  }
  // → yeni sürüm | null (yok) | elle bakılırken ulaşılamadıysa false
  async function kontrol(elle) {
    if (document.querySelector('meta[name="nsr-web"]')) return null; // sitesinden açılan panel zaten en yenisidir
    const olmadi = elle ? false : null;
    if (!kok() || !navigator.onLine || document.querySelector('meta[name="sinav-deneme"]')) return olmadi;
    try {
      const r = await fetch(kok() + 'surum.json', { cache: 'no-store', signal: AbortSignal.timeout(6000) });
      if (!r.ok) return olmadi;
      const s = await r.json();
      if (!s || !/^\d+\.\d+\.\d+$/.test(s.surum) || !yeniMi(s.surum, surum)) return null;
      return { surum: s.surum, not: String(s.not || '').slice(0, 120), dosyalar: s.dosyalar || [], sayfa: 'https://github.com/' + depo + '/releases/latest' };
    } catch (e) { return olmadi; }
  }
  async function uygula(s) {
    const D = globalThis.Depo, yazilacak = [];
    if (!s.dosyalar.length || s.dosyalar.some((d) => !izinli.test(d.yol))) throw new Error('Güncelleme dosyası beklenen biçimde değil. Hiçbir şey değişmedi.');
    for (const d of s.dosyalar) {
      const r = await fetch(kok() + d.yol.split('/').map(encodeURIComponent).join('/'), { cache: 'no-store' }).catch(() => null);
      if (!r || !r.ok) throw new Error('Yeni sürüm indirilemedi. İnterneti kontrol edip yeniden dene.');
      const b = new Uint8Array(await r.arrayBuffer());
      const o = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), (x) => x.toString(16).padStart(2, '0')).join('');
      if (o !== d.sha256) throw new Error('İndirilen dosya bozuk çıktı. Hiçbir şey değişmedi, yeniden dene.');
      yazilacak.push([d.yol === 'NSR Panel.html' ? D.htmlAd : d.yol, b]);
    }
    yazilacak.sort((a, b) => /\.html$/.test(a[0]) - /\.html$/.test(b[0])); // panel en son: yarıda kalırsa eski panel çalışır
    // Firefox klasöre yazamaz, Chrome da .html yazmayı engelleyebilir: o zaman yeni panel indirilir (hata.html)
    for (const [yol, b] of yazilacak) if (!await D.dosyaYaz(yol, b) && /\.html$/.test(yol)) throw Object.assign(new Error('Klasöre yazılamadı.'), { html: b });
  }
  globalThis.Guncelle = { surum, kontrol, uygula, yeniMi, kok };
})();
