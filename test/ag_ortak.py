"""Eşitleme denemelerinin ortak parçası: uygulamanın Ag.java'sı bilgisayarda çalışır, sayfadaki NSRMobil ona bağlanır."""
import shutil, subprocess, tempfile
from pathlib import Path
from ortak import KOK
KOPRU_JS = r"""
(() => {
  if (location.protocol === 'about:') return;
  const w = new WebSocket('ws://127.0.0.1:47900/'), sira = []; let sanal = 1000000; const ag = window.__ag = { giden: 0, gelen: 0, kare: 0 }; w.binaryType = 'arraybuffer';
  const yolla = (op, c, d) => { const b = new Uint8Array(5 + (d ? d.length : 0)); b[0] = op; new DataView(b.buffer).setUint32(1, c); if (d) b.set(d, 5); ag.giden += b.length; if (w.readyState === 1) w.send(b); else sira.push(b); };
  w.onopen = () => sira.splice(0).forEach((b) => w.send(b));
  const coz = (s) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0)), buyuk = new Map(); let n = 0;
  w.onmessage = (e) => { const b = new Uint8Array(e.data), c = new DataView(e.data).getUint32(1), d = b.subarray(5); ag.gelen += b.length;
    if (b[0] !== 21) window.nsrAg(b[0] === 20 ? 'ac' : 'kapan', c); else if (d.length <= 32768) { let s = ''; for (const x of d) s += String.fromCharCode(x); window.nsrAg('veri', c, btoa(s)); } else { buyuk.set('/ag/' + (++n), d.slice()); window.nsrAg('veri', c, null, n); } };
  const f = window.fetch; window.fetch = (u, ...a) => { if (buyuk.has(u)) { const d = buyuk.get(u); buyuk.delete(u); return Promise.resolve(new Response(d)); } return f(u, ...a); };
  let kayit = ''; try { kayit = localStorage.getItem('t-mobil-kayit') || ''; } catch (e) {}
  window.NSRMobil = { surum: () => '9', kayitOku: () => kayit, kayitYaz: (m) => { kayit = m; try { localStorage.setItem('t-mobil-kayit', m); } catch (e) {} return true; }, kaydet: (ad, t, b) => { (window.__kaydedilen = window.__kaydedilen || []).push(ad); return 'İndirilenler/' + ad; }, paylas() {}, yazdir() {},
    agBilgi: () => JSON.stringify({ ad: window.__telAd || 'Deneme Telefonu', ipler: [['wlan0', '127.0.0.1']] }), agAc: () => { yolla(10, 0); return ''; }, agKapat: () => yolla(11, 0), agBaglan: (ip) => { const c = ++sanal; yolla(15, c, new TextEncoder().encode(ip)); return c; },
    agGonder: (c, b) => { yolla(12, c, coz(b)); return true; }, agIzin: (c) => yolla(13, c), agKes: (c) => yolla(14, c), ekranAcik: (e) => { window.__ekran = e; } };
})();
"""


class Kopru:
    def __init__(self):
        self.d = tempfile.mkdtemp(prefix='nsr-ag-')
        subprocess.run(['javac', '-d', self.d, KOK / 'mobil/src/io/github/ustacirak/nsrpanel/Ag.java', KOK / 'test/AgDeneme.java'], check=True)
        self.p = subprocess.Popen(['java', '-cp', self.d, 'io.github.ustacirak.nsrpanel.AgDeneme'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        assert self.p.stdout.readline().strip() == 'hazir', 'köprü açılamadı'

    def kapat(self):
        self.p.stdin.close(); self.p.wait(5); shutil.rmtree(self.d, ignore_errors=True)
