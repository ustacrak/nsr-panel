import test from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import '../src/xlsx.js';
import '../src/motor.js';

const { Xlsx, Motor } = globalThis;
const GECICI = tmpdir() + '/nsr-xlsx-test';
mkdirSync(GECICI, { recursive: true });

const OKU = `
import sys, json, openpyxl
wb = openpyxl.load_workbook(sys.argv[1])
cikti = []
for ws in wb.worksheets:
    cikti.append({'ad': ws.title, 'freeze': ws.freeze_panes,
      'satirlar': [[c.value for c in r] for r in ws.iter_rows()],
      'tipler': [[c.data_type for c in r] for r in ws.iter_rows()],
      'kalin': [[bool(c.font.b) for c in r] for r in ws.iter_rows()],
      'genislik': {k: v.width for k, v in ws.column_dimensions.items()}})
print(json.dumps(cikti, ensure_ascii=False))
`;

function openpyxlOku(ad, sayfalar) {
  const yol = GECICI + '/' + ad + '.xlsx';
  writeFileSync(yol, Xlsx.olustur(sayfalar));
  const r = spawnSync('python', ['-I', '-c', OKU, yol], { encoding: 'utf8' });
  assert.equal(r.status, 0, 'openpyxl açamadı: ' + r.stderr);
  return JSON.parse(r.stdout);
}

test('Türkçe harf, metin kalan numara, formül görünümlü ad, XML özel karakterleri', () => {
  const sayfalar = [{
    ad: 'Tüm liste', genislikler: [10, 30, 12], baslikSatiri: 0,
    satirlar: [
      ['No', 'Ad Soyad', 'Yer'],
      ['0123', 'ŞÜKRÜ ÇAĞLAYAN İĞDE', 5],
      ['00045', '=1+1', 6],
      ['7', 'A < B & "C" \'D\' > E', 7],
      ['8', '+HYPERLINK("x")', 8],
      ['9', '  boşluklu  ', 9],
      ['10', 'ctrl\u0001\u0008kaldi\uFFFE', 10],
      ['11', null, 11],
    ],
  }];
  const [s] = openpyxlOku('turkce', sayfalar);
  assert.equal(s.ad, 'Tüm liste');
  assert.equal(s.freeze, 'A2');
  assert.equal(s.satirlar[1][0], '0123');
  assert.equal(s.tipler[1][0], 's');
  assert.equal(s.satirlar[2][0], '00045');
  assert.equal(s.satirlar[1][1], 'ŞÜKRÜ ÇAĞLAYAN İĞDE');
  assert.equal(s.satirlar[2][1], '=1+1');
  assert.equal(s.tipler[2][1], 's', 'formül olmamalı');
  assert.equal(s.satirlar[3][1], 'A < B & "C" \'D\' > E');
  assert.equal(s.satirlar[4][1], '+HYPERLINK("x")');
  assert.equal(s.satirlar[5][1], '  boşluklu  ');
  assert.equal(s.satirlar[6][1], 'ctrlkaldi');
  assert.equal(s.satirlar[1][2], 5);
  assert.equal(s.tipler[1][2], 'n');
  assert.ok(s.kalin[0][0] && !s.kalin[1][0], 'başlık kalın, gövde değil');
  assert.equal(s.genislik.B, 30);
});

test('sayfa adları: 9/A -> 9-A, yasak karakter, 31 karakter, yinelenen', () => {
  const uzun = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnop';
  const sayfalar = ['9/A', '9-A', 'a\\b?c*d[e]f:g', uzun, uzun, '', "'Tırnak'", 'GENEL', 'genel']
    .map((ad) => ({ ad, baslikSatiri: -1, satirlar: [['x']] }));
  const adlar = openpyxlOku('adlar', sayfalar).map((s) => s.ad);
  assert.equal(adlar[0], '9-A');
  assert.equal(adlar[1], '9-A (2)');
  assert.equal(adlar[2], 'a-b-c-d-e-f-g');
  assert.equal(adlar[3].length, 31);
  assert.ok(adlar[4].length <= 31 && adlar[4] !== adlar[3]);
  assert.equal(adlar[5], 'Sayfa');
  assert.equal(adlar[6], 'Tırnak');
  assert.equal(new Set(adlar.map((a) => a.toLowerCase())).size, adlar.length, 'ad yinelenmemeli');
  for (const a of adlar) assert.ok(a.length <= 31 && !/[\\\/?*\[\]:]/.test(a));
});

test('başlıksız sayfa dondurulmaz; boş sayfa listesi de dosya üretir', () => {
  const [s] = openpyxlOku('basliksiz', [{ ad: 'X', baslikSatiri: -1, satirlar: [['a', 'b']] }]);
  assert.equal(s.freeze, null);
  const r = openpyxlOku('bos', []);
  assert.equal(r.length, 1);
});

test('Motor.excelSayfalari çıktısı gerçek dosyaya yazılıp okunur', () => {
  const veri = Motor.bosVeri();
  const salon = Motor.yeniSalon({ ad: '9/A', satir: 4, sutun: 4, kisi: 2, sube: '9/A' });
  veri.salonlar.push(salon);
  for (let i = 1; i <= 12; i++) veri.ogrenciler.push({ no: i < 3 ? '0' + i + '5' : String(1000 + i), ad: i === 2 ? '=EVET' : 'Öğrenci ' + i, sube: '9/A', sabit: null });
  const oturum = { id: 'o1', tarih: '2026-12-20', saat: '10:15', ders: null, salonIds: [salon.id], ayar: { siraBasi: 0, doldurma: 'sirayla', oncekindenKacin: false },
    sinavlar: [{ id: 's1', turId: null, ad: 'TYT <1>', sure: 165, subeler: ['9/A'], cikarilan: [], kural: 'karma', listeSira: 'no' }], yerlesim: null };
  veri.oturumlar.push(oturum);
  oturum.yerlesim = Motor.yerlestir(veri, oturum, 5);
  const sayfalar = Motor.excelSayfalari(veri, oturum);
  assert.deepEqual(sayfalar.map((s) => s.ad), ['Tüm liste']);
  const oku = openpyxlOku('motor', sayfalar);
  assert.deepEqual(oku.map((s) => s.ad), ['Tüm liste']);
  assert.equal(oku[0].satirlar.length, 15, 'ad + alt yazı + başlık + 12 öğrenci');
  assert.equal(oku[0].satirlar[0][0], 'TYT <1>');
  assert.deepEqual([oku[0].freeze], ['A4']);
  assert.ok(oku[0].satirlar.some((r) => r[1] === '015'));
  assert.ok(oku[0].satirlar.some((r) => r[2] === '=EVET'));
  assert.ok(oku[0].satirlar.some((r) => r[3] === 'TYT <1>'));
});
