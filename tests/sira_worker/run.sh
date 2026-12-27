#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
node --no-warnings tests/sira_worker/test.mjs
# Aynı testler Faz 1 göçleri (goc-patron, goc-olay) uygulanmamış veritabanında da geçmeli.
SIRA_GOCSUZ=1 node --no-warnings tests/sira_worker/test.mjs
node --no-warnings tests/sira_worker/patron.mjs
# Faz 3: patron bildirimi (cihaz/ayar uçları, içeriksiz FCM, gece, RANDIMAN, HAT_DURDU, cron ayrımı).
node --no-warnings tests/sira_worker/patron_bildirim.mjs
# T3a: goc-olay-kod.sql (olay CHECK genişler; satırlar ve kimlikler korunur).
node --no-warnings tests/sira_worker/goc_olay_kod.mjs
# T3a: teslim ve tahsilat, üretici, cari (goc-cari.sql), ters kayıt, tarife altı, teslimi geri alma.
node --no-warnings tests/sira_worker/cari.mjs
# T3a kabul kanıtı: gerçek şifrelemeyle yazılan kayıtlardan sonra D1 dökümünde tutar, isim ya da not düz geçmez.
node --no-warnings tests/sira_worker/cari_dokum.mjs
# T4a: kasa defteri, masraf, gün sonu kapanışı (goc-kasa.sql); teslim / tahsilat / ters kayıt / geri almayla bağ.
node --no-warnings tests/sira_worker/kasa.mjs
# T4a kabul kanıtı: gerçek şifrelemeyle yazılan kasa ve kapanıştan sonra D1 dökümünde tutar, kategori ya da not düz geçmez.
node --no-warnings tests/sira_worker/kasa_dokum.mjs
# T8: kantar tartımı (goc-kantar.sql, kantar_acik, brüt/ara/dara, parçalı araç, KILO_DEGISTI ayrımı, 24 saat temizliği).
node --no-warnings tests/sira_worker/kantar.mjs
# T8 kabul kanıtı: gerçek plaka şifrelemeyle yazılan kayıtlardan sonra D1 dökümünde plaka ve telefon düz geçmez.
node --no-warnings tests/sira_worker/kantar_dokum.mjs
# T11: goc-sms.sql (yaghane SMS ayarları, sms_kuyruk, olay SMS_DURDU) ve otomatik SMS sunucu testleri.
node --no-warnings tests/sira_worker/goc_sms.mjs
node --no-warnings tests/sira_worker/sms.mjs
# T13: makine ve bakım takibi (göç, sayaç hesabı, duraklama, kasa bağlama/iptal, günde 1 BAKIM_UYARI + ARIZA_KAYDI).
node --no-warnings tests/sira_worker/bakim.mjs
node --no-warnings tests/sira_worker/bakim_dokum.mjs
# T5: yağ deposu, ambalaj ve pirina takibi (sıralı göç, otomatik teslim/geri alma, günde 1 STOK_UYARI, D1 gizlilik dökümü).
node --no-warnings tests/sira_worker/goc_stok.mjs
node --no-warnings tests/sira_worker/stok.mjs
node --no-warnings tests/sira_worker/stok_dokum.mjs
# T9: dönem raporları (/rapor ayar alanları, /kasa?bas=&son=, /depo?bas=&son=&sonra=, /pirina?bas=&son=, 05:00/özel sınır).
node --no-warnings tests/sira_worker/rapor.mjs
# YD1: yönetim yetkisi (goc-yetki.sql, yonetim_patron; kısıtlı uçlar/alanlar, günlük iş açık, kendi şifresi serbest).
node --no-warnings tests/sira_worker/yetki.mjs
# YD2: üretici telefonu — onaysız istek/D1 temiz; onaylıda yalnız şifreli; silmede eski şifreli metin kalmaz.
node --no-warnings tests/sira_worker/telefon_dokum.mjs
# YD3: üç istasyon (goc-istasyon.sql, havuz/göz, çift okutma, geri al, istasyon SMS'leri, rakamsız SIKIM_BITTI, göçsüz şema).
node --no-warnings tests/sira_worker/istasyon.mjs
# YD9: uzaktan destek (goc-destek.sql; hata ucu, /gun sürümü, konsol, patron izni, gizli destek kullanıcısı, C7/C8, D1 dökümü).
node --no-warnings tests/sira_worker/destek.mjs
# YD9.1: destek ekranı (/gun destek_ekrani, ayar önce → sonra), konsol 30 gün hatırla, anahtar parmak izi, bütün cihazlardan çık.
node --no-warnings tests/sira_worker/destek_ekrani.mjs
# YD11: cihaz kurulumu, davetle eşleşme (S1), varsayılan ret rol kapısı (S3), iptal 401 CIHAZ_IPTAL (S2), 60 gün temizliği, kurtarma kartı, K7.
node --no-warnings tests/sira_worker/cihaz.mjs
# YD12: mal kabul akışı (goc-kabul.sql, sıra adaleti, dökme/parçalı, box darası, isimli KAYIT_ALINDI SMS, köprü, D1 dökümü, rol/cihaz/destek izinleri).
node --no-warnings tests/sira_worker/kabul.mjs
# YD14: kayıtlı araçlar, fark tartımı, göç, yetki tablosu ve D1 gizlilik dökümü.
node --no-warnings tests/sira_worker/arac.mjs
node --no-warnings tests/sira_worker/arac_dokum.mjs
# YD15: iz kaydı, personel kartları, ortak cihaz nöbeti, 10 dk düzeltme ve D1 gizlilik dökümü.
node --no-warnings tests/sira_worker/iz.mjs
node --no-warnings tests/sira_worker/iz_dokum.mjs
# YD16: yağcı istasyonu, sira_dolum göçü, kırılım/fark, 10 dk dolum düzeltme, litreli SMS, fiyat gizleme ve D1 dökümü.
node --no-warnings tests/sira_worker/dolum.mjs
# YD17: pilot öncesi düzeltmeler (M1 kilo düzeltmesi + cari düzeltme satırı + şifreli sebep, goc-duzeltme-sebep.sql;
# M2 hat_bos / 409 HAT_DOLU, goc-durakla-2.sql durak_ms, geri almada sıfırlama, tahmin ve makine saati).
node --no-warnings tests/sira_worker/yd17.mjs
# YD17.1: kullanılabilirlik düzeltmeleri (K1 goc-kasa-acilis, K8d goc-stok-2, K10b /gun sorgu ölçümü).
node --no-warnings tests/sira_worker/yd17_1.mjs
# YD17.3: H6 çiftçi bulma (yağhane adı esnek eşleşme, dökme kilo, ortak 404 güvenlik kuralı ve IP sınırı).
node --no-warnings tests/sira_worker/yd17_3.mjs
# YD17.4: patronun güvenini sarsan rakamlar ve patron ekranı (P1..P7).
node --no-warnings tests/sira_worker/yd17_4.mjs
# YD18 (D6): arıza kodu kataloğu, sunucu hata eşlemesi, L-kodları (D1 sınır) ve kota_sayac.
node --no-warnings tests/sira_worker/hata_kodlari.mjs
# YD18 (D3): destek talepleri ve goc-destek-talep.sql.
node --no-warnings tests/sira_worker/destek_talep.mjs
# YD18 (D4): Telegram bildirimleri (secret yokken sessiz geçiş, hız sınırı, sıfır kişisel veri).
node --no-warnings tests/sira_worker/telegram.mjs
# YD18 (D5): destek konsolu (talepler, cevap/durum, kota ve en sık arıza kodları).
node --no-warnings tests/sira_worker/destek_konsol_yd18.mjs
# YD18.1 (S1–S5): sorgu yükü, veri_surum/304, hazır işareti, UNION/özet kıyas ve kendini düzelten kontrol.
node --no-warnings tests/sira_worker/sorgu_yuku.mjs
# YD19 (Ç2): çevrimdışı kayıt — kayıt anına göre adil yer (yalnız bekleyenler), 48 saat, yedek kod havuzu (20/cihaz, 24 saat, iptal).
node --no-warnings tests/sira_worker/yd19.mjs
# YD19 (Ç3): çevrimdışı para — tahsilat/masraf/teslim kayıt anında ve kayıt anının kasa gününde; GUN_KAPANDI; bugune.
node --no-warnings tests/sira_worker/yd19_para.mjs
# YD19.3: işlenen, yağ ve randıman bitiş gününe (yaghaneGunu(bitis)); gelen geliş gününde; /gun, kokpit, rapor, sezon, EXPLAIN.
node --no-warnings tests/sira_worker/yd19_3.mjs
# YD19.4 (A): şifreli ad ömrü (teslim+24 s, iptal 24 s, bekleyen 7 gün; maske/bul_*/plaka 24 s; teslim sütunsuz eski kural), okunan satır ölçümü.
node --no-warnings tests/sira_worker/temizlik_ad.mjs
# YD19.4 (B2): /rapor isteğe bağlı darasiz_sayi / darasiz_gunler (yalnız sayı; gün alanları değişmez; göçsüzde yok).
node --no-warnings tests/sira_worker/yd19_4.mjs
# YD22 (2): isim bekleyen dökme araçta brüt düzeltme (/kabul/:id/brut; WHERE koşulları, 409, tekSefer, cihaz izinleri, göçsüz).
node --no-warnings tests/sira_worker/yd22.mjs
# YD29: "TV'de adı görünmesin" (/sira/:id/ekran-ad, yeni müşteride ad_gizli; goc-ad-gizli.sql, göçsüz, cihaz izinleri).
node --no-warnings tests/sira_worker/yd29.mjs
# YD39: eşzamanlı soğuk isteklerde tank toplamı, goc-iz-2.sql ("Kim ne yaptı" tam), silinen kullanıcı adı, çevrimdışı teslimde stok.
node --no-warnings tests/sira_worker/yd39.mjs
node --no-warnings tests/sira_worker/sema_paylasim.mjs
node --no-warnings tests/sira_worker/yd41.mjs

node --no-warnings tests/sira_worker/yd49_bidon.mjs
node --no-warnings tests/sira_worker/sifirla.mjs
node --no-warnings tests/sira_worker/iptal_cihaz.mjs
# YD65: makine göz ayarı ve aktif sıra-göz ataması (göç yok/var, kapalı/açık, çakışma, op_id, başka fabrika, geri al).
node --no-warnings tests/sira_worker/goz.mjs
