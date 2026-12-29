#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
node --no-warnings tests/sira_web/test.mjs
node --no-warnings tests/sira_web/kantar.mjs
node --no-warnings tests/sira_web/sms.mjs
node --no-warnings tests/sira_web/stok.mjs
node --no-warnings tests/sira_web/rapor.mjs
node --no-warnings tests/sira_web/v6.mjs
# YD1: yönetim yetkisi (kart, salt okunur durum, pasif düğmeler, TV tam ad varsayılanı).
node --no-warnings tests/sira_web/yetki.mjs
node --no-warnings tests/sira_web/v6para.mjs
# YD2: üretici telefonu (onay, şifreli nesne, maske, silme, istemci araması, telefon koruma).
node --no-warnings tests/sira_web/telefon.mjs
# YD7: v6 yönetim (makine, ayarlar, anahtar, kullanıcılar, sistem & kullanım, menü sadeleştirme).
node --no-warnings tests/sira_web/v6yonetim.mjs
# YD3: tek etiket, üç istasyon (okutma çözümü, istasyon seçici varsayılanı Liste, havuz/dolum ekranı, ofis ödeme bekliyor, 58 mm etiket).
node --no-warnings tests/sira_web/istasyon.mjs
# YD9: uzaktan destek (hata temizleme ve bildirimi, boşta kararı ve yenileme, sürüm, destek görünümü, izin kartı, konsol, KVKK).
node --no-warnings tests/sira_web/destek.mjs
# YD9.1: destek ekranı (tarama, işlem satırları, pencere, kapanış), D1/D2 destek görünümü, konsol hatırla ve kart düzeni.
node --no-warnings tests/sira_web/destek_ekrani.mjs
# YD11: cihaz kurulumu, K3+S1 WebCrypto, hoş geldin, rol yönlendirme, S2 iptal güvenliği, K6+S4 kurtarma kartı, K7, K8, zs-40.
node --no-warnings tests/sira_web/cihaz.mjs
# YD12: mal kabul akışı (yer kripto, box darası, bidon uyarısı, isimli SMS + 155/149 sayfa, 58 mm etiket, geldiği yer raporu, zs-41).
node --no-warnings tests/sira_web/kabul.mjs
# YD12.1: kantar istasyon ekranı (K1–K5), S7 menü kilidi (eski/v6/havuz/dolum), S2 kilo soyutlaması, E1/E2/E3 ve zs-42.
node --no-warnings tests/sira_web/kantar_istasyon.mjs
# YD14: kayıtlı araçlar, fark tartımı, D1–D3 düzeltmeleri, ofis kartı ve zs-46.
node --no-warnings tests/sira_web/arac.mjs
# YD15: personel kripto, QR kartı, ortak cihaz nöbeti, 10 dk düzeltme, etiket kuyruğu ve İz kaydı (zs-47).
node --no-warnings tests/sira_web/iz.mjs
# YD16: yağcı istasyonu (Y1–Y5), randıman ekleri, kırılım, litreli SMS eşliği, bidon etiketi, TV çağrısı, ofis ön doldurma, çevrimdışı kuyruk 400/403 hatası (zs-48).
node --no-warnings tests/sira_web/yagci.mjs
# YD17: pilot öncesi düzeltmeler (M1 kilo düzeltmesi formu, cari farkı, sebep; zs-51).
node --no-warnings tests/sira_web/yd17.mjs
# YD17.1: kullanılabilirlik düzeltmeleri (K1–K10; zs-52).
node --no-warnings tests/sira_web/yd17_1.mjs
# YD17.2: metin sadeleştirme, hızlı kazanımlar, önceki rapor düzeltmeleri ve gizlilik metinleri (zs-53).
node --no-warnings tests/sira_web/yd17_2.mjs
# YD17.3: pilot öncesi 7 kritik düzeltme (H1–H7; zs-54).
node --no-warnings tests/sira_web/yd17_3.mjs
# YD17.4: patronun güvenini sarsan rakamlar ve patron ekranı (P1..P7).
node --no-warnings tests/sira_web/yd17_4.mjs
# YD18 (D6): arıza kodu kataloğu, Cloudflare 1027/1102/1xxx tespiti, 5 dk geri çekilme, kodlu bildirim.
node --no-warnings tests/sira_web/hata_kodlari.mjs
# YD18 (D1): Yardım ve destek paneli (durum kartları, teşhis paketi, S7 uyumu).
node --no-warnings tests/sira_web/yardim_panel.mjs
# YD18 (D2): Hazır çözüm kartları (8 kart, anahtar kartı dahil).
node --no-warnings tests/sira_web/cozum_kartlari.mjs
# YD18 (D5): Destek konsolu web yardımcıları ve bölümleri.
node --no-warnings tests/sira_web/destek_konsol_yd18.mjs
# YD18.1 (S1): /gun ETag / 304 önbelleği, istemci tahmin hesabı ve zs-57.
node --no-warnings tests/sira_web/sorgu_yuku.mjs
# YD18.2 (A): Destek merkezi (/destek/) telefon ve geniş ekran düzeni (1100 px / 760 px, kartlar, kaydırma kabı).
node --no-warnings tests/sira_web/yd18_2_konsol.mjs
# YD18.2 (B): Destek oturumunda cihaz kilidi atlama, cihaz işaretlerini koruma ve 304/önbellek güvenliği (zs-58).
node --no-warnings tests/sira_web/yd18_2_cihaz_destek.mjs
# YD18.3 (Ç1'+Ç3): Soğuk çevrimdışı kantar B-101 uyarı kartı, kişisel verisiz zs_cihaz_ayar ve zs-59.
node --no-warnings tests/sira_web/yd18_3_borclar.mjs
# YD19 (Ç1): Çevrimdışı açılış — saklı son /gun (24 saat liste, 7 gün ayar), saklı izle anahtar doğrulama, sw sorgusuz eşleşme, zs-60.
node --no-warnings tests/sira_web/yd19_cevrimdisi.mjs
# YD19 (Ç2): kantar brütü ve yeni müşteri çevrimdışı — üç sonuçlu kuyruk, bağlı dara, geçici numara/fiş, yedek havuzu (20, 24 saat).
node --no-warnings tests/sira_web/yd19_kuyruk.mjs
# YD19 (Ç3): çevrimdışı para — tahsilat/masraf/teslim kuyruğu, op sabit, bugune, saklı cari, gün kapanışı engeli.
node --no-warnings tests/sira_web/yd19_para.mjs
# YD19 (Ç4): kâtip ekranı — çevrimdışı satırı, çakışan kayıt eylemleri, B-104 sayfa notları, İnternet yok kartı, çıkış engeli.
node --no-warnings tests/sira_web/yd19_ekran.mjs
# YD19 sonrası e2e kırılması: yeni teslim açılırken önceki müşterinin formu görünmez, geç biten çizim üste yazmaz.
node --no-warnings tests/sira_web/yd19_cizim.mjs
# YD19.1: çevrimdışıyken tek uyarı (Bağlantı yok bandı satır varken gizli, Başlat/Bitti notu satırda), yerden bağımsız kantar metni, zs-61.
node --no-warnings tests/sira_web/yd19_1_uyari.mjs
# YD19.2: gösterge — devir metni, toplam veresiye, henüz ödenmeyen, teslim bekleyen, sıradaki, uyarı başına düğme, gün grupları, Kayıt yok, zs-62.
node --no-warnings tests/sira_web/yd19_2_gosterge.mjs
# YD19.3: bitiş günü — bugün bitenler, Bitenler tarihi ("22.12 · 09:09", "geliş 20.12"), TV, etiket, okutma, yağcı, saha, çevrimdışı, zs-63.
node --no-warnings tests/sira_web/yd19_3_bitis_gunu.mjs
# YD19.4 (B): para güveni — ödenmeyen/veresiye çift sayım yok, dara notu, dara eksikken teslim kapalı, veri gelmeden Yükleniyor….
node --no-warnings tests/sira_web/yd19_4_para.mjs
# YD19.4 (C): yazı ve görünüm — bugün/geliş yazısı, gece takvim tarihi, işlem bağlantısı, önceki gün ödeme, Raporlar sığma, telefon sırası, sürüm, zs-64.
node --no-warnings tests/sira_web/yd19_4_yazi.mjs
# YD19.5 (1): arama sonuç listesi — sayfa değişmez, durum–düğme eşlemesi, sıralama, en çok 8, klavye, destekte ad yok.
node --no-warnings tests/sira_web/yd19_5_arama.mjs
# YD19.5 (2–8): dara notu üç yerde, geliş takvim tarihi, ödeme sayısı = odenmeyenHesabi, grafik, açılışta Yükleniyor…, telefon "Yağ yazılmadı", zs-66.
node --no-warnings tests/sira_web/yd19_5_gun.mjs
# YD21: Kantar sayfası — aynı araç iki kez açılmaz (sıra + kabul), arama kabulü bulur, tek giriş kartı, tek bekleyen listesi.
node --no-warnings tests/sira_web/yd21_kantar.mjs
# YD22: kantar tableti düzeltmeleri (brüt onayı, kiloyu düzelt, K2 kilo taşıma, K1 özeti = ofis, K4 alt bölüm, kaydırma/imleç,
# SMS kapalı metinleri, tablet yazıları, ofis seçim adları, /kur oturum kapısı, iptal → kullanıcı girişi; zs-68).
node --no-warnings tests/sira_web/yd22_kantar.mjs
node --no-warnings tests/sira_web/yd23_para.mjs
# YD34: isim kutularının ortak sınırı (60 harf / 80 bayt) ve TV'nin son tasarımı (zs-92).
node --no-warnings tests/sira_web/yd34_ad.mjs
node --no-warnings tests/sira_web/yd34_tv.mjs
# YD39: Kim ne yaptı satırları, rapor dönemleri, ayarda yarım kalan yazı, Gösterge ücreti.
node --no-warnings tests/sira_web/yd39.mjs

node --no-warnings tests/sira_web/yd40.mjs
# YD44: kantar dara araç kilidi, tek-sefer belirsiz cevap koruması, telefon görünümü ve ofis Box (zs-92).
node --no-warnings tests/sira_web/yd44_kantar.mjs
node --no-warnings tests/sira_web/yd44_box.mjs
# YD46: teslim ekranı hızlandırma, gerçek ödeme özeti/fiş, küsurat yuvarlama, arama ve öteki ekranlar (zs-92).
node --no-warnings tests/sira_web/yd46_teslim.mjs
node --no-warnings tests/sira_web/yd48_teslim.mjs

node --no-warnings tests/sira_web/yd49_bidon.mjs
node --no-warnings tests/sira_web/yd50_duzeltme.mjs
node --no-warnings tests/sira_web/yd51_fis.mjs
node --no-warnings tests/sira_web/yd53_hatalar.mjs
node --no-warnings tests/sira_web/yd54_teslim.mjs
node --no-warnings tests/sira_web/yd55_akis.mjs
node --no-warnings tests/sira_web/yd56_menu.mjs
node --no-warnings tests/sira_web/yd63.mjs
node --no-warnings tests/sira_web/yd64.mjs
# YD68 — Havuz, malaksör, müşteri seçimi, son göz ve işlem kilitleri.
node --no-warnings tests/sira_web/goz.mjs
node --no-warnings tests/sira_web/goz_akis.mjs
node --no-warnings tests/sira_web/yd69.mjs
# YD71 — Açılış ekranı, tek ofis paneli, Malaksör tek satır ve eski/yeni geçişler (zs-108).
node --no-warnings tests/sira_web/yd71_acilis.mjs
# YD70-C — Havuz ekranında isimli canlı liste ve tablet yerleşimi (zs-110).
node --no-warnings tests/sira_web/yd70c_havuz.mjs
