#!/bin/sh
# İş Emri #04: Yağhane Kantar Paneli / TV panosu / kantar okuyucu host testleri (Node, bağımlılıksız).
set -eu
cd "$(dirname "$0")/../.."
D=$(mktemp -d)
trap 'rm -rf "$D"' EXIT
# Node 20'de de ES module davranışı: yalnız geçici dizinde type=module. Üretim dosyaları aynen kopyalanır.
printf '{"type":"module"}' > "$D/package.json"
mkdir -p "$D/web" "$D/tests/yaghane_web"
cp -R web/tezgah "$D/web/tezgah"
cp tests/yaghane_web/test.mjs "$D/tests/yaghane_web/test.mjs"
cd "$D"
node tests/yaghane_web/test.mjs
