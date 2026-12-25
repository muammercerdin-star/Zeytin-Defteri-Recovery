#!/bin/sh
# YD13 (APK 1.7-A) istasyon modu host testleri: saf QR/yönlendirme + manifest/WebView/eslesme.js denetimi.
set -e
DIR=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$DIR/../.." && pwd)
A="$ROOT/app/src/main/java/com/zeytindefteri/app"
T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
javac -encoding UTF-8 -nowarn -d "$T" "$A/IstasyonQr.java" "$A/IstasyonCikis.java" "$DIR/IstasyonQrTest.java" "$DIR/IstasyonCikisTest.java"
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$T" com.zeytindefteri.app.IstasyonQrTest
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -cp "$T" com.zeytindefteri.app.IstasyonCikisTest
python3 -B "$DIR/check_wiring.py"
