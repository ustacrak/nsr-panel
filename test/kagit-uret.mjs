// Kâğıt testleri için: yerleştirilmiş iki sınavlı uydurma okul → JSON (yedek biçiminde)
import { writeFileSync } from 'node:fs';
import { ornekOkul } from './ornek.mjs';
const M = globalThis.Motor;
export function kagitOkulu() {
  const v = ornekOkul();
  const sb = M.subeler(v.ogrenciler).map((s) => s.ad);
  const s = (id, ad, ek) => Object.assign({ id, turId: null, ad, sure: 165, subeler: sb, cikarilan: [], kural: 'karma', listeSira: 'no' }, ek);
  const o = (id, tarih, sinavlar) => ({ id, tarih, saat: '10:15', ders: null, salonIds: v.salonlar.map((x) => x.id), ayar: { siraBasi: 0, doldurma: 'esit', oncekindenKacin: true }, sinavlar, yerlesim: null });
  v.oturumlar.push(o('tytoturum', '2027-01-15', [s('stt', 'TYT', {})]));
  v.oturumlar.push(o('ortakoturum', '2027-01-20', [s('s9', '9. sınıf Türk Dili ve Edebiyatı', { subeler: sb.filter((x) => /^9/.test(x)) }), s('s10', '10. sınıf Matematik', { subeler: sb.filter((x) => /^1[012]/.test(x)) })]));
  for (const x of v.oturumlar) x.yerlesim = M.yerlestir(v, x, 11);
  return v;
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(kagitOkulu()));
