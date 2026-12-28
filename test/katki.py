#!/usr/bin/env python
"""Geliştirmeye katkı uçtan uca: gönderilen pakette ad/numara yok, vazgeçince istek yok, alıcı doğru yazar ve bozuk isteği geri çevirir.
  python test/katki.py <toplu.py çıktı klasörü>     (renkli.pdf ve okul.json oradan)
"""
import base64, json, os, re, subprocess, sys, tempfile, time, urllib.error, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
from ortak import BASLANGIC_JS, KOK, Sonuclar, Sunucu, raporla, tarayici_baslat
C = Path(sys.argv[1]); T = lambda a: f'[data-test={a}]'; S = Sonuclar('katki'); k = S.kontrol; V = Path(tempfile.mkdtemp(prefix='nsr-katki-')); KAPI = '18262'; U = f'http://127.0.0.1:{KAPI}/'
al = subprocess.Popen([sys.executable, KOK / 'yayin/katki/sunucu.py'], env=dict(os.environ, KATKI_KLASOR=str(V), KATKI_KAPI=KAPI, KATKI_DINLE='127.0.0.1', KATKI_IP_SAAT='100000')); time.sleep(.6)
sunucu = Sunucu(); d, url = sunucu.kopya('t'); konsol, istek = [], []; okul = json.loads((C / 'okul.json').read_text())
def get(y):
    try: return urllib.request.urlopen(U + y).status
    except urllib.error.HTTPError as e: return e.code
def yolla(b, **ek):
    try: return urllib.request.urlopen(urllib.request.Request(U, data=b, headers=ek)).status
    except urllib.error.HTTPError as e: return e.code
try:
    with sync_playwright() as p:
        b = tarayici_baslat(p); ctx = b.new_context(viewport={'width': 1366, 'height': 900}, locale='tr-TR', permissions=['local-network-access']); ctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}")
        pg = ctx.new_page(); pg.on('console', lambda m: konsol.append(m.text) if m.type == 'error' else None); pg.on('request', lambda r: istek.append((r.url, r.post_data)) if KAPI in r.url else None)
        pg.goto(url); pg.reload(); pg.wait_for_selector('html[data-hazir]'); pg.click(T('sekme-ayarlar')); k('adres yokken bölüm gizli', pg.locator(T('katki-ac')).count() == 0)
        def adresli(r): y = r.fetch(); r.fulfill(response=y, body=y.text().replace('name="nsr-katki" content=""', f'name="nsr-katki" content="{U}"'))
        pg.route(url, adresli); pg.goto(url); pg.reload(); pg.wait_for_selector('html[data-hazir]'); pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pg.click(T('pencere-tamam'))
        pg.click(T('sekme-tara')); pg.set_input_files(T('tarama-dosya'), str(C / 'renkli.pdf')); pg.wait_for_selector(T('toplu-ozet'), timeout=120000)
        pg.click(T('sekme-ayarlar')); pg.click(T('katki-ac')); pg.wait_for_selector(T('katki-pencere')); pg.wait_for_timeout(500); pg.screenshot(path=C / 'katki.png')
        k('tanınmayan sayfa ve sınıflar baştan işaretsiz', not pg.locator(T('katki-sayfa')).first.is_checked() and not pg.locator(T('katki-sinif')).is_checked()); pg.click(T('pencere-iptal')); pg.wait_for_timeout(300); k('vazgeçince hiçbir şey gitmedi', not istek, istek[:1])
        pg.click(T('katki-ac')); pg.check(T('katki-sinif')); pg.click(T('pencere-tamam')); pg.wait_for_selector(T('katki-kod'), timeout=30000); kod = pg.inner_text(T('katki-kod') + ' strong'); pg.click(T('pencere-tamam'))
        g = istek[-1][1]; yazi = re.sub(r'"jpeg":"[^"]*"', '', g); kl = list(V.glob('*_' + kod)); k('paket alıcıda', len(kl) == 1 and (kl[0] / 'katki.json').exists(), list(V.iterdir()))
        k('ad, numara ve T.C. pakette yok', not [o for o in okul['ogrenciler'] if o['ad'] in yazi or f'"{o["no"]}"' in yazi] and '100000' not in yazi and set(json.loads(g)) == {'bicim', 'surum', 'siniflar', 'kagitlar', 'sayfalar'} and not json.loads(g)['sayfalar'], yazi[:300])
        j = json.loads((kl[0] / 'katki.json').read_text()); k('19 kâğıdın bölümleri ve cevapları yazıldı', len(j['kagitlar']) == 19 and all(len(x['bolum']) == 4 and (kl[0] / x['bolum'][0]['resim']).stat().st_size > 5000 for x in j['kagitlar']) and len(j['siniflar']) == 20, (len(j['kagitlar']), len(j['siniflar'])))
        for i, n in enumerate([0, len(j['kagitlar']) - 1]): (C / f'katki-kesik{i}.jpg').write_bytes((kl[0] / j['kagitlar'][n]['bolum'][0]['resim']).read_bytes())
        (C / 'katki-panel.jpg').write_bytes(next((kl[0] / x['bolum'][0]['resim']).read_bytes() for x in j['kagitlar'] if x['form'] == 'panel'))
        pg.click(T('katki-ac')); pg.wait_for_selector(T('katki-pencere')); k('aynı kâğıt ikinci kez gönderilmez', pg.locator(T('katki-kagit')).count() == 0); b.close()
    k('konsol hatası yok', not konsol, konsol[:3]); r = 'data:'; jp = base64.b64encode(b'\xff\xd8\xff' + b'0' * 50).decode()
    kotu = [b'{', b'[]', b'{"bicim":1}', json.dumps({'bicim': 1, 'sayfalar': [base64.b64encode(b'<script>').decode()]}).encode(), json.dumps({'bicim': 1, 'kagitlar': [{'bolum': [{'cevap': 'A'}]}]}).encode()]
    k('bozuk istek geri çevrildi', [yolla(x) for x in kotu] == [400] * 5); n0 = len(list(V.iterdir())); k('geri çevrilen iz bırakmadı', n0 == 1, n0)
    k('klasör dışına yazılamaz', yolla(json.dumps({'bicim': 1, 'kagitlar': [{'form': '../../x', 'bolum': [{'cevap': '../y', 'jpeg': jp}]}]}).encode()) == 200 and len(list(V.iterdir())) == 2)
    k('yalnız sağlık denetimi okunur', json.loads(urllib.request.urlopen(U + 'saglik').read()) == {'katki': 1} and [get(x) for x in ('katki.json', '../katki.json', 'a/b')] == [404] * 3); k('saatlik sınır', 429 in [yolla(b'{') for _ in range(60)])
finally: al.kill(); sunucu.kapat()
sys.exit(0 if raporla({'t': S.liste}) else 1)
