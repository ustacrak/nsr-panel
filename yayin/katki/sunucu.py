"""Geliştirmeye katkı alıcısı: panelden hocanın onayıyla gelen örnekleri klasöre yazar. Yalnız yazılır; dışarıya hiçbir şey okutmaz, IP kaydetmez."""
import base64, json, os, re, secrets, shutil, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
D = Path(os.environ.get('KATKI_KLASOR', '/veri')); ENCOK, TOPLAM, SAATTE = 20 << 20, 3 << 30, 60
kilit = threading.Lock(); son = []; ayni = threading.BoundedSemaphore(3)
yazi = lambda x, n: re.sub(r'[\x00-\x1f]', ' ', str(x))[:n]


def resim(x):
    b = base64.b64decode(x, validate=True)
    if not (b[:3] == b'\xff\xd8\xff' and len(b) < 6 << 20): raise ValueError('resim')
    return b


def coz(ham):  # yalnız bilinen alanlar alınır
    p = json.loads(ham); dosya = {}
    if p.get('bicim') != 1: raise ValueError('bicim')
    k = {'surum': yazi(p.get('surum', ''), 12), 'siniflar': [{'sube': yazi(s['sube'], 20), 'mevcut': int(s['mevcut'])} for s in p.get('siniflar', [])[:200]], 'kagitlar': []}
    for i, g in enumerate(p.get('kagitlar', [])[:40]):
        bol = []
        for j, b in enumerate(g['bolum'][:12]): ad = f'{i:02d}-{j}.jpg'; dosya[ad] = resim(b['jpeg']); bol.append({'resim': ad, 'cevap': yazi(b['cevap'], 200)})
        k['kagitlar'].append({'form': yazi(g.get('form', ''), 80), 'elle': bool(g.get('elle')), 'supheli': [[int(z) for z in q[:2]] for q in g.get('supheli', [])[:400]], 'bolum': bol})
    for i, s in enumerate(p.get('sayfalar', [])[:5]): dosya[f'sayfa-{i}.jpg'] = resim(s)
    if not dosya and not k['siniflar']: raise ValueError('bos')
    return k, dosya


class Istek(BaseHTTPRequestHandler):
    timeout = 60; server_version = 'katki'; sys_version = ''
    def log_message(self, *a): pass
    def yanit(self, kod, x=None):
        b = json.dumps(x or {}).encode(); self.send_response(kod); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Headers', 'Content-Type'); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.send_header('Connection', 'close'); self.end_headers(); self.wfile.write(b); self.close_connection = True
    def do_OPTIONS(self): self.yanit(200)
    def do_GET(self): self.yanit(200, {'katki': 1})
    def do_POST(self):
        try: n = int(self.headers.get('Content-Length', ''))
        except ValueError: return self.yanit(411)
        if not 0 < n <= ENCOK: return self.yanit(413)
        if not ayni.acquire(blocking=False): return self.yanit(429)
        try:
            with kilit:
                t = time.time(); son[:] = [x for x in son if x > t - 3600]
                if len(son) >= SAATTE: return self.yanit(429)
                son.append(t)
            if sum(f.stat().st_size for f in D.rglob('*') if f.is_file()) + n > TOPLAM: return self.yanit(507)
            try: k, dosya = coz(self.rfile.read(n))
            except (ValueError, KeyError, TypeError, AttributeError, RecursionError): return self.yanit(400)
            kod = ''.join(secrets.choice('ABCDEFGHJKLMNPRSTUVYZ23456789') for _ in range(8)); y = D / (time.strftime('%Y-%m-%d') + '_' + kod); gec = D / ('.' + kod); gec.mkdir()
            try:
                for ad, b in dosya.items(): (gec / ad).write_bytes(b)
                (gec / 'katki.json').write_text(json.dumps(k, ensure_ascii=False, indent=1)); gec.rename(y)
            except OSError: shutil.rmtree(gec, ignore_errors=True); return self.yanit(507)
            self.yanit(200, {'kod': kod})
        finally: ayni.release()


if __name__ == '__main__':
    D.mkdir(parents=True, exist_ok=True); ThreadingHTTPServer((os.environ.get('KATKI_DINLE', '0.0.0.0'), int(os.environ.get('KATKI_KAPI', '8000'))), Istek).serve_forever()
