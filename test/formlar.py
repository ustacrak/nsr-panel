#!/usr/bin/env python
"""Formların başka okullara dağıtımı uçtan uca: dolu uydurma form tanıt → önizleme (işaretler silindi) → fırça → gönder → yerel alıcı → onayla → paket →
taze panel güncelleme sunucusundan formu alır → o formla başka kâğıtlar okunur. Pakette ad/numara yok, bozuk özet/şemasız form atlanır, bozuk istek 4xx, hız sınırı.
  node derle.mjs && python test/formlar.py [çıktı]     (playwright, node; CV_PYTHON: opencv'li python, yalnız uydurma kâğıt üretmek için)
Gerçek öğrenci verisi yok: test/tanit-ui.py ile aynı uydurma kâğıtlar (form_uret.py).
"""
import base64, copy, hashlib, json, os, shutil, subprocess, sys, tempfile, time, urllib.error, urllib.request
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from ortak import BASLANGIC_JS, KOK, Sonuclar, Sunucu, raporla, sayfa_izle, tarayici_baslat
C = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(prefix='nsr-formlar-')); C.mkdir(parents=True, exist_ok=True)
T = lambda a: f'[data-test={a}]'; S = Sonuclar('formlar'); k = S.kontrol; CV = os.environ.get('CV_PYTHON', str(Path.home() / 'miniconda3/envs/genel/bin/python'))
subprocess.run(['node', KOK / 'test' / 'kagit-uret.mjs', C / 'okul.json'], check=True)
okul = json.loads((C / 'okul.json').read_text()); og = [okul['ogrenciler'][i] for i in (3, 77, 205, 333, 410)]
(C / 'og.json').write_text(json.dumps([dict(no=o['no'], ad=o['ad']) for o in og]))
subprocess.run([CV, KOK / 'test' / 'form_uret.py', C, C / 'og.json'], check=True, cwd=KOK / 'test')
dogru = json.loads((C / 'dogru.json').read_text()); alan = json.loads((C / 'alan.json').read_text())
# elle yazılmış ad (sol üst boşluk) ve imza (altta) olan bir dolu kâğıt: önizlemede fırçayla boyanmalı. Yazı panelin tanıdığı hiçbir bölümün içinde değil.
(C / 'yazili.json').write_text(json.dumps(og[0])); subprocess.run([CV, KOK / 'test' / 'form_yazili.py', C / 'f0-yazili.jpg', C / 'yazili.json'], check=True, cwd=KOK / 'test')
V, F, G = C / 'alici', C / 'formlar', C / 'ciktilar'; [shutil.rmtree(x, ignore_errors=True) for x in (V, F, G)]; V.mkdir(); G.mkdir()
KAPI, KAPI2, KAPI3 = '18271', '18272', '18273'; U = f'http://127.0.0.1:{KAPI}/'
def alici(kapi, **ek): p = subprocess.Popen([sys.executable, KOK / 'yayin/katki/sunucu.py'], env=dict(os.environ, KATKI_KLASOR=str(V if kapi == KAPI else C / ('alici' + kapi)), KATKI_KAPI=kapi, KATKI_DINLE='127.0.0.1', **ek)); time.sleep(.5); return p
sunucu = Sunucu(); _, url = sunucu.kopya('t'); konsol, ag, pen, istek, dizinler = [], [], [], [], []
procs = [alici(KAPI, KATKI_IP_SAAT='1000')]


def yolla(b, adres=U, **ek):
    try: r = urllib.request.urlopen(urllib.request.Request(adres, data=b if isinstance(b, bytes) else json.dumps(b).encode(), headers=ek)); return r.status, json.loads(r.read())
    except urllib.error.HTTPError as e: return e.code, {}
    except urllib.error.URLError: return 0, {}


def ac(b, adres=True, guncelle=False, **ek):
    ctx = b.new_context(locale='tr-TR', permissions=['local-network-access'], **ek); ctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}")
    if guncelle: ctx.add_init_script(f"window.__guncelleKok = 'http://127.0.0.1:{sunucu.port}/yayin/'")
    if adres:
        def adresli(r): y = r.fetch(); r.fulfill(response=y, body=y.text().replace('name="nsr-katki" content=""', f'name="nsr-katki" content="{U}"'))
        ctx.route(url, adresli)
    pg = ctx.new_page(); sayfa_izle(pg, konsol, ag, pen); pg.on('request', lambda r: dizinler.append(r.url) if 'formlar.json' in r.url else None); pg.on('request', lambda r: istek.append((r.url, r.post_data)) if KAPI in r.url and r.method == 'POST' else None); pg.goto(url); pg.reload(); pg.wait_for_selector('html[data-hazir]'); return pg


def dokun(pg, ad):  # tanıtma sihirbazı: bölümün ortasına dokun
    a = next(x for x in alan if x['ad'] == ad); x, y, w, h = a['k']; g = pg.locator(T('form-tuval')); g.scroll_into_view_if_needed(); b = g.bounding_box()
    pg.evaluate("([x, y]) => document.querySelector('#form-tuval').dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true }))", [b['x'] + (x + w / 2) * b['width'], b['y'] + (y + h / 2) * b['height']]); pg.wait_for_selector(T('bolum-tamam'))


def tanit(pg):
    pg.wait_for_selector(T('form-tuval'), timeout=60000); pg.wait_for_timeout(300)
    for ad in ('Türkçe', 'Sosyal', 'Matematik', 'Fen'): dokun(pg, ad); pg.select_option(T('ders-sec'), '*'); pg.fill(T('ders-adi'), ad); pg.click(T('bolum-tamam'))
    pg.click(T('tanit-bitti')); pg.wait_for_selector(T('tanit-sonuc'))


# sayfada: JPEG (base64) → her yuvarlağın boş hâle göre koyuluğu. {tur: en büyük (koyuluk - aynı harfli en açık)}; resim büyüklüğü
ANALIZ = """async ([b64, alanlar]) => {
  const b = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' })), c = document.createElement('canvas'); c.width = b.width; c.height = b.height;
  c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0); const r = Tanit.tuvalGri(c), S = Sablon, sonuc = {};
  for (const a of alanlar) {
    if (!['no', 'ad', 'tc', 'grup', 'cevap'].includes(a.tur)) continue; const rw = a.rw || a.r, rh = a.rh || a.r, boy = (a.tur === 'cevap') !== !!a.ters, v = [];
    for (let i = 0; i < a.satir; i++) for (let j = 0; j < a.sutun; j++) v.push([i, j, S.koyuluk(r, ...S.merkez(a, i, j), rw, rh)]);
    let en = 0; for (const [i, j, d] of v) { const es = v.filter(([p, q]) => (boy ? q === j : p === i)).map((x) => x[2]); en = Math.max(en, d - Math.min(...es)); }
    sonuc[a.tur + ':' + a.ad] = Math.round(en * 1000) / 1000;
  }
  let koyu = 0, x0 = r.w, y0 = r.h, x1 = 0, y1 = 0; // sol üst yazı bölgesi
  for (let y = 0; y < r.h * 0.11; y++) for (let x = 0; x < r.w * 0.5; x++) if (r.g[y * r.w + x] < 100) { koyu++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  let alt = 0; for (let y = Math.round(r.h * 0.955); y < r.h; y++) for (let x = Math.round(r.w * 0.4); x < r.w * 0.9; x++) if (r.g[y * r.w + x] < 100) alt++;
  return { ...sonuc, w: r.w, h: r.h, yaziKoyu: koyu, imzaKoyu: alt };
}"""

UST, ALT = [0, 0, .5, .11], [.4, .955, .9, 1]  # elle yazılan ad ve imzanın bölgeleri (sayfaya oranla)
BUL = """([bx0, by0, bx1, by1]) => { const c = document.querySelector('[data-test=form-onizle]'), x = c.getContext('2d', { willReadFrequently: true }), W = c.width, H = c.height, X0 = Math.round(W * bx0), Y0 = Math.round(H * by0), X1 = Math.round(W * bx1), Y1 = Math.round(H * by1), d = x.getImageData(X0, Y0, X1 - X0, Y1 - Y0).data;
  let x0 = W, y0 = H, x1 = 0, y1 = 0, n = 0; for (let y = 0; y < Y1 - Y0; y++) for (let q = 0; q < X1 - X0; q++) { const i = (y * (X1 - X0) + q) * 4; if (d[i] < 100 && d[i + 2] < 100) { n++; x0 = Math.min(x0, q + X0); y0 = Math.min(y0, y + Y0); x1 = Math.max(x1, q + X0); y1 = Math.max(y1, y + Y0); } }
  const b = c.getBoundingClientRect(), s = b.width / W; return { n, x0: b.left + x0 * s, y0: b.top + y0 * s, x1: b.left + x1 * s, y1: b.top + y1 * s, kalem: 0.05 * W * s }; }"""


def boya(pg, y):  # bulunan yazının üstünü kalın fırçayla tara
    pg.click(T('firca-kalin'))
    for sat in range(int(y['y0']), int(y['y1']) + int(y['kalem']), max(2, int(y['kalem'] * 0.7))): pg.mouse.move(y['x0'] - 6, sat); pg.mouse.down(); pg.mouse.move(y['x1'] + 6, sat, steps=6); pg.mouse.up()


try:
    with sync_playwright() as p:
        b = tarayici_baslat(p); pg = ac(b, viewport={'width': 1366, 'height': 900})
        pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pg.click(T('pencere-tamam'))
        pg.click(T('sekme-tara')); pg.select_option(T('tara-hedef'), 'tytoturum|stt'); pg.set_input_files(T('tarama-dosya'), str(C / 'f0-yazili.jpg')); pg.wait_for_selector(T('sayfa-tanit')); pg.click(T('sayfa-tanit')); tanit(pg)
        pg.fill(T('form-adi'), 'Deneme Yayınları TYT'); pg.click(T('tanit-kaydet')); pg.wait_for_selector(T('form-paylas-pencere'), timeout=30000); pg.wait_for_timeout(600)
        sab = pg.evaluate("NSR.veri().sablonlar[0]"); ham = pg.evaluate(ANALIZ, [sab['ref'], sab['alanlar']])
        k('tanıtılan form dolu geldi (önizleme anlamlı)', ham['no:no'] > 0.15 and ham['ad:ad'] > 0.15 and ham['yaziKoyu'] > 100, ham)
        k('kaydedince "başka okullar da kullansın mı?" önizlemesi çıktı, kendiliğinden hiçbir şey gitmedi', pg.locator(T('form-onizle')).count() == 1 and not istek, istek[:1])
        pg.screenshot(path=C / 'onizleme-acik.png')
        # Gönder'e onaysız basılırsa gitmez
        pg.click(T('pencere-tamam')); pg.wait_for_timeout(300); k('onay kutusu işaretlenmeden Gönder çalışmaz', not istek and pg.locator(T('form-paylas-pencere')).count() == 1 and 'kutusunu işaretle' in pg.inner_text('#toast'), pg.inner_text('#toast'))
        # fırça: sol üstteki yazının üstünü boya (yazının yeri pikselden bulunur)
        yer = pg.evaluate(BUL, UST); k('önizlemede elle yazılan ad ve imza görünüyor (boyanmak zorunda)', yer['n'] > 100 and pg.evaluate(BUL, ALT)['n'] > 30, (yer['n'], pg.evaluate(BUL, ALT)['n']))
        boya(pg, yer); pg.wait_for_timeout(200); pg.screenshot(path=C / 'onizleme-firca.png')
        k('fırça yazıyı boyadı', pg.evaluate(BUL, UST)['n'] < 5, pg.evaluate(BUL, UST)['n'])
        hash_ = "() => { const c = document.querySelector('[data-test=form-onizle]'), d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data; let t = 0; for (let i = 0; i < d.length; i += 97) t = (t * 31 + d[i]) | 0; return t; }"
        once = pg.evaluate(hash_); pg.click(T('firca-orta')); b0 = pg.locator(T('form-onizle')).bounding_box(); pg.mouse.move(b0['x'] + b0['width'] * .1, b0['y'] + b0['height'] * .25); pg.mouse.down(); pg.mouse.move(b0['x'] + b0['width'] * .3, b0['y'] + b0['height'] * .25, steps=4); pg.mouse.up()
        ara = pg.evaluate(hash_); pg.click(T('firca-geri')); pg.wait_for_timeout(100); k('geri al son çizgiyi kaldırır', ara != once and pg.evaluate(hash_) == once, (once, ara, pg.evaluate(hash_)))
        # tanınan bölümün üstüne boyama işlemez
        sab0 = sab['alanlar'][0]; kx, ky = pg.evaluate("""([a]) => { const c = document.querySelector('[data-test=form-onizle]'), b = c.getBoundingClientRect(), s = b.width / c.width, mx = (a.x0 + a.x1) / 2, my = (a.y0 + a.y1) / 2; return [b.left + mx * s, b.top + my * s]; }""", [sab0])
        oncesi = pg.evaluate("""([x, y]) => { const c = document.querySelector('[data-test=form-onizle]'), b = c.getBoundingClientRect(), s = c.width / b.width; return Array.from(c.getContext('2d', { willReadFrequently: true }).getImageData((x - b.left) * s - 20, (y - b.top) * s - 20, 40, 40).data).join(); }""", [kx, ky])
        pg.click(T('firca-kalin')); pg.mouse.move(kx - 60, ky); pg.mouse.down(); pg.mouse.move(kx + 60, ky, steps=5); pg.mouse.up()
        sonrasi = pg.evaluate("""([x, y]) => { const c = document.querySelector('[data-test=form-onizle]'), b = c.getBoundingClientRect(), s = c.width / b.width; return Array.from(c.getContext('2d', { willReadFrequently: true }).getImageData((x - b.left) * s - 20, (y - b.top) * s - 20, 40, 40).data).join(); }""", [kx, ky])
        k('fırça tanınan bölümü bozmaz', oncesi == sonrasi); pg.click(T('firca-geri'))
        # önce Hayır
        pg.click(T('pencere-iptal')); pg.wait_for_timeout(300)
        k('Hayır denince gitmedi ve bir daha sorulmaz', not istek and pg.evaluate("NSR.veri().sablonlar[0].paylas") == 'hayir', pg.evaluate("NSR.veri().sablonlar[0].paylas"))
        # form listesinden sonradan paylaş
        pg.click(T('sekme-tara')); pg.wait_for_selector(T('taninan-formlar')); pg.click(T('taninan-formlar') + ' summary'); k('listede "Başka okullarla paylaş" var', pg.locator(T('form-paylas')).count() == 1)
        # alıcı kapalıyken sakin hata
        pg.evaluate("document.querySelector('meta[name=nsr-katki]').content = 'http://127.0.0.1:1/'"); pg.click(T('form-paylas')); pg.wait_for_selector(T('form-onay')); pg.check(T('form-onay')); pg.click(T('pencere-tamam')); pg.wait_for_function("document.querySelector('#toast').textContent.includes('gönderilemedi')", timeout=20000)
        k('alıcı kapalıysa sakin uyarı, form sağlam', 'gönderilemedi' in pg.inner_text('#toast') and pg.evaluate("NSR.veri().sablonlar.length") == 1 and pg.evaluate("NSR.veri().sablonlar[0].paylas") == 'hayir', pg.inner_text('#toast'))
        pg.evaluate(f"document.querySelector('meta[name=nsr-katki]').content = '{U}'")
        if not pg.locator(T('form-paylas')).is_visible(): pg.click(T('taninan-formlar') + ' summary')
        # gerçek gönderim: önizleme açık/koyu/telefon görüntüleri
        pg.click(T('form-paylas')); pg.wait_for_selector(T('form-onay')); pg.wait_for_timeout(400)
        pg.screenshot(path=C / 'onizleme-acik2.png'); pg.emulate_media(color_scheme='dark'); pg.wait_for_timeout(300); pg.screenshot(path=C / 'onizleme-koyu.png')
        pg.set_viewport_size({'width': 412, 'height': 860}); pg.wait_for_timeout(300); pg.screenshot(path=C / 'onizleme-telefon-koyu.png'); pg.emulate_media(color_scheme='light'); pg.wait_for_timeout(300); pg.screenshot(path=C / 'onizleme-telefon-acik.png'); pg.evaluate("document.querySelector('[data-test=form-paylas-pencere]').scrollTo(0, 99999)"); pg.wait_for_timeout(200); pg.screenshot(path=C / 'onizleme-telefon-alt.png')
        kucuk = pg.locator(T('form-onizle')).bounding_box()['width']; pg.click(T('firca-buyut')); pg.wait_for_timeout(200); k('büyütünce resim genişler', pg.locator(T('form-onizle')).bounding_box()['width'] > kucuk * 1.2, (kucuk, pg.locator(T('form-onizle')).bounding_box()['width'])); pg.screenshot(path=C / 'onizleme-telefon-buyuk.png'); pg.click(T('firca-buyut'))
        k('telefonda yatay taşma yok', pg.evaluate("document.documentElement.scrollWidth <= innerWidth && document.querySelector('[data-test=form-paylas-pencere]').scrollWidth <= document.querySelector('[data-test=form-paylas-pencere]').clientWidth"))
        pg.set_viewport_size({'width': 1366, 'height': 900}); pg.wait_for_timeout(300)
        boya(pg, pg.evaluate(BUL, UST)); boya(pg, pg.evaluate(BUL, ALT)); k('ad ve imza boyandı', pg.evaluate(BUL, UST)['n'] < 5 and pg.evaluate(BUL, ALT)['n'] < 5)
        pg.check(T('form-onay')); pg.click(T('pencere-tamam')); pg.wait_for_selector(T('form-kod'), timeout=30000); kod = pg.inner_text(T('form-kod') + ' strong'); pg.screenshot(path=C / 'gonderildi.png'); pg.click(T('pencere-tamam'))
        k('gönderildi, kod geldi, form "paylaşıldı" oldu', pg.evaluate("NSR.veri().sablonlar[0].paylas") == 'gitti' and len(kod) == 8, kod)
        gi = [x for x in istek if x[1] and '"tur":"form"' in x[1]]; paket = json.loads(gi[-1][1]); f = paket['form']
        k('paket yalnız beklenen alanlar', set(paket) == {'bicim', 'tur', 'surum', 'form'} and set(f) <= {'ad', 'w', 'h', 'ref', 'alanlar', 'qr'}, (list(paket), list(f)))
        yazi = json.dumps({**paket, 'form': {**f, 'ref': ''}}, ensure_ascii=False)
        k('pakette öğrenci adı, numara, okul yok', not [o for o in og + okul['ogrenciler'][:50] if o['ad'] in yazi or f'"{o["no"]}"' in yazi] and 'Ahmet' not in yazi and 'Yilmaz' not in yazi, yazi[:200])
        tem = pg.evaluate(ANALIZ, [f['ref'], f['alanlar']]); k('gönderilen resimde işaretler silinmiş (no, ad, T.C., dersler)', all(v < 0.07 for kk, v in tem.items() if ':' in kk), tem)
        k('gönderilen resimde elle yazılan ad ve imza boyanmış', tem['yaziKoyu'] < ham['yaziKoyu'] * 0.05 and tem['imzaKoyu'] < ham['imzaKoyu'] * 0.05 and ham['imzaKoyu'] > 30, (tem['yaziKoyu'], ham['yaziKoyu'], tem['imzaKoyu'], ham['imzaKoyu']))
        pg.close()
        # ---- alıcı ----
        kl = list(V.glob('form_*_' + kod)); k('alıcıda bekleyen form klasörü', len(kl) == 1 and (kl[0] / 'ref.jpg').read_bytes()[:3] == b'\xff\xd8\xff' and (kl[0] / 'form.json').exists(), list(V.iterdir()))
        fj = json.loads((kl[0] / 'form.json').read_text()); k('alıcı kaydında IP/okul yok, dosya adlarında istemci metni yok', not any(x in json.dumps(fj) for x in ('127.0.0.1', 'forwarded')) and sorted(x.name for x in kl[0].iterdir()) == ['form.json', 'ref.jpg'], sorted(fj))
        s2, c2 = yolla(paket); k('aynı form tekrar gelirse bir kez sayılır', s2 == 200 and c2['kod'] == kod and len(list(V.glob('form_*'))) == 1 and json.loads((kl[0] / 'form.json').read_text())['tekrar'] == 2, (s2, c2))
        # bozuk / saldırı istekleri: hiçbiri iz bırakmaz
        yap = lambda d: (lambda q: (d(q), q)[1])(copy.deepcopy(paket))
        def f_(q, **ek): q['form'].update(ek); return q
        jp = f['ref']; kotu = {
            'JSON değil': b'{', 'liste': b'[]', 'tür yok': {'bicim': 1, 'tur': 'form'}, 'resim JPEG değil': f_(yap(lambda q: 0), ref=base64.b64encode(b'<script>alert(1)</script>' * 100).decode()),
            'resim başka boyutta': f_(yap(lambda q: 0), w=f['w'] + 2), 'ad çok uzun': f_(yap(lambda q: 0), ad='A' * 61), 'ad kimlik numarası': f_(yap(lambda q: 0), ad='Okul 12345678'), 'ad etiketli': f_(yap(lambda q: 0), ad='<img src=x>'),
            'alan türü yok': f_(yap(lambda q: 0), alanlar=[{**f['alanlar'][0], 'tur': 'kasa'}]), 'satır aralık dışı': f_(yap(lambda q: 0), alanlar=[{**f['alanlar'][0], 'satir': 1000}]), 'alan sayısı çok': f_(yap(lambda q: 0), alanlar=f['alanlar'] * 6),
            'cevap bölümü yok': f_(yap(lambda q: 0), alanlar=[a for a in f['alanlar'] if a['tur'] != 'cevap']), 'NaN': json.dumps({**paket}).replace('"w":', '"x":NaN,"w":', 1).encode(), 'qr çok derin': f_(yap(lambda q: 0), qr=[[[[[1]]]]]), 'sayı yerine metin': f_(yap(lambda q: 0), alanlar=[{**f['alanlar'][0], 'x0': '5'}]),
            'bool sayı': f_(yap(lambda q: 0), alanlar=[{**f['alanlar'][0], 'satir': True}]), 'çok büyük gövde': {**paket, 'ek': 'x' * 1400000}}
        sonuc = {a: yolla(v)[0] for a, v in kotu.items()}; k('bozuk ve uymayan istekler 4xx', all(400 <= s < 500 for s in sonuc.values()), {a: s for a, s in sonuc.items() if not 400 <= s < 500}); k('geri çevrilenler iz bırakmadı', len(list(V.glob('form_*'))) == 1 and not [x for x in V.iterdir() if x.name.startswith('.')], [x.name for x in V.iterdir()])
        yontem = [subprocess.run(['curl', '-s', '-o', '/dev/null', '-w', '%{http_code}', '-X', m, U], capture_output=True, text=True).stdout for m in ('PUT', 'DELETE', 'PATCH', 'OPTIONS')]
        k('GET yalnız sağlık, başka yöntem yok', json.loads(urllib.request.urlopen(U + 'saglik').read()) == {'katki': 1} and not any(x.startswith('2') for x in yontem), yontem)
        s4, c4 = yolla({'bicim': 1, 'surum': '1.7.0', 'siniflar': [{'sube': '9-A', 'mevcut': 20}], 'kagitlar': [{'form': 'panel', 'elle': False, 'supheli': [], 'bolum': [{'cevap': 'ABC', 'jpeg': f['ref']}]}], 'sayfalar': []}); eski = [x for x in V.iterdir() if not x.name.startswith('form_')]
        k('eski tür katkı (okunan kâğıtlar) hâlâ kabul edilir', s4 == 200 and len(eski) == 1 and (eski[0] / 'katki.json').exists(), (s4, [x.name for x in V.iterdir()]))
        # hız sınırı: IP başına; X-Forwarded-For yalnız güvenilen vekilden
        procs.append(alici(KAPI2, KATKI_IP_SAAT='3')); U2 = f'http://127.0.0.1:{KAPI2}/'; r = [yolla(b'{', U2)[0] for _ in range(5)]
        k('IP başına saatlik sınır (4. istek 429)', r == [400, 400, 400, 429, 429], r)
        r = [yolla(b'{', U2, **{'X-Forwarded-For': '10.1.1.1'})[0] for _ in range(4)]; k('güvenilen vekilden gelen X-Forwarded-For ayrı istemci sayılır (loopback)', r == [400, 400, 400, 429], r)
        procs.append(alici(KAPI3, KATKI_IP_SAAT='3', KATKI_VEKIL='')); U3 = f'http://127.0.0.1:{KAPI3}/'; r = [yolla(b'{', U3, **{'X-Forwarded-For': f'10.2.2.{i}'})[0] for i in range(5)]
        k('güvenilmeyen kaynak X-Forwarded-For ile sınırı aşamaz', r == [400, 400, 400, 429, 429], r)
        # toplu istek (global saatlik sınır) ve disk kotası zaten test/katki.py'de
        # ---- onaylama aracı ----
        ort = dict(os.environ, KATKI_KLASOR=str(V), NSR_FORMLAR_KLASOR=str(F), NSR_DEFTER=str(C / 'defter.json'), NSR_CIKTI=str(G)); araç = lambda *a: subprocess.run(['node', KOK / 'yayin' / 'formlar.mjs', *a], env=ort, capture_output=True, text=True)
        ikinci = copy.deepcopy(paket); ikinci['form']['ad'] = 'Reddedilecek form'; ikinci['form']['alanlar'] = [dict(a, x0=a['x0'] + 90) for a in f['alanlar']]; s3, c3 = yolla(ikinci); k('farklı form ayrı bekleyen olur', s3 == 200 and c3['kod'] != kod and len(list(V.glob('form_*'))) == 2, (s3, c3))
        l = araç('listele'); k('listele: bekleyenler görünür', kod in l.stdout and c3['kod'] in l.stdout and 'bekliyor' in l.stdout and l.returncode == 0, l.stdout + l.stderr)
        g = araç('goster', kod); k('goster: HTML + temiz resim üretildi', g.returncode == 0 and (G / (kod + '.html')).exists() and (G / (kod + '-temiz.jpg')).exists() and '<svg' in (G / (kod + '.html')).read_text(), g.stdout + g.stderr)
        r_ = araç('reddet', c3['kod']); l2 = araç('listele'); k('reddet: listeden kalkar', r_.returncode == 0 and c3['kod'] not in l2.stdout and 'ssh' in r_.stdout and len(list(V.glob('form_*'))) == 2, r_.stdout + r_.stderr)
        k('onayla: ad gerekir, kimlik numarası gibi ad olmaz', araç('onayla', kod).returncode != 0 and araç('onayla', kod, 'Okul 12345678').returncode != 0 and not (F.exists() and list(F.glob('*.json'))))
        o = araç('onayla', kod, 'Deneme Yayınları TYT'); fd = list(F.glob('*.json')); k('onayla: formlar/<id>.json yazıldı', o.returncode == 0 and len(fd) == 1, o.stdout + o.stderr); fid = fd[0].stem
        o2 = araç('onayla', kod, 'Deneme Yayınları TYT'); k('aynı resim ikinci kez onaylanmaz', o2.returncode != 0, o2.stdout + o2.stderr)
        # ---- paket ----
        pk = subprocess.run(['node', KOK / 'yayin' / 'paket.mjs'], env=dict(os.environ, NSR_FORMLAR_KLASOR=str(F)), capture_output=True, text=True); k('paket: formlar.json yazıldı', pk.returncode == 0 and '1 onaylı form' in pk.stdout, pk.stdout + pk.stderr)
        gk = KOK / 'dist' / 'guncelleme'; dz = json.loads((gk / 'formlar.json').read_text()); e = dz['formlar'][0]
        k('formlar.json: dizin, özet, ayrı dosya', e['id'] == fid and e['sha256'] == hashlib.sha256((gk / e['yol']).read_bytes()).hexdigest() and e['boyut'] == len((gk / e['yol']).read_bytes()), e)
        yayin = sunucu.kok / 'yayin'; shutil.rmtree(yayin, ignore_errors=True); shutil.copytree(gk, yayin)
        # ---- taze panel: güncelleme sunucusundan formu alır, kendi formlarına karışmaz, çevrimdışı durur ----
        pg = ac(b, adres=False, guncelle=True, viewport={'width': 1366, 'height': 900}); pg.wait_for_function("globalThis.Formlar && Formlar.durum.son === 'tamam'", timeout=20000); pg.wait_for_function("Formlar.etkin().length === 1", timeout=20000)
        k('taze panel yeni formu kendisi indirdi (sürüm bekletmeden)', pg.evaluate("Formlar.sayi()") == 1 and 'Deneme Yayınları TYT' in pg.evaluate("Tanit.tumu().map((s) => s.ad).join()"))
        k('hazır form hocanın formlarına, kayda ve eşitlemeye girmez', pg.evaluate("(NSR.veri().sablonlar || []).length") == 0 and fid not in pg.evaluate("JSON.stringify(NSR.veri())"))
        pg.click(T('sekme-tara')); pg.click(T('taninan-formlar') + ' summary'); k('form listesinde "hazır" yazıyor', 'hazır' in pg.inner_text(T('taninan-formlar')) and pg.locator(T('hazir-formlar')).count() == 1 and pg.inner_text(T('taninan-formlar')).count('sil') == 0, pg.inner_text(T('taninan-formlar'))[:200])
        pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pg.click(T('pencere-tamam'))
        pg.click(T('sekme-tara')); pg.select_option(T('tara-hedef'), 'tytoturum|stt'); pg.set_input_files(T('tarama-dosya'), [str(C / f'f{i}.jpg') for i in (1, 2, 3)]); expect(pg.locator(T('tarama'))).to_have_count(3, timeout=60000)
        op = pg.evaluate("NSR.veri().oturumlar[0].optik || {}"); iyi = lambda i: op.get(og[i]['no'], {}).get('c') == dogru[i]['c'] and op[og[i]['no']]['k'] == dogru[i]['k']
        k('indirilen formla başka kâğıtlar doğru okundu (biri ters)', all(iyi(i) for i in (1, 2, 3)), [i for i in (1, 2, 3) if not iyi(i)])
        k('okunan kâğıt "son kullanılan" olarak işlendi', fid in pg.evaluate("Formlar.kullanimlar()"), pg.evaluate("Formlar.kullanimlar()"))
        pg.context.add_init_script("window.__guncelleKok = 'http://127.0.0.1:1/yayin/'"); pg.reload(); pg.wait_for_selector('html[data-hazir]'); pg.wait_for_function("Formlar.hazirMi()", timeout=20000); pg.wait_for_function("Formlar.etkin().length === 1", timeout=20000)
        k('güncelleme sunucusuna ulaşılamazken açılışta daha önce inen form durur', pg.evaluate("Formlar.sayi()") == 1 and pg.wait_for_function("Formlar.durum.son === 'ulasilamadi'", timeout=20000) is not None and pg.evaluate("Formlar.etkin().length") == 1, pg.evaluate("Formlar.durum.son"))
        # hocanın kendi tanıttığı aynı form varsa çift çıkmaz
        pg.evaluate("(s) => { const v = NSR.veri(); (v.sablonlar = v.sablonlar || []).push(s); }", {**sab, 'id': 'kendi-1'}); k('hocanın kendi aynı formu varsa hazır olan gizlenir (çift çıkmaz)', pg.evaluate("Formlar.etkin().length") == 0 and pg.evaluate("Tanit.tumu().filter((s) => /Deneme|TYT/.test(s.ad)).length") == 1, pg.evaluate("Tanit.tumu().map((s) => s.ad)"))
        pg.context.close()
        # ---- bozuk özet, şemasız form, çok sayıda form ----
        dz2 = json.loads((gk / 'formlar.json').read_text()); iyi_dosya = json.loads((gk / e['yol']).read_text()); (yayin / 'formlar').mkdir(exist_ok=True); liste = [dz2['formlar'][0]]
        def ekle(id_, j, sha=None, boy=None):
            ham = json.dumps(j).encode(); (yayin / 'formlar' / f'{id_}.json').write_bytes(ham); liste.append({'id': id_, 'ad': j.get('ad', ''), 'surum': 1, 'yol': f'formlar/{id_}.json', 'sha256': sha or hashlib.sha256(ham).hexdigest(), 'boyut': len(ham)})
        ekle('bozuk-ozet', {**iyi_dosya, 'id': 'bozuk-ozet'}, sha='0' * 64)
        ekle('sema-yok', {**iyi_dosya, 'id': 'sema-yok', 'alanlar': [{'tur': 'kasa'}]})
        ekle('yol-gezen', {**iyi_dosya, 'id': 'yol-gezen', 'ad': '<img src=x onerror=alert(1)>'})
        ekle('resim-degil', {**iyi_dosya, 'id': 'resim-degil', 'ref': base64.b64encode(b'<script>').decode()})
        for i in range(40): ekle(f'coklu-{i:02d}', {**iyi_dosya, 'id': f'coklu-{i:02d}', 'ad': f'Çoklu yayın {i:02d}', 'alanlar': [dict(a, x0=a['x0'] + 5 * i + 3, x1=a['x1'] + 5 * i + 3) for a in iyi_dosya['alanlar']]})
        dizin = json.dumps({'bicim': 1, 'formlar': liste}); (yayin / 'formlar.json').write_text(dizin); sj = json.loads((yayin / 'surum.json').read_text())
        def surum_yaz(ham): sj['formlar'] = {'yol': 'formlar.json', 'sha256': hashlib.sha256(ham).hexdigest(), 'adet': len(liste)}; (yayin / 'surum.json').write_text(json.dumps(sj))
        surum_yaz(b'baska bir dizin')  # özet tutmuyor: dizin hiç kullanılmaz
        konsol.clear(); pg = ac(b, adres=False, guncelle=True, viewport={'width': 1366, 'height': 900}); pg.wait_for_function("globalThis.Formlar && Formlar.durum.son !== ''", timeout=30000)
        k('formlar.json özeti surum.json ile tutmazsa hiçbir form alınmaz', pg.evaluate("Formlar.durum.son") == 'bozuk' and pg.evaluate("Formlar.sayi()") == 0, pg.evaluate("Formlar.durum.son")); pg.context.close()
        eski_surum = {a_: v for a_, v in sj.items() if a_ != 'formlar'}; (yayin / 'surum.json').write_text(json.dumps(eski_surum)); dizinler.clear()
        pg = ac(b, adres=False, guncelle=True); pg.wait_for_function("Formlar.durum.son !== ''", timeout=30000); k('surum.json form dizini bildirmiyorsa formlar.json istenmez (404 gürültüsü yok)', pg.evaluate("Formlar.durum.son") == 'yok' and not dizinler, dizinler); pg.context.close()
        surum_yaz(dizin.encode())
        konsol.clear(); pg = ac(b, adres=False, guncelle=True, viewport={'width': 1366, 'height': 900}); pg.wait_for_function("globalThis.Formlar && Formlar.durum.son === 'tamam'", timeout=60000); pg.wait_for_function(f"Formlar.etkin().length === Formlar.SINIR", timeout=60000)
        adlar = pg.evaluate("Tanit.tumu().map((s) => s.ad)")
        k('bozuk özet, şemasız, etiketli ad, JPEG olmayan form sessizce atlandı; panel açıldı', pg.evaluate("Formlar.sayi()") == 41 and not any('bozuk' in a or '<' in a for a in adlar) and not [x for x in konsol if 'pageerror' in x], (pg.evaluate("Formlar.sayi()"), adlar[:3]))
        k('100 form birikirse en çok SINIR tanesi hazır tutulur', pg.evaluate("Formlar.etkin().length") == 24 and pg.evaluate("Tanit.tumu().filter((s) => s.indirilen).length") == 24, pg.evaluate("Formlar.SINIR"))
        zaman = pg.evaluate("async () => { const t = performance.now(); await Promise.all(Tanit.tumu().map(Tanit.yukle)); return Math.round(performance.now() - t); }"); print('24 hazır formun yüklenmesi (Tanit.yukle): ', zaman, 'ms')
        pg.click(T('sekme-tara')); pg.click(T('hazir-formlar') + ' summary'); pg.wait_for_timeout(200); pg.screenshot(path=C / 'hazir-liste.png')
        ilk = pg.locator(T('hazir-sec')).first; ad0 = pg.evaluate("Formlar.etkin()[0].sablon.id"); pg.evaluate("document.querySelectorAll('[data-test=hazir-sec]').forEach((e) => { if (e.checked && e.getAttribute('aria-label').startsWith('Deneme')) e.click(); })"); pg.wait_for_timeout(400)
        k('kullanılmayan hazır form kapatılabilir', ad0 and pg.evaluate("Formlar.etkin().every((e) => !/^Deneme/.test(e.sablon.ad))"), pg.evaluate("Formlar.etkin().length"))
        pg.context.close(); b.close()
    k('konsol hatası yok', not [x for x in konsol if 'pageerror' in x or x.startswith('error')], konsol[:3]); k('alert yok, ağ yalnız yerel', not pen and not ag, (pen, ag[:3]))
except Exception:
    import traceback; traceback.print_exc(); k('betik sonuna kadar çalıştı', False, traceback.format_exc()[-300:])
    try: print('toast:', pg.inner_text('#toast'), '| konsol:', konsol[-3:])
    except Exception as e: print('toast okunamadı', e)
    print('konsol:', konsol[-4:]); print('istek:', [(u, len(d or '')) for u, d in istek][-3:]); istek and (C / 'son-istek.json').write_text(istek[-1][1])
finally:
    [p.kill() for p in procs]; sunucu.kapat()
print('Çıktılar:', C); sys.exit(0 if raporla({'t': S.liste}) else 1)
