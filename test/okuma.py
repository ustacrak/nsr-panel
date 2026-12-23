#!/usr/bin/env python
"""Kamera okuma testi: basılmış PDF sayfalarına bilinen işaretler konur, telefon fotoğrafı gibi bozulur, okuyucunun sonucu doğruyla karşılaştırılır.
  python test/okuma.py <okul.json (basıldıktan sonraki yedek)> <kroki.pdf> <optik.pdf> [adet] [tohum]     (cv2, numpy, pdftoppm gerekir)
"""
import json, os, subprocess, sys, tempfile
import cv2, numpy as np
from foto import SIDDET, bozul
okul, kroki, optik = sys.argv[1:4]; N = int(sys.argv[4]) if len(sys.argv) > 4 else 12
rg = np.random.default_rng(int(sys.argv[5]) if len(sys.argv) > 5 else 7)
BU = os.path.dirname(os.path.abspath(__file__)); D = tempfile.mkdtemp(prefix='okuma-')
node = lambda *a: json.loads(subprocess.run(['node', BU + '/okuma-duzen.mjs', *a], capture_output=True, text=True, check=True).stdout)
duzen = node('duzen', okul); PX = 200 / 25.4


def sayfa(pdf, i):
    subprocess.run(['pdftoppm', '-r', '200', '-f', str(i), '-l', str(i), '-png', '-singlefile', pdf, D + '/s'], check=True)
    return cv2.imread(D + '/s.png')


def qr_oku(im):
    t = cv2.QRCodeDetector().detectAndDecode(cv2.copyMakeBorder(im[int(6*PX):int(33*PX), int(15*PX):int(42*PX)], 20, 20, 20, 20, cv2.BORDER_CONSTANT, value=(255, 255, 255)))[0]
    return t.split(':')


def cizgi(im, pts, kalin, koyu):
    p = np.array([[int(x * PX * 16), int(y * PX * 16)] for x, y in pts], np.int32)
    cv2.polylines(im, [p], False, (koyu,) * 3, max(1, int(round(kalin * PX))), cv2.LINE_AA, 4)


def karala(im, k):  # yoklama kutusu: çarpı, tik ya da karalama; elle, kutudan taşabilir
    x, y, b = k['x'], k['y'], k['b']; j = lambda s=.4: rg.normal(0, s); koyu = int(rg.integers(20, 95)); kal = rg.uniform(.35, .7); t = rg.integers(3)
    if t == 0:
        cizgi(im, [(x + .5 + j(), y + .5 + j()), (x + b - .5 + j(), y + b - .5 + j())], kal, koyu); cizgi(im, [(x + b - .5 + j(), y + .5 + j()), (x + .5 + j(), y + b - .5 + j())], kal, koyu)
    elif t == 1:
        cizgi(im, [(x + .6 + j(.2), y + b * .5 + j(.2)), (x + b * .42 + j(.2), y + b - .7 + j(.2)), (x + b + .4 + j(), y + .2 + j())], kal + .15, koyu)
    else:
        cizgi(im, [(x + .5 + (b - 1) * (i % 2) + j(.2), y + .5 + (b - 1) * i / 8 + j(.15)) for i in range(9)], kal, koyu)


def doldur(im, x, y, r):  # optik yuvarlağı: kurşun kalem, tam ortalı değil
    c = (int((x + rg.normal(0, .22)) * PX * 16), int((y + rg.normal(0, .2)) * PX * 16)); k = int(rg.integers(35, 115))
    cv2.ellipse(im, c, (int(r * rg.uniform(.75, 1.02) * PX * 16), int(r * rg.uniform(.7, 1.0) * PX * 16)), float(rg.uniform(0, 180)), 0, 360, (k,) * 3, -1, cv2.LINE_AA, 4)


isler, dogru = [], {}
def ekle(ad, im, s):
    f = bozul(im, SIDDET[s], rg, PX); ham = f'{D}/{ad}.ham'; cv2.cvtColor(f, cv2.COLOR_BGR2RGBA).tofile(ham); isler.append({'ad': ad, 'ham': ham, 'w': f.shape[1], 'h': f.shape[0]})
    if len(isler) in (3, 2 * N + 3): cv2.imwrite(os.environ.get('ORNEK', D) + f'/ornek-{ad}.jpg', f)


ky = int(subprocess.run(f"pdfinfo '{kroki}' | awk '/Pages/{{print $2}}'", shell=True, capture_output=True, text=True).stdout); oy = int(subprocess.run(f"pdfinfo '{optik}' | awk '/Pages/{{print $2}}'", shell=True, capture_output=True, text=True).stdout)
for i in range(N):
    s = list(SIDDET)[i % 3]
    im = sayfa(kroki, i % ky + 1); q = qr_oku(im); yer = [y for y in duzen['yoklama'][q[2] + ':' + q[3]] if y['no']]
    yok = {y['no'] for y in yer if rg.random() < .15}
    for y in yer:
        if y['no'] in yok: karala(im, y)
    onay = bool(rg.random() < .7)
    if onay: karala(im, duzen['onay'])
    ad = f'y{i}-{s}'; dogru[ad] = {'yok': yok, 'hepsi': {y['no'] for y in yer}, 'onay': onay}; ekle(ad, im, s)
for i in range(N):
    s = list(SIDDET)[i % 3]; yedek = i % 6 == 5
    im = sayfa(optik, oy - (i % 3) if yedek else i % (oy - 3) + 1); q = qr_oku(im); d = duzen['optik'][q[2]]; c = {}
    for S in d['sorular']:
        r = rg.random(); n = len(S['x'])
        if r < .1: v = ' '
        elif r < .13:
            a, b = rg.choice(n, 2, replace=False); doldur(im, S['x'][a], S['y'], d['r']); doldur(im, S['x'][b], S['y'], d['r']); v = '*'
        else: a = int(rg.integers(n)); doldur(im, S['x'][a], S['y'], d['r']); v = 'ABCDE'[a]
        c[S['b']] = c.get(S['b'], '') + v
    kt = int(rg.integers(4)); doldur(im, *d['kitapcik'][kt], d['r']); no = q[4]
    if yedek:
        no = str(int(rg.integers(101, 700))); g = d['no']
        for h, x in enumerate(no): doldur(im, g['x'] + h * g['dx'], g['y'] + int(x) * g['dy'], g['r'])
    ad = f'o{i}-{s}'; dogru[ad] = {'c': [c[k] for k in sorted(c)], 'k': 'ABCD'[kt], 'no': no}; ekle(ad, im, s)

json.dump(isler, open(D + '/l.json', 'w')); sonuc = node('oku', okul, D + '/l.json')
T = {}; kotu = 0
for r in sonuc:
    d = dogru[r['ad']]; s = r['ad'].split('-')[1]; t = T.setdefault((r['ad'][0], s), dict(sayfa=0, okunan=0, isaret=0, yanlis=0, belirsiz=0, ms=0)); t['sayfa'] += 1; t['ms'] += r['ms']
    if r.get('hata'): print('OKUNMADI', r['ad'], r['hata'][:200], r['ileti']); continue
    t['okunan'] += 1
    if r['tur'] == 'yoklama':
        for no in d['hepsi']:
            v = r['kisi'].get(no, {}).get('d'); t['isaret'] += 1
            if v == 'belirsiz': t['belirsiz'] += 1
            elif (v == 'yok') != (no in d['yok']): t['yanlis'] += 1; print('  yanlış', r['ad'], no, v)
        if r['onay'] != d['onay']: t['yanlis'] += 1; print('  onay yanlış', r['ad'])
    else:
        a, b = ''.join(d['c']), ''.join(r['optik']['c']); t['isaret'] += len(a); f = [(i, x, y) for i, (x, y) in enumerate(zip(a, b)) if x != y]; t['yanlis'] += len(f); t['belirsiz'] += r['supheli']
        if f: print('  yanlış', r['ad'], f[:6])
        if r['no'] != d['no'] or r['optik']['k'] != d['k']: t['yanlis'] += 1; print('  kimlik/kitapçık', r['ad'], r['no'], d['no'], r['optik']['k'], d['k'])
for (a, s), t in sorted(T.items()):
    print({'y': 'yoklama', 'o': 'optik'}[a], s.ljust(5), f"okunan sayfa {t['okunan']}/{t['sayfa']} · işaret {t['isaret']} · yanlış {t['yanlis']} · bakılacak {t['belirsiz']} · {t['ms']/t['sayfa']:.0f} ms/sayfa")
    kotu += (s != 'zor') and (t['okunan'] < t['sayfa'] or t['yanlis'] > t['isaret'] * .002)
subprocess.run(['rm', '-rf', D]); sys.exit(1 if kotu else 0)
