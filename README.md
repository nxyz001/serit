# Şerit

Bölümlerini afişlerle değil, kendi renkleri ve sesleriyle gösteren yerel video kütüphanesi (Electron, Windows).

> Ayrıntılı Türkçe kullanım notları için [BENI-OKU.md](./BENI-OKU.md) dosyasına da bakabilirsiniz.

## Özellikler

- **Renk ve Ses Şeridi Masası**: Her sıra bir bölüm, her kart yaklaşık 4 saniyedir. Kartın kenarı o anın renklerini, boyu sesin yüksekliğini gösterir; imleci gezdirince gerçek kare açılır, tıklayınca o andan başlar.
- **Tekrarları Otomatik Atlama**: Bölümleri çevrimdışı karşılaştırarak opening, ending ve önceki bölümün özetini bulur. **Geri al** ile dönebilir veya ana ekrandan kapatabilirsiniz.
- **Renkle Arama**: Aradığınız sahnenin rengini seçtiğinizde o renkteki kartlar tüm bölümlerde öne çıkar.
- **Geniş Biçim Destekli Oynatıcı**: Windows'un doğrudan oynatamadığı ses (`AC3`, `DTS`, `TrueHD`) ve görüntü (`Xvid`, `WMV`, `MPEG-2`) biçimlerini izlerken FFmpeg ile çevirir; orijinal dosya değişmez.
- **Ses & Altyazı Seçimi**: Seçimler dizi boyunca hatırlanır; altyazı boyutu/gecikmesi ve temel ASS biçimlendirme desteklenir.
- **Yerel ve Gizli**: Geçmiş ve küçük resimler Windows hesabına bağlı şifreyle saklanır; parolalı yedekleme ve geri yükleme vardır.
- **Klasör Takibi**: Taşınan klasörlerde **Yeni yerini göster** ile kaldığınız yer ve hazır çözümlemeler korunur; harici disk çıkarıldığında veri silinmez.
- **Çoklu Dil**: Türkçe ve İngilizce arayüz desteği.

## Kısayollar

| Tuş | İşlev |
| --- | --- |
| `Boşluk` | Duraklat (çevredeki sahneler açılır) |
| `←` / `→` (`Shift` ile 30 sn) | 5 sn ileri / geri |
| `,` / `.` | Kare kare |
| `M` | Anı işaretle (masada iğne olarak görünür) |
| `S` | Kareyi `Resimler\Şerit` klasörüne kaydet |
| `G` | Gece sesi (patlamaları kısar, konuşmayı yükseltir) |
| `A` / `C` | Ses / altyazı seç |
| `N` / `F` / `Esc` | Sonraki bölüm / tam ekran / çık |

## Geliştirme

```bash
npm test
```

Electron ile çalıştırmak ve paketlemek için (ana proje klasöründe):

```bash
npx electron serit
npx electron-builder --projectDir serit --win portable nsis
```

> **Not:** `bin/` altındaki FFmpeg ikili dosyaları sürüm takibinde değildir. Kaynak ve sağlama bilgileri `bin/FFMPEG.txt` dosyasında yer alır.

## Lisans

Video okuma ve dönüştürme için **FFmpeg (LGPL 3.0)** kullanılır. Ayrıntılar `bin/FFMPEG.txt` dosyasındadır.
