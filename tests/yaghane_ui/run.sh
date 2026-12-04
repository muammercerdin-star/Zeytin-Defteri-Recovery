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
java -m jdk.compiler/com.sun.tools.javac.Main -Xlint:all -Xlint:-serial -Werror -encoding UTF-8 --release 11 -d "$D" $STUBS \
  $M/UserRole.java $M/YaghaneQueue.java $M/YaghaneFinance.java $M/TurkishText.java $M/RoleActivity.java \
  $M/YaghaneUi.java $M/YaghaneHomeActivity.java $M/YaghaneLedgerActivity.java $M/YaghaneCariActivity.java \
  $M/YaghaneKasaActivity.java $M/TezgahWebLink.java $M/YaghaneWebBridge.java tests/yaghane_ui/YaghaneUiTest.java
echo "DERLENDİ: YaghaneUi, YaghaneHome/Ledger/Cari/Kasa, YaghaneWebBridge, RoleActivity (Android stub'larıyla)"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$D" com.zeytindefteri.app.YaghaneUiTest
# İş Emri #03: bilgisayar bağlantısı bağlantıları + stub imzalarının gerçek sınıflarla aynı olduğu.
python3 -B tests/yaghane_ui/check_web_wiring.py
