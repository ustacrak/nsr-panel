// sablon.py yardımcısı: [{ref: ham, w, h, alanlar: [{tur, ad, k: [x, y, w, h] oran, ...}], fotolar: [{ham, w, h}]}] → bulunan ızgaralar + okunanlar
import { readFileSync } from 'node:fs';
import '../src/sablon.js';
import '../src/bolge.js';
import '../src/oturt.js';
import '../src/kilit.js';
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
    const T = S.yukle({ alanlar: f.dogru.alanlar }, S.hazirla(gri(f.dogru.ref))), k = globalThis.Kilit.kilitle(T, { g: ref.g, w: ref.w, h: ref.h });
    alanlar.forEach((a, i) => { if (!a.elle) return; const g = f.dogru.alanlar[i], N = globalThis.Oturt.nokta(k.yer); [a.x0, a.y0] = N(...S.merkez(g, 0, 0)); [a.x1, a.y1] = N(...S.merkez(g, g.satir - 1, g.sutun - 1)); a.rw = g.rw; a.rh = g.rh; });
  }
  if (alanlar.some((a) => !a)) return { hata: 'ızgara yok', alanlar, w: ref.w, h: ref.h };
  const F = S.yukle({ alanlar }, ref), kendi = f.kendi ? globalThis.Kilit.karar(F, globalThis.Kilit.kendisi(F)) : null;
  return { kendi, w: ref.w, h: ref.h, alanlar, merkez: alanlar.map((a) => Array.from({ length: a.satir }, (_, i) => Array.from({ length: a.sutun }, (_, j) => S.merkez(a, i, j)))),
    fotolar: (f.fotolar || []).map((x) => { const t = performance.now(); try { const k = globalThis.Kilit.kilitle(F, gri(x)), ms = performance.now() - t; if (k.neden) return { hata: k.neden + ' ' + [k.puan, k.oran, k.pay, k.dis, k.oranB, k.uc].map((v) => (v && v.toFixed ? v.toFixed(2) : v)), ms }; const r = globalThis.Kilit.karar(F, k); return { ...r, ms }; } catch (e) { return { hata: e.kod || String(e.stack), ms: performance.now() - t }; } }) };
})));
