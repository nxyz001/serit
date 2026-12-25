# Şerit

Bölümlerini afişlerle değil, kendi renkleri ve sesleriyle gösteren yerel video kütüphanesi. Seyir'den tamamen ayrıdır; ikisi yan yana durabilir.

## Açma
- `dist\Serit Setup 1.0.0.exe`: kurar, masaüstüne kısayol koyar.
- `dist\Serit-Tasinabilir.exe`: kurulumsuz tek dosya. Adını ve yerini değiştirebilirsin.

Uygulama imzalı olmadığı için Windows uyarı verebilir: **Ek bilgi → Yine de çalıştır**.

İlk açılışta Seyir'deki klasörlerini ve kaldığın yerleri bir kez okur. Seyir'in kayıtlarına hiçbir şey yazmaz; sonrasında ikisinin izleme kayıtları ayrı ilerler.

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
| Tuş | İşlev |
|---|---|
| Boşluk | Duraklat (çevredeki sahneler açılır) |
| ← → | 5 sn (Shift ile 30 sn) |
| , . | Kare kare |
| M | Anı işaretle (masada iğne olarak görünür) |
| S | Kareyi `Resimler\Şerit` klasörüne kaydet |
| G | Gece sesi: patlamaları kısar, konuşmayı yükseltir |
| N / F / Esc | Sonraki bölüm / tam ekran / çık |

## Bilmen gerekenler
- Her yeni bölüm bir kez analiz edilir (24 dakikalık bölüm yaklaşık yarım-bir dakika) ve bölüm başına yaklaşık 7 MB yer tutar.
- Altyazı çevirisi burada yok, Seyir'de. Seyir'in ürettiği `.tr.srt` dosyalarını Şerit de görür.
- Bazı H.265 ve AVI dosyaları içeride oynatılamayabilir; o zaman varsayılan oynatıcıda açmayı önerir.

## Geliştirme
Ana klasörde: `npx electron serit` çalıştırır, `npx electron-builder --projectDir serit --win portable nsis` paketler.
