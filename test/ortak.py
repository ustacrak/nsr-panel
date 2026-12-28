"""Test betiklerinin ortak parçaları: yerel sunucu, tarayıcı, sahte klasör seçici, OPFS ve Excel yardımcıları.

file:// altında OPFS (navigator.storage.getDirectory) güvenlik nedeniyle kapalı; bu yüzden klasör akışı
gizli Chromium'da http://127.0.0.1 üzerinden sunulan teslim klasörü kopyasıyla denenir. showDirectoryPicker
yerine OPFS'te bir klasör döndüren sahte seçici konur; tutamaç gerçek FileSystemDirectoryHandle'dır
(IndexedDB'ye yazılır, izin sorguları test için taklit edilir).
"""
import base64, functools, glob, http.server, os, re, shutil, socketserver, subprocess, sys, tempfile, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

KOK = Path(__file__).resolve().parent.parent
TESLIM = KOK / 'dist' / 'NSR-Panel'

# Her sayfada: yazdırma taklidi, sahte seçici, izin taklidi, yazma hatası enjeksiyonu
BASLANGIC_JS = r"""
(() => {
  window.print = () => { window.__yazdirildi = (window.__yazdirildi || 0) + 1; };
  const ls = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  window.__klasorAd = () => ls('t-klasor') || location.pathname.replace(/[^a-z0-9]+/gi, '_');
  if (ls('t-api') === 'yok') { try { delete window.showDirectoryPicker; } catch (e) { window.showDirectoryPicker = undefined; } }
  else {
    window.__secilen = 0;
    window.showDirectoryPicker = async () => {
      window.__secilen++;
      const k = await navigator.storage.getDirectory();
      return await k.getDirectoryHandle(window.__klasorAd(), { create: true });
    };
  }
  window.showSaveFilePicker = async (o) => { window.__kaydet = o; if (ls('t-kaydet') === 'iptal') throw new DOMException('iptal', 'AbortError'); return (await (await navigator.storage.getDirectory()).getDirectoryHandle('Belgeler', { create: true })).getFileHandle(o.suggestedName, { create: true }); };
  if (typeof FileSystemDirectoryHandle !== 'undefined') {
    const P = FileSystemDirectoryHandle.prototype;
    window.__izin = ls('t-izin') !== 'prompt';
    P.queryPermission = async function () { return window.__izin ? 'granted' : 'prompt'; };
    P.requestPermission = async function () { if (ls('t-istek') === 'denied') return 'denied'; window.__izin = true; return 'granted'; };
    const FH = FileSystemFileHandle.prototype, cw = FH.createWritable; FH.queryPermission = P.queryPermission; FH.requestPermission = P.requestPermission;
    window.__yazSay = 0;
    FH.createWritable = async function (...a) {
      window.__yazSay++;
      if (window.__yazHata) { const e = new Error('Disk dolu'); e.name = 'NotAllowedError'; throw e; }
      return cw.apply(this, a);
    };
  }
})();
"""


def tarayici_baslat(p):
    try:
        return p.chromium.launch(headless=True)
    except Exception:
        yollar = sorted(glob.glob(os.path.expanduser('~/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell')))
        yollar = [y for y in yollar if os.access(y, os.X_OK)]
        if not yollar:
            raise
        return p.chromium.launch(headless=True, executable_path=yollar[-1])


class Sunucu:
    """Geçici bir kök klasörü http://127.0.0.1:<port>/ olarak sunar."""

    def __init__(self):
        self.kok = Path(tempfile.mkdtemp(prefix='sy-sunucu-'))
        isleyici = functools.partial(_Sessiz, directory=str(self.kok))
        self.httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), isleyici)
        self.httpd.daemon_threads = True
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def kopya(self, ad):
        """Teslim klasörünü <kök>/<ad>/NSR-Panel olarak kopyalar → (dizin, adres)."""
        hedef = self.kok / ad / 'NSR-Panel'
        shutil.copytree(TESLIM, hedef)
        return hedef, f'http://127.0.0.1:{self.port}/{ad}/NSR-Panel/NSR%20Panel.html'

    def kapat(self):
        self.httpd.shutdown()
        shutil.rmtree(self.kok, ignore_errors=True)


class _Sessiz(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


class Sonuclar:
    def __init__(self, onek):
        self.onek = onek
        self.liste = []

    def kontrol(self, ad, kosul, ayrinti=''):
        self.liste.append((f'{self.onek}: {ad}', bool(kosul), str(ayrinti)[:300]))
        return bool(kosul)


def sayfa_izle(sayfa, konsol, ag, pencereler):
    sayfa.on('console', lambda m: konsol.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
    sayfa.on('pageerror', lambda e: konsol.append('pageerror: ' + str(e)))
    sayfa.on('request', lambda r: ag.append(r.url) if not re.match(r'^(http://127\.0\.0\.1|file|data|blob):|^https://raw\.githubusercontent\.com/ustacrak/nsr-panel/yayin/(surum|formlar)\.json$', r.url) else None)
    sayfa.on('dialog', lambda d: d.accept() if d.type == 'beforeunload' else (pencereler.append(d.message), d.dismiss()))


# ---------- sayfa içi yardımcılar ----------
def opfs_hazirla(pg, html=True):
    """Bu sayfanın sahte seçicisinin döndüreceği OPFS klasörünü oluşturur (isteğe bağlı: HTML dosyası ile)."""
    return pg.evaluate("""async (html) => {
      const k = await navigator.storage.getDirectory();
      const d = await k.getDirectoryHandle(window.__klasorAd(), { create: true });
      if (html) await d.getFileHandle(decodeURIComponent(location.pathname.split('/').pop()), { create: true });
      return d.name; }""", html)


def opfs_yaz(pg, ad, bayt_b64=None, metin=None):
    pg.evaluate("""async ([yol, b64, metin]) => {
      const k = await navigator.storage.getDirectory(), p = yol.split('/'), ad = p.pop();
      let d = await k.getDirectoryHandle(window.__klasorAd(), { create: true });
      for (const x of p) d = await d.getDirectoryHandle(x, { create: true });
      const f = await d.getFileHandle(ad, { create: true });
      const w = await f.createWritable();
      await w.write(b64 !== null ? Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) : metin);
      await w.close(); }""", [ad, bayt_b64, metin])


def opfs_oku(pg, ad):
    return pg.evaluate("""async (yol) => {
      const k = await navigator.storage.getDirectory(), p = yol.split('/'), ad = p.pop();
      let d = await k.getDirectoryHandle(window.__klasorAd(), { create: true });
      for (const x of p) d = await d.getDirectoryHandle(x, { create: true });
      try { return await (await (await d.getFileHandle(ad)).getFile()).text(); } catch (e) { return null; } }""", ad)


def opfs_sil(pg, ad):
    pg.evaluate("""async (yol) => {
      const k = await navigator.storage.getDirectory(), p = yol.split('/'), ad = p.pop();
      let d = await k.getDirectoryHandle(window.__klasorAd(), { create: true });
      for (const x of p) d = await d.getDirectoryHandle(x, { create: true });
      await d.removeEntry(ad); }""", ad)


def giden_al(pg, desen, sn=10):
    """Panelin Dosyalar/Giden'e yazdığı, adı desene uyan dosya → (ad, bayt)"""
    for _ in range(sn * 5):
        r = pg.evaluate("""async (desen) => {
          let d = await navigator.storage.getDirectory();
          try { for (const x of [window.__klasorAd(), 'Dosyalar', 'Giden']) d = await d.getDirectoryHandle(x); } catch (e) { return null; }
          for await (const [ad, h] of d.entries()) if (new RegExp(desen).test(ad)) {
            const b = new Uint8Array(await (await h.getFile()).arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x);
            if (b.length) return [ad, btoa(s)]; }
          return null; }""", desen)
        if r: return r[0], base64.b64decode(r[1])
        pg.wait_for_timeout(200)
    raise AssertionError('Giden klasöründe yok: ' + desen)


def xlsx_yaz(pg, ad, sayfalar, klasor='Dosyalar/Gelen/'):
    """Uygulamanın kendi Xlsx yazıcısıyla bir .xlsx üretip OPFS klasörüne koyar. sayfalar: [(ad, satirlar)]"""
    b64 = pg.evaluate("""(sayfalar) => {
      const b = Xlsx.olustur(sayfalar.map(([ad, satirlar]) => ({ ad, genislikler: [14, 30, 10], satirlar, baslikSatiri: 0 })));
      let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); }""", [[a, s] for a, s in sayfalar])
    opfs_yaz(pg, klasor + ad, bayt_b64=b64)


def kayit_coz(metin):
    """sinav-kayit.txt içeriğini sözlüğe çevirir (eval yok)."""
    import json
    i, j = metin.index('{'), metin.rindex('}')
    return json.loads(metin[i:j + 1])


def kayit_yaz_metni(kimlik, veri, zaman='2026-12-01T10:00:00.000Z'):
    import json
    return 'globalThis.SINAV_KAYIT = ' + json.dumps({'kimlik': kimlik, 'zaman': zaman, 'bicim': 1, 'veri': veri}, ensure_ascii=False) + ';\n'


def pdf_sayfa(yol):
    cikti = subprocess.run(['pdfinfo', str(yol)], capture_output=True, text=True).stdout
    return int(re.search(r'Pages:\s+(\d+)', cikti).group(1))


def calistir_paralel(senaryolar, hedef, onek):
    """Senaryoları ayrı süreçlerde paralel koşturur. senaryolar: {ad: işlev(cikti_klasoru) -> [(ad, ok, ayrinti)]}"""
    from concurrent.futures import ProcessPoolExecutor
    sonuc = {}
    with ProcessPoolExecutor(max_workers=min(len(senaryolar), os.cpu_count() or 2, 6)) as ex:
        isler = {ad: ex.submit(f, hedef / ad) for ad, f in senaryolar.items()}
        for ad, is_ in isler.items():
            try:
                sonuc[ad] = is_.result()
            except Exception as e:  # senaryo tümden patlarsa bunu kalan olarak göster
                sonuc[ad] = [(f'{ad}: senaryo çöktü', False, repr(e)[:300])]
    return sonuc


def raporla(sonuc):
    toplam = gecen = 0
    for ad, liste in sonuc.items():
        for k, ok, ay in liste:
            toplam += 1; gecen += ok
            print(('GECTI  ' if ok else 'KALDI  ') + k + ((' -> ' + ay) if (ay and not ok) else ''))
    print(f'\n{gecen}/{toplam} geçti.')
    return gecen == toplam
