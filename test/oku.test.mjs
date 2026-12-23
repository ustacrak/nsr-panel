import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import '../src/xlsx.js';
import '../src/motor.js';

vm.runInThisContext(readFileSync(new URL('../src/kitaplik/xlsx.core.min.js', import.meta.url), 'utf8'));
await import('../src/oku.js');
const { ExcelOku, Motor, Xlsx } = globalThis;

const GECICI = tmpdir() + '/nsr-oku-test';
rmSync(GECICI, { recursive: true, force: true });
mkdirSync(GECICI, { recursive: true });
const DOSYA = GECICI + '/dosyalar', XLS = GECICI + '/xls', METIN = GECICI + '/metin';

// Gerçek dosyaları üreten Python betikleri (openpyxl, LibreOffice/uno)
const GEN = String.raw`import sys, json, os
import openpyxl
from openpyxl.styles import Font
cikis = sys.argv[1]
os.makedirs(cikis, exist_ok=True)
OGR = [  # (no, ad, soyad, sube)
 ('00123', 'İpek', 'ÇELİK', '9/A'), ('4521', 'Işıl Nur', 'Ağaoğlu', '9/A'), ('4388', 'Şule', 'Yıldız', '9/A'),
 ('4102', 'Ömer Ğ.', 'Ünal', '9/B'), ('4999', 'ali', 'öztürk', '9/B'), ('123456789012', 'Zeynep', 'Kaya', '10/C'),
]
def adsoyad(o): return o[1] + ' ' + o[2]
bek = {}
def ver(ad, liste): bek[ad] = [{'no': o[0], 'ad': adsoyad(o), 'sube': o[3]} for o in liste]

# A düz tablo, S.No + cinsiyet, numaralar metin
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Liste'
ws.append(['S.No', 'Okul No', 'Adı', 'Soyadı', 'Cinsiyeti', 'Şube'])
for i, o in enumerate(OGR, 1): ws.append([i, o[0], o[1], o[2], 'K' if i % 2 else 'E', o[3].replace('/', '-') if i % 2 else o[3]])
wb.save(cikis + '/A-duz.xlsx'); ver('A-duz', OGR)

# F sayı olarak girilmiş numaralar (biçimli 00000, tam sayı, büyük sayı)
wb = openpyxl.Workbook(); ws = wb.active
ws.append(['Okul No', 'Ad Soyad', 'Şube'])
for o in OGR:
    ws.append([int(o[0]), adsoyad(o), o[3]])
for r in range(2, 2 + len(OGR)):
    ws.cell(r, 1).number_format = '00000' if r == 2 else 'General'
wb.save(cikis + '/F-sayi.xlsx')
bek['F-sayi'] = [{'no': ('00123' if i == 0 else o[0].lstrip('0') if i != 0 else o[0]), 'ad': adsoyad(o), 'sube': o[3]} for i, o in enumerate(OGR)]

# B sayfa başına şube, şube sütunu yok
wb = openpyxl.Workbook(); wb.remove(wb.active)
for sube in ['9-A', '9-B', '10-C']:
    ws = wb.create_sheet(sube); ws.append(['Okul No', 'Ad Soyad'])
    for o in OGR:
        if o[3].replace('/', '-') == sube: ws.append([o[0], adsoyad(o)])
wb.save(cikis + '/B-sayfa.xlsx'); ver('B-sayfa', OGR)

# C e-Okul tarzı
wb = openpyxl.Workbook(); wb.remove(wb.active)
for sube in ['9/A', '9/B', '10/C']:
    ws = wb.create_sheet('Sayfa ' + sube.replace('/', ''))
    ws.append(['T.C. MİLLÎ EĞİTİM BAKANLIĞI']); ws.append(['Örnek Anadolu Lisesi']); ws.append([])
    ws.append(['AL - %s. Sınıf / %s Şubesi (ALANI YOK) Sınıf Listesi' % tuple(sube.split('/'))]); ws.append([])
    ws.append(['Sıra No', 'Öğrenci No', 'Adı', 'Soyadı', 'Cinsiyeti'])
    k = 0
    for o in OGR:
        if o[3] == sube: k += 1; ws.append([k, o[0], o[1], o[2], 'E'])
    ws.append([]); ws.append(['', '', 'Toplam: %d öğrenci' % k]); ws.append(['Sınıf Öğretmeni', '', 'Ayşe Hanım']); ws.append(['', '', '', 'Okul Müdürü'])
wb.save(cikis + '/C-eokul.xlsx'); ver('C-eokul', OGR)

# D alt alta bloklar
wb = openpyxl.Workbook(); ws = wb.active
for sube in ['9/A', '9/B', '10/C']:
    ws.append([sube + ' Şubesi']); ws.append(['No', 'Ad Soyad'])
    for o in OGR:
        if o[3] == sube: ws.append([o[0], adsoyad(o)])
    ws.append([]); ws.append(['Toplam', ''])
    ws.append([])
wb.save(cikis + '/D-bloklar.xlsx'); ver('D-bloklar', OGR)

# E birleşik hücreler: şube sütunu dikey birleşik, üstte birleşik başlık
wb = openpyxl.Workbook(); ws = wb.active
ws.append(['ÖRNEK LİSESİ 2026 LİSTESİ']); ws.merge_cells('A1:D1'); ws.append(['S.No', 'Okul No', 'Ad Soyad', 'Şube'])
r = 3
for sube in ['9/A', '9/B', '10/C']:
    grup = [o for o in OGR if o[3] == sube]
    for j, o in enumerate(grup, 1): ws.append([j, o[0], adsoyad(o), sube if j == 1 else None])
    if len(grup) > 1: ws.merge_cells(start_row=r, start_column=4, end_row=r + len(grup) - 1, end_column=4)
    r += len(grup)
wb.save(cikis + '/E-birlesik.xlsx'); ver('E-birlesik', OGR)

# G boş şablon
wb = openpyxl.Workbook(); ws = wb.active; ws.append(['Okul No', 'Ad Soyad', 'Şube'])
wb.save(cikis + '/G-bos.xlsx'); bek['G-bos'] = []

# H şubesiz tek sayfa; J tanınmayan sütunlar; I gizli sayfa; K yinelenen
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Liste'; ws.append(['Okul No', 'Ad Soyad']); ws.append(['1', 'Ali Veli']); ws.append(['2', 'Ayşe Kaya'])
wb.save(cikis + '/H-subesiz.xlsx')
wb = openpyxl.Workbook(); ws = wb.active; ws.append(['Foo', 'Bar', 'Baz']); ws.append(['x', 'y', 'z'])
wb.save(cikis + '/J-tanimsiz.xlsx')
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Gizli'; ws.append(['Okul No', 'Ad Soyad', 'Şube']); ws.append(['9', 'Gizli Kişi', '9/A'])
ws.sheet_state = 'hidden'
w2 = wb.create_sheet('Açık'); w2.append(['Okul No', 'Ad Soyad', 'Şube']); w2.append(['1', 'Açık Kişi', '9/A'])
wb.save(cikis + '/I-gizli.xlsx')
wb = openpyxl.Workbook(); ws = wb.active; ws.title = '9-A'; ws.append(['Okul No', 'Ad Soyad']); ws.append(['1', 'Ali Veli']); ws.append(['2', 'Ayşe Kaya'])
w2 = wb.create_sheet('9-B'); w2.append(['Okul No', 'Ad Soyad']); w2.append(['2', 'Başka Kişi']); w2.append(['', 'Numarasız Kişi']); w2.append(['3', 'Can Ak'])
wb.save(cikis + '/K-yinelenen.xlsx')
# R 600 öğrenci
ad1 = ['Ahmet', 'Ayşe', 'İpek', 'Işıl', 'Çağla', 'Şevval', 'Ömer', 'Ğ. Can', 'Ünal', 'Zeynep']
ad2 = ['Yılmaz', 'ÇELİK', 'Öztürk', 'İnce', 'Şahin', 'Ağaoğlu', 'Işık', 'Kaçar']
R = []
for i in range(600):
    R.append((str(1000 + i * 3) if i % 7 else '0%d' % (100 + i), ad1[i % 10], ad2[(i * 3) % 8] + (' ' + ad2[i % 8] if i % 5 == 0 else ''), '%d/%s' % (9 + (i // 150), 'ABCDE'[(i // 30) % 5])))
wb = openpyxl.Workbook(); ws = wb.active; ws.append(['Okul No', 'Ad Soyad', 'Şube'])
for o in R: ws.append([o[0], adsoyad(o), o[3]])
wb.save(cikis + '/R-600.xlsx'); ver('R-600', R)
json.dump(bek, open(cikis + '/beklenen.json', 'w'), ensure_ascii=False)
`;
const GEN2 = String.raw`import sys, json, os
cikis = sys.argv[1]; os.makedirs(cikis, exist_ok=True)
bek = json.load(open(cikis + '/../dosyalar/beklenen.json'))
A = bek['A-duz']
SATIR = [['Okul No', 'Ad Soyad', 'Şube']] + [[o['no'], o['ad'], o['sube']] for o in A]
def html(kod, meta):
    g = '<html><head>' + meta + '</head><body><table>'
    for r in SATIR:
        g += '<tr>' + ''.join('<td>%s</td>' % h.replace('&', '&amp;') for h in r) + '</tr>'
    g += '</table></body></html>'
    return g.encode(kod)
open(cikis + '/H-utf8.xls', 'wb').write(html('utf-8', '<meta http-equiv="Content-Type" content="text/html; charset=utf-8">'))
open(cikis + '/H-1254.xls', 'wb').write(html('cp1254', '<meta http-equiv="Content-Type" content="text/html; charset=windows-1254">'))
open(cikis + '/H-metasiz.xls', 'wb').write(html('utf-8', ''))
def csv(ayrac): return '\r\n'.join(ayrac.join(r) for r in SATIR) + '\r\n'
open(cikis + '/C-utf8bom.csv', 'wb').write(b'\xef\xbb\xbf' + csv(';').encode('utf-8'))
open(cikis + '/C-utf8.csv', 'wb').write(csv(',').encode('utf-8'))
open(cikis + '/C-1254.csv', 'wb').write(csv(';').encode('cp1254'))
open(cikis + '/C-tab.csv', 'wb').write(csv('\t').encode('cp1254'))
json.dump({k: A for k in ['H-utf8', 'H-1254', 'H-metasiz', 'C-utf8bom', 'C-utf8', 'C-1254', 'C-tab']}, open(cikis + '/beklenen.json', 'w'), ensure_ascii=False)
`;
const LO = String.raw`import uno, sys, time, subprocess, os
from com.sun.star.beans import PropertyValue
def pv(n, v):
    p = PropertyValue(); p.Name = n; p.Value = v; return p
dosyalar, hedef, profil = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(hedef, exist_ok=True)
sp = subprocess.Popen(['soffice', '-env:UserInstallation=file://' + profil, '--headless', '--norestore', '--accept=socket,host=localhost,port=2915;urp;'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
ctx = None
for i in range(90):
    try:
        local = uno.getComponentContext()
        res = local.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver', local)
        ctx = res.resolve('uno:socket,host=localhost,port=2915;urp;StarOffice.ComponentContext'); break
    except Exception: time.sleep(1)
if ctx is None: sys.exit('soffice baslamadi')
desk = ctx.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop', ctx)
for ad in ['A-duz', 'C-eokul', 'E-birlesik', 'F-sayi', 'R-600']:
    doc = desk.loadComponentFromURL('file://%s/%s.xlsx' % (dosyalar, ad), '_blank', 0, (pv('Hidden', True),))
    doc.storeToURL('file://%s/%s.xls' % (hedef, ad), (pv('FilterName', 'MS Excel 97'),))
    if ad == 'A-duz':
        doc.storeToURL('file://%s/A-sifreli.xlsx' % hedef, (pv('FilterName', 'Calc MS Excel 2007 XML'), pv('Password', 'gizli')))
        doc.storeToURL('file://%s/A-sifreli.xls' % hedef, (pv('FilterName', 'MS Excel 97'), pv('Password', 'gizli')))
    doc.close(True)
try: desk.terminate()
except Exception: pass
try: sp.wait(timeout=30)
except Exception: sp.kill()
`;
writeFileSync(GECICI + '/gen.py', GEN);
writeFileSync(GECICI + '/gen2.py', GEN2);
writeFileSync(GECICI + '/lo.py', LO);
function calistir(komut, argv) {
  const r = spawnSync(komut, argv, { encoding: 'utf8', timeout: 180000 });
  assert.equal(r.status, 0, komut + ' ' + argv.join(' ') + ' başarısız: ' + r.stderr);
}
calistir('python', ['-I', GECICI + '/gen.py', DOSYA]);
mkdirSync(METIN, { recursive: true });
writeFileSync(METIN + '/../dosyalar/_', '');
calistir('python', ['-I', GECICI + '/gen2.py', METIN]);
const LO_VAR = spawnSync('/usr/bin/python3', ['-c', 'import uno'], { encoding: 'utf8' }).status === 0 && spawnSync('which', ['soffice']).status === 0;
if (LO_VAR) calistir('/usr/bin/python3', [GECICI + '/lo.py', DOSYA, XLS, GECICI + '/lo-profil']);

const BEKLENEN = { ...JSON.parse(readFileSync(DOSYA + '/beklenen.json', 'utf8')), ...JSON.parse(readFileSync(METIN + '/beklenen.json', 'utf8')) };
const oku = (yol) => ExcelOku.oku(new Uint8Array(readFileSync(yol)));
const sade = (r) => r.ogrenciler.map((o) => ({ no: o.no, ad: o.ad, sube: o.sube }));
function listele(yol) { return Motor.excelListesi(oku(yol)); }

function beklenenle(yol, ad) {
  const r = listele(yol);
  assert.deepEqual(r.hatalar, [], ad + ': hata olmamalı');
  assert.deepEqual(sade(r), BEKLENEN[ad], ad);
  assert.ok(r.ogrenciler.every((o) => o.sabit === null));
}

// ---------- openpyxl ile üretilmiş .xlsx ----------
for (const [ad, aciklama] of [
  ['A-duz', 'düz tablo: S.No, cinsiyet, ad/soyad ayrı, "00123" metin, 9-A yazımları'],
  ['F-sayi', 'sayı olarak girilmiş numaralar (00000 biçimi, tam sayı, 12 haneli büyük sayı)'],
  ['B-sayfa', 'şube başına ayrı sayfa (sayfa adı 9-A), şube sütunu yok'],
  ['C-eokul', 'e-Okul: üst bilgi, "AL - 9. Sınıf / A Şubesi (ALANI YOK)", alt bilgi satırları'],
  ['D-bloklar', 'tek sayfada alt alta şube blokları, tekrar eden başlık, toplam satırları'],
  ['E-birlesik', 'birleşik hücreler: dikey birleşik şube sütunu, yatay birleşik başlık'],
  ['R-600', '600 satırlık liste girenle birebir'],
]) {
  test('xlsx ' + ad + ' — ' + aciklama, () => beklenenle(DOSYA + '/' + ad + '.xlsx', ad));
}

test('xlsx: sayı biçimli numara baştaki sıfırı korur, büyük sayı bilimsel olmaz', () => {
  const s = oku(DOSYA + '/F-sayi.xlsx')[0].satirlar;
  assert.equal(s[1][0], '00123');
  assert.equal(s[6][0], '123456789012');
  assert.ok(!s.flat().some((x) => /e\+/i.test(x)));
});

test('xlsx: boş şablon (yalnız başlık) 0 öğrenci, hata yok', () => {
  const r = listele(DOSYA + '/G-bos.xlsx');
  assert.deepEqual([r.ogrenciler.length, r.hatalar.length], [0, 0]);
});

test('xlsx: gizli sayfa atlanır', () => {
  const sf = oku(DOSYA + '/I-gizli.xlsx');
  assert.deepEqual(sf.map((s) => s.ad), ['Açık']);
  assert.deepEqual(sade(Motor.excelListesi(sf)), [{ no: '1', ad: 'Açık Kişi', sube: '9/A' }]);
});

test('şube hiçbir yerden bilinmiyorsa her satır hatalı ve satır no Excel ile aynı', () => {
  const r = listele(DOSYA + '/H-subesiz.xlsx');
  assert.equal(r.ogrenciler.length, 0);
  assert.deepEqual(r.hatalar.map((h) => [h.sayfa, h.satir]), [['Liste', 2], ['Liste', 3]]);
  assert.ok(r.hatalar.every((h) => /Şube yok/.test(h.neden) && h.metin));
});

test('sütunlar tanınmazsa tek hata, tam metin', () => {
  const r = listele(DOSYA + '/J-tanimsiz.xlsx');
  assert.equal(r.ogrenciler.length, 0);
  assert.equal(r.hatalar.length, 1);
  assert.equal(r.hatalar[0].neden, 'Sütunlar tanınmadı. İlk satıra Okul No, Ad Soyad, Şube yaz.');
});

test('yinelenen numara bütün sayfalar boyunca; numarasız satır hata; satır no gerçek', () => {
  const r = listele(DOSYA + '/K-yinelenen.xlsx');
  assert.deepEqual(r.ogrenciler.map((o) => o.no), ['1', '2', '3']);
  assert.deepEqual(r.ogrenciler.map((o) => o.sube), ['9/A', '9/A', '9/B']);
  assert.equal(r.hatalar.length, 2);
  assert.deepEqual([r.hatalar[0].sayfa, r.hatalar[0].satir], ['9-B', 2]);
  assert.match(r.hatalar[0].neden, /daha önce geçiyor \(9-A, satır 3\)/);
  assert.deepEqual([r.hatalar[1].satir, r.hatalar[1].neden], [3, 'Okul numarası yok.']);
});

test('sayfa satırları Excel satır numarasıyla hizalı (üstte boş satırlar)', () => {
  const s = oku(DOSYA + '/C-eokul.xlsx')[0].satirlar;
  assert.equal(s[0][0], 'T.C. MİLLÎ EĞİTİM BAKANLIĞI');
  assert.equal(s[3][0], 'AL - 9. Sınıf / A Şubesi (ALANI YOK) Sınıf Listesi');
  assert.deepEqual(s[5].slice(0, 3), ['Sıra No', 'Öğrenci No', 'Adı']);
});

// ---------- Kendi Xlsx yazıcımızla 600 satır ----------
test('600 satırlık Xlsx.olustur dosyası okunur, liste girenle birebir aynı', () => {
  const girilen = [];
  for (let i = 0; i < 600; i++) {
    girilen.push({ no: i % 9 === 0 ? '0' + (1000 + i) : String(2000 + i), ad: 'Öğrenci İğ' + i + ' ŞÇÖÜĞ', sube: (9 + Math.floor(i / 150)) + '/' + 'ABCDE'[Math.floor(i / 30) % 5] });
  }
  const bayt = Xlsx.olustur([{ ad: 'Liste', baslikSatiri: 0, genislikler: [10, 30, 8],
    satirlar: [['Okul No', 'Ad Soyad', 'Şube']].concat(girilen.map((o) => [o.no, o.ad, o.sube])) }]);
  const r = Motor.excelListesi(ExcelOku.oku(bayt));
  assert.deepEqual(r.hatalar, []);
  assert.deepEqual(sade(r), girilen);
});

// ---------- LibreOffice ile dönüştürülmüş gerçek .xls ----------
for (const ad of ['A-duz', 'C-eokul', 'E-birlesik', 'F-sayi', 'R-600']) {
  test('xls (LibreOffice BIFF8) ' + ad, { skip: LO_VAR ? false : 'LibreOffice/uno yok' }, () => {
    const b = readFileSync(XLS + '/' + ad + '.xls');
    assert.deepEqual([...b.subarray(0, 4)], [0xD0, 0xCF, 0x11, 0xE0], 'gerçek OLE .xls olmalı');
    beklenenle(XLS + '/' + ad + '.xls', ad);
  });
}

// ---------- HTML tablolu sahte .xls ve .csv ----------
for (const ad of ['H-utf8', 'H-1254', 'H-metasiz']) {
  test('HTML tablolu .xls ' + ad, () => beklenenle(METIN + '/' + ad + '.xls', ad));
}
for (const ad of ['C-utf8bom', 'C-utf8', 'C-1254', 'C-tab']) {
  test('csv ' + ad + ' (İ ı ğ ş korunur)', () => {
    beklenenle(METIN + '/' + ad + '.csv', ad);
    assert.ok(listele(METIN + '/' + ad + '.csv').ogrenciler.some((o) => o.ad.includes('İpek') && o.ad.includes('ÇELİK')));
  });
}
test('csv: Windows-1254 baytları UTF-8 sanılmaz', () => {
  const sf = oku(METIN + '/C-1254.csv');
  assert.ok(sf[0].satirlar.flat().includes('Işıl Nur Ağaoğlu'));
});
test('csv: tırnaklı hücre ve satır sonu', () => {
  const m = 'Okul No;Ad Soyad;Şube\n1;"Yılmaz; Ali ""Can""";9-A\n2;"Satır\nsonu";9-A\n';
  const r = Motor.excelListesi(ExcelOku.oku(new TextEncoder().encode(m)));
  assert.deepEqual(sade(r), [{ no: '1', ad: 'Yılmaz; Ali "Can"', sube: '9/A' }, { no: '2', ad: 'Satır sonu', sube: '9/A' }]);
});

// ---------- parolalı, bozuk, boş ----------
test('parolalı .xlsx ve .xls: Türkçe, ne yapılacağını söyleyen hata', { skip: LO_VAR ? false : 'LibreOffice/uno yok' }, () => {
  for (const ad of ['A-sifreli.xlsx', 'A-sifreli.xls']) {
    assert.throws(() => oku(XLS + '/' + ad), (e) => e instanceof Error && /parolalı/.test(e.message) && /kaldır/.test(e.message), ad);
  }
});
test('bozuk dosyalar Türkçe hata verir', () => {
  const tam = new Uint8Array(readFileSync(DOSYA + '/A-duz.xlsx'));
  const kesik = tam.subarray(0, Math.floor(tam.length / 2));
  const rastgele = new Uint8Array(3000).map((_, i) => (i * 7919 + 13) % 256);
  rastgele[0] = 0x50; rastgele[1] = 0x4B; // zip gibi başlar, içi çöp
  const pdf = new TextEncoder().encode('%PDF-1.4\n\u0000\u0001 binary');
  for (const [ad, b] of [['kesik xlsx', kesik], ['çöp zip', rastgele], ['pdf', pdf], ['boş', new Uint8Array(0)]]) {
    assert.throws(() => ExcelOku.oku(b), (e) => e instanceof Error && /Dosya|dosya/.test(e.message) && /[ğüşıöç]/.test(e.message), ad);
  }
});
test('bozuk dosyada Motor çağrılmadan hata fırlar; boş sayfalar listesi tanınmadı sayılmaz', () => {
  const r = Motor.excelListesi([]);
  assert.deepEqual(r, { ogrenciler: [], hatalar: [], okul: '' });
  assert.deepEqual(Motor.excelListesi([{ ad: 'X', satirlar: [['', ''], []] }]), { ogrenciler: [], hatalar: [], okul: '' });
});

// ---------- excelListesi: elle verilmiş sayfalar ----------
test('excelListesi: tek sayfa karışık bloklar, şube harfi tek başına, sayı gibi gelen numara', () => {
  const r = Motor.excelListesi([{ ad: 'Hepsi', satirlar: [
    ['10. Sınıf / B Şubesi'], ['No', 'Ad', 'Soyad', 'Şube'],
    ['11', 'ali', 'veli', 'a'], ['12.0', 'Ayşe', 'Kaya', 'B'],
    ['', '', ''], ['Müdür', 'Ahmet Bey'], ['Toplam', '2'],
    ['Şube: 11/C'], ['No', 'Ad', 'Soyad'], ['13', 'Can', 'Ak'], ['14', 'Işıl', 'İnce'],
  ] }]);
  assert.deepEqual(r.hatalar, []);
  assert.deepEqual(sade(r), [
    { no: '11', ad: 'ali veli', sube: '10/A' }, { no: '12', ad: 'Ayşe Kaya', sube: '10/B' },
    { no: '13', ad: 'Can Ak', sube: '11/C' }, { no: '14', ad: 'Işıl İnce', sube: '11/C' }]);
});
test('excelListesi: başlıksız içerikten tahmin', () => {
  const r = Motor.excelListesi([{ ad: '9-C', satirlar: [['1', '4521', 'Ali Yılmaz'], ['2', '4388', 'Ayşe Çelik'], ['3', '4102', 'Can Ak'], ['4', '4999', 'Zeynep Kaya']] }]);
  assert.deepEqual(sade(r).map((o) => [o.no, o.sube]), [['4521', '9/C'], ['4388', '9/C'], ['4102', '9/C'], ['4999', '9/C']]);
});

// ---------- listeBirlestir ----------
test('listeBirlestir', () => {
  const mevcut = [{ no: '1', ad: 'A', sube: '9/A', sabit: { tip: 'on' } }, { no: '2', ad: 'B', sube: '9/A', sabit: null }];
  const yeni = [{ no: '1', ad: 'A Yeni', sube: '9/B' }, { no: '3', ad: 'C', sube: '9/A' }];
  const once = JSON.stringify(mevcut);
  let r = Motor.listeBirlestir(mevcut, yeni, false);
  assert.equal(JSON.stringify(mevcut), once);
  assert.deepEqual(r.sonuc.map((o) => o.no), ['1', '2', '3']);
  assert.deepEqual(r.sonuc[0].sabit, { tip: 'on' });
  assert.deepEqual([r.eklenen.length, r.guncellenen.length, r.silinen.length], [1, 1, 0]);
  r = Motor.listeBirlestir(mevcut, yeni, true);
  assert.deepEqual(r.sonuc.map((o) => o.no), ['1', '3']);
  assert.deepEqual(r.silinen.map((o) => o.no), ['2']);
});

// e-Okul "Sınıf Listesi" raporu (OOG01001R020): şube yalnız birleşik unvan hücresinde, okuyucu onu 17 sütuna yayar
function raporBloku(no0, sube, n) {
  const yay = (x) => new Array(17).fill(x), bos = new Array(17).fill('');
  const satir = (o) => bos.map((_, i) => o[i] || '');
  const s = [yay('T.C. ÖRNEK VALİLİĞİ Merkez / Örnek Fen Lisesi Müdürlüğü FL - 12. Sınıf / ' + sube + ' Şubesi (FEN BİLİMLERİ ALANI (FEN LİS.)) Sınıf Listesi'), bos,
    satir({ 0: 'Sınıf Öğretmeni: ALİ VELİ', 8: 'Sınıf Başkanı:' }), satir({ 0: 'Sınıf Müdür Yrd: AYŞE FATMA', 8: 'Sınıf Başkan Yrd:' }),
    satir({ 0: 'S.No', 1: 'Öğrenci No', 4: 'Adı', 8: 'Soyadı', 11: 'Cinsiyeti', 13: 'Pansiyon Durum' })];
  for (let i = 0; i < n; i++) s.push(satir({ 0: String(i + 1), 1: String(no0 + i), 4: 'Ad' + 'abcdefghij'[i % 10], 8: 'Soyad' + 'abcdefghij'[i % 7], 12: i % 2 ? 'Kız' : 'Erkek', 14: i % 5 ? '' : 'Yatılı' }), bos);
  s.push(satir({ 0: 'Kız Öğrenci Sayısı :', 3: '5', 5: 'Erkek Öğrenci Sayısı :', 9: '5', 12: 'Toplam Öğrenci Sayısı :', 16: String(n) }));
  return s;
}
test('e-Okul sınıf listesi raporu: şube birleşik unvandan, okul adı, alt bilgi hata değil', () => {
  const satirlar = [].concat(raporBloku(200, 'A', 9), raporBloku(300, 'B', 8), [['46377', '0.91', '3'], ['OOG01001R020']]);
  const r = globalThis.Motor.excelListesi([{ ad: 'Sheet1', satirlar }]);
  assert.deepEqual(r.hatalar, []);
  assert.deepEqual(globalThis.Motor.subeler(r.ogrenciler), [{ ad: '12/A', sayi: 9 }, { ad: '12/B', sayi: 8 }]);
  assert.deepEqual(r.ogrenciler[0], { no: '200', ad: 'Ada Soyada', sube: '12/A', sabit: null });
  assert.equal(r.okul, 'Örnek Fen Lisesi');
});
test('excelBirlestir: dosyalar toplanır, boş şablon sorun değil, aynı numarada yeni dosya geçerli', () => {
  const b = ['Okul No', 'Ad Soyad', 'Şube'];
  const d = (ad, degisim, satirlar) => ({ ad, degisim, sayfalar: [{ ad: 'Liste', satirlar: [b, ...satirlar] }] });
  const r = globalThis.Motor.excelBirlestir([
    d('sablon.xlsx', 9, []), d('eski.xls', 1, [['1', 'Ali Can', '9/A'], ['2', 'Ece Su', '9/A']]), d('yeni.xls', 5, [['2', 'Ece Su', '9/B'], ['3', 'Oya Ak', '9/B']])]);
  assert.deepEqual(r.ogrenciler.map((o) => o.no + o.sube).sort(), ['19/A', '29/B', '39/B']);
  assert.deepEqual(r.okunan, [{ ad: 'eski.xls', sayi: 2 }, { ad: 'yeni.xls', sayi: 2 }]);
  assert.equal(r.hatalar.length, 1); assert.match(r.hatalar[0].neden, /yeni\.xls/);
});
