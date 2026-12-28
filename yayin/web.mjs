// Paylaşma sayfası ve indirmeden açılan panel → dist/guncelleme/ ("yayin" dalı GitHub Pages'te durur). paket.mjs'ten sonra çalışır.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const kok = new URL('..', import.meta.url).pathname, hedef = kok + 'dist/guncelleme/', web = kok + 'yayin/web/';
const s = JSON.parse(readFileSync(kok + 'surum.json', 'utf8')), [kim, ne] = s.depo.split('/');
const koy = { ADRES: `https://${kim}.github.io/${ne}/`, INDIR: `https://github.com/${s.depo}/releases/latest/download/`, SURUM: s.surum, DEPO: s.depo };
mkdirSync(hedef + 'ac', { recursive: true });
writeFileSync(hedef + '.nojekyll', '');
writeFileSync(hedef + 'index.html', readFileSync(web + 'sayfa.html', 'utf8').replace(/\{\{(\w+)\}\}/g, (_, a) => koy[a]));
for (const a of ['ikon.svg', 'ikon-192.png', 'ikon-512.png', 'ekran.png']) copyFileSync(web + a, hedef + a);
for (const a of ['sw.js', 'uygulama.webmanifest']) copyFileSync(web + a, hedef + 'ac/' + a);
const html = readFileSync(kok + 'dist/NSR-Panel/NSR Panel.html', 'utf8'), kayit = '<script src="Sistem/Kayit/sinav-kayit.txt"></script>\n';
if (!html.includes(kayit)) throw new Error('Kayıt betiği satırı bulunamadı');
writeFileSync(hedef + 'ac/index.html', html.replace(kayit, '').replace('<head>', '<head>\n<meta name="nsr-web" content="1">\n<link rel="manifest" href="uygulama.webmanifest">\n<link rel="icon" href="../ikon-192.png">\n<link rel="apple-touch-icon" href="../ikon-192.png">')
  .replace(/<\/body>\s*<\/html>\s*$/, () => '<script>if (navigator.serviceWorker) navigator.serviceWorker.register(\'sw.js\').catch((e) => console.warn(e));</script>\n</body>\n</html>\n'));
console.log('Yazıldı: dist/guncelleme/ sayfa + ac/');
