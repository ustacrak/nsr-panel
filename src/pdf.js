/* PDF katmanı: JPEG sayfalardan PDF yazar (DOM gerekmez); gelen PDF'in sayfalarını pdf.js ile çizer. globalThis.Pdf. */
(function () {
  'use strict';
  const metin = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 255);
  // sayfalar: [{jpeg: Uint8Array, w, h, gri}] → A4 dikey PDF
  function yaz(sayfalar) {
    const parca = [], yer = [];
    let n = 0;
    const ek = (b) => { const u = typeof b === 'string' ? metin(b) : b; parca.push(u); n += u.length; };
    const nesne = (i, govde, akis) => { yer[i] = n; ek(i + ' 0 obj\n' + govde); if (akis) { ek('\nstream\n'); ek(akis); ek('\nendstream'); } ek('\nendobj\n'); };
    ek('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    nesne(1, '<</Type/Catalog/Pages 2 0 R>>');
    nesne(2, '<</Type/Pages/Count ' + sayfalar.length + '/Kids[' + sayfalar.map((_, i) => (3 + i * 3) + ' 0 R').join(' ') + ']>>');
    sayfalar.forEach((s, i) => {
      const a = 3 + i * 3, o = Math.min(595.28 / s.w, 841.89 / s.h), w = s.w * o, h = s.h * o;
      const cizim = metin('q ' + w.toFixed(2) + ' 0 0 ' + h.toFixed(2) + ' ' + ((595.28 - w) / 2).toFixed(2) + ' ' + ((841.89 - h) / 2).toFixed(2) + ' cm /R Do Q');
      nesne(a, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</R ' + (a + 2) + ' 0 R>>>>/Contents ' + (a + 1) + ' 0 R>>');
      nesne(a + 1, '<</Length ' + cizim.length + '>>', cizim);
      nesne(a + 2, '<</Type/XObject/Subtype/Image/Width ' + s.w + '/Height ' + s.h + '/ColorSpace/' + (s.gri ? 'DeviceGray' : 'DeviceRGB') + '/BitsPerComponent 8/Filter/DCTDecode/Length ' + s.jpeg.length + '>>', s.jpeg);
    });
    const bas = n, adet = 3 + sayfalar.length * 3;
    ek('xref\n0 ' + adet + '\n0000000000 65535 f \n' + yer.slice(1).map((y) => String(y).padStart(10, '0') + ' 00000 n \n').join(''));
    ek('trailer\n<</Size ' + adet + '/Root 1 0 R>>\nstartxref\n' + bas + '\n%%EOF\n');
    const c = new Uint8Array(n);
    let k = 0;
    for (const p of parca) { c.set(p, k); k += p.length; }
    return c;
  }
  function bul(b, ara, i) {
    const s = metin(ara), son = b.length - s.length;
    for (; i <= son; i++) { let j = 0; while (j < s.length && b[i + j] === s[j]) j++; if (j === s.length) return i; }
    return -1;
  }
  // → JPEG'ler (Uint8Array), dosyadaki sırayla. Küçük resimler (logo) atlanır.
  function resimler(b) {
    const c = [];
    for (let i = bul(b, 'stream', 0); i >= 0; i = bul(b, 'stream', i + 6)) {
      if (b[i - 1] === 100 && b[i - 2] === 110 && b[i - 3] === 101) continue; // "endstream"
      let a = i + 6;
      if (b[a] === 13) a++;
      if (b[a] === 10) a++;
      if (b[a] !== 0xFF || b[a + 1] !== 0xD8) continue;
      const son = bul(b, 'endstream', a);
      if (son < 0) break;
      if (son - a > 15000) c.push(b.slice(a, son));
      i = son;
    }
    return c;
  }
  // Her tarayıcının PDF'i açılsın (JPEG, faks sıkıştırması, JBIG2, parça parça resim) → {adet, sayfa(i) → tuval, kapat}
  async function ac(b, enUzun) {
    const u = URL.createObjectURL(new Blob([document.getElementById('kod-pdf').textContent], { type: 'text/javascript' })), w = new Worker(u);
    const birak = () => { w.terminate(); URL.revokeObjectURL(u); };
    try {
      globalThis.pdfjsLib.GlobalWorkerOptions.workerPort = w;
      const d = await globalThis.pdfjsLib.getDocument({ data: b, isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise;
      return {
        adet: d.numPages, kapat: () => { d.destroy().catch(() => {}); birak(); },
        async sayfa(i) {
          const s = await d.getPage(i + 1), v0 = s.getViewport({ scale: 1 }), v = s.getViewport({ scale: enUzun / Math.max(v0.width, v0.height) }), c = document.createElement('canvas');
          c.width = Math.round(v.width); c.height = Math.round(v.height); const x = c.getContext('2d', { willReadFrequently: true, alpha: false });
          await s.render({ canvasContext: x, viewport: v, background: '#fff' }).promise; s.cleanup(); return c;
        },
      };
    } catch (e) { birak(); throw e; }
  }
  globalThis.Pdf = { yaz, resimler, ac };
})();
