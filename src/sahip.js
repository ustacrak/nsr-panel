/* "Bu kâğıt kimin?": kâğıdın resmi ve en olası öğrenciler; dokununca yazılır, sıradaki kâğıda geçilir. globalThis.Sahip */
(function () {
  'use strict';
  const N = () => globalThis.NSR, h = (...a) => N().h(...a);
  const sade = (x) => (x || '').toLocaleUpperCase('tr').replace(/[^\p{L}\d ]/gu, ' ').replace(/\s+/g, ' ').trim();
  const adres = (s) => (s.jpeg ? URL.createObjectURL(new Blob([s.jpeg], { type: 'image/jpeg' })) : '');
  // Okunabilen harf ve hanelere göre benzerlik (büyük = daha olası)
  function puan(o, kr, okunan) {
    const no = kr ? kr.noIz || kr.no || '' : okunan || '', ad = sade(kr && kr.ad), b = sade(o.ad), iki = (x) => new Set(Array.from({ length: Math.max(0, x.length - 1) }, (_, i) => x.slice(i, i + 2)));
    let p = 0; if (no.length === o.no.length) for (let i = 0; i < no.length; i++) p += no[i] === o.no[i] ? 1.2 : /[ ?]/.test(no[i]) ? 0 : -0.6;
    if (ad.length > 1) { const x = iki(ad), y = iki(b); let t = 0; x.forEach((k) => { if (y.has(k)) t++; }); p += 8 * t / Math.max(4, x.size, y.size); }
    if (kr && kr.sinif && (o.sube || '').startsWith(kr.sinif)) p += 0.5 + (kr.sube && o.sube.endsWith(kr.sube) ? 1 : 0);
    return p;
  }
  // Kâğıdın resmi: dokununca o yer büyür, bir daha dokununca eski hâli
  function resim(url) {
    if (!url) return h('p', { sinif: 'ikincil' }, 'Bu kâğıdın resmi yok.');
    const im = h('img', { src: url, alt: 'Taranan kâğıt', draggable: 'false' }), iz = h('span', { sinif: 'sahip-iz', hidden: true, 'aria-hidden': 'true' }), sar = h('div', { sinif: 'sahip-sar' }, im, iz), kok = h('div', { sinif: 'sahip-resim', tabindex: '0', role: 'button', 'aria-label': 'Kâğıdı büyüt ya da küçült', 'data-test': 'sahip-resim' }, sar);
    const cevir = (x, y) => { const b = kok.classList.toggle('buyuk'); if (b) { kok.scrollLeft = x * im.offsetWidth - kok.clientWidth / 2; kok.scrollTop = y * im.offsetHeight - kok.clientHeight / 2; } else kok.scrollTop = Math.max(0, y * im.offsetHeight - kok.clientHeight / 2); };
    im.addEventListener('click', (e) => { const k = im.getBoundingClientRect(); cevir((e.clientX - k.left) / k.width, (e.clientY - k.top) / k.height); });
    kok.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === kok || e.key === ' ') { e.preventDefault(); cevir(0.3, 0.12); } });
    // k: [x, y, w, h] oran. O satırı çerçeveler ve görünür yere kaydırır
    kok.isaret = (k) => {
      iz.hidden = false; iz.style.cssText = 'left:' + (k[0] * 100 - 0.5) + '%;top:' + (k[1] * 100 - 0.25) + '%;width:' + (k[2] * 100 + 1) + '%;height:' + (k[3] * 100 + 0.5) + '%';
      const y = (k[1] + k[3] / 2) * im.offsetHeight - kok.clientHeight / 2, x = (k[0] + k[2] / 2) * im.offsetWidth - kok.clientWidth / 2;
      try { kok.scrollTo({ top: Math.max(0, y), left: kok.classList.contains('buyuk') ? Math.max(0, x) : 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } catch (e) { kok.scrollTop = y; }
    };
    return kok;
  }
  // Listede kâğıdın üst bölümü (elle yazılan ad ve numara orada); dokununca soru açılır
  function kucuk(s, ac) {
    if (!s.jpeg) return null;
    s.kucukUrl = s.kucukUrl || adres(s);
    return h('button', { type: 'button', sinif: 'sahip-kucuk', 'data-test': 'sahip-kucuk', 'aria-label': 'Kâğıdı göster', onclick: ac }, h('img', { src: s.kucukUrl, alt: '', loading: 'lazy' }), h('span', null, 'Kâğıdı göster'));
  }
  // l: sahipsiz kâğıtlar, ver(s, öğrenci): yazar · dolu(s) → optiği okunmuş öğrenci numaraları
  async function ac(l, ver, dolu) {
    const og = N().veri().ogrenciler; let i = 0, url = '', yazilan = 0;
    const govde = h('div', { sinif: 'sahip' });
    const ciz = async () => {
      const s = l[i]; if (s.resim) await s.resim; if (l[i] !== s) return;
      if (url) URL.revokeObjectURL(url); url = adres(s);
      const kr = s.kagit && s.kagit.kr, var_ = dolu(s), sirali = og.map((o) => [puan(o, kr, s.okunan) - (var_.has(o.no) ? 3 : 0), o]).sort((p, q) => q[0] - p[0]), liste = h('div', { sinif: 'sahip-liste', 'data-test': 'sahip-liste' });
      const sec = (o) => { ver(s, o); yazilan++; if (++i < l.length) ciz(); else govde.closest('dialog').querySelector('[data-test=pencere-tamam]').click(); };
      const doldur = (ara) => {
        const p = sade(ara).split(' ').filter(Boolean), u = p.length ? og.filter((o) => { const m = sade(o.ad + ' ' + o.sube) + ' ' + o.no; return p.every((x) => m.includes(x)); }) : sirali.filter((x) => x[0] > 1.5).map((x) => x[1]);
        liste.replaceChildren(...(u.length ? u.slice(0, p.length ? 12 : 5).map((o) => h('button', { type: 'button', sinif: 'sahip-aday', 'data-no': o.no, onclick: () => sec(o) }, h('strong', null, o.ad), h('span', { sinif: 'ikincil' }, o.sube + ' · ' + o.no + (var_.has(o.no) ? ' · optiği zaten okundu, yerine geçer' : ''))))
          : [h('p', { sinif: 'ikincil' }, !og.length ? 'Öğrenci listesi boş. Önce Öğrenciler ekranından sınıf listesini ver.' : p.length ? 'Bu ada ya da numaraya uyan öğrenci yok.' : 'Benzer öğrenci bulamadım. Adını ya da numarasını yaz.')]));
      };
      const okunan = kr ? [kr.no && 'numara ' + (kr.noIz || kr.no), kr.ad && '"' + kr.ad + '"', kr.sinif && kr.sinif + (kr.sube ? '/' + kr.sube : '')].filter(Boolean).join(', ') : s.okunan ? 'numara ' + s.okunan : '';
      govde.replaceChildren(resim(url), h('div', { sinif: 'sahip-yan' },
        h('p', { 'data-test': 'sahip-bilgi' }, h('strong', null, l.length > 1 ? (i + 1) + ' / ' + l.length + (s.sf ? ' · ' + s.sf + '. sayfa' : '') : s.sf ? s.sf + '. sayfa' : 'Kâğıtta'), h('br'), okunan ? 'Okunan: ' + okunan : 'Numara ve isim işaretlenmemiş, elle yazılana bak.'),
        h('input', { type: 'search', placeholder: 'Ad ya da numara ara', 'aria-label': 'Ad ya da numara ara', 'data-test': 'sahip-ara', autocomplete: 'off', oninput: (e) => doldur(e.target.value) }), liste,
        l.length > 1 && i < l.length - 1 ? h('button', { type: 'button', sinif: 'bag', 'data-test': 'sahip-gec', onclick: () => { i++; ciz(); } }, 'Bilmiyorum, sıradaki') : ''));
      doldur('');
    };
    ciz();
    await N().pencere({ baslik: 'Bu kâğıt kimin?', govde, tamam: 'Kapat', iptal: null, test: 'sahip' });
    if (url) URL.revokeObjectURL(url);
    if (yazilan) N().ciz();
  }
  globalThis.Sahip = { ac, kucuk, puan, resim };
})();
