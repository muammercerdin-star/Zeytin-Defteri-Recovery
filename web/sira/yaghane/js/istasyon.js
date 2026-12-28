import { ustaAc, ustaKapat, gozPanelVerisi } from "./gozPanel.js";
import { asama, yagaGidenGoz } from "./gozHesap.js";
// İstasyon ve Malaksör birlikte kapalıysa serbest tablette yalnız liste görünür.
// Havuz: etiket okutulunca mevcut "başlat" işlemi (isteğe bağlı havuz/göz ile), 10 sn "Geri al" = mevcut "geri".
// Dolum: etiket okutulunca yağ girilir; mevcut "bitti" (yağla) / "yag" işlemleri. Hepsi havuzcunun çevrimdışı
// kuyruğundan geçer (islem). Okutulan link ya da kod sunucuya gönderilmez; eşleştirme /gun listesinde yapılır.
import { KAP_ADI, kg, dugme, el, onaylandiMi, yagSinirMetni, yagUyarisi } from "./ortak.js";
import { bidonOzeti, bidonUyarisi, satirDaraBekliyorMu } from "./kabulHesap.js";
import { ekranUyanik, haberVer, kameraDugmesi, okutmaKutusu } from "./okutma.js";
import {
  HER_SEFER, dolumIslemleri, dolumKarari, havuzKarari, havuzOku, havuzYaz, istasyonAcikMi, istasyonOku, istasyonYaz, istasyonSecenekleri,
  okutulanCoz, onundeUyarisi, satirBul, tusEkle, yagOku, yerAdimlari, yerYazisi,
} from "./okutmaHesap.js";
import { yagciIstasyonAcikMi } from "./yagciHesap.js";

export function eskiHavuzListesiniSil(depo, rol) {
  if (rol !== "havuz") {
    return;
  }
  try {
    const v = JSON.parse(depo.getItem("zs_son_liste"));
    if (v?.cihaz?.rol === "havuz" && v.havuz_bicim === 1) {
      return;
    }
  } catch {
    // Bozuk kayıt da çevrimdışı kullanılamaz.
  }
  depo.removeItem("zs_son_liste");
}

const GERI_AL_SN = 10;
const BILGI_MS = 4000;
const TUSLAR = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ",", "0", "⌫"];
const ADLAR = { liste: "Liste", havuz: "Havuz", malaksor: "Malaksör", dolum: "Dolum" };

/**
 * b: { depo, veri(), liste(), adOf(s), islem(tur, id, yol, govde, ozet), yagBirimi(), mesaj(metin, tur) }.
 * Dönen: { ciz() } — havuzcu her çizimde çağırır (seçiciyi ve modu ayara göre günceller).
 */
export function istasyonKur(b) {
  const $ = (id) => document.getElementById(id);
  const uyanik = ekranUyanik();
  const d = {
    mod: "liste",
    adim: "okut",
    satir: null,
    havuz: null,
    onay: {},
    tus: "",
    zaman: null,
    kamera: null,
  };

  function ayar() {
    const v = b.veri();
    return v ? v.ayar : null;
  }

  function istasyonAyari() {
    const a = ayar();
    return (a && a.istasyon) || { havuz_sayisi: 1, goz_sayisi: 0 };
  }

  function birimYazi() {
    return b.yagBirimi() === "kg" ? "kg" : "litre";
  }

  function sayiYaz(n) {
    return Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
  }

  function zamanlayiciSil() {
    if (d.zaman) {
      clearInterval(d.zaman);
      clearTimeout(d.zaman);
      d.zaman = null;
    }
  }

  function adimaGec(adim) {
    d.okuma = null;
    zamanlayiciSil();
    if (d.kamera) {
      d.kamera.kapat();
      d.kamera = null;
    }
    d.adim = adim;
    cizEkran();
  }

  function okutmaya() {
    d.satir = null;
    d.havuz = null;
    d.tus = "";
    d.onay = {};
    adimaGec("okut");
  }

  function bilgi(metin, tur) {
    d.bilgi = { metin, tur };
    haberVer(tur === "tamam" ? "tamam" : "uyari");
    adimaGec("bilgi");
    d.zaman = setTimeout(okutmaya, BILGI_MS);
  }

  function havuzBilgisi(s, metin) {
    const onEk = isimliHavuz() ? "" : siraAdi(s) + " ";
    bilgi(onEk + metin, "uyari");
  }

  function siraAdi(s) {
    return "Sıra " + (s.sira_no || "–");
  }

  // ---------------------------------------------------------------- seçici

  function seciciCiz(kap) {
    kap.textContent = "";
    kap.append(el("span", "istasyon-sec-etiket", "Bu tablet:"));
    for (const m of istasyonSecenekleri(b.veri()?.goz, kilitliRolBul())) {
      const db = dugme(ADLAR[m], m === d.mod ? "ana istasyon-sec-dugme" : "istasyon-sec-dugme", () => modSec(m));
      db.setAttribute("aria-pressed", m === d.mod ? "true" : "false");
      kap.append(db);
    }
  }

  function modSec(m) {
    istasyonYaz(b.depo, m);
    ciz();
  }

  // ---------------------------------------------------------------- okutma

  function okut(metin) {
    d.okuma = Symbol();
    const okunan = okutulanCoz(metin);
    if (!okunan) {
      bilgi("Etiket okunamadı. Etiketteki 4 haneli kodu kutuya yaz.", "uyari");
      return;
    }
    const v = b.veri();
    const satir = satirBul(b.liste(), okunan, v ? v.gun : "");
    if (d.mod === "havuz") {
      havuzOkut(satir);
      return;
    }
    dolumOkut(satir);
  }

  async function havuzOkut(satir) {
    const karar = havuzKarari(b.liste(), satir);
    if (karar.tur === "yok") {
      bilgi("Bu etiket bugünkü sırada yok.", "uyari");
      return;
    }
    d.satir = satir;
    if (karar.tur === "iptal") {
      havuzBilgisi(satir, "iptal edilmiş; hiçbir şey değişmedi.");
      return;
    }
    if (karar.tur === "zaten_islemde") {
      if (b.veri()?.goz) {
        const okuma = d.okuma;
        const metin = await islemAsamasi(satir, b.yenile);
        if (okuma === d.okuma && d.aktif === "havuz") {
          bilgi(metin, "uyari");
        }
        return;
      }
      const yer = yerYazisi(satir);
      havuzBilgisi(satir, "bu mal zaten işlemde" + (yer ? " (" + yer + ")" : "") + ". Hiçbir şey değişmedi.");
      return;
    }
    if (karar.tur === "zaten_bitti") {
      havuzBilgisi(satir, "bu mal zaten bitti. Hiçbir şey değişmedi.");
      return;
    }
    if (karar.onunde.length > 0) {
      d.onundeMetni = onundeUyarisi(satir, karar.onunde);
      haberVer("uyari");
      adimaGec("onunde");
      return;
    }
    havuzAdimi();
  }

  function havuzAdimi() {
    const ist = istasyonAyari();
    const tablet = havuzOku(b.depo, ist.havuz_sayisi);
    const adimlar = yerAdimlari(ayar(), tablet);
    if (adimlar.havuz) {
      adimaGec("havuz");
      return;
    }
    d.havuz = Number(ist.havuz_sayisi) > 1 ? tablet : null;
    gozAdimi();
  }

  function gozAdimi() {
    if (!b.veri()?.goz && yerAdimlari(ayar(), 1).goz) {
      adimaGec("goz");
      return;
    }
    baslat(null);
  }

  function baslat(goz) {
    const s = d.satir;
    const govde = {};
    if (d.havuz) {
      govde.havuz_no = d.havuz;
    }
    if (goz) {
      govde.goz_no = goz;
    }
    b.islem("baslat", s.id, "/api/yaghane/sira/" + s.id + "/baslat", govde, "Başlat · kod " + s.kod);
    d.yer = yerYazisi({ havuz_no: govde.havuz_no, goz_no: govde.goz_no });
    d.geriKalan = GERI_AL_SN;
    haberVer("tamam");
    adimaGec("basladi");
    d.zaman = setInterval(() => {
      d.geriKalan -= 1;
      if (d.geriKalan <= 0) {
        okutmaya();
        return;
      }
      const g = $("istasyon-geri");
      if (g) {
        g.textContent = "Geri al (" + d.geriKalan + ")";
      }
    }, 1000);
  }

  function geriAl() {
    const s = d.satir;
    b.islem("geri", s.id, "/api/yaghane/sira/" + s.id + "/geri", { beklenen: "isleniyor" }, "Başlatma geri alındı · kod " + s.kod);
    havuzBilgisi(s, "geri alındı; yeniden sırada.");
  }

  function kilitliRolBul() {
    const v = b.veri();
    return v && v.destek !== true && v.cihaz && (v.cihaz.rol === "havuz" || v.cihaz.rol === "dolum") ? v.cihaz.rol : null;
  }

  function dolumOkut(satir) {
    const karar = dolumKarari(satir);
    if (karar.tur === "yok") {
      bilgi("Bu etiket bugünkü sırada yok.", "uyari");
      return;
    }
    if (karar.tur === "iptal") {
      bilgi(siraAdi(satir) + " iptal edilmiş; hiçbir şey değişmedi.", "uyari");
      return;
    }
    if (karar.tur === "teslim_edildi") {
      bilgi(siraAdi(satir) + " teslim edilmiş; yağ buradan değiştirilmez.", "uyari");
      return;
    }
    if (karar.tur === "havuzsuz" && kilitliRolBul() === "dolum") {
      bilgi(siraAdi(satir) + " henüz havuzda başlatılmamış; önce havuz istasyonunda okutulmalı.", "uyari");
      return;
    }
    d.satir = satir;
    d.mevcut = karar.tur === "duzelt" ? karar.mevcut : null;
    d.tus = d.mevcut ? String(d.mevcut).replace(".", ",") : "";
    d.onay = {};
    if (karar.tur === "havuzsuz") {
      haberVer("uyari");
      adimaGec("havuzsuz");
      return;
    }
    adimaGec("tus");
  }

  function onayla() {
    const s = d.satir;
    const yag = yagOku(d.tus, s.kg);
    const hata = $("istasyon-hata");
    if (yag === null) {
      hata.textContent = yagSinirMetni(birimYazi(), s.kg);
      hata.classList.remove("gizli");
      haberVer("uyari");
      return;
    }
    const uyari = yagUyarisi(s.kg, yag);
    if (uyari && !onaylandiMi(d.onay, "yag-" + s.id, String(yag))) {
      hata.textContent = uyari + " Doğruysa yeniden Onayla'ya bas.";
      hata.classList.remove("gizli");
      haberVer("uyari");
      return;
    }
    for (const is of dolumIslemleri(s, yag)) {
      b.islem(is.tur, s.id, is.yol, is.govde, (is.tur === "baslat" ? "Başlat" : "Yağ") + " · kod " + s.kod);
    }
    bilgi(siraAdi(s) + " — yağ yazıldı: " + sayiYaz(yag) + " " + birimYazi() + ".", "tamam");
  }

  // ---------------------------------------------------------------- çizim

  function buyukDugmeler(sayi, onEk, sec) {
    const kap = el("div", "istasyon-secimler");
    for (let i = 1; i <= sayi; i += 1) {
      kap.append(dugme(onEk + " " + i, "ana istasyon-buyuk", () => sec(i)));
    }
    return kap;
  }

  function isimliHavuz() {
    return kilitliRolBul() === "havuz" && b.veri().cihaz.anahtarli;
  }

  function havuzBaslik(s) {
    const kart = el("div", "istasyon-kart havuz-kimlik");
    const isim = el("strong", "istasyon-ad", siraAdi(s));
    const ayrinti = el("div");
    const no = el("small");
    const tur = Object.hasOwn(KAP_ADI, s.kap) ? KAP_ADI[s.kap] : "";
    const kap = tur && s.kap !== "dokme" && s.kasa > 0 ? s.kasa + " " + tur : tur;
    const brut = s.brut_kg != null && s.dara_kg == null;
    const kilo = brut ? kg(s.brut_kg) + " brüt" : kg(s.kg);
    kart.append(isim, el("div", "", [kap, kilo].filter(Boolean).join(" · ")), ayrinti, no);
    Promise.all([
      b.adOf(s).catch(() => ""),
      b.plakaOf(s).catch(() => ""),
      b.yerOf(s).catch(() => ""),
    ]).then(([ad, plaka, yer]) => {
      if (ad) {
        isim.textContent = ad;
        no.textContent = siraAdi(s);
      }
      ayrinti.textContent = [plaka, yer].filter(Boolean).join(" · ");
    });
    return kart;
  }

  function kartBaslik(s) {
    if (isimliHavuz()) {
      return havuzBaslik(s);
    }
    const k = el("div", "istasyon-kart");
    k.append(el("div", "istasyon-no", siraAdi(s)), el("div", "istasyon-kod", "Kod " + s.kod));
    const ad = el("div", "istasyon-ad");
    k.append(ad);
    // Ad yalnız bu cihazda fabrika anahtarı varsa çözülür; yoksa hiç gösterilmez.
    Promise.resolve(b.adOf(s)).then((x) => {
      ad.textContent = x || "";
    }).catch(() => {});
    return k;
  }

  function okutCiz(ic) {
    const ust = d.mod === "havuz" ? "Havuza giren malın etiketini okut" : "Dolumdaki malın etiketini okut";
    ic.append(el("p", "istasyon-yonerge", ust));
    const kutu = okutmaKutusu({ etiket: "Etiket (QR) ya da 4 haneli kod", ipucu: "Kod", sayisal: true, okut });
    ic.append(kutu.kutu);
    d.kamera = kameraDugmesi(okut, (m) => bilgi(m, "uyari"));
    if (d.kamera) {
      ic.append(d.kamera.kap);
    }
    setTimeout(() => kutu.odakla(), 0);
  }

  function tusCiz(ic) {
    const s = d.satir;
    ic.append(kartBaslik(s));
    const bidonYazi = bidonOzeti(s.bidon_adet, s.bidon_lt);
    if (bidonYazi) {
      ic.append(el("p", "istasyon-not", "Getirilen bidon: " + bidonYazi));
    }
    const a = ayar();
    const sezonRandiman = a && a.kabul ? a.kabul.sezon_randiman : null;
    const bidonUyari = bidonUyarisi({
      netKg: s.kg,
      bidonAdet: s.bidon_adet,
      bidonLt: s.bidon_lt,
      sezonRandiman,
      gercekYagLt: s.yag_kg,
      daraBekliyor: satirDaraBekliyorMu(s),
    });
    if (bidonUyari) {
      const u = el("p", "istasyon-bidon-uyari", bidonUyari.metin);
      u.setAttribute("role", "status");
      ic.append(u);
    }
    if (d.mevcut) {
      ic.append(el("p", "istasyon-not", "Yağı zaten yazılmış (" + sayiYaz(d.mevcut) + " " + birimYazi() + "). Düzeltebilirsin; SMS yeniden gitmez."));
    }
    const gosterge = el("div", "istasyon-gosterge", (d.tus || "0") + " " + birimYazi());
    gosterge.setAttribute("aria-live", "polite");
    ic.append(gosterge);
    const tuslar = el("div", "istasyon-tuslar");
    for (const t of TUSLAR) {
      const db = dugme(t, "istasyon-tus", () => {
        d.tus = tusEkle(d.tus, t);
        gosterge.textContent = (d.tus || "0") + " " + birimYazi();
        $("istasyon-hata").classList.add("gizli");
      });
      if (t === "⌫") {
        db.setAttribute("aria-label", "Sil");
      }
      tuslar.append(db);
    }
    ic.append(tuslar);
    const hata = el("div", "hata gizli");
    hata.id = "istasyon-hata";
    hata.setAttribute("role", "alert");
    ic.append(hata);
    const alt = el("div", "dugmeler istasyon-alt");
    alt.append(dugme("Vazgeç", "istasyon-buyuk", okutmaya), dugme("Onayla", "ana istasyon-buyuk", onayla));
    ic.append(alt);
  }

  function cizEkran() {
    const kap = $("istasyon");
    if (!kap) {
      return;
    }
    kap.textContent = "";
    if (kilitliRolBul() === "havuz" && !b.veri().cihaz.anahtarli) {
      kap.append(el("div", "havuz-davet", "İsimler için patrondan yeni davet isteyin."));
    }
    if (d.mod === "malaksor") {
      const sec = el("nav", "usta-sec");
      seciciCiz(sec);
      kap.append(sec);
      ustaAc(kap, b, () => haberVer("uyari"));
      return;
    }
    const ust = el("div", "istasyon-ust");
    ust.append(el("h1", "istasyon-baslik", d.mod === "havuz" ? "Havuz istasyonu" : "Dolum istasyonu"));
    if (!kilitliRolBul()) {
      const sec = el("div", "istasyon-sec");
      seciciCiz(sec);
      ust.append(sec);
    } else if (kilitliRolBul() === "havuz" && b.veri()?.goz) {
      const sec = el("nav", "usta-sec");
      seciciCiz(sec);
      ust.append(sec);
    }
    const ist = istasyonAyari();
    if (d.mod === "havuz" && Number(ist.havuz_sayisi) > 1) {
      const tablet = havuzOku(b.depo, ist.havuz_sayisi);
      const yazi = tablet === HER_SEFER ? "her okutmada sorulur" : tablet ? "Havuz " + tablet : "seçilmedi";
      const satir = el("div", "istasyon-tablet-havuz", "Bu tablet: " + yazi + " ");
      satir.append(dugme("Değiştir", "kucuk", () => adimaGec("tablet_havuz")));
      ust.append(satir);
    }
    kap.append(ust);
    if (d.mod === "dolum") {
      const gelen = yagaGidenGoz(b.veri()?.goz, b.liste());
      if (gelen) {
        const serit = el("div", "istasyon-yag-serit", "Şu an yağı gelen: " + siraAdi(gelen.satir) + " · göz " + gelen.atama.goz_no);
        serit.id = "istasyon-yag-serit";
        serit.setAttribute("role", "status");
        kap.append(serit);
        Promise.resolve(b.adOf(gelen.satir))
          .then((coz) => {
            if (coz) {
              serit.textContent = "Şu an yağı gelen: " + coz + " · göz " + gelen.atama.goz_no;
            }
          })
          .catch(() => {});
      }
    }
    const ic = el("div", "istasyon-ic");
    kap.append(ic);
    if (d.mod === "havuz" && Number(ist.havuz_sayisi) > 1 && havuzOku(b.depo, ist.havuz_sayisi) === null && d.adim === "okut") {
      d.adim = "tablet_havuz";
    }
    if (d.adim === "tablet_havuz") {
      ic.append(el("p", "istasyon-yonerge", "Bu tablet hangi havuzda?"));
      ic.append(buyukDugmeler(Number(ist.havuz_sayisi), "Havuz", (i) => {
        havuzYaz(b.depo, i);
        okutmaya();
      }));
      ic.append(dugme("Her okutmada sor", "istasyon-buyuk", () => {
        havuzYaz(b.depo, HER_SEFER);
        okutmaya();
      }));
      return;
    }
    if (d.adim === "okut") {
      okutCiz(ic);
      return;
    }
    if (d.adim === "bilgi") {
      const k = el("div", "istasyon-bilgi " + (d.bilgi.tur === "tamam" ? "tamam" : "uyari"), d.bilgi.metin);
      k.setAttribute("role", d.bilgi.tur === "tamam" ? "status" : "alert");
      if (isimliHavuz() && d.satir) {
        ic.append(havuzBaslik(d.satir));
      }
      ic.append(k, dugme("Tamam", "istasyon-buyuk", okutmaya));
      return;
    }
    if (d.adim === "onunde") {
      ic.append(kartBaslik(d.satir), el("p", "istasyon-uyari", d.onundeMetni));
      const alt = el("div", "dugmeler istasyon-alt");
      alt.append(dugme("Vazgeç", "istasyon-buyuk", okutmaya), dugme("Evet, başlat", "ana istasyon-buyuk", havuzAdimi));
      ic.append(alt);
      return;
    }
    if (d.adim === "havuz") {
      ic.append(kartBaslik(d.satir), el("p", "istasyon-yonerge", "Hangi havuz?"));
      ic.append(buyukDugmeler(Number(ist.havuz_sayisi), "Havuz", (i) => {
        d.havuz = i;
        gozAdimi();
      }));
      ic.append(dugme("Vazgeç", "istasyon-buyuk", okutmaya));
      return;
    }
    if (d.adim === "goz") {
      ic.append(kartBaslik(d.satir), el("p", "istasyon-yonerge", "Hangi malaksör gözü?"));
      ic.append(buyukDugmeler(Number(ist.goz_sayisi), "Göz", (i) => baslat(i)));
      ic.append(dugme("Vazgeç", "istasyon-buyuk", okutmaya));
      return;
    }
    if (d.adim === "basladi") {
      const k = el("div", "istasyon-bilgi tamam");
      k.setAttribute("role", "status");
      if (isimliHavuz()) {
        ic.append(havuzBaslik(d.satir));
        k.append(el("div", "", b.veri()?.goz ? "Havuzda" : "İşleme alındı"));
      } else {
        k.append(el("div", "istasyon-no", siraAdi(d.satir) + (b.veri()?.goz ? " · Havuzda" : " — işleme alındı")));
      }
      if (d.yer) {
        k.append(el("div", "istasyon-yer", d.yer));
      }
      ic.append(k);
      const alt = el("div", "dugmeler istasyon-alt");
      const geri = dugme("Geri al (" + d.geriKalan + ")", "istasyon-buyuk", geriAl);
      geri.id = "istasyon-geri";
      alt.append(geri, dugme("Sonraki", "ana istasyon-buyuk", okutmaya));
      ic.append(alt);
      return;
    }
    if (d.adim === "havuzsuz") {
      ic.append(kartBaslik(d.satir), el("p", "istasyon-uyari", "Bu mal havuza okutulmamış, yine de bitireyim mi?"));
      const alt = el("div", "dugmeler istasyon-alt");
      alt.append(dugme("Vazgeç", "istasyon-buyuk", okutmaya), dugme("Evet, devam", "ana istasyon-buyuk", () => adimaGec("tus")));
      ic.append(alt);
      return;
    }
    if (d.adim === "tus") {
      tusCiz(ic);
    }
  }

  /**
   * Seçici (#istasyon-sec, başlığın altında) ve tam ekran istasyon (#istasyon, body'de) yalnız akış ilk kez açık
   * görülünce oluşturulur; havuzcu.html değişmez, ayar kapalıyken DOM bugünküyle aynıdır.
   */
  function ogeleriKur() {
    const kilitli = Boolean(kilitliRolBul());
    if ($("istasyon") && (kilitli || $("istasyon-sec"))) {
      return true;
    }
    const ust = document.querySelector("main .ust");
    if (!ust) {
      return false;
    }
    if (!kilitli && !$("istasyon-sec")) {
      const sec = el("div", "istasyon-sec gizli");
      sec.id = "istasyon-sec";
      sec.setAttribute("role", "group");
      sec.setAttribute("aria-label", "Bu tabletin istasyonu");
      ust.after(sec);
    }
    if (!$("istasyon")) {
      const ekran = el("section", "istasyon gizli");
      ekran.id = "istasyon";
      ekran.setAttribute("aria-live", "polite");
      document.body.append(ekran);
    }
    return true;
  }

  /** Ayara ve cihaz seçimine göre seçiciyi ve modu kurar. Ayar kapalıyken hiçbir şey görünmez (bugünkü ekran). */
  function ciz() {
    if (yagciIstasyonAcikMi(b.veri())) {
      ustaKapat();
      const ekran = $("istasyon");
      if (ekran) {
        ekran.classList.add("gizli");
        ekran.textContent = "";
      }
      document.body.classList.remove("istasyon-acik");
      if (d.aktif) {
        d.aktif = null;
        zamanlayiciSil();
        if (d.kamera) {
          d.kamera.kapat();
          d.kamera = null;
        }
        uyanik.birak();
      }
      return;
    }
    const kilitliRol = kilitliRolBul();
    const goz = b.veri()?.goz;
    const acik = Boolean(kilitliRol || goz) || istasyonAcikMi(ayar());
    if (!acik && !$("istasyon")) {
      return;
    }
    if (!ogeleriKur()) {
      return;
    }
    const seciciKap = $("istasyon-sec");
    const ekran = $("istasyon");
    const mod = istasyonOku(b.depo, ayar(), goz, kilitliRol);
    ekran.classList.toggle("usta", mod === "malaksor");
    if (mod !== "malaksor") {
      ustaKapat();
    }
    const anahtarli = b.veri()?.cihaz?.anahtarli;
    const degisti = d.goz !== Boolean(goz) || d.rol !== kilitliRol || d.anahtarli !== anahtarli;
    d.anahtarli = anahtarli;
    d.rol = kilitliRol;
    d.goz = Boolean(goz);
    if (kilitliRol && seciciKap) {
      seciciKap.remove();
    } else if (seciciKap) {
      seciciKap.classList.toggle("gizli", !acik);
      if (acik) {
        d.mod = mod;
        seciciCiz(seciciKap);
      } else {
        seciciKap.textContent = "";
      }
    }
    const akis = Boolean(b.veri()?.goz) && mod === "havuz";
    ekran.classList.toggle("goz-akis", akis);
    if (akis && d.adim === "goz") {
      okutmaya();
    }
    const istasyonModu = acik && mod !== "liste";
    ekran.classList.toggle("gizli", !istasyonModu);
    document.body.classList.toggle("istasyon-acik", istasyonModu);
    if (!istasyonModu) {
      if (d.aktif) {
        d.aktif = null;
        zamanlayiciSil();
        if (d.kamera) {
          d.kamera.kapat();
          d.kamera = null;
        }
        ekran.textContent = "";
        uyanik.birak();
      }
      return;
    }
    if (d.aktif === "malaksor" && mod === d.aktif && !degisti) {
      void gozPanelVerisi(b.veri());
    } else if (d.aktif !== mod || degisti) {
      d.aktif = mod;
      d.mod = mod;
      uyanik.ac();
      okutmaya();
    }
  }

  return { ciz };
}

export async function islemAsamasi(satir, yenile) {
  let veri;
  try {
    veri = await yenile?.();
  } catch {
    return "zaten işlemde";
  }
  const yeni = veri?.sira?.find(s => s.id === satir.id && s.durum === "isleniyor");
  if (!veri?.goz || !["havuzda", "malaksorde"].includes(yeni?.asama)) {
    return "zaten işlemde";
  }
  return "zaten " + asama(yeni).toLocaleLowerCase("tr");
}
