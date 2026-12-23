#!/usr/bin/env python
"""Uydurma "yayınevi" TYT formu (pembe, senkron çizgili, ad harf ızgaralı). Doğrudan çalıştırılırsa verilen öğrenciler için doldurulmuş fotoğraflar yazar:
  python test/form_uret.py <klasör> <öğrenciler.json: [{no, ad}]>   → klasör/f0.jpg… + dogru.json, bos.json (alan kutuları)
"""
import json, sys
import cv2, numpy as np
from foto import SIDDET, bozul
PX = 200 / 25.4; ABC = 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ'


def tyt():  # Türk yayınevi tarzı: pembe, sol kenarda senkron, 1-9-0 sıralı numara, ad harf ızgarası
    im = np.full((2339, 1654, 3), 255, np.uint8); R = (150, 110, 235); mm = lambda v: int(round(v * PX)); alan = []
    def y(s, x, yy, b=.42, c=R, k=1): cv2.putText(im, s, (mm(x), mm(yy)), cv2.FONT_HERSHEY_SIMPLEX, b, c, k, cv2.LINE_AA)
    def izgara(tur, ad, x, yy, sat, sut, dx, dy, harf, no=None, r=1.75, **ek):
        for i in range(sat):
            if no is not None: y(str(no + i), x - 8, yy + i * dy + 1, .42, (60, 60, 60))
            for j in range(sut):
                cv2.circle(im, (mm(x + j * dx), mm(yy + i * dy)), mm(r), R, 2, cv2.LINE_AA); y(harf(i, j), x + j * dx - .9, yy + i * dy + .9, .36)
        alan.append({'mm': [x, yy, dx, dy, r], 'tur': tur, 'ad': ad, 'k': [(x - 3) / 210, (yy - 3) / 297, ((sut - 1) * dx + 6) / 210, ((sat - 1) * dy + 6) / 297], 'bek': [sat, sut], **ek})
    for i in range(56): cv2.rectangle(im, (mm(4), mm(12 + i * 4.9)), (mm(7.5), mm(13.3 + i * 4.9)), (20, 20, 20), -1)
    for x0, y0, x1, y1 in ((12, 8, 200, 16), (12, 20, 88, 25), (92, 20, 130, 25)): cv2.rectangle(im, (mm(x0), mm(y0)), (mm(x1), mm(y1)), R, -1)
    y('DENEME YAYINLARI  TYT CEVAP KAGIDI', 40, 13.5, .9, (255, 255, 255), 2); y('AD SOYAD', 14, 24, .5, (255, 255, 255)); y('OGRENCI NO', 94, 24, .5, (255, 255, 255))
    izgara('ad', 'ad', 15, 29, 29, 18, 4.1, 2.85, lambda i, j: 'ABCCDEFGGHIIJKLMNOOPRSSTUUVYZ'[i], r=1.15)
    izgara('no', 'no', 96, 29, 10, 7, 4.8, 4.5, lambda i, j: str((i + 1) % 10), r=1.6, ilk=1)
    y('KITAPCIK', 150, 24, .5); izgara('kitapcik', 'k', 152, 30, 1, 4, 8, 5, lambda i, j: 'ABCD'[j])
    h = lambda i, j: 'ABCDE'[j]
    for ad, x, n in (('Türkçe', 24, 40), ('Sosyal', 72, 25), ('Matematik', 120, 40), ('Fen', 168, 20)):
        y(ad.replace('ü', 'u').replace('ç', 'c'), x, 114, .55, (120, 60, 200), 2); izgara('cevap', ad, x, 119, n, 5, 5.6, 4.05, h, 1, r=1.5)
    return im, alan


if __name__ == '__main__':
    D, og = sys.argv[1], json.load(open(sys.argv[2], encoding='utf8')); rg = np.random.default_rng(3); im, alan = tyt(); dogru = []
    for n, o in enumerate(og):
        k = im.copy(); c = {}
        def nokta(a, i, j): x, y, dx, dy, r = a['mm']; cv2.circle(k, (int((x + j * dx + rg.normal(0, .15)) * PX), int((y + i * dy + rg.normal(0, .12)) * PX)), int(r * rg.uniform(.8, 1) * PX), (int(rg.integers(40, 95)),) * 3, -1, cv2.LINE_AA)
        for a in alan:
            if a['tur'] == 'no': [nokta(a, (int(x) - 1) % 10, j) for j, x in enumerate(o['no'])]
            elif a['tur'] == 'ad': [nokta(a, ABC.index(x), j) for j, x in enumerate(o['ad'].replace('i', 'İ').upper()[:18]) if x in ABC]
            elif a['tur'] == 'kitapcik': nokta(a, 0, n % 4)
            else:
                v = [int(rg.integers(6)) for _ in range(a['bek'][0])]; [nokta(a, i, x) for i, x in enumerate(v) if x < 5]; c[a['ad']] = ''.join('ABCDE '[x] for x in v)
        f = bozul(k, SIDDET['kolay' if n == 0 else 'orta'], rg, PX)
        if n == 2: f = cv2.rotate(f, cv2.ROTATE_180)
        cv2.imwrite(f'{D}/f{n}.jpg', f); dogru.append({'k': 'ABCD'[n % 4], 'c': list(c.values())})
    json.dump(dogru, open(D + '/dogru.json', 'w')); json.dump(alan, open(D + '/alan.json', 'w'))
