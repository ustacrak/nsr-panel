#!/usr/bin/env python
"""Gerçek boyutta okul (20 salon, 600 öğrenci): yerleşim, sayfa sayıları, Excel çıktısı, ortak oturum, 600 kişilik Excel listesi.
Önce: node derle.mjs
Çalıştırma: python test/buyuk-okul.py [çıktı_klasörü] [senaryo ...]

İki senaryo ayrı süreçlerde paralel koşar: 'yerlesim' (yedekten yüklenen okulda sınavlar, PDF sayfa sayıları 17/20, Excel çıktısı)
ve 'excel600' (klasördeki ogrenci-listesi.xlsx'ten 600 öğrenci, güncelleme, klasöre kayıt).
"""
import base64, json, re, subprocess, sys, tempfile, time, zipfile
from collections import Counter
from datetime import date
from pathlib import Path
from playwright.sync_api import expect

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ortak import KOK, calistir_paralel, opfs_hazirla, opfs_oku, raporla, pdf_sayfa, xlsx_yaz
from duman import Ortam, dosya_kaydi, sec_klasor, sekme



def ornek_okul():  # 20 salon, 600 uydurma öğrenci
    kod = "const m = await import('./test/ornek.mjs'); process.stdout.write(JSON.stringify(m.ornekOkul()))"
    return subprocess.run(['node', '--input-type=module', '-e', kod], cwd=KOK, capture_output=True, text=True, check=True).stdout


T = lambda ad: f'[data-test={ad}]'


def senaryo_yerlesim(cikti):
    with Ortam('buyuk-yerlesim', cikti) as o:
        ctx = o.yeni_ctx()
        s0 = ctx.new_page(); s0.goto(f'http://127.0.0.1:{o.sunucu.port}/'); s0.evaluate("localStorage.setItem('t-api', 'yok')"); s0.close()  # yedekten yükleme akışı: klasörsüz
        g = o.sayfa(ctx)
        k = o.k
        yedek = o.cikti / 'ornek-okul.json'; yedek.write_text(ornek_okul(), encoding='utf8')
        g.click(T('sekme-ayarlar')); g.set_input_files(T('yedek-dosya'), str(yedek)); g.click(T('pencere-tamam'))

        g.click(T('sekme-sinavlar')); g.click(T('yeni-sinav')); g.locator(T('tur'), has_text='TYT').click()
        for i in range(4):
            g.locator(T('sinif-hepsi')).nth(i).click()
        k('TYT: yetecek kadar salon seçildi', g.inner_text(T('sayac')) == '600 öğrenci · 612 yer', g.inner_text(T('sayac')))
        g.click(T('yerlestir')); g.wait_for_selector(T('ayrim-ozet'))
        k('TYT: yan yana aynı şube yok', g.inner_text(T('ayrim-ozet')) == 'Yan yana aynı şubeden kimse yok', g.inner_text(T('ayrim-ozet')))
        g.screenshot(path=o.cikti / 'tyt.png')
        for tur, beklenen in (('kroki', 17), ('sube', 20)):
            g.click(T('yazdir')); g.click(T('yazdir-' + tur))
            if tur == 'kroki':  # köşedeki sayılar krokideki şubelerle aynı mı
                fark = g.evaluate("""() => [...document.querySelectorAll('#yazdir .sayfa')].filter((s) => {
                  const say = {}; let n = 0;
                  s.querySelectorAll('.p-koltuk.dolu .p-ust span').forEach((x) => { const d = x.textContent.split('/')[0] + '. sınıf'; say[d] = (say[d] || 0) + 1; n++; });
                  const kose = Object.fromEntries([...s.querySelectorAll('.b-sayilar tr')].map((r) => [r.cells[0].textContent, Number(r.cells[1].textContent)]));
                  const t = kose.Toplam; delete kose.Toplam;
                  return t !== n || Object.keys(say).length !== Object.keys(kose).length || Object.keys(say).some((d) => say[d] !== kose[d]); }).length""")
                k('kroki köşesi: sınıf sayıları krokiyle aynı', fark == 0, fark)
            g.pdf(path=o.cikti / f'{tur}.pdf', prefer_css_page_size=True)
            g.evaluate("window.dispatchEvent(new Event('afterprint'))")
            k(f'{tur} PDF sayfa sayısı', pdf_sayfa(o.cikti / f'{tur}.pdf') == beklenen, pdf_sayfa(o.cikti / f'{tur}.pdf'))
        with g.expect_download() as d:
            g.click(T('excel'))
        d.value.save_as(o.cikti / 'liste.xlsx')
        satir = zipfile.ZipFile(o.cikti / 'liste.xlsx').read('xl/worksheets/sheet1.xml').count(b'<row ') - 3  # ad + alt yazı + başlık
        k('Excel çıktısı: 600 öğrenci', satir == 600, satir)

        # sınıf düzeyine göre kurallar
        for kural, ozet in (('ayri', 'Yan yana aynı şubeden kimse yok'), ('duzey', 'Yan yana aynı şubeden kimse yok'),
                            ('capraz', 'Yan yana aynı şubeden kimse yok · Yan yanalar hep farklı sınıftan')):
            g.click('text=Düzenle'); g.click(T('kural-' + kural))
            if kural == 'ayri':
                k('ayri: kendiliğinden 12\'ler seçili', g.locator(T('ayri-duzey') + '.secili').all_inner_texts() == ["12'ler"])
                g.locator(T('kural-ayri')).scroll_into_view_if_needed(); g.screenshot(path=o.cikti / 'kurallar.png')
            g.click(T('yerlestir')); g.wait_for_selector(T('ayrim-ozet'))
            k(f'{kural}: özet', g.inner_text(T('ayrim-ozet')) == ozet, g.inner_text(T('ayrim-ozet')))
            k(f'{kural}: uyarı yok', g.locator(T('yerlesim-uyari')).count() == 0)
            g.screenshot(path=o.cikti / f'{kural}.png')

        # ikinci sınav: seçenek kendiliğinden açık, kimse önceki salonuna düşmez; yeniden dağıtınca "elle değişti" sorusu çıkmaz
        g.click(T('sekme-sinavlar')); g.click(T('yeni-sinav')); g.locator(T('tur'), has_text='AYT').click()
        for i in range(4):
            g.locator(T('sinif-hepsi')).nth(i).click()
        g.click(T('yerlestir')); g.wait_for_selector(T('tekrar-ozet'))
        k('ikinci sınav: kimse önceki salonuna düşmedi', g.inner_text(T('tekrar-ozet')) == 'Kimse daha önce oturduğu salona düşmedi', g.inner_text(T('tekrar-ozet')))
        k('ikinci sınav: yan yana aynı şube yok', g.inner_text(T('ayrim-ozet')) == 'Yan yana aynı şubeden kimse yok', g.inner_text(T('ayrim-ozet')))
        g.screenshot(path=o.cikti / 'tekrar.png')
        g.click(T('yeniden-dagit')); g.wait_for_timeout(1500)
        k('yeniden dağıtınca gereksiz soru yok', g.locator('dialog[open]').count() == 0)

        g.click(T('sekme-sinavlar')); g.click(T('yeni-sinav')); g.locator(T('tur'), has_text='Yazılı').click()
        g.fill(T('tarih'), date.today().isoformat()); g.press(T('tarih'), 'Tab')
        g.fill(T('sinav-ad'), '9. sınıf Matematik'); g.press(T('sinav-ad'), 'Tab')
        g.locator(T('sinif-hepsi'), has_text="9'").first.click()
        k('Yazılı: yalnız 5 salon', g.inner_text(T('salon-toplam')) == '5 salon · 180 yer', g.inner_text(T('salon-toplam')))
        g.click(T('baska-sinav'))
        k('İkinci sınav da yazılı geldi', g.locator(T('sinav-ad')).count() == 2)
        g.locator(T('sinav-ad')).nth(1).fill('10. sınıf Fizik'); g.locator(T('sinav-ad')).nth(1).press('Tab')
        g.locator(T('sinif-hepsi'), has_text="10'").last.click()
        g.screenshot(path=o.cikti / 'ortak-duzenle.png', full_page=True)
        k('Ortak oturum sayacı', g.inner_text(T('sayac')) == '300 öğrenci · 324 yer', g.inner_text(T('sayac')))
        g.click(T('yerlestir')); g.wait_for_selector(T('ayrim-ozet'))
        g.screenshot(path=o.cikti / 'ortak-sonuc.png', full_page=True)
        g.click(T('yazdir')); g.click(T('yazdir-kroki')); g.pdf(path=o.cikti / 'ortak-kroki.pdf', prefer_css_page_size=True)
        g.evaluate("window.dispatchEvent(new Event('afterprint'))")
        g.click(T('sekme-sinavlar')); g.reload(); g.wait_for_selector(T('oturum-listesi'))
        k('Bugünkü sınav saati geçse de listede', g.locator(T('oturum-listesi') + ' ' + T('oturum')).count() == 3, g.locator(T('oturum-listesi') + ' ' + T('oturum')).count())
        g.screenshot(path=o.cikti / 'sinavlar.png')
    return o.sonuc


def senaryo_excel600(cikti):
    """600 öğrencilik Excel: klasör seçilince kendiliğinden okunur; Excel'de değişiklik pencereye dönünce uygulanır; dosyaya kayıt."""
    ogr = json.loads(ornek_okul())['ogrenciler']
    satirlar = [['Okul No', 'Ad Soyad', 'Şube']] + [[x['no'], x['ad'], x['sube']] for x in ogr]
    with Ortam('buyuk-excel', cikti) as o:
        g = o.sayfa(); opfs_hazirla(g)
        xlsx_yaz(g, 'ogrenci-listesi.xlsx', [('Liste', satirlar)], klasor='')  # eski düzen: Excel kökte
        t0 = time.time()
        sec_klasor(g)
        expect(g.locator('#toast')).to_contain_text('Liste okundu: 600 öğrenci', timeout=30000)
        o.k('600 öğrenci Excel\'den okundu (süre makul)', time.time() - t0 < 20, round(time.time() - t0, 1))
        sekme(g, 'ogrenciler'); g.wait_for_selector(T('ogrenci-tablosu'))
        o.k('bilgi satırı: 600 öğrenci', 'ogrenci-listesi.xlsx · 600 öğrenci' in g.inner_text(T('liste-bilgi')), g.inner_text(T('liste-bilgi')))
        o.k('ilk 100 satır gösteriliyor, "Devamını göster" var', g.locator(T('ogrenci')).count() == 100 and 'Devamını göster' in g.inner_text('#ana'))
        sube_sayim = Counter(x['sube'] for x in ogr)
        ilk_sube = sorted(sube_sayim)[0]
        g.select_option(T('ogr-sube'), ilk_sube)
        o.k(f'şube süzgeci: {ilk_sube} → {sube_sayim[ilk_sube]} kişi', g.locator(T('ogrenci')).count() == sube_sayim[ilk_sube], g.locator(T('ogrenci')).count())
        o.ekran(g, '01-ogrenciler-600')
        # dosya kaydı: 600 öğrenci
        for _ in range(40):
            d = dosya_kaydi(g)
            if d and d['veri'] and len(d['veri']['ogrenciler']) == 600:
                break
            g.wait_for_timeout(250)
        o.k('klasördeki kayıt dosyasında 600 öğrenci', d and d['veri'] and len(d['veri']['ogrenciler']) == 600)
        # Excel'e 5 yeni öğrenci → pencereye dönünce eklenir
        yeni = satirlar + [[str(9000 + i), f'Yeni Öğrenci {i}', '12/Z'] for i in range(5)]
        xlsx_yaz(g, 'ogrenci-listesi.xlsx', [('Liste', yeni)], klasor='')
        g.evaluate("window.dispatchEvent(new Event('focus'))")
        expect(g.locator('#toast')).to_contain_text('Liste güncellendi: 5 yeni', timeout=15000)
        g.select_option(T('ogr-sube'), '')
        o.k('Excel güncellemesi: 605 öğrenci', '605 öğrenci' in g.inner_text(T('liste-bilgi')), g.inner_text(T('liste-bilgi')))
    return o.sonuc


SENARYOLAR = {'yerlesim': senaryo_yerlesim, 'excel600': senaryo_excel600}

if __name__ == '__main__':
    args = sys.argv[1:]
    hedef = Path(args.pop(0)) if args and args[0] not in SENARYOLAR else Path(tempfile.gettempdir()) / 'buyuk-okul'
    secili = {a: SENARYOLAR[a] for a in args} if args else SENARYOLAR
    hedef.mkdir(parents=True, exist_ok=True)
    tamam = raporla(calistir_paralel(secili, hedef, 'buyuk'))
    print('Çıktılar:', hedef)
    sys.exit(0 if tamam else 1)
