#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
node --no-warnings tests/sira_e2e/e2e.mjs
# YD9: kendiliğinden güncelleme ve destek oturumu (yazıldı; denetçi çalıştırır).
node --no-warnings tests/sira_e2e/e2e_yd9.mjs
# YD9.1: destek ekranı (normal ofis sekmesinde pencere, ayar satırı, kapanış), konsol 30 gün hatırla ve 390 px kart düzeni (yazıldı; denetçi çalıştırır).
node --no-warnings tests/sira_e2e/e2e_yd9_1.mjs
# YD11: cihaz kurulumu (dolum eşleşme + isim çözümü, havuz anahtarsız + gizli, iptal + /kur dönüşü) (yazıldı; denetçi çalıştırır).
node --no-warnings tests/sira_e2e/e2e_yd11.mjs
