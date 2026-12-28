#!/usr/bin/env python
"""Akarken tarama uçtan uca: ProNET kâğıtları elde hızla değişirken kamera hepsini okusun, eksik yoklaması doğru çıksın.
  python test/akis.py [çıktı] [kâğıt başına sn]     (playwright; CV_PYTHON: opencv'li python)
"""
import json, os, subprocess, sys, tempfile, time
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from ortak import BASLANGIC_JS, KOK, Sonuclar, Sunucu, raporla, sayfa_izle
C = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(prefix='nsr-akis-')); C.mkdir(parents=True, exist_ok=True); SN = sys.argv[2] if len(sys.argv) > 2 else '1.2'
T = lambda a: f'[data-test={a}]'; S = Sonuclar('akis'); k = S.kontrol
subprocess.run(['node', KOK / 'test' / 'kagit-uret.mjs', C / 'okul.json'], check=True, stdout=subprocess.DEVNULL); okul = json.loads((C / 'okul.json').read_text())
ot = okul['oturumlar'][0]; at = ot['yerlesim']['atamalar']; s0 = at[0]['salonId']; og = [next(o for o in okul['ogrenciler'] if o['no'] == a['no']) for a in at if a['salonId'] == s0][:14]
kisi = []
for n, o in enumerate(og[:12]): sn, sb = o['sube'].split('/'); kisi.append(dict(no=o['no'], ad=o['ad'], sinif=sn, sube=sb, tc=str(10000000146 + n * 1234567), alan=['SAY', 'EA', 'SÖZ'][n % 3], kitapcik='ABCD'[n % 4]))
kisi[4]['no'] = ''  # numarayı boş bırakmış: isimden bulunur
kisi[7]['no'] = '99999'; kisi[7]['ad'] = 'XYZ'  # kimse değil: hoca sonra seçer
(C / 'kisi.json').write_text(json.dumps(kisi)); subprocess.run([os.environ.get('CV_PYTHON', str(Path.home() / 'miniconda3/envs/genel/bin/python')), KOK / 'test' / 'pronet_uret.py', C, C / 'kisi.json', SN], check=True); dogru = json.loads((C / 'dogru.json').read_text())
sunucu = Sunucu(); _, url = sunucu.kopya('t'); konsol, ag, pen = [], [], []
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, executable_path=sorted(Path.home().glob('.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell'))[-1], args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={C / "k.mjpeg"}'])
    ctx = b.new_context(locale='tr-TR', viewport={'width': 412, 'height': 900}, device_scale_factor=2, is_mobile=True, has_touch=True, permissions=['camera']); ctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}" + (f"\nObject.defineProperty(navigator, 'hardwareConcurrency', {{ get: () => {os.environ['CEKIRDEK']} }});" if os.environ.get('CEKIRDEK') else ''))
    pg = ctx.new_page(); sayfa_izle(pg, konsol, ag, pen); pg.goto(url); pg.reload(); pg.wait_for_selector('html[data-hazir]')
    pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pg.click(T('pencere-tamam')); pg.click(T('sekme-tara')); pg.click(T('kamera-ac')); t0 = time.time(); g = []
    while time.time() - t0 < float(SN) * 12 + 6:  # bir tur
        g.append((round(time.time() - t0, 1), pg.locator(T('sayac')).inner_text() if pg.locator(T('sayac')).count() else '')); pg.wait_for_timeout(500)
        if len(g) in (8, 16): pg.screenshot(path=C / f'an{len(g)}.png')
    print(' | '.join(f'{a}: {b}' for a, b in g[::2])); print('bir turda', g[-1])
    k('numarası da ismi de okunmayan kâğıt için hangi sınav olduğu soruldu', pg.locator(T('sinav-sor')).count() == 1); pg.locator(T('sinav-sor')).get_by_text('TYT').click()
    pg.wait_for_timeout(int(float(SN) * 12000)); n = pg.evaluate('NSR.veri().oturumlar[0].optik'); print('ikinci turun sonunda', pg.locator(T('sayac')).inner_text())
    iyi = [i for i, o in enumerate(og[:12]) if n.get(o['no'], {}).get('c') == dogru[i]]; bek = [i for i in range(12) if i != 7]
    k('hızla değişen 11 kâğıt dokunmadan ve hatasız okundu', iyi == bek, [(i, og[i]['no'] in n, [sum(x != y for x, y in zip(a, b)) for a, b in zip(n.get(og[i]['no'], {}).get('c', ['', '', '', '']), dogru[i])]) for i in bek if i not in iyi])
    k('T.C., sınıf, şube, alan ve kitapçık da okundu', all(n[og[i]['no']]['b'] == dict(tc=kisi[i]['tc'], sinif=kisi[i]['sinif'], sube=kisi[i]['sube'], alan=kisi[i]['alan'], oturum='', grup='') and n[og[i]['no']]['k'] == kisi[i]['kitapcik'] for i in iyi), [(kisi[i], n[og[i]['no']].get('b')) for i in iyi][:2])
    pg.screenshot(path=C / 'kamera.png'); pg.click(T('kamera-kapat')); pg.wait_for_timeout(1500)
    k('aynı kâğıt ikinci kez listeye girmedi, sahipsiz kâğıt ayrı duruyor', pg.locator(T('tarama')).count() == 12 and pg.locator(T('tarama')).filter(has_text='Kimin').count() == 1, pg.locator(T('tarama')).count()); pg.screenshot(path=C / 'liste.png', full_page=True)
    pg.click(T('eksik-ac')); pg.wait_for_selector(T('eksik')); pg.screenshot(path=C / 'eksik.png', full_page=False); e = pg.locator(T('eksik-satir')).evaluate_all('l => l.map((x) => x.dataset.no)'); hep = {a['no'] for a in at} | {a['no'] for a in ot['yerlesim'].get('acikta', [])}
    k('eksik yoklaması optiği olmayanların hepsini gösteriyor', set(e) == hep - set(n), (len(e), len(hep), len(n)))
    pg.click(T('sahip-kucuk')); pg.wait_for_selector(T('sahip-resim') + ' img'); pg.fill(T('sahip-ara'), og[7]['no']); pg.screenshot(path=C / 'sahip.png'); k('sahipsiz kâğıdın resmi görünüyor, öğrenci aranabiliyor', pg.evaluate("document.querySelector('[data-test=sahip-resim] img').naturalWidth") > 600 and pg.locator('.sahip-aday').first.get_attribute('data-no') == og[7]['no'])
    pg.locator('.sahip-aday').first.click(); pg.wait_for_selector(T('sahip'), state='detached'); pg.wait_for_timeout(200); n = pg.evaluate('NSR.veri().oturumlar[0].optik'); k('sahipsiz kâğıt seçilen öğrenciye yazıldı', n.get(og[7]['no'], {}).get('c') == dogru[7])
    pg.locator(f'{T("eksik-satir")}[data-no="{og[12]["no"]}"] {T("eksik-girmedi")}').click(); k('eksik öğrenci "girmedi" yapıldı', pg.evaluate('(no) => Katilim.liste(NSR.veri(), NSR.veri().oturumlar[0]).find((x) => x.no === no).durum', og[12]['no']) == 'girmedi')
    k('telefonda yatay taşma yok', pg.evaluate('document.documentElement.scrollWidth <= innerWidth')); b.close()
k('konsol hatası yok', not konsol, konsol[:3]); k('alert yok, ağ yalnız yerel', not pen and not ag, (pen, ag)); sunucu.kapat(); print('Çıktılar:', C); sys.exit(0 if raporla({'t': S.liste}) else 1)
