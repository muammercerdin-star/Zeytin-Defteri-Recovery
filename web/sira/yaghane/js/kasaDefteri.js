// Kasa defteri ekranları (T4a): Kasa (#kasa), Masraflar (#masraflar), Gün sonu (#gunsonu), Gösterge panelindeki kasa
// kartı ve üst şeritteki "− Masraf gir" / "₺ Tahsilat al" kısayolları. Yalnız yeni görünümde ve kasa defteri açıkken
// (kasa_acik = 1 ve goc-kasa: ayar.kasa_gunu dolu). Tutar, kategori, not ve kapanış rakamları bu bilgisayarda fabrika
// anahtarından türetilen veri anahtarıyla şifrelenir ve çözülür; sunucu okuyamaz. Hesaplar saf kasaHesap.js'te;
// burada DOM, istek ve şifreleme var. Veri ekrana yalnız textContent ile yazılır (CSP: satır içi stil ve HTML yok).
import { kayitCoz, kayitSifrele } from "./anahtar.js";
import { kurusOku, tutarYaz, tlYaz, uzunTarih } from "./cari.js";
import { a4GunSonuYazdir, farkYaz, gunSonuFisiYazdir } from "./fis.js";
import { acikTartimlar } from "./kantar.js";
import { daraBekleyenKabuller } from "./kabulHesap.js";
import { bugunDarasizSayisi, darasizNotuSayi } from "./ozet.js";
import { kantarPlakasi } from "./kantarPanel.js";
import {
  KASA_FILTRELERI, KASA_SEKILLERI, MASRAF_KATEGORILERI, acilisDevriNesnesi, acilisOpu, atlananGunler, beklenenNakit, buyukTutarSorusu, devirBul,
  donemAraligi, donemMasraflari, duzeltilmisNesne, girisNesnesi, gunDevriBul, gunKaydir, gunToplami, iptalNesnesi,
  kapanisNesnesi, kapanisOpu, kasaSuz, kasadakiNakit, kategoriAdi, kategoriListesi, masrafNesnesi, nakitFarki,
} from "./kasaHesap.js";
import { tahsilatIcinSec, tutarOnayla, ureticiAdi } from "./kasa.js";
import { islemKimligi } from "./kuyruk.js";
import { api, depo, dugme, el, saat } from "./ortak.js";
import { bekleyenParaSayisi, kuyruktakiKasaSatirlari, paraKuyruga } from "./cevrimdisiPara.js";

/** Bu dosyanın çizdiği sayfalar (panel-menu.js KOSULLU_SAYFALAR'da "kasa_defteri" koşullu). */
export const KASA_DEFTERI_SAYFALARI = ["kasa", "masraflar", "gunsonu"];
const SAYFA_LIMIT = 500;
const EN_COK_SAYFA = 200;
const SON_KAPANIS = 7;
const GOSTERGE_SATIR = 6;
/** Gösterge kartı en çok bu sıklıkla yeniden çekilir (yazım olunca hemen). */
const GOSTERGE_YENILEME_MS = 60 * 1000;
/** Bitenler kasa okuma hatasından sonra otomatik yeniden deneme aralığı. */
const BITENLER_HATA_BEKLE_MS = 15 * 1000;

const d = {
  veri: null,
  anahtarDurumu: null,
  yardim: {},
  kaplar: new Map(),
  gostergeKap: null,
  ust: null,
  sayfa: null,
  sonAnahtar: null,
  onbellek: new Map(),
  gunler: new Map(),
  acikRozetGunu: null,
  kiyas: new Map(),
  kiyasYukleniyor: false,
  // YD19.4 (B4): okuma gerçekten başarısız olan kıyas günleri ("Okunamadı" yalnız bunlarda).
  kiyasHata: new Set(),
  sonKapanislar: null,
  // YD41: başka ekranın yazdıklarını görmek için (kasaTazele)
  yazimNo: 0,
  adsizlar: new Set(),
  sonSurum: undefined,
  tazeleniyor: false,
  tazeTekrar: false,
  gun: null,
  filtre: "hepsi",
  odak: null,
  masraf: { kategori: "", tutar: "", sekil: "nakit", not: "", op: null, iz: null },
  giris: { acik: false, tutar: "", sekil: "nakit", aciklama: "", op: null, iz: null },
  duzelt: null,
  iptal: null,
  gunsonu: { gun: null, sayilan: "", kart: "", havale: "", not: "", acilis: "", onay: false, kantarOnay: false, gonderiliyor: false, iz: null },
  donem: "hafta",
  tumSatirlar: null,
  gostergeZamani: 0,
  gostergeYukleniyor: false,
  gostergeHata: false,
  bugunYukleniyor: false,
  bugunHata: false,
  bugunHataZamani: 0,
};

// ---------------------------------------------------------------- ortak yardımcılar

function ayar() {
  return (d.veri && d.veri.ayar) || {};
}

function bugun() {
  return ayar().kasa_gunu || null;
}

function kisaAd() {
  return d.veri ? d.veri.yaghane.kisa_ad : "";
}

function veriAnahtari() {
  const a = d.yardim.anahtarlar ? d.yardim.anahtarlar() : null;
  return a && a.veri ? a.veri : null;
}

/** Kasa defteri menüde var mı: kasa açık ve goc-kasa uygulanmış. */
function defterAcik() {
  return Boolean(ayar().kasa_acik && ayar().kasa_gunu);
}

/** Ekranlar çalışabilir mi: defter açık ve bu bilgisayarda fabrika anahtarı var. */
function defterHazir() {
  return defterAcik() && d.anahtarDurumu === "tamam" && Boolean(veriAnahtari());
}

function mesaj(metin, tur) {
  if (d.yardim.mesaj) {
    d.yardim.mesaj(metin, tur);
  }
}

function baslik(ad, ust) {
  if (d.yardim.baslik) {
    d.yardim.baslik(ad, ust || null);
  }
}

function rozetleriYenile() {
  if (d.yardim.rozet) {
    d.yardim.rozet();
  }
}

function baglanti(href, metin, sinif) {
  const a = el("a", sinif || null, metin);
  a.href = href;
  return a;
}

function giris(etiketMetni, id, deger, ek) {
  const kutu = el("div", "panel-kasa-alan");
  const l = el("label", null, etiketMetni);
  l.htmlFor = id;
  const g = el("input");
  g.id = id;
  g.autocomplete = "off";
  g.value = deger === undefined || deger === null ? "" : String(deger);
  if (ek && ek.mod) {
    g.inputMode = ek.mod;
  }
  if (ek && ek.yer) {
    g.placeholder = ek.yer;
  }
  if (ek && ek.uzunluk) {
    g.maxLength = ek.uzunluk;
  }
  kutu.append(l, g);
  return { kutu, giris: g };
}

/** Seçmeli düğme grubu (kategori, ödeme şekli): aria-pressed ile; seçim değişince sec(deger). */
function secimGrubu(etiketMetni, sinif, secenekler, secili, sec) {
  const kutu = el("div", "panel-kasa-secim-grup " + sinif);
  kutu.setAttribute("role", "group");
  kutu.setAttribute("aria-label", etiketMetni);
  for (const [deger, ad] of Object.entries(secenekler)) {
    const b = dugme(ad, "panel-cip-dugme", () => {
      for (const x of kutu.querySelectorAll("button")) {
        x.setAttribute("aria-pressed", x === b ? "true" : "false");
      }
      sec(deger);
      b.dispatchEvent(new Event("input", { bubbles: true }));
    });
    b.dataset.deger = deger;
    b.setAttribute("aria-pressed", deger === secili ? "true" : "false");
    kutu.append(b);
  }
  return kutu;
}

function kart(baslikMetni, sinif) {
  const s = el("section", "kart panel-kasa-kart" + (sinif ? " " + sinif : ""));
  if (baslikMetni) {
    s.append(el("h3", "panel-kasa-baslik", baslikMetni));
  }
  return s;
}

function tlKutusu(kurus) {
  return tutarYaz(kurus);
}

/** "5 Aralık 2026 Cumartesi" (kasa gününün takvim günü). */
function gunYazisi(gun) {
  const t = new Date(gun + "T12:00:00Z");
  return t.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long", timeZone: "UTC" });
}

/** "4 Aralık" (kasa günü). */
function kisaGun(gun) {
  return new Date(gun + "T12:00:00Z").toLocaleDateString("tr-TR", { day: "numeric", month: "long", timeZone: "UTC" });
}

function hataMetni(r, varsayilan) {
  return (r && r.body && r.body.mesaj) || varsayilan || "İnternet yok; kayıt yazılmadı. Yeniden dene (aynı kayıt iki kez yazılmaz).";
}

// ---------------------------------------------------------------- veri: çek ve çöz

async function coz(tablo, op, metin) {
  const iz = tablo + "|" + op + "|" + metin;
  if (d.onbellek.has(iz)) {
    return d.onbellek.get(iz);
  }
  const nesne = await kayitCoz(veriAnahtari(), kisaAd(), tablo, op, metin);
  d.onbellek.set(iz, nesne);
  return nesne;
}

/** Sunucunun kasa satırı → çözülmüş satır (içerik + düz alanlar); çözülemezse cozulemedi. */
async function satirCoz(r) {
  const n = await coz("kasa_hareket", r.op_id, r.veri_sifreli);
  const meta = {
    id: r.id,
    zaman: r.zaman,
    gun: r.gun,
    kaynak: r.kaynak,
    cari_id: r.cari_id,
    uretici_id: r.uretici_id,
    sira_id: r.sira_id,
    iptal: r.iptal,
    surum: r.surum,
    op_id: r.op_id,
    kullanici_adi: r.kullanici_adi,
  };
  if (!n) {
    return { ...meta, cozulemedi: true };
  }
  return { ...n, ...meta };
}

async function kapanisCoz(r) {
  if (!r) {
    return null;
  }
  const n = await coz("gun_kapanis", kapanisOpu(r.gun), r.veri_sifreli);
  const meta = { gun: r.gun, zaman: r.zaman, surum: r.surum, kullanici_adi: r.kullanici_adi };
  if (!n) {
    return { ...meta, cozulemedi: true };
  }
  return { ...n, ...meta };
}

async function acilisCoz(r) {
  if (!r) {
    return null;
  }
  const n = await coz("kasa_acilis", acilisOpu(r.gun), r.veri_sifreli);
  const meta = { gun: r.gun, zaman: r.zaman, surum: r.surum, kullanici_adi: r.kullanici_adi };
  if (!n) {
    return { ...meta, cozulemedi: true };
  }
  return { ...n, ...meta };
}

/** Sayfalı kasa listesi (sorgu: "gun=…" ya da boş = hepsi). Hata olursa null. */
async function satirlariCek(sorgu) {
  const satirlar = [];
  let sonra = 0;
  for (let i = 0; i < EN_COK_SAYFA; i++) {
    const r = await api("/api/yaghane/kasa?" + (sorgu ? sorgu + "&" : "") + "sonra=" + sonra + "&limit=" + SAYFA_LIMIT).catch(() => null);
    if (!r || r.status !== 200) {
      return null;
    }
    satirlar.push(...r.body.hareketler);
    if (!r.body.devam || r.body.hareketler.length === 0) {
      break;
    }
    sonra = r.body.hareketler[r.body.hareketler.length - 1].id;
  }
  return Promise.all(satirlar.map(satirCoz));
}

/**
 * Bir kasa gününün bilgisi: satırlar, o günün kapanışı ve devir için bir önceki kapanış. Bellekte tutulur; yazım
 * olunca gunUnut ile düşer. Hata olursa null.
 */
async function gunBilgisi(gun) {
  if (d.gunler.has(gun)) {
    return d.gunler.get(gun);
  }
  const bilgi = await gunOku(gun);
  if (bilgi) {
    d.gunler.set(gun, bilgi);
    if (gun === d.acikRozetGunu) {
      d.acikRozetGunu = null;
    }
  }
  return bilgi;
}

/** Günü sunucudan okur; belleğe yazmaz. */
async function gunOku(gun) {
  const [satirlar, kendi, onceki, acilisR] = await Promise.all([
    satirlariCek("gun=" + gun),
    api("/api/yaghane/gun-kapanis?gun=" + gun).catch(() => null),
    api("/api/yaghane/gun-kapanis?son=1&once=" + gun).catch(() => null),
    api("/api/yaghane/kasa-acilis?gun=" + gun).catch(() => null),
  ]);
  if (!satirlar || !kendi || kendi.status !== 200 || !onceki || onceki.status !== 200) {
    return null;
  }
  const acilisGoc = Boolean(acilisR && acilisR.status === 200);
  const acilisHam = acilisGoc && acilisR.body ? acilisR.body.acilis : null;
  const bilgi = {
    satirlar,
    kapanis: await kapanisCoz(kendi.body.kapanis),
    onceki: await kapanisCoz(onceki.body.kapanislar[0] || null),
    acilis: await acilisCoz(acilisHam),
    acilisGoc,
  };
  return bilgi;
}

const farkliMi = (a, b) => JSON.stringify(a) !== JSON.stringify(b);

function gosterilenGun() {
  if (d.sayfa === "kasa") {
    return d.gun || bugun();
  }
  return d.sayfa === "gunsonu" ? d.gunsonu.gun || bugun() : bugun();
}

/**
 * YD41: başka ekranda yazılan tahsilat, teslim, masraf ya da kapanış. Eski sayılar ekranda dururken arkada yeniden
 * okunur; fark varsa ekran yenilenir. Bu ekrandan yazım araya girdiyse okunan eski sayılır ve atılır.
 */
async function kasaTazele() {
  if (!defterHazir() || !bugun() || cevrimdisiMi()) {
    return;
  }
  if (d.tazeleniyor) {
    d.tazeTekrar = true;
    return;
  }
  d.tazeleniyor = true;
  try {
    const sayfa = d.sayfa;
    const no = d.yazimNo;
    let degisti = false;
    if (sayfa === "masraflar") {
      const satirlar = d.tumSatirlar ? await satirlariCek("") : null;
      if (satirlar && no === d.yazimNo && farkliMi(satirlar, d.tumSatirlar)) {
        d.tumSatirlar = satirlar;
        degisti = true;
      }
    } else {
      const gun = gosterilenGun();
      const yeni = d.gunler.has(gun) ? await gunOku(gun) : null;
      if (yeni && no === d.yazimNo && farkliMi(yeni, d.gunler.get(gun))) {
        d.gunler.set(gun, yeni);
        d.sonKapanislar = null;
        degisti = true;
      }
    }
    if (!degisti) {
      return;
    }
    rozetleriYenile();
    if (d.yardim.kasaGuncellendi) {
      d.yardim.kasaGuncellendi();
    }
    if (d.sayfa !== sayfa) {
      return;
    }
    if (sayfa === "ozet") {
      gostergeYenile(false);
    } else if (KASA_DEFTERI_SAYFALARI.includes(sayfa)) {
      tazeCiz(sayfa);
    }
  } finally {
    d.tazeleniyor = false;
    if (d.tazeTekrar) {
      d.tazeTekrar = false;
      void kasaTazele();
    }
  }
}

/** YD41: Kasa caridan önce açıldıysa satırda "üretici" yazar; cari okununca ad gelir. Yarım yazı varsa dokunmaz. */
export function kasaAdlariYenile() {
  const geldi = [...d.adsizlar].some((id) => ureticiAdi(id));
  if (d.sayfa === "kasa" && geldi && !formDoluMu("kasa")) {
    d.adsizlar.clear();
    void odakliCiz("kasa");
  }
}

const ilkDegerler = new WeakMap();

/** Kutuların çizildiği andaki değeri; sonradan değişen kutu elle yazılmış sayılır. */
function ilkDegerleriAl(kap) {
  for (const g of kap.querySelectorAll("input, textarea")) {
    ilkDegerler.set(g, String(g.value || ""));
  }
}

function elleYazildi(g) {
  if (["date", "checkbox", "radio"].includes(g.type)) {
    return false;
  }
  return String(g.value || "").trim() !== (ilkDegerler.get(g) || "").trim();
}

/** Yeniden çizer; imleç boş bir kutudaysa aynı kutuya geri konur. */
async function odakliCiz(sayfa) {
  const kap = d.kaplar.get(sayfa);
  const odak = document.activeElement;
  const kimlik = kap && odak && kap.contains(odak) ? odak.id : "";
  await kasaDefteriSayfa(sayfa);
  const yeni = kimlik ? document.getElementById(kimlik) : null;
  if (yeni && d.sayfa === sayfa && kap.contains(yeni) && (!document.activeElement || document.activeElement === document.body)) {
    yeni.focus({ preventScroll: true });
  }
}

function formDoluMu(sayfa) {
  const kap = d.kaplar.get(sayfa);
  const odak = document.activeElement;
  const icinde = Boolean(kap && odak && kap.contains(odak));
  // YD43: ekranın kendi doldurduğu kutu ("Dünden kalan para") ve içinde imleç duran boş kutu yarım yazı sayılmaz.
  const seciyor = icinde && (odak.tagName === "SELECT" || odak.type === "date");
  const yaziyor = icinde && ["INPUT", "TEXTAREA"].includes(odak.tagName) && elleYazildi(odak);
  const dolu = Boolean(kap) && sayfa === "kasa" && [...kap.querySelectorAll("input, textarea")].some(elleYazildi);
  return seciyor || yaziyor || dolu || Boolean(d.duzelt) || Boolean(d.iptal);
}

/** Yeni veriyle çizer. Yarım kalan yazı varsa silmez; "Yenile" düğmeli bir uyarı koyar. */
function tazeCiz(sayfa) {
  const kap = d.kaplar.get(sayfa);
  if (!kap || d.gunsonu.gonderiliyor) {
    return;
  }
  if (!formDoluMu(sayfa)) {
    void odakliCiz(sayfa);
    return;
  }
  if (document.getElementById("kasa-taze-uyari")) {
    return;
  }
  const uyari = el("p", "uyari");
  uyari.id = "kasa-taze-uyari";
  uyari.setAttribute("role", "status");
  uyari.append("Başka ekranda kasaya kayıt girildi; buradaki toplamlar eski. ", dugme("Yenile", "kucuk", async () => {
    // Yazılanlar yeni çizilen kutulara geri konur.
    const yazilan = [...kap.querySelectorAll("input[id], textarea[id]")]
      .filter(elleYazildi)
      .map((g) => [g.id, g.value]);
    await kasaDefteriSayfa(sayfa);
    for (const [id, deger] of yazilan) {
      const g = document.getElementById(id);
      if (g && kap.contains(g)) {
        g.value = deger;
        g.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  }));
  kap.prepend(uyari);
}

function gunUnut(gun) {
  if (d.acikRozetGunu === gun) {
    d.acikRozetGunu = null;
  }
  d.yazimNo += 1;
  d.gunler.delete(gun);
  d.kiyas.delete(gun);
  d.sonKapanislar = null;
  d.tumSatirlar = null;
  d.gostergeZamani = 0;
  d.bugunHata = false;
  d.bugunHataZamani = 0;
}

export function kasaOnbellekTemizle() {
  // Teslim kasa hareketlerini değiştirir, kapanışı değiştirmez.
  const gun = bugun();
  const acik = gunSonuAcikMi();
  gunUnut(gun);
  d.acikRozetGunu = acik ? gun : null;
}

async function sonKapanislar() {
  if (d.sonKapanislar) {
    return d.sonKapanislar;
  }
  const r = await api("/api/yaghane/gun-kapanis?son=" + SON_KAPANIS).catch(() => null);
  if (!r || r.status !== 200) {
    return null;
  }
  d.sonKapanislar = await Promise.all(r.body.kapanislar.map(kapanisCoz));
  return d.sonKapanislar;
}

/** Devir: önce o günün kaydedilmiş açılış devri (kasa_acilis), yoksa bir önceki kapanışın sayılan nakdi. */
function devirOf(bilgi, gun) {
  return gunDevriBul(bilgi.acilis, bilgi.onceki ? [bilgi.onceki] : [], gun);
}

/** Bugün kapanmadı mı (Gün sonu rozeti). Bilinmiyorsa (yüklenmedi, defter kapalı) false. */
export function gunSonuAcikMi() {
  if (!defterHazir() || !bugun()) {
    return false;
  }
  const b = d.gunler.get(bugun());
  return b ? !b.kapanis : d.acikRozetGunu === bugun();
}

/** Salt okunur: bugünün geçerli devri (kasa_acilis veya önceki kapanış); yüklenmediyse null. */
export function kasaBugunDevri() {
  if (!defterHazir() || !bugun()) {
    return null;
  }
  const b = d.gunler.get(bugun());
  if (!b) {
    return null;
  }
  return devirOf(b, bugun());
}

/**
 * YD5 v6 (Gösterge ve Bitenler kartları): bugünkü kasa satırlarının önbellekteki kopyası. Salt okunur: istek atmaz,
 * yazmaz, önbelleği değiştirmez. Defter hazır değilse ya da bugün henüz yüklenmediyse null.
 */
export function kasaBugunSatirlari() {
  if (!defterHazir() || !bugun()) {
    return null;
  }
  const b = d.gunler.get(bugun());
  return b && Array.isArray(b.satirlar) ? b.satirlar.slice() : null;
}

/** Salt okunur: belirli bir günün (dün / geçen hafta) önbellekteki kasa satırları; yoksa null. */
export function kasaGunSatirlari(gun) {
  if (!defterHazir() || !gun) {
    return null;
  }
  const b = d.gunler.get(gun);
  if (b && Array.isArray(b.satirlar)) {
    return b.satirlar.slice();
  }
  const k = d.kiyas.get(gun);
  return Array.isArray(k) ? k.slice() : null;
}

/** Salt okunur: bugünden bir önceki kapanış kaydı (dünün çekmece nakdi için); yoksa null. */
export function kasaOncekiKapanis() {
  if (!defterHazir() || !bugun()) {
    return null;
  }
  const b = d.gunler.get(bugun());
  return b && b.onceki ? b.onceki : null;
}

/**
 * YD17.3 (H7): Bugünkü kasa defterinin okuma durumu (salt okunur; istek atmaz, yazmaz).
 * Bitenler "Kapanan tahsilat" kartı okurken "Yükleniyor…", hazır olunca tutar gösterir.
 */
export function kasaBugunDurumu() {
  if (!d.veri) {
    return "yukleniyor";
  }
  if (!defterAcik()) {
    return "kapali";
  }
  if (!defterHazir()) {
    return "anahtar";
  }
  if (d.gunler.has(bugun())) {
    return "hazir";
  }
  if (d.bugunYukleniyor || d.gostergeYukleniyor) {
    return "yukleniyor";
  }
  if (d.bugunHata || d.gostergeHata) {
    return "hata";
  }
  return "bekliyor";
}

/**
 * YD19.4 (B4): dün / geçen hafta kasa satırlarının okuma durumu (salt okunur). "hazir" | "yukleniyor" | "hata" |
 * "kapali" | "anahtar". Okunmadıysa ve hata yoksa "yukleniyor": veri gelmeden "0 TL" ya da "okunamadı" yazılmaz.
 */
export function kasaKiyasDurumu(gun) {
  if (!defterAcik()) {
    return "kapali";
  }
  if (!defterHazir()) {
    return "anahtar";
  }
  if (gun && (d.gunler.has(gun) || d.kiyas.has(gun))) {
    return "hazir";
  }
  if (gun && d.kiyasHata.has(gun)) {
    return "hata";
  }
  return "yukleniyor";
}

// ---------------------------------------------------------------- panel bağlantısı

/** YD17.3 (H7): Bitenler doğrudan açıldığında bugünkü kasayı kendisi okur; okurken ve bitince v6'yı yeniler. */
async function bugunKasaYukle(zorla = false) {
  if (!defterHazir() || !bugun()) {
    return;
  }
  if (d.gunler.has(bugun()) || d.bugunYukleniyor || d.gostergeYukleniyor) {
    return;
  }
  if (!zorla && d.bugunHata && Date.now() - d.bugunHataZamani < BITENLER_HATA_BEKLE_MS) {
    return;
  }
  d.bugunYukleniyor = true;
  d.bugunHata = false;
  if (d.yardim.kasaGuncellendi) {
    d.yardim.kasaGuncellendi();
  }
  try {
    const bilgi = await gunBilgisi(bugun());
    d.bugunHata = !bilgi;
    d.bugunHataZamani = bilgi ? 0 : Date.now();
  } catch {
    d.bugunHata = true;
    d.bugunHataZamani = Date.now();
  } finally {
    d.bugunYukleniyor = false;
    rozetleriYenile();
    if (d.yardim.kasaGuncellendi) {
      d.yardim.kasaGuncellendi();
    }
  }
}

/** panel.js'in kurduğu sayfa kabı (bir kez). */
export function kasaDefteriKabi(sayfa) {
  const kap = el("div", "panel-kasa panel-kasa-defter");
  kap.dataset.kasa = sayfa;
  d.kaplar.set(sayfa, kap);
  return kap;
}

/** Gösterge panelinin altındaki kasa kartı ve son 6 hareket (yalnız defter açıkken görünür). */
export function kasaGostergeKabi() {
  const kap = el("section", "panel-kasa-gosterge gizli");
  kap.id = "ozet-kasa";
  kap.setAttribute("aria-label", "Kasa");
  d.gostergeKap = kap;
  return kap;
}

/** Üst şeritteki kısayollar: "− Masraf gir" (defter açıkken) ve "₺ Tahsilat al" (kasa açıkken). */
export function kasaUstDugmeleri() {
  const kutu = el("div", "panel-kasa-kisayol");
  const masraf = dugme("− Masraf gir", "", () => {
    d.odak = "masraf";
    d.gun = null;
    d.duzelt = null;
    d.iptal = null;
    d.giris.acik = false;
    if (window.location.hash === "#kasa") {
      kasaDefteriSayfa("kasa");
      return;
    }
    window.location.hash = "#kasa";
  });
  masraf.id = "ust-masraf-gir";
  const tahsilat = dugme("₺ Tahsilat al", "", () => tahsilatIcinSec());
  tahsilat.id = "ust-tahsilat-al";
  kutu.append(masraf, tahsilat);
  d.ust = { kutu, masraf, tahsilat };
  ustDugmeleriYaz();
  return kutu;
}

function ustDugmeleriYaz() {
  if (!d.ust) {
    return;
  }
  d.ust.masraf.classList.toggle("gizli", !defterAcik());
  d.ust.tahsilat.classList.toggle("gizli", !ayar().kasa_acik);
  d.ust.kutu.classList.toggle("gizli", !ayar().kasa_acik);
}

/** ofis.js'teki yardımcılar (anahtarlar, mesaj) ve panelin başlık / rozet yardımcıları. */
export function kasaDefteriYardimi(yardim) {
  d.yardim = yardim || {};
}

/** Her /gun yüklemesinden sonra (ek istek yok; kasa verisi yalnız kasa sayfasında ya da göstergede çekilir). */
export function kasaDefteriVerisi(veri, anahtarDurumu) {
  const onceHazir = defterHazir();
  const onceBugun = bugun();
  d.veri = veri || null;
  d.anahtarDurumu = anahtarDurumu || null;
  const anahtar = veriAnahtari();
  if (anahtar !== d.sonAnahtar || onceBugun !== bugun()) {
    d.sonAnahtar = anahtar;
    d.onbellek.clear();
    d.gunler.clear();
    d.acikRozetGunu = null;
    d.sonKapanislar = null;
    d.tumSatirlar = null;
    d.gostergeZamani = 0;
    d.bugunHata = false;
    d.bugunHataZamani = 0;
  }
  const surum = veri ? veri.veri_surum : undefined;
  if (surum !== undefined && d.sonSurum !== undefined && surum !== d.sonSurum) {
    const acik = gosterilenGun();
    for (const g of [...d.gunler.keys()]) {
      if (g !== acik && g !== bugun()) {
        d.gunler.delete(g);
      }
    }
    if (d.sayfa !== "masraflar") {
      d.tumSatirlar = null;
    }
    void kasaTazele();
  }
  if (surum !== undefined) {
    d.sonSurum = surum;
  }
  ustDugmeleriYaz();
  gostergeYenile(false);
  if (d.sayfa === "bitenler") {
    void bugunKasaYukle(false);
  }
  if (onceHazir !== defterHazir() && d.sayfa && KASA_DEFTERI_SAYFALARI.includes(d.sayfa)) {
    kasaDefteriSayfa(d.sayfa);
  }
}

/** panel.js her sayfa değişiminde çağırır. Kasa defteri sayfası değilse yalnız hatırlar (Bitenler'de kasayı okur). */
export async function kasaDefteriSayfa(sayfa) {
  const degisti = d.sayfa !== sayfa;
  d.sayfa = sayfa;
  if (degisti) {
    void kasaTazele();
  }
  if (sayfa === "ozet") {
    gostergeYenile(false);
  }
  if (sayfa === "bitenler") {
    void bugunKasaYukle(true);
  }
  const kap = d.kaplar.get(sayfa);
  if (!kap) {
    return;
  }
  if (degisti) {
    d.duzelt = null;
    d.iptal = null;
    d.gunsonu.onay = false;
  }
  if (!defterHazir()) {
    kilitCiz(kap);
    return;
  }
  if (sayfa === "kasa") {
    await kasaCiz(kap);
    ilkDegerleriAl(kap);
    return;
  }
  if (sayfa === "masraflar") {
    await masraflarCiz(kap);
    return;
  }
  await gunSonuCiz(kap);
  ilkDegerleriAl(kap);
}

/** Sayfa hâlâ açık mı (yükleme sürerken başka sayfaya geçildiyse çizilmez). */
function halaAcik(sayfa) {
  return d.sayfa === sayfa;
}

function kilitCiz(kap) {
  kap.textContent = "";
  const k = el("section", "kart panel-kasa-kilit");
  k.setAttribute("role", "status");
  if (!d.veri) {
    k.append(el("p", "not", "Yükleniyor…"));
  } else if (!defterAcik()) {
    k.append(el("h3", "panel-kasa-baslik", "Kasa defteri kapalı"));
    k.append(el("p", "not", "Kasa ve cari açıkken ve veritabanı güncellemesi (goc-kasa) uygulanınca açılır."));
  } else {
    k.append(el("h3", "panel-kasa-baslik", "Kasa için fabrika parolası gerekli"));
    k.append(el("p", "not", "Müşteri isimleri bu cihazda kapalı. Açmak için fabrika parolasını girin."));
    k.append(baglanti("#anahtar", "Fabrika anahtarı →", "panel-ozet-git"));
  }
  kap.append(k);
}

function bekleCiz(kap, metin) {
  kap.textContent = "";
  const p = el("p", "panel-bos", metin);
  p.setAttribute("role", "status");
  kap.append(p);
}

function hataCiz(kap, metin, yeniden) {
  kap.textContent = "";
  const k = el("section", "kart panel-kasa-kilit");
  k.append(el("p", "hata", metin), dugme("Yeniden dene", "ana", yeniden));
  kap.append(k);
}

// ---------------------------------------------------------------- satır metinleri

/** Kasa satırının açıklaması ve alt yazısı (tabloda ve göstergede). */
function satirMetni(s) {
  if (s.cozulemedi) {
    return { ana: "(bu bilgisayarın anahtarıyla okunamadı)", alt: s.kullanici_adi || "" };
  }
  const bulunan = s.kaynak === "CARI" ? ureticiAdi(s.uretici_id, d.yardim.ortakAdlar?.()) : "";
  if (s.kaynak === "CARI" && s.uretici_id && !bulunan) {
    d.adsizlar.add(s.uretici_id);
  }
  const ad = s.kaynak === "CARI" ? bulunan || "üretici" : "";
  let ana = kategoriAdi(s.kategori);
  let alt = s.kullanici_adi || "";
  if (s.kaynak === "CARI" && s.kategori === "duzeltme") {
    ana = "Tahsilat düzeltmesi · " + ad + (s.sebep ? " (" + s.sebep + ")" : "");
    alt = "otomatik (ters kayıt)";
  } else if (s.kaynak === "CARI") {
    ana = "Cari tahsilat · " + ad;
    alt = /teslim/.test(String(s.aciklama || "")) ? "otomatik (teslim)" : "otomatik";
  } else if (s.kaynak === "GIRIS") {
    ana = "Diğer giriş" + (s.aciklama ? " · " + s.aciklama : "");
  } else if (s.aciklama) {
    ana += " · " + s.aciklama;
  }
  if (Number(s.iptal) === 1) {
    alt = "iptal" + (s.iptal_sebep ? ": " + s.iptal_sebep : "") + (alt ? " · " + alt : "");
  }
  return { ana, alt };
}

function turAdi(s) {
  if (s.kaynak === "CARI") {
    return s.kategori === "duzeltme" ? "Düzeltme" : "Tahsilat";
  }
  return s.kaynak === "GIRIS" ? "Giriş" : "Masraf";
}

/** Çözülmüş satırın yalnız şifreli içerik alanları (düz alanlar şifreli içeriğe kopyalanmaz). */
function icerikOf(s) {
  const icerik = {};
  for (const ad of ["yon", "kategori", "tutar_kurus", "sekil", "aciklama", "sebep"]) {
    if (s[ad] !== undefined) {
      icerik[ad] = s[ad];
    }
  }
  return icerik;
}

function tutarHucresi(s) {
  if (s.cozulemedi) {
    return el("td", "tutar", "—");
  }
  const isaret = s.yon === "G" ? "+" : "−";
  return el("td", "tutar " + (s.yon === "G" ? "giris" : "cikis"), isaret + tutarYaz(s.tutar_kurus));
}

// ---------------------------------------------------------------- Kasa (#kasa)

async function kasaCiz(kap) {
  const gun = d.gun || bugun();
  if (!d.gunler.has(gun)) {
    bekleCiz(kap, "Kasa bu bilgisayarda çözülüyor…");
  }
  const bilgi = await gunBilgisi(gun);
  if (!halaAcik("kasa")) {
    return;
  }
  if (!bilgi) {
    if (gun === bugun() && (cevrimdisiMi() || bekleyenParaSayisi(dp()) > 0)) {
      await cevrimdisiKasaCiz(kap, gun);
      return;
    }
    hataCiz(kap, "Kasa yüklenemedi (internet?).", () => kasaDefteriSayfa("kasa"));
    return;
  }
  rozetleriYenile();
  const bugunMu = gun === bugun();
  const ust = el("span", null, gunYazisi(gun) + " · " + (bugunMu ? "kasa günü " + (ayar().gun_baslangic || "05:00") + "'te başladı" : "geçmiş kasa günü"));
  baslik("Kasa", ust);
  kap.textContent = "";
  kap.append(kasaAraclari(gun, bugunMu));
  if (bilgi.kapanis) {
    const bant = el("p", "panel-kasa-bant", "Bu gün " + saat(bilgi.kapanis.zaman) + "'te kapatıldı" + (bilgi.kapanis.kullanici_adi ? " (" + bilgi.kapanis.kullanici_adi + ")" : "") + ". Değişiklikten sonra gün sonunu yeniden kapatın.");
    bant.id = "kasa-kapali-bant";
    kap.append(bant);
  }
  const toplam = gunToplami(bilgi.satirlar);
  kap.append(ozetKartlari(bilgi, toplam, gun));
  const acilisKutu = acilisDevriKarti(bilgi, gun, bugunMu);
  if (acilisKutu) {
    kap.append(acilisKutu);
  }
  if (toplam.cozulemeyen) {
    kap.append(el("p", "uyari", toplam.cozulemeyen + " satır bu bilgisayarın anahtarıyla okunamadı; toplamlar eksik olabilir."));
  }
  const izgara = el("div", "panel-kasa-izgara");
  izgara.append(hareketKarti(bilgi, gun, bugunMu), sagSutun(bilgi, gun, bugunMu));
  kap.append(izgara);
  const altBolum = el("div", "panel-kasa-alt-bolum");
  const gunSonuSatir = el("div", "panel-kasa-gunsonu-satir");
  const gunSonuBag = baglanti("#gunsonu", "Gün sonuna git", "dugme-bag panel-gunsonu-bag");
  gunSonuBag.id = "kasa-gunsonu-git";
  gunSonuSatir.append(gunSonuBag);
  altBolum.append(gunSonuSatir);
  kap.append(altBolum);
  if (d.odak === "masraf") {
    d.odak = null;
    const g = document.getElementById("kasa-masraf-tutar");
    if (g) {
      g.focus();
    }
  }
}

function cevrimdisiMi() {
  return Boolean(d.veri && d.veri.cevrimdisi) || (typeof navigator !== "undefined" && navigator.onLine === false);
}

/**
 * YD19 (Ç3, T4/T6): internet yokken kasa: yalnız hızlı masraf ve bu cihazda bekleyen kasa satırları. Kapanış, sayım,
 * dünden kalan para, düzeltme ve iptal internet varken yapılır (B-104); toplam ve devir gösterilmez (eksik olur).
 */
async function cevrimdisiKasaCiz(kap, gun) {
  baslik("Kasa", el("span", null, gunYazisi(gun) + " · çevrimdışı"));
  kap.textContent = "";
  const bilgi = kart("Çevrimdışı kasa", "panel-kasa-cevrimdisi");
  bilgi.id = "kasa-cevrimdisi";
  bilgi.append(el("p", "uyari", "İnternet yok. Masraf yazılabilir; kayıt bu cihazda şifreli bekler ve internet gelince gönderilir."));
  bilgi.append(el("p", "not", "Gün sonu kapanışı, kasa sayımı, dünden kalan para, düzeltme ve iptal internet varken yapılır. (B-104)"));
  const bekleyen = await Promise.all(kuyruktakiKasaSatirlari(dp()).map(satirCoz));
  if (bekleyen.length) {
    const ul = el("ul", "panel-kasa-bekleyen");
    ul.id = "kasa-bekleyen-liste";
    for (const s of bekleyen) {
      const m = satirMetni(s);
      const li = el("li", null, saat(s.zaman) + " · " + m.ana + (s.cozulemedi ? "" : " · " + tlYaz(Number(s.tutar_kurus) || 0)) + " · gönderilmedi");
      ul.append(li);
    }
    bilgi.append(el("h4", null, "Bu cihazda bekleyen kasa satırları (" + bekleyen.length + ")"), ul);
  } else {
    bilgi.append(el("p", "not", "Bu cihazda bekleyen kasa satırı yok."));
  }
  kap.append(bilgi, hizliMasraf(gun));
}

function kasaAraclari(gun, bugunMu) {
  const arac = el("div", "panel-kasa-arac panel-kasa-ust");
  const secici = el("div", "panel-gun-secici");
  const geri = dugme("‹", "", () => gunSec(gunKaydir(gun, -1)));
  geri.setAttribute("aria-label", "Önceki gün");
  const tarih = el("input");
  tarih.type = "date";
  tarih.id = "kasa-gun";
  tarih.value = gun;
  tarih.max = bugun();
  tarih.setAttribute("aria-label", "Kasa günü");
  tarih.addEventListener("change", () => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(tarih.value) && tarih.value <= bugun()) {
      gunSec(tarih.value);
    }
  });
  const ileri = dugme("›", "", () => gunSec(gunKaydir(gun, 1)));
  ileri.setAttribute("aria-label", "Sonraki gün");
  ileri.disabled = bugunMu;
  secici.append(geri, tarih, ileri);
  if (!bugunMu) {
    secici.append(dugme("Bugün", "", () => gunSec(bugun())));
  }
  arac.append(secici);
  const sag = el("div", "panel-kasa-arac-sag");
  if (bugunMu) {
    const gir = dugme("+ Diğer giriş", "", () => {
      d.giris.acik = true;
      d.duzelt = null;
      d.iptal = null;
      kasaDefteriSayfa("kasa").then(() => odakla("kasa-giris-tutar"));
    });
    gir.id = "kasa-diger-giris";
    // YD23: "− Masraf gir" üst şeritte zaten var ve aynı formu açar; burada ikincisi yok.
    sag.append(gir);
  }
  arac.append(sag);
  return arac;
}

function odakla(id) {
  const g = document.getElementById(id);
  if (g) {
    g.focus();
  }
}

function gunSec(gun) {
  if (!gun || gun > bugun()) {
    return;
  }
  d.gun = gun === bugun() ? null : gun;
  d.duzelt = null;
  d.iptal = null;
  kasaDefteriSayfa("kasa");
}

/**
 * YD23: devir önceki kapanıştan geliyorsa ve arada kapatılmamış gün varsa uyarı (o günlerin nakdi devirde yoktur).
 * Kâtip dünden kalan parayı kendisi kaydettiyse uyarı çıkmaz.
 */
function atlananGunUyarisi(devir, gun) {
  if (!devir || devir.kaynak !== "kapanis") {
    return null;
  }
  const atlanan = atlananGunler(devir.gun, gun);
  if (!atlanan.length) {
    return null;
  }
  const kutu = el("p", "uyari panel-atlanan-gun");
  kutu.dataset.atlananGun = String(atlanan.length);
  const ilk = atlanan[0];
  kutu.append(
    "Bu tutar " + kisaGun(devir.gun) + " gününden kalma. " +
      (atlanan.length === 1 ? kisaGun(ilk) + " kapatılmamış" : "Aradaki " + atlanan.length + " gün kapatılmamış") +
      "; o " + (atlanan.length === 1 ? "günün" : "günlerin") + " parası burada yok. Çalışılmadıysa sorun değil. "
  );
  kutu.append(
    dugme(kisaGun(ilk) + " gün sonunu aç", "kucuk", () => {
      d.gunsonu.gun = ilk;
      if (window.location.hash === "#gunsonu") {
        kasaDefteriSayfa("gunsonu");
        return;
      }
      window.location.hash = "#gunsonu";
    })
  );
  return kutu;
}

/**
 * YD17.1 (K1): Kasa sayfasının en üstünde "Dünden kalan para: ___ TL [Kaydet]".
 * Önceki gün kapatıldıysa sayılan nakitle dolu gelir, kâtip yalnız onaylar.
 * Kaydedilince kasa_acilis tablosuna şifreli yazılır; Kasa ve Gösterge hemen güncellenir.
 */
export function acilisDevriKarti(bilgi, gun, bugunMu) {
  if (bilgi.acilisGoc === false) {
    return null;
  }
  const kutu = el("section", "kart panel-kasa-acilis");
  kutu.id = "kasa-acilis-kutu";
  const form = el("form", "panel-kasa-acilis-form");
  form.noValidate = true;
  const etiket = el("label", "panel-kasa-acilis-etiket", "Dünden kalan para:");
  etiket.htmlFor = "kasa-acilis-tutar";
  const giris = el("input");
  giris.id = "kasa-acilis-tutar";
  giris.autocomplete = "off";
  giris.inputMode = "decimal";
  giris.placeholder = "0";
  const kayitli = bilgi.acilis && !bilgi.acilis.cozulemedi && Number.isSafeInteger(bilgi.acilis.devir_kurus);
  const oncekiVar = bilgi.onceki && !bilgi.onceki.cozulemedi && Number.isSafeInteger(bilgi.onceki.sayilan_kurus);
  let varsayilanKaynak = "elle";
  let aciklama = "Kasadaki nakit hesabı için dünden kalan parayı yazıp Devri kaydet düğmesine basın.";
  if (kayitli) {
    giris.value = tlKutusu(bilgi.acilis.devir_kurus);
    aciklama = "Kaydedildi (" + saat(bilgi.acilis.zaman) + ")" + (bilgi.acilis.kullanici_adi ? " · " + bilgi.acilis.kullanici_adi : "");
  } else if (oncekiVar) {
    giris.value = tlKutusu(bilgi.onceki.sayilan_kurus);
    varsayilanKaynak = "onay";
    aciklama = kisaGun(bilgi.onceki.gun) + " sayılan nakdiyle dolu; doğruysa Devri kaydet ile onaylayın.";
  } else if (bilgi.acilis && bilgi.acilis.cozulemedi) {
    aciklama = "Kayıtlı dünden kalan para bu cihazın anahtarıyla okunamadı; yeniden yazıp kaydedebilirsiniz.";
  }
  const tl = el("span", "panel-kasa-acilis-birim", "TL");
  const kaydet = el("button", "ana", "Devri kaydet");
  kaydet.type = "submit";
  kaydet.id = "kasa-acilis-kaydet";
  const not = el("p", "not panel-kasa-acilis-not", aciklama);
  not.id = "kasa-acilis-not";
  form.append(etiket, giris, tl, kaydet);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const ham = String(giris.value || "").trim();
    const kurus = ham === "" ? null : kurusOku(ham);
    const kaynak = varsayilanKaynak === "onay" && oncekiVar && kurus === bilgi.onceki.sayilan_kurus ? "onay" : "elle";
    const sonuc = acilisDevriNesnesi(kurus, kaynak);
    if (kurus === null || sonuc.hata) {
      mesaj(kurus === null ? "Dünden kalan parayı TL olarak yaz (örn. 2.500)." : sonuc.hata, "hata");
      return;
    }
    kaydet.disabled = true;
    kaydet.textContent = "Kaydediliyor…";
    try {
      const op = acilisOpu(gun);
      const veriSifreli = await kayitSifrele(veriAnahtari(), kisaAd(), "kasa_acilis", op, sonuc.nesne);
      const r = await api("/api/yaghane/kasa-acilis", "POST", { gun, veri_sifreli: veriSifreli }).catch(() => null);
      if (!r || (r.status !== 200 && r.status !== 201)) {
        mesaj(hataMetni(r, "İnternet yok; dünden kalan para kaydedilemedi."), "hata");
        return;
      }
      gunUnut(gun);
      d.gunsonu.iz = null;
      mesaj("Dünden kalan para kaydedildi: " + tlYaz(kurus) + ".");
      await kasaDefteriSayfa("kasa");
      await gostergeYenile(true);
      if (d.yardim.kasaGuncellendi) {
        d.yardim.kasaGuncellendi();
      }
    } finally {
      kaydet.disabled = false;
      kaydet.textContent = "Devri kaydet";
    }
  });
  if (kayitli) {
    const ozet = el("div", "devir-ozet");
    const duzelt = dugme("Düzelt", "kucuk", () => {
      ozet.remove();
      form.classList.remove("gizli");
      not.classList.remove("gizli");
      giris.focus();
    });
    ozet.append("Dünden kalan: " + tlYaz(bilgi.acilis.devir_kurus) + " · ", duzelt);
    kutu.append(ozet);
    form.classList.add("gizli");
    not.classList.add("gizli");
  }
  kutu.append(form, not);
  const atlanan = atlananGunUyarisi(devirOf(bilgi, gun), gun);
  if (atlanan) {
    kutu.append(atlanan);
  }
  return kutu;
}

function ozetKart(ad, deger, alt, sinif) {
  const a = el("article", "panel-ozet-kart" + (sinif ? " " + sinif : ""));
  a.append(el("h3", "panel-ozet-kart-ad", ad), el("p", "panel-ozet-deger", deger));
  if (alt) {
    a.append(alt instanceof Node ? alt : el("p", "panel-ozet-alt", alt));
  }
  return a;
}

function cipler(liste) {
  const kutu = el("p", "panel-ozet-alt panel-cipler");
  for (const [ad, kurus] of liste) {
    kutu.append(el("span", "panel-cip", ad + " " + tutarYaz(kurus)));
  }
  return kutu;
}

function ozetKartlari(bilgi, t, gun) {
  const kartlar = el("div", "panel-ozet-kartlar panel-kasa-kartlar");
  const devir = devirOf(bilgi, gun);
  const nakit = kasadakiNakit(devir, t);
  let alt = "devir bilinmiyor: aşağıdan dünden kalan parayı kaydedin";
  if (devir && devir.cozulemedi) {
    alt = "önceki devir okunamadı";
  } else if (devir) {
    alt = "devir " + tutarYaz(devir.devir) + " + giriş " + tutarYaz(t.nakitGiris) + " − çıkış " + tutarYaz(t.nakitCikis);
  }
  const k1 = ozetKart("Kasadaki nakit (tahmini)", nakit === null ? "—" : tlYaz(nakit), alt, "koyu");
  k1.id = "kasa-kart-nakit";
  const k2 = ozetKart("Bugün giren", tlYaz(t.giris.toplam), cipler(Object.keys(KASA_SEKILLERI).map((s) => [s, t.giris[s]]).filter((x) => x[1] > 0)), "giris");
  k2.id = "kasa-kart-giren";
  const k3 = ozetKart("Bugün çıkan", tlYaz(t.cikis.toplam), cipler(kategoriListesi(t.kategoriler).map((x) => [x.ad.toLocaleLowerCase("tr-TR"), x.kurus])), "cikis");
  k3.id = "kasa-kart-cikan";
  const k4 = ozetKart("Bugün net", tlYaz(t.net), "bugün giren − çıkan (kart dahil)");
  k4.id = "kasa-kart-net";
  kartlar.append(k1, k2, k3, k4);
  return kartlar;
}

function hareketKarti(bilgi, gun, bugunMu) {
  const k = kart(null, "panel-kasa-hareket");
  const bas = el("div", "panel-kasa-kart-bas");
  bas.append(el("h3", "panel-kasa-baslik", bugunMu ? "Bugünkü kasa hareketleri" : kisaGun(gun) + " kasa hareketleri"));
  const suz = el("div", "panel-ekstre-suz panel-kasa-suz");
  for (const [deger, ad] of Object.entries(KASA_FILTRELERI)) {
    const b = dugme(ad, "", () => {
      d.filtre = deger;
      kasaDefteriSayfa("kasa");
    });
    b.dataset.filtre = deger;
    b.setAttribute("aria-pressed", d.filtre === deger ? "true" : "false");
    suz.append(b);
  }
  bas.append(suz);
  k.append(bas);
  const tablo = el("table", "kart-tablo panel-defter-tablo panel-kasa-hareketler");
  const tr0 = el("tr");
  for (const ad of ["Saat", "Açıklama", "Tür", "Ödeme", "Tutar"]) {
    tr0.append(el("th", null, ad));
  }
  const thead = el("thead");
  thead.append(tr0);
  const govde = el("tbody");
  const liste = kasaSuz(bilgi.satirlar, d.filtre).slice().sort((a, b) => b.id - a.id);
  for (const s of liste) {
    govde.append(hareketSatiri(s));
  }
  if (!liste.length) {
    const tr = el("tr");
    const td = el("td", "not", "Kayıt yok.");
    td.colSpan = 5;
    tr.append(td);
    govde.append(tr);
  }
  tablo.append(thead, govde);
  const kutu = el("div", "tablo-kutu");
  kutu.append(tablo);
  k.append(kutu);
  k.append(el("p", "not", "Cari tahsilatlar teslimde ya da cari kartında alınınca kasaya kendiliğinden yazılır; onları düzeltmek için cari kartında ters kayıt kullanılır. Masraf silinmez: sebep yazılarak iptal edilir ve patrona bildirilir."));
  return k;
}

function hareketSatiri(s) {
  const tr = el("tr", Number(s.iptal) === 1 ? "iptal" : "");
  tr.dataset.kasa = String(s.id);
  tr.dataset.kaynak = s.kaynak;
  const m = satirMetni(s);
  const aciklama = el("td", "aciklama");
  if (s.kaynak === "CARI" && s.uretici_id) {
    aciklama.append(baglanti("#uretici/" + s.uretici_id, m.ana));
    tr.classList.add("tiklanir");
    tr.addEventListener("click", (olay) => {
      if (olay.target.closest("a, button")) {
        return;
      }
      window.location.hash = "#uretici/" + s.uretici_id;
    });
  } else {
    aciklama.append(el("span", null, m.ana));
  }
  if (m.alt) {
    aciklama.append(el("span", "alt", m.alt));
  }
  const tur = el("td");
  tur.append(el("span", "panel-tur " + (s.yon === "G" ? "giris" : "cikis"), turAdi(s)));
  const islem = el("div", "islem");
  if (s.kaynak !== "CARI" && Number(s.iptal) !== 1 && !s.cozulemedi) {
    const duz = dugme("Düzelt", "", () => {
      d.duzelt = { id: s.id, kategori: s.kategori, tutar: tlKutusu(s.tutar_kurus), sekil: s.sekil, aciklama: s.aciklama || "", onay: false };
      d.iptal = null;
      d.giris.acik = false;
      kasaDefteriSayfa("kasa").then(() => odakla("kasa-duzelt-tutar"));
    });
    duz.dataset.duzelt = String(s.id);
    const ipt = dugme(s.yon === "G" ? "Girişi iptal et" : "Masrafı iptal et", "tehlike uzak", () => {
      d.iptal = { id: s.id, sebep: "", onay: false };
      d.duzelt = null;
      d.giris.acik = false;
      kasaDefteriSayfa("kasa").then(() => odakla("kasa-iptal-sebep"));
    });
    ipt.dataset.iptal = String(s.id);
    islem.append(duz, ipt);
    aciklama.append(islem);
  }
  tr.append(el("td", "saat", saat(s.zaman)), aciklama, tur, el("td", null, s.cozulemedi ? "—" : KASA_SEKILLERI[s.sekil] || "—"), tutarHucresi(s));
  return tr;
}

function sagSutun(bilgi, gun, bugunMu) {
  const sag = el("div", "panel-kasa-sag");
  if (d.duzelt) {
    const s = bilgi.satirlar.find((x) => x.id === d.duzelt.id);
    if (s) {
      sag.append(duzeltFormu(s, bilgi, gun));
      return sag;
    }
    d.duzelt = null;
  }
  if (d.iptal) {
    const s = bilgi.satirlar.find((x) => x.id === d.iptal.id);
    if (s) {
      sag.append(iptalFormu(s, bilgi, gun));
      return sag;
    }
    d.iptal = null;
  }
  if (!bugunMu) {
    const k = kart("Geçmiş gün");
    k.append(el("p", "not", "Yeni masraf ve giriş bugünün kasasına yazılır. Bu günün satırları düzeltilebilir ya da iptal edilebilir."));
    sag.append(k);
    return sag;
  }
  sag.append(d.giris.acik ? girisFormu(gun) : hizliMasraf(gun));
  sag.append(el("p", "not panel-kasa-sifre-not", "Tutarlar ve notlar fabrika anahtarıyla şifrelenir; sunucu okuyamaz."));
  return sag;
}

/** Şifreleyip yazar. Başarıda gün unutulur ve sayfa yeniden çizilir. */
async function kasaYaz(yol, govde, gun) {
  const r = await api(yol, "POST", govde).catch(() => null);
  if (!r && d.yardim.paraBeklet && govde && govde.kaynak === "MASRAF") {
    return { agHatasi: true, govde };
  }
  if (!r && !d.yardim.paraBeklet && govde && govde.kaynak === "MASRAF" && yol === "/api/yaghane/kasa") {
    // YD19 (Ç3, T4): masraf cihaz kuyruğuna girer (şifreli); internet gelince kayıt anının kasa gününe yazılır.
    paraKuyruga(dp(), d.veri, { tur: "para", yol, govde, ozet: "Masraf" });
    return { kuyrukta: true, govde };
  }
  if (!r || (r.status !== 200 && r.status !== 201)) {
    mesaj(hataMetni(r), "hata");
    return null;
  }
  gunUnut(gun);
  return r.body;
}

async function sifrele(op, nesne) {
  return kayitSifrele(veriAnahtari(), kisaAd(), "kasa_hareket", op, nesne);
}

export function hizliMasraf(gun) {
  const f = d.masraf;
  const k = kart("Hızlı masraf", "panel-hizli-masraf");
  const form = el("form", "panel-kasa-satir-form");
  form.noValidate = true;
  const kategoriler = secimGrubu("Kategori", "kategoriler", MASRAF_KATEGORILERI, f.kategori, (x) => {
    f.kategori = x;
  });
  const tutar = giris("Tutar (TL)", "kasa-masraf-tutar", f.tutar, { mod: "decimal", yer: "0" });
  tutar.giris.addEventListener("input", () => {
    f.tutar = tutar.giris.value;
  });
  const sekiller = secimGrubu("Ödeme şekli", "sekiller", KASA_SEKILLERI, f.sekil, (x) => {
    f.sekil = x;
  });
  const not = giris("Not", "kasa-masraf-not", f.not, { uzunluk: 120, yer: "örn. jeneratör" });
  not.giris.addEventListener("input", () => {
    f.not = not.giris.value;
  });
  const kaydet = el("button", "ana genis", "Masrafı kaydet");
  kaydet.type = "submit";
  kaydet.id = "kasa-masraf-kaydet";
  form.classList.add("kasa-tutar-form");
  form.append(kategoriler, tutar.kutu, sekiller, not.kutu, kaydet);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (!f.kategori) {
      mesaj("Önce masraf türünü seçin.", "hata");
      return;
    }
    const kurus = kurusOku(f.tutar);
    const sonuc = masrafNesnesi(f.kategori, kurus || 0, f.sekil, f.not);
    if (kurus === null || sonuc.hata) {
      mesaj(kurus === null ? "Tutarı TL olarak yaz (örn. 1.800)." : sonuc.hata, "hata");
      return;
    }
    if (!tutarOnayla(form, kaydet, kurus, buyukTutarSorusu(kurus, tlYaz(kurus)), olay.submitter)) {
      return;
    }
    const iz = JSON.stringify(sonuc.nesne);
    if (f.iz !== iz) {
      f.op = islemKimligi();
      f.iz = iz;
    }
    kaydet.disabled = true;
    const cevap = await kasaYaz("/api/yaghane/kasa", { op_id: f.op, kaynak: "MASRAF", veri_sifreli: await sifrele(f.op, sonuc.nesne) }, gun);
    kaydet.disabled = false;
    if (cevap && cevap.agHatasi && d.yardim.paraBeklet) {
      const bekleyenOp = cevap.govde.op_id;
      d.yardim.paraBeklet({
        yol: "/api/yaghane/kasa",
        govde: cevap.govde,
        ozet: "Masraf · " + kategoriAdi(sonuc.nesne.kategori),
        basari: async () => {
          gunUnut(gun);
          if (d.masraf && d.masraf.op === bekleyenOp) {
            d.masraf = { kategori: "", tutar: "", sekil: f.sekil, not: "", op: null, iz: null };
          }
          mesaj(kategoriAdi(sonuc.nesne.kategori) + " · " + tlYaz(kurus) + " masraf kaydedildi.");
          await kasaDefteriSayfa("kasa");
        },
      });
      return;
    }
    if (!cevap) {
      return;
    }
    d.masraf = { kategori: "", tutar: "", sekil: f.sekil, not: "", op: null, iz: null };
    if (cevap.kuyrukta) {
      mesaj(kategoriAdi(sonuc.nesne.kategori) + " · " + tlYaz(kurus) + " masraf çevrimdışı kaydedildi; internet gelince gönderilecek.", "uyari");
      await kasaDefteriSayfa("kasa");
      return;
    }
    mesaj(kategoriAdi(sonuc.nesne.kategori) + " · " + tlYaz(kurus) + " masraf kaydedildi.");
    await kasaDefteriSayfa("kasa");
  });
  k.append(form);
  return k;
}

function girisFormu(gun) {
  const f = d.giris;
  const k = kart("Diğer giriş", "panel-diger-giris");
  const form = el("form", "panel-kasa-satir-form");
  form.noValidate = true;
  const tutar = giris("Tutar (TL)", "kasa-giris-tutar", f.tutar, { mod: "decimal", yer: "0" });
  tutar.giris.addEventListener("input", () => {
    f.tutar = tutar.giris.value;
  });
  const sekiller = secimGrubu("Ödeme şekli", "sekiller", KASA_SEKILLERI, f.sekil, (x) => {
    f.sekil = x;
  });
  const aciklama = giris("Açıklama (zorunlu)", "kasa-giris-aciklama", f.aciklama, { uzunluk: 120, yer: "örn. pirina peşin, eski alacak" });
  aciklama.giris.addEventListener("input", () => {
    f.aciklama = aciklama.giris.value;
  });
  const kaydet = el("button", "ana", "Girişi kaydet");
  kaydet.type = "submit";
  kaydet.id = "kasa-giris-kaydet";
  form.classList.add("kasa-tutar-form");
  form.append(tutar.kutu, sekiller, aciklama.kutu, kaydet, dugme("Vazgeç", "", () => {
    f.acik = false;
    kasaDefteriSayfa("kasa");
  }));
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const kurus = kurusOku(f.tutar);
    const sonuc = girisNesnesi(kurus || 0, f.sekil, f.aciklama);
    if (kurus === null || sonuc.hata) {
      mesaj(kurus === null ? "Tutarı TL olarak yaz." : sonuc.hata, "hata");
      return;
    }
    if (!tutarOnayla(form, kaydet, kurus, buyukTutarSorusu(kurus, tlYaz(kurus)), olay.submitter)) {
      return;
    }
    const iz = JSON.stringify(sonuc.nesne);
    if (f.iz !== iz) {
      f.op = islemKimligi();
      f.iz = iz;
    }
    kaydet.disabled = true;
    const cevap = await kasaYaz("/api/yaghane/kasa", { op_id: f.op, kaynak: "GIRIS", veri_sifreli: await sifrele(f.op, sonuc.nesne) }, gun);
    kaydet.disabled = false;
    if (!cevap) {
      return;
    }
    d.giris = { acik: false, tutar: "", sekil: f.sekil, aciklama: "", op: null, iz: null };
    mesaj(tlYaz(kurus) + " giriş kaydedildi.");
    await kasaDefteriSayfa("kasa");
  });
  k.append(form);
  return k;
}

/** Kapanmış güne yazım iki adımlıdır: önce uyarı, sonra "Evet". Dönen: devam edilsin mi. */
function kapaliGunOnayi(bilgi, durum, kutu) {
  if (!bilgi.kapanis || durum.onay) {
    return true;
  }
  durum.onay = true;
  const uyari = el("p", "uyari panel-kasa-onay-metni", "Bu gün kapatılmış. Değişiklik gün sonu hesabını bozar; kaydettikten sonra gün sonunu yeniden kapatın. Yine de kaydetmek için düğmeye bir kez daha bas.");
  uyari.id = "kasa-kapali-uyari";
  kutu.prepend(uyari);
  return false;
}

function duzeltFormu(s, bilgi, gun) {
  const f = d.duzelt;
  const k = kart(s.yon === "G" ? "Girişi düzelt" : "Masrafı düzelt", "panel-kasa-duzelt");
  const form = el("form", "panel-kasa-satir-form");
  form.noValidate = true;
  if (s.yon === "C") {
    form.append(secimGrubu("Kategori", "kategoriler", MASRAF_KATEGORILERI, f.kategori, (x) => {
      f.kategori = x;
    }));
  }
  const tutar = giris("Tutar (TL)", "kasa-duzelt-tutar", f.tutar, { mod: "decimal" });
  tutar.giris.addEventListener("input", () => {
    f.tutar = tutar.giris.value;
  });
  const sekiller = secimGrubu("Ödeme şekli", "sekiller", KASA_SEKILLERI, f.sekil, (x) => {
    f.sekil = x;
  });
  const aciklama = giris(s.yon === "G" ? "Açıklama (zorunlu)" : "Not", "kasa-duzelt-aciklama", f.aciklama, { uzunluk: 120 });
  aciklama.giris.addEventListener("input", () => {
    f.aciklama = aciklama.giris.value;
  });
  const kaydet = el("button", "ana", "Düzeltmeyi kaydet");
  kaydet.type = "submit";
  kaydet.id = "kasa-duzelt-kaydet";
  form.append(tutar.kutu, sekiller, aciklama.kutu, kaydet, dugme("Vazgeç", "", () => {
    d.duzelt = null;
    kasaDefteriSayfa("kasa");
  }));
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const kurus = kurusOku(f.tutar);
    const sonuc = duzeltilmisNesne(s, f.kategori, kurus || 0, f.sekil, f.aciklama);
    if (kurus === null || sonuc.hata) {
      mesaj(kurus === null ? "Tutarı TL olarak yaz." : sonuc.hata, "hata");
      return;
    }
    if (!kapaliGunOnayi(bilgi, f, form)) {
      return;
    }
    kaydet.disabled = true;
    const cevap = await kasaYaz("/api/yaghane/kasa/" + s.id + "/duzelt", { veri_sifreli: await sifrele(s.op_id, sonuc.nesne), surum: s.surum }, gun);
    kaydet.disabled = false;
    if (!cevap) {
      return;
    }
    d.duzelt = null;
    mesaj(cevap.ezildi ? "Düzeltildi. Bu satır bu arada başka bir bilgisayarda değişmişti; son yazan kazandı ve patrona bildirildi." : "Düzeltildi.");
    await kasaDefteriSayfa("kasa");
  });
  k.append(form);
  return k;
}

function iptalFormu(s, bilgi, gun) {
  const f = d.iptal;
  const m = satirMetni(s);
  const k = kart("İptal et", "panel-kasa-iptal");
  k.append(el("p", null, m.ana + " · " + (s.yon === "G" ? "+" : "−") + tlYaz(s.tutar_kurus)));
  const form = el("form", "panel-kasa-satir-form");
  form.noValidate = true;
  const sebep = giris("İptal sebebi (zorunlu)", "kasa-iptal-sebep", f.sebep, { uzunluk: 120, yer: "örn. iki kez girildi" });
  sebep.giris.addEventListener("input", () => {
    f.sebep = sebep.giris.value;
  });
  const kaydet = el("button", "tehlike uzak", s.yon === "G" ? "Girişi iptal et" : "Masrafı iptal et");
  kaydet.type = "submit";
  kaydet.id = "kasa-iptal-kaydet";
  form.append(el("p", "not", "Satır silinmez; sebebiyle iptal edilir ve patrona bildirilir."), sebep.kutu, kaydet, dugme("Vazgeç", "", () => {
    d.iptal = null;
    kasaDefteriSayfa("kasa");
  }));
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const sonuc = iptalNesnesi(icerikOf(s), f.sebep);
    if (sonuc.hata) {
      mesaj(sonuc.hata, "hata");
      return;
    }
    if (!kapaliGunOnayi(bilgi, f, form)) {
      return;
    }
    kaydet.disabled = true;
    const cevap = await kasaYaz("/api/yaghane/kasa/" + s.id + "/iptal", { veri_sifreli: await sifrele(s.op_id, sonuc.nesne) }, gun);
    kaydet.disabled = false;
    if (!cevap) {
      return;
    }
    d.iptal = null;
    mesaj("İptal edildi; patrona bildirildi.");
    await kasaDefteriSayfa("kasa");
  });
  k.append(form);
  return k;
}

// ---------------------------------------------------------------- Masraflar (#masraflar)

const DONEMLER = { hafta: "Bu hafta", ay: "Bu ay", sezon: "Sezon" };

async function masraflarCiz(kap) {
  if (!d.tumSatirlar) {
    bekleCiz(kap, "Masraflar bu bilgisayarda çözülüyor…");
    d.tumSatirlar = await satirlariCek("");
  }
  if (!halaAcik("masraflar")) {
    return;
  }
  if (!d.tumSatirlar) {
    hataCiz(kap, "Masraflar yüklenemedi (internet?).", () => kasaDefteriSayfa("masraflar"));
    return;
  }
  const aralik = donemAraligi(bugun(), d.donem);
  baslik("Masraflar", el("span", null, kisaGun(aralik.bas) + " – " + kisaGun(aralik.bit) + " · " + DONEMLER[d.donem].toLocaleLowerCase("tr-TR")));
  kap.textContent = "";
  const arac = el("div", "panel-kasa-arac");
  const secim = el("div", "panel-ekstre-suz panel-donem-suz");
  for (const [deger, ad] of Object.entries(DONEMLER)) {
    const b = dugme(ad, "", () => {
      d.donem = deger;
      kasaDefteriSayfa("masraflar");
    });
    b.dataset.donem = deger;
    b.setAttribute("aria-pressed", d.donem === deger ? "true" : "false");
    secim.append(b);
  }
  arac.append(secim, baglanti("#kasa", "− Masraf gir", "dugme-bag"));
  kap.append(arac);
  const dm = donemMasraflari(d.tumSatirlar, aralik);
  const kartlar = el("div", "panel-ozet-kartlar");
  const toplamKart = ozetKart("Toplam masraf", tlYaz(dm.toplam), DONEMLER[d.donem] + " · " + (dm.liste.length - dm.iptal) + " kayıt");
  toplamKart.id = "masraf-toplam";
  kartlar.append(toplamKart, ozetKart("En büyük kalem", dm.kategoriler.length ? dm.kategoriler[0].ad : "—", dm.kategoriler.length ? tlYaz(dm.kategoriler[0].kurus) : "masraf yok"));
  kap.append(kartlar);
  if (dm.cozulemeyen) {
    kap.append(el("p", "uyari", dm.cozulemeyen + " kayıt bu bilgisayarın anahtarıyla okunamadı; toplam eksik olabilir."));
  }
  const izgara = el("div", "panel-kasa-izgara");
  const katKart = kart("Kategoriye göre", "panel-masraf-kategori");
  const katTablo = el("table", "kart-tablo panel-defter-tablo");
  const katGovde = el("tbody");
  for (const x of dm.kategoriler) {
    const tr = el("tr");
    const oran = dm.toplam ? Math.round((x.kurus * 100) / dm.toplam) : 0;
    tr.dataset.kategori = x.kategori;
    tr.append(el("td", null, x.ad), el("td", "tutar", tlYaz(x.kurus)), el("td", "not", "%" + oran));
    katGovde.append(tr);
  }
  if (!dm.kategoriler.length) {
    const tr = el("tr");
    const td = el("td", "not", "Bu dönemde masraf yok.");
    td.colSpan = 3;
    tr.append(td);
    katGovde.append(tr);
  }
  katTablo.append(katGovde);
  katKart.append(katTablo);
  const listeKart = kart("Masraf listesi", "panel-masraf-liste");
  const tablo = el("table", "kart-tablo panel-defter-tablo panel-kasa-hareketler");
  const tr0 = el("tr");
  for (const ad of ["Gün", "Saat", "Kategori", "Not", "Ödeme", "Tutar"]) {
    tr0.append(el("th", null, ad));
  }
  const thead = el("thead");
  thead.append(tr0);
  const govde = el("tbody");
  for (const s of dm.liste.slice().sort((a, b) => b.id - a.id)) {
    const tr = el("tr", Number(s.iptal) === 1 ? "iptal" : "");
    tr.dataset.kasa = String(s.id);
    const not = s.cozulemedi ? "Bu cihazda açılamıyor" : (s.aciklama || "") + (Number(s.iptal) === 1 ? " · iptal" + (s.iptal_sebep ? ": " + s.iptal_sebep : "") : "");
    tr.append(el("td", null, kisaGun(s.gun)), el("td", "saat", saat(s.zaman)), el("td", null, s.cozulemedi ? "—" : kategoriAdi(s.kategori)), el("td", "aciklama", not), el("td", null, s.cozulemedi ? "—" : KASA_SEKILLERI[s.sekil] || "—"), tutarHucresi(s));
    govde.append(tr);
  }
  tablo.append(thead, govde);
  const kutu = el("div", "tablo-kutu");
  kutu.append(tablo);
  listeKart.append(kutu);
  izgara.append(listeKart, katKart);
  kap.append(izgara);
}

// ---------------------------------------------------------------- Gün sonu (#gunsonu)

async function gunSonuCiz(kap) {
  const g = d.gunsonu;
  const gun = g.gun || bugun();
  if (!d.gunler.has(gun)) {
    bekleCiz(kap, "Gün sonu bu bilgisayarda hesaplanıyor…");
  }
  const [bilgi, sonlar] = await Promise.all([gunBilgisi(gun), sonKapanislar()]);
  if (!halaAcik("gunsonu")) {
    return;
  }
  if (!bilgi || !sonlar) {
    hataCiz(kap, cevrimdisiMi() ? "İnternet yok. Gün sonu kapanışı ve kasa sayımı internet varken yapılır. (B-104)" : "Gün sonu yüklenemedi (internet?).", () => kasaDefteriSayfa("gunsonu"));
    return;
  }
  rozetleriYenile();
  const ust = el("span", null, gunYazisi(gun) + " · kasa günü " + (ayar().gun_baslangic || "05:00") + " – yarın " + (ayar().gun_baslangic || "05:00"));
  baslik("Gün sonu kapanışı", ust);
  // Form, seçilen günün kapanışıyla (varsa) bir kez doldurulur.
  const iz = gun + "|" + (bilgi.kapanis ? bilgi.kapanis.surum : 0);
  if (g.iz !== iz) {
    g.iz = iz;
    g.onay = false;
    g.kantarOnay = false;
    const kp = bilgi.kapanis && !bilgi.kapanis.cozulemedi ? bilgi.kapanis : null;
    g.sayilan = kp ? tlKutusu(kp.sayilan_kurus) : "";
    g.kart = kp ? tlKutusu(kp.kart_kurus) : "";
    g.havale = kp ? tlKutusu(kp.havale_kurus) : "";
    g.not = kp ? kp.not || "" : "";
    g.acilis = kp && kp.acilis ? tlKutusu(kp.devir_kurus) : "";
  }
  kap.textContent = "";
  const arac = el("div", "panel-kasa-arac panel-kasa-ust");
  const secici = el("div", "panel-gun-secici");
  const tarih = el("input");
  tarih.type = "date";
  tarih.id = "gunsonu-gun";
  tarih.value = gun;
  tarih.max = bugun();
  tarih.setAttribute("aria-label", "Önceki günler");
  tarih.addEventListener("change", () => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(tarih.value) && tarih.value <= bugun()) {
      g.gun = tarih.value === bugun() ? null : tarih.value;
      kasaDefteriSayfa("gunsonu");
    }
  });
  secici.append(el("span", "not", "Önceki günler"), tarih);
  if (gun !== bugun()) {
    secici.append(dugme("Bugün", "", () => {
      g.gun = null;
      kasaDefteriSayfa("gunsonu");
    }));
  }
  arac.append(secici);
  kap.append(arac);
  const izgara = el("div", "panel-kasa-izgara");
  const sol = el("div", "panel-gunsonu-sol");
  const sag = el("div", "panel-kasa-sag");
  const t = gunToplami(bilgi.satirlar);
  const devir = devirOf(bilgi, gun);
  const aciklar = gununAcikTartimlari(gun);
  const durum = { bilgi, gun, t, devir, aciklar };
  if (aciklar.length) {
    sol.append(gunSonuKantarUyarisi(aciklar));
  }
  sol.append(beklenenKarti(durum), sayimKarti(durum), gunSonuDugmeleri(durum));
  sag.append(sonKapanislarKarti(sonlar));
  sag.append(el("p", "not", "Kapanış gün başına bir kez yapılır. Sonradan değiştirilirse patronun telefonuna \"Gün sonu kapanışı değiştirildi\" uyarısı gider. Yarının devri, bugünün sayılan nakdidir."));
  izgara.append(sol, sag);
  kap.append(izgara);
  gunSonuGuncelle(durum);
}

/** Bugünkü gün sonunda darası alınmamış açık kantar tartımlarını döndürür (kantar kapalıysa boş). */
function gununAcikTartimlari(gun) {
  const a = ayar();
  const acik = Boolean(a.kantar_acik || (a.kabul && a.kabul.acik));
  if (!acik || gun !== bugun() || !d.veri || !Array.isArray(d.veri.sira)) {
    return [];
  }
  return [...acikTartimlar(d.veri.sira), ...daraBekleyenKabuller(d.veri.kabuller)];
}

function gunSonuKantarUyarisi(aciklar) {
  const k = kart("Darası alınmamış " + aciklar.length + " araç var", "panel-gunsonu-kantar");
  k.id = "gunsonu-kantar-uyari";
  k.setAttribute("role", "alert");
  k.append(el("p", "not", "Bu araçların net zeytin kilosu henüz kesinleşmedi. Kapatmadan önce Kantar ekranından dara tartımlarını tamamlaman önerilir."));
  // YD19.4 (B2): biten işlerin sıkım ücreti brüt kiloyla hesaplandı.
  const bitenDarasiz = d.veri ? bugunDarasizSayisi(d.veri) : 0;
  if (bitenDarasiz > 0) {
    const not = el("p", "uyari", "Sıkım ücreti: " + darasizNotuSayi(bitenDarasiz) + " (brüt kiloyla hesaplandı).");
    not.id = "gunsonu-dara-not";
    k.append(not);
  }
  const liste = el("ul", "panel-gunsonu-kantar-liste");
  for (const s of aciklar.slice(0, 6)) {
    const plaka = kantarPlakasi(s);
    const parcalar = [];
    if (plaka) {
      parcalar.push(plaka);
    }
    if (s.kod) {
      parcalar.push("Sıra " + (s.sira_no || "–") + " · Kod " + s.kod);
    } else {
      parcalar.push("Kabul #" + s.id + " · İsim bekliyor");
    }
    parcalar.push("Brüt " + Number(s.brut_kg || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 }) + " kg");
    liste.append(el("li", null, parcalar.join(" · ")));
  }
  if (aciklar.length > 6) {
    liste.append(el("li", "not", "… ve +" + (aciklar.length - 6) + " araç daha"));
  }
  k.append(liste, baglanti("#kantar", "Kantar ekranına git →", "panel-ozet-git"));
  return k;
}

/** Devir (kuruş) ve açılış mı: önceki kapanış yoksa kaydedilmiş açılış devri ya da elle girilen açılış devri. */
function gunSonuDevri(durum) {
  if (durum.devir && durum.devir.cozulemedi) {
    return { devir: null, acilis: false, hata: "Önceki kapanış veya dünden kalan para bu bilgisayarın anahtarıyla okunamadı; devir bilinmiyor." };
  }
  if (durum.devir) {
    const ilkAcilis = durum.devir.kaynak === "acilis" && !durum.bilgi.onceki;
    return { devir: durum.devir.devir, acilis: ilkAcilis };
  }
  const k = kurusOku(d.gunsonu.acilis);
  if (k === null || String(d.gunsonu.acilis).trim() === "") {
    return { devir: null, acilis: true };
  }
  return { devir: k, acilis: true };
}

function hesapSatiri(ad, deger, sinif, id) {
  const p = el("p", "panel-defter-satir" + (sinif ? " " + sinif : ""));
  const s = el("span", null, ad);
  const v = el("strong", null, deger);
  if (id) {
    v.id = id;
  }
  p.append(s, v);
  return p;
}

function beklenenKarti(durum) {
  const k = kart("Kasada olması gereken", "panel-gunsonu-beklenen");
  if (durum.devir && !durum.devir.cozulemedi) {
    const devirBaslik = durum.devir.kaynak === "acilis"
      ? "Dünden kalan para"
      : "Devir (" + kisaGun(durum.devir.gun) + " sayılan nakit)";
    k.append(hesapSatiri(devirBaslik, tlYaz(durum.devir.devir)));
    const atlanan = atlananGunUyarisi(durum.devir, durum.gun);
    if (atlanan) {
      k.append(atlanan);
    }
  } else if (durum.devir && durum.devir.cozulemedi) {
    k.append(el("p", "hata", "Önceki kapanış bu bilgisayarın anahtarıyla okunamadı; devir bilinmiyor."));
  } else {
    const a = giris("Dünden kalan para (TL) · ilk kapanış: kasadaki nakdi elle yaz", "gunsonu-acilis", d.gunsonu.acilis, { mod: "decimal", yer: "0" });
    a.giris.addEventListener("input", () => {
      d.gunsonu.acilis = a.giris.value;
      gunSonuGuncelle(durum);
    });
    k.append(a.kutu);
  }
  k.append(hesapSatiri("+ " + (durum.gun === bugun() ? "Bugünkü" : kisaGun(durum.gun)) + " nakit girişler", tlYaz(durum.t.nakitGiris), "giris"));
  k.append(hesapSatiri("− " + (durum.gun === bugun() ? "Bugünkü" : kisaGun(durum.gun)) + " nakit çıkışlar", tlYaz(durum.t.nakitCikis), "cikis"));
  k.append(hesapSatiri("Kasada olması gereken", "—", "toplam", "gunsonu-beklenen"));
  const kartOzet = durum.t.cikis.kart > 0
    ? tlYaz(durum.t.giris.kart) + " (çıkış " + tlYaz(durum.t.cikis.kart) + ")"
    : tlYaz(durum.t.giris.kart);
  const havaleOzet = durum.t.cikis.havale > 0
    ? tlYaz(durum.t.giris.havale) + " (çıkış " + tlYaz(durum.t.cikis.havale) + ")"
    : tlYaz(durum.t.giris.havale);
  k.append(hesapSatiri("Sistem · Kart (POS) toplamı", kartOzet, "", "gunsonu-sistem-kart"));
  k.append(hesapSatiri("Sistem · Havale toplamı", havaleOzet, "", "gunsonu-sistem-havale"));
  if (durum.t.cozulemeyen) {
    k.append(el("p", "uyari", durum.t.cozulemeyen + " satır okunamadı; kasada olması gereken tutar eksik olabilir."));
  }
  return k;
}

function sayimKarti(durum) {
  const g = d.gunsonu;
  const k = kart("Saydığım para", "panel-gunsonu-sayim");
  const satir = el("div", "panel-kasa-alanlar");
  const alanlar = [["Sayılan nakit (TL)", "gunsonu-sayilan", "sayilan"], ["Kart (POS gün sonu fişi)", "gunsonu-kart", "kart"], ["Havale (banka)", "gunsonu-havale", "havale"]];
  for (const [ad, id, alan] of alanlar) {
    const a = giris(ad, id, g[alan], { mod: "decimal", yer: "0" });
    a.giris.addEventListener("input", () => {
      g[alan] = a.giris.value;
      gunSonuGuncelle(durum);
    });
    satir.append(a.kutu);
  }
  k.append(satir);
  const fark = el("p", "panel-gunsonu-fark");
  fark.id = "gunsonu-fark";
  fark.setAttribute("aria-live", "polite");
  fark.append(el("span", null, "Nakit farkı"), el("strong", null, "—"));
  k.append(fark);
  const not = giris("Not (fark varsa zorunlu)", "gunsonu-not", g.not, { uzunluk: 160 });
  not.giris.addEventListener("input", () => {
    g.not = not.giris.value;
    gunSonuGuncelle(durum);
  });
  k.append(not.kutu);
  return k;
}

function gunSonuDugmeleri(durum) {
  const kutu = el("div", "panel-gunsonu-dugmeler");
  kutu.id = "gunsonu-dugmeler";
  const kapat = dugme(durum.bilgi.kapanis ? "Yeniden kapat ve yazdır" : "Günü kapat ve yazdır", durum.bilgi.kapanis ? "" : "ana genis", () => gunuKapat(durum, kapat, false));
  kapat.id = "gunsonu-kapat";
  const kapatFissiz = dugme(durum.bilgi.kapanis ? "Yeniden kapat (yazdırmadan)" : "Günü kapat (yazdırmadan)", durum.bilgi.kapanis ? "" : "genis", () => gunuKapat(durum, kapatFissiz, true));
  kapatFissiz.id = "gunsonu-kapat-fissiz";
  const kuyrukEngeli = gunKapanisEngeli();
  if (kuyrukEngeli) {
    // YD19 (Ç3): bekleyen para kaydı varken kapanış düğmeleri kapalı ve nedeni yazılı.
    const uyari = el("p", "uyari", kuyrukEngeli + " (B-104)");
    uyari.id = "gunsonu-kuyruk-engel";
    kutu.append(uyari);
    kapat.disabled = true;
    kapatFissiz.disabled = true;
  }
  const yaz = dugme("Yalnız yazdır (58 mm)", "", () => yazdir(durum, false));
  yaz.id = "gunsonu-yazdir";
  const a4 = dugme("A4 yazdır", "", () => yazdir(durum, true));
  a4.id = "gunsonu-a4";
  // YD23: gün kapalıysa önce yazdırma gelir; "Yeniden kapat" büyük yeşil düğme değildir (yanlışlıkla basılmasın).
  if (durum.bilgi.kapanis) {
    kutu.append(yaz, a4, kapat, kapatFissiz);
  } else {
    kutu.append(kapat, kapatFissiz, yaz, a4);
  }
  const engel = el("p", "uyari gizli", "");
  engel.id = "gunsonu-engel";
  engel.setAttribute("role", "alert");
  kutu.append(engel);
  if (durum.bilgi.kapanis) {
    const kp = durum.bilgi.kapanis;
    const bilgi = el("p", "not", "Bu gün " + saat(kp.zaman) + "'te kapatıldı" + (kp.kullanici_adi ? " (" + kp.kullanici_adi + ")" : "") + (kp.surum > 1 ? " · " + kp.surum + ". kez" : "") + ". Yeniden kapatmak onay ister ve patrona bildirilir.");
    bilgi.id = "gunsonu-kapali";
    kutu.append(bilgi);
  }
  return kutu;
}

/** Formdaki sayılar → kapanış hesabı (kasaHesap.kapanisNesnesi). Okunamayan alan varsa hata. */
function gunSonuHesabi(durum) {
  const g = d.gunsonu;
  const dv = gunSonuDevri(durum);
  if (dv.hata) {
    return { hata: dv.hata };
  }
  if (dv.devir === null) {
    return { hata: "Dünden kalan parayı yaz (ilk kapanış).", beklenen: null };
  }
  const sayi = (metin) => (String(metin).trim() === "" ? null : kurusOku(metin));
  const sayilan = sayi(g.sayilan);
  const kartK = sayi(g.kart) === null && String(g.kart).trim() === "" ? 0 : sayi(g.kart);
  const havale = sayi(g.havale) === null && String(g.havale).trim() === "" ? 0 : sayi(g.havale);
  const beklenen = beklenenNakit(dv.devir, durum.t);
  if (sayilan === null) {
    return { hata: String(g.sayilan).trim() === "" ? "Sayılan nakdi yaz." : "Sayılan nakdi TL olarak yaz.", beklenen };
  }
  if (kartK === null || havale === null) {
    return { hata: "Kart ve havale TL olarak yazılmalı.", beklenen };
  }
  const sonuc = kapanisNesnesi({ devir: dv.devir, acilis: dv.acilis, toplam: durum.t, sayilan, kart: kartK, havale, not: g.not });
  return { ...sonuc, beklenen, fark: sonuc.fark === undefined ? nakitFarki(sayilan, beklenen) : sonuc.fark, devir: dv.devir, acilis: dv.acilis };
}

/** Yalnız sayı kutularını günceller (yazarken odak kaybolmasın diye sayfa yeniden çizilmez). */
function gunSonuGuncelle(durum) {
  const h = gunSonuHesabi(durum);
  const bek = document.getElementById("gunsonu-beklenen");
  if (bek) {
    bek.textContent = h.beklenen === null || h.beklenen === undefined ? "—" : tlYaz(h.beklenen);
  }
  const fark = document.getElementById("gunsonu-fark");
  if (fark) {
    const deger = fark.querySelector("strong");
    const var_ = h.fark !== undefined && h.fark !== null && h.beklenen !== null && h.beklenen !== undefined && !/Sayılan/.test(h.hata || "");
    deger.textContent = var_ ? farkYaz(h.fark) : "—";
    fark.classList.toggle("eksik", var_ && h.fark < 0);
    fark.classList.toggle("fazla", var_ && h.fark > 0);
    fark.classList.toggle("tamam", var_ && h.fark === 0);
  }
  for (const id of ["gunsonu-kapat", "gunsonu-kapat-fissiz"]) {
    const kapat = document.getElementById(id);
    if (kapat) {
      kapat.disabled = Boolean(h.hata) || d.gunsonu.gonderiliyor;
      kapat.title = h.hata || "";
    }
  }
  const engel = document.getElementById("gunsonu-engel");
  if (engel) {
    const neden = d.gunsonu.gonderiliyor ? "" : h.hata || "";
    engel.textContent = neden;
    engel.classList.toggle("gizli", !neden);
  }
  for (const id of ["gunsonu-yazdir", "gunsonu-a4"]) {
    const b = document.getElementById(id);
    if (b) {
      b.disabled = Boolean(h.hata) && !/not zorunlu/.test(h.hata || "");
    }
  }
}

function fisVerisi(durum, h, zaman, surum) {
  const t = durum.t;
  return {
    fabrika: d.veri ? d.veri.yaghane.ad : "",
    gunYazi: gunYazisi(durum.gun),
    zaman,
    kullanici: d.veri && d.veri.ben ? d.veri.ben.kullanici_adi : "",
    devirYazi: h.acilis || (durum.devir && durum.devir.kaynak === "acilis") ? "Dünden kalan para" : "Devir (" + kisaGun(durum.devir.gun) + ")",
    devir: h.devir,
    nakitGiris: t.nakitGiris,
    nakitCikis: t.nakitCikis,
    beklenen: h.beklenen,
    sayilan: h.nesne ? h.nesne.sayilan_kurus : 0,
    kart: h.nesne ? h.nesne.kart_kurus : 0,
    havale: h.nesne ? h.nesne.havale_kurus : 0,
    fark: h.fark,
    not: h.nesne ? h.nesne.not : String(d.gunsonu.not || "").trim(),
    girisler: { nakit: t.giris.nakit, kart: t.giris.kart, havale: t.giris.havale },
    kategoriler: kategoriListesi(t.kategoriler),
    surum: surum || 1,
  };
}

function yazdir(durum, a4) {
  const h = gunSonuHesabi(durum);
  if (h.beklenen === null || h.beklenen === undefined || h.fark === undefined) {
    mesaj(h.hata || "Önce sayımı yaz.", "hata");
    return;
  }
  const kp = durum.bilgi.kapanis;
  const b = fisVerisi(
    durum,
    {
      ...h,
      nesne: h.nesne || {
        sayilan_kurus: kurusOku(d.gunsonu.sayilan) || 0,
        kart_kurus: kurusOku(d.gunsonu.kart) || 0,
        havale_kurus: kurusOku(d.gunsonu.havale) || 0,
        not: String(d.gunsonu.not || "").trim(),
      },
    },
    kp && kp.zaman ? kp.zaman : Date.now(),
    kp ? kp.surum : 1
  );
  if (a4) {
    a4GunSonuYazdir(b);
    return;
  }
  gunSonuFisiYazdir(b);
}

let cevrimdisiDepo = null;
function dp() {
  if (!cevrimdisiDepo) {
    cevrimdisiDepo = depo();
  }
  return cevrimdisiDepo;
}

/** YD19 (Ç3, T4): bu cihazda gönderilmemiş para kaydı varken gün kapanmaz (kapanış eksik toplamla yazılmasın). */
export function gunKapanisEngeli() {
  const n = bekleyenParaSayisi(dp());
  return n > 0 ? "Bu cihazda gönderilmemiş " + n + " para kaydı var. Gün, internet gelip kayıtlar gidince kapanır." : "";
}

async function gunuKapat(durum, dugmesi, fissiz = false) {
  const g = d.gunsonu;
  const kuyrukEngeli = gunKapanisEngeli();
  if (kuyrukEngeli) {
    mesaj(kuyrukEngeli + " (B-104)", "hata");
    return;
  }
  const h = gunSonuHesabi(durum);
  if (h.hata) {
    mesaj(h.hata, "hata");
    return;
  }
  const acikSayi = Array.isArray(durum.aciklar) ? durum.aciklar.length : 0;
  if (acikSayi > 0 && !g.kantarOnay) {
    g.kantarOnay = true;
    const kutu = document.getElementById("gunsonu-dugmeler");
    if (kutu && !document.getElementById("gunsonu-kantar-onay")) {
      const uyari = el("p", "uyari panel-kasa-onay-metni", "Darası alınmamış " + acikSayi + " araç var. Yine de günü kapatmak için düğmeye bir kez daha bas.");
      uyari.id = "gunsonu-kantar-onay";
      kutu.prepend(uyari);
    }
    dugmesi.textContent = "Evet, darasız araçlarla kapat";
    return;
  }
  const kp = durum.bilgi.kapanis;
  if (kp && !g.onay) {
    g.onay = true;
    const kutu = document.getElementById("gunsonu-dugmeler");
    const uyari = el("p", "uyari panel-kasa-onay-metni", "Bu gün zaten kapatılmış. Yeniden kapatırsan patronun telefonuna \"Gün sonu kapanışı değiştirildi\" uyarısı gider. Onaylamak için düğmeye bir kez daha bas.");
    uyari.id = "gunsonu-onay";
    kutu.prepend(uyari);
    dugmesi.textContent = fissiz ? "Evet, yeniden kapat (yazdırmadan)" : "Evet, yeniden kapat ve yazdır";
    return;
  }
  g.gonderiliyor = true;
  gunSonuGuncelle(durum);
  try {
    // YD41: gün, bu ekran açıldıktan sonra başka yerden yazılan parayla eksik kapanmasın.
    const taze = await gunOku(durum.gun);
    if (!taze) {
      mesaj("İnternet yok; gün kapatılmadı. Yeniden dene.", "hata");
      return;
    }
    // Gün bu arada ilk kez başka yerden kapandıysa sunucu zaten KAPANIS_VAR der (aşağıda).
    if ((kp || !taze.kapanis) && farkliMi(taze, durum.bilgi)) {
      d.gunler.set(durum.gun, taze);
      g.onay = false;
      g.kantarOnay = false;
      mesaj("Bu arada kasaya başka ekrandan kayıt girilmiş. Toplamlar yenilendi; kontrol edip yeniden kapat.", "uyari");
      g.gonderiliyor = false;
      await kasaDefteriSayfa("gunsonu");
      return;
    }
    const op = kapanisOpu(durum.gun);
    const govde = { gun: durum.gun, veri_sifreli: await kayitSifrele(veriAnahtari(), kisaAd(), "gun_kapanis", op, h.nesne) };
    if (kp) {
      govde.surum = kp.surum;
    }
    const r = await api("/api/yaghane/gun-kapanis", "POST", govde).catch(() => null);
    if (r && r.status === 409 && r.body && r.body.hata === "KAPANIS_VAR") {
      gunUnut(durum.gun);
      mesaj("Bu gün az önce başka bir bilgisayardan kapatıldı; güncel hâli açıldı. Yeniden kapatmak onay ister.", "hata");
      g.gonderiliyor = false;
      await kasaDefteriSayfa("gunsonu");
      return;
    }
    if (!r || (r.status !== 200 && r.status !== 201)) {
      mesaj(hataMetni(r, "İnternet yok; gün kapatılmadı. Yeniden dene."), "hata");
      return;
    }
    gunUnut(durum.gun);
    if (!fissiz) {
      gunSonuFisiYazdir(fisVerisi(durum, h, r.body.kapanis.zaman, r.body.kapanis.surum));
    }
    const fissizEk = fissiz ? " Fiş yazdırılmadı; aşağıdan sonradan yazdırılabilir." : "";
    mesaj(
      (r.body.degisti ? "Gün sonu yeniden kapatıldı; patrona bildirildi." : "Gün kapatıldı. Nakit farkı: " + farkYaz(h.fark) + ".") + fissizEk
    );
    g.onay = false;
    g.kantarOnay = false;
  } finally {
    g.gonderiliyor = false;
  }
  await kasaDefteriSayfa("gunsonu");
  rozetleriYenile();
}

function sonKapanislarKarti(sonlar) {
  const k = kart("Son kapanışlar", "panel-son-kapanislar");
  const liste = el("ul", "panel-kapanis-liste");
  for (const kp of sonlar) {
    const li = el("li");
    li.dataset.gun = kp.gun;
    li.append(el("span", null, kisaGun(kp.gun)));
    if (kp.cozulemedi) {
      li.append(el("span", "not", "okunamadı"));
    } else {
      const sag = el("span", null, tlYaz(kp.sayilan_kurus) + " · ");
      sag.append(el("strong", kp.fark_kurus === 0 ? "" : "fark-var", "fark " + (kp.fark_kurus === 0 ? "0" : farkYaz(kp.fark_kurus).replace(" TL", ""))));
      li.append(sag);
    }
    liste.append(li);
  }
  if (!sonlar.length) {
    liste.append(el("li", "not", "Henüz kapanış yok."));
  }
  k.append(liste);
  return k;
}

// ---------------------------------------------------------------- Gösterge paneli (#ozet): kasa kartı

async function kiyasGunleriYukle() {
  if (!defterHazir() || !bugun() || d.kiyasYukleniyor) {
    return;
  }
  const hedefler = [gunKaydir(bugun(), -1), gunKaydir(bugun(), -7)].filter(
    (g) => !d.gunler.has(g) && !d.kiyas.has(g)
  );
  if (!hedefler.length) {
    return;
  }
  d.kiyasYukleniyor = true;
  try {
    const sonuclar = await Promise.all(hedefler.map((g) => satirlariCek("gun=" + g).catch(() => null)));
    let degisti = false;
    hedefler.forEach((g, idx) => {
      if (Array.isArray(sonuclar[idx])) {
        d.kiyas.set(g, sonuclar[idx]);
        d.kiyasHata.delete(g);
        degisti = true;
      } else if (!d.kiyasHata.has(g)) {
        d.kiyasHata.add(g);
        degisti = true;
      }
    });
    if (degisti && d.yardim.kasaGuncellendi) {
      d.yardim.kasaGuncellendi();
    }
  } finally {
    d.kiyasYukleniyor = false;
  }
}

/** Gösterge kartı: bugün net ve son 6 hareket. Veri çözülemezse "—"; panel bozulmaz. */
async function gostergeYenile(zorla) {
  const kap = d.gostergeKap;
  if (!kap) {
    return;
  }
  kap.classList.toggle("gizli", !defterAcik());
  if (!defterAcik()) {
    kap.textContent = "";
    return;
  }
  if (!defterHazir()) {
    gostergeCiz(null, "anahtar");
    return;
  }
  const bugunBilgi = d.gunler.get(bugun());
  if (bugunBilgi && !zorla && Date.now() - d.gostergeZamani < GOSTERGE_YENILEME_MS) {
    gostergeCiz(bugunBilgi);
    kiyasGunleriYukle();
    return;
  }
  if (d.gostergeYukleniyor || (!zorla && d.sayfa !== "ozet")) {
    gostergeCiz(bugunBilgi || null, d.gostergeHata ? "hata" : "yukleniyor");
    return;
  }
  d.gostergeYukleniyor = true;
  try {
    d.gunler.delete(bugun());
    const bilgi = await gunBilgisi(bugun());
    d.gostergeZamani = Date.now();
    d.gostergeHata = false;
    gostergeCiz(bilgi);
    rozetleriYenile();
    if (d.yardim.kasaGuncellendi) {
      d.yardim.kasaGuncellendi();
    }
    kiyasGunleriYukle();
  } catch {
    d.gostergeHata = true;
    gostergeCiz(null, "hata");
    if (d.yardim.kasaGuncellendi) {
      d.yardim.kasaGuncellendi();
    }
  } finally {
    d.gostergeYukleniyor = false;
  }
}

/** durum (bilgi yokken): "yukleniyor" | "hata" | "anahtar". YD19.4 (B4): veri gelmeden "okunamadı" yazılmaz. */
function gostergeCiz(bilgi, durum = "hata") {
  const kap = d.gostergeKap;
  kap.textContent = "";
  const izgara = el("div", "panel-kasa-gosterge-izgara");
  const t = bilgi ? gunToplami(bilgi.satirlar) : null;
  const devir = bilgi ? devirOf(bilgi, bugun()) : null;
  const nakit = t && devir ? kasadakiNakit(devir, t) : null;
  const yukleniyor = !t && durum === "yukleniyor";
  const cekmeceDeger = t ? tlYaz(nakit !== null ? nakit : t.nakitGiris - t.nakitCikis) : yukleniyor ? "Yükleniyor…" : "—";
  let kartAlt = yukleniyor ? "kasa okunuyor" : durum === "anahtar" ? "fabrika anahtarı gerekli" : "kasa okunamadı";
  if (t) {
    kartAlt = "Kart: " + tlYaz(t.giris.kart) + (t.giris.havale > 0 ? " · Havale: " + tlYaz(t.giris.havale) : "");
  }
  const eksik = t && nakit === null;
  if (eksik) {
    kartAlt = "dünden kalan para yazılmadı · " + kartAlt;
  }
  const netKart = ozetKart(eksik ? "Bugünkü nakit" : "Çekmecedeki nakit", cekmeceDeger, kartAlt, "panel-kasa-net");
  netKart.id = "ozet-kasa-net";
  if (t) {
    let cariCikis = 0;
    let masrafCikis = 0;
    for (const s of bilgi.satirlar) {
      if (!s || Number(s.iptal) === 1 || s.cozulemedi || s.yon !== "C") {
        continue;
      }
      if (s.kaynak === "CARI") {
        cariCikis += Number(s.tutar_kurus) || 0;
      } else {
        masrafCikis += Number(s.tutar_kurus) || 0;
      }
    }
    const alinan = t.giris.toplam - cariCikis;
    const net = alinan - masrafCikis;
    netKart.append(
      el(
        "p",
        "panel-ozet-alt",
        "Alınan: " + tlYaz(alinan) + " · Masraf: " + tlYaz(masrafCikis) + " · Net (alınan − masraf): " + tlYaz(net)
      )
    );
  }
  netKart.append(baglanti("#kasa", "Kasa →", "panel-ozet-git"));
  const tabloKart = kart("Bugünkü kasa hareketleri", "panel-kasa-son");
  const tablo = el("table", "kart-tablo panel-defter-tablo");
  const govde = el("tbody");
  const son = bilgi ? bilgi.satirlar.filter((s) => Number(s.iptal) !== 1).sort((a, b) => b.id - a.id).slice(0, GOSTERGE_SATIR) : [];
  for (const s of son) {
    const tr = el("tr");
    tr.append(el("td", "saat", saat(s.zaman)), el("td", "aciklama", satirMetni(s).ana), tutarHucresi(s));
    govde.append(tr);
  }
  if (!son.length) {
    const tr = el("tr");
    const td = el("td", "not", bilgi ? "Bugün kasa hareketi yok." : "—");
    td.colSpan = 3;
    tr.append(td);
    govde.append(tr);
  }
  tablo.append(govde);
  tabloKart.append(tablo);
  izgara.append(netKart, tabloKart);
  kap.append(izgara);
}
