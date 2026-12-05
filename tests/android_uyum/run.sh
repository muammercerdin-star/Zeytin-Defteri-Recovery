#!/bin/sh
# Android uyumluluk taraması (T4a): minSdk 24'te olmayan ya da farklı davranan Java kullanımları.
set -eu
cd "$(dirname "$0")/../.."
python3 -B tests/android_uyum/test_check.py
python3 -B tests/android_uyum/check.py
