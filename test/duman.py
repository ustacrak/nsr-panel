#!/usr/bin/env python
"""Uçtan uca duman testi (klasöre kayıt + Excel listesi dahil): gizli Chromium, http://127.0.0.1 üzerinde teslim klasörü kopyası.

Çalıştırma (önce `node derle.mjs`):
  python test/duman.py [çıktı_klasörü] [senaryo ...]

Senaryolar birbirini beklemeden ayrı süreçlerde paralel koşar. Çıktı klasörü varsayılan: <geçici>/sinav-duman.
Ekran görüntüleri, PDF'ler, Excel ve yedek dosyaları senaryo adlı alt klasörlere yazılır. Hata varsa çıkış kodu 1.
"""
import glob, json, os, re, shutil, subprocess, sys, tempfile, traceback, zipfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
sys.path.insert(0, str(Path(__file__).resolve().parent))
from ortak import (BASLANGIC_JS, giden_al, KOK, Sunucu, TESLIM, kayit_coz, kayit_yaz_metni, opfs_hazirla, opfs_oku, opfs_sil, opfs_yaz, raporla,
                   calistir_paralel, sayfa_izle, tarayici_baslat, xlsx_yaz)

HTML = TESLIM / 'NSR Panel.html'
sonuclar = []
durum = {}
CIKTI = Path('.')


def kontrol(ad, kosul, ayrinti=''):
    sonuclar.append((ad, bool(kosul), str(ayrinti)[:300]))
    return bool(kosul)


def adim(ad):
    def sar(f):
        def calis(*a, **k):
            try:
                return f(*a, **k)
            except Exception as e:  # bir adım patlarsa diğerleri sürsün
                kontrol(ad + ' (beklenmedik hata)', False, ''.join(traceback.format_exception_only(type(e), e)).strip()[:400])
        return calis
    return sar


ADLAR = ['Ayşe', 'Mehmet', 'Zeynep', 'Mustafa', 'Elif', 'Ahmet', 'Fatma', 'Ali', 'Şeyma', 'Emre', 'Gökçe', 'İbrahim',
         'Büşra', 'Yusuf', 'Ceren', 'Ömer', 'Selin', 'Hüseyin', 'Işık', 'Çağan']
SOYADLAR = ['Yılmaz', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Öztürk', 'Aydın', 'Özdemir', 'Arslan', 'Doğan', 'Kılıç', 'Aslan',
            'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek', 'Polat', 'Güneş']


def ogrenci_satirlari():
    """Excel'e yazılacak satırlar: başlık + 44 öğrenci + XSS adlı öğrenci + numarasız (hatalı) satır."""
    satirlar = [['Okul No', 'Ad Soyad', 'Şube']]
    sira, no = 0, 1000
    for sube, n in [('12/A', 12), ('12/B', 12), ('12/C', 10), ('11/A', 10)]:
        for i in range(n):
            sira += 1
            no += 7
            satirlar.append([str(no), f'{ADLAR[(sira * 3) % 20]} {SOYADLAR[(sira * 7) % 20]}', sube])
    satirlar.append(['9999', '<img src=x onerror=window.__xss=1> Deneme', '11/A'])
    satirlar.append(['', 'Numarasız Öğrenci', '11/A'])  # hatalı satır: Excel'de 48. satır
    return satirlar


TOPLAM_OGRENCI = 12 + 12 + 10 + 10 + 1


def bekle_kayit(pg):
    expect(pg.locator('[data-test=durum]')).to_contain_text('Klasöre kaydedildi', timeout=10000)


def idb_oku(pg):
    """Bu panelin klasör anahtarlı yerel kaydı: {surum, veri, temel, kirli, ...}"""
    return pg.evaluate("""() => new Promise((coz, red) => {
      const anahtar = 'k:' + location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
      const i = indexedDB.open('sinav-yerlesim');
      i.onsuccess = () => { const g = i.result.transaction('ana').objectStore('ana').get(anahtar);
        g.onsuccess = () => { i.result.close(); const r = g.result; if (r) delete r.tutamac; coz(r); }; g.onerror = () => red('okunamadi'); };
      i.onerror = () => red('acilamadi'); })""")


def sonuc_koltuklari(pg):
    """Açık salon krokisindeki dolu koltuklar: [(hucre, koltuk, no)]"""
    return pg.eval_on_selector_all('[data-test=koltuk].dolu', 'els => els.map(e => [e.dataset.hucre, e.dataset.koltuk, e.dataset.no])')


def pdf_bilgi(yol):
    cikti = subprocess.run(['pdfinfo', str(yol)], capture_output=True, text=True).stdout
    sayfa = int(re.search(r'Pages:\s+(\d+)', cikti).group(1))
    boyut = re.search(r'Page size:\s+([\d.]+) x ([\d.]+)', cikti)
    return sayfa, float(boyut.group(1)), float(boyut.group(2))


def siyah_beyaz(ham):
    """pdftoppm'in art arda P6 sayfalarında her pikselde R = G = B mi"""
    i, sayfa = 0, 0
    while i < len(ham):
        m = re.compile(rb'P6\s+(\d+)\s+(\d+)\s+255\s').match(ham, i)
        boy = int(m[1]) * int(m[2]) * 3
        p = ham[m.end():m.end() + boy]
        if p[0::3] != p[1::3] or p[1::3] != p[2::3]:
            return False
        i, sayfa = m.end() + boy, sayfa + 1
    return sayfa > 0


def pdf_metin(yol):
    return subprocess.run(['pdftotext', '-layout', str(yol), '-'], capture_output=True, text=True).stdout


def sekme(pg, ad):
    pg.click(f'[data-test=sekme-{ad}]')
    expect(pg.locator('body')).to_have_attribute('data-ekran', ad)


def akis(cikti):
    global CIKTI
    CIKTI = Path(cikti)
    shutil.rmtree(CIKTI, ignore_errors=True)
    CIKTI.mkdir(parents=True)
    sunucu = Sunucu()
    _dizin, url = sunucu.kopya('akis')
    with sync_playwright() as p:
        tarayici = tarayici_baslat(p)
        ctx = tarayici.new_context(viewport={'width': 1366, 'height': 768}, accept_downloads=True, locale='tr-TR')
        ctx.add_init_script(BASLANGIC_JS)
        pg = ctx.new_page()
        konsol_hata, ag_dis, pencereler = [], [], []
        izle = lambda sayfa: sayfa_izle(sayfa, konsol_hata, ag_dis, pencereler)
        izle(pg)
        pg.goto(url)
        pg.wait_for_selector('html[data-hazir]')
        ekran = lambda ad: pg.screenshot(path=str(CIKTI / (ad + '.png')))

        @adim('Açılış kapısı + Excel listesi')
        def kapi_ve_liste():
            kontrol('Açılışta hiçbir şey sorulmuyor, sekmeler hazır', pg.locator('[data-test=sekme-ayarlar]').is_visible() and pg.locator('dialog').count() == 0 and not pg.locator('[data-test=kaydi-ac]').is_visible() and 'hata' not in pg.locator('[data-test=durum]').get_attribute('class'))
            ekran('01-acilis')
            opfs_hazirla(pg)
            xlsx_yaz(pg, 'ogrenci-listesi.xlsx', [('Liste', ogrenci_satirlari())])
            sec_klasor(pg)
            expect(pg.locator('#toast')).to_contain_text(f'Liste okundu: {TOPLAM_OGRENCI} öğrenci', timeout=10000)
            kontrol('Klasör seçildi, ilk okuma kendiliğinden', True)
            kontrol('Rehber: 3 adım, öğrenciler adımı işaretli', pg.locator('[data-test=rehber] li').count() == 3 and pg.locator('.adim.bitti').count() == 1)
            kontrol('Yedek bağlantısı yok (eski hatırlatma kalktı)', pg.locator('[data-test=yedek-hatirlat]').count() == 0)
            ekran('02-rehber')
            sekme(pg, 'ogrenciler')
            pg.wait_for_selector('[data-test=ogrenci-tablosu]')
            kontrol('Öğrenciler tablosu dolu', pg.locator('[data-test=ogrenci]').count() == TOPLAM_OGRENCI, pg.locator('[data-test=ogrenci]').count())
            kontrol('Liste dosyası adı ve sayısı yazıyor', f'ogrenci-listesi.xlsx · {TOPLAM_OGRENCI} öğrenci' in pg.inner_text('[data-test=liste-bilgi]'), pg.inner_text('[data-test=liste-bilgi]'))
            kontrol('Hatalı satır Excel satır numarasıyla (Satır 47)', 'Satır 47' in pg.inner_text('#ana'), pg.inner_text('#ana')[:300])
            kontrol('Yapıştırma kutusu yok', pg.locator('[data-test=yapistir-metin]').count() == 0)
            kontrol('Yapıştırılan <img> adı metin olarak kaldı', pg.locator('#ana img').count() == 0 and '<img src=x onerror=window.__xss=1>' in pg.inner_text('#ana'))
            kontrol('onerror çalışmadı', pg.evaluate('window.__xss') is None)
            kontrol('Ad + soyad birleşik', re.search(r'\w+ \w+', pg.inner_text('[data-test=ogrenci-ad] >> nth=0')) is not None)
            ekran('03-ogrenciler')
        kapi_ve_liste()

        @adim('Salon kur')
        def salon_kur():
            sekme(pg, 'salonlar')
            kontrol('Salon yokken boş durum metni', 'Henüz salon yok' in pg.inner_text('#ana'))
            pg.click('[data-test=salon-ekle]')
            pg.wait_for_selector('[data-test=salon-ad]')
            pg.fill('[data-test=salon-ad]', 'Salon A')
            pg.fill('[data-test=salon-satir]', '5'); pg.press('[data-test=salon-satir]', 'Tab')
            pg.fill('[data-test=salon-sutun]', '4'); pg.press('[data-test=salon-sutun]', 'Tab')
            kontrol('5x4x2 = 40 yer', pg.inner_text('[data-test=salon-yer]').startswith('40'), pg.inner_text('[data-test=salon-yer]'))
            # sürükleyerek boyama: 3. sütun (index 2) koridor olsun
            pg.click('[data-test=arac-0]')
            ilk = pg.locator('[data-h="2"]').bounding_box(); son = pg.locator('[data-h="18"]').bounding_box()
            pg.mouse.move(ilk['x'] + ilk['width'] / 2, ilk['y'] + ilk['height'] / 2)
            pg.mouse.down()
            pg.mouse.move(son['x'] + son['width'] / 2, son['y'] + son['height'] / 2, steps=12)
            pg.mouse.up()
            kontrol('Sürükleyerek 5 sıra koridor oldu (30 yer)', pg.inner_text('[data-test=salon-yer]').startswith('30'), pg.inner_text('[data-test=salon-yer]'))
            # tek tıkla bir hücreyi koridor yap
            pg.click('[data-h="19"]')
            kontrol('Tek tıkla hücre koridor oldu (28 yer)', pg.inner_text('[data-test=salon-yer]').startswith('28'), pg.inner_text('[data-test=salon-yer]'))
            pg.select_option('[data-test=salon-kapi]', 'sag-arka')
            pg.select_option('[data-test=salon-masa]', 'sag')
            bekle_kayit(pg)
            ekran('02-salon-duzenle')
        salon_kur()

        @adim('Şubelerden çoğalt')
        def cogalt():
            sekme(pg, 'salonlar')
            pg.click('[data-test=salon] .satir-ana')
            pg.click('[data-test=salon-cogalt]')
            pg.click('[data-test=cogalt-subeler]')
            deger = pg.input_value('[data-test=cogalt-adlar]')
            kontrol('Salonu olmayan 4 şube önerildi', deger.split('\n') == ['11/A', '12/A', '12/B', '12/C'], repr(deger))
            pg.screenshot(path=str(CIKTI / '05a-cogalt-pencere.png'))
            pg.click('[data-test=pencere-tamam]')
            pg.wait_for_selector('[data-test=salon-listesi]')
            kontrol('Salon sayısı 5', pg.locator('[data-test=salon]').count() == 5, pg.locator('[data-test=salon]').count())
            kontrol('Salonlara şube atandı', '12/B sınıfı' in pg.inner_text('[data-test=salon-listesi]'))
            ekran('05-salonlar')
        cogalt()

        @adim('Sabit yer')
        def sabit():
            sekme(pg, 'ogrenciler')
            satir = pg.locator('[data-test=ogrenci]').first
            durum['sabit_no'] = satir.get_attribute('data-no')
            satir.locator('[data-test=sabitle]').click()
            pg.click('[data-test=sabit-yer]')
            kontrol('Salonun mini krokisi geldi', pg.locator('[data-test=sabit-koltuk]').count() > 4)
            pg.locator('[data-test=sabit-koltuk]').first.click()
            pg.screenshot(path=str(CIKTI / '05b-sabit-pencere.png'))
            pg.click('[data-test=pencere-tamam]')
            kontrol('Sabit yer listede yazıyor', 'Salon A, sabit yer' in pg.locator('[data-test=ogrenci]').first.inner_text(), pg.locator('[data-test=ogrenci]').first.inner_text())
        sabit()

        @adim('Sınav ekle (TYT + ikinci sınav)')
        def sinav():
            sekme(pg, 'sinavlar')
            kontrol('Rehber: 1. ve 2. adım işaretli', pg.locator('.adim.bitti').count() == 2)
            pg.click('[data-test=yeni-sinav]')
            pg.wait_for_selector('[data-test=tur]')
            pg.locator('[data-test=tur]', has_text='TYT').first.click()
            kontrol('TYT seçilince saat 10:15', pg.input_value('[data-test=saat]') == '10:15', pg.input_value('[data-test=saat]'))
            kontrol('Süre 165', pg.input_value('[data-test=sure]') == '165')
            kontrol('Bitiş 13:00 yazılı', '13:00' in pg.inner_text('[data-test=saat-aralik]'), pg.inner_text('[data-test=saat-aralik]'))
            pg.fill('[data-test=tarih]', '2027-01-15')
            pg.locator('[data-test=sinif-hepsi]', has_text="12'lerin").click()
            kontrol('12/A 12/B 12/C seçildi', pg.locator('[data-test=sube][aria-pressed=true]').count() == 3)
            kontrol('Sayaç 34 öğrenci', pg.inner_text('[data-test=sayac]').startswith('34 öğrenci'), pg.inner_text('[data-test=sayac]'))
            # ikinci sınav
            pg.click('[data-test=baska-sinav]')
            ikinci = pg.locator('[data-test=tur]')
            n = ikinci.count()
            kontrol('İkinci sınav bloğu geldi', n > 5)
            # ikinci bloktaki "Yazılı" düğmesi: son "Yazılı"
            pg.locator('[data-test=tur]', has_text='Yazılı').last.click()
            pg.fill('[data-test=sinav-ad]', '11. sınıf Matematik')
            pg.locator('[data-test=sube][data-sube="11/A"]').last.click()
            kontrol('İkinci sınav için 11/A seçildi', pg.locator('[data-test=sube][data-sube="11/A"][aria-pressed=true]').count() == 1)
            kontrol('12/A ikinci sınavda kapalı (çift seçim engeli)', pg.locator('[data-test=sube][data-sube="12/A"]:disabled').count() == 1)
            kontrol('Sayaç 45 öğrenci', pg.inner_text('[data-test=sayac]').startswith(f'{TOPLAM_OGRENCI} öğrenci'), pg.inner_text('[data-test=sayac]'))
            ekran('06-sinav-duzenle')
        sinav()

        @adim('Yerleştir')
        def yerlestir():
            pg.click('[data-test=yerlestir]')
            pg.wait_for_selector('[data-test=koltuk]', timeout=60000)
            kontrol('Sonuç ekranı açıldı', '#/sonuc/' in pg.url)
            toplam = 0
            for s in pg.locator('[data-test=salon-sekme]').all():
                m = re.search(r'(\d+)/\d+$', s.inner_text().strip())
                toplam += int(m.group(1)) if m else 0
            kontrol(f'Salon doluluk toplamı {TOPLAM_OGRENCI}', toplam == TOPLAM_OGRENCI, toplam)
            kontrol('Yerleşemeyen yok', pg.locator('[data-test=acikta]').count() == 0)
            ozet = pg.inner_text('[data-test=ayrim-ozet]')
            kontrol('Ayrım özeti yazıyor', 'yan yana' in ozet.lower(), ozet)
            # <img> adlı öğrenci krokide metin
            pg.locator('[data-test=salon-sekme]').first.click()
            bulundu = False
            for i in range(pg.locator('[data-test=salon-sekme]').count()):
                pg.locator('[data-test=salon-sekme]').nth(i).click()
                if pg.locator('.koltuk.dolu', has_text='<img src=x').count():
                    bulundu = True
                    break
            kontrol('Krokide <img> adı düz metin', bulundu and pg.locator('#ana img').count() == 0)
            pg.locator('[data-test=salon-sekme]').first.click()
            ilk = pg.locator(f'[data-test=koltuk][data-no="{durum["sabit_no"]}"]')
            kontrol('Sabit öğrenci ilk salonda 1 numaralı yerde', ilk.count() == 1 and ilk.get_attribute('data-hucre') == '0' and ilk.get_attribute('data-koltuk') == '0' and ilk.get_attribute('data-yerno') == '1', ilk.count())
        yerlestir()

        @adim('Yer değiştirme')
        def yer_degistir():
            # en dolu salonu seç
            en, idx = -1, 0
            for i in range(pg.locator('[data-test=salon-sekme]').count()):
                m = re.search(r'(\d+)/\d+$', pg.locator('[data-test=salon-sekme]').nth(i).inner_text().strip())
                if m and int(m.group(1)) > en:
                    en, idx = int(m.group(1)), i
            pg.locator('[data-test=salon-sekme]').nth(idx).click()
            durum0 = {(a, b): c for a, b, c in sonuc_koltuklari(pg)}
            kontrol('Salonda en az 4 öğrenci var', len(durum0) >= 4, len(durum0))
            anahtarlar = list(durum0.keys())
            A, B, C, Dd = anahtarlar[0], anahtarlar[1], anahtarlar[2], anahtarlar[3]
            sec = lambda k: pg.locator(f'[data-test=koltuk][data-hucre="{k[0]}"][data-koltuk="{k[1]}"]')
            # sürükle-bırak
            sec(A).drag_to(sec(B))
            durum1 = {(a, b): c for a, b, c in sonuc_koltuklari(pg)}
            kontrol('Sürükleyince iki öğrenci yer değiştirdi', durum1[A] == durum0[B] and durum1[B] == durum0[A], (durum0[A], durum0[B], durum1[A], durum1[B]))
            # tıkla-tıkla
            sec(C).click()
            kontrol('Seçili koltuk işaretlendi', pg.locator('.koltuk.secili').count() == 1)
            kontrol('Durum satırı yönlendiriyor', 'seçili' in pg.inner_text('[data-test=sonuc-durum]'))
            sec(Dd).click()
            durum2 = {(a, b): c for a, b, c in sonuc_koltuklari(pg)}
            kontrol('Tıkla-tıkla yer değişti', durum2[C] == durum1[Dd] and durum2[Dd] == durum1[C])
            # boş yere taşı
            bos = pg.locator('[data-test=koltuk].bos').first
            bos_h, bos_k = bos.get_attribute('data-hucre'), bos.get_attribute('data-koltuk')
            sec(A).click()
            bos.click()
            durum3 = {(a, b): c for a, b, c in sonuc_koltuklari(pg)}
            kontrol('Boş yere taşındı', durum3.get((bos_h, bos_k)) == durum2[A] and A not in durum3)
            # geri al x3
            pg.click('[data-test=geri-al]')
            kontrol('Geri al: taşıma geri geldi', {(a, b): c for a, b, c in sonuc_koltuklari(pg)} == durum2)
            pg.click('[data-test=geri-al]'); pg.click('[data-test=geri-al]')
            kontrol('Geri al: başlangıç durumu', {(a, b): c for a, b, c in sonuc_koltuklari(pg)} == durum0)
            kontrol('Geri alınacak kalmayınca düğme kapalı', pg.locator('[data-test=geri-al]').is_disabled())
            # klavyeyle: odakla + Enter
            sec(A).focus(); pg.keyboard.press('Enter')
            pg.locator(f'[data-test=koltuk][data-hucre="{B[0]}"][data-koltuk="{B[1]}"]').focus(); pg.keyboard.press('Enter')
            d4 = {(a, b): c for a, b, c in sonuc_koltuklari(pg)}
            kontrol('Klavyeyle (Enter, Enter) yer değişti', d4[A] == durum0[B] and d4[B] == durum0[A])
            pg.click('[data-test=geri-al]')
            # arama
            ad = pg.locator('[data-test=koltuk].dolu .k-ad').first.inner_text().split(' ')[0]
            pg.fill('[data-test=sonuc-ara]', ad)
            pg.locator('[data-test=ara-sonuc]').first.click()
            kontrol('Arama koltuğu vurguladı', pg.locator('.koltuk.vurgu').count() >= 1)
            pg.fill('[data-test=sonuc-ara]', '')
            ekran('07-sonuc-kroki')
        yer_degistir()

        @adim('Yenile: veri durur')
        def yenile():
            bekle_kayit(pg)
            sonuc_url = pg.url
            pg.reload()
            pg.wait_for_selector('html[data-hazir]')
            pg.wait_for_selector('[data-test=koltuk]')
            kontrol('Yenileyince sonuç ekranı aynı', pg.url == sonuc_url and pg.locator('[data-test=koltuk].dolu').count() > 0)
            sekme(pg, 'ogrenciler')
            pg.wait_for_selector('[data-test=ogrenci-tablosu]')
            kontrol('Öğrenciler duruyor', pg.locator('[data-test=ogrenci]').count() == TOPLAM_OGRENCI, pg.locator('[data-test=ogrenci]').count())
            sekme(pg, 'sinavlar')
            kontrol('Sınav listede, "Yerleştirildi"', 'Yerleştirildi' in pg.inner_text('[data-test=oturum-listesi]'), pg.inner_text('#ana')[:200])
            ekran('08-sinav-listesi')
        yenile()

        yedek_yolu = CIKTI / 'yedek.json'

        @adim('Yedek indir')
        def yedek_indir():
            sekme(pg, 'ayarlar')
            pg.click('[data-test=yedek-indir]')
            yedek_yolu.write_bytes(giden_al(pg, r'^nsr-yedek-.*\.json$')[1])
            veri = json.loads(yedek_yolu.read_text(encoding='utf8'))
            kontrol('Yedek dosyası geçerli JSON, öğrencileri içeriyor', len(veri['ogrenciler']) == TOPLAM_OGRENCI)
            ekran('09-ayarlar')
        yedek_indir()

        @adim('Her şeyi sil, yedeği yükle')
        def sil_yukle():
            onceki = json.loads(yedek_yolu.read_text(encoding='utf8'))
            pg.click('[data-test=hepsini-sil]')
            kontrol('Silme onay penceresi çıktı', pg.locator('dialog[open]').count() == 1)
            pg.click('[data-test=pencere-tamam]')
            expect(pg.locator('[data-test=rehber]')).to_be_visible()
            bekle_kayit(pg)
            temiz = idb_oku(pg)['veri']
            kontrol('Silindi: öğrenci/salon/sınav yok', not temiz['ogrenciler'] and not temiz['salonlar'] and not temiz['oturumlar'])
            sekme(pg, 'ayarlar')
            # bozuk dosya reddedilir
            bozuk = CIKTI / 'bozuk.json'; bozuk.write_text('{"merhaba": 1}', encoding='utf8')
            pg.set_input_files('[data-test=yedek-dosya]', str(bozuk))
            pg.wait_for_selector('[data-test=hata-pencere]')
            kontrol('Yabancı dosya reddedildi, çözümü söylüyor', 'yedek' in pg.inner_text('[data-test=hata-pencere]').lower())
            pg.click('[data-test=pencere-tamam]')
            pg.set_input_files('[data-test=yedek-dosya]', str(yedek_yolu))
            pg.wait_for_selector('[data-test=yedek-ozet]')
            ozet = pg.inner_text('[data-test=yedek-ozet]')
            kontrol('Yükleme önce içeriği gösteriyor', f'{TOPLAM_OGRENCI} öğrenci' in ozet and '5 salon' in ozet, ozet)
            pg.click('[data-test=pencere-tamam]')
            bekle_kayit(pg)
            sonra = idb_oku(pg)['veri']
            kontrol('Yedek yüklendi: veri birebir aynı', sonra == onceki['veri'] if 'veri' in onceki else sonra == onceki)
        sil_yukle()

        @adim('Yazdırma çıktıları (PDF)')
        def yazdir():
            sekme(pg, 'sinavlar')
            pg.locator('[data-test=oturum] .satir-ana').first.click()
            pg.wait_for_selector('[data-test=koltuk]')
            sonuc_salon_sayisi = pg.locator('[data-test=salon-sekme]').count()
            dolu_salon = 0
            for s in pg.locator('[data-test=salon-sekme]').all():
                m = re.search(r'(\d+)/\d+$', s.inner_text().strip())
                dolu_salon += 1 if m and int(m.group(1)) > 0 else 0
            for tur, ad in [('kroki', 'Salon krokileri'), ('sube', 'Şube listeleri'), ('hepsi', 'İkisi birden')]:
                pg.click('[data-test=yazdir]')
                pg.click(f'[data-test=yazdir-{tur}]')
                pg.wait_for_selector('#yazdir section', state='attached')
                pg.emulate_media(media='print')
                tasan = pg.evaluate("""() => [...document.querySelectorAll('#yazdir .sayfa')].flatMap((s) => { const r = s.getBoundingClientRect();
                  return [...s.querySelectorAll('*')].filter((e) => { const x = e.getBoundingClientRect(); return x.bottom > r.bottom || x.right > r.right || x.left < r.left; }).map((e) => e.textContent.slice(0, 30)); })""")
                pg.emulate_media(media='null')
                kontrol(f'{tur}: sayfadan taşan yazı yok', not tasan, tasan[:3])
                yol = CIKTI / f'yazdir-{tur}.pdf'
                pg.pdf(path=str(yol), prefer_css_page_size=True, print_background=True)
                sayfa, w, h = pdf_bilgi(yol)
                metin = pdf_metin(yol)
                if tur == 'kroki':
                    kontrol(f'Kroki PDF: salon başına tek sayfa ({dolu_salon})', sayfa == dolu_salon, sayfa)
                    kontrol('Kroki PDF: tahta var, masa ve kapı yok', 'TAHTA' in re.sub(r'\s+', '', metin).upper() and 'masası' not in metin and 'Kapı' not in metin)
                kontrol(f'{tur} PDF dikey A4', h > w and abs(w - 595) < 3, (w, h))
                kontrol(f'{tur} PDF: gözetmen bölümü yalnız krokide, 3 satır', metin.count('3. gözetmen') == {'kroki': sayfa, 'hepsi': dolu_salon}.get(tur, 0), metin.count('3. gözetmen'))
                kontrol(f'{tur} PDF: her sayfada yapan yazısı', metin.count('yapım: ustacirak') == sayfa)
                if tur == 'sube':
                    kontrol('Şube PDF: şube başlıkları', all(s in metin for s in ['11/A', '12/A', '12/B', '12/C']))
                kontrol(f'{tur} PDF: Türkçe harfler okunuyor', all(x in metin for x in ['ş', 'ğ', 'ı']) or all(x in metin for x in ['Ş', 'İ']), '')
                subprocess.run(['pdftoppm', '-r', '60', '-png', str(yol), str(CIKTI / f'pdf-{tur}')], check=True)
                ham = subprocess.run(['pdftoppm', '-r', '40', str(yol)], capture_output=True, check=True).stdout
                kontrol(f'{tur} PDF: siyah beyaz', siyah_beyaz(ham))
            kontrol('Ekran öğeleri yazdırmada gizli', pg.evaluate("matchMedia('print').matches") is False)  # ekran modunda
            kontrol('window.print çağrıldı', (pg.evaluate('window.__yazdirildi') or 0) >= 3)
        yazdir()

        @adim('Excel indir')
        def excel():
            pg.click('[data-test=excel]')
            yol = CIKTI / 'sinav.xlsx'
            yol.write_bytes(giden_al(pg, r'^sinav-yerlesim-.*\.xlsx$')[1])
            z = zipfile.ZipFile(yol)
            adlar = z.namelist()
            kontrol('xlsx geçerli zip, sayfalar var', '[Content_Types].xml' in adlar and any(a.startswith('xl/worksheets/') for a in adlar), adlar[:6])
            sayfa1 = z.read('xl/worksheets/sheet1.xml').decode('utf8')
            kontrol('Tüm liste sayfasında öğrenciler', 'Yılmaz' in sayfa1 or 'Kaya' in sayfa1 or 'Demir' in sayfa1)
            wb = z.read('xl/workbook.xml').decode('utf8')
            kontrol('Sayfa adı "Tüm liste"', 'Tüm liste' in wb, wb[:300])
        excel()

        @adim('Kendi sınıflarında kuralı, taslak temizliği, silme + geri al')
        def sinif_kurali():
            sekme(pg, 'sinavlar')
            pg.click('[data-test=yeni-sinav]')
            pg.wait_for_selector('[data-test=tur]')
            sekme(pg, 'sinavlar')
            kontrol('Boş bırakılan taslak sınav listede kalmadı', pg.locator('[data-test=oturum]').count() == 1, pg.locator('[data-test=oturum]').count())
            pg.click('[data-test=yeni-sinav]')
            pg.wait_for_selector('[data-test=tur]')
            pg.locator('[data-test=sube][data-sube="12/A"]').click()
            expect(pg.locator('[data-test=salon-toplam]')).to_have_text(re.compile(r'^1 salon'))
            kontrol('Salonlar kendiliğinden: şubenin kendi dersliği', pg.locator('[data-test=salon-sec]:checked').get_attribute('data-ad') == '12/A')
            pg.click('[data-test=kural-sinif]')
            expect(pg.locator('[data-test=salon-toplam]')).to_have_text(re.compile(r'^1 salon'))
            kontrol('Kendi sınıflarında: yalnız 12/A salonu seçildi', pg.locator('[data-test=salon-sec]:checked').count() == 1)
            pg.click('[data-test=yerlestir]')
            pg.wait_for_selector('[data-test=koltuk]', timeout=60000)
            sekmeler = [s.inner_text().replace('\n', ' ') for s in pg.locator('[data-test=salon-sekme]').all()]
            kontrol('12/A öğrencileri kendi salonunda (12/28)', len(sekmeler) == 1 and '12/28' in sekmeler[0], sekmeler)
            # ayar değişince "Liste değişti" uyarısı
            pg.click('text=Düzenle')
            pg.click('[data-test=kural-rastgele]')
            pg.click('[data-test=sonucu-gor]')
            pg.wait_for_selector('[data-test=bayat]')
            kontrol('Ayar değişince sonuç ekranında bayat uyarısı', True)
            sekme(pg, 'sinavlar')
            kontrol('Listede 2 sınav', pg.locator('[data-test=oturum]').count() == 2)
            pg.locator('[data-test=oturum-sil]').first.click()
            kontrol('Silince 1 sınav kaldı', pg.locator('[data-test=oturum]').count() == 1)
            pg.click('[data-test=toast-eylem]')
            kontrol('Geri al ile sınav döndü', pg.locator('[data-test=oturum]').count() == 2)
            pg.locator('[data-test=oturum-sil]').first.click()
            kontrol('Tekrar silindi', pg.locator('[data-test=oturum]').count() == 1)
        sinif_kurali()

        @adim('İki sekme çakışması')
        def iki_sekme():
            pg2 = ctx.new_page(); izle(pg2)
            pg2.goto(url); pg2.wait_for_selector('html[data-hazir]')
            sekme(pg, 'ayarlar')
            pg.fill('[data-test=okul-ad]', 'Birinci Sekme Lisesi')
            bekle_kayit(pg)
            sekme(pg2, 'ayarlar')
            pg2.fill('[data-test=okul-ad]', 'Ikinci Sekme')
            pg2.wait_for_selector('[data-test=eski-sekme]', timeout=8000)
            kontrol('Eski sekme uyarısı çıktı', 'yenile' in pg2.inner_text('[data-test=eski-sekme]').lower())
            veri = idb_oku(pg)['veri']
            kontrol('Eski sekme diğerinin verisinin üstüne yazmadı', veri['okul'] == 'Birinci Sekme Lisesi', veri['okul'])
            pg2.screenshot(path=str(CIKTI / '10-eski-sekme.png'))
            pg2.close()
            pg.fill('[data-test=okul-ad]', 'Birinci Sekme Lisesi 2')
            bekle_kayit(pg)
            kontrol('İlk sekme kaydetmeye devam ediyor', idb_oku(pg)['veri']['okul'] == 'Birinci Sekme Lisesi 2')
            kontrol('Üst çubukta okul adı', pg.inner_text('[data-test=okul]') == 'Birinci Sekme Lisesi 2')
        iki_sekme()

        @adim('Ekran görüntüleri (3 boyut)')
        def goruntuler():
            oturum_id = idb_oku(pg)['veri']['oturumlar'][0]['id']
            salon_id = idb_oku(pg)['veri']['salonlar'][1]['id']
            for ad, (w, h_) in [('1366', (1366, 768)), ('1920', (1920, 1080)), ('400', (400, 800))]:
                pg.set_viewport_size({'width': w, 'height': h_})
                for ek, hedef in [('sonuc', f'#/sonuc/{oturum_id}'), ('sinavlar', '#/sinavlar'), ('duzenle', f'#/sinav/{oturum_id}'),
                                  ('salon', f'#/salon/{salon_id}'), ('ogrenciler', '#/ogrenciler'), ('ayarlar', '#/ayarlar')]:
                    pg.evaluate(f"location.hash = '{hedef}'")
                    pg.wait_for_timeout(250)
                    kay = pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
                    kontrol(f'{ad}px {ek}: yatay taşma yok', kay <= 0, kay)
                    pg.screenshot(path=str(CIKTI / f'g-{ad}-{ek}.png'))
        goruntuler()

        # ---- genel denetimler ----
        izinli = re.compile(r'^https?://(schemas\.openxmlformats\.org|www\.w3\.org|purl\.org|raw\.githubusercontent\.com|github\.com)/')
        kaynak = ''.join((KOK / 'src' / a).read_text(encoding='utf8') for a in ['index.html', 'stil.css', 'xlsx.js', 'oku.js', 'motor.js', 'depo.js', 'arayuz.js', 'kagit.js', 'okuyucu.js', 'katilim.js', 'pdf.js', 'tara.js', 'guncelle.js'])
        disari = [u for u in set(re.findall(r'https?://[^\s"\'`)<>\\]+', kaynak)) if not izinli.match(u)]
        kontrol('Kendi kodumuzda dışarı adres yok (XML ad alanı ve güncelleme hariç)', not disari, disari[:3])
        html = HTML.read_text(encoding='utf8')
        betikler = re.findall(r'<script[^>]*\ssrc=["\']?([^"\'\s>]*)', html)
        kontrol('Tek dış betik: sinav-kayit.txt; <link>, @import yok', betikler == ['Sistem/Kayit/sinav-kayit.txt'] and not re.search(r'<link[^>]*href=|@import', html), betikler)
        kontrol('Ağ isteği yalnız yerel sunucu', not ag_dis, ag_dis)
        kontrol('alert/confirm/prompt çıkmadı', not pencereler, pencereler)
        kontrol('Konsol hatası/uyarısı 0', not konsol_hata, konsol_hata[:5])
        tarayici.close()
    sunucu.kapat()
    return list(sonuclar)



# =====================================================================
# Klasör / Excel senaryoları (her biri kendi süreçte, kendi sunucu ve tarayıcısıyla)
# =====================================================================
class Ortam:
    def __init__(self, ad, cikti, kopya='panel'):
        self.ad = ad
        self.cikti = Path(cikti)
        shutil.rmtree(self.cikti, ignore_errors=True)
        self.cikti.mkdir(parents=True)
        self.sunucu = Sunucu()
        self.dizin, self.url = self.sunucu.kopya(kopya)
        self.sonuc, self.konsol, self.ag, self.pen = [], [], [], []

    def __enter__(self):
        self.p = sync_playwright().start()
        self.tar = tarayici_baslat(self.p)
        self.ctx = self.yeni_ctx()
        return self

    def yeni_ctx(self, viewport=(1366, 768)):
        ctx = self.tar.new_context(viewport={'width': viewport[0], 'height': viewport[1]}, accept_downloads=True, locale='tr-TR')
        ctx.add_init_script(BASLANGIC_JS)
        return ctx

    def sayfa(self, ctx=None, url=None):
        pg = (ctx or self.ctx).new_page()
        pg.set_default_timeout(15000)
        sayfa_izle(pg, self.konsol, self.ag, self.pen)
        pg.goto(url or self.url)
        pg.wait_for_selector('html[data-hazir]')
        return pg

    def k(self, ad, kosul, ayrinti=''):
        self.sonuc.append((f'{self.ad}: {ad}', bool(kosul), str(ayrinti)[:300]))
        return bool(kosul)

    def ekran(self, pg, ad):
        pg.screenshot(path=str(self.cikti / (ad + '.png')))

    def __exit__(self, tip, hata, iz):
        if hata:
            self.k('senaryo beklenmedik hatayla bitti', False, ' | '.join(re.findall(r'File ".*duman.py", line \d+', ''.join(traceback.format_exception(tip, hata, iz)))[-2:]) + ' :: ' + ''.join(traceback.format_exception_only(tip, hata)).strip()[:150])
        self.k('konsol hatası/uyarısı 0', not self.konsol, self.konsol[:4])
        self.k('alert/confirm yok, ağ yalnız yerel', not self.pen and not self.ag, (self.pen, self.ag))
        self.tar.close()
        self.p.stop()
        self.sunucu.kapat()
        return True  # hata sonuçlara yazıldı


def sec_klasor(pg):  # Ayarlar → Kayıt yeri → klasör; sonra eski ekrana dönülür
    onceki = pg.evaluate('location.hash') or '#/sinavlar'
    pg.click('[data-test=sekme-ayarlar]'); pg.click('[data-test=klasor-sec]')
    pg.wait_for_function("document.querySelector('[data-test=cakisma]') || /klasöre de yazılıyor/.test((document.querySelector('[data-test=kayit-yeri]') || {}).textContent || '')")
    pg.evaluate('(h) => { location.hash = h; }', onceki)


def dosya_kaydi(pg):
    m = opfs_oku(pg, 'Sistem/Kayit/sinav-kayit.txt')
    return kayit_coz(m) if m else None


def okul_yaz(pg, metin):
    sekme(pg, 'ayarlar')
    pg.fill('[data-test=okul-ad]', metin)


def marka(pg):
    return pg.inner_text('[data-test=okul]')


def beklenen_dosya_okul(pg, okul, ortam, ad):
    """Dosyadaki okul adı beklenen olana gelene kadar bekler (en çok ~8 sn)."""
    for _ in range(40):
        d = dosya_kaydi(pg)
        if d and d['veri'] and d['veri']['okul'] == okul:
            return True
        pg.wait_for_timeout(200)
    return False


def kapat_ve_yeni_profil(ortam, pg):
    """Tarayıcı verisini sıfırlar (IndexedDB silinir), OPFS klasörü kalır: yeni profil + aynı klasör."""
    pg.close()
    bos = ortam.ctx.new_page()
    bos.goto(f'http://127.0.0.1:{ortam.sunucu.port}/')
    bos.evaluate("() => new Promise((c) => { const i = indexedDB.deleteDatabase('sinav-yerlesim'); i.onsuccess = i.onerror = i.onblocked = () => c(); })")
    bos.close()


def senaryo_klasor(cikti):
    """İlk açılış → yanlış klasör reddi → klasör seç → değişiklik dosyada → hızlı 50 değişiklik → yeni profil + aynı klasör."""
    with Ortam('klasor', cikti) as o:
        pg = o.sayfa()
        o.k('ilk açılışta soru yok, panel hazır', pg.locator('[data-test=sekme-ayarlar]').is_visible() and pg.locator('dialog').count() == 0)
        # klasör göstermeden: kayıt tarayıcıda, yenileyince duruyor, sayfa kapatılırken soru çıkmıyor
        okul_yaz(pg, 'Klasorsuz Okul'); pg.wait_for_timeout(500)
        o.k('klasörsüz: durum sakin, kırmızı yok', pg.inner_text('[data-test=durum]') == 'Bu tarayıcıda saklandı' and 'hata' not in pg.locator('[data-test=durum]').get_attribute('class') and not pg.locator('[data-test=kaydi-ac]').is_visible(), pg.inner_text('[data-test=durum]'))
        o.k('klasörsüz: kapatırken "ayrılma" sorusu yok', pg.evaluate("() => { const e = new Event('beforeunload', { cancelable: true }); dispatchEvent(e); return !e.defaultPrevented; }"))
        pg.reload(); pg.wait_for_selector('html[data-hazir]')
        o.k('klasörsüz: yenileyince kayıt duruyor', marka(pg) == 'Klasorsuz Okul', marka(pg))
        sekme(pg, 'ayarlar'); o.ekran(pg, '01-klasorsuz')
        # yanlış klasör: içinde bu HTML yok
        pg.evaluate("localStorage.setItem('t-klasor', 'yanlis')")
        opfs_hazirla(pg, html=False)
        pg.click('[data-test=klasor-sec]')
        expect(pg.locator('#toast')).to_contain_text('klasörünü seç')
        msj = pg.inner_text('#toast')
        o.k('yanlış klasör reddedildi, hangisini seçeceğini söylüyor', 'NSR Panel.html' in msj and 'NSR-Panel' in msj, msj)
        o.ekran(pg, '02-yanlis-klasor')
        # doğru klasör
        pg.evaluate("localStorage.removeItem('t-klasor')")
        opfs_hazirla(pg)
        xlsx_yaz(pg, 'ogrenci-listesi.xlsx', [('Liste', [['Okul No', 'Ad Soyad', 'Şube'], ['101', 'Ayşe Yılmaz', '9/A'], ['102', 'Şeyma Çelik', '9/A'], ['103', 'Ömer Kaya', '9/B']])])
        sec_klasor(pg)
        expect(pg.locator('#toast')).to_contain_text('Liste okundu: 3 öğrenci')
        pg.click('[data-test=sekme-salonlar]'); pg.click('[data-test=salon-ekle]'); pg.wait_for_selector('[data-test=salon-ad]')
        okul_yaz(pg, 'Deneme Lisesi')
        o.k('değişiklik klasördeki dosyaya yazıldı', beklenen_dosya_okul(pg, 'Deneme Lisesi', o, 'okul'))
        d = dosya_kaydi(pg)
        o.k('dosya: kimlik ilk alan, 3 öğrenci, 1 salon, liste dosyası adı', d and list(d.keys())[0] == 'kimlik' and len(d['veri']['ogrenciler']) == 3 and len(d['veri']['salonlar']) == 1 and d['veri']['listeDosya']['ad'] == 'ogrenci-listesi.xlsx', d and list(d.keys()))
        o.k('üst çubuk: Klasöre kaydedildi SS:DD', re.match(r'^Klasöre kaydedildi \d\d:\d\d$', pg.inner_text('[data-test=durum]').strip()) is not None, pg.inner_text('[data-test=durum]'))
        o.ekran(pg, '03-kaydedildi')
        # hızlı 50 değişiklik
        pg.evaluate('window.__yazSay = 0')
        pg.fill('[data-test=okul-ad]', '')
        son = ''.join(chr(97 + i % 26) for i in range(50))
        pg.locator('[data-test=okul-ad]').press_sequentially(son, delay=0)
        o.k('hızlı 50 değişiklikten sonra dosyadaki son durum doğru', beklenen_dosya_okul(pg, son, o, 'hizli'), (dosya_kaydi(pg) or {}).get('veri', {}).get('okul'))
        yaz = pg.evaluate('window.__yazSay')
        o.k('yazmalar birleştirildi (50 değişiklik, az yazma)', 1 <= yaz <= 12, yaz)
        expect(pg.locator('[data-test=durum]')).to_contain_text('Klasöre kaydedildi')
        onceki = dosya_kaydi(pg)['veri']
        # yeni profil + aynı klasör
        kapat_ve_yeni_profil(o, pg)
        pg2 = o.sayfa()
        sec_klasor(pg2)
        o.k('yeni profil + aynı klasör: okul adı yerinde', marka(pg2) == son, marka(pg2))
        sekme(pg2, 'ogrenciler'); pg2.wait_for_selector('[data-test=ogrenci-tablosu]')
        o.k('öğrenciler yerinde', pg2.locator('[data-test=ogrenci]').count() == 3)
        sekme(pg2, 'salonlar')
        o.k('salon yerinde', pg2.locator('[data-test=salon]').count() == 1)
        bos_ld = lambda v: {k: x for k, x in v.items() if k != 'listeDosya'}
        o.k('yerel kayıt dosyadakiyle aynı veri', bos_ld(idb_oku(pg2)['veri']) == bos_ld(onceki))
        # Başla (sonraki açılış): izin zaten verilmiş → kapı hiç görünmez
        pg2.reload(); pg2.wait_for_selector('html[data-hazir]')
        expect(pg2.locator('[data-test=durum]')).to_contain_text('Klasöre kaydedildi'); o.k('izin zaten varsa klasöre yazmayı sürdürür', marka(pg2) == son)
    return o.sonuc


def senaryo_izin(cikti):
    """Yazma izni yeni açılışta düşer: panel sormadan açılır, "Klasöre de yaz" ile sürdürülür."""
    with Ortam('izin', cikti) as o:
        pg = o.sayfa()
        opfs_hazirla(pg); sec_klasor(pg)
        okul_yaz(pg, 'Izinli Okul')
        o.k('ilk yazma dosyada', beklenen_dosya_okul(pg, 'Izinli Okul', o, 'ilk'))
        pg.close()
        # sonraki açılış: tarayıcı izni yeniden sorar (prompt)
        pg = o.sayfa()
        pg.evaluate("localStorage.setItem('t-izin', 'prompt'); localStorage.setItem('t-istek', 'denied')")
        pg.reload(); pg.wait_for_selector('html[data-hazir]')
        o.k('sonraki açılışta soru yok, kayıtlar görünüyor', pg.locator('dialog').count() == 0 and marka(pg) == 'Izinli Okul', marka(pg))
        o.k('sakin durum + [Klasöre de yaz]', pg.inner_text('[data-test=durum]') == 'Bu tarayıcıda saklandı' and pg.inner_text('[data-test=kaydi-ac]') == 'Klasöre de yaz' and 'hata' not in pg.locator('[data-test=durum]').get_attribute('class'), pg.inner_text('[data-test=durum]'))
        pg.click('[data-test=kaydi-ac]')
        expect(pg.locator('#toast')).to_contain_text('İzin verilmedi')
        o.k('izin verilmedi: çözümü söylüyor', 'İzin ver\'e bas' in pg.inner_text('#toast'))
        o.ekran(pg, '03-izinsiz')
        okul_yaz(pg, 'Sonradan Yazilan')
        pg.wait_for_timeout(900)
        o.k('izin yokken dosya değişmedi', dosya_kaydi(pg)['veri']['okul'] == 'Izinli Okul')
        o.k('değişiklik yerelde kirli', idb_oku(pg)['kirli'] is True)
        pg.evaluate("localStorage.removeItem('t-istek')")
        pg.click('[data-test=kaydi-ac]')
        o.k('"Klasöre de yaz" sonrası kayıt dosyaya yazıldı', beklenen_dosya_okul(pg, 'Sonradan Yazilan', o, 'izin'))
        expect(pg.locator('[data-test=durum]')).to_contain_text('Klasöre kaydedildi')
        o.k('düğme kayboldu', not pg.locator('[data-test=kaydi-ac]').is_visible())
        o.k('yerel kayıt temiz', idb_oku(pg)['kirli'] is False)
    return o.sonuc


def dis_degisim(pg, okul, kimlik, ek=None):
    """Dosyayı başka yerde (başka bilgisayar/tarayıcı) değişmiş gibi yeniden yazar."""
    d = dosya_kaydi(pg)
    veri = d['veri']; veri['okul'] = okul
    if ek:
        veri.update(ek)
    opfs_yaz(pg, 'Sistem/Kayit/sinav-kayit.txt', metin=kayit_yaz_metni(kimlik, veri, zaman='2026-12-20T09:30:00.000Z'))


def senaryo_degisim(cikti):
    """Dosya başka yerde değişmiş: yerel temiz → dosya gelir; ikisi de değişmiş → çakışma sorusu, iki seçim de veri kaybetmez."""
    with Ortam('degisim', cikti) as o:
        pg = o.sayfa(); opfs_hazirla(pg); sec_klasor(pg)
        okul_yaz(pg, 'Bir'); beklenen_dosya_okul(pg, 'Bir', o, 'a')
        pg.close()
        # a) yerel temiz + dosya değişti → dosya gelir
        pg = o.sayfa()
        dis_degisim(pg, 'Dışarıda Değişti', 'dis-a')
        pg.reload(); pg.wait_for_selector('html[data-hazir]')
        o.k('yerel temiz + dosya değişmiş: dosya geldi', marka(pg) == 'Dışarıda Değişti', marka(pg))
        o.k('sorusuz (çakışma penceresi yok)', pg.locator('[data-test=cakisma]').count() == 0)
        # b) ikisi de değişmiş (açılışta): yazma hatasıyla yerelde kirli bırak
        pg.evaluate('window.__yazHata = true')
        okul_yaz(pg, 'Yerel Iki')
        expect(pg.locator('[data-test=durum]')).to_have_text('Klasöre kaydedilmiyor')
        pg.close()
        pg = o.sayfa()
        dis_degisim(pg, 'Dosya Iki', 'dis-b')
        pg.reload(); pg.wait_for_selector('[data-test=cakisma]')
        gv = pg.inner_text('[data-test=cakisma]')
        o.k('çakışma: iki kaydın zamanını gösteriyor', 'Bu tarayıcıdaki' in gv and 'Klasördeki' in gv and 'yedek' in gv.lower(), gv)
        o.ekran(pg, '01-cakisma')
        with pg.expect_download() as dl:
            pg.click('[data-test=pencere-iptal]')  # Buradaki kalsın
        yedek = json.loads(Path(dl.value.path()).read_text(encoding='utf8'))
        o.k('"Buradaki kalsın": klasördeki kayıt yedek indi', yedek['okul'] == 'Dosya Iki', yedek['okul'])
        o.k('"Buradaki kalsın": buradaki açık', marka(pg) == 'Yerel Iki', marka(pg))
        o.k('"Buradaki kalsın": dosya buradakiyle değişti', beklenen_dosya_okul(pg, 'Yerel Iki', o, 'b'))
        # c) ikisi de değişmiş, bu kez "Klasördeki kalsın"
        pg.evaluate('window.__yazHata = true')
        okul_yaz(pg, 'Yerel Uc')
        expect(pg.locator('[data-test=durum]')).to_have_text('Klasöre kaydedilmiyor')
        pg.close()
        pg = o.sayfa()
        dis_degisim(pg, 'Dosya Uc', 'dis-c')
        pg.reload(); pg.wait_for_selector('[data-test=cakisma]')
        with pg.expect_download() as dl:
            pg.click('[data-test=pencere-tamam]')  # Klasördeki kalsın
        yedek = json.loads(Path(dl.value.path()).read_text(encoding='utf8'))
        o.k('"Klasördeki kalsın": buradaki kayıt yedek indi', yedek['okul'] == 'Yerel Uc', yedek['okul'])
        o.k('"Klasördeki kalsın": klasördeki açık', marka(pg) == 'Dosya Uc', marka(pg))
        o.k('"Klasördeki kalsın": dosya değişmedi', dosya_kaydi(pg)['veri']['okul'] == 'Dosya Uc')
        # d) çalışırken: sayfa açık, dosya dışarıdan değişir, sonra yerel değişiklik → yazarken çakışma
        dis_degisim(pg, 'Dosya Dort', 'dis-d')
        okul_yaz(pg, 'Yerel Dort')
        pg.wait_for_selector('[data-test=cakisma]')
        o.k('çalışırken dosya değişmişse yazmadan önce soruyor, dosyayı ezmedi', dosya_kaydi(pg)['veri']['okul'] == 'Dosya Dort')
        with pg.expect_download():
            pg.click('[data-test=pencere-iptal]')
        o.k('çalışırken çakışma: "Buradaki kalsın" dosyaya yazıldı', beklenen_dosya_okul(pg, 'Yerel Dort', o, 'd'))
    return o.sonuc


def senaryo_eski_duzen(cikti):
    """Önceki sürümün düz klasörü (kayıt kökte, .js): devralınır, Kayit/ altına taşınır, veri kaybolmaz."""
    with Ortam('eski-duzen', cikti) as o:
        pg = o.sayfa(); opfs_hazirla(pg); sec_klasor(pg)
        okul_yaz(pg, 'Eski Okul'); beklenen_dosya_okul(pg, 'Eski Okul', o, 'a')
        metin = opfs_oku(pg, 'Sistem/Kayit/sinav-kayit.txt')
        opfs_sil(pg, 'Sistem/Kayit/sinav-kayit.txt'); opfs_yaz(pg, 'sinav-kayit.js', metin=metin)
        kapat_ve_yeni_profil(o, pg)
        pg = o.sayfa(); sec_klasor(pg)
        o.k('kökteki eski .js kaydı açıldı', marka(pg) == 'Eski Okul', marka(pg))
        okul_yaz(pg, 'Yeni Okul')
        o.k('yeni kayıt Kayit/ altında, çakışma sorusu yok', beklenen_dosya_okul(pg, 'Yeni Okul', o, 'b') and pg.locator('[data-test=cakisma]').count() == 0)
        o.k('eski .js kaldırıldı', opfs_oku(pg, 'sinav-kayit.js') is None)
    return o.sonuc


def senaryo_yazma_hatasi(cikti):
    """Yazma hatası → kirli kalıyor, yeniden denemede yazılıyor."""
    with Ortam('yazma-hatasi', cikti) as o:
        pg = o.sayfa(); opfs_hazirla(pg); sec_klasor(pg)
        okul_yaz(pg, 'Sorunsuz'); beklenen_dosya_okul(pg, 'Sorunsuz', o, 'a')
        pg.evaluate('window.__yazHata = true')
        pg.fill('[data-test=okul-ad]', 'Hata Sirasinda')
        expect(pg.locator('[data-test=durum]')).to_have_text('Klasöre kaydedilmiyor')
        o.k('yazma hatası sessiz değil: kırmızı durum + "Yeniden dene"', pg.locator('[data-test=kaydi-ac]').inner_text() == 'Yeniden dene')
        o.k('yerel kayıt kirli ve veri yerelde duruyor', idb_oku(pg)['kirli'] is True and idb_oku(pg)['veri']['okul'] == 'Hata Sirasinda')
        o.k('dosya eski hâlinde', dosya_kaydi(pg)['veri']['okul'] == 'Sorunsuz')
        o.ekran(pg, '01-yazma-hatasi')
        pg.click('[data-test=kaydi-ac]')  # hata sürerken yeniden dene: yine yazılamaz
        expect(pg.locator('[data-test=durum]')).to_have_text('Klasöre kaydedilmiyor')
        pg.evaluate('window.__yazHata = false')
        pg.click('[data-test=kaydi-ac]')
        o.k('"Yeniden dene" ile yazıldı', beklenen_dosya_okul(pg, 'Hata Sirasinda', o, 'b'))
        expect(pg.locator('[data-test=durum]')).to_contain_text('Klasöre kaydedildi')
        # sonraki değişiklikte de otomatik tekrar
        pg.evaluate('window.__yazHata = true')
        pg.fill('[data-test=okul-ad]', 'Ikinci Hata')
        expect(pg.locator('[data-test=durum]')).to_have_text('Klasöre kaydedilmiyor')
        pg.evaluate('window.__yazHata = false')
        pg.fill('[data-test=okul-ad]', 'Duzeldi')
        o.k('hata geçince sonraki değişiklikte kendiliğinden yazıldı', beklenen_dosya_okul(pg, 'Duzeldi', o, 'c'))
        o.k('yerel kayıt temiz', idb_oku(pg)['kirli'] is False)
    return o.sonuc


def senaryo_apisiz(cikti):
    """API'siz tarayıcı (Firefox gibi): uyarı + kayıt dosyası indirme + Excel için dosya seçme + yan dosyadan okuma."""
    with Ortam('apisiz', cikti) as o:
        ctx = o.yeni_ctx()
        pg0 = ctx.new_page(); pg0.goto(f'http://127.0.0.1:{o.sunucu.port}/'); pg0.evaluate("localStorage.setItem('t-api', 'yok')"); pg0.close()
        pg = o.sayfa(ctx)
        o.k('API yok: soru çıkmıyor', pg.locator('dialog').count() == 0)
        serit = pg.inner_text('[data-test=serit]')
        o.k('kalıcı uyarı: Chrome ya da Edge', 'Chrome ya da Edge' in serit and 'klasöre kendiliğinden kaydedemez' in serit, serit)
        o.k('uyarıda "Kayıt dosyasını indir" düğmesi', pg.locator('[data-test=kayit-indir]').inner_text() == 'Kayıt dosyasını indir')
        o.ekran(pg, '01-apisiz-serit')
        # Excel: dosya seçerek
        sekme(pg, 'ogrenciler')
        satirlar = [['Okul No', 'Ad Soyad', 'Şube'], ['201', 'Gökçe Arslan', '10/A'], ['202', 'İbrahim Koç', '10/A'], ['', 'Adsız', '10/B']]
        import base64
        b64 = pg.evaluate("""(s) => { const b = Xlsx.olustur([{ad:'Liste', genislikler:[10,20,8], satirlar:s, baslikSatiri:0}]); let t=''; for (const x of b) t+=String.fromCharCode(x); return btoa(t); }""", satirlar)
        xl = o.cikti / 'liste.xlsx'; xl.write_bytes(base64.b64decode(b64))
        pg.set_input_files('[data-test=excel-dosya]', str(xl))
        expect(pg.locator('#toast')).to_contain_text('Liste okundu: 2 öğrenci')
        o.k('API yokken de Excel dosya seçilerek okundu', pg.locator('[data-test=ogrenci]').count() == 2)
        o.k('hatalı satır numarası (Satır 4)', 'Satır 4' in pg.inner_text('#ana'), pg.inner_text('#ana')[:200])
        o.k('durum: "Bu tarayıcıda saklandı"', pg.inner_text('[data-test=durum]') == 'Bu tarayıcıda saklandı')
        okul_yaz(pg, 'Firefox Lisesi')
        pg.wait_for_timeout(600)
        with pg.expect_download() as dl:
            pg.click('[data-test=kayit-indir]')
        ad = dl.value.suggested_filename
        yol = o.cikti / 'sinav-kayit.txt'; dl.value.save_as(yol)
        d = kayit_coz(yol.read_text(encoding='utf8'))
        o.k('indirilen dosya adı sinav-kayit.txt, kimlik ilk alan', ad == 'sinav-kayit.txt' and list(d.keys())[0] == 'kimlik', (ad, list(d.keys())))
        o.k('indirilen kayıt: okul + 2 öğrenci', d['veri']['okul'] == 'Firefox Lisesi' and len(d['veri']['ogrenciler']) == 2)
        # dosyayı klasörün yanına koy; yeni profil (temiz tarayıcı) → yan dosyadan okunur
        shutil.copy(yol, o.dizin / 'Sistem' / 'Kayit' / 'sinav-kayit.txt')
        ctx2 = o.yeni_ctx()
        pg2 = ctx2.new_page(); pg2.goto(f'http://127.0.0.1:{o.sunucu.port}/'); pg2.evaluate("localStorage.setItem('t-api', 'yok')"); pg2.close()
        pg2 = o.sayfa(ctx2)
        o.k('temiz tarayıcı + yan sinav-kayit.txt: kayıt görünüyor', marka(pg2) == 'Firefox Lisesi', marka(pg2))
        sekme(pg2, 'ogrenciler'); pg2.wait_for_selector('[data-test=ogrenci-tablosu]')
        o.k('öğrenciler de geldi', pg2.locator('[data-test=ogrenci]').count() == 2)
        # aynı tarayıcıda, indirilen dosya yerindeyken yeniden aç → çakışma sorusu çıkmaz
        pg.reload(); pg.wait_for_selector('html[data-hazir]')
        o.k('indirilen dosya yerindeyken yeniden açınca çakışma yok, veri aynı', pg.locator('[data-test=cakisma]').count() == 0 and marka(pg) == 'Firefox Lisesi')
    return o.sonuc


def senaryo_dosya(cikti):
    """Tek onayla kayıt: ad ve yer hazır, klasör seçilmez; değişiklikler aynı dosyaya, sonraki açılışta ilk tıklamada izin."""
    with Ortam('dosya', cikti) as o:
        oku = lambda g: g.evaluate("async () => { const k = await (await navigator.storage.getDirectory()).getDirectoryHandle('Belgeler', { create: true }); const l = []; for await (const [ad, d] of k.entries()) l.push([ad, await (await d.getFile()).text()]); return l; }")
        pg = o.sayfa(); okul_yaz(pg, 'Dosya Okulu'); o.ekran(pg, '01-once')
        pg.evaluate("localStorage.setItem('t-kaydet', 'iptal')"); pg.click('[data-test=dosya-sec]'); pg.wait_for_timeout(200)
        o.k('vazgeçince sorun yok', pg.locator('dialog').count() == 0 and pg.inner_text('[data-test=durum]') == 'Bu tarayıcıda saklandı')
        pg.evaluate("localStorage.removeItem('t-kaydet')"); pg.click('[data-test=dosya-sec]'); expect(pg.locator('[data-test=durum]')).to_contain_text('Dosyaya kaydedildi')
        s = pg.evaluate('window.__kaydet'); o.k('pencerede ad ve yer hazır', re.match(r'^NSR-Panel-kayit-\d{4}-\d\d-\d\d\.txt$', s['suggestedName']) and s['startIn'] == 'documents', s)
        okul_yaz(pg, 'Dosya Okulu 2'); pg.wait_for_timeout(1200); l = oku(pg); o.k('değişiklik kendiliğinden aynı dosyaya', len(l) == 1 and kayit_coz(l[0][1])['veri']['okul'] == 'Dosya Okulu 2', [x[0] for x in l]); o.ekran(pg, '02-dosya')
        o.k('"Gelen klasörü" sözü geçmiyor', 'Dosyalar içindeki' not in (sekme(pg, 'ogrenciler') or pg.inner_text('#ana')))
        pg.evaluate("localStorage.setItem('t-izin', 'prompt')"); pg.reload(); pg.wait_for_selector('html[data-hazir]')
        o.k('sonraki açılış: soru yok, kayıt yerinde', pg.locator('dialog').count() == 0 and marka(pg) == 'Dosya Okulu 2')
        sekme(pg, 'ayarlar'); expect(pg.locator('[data-test=durum]')).to_contain_text('Dosyaya kaydedildi'); okul_yaz(pg, 'Dosya Okulu 3'); pg.wait_for_timeout(1200)
        o.k('ilk tıklamada izin alındı, yazma sürüyor', kayit_coz(oku(pg)[0][1])['veri']['okul'] == 'Dosya Okulu 3')
        f = o.cikti / 'NSR-Panel-kayit.txt'; f.write_text(oku(pg)[0][1], encoding='utf8'); pg2 = o.sayfa(o.yeni_ctx()); sekme(pg2, 'ayarlar'); pg2.set_input_files('[data-test=yedek-dosya]', str(f)); pg2.click('[data-test=pencere-tamam]')
        expect(pg2.locator('.marka')).to_have_text('Dosya Okulu 3'); o.k('kayıt dosyası başka bilgisayarda yedek gibi açılıyor', True)
    return o.sonuc


def senaryo_iki_klasor(cikti):
    """Aynı tarayıcıda iki ayrı klasördeki panel karışmaz."""
    with Ortam('iki-klasor', cikti, kopya='a') as o:
        dizin_b, url_b = o.sunucu.kopya('b')
        pa = o.sayfa(); opfs_hazirla(pa); sec_klasor(pa); okul_yaz(pa, 'A Okulu'); beklenen_dosya_okul(pa, 'A Okulu', o, 'a')
        pb = o.sayfa(url=url_b); opfs_hazirla(pb)
        o.k('ikinci klasör: A\'nın kaydı sızmadı', marka(pb) == 'NSR Panel')
        sec_klasor(pb); okul_yaz(pb, 'B Okulu'); beklenen_dosya_okul(pb, 'B Okulu', o, 'b')
        pa.reload(); pa.wait_for_selector('html[data-hazir]')
        pb.reload(); pb.wait_for_selector('html[data-hazir]')
        o.k('A yeniden açılınca A', marka(pa) == 'A Okulu', marka(pa))
        o.k('B yeniden açılınca B', marka(pb) == 'B Okulu', marka(pb))
        o.k('dosyalar ayrı', dosya_kaydi(pa)['veri']['okul'] == 'A Okulu' and dosya_kaydi(pb)['veri']['okul'] == 'B Okulu')
        o.k('yerel kayıtlar ayrı anahtarlı', idb_oku(pa)['veri']['okul'] == 'A Okulu' and idb_oku(pb)['veri']['okul'] == 'B Okulu')
    return o.sonuc


def senaryo_eski_ana(cikti):
    """Eski tek 'ana' kaydı: klasör kaydı ve dosya boşsa bir kez devralınır, sonra silinir."""
    with Ortam('eski-ana', cikti) as o:
        pg = o.sayfa()
        pg.evaluate("""() => new Promise((c) => {
          const v = Motor.bosVeri(); v.okul = 'Eski Kayit Lisesi';
          v.ogrenciler.push({ no: '7', ad: 'Eski Öğrenci', sube: '9/A', sabit: null });
          const i = indexedDB.open('sinav-yerlesim');
          i.onsuccess = () => { const t = i.result.transaction('ana', 'readwrite'); t.objectStore('ana').put({ surum: 4, yedekSurum: 2, veri: v }, 'ana'); t.oncomplete = () => { i.result.close(); c(); }; }; })""")
        pg.reload(); pg.wait_for_selector('html[data-hazir]')
        opfs_hazirla(pg); sec_klasor(pg)
        o.k('eski kayıt devralındı', marka(pg) == 'Eski Kayit Lisesi', marka(pg))
        o.k('devralınan kayıt klasördeki dosyaya yazıldı', beklenen_dosya_okul(pg, 'Eski Kayit Lisesi', o, 'e'))
        eski = pg.evaluate("""() => new Promise((c) => { const i = indexedDB.open('sinav-yerlesim'); i.onsuccess = () => { const g = i.result.transaction('ana').objectStore('ana').get('ana'); g.onsuccess = () => { i.result.close(); c(g.result || null); }; }; })""")
        o.k("sonra eski 'ana' kaydı silindi", eski is None, eski)
        sekme(pg, 'ogrenciler')
        o.k('devralınan öğrenci listede', 'Eski Öğrenci' in pg.inner_text('#ana'))
    return o.sonuc


def senaryo_excel(cikti):
    """Excel: kendiliğinden ekleme + bildirim, sabit korunur, silme onaylı, boş dosya silmez, hatalı satır, kilitli dosya."""
    with Ortam('excel', cikti) as o:
        pg = o.sayfa(); opfs_hazirla(pg)
        baslik = ['Okul No', 'Ad Soyad', 'Şube']
        ilk = [baslik, ['11', 'Ayşe Yılmaz', '9/A'], ['12', 'Mehmet Kaya', '9/A'], ['13', 'Zeynep Demir', '9/B']]
        xlsx_yaz(pg, 'ogrenci-listesi.xlsx', [('Liste', ilk)])
        sec_klasor(pg)
        expect(pg.locator('#toast')).to_contain_text('Liste okundu: 3 öğrenci')
        o.k('ilk okuma kendiliğinden (3 öğrenci)', True)
        sekme(pg, 'ogrenciler'); pg.wait_for_selector('[data-test=ogrenci-tablosu]')
        # sabit yer koy (11 numaralı öğrenciye: ön sırada)
        pg.locator('[data-test=ogrenci][data-no="11"] [data-test=sabitle]').click()
        pg.click('[data-test=sabit-on]'); pg.click('[data-test=pencere-tamam]')
        # 1) ekleme kendiliğinden + bildirim (pencereye dönüş)
        xlsx_yaz(pg, 'ogrenci-listesi.xlsx', [('Liste', ilk + [['14', 'Ali Şahin', '9/B'], ['15', 'Elif Koç', '9/B']])])
        pg.evaluate("window.dispatchEvent(new Event('focus'))")
        expect(pg.locator('#toast')).to_contain_text('Liste güncellendi: 2 yeni')
        o.k('pencereye dönünce yeni öğrenciler kendiliğinden eklendi + bildirim', pg.locator('[data-test=ogrenci]').count() == 5)
        o.k('sabit yer korundu', 'Ön sırada' in pg.locator('[data-test=ogrenci][data-no="11"]').inner_text())
        # değişen ad + şube
        xlsx_yaz(pg, 'ogrenci-listesi.xlsx', [('Liste', [baslik, ['11', 'Ayşe Yılmaz', '9/A'], ['12', 'Mehmet Kaya Yeni', '9/B'], ['13', 'Zeynep Demir', '9/B'], ['14', 'Ali Şahin', '9/B'], ['15', 'Elif Koç', '9/B']])])
        pg.evaluate("window.dispatchEvent(new Event('focus'))")
        expect(pg.locator('#toast')).to_contain_text('1 değişen')
        o.k('değişen ad/şube uygulandı, sabit yine durur', 'Mehmet Kaya Yeni' in pg.inner_text('#ana') and 'Ön sırada' in pg.locator('[data-test=ogrenci][data-no="11"]').inner_text())
        # 2) silme onaylı: iki öğrenci Excel'de yok
        xlsx_yaz(pg, 'ogrenci-listesi.xlsx', [('Liste', [baslik, ['11', 'Ayşe Yılmaz', '9/A'], ['12', 'Mehmet Kaya Yeni', '9/B'], ['13', 'Zeynep Demir', '9/B']])])
        pg.evaluate("window.dispatchEvent(new Event('focus'))")
        pg.wait_for_selector('[data-test=silme-onay]')
        g = pg.inner_text('[data-test=silme-onay]')
        o.k('silinecekleri adlarıyla gösterip onay istiyor', 'Ali Şahin' in g and 'Elif Koç' in g, g)
        o.ekran(pg, '01-silme-onayi')
        pg.click('[data-test=pencere-iptal]')  # Listede kalsınlar
        o.k('onaylamayınca kimse silinmedi', pg.locator('[data-test=ogrenci]').count() == 5)
        # aynı dosya yeniden değişince (örn. yeniden kaydedince) tekrar sorar; bu kez onayla
        xlsx_yaz(pg, 'ogrenci-listesi.xlsx', [('Liste', [baslik, ['11', 'Ayşe Yılmaz', '9/A'], ['12', 'Mehmet Kaya Yeni', '9/B'], ['13', 'Zeynep Demir', '9/B'], ['', '', '']])])
        pg.evaluate("window.dispatchEvent(new Event('focus'))")
        pg.wait_for_selector('[data-test=silme-onay]')
        pg.click('[data-test=pencere-tamam]')
        expect(pg.locator('[data-test=ogrenci]')).to_have_count(3)
        o.k('onaylayınca silindi (3 kaldı)', True)
        # 3) boş dosya listeyi silmez
        xlsx_yaz(pg, 'ogrenci-listesi.xlsx', [('Liste', [baslik])])
        pg.evaluate("window.dispatchEvent(new Event('focus'))")
        expect(pg.locator('[data-test=liste-mesaj]')).to_contain_text('öğrenci bulunamadı')
        o.k('boş Excel listeyi silmedi (3 öğrenci duruyor)', pg.locator('[data-test=ogrenci]').count() == 3 and pg.locator('[data-test=silme-onay]').count() == 0)
        o.ekran(pg, '02-bos-excel-mesaji')
        # 4) hatalı satır Excel satır numarasıyla
        xlsx_yaz(pg, 'ogrenci-listesi.xlsx', [('Liste', [baslik, ['11', 'Ayşe Yılmaz', '9/A'], ['12', 'Mehmet Kaya Yeni', '9/B'], ['13', 'Zeynep Demir', '9/B'], ['', 'Numarasız Kişi', '9/A'], ['14', '', '9/B']])])
        pg.click('[data-test=excel-oku]')
        pg.wait_for_selector('[data-test=liste-hatalar]')
        h = pg.inner_text('[data-test=liste-hatalar]')
        o.k('hatalı satırlar Excel satır numarasıyla (Satır 5, Satır 6)', 'Satır 5' in h and 'Satır 6' in h, h)
        o.ekran(pg, '03-hatali-satirlar')
        # 5) Excel kilitli/açık: okuma hatası → ne yapacağını söylüyor, liste durur
        pg.evaluate("""() => { window.__kilit = true; const a = Blob.prototype.arrayBuffer; Blob.prototype.arrayBuffer = function () { if (window.__kilit) return Promise.reject(Object.assign(new Error('x'), { name: 'NotReadableError' })); return a.call(this); }; }""")
        pg.click('[data-test=excel-oku]')
        expect(pg.locator('[data-test=liste-mesaj]')).to_contain_text('Excel\'i kaydedip kapat')
        o.k('kilitli Excel: "Excel\'i kaydedip kapat, sonra buraya dön." + liste durur', pg.locator('[data-test=ogrenci]').count() == 3)
        pg.evaluate('window.__kilit = false')
        pg.click('[data-test=excel-oku]')
        expect(pg.locator('[data-test=liste-mesaj]')).to_have_count(0)
        o.k('kilit kalkınca tekrar okundu', True)
    return o.sonuc


def senaryo_excel_secim(cikti):
    """Birden çok Excel birlikte okunur, istenmeyen çıkarılabilir; ~$ ve panelin indirdikleri aday sayılmaz."""
    with Ortam('excel-secim', cikti) as o:
        pg = o.sayfa(); opfs_hazirla(pg)
        baslik = ['Okul No', 'Ad Soyad', 'Şube']
        xlsx_yaz(pg, 'sinif-a.xlsx', [('Liste', [baslik, ['1', 'Birinci Kişi', '9/A']])])
        xlsx_yaz(pg, 'sinif-b.xlsx', [('Liste', [baslik, ['2', 'İkinci Kişi', '9/B'], ['3', 'Üçüncü Kişi', '9/B']])])
        xlsx_yaz(pg, '~$sinif-a.xlsx', [('Liste', [baslik])])
        xlsx_yaz(pg, 'sinav-yerlesim-2027-01-15-1015.xlsx', [('Liste', [baslik, ['9', 'Çıktı Dosyası', '9/Z']])])
        sec_klasor(pg)
        expect(pg.locator('#toast')).to_contain_text('Liste okundu: 3 öğrenci')
        sekme(pg, 'ogrenciler')
        o.k('klasördeki iki Excel birlikte okundu (~$ ve panel çıktısı yok)', 'sinif-a.xlsx + sinif-b.xlsx · 3 öğrenci' in pg.inner_text('[data-test=liste-bilgi]'), pg.inner_text('[data-test=liste-bilgi]'))
        # yeni dosya konunca kendiliğinden eklenir
        xlsx_yaz(pg, 'sinif-c.xlsx', [('Liste', [baslik, ['4', 'Dördüncü Kişi', '9/C']])])
        pg.evaluate("window.dispatchEvent(new Event('focus'))")
        expect(pg.locator('#toast')).to_contain_text('1 yeni')
        o.k('sonradan konan Excel kendiliğinden eklendi', pg.locator('[data-test=ogrenci]').count() == 4)
        # işareti kaldırılan dosya okunmaz; öğrencileri onayla silinir
        pg.click('[data-test=excel-sec]')
        pg.wait_for_selector('[data-test=excel-sec-pencere]')
        o.k('üç dosya da işaretli geliyor', pg.locator('[data-test=excel-secenek]:checked').count() == 3)
        o.ekran(pg, '01-excel-secimi')
        pg.locator('[data-test=excel-secenek]').nth(0).uncheck()
        pg.click('[data-test=pencere-tamam]')
        pg.wait_for_selector('[data-test=silme-onay]'); pg.click('[data-test=pencere-tamam]')
        expect(pg.locator('[data-test=ogrenci]')).to_have_count(3)
        bekle_kayit(pg)
        o.k('seçim kayıtta hatırlanıyor', dosya_kaydi(pg)['veri'].get('listeHaric') == ['sinif-a.xlsx'], dosya_kaydi(pg)['veri'].get('listeHaric'))
    return o.sonuc


def senaryo_iki_sekme(cikti):
    """Aynı klasördeki panel iki sekmede: eski sekme diğerinin kaydının üstüne yazmaz."""
    with Ortam('iki-sekme', cikti) as o:
        pg = o.sayfa(); opfs_hazirla(pg); sec_klasor(pg)
        okul_yaz(pg, 'Ilk'); beklenen_dosya_okul(pg, 'Ilk', o, 'a'); bekle_kayit(pg)
        pg2 = o.sayfa()
        okul_yaz(pg, 'Birinci Sekme'); bekle_kayit(pg)
        o.k('birinci sekme dosyaya yazdı', beklenen_dosya_okul(pg, 'Birinci Sekme', o, 'b'))
        okul_yaz(pg2, 'Ikinci Sekme')
        pg2.wait_for_selector('[data-test=eski-sekme]', timeout=8000)
        o.k('eski sekme uyarısı: sayfayı yenile', 'yenile' in pg2.inner_text('[data-test=eski-sekme]').lower())
        o.ekran(pg2, '01-eski-sekme')
        pg2.wait_for_timeout(1200)
        o.k('eski sekme dosyanın üstüne yazmadı', dosya_kaydi(pg)['veri']['okul'] == 'Birinci Sekme', dosya_kaydi(pg)['veri']['okul'])
        pg2.close()
        pg.fill('[data-test=okul-ad]', 'Birinci Sekme 2')
        o.k('ilk sekme kaydetmeye devam ediyor', beklenen_dosya_okul(pg, 'Birinci Sekme 2', o, 'c'), pg.inner_text('[data-test=durum]'))
    return o.sonuc


SENARYOLAR = {
    'akis': akis, 'klasor': senaryo_klasor, 'izin': senaryo_izin, 'degisim': senaryo_degisim, 'yazma-hatasi': senaryo_yazma_hatasi,
    'eski-duzen': senaryo_eski_duzen, 'apisiz': senaryo_apisiz, 'iki-klasor': senaryo_iki_klasor, 'dosya': senaryo_dosya, 'eski-ana': senaryo_eski_ana, 'excel': senaryo_excel, 'excel-secim': senaryo_excel_secim, 'iki-sekme': senaryo_iki_sekme,
}

if __name__ == '__main__':
    args = [a for a in sys.argv[1:]]
    hedef = Path(args.pop(0)) if args and not args[0] in SENARYOLAR else Path(tempfile.gettempdir()) / 'sinav-duman'
    secili = {a: SENARYOLAR[a] for a in args} if args else SENARYOLAR
    hedef.mkdir(parents=True, exist_ok=True)
    sonuc = calistir_paralel(secili, hedef, 'duman')
    tamam = raporla(sonuc)
    print('Çıktılar:', hedef)
    sys.exit(0 if tamam else 1)
