// Ofis paneli görünüm seçimi (T1). Varsayılan ESKİ görünümdür (hasat sezonu); yeni sol menülü panel isteğe bağlı.
// Sayfa çizilmeden önce <head> içinde (modül değil) çalışır: yeni görünüm seçiliyse <html>'e "yeni-panel" sınıfı
// konur; panel.js düzeni kurunca "panel-hazir" ekler (o ana dek içerik gizli kalır, eski düzen bir an görünmez).
// Seçim sırası: ?gorunum=yeni|eski (bu tarayıcıya kaydedilir) > localStorage "zs_gorunum" > eski.
// Aynı kural panel-menu.js → adresGorunumu ile sınanır. Sunucuya hiçbir şey gitmez.
(function () {
  "use strict";
  var ANAHTAR = "zs_gorunum";
  var YEDEK_MS = 3000;

  function depo() {
    try {
      return window.localStorage;
    } catch (e) {
      return null;
    }
  }

  function adrestenSecim() {
    var deger = null;
    try {
      deger = new URLSearchParams(window.location.search).get("gorunum");
    } catch (e) {
      deger = null;
    }
    if (deger === "yeni" || deger === "eski") {
      return deger;
    }
    return null;
  }

  function kayitliSecim(d) {
    if (!d) {
      return null;
    }
    try {
      return d.getItem(ANAHTAR);
    } catch (e) {
      return null;
    }
  }

  function kaydet(d, deger) {
    if (!d) {
      return;
    }
    try {
      d.setItem(ANAHTAR, deger);
    } catch (e) {
      // depolama kapalıysa seçim yalnız bu açılış için geçerli
    }
  }

  var d = depo();
  var secim = adrestenSecim();
  if (secim) {
    kaydet(d, secim);
  } else {
    secim = kayitliSecim(d) === "yeni" ? "yeni" : "eski";
  }
  if (secim !== "yeni") {
    return;
  }
  var kok = document.documentElement;
  kok.classList.add("yeni-panel");
  // panel.js yüklenemezse içerik sonsuza dek gizli kalmasın.
  window.setTimeout(function () {
    kok.classList.add("panel-hazir");
  }, YEDEK_MS);
})();
