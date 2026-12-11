#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
node --no-warnings tests/sira_web/test.mjs
node --no-warnings tests/sira_web/kantar.mjs
node --no-warnings tests/sira_web/sms.mjs
node --no-warnings tests/sira_web/stok.mjs
node --no-warnings tests/sira_web/rapor.mjs
node --no-warnings tests/sira_web/v6.mjs
