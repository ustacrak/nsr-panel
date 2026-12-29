#!/usr/bin/env python
"""Toplu tarama uçtan uca: yoklama, panel optiği, yayınevi optiği, boş ve yabancı sayfalar tek PDF'te karışık ve dönük.
  python test/toplu.py [çıktı] [tohum]     (playwright; CV_PYTHON: opencv'li python; qpdf)
"""
import json, os, subprocess, sys, tempfile, time
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from ortak import BASLANGIC_JS, KOK, Sonuclar, Sunucu, raporla, sayfa_izle, tarayici_baslat
C = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(prefix='nsr-toplu-')); C.mkdir(parents=True, exist_ok=True); TOHUM = sys.argv[2] if len(sys.argv) > 2 else '3'
PY = os.environ.get('CV_PYTHON', str(Path.home() / 'miniconda3/envs/genel/bin/python')); T = lambda a: f'[data-test={a}]'; S = Sonuclar('toplu'); k = S.kontrol
subprocess.run(['node', KOK / 'test' / 'kagit-uret.mjs', C / 'okul.json'], check=True, stdout=subprocess.DEVNULL); okul = json.loads((C / 'okul.json').read_text())
ot = okul['oturumlar'][0]; at = ot['yerlesim']['atamalar']; ad = {o['no']: o for o in okul['ogrenciler']}
sunucu = Sunucu(); _, url = sunucu.kopya('t'); konsol, ag, pen = [], [], []


def ac(b):
    ctx = b.new_context(viewport={'width': 1366, 'height': 900}, device_scale_factor=2, locale='tr-TR'); ctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}")
    pg = ctx.new_page(); sayfa_izle(pg, konsol, ag, pen); pg.goto(url); pg.reload(); pg.wait_for_selector('html[data-hazir]')
    pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pg.click(T('pencere-tamam')); return pg


def bas(pg, tur):
    pg.evaluate("location.hash = '#/sonuc/tytoturum'"); pg.wait_for_selector(T('yazdir')); pg.evaluate('window.__yazdirildi = 0'); pg.click(T('yazdir')); pg.click(T('yazdir-' + tur))
    if tur == 'optik': pg.select_option(T('optik-salon'), index=1); pg.click(T('pencere-tamam'))
    pg.wait_for_function('window.__yazdirildi > 0'); pg.emulate_media(media='print')


def cek(pg, i, a): y = C / (a + '.png'); pg.locator('#yazdir > .sayfa').nth(i).screenshot(path=y); return str(y)


with sync_playwright() as p:
    b = tarayici_baslat(p); pg = ac(b); bas(pg, 'kroki'); n = pg.locator('#yazdir > .sayfa').count()
    yok = pg.evaluate("""() => [...document.querySelectorAll('#yazdir > .sayfa')].flatMap((s, i) => { [...s.querySelectorAll('.p-kroki > .p-yok')].pop().style.background = '#333';
      return [...s.querySelectorAll('.p-koltuk.dolu')].filter((x, j) => j % 9 === i % 9).map((x) => { x.querySelector('.p-yok').style.background = '#333'; return [i, x.querySelector('.p-alt span').textContent]; }); })""")
    sayfa = [cek(pg, i, f'kroki{i}') for i in range(n - 1)]; yok = sorted(x for i, x in yok if i < n - 1); pg.emulate_media(media='screen'); pg.evaluate("window.dispatchEvent(new Event('afterprint'))")  # son salonun kâğıdı unutulmuş
    bas(pg, 'optik'); panel = pg.evaluate("""() => [0, 1, 2].map((s) => { const sf = document.querySelectorAll('#yazdir > .sayfa')[s], d = Kagit.optik(Kagit.FORMLAR.TYT), c = ['', '', '', ''];
      const nokta = (x, y) => { const e = document.createElement('div'); Object.assign(e.style, { position: 'absolute', left: (x - 1.7) + 'mm', top: (y - 1.7) + 'mm', width: '3.4mm', height: '3.4mm', borderRadius: '50%', background: '#444' }); sf.append(e); };
      d.sorular.forEach((q, j) => { const v = (j * 7 + s * 3) % 6; if (v < 5) nokta(q.x + d.sikX(v), q.y); c[q.bolum] += v < 5 ? 'ABCDE'[v] : ' '; }); nokta(Kagit.KITAPCIK.x + Kagit.KITAPCIK.ara * s, Kagit.KITAPCIK.y); return [sf.querySelector('.o-bilgi b').textContent, c]; })""")
    sayfa += [cek(pg, i, f'optik{i}') for i in range(3)]; (C / 'okul.json').write_text(pg.evaluate('JSON.stringify(NSR.veri())')); b.close()  # baskı, kâğıdın düzenini kayda yazar
    # yayınevi formu: yok yazılmamış, panel optiği olmayan öğrenciler
    og = [ad[a['no']] for a in at if a['no'] not in yok and a['no'] not in [x[0] for x in panel]][5:21]
    kisi = [dict(no=o['no'], ad=o['ad'], sinif=o['sube'].split('/')[0], sube=o['sube'].split('/')[1], tc=str(10000000146 + i * 1234567), alan='SAY', kitapcik='AB'[i % 2]) for i, o in enumerate(og)]
    (C / 'kisi.json').write_text(json.dumps(kisi)); subprocess.run([PY, KOK / 'test' / 'pronet_uret.py', C, C / 'kisi.json', '0.2'], check=True); dogru = dict(zip([o['no'] for o in og], json.loads((C / 'dogru.json').read_text()))) | dict(panel)
    sayfa += [str(C / f'p{i}.png') for i in range(len(og))] + ['bos'] * 4 + ['yabanci']; (C / 'sayfa.json').write_text(json.dumps(sayfa))
    for tur in ('renkli', 'faks', 'gri'):
        subprocess.run([PY, KOK / 'test' / 'toplu_pdf.py', C / f'{tur}.pdf', tur, C / 'sayfa.json', TOHUM], check=True); duz = json.loads((C / f'{tur}.json').read_text())
        b = tarayici_baslat(p); pg = ac(b); pg.click(T('sekme-tara')); t0 = time.time(); pg.set_input_files(T('tarama-dosya'), str(C / f'{tur}.pdf')); pg.wait_for_selector(T('toplu-ozet'), timeout=300000)
        print(tur, round(time.time() - t0, 1), 'sn,', len(sayfa), 'sayfa ·', pg.inner_text(T('toplu-ozet')).replace('\n', ' | ')); pg.screenshot(path=C / f'{tur}.png')
        z = pg.inner_text(T('toplu-ozet')); v = pg.evaluate('NSR.veri().oturumlar'); op = v[0].get('optik') or {}
        k(tur + ': sayfalar türüne ayrıldı', f'{n - 1} yoklama, {len(dogru)} optik, 4 boş sayfa' in z, z)
        k(tur + ': optikler doğru sınava yazıldı (hangisi olduğunu yoklama söyledi)', set(op) == set(dogru) and not v[1].get('optik'), (sorted(set(dogru) - set(op)), sorted(set(op) - set(dogru))))
        f, ses = {}, 0  # önemli olan ses: yanlış okunup "kontrol et" diye de işaretlenmeyen cevap
        for no, c in dogru.items():
            if no not in op: continue
            y = [(b, i) for b, x in enumerate(c) for i, v in enumerate(x) if op[no]['c'][b][i:i + 1] != v]; f[no] = len(y); sz = sorted(set(y) - {tuple(q[:2]) for q in op[no].get('q') or []}); ses += len(sz)
            if sz: print('  işaretsiz:', no, 'kâğıt', (['panel'] * 3 + [f'p{i}' for i in range(99)])[([x[0] for x in panel] + [o['no'] for o in og]).index(no)], [(b, i + 1, c[b][i], op[no]['c'][b][i:i + 1]) for b, i in sz])
        print('  yanlış cevap', sum(f.values()), '/', 160 * len(f), '· işaretsiz', ses, '· bakılacak', sum(x['s'] for x in op.values())); k(tur + ': cevaplar doğru', ses <= 2 and sum(f.values()) <= (60 if tur == 'faks' else 5), (ses, {a: x for a, x in f.items() if x}))
        dr = {x['no']: x['durum'] for x in pg.evaluate("Katilim.liste(NSR.veri(), NSR.veri().oturumlar[0]).map((x) => ({ no: x.no, durum: x.durum }))")}; gelmedi = sorted(a for a, x in dr.items() if x == 'girmedi'); cel = [a for a in yok if a in dogru]
        k(tur + ': yoklama doğru', gelmedi == [a for a in yok if a not in cel], (sorted(set(yok) ^ set(gelmedi)), cel))
        k(tur + ': yok yazılıp optiği gelen öğrenci ayrıca gösterildi', cel and all(dr[a] not in ('girdi', 'girmedi') for a in cel), {a: dr[a] for a in cel})
        k(tur + ': gelmeyen salon ve yabancı sayfa söylendi', 'Yoklaması gelmeyen salon' in z and 'Bakılacak sayfa' in z and str([x[0] for x in duz].index('yabanci') + 1) in z.split('Bakılacak sayfa')[1], z)
        don = sum(1 for y, d in duz if y not in ('bos', 'yabanci') and (d + (3 if tur == 'gri' else 0)) % 4); k(tur + ': dönük sayfalar sayıldı', f'{don} ters ya da yan' in z, (don, z))
        b.close()
k('konsol hatası yok', not konsol, konsol[:3]); k('alert yok, ağ yalnız yerel', not pen and not ag, (pen, ag)); sunucu.kapat(); print('Çıktılar:', C); sys.exit(0 if raporla({'t': S.liste}) else 1)
