# Şerit: ticari sürüm yol haritası

Hazırlanma: 25 Aralık 2026. Fiyat ve kurallar bu tarihte okunan sayfalardan; satıştan önce yeniden kontrol edilmeli.

İşaretler: **[denendi]** bu bilgisayarda deneyerek gördüm. **[kodda]** kodu okuyarak gördüm, henüz denemedim. **[senin işin]** kimlik, para, sözleşme ya da şifre gerektirdiği için senin yapman gereken adım.

## 0. İlerleme

**Aşama 0: bitti (25 Aralık 2026).** `serit` klasörü sürüm takibinde; ticari çalışma öncesi hâl `v1.0.0` etiketiyle duruyor. Testler tek komutla çalışıyor: `npm test`.

**Aşama 1: bitti (26 Aralık 2026).** 1.1.0 sürümüyle.

**Aşama 2: bitti (26 Aralık 2026).** 3. bölümdeki 2 ve 3 numaralı sorunlar kapandı. Eksik sesi ya da görüntüyü izlerken ffmpeg çeviriyor; mpv'ye gerek kalmadı.

**Aşama 3: yazılım tarafı bitti (26 Aralık 2026), sürüm 1.2.0.** Çıkış şartı olan **5 kişinin yardımsız denemesi** duruyor **[senin işin]**; o yapılmadan aşama kapanmış sayılmaz.

| 5. bölümdeki madde | Durum |
|---|---|
| 1 Her video sesiyle | 13 biçim (H.264, HEVC 10 bit, AV1, VP8, Xvid, MPEG-2, WMV; AC3, E-AC3, DTS, TrueHD, MP3, PCM, WMA) uygulamada oynatılıp görüntüsü ve sesi ölçüldü. Ses ve görüntü eşzamanlı |
| 2 Ses ve altyazı seçimi | Var, dizi boyunca hatırlanıyor; boyut ve gecikme ayarlı |
| 3 ASS, PGS | Konum, renk, eğim ve PGS denendi. VobSub aynı yoldan geçiyor ama örnekle denenmedi |
| 4 Yanlışı düzeltme | Ad, tür, bölüm numarası, opening ve ending sınırı |
| 5 Analizi beklememe | Kalan sayı ve süre, duraklatma, pilde kısma. Pil davranışı gerçek pilde denenmedi |
| 6, 7 İzledim, sıralama | Var |
| 8 Harici disk | Klasör kaybolunca ve geri gelince kayıtlar korunuyor; taşınan klasörün çözümlemesi de taşınıyor |
| 9 Birlikte aç | Var, varsayılan oynatıcıyı değiştirmiyor |
| 10 İki dil | Var; eksik çeviriyi test yakalıyor |
| 11 Yedek, geri yükleme, silme | Var; yedek parolayla şifrelenebiliyor |
| 12 Erişilebilirlik | Klavye, bölüm listesi, ekran kartı yetmezse sade görünüm, azaltılmış hareket. Ekran okuyucuyla denenmedi |
| 13 Hakkında | Var |

Ayrıca eklendi: gizli izleme ve sezon posteri.

| Sorun (3. bölüm) | Durum |
|---|---|
| 1 Kayıt kaybı | Kapandı. İki yedek var, bozuk dosya saklanıyor, kullanıcıya haber veriliyor |
| 4, 5 ffmpeg | Kapandı. ffmpeg 9.1 (LGPL, BtbN derlemesi) takıldı; yalnızca yerel dosya ve bilinen video kaplarını açabiliyor. İki gerçek bölümde eskisiyle aynı opening ve ending'leri buldu. Lisans dosyaları ve sağlama değerleri `bin` klasöründe |
| 6, 7 Dışarıdan müdahale | Kapandı. Yayın ayarlı pakette denendi |
| 8 Takılan işçi | Kapandı. Çöken veya takılan iş diğerlerini bekletmiyor |
| 9 Artık dosyalar | Kapandı. Disk çıkarılınca silinmiyor, video silinince siliniyor |
| Şifreleme | Eklendi. Geçmiş, klasör yolları ve küçük resimler Windows hesabına bağlı anahtarla şifreli |

Denemede bulunup düzeltilenler: bozuk zaman damgalı videonun çözümlemeyi uzatması, yanlış süre yazan dosyanın bellek tüketebilmesi, ilk açılışta ani kapanmada anahtarın kaybolması, klasör taşınınca kaldığın yerin kaybolması (dosya adı ayırt ediciyse artık yeni yere geçiyor).

Bilinen sınırlar: kayıtlar başka bilgisayara veya başka Windows hesabına kopyalanınca açılmaz; bunun için Ayarlar'da yedek alma var. ffmpeg ayrı süreçte çalışıyor ama Windows yetkileri ayrıca kısılmadı. ffmpeg'in GPL'siz olması video biçimi patentlerini çözmez; bu, avukata sorulacaklar arasında. Uygulama yeni ffmpeg ile yaklaşık 517 MB yer kaplıyor; ihtiyaca göre küçültülmüş kendi derlememiz ileride boyutu azaltır. Çevrilen videoda ses iki kanala iniyor, 1920'den geniş görüntü küçülüyor. ASS'de gömülü yazı tipi, karaoke ve çizim yok.

**7. bölümden kalan denemeler:** en az 20 dizide opening doğruluğu, 8 saat açık kalma, başka bilgisayarlar ve Windows 10, yardımsız kullanan kişiler. 4. bölümden kalanlar: `local.serit.app` kimliği ve ad, satış adı belli olunca değişecek.

## 1. Kısa sonuç

- Şerit satılabilir bir ürüne dönüşebilir, ama **bugünkü hâliyle satılmamalı.** Önce kayıt kaybı, sessiz oynayan videolar ve güvenlik kapatılmalı.
- Windows'ta "sunucusuz, hesapsız, tek ödemeli video kütüphanesi" pazarı kalabalık. Yalnızca opening atlamak ayırt edici değil; en az bir ücretli rakip (Haven) bunu sesten, yerel olarak yapıyor.
- Ayırt edici yan: **bütün sezonu renk ve ses şeridi olarak tek bakışta görmek**, renkle arama ve önceki bölümün özetini de bulmak. İncelediğim rakiplerin tanıtımında bu üçünü bir arada görmedim.
- Önerim: temel sürüm ücretsiz, **Pro tek ödeme yaklaşık 14,99 dolar**, ilk yayın yeri **Microsoft Store**. Para harcamadan önce 20-30 kişiyle deneme.

## 2. Kimin ihtiyacı var?

| Kitle | Derdi | Şerit'in cevabı | Değerlendirme |
|---|---|---|---|
| Kendi anime ve dizi arşivi olanlar | Plex ve Jellyfin sunucu kurmayı istiyor; Plex ömür boyu lisansı 1 Temmuz 2026'da 249,99 dolardan 749,99 dolara çıktı | Klasörü seç, bitti; sunucu ve hesap yok | **İlk hedef.** Ürün zaten buna göre |
| Video kurgucuları, arşivciler | Saatlerce görüntü içinde sahne bulmak | Renk şeridi, sahne ve renk araması | **İkinci hedef.** Daha yüksek fiyat ödüyorlar, ama güçlü rakipler metinle sahne arıyor |
| Aile videosu biriktirenler | Hangi videoda ne var bilinmiyor | Açmadan içini görmek | Sonra bakılır |
| Film ve animasyon öğrencileri | Renk ve ritim incelemek | Şeridi görsel olarak dışa aktarmak | Küçük kitle, iyi tanıtım malzemesi |

**Bu kitleler nerede?** Plex, Jellyfin ve Kodi forumları; Reddit'te bu programların ve kurguculuğun toplulukları; AniList ve MyAnimeList forumları; AlternativeTo; Product Hunt. Jellyfin'in resmî öneri sayfasında anime için ayrı kütüphane türü isteği 47 oy almış, yorumlarda düzenlemenin "gereksiz karmaşık" olduğu yazıyor.

**Kanıtın sınırı:** Tam olarak Şerit'i isteyen, ölçülmüş bir talep bulmadım. Aşama 4'teki deneme bu yüzden şart.

### Rakipler

| Ürün | Fiyat | Not |
|---|---|---|
| MyStash | 15 dolar, tek ödeme | Windows, çevrimdışı, konuşma araması var |
| Haven | 14,99 dolar | Windows, opening'i sesten yerel buluyor, mpv ile oynatıyor |
| Kinohaven | 34,99 dolar | Windows 11, kütüphaneyi şifreliyor, mpv ile oynatıyor |
| CineMatrix | 9,99 dolar | Microsoft Store, afişli düzenleyici |
| Media House | Yılda 9,99 dolar | Windows ve Mac, ffmpeg içinde |
| Navarre | Evde ücretsiz, dışarısı 29,99 dolar | Sunucu tabanlı, opening atlıyor |
| Infuse | Yılda yaklaşık 16,99, ömür boyu 99,99 dolar | Yalnızca Apple |
| Kurgucular için: Jumper, Canopy, Fast Video Cataloger, ClipCatalog | 169, 179, 197, 99 dolar | Yerel sahne araması |

Bunlardan çıkan ders: afiş, sunucusuzluk ve gizlilik artık standart. Rakiplerin çoğu **her formatı oynatıyor**; Şerit oynatamıyor.

## 3. Bugünkü durum

**İyi olanlar:** arayüz ayrı ve kısıtlı ortamda çalışıyor; internete bağlanan kod görmedim; kullanıcının videoları değiştirilmiyor; 60 dizi ve 2016 boş dosyalık kütüphanede akıcı kaldı **[denendi]**.

### Satıştan önce kapanması şart olan sorunlar

| # | Sorun | Etkisi | Durum |
|---|---|---|---|
| 1 | Kayıt dosyası bozulursa boş kayıt onun üzerine yazılıyor | Bütün izleme geçmişi ve klasör listesi sessizce siliniyor | **[denendi]** |
| 2 | AC3 (Dolby) sesli video sessiz oynuyor, uyarı çıkmıyor | Kullanıcı uygulamayı bozuk sanır. DTS de büyük olasılıkla aynı, denenmedi | **[denendi]** |
| 3 | Eski AVI (Xvid) dosyaları açılmıyor | Eski arşivler kullanılamıyor | **[denendi]** |
| 4 | Paketteki ffmpeg 6.1.1 eski | Bozuk hazırlanmış bir video ile saldırıya açık olabilir; ffmpeg'in güvenlik sayfası sonraki sürümlerde çok sayıda açık kapatıldığını gösteriyor | **[denendi]** sürüm |
| 5 | ffmpeg GPL v3 yapısı | Satışta ağır yükümlülük; LGPL yapısı gerekli | **[denendi]** |
| 6 | Kurulu uygulama dışarıdan verilen kodu çalıştırıyor, dosyasının değiştirilip değiştirilmediğine bakmıyor | Kötü yazılım Şerit'in adını kullanabilir | **[denendi]** |
| 7 | F12 geliştirici penceresi, test ayarları ve uzaktan denetim seçeneği yayın sürümünde açık | Gereksiz saldırı yüzeyi | **[denendi]** uzaktan denetim, **[kodda]** diğerleri |
| 8 | Analiz işçisi çökerse iş sonsuza dek bekliyor | "Kartlar diziliyor" takılı kalır | **[kodda]** |
| 9 | Silinen videoların analiz ve küçük resimleri diskte kalıyor | Gizlilik ve disk sorunu | **[kodda]** |
| 10 | Klasör türünü yanlış tanırsa düzeltme yolu yok; iki ayrı ses dili arasında seçim yok | Sık yaşanacak sıkıntı | **[kodda]** |

H.264, HEVC (8 ve 10 bit), AV1; AAC, Opus ve FLAC sesli örnekler bu bilgisayarda oynadı **[denendi]**. HEVC ekran kartına bağlı olabilir; başka bilgisayarlarda denenmeli.

Video görünümlü oynatma listesiyle uygulamayı internete bağlatmayı üç yolla denedim, başaramadım **[denendi]**. Yine de ffmpeg yalnızca yerel dosya okuyacak şekilde kilitlenmeli.

## 4. Kaldırılacaklar

- GPL ffmpeg yapısı (yerine güncel LGPL yapısı)
- F12, test ortam değişkenleri, arayüzdeki test kancası, uzaktan denetim
- Seyir'den kayıt aktarma (yalnızca sende anlamlı; senin kopyanda kalabilir)
- "Kişisel" yazar adı ve `local.serit.app` kimliği
- Tanıtımda ve örneklerde telifli anime kareleri
- **Hiç eklenmeyecek:** indirme, yayın sitesi bağlantısı, eklentiyle kaynak ekleme. Hem hukuki risk hem mağazadan çıkarılma sebebi.

NLLB, AniList ve TVmaze yalnızca Seyir'de. Şerit'e taşınmayacak.

## 5. Eklenecekler

### Olmazsa olmaz (1.0)

Kullanıcının ilk on dakikasını düşünerek sıraladım.

1. **Her video sesiyle oynasın.** Oynayamayan için açık uyarı ve tek tuşla çözüm.
2. **Ses dili ve altyazı seçimi,** seçimin dizi boyunca hatırlanması; altyazı boyutu ve gecikme ayarı.
3. **Biçimli ASS ve resim tabanlı (PGS, VobSub) altyazılar.** Anime dosyalarında yaygın.
4. **Yanlışı düzeltme:** dizi adı, tür, bölüm numarası ve yanlış bulunan opening sınırı elle değiştirilebilsin.
5. **Analizi beklemeden kullanma:** ne kadar kaldığını gösterme, duraklatma, pilde yavaşlatma.
6. **İzledim / izlemedim** işareti ve kaldığın yerden devam.
7. **Dizi arama ve sıralama;** büyük arşivde şart.
8. **Harici disk çıkarılınca** kayıtların durması, takılınca geri gelmesi.
9. **"Birlikte aç" desteği:** Gezgin'den tek video açma.
10. **Türkçe ve İngilizce arayüz.** İngilizce olmadan Türkiye dışına satış zor.
11. **Kayıtları yedekleme, geri yükleme ve her şeyi silme.**
12. **Erişilebilirlik:** klavye, ekran okuyucu, yüksek ölçek, azaltılmış hareket; zayıf ekran kartında sade görünüm.
13. **Hakkında sayfası:** lisanslar, gizlilik, sorun bildirme.

### Pro için güçlü adaylar

- Renkle arama ve sahneye tek tıkla gitme (hazır)
- Opening, ending ve özet atlama (hazır). Temel atlama ücretsiz kalabilir, çünkü rakipte var; toplu ayar ve elle düzeltme Pro olabilir
- **Sezon şeridini poster olarak dışa aktarma:** paylaşılınca ücretsiz tanıtım olur
- İşaretli anlardan kısa klip ve GIF
- Benzer sahneyi bulma; yazıyla sahne arama (yaklaşık 400 MB yerel model, ticari lisansı ayrıca kontrol edilecek)
- Kurgucular için sahne listesini dışa aktarma

### Şimdilik yapılmayacaklar

Telefon ve TV uygulaması, sunucu, bulut eşitleme, sosyal özellikler. Her biri kullanıcı verisini cihaz dışına çıkarır ve bakımı ağırlaştırır.

## 6. Güvenlik ve gizlilik planı

**Temel ilke: elimizde olmayan veri çalınamaz.** Hesap, sunucu ve izleme olmayacak. Kullanıcı listesi tutmayacağız.

Korunacak bilgiler: klasör yolları, izleme geçmişi, işaretler ve analiz sırasında üretilen **küçük resimler**. En hassası küçük resimler; bugün diskte şifresiz duruyor.

| Tehdit | Önlem |
|---|---|
| Tuzaklı video veya altyazı | Güncel ffmpeg, yalnızca yerel dosya izni, kısıtlı ayrı süreç, süre ve bellek sınırı, açık çıktıkça hızlı güncelleme |
| Uygulamanın değiştirilmesi | Electron kilitleri (fuse), dosya bütünlüğü denetimi, imzalı paket |
| Sahte güncelleme | Güncellemeyi Store üzerinden verme; site sürümünde imza denetimi |
| Diskin veya yedeğin başkasının eline geçmesi | Geçmiş ve küçük resimleri Windows hesabına bağlı anahtarla şifreleme |
| Aynı bilgisayarı kullanan kişi | İsteğe bağlı parola kilidi, gizli oturum, geçmişi silme |
| Sorun bildiriminde bilgi sızması | Otomatik gönderim yok; kullanıcı metni görüp kendisi gönderir, dosya yolları çıkarılır |
| Ödeme bilgisi | Kart bilgisi bize hiç gelmez; Store veya Paddle işler |
| Lisansın kırılması | İmzalı çevrimdışı lisans; uygulamanın içinde gizli anahtar bulunmaz |
| Bizim hesapların çalınması | Store, kod deposu ve alan adında iki adımlı doğrulama; imza anahtarı koda ve sohbete yazılmaz **[senin işin]** |
| Kullandığımız paketlerin ele geçirilmesi | Az paket, sabitlenmiş sürüm, her yayında açık taraması |

**Dürüst sınır:** Hiçbir uygulama "asla çalınmaz" sözü veremez. Bilgisayarda kullanıcının yetkisiyle çalışan bir virüs, şifreli kayıtları da okuyabilir. Tanıtımda da yalnızca doğrulanabilir şeyler söylenecek: "Videoların ve geçmişin bilgisayarından çıkmaz."

Yayından önce bağımsız bir uzmana güvenlik incelemesi yaptırmak iyi olur; benim kontrolüm bunun yerini tutmaz.

## 7. Hata kontrol planı

Otomatik testler `npm test` ile çalışıyor (34 test). Yayın kuralı: **aşağıdakilerden biri kalırsa sürüm çıkmaz.**

1. **Otomatik testler:** dosya adı tanıma, altyazı okuma, tekrar bulma, kayıt ve yedek. Her değişiklikte çalışır.
2. **Format tablosu:** görüntü, ses ve altyazı türlerinin birleşimleri; her birinde görüntü **ve ses** gerçekten ölçülür.
3. **Bozuk dosya testi:** yarım inmiş, boş, rastgele bozulmuş, yanlış uzantılı video ve altyazılar. Çökme ve takılma sıfır olmalı.
4. **Kayıt kaybı testi:** yazma sırasında uygulamayı kapatma, disk dolu, dosya kilitli, eski sürümden geçiş.
5. **Tekrar bulma doğruluğu:** en az 20 farklı dizide elle işaretlenmiş sınırlarla karşılaştırma. **Hikâyeden sahne atlamak, opening'i kaçırmaktan kötüdür;** şüphede atlamayacak. Şimdiye dek yalnızca 6 bölümde sınandı.
6. **Büyük arşiv ve uzun kullanım:** gerçek analiz verisiyle 500 ve 2000 bölüm; 8 saat açık kalma, bellek artışı.
7. **Farklı bilgisayarlar:** Windows 10 ve 11; Intel, AMD, NVIDIA; 8 GB bellek; %100-200 ölçek; iki ekran; Türkçe karakterli kullanıcı adı; ağ ve harici disk.
8. **Kurulum döngüsü:** kur, güncelle, kaldır; kayıtların korunması ya da istenirse tamamen silinmesi.
9. **Güvenlik kontrolleri:** ağ trafiği dinlenerek hiç bağlantı olmadığının kanıtı, kilitlerin açık olduğu, açık taraması.
10. **İnsan denemesi:** uygulamayı hiç görmemiş 5 kişi yardımsız kurup bölüm açabilmeli.

## 8. Nerede yayınlanır?

| Yer | Maliyet | Artısı | Eksisi |
|---|---|---|---|
| **Microsoft Store (öneri)** | Kayıt ücretsiz; kendi ödeme sistemiyle kesinti yok, Microsoft'unkiyle %15 | MSIX paketini Microsoft ücretsiz imzalar, Windows uyarısı çıkmaz, güncelleme hazır | İnceleme ve gizlilik metni şart |
| Kendi siten + Paddle | Satış başına %5 + 50 sent | Vergi ve kartı Paddle yürütür; Türkiye desteklenmeyen ülkeler listesinde değil | İmza sertifikası yılda 150-300 dolar; ilk dönem Windows uyarısı sürebilir |
| Steam | Ürün başına 100 dolar | Büyük kitle | Oyun dışı yalnızca belirli türler. Medya kütüphanesi listede yok, "Audio/Video Production" var; ancak kurgucu sürümü uyabilir |
| itch.io, GitHub | Ücretsiz sürüm için uygun | Deneme sürümüne kolay | Satış kitlesi zayıf |

Azure'un ucuz imza hizmeti bireylerde yalnızca ABD ve Kanada'ya açık; Türkiye'den bireysel olarak kullanılamıyor. Bu da Store'u öne çıkarıyor.

### Ücretli ve ücretsiz seçenekler

| Model | Görüş |
|---|---|
| **Ücretsiz temel + Pro tek ödeme (14,99 dolar)** | **Öneri.** Rakip fiyatlarına yakın; insanlar önce görüp güvenebilir |
| Yalnızca ücretli, 14 gün deneme | Basit, ama bilinmeyen marka için zor |
| Abonelik | Sunucu gideri yok, savunması zor; kitlesi zaten Plex fiyatından şikâyetçi |
| Reklam | Hayır. Gizlilik sözünü bozar |
| Tamamen ücretsiz ve açık kaynak + bağış | Güven ve ün getirir, gelir belirsiz |

Gelir tahmini yazmıyorum; elimde dayanak yok. İlk gerçek veri denemeden gelecek.

## 9. Hukuk ve vergi

- **Vergi:** Mobil uygulama istisnası (GVK mükerrer 20/B) masaüstü programlarını kapsamıyor görünüyor. Bilgisayar oyunu satışına verilen özelgeler geliri **ticari kazanç** saymış. Yurt içine de satılan uygulamalarda hizmet ihracı indirimi reddedilmiş. İlk satıştan **önce** mali müşavirle görüş; genç girişimci desteğini de sor **[senin işin]**.
- **ffmpeg:** LGPL yapısı, kaynak kodu sunma, Hakkında sayfasında belirtme.
- **Video patentleri:** H.264, HEVC ve Dolby sesleri için ücretli üründe lisans sorusu var. Avukata sorulacak; mümkünse Windows'un kendi çözücüsü kullanılacak **[senin işin]**.
- **Ad:** "Şerit/Serit" için marka araştırması. Yurt dışında "ş" yazılamadığından farklı bir ad gerekebilir **[senin işin]**.
- **Metinler:** gizlilik metni (KVKK ve GDPR), kullanım koşulları, iade kuralı.

## 10. Aşamalar

Her aşama bir öncekinin çıkış şartı sağlanmadan başlamaz.

**Aşama 0: Güvenli zemin.** Sürüm takibi (git), bugünkü hâlin yedeği, ayrı ticari kopya, test düzeni.
*Çıkış: tek komutla testler çalışıyor, eski hâle dönülebiliyor.*

**Aşama 1: Kayıp ve güvenlik.** 3. bölümdeki 1 ve 4-9 numaralı sorunlar; şifreleme.
*Çıkış: bozuk kayıt, bozuk dosya ve güvenlik testleri geçiyor.*

**Aşama 2: Her şeyi oynatma.** Ses ve format sorunu, ses dili, altyazılar. Önce iki yol küçük denemeyle karşılaştırılacak: mpv motorunu gömmek ya da yalnızca eksik sesi ffmpeg ile çevirmek.
*Çıkış: format tablosu tamam, hiçbir video sessizce bozulmuyor.*

**Aşama 3: Olmazsa olmazlar.** 5. bölümdeki kalan liste, İngilizce, ilk açılış.
*Çıkış: 5 kişi yardımsız kullanabiliyor.*

**Aşama 4: Küçük deneme.** 20-30 kişi, ücretsiz sürüm **[senin işin: kişileri bulmak]**.
*Karar noktası: iki hafta sonra en az üçte biri hâlâ kullanıyor ve en az 5 kişi "bu fiyata alırım" diyorsa devam. Değilse kurgucu kitlesi denenir ya da ücretsiz bırakılır. Bu eşikler benim önerim.*

**Aşama 5: Satışa hazırlık.** Pro ayrımı, Store paketi, mağaza sayfası, telifsiz videoyla tanıtım, hukuk metinleri, Store hesabı ve mali müşavir **[senin işin]**.
*Çıkış: 7. bölümdeki on kontrolün hepsi geçti.*

**Aşama 6: Yayın.** Önce ücretsiz sürüm, sorun çıkmazsa Pro. Ardından kendi siten ve kurgucu sürümü değerlendirilir.

**Aşama 7: Bakım.** ffmpeg ve Electron güvenlik güncellemeleri, destek, aylık küçük sürüm. Satıştan sonra bu iş hiç bitmez.

### Para harcanacak ilk yer

Aşama 4'e kadar **zorunlu yazılım gideri görmüyorum.** Sonrasında mali müşavir ve avukat, istersen alan adı; site satışı seçilirse imza sertifikası.

## 11. Senden beklenen kararlar

1. İlk hedef kitle: dizi ve anime arşivi olanlar (önerim) mı, kurgucular mı?
2. Aşama 4 için 20-30 deneme kişisi; önce 5 kişiyle başlamak yeterli.
3. Yurt dışında kullanılacak ad (Aşama 5'e kadar bekleyebilir).

## Kaynaklar

- Store: [şirket kaydı ve ödeme](https://blogs.windows.com/windowsdeveloper/2026/05/07/publish-to-microsoft-store-as-a-company-now-with-free-registration-and-faster-onboarding/), [bireysel kayıt](https://learn.microsoft.com/en-us/windows/apps/publish/whats-new-individual-developer), [kesinti oranı](https://learn.microsoft.com/en-us/windows/apps/publish/get-started), [kurallar](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies), [imzalama](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options)
- Satış: [Paddle fiyat](https://www.paddle.com/pricing), [Paddle ülkeler](https://www.paddle.com/help/start/intro-to-paddle/which-countries-are-supported-by-paddle), [Steam](https://partner.steamgames.com/steamdirect)
- Rakipler: [Plex](https://www.plex.tv/blog/new-lifetime-plex-pass-pricing/), [MyStash](https://mystashlabs.com/plex-alternative), [Haven](https://tfmstyle.com/apps/tfmstyle-haven), [Kinohaven](https://kinohaven.app/), [CineMatrix](https://apps.microsoft.com/detail/9p7ltwnh19zb?gl=US&hl=en-US), [Media House](https://mediahouseapp.uk/), [Navarre](https://navarre.tv/), [Infuse](https://community.firecore.com/t/pricing-discrepency-is-costing-firecore-sales/59611.md), [Jumper](https://getjumper.io/solutions/private-offline-footage-search), [Canopy](https://filmmaking.news/articles/hedge-canopy-hits-early-access-at-179-searches-footage-on-unplugged-drives), [kurgucu araçları karşılaştırması](https://clipcatalogpro.com/best-privacy-first-video-management-software-for-local-storage) (rakip ClipCatalog'un yazısı)
- Talep: [Jellyfin anime isteği](https://features.jellyfin.org/posts/754/content-type-anime)
- ffmpeg: [güvenlik](https://ffmpeg.org/security.html), [lisans](https://ffmpeg.org/legal.html); Electron: [kilitler](https://www.electronjs.org/docs/latest/tutorial/fuses)
- Vergi: [GİB rehberi 2025](https://cdn.gib.gov.tr/api/gibportal-file/file/getFileResources?objectKey=arsiv%2Fonceki-dokumanlar%2F2025_sosyal_icerik.pdf), [masaüstü program ve 20/B](https://www.muhasebetr.com/yazarlarimiz/rahmikocaturk/003/), [Steam ve mağaza özelgeleri](https://sahintuhan.co/tr/blog/app-store-google-play-steam-gelir-vergisi/)
