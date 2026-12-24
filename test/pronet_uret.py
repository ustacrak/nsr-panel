#!/usr/bin/env python
"""Hazır tanınan ProNET YKS-1 düzeninde uydurma doldurulmuş kâğıtlar ve elde değiştirilen kâğıtların kamera videosu.
  python test/pronet_uret.py <klasör> <kisiler.json: [{no, ad, sinif, sube, tc, alan, kitapcik}]> [kâğıt başına sn]   → k.mjpeg, dogru.json, p0.png…
"""
import json, subprocess, sys
from pathlib import Path
import cv2, numpy as np
KOK = Path(__file__).resolve().parent.parent; D = Path(sys.argv[1]); og = json.loads(Path(sys.argv[2]).read_text()); SN = float(sys.argv[3]) if len(sys.argv) > 3 else 1.2; FPS = 15; rg = np.random.default_rng(4)
js = "await import('%s/src/sablon.js');await import('%s/src/hazir.js');const h=Hazir.liste()[0];console.log(JSON.stringify(h.sablon.alanlar.map(a=>({...a,m:Array.from({length:a.satir},(_,i)=>Array.from({length:a.sutun},(_,j)=>Sablon.merkez(a,i,j)))}))))" % (KOK, KOK)
al = json.loads(subprocess.run(['node', '--input-type=module', '-e', js], capture_output=True, text=True, check=True).stdout)
ABC = 'ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ'; SUBE = 'ABCDEFGHIİJKLMNOÖPRS'; Z = 1.5; W, H = int(1200 * Z), int(1700 * Z); R = 9.3 * Z; TON = (120, 120, 120)
P = lambda x, y: (int(round(x * Z)), int(round(y * Z)))
def yazi(im, s, x, y, b, c=TON, k=1): cv2.putText(im, s, P(x, y), cv2.FONT_HERSHEY_SIMPLEX, b, c, k, cv2.LINE_AA)
def bos():
    im = np.full((H, W, 3), 250, np.uint8)
    for x0, y0, x1, y1, s in ((8, 68, 1192, 1646, ''), (27, 502, 306, 531, 'T.C. KIMLIK NO'), (24, 828, 484, 858, 'ADI - SOYADI'), (306, 94, 483, 123, 'OGRENCI NO'), (511, 502, 663, 551, 'TURKCE'), (666, 502, 815, 551, 'SOSYAL'), (818, 502, 965, 551, 'MATEMATIK'), (968, 502, 1121, 551, 'FEN'), (511, 94, 1122, 148, 'DENEME SINAVI CEVAP KAGIDI')):
        cv2.rectangle(im, P(x0, y0), P(x1, y1), (170, 170, 170), 2 if not s else -1)
        if s: yazi(im, s, x0 + 8, y1 - 9, .6, (255, 255, 255), 2)
    for i in range(58): y = 157 + (1609 - 157) * i / 57; cv2.rectangle(im, P(1144, y - 5), P(1168, y + 5), (25, 25, 25), -1)
    for a in al:
        for i, s in enumerate(a['m']):
            for j, (x, y) in enumerate(s):
                t = a['tur']; h = 'ABCDE'[j] if t == 'cevap' else 'ABCD'[j] if t in ('kitapcik', 'alan', 'oturum') else 'ABCCDEFGGHIIJKLMNOOPRSSTUUVYZ'[i] if t == 'ad' else 'ABCDEFGHIIJKLMNOOPRS'[j * 10 + i] if t == 'sube' else ['9', '10', '11', '12', 'M'][i] if t == 'sinif' else str(i)
                cv2.circle(im, P(x, y), int(R), TON, 2, cv2.LINE_AA); yazi(im, h, x - (4 if len(h) < 2 else 7), y + 4, .42)
            if a['tur'] == 'cevap': yazi(im, str(i + 1), s[0][0] - 27, s[0][1] + 5, .45, (60, 60, 60))
    return im
def kagit(o):
    im = bos(); c = []
    def nokta(m, i, j):
        x, y = m[i][j]; u, v = P(x + rg.normal(0, .9), y + rg.normal(0, .9)); cv2.ellipse(im, (u, v), (int(R * rg.uniform(.8, 1.05)), int(R * rg.uniform(.75, 1))), int(rg.integers(180)), 0, 360, (int(rg.integers(55, 110)),) * 3, -1, cv2.LINE_AA)
    for a in al:
        t, m = a['tur'], a['m']
        if t == 'cevap':
            s = ''
            for i in range(40):
                u = rg.random()
                if u < .15: s += ' '
                elif u < .18: p, q = rg.choice(5, 2, replace=False); nokta(m, i, p); nokta(m, i, q); s += '*'
                else: p = int(rg.integers(5)); nokta(m, i, p); s += 'ABCDE'[p]
            c.append(s)
        elif t in ('no', 'tc'): d = o.get(t, ''); d = d.rjust(a['sutun']) if t == 'no' else d; [nokta(m, int(x), j) for j, x in enumerate(d) if x != ' ']
        elif t == 'ad': [nokta(m, ABC.index(x), j) for j, x in enumerate(o.get('ad', '').replace('i', 'İ').replace('ı', 'I').upper()[:18]) if x in ABC]
        elif t == 'sube' and o.get('sube'): n = SUBE.index(o['sube']); nokta(m, n % 10, n // 10)
        elif t in ('sinif', 'alan', 'kitapcik') and o.get(t): n = {'sinif': ['9', '10', '11', '12', 'M'], 'alan': ['SÖZ', 'SAY', 'EA', 'DİL'], 'kitapcik': list('ABCD')}[t].index(o[t]); nokta(m, n if t == 'sinif' else 0, 0 if t == 'sinif' else n)
    return im, c


VW, VH = 1440, 1920
masa = cv2.GaussianBlur(rg.normal(0, 14, (VH, VW, 3)), (0, 0), 3) * 3 + np.array([58, 84, 112]); masa = np.clip(masa, 0, 255).astype(np.uint8)
def yerlestir(zemin, im, dx, dy, aci, olcek, egim, bulanik):
    w, h = W * olcek, H * olcek; k = np.float32([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]); k[:2] *= [1 - egim, 1]; c, s = np.cos(aci), np.sin(aci); k = k @ np.float32([[c, s], [-s, c]]) + [VW / 2 + dx, VH / 2 + dy]
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [W, 0], [W, H], [0, H]]), k.astype(np.float32)); p = cv2.warpPerspective(im, M, (VW, VH), flags=cv2.INTER_AREA); mk = cv2.warpPerspective(np.full((H, W), 255, np.uint8), M, (VW, VH))
    if bulanik > 1: L = int(bulanik); ck = np.zeros((L, L), np.float32); ck[L // 2] = 1 / L; p = cv2.filter2D(p, -1, ck); mk = cv2.filter2D(mk, -1, ck)
    a = (mk / 255.)[..., None]; return (zemin * (1 - a) + p * a).astype(np.uint8)
kg, dogru = [], []
for n, o in enumerate(og): im, c = kagit(o); cv2.imwrite(str(D / f'p{n}.png'), im); kg.append(im); dogru.append(c)
(D / 'dogru.json').write_text(json.dumps(dogru))
isik = 1 - .28 * np.linspace(0, 1, VW)[None, :, None] * np.linspace(.4, 1, VH)[:, None, None]
with open(D / 'k.mjpeg', 'wb') as f:
    say = max(4, int(SN * FPS)); el = np.zeros(4)
    for n, im in enumerate(kg):
        for z in range(say):
            el = el * .85 + rg.normal(0, 1, 4) * [2.2, 2.2, .0025, .004]; gir = max(0, 1 - z / 3); kare = masa
            if gir > 0 and n: kare = yerlestir(kare, kg[n - 1], -gir * 300 + el[0], el[1], el[2], .70, .02, 25)  # eskisi çekilir
            kare = yerlestir(kare, im, gir * VW * .9 + el[0], el[1] + gir * 60, el[2] + gir * .12, .72 + el[3], .03, gir * 40 if gir > 0 else rg.choice([1, 1, 2, 3]))
            kare = np.clip(kare * isik + rg.normal(0, 3, (VH, VW, 1)), 0, 255).astype(np.uint8); f.write(cv2.imencode('.jpg', kare, [cv2.IMWRITE_JPEG_QUALITY, 88])[1].tobytes())
