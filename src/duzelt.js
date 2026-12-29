/* Okunan optiği düzeltme: hoca kâğıdın o satırını görür, şıkka dokunup değiştirir. globalThis.Duzelt. */
(function () {
  'use strict';
  const N = () => globalThis.NSR, h = (...a) => N().h(...a);
  // o: oturum, no: öğrenci, sayfa: varsa taranmış sayfa {jpeg, kutu(bolum, i)} → [x, y, w, h] oran
  async function ac(o, no, sayfa) {
    const veri = N().veri(), k0 = o.optik[no], s = o.sinavlar.find((x) => x.id === k0.sinavId) || o.sinavlar[0], f = N().formAl(s), harf = 'ABCDEFGH'.slice(0, f.sik);
    const c = f.bolumler.map((b, i) => [...(k0.c[i] || '').padEnd(b.soru).slice(0, b.soru)]), ilk = c.map((x) => x.slice());
    const suph = new Set((k0.q || []).map(([b, i]) => b + ':' + i));
    const bilgi = Object.assign({}, k0.b), TUR = globalThis.Tanit.TUR; let kitapcik = k0.k || '', yeniNo = no, bolum = suph.size ? 'bak' : 0, sil = false;
    const url = sayfa && sayfa.jpeg ? URL.createObjectURL(new Blob([sayfa.jpeg], { type: 'image/jpeg' })) : '';
    const govde = h('div', { sinif: 'duzelt' + (url ? ' kagitli' : '') });
    // Kâğıdın bütünü: soruya gelince (odak ya da dokunma) o satır görünür yere kayar ve çerçevelenir
    const kagit = url ? globalThis.Sahip.resim(url) : null;
    const git = (b, i) => { const k = kagit && sayfa.kutu && sayfa.kutu(b, i); if (k) kagit.isaret(k); };
    const kagitYok = h('p', { sinif: 'ikincil d-kagit-yok', 'data-test': 'd-kagit-yok' }, 'Bu kâğıdın resmi bu cihazda yok: eski sürümle ya da başka cihazda okunmuş. Aynı PDF ya da fotoğrafı Tara ekranından bir kez daha yükle, kâğıt burada görünür. Elle düzelttiklerin değişmez.');
    const sol = kagit ? h('details', { sinif: 'd-kagit', open: true, 'data-test': 'd-kagit' }, h('summary', null, 'Kâğıdın tamamı'), kagit) : null;
    const kesit = (b, i) => { // kâğıttaki o satırın resmi
      const k = url && sayfa.kutu && sayfa.kutu(b, i);
      if (!k) return null;
      const en = 190, w = en / k[2], y = w * sayfa.h / sayfa.w;
      return h('span', { sinif: 'kesit', role: 'img', 'aria-label': 'Kâğıttaki satır', stil: { width: en + 'px', height: Math.min(80, y * k[3]) + 'px', backgroundImage: 'url(' + url + ')', backgroundSize: w + 'px ' + y + 'px', backgroundPosition: -k[0] * w + 'px ' + -k[1] * y + 'px' } });
    };
    const satir = (b, i) => {
      const v = c[b][i], kok = h('div', { sinif: 'd-satir' + (suph.has(b + ':' + i) ? ' suph' : '') + (v !== ilk[b][i] ? ' degisti' : ''), 'data-test': 'd-' + b + '-' + i, 'data-b': b, 'data-i': i });
      const sec = (x) => { c[b][i] = c[b][i] === x ? ' ' : x; kok.replaceWith(satir(b, i)); };
      kok.append(h('b', null, (bolum === 'bak' ? f.bolumler[b].ad + ' ' : '') + (i + 1)), kesit(b, i) || '',
        h('span', { sinif: 'd-siklar', role: 'group', 'aria-label': (i + 1) + '. soru' }, [...harf].map((x) => h('button', { type: 'button', sinif: 'd-sik' + (v === x ? ' secili' : ''), 'aria-pressed': String(v === x), onclick: () => sec(x) }, x)),
          h('button', { type: 'button', sinif: 'd-sik genis' + (v === '*' ? ' secili' : ''), 'aria-pressed': String(v === '*'), title: 'İki şık işaretli', onclick: () => sec('*') }, 'çift')),
        v === ' ' ? h('span', { sinif: 'ikincil' }, 'boş') : '');
      return kok;
    };
    const ciz = () => {
      const og = veri.ogrenciler.find((x) => x.no === yeniNo);
      const sek = (k, ad) => h('button', { type: 'button', sinif: 'sec' + (bolum === k ? ' secili' : ''), 'aria-pressed': String(bolum === k), 'data-test': 'd-sekme-' + k, onclick: () => { bolum = k; ciz(); } }, ad);
      const liste = bolum === 'bak' ? [...suph].map((x) => x.split(':').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]) : c[bolum].map((_, i) => [bolum, i]);
      const sag = h('div', { sinif: 'd-sag' },
        h('div', { sinif: 'yan' }, N().alan('Öğrenci no', h('input', { type: 'text', inputmode: 'numeric', value: yeniNo, 'data-test': 'd-no', onchange: (e) => { yeniNo = e.target.value.trim(); ciz(); } })),
          N().alan('Kitapçık', h('select', { value: kitapcik, 'data-test': 'd-kitapcik', onchange: (e) => { kitapcik = e.target.value; } }, ['', 'A', 'B', 'C', 'D'].map((x) => h('option', { value: x }, x || 'Yok'))))),
        h('p', { sinif: og ? 'ikincil' : 'hata-yazi', 'data-test': 'd-kim' }, og ? og.ad + ' · ' + og.sube + (yeniNo !== no && o.optik[yeniNo] ? ' (bu öğrencinin okunmuş optiği var, yerine geçer)' : '') : 'Bu numara listede yok.'),
        Object.keys(bilgi).length ? h('div', { sinif: 'yan bilgi', 'data-test': 'd-bilgi' }, ['tc', 'sinif', 'sube', 'alan', 'oturum', 'grup'].filter((t) => t in bilgi).map((t) => N().alan(t === 'tc' ? 'T.C. / telefon' : TUR[t], h('input', { type: 'text', value: bilgi[t], placeholder: 'boş', sinif: t === 'tc' ? 'genis' : '', 'data-test': 'd-b-' + t, oninput: (e) => { bilgi[t] = e.target.value.trim(); } })))) : '',
        h('div', { sinif: 'secenekler' }, suph.size ? sek('bak', 'Bakılacaklar (' + suph.size + ')') : null, f.bolumler.map((b, i) => sek(i, b.ad))),
        h('div', { sinif: 'd-liste' }, liste.map(([b, i]) => satir(b, i))),
        h('button', { type: 'button', sinif: 'bag tehlike', 'data-test': 'd-sil', onclick: () => { sil = !sil; ciz(); } }, sil ? 'Silmekten vazgeç' : 'Bu optiği sil'),
        sil ? h('span', { sinif: 'hata-yazi' }, ' Tamam\'a basınca optik silinecek.') : '');
      const ac = (e) => { const r = e.target.closest && e.target.closest('.d-satir'); if (r) git(+r.dataset.b, +r.dataset.i); };
      sag.addEventListener('focusin', ac); sag.addEventListener('click', ac);
      govde.replaceChildren(...(sol ? [sol] : [!sayfa ? kagitYok : '']), sag);
    };
    ciz();
    const tamam = await N().pencere({ baslik: 'Optiği düzelt', govde, tamam: 'Tamam', test: 'duzelt', kontrol: () => sil || veri.ogrenciler.some((x) => x.no === yeniNo) });
    if (url) URL.revokeObjectURL(url);
    if (!tamam) return null;
    delete o.optik[no];
    if (sil) globalThis.Resim.sil(o.id, no); else if (yeniNo !== no) globalThis.Resim.tasi(o.id, no, yeniNo); // kâğıdın resmi öğrenciyle birlikte gider
    if (!sil) o.optik[yeniNo] = Object.assign({}, k0, { k: kitapcik, c: c.map((x) => x.join('')), s: 0, q: [], elle: true }, k0.b ? { b: bilgi } : null);
    if (!sil && k0.b && 'tc' in bilgi && bilgi.tc !== (k0.b.tc || '')) globalThis.TcKimlik.ogren(veri, yeniNo, bilgi.tc, true);
    N().degisti();
    return { sil, no: yeniNo };
  }
  globalThis.Duzelt = { ac };
})();
