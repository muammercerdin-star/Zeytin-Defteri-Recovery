// YD15 — Patron / Ofis "İz kaydı" sayfası (#iz).
// - Bugün / Dün / tarih seçimi; kişiye (personel ya da kullanıcı) ve cihaza göre süzme.
// - Personel adları yalnız tarayıcıda fabrika personel anahtarıyla çözülür; sunucuda düz personel adı yoktur.
// - Yetki: patron ve yonetim_patron=0 iken ofis (yetkiKisitliMi iken istek atmaz, uyarı gösterir).
// - Destek oturumunda ve göç yoksa (ayar.iz.goc !== true) gizlidir.
// - CSP uyumlu: satır içi stil ve HTML yoktur.
import { kayitCoz, personelAdCoz } from "./anahtar.js";
import { sebepYazisi } from "./cari.js";
import { destekModu } from "./destekGorunum.js";
import { CIHAZ_ROL_ETIKET, izParaOzetMetni, izSatirlariBirlestir, izSatirMetni, izSatirSuz } from "./izHesap.js";
import { acilisOpu, kapanisOpu } from "./kasaHesap.js";
import { api, dugme, el, saat } from "./ortak.js";
import { YETKI_MESAJI, yetkiKisitliMi } from "./yetki.js";

const iz = {
  yardim: null,
  veri: null,
  anahtarDurumu: null,
  aktif: false,
  kap: null,
  eskiKap: null,
  gun: "",
  bugun: "",
  dun: "",
  kisi: "",
  cihazId: "",
  yalnizPara: false,
  kayitlar: [],
  suzgecler: { cihazlar: [], personeller: [], kullanicilar: [] },
  personelAdlari: new Map(),
  yukleniyor: false,
  hata: "",
  yuklendi: false,
};

function izGocVarMi(veri = iz.veri) {
  return Boolean(veri && veri.ayar && veri.ayar.iz && veri.ayar.iz.goc);
}

function gorunurMu(veri = iz.veri) {
  if (!veri || veri.cihaz || veri.destek || destekModu()) {
    return false;
  }
  if (!izGocVarMi(veri)) {
    return false;
  }
  return Boolean(veri.ben && veri.ben.rol === "ofis");
}

function kisaAd() {
  return iz.veri && iz.veri.yaghane ? iz.veri.yaghane.kisa_ad : "";
}

/** YD17: kilo düzeltme sebebi fabrika veri anahtarıyla şifreli gelir (tablo "olay", op "sebep:<sira_id>"). */
function veriAnahtarAl() {
  if (iz.yardim && typeof iz.yardim.anahtarlar === "function") {
    const a = iz.yardim.anahtarlar();
    return a && a.veri ? a.veri : null;
  }
  const d = iz.yardim && iz.yardim.durum ? iz.yardim.durum : {};
  return d.veriAnahtar || null;
}

async function sebepleriCoz(kayitlar) {
  const anahtar = veriAnahtarAl();
  for (const k of kayitlar) {
    if (!k.sebep_sifreli || !k.sira_id) {
      continue;
    }
    const n = anahtar && kisaAd() ? await kayitCoz(anahtar, kisaAd(), "olay", "sebep:" + k.sira_id, k.sebep_sifreli) : null;
    k.sebep_yazi = n && Number(n.sira_id) === Number(k.sira_id) ? sebepYazisi(n) : "(sebep okunamadı)";
  }
}

/**
 * YD17.4 (P6): Para / gün sonu olaylarının şifreli kasa/cari/kapanış/açılış zarflarını
 * tarayıcıda fabrika veri anahtarıyla çözer. Sunucuda düz metin tutar yoktur.
 */
async function paraZarflariniCoz(kayitlar) {
  const anahtar = veriAnahtarAl();
  const fabrika = kisaAd();
  if (!anahtar || !fabrika) {
    return;
  }
  for (const k of kayitlar) {
    const cozulmus = {};
    let zarfVar = false;
    if (k.uretici_veri_sifreli && k.uretici_op_id) {
      const u = await kayitCoz(anahtar, fabrika, "uretici", k.uretici_op_id, k.uretici_veri_sifreli);
      k.musteri_adi = u && u.ad ? String(u.ad) : "";
    }
    if (k.kasa_veri_sifreli && k.kasa_op_id) {
      zarfVar = true;
      cozulmus.kasa = await kayitCoz(anahtar, fabrika, "kasa_hareket", k.kasa_op_id, k.kasa_veri_sifreli);
    }
    if (k.kapanis_veri_sifreli && k.kapanis_gun) {
      zarfVar = true;
      cozulmus.kapanis = await kayitCoz(anahtar, fabrika, "gun_kapanis", kapanisOpu(k.kapanis_gun), k.kapanis_veri_sifreli);
    }
    if (k.acilis_veri_sifreli && k.acilis_gun) {
      zarfVar = true;
      cozulmus.acilis = await kayitCoz(anahtar, fabrika, "kasa_acilis", acilisOpu(k.acilis_gun), k.acilis_veri_sifreli);
    }
    if (Array.isArray(k.cari_zarflar) && k.cari_zarflar.length > 0) {
      zarfVar = true;
      const cozulmusCari = [];
      for (const z of k.cari_zarflar) {
        if (!z || !z.op_id || !z.veri_sifreli) {
          continue;
        }
        const c = await kayitCoz(anahtar, fabrika, "cari_hareket", z.op_id, z.veri_sifreli);
        if (c) {
          cozulmusCari.push(c);
        }
      }
      cozulmus.cari = cozulmusCari;
    }
    if (!zarfVar) {
      continue;
    }
    const ozet = izParaOzetMetni(k, cozulmus);
    if (ozet) {
      k.tutar_yazi = ozet;
    }
  }
}

function personelAnahtarAl() {
  if (iz.yardim && typeof iz.yardim.anahtarlar === "function") {
    const a = iz.yardim.anahtarlar();
    return a && a.personel ? a.personel : null;
  }
  const d = iz.yardim && iz.yardim.durum ? iz.yardim.durum : {};
  return d.personelAnahtar || null;
}

async function personelAdiniCoz(id, adSifreli) {
  if (!adSifreli || !id) {
    return "";
  }
  const anahtar = personelAnahtarAl();
  if (!anahtar || !kisaAd()) {
    return "";
  }
  const pId = Number(id);
  if (iz.personelAdlari.has(pId)) {
    return iz.personelAdlari.get(pId);
  }
  const acik = await personelAdCoz(anahtar, kisaAd(), adSifreli);
  if (acik) {
    iz.personelAdlari.set(pId, acik);
    return acik;
  }
  return "";
}

async function izYukle() {
  if (!gorunurMu() || yetkiKisitliMi(iz.veri) || iz.yukleniyor) {
    return;
  }
  iz.yukleniyor = true;
  iz.hata = "";
  ciz();
  try {
    const p = new URLSearchParams();
    if (iz.gun) {
      p.set("gun", iz.gun);
    }
    if (iz.cihazId) {
      p.set("cihaz_id", String(iz.cihazId));
    }
    if (iz.kisi.startsWith("p:")) {
      p.set("personel_id", iz.kisi.slice(2));
    } else if (iz.kisi.startsWith("u:")) {
      p.set("kullanici_id", iz.kisi.slice(2));
    }
    const sorgu = p.toString();
    const yol = "/api/yaghane/iz" + (sorgu ? "?" + sorgu : "");
    const r = await api(yol, "GET").catch(() => null);
    if (!r || r.status !== 200 || !r.body) {
      iz.hata = (r && r.body && r.body.mesaj) || "İz kayıtları alınamadı.";
      return;
    }
    iz.gun = r.body.gun || iz.gun;
    iz.bugun = r.body.bugun || "";
    iz.dun = r.body.dun || "";
    iz.kayitlar = Array.isArray(r.body.kayitlar) ? r.body.kayitlar : [];
    await sebepleriCoz(iz.kayitlar);
    await paraZarflariniCoz(iz.kayitlar);
    iz.suzgecler = r.body.suzgecler || { cihazlar: [], personeller: [], kullanicilar: [] };
    iz.yuklendi = true;

    for (const per of iz.suzgecler.personeller || []) {
      await personelAdiniCoz(per.id, per.ad_sifreli);
    }
    for (const k of iz.kayitlar) {
      if (k.personel_id && k.personel_ad_sifreli) {
        await personelAdiniCoz(k.personel_id, k.personel_ad_sifreli);
      }
    }
  } finally {
    iz.yukleniyor = false;
    ciz();
  }
}

function icerikCiz(kap, sonek) {
  kap.textContent = "";
  if (!gorunurMu()) {
    return;
  }
  if (yetkiKisitliMi(iz.veri)) {
    const kart = el("section", "kart");
    kart.append(el("h2", null, "Kim ne yaptı"), el("p", "not", YETKI_MESAJI));
    kap.append(kart);
    return;
  }

  const kart = el("section", "kart iz-kart");
  kart.append(el("h2", null, "Kim ne yaptı"));
  kart.append(
    el(
      "p",
      "not",
      "Kim ne yaptı kaydı: cihazlar, nöbetler, tartımlar, düzeltmeler ve kritik işlemler. Müşteri adı, telefon ve plaka düz tutulmaz."
    )
  );

  const arac = el("div", "iz-arac");

  const gunGrup = el("div", "iz-gun-grup");
  const bugunBtn = dugme("Bugün", iz.gun && iz.gun === iz.bugun ? "ana kucuk" : "kucuk", () => {
    iz.gun = iz.bugun || "";
    izYukle();
  });
  bugunBtn.dataset.izGun = "bugun";
  const dunBtn = dugme("Dün", iz.gun && iz.gun === iz.dun ? "ana kucuk" : "kucuk", () => {
    iz.gun = iz.dun || "";
    izYukle();
  });
  dunBtn.dataset.izGun = "dun";
  const tarihGiris = el("input", "iz-tarih");
  tarihGiris.type = "date";
  tarihGiris.id = "iz-tarih" + sonek;
  tarihGiris.value = iz.gun || "";
  tarihGiris.setAttribute("aria-label", "Tarih seçimi");
  tarihGiris.addEventListener("change", () => {
    if (tarihGiris.value) {
      iz.gun = tarihGiris.value;
      izYukle();
    }
  });
  gunGrup.append(bugunBtn, dunBtn, tarihGiris);

  const suzGrup = el("div", "iz-suz-grup");

  const kisiSec = el("select", "iz-sec");
  kisiSec.id = "iz-kisi" + sonek;
  kisiSec.setAttribute("aria-label", "Kişiye göre süz");
  const kisiTum = el("option", null, "Herkes");
  kisiTum.value = "";
  kisiSec.append(kisiTum);
  for (const per of iz.suzgecler.personeller || []) {
    const ad = iz.personelAdlari.get(Number(per.id)) || "Personel #" + per.id;
    const opt = el("option", null, ad + (per.aktif ? "" : " (pasif)"));
    opt.value = "p:" + per.id;
    kisiSec.append(opt);
  }
  for (const kul of iz.suzgecler.kullanicilar || []) {
    const etiket = kul.kullanici_adi + (kul.patron ? " (patron)" : " (" + kul.rol + ")");
    const opt = el("option", null, etiket);
    opt.value = "u:" + kul.id;
    kisiSec.append(opt);
  }
  kisiSec.value = iz.kisi;
  kisiSec.addEventListener("change", () => {
    iz.kisi = kisiSec.value;
    izYukle();
  });

  const cihazSec = el("select", "iz-sec");
  cihazSec.id = "iz-cihaz" + sonek;
  cihazSec.setAttribute("aria-label", "Cihaza göre süz");
  const cihazTum = el("option", null, "Tüm cihazlar");
  cihazTum.value = "";
  cihazSec.append(cihazTum);
  for (const c of iz.suzgecler.cihazlar || []) {
    const rolAd = CIHAZ_ROL_ETIKET[c.rol] || c.rol;
    const opt = el("option", null, c.ad + " · " + rolAd + (c.iptal ? " (iptal)" : ""));
    opt.value = String(c.id);
    cihazSec.append(opt);
  }
  cihazSec.value = iz.cihazId;
  cihazSec.addEventListener("change", () => {
    iz.cihazId = cihazSec.value;
    izYukle();
  });

  const paraBtn = dugme("Yalnız para işlemleri", iz.yalnizPara ? "ana kucuk" : "kucuk", () => {
    iz.yalnizPara = !iz.yalnizPara;
    ciz();
  });
  paraBtn.id = "iz-yalniz-para" + sonek;
  paraBtn.setAttribute("aria-pressed", iz.yalnizPara ? "true" : "false");

  const yenileBtn = dugme("Yenile", "kucuk", () => izYukle());
  suzGrup.append(kisiSec, cihazSec, paraBtn, yenileBtn);

  arac.append(gunGrup, suzGrup);
  kart.append(arac);

  const gosterilen = izSatirSuz(izSatirlariBirlestir(iz.kayitlar), { yalnizPara: iz.yalnizPara });
  if (iz.hata) {
    kart.append(el("p", "hata", iz.hata));
  } else if (iz.yukleniyor) {
    kart.append(el("p", "not", "İz kayıtları yükleniyor…"));
  } else if (gosterilen.length === 0) {
    kart.append(el("p", "not", "Seçilen gün ve süzgeçte iz kaydı yok."));
  } else {
    const liste = el("ul", "iz-liste");
    liste.id = "iz-liste" + sonek;
    for (const k of gosterilen) {
      const li = el("li", "iz-satir");
      li.dataset.izId = String(k.id);
      li.dataset.izKod = String(k.kod || "");
      li.textContent = izSatirMetni(k, iz.personelAdlari, saat);
      liste.append(li);
    }
    kart.append(liste);
  }
  kap.append(kart);
}

function eskiKapKur() {
  if (typeof document === "undefined" || document.documentElement.classList.contains("yeni-panel")) {
    return null;
  }
  if (iz.eskiKap && iz.eskiKap.isConnected) {
    return iz.eskiKap;
  }
  const rapor = document.querySelector(".rapor-kart");
  if (!rapor) {
    return null;
  }
  const kap = el("div", "iz-eski-kap");
  kap.id = "iz-kart-eski";
  rapor.after(kap);
  iz.eskiKap = kap;
  return kap;
}

function ciz() {
  if (iz.kap) {
    icerikCiz(iz.kap, "");
  }
  const eski = eskiKapKur();
  if (eski) {
    const goster = gorunurMu();
    eski.classList.toggle("gizli", !goster);
    if (goster) {
      icerikCiz(eski, "-eski");
    } else {
      eski.textContent = "";
    }
  }
}

/** Yeni panelde #iz sayfasının kabı. */
export function izPanelKabi() {
  if (iz.kap) {
    return iz.kap;
  }
  const kap = el("div", "iz-sayfa");
  kap.id = "iz-sayfa";
  iz.kap = kap;
  return kap;
}

/** panel.js panelBagla içinden verir. */
export function izPanelYardimi(yardim) {
  iz.yardim = yardim || null;
}

/** ofis.js eski görünüm için bağlar. */
export function izPanelBaglaEski(yardim) {
  if (!iz.yardim) {
    iz.yardim = yardim || null;
  }
}

/** panel.js sayfa değişince çağırır. */
export function izPanelSayfa(sayfa) {
  iz.aktif = sayfa === "iz";
  if (iz.aktif) {
    izYukle();
  }
}

/** panel.js ve ofis.js her /gun yüklemesinden sonra çağırır. */
export function izPanelVerisi(veri, anahtarDurumu) {
  const anahtarDegisti = iz.anahtarDurumu !== (anahtarDurumu || null);
  iz.veri = veri || null;
  iz.anahtarDurumu = anahtarDurumu || null;
  if (anahtarDegisti) {
    iz.personelAdlari.clear();
  }
  if (iz.aktif || (iz.eskiKap && !iz.yuklendi && gorunurMu())) {
    izYukle();
  } else {
    ciz();
  }
}
