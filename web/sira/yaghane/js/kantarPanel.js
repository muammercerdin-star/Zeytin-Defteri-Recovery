// Ofis panelinde kantar tartımı (T8 + plakalı hızlı kantar istasyonu):
// - Web Serial bağlanma ve ayarları, kararlı okuma kilidi ve Web Audio sesli geri bildirim
// - Yeni müşteri formunda (#yeni-form) ve #kantar sayfasında sıfır-bilgi plaka hafızası
// - Tek ekran çift sütun #kantar istasyonu: Sol (1. Tartım · Giriş/Brüt) + Sağ (2. Tartım · Açık Tartımlar)
// - Ayarlar → kantar_acik=0 iken gizlidir; mevcut elle kilo girişi birebir korunur.
// CSP: satır içi stil ve HTML yok; plaka bu cihazda fabrika anahtarıyla şifrelenir/çözülür, depoya yazılmaz.
import { bosCagrilari } from "./kantarIstasyonHesap.js";
import { adSifrele, maskeSifrele, plakaCoz } from "./anahtar.js";
import { ureticiAra } from "./cari.js";
import { cihazModulBayraklariOku } from "./cihazEkran.js";
import { kantarCikisFisiYazdir, kantarGirisFisiYazdir } from "./fis.js";
import { aramaKabulSonuclari } from "./aramaHesap.js";
import {
  BUGUN_KESIN_DEGIL, GIRIS_SECIMLERI, beklemeYazisi, bekleyenAraclar, brutDenetle, bugunMetni, bugunOzeti, daraDenetle,
  gelisYazisi, girisSecimiSec, girisSecimleri, icerdeMetni, icerdekiAracBul, plakaYazisi,
} from "./kantarBekleyen.js";
import {
  AYRAC_SECENEKLERI, BAUD_SECENEKLERI, DUR_BIT_SECENEKLERI, ESLIK_SECENEKLERI,
  KantarOkuyucu, VERI_BIT_SECENEKLERI, acikTartimlar, baskaUreticiSecimi, daraFarkUyarisi,
  kantarAyarKaydet, kantarAyarOku, kantarOtoFisKaydet, kantarOtoFisOku, kantarSesAcikKaydet,
  kantarSesAcikOku, netKiloHesapla, plakaAnahtar, plakaBicimle, plakaEslesmeBul,
  plakaIndeksiKur, sayiOku, serialSupported,
} from "./kantar.js";
import { ayniAdSorusu, ureticiHizliEkle, ureticiListesiAl, ureticiPlakaGuncelle, ureticilerYukle } from "./kasa.js";
import { islemKimligi } from "./kuyruk.js";
import { bagliIslemKuyruga, yedekAl, yedekGeriKoy, yeniKayitKuyruga } from "./cevrimdisiKuyruk.js";
import { adMaskele } from "./maske.js";
import { yeniMusteriGovdesi } from "./musteri.js";
import { adKutusuBagla } from "./adKutusu.js";
import { api, dugme, el, kg, listeliLink, saat } from "./ortak.js";
import { smsKayitGonder } from "./sms.js";
import { formuKilitle } from "./tekSeferGonder.js";

function bosGirisDurumu() {
  return {
    plaka: "",
    brut: "",
    tahminiDara: "",
    tartimKaynak: "ELLE",
    ureticiId: null,
    ad: "",
    koy: "",
    sonDaraKg: null,
    degistirildi: false,
    aramaAcik: false,
    yeniUreticiAcik: false,
    sonAnahtar: "",
    kap: "dokme",
    kasa: "",
    tel: "",
    brutOnay: null,
    gonderiliyor: false,
    bekleyenOp: {},
  };
}

function bosYeniFormSecimi() {
  return {
    sonAnahtar: "",
    ureticiId: null,
    ad: "",
    koy: "",
    sonDaraKg: null,
    degistirildi: false,
    aramaAcik: false,
    yeniUreticiAcik: false,
    bekleyenOp: {},
  };
}

const kp = {
  yardim: null,
  veri: null,
  anahtarDurumu: null,
  plakalar: new Map(),
  adlar: new Map(),
  indeks: new Map(),
  ayar: null,
  okuyucu: null,
  baglantiDurum: "kapali",
  sonOkuma: null,
  oncekiKararli: false,
  sesAcik: null,
  otoFis: null,
  sesBaglam: null,
  sayfaKap: null,
  ayarKap: null,
  yeniKutu: null,
  yeniEleman: null,
  yeniFormSecim: bosYeniFormSecimi(),
  tartimKaynak: "ELLE",
  satirFormId: null,
  satirFormTur: null,
  aktifHedef: null,
  sayfa: null,
  giris: bosGirisDurumu(),
  acikAra: "",
  seciliAcikId: null,
  acikOdakBekliyor: false,
  sonOnay: null,
  girisSecim: "sira",
  ureticiYuklendiIzi: "",
  kabulSlotDinleyici: null,
  kabulYardimci: null,
  kiloDinleyiciler: new Set(),
  yerelKopru: null,
  yerelKopruKapat: null,
  yerelOkuma: null,
};

function $(id) {
  return document.getElementById(id);
}

function kantarAcikMi() {
  return Boolean(kp.veri && kp.veri.ayar && kp.veri.ayar.kantar_acik);
}

function kabulAcikMi() {
  return Boolean(kp.veri && kp.veri.ayar && kp.veri.ayar.kabul && kp.veri.ayar.kabul.acik);
}

function tartimAcikMi() {
  return kantarAcikMi() || kabulAcikMi();
}

function cevrimdisiKantarUyariGerekliMi() {
  if (kp.veri) {
    // YD19 (Ç2): saklı veriyle açılan kantarda form çalışır (kayıt kuyruğa girer). Yalnız anahtar doğrulanamadıysa
    // (başka cihazda yenilenmiş ya da yok) plaka ve isim şifrelenemeyeceği için uyarı kartı kalır.
    return Boolean(kp.veri.cevrimdisi) && tartimAcikMi() && kp.anahtarDurumu !== "tamam";
  }
  const sakli = cihazModulBayraklariOku(depoOku());
  return Boolean(sakli && (sakli.kantar_acik || sakli.kabul_acik));
}

function cevrimdisiGirisUyariKarti() {
  const kart = el("section", "kart panel-kantar-kart panel-kantar-cevrimdisi");
  kart.id = "kantar-cevrimdisi-uyari";
  kart.setAttribute("role", "alert");
  kart.dataset.hataKod = "B-101";
  const ust = el("div", "panel-kantar-cevrimdisi-ust");
  const baslik = el("h3", "panel-kasa-baslik", "İnternet yok — araç girişi şu an kaydedilemiyor");
  const kod = el("span", "panel-kantar-cevrimdisi-kod", "B-101");
  ust.append(baslik, kod);
  const metin = el(
    "p",
    "panel-kantar-cevrimdisi-metin",
    "Göstergedeki kiloyu ve plakayı kağıda not edin. Bağlantı gelince bu ekrandan girin; sıra numarası o zaman verilir."
  );
  kart.append(ust, metin);
  return kart;
}

function kisaAd() {
  return kp.veri && kp.veri.yaghane ? kp.veri.yaghane.kisa_ad : "";
}

function fabrikaAdi() {
  return kp.veri && kp.veri.yaghane ? kp.veri.yaghane.ad : "";
}

function adAnahtari() {
  return kp.yardim && kp.yardim.durum ? kp.yardim.durum.anahtar || null : null;
}

function listeHamAnahtar() {
  return kp.yardim && kp.yardim.durum ? kp.yardim.durum.listeHam || null : null;
}

function plakaAnahtari() {
  return kp.yardim && kp.yardim.durum ? kp.yardim.durum.plakaAnahtar || null : null;
}

function veriAnahtariVarMi() {
  return Boolean(kp.yardim && kp.yardim.durum && kp.yardim.durum.veriAnahtar && kp.anahtarDurumu === "tamam");
}

function depoOku() {
  return kp.yardim && kp.yardim.d ? kp.yardim.d : null;
}

function mesaj(metin, tur, ek) {
  if (kp.yardim && kp.yardim.mesajGoster) {
    kp.yardim.mesajGoster(metin, tur, ek);
  }
}

function sayiMetin(v) {
  if (v === null || v === undefined || v === "") {
    return "";
  }
  return Number(v).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
}

function girisSayisi(v) {
  if (String(v === undefined || v === null ? "" : v).trim() === "") {
    return null;
  }
  return sayiOku(v) ?? NaN;
}

function girisMetni(n) {
  if (n === null || n === undefined || n === "") {
    return "";
  }
  return String(n).replace(".", ",");
}

// ---------------------------------------------------------------- Web Audio sesli uyarılar

function sesAcikMi() {
  if (kp.sesAcik === null) {
    kp.sesAcik = kantarSesAcikOku(depoOku());
  }
  return Boolean(kp.sesAcik);
}

function otoFisAcikMi() {
  if (kp.otoFis === null) {
    kp.otoFis = kantarOtoFisOku(depoOku());
  }
  return Boolean(kp.otoFis);
}

function sesTon(baglam, frekans, basla, sure, tip, kazanc) {
  const osc = baglam.createOscillator();
  const gain = baglam.createGain();
  osc.type = tip;
  osc.frequency.setValueAtTime(frekans, basla);
  gain.gain.setValueAtTime(0.0001, basla);
  gain.gain.exponentialRampToValueAtTime(kazanc, basla + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, basla + sure);
  osc.connect(gain);
  gain.connect(baglam.destination);
  osc.start(basla);
  osc.stop(basla + sure + 0.01);
}

function sesCal(tur) {
  if (!sesAcikMi() || typeof window === "undefined") {
    return;
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) {
    return;
  }
  try {
    if (!kp.sesBaglam) {
      kp.sesBaglam = new Ctx();
    }
    const baglam = kp.sesBaglam;
    if (baglam.state === "suspended") {
      baglam.resume().catch(() => {});
    }
    const t = baglam.currentTime;
    if (tur === "kararli") {
      sesTon(baglam, 660, t, 0.08, "sine", 0.08);
      return;
    }
    if (tur === "onay") {
      sesTon(baglam, 587, t, 0.08, "sine", 0.1);
      sesTon(baglam, 880, t + 0.09, 0.14, "sine", 0.1);
      return;
    }
    if (tur === "uyari") {
      sesTon(baglam, 330, t, 0.11, "triangle", 0.1);
      sesTon(baglam, 240, t + 0.12, 0.16, "triangle", 0.1);
    }
  } catch {
    // Ses bağlamı engellendiyse sessiz devam edilir.
  }
}

function kiloDinleyicileriBildir() {
  const durum = kiloOku();
  for (const cb of kp.kiloDinleyiciler) {
    try {
      cb(durum);
    } catch {
      // dinleyici hatası öteki aboneleri bozmaz
    }
  }
}

function yerelKopruDenetle() {
  if (kp.yerelKopru || typeof window === "undefined" || !window.__zeytinKantar) {
    return;
  }
  kiloKaynagiBagla(window.__zeytinKantar);
}

/**
 * YD12.1 (S2): APK 1.7 yerel kantar köprüsü (USB-OTG / Bluetooth) bu tek noktadan bağlanır;
 * null geçilirse Web Serial kaynağına dönülür.
 */
export function kiloKaynagiBagla(kopru) {
  if (typeof kp.yerelKopruKapat === "function") {
    try {
      kp.yerelKopruKapat();
    } catch {
      // kapatma hatası yutulur
    }
    kp.yerelKopruKapat = null;
  }
  kp.yerelKopru = kopru && typeof kopru === "object" ? kopru : null;
  kp.yerelOkuma = null;
  if (kp.yerelKopru && typeof kp.yerelKopru.dinle === "function") {
    kp.yerelKopruKapat = kp.yerelKopru.dinle((okuma) => {
      kp.yerelOkuma = okuma || null;
      const yeniKararli = Boolean(okuma && okuma.kararli && okuma.kg > 0);
      if (yeniKararli && !kp.oncekiKararli) {
        sesCal("kararli");
      }
      kp.oncekiKararli = yeniKararli;
      kiloDinleyicileriBildir();
    });
  }
  kiloDinleyicileriBildir();
}

/**
 * YD12.1 (S2): Tek kilo okuma kapısı (yerel köprü varsa ondan, yoksa Web Serial'dan).
 * Okuma/bağlantı yoksa { destekli, bagli: false, durum: "kapali", kg: null, kararli: false, kaynak: "yok" }.
 */
export function kiloOku() {
  yerelKopruDenetle();
  if (kp.yerelKopru) {
    const o = kp.yerelOkuma || (typeof kp.yerelKopru.oku === "function" ? kp.yerelKopru.oku() : null) || {};
    const bagli = Boolean(o.bagli);
    const kgDeger = bagli && Number.isFinite(Number(o.kg)) ? Number(o.kg) : null;
    const kararli = Boolean(bagli && o.kararli && kgDeger !== null && kgDeger > 0);
    return {
      destekli: true,
      bagli,
      durum: bagli ? "bagli" : o.durum === "koptu" ? "koptu" : "kapali",
      kg: kgDeger,
      kararli,
      sayac: Number(o.sayac || 0),
      esik: Number(o.esik || 1),
      kaynak: "yerel",
    };
  }
  const destekli = serialSupported();
  const bagli = kp.baglantiDurum === "bagli";
  const kgDeger = bagli && kp.sonOkuma && Number.isFinite(Number(kp.sonOkuma.kg)) ? Number(kp.sonOkuma.kg) : null;
  const kararli = Boolean(bagli && kp.sonOkuma && kp.sonOkuma.kararli && kgDeger !== null && kgDeger > 0);
  return {
    destekli,
    bagli,
    durum: kp.baglantiDurum,
    kg: kgDeger,
    kararli,
    sayac: kp.sonOkuma ? Number(kp.sonOkuma.sayac || 0) : 0,
    esik: kp.sonOkuma ? Number(kp.sonOkuma.esik || 3) : 3,
    kaynak: destekli ? "web-serial" : "yok",
  };
}

/** YD12.1 (S2): Canlı kilo ve bağlantı durumu dinleyicisi; abonelikten çıkma fonksiyonu döner. */
export function kiloDinle(cb) {
  if (typeof cb !== "function") {
    return () => {};
  }
  yerelKopruDenetle();
  kp.kiloDinleyiciler.add(cb);
  return () => {
    kp.kiloDinleyiciler.delete(cb);
  };
}

/** YD12.1 (S2): Desteklenen kantar kaynağına bağlan / bağlantıyı kes. */
export async function kantarBaglan() {
  yerelKopruDenetle();
  if (kp.yerelKopru && typeof kp.yerelKopru.baglan === "function") {
    return kp.yerelKopru.baglan();
  }
  return baglanTikla();
}

// ---------------------------------------------------------------- Web Serial okuyucu

function okuyucuyuHazirla() {
  if (kp.ayar === null) {
    kp.ayar = kantarAyarOku(depoOku());
  }
  if (kp.okuyucu) {
    return kp.okuyucu;
  }
  kp.okuyucu = new KantarOkuyucu({
    ayar: kp.ayar,
    onReading: (okuma) => {
      const yeniKararli = Boolean(okuma && okuma.kararli && okuma.kg > 0);
      if (yeniKararli && !kp.oncekiKararli) {
        sesCal("kararli");
      }
      kp.oncekiKararli = yeniKararli;
      kp.sonOkuma = okuma;
      canliGostergeGuncelle();
      kiloDinleyicileriBildir();
      if (okuma.kararli && kp.aktifHedef) {
        kp.aktifHedef(okuma.kg);
      }
    },
    onState: (durum) => {
      kp.baglantiDurum = durum;
      if (durum !== "bagli") {
        kp.sonOkuma = null;
        kp.oncekiKararli = false;
      }
      canliGostergeGuncelle();
      kiloDinleyicileriBildir();
      // YD21 (B4): bağlıyken büyük gösterge, değilken tek satır; yazı yazılırken sayfa yeniden çizilmez.
      kantarSayfasiCiz(false);
    },
  });
  return kp.okuyucu;
}

/** "Kantardan al" kilidi: yalnız bağlı + kararlı + >0 kg okumayı kabul eder. */
export function kararliKantarOkumasi(baglantiDurum, sonOkuma) {
  if (baglantiDurum !== "bagli") {
    return { hata: "Önce kantara bağlanın." };
  }
  if (!sonOkuma || !(sonOkuma.kg > 0)) {
    return { hata: "Kantardan 0'dan büyük bir ağırlık okunmadı." };
  }
  if (!sonOkuma.kararli) {
    return { hata: "Kantar değeri sabitlenmedi; kararlı okuma bekleyin." };
  }
  return { kg: sonOkuma.kg };
}

function canliDurumMetni() {
  if (!serialSupported()) {
    return "Kablo bağlantısı Chrome/Edge masaüstü tarayıcısında açılır; elle giriş her zaman açık.";
  }
  if (kp.baglantiDurum === "koptu") {
    return "Kantar bağlantısı koptu. Yeniden bağlan ya da kiloyu elle yaz.";
  }
  if (kp.baglantiDurum !== "bagli") {
    return "Kantar bağlı değil (elle giriş her zaman açık).";
  }
  if (!kp.sonOkuma) {
    return "Kantar bağlı · okuma bekleniyor…";
  }
  const sabit = kp.sonOkuma.kararli
    ? " · sabit (" + kp.sonOkuma.sayac + "/" + kp.sonOkuma.esik + ")"
    : " · okunuyor (" + kp.sonOkuma.sayac + "/" + kp.sonOkuma.esik + ")";
  return "Canlı kantar: " + sayiMetin(kp.sonOkuma.kg) + " kg" + sabit;
}

function canliGostergeGuncelle() {
  for (const id of ["yk-canli", "kantar-sayfa-canli"]) {
    const elG = $(id);
    if (elG) {
      elG.textContent = canliDurumMetni();
    }
  }
  const degerEl = $("kantar-sayfa-deger");
  if (degerEl) {
    const bagli = kp.sonOkuma && kp.baglantiDurum === "bagli";
    degerEl.textContent = bagli ? sayiMetin(kp.sonOkuma.kg) + " kg" : "–";
    degerEl.classList.toggle("kararli", Boolean(bagli && kp.sonOkuma.kararli));
  }
  const baglanD = $("kantar-baglan-dugme");
  if (baglanD) {
    baglanD.textContent = kp.baglantiDurum === "bagli" ? "Bağlantıyı kes" : "Bağlan";
  }
}

async function baglanTikla() {
  const ok = okuyucuyuHazirla();
  if (kp.baglantiDurum === "bagli") {
    await ok.disconnect();
    return;
  }
  try {
    await ok.connect(kp.ayar);
    mesaj("Kantar bağlandı.", "bilgilendirme");
  } catch (e) {
    mesaj((e && e.message) || "Kantardan bağlantı alınamadı; elle giriş yapabilirsin.", "uyari");
  }
}

// ---------------------------------------------------------------- plaka hafızası indeksi

function indeksiYenile() {
  const ureticiler = ureticiListesiAl();
  const bugunSira = kp.veri && Array.isArray(kp.veri.sira) ? kp.veri.sira : [];
  kp.indeks = plakaIndeksiKur(ureticiler, bugunSira, kp.plakalar, kp.adlar);
}

function ureticiBilgisiBul(ureticiId) {
  if (!ureticiId) {
    return null;
  }
  return ureticiListesiAl().find((u) => Number(u.id) === Number(ureticiId)) || null;
}

function kayitliOncekiDara(plakaMetni, ureticiId) {
  const anahtar = plakaAnahtar(plakaMetni);
  if (anahtar && kp.indeks.has(anahtar)) {
    const k = kp.indeks.get(anahtar);
    if (ureticiId) {
      const u = k.ureticiler.find((x) => Number(x.id) === Number(ureticiId));
      if (u && u.sonDaraKg !== null) {
        return u.sonDaraKg;
      }
    }
    if (k.sonDaraKg !== null) {
      return k.sonDaraKg;
    }
  }
  return null;
}

function ureticiEtiketi(u) {
  return u.ad + (u.koy ? " (" + u.koy + ")" : "");
}

function alanKutusu(etiket, id, tip = "text", mod = "") {
  const sar = el("div", "panel-kasa-alan");
  const l = el("label", null, etiket);
  l.htmlFor = id;
  const g = el("input");
  g.id = id;
  g.type = tip;
  g.autocomplete = "off";
  if (mod) {
    g.inputMode = mod;
  }
  sar.append(l, g);
  return { sar, g };
}

/** Ortak üretici arama + hızlı ekleme alt kutusu (1. tartım, #yeni-form ve 2. tartım için). */
function ureticiSeciciKutusu({ baslik, seciliId, onSec, onIptal, bekleyenOp, idOnek }) {
  const kutu = el("div", "panel-kantar-uretici-sec");
  if (baslik) {
    kutu.append(el("p", "not panel-kantar-sec-baslik", baslik));
  }
  const ara = el("input", "panel-kantar-ara");
  ara.type = "search";
  ara.id = idOnek + "-ara";
  ara.autocomplete = "off";
  ara.placeholder = "Üretici adı ya da köy ara…";
  ara.setAttribute("aria-label", "Üretici adı ya da köy ara");
  const cipler = el("div", "panel-kantar-cipler");
  const yeniKutu = el("div", "panel-kantar-yeni-uretici gizli");

  const listeCiz = () => {
    cipler.textContent = "";
    const ureticiler = ureticiListesiAl().filter((u) => !u.cozulemedi);
    const sonuclar = ureticiAra(ureticiler, ara.value).slice(0, 6);
    for (const u of sonuclar) {
      const b = dugme(ureticiEtiketi(u), "kucuk panel-kantar-cip", () => onSec(u));
      b.setAttribute("aria-pressed", Number(seciliId) === Number(u.id) ? "true" : "false");
      cipler.append(b);
    }
    if (!sonuclar.length) {
      cipler.append(el("span", "not", ureticiler.length ? "Eşleşen üretici yok." : "Henüz kayıtlı üretici yok."));
    }
  };
  ara.addEventListener("input", listeCiz);
  listeCiz();

  const yeniAd = el("input");
  yeniAd.id = idOnek + "-yeni-ad";
  yeniAd.placeholder = "Yeni üretici adı";
  adKutusuBagla(yeniAd);
  yeniAd.autocomplete = "off";
  const yeniKoy = el("input");
  yeniKoy.id = idOnek + "-yeni-koy";
  yeniKoy.placeholder = "Köy (isteğe bağlı)";
  yeniKoy.maxLength = 40;
  yeniKoy.autocomplete = "off";
  const yeniKaydet = dugme("Ekle ve seç", "ana kucuk", async () => {
    if (!ayniAdSorusu(yeniKutu, yeniKaydet, yeniAd.value, onSec, yeniKoy)) {
      return;
    }
    const eskiMetin = yeniKaydet.textContent;
    yeniKaydet.disabled = true;
    yeniKaydet.textContent = "Kaydediliyor…";
    try {
      const sonuc = await ureticiHizliEkle(yeniAd.value, yeniKoy.value, [], bekleyenOp);
      if (sonuc.hata) {
        sesCal("uyari");
        mesaj(sonuc.hata, "hata");
        return;
      }
      indeksiYenile();
      mesaj("Üretici eklendi: " + (sonuc.uretici ? sonuc.uretici.ad : yeniAd.value.trim()));
      if (sonuc.uretici) {
        onSec(sonuc.uretici);
      } else {
        onSec({ id: sonuc.id, ad: yeniAd.value.trim(), koy: yeniKoy.value.trim() });
      }
    } finally {
      yeniKaydet.disabled = false;
      yeniKaydet.textContent = eskiMetin;
    }
  });
  const yeniSatir = el("div", "panel-kantar-yeni-uretici-satir");
  yeniSatir.append(yeniAd, yeniKoy, yeniKaydet);
  yeniKutu.append(yeniSatir);

  const dugmeSatir = el("div", "dugmeler");
  if (veriAnahtariVarMi()) {
    const yeniAc = dugme("+ Yeni üretici", "kucuk", () => {
      yeniKutu.classList.toggle("gizli");
      if (!yeniKutu.classList.contains("gizli")) {
        if (!yeniAd.value && ara.value.trim()) {
          yeniAd.value = ara.value.trim();
        }
        yeniAd.focus();
      }
    });
    dugmeSatir.append(yeniAc);
  }
  if (onIptal) {
    dugmeSatir.append(dugme("İsimsiz devam", "kucuk", () => onIptal()));
  }
  kutu.append(ara, cipler, dugmeSatir, yeniKutu);
  return kutu;
}

// ---------------------------------------------------------------- #yeni-form (Canlı Sıra) kantar ve plaka eşleştirici

function yeniFormEslesmeGuncelle() {
  if (!kp.yeniEleman || !kantarAcikMi()) {
    return;
  }
  const kutu = kp.yeniEleman.eslesme;
  if (!kutu) {
    return;
  }
  const s = kp.yeniFormSecim;
  const yazilan = kp.yeniEleman.plaka.value;
  const anahtar = plakaAnahtar(yazilan);
  const eslesme = plakaEslesmeBul(kp.indeks, yazilan);

  if (anahtar !== s.sonAnahtar) {
    if (s.ureticiId && s.ureticiId === kp.yardim.durum?.yeniUretici?.id) {
      kp.yardim.yeniUreticiTemizle?.();
    }
    s.sonAnahtar = anahtar;
    s.degistirildi = false;
    s.aramaAcik = false;
    s.yeniUreticiAcik = false;
    if (eslesme.durum === "tek" && eslesme.uretici) {
      s.ureticiId = eslesme.uretici.id;
      s.ad = eslesme.uretici.ad;
      s.koy = eslesme.uretici.koy || "";
      s.sonDaraKg = eslesme.sonDaraKg;
      if ($("y-ad")) {
        $("y-ad").value = eslesme.uretici.ad;
        kp.yardim.yeniUreticiSec?.(eslesme.uretici);
      }
      if (eslesme.sonDaraKg !== null) {
        kp.yeniEleman.tahmini.value = girisMetni(eslesme.sonDaraKg);
        yeniFormNetGuncelle();
      }
    } else if (eslesme.durum === "coklu" || eslesme.durum === "dara") {
      s.ureticiId = null;
      s.ad = "";
      s.koy = "";
      s.sonDaraKg = eslesme.sonDaraKg;
      if (eslesme.sonDaraKg !== null) {
        kp.yeniEleman.tahmini.value = girisMetni(eslesme.sonDaraKg);
        yeniFormNetGuncelle();
      }
    } else {
      s.ureticiId = null;
      s.ad = "";
      s.koy = "";
      s.sonDaraKg = null;
    }
  }

  kutu.textContent = "";
  if (eslesme.durum === "bos") {
    kutu.classList.add("gizli");
    return;
  }
  kutu.classList.remove("gizli");
  kutu.className = "panel-kantar-eslesme " + eslesme.durum;

  if (eslesme.durum === "acik" && eslesme.acikTartim) {
    const a = eslesme.acikTartim;
    const metin = "Bu araç zaten havuzda (" + a.plaka + " · Brüt " + kg(a.brutKg) + (a.gelis ? " · " + saat(a.gelis) : "") + ").";
    kutu.append(el("strong", null, metin));
    const git = dugme("2. Tartım (Dara) Al →", "ana kucuk", () => {
      kp.seciliAcikId = a.id;
      kp.acikOdakBekliyor = true;
      if ($("yeni-form")) {
        $("yeni-form").classList.add("gizli");
      }
      window.location.hash = "#kantar";
    });
    kutu.append(git);
    return;
  }

  if (eslesme.durum === "tek" && eslesme.uretici && !s.degistirildi) {
    const bilgi = ureticiEtiketi(eslesme.uretici) + (eslesme.sonDaraKg !== null ? " · Son dara: " + kg(eslesme.sonDaraKg) : "");
    kutu.append(el("strong", null, bilgi));
    const degistir = dugme("Başka üretici / Değiştir", "kucuk", () => {
      const yeni = baskaUreticiSecimi({ sonDaraKg: eslesme.sonDaraKg });
      s.ureticiId = yeni.ureticiId;
      s.ad = yeni.ad;
      s.koy = yeni.koy;
      s.sonDaraKg = yeni.sonDaraKg;
      s.degistirildi = yeni.degistirildi;
      s.aramaAcik = true;
      if ($("y-ad")) {
        $("y-ad").value = "";
        kp.yardim.yeniUreticiTemizle?.();
      }
      yeniFormEslesmeGuncelle();
    });
    kutu.append(degistir);
    return;
  }

  if (eslesme.durum === "coklu") {
    const baslik = "Bu plaka " + eslesme.ureticiler.length + " üreticide kayıtlı"
      + (eslesme.sonDaraKg !== null ? " · Son dara: " + kg(eslesme.sonDaraKg) : "");
    kutu.append(el("strong", null, baslik));
    const cipler = el("div", "panel-kantar-cipler");
    for (const u of eslesme.ureticiler) {
      const b = dugme(ureticiEtiketi(u), "kucuk panel-kantar-cip", () => {
        s.ureticiId = u.id;
        s.ad = u.ad;
        s.koy = u.koy || "";
        s.aramaAcik = false;
        if ($("y-ad")) {
          $("y-ad").value = u.ad;
          kp.yardim.yeniUreticiSec?.(u);
        }
        if (u.sonDaraKg !== null) {
          s.sonDaraKg = u.sonDaraKg;
          kp.yeniEleman.tahmini.value = girisMetni(u.sonDaraKg);
          yeniFormNetGuncelle();
        }
        yeniFormEslesmeGuncelle();
      });
      b.setAttribute("aria-pressed", Number(s.ureticiId) === Number(u.id) ? "true" : "false");
      cipler.append(b);
    }
    cipler.append(dugme("Başka üretici", "kucuk", () => {
      const yeni = baskaUreticiSecimi({ sonDaraKg: eslesme.sonDaraKg });
      s.ureticiId = yeni.ureticiId;
      s.ad = yeni.ad;
      s.koy = yeni.koy;
      s.sonDaraKg = yeni.sonDaraKg;
      s.degistirildi = true;
      s.aramaAcik = true;
      if ($("y-ad")) {
        $("y-ad").value = "";
        kp.yardim.yeniUreticiTemizle?.();
      }
      yeniFormEslesmeGuncelle();
    }));
    kutu.append(cipler);
  } else if (s.degistirildi) {
    const seciliMetin = s.ureticiId && s.ad
      ? "Seçili üretici: " + s.ad + (s.koy ? " (" + s.koy + ")" : "")
      : "Önceki üretici temizlendi; yeni üretici seç ya da isimsiz devam et.";
    kutu.append(el("strong", null, seciliMetin + (s.sonDaraKg !== null ? " · Son dara: " + kg(s.sonDaraKg) : "")));
  } else if (eslesme.durum === "dara") {
    kutu.append(el("strong", null, "Önceki dara: " + kg(eslesme.sonDaraKg)));
  } else if (eslesme.oneriler && eslesme.oneriler.length) {
    const cipler = el("div", "panel-kantar-cipler");
    for (const o of eslesme.oneriler) {
      const metin = o.plaka + (o.ilkUretici ? " · " + o.ilkUretici.ad : "");
      cipler.append(dugme(metin, "kucuk panel-kantar-cip", () => {
        kp.yeniEleman.plaka.value = o.plaka;
        yeniFormEslesmeGuncelle();
      }));
    }
    kutu.append(cipler);
  } else {
    kutu.classList.add("gizli");
    return;
  }

  if (s.aramaAcik) {
    kutu.append(ureticiSeciciKutusu({
      baslik: "Bu seferki üreticiyi seç (isteğe bağlı):",
      seciliId: s.ureticiId,
      bekleyenOp: s.bekleyenOp,
      idOnek: "yk-uretici",
      onSec: (u) => {
        s.ureticiId = u.id;
        s.ad = u.ad;
        s.koy = u.koy || "";
        s.aramaAcik = false;
        if ($("y-ad")) {
          $("y-ad").value = u.ad;
          kp.yardim.yeniUreticiSec?.(u);
        }
        yeniFormEslesmeGuncelle();
      },
      onIptal: () => {
        s.ureticiId = null;
        s.ad = "";
        s.koy = "";
        s.aramaAcik = false;
        if ($("y-ad")) {
          $("y-ad").value = "";
          kp.yardim.yeniUreticiTemizle?.();
        }
        yeniFormEslesmeGuncelle();
      },
    }));
  }
}

function yeniFormKantarKur() {
  const yeniForm = $("yeni-form");
  if (!yeniForm || kp.yeniKutu) {
    return;
  }
  const ayarlar = yeniForm.querySelector(".ayarlar");
  const kgKutu = $("y-kg") ? $("y-kg").parentElement : null;
  if (!ayarlar || !kgKutu) {
    return;
  }
  const kutu = el("div", "ayarlar panel-kantar-yeni gizli");
  kutu.id = "yk-kutu";
  // YD17.1 (K5): Brüt / dara alanları yalnız "Araçla tartılacak" seçilince açılır; aksi hâlde düz kilo girilir.
  const secim = el("label", "secim-satir panel-kantar-secim");
  const aracli = el("input");
  aracli.type = "checkbox";
  aracli.id = "yk-aracli";
  secim.append(aracli, document.createTextNode("Araçla tartılacak (brüt / dara)"));
  const alanlar = el("div", "panel-kantar-yeni-alanlar gizli");
  alanlar.id = "yk-alanlar";
  const plaka = alanKutusu("Plaka", "yk-plaka");
  plaka.g.maxLength = 20;
  plaka.g.placeholder = "örn. 45 ABC 123";
  const eslesmeKutu = el("div", "panel-kantar-eslesme gizli");
  eslesmeKutu.id = "yk-eslesme";
  eslesmeKutu.setAttribute("aria-live", "polite");
  const brut = alanKutusu("Brüt kilo (kantar)", "yk-brut", "text", "decimal");
  const tahmini = alanKutusu("Boş araç kilosu (yaklaşık, boş olabilir)", "yk-tahmini-dara", "text", "decimal");
  const dara = alanKutusu("Dara kilo (boşsa sonra girilir)", "yk-dara", "text", "decimal");
  const canli = el("p", "not panel-kantar-canli", canliDurumMetni());
  canli.id = "yk-canli";
  const hataEl = el("p", "hata panel-kantar-hata gizli", "");
  hataEl.id = "yk-hata";
  hataEl.setAttribute("role", "alert");
  const dugmeler = el("div", "dugmeler");
  if (serialSupported()) {
    const bAl = dugme("Brütü kantardan al", "kucuk", () => {
      const ok = kararliKantarOkumasi(kp.baglantiDurum, kp.sonOkuma);
      if (ok.hata) {
        sesCal("uyari");
        mesaj(ok.hata, "uyari");
        return;
      }
      brut.g.value = girisMetni(ok.kg);
      kp.tartimKaynak = "KANTAR";
      yeniFormNetGuncelle();
    });
    const dAl = dugme("Darayı kantardan al", "kucuk", () => {
      const ok = kararliKantarOkumasi(kp.baglantiDurum, kp.sonOkuma);
      if (ok.hata) {
        sesCal("uyari");
        mesaj(ok.hata, "uyari");
        return;
      }
      dara.g.value = girisMetni(ok.kg);
      kp.tartimKaynak = "KANTAR";
      yeniFormNetGuncelle();
    });
    const baglan = dugme("Kantara bağlan", "kucuk", baglanTikla);
    dugmeler.append(baglan, bAl, dAl);
  }
  const guncelle = () => {
    kp.tartimKaynak = "ELLE";
    yeniFormNetGuncelle();
  };
  aracli.addEventListener("change", () => {
    alanlar.classList.toggle("gizli", !aracli.checked);
    if (!aracli.checked) {
      plaka.g.value = "";
      brut.g.value = "";
      tahmini.g.value = "";
      dara.g.value = "";
      hataEl.textContent = "";
      hataEl.classList.add("gizli");
      eslesmeKutu.textContent = "";
      eslesmeKutu.classList.add("gizli");
      kp.yeniFormSecim = bosYeniFormSecimi();
      kp.tartimKaynak = "ELLE";
    } else {
      plaka.g.focus();
    }
  });
  plaka.g.addEventListener("input", () => yeniFormEslesmeGuncelle());
  brut.g.addEventListener("input", guncelle);
  dara.g.addEventListener("input", guncelle);
  tahmini.g.addEventListener("input", guncelle);
  $("y-kg").addEventListener("input", () => {
    kp.tartimKaynak = "ELLE";
  });
  if ($("y-ad")) {
    $("y-ad").addEventListener("input", () => {
      if (kp.yeniFormSecim.ureticiId && $("y-ad").value.trim() !== kp.yeniFormSecim.ad) {
        kp.yeniFormSecim.ureticiId = null;
      }
    });
  }
  alanlar.append(plaka.sar, eslesmeKutu, brut.sar, tahmini.sar, dara.sar, hataEl, canli, dugmeler);
  kutu.append(secim, alanlar);
  kgKutu.after(kutu);
  kp.yeniKutu = kutu;
  kp.yeniEleman = { aracli, alanlar, plaka: plaka.g, eslesme: eslesmeKutu, brut: brut.g, tahmini: tahmini.g, dara: dara.g, hata: hataEl };
}

function yeniFormNetGuncelle() {
  if (!kp.yeniEleman || !kantarAcikMi()) {
    return;
  }
  const hataEl = kp.yeniEleman.hata;
  const b = kp.yeniEleman.brut.value.trim();
  if (!b) {
    if (hataEl) {
      hataEl.textContent = "";
      hataEl.classList.add("gizli");
    }
    return;
  }
  const sonuc = netKiloHesapla({
    brut: b,
    dara: kp.yeniEleman.dara.value.trim(),
    tahminiDara: kp.yeniEleman.tahmini.value.trim(),
  });
  if (sonuc.hata) {
    if (hataEl) {
      hataEl.textContent = sonuc.hata;
      hataEl.classList.remove("gizli");
    }
    return;
  }
  if (hataEl) {
    hataEl.textContent = "";
    hataEl.classList.add("gizli");
  }
  if ($("y-kg")) {
    $("y-kg").value = girisMetni(sonuc.kg);
  }
}

export function kantarSeciminiBirak(id) {
  if (kp.yeniFormSecim.ureticiId !== id) {
    kp.yeniFormSecim.ureticiId = null;
  }
}

export function kantarHataAlani(metin) {
  const alan = kp.yeniEleman;
  if (!alan?.aracli.checked) return null;
  if (/plaka/i.test(metin)) return alan.plaka;
  if (/Boş araç/.test(metin)) return alan.tahmini;
  if (/dara/i.test(metin)) return alan.dara;
  if (/brüt/i.test(metin)) return alan.brut;
  return null;
}

export function kantarFormOku() {
  if (!kantarAcikMi() || !kp.yeniEleman || !kp.yeniEleman.aracli || !kp.yeniEleman.aracli.checked) {
    return {};
  }
  return {
    plaka: kp.yeniEleman.plaka.value,
    brutKg: kp.yeniEleman.brut.value,
    tahminiDara: kp.yeniEleman.tahmini.value,
    daraKg: kp.yeniEleman.dara.value,
    tartimKaynak: kp.tartimKaynak,
    plakaAnahtar: plakaAnahtari(),
    ureticiId: kp.yeniFormSecim.ureticiId,
  };
}

export function kantarFormSifirla() {
  if (!kp.yeniEleman) {
    return;
  }
  if (kp.yeniEleman.aracli) {
    kp.yeniEleman.aracli.checked = false;
  }
  if (kp.yeniEleman.alanlar) {
    kp.yeniEleman.alanlar.classList.add("gizli");
  }
  kp.yeniEleman.plaka.value = "";
  kp.yeniEleman.brut.value = "";
  kp.yeniEleman.tahmini.value = "";
  kp.yeniEleman.dara.value = "";
  if (kp.yeniEleman.hata) {
    kp.yeniEleman.hata.textContent = "";
    kp.yeniEleman.hata.classList.add("gizli");
  }
  if (kp.yeniEleman.eslesme) {
    kp.yeniEleman.eslesme.textContent = "";
    kp.yeniEleman.eslesme.classList.add("gizli");
  }
  kp.yeniFormSecim = bosYeniFormSecimi();
  kp.tartimKaynak = "ELLE";
}

/** Kantar açık ve "Araçla tartılacak" seçiliyse plaka kutusunu odaklar; yoksa false (odak #y-ad'a gider). */
export function kantarFormOdakla() {
  if (!kantarAcikMi() || !kp.yeniEleman || !kp.yeniEleman.aracli || !kp.yeniEleman.aracli.checked || !kp.yeniEleman.plaka) {
    return false;
  }
  kp.yeniEleman.plaka.focus();
  return true;
}

// ---------------------------------------------------------------- plaka çözme & fiş / tablo

export async function plakaOf(s) {
  if (!s || !s.plaka_sifreli || !plakaAnahtari()) {
    return "";
  }
  if (!kp.plakalar.has(s.plaka_sifreli)) {
    kp.plakalar.set(s.plaka_sifreli, await plakaCoz(plakaAnahtari(), kisaAd(), s.plaka_sifreli));
  }
  return kp.plakalar.get(s.plaka_sifreli) || "";
}

/** Bellek içi önbellekten çözülmüş plakayı senkron döndürür (arama ve uyarılar için). */
export function kantarPlakasi(s) {
  if (!s) {
    return "";
  }
  if (s.plaka) {
    return String(s.plaka);
  }
  if (s.plaka_sifreli && kp.plakalar.has(s.plaka_sifreli)) {
    return kp.plakalar.get(s.plaka_sifreli) || "";
  }
  return "";
}

export function kantarFisEkBilgi(s) {
  if (!s) {
    return {};
  }
  const brut = s.brutKg !== undefined ? s.brutKg : s.brut_kg;
  const ara = s.araKg !== undefined ? s.araKg : s.ara_kg;
  const dara = s.daraKg !== undefined ? s.daraKg : s.dara_kg;
  let plaka = s.plaka || "";
  if (!plaka && s.plaka_sifreli && kp.plakalar.has(s.plaka_sifreli)) {
    plaka = kp.plakalar.get(s.plaka_sifreli) || "";
  }
  return { brutKg: brut ?? null, araKg: ara ?? null, daraKg: dara ?? null, plaka };
}

/** Tablodaki Tartım hücresine brüt/dara ve (çözülmüşse) plaka alt satırı ekler. */
export function kantarSatirBilgisi(s, td) {
  if (!s || !td) {
    return;
  }
  const parcalar = [];
  if (s.brut_kg !== null && s.brut_kg !== undefined) {
    if (s.dara_kg !== null && s.dara_kg !== undefined) {
      parcalar.push("brüt " + sayiMetin(s.brut_kg) + " · dara " + sayiMetin(s.dara_kg));
    } else if (s.ara_kg !== null && s.ara_kg !== undefined) {
      parcalar.push("brüt " + sayiMetin(s.brut_kg) + " · ara " + sayiMetin(s.ara_kg) + " · dara bekleniyor");
    } else {
      parcalar.push("brüt " + sayiMetin(s.brut_kg) + " · dara bekleniyor");
    }
  }
  const plaka = s.plaka_sifreli ? kp.plakalar.get(s.plaka_sifreli) : "";
  if (plaka) {
    parcalar.push(plaka);
  }
  if (!parcalar.length) {
    return;
  }
  td.append(el("div", "not panel-kantar-alt", parcalar.join(" · ")));
}

/** T8-gorsel.png referansı: Teslim ve tahsilat kartında Zeytin (net) altında brüt · dara gösterimi. */
export function kantarTeslimOzeti(izgara, s) {
  if (!izgara || !s || s.brut_kg === null || s.brut_kg === undefined) {
    return;
  }
  const ilk = izgara.querySelector(".panel-kasa-sayi");
  if (!ilk) {
    return;
  }
  const baslik = ilk.querySelector(".panel-kasa-sayi-ad");
  const alt = ilk.querySelector(".panel-kasa-sayi-alt");
  if (baslik) {
    baslik.textContent = "Zeytin (net)";
  }
  const metin = s.dara_kg !== null && s.dara_kg !== undefined
    ? "brüt " + sayiMetin(s.brut_kg) + " · dara " + sayiMetin(s.dara_kg)
    : "brüt " + sayiMetin(s.brut_kg) + " · dara bekleniyor";
  if (alt) {
    alt.textContent = metin;
  } else {
    ilk.append(el("span", "panel-kasa-sayi-alt", metin));
  }
}

async function plakaHafizasiniArkaPlandaGuncelle(ureticiId, plaka, daraKg) {
  if (!ureticiId || !plaka) {
    return;
  }
  const r = await ureticiPlakaGuncelle(ureticiId, plaka, daraKg, Date.now());
  if (r && r.hata) {
    mesaj("Net kilo kesinleşti; plaka hafızası güncellenemedi (" + r.hata + ").", "uyari");
  }
}

/** #yeni-form üzerinden dara ile tek seferde kesin kayıt yapıldığında üretici plaka/dara hafızasını günceller. */
export function kantarPlakaHafizaKaydet(ureticiId, plaka, daraKg) {
  return plakaHafizasiniArkaPlandaGuncelle(ureticiId, plakaBicimle(plaka), daraKg);
}

// ---------------------------------------------------------------- satır içi 2. tartım (dara / ara)

export function kantarSatirFormuAcikMi(id) {
  return tartimAcikMi() && kp.satirFormId === id;
}

export function kantarSatirFormuVarMi() {
  return tartimAcikMi() && kp.satirFormId !== null;
}

export function kantarSatirFormuKapat() {
  if (kp.satirFormId === null) {
    return false;
  }
  kp.satirFormId = null;
  if (kp.yardim && kp.yardim.ciz) {
    kp.yardim.ciz(true);
  }
  return true;
}

export function kantarSatirDugmesi(s) {
  if (!tartimAcikMi() || !s || s.durum === "iptal" || s.teslim) {
    return null;
  }
  if (s.brut_kg === null || s.brut_kg === undefined || (s.dara_kg !== null && s.dara_kg !== undefined)) {
    return null;
  }
  return dugme("Dara gir", "ana kucuk", () => {
    kp.satirFormId = s.id;
    kp.satirFormTur = "tartim";
    if (kp.yardim && kp.yardim.ciz) {
      kp.yardim.ciz(true);
    }
  });
}

export function kantarSatirFormuGetir(s) {
  const form = el("form", "duzenle-form");
  const baslik = el("span", "not", "Brüt " + kg(s.brut_kg));
  const dara = el("input");
  dara.inputMode = "decimal";
  dara.placeholder = "Dara kg";
  dara.setAttribute("aria-label", "Dara kilosu, kod " + s.kod);
  const uyari = el("span", "hata panel-kantar-hata gizli", "");
  uyari.setAttribute("role", "alert");
  let daraKaynak = "ELLE";
  const daraDenetle = () => {
    const val = girisSayisi(dara.value);
    if (val !== null && (!Number.isFinite(val) || val < 0 || val >= Number(s.brut_kg))) {
      uyari.textContent = "Dara 0 ile brüt kilo (" + s.brut_kg + " kg) arasında olmalı.";
      uyari.classList.remove("gizli");
      return false;
    }
    uyari.textContent = "";
    uyari.classList.add("gizli");
    return true;
  };
  dara.addEventListener("input", () => {
    daraKaynak = "ELLE";
    daraDenetle();
  });
  const kaydet = el("button", "ana kucuk", "Neti kesinleştir");
  kaydet.type = "submit";
  const vazgec = dugme("Vazgeç", "kucuk", () => {
    kp.satirFormId = null;
    if (kp.yardim && kp.yardim.ciz) {
      kp.yardim.ciz(true);
    }
  });
  form.append(baslik, dara);
  if (serialSupported()) {
    form.append(dugme("Kantardan al", "kucuk", () => {
      const ok = kararliKantarOkumasi(kp.baglantiDurum, kp.sonOkuma);
      if (ok.hata) {
        sesCal("uyari");
        mesaj(ok.hata, "uyari");
        return;
      }
      dara.value = girisMetni(ok.kg);
      daraKaynak = "KANTAR";
      daraDenetle();
    }));
  }
  form.append(kaydet, vazgec, uyari);
  let gonderiliyor = false;
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (gonderiliyor) {
      return;
    }
    const d = girisSayisi(dara.value);
    if (d === null || !Number.isFinite(d) || d < 0 || d >= Number(s.brut_kg)) {
      daraDenetle();
      sesCal("uyari");
      mesaj("Dara 0 ile brüt kilo (" + s.brut_kg + " kg) arasında olmalı.", "hata");
      return;
    }
    const eskiMetin = kaydet.textContent;
    gonderiliyor = true;
    kaydet.disabled = true;
    kaydet.textContent = "Kaydediliyor…";
    try {
      const r = await api("/api/yaghane/sira/" + s.id + "/tartim", "POST", {
        op_id: islemKimligi(),
        beklenen_brut_kg: s.brut_kg,
        dara_kg: d,
        tartim_kaynak: daraKaynak,
      }).catch(() => null);
      if (!r || r.status !== 200) {
        sesCal("uyari");
        mesaj((r && r.body && r.body.mesaj) || "Tartım kaydedilemedi.", "hata");
        return;
      }
      kp.satirFormId = null;
      sesCal("onay");
      mesaj("Net kilo kesinleşti: " + kg(r.body.kg));
      await plakaHafizasiniArkaPlandaGuncelle(s.uretici_id, kantarPlakasi(s), d);
      if (kp.yardim && kp.yardim.yukle) {
        await kp.yardim.yukle();
      }
    } finally {
      gonderiliyor = false;
      kaydet.disabled = false;
      kaydet.textContent = eskiMetin;
    }
  });
  setTimeout(() => dara.focus(), 0);
  return form;
}

// ---------------------------------------------------------------- Ayarlar kartı

function ayarKartiIcerigi(kap) {
  if (!kap) {
    return;
  }
  const acik = kantarAcikMi();
  kap.textContent = "";
  const h = el("h2", null, "Kantar tartımı (deneme)");
  h.id = "kantar-ayar-baslik";
  kap.append(h);
  kap.append(el("p", "not", "Açınca plakalı hızlı kantar istasyonu, brüt/ara/dara tartımı ve üretici plaka/dara hafızası açılır. Plaka ve dara geçmişi fabrika anahtarıyla şifreli gider. Kapalıyken bugünkü elle kilo girişi aynen kalır."));
  const dugmeMetni = acik ? "Kantar tartımı: açık (kapat)" : "Kantar tartımı: kapalı (aç)";
  const anahtar = dugme(dugmeMetni, acik ? "" : "ana", async () => {
    const r = await api("/api/yaghane/ayar", "PUT", { kantar_acik: acik ? 0 : 1 }).catch(() => null);
    if (!r || r.status !== 200) {
      mesaj((r && r.body && r.body.mesaj) || "İnternet yok; kantar ayarı değişmedi.", "hata");
      return;
    }
    mesaj(acik ? "Kantar tartımı kapatıldı." : "Kantar tartımı açıldı.");
    if (kp.yardim && kp.yardim.yukle) {
      await kp.yardim.yukle();
    }
  });
  anahtar.id = "kantar-ayar-dugme";
  anahtar.setAttribute("aria-pressed", acik ? "true" : "false");
  const kutu = el("div", "dugmeler");
  kutu.append(anahtar);
  kap.append(kutu);
}

export function kantarAyarKabi() {
  const kap = el("section", "kart");
  kap.id = "kantar-ayar-kart";
  kp.ayarKap = kap;
  return kap;
}

// ---------------------------------------------------------------- #kantar sayfası (çift sütunlu istasyon)

export function kantarSayfaKabi() {
  const kap = el("div", "panel-kantar");
  kap.id = "kantar-sayfa-kap";
  kp.sayfaKap = kap;
  return kap;
}

/** #kantar sayfasında F2 veya dış tetikleme ile 1. Tartım plaka kutusunu odaklar. */
export function kantarYeniOdakla() {
  const plaka = $("kantar-plaka");
  if (!plaka) {
    return false;
  }
  plaka.focus();
  if (typeof plaka.select === "function") {
    plaka.select();
  }
  return true;
}

function secenekEkle(select, liste, secili, etiketFn = (x) => String(x)) {
  for (const x of liste) {
    const o = el("option", null, etiketFn(x));
    o.value = String(x);
    o.selected = String(x) === String(secili);
    select.append(o);
  }
}

function seriAyarFormu() {
  okuyucuyuHazirla();
  const detay = el("details", "panel-kantar-ayar");
  detay.append(el("summary", null, "Seri kablo ve gösterge ayarları"));
  const form = el("form", "panel-kasa-dortlu");
  form.noValidate = true;
  const secim = (etiket, id, liste, deger, fn) => {
    const d = el("div", "panel-kasa-alan");
    const l = el("label", null, etiket);
    l.htmlFor = id;
    const s = el("select");
    s.id = id;
    secenekEkle(s, liste, deger, fn);
    d.append(l, s);
    return { d, s };
  };
  const baud = secim("Baud hızı", "ka-baud", BAUD_SECENEKLERI, kp.ayar.baudRate);
  const veriBit = secim("Veri biti", "ka-databits", VERI_BIT_SECENEKLERI, kp.ayar.dataBits);
  const durBit = secim("Dur biti", "ka-stopbits", DUR_BIT_SECENEKLERI, kp.ayar.stopBits);
  const eslik = secim("Eşlik", "ka-parity", ESLIK_SECENEKLERI, kp.ayar.parity, (x) => ({ none: "Yok", even: "Çift", odd: "Tek" }[x]));
  const ayrac = secim("Satır ayraç", "ka-ayrac", AYRAC_SECENEKLERI, kp.ayar.ayrac, (x) => ({ auto: "Otomatik (CR/LF)", crlf: "CRLF", cr: "CR", lf: "LF" }[x]));

  const esik = el("div", "panel-kasa-alan");
  const lEsik = el("label", null, "Kararlı okuma eşiği (N kez)");
  lEsik.htmlFor = "ka-esik";
  const gEsik = el("input");
  gEsik.id = "ka-esik";
  gEsik.inputMode = "numeric";
  gEsik.value = String(kp.ayar.kararliEsik);
  esik.append(lEsik, gEsik);

  const regex = el("div", "panel-kasa-alan");
  const lRegex = el("label", null, "Özel regex (boş = otomatik)");
  lRegex.htmlFor = "ka-regex";
  const gRegex = el("input");
  gRegex.id = "ka-regex";
  gRegex.placeholder = "örn. ST,([0-9.]+)";
  gRegex.value = kp.ayar.regex || "";
  regex.append(lRegex, gRegex);

  const kaydet = el("button", "ana", "Kantar ayarını kaydet");
  kaydet.type = "submit";
  const btnKutu = el("div", "dugmeler");
  btnKutu.append(kaydet);
  form.append(baud.d, veriBit.d, durBit.d, eslik.d, ayrac.d, esik, regex, btnKutu);
  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    const sonuc = kantarAyarKaydet(depoOku(), {
      baudRate: Number(baud.s.value),
      dataBits: Number(veriBit.s.value),
      stopBits: Number(durBit.s.value),
      parity: eslik.s.value,
      ayrac: ayrac.s.value,
      kararliEsik: Number(gEsik.value),
      regex: gRegex.value,
    });
    if (sonuc.hata) {
      mesaj(sonuc.hata, "hata");
      return;
    }
    kp.ayar = sonuc.ayar;
    okuyucuyuHazirla().ayarUygula(kp.ayar);
    mesaj("Kantar bağlantı ayarları kaydedildi.");
  });
  detay.append(form);
  return detay;
}

function kantarSayfasiKorumaliMi(kap) {
  if (!kap) {
    return false;
  }
  const odak = typeof document !== "undefined" ? document.activeElement : null;
  if (odak && kap.contains(odak)) {
    const et = odak.tagName;
    if (et === "INPUT" || et === "SELECT" || et === "TEXTAREA") {
      return true;
    }
  }
  if (kp.giris.plaka.trim() || kp.giris.brut.trim() || kp.giris.aramaAcik || kp.giris.yeniUreticiAcik || kp.acikAra.trim()) {
    return true;
  }
  if (typeof kap.querySelector === "function" && kap.querySelector("details[open]")) {
    return true;
  }
  if (typeof kap.querySelectorAll === "function") {
    for (const g of kap.querySelectorAll(".panel-kantar-acik-kart input")) {
      if (String(g.value || "").trim() !== "") {
        return true;
      }
    }
  }
  return false;
}

function onayBandiKarti() {
  const o = kp.sonOnay;
  if (!o) {
    return null;
  }
  const bant = el("section", "kart panel-kantar-onay");
  bant.id = "kantar-onay-bant";
  bant.setAttribute("role", "status");
  bant.setAttribute("aria-live", "assertive");
  const plakaMetin = o.plaka || ("SIRA " + (o.siraNo || "–"));
  const baslik = o.tur === "giris"
    ? "✓ " + plakaMetin + " · BRÜT " + sayiMetin(o.brutKg) + " kg KAYDEDİLDİ — DEVAM EDEBİLİR"
    : "✓ " + plakaMetin + " · NET " + sayiMetin(o.netKg) + " kg KESİNLEŞTİ";
  const altParcalar = [];
  if (o.tur === "giris") {
    altParcalar.push("Sıra " + (o.siraNo || "–") + " · Kod " + o.kod);
    if (o.ad) {
      altParcalar.push(o.ad);
    }
    if (o.tahminiDara !== null && o.tahminiDara !== undefined) {
      altParcalar.push("Boş araç kilosu (yaklaşık) " + sayiMetin(o.tahminiDara) + " kg");
    }
  } else {
    altParcalar.push("Brüt " + sayiMetin(o.brutKg) + " − Dara " + sayiMetin(o.daraKg) + " = Net " + sayiMetin(o.netKg) + " kg");
    if (o.ad) {
      altParcalar.push(o.ad);
    }
    altParcalar.push("Sıra " + (o.siraNo || "–") + " · Kod " + o.kod);
  }
  const ust = el("div", "panel-kantar-onay-metin");
  ust.append(el("strong", "panel-kantar-onay-baslik", baslik), el("p", "panel-kantar-onay-alt", altParcalar.join(" · ")));
  const dugmeler = el("div", "dugmeler panel-kantar-onay-dugmeler");
  if (o.tur === "giris") {
    dugmeler.append(dugme("Giriş fişi yazdır", "ana kucuk", () => {
      const link = o.token ? listeliLink(window.location.origin + "/s/" + o.token, listeHamAnahtar()) : "";
      kantarGirisFisiYazdir({
        fabrika: fabrikaAdi(),
        kisaAd: kisaAd(),
        siraNo: o.siraNo,
        kod: o.kod,
        plaka: o.plaka,
        ad: o.ad,
        koy: o.koy || "",
        brutKg: o.brutKg,
        tahminiDara: o.tahminiDara,
        kg: o.netKg,
        tartimKaynak: o.tartimKaynak || "",
        zaman: o.zaman,
        link,
      });
    }));
    if (kp.yardim && kp.yardim.qrGoster && o.token) {
      dugmeler.append(dugme("QR göster", "kucuk", () => kp.yardim.qrGoster({
        siraNo: o.siraNo,
        kod: o.kod,
        kap: o.kap,
        kasa: o.kasa,
        kg: o.netKg,
        zaman: o.zaman,
        ad: o.ad,
        token: o.token,
        brutKg: o.brutKg,
        plaka: o.plaka,
      })));
    }
  } else {
    dugmeler.append(dugme("Kantar fişi yazdır", "ana kucuk", () => {
      kantarCikisFisiYazdir({
        fabrika: fabrikaAdi(),
        kisaAd: kisaAd(),
        siraNo: o.siraNo,
        kod: o.kod,
        plaka: o.plaka,
        ad: o.ad,
        koy: o.koy || "",
        girisZaman: o.girisZaman || null,
        cikisZaman: o.zaman,
        brutKg: o.brutKg,
        araKg: o.araKg,
        daraKg: o.daraKg,
        kg: o.netKg,
        kap: o.kap,
        kasa: o.kasa,
        tartimKaynak: o.tartimKaynak || "",
      });
    }));
  }
  const kapat = dugme("✕", "kucuk", () => {
    kp.sonOnay = null;
    kantarSayfasiCiz(true);
  });
  kapat.setAttribute("aria-label", "Onay bandını kapat");
  dugmeler.append(kapat);
  bant.append(ust, dugmeler);
  return bant;
}

function girisEslesmeKutusuGuncelle(eslesmeKap, tahminiInput, adInput, kaydetDugme, netOnizleme, hataEl) {
  const g = kp.giris;
  const anahtar = plakaAnahtar(g.plaka);
  const eslesme = plakaEslesmeBul(kp.indeks, g.plaka);

  if (anahtar !== g.sonAnahtar) {
    g.sonAnahtar = anahtar;
    g.degistirildi = false;
    g.aramaAcik = false;
    g.yeniUreticiAcik = false;
    if (eslesme.durum === "tek" && eslesme.uretici) {
      g.ureticiId = eslesme.uretici.id;
      g.ad = eslesme.uretici.ad;
      g.koy = eslesme.uretici.koy || "";
      g.sonDaraKg = eslesme.sonDaraKg;
      g.tahminiDara = eslesme.sonDaraKg !== null ? girisMetni(eslesme.sonDaraKg) : "";
    } else if (eslesme.durum === "coklu" || eslesme.durum === "dara") {
      g.ureticiId = null;
      g.ad = "";
      g.koy = "";
      g.sonDaraKg = eslesme.sonDaraKg;
      g.tahminiDara = eslesme.sonDaraKg !== null ? girisMetni(eslesme.sonDaraKg) : "";
    } else {
      g.ureticiId = null;
      g.ad = "";
      g.koy = "";
      g.sonDaraKg = null;
      g.tahminiDara = "";
    }
    if (tahminiInput) {
      tahminiInput.value = g.tahminiDara;
    }
    if (adInput) {
      adInput.value = g.ad;
    }
  }

  girisNetOnizlemeGuncelle(netOnizleme, hataEl);

  if (!eslesmeKap) {
    return eslesme;
  }
  eslesmeKap.textContent = "";
  const icerde = girisIcerdekiArac(eslesme);
  if (kaydetDugme) {
    kaydetDugme.disabled = g.gonderiliyor || Boolean(icerde);
  }

  // YD21 (A2): araç zaten içerideyse (sırada dara bekliyor ya da kabulde isim bekliyor) ikinci kayıt açılmaz.
  if (icerde) {
    eslesmeKap.className = "panel-kantar-eslesme acik";
    icerdeKutusuDoldur(eslesmeKap, icerde);
    return eslesme;
  }

  if (eslesme.durum === "bos") {
    eslesmeKap.className = "panel-kantar-eslesme gizli";
    return eslesme;
  }
  eslesmeKap.className = "panel-kantar-eslesme " + eslesme.durum;


  if (eslesme.durum === "tek" && eslesme.uretici && !g.degistirildi) {
    const bilgi = ureticiEtiketi(eslesme.uretici) + (eslesme.sonDaraKg !== null ? " · Son dara: " + kg(eslesme.sonDaraKg) : "");
    eslesmeKap.append(el("strong", null, bilgi));
    const degistir = dugme("Başka üretici / Değiştir", "kucuk", () => {
      const yeni = baskaUreticiSecimi({ sonDaraKg: eslesme.sonDaraKg });
      g.ureticiId = yeni.ureticiId;
      g.ad = yeni.ad;
      g.koy = yeni.koy;
      g.sonDaraKg = yeni.sonDaraKg;
      g.degistirildi = yeni.degistirildi;
      g.aramaAcik = true;
      if (adInput) {
        adInput.value = "";
      }
      girisEslesmeKutusuGuncelle(eslesmeKap, tahminiInput, adInput, kaydetDugme, netOnizleme, hataEl);
    });
    degistir.id = "kantar-baska-uretici";
    eslesmeKap.append(degistir);
    return eslesme;
  }

  if (eslesme.durum === "coklu") {
    const baslik = "Ortak araç · " + eslesme.ureticiler.length + " üreticide kayıtlı"
      + (eslesme.sonDaraKg !== null ? " · Son dara: " + kg(eslesme.sonDaraKg) : "");
    eslesmeKap.append(el("strong", null, baslik));
    const cipler = el("div", "panel-kantar-cipler");
    for (const u of eslesme.ureticiler) {
      const b = dugme(ureticiEtiketi(u), "kucuk panel-kantar-cip", () => {
        g.ureticiId = u.id;
        g.ad = u.ad;
        g.koy = u.koy || "";
        g.aramaAcik = false;
        if (adInput) {
          adInput.value = u.ad;
        }
        if (u.sonDaraKg !== null) {
          g.sonDaraKg = u.sonDaraKg;
          g.tahminiDara = girisMetni(u.sonDaraKg);
          if (tahminiInput) {
            tahminiInput.value = g.tahminiDara;
          }
        }
        girisEslesmeKutusuGuncelle(eslesmeKap, tahminiInput, adInput, kaydetDugme, netOnizleme, hataEl);
      });
      b.setAttribute("aria-pressed", Number(g.ureticiId) === Number(u.id) ? "true" : "false");
      cipler.append(b);
    }
    cipler.append(dugme("+ Başka / yeni üretici", "kucuk", () => {
      const yeni = baskaUreticiSecimi({ sonDaraKg: eslesme.sonDaraKg });
      g.ureticiId = yeni.ureticiId;
      g.ad = yeni.ad;
      g.koy = yeni.koy;
      g.sonDaraKg = yeni.sonDaraKg;
      g.degistirildi = true;
      g.aramaAcik = true;
      if (adInput) {
        adInput.value = "";
      }
      girisEslesmeKutusuGuncelle(eslesmeKap, tahminiInput, adInput, kaydetDugme, netOnizleme, hataEl);
    }));
    cipler.append(dugme("İsimsiz devam", "kucuk", () => {
      g.ureticiId = null;
      g.ad = "";
      g.koy = "";
      g.aramaAcik = false;
      if (adInput) {
        adInput.value = "";
      }
      girisEslesmeKutusuGuncelle(eslesmeKap, tahminiInput, adInput, kaydetDugme, netOnizleme, hataEl);
    }));
    eslesmeKap.append(cipler);
  } else if (g.degistirildi) {
    const seciliMetin = g.ureticiId && g.ad
      ? "Seçili üretici: " + g.ad + (g.koy ? " (" + g.koy + ")" : "")
      : "Önceki üretici temizlendi; yeni üretici seç ya da isimsiz devam et.";
    eslesmeKap.append(el("strong", null, seciliMetin + (g.sonDaraKg !== null ? " · Son dara: " + kg(g.sonDaraKg) : "")));
    if (!g.aramaAcik) {
      eslesmeKap.append(dugme("Üretici değiştir", "kucuk", () => {
        g.aramaAcik = true;
        girisEslesmeKutusuGuncelle(eslesmeKap, tahminiInput, adInput, kaydetDugme, netOnizleme, hataEl);
      }));
    }
  } else if (eslesme.durum === "dara") {
    eslesmeKap.append(el("strong", null, "Önceki dara biliniyor: " + kg(eslesme.sonDaraKg)));
    if (!g.aramaAcik) {
      eslesmeKap.append(dugme("Üretici seç / ekle", "kucuk", () => {
        g.aramaAcik = true;
        girisEslesmeKutusuGuncelle(eslesmeKap, tahminiInput, adInput, kaydetDugme, netOnizleme, hataEl);
      }));
    }
  } else {
    if (g.ureticiId && g.ad) {
      eslesmeKap.append(el("strong", null, "Seçili üretici: " + g.ad + (g.koy ? " (" + g.koy + ")" : "")));
    } else {
      eslesmeKap.append(el("span", "not", "Yeni plaka — ad/kasa girmeden yalnız brüt ile açabilirsiniz."));
    }
    if (eslesme.oneriler && eslesme.oneriler.length) {
      const cipler = el("div", "panel-kantar-cipler");
      for (const o of eslesme.oneriler) {
        const metin = o.plaka + (o.ilkUretici ? " · " + o.ilkUretici.ad : "");
        cipler.append(dugme(metin, "kucuk panel-kantar-cip", () => {
          g.plaka = o.plaka;
          const pInput = $("kantar-plaka");
          if (pInput) {
            pInput.value = o.plaka;
          }
          girisEslesmeKutusuGuncelle(eslesmeKap, tahminiInput, adInput, kaydetDugme, netOnizleme, hataEl);
        }));
      }
      eslesmeKap.append(cipler);
    }
    if (!g.aramaAcik && veriAnahtariVarMi()) {
      eslesmeKap.append(dugme("Üretici seç / ekle", "kucuk", () => {
        g.aramaAcik = true;
        girisEslesmeKutusuGuncelle(eslesmeKap, tahminiInput, adInput, kaydetDugme, netOnizleme, hataEl);
      }));
    }
  }

  if (g.aramaAcik) {
    eslesmeKap.append(ureticiSeciciKutusu({
      baslik: "Bu tartımın üreticisini seç (isteğe bağlı):",
      seciliId: g.ureticiId,
      bekleyenOp: g.bekleyenOp,
      idOnek: "kantar-giris-u",
      onSec: (u) => {
        g.ureticiId = u.id;
        g.ad = u.ad;
        g.koy = u.koy || "";
        g.aramaAcik = false;
        if (adInput) {
          adInput.value = u.ad;
        }
        girisEslesmeKutusuGuncelle(eslesmeKap, tahminiInput, adInput, kaydetDugme, netOnizleme, hataEl);
      },
      onIptal: () => {
        g.ureticiId = null;
        g.ad = "";
        g.koy = "";
        g.aramaAcik = false;
        if (adInput) {
          adInput.value = "";
        }
        girisEslesmeKutusuGuncelle(eslesmeKap, tahminiInput, adInput, kaydetDugme, netOnizleme, hataEl);
      },
    }));
  }
  return eslesme;
}

/** YD21 (A1): plaka → içerideki kayıt (sıradaki açık tartım ya da isim bekleyen kabul); yoksa null. */
export function kantarIcerdekiArac(yazilan) {
  const veri = kp.veri || {};
  return icerdekiAracBul(yazilan, veri.sira, veri.kabuller, kantarPlakasi);
}

/** 1. Tartım formu için: ortak denetim; plaka indeksindeki açık tartım da (aynı kaynak) içeride sayılır. */
function girisIcerdekiArac(eslesme) {
  const bulunan = kantarIcerdekiArac(kp.giris.plaka);
  if (bulunan) {
    return bulunan;
  }
  if (eslesme && eslesme.durum === "acik" && eslesme.acikTartim) {
    const a = eslesme.acikTartim;
    return { kaynak: "sira", id: a.id, plaka: a.plaka, brutKg: a.brutKg, gelis: a.gelis || null };
  }
  return null;
}

/** YD21 (A2): "Bu araç zaten içeride (…)" ve "Kaydına git →" (iki giriş formunda aynı). */
export function icerdeKutusuDoldur(kap, bulunan) {
  kap.textContent = "";
  kap.append(el("strong", null, icerdeMetni(bulunan, Date.now())));
  const aciklama = bulunan.kaynak === "kabul"
    ? "Aynı araç ikinci kez açılmaz; kabuldeki kaydından devam et."
    : "Aynı araç ikinci kez açılmaz; boş çıkışta darayı açık kaydından al.";
  kap.append(el("p", "not", aciklama));
  const git = dugme("Kaydına git →", "ana kucuk", () => kantarKaydinaGit(bulunan));
  git.dataset.icerdeGit = bulunan.kaynak;
  kap.append(git);
}

/** YD21 (A2): içerideki aracın kaydını açar (Kantar sayfasında; sıra satırı ya da kabul satırı). */
export function kantarKaydinaGit(bulunan) {
  if (!bulunan) {
    return;
  }
  if (bulunan.kaynak === "kabul") {
    kp.acikAra = "";
    if (kp.kabulYardimci && kp.kabulYardimci.git) {
      kp.kabulYardimci.git(bulunan.id);
    }
    return;
  }
  kp.seciliAcikId = bulunan.id;
  kp.acikOdakBekliyor = true;
  kabulDarasiniKapat();
  kp.acikAra = "";
  if (kp.sayfa !== "kantar" && typeof window !== "undefined" && window.location) {
    window.location.hash = "#kantar";
    return;
  }
  kantarSayfasiCiz(true);
}

function girisNetOnizlemeGuncelle(netEl, hataEl) {
  const g = kp.giris;
  if (!g.brut.trim()) {
    if (netEl) {
      netEl.textContent = g.tahminiDara.trim() ? "Boş araç kilosu (yaklaşık): " + g.tahminiDara + " kg" : "";
    }
    if (hataEl) {
      hataEl.textContent = "";
      hataEl.classList.add("gizli");
    }
    return;
  }
  const sonuc = netKiloHesapla({ brut: g.brut.trim(), tahminiDara: g.tahminiDara.trim() });
  if (sonuc.hata) {
    if (netEl) {
      netEl.textContent = "";
    }
    if (hataEl) {
      hataEl.textContent = sonuc.hata;
      hataEl.classList.remove("gizli");
    }
    return;
  }
  if (hataEl) {
    hataEl.textContent = "";
    hataEl.classList.add("gizli");
  }
  if (netEl) {
    netEl.textContent = g.tahminiDara.trim()
      ? "Tahmini net zeytin: ~" + sayiMetin(sonuc.kg) + " kg (çıkışta dara ile kesinleşir)"
      : "Geçici zeytin: " + sayiMetin(sonuc.kg) + " kg (çıkışta dara düşülür)";
  }
}

/**
 * YD19 (Ç2): internetsiz kantar brütü. Kâtibin "Brütü kaydet" onayıyla kuyruğa girer; gerçek sıra numarasını bağlantı
 * gelince sunucu verir (kayıt anına göre bekleyenler arasında yerleşir). Giriş fişi "GEÇİCİ FİŞ" olarak basılır.
 */
async function cevrimdisiBrutKaydet(govdeSonuc, temizPlaka) {
  const d = depoOku();
  const g = kp.giris;
  const yedek = yedekAl(d, kp.veri);
  const govde = { ...govdeSonuc.govde };
  if (yedek) {
    govde.yedek = { kod: yedek.kod, token: yedek.token };
  }
  const ozet = "Kantar brüt · " + kg(govde.brut_kg) + (temizPlaka ? " · " + temizPlaka : "");
  let islem = null;
  try {
    islem = yeniKayitKuyruga(d, kp.veri, govde, ozet);
  } catch {
    yedekGeriKoy(d, yedek);
    sesCal("uyari");
    mesaj("Tartım bu cihazda saklanamadı (depolama dolu); kaydedilmedi.", "hata");
    return;
  }
  sesCal("onay");
  if (govdeSonuc.tel && govde.yedek && kp.yardim && kp.yardim.defter) {
    kp.yardim.defter().kaydet(govde.yedek.kod, { tel: govdeSonuc.tel });
  }
  const tahminiSayi = govde.tahmini_dara ?? null;
  const brutSayi = Number(govde.brut_kg);
  const onay = {
    tur: "giris",
    plaka: temizPlaka,
    siraNo: null,
    gecici: islem.gecici,
    kod: govde.yedek ? govde.yedek.kod : "",
    ad: String(g.ad || "").trim(),
    koy: String(g.koy || "").trim(),
    brutKg: brutSayi,
    tahminiDara: tahminiSayi,
    netKg: govde.kg ?? (tahminiSayi !== null ? brutSayi - Number(tahminiSayi) : null),
    tartimKaynak: g.tartimKaynak,
    token: govde.yedek ? govde.yedek.token : null,
    kap: govde.kap,
    kasa: govde.kasa,
    zaman: islem.zaman,
  };
  kp.sonOnay = onay;
  mesaj(
    "Çevrimdışı kaydedildi · geçici no " + islem.gecici + (govde.yedek ? " · kod " + govde.yedek.kod : "") +
      ". Gerçek sıra numarası internet gelince verilecek.",
    "uyari"
  );
  if (otoFisAcikMi()) {
    const link = onay.token ? listeliLink(window.location.origin + "/s/" + onay.token, listeHamAnahtar()) : "";
    kantarGirisFisiYazdir({
      fabrika: fabrikaAdi(),
      kisaAd: kisaAd(),
      siraNo: null,
      gecici: onay.gecici,
      kod: onay.kod,
      plaka: onay.plaka,
      ad: onay.ad,
      koy: onay.koy,
      brutKg: onay.brutKg,
      tahminiDara: onay.tahminiDara,
      kg: onay.netKg,
      tartimKaynak: onay.tartimKaynak,
      zaman: onay.zaman,
      link,
    });
  }
  kp.giris = bosGirisDurumu();
  if (kp.yardim && kp.yardim.yerelYenile) {
    await kp.yardim.yerelYenile();
  }
  kantarSayfasiCiz(true);
  kantarYeniOdakla();
}

/** YD19 (Ç2): internetsiz dara: kuyruğa girer (brüt de kuyruktaysa ona bağlı gönderilir). */
async function cevrimdisiDaraKaydet(s, govde, plaka, daraKg) {
  const d = depoOku();
  const ozet = "Kantar dara · " + kg(daraKg) + (plaka ? " · " + plaka : "") + " · " + (s.sira_no ? "sıra " + s.sira_no : s.gecici_no || "kayıt");
  try {
    bagliIslemKuyruga(d, kp.veri, s, { tur: "tartim", uc: "tartim" }, govde, ozet);
  } catch {
    sesCal("uyari");
    mesaj("Dara bu cihazda saklanamadı (depolama dolu); kaydedilmedi.", "hata");
    return;
  }
  sesCal("onay");
  const net = Math.max(0, Number(s.brut_kg) - Number(s.ara_kg ?? 0) - Number(daraKg));
  mesaj("Çevrimdışı: dara kaydedildi (net ≈ " + kg(net) + "); bağlantı gelince gönderilecek.", "uyari");
  kp.seciliAcikId = null;
  if (kp.yardim && kp.yardim.yerelYenile) {
    await kp.yardim.yerelYenile();
  }
  kantarSayfasiCiz(true);
}

/** YD21 (B6): "34.200 kg yazdın, doğru mu?" kutusu (iki giriş formunda aynı). */
export function brutOnayKutusuDoldur(kap, metin, onEvet, onHayir) {
  kap.textContent = "";
  kap.classList.remove("gizli");
  kap.append(el("strong", null, metin));
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(
    dugme("Evet, doğru · kaydet", "ana", onEvet),
    dugme("Hayır, düzelteyim", "", () => {
      kap.textContent = "";
      kap.classList.add("gizli");
      if (onHayir) {
        onHayir();
      }
    })
  );
  kap.append(dugmeler);
}

/** Formu kaydet düğmesine basılmış gibi gönderir. */
export function formuGonder(form) {
  if (typeof form.requestSubmit === "function") {
    form.requestSubmit();
    return;
  }
  form.dispatchEvent(new Event("submit", { cancelable: true }));
}

/** YD21 (B2): "Sıraya al" seçiminin formu (bugünkü 1. Tartım; alan id'leri ve /sira gövdesi aynı). */
function girisTartimKarti() {
  const g = kp.giris;
  const kart = el("div", "panel-kantar-giris");
  const form = el("form", "panel-kantar-giris-form");
  form.id = "kantar-giris-form";
  form.noValidate = true;

  const plaka = alanKutusu("Plaka", "kantar-plaka");
  plaka.g.classList.add("panel-kantar-plaka-giris");
  plaka.g.maxLength = 20;
  plaka.g.placeholder = "45 ABC 123";
  plaka.g.value = g.plaka;

  const eslesmeKap = el("div", "panel-kantar-eslesme gizli");
  eslesmeKap.id = "kantar-eslesme";
  eslesmeKap.setAttribute("aria-live", "polite");

  const brutSatir = el("div", "panel-kantar-brut-satir");
  const brut = alanKutusu("Brüt (dolu araç) · kg", "kantar-brut", "text", "decimal");
  brut.g.placeholder = "örn. 3420";
  brut.g.value = g.brut;
  brutSatir.append(brut.sar);
  if (serialSupported()) {
    const alBtn = dugme("Kantardan al", "panel-kantar-al", () => {
      const ok = kararliKantarOkumasi(kp.baglantiDurum, kp.sonOkuma);
      if (ok.hata) {
        sesCal("uyari");
        mesaj(ok.hata, "uyari");
        return;
      }
      g.brut = girisMetni(ok.kg);
      g.tartimKaynak = "KANTAR";
      brut.g.value = g.brut;
      girisNetOnizlemeGuncelle(netOnizleme, hataEl);
    });
    brutSatir.append(alBtn);
  }

  const tahmini = alanKutusu("Dara (boş araç, yaklaşık) · kg", "kantar-tahmini-dara", "text", "decimal");
  tahmini.g.placeholder = "boş olabilir";
  tahmini.g.value = g.tahminiDara;

  const netOnizleme = el("p", "not panel-kantar-tahmini-net", "");
  netOnizleme.id = "kantar-tahmini-net";
  netOnizleme.setAttribute("aria-live", "polite");

  const hataEl = el("p", "hata panel-kantar-hata gizli", "");
  hataEl.id = "kantar-giris-hata";
  hataEl.setAttribute("role", "alert");
  const brutOnayKap = el("div", "panel-kantar-brut-onay gizli");
  brutOnayKap.id = "kantar-brut-onay";
  brutOnayKap.setAttribute("role", "alert");

  const detay = el("details", "panel-kantar-detay");
  detay.append(el("summary", null, "İsteğe bağlı: İsim, telefon, kap/kasa"));
  const detayIc = el("div", "panel-kantar-detay-ic");
  const ad = alanKutusu("İsim", "kantar-ad");
  adKutusuBagla(ad.g);
  ad.g.value = g.ad;
  const tel = alanKutusu("Telefon (yalnız bu bilgisayarda)", "kantar-tel", "tel", "tel");
  tel.g.placeholder = "05xx xxx xx xx";
  tel.g.value = g.tel;
  const kapAlan = el("div", "panel-kasa-alan");
  const lKap = el("label", null, "Kap");
  lKap.htmlFor = "kantar-kap";
  const kapSec = el("select");
  kapSec.id = "kantar-kap";
  secenekEkle(kapSec, ["dokme", "kasa", "cuval"], g.kap, (x) => ({ dokme: "Dökme (varsayılan)", kasa: "Kasa", cuval: "Çuval" }[x]));
  kapAlan.append(lKap, kapSec);
  const kasaAlan = alanKutusu("Kasa / çuval sayısı", "kantar-kasa", "text", "numeric");
  kasaAlan.g.value = g.kasa;
  kasaAlan.sar.classList.toggle("gizli", g.kap === "dokme");
  kapSec.addEventListener("change", () => {
    g.kap = kapSec.value;
    kasaAlan.sar.classList.toggle("gizli", g.kap === "dokme");
  });
  kasaAlan.g.addEventListener("input", () => {
    g.kasa = kasaAlan.g.value;
  });
  ad.g.addEventListener("input", () => {
    g.ad = ad.g.value;
    const secili = ureticiBilgisiBul(g.ureticiId);
    if (secili && g.ad.trim() !== secili.ad) {
      g.ureticiId = null;
    }
  });
  tel.g.addEventListener("input", () => {
    g.tel = tel.g.value;
  });
  detayIc.append(ad.sar, tel.sar, kapAlan, kasaAlan.sar);
  detay.append(detayIc);

  const otoFisEtiket = el("label", "panel-kantar-onay-kutu");
  const otoFisGiris = el("input");
  otoFisGiris.type = "checkbox";
  otoFisGiris.id = "kantar-oto-fis";
  otoFisGiris.checked = otoFisAcikMi();
  otoFisGiris.addEventListener("change", () => {
    kp.otoFis = otoFisGiris.checked;
    kantarOtoFisKaydet(depoOku(), kp.otoFis);
  });
  otoFisEtiket.append(otoFisGiris, el("span", null, "Giriş fişini otomatik yazdır"));

  const kaydet = el("button", "ana genis panel-kantar-kaydet", "Brütü kaydet ve sıraya al");
  kaydet.type = "submit";
  kaydet.id = "kantar-giris-kaydet";

  plaka.g.addEventListener("input", () => {
    g.plaka = plaka.g.value;
    girisEslesmeKutusuGuncelle(eslesmeKap, tahmini.g, ad.g, kaydet, netOnizleme, hataEl);
  });
  brut.g.addEventListener("input", () => {
    g.brut = brut.g.value;
    g.tartimKaynak = "ELLE";
    g.brutOnay = null;
    brutOnayKap.classList.add("gizli");
    girisNetOnizlemeGuncelle(netOnizleme, hataEl);
  });
  tahmini.g.addEventListener("input", () => {
    g.tahminiDara = tahmini.g.value;
    girisNetOnizlemeGuncelle(netOnizleme, hataEl);
  });

  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (g.gonderiliyor) {
      return;
    }
    // YD21 (A2): gönderirken de yeniden denetlenir (bu arada başka cihazdan açılmış olabilir).
    const icerde = girisIcerdekiArac(plakaEslesmeBul(kp.indeks, g.plaka));
    if (icerde) {
      sesCal("uyari");
      girisEslesmeKutusuGuncelle(eslesmeKap, tahmini.g, ad.g, kaydet, netOnizleme, hataEl);
      hataEl.textContent = icerdeMetni(icerde, Date.now()) + ". Aynı araç ikinci kez açılmaz.";
      hataEl.classList.remove("gizli");
      return;
    }
    // YD21 (B6): 0 ve boş brüt kabul formundakiyle aynı uyarıyı verir; 20.000 kg üstü bir kez daha sorulur.
    const brutSonuc = brutDenetle(g.brut, g.brutOnay, true);
    if (brutSonuc.hata) {
      hataEl.textContent = brutSonuc.hata;
      hataEl.classList.remove("gizli");
      sesCal("uyari");
      return;
    }
    if (brutSonuc.onayGerekli) {
      sesCal("uyari");
      brutOnayKutusuDoldur(brutOnayKap, brutSonuc.metin, () => {
        g.brutOnay = brutSonuc.deger;
        brutOnayKap.classList.add("gizli");
        formuGonder(form);
      }, () => brut.g.focus());
      return;
    }
    const temizPlaka = plakaBicimle(g.plaka);
    const eskiMetin = kaydet.textContent;
    g.gonderiliyor = true;
    kaydet.disabled = true;
    kaydet.textContent = "Kaydediliyor…";
    try {
      const govdeSonuc = await yeniMusteriGovdesi(
        {
          ad: g.ad,
          telefon: g.tel,
          kap: g.kap,
          kasa: g.kap === "dokme" ? 0 : g.kasa,
          brutKg: g.brut,
          tahminiDara: g.tahminiDara,
          plaka: temizPlaka,
          tartimKaynak: g.tartimKaynak,
          plakaAnahtar: plakaAnahtari(),
          ureticiId: g.ureticiId,
        },
        adAnahtari(),
        kisaAd(),
        islemKimligi(),
        null,
        listeHamAnahtar(),
        plakaAnahtari()
      );
      if (govdeSonuc.hata) {
        hataEl.textContent = govdeSonuc.hata;
        hataEl.classList.remove("gizli");
        sesCal("uyari");
        return;
      }
      const r = await api("/api/yaghane/sira", "POST", govdeSonuc.govde).catch(() => null);
      if (!r) {
        // YD19 (Ç2): internet yok → brüt bu cihazda kuyruğa girer (geçici numara, yedek kod varsa kod ve QR).
        await cevrimdisiBrutKaydet(govdeSonuc, temizPlaka);
        return;
      }
      if (r.status !== 201) {
        const msg = (r && r.body && r.body.mesaj) || "İnternet yok; tartım kaydedilemedi.";
        hataEl.textContent = msg;
        hataEl.classList.remove("gizli");
        sesCal("uyari");
        return;
      }
      sesCal("onay");
      if (govdeSonuc.tel && kp.yardim && kp.yardim.defter) {
        kp.yardim.defter().kaydet(r.body.kod, { tel: govdeSonuc.tel });
      }
      await smsKayitGonder(r.body, govdeSonuc.tel);
      const brutSayi = r.body.brut_kg ?? govdeSonuc.govde.brut_kg;
      const tahminiSayi = govdeSonuc.govde.tahmini_dara ?? null;
      const adMetni = String(g.ad || "").trim();
      const onay = {
        tur: "giris",
        plaka: temizPlaka,
        siraNo: r.body.sira_no,
        kod: r.body.kod,
        ad: adMetni,
        koy: String(g.koy || "").trim(),
        brutKg: brutSayi,
        tahminiDara: tahminiSayi,
        netKg: r.body.kg,
        tartimKaynak: g.tartimKaynak,
        token: r.body.token,
        kap: govdeSonuc.govde.kap,
        kasa: govdeSonuc.govde.kasa,
        zaman: Date.now(),
      };
      kp.sonOnay = onay;
      if (otoFisAcikMi()) {
        const link = onay.token ? listeliLink(window.location.origin + "/s/" + onay.token, listeHamAnahtar()) : "";
        kantarGirisFisiYazdir({
          fabrika: fabrikaAdi(),
          kisaAd: kisaAd(),
          siraNo: onay.siraNo,
          kod: onay.kod,
          plaka: onay.plaka,
          ad: onay.ad,
          koy: onay.koy,
          brutKg: onay.brutKg,
          tahminiDara: onay.tahminiDara,
          kg: onay.netKg,
          tartimKaynak: onay.tartimKaynak,
          zaman: onay.zaman,
          link,
        });
      }
      kp.giris = bosGirisDurumu();
      if (kp.yardim && kp.yardim.yukle) {
        await kp.yardim.yukle();
      }
      kantarSayfasiCiz(true);
      kantarYeniOdakla();
    } finally {
      g.gonderiliyor = false;
      kaydet.disabled = false;
      kaydet.textContent = eskiMetin;
    }
  });

  const kaydetSatir = el("div", "panel-kantar-kaydet-satir");
  kaydetSatir.append(kaydet);
  const ilkSatir = el("div", "kantar-ilk-satir");
  ilkSatir.append(plaka.sar, eslesmeKap, brutSatir);
  const alt = el("div", "kantar-giris-alt");
  alt.append(detay, otoFisEtiket, brutOnayKap, kaydetSatir);
  form.append(ilkSatir, tahmini.sar, netOnizleme, hataEl, alt);
  kart.append(form);
  // YD21 (B5): kayıt onayı kaydet düğmesinin hemen altında (ekranın üstünde değil).
  if (kp.sonOnay && kp.sonOnay.tur === "giris") {
    kart.append(onayBandiKarti());
  }
  girisEslesmeKutusuGuncelle(eslesmeKap, tahmini.g, ad.g, kaydet, netOnizleme, hataEl);
  return kart;
}

function acikSatirAd(s) {
  if (kp.adlar.has(s.id) && kp.adlar.get(s.id)) {
    return kp.adlar.get(s.id);
  }
  const u = ureticiBilgisiBul(s.uretici_id);
  return u && !u.cozulemedi ? u.ad : "";
}

function acikFiltreEslesir(s, aranan) {
  const q = String(aranan || "").trim().toLocaleLowerCase("tr-TR");
  if (!q) {
    return true;
  }
  const qPlaka = plakaAnahtar(q);
  const plaka = kantarPlakasi(s);
  if (plaka && (plaka.toLocaleLowerCase("tr-TR").includes(q) || (qPlaka && plakaAnahtar(plaka).includes(qPlaka)))) {
    return true;
  }
  const ad = acikSatirAd(s);
  if (ad && ad.toLocaleLowerCase("tr-TR").includes(q)) {
    return true;
  }
  if (String(s.kod || "").toLowerCase().includes(q)) {
    return true;
  }
  return String(s.sira_no || "") === q;
}

/** YD21 (B3): satır başlığı iki kaynakta aynı: plaka, ad ya da "isim bekliyor", brüt, geliş ve bekleme süresi. */
function bekleyenBaslikKur({ plaka, ad, kimlik, brutKg, gelis, secili, onDara, ekDugmeler }) {
  const simdi = Date.now();
  const ust = el("div", "panel-kantar-acik-baslik");
  const sol = el("div", "panel-kantar-acik-sol");
  sol.append(
    el("strong", "panel-kantar-acik-plaka", plaka),
    el("span", "panel-kantar-acik-ad" + (ad ? "" : " isim-bekliyor"), ad || "isim bekliyor")
  );
  if (kimlik) {
    sol.append(el("span", "not", kimlik));
  }
  const sag = el("div", "panel-kantar-acik-sag");
  sag.append(el("strong", null, "Brüt " + (brutKg === null || brutKg === undefined ? "–" : kg(brutKg))));
  const gelisMetni = gelisYazisi(gelis, simdi);
  if (gelisMetni) {
    sag.append(el("span", "not", "geliş " + gelisMetni + " · " + beklemeYazisi(gelis, simdi) + " bekliyor"));
  }
  const dugmeler = el("div", "dugmeler panel-kantar-acik-dugmeler");
  if (onDara) {
    const daraD = dugme(secili ? "Kapat" : "Dara gir", secili ? "" : "ana", onDara);
    daraD.setAttribute("aria-expanded", secili ? "true" : "false");
    daraD.dataset.daraGir = "1";
    dugmeler.append(daraD);
  }
  for (const d of ekDugmeler || []) {
    if (d) {
      dugmeler.append(d);
    }
  }
  ust.append(sol, sag, dugmeler);
  return ust;
}

/**
 * YD21 (B3): "Dara gir" formu iki kaynakta aynı: net kilo yazarken büyük çıkar, dara brütten büyük ya da eşitse uyarı
 * çıkar ve kaydet kapanır. gonder(dara, kaynak, btn) kaydı yapar.
 */
function daraFormuKur({ girisId, brutKg, araKg = null, oncekiDara = null, ekler = [], dugmeMetni, gonder, vazgec }) {
  const form = el("form", "panel-kantar-dara-form");
  form.noValidate = true;
  const daraSatir = el("div", "panel-kantar-brut-satir");
  const daraAlan = alanKutusu(
    "Dara (boş araç) · kg" + (oncekiDara !== null ? " · önceki: " + sayiMetin(oncekiDara) + " kg" : ""),
    girisId,
    "text",
    "decimal"
  );
  daraAlan.g.placeholder = oncekiDara !== null ? girisMetni(oncekiDara) : "örn. 2570";
  daraSatir.append(daraAlan.sar);

  const netKutu = el("div", "panel-kantar-net-kutu gizli");
  netKutu.setAttribute("aria-live", "polite");
  const daraSapma = el("p", "uyari panel-kantar-dara-uyari gizli", "");
  daraSapma.setAttribute("role", "status");
  const daraHata = el("p", "hata panel-kantar-hata gizli", "");
  daraHata.setAttribute("role", "alert");
  const btn = el("button", "ana genis", dugmeMetni || "Darayı kaydet");
  btn.type = "submit";
  btn.disabled = true;

  let daraKaynak = "ELLE";
  let sapmaSesiCaldi = false;
  let gonderiliyor = false;
  const daraKontrol = () => {
    const sonuc = daraDenetle(daraAlan.g.value, brutKg, araKg);
    daraHata.textContent = "";
    daraHata.classList.add("gizli");
    if (sonuc.durum !== "tamam") {
      netKutu.classList.add("gizli");
      daraSapma.classList.add("gizli");
      sapmaSesiCaldi = false;
      if (sonuc.durum === "hata") {
        daraHata.textContent = sonuc.hata;
        daraHata.classList.remove("gizli");
      }
      btn.disabled = true;
      return sonuc;
    }
    netKutu.textContent = "";
    netKutu.append(
      el("span", "panel-kantar-net-etiket", "Net (zeytin)"),
      el("strong", "panel-kantar-net-sayi", sayiMetin(sonuc.net) + " kg"),
      el("span", "not", "Brüt " + sayiMetin(brutKg) + (araKg ? " − Ara " + sayiMetin(araKg) : "") + " − Dara " + sayiMetin(sonuc.dara))
    );
    netKutu.classList.remove("gizli");
    const sapma = daraFarkUyarisi(sonuc.dara, oncekiDara);
    if (sapma) {
      daraSapma.textContent = sapma;
      daraSapma.classList.remove("gizli");
      if (!sapmaSesiCaldi) {
        sapmaSesiCaldi = true;
        sesCal("uyari");
      }
    } else {
      daraSapma.textContent = "";
      daraSapma.classList.add("gizli");
      sapmaSesiCaldi = false;
    }
    btn.disabled = gonderiliyor;
    return sonuc;
  };
  daraAlan.g.addEventListener("input", () => {
    daraKaynak = "ELLE";
    daraKontrol();
  });
  if (serialSupported()) {
    daraSatir.append(dugme("Kantardan al", "panel-kantar-al", () => {
      const ok = kararliKantarOkumasi(kp.baglantiDurum, kp.sonOkuma);
      if (ok.hata) {
        sesCal("uyari");
        mesaj(ok.hata, "uyari");
        return;
      }
      daraAlan.g.value = girisMetni(ok.kg);
      daraKaynak = "KANTAR";
      daraKontrol();
    }));
  }
  const dugmeKutu = el("div", "dugmeler");
  dugmeKutu.append(btn);
  if (vazgec) {
    dugmeKutu.append(dugme("Vazgeç", "", vazgec));
  }
  form.append(daraSatir, netKutu, daraSapma, daraHata, ...ekler, dugmeKutu);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (gonderiliyor) {
      return;
    }
    const sonuc = daraKontrol();
    if (sonuc.durum !== "tamam") {
      sesCal("uyari");
      if (sonuc.durum === "bos") {
        daraHata.textContent = "Boş aracın darasını yaz.";
        daraHata.classList.remove("gizli");
      }
      return;
    }
    const eskiMetin = btn.textContent;
    gonderiliyor = true;
    btn.disabled = true;
    btn.textContent = "Kaydediliyor…";
    try {
      await gonder(sonuc.dara, daraKaynak, btn);
    } finally {
      gonderiliyor = false;
      btn.textContent = eskiMetin;
      if (btn.isConnected !== false) {
        daraKontrol();
      }
    }
  });
  return { form, giris: daraAlan.g };
}

/** Aynı anda yalnız bir aracın dara formu açık olur (kilo yanlış araca yazılmasın): sıra ↔ kabul. */
function kabulDarasiniKapat() {
  if (kp.kabulYardimci && kp.kabulYardimci.daraKapat) {
    kp.kabulYardimci.daraKapat();
  }
}

export function kantarSiraDarasiniKapat() {
  kp.seciliAcikId = null;
  kp.acikOdakBekliyor = false;
}

function destekOturumuMu() {
  return Boolean(kp.veri && kp.veri.destek);
}

function siraDarasiSec(id) {
  kp.seciliAcikId = id;
  kp.acikOdakBekliyor = id != null;
  kabulDarasiniKapat();
  kantarSayfasiCiz(true);
}

function bekleyenSatirKarti(s, secili) {
  const kart = el("article", "panel-kantar-acik-kart" + (secili ? " secili" : ""));
  kart.dataset.siraId = String(s.id);
  const destek = destekOturumuMu();
  const plaka = destek ? "" : kantarPlakasi(s);
  const ad = destek ? "" : acikSatirAd(s);
  const siraYazi = "Sıra " + (s.sira_no || s.gecici_no || "–") + " · Kod " + s.kod;
  kart.append(bekleyenBaslikKur({
    plaka: destek ? "Plaka gizli" : plaka || plakaYazisi(s, ""),
    ad,
    kimlik: siraYazi,
    brutKg: s.brut_kg,
    gelis: s.gelis,
    secili,
    onDara: () => siraDarasiSec(secili ? null : s.id),
  }));

  if (!secili) {
    return kart;
  }

  const oncekiDara = kayitliOncekiDara(plaka, s.uretici_id);
  // Girişte üretici bağlanmadıysa çıkışta isteğe bağlı bağlanabilir.
  let secilenUretici = null;
  const ureticiBagKap = el("div", "panel-kantar-cikis-uretici");
  if (!s.uretici_id && veriAnahtariVarMi()) {
    const bagDetay = el("details", "panel-kantar-parca");
    const bagOzet = el("summary", null, "Üreticiye bağla (isteğe bağlı · sonraki gelişte tanır)");
    bagDetay.append(bagOzet);
    const bagOp = {};
    const secilenYazi = el("p", "not gizli", "");
    bagDetay.append(secilenYazi);
    bagDetay.append(ureticiSeciciKutusu({
      baslik: "Plakayı ve darayı kaydetmek için üretici seç:",
      seciliId: null,
      bekleyenOp: bagOp,
      idOnek: "kantar-cikis-u-" + s.id,
      onSec: (u) => {
        secilenUretici = u;
        bagOzet.textContent = "Üretici bağlı: " + ureticiEtiketi(u);
        secilenYazi.textContent = "Seçildi: " + ureticiEtiketi(u);
        secilenYazi.classList.remove("gizli");
      },
      onIptal: () => {
        secilenUretici = null;
        bagOzet.textContent = "Üreticiye bağla (isteğe bağlı · sonraki gelişte tanır)";
        secilenYazi.classList.add("gizli");
      },
    }));
    ureticiBagKap.append(bagDetay);
  }

  const dara = daraFormuKur({
    girisId: "kantar-dara-" + s.id,
    brutKg: Number(s.brut_kg),
    araKg: s.ara_kg ?? null,
    oncekiDara,
    ekler: [ureticiBagKap],
    dugmeMetni: "Darayı kaydet ve neti kesinleştir",
    gonder: async (d, daraKaynak) => {
      const govde = {
        op_id: islemKimligi(),
        beklenen_brut_kg: s.brut_kg,
        dara_kg: d,
        tartim_kaynak: daraKaynak,
      };
      if (secilenUretici && secilenUretici.id) {
        govde.uretici_id = secilenUretici.id;
        if (secilenUretici.ad && adAnahtari()) {
          govde.ad_sifreli = await adSifrele(adAnahtari(), kisaAd(), secilenUretici.ad);
          if (listeHamAnahtar()) {
            const m = adMaskele(secilenUretici.ad);
            if (m) {
              govde.ad_maske = await maskeSifrele(listeHamAnahtar(), kisaAd(), m);
            }
          }
        }
      }
      // YD19 (Ç2): kuyruktaki (henüz gönderilmemiş) brütün darası doğrudan kuyruğa girer, ona bağlanır.
      const yerel = typeof s.id === "string" && s.id.startsWith("yerel-");
      const r = yerel ? null : await api("/api/yaghane/sira/" + s.id + "/tartim", "POST", govde).catch(() => null);
      if (!r) {
        await cevrimdisiDaraKaydet(s, govde, plaka, d);
        return;
      }
      if (r.status !== 200) {
        sesCal("uyari");
        mesaj((r && r.body && r.body.mesaj) || "Dara kaydedilemedi.", "hata");
        return;
      }
      sesCal("onay");
      const hedefUreticiId = secilenUretici ? secilenUretici.id : s.uretici_id;
      const sonAd = secilenUretici ? secilenUretici.ad : ad;
      const bagU = secilenUretici || ureticiBilgisiBul(hedefUreticiId);
      kp.sonOnay = {
        tur: "cikis",
        plaka,
        siraNo: s.sira_no,
        kod: s.kod,
        ad: sonAd,
        koy: bagU && !bagU.cozulemedi ? bagU.koy || "" : "",
        girisZaman: s.gelis || null,
        brutKg: s.brut_kg,
        araKg: s.ara_kg,
        daraKg: d,
        netKg: r.body.kg,
        tartimKaynak: daraKaynak,
        kap: s.kap,
        kasa: s.kasa,
        zaman: Date.now(),
        siraId: s.id,
      };
      kp.seciliAcikId = null;
      await plakaHafizasiniArkaPlandaGuncelle(hedefUreticiId, plaka, d);
      if (kp.yardim && kp.yardim.yukle) {
        await kp.yardim.yukle();
      }
      kantarSayfasiCiz(true);
    },
  });

  const parcaDetay = el("details", "panel-kantar-parca");
  parcaDetay.append(el("summary", null, "Parçalı kamyon (ara tartım)"));
  const pForm = el("form", "panel-kasa-satir-form");
  const araAlan = alanKutusu("Boşaltma sonrası araç ağırlığı (ara kg)", "kantar-ara-" + s.id, "text", "decimal");
  araAlan.g.placeholder = "örn. 8500";
  const araHata = el("p", "hata panel-kantar-hata gizli", "");
  araHata.setAttribute("role", "alert");
  let araKaynak = "ELLE";
  const araKontrol = () => {
    const val = girisSayisi(araAlan.g.value);
    if (val !== null && (!Number.isFinite(val) || val < 1 || val >= Number(s.brut_kg))) {
      araHata.textContent = "Ara tartım 1 ile brüt kilo (" + s.brut_kg + " kg) arasında olmalı.";
      araHata.classList.remove("gizli");
      return false;
    }
    araHata.textContent = "";
    araHata.classList.add("gizli");
    return true;
  };
  araAlan.g.addEventListener("input", () => {
    araKaynak = "ELLE";
    araKontrol();
  });
  const pBtn = el("button", "", "Ara tartımı kaydet");
  pBtn.type = "submit";
  const pBtnKutu = el("div", "dugmeler");
  if (serialSupported()) {
    pBtnKutu.append(dugme("Kantardan al", "", () => {
      const ok = kararliKantarOkumasi(kp.baglantiDurum, kp.sonOkuma);
      if (ok.hata) {
        sesCal("uyari");
        mesaj(ok.hata, "uyari");
        return;
      }
      araAlan.g.value = girisMetni(ok.kg);
      araKaynak = "KANTAR";
      araKontrol();
    }));
  }
  pBtnKutu.append(pBtn);
  pForm.append(araAlan.sar, pBtnKutu, araHata);
  let araGonderiliyor = false;
  pForm.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (araGonderiliyor) {
      return;
    }
    const a = girisSayisi(araAlan.g.value);
    if (a === null || !Number.isFinite(a) || a < 1 || a >= Number(s.brut_kg)) {
      araKontrol();
      sesCal("uyari");
      mesaj("Ara tartım 1 ile brüt kilo arasında olmalı.", "hata");
      return;
    }
    const eskiMetin = pBtn.textContent;
    araGonderiliyor = true;
    pBtn.disabled = true;
    pBtn.textContent = "Kaydediliyor…";
    try {
      const r = await api("/api/yaghane/sira/" + s.id + "/parca", "POST", {
        op_id: islemKimligi(),
        ara_kg: a,
        tartim_kaynak: araKaynak,
      }).catch(() => null);
      if (!r || r.status !== 200) {
        sesCal("uyari");
        mesaj((r && r.body && r.body.mesaj) || "Ara tartım kaydedilemedi.", "hata");
        return;
      }
      sesCal("onay");
      mesaj("Ara tartım kaydedildi: net " + kg(r.body.kg) + ", araçta kalan " + kg(r.body.kalan_brut_kg) + ".");
      if (kp.yardim && kp.yardim.yukle) {
        await kp.yardim.yukle();
      }
      kantarSayfasiCiz(true);
    } finally {
      araGonderiliyor = false;
      pBtn.disabled = false;
      pBtn.textContent = eskiMetin;
    }
  });
  parcaDetay.append(pForm);
  kart.append(dara.form, parcaDetay);

  if (kp.acikOdakBekliyor) {
    kp.acikOdakBekliyor = false;
    setTimeout(() => dara.giris.focus(), 0);
  }
  return kart;
}

/** YD21 (B3): kabuldeki araç satırı (dökme ya da parçalı); düğmeler ve mal sahibi formu kabulPanel'den gelir. */
function kabulSatirKarti(k, daraListesinde) {
  const y = kp.kabulYardimci;
  const daraAcik = Boolean(daraListesinde && y && y.daraAcikMi(k));
  const kart = el("article", "panel-kantar-acik-kart panel-kantar-kabul-kart" + (daraAcik ? " secili" : ""));
  kart.dataset.kabulId = String(k.id);
  const destek = destekOturumuMu();
  const plaka = destek ? "Plaka gizli" : kantarPlakasi(k) || plakaYazisi(k, "");
  const kimlik = k.tur === "parcali"
    ? "Parçalı · " + Number(k.parca_sayisi || 0) + " mal sahibi girildi"
    : "Dökme" + (k.dara_kg !== null && k.dara_kg !== undefined ? " · Dara " + kg(k.dara_kg) + " · Net " + kg(k.net_kg) : "");
  kart.append(bekleyenBaslikKur({
    plaka,
    ad: "",
    kimlik,
    brutKg: k.brut_kg,
    gelis: k.olusturma,
    secili: daraAcik,
    onDara: daraListesinde && y ? () => y.daraAcKapat(k) : null,
    ekDugmeler: y ? y.satirDugmeleri(k) : [],
  }));
  const daraOnayi = y && y.daraOnayi ? y.daraOnayi(k) : "";
  if (daraOnayi) {
    const onay = el("p", "panel-kantar-satir-onay", "✓ " + daraOnayi);
    onay.setAttribute("role", "status");
    kart.append(onay);
  }
  if (daraAcik) {
    const dara = daraFormuKur({
      girisId: "kantar-kabul-dara-" + k.id,
      brutKg: Number(k.brut_kg),
      dugmeMetni: "Darayı kaydet",
      gonder: (d, kaynak) => y.daraKaydet(k, d, kaynak),
      vazgec: () => y.daraAcKapat(k),
    });
    const daraBelirsiz = y.daraBelirsizKutusu ? y.daraBelirsizKutusu(k) : null;
    if (daraBelirsiz) {
      dara.form.append(daraBelirsiz);
      formuKilitle(dara.form, true);
    }
    kart.append(dara.form);
    // Yalnız form yeni açıldığında odaklanır; her çizimde odak çekilirse yeni aracın kilosu bu araca yazılabilir.
    if (!daraBelirsiz) {
      if (y.daraOdakAl()) {
        setTimeout(() => dara.giris.focus(), 0);
      }
    }
  }
  const satirBelirsiz = y && y.satirBelirsizKutusu ? y.satirBelirsizKutusu(k) : null;
  if (satirBelirsiz) {
    kart.append(satirBelirsiz);
  }
  if (y && y.malSahibiAcikMi(k)) {
    kart.append(y.parcaFormu(k));
  }
  return kart;
}

/** Sıra satırı ya da kabul satırı aramaya uyuyor mu (kabulde yalnız plaka; destekte plaka aranmaz). */
function bekleyenFiltreEslesir(x, aranan) {
  if (x.kaynak === "sira") {
    return acikFiltreEslesir(x.kayit, aranan);
  }
  if (!String(aranan || "").trim()) {
    return true;
  }
  if (destekOturumuMu()) {
    return false;
  }
  return aramaKabulSonuclari([x.kayit], aranan, kantarPlakasi).length > 0;
}

/** YD21 (B3): tek liste "Boş dönüşü beklenen araçlar (M)" + altta ayrı küçük grup "İsim bekleyenler". */
const duyurulanlar = new Set();

export function bosCagriEkle(kap, veri, plakaOf, adOf, ac) {
  if (!veri?.sira || destekOturumuMu()) {
    return;
  }
  let yeni = false;
  for (const s of bosCagrilari(veri.sira)) {
    const no = "Sıra " + s.sira_no;
    const dk = Math.max(0, Math.floor(((veri.simdi || Date.now()) - s.dokuldu_ms) / 60000));
    const btn = dugme("", "bos-cagri", () => ac(s));
    btn.append(el("strong", "", (plakaOf(s) || no) + " boş tartıma geliyor"));
    btn.append(el("small", "", [adOf(s), no, dk + " dk önce"].filter(Boolean).join(" · ")));
    kap.append(btn);
    if (!duyurulanlar.has(s.id)) {
      duyurulanlar.add(s.id);
      yeni = true;
    }
  }
  if (yeni) {
    sesCal("kararli");
  }
}

function acikTartimlarKarti() {
  const kart = el("section", "kart panel-kantar-kart panel-kantar-aciklar");
  kart.id = "kantar-bekleyenler";
  const kabuller = kp.veri && Array.isArray(kp.veri.kabuller) && kabulAcikMi() && kp.kabulYardimci ? kp.veri.kabuller : [];
  const { daraBekleyen, isimBekleyen } = bekleyenAraclar(kp.veri && kp.veri.sira ? kp.veri.sira : [], kabuller);
  kart.append(el("h3", "panel-kasa-baslik", "Boş dönüşü beklenen araçlar (" + daraBekleyen.length + ")"));
  // YD21 (B5): darası kaydedilen araç listeden düşer; onayı listenin başında, kaydedilen yerin hemen üstünde görünür.
  if (kp.sonOnay && kp.sonOnay.tur === "cikis") {
    kart.append(onayBandiKarti());
  }

  const ara = el("input", "panel-kantar-ara");
  ara.type = "search";
  ara.id = "kantar-acik-ara";
  ara.autocomplete = "off";
  ara.placeholder = "Plaka, isim, kod ya da sıra no süz…";
  ara.setAttribute("aria-label", "Bekleyen araçlarda ara");
  ara.value = kp.acikAra;

  const listeKap = el("div", "panel-kantar-acik-liste");
  const isimKap = el("div", "panel-kantar-isim-bekleyen");
  const listeCiz = () => {
    listeKap.textContent = "";
    isimKap.textContent = "";
    const suzulen = daraBekleyen.filter((x) => bekleyenFiltreEslesir(x, kp.acikAra));
    if (!suzulen.length) {
      const metin = daraBekleyen.length
        ? "Aramanla eşleşen araç yok."
        : "Şu an boş dönüşü beklenen araç yok. Dolu araç gelince plakayı ve brütü girip kaydet.";
      listeKap.append(el("p", "not", metin));
    }
    const siraSuzulen = suzulen.filter((x) => x.kaynak === "sira");
    const tekAcik = suzulen.length === 1 && siraSuzulen.length === 1 && kp.seciliAcikId === null ? siraSuzulen[0].id : kp.seciliAcikId;
    for (const x of suzulen) {
      if (x.kaynak === "sira") {
        listeKap.append(bekleyenSatirKarti(x.kayit, Number(tekAcik) === Number(x.id)));
      } else {
        listeKap.append(kabulSatirKarti(x.kayit, true));
      }
    }
    const isimSuzulen = isimBekleyen.filter((x) => bekleyenFiltreEslesir(x, kp.acikAra));
    if (isimBekleyen.length) {
      isimKap.append(el("h4", "panel-kantar-alt-baslik", "İsim bekleyenler (" + isimBekleyen.length + ")"));
      isimKap.append(el("p", "not", "Darası girilmiş dökme araçlar ve parçalı araçlar: mal sahibi yazılınca sıraya girer."));
      if (!isimSuzulen.length) {
        isimKap.append(el("p", "not", "Aramanla eşleşen araç yok."));
      }
      for (const x of isimSuzulen) {
        isimKap.append(kabulSatirKarti(x.kayit, false));
      }
    }
  };
  ara.addEventListener("input", () => {
    kp.acikAra = ara.value;
    listeCiz();
  });

  if (daraBekleyen.length || isimBekleyen.length) {
    kart.append(ara);
  }
  listeCiz();
  kart.append(listeKap, isimKap);
  return kart;
}

function kantarIstasyonModuMu() {
  return Boolean(kp.veri && !kp.veri.cevrimdisi && kp.veri.destek !== true && kp.veri.cihaz && kp.veri.cihaz.rol === "kantar" && kabulAcikMi());
}

/** YD21 (B4): kantar bağlıyken bugünkü gösterge; bağlı değilken tek satır "Kantar bağlı değil, elle yaz · Bağlan". */
function gostergeKarti() {
  const bagli = kp.baglantiDurum === "bagli";
  if (!bagli) {
    const satir = el("section", "kart panel-kantar-kart panel-kantar-ust-kart panel-kantar-ust-tek");
    satir.id = "kantar-gosterge";
    const metin = kp.baglantiDurum === "koptu" ? "Kantar bağlantısı koptu, elle yaz" : "Kantar bağlı değil, elle yaz";
    const yazi = el("span", "panel-kantar-tek-metin", metin);
    yazi.id = "kantar-sayfa-canli";
    satir.append(yazi);
    if (serialSupported()) {
      const bag = dugme("Bağlan", "kucuk", baglanTikla);
      bag.id = "kantar-baglan-dugme";
      satir.append(bag);
    }
    return satir;
  }
  const gostergeKart = el("section", "kart panel-kantar-kart panel-kantar-ust-kart");
  gostergeKart.id = "kantar-gosterge";
  const ust = el("div", "panel-kantar-ust");
  const sol = el("div");
  sol.append(el("span", "not", "Kantar göstergesi"));
  const okumaVar = Boolean(kp.sonOkuma);
  const deger = el("strong", "panel-kantar-deger" + (okumaVar && kp.sonOkuma.kararli ? " kararli" : ""), okumaVar ? sayiMetin(kp.sonOkuma.kg) + " kg" : "–");
  deger.id = "kantar-sayfa-deger";
  const canli = el("p", "not", canliDurumMetni());
  canli.id = "kantar-sayfa-canli";
  sol.append(deger, canli);
  ust.append(sol);
  const ustDugmeler = el("div", "dugmeler");
  ustDugmeler.append(sesDugmesi());
  const dugmeB = dugme("Bağlantıyı kes", "ana", baglanTikla);
  dugmeB.id = "kantar-baglan-dugme";
  ustDugmeler.append(dugmeB);
  ust.append(ustDugmeler);
  gostergeKart.append(ust);
  return gostergeKart;
}

function sesDugmesi() {
  const sesD = dugme(sesAcikMi() ? "Ses: Açık" : "Ses: Kapalı", "kucuk", () => {
    kp.sesAcik = !sesAcikMi();
    kantarSesAcikKaydet(depoOku(), kp.sesAcik);
    sesD.textContent = kp.sesAcik ? "Ses: Açık" : "Ses: Kapalı";
    sesD.setAttribute("aria-pressed", kp.sesAcik ? "true" : "false");
    if (kp.sesAcik) {
      sesCal("kararli");
    }
  });
  sesD.id = "kantar-ses-dugme";
  sesD.setAttribute("aria-pressed", sesAcikMi() ? "true" : "false");
  return sesD;
}

/** YD21 (B4): seri kablo ayarları (ve kantar bağlı değilken ses) sayfanın en altında kapalı bölüm. */
function altAyarKarti() {
  const kart = el("section", "kart panel-kantar-kart panel-kantar-alt-ayar");
  const detay = seriAyarFormu();
  if (kp.baglantiDurum !== "bagli") {
    const sesKutu = el("div", "dugmeler");
    sesKutu.append(sesDugmesi());
    detay.append(sesKutu);
  }
  kart.append(detay);
  return kart;
}

/** YD21 (B1): "Bugün gelen N araç · toplam X kg · darası eksik M" (yalnız eldeki /gun verisinden). */
function bugunSeridi() {
  const ozet = bugunOzeti(kp.veri);
  const serit = el("section", "panel-kantar-bugun");
  serit.id = "kantar-bugun";
  serit.setAttribute("aria-label", "Bugün");
  serit.append(el("strong", "panel-kantar-bugun-metin", bugunMetni(ozet)));
  if (ozet.daraEksik > 0) {
    const git = dugme("Bekleyenlere git ↓", "kucuk panel-kantar-bugun-git", () => {
      const liste = $("kantar-bekleyenler");
      if (liste && liste.scrollIntoView) {
        liste.scrollIntoView({ block: "start" });
      }
    });
    serit.append(git);
  }
  if (ozet.kesinDegil) {
    serit.append(el("span", "not panel-kantar-bugun-not", BUGUN_KESIN_DEGIL));
  }
  return serit;
}

/** YD21 (B2): tek giriş kartı "Dolu araç geldi" — üç seçim, aynı anda yalnız biri açık. */
function girisKarti() {
  const kabulVar = kabulAcikMi() && Boolean(kp.kabulYardimci) && !destekOturumuMu();
  const secimler = girisSecimleri(kantarAcikMi(), kabulVar);
  const uyari = cevrimdisiKantarUyariGerekliMi();
  if (!secimler.length) {
    return uyari ? cevrimdisiGirisUyariKarti() : null;
  }
  kp.girisSecim = girisSecimiSec(kp.girisSecim, secimler);
  const kart = el("section", "kart panel-kantar-kart panel-kantar-giris-kart");
  kart.id = "kantar-giris-kart";
  kart.append(el("h3", "panel-kasa-baslik", "Dolu araç geldi"));
  if (secimler.length > 1) {
    const grup = el("div", "panel-kantar-secim");
    grup.setAttribute("role", "group");
    grup.setAttribute("aria-label", "Araç nasıl kaydedilsin");
    for (const anahtar of secimler) {
      const secili = anahtar === kp.girisSecim;
      const b = dugme(GIRIS_SECIMLERI[anahtar].ad, "panel-kantar-secim-dugme" + (secili ? " ana" : ""), () => {
        if (kp.kabulYardimci && kp.kabulYardimci.belirsizMi && kp.kabulYardimci.belirsizMi()) {
          return;
        }
        if (kp.girisSecim === anahtar) {
          return;
        }
        // Seçim değişince yazılmış plaka ve brüt (kp.giris) korunur; kart yeniden çizilir.
        kp.girisSecim = anahtar;
        kantarSayfasiCiz(true);
      });
      b.dataset.secim = anahtar;
      b.setAttribute("aria-pressed", secili ? "true" : "false");
      if (kp.kabulYardimci && kp.kabulYardimci.belirsizMi && kp.kabulYardimci.belirsizMi()) {
        b.disabled = true;
      }
      grup.append(b);
    }
    kart.append(grup);
  }
  kart.append(el("p", "not panel-kantar-secim-aciklama", GIRIS_SECIMLERI[kp.girisSecim].aciklama));
  if (kp.girisSecim === "sira") {
    kart.append(uyari ? cevrimdisiGirisUyariKarti() : girisTartimKarti());
  } else {
    if (uyari && !kantarAcikMi()) {
      kart.append(cevrimdisiGirisUyariKarti());
    }
    kart.append(kp.kabulYardimci.girisFormu(kp.girisSecim, kp.giris));
  }
  return kart;
}

function kantarSayfasiCiz(zorla = false) {
  const kap = kp.sayfaKap;
  if (!kap || kp.sayfa !== "kantar") {
    return;
  }
  if (kantarIstasyonModuMu()) {
    kap.textContent = "";
    return;
  }
  const kabulBelirsiz = Boolean(kp.kabulYardimci && kp.kabulYardimci.belirsizMi && kp.kabulYardimci.belirsizMi());
  if (!zorla && (kantarSayfasiKorumaliMi(kap) || kabulBelirsiz)) {
    return;
  }
  kap.textContent = "";
  kap.classList.add("kantar-sade");
  bosCagriEkle(kap, kp.veri, kantarPlakasi, acikSatirAd, s => {
    kp.acikAra = "";
    siraDarasiSec(s.id);
    $("kantar-bekleyenler")?.scrollIntoView();
  });
  kap.append(gostergeKarti());
  if (kp.veri) {
    kap.append(bugunSeridi());
  }
  const giris = girisKarti();
  if (giris) {
    kap.append(giris);
  }
  kap.append(acikTartimlarKarti(), altAyarKarti());
  if (kabulBelirsiz && kp.kabulYardimci.kutusuzBelirsizGoster) {
    kp.kabulYardimci.kutusuzBelirsizGoster(kap);
  }
}

/** YD21: kabulPanel kendi işinden sonra (dara, mal sahibi, iptal) Kantar sayfasını yeniden çizdirir. */
export function kantarSayfaYenile(zorla = false) {
  if (kp.sayfa === "kantar") {
    kantarSayfasiCiz(zorla);
  }
}

/** YD12: kabulPanel ve kantarIstasyon Web Serial / yerel kararlı okumasını ve plaka hafızasını paylaşır. */
export function kantarKararliOku() {
  const d = kiloOku();
  if (!d.bagli) {
    return { hata: "Önce kantara bağlanın." };
  }
  if (!(d.kg > 0)) {
    return { hata: "Kantardan 0'dan büyük bir ağırlık okunmadı." };
  }
  if (!d.kararli) {
    return { hata: "Kantar değeri sabitlenmedi; kararlı okuma bekleyin." };
  }
  return { kg: d.kg };
}

export function kantarPlakaOnerileri(yazilan) {
  return plakaEslesmeBul(kp.indeks, yazilan);
}

export function kantarIndeksAl() {
  return kp.indeks;
}

export function kantarPlakaHaritasiAl() {
  return kp.plakalar;
}

export function kantarKabulSlotBagla(dinleyici, yardimci = null) {
  kp.kabulSlotDinleyici = typeof dinleyici === "function" ? dinleyici : null;
  kp.kabulYardimci = yardimci && typeof yardimci === "object" ? yardimci : null;
}

// ---------------------------------------------------------------- yaşam döngüsü bağlantıları

export function kantarBagla(yardim) {
  kp.yardim = yardim;
  okuyucuyuHazirla();
  yeniFormKantarKur();
}

export function kantarUreticilerYenilendi() {
  indeksiYenile();
  yeniFormEslesmeGuncelle();
  if (kp.sayfa === "kantar") {
    kantarSayfasiCiz(false);
  }
}

export async function kantarVerisi(veri, anahtarDurumu) {
  kp.veri = veri || null;
  kp.anahtarDurumu = anahtarDurumu || null;
  if (kp.yeniKutu) {
    kp.yeniKutu.classList.toggle("gizli", !kantarAcikMi());
  }
  let plakaEklendi = false;
  if (kp.veri && Array.isArray(kp.veri.sira)) {
    if (plakaAnahtari()) {
      const oncekiBoyut = kp.plakalar.size;
      await Promise.all(kp.veri.sira.map(plakaOf));
      plakaEklendi = kp.plakalar.size !== oncekiBoyut;
    }
    if (kp.yardim && kp.yardim.adOf) {
      const adSonuclari = await Promise.all(kp.veri.sira.map((s) => kp.yardim.adOf(s)));
      kp.adlar.clear();
      kp.veri.sira.forEach((s, i) => {
        if (adSonuclari[i]) {
          kp.adlar.set(s.id, adSonuclari[i]);
        }
      });
    }
  }
  if (kp.veri && Array.isArray(kp.veri.kabuller) && plakaAnahtari()) {
    const oncekiBoyut = kp.plakalar.size;
    await Promise.all(kp.veri.kabuller.map(plakaOf));
    if (kp.plakalar.size !== oncekiBoyut) {
      plakaEklendi = true;
    }
  }
  const ureticiIzi = (kp.veri && kp.veri.ayar ? String(Boolean(tartimAcikMi())) + "|" + String(kp.veri.ayar.anahtar_izi || "") : "") + "|" + String(anahtarDurumu || "");
  if (tartimAcikMi() && veriAnahtariVarMi() && kp.ureticiYuklendiIzi !== ureticiIzi) {
    kp.ureticiYuklendiIzi = ureticiIzi;
    ureticilerYukle().then(() => kantarUreticilerYenilendi()).catch(() => {});
  }
  indeksiYenile();
  ayarKartiIcerigi(kp.ayarKap);
  yeniFormEslesmeGuncelle();
  const uyaridanDondu = Boolean(
    kp.sayfaKap && typeof kp.sayfaKap.querySelector === "function" && kp.sayfaKap.querySelector("#kantar-cevrimdisi-uyari")
  );
  kantarSayfasiCiz(uyaridanDondu);
  if (plakaEklendi && kp.yardim && kp.yardim.ciz) {
    kp.yardim.ciz(false);
  }
}

export function kantarSayfa(sayfa) {
  const degisti = kp.sayfa !== sayfa;
  kp.sayfa = sayfa;
  if (sayfa === "kantar") {
    if (kantarAcikMi() && veriAnahtariVarMi() && !ureticiListesiAl().length) {
      ureticilerYukle().then(() => kantarUreticilerYenilendi()).catch(() => {});
    }
    indeksiYenile();
    kantarSayfasiCiz(true);
    if (degisti && !kp.acikOdakBekliyor) {
      setTimeout(() => kantarYeniOdakla(), 0);
    }
  }
}
