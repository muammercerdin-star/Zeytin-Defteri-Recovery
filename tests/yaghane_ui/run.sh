#!/bin/sh
# Yağhane ekranları (İş Emri #02): yeni Activity'lerin ve RoleActivity'nin Android imza stub'larıyla derleme denetimi
# + saf biçim yardımcılarının testi. Gerçek android.jar ile derleme DEĞİLDİR; stub'lar yalnız kullanılan API'leri,
# gerçek imzalarıyla tanımlar (yanlış yazılmış yöntem/tür yakalanır, Android sürüm uyumu yakalanmaz).
set -e
cd "$(dirname "$0")/../.."
export JAVA_TOOL_OPTIONS=
D=$(mktemp -d)
trap 'rm -rf "$D"' EXIT
M=app/src/main/java/com/zeytindefteri/app
STUBS="$(find tests/yaghane_ui/stubs -name '*.java') $(find tests/buyers/stubs -name '*.java') $(find tests/yaghane/stubs -name '*.java')"
# Faz 2: Patron Kokpiti ekranları + istemci/depo (OkHttp, Keystore, SiraBulut.TABAN, BuildConfig stub'ları).
STUBS="$STUBS $(find tests/patron_app/stubs -name '*.java')"
PATRON="$M/TezgahWebProtocol.java $M/TezgahWebCrypto.java $M/SifreliMetin.java $M/FabrikaAnahtari.java $M/PatronBicim.java"
PATRON="$PATRON $M/KokpitModel.java $M/OlayModel.java $M/PatronYanit.java $M/PatronDepo.java $M/SiraPatronIstemci.java"
PATRON="$PATRON $M/PatronEkran.java $M/PatronGirisActivity.java $M/FabrikaParolaActivity.java $M/PatronOlaylarActivity.java"
PATRON="$PATRON $M/PatronDefterActivity.java $M/PatronBilgiActivity.java $M/PatronCariActivity.java $M/PatronKasaActivity.java"
# Faz 3: patron bildirimi (Notification/FCM stub'ları tests/patron_app/stubs'ta). ZeytinMessagingService burada
# derlenmez (Meydan/Sıram bağımlılıkları); patron dalı tests/patron_app/check_wiring.py ile denetlenir.
PATRON="$PATRON $M/PatronBildirim.java $M/PatronBildirimKayit.java $M/PatronBildirimAyarActivity.java"
# T3b: cari (saf model + önbellek kuralları) ve üretici ekstresi ekranı.
PATRON="$PATRON $M/CariModel.java $M/CariOnbellek.java $M/KantarModel.java $M/PatronUreticiActivity.java"
# T4b: kasa (saf model, önbellek kuralları, olay metin yardımcısı, destek ve kasa ekranı).
PATRON="$PATRON $M/KasaModel.java $M/KasaOnbellek.java $M/OlayKasaMetin.java $M/PatronKasaDestek.java $M/PatronKasaEkran.java"
# T13: makine ve bakım modeli ile ekranı.
PATRON="$PATRON $M/BakimModel.java $M/PatronMakineActivity.java"
# T5: yağ deposu, ambalaj ve pirina modeli ile ekranı.
PATRON="$PATRON $M/DepoModel.java $M/OlayStokMetin.java $M/PatronStokDestek.java $M/PatronDepoActivity.java"
# T9: dönem raporları modeli ile ekranı.
PATRON="$PATRON $M/RaporModel.java $M/PatronRaporActivity.java"
# YD2: üretici telefonu (saf maske/okuma + maskeli satır ve ACTION_DIAL "Ara").
PATRON="$PATRON $M/UreticiTelefon.java $M/UreticiTelefonGorunum.java"
java -m jdk.compiler/com.sun.tools.javac.Main -Xlint:all -Xlint:-serial -Werror -encoding UTF-8 --release 11 -d "$D" $STUBS \
  $M/UserRole.java $M/YaghaneQueue.java $M/YaghaneFinance.java $M/TurkishText.java $M/RoleActivity.java \
  $M/YaghaneSecimActivity.java \
  $M/YaghaneUi.java $M/YaghaneHomeActivity.java $M/YaghaneLedgerActivity.java $M/YaghaneCariActivity.java \
  $M/YaghaneKasaActivity.java $M/TezgahWebLink.java $M/YaghaneWebBridge.java $PATRON tests/yaghane_ui/YaghaneUiTest.java
echo "DERLENDİ: YaghaneUi, YaghaneHome (Patron Kokpiti)/Ledger/Cari/Kasa, Patron ekranları (T3b Cari + Üretici ekstresi), CariModel, istemci, depo, YaghaneWebBridge, RoleActivity (Android stub'larıyla)"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$D" com.zeytindefteri.app.YaghaneUiTest
# İş Emri #03: bilgisayar bağlantısı bağlantıları + stub imzalarının gerçek sınıflarla aynı olduğu.
python3 -B tests/yaghane_ui/check_web_wiring.py
