/* Paneli başkasına gönderme: indirme sayfasının bağlantısı, karekodu, WhatsApp. Yalnız programın adresi gider, kayıtlardan hiçbir şey gitmez.
   Sayfa yayin/sayfa.html'den üretilir, GitHub Pages'te durur. globalThis.Paylas */
(function () {
  'use strict';
  const N = () => globalThis.NSR, h = (...a) => N().h(...a);
  const m = document.querySelector('meta[name="nsr-surum"]'), [kim, ne] = (m && m.dataset.depo || '').split('/');
  const adres = kim && ne ? 'https://' + kim + '.github.io/' + ne + '/' : '';
  const METIN = 'NSR Panel: sınav yerleştirme, yoklama ve optik okuma. Ücretsiz, bilgisayarda ve Android telefonda çalışır.\n' + adres;

  function karekod(boy) { // koyu temada da beyaz üstüne siyah
    const q = globalThis.qrcode(0, 'M'); q.addData(adres); q.make();
    const n = q.getModuleCount(), c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = (n + 8) * boy;
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#000';
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (q.isDark(i, j)) x.fillRect((j + 4) * boy, (i + 4) * boy, boy, boy);
    c.className = 'paylas-kod'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'İndirme sayfasının karekodu'); return c;
  }
  async function kopyala(kutu) {
    try { await navigator.clipboard.writeText(adres); } catch (e) { // izin yok ya da eski tarayıcı
      kutu.focus(); kutu.select(); if (!document.execCommand('copy')) { N().bildir('Kopyalanamadı. Yazıyı seçip kendin kopyala.'); return; }
    }
    N().bildir('Bağlantı kopyalandı.');
  }
  // Telefonun kendi paylaşma menüsü (uygulama ya da mobil tarayıcı); yoksa null
  function menu() {
    const M = globalThis.NSRMobil;
    if (M && M.metinPaylas) return () => M.metinPaylas(METIN);
    if (!M && navigator.share && matchMedia('(pointer: coarse)').matches) return () => navigator.share({ title: 'NSR Panel', text: METIN }).catch(() => {});
    return null;
  }
  function ac() {
    setTimeout(() => { kutu.setSelectionRange(0, 0); kutu.scrollLeft = 0; }, 0); // adresin başı görünsün
    const kutu = h('input', { type: 'text', readonly: true, value: adres, 'aria-label': 'İndirme bağlantısı', 'data-test': 'paylas-adres', onclick: (e) => e.target.select() }), paylas = menu();
    return N().pencere({
      baslik: 'Paneli paylaş', tamam: 'Kapat', iptal: null, test: 'paylas',
      govde: h('div', { sinif: 'paylas' }, karekod(8),
        h('div', null,
          h('p', null, 'Karşındaki telefonun kamerasıyla okutsun ya da bağlantıyı gönder. Açılan sayfada bilgisayar ve Android için indirme düğmeleri var.'),
          h('div', { sinif: 'paylas-adres' }, kutu, h('button', { type: 'button', sinif: 'dugme', 'data-test': 'paylas-kopyala', onclick: () => kopyala(kutu) }, 'Kopyala')),
          h('div', { sinif: 'eylemler' }, paylas ? h('button', { type: 'button', sinif: 'dugme ana-dugme', 'data-test': 'paylas-menu', onclick: paylas }, 'Gönder')
            : h('a', { sinif: 'dugme ana-dugme', 'data-test': 'paylas-whatsapp', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent(METIN) }, 'WhatsApp\'ta gönder')),
          h('p', { sinif: 'ipucu' }, 'Yalnız programın bağlantısı gider. Öğrencilerin, sınavların ve okulunun adı gönderilmez.'))),
    });
  }
  // Ayarlar ekranındaki bölüm
  const bolum = () => (adres ? h('div', { sinif: 'blok' }, h('h2', null, 'Paneli paylaş'),
    h('p', { sinif: 'ipucu' }, 'Başka bir öğretmene ya da okula indirme bağlantısını gönder.'),
    h('button', { type: 'button', sinif: 'dugme', 'data-test': 'paylas-ac', onclick: ac }, 'Bağlantıyı gönder')) : null);
  globalThis.Paylas = { adres, ac, bolum };
})();
