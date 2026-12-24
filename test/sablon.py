#!/usr/bin/env python
"""Hazır (yayınevi) optik formu testi: boş form FOTOĞRAFTAN tanıtılır, rastgele doldurulmuş formlar bozuk fotoğraflardan okunur.
  python test/sablon.py [adet] [tohum] [form_klasörü]      (cv2, numpy; klasörde ek gerçek form resimleri olabilir)
"""
import json, os, subprocess, sys, tempfile
import cv2, numpy as np
from foto import SIDDET, bozul
from form_uret import ABC, tyt
N = int(sys.argv[1]) if len(sys.argv) > 1 else 6; rg = np.random.default_rng(int(sys.argv[2]) if len(sys.argv) > 2 else 5); EK = sys.argv[3] if len(sys.argv) > 3 else ''
D = tempfile.mkdtemp(prefix='sablon-'); BU = os.path.dirname(os.path.abspath(__file__)); PX = 200 / 25.4


def node(l):
    json.dump(l, open(D + '/l.json', 'w')); return json.loads(subprocess.run(['node', BU + '/sablon-oku.mjs', D + '/l.json'], stdout=subprocess.PIPE, text=True, check=True).stdout)


def ham(im, ad):
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY); g.tofile(f'{D}/{ad}.ham'); return {'ham': f'{D}/{ad}.ham', 'w': g.shape[1], 'h': g.shape[0]}


def dosya(ad, don, alanlar):
    im = cv2.imread(f'{EK}/{ad}.png'); h, w = im.shape[:2]
    if don: im = cv2.rotate(im, cv2.ROTATE_90_COUNTERCLOCKWISE)
    H, W = im.shape[:2]; return im, [{**a, 'k': [a['p'][0] / W, a['p'][1] / H, (a['p'][2] - a['p'][0]) / W, (a['p'][3] - a['p'][1]) / H]} for a in alanlar]


formlar = {'Türk tarzı TYT': tyt()}
if EK:
    c = lambda ad, *p, bek: {'tur': 'cevap', 'ad': ad, 'p': p, 'bek': list(bek)}
    formlar['pembe (gerçek)'] = dosya('msu-10-pembe', False, [c('A', 797, 838, 962, 1006, bek=(3, 5)), c('A', 1029, 838, 1196, 1006, bek=(3, 5)), c('A', 1259, 101, 1428, 1004, bek=(14, 5)), c('A', 1493, 101, 1662, 1004, bek=(14, 5)),
                                                                      {'tur': 'no', 'ad': 'no', 'ilk': 0, 'p': (468, 138, 736, 471), 'bek': [10, 8]}])
    formlar['yeşil (gerçek, bulanık)'] = dosya('msu-131-yesil', False, [c('A', 804, 97, 972, 1002, bek=(14, 5)), c('A', 1040, 97, 1214, 1002, bek=(14, 5)), c('A', 1276, 97, 1450, 1002, bek=(14, 5)), c('A', 1510, 97, 1684, 1002, bek=(14, 5))])
    formlar['mavi (gerçek, soluk)'] = dosya('msu-82-mavi', True, [c('A', 1163, 616, 1345, 2126, bek=(23, 5)), c('A', 1423, 616, 1605, 2126, bek=(23, 5))])

kotu = 0
for ad, (im, alan) in formlar.items():
  for oto in ([0, 1] if ad.startswith('Türk') else [0]):
    th = ham(im, 'temiz'); temiz = node([{'ref': th, 'alanlar': alan}])[0]
    tan = [(a and [a['satir'], a['sutun']]) for a in temiz['alanlar']]
    if tan != [a['bek'] for a in alan]: print(ad, '· ızgara yanlış (temiz):', tan, [a['bek'] for a in alan]); kotu += 1; continue
    e = [(a['ad'], a['elle']) for a in temiz['alanlar'] if a.get('elle')]
    if e: print('  ', ad, 'temiz taramada sayısı elle düzeltilen:', e)
    ox, oy = im.shape[1] / temiz['w'], im.shape[0] / temiz['h']; fot, dogru = [], []
    for i in range(N * 3):
        k = im.copy(); D1 = {'c': {}, 'no': '', 'k': '', 'ad': ''}
        def nokta(a, r, s):
            x, y = temiz['merkez'][a][r][s]; rw, rh = temiz['alanlar'][a]['rw'] * ox, temiz['alanlar'][a]['rh'] * oy
            cv2.ellipse(k, (int((x * ox + rg.normal(0, rw * .1)) * 16), int((y * oy + rg.normal(0, rh * .1)) * 16)), (int(rw * rg.uniform(.75, 1) * 16), int(rh * rg.uniform(.75, 1) * 16)), 0, 0, 360, (int(rg.integers(35, 105)),) * 3, -1, cv2.LINE_AA, 4)
        for z, a in enumerate(alan):
            sat, sut = a['bek']
            if a['tur'] == 'cevap':
                for r in range(sat):
                    u = rg.random()
                    if u < .12: v = ' '
                    elif u < .15: p, q = rg.choice(sut, 2, replace=False); nokta(z, r, p); nokta(z, r, q); v = '*'
                    else: p = int(rg.integers(sut)); nokta(z, r, p); v = 'ABCDE'[p]
                    D1['c'][a['ad']] = D1['c'].get(a['ad'], '') + v
            elif a['tur'] == 'ad':
                D1['ad'] = ''.join(rg.choice(list(ABC), int(rg.integers(3, 9)))) + ' ' + ''.join(rg.choice(list(ABC), int(rg.integers(3, 8))))
                for j, x in enumerate(D1['ad']):
                    if x != ' ': nokta(z, ABC.index(x), j)
            elif a['tur'] == 'no':
                D1['no'] = str(int(rg.integers(100, 10 ** min(4, sut))))
                for j, x in enumerate(D1['no']): nokta(z, (int(x) - a.get('ilk', 0)) % 10, j)
            else: p = int(rg.integers(sut)); nokta(z, 0, p); D1['k'] = 'ABCD'[p]
        if i == 0: ilk = (k.copy(), D1)
        s = list(SIDDET)[i % 3]; f = bozul(k, SIDDET[s], rg, PX)
        if i % 5 == 4: f = cv2.rotate(f, cv2.ROTATE_180)  # ters tutulmuş kâğıt
        if i == 1 and os.environ.get('ORNEK'): cv2.imwrite(os.environ['ORNEK'] + f'/form-{len(ad)}.jpg', f)
        fot.append(ham(f, f'f{i}')); dogru.append((s, D1))
    foto_ref = bozul(ilk[0], SIDDET['kolay'], rg, PX)  # tanıtılan form boş değil, doldurulmuş ilk form
    r = node([{'ref': ham(foto_ref, 'ref'), 'alanlar': [{**a, 'bek_': a['bek']} for a in alan], 'fotolar': fot, 'kendi': 1, 'oto': oto, 'dogru': {'ref': th, 'alanlar': temiz['alanlar']}}])[0]
    if r.get('hata') or [a and [a['satir'], a['sutun']] for a in r['alanlar']] != [a['bek'] for a in alan]: print(ad, '· ızgara yanlış (fotoğraf):', [(a and [a['satir'], a['sutun']]) for a in r['alanlar']]); kotu += 1; continue
    if ''.join(r['kendi']['cevaplar']) != ''.join(ilk[1]['c'].values()) or r['kendi']['no'] != ilk[1]['no']: print('  ', ad, 'tanıtılan formun kendisi yanlış okundu', sum(x != y for x, y in zip(''.join(r['kendi']['cevaplar']), ''.join(ilk[1]['c'].values()))), r['kendi']['no'], ilk[1]['no'])
    if oto and [a['ilk'] for a in r['alanlar'] if a['tur'] == 'no'] != [a.get('ilk', 0) for a in alan if a['tur'] == 'no']: print('ilk rakam yanlış'); kotu += 1
    e = [(a['ad'], a['elle']) for a in r['alanlar'] if a.get('elle')]
    if e: print('  ', ad, 'dolu fotoğrafta sayısı elle düzeltilen:', e)
    T = {}
    for (s, d), o in zip(dogru, r['fotolar']):
        t = T.setdefault(s, [0] * 6); t[0] += 1; t[5] += o['ms']
        if o.get('hata'): print('  ', ad, s, o['hata'][:200]); continue
        t[1] += 1; a, b = ''.join(d['c'].values()), ''.join(o['cevaplar']); f = [(i, x, y) for i, (x, y) in enumerate(zip(a, b)) if x != y]; t[2] += len(a); t[3] += len(f); t[4] += o['supheli']
        if f: print('  ', ad, s, 'yanlış', f[:6], 'güven %.3f' % o['guven'])
        if (d['no'] and o['no'] != d['no']) or o['kitapcik'] != d['k'] or o['ad'] != d['ad']: t[3] += 1; print('  ', ad, s, 'kimlik', d['no'], o['no'], d['k'], o['kitapcik'], '|', d['ad'], '|', o['ad'])
    for s, t in T.items():
        print(f"{ad}{' · bölümleri kendi buldu' if oto else ''} · {s}: okunan {t[1]}/{t[0]} · cevap {t[2]} · yanlış {t[3]} · bakılacak {t[4]} · {t[5] / t[0]:.0f} ms"); kotu += s != 'zor' and (t[1] < t[0] or t[3] > t[2] * .003)
subprocess.run(['rm', '-rf', D]); sys.exit(1 if kotu else 0)
