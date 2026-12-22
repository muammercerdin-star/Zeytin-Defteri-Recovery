// Elle giriş: yağhane adı (tam ya da parçası) + 4 haneli kod + ikinci bilgi (telefonun son 2 hanesi, kasa/çuval sayısı ya da dökmede kilo).
const EK_ALAN = {
  tel: {
    etiket: "Telefon numaranın son 2 rakamı",
    yerTutucu: "Ör. 42",
    girisTipi: "numeric",
  },
  kasa: {
    etiket: "Kaç kasa ya da çuval getirdin?",
    yerTutucu: "Ör. 12",
    girisTipi: "numeric",
  },
  dokme: {
    etiket: "Dökme zeytin kilosu (kg)",
    yerTutucu: "Ör. 2400",
    girisTipi: "decimal",
  },
};

const AD_ANAHTARI = "zs_bul_fabrika";

function adOku() {
  try {
    return String(window.localStorage.getItem(AD_ANAHTARI) || "").slice(0, 80);
  } catch {
    return "";
  }
}

function adSakla(ad) {
  try {
    window.localStorage.setItem(AD_ANAHTARI, ad);
  } catch {
    // depolama kapalıysa her seferinde yazılır
  }
}

const form = document.getElementById("form");
const mesaj = document.getElementById("mesaj");
const ekEtiket = document.getElementById("ek-etiket");
const ekTur = document.getElementById("ek-tur");

function ekAlanGuncelle(tur) {
  const ayar = EK_ALAN[tur] || EK_ALAN.tel;
  if (ekEtiket) {
    ekEtiket.textContent = ayar.etiket;
  }
  if (form && form.ek) {
    form.ek.placeholder = ayar.yerTutucu;
    form.ek.setAttribute("inputmode", ayar.girisTipi);
  }
}

if (ekTur) {
  ekTur.addEventListener("change", (olay) => {
    const hedef = olay.target;
    if (hedef && hedef.name === "ek_tur") {
      ekAlanGuncelle(hedef.value);
    }
  });
}

const parametre = (new URLSearchParams(window.location.search).get("f") || "").trim().toLocaleLowerCase("tr-TR");
if (parametre && parametre.length >= 2 && parametre.length <= 80 && !/[\r\n<>]/.test(parametre)) {
  form.fabrika.value = parametre;
  form.kod.focus();
} else {
  // YD26: yağhane adı bu telefonda hatırlanır (kişisel veri değil); ikinci girişte yalnız kod yazılır.
  const kayitli = adOku();
  if (kayitli) {
    form.fabrika.value = kayitli;
  }
}

form.addEventListener("submit", async (olay) => {
  olay.preventDefault();
  mesaj.classList.add("gizli");
  const govde = {
    fabrika: form.fabrika.value.trim(),
    kod: form.kod.value.trim(),
    ek: form.ek.value.trim(),
  };
  let r = null;
  try {
    r = await fetch("/api/sira/bul", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(govde),
      credentials: "omit",
    });
  } catch {
    mesaj.textContent = "İnternet bağlantısı yok.";
    mesaj.classList.remove("gizli");
    return;
  }
  const body = await r.json().catch(() => null);
  if (r.ok && body && body.token) {
    adSakla(govde.fabrika);
    window.location.href = "/s/" + body.token;
    return;
  }
  mesaj.textContent = (body && body.mesaj) || "Sıra bulunamadı.";
  mesaj.classList.remove("gizli");
});
