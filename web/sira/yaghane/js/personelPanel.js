// YD15 — Ofis paneli › Ayarlar ve tarife › "Personel" kartı.
// - KVKK / Sıfır Bilgi: personel adı ve görev notu yalnız tarayıcıda fabrika personel anahtarıyla
//   şifrelenir (personelAdSifrele, personelGorevSifrele); sunucu düz ad görmez.
// - Kart belirteci yalnız ekleme veya "Kartı yenile" anında bu sekmenin RAM'inde tutulur;
//   depolamaya yazılmaz, QR içeriğinde yalnız "zd-kart:1:<belirtec>" vardır (ad yoktur).
// - Destek oturumunda ve göç yoksa (ayar.iz.goc !== true) gizlidir, istek atılmaz.
// - Yetki: yonetimGerekli (yetkiKisitliMi iken yalnız uyarı gösterir, istek atılmaz).
// - CSP uyumlu: satır içi stil ve HTML yoktur.
import { personelAdCoz, personelAdSifrele, personelGorevCoz, personelGorevSifrele } from "./anahtar.js";
import { destekModu } from "./destekGorunum.js";
import { personelKart58Yazdir, personelKartA4Yazdir, qrTuvali } from "./fis.js";
import { kartQrMetni } from "./izHesap.js";
import { api, dugme, el } from "./ortak.js";
import { YETKI_MESAJI, yetkiKisitliMi } from "./yetki.js";

const pp = {
  yardim: null,
  veri: null,
  anahtarDurumu: null,
  personeller: [],
  yuklendiAnahtar: "",
  yukleniyor: false,
  ayarKap: null,
  eskiKap: null,
  duzenleId: null,
  silOnayId: null,
  yenileOnayId: null,
  sonKart: null,
  gonderiliyor: false,
};

function izGocVarMi(veri = pp.veri) {
  return Boolean(veri && veri.ayar && veri.ayar.iz && veri.ayar.iz.goc);
}

function gorunurMu(veri = pp.veri) {
  if (!veri || veri.cihaz || veri.destek || destekModu()) {
    return false;
  }
  if (!izGocVarMi(veri)) {
    return false;
  }
  return Boolean(veri.ben && veri.ben.rol === "ofis");
}

function kisaAd() {
  return pp.veri && pp.veri.yaghane ? pp.veri.yaghane.kisa_ad : "";
}

function fabrikaAdi() {
  return pp.veri && pp.veri.yaghane ? pp.veri.yaghane.ad : "Yağhane";
}

function aktifAnahtarIzi() {
  return pp.veri && pp.veri.ayar ? pp.veri.ayar.anahtar_izi || "" : "";
}

function personelAnahtarAl() {
  const d = pp.yardim && pp.yardim.durum ? pp.yardim.durum : {};
  return d.personelAnahtar || null;
}

function mesaj(metin, tur) {
  if (pp.yardim && pp.yardim.mesajGoster) {
    pp.yardim.mesajGoster(metin, tur);
  }
}

async function satirCoz(satir) {
  const anahtar = personelAnahtarAl();
  const iz = aktifAnahtarIzi();
  const izUygun = !iz || !satir.anahtar_izi || satir.anahtar_izi === iz;
  let ad = null;
  let gorev = null;
  if (anahtar && kisaAd() && izUygun) {
    ad = await personelAdCoz(anahtar, kisaAd(), satir.ad_sifreli);
    if (satir.gorev_sifreli) {
      gorev = await personelGorevCoz(anahtar, kisaAd(), satir.gorev_sifreli);
    }
  }
  return {
    id: Number(satir.id),
    ad: ad || "",
    gorev: gorev || "",
    cozulemedi: !ad,
    aktif: Boolean(satir.aktif),
    kisa_kod: satir.kisa_kod || "",
    anahtar_izi: satir.anahtar_izi || "",
  };
}

/** Sunucudan personel listesini çeker ve tarayıcıda çözer. */
export async function personelListesiYukle(zorla = false) {
  if (!gorunurMu() || yetkiKisitliMi(pp.veri)) {
    pp.personeller = [];
    return pp.personeller;
  }
  const anahtar = kisaAd() + "|" + aktifAnahtarIzi() + "|" + String(pp.anahtarDurumu || "");
  if (!zorla && pp.yuklendiAnahtar === anahtar) {
    return pp.personeller;
  }
  if (pp.yukleniyor) {
    return pp.personeller;
  }
  pp.yukleniyor = true;
  try {
    const r = await api("/api/yaghane/personel", "GET").catch(() => null);
    if (!r || r.status !== 200 || !r.body || !Array.isArray(r.body.personeller)) {
      return pp.personeller;
    }
    pp.personeller = await Promise.all(r.body.personeller.map(satirCoz));
    pp.yuklendiAnahtar = anahtar;
    pp.yukleniyor = false;
    kartlariCiz();
    return pp.personeller;
  } finally {
    pp.yukleniyor = false;
  }
}

async function personelEkleIslem(adHam, gorevHam, dugmeEl) {
  if (pp.gonderiliyor) {
    return;
  }
  const ad = String(adHam || "").trim();
  const gorev = String(gorevHam || "").trim();
  if (!ad) {
    mesaj("Personel adını yazın.", "hata");
    return;
  }
  const anahtar = personelAnahtarAl();
  if (pp.anahtarDurumu !== "tamam" || !anahtar || !kisaAd()) {
    mesaj("Fabrika anahtarı bu cihazda hazır değil; önce anahtarı yükleyin.", "hata");
    return;
  }
  pp.gonderiliyor = true;
  if (dugmeEl) {
    dugmeEl.disabled = true;
  }
  try {
    const adSifreli = await personelAdSifrele(anahtar, kisaAd(), ad);
    const gorevSifreli = gorev ? await personelGorevSifrele(anahtar, kisaAd(), gorev) : null;
    const govde = { ad_sifreli: adSifreli };
    if (gorevSifreli) {
      govde.gorev_sifreli = gorevSifreli;
    }
    const r = await api("/api/yaghane/personel", "POST", govde).catch(() => null);
    if (!r || r.status !== 201 || !r.body || !r.body.personel) {
      mesaj((r && r.body && r.body.mesaj) || "Personel eklenemedi.", "hata");
      return;
    }
    const cozulmus = await satirCoz(r.body.personel);
    pp.personeller.push(cozulmus);
    pp.sonKart = {
      id: cozulmus.id,
      ad: cozulmus.ad || ad,
      gorev: cozulmus.gorev || gorev,
      belirtec: r.body.kart ? r.body.kart.belirtec : "",
      kisaKod: r.body.kart ? r.body.kart.kisa_kod : cozulmus.kisa_kod,
    };
    mesaj(ad + " eklendi. QR kartı aşağıdan yazdırabilirsiniz.");
    kartlariCiz();
  } finally {
    pp.gonderiliyor = false;
    if (dugmeEl) {
      dugmeEl.disabled = false;
    }
  }
}

async function personelGuncelleIslem(kisi, yeniAd, yeniGorev) {
  if (pp.gonderiliyor) {
    return;
  }
  const ad = String(yeniAd || "").trim();
  const gorev = String(yeniGorev || "").trim();
  if (!ad) {
    mesaj("Personel adı boş olamaz.", "hata");
    return;
  }
  const anahtar = personelAnahtarAl();
  if (pp.anahtarDurumu !== "tamam" || !anahtar || !kisaAd()) {
    mesaj("Fabrika anahtarı hazır değil.", "hata");
    return;
  }
  pp.gonderiliyor = true;
  try {
    const adSifreli = await personelAdSifrele(anahtar, kisaAd(), ad);
    const gorevSifreli = gorev ? await personelGorevSifrele(anahtar, kisaAd(), gorev) : null;
    const r = await api("/api/yaghane/personel/" + kisi.id, "PUT", {
      ad_sifreli: adSifreli,
      gorev_sifreli: gorevSifreli,
    }).catch(() => null);
    if (!r || r.status !== 200 || !r.body || !r.body.personel) {
      mesaj((r && r.body && r.body.mesaj) || "Personel güncellenemedi.", "hata");
      return;
    }
    const cozulmus = await satirCoz(r.body.personel);
    const idx = pp.personeller.findIndex((x) => x.id === cozulmus.id);
    if (idx >= 0) {
      pp.personeller[idx] = cozulmus;
    }
    pp.duzenleId = null;
    mesaj("Personel bilgileri güncellendi.");
    kartlariCiz();
  } finally {
    pp.gonderiliyor = false;
  }
}

async function personelDurumDegistir(kisi, aktif) {
  if (pp.gonderiliyor) {
    return;
  }
  pp.gonderiliyor = true;
  try {
    const r = await api("/api/yaghane/personel/" + kisi.id, "PUT", { aktif: aktif ? 1 : 0 }).catch(() => null);
    if (!r || r.status !== 200 || !r.body || !r.body.personel) {
      mesaj((r && r.body && r.body.mesaj) || "Personel durumu değiştirilemedi.", "hata");
      return;
    }
    const cozulmus = await satirCoz(r.body.personel);
    const idx = pp.personeller.findIndex((x) => x.id === cozulmus.id);
    if (idx >= 0) {
      pp.personeller[idx] = cozulmus;
    }
    mesaj(aktif ? "Personel yeniden aktif edildi." : "Personel pasif yapıldı; açık nöbeti varsa kapatıldı.");
    kartlariCiz();
  } finally {
    pp.gonderiliyor = false;
  }
}

async function kartYenileIslem(kisi) {
  if (pp.gonderiliyor) {
    return;
  }
  pp.gonderiliyor = true;
  try {
    const r = await api("/api/yaghane/personel/" + kisi.id + "/kart-yenile", "POST", {}).catch(() => null);
    if (!r || r.status !== 200 || !r.body || !r.body.kart) {
      mesaj((r && r.body && r.body.mesaj) || "Kart yenilenemedi.", "hata");
      return;
    }
    kisi.kisa_kod = r.body.kart.kisa_kod || "";
    pp.yenileOnayId = null;
    pp.sonKart = {
      id: kisi.id,
      ad: kisi.ad || "Personel #" + kisi.id,
      gorev: kisi.gorev || "",
      belirtec: r.body.kart.belirtec,
      kisaKod: r.body.kart.kisa_kod,
    };
    mesaj("Yeni kart oluşturuldu; eski kart iptal edildi.");
    kartlariCiz();
  } finally {
    pp.gonderiliyor = false;
  }
}

async function personelSilIslem(kisi) {
  if (pp.gonderiliyor) {
    return;
  }
  pp.gonderiliyor = true;
  try {
    const r = await api("/api/yaghane/personel/" + kisi.id, "DELETE").catch(() => null);
    if (!r || r.status !== 200) {
      mesaj((r && r.body && r.body.mesaj) || "Personel silinemedi.", "hata");
      return;
    }
    pp.personeller = pp.personeller.filter((x) => x.id !== kisi.id);
    pp.silOnayId = null;
    if (pp.sonKart && pp.sonKart.id === kisi.id) {
      pp.sonKart = null;
    }
    mesaj("Personel kalıcı silindi; geçmiş izlerde “Silinmiş personel” yazar.");
    kartlariCiz();
  } finally {
    pp.gonderiliyor = false;
  }
}

function kartOnizlemeCiz(kart) {
  if (!pp.sonKart || !pp.sonKart.belirtec) {
    return;
  }
  const sk = pp.sonKart;
  const kutu = el("div", "personel-kart-onizleme");
  kutu.id = "personel-kart-onizleme";
  kutu.append(
    el("h3", null, "Personel QR kartı · " + sk.ad),
    el("p", "not", "Bu QR kodu yalnız şimdi görünür; yazdırın. QR içinde ad yer almaz, yalnız kart belirteci bulunur.")
  );
  const qr = qrTuvali(kartQrMetni(sk.belirtec));
  qr.className = "personel-kart-qr";
  qr.setAttribute("aria-label", "Personel QR kodu");
  kutu.append(qr);
  kutu.append(el("p", "personel-kart-kisa-kod", "Kart no: " + (sk.kisaKod || "–")));
  const veri = {
    fabrika: fabrikaAdi(),
    kisaAd: kisaAd(),
    ad: sk.ad,
    gorev: sk.gorev,
    belirtec: sk.belirtec,
    kisaKod: sk.kisaKod,
  };
  const dugmeler = el("div", "dugmeler");
  const btn58 = dugme("58 mm yazdır", "ana", () => personelKart58Yazdir(veri));
  btn58.dataset.personelYazdir = "58";
  const btnA4 = dugme("A4 yazdır", "", () => personelKartA4Yazdir(veri));
  btnA4.dataset.personelYazdir = "a4";
  const kapatBtn = dugme("Kapat", "kucuk", () => {
    pp.sonKart = null;
    kartlariCiz();
  });
  dugmeler.append(btn58, btnA4, kapatBtn);
  kutu.append(dugmeler);
  kart.append(kutu);
}

function kartIcerigiCiz(kart, sonek) {
  kart.textContent = "";
  const kisitli = yetkiKisitliMi(pp.veri);
  const anahtarYok = pp.anahtarDurumu !== "tamam" || !personelAnahtarAl();
  const h = el("h2", null, "Personel");
  h.id = "personel-baslik" + sonek;
  kart.append(h);
  kart.append(
    el(
      "p",
      "not",
      "Ortak tabletlerde nöbetle çalışan personeli ekleyin. İsimler fabrika anahtarıyla şifrelenir; QR kartta ad yer almaz."
    )
  );
  if (kisitli) {
    kart.append(el("p", "not", YETKI_MESAJI));
    return;
  }
  if (anahtarYok) {
    kart.append(el("p", "not", "Personel eklemek ve isimleri görmek için önce fabrika anahtarını yükleyin."));
  }

  const form = el("form", "personel-form");
  form.id = "personel-ekle-form" + sonek;
  const adKutu = el("div", "cihaz-form-alan");
  const adEtiket = el("label", null, "Ad soyad");
  const adGiris = el("input");
  adGiris.id = "personel-ad" + sonek;
  adGiris.maxLength = 40;
  adGiris.placeholder = "Örn. Ahmet Kaya";
  adGiris.disabled = anahtarYok;
  adEtiket.htmlFor = adGiris.id;
  adKutu.append(adEtiket, adGiris);

  const gorevKutu = el("div", "cihaz-form-alan");
  const gorevEtiket = el("label", null, "Görev (isteğe bağlı)");
  const gorevGiris = el("input");
  gorevGiris.id = "personel-gorev" + sonek;
  gorevGiris.maxLength = 80;
  gorevGiris.placeholder = "Örn. Kantar / Havuz";
  gorevGiris.disabled = anahtarYok;
  gorevEtiket.htmlFor = gorevGiris.id;
  gorevKutu.append(gorevEtiket, gorevGiris);

  const ekleBtn = el("button", "ana", "Personel ekle");
  ekleBtn.id = "personel-ekle-dugme" + sonek;
  ekleBtn.type = "submit";
  ekleBtn.disabled = anahtarYok;
  form.append(adKutu, gorevKutu, ekleBtn);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    await personelEkleIslem(adGiris.value, gorevGiris.value, ekleBtn);
    adGiris.value = "";
    gorevGiris.value = "";
  });
  kart.append(form);

  kartOnizlemeCiz(kart);

  const liste = el("div", "personel-liste");
  liste.id = "personel-liste" + sonek;
  if (pp.yukleniyor && pp.personeller.length === 0) {
    liste.append(el("p", "not", "Personel listesi yükleniyor…"));
  } else if (pp.personeller.length === 0) {
    liste.append(el("p", "not", "Henüz personel eklenmedi."));
  } else {
    for (const kisi of pp.personeller) {
      const satir = el("div", "personel-satir" + (kisi.aktif ? "" : " pasif"));
      satir.dataset.personelId = String(kisi.id);
      if (pp.duzenleId === kisi.id) {
        const dForm = el("form", "personel-duzenle-form");
        const dAd = el("input");
        dAd.maxLength = 40;
        dAd.value = kisi.ad;
        dAd.setAttribute("aria-label", "Personel adı");
        const dGor = el("input");
        dGor.maxLength = 80;
        dGor.value = kisi.gorev;
        dGor.placeholder = "Görev";
        dGor.setAttribute("aria-label", "Görev");
        const kBtn = el("button", "ana kucuk", "Kaydet");
        kBtn.type = "submit";
        const vBtn = dugme("Vazgeç", "kucuk", () => {
          pp.duzenleId = null;
          kartlariCiz();
        });
        dForm.append(dAd, dGor, kBtn, vBtn);
        dForm.addEventListener("submit", async (olay) => {
          olay.preventDefault();
          await personelGuncelleIslem(kisi, dAd.value, dGor.value);
        });
        satir.append(dForm);
      } else {
        const bilgi = el("div", "personel-satir-bilgi");
        const adMetin = kisi.cozulemedi ? "İsim bu cihazda açılamıyor" : kisi.ad;
        bilgi.append(el("span", "personel-satir-ad", adMetin));
        const meta = [];
        if (kisi.gorev) {
          meta.push(kisi.gorev);
        }
        meta.push(kisi.aktif ? "Aktif" : "Pasif");
        if (kisi.kisa_kod) {
          meta.push("Kart no: " + kisi.kisa_kod);
        }
        bilgi.append(el("span", "personel-satir-meta", meta.join(" · ")));

        const islem = el("div", "personel-satir-islemler");
        const duzBtn = dugme("Düzenle", "kucuk", () => {
          pp.duzenleId = kisi.id;
          pp.silOnayId = null;
          pp.yenileOnayId = null;
          kartlariCiz();
        });
        duzBtn.disabled = anahtarYok;
        islem.append(duzBtn);

        if (pp.yenileOnayId === kisi.id) {
          const yOnay = dugme("Evet, eski kart iptal olsun", "ana kucuk", () => kartYenileIslem(kisi));
          yOnay.dataset.personelKartOnay = String(kisi.id);
          const yVaz = dugme("Vazgeç", "kucuk", () => {
            pp.yenileOnayId = null;
            kartlariCiz();
          });
          islem.append(yOnay, yVaz);
        } else {
          const yBtn = dugme("Kartı yenile", "kucuk", () => {
            pp.yenileOnayId = kisi.id;
            pp.silOnayId = null;
            kartlariCiz();
          });
          yBtn.dataset.personelKartYenile = String(kisi.id);
          islem.append(yBtn);
        }

        const durumBtn = dugme(kisi.aktif ? "Pasif yap" : "Aktif yap", "kucuk", () =>
          personelDurumDegistir(kisi, !kisi.aktif)
        );
        durumBtn.dataset.personelDurum = String(kisi.id);
        islem.append(durumBtn);

        if (pp.silOnayId === kisi.id) {
          const sOnay = dugme("Evet, kalıcı sil", "tehlike kucuk", () => personelSilIslem(kisi));
          sOnay.dataset.personelSilOnay = String(kisi.id);
          const sVaz = dugme("Vazgeç", "kucuk", () => {
            pp.silOnayId = null;
            kartlariCiz();
          });
          islem.append(sOnay, sVaz);
        } else {
          const sBtn = dugme("Sil", "tehlike kucuk", () => {
            pp.silOnayId = kisi.id;
            pp.yenileOnayId = null;
            kartlariCiz();
          });
          sBtn.dataset.personelSil = String(kisi.id);
          islem.append(sBtn);
        }
        satir.append(bilgi, islem);
      }
      liste.append(satir);
    }
  }
  kart.append(liste);
}

function eskiKapKur() {
  if (typeof document === "undefined" || document.documentElement.classList.contains("yeni-panel")) {
    return null;
  }
  if (pp.eskiKap && pp.eskiKap.isConnected) {
    return pp.eskiKap;
  }
  const hedef = document.getElementById("cihazlar-kart") || document.getElementById("ayar-form");
  if (!hedef) {
    return null;
  }
  const kart = el("section", "kart");
  kart.id = "personel-kart-eski";
  hedef.after(kart);
  pp.eskiKap = kart;
  return kart;
}

function kartlariCiz() {
  const goster = gorunurMu();
  if (pp.ayarKap) {
    pp.ayarKap.classList.toggle("gizli", !goster);
    if (goster) {
      kartIcerigiCiz(pp.ayarKap, "");
    } else {
      pp.ayarKap.textContent = "";
    }
  }
  const eski = eskiKapKur();
  if (eski) {
    eski.classList.toggle("gizli", !goster);
    if (goster) {
      kartIcerigiCiz(eski, "-eski");
    } else {
      eski.textContent = "";
    }
  }
}

/** Yeni panel Ayarlar sayfasına eklenecek Personel kart kabı. */
export function personelAyarKabi() {
  if (pp.ayarKap) {
    return pp.ayarKap;
  }
  const kart = el("section", "kart gizli");
  kart.id = "personel-kart";
  kart.setAttribute("aria-labelledby", "personel-baslik");
  pp.ayarKap = kart;
  return kart;
}

/** ofis.js açılışta bir kez bağlar. */
export function personelBagla(yardim) {
  pp.yardim = yardim || null;
}

/** ofis.js her /gun yüklemesinden sonra çağırır. */
export async function personelVerisi(veri, anahtarDurumu) {
  pp.veri = veri || null;
  pp.anahtarDurumu = anahtarDurumu || null;
  kartlariCiz();
  if (gorunurMu() && !yetkiKisitliMi(pp.veri)) {
    await personelListesiYukle(false);
  }
}
