// Yağhane ekranı çevrimdışı önbelleği.
// Yeni sürüm çıktığında SURUM adını artırın; tarayıcı eski önbelleği siler.
var SURUM = "zs-24";
var DOSYALAR = [
  "/yaghane/",
  "/yaghane/index.html",
  "/yaghane/tv.html",
  "/yaghane/tv.css",
  "/yaghane/stil.css",
  "/yaghane/panel.css",
  "/yaghane/js/veri.js",
  "/yaghane/js/kripto.js",
  "/yaghane/js/kantar.js",
  "/yaghane/js/kantarPanel.js",
  "/yaghane/js/kasaDefteri.js",
  "/yaghane/js/smsHesap.js",
  "/yaghane/js/panel-menu.js",
  "/yaghane/js/ozet.js",
  "/yaghane/js/kasa.js",
  "/yaghane/js/sms.js",
  "/yaghane/js/ofis.js",
  "/yaghane/js/panel.js",
  "/yaghane/js/tv.js",
  "/yaghane/js/giris.js",
  "/ortak/manifest.json",
  "/ortak/ikon-192.png",
  "/ortak/ikon-512.png"
];

self.addEventListener("install", function (olay) {
  olay.waitUntil(
    caches.open(SURUM).then(function (depo) {
      return depo.addAll(DOSYALAR);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (olay) {
  olay.waitUntil(
    caches.keys().then(function (adlar) {
      return Promise.all(adlar.map(function (ad) {
        if (ad !== SURUM) return caches.delete(ad);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (olay) {
  var istek = olay.request;
  if (istek.method !== "GET") return;
  var url = new URL(istek.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.indexOf("/api/") === 0) return;

  // Ağ öncelikli: güncel dosyayı al, internet yoksa önbellekten ver.
  olay.respondWith(
    fetch(istek).then(function (yanit) {
      if (yanit && yanit.status === 200) {
        var kopya = yanit.clone();
        caches.open(SURUM).then(function (depo) { depo.put(istek, kopya); });
      }
      return yanit;
    }).catch(function () {
      return caches.match(istek);
    })
  );
});
