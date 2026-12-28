#!/usr/bin/env python
"""Öneri/sorun kutusu uçtan uca: panelden gönder → inceleme sayfasında gör → yanıtla/onayla → panelde durum değişti.
Zararsız metin (<script>, <img onerror>), alıcı kapısından inceleme yolları yok, CSRF reddi, çevrimdışı taslak, form onayı → formlar.mjs al,
telefon haberi (genel içerik, birleşir, başarısızlık isteği etkilemez). Gerçek öğrenci verisi yok.
  node derle.mjs && python test/bildirim.py [çıktı klasörü]     (playwright, node)
"""
import base64, json, os, subprocess, sys, tempfile, threading, time, urllib.error, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright
from ortak import BASLANGIC_JS, KOK, Sonuclar, Sunucu, raporla, sayfa_izle, tarayici_baslat
C = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(prefix='nsr-bildirim-')); C.mkdir(parents=True, exist_ok=True)
T = lambda a: f'[data-test={a}]'; S = Sonuclar('bildirim'); k = S.kontrol; V = Path(tempfile.mkdtemp(prefix='nsr-bildirim-veri-')); F = Path(tempfile.mkdtemp(prefix='nsr-bildirim-form-'))
KAPI, YKAPI, KAPI2, NKAPI = 18281, 18282, 18283, 18284; U = f'http://127.0.0.1:{KAPI}/'; Y = f'http://127.0.0.1:{YKAPI}'
XSS = '<script>window.__x=1</script><img src=x onerror="window.__x=1"> "tırnak" &amp;'


# ---- sahte ntfy: gelen gövdeleri toplar ----
haberler = []
class Ntfy(BaseHTTPRequestHandler):
    def do_POST(self): haberler.append(self.rfile.read(int(self.headers.get('Content-Length', 0))).decode()); self.send_response(200); self.end_headers()
    def log_message(self, *a): pass
ntfy = HTTPServer(('127.0.0.1', NKAPI), Ntfy); threading.Thread(target=ntfy.serve_forever, daemon=True).start()


def baslat(dosya, **ek): p = subprocess.Popen([sys.executable, KOK / 'yayin/katki' / dosya], env=dict(os.environ, KATKI_KLASOR=str(V), KATKI_DINLE='127.0.0.1', YONETIM_DINLE='127.0.0.1', **ek)); time.sleep(.7); return p


alici = baslat('sunucu.py', KATKI_KAPI=str(KAPI), KATKI_IP_SAAT='1000', KATKI_DURUM_SAAT='1000', KATKI_BILDIR=f'http://127.0.0.1:{NKAPI}/gizli-konu', KATKI_BILDIR_BEKLE='1')
yonetim = baslat('yonetim.py', YONETIM_KAPI=str(YKAPI))
sunucu = Sunucu(); _, url = sunucu.kopya('t'); konsol, ag, pen = [], [], []; adres = [U]


def ist(yol, veri=None, taban=U, **baslik):  # → (kod, gövde baytları)
    r = urllib.request.Request(taban + yol, data=(veri if isinstance(veri, bytes) else json.dumps(veri).encode()) if veri is not None else None, headers=baslik)
    try:
        with urllib.request.urlopen(r, timeout=10) as y: return y.status, y.read()
    except urllib.error.HTTPError as e: return e.code, e.read()
    except urllib.error.URLError: return 0, b''


def bildirim(metin='deneme', **ek): return dict({'bicim': 1, 'tur': 'bildirim', 'cins': 'sorun', 'metin': metin}, **ek)
def yazi(pg, kok): return pg.evaluate("(s) => document.querySelector(s).innerText", kok)


def panel(b, **ek):
    ctx = b.new_context(locale='tr-TR', permissions=['local-network-access'], **ek); ctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}")
    def adresli(r): y = r.fetch(); r.fulfill(response=y, body=y.text().replace('name="nsr-katki" content=""', f'name="nsr-katki" content="{adres[0]}"') if adres[0] else y.text())
    ctx.route(url, adresli); pg = ctx.new_page(); sayfa_izle(pg, konsol, ag, pen); pg.goto(url); pg.reload(); pg.wait_for_selector('html[data-hazir]'); pg.click(T('sekme-ayarlar')); return pg


try:
    # ---------- alıcı: şema, sınırlar, durum ----------
    k('katı şema: kötü istekler 400/413', [ist('', bildirim('x' * 5, bos=1))[0], ist('', bildirim(cins='baska'))[0], ist('', bildirim(''))[0], ist('', bildirim('ab'))[0], ist('', bildirim(metin=5))[0], ist('', bildirim('abc', surum='<b>'))[0], ist('', bildirim('abc', tarayici='x;y'))[0]] == [400] * 7
      and ist('', bildirim('a' * 13000))[0] == 413, '')
    kod, g = ist('', bildirim('Denetim \x00\x07 karakteri \u202e ve\r\nsatır\n\n\n\nsonu', cins='oneri', iletisim='a\nb', surum='1.8.0', tarayici='Chrome 126, Linux'))
    kod0 = json.loads(g).get('kod', ''); kl = list(V.glob('bildirim_*_' + kod0)); j = json.loads((kl[0] / 'bildirim.json').read_text()) if kl else {}
    k('geçerli bildirim yazıldı, kod 16 harf, denetim karakteri temizlendi', kod == 200 and len(kod0) == 16 and j.get('metin') == 'Denetim    karakteri   ve\nsatır\n\nsonu' and j.get('iletisim') == 'a b', (kod, j))
    d = json.loads(ist('?durum', {'bicim': 1, 'tur': 'durum', 'kodlar': [kod0, 'A' * 16]})[1])['durumlar']
    k('durum: yalnız durum+yanıt döner, metin dönmez; bilinmeyen kod "yok"', d[kod0] == {'d': 'bekliyor', 'y': ''} and d['A' * 16] == {'d': 'yok'} and 'satır' not in json.dumps(d), d)
    k('durum: kötü kod listesi 400', [ist('?durum', {'bicim': 1, 'tur': 'durum', 'kodlar': x})[0] for x in (['kisa'], [], 'x', ['A' * 16] * 21, [5])] == [400] * 5)
    a2 = baslat('sunucu.py', KATKI_KAPI=str(KAPI2), KATKI_DURUM_SAAT='3', KATKI_BILDIR='http://127.0.0.1:1/olu', KATKI_BILDIR_BEKLE='0'); U2 = f'http://127.0.0.1:{KAPI2}/'
    t0 = time.time(); s2 = ist('', bildirim('ntfy kapalıyken'), U2)[0]; dt = time.time() - t0; time.sleep(.5)
    k('ntfy ulaşılamazsa gönderim etkilenmez, istek bekletilmez', s2 == 200 and dt < 2, (s2, dt))
    k('durum sorgusunun kendi hız sınırı', [ist('?durum', {'bicim': 1, 'tur': 'durum', 'kodlar': ['A' * 16]}, U2)[0] for _ in range(5)] == [200, 200, 200, 429, 429]); a2.kill()
    haberler.clear(); a = [ist('', bildirim(f'birleşir {i}', cins=('sorun', 'oneri', 'sorun')[i]))[0] for i in range(3)]; time.sleep(2.6)
    k('ntfy: art arda gelenler tek, genel haberde birleşir; metin yok', a == [200] * 3 and len(haberler) == 1 and haberler[0] == 'Yeni mesajlar: 2 sorun, 1 öneri' and 'birleşir' not in haberler[0], haberler)

    with sync_playwright() as p:
        b = tarayici_baslat(p)
        # ---------- panel: adres yokken gizli; çevrimdışı taslak ----------
        adres[0] = ''; pg = panel(b, viewport={'width': 1366, 'height': 900}); k('adres yokken bölüm gizli', pg.locator(T('bildirim-bolum')).count() == 0); pg.context.close()
        adres[0] = f'http://127.0.0.1:{KAPI2 + 50}/'; ist_say = []  # kapalı bir kapı
        pg = panel(b, viewport={'width': 1366, 'height': 900}); pg.wait_for_selector(T('bildirim-bolum'))
        k('bölüm: tür, kutu, uyarı, iletişim, sürüm onayı (açık) ve ne gideceği görünüyor', pg.locator(T('bildirim-tur-sorun')).is_checked() and pg.locator(T('bildirim-ek')).is_checked() and 'Gidecek: panel sürümü' in yazi(pg, T('bildirim-ek-metin'))
          and 'T.C.' in yazi(pg, T('bildirim-uyari')) and pg.locator(T('bildirim-iletisim')).count() == 1, yazi(pg, T('bildirim-ek-metin')))
        pg.fill(T('bildirim-metin'), 'Taslak yazı, ağ yokken'); pg.click(T('bildirim-gonder')); pg.wait_for_timeout(1500)
        k('ağ yokken yazı kaybolmaz, taslak durur, sakin mesaj', pg.input_value(T('bildirim-metin')) == 'Taslak yazı, ağ yokken' and 'gönderilemedi' in yazi(pg, '#toast') and pg.locator(T('bildirim-satir')).count() == 0, yazi(pg, '#toast'))
        pg.wait_for_timeout(1200); pg.reload(); pg.wait_for_selector('html[data-hazir]'); pg.click(T('sekme-ayarlar')); pg.wait_for_selector(T('bildirim-metin')); pg.wait_for_timeout(600)
        k('sayfa yenilenince taslak geri gelir (bu cihazda saklı)', pg.input_value(T('bildirim-metin')) == 'Taslak yazı, ağ yokken', pg.input_value(T('bildirim-metin')))
        pg.context.close()

        # ---------- gerçek alıcı: 11 haneli uyarı, gönderim, zararsız metin ----------
        adres[0] = U; pg = panel(b, viewport={'width': 412, 'height': 900}); pg.wait_for_selector(T('bildirim-bolum')); posts = []
        pg.on('request', lambda r: posts.append(r.url) if r.method == 'POST' and f':{KAPI}' in r.url else None)
        pg.fill(T('bildirim-metin'), 'Benim numaram 05551234567 ve T.C. 12345678901 yazdım'); pg.click(T('bildirim-gonder')); pg.wait_for_selector(T('bildirim-onbir'))
        pg.click(T('pencere-iptal')); pg.wait_for_timeout(300); k('metinde 11 haneli sayı varsa göndermeden önce uyarır, vazgeçince gitmez', not posts and pg.input_value(T('bildirim-metin')).startswith('Benim'), posts)
        pg.check(T('bildirim-tur-oneri')); pg.fill(T('bildirim-metin'), XSS); pg.fill(T('bildirim-iletisim'), 'deneme@example.test'); pg.click(T('bildirim-gonder')); pg.wait_for_selector(T('bildirim-satir'), timeout=15000)
        paket = next(json.loads((x / 'bildirim.json').read_text()) for x in V.glob('bildirim_*') if json.loads((x / 'bildirim.json').read_text()).get('metin') == XSS)
        k('gönderilen alıcıda: tür, metin, iletişim, sürüm+tarayıcı', paket['cins'] == 'oneri' and paket['iletisim'] == 'deneme@example.test' and paket['surum'] and paket['tarayici'], paket)
        k('tabloda "Bekliyor" ve zararsız görünüyor', yazi(pg, T('bildirim-durum')) == 'Bekliyor' and pg.evaluate('window.__x') is None and pg.locator(T('bildirim-liste') + ' script, ' + T('bildirim-liste') + ' img').count() == 0, yazi(pg, T('bildirim-durum')))
        pg.screenshot(path=C / 'panel-412-acik.png'); pg.locator(T('bildirim-bolum')).screenshot(path=C / 'panel-bolum-412-acik.png'); pg.click(T('tema-koyu')); pg.wait_for_timeout(300); pg.locator(T('bildirim-bolum')).screenshot(path=C / 'panel-bolum-412-koyu.png')
        pg.click(T('tema-acik')) if pg.locator(T('tema-acik')).count() else None
        # ek bilgi kapalıyken sürüm/tarayıcı gitmez
        pg.fill(T('bildirim-metin'), 'Ek bilgi olmadan'); pg.uncheck(T('bildirim-ek')); k('onay kalkınca ne gideceği değişir', 'gitmeyecek' in yazi(pg, T('bildirim-ek-metin'))); pg.click(T('bildirim-gonder')); pg.wait_for_function("document.querySelectorAll('[data-test=bildirim-satir]').length === 2", timeout=15000)
        ek = next(json.loads((x / 'bildirim.json').read_text()) for x in V.glob('bildirim_*') if json.loads((x / 'bildirim.json').read_text()).get('metin') == 'Ek bilgi olmadan'); k('sürüm ve tarayıcı onaysız gitmedi', ek['surum'] == '' and ek['tarayici'] == '', ek)

        # ---------- inceleme sayfası ----------
        ctx = b.new_context(viewport={'width': 412, 'height': 900}, color_scheme='light', locale='tr-TR'); ip = ctx.new_page(); ip.on('pageerror', lambda e: konsol.append('inceleme: ' + str(e))); ip.goto(Y + '/'); ip.wait_for_selector('.kart')
        k('sayfada bekleyen sayısı üstte, mesaj düz metin', 'Mesajlar (' in yazi(ip, 'nav') and XSS in yazi(ip, 'main') and ip.locator('main script').count() == 0 and ip.locator('main img').count() == 0 and ip.evaluate('window.__x') is None, yazi(ip, 'nav'))
        k('sayfa betiksiz ve sıkı CSP\'li', ip.locator('script').count() == 0 and "default-src 'none'" in (urllib.request.urlopen(Y + '/').headers['Content-Security-Policy']))
        ip.screenshot(path=C / 'inceleme-412-acik.png', full_page=True)
        # XSS'li kartı bul: yanıt yaz, Onayla
        kart = ip.locator('.kart', has_text='tırnak').first; kart.locator('textarea').fill('Teşekkürler, ekledik <b>kalın</b>'); kart.get_by_role('button', name='Onayla').click();
        ip.wait_for_selector('details')
        k('onaylanınca "Karar verilenler" altına geçti', 'Karar verilenler' in yazi(ip, 'main') and ip.locator('main b', has_text='kalın').count() == 0, yazi(ip, 'nav'))
        kd = [json.loads((x / 'karar.json').read_text()) for x in V.glob('bildirim_*') if (x / 'karar.json').exists()]; k('karar dosyaya atomik yazıldı', len(kd) == 1 and kd[0]['durum'] == 'onaylandi' and 'kalın' in kd[0]['yanit'] and not list(V.glob('*/.karar.gec')), kd)
        # ikinciyi reddet, üçüncüyü çözüldü yap
        kart = ip.locator('.kart', has_text='Ek bilgi olmadan').first; kart.get_by_role('button', name='Reddet').click(); ip.wait_for_selector('details')
        d = json.loads(ist('?durum', {'bicim': 1, 'tur': 'durum', 'kodlar': [x.name[-16:] for x in V.glob('bildirim_*')]})[1])['durumlar']; k('alıcı durumu karar dosyasından okur (Onaylandı, Reddedildi)', [v['d'] for v in d.values()].count('onaylandi') == 1 and [v['d'] for v in d.values()].count('reddedildi') == 1, d)
        # panelde durum değişti
        pg.click(T('bildirim-yenile')); pg.wait_for_function("[...document.querySelectorAll('[data-test=bildirim-durum]')].map(e => e.textContent).join() === 'Reddedildi,Onaylandı'", timeout=15000)
        k('panelde durumlar ve yanıtımız göründü', 'ekledik' in yazi(pg, T('bildirim-yanit')) and pg.locator(T('bildirim-yanit') + ' b').count() == 1, yazi(pg, T('bildirim-bolum'))[-200:])
        pg.locator(T('bildirim-bolum')).screenshot(path=C / 'panel-bolum-412-yanitli.png'); pg.set_viewport_size({'width': 1366, 'height': 900}); pg.wait_for_timeout(200); pg.screenshot(path=C / 'panel-1366-acik.png', full_page=False)
        pg.locator(T('bildirim-bolum')).scroll_into_view_if_needed(); pg.locator(T('bildirim-bolum')).screenshot(path=C / 'panel-bolum-1366-acik.png'); pg.click(T('tema-koyu')); pg.wait_for_timeout(300); pg.locator(T('bildirim-bolum')).screenshot(path=C / 'panel-bolum-1366-koyu.png')

        # ---------- CSRF ve kapı ----------
        ok = [x.name for x in V.glob('bildirim_*') if not (x / 'karar.json').exists()][0]; once = sorted((x.name, (x / 'karar.json').exists()) for x in V.glob('bildirim_*'))
        cerez = ctx.cookies()[0]['value']; import hashlib, hmac  # belirteç oturum çerezine bağlı: sayfadan oku
        belirtec = ip.locator('input[name=b]').first.get_attribute('value') if ip.locator('input[name=b]').count() else ''
        ip.goto(Y + '/'); belirtec = ip.locator('input[name=b]').first.get_attribute('value'); govde = f'b={belirtec}&kod={ok}&bolum=mesajlar&eylem=reddet&yanit=x'.encode(); H = {'Content-Type': 'application/x-www-form-urlencoded', 'Cookie': f'oturum={cerez}'}
        r = lambda **eh: ist('karar', govde, Y + '/', **dict(H, **eh))[0]
        durum_say = lambda: sorted((x.name, (x / 'karar.json').exists()) for x in V.glob('bildirim_*'))
        sonuc = [r(), r(Origin='http://evil.example'), r(Origin=Y, **{'Sec-Fetch-Site': 'cross-site'}), ist('karar', govde.replace(belirtec.encode(), b'0' * 40), Y + '/', Origin=Y, **H)[0], ist('karar', govde, Y + '/', Origin=Y, **dict(H, Cookie='oturum=baska' + 'x' * 30))[0]]
        k('CSRF: Origin yok / yabancı / cross-site / yanlış belirteç / başka oturum → 403', sonuc == [403] * 5 and durum_say() == once, sonuc)
        k('DNS yeniden bağlama: yabancı Host 421', ist('', None, Y + '/', Host='evil.example')[0] == 421)
        k('doğru Origin + belirteç ile karar geçer (303 yerine yönlendirme izlenir → 200)', ist('karar', govde, Y + '/', Origin=Y, **H)[0] == 200 and durum_say() != once)
        yolar = ['stil.css', 'resim/x.jpg', 'sil?kod=x', '?b=formlar', 'karar', 'yonetim', 'karar.json']; kodlar = [ist(y, None, U)[0] for y in yolar]
        k('alıcı kapısından inceleme yolları yok (404)', kodlar == [404] * len(yolar), dict(zip(yolar, kodlar)))
        karar0 = durum_say(); pk = ist('karar', govde, U, Origin=U, **H)[0]; k('alıcı kapısına karar POST edilemez, karar yazılmaz', pk in (400, 413) and durum_say() == karar0, pk)
        k('alıcı kapısı yalnız sağlık yanıtı verir', json.loads(ist('', None, U)[1]) == {'katki': 1})

        # ---------- yeni form ----------
        c = b.new_page(); jp = c.evaluate("() => { const k = document.createElement('canvas'); k.width = 600; k.height = 800; const x = k.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 600, 800); x.fillStyle = '#888'; for (let i = 0; i < 400; i++) x.fillRect((i * 37) % 560, (i * 53) % 760, 12, 12); return k.toDataURL('image/jpeg', 0.9).split(',')[1]; }"); c.close()
        alan = {'tur': 'cevap', 'ad': 'Türkçe', 'satir': 5, 'sutun': 4, 'x0': 100, 'y0': 200, 'x1': 300, 'y1': 400, 'r': 8}
        fk, fg = ist('', {'bicim': 1, 'tur': 'form', 'surum': '1.8.0', 'form': {'ad': 'Deneme Yayınları', 'w': 600, 'h': 800, 'ref': jp, 'alanlar': [alan]}}); fkod = json.loads(fg).get('kod', '')
        k('alıcı yeni formu aldı', fk == 200 and len(list(V.glob('form_*_' + fkod))) == 1, (fk, fg[:80]))
        ip.goto(Y + '/?b=formlar'); ip.wait_for_selector('.kart svg image'); r_ = ip.evaluate("async () => { const u = document.querySelector('.kart svg image').getAttribute('href'), b = new Image(); b.src = u; await b.decode(); return [b.naturalWidth, b.naturalHeight, document.querySelectorAll('.kart svg rect').length, document.querySelectorAll('.kart img').length]; }")
        k('formlar sayfası: temiz resim ve bölüm kutusu görünüyor', r_ == [600, 800, 1, 0] and 'Yeni optik formlar (' in yazi(ip, 'nav'), r_)
        ip.screenshot(path=C / 'inceleme-formlar-412-acik.png', full_page=True)
        rs = urllib.request.urlopen(Y + '/resim/' + next(x.name for x in V.glob('form_*'))[:-0 or None] + '.jpg'); k('resim yalnız doğrulanmış JPEG, nosniff', rs.headers['Content-Type'] == 'image/jpeg' and rs.headers['X-Content-Type-Options'] == 'nosniff' and rs.read(3) == b'\xff\xd8\xff')
        sahte = V / 'form_2026-01-01_ABCDEFGH'; sahte.mkdir(); (sahte / 'form.json').write_text(json.dumps({'kod': 'ABCDEFGH', 'ad': 'x', 'w': 600, 'h': 800, 'alanlar': []})); (sahte / 'ref.jpg').write_bytes(b'<script>alert(1)</script>' + b'a' * 2000)
        k('JPEG olmayan resim sunulmaz (404)', ist('resim/form_2026-01-01_ABCDEFGH.jpg', None, Y + '/')[0] == 404); import shutil; shutil.rmtree(sahte)
        k('ad uygun değilse (uzun sayı) onaylanmaz', ip.locator('input[name=ad]').count() == 1)
        ip.fill('input[name=ad]', 'Deneme Yayınları 12345678901'); ip.get_by_role('button', name='Onayla').click(); k('uygunsuz ad 400 hatası gösterir, karar yazılmaz', 'uygun değil' in yazi(ip, 'main') and not list(V.glob('form_*/karar.json')), yazi(ip, 'main')[:80])
        ip.goto(Y + '/?b=formlar'); ip.fill('input[name=ad]', 'Deneme TYT'); ip.get_by_role('button', name='Onayla').click(); ip.wait_for_selector('details')
        k('form onaylandı (karar.json, düzeltilmiş ad)', [json.loads(x.read_text()) for x in V.glob('form_*/karar.json')][0].get('ad') == 'Deneme TYT')
        # Sil: onay ister
        ip.goto(Y + '/?b=mesajlar'); ip.locator('details summary').first.click(); n0 = len(list(V.glob('bildirim_*'))); ip.locator('a.dugme', has_text='Sil').first.click(); ip.wait_for_selector('text=Silinsin mi?')
        k('"Sil" önce onay ister; vazgeçince silmez', len(list(V.glob('bildirim_*'))) == n0 and ip.get_by_role('button', name='Evet, sil').count() == 1); ip.get_by_role('link', name='Vazgeç').click(); ip.wait_for_selector('.kart')
        ip.locator('details summary').first.click(); ip.locator('a.dugme', has_text='Sil').first.click(); ip.get_by_role('button', name='Evet, sil').click(); ip.wait_for_selector('.kart, h1'); k('onaylayınca silinir', len(list(V.glob('bildirim_*'))) == n0 - 1)
        # koyu + masaüstü görünümleri
        ip.goto(Y + '/'); ip.emulate_media(color_scheme='dark'); ip.screenshot(path=C / 'inceleme-412-koyu.png', full_page=True); ip.goto(Y + '/?b=formlar'); ip.screenshot(path=C / 'inceleme-formlar-412-koyu.png', full_page=True)
        ip.set_viewport_size({'width': 1366, 'height': 900}); ip.screenshot(path=C / 'inceleme-1366-koyu.png', full_page=True); ip.emulate_media(color_scheme='light'); ip.goto(Y + '/'); ip.screenshot(path=C / 'inceleme-1366-acik.png', full_page=True)
        b.close()
    # ---------- formlar.mjs al ----------
    ortam = dict(os.environ, KATKI_KLASOR=str(V), NSR_FORMLAR_KLASOR=str(F) + '/', NSR_DEFTER=str(F / 'defter.json')); al = lambda *a: subprocess.run(['node', KOK / 'yayin/formlar.mjs', *a], env=ortam, capture_output=True, text=True)
    r1 = al('al'); dosyalar = list(F.glob('k-*.json')); ad = json.loads(dosyalar[0].read_text())['ad'] if dosyalar else None
    k('formlar.mjs al: sayfada onaylanan form formlar/<id>.json oldu (düzeltilmiş ad)', r1.returncode == 0 and len(dosyalar) == 1 and ad == 'Deneme TYT', (r1.stdout, r1.stderr))
    r2 = al('al'); k('ikinci "al" yeni bir şey almaz', r2.returncode == 0 and 'yok' in r2.stdout and len(list(F.glob('k-*.json'))) == 1, r2.stdout)
    k('listele: alınan form ONAYLI görünür', 'ONAYLI' in al('listele', '--hepsi').stdout)
    k('konsol hatası yok', not [x for x in konsol if 'Failed to load resource' not in x and 'Bildirim gönderilemedi' not in x], konsol[:4])
finally:
    for pr in (alici, yonetim): pr.kill()
    sunucu.kapat(); ntfy.shutdown()
sys.exit(0 if raporla({'t': S.liste}) else 1)
