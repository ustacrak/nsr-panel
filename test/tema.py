#!/usr/bin/env python
"""Açık / koyu tema: seçim, kalıcılık, cihazı izleme, depo kapalıyken çalışma, kâğıdın iki temada aynı basılması.
  node derle.mjs && python test/tema.py
"""
import subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from ortak import BASLANGIC_JS, KOK, Sonuclar, Sunucu, TESLIM, raporla, sayfa_izle, tarayici_baslat
C = Path(tempfile.mkdtemp(prefix='nsr-tema-')); T = lambda a: f'[data-test={a}]'; S = Sonuclar('tema'); k = S.kontrol
subprocess.run(['node', KOK / 'test' / 'kagit-uret.mjs', C / 'okul.json'], check=True)
sunucu = Sunucu(); _, url = sunucu.kopya('t'); konsol, ag, pen = [], [], []
YOK = "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}"  # klasörsüz
tema = lambda pg: pg.evaluate("[document.documentElement.dataset.tema, document.querySelector('meta[name=theme-color]').content, getComputedStyle(document.documentElement).getPropertyValue('--bant').trim()]")


def kagitlar(pg):  # beş tasarımda kroki + şube listesi + optik → sayfa görüntüleri
    r = []
    for ts in ('sade', 'sinif', 'lacivert', 'defter', 'kontrast'):
        pg.evaluate("(t) => { NSR.veri().tasarim = t; NSR.ciz(); }", ts)
        for tur in ('kroki', 'sube') + (('optik',) if ts == 'sade' else ()):
            pg.click(T('yazdir')); pg.click(T('yazdir-' + tur))
            if tur == 'optik': pg.select_option(T('optik-salon'), index=1); pg.click(T('pencere-tamam'))
            pg.wait_for_function("document.querySelector('#yazdir .sayfa')"); y = C / 'k.pdf'; pg.pdf(path=y, prefer_css_page_size=True)
            r.append(subprocess.run(['pdftoppm', '-r', '60', '-l', '3', y], capture_output=True, check=True).stdout); pg.evaluate("window.dispatchEvent(new Event('afterprint'))")
    return r


with sync_playwright() as p:
    b = tarayici_baslat(p); ctx = b.new_context(viewport={'width': 1366, 'height': 900}, locale='tr-TR', color_scheme='light'); ctx.add_init_script(BASLANGIC_JS + YOK)
    pg = ctx.new_page(); sayfa_izle(pg, konsol, ag, pen); pg.goto(url); pg.reload(); pg.wait_for_selector('html[data-hazir]')
    a = tema(pg); k('varsayılan cihazla aynı: açık', a[0] == 'acik' and a[1] == a[2], a)
    pg.emulate_media(color_scheme='dark'); pg.wait_for_timeout(300); a = tema(pg); k('cihaz koyuya geçince panel de geçer', a[0] == 'koyu' and a[1] == a[2], a); pg.emulate_media(color_scheme='light')
    pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pg.click(T('pencere-tamam')); pg.click(T('sekme-ayarlar'))
    onceki = pg.evaluate('JSON.stringify(NSR.veri())'); pg.click(T('tema-koyu')); k('Koyu seçilince hemen uygulanır', tema(pg)[0] == 'koyu' and pg.get_attribute(T('tema-koyu'), 'aria-pressed') == 'true')
    k('seçim sınav kaydına girmez', pg.evaluate('JSON.stringify(NSR.veri())') == onceki)
    pg.add_init_script("new MutationObserver(() => { if (document.body && !window.__ilk) window.__ilk = document.documentElement.dataset.tema || 'yok'; }).observe(document, { childList: true, subtree: true })")
    pg.reload(); pg.wait_for_selector('html[data-hazir]'); k('yenileyince kalır, gövde çizilmeden önce hazır (parlama yok)', tema(pg)[0] == 'koyu' and pg.evaluate('window.__ilk') == 'koyu', pg.evaluate('window.__ilk'))
    pg.evaluate("location.hash = '#/sonuc/tytoturum'"); pg.wait_for_selector(T('yazdir')); koyu = kagitlar(pg)
    pg.click(T('sekme-ayarlar')); pg.click(T('tema-acik')); pg.evaluate("location.hash = '#/sonuc/tytoturum'"); pg.wait_for_selector(T('yazdir')); acik = kagitlar(pg)
    k('kâğıtlar iki temada birebir aynı basılır (11 çıktı)', len(acik) == 11 and acik == koyu, [i for i, (x, y) in enumerate(zip(acik, koyu)) if x != y])
    k('kâğıt zemini beyaz', all(x[x.index(b'255\n') + 4:][:3] == b'\xff\xff\xff' for x in koyu))
    # localStorage kapalı + file://
    c2 = b.new_context(color_scheme='dark', locale='tr-TR'); c2.add_init_script("Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('kapalı', 'SecurityError'); } })")
    p2 = c2.new_page(); hata = []; p2.on('pageerror', lambda e: hata.append(str(e))); p2.goto((TESLIM / 'NSR Panel.html').as_uri()); p2.wait_for_selector('html[data-hazir]')
    if p2.locator(T('kapi-atla')).count(): p2.click(T('kapi-atla'))
    ilk = tema(p2)[0]; p2.click(T('sekme-ayarlar')); p2.click(T('tema-acik')); k('file:// ve depo kapalıyken de çalışır', ilk == 'koyu' and tema(p2)[0] == 'acik' and not hata, (ilk, hata))
    b.close()
k('konsol hatası yok', not konsol, konsol[:3]); sunucu.kapat(); sys.exit(0 if raporla({'t': S.liste}) else 1)
