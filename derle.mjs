// src/ altındakileri tek HTML dosyasına gömer: node derle.mjs → dist/Sinav-Yerlesim/ (teslim klasörü)
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const kok = dirname(fileURLToPath(import.meta.url));
const yolu = (...a) => join(kok, ...a);
const oku = (a) => {
  const yol = yolu('src', a);
  if (!existsSync(yol)) { console.error('Eksik dosya: src/' + a); process.exit(1); }
  return readFileSync(yol, 'utf8');
};

// Üçüncü taraf kitaplık: içeriği sabitlenmiş SHA-256 ile uyuşmazsa derleme durur.
const KITAPLIK_SHA256 = {
  'xlsx.core.min.js': '197255b0c278588117e45c14c1b25398562864cd9ffa9752c4b4d29f6d9bfd27', // SheetJS 0.20.3, Apache-2.0
  'jsqr.min.js': 'e9f047973cd6acf935348335a3f987d773efe71491684c5e6b5ab74ae9faed3a', // jsQR 1.4.0, Apache-2.0
  'qrcode.min.js': '9090786602dea08f942d421b02de659f8bf9884f1112ba67f7b11a0bf23b4263', // qrcode-generator 1.4.4, MIT
  // pdf.js 4.10.38 legacy, Apache-2.0; esbuild ile tek parça: --bundle --minify --format=iife --target=chrome90 (ilki getDocument ve GlobalWorkerOptions'ı pdfjsLib adıyla verir)
  'pdf.min.js': 'e20188c28819cdfadf87e77eeb7438af8f9a4a6c2b4851db67da3a99eee9f77c',
  'pdf.worker.min.js': '7b6e93d243f6d6058ae65092229f507cd86d2a3c308fdeaf8a693a1e708a7e44',
};
const kitaplikDizin = yolu('src', 'kitaplik');
const kitaplikDosyalari = existsSync(kitaplikDizin) ? readdirSync(kitaplikDizin).filter((a) => a.endsWith('.js')).sort() : [];
if (!kitaplikDosyalari.length) { console.error('src/kitaplik/ altında .js yok.'); process.exit(1); }
let kitaplik = '', qrKod = '', pdfKod = '';
for (const ad of kitaplikDosyalari) {
  const bayt = readFileSync(join(kitaplikDizin, ad));
  const ozet = createHash('sha256').update(bayt).digest('hex');
  if (KITAPLIK_SHA256[ad] !== ozet) {
    console.error('Kitaplık özeti uyuşmuyor: src/kitaplik/' + ad + '\n  bulunan : ' + ozet + '\n  beklenen: ' + (KITAPLIK_SHA256[ad] || '(tanımlı değil)'));
    process.exit(1);
  }
  if (ad === 'jsqr.min.js') { qrKod = bayt.toString('utf8'); continue; } // işçi de kullanır: ayrı etikette
  if (ad === 'pdf.worker.min.js') { pdfKod = bayt.toString('utf8'); continue; } // yalnız PDF açılınca, kendi işçisinde çalışır
  kitaplik += bayt.toString('utf8') + '\n';
}

const kacis = (kod, etiket) => kod.replace(new RegExp('</' + etiket, 'gi'), '<\\/' + etiket);
const surum = JSON.parse(readFileSync(yolu('surum.json'), 'utf8'));
let html = oku('index.html').replace('{{SURUM}}', surum.surum).replace('{{DEPO_ADI}}', surum.depo || '').replace('{{KATKI}}', surum.katki || '').replace('{{GERI}}', () => (surum.geri || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;'));
const kendi = {
  STIL: kacis(oku('stil.css'), 'style'),
  XLSX: kacis(oku('xlsx.js'), 'script'),
  OKU: kacis(oku('oku.js'), 'script'),
  MOTOR: kacis(oku('motor.js'), 'script'),
  ISCI: kacis(oku('isci.js'), 'script'),
  DUZELT: kacis(oku('duzelt.js'), 'script'),
  KAGIT: kacis(oku('kagit.js'), 'script'),
  YAYINQR: kacis(oku('yayinqr.js'), 'script'),
  PDF: kacis(oku('pdf.js'), 'script'),
  OKUYUCU: kacis(oku('okuyucu.js'), 'script'),
  KATILIM: kacis(oku('katilim.js'), 'script'),
  GUNCELLE: kacis(oku('guncelle.js'), 'script'),
  SABLON: kacis(oku('sablon.js'), 'script'),
  BOLGE: kacis(oku('bolge.js'), 'script'),
  OTURT: kacis(oku('oturt.js'), 'script'),
  KILIT: kacis(oku('kilit.js'), 'script'),
  HAZIR: kacis(oku('hazir.js'), 'script'),
  AKIS: kacis(oku('akis.js'), 'script'),
  TANIT: kacis(oku('tanit.js'), 'script'),
  TARA: kacis(oku('tara.js'), 'script'),
  TCKIMLIK: kacis(oku('tckimlik.js'), 'script'),
  SAHIP: kacis(oku('sahip.js'), 'script'),
  RESIM: kacis(oku('resim.js'), 'script'),
  PAYLAS: kacis(oku('paylas.js'), 'script'),
  KATKI: kacis(oku('katki.js'), 'script'),
  BILDIRIM: kacis(oku('bildirim.js'), 'script'),
  FORMLAR: kacis(oku('formlar.js'), 'script'),
  ESIT: kacis(oku('esit.js'), 'script'),
  AG: kacis(oku('ag.js'), 'script'),
  DEPO: kacis(oku('depo.js'), 'script'),
  ARAYUZ: kacis(oku('arayuz.js'), 'script'),
};
for (const [ad, icerik] of Object.entries(kendi)) {
  const yerTutucu = '/*{{' + ad + '}}*/';
  if (!html.includes(yerTutucu)) { console.error('index.html içinde yer tutucu yok: ' + yerTutucu); process.exit(1); }
  html = html.replace(yerTutucu, () => icerik); // işlevli replace: $ özel anlam taşımaz
}

// Dışarı giden adres denetimi (kendi kodumuz, kitaplık hariç): yalnız XML ad alanı dizgileri ve yandaki Sistem/Kayit/sinav-kayit.txt.
// raw.githubusercontent.com ve github.com: yalnız güncelleme. wa.me ve Google Form (surum.json "geri"): yalnız düğmesine basılınca açılır.
const izinli = /^https?:\/\/(raw\.githubusercontent\.com|github\.com|wa\.me|docs\.google\.com|forms\.gle|schemas\.openxmlformats\.org|www\.w3\.org|purl\.org)[:\/]?/;
const adresler = [...new Set(html.match(/https?:\/\/[^\s"'`)<>\\]+/g) || [])];
const kotu = adresler.filter((a) => !izinli.test(a) && a !== surum.katki); // katki: yalnız hoca "Gönder"e basınca
if (kotu.length) { console.error('Dışarı adres bulundu:\n' + kotu.join('\n')); process.exit(1); }
const disBetikler = (html.match(/<script[^>]*\ssrc\s*=\s*["']?[^"'\s>]*/gi) || []).map((x) => x.replace(/^.*src\s*=\s*["']?/i, ''));
if (disBetikler.some((x) => x !== 'Sistem/Kayit/sinav-kayit.txt') || /<link[^>]*href=|@import|url\(\s*['"]?https?:/i.test(html)) {
  console.error('Dış kaynak çağrısı bulundu (yalnız Sistem/Kayit/sinav-kayit.txt izinli): ' + disBetikler.join(', ')); process.exit(1);
}
const kitaplikYer = '/*{{KITAPLIK}}*/';
if (!html.includes(kitaplikYer)) { console.error('index.html içinde yer tutucu yok: ' + kitaplikYer); process.exit(1); }
html = html.replace(kitaplikYer, () => kacis(kitaplik, 'script')).replace('/*{{QRKOD}}*/', () => kacis(qrKod, 'script')).replace('/*{{PDFKOD}}*/', () => kacis(pdfKod, 'script'));

// Teslim klasörü. Var olan ogrenci-listesi.xlsx ve sinav-kayit.txt'in üzerine YAZILMAZ.
const cikis = yolu('dist', 'NSR-Panel');
for (const kl of ['Dosyalar/Gelen', 'Dosyalar/Giden', 'Sistem/Kayit']) mkdirSync(join(cikis, kl), { recursive: true });
copyFileSync(yolu('surum.json'), join(cikis, 'Sistem', 'surum.json'));
rmSync(yolu('dist', 'sinav-yerlesim.html'), { force: true }); // eski tek dosyalı çıktı
writeFileSync(join(cikis, 'NSR Panel.html'), html);

const yeniOlusturulan = [];
if (!existsSync(join(cikis, 'Sistem', 'Kayit', 'sinav-kayit.txt'))) {
  writeFileSync(join(cikis, 'Sistem', 'Kayit', 'sinav-kayit.txt'), 'globalThis.SINAV_KAYIT = {"kimlik":"bos","zaman":"","bicim":1,"veri":null};\n');
  yeniOlusturulan.push('sinav-kayit.txt');
}
if (!existsSync(join(cikis, 'Dosyalar', 'Gelen', 'ogrenci-listesi.xlsx'))) {
  await import('./src/xlsx.js');
  const bayt = globalThis.Xlsx.olustur([{ ad: 'Liste', genislikler: [14, 36, 10], satirlar: [['Okul No', 'Ad Soyad', 'Şube']], baslikSatiri: 0 }]);
  writeFileSync(join(cikis, 'Dosyalar', 'Gelen', 'ogrenci-listesi.xlsx'), bayt);
  yeniOlusturulan.push('ogrenci-listesi.xlsx');
}
if (existsSync(yolu('KULLANIM.md'))) copyFileSync(yolu('KULLANIM.md'), join(cikis, 'Sistem', 'KULLANIM.md'));

console.log('Yazıldı: dist/NSR-Panel/NSR Panel.html ' + surum.surum + ' (' + Math.round(html.length / 1024) + ' KB)' +
  (yeniOlusturulan.length ? ' · yeni: ' + yeniOlusturulan.join(', ') : '') + ' · kitaplık: ' + kitaplikDosyalari.join(', '));
