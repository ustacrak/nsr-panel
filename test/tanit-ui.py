#!/usr/bin/env python
"""Yayınevi formu uçtan uca: dolu bir formu sihirbazla tanıt → sonrakiler dosyadan ve kameradan kendiliğinden okunsun.
  python test/tanit-ui.py [çıktı]     (playwright, ffmpeg; CV_PYTHON: opencv'li python)
"""
import json, os, subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from ortak import BASLANGIC_JS, KOK, Sonuclar, Sunucu, raporla, sayfa_izle, tarayici_baslat
C = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(prefix='nsr-tanit-')); C.mkdir(parents=True, exist_ok=True)
T = lambda a: f'[data-test={a}]'; S = Sonuclar('tanit'); k = S.kontrol
subprocess.run(['node', KOK / 'test' / 'kagit-uret.mjs', C / 'okul.json'], check=True)
okul = json.loads((C / 'okul.json').read_text()); og = [okul['ogrenciler'][i] for i in (3, 77, 205, 333, 410, 521, 599)]
yaz = [dict(no=o['no'], ad=o['ad']) for o in og]; yaz[3]['no'] = '9999'  # numarasını yanlış kodlamış: isimden bulunmalı
(C / 'og.json').write_text(json.dumps(yaz)); subprocess.run([os.environ.get('CV_PYTHON', str(Path.home() / 'miniconda3/envs/genel/bin/python')), KOK / 'test' / 'form_uret.py', C, C / 'og.json'], check=True, cwd=KOK / 'test')
dogru = json.loads((C / 'dogru.json').read_text()); alan = json.loads((C / 'alan.json').read_text())
sunucu = Sunucu(); _, url = sunucu.kopya('t'); konsol, ag, pen = [], [], []
tekil = sum(o['ad'] == og[3]['ad'] for o in okul['ogrenciler']) == 1


def ac(b, **ek):
    ctx = b.new_context(locale='tr-TR', **ek); ctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}")
    pg = ctx.new_page(); sayfa_izle(pg, konsol, ag, pen); pg.goto(url); pg.reload(); pg.wait_for_selector('html[data-hazir]'); return pg


def tanit(pg):  # kutuları çizerek
    sira = {a['ad']: a for a in alan}
    for ad in ('no', 'ad', 'k', 'Türkçe', 'Sosyal', 'Matematik', 'Fen'):
        a = sira[ad]; pg.wait_for_function("document.querySelector('#form-tuval') && document.querySelector('#form-tuval').width > 400"); pg.locator(T('form-tuval')).scroll_into_view_if_needed(); pg.wait_for_timeout(60)
        r = pg.evaluate("() => { const b = document.querySelector('#form-tuval').getBoundingClientRect(); return [b.x, b.y, b.width, b.height]; }"); x, y, w, h = a['k']
        ux, uy = r[0] + x * r[2], r[1] + y * r[3]
        # pencerenin dışında kalan uçlar için olayları doğrudan ver (gerçekte kullanıcı kaydırır)
        pg.evaluate("""([a, b, c, d]) => { const g = document.querySelector('#form-tuval'), o = (t, x, y) => g.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, bubbles: true, pointerId: 1 })); o('pointerdown', a, b); o('pointermove', (a + c) / 2, (b + d) / 2); o('pointermove', c, d); o('pointerup', c, d); }""", [ux, uy, ux + w * r[2], uy + h * r[3]])
        pg.wait_for_selector(T('tanit-kabul')); bek = a['bek']; say = lambda: [int(pg.input_value(T('say-satir'))), int(pg.input_value(T('say-sutun')))]
        if say() != bek:
            for z, t in enumerate(('say-satir', 'say-sutun')):
                if say()[z] != bek[z]: pg.fill(T(t), str(bek[z])); pg.press(T(t), 'Tab'); pg.wait_for_timeout(150)
            print('   sayı elle düzeltildi:', ad)
        if ad == 'no': pg.select_option(T('ilk-rakam'), '1')
        if a['tur'] == 'cevap': pg.fill(T('ders-adi'), ad)
        if ad == 'Sosyal': pg.screenshot(path=C / 'tanit.png')
        pg.click(T('tanit-kabul'))
    pg.click(T('tanit-bitti')); pg.wait_for_selector(T('tanit-sonuc'))


oku = lambda pg: pg.evaluate("NSR.veri().oturumlar[0].optik || {}")
dogru_mu = lambda op, i: op.get(og[i]['no'], {}).get('c') == dogru[i]['c'] and op[og[i]['no']]['k'] == dogru[i]['k']
with sync_playwright() as p:
    b = tarayici_baslat(p); pg = ac(b, viewport={'width': 1366, 'height': 950})
    pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pg.click(T('pencere-tamam'))
    pg.click(T('sekme-tara')); pg.select_option(T('tara-hedef'), 'tytoturum|stt'); pg.set_input_files(T('tarama-dosya'), str(C / 'f0.jpg'))
    pg.wait_for_selector(T('sayfa-tanit')); k('tanınmayan form "tanıt" düğmesiyle geldi', 'henüz tanıtılmadı' in pg.inner_text(T('tarama'))); pg.click(T('sayfa-tanit'))
    k('ilk soru numara', 'numarası nerede' in pg.inner_text(T('tanit-soru'))); tanit(pg)
    s = pg.inner_text(T('tanit-sonuc')); k('son adımda okuduğunu gösteriyor (numara, isim)', og[0]['no'] in s and og[0]['ad'].replace('i', 'İ').upper() in s, s[:200]); pg.screenshot(path=C / 'tanit-son.png')
    pg.fill(T('form-adi'), 'Deneme Yayınları TYT'); pg.click(T('tanit-kaydet')); pg.wait_for_selector(T('tarama')); pg.wait_for_timeout(1500)
    k('tanıtılan ilk form da öğrenciye yazıldı', dogru_mu(oku(pg), 0), oku(pg))
    pg.set_input_files(T('tarama-dosya'), [str(C / f'f{i}.jpg') for i in (1, 2, 3)]); expect(pg.locator(T('tarama'))).to_have_count(4, timeout=40000); op = oku(pg); pg.screenshot(path=C / 'liste.png', full_page=True)
    k('sonraki formlar doğru okundu (biri ters fotoğraf)', dogru_mu(op, 1) and dogru_mu(op, 2), [x for x in (1, 2) if not dogru_mu(op, x)])
    k('numarası yanlış kodlanan öğrenci isimden bulundu', dogru_mu(op, 3) and 'isimden bulundu' in pg.inner_text(T('tara')) if tekil else 'Kimin' in pg.inner_text(T('tara')), pg.inner_text(T('tara'))[:500])
    k('Okulizyon formunun bölümleri bu formdan geldi', pg.evaluate("NSR.veri().oturumlar[0].sinavlar[0].form.bolumler.map((b) => b.ad + b.soru).join()") == 'Türkçe40,Sosyal25,Matematik40,Fen20')
    veri = pg.evaluate('JSON.stringify(NSR.veri())'); (C / 'okul2.json').write_text(veri); k('form tanımı küçük (< 400 KB)', len(json.dumps(json.loads(veri)['sablonlar'])) < 400_000, len(json.dumps(json.loads(veri)['sablonlar'])))
    b.close()
    # kamera: art arda üç form, her biri 4 sn
    for n, i in enumerate((4, 5, 6)): subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-i', C / f'f{i}.jpg', '-t', '4', '-r', '8', '-vf', 'scale=1440:1920,format=yuvj420p', '-q:v', '4', C / f'k{n}.mjpeg'], check=True)
    (C / 'k.mjpeg').write_bytes(b''.join((C / f'k{n}.mjpeg').read_bytes() for n in range(3)))
    b = p.chromium.launch(headless=True, executable_path=sorted(Path.home().glob('.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell'))[-1], args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={C / "k.mjpeg"}'])
    pg = ac(b, viewport={'width': 412, 'height': 900}, device_scale_factor=2, is_mobile=True, has_touch=True, permissions=['camera'])
    pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'okul2.json')); pg.click(T('pencere-tamam')); pg.click(T('sekme-tara')); pg.select_option(T('tara-hedef'), 'tytoturum|stt'); pg.click(T('kamera-ac'))
    expect(pg.locator(T('tarama'))).to_have_count(3, timeout=40000); op = oku(pg); pg.screenshot(path=C / 'kamera.png')
    k('formun üstünde tik/uyarı durumu görüldü', pg.wait_for_function("['tamam', 'uyari'].includes(document.querySelector('.kamera-ustu').dataset.durum)", timeout=8000)); pg.screenshot(path=C / 'tik.png')
    k('kamera: üç form peş peşe, dokunmadan ve doğru okundu', all(dogru_mu(op, i) for i in (4, 5, 6)), [i for i in (4, 5, 6) if not dogru_mu(op, i)])
    k('telefonda yatay taşma yok', pg.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    b.close()
k('konsol hatası yok', not konsol, konsol[:3]); k('alert yok, ağ yalnız yerel', not pen and not ag, (pen, ag)); sunucu.kapat(); print('Çıktılar:', C); sys.exit(0 if raporla({'t': S.liste}) else 1)
