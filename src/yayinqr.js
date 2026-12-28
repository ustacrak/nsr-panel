/* Yayınevi formunun üstündeki karekod: hangi form olduğunu söyleyen ipucu. Karar yine desende (Oturt/Kilit); karekod yalnız adayları daraltır. globalThis.YayinQr.
   Yayınevi karekodu her kâğıtta farklı olabilir (seri no, öğrenciye özel bağlantı): kayda metnin kendisi değil kalıbı yazılır, değişken parçalar '*' olur.
   sablon.qr = {kalip: 'yayin.example/o/tyt?no=*', yer: [x0, y0, x1, y1] (formun resminde karekodun kutusu) ya da null}
   Panelin kendi karekodu (Kagit.kodCoz) buraya girmez. Tek boyutlu barkod okunmaz (jsQR yalnız QR). */
(function () {
  'use strict';
  const K = globalThis.Kagit, JOKER = '[^\\s&#?/]+', EN_AZ_SABIT = 8, KOK_EN_AZ = 10;
  // Kısa form kodu: gerçek yayınevi formunda (Testofis OPTİK-129) karekodun içinde yalnız "129" yazıyor. Olduğu gibi, tam eşitlikle kullanılır; uzun rakam öğrenci numarası olabilir, alınmaz
  const KISA = /^(?:\d{2,4}|(?=.*\d)(?=.*[A-Za-z])[A-Za-z0-9._-]{2,7}|[A-Za-z]{3,7})$/;
  const kacis = (s) => s.replace(/[.+?^${}()|[\]\\\/]/g, '\\$&');
  // Değişken sayılan parça: 4+ haneli rakam grubu (seri, öğrenci no, yıl), rakam+harf karışık 6+ karakter, 16+ karakterlik uzun düzen
  const degisken = (t) => t.length >= 16 || (t.length >= 6 && /\d/.test(t) && /[A-Za-z]/.test(t));
  // Metnin kalıbı. Bağlantıda sorgu ve # kısmının DEĞERLERİ hep maskelenir (ad, no gibi öğrenciye özel şeyler orada olur); boşluklu metin (serbest yazı) kalıplanmaz → null
  function kalip(metin) {
    let m = String(metin == null ? '' : metin).trim();
    if (KISA.test(m)) return m;
    if (m.length < 6 || m.length > 400 || /\s/.test(m) || (K && K.kodCoz(m))) return null;
    let kuyruk = '';
    const i = m.search(/[?#]/);
    if (i >= 0 && /^[a-z][a-z0-9+.-]*:\/\//i.test(m)) { kuyruk = m.slice(i).replace(/=[^&#]*/g, '=*').replace(/#.*$/, '#*'); m = m.slice(0, i); }
    m = m.replace(/\*/g, '?').replace(/\d{4,}/g, '*').replace(/[A-Za-z0-9]+/g, (t) => (degisken(t) ? '*' : t)).replace(/\*{2,}/g, '*');
    return m + kuyruk;
  }
  const sabit = (k) => k.replace(/\*/g, '').length;
  // Kayda girecek biçim: {kalip, yer} ya da kalıp ayırt edici olamayacak kadar boşsa null
  function kayit(q) {
    const k = q && q.metin != null && kalip(q.metin);
    return k && (KISA.test(k) || sabit(k) >= EN_AZ_SABIT) ? { kalip: k, yer: q.yer || null } : null;
  }
  // Okunan metin bu kalıba ne kadar uyuyor: sev 4 harfi harfine, 3 maskeli aynı, 2 joker yerine geçince aynı, 1 ortak kök (kalıbın sabit başı); 0 uymuyor
  function skor(k, metin) {
    const ham = String(metin || '').trim(), kal = kalip(ham), on = k.split('*')[0];
    let sev = 0;
    if (!k.includes('*') && ham === k) sev = 4;
    else if (kal === k) sev = 3;
    else if (k.includes('*') && new RegExp('^' + k.split('*').map(kacis).join(JOKER) + '$', 'i').test(ham)) sev = 2;
    else if (on.length >= KOK_EN_AZ && ham.toLowerCase().startsWith(on.toLowerCase())) sev = 1;
    return { sev, puan: sev ? sev * 1000 + Math.min(on.length, 999) : 0 };
  }
  // l: [{id, qr}] → en iyi düzeydeki formların kimlikleri (en özgül önce); hiçbiri uymazsa []. Aynı kalıp birden çok forma uyarsa hepsi gelir, ayırmayı desen yapar.
  function adaylar(l, metin) {
    const s = l.filter((x) => x.qr && x.qr.kalip).map((x) => Object.assign({ id: x.id }, skor(x.qr.kalip, metin))).filter((x) => x.sev);
    const en = Math.max(0, ...s.map((x) => x.sev));
    return s.filter((x) => x.sev === en).sort((a, b) => b.puan - a.puan).map((x) => x.id);
  }
  // Karedeki karekod → {metin, yer: [x0, y0, x1, y1] (verilen resmin pikseli), panel: true (panelin kendi kâğıdı)} ya da null.
  // Kalabalık bir karede (yuvarlaklar, çizgiler) jsQR bütün kareyi taramakta takılıyor, köşe pencerelerinde bulabiliyor: kare dört köşe penceresiyle taranır
  // (her biri karenin %62'si, birbirine biner; karekod kâğıtta köşeye yakındır ve kâğıt ters tutulmuş olabilir). Beklenen köşe (yerler: formlardaki karekod merkezi, 0..1) önce taranır, bulunca durulur.
  // o: {boy: pencerenin en uzun kenarı (daha büyükse küçültülür), en: en çok kaç pencere (varsayılan 4; beklenen köşeler verilmişse en yakınlar), tam: önce bütün resim de denensin (düz, temiz resim: tanıtma), yerler: [[x, y]]}
  const PENCERE = 0.62;
  function bul(r, o) {
    o = o || {};
    const boy = o.boy || 900, S = globalThis.Sablon, pw = Math.round(r.w * PENCERE), ph = Math.round(r.h * PENCERE);
    const tara = (x0, y0, w, h) => {
      let g = r.g;
      if (w !== r.w || h !== r.h) { g = new Uint8Array(w * h); for (let y = 0; y < h; y++) g.set(r.g.subarray((y0 + y) * r.w + x0, (y0 + y) * r.w + x0 + w), y * w); }
      const c = { g, w, h }, f = Math.max(w, h) / boy, k = f > 1 ? S.kucult(c, f) : c, ox = w / k.w, oy = h / k.h, rgba = new Uint8ClampedArray(k.w * k.h * 4);
      for (let i = 0; i < k.g.length; i++) { rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = k.g[i]; rgba[i * 4 + 3] = 255; }
      const q = globalThis.jsQR(rgba, k.w, k.h, { inversionAttempts: 'dontInvert' });
      if (!q || !q.data) return null;
      if (K && K.kodCoz(q.data)) return { panel: true };
      const l = q.location, P = [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner], X = P.map((p) => p.x * ox + x0), Y = P.map((p) => p.y * oy + y0);
      return { metin: q.data, yer: [Math.round(Math.min(...X)), Math.round(Math.min(...Y)), Math.round(Math.max(...X)), Math.round(Math.max(...Y))] };
    };
    if (o.tam) { const b = tara(0, 0, r.w, r.h); if (b) return b; }
    const koseler = [[0, 0], [1, 0], [0, 1], [1, 1]], bek = (o.yerler || []).flatMap(([x, y]) => [[x, y], [1 - x, 1 - y]]); // ters tutulmuş kâğıt: 180° döner
    const uzak = (c) => Math.min(Infinity, ...bek.map(([x, y]) => Math.hypot(x - c[0], y - c[1])));
    for (const c of koseler.slice().sort((a, b) => uzak(a) - uzak(b)).slice(0, bek.length ? o.en || 4 : 4)) { const b = tara(c[0] * (r.w - pw), c[1] * (r.h - ph), pw, ph); if (b) return b; }
    return null;
  }
  globalThis.YayinQr = { kalip, kayit, skor, adaylar, bul };
})();
