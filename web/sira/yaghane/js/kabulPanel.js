import { secici, getirilen } from "./bidon.js";
// YD12 — Mal kabul akışı arayüzü: araç kabulü → isim bekleyen araçlar → mal sahibi (parça) formu,
// box darası, geldiği yer (şifreli), getirilen bidon ve tahmini yağ uyarısı, satır/teslim ayrıntısı.
// Kabul akışı kapalıyken (kabul_acik = 0) yalnız Ayarlar'da açma-kapama kartı görünür; göç yoksa hiçbir şey eklenmez.
// CSP: satır içi stil ve HTML yok; ad, plaka ve geldiği yer yalnız bellekte çözülür, depoya yazılmaz.
import { plakaCoz, plakaSifrele, yerCoz } from "./anahtar.js";
import { ureticiAra } from "./cari.js";
import { destekModu } from "./destekGorunum.js";
import {
  BIDON_LITRELERI,
  KABUL_KAPLAR,
  KABUL_KAP_ETIKET,
  bidonOzeti,
  bidonUyarisi,
  boxDaraHesapla,
  kabulParcaGovdesi,
  satirDaraBekliyorMu,
  sonYerOnerileri,
} from "./kabulHesap.js";
import { plakaBicimle, sayiOku, serialSupported } from "./kantar.js";
import { brutDenetle, icerdekiAracBul, plakaYazisi } from "./kantarBekleyen.js";
import {
  brutOnayKutusuDoldur,
  formuGonder,
  icerdeKutusuDoldur,
  kantarKabulSlotBagla,
  kantarKararliOku,
  kantarPlakaOnerileri,
  kantarPlakasi,
  kantarSayfaYenile,
  kantarSiraDarasiniKapat,
} from "./kantarPanel.js";
import { ureticiListesiAl, ureticilerYukle } from "./kasa.js";
import { islemKimligi } from "./kuyruk.js";
import { adKutusuBagla } from "./adKutusu.js";
import { api, dugme, el, kg, saat, tartimYazi, yagsizNotu } from "./ortak.js";
import { smsKayitGonderKabul } from "./sms.js";
import { smsAcikMi } from "./smsHesap.js";
import { belirsizKutusuKur, formuKilitle, tekSeferOlustur } from "./tekSeferGonder.js";
import { telefonOzelligiAcik, ureticiTelefonKaydet } from "./ureticiTelefon.js";
import { YETKI_MESAJI, yetkiKisitliMi } from "./yetki.js";

const kb = {
  yardim: null,
  veri: null,
  anahtarDurumu: null,
  yerler: new Map(),
  plakalar: new Map(),
  acikKabulId: null,
  seciliTur: "dokme",
  onDaraKabulId: null,
  sonEklenen: null,
  ayrintiAcik: new Set(),
  ayarKap: null,
  eskiAyarKap: null,
  bolumKap: null,
  kantarSlot: null,
  ureticiYuklendiIzi: "",
  formDurum: null,
  sonKabulOnay: null,
  sonDaraOnay: null,
  daraOdakBekliyor: false,
  kilitliIs: 0,
  aracAcTaslak: null,
  parcaTaslak: null,
  daraTaslak: null,
  ts: {
    aracAc: tekSeferOlustur(),
    parca: tekSeferOlustur(),
    dara: tekSeferOlustur(),
    kapat: tekSeferOlustur(),
    iptal: tekSeferOlustur(),
  },
};

function kbHerhangiBelirsizMi() {
  return Object.values(kb.ts).some((t) => t.belirsizMi());
}

function kbHerhangiGonderiliyorMi() {
  return kb.kilitliIs > 0 || Object.values(kb.ts).some((t) => t.gonderiliyorMu());
}

/** Kayıt yazıldıktan sonraki bekleme (SMS, liste yenileme) boyunca ikinci gönderim başlamaz. */
async function kbKilitliBekle(is) {
  kb.kilitliIs += 1;
  try {
    return await is();
  } finally {
    kb.kilitliIs -= 1;
  }
}

function kbKilitliYukle() {
  return kbKilitliBekle(() => kb.yardim.yukle());
}

async function kbBelirsizBirak() {
  kb.aracAcTaslak = null;
  kb.parcaTaslak = null;
  kb.daraTaslak = null;
  kb.onDaraKabulId = null;
  if (kb.yardim && kb.yardim.yukle) {
    await kbKilitliYukle();
  }
  bolumleriCiz(true);
}

async function kbGenelYenidenDene(takip) {
  if (kbHerhangiGonderiliyorMi()) {
    return;
  }
  const sonuc = await takip.gonder({ cagir: api });
  if (sonuc.durum !== "kesin") {
    bolumleriCiz(true);
    return;
  }
  const r = sonuc.yanit;
  await kbBelirsizBirak();
  if (r.status >= 200 && r.status < 300) {
    mesaj("Bekleyen kayıt tamamlandı; listeden kontrol et.");
    return;
  }
  mesaj((r.body && r.body.mesaj) || "Bekleyen kayıt yapılamadı; listeden kontrol et.", "uyari");
}

/** Belirsiz kayıt var ama bu alanda kutusu yoksa (araç listeden düştü, form kapandı) genel kutu konur; çıkışsız kalınmaz. */
function kutusuzBelirsizGoster(kap) {
  if (!kap || !kbHerhangiBelirsizMi() || kap.querySelector("[data-ts-belirsiz]")) {
    return;
  }
  const takip = Object.values(kb.ts).find((t) => t.belirsizMi());
  const kutu = belirsizKutusuKur({
    takip,
    onYenidenDene: () => kbGenelYenidenDene(takip),
    onVazgec: kbBelirsizBirak,
    onDurumDegisti: () => bolumleriCiz(true),
    anaDugmeSinif: "ana kucuk",
    ikincilDugmeSinif: "kucuk",
  });
  if (kap.firstChild && typeof kap.insertBefore === "function") {
    kap.insertBefore(kutu, kap.firstChild);
    return;
  }
  kap.append(kutu);
}

function $(id) {
  return document.getElementById(id);
}

function kabulAyari() {
  return (kb.veri && kb.veri.ayar && kb.veri.ayar.kabul) || null;
}

export function kabulGocVarMi(veri = kb.veri) {
  return Boolean(veri && veri.ayar && veri.ayar.kabul && veri.ayar.kabul.goc);
}

export function kabulAcikMi(veri = kb.veri) {
  return Boolean(veri && veri.ayar && veri.ayar.kabul && veri.ayar.kabul.acik);
}

function kisaAd() {
  return kb.veri && kb.veri.yaghane ? kb.veri.yaghane.kisa_ad : "";
}

function anahtarDurumuHazir() {
  return kb.anahtarDurumu === "tamam";
}

function anahtarlarAl() {
  const d = kb.yardim && kb.yardim.durum ? kb.yardim.durum : {};
  return {
    ad: d.anahtar || null,
    liste: d.listeHam || null,
    veri: d.veriAnahtar || null,
    plaka: d.plakaAnahtar || null,
    yer: d.yerAnahtar || null,
  };
}

function mesaj(metin, tur, ek) {
  if (kb.yardim && kb.yardim.mesajGoster) {
    kb.yardim.mesajGoster(metin, tur, ek);
  }
}

function sayiMetin(v) {
  if (v === null || v === undefined || v === "") {
    return "";
  }
  return Number(v).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
}

function girisMetni(n) {
  if (n === null || n === undefined || n === "") {
    return "";
  }
  return String(n).replace(".", ",");
}

// ---------------------------------------------------------------- bellek önbelleği (yer ve plaka çözümü)

async function yerCozSatir(s) {
  const a = anahtarlarAl().yer;
  if (!s || !s.yer_sifreli || !a || !kisaAd()) {
    return "";
  }
  if (!kb.yerler.has(s.yer_sifreli)) {
    const acik = await yerCoz(a, kisaAd(), s.yer_sifreli);
    kb.yerler.set(s.yer_sifreli, acik || "");
  }
  return kb.yerler.get(s.yer_sifreli) || "";
}

async function plakaCozNesne(o) {
  const a = anahtarlarAl().plaka;
  if (!o || !o.plaka_sifreli || !a || !kisaAd()) {
    return "";
  }
  if (!kb.plakalar.has(o.plaka_sifreli)) {
    const acik = await plakaCoz(a, kisaAd(), o.plaka_sifreli);
    kb.plakalar.set(o.plaka_sifreli, acik || "");
  }
  return kb.plakalar.get(o.plaka_sifreli) || "";
}

export function kabulYeri(s) {
  if (!s || !s.yer_sifreli) {
    return "";
  }
  return kb.yerler.get(s.yer_sifreli) || "";
}

export function kabulPlakasi(o) {
  if (!o || !o.plaka_sifreli) {
    return "";
  }
  return kb.plakalar.get(o.plaka_sifreli) || kantarPlakasi(o) || "";
}

export function kabulYerHaritasiAl() {
  return kb.yerler;
}

export function kabulPlakaHaritasiAl() {
  return kb.plakalar;
}

export function kabulBidonEksikLt(s) {
  const ayar = kabulAyari();
  if (!s) {
    return 0;
  }
  const u = bidonUyarisi({
    netKg: s.kg,
    bidonAdet: s.bidon_adet,
    bidonLt: s.bidon_lt,
    sezonRandiman: ayar ? ayar.sezon_randiman : null,
    gercekYagLt: s.yag_kg,
    daraBekliyor: satirDaraBekliyorMu(s),
  });
  return u ? u.eksikLt : 0;
}

// ---------------------------------------------------------------- Ayarlar kartı (#kabul-ayar-kart)

function ayarKartiCiz(kap) {
  if (!kap) {
    return;
  }
  const goc = kabulGocVarMi();
  kap.classList.toggle("gizli", !goc);
  if (!goc) {
    kap.textContent = "";
    return;
  }
  const odak = typeof document !== "undefined" ? document.activeElement : null;
  if (odak && kap.contains(odak) && (odak.tagName === "INPUT" || odak.tagName === "SELECT")) {
    return;
  }
  const ayar = kabulAyari() || {};
  const kisitli = yetkiKisitliMi(kb.veri);
  kap.textContent = "";
  const baslik = el("h2", null, "Mal kabul akışı");
  baslik.id = "kabul-ayar-baslik";
  kap.append(baslik);
  kap.append(
    el(
      "p",
      "not",
      "Açınca ofis ve kantar tabletinde araç kabulü → isim bekleyen araçlar → mal sahibi (parça) akışı, box darası, geldiği yer ve getirilen bidon uyarısı açılır. Kapalıyken mevcut ekranlar değişmez."
    )
  );
  if (kisitli) {
    kap.append(el("p", "not yetki-not", YETKI_MESAJI));
  }
  const form = el("form", "kabul-ayar-form");
  form.noValidate = true;
  const acikKutu = el("input");
  acikKutu.type = "checkbox";
  acikKutu.id = kap === kb.eskiAyarKap ? "kabul-acik-eski" : "kabul-acik";
  acikKutu.checked = Boolean(ayar.acik);
  acikKutu.disabled = kisitli;
  const acikEtiket = el("label", "secim-satir");
  acikEtiket.htmlFor = acikKutu.id;
  acikEtiket.append(acikKutu, document.createTextNode(" Kabul akışını aç"));

  const daraAlan = el("div", "kabul-alan");
  const daraEtiket = el("label", null, "Box darası (kg, boş bırakılabilir)");
  const daraGiris = el("input");
  daraGiris.type = "text";
  daraGiris.inputMode = "decimal";
  daraGiris.id = kap === kb.eskiAyarKap ? "kabul-box-dara-eski" : "kabul-box-dara";
  daraEtiket.htmlFor = daraGiris.id;
  daraGiris.placeholder = "örn. 35";
  daraGiris.value = ayar.box_dara_kg === null || ayar.box_dara_kg === undefined ? "" : girisMetni(ayar.box_dara_kg);
  daraGiris.disabled = kisitli;
  daraAlan.append(daraEtiket, daraGiris);

  const dugmeler = el("div", "dugmeler");
  const kaydet = el("button", "ana", "Kaydet");
  kaydet.type = "submit";
  kaydet.disabled = kisitli;
  if (kisitli) {
    kaydet.setAttribute("aria-disabled", "true");
    kaydet.title = YETKI_MESAJI;
  }
  dugmeler.append(kaydet);
  form.append(acikEtiket, daraAlan, dugmeler);

  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (kisitli) {
      return;
    }
    const govde = {};
    const yeniAcik = acikKutu.checked ? 1 : 0;
    if (yeniAcik !== (ayar.acik ? 1 : 0)) {
      govde.kabul_acik = yeniAcik;
    }
    const hamDara = daraGiris.value.trim();
    let yeniDara = null;
    if (hamDara !== "") {
      const okunan = sayiOku(hamDara);
      if (okunan === null || okunan < 0 || okunan > 500) {
        mesaj("Box darası 0 ile 500 kg arasında olmalı (boş bırakılabilir).", "hata");
        return;
      }
      yeniDara = Math.round(okunan * 100) / 100;
    }
    const eskiDara = ayar.box_dara_kg === undefined ? null : ayar.box_dara_kg;
    if (yeniDara !== eskiDara) {
      govde.box_dara_kg = yeniDara;
    }
    if (Object.keys(govde).length === 0) {
      mesaj("Değişiklik yok.");
      return;
    }
    kaydet.disabled = true;
    try {
      const r = await api("/api/yaghane/ayar", "PUT", govde).catch(() => null);
      if (!r || r.status !== 200) {
        mesaj((r && r.body && r.body.mesaj) || "Kabul ayarı kaydedilemedi.", "hata");
        return;
      }
      document.activeElement.blur();
      mesaj("Kabul ayarı kaydedildi.");
      if (kb.yardim && kb.yardim.yukle) {
        await kb.yardim.yukle();
      }
      bolumleriCiz(true);
    } finally {
      kaydet.disabled = false;
    }
  });
  kap.append(form);
}

/** panel.js Ayarlar sayfası için kabul ayar kartı. */
export function kabulAyarKabi() {
  const kap = el("section", "kart kabul-ayar-kart gizli");
  kap.id = "kabul-ayar-kart";
  kap.setAttribute("aria-labelledby", "kabul-ayar-baslik");
  kb.ayarKap = kap;
  ayarKartiCiz(kap);
  return kap;
}

// ---------------------------------------------------------------- Araç kabulü açma formu

/** YD21 (A1): plaka → içerideki kayıt (sıradaki açık tartım ya da isim bekleyen kabul); yoksa null. */
function kabulIcerdekiArac(yazilan) {
  const veri = kb.veri || {};
  return icerdekiAracBul(yazilan, veri.sira, veri.kabuller, (o) => kabulPlakasi(o) || kantarPlakasi(o));
}

/** YD21 (A2): içerideki kabulün kaydını açar (dökme ve darası yoksa dara formu, değilse mal sahibi formu). */
function kabulKaydinaGit(id) {
  const kabuller = kb.veri && Array.isArray(kb.veri.kabuller) ? kb.veri.kabuller : [];
  const k = kabuller.find((x) => Number(x.id) === Number(id) && x.durum === "isim_bekliyor");
  if (!k) {
    return;
  }
  if (k.tur === "dokme" && (k.dara_kg === null || k.dara_kg === undefined)) {
    kb.onDaraKabulId = k.id;
    kb.daraOdakBekliyor = true;
    kantarSiraDarasiniKapat();
  } else {
    kb.acikKabulId = k.id;
    kb.sonEklenen = null;
  }
  bolumleriCiz(true);
  kabulSatiriGoster(k.id);
}

/** Açılan kabul satırını ekranda görünür yere getirir ve kısa süre işaretler. */
function kabulSatiriGoster(id) {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return;
  }
  window.setTimeout(() => {
    const adaylar = [...document.querySelectorAll('[data-kabul-id="' + Number(id) + '"]')];
    const satir = adaylar.find((x) => x.offsetParent !== null) || adaylar[0];
    if (!satir) {
      return;
    }
    if (satir.scrollIntoView) {
      satir.scrollIntoView({ block: "center" });
    }
    satir.classList.add("ara-vurgu");
    window.setTimeout(() => satir.classList.remove("ara-vurgu"), 2500);
  }, 0);
}

function alanKur(etiketMetni, id, giris) {
  const kap = el("div", "kabul-alan");
  const l = el("label", null, etiketMetni);
  l.htmlFor = id;
  giris.id = id;
  kap.append(l, giris);
  return kap;
}

/**
 * Araç kabulü açma formu. opts (YD21, Kantar sayfası): { tur: "dokme" | "parcali", ortak: plaka ve brüt (seçim
 * değişince korunur) }; o zaman tür düğmeleri çıkmaz, brüt iki formdaki gibi denetlenir (B6). /kabul gövdesi aynıdır.
 */
function aracAcKarti(onek, opts = null) {
  const kantarKipi = Boolean(opts && opts.tur);
  const ortak = kantarKipi && opts.ortak ? opts.ortak : null;
  const kart = el("div", "kabul-alt-kart" + (kantarKipi ? " kabul-kantar-form" : ""));
  if (!kantarKipi) {
    kart.append(el("h3", null, "Araç geldi, tart"));
  }

  const turKap = el("div", "kabul-tur-secim");
  turKap.setAttribute("role", "group");
  turKap.setAttribute("aria-label", "Araç türü");

  const form = el("form");
  form.noValidate = true;

  const plakaGiris = el("input");
  plakaGiris.type = "text";
  plakaGiris.maxLength = 24;
  plakaGiris.autocomplete = "off";
  plakaGiris.placeholder = "örn. 45 ABC 123";

  const oneriKap = el("div", "kabul-cipler gizli");
  const brutGiris = el("input");
  brutGiris.type = "text";
  brutGiris.inputMode = "decimal";
  brutGiris.autocomplete = "off";
  brutGiris.placeholder = "örn. 2500";
  let tartimKaynak = "ELLE";

  const brutEtiket = el("label", null, "Brüt kg");
  if (ortak) {
    plakaGiris.value = ortak.plaka || "";
    brutGiris.value = ortak.brut || "";
  } else if (kb.aracAcTaslak && kb.aracAcTaslak.onek === onek) {
    plakaGiris.value = kb.aracAcTaslak.plaka || "";
    brutGiris.value = kb.aracAcTaslak.brut || "";
  }
  let brutOnay = ortak ? ortak.brutOnay ?? null : null;
  const brutOnayKap = el("div", "panel-kantar-brut-onay gizli");
  brutOnayKap.setAttribute("role", "alert");
  brutEtiket.htmlFor = onek + "-brut";
  brutGiris.id = onek + "-brut";

  const brutKap = el("div", "kabul-alan");
  brutKap.append(brutEtiket, brutGiris);

  const dugmeSatir = el("div", "dugmeler");
  if (serialSupported()) {
    dugmeSatir.append(
      dugme("Kantardan al", "kucuk", () => {
        const ok = kantarKararliOku();
        if (ok.hata) {
          mesaj(ok.hata, "uyari");
          return;
        }
        brutGiris.value = girisMetni(ok.kg);
        tartimKaynak = "KANTAR";
        if (ortak) {
          ortak.brut = brutGiris.value;
          ortak.brutOnay = null;
        }
      })
    );
  }
  const gonderMetni = !kantarKipi ? "Araç geldi, tart" : opts.tur === "dokme" ? "Brütü kaydet · ismi gelince sıraya al" : "Aracı aç · mal sahiplerini gir";
  const gonderBtn = el("button", "ana", gonderMetni);
  gonderBtn.type = "submit";
  dugmeSatir.append(gonderBtn);

  const seciliTur = () => (kantarKipi ? opts.tur : kb.seciliTur);
  const turGuncelle = () => {
    const dokme = seciliTur() === "dokme";
    dokmeBtn.className = "kabul-tur-dugme" + (dokme ? " ana" : "");
    dokmeBtn.setAttribute("aria-pressed", dokme ? "true" : "false");
    parcaliBtn.className = "kabul-tur-dugme" + (dokme ? "" : " ana");
    parcaliBtn.setAttribute("aria-pressed", dokme ? "false" : "true");
    if (kantarKipi) {
      brutEtiket.textContent = dokme ? "Brüt (dolu araç) · kg" : "Brüt (dolu araç) · kg (isteğe bağlı)";
    } else {
      brutEtiket.textContent = dokme ? "Brüt kg (zorunlu)" : "Brüt kg (isteğe bağlı)";
    }
    plakaGiris.placeholder = dokme ? "örn. 45 ABC 123 (önerilen)" : "örn. 45 TR 101 (zorunlu)";
  };

  const dokmeBtn = dugme("Dökme", "kabul-tur-dugme", () => {
    kb.seciliTur = "dokme";
    turGuncelle();
  });
  const parcaliBtn = dugme("Parçalı (box / çuval)", "kabul-tur-dugme", () => {
    kb.seciliTur = "parcali";
    turGuncelle();
  });
  turKap.append(dokmeBtn, parcaliBtn);
  turGuncelle();

  const oneriCiz = () => {
    const es = kantarPlakaOnerileri(plakaGiris.value);
    oneriKap.textContent = "";
    const oneriler = es && Array.isArray(es.oneriler) ? es.oneriler : [];
    if (!oneriler.length) {
      oneriKap.classList.add("gizli");
      return;
    }
    oneriKap.classList.remove("gizli");
    for (const o of oneriler.slice(0, 5)) {
      oneriKap.append(
        dugme(o.plaka, "kucuk kabul-cip", () => {
          plakaGiris.value = o.plaka;
          oneriKap.classList.add("gizli");
          if (ortak) {
            ortak.plaka = plakaGiris.value;
          }
          icerdeGuncelle();
        })
      );
    }
  };
  plakaGiris.addEventListener("input", oneriCiz);
  brutGiris.addEventListener("input", () => {
    tartimKaynak = "ELLE";
    brutOnay = null;
    brutOnayKap.classList.add("gizli");
    if (ortak) {
      ortak.brut = brutGiris.value;
      ortak.brutOnay = null;
    }
  });
  if (ortak) {
    plakaGiris.addEventListener("input", () => {
      ortak.plaka = plakaGiris.value;
    });
  }

  const plakaKap = alanKur("Plaka", onek + "-plaka", plakaGiris);
  // YD21 (A2): araç zaten içerideyse uyarı ve "Kaydına git →"; kaydet düğmesi kapanır.
  const icerdeKap = el("div", "panel-kantar-eslesme acik gizli");
  icerdeKap.id = onek + "-icerde";
  icerdeKap.setAttribute("aria-live", "polite");
  plakaKap.append(oneriKap, icerdeKap);

  const takip = kb.ts.aracAc;
  const buFormBelirsiz = () => {
    const b = takip.bekleyenAl();
    if (!b || !b.baglam) {
      return false;
    }
    return b.baglam.onek === onek && (!kantarKipi || b.baglam.tur === opts.tur);
  };
  const icerdeGuncelle = () => {
    const bulunan = kabulIcerdekiArac(plakaGiris.value);
    icerdeKap.classList.toggle("gizli", !bulunan);
    if (bulunan) {
      icerdeKutusuDoldur(icerdeKap, bulunan);
    } else {
      icerdeKap.textContent = "";
    }
    const gonderiliyor = takip.gonderiliyorMu() || kbHerhangiBelirsizMi();
    gonderBtn.disabled = gonderiliyor || Boolean(bulunan);
    return bulunan;
  };
  plakaGiris.addEventListener("input", icerdeGuncelle);

  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    aracAcGonder();
  });

  const aracAcGonder = async () => {
    if (kbHerhangiGonderiliyorMi()) {
      return;
    }
    if (kbHerhangiBelirsizMi() && !buFormBelirsiz()) {
      mesaj("Önce bekleyen kaydı sonuçlandır.", "uyari");
      return;
    }
    const sonuc = await takip.gonder({
      kilitDegisti: (kilitli) => {
        formuKilitle(form, kilitli || buFormBelirsiz());
        gonderBtn.disabled = kilitli || kbHerhangiBelirsizMi();
      },
      hazirla: async () => {
        if (icerdeGuncelle()) {
          mesaj("Bu araç zaten içeride; aynı araç ikinci kez açılmaz.", "uyari");
          return { iptal: true };
        }
        const tur = seciliTur();
        const plakaMetin = plakaBicimle(plakaGiris.value);
        const a = anahtarlarAl();
        if (tur === "parcali" && !plakaMetin) {
          mesaj("Parçalı araç kabulünde plaka zorunlu.", "hata");
          return { iptal: true };
        }
        if (plakaMetin && !a.plaka) {
          mesaj("Bu cihazda fabrika anahtarı yok; plaka şifrelenemedi.", "hata");
          return { iptal: true };
        }
        const hamBrut = brutGiris.value.trim();
        let brut = null;
        if (kantarKipi) {
          // YD21 (B6): 0 ve boş brüt 1. Tartım formundakiyle aynı uyarı; 20.000 kg üstü bir kez daha sorulur.
          const brutSonuc = brutDenetle(hamBrut, brutOnay, tur === "dokme");
          if (brutSonuc.hata) {
            mesaj(brutSonuc.hata, "hata");
            brutOnayKap.textContent = brutSonuc.hata;
            brutOnayKap.classList.remove("gizli");
            return { iptal: true };
          }
          if (brutSonuc.onayGerekli) {
            brutOnayKutusuDoldur(brutOnayKap, brutSonuc.metin, () => {
              brutOnay = brutSonuc.deger;
              if (ortak) {
                ortak.brutOnay = brutOnay;
              }
              brutOnayKap.classList.add("gizli");
              formuGonder(form);
            }, () => brutGiris.focus());
            return { iptal: true };
          }
          brut = brutSonuc.deger;
        } else if (tur === "dokme" || hamBrut !== "") {
          const okunan = sayiOku(hamBrut);
          if (okunan === null || okunan < 1 || okunan > 200000) {
            mesaj("Brüt kilo 1 ile 200.000 kg arasında olmalı.", "hata");
            return { iptal: true };
          }
          brut = Math.round(okunan * 100) / 100;
        }
        const govde = {
          op_id: islemKimligi(),
          tur,
          tartim_kaynak: tartimKaynak,
        };
        if (plakaMetin) {
          govde.plaka_sifreli = await plakaSifrele(a.plaka, kisaAd(), plakaMetin);
        }
        if (brut !== null) {
          govde.brut_kg = brut;
        }
        if (!ortak) {
          kb.aracAcTaslak = { onek, plaka: plakaGiris.value, brut: brutGiris.value };
        }
        return {
          yol: "/api/yaghane/kabul",
          yontem: "POST",
          govde,
          baglam: { onek, tur, plakaMetin, brut, kantarKipi },
        };
      },
      cagir: (yol, yontem, govde, secenek) => api("/api/yaghane/kabul", "POST", govde, secenek),
    });
    if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
      icerdeGuncelle();
      return;
    }
    if (sonuc.durum === "belirsiz") {
      mesaj(sonuc.mesaj, "uyari");
      bolumleriCiz(true);
      return;
    }
    const r = sonuc.yanit;
    const baglam = sonuc.baglam || {};
    if (!r || r.status !== 201) {
      mesaj((r && r.body && r.body.mesaj) || "Araç tartımı açılamadı.", "hata");
      bolumleriCiz(true);
      return;
    }
    plakaGiris.value = "";
    brutGiris.value = "";
    tartimKaynak = "ELLE";
    oneriKap.classList.add("gizli");
    kb.aracAcTaslak = null;
    if (ortak) {
      ortak.plaka = "";
      ortak.brut = "";
      ortak.brutOnay = null;
    }
    const tur = baglam.tur || seciliTur();
    const plakaMetin = baglam.plakaMetin || "";
    const brut = baglam.brut !== undefined ? baglam.brut : null;
    if (tur === "parcali" && r.body && r.body.kabul) {
      kb.acikKabulId = r.body.kabul.id;
    }
    const onayMetni = tur === "dokme" ? "Dökme araç kabulü açıldı; isim bekliyor." : "Parçalı araç kabulü açıldı; mal sahiplerini girebilirsin.";
    kb.sonKabulOnay = kantarKipi ? { tur, metin: (plakaMetin ? plakaMetin + " · " : "") + (brut !== null ? "Brüt " + kg(brut) + " · " : "") + onayMetni } : null;
    mesaj(onayMetni);
    if (kb.yardim && kb.yardim.yukle) {
      await kbKilitliYukle();
    }
    bolumleriCiz(true);
  };

  if (kantarKipi) {
    form.append(plakaKap, brutKap);
    // YD21 (B8): box darası yalnız Parçalı seçiliyken görünür.
    const boxDara = kabulAyari() ? kabulAyari().box_dara_kg : null;
    if (opts.tur === "parcali" && boxDara !== null && boxDara !== undefined) {
      form.append(el("p", "not kabul-box-dara-not", "Box darası: " + sayiMetin(boxDara) + " kg / box (mal sahibi girilirken düşülür)"));
    }
    form.append(brutOnayKap, dugmeSatir);
    // YD21 (B5): kayıt onayı kaydet düğmesinin hemen altında.
    if (kb.sonKabulOnay && kb.sonKabulOnay.tur === opts.tur) {
      const onay = el("p", "panel-kantar-satir-onay", "✓ " + kb.sonKabulOnay.metin);
      onay.setAttribute("role", "status");
      form.append(onay);
    }
  } else {
    form.append(turKap, plakaKap, brutKap, dugmeSatir);
  }
  if (buFormBelirsiz()) {
    const kutu = belirsizKutusuKur({
      takip,
      onYenidenDene: aracAcGonder,
      onVazgec: async () => {
        kb.aracAcTaslak = null;
        if (kb.yardim && kb.yardim.yukle) {
          await kbKilitliYukle();
        }
        bolumleriCiz(true);
      },
      onDurumDegisti: () => bolumleriCiz(true),
      anaDugmeSinif: "ana kucuk",
      ikincilDugmeSinif: "kucuk",
    });
    if (kutu) {
      form.append(kutu);
    }
    formuKilitle(form, true);
  }
  icerdeGuncelle();
  kart.append(form);
  return kart;
}

// ---------------------------------------------------------------- İsim bekleyen araçlar listesi

function onDaraFormu(k) {
  const form = el("form", "kabul-on-dara-form");
  form.noValidate = true;
  const giris = el("input");
  giris.type = "text";
  giris.inputMode = "decimal";
  giris.placeholder = "Dara kg";
  giris.setAttribute("aria-label", "Boş araç darası (kg)");
  if (kb.daraTaslak && Number(kb.daraTaslak.kabulId) === Number(k.id)) {
    giris.value = kb.daraTaslak.deger || "";
  }
  const kaydet = el("button", "ana kucuk", "Darayı kaydet");
  kaydet.type = "submit";
  const vazgec = dugme("Vazgeç", "kucuk", () => {
    if (kb.ts.dara.belirsizMi() || kb.ts.dara.gonderiliyorMu()) {
      return;
    }
    kb.onDaraKabulId = null;
    kb.daraTaslak = null;
    bolumleriCiz(true);
  });
  form.append(giris, kaydet, vazgec);

  const takip = kb.ts.dara;
  const buDaraBelirsiz = () => {
    const b = takip.bekleyenAl();
    return Boolean(b && b.baglam && Number(b.baglam.kabulId) === Number(k.id));
  };
  const daraGonder = async () => {
    if (kbHerhangiGonderiliyorMi()) {
      return;
    }
    if (kbHerhangiBelirsizMi() && !buDaraBelirsiz()) {
      mesaj("Önce bekleyen kaydı sonuçlandır.", "uyari");
      return;
    }
    const sonuc = await takip.gonder({
      kilitDegisti: (kilitli) => {
        formuKilitle(form, kilitli || buDaraBelirsiz());
      },
      hazirla: async () => {
        const d = sayiOku(giris.value);
        if (d === null || d < 0 || d >= Number(k.brut_kg)) {
          mesaj("Dara 0 ile brüt kilo (" + k.brut_kg + " kg) arasında olmalı.", "hata");
          return { iptal: true };
        }
        kb.daraTaslak = { kabulId: k.id, deger: giris.value };
        return {
          yol: "/api/yaghane/kabul/" + k.id + "/dara",
          yontem: "POST",
          govde: {
            op_id: islemKimligi(),
            dara_kg: Math.round(d * 100) / 100,
            tartim_kaynak: "ELLE",
          },
          baglam: { kabulId: k.id },
        };
      },
      cagir: api,
    });
    if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
      return;
    }
    if (sonuc.durum === "belirsiz") {
      mesaj(sonuc.mesaj, "uyari");
      bolumleriCiz(true);
      return;
    }
    const r = sonuc.yanit;
    if (!r || r.status !== 200) {
      mesaj((r && r.body && r.body.mesaj) || "Dara kaydedilemedi.", "hata");
      bolumleriCiz(true);
      return;
    }
    kb.onDaraKabulId = null;
    kb.daraTaslak = null;
    mesaj("Dara kaydedildi: net " + kg(r.body.net_kg));
    if (kb.yardim && kb.yardim.yukle) {
      await kbKilitliYukle();
    }
    bolumleriCiz(true);
  };

  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    daraGonder();
  });
  if (buDaraBelirsiz()) {
    const kutu = belirsizKutusuKur({
      takip,
      onYenidenDene: daraGonder,
      onVazgec: async () => {
        kb.onDaraKabulId = null;
        kb.daraTaslak = null;
        if (kb.yardim && kb.yardim.yukle) {
          await kbKilitliYukle();
        }
        bolumleriCiz(true);
      },
      onDurumDegisti: () => bolumleriCiz(true),
      anaDugmeSinif: "ana kucuk",
      ikincilDugmeSinif: "kucuk",
    });
    if (kutu) {
      form.append(kutu);
    }
    formuKilitle(form, true);
  }
  return form;
}

async function kabulKapatGonder(k) {
  if (kbHerhangiGonderiliyorMi()) {
    return;
  }
  const takip = kb.ts.kapat;
  const bekleyen = takip.bekleyenAl();
  const buBelirsiz = Boolean(bekleyen && bekleyen.baglam && Number(bekleyen.baglam.kabulId) === Number(k.id));
  if (kbHerhangiBelirsizMi() && !buBelirsiz) {
    mesaj("Önce bekleyen kaydı sonuçlandır.", "uyari");
    return;
  }
  const sonuc = await takip.gonder({
    hazirla: async () => ({
      yol: "/api/yaghane/kabul/" + k.id + "/kapat",
      yontem: "POST",
      govde: { op_id: islemKimligi() },
      baglam: { kabulId: k.id },
    }),
    cagir: api,
  });
  if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
    return;
  }
  if (sonuc.durum === "belirsiz") {
    mesaj(sonuc.mesaj, "uyari");
    bolumleriCiz(true);
    return;
  }
  const r = sonuc.yanit;
  if (!r || r.status !== 200) {
    mesaj((r && r.body && r.body.mesaj) || "Kabul kapatılamadı.", "hata");
    bolumleriCiz(true);
    return;
  }
  if (Number(kb.acikKabulId) === Number(k.id)) {
    kb.acikKabulId = null;
  }
  mesaj("Araç kabulü tamamlandı (" + r.body.parca_sayisi + " parça, toplam " + kg(r.body.net_kg) + ").");
  if (kb.yardim && kb.yardim.yukle) {
    await kbKilitliYukle();
  }
  bolumleriCiz(true);
}

/** "Aracı tamamla" (parçalı, en az bir mal sahibi girilmiş). Canlı sıra ve Kantar sayfasında aynı. */
function tamamlaDugmesi(k) {
  const b = dugme("Aracı tamamla", "kucuk", () => kabulKapatGonder(k));
  if (kbHerhangiBelirsizMi()) {
    b.disabled = true;
  }
  return b;
}

async function kabulIptalGonder(k) {
  if (kbHerhangiGonderiliyorMi()) {
    return;
  }
  const takip = kb.ts.iptal;
  const bekleyen = takip.bekleyenAl();
  const buBelirsiz = Boolean(bekleyen && bekleyen.baglam && Number(bekleyen.baglam.kabulId) === Number(k.id));
  if (kbHerhangiBelirsizMi() && !buBelirsiz) {
    mesaj("Önce bekleyen kaydı sonuçlandır.", "uyari");
    return;
  }
  const sonuc = await takip.gonder({
    hazirla: async () => ({
      yol: "/api/yaghane/kabul/" + k.id + "/iptal",
      yontem: "POST",
      govde: { op_id: islemKimligi() },
      baglam: { kabulId: k.id },
    }),
    cagir: api,
  });
  if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
    return;
  }
  if (sonuc.durum === "belirsiz") {
    mesaj(sonuc.mesaj, "uyari");
    bolumleriCiz(true);
    return;
  }
  const r = sonuc.yanit;
  if (!r || r.status !== 200) {
    mesaj((r && r.body && r.body.mesaj) || "Kabul iptal edilemedi.", "hata");
    bolumleriCiz(true);
    return;
  }
  if (Number(kb.acikKabulId) === Number(k.id)) {
    kb.acikKabulId = null;
  }
  mesaj("Araç kabulü iptal edildi.");
  if (kb.yardim && kb.yardim.yukle) {
    await kbKilitliYukle();
  }
  bolumleriCiz(true);
}

/** "İptal" (iki dokunuş; mal sahibi girilmemiş kabul). Canlı sıra ve Kantar sayfasında aynı. */
function iptalDugmesi(k) {
  const iptalBtn = dugme("İptal", "kucuk tehlike", async () => {
    if (kbHerhangiBelirsizMi()) {
      return;
    }
    if (iptalBtn.dataset.emin !== "1") {
      iptalBtn.dataset.emin = "1";
      iptalBtn.textContent = "Evet, iptal";
      return;
    }
    await kabulIptalGonder(k);
  });
  if (kbHerhangiBelirsizMi()) {
    iptalBtn.disabled = true;
  }
  return iptalBtn;
}

function satirBelirsizKutusu(k) {
  const kapatB = kb.ts.kapat.bekleyenAl();
  if (kapatB && kapatB.baglam && Number(kapatB.baglam.kabulId) === Number(k.id)) {
    return belirsizKutusuKur({
      takip: kb.ts.kapat,
      onYenidenDene: () => kabulKapatGonder(k),
      onVazgec: async () => {
        if (kb.yardim && kb.yardim.yukle) {
          await kbKilitliYukle();
        }
        bolumleriCiz(true);
      },
      onDurumDegisti: () => bolumleriCiz(true),
      anaDugmeSinif: "ana kucuk",
      ikincilDugmeSinif: "kucuk",
    });
  }
  const iptalB = kb.ts.iptal.bekleyenAl();
  if (iptalB && iptalB.baglam && Number(iptalB.baglam.kabulId) === Number(k.id)) {
    return belirsizKutusuKur({
      takip: kb.ts.iptal,
      onYenidenDene: () => kabulIptalGonder(k),
      onVazgec: async () => {
        if (kb.yardim && kb.yardim.yukle) {
          await kbKilitliYukle();
        }
        bolumleriCiz(true);
      },
      onDurumDegisti: () => bolumleriCiz(true),
      anaDugmeSinif: "ana kucuk",
      ikincilDugmeSinif: "kucuk",
    });
  }
  return null;
}

/** YD21 (B3): Kantar sayfasındaki kabul satırının düğmeleri: Mal sahibi gir, Aracı tamamla, İptal. */
function kantarSatirDugmeleri(k) {
  const secili = Number(kb.acikKabulId) === Number(k.id);
  // Darası beklenen dökme araçta ana düğme "Dara gir"dir; isim bekleyenlerde "Mal sahibi gir".
  const daraBekliyor = k.tur === "dokme" && (k.dara_kg === null || k.dara_kg === undefined);
  const liste = [
    dugme(secili ? "Formu kapat" : "Mal sahibi gir", secili || daraBekliyor ? "kucuk" : "ana kucuk", () => {
      if (kbHerhangiBelirsizMi()) {
        return;
      }
      kb.acikKabulId = secili ? null : k.id;
      kb.sonEklenen = null;
      bolumleriCiz(true);
    }),
  ];
  if (k.tur === "parcali" && Number(k.parca_sayisi || 0) > 0) {
    liste.push(tamamlaDugmesi(k));
  }
  if (Number(k.parca_sayisi || 0) === 0) {
    liste.push(iptalDugmesi(k));
  }
  return liste;
}

/** YD21 (B3): Kantar sayfasındaki "Dara gir" (dökme kabul); gövde eskisiyle aynı: op_id, dara_kg, tartim_kaynak. */
async function kantarDaraKaydet(k, d, kaynak) {
  if (kbHerhangiGonderiliyorMi()) {
    return false;
  }
  const takip = kb.ts.dara;
  const bekleyen = takip.bekleyenAl();
  const buBelirsiz = Boolean(bekleyen && bekleyen.baglam && Number(bekleyen.baglam.kabulId) === Number(k.id));
  if (kbHerhangiBelirsizMi() && !buBelirsiz) {
    mesaj("Önce bekleyen kaydı sonuçlandır.", "uyari");
    return false;
  }
  const sonuc = await takip.gonder({
    hazirla: async () => ({
      yol: "/api/yaghane/kabul/" + k.id + "/dara",
      yontem: "POST",
      govde: {
        op_id: islemKimligi(),
        dara_kg: Math.round(d * 100) / 100,
        tartim_kaynak: kaynak === "KANTAR" ? "KANTAR" : "ELLE",
      },
      baglam: { kabulId: k.id, dara: d, kaynak },
    }),
    cagir: api,
  });
  if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
    return false;
  }
  if (sonuc.durum === "belirsiz") {
    kb.onDaraKabulId = k.id;
    mesaj(sonuc.mesaj, "uyari");
    bolumleriCiz(true);
    return false;
  }
  const r = sonuc.yanit;
  if (!r || r.status !== 200) {
    mesaj((r && r.body && r.body.mesaj) || "Dara kaydedilemedi.", "hata");
    bolumleriCiz(true);
    return false;
  }
  kb.onDaraKabulId = null;
  kb.sonDaraOnay = { id: k.id, metin: "Dara kaydedildi · Net " + kg(r.body.net_kg) + " · şimdi mal sahibini gir" };
  mesaj("Dara kaydedildi: net " + kg(r.body.net_kg));
  if (kb.yardim && kb.yardim.yukle) {
    await kbKilitliYukle();
  }
  bolumleriCiz(true);
  return true;
}

/** YD21: Kantar sayfası (kantarPanel) kabul satırlarını ve giriş formlarını bu yardımcıyla çizer. */
const kantarYardimci = {
  belirsizMi: () => kbHerhangiBelirsizMi(),
  kutusuzBelirsizGoster: (kap) => kutusuzBelirsizGoster(kap),
  git: (id) => kabulKaydinaGit(id),
  girisFormu: (tur, ortak) => aracAcKarti("kkabul", { tur, ortak }),
  satirDugmeleri: (k) => kantarSatirDugmeleri(k),
  satirBelirsizKutusu: (k) => satirBelirsizKutusu(k),
  daraAcikMi: (k) => Number(kb.onDaraKabulId) === Number(k.id),
  daraBelirsizMi: (k) => {
    const b = kb.ts.dara.bekleyenAl();
    return Boolean(b && b.baglam && Number(b.baglam.kabulId) === Number(k.id));
  },
  daraBelirsizKutusu: (k) => {
    const b = kb.ts.dara.bekleyenAl();
    if (!b || !b.baglam || Number(b.baglam.kabulId) !== Number(k.id)) {
      return null;
    }
    return belirsizKutusuKur({
      takip: kb.ts.dara,
      onYenidenDene: () => kantarDaraKaydet(k, b.baglam.dara, b.baglam.kaynak),
      onVazgec: async () => {
        kb.onDaraKabulId = null;
        if (kb.yardim && kb.yardim.yukle) {
          await kbKilitliYukle();
        }
        bolumleriCiz(true);
      },
      onDurumDegisti: () => bolumleriCiz(true),
      anaDugmeSinif: "ana kucuk",
      ikincilDugmeSinif: "kucuk",
    });
  },
  daraKapat: () => {
    if (kb.ts.dara.belirsizMi() || kb.ts.dara.gonderiliyorMu()) {
      return;
    }
    kb.onDaraKabulId = null;
    kb.daraOdakBekliyor = false;
  },
  daraOdakAl: () => {
    const odak = kb.daraOdakBekliyor;
    kb.daraOdakBekliyor = false;
    return odak;
  },
  daraAcKapat: (k) => {
    if (kbHerhangiBelirsizMi()) {
      return;
    }
    kb.onDaraKabulId = Number(kb.onDaraKabulId) === Number(k.id) ? null : k.id;
    kb.daraOdakBekliyor = kb.onDaraKabulId !== null;
    if (kb.onDaraKabulId !== null) {
      kantarSiraDarasiniKapat();
    }
    bolumleriCiz(true);
  },
  daraKaydet: (k, d, kaynak) => kantarDaraKaydet(k, d, kaynak),
  daraOnayi: (k) => (kb.sonDaraOnay && Number(kb.sonDaraOnay.id) === Number(k.id) ? kb.sonDaraOnay.metin : ""),
  malSahibiAcikMi: (k) => Number(kb.acikKabulId) === Number(k.id),
  parcaFormu: (k) => parcaFormuKarti(k, "kkabul"),
};

function bekleyenlerKarti() {
  const kart = el("div", "kabul-alt-kart");
  const kabuller = (kb.veri && Array.isArray(kb.veri.kabuller) ? kb.veri.kabuller : []).filter(
    (k) => k && k.durum === "isim_bekliyor"
  );
  kart.append(el("h3", null, "İsim bekleyen araçlar (" + kabuller.length + ")"));
  if (!kabuller.length) {
    kart.append(el("p", "not", "Şu an isim bekleyen araç yok."));
    return kart;
  }
  const ul = el("ul", "kabul-bekleyen-liste");
  for (const k of kabuller) {
    const secili = Number(kb.acikKabulId) === Number(k.id);
    const li = el("li", "kabul-bekleyen-oge" + (secili ? " secili" : ""));
    li.dataset.kabulId = String(k.id);
    const plaka = plakaYazisi(k, kabulPlakasi(k));
    const ust = el("div", "kabul-bekleyen-ust");
    ust.append(
      el("span", "kabul-plaka-rozet", plaka),
      el("span", "kabul-tur-rozet", k.tur === "dokme" ? "Dökme" : "Parçalı")
    );
    const detay = [];
    if (k.tur === "dokme") {
      detay.push("Brüt " + kg(k.brut_kg));
      if (k.dara_kg !== null && k.dara_kg !== undefined) {
        detay.push("Dara " + kg(k.dara_kg) + " · Net " + kg(k.net_kg));
      } else {
        detay.push("Dara bekleniyor");
      }
    } else {
      detay.push(Number(k.parca_sayisi || 0) + " parça");
      if (k.brut_kg !== null && k.brut_kg !== undefined) {
        detay.push("Brüt " + kg(k.brut_kg));
      }
    }
    detay.push("Geliş " + saat(k.olusturma));
    li.append(ust, el("div", "not", detay.join(" · ")));

    const dugmeler = el("div", "dugmeler");
    dugmeler.append(
      dugme(secili ? "Formu kapat" : "Mal sahibi gir", secili ? "kucuk" : "ana kucuk", () => {
        kb.acikKabulId = secili ? null : k.id;
        kb.sonEklenen = null;
        bolumleriCiz(true);
      })
    );
    if (k.tur === "dokme" && (k.dara_kg === null || k.dara_kg === undefined)) {
      dugmeler.append(
        dugme("Dara gir", "kucuk", () => {
          kb.onDaraKabulId = Number(kb.onDaraKabulId) === Number(k.id) ? null : k.id;
          bolumleriCiz(true);
        })
      );
    }
    if (k.tur === "parcali" && Number(k.parca_sayisi || 0) > 0) {
      dugmeler.append(tamamlaDugmesi(k));
    }
    if (Number(k.parca_sayisi || 0) === 0) {
      dugmeler.append(iptalDugmesi(k));
    }
    li.append(dugmeler);
    if (Number(kb.onDaraKabulId) === Number(k.id)) {
      li.append(onDaraFormu(k));
    }
    const belirsizKutu = satirBelirsizKutusu(k);
    if (belirsizKutu) {
      li.append(belirsizKutu);
    }
    ul.append(li);
  }
  kart.append(ul);
  return kart;
}

// ---------------------------------------------------------------- Mal sahibi (parça) formu

function parcaFormuKarti(kabul, onek) {
  const ayar = kabulAyari() || {};
  const dokme = kabul.tur === "dokme";
  const form = el("form", "kabul-parca-form");
  form.id = onek + "-parca-form";
  form.noValidate = true;

  const plaka = kabulPlakasi(kabul) || "Plakasız";
  const ust = el("div", "kabul-parca-ust");
  ust.append(
    el("h3", null, (dokme ? "Dökme mal sahibi · " : "Parça ekle · ") + plaka + " (Geliş " + saat(kabul.olusturma) + ")"),
    dugme("Kapat", "kucuk", () => {
      kb.acikKabulId = null;
      kb.sonEklenen = null;
      bolumleriCiz(true);
    })
  );
  form.append(ust);

  const taslak = kb.parcaTaslak && Number(kb.parcaTaslak.kabulId) === Number(kabul.id) ? kb.parcaTaslak : null;
  let ureticiId = taslak ? taslak.ureticiId : null;
  let tartimKaynak = taslak ? taslak.tartimKaynak || "ELLE" : "ELLE";

  const adGiris = el("input");
  adGiris.type = "text";
  adKutusuBagla(adGiris);
  adGiris.autocomplete = "off";
  adGiris.placeholder = "Ad soyad (zorunlu)";
  if (taslak) {
    adGiris.value = taslak.ad || "";
  }
  const ureticiCipler = el("div", "kabul-cipler gizli");
  const adKap = alanKur("Ad soyad (zorunlu)", onek + "-ad", adGiris);
  adKap.append(ureticiCipler);

  const telGiris = el("input");
  telGiris.type = "tel";
  telGiris.inputMode = "tel";
  telGiris.autocomplete = "off";
  telGiris.placeholder = "05xx xxx xx xx (isteğe bağlı)";
  if (taslak) {
    telGiris.value = taslak.tel || "";
  }
  const telKap = alanKur("Telefon (isteğe bağlı)", onek + "-tel", telGiris);

  // YD2 (üretici kartı telefonu) ve T11 (SMS) iki ayrı açık onay kutusu.
  let yd2Onay = null;
  if (telefonOzelligiAcik() && kb.veri && kb.veri.ayar && kb.veri.ayar.kasa_acik) {
    const l = el("label", "kabul-onay-satir");
    yd2Onay = el("input");
    yd2Onay.type = "checkbox";
    yd2Onay.id = onek + "-yd2-onay";
    if (taslak) {
      yd2Onay.checked = Boolean(taslak.yd2Onay);
    }
    l.append(yd2Onay, document.createTextNode(" Çiftçi telefonunun üretici kartına şifreli kaydedilmesini kabul etti"));
    telKap.append(l);
  }
  let smsOnay = null;
  if (smsAcikMi(kb.veri)) {
    const l = el("label", "kabul-onay-satir");
    smsOnay = el("input");
    smsOnay.type = "checkbox";
    smsOnay.id = onek + "-sms-onay";
    if (taslak) {
      smsOnay.checked = Boolean(taslak.smsOnay);
    }
    l.append(smsOnay, document.createTextNode(" Üretici SMS almayı kabul etti (numara yalnız SMS için, şifreli ve geçici gider)"));
    telKap.append(l);
  }

  const yerGiris = el("input");
  yerGiris.type = "text";
  yerGiris.maxLength = 40;
  yerGiris.autocomplete = "off";
  yerGiris.placeholder = "Köy / mevki (örn. Girelli)";
  if (taslak) {
    yerGiris.value = taslak.yer || "";
  }
  const yerKap = alanKur("Geldiği yer (isteğe bağlı, şifreli)", onek + "-yer", yerGiris);
  const onerilenYerler = sonYerOnerileri([...kb.yerler.values()].reverse(), ureticiListesiAl(), 10);
  if (onerilenYerler.length) {
    const cipler = el("div", "kabul-cipler");
    for (const y of onerilenYerler) {
      cipler.append(
        dugme(y, "kucuk kabul-cip", () => {
          yerGiris.value = y;
        })
      );
    }
    yerKap.append(cipler);
  }

  const ureticiOnerileriCiz = () => {
    const q = adGiris.value.trim();
    const liste = ureticiListesiAl();
    ureticiCipler.textContent = "";
    if (!q || q.length < 2 || !liste.length) {
      ureticiCipler.classList.add("gizli");
      return;
    }
    const bulunan = ureticiAra(liste, q).slice(0, 6);
    if (!bulunan.length) {
      ureticiCipler.classList.add("gizli");
      return;
    }
    ureticiCipler.classList.remove("gizli");
    for (const u of bulunan) {
      const etiket = u.ad + (u.koy ? " (" + u.koy + ")" : "");
      ureticiCipler.append(
        dugme(etiket, "kucuk kabul-cip", () => {
          ureticiId = u.id;
          adGiris.value = u.ad;
          if (!yerGiris.value.trim() && u.koy) {
            yerGiris.value = u.koy;
          }
          ureticiCipler.classList.add("gizli");
        })
      );
    }
  };
  adGiris.addEventListener("input", () => {
    ureticiId = null;
    ureticiOnerileriCiz();
  });

  // Kap, adet, tartılan, box darası
  const kapSec = el("select");
  for (const kod of KABUL_KAPLAR) {
    const opt = el("option", null, KABUL_KAP_ETIKET[kod]);
    opt.value = kod;
    kapSec.append(opt);
  }
  kapSec.value = taslak && taslak.kap ? taslak.kap : dokme ? "dokme" : "box";

  const adetGiris = el("input");
  adetGiris.type = "text";
  adetGiris.inputMode = "numeric";
  adetGiris.placeholder = "örn. 2";
  if (taslak) {
    adetGiris.value = taslak.adet || "";
  }

  const tartilanGiris = el("input");
  tartilanGiris.type = "text";
  tartilanGiris.inputMode = "decimal";
  tartilanGiris.placeholder = "örn. 600";
  if (taslak) {
    tartilanGiris.value = taslak.tartilan || "";
  }

  const boxDaraGiris = el("input");
  boxDaraGiris.type = "text";
  boxDaraGiris.inputMode = "decimal";
  boxDaraGiris.placeholder = "örn. 35";
  boxDaraGiris.value =
    taslak && taslak.boxDara !== undefined
      ? taslak.boxDara
      : ayar.box_dara_kg === null || ayar.box_dara_kg === undefined
        ? ""
        : girisMetni(ayar.box_dara_kg);

  const daraOzet = el("div", "kabul-dara-ozet gizli");
  daraOzet.setAttribute("aria-live", "polite");

  const bidonAdetGiris = el("input");
  bidonAdetGiris.type = "text";
  bidonAdetGiris.inputMode = "numeric";
  bidonAdetGiris.placeholder = "Adet (örn. 2)";
  if (taslak) {
    bidonAdetGiris.value = taslak.bidonAdet || "";
  }

  const bidonLtGiris = el("input");
  bidonLtGiris.type = "text";
  bidonLtGiris.inputMode = "decimal";
  bidonLtGiris.placeholder = "Litre (örn. 55)";
  if (taslak) {
    bidonLtGiris.value = taslak.bidonLt || "";
  }

  const bidonUyariEl = el("div", "kabul-bidon-uyari gizli");
  bidonUyariEl.setAttribute("role", "status");

  const dokmeDaraBekliyor = () => {
    if (!dokme) {
      return false;
    }
    const netYok = kabul.net_kg === null || kabul.net_kg === undefined;
    const daraYok = kabul.dara_kg === null || kabul.dara_kg === undefined;
    return netYok && daraYok;
  };

  const mevcutNetKg = () => {
    if (dokme) {
      return kabul.net_kg !== null && kabul.net_kg !== undefined ? Number(kabul.net_kg) : 0;
    }
    const h = boxDaraHesapla({
      kap: kapSec.value,
      adet: Number(adetGiris.value.trim()),
      tartilanKg: tartilanGiris.value,
      boxDaraKg: boxDaraGiris.value,
    });
    return h.hata ? 0 : h.netKg;
  };

  const canliGuncelle = () => {
    const kap = kapSec.value;
    if (!dokme) {
      adetKap.classList.toggle("gizli", kap === "dokme");
      boxDaraKap.classList.toggle("gizli", kap !== "box");
      const h = boxDaraHesapla({
        kap,
        adet: Number(adetGiris.value.trim()),
        tartilanKg: tartilanGiris.value,
        boxDaraKg: boxDaraGiris.value,
      });
      if (!h.hata) {
        const parca = [];
        if (h.daraSatiri) {
          parca.push(h.daraSatiri);
        }
        parca.push("Net: " + kg(h.netKg));
        daraOzet.textContent = parca.join(" · ");
        daraOzet.classList.remove("gizli");
      } else {
        daraOzet.classList.add("gizli");
      }
    }
    const uy = bidonUyarisi({
      netKg: mevcutNetKg(),
      bidonAdet: Number(bidonAdetGiris.value.trim()),
      bidonLt: sayiOku(bidonLtGiris.value),
      sezonRandiman: ayar.sezon_randiman,
      daraBekliyor: dokmeDaraBekliyor(),
    });
    if (uy) {
      bidonUyariEl.textContent = uy.metin;
      bidonUyariEl.classList.remove("gizli");
    } else {
      bidonUyariEl.classList.add("gizli");
    }
  };

  const adetKap = alanKur("Adet", onek + "-adet", adetGiris);
  const boxDaraKap = alanKur("Box darası (kg/box)", onek + "-boxdara", boxDaraGiris);
  const tartilanKap = alanKur("Tartılan kg", onek + "-tartilan", tartilanGiris);
  if (serialSupported() && !dokme) {
    tartilanKap.append(
      dugme("Kantardan al", "kucuk", () => {
        const ok = kantarKararliOku();
        if (ok.hata) {
          mesaj(ok.hata, "uyari");
          return;
        }
        tartilanGiris.value = girisMetni(ok.kg);
        tartimKaynak = "KANTAR";
        canliGuncelle();
      })
    );
  }

  const bidonSatir = el("div", "kabul-satir-iki");
  bidonSatir.append(
    alanKur("Getirilen bidon adedi", onek + "-bidon-adet", bidonAdetGiris),
    alanKur("Bidon litresi (lt)", onek + "-bidon-lt", bidonLtGiris)
  );
  const bidonCipler = el("div", "kabul-cipler");
  for (const lt of BIDON_LITRELERI) {
    bidonCipler.append(
      dugme(lt + " lt", "kucuk kabul-cip", () => {
        bidonLtGiris.value = String(lt);
        if (!bidonAdetGiris.value.trim()) {
          bidonAdetGiris.value = "1";
        }
        canliGuncelle();
      })
    );
  }

  kapSec.addEventListener("change", canliGuncelle);
  adetGiris.addEventListener("input", canliGuncelle);
  tartilanGiris.addEventListener("input", () => {
    tartimKaynak = "ELLE";
    canliGuncelle();
  });
  boxDaraGiris.addEventListener("input", canliGuncelle);
  bidonAdetGiris.addEventListener("input", canliGuncelle);
  bidonLtGiris.addEventListener("input", canliGuncelle);

  form.append(adKap, telKap, yerKap);
  if (dokme) {
    const bilgi =
      kabul.dara_kg !== null && kabul.dara_kg !== undefined
        ? "Dökme · Brüt " + kg(kabul.brut_kg) + " · Dara " + kg(kabul.dara_kg) + " · Net " + kg(kabul.net_kg)
        : "Dökme · Brüt " + kg(kabul.brut_kg) + " (boşaltım sonrası dara girilince net kesinleşir)";
    form.append(el("div", "kabul-dara-ozet", bilgi));
  } else {
    const kapSatir = el("div", "kabul-satir-iki");
    kapSatir.append(alanKur("Kap türü", onek + "-kap", kapSec), adetKap);
    const tartSatir = el("div", "kabul-satir-iki");
    tartSatir.append(tartilanKap, boxDaraKap);
    form.append(kapSatir, tartSatir, daraOzet);
  }
  const turler = kb.veri?.ayar?.bidonlar;
  const secim = taslak?.kapSecim || {};
  if (turler) {
    form.append(secici(turler,secim,g=>{
      bidonAdetGiris.value = g.adet || "";
      bidonLtGiris.value = g.lt || "";
      canliGuncelle();
    }),bidonUyariEl);
  } else {
    form.append(bidonSatir, bidonCipler, bidonUyariEl);
  }

  const gonderBtn = el("button", "ana", "Kaydet ve sıraya ekle");
  gonderBtn.type = "submit";
  const dugmeSatir = el("div", "dugmeler");
  dugmeSatir.append(gonderBtn);
  form.append(dugmeSatir);

  if (kb.sonEklenen && Number(kb.sonEklenen.kabulId) === Number(kabul.id)) {
    const son = kb.sonEklenen;
    const bant = el("div", "kabul-sonuc-bant");
    bant.append(
      el("span", null, "✓ Sıra " + son.siraNo + " · Kod " + son.kod + " · " + son.ad + " · " + tartimYazi(son.kap, son.kasa, son.kg)),
      dugme("Etiket / Fiş yazdır", "ana kucuk", () => {
        if (kb.yardim && kb.yardim.fisBas) {
          kb.yardim.fisBas(son);
        }
      })
    );
    form.append(bant);
  }

  const takip = kb.ts.parca;
  const buParcaBelirsiz = () => {
    const b = takip.bekleyenAl();
    return Boolean(b && b.baglam && Number(b.baglam.kabulId) === Number(kabul.id));
  };
  const parcaGonder = async () => {
    if (kbHerhangiGonderiliyorMi()) {
      return;
    }
    if (kbHerhangiBelirsizMi() && !buParcaBelirsiz()) {
      mesaj("Önce bekleyen kaydı sonuçlandır.", "uyari");
      return;
    }
    const sonuc = await takip.gonder({
      kilitDegisti: (kilitli) => {
        formuKilitle(form, kilitli || buParcaBelirsiz());
      },
      hazirla: async () => {
        const g = await kabulParcaGovdesi(
          {
            tur: kabul.tur,
            ad: adGiris.value,
            telefon: telGiris.value,
            yer: yerGiris.value,
            kap: kapSec.value,
            kasa: adetGiris.value,
            tartilanKg: tartilanGiris.value,
            boxDaraKg: boxDaraGiris.value,
            bidonAdet: bidonAdetGiris.value,
            bidonLt: bidonLtGiris.value,
            ureticiId,
            tartimKaynak,
          },
          anahtarlarAl(),
          kisaAd(),
          islemKimligi(),
          ayar.box_dara_kg
        );
        if (g.hata) {
          mesaj(g.hata, "hata");
          return { iptal: true };
        }
        kb.parcaTaslak = {
          kabulId: kabul.id,
          ad: adGiris.value,
          tel: telGiris.value,
          yer: yerGiris.value,
          kap: kapSec.value,
          adet: adetGiris.value,
          tartilan: tartilanGiris.value,
          boxDara: boxDaraGiris.value,
          kapSecim: secim,
          bidonAdet: bidonAdetGiris.value,
          bidonLt: bidonLtGiris.value,
          ureticiId,
          tartimKaynak,
          yd2Onay: Boolean(yd2Onay && yd2Onay.checked),
          smsOnay: Boolean(smsOnay && smsOnay.checked),
        };
        return {
          yol: "/api/yaghane/kabul/" + kabul.id + "/parca",
          yontem: "POST",
          govde: turler ? {...g.govde,bidonlar:getirilen(turler,secim).bidonlar} : g.govde,
          baglam: {
            kabulId: kabul.id,
            ad: g.ad,
            tel: g.tel,
            ureticiId,
            yd2Onay: Boolean(yd2Onay && yd2Onay.checked),
            smsOnay: Boolean(smsOnay && smsOnay.checked),
          },
        };
      },
      cagir: api,
    });
    if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
      return;
    }
    if (sonuc.durum === "belirsiz") {
      mesaj(sonuc.mesaj, "uyari");
      bolumleriCiz(true);
      return;
    }
    const r = sonuc.yanit;
    const baglam = sonuc.baglam || {};
    if (r && r.status === 409 && r.body && r.body.hata === "KABUL_KAYDEDILDI") {
      mesaj(r.body.mesaj || "Bu araç az önce kaydedildi.", "uyari");
      kb.acikKabulId = null;
      kb.parcaTaslak = null;
      if (kb.yardim && kb.yardim.yukle) {
        await kbKilitliYukle();
      }
      bolumleriCiz(true);
      return;
    }
    if (!r || r.status !== 201) {
      mesaj((r && r.body && r.body.mesaj) || "Kayıt eklenemedi.", "hata");
      bolumleriCiz(true);
      return;
    }
    const yanit = r.body;
    kb.parcaTaslak = null;
    if (baglam.tel && kb.yardim && kb.yardim.defter) {
      kb.yardim.defter().kaydet(yanit.kod, { tel: baglam.tel });
    }
    if (baglam.yd2Onay && baglam.tel && baglam.ureticiId) {
      await kbKilitliBekle(() => ureticiTelefonKaydet(anahtarlarAl().veri, kisaAd(), baglam.ureticiId, baglam.tel, true));
    }
    if (baglam.smsOnay && baglam.tel) {
      await kbKilitliBekle(() => smsKayitGonderKabul(yanit, baglam.tel, true));
    }
    const uy = bidonUyarisi({
      netKg: yanit.kg,
      bidonAdet: yanit.bidon_adet,
      bidonLt: yanit.bidon_lt,
      sezonRandiman: ayar.sezon_randiman,
      gercekYagLt: yanit.yag_kg,
      daraBekliyor: satirDaraBekliyorMu(yanit),
    });
    kb.sonEklenen = {
      kabulId: kabul.id,
      siraNo: yanit.sira_no,
      kod: yanit.kod,
      kap: yanit.kap,
      kasa: yanit.kasa,
      kg: yanit.kg,
      zaman: yanit.gelis || Date.now(),
      ad: baglam.ad || "",
      token: yanit.token,
      brutKg: yanit.brut_kg,
      daraKg: yanit.dara_kg,
      plaka: kabulPlakasi(kabul),
      kapOzet:bidonOzeti(yanit.bidon_adet,yanit.bidon_lt),
      bidonEksikLt: uy ? uy.eksikLt : 0,
    };
    if (dokme) {
      kb.acikKabulId = null;
      mesaj("Sıra " + yanit.sira_no + " · Kod " + yanit.kod + " kaydedildi.");
    } else {
      adGiris.value = "";
      telGiris.value = "";
      yerGiris.value = "";
      adetGiris.value = "";
      tartilanGiris.value = "";
      bidonAdetGiris.value = "";
      bidonLtGiris.value = "";
      ureticiId = null;
      if (yd2Onay) {
        yd2Onay.checked = false;
      }
      if (smsOnay) {
        smsOnay.checked = false;
      }
      mesaj("Parça eklendi: Sıra " + yanit.sira_no + " · Kod " + yanit.kod + " · " + kg(yanit.kg));
    }
    if (kb.yardim && kb.yardim.yukle) {
      await kbKilitliYukle();
    }
    bolumleriCiz(true);
  };

  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    parcaGonder();
  });

  canliGuncelle();
  if (buParcaBelirsiz()) {
    const kutu = belirsizKutusuKur({
      takip,
      onYenidenDene: parcaGonder,
      onVazgec: async () => {
        kb.parcaTaslak = null;
        if (kb.yardim && kb.yardim.yukle) {
          await kbKilitliYukle();
        }
        bolumleriCiz(true);
      },
      onDurumDegisti: () => bolumleriCiz(true),
      anaDugmeSinif: "ana kucuk",
      ikincilDugmeSinif: "kucuk",
    });
    if (kutu) {
      form.append(kutu);
    }
    formuKilitle(form, true);
  }
  return form;
}

// ---------------------------------------------------------------- Ana kabul bölümü çizimi

function bolumKorumaliMi(kap) {
  const odak = typeof document !== "undefined" ? document.activeElement : null;
  return Boolean(odak && kap && kap.contains(odak) && (odak.tagName === "INPUT" || odak.tagName === "SELECT" || odak.tagName === "TEXTAREA"));
}

function kantarIstasyonModuMu() {
  return Boolean(kb.veri && kb.veri.destek !== true && kb.veri.cihaz && kb.veri.cihaz.rol === "kantar" && kabulAcikMi());
}

function bolumIcerigiCiz(kap, onek, zorla) {
  if (!kap) {
    return;
  }
  const gorunur = kabulAcikMi() && !destekModu() && !kantarIstasyonModuMu();
  kap.classList.toggle("gizli", !gorunur);
  if (!gorunur) {
    kap.textContent = "";
    return;
  }
  if (!zorla && (bolumKorumaliMi(kap) || kbHerhangiBelirsizMi())) {
    return;
  }
  kap.textContent = "";
  const ust = el("div", "kabul-baslik-satir");
  ust.append(el("h2", null, "Mal kabul"));
  const ayar = kabulAyari() || {};
  const notParca = [];
  if (ayar.box_dara_kg !== null && ayar.box_dara_kg !== undefined) {
    notParca.push("Box darası: " + sayiMetin(ayar.box_dara_kg) + " kg");
  }
  const sezonRandiman =
    kb.veri && kb.veri.ozet && kb.veri.ozet.sezon_randiman !== undefined && kb.veri.ozet.sezon_randiman !== null
      ? kb.veri.ozet.sezon_randiman
      : ayar.sezon_randiman;
  const sezonYagsiz = kb.veri && kb.veri.ozet ? Number(kb.veri.ozet.sezon_yagsiz || 0) : 0;
  if (sezonRandiman) {
    const yagsizEk = yagsizNotu(sezonYagsiz);
    notParca.push("Sezon ort. randıman: " + sayiMetin(sezonRandiman) + " kg/lt" + (yagsizEk ? " (" + yagsizEk + ")" : ""));
  }
  if (notParca.length) {
    ust.append(el("span", "not", notParca.join(" · ")));
  }
  kap.append(ust);
  const izgara = el("div", "kabul-izgara");
  izgara.append(aracAcKarti(onek), bekleyenlerKarti());
  kap.append(izgara);
  const kabuller = kb.veri && Array.isArray(kb.veri.kabuller) ? kb.veri.kabuller : [];
  const acikKabul = kabuller.find((k) => Number(k.id) === Number(kb.acikKabulId) && k.durum === "isim_bekliyor");
  if (acikKabul) {
    kap.append(parcaFormuKarti(acikKabul, onek));
  }
  kutusuzBelirsizGoster(kap);
}

function bolumleriCiz(zorla = false) {
  bolumIcerigiCiz(kb.bolumKap, "kabul", zorla);
  // YD21: Kantar sayfasında kabul ayrı bölüm değil; giriş kartı ve tek bekleyen listesi kantarPanel'de çizilir.
  kantarSayfaYenile(zorla);
}

// ---------------------------------------------------------------- Satır ve teslim ayrıntısı (K5)

function satirKabulBilgisiVarMi(s) {
  if (!s) {
    return false;
  }
  return Boolean(
    s.kabul_id ||
      s.yer_sifreli ||
      (s.bidon_adet && s.bidon_lt) ||
      s.kap === "box" ||
      Number(s.kabul_parca_sayisi || 0) > 1
  );
}

/** Canlı sıra ve Bitenler tablosunda Tartım hücresine kısa kabul özeti ekler. */
export function kabulSatirBilgisi(s, td) {
  if (!td || !satirKabulBilgisiVarMi(s)) {
    return;
  }
  const parcalar = [];
  if (s.kap === "box" && s.brut_kg !== null && s.brut_kg !== undefined && Number(s.dara_kg) > 0) {
    parcalar.push("tartılan " + sayiMetin(s.brut_kg) + " · dara " + sayiMetin(s.dara_kg));
  }
  const yer = kabulYeri(s);
  if (yer) {
    parcalar.push("Yer: " + yer);
  }
  const bidon = bidonOzeti(s.bidon_adet, s.bidon_lt);
  if (bidon) {
    parcalar.push("Bidon: " + bidon);
  }
  if (Number(s.kabul_parca_sayisi || 0) > 1) {
    parcalar.push("+" + (Number(s.kabul_parca_sayisi) - 1) + " parça aynı araçta");
  }
  if (parcalar.length) {
    td.append(el("div", "kabul-satir-ek", parcalar.join(" · ")));
  }
  const ayar = kabulAyari();
  const uy = bidonUyarisi({
    netKg: s.kg,
    bidonAdet: s.bidon_adet,
    bidonLt: s.bidon_lt,
    sezonRandiman: ayar ? ayar.sezon_randiman : null,
    gercekYagLt: s.yag_kg,
    daraBekliyor: satirDaraBekliyorMu(s),
  });
  if (uy) {
    td.append(el("div", "kabul-satir-bidon-uyari", uy.etiketSatiri));
  }
}

function ayrintiIzgarasiKur(s) {
  const izgara = el("div", "kabul-ayrinti-izgara");
  const oge = (baslik, deger) => {
    const d = el("div", "kabul-ayrinti-oge");
    d.append(el("strong", null, baslik), el("span", null, deger || "–"));
    return d;
  };
  const plaka = kabulPlakasi(s) || (s.plaka_sifreli ? "(kilitli)" : "–");
  const kapYazi = s.kap === "dokme" ? "Dökme" : (s.kasa || 0) + " × " + (KABUL_KAP_ETIKET[s.kap] || s.kap || "Kasa");
  const tartimParca = [];
  if (s.brut_kg !== null && s.brut_kg !== undefined) {
    tartimParca.push("Tartılan " + kg(s.brut_kg));
  }
  if (s.dara_kg !== null && s.dara_kg !== undefined) {
    tartimParca.push("Dara " + kg(s.dara_kg));
  }
  tartimParca.push("Net " + kg(s.kg));
  const yer = kabulYeri(s) || (s.yer_sifreli ? "(kilitli)" : "–");
  const bidon = bidonOzeti(s.bidon_adet, s.bidon_lt) || "–";
  const digerParca = s.kabul_id ? String(Math.max(0, Number(s.kabul_parca_sayisi || 1) - 1)) : "0";
  izgara.append(
    oge("Plaka", plaka),
    oge("Kap", kapYazi),
    oge("Tartım (brüt / dara / net)", tartimParca.join(" · ")),
    oge("Geldiği yer", yer),
    oge("Getirilen bidon", bidon),
    oge("Aynı araçta diğer parça", digerParca)
  );
  const ayar = kabulAyari();
  const uy = bidonUyarisi({
    netKg: s.kg,
    bidonAdet: s.bidon_adet,
    bidonLt: s.bidon_lt,
    sezonRandiman: ayar ? ayar.sezon_randiman : null,
    gercekYagLt: s.yag_kg,
    daraBekliyor: satirDaraBekliyorMu(s),
  });
  if (uy) {
    izgara.append(oge("Bidon uyarısı", uy.metin));
  }
  return izgara;
}

/** Satır içi "Ayrıntı" düğmesi (yalnız kabul/yer/bidon/box bilgisi olan satırlarda). */
export function kabulAyrintiDugmesi(s) {
  if (!satirKabulBilgisiVarMi(s)) {
    return null;
  }
  const acik = kb.ayrintiAcik.has(s.id);
  const b = dugme(acik ? "Ayrıntı ▲" : "Ayrıntı", "kucuk", () => {
    if (kb.ayrintiAcik.has(s.id)) {
      kb.ayrintiAcik.delete(s.id);
    } else {
      kb.ayrintiAcik.add(s.id);
    }
    if (kb.yardim && kb.yardim.ciz) {
      kb.yardim.ciz(true);
    }
  });
  b.setAttribute("aria-expanded", acik ? "true" : "false");
  return b;
}

/** Satırın hemen altına eklenen açılır kabul ayrıntı satırı (kapalıysa null). */
export function kabulAyrintiSatiri(s, colSpan) {
  if (!s || !kb.ayrintiAcik.has(s.id)) {
    return null;
  }
  const tr = el("tr", "kabul-ayrinti-satir");
  const td = el("td");
  td.colSpan = colSpan;
  td.append(ayrintiIzgarasiKur(s));
  tr.append(td);
  return tr;
}

/** Teslim ve tahsilat ekranında (#teslim/:id) kabul ayrıntısı (yoksa null). */
export function kabulTeslimOzeti(s) {
  if (!satirKabulBilgisiVarMi(s)) {
    return null;
  }
  const kap = el("div", "kabul-teslim-ozet");
  kap.append(ayrintiIzgarasiKur(s));
  return kap;
}

/** Esc ile açık mal sahibi formunu kapatır. */
export function kabulKapat() {
  if (kbHerhangiBelirsizMi() || kbHerhangiGonderiliyorMi()) {
    return false;
  }
  if (kb.acikKabulId === null && kb.onDaraKabulId === null) {
    return false;
  }
  kb.acikKabulId = null;
  kb.onDaraKabulId = null;
  bolumleriCiz(true);
  return true;
}

// ---------------------------------------------------------------- Yaşam döngüsü

function bolumKur() {
  if (kb.bolumKap || typeof document === "undefined") {
    return;
  }
  const tablo = document.getElementById("tablo");
  const hedef = (tablo && tablo.closest ? tablo.closest(".tablo-kutu") : null) || document.querySelector(".sira-baslik");
  if (!hedef || !hedef.parentNode) {
    return;
  }
  const bolum = el("section", "kart kabul-bolum gizli");
  bolum.id = "kabul-bolum";
  bolum.setAttribute("aria-label", "Mal kabul");
  if (typeof hedef.after === "function") {
    hedef.after(bolum);
  } else {
    hedef.parentNode.insertBefore(bolum, hedef.nextSibling);
  }
  kb.bolumKap = bolum;
}

export function kabulBagla(yardim) {
  kb.yardim = yardim || {};
  bolumKur();
  if (typeof document !== "undefined" && !document.documentElement.classList.contains("yeni-panel") && $("ayar-form") && !kb.eskiAyarKap) {
    const kap = el("section", "kart kabul-ayar-kart gizli");
    kap.id = "kabul-ayar-kart-eski";
    $("ayar-form").after(kap);
    kb.eskiAyarKap = kap;
  }
  kantarKabulSlotBagla(
    (slot) => {
      kb.kantarSlot = slot;
      bolumIcerigiCiz(slot, "kkabul", true);
    },
    kantarYardimci
  );
}

export async function kabulVerisi(veri, anahtarDurumu) {
  kb.veri = veri || null;
  kb.anahtarDurumu = anahtarDurumu || null;
  if (!kb.bolumKap && kabulAcikMi()) {
    bolumKur();
  }
  let degisti = false;
  if (kb.veri && anahtarDurumuHazir()) {
    const oncekiYer = kb.yerler.size;
    const oncekiPlaka = kb.plakalar.size;
    if (Array.isArray(kb.veri.sira)) {
      await Promise.all(kb.veri.sira.map(yerCozSatir));
      await Promise.all(kb.veri.sira.map(plakaCozNesne));
    }
    if (Array.isArray(kb.veri.kabuller)) {
      await Promise.all(kb.veri.kabuller.map(plakaCozNesne));
    }
    degisti = kb.yerler.size !== oncekiYer || kb.plakalar.size !== oncekiPlaka;
    const iz = String(kabulAcikMi()) + "|" + String(kb.veri.ayar && kb.veri.ayar.anahtar_izi);
    if (kabulAcikMi() && anahtarlarAl().veri && kb.ureticiYuklendiIzi !== iz) {
      kb.ureticiYuklendiIzi = iz;
      ureticilerYukle().catch(() => {});
    }
  }
  ayarKartiCiz(kb.ayarKap);
  ayarKartiCiz(kb.eskiAyarKap);
  bolumleriCiz(false);
  if (degisti && kb.yardim && kb.yardim.ciz) {
    kb.yardim.ciz(false);
  }
}
