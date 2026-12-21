// Ofis paneli görünüm seçimi (T1). Varsayılan ESKİ görünümdür (hasat sezonu); yeni sol menülü panel isteğe bağlı.
// Sayfa çizilmeden önce <head> içinde (modül değil) çalışır: yeni görünüm seçiliyse <html>'e "yeni-panel" sınıfı
// konur; panel.js düzeni kurunca "panel-hazir" ekler (o ana dek içerik gizli kalır, eski düzen bir an görünmez).
// Seçim sırası: ?gorunum=yeni|eski (bu tarayıcıya kaydedilir) > localStorage "zd_gorunum" > eski.
// "zd_" önekli anahtar çıkışta silinmez (kişisel veri değil). T1'deki "zs_gorunum" bir kez okunup aktarılır.
// Aynı kurallar panel-menu.js → adresGorunumu ve gorunumAktar ile sınanır. Sunucuya hiçbir şey gitmez.
(function () {
  "use strict";
  var ANAHTAR = "zd_gorunum";
  var ESKI_ANAHTAR = "zs_gorunum";
  var SAHA_ANAHTAR = "zd_saha_modu";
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

  // T1 adından bir kez aktarım (panel-menu.js → gorunumAktar ile aynı kural).
  function eskiAdiAktar(d) {
    if (!d) {
      return;
    }
    try {
      var eski = d.getItem(ESKI_ANAHTAR);
      if (eski === null) {
        return;
      }
      if (d.getItem(ANAHTAR) === null && (eski === "yeni" || eski === "eski")) {
        d.setItem(ANAHTAR, eski);
      }
      d.removeItem(ESKI_ANAHTAR);
    } catch (e) {
      // depolama kapalıysa aktarılacak bir şey yok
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
  eskiAdiAktar(d);
  var secim = adrestenSecim();
  if (secim) {
    anahtarKaydet(d, ANAHTAR, secim);
  } else {
    secim = kayitliAnahtar(d, ANAHTAR) === "yeni" ? "yeni" : "eski";
  }
  if (secim !== "yeni") {
    return;
  }
  kok.classList.add("yeni-panel");
  // Saha modu (T15 + YD17.1 K6): yalnız yeni görünümde geçerlidir; ?saha=1|0 > localStorage "zd_saha_modu" > AÇIK.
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
  // panel.js yüklenemezse içerik sonsuza dek gizli kalmasın.
  window.setTimeout(function () {
    kok.classList.add("panel-hazir");
  }, YEDEK_MS);
})();
