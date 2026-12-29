#!/usr/bin/env python
"""Okunan optiğin resmi bu cihazda kalır: oku → yenile → Yoklama ve optik → Optik → kâğıt görünür, soruya gelince kayar; numara değişince taşınır, silinince gider, yedeğe girmez, sınır dolunca eskiler gider.
  python test/resim.py [çıktı]     (playwright; CV_PYTHON: opencv'li python)
"""
import json, os, subprocess, sys, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright
from ortak import BASLANGIC_JS, KOK, Sonuclar, Sunucu, raporla, sayfa_izle, tarayici_baslat
C = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(prefix='nsr-resim-')); C.mkdir(parents=True, exist_ok=True)
T = lambda a: f'[data-test={a}]'; S = Sonuclar('resim'); k = S.kontrol
subprocess.run(['node', KOK / 'test' / 'kagit-uret.mjs', C / 'okul.json'], check=True, stdout=subprocess.DEVNULL); okul = json.loads((C / 'okul.json').read_text())
ot = okul['oturumlar'][0]; at = ot['yerlesim']['atamalar']; s0 = at[0]['salonId']; og = [next(o for o in okul['ogrenciler'] if o['no'] == a['no']) for a in at if a['salonId'] == s0][:10]
kisi = []
for n, o in enumerate(og[:6]): sn, sb = o['sube'].split('/'); kisi.append(dict(no=o['no'], ad=o['ad'], sinif=sn, sube=sb, tc=str(10000000146 + n * 1234567), alan=['SAY', 'EA', 'SÖZ'][n % 3], kitapcik='ABCD'[n % 4]))
(C / 'kisi.json').write_text(json.dumps(kisi)); subprocess.run([os.environ.get('CV_PYTHON', str(Path.home() / 'miniconda3/envs/genel/bin/python')), KOK / 'test' / 'pronet_uret.py', C, C / 'kisi.json', '0.2'], check=True)
(C / 'sayfa.json').write_text(json.dumps([str(C / f'p{i}.png') for i in range(6)])); subprocess.run([os.environ.get('CV_PYTHON', str(Path.home() / 'miniconda3/envs/genel/bin/python')), KOK / 'test' / 'toplu_pdf.py', C / 'renkli.pdf', 'renkli', C / 'sayfa.json', '3'], check=True)
dosyalar = [str(C / 'renkli.pdf')]
sunucu = Sunucu(); _, url = sunucu.kopya('t'); konsol, ag, pen = [], [], []
OZ = "(async () => { await Resim._bekle(); const a = await Depo.ekAdlar('resim|'); let b = 0; for (const x of a) { const r = await Depo.ekOku(x); b += r.jpeg.length; } return [a, b]; })()"


def ac(b, gen=1366, tema=None):
    ctx = b.new_context(viewport={'width': gen, 'height': 900}, device_scale_factor=1, locale='tr-TR', color_scheme='dark' if tema else 'light'); ctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}")
    pg = ctx.new_page(); sayfa_izle(pg, konsol, ag, pen); pg.goto(url); pg.reload(); pg.wait_for_selector('html[data-hazir]')
    return pg


def oku(pg, bos_yaz=False):
    pg.click(T('sekme-tara'))
    if bos_yaz: pg.evaluate('Resim.yaz = () => Promise.resolve()')
    t0 = time.time(); pg.set_input_files(T('tarama-dosya'), dosyalar); pg.wait_for_selector(T('toplu-ozet'), timeout=90000)
    if pg.locator(T('sinav-sor')).count(): pg.locator(T('sinav-sor')).get_by_text('TYT').click(); pg.wait_for_timeout(2500)
    t1 = time.time() - t0
    return t1


with sync_playwright() as p:
    b = tarayici_baslat(p)
    # süre karşılaştırması: önce resimsiz (yazma kapalı), sonra resimli
    pg = ac(b); pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pg.click(T('pencere-tamam'))
    s_yok = oku(pg, True); k('resimsiz okumada hiçbir şey saklanmadı', pg.evaluate(OZ)[0] == []); pg.context.close()
    pg = ac(b); pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pg.click(T('pencere-tamam'))
    s_var = oku(pg); ad, bayt = pg.evaluate(OZ); print(f'okuma resimsiz {s_yok:.2f} sn, resimli {s_var:.2f} sn; {len(ad)} kâğıt, ortalama {bayt / max(1, len(ad)) / 1024:.0f} KB')
    n = pg.evaluate('Object.keys(NSR.veri().oturumlar[0].optik)'); k('6 optik okundu ve 6 resmi saklandı', len(n) == 6 and len(ad) == 6, (len(n), len(ad)))
    k('kâğıt başına 300 KB altı', bayt / len(ad) < 300 * 1024, bayt / len(ad))
    oid = ot['id']; ilk = kisi[0]['no']
    # yedek ve kayıt: resim yok
    k('yedeğe/kayda resim girmedi', pg.evaluate("(() => { const m = JSON.stringify(NSR.veri()); return m.length < 400000 && !/\"jpeg\"|kutular|resim\\|/.test(m); })()"))
    # sayfa yenilenir, liste gider
    pg.wait_for_timeout(2500); pg.reload(); pg.wait_for_selector('html[data-hazir]'); pg.evaluate(f"location.hash = '#/katilim/{oid}'"); pg.click(T('ozet-girdi')); pg.wait_for_selector(T('cevaplar'))
    k('yenilemeden sonra bellekte sayfa yok', pg.evaluate('Tara.sayfalar().length') == 0)
    pg.locator(f'{T("cevaplar")}').first.click(); pg.wait_for_selector(T('duzelt')); pg.wait_for_selector(T('d-kagit') + ' img')
    k('Düzelt penceresinde kâğıdın bütünü görünüyor', pg.locator(T('d-kagit')).is_visible() and pg.locator(T('d-kagit-yok')).count() == 0)
    pg.wait_for_timeout(300); pg.screenshot(path=C / 'duzelt-genis.png')
    sol = pg.evaluate("document.querySelector('[data-test=sahip-resim]').scrollTop"); pg.locator(T('d-sekme-0')).click(); pg.locator('.d-satir').nth(25).locator('.d-sik').first.click(); pg.wait_for_timeout(700)
    iz = pg.evaluate("(() => { const i = document.querySelector('.sahip-iz'), r = document.querySelector('[data-test=sahip-resim]'); const a = i.getBoundingClientRect(), c = r.getBoundingClientRect(); return [!i.hidden, a.top >= c.top - 2 && a.bottom <= c.bottom + 2, r.scrollTop]; })()")
    k('soruya dokununca kâğıtta o satır çerçevelendi ve görünür yere kaydı', iz[0] and iz[1] and iz[2] != sol, (iz, sol)); pg.screenshot(path=C / 'duzelt-soru.png')
    # numara değiştir → resim taşınır
    bos_ogr = next(o['no'] for o in og if o['no'] not in n)
    pg.fill(T('d-no'), bos_ogr); pg.press(T('d-no'), 'Tab'); pg.click(T('pencere-tamam')); pg.wait_for_timeout(500)
    ad2 = pg.evaluate(OZ)[0]; k('numara değişince resim yeni numaraya taşındı', f'resim|{oid}|{bos_ogr}' in ad2 and f'resim|{oid}|{ilk}' not in ad2 and len(ad2) == 6, ad2)
    # optik sil → resim gider
    pg.wait_for_selector(T('cevaplar')); pg.locator(T('cevaplar')).first.click(); pg.wait_for_selector(T('duzelt'))
    pg.click(T('d-sil')); pg.click(T('pencere-tamam')); pg.wait_for_timeout(500); ad3 = pg.evaluate(OZ)[0]; k('optik silinince resmi de gitti', len(ad3) == 5, ad3)
    # sınır
    pg.evaluate('Resim._sinir(3)'); pg.evaluate("(async () => { for (let i = 0; i < 4; i++) { const r = await Depo.ekOku(" + json.dumps(ad3[0]) + "); } })()")
    pg.evaluate(f"(async () => {{ const o = NSR.veri().oturumlar[0]; const r = await Resim.oku({json.dumps(oid)}, {json.dumps(bos_ogr)}) || await Resim.oku({json.dumps(oid)}, {json.dumps(kisi[1]['no'])}); for (const a of {json.dumps(['70001', '70002'])}) {{ o.optik[a] = {{ c: ['A'], k: '', s: 0, q: [], sinavId: o.sinavlar[0].id }}; await Resim.yaz(o.id, a, r); }} }})()"); pg.wait_for_timeout(800)
    ad4 = pg.evaluate(OZ)[0]; k('sınır dolunca en eskiler silindi (en çok 3)', len(ad4) == 3 and f'resim|{oid}|70002' in ad4, ad4)
    # silinmiş sınavın resimleri süpürülür; her şeyi sil hepsini temizler
    pg.evaluate("Resim.hepsiniSil()"); pg.wait_for_timeout(500); k('her şeyi sil: resim kalmadı', pg.evaluate(OZ)[0] == []); pg.context.close()
    # resmi olmayan optik: sakin cümle; dar ekran + koyu tema
    pg = ac(b, 412, True); pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pg.click(T('pencere-tamam')); oku(pg); pg.evaluate('Resim._bekle()'); pg.wait_for_timeout(2500); pg.reload(); pg.wait_for_selector('html[data-hazir]')
    pg.evaluate(f"location.hash = '#/katilim/{oid}'"); pg.click(T('ozet-girdi')); pg.wait_for_selector(T('cevaplar')); pg.locator(T('cevaplar')).first.click(); pg.wait_for_selector(T('d-kagit') + ' img'); pg.wait_for_timeout(300)
    k('telefonda yatay taşma yok', pg.evaluate('document.documentElement.scrollWidth <= innerWidth && (() => { const d = document.querySelector("dialog.pencere"); return d.scrollWidth <= d.clientWidth + 1; })()'))
    pg.screenshot(path=C / 'duzelt-telefon-koyu.png'); pg.locator('.d-satir').nth(10).locator('.d-sik').first.focus(); pg.wait_for_timeout(600); pg.screenshot(path=C / 'duzelt-telefon-soru.png')
    pg.click(T('pencere-iptal')) if pg.locator(T('pencere-iptal')).count() else pg.keyboard.press('Escape')
    pg.evaluate('Resim.hepsiniSil()'); pg.wait_for_timeout(400); pg.locator(T('cevaplar')).first.click(); pg.wait_for_selector(T('d-kagit-yok')); pg.wait_for_timeout(200)
    k('resim yoksa sakin bir cümle çıkıyor', 'bu cihazda yok' in pg.inner_text(T('d-kagit-yok'))); pg.screenshot(path=C / 'duzelt-resimsiz.png')
    # resmi olmayan ve elle düzeltilmiş optik: aynı dosya yeniden yüklenince düzeltme kalır, kâğıt görünür
    pg.locator('.d-satir').nth(3).locator('.d-sik:not([aria-pressed=true])').first.click(); pg.click(T('pencere-tamam')); pg.wait_for_timeout(300)
    EL = "(() => { const o = NSR.veri().oturumlar[0].optik; return JSON.stringify(Object.keys(o).filter((n) => o[n].elle).map((n) => [n, o[n].k, o[n].c])); })()"
    el = pg.evaluate(EL); pg.wait_for_timeout(1500); pg.reload(); pg.wait_for_selector('html[data-hazir]'); oku(pg); pg.wait_for_timeout(500); ad5 = pg.evaluate(OZ)[0]
    k('elle düzeltilen optik yeniden yüklenince düzeltme kaldı', len(json.loads(el)) == 1 and pg.evaluate(EL) == el, el[:200])
    k('elle düzeltilenin de resmi geldi', len(ad5) == 6 and f'resim|{oid}|{json.loads(el)[0][0]}' in ad5, ad5); b.close()
k('konsol hatası yok', not konsol, konsol[:3]); sunucu.kapat(); print('Çıktılar:', C); sys.exit(0 if raporla({'t': S.liste}) else 1)
