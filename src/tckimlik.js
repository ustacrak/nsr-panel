/* Formdaki 11 haneli sütun: kimi T.C. numarasını, kimi telefonunu kodlar. Hangisi olduğu ayrılır, öğrencininki bir kez okununca saklanır:
   sonraki sınavda kodlamasa da Okulizyon dosyasına yazılır ve kâğıdın kimin olduğunu bulmaya yardım eder. DOM yok; globalThis.TcKimlik.
   veri.kimlikler = {öğrenci no: {tc, tel}} */
(function () {
  'use strict';
  function tcMi(s) { // resmî doğrulama: son iki hane ilk dokuzdan hesaplanır, rastgele ya da yanlış kodlanmış sayı tutmaz
    if (!/^[1-9]\d{10}$/.test(s)) return false;
    const d = [...s].map(Number), tek = d[0] + d[2] + d[4] + d[6] + d[8], cift = d[1] + d[3] + d[5] + d[7];
    return (((tek * 7 - cift) % 10) + 10) % 10 === d[9] && d.slice(0, 10).reduce((a, b) => a + b, 0) % 10 === d[10];
  }
  // → {tc} | {tel} (05…, 11 hane) | {bozuk} | {} boş
  function ayir(ham) {
    const s = String(ham == null ? '' : ham).trim(); if (!s) return {};
    if (tcMi(s)) return { tc: s };
    return /^0?5\d{9}$/.test(s) ? { tel: s.padStart(11, '0') } : { bozuk: s };
  }
  // Öğrencinin numarası belliyken okunan sayıyı saklar. zorla: hoca elle yazdı. → 'yeni' | 'ayni' | 'farkli' (saklananla çelişiyor, dokunulmadı) | ''
  function ogren(veri, no, ham, zorla) {
    const q = ayir(ham), a = q.tc ? 'tc' : q.tel ? 'tel' : ''; if (!a || !no) return '';
    const k = (veri.kimlikler = veri.kimlikler || {}), e = k[no] || {};
    if (e[a] === q[a]) return 'ayni';
    if (e[a] && a === 'tc' && !zorla) return 'farkli';
    if (a === 'tc' && !zorla && Object.keys(k).some((n) => n !== no && k[n].tc === q.tc)) return 'farkli'; // başka öğrencinin T.C.'si
    k[no] = Object.assign({}, e, { [a]: q[a] }); return 'yeni';
  }
  // Sayının sahibi → öğrenci no ya da ''. Telefon velininse kardeşler paylaşır: birden çok kişideyse sayılmaz
  function sahibi(veri, ham) {
    const q = ayir(ham), a = q.tc ? 'tc' : q.tel ? 'tel' : ''; if (!a) return '';
    const l = Object.keys((veri && veri.kimlikler) || {}).filter((n) => veri.kimlikler[n][a] === q[a]); return l.length === 1 ? l[0] : '';
  }
  // Okulizyon'a yazılacak T.C.: kâğıttaki geçerliyse o, değilse saklanan; telefon ya da bozuk sayı T.C. diye yazılmaz
  const tcsi = (veri, no, ham) => ayir(ham).tc || (((veri && veri.kimlikler) || {})[no] || {}).tc || '';
  const yazi = (ham) => { const q = ayir(ham); return q.tc ? 'T.C. ' + q.tc : q.tel ? 'Telefon ' + q.tel : q.bozuk ? 'T.C. eksik ya da hatalı: ' + q.bozuk : ''; };
  // Eski sınavlarda okunmuş olanlar da sayılır (açılışta bir kez)
  function topla(veri) { for (const o of veri.oturumlar) for (const no of Object.keys(o.optik || {})) { const b = o.optik[no].b; if (b && b.tc) ogren(veri, no, b.tc); } }
  globalThis.TcKimlik = { topla, tcMi, ayir, ogren, sahibi, tcsi, yazi };
})();
