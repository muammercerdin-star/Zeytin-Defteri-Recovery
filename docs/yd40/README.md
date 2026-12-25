# YD40 görsel denetimi

Yerel deneme fabrikası ve örnek kayıtlar kullanıldı. Görüntülerdeki tutarlar tahminidir.

Ekran görüntüleri depoya konmadı; `tests/sira_e2e/yd40.mjs` yeniden üretir (`SIRA_EKRAN`).

Ölçüm sayfanın yeniden yüklenmesinden son satırın görünmesine kadar geçen süreyi kapsar. Termux üzerindeki Chromium, yerel sunucu ve örnek yanıt kullanıldı. İlk karşılaştırmada kantar ve kasa açık, büyük düğmeler kapalıydı. Süre ölçülürken normal görünüm kullanıldı. Satır sayısı karşılaştırmasında YD40 kompakt görünüme geçirildi.

| Müşteri | YD39 | YD40 ikinci tur |
| --- | ---: | ---: |
| 10 | 6.278 ms | 5.322 ms |
| 100 | 5.502 ms | 5.023 ms |
| 500 | 5.915 ms | 8.384 ms |

500 satır ilk YD40 turunda 6.020 ms sürdü. Bu tekil ölçümler cihaz yüküne duyarlıdır. 500 kayıtta hızlanma doğrulanmadı. 1366×768 görünür tam satır sayısı 5’ten 10’a çıktı.

Sonra görüntüleri uzun şifreli örnek ismin yer aldığı üçüncü turdan alındı. O turda sırasıyla 23.484, 3.935 ve 14.340 ms ölçüldü. Bu süreler yalnız tablo çizimini ölçmez. Farklı cihaz yükü ve örnek isim nedeniyle ayrı değerlendirildi.

| Pencere | Tam görünen sıra satırı (en çok 10 örnek) |
| --- | ---: |
| 360×800 | 2 |
| 390×844 | 2 |
| 412×915 | 3 |
| 768×1024 | 3 |
| 1024×768 | 6 |
| 1366×768 | 10 |
| 1920×1080 | 10 |

## Son karşılaştırma

İlk tekil sürelerden ayrı olarak aynı Termux Chromium ayarlarında, aynı örnek veriyle ve tek tarayıcıyla her boyut üç kez ölçüldü. Aşağıdaki değerler ortancadır. Süreler milisaniyedir. İlk satır grubunun DOM'a eklenmesi ile bir düğmenin göründüğü ilk kare ayrı ölçüldü. Çizim ilk tr oluşturma çağrısından tablo değişikliğine kadarki yaklaşık JS süresidir. Yenileme sekme görünürlüğü olayıyla tetiklendi. Kullanılan betik `tests/sira_e2e/yd40_olcum.mjs` ve başlangıç ağacı `475fbcf`.

| Sürüm | Kişi | Yükleme | İlk tablo | Kullanılabilir | Çizim | Arama | Temizleme | Filtre | Yenileme | DOM düğümü | JS MiB |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| YD39 | 10 | 2505 | 2571 | 2643 | 46 | 15 | 39 | — | 77 | 1857 | 3,45 |
| YD40 | 10 | 2814 | 2925 | 2998 | 87 | 25 | 46 | 42 | 75 | 1785 | 3,48 |
| YD39 | 100 | 1705 | 1869 | 2052 | 109 | 34 | 259 | — | 277 | 5002 | 3,60 |
| YD40 | 100 | 1800 | 1898 | 2104 | 41 | 33 | 201 | 233 | 250 | 3850 | 3,57 |
| YD39 | 500 | 2045 | 2694 | 3352 | 631 | 80 | 1288 | — | 1164 | 19002 | 4,31 |
| YD40 | 500 | 2381 | 2598 | 3241 | 178 | 83 | 783 | 1086 | 861 | 13050 | 3,98 |

Her iki sürümde açılışta 7, yenileme dahil 8 API isteği ve tüm akışta 5 tablo güncellemesi görüldü. YD40 akışında bir de Bekleyen seçimi var. Tüm kayıtlar beklediğinden bu seçim 500 satırı tekrar çiziyor. Bellek, çöp toplama sonrası JS yığınıdır. Cihazın toplam RAM kullanımı ölçülmedi. 500 kişide çizim ve yenileme hızlandı. Yükleme olayı daha geç geldi, 10 ve 100 kişide ilk kullanılabilir kare gecikti. İlk tur her iki sürümde 10 kişiyle başladı. Bu üç tur, genel bir açılış hızlanması veya gecikmenin tek nedeni hakkında kesin sonuç vermiyor.
