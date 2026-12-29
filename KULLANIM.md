# NSR Panel: kullanım

| Klasördeki | Ne işe yarar |
|---|---|
| `NSR Panel.html` | Panel. Çift tıkla, açılır. |
| `Dosyalar` | **Gelen**: panele vereceklerin (öğrenci Excel'i, taranmış PDF). **Giden**: panelin hazırladıkları (Excel, PDF, Okulizyon dosyası). |
| `Sistem` | Kayıtlar. Girmene gerek yok. |

Klasörün tamamını birlikte taşı. İçinde öğrenci adları vardır, herkese açık yere koyma.

## Açılış
**İndirmeden:** paylaşılan sayfada **Hemen aç**. Bir kez açıldıktan sonra internetsiz de çalışır, hep en yeni sürümdür.

**İndirerek:** zip'i **klasöre çıkar**, `NSR Panel.html` dosyasını Chrome ya da Edge ile aç. Klasör seçmen gerekmez.

Her değişiklik kendiliğinden o bilgisayardaki tarayıcıya kaydedilir. Bu yüzden:
- Paneli hep **aynı tarayıcıyla** aç.
- Tarayıcı verilerini silmeden ya da bilgisayar değiştirmeden önce **Ayarlar → Yedek indir**.
- İndirdiğin paneli başka klasöre taşırsan, açılışta **Buraya getir** ile kaydını alırsın.

**Dosya olarak da dursun istersen** (Chrome ve Edge): **Ayarlar → Kayıt yeri → Dosyaya da kaydet**, açılan pencerede yalnız **Kaydet**'e bas; adı ve yeri (Belgeler) hazır gelir. Sonraki değişiklikler o dosyaya kendiliğinden yazılır. Tarayıcı izni her açılışta bir kez sorabilir: **İzin ver**. Bu dosyayı başka bilgisayarda **Yedek yükle** ile açabilirsin. `Dosyalar/Gelen` klasörünün kendiliğinden okunmasını istersen aynı yerde **Bunun yerine klasör göster**.

**Başkasına göndermek için:** **Ayarlar → Paneli paylaş**. Karekod, WhatsApp ya da bağlantı. Kayıtların gitmez, yalnız programın adresi gider.

## Öğrenci listesi
e-Okul'dan sınıf listelerini Excel olarak indir (`OOG01001R020…XLS`), olduğu gibi panele sürükle ya da **Öğrenciler → Excel'i oku** ile seç; birden çok dosyayı birlikte verebilirsin. e-Okul yoksa **Elle doldurmak için boş liste indir**. (Klasör gösterdiysen `Dosyalar/Gelen` içine koyman yeter.)

## Sınav
1. **Salonlar**: bir salon çiz, **Çoğalt** ile diğerlerini oluştur.
2. **Yeni sınav** → tür, gün, şubeler, oturma kuralı → **Yerleştir**. Panel eski sınavlara bakar, herkesi daha önce oturmadığı yere koyar; bu yüzden eski sınavları silme.
3. **Yazdır**: salon krokisi, şube listesi, optik form. Altta beş tasarımdan birini seç; hepsi renksiz yazıcıda da okunur. Yazdırırken ölçek **%100** olsun, "sayfaya sığdır" seçme.

| Oturma kuralı | Ne yapar |
|---|---|
| Bütün şubeler karışsın | Hepsi aynı salonlarda karışır. |
| Seçtiğim sınıflar ayrı, diğerleri karışsın | Örneğin 12'ler 12'lerle, kalanlar karışık. |
| Her sınıf kendi arasında karışsın | Her salonda tek sınıf düzeyi. |
| Yan yana farklı sınıflar otursun | 9'un yanına 10, 11 ya da 12. |

Bu dördünde aynı şubeden olanlar yan yana gelmez.

## Yoklama
1. Gözetmen, krokide gelmeyenin **yok** kutusunu karalar, bitince alttaki kutuyu da işaretler.
2. **Tara** → **Kamerayı aç**, kâğıdı göster. Panel sınavı ve salonu QR'dan anlar, kendisi çeker. PDF ya da fotoğraf da yüklenir; `Dosyalar/Gelen` içine konan PDF kendiliğinden okunur.
   - **Hepsini birden:** yoklama ve optikleri yazıcıya karışık koy, tek PDF tarat, **Tara** ekranına yükle. Panel hangisinin ne olduğunu ayırır, ters ve yan sayfaları düzeltir, boş sayfaları atlar. Bitince ne geldiğini, hangi salonun yoklamasının eksik olduğunu ve bakman gereken sayfa numaralarını yazar; **Okulizyon dosyası** düğmesi de oradadır. **Fotoğrafları yükle** ile de birden çok kâğıt fotoğrafı birlikte seçilir; telefonda galeriden seçip **Paylaş → NSR Panel** de olur. Gri ya da renkli, 200 dpi ve üstü tarama en iyisidir; siyah-beyaz tarama da okunur ama daha yavaştır.
3. Sınav → **Yoklama ve optik**: kim girdi, kim girmedi. Emin olamadıklarını "Bakılacak" diye ayırır; elle düzeltirsin. Optiği okunanın kitapçığı, alanı, işaretlediği ve boş bıraktığı soru sayısı da satırında yazar; **Optiği gör** kâğıdın kendisini açar.

Kâğıdı bastıktan sonra yer değiştirirsen krokiyi yeniden yazdır.

## Optik ve Okulizyon
1. **Yazdır → Optik formlar**: her öğrencinin adı basılı form. Soru sayısı sınavı düzenlerken değişir (TYT, AYT, YDT, LGS hazır). Bir sayfaya **2, 3 ya da 4** form da basabilirsin: 2'li yaklaşık 145, 3'lü ve 4'lü yaklaşık 70 soruya kadar. Yazıcıda yatay/dikey ayarı gerekmez, kesme çizgisinden kesersin. Kesmeden taratırsan da her form ayrı okunur.
2. Formları **Tara** ile okut, sonra **Eksik yoklaması**'na bak.
3. **Yoklama ve optik → Okulizyon dosyası**: `.txt` dosyası `Dosyalar/Giden` içine gelir. İlk seferde ekrandaki tabloyu Okulizyon'da bir kez tanımla (Sınav Yükleme → Optik form yanındaki **+**): ✓ olan satırların kutusunu işaretle, sayıları aynen yaz. **Test-1, Test-2… kutularını da işaretlemeyi unutma**, yoksa cevaplar okunmaz. Bir sütunu büyütürsen binenler kendiliğinden kayar, panel hangilerini kaydırdığını yazar. Sonra: sınavı seç → formu seç → dosyayı gönder → **Değerlendir**. Yayınevi denemelerinde cevap anahtarı seçtiğin sınavla gelir. Okulizyon doğru anahtarı kitapçık türüne (A/B) göre seçer; kitapçığı okunmayan öğrenci varsa panel söyler, dosyayı vermeden düzelt.

### Numara, isim ve T.C.
- Numara tutuyor ve isim kısmen uyuyorsa (ikinci adını yazmamış gibi) panel sorun saymaz. İsim bambaşkaysa kâğıdı gösterip sorar.
- T.C. sütununa telefonunu yazan öğrenciyi panel ayırır. Bir kez doğru okunan T.C. o öğrenciye kaydedilir: sonra kodlamasa da Okulizyon dosyasına yazılır, kâğıdın kimin olduğunu bulmaya da yardım eder. Bu bilgi yalnız senin cihazlarında durur.

### Okuma hatasını düzeltme
Tara listesinde **Düzelt** (şüpheli soru varsa **Kontrol et**), ya da Yoklama ve optik ekranında öğrencinin yanındaki **Optik**. Kâğıdın bütünü yanda durur, dokunduğun soru üstünde çerçevelenir; doğru şıkka dokunursun. Kâğıt resimleri yalnız o cihazda saklanır (en çok 600 kâğıt), yedeğe girmez. Öğrenci numarası, kitapçık, T.C., sınıf/şube, alan, oturum da değişir. Senin düzelttiğin kaydı kamera bir daha değiştirmez.

### Yayınevinin kendi optiği
**ProNET YKS-1** hazır gelir, tanıtman gerekmez. Başka bir form için bir kez:
1. **Tara** → kamerayı aç, ilk formu göster (dolu olabilir), **Bu formu tanıt**'a bas.
2. Panel kâğıdı düzleştirir, bölümleri kendisi bulur ve ne olduklarını tahmin eder. Yanlış ya da **?** olan kutuya dokun, ne olduğunu seç: Numara, İsim, Kitapçık, Ders, T.C., Sınıf, Şube, Alan, Oturum, Grup no, Kullanma. Soru sayısı yanlışsa **Sayı yanlış**, bulunamayan bölüm varsa **Eksik bölüm ekle**. Sonra **Doğru, devam**.
3. Sonunda okuduğunu gösterir. Doğruysa forma ad verip kaydet. **paylaş** ile form tanımını başka cihaza verebilirsin.
4. Paylaşma adresi tanımlıysa kaydedince "Bu formu başka okullar da kullansın mı?" diye sorar. Gidecek resimde işaretler boşaltılmıştır; kâğıtta elle yazılmış ad ya da imza varsa parmağınla üstünü boyar, kutuyu işaretleyip gönderirsin. **Hayır** dersen bir şey gitmez; sonradan **Tanıdığım optikler** listesinde **Başka okullarla paylaş** ile gönderebilirsin.

Başka okulların gönderip onaylanan formları güncellemeyle kendiliğinden gelir (**Hazır formlar**); yeni panel sürümü beklemen gerekmez. Aynı anda en çok 24 tanesi kullanılır, kullanmadığını kapatabilirsin. Kendi tanıttığın aynı form varsa seninki kullanılır.

### Art arda tarama
1. **Tara** → **Kamerayı aç**. Kâğıtları önünden geçir, düğmeye basma. Tek kare yetmezse panel aynı kâğıdın farklı karelerini birleştirir.
2. Tik beklemeden sıradakine geçebilirsin: önceki kâğıdın kareleri arkada okunur, bulunan öğrenciye yazılır. Sol üstte kaç kâğıt okunduğu ve arkada kaç kâğıt kaldığı yazar. Yeşil ✓ tamam, turuncu ✓ kaydedildi ama bakılacak soru var.
3. Sınavı panel kendisi bulur; bulamazsa bir kez sorar, bekleyen kâğıtlar cevabından sonra yerleşir.
4. Bitince **Eksik yoklaması**: optiği okunmayan öğrenciler salon salon çıkar, **Girmedi** ya da **Girdi** dersin. Sahibi bulunamayan kâğıdın resmine dokun: kâğıt büyür, en olası öğrenciler yanında çıkar, doğru isme dokunursun.

Bir öğrencinin başka cevaplı ikinci kâğıdı gelirse panel üstüne yazmaz, kimin olduğunu sorar. Kâğıt yan, ters, elde ya da deste üstünde durabilir; formun tamamı görünsün, harfleri seçilecek kadar yakın olsun. Karanlıkta **Işık** düğmesini aç (telefon destekliyorsa).

Okulun kendi optik okuyucusunun `.txt` dosyası da **Optik okuyucu dosyası yükle** ile alınır.

## Telefon uygulaması ve cihazları eşitleme
`NSR-Panel.apk` aynı paneldir. Telefon ve bilgisayarlar aynı Wi-Fi'daysa kayıtları kendiliğinden eşitler, dosya taşımak gerekmez.

**Bir kez kurulur:**
1. Telefonda NSR Panel uygulaması: **Ayarlar** → **Cihazlar** → **Eşitlemeyi aç**. Ekranda bir kod çıkar.
2. Bilgisayarda NSR Panel: **Ayarlar** → **Cihazlar**, kodu yaz, **Bağlan**.
3. Başka bilgisayar ya da telefon için telefonda **Yeni cihaz ekle**.

İki cihazda da kayıt varsa panel sorar: **Birleştir** ya da telefondakini al (bilgisayardaki önce yedek dosyası olarak iner). Emin değilsen önce Ayarlar → **Yedek indir**.

**Sonrası kendiliğinden:**
- Telefonda okunan yoklama ve optik bilgisayara, bilgisayarda yaptığın değişiklik telefona geçer. Bağlantı kopsa da ikisi çalışır, yeniden bağlanınca farklar birleşir.
- Telefon kâğıt tararken kareleri bağlı bilgisayarlar da okur. Sayaçta "1 cihaz yardım ediyor" yazar.

**Bilmen gerekenler:**
- Telefon uygulaması açık ve ekranda olmalı; bilgisayarlar birbirine telefon üzerinden bağlanır. Yalnız bilgisayarlar arasında eşitleme yoktur.
- Kayıtlar internete çıkmaz, cihazlar arasında şifreli gider. Kodu yalnız kendi cihazına yaz: bağlanan cihaz bütün kaydı görür ve değiştirebilir.
- Her cihazda aynı sürüm olsun.
- Dosyayla taşımak hâlâ olur: telefonda **PDF paylaş**, bilgisayarda Ayarlar → **Yedek indir**.

## Sorun olursa
- **Kayıtlarım yok**: başka tarayıcıyla ya da başka klasörden açmış olabilirsin. Eskisiyle aç, **Ayarlar → Yedek indir**, burada **Yedek yükle**.
- **Klasöre kaydedilmiyor**: üstteki düğmeye bas. Panel doğrudan Masaüstü'nde duruyorsa kendi klasörüne taşı.
- **Kâğıt okunmuyor**: dört köşedeki siyah kareler ve QR karede olsun, üstüne gölge düşmesin.
- **Bilgisayar değişti**: eskisinde **Yedek indir**, yenisinde **Yedek yükle**. Klasöre de yazıyorsan klasörü kopyalaman yeter.
- **Cihazlar bağlanmıyor**: ikisi aynı Wi-Fi'da ve telefonda uygulama açık mı bak. Okul ağı cihazları birbirinden ayırıyorsa telefonun kişisel erişim noktasını (hotspot) aç, bilgisayarı ona bağla, telefonda **Yeni cihaz ekle**'ye basıp çıkan kodu yaz.
