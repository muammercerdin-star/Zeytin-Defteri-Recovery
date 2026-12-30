import { bitirOnayi, satirKg } from "./ortak.js";
// YD16 — Yağcı istasyonu ekranı (Y1–Y5): yalnız cihaz rolü "dolum" ve kabul akışı açıkken çalışır.
// Kabul kapalıyken (Hasat kuralı) DOM'a hiçbir şey eklemez; mevcut istasyon.js Dolum ekranı olduğu gibi çalışır.
// Sıfır fiyat ilkesi: dolum cihazı teneke/bidon fiyatı ya da sıkım ücreti görmez ve değiştiremez.
// CSP uyumlu: satır içi stil ve HTML yok; dinamik CSS bağlantısı yalnız aktivasyonda eklenir.
import { bidonOzeti, bidonUyarisi, satirDaraBekliyorMu } from "./kabulHesap.js";
import { yagaGidenGoz } from "./gozHesap.js";
import { ekranUyanik, haberVer, kameraDugmesi, okutmaKutusu } from "./okutma.js";
import { dolumIslemleri, dolumKarari, okutulanCoz, satirBul, tusEkle, yagOku } from "./okutmaHesap.js";
import { dugme, el, onaylandiMi, tartimYazi, yagSinirMetni, yagUyarisi, gercekDokunus, ONAY_KORUMA_MS } from "./ortak.js";
import { smsSayfaOzeti } from "./smsHesap.js";
import {
  VARSAYILAN_YESIL_BIDON_LT,
  dolumDuzeltilebilirMi,
  fabrikaAmbalajSecenekleri,
  farkOnayliTekrarGovde,
  kirilimHesapla,
  kuyrukHataKarari,
  partiNoOlustur,
  randimanYazisi,
  sikimBittiSmsMetni,
  yagciBolumleri,
  yagciGunOzeti,
  yagciIstasyonAcikMi,
  yagciSonKayitlarim,
  kapSor,
  yesilBidonSorusu,
  yesilFabrikaSinirla,
  yesilKapSayisi,
} from "./yagciHesap.js";

const TUSLAR = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"];
const ADET_EN_COK = 200;

/** YD50: eski günden kalan işte sıra numarası bugünküyle aynı olabilir; satırda günü yazar. */
function gunNotu(s, v) {
  if (!s.gun || !v?.gun || s.gun === v.gun) {
    return "";
  }
  const [, ay, gun] = String(s.gun).split("-");
  return gun + "." + ay + " gününden · ";
}

const YARIM_EN_COK = 1000;

function stilYukle() {
  if (typeof document === "undefined" || !document.head) {
    return;
  }
  if (document.querySelector('link[href="/yaghane/yagci-istasyon.css"]')) {
    return;
  }
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/yaghane/yagci-istasyon.css";
  document.head.append(link);
}

function sayiYaz(n, enCok = 2) {
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: enCok });
}

function yarimOku(metin) {
  const ham = String(metin === undefined || metin === null ? "" : metin).trim();
  if (!ham) {
    return 0;
  }
  const n = Number(ham.replace(",", "."));
  if (!Number.isFinite(n) || n < 0 || n > YARIM_EN_COK) {
    return null;
  }
  return Math.round(n * 100) / 100;
}

function kirilimOzetSatiri(hesap, yesilFabrikaAdet) {
  const parcalar = [];
  if (hesap.doluAdet > 0) {
    parcalar.push(hesap.doluAdet + " × " + sayiYaz(hesap.bidonLt, 1) + " lt yeşil bidon");
  }
  if (hesap.yarimLt > 0) {
    parcalar.push(sayiYaz(hesap.yarimLt, 2) + " lt son bidon");
  }
  if (hesap.teneke16Adet > 0) {
    parcalar.push(hesap.teneke16Adet + " × 16 lt teneke");
  }
  if (hesap.bidon5Adet > 0) {
    parcalar.push(hesap.bidon5Adet + " × 5 lt bidon");
  }
  if (parcalar.length === 0) {
    return "Kırılım girilmedi (yalnız tank)";
  }
  const temel = parcalar.join(", ");
  if (Number(yesilFabrikaAdet) > 0) {
    return temel + " · " + Number(yesilFabrikaAdet) + "'i fabrikadan";
  }
  return temel;
}

function fabrikaAmbalajOzetMetni(teneke16, bidon5, yesilFabrika, bidonLt) {
  const parcalar = [];
  if (teneke16 > 0) {
    parcalar.push(teneke16 + " × 16 lt teneke");
  }
  if (bidon5 > 0) {
    parcalar.push(bidon5 + " × 5 lt bidon");
  }
  if (yesilFabrika > 0) {
    const lt = Number(bidonLt) || VARSAYILAN_YESIL_BIDON_LT;
    parcalar.push(yesilFabrika + " × " + sayiYaz(lt, 1) + " lt yeşil bidon");
  }
  return parcalar.length > 0 ? parcalar.join(" · ") : "Seçilmedi";
}

/**
 * b: {
 *   veri(), liste(), adOf(s), islem(tur, id, yol, govde, ozet, secenek?),
 *   kuyrukSayisi?(), cevrimici?(), mesaj?(metin, tur)
 * }
 * Dönen: { ciz(), aktifMi(), kuyrukSonucu(sonuclar), kuyrukHataEkle(karar), durumAl() }
 */
export function yagciIstasyonKur(b) {
  const uyanik = ekranUyanik();
  const d = {
    aktif: false,
    ekran: null,
    adim: "y1",
    okutAcik: false,
    uyari: "",
    satirId: null,
    duzenleme: false,
    tus: "",
    doluAdet: 0,
    yarimMetin: "",
    teneke16Adet: 0,
    bidon5Adet: 0,
    yesilFabrikaAdet: 0,
    yesilSoruEvet: false,
    yesilSoruRed: false,
    farkOnay: false,
    onay: {},
    hata: "",
    kamera: null,
    adHarita: new Map(),
    sonKayit: null,
    kuyrukHatalari: [],
  };

  function veri() {
    return b && b.veri ? b.veri() : null;
  }

  function liste() {
    return b && b.liste ? b.liste() : [];
  }

  function simdiMs() {
    const v = veri();
    if (v && Number.isFinite(Number(v.simdi))) {
      return Number(v.simdi);
    }
    return Date.now();
  }

  function yesilBidonLt() {
    const v = veri();
    const lt = v && v.ayar && v.ayar.dolum ? Number(v.ayar.dolum.yesil_bidon_lt) : NaN;
    return Number.isFinite(lt) && lt >= 1 && lt <= 250 ? lt : VARSAYILAN_YESIL_BIDON_LT;
  }

  function satirGetir(id) {
    if (id === null || id === undefined) {
      return null;
    }
    return liste().find((s) => Number(s.id) === Number(id)) || null;
  }

  function kameraKapat() {
    if (d.kamera) {
      d.kamera.kapat();
      d.kamera = null;
    }
  }

  function adYazisi(s) {
    if (!s) {
      return "";
    }
    if (s.ad_sifreli && d.adHarita.has(s.ad_sifreli)) {
      return d.adHarita.get(s.ad_sifreli) || "";
    }
    return "";
  }

  function adlariCozVeGuncelle(satirlar) {
    if (!b || typeof b.adOf !== "function") {
      return;
    }
    for (const s of satirlar) {
      if (!s || !s.ad_sifreli || d.adHarita.has(s.ad_sifreli)) {
        continue;
      }
      d.adHarita.set(s.ad_sifreli, "");
      Promise.resolve(b.adOf(s))
        .then((coz) => {
          const metin = String(coz || "");
          if (metin && d.adHarita.get(s.ad_sifreli) !== metin) {
            d.adHarita.set(s.ad_sifreli, metin);
            if (d.aktif) {
              cizEkran();
            }
          }
        })
        .catch(() => {})
        .finally(() => {
          if (!d.adHarita.get(s.ad_sifreli)) {
            d.adHarita.delete(s.ad_sifreli);
          }
        });
    }
  }

  function y1eDon(uyari = "") {
    kameraKapat();
    d.adim = "y1";
    d.satirId = null;
    d.duzenleme = false;
    d.tus = "";
    d.doluAdet = 0;
    d.yarimMetin = "";
    d.teneke16Adet = 0;
    d.bidon5Adet = 0;
    d.yesilFabrikaAdet = 0;
    d.yesilSoruEvet = false;
    d.yesilSoruRed = false;
    d.farkOnay = false;
    d.onay = {};
    d.hata = "";
    d.uyari = uyari;
    cizEkran();
  }

  function y2Ac(satir, duzenleme = false) {
    kameraKapat();
    d.adim = "y2";
    d.okutKart = null;
    d.okutAcik = false;
    d.uyari = "";
    d.hata = "";
    d.satirId = satir.id;
    d.duzenleme = Boolean(duzenleme);
    const eski = satir.dolum;
    const eskiKayit = eski && (eski.dolu_adet || eski.yarim_lt || eski.teneke16_adet || eski.bidon5_adet);
    d.baskaBidon = false;
    d.kaplar = eskiKayit ? null : veri()?.ayar?.bidonlar?.map(t=>{
      const b = satir.bidonlar?.find(x=>x.tur_id===t.id);
      return {tur_id:t.id,ad:t.ad,litre:t.litre,satilir:t.satilir,aktif:t.aktif,
        getirilen:b?.getirilen||0,dolu:b?.dolu||0,yarim_lt:b?.yarim_lt||0,
        fabrika:duzenleme && b && (b.dolu || b.yarim_lt) ? b.fabrika : null};
    }).filter(b=>b.aktif || b.getirilen || b.dolu || b.yarim_lt);
    d.onay = {};
    const mevcutYag = satir.yag_kg !== null && satir.yag_kg !== undefined && Number(satir.yag_kg) > 0 ? Number(satir.yag_kg) : null;
    d.tus = duzenleme && mevcutYag !== null ? String(mevcutYag).replace(".", ",") : "";
    const dolum = satir.dolum && typeof satir.dolum === "object" ? satir.dolum : null;
    d.yesilSoruRed = false;
    if (duzenleme && dolum) {
      d.doluAdet = Math.max(0, Math.floor(Number(dolum.dolu_adet) || 0));
      d.yarimMetin = Number(dolum.yarim_lt) > 0 ? String(dolum.yarim_lt).replace(".", ",") : "";
      d.teneke16Adet = Math.max(0, Math.floor(Number(dolum.teneke16_adet) || 0));
      d.bidon5Adet = Math.max(0, Math.floor(Number(dolum.bidon5_adet) || 0));
      d.yesilFabrikaAdet = Math.max(0, Math.floor(Number(dolum.yesil_fabrika_adet) || 0));
      d.yesilSoruEvet = d.yesilFabrikaAdet > 0;
      if (!satir.bidon_adet && dolum.yesil_fabrika_adet === 0 && yesilKapSayisi(d.doluAdet, dolum.yarim_lt)) {
        d.yesilSoruRed = true;
      }
      d.farkOnay = Boolean(dolum.fark_onaylandi);
    } else {
      d.doluAdet = 0;
      d.yarimMetin = "";
      d.teneke16Adet = 0;
      d.bidon5Adet = 0;
      d.yesilFabrikaAdet = 0;
      d.yesilSoruEvet = false;
      d.farkOnay = false;
    }
    adlariCozVeGuncelle([satir]);
    cizEkran();
  }

  function duzeltmeUyariMetni(neden) {
    if (neden === "sure_doldu") {
      return "10 dakika geçti; düzeltmeyi ofis yapar.";
    }
    if (neden === "baska_cihaz") {
      return "Bu yağı başka tablet yazmış. Buradan değişmez; ofise söyle, ofis düzeltir.";
    }
    if (neden === "baska_personel" || neden === "nobet_yok") {
      return "Bu yağı başka usta yazmış. Buradan değişmez; ofise söyle, ofis düzeltir.";
    }
    return "Bu kayıt bu cihazdan düzeltilemez; düzeltmeyi ofis yapar.";
  }

  function okut(metin) {
    const okunan = okutulanCoz(metin);
    if (!okunan) {
      d.uyari = "Etiket okunamadı. Etiketteki 4 haneli kodu kutuya yaz.";
      haberVer("uyari");
      cizEkran();
      return;
    }
    const v = veri();
    const satir = satirBul(liste(), okunan, v ? v.gun : "");
    const karar = dolumKarari(satir);
    if (karar.tur === "yok") {
      d.uyari = "Bu etiket bugünkü sırada yok.";
      haberVer("uyari");
      cizEkran();
      return;
    }
    if (karar.tur === "iptal") {
      d.uyari = "Sıra " + (satir.sira_no || "–") + " iptal edilmiş; hiçbir şey değişmedi.";
      haberVer("uyari");
      cizEkran();
      return;
    }
    if (karar.tur === "teslim_edildi") {
      d.uyari = "Sıra " + (satir.sira_no || "–") + " teslim edilmiş; yağ buradan değiştirilmez.";
      haberVer("uyari");
      cizEkran();
      return;
    }
    if (karar.tur === "havuzsuz") {
      d.uyari = "Sıra " + (satir.sira_no || "–") + " henüz havuzda başlatılmamış; önce havuz istasyonunda okutulmalı.";
      haberVer("uyari");
      cizEkran();
      return;
    }
    if (karar.tur === "duzelt") {
      const izin = dolumDuzeltilebilirMi(satir, v ? v.cihaz : null, simdiMs());
      if (!izin.ok) {
        d.uyari = duzeltmeUyariMetni(izin.neden);
        haberVer("uyari");
        cizEkran();
        return;
      }
      y2Ac(satir, true);
      return;
    }
    y2Ac(satir, false);
  }

  function yesilFabrikaKirp() {
    const yarim = yarimOku(d.yarimMetin);
    const sinirli = yesilFabrikaSinirla(d.yesilFabrikaAdet, d.doluAdet, yarim === null ? 0 : yarim);
    if (sinirli !== d.yesilFabrikaAdet) {
      d.yesilFabrikaAdet = sinirli;
    }
  }

  function mevcutHesap(s) {
    const tankHam = Number(String(d.tus || "").replace(",", "."));
    const tankLt = Number.isFinite(tankHam) && tankHam > 0 ? tankHam : 0;
    const yarim = yarimOku(d.yarimMetin);
    return kirilimHesapla({
      bidonlar:d.kaplar?.filter(b=>b.dolu || b.yarim_lt),
      tankLt,
      bidonLt: yesilBidonLt(),
      doluAdet: d.doluAdet,
      yarimLt: yarim === null ? 0 : yarim,
      teneke16Adet: d.teneke16Adet,
      bidon5Adet: d.bidon5Adet,
      zeytinKg: s ? s.kg : 0,
      brut_kg: s?.brut_kg,
      dara_kg: s?.dara_kg,
    });
  }

  /** Değer değişti: eski onay da eski uyarı da geçersizdir (YD37: düzelen farkın kırmızı yazısı kalmasın). */
  function onaySifirla() {
    d.onay = {};
    d.hata = "";
    const eski = d.ekran ? d.ekran.querySelector("#yi-hata") : null;
    if (eski) {
      eski.remove();
    }
  }

  /** − sayı + (en az 48 px); veri adı testler ve erişilebilirlik içindir. */
  function sayacKontrol(deger, ad, veriAdi, enCok, degistir) {
    const kontrol = el("div", "yi-sayac-kontrol");
    const sayi = Number(deger) || 0;
    const eksi = dugme("−", "yi-arti-eksi", () => degistir(sayi - 1));
    eksi.dataset[veriAdi + "Eksi"] = "1";
    eksi.setAttribute("aria-label", ad + " azalt");
    eksi.disabled = sayi <= 0;
    const arti = dugme("+", "yi-arti-eksi", () => degistir(sayi + 1));
    arti.dataset[veriAdi + "Arti"] = "1";
    arti.setAttribute("aria-label", ad + " artır");
    arti.disabled = sayi >= enCok;
    kontrol.append(eksi, el("span", "yi-sayac-deger", deger === null ? "?" : String(sayi)), arti);
    return kontrol;
  }

  /** YD49: bir kap türünün dolan adedi, yarım litresi ve gerekiyorsa "Kaçı fabrikadan?" sorusu. Fiyat gösterilmez. */
  function kapSatiri(b, acik, kapDegisti, tazele) {
    const ad = b.ad + " " + sayiYaz(b.litre, 1) + " lt";
    const kutu = el("div", "yi-kap");
    kutu.dataset.yiKap = String(b.tur_id);
    const ust = el("div", "yi-satir-sayac");
    const bilgi = el("div", "yi-sayac-etiket");
    bilgi.append(el("div", null, ad), el("div", "yi-sayac-alt", b.getirilen > 0 ? "Müşteri " + b.getirilen + " getirdi" : "Müşteri getirmedi"));
    ust.append(bilgi, sayacKontrol(b.dolu, ad, "yiKap", ADET_EN_COK, (n) => {
      b.dolu = n;
      b.fabrika = null;
      kapDegisti();
      cizEkran();
    }));
    kutu.append(ust);

    const soru = el("div", "yi-yesil-soru");
    const soruCiz = () => {
      soru.classList.toggle("gizli", !kapSor(b));
      const dolan = b.dolu + Number(b.yarim_lt > 0);
      const sec = (n) => {
        b.fabrika = Math.min(Math.max(0, n), dolan);
        kapDegisti();
        cizEkran();
      };
      const dugmeler = el("div", "yi-yesil-soru-dugmeler");
      const yok = dugme("Hiçbiri, müşterinin", "yi-yesil-soru-dugme", () => sec(0));
      yok.dataset.yiKapFabYok = "1";
      dugmeler.append(sayacKontrol(b.fabrika, "Fabrikadan " + ad, "yiKapFab", dolan, sec), yok);
      soru.replaceChildren(el("p", "yi-yesil-soru-metin", dolan + " adet " + ad + " doldu. Kaçı fabrikadan?"), dugmeler);
    };

    // Yalnız bir kap yarım kalabilir: biri yazılınca ötekilerin kutusu kalkar.
    const baskaYarim = d.kaplar.some((x) => x !== b && x.yarim_lt > 0);
    if (b.dolu > 0 || b.yarim_lt > 0 || b.getirilen > 0 || acik) {
      const yarimSat = el("label", "yi-satir-sayac" + (baskaYarim && !b.yarim_lt ? " gizli" : ""));
      const giris = el("input", "yi-yarim-giris");
      giris.type = "text";
      giris.inputMode = "decimal";
      giris.autocomplete = "off";
      giris.placeholder = "0";
      giris.dataset.yiKapYarim = "1";
      giris.value = b.yarim_lt ? String(b.yarim_lt).replace(".", ",") : "";
      giris.addEventListener("input", () => {
        b.yarim_lt = Number(giris.value.trim().replace(",", ".") || 0);
        b.fabrika = null;
        kapDegisti();
        soruCiz();
        tazele();
        for (const diger of d.ekran.querySelectorAll("[data-yi-kap-yarim]")) {
          diger.closest("label").classList.toggle("gizli", diger !== giris && !diger.value && b.yarim_lt > 0);
        }
      });
      yarimSat.append(el("span", "yi-sayac-alt", "Yarım kalan " + ad + " (kaç litre dolu?)"), giris);
      kutu.append(yarimSat);
    }
    soruCiz();
    kutu.append(soru);
    return kutu;
  }

  function bidonSorusu(s, yarimSayi) {
    return yesilBidonSorusu({
      bidonYesil: fabrikaAmbalajSecenekleri(veri()?.ayar).bidonYesil,
      getirilenAdet: s ? s.bidon_adet : null,
      doluAdet: d.doluAdet,
      yarimLt: yarimSayi,
      reddedildi: d.yesilSoruRed,
      fabrikaAdet: d.yesilFabrikaAdet,
    });
  }

  function y2Ilerle() {
    const s = satirGetir(d.satirId);
    if (!s) {
      y1eDon("Seçilen sıra artık listede yok.");
      return;
    }
    const yag = yagOku(d.tus, s.kg);
    if (yag === null) {
      d.hata = yagSinirMetni("litre", s.kg);
      haberVer("uyari");
      cizEkran();
      return;
    }
    const yarim = yarimOku(d.yarimMetin);
    if (yarim === null) {
      d.hata = "Son bidon (yarım) 0 ile " + YARIM_EN_COK + " lt arasında olmalı.";
      haberVer("uyari");
      cizEkran();
      return;
    }
    if (d.kaplar && (d.kaplar.filter(b=>b.yarim_lt>0).length>1 || d.kaplar.some(b=>
      !Number.isInteger(b.dolu) || b.dolu<0 || b.dolu+Number(b.yarim_lt>0)>200 ||
      !(b.yarim_lt>=0 && b.yarim_lt<b.litre) ||
      (b.fabrika!=null && (!Number.isInteger(b.fabrika) || b.fabrika<0 || b.fabrika>b.dolu+Number(b.yarim_lt>0)))))) {
      d.hata = "Adetleri ve yarım litreyi kontrol edin. Yalnız bir kap yarım olabilir.";
      cizEkran();
      return;
    }
    if (d.kaplar ? d.kaplar.some(b=>kapSor(b) && b.fabrika==null) : bidonSorusu(s, yarim).cevapBekliyor) {
      d.hata = "Fabrikadan verilen bidon sayısını seçin.";
      cizEkran();
      return;
    }
    const uyari = satirDaraBekliyorMu(s) ? null : yagUyarisi(s.kg, yag);
    if (uyari && !onaylandiMi(d.onay, "yag-" + s.id, String(yag))) {
      d.hata = uyari + " Doğruysa yeniden Devam'a bas.";
      haberVer("uyari");
      cizEkran();
      return;
    }
    const hesap = mevcutHesap(s);
    if (hesap.esikAsildi && !d.farkOnay) {
      const imza = [yag, d.doluAdet, yarim, d.teneke16Adet, d.bidon5Adet].join("|");
      if (!onaylandiMi(d.onay, "fark-" + s.id, imza)) {
        d.hata = "Tank ile kırılım arasında " + sayiYaz(Math.abs(hesap.farkLt), 1) + " lt fark var. Tank doğruysa alttaki \"Evet, tank doğru\"ya bas, değilse sayıyı düzelt.";
        haberVer("uyari");
        cizEkran();
        return;
      }
      d.farkOnay = true;
    }
    d.hata = "";
    d.adim = "y4";
    d.y4Ani = Date.now();
    cizEkran();
  }

  async function onaylaVeGonder() {
    // YD37: "Devam"a çift dokunuşun ikincisi, aynı yere gelen Onayla'ya basıp özeti okutmadan kaydetmesin.
    if (gercekDokunus() && Date.now() - Number(d.y4Ani || 0) < ONAY_KORUMA_MS) {
      return;
    }
    const id = d.satirId;
    const goz = veri()?.goz;
    if (d.adim !== "y4") {
      return;
    }
    const ilk = satirGetir(id);
    if (!d.duzenleme && ilk?.durum === "isleniyor" &&
        goz?.atama?.some(a => a.sira_id === id && a.yag_ms == null)) {
      if (!await bitirOnayi(ilk, goz, b.adOf, true) || d.adim !== "y4" || d.satirId !== id) {
        return;
      }
    }
    const s = satirGetir(id);
    const v = veri();
    if (!s || !v) {
      y1eDon("Kayıt bilgisi bulunamadı.");
      return;
    }
    if (!d.duzenleme && s.yag_kg != null) {
      y1eDon("Bu işin yağı başka bir kayıtta girildi. Üzerine yazılmadı.");
      return;
    }
    const karar = dolumKarari(s).tur;
    if (d.duzenleme ? karar !== "duzelt" : !["bitir", "yag_yaz"].includes(karar)) {
      y1eDon("İşin durumu değişti. Yağ kaydedilmedi.");
      return;
    }
    const yag = yagOku(d.tus, s.kg);
    const yarim = yarimOku(d.yarimMetin);
    if (yag === null || yarim === null) {
      d.adim = "y2";
      d.hata = "Yağ miktarını kontrol et.";
      cizEkran();
      return;
    }
    yesilFabrikaKirp();
    const hesap = mevcutHesap(s);
    const dolumPayload = {
      tank_lt: yag,
      bidon_lt: yesilBidonLt(),
      dolu_adet: d.doluAdet,
      yarim_lt: yarim,
      teneke16_adet: d.teneke16Adet,
      bidon5_adet: d.bidon5Adet,
      yesil_fabrika_adet: d.yesilFabrikaAdet,
      fark_onaylandi: hesap.esikAsildi && d.farkOnay ? 1 : 0,
    };
    if (d.kaplar) {
      dolumPayload.bidonlar = d.kaplar.filter(b=>b.dolu || b.yarim_lt)
        .map(({tur_id,dolu,yarim_lt,fabrika})=>({tur_id,dolu,yarim_lt,fabrika:fabrika??0}));
    }
    const smsAcik = Boolean(v.sms && v.sms.acik);
    const smsGidecek = !d.duzenleme && smsAcik && Boolean(s.sms_hazir);
    const islemler = dolumIslemleri(s, yag, dolumPayload);
    for (const is of islemler) {
      const ozet = (is.tur === "baslat" ? "Başlat" : d.duzenleme ? "Yağ düzelt" : "Yağ") + " · kod " + s.kod;
      b.islem(is.tur, s.id, is.yol, is.govde, ozet, { zorla: true });
    }
    haberVer("tamam");
    d.sonKayit = {
      satirId: s.id,
      siraNo: s.sira_no,
      kod: s.kod,
      ad: adYazisi(s),
      kg: s.kg,
      brut_kg: s.brut_kg,
      dara_kg: s.dara_kg,
      yagLt: yag,
      dolum: dolumPayload,
      hesap,
      smsGidecek,
      duzenleme: d.duzenleme,
      bitisMs: s.bitis || Date.now(),
    };
    d.adim = "y5";
    d.hata = "";
    cizEkran();
  }

  function kuyrukHataEkle(karar) {
    if (!karar) {
      return;
    }
    const anahtar = karar.hataKod + ":" + karar.siraId + ":" + karar.islem.tur;
    d.kuyrukHatalari = d.kuyrukHatalari.filter((x) => x.anahtar !== anahtar);
    d.kuyrukHatalari.unshift({ ...karar, anahtar });
    haberVer("uyari");
    if (d.aktif) {
      cizEkran();
    }
  }

  function kuyrukSonucu(sonuclar) {
    if (!Array.isArray(sonuclar)) {
      return;
    }
    for (const s of sonuclar) {
      const karar = kuyrukHataKarari(s);
      if (karar) {
        if (ilkYagCakismasi(karar) && d.adim === "y5" && d.sonKayit?.satirId === karar.siraId) {
          y1eDon();
        }
        kuyrukHataEkle(karar);
      }
    }
  }

  // Onay ile sunucuya ulaşma arasında usta bitirmiş olabilir.
  function ilkYagCakismasi(kayit) {
    return kayit.hataKod === "CAKISMA" && kayit.islem.tur === "bitti" &&
      kayit.islem.govde?.yag_kg != null;
  }

  function kuyrukHataTekrarla(kayit) {
    if (ilkYagCakismasi(kayit)) {
      const satir = satirGetir(kayit.siraId);
      if (dolumKarari(satir).tur !== "yag_yaz") {
        cizEkran();
        return;
      }
      const { yag_kg, dolum } = kayit.islem.govde;
      const [is] = dolumIslemleri(satir, yag_kg, dolum);
      d.kuyrukHatalari = d.kuyrukHatalari.filter(x => x.anahtar !== kayit.anahtar);
      b.islem(is.tur, satir.id, is.yol, is.govde, kayit.islem.ozet, { zorla: true });
      cizEkran();
      return;
    }
    d.kuyrukHatalari = d.kuyrukHatalari.filter((x) => x.anahtar !== kayit.anahtar);
    const yeniGovde =
      kayit.tur === "fark_onay"
        ? farkOnayliTekrarGovde(kayit.islem.govde)
        : { ...(kayit.islem.govde || {}) };
    delete yeniGovde.op_id;
    b.islem(kayit.islem.tur, kayit.islem.id, kayit.islem.yol, yeniGovde, kayit.islem.ozet, { zorla: true });
    cizEkran();
  }

  function kuyrukHatalariniCiz(govde) {
    if (d.kuyrukHatalari.length === 0) {
      return;
    }
    for (const h of d.kuyrukHatalari) {
      const kart = el("div", "yi-kuyruk-hata");
      kart.setAttribute("role", "alert");
      kart.dataset.kuyrukHata = h.anahtar;
      kart.dataset.hataKod = h.hataKod;
      const satir = satirGetir(h.siraId);
      const onEk = satir ? "Sıra " + (satir.sira_no || "–") + " · " : "";
      const cakisma = ilkYagCakismasi(h);
      const ilkYag = cakisma && dolumKarari(satir).tur === "yag_yaz";
      let mesaj = h.mesaj;
      if (ilkYag) {
        mesaj = "İş bitirildi. Girdiğiniz " + sayiYaz(h.islem.govde.yag_kg, 2) + " lt henüz kaydedilmedi.";
      } else if (cakisma && satir?.yag_kg != null) {
        mesaj = "Bu işin yağı zaten girilmiş. Üzerine yazılmadı.";
      }
      kart.append(el("p", "yi-kuyruk-hata-metin", onEk + mesaj));
      const dugmeler = el("div", "yi-kuyruk-hata-dugmeler");
      if (ilkYag || (!cakisma && h.yenidenDenebilir)) {
        const tekrar = dugme(ilkYag ? "Yağı kaydet" : h.yenidenDeneMetni, "ana", () => kuyrukHataTekrarla(h));
        tekrar.dataset.yiKuyrukTekrar = h.hataKod;
        dugmeler.append(tekrar);
      }
      const kapat = dugme("Kapat", "", () => {
        d.kuyrukHatalari = d.kuyrukHatalari.filter((x) => x.anahtar !== h.anahtar);
        cizEkran();
      });
      kapat.dataset.yiKuyrukKapat = h.hataKod;
      dugmeler.append(kapat);
      kart.append(dugmeler);
      govde.append(kart);
    }
  }

  function ustCiz(v) {
    const ust = el("header", "yi-ust");
    const sol = el("div", "yi-ust-sol");
    const fabrika = v && v.yaghane && v.yaghane.ad ? v.yaghane.ad : "Yağhane";
    sol.append(el("p", "yi-fabrika", fabrika), el("h1", "yi-baslik", "Yağcı istasyonu"));
    const cevrimici = b && typeof b.cevrimici === "function" ? b.cevrimici() : true;
    const bekleyen = b && typeof b.kuyrukSayisi === "function" ? b.kuyrukSayisi() : 0;
    const hapYazi = cevrimici
      ? bekleyen > 0
        ? "Bağlı · " + bekleyen + " gönderiliyor"
        : "Bağlı"
      : "Çevrimdışı · " + bekleyen + " bekliyor";
    const hap = el("span", "yi-durum-hap" + (cevrimici ? "" : " cevrimdisi"), hapYazi);
    ust.append(sol, hap);
    return ust;
  }

  function musteriKartCiz(s) {
    const kart = el("div", "yi-musteri-kart");
    const sol = el("div");
    const ad = adYazisi(s);
    sol.append(
      el("div", "yi-musteri-ad", "Sıra " + (s.sira_no || "–") + " · " + (ad || "Kod " + s.kod)),
      el("div", "yi-musteri-detay", tartimYazi(s.kap, s.kasa, s.kg, s) + " · Kod " + s.kod)
    );
    kart.append(sol);
    if (d.duzenleme) {
      kart.append(el("span", "yi-rozet duzelt", "Düzeltme · SMS tekrar gitmez"));
    }
    return kart;
  }

  function listeCiz(kolon, baslik, liste, v) {
    if (!liste.length) {
      return;
    }
    const listeKart = el("section", "yi-kart");
    listeKart.append(el("h2", "yi-kart-baslik", baslik));
    const listEl = el("div", "yi-liste");
    for (const item of liste) {
      const s = item.satir;
      const ad = adYazisi(s);
      const btn = el("button", "yi-satir " + item.rozetSinif);
      btn.type = "button";
      btn.dataset.yiSatir = String(s.id);
      btn.dataset.yiDurum = s.durum;
      const sol = el("div", "yi-satir-sol");
      sol.append(el("div", "yi-sira-no", String(s.sira_no || "–")));
      const bilgi = el("div", "yi-satir-bilgi");
      bilgi.append(
        el("div", "yi-satir-ad", ad || "Kod " + s.kod),
        el("div", "yi-satir-alt", gunNotu(s, v) + tartimYazi(s.kap, s.kasa, s.kg, s) + (ad ? " · Kod " + s.kod : ""))
      );
      sol.append(bilgi);
      btn.append(sol, el("span", "yi-rozet " + item.rozetSinif, item.rozet));
      btn.addEventListener("click", () => {
        if (!item.acilabilir) {
          d.ekran.scrollTop = 0;
          d.uyari = "Sıra " + (s.sira_no || "–") + " henüz havuzda başlatılmamış; önce havuz istasyonunda okutulmalı.";
          haberVer("uyari");
          cizEkran();
          return;
        }
        y2Ac(s, false);
      });
      listEl.append(btn);
    }
    listeKart.append(listEl);
    kolon.append(listeKart);
  }

  function akanKart(akan) {
    const kart = el("section", "yi-kart yi-akan");
    if (!akan) {
      kart.append(el("p", "not", "Şu an yağ akmıyor"));
      return kart;
    }
    const s = akan.satir;
    const detay = "Göz " + akan.gozNo + " · " + akan.dakika + " dk önce başladı";
    kart.append(
      el("h2", "yi-kart-baslik", "ŞU AN YAĞI GELEN"),
      el("strong", "yi-akan-ad", adYazisi(s) || "Kod " + s.kod),
      el("div", "yi-akan-detay", detay),
      el("div", "yi-satir-alt", "Sıra " + s.sira_no + " · " + satirKg(s))
    );
    if (akan.diger) {
      kart.append(el("strong", "yi-diger", akan.diger + " gözü daha var"));
    }
    const gir = dugme("YAĞINI GİR", "ana yi-gir", () => y2Ac(s, false));
    gir.dataset.yiSatir = String(s.id);
    kart.append(gir);
    return kart;
  }

  function y1Ciz(govde, v) {
    govde.classList.add("yi-y1");
    const tumListe = liste();
    adlariCozVeGuncelle(tumListe);
    const gruplar = yagciBolumleri(tumListe, v?.goz, simdiMs());
    const alan = el("div", "yi-bolumler");
    const sol = el("div", "yi-kolon");
    const sag = el("div", "yi-kolon");
    if (gruplar.akisAcik) {
      sol.append(akanKart(gruplar.akan));
    }
    listeCiz(sol, "YAĞI ÖLÇÜLECEK", gruplar.olculecek, v);
    listeCiz(sag, "MALAKSÖRDE", gruplar.malaksor, v);
    listeCiz(sag, "SIRADA / HAVUZDA", gruplar.bekleyen, v);
    if (!gruplar.akan && !gruplar.olculecek.length && !sag.childNodes.length) {
      sag.append(el("p", "yi-kart not", "Makinede ya da sırada bekleyen mal yok."));
    }
    alan.append(sol, sag);
    if (d.uyari) {
      const bant = el("div", "yi-uyari-bant", d.uyari);
      bant.setAttribute("role", "alert");
      bant.id = "yi-uyari";
      govde.append(bant);
    }

    govde.append(alan);
    const okutBtn = dugme(d.okutAcik ? "Etiket okutmayı gizle" : "Etiketi okut", "yi-okut-ana", () => {
      d.okutAcik = !d.okutAcik;
      d.uyari = "";
      if (!d.okutAcik) {
        kameraKapat();
        d.okutKart = null;
      }
      cizEkran();
    });
    okutBtn.id = "yi-okut-ac";
    okutBtn.dataset.yiOkutAc = "1";
    govde.append(okutBtn);

    if (d.okutAcik && !d.okutKart) {
      const okutKart = el("section", "yi-kart yi-okut-panel");
      const kutu = okutmaKutusu({ etiket: "Etiket (QR) ya da 4 haneli kod", ipucu: "Kod", sayisal: true, okut });
      okutKart.append(kutu.kutu);
      d.kamera = kameraDugmesi(okut, (m) => {
        d.uyari = m;
        haberVer("uyari");
        cizEkran();
      });
      if (d.kamera) {
        okutKart.append(d.kamera.kap);
      }
      d.okutKart = okutKart;
      setTimeout(() => kutu.odakla(), 0);
    }

    if (d.okutAcik) {
      govde.append(d.okutKart);
    } else {
      d.okutKart = null;
    }

    const sonKayitlar = yagciSonKayitlarim(tumListe.filter(s => s?.yag_kg != null), v ? v.cihaz : null, simdiMs());
    if (sonKayitlar.length > 0) {
      const sonKart = el("section", "yi-kart");
      sonKart.id = "yi-son-kayitlar";
      sonKart.append(el("h2", "yi-kart-baslik", "Son girdiklerim (10 dk içinde düzelt)"));
      const sonListe = el("div", "yi-liste");
      for (const kayit of sonKayitlar) {
        const s = kayit.satir;
        const ad = adYazisi(s);
        const btn = el("button", "yi-satir");
        btn.type = "button";
        btn.dataset.yiDuzelt = String(s.id);
        const sol = el("div", "yi-satir-sol");
        sol.append(el("div", "yi-sira-no", String(s.sira_no || "–")));
        const bilgi = el("div", "yi-satir-bilgi");
        bilgi.append(
          el("div", "yi-satir-ad", ad || "Kod " + s.kod),
          el("div", "yi-satir-alt", sayiYaz(s.yag_kg, 1) + " lt · " + (satirDaraBekliyorMu(s) ? "Net tartım bekleniyor" : randimanYazisi(s.kg, s.yag_kg)))
        );
        sol.append(bilgi);
        btn.append(sol, el("span", "yi-rozet duzelt", "Düzelt (" + kayit.kalanDk + " dk)"));
        btn.addEventListener("click", () => y2Ac(s, true));
        sonListe.append(btn);
      }
      sonKart.append(sonListe);
      govde.append(sonKart);
    }

    const ozet = yagciGunOzeti(tumListe, v ? v.gun : "", v && v.ayar ? v.ayar.gun_baslangic : "05:00");
    const cubuk = el("section", "yi-ozet-cubuk");
    cubuk.id = "yi-gun-ozet";
    const kutu = (etiket, deger) => {
      const k = el("div", "yi-ozet-kutu");
      k.append(el("div", "yi-ozet-etiket", etiket), el("div", "yi-ozet-deger", deger));
      return k;
    };
    cubuk.append(
      kutu("Bugün yağ", sayiYaz(ozet.toplamYagLt, 1) + " lt"),
      kutu("Ort. randıman", ozet.ortalamaRandimanMetni),
      kutu("Teslim", String(ozet.teslimSayisi))
    );
    govde.append(cubuk);
  }

  function y2Ciz(govde, altCubuk, v) {
    const s = satirGetir(d.satirId);
    if (!s) {
      y1eDon("Sıra kaydı bulunamadı.");
      return;
    }
    govde.append(musteriKartCiz(s));

    const getirilen = bidonOzeti(s.bidon_adet, s.bidon_lt);
    if (getirilen) {
      govde.append(el("p", "not", "Getirilen bidon: " + getirilen));
    }
    const sezonRandiman = v && v.ayar && v.ayar.kabul ? v.ayar.kabul.sezon_randiman : null;
    const bidonUyari = bidonUyarisi({
      netKg: s.kg,
      bidonAdet: s.bidon_adet,
      bidonLt: s.bidon_lt,
      sezonRandiman,
      gercekYagLt: s.yag_kg,
      daraBekliyor: satirDaraBekliyorMu(s),
    });
    if (bidonUyari) {
      const u = el("div", "yi-uyari-bant", bidonUyari.metin);
      u.setAttribute("role", "status");
      govde.append(u);
    }

    const izgara = el("div", "yi-y2-izgara");

    // Sol sütun: tank sayacı ve rakam tuş takımı
    const tankKart = el("section", "yi-kart");
    tankKart.append(el("h2", "yi-kart-baslik", "Tank sayacı (lt)"));
    const gosterge = el("div", "yi-tank-gosterge", (d.tus || "0") + " lt");
    gosterge.id = "yi-tank-gosterge";
    gosterge.setAttribute("aria-live", "polite");
    const hesap = mevcutHesap(s);
    const randSatir = el("div", "yi-randiman-satir", hesap.randimanMetni || "");
    randSatir.id = "yi-randiman";
    const tuslar = el("div", "yi-tuslar");
    for (const t of TUSLAR) {
      const btn = dugme(t, "yi-tus", () => {
        d.tus = tusEkle(d.tus, t);
        d.farkOnay = false;
        onaySifirla();
        d.hata = "";
        cizEkran();
      });
      btn.dataset.yiTus = t;
      if (t === "⌫") {
        btn.setAttribute("aria-label", "Sil");
      }
      tuslar.append(btn);
    }
    tankKart.append(gosterge, randSatir, tuslar);

    // Sağ sütun: bidon kırılımı
    const kirilimKart = el("section", "yi-kart");
    kirilimKart.append(el("h2", "yi-kart-baslik", "Bidon kırılımı (isteğe bağlı)"));
    const bidonLt = yesilBidonLt();

    const doluSatir = el("div", "yi-satir-sayac");
    const doluBilgi = el("div", "yi-sayac-etiket");
    doluBilgi.append(
      el("div", null, "Dolu yeşil bidon"),
      el("div", "yi-sayac-alt", sayiYaz(bidonLt, 1) + " lt / adet")
    );
    const doluKontrol = el("div", "yi-sayac-kontrol");
    const eksi = dugme("−", "yi-arti-eksi", () => {
      if (d.doluAdet > 0) {
        d.doluAdet -= 1;
        yesilFabrikaKirp();
        d.farkOnay = false;
        onaySifirla();
        cizEkran();
      }
    });
    eksi.dataset.yiDoluEksi = "1";
    eksi.setAttribute("aria-label", "Dolu yeşil bidon azalt");
    const doluDeger = el("span", "yi-sayac-deger", String(d.doluAdet));
    doluDeger.id = "yi-dolu-adet";
    const arti = dugme("+", "yi-arti-eksi", () => {
      if (d.doluAdet < ADET_EN_COK) {
        d.doluAdet += 1;
        d.farkOnay = false;
        onaySifirla();
        cizEkran();
      }
    });
    arti.dataset.yiDoluArti = "1";
    arti.setAttribute("aria-label", "Dolu yeşil bidon artır");
    doluKontrol.append(eksi, doluDeger, arti);
    doluSatir.append(doluBilgi, doluKontrol);
    kirilimKart.append(doluSatir);

    let durumKutu = null;
    let ileri = null;
    let soruKutu = null;
    let fabOzet = null;

    const yarimSatir = el("div", "yi-satir-sayac");
    const yarimEtiket = el("label", "yi-sayac-etiket");
    yarimEtiket.htmlFor = "yi-yarim";
    yarimEtiket.append(el("div", null, "Son bidon (yarım)"), el("div", "yi-sayac-alt", "Litre (boş = yok)"));
    const yarimGiris = el("input", "yi-yarim-giris");
    yarimGiris.id = "yi-yarim";
    yarimGiris.type = "text";
    yarimGiris.inputMode = "decimal";
    yarimGiris.autocomplete = "off";
    yarimGiris.placeholder = "0";
    yarimGiris.value = d.yarimMetin;
    yarimGiris.addEventListener("input", () => {
      d.yarimMetin = yarimGiris.value;
      yesilFabrikaKirp();
      d.farkOnay = false;
      onaySifirla();
      d.hata = "";
      const guncelSatir = satirGetir(d.satirId) || s;
      durumKutusunuGuncelle(guncelSatir, durumKutu, ileri, soruKutu, fabOzet);
    });
    yarimSatir.append(yarimEtiket, yarimGiris);
    kirilimKart.append(yarimSatir);

    const secenek = fabrikaAmbalajSecenekleri(v ? v.ayar : null);
    if (secenek.herhangiBiri || d.yesilSoruEvet || d.yesilFabrikaAdet > 0) {
      const fabBtn = dugme("", "yi-fabrika-dugme", () => {
        d.adim = "y3";
        d.hata = "";
        cizEkran();
      });
      fabBtn.id = "yi-fabrika-ac";
      fabOzet = el(
        "span",
        null,
        fabrikaAmbalajOzetMetni(d.teneke16Adet, d.bidon5Adet, d.yesilFabrikaAdet, bidonLt) + " ›"
      );
      fabOzet.id = "yi-fabrika-ozet";
      fabBtn.append(el("span", null, "Fabrikadan teneke / bidon"), fabOzet);
      kirilimKart.append(fabBtn);
    }

    if (d.kaplar) {
      kirilimKart.replaceChildren(el("h2", "yi-kart-baslik", "Dolan bidonlar"));
      const kapDegisti = () => {
        d.farkOnay = false;
        onaySifirla();
        d.hata = "";
      };
      const kullanilan = (b) => b.getirilen > 0 || b.dolu > 0 || b.yarim_lt > 0;
      const gizliKalan = d.kaplar.filter((b) => !kullanilan(b));
      // Müşterinin getirdiği ya da doldurulan kap hep görünür; ötekiler "Başka bidon" ile açılır.
      const acik = d.baskaBidon || gizliKalan.length === d.kaplar.length;
      const sirali = d.kaplar.filter((b) => b.getirilen > 0).concat(d.kaplar.filter((b) => !b.getirilen));
      for (const b of sirali) {
        if (kullanilan(b) || acik) {
          kirilimKart.append(kapSatiri(b, acik, kapDegisti, () => durumKutusunuGuncelle(satirGetir(d.satirId) || s, durumKutu, ileri, soruKutu)));
        }
      }
      if (!acik && gizliKalan.length > 0) {
        const baska = dugme("Başka bidon ›", "yi-fabrika-dugme", () => {
          d.baskaBidon = true;
          cizEkran();
        });
        baska.id = "yi-baska-bidon";
        kirilimKart.append(baska);
      }
    }
    durumKutu = el("div", "yi-kutu-durum gizli");
    durumKutu.id = "yi-durum-kutu";
    durumKutu.setAttribute("role", "status");
    kirilimKart.append(durumKutu);

    izgara.append(tankKart, kirilimKart);
    govde.append(izgara);

    soruKutu = el("div", "yi-yesil-soru gizli");
    soruKutu.id = "yi-yesil-soru";
    soruKutu.setAttribute("role", "status");
    govde.append(soruKutu);

    if (d.hata) {
      const hata = el("div", "hata", d.hata);
      hata.id = "yi-hata";
      hata.setAttribute("role", "alert");
      govde.append(hata);
    }

    const altIc = el("div", "yi-alt-ic");
    const geri = dugme("← Geri", "yi-alt-dugme", () => y1eDon());
    geri.id = "yi-y2-geri";
    ileri = dugme("Devam →", "ana yi-alt-dugme", y2Ilerle);
    ileri.id = "yi-y2-devam";
    altIc.append(geri, ileri);
    altCubuk.append(altIc);

    // Yeni çizilen öğeler henüz d.ekran'a takılmadığı için doğrudan verilir (yoksa her yeniden çizimde kutu gizli kalıyordu).
    durumKutusunuGuncelle(s, durumKutu, ileri, soruKutu, fabOzet);
  }

  function yesilSoruKutusunuGuncelle(s, soruOge) {
    const kutu = soruOge || (d.ekran ? d.ekran.querySelector("#yi-yesil-soru") : null);
    if (!kutu) {
      return;
    }
    const yarim = yarimOku(d.yarimMetin);
    const yarimSayi = yarim === null ? 0 : yarim;
    const soru = bidonSorusu(s, yarimSayi);
    if (!soru.goster) {
      kutu.className = "yi-yesil-soru gizli";
      kutu.textContent = "";
      return;
    }
    kutu.className = "yi-yesil-soru";
    kutu.textContent = "";
    kutu.append(el("p", "yi-yesil-soru-metin", soru.metin));
    const dugmeler = el("div", "yi-yesil-soru-dugmeler");
    if (soru.sayac) {
      const sec = (adet) => {
        d.yesilFabrikaAdet = yesilFabrikaSinirla(adet, d.doluAdet, yarimSayi);
        d.yesilSoruRed = d.yesilFabrikaAdet === 0;
        onaySifirla();
        cizEkran();
      };
      const eksi = dugme("−", "yi-arti-eksi", () => sec(d.yesilFabrikaAdet - 1));
      eksi.id = "yi-y2-eksi";
      eksi.setAttribute("aria-label", "Fabrikadan verilen bidonu azalt");
      eksi.disabled = !d.yesilFabrikaAdet;
      const arti = dugme("+", "yi-arti-eksi", () => sec(d.yesilFabrikaAdet + 1));
      arti.id = "yi-y2-arti";
      arti.setAttribute("aria-label", "Fabrikadan verilen bidonu artır");
      arti.disabled = d.yesilFabrikaAdet >= Math.min(ADET_EN_COK, soru.dolanKap);
      const yok = dugme("Hiçbiri, hepsi müşterinin", "yi-yesil-soru-dugme", () => sec(0));
      yok.id = "yi-y2-hicbiri";
      const sayac = el("div", "yi-sayac-kontrol");
      sayac.append(eksi, el("span", "yi-sayac-deger", soru.cevapBekliyor ? "?" : String(d.yesilFabrikaAdet)), arti);
      dugmeler.append(sayac, yok);
      kutu.append(dugmeler);
      return;
    }
    const evetBtn = dugme("Evet, fabrikadan", "ana yi-yesil-soru-dugme", () => {
      d.yesilFabrikaAdet = yesilFabrikaSinirla(soru.fark, d.doluAdet, yarimSayi);
      d.yesilSoruEvet = true;
      d.yesilSoruRed = false;
      cizEkran();
    });
    evetBtn.id = "yi-yesil-evet";
    evetBtn.dataset.yiYesilEvet = "1";
    const hayirBtn = dugme("Hayır, çiftçinin", "yi-yesil-soru-dugme", () => {
      d.yesilFabrikaAdet = 0;
      d.yesilSoruRed = true;
      cizEkran();
    });
    hayirBtn.id = "yi-yesil-hayir";
    hayirBtn.dataset.yiYesilHayir = "1";
    dugmeler.append(evetBtn, hayirBtn);
    kutu.append(dugmeler);
  }

  function durumKutusunuGuncelle(s, kutuOge, ileriOge, soruOge, fabOzetOge) {
    const kutu = kutuOge || (d.ekran ? d.ekran.querySelector("#yi-durum-kutu") : null);
    const ileri = ileriOge || (d.ekran ? d.ekran.querySelector("#yi-y2-devam") : null);
    const fabOzet = fabOzetOge || (d.ekran ? d.ekran.querySelector("#yi-fabrika-ozet") : null);
    if (fabOzet) {
      fabOzet.textContent =
        fabrikaAmbalajOzetMetni(d.teneke16Adet, d.bidon5Adet, d.yesilFabrikaAdet, yesilBidonLt()) + " ›";
    }
    if (!d.kaplar) yesilSoruKutusunuGuncelle(s, soruOge);
    if (!kutu && !ileri) {
      return;
    }
    const hesap = mevcutHesap(s);
    if (kutu) {
      if (!hesap.kirilimGirildi) {
        kutu.className = "yi-kutu-durum gizli";
        kutu.textContent = "";
      } else if (hesap.tutar) {
        kutu.className = "yi-kutu-durum tutar";
        kutu.textContent = "✓ " + hesap.ozetMetni;
      } else {
        kutu.className = "yi-kutu-durum uyari";
        kutu.textContent = "⚠ " + hesap.ozetMetni;
      }
    }
    if (ileri) {
      if (hesap.esikAsildi && !hesap.tasan && !d.farkOnay) {
        ileri.textContent = d.onay["fark-" + s.id] ? "Evet, tank doğru · Devam" : "Tank doğru";
      } else {
        ileri.textContent = "Devam →";
      }
    }
  }

  function y3Ciz(govde, altCubuk, v) {
    const s = satirGetir(d.satirId);
    if (!s) {
      y1eDon("Sıra kaydı bulunamadı.");
      return;
    }
    govde.append(musteriKartCiz(s));

    const secenek = fabrikaAmbalajSecenekleri(v ? v.ayar : null);
    const kart = el("section", "yi-kart");
    kart.append(el("h2", "yi-kart-baslik", "Fabrikadan teneke / bidon"));

    if (secenek.teneke16) {
      const satir = el("div", "yi-satir-sayac");
      satir.append(el("div", "yi-sayac-etiket", "16 lt teneke"));
      const k = el("div", "yi-sayac-kontrol");
      const eksi = dugme("−", "yi-arti-eksi", () => {
        if (d.teneke16Adet > 0) {
          d.teneke16Adet -= 1;
          d.farkOnay = false;
          onaySifirla();
          cizEkran();
        }
      });
      eksi.dataset.yiT16Eksi = "1";
      const val = el("span", "yi-sayac-deger", String(d.teneke16Adet));
      val.id = "yi-t16-adet";
      const arti = dugme("+", "yi-arti-eksi", () => {
        if (d.teneke16Adet < ADET_EN_COK) {
          d.teneke16Adet += 1;
          d.farkOnay = false;
          onaySifirla();
          cizEkran();
        }
      });
      arti.dataset.yiT16Arti = "1";
      k.append(eksi, val, arti);
      satir.append(k);
      kart.append(satir);
    }

    if (secenek.bidon5) {
      const satir = el("div", "yi-satir-sayac");
      satir.append(el("div", "yi-sayac-etiket", "5 lt bidon"));
      const k = el("div", "yi-sayac-kontrol");
      const eksi = dugme("−", "yi-arti-eksi", () => {
        if (d.bidon5Adet > 0) {
          d.bidon5Adet -= 1;
          d.farkOnay = false;
          onaySifirla();
          cizEkran();
        }
      });
      eksi.dataset.yiB5Eksi = "1";
      const val = el("span", "yi-sayac-deger", String(d.bidon5Adet));
      val.id = "yi-b5-adet";
      const arti = dugme("+", "yi-arti-eksi", () => {
        if (d.bidon5Adet < ADET_EN_COK) {
          d.bidon5Adet += 1;
          d.farkOnay = false;
          onaySifirla();
          cizEkran();
        }
      });
      arti.dataset.yiB5Arti = "1";
      k.append(eksi, val, arti);
      satir.append(k);
      kart.append(satir);
    }

    const yesilSatirGoster = secenek.bidonYesil || d.yesilSoruEvet || d.yesilFabrikaAdet > 0;
    if (yesilSatirGoster) {
      const bidonLt = yesilBidonLt();
      const yarim = yarimOku(d.yarimMetin);
      const yesilUst = Math.min(ADET_EN_COK, yesilKapSayisi(d.doluAdet, yarim === null ? 0 : yarim));
      yesilFabrikaKirp();
      const satir = el("div", "yi-satir-sayac");
      const etiket = el("div", "yi-sayac-etiket");
      etiket.append(
        el("div", null, sayiYaz(bidonLt, 1) + " lt yeşil bidon (fabrikadan)"),
        el(
          "div",
          "yi-sayac-alt",
          yesilUst > 0 ? "En fazla " + yesilUst + " (doldurulan yeşil kap)" : "Önce kırılımda yeşil bidon girin"
        )
      );
      satir.append(etiket);
      const k = el("div", "yi-sayac-kontrol");
      const eksi = dugme("−", "yi-arti-eksi", () => {
        if (d.yesilFabrikaAdet > 0) {
          d.yesilFabrikaAdet -= 1;
          if (d.yesilFabrikaAdet === 0) {
            d.yesilSoruRed = true;
          }
          cizEkran();
        }
      });
      eksi.dataset.yiYesilEksi = "1";
      eksi.disabled = d.yesilFabrikaAdet <= 0;
      const val = el("span", "yi-sayac-deger", String(d.yesilFabrikaAdet));
      val.id = "yi-yesil-adet";
      const arti = dugme("+", "yi-arti-eksi", () => {
        if (d.yesilFabrikaAdet < yesilUst) {
          d.yesilFabrikaAdet += 1;
          cizEkran();
        }
      });
      arti.dataset.yiYesilArti = "1";
      arti.disabled = d.yesilFabrikaAdet >= yesilUst;
      k.append(eksi, val, arti);
      satir.append(k);
      kart.append(satir);
    }

    govde.append(kart);

    const kilit = el(
      "div",
      "yi-kilit-kutu",
      "🔒 Yağcı fiyat görmez ve değiştiremez. Seçilen teneke ve bidon adetleri ofis teslim ekranına hazır aktarılır."
    );
    kilit.id = "yi-fiyat-kilit";
    govde.append(kilit);

    const altIc = el("div", "yi-alt-ic tek");
    const don = dugme("← Kırılıma dön", "ana yi-alt-dugme", () => {
      d.adim = "y2";
      cizEkran();
    });
    don.id = "yi-y3-don";
    altIc.append(don);
    altCubuk.append(altIc);
  }

  function y4Ciz(govde, altCubuk, v) {
    const s = satirGetir(d.satirId);
    if (!s) {
      y1eDon("Sıra kaydı bulunamadı.");
      return;
    }
    const hesap = mevcutHesap(s);
    const ad = adYazisi(s);
    const partiNo = partiNoOlustur(simdiMs(), s.sira_no, v ? v.gun : "");

    const kart = el("section", "yi-kart");
    kart.append(el("h2", "yi-kart-baslik", "Onay özeti"));
    const ul = el("ul", "yi-ozet-liste");
    const ekle = (etiket, deger) => {
      const li = el("li");
      li.append(el("span", null, etiket), el("strong", null, deger));
      ul.append(li);
    };
    ekle("Müşteri", "Sıra " + (s.sira_no || "–") + " · " + (ad || "Kod " + s.kod));
    ekle("Zeytin", satirKg(s));
    ekle("Çıkan yağ (tank)", sayiYaz(hesap.tankLt, 2) + " lt" + (hesap.randimanMetni ? " (" + hesap.randimanMetni + ")" : ""));
    ekle("Kırılım", hesap.detay || kirilimOzetSatiri(hesap, d.yesilFabrikaAdet));
    if (hesap.esikAsildi && d.farkOnay) {
      ekle("Tank farkı", sayiYaz(Math.abs(hesap.farkLt), 1) + " lt (Tank doğru onaylandı)");
    }
    ekle("Parti no", partiNo);
    ekle(
      "Ofis bidon etiketi",
      hesap.kapSayisi > 0 ? hesap.kapSayisi + " adet etiket sıraya girecek" : "Kırılım girilmedi (etiket yok)"
    );
    kart.append(ul);
    govde.append(kart);

    const secenek = fabrikaAmbalajSecenekleri(v ? v.ayar : null);
    if (d.yesilFabrikaAdet > 0 && !secenek.bidonYesil) {
      const fiyatsizNot = el("div", "yi-uyari-bant", "Yeşil bidon: fiyat ayarlı değil, ofis elle girer.");
      fiyatsizNot.id = "yi-yesil-fiyatsiz-not";
      fiyatsizNot.setAttribute("role", "status");
      govde.append(fiyatsizNot);
    }

    const smsAcik = Boolean(v && v.sms && v.sms.acik);
    const smsGidecek = !d.duzenleme && smsAcik && Boolean(s.sms_hazir);
    if (d.duzenleme) {
      govde.append(el("div", "yi-sms-kapali", "Düzeltmede SMS tekrar gönderilmez (henüz gönderilmediyse güncel litre ile gider)."));
    } else if (!smsAcik) {
      govde.append(el("div", "yi-sms-kapali", "SMS gitmeyecek (Otomatik SMS kapalı)."));
    } else if (!s.sms_hazir) {
      govde.append(el("div", "yi-sms-kapali", "SMS gitmeyecek (üreticinin SMS izni veya kayıtlı numarası yok)."));
    } else {
      const metin = sikimBittiSmsMetni({
        fabrika: v && v.yaghane ? v.yaghane.ad : "Yağhane",
        ad,
        kg: s.kg,
        brut_kg: s.brut_kg,
        dara_kg: s.dara_kg,
        yagLt: hesap.tankLt,
        kod: s.kod,
        kabulAcik: true,
        istasyonAcik: Boolean(v && v.ayar && v.ayar.istasyon && v.ayar.istasyon.acik),
        kopru: Boolean(v && v.sms && v.sms.kopru),
      });
      const smsKutu = el("section", "yi-sms-kutu");
      smsKutu.id = "yi-sms-onizleme";
      smsKutu.append(
        el("strong", null, "Gidecek SMS önizlemesi"),
        el("p", "yi-sms-metin", metin),
        el("p", "not", smsSayfaOzeti(metin))
      );
      govde.append(smsKutu);
    }

    const altIc = el("div", "yi-alt-ic");
    const duzelt = dugme("← Düzelt", "yi-alt-dugme", () => {
      d.adim = "y2";
      cizEkran();
    });
    duzelt.id = "yi-y4-geri";
    const gonderBtn = dugme(smsGidecek ? "Onayla ve SMS gönder" : "Onayla ve kaydet", "ana yi-alt-dugme", onaylaVeGonder);
    gonderBtn.id = "yi-onayla-gonder";
    altIc.append(duzelt, gonderBtn);
    altCubuk.append(altIc);
  }

  function y5Ciz(govde, altCubuk, v) {
    const k = d.sonKayit;
    if (!k) {
      y1eDon();
      return;
    }
    const basari = el("section", "yi-y5-basari");
    basari.setAttribute("role", "status");
    const tartim = satirGetir(k.satirId) || k;
    const rand = satirDaraBekliyorMu(tartim) ? "Net tartım bekleniyor" : randimanYazisi(tartim.kg, k.yagLt);
    basari.append(
      el("h2", null, k.duzenleme ? "✓ Düzeltme kaydedildi" : "✓ Kaydedildi"),
      el("p", null, "Sıra " + (k.siraNo || "–") + " · " + sayiYaz(k.yagLt, 2) + " lt" + (rand ? " · " + rand : ""))
    );
    govde.append(basari);

    const bilgiKart = el("section", "yi-kart");
    const ul = el("ul", "yi-ozet-liste");
    const ekle = (etiket, deger) => {
      const li = el("li");
      li.append(el("span", null, etiket), el("strong", null, deger));
      ul.append(li);
    };
    ekle(
      "SMS",
      k.duzenleme
        ? "Tekrar gönderilmez"
        : k.smsGidecek
          ? "Gönderim sırasına alındı"
          : "Gönderilmeyecek"
    );
    if (!k.duzenleme) {
      ekle("TV çağrısı", "Sarı ekran: " + (k.siraNo || "–") + " · OFİSE GELİN (20 sn, sonra bir kez daha)");
    }
    if (k.hesap.detay) ekle("Kırılım",k.hesap.detay);
    if (k.hesap.kapSayisi > 0) {
      ekle("Ofis etiket kuyruğu", k.hesap.kapSayisi + " adet yağ etiketi hazır");
    }
    if (k.dolum.teneke16_adet > 0 || k.dolum.bidon5_adet > 0 || k.dolum.yesil_fabrika_adet > 0) {
      ekle(
        "Fabrikadan kap",
        fabrikaAmbalajOzetMetni(
          k.dolum.teneke16_adet,
          k.dolum.bidon5_adet,
          k.dolum.yesil_fabrika_adet,
          k.dolum.bidon_lt
        ) + " → ofise aktarıldı"
      );
    }
    bilgiKart.append(ul);
    govde.append(bilgiKart);

    const canliSatir = satirGetir(k.satirId);
    const izin = canliSatir ? dolumDuzeltilebilirMi(canliSatir, v ? v.cihaz : null, simdiMs()) : { ok: false, neden: "teslim_veya_durum" };
    // Kayıt gönderildikten sonra sunucunun dolum kaydı (cihaz_id) bir sonraki yenilemede gelir; o ana kadar
    // yerel kopyada cihaz_id yoktur. Bu arada da kendi 10 dakikası içinde düzeltme açık kalır (sunucu yine denetler).
    const sunucuDolumYok = Boolean(canliSatir && (!canliSatir.dolum || canliSatir.dolum.cihaz_id === null || canliSatir.dolum.cihaz_id === undefined));
    const yerelPencere = Boolean(
      canliSatir &&
        !canliSatir.teslim &&
        Date.now() < k.bitisMs + 10 * 60 * 1000 &&
        (canliSatir.bekliyor || sunucuDolumYok)
    );
    const duzeltAcik = izin.ok || yerelPencere;
    const kapaliYazi = izin.neden === "sure_doldu" ? "Düzelt (süre doldu)" : "Düzeltmeyi ofis yapar";

    const altIc = el("div", "yi-alt-ic");
    const duzeltBtn = dugme(
      duzeltAcik ? "Düzelt" + (izin.ok ? " (" + izin.kalanDk + " dk)" : "") : kapaliYazi,
      "yi-alt-dugme",
      () => {
        if (!canliSatir || !duzeltAcik) {
          d.uyari = duzeltmeUyariMetni(izin.neden);
          cizEkran();
          return;
        }
        y2Ac(canliSatir, true);
      }
    );
    duzeltBtn.id = "yi-y5-duzelt";
    duzeltBtn.disabled = !duzeltAcik;
    const siradaki = dugme("Sıradaki müşteri →", "ana yi-alt-dugme", () => {
      d.sonKayit = null;
      y1eDon();
    });
    siradaki.id = "yi-y5-siradaki";
    altIc.append(duzeltBtn, siradaki);
    altCubuk.append(altIc);
  }

  function yagSeridiCiz(v) {
    const gelen = yagaGidenGoz(v && v.goz, liste());
    if (!gelen) {
      return null;
    }
    adlariCozVeGuncelle([gelen.satir]);
    const isim = adYazisi(gelen.satir) || ("Sıra " + (gelen.satir.sira_no || "–"));
    const serit = el("div", "yi-yag-serit", "Şu an yağı gelen: " + isim + " · göz " + gelen.atama.goz_no);
    serit.id = "yi-yag-serit";
    serit.setAttribute("role", "status");
    return serit;
  }

  function cizEkran() {
    if (!d.aktif || !d.ekran || typeof document === "undefined") {
      return;
    }
    const v = veri();
    const yenile = d.adim === "y1" && d.ekran.querySelector(".yi-y1");
    const kaydirma = yenile ? d.ekran.scrollTop : 0;
    const odak = document.activeElement;
    const secim = odak?.dataset;
    const etiket = d.okutKart?.querySelector(".okutma-giris");
    const imlec = etiket && odak === etiket ? [etiket.selectionStart, etiket.selectionEnd] : null;
    d.ekran.textContent = "";
    d.ekran.append(ustCiz(v));
    const serit = d.adim === "y1" ? null : yagSeridiCiz(v);
    if (serit) {
      d.ekran.append(serit);
    }

    const govde = el("div", "yi-govde");
    kuyrukHatalariniCiz(govde);
    const altCubuk = el("div", "yi-alt-cubuk");

    if (d.adim === "y1") {
      y1Ciz(govde, v);
    } else if (d.adim === "y2") {
      y2Ciz(govde, altCubuk, v);
    } else if (d.adim === "y3") {
      y3Ciz(govde, altCubuk, v);
    } else if (d.adim === "y4") {
      y4Ciz(govde, altCubuk, v);
    } else if (d.adim === "y5") {
      y5Ciz(govde, altCubuk, v);
    }

    d.ekran.append(govde);
    if (altCubuk.childNodes.length > 0) {
      d.ekran.append(altCubuk);
    }
    if (yenile) {
      let hedef = odak;
      if (secim?.yiSatir) {
        hedef = govde.querySelector('[data-yi-satir="' + secim.yiSatir + '"]');
      } else if (secim?.yiDuzelt) {
        hedef = govde.querySelector('[data-yi-duzelt="' + secim.yiDuzelt + '"]');
      } else if (secim?.yiOkutAc) {
        hedef = govde.querySelector("#yi-okut-ac");
      }
      if (hedef && (hedef !== odak || imlec)) {
        hedef.focus?.({ preventScroll: true });
      }
      if (imlec) {
        etiket.setSelectionRange?.(...imlec);
      }
      d.ekran.scrollTop = kaydirma;
    } else if (d.adim === "y1") {
      d.ekran.scrollTop = 0;
    }
    // YD38: basık ekranda uyarı ya da bidon sorusu alttaki düğme çubuğunun arkasında kalmasın.
    const gorunsun = d.adim === "y2" ? d.ekran.querySelector("#yi-hata") || d.ekran.querySelector("#yi-yesil-soru:not(.gizli)") : null;
    if (gorunsun && typeof gorunsun.scrollIntoView === "function") {
      gorunsun.scrollIntoView({ block: "center" });
    }
  }

  function kapat() {
    if (!d.aktif) {
      return;
    }
    d.aktif = false;
    d.okutKart = null;
    kameraKapat();
    uyanik.birak();
    if (d.ekran) {
      d.ekran.remove();
      d.ekran = null;
    }
    if (typeof document !== "undefined" && document.documentElement && document.documentElement.classList) {
      document.documentElement.classList.remove("yagci-istasyon-acik");
    }
  }

  function ciz() {
    const v = veri();
    if (!yagciIstasyonAcikMi(v)) {
      kapat();
      return false;
    }
    if (typeof document === "undefined" || !document.body) {
      return false;
    }
    stilYukle();
    if (!d.aktif) {
      d.aktif = true;
      d.adim = "y1";
      uyanik.ac();
    }
    if (document.documentElement && document.documentElement.classList) {
      document.documentElement.classList.add("yagci-istasyon-acik");
    }
    if (!d.ekran) {
      const ekran = el("section", "yi-ekran");
      ekran.id = "yagci-istasyon";
      ekran.setAttribute("aria-label", "Yağcı istasyonu");
      document.body.append(ekran);
      d.ekran = ekran;
    }
    // Y2'de yazarken arka plan 15 sn yenilemesi odak/yazıyı bozmasın
    const odak = document.activeElement;
    if (d.adim === "y2" && odak && odak.id === "yi-yarim") {
      return true;
    }
    cizEkran();
    return true;
  }

  return {
    ciz,
    aktifMi: () => d.aktif,
    kuyrukSonucu,
    kuyrukHataEkle,
    durumAl: () => ({
      aktif: d.aktif,
      adim: d.adim,
      satirId: d.satirId,
      tus: d.tus,
      doluAdet: d.doluAdet,
      yarimMetin: d.yarimMetin,
      teneke16Adet: d.teneke16Adet,
      bidon5Adet: d.bidon5Adet,
      yesilFabrikaAdet: d.yesilFabrikaAdet,
      yesilSoruEvet: d.yesilSoruEvet,
      yesilSoruRed: d.yesilSoruRed,
      farkOnay: d.farkOnay,
      kuyrukHatalari: d.kuyrukHatalari.slice(),
    }),
  };
}
