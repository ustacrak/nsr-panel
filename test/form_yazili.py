#!/usr/bin/env python
"""form_uret.py'nin kâğıdı, ek olarak ELLE YAZILMIŞ ad (sol üst boşluk) ve imza (alt boşluk) ile: formun paylaşma önizlemesinde boyatma denemesi için.
  python test/form_yazili.py <çıktı.jpg> <öğrenci.json: {no, ad}>      (cv2, numpy)
"""
import json, sys, unicodedata
import cv2, numpy as np
from foto import SIDDET, bozul
from form_uret import ABC, PX, tyt
o = json.load(open(sys.argv[2], encoding='utf8')); rg = np.random.default_rng(11); im, alan = tyt(); mm = lambda v: int(round(v * PX))
cv2.putText(im, unicodedata.normalize('NFKD', o['ad'].replace('ı', 'i')).encode('ascii', 'ignore').decode(), (mm(6), mm(18)), cv2.FONT_HERSHEY_SCRIPT_COMPLEX, 1.7, (30, 30, 30), 3, cv2.LINE_AA)  # sol üst: kâğıdın boş yeri
cv2.putText(im, 'imza', (mm(100), mm(291)), cv2.FONT_HERSHEY_SCRIPT_COMPLEX, 1.5, (40, 40, 40), 3, cv2.LINE_AA)  # alt boşluk
for a in alan:  # numarası ve adı işaretli, cevaplar rastgele
    x, y, dx, dy, r = a['mm']
    def nokta(i, j): cv2.circle(im, (int((x + j * dx + rg.normal(0, .15)) * PX), int((y + i * dy + rg.normal(0, .12)) * PX)), int(r * rg.uniform(.8, 1) * PX), (60, 60, 60), -1, cv2.LINE_AA)
    if a['tur'] == 'no': [nokta(int(c), j) for j, c in enumerate(o['no'])]
    elif a['tur'] == 'ad': [nokta(ABC.index(c), j) for j, c in enumerate(o['ad'].replace('i', 'İ').upper()[:18]) if c in ABC]
    elif a['tur'] == 'kitapcik': nokta(0, 1)
    elif a['tur'] == 'cevap': [nokta(i, int(rg.integers(5))) for i in range(a['bek'][0])]
cv2.imwrite(sys.argv[1], bozul(im, SIDDET['kolay'], rg, PX))
