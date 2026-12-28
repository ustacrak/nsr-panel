"""Gelen mesajları ve yeni optik formlarını inceleme sayfası (bizim taraf). AYRI süreç, AYRI kapı: sunucu.py'nin (internete açık alıcı) kapısından buraya erişilemez.
Bu sayfa asla internete açılmaz: yalnız Tailscale'den görülür (127.0.0.1:8263 → tailscale serve). Yine de kendi savunması vardır:
  - Host yalnız yerel ad / .ts.net / Tailscale adresi olabilir (DNS yeniden bağlama saldırısına karşı); başkası YONETIM_HOST ile eklenir.
  - Değiştiren her istek (POST): Origin = Host, Sec-Fetch-Site same-origin, oturum çerezine bağlı gizli belirteç.
  - Gelen metin, ad, iletişim hiçbir yerde HTML olarak yorumlanmaz: hepsi kaçışlıdır; betik yok, sıkı CSP; resim yalnız doğrulanmış JPEG (/resim/<kod>.jpg).
Karar, her gönderinin klasörüne karar.json olarak atomik yazılır (alıcı durumu oradan okur; yayin/formlar.mjs al, formları oradan alır). Reddetmek veriyi silmez; "Sil" ayrıca onay ister.
Ortam: KATKI_KLASOR (/veri), YONETIM_KAPI (8000), YONETIM_DINLE (127.0.0.1), YONETIM_HOST (ek izinli ad ya da .son-ek listesi, virgülle)"""
import hashlib, hmac, html, http.cookies, ipaddress, json, os, re, secrets, shutil, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from sunucu import jpeg_boyut, metin as ad_gecerli, temiz

D = Path(os.environ.get('KATKI_KLASOR', '/veri')); GIZLI = secrets.token_bytes(32); EK_HOST = [x.strip().lower() for x in os.environ.get('YONETIM_HOST', '').split(',') if x.strip()]
BILDIRIM_AD = re.compile(r'^bildirim_\d{4}-\d\d-\d\d_[A-Z0-9]{16}$'); FORM_AD = re.compile(r'^form_\d{4}-\d\d-\d\d_[A-Z0-9]{8}$')
DURUM_AD = {'bekliyor': 'Bekliyor', 'onaylandi': 'Onaylandı', 'reddedildi': 'Reddedildi', 'cozuldu': 'Çözüldü'}; KARAR = {'onayla': 'onaylandi', 'reddet': 'reddedildi', 'cozuldu': 'cozuldu'}
RENK = {'no': '#1d4ed8', 'ad': '#7e22ce', 'kitapcik': '#be185d', 'cevap': '#14655b', 'tc': '#0e7490', 'sinif': '#4d7c0f', 'sube': '#4d7c0f', 'alan': '#92400e', 'oturum': '#92400e', 'grup': '#0e7490'}
e = lambda x: html.escape(str(x), quote=True)
CSP = "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"

CSS = """/* Renkler panelin src/stil.css değişkenleriyle aynı */
:root { color-scheme: light dark; --zemin: #eff2ef; --yuzey: #fff; --yuzey-2: #f5f8f6; --yazi: #1a2421; --ikincil: #53615c; --cizgi: #d3dbd7; --kenar: #7f8d88; --vurgu: #14655b; --vurgu-acik: #e3f0ec; --vurgu-cizgi: #9cc7bf; --dolgu: #14655b; --dolgu-yazi: #fff; --uyari: #8f4406; --uyari-acik: #fcf3e6; --uyari-cizgi: #dfbd94; --hata: #b3261e; --hata-acik: #fcedeb; --hata-cizgi: #dcaca7; --bant: #14655b; --bant-yazi: #fff; --bant-ikincil: #d3e6e1; }
@media (prefers-color-scheme: dark) { :root { --zemin: #121716; --yuzey: #1b2221; --yuzey-2: #222b29; --yazi: #e7ecea; --ikincil: #a7b3af; --cizgi: #333e3b; --kenar: #75847f; --vurgu: #74cbb9; --vurgu-acik: #1b3833; --vurgu-cizgi: #356e64; --dolgu: #1d7569; --uyari: #f0b36d; --uyari-acik: #35291a; --uyari-cizgi: #6e532e; --hata: #f79a90; --hata-acik: #3b2321; --hata-cizgi: #77423d; --bant: #123a34; --bant-yazi: #eef4f2; --bant-ikincil: #abc6bf; } }
* { box-sizing: border-box; }
html { font: 16px/1.5 "Segoe UI", system-ui, sans-serif; color: var(--yazi); background: var(--zemin); -webkit-text-size-adjust: 100%; }
body { margin: 0; min-height: 100vh; }
header { background: var(--bant); color: var(--bant-yazi); }
.ust { max-width: 760px; margin: 0 auto; padding: 12px 16px 0; } .ust b { font-size: 18px; font-weight: 600; }
nav { display: flex; gap: 4px; margin-top: 8px; } nav a { flex: 1; text-align: center; padding: 10px 8px; color: var(--bant-ikincil); text-decoration: none; border-radius: 6px 6px 0 0; min-height: 44px; }
nav a[aria-current] { background: var(--zemin); color: var(--vurgu); font-weight: 600; }
main { max-width: 760px; margin: 0 auto; padding: 14px 16px 40px; }
h1 { font-size: 20px; margin: 0 0 10px; } h2 { font-size: 16px; margin: 18px 0 8px; } p { margin: 0 0 10px; }
.kart { background: var(--yuzey); border: 1px solid var(--cizgi); border-radius: 8px; padding: 14px; margin-bottom: 12px; }
.ust-sat { display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px; }
.ikincil { color: var(--ikincil); font-size: 15px; }
.metin { white-space: pre-wrap; overflow-wrap: anywhere; margin: 6px 0; }
.rozet { padding: 3px 10px; border-radius: 4px; font-size: 14px; border: 1px solid var(--uyari-cizgi); background: var(--uyari-acik); color: var(--uyari); }
.rozet.onaylandi, .rozet.cozuldu { border-color: var(--vurgu-cizgi); background: var(--vurgu-acik); color: var(--vurgu); }
.rozet.reddedildi { border-color: var(--hata-cizgi); background: var(--hata-acik); color: var(--hata); }
.uyari { color: var(--uyari); font-weight: 600; } .hata { color: var(--hata); font-weight: 600; }
label { display: block; font-weight: 600; font-size: 15px; margin: 8px 0 4px; }
input[type=text], textarea { width: 100%; min-height: 44px; padding: 6px 10px; border: 1px solid var(--kenar); border-radius: 6px; background: var(--yuzey); color: inherit; font: inherit; }
.eylem { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 10px; }
button, .dugme { min-height: 44px; padding: 0 16px; border: 1px solid var(--kenar); background: var(--yuzey); color: var(--yazi); border-radius: 6px; font: inherit; font-weight: 500; cursor: pointer; display: inline-flex; align-items: center; text-decoration: none; }
button.ana { background: var(--dolgu); border-color: var(--dolgu); color: var(--dolgu-yazi); font-weight: 600; }
button.tehlike, .dugme.tehlike { color: var(--hata); border-color: var(--hata-cizgi); } button.tehlike.dolu { background: var(--hata); border-color: var(--hata); color: #fff; }
:focus-visible { outline: 3px solid var(--vurgu); outline-offset: 2px; }
details > summary { cursor: pointer; padding: 10px 0; min-height: 44px; color: var(--vurgu); font-weight: 600; }
.resim { max-width: 100%; border: 1px solid var(--cizgi); background: #fff; line-height: 0; margin: 8px 0; } .resim svg { width: 100%; height: auto; display: block; }
table { border-collapse: collapse; width: 100%; font-size: 14px; } td, th { border: 1px solid var(--cizgi); padding: 3px 8px; text-align: left; }
"""


def sayfa(baslik, govde, sayilar=None, sekme='mesajlar'):
    cur = ' aria-current="page"'; say = lambda k: ' (' + str(sayilar[k]) + ')' if sayilar[k] else ''
    nav = '' if sayilar is None else '<nav>' + ''.join('<a href="/?b=' + k + '"' + (cur if k == sekme else '') + '>' + ad + say(k) + '</a>' for k, ad in (('mesajlar', 'Mesajlar'), ('formlar', 'Yeni optik formlar'))) + '</nav>'
    return f'<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>{e(baslik)}</title><link rel="stylesheet" href="/stil.css"></head><body><header><div class="ust"><b>NSR Panel · İnceleme</b>{nav}</div></header><main>{govde}</main></body></html>'


def oku_json(yol):
    try: j = json.loads(yol.read_text()); return j if isinstance(j, dict) else None
    except (OSError, ValueError, RecursionError): return None


def kayitlar(ad_kalip, dosya):  # → [(klasör adı, kayıt, karar)] bekleyenler önce, sonra yeniden eskiye
    c = []
    try: adlar = sorted((x.name for x in D.iterdir() if ad_kalip.match(x.name) and x.is_dir() and not x.is_symlink()), reverse=True)
    except OSError: adlar = []
    for a in adlar:
        j = oku_json(D / a / dosya)
        if j is None: continue
        k = oku_json(D / a / 'karar.json') or {}; c.append((a, j, k if k.get('durum') in DURUM_AD else {}))
    return sorted(c, key=lambda x: bool(x[2]))


def sayilar():
    return {'mesajlar': sum(1 for x in kayitlar(BILDIRIM_AD, 'bildirim.json') if not x[2]), 'formlar': sum(1 for x in kayitlar(FORM_AD, 'form.json') if not x[2])}


def belirtec(oturum): return hmac.new(GIZLI, oturum.encode(), hashlib.sha256).hexdigest()[:40]


def gizli_alan(oturum, kod, bolum): return f'<input type="hidden" name="b" value="{e(belirtec(oturum))}"><input type="hidden" name="kod" value="{e(kod)}"><input type="hidden" name="bolum" value="{e(bolum)}">'


def rozet(k): return f'<span class="rozet {e(k.get("durum", "bekliyor"))}">{e(DURUM_AD.get(k.get("durum"), "Bekliyor"))}</span>'


def mesaj_karti(a, j, k, oturum):
    kod = str(j.get('kod', '')); onbir = bool(re.search(r'(?<!\d)\d{11}(?!\d)', re.sub(r'(\d)[ .-](?=\d)', r'\1', str(j.get('metin', '')))))
    ust = f'<div class="ust-sat"><span><b>{"Öneri" if j.get("cins") == "oneri" else "Sorun"}</b> <span class="ikincil">· {e(j.get("tarih", ""))}</span></span>{rozet(k)}</div>'
    bilgi = f'<div class="ikincil">Panel {e(j.get("surum") or "-")} · {e(j.get("tarayici") or "-")}</div>'
    iletisim = f'<div class="ikincil">Ulaşılacak: {e(j["iletisim"])}</div>' if j.get('iletisim') else '<div class="ikincil">İletişim bırakmamış</div>'
    uyari = '<p class="uyari">Metinde 11 haneli bir sayı var (T.C. ya da telefon olabilir). Yayınlamadan önce bak.</p>' if onbir else ''
    yanit = f'<div class="ikincil">Yanıtımız: {e(k["yanit"])}</div>' if k.get('yanit') else ''
    if k:
        eylem = f'<form method="post" action="/karar" class="eylem">{gizli_alan(oturum, a, "mesajlar")}<button name="eylem" value="bekle">Beklemeye al</button><a class="dugme tehlike" href="/sil?kod={e(a)}">Sil</a></form>'
    else:
        eylem = (f'<form method="post" action="/karar">{gizli_alan(oturum, a, "mesajlar")}<label for="y-{e(kod)}">Kısa yanıt (hoca görür, boş olabilir)</label><textarea id="y-{e(kod)}" name="yanit" rows="2" maxlength="300"></textarea>'
                 '<div class="eylem"><button class="ana" name="eylem" value="onayla">Onayla</button><button name="eylem" value="reddet">Reddet</button><button name="eylem" value="cozuldu">Çözüldü</button>'
                 f'<a class="dugme tehlike" href="/sil?kod={e(a)}">Sil</a></div></form>')
    return f'<div class="kart">{ust}<div class="metin">{e(j.get("metin", ""))}</div>{uyari}{iletisim}{bilgi}{yanit}{eylem}</div>'


def f(v, d=0.0):
    try: x = float(v); return x if x == x and abs(x) < 1e6 else d
    except (TypeError, ValueError): return d


def form_karti(a, j, k, oturum):
    kod = str(j.get('kod', '')); w, h = f(j.get('w'), 1) or 1, f(j.get('h'), 1) or 1; kutular = ''; satirlar = ''
    for al in j.get('alanlar', []) if isinstance(j.get('alanlar'), list) else []:
        if not isinstance(al, dict): continue
        X = [f(al.get('x0')), f(al.get('x1'))] + [f(p[0]) for p in al.get('kose', []) if isinstance(p, list) and len(p) == 2]; Y = [f(al.get('y0')), f(al.get('y1'))] + [f(p[1]) for p in al.get('kose', []) if isinstance(p, list) and len(p) == 2]
        p = f(al.get('r'), 10) * 1.8; x0, y0 = min(X) - p, min(Y) - p; r = RENK.get(al.get('tur'), '#666666')
        kutular += f'<rect x="{x0:.1f}" y="{y0:.1f}" width="{max(X) - min(X) + 2 * p:.1f}" height="{max(Y) - min(Y) + 2 * p:.1f}" fill="{r}" fill-opacity=".10" stroke="{r}" stroke-width="3"/><text x="{x0 + 4:.1f}" y="{y0 - 6:.1f}" font-size="22" font-weight="700" fill="{r}">{e(al.get("tur", ""))}</text>'
    resim = f'<div class="resim"><svg viewBox="0 0 {w:.0f} {h:.0f}" role="img" aria-label="Formun temiz resmi ve tanınan bölümler"><image href="/resim/{e(a)}.jpg" width="{w:.0f}" height="{h:.0f}"/>{kutular}</svg></div>'
    bilgi = f'<div class="ikincil">{e(j.get("w", ""))} × {e(j.get("h", ""))} · {len(j.get("alanlar", []))} bölüm · panel {e(j.get("surum") or "-")} · {e(j.get("tekrar", 1))} kez gönderilmiş · {e(j.get("tarih", ""))}</div>'
    yonerge = '<p class="uyari">Onaylamadan önce bak: resimde öğrenci adı, numarası, imza ya da okul adı var mı? Kutular yuvarlakların üstüne oturuyor mu?</p>'
    tablo = f'<details><summary>Bölümler</summary><table><tr><th>tür</th><th>ad</th><th>satır × sütun</th></tr>{satirlar}</table></details>'
    if k:
        ad_yaz = f'<div class="ikincil">Adı: {e(k.get("ad") or j.get("ad", ""))}</div>'
        eylem = f'<form method="post" action="/karar" class="eylem">{gizli_alan(oturum, a, "formlar")}<button name="eylem" value="bekle">Beklemeye al</button><a class="dugme tehlike" href="/sil?kod={e(a)}">Sil</a></form>'
    else:
        ad_yaz = ''
        eylem = (f'<form method="post" action="/karar">{gizli_alan(oturum, a, "formlar")}<label for="a-{e(kod)}">Formun adı (okul ya da kişi adı olmasın)</label><input type="text" id="a-{e(kod)}" name="ad" maxlength="60" value="{e(j.get("ad", ""))}">'
                 '<div class="eylem"><button class="ana" name="eylem" value="onayla">Onayla</button><button name="eylem" value="reddet">Reddet</button>'
                 f'<a class="dugme tehlike" href="/sil?kod={e(a)}">Sil</a></div></form>')
    return f'<div class="kart"><div class="ust-sat"><b>{e(j.get("ad", ""))}</b>{rozet(k)}</div>{bilgi}{resim}{ad_yaz}{"" if k else yonerge}{tablo}{eylem}</div>'


def liste_govde(sekme, oturum):
    kart, kalip, dosya, bos = (mesaj_karti, BILDIRIM_AD, 'bildirim.json', 'Henüz mesaj yok.') if sekme == 'mesajlar' else (form_karti, FORM_AD, 'form.json', 'Henüz yeni form yok.')
    ks = kayitlar(kalip, dosya); bek = [x for x in ks if not x[2]]; bit = [x for x in ks if x[2]]
    g = f'<h1>{"Mesajlar" if sekme == "mesajlar" else "Yeni optik formlar"}</h1><p class="ikincil">{len(bek)} bekliyor · {len(bit)} karar verilmiş</p>'
    g += ''.join(kart(*x, oturum) for x in bek) if bek else f'<p>{bos if not ks else "Bekleyen yok."}</p>'
    if bit: g += f'<details><summary>Karar verilenler ({len(bit)})</summary>{"".join(kart(*x, oturum) for x in bit[:60])}</details>'
    return g


def bul(ad):  # klasör adı → yol (yalnız kalıba uyan, gerçek klasör)
    if not (BILDIRIM_AD.match(ad or '') or FORM_AD.match(ad or '')): return None
    y = D / ad; return y if y.is_dir() and not y.is_symlink() else None


def karar_yaz(y, k):
    gec = y / '.karar.gec'; gec.write_text(json.dumps(dict(k, tarih=time.strftime('%Y-%m-%d %H:%M')), ensure_ascii=False, indent=1)); os.replace(gec, y / 'karar.json')


def host_uygun(host):
    ad = host.rsplit(':', 1)[0] if not host.startswith('[') else host.split(']')[0] + ']'; ad = ad.strip('[]').lower()
    if ad in ('localhost', '127.0.0.1', '::1') or ad.endswith('.ts.net') or any(ad == x or (x.startswith('.') and ad.endswith(x)) for x in EK_HOST): return True
    try: return ipaddress.ip_address(ad) in ipaddress.ip_network('100.64.0.0/10')
    except ValueError: return False


class Istek(BaseHTTPRequestHandler):
    timeout = 30; server_version = 'inceleme'; sys_version = ''
    def log_message(self, *a): pass
    def gonder(self, kod, govde, tur='text/html; charset=utf-8', ek=()):
        b = govde if isinstance(govde, bytes) else govde.encode(); self.send_response(kod)
        for k, v in (('Content-Type', tur), ('Content-Length', str(len(b))), ('Cache-Control', 'no-store'), ('X-Content-Type-Options', 'nosniff'), ('Referrer-Policy', 'same-origin'), ('X-Frame-Options', 'DENY'), ('Content-Security-Policy', CSP), ('Cross-Origin-Resource-Policy', 'same-origin'), ('Connection', 'close'), *ek): self.send_header(k, v)
        self.end_headers(); self.wfile.write(b); self.close_connection = True
    def hata(self, kod, ileti): self.gonder(kod, sayfa('Hata', f'<div class="kart"><p class="hata">{e(ileti)}</p><a class="dugme" href="/">Geri dön</a></div>'))
    def oturum(self):  # (oturum kimliği, yeni çerez başlığı)
        c = http.cookies.SimpleCookie()
        try: c.load(self.headers.get('Cookie', ''))
        except http.cookies.CookieError: pass
        o = c['oturum'].value if 'oturum' in c else ''
        if re.fullmatch(r'[A-Za-z0-9_-]{30,64}', o): return o, ()
        o = secrets.token_urlsafe(32); return o, (('Set-Cookie', f'oturum={o}; Path=/; HttpOnly; SameSite=Strict'),)
    def kapi_denetim(self):
        if not host_uygun(self.headers.get('Host', '')): self.hata(421, 'Bu adresle açılamaz.'); return False
        return True
    def do_GET(self):
        if not self.kapi_denetim(): return
        u = urlsplit(self.path); q = parse_qs(u.query, max_num_fields=10)
        if u.path == '/stil.css': return self.gonder(200, CSS, 'text/css; charset=utf-8')
        if u.path == '/':
            sekme = 'formlar' if q.get('b', [''])[0] == 'formlar' else 'mesajlar'; o, ek = self.oturum(); return self.gonder(200, sayfa('İnceleme', liste_govde(sekme, o), sayilar(), sekme), ek=ek)
        m = re.fullmatch(r'/resim/([\w-]+)\.jpg', u.path)
        if m:
            y = bul(m.group(1)); j = oku_json(y / 'form.json') if y and FORM_AD.match(y.name) else None
            try: b = (y / 'ref.jpg').read_bytes(); assert j and jpeg_boyut(b) == (j['w'], j['h'])
            except (OSError, AssertionError, ValueError, KeyError, TypeError, AttributeError): return self.gonder(404, 'yok', 'text/plain; charset=utf-8')
            return self.gonder(200, b, 'image/jpeg')
        if u.path == '/sil':
            ad = q.get('kod', [''])[0]; y = bul(ad)
            if not y: return self.hata(404, 'Böyle bir kayıt yok.')
            o, ek = self.oturum(); b = 'formlar' if FORM_AD.match(ad) else 'mesajlar'
            return self.gonder(200, sayfa('Silinsin mi?', f'<div class="kart"><h1>Silinsin mi?</h1><p>Kayıt ve resimleri sunucudan silinir. Bu geri alınamaz. (Reddetmek silmez; yalnız silmek istiyorsan devam et.)</p><form method="post" action="/karar" class="eylem">{gizli_alan(o, ad, b)}<button class="tehlike dolu" name="eylem" value="silonay">Evet, sil</button><a class="dugme" href="/?b={b}">Vazgeç</a></form></div>'), ek=ek)
        self.gonder(404, 'yok', 'text/plain; charset=utf-8')
    def do_POST(self):
        if not self.kapi_denetim(): return
        host = self.headers.get('Host', ''); org = self.headers.get('Origin', ''); sf = self.headers.get('Sec-Fetch-Site')
        if urlsplit(self.path).path != '/karar': return self.gonder(404, 'yok', 'text/plain; charset=utf-8')
        if not org or urlsplit(org).netloc != host or urlsplit(org).scheme not in ('http', 'https') or (sf is not None and sf != 'same-origin'): return self.hata(403, 'İstek bu sayfadan gelmedi, reddedildi.')
        if not self.headers.get('Content-Type', '').startswith('application/x-www-form-urlencoded'): return self.hata(415, 'Geçersiz istek.')
        try: n = int(self.headers.get('Content-Length', ''))
        except ValueError: return self.hata(411, 'Geçersiz istek.')
        if not 0 < n <= 4096: return self.hata(413, 'İstek çok büyük.')
        try: q = parse_qs(self.rfile.read(n).decode('utf-8'), max_num_fields=12, strict_parsing=True)
        except (ValueError, UnicodeDecodeError): return self.hata(400, 'Geçersiz istek.')
        al = lambda ad: (q.get(ad) or [''])[0]; o, _ = self.oturum()
        if not hmac.compare_digest(al('b'), belirtec(o)): return self.hata(403, 'Oturum süresi dolmuş ya da istek bu sayfadan gelmedi. Sayfayı yenileyip yeniden dene.')
        y = bul(al('kod')); b = 'formlar' if FORM_AD.match(al('kod')) else 'mesajlar'; eylem = al('eylem')
        if not y: return self.hata(404, 'Böyle bir kayıt yok.')
        form = FORM_AD.match(y.name) is not None
        try:
            if eylem == 'silonay': shutil.rmtree(y)
            elif eylem == 'bekle': (y / 'karar.json').unlink(missing_ok=True)
            elif form and eylem in ('onayla', 'reddet'):
                k = {'durum': KARAR[eylem]}
                if eylem == 'onayla':
                    ad = al('ad').strip()
                    try: ad_gecerli(ad, 60)
                    except ValueError: return self.hata(400, 'Form adı uygun değil: harf, rakam ve sade noktalama; okul ya da kişi adı, 7 haneden uzun sayı olmasın.')
                    k['ad'] = ad
                karar_yaz(y, k)
            elif not form and eylem in KARAR: karar_yaz(y, {'durum': KARAR[eylem], 'yanit': temiz(al('yanit'), 300)})
            else: return self.hata(400, 'Geçersiz istek.')
        except (OSError, ValueError): return self.hata(500, 'Kaydedilemedi.')
        self.send_response(303); self.send_header('Location', f'/?b={b}'); self.send_header('Content-Length', '0'); self.send_header('Connection', 'close'); self.end_headers(); self.close_connection = True


class Sunucu(ThreadingHTTPServer):
    daemon_threads = True
    def handle_error(self, *a): pass


if __name__ == '__main__':
    Sunucu((os.environ.get('YONETIM_DINLE', '127.0.0.1'), int(os.environ.get('YONETIM_KAPI', '8000'))), Istek).serve_forever()
