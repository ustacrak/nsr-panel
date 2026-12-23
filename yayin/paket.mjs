// dist/NSR-Panel → dist/guncelleme/ ("yayin" dalına konur; açık paneller buradan güncellenir)
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
const dist = new URL('../dist/', import.meta.url).pathname, hedef = dist + 'guncelleme/';
const s = JSON.parse(readFileSync(new URL('../surum.json', import.meta.url), 'utf8'));
rmSync(hedef, { recursive: true, force: true }); mkdirSync(hedef + 'Sistem', { recursive: true });
const dosyalar = ['NSR Panel.html', 'Sistem/KULLANIM.md', 'Sistem/surum.json'].map((yol) => {
  copyFileSync(dist + 'NSR-Panel/' + yol, hedef + yol);
  return { yol, sha256: createHash('sha256').update(readFileSync(hedef + yol)).digest('hex') };
});
writeFileSync(hedef + 'surum.json', JSON.stringify({ surum: s.surum, not: s.not || '', dosyalar }, null, 1) + '\n');
console.log('Yazıldı: dist/guncelleme/ ' + s.surum);
