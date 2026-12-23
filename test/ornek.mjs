// Uydurma öğrencilerle örnek okul üretir. Doğrudan çalıştırılırsa dist/Ornek-Okul/ klasörünü yazar:
//   ogrenci-listesi.xlsx (600 öğrenci), sinav-kayit.txt (20 salon hazır, öğrenci/oturum yok), varsa sinav-yerlesim.html
import '../src/motor.js';
import '../src/xlsx.js';
import { mkdirSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
const M = globalThis.Motor;

let t = 2026;
const rast = n => { t = (t * 1103515245 + 12345) % 2147483648; return Math.floor(t / 2147483648 * n); };
const adlar = 'Ahmet Ayşe Barış Beren Burak Ceren Çağla Çınar Defne Deniz Ece Efe Elif Emre Eylül Gökçe Hakan Irmak İpek Kaan Kerem Melis Mert Nehir Ömer Özge Poyraz Rüya Selin Şevval Toprak Umut Yağız Yiğit Zeynep'.split(' ');
const soyadlar = 'Yılmaz Kaya Demir Çelik Şahin Yıldız Öztürk Aydın Arslan Doğan Kılıç Aslan Çetin Kara Koç Kurt Özdemir Şimşek Polat Korkmaz Güneş Işık Ünal Tekin Bulut'.split(' ');

export function ornekOkul() {
  const veri = M.bosVeri();
  veri.okul = 'Örnek Anadolu Lisesi';
  const subeler = [9, 10, 11, 12].flatMap(d => ['A', 'B', 'C', 'D', 'E'].map(h => `${d}/${h}`));
  let no = 101;
  for (const sube of subeler) for (let i = 0; i < 30; i++)
    veri.ogrenciler.push({ no: String(no++), ad: `${adlar[rast(adlar.length)]} ${soyadlar[rast(soyadlar.length)]}`, sube, sabit: null });
  // Koridorlu derslik: 3 sütun ikili sıra, aralarında boşluk, 6 satır = 36 yer
  const salon = M.yeniSalon({ ad: '9/A', satir: 6, sutun: 5, kisi: 2, sube: '9/A' });
  salon.hucreler = salon.hucreler.map((k, i) => (i % 5) % 2 ? 0 : k);
  salon.kapi = 'sag-on';
  veri.salonlar = [salon, ...M.salonCogalt(salon, subeler.slice(1), subeler)];
  return veri;
}

if (process.argv[1]?.endsWith('ornek.mjs')) {
  const kok = new URL('../dist/', import.meta.url).pathname;
  const cikis = kok + 'Ornek-Okul/';
  for (const kl of ['Dosyalar/Gelen', 'Dosyalar/Giden', 'Sistem/Kayit']) mkdirSync(cikis + kl, { recursive: true });
  const okul = ornekOkul();
  const satirlar = [['Okul No', 'Ad Soyad', 'Şube']].concat(okul.ogrenciler.map((o) => [o.no, o.ad, o.sube]));
  writeFileSync(cikis + 'Dosyalar/Gelen/ogrenci-listesi.xlsx', globalThis.Xlsx.olustur([{ ad: 'Liste', baslikSatiri: 0, genislikler: [12, 30, 10], satirlar }]));
  okul.ogrenciler = [];
  const kayit = { kimlik: M.kimlik(), zaman: new Date().toISOString(), bicim: 1, veri: okul };
  writeFileSync(cikis + 'Sistem/Kayit/sinav-kayit.txt', 'globalThis.SINAV_KAYIT = ' + JSON.stringify(kayit) + ';\n');
  const html = kok + 'NSR-Panel/NSR Panel.html';
  if (existsSync(html)) copyFileSync(html, cikis + 'NSR Panel.html');
  console.log('Yazıldı: ' + cikis + (existsSync(html) ? '' : ' (sinav-yerlesim.html henüz yok, kopyalanmadı)'));
}
