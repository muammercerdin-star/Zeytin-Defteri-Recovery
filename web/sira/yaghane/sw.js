// Havuzcu ekranı internet yokken yeniden açılabilsin diye yalnız sayfa dosyaları önbellekte tutulur.
// API (/api/*) hiçbir zaman önbelleğe alınmaz. Sürüm değişince eski önbellek silinir.
const SURUM = "zs-111";
const DOSYALAR = [
  "/yaghane/js/bidon.js",
  "/stil.css",
  "/yaghane/panel.css",
  "/yaghane/tv.css",
  "/yaghane/",
  "/yaghane/havuzcu.html",
  "/yaghane/ofis.html",
  "/yaghane/tv.html",
  "/yaghane/js/havuzcuAcilis.js",
  "/yaghane/js/havuzcu.js",
  "/yaghane/js/ofis.js",
  "/yaghane/js/tv.js",
  "/yaghane/js/gorunum.js",
  "/yaghane/js/panel.js",
  "/yaghane/js/panel-menu.js",
  "/yaghane/js/aramaHesap.js",
  "/yaghane/js/ozet.js",
  "/yaghane/js/gosterge.js",
  "/yaghane/js/gozHesap.js",
  "/yaghane/js/gozPanel.js",
  "/yaghane/js/rapor.js",
  "/yaghane/js/raporHesap.js",
  "/yaghane/js/gunHesap.js",
  "/yaghane/js/raporPanel.js",
  "/yaghane/js/maske.js",
  "/yaghane/js/cari.js",
  "/yaghane/js/kasa.js",
  "/yaghane/js/sms.js",
  "/yaghane/js/bakim.js",
  "/yaghane/js/kasaHesap.js",
  "/yaghane/js/kasaDefteri.js",
  "/yaghane/js/smsHesap.js",
  "/yaghane/js/bakimHesap.js",
  "/yaghane/js/stokHesap.js",
  "/yaghane/js/stok.js",
  "/yaghane/js/sahaHesap.js",
  "/yaghane/js/tazelik.js",
  "/yaghane/js/anahtarGuvenlik.js",
  "/yaghane/js/saha.js",
  "/yaghane/js/giris.js",
  "/yaghane/js/gunOnbellek.js",
  "/yaghane/js/cevrimdisi.js",
  "/yaghane/js/cevrimdisiKuyruk.js",
  "/yaghane/js/cevrimdisiPara.js",
  "/yaghane/js/cevrimdisiEkran.js",
  "/yaghane/js/ortak.js",
  "/yaghane/js/anahtar.js",
  "/yaghane/js/adKutusu.js",
  "/yaghane/js/kuyruk.js",
  "/yaghane/js/musteri.js",
  "/yaghane/js/kantar.js",
  "/yaghane/js/kantarPanel.js",
  "/yaghane/js/telefon.js",
  "/yaghane/js/telefonHesap.js",
  "/yaghane/js/ureticiTelefon.js",
  "/yaghane/js/fis.js",
  "/yaghane/js/vendor/qrcode.js",
  "/yaghane/v6.css",
  "/yaghane/js/v6Hesap.js",
  "/yaghane/js/v6Kabuk.js",
  "/yaghane/js/v6Gosterge.js",
  "/yaghane/js/v6Gunluk.js",
  "/yaghane/js/v6ParaHesap.js",
  "/yaghane/js/v6Para.js",
  "/yaghane/js/v6Stok.js",
  "/yaghane/js/v6Rapor.js",
  "/yaghane/tv-v6.css",
  "/yaghane/js/tvV6.js",
  "/yaghane/yetki.css",
  "/yaghane/js/yetki.js",
  "/yaghane/v6-yonetim.css",
  "/yaghane/js/v6YonetimHesap.js",
  "/yaghane/js/v6Yonetim.js",
  "/yaghane/js/v6Guvenlik.js",
  "/yaghane/js/v6Sistem.js",
  "/yaghane/js/okutmaHesap.js",
  "/yaghane/js/okutma.js",
  "/yaghane/js/istasyon.js",
  "/yaghane/js/ofisIstasyon.js",
  "/yaghane/js/surum.js",
  "/yaghane/js/hataKodlari.js",
  "/yaghane/js/hataBildir.js",
  "/yaghane/js/guncelle.js",
  "/yaghane/js/destekGorunum.js",
  "/yaghane/js/destekEkrani.js",
  "/yaghane/js/destekIzni.js",
  "/yaghane/yardim.css",
  "/yaghane/js/cozumKartlari.js",
  "/yaghane/js/yardimHesap.js",
  "/yaghane/js/yardimPanel.js",
  "/yaghane/cihaz.css",
  "/yaghane/js/eslesme.js",
  "/yaghane/js/kur.js",
  "/yaghane/js/kurKapisi.js",
  "/yaghane/js/cihazEkran.js",
  "/yaghane/js/cihazPanel.js",
  "/yaghane/js/kurtarma.js",
  "/yaghane/js/sihirbaz.js",
  "/yaghane/kabul.css",
  "/yaghane/js/kabulHesap.js",
  "/yaghane/js/kabulPanel.js",
  "/yaghane/js/aracHesap.js",
  "/yaghane/js/aracPanel.js",
  "/yaghane/kantar-istasyon.css",
  "/yaghane/js/kantarBekleyen.js",
  "/yaghane/js/tekSeferGonder.js",
  "/yaghane/js/kantarIstasyonHesap.js",
  "/yaghane/js/kantarIstasyon.js",
  "/yaghane/js/etiketKuyrugu.js",
  "/yaghane/js/izHesap.js",
  "/yaghane/js/personelPanel.js",
  "/yaghane/js/nobetEkran.js",
  "/yaghane/js/izPanel.js",
  "/yaghane/yagci-istasyon.css",
  "/yaghane/js/yagciHesap.js",
  "/yaghane/js/yagciIstasyon.js",
  "/yaghane/js/dolumAyar.js",
  "/kur/",
];

self.addEventListener("install", (olay) => {
  olay.waitUntil(caches.open(SURUM).then((c) => c.addAll(DOSYALAR)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (olay) => {
  const temizle = caches.keys().then((adlar) => Promise.all(adlar.filter((a) => a !== SURUM).map((a) => caches.delete(a))));
  olay.waitUntil(temizle.then(() => self.clients.claim()));
});

// Önce ağ (güncel sayfa), ağ yoksa önbellek. YD19 (Ç1): sayfa adresindeki sorgu (?gorunum=yeni, ?saha=1) yüzünden
// önbellekte tam eşleşme yoksa aynı dosyanın sorgusuz kopyası verilir (kantar tableti çevrimdışı açılabilsin).
function onbellektenVer(istek) {
  return caches.match(istek).then((c) => c || caches.match(istek, { ignoreSearch: true })).then((c) => c || Response.error());
}

self.addEventListener("fetch", (olay) => {
  const url = new URL(olay.request.url);
  if (olay.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) {
    return;
  }
  olay.respondWith(
    fetch(olay.request)
      .then((cevap) => {
        if (cevap.ok && DOSYALAR.includes(url.pathname)) {
          const kopya = cevap.clone();
          caches.open(SURUM).then((c) => c.put(olay.request, kopya));
        }
        return cevap;
      })
      .catch(() => onbellektenVer(olay.request))
  );
});
