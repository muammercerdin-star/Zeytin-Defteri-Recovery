// YD14 — Kayıtlı araçlar deposu ve ofis paneli › Ayarlar ve tarife › "Kayıtlı araçlar" kartı.
// - Hem ofis hem kantar cihazı aynı çözülmüş kayıtlı araç listesini (bellekte) paylaşır.
// - KVKK / Sıfır Bilgi: plaka, tür, geliş şekli, fabrika aracı, boş ağırlık ve not tarayıcıda fabrika
//   araç anahtarıyla tek AES-GCM-256 şifreli nesne olarak yazılır; plaka eşleştirme yalnız bellekte yapılır.
// - Destek oturumunda (YD9 C8) gizlidir ve /api/yaghane/arac isteği hiç atılmaz.
// - Göç uygulanmadıysa (ayar.arac.goc !== true) gizlidir ve istek atılmaz.
// - Göç uygulandıysa kabul akışı kapalıyken de Ayarlar'da görünür (sezon öncesi araç girişi için).
// - CSP uyumlu: satır içi stil ve HTML yoktur.
import { aracCoz, aracSifrele, aracTuruCoz } from "./anahtar.js";
import {
  ARAC_TURLERI,
  aracBaslikEtiketi,
  aracKayitDogrula,
  kayitliAracBul,
  kayitliAracOzeti,
  plakaKayitliMi,
} from "./aracHesap.js";
import { destekModu } from "./destekGorunum.js";
import { islemKimligi } from "./kuyruk.js";
import { api, dugme, el } from "./ortak.js";
import { belirsizKutusuKur, formuKilitle, tekSeferOlustur } from "./tekSeferGonder.js";

const ap = {
  yardim: null,
  veri: null,
  anahtarDurumu: null,
  araclar: [],
  turHarita: new Map(),
  yuklendiAnahtar: "",
  yukleniyor: false,
  ayarKap: null,
  eskiAyarKap: null,
  duzenleId: null,
  silOnayId: null,
  formDurum: null,
  gonderiliyor: false,
  tsKaydet: tekSeferOlustur(),
};

function $(id) {
  return document.getElementById(id);
}

function bosForm() {
  return {
    plaka: "",
    turSecim: "Traktör",
    turElle: "",
    gelis_sekli: "dokme",
    fabrika_araci: false,
    bos_kg: "",
    not: "",
  };
}

function aracGocVarMi(veri = ap.veri) {
  return Boolean(veri && veri.ayar && veri.ayar.arac && veri.ayar.arac.goc);
}

function kisaAd() {
  return ap.veri && ap.veri.yaghane ? ap.veri.yaghane.kisa_ad : "";
}

function aktifAnahtarIzi() {
  return ap.veri && ap.veri.ayar ? ap.veri.ayar.anahtar_izi || "" : "";
}

function aracAnahtarAl() {
  const d = ap.yardim && ap.yardim.durum ? ap.yardim.durum : {};
  return d.aracAnahtar || null;
}

function kantarCihaziMi() {
  if (ap.veri && ap.veri.destek === true) {
    return false;
  }
  const d = ap.yardim && ap.yardim.durum ? ap.yardim.durum : {};
  if (d.kantarCihazi) {
    return true;
  }
  return Boolean(ap.veri && ap.veri.cihaz && ap.veri.cihaz.rol === "kantar");
}

function mesaj(metin, tur) {
  if (ap.yardim && ap.yardim.mesajGoster) {
    ap.yardim.mesajGoster(metin, tur);
  }
}

function girisMetni(n) {
  if (n === null || n === undefined || n === "") {
    return "";
  }
  return String(n).replace(".", ",");
}

// ---------------------------------------------------------------- Bellek listesi ve şifre çözümü

async function satirCoz(satir) {
  const anahtar = aracAnahtarAl();
  const iz = aktifAnahtarIzi();
  const izUygun = !iz || !satir.anahtar_izi || satir.anahtar_izi === iz;
  if (!anahtar || !kisaAd() || !izUygun) {
    return {
      id: Number(satir.id),
      cozulemedi: true,
      anahtar_izi: satir.anahtar_izi || "",
      olusturma: Number(satir.olusturma || 0),
      guncelleme: Number(satir.guncelleme || 0),
    };
  }
  const acik = await aracCoz(anahtar, kisaAd(), satir.veri_sifreli);
  if (!acik || !acik.plaka) {
    return {
      id: Number(satir.id),
      cozulemedi: true,
      anahtar_izi: satir.anahtar_izi || "",
      olusturma: Number(satir.olusturma || 0),
      guncelleme: Number(satir.guncelleme || 0),
    };
  }
  return {
    id: Number(satir.id),
    cozulemedi: false,
    v: Number(acik.v || 1),
    plaka: String(acik.plaka || ""),
    tur: String(acik.tur || ""),
    gelis_sekli: acik.gelis_sekli === "parcali" ? "parcali" : "dokme",
    fabrika_araci: Boolean(acik.fabrika_araci),
    bos_kg: acik.bos_kg === null || acik.bos_kg === undefined ? null : Number(acik.bos_kg),
    not: String(acik.not || ""),
    anahtar_izi: satir.anahtar_izi || "",
    olusturma: Number(satir.olusturma || 0),
    guncelleme: Number(satir.guncelleme || 0),
  };
}

/** Sunucudan kayıtlı araçları çeker ve tarayıcıda çözer. */
export async function aracListesiYukle(zorla = false) {
  if (destekModu() || !aracGocVarMi()) {
    ap.araclar = [];
    return ap.araclar;
  }
  if (ap.anahtarDurumu !== "tamam" || !aracAnahtarAl()) {
    ap.araclar = [];
    return ap.araclar;
  }
  const yuklemeAnahtar = kisaAd() + "|" + aktifAnahtarIzi();
  if (!zorla && ap.yuklendiAnahtar === yuklemeAnahtar) {
    return ap.araclar;
  }
  if (ap.yukleniyor) {
    return ap.araclar;
  }
  ap.yukleniyor = true;
  try {
    const r = await api("/api/yaghane/arac", "GET").catch(() => null);
    if (!r || r.status !== 200 || !r.body || !Array.isArray(r.body.araclar)) {
      return ap.araclar;
    }
    ap.araclar = await Promise.all(r.body.araclar.map(satirCoz));
    ap.yuklendiAnahtar = yuklemeAnahtar;
    kartlariCiz(true);
    return ap.araclar;
  } finally {
    ap.yukleniyor = false;
  }
}

/** Çözülmüş kayıtlı araçlar listesi (bellekten senkron okunur). */
export function aracListesiAl() {
  return ap.araclar;
}

/** Plakayla kayıtlı araç bulur (yalnız tarayıcı belleğinden). */
export function aracBulPlaka(plaka) {
  return kayitliAracBul(ap.araclar, plaka);
}

/** kabul_meta.arac_turu_sifreli değerini önbellekli çözer. */
export async function aracTuruCozKabul(kabul) {
  const anahtar = aracAnahtarAl();
  if (!kabul || !kabul.arac_turu_sifreli || !anahtar || !kisaAd()) {
    return "";
  }
  if (!ap.turHarita.has(kabul.arac_turu_sifreli)) {
    const acik = await aracTuruCoz(anahtar, kisaAd(), kabul.arac_turu_sifreli);
    ap.turHarita.set(kabul.arac_turu_sifreli, acik || "");
  }
  return ap.turHarita.get(kabul.arac_turu_sifreli) || "";
}

/** Önbellekte çözülmüş kabul araç türünü döner (senkron). */
export function aracTuruAlKabul(kabul) {
  if (!kabul || !kabul.arac_turu_sifreli) {
    return "";
  }
  return ap.turHarita.get(kabul.arac_turu_sifreli) || "";
}

/**
 * Yeni kayıtlı araç ekler (hem ofis kartı hem kantar "Bu aracı kaydet" kullanır).
 * Dönen: { ok, arac, hata, belirsiz?, mesgul? }.
 */
export async function aracKaydetYeni(girdi, secenek = {}) {
  const takip = secenek && secenek.tekSefer ? secenek.tekSefer : tekSeferOlustur();
  const sonuc = await takip.gonder({
    kilitDegisti: secenek && secenek.kilitDegisti,
    hazirla: async () => {
      if (!aracGocVarMi()) {
        return { hata: "Kayıtlı araçlar için veritabanı güncellemesi (goc-arac.sql) henüz uygulanmadı." };
      }
      const anahtar = aracAnahtarAl();
      if (ap.anahtarDurumu !== "tamam" || !anahtar || !kisaAd()) {
        return { hata: "Fabrika anahtarı bu cihazda hazır değil." };
      }
      const kontrol = aracKayitDogrula(girdi);
      if (!kontrol.gecerli) {
        return { hata: kontrol.hata };
      }
      if (plakaKayitliMi(ap.araclar, kontrol.nesne.plaka)) {
        return { hata: "Bu plaka zaten kayıtlı araçlarda var." };
      }
      let veriSifreli;
      try {
        veriSifreli = await aracSifrele(anahtar, kisaAd(), kontrol.nesne);
      } catch (e) {
        return { hata: (e && e.message) || "Araç bilgisi şifrelenemedi." };
      }
      return {
        yol: "/api/yaghane/arac",
        yontem: "POST",
        govde: {
          op_id: islemKimligi(),
          veri_sifreli: veriSifreli,
        },
        baglam: secenek && secenek.baglam !== undefined ? secenek.baglam : null,
      };
    },
    cagir: api,
  });
  if (sonuc.durum === "mesgul") {
    return { ok: false, mesgul: true, hata: "" };
  }
  if (sonuc.durum === "iptal") {
    return { ok: false, hata: (sonuc.hazir && sonuc.hazir.hata) || "Araç kaydedilemedi." };
  }
  if (sonuc.durum === "belirsiz") {
    return { ok: false, belirsiz: true, hata: sonuc.mesaj };
  }
  const r = sonuc.yanit;
  if (!r || (r.status !== 201 && r.status !== 200) || !r.body || !r.body.arac) {
    return { ok: false, hata: (r && r.body && r.body.mesaj) || "Araç kaydedilemedi." };
  }
  const cozulmus = await satirCoz(r.body.arac);
  const mevcutIdx = ap.araclar.findIndex((x) => x.id === cozulmus.id);
  if (mevcutIdx >= 0) {
    ap.araclar[mevcutIdx] = cozulmus;
  } else {
    ap.araclar.push(cozulmus);
  }
  kartlariCiz(true);
  return { ok: true, arac: cozulmus, hata: "", baglam: sonuc.baglam };
}

/**
 * Kayıtlı aracın yalnız boş ağırlığını günceller (kantar istasyonu ±%3 onayında POST /arac/:id/bos-agirlik).
 * Mevcut tüm diğer alanlar (plaka, tür, geliş şekli, fabrika aracı, not) aynen korunur.
 */
export async function aracBosAgirlikGuncelle(arac, yeniBosKg, secenek = {}) {
  const takip = secenek && secenek.tekSefer ? secenek.tekSefer : tekSeferOlustur();
  const sonuc = await takip.gonder({
    kilitDegisti: secenek && secenek.kilitDegisti,
    hazirla: async () => {
      if (!arac || arac.cozulemedi || !arac.id) {
        return { hata: "Kayıtlı araç bulunamadı." };
      }
      const anahtar = aracAnahtarAl();
      if (ap.anahtarDurumu !== "tamam" || !anahtar || !kisaAd()) {
        return { hata: "Fabrika anahtarı hazır değil." };
      }
      const kontrol = aracKayitDogrula({
        plaka: arac.plaka,
        tur: arac.tur,
        gelis_sekli: arac.gelis_sekli,
        fabrika_araci: arac.fabrika_araci,
        bos_kg: yeniBosKg,
        not: arac.not,
      });
      if (!kontrol.gecerli) {
        return { hata: kontrol.hata };
      }
      let veriSifreli;
      try {
        veriSifreli = await aracSifrele(anahtar, kisaAd(), kontrol.nesne);
      } catch (e) {
        return { hata: (e && e.message) || "Araç bilgisi şifrelenemedi." };
      }
      return {
        yol: "/api/yaghane/arac/" + arac.id + "/bos-agirlik",
        yontem: "POST",
        govde: {
          op_id: islemKimligi(),
          veri_sifreli: veriSifreli,
        },
      };
    },
    cagir: api,
  });
  if (sonuc.durum === "mesgul") {
    return { ok: false, mesgul: true, hata: "" };
  }
  if (sonuc.durum === "iptal") {
    return { ok: false, hata: (sonuc.hazir && sonuc.hazir.hata) || "Boş ağırlık güncellenemedi." };
  }
  if (sonuc.durum === "belirsiz") {
    return { ok: false, belirsiz: true, hata: sonuc.mesaj };
  }
  const r = sonuc.yanit;
  if (!r || r.status !== 200 || !r.body || !r.body.arac) {
    return { ok: false, hata: (r && r.body && r.body.mesaj) || "Boş ağırlık güncellenemedi." };
  }
  const cozulmus = await satirCoz(r.body.arac);
  const idx = ap.araclar.findIndex((x) => x.id === cozulmus.id);
  if (idx >= 0) {
    ap.araclar[idx] = cozulmus;
  }
  kartlariCiz(true);
  return { ok: true, arac: cozulmus, hata: "" };
}

// ---------------------------------------------------------------- Ofis › Ayarlar › Kayıtlı araçlar kartı

function formDurumAl() {
  if (!ap.formDurum) {
    ap.formDurum = bosForm();
  }
  return ap.formDurum;
}

function aracKapKilitle(kilitli) {
  if (ap.ayarKap) {
    formuKilitle(ap.ayarKap, kilitli);
  }
  if (ap.eskiAyarKap) {
    formuKilitle(ap.eskiAyarKap, kilitli);
  }
}

function duzenlemeyeAl(arac) {
  if (ap.gonderiliyor || ap.tsKaydet.gonderiliyorMu() || ap.tsKaydet.belirsizMi()) {
    return;
  }
  ap.duzenleId = arac.id;
  ap.silOnayId = null;
  const standart = ARAC_TURLERI.includes(arac.tur);
  ap.formDurum = {
    plaka: arac.plaka || "",
    turSecim: standart ? arac.tur : "__elle__",
    turElle: standart ? "" : arac.tur || "",
    gelis_sekli: arac.gelis_sekli === "parcali" ? "parcali" : "dokme",
    fabrika_araci: Boolean(arac.fabrika_araci),
    bos_kg: arac.bos_kg !== null && arac.bos_kg !== undefined ? girisMetni(arac.bos_kg) : "",
    not: arac.not || "",
  };
  kartlariCiz(true);
}

function duzenlemeyiSifirla() {
  if (ap.gonderiliyor || ap.tsKaydet.gonderiliyorMu() || ap.tsKaydet.belirsizMi()) {
    return;
  }
  ap.duzenleId = null;
  ap.formDurum = bosForm();
  kartlariCiz(true);
}

async function aracFormuKaydet() {
  if (ap.gonderiliyor || ap.tsKaydet.gonderiliyorMu()) {
    return;
  }
  const bekleyen = ap.tsKaydet.bekleyenAl();
  const duzenlemeYolu = bekleyen ? bekleyen.yontem === "PUT" : ap.duzenleId !== null;
  const f = formDurumAl();
  const turDeger = f.turSecim === "__elle__" ? f.turElle : f.turSecim;
  const girdi = {
    plaka: f.plaka,
    tur: turDeger,
    gelis_sekli: f.gelis_sekli,
    fabrika_araci: f.fabrika_araci,
    bos_kg: f.bos_kg,
    not: f.not,
  };
  const kilit = (kilitli) => {
    ap.gonderiliyor = kilitli;
    aracKapKilitle(kilitli || ap.tsKaydet.belirsizMi());
  };
  if (duzenlemeYolu) {
    const sonuc = await ap.tsKaydet.gonder({
      kilitDegisti: kilit,
      hazirla: async () => {
        const kontrol = aracKayitDogrula(girdi);
        if (!kontrol.gecerli) {
          return { hata: kontrol.hata };
        }
        if (plakaKayitliMi(ap.araclar, kontrol.nesne.plaka, ap.duzenleId)) {
          return { hata: "Bu plaka başka bir kayıtlı araçta zaten var." };
        }
        const anahtar = aracAnahtarAl();
        if (ap.anahtarDurumu !== "tamam" || !anahtar || !kisaAd()) {
          return { hata: "Fabrika anahtarı gerekli." };
        }
        let veriSifreli;
        try {
          veriSifreli = await aracSifrele(anahtar, kisaAd(), kontrol.nesne);
        } catch (e) {
          return { hata: (e && e.message) || "Araç bilgisi şifrelenemedi." };
        }
        return {
          yol: "/api/yaghane/arac/" + ap.duzenleId,
          yontem: "PUT",
          govde: { veri_sifreli: veriSifreli },
        };
      },
      cagir: api,
    });
    if (sonuc.durum === "mesgul") {
      return;
    }
    if (sonuc.durum === "iptal") {
      mesaj((sonuc.hazir && sonuc.hazir.hata) || "Araç güncellenemedi.", "hata");
      return;
    }
    if (sonuc.durum === "belirsiz") {
      mesaj(sonuc.mesaj, "uyari");
      kartlariCiz(true);
      return;
    }
    const r = sonuc.yanit;
    if (!r || r.status !== 200 || !r.body || !r.body.arac) {
      mesaj((r && r.body && r.body.mesaj) || "Araç güncellenemedi.", "hata");
      kartlariCiz(true);
      return;
    }
    const cozulmus = await satirCoz(r.body.arac);
    const idx = ap.araclar.findIndex((x) => x.id === cozulmus.id);
    if (idx >= 0) {
      ap.araclar[idx] = cozulmus;
    }
    ap.duzenleId = null;
    ap.formDurum = bosForm();
    mesaj("Kayıtlı araç güncellendi.");
    kartlariCiz(true);
    return;
  }
  const sonuc = await aracKaydetYeni(girdi, {
    tekSefer: ap.tsKaydet,
    kilitDegisti: kilit,
  });
  if (sonuc.mesgul) {
    return;
  }
  if (sonuc.belirsiz) {
    mesaj(sonuc.hata, "uyari");
    kartlariCiz(true);
    return;
  }
  if (!sonuc.ok) {
    mesaj(sonuc.hata || "Araç eklenemedi.", "hata");
    kartlariCiz(true);
    return;
  }
  ap.formDurum = bosForm();
  mesaj("Kayıtlı araç eklendi.");
  kartlariCiz(true);
}

async function aracKaydiSil(id) {
  if (ap.gonderiliyor || ap.tsKaydet.gonderiliyorMu() || ap.tsKaydet.belirsizMi()) {
    return;
  }
  ap.gonderiliyor = true;
  try {
    const r = await api("/api/yaghane/arac/" + id, "DELETE").catch(() => null);
    if (!r || r.status !== 200) {
      mesaj((r && r.body && r.body.mesaj) || "Araç silinemedi.", "hata");
      return;
    }
    ap.araclar = ap.araclar.filter((x) => x.id !== id);
    if (ap.duzenleId === id) {
      ap.duzenleId = null;
      ap.formDurum = bosForm();
    }
    ap.silOnayId = null;
    mesaj("Kayıtlı araç silindi.");
    kartlariCiz(true);
  } finally {
    ap.gonderiliyor = false;
  }
}

function aracKartiCiz(kap, zorla = false) {
  if (!kap) {
    return;
  }
  const goster = aracGocVarMi() && !destekModu() && !kantarCihaziMi();
  kap.classList.toggle("gizli", !goster);
  if (!goster) {
    kap.textContent = "";
    return;
  }
  if (!zorla && ap.tsKaydet.belirsizMi()) {
    return;
  }
  if (!zorla && typeof document !== "undefined") {
    const odak = document.activeElement;
    if (odak && kap.contains(odak) && (odak.tagName === "INPUT" || odak.tagName === "TEXTAREA")) {
      return;
    }
  }
  const onek = kap === ap.eskiAyarKap ? "arac-eski-" : "arac-";
  kap.textContent = "";
  const baslik = el("h2", null, "Kayıtlı araçlar");
  baslik.id = onek + "ayar-baslik";
  kap.append(
    baslik,
    el(
      "p",
      "not",
      "Sık gelen araçlar ve fabrikanın kendi toplama araçları. Plaka girilince kantar ekranı türü, geliş şeklini ve boş ağırlığı kendiliğinden tanır; bilgiler fabrika anahtarıyla şifreli saklanır."
    )
  );

  if (ap.anahtarDurumu !== "tamam" || !aracAnahtarAl()) {
    const uyari = el("p", "uyari arac-anahtar-uyari", "Fabrika anahtarı gerekli. Kayıtlı araçları görmek ve düzenlemek için bu cihaza fabrika anahtarını yükleyin.");
    uyari.dataset.aracAnahtarUyari = "1";
    kap.append(uyari);
    return;
  }

  const f = formDurumAl();
  const form = el("form", "arac-form");
  form.noValidate = true;

  const formBaslik = el("h3", "arac-alt-baslik", ap.duzenleId !== null ? "Aracı düzenle" : "Yeni araç ekle");
  form.append(formBaslik);

  // Plaka + boş ağırlık
  const ustSatir = el("div", "kabul-satir-iki");
  const plakaAlan = el("div", "kabul-alan");
  const plakaEtiket = el("label", null, "Plaka (zorunlu)");
  const plakaGiris = el("input");
  plakaGiris.type = "text";
  plakaGiris.id = onek + "plaka";
  plakaGiris.maxLength = 24;
  plakaGiris.autocomplete = "off";
  plakaGiris.placeholder = "45 ABC 467";
  plakaGiris.value = f.plaka;
  plakaEtiket.htmlFor = plakaGiris.id;
  plakaGiris.addEventListener("input", () => {
    f.plaka = plakaGiris.value;
  });
  plakaAlan.append(plakaEtiket, plakaGiris);

  const bosAlan = el("div", "kabul-alan");
  const bosEtiket = el("label", null, "Boş ağırlık (kg, isteğe bağlı)");
  const bosGiris = el("input");
  bosGiris.type = "text";
  bosGiris.inputMode = "decimal";
  bosGiris.id = onek + "bos-kg";
  bosGiris.autocomplete = "off";
  bosGiris.placeholder = "örn. 1850";
  bosGiris.value = f.bos_kg;
  bosEtiket.htmlFor = bosGiris.id;
  bosGiris.addEventListener("input", () => {
    f.bos_kg = bosGiris.value;
  });
  bosAlan.append(bosEtiket, bosGiris);
  ustSatir.append(plakaAlan, bosAlan);
  form.append(ustSatir);

  // Araç türü çipleri + Elle yaz
  const turAlan = el("div", "kabul-alan");
  turAlan.append(el("label", null, "Araç türü"));
  const turCipler = el("div", "kabul-cipler arac-tur-cipler");
  const elleGiris = el("input", f.turSecim === "__elle__" ? "arac-tur-elle" : "arac-tur-elle gizli");
  elleGiris.type = "text";
  elleGiris.id = onek + "tur-elle";
  elleGiris.maxLength = 30;
  elleGiris.autocomplete = "off";
  elleGiris.placeholder = "Araç türünü yaz (örn. İveco)";
  elleGiris.value = f.turElle;
  elleGiris.addEventListener("input", () => {
    f.turElle = elleGiris.value;
  });

  const turCipleriCiz = () => {
    turCipler.textContent = "";
    for (const t of ARAC_TURLERI) {
      const secili = f.turSecim === t;
      const b = dugme(t, "kabul-cip arac-cip" + (secili ? " ana" : ""), () => {
        f.turSecim = t;
        elleGiris.classList.add("gizli");
        turCipleriCiz();
      });
      b.dataset.aracTur = t;
      b.setAttribute("aria-pressed", secili ? "true" : "false");
      turCipler.append(b);
    }
    const elleSecili = f.turSecim === "__elle__";
    const elleBtn = dugme("✎ Elle yaz", "kabul-cip arac-cip" + (elleSecili ? " ana" : ""), () => {
      f.turSecim = "__elle__";
      elleGiris.classList.remove("gizli");
      turCipleriCiz();
      elleGiris.focus();
    });
    elleBtn.dataset.aracTur = "__elle__";
    elleBtn.setAttribute("aria-pressed", elleSecili ? "true" : "false");
    turCipler.append(elleBtn);
  };
  turCipleriCiz();
  turAlan.append(turCipler, elleGiris);
  form.append(turAlan);

  // Geliş şekli: Dökme / Parçalı
  const gelisAlan = el("div", "kabul-alan");
  gelisAlan.append(el("label", null, "Mal nasıl gelir?"));
  const gelisSatir = el("div", "kabul-tur-secim");
  const gelisCiz = () => {
    gelisSatir.textContent = "";
    const secenekler = [
      ["dokme", "Dökme · tek mal sahibi"],
      ["parcali", "Parçalı · birden çok mal sahibi"],
    ];
    for (const [kod, etiket] of secenekler) {
      const secili = f.gelis_sekli === kod;
      const b = dugme(etiket, "kabul-tur-dugme arac-gelis-btn" + (secili ? " ana" : ""), () => {
        f.gelis_sekli = kod;
        gelisCiz();
      });
      b.dataset.aracGelis = kod;
      b.setAttribute("aria-pressed", secili ? "true" : "false");
      gelisSatir.append(b);
    }
  };
  gelisCiz();
  gelisAlan.append(gelisSatir);
  form.append(gelisAlan);

  // Fabrikanın kendi aracı kutusu
  const fabrikaEtiket = el("label", "secim-satir arac-fabrika-satir");
  const fabrikaKutu = el("input");
  fabrikaKutu.type = "checkbox";
  fabrikaKutu.id = onek + "fabrika";
  fabrikaKutu.checked = Boolean(f.fabrika_araci);
  fabrikaKutu.addEventListener("change", () => {
    f.fabrika_araci = fabrikaKutu.checked;
  });
  fabrikaEtiket.htmlFor = fabrikaKutu.id;
  fabrikaEtiket.append(fabrikaKutu, document.createTextNode(" Fabrikanın kendi aracı"));
  form.append(fabrikaEtiket);

  // Kısa not
  const notAlan = el("div", "kabul-alan");
  const notEtiket = el("label", null, "Kısa not (isteğe bağlı)");
  const notGiris = el("input");
  notGiris.type = "text";
  notGiris.id = onek + "not";
  notGiris.maxLength = 120;
  notGiris.autocomplete = "off";
  notGiris.placeholder = "örn. Köy toplama aracı";
  notGiris.value = f.not;
  notEtiket.htmlFor = notGiris.id;
  notGiris.addEventListener("input", () => {
    f.not = notGiris.value;
  });
  notAlan.append(notEtiket, notGiris);
  form.append(notAlan);

  // Kaydet / Vazgeç düğmeleri
  const dugmeler = el("div", "dugmeler arac-form-dugmeler");
  const kaydetBtn = el("button", "ana arac-btn", ap.duzenleId !== null ? "Değişiklikleri kaydet" : "Aracı ekle");
  kaydetBtn.type = "submit";
  kaydetBtn.id = onek + "kaydet";
  dugmeler.append(kaydetBtn);
  if (ap.duzenleId !== null) {
    const vazgecBtn = dugme("Vazgeç", "arac-btn", duzenlemeyiSifirla);
    vazgecBtn.dataset.aracVazgec = "1";
    dugmeler.append(vazgecBtn);
  }
  form.append(dugmeler);
  const belirsizKutu = belirsizKutusuKur({
    takip: ap.tsKaydet,
    onYenidenDene: () => aracFormuKaydet(),
    onVazgec: () => {
      aracListesiYukle(true);
      kartlariCiz(true);
    },
    onDurumDegisti: () => kartlariCiz(true),
    anaDugmeSinif: "ana arac-btn",
    ikincilDugmeSinif: "arac-btn",
  });
  if (belirsizKutu) {
    form.append(belirsizKutu);
  }
  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    aracFormuKaydet();
  });
  kap.append(form);

  // Kayıtlı araçlar listesi
  const listeBaslik = el("h3", "arac-alt-baslik", "Kayıtlı araç listesi (" + ap.araclar.length + ")");
  kap.append(listeBaslik);
  if (ap.araclar.length === 0) {
    kap.append(el("p", "not", "Henüz kayıtlı araç yok."));
    if (ap.tsKaydet.belirsizMi() || ap.tsKaydet.gonderiliyorMu()) {
      formuKilitle(kap, true);
    }
    return;
  }
  const ul = el("ul", "arac-liste");
  for (const a of ap.araclar) {
    const li = el("li", "arac-satir" + (ap.duzenleId === a.id ? " secili" : ""));
    li.dataset.aracId = String(a.id);
    const bilgi = el("div", "arac-satir-bilgi");
    if (a.cozulemedi) {
      bilgi.append(
        el("strong", "arac-satir-baslik", "(eski anahtarla şifrelenmiş · okunamadı)"),
        el("p", "not", "Bu kayıt eski bir fabrika anahtarıyla yazılmış; silinebilir.")
      );
    } else {
      const baslikSatir = el("div", "arac-satir-ust");
      baslikSatir.append(el("strong", "arac-satir-baslik", aracBaslikEtiketi(a, a.plaka)));
      if (a.fabrika_araci) {
        baslikSatir.append(el("span", "kabul-tur-rozet arac-fabrika-rozet", "Fabrika aracı"));
      }
      bilgi.append(baslikSatir, el("p", "arac-satir-ozet", kayitliAracOzeti(a)));
      if (a.not) {
        bilgi.append(el("p", "not arac-satir-not", a.not));
      }
    }
    const islemler = el("div", "arac-satir-islemler");
    if (!a.cozulemedi) {
      const duzBtn = dugme("Düzenle", "arac-btn", () => duzenlemeyeAl(a));
      duzBtn.dataset.aracDuzenle = String(a.id);
      islemler.append(duzBtn);
    }
    if (ap.silOnayId === a.id) {
      const onayBtn = dugme("Evet, sil", "arac-btn tehlike", () => aracKaydiSil(a.id));
      onayBtn.dataset.aracSilOnay = String(a.id);
      const vazBtn = dugme("Vazgeç", "arac-btn", () => {
        ap.silOnayId = null;
        kartlariCiz(true);
      });
      islemler.append(onayBtn, vazBtn);
    } else {
      const silBtn = dugme("Sil", "arac-btn", () => {
        ap.silOnayId = a.id;
        kartlariCiz(true);
      });
      silBtn.dataset.aracSil = String(a.id);
      islemler.append(silBtn);
    }
    li.append(bilgi, islemler);
    ul.append(li);
  }
  kap.append(ul);
  if (ap.tsKaydet.belirsizMi() || ap.tsKaydet.gonderiliyorMu()) {
    formuKilitle(kap, true);
  }
}

function kartlariCiz(zorla = false) {
  aracKartiCiz(ap.ayarKap, zorla);
  aracKartiCiz(ap.eskiAyarKap, zorla);
}

/** panel.js Ayarlar sayfası için "Kayıtlı araçlar" kartı (#arac-ayar-kart). */
export function aracAyarKabi() {
  const kap = el("section", "kart arac-ayar-kart gizli");
  kap.id = "arac-ayar-kart";
  kap.setAttribute("aria-labelledby", "arac-ayar-baslik");
  ap.ayarKap = kap;
  aracKartiCiz(kap, true);
  return kap;
}

/** ofis.js açılışta bir kez bağlar (eski görünümde #arac-ayar-kart-eski ekler). */
export function aracBagla(yardim) {
  ap.yardim = yardim || {};
  if (
    typeof document !== "undefined" &&
    !document.documentElement.classList.contains("yeni-panel") &&
    !kantarCihaziMi() &&
    !ap.eskiAyarKap
  ) {
    const ref = $("kabul-ayar-kart-eski") || $("ayar-form");
    if (ref) {
      const kap = el("section", "kart arac-ayar-kart gizli");
      kap.id = "arac-ayar-kart-eski";
      kap.setAttribute("aria-labelledby", "arac-eski-ayar-baslik");
      ref.after(kap);
      ap.eskiAyarKap = kap;
    }
  }
}

/** ofis.js her /api/yaghane/gun cevabında çağırır. */
export async function aracVerisi(veri, anahtarDurumu) {
  const oncekiIz = aktifAnahtarIzi();
  ap.veri = veri || null;
  ap.anahtarDurumu = anahtarDurumu || null;
  if (oncekiIz !== aktifAnahtarIzi()) {
    ap.yuklendiAnahtar = "";
    ap.turHarita.clear();
  }
  if (!aracGocVarMi() || destekModu()) {
    ap.araclar = [];
    kartlariCiz(false);
    return;
  }
  if (ap.anahtarDurumu === "tamam" && aracAnahtarAl()) {
    await aracListesiYukle(false);
    if (Array.isArray(ap.veri.kabuller)) {
      await Promise.all(ap.veri.kabuller.map(aracTuruCozKabul));
    }
  } else {
    ap.araclar = [];
  }
  kartlariCiz(false);
}
