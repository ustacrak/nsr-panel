#!/usr/bin/env python
"""Yazıcının toplu tarama çıktısını taklit eder: sayfalar karışır, döner, hafif yamulur.  (cv2, PIL; kendi python'u)
  python test/toplu_pdf.py <cikis.pdf> <renkli|faks|gri> <sayfalar.json: [png yolu | "bos" | "yabanci"]> [tohum]   → cikis.pdf + cikis.json (sıra, yön)
"""
import json, subprocess, sys
from pathlib import Path
import cv2, numpy as np
from PIL import Image
cikis, tur, l, rg = Path(sys.argv[1]), sys.argv[2], json.loads(Path(sys.argv[3]).read_text()), np.random.default_rng(int(sys.argv[4]) if len(sys.argv) > 4 else 3)
dpi = 300 if tur == 'faks' else 200; W, H = round(8.27 * dpi), round(11.69 * dpi); sira = list(rg.permutation(len(l))); s = []; bilgi = []
def yabanci():  # panelin tanımadığı bir belge
    im = np.full((H, W, 3), 255, np.uint8)
    for i in range(38): cv2.putText(im, 'Okul gezisi veli izin belgesi ' * 2, (W // 12, int(H * (.08 + i * .023))), cv2.FONT_HERSHEY_SIMPLEX, dpi / 260, (40, 40, 40), 2, cv2.LINE_AA)
    return im
for n in sira:
    y = l[n]; im = np.full((H, W, 3), 255, np.uint8) if y == 'bos' else yabanci() if y == 'yabanci' else cv2.resize(cv2.imread(y), (W, H), interpolation=cv2.INTER_AREA)
    M = cv2.getRotationMatrix2D((W / 2, H / 2), rg.uniform(-1.6, 1.6), rg.uniform(.97, 1)); M[:, 2] += rg.uniform(-dpi * .05, dpi * .05, 2)
    im = cv2.warpAffine(im, M, (W, H), borderValue=(255, 255, 255)); im = np.clip(cv2.GaussianBlur(im, (0, 0), dpi / 300) + rg.normal(0, 5, im.shape), 0, 255).astype(np.uint8)
    d = int(rg.integers(4)); im = np.rot90(im, d).copy(); bilgi.append([y, d])
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY); s.append(Image.fromarray(cv2.cvtColor(im, cv2.COLOR_BGR2RGB)) if tur == 'renkli' else Image.fromarray((g > 165).astype(np.uint8) * 255).convert('1') if tur == 'faks' else Image.fromarray(g))
s[0].save(cikis, save_all=True, append_images=s[1:], resolution=dpi, quality=70)
if tur == 'gri': subprocess.run(['qpdf', cikis, '--rotate=+90', '--replace-input'], check=True)  # yönü ayrıca dosyada yazan tarayıcılar
cikis.with_suffix('.json').write_text(json.dumps(bilgi)); print(cikis.name, len(s), 'sayfa', cikis.stat().st_size // 1024, 'KB')
