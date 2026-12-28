# NSR Panel

Okullar için sınav paneli: öğrencileri salonlara yerleştirir, yoklamalı oturma planı ve optik form basar, kâğıtları telefon kamerasıyla okur, Okulizyon'a yüklenecek dosyayı hazırlar.

**Tek HTML dosyası. Kurulum yok, sunucu yok, hesap yok.** Öğrenci bilgisi internete çıkmaz; eşitlemeyi açarsan yalnız aynı ağdaki kendi cihazlarına şifreli gider.

![Yoklama ve optik ekranı](belge/yoklama.png)

| | |
|---|---|
| Yerleştirme | Yedi oturma kuralı; aynı şube yan yana gelmez, herkes her sınavda farklı salona düşer |
| Liste | e-Okul sınıf listesi raporları (`.XLS`) olduğu gibi okunur |
| Baskı | Beş tasarım, hepsi siyah beyazda da ayırt edilir; bir A4'e 1-4 optik form |
| Okuma | QR + köşe işaretleri; yoklama ve optik tarayıcının içinde, internetsiz okunur |
| Toplu tarama | Yazıcıdan çıkan tek PDF yeter: yoklama ve optik kendiliğinden ayrılır, ters ve yan sayfa düzelir |
| Yayınevi optikleri | Yeni form bir kez üstünde işaretlenerek tanıtılır, sonrakiler kameradan kendiliğinden okunur |
| Eşitleme | Aynı Wi-Fi'daki telefon ve bilgisayarlar tek kayıt kullanır, tararken kareleri birlikte okur (Android uygulaması gerekir) |
| Çıktı | Yoklama Excel'i, sabit sütunlu optik `.txt` (Okulizyon), taranmış PDF |

![Beş tasarım](belge/tasarimlar.png)

## Kullanım
**[ustacrak.github.io/nsr-panel](https://ustacrak.github.io/nsr-panel/)**: indirmeden aç ya da indir (Windows, Mac, Linux için zip, Android için APK). Ayrıntı: [KULLANIM.md](KULLANIM.md).

Kayıtlar tarayıcıda durur. Chrome ve Edge istenirse panelin klasörüne de yazar.

## Geliştirme
Bağımlılık kurulmaz; Node 22+ yeter.

```sh
node derle.mjs                      # src/ → dist/NSR-Panel/
node --test test/*.test.mjs         # birim testleri
python test/duman.py                # tarayıcı testleri (playwright)
python test/tara.py                 # bas → işaretle → oku → dosya (playwright, ffmpeg, poppler)
python test/toplu.py                # karışık, dönük, gri/renkli/siyah-beyaz taranmış tek PDF (playwright, opencv, qpdf)
python test/katki.py <toplu çıktısı> # isteğe bağlı örnek gönderimi ve alıcısı
python test/tanit-ui.py             # yayınevi formunu tanıt → kameradan oku
python test/formlar.py              # tanıt → önizleme/fırça → gönder → alıcı → onayla → paket → taze panel alır (playwright, node, opencv)
python test/tema.py                 # açık/koyu tema, kâğıdın iki temada aynı basılması (playwright, poppler)
python test/coklu.py                # bir A4'e 2-3-4 optik: basılan PDF → işaretle → kesmeden ve keserek oku (playwright, poppler, opencv)
python test/ag.py                   # cihazlar arası eşitleme (playwright, JDK)
python test/ag-tara.py              # kareleri başka cihazda okutma (playwright, JDK)
python test/sablon.py               # yayınevi formu okuma doğruluğu (opencv)
python test/okuma.py …              # okuyucu doğruluğu, bozulmuş sahte fotoğraflarla (opencv)
mobil/derle.sh                      # Android uygulaması (Gradle'sız)
```

| Dosya | İş |
|---|---|
| `src/motor.js` | Yerleştirme, Excel satırlarını anlama |
| `src/kagit.js` | Basılan kâğıdın milimetrik düzeni (basan da okuyan da bunu kullanır) |
| `src/okuyucu.js` | Fotoğraftan QR, işaret, kutu ve şık okuma |
| `src/sablon.js`, `src/tanit.js` | Yayınevi formunu tanıtma |
| `src/katki.js`, `src/formlar.js` | Geliştirmeye katkı; yeni formu temizleyip gönderme, onaylı formları güncellemeyle alma |
| `yayin/` | Katkı alıcısı (`katki/`), form onayı (`formlar.mjs`), güncelleme paketi (`paket.mjs`) |
| `src/oturt.js`, `src/kilit.js` | Formu fotoğrafa oturtma (basılı desene bakar, kâğıdın kenarına değil) ve okuma |
| `src/esit.js`, `src/ag.js` | Cihazlar arası eşitleme: birleştirme kuralı; bağlantı, şifreleme, okuma yardımı |
| `src/katilim.js` | Kim girdi, optik dosyası |
| `src/depo.js` | Kayıt: tarayıcı deposu + klasör |
| `src/paylas.js` | İndirme bağlantısını paylaşma |
| `src/arayuz.js`, `src/tara.js` | Ekranlar |

Gerçek öğrenci verisini depoya, hata kaydına ya da ekran görüntüsüne koyma. Testler uydurma adlar üretir.

## Sürüm çıkarma
`surum.json` içindeki sürümü artır, `v1.2.3` biçiminde etiketle. GitHub Actions zip'i yayımlar ve `yayin` dalını günceller; açık paneller yeni sürümü görüp kullanıcıya sorar. Aynı dal GitHub Pages'te indirme sayfası (`yayin/web/`) ve indirmeden açılan panel olarak durur.

## Lisans
MIT. İçindeki kitaplıklar: [SheetJS](https://sheetjs.com) ve [jsQR](https://github.com/cozmo/jsQR), [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0), [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT).
