# Şerit

Bölümlerini afişlerle değil, kendi renkleri ve sesleriyle gösteren yerel video kütüphanesi. Seyir'den tamamen ayrıdır; ikisi yan yana durabilir.

## Açma
- `dist\Serit Setup 1.2.0.exe`: kurar, masaüstüne kısayol koyar.
- `dist\Serit-Tasinabilir 1.2.0.exe`: kurulumsuz tek dosya. Adını ve yerini değiştirebilirsin.

Uygulama imzalı olmadığı için Windows uyarı verebilir: **Ek bilgi → Yine de çalıştır**.

Eski sürümlerin üstüne kurulabilir; kayıtlar ilk açılışta şifreli biçime taşınır. Sonrasında 1.0 bu kayıtları okuyamaz. Gezgin'de bir videoya sağ tıklayıp **Birlikte aç** listesinden de seçebilirsin; varsayılan oynatıcın değişmez.

Seyir'den ayrı çalışır, ikisinin izleme kayıtları birbirine karışmaz.

## Masadaki kartlar
Her sıra bir bölüm, her kart yaklaşık 4 saniyedir. Kartın kenarı o anın renkleri, boyu sesin yüksekliğidir. İmleci gezdirince kartlar açılır ve gerçek kareyi gösterir; tıklayınca o andan başlar. Alçı renkli düz kısımlar tekrarlardır.

| Tuş | Masada |
|---|---|
| Fare tekerleği, ↑ ↓ | Bölüm değiştir |
| ← → (Shift ile 1 dk) | Kart kart gez |
| Enter | İzle |

## Tekrarları atlama
Bölümler birbiriyle karşılaştırılır; opening, ending ve önceki bölümün özeti bulunur. İnternet kullanılmaz. En az 2 bölüm gerekir. Atlanınca çıkan **Geri al** ile dönebilirsin; ana ekrandaki anahtarla tamamen kapatabilirsin.

## Renkle ara
Aradığın sahnenin rengini seç: o renkteki kartlar bütün bölümlerde ayakta kalır, gerisi yatar.

## Oynatıcı
Hemen her video sesiyle oynar. Windows'un doğrudan oynatamadığı ses (AC3, DTS, TrueHD) ya da görüntü (Xvid, WMV, MPEG-2) izlerken çevrilir; dosyan değişmez. **Ses** ve **Altyazı** seçimin dizi boyunca hatırlanır. Altyazı menüsünde boyut ve gecikme de var. **Tekrar** menüsünden yanlış bulunan opening ya da ending'i düzeltebilirsin.

| Tuş | İşlev |
|---|---|
| Boşluk | Duraklat (çevredeki sahneler açılır) |
| ← → | 5 sn (Shift ile 30 sn) |
| , . | Kare kare |
| M | Anı işaretle (masada iğne olarak görünür) |
| S | Kareyi `Resimler\Şerit` klasörüne kaydet |
| G | Gece sesi: patlamaları kısar, konuşmayı yükseltir |
| A / C | Ses / altyazı seç |
| N / F / Esc | Sonraki bölüm / tam ekran / çık |

## Bölümler, Klasörler, Ayarlar
- **Bölümler:** izledim işareti, yanlış ad, tür ve bölüm numarasını düzeltme, sezon posterini `Resimler\Şerit` klasörüne kaydetme.
- **Klasörler:** klasörü taşıdıysan **Yeni yerini göster**. Kaldığın yerler ve hazır çözümlemeler korunur; aynı yere taşınan diğer klasörler de bulunur. Harici disk çıkarılınca hiçbir şey silinmez, takılınca geri gelir.
- **Ayarlar:** dil (Türkçe, İngilizce), altyazı boyutu, gizli izleme, parolalı yedek alma ve geri yükleme, geçmişi silme, her şeyi silme, Hakkında.

## Bilmen gerekenler
- Her yeni bölüm bir kez çözümlenir (24 dakikalık bölüm yaklaşık yarım-bir dakika) ve bölüm başına yaklaşık 7 MB yer tutar. Beklemeden izleyebilir, çözümlemeyi duraklatabilirsin. Pildeyken yalnızca baktığın bölüm çözümlenir.
- Geçmişin ve küçük resimler bu Windows hesabına bağlı şifreyle saklanır; başka bilgisayara taşımak için Ayarlar'dan yedek al.
- Çevrilen videoda çok kanallı ses iki kanala iner, 1920 pikselden geniş görüntü küçültülür.
- Süslü ASS altyazıların konumu, rengi ve eğimi gösterilir; dosyaya gömülü yazı tipleri, karaoke ve çizimler gösterilmez.
- Yarım inmiş ya da çok bozuk video oynamayabilir; o zaman varsayılan oynatıcıda açmayı önerir.
- Altyazı çevirisi burada yok, Seyir'de. Seyir'in ürettiği `.tr.srt` dosyalarını Şerit de görür.

## Lisans
Video okuma ve çevirme için FFmpeg (LGPL 3.0) kullanır; ayrıntı `bin\FFMPEG.txt` dosyasında.

## Geliştirme
Testler: `npm test`. `bin` klasöründeki ffmpeg dosyaları sürüm takibinde değildir; kaynağı ve sağlama değeri `bin\FFMPEG.txt` içinde.

Ana klasörde: `npx electron serit` çalıştırır, `npx electron-builder --projectDir serit --win portable nsis` paketler.
