#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
node --no-warnings tests/sira_e2e/e2e.mjs
# YD9: kendiliğinden güncelleme ve destek oturumu (yazıldı; denetçi çalıştırır).
node --no-warnings tests/sira_e2e/e2e_yd9.mjs
# YD9.1: destek ekranı (normal ofis sekmesinde pencere, ayar satırı, kapanış), konsol 30 gün hatırla ve 390 px kart düzeni (yazıldı; denetçi çalıştırır).
node --no-warnings tests/sira_e2e/e2e_yd9_1.mjs
# YD11: cihaz kurulumu (dolum eşleşme + isim çözümü, havuz anahtarlı + okutma, iptal + /kur dönüşü) (yazıldı; denetçi çalıştırır).
node --no-warnings tests/sira_e2e/e2e_yd11.mjs
# YD12: mal kabul akışı (dökme: plaka+brüt → isim → dara → KAYIT_ALINDI; transit parçalı: 3 parça + box darası + 58 mm etiket) (yazıldı; denetçi çalıştırır).
node --no-warnings tests/sira_e2e/e2e_yd12.mjs
# YD12.1: kantar istasyon ekranı (K1–K5, S7 menü kilidi, 5 ekran görüntüsü) (yazıldı; denetçi çalıştırır).
node --no-warnings tests/sira_e2e/e2e_yd12_1.mjs
# YD12.2: aynı akış telefon boyunda (390×760): yana taşma yok, K1/K2/K5 kaydırmadan sığar.
KANTAR_EKRAN=390x760 EKRAN_ONEK=yd12-2-tel node --no-warnings tests/sira_e2e/e2e_yd12_1.mjs
# YD14: kayıtlı araçlar, tek "Araç geldi", 3 parça fark tartımı, kayıtsız kamyon kaydetme ve D1 iptal (800×1280 ve 390×760).
node --no-warnings tests/sira_e2e/e2e_yd14.mjs
KANTAR_EKRAN=390x760 EKRAN_ONEK=yd14-tel node --no-warnings tests/sira_e2e/e2e_yd14.mjs
# YD15: iz kaydı, 10 dk düzeltme, etiket kuyruğu ve ortak cihaz nöbeti (800×1280 ve 390×760).
node --no-warnings tests/sira_e2e/e2e_yd15.mjs
KANTAR_EKRAN=390x760 EKRAN_ONEK=yd15-tel node --no-warnings tests/sira_e2e/e2e_yd15.mjs
# YD16: yağcı istasyonu (Y1–Y5), tank farkı, 10 dk düzeltme, ofis 7 yağ etiketi + 2 teneke ön doldurma, TV 60 sn çağrı (800×1280 ve 390×760).
node --no-warnings tests/sira_e2e/e2e_yd16.mjs
KANTAR_EKRAN=390x760 EKRAN_ONEK=yd16-tel node --no-warnings tests/sira_e2e/e2e_yd16.mjs
# YD36: usta ekranları ve parasız teslim. YD38: depo, teneke, pirina.
node --no-warnings tests/sira_e2e/e2e_yd36.mjs
node --no-warnings tests/sira_e2e/e2e_yd38.mjs
node --no-warnings tests/sira_e2e/e2e_yd39.mjs
# YD19: çevrimdışı açılış → yeni müşteri (geçici no) → tahsilat → B-104 → çıkış engeli → internet gelince gerçek numara (yazıldı; denetçi çalıştırır).
node --no-warnings tests/sira_e2e/e2e_yd19.mjs
# YD40 ofis regresyonları tek tarayıcıyla sırayla çalışır. Performans ölçümü ayrı tutulur.
export SIRA_EKRAN="${SIRA_EKRAN:-${EKRAN_KLASOR:-${TMPDIR:-/tmp}/sira-ekran}}"
node --no-warnings tests/sira_e2e/yd40.mjs
node --no-warnings tests/sira_e2e/yd40_denetim.mjs
node --no-warnings tests/sira_e2e/yd40_islem.mjs
node --no-warnings tests/sira_e2e/e2e_yd41.mjs
node --no-warnings tests/sira_e2e/e2e_yd43.mjs
node --no-warnings tests/sira_e2e/e2e_yd44.mjs
node --no-warnings tests/sira_e2e/e2e_yd46.mjs
# YD48: teslim düzeni, bidon kutusu, kendiliğinden üretici kartı ve teslim listesi.
node --no-warnings tests/sira_e2e/e2e_yd48.mjs
# YD49: bidon tanımı ve fotoğraf, yeni müşteri, yağcı, teslim, fiş, stok (goc-bidon.sql uygulanmış).
node --no-warnings tests/sira_e2e/e2e_yd49.mjs
node --no-warnings tests/sira_e2e/e2e_yd50.mjs
# YD53–57: kâtibin bir günü (menü, sıra, teslim, kasa, tahsilat, kantar) ve ekran ölçüleri.
node --no-warnings tests/sira_e2e/e2e_yd53.mjs
# YD58: kâtip testi (aynı ad, köy, iptal, F2, fazla tahsilat, stok, uyarı yeri).
node --no-warnings tests/sira_e2e/e2e_yd58.mjs
