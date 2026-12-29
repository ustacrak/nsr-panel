#!/usr/bin/env python
"""Uçtan uca: krokiyi ve optiği basar, işaretler, görüntüsünü yükler → yoklama, Okulizyon dosyası, PDF, kamera, güncelleme.
  python test/tara.py [çıktı_klasörü]     (node, ffmpeg gerekir)
"""
import base64, hashlib, json, os, re, subprocess, sys, tempfile
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from ortak import KOK, BASLANGIC_JS, Sonuclar, Sunucu, giden_al, opfs_hazirla, opfs_oku, opfs_yaz, raporla, sayfa_izle, tarayici_baslat

CIKTI = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp(prefix='nsr-tara-')); CIKTI.mkdir(parents=True, exist_ok=True)
SURUM = json.loads((KOK / 'surum.json').read_text(encoding='utf8'))['surum']
T = lambda a: f'[data-test={a}]'
S = Sonuclar('tara'); k = S.kontrol
subprocess.run(['node', KOK / 'test' / 'kagit-uret.mjs', CIKTI / 'okul.json'], check=True, stdout=subprocess.DEVNULL)
sunucu = Sunucu(); dizin, url = sunucu.kopya('t'); konsol, ag, pen = [], [], []


def bas(pg, tur, salon=None):
    pg.evaluate('window.__yazdirildi = 0'); pg.click(T('yazdir')); pg.click(T('yazdir-' + tur))
    if tur == 'optik':
        pg.select_option(T('optik-salon'), index=1); pg.click(T('pencere-tamam'))
    pg.wait_for_function('window.__yazdirildi > 0')


def goruntu(pg, i, ad):  # basılan i. sayfanın A4 görüntüsü
    pg.emulate_media(media='print'); yol = CIKTI / (ad + '.png')
    pg.locator('#yazdir > .sayfa').nth(i).screenshot(path=yol); pg.emulate_media(media='screen'); return str(yol)


with sync_playwright() as p:
    b = tarayici_baslat(p); ctx = b.new_context(viewport={'width': 1366, 'height': 900}, device_scale_factor=2, locale='tr-TR', accept_downloads=True); ctx.add_init_script(BASLANGIC_JS)
    pg = ctx.new_page(); sayfa_izle(pg, konsol, ag, pen); pg.goto(url); pg.wait_for_selector('html[data-hazir]')
    opfs_hazirla(pg); pg.click(T('sekme-ayarlar')); pg.click(T('klasor-sec')); pg.wait_for_function("/klasöre de yazılıyor/.test(document.querySelector('[data-test=kayit-yeri]').textContent)")
    pg.click(T('sekme-ayarlar')); pg.set_input_files(T('yedek-dosya'), str(CIKTI / 'okul.json')); pg.click(T('pencere-tamam'))
    pg.evaluate("location.hash = '#/sonuc/tytoturum'"); pg.wait_for_selector(T('yazdir'))

    # beş tasarımın hepsi okunuyor: her birinde ilk salon, farklı yok'lar
    salonlar = {}
    for i, ts in enumerate(['sade', 'sinif', 'lacivert', 'defter', 'kontrast']):
        pg.click(T('yazdir')); pg.click(T('tasarim-' + ts)); pg.keyboard.press('Escape'); pg.evaluate("document.querySelector('[data-test=yazdir-menu]').open = false")
        bas(pg, 'kroki')
        yok = pg.evaluate("""([i, n]) => { const s = document.querySelectorAll('#yazdir > .sayfa')[i], d = [...s.querySelectorAll('.p-koltuk.dolu')], y = [];
          d.forEach((k, j) => { if (j % 7 === n) { k.querySelector('.p-yok').style.background = '#333'; y.push(k.querySelector('.p-alt span').textContent); } });
          if (n !== 3) [...s.querySelectorAll('.p-kroki > .p-yok')].pop().style.background = '#333'; return y; }""", [i, i])
        salonlar[ts] = (yok, goruntu(pg, i, 'kroki-' + ts)); pg.evaluate("window.dispatchEvent(new Event('afterprint'))")
    pg.click(T('sekme-tara')); pg.set_input_files(T('tarama-dosya'), [y for _, y in salonlar.values()])
    expect(pg.locator(T('tarama'))).to_have_count(5, timeout=30000); expect(pg.locator('#toast')).to_contain_text('5 sayfa okundu')
    k('bitti işareti olmayan salon uyarı aldı', pg.locator('.satir.tarama.uyari').count() == 1 and 'kutusu boş' in pg.locator('.satir.tarama.uyari').inner_text(), pg.inner_text(T('tara')))
    pg.screenshot(path=CIKTI / 'tara.png')
    pg.evaluate("location.hash = '#/katilim/tytoturum'"); pg.click(T('ozet-girmedi'))
    beklenen = sorted(n for y, _ in salonlar.values() for n in y)
    okunan = sorted(pg.locator(T('katilim-satir')).evaluate_all('l => l.map((x) => x.dataset.no)'))
    k('beş tasarımda da yoklama doğru', okunan == beklenen, (okunan, beklenen))
    k('girdi sayısı', pg.locator(T('ozet-girdi') + ' b').inner_text() == str(150 - len(beklenen)), pg.locator(T('ozet-girdi') + ' b').inner_text())
    pg.screenshot(path=CIKTI / 'yoklama.png')
    no0 = okunan[0]; pg.locator(f'{T("katilim-satir")}[data-no="{no0}"] {T("girdi-yap")}').click()
    k('elle düzeltme', pg.locator(T('katilim-satir')).count() == len(beklenen) - 1)
    pg.click(T('yoklama-excel')); k('yoklama Excel\'i Giden klasöründe', giden_al(pg, r'^yoklama-.*\.xlsx$')[1][:2] == b'PK')

    # optik: ilk salonun ilk iki formu + yedek form
    pg.evaluate("location.hash = '#/sonuc/tytoturum'"); pg.wait_for_selector(T('yazdir')); bas(pg, 'optik'); n = pg.locator('#yazdir > .sayfa').count()
    cevap = pg.evaluate("""([sira, yedekNo]) => { const d = Kagit.optik(Kagit.FORMLAR.TYT), c = [];
      sira.forEach((i, s) => { const sf = document.querySelectorAll('#yazdir > .sayfa')[i]; const b = ['', '', '', ''];
        const nokta = (x, y, r) => { const e = document.createElement('div'); Object.assign(e.style, { position: 'absolute', left: (x - r) + 'mm', top: (y - r) + 'mm', width: 2 * r + 'mm', height: 2 * r + 'mm', borderRadius: '50%', background: '#444' }); sf.append(e); };
        d.sorular.forEach((q, j) => { const v = (j * 7 + s * 3) % 7; if (v < 5) nokta(q.x + d.sikX(v), q.y, 1.7); if (v === 6) { nokta(q.x + d.sikX(0), q.y, 1.7); nokta(q.x + d.sikX(3), q.y, 1.7); } b[q.bolum] += v < 5 ? 'ABCDE'[v] : v === 5 ? ' ' : '*'; });
        nokta(Kagit.KITAPCIK.x + Kagit.KITAPCIK.ara * s, Kagit.KITAPCIK.y, 1.7);
        if (s === 2) [...yedekNo].forEach((x, h) => nokta(Kagit.NO_IZGARA.x + h * Kagit.NO_IZGARA.dx, Kagit.NO_IZGARA.y + x * Kagit.NO_IZGARA.dy, 1.3));
        c.push([s === 2 ? yedekNo : sf.querySelector('.o-bilgi b').textContent, 'ABCD'[s], b]); }); return c; }""", [[0, 1, n - 1], '101'])
    resim = [goruntu(pg, i, f'optik-{i}') for i in (0, 1, n - 1)]; pg.evaluate("window.dispatchEvent(new Event('afterprint'))")
    # panelin kendi PDF'i: üretilen PDF yeniden okunabiliyor mu
    pg.click(T('sekme-tara')); pg.set_input_files(T('tarama-dosya'), resim); expect(pg.locator(T('tarama'))).to_have_count(8, timeout=30000)
    pg.click(T('pdf-kaydet')); pdf = giden_al(pg, r'^tarama-.*\.pdf$')[1]; (CIKTI / 'tarama.pdf').write_bytes(pdf)
    bilgi = subprocess.run(['pdfinfo', CIKTI / 'tarama.pdf'], capture_output=True, text=True).stdout
    k('PDF 8 sayfa A4', re.search(r'Pages:\s+8', bilgi) and 'A4' in bilgi, bilgi)
    oku = lambda: json.loads(re.search(r'\{.*\}', opfs_oku(pg, 'Sistem/Kayit/sinav-kayit.txt'), re.S).group(0))['veri']['oturumlar'][0]
    pg.wait_for_timeout(900); op = oku()['optik']
    k('optik cevapları, kitapçık ve yedek formdaki numara doğru', all(op.get(no) and op[no]['c'] == c and op[no]['k'] == kt for no, kt, c in cevap), {no: (op.get(no), c) for no, kt, c in cevap if not op.get(no) or op[no]['c'] != c})

    # düzeltme: hoca bir cevabı değiştirir, kâğıttaki satırı görür; elle düzelen kayıt korunur
    ilk = cevap[0]; pg.locator(T('tarama')).filter(has=pg.locator(T('sayfa-duzelt'))).last.scroll_into_view_if_needed()
    sat = pg.locator(T('tarama')).filter(has_text=pg.evaluate("(no) => NSR.veri().ogrenciler.find((x) => x.no === no).ad", ilk[0])).filter(has=pg.locator(T('sayfa-duzelt'))).first
    sat.locator(T('sayfa-duzelt')).click(); pg.click(T('d-sekme-0')); r = pg.locator(T('d-0-0')); k('düzeltmede kâğıttaki satır görünüyor', r.locator('.kesit').count() == 1); pg.wait_for_timeout(300); pg.screenshot(path=CIKTI / 'duzelt.png')
    hedef = 'B' if ilk[2][0][0] != 'B' else 'C'; r.locator('button', has_text=re.compile('^' + hedef + '$')).click(); pg.click(T('pencere-tamam')); pg.wait_for_timeout(900)
    y = oku()['optik'][ilk[0]]; k('düzeltme kaydedildi', y['c'][0][0] == hedef and y.get('elle') and y['s'] == 0, y['c'][0][:5]); ilk[2][0] = hedef + ilk[2][0][1:]
    # aynı kâğıt yeniden yüklenince düzeltme kalır; açılamayan fotoğraf adıyla yazılır, ötekiler okunur
    (CIKTI / 'bozuk-foto.jpg').write_bytes(b'bu bir resim degil'); pg.set_input_files(T('foto-dosya'), [resim[0], str(CIKTI / 'bozuk-foto.jpg'), resim[1]]); expect(pg.locator(T('ozet-kayip'))).to_contain_text('bozuk-foto.jpg', timeout=30000); pg.wait_for_timeout(900)
    y2 = oku()['optik']; k('kendi formumuz yeniden yüklenince elle düzeltme kaldı', y2[ilk[0]]['c'] == ilk[2] and y2[ilk[0]].get('elle'), y2[ilk[0]]['c'][0][:5]); k('bozuk fotoğraf adıyla yazıldı, ötekiler okundu', '2 optik' in pg.inner_text(T('toplu-ozet')), pg.inner_text(T('toplu-ozet')))

    # Okulizyon dosyası
    pg.evaluate("location.hash = '#/katilim/tytoturum'"); pg.click(T('okulizyon')); pg.wait_for_selector(T('oz-onizleme')); pg.screenshot(path=CIKTI / 'okulizyon.png')
    pg.fill(T('uzun-ad'), '30'); pg.press(T('uzun-ad'), 'Tab'); k('binen sütunlar kendiliğinden kaydı, bölüm açık kaldı', pg.locator(T('oz-hata')).count() == 0 and pg.input_value(T('bas-sinif')) == '41' and pg.input_value(T('bas-cevap')) == '45' and 'Sınıf' in pg.inner_text(T('oz-kayan')) and pg.locator(T('uzun-ad')).is_visible()); pg.screenshot(path=CIKTI / 'sutun.png')
    pg.click(T('oz-geri')); k('kaydırma geri alınıyor', pg.input_value(T('bas-sinif')) == '36' and pg.input_value(T('uzun-ad')) == '25'); pg.fill(T('uzun-tc'), '11'); pg.press(T('uzun-tc'), 'Tab')
    k('ikinci değişiklikte de açık, çakışma yok', pg.locator(T('uzun-tc')).is_visible() and pg.locator(T('oz-hata')).count() == 0 and pg.input_value(T('bas-tc')) == '40', pg.input_value(T('bas-tc'))); pg.click(T('oz-geri'))
    expect(pg.locator(T('oz-hata'))).to_have_count(0); pg.click(T('pencere-tamam'))
    txt = giden_al(pg, r'^okulizyon-TYT-.*\.txt$')[1]; (CIKTI / 'okulizyon.txt').write_bytes(txt); satir = txt.decode('cp1254').split('\r\n')[:-1]
    bek = {no: (kt, ''.join(c)) for no, kt, c in cevap}
    k('Okulizyon TXT: satır sayısı, sabit genişlik', len(satir) == len(op) and {len(s) for s in satir} == {40 + 125}, [len(s) for s in satir])
    k('Okulizyon TXT: no, sınıf, şube, kitapçık, cevaplar yerinde', all((s[38], s[40:165]) == bek[s[:10].strip()] and s[35:37].strip().isdigit() and s[37].isalpha() for s in satir), satir[:2])
    k('Okulizyon TXT: varsayılan yazım her kodlamada okunur (yalnız ASCII)', max(txt) < 128, max(txt))
    # Aynı dosya geri yüklenince (okulun optik okuyucusu gibi) aynı sonuç
    pg.set_input_files(T('optik-txt'), str(CIKTI / 'okulizyon.txt')); pg.click(T('pencere-tamam')); expect(pg.locator('#toast')).to_contain_text(f'{len(satir)} öğrencinin optiği')

    # klasöre konan PDF kendiliğinden okunuyor
    pg.click(T('sekme-tara')); pg.click('text=Listeyi temizle'); opfs_yaz(pg, 'Dosyalar/Gelen/telefon.pdf', bayt_b64=base64.b64encode(pdf).decode())
    pg.evaluate("window.dispatchEvent(new Event('focus'))"); expect(pg.locator('#toast')).to_contain_text('Gelen klasöründen 8 sayfa', timeout=30000)
    k('Gelen klasöründeki PDF kendiliğinden okundu', pg.locator(T('tarama')).count() == 8)

    # güncelleme: yerel "GitHub"
    yeni = (dizin / 'NSR Panel.html').read_text(encoding='utf8').replace(f'content="{SURUM}"', 'content="9.0.0"', 1); g = sunucu.kok / 'yayin'; g.mkdir()
    (g / 'NSR Panel.html').write_text(yeni, encoding='utf8'); ozet = hashlib.sha256((g / 'NSR Panel.html').read_bytes()).hexdigest()
    def yayin(o): (g / 'surum.json').write_text(json.dumps({'surum': '9.0.0', 'not': 'Deneme', 'dosyalar': [{'yol': 'NSR Panel.html', 'sha256': o}]}))
    yayin('0' * 64); ctx.add_init_script(f"window.__guncelleKok = 'http://127.0.0.1:{sunucu.port}/yayin/'")
    pg.reload(); pg.wait_for_selector(T('guncelle')); k('yeni sürüm soruluyor', '9.0.0' in pg.inner_text(T('guncelle-serit')))
    pg.click(T('guncelle')); expect(pg.locator('#toast')).to_contain_text('bozuk'); k('özeti tutmayan dosya yazılmadı', not opfs_oku(pg, 'NSR Panel.html'), len(opfs_oku(pg, 'NSR Panel.html') or ''))
    yayin(ozet); pg.reload(); pg.wait_for_selector(T('guncelle')); pg.evaluate('window.__eski = 1'); pg.click(T('guncelle')); pg.wait_for_function('!window.__eski && document.documentElement.hasAttribute("data-hazir")')
    k('onaylayınca dosya değişti, sayfa yenilendi', opfs_oku(pg, 'NSR Panel.html') == yeni)
    ctx.close(); b.close()

    # kamera: sahte kameraya basılı kâğıdın videosu
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-i', salonlar['sinif'][1], '-vf', 'scale=-2:1500,pad=1920:1600:(ow-iw)/2:(oh-ih)/2:color=0x705040,format=yuvj420p', '-t', '2', '-r', '10', '-q:v', '3', CIKTI / 'k.mjpeg'], check=True)
    b = p.chromium.launch(headless=True, executable_path=os.environ.get('CHROME') or sorted(Path.home().glob('.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell'))[-1], args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', f'--use-file-for-fake-video-capture={CIKTI / "k.mjpeg"}'])
    ctx = b.new_context(viewport={'width': 412, 'height': 860}, device_scale_factor=2, is_mobile=True, has_touch=True, locale='tr-TR', permissions=['camera']); ctx.add_init_script(BASLANGIC_JS + "\ntry { localStorage.setItem('t-api', 'yok'); } catch (e) {}")
    pg = ctx.new_page(); sayfa_izle(pg, konsol, ag, pen); pg.goto(url); pg.reload(); pg.wait_for_selector('html[data-hazir]')
    pg.click(T('sekme-tara')); pg.click(T('kamera-ac')); expect(pg.locator(T('tarama'))).to_have_count(1, timeout=20000); pg.wait_for_timeout(2500); pg.screenshot(path=CIKTI / 'kamera.png')
    k('kamera kâğıdı kendiliğinden çekti, aynı kâğıdı ikinci kez almadı', pg.locator(T('tarama')).count() == 1)
    k('kaydedilen kâğıdın üstünde işaret duruyor', pg.evaluate("document.querySelector('.kamera-ustu').dataset.durum") in ('tamam', 'uyari'), pg.evaluate("document.querySelector('.kamera-ustu').dataset.durum"))
    k('sınav bu cihazda yoksa ne yapılacağını söylüyor', 'bu cihazda bu sınav yok' in pg.inner_text(T('tarama')).lower(), pg.inner_text(T('tarama')))
    k('telefonda yatay taşma yok', pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), pg.evaluate('document.documentElement.scrollWidth'))
    ctx.close(); b.close()
    # Android uygulaması: kayıt köprüden telefona yazılır, tarayıcı belleği silinse de geri gelir, klasör sorulmaz
with sync_playwright() as p:
    b = tarayici_baslat(p); depo = {'m': ''}
    def mobil():
        c = b.new_context(viewport={'width': 412, 'height': 860}, locale='tr-TR'); c.expose_function('__oku', lambda: depo['m']); c.expose_function('__yaz', lambda m: depo.update(m=m))
        c.add_init_script("(() => { let m = " + json.dumps(depo['m']) + "; window.NSRMobil = { surum: () => '1', kayitOku: () => m, kayitYaz: (x) => { m = x; window.__yaz(x); return true; }, kaydet: () => 'x', paylas() {}, yazdir() {} }; window.showDirectoryPicker = () => Promise.reject(new Error('uygulamada yok')); })()")
        g = c.new_page(); sayfa_izle(g, konsol, ag, pen); g.goto(url); g.wait_for_selector('html[data-hazir]'); return c, g
    c, g = mobil(); k('mobil: klasör sorulmuyor', g.locator('dialog').count() == 0); g.click(T('sekme-ayarlar')); g.fill(T('okul-ad'), 'Telefon Okulu'); expect(g.locator(T('durum'))).to_contain_text('Kaydedildi'); g.wait_for_timeout(500); c.close()
    c, g = mobil(); k('mobil: tarayıcı belleği silinince kayıt telefondan geldi', g.inner_text(T('okul')) == 'Telefon Okulu', depo['m'][:120]); c.close(); b.close()
konsol = [x for x in konsol if 'dosya bozuk' not in x]
k('konsol hatası yok', not konsol, konsol[:4]); k('alert yok, ağ yalnız yerel', not pen and not ag, (pen, ag))
sunucu.kapat(); print('Çıktılar:', CIKTI); sys.exit(0 if raporla({'tara': S.liste}) else 1)
