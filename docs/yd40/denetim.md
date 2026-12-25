# YD40 yerel denetim kaydı

Başlangıç `475fbcf` (YD39, zs-85), çalışma dalı `work/yd40-ofis`, sonuç YD40 (zs-86). [Kullanım notu](../yd40-ofis.md) ve [ekran karşılaştırmaları](README.md).

## İş kalemleri

| Kalem | Durum | Denetim kapsamı |
| --- | --- | --- |
| A | [TEST EDİLDİ] | Eski panel, yeni panel ve saha aynı başlatma yolunu kullanıyor. Arama ve filtre onay sayısını etkilemiyor. Çift dokunma, bayat liste kilidi, başlatma sırasında değişen liste, 409, taşıma ve geri alma denendi. Bitişten sonra yaklaşık 10 saniye geri alma sunuluyor. Para, yağ, dolum, ambalaj, stok, teslim ve daha sonra başlayan işlerin korunması için Worker denetimleri var. |
| B | [TEST EDİLDİ] | Normal ve kompakt görünüm, kişisel veri içermeyen yerel tercih, 1366×768 ekran, uzun şifreli örnek isim, Türkçe arama, temizleme, plaka ve kod, süzgeçler ve sayıları, yenilemede kaydırma konumu. Tümü aktif işleri kapsıyor. Ödeme bilgisi doğrulanamadığında sayı yerine çizgi gösteriliyor. |
| C | [KISMEN TAMAMLANDI] | Başlık ve üst araçlar sadeleştirildi, teslim özetleri daraltılabiliyor. Sıra, form ve bildirimlerde dokunma hedefleri büyütüldü. Yedi boyutta sayfa genişliği ölçüldü. Fiziksel telefon klavyesi ve tüm alt ekranlardaki her hedefin 44 piksel olması doğrulanmadı. |
| D | [TEST EDİLDİ] | Masaüstünde iki sütun, mobilde açılır özet. Kasa, çuval, dökme, net kilo, brüt ve dara uyuşmazlığı, ücret tahmini, eksik fiyat, sıra dışı miktar, aynı ad uyarısı, formun yenileme ve hatada korunması, çift gönderim. Hak yağı oranı gösteriliyor, gerçek miktar çıktı kaydıyla hesaplanıyor. |
| E | [TEST EDİLDİ] | Teslim, fiş ve diğer işlemler ayrıldı. Kasa, veresiye, kısmi ödeme, yetkisiz geri alma, okuma hatası, tekrarlanan ödeme, stok ve aynı milisaniyede teslim çakışması. Kasa kapalıyken sonradan geri alma ayrıca denetlendi. |
| F | [KISMEN TAMAMLANDI] | Tablo başlığı, rakamlar, işlem renkleri ve simgeleri, odak halkası, erişilebilir adlar, onayda ilk odağın Vazgeç olması, boş ve yüklenemeyen veri ayrımı. Tam WCAG AA incelemesi ve ekran okuyucu denemesi yok. |
| G | [TEST EDİLDİ] | F2, yardım ve Esc, beş bölüm kısayolu ve yazarken kısayolların işlem yapmaması sınandı. Tarayıcının F3, F4, F6, F7 ve F8 tuşlarına müdahale edilmiyor. İşletim sistemi veya farklı klavye düzeni Alt + Shift tuşlarını yakalayabilir. |

## Yirmi operasyon senaryosu

Tarayıcı akışları geçici yerel fabrikayı, Worker testleri bellekteki SQLite veritabanını kullanır. Aynı anda işlem denemelerinde ikinci yazım, ilk okuma ile yazma arasına yerleştirildi. Bu yöntem zamanlamayı tekrarlanabilir kılar. İki fiziksel cihaz kullanılmadı. Aşağıdaki kontroller ayrı testler üzerinden değerlendirildi.

| No | Durum | Senaryo ve kanıt |
| --- | --- | --- |
| 1 | [TEST EDİLDİ] | Tartım ve giriş. Kantar ve mal kabul testlerinde brüt, dara, net, sıra ve kayıtlar. |
| 2 | [TEST EDİLDİ] | Başlatma ve bitiş. yd40_islem.mjs içinde liste ve Worker durumları. |
| 3 | [TEST EDİLDİ] | Yağ girişi. İkinci personel 96 litre girince eski geri alma uygulamayı değiştirmiyor. |
| 4 | [TEST EDİLDİ] | Nakit tahsilat ve teslim. Ana E2E, kasa ve YD17 Worker içinde para ve cari bağlantısı. |
| 5 | [TEST EDİLDİ] | Kart tahsilatı. YD17 içinde şifreli hareketin çözümü ve kasa satırının tekliği. |
| 6 | [TEST EDİLDİ] | Kısmi ödeme. 2.400 TL sıkım, 1.200,55 TL kart, kalan 1.199,45 TL. |
| 7 | [TEST EDİLDİ] | Veresiye kaydı ve kalan borç. Ana E2E, YD32 ve YD17. |
| 8 | [TEST EDİLDİ] | Hak yağı. Ücret hesabı ve depo, emanet, ambalaj hareketleri ayrı web ve stok testlerinde. |
| 9 | [TEST EDİLDİ] | Yanlış sırada başlatma. Aramalı onay iptal edilince sıfır istek. |
| 10 | [TEST EDİLDİ] | Yanlış bitişten hızlı dönüş. Yağsız kayıt yeniden işleniyor. |
| 11 | [TEST EDİLDİ] | Diğer personel sırayı değiştiriyor. Değişen komşu ve onay açıkken kaybolan satır reddedildi. |
| 12 | [TEST EDİLDİ] | İki teslim. Cari ve stok testlerinde kaybeden işlem için sıfır ek hareket. |
| 13 | [TEST EDİLDİ] | Bağlantı kesilince kayıt ve tahsilat kuyruğu, bekleyen varken çıkış engeli. YD19. |
| 14 | [TEST EDİLDİ] | YD19 eşitleme, geçici numara eşlemesi ve YD17 başlangıç kimliği denetimi. |
| 15 | [TEST EDİLDİ] | YD19 işletme günü ve kapanmış kasa, YD19.3 gün hesabı. |
| 16 | [TEST EDİLDİ] | Dünden kalan işin bugünkü teslimi ve raporu. YD19.3 ve YD38. |
| 17 | [TEST EDİLDİ] | YD24 aynı isim uyarısı. Sıra numarası ve kodla seçim. |
| 18 | [TEST EDİLDİ] | YD24 yüksek kilo uyarısında ilk basışta kayıt yok. |
| 19 | [TEST EDİLDİ] | Uzun Türkçe örnek ad ve Türkçe arama, YD34 isim sınırı. |
| 20 | [TEST EDİLDİ] | Ödemeden sonra bitişi geri alma ve yetkisiz teslim geri alma engeli, YD17 ve cari. |

## Değişikliklerin kapsamı

- `cloud/zeytin-sira/src/api.mjs` sıra, bitiş, taşıma, geri alma, ödeme ve teslim koşullarını denetliyor. `stok.mjs` yalnız kendi teslim işleminin stok ve ambalaj satırlarını üretiyor.
- `web/sira/yaghane/js/ofis.js` liste, işlem, bildirim, güncelleme ve form akışlarını yönetiyor. `saha.js` ve `gosterge.js` aynı işlem yollarını çağırıyor. `cihazPanel.js` cihaz iptal onayını yenilemede koruyor.
- `panel.js`, `panel-menu.js` ve `ortak.js` arama, süzgeç, kısayol ve sayı/saat gösterimini yönetiyor. `musteri.js`, `v6Gunluk.js` ve `kasa.js` tartım, önizleme, teslim ve tahsilatı denetliyor.
- `web/sira/stil.css` ve `web/sira/yaghane/v6.css` ofis kapsamındaki görünümü düzenliyor. Eski HTML gövdesi korundu. Yeni araçlar mevcut JS modüllerinde oluşturuluyor. `sw.js` ile `js/surum.js` aynı önbellek sürümünde.
- `tests/sira_web`, `tests/sira_worker`, `tests/sira_e2e` içinde sürüm, etiket, görünüm ve işlem koşullarına ait kontroller güncellendi. Yeni senaryolar YD40, YD17, cari ve stok testlerine eklendi. `docs/yaghane-mimari.md` veri akışını kaydediyor.

## Yayın öncesi

Önce Worker, ardından web dosyaları birlikte doğrulanmalı. Yeni koşul alanları eski API çağrılarını bozmamak için isteğe bağlı. Eski istemcilerin bitiş zamanı göndermeyen açık dolum geri alma işlemi önceki sözleşmeye göre yağ ve dolumu silebilir. Tüm istasyonların yenilendiği kontrol edilmeli. Üretim verisi kullanmadan, çevrimdışı bekleyenler varken eski sekmeden zs-86 sürümüne geçiş, farklı yetkiler ve iki gerçek cihazla tekrarlanmalı. Yerel testler Cloudflare D1 ve fiziksel yazıcı doğrulamasının yerini tutmuyor. Veritabanı göçü veya Android bağımlılık değişikliği yok.

## Tekrar çalıştırma ve sınırlar

- Web ve Worker kontrolleri için ayrı ayrı `bash tests/sira_web/run.sh` ve `bash tests/sira_worker/run.sh` çalıştırılır.
- Yerel Chromium ve Playwright yolları `CHROME_YOLU` ve `PLAYWRIGHT_YOLU` ile belirtilir. `bash tests/sira_e2e/run.sh` dizisinin sonunda üç YD40 denetimi vardır. Bunlar ayrı ayrı da çalışır. Ekran çıktıları için `SIRA_EKRAN` kullanılabilir.
- Ölçüm betiği normal regresyon dizisinden ayrıdır. `YD40_KOK` aynı koşullarda çalıştırılacak yerel kaynak ağacını seçer. Ölçümlerde hizmet çalışanı kapalıdır. Çevrimdışı davranış ayrı YD19 testinde sınanır.
- Teslim ve kasa hareketleri tek batch içindedir. Önceden var olan “Yalnız kaydet” çok satırlı akışında satırlar ayrı isteklerdir. Kesintiden sonra yeniden tahsilattan önce kayıtlar kontrol edilmelidir. İşlem kimliği aynı isteğin yeniden uygulanmasını önler. Tüm grubun tek seferde tamamlanmasını garanti etmez.
- Android ve diğer modüllerde sonuç alınamayan host dizileri `assistant`, `assistant_answers`, `current_prices`, `league_names`, `meydan_redesign`, `ortak_dongu`, `release`, `security`, `turkish_text`, `web_pairing`. Üç PostgreSQL dizisi için psql eksik. Diğerlerinde Java derlemesi ve kaynak denetimleri başarısız. Bu alanlar YD40 kapsamında değiştirilmedi. `reports` çalıştırılabilir test bulunmadığı için atlandı.

## Sonuçların sayımı

| Alan | Geçen doğrulama |
|---|---:|
| Worker, 48 sonuç | 5366 |
| Web, 52 sonuç | 6014 |
| İlk 17 Chromium akışı | 692 |
| YD18.2, 22, 23, 24, 25/27, 26, 32 ve YD40 işlem akışı | 154 |
| Toplam | 12226 |

Aynı testin eski ve yeni turları bir kez sayıldı. Geniş tarayıcı akışının 277 doğrulaması içinde stok ve bakım yapılandırmasına bağlı dört alt adım atlandı. YD38 ayrı bir stok denetimi yaptı. Tarayıcının giriş öncesi beklenen 401 kayıtları görüldü. Sayı üretmeyen YD40 görünüm ve etkileşim denetimleri, performans turları ve host sonuçları toplama eklenmedi.

İlk geniş akışta 182 doğrulama sonrası Başlat zaman aşımı vardı. Liste güncelliğinin koruma süresi dolunca düğmeler kilitleniyordu. Okuma ve güncelleme sırası, bayat veri, kullanıcı girişi ve açık onay ayrı sınandı. Eski form düzenine bağlı kontroller iki sütundaki gerçek konumu, alan sırasını ve canlı özeti denetleyecek şekilde güncellendi. Testlerde ikinci tıklama koruması kaldırılmadı. Eski 15 saniyelik Yağı yaz bağlantısı korunurken geri alma eylemi 10 saniyede kalkıyor.
