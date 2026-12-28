// Ofis paneli açılış ve tek görünüm ayarı (YD71). Yeni panel tek görünümdür; eski görünüm seçimi yoktur.
// Sayfa çizilmeden önce <head> içinde (modül değil) çalışır: <html>'e her zaman "yeni-panel" koyar;
// eski zd_gorunum / zs_gorunum kayıtları sessizce silinir, ?gorunum=eski yok sayılır.
// Kantar kilidi, kilitli cihaz (zs_cihaz_rol) ve saha modu (?saha=1|0, zd_saha_modu) kuralları aynen korunur.
// panel.js düzeni kurunca "panel-hazir" ekler; 10 sn'de hazır olmazsa hata ve "Yeniden dene" gösterilir.
// CSP 'self' uyumlu: satır içi betik ve stil yoktur.
(function () {
  "use strict";
  var ESKI_GORUNUM_ANAHTARLARI = ["zd_gorunum", "zs_gorunum"];
  var SAHA_ANAHTAR = "zd_saha_modu";
  var ZAMAN_ASIMI_MS = 10000;

  function depo() {
    try {
      return window.localStorage;
    } catch (e) {
      return null;
    }
  }

  function eskiGorunumSil(d) {
    if (!d || typeof d.removeItem !== "function") {
      return;
    }
    for (var i = 0; i < ESKI_GORUNUM_ANAHTARLARI.length; i++) {
      try {
        d.removeItem(ESKI_GORUNUM_ANAHTARLARI[i]);
      } catch (e) {
        // depolama kapalıysa sessiz devam edilir
      }
    }
  }

  function adrestenSaha() {
    var deger = null;
    try {
      deger = new URLSearchParams(window.location.search).get("saha");
    } catch (e) {
      deger = null;
    }
    if (deger === "1" || deger === "0") {
      return deger;
    }
    return null;
  }

  function kayitliAnahtar(d, anahtar) {
    if (!d) {
      return null;
    }
    try {
      return d.getItem(anahtar);
    } catch (e) {
      return null;
    }
  }

  function anahtarKaydet(d, anahtar, deger) {
    if (!d) {
      return;
    }
    try {
      d.setItem(anahtar, deger);
    } catch (e) {
      // depolama kapalıysa seçim yalnız bu açılış için geçerli
    }
  }

  var d = depo();
  var kok = document.documentElement;
  // YD18.2: İlk boyamada kilitli cihaz rolü (kantar / havuz / dolum) geçici gizleme sınıfı alır;
  // hiçbir istemci bayrağı ya da adres parametresi bu kilidi açmaz. Kilidi yalnız sunucunun 200 /gun
  // cevabındaki destek: true kaldırır; zs_cihaz_* işaretleri değiştirilmez ve silinmez.
  var cihazRol = kayitliAnahtar(d, "zs_cihaz_rol");
  var kilitliCihaz = cihazRol === "kantar" || cihazRol === "havuz" || cihazRol === "dolum";
  if (cihazRol === "kantar") {
    kok.classList.add("cihaz-oturumu");
    kok.classList.add("cihaz-rol-kantar");
  } else if (kilitliCihaz) {
    kok.classList.add("cihaz-oturumu");
    kok.classList.add("cihaz-rol-" + cihazRol);
  }

  eskiGorunumSil(d);
  kok.classList.add("yeni-panel");

  // Saha modu (T15 + YD17.1 K6): ?saha=1|0 > localStorage "zd_saha_modu" > AÇIK.
  // YD12.1 (S7) + YD18.2: kilitli cihazda Saha modu ilk boyamada açılmaz.
  var sahaSecim = adrestenSaha();
  if (sahaSecim !== null) {
    anahtarKaydet(d, SAHA_ANAHTAR, sahaSecim);
  } else {
    sahaSecim = kayitliAnahtar(d, SAHA_ANAHTAR);
  }
  if (sahaSecim !== "0" && !kilitliCihaz) {
    kok.classList.add("saha-modu");
  }

  function acilisEkraniBulVeyaKur() {
    if (!document || typeof document.getElementById !== "function") {
      return null;
    }
    var ekran = document.getElementById("acilis-ekran");
    if (!ekran && document.body && typeof document.createElement === "function") {
      ekran = document.createElement("div");
      ekran.id = "acilis-ekran";
      ekran.className = "acilis-ekran";
      ekran.setAttribute("role", "status");
      ekran.setAttribute("aria-live", "polite");
      var p = document.createElement("p");
      p.id = "acilis-metin";
      p.className = "acilis-metin";
      p.textContent = "Panel açılıyor…";
      ekran.appendChild(p);
      document.body.insertBefore(ekran, document.body.firstChild);
    }
    return ekran;
  }

  function hazirDegilseKur() {
    if (typeof kok.classList.contains === "function" && kok.classList.contains("panel-hazir")) {
      return;
    }
    acilisEkraniBulVeyaKur();
  }

  if (document && document.body) {
    hazirDegilseKur();
  } else if (document && typeof document.addEventListener === "function") {
    document.addEventListener("DOMContentLoaded", hazirDegilseKur, { once: true });
  }

  if (typeof window.setTimeout === "function") {
    window.setTimeout(function () {
      if (typeof kok.classList.contains === "function" && kok.classList.contains("panel-hazir")) {
        return;
      }
      kok.classList.add("acilis-hata");
      var ekran = acilisEkraniBulVeyaKur();
      if (!ekran) {
        return;
      }
      ekran.setAttribute("role", "alert");
      var p = document.getElementById("acilis-metin");
      if (p) {
        p.textContent = "Açılamadı. İnterneti kontrol edin.";
      }
      if (!document.getElementById("acilis-yenile") && typeof document.createElement === "function") {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.id = "acilis-yenile";
        btn.className = "ana acilis-yenile";
        btn.textContent = "Yeniden dene";
        btn.addEventListener("click", function () {
          window.location.reload();
        });
        ekran.appendChild(btn);
      }
    }, ZAMAN_ASIMI_MS);
  }
})();
