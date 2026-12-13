#!/bin/sh
set -eu
cd "$(dirname "$0")/../.."
node --no-warnings tests/sira_e2e/e2e.mjs
# YD9: kendiliğinden güncelleme ve destek oturumu (yazıldı; denetçi çalıştırır).
node --no-warnings tests/sira_e2e/e2e_yd9.mjs
