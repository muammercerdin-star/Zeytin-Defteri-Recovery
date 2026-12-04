#!/bin/sh
# Yağhane (fabrika) çekirdeği: rol, kantar, parçalı boşaltma, sıkım/anons, TV JSON, çift kasa ve cari.
# Gerçek SQLite dosyasında çalışır (tests/buyers Android stub'ları + sql_helper.py).
set -e
cd "$(dirname "$0")/../.."
export JAVA_TOOL_OPTIONS=
D=$(mktemp -d)
trap 'rm -rf "$D"' EXIT
M=app/src/main/java/com/zeytindefteri/app
STUBS=$(find tests/buyers/stubs -name '*.java')
java -m jdk.compiler/com.sun.tools.javac.Main -nowarn -encoding UTF-8 -d "$D" $STUBS \
  $M/UserRole.java $M/YaghaneQueue.java $M/YaghaneFinance.java tests/yaghane/YaghaneCoreTest.java
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$D" com.zeytindefteri.app.YaghaneCoreTest "$D/y.sqlite" tests/buyers/sql_helper.py

# İş Emri #03: kantar bilgisayarı / TV panosu köprüsü (TezgahWebCommands + TezgahWebMill) ve yağhane yedeği.
# Host'ta harici org.json JAR'ı yok: tests/yaghane/stubs/org/json (Android davranışına uygun küçük stub) kullanılır.
# SQLite: tests/web_commands stub'ı (gerçek transaction/rollback, iç içe işlem) + sql_bridge.py.
W="$D/web"
mkdir -p "$W"
BUYERS=$(find tests/buyers/stubs -name '*.java' ! -name SQLiteDatabase.java)
JSON=$(find tests/yaghane/stubs -name '*.java')
WEB=""
for n in TezgahModel TurkishText TezgahSearch TezgahWizardFlow TezgahCrates TezgahPurchases TezgahPayments \
  TezgahClosing TezgahZ TezgahLedger TezgahStatement TezgahProducers TezgahWebCrypto TezgahWebProtocol \
  TezgahWebChanges TezgahWebDto TezgahWebRepository TezgahWebPhone TezgahWebLive YaghaneQueue YaghaneFinance \
  TezgahWebMill TezgahWebCommands TezgahBackup SalePayments BuyerPayPlan SalePayStatus ElekSaleModel OilPressings; do
  WEB="$WEB $M/$n.java"
done
java -m jdk.compiler/com.sun.tools.javac.Main -nowarn -encoding UTF-8 -d "$W" $BUYERS $JSON \
  tests/web_commands/stubs/android/database/sqlite/SQLiteDatabase.java $WEB tests/yaghane/YaghaneWebTest.java
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -Dstderr.encoding=UTF-8 -cp "$W" com.zeytindefteri.app.YaghaneWebTest "$D/w.sqlite" tests/web_commands/sql_bridge.py
