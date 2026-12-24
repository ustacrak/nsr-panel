#!/usr/bin/env python
"""Cihazlar arası eşitleme uçtan uca: telefon (merkez), iki bilgisayar, ikinci telefon. Java tarafı uygulamadaki dosyanın aynısı.
  python test/ag.py [çıktı]"""
import json, subprocess, sys, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright
from ortak import BASLANGIC_JS, KOK, Sonuclar, Sunucu, raporla, sayfa_izle, tarayici_baslat
from ag_ortak import KOPRU_JS, Kopru
C = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(prefix='nsr-ag-c-')); C.mkdir(parents=True, exist_ok=True)
T = lambda a: f'[data-test={a}]'; S = Sonuclar('ag'); k = S.kontrol; YOK = "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}"
subprocess.run(['node', KOK / 'test' / 'kagit-uret.mjs', C / 'okul.json'], check=True, stdout=subprocess.DEVNULL); okul = json.loads((C / 'okul.json').read_text())
sunucu, kopru = Sunucu(), Kopru(); konsol, ag, pen = [], [], []
def bekle(pg, js, arg=None, sn=12):
    t = time.time()
    while time.time() - t < sn:
        if pg.evaluate(js, arg): return round(time.time() - t, 2)
        pg.wait_for_timeout(60)
    return None
OZ = '() => Esit.ozet([...Esit.duz(NSR.veri())].sort((a, b) => (a[0] < b[0] ? -1 : 1)))'
with sync_playwright() as p:
    b = tarayici_baslat(p)
    def cihaz(ad, tel=False):
        ctx = b.new_context(locale='tr-TR', viewport={'width': 412, 'height': 900} if tel else {'width': 1100, 'height': 800}, is_mobile=tel, has_touch=tel)
        ctx.add_init_script(BASLANGIC_JS + YOK + (f"\nwindow.__telAd = '{ad}';" + KOPRU_JS if tel else '')); pg = ctx.new_page(); sayfa_izle(pg, konsol, ag, pen)
        pg.goto(sunucu.kopya(ad)[1]); pg.reload(); pg.wait_for_selector('html[data-hazir]'); return pg
    def esles(pg, kod): pg.click(T('sekme-ayarlar')); pg.click(T('cihazlar-ac')); pg.fill(T('ag-kod'), kod); pg.click(T('ag-baglan'))
    def ayni(*l, sn=12):
        t = time.time()
        while time.time() - t < sn:
            if len({x.evaluate(OZ) for x in l}) == 1: return True
            l[0].wait_for_timeout(80)
        return False
    tel = cihaz('tel1', True); pc = cihaz('pc1')
    pc.click(T('sekme-ayarlar')); pc.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pc.click(T('pencere-tamam')); pc.wait_for_timeout(200)
    k('eşitleme açılmadan üst çubukta cihaz yazısı yok', not pc.locator(T('ag-durum')).is_visible())
    tel.click(T('sekme-ayarlar')); tel.click(T('cihazlar-ac')); tel.click(T('ag-ac')); tel.wait_for_selector(T('ag-kod-goster')); kod = tel.inner_text(T('ag-kod-goster')); tel.screenshot(path=C / 'telefon-kod.png', full_page=True)
    pc.click(T('sekme-ayarlar')); pc.click(T('cihazlar-ac')); pc.screenshot(path=C / 'pc-bos.png')
    kotu = kod[:-1] + ('A' if kod[-1] != 'A' else 'B'); esles(pc, kotu); pc.wait_for_selector(T('ag-hata')); k('yanlış kodla bağlanılmıyor', 'Kod yanlış' in pc.inner_text(T('ag-hata')) and not pc.evaluate('Ag.durum().acik'), pc.inner_text(T('ag-hata')))
    pc.fill(T('ag-kod'), kod.lower()); pc.click(T('ag-baglan')); s = bekle(tel, 'NSR.veri().ogrenciler.length > 50'); k('bilgisayardaki kayıt telefona kendiliğinden geçti', s is not None and ayni(tel, pc), s); print('ilk eşitleme', s, 'sn', len(okul['ogrenciler']), 'öğrenci')
    k('iki tarafta da bağlı görünüyor', bekle(pc, "document.querySelector('[data-test=ag-durum]').textContent === '1 cihaz bağlı'") is not None and tel.inner_text(T('ag-durum')) == '1 cihaz bağlı', (pc.inner_text(T('ag-durum')), tel.inner_text(T('ag-durum'))))
    k('telefonun ekranı açık tutuluyor', tel.evaluate('window.__ekran') is True); pc.wait_for_timeout(200); pc.screenshot(path=C / 'pc-bagli.png'); tel.screenshot(path=C / 'telefon-bagli.png', full_page=True)
    # canlı değişiklik iki yöne
    pc.click(T('sekme-ayarlar')); pc.fill(T('okul-ad'), 'Yeni Ad Lisesi'); s = bekle(tel, "NSR.veri().okul === 'Yeni Ad Lisesi'", sn=5); k('bilgisayardaki değişiklik telefonda', s is not None, s); print('değişikliğin geçmesi', s, 'sn')
    ot = okul['oturumlar'][0]; no = ot['yerlesim']['atamalar'][0]['no']; tel.evaluate("(no) => { const o = NSR.veri().oturumlar[0]; o.optik = o.optik || {}; o.optik[no] = { sinavId: o.sinavlar[0].id, k: 'A', c: ['ABCDE'], s: 0, z: 'x' }; NSR.degisti(); }", no)
    k('telefonda okunan optik bilgisayarda', bekle(pc, '(no) => !!(NSR.veri().oturumlar[0].optik || {})[no]', no, 5) is not None)
    # ikinci bilgisayar, dolu: birleştir
    pc2 = cihaz('pc2'); pc2.evaluate("() => { const v = NSR.veri(); v.okul = 'Öbür'; v.ogrenciler.push({ no: '77777', ad: 'Uydurma Kişi', sube: '9/A', sabit: null }); NSR.degisti(); }"); pc2.wait_for_timeout(150)
    if not tel.locator(T('ag-kod-goster')).count(): tel.click(T('ag-yeni'))
    esles(pc2, tel.inner_text(T('ag-kod-goster'))); pc2.wait_for_selector(T('ag-bir-pencere')); pc2.screenshot(path=C / 'pc2-birlestir.png'); pc2.click(T('pencere-tamam'))
    k('üçüncü cihaz birleşti: iki kayıt da herkeste', ayni(tel, pc, pc2) and pc.evaluate("NSR.veri().ogrenciler.some((x) => x.no === '77777') && NSR.veri().okul === 'Yeni Ad Lisesi'"), pc2.evaluate('NSR.veri().okul'))
    k('bilgisayar öbür bilgisayarı da görüyor', bekle(pc, "Ag.durum().n === 2") is not None)
    # yazarken bölünmez
    pc.click(T('sekme-ogrenciler')); pc.click(T('sekme-ayarlar')); pc.focus(T('okul-ad')); pc.keyboard.press('End'); pc.keyboard.type(' A'); pc2.evaluate("() => { NSR.veri().dersler[0].sure = 44; NSR.degisti(); }"); bekle(pc, 'NSR.veri().dersler[0].sure === 44', sn=5); pc.keyboard.type('BC'); pc.wait_for_timeout(500)
    k('yazarken gelen değişiklik kutuyu bölmüyor', pc.input_value(T('okul-ad')) == 'Yeni Ad Lisesi ABC' and ayni(tel, pc, pc2), pc.input_value(T('okul-ad')))
    # silme + geri al, bu arada başka cihazdan optik gelir
    pc.click(T('sekme-sinavlar')); n0 = pc.evaluate('NSR.veri().oturumlar.length'); pc.locator(T('oturum-sil')).first.click(); k('silinen sınav telefonda da silindi', bekle(tel, '(n) => NSR.veri().oturumlar.length === n - 1', n0, 5) is not None)
    pc2.evaluate("() => { NSR.veri().ogrenciler.push({ no: '88888', ad: 'Arada Gelen', sube: '9/B', sabit: null }); NSR.degisti(); }"); bekle(pc, "NSR.veri().ogrenciler.some((x) => x.no === '88888')", sn=5); pc.click(T('toast-eylem'))
    k('geri al sınavı optiğiyle geri getirdi, arada gelen öğrenci kaldı', bekle(tel, '([n, no]) => NSR.veri().oturumlar.length === n && NSR.veri().oturumlar.some((o) => (o.optik || {})[no])', [n0, no], 5) is not None and pc.evaluate("NSR.veri().ogrenciler.some((x) => x.no === '88888')") and ayni(tel, pc, pc2))
    # kopma: telefon kapanır, iki taraf da çalışır, açılınca birleşir
    tel_url = tel.url.split('#')[0]; tel.goto('about:blank'); k('telefon kapanınca bilgisayar bunu gösteriyor', bekle(pc, '!Ag.durum().bagli', sn=8) is not None and 'değil' in pc.inner_text(T('ag-durum')), pc.inner_text(T('ag-durum')))
    pc.evaluate("(no) => { const o = NSR.veri().oturumlar.find((o) => (o.optik || {})[no]); delete o.optik[no]; NSR.veri().okul = 'Kopukken'; NSR.degisti(); }", no); pc2.evaluate("() => { NSR.veri().ogrenciler.push({ no: '99999', ad: 'Kopukken Gelen', sube: '9/C', sabit: null }); NSR.degisti(); }"); pc.wait_for_timeout(500)
    tel.goto(tel_url); tel.wait_for_selector('html[data-hazir]'); s = bekle(pc, 'Ag.durum().bagli', sn=30)
    k('telefon açılınca kendiliğinden bağlandı, kopukken yapılanlar birleşti', s is not None and ayni(tel, pc, pc2, sn=25) and tel.evaluate("(no) => NSR.veri().okul === 'Kopukken' && NSR.veri().ogrenciler.some((x) => x.no === '99999') && !NSR.veri().oturumlar.some((o) => (o.optik || {})[no])", no), s); print('yeniden bağlanma', s, 'sn')
    pc.reload(); pc.wait_for_selector('html[data-hazir]'); k('sayfa yenilenince yeniden bağlanıyor, kayıt duruyor', bekle(pc, 'Ag.durum().bagli', sn=8) is not None and ayni(tel, pc, pc2))
    # ikinci telefon istemci olur
    tel.click(T('sekme-ayarlar')); tel.click(T('cihazlar-ac')); tel.click(T('ag-yeni')); tel2 = cihaz('tel2', True); tel2.click(T('sekme-ayarlar')); tel2.click(T('cihazlar-ac')); tel2.screenshot(path=C / 'telefon-bos.png', full_page=True); tel2.fill(T('ag-kod'), tel.inner_text(T('ag-kod-goster'))); tel2.click(T('ag-baglan'))
    k('ikinci telefon da bağlandı ve aynı kayda ulaştı', bekle(tel2, 'Ag.durum().bagli', sn=8) is not None and ayni(tel, pc, pc2, tel2))
    k('ağdan geçen veri şifreli', tel.evaluate("""async () => { let g = false; const f = NSRMobil.agGonder; NSRMobil.agGonder = (c, b) => { if (atob(b).includes('GIZLIAD')) g = true; return f(c, b); }; NSR.veri().okul = 'GIZLIAD'; NSR.degisti(); await new Promise((c) => setTimeout(c, 700)); NSRMobil.agGonder = f; return !g; }""") and bekle(pc, "NSR.veri().okul === 'GIZLIAD'", sn=4) is not None)
    # iki sekme
    s2 = pc.context.new_page(); sayfa_izle(s2, konsol, ag, pen); s2.goto(pc.url.split('#')[0]); s2.wait_for_selector('html[data-hazir]'); k('ikinci sekme bağlantıyı alıyor, ilki bırakıyor', bekle(s2, 'Ag.durum().bagli', sn=8) is not None and bekle(pc, "!Ag.durum().bagli", sn=5) is not None); s2.close(); pc.reload(); pc.wait_for_selector('html[data-hazir]')
    # ayrılma ve sıfırlama
    pc2.click(T('sekme-ayarlar')); pc2.click(T('cihazlar-ac')); pc2.click(T('ag-ayril')); pc2.click(T('pencere-tamam')); pc2.wait_for_timeout(300); k('ayrılan cihazın kaydı yerinde, bağlantısı yok', pc2.evaluate("!Ag.durum().acik && NSR.veri().ogrenciler.length > 50") and not pc2.locator(T('ag-durum')).is_visible())
    for g, a in ((tel, 'telefon'), (pc, 'pc')): k(f'yatay taşma yok ({a})', g.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    b.close()
k('konsol hatası yok', not konsol, konsol[:4]); k('alert yok, dış ağ yok', not pen and not ag, (pen, ag)); kopru.kapat(); sunucu.kapat(); print('Çıktılar:', C); sys.exit(0 if raporla({'ag': S.liste}) else 1)
