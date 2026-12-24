// sablon.py yardımcısı: [{ref: ham, w, h, alanlar: [{tur, ad, k: [x, y, w, h] oran, ...}], fotolar: [{ham, w, h}]}] → bulunan ızgaralar + okunanlar
import { readFileSync } from 'node:fs';
import '../src/sablon.js';
import '../src/bolge.js';
globalThis.AYIKLA = process.env.AYIKLA;
const S = globalThis.Sablon, gri = (f) => ({ g: new Uint8Array(readFileSync(f.ham)), w: f.w, h: f.h });
console.log(JSON.stringify(JSON.parse(readFileSync(process.argv[2], 'utf8')).map((f) => {
  let ref = S.hazirla(gri(f.ref)), oto = null;
  if (f.oto) { // bölümleri panel bulur; tür/ad önerisi de onundur
    const B = globalThis.Bolge, x = B.incele(ref); ref = x.im;
    oto = x.bolumler.map(B.alan).filter((a) => a.tur).map((a) => ({ ...a, ilk: a.tur === 'no' ? B.ilkRakam(x.im, a) : 0 }));
    const sira = f.alanlar.map((a) => a.tur + (a.tur === 'cevap' ? f.alanlar.filter((q) => q.tur === 'cevap').indexOf(a) : ''));
    const ders = oto.filter((a) => a.tur === 'cevap').sort((p, q) => p.x0 - q.x0); oto = sira.map((s) => (s.startsWith('cevap') ? ders[+s.slice(5)] : oto.find((a) => a.tur === s)) || null);
  }
  const alanlar = oto || f.alanlar.map((a) => { const k = [a.k[0] * ref.w, a.k[1] * ref.h, a.k[2] * ref.w, a.k[3] * ref.h]; let z = S.izgaraBul(ref, ...k); const ilk = z && [z.satir, z.sutun]; if (a.bek && String(ilk) !== String(a.bek)) z = { ...S.izgaraBul(ref, ...k, { satir: a.bek[0], sutun: a.bek[1] }), elle: ilk || 'yok' }; return z && { ...a, ...z }; });
  // Kullanıcının daireleri elle oturtması: temiz taramadaki doğru yer, bu fotoğrafa taşınır
  if (f.dogru && alanlar.some((a) => a.elle)) {
    const T = S.yukle({ alanlar: f.dogru.alanlar }, S.hazirla(gri(f.dogru.ref))), k = S.hizala(T, { g: ref.g, w: ref.w, h: ref.h });
    alanlar.forEach((a, i) => { if (!a.elle) return; const q = (x, y) => { const d = k.kay(x, y), X = x + d[0], Y = y + d[1], m = k.m, z = m[6] * X + m[7] * Y + 1; return [(m[0] * X + m[1] * Y + m[2]) / z, (m[3] * X + m[4] * Y + m[5]) / z]; }; const g = f.dogru.alanlar[i];
      [a.x0, a.y0] = q(g.x0, g.y0); [a.x1, a.y1] = q(g.x1, g.y1); a.rw = g.rw; a.rh = g.rh; });
  }
  if (alanlar.some((a) => !a)) return { hata: 'ızgara yok', alanlar, w: ref.w, h: ref.h };
  const F = S.yukle({ alanlar }, ref), kendi = f.kendi ? S.oku(F, S.kendisi(ref)) : null;
  return { kendi, w: ref.w, h: ref.h, alanlar, merkez: alanlar.map((a) => Array.from({ length: a.satir }, (_, i) => Array.from({ length: a.sutun }, (_, j) => S.merkez(a, i, j)))),
    fotolar: (f.fotolar || []).map((x) => { const t = performance.now(); try { const g = gri(x), kb = S.kabaca(F, g); if (process.env.AYIKLA) console.error(kb.puan.toFixed(2), (kb.tam || 0).toFixed(2), Math.round(performance.now() - t) + 'ms'); const k = S.hizala(F, g, kb), r = S.oku(F, k); return { ...r, guven: Math.min(...k.sira.filter(Boolean).map((z) => z.guven)), benzerlik: k.benzerlik, ms: performance.now() - t }; } catch (e) { return { hata: e.kod || String(e.stack), ms: performance.now() - t }; } }) };
})));
