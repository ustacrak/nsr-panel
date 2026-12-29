/* Öneri ve sorun bildirimi: hoca yazar, alıcıya (yayin/katki/sunucu.py) gider; durumu (Bekliyor / Onaylandı / Reddedildi / Çözüldü + kısa yanıt) gönderirken dönen gizli kodla sorulur.
   Adres katkıyla aynıdır (meta nsr-katki); boşsa bölüm görünmez. Gönderilenler ve yarım kalan taslak yalnız bu cihazda durur (Depo.ekYaz 'bildirim').
   Gitmeyen yazı kaybolmaz. Ad, numara, T.C. yazılmasın diye uyarılır; metinde 11 haneli sayı varsa göndermeden önce sorulur. globalThis.Bildirim. */
(function () {
  'use strict';
  const N = () => globalThis.NSR, h = (...a) => N().h(...a), EN_UZUN = 2000, EN_KAYIT = 30, YENILE_MS = 15000;
  const m = document.querySelector('meta[name="nsr-katki"]'), adres = () => (m && /^https?:\/\//.test(m.content) ? m.content : '');
  const DURUM = { bekliyor: 'Bekliyor', onaylandi: 'Onaylandı', reddedildi: 'Reddedildi', cozuldu: 'Çözüldü', yok: 'Alıcıda görünmüyor' };
  const D = { yuklu: false, yukleniyor: false, liste: [], taslak: { cins: 'sorun', metin: '', iletisim: '', ek: true }, son: 0, listeKap: null };
  let kayitZaman = 0;
  const sakla = () => N().depo.ekYaz('bildirim', { liste: D.liste, taslak: D.taslak }).catch((e) => console.warn(e));
  const taslakSakla = () => { clearTimeout(kayitZaman); kayitZaman = setTimeout(sakla, 800); };
  async function yukle() {
    if (D.yuklu || D.yukleniyor) return; D.yukleniyor = true;
    try { const k = await N().depo.ekOku('bildirim'); if (k) { if (Array.isArray(k.liste)) D.liste = k.liste.slice(0, EN_KAYIT); if (k.taslak && typeof k.taslak === 'object') D.taslak = Object.assign(D.taslak, k.taslak); } } catch (e) { console.warn(e); }
    D.yuklu = true; D.yukleniyor = false; if (D.kap && D.kap.isConnected) { cizTum(); yenile(); }
  }
  // Gönderilecek tarayıcı türü: yalnız ad + büyük sürüm + sistem (ince ayrıntı yok)
  function tarayici() {
    const u = navigator.userAgent || '', t = [[/Firefox\/(\d+)/, 'Firefox'], [/Edg\/(\d+)/, 'Edge'], [/OPR\/(\d+)/, 'Opera'], [/Chrome\/(\d+)/, 'Chrome'], [/Version\/(\d+).*Safari/, 'Safari']].find(([r]) => r.test(u)), s = /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac OS/.test(u) ? 'macOS' : /Linux/.test(u) ? 'Linux' : '';
    return ((t ? t[1] + ' ' + u.match(t[0])[1] : 'tarayıcı') + (s ? ', ' + s : '')).slice(0, 60);
  }
  const surum = () => String(globalThis.Guncelle.surum || '').slice(0, 12);
  const tarih = (t) => { const d = new Date(t); return isNaN(d) ? '' : d.getDate() + '.' + (d.getMonth() + 1) + '.' + d.getFullYear(); };
  const onbir = (s) => /(?:^|\D)\d{11}(?!\d)/.test(s.replace(/(\d)[ .-](?=\d)/g, '$1')); // 11 haneli sayı (T.C. ya da telefon olabilir)
  const istek = (ek, govde) => fetch(adres() + (adres().includes('?') ? '&' : '?') + ek, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(govde), credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) });
  const yolla = (govde) => fetch(adres(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(govde), credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20000) });

  // Durum sorgusu: kodlar 20'şer gider; dönen yalnız durum + yanıt. Ağ yoksa eski durum kalır.
  async function yenile(zorla) {
    if (!adres() || !D.liste.length || (!zorla && Date.now() - D.son < YENILE_MS)) return; D.son = Date.now(); let hata = false;
    for (let i = 0; i < D.liste.length; i += 20) {
      const dilim = D.liste.slice(i, i + 20);
      try {
        const y = await istek('durum', { bicim: 1, tur: 'durum', kodlar: dilim.map((x) => x.kod) }), c = await y.json(); if (!y.ok || !c.durumlar) throw new Error('yanıt ' + y.status);
        for (const x of dilim) { const d = c.durumlar[x.kod]; if (d && DURUM[d.d]) { x.durum = d.d; x.yanit = String(d.y || '').slice(0, 300); } }
      } catch (e) { hata = true; console.warn('Bildirim durumu alınamadı: ' + e.message); }
    }
    D.hata = hata; sakla(); if (D.listeKap && D.listeKap.isConnected) cizListe();
  }

  async function gonder() {
    const t = D.taslak, metin = t.metin.trim();
    if (metin.length < 3) { N().bildir('Önce yazını yaz.'); return; }
    if (onbir(metin) && !(await N().pencere({ baslik: 'Yazıda 11 haneli bir sayı var', govde: h('p', null, 'T.C. kimlik ya da telefon numarası olabilir. Bunlar gönderilmesin. Yine de gönderilsin mi?'), tamam: 'Yine de gönder', iptal: 'Düzenle', test: 'bildirim-onbir' }))) return;
    const paket = { bicim: 1, tur: 'bildirim', cins: t.cins, metin, iletisim: t.iletisim.trim().slice(0, 120) };
    if (t.ek) { paket.surum = surum(); paket.tarayici = tarayici(); }
    N().bildir('Gönderiliyor…');
    try {
      const y = await yolla(paket), c = await y.json().catch(() => ({})); if (!y.ok || !c.kod) throw new Error('yanıt ' + y.status);
      D.liste.unshift({ kod: c.kod, cins: t.cins, metin, tarih: new Date().toISOString(), durum: 'bekliyor', yanit: '' }); D.liste = D.liste.slice(0, EN_KAYIT);
      D.taslak = Object.assign(t, { metin: '', iletisim: '', ek: true }); sakla(); N().bildir('Gönderildi, teşekkürler. Durumu aşağıda görünür.'); cizTum();
    } catch (e) { console.warn('Bildirim gönderilemedi: ' + e.message); sakla(); N().bildir('Şimdi gönderilemedi (internet yok ya da alıcı kapalı). Yazdığın kayboldu sayılmaz, burada duruyor; sonra yeniden dene.'); }
  }

  function cizListe() {
    const k = D.listeKap; if (!k) return;
    k.replaceChildren(...(D.liste.length ? [h('div', { 'data-test': 'bildirim-liste' }, h('h3', { sinif: 'bildirim-baslik' }, 'Gönderdiklerim'), D.liste.map((x) => h('div', { sinif: 'bildirim-satir', 'data-test': 'bildirim-satir' },
      h('div', { sinif: 'bildirim-ust' }, h('span', { sinif: 'ikincil' }, (x.cins === 'oneri' ? 'Öneri' : 'Sorun') + ' · ' + tarih(x.tarih)), h('span', { sinif: 'rozet-salon bildirim-' + x.durum, 'data-test': 'bildirim-durum' }, DURUM[x.durum] || DURUM.bekliyor)),
      h('div', { sinif: 'bildirim-metin' }, x.metin.length > 140 ? x.metin.slice(0, 140) + '…' : x.metin),
      x.yanit ? h('div', { sinif: 'bildirim-yanit', 'data-test': 'bildirim-yanit' }, h('b', null, 'Yanıt: '), x.yanit) : null))),
      h('div', { sinif: 'eylemler' }, h('button', { type: 'button', sinif: 'bag', 'data-test': 'bildirim-yenile', onclick: () => yenile(true) }, 'Durumları yenile'), D.hata ? h('span', { sinif: 'ikincil' }, 'Şimdi alınamadı, eski durumlar görünüyor.') : null)]
      : [h('p', { sinif: 'ikincil' }, 'Henüz bir şey göndermedin.')]));
  }

  function cizTum() {
    const kap = D.kap; if (!kap) return; const t = D.taslak;
    const sec = (d, ad) => h('label', { sinif: 'onay bildirim-cins' }, h('input', { type: 'radio', name: 'bildirim-cins', value: d, checked: t.cins === d, 'data-test': 'bildirim-tur-' + d, onchange: () => { t.cins = d; taslakSakla(); } }), h('span', null, ad));
    const ekMetin = h('span', { sinif: 'ipucu', 'data-test': 'bildirim-ek-metin' });
    const ekYaz = () => { ekMetin.textContent = t.ek ? 'Gidecek: panel sürümü ' + surum() + ', tarayıcı: ' + tarayici() : 'Sürüm ve tarayıcı bilgisi gitmeyecek.'; }; ekYaz();
    D.listeKap = h('div', { sinif: 'bildirim-kap' });
    kap.replaceChildren(h('h2', null, 'Öneri ve sorun bildir'),
      h('p', { sinif: 'ipucu' }, 'Bir şey yanlış çalışıyorsa ya da eksikse yaz. Okuruz; sonucu aşağıda görürsün.'),
      h('div', { sinif: 'eylemler' }, sec('sorun', 'Sorun'), sec('oneri', 'Öneri')),
      h('label', { sinif: 'alan' }, h('span', { sinif: 'etiket' }, 'Ne olmuş?'), h('textarea', { rows: '5', maxlength: String(EN_UZUN), value: t.metin, 'data-test': 'bildirim-metin', placeholder: 'Örnek: Okuttuğum kâğıt yanlış sınıfa gitti.', oninput: (e) => { t.metin = e.target.value; taslakSakla(); } })),
      h('p', { sinif: 'uyari-yazi', 'data-test': 'bildirim-uyari' }, 'Öğrenci adı, numarası ve T.C. kimlik numarası yazma.'),
      h('label', { sinif: 'alan' }, h('span', { sinif: 'etiket' }, 'Sana nasıl ulaşalım? (boş bırakabilirsin)'), h('input', { type: 'text', maxlength: '120', value: t.iletisim, autocomplete: 'off', 'data-test': 'bildirim-iletisim', oninput: (e) => { t.iletisim = e.target.value; taslakSakla(); } })),
      h('label', { sinif: 'onay' }, h('input', { type: 'checkbox', checked: t.ek, 'data-test': 'bildirim-ek', onchange: (e) => { t.ek = e.target.checked; ekYaz(); taslakSakla(); } }), h('span', null, 'Panel sürümü ve tarayıcı türü de eklensin')), ekMetin,
      h('div', { sinif: 'eylemler' }, h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'bildirim-gonder', onclick: gonder }, 'Gönder')),
      D.listeKap);
    cizListe();
  }

  const bolum = () => {
    if (!adres()) return '';
    D.kap = h('div', { sinif: 'blok', 'data-test': 'bildirim-bolum' }); D.listeKap = null; cizTum();
    if (!D.yuklu) yukle(); else yenile();
    return D.kap;
  };
  // Google Form (surum.json "geri"): sunucu gerekmez, hoca yeni sekmede yazar. Bağlantıda SURUM yazan yere panel sürümü ve tarayıcı konur (formun "önceden doldurulmuş bağlantı"sı)
  const geri = (document.querySelector('meta[name="nsr-geri"]') || {}).content || '';
  const formBolumu = () => h('div', { sinif: 'blok' }, h('h2', null, 'Öneri ve sorun bildir'),
    h('p', { sinif: 'ipucu' }, 'Bir şey yanlış çalışıyorsa ya da eksikse yaz. Açılan forma öğrenci adı, numarası ve T.C. kimlik numarası yazma.'),
    h('a', { sinif: 'dugme', 'data-test': 'geri-form', target: '_blank', rel: 'noopener noreferrer', href: geri.replace('SURUM', encodeURIComponent(surum() + ' · ' + tarayici())) }, 'Formu aç'));
  globalThis.Bildirim = { bolum: () => (/^https:\/\/(docs\.google\.com|forms\.gle)\//.test(geri) ? formBolumu() : bolum()), yenile, onbir, adresVar: () => !!adres() };
})();
