#!/usr/bin/env python
"""Birlikte okuma: yavaş telefon (merkez) ProNET kâğıtlarını tararken bilgisayar karelere yardım eder. Yardımsız ve yardımlı süre karşılaştırılır.
  python test/ag-tara.py [çıktı] [telefonun bir kareye harcadığı ek ms] [kâğıt başına sn]"""
import json, os, subprocess, sys, tempfile, time
from pathlib import Path
from playwright.sync_api import sync_playwright
from ortak import BASLANGIC_JS, KOK, Sonuclar, Sunucu, raporla, sayfa_izle
from ag_ortak import KOPRU_JS, Kopru
C = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(prefix='nsr-agt-')); C.mkdir(parents=True, exist_ok=True); GEC = int(sys.argv[2]) if len(sys.argv) > 2 else 700; SN = sys.argv[3] if len(sys.argv) > 3 else '1.2'
T = lambda a: f'[data-test={a}]'; S = Sonuclar('ag-tara'); k = S.kontrol
subprocess.run(['node', KOK / 'test' / 'kagit-uret.mjs', C / 'okul.json'], check=True, stdout=subprocess.DEVNULL); okul = json.loads((C / 'okul.json').read_text())
ot = okul['oturumlar'][0]; at = ot['yerlesim']['atamalar']; s0 = at[0]['salonId']; og = [next(o for o in okul['ogrenciler'] if o['no'] == a['no']) for a in at if a['salonId'] == s0][:12]; kisi = []
for n, o in enumerate(og): sn, sb = o['sube'].split('/'); kisi.append(dict(no=o['no'], ad=o['ad'], sinif=sn, sube=sb, tc=str(10000000146 + n * 1234567), alan=['SAY', 'EA', 'SÖZ'][n % 3], kitapcik='ABCD'[n % 4]))
(C / 'kisi.json').write_text(json.dumps(kisi)); subprocess.run([os.environ.get('CV_PYTHON', str(Path.home() / 'miniconda3/envs/genel/bin/python')), KOK / 'test' / 'pronet_uret.py', C, C / 'kisi.json', SN], check=True); dogru = json.loads((C / 'dogru.json').read_text())
# telefonun işlemcisi yavaş: her karenin yanıtı GEC ms geç gelir, tek işçi
YAVAS = """(() => { Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 2 }); const W = window.Worker; window.Worker = function (...a) { const w = new W(...a), son = []; let f = null, tur = ''; const p = { postMessage: (m, t) => { tur = m.tur; w.postMessage(m, t); }, terminate: () => w.terminate(), set onmessage(x) { f = x; }, set onerror(x) { w.onerror = x; } }; w.onmessage = (e) => setTimeout(() => f(e), tur === 'kare' ? %d : 0); return p; }; })();""" % GEC
sunucu, kopru = Sunucu(), Kopru(); konsol, ag, pen = [], [], []; sonuc = {}
OKU = 'NSR.veri().oturumlar[0].optik || {}'
with sync_playwright() as p:
    yol = sorted(Path.home().glob('.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell'))[-1]; pb = p.chromium.launch(headless=True, executable_path=yol)
    for tur in ('yalniz', 'yardimli', 'kopan'):
        b = p.chromium.launch(headless=True, executable_path=yol, args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={C / "k.mjpeg"}'])
        ctx = b.new_context(locale='tr-TR', viewport={'width': 412, 'height': 900}, device_scale_factor=2, is_mobile=True, has_touch=True, permissions=['camera']); ctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}" + KOPRU_JS + YAVAS)
        tel = ctx.new_page(); sayfa_izle(tel, konsol, ag, pen); tel.goto(sunucu.kopya(tur)[1]); tel.wait_for_selector('html[data-hazir]'); tel.click(T('sekme-ayarlar')); tel.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); tel.click(T('pencere-tamam')); pc = None
        if tur != 'yalniz':
            tel.click(T('sekme-ayarlar')); tel.click(T('cihazlar-ac')); tel.click(T('ag-ac')); tel.wait_for_selector(T('ag-kod-goster')); pctx = pb.new_context(locale='tr-TR'); pctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}"); pc = pctx.new_page(); sayfa_izle(pc, konsol, ag, pen); pc.goto(sunucu.kopya('pc-' + tur)[1]); pc.reload(); pc.wait_for_selector('html[data-hazir]')
            pc.click(T('sekme-ayarlar')); pc.click(T('cihazlar-ac')); pc.fill(T('ag-kod'), tel.inner_text(T('ag-kod-goster'))); pc.click(T('ag-baglan')); pc.wait_for_selector(T('ag-liste')); pc.wait_for_timeout(500)
        tel.click(T('sekme-tara')); tel.select_option(T('tara-hedef'), ot['id'] + '|' + ot['sinavlar'][0]['id']); tel.click(T('kamera-ac')); t0 = time.time(); ilk = {}; hepsi = None
        while time.time() - t0 < 70:
            n = tel.evaluate(OKU); d = [i for i, o in enumerate(og) if n.get(o['no'], {}).get('c') == dogru[i]]
            for i in d: ilk.setdefault(i, round(time.time() - t0, 1))
            if tur == 'kopan' and pc and len(d) >= 4: pc.close(); pc = None; print('  bilgisayar', len(d), 'kâğıttan sonra kapandı')
            if len(d) == 12: hepsi = round(time.time() - t0, 1); break
            tel.wait_for_timeout(200)
        if not hepsi: n = tel.evaluate(OKU); print('  tutmayan', {i: [(b, q, d, c, [b, q] in n[o['no']]['q']) for b, (x, y) in enumerate(zip(dogru[i], n[o['no']]['c'])) for q, (d, c) in enumerate(zip(x, y)) if d != c][:8] if o['no'] in n else 'yok' for i, o in enumerate(og) if n.get(o['no'], {}).get('c') != dogru[i]})  # (ders, soru, doğru, okunan, uyarılı mı)
        say = tel.evaluate('Tara._havuz().say'); print(tur, '· 12 kâğıt:', hepsi, 'sn · kareler', say, '· sayaç:', tel.inner_text(T('sayac')), '· gelen/giden KB', tel.evaluate('[Math.round(__ag.gelen / 1024), Math.round(__ag.giden / 1024)]')); sonuc[tur] = (hepsi, say)
        if tur == 'yardimli':
            tel.screenshot(path=C / 'yardimli.png'); k('sayaç yardım eden cihazı gösteriyor', '1 cihaz yardım ediyor' in tel.inner_text(T('sayac'))); pc.wait_for_timeout(1500); n = pc.evaluate(OKU); k('okunan 12 optik bilgisayara da kendiliğinden geçti', all(n.get(o['no'], {}).get('c') == dogru[i] for i, o in enumerate(og)), len(n))
            b2 = tel.evaluate(OKU); k('T.C., sınıf, şube, kitapçık yardımla da doğru', all(b2[o['no']]['b']['tc'] == kisi[i]['tc'] and b2[o['no']]['b']['sube'] == kisi[i]['sube'] and b2[o['no']]['k'] == kisi[i]['kitapcik'] for i, o in enumerate(og)))
            pc.evaluate("(id) => { location.hash = '#/katilim/' + id; }", ot['id']); pc.wait_for_selector(T('katilim')); pc.click(T('ozet-hepsi')); pc.locator(f"[data-no='{og[2]['no']}'] {T('cevaplar')}").click(); pc.wait_for_selector(T('duzelt')); pc.wait_for_timeout(300); pc.click(T('d-sekme-0')); k('kâğıdın resmi bilgisayarda düzeltirken görünüyor', pc.locator('.duzelt .kesit').count() > 5, pc.locator('.duzelt .kesit').count()); pc.screenshot(path=C / 'pc-duzelt.png')
        b.close()
    # panelin kendi kâğıtları: bilgisayar basar, boş telefon kaydı ağdan alır, tarar; kareyi yalnız bilgisayar okuyabilir (telefon çok yavaş)
    ctx = pb.new_context(viewport={'width': 1366, 'height': 900}, device_scale_factor=2, locale='tr-TR'); ctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}"); pc = ctx.new_page(); sayfa_izle(pc, konsol, ag, pen); pc.goto(sunucu.kopya('basan')[1]); pc.reload(); pc.wait_for_selector('html[data-hazir]')
    pc.click(T('sekme-ayarlar')); pc.set_input_files(T('yedek-dosya'), str(C / 'okul.json')); pc.click(T('pencere-tamam')); pc.evaluate("location.hash = '#/sonuc/tytoturum'"); pc.wait_for_selector(T('yazdir'))
    def bas(tur):
        pc.evaluate('window.__yazdirildi = 0'); pc.click(T('yazdir')); pc.click(T('yazdir-' + tur))
        if tur == 'optik': pc.select_option(T('optik-salon'), index=1); pc.click(T('pencere-tamam'))
        pc.wait_for_function('window.__yazdirildi > 0')
    def goruntu(ad): pc.emulate_media(media='print'); pc.locator('#yazdir > .sayfa').first.screenshot(path=C / ad); pc.emulate_media(media='screen'); pc.evaluate("window.dispatchEvent(new Event('afterprint'))")
    bas('kroki'); yoklar = pc.evaluate("""() => { const s = document.querySelector('#yazdir > .sayfa'), y = []; [...s.querySelectorAll('.p-koltuk.dolu')].forEach((k, j) => { if (j % 6 === 1) { k.querySelector('.p-yok').style.background = '#333'; y.push(k.querySelector('.p-alt span').textContent); } }); [...s.querySelectorAll('.p-kroki > .p-yok')].pop().style.background = '#333'; return y; }"""); goruntu('q0.png')
    bas('optik'); ono, ocv = pc.evaluate("""() => { const d = Kagit.optik(Kagit.FORMLAR.TYT), sf = document.querySelector('#yazdir > .sayfa'), b = ['', '', '', '']; const nokta = (x, y, r) => { const e = document.createElement('div'); Object.assign(e.style, { position: 'absolute', left: (x - r) + 'mm', top: (y - r) + 'mm', width: 2 * r + 'mm', height: 2 * r + 'mm', borderRadius: '50%', background: '#444' }); sf.append(e); };
      d.sorular.forEach((q, j) => { const v = (j * 7) % 6; if (v < 5) nokta(q.x + d.sikX(v), q.y, 1.7); b[q.bolum] += v < 5 ? 'ABCDE'[v] : ' '; }); return [sf.querySelector('.o-bilgi b').textContent, b]; }"""); goruntu('q1.png')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-t', '3', '-r', '10', '-i', C / 'q0.png', '-loop', '1', '-t', '3', '-r', '10', '-i', C / 'q1.png', '-filter_complex', ';'.join(f'[{i}]scale=-2:1500,pad=1920:1600:{300 + i * 120}:(oh-ih)/2:color=0x705040,setsar=1,format=yuvj420p[v{i}]' for i in (0, 1)) + ';[v0][v1]concat=n=2', '-q:v', '3', C / 'q.mjpeg'], check=True)
    b = p.chromium.launch(headless=True, executable_path=yol, args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={C / "q.mjpeg"}']); ctx = b.new_context(locale='tr-TR', viewport={'width': 412, 'height': 900}, is_mobile=True, has_touch=True, permissions=['camera']); ctx.add_init_script(BASLANGIC_JS + KOPRU_JS + YAVAS.replace(str(GEC) + ' : 0', '60000 : 0'))
    tel = ctx.new_page(); sayfa_izle(tel, konsol, ag, pen); tel.goto(sunucu.kopya('bos-tel')[1]); tel.wait_for_selector('html[data-hazir]'); tel.click(T('sekme-ayarlar')); tel.click(T('cihazlar-ac')); tel.click(T('ag-ac')); tel.wait_for_selector(T('ag-kod-goster')); pc.click(T('sekme-ayarlar')); pc.click(T('cihazlar-ac')); pc.fill(T('ag-kod'), tel.inner_text(T('ag-kod-goster'))); pc.click(T('ag-baglan')); tel.wait_for_function('NSR.veri().oturumlar.length === 2'); tel.wait_for_timeout(400)
    tel.click(T('sekme-tara')); tel.click(T('kamera-ac')); t0 = time.time(); o = None
    while time.time() - t0 < 40:
        o = pc.evaluate("NSR.veri().oturumlar.find((x) => x.id === 'tytoturum')")
        if o.get('yoklama', {}).get('salon') and ono in o.get('optik', {}): break
        pc.wait_for_timeout(300)
    print('karekodlu kâğıtlar', round(time.time() - t0, 1), 'sn', tel.evaluate('Tara._havuz().say'), tel.inner_text(T('sayac'))); k('telefonda taranan yoklama kâğıdı bilgisayara işlendi', sorted(n for n, x in o.get('yoklama', {}).get('kisi', {}).items() if x['d'] == 'yok') == sorted(yoklar), (o.get('yoklama'), yoklar)); k('telefonda taranan basılı optik bilgisayarda doğru', o.get('optik', {}).get(ono, {}).get('c') == ocv, o.get('optik'))
    k('taranan sayfaların resmi var', tel.evaluate("(async () => { const s = await Promise.all([...document.querySelectorAll('[data-test=tarama]')]); return s.length; })()") == 2); tel.click(T('kamera-kapat')); tel.click(T('pdf-kaydet')); k('PDF hazırlandı', tel.evaluate('(window.__kaydedilen || []).length') == 1); b.close()
    pb.close()
k('üç durumda da 12 kâğıt hatasız okundu', all(x[0] for x in sonuc.values()), sonuc); k('yardımla daha hızlı', sonuc['yardimli'][0] and sonuc['yardimli'][0] < (sonuc['yalniz'][0] or 99), sonuc); k('bilgisayar gerçekten kare okudu', sonuc['yardimli'][1]['uzak'] > sonuc['yardimli'][1]['yerel'], sonuc['yardimli'][1])
k('konsol hatası yok', not [x for x in konsol if 'WebSocket' not in x], konsol[:4]); k('dış ağ yok', not ag and not pen, ag); kopru.kapat(); sunucu.kapat(); print('Çıktılar:', C); sys.exit(0 if raporla({'t': S.liste}) else 1)
