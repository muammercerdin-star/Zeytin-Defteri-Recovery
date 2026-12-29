// YD71 — Havuzcu sayfası erken açılış kilidi (modül değil, <head> içinde ilk boyamadan önce çalışır).
// Kilitli havuz/dolum cihazında istasyon çizilene kadar yalnız sade açılış ekranı görünür; liste, kutular,
// "+ Yeni müşteri" ve "Çıkış" hiçbir an görünmez ve dokunulmaz. 10 sn'de çizilemezse hata ve "Yeniden dene" çıkar.
// CSP 'self' uyumlu: satır içi betik ve stil yoktur. Depolama ve zs_cihaz_* anahtarları asla silinmez.
(function () {
  "use strict";
  var ZAMAN_ASIMI_MS = 10000;

  function depo() {
    try {
      return window.localStorage;
    } catch (e) {
      return null;
    }
  }

  function oku(d, anahtar) {
    if (!d) {
      return null;
    }
    try {
      return d.getItem(anahtar);
    } catch (e) {
      return null;
    }
  }

  var d = depo();
  var rol = oku(d, "zs_cihaz_rol");
  if (rol !== "havuz" && rol !== "dolum") {
    return;
  }

  var genisEkran = false;
  try {
    if (typeof window.matchMedia === "function") {
      genisEkran = Boolean(window.matchMedia("(min-width: 760px)").matches);
    } else if (typeof window.innerWidth === "number") {
      genisEkran = window.innerWidth >= 760;
    }
  } catch (e) {
    genisEkran = false;
  }
  var istasyon = oku(d, "zd_istasyon");
  var malaksorMu = rol === "havuz" && istasyon === "malaksor" && !genisEkran;
  var metin = rol === "dolum"
    ? "Yağcı ekranı açılıyor…"
    : malaksorMu
      ? "Malaksör açılıyor…"
      : "Havuz ekranı açılıyor…";

  var kok = document.documentElement;
  if (!kok || !kok.classList) {
    return;
  }
  kok.classList.add("cihaz-oturumu");
  kok.classList.add("cihaz-rol-" + rol);
  kok.classList.add("acilis-bekliyor");
  if (malaksorMu) {
    kok.classList.add("acilis-malaksor");
  }

  function istasyonHazirMi() {
    var body = document.body;
    if (!kok.classList.contains("cihaz-oturumu")) {
      return true;
    }
    if (kok.classList.contains("yagci-istasyon-acik")) {
      return true;
    }
    if (kok.classList.contains("nobet-ekran-acik")) {
      return true;
    }
    if (body && body.classList && body.classList.contains("istasyon-acik")) {
      return true;
    }
    return false;
  }

  function ekraniBulVeyaKur() {
    if (typeof document.getElementById !== "function") {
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
      ekran.appendChild(p);
      document.body.insertBefore(ekran, document.body.firstChild);
    }
    return ekran;
  }

  function metniYaz() {
    if (!kok.classList.contains("acilis-bekliyor")) {
      return;
    }
    var ekran = ekraniBulVeyaKur();
    if (!ekran) {
      return;
    }
    var p = document.getElementById("acilis-metin");
    if (p && !kok.classList.contains("acilis-hata")) {
      p.textContent = metin;
    }
  }

  var gozcu = null;
  function acilisiKapat() {
    kok.classList.remove("acilis-bekliyor");
    kok.classList.remove("acilis-hata");
    kok.classList.remove("acilis-malaksor");
    if (typeof document.getElementById === "function") {
      var yenile = document.getElementById("acilis-yenile");
      if (yenile && typeof yenile.remove === "function") {
        yenile.remove();
      }
    }
    if (gozcu) {
      gozcu.disconnect();
      gozcu = null;
    }
  }

  function gozlemBaslat() {
    metniYaz();
    if (istasyonHazirMi()) {
      acilisiKapat();
      return;
    }
    if (typeof MutationObserver !== "function") {
      return;
    }
    gozcu = new MutationObserver(function () {
      if (!kok.classList.contains("acilis-bekliyor") || istasyonHazirMi()) {
        acilisiKapat();
      }
    });
    gozcu.observe(kok, { attributes: true, attributeFilter: ["class"] });
    if (document.body) {
      gozcu.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    }
  }

  if (document.body) {
    gozlemBaslat();
  } else if (typeof document.addEventListener === "function") {
    document.addEventListener("DOMContentLoaded", gozlemBaslat, { once: true });
  }

  if (typeof window.setTimeout === "function") {
    window.setTimeout(function () {
      if (!kok.classList.contains("acilis-bekliyor")) {
        return;
      }
      if (istasyonHazirMi()) {
        acilisiKapat();
        return;
      }
      kok.classList.add("acilis-hata");
      var ekran = ekraniBulVeyaKur();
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
