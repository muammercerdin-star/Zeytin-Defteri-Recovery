// YD5 — v6 Gösterge paneli (iskelet; sonraki adımda doldurulur).

/** panel.js → v6Kur: Gösterge sayfa kabı. */
export function v6GostergeKur(kap) {
  return kap;
}

/** Sayfa değişince. */
export function v6GostergeSayfa(sayfa) {
  return sayfa;
}

/** Her /gun yüklemesinden sonra. */
export function v6GostergeVerisi(veri, anahtarDurumu) {
  return [veri, anahtarDurumu];
}
