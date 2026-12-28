// dist/NSR-Panel → dist/guncelleme/ ("yayin" dalına konur; açık paneller buradan güncellenir)
// Onaylı formlar (formlar/<id>.json, onay: yayin/formlar.mjs) da buraya girer: guncelleme/formlar.json dizini + her form ayrı dosya, SHA-256 denetimli.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { gecerliForm } from './form-sema.mjs';
const dist = new URL('../dist/', import.meta.url).pathname, hedef = dist + 'guncelleme/', formKok = (process.env.NSR_FORMLAR_KLASOR || new URL('../formlar', import.meta.url).pathname).replace(/\/*$/, '/');
const s = JSON.parse(readFileSync(new URL('../surum.json', import.meta.url), 'utf8'));
rmSync(hedef, { recursive: true, force: true }); mkdirSync(hedef + 'Sistem', { recursive: true });
const ozet = (b) => createHash('sha256').update(b).digest('hex');
const dosyalar = ['NSR Panel.html', 'Sistem/KULLANIM.md', 'Sistem/surum.json'].map((yol) => {
  copyFileSync(dist + 'NSR-Panel/' + yol, hedef + yol);
  return { yol, sha256: ozet(readFileSync(hedef + yol)) };
});

// Onaylı formlar: şeması tutmayan yayına girmez (uyarı verilir)
const formlar = [];
if (existsSync(formKok)) {
  mkdirSync(hedef + 'formlar', { recursive: true });
  for (const ad of readdirSync(formKok).filter((a) => /^[a-z0-9-]+\.json$/.test(a)).sort()) {
    const id = ad.slice(0, -5), b = readFileSync(formKok + ad); let j = null;
    try { j = JSON.parse(b.toString('utf8')); } catch (_) { /* aşağıda atlanır */ }
    const hata = j ? gecerliForm(j, id) : 'JSON değil';
    if (hata) { console.warn('Form atlandı (' + ad + '): ' + hata); continue; }
    writeFileSync(hedef + 'formlar/' + ad, b);
    formlar.push({ id, ad: j.ad, surum: j.surum, yol: 'formlar/' + ad, sha256: ozet(b), boyut: b.length, onay: String(j.onay || '') });
  }
  formlar.sort((a, b) => a.onay.localeCompare(b.onay) || a.id.localeCompare(b.id)); // yeniler sonda
}
const dizin = JSON.stringify({ bicim: 1, formlar: formlar.map(({ onay, ...e }) => e) }, null, 1) + '\n';
writeFileSync(hedef + 'formlar.json', dizin);
// surum.json formlar dizininin özetini taşır: panel yalnız burada varsa formlar.json'a bakar (yoksa 404 gürültüsü olmaz) ve dizinin bozulmadığını doğrular. Eski paneller bu alanı yok sayar.
writeFileSync(hedef + 'surum.json', JSON.stringify({ surum: s.surum, not: s.not || '', dosyalar, formlar: { yol: 'formlar.json', sha256: ozet(Buffer.from(dizin)), adet: formlar.length } }, null, 1) + '\n');
console.log('Yazıldı: dist/guncelleme/ ' + s.surum + ' · ' + formlar.length + ' onaylı form');
