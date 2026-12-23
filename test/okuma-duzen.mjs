// okuma.py yardımcısı. "duzen <okul.json>": kutu/şık yerleri (mm) · "oku <okul.json> <liste.json>": ham pikselleri okur, sonucu yazar
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
for (const f of ['kitaplik/jsqr.min.js', 'motor.js', 'kagit.js', 'okuyucu.js', 'katilim.js']) {
  let k = readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
  if (/jsqr/.test(f)) k = '(function(){var module,exports,define;' + k + '}).call(globalThis);' ;
  vm.runInThisContext(k, { filename: f });
}
const { Kagit: K, Motor: M, Okuyucu: O, Katilim: KT } = globalThis;
if (!globalThis.jsQR) { // UMD: self/this üzerinden
  globalThis.self = globalThis; vm.runInThisContext(readFileSync(new URL('../src/kitaplik/jsqr.min.js', import.meta.url), 'utf8'));
}
const [, , is, okul, liste] = process.argv;
const veri = JSON.parse(readFileSync(okul, 'utf8'));
if (is === 'duzen') {
  const c = { yoklama: {}, optik: {}, onay: K.ONAY };
  for (const o of veri.oturumlar) {
    for (const [sid, b] of Object.entries(o.baski || {})) for (const x of Object.values(b)) {
      const no = new Map(x.yerler.map((y) => [y[0] + ':' + y[1], y[2]]));
      c.yoklama[o.id + ':' + sid] = K.kroki(x.salon, M.koltuklar(x.salon, x.siraBasi)).yerler.map((y) => ({ no: no.get(y.hucre + ':' + y.koltuk) || null, ...y.kutu }));
    }
    for (const f of Object.values(o.formlar || {})) {
      const d = K.optik(f);
      c.optik[o.id] = { r: d.r, sorular: d.sorular.map((q) => ({ b: q.bolum, y: q.y, x: Array.from({ length: f.sik }, (_, i) => q.x + d.sikX(i)) })), kitapcik: [0, 1, 2, 3].map((i) => [K.KITAPCIK.x + i * K.KITAPCIK.ara, K.KITAPCIK.y]), no: K.NO_IZGARA };
    }
  }
  console.log(JSON.stringify(c));
} else {
  const c = [];
  for (const f of JSON.parse(readFileSync(liste, 'utf8'))) {
    const d = readFileSync(f.ham), t = performance.now();
    try {
      const k = O.bul({ data: d, width: f.w, height: f.h });
      const r = k.kod.tur === 'yoklama' ? KT.yoklamaIsle(veri, k) : KT.optikIsle(veri, k);
      const o = r.oturum;
      c.push({ ad: f.ad, tur: r.tur, ms: performance.now() - t, orta: !!(k.bulunan[2] && k.bulunan[3]), onay: r.onay, supheli: r.supheli, no: r.no, kisi: r.tur === 'yoklama' ? o.yoklama.kisi : null, optik: r.tur === 'optik' ? o.optik[r.no] : null });
      o.yoklama = undefined; o.optik = undefined;
    } catch (e) { c.push({ ad: f.ad, hata: e.kod || String(e.stack), ileti: e.message, ms: performance.now() - t }); }
  }
  console.log(JSON.stringify(c));
}
