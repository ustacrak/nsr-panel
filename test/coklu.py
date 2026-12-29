#!/usr/bin/env python
"""Bir A4'e 2, 3, 4 optik uçtan uca: basılır (gerçek PDF), işaretlenir, kesilmeden taranır (düz, ters, yan) ve kesilip telefonla çekilir; hepsi doğru okunmalı.
  python test/coklu.py [çıktı] [tohum]     (playwright, poppler; CV_PYTHON: opencv'li python)
"""
import base64, json, os, random, subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from ortak import BASLANGIC_JS, KOK, Sonuclar, Sunucu, raporla, sayfa_izle, tarayici_baslat
C = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(prefix='nsr-coklu-')); C.mkdir(parents=True, exist_ok=True); rg = random.Random(int(sys.argv[2]) if len(sys.argv) > 2 else 4)
PY = os.environ.get('CV_PYTHON', str(Path.home() / 'miniconda3/envs/genel/bin/python')); T = lambda a: f'[data-test={a}]'; S = Sonuclar('coklu'); k = S.kontrol
subprocess.run(['node', KOK / 'test' / 'kagit-uret.mjs', C / 'okul.json'], check=True, stdout=subprocess.DEVNULL); okul = json.loads((C / 'okul.json').read_text())
KISA = {'sik': 5, 'bolumler': [{'ad': 'Matematik', 'soru': 30}, {'ad': 'Fen', 'soru': 30}]}
CV = r'''
import sys, json, cv2, numpy as np
sys.path.insert(0, sys.argv[1]); from foto import SIDDET, bozul
C, n = sys.argv[2], sys.argv[3]; hucre = json.loads(sys.argv[4]); rg = np.random.default_rng(int(sys.argv[5])); im = [cv2.imread(f'{C}/b{n}-{i}.png') for i in range(1, 3)]; PX = 300 / 25.4
for i, a in enumerate(im):
    a = cv2.warpAffine(a, cv2.getRotationMatrix2D((a.shape[1] / 2, a.shape[0] / 2), rg.uniform(-.8, .8), 1), a.shape[1::-1], borderValue=(255, 255, 255)); a = np.roll(a, int(rg.integers(-18, 18)), 1)
    g = cv2.cvtColor(a, cv2.COLOR_BGR2GRAY)
    for ad, r in (('duz', None), ('ters', cv2.ROTATE_180), ('yan', cv2.ROTATE_90_CLOCKWISE)): cv2.imwrite(f'{C}/t{n}-{ad}-{i}.jpg', g if r is None else cv2.rotate(g, r), [cv2.IMWRITE_JPEG_QUALITY, 80])
sey = ['kolay', 'orta']; z = 0
for i, a in enumerate(im):
    for x, y, w, h, yan in hucre:
        p = a[int(y * PX):int((y + h) * PX), int(x * PX):int((x + w) * PX)]
        if p.mean() > 253.5: continue
        if yan: p = cv2.rotate(p, cv2.ROTATE_90_COUNTERCLOCKWISE)
        cv2.imwrite(f'{C}/f{n}-{z}.jpg', bozul(p, SIDDET[sey[z % 2]], rg, p.shape[1] / 210), [cv2.IMWRITE_JPEG_QUALITY, 90]); z += 1
'''
sunucu = Sunucu(); _, url = sunucu.kopya('t'); konsol, ag, pen = [], [], []
with sync_playwright() as p:
    b = tarayici_baslat(p)
    for n in [int(x) for x in os.environ.get('KACLI', '2 3 4').split()]:
        ctx = b.new_context(viewport={'width': 1366, 'height': 900}, locale='tr-TR'); ctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}"); pg = ctx.new_page(); sayfa_izle(pg, konsol, ag, pen); pg.goto(url); pg.reload(); pg.wait_for_selector('html[data-hazir]')
        v = json.loads(json.dumps(okul))
        if n > 2: v['oturumlar'][0]['sinavlar'][0]['form'] = KISA
        (C / 'o.json').write_text(json.dumps(v)); pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'o.json')); pg.click(T('pencere-tamam')); pg.evaluate("location.hash = '#/sonuc/tytoturum'"); pg.wait_for_selector(T('yazdir'))
        pg.click(T('yazdir')); pg.click(T('yazdir-optik')); pg.select_option(T('optik-salon'), index=1)
        if n == 2: k('125 soruluk TYT: 2 seçilebiliyor, 3 ve 4 kapalı', pg.locator(T('optik-sayfada-2')).is_enabled() and pg.locator(T('optik-sayfada-3')).is_disabled() and pg.locator(T('optik-sayfada-4')).is_disabled())
        pg.click(T(f'optik-sayfada-{n}')); pg.screenshot(path=C / f'secim{n}.png'); pg.evaluate('window.__yazdirildi = 0'); pg.click(T('pencere-tamam')); pg.wait_for_function('window.__yazdirildi > 0')
        # ilk iki yaprağın bütün formları işaretlenir (basılan yuvarlağın tam yerine, kalem gibi hafif kayık)
        dogru = pg.evaluate(r'''([n, tohum]) => { let t = tohum; const r = () => (t = (t * 16807) % 2147483647) / 2147483647, D = {}, F = Object.values(NSR.veri().oturumlar[0].formlar).find((f) => f.sayfada === n), d = Kagit.optik(F), kt = Kagit.kitapcik(F);
          const nokta = (e, x, y, q) => { const i = document.createElement('i'); i.style.cssText = `position:absolute;border-radius:50%;background:#3a3a3a;left:${x - q * .85 + (r() - .5) * q * .3}mm;top:${y - q * .85 + (r() - .5) * q * .3}mm;width:${q * 1.7}mm;height:${q * 1.7}mm`; e.append(i); };
          [...document.querySelectorAll('#yazdir > .coklu')].slice(0, 2).forEach((s) => s.querySelectorAll('.o-kucuk').forEach((e) => { const no = e.querySelector('.o-bilgi b').textContent, c = F.bolumler.map(() => ''); for (const q of d.sorular) { const v = r() < .12 ? -1 : Math.floor(r() * F.sik); if (v >= 0) nokta(e, q.x + d.sikX(v), q.y, d.r); c[q.bolum] += v < 0 ? ' ' : 'ABCDE'[v]; } const z = Math.floor(r() * 4); nokta(e, kt.x + z * kt.ara, kt.y, kt.r); D[no] = [c, 'ABCD'[z]]; })); return D; }''', [n, rg.randrange(1, 10 ** 6)])
        yaprak = pg.locator('#yazdir > .coklu').count(); pg.pdf(path=C / f'b{n}.pdf', prefer_css_page_size=True, print_background=True); subprocess.run(['pdftoppm', '-r', '300', '-l', '2', '-png', C / f'b{n}.pdf', C / f'b{n}'], check=True)
        for f in C.glob(f'b{n}-*.png'): f.rename(C / f'b{n}-{int(f.stem.split("-")[1])}.png')
        bilgi = subprocess.run(['pdfinfo', C / f'b{n}.pdf'], capture_output=True, text=True).stdout; say = int(bilgi.split('Pages:')[1].split()[0]); k(f"{n}'li: yaprak sayısı tutuyor, taşan sayfa yok", say == yaprak + 3 and yaprak == -(-30 // n), (say, yaprak))
        hucre = pg.evaluate('(n) => { const k = Kagit.KUCUK[n]; return k.hucre.map(([x, y]) => [x, y, (k.yan ? 297 : 210) * k.olcek, (k.yan ? 210 : 297) * k.olcek, k.yan]); }', n); subprocess.run([PY, '-c', CV, str(KOK / 'test'), str(C), str(n), json.dumps(hucre), '7'], check=True); pg.evaluate("window.dispatchEvent(new Event('afterprint'))")
        op = lambda: pg.evaluate('NSR.veri().oturumlar[0].optik || {}')
        def oku(ad, dosyalar, yol='tarama-dosya'):
            pg.evaluate('NSR.veri().oturumlar[0].optik = {}'); pg.click(T('sekme-tara'))
            if pg.locator('text=Listeyi temizle').count(): pg.click('text=Listeyi temizle')
            pg.evaluate("window.__oz = 0"); 
            if yol: pg.set_input_files(T(yol), [str(x) for x in dosyalar])
            else: pg.evaluate("(l) => { l.forEach(([ad, b], i) => setTimeout(() => window.nsrDosya(ad, 'image/jpeg', 'data:image/jpeg;base64,' + b), i * 60)); }", [[x.name, base64.b64encode(x.read_bytes()).decode()] for x in dosyalar])
            pg.wait_for_function('() => { const h = Tara._havuz(); return document.querySelector("[data-test=toplu-ozet]") && !document.querySelector("[data-test=islem]"); }', timeout=90000); pg.wait_for_timeout(700); pg.wait_for_function('() => !document.querySelector("[data-test=islem]")', timeout=90000); o = op()
            yanlis = {no: sum(a != b for x, y in zip(c, o[no]['c']) for a, b in zip(x, y)) + (kt != o[no]['k']) for no, (c, kt) in dogru.items() if no in o}; bakilacak = sum(x['s'] for x in o.values())
            k(f"{n}'li {ad}: {len(dogru)} formun hepsi doğru okundu", len(o) == len(dogru) and not any(yanlis.values()), (len(o), len(dogru), {a: x for a, x in yanlis.items() if x}, pg.inner_text(T('toplu-ozet'))[:200])); print(f"  {n}'li {ad}: {len(o)}/{len(dogru)} form, bakılacak {bakilacak}")
        for ad in ('duz', 'ters', 'yan'): oku('kesilmeden ' + ad, sorted(C.glob(f't{n}-{ad}-*.jpg')))
        oku('kesilip telefonla, birlikte seçilen fotoğraflar', sorted(C.glob(f'f{n}-*.jpg')), 'foto-dosya'); oku('galeriden paylaşılan fotoğraflar (tek tek gelir)', sorted(C.glob(f'f{n}-*.jpg')), None); pg.screenshot(path=C / f'tara{n}.png'); ctx.close()
    b.close()
k('konsol hatası yok', not konsol, konsol[:3]); sunucu.kapat(); print('Çıktılar:', C); sys.exit(0 if raporla({'t': S.liste}) else 1)
