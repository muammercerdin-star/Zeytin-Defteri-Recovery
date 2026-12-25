#!/bin/bash
# Patron Kokpiti (Faz 2) saf Java testleri: fabrika anahtarı (JS ile ortak vektör), kokpit/olay modelleri,
# HTTP cevap eşlemesi. Ortak vektör: Node 22 web/sira/yaghane/js/anahtar.js'yi çalıştırır, Java aynı sonucu bulur.
set -e
DIR=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$DIR/../.." && pwd)
A="$ROOT/app/src/main/java/com/zeytindefteri/app"
JSON_JAR=${JSON_JAR:-/usr/share/java/json.jar}
export TZ=${TZ:-Europe/Istanbul}
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT

node --version
node "$DIR/vektor.mjs" "$ROOT/web/sira/yaghane/js/anahtar.js" "$T/vektor.json"
# T3b: ortak cari verisi — web'in gerçek anahtar.js + cari.js kodu şifreli veriyi ve beklenenleri üretir.
node "$DIR/cari.mjs" "$ROOT/web/sira/yaghane/js/anahtar.js" "$ROOT/web/sira/yaghane/js/cari.js" "$DIR/ornek-cari.json" "$T/cari.json"
# T13: ortak bakım verisi — web'in anahtar.js kodu şifreli /api/yaghane/bakim cevabını üretir.
node "$DIR/bakim.mjs" "$ROOT/web/sira/yaghane/js/anahtar.js" "$T/bakim.json"
# T4b: ortak kasa verisi — web'in gerçek anahtar.js + kasaHesap.js kodu kasa-ornek.json'u işler.
node "$DIR/kasa.mjs" "$ROOT/web/sira/yaghane/js/anahtar.js" "$ROOT/web/sira/yaghane/js/kasaHesap.js" "$ROOT/tests/sira_web/kasa-ornek.json" "$T/kasa.json"
# T9: ortak rapor verisi — web'in gerçek anahtar.js + raporHesap.js kodu rapor-ornek.json'u işler.
node "$DIR/rapor.mjs" "$ROOT/web/sira/yaghane/js/anahtar.js" "$ROOT/web/sira/yaghane/js/raporHesap.js" "$ROOT/tests/sira_web/rapor-ornek.json" "$T/rapor.json"
# YD2: ortak telefon verisi — web'in gerçek telefonHesap.js + anahtar.js kodu maske tablosu ve şifreli üreticileri üretir.
node "$DIR/telefon.mjs" "$ROOT/web/sira/yaghane/js/anahtar.js" "$ROOT/web/sira/yaghane/js/telefonHesap.js" "$T/telefon.json"
# YD42: ortak stok verisi — web'in gerçek stokHesap.js kodu ambalaj/yeşil bidon/tank beklenenlerini üretir.
node "$DIR/stok.mjs" "$ROOT/web/sira/yaghane/js/stokHesap.js" "$T/stok.json"
# YD42: /olaylar ucundan gelebilen tüm kodlar ve izHesap.js Türkçe karşılıkları.
node "$DIR/olay.mjs" "$ROOT/cloud/zeytin-sira/goc-iz-2.sql" "$ROOT/cloud/zeytin-sira/src/iz.mjs" "$ROOT/web/sira/yaghane/js/izHesap.js" "$T/olay.json"

javac -encoding UTF-8 -nowarn -cp "$JSON_JAR" -d "$T/classes" \
  "$A/TezgahWebProtocol.java" \
  "$A/TezgahWebCrypto.java" \
  "$A/SifreliMetin.java" \
  "$A/FabrikaAnahtari.java" \
  "$A/PatronBicim.java" \
  "$A/CariModel.java" \
  "$A/CariOnbellek.java" \
  "$A/KantarModel.java" \
  "$A/BakimModel.java" \
  "$A/KasaModel.java" \
  "$A/KasaOnbellek.java" \
  "$A/OlayKasaMetin.java" \
  "$A/DepoModel.java" \
  "$A/OlayStokMetin.java" \
  "$A/RaporModel.java" \
  "$A/UreticiTelefon.java" \
  "$A/KokpitModel.java" \
  "$A/OlayModel.java" \
  "$A/PatronYanit.java" \
  "$DIR/FabrikaAnahtariTest.java" \
  "$DIR/KantarModelTest.java" \
  "$DIR/KokpitModelTest.java" \
  "$DIR/OlayModelTest.java" \
  "$DIR/PatronYanitTest.java" \
  "$DIR/JsonEsit.java" \
  "$DIR/VeriVektorTest.java" \
  "$DIR/CariModelTest.java" \
  "$DIR/CariOnbellekTest.java" \
  "$DIR/BakimModelTest.java" \
  "$DIR/KasaModelTest.java" \
  "$DIR/DepoModelTest.java" \
  "$DIR/RaporModelTest.java" \
  "$DIR/UreticiTelefonTest.java" \
  "$DIR/KasaOnbellekTest.java" \
  "$DIR/PatronBicimTest.java"

CP="$T/classes:$JSON_JAR"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.FabrikaAnahtariTest "$T/vektor.json"
# T3b: kayıt şifresi, web testinin kaynağı olan vektör dosyası DOĞRUDAN okunur (kopya yok).
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.VeriVektorTest "$ROOT/tests/sira_web/veri-vektorleri.json"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.CariModelTest "$T/cari.json"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.CariOnbellekTest
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.BakimModelTest "$T/bakim.json"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.KasaModelTest "$T/kasa.json"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.KasaOnbellekTest
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.KokpitModelTest "$DIR" "$T/vektor.json"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.KantarModelTest
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.OlayModelTest "$T/vektor.json" "$T/olay.json"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.PatronYanitTest
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.DepoModelTest "$T/stok.json"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.RaporModelTest "$T/rapor.json"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.UreticiTelefonTest "$T/telefon.json"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$CP" com.zeytindefteri.app.PatronBicimTest
python3 -B "$DIR/check_wiring.py"
