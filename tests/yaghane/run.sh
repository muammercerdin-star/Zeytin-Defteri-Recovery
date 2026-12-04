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
