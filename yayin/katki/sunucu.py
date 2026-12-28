"""Geliştirmeye katkı alıcısı: panelden hocanın onayıyla gelen örnekleri (okunan kâğıtlar, yeni optik formları) klasöre yazar.
Yalnız yazılır; dışarıya hiçbir şey okutmaz, IP kalıcı yazmaz (hız sınırı için yalnız bellekte, tuzlu özet olarak tutulur). İnternete açık olacakmış gibi sıkıdır.
Gelen form hiçbir zaman kendiliğinden yayımlanmaz: form_<tarih>_<kod>/ altında bekler, yayin/formlar.mjs ile elle onaylanır.
Hocaların öneri/sorun bildirimi de buraya gelir (tur: "bildirim"); durumu gizli kodla sorulur (POST ?durum, yalnız durum+yanıt döner). Kararı yonetim.py verir
(bildirim_*/karar.json); bu süreç yalnız okur. Telefona haber: KATKI_BILDIR (ntfy adresi, boşsa kapalı).
Ortam: KATKI_KLASOR, KATKI_KAPI, KATKI_DINLE, KATKI_IP_SAAT (IP başına saatlik istek, 8), KATKI_VEKIL (X-Forwarded-For'a güvenilen vekil adresleri, 127.0.0.0/8,::1),
KATKI_DURUM_SAAT (IP başına saatlik durum sorgusu, 120), KATKI_BILDIR (ntfy adresi; gizli, depoya yazma), KATKI_BILDIR_BEKLE (art arda gelenleri birleştirme süresi sn, 60)"""
import base64, hashlib, ipaddress, json, math, os, re, secrets, shutil, threading, time, unicodedata, urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qsl, urlsplit
from pathlib import Path
D = Path(os.environ.get('KATKI_KLASOR', '/veri')); ENCOK, TOPLAM, SAATTE, FORM_ENCOK, FORM_BEKLEYEN = 20 << 20, 3 << 30, 60, 1300000, 400
IP_SAAT = int(os.environ.get('KATKI_IP_SAAT', '8')); VEKIL = [ipaddress.ip_network(x.strip()) for x in os.environ.get('KATKI_VEKIL', '127.0.0.0/8,::1').split(',') if x.strip()]
DURUM_SAAT = int(os.environ.get('KATKI_DURUM_SAAT', '120')); BILDIR = os.environ.get('KATKI_BILDIR', '').strip(); BILDIR_BEKLE = float(os.environ.get('KATKI_BILDIR_BEKLE', '60'))
kilit = threading.Lock(); son = []; son_durum = []; ayni = threading.BoundedSemaphore(3); ipler = {}; ipler_durum = {}; TUZ = secrets.token_bytes(16); yapilar = {}; bildirimler = {}
yazi = lambda x, n: re.sub(r'[\x00-\x1f]', ' ', str(x))[:n]


def resim(x):
    b = base64.b64decode(x, validate=True)
    if not (b[:3] == b'\xff\xd8\xff' and len(b) < 6 << 20): raise ValueError('resim')
    return b


def coz(p):  # yalnız bilinen alanlar alınır
    dosya = {}
    if not isinstance(p, dict) or p.get('bicim') != 1: raise ValueError('bicim')
    k = {'surum': yazi(p.get('surum', ''), 12), 'siniflar': [{'sube': yazi(s['sube'], 20), 'mevcut': int(s['mevcut'])} for s in p.get('siniflar', [])[:200]], 'kagitlar': []}
    for i, g in enumerate(p.get('kagitlar', [])[:40]):
        bol = []
        for j, b in enumerate(g['bolum'][:12]): ad = f'{i:02d}-{j}.jpg'; dosya[ad] = resim(b['jpeg']); bol.append({'resim': ad, 'cevap': yazi(b['cevap'], 200)})
        k['kagitlar'].append({'form': yazi(g.get('form', ''), 80), 'elle': bool(g.get('elle')), 'supheli': [[int(z) for z in q[:2]] for q in g.get('supheli', [])[:400]], 'bolum': bol})
    for i, s in enumerate(p.get('sayfalar', [])[:5]): dosya[f'sayfa-{i}.jpg'] = resim(s)
    if not dosya and not k['siniflar']: raise ValueError('bos')
    return k, dosya


# ---------- yeni form (tur: "form") ----------
TURLER = {'no', 'ad', 'kitapcik', 'cevap', 'tc', 'sinif', 'sube', 'alan', 'oturum', 'grup'}; METIN = re.compile(r"^[\w .,()/'+&:-]+$"); SOF = {0xC0, 0xC1, 0xC2}


def sayi(v, a, b): return type(v) in (int, float) and math.isfinite(v) and a <= v <= b
def tam(v, a, b): return type(v) is int and a <= v <= b


def metin(v, n, bos=False):  # kısa, harf/rakam/bazı noktalama; kimlik numarası gibi uzun rakam dizisi yok
    if not isinstance(v, str) or len(v) > n or (not v.strip() and not bos): raise ValueError('metin')
    if v and (not METIN.match(v) or re.search(r'\d{7,}', v)): raise ValueError('metin')
    return v.strip()


def duz(v, d=0):  # qr kalıbı gibi serbest ama sınırlı veri
    if isinstance(v, str): return len(v) <= 120 and not re.search(r'[\x00-\x1f<>]', v)
    if type(v) is bool: return True
    if type(v) in (int, float): return math.isfinite(v)
    if d < 3 and isinstance(v, list): return len(v) <= 16 and all(duz(x, d + 1) for x in v)
    if d < 3 and isinstance(v, dict): return len(v) <= 8 and all(isinstance(k, str) and re.fullmatch(r'[A-Za-z0-9_]{1,24}', k) and duz(x, d + 1) for k, x in v.items())
    return False


def jpeg_boyut(b):  # gerçekten JPEG mi: başlık, bölüm zinciri, SOF, bitiş. → (genişlik, yükseklik)
    if not (b[:3] == b'\xff\xd8\xff' and b[-2:] == b'\xff\xd9' and 1000 < len(b) < 900000): raise ValueError('jpeg')
    i = 2
    while i + 4 <= len(b):
        if b[i] != 0xFF: raise ValueError('jpeg')
        m = b[i + 1]
        if m == 0xFF: i += 1; continue
        if m == 0x01 or 0xD0 <= m <= 0xD7: i += 2; continue
        n = int.from_bytes(b[i + 2:i + 4], 'big')
        if n < 2: raise ValueError('jpeg')
        if m in SOF:
            if b[i + 4] != 8 or b[i + 9] not in (1, 3): raise ValueError('jpeg')
            return int.from_bytes(b[i + 7:i + 9], 'big'), int.from_bytes(b[i + 5:i + 7], 'big')
        if m == 0xDA: raise ValueError('jpeg')
        i += 2 + n
    raise ValueError('jpeg')


def alan(a, w, h):
    if not isinstance(a, dict) or a.get('tur') not in TURLER or not tam(a.get('satir'), 1, 100) or not tam(a.get('sutun'), 1, 100): raise ValueError('alan')
    o = {'tur': a['tur'], 'ad': metin(a.get('ad', a['tur']), 40), 'satir': a['satir'], 'sutun': a['sutun']}
    for k, g in (('x0', w), ('x1', w), ('y0', h), ('y1', h)):
        if not sayi(a.get(k), -200, g + 200): raise ValueError('alan')
        o[k] = round(a[k], 2)
    for k in ('r', 'rw', 'rh'):
        v = a.get(k, a.get('r'))
        if not sayi(v, 2, 80): raise ValueError('alan')
        o[k] = round(v, 2)
    if 'ters' in a:
        if type(a['ters']) is not bool: raise ValueError('alan')
        if a['ters']: o['ters'] = True
    if 'ilk' in a:
        if not tam(a['ilk'], 0, 9): raise ValueError('alan')
        o['ilk'] = a['ilk']
    if 'kose' in a:
        k = a['kose']
        if not (isinstance(k, list) and len(k) == 4 and all(isinstance(p, list) and len(p) == 2 and sayi(p[0], -200, w + 200) and sayi(p[1], -200, h + 200) for p in k)): raise ValueError('alan')
        o['kose'] = [[round(p[0], 2), round(p[1], 2)] for p in k]
    return o


def form_coz(p):  # → (kayıt, jpeg baytları). Bilinmeyen alanlar atılır, bilinenler katı doğrulanır
    f = p.get('form')
    if not isinstance(f, dict) or not tam(f.get('w'), 300, 4000) or not tam(f.get('h'), 300, 6000): raise ValueError('form')
    w, h = f['w'], f['h']; ref = f.get('ref')
    if not isinstance(ref, str) or len(ref) > 1200000: raise ValueError('ref')
    jp = base64.b64decode(ref, validate=True)
    if jpeg_boyut(jp) != (w, h): raise ValueError('ref boyutu')
    al = f.get('alanlar')
    if not isinstance(al, list) or not 1 <= len(al) <= 40: raise ValueError('alanlar')
    al = [alan(a, w, h) for a in al]
    if not any(a['tur'] == 'cevap' for a in al) or sum(a['satir'] * a['sutun'] for a in al) > 8000: raise ValueError('alanlar')
    k = {'ad': metin(f.get('ad'), 60), 'w': w, 'h': h, 'alanlar': al}
    if 'qr' in f:
        if not duz(f['qr']): raise ValueError('qr')
        k['qr'] = f['qr']
    k['surum'] = yazi(p.get('surum', ''), 12)
    # aynı formun tekrarı: bölümler ve yerleri (%4'lük ızgara) aynıysa bir kez sayılır
    k['yapi'] = hashlib.sha256(json.dumps([[a['tur'], a['satir'], a['sutun'], round(a['x0'] / w * 25), round(a['y0'] / h * 25)] for a in al] + [str((k.get('qr') or {}).get('kalip', '')) if isinstance(k.get('qr'), dict) else '']).encode()).hexdigest()[:24]
    return k, jp


def form_yaz(k, jp):  # → (kod, yeni mi)
    with kilit:
        eski = yapilar.get(k['yapi'])
        if eski and (D / eski[0]).is_dir():
            f = D / eski[0] / 'form.json'
            try: j = json.loads(f.read_text()); j['tekrar'] = j.get('tekrar', 1) + 1; t = f.with_suffix('.gec'); t.write_text(json.dumps(j, ensure_ascii=False, indent=1)); t.replace(f)
            except (OSError, ValueError): pass
            return eski[1], False
        if sum(1 for _ in D.glob('form_*')) >= FORM_BEKLEYEN: raise OSError('dolu')
        kod = ''.join(secrets.choice('ABCDEFGHJKLMNPRSTUVYZ23456789') for _ in range(8)); ad = 'form_' + time.strftime('%Y-%m-%d') + '_' + kod; gec = D / ('.' + kod); gec.mkdir()
        try:
            (gec / 'ref.jpg').write_bytes(jp); (gec / 'form.json').write_text(json.dumps(dict(k, kod=kod, tekrar=1, tarih=time.strftime('%Y-%m-%d')), ensure_ascii=False, indent=1)); gec.rename(D / ad)
        except OSError: shutil.rmtree(gec, ignore_errors=True); raise
        yapilar[k['yapi']] = (ad, kod); return kod, True


def yapilari_oku():  # açılışta bekleyen formların yapı özetleri
    for f in D.glob('form_*/form.json'):
        try: j = json.loads(f.read_text()); yapilar[j['yapi']] = (f.parent.name, j['kod'])
        except (OSError, ValueError, KeyError): pass


# ---------- öneri / sorun bildirimi (tur: "bildirim") ----------
KOD_HARF = 'ABCDEFGHJKLMNPRSTUVYZ23456789'; BILDIRIM_ENCOK, BILDIRIM_BEKLEYEN, DURUM_ENCOK, DURUMLAR = 12000, 2000, 2000, ('onaylandi', 'reddedildi', 'cozuldu')
BILDIRIM_ALAN = {'bicim', 'tur', 'cins', 'metin', 'iletisim', 'surum', 'tarayici'}


def temiz(x, n, satir=True):  # denetim/biçim karakterleri (yön değiştirenler, sıfır genişlik, yalnız yarım vekil) atılır; satır sonu yalnız çok satırlı metinde kalır
    if not isinstance(x, str): raise ValueError('metin')
    x = x.replace('\r\n', '\n').replace('\r', '\n'); o = ''.join(' ' if (c == '\n' and satir) or (c != '\n' and unicodedata.category(c) in ('Cc', 'Cf', 'Cs', 'Co', 'Cn', 'Zl', 'Zp')) else c for c in x)
    return re.sub(r'\n{3,}', '\n\n', o).strip()[:n]


def bildirim_coz(p):  # katı şema: bilinmeyen alan reddedilir
    if not set(p) <= BILDIRIM_ALAN or p.get('cins') not in ('sorun', 'oneri'): raise ValueError('sema')
    m = temiz(p.get('metin'), 2000, False)
    if len(m) < 3: raise ValueError('bos')
    k = {'cins': p['cins'], 'metin': m, 'iletisim': temiz(p.get('iletisim', ''), 120), 'surum': temiz(p.get('surum', ''), 12), 'tarayici': temiz(p.get('tarayici', ''), 60), 'tarih': time.strftime('%Y-%m-%d %H:%M')}
    if not re.fullmatch(r'[0-9A-Za-z.-]*', k['surum']) or not re.fullmatch(r'[\w .,()/+-]*', k['tarayici']): raise ValueError('sema')
    return k


def bildirim_yaz(k):  # → kod (16 harf: durumu okumak için gizli, tahmin edilemez)
    with kilit:
        if len(bildirimler) >= BILDIRIM_BEKLEYEN or sum(1 for _ in D.glob('bildirim_*')) >= BILDIRIM_BEKLEYEN: raise OSError('dolu')
        kod = ''.join(secrets.choice(KOD_HARF) for _ in range(16)); ad = 'bildirim_' + time.strftime('%Y-%m-%d') + '_' + kod; gec = D / ('.' + kod); gec.mkdir()
        try: (gec / 'bildirim.json').write_text(json.dumps(dict(k, kod=kod), ensure_ascii=False, indent=1)); gec.rename(D / ad)
        except OSError: shutil.rmtree(gec, ignore_errors=True); raise
        bildirimler[kod] = ad; return kod


def bildirimleri_oku():  # açılışta mevcut bildirimlerin kod → klasör dizini
    for f in D.glob('bildirim_*/bildirim.json'):
        try: bildirimler[json.loads(f.read_text())['kod']] = f.parent.name
        except (OSError, ValueError, KeyError, TypeError): pass


def durum_oku(kodlar):  # yalnız durum ve bizim yanıtımız döner; hocanın metni geri verilmez
    c = {}
    for kod in kodlar:
        a = bildirimler.get(kod)
        if not a or not (D / a).is_dir(): c[kod] = {'d': 'yok'}; continue
        d = {'d': 'bekliyor', 'y': ''}
        try:
            j = json.loads((D / a / 'karar.json').read_text())
            if j.get('durum') in DURUMLAR: d = {'d': j['durum'], 'y': temiz(j.get('yanit', ''), 300)}
        except (OSError, ValueError, AttributeError, TypeError): pass
        c[kod] = d
    return c


# ---------- telefona kısa haber (ntfy). İçerik hep genel: hocanın yazdığı hiçbir şey konmaz ----------
bekleyen = {}; bekleyen_kosul = threading.Condition(); AD = {'sorun': ('sorun bildirimi', 'sorun'), 'oneri': ('öneri', 'öneri'), 'form': ('optik form', 'optik form')}


def bildir(tur):  # istekte bekletmez: yalnız sayaç artar
    if not BILDIR: return
    with bekleyen_kosul: bekleyen[tur] = bekleyen.get(tur, 0) + 1; bekleyen_kosul.notify()


def bildir_metni(b):
    if sum(b.values()) == 1: return 'Yeni ' + AD[next(iter(b))][0]
    return 'Yeni mesajlar: ' + ', '.join(f'{n} {AD[t][1]}' for t, n in b.items())


def bildir_dongu():  # art arda gelenler tek haberde birleşir; başarısızlık yutulur (ağ yoksa bir sonrakini bekler)
    while True:
        with bekleyen_kosul:
            while not bekleyen: bekleyen_kosul.wait()
        time.sleep(BILDIR_BEKLE)
        with bekleyen_kosul: b = dict(bekleyen); bekleyen.clear()
        try: urllib.request.urlopen(urllib.request.Request(BILDIR, data=bildir_metni(b).encode(), headers={'Title': 'NSR Panel'}), timeout=8).close()
        except Exception: pass


def istemci(sunucu_ip, xff):  # hız sınırı için kimlik: güvenilen vekilden geliyorsa X-Forwarded-For'un SON adresi (vekilin eklediği), yoksa bağlantının kendisi
    try:
        a = ipaddress.ip_address(sunucu_ip)
        if xff and any(a in n for n in VEKIL):
            son_ip = xff.split(',')[-1].strip(); a = ipaddress.ip_address(son_ip)
    except ValueError: pass
    return hashlib.sha256(TUZ + str(a).encode()).digest()[:8]


def ip_sinir(kim, tablo=None, sinir=None):
    t = time.time(); tablo = ipler if tablo is None else tablo; sinir = IP_SAAT if sinir is None else sinir
    with kilit:
        if len(tablo) > 5000: [tablo.pop(k) for k in [k for k, v in tablo.items() if not v or v[-1] < t - 3600]]
        l = [x for x in tablo.get(kim, []) if x > t - 3600]
        if len(l) >= sinir: tablo[kim] = l; return False
        l.append(t); tablo[kim] = l; return True


class Istek(BaseHTTPRequestHandler):
    timeout = 60; server_version = 'katki'; sys_version = ''
    def log_message(self, *a): pass
    def yanit(self, kod, x=None):
        b = json.dumps(x or {}).encode(); self.send_response(kod); self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Headers', 'Content-Type'); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(b))); self.send_header('Connection', 'close'); self.end_headers(); self.wfile.write(b); self.close_connection = True
    def do_GET(self): self.yanit(200, {'katki': 1}) if self.path in ('/', '/saglik') else self.yanit(404)  # yalnız sağlık denetimi
    def do_POST(self):
        try: n = int(self.headers.get('Content-Length', ''))
        except ValueError: return self.yanit(411)
        if not 0 < n <= ENCOK: return self.yanit(413)
        if 'durum' in dict(parse_qsl(urlsplit(self.path).query, keep_blank_values=True)): return self.durum(n)
        if not ip_sinir(istemci(self.client_address[0], self.headers.get('X-Forwarded-For', ''))): return self.yanit(429)
        if not ayni.acquire(blocking=False): return self.yanit(429)
        try:
            with kilit:
                t = time.time(); son[:] = [x for x in son if x > t - 3600]
                if len(son) >= SAATTE: return self.yanit(429)
                son.append(t)
            if sum(f.stat().st_size for f in D.rglob('*') if f.is_file()) + n > TOPLAM: return self.yanit(507)
            ham = self.rfile.read(n)
            if len(ham) != n: return self.yanit(400)
            try: p = json.loads(ham, parse_constant=lambda c: (_ for _ in ()).throw(ValueError(c)))
            except (ValueError, RecursionError): return self.yanit(400)
            if isinstance(p, dict) and p.get('tur') == 'bildirim':  # öneri/sorun: kısa, katı şema
                if n > BILDIRIM_ENCOK: return self.yanit(413)
                try: k = bildirim_coz(p)
                except (ValueError, KeyError, TypeError, AttributeError, RecursionError): return self.yanit(400)
                try: kod = bildirim_yaz(k)
                except OSError: return self.yanit(507)
                bildir(k['cins']); return self.yanit(200, {'kod': kod})
            if isinstance(p, dict) and p.get('tur') == 'form':  # yeni optik formu: bekleyenlere
                if n > FORM_ENCOK: return self.yanit(413)
                try: k, jp = form_coz(p)
                except (ValueError, KeyError, TypeError, AttributeError, RecursionError): return self.yanit(400)
                try: kod, yeni = form_yaz(k, jp)
                except OSError: return self.yanit(507)
                if yeni: bildir('form')
                return self.yanit(200, {'kod': kod})
            try: k, dosya = coz(p)
            except (ValueError, KeyError, TypeError, AttributeError, RecursionError): return self.yanit(400)
            kod = ''.join(secrets.choice('ABCDEFGHJKLMNPRSTUVYZ23456789') for _ in range(8)); y = D / (time.strftime('%Y-%m-%d') + '_' + kod); gec = D / ('.' + kod); gec.mkdir()
            try:
                for ad, b in dosya.items(): (gec / ad).write_bytes(b)
                (gec / 'katki.json').write_text(json.dumps(k, ensure_ascii=False, indent=1)); gec.rename(y)
            except OSError: shutil.rmtree(gec, ignore_errors=True); return self.yanit(507)
            self.yanit(200, {'kod': kod})
        finally: ayni.release()


def _durum(self, n):  # POST ?durum: {"bicim":1,"tur":"durum","kodlar":[…]} → {"durumlar":{kod:{d,y}}}; kendi hız sınırı, kota dışı
    if n > DURUM_ENCOK: return self.yanit(413)
    if not ip_sinir(istemci(self.client_address[0], self.headers.get('X-Forwarded-For', '')), ipler_durum, DURUM_SAAT): return self.yanit(429)
    t = time.time()
    with kilit:
        son_durum[:] = [x for x in son_durum if x > t - 3600]
        if len(son_durum) >= 20 * DURUM_SAAT: return self.yanit(429)
        son_durum.append(t)
    ham = self.rfile.read(n)
    try: p = json.loads(ham)
    except (ValueError, RecursionError): return self.yanit(400)
    kodlar = p.get('kodlar') if isinstance(p, dict) and p.get('bicim') == 1 and p.get('tur') == 'durum' else None
    if not isinstance(kodlar, list) or not 1 <= len(kodlar) <= 20 or not all(isinstance(x, str) and re.fullmatch(r'[A-Z0-9]{16}', x) for x in kodlar): return self.yanit(400)
    self.yanit(200, {'durumlar': durum_oku(kodlar)})


Istek.durum = _durum


class Sunucu(ThreadingHTTPServer):
    daemon_threads = True
    def handle_error(self, *a): pass  # kopan bağlantı ve benzeri: sessiz geç (iz bırakmaz)


if __name__ == '__main__':
    D.mkdir(parents=True, exist_ok=True); yapilari_oku(); bildirimleri_oku()
    if BILDIR.startswith(('http://', 'https://')): threading.Thread(target=bildir_dongu, daemon=True).start()
    else: BILDIR = ''
    Sunucu((os.environ.get('KATKI_DINLE', '0.0.0.0'), int(os.environ.get('KATKI_KAPI', '8000'))), Istek).serve_forever()
