"""Sahte telefon fotoğrafı: düz sayfa resmini eğik, gölgeli, kıvrık, bulanık bir kareye çevirir."""
import cv2, numpy as np
SIDDET = {'kolay': .35, 'orta': 1.0, 'zor': 1.6}


def bozul(im, s, rg, PX):
    h, w = im.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)  # kıvrılma: orta 0–2,5 mm kayar
    a = rg.uniform(-1.5, 1.5) * s * PX
    im = cv2.remap(im, xx + a * np.sin(np.pi * yy / h), yy + a * .5 * np.sin(np.pi * xx / w), cv2.INTER_LINEAR, borderValue=(255, 255, 255))
    H, W = (2560, 1920) if h > w else (1920, 2560)  # telefon karesi
    e = min(W / w, H / h) * rg.uniform(.80, .93); cx, cy = W / 2, H / 2
    k = np.array([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]]) * e
    t = np.radians(rg.uniform(-5, 5) * s); k = k @ np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]])
    k *= (1 + rg.uniform(-.045, .045, (4, 1)) * s); k += [cx, cy]
    M = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), np.float32(k))
    zemin = np.full((H, W, 3), rg.integers(60, 170, 3).tolist(), np.uint8); zemin = np.clip(zemin + rg.normal(0, 10, (H, 1, 1)) * s, 0, 255).astype(np.uint8)
    p = cv2.warpPerspective(im, M, (W, H), flags=cv2.INTER_AREA); m = cv2.warpPerspective(np.full((h, w), 255, np.uint8), M, (W, H))[..., None] / 255.
    f = (p * m + zemin * (1 - m)).astype(np.float32)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); y = rg.uniform(0, 2 * np.pi)  # ışık eğimi + el gölgesi
    isik = 1 - .3 * s * (.5 + .5 * (np.cos(y) * (xx / W - .5) + np.sin(y) * (yy / H - .5)) * 1.4)
    gx, gy = rg.uniform(0, W), rg.uniform(0, H); isik *= 1 - .28 * s * np.exp(-(((xx - gx) / 420) ** 2 + ((yy - gy) / 520) ** 2))
    f *= isik[..., None] * np.array([rg.uniform(.85, 1), 1, 1])
    f = cv2.GaussianBlur(f, (0, 0), .5 + .6 * s); f += rg.normal(0, 4.5 * s, f.shape)
    return cv2.imdecode(cv2.imencode('.jpg', np.clip(f, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, int(92 - 14 * s)])[1], 1)
