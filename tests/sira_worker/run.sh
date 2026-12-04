#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
node --no-warnings tests/sira_worker/test.mjs
# Aynı testler Faz 1 göçleri (goc-patron, goc-olay) uygulanmamış veritabanında da geçmeli.
SIRA_GOCSUZ=1 node --no-warnings tests/sira_worker/test.mjs
node --no-warnings tests/sira_worker/patron.mjs
