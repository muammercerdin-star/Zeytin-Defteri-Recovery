import { satirKg } from "./ortak.js";
import { secici } from "./bidon.js";
// YD12.1 + YD14 — Kantar istasyon ekranı (K1 → K_PLAKA → K2 → K3 → K5 ve K1 → K4 → K5).
// Yalnız cihaz rolü "kantar" ve kabul akışı açıkken (ayar.kabul.acik === true) açılır.
// CSP uyumlu: satır içi stil ve HTML yok; plaka, araç ve köy önerileri yalnız tarayıcıda çözülmüş yerel veriden üretilir.
import { adSifrele, aracTuruSifrele, maskeSifrele, plakaSifrele, yerSifrele } from "./anahtar.js";
import { adMaskele } from "./maske.js";
import { k1SonKayitlarim } from "./izHesap.js";
import { sonIki, telefonDuzelt } from "./telefon.js";
import {
  ARAC_TURLERI,
  acikAracDurumuBul,
  aracBaslikEtiketi,
  bosAgirlikSapmaKontrol,
  farkTartimHesapla,
  kalanMalTahmini,
  kayitliAracOzeti,
  parcaliTutarlilikKontrol,
} from "./aracHesap.js";
import {
  aracBosAgirlikGuncelle,
  aracBulPlaka,
  aracKaydetYeni,
  aracListesiAl,
  aracTuruAlKabul,
} from "./aracPanel.js";
import {
  KABUL_KAPLAR,
  KABUL_KAP_ETIKET,
  bidonUyarisi,
  boxDaraHesapla,
  kabulParcaGovdesi,
  satirDaraBekliyorMu,
} from "./kabulHesap.js";
import { kabulPlakaHaritasiAl, kabulPlakasi, kabulYerHaritasiAl, kabulYeri } from "./kabulPanel.js";
import { plakaBicimle, sayiOku } from "./kantar.js";
import { brutDenetle, gelisYazisi } from "./kantarBekleyen.js";
import {
  ISTASYON_BIDON_LT,
  K5_DONUS_SN,
  aracKaydedilenler,
  bidonSecimGuncelle,
  daraOnayKontrol,
  eskiMusteriOnerileri,
  formKirliMi,
  k1Bekleyenler,
  k1GunOzeti,
  k2TasinanEslesirMi,
  k3KayitKontrol,
  k4AracSecimiUygula,
  k4DaraListesi,
  kayitliBosKg,
  k4OnayEtiketi,
  k4SmsBilgiMetni,
  k5SmsDurumu,
  kantarIstasyonAcikMi,
  kiloTusEkle,
  plakaGecenSefer,
  sonKoyOnerileri,
  sonPlakaOnerileri,
} from "./kantarIstasyonHesap.js";
import {
  bosCagriEkle,
  kantarBaglan,
  kantarIndeksAl,
  kantarKararliOku,
  kantarPlakaHafizaKaydet,
  kantarPlakaHaritasiAl,
  kantarPlakasi,
  kiloDinle,
  kiloOku,
} from "./kantarPanel.js";
import { ureticiListesiAl } from "./kasa.js";
import { islemKimligi } from "./kuyruk.js";
import { adKutusuBagla } from "./adKutusu.js";
import { api, dugme, el, kg, listeliLink, saat } from "./ortak.js";
import { smsKayitGonderKabul } from "./sms.js";
import { smsAcikMi } from "./smsHesap.js";
import { belirsizKutusuKur, formuKilitle, tekSeferOlustur } from "./tekSeferGonder.js";

const TUS_DUZENI = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Temizle", "0", "⌫"];

function kgSayi(n) {
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
}

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function kiloMetinYaz(oge, metin) {
  oge.textContent = "";
  const parcalar = String(metin || "").split(/(\d[\d.,]* kg)/g);
  for (let i = 0; i < parcalar.length; i++) {
    const p = parcalar[i];
    if (!p) {
      continue;
    }
    if (i % 2 === 1) {
      oge.append(el("span", "ki-kg", p));
    } else {
      oge.append(document.createTextNode(p));
    }
  }
  return oge;
}

function elKg(etiket, sinif, metin) {
  const oge = el(etiket, sinif);
  kiloMetinYaz(oge, metin);
  return oge;
}

function bosKPlaka() {
  return {
    plaka: "",
    akis: "",
    akisDegistirildi: false,
    turSecim: "Traktör",
    turElle: "",
    turKullaniciSecti: false,
    kaydetAraci: false,
  };
}

function bosK2(secim = {}) {
  return {
    plaka: secim.plaka || "",
    akis: secim.akis === "parcali" ? "parcali" : "dokme",
    tur: secim.tur || "",
    kayitliArac: secim.kayitliArac || null,
    brut: "",
    tartimKaynak: "ELLE",
    brutOnay: null,
    brutSoru: null,
  };
}

function bosK3(kabul, plaka, onDoldur = null, ek = {}) {
  const dokme = Boolean(kabul && kabul.tur === "dokme");
  let sonTartimKg = null;
  if (!dokme && kabul) {
    if (kabul.son_tartim_kg !== undefined && kabul.son_tartim_kg !== null) {
      sonTartimKg = Number(kabul.son_tartim_kg);
    } else if (kabul.brut_kg !== undefined && kabul.brut_kg !== null) {
      sonTartimKg = Number(kabul.brut_kg);
    }
  }
  const farkMusait = !dokme && sonTartimKg !== null && sonTartimKg > 0;
  return {
    kabul: kabul || null,
    dokme,
    plaka: plaka || "",
    kayitliArac: ek.kayitliArac || null,
    aracTur: ek.aracTur || "",
    sonTartimKg,
    tartimYontemi: farkMusait ? "fark" : "kucuk_kantar",
    kayitliBosKullan: false,
    ad: onDoldur && onDoldur.ad ? String(onDoldur.ad) : "",
    ureticiId: onDoldur && onDoldur.ureticiId ? Number(onDoldur.ureticiId) : null,
    tel: "",
    smsOnay: false,
    yer: onDoldur && onDoldur.koy ? String(onDoldur.koy) : "",
    yerGirisAcik: Boolean(onDoldur && onDoldur.koy),
    kap: dokme ? "dokme" : "box",
    adet: 1,
    yeniAgirlik: "",
    tartilan: "",
    tartimKaynak: "ELLE",
    bidon: { secim: {}, lt: null, adet: 0, toplamLt: 0 },
    tusAcik: !kiloOku().bagli,
    kaydedilenler: [],
    kuyruklananSms: 0,
    sonEtiket: null,
    iptalOnayAcik: false,
    tutarsizOnay: null,
    kapatSonKayit: null,
    belirsizMod: null,
  };
}

function bosK4(secimAnahtari = null) {
  return {
    secimAnahtari,
    dara: "",
    tartimKaynak: "ELLE",
    listeAcik: !secimAnahtari,
  };
}

function aracAnahtari(oge) {
  if (!oge) {
    return "";
  }
  return oge.kaynak + ":" + oge.id;
}

/**
 * Kantar istasyon ekranını kurar ve yaşam döngüsü arayüzünü döndürür.
 * yardim: { durum, yukle, mesajGoster, adOf, defter }
 */
export function kantarIstasyonKur(yardim = {}) {
  const st = {
    yardim,
    veri: null,
    anahtarDurumu: null,
    aktif: false,
    kok: null,
    ekran: "K1",
    vazgecOnayAcik: false,
    k1IptalOnayId: null,
    mesaj: null,
    mesajZamanlayici: null,
    gonderiliyor: false,
    kilitliIs: 0,
    kPlaka: bosKPlaka(),
    k2: bosK2(),
    k2Tasinan: null,
    k1KiloDuzelt: null,
    k3: bosK3(null, ""),
    k4: bosK4(null),
    kDuzelt: null,
    k5: null,
    k5Kalan: K5_DONUS_SN,
    k5Zamanlayici: null,
    k5Durdu: false,
    kiloAbonelikKapat: null,
    adlar: new Map(),
    smsBilgi: new Map(),
    ts: {
      kPlaka: tekSeferOlustur(),
      k2: tekSeferOlustur(),
      k3Parca: tekSeferOlustur(),
      k3Kapat: tekSeferOlustur(),
      k1Brut: tekSeferOlustur(),
      k4: tekSeferOlustur(),
      kDuzelt: tekSeferOlustur(),
      kabulIptal: tekSeferOlustur(),
      bosAgirlik: tekSeferOlustur(),
    },
  };

  function herhangiGonderiliyor() {
    if (st.gonderiliyor || st.kilitliIs > 0) {
      return true;
    }
    return Object.values(st.ts).some((t) => t.gonderiliyorMu());
  }

  function herhangiBelirsiz() {
    return Object.values(st.ts).some((t) => t.belirsizMi());
  }

  function ekranBelirsizTakip() {
    if (st.ekran === "K_PLAKA") {
      return st.ts.kPlaka.belirsizMi() ? st.ts.kPlaka : null;
    }
    if (st.ekran === "K2") {
      return st.ts.k2.belirsizMi() ? st.ts.k2 : null;
    }
    if (st.ekran === "K3") {
      if (st.ts.k3Kapat.belirsizMi()) {
        return st.ts.k3Kapat;
      }
      if (st.ts.k3Parca.belirsizMi()) {
        return st.ts.k3Parca;
      }
      return st.ts.kabulIptal.belirsizMi() ? st.ts.kabulIptal : null;
    }
    if (st.ekran === "K4") {
      return st.ts.k4.belirsizMi() ? st.ts.k4 : null;
    }
    if (st.ekran === "K_DUZELT") {
      return st.ts.kDuzelt.belirsizMi() ? st.ts.kDuzelt : null;
    }
    if (st.ekran === "K1") {
      if (st.ts.k1Brut.belirsizMi()) {
        return st.ts.k1Brut;
      }
      return st.ts.kabulIptal.belirsizMi() ? st.ts.kabulIptal : null;
    }
    if (st.ekran === "K5") {
      return st.ts.bosAgirlik.belirsizMi() ? st.ts.bosAgirlik : null;
    }
    return null;
  }

  function kilitDegisimiUygula(kilitli) {
    st.gonderiliyor = Boolean(kilitli);
    if (st.kok) {
      formuKilitle(st.kok, Boolean(kilitli) || st.kilitliIs > 0 || herhangiBelirsiz());
    }
  }

  /**
   * Kayıt sunucuya yazıldıktan sonraki bekleme (liste yenileme, SMS) boyunca form kilitli kalır. Açık kalırsa eski form
   * ekrandayken ikinci dokunuş yeni op_id ile ikinci kayıt açar.
   */
  async function kilitliBekle(is) {
    st.kilitliIs += 1;
    kilitDegisimiUygula(st.gonderiliyor);
    try {
      return await is();
    } finally {
      st.kilitliIs -= 1;
      kilitDegisimiUygula(st.gonderiliyor);
    }
  }

  function kilitliYukle() {
    return kilitliBekle(() => st.yardim.yukle());
  }

  /** Belirsiz kayıt var ama ekranda kutusu yoksa (satır listeden düştü, ekran değişti) çıkışsız kalınmasın. */
  async function genelYenidenDene(takip) {
    const sonuc = await takip.gonder({ kilitDegisti: kilitDegisimiUygula, cagir: api });
    if (sonuc.durum !== "kesin") {
      ciz();
      return;
    }
    const r = sonuc.yanit;
    await belirsizVazgecK1();
    if (r.status >= 200 && r.status < 300) {
      bildirimGoster("Bekleyen kayıt tamamlandı; listeden kontrol et.", "tamam");
      return;
    }
    bildirimGoster((r.body && r.body.mesaj) || "Bekleyen kayıt yapılamadı; listeden kontrol et.", "uyari");
  }

  function kutusuzBelirsizGoster() {
    if (!st.kok || !herhangiBelirsiz() || st.kok.querySelector("[data-ts-belirsiz]")) {
      return;
    }
    const takip = Object.values(st.ts).find((t) => t.belirsizMi());
    const govde = st.kok.querySelector(".ki-govde") || st.kok;
    const kutu = kiBelirsizKutusu(takip, () => genelYenidenDene(takip));
    if (govde.firstChild && typeof govde.insertBefore === "function") {
      govde.insertBefore(kutu, govde.firstChild);
      return;
    }
    govde.append(kutu);
  }

  async function belirsizVazgecK1() {
    st.k1KiloDuzelt = null;
    st.k1IptalOnayId = null;
    st.kDuzelt = null;
    if (st.yardim && st.yardim.yukle) {
      await kilitliYukle();
    }
    ekranaGec("K1");
  }

  function kiBelirsizKutusu(takip, onYenidenDene, onVazgec) {
    return belirsizKutusuKur({
      takip,
      onYenidenDene,
      onVazgec: onVazgec || belirsizVazgecK1,
      onDurumDegisti: () => ciz(),
      ekSinif: "ki-belirsiz",
      anaDugmeSinif: "ki-cip secili",
      ikincilDugmeSinif: "ki-cip",
    });
  }

  function kisaAd() {
    return st.veri && st.veri.yaghane ? st.veri.yaghane.kisa_ad : "";
  }

  function fabrikaAdi() {
    return st.veri && st.veri.yaghane ? st.veri.yaghane.ad : "Yağhane";
  }

  function kabulAyari() {
    return (st.veri && st.veri.ayar && st.veri.ayar.kabul) || {};
  }

  function aracGocVar() {
    return Boolean(st.veri && st.veri.ayar && st.veri.ayar.arac && st.veri.ayar.arac.goc);
  }

  function anahtarlarAl() {
    const d = st.yardim && st.yardim.durum ? st.yardim.durum : {};
    return {
      ad: d.anahtar || null,
      liste: d.listeHam || null,
      veri: d.veriAnahtar || null,
      plaka: d.plakaAnahtar || null,
      yer: d.yerAnahtar || null,
      arac: d.aracAnahtar || null,
    };
  }

  function birlesikPlakaHaritasi() {
    const h = new Map();
    const a = kantarPlakaHaritasiAl();
    if (a instanceof Map) {
      for (const [k, v] of a.entries()) {
        if (v) {
          h.set(k, v);
        }
      }
    }
    const b = kabulPlakaHaritasiAl();
    if (b instanceof Map) {
      for (const [k, v] of b.entries()) {
        if (v) {
          h.set(k, v);
        }
      }
    }
    return h;
  }

  function plakaBul(nesne) {
    if (!nesne) {
      return "";
    }
    return kabulPlakasi(nesne) || kantarPlakasi(nesne) || "";
  }

  function aracBasligiBul(kabulVeyaSatir, plaka, varsayilan) {
    const kayitli = plaka ? aracBulPlaka(plaka) : null;
    if (kayitli) {
      return aracBaslikEtiketi(kayitli, plaka, varsayilan);
    }
    const cozulmusTur = kabulVeyaSatir ? aracTuruAlKabul(kabulVeyaSatir) : "";
    if (cozulmusTur) {
      return aracBaslikEtiketi(cozulmusTur, plaka, varsayilan);
    }
    if (plaka) {
      return varsayilan === "Parçalı araç" ? "Parçalı · " + plaka : plaka;
    }
    return varsayilan;
  }

  function adBul(satir) {
    if (!satir) {
      return "";
    }
    if (st.adlar.has(satir.id)) {
      return st.adlar.get(satir.id) || "";
    }
    if (satir.ad_sifreli && st.adlar.has(satir.ad_sifreli)) {
      return st.adlar.get(satir.ad_sifreli) || "";
    }
    return "";
  }

  function mesajTemizle() {
    st.mesaj = null;
    if (st.mesajZamanlayici) {
      clearTimeout(st.mesajZamanlayici);
      st.mesajZamanlayici = null;
    }
  }

  function bildirimGoster(metin, tur = "hata") {
    mesajTemizle();
    st.mesaj = { metin, tur };
    const bant = st.kok ? st.kok.querySelector("[data-ki-mesaj]") : null;
    if (bant) {
      bant.textContent = metin;
      bant.className = "ki-mesaj " + tur;
      bant.classList.remove("gizli");
    } else {
      ciz();
    }
    st.mesajZamanlayici = setTimeout(() => {
      st.mesaj = null;
      const guncel = st.kok ? st.kok.querySelector("[data-ki-mesaj]") : null;
      if (guncel) {
        guncel.textContent = "";
        guncel.classList.add("gizli");
      }
    }, 7000);
  }

  function k5ZamanlayiciDurdur(kullaniciDurdurdu = false) {
    if (st.k5Zamanlayici) {
      clearInterval(st.k5Zamanlayici);
      st.k5Zamanlayici = null;
    }
    if (kullaniciDurdurdu) {
      st.k5Durdu = true;
      const sayac = st.kok ? st.kok.querySelector("[data-ki-k5-sayac]") : null;
      if (sayac) {
        sayac.textContent = "Otomatik dönüş durduruldu";
      }
    }
  }

  function k5ZamanlayiciBaslat() {
    k5ZamanlayiciDurdur(false);
    if (st.k5 && st.k5.bosGuncelle && st.k5.bosGuncelle.durum === "bekliyor") {
      return;
    }
    st.k5Kalan = K5_DONUS_SN;
    st.k5Durdu = false;
    st.k5Zamanlayici = setInterval(() => {
      if (!st.aktif || st.ekran !== "K5") {
        k5ZamanlayiciDurdur(false);
        return;
      }
      st.k5Kalan -= 1;
      if (st.k5Kalan <= 0) {
        k5ZamanlayiciDurdur(false);
        ekranaGec("K1");
        return;
      }
      const sayac = st.kok ? st.kok.querySelector("[data-ki-k5-sayac]") : null;
      if (sayac) {
        sayac.textContent = st.k5Kalan + " sn sonra ana ekrana dönülür";
      }
    }, 1000);
  }

  function formAcikOzelligiGuncelle() {
    if (!st.kok) {
      return;
    }
    const formEkrani =
      st.aktif &&
      (st.ekran === "K_PLAKA" ||
        st.ekran === "K2" ||
        st.ekran === "K3" ||
        st.ekran === "K4" ||
        st.ekran === "K_DUZELT");
    if (formEkrani) {
      st.kok.setAttribute("data-form-acik", "1");
    } else {
      st.kok.removeAttribute("data-form-acik");
    }
  }

  function ekranaGec(yeniEkran) {
    if (st.ekran === "K5" && yeniEkran !== "K5") {
      k5ZamanlayiciDurdur(false);
    }
    st.ekran = yeniEkran;
    st.vazgecOnayAcik = false;
    if (yeniEkran !== "K1") {
      st.k1IptalOnayId = null;
      st.k1KiloDuzelt = null;
    }
    if (yeniEkran === "K1") {
      // YD22 (3): ana ekrana dönülünce K2'den taşınan kilo silinir; bir sonraki araca asla geçmez.
      st.k2Tasinan = null;
    }
    mesajTemizle();
    formAcikOzelligiGuncelle();
    ciz();
    if (yeniEkran === "K5") {
      k5ZamanlayiciBaslat();
    }
  }

  /**
   * Kantar tableti etiket basmaz (kullanıcı kararı, 14.12.2026): etiket ofis bilgisayarından,
   * ofis panelindeki "Basılacak etiketler" listesinden basılır.
   */
  function guvenliEtiketBas() {
    return false;
  }

  function etiketBilgisiKur({ siraNo, kod, ad, kap, kasa, kgDeger, brutKg, zaman, token, bidonAdet, bidonLt, daraBekliyor, yagKg }) {
    const ayar = kabulAyari();
    const uy = bidonUyarisi({
      netKg: kgDeger,
      bidonAdet,
      bidonLt,
      sezonRandiman: ayar.sezon_randiman,
      gercekYagLt: yagKg,
      daraBekliyor: Boolean(daraBekliyor),
    });
    const listeHam = anahtarlarAl().liste;
    const origin = typeof window !== "undefined" && window.location ? window.location.origin : "";
    const link = token && origin ? listeliLink(origin + "/s/" + token, listeHam) : "";
    return {
      kisaAd: kisaAd(),
      siraNo,
      kod,
      ad,
      kap,
      kasa,
      kg: kgDeger,
      brutKg: daraBekliyor ? brutKg : null,
      zaman: zaman || Date.now(),
      link,
      kapOzet:bidonAdet ? bidonAdet+" bidon · "+(bidonAdet*bidonLt).toLocaleString("tr-TR")+" lt" : "",
      bidonEksikLt: uy ? uy.eksikLt : 0,
    };
  }

  function canliKiloGuncelle() {
    if (!st.kok || !st.aktif) {
      return;
    }
    const d = kiloOku();
    const degerEl = st.kok.querySelector("[data-ki-canli-deger]");
    if (degerEl) {
      degerEl.textContent = d.bagli && d.kg !== null ? kgSayi(d.kg) + " kg" : "—";
    }
    const bantEl = st.kok.querySelector(".ki-canli-bant");
    if (bantEl) {
      bantEl.classList.toggle("kapali", !d.bagli);
    }
    const altEl = st.kok.querySelector("[data-ki-canli-alt]");
    if (altEl) {
      if (!d.bagli) {
        altEl.textContent = "Kantar bağlı değil · elle giriş";
      } else if (d.kararli) {
        altEl.textContent = "Kantar sabit";
      } else {
        altEl.textContent = "Okunuyor…";
      }
    }
    const bagEl = st.kok.querySelector("[data-ki-baglanti]");
    if (bagEl) {
      bagEl.className = "ki-baglanti " + (d.bagli ? "bagli" : "kapali");
      bagEl.textContent = d.bagli ? "Kantar bağlı" : "Elle giriş · kantar bağlı değil";
    }
  }

  function kokHazirla() {
    if (st.kok || typeof document === "undefined" || !document.body) {
      return;
    }
    const kok = el("div", "ki-kok gizli");
    kok.id = "kantar-istasyon";
    kok.setAttribute("aria-label", "Kantar istasyon ekranı");
    document.body.append(kok);
    st.kok = kok;
    if (!st.kiloAbonelikKapat) {
      st.kiloAbonelikKapat = kiloDinle(() => canliKiloGuncelle());
    }
  }

  function rakamTusTakimiKur(onTus) {
    const izgara = el("div", "ki-tuslar");
    izgara.setAttribute("role", "group");
    izgara.setAttribute("aria-label", "Kilo rakam tuşları");
    for (const tus of TUS_DUZENI) {
      const eylemMi = tus === "Temizle" || tus === "⌫";
      const b = dugme(tus, "ki-tus" + (eylemMi ? " eylem" : ""), () => onTus(tus));
      b.dataset.kiTus = tus;
      izgara.append(b);
    }
    return izgara;
  }

  function mesajKutusuKur() {
    const m = el("div", "ki-mesaj gizli", "");
    m.dataset.kiMesaj = "1";
    m.setAttribute("role", "alert");
    if (st.mesaj) {
      m.textContent = st.mesaj.metin;
      m.className = "ki-mesaj " + st.mesaj.tur;
      m.classList.remove("gizli");
    }
    return m;
  }

  function vazgecTetikle() {
    if (herhangiGonderiliyor()) {
      return;
    }
    const belirsiz = ekranBelirsizTakip();
    if (belirsiz) {
      belirsiz.vazgecOnayAc(true);
      ciz();
      return;
    }
    let kirli = false;
    if (st.ekran === "K_PLAKA") {
      kirli = formKirliMi("K_PLAKA", st.kPlaka);
    } else if (st.ekran === "K2") {
      kirli = formKirliMi("K2", { brut: st.k2.brut });
    } else if (st.ekran === "K3") {
      kirli = formKirliMi("K3", {
        ad: st.k3.ad,
        tel: st.k3.tel,
        yer: st.k3.yer,
        tartilan: st.k3.tartilan,
        yeniAgirlik: st.k3.yeniAgirlik,
        kayitliBosKullan: st.k3.kayitliBosKullan,
        bidonAdet: st.k3.bidon.adet,
      });
    } else if (st.ekran === "K4") {
      kirli = formKirliMi("K4", st.k4);
    } else if (st.ekran === "K_DUZELT" && st.kDuzelt) {
      kirli = Boolean(st.kDuzelt.degisti);
    }
    if (!kirli) {
      ekranaGec("K1");
      return;
    }
    st.vazgecOnayAcik = true;
    ciz();
  }

  function altEkranUstBar(baslik, altYazi) {
    const ust = el("header", "ki-ust");
    const sol = el("div", "ki-ust-sol");
    const vazgec = dugme("← Vazgeç", "ki-vazgec", () => vazgecTetikle());
    vazgec.dataset.kiEylem = "vazgec";
    const metinler = el("div");
    metinler.append(el("h1", "ki-ust-baslik", baslik));
    if (altYazi) {
      metinler.append(el("div", "ki-ust-alt", altYazi));
    }
    sol.append(vazgec, metinler);
    ust.append(sol);
    return ust;
  }

  function vazgecOnaySeridi() {
    if (!st.vazgecOnayAcik) {
      return null;
    }
    const serit = el("div", "ki-vazgec-onay");
    serit.setAttribute("role", "alert");
    serit.append(el("p", null, "Girilen bilgiler silinsin ve ana ekrana dönülsün mü?"));
    const dugmeler = el("div", "dugmeler");
    const evet = dugme("Evet, vazgeç", "ki-cip", () => ekranaGec("K1"));
    evet.dataset.kiEylem = "vazgec-evet";
    const hayir = dugme("Devam et", "ki-cip secili", () => {
      st.vazgecOnayAcik = false;
      ciz();
    });
    hayir.dataset.kiEylem = "vazgec-hayir";
    dugmeler.append(evet, hayir);
    serit.append(dugmeler);
    return serit;
  }

  /**
   * YD22 (1): 20.000 kg üstü brüt için "34.200 kg yazdın, doğru mu?" kutusu (ofisteki brutDenetle metni).
   * Evet onaylanan değeri kaydedip işi yeniden çalıştırır; "Hayır, düzelt" yalnız kutuyu kapatır, istek gitmez.
   */
  function brutOnayKutusu(metin, evet, hayir) {
    const kutu = el("div", "ki-brut-onay");
    kutu.dataset.kiBrutOnay = "1";
    kutu.setAttribute("role", "alert");
    kutu.append(elKg("p", "ki-brut-onay-metin", metin));
    const dugmeler = el("div", "dugmeler");
    const evetBtn = dugme("Evet", "ki-cip secili", evet);
    evetBtn.dataset.kiEylem = "brut-onay-evet";
    const hayirBtn = dugme("Hayır, düzelt", "ki-cip", hayir);
    hayirBtn.dataset.kiEylem = "brut-onay-hayir";
    dugmeler.append(evetBtn, hayirBtn);
    kutu.append(dugmeler);
    return kutu;
  }

  /**
   * YD22 (1): K2 brütünü ofisteki brutDenetle ile denetler. Geçerse kiloyu döner; onay gerekiyorsa soruyu açar
   * (tekrar çalıştırılacak iş "tekrar" ile) ve null döner; hata varsa bildirir ve null döner.
   */
  function k2BrutDenetle(tekrar) {
    const sonuc = brutDenetle(st.k2.brut, st.k2.brutOnay, true);
    if (sonuc.hata) {
      bildirimGoster(sonuc.hata, "hata");
      return null;
    }
    if (sonuc.onayGerekli) {
      st.k2.brutSoru = { deger: sonuc.deger, metin: sonuc.metin, tekrar };
      ciz();
      return null;
    }
    st.k2.brutSoru = null;
    return sonuc.deger;
  }

  function ilerlemeCubugu(aktifAdim, metin) {
    const kap = el("div", "ki-ilerleme");
    const cubuk = el("div", "ki-ilerleme-cubuk");
    for (let i = 1; i <= 3; i++) {
      cubuk.append(el("span", "ki-ilerleme-parca" + (i <= aktifAdim ? " dolu" : "")));
    }
    kap.append(cubuk, el("div", "ki-ilerleme-yazi", metin));
    return kap;
  }

  /** D1: 0 parçalı açık kabulü iptal eder (POST /api/yaghane/kabul/:id/iptal). */
  async function kabulIptalEt(kabulId) {
    if (herhangiGonderiliyor()) {
      return;
    }
    const takip = st.ts.kabulIptal;
    if (herhangiBelirsiz() && !takip.belirsizMi()) {
      return;
    }
    const sonuc = await takip.gonder({
      kilitDegisti: kilitDegisimiUygula,
      hazirla: async () => ({
        yol: "/api/yaghane/kabul/" + kabulId + "/iptal",
        yontem: "POST",
        govde: { op_id: islemKimligi() },
        baglam: { kabulId },
      }),
      cagir: api,
    });
    if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
      return;
    }
    if (sonuc.durum === "belirsiz") {
      ciz();
      return;
    }
    const r = sonuc.yanit;
    if (!r || r.status !== 200) {
      bildirimGoster((r && r.body && r.body.mesaj) || "Araç iptal edilemedi.", "hata");
      ciz();
      return;
    }
    st.k1IptalOnayId = null;
    if (st.yardim && st.yardim.yukle) {
      await kilitliYukle();
    }
    ekranaGec("K1");
    bildirimGoster("Araç kabulü iptal edildi.", "tamam");
  }

  /** Mevcut açık kabulden K3 ekranını eksiksiz kurup açar. */
  function kabulIleK3Ac(kabul, plaka, onDoldur = null) {
    const kayitli = plaka ? aracBulPlaka(plaka) : null;
    const aracTur = aracTuruAlKabul(kabul);
    st.k3 = bosK3(kabul, plaka, onDoldur, { kayitliArac: kayitli, aracTur });
    if (kabul && kabul.tur === "parcali") {
      st.k3.kaydedilenler = aracKaydedilenler(st.veri ? st.veri.sira : [], kabul.id, adBul);
    }
    ekranaGec("K3");
  }

  // ===================================================================== K1 — ANA EKRAN

  /** YD22 (2): yalnız isim bekleyen, darası alınmamış ve bağlı sıra satırı olmayan DÖKME araçta kilo düzeltilir. */
  function kiloDuzeltilebilirMi(b) {
    if (!b || b.tur !== "isim_bekliyor" || !b.kabul || b.kabul.tur !== "dokme") {
      return false;
    }
    if (b.kabul.durum !== "isim_bekliyor") {
      return false;
    }
    if (b.kabul.dara_kg !== null && b.kabul.dara_kg !== undefined && b.kabul.dara_kg !== "") {
      return false;
    }
    const sira = st.veri && Array.isArray(st.veri.sira) ? st.veri.sira : [];
    return !sira.some((s) => s && Number(s.kabul_id) === Number(b.kabulId));
  }

  /** YD22 (2): POST /api/yaghane/kabul/:id/brut — gövdede yalnız op_id ve brut_kg. */
  async function k1KiloKaydet() {
    const f = st.k1KiloDuzelt;
    if (!f || herhangiGonderiliyor()) {
      return;
    }
    const takip = st.ts.k1Brut;
    if (herhangiBelirsiz() && !takip.belirsizMi()) {
      return;
    }
    const sonuc = await takip.gonder({
      kilitDegisti: kilitDegisimiUygula,
      hazirla: async () => {
        const denetim = brutDenetle(f.deger, f.onay, true);
        if (denetim.hata) {
          bildirimGoster(denetim.hata, "hata");
          return { iptal: true };
        }
        if (denetim.onayGerekli) {
          f.soru = { deger: denetim.deger, metin: denetim.metin };
          ciz();
          return { iptal: true };
        }
        f.soru = null;
        return {
          yol: "/api/yaghane/kabul/" + f.kabulId + "/brut",
          yontem: "POST",
          govde: {
            op_id: islemKimligi(),
            brut_kg: denetim.deger,
          },
          baglam: { eskiKg: f.eskiKg, yeniKg: denetim.deger },
        };
      },
      cagir: api,
    });
    if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
      return;
    }
    if (sonuc.durum === "belirsiz") {
      ciz();
      return;
    }
    const r = sonuc.yanit;
    if (!r || r.status !== 200) {
      if (r && r.status === 409 && st.yardim && st.yardim.yukle) {
        st.k1KiloDuzelt = null;
        await kilitliYukle();
      }
      bildirimGoster((r && r.body && r.body.mesaj) || "Kilo düzeltilemedi; bağlantıyı kontrol et.", "hata");
      ciz();
      return;
    }
    const baglam = sonuc.baglam || {};
    st.k1KiloDuzelt = null;
    if (st.yardim && st.yardim.yukle) {
      await kilitliYukle();
    }
    ciz();
    bildirimGoster("Kilo düzeltildi: " + kg(baglam.eskiKg) + " → " + kg(baglam.yeniKg) + ".", "tamam");
  }

  function k1KiloFormu(b) {
    const f = st.k1KiloDuzelt;
    const form = el("form", "ki-kilo-duzelt");
    form.dataset.kiKiloForm = String(b.kabulId);
    form.addEventListener("submit", (olay) => {
      olay.preventDefault();
      k1KiloKaydet();
    });
    const satir = el("div", "ki-kilo-duzelt-satir");
    const etiket = elKg("label", "ki-kilo-duzelt-etiket", "Eski " + kg(f.eskiKg) + " → yeni kilo");
    etiket.htmlFor = "ki-k1-kilo";
    const giris = el("input", "ki-giris ki-kilo-duzelt-giris");
    giris.id = "ki-k1-kilo";
    giris.type = "text";
    giris.inputMode = "numeric";
    giris.autocomplete = "off";
    giris.placeholder = "kg";
    giris.value = f.deger;
    giris.addEventListener("input", () => {
      f.deger = giris.value;
      if (f.soru) {
        f.soru = null;
        const eski = form.querySelector("[data-ki-brut-onay]");
        if (eski) {
          eski.remove();
        }
      }
    });
    satir.append(etiket, giris);
    form.append(satir);
    if (f.soru) {
      const soru = f.soru;
      form.append(
        brutOnayKutusu(
          soru.metin,
          () => {
            f.onay = soru.deger;
            f.soru = null;
            k1KiloKaydet();
          },
          () => {
            f.soru = null;
            ciz();
            const g = st.kok ? st.kok.querySelector("#ki-k1-kilo") : null;
            if (g) {
              g.focus();
            }
          }
        )
      );
    }
    const dugmeler = el("div", "ki-cipler");
    const kaydet = dugme("Kiloyu kaydet", "ki-cip secili", () => k1KiloKaydet());
    kaydet.dataset.kiEylem = "k1-kilo-kaydet";
    const vaz = dugme("Vazgeç", "ki-cip", () => {
      st.k1KiloDuzelt = null;
      ciz();
    });
    vaz.dataset.kiEylem = "k1-kilo-vazgec";
    dugmeler.append(kaydet, vaz);
    form.append(dugmeler);
    const k1Belirsiz = kiBelirsizKutusu(st.ts.k1Brut, () => k1KiloKaydet());
    if (k1Belirsiz) {
      form.append(k1Belirsiz);
    }
    return form;
  }

  /**
   * YD22 (12): "Aracı iptal et" yeşil düğmenin yanında durmaz; kartın altında ayrı satırda, sağda, küçük kırmızı
   * yazı düğmesidir (eldivenle yanlış basılmasın). Onay sorusu aynıdır.
   */
  function k1IptalSatiriEkle(kart, b) {
    if (!b.iptalEdilebilir || st.k1IptalOnayId === b.kabulId) {
      return;
    }
    const satir = el("div", "ki-iptal-satir");
    const iptalBtn = dugme("Aracı iptal et", "ki-iptal-yazi", () => {
      st.k1KiloDuzelt = null;
      st.k1IptalOnayId = b.kabulId;
      ciz();
    });
    iptalBtn.dataset.kiAracIptal = String(b.kabulId);
    satir.append(iptalBtn);
    kart.append(satir);
  }

  function k1Ciz() {
    const veri = st.veri || {};
    const simdi = veri.simdi || Date.now();
    const d = kiloOku();
    const ust = el("header", "ki-ust ki-ust-k1");
    const sol = el("div", "ki-ust-sol");
    const rozet = el("span", "ki-marka-rozet", "Z");
    rozet.setAttribute("aria-hidden", "true");
    const adKap = el("div");
    adKap.append(el("h1", "ki-ust-baslik", fabrikaAdi()), el("div", "ki-ust-alt", "Kantar istasyonu"));
    sol.append(rozet, adKap);

    const bagBtn = dugme(
      d.bagli ? "Kantar bağlı" : "Elle giriş · kantar bağlı değil",
      "ki-baglanti " + (d.bagli ? "bagli" : "kapali"),
      async () => {
        if (!d.destekli) {
          bildirimGoster("Kantar kablosu bu tarayıcıda desteklenmiyor; kiloyu elle girebilirsin.", "uyari");
          return;
        }
        await kantarBaglan();
        canliKiloGuncelle();
      }
    );
    bagBtn.dataset.kiBaglanti = "1";
    ust.append(sol, bagBtn);

    const bant = el("section", "ki-canli-bant" + (d.bagli ? "" : " kapali"));
    bant.setAttribute("aria-label", "Canlı kantar göstergesi");
    const sayiEl = el("div", "ki-canli-sayi", d.bagli && d.kg !== null ? kgSayi(d.kg) + " kg" : "—");
    sayiEl.dataset.kiCanliDeger = "1";
    const alt = el(
      "p",
      "ki-canli-alt",
      !d.bagli ? "Kantar bağlı değil · elle giriş" : d.kararli ? "Kantar sabit" : "Okunuyor…"
    );
    alt.dataset.kiCanliAlt = "1";
    bant.append(sayiEl, alt);

    const govde = el("div", "ki-govde");
    bosCagriEkle(govde, veri, plakaBul, adBul, s => {
      st.k4 = bosK4("sira:" + s.id);
      ekranaGec("K4");
    });
    govde.append(mesajKutusuKur());
    if (st.ts.kabulIptal.belirsizMi()) {
      const iptalBekleyen = st.ts.kabulIptal.bekleyenAl();
      const iptalKutu = kiBelirsizKutusu(
        st.ts.kabulIptal,
        () => kabulIptalEt(iptalBekleyen && iptalBekleyen.baglam ? iptalBekleyen.baglam.kabulId : null)
      );
      if (iptalKutu) {
        govde.append(iptalKutu);
      }
    }
    if (st.anahtarDurumu && st.anahtarDurumu !== "tamam") {
      govde.append(
        el("div", "ki-mesaj uyari", "Fabrika anahtarı bu cihazda hazır değil; ofisten cihaz eşleştirmesini denetle.")
      );
    }

    // YD14 + YD44 (4): tablette alt alta tek sütun, telefonda (≤ 600 px) iki büyük düğme yan yana
    const anaAksiyonlar = el("div", "ki-k1-ana-aksiyonlar");
    const aracBtn = el("button", "ki-buyuk-dugme ana-yesil ki-tek-dugme");
    aracBtn.type = "button";
    aracBtn.dataset.kiEylem = "arac-geldi";
    aracBtn.append(el("strong", null, "Araç geldi"), el("span", null, "Plaka gir · dökme veya parçalı"));
    aracBtn.addEventListener("click", () => {
      st.kPlaka = bosKPlaka();
      st.k2Tasinan = null;
      ekranaGec("K_PLAKA");
    });

    const daraListesi = k4DaraListesi(veri.sira, veri.kabuller);
    const daraBtn = el("button", "ki-dara-dugme");
    daraBtn.type = "button";
    daraBtn.dataset.kiEylem = "dara";
    const daraAd = el("span", "ki-dara-ad", "Boş araç · dara al");
    const daraAlt = el("span", "ki-dara-alt", daraListesi.length + " araç dara bekliyor");
    daraAlt.dataset.kiDaraAlt = "1";
    const rozetSayi = el("span", "ki-rozet", String(daraListesi.length));
    rozetSayi.dataset.kiDaraSayi = "1";
    daraBtn.append(daraAd, daraAlt, rozetSayi);
    daraBtn.addEventListener("click", () => {
      st.k4 = bosK4(null);
      ekranaGec("K4");
    });
    anaAksiyonlar.append(aracBtn, daraBtn);
    govde.append(anaAksiyonlar);

    const bekleyenler = k1Bekleyenler(veri.sira, veri.kabuller);
    const listeBaslik = el("h2", "ki-bolum-baslik", "Açık araçlar (" + bekleyenler.length + ")");
    listeBaslik.dataset.kiAcikBaslik = "1";
    govde.append(listeBaslik);
    const liste = el("div", "ki-bekleyen-liste");
    if (!bekleyenler.length) {
      liste.append(el("p", "not", "Şu an bekleyen araç yok."));
    } else {
      for (const b of bekleyenler) {
        const kart = el("article", "ki-bekleyen-kart" + (b.tur !== "dara_bekliyor" ? " isim-bekliyor" : ""));
        const ustSatir = el("div", "ki-bekleyen-satir");
        const bilgi = el("div", "ki-bekleyen-bilgi");
        const plaka = plakaBul(b.kabul || b.satir);
        const aksiyonlar = el("div", "ki-bekleyen-aksiyonlar");
        if (b.tur === "isim_bekliyor") {
          const baslikMetin = aracBasligiBul(b.kabul, plaka, "Plakasız araç");
          bilgi.append(
            el("p", "ki-bekleyen-baslik", baslikMetin),
            elKg(
              "p",
              "ki-bekleyen-meta",
              "İsim bekliyor · Brüt " +
                kg(b.brut_kg) +
                (b.dara_kg !== null ? " · Dara " + kg(b.dara_kg) : "") +
                " · " +
                gelisYazisi(b.zaman, simdi)
            )
          );
          const btn = dugme("İsim gir", "ki-kart-aksiyon yesil", () => {
            const gecen = plaka ? plakaGecenSefer(kantarIndeksAl(), plaka) : null;
            kabulIleK3Ac(b.kabul, plaka, gecen && gecen.ad ? gecen : null);
          });
          btn.dataset.kiBekleyenIsim = String(b.kabulId);
          aksiyonlar.append(btn);
          if (kiloDuzeltilebilirMi(b) && !(st.k1KiloDuzelt && st.k1KiloDuzelt.kabulId === b.kabulId)) {
            const kiloBtn = dugme("Kiloyu düzelt", "ki-kart-aksiyon", () => {
              st.k1IptalOnayId = null;
              st.k1KiloDuzelt = { kabulId: b.kabulId, eskiKg: Number(b.brut_kg), deger: "", onay: null, soru: null };
              ciz();
              const giris = st.kok ? st.kok.querySelector("#ki-k1-kilo") : null;
              if (giris) {
                giris.focus();
              }
            });
            kiloBtn.dataset.kiKiloDuzelt = String(b.kabulId);
            aksiyonlar.append(kiloBtn);
          }
          ustSatir.append(bilgi, aksiyonlar);
          kart.append(ustSatir);
          k1IptalSatiriEkle(kart, b);
        } else if (b.tur === "transit_acik") {
          const baslikMetin = aracBasligiBul(b.kabul, plaka, "Parçalı araç");
          const metaParca = [b.parca_sayisi + " mal sahibi kaydedildi"];
          if (b.son_tartim_kg !== null && b.son_tartim_kg !== undefined) {
            metaParca.push("Araç " + kg(b.son_tartim_kg));
          }
          metaParca.push(gelisYazisi(b.zaman, simdi));
          bilgi.append(
            el("p", "ki-bekleyen-baslik", baslikMetin),
            elKg("p", "ki-bekleyen-meta", metaParca.join(" · "))
          );
          const btn = dugme("Devam et", "ki-kart-aksiyon yesil", () => {
            kabulIleK3Ac(b.kabul, plaka, null);
          });
          btn.dataset.kiBekleyenTransit = String(b.kabulId);
          aksiyonlar.append(btn);
          ustSatir.append(bilgi, aksiyonlar);
          kart.append(ustSatir);
          k1IptalSatiriEkle(kart, b);
        } else {
          const ad = adBul(b.satir);
          const kayitli = plaka ? aracBulPlaka(plaka) : null;
          const aracEtiket = kayitli ? aracBaslikEtiketi(kayitli, plaka) : plaka;
          const baslikMetni = (aracEtiket ? aracEtiket + " · " : "") + (ad || "İsimsiz");
          bilgi.append(
            el("p", "ki-bekleyen-baslik", baslikMetni),
            elKg(
              "p",
              "ki-bekleyen-meta",
              "Dara bekliyor · Sıra " + (b.sira_no || "–") + " · Brüt " + kg(b.brut_kg) + " · " + gelisYazisi(b.zaman, simdi)
            )
          );
          const btn = dugme("Dara al", "ki-kart-aksiyon", () => {
            st.k4 = bosK4("sira:" + b.siraId);
            ekranaGec("K4");
            k4KiloKutusunuGoster();
          });
          btn.dataset.kiBekleyenDara = String(b.siraId);
          aksiyonlar.append(btn);
          ustSatir.append(bilgi, aksiyonlar);
          kart.append(ustSatir);
        }
        // YD22 (2): isim bekleyen dökme araçta küçük kilo düzeltme formu
        if (b.tur === "isim_bekliyor" && st.k1KiloDuzelt && st.k1KiloDuzelt.kabulId === b.kabulId) {
          if (kiloDuzeltilebilirMi(b)) {
            kart.append(k1KiloFormu(b));
          } else {
            st.k1KiloDuzelt = null;
          }
        }
        // D1 satır içi iptal onayı
        if (b.iptalEdilebilir && st.k1IptalOnayId === b.kabulId) {
          const onay = el("div", "ki-iptal-onay");
          onay.setAttribute("role", "alert");
          onay.append(el("span", null, "Bu araç kaydı iptal edilsin mi?"));
          const onayDugme = el("div", "ki-cipler");
          const evet = dugme("Evet, iptal et", "ki-cip tehlike", () => kabulIptalEt(b.kabulId));
          evet.dataset.kiAracIptalOnay = String(b.kabulId);
          const vaz = dugme("Vazgeç", "ki-cip", () => {
            st.k1IptalOnayId = null;
            ciz();
          });
          onayDugme.append(evet, vaz);
          onay.append(onayDugme);
          kart.append(onay);
        }
        liste.append(kart);
      }
    }
    govde.append(liste);

    // YD15: Bu cihazın (ortak cihazda bu nöbetin) son 10 dakikada eklediği, hâlâ sıradaki kayıtlar.
    if (veri.ayar && veri.ayar.iz && veri.ayar.iz.goc && veri.cihaz) {
      const sonlar = k1SonKayitlarim(veri.sira, {
        cihazId: veri.cihaz.id,
        personelId: veri.cihaz.nobet ? veri.cihaz.nobet.personel_id : null,
        ortak: Boolean(veri.cihaz.ortak),
        simdi: veri.simdi || Date.now(),
      });
      const sonBaslik = el("h2", "ki-bolum-baslik", "SON KAYITLARIM (10 DK) (" + sonlar.length + ")");
      sonBaslik.dataset.kiSonBaslik = "1";
      govde.append(sonBaslik);
      const sonListe = el("div", "ki-bekleyen-liste ki-son-liste");
      sonListe.dataset.kiSonListe = "1";
      if (!sonlar.length) {
        sonListe.append(el("p", "not", "Son 10 dakikada eklediğin düzeltilebilir kayıt yok."));
      } else {
        for (const oge of sonlar) {
          const kart = el("article", "ki-bekleyen-kart ki-son-kart");
          kart.dataset.kiSonId = String(oge.id);
          const satirUst = el("div", "ki-bekleyen-satir");
          const bilgi = el("div", "ki-bekleyen-bilgi");
          const ad = adBul(oge.satir) || "Kod " + oge.kod;
          bilgi.append(
            el("p", "ki-bekleyen-baslik", "Sıra " + (oge.sira_no || "–") + " · " + ad),
            elKg(
              "p",
              "ki-bekleyen-meta",
              satirKg(oge.satir) + " · " + gelisYazisi(oge.olusturma, simdi) + " · " + oge.kalanDk + " dk kaldı"
            )
          );
          const aksiyon = el("div", "ki-bekleyen-aksiyonlar");
          const duzBtn = dugme("Düzelt", "ki-kart-aksiyon", () => kDuzeltAc(oge.satir));
          duzBtn.dataset.kiDuzelt = String(oge.id);
          aksiyon.append(duzBtn);
          satirUst.append(bilgi, aksiyon);
          kart.append(satirUst);
          sonListe.append(kart);
        }
      }
      govde.append(sonListe);
    }

    // YD22 (4): ofis Kantar sayfasıyla aynı hesap (bugunOzeti): yalnız bugün kantardan geçen araçlar.
    const ozet = k1GunOzeti(veri);
    const altOzet = el("section", "ki-alt-ozet");
    altOzet.setAttribute("aria-label", "Bugünün özeti");
    const kutu = (etiket, deger, not = "") => {
      const k = el("div", "ki-ozet-kutu");
      k.append(el("div", "ki-ozet-etiket", etiket), el("div", "ki-ozet-deger", deger));
      if (not) {
        const notEl = el("div", "ki-ozet-not", not);
        notEl.dataset.kiOzetDaraEksik = "1";
        k.append(notEl);
      }
      return k;
    };
    const aracKutu = kutu("Bugün araç", String(ozet.bugunArac));
    aracKutu.dataset.kiOzetArac = "1";
    const kiloKutu = kutu(ozet.kgEtiket, kg(ozet.bugunKg), ozet.daraEksik > 0 ? "darası eksik " + ozet.daraEksik : "");
    kiloKutu.dataset.kiOzetKilo = "1";
    altOzet.append(aracKutu, kiloKutu, kutu("Sırada", ozet.siradaKisi + " kişi"));
    govde.append(altOzet);

    st.kok.append(ust, bant, govde);
  }

  // ===================================================================== K_PLAKA — ORTAK PLAKA VE ARAÇ SEÇİMİ

  async function kPlakaDevamTikla() {
    if (herhangiGonderiliyor()) {
      return;
    }
    if (st.ts.kPlaka.belirsizMi()) {
      const bekleyen = st.ts.kPlaka.bekleyenAl();
      const bg = (bekleyen && bekleyen.baglam) || {};
      const kayitSonuc = await aracKaydetYeni(null, {
        tekSefer: st.ts.kPlaka,
        kilitDegisti: kilitDegisimiUygula,
      });
      if (kayitSonuc.mesgul) {
        return;
      }
      if (kayitSonuc.belirsiz) {
        ciz();
        return;
      }
      if (!kayitSonuc.ok) {
        bildirimGoster(kayitSonuc.hata || "Araç kaydedilemedi.", "hata");
        ciz();
        return;
      }
      st.k2 = bosK2({
        plaka: bg.plakaMetni || (kayitSonuc.arac ? kayitSonuc.arac.plaka : ""),
        akis: bg.akis || "dokme",
        tur: kayitSonuc.arac ? kayitSonuc.arac.tur : bg.tur || "",
        kayitliArac: kayitSonuc.arac || null,
      });
      k2TasinaniUygula();
      ekranaGec("K2");
      return;
    }
    if (herhangiBelirsiz()) {
      return;
    }
    const veri = st.veri || {};
    const plakaMetni = plakaBicimle(st.kPlaka.plaka);
    const acik = plakaMetni
      ? acikAracDurumuBul(plakaMetni, veri.kabuller, veri.sira, birlesikPlakaHaritasi())
      : null;
    if (acik) {
      st.k2Tasinan = null;
      if (acik.tur === "acik_kabul") {
        const gecen = acik.kabul.tur === "dokme" ? plakaGecenSefer(kantarIndeksAl(), plakaMetni) : null;
        kabulIleK3Ac(acik.kabul, acik.plaka, gecen && gecen.ad ? gecen : null);
        return;
      }
      st.k4 = bosK4("sira:" + acik.satir.id);
      ekranaGec("K4");
      return;
    }
    let kayitli = plakaMetni ? aracBulPlaka(plakaMetni) : null;
    if (kayitli) {
      const akis = st.kPlaka.akis || kayitli.gelis_sekli;
      st.k2 = bosK2({
        plaka: kayitli.plaka,
        akis,
        tur: kayitli.tur,
        kayitliArac: kayitli,
      });
      k2TasinaniUygula();
      ekranaGec("K2");
      return;
    }
    const akis = st.kPlaka.akis;
    if (akis !== "dokme" && akis !== "parcali") {
      bildirimGoster("Önce Dökme ya da Parçalı seç.", "hata");
      return;
    }
    if (akis === "parcali" && !plakaMetni) {
      bildirimGoster("Parçalı araç için plaka zorunlu.", "hata");
      return;
    }
    const tur = st.kPlaka.turSecim === "__elle__" ? String(st.kPlaka.turElle || "").trim() : st.kPlaka.turSecim;
    if (st.kPlaka.turSecim === "__elle__" && !tur) {
      bildirimGoster("Araç türünü yaz ya da hazır türlerden seç.", "hata");
      return;
    }
    if (st.kPlaka.kaydetAraci) {
      if (!plakaMetni) {
        bildirimGoster("Aracı kaydetmek için plaka gir.", "hata");
        return;
      }
      if (!tur) {
        bildirimGoster("Aracı kaydetmek için araç türü seç.", "hata");
        return;
      }
      const kayitSonuc = await aracKaydetYeni(
        {
          plaka: plakaMetni,
          tur,
          gelis_sekli: akis,
          fabrika_araci: false,
          bos_kg: null,
          not: "",
        },
        {
          tekSefer: st.ts.kPlaka,
          kilitDegisti: kilitDegisimiUygula,
          baglam: { plakaMetni, akis, tur },
        }
      );
      if (kayitSonuc.mesgul) {
        return;
      }
      if (kayitSonuc.belirsiz) {
        ciz();
        return;
      }
      if (!kayitSonuc.ok) {
        bildirimGoster(kayitSonuc.hata || "Araç kaydedilemedi.", "hata");
        ciz();
        return;
      }
      kayitli = kayitSonuc.arac;
    }
    st.k2 = bosK2({
      plaka: plakaMetni,
      akis,
      tur: kayitli ? kayitli.tur : tur,
      kayitliArac: kayitli || null,
    });
    k2TasinaniUygula();
    ekranaGec("K2");
  }

  /** YD22 (3) + YD44 (1): "Değiştir" ile dönülünce brüt ve onayı yalnız aynı plaka ve akışta taşınır. */
  function k2TasinaniUygula() {
    const t = st.k2Tasinan;
    st.k2Tasinan = null;
    if (!t || !k2TasinanEslesirMi(st.k2, t)) {
      return;
    }
    st.k2.brut = t.brut || "";
    st.k2.tartimKaynak = t.tartimKaynak === "KANTAR" ? "KANTAR" : "ELLE";
    st.k2.brutOnay = t.brutOnay === undefined ? null : t.brutOnay;
  }

  function kPlakaCiz() {
    const veri = st.veri || {};
    const ust = altEkranUstBar("Araç geldi", "Plaka ve araç türü");
    const govde = el("div", "ki-govde");
    const onaySerit = vazgecOnaySeridi();
    if (onaySerit) {
      govde.append(onaySerit);
    }
    govde.append(ilerlemeCubugu(1, "1 / 3 · Plaka ve araç bilgisi"));
    govde.append(mesajKutusuKur());
    const plakaBelirsiz = kiBelirsizKutusu(st.ts.kPlaka, () => kPlakaDevamTikla());
    if (plakaBelirsiz) {
      govde.append(plakaBelirsiz);
    }

    // Plaka giriş kartı (giriş kutusu sabit kalır; alt blok canlı güncellenir)
    const plakaKart = el("section", "ki-kart");
    const plakaUst = el("div", "ki-plaka-satir");
    const plakaEtiket = el("label", "ki-etiket", "Araç plakası");
    plakaEtiket.htmlFor = "ki-plaka";
    const temizleBtn = dugme("Temizle", "ki-cip", () => {
      st.kPlaka.plaka = "";
      st.kPlaka.akis = "";
      st.kPlaka.akisDegistirildi = false;
      plakaGiris.value = "";
      dinamikCiz();
      plakaGiris.focus();
    });
    temizleBtn.dataset.kiEylem = "plaka-temizle";
    plakaUst.append(plakaEtiket, temizleBtn);

    const plakaGiris = el("input", "ki-giris ki-plaka-buyuk");
    plakaGiris.id = "ki-plaka";
    plakaGiris.type = "text";
    plakaGiris.maxLength = 24;
    plakaGiris.autocomplete = "off";
    plakaGiris.placeholder = "45 ABC 467";
    plakaGiris.value = st.kPlaka.plaka;

    const onerilerKap = el("div", "ki-cipler");
    onerilerKap.dataset.kiPlakaOneriler = "1";
    plakaKart.append(plakaUst, plakaGiris, onerilerKap);
    govde.append(plakaKart);

    const dinamikAlan = el("div", "ki-plaka-dinamik");
    govde.append(dinamikAlan);

    const alt = el("div", "ki-alt-dugmeler tek");
    const devamBtn = dugme("Devam · tartıma geç", "ki-alt-btn yesil", kPlakaDevamTikla);
    devamBtn.dataset.kiEylem = "plaka-devam";
    alt.append(devamBtn);
    govde.append(alt);

    const dinamikCiz = () => {
      const hamPlaka = st.kPlaka.plaka;
      const plakaMetni = plakaBicimle(hamPlaka);
      temizleBtn.classList.toggle("gizli", !hamPlaka.trim());

      // Öneri çipleri: kayıtlı araçlar önce + D3 yazılan plaka elenir
      onerilerKap.textContent = "";
      const oneriler = sonPlakaOnerileri({
        kayitliAraclar: aracListesiAl(),
        indeks: kantarIndeksAl(),
        kabuller: veri.kabuller,
        sira: veri.sira,
        plakaHarita: birlesikPlakaHaritasi(),
        yazilan: hamPlaka,
      });
      for (const o of oneriler) {
        const metin = o.kayitli && o.kayitliArac ? o.plaka + " · " + o.kayitliArac.tur : o.plaka;
        const b = dugme(metin, "ki-cip" + (o.kayitli ? " kayitli-oneri" : ""), () => {
          st.kPlaka.plaka = o.plaka;
          st.kPlaka.akisDegistirildi = false;
          plakaGiris.value = o.plaka;
          dinamikCiz();
        });
        b.dataset.kiPlakaCip = o.plaka;
        if (o.kayitli) {
          b.dataset.kiKayitliCip = "1";
        }
        onerilerKap.append(b);
      }

      dinamikAlan.textContent = "";

      // D2: Açık araç kontrolü
      const acik = plakaMetni
        ? acikAracDurumuBul(plakaMetni, veri.kabuller, veri.sira, birlesikPlakaHaritasi())
        : null;
      if (acik) {
        if (acik.tur === "acik_kabul") {
          const bant = el("section", "ki-mesaj uyari ki-acik-bant");
          bant.dataset.kiAcikBant = "1";
          bant.append(el("div", null, "Bu araç zaten açık · devam ediliyor (" + acik.plaka + ")"));
          const gitBtn = dugme("Devam et →", "ki-cip secili", () => {
            const gecen = acik.kabul.tur === "dokme" ? plakaGecenSefer(kantarIndeksAl(), acik.plaka) : null;
            kabulIleK3Ac(acik.kabul, acik.plaka, gecen && gecen.ad ? gecen : null);
          });
          gitBtn.dataset.kiEylem = "plaka-acik-devam";
          bant.append(gitBtn);
          dinamikAlan.append(bant);
          devamBtn.textContent = "Devam et · açık araca git";
          devamBtn.disabled = false;
          return;
        }
        const bant = el("section", "ki-mesaj uyari ki-acik-bant");
        bant.dataset.kiAcikBant = "1";
        bant.append(
          el("div", null, "Bu araç dara bekliyor (Brüt " + kg(acik.satir.brut_kg) + ")"),
          (() => {
            const b = dugme("Dara al →", "ki-cip secili", () => {
              st.k4 = bosK4("sira:" + acik.satir.id);
              ekranaGec("K4");
            });
            b.dataset.kiEylem = "plaka-dara-git";
            return b;
          })()
        );
        dinamikAlan.append(bant);
        devamBtn.textContent = "Dara al →";
        devamBtn.disabled = false;
        return;
      }

      // Kayıtlı araç eşleşmesi (yalnız tarayıcı belleğinden)
      const kayitli = plakaMetni ? aracBulPlaka(plakaMetni) : null;
      if (kayitli) {
        if (!st.kPlaka.akisDegistirildi) {
          st.kPlaka.akis = kayitli.gelis_sekli;
        }
        const kart = el("section", "ki-kart ki-kayitli-kart");
        kart.dataset.kiKayitliKart = "1";
        const ustRow = el("div", "ki-plaka-satir");
        const baslikGrup = el("div", "ki-kayitli-baslik-grup");
        baslikGrup.append(el("strong", "ki-kayitli-baslik", aracBaslikEtiketi(kayitli, kayitli.plaka)));
        if (kayitli.fabrika_araci) {
          baslikGrup.append(el("span", "ki-fabrika-rozet", "Fabrika aracı"));
        }
        const degistir = dugme("Değiştir", "ki-cip", () => {
          st.kPlaka.akisDegistirildi = true;
          st.kPlaka.akis = st.kPlaka.akis === "parcali" ? "dokme" : "parcali";
          dinamikCiz();
        });
        degistir.dataset.kiEylem = "plaka-akis-degistir";
        ustRow.append(baslikGrup, degistir);
        kart.append(ustRow, elKg("p", "ki-kayitli-ozet", kayitliAracOzeti(kayitli)));
        if (st.kPlaka.akisDegistirildi) {
          kart.append(
            el(
              "p",
              "ki-gecen-sefer",
              "Bu seferlik akış: " + (st.kPlaka.akis === "parcali" ? "Parçalı" : "Dökme")
            )
          );
        }
        if (kayitli.not) {
          kart.append(el("p", "ki-bekleyen-meta", kayitli.not));
        }
        dinamikAlan.append(kart);

        if (st.kPlaka.akis === "dokme") {
          const gecen = plakaGecenSefer(kantarIndeksAl(), kayitli.plaka);
          if (gecen && gecen.ad) {
            dinamikAlan.append(
              el("p", "ki-gecen-sefer", "Geçen sefer: " + gecen.ad + (gecen.koy ? " · " + gecen.koy : ""))
            );
          }
        }
        devamBtn.textContent =
          st.kPlaka.akis === "parcali" ? "Devam · ilk dolu tartım" : "Devam · brüt tartım";
        devamBtn.disabled = false;
        return;
      }

      // Kayıtsız araç: Dökme / Parçalı seçimi + araç türü çipleri + "Bu aracı kaydet"
      const akisKart = el("section", "ki-kart");
      akisKart.append(el("p", "ki-etiket", "Mal nasıl geldi?"));
      const akisIzgara = el("div", "ki-iki-dugme ki-akis-secim");
      const secenekler = [
        ["dokme", "Dökme", "Tek mal sahibi"],
        ["parcali", "Parçalı", "Birden çok mal sahibi"],
      ];
      for (const [kod, baslik, altMetin] of secenekler) {
        const secili = st.kPlaka.akis === kod;
        const b = el("button", "ki-akis-btn" + (secili ? " secili" : ""));
        b.type = "button";
        b.dataset.kiAkis = kod;
        b.setAttribute("aria-pressed", secili ? "true" : "false");
        b.append(el("strong", null, baslik), el("span", null, altMetin));
        b.addEventListener("click", () => {
          st.kPlaka.akis = kod;
          if (!st.kPlaka.turKullaniciSecti) {
            st.kPlaka.turSecim = kod === "parcali" ? "Transit" : "Traktör";
          }
          dinamikCiz();
        });
        akisIzgara.append(b);
      }
      akisKart.append(akisIzgara);

      // Araç türü çipleri
      akisKart.append(el("p", "ki-etiket", "Araç türü"));
      const turCipler = el("div", "ki-cipler");
      for (const t of ARAC_TURLERI) {
        const secili = st.kPlaka.turSecim === t;
        const b = dugme(t, "ki-cip" + (secili ? " secili" : ""), () => {
          st.kPlaka.turSecim = t;
          st.kPlaka.turKullaniciSecti = true;
          dinamikCiz();
        });
        b.dataset.kiAracTur = t;
        turCipler.append(b);
      }
      const elleSecili = st.kPlaka.turSecim === "__elle__";
      const elleBtn = dugme("✎ Elle yaz", "ki-cip" + (elleSecili ? " secili" : ""), () => {
        st.kPlaka.turSecim = "__elle__";
        st.kPlaka.turKullaniciSecti = true;
        dinamikCiz();
        const inp = st.kok ? st.kok.querySelector("#ki-plaka-tur-elle") : null;
        if (inp) {
          inp.focus();
        }
      });
      elleBtn.dataset.kiAracTur = "__elle__";
      turCipler.append(elleBtn);
      akisKart.append(turCipler);

      if (elleSecili) {
        const elleGiris = el("input", "ki-giris");
        elleGiris.id = "ki-plaka-tur-elle";
        elleGiris.type = "text";
        elleGiris.maxLength = 30;
        elleGiris.autocomplete = "off";
        elleGiris.placeholder = "Araç türü (örn. İveco)";
        elleGiris.value = st.kPlaka.turElle;
        elleGiris.addEventListener("input", () => {
          st.kPlaka.turElle = elleGiris.value;
        });
        akisKart.append(elleGiris);
      }

      // Seçimden sonra "Bu aracı kaydet" kutusu (göç var + plaka yazılıysa)
      if (st.kPlaka.akis && aracGocVar() && st.anahtarDurumu === "tamam" && plakaMetni) {
        const kaydetEtiket = el("label", "ki-sms-onay ki-kaydet-onay");
        const kaydetKutu = el("input");
        kaydetKutu.type = "checkbox";
        kaydetKutu.id = "ki-arac-kaydet";
        kaydetKutu.dataset.kiAracKaydet = "1";
        kaydetKutu.checked = Boolean(st.kPlaka.kaydetAraci);
        kaydetKutu.addEventListener("change", () => {
          st.kPlaka.kaydetAraci = kaydetKutu.checked;
        });
        kaydetEtiket.htmlFor = kaydetKutu.id;
        kaydetEtiket.append(kaydetKutu, document.createTextNode("Bu plakayı kayıtlı araçlara ekle"));
        akisKart.append(kaydetEtiket);
      }

      if (plakaMetni) {
        const gecen = plakaGecenSefer(kantarIndeksAl(), plakaMetni);
        if (gecen && gecen.ad) {
          akisKart.append(
            el("p", "ki-gecen-sefer", "Geçen sefer: " + gecen.ad + (gecen.koy ? " · " + gecen.koy : ""))
          );
        }
      }
      dinamikAlan.append(akisKart);

      if (!st.kPlaka.akis) {
        devamBtn.textContent = "Devam · tartıma geç";
        devamBtn.disabled = true;
      } else if (st.kPlaka.akis === "parcali") {
        devamBtn.textContent = "Devam · ilk dolu tartım";
        devamBtn.disabled = !plakaMetni;
      } else {
        devamBtn.textContent = "Devam · brüt tartım";
        devamBtn.disabled = false;
      }
    };

    plakaGiris.addEventListener("input", () => {
      st.kPlaka.plaka = plakaGiris.value;
      st.kPlaka.akisDegistirildi = false;
      dinamikCiz();
    });
    dinamikCiz();

    st.kok.append(ust, govde);
  }

  // ===================================================================== K2 — ORTAK İLK TARTIM (DÖKME + PARÇALI)

  async function dokmeKabulAcVeGit(simdiGir) {
    if (herhangiGonderiliyor()) {
      return;
    }
    if (herhangiBelirsiz() && !st.ts.k2.belirsizMi()) {
      return;
    }
    const sonuc = await st.ts.k2.gonder({
      kilitDegisti: kilitDegisimiUygula,
      hazirla: async () => {
        const a = anahtarlarAl();
        const plakaMetni = plakaBicimle(st.k2.plaka);
        if (plakaMetni && !a.plaka) {
          bildirimGoster("Bu cihazda fabrika anahtarı yok; plaka şifrelenemedi.", "hata");
          return { iptal: true };
        }
        const brutDegeri = k2BrutDenetle(() => dokmeKabulAcVeGit(simdiGir));
        if (brutDegeri === null) {
          return { iptal: true };
        }
        const brut = yuvarla2(brutDegeri);
        const govde = {
          op_id: islemKimligi(),
          tur: "dokme",
          brut_kg: brut,
          tartim_kaynak: st.k2.tartimKaynak,
        };
        if (plakaMetni) {
          govde.plaka_sifreli = await plakaSifrele(a.plaka, kisaAd(), plakaMetni);
        }
        if (!st.k2.kayitliArac && st.k2.tur && a.arac && aracGocVar()) {
          govde.arac_turu_sifreli = await aracTuruSifrele(a.arac, kisaAd(), st.k2.tur);
        }
        return {
          yol: "/api/yaghane/kabul",
          yontem: "POST",
          govde,
          baglam: {
            akis: "dokme",
            simdiGir: Boolean(simdiGir),
            plakaMetni,
            brut,
            kayitliArac: st.k2.kayitliArac,
            tur: st.k2.tur,
          },
        };
      },
      cagir: (yol, yontem, govde, secenek) => api("/api/yaghane/kabul", yontem, govde, secenek),
    });
    if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
      return;
    }
    if (sonuc.durum === "belirsiz") {
      ciz();
      return;
    }
    const r = sonuc.yanit;
    if (!r || r.status !== 201 || !r.body || !r.body.kabul) {
      bildirimGoster((r && r.body && r.body.mesaj) || "Araç tartımı açılamadı; bağlantıyı kontrol et.", "hata");
      ciz();
      return;
    }
    const baglam = sonuc.baglam || {};
    const kabul = r.body.kabul;
    st.k2Tasinan = null;
    const plakaMetni = baglam.plakaMetni || "";
    const gecen = plakaMetni ? plakaGecenSefer(kantarIndeksAl(), plakaMetni) : null;
    if (st.yardim && st.yardim.yukle) {
      await kilitliYukle();
    }
    if (baglam.simdiGir) {
      st.k3 = bosK3(kabul, plakaMetni, gecen && gecen.ad ? gecen : null, {
        kayitliArac: baglam.kayitliArac,
        aracTur: baglam.tur,
      });
      ekranaGec("K3");
      return;
    }
    st.k5 = {
      tur: "isim_bekliyor",
      plaka: plakaMetni,
      aracBaslik: aracBaslikEtiketi(baglam.kayitliArac || baglam.tur, plakaMetni, "Plakasız araç"),
      brutKg: baglam.brut,
      smsDurum: k5SmsDurumu({ tur: "isim_bekliyor", veri: st.veri }),
      etiketVeri: null,
      etiketBasildi: false,
    };
    ekranaGec("K5");
  }

  async function parcaliKabulAcVeGit(brutlu) {
    if (herhangiGonderiliyor()) {
      return;
    }
    if (herhangiBelirsiz() && !st.ts.k2.belirsizMi()) {
      return;
    }
    const sonuc = await st.ts.k2.gonder({
      kilitDegisti: kilitDegisimiUygula,
      hazirla: async () => {
        const a = anahtarlarAl();
        const plakaMetni = plakaBicimle(st.k2.plaka);
        if (!plakaMetni) {
          bildirimGoster("Parçalı araç için plaka zorunlu.", "hata");
          return { iptal: true };
        }
        if (!a.plaka) {
          bildirimGoster("Bu cihazda fabrika anahtarı yok; plaka şifrelenemedi.", "hata");
          return { iptal: true };
        }
        let brut = null;
        if (brutlu) {
          const brutDegeri = k2BrutDenetle(() => parcaliKabulAcVeGit(true));
          if (brutDegeri === null) {
            return { iptal: true };
          }
          brut = yuvarla2(brutDegeri);
        }
        const govde = {
          op_id: islemKimligi(),
          tur: "parcali",
          plaka_sifreli: await plakaSifrele(a.plaka, kisaAd(), plakaMetni),
          tartim_kaynak: brutlu ? st.k2.tartimKaynak : "ELLE",
        };
        if (brut !== null) {
          govde.brut_kg = brut;
        }
        if (!st.k2.kayitliArac && st.k2.tur && a.arac && aracGocVar()) {
          govde.arac_turu_sifreli = await aracTuruSifrele(a.arac, kisaAd(), st.k2.tur);
        }
        return {
          yol: "/api/yaghane/kabul",
          yontem: "POST",
          govde,
          baglam: {
            akis: "parcali",
            brutlu: Boolean(brutlu),
            plakaMetni,
            brut,
            kayitliArac: st.k2.kayitliArac,
            tur: st.k2.tur,
          },
        };
      },
      cagir: (yol, yontem, govde, secenek) => api("/api/yaghane/kabul", yontem, govde, secenek),
    });
    if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
      return;
    }
    if (sonuc.durum === "belirsiz") {
      ciz();
      return;
    }
    const r = sonuc.yanit;
    if (!r || r.status !== 201 || !r.body || !r.body.kabul) {
      bildirimGoster((r && r.body && r.body.mesaj) || "Parçalı kabul açılamadı.", "hata");
      ciz();
      return;
    }
    const baglam = sonuc.baglam || {};
    const kabul = r.body.kabul;
    st.k2Tasinan = null;
    if (baglam.brut !== null && baglam.brut !== undefined && (kabul.son_tartim_kg === undefined || kabul.son_tartim_kg === null)) {
      kabul.son_tartim_kg = baglam.brut;
    }
    if (st.yardim && st.yardim.yukle) {
      await kilitliYukle();
    }
    st.k3 = bosK3(kabul, baglam.plakaMetni || "", null, {
      kayitliArac: baglam.kayitliArac,
      aracTur: baglam.tur,
    });
    ekranaGec("K3");
  }

  function k2TekrarDene() {
    const bekleyen = st.ts.k2.bekleyenAl();
    const bg = (bekleyen && bekleyen.baglam) || {};
    if (bg.akis === "parcali") {
      parcaliKabulAcVeGit(Boolean(bg.brutlu));
      return;
    }
    dokmeKabulAcVeGit(Boolean(bg.simdiGir));
  }

  function k2Ciz() {
    const d = kiloOku();
    const parcali = st.k2.akis === "parcali";
    const aracEtiket = aracBaslikEtiketi(
      st.k2.kayitliArac || st.k2.tur,
      st.k2.plaka,
      parcali ? "Parçalı araç" : "Dökme araç"
    );
    const ust = altEkranUstBar(aracEtiket, parcali ? "Parçalı · ilk dolu araç tartımı" : "Dökme · brüt tartım");
    const govde = el("div", "ki-govde");
    const onaySerit = vazgecOnaySeridi();
    if (onaySerit) {
      govde.append(onaySerit);
    }
    govde.append(
      ilerlemeCubugu(2, parcali ? "2 / 3 · İlk dolu araç tartımı" : "2 / 3 · Brüt ağırlık")
    );
    govde.append(mesajKutusuKur());
    const k2Belirsiz = kiBelirsizKutusu(st.ts.k2, () => k2TekrarDene());
    if (k2Belirsiz) {
      govde.append(k2Belirsiz);
    }

    // Kısa araç bandı + plakayı değiştir
    const aracBant = el("section", "ki-kart ki-arac-ozet-bant");
    const bantSatir = el("div", "ki-plaka-satir");
    const bantSol = el("div");
    bantSol.append(
      el("strong", null, aracEtiket),
      elKg(
        "div",
        "ki-bekleyen-meta",
        (parcali ? "Parçalı" : "Dökme") +
          (st.k2.kayitliArac && st.k2.kayitliArac.bos_kg ? " · Kayıtlı boş " + kg(st.k2.kayitliArac.bos_kg) : "")
      )
    );
    const geriPlaka = dugme("Değiştir", "ki-cip", () => {
      st.kPlaka.plaka = st.k2.plaka;
      // YD22 (3) + YD44 (1): yalnız aynı plaka ve aynı akışta kalınırsa kilo ve onayı korunur.
      st.k2Tasinan = {
        plaka: st.k2.plaka,
        akis: st.k2.akis,
        brut: st.k2.brut,
        tartimKaynak: st.k2.tartimKaynak,
        brutOnay: st.k2.brutOnay,
      };
      ekranaGec("K_PLAKA");
    });
    geriPlaka.dataset.kiEylem = "k2-plaka-degistir";
    bantSatir.append(bantSol, geriPlaka);
    aracBant.append(bantSatir);
    govde.append(aracBant);

    // Koyu kilo kutusu + rakam tuşları
    const kiloKutu = el("section", "ki-kilo-kutu");
    kiloKutu.append(
      el("div", "ki-kilo-baslik", parcali ? "İLK DOLU ARAÇ AĞIRLIĞI (KG)" : "BRÜT KİLO (KG)")
    );
    const brutGiris = el("input", "ki-kilo-giris-koyu");
    brutGiris.id = "ki-k2-brut";
    brutGiris.type = "text";
    brutGiris.inputMode = "numeric";
    brutGiris.autocomplete = "off";
    brutGiris.placeholder = "0";
    brutGiris.setAttribute("aria-label", parcali ? "İlk dolu araç ağırlığı (kg)" : "Brüt kilo (kg)");
    brutGiris.value = st.k2.brut;
    brutGiris.addEventListener("input", () => {
      st.k2.brut = brutGiris.value;
      st.k2.tartimKaynak = "ELLE";
      k2SoruKapat();
    });
    kiloKutu.append(brutGiris);
    if (d.bagli) {
      const kantarAl = dugme("Kiloyu onayla (kantardan al)", "ki-onay-dugme", () => {
        const ok = kantarKararliOku();
        if (ok.hata) {
          bildirimGoster(ok.hata, "uyari");
          return;
        }
        st.k2.brut = String(Math.round(ok.kg));
        st.k2.tartimKaynak = "KANTAR";
        brutGiris.value = st.k2.brut;
        k2SoruKapat();
      });
      kantarAl.dataset.kiEylem = "k2-kantardan-al";
      kiloKutu.append(kantarAl);
    } else {
      kiloKutu.append(el("div", "ki-ust-alt", "Kantar bağlı değil · elle giriş"));
    }
    govde.append(kiloKutu);

    if (!d.bagli) {
      govde.append(
        rakamTusTakimiKur((tus) => {
          st.k2.brut = kiloTusEkle(st.k2.brut, tus);
          st.k2.tartimKaynak = "ELLE";
          brutGiris.value = st.k2.brut;
          k2SoruKapat();
        })
      );
    }

    const soruYeri = el("div", "ki-brut-onay-yer");
    soruYeri.dataset.kiBrutOnayYer = "1";
    const k2SoruKapat = () => {
      if (st.k2.brutSoru) {
        st.k2.brutSoru = null;
        soruYeri.textContent = "";
        govde.classList.remove("ki-k2-soru-acik");
      }
    };
    if (st.k2.brutSoru) {
      govde.classList.add("ki-k2-soru-acik");
      const soru = st.k2.brutSoru;
      soruYeri.append(
        brutOnayKutusu(
          soru.metin,
          () => {
            st.k2.brutOnay = soru.deger;
            st.k2.brutSoru = null;
            ciz();
            soru.tekrar();
          },
          () => {
            st.k2.brutSoru = null;
            ciz();
            const giris = st.kok ? st.kok.querySelector("#ki-k2-brut") : null;
            if (giris) {
              giris.focus();
            }
          }
        )
      );
    }
    govde.append(soruYeri);

    if (parcali) {
      const kucukBag = dugme("Aracı tartmadan küçük kantara geç →", "ki-ikincil-bag", () =>
        parcaliKabulAcVeGit(false)
      );
      kucukBag.dataset.kiEylem = "k2-kucuk-kantarsiz";
      govde.append(kucukBag);

      const alt = el("div", "ki-alt-dugmeler tek");
      const baslaBtn = dugme("İlk tartımı kaydet · mal sahibine geç", "ki-alt-btn yesil", () =>
        parcaliKabulAcVeGit(true)
      );
      baslaBtn.dataset.kiEylem = "k2-parcali-kaydet";
      alt.append(baslaBtn);
      govde.append(alt);
    } else {
      const alt = el("div", "ki-alt-dugmeler");
      const simdiBtn = dugme("İsmi şimdi gir", "ki-alt-btn yesil", () => dokmeKabulAcVeGit(true));
      simdiBtn.dataset.kiEylem = "k2-simdi";
      const sonraBtn = dugme("İsim sonra · sıraya al", "ki-alt-btn ikincil", () => dokmeKabulAcVeGit(false));
      sonraBtn.dataset.kiEylem = "k2-sonra";
      alt.append(simdiBtn, sonraBtn);
      govde.append(alt);
    }

    st.kok.append(ust, govde);
  }

  // ===================================================================== K3 — MAL SAHİBİ FORMU

  function k3EtkinYontem(k3) {
    if (k3.dokme) {
      return "dokme";
    }
    if (k3.kayitliBosKullan && k3.kayitliArac && Number(k3.kayitliArac.bos_kg) > 0) {
      return "kayitli_bos";
    }
    if (k3.tartimYontemi === "fark" && k3.sonTartimKg !== null && k3.sonTartimKg > 0) {
      return "fark";
    }
    return "kucuk_kantar";
  }

  function k3KontrolAl(k3) {
    const ayar = kabulAyari();
    const yontem = k3EtkinYontem(k3);
    const yeniKg = yontem === "kayitli_bos" ? k3.kayitliArac.bos_kg : k3.yeniAgirlik;
    return k3KayitKontrol({
      dokme: k3.dokme,
      ad: k3.ad,
      telefon: k3.tel,
      kap: k3.kap,
      adet: k3.adet,
      tartilanKg: k3.tartilan,
      boxDaraKg: ayar.box_dara_kg,
      tartimYontemi: yontem,
      oncekiKg: k3.sonTartimKg,
      yeniKg,
    });
  }

  function k3FormAlanlariniTemizle(guncelKabul, sonTartimKg) {
    const eski = st.k3;
    const birlesikKabul = { ...(guncelKabul || eski.kabul), son_tartim_kg: sonTartimKg };
    const yeni = bosK3(birlesikKabul, eski.plaka, null, {
      kayitliArac: eski.kayitliArac,
      aracTur: eski.aracTur,
    });
    yeni.kaydedilenler = eski.kaydedilenler.slice();
    yeni.kuyruklananSms = eski.kuyruklananSms;
    yeni.sonEtiket = eski.sonEtiket;
    st.k3 = yeni;
  }

  async function k3ParcaGonder() {
    const k3 = st.k3;
    const sonuc = await st.ts.k3Parca.gonder({
      kilitDegisti: kilitDegisimiUygula,
      hazirla: async () => {
        const ayar = kabulAyari();
        const yontem = k3EtkinYontem(k3);
        const kontrol = k3KontrolAl(k3);
        if (!kontrol.gecerli) {
          bildirimGoster(kontrol.hata, "hata");
          return { iptal: true };
        }
        const parcaTartilan =
          k3.dokme
            ? ""
            : yontem === "fark" || yontem === "kayitli_bos"
              ? kontrol.hesap.farkKg
              : k3.tartilan;
        const g = await kabulParcaGovdesi(
          {
            tur: k3.dokme ? "dokme" : "parcali",
            ad: kontrol.ad,
            telefon: kontrol.telefon || "",
            yer: k3.yer,
            kap: k3.dokme ? "dokme" : k3.kap,
            kasa: k3.dokme || k3.kap === "dokme" ? 0 : k3.adet,
            tartilanKg: parcaTartilan,
            boxDaraKg: !k3.dokme && k3.kap === "box" ? ayar.box_dara_kg : null,
            bidonAdet: k3.bidon.adet > 0 ? k3.bidon.adet : "",
            bidonLt: k3.bidon.lt ? k3.bidon.lt : "",
            ureticiId: k3.ureticiId,
            tartimKaynak: k3.tartimKaynak,
          },
          anahtarlarAl(),
          kisaAd(),
          islemKimligi(),
          ayar.box_dara_kg
        );
        if (g.hata) {
          bildirimGoster(g.hata, "hata");
          return { iptal: true };
        }
        let yeniSonTartim = k3.sonTartimKg;
        if (!k3.dokme) {
          g.govde.tartim_yontemi = yontem;
          if (yontem === "fark" || yontem === "kayitli_bos") {
            g.govde.onceki_kg = kontrol.hesap.oncekiKg;
            g.govde.yeni_kg = kontrol.hesap.yeniKg;
            yeniSonTartim = kontrol.hesap.yeniKg;
          } else if (k3.sonTartimKg !== null && k3.sonTartimKg > 0) {
            const onceki = yuvarla2(k3.sonTartimKg);
            const beklenen = Math.max(0, yuvarla2(onceki - g.hesap.tartilanKg));
            g.govde.onceki_kg = onceki;
            g.govde.yeni_kg = beklenen;
            yeniSonTartim = beklenen;
          }
        }
        return {
          yol: "/api/yaghane/kabul/" + k3.kabul.id + "/parca",
          yontem: "POST",
          govde: k3.bidon.bidonlar ? {...g.govde,bidonlar:k3.bidon.bidonlar} : g.govde,
          baglam: {
            ad: g.ad,
            tel: g.tel,
            yer: g.yer || "",
            yontem,
            yeniSonTartim,
            hesapYeniKg: yontem === "fark" || yontem === "kayitli_bos" ? kontrol.hesap.yeniKg : yeniSonTartim,
            smsOnay: Boolean(k3.smsOnay),
            dokme: Boolean(k3.dokme),
          },
        };
      },
      cagir: api,
    });
    if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
      return { durum: sonuc.durum };
    }
    if (sonuc.durum === "belirsiz") {
      ciz();
      return { durum: "belirsiz" };
    }
    const r = sonuc.yanit;
    if (r && r.status === 409 && r.body && r.body.hata === "KABUL_KAYDEDILDI") {
      if (st.yardim && st.yardim.yukle) {
        await kilitliYukle();
      }
      ekranaGec("K1");
      bildirimGoster(r.body.mesaj || "Bu araç az önce başka cihazdan kaydedildi.", "uyari");
      return { durum: "hata" };
    }
    if (!r || r.status !== 201 || !r.body) {
      bildirimGoster((r && r.body && r.body.mesaj) || "Kayıt eklenemedi; bağlantıyı kontrol et.", "hata");
      ciz();
      return { durum: "hata" };
    }
    const baglam = sonuc.baglam || {};
    const yanit = r.body;
    st.adlar.set(yanit.id, baglam.ad);
    if (baglam.tel && st.yardim && st.yardim.defter) {
      st.yardim.defter().kaydet(yanit.kod, { tel: baglam.tel });
    }
    const smsIzin = Boolean(smsAcikMi(st.veri) && baglam.smsOnay);
    let smsSonuc = null;
    if (smsIzin && baglam.tel) {
      smsSonuc = await kilitliBekle(() => smsKayitGonderKabul(yanit, baglam.tel, true));
    }
    st.smsBilgi.set(yanit.id, {
      telGirildi: Boolean(baglam.tel),
      smsOnayli: smsIzin,
    });
    const daraBekliyor = Boolean(baglam.dokme && !yanit.net_kesin) || satirDaraBekliyorMu(yanit);
    const etiketVeri = etiketBilgisiKur({
      siraNo: yanit.sira_no,
      kod: yanit.kod,
      ad: baglam.ad,
      kap: yanit.kap,
      kasa: yanit.kasa,
      kgDeger: yanit.kg,
      brutKg: yanit.brut_kg ?? sonuc.govde?.tartilan_kg,
      zaman: yanit.gelis || Date.now(),
      token: yanit.token,
      bidonAdet: yanit.bidon_adet,
      bidonLt: yanit.bidon_lt,
      daraBekliyor,
      yagKg: yanit.yag_kg,
    });
    const etiketBasildi = guvenliEtiketBas(etiketVeri);
    const smsDurum = k5SmsDurumu({
      tur: baglam.dokme ? "dokme" : "parcali",
      veri: st.veri,
      telGirildi: Boolean(baglam.tel),
      smsOnayli: smsIzin,
      smsSonuc,
      daraBekliyor,
    });
    const oge = {
      id: yanit.id,
      siraNo: yanit.sira_no,
      kod: yanit.kod,
      ad: baglam.ad,
      yer: baglam.yer || "",
      kap: yanit.kap,
      kasa: yanit.kasa,
      kg: yanit.kg,
      brutKg: Number(yanit.brut_kg || (sonuc.govde && sonuc.govde.tartilan_kg) || yanit.kg || 0),
      yontem: baglam.yontem,
      yeniKg: baglam.hesapYeniKg,
      daraBekliyor,
      etiketVeri,
      etiketBasildi,
      smsDurum,
      smsKuyrukta: Boolean(!daraBekliyor && smsSonuc && smsSonuc.ok && smsDurum.renk === "yesil"),
    };
    k3.kaydedilenler.push(oge);
    k3.sonEtiket = etiketVeri;
    if (!k3.dokme) {
      k3.sonTartimKg = yanit.son_tartim_kg !== undefined ? yanit.son_tartim_kg : baglam.yeniSonTartim;
      if (k3.kabul) {
        k3.kabul = { ...k3.kabul, son_tartim_kg: k3.sonTartimKg };
      }
    }
    if (oge.smsKuyrukta) {
      k3.kuyruklananSms += 1;
    }
    k3.belirsizMod = null;
    return { durum: "ok", oge };
  }

  async function k3DokmeKaydetTikla() {
    if (herhangiGonderiliyor()) {
      return;
    }
    if (herhangiBelirsiz() && !st.ts.k3Parca.belirsizMi()) {
      return;
    }
    st.k3.belirsizMod = "dokme";
    const sonuc = await k3ParcaGonder();
    if (sonuc.durum !== "ok") {
      return;
    }
    const oge = sonuc.oge;
    if (st.yardim && st.yardim.yukle) {
      await kilitliYukle();
    }
    st.k5 = {
      tur: "dokme",
      plaka: st.k3.plaka,
      tek: oge,
      liste: [oge],
      smsDurum: oge.smsDurum,
      etiketVeri: oge.etiketVeri,
      etiketBasildi: oge.etiketBasildi,
    };
    ekranaGec("K5");
  }

  /** YD22 (5) + YD44 (3): araç seçilince dara kutusu ve rakamlar görünür yere gelir. */
  function k4KiloKutusunuGoster() {
    if (typeof window !== "undefined" && Number(window.innerWidth || 0) > 0 && window.innerWidth <= 600) {
      kaydir(0);
      return;
    }
    const kutu = st.kok ? st.kok.querySelector("[data-ki-k4-kilo]") : null;
    if (kutu && typeof kutu.scrollIntoView === "function") {
      kutu.scrollIntoView({ block: "start" });
    }
  }

  /** YD23: dara uyarısı alt bölümü büyütünce son tuş sırası (Temizle, 0, ⌫) arkada kalmasın. */
  function k4TuslariGoster() {
    const tuslar = st.kok ? st.kok.querySelector(".ki-tuslar") : null;
    const alt = st.kok ? st.kok.querySelector("[data-ki-k4-alt]") : null;
    if (!tuslar || !alt || typeof tuslar.getBoundingClientRect !== "function" || typeof window === "undefined") {
      return;
    }
    const tasma = tuslar.getBoundingClientRect().bottom - alt.getBoundingClientRect().top;
    if (tasma > 0 && typeof window.scrollBy === "function") {
      window.scrollBy(0, tasma + 8);
    }
  }

  /** YD22 (6): K3 isim kutusu ekranda değilse görünür yere kaydırılır (odak verilmez; klavye kendiliğinden açılmaz). */
  function isimKutusunuGoster() {
    const ad = st.kok ? st.kok.querySelector("#ki-k3-ad") : null;
    if (!ad || typeof ad.getBoundingClientRect !== "function" || typeof window === "undefined") {
      return;
    }
    const r = ad.getBoundingClientRect();
    const yukseklik = Number(window.innerHeight || 0);
    if (yukseklik > 0 && (r.top < 0 || r.bottom > yukseklik) && typeof ad.scrollIntoView === "function") {
      ad.scrollIntoView({ block: "center" });
    }
  }

  async function k3SonrakiTikla() {
    if (herhangiGonderiliyor()) {
      return;
    }
    if (herhangiBelirsiz() && !st.ts.k3Parca.belirsizMi()) {
      return;
    }
    st.k3.belirsizMod = "sonraki";
    const sonuc = await k3ParcaGonder();
    if (sonuc.durum !== "ok") {
      return;
    }
    const oge = sonuc.oge;
    const kabulId = st.k3.kabul ? st.k3.kabul.id : null;
    const sonTartimKg = st.k3.sonTartimKg;
    if (st.yardim && st.yardim.yukle) {
      await kilitliYukle();
    }
    const guncelKabul =
      (st.veri && Array.isArray(st.veri.kabuller) && st.veri.kabuller.find((x) => x.id === kabulId)) || st.k3.kabul;
    k3FormAlanlariniTemizle(guncelKabul, sonTartimKg);
    // YD22 (6): yeni mal sahibi için sayfa başa döner; isim kutusu görünür.
    ciz({ basaDon: true });
    isimKutusunuGoster();
    bildirimGoster(
      "✓ Sıra " + oge.siraNo + " · " + oge.ad + " kaydedildi — sonraki mal sahibini girebilirsin.",
      "tamam"
    );
  }

  async function k3KapatGonder() {
    const k3 = st.k3;
    const ilkTartim = k3.kabul && Number(k3.kabul.brut_kg) > 0 ? Number(k3.kabul.brut_kg) : null;
    const sonKayit =
      k3.kapatSonKayit || (k3.kaydedilenler.length ? k3.kaydedilenler[k3.kaydedilenler.length - 1] : null);
    const sonuc = await st.ts.k3Kapat.gonder({
      kilitDegisti: kilitDegisimiUygula,
      hazirla: () => {
        let sonBosKg = null;
        const sonYontem = sonKayit ? sonKayit.yontem : null;
        if (
          (sonYontem === "fark" || sonYontem === "kayitli_bos") &&
          sonKayit.yeniKg !== null &&
          sonKayit.yeniKg !== undefined
        ) {
          sonBosKg = Number(sonKayit.yeniKg);
        } else if (
          k3.sonTartimKg !== null &&
          k3.sonTartimKg !== undefined &&
          (ilkTartim === null || k3.sonTartimKg < ilkTartim)
        ) {
          sonBosKg = Number(k3.sonTartimKg);
        }
        const kapatGovde = { op_id: islemKimligi() };
        if (sonBosKg !== null && sonBosKg >= 0 && (ilkTartim === null || sonBosKg < ilkTartim)) {
          kapatGovde.dara_kg = sonBosKg;
        }
        return {
          yol: "/api/yaghane/kabul/" + k3.kabul.id + "/kapat",
          yontem: "POST",
          govde: kapatGovde,
          baglam: { sonBosKg, sonYontem },
        };
      },
      cagir: api,
    });
    if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
      return;
    }
    if (sonuc.durum === "belirsiz") {
      ciz();
      return;
    }
    const r = sonuc.yanit;
    if (!r || r.status !== 200) {
      bildirimGoster((r && r.body && r.body.mesaj) || "Araç kabulü kapatılamadı.", "hata");
      ciz();
      return;
    }
    const baglam = sonuc.baglam || {};
    if (st.yardim && st.yardim.yukle) {
      await kilitliYukle();
    }
    const sunucuListe = aracKaydedilenler(st.veri ? st.veri.sira : [], k3.kabul.id, adBul);
    const yerelHarita = new Map(k3.kaydedilenler.map((x) => [Number(x.id), x]));
    const tumListe = sunucuListe.length
      ? sunucuListe.map((s) => {
          const y = yerelHarita.get(Number(s.id));
          return {
            id: s.id,
            siraNo: s.siraNo,
            kod: s.kod,
            ad: s.ad || (y ? y.ad : ""),
            yer: (y && y.yer) || kabulYeri(s) || "",
            kap: s.kap,
            kasa: s.kasa,
            kg: s.kg,
            brutKg: s.brutKg,
            daraBekliyor: s.daraBekliyor,
            token: s.token,
            zaman: s.zaman,
            bidon_adet: s.bidon_adet,
            bidon_lt: s.bidon_lt,
          };
        })
      : k3.kaydedilenler.slice();
    const sonOge = tumListe.length ? tumListe[tumListe.length - 1] : null;
    const sonEtiket =
      k3.sonEtiket ||
      (sonKayit && sonKayit.etiketVeri) ||
      (sonOge
        ? etiketBilgisiKur({
            siraNo: sonOge.siraNo,
            kod: sonOge.kod,
            ad: sonOge.ad,
            kap: sonOge.kap,
            kasa: sonOge.kasa,
            kgDeger: sonOge.kg,
            brutKg: sonOge.brutKg,
            daraBekliyor: sonOge.daraBekliyor,
            zaman: sonOge.zaman,
            token: sonOge.token,
            bidonAdet: sonOge.bidon_adet,
            bidonLt: sonOge.bidon_lt,
          })
        : null);
    let smsDurum =
      sonKayit && sonKayit.smsDurum
        ? sonKayit.smsDurum
        : k5SmsDurumu({ tur: "parcali", veri: st.veri, telGirildi: false, smsOnayli: false });
    if (tumListe.length > 1 && k3.kuyruklananSms > 0) {
      smsDurum = {
        renk: "yesil",
        metin: k3.kuyruklananSms > 1 ? "✓ " + k3.kuyruklananSms + " SMS sıraya alındı" : "✓ SMS sıraya alındı",
      };
    }
    // Kayıtlı araç gerçek boş tartımla (±%3 fark) bittiyse K5'te güncelleme sorusu
    let bosGuncelle = null;
    const kayitliArac = k3.kayitliArac || (k3.plaka ? aracBulPlaka(k3.plaka) : null);
    if (kayitliArac && Number(kayitliArac.bos_kg) > 0 && baglam.sonYontem === "fark" && baglam.sonBosKg > 0) {
      const sapma = bosAgirlikSapmaKontrol(kayitliArac.bos_kg, baglam.sonBosKg, "fark");
      if (sapma.sorulsun) {
        bosGuncelle = {
          arac: kayitliArac,
          olculenBosKg: baglam.sonBosKg,
          sapma,
          durum: "bekliyor",
        };
      }
    }
    st.k5 = {
      tur: "parcali",
      plaka: k3.plaka,
      aracBaslik: aracBaslikEtiketi(kayitliArac || k3.aracTur, k3.plaka, "Parçalı araç"),
      tek: tumListe.length === 1 ? tumListe[0] : null,
      liste: tumListe,
      smsDurum,
      etiketVeri: sonEtiket,
      etiketBasildi: Boolean(sonKayit && sonKayit.etiketBasildi),
      bosGuncelle,
    };
    ekranaGec("K5");
  }

  async function k3AracBittiTikla(tutarsizOnayli = false) {
    if (herhangiGonderiliyor()) {
      return;
    }
    if (st.ts.k3Kapat.belirsizMi()) {
      await k3KapatGonder();
      return;
    }
    if (herhangiBelirsiz() && !st.ts.k3Parca.belirsizMi()) {
      return;
    }
    const k3 = st.k3;
    const parcaTekrar = st.ts.k3Parca.belirsizMi();
    const kirli = formKirliMi("K3", {
      ad: k3.ad,
      tel: k3.tel,
      yer: k3.yer,
      tartilan: k3.tartilan,
      yeniAgirlik: k3.yeniAgirlik,
      kayitliBosKullan: k3.kayitliBosKullan,
      bidonAdet: k3.bidon.adet,
    });
    const sonParcaKaydedilecek = parcaTekrar || kirli || k3.kaydedilenler.length === 0;
    let onKontrol = null;
    if (sonParcaKaydedilecek && !parcaTekrar) {
      onKontrol = k3KontrolAl(k3);
      if (!onKontrol.gecerli) {
        bildirimGoster(onKontrol.hata, "hata");
        return;
      }
    }

    // Parçaların brüt toplamı ↔ (ilk dolu tartım − son tartım) tutarlılık denetimi (eşik: max(20 kg, %1))
    const ilkTartim = k3.kabul && Number(k3.kabul.brut_kg) > 0 ? Number(k3.kabul.brut_kg) : null;
    if (ilkTartim !== null && !tutarsizOnayli && !parcaTekrar) {
      const brutler = k3.kaydedilenler.map((x) => Number(x.brutKg || x.kg || 0));
      let kapanisAracKg = k3.sonTartimKg;
      if (onKontrol && onKontrol.hesap) {
        const yontem = k3EtkinYontem(k3);
        const sonBrut = yontem === "fark" || yontem === "kayitli_bos" ? onKontrol.hesap.farkKg : onKontrol.hesap.tartilanKg;
        brutler.push(sonBrut);
        if (yontem === "fark" || yontem === "kayitli_bos") {
          kapanisAracKg = onKontrol.hesap.yeniKg;
        } else if (k3.sonTartimKg !== null) {
          kapanisAracKg = Math.max(0, yuvarla2(k3.sonTartimKg - sonBrut));
        }
      }
      const tutarsiz = parcaliTutarlilikKontrol({
        ilkTartimKg: ilkTartim,
        sonTartimKg: kapanisAracKg,
        parcaBrutler: brutler,
      });
      if (tutarsiz.uyari) {
        k3.tutarsizOnay = tutarsiz;
        ciz();
        return;
      }
    }
    k3.tutarsizOnay = null;

    if (sonParcaKaydedilecek) {
      k3.belirsizMod = "bitir";
      const sonuc = await k3ParcaGonder();
      if (sonuc.durum !== "ok") {
        return;
      }
      const kabulId = k3.kabul ? k3.kabul.id : null;
      const sonTartimKg = k3.sonTartimKg;
      // YD44 (2): /parca 201 sonrası form derhal temizlenir, kayıt listede görünür; /kapat başarısızsa yalnız /kapat yeniden denenir.
      if (st.yardim && st.yardim.yukle) {
        await kilitliYukle();
      }
      const guncelKabul =
        (st.veri && Array.isArray(st.veri.kabuller) && st.veri.kabuller.find((x) => x.id === kabulId)) || k3.kabul;
      k3FormAlanlariniTemizle(guncelKabul, sonTartimKg);
      st.k3.kapatSonKayit = sonuc.oge;
    }
    await k3KapatGonder();
  }

  function k3ParcaTekrarDene() {
    if (st.k3.belirsizMod === "dokme") {
      k3DokmeKaydetTikla();
      return;
    }
    if (st.k3.belirsizMod === "bitir") {
      k3AracBittiTikla(true);
      return;
    }
    k3SonrakiTikla();
  }

  function k3Ciz() {
    const k3 = st.k3;
    const ayar = kabulAyari();
    const d = kiloOku();
    const kayitliArac = k3.kayitliArac || (k3.plaka ? aracBulPlaka(k3.plaka) : null);
    if (kayitliArac && !k3.kayitliArac) {
      k3.kayitliArac = kayitliArac;
    }
    const baslik = aracBaslikEtiketi(
      kayitliArac || k3.aracTur,
      k3.plaka,
      k3.dokme ? "Dökme araç" : "Parçalı araç"
    );
    const altYazi = k3.dokme ? "Mal sahibi bilgisi" : k3.kaydedilenler.length + 1 + ". mal sahibi";
    const ust = altEkranUstBar(baslik, altYazi);

    const govde = el("div", "ki-govde");
    const onaySerit = vazgecOnaySeridi();
    if (onaySerit) {
      govde.append(onaySerit);
    }
    govde.append(mesajKutusuKur());
    if (st.ts.k3Kapat.belirsizMi()) {
      govde.append(kiBelirsizKutusu(st.ts.k3Kapat, () => k3AracBittiTikla(true)));
    } else if (st.ts.k3Parca.belirsizMi()) {
      govde.append(kiBelirsizKutusu(st.ts.k3Parca, () => k3ParcaTekrarDene()));
    } else if (st.ts.kabulIptal.belirsizMi()) {
      const bekleyenIptal = st.ts.kabulIptal.bekleyenAl();
      const iptalId = (bekleyenIptal && bekleyenIptal.baglam && bekleyenIptal.baglam.kabulId) || (k3.kabul && k3.kabul.id);
      govde.append(kiBelirsizKutusu(st.ts.kabulIptal, () => kabulIptalEt(iptalId)));
    }

    // Parçalı üst ağırlık şeridi ("Araç şu an 2.780 kg · Araçta kalan mal ~930 kg")
    if (!k3.dokme) {
      const serit = el("div", "ki-arac-serit");
      serit.dataset.kiAracDurum = "1";
      if (k3.sonTartimKg !== null && k3.sonTartimKg > 0) {
        const kalan = kayitliArac ? kalanMalTahmini(k3.sonTartimKg, kayitliArac.bos_kg) : null;
        let metin = "Araç şu an " + kg(k3.sonTartimKg);
        if (kalan !== null) {
          metin += " · Araçta kalan mal ~" + kg(kalan);
        }
        serit.append(elKg("strong", null, metin));
      } else {
        serit.append(el("strong", null, "İlk araç tartımı alınmadı · küçük kantar modu"));
      }
      govde.append(serit);
    }

    // D1: 0 parçalı kabulde "Aracı iptal et" (hem açık dökme hem 0 parçalı parçalı)
    const iptalMusait = k3.kabul && (k3.dokme || k3.kaydedilenler.length === 0);
    if (iptalMusait) {
      const iptalSatir = el("div", "ki-iptal-satir");
      if (!k3.iptalOnayAcik) {
        const iptalBtn = dugme("Aracı iptal et", "ki-cip tehlike-ikincil", () => {
          k3.iptalOnayAcik = true;
          ciz();
        });
        iptalBtn.dataset.kiEylem = "k3-arac-iptal";
        iptalSatir.append(iptalBtn);
      } else {
        const onayKutu = el("div", "ki-iptal-onay");
        onayKutu.setAttribute("role", "alert");
        onayKutu.append(el("span", null, "Mal sahibi kaydedilmemiş bu araç iptal edilsin mi?"));
        const dugmeler = el("div", "ki-cipler");
        const evet = dugme("Evet, aracı iptal et", "ki-cip tehlike", () => kabulIptalEt(k3.kabul.id));
        evet.dataset.kiEylem = "k3-arac-iptal-onay";
        const vaz = dugme("Vazgeç", "ki-cip", () => {
          k3.iptalOnayAcik = false;
          ciz();
        });
        dugmeler.append(evet, vaz);
        onayKutu.append(dugmeler);
        iptalSatir.append(onayKutu);
      }
      govde.append(iptalSatir);
    }

    if (!k3.dokme && k3.kaydedilenler.length > 0) {
      const kayitCipler = el("div", "ki-cipler");
      kayitCipler.dataset.kiKaydedilenler = "1";
      for (const o of k3.kaydedilenler) {
        const kapYazi =
          o.kap === "dokme"
            ? "dökme"
            : (o.kasa || 0) + " " + String(KABUL_KAP_ETIKET[o.kap] || o.kap || "kasa").toLocaleLowerCase("tr-TR");
        kayitCipler.append(elKg("span", "ki-cip kaydedilen", "✓ " + o.ad + " · " + kapYazi + " · " + (o.daraBekliyor ? kg(o.brutKg) + " brüt" : kg(o.kg))));
      }
      govde.append(kayitCipler);
    }

    if (k3.dokme && k3.kabul) {
      const oz =
        k3.kabul.dara_kg !== null && k3.kabul.dara_kg !== undefined
          ? "Dökme · Brüt " + kg(k3.kabul.brut_kg) + " · Dara " + kg(k3.kabul.dara_kg) + " · Net " + kg(k3.kabul.net_kg)
          : "Dökme · Brüt " + kg(k3.kabul.brut_kg) + " (boşaltım sonrası dara alınınca net kesinleşir)";
      govde.append(elKg("div", "ki-dara-satir", oz));
    }

    // Ad soyad + eski müşteri öneri çipleri (S3, en çok 3)
    const adKart = el("section", "ki-kart");
    const adEtiket = el("label", "ki-etiket", "Mal sahibi adı (zorunlu)");
    adEtiket.htmlFor = "ki-k3-ad";
    const adGiris = el("input", "ki-giris");
    adGiris.id = "ki-k3-ad";
    adGiris.type = "text";
    adKutusuBagla(adGiris);
    adGiris.autocomplete = "off";
    adGiris.placeholder = "Ad soyad";
    adGiris.value = k3.ad;
    const musteriCipler = el("div", "ki-cipler gizli");
    adKart.append(adEtiket, adGiris, musteriCipler);
    govde.append(adKart);

    // Telefon + SMS onay kutusu
    const telKart = el("section", "ki-kart");
    const telEtiket = el("label", "ki-etiket", "Telefon (isteğe bağlı)");
    telEtiket.htmlFor = "ki-k3-tel";
    const telSatir = el("div", "ki-tel-satir");
    const telGiris = el("input", "ki-giris");
    telGiris.id = "ki-k3-tel";
    telGiris.type = "tel";
    telGiris.inputMode = "tel";
    telGiris.maxLength = 18;
    telGiris.autocomplete = "off";
    telGiris.placeholder = "05xx xxx xx xx";
    telGiris.value = k3.tel;
    telGiris.addEventListener("input", () => {
      k3.tel = telGiris.value;
    });
    telSatir.append(telGiris);
    if (smsAcikMi(st.veri)) {
      const smsEtiket = el("label", "ki-sms-onay");
      const smsKutu = el("input");
      smsKutu.type = "checkbox";
      smsKutu.id = "ki-k3-sms";
      smsKutu.checked = k3.smsOnay;
      smsKutu.addEventListener("change", () => {
        k3.smsOnay = smsKutu.checked;
      });
      smsEtiket.append(smsKutu, document.createTextNode("SMS almayı kabul etti"));
      telSatir.append(smsEtiket);
    }
    telKart.append(telEtiket, telSatir);
    govde.append(telKart);

    // Köy / Geldiği yer çipleri (S3, en çok 3 + Başka)
    const yerKart = el("section", "ki-kart");
    const yerEtiket = el("label", "ki-etiket", "Köy / geldiği yer (isteğe bağlı)");
    yerEtiket.htmlFor = "ki-k3-yer";
    const koyOneriler = sonKoyOnerileri([...kabulYerHaritasiAl().values()].reverse(), ureticiListesiAl(), 3);
    const yerCipler = el("div", "ki-cipler");
    const yerGiris = el("input", "ki-giris" + (k3.yerGirisAcik ? "" : " gizli"));
    yerGiris.id = "ki-k3-yer";
    yerGiris.type = "text";
    yerGiris.maxLength = 40;
    yerGiris.autocomplete = "off";
    yerGiris.placeholder = "Köy veya mevki adı";
    yerGiris.value = k3.yer;
    const yerCipleriGuncelle = () => {
      yerCipler.textContent = "";
      for (const koy of koyOneriler) {
        const secili = k3.yer.trim().toLocaleLowerCase("tr-TR") === koy.toLocaleLowerCase("tr-TR");
        const b = dugme(koy, "ki-cip" + (secili ? " secili" : ""), () => {
          k3.yer = secili ? "" : koy;
          yerGiris.value = k3.yer;
          yerCipleriGuncelle();
        });
        b.dataset.kiKoyCip = koy;
        yerCipler.append(b);
      }
      const baskaBtn = dugme("+ Başka", "ki-cip", () => {
        k3.yerGirisAcik = true;
        yerGiris.classList.remove("gizli");
        yerGiris.focus();
      });
      baskaBtn.dataset.kiEylem = "k3-koy-baska";
      yerCipler.append(baskaBtn);
    };
    yerGiris.addEventListener("input", () => {
      k3.yer = yerGiris.value;
      yerCipleriGuncelle();
    });
    yerCipleriGuncelle();
    yerKart.append(yerEtiket, yerCipler, yerGiris);
    govde.append(yerKart);

    const musteriCipleriCiz = () => {
      musteriCipler.textContent = "";
      const oneriler = eskiMusteriOnerileri(ureticiListesiAl(), k3.ad, 3);
      if (!oneriler.length) {
        musteriCipler.classList.add("gizli");
        return;
      }
      musteriCipler.classList.remove("gizli");
      for (const o of oneriler) {
        const b = dugme(o.etiket, "ki-cip", () => {
          k3.ad = o.ad;
          k3.ureticiId = o.id;
          adGiris.value = o.ad;
          if (o.koy) {
            k3.yer = o.koy;
            yerGiris.value = o.koy;
            if (!koyOneriler.some((x) => x.toLocaleLowerCase("tr-TR") === o.koy.toLocaleLowerCase("tr-TR"))) {
              k3.yerGirisAcik = true;
              yerGiris.classList.remove("gizli");
            }
            yerCipleriGuncelle();
          }
          musteriCipler.classList.add("gizli");
        });
        b.dataset.kiMusteriCip = String(o.id);
        musteriCipler.append(b);
      }
    };
    adGiris.addEventListener("input", () => {
      k3.ad = adGiris.value;
      k3.ureticiId = null;
      musteriCipleriCiz();
    });

    // Parçalı tartım kartı: Kap türü + adet + Yöntem seçici (Aracı tart / Küçük kantar) + Kayıtlı boş
    let daraSatir = null;
    let daraHata = null;
    let bidonUyariEl = null;
    let kaydetBtnler = [];
    let sonrakiBtnRef = null;

    const hesapGuncelle = () => {
      let netKg = 0;
      let daraEngeli = false;
      const yontem = k3EtkinYontem(k3);
      if (k3.dokme && k3.kabul) {
        netKg =
          k3.kabul.net_kg !== null && k3.kabul.net_kg !== undefined
            ? Number(k3.kabul.net_kg)
            : Number(k3.kabul.brut_kg || 0);
      } else if (daraSatir && daraHata) {
        if (yontem === "fark" || yontem === "kayitli_bos") {
          const girilenYeni = yontem === "kayitli_bos" ? kayitliArac.bos_kg : k3.yeniAgirlik;
          const fh = farkTartimHesapla({
            oncekiKg: k3.sonTartimKg,
            yeniKg: girilenYeni,
            kap: k3.kap,
            adet: k3.kap === "dokme" ? 0 : k3.adet,
            boxDaraKg: k3.kap === "box" ? ayar.box_dara_kg : null,
          });
          if (fh.bos) {
            daraSatir.classList.add("gizli");
            daraHata.classList.add("gizli");
          } else if (fh.hata) {
            daraEngeli = true;
            daraSatir.classList.add("gizli");
            daraHata.textContent = fh.hata;
            daraHata.classList.remove("gizli");
          } else {
            netKg = fh.netKg;
            daraHata.classList.add("gizli");
            const ozParca = [
              "Fark: " + kgSayi(fh.oncekiKg) + " − " + kgSayi(fh.yeniKg) + " = " + kgSayi(fh.farkKg) + " kg",
            ];
            if (k3.kap === "box" && fh.daraSatiri) {
              ozParca.push(fh.daraSatiri);
            }
            ozParca.push("Net " + kgSayi(fh.netKg) + " kg");
            kiloMetinYaz(daraSatir, ozParca.join(" · "));
            daraSatir.classList.remove("gizli");
          }
        } else {
          const ham = String(k3.tartilan || "").trim();
          if (!ham) {
            daraSatir.classList.add("gizli");
            daraHata.classList.add("gizli");
          } else {
            const h = boxDaraHesapla({
              kap: k3.kap,
              adet: k3.kap === "dokme" ? 0 : k3.adet,
              tartilanKg: ham,
              boxDaraKg: k3.kap === "box" ? ayar.box_dara_kg : null,
            });
            if (h.hata) {
              daraEngeli = true;
              daraSatir.classList.add("gizli");
              daraHata.textContent = h.hata;
              daraHata.classList.remove("gizli");
            } else {
              netKg = h.netKg;
              daraHata.classList.add("gizli");
              if (k3.kap === "box" && h.daraSatiri) {
                kiloMetinYaz(daraSatir, h.daraSatiri + " · Net " + kgSayi(h.netKg) + " kg");
                daraSatir.classList.remove("gizli");
              } else {
                daraSatir.classList.add("gizli");
              }
            }
          }
        }
      }
      for (const b of kaydetBtnler) {
        b.disabled = daraEngeli;
      }
      if (sonrakiBtnRef) {
        const boslaBitir = yontem === "kayitli_bos";
        sonrakiBtnRef.classList.toggle("gizli", boslaBitir);
        sonrakiBtnRef.disabled = daraEngeli || boslaBitir;
      }
      if (bidonUyariEl) {
        const daraYok =
          Boolean(k3.dokme) &&
          (k3.kabul.dara_kg === null || k3.kabul.dara_kg === undefined) &&
          (k3.kabul.net_kg === null || k3.kabul.net_kg === undefined);
        const uy = bidonUyarisi({
          netKg,
          bidonAdet: k3.bidon.adet,
          bidonLt: k3.bidon.lt,
          sezonRandiman: ayar.sezon_randiman,
          daraBekliyor: daraYok,
        });
        if (uy) {
          bidonUyariEl.textContent = uy.metin;
          bidonUyariEl.classList.remove("gizli");
        } else {
          bidonUyariEl.classList.add("gizli");
        }
      }
    };

    if (!k3.dokme) {
      const tartimKart = el("section", "ki-kart");
      tartimKart.append(el("p", "ki-etiket", "Kap türü ve adet"));
      const kapSatir = el("div", "ki-kap-satir");
      const kapCipler = el("div", "ki-cipler");
      const sayac = el("div", "ki-sayac");
      const eksiBtn = dugme("−", "ki-sayac-btn", () => {
        k3.adet = Math.max(1, k3.adet - 1);
        sayacDeger.textContent = String(k3.adet);
        hesapGuncelle();
      });
      eksiBtn.dataset.kiEylem = "k3-adet-eksi";
      const sayacDeger = el("span", "ki-sayac-deger", String(k3.adet));
      sayacDeger.dataset.kiAdet = "1";
      const artiBtn = dugme("+", "ki-sayac-btn", () => {
        k3.adet = Math.min(500, k3.adet + 1);
        sayacDeger.textContent = String(k3.adet);
        hesapGuncelle();
      });
      artiBtn.dataset.kiEylem = "k3-adet-arti";
      sayac.append(eksiBtn, sayacDeger, artiBtn);

      const kapCipleriCiz = () => {
        kapCipler.textContent = "";
        for (const kod of KABUL_KAPLAR) {
          const b = dugme(KABUL_KAP_ETIKET[kod], "ki-cip" + (k3.kap === kod ? " secili" : ""), () => {
            k3.kap = kod;
            if (kod !== "dokme" && k3.adet < 1) {
              k3.adet = 1;
              sayacDeger.textContent = "1";
            }
            kapCipleriCiz();
            hesapGuncelle();
          });
          b.dataset.kiKap = kod;
          kapCipler.append(b);
        }
        sayac.classList.toggle("gizli", k3.kap === "dokme");
      };
      kapCipleriCiz();
      kapSatir.append(kapCipler, sayac);
      tartimKart.append(kapSatir);

      // Yöntem seçicisi: Aracı tart (varsayılan, ilk tartım varsa) / Küçük kantar
      const farkMusait = k3.sonTartimKg !== null && k3.sonTartimKg > 0;
      if (farkMusait) {
        const yontemSec = el("div", "ki-yontem-sec");
        const aracTartBtn = dugme(
          "Aracı tart (fark)",
          "ki-cip" + (k3.tartimYontemi === "fark" ? " secili" : ""),
          () => {
            k3.tartimYontemi = "fark";
            k3.tutarsizOnay = null;
            ciz();
          }
        );
        aracTartBtn.dataset.kiYontem = "fark";
        const kucukBtn = dugme(
          "Küçük kantar",
          "ki-cip" + (k3.tartimYontemi === "kucuk_kantar" ? " secili" : ""),
          () => {
            k3.tartimYontemi = "kucuk_kantar";
            k3.kayitliBosKullan = false;
            k3.tutarsizOnay = null;
            ciz();
          }
        );
        kucukBtn.dataset.kiYontem = "kucuk_kantar";
        yontemSec.append(aracTartBtn, kucukBtn);
        tartimKart.append(yontemSec);
      }

      const etkin = k3EtkinYontem(k3);
      const farkModu = etkin === "fark" || etkin === "kayitli_bos";

      // Kayıtlı boş ağırlığı kullan (yalnız kayıtlı araçta bos_kg > 0 ve bos_kg < sonTartimKg iken)
      if (
        farkModu &&
        kayitliArac &&
        Number(kayitliArac.bos_kg) > 0 &&
        k3.sonTartimKg !== null &&
        Number(kayitliArac.bos_kg) < k3.sonTartimKg
      ) {
        const bosEtiket = el("label", "ki-sms-onay ki-bos-kullan");
        const bosKutu = el("input");
        bosKutu.type = "checkbox";
        bosKutu.id = "ki-kayitli-bos";
        bosKutu.dataset.kiEylem = "k3-kayitli-bos";
        bosKutu.checked = Boolean(k3.kayitliBosKullan);
        bosKutu.addEventListener("change", () => {
          k3.kayitliBosKullan = bosKutu.checked;
          k3.tutarsizOnay = null;
          ciz();
        });
        bosEtiket.htmlFor = bosKutu.id;
        bosEtiket.append(
          bosKutu,
          document.createTextNode("Kayıtlı boş ağırlığı kullan (" + kg(kayitliArac.bos_kg) + ")")
        );
        tartimKart.append(bosEtiket);
      }

      const kiloKutu = el("div", "ki-kilo-kutu yatay");
      const solKilo = el("div");
      solKilo.append(
        el("div", "ki-kilo-baslik", farkModu ? "YENİ ARAÇ AĞIRLIĞI (KG)" : "KÜÇÜK KANTAR KİLOSU (KG)")
      );
      const kgGiris = el("input", "ki-kilo-giris-koyu");
      kgGiris.id = "ki-k3-kg";
      kgGiris.type = "text";
      kgGiris.inputMode = "numeric";
      kgGiris.autocomplete = "off";
      kgGiris.placeholder = "0";
      kgGiris.setAttribute("aria-label", farkModu ? "Yeni araç ağırlığı (kg)" : "Tartılan kilo (kg)");
      if (etkin === "kayitli_bos") {
        kgGiris.value = String(kayitliArac.bos_kg);
        kgGiris.disabled = true;
      } else {
        kgGiris.value = farkModu ? k3.yeniAgirlik : k3.tartilan;
      }
      kgGiris.addEventListener("input", () => {
        if (farkModu) {
          k3.yeniAgirlik = kgGiris.value;
        } else {
          k3.tartilan = kgGiris.value;
        }
        k3.tartimKaynak = "ELLE";
        k3.tutarsizOnay = null;
        hesapGuncelle();
      });
      solKilo.append(kgGiris);
      kiloKutu.append(solKilo);

      const tusKap = el("div", k3.tusAcik && etkin !== "kayitli_bos" ? "" : "gizli");
      if (etkin !== "kayitli_bos") {
        if (d.bagli) {
          const alBtn = dugme("Kantardan al", "ki-cip secili", () => {
            const ok = kantarKararliOku();
            if (ok.hata) {
              bildirimGoster(ok.hata, "uyari");
              return;
            }
            const deger = String(Math.round(ok.kg));
            if (farkModu) {
              k3.yeniAgirlik = deger;
            } else {
              k3.tartilan = deger;
            }
            k3.tartimKaynak = "KANTAR";
            kgGiris.value = deger;
            k3.tutarsizOnay = null;
            hesapGuncelle();
          });
          alBtn.dataset.kiEylem = "k3-kantardan-al";
          kiloKutu.append(alBtn);
        } else {
          const tusBtn = dugme(k3.tusAcik ? "Tuşları gizle" : "Tuş takımı", "ki-vazgec", () => {
            k3.tusAcik = !k3.tusAcik;
            tusKap.classList.toggle("gizli", !k3.tusAcik);
            tusBtn.textContent = k3.tusAcik ? "Tuşları gizle" : "Tuş takımı";
          });
          kiloKutu.append(tusBtn);
        }
        tusKap.append(
          rakamTusTakimiKur((tus) => {
            if (farkModu) {
              k3.yeniAgirlik = kiloTusEkle(k3.yeniAgirlik, tus);
              kgGiris.value = k3.yeniAgirlik;
            } else {
              k3.tartilan = kiloTusEkle(k3.tartilan, tus);
              kgGiris.value = k3.tartilan;
            }
            k3.tartimKaynak = "ELLE";
            k3.tutarsizOnay = null;
            hesapGuncelle();
          })
        );
      }

      daraSatir = el("div", "ki-dara-satir gizli", "");
      daraSatir.dataset.kiBoxDara = "1";
      daraHata = el("div", "ki-mesaj hata gizli", "");
      daraHata.dataset.kiBoxHata = "1";
      tartimKart.append(kiloKutu, tusKap, daraSatir, daraHata);
      govde.append(tartimKart);
    }

    // Bidon çipleri + tahmini yağ uyarısı
    const bidonKart = el("section", "ki-kart");
    bidonKart.append(el("p", "ki-etiket", "Getirilen bidon (isteğe bağlı)"));
    const bidonCipler = el("div", "ki-cipler");
    const bidonCipleriCiz = () => {
      bidonCipler.textContent = "";
      const liste = st.veri?.ayar?.bidonlar;
      if (liste) {
        const sec = k3.bidon.secim || {};
        bidonCipler.append(secici(liste,sec,g=>{
          k3.bidon = {...g,secim:sec};
          hesapGuncelle();
        }));
        return;
      }
      const secim = (k3.bidon && k3.bidon.secim) || {};
      for (const lt of ISTASYON_BIDON_LT) {
        const adet = Number(secim[String(lt)] || 0);
        const secili = adet > 0;
        const etiket = secili ? lt + " lt ×" + adet : lt + " lt";
        const b = dugme(etiket, "ki-cip" + (secili ? " secili" : ""), () => {
          k3.bidon = bidonSecimGuncelle(k3.bidon, lt, 1);
          bidonCipleriCiz();
          hesapGuncelle();
        });
        b.dataset.kiBidon = String(lt);
        if (!secili) {
          bidonCipler.append(b);
        }
        if (secili) {
          const eksi = dugme("−", "ki-cip ki-cip-eksi", () => {
            k3.bidon = bidonSecimGuncelle(k3.bidon, lt, -1);
            bidonCipleriCiz();
            hesapGuncelle();
          });
          eksi.dataset.kiBidonEksi = String(lt);
          eksi.setAttribute("aria-label", lt + " litrelik bidonu bir azalt");
          const grup = el("span", "ki-bidon-grup");
          grup.append(eksi, b);
          bidonCipler.append(grup);
        }
      }
      if (k3.bidon.adet > 0) {
        bidonCipler.append(
          el("span", "ki-bidon-toplam", "Toplam " + k3.bidon.adet + " bidon · " + Math.round(k3.bidon.toplamLt) + " lt")
        );
        bidonCipler.append(
          dugme("Temizle", "ki-cip", () => {
            k3.bidon = bidonSecimGuncelle(null, null);
            bidonCipleriCiz();
            hesapGuncelle();
          })
        );
      }
    };
    bidonCipleriCiz();
    bidonUyariEl = el("div", "ki-bidon-uyari gizli", "");
    bidonUyariEl.dataset.kiBidonUyari = "1";
    bidonKart.append(bidonCipler, bidonUyariEl);
    govde.append(bidonKart);

    // Tutarsızlık uyarısı (satır içi onay, engellemez)
    if (k3.tutarsizOnay && k3.tutarsizOnay.uyari) {
      const uyariKart = el("section", "ki-mesaj uyari ki-tutarsiz-kart");
      uyariKart.dataset.kiTutarsiz = "1";
      uyariKart.setAttribute("role", "alert");
      uyariKart.append(el("p", null, k3.tutarsizOnay.mesaj));
      const dugmeler = el("div", "ki-cipler");
      const yineDe = dugme("Yine de kaydet ve bitir", "ki-cip secili", () => k3AracBittiTikla(true));
      yineDe.dataset.kiEylem = "k3-tutarsiz-onay";
      const kontrolEt = dugme("Kontrol et", "ki-cip", () => {
        k3.tutarsizOnay = null;
        ciz();
      });
      kontrolEt.dataset.kiEylem = "k3-tutarsiz-iptal";
      dugmeler.append(yineDe, kontrolEt);
      uyariKart.append(dugmeler);
      govde.append(uyariKart);
    }

    // Alt kaydet düğmeleri
    if (k3.dokme) {
      const alt = el("div", "ki-alt-dugmeler tek");
      const btn = dugme("Kaydet ve sıraya al", "ki-alt-btn yesil", k3DokmeKaydetTikla);
      btn.dataset.kiEylem = "k3-dokme-kaydet";
      kaydetBtnler = [btn];
      alt.append(btn);
      govde.append(alt);
    } else {
      const boslaBitir = k3EtkinYontem(k3) === "kayitli_bos";
      const alt = el("div", "ki-alt-dugmeler" + (boslaBitir ? " tek" : ""));
      const sonrakiBtn = dugme("Kaydet · sonraki mal sahibi", "ki-alt-btn ikincil", k3SonrakiTikla);
      sonrakiBtn.dataset.kiEylem = "k3-sonraki";
      const bitirBtn = dugme("Kaydet · araç bitti", "ki-alt-btn yesil", () => k3AracBittiTikla(false));
      bitirBtn.dataset.kiEylem = "k3-bitir";
      sonrakiBtnRef = sonrakiBtn;
      kaydetBtnler = [sonrakiBtn, bitirBtn];
      alt.append(sonrakiBtn, bitirBtn);
      govde.append(alt);
    }

    hesapGuncelle();
    st.kok.append(ust, govde);
  }

  // ===================================================================== K4 — BOŞ ARAÇ · DARA AL

  async function k4OnaylaTikla(secili, bosKg = null) {
    if (herhangiGonderiliyor()) {
      return;
    }
    if (herhangiBelirsiz() && !st.ts.k4.belirsizMi()) {
      return;
    }
    if (!secili && !st.ts.k4.belirsizMi()) {
      return;
    }
    const sonuc = await st.ts.k4.gonder({
      kilitDegisti: kilitDegisimiUygula,
      hazirla: () => {
        const kayitli = bosKg != null;
        const kontrol = daraOnayKontrol(secili.brut_kg, bosKg ?? st.k4.dara);
        if (!kontrol.gecerli) {
          bildirimGoster(kontrol.hata || "Dara kilosunu kontrol et.", "hata");
          return { iptal: true };
        }
        const plaka = plakaBul(secili.kabul || secili.satir);
        const kayitliArac = plaka ? aracBulPlaka(plaka) : null;
        let bosGuncelle = null;
        if (!kayitli && kayitliArac && Number(kayitliArac.bos_kg) > 0 && kontrol.daraKg > 0) {
          const sapma = bosAgirlikSapmaKontrol(kayitliArac.bos_kg, kontrol.daraKg, "fark");
          if (sapma.sorulsun) {
            bosGuncelle = {
              arac: kayitliArac,
              olculenBosKg: kontrol.daraKg,
              sapma,
              durum: "bekliyor",
            };
          }
        }
        const yol =
          secili.kaynak === "sira"
            ? "/api/yaghane/sira/" + secili.satir.id + "/tartim"
            : "/api/yaghane/kabul/" + secili.id + "/dara";
        return {
          yol,
          yontem: "POST",
          govde: {
            op_id: islemKimligi(),
            beklenen_brut_kg: kontrol.brutKg,
            dara_kg: kontrol.daraKg,
            tartim_kaynak: kayitli ? "ELLE" : st.k4.tartimKaynak,
          },
          baglam: { secili, kontrol, plaka, bosGuncelle, kayitli },
        };
      },
      cagir: api,
    });
    if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
      return;
    }
    if (sonuc.durum === "belirsiz") {
      ciz();
      return;
    }
    const baglam = sonuc.baglam || {};
    const hedefSecili = baglam.secili || secili;
    const kontrol = baglam.kontrol;
    const plaka = baglam.plaka || "";
    const bosGuncelle = baglam.bosGuncelle || null;
    const r = sonuc.yanit;
    if (hedefSecili && hedefSecili.kaynak === "sira") {
      const satir = hedefSecili.satir;
      if (r && r.status === 409) {
        if (st.yardim && st.yardim.yukle) {
          await kilitliYukle();
        }
        ekranaGec("K1");
        bildirimGoster((r.body && r.body.mesaj) || "Bu aracın darası az önce kaydedildi.", "uyari");
        return;
      }
      if (!r || r.status !== 200 || !r.body) {
        bildirimGoster((r && r.body && r.body.mesaj) || "Dara kaydedilemedi.", "hata");
        ciz();
        return;
      }
      if (!baglam.kayitli && satir.uretici_id && plaka) {
        await kilitliBekle(() => kantarPlakaHafizaKaydet(satir.uretici_id, plaka, kontrol.daraKg).catch(() => {}));
      }
      const netKg = Number(r.body.kg);
      const ad = adBul(satir);
      const yer = kabulYeri(satir);
      const kayitliSms = st.smsBilgi.get(satir.id) || null;
      const defterTel = st.yardim && st.yardim.defter && satir.kod ? st.yardim.defter().al(satir.kod) : null;
      const telGirildi = kayitliSms ? kayitliSms.telGirildi : defterTel ? true : null;
      const smsOnayli = kayitliSms ? kayitliSms.smsOnayli : null;
      const smsDurum = k5SmsDurumu({
        tur: "dara",
        veri: st.veri,
        telGirildi,
        smsOnayli,
      });
      const etiketVeri = etiketBilgisiKur({
        siraNo: satir.sira_no,
        kod: satir.kod,
        ad,
        kap: satir.kap || "dokme",
        kasa: satir.kasa || 0,
        kgDeger: netKg,
        zaman: satir.gelis || Date.now(),
        token: satir.token,
        bidonAdet: satir.bidon_adet,
        bidonLt: satir.bidon_lt,
      });
      if (st.yardim && st.yardim.yukle) {
        await kilitliYukle();
      }
      st.k5 = {
        tur: "dara",
        kayitli: baglam.kayitli,
        plaka,
        tek: {
          id: satir.id,
          siraNo: satir.sira_no,
          kod: satir.kod,
          ad,
          yer,
          kg: netKg,
        },
        liste: [{ id: satir.id, siraNo: satir.sira_no, kod: satir.kod, ad, yer, kg: netKg }],
        netKg,
        brutKg: kontrol.brutKg,
        daraKg: kontrol.daraKg,
        smsDurum,
        etiketVeri,
        etiketBasildi: false,
        bosGuncelle,
      };
      ekranaGec("K5");
      return;
    }

    // İsim bekleyen dökme kabulde ön dara
    if (r && r.status === 409) {
      if (st.yardim && st.yardim.yukle) {
        await kilitliYukle();
      }
      ekranaGec("K1");
      bildirimGoster((r.body && r.body.mesaj) || "Bu araç az önce güncellendi.", "uyari");
      return;
    }
    if (!r || r.status !== 200 || !r.body) {
      bildirimGoster((r && r.body && r.body.mesaj) || "Ön dara kaydedilemedi.", "hata");
      ciz();
      return;
    }
    if (st.yardim && st.yardim.yukle) {
      await kilitliYukle();
    }
    st.k5 = {
      tur: "on_dara",
      plaka,
      aracBaslik: aracBasligiBul(hedefSecili.kabul, plaka, "Plakasız araç"),
      brutKg: kontrol.brutKg,
      daraKg: kontrol.daraKg,
      netKg: Number(r.body.net_kg),
      smsDurum: k5SmsDurumu({ tur: "on_dara", veri: st.veri }),
      etiketVeri: null,
      etiketBasildi: false,
      bosGuncelle,
    };
    ekranaGec("K5");
  }

  function k4Ciz() {
    const veri = st.veri || {};
    const simdi = veri.simdi || Date.now();
    const d = kiloOku();
    const ust = altEkranUstBar("Boş araç · dara al", "2. tartım · net kesinleştir");
    const govde = el("div", "ki-govde");
    const onaySerit = vazgecOnaySeridi();
    if (onaySerit) {
      govde.append(onaySerit);
    }
    govde.append(mesajKutusuKur());
    const k4Belirsiz = kiBelirsizKutusu(st.ts.k4, () => k4OnaylaTikla(null));
    if (k4Belirsiz) {
      govde.append(k4Belirsiz);
    }

    const araclar = k4DaraListesi(veri.sira, veri.kabuller);
    if (!araclar.length) {
      govde.append(el("div", "ki-kart", "Şu an dara bekleyen araç yok."));
      const donBtn = dugme("Ana ekrana dön", "ki-alt-btn yesil", () => ekranaGec("K1"));
      govde.append(donBtn);
      st.kok.append(ust, govde);
      return;
    }

    let secili = araclar.find((a) => aracAnahtari(a) === st.k4.secimAnahtari) || null;
    if (!secili && st.k4.secimAnahtari) {
      st.k4 = k4AracSecimiUygula(st.k4, null).k4;
      st.k4.listeAcik = true;
    }
    if (!secili && araclar.length === 1) {
      secili = araclar[0];
      const sonraki = k4AracSecimiUygula(st.k4, aracAnahtari(secili));
      st.k4 = sonraki.k4;
      st.k4.listeAcik = false;
      if (sonraki.degisti) {
        mesajTemizle();
      }
    }

    const listeKatli = Boolean(secili && !st.k4.listeAcik);
    const listeSar = el("div", "ki-k4-liste-sar" + (listeKatli ? " katli" : ""));
    listeSar.dataset.kiK4ListeSar = "1";
    listeSar.append(el("h2", "ki-bolum-baslik", "HANGİ ARAÇ DÖNDÜ?"));
    const liste = el("div", "ki-bekleyen-liste");
    for (const a of araclar) {
      const anahtar = aracAnahtari(a);
      const buSecili = secili && aracAnahtari(secili) === anahtar;
      const kart = el("button", "ki-arac-kart" + (buSecili ? " secili" : ""));
      kart.type = "button";
      kart.dataset.kiDaraArac = anahtar;
      kart.setAttribute("aria-pressed", buSecili ? "true" : "false");
      const isaret = el("span", "ki-arac-isaret", buSecili ? "✓" : "");
      const bilgi = el("div", "ki-bekleyen-bilgi");
      const plaka = plakaBul(a.kabul || a.satir);
      const kayitli = plaka ? aracBulPlaka(plaka) : null;
      const aracEtiket = kayitli ? aracBaslikEtiketi(kayitli, plaka) : plaka;
      const ad = a.kaynak === "sira" ? adBul(a.satir) : "İsim bekliyor";
      bilgi.append(
        el("p", "ki-bekleyen-baslik", (aracEtiket ? aracEtiket + " · " : "") + (ad || "İsimsiz")),
        elKg(
          "p",
          "ki-bekleyen-meta",
          (a.sira_no ? "Sıra " + a.sira_no + " · " : "") + "Brüt " + kg(a.brut_kg) + " · Geliş " + gelisYazisi(a.gelis, simdi)
        )
      );
      kart.append(isaret, bilgi);
      kart.addEventListener("click", () => {
        if (herhangiGonderiliyor() || st.ts.k4.belirsizMi()) {
          return;
        }
        const sonraki = k4AracSecimiUygula(st.k4, anahtar);
        st.k4 = sonraki.k4;
        st.k4.listeAcik = false;
        if (sonraki.degisti) {
          st.vazgecOnayAcik = false;
          mesajTemizle();
        }
        ciz();
        k4KiloKutusunuGoster();
      });
      liste.append(kart);
    }
    listeSar.append(liste);
    govde.append(listeSar);

    const seciliPlaka = secili ? plakaBul(secili.kabul || secili.satir) : "";
    const seciliAd = secili && secili.kaynak === "sira" ? adBul(secili.satir) : "";
    const seciliYazi = secili
      ? [seciliPlaka, seciliAd].filter(Boolean).join(" · ") || (secili.sira_no ? "Sıra " + secili.sira_no : "İsimsiz araç")
      : "";

    if (listeKatli) {
      const seciliBar = el("div", "ki-k4-secili-bar");
      seciliBar.dataset.kiK4SeciliBar = "1";
      const seciliBilgi = el("div", "ki-k4-secili-bilgi");
      seciliBilgi.append(
        el("strong", "ki-k4-secili-ad", seciliYazi),
        elKg("span", "ki-k4-secili-meta", "Brüt " + kg(secili.brut_kg))
      );
      const degistirBtn = dugme("Aracı değiştir", "ki-cip ki-k4-degistir", () => {
        if (herhangiGonderiliyor() || st.ts.k4.belirsizMi()) {
          return;
        }
        st.k4.listeAcik = true;
        ciz();
      });
      degistirBtn.dataset.kiEylem = "k4-arac-degistir";
      seciliBar.append(seciliBilgi, degistirBtn);
      govde.append(seciliBar);
    }

    // Dara kilo kutusu (seçili araç burada da yazar: liste yukarıda kalsa da hangi araca dara girildiği görünür)
    const kiloKutu = el("section", "ki-kilo-kutu ki-k4-kilo-kutu");
    kiloKutu.dataset.kiK4Kilo = "1";
    const kiloSol = el("div", "ki-k4-kilo-bas");
    kiloSol.append(el("div", "ki-kilo-baslik", "BOŞ ARAÇ DARASI (KG)"));
    if (secili) {
      const seciliEl = el("div", "ki-k4-secili", seciliYazi);
      seciliEl.dataset.kiK4Secili = "1";
      kiloSol.append(seciliEl);
    }
    kiloKutu.append(kiloSol);
    const daraGiris = el("input", "ki-kilo-giris-koyu");
    daraGiris.id = "ki-k4-dara";
    daraGiris.type = "text";
    daraGiris.inputMode = "numeric";
    daraGiris.autocomplete = "off";
    daraGiris.placeholder = "0";
    daraGiris.setAttribute("aria-label", "Boş araç darası (kg)");
    daraGiris.value = st.k4.dara;
    kiloKutu.append(daraGiris);
    if (secili?.kaynak === "sira") {
      const bos = kayitliBosKg(aracListesiAl(), plakaBul(secili.satir), secili.brut_kg);
      if (bos != null) {
        const metin = "Kayıtlı boş ağırlığı kullan (" + kg(bos) + ")";
        kiloKutu.append(dugme(metin, "ki-onay-dugme", () => {
          if (!window.confirm("Boş tartım yapılmadan " + kg(bos) + " kayıtlı dara kullanılsın mı?")) {
            return;
          }
          k4OnaylaTikla(secili, bos);
        }));
      } else {
        kiloKutu.append(el("small", "", "Net bekleniyor"));
      }
    }
    if (d.bagli) {
      const alBtn = dugme("Kantardan al", "ki-onay-dugme", () => {
        if (st.gonderiliyor) {
          return;
        }
        const ok = kantarKararliOku();
        if (ok.hata) {
          bildirimGoster(ok.hata, "uyari");
          return;
        }
        st.k4.dara = String(Math.round(ok.kg));
        st.k4.tartimKaynak = "KANTAR";
        daraGiris.value = st.k4.dara;
        ucluGuncelle();
      });
      alBtn.dataset.kiEylem = "k4-kantardan-al";
      kiloKutu.append(alBtn);
    } else {
      kiloKutu.append(el("div", "ki-ust-alt", "Kantar bağlı değil · elle giriş"));
    }
    govde.append(kiloKutu);

    if (!d.bagli) {
      govde.append(
        rakamTusTakimiKur((tus) => {
          if (st.gonderiliyor) {
            return;
          }
          st.k4.dara = kiloTusEkle(st.k4.dara, tus);
          st.k4.tartimKaynak = "ELLE";
          daraGiris.value = st.k4.dara;
          ucluGuncelle();
          k4TuslariGoster();
        })
      );
    }

    // Brüt − Dara = Net üçlüsü
    const uclu = el("section", "ki-uclu");
    const brutDeger = el("div", "ki-uclu-deger", secili ? kg(secili.brut_kg) : "—");
    const daraDeger = el("div", "ki-uclu-deger", "—");
    const netDeger = el("div", "ki-uclu-deger net", "—");
    const ucluHucre = (etiket, degerEl) => {
      const h = el("div");
      h.append(el("div", "ki-uclu-etiket", etiket), degerEl);
      return h;
    };
    brutDeger.classList.add("brut");
    uclu.append(ucluHucre("Brüt", brutDeger), ucluHucre("Dara", daraDeger), ucluHucre("Net", netDeger));

    const hataBant = el("div", "ki-mesaj hata gizli", "");
    hataBant.dataset.kiDaraHata = "1";
    hataBant.setAttribute("role", "alert");

    const smsBilgiEl = el("div", "ki-sms-bilgi gizli", "");
    smsBilgiEl.dataset.kiK4Sms = "1";

    const onaylaBtn = dugme(k4OnayEtiketi(secili, seciliPlaka), "ki-onay-dugme", () => k4OnaylaTikla(secili));
    onaylaBtn.dataset.kiEylem = "k4-onayla";

    // YD44 (3): uzun SMS açıklaması sabit alandan çıkıp kayan bölüme iner.
    govde.append(smsBilgiEl);

    // YD22 (5): Brüt/Dara/Net, uyarı ve "Darayı onayla" ekranın altında sabit durur (liste uzunken de).
    const altBolum = el("section", "ki-k4-alt");
    altBolum.dataset.kiK4Alt = "1";
    altBolum.setAttribute("aria-label", "Dara özeti ve onay");
    altBolum.append(uclu, hataBant, onaylaBtn);
    govde.append(altBolum);

    const ucluGuncelle = () => {
      if (!secili) {
        brutDeger.textContent = "—";
        daraDeger.textContent = "—";
        netDeger.textContent = "—";
        hataBant.classList.add("gizli");
        smsBilgiEl.classList.add("gizli");
        onaylaBtn.disabled = true;
        return;
      }
      brutDeger.textContent = kg(secili.brut_kg);
      const kontrol = daraOnayKontrol(secili.brut_kg, st.k4.dara);
      daraDeger.textContent = kontrol.daraKg !== null ? kg(kontrol.daraKg) : "—";
      netDeger.textContent = kontrol.netKg !== null ? kg(kontrol.netKg) : "—";
      if (!kontrol.bos && !kontrol.gecerli) {
        hataBant.textContent = kontrol.hata;
        hataBant.classList.remove("gizli");
      } else {
        hataBant.textContent = "";
        hataBant.classList.add("gizli");
      }
      const ad = secili.kaynak === "sira" ? adBul(secili.satir) : "";
      const smsMetin = k4SmsBilgiMetni({ secili, veri, ad, netKg: kontrol.netKg });
      if (smsMetin) {
        kiloMetinYaz(smsBilgiEl, smsMetin);
        smsBilgiEl.classList.remove("gizli");
      } else {
        smsBilgiEl.classList.add("gizli");
      }
      onaylaBtn.disabled = !kontrol.gecerli || st.gonderiliyor;
    };

    daraGiris.addEventListener("input", () => {
      st.k4.dara = daraGiris.value;
      st.k4.tartimKaynak = "ELLE";
      ucluGuncelle();
      k4TuslariGoster();
    });
    ucluGuncelle();
    st.kok.append(ust, govde);
  }

  // ===================================================================== K5 — KAYDEDİLDİ

  function k5Ciz() {
    const k5 = st.k5 || {};
    const sar = el("section", "ki-k5");
    sar.setAttribute("aria-live", "polite");
    sar.addEventListener("pointerdown", () => k5ZamanlayiciDurdur(true));
    sar.addEventListener("keydown", () => k5ZamanlayiciDurdur(true));

    sar.append(
      el("div", "ki-k5-tik", "✓"),
      el("h1", "ki-k5-baslik", k5.tur === "duzelt" ? "Kayıt düzeltildi" : "Kaydedildi")
    );

    const kart = el("div", "ki-k5-kart");
    const liste = Array.isArray(k5.liste) ? k5.liste : [];
    if (k5.tur === "isim_bekliyor") {
      kart.append(
        el("div", "ki-k5-etiket", "DURUM"),
        el("div", "ki-k5-no metin", "İsim bekliyor"),
        el("div", "ki-k5-ad", k5.aracBaslik || k5.plaka || "Plakasız araç"),
        elKg("div", "ki-k5-alt", "Brüt " + kg(k5.brutKg) + " · Geliş sırası korundu")
      );
    } else if (k5.tur === "on_dara") {
      kart.append(
        el("div", "ki-k5-etiket", "ÖN DARA KAYDEDİLDİ"),
        elKg("div", "ki-k5-no metin", kg(k5.netKg) + " net"),
        el("div", "ki-k5-ad", k5.aracBaslik || k5.plaka || "Plakasız araç"),
        elKg("div", "ki-k5-alt", "Brüt " + kg(k5.brutKg) + " · Dara " + kg(k5.daraKg) + " · İsim bekliyor")
      );
    } else if (liste.length > 1) {
      const toplamNet = liste.reduce((t, x) => t + Number(x.daraBekliyor ? x.brutKg : x.kg || 0), 0);
      const toplamEtiket = liste.some(x => x.daraBekliyor) ? "Toplam " : "Toplam net ";
      kart.append(
        el("div", "ki-k5-etiket", "ARAÇ TAMAMLANDI · " + liste.length + " MAL SAHİBİ"),
        elKg("div", "ki-k5-alt", [k5.aracBaslik || k5.plaka || "Plakasız", toplamEtiket + kg(toplamNet)].join(" · "))
      );
      const ul = el("ul", "ki-k5-liste");
      ul.dataset.kiK5Liste = "1";
      for (const o of liste) {
        const li = el("li");
        li.append(
          el("span", "ki-k5-liste-no", "Sıra " + (o.siraNo || "–")),
          el("span", null, o.ad || "İsimsiz"),
          el("span", null, o.daraBekliyor ? kg(o.brutKg) + " brüt" : kg(o.kg))
        );
        ul.append(li);
      }
      kart.append(ul);
    } else {
      const tek = k5.tek || liste[0] || {};
      const altParca = [];
      if (k5.plaka) {
        altParca.push(k5.plaka);
      }
      if (tek.yer) {
        altParca.push(tek.yer);
      }
      if (Number(tek.kg) > 0) {
        altParca.push(tek.daraBekliyor ? "Brüt " + kg(tek.brutKg ?? tek.kg) + " (dara bekliyor)" : "Net " + kg(tek.kg));
      }
      kart.append(
        el("div", "ki-k5-etiket", "SIRA NO"),
        el("div", "ki-k5-no", tek.siraNo ? String(tek.siraNo) : "–"),
        el("div", "ki-k5-ad", tek.ad || "İsimsiz"),
        elKg("div", "ki-k5-alt", altParca.join(" · "))
      );
    }
    sar.append(kart);

    // ±%3 boş ağırlık güncelleme kartı
    if (k5.bosGuncelle) {
      const bg = k5.bosGuncelle;
      const bosKart = el("div", "ki-bos-guncelle-kart");
      bosKart.dataset.kiBosGuncelle = "1";
      if (bg.durum === "bekliyor") {
        const bosGuncelleCalistir = async () => {
          if (herhangiGonderiliyor()) {
            return;
          }
          if (herhangiBelirsiz() && !st.ts.bosAgirlik.belirsizMi()) {
            return;
          }
          const sonuc = await aracBosAgirlikGuncelle(bg.arac, bg.olculenBosKg, {
            tekSefer: st.ts.bosAgirlik,
            kilitDegisti: kilitDegisimiUygula,
          });
          if (sonuc.mesgul) {
            return;
          }
          if (sonuc.belirsiz) {
            bg.hata = "";
            ciz();
            return;
          }
          if (!sonuc.ok) {
            bg.hata = sonuc.hata || "Boş ağırlık güncellenemedi.";
            ciz();
            return;
          }
          bg.durum = "guncellendi";
          ciz();
          k5ZamanlayiciBaslat();
        };
        bosKart.append(el("p", "ki-bos-guncelle-metin", bg.sapma.mesaj));
        const bDugme = el("div", "ki-bos-guncelle-dugmeler");
        const evetBtn = dugme("Evet, " + kg(bg.olculenBosKg) + " yap", "ki-k5-btn yesil", bosGuncelleCalistir);
        evetBtn.dataset.kiEylem = "k5-bos-evet";
        const hayirBtn = dugme("Hayır, kalsın", "ki-k5-btn koyu", () => {
          bg.durum = "reddedildi";
          ciz();
          k5ZamanlayiciBaslat();
        });
        hayirBtn.dataset.kiEylem = "k5-bos-hayir";
        bDugme.append(evetBtn, hayirBtn);
        bosKart.append(bDugme);
        const bosBelirsiz = kiBelirsizKutusu(st.ts.bosAgirlik, bosGuncelleCalistir, () => {
          bg.durum = "reddedildi";
          ciz();
          k5ZamanlayiciBaslat();
        });
        if (bosBelirsiz) {
          bosKart.append(bosBelirsiz);
        }
        if (bg.hata) {
          bosKart.append(el("p", "ki-k5-durum turuncu", bg.hata));
        }
        sar.append(bosKart);
      } else if (bg.durum === "guncellendi") {
        bosKart.append(el("div", "ki-k5-durum yesil", "✓ Kayıtlı boş ağırlık " + kg(bg.olculenBosKg) + " yapıldı"));
        sar.append(bosKart);
      }
    }

    const durumlar = el("div", "ki-k5-durumlar");
    if (k5.kayitli) {
      durumlar.append(el("div", "ki-k5-durum", "Kayıtlı boş ağırlık kullanıldı."));
    }
    if (k5.tur === "dara" && Number(k5.netKg) > 0) {
      durumlar.append(elKg("div", "ki-k5-durum yesil", "✓ Net kilo kesinleşti · " + kg(k5.netKg)));
    } else if (k5.tur === "duzelt") {
      const etiketEl = el("div", "ki-k5-durum yesil", "✓ Etiket ofiste yeniden basılacak");
      etiketEl.dataset.kiK5Etiket = "1";
      durumlar.append(etiketEl);
      if (k5.smsGonderilmisti) {
        durumlar.append(el("div", "ki-k5-durum turuncu", "SMS daha önce gönderilmişti · yeni SMS gitmedi"));
      }
    } else if (k5.etiketVeri) {
      const etiketEl = el("div", "ki-k5-durum yesil", "✓ Etiket ofiste basılacak");
      etiketEl.dataset.kiK5Etiket = "1";
      durumlar.append(etiketEl);
    }
    if (k5.smsDurum && k5.smsDurum.metin) {
      const smsEl = el("div", "ki-k5-durum " + k5.smsDurum.renk, k5.smsDurum.metin);
      smsEl.dataset.kiK5Sms = "1";
      durumlar.append(smsEl);
    }
    sar.append(durumlar);

    const dugmeler = el("div", "ki-k5-dugmeler tek");
    const anaBtn = dugme("Ana ekrana dön", "ki-k5-btn yesil", () => ekranaGec("K1"));
    anaBtn.dataset.kiEylem = "k5-ana";
    dugmeler.append(anaBtn);
    sar.append(dugmeler);

    const soruBekliyor = Boolean(k5.bosGuncelle && k5.bosGuncelle.durum === "bekliyor");
    const sayacMetin = soruBekliyor
      ? "Boş ağırlık sorusu yanıtlanınca ana ekrana dönülür"
      : st.k5Durdu
        ? "Otomatik dönüş durduruldu"
        : st.k5Kalan + " sn sonra ana ekrana dönülür";
    const sayac = el("p", "ki-k5-sayac", sayacMetin);
    sayac.dataset.kiK5Sayac = "1";
    sar.append(sayac);

    st.kok.append(sar);
  }

  // ===================================================================== K_DUZELT — 10 DK KENDİ KAYDINI DÜZELTME (YD15)

  function kDuzeltAc(satir) {
    if (!satir) {
      return;
    }
    const mevcutAd = adBul(satir) || "";
    const mevcutYer = kabulYeri(satir) || "";
    const mevcutKap = satir.kap_turu || satir.kap || "kasa";
    const def = st.yardim && typeof st.yardim.defter === "function" ? st.yardim.defter() : null;
    const kayitliTel = def && satir.kod ? def.al(satir.kod) || "" : "";
    const brVar = satir.brut_kg !== null && satir.brut_kg !== undefined;
    st.kDuzelt = {
      satir,
      ad: mevcutAd,
      eskiAd: mevcutAd,
      tel: kayitliTel,
      eskiTel: kayitliTel,
      smsGonderildi: Boolean(satir.sms_gonderildi),
      smsOnay: Boolean(kayitliTel && !satir.sms_gonderildi),
      smsIptal: false,
      yer: mevcutYer,
      eskiYer: mevcutYer,
      kap: mevcutKap,
      kasa: mevcutKap === "dokme" ? 0 : Number(satir.kasa || 1),
      kg: satir.kg !== null && satir.kg !== undefined ? String(satir.kg).replace(".", ",") : "",
      brutVar: brVar,
      brut: brVar ? String(satir.brut_kg).replace(".", ",") : "",
      brutOnay: brVar ? Number(satir.brut_kg) : null,
      brutSoru: null,
      dara: satir.dara_kg !== null && satir.dara_kg !== undefined ? String(satir.dara_kg).replace(".", ",") : "",
      bidonAdet: satir.bidon_adet ? String(satir.bidon_adet) : "",
      bidonLt: satir.bidon_lt ? String(satir.bidon_lt).replace(".", ",") : "",
      degisti: false,
    };
    ekranaGec("K_DUZELT");
  }

  async function kDuzeltKaydet() {
    if (herhangiGonderiliyor() || !st.kDuzelt) {
      return;
    }
    if (herhangiBelirsiz() && !st.ts.kDuzelt.belirsizMi()) {
      return;
    }
    const kd = st.kDuzelt;
    const s = kd.satir;
    const sonuc = await st.ts.kDuzelt.gonder({
      kilitDegisti: kilitDegisimiUygula,
      hazirla: async () => {
        const anahtarlar = anahtarlarAl();
        const yeniAd = String(kd.ad || "").trim();
        const yeniYer = String(kd.yer || "").trim();
        const kap = kd.kap;
        let kasa = 0;
        if (kap !== "dokme") {
          kasa = Number(String(kd.kasa || "").trim());
          if (!Number.isInteger(kasa) || kasa < 1 || kasa > 500) {
            bildirimGoster("Kap adedi 1 ile 500 arasında olmalı.", "hata");
            return { iptal: true };
          }
        }

        const govde = {
          op_id: islemKimligi(),
          kap,
          kasa,
        };

        if (kd.brutVar) {
          // YD22 (1): ofisteki brutDenetle; 20.000 kg üstü yeni değer bir kez sorulur (kayıttaki değer önceden onaylı).
          const denetim = brutDenetle(kd.brut, kd.brutOnay, true);
          if (denetim.hata) {
            bildirimGoster(denetim.hata, "hata");
            return { iptal: true };
          }
          if (denetim.onayGerekli) {
            kd.brutSoru = { deger: denetim.deger, metin: denetim.metin };
            ciz();
            return { iptal: true };
          }
          kd.brutSoru = null;
          const brut = denetim.deger;
          govde.brut_kg = brut;
          const daraHam = String(kd.dara || "").trim();
          if (daraHam !== "") {
            const dara = sayiOku(daraHam);
            if (dara === null || dara < 0 || dara >= brut) {
              bildirimGoster("Dara 0 ile brüt kilo arasında olmalı.", "hata");
              return { iptal: true };
            }
            govde.dara_kg = dara;
            govde.kg = yuvarla2(brut - dara);
          } else {
            const net = sayiOku(kd.kg);
            if (net === null || net < 1 || net > 100000) {
              bildirimGoster("Net kilo 1 ile 100.000 kg arasında olmalı.", "hata");
              return { iptal: true };
            }
            govde.dara_kg = null;
            govde.kg = net;
          }
        } else {
          const net = sayiOku(kd.kg);
          if (net === null || net < 1 || net > 100000) {
            bildirimGoster("Net kilo 1 ile 100.000 kg arasında olmalı.", "hata");
            return { iptal: true };
          }
          govde.kg = net;
        }

        if (yeniAd !== kd.eskiAd) {
          if (!anahtarlar.ad || !kisaAd()) {
            bildirimGoster("Fabrika anahtarı hazır değil; isim değiştirilemez.", "hata");
            return { iptal: true };
          }
          govde.ad_degisti = true;
          govde.ad_sifreli = yeniAd ? await adSifrele(anahtarlar.ad, kisaAd(), yeniAd) : null;
          const maske = yeniAd ? adMaskele(yeniAd) : null;
          govde.ad_maske = anahtarlar.liste && maske ? await maskeSifrele(anahtarlar.liste, maske) : null;
        }

        if (yeniYer !== kd.eskiYer) {
          if (yeniYer && (!anahtarlar.yer || !kisaAd())) {
            bildirimGoster("Fabrika anahtarı hazır değil; köy adı değiştirilemez.", "hata");
            return { iptal: true };
          }
          govde.yer_degisti = true;
          govde.yer_sifreli = yeniYer ? await yerSifrele(anahtarlar.yer, kisaAd(), yeniYer) : null;
        }

        const bAdetHam = String(kd.bidonAdet || "").trim();
        const bLtHam = String(kd.bidonLt || "").trim();
        const eskiBAdet = s.bidon_adet ? String(s.bidon_adet) : "";
        const eskiBLt = s.bidon_lt ? String(s.bidon_lt).replace(".", ",") : "";
        if (bAdetHam !== eskiBAdet || bLtHam !== eskiBLt) {
          govde.bidon_degisti = true;
          if (!bAdetHam && !bLtHam) {
            govde.bidon_adet = null;
            govde.bidon_lt = null;
          } else {
            const bAdet = Number(bAdetHam);
            const bLt = sayiOku(bLtHam);
            if (!Number.isInteger(bAdet) || bAdet < 1 || bAdet > 200 || bLt === null || bLt < 0.5 || bLt > 1000) {
              bildirimGoster("Bidon için adet ve litre birlikte doğru girilmeli.", "hata");
              return { iptal: true };
            }
            govde.bidon_adet = bAdet;
            govde.bidon_lt = bLt;
          }
        }

        let temizTel = null;
        if (!kd.smsGonderildi) {
          const telHam = String(kd.tel || "").trim();
          if (telHam !== "") {
            temizTel = telefonDuzelt(telHam);
            if (!temizTel) {
              bildirimGoster("Telefon numarası 05xx xxx xx xx biçiminde olmalı.", "hata");
              return { iptal: true };
            }
            if (telHam !== kd.eskiTel) {
              govde.son2 = sonIki(temizTel);
            }
          } else if (kd.eskiTel) {
            govde.son2 = null;
          }
          if (kd.smsIptal || !kd.smsOnay) {
            govde.sms_iptal = true;
          }
        }

        return {
          yol: "/api/yaghane/sira/" + s.id + "/duzelt",
          yontem: "POST",
          govde,
          baglam: {
            yeniAd,
            yeniYer,
            temizTel,
            smsOnay: Boolean(kd.smsOnay),
            smsGonderildi: Boolean(kd.smsGonderildi),
            brutVar: Boolean(kd.brutVar),
          },
        };
      },
      cagir: api,
    });
    if (sonuc.durum === "mesgul" || sonuc.durum === "iptal") {
      return;
    }
    if (sonuc.durum === "belirsiz") {
      ciz();
      return;
    }
    const r = sonuc.yanit;
    if (!r || r.status !== 200) {
      bildirimGoster((r && r.body && r.body.mesaj) || "Kayıt düzeltilemedi.", "hata");
      ciz();
      return;
    }
    const baglam = sonuc.baglam || {};
    const smsGonderilmisti = Boolean(r.body && r.body.sms_gonderilmisti) || baglam.smsGonderildi;
    if (!smsGonderilmisti) {
      const def = st.yardim && typeof st.yardim.defter === "function" ? st.yardim.defter() : null;
      if (def && s.kod && baglam.temizTel) {
        def.kaydet(s.kod, baglam.temizTel);
      }
      if (baglam.temizTel && baglam.smsOnay && smsAcikMi(st.veri)) {
        await kilitliBekle(() => smsKayitGonderKabul({ id: s.id }, baglam.temizTel, true, { guncelle: true }));
      }
    }
    if (st.yardim && st.yardim.yukle) {
      await kilitliYukle();
    }
    st.kDuzelt = null;
    st.k5 = {
      tur: "duzelt",
      tek: {
        siraNo: s.sira_no,
        ad: baglam.yeniAd || "Kod " + s.kod,
        kg: sonuc.govde.kg,
        brutKg: sonuc.govde.brut_kg ?? s.brut_kg,
        yer: baglam.yeniYer,
        daraBekliyor: baglam.brutVar && (sonuc.govde.dara_kg === null || sonuc.govde.dara_kg === undefined),
      },
      smsGonderilmisti,
    };
    ekranaGec("K5");
  }

  function kDuzeltCiz() {
    const kd = st.kDuzelt;
    if (!kd || !kd.satir) {
      ekranaGec("K1");
      return;
    }
    const s = kd.satir;
    const ust = altEkranUstBar("Kaydı düzelt", "Sıra " + (s.sira_no || "–") + " · Kod " + s.kod);
    const govde = el("div", "ki-govde ki-duzelt-govde");
    const vazOnay = vazgecOnaySeridi();
    if (vazOnay) {
      govde.append(vazOnay);
    }
    govde.append(mesajKutusuKur());
    const duzBelirsiz = kiBelirsizKutusu(st.ts.kDuzelt, () => kDuzeltKaydet());
    if (duzBelirsiz) {
      govde.append(duzBelirsiz);
    }

    const form = el("form", "ki-duzelt-form");
    form.addEventListener("submit", (olay) => {
      olay.preventDefault();
      kDuzeltKaydet();
    });

    const adAlan = el("div", "ki-duzelt-alan");
    const adEtiket = el("label", "ki-duzelt-etiket", "Mal sahibi adı");
    const adGiris = el("input", "ki-duzelt-giris");
    adGiris.id = "ki-duzelt-ad";
    adGiris.value = kd.ad;
    adKutusuBagla(adGiris);
    adGiris.placeholder = "Ad soyad";
    adGiris.dataset.kiDuzeltAd = "1";
    adEtiket.htmlFor = adGiris.id;
    adGiris.addEventListener("input", () => {
      kd.ad = adGiris.value;
      kd.degisti = true;
    });
    adAlan.append(adEtiket, adGiris);
    form.append(adAlan);

    const telAlan = el("div", "ki-duzelt-alan");
    const telEtiket = el("label", "ki-duzelt-etiket", "Telefon (isteğe bağlı)");
    if (kd.smsGonderildi) {
      telAlan.append(
        telEtiket,
        el("p", "ki-duzelt-sms-not", "SMS gönderilmişti — numara değiştirilmez ve yeni SMS gitmez.")
      );
    } else {
      const telGiris = el("input", "ki-duzelt-giris");
      telGiris.id = "ki-duzelt-tel";
      telGiris.type = "tel";
      telGiris.inputMode = "tel";
      telGiris.value = kd.tel;
      telGiris.placeholder = "05xx xxx xx xx";
      telGiris.dataset.kiDuzeltTel = "1";
      telEtiket.htmlFor = telGiris.id;
      telGiris.addEventListener("input", () => {
        kd.tel = telGiris.value;
        kd.degisti = true;
      });
      telAlan.append(telEtiket, telGiris);
      if (smsAcikMi(st.veri)) {
        const smsEtiket = el("label", "ki-duzelt-onay");
        const smsKutu = el("input");
        smsKutu.type = "checkbox";
        smsKutu.checked = Boolean(kd.smsOnay);
        smsKutu.dataset.kiDuzeltSms = "1";
        smsKutu.addEventListener("change", () => {
          kd.smsOnay = smsKutu.checked;
          kd.smsIptal = !smsKutu.checked;
          kd.degisti = true;
        });
        smsEtiket.append(smsKutu, document.createTextNode(" Üretici SMS almayı kabul etti"));
        telAlan.append(smsEtiket);
      }
    }
    form.append(telAlan);

    const yerAlan = el("div", "ki-duzelt-alan");
    const yerEtiket = el("label", "ki-duzelt-etiket", "Köy / geldiği yer");
    const yerGiris = el("input", "ki-duzelt-giris");
    yerGiris.id = "ki-duzelt-yer";
    yerGiris.value = kd.yer;
    yerGiris.maxLength = 40;
    yerGiris.placeholder = "İsteğe bağlı";
    yerGiris.dataset.kiDuzeltYer = "1";
    yerEtiket.htmlFor = yerGiris.id;
    yerGiris.addEventListener("input", () => {
      kd.yer = yerGiris.value;
      kd.degisti = true;
    });
    yerAlan.append(yerEtiket, yerGiris);
    form.append(yerAlan);

    const kapAlan = el("div", "ki-duzelt-alan");
    kapAlan.append(el("span", "ki-duzelt-etiket", "Kap türü"));
    const kaplar = el("div", "ki-cipler");
    for (const k of ["box", "kasa", "cuval", "dokme"]) {
      const btn = dugme(KABUL_KAP_ETIKET[k] || k, "ki-cip" + (kd.kap === k ? " secili" : ""), () => {
        kd.kap = k;
        if (k === "dokme") {
          kd.kasa = 0;
        } else if (!(kd.kasa > 0)) {
          kd.kasa = 1;
        }
        kd.degisti = true;
        ciz();
      });
      btn.dataset.kiDuzeltKap = k;
      kaplar.append(btn);
    }
    kapAlan.append(kaplar);
    form.append(kapAlan);

    if (kd.kap !== "dokme") {
      const adetAlan = el("div", "ki-duzelt-alan");
      const adetEtiket = el("label", "ki-duzelt-etiket", (KABUL_KAP_ETIKET[kd.kap] || "Kap") + " adedi");
      const adetGiris = el("input", "ki-duzelt-giris");
      adetGiris.id = "ki-duzelt-adet";
      adetGiris.type = "number";
      adetGiris.inputMode = "numeric";
      adetGiris.min = "1";
      adetGiris.max = "500";
      adetGiris.value = String(kd.kasa || 1);
      adetGiris.dataset.kiDuzeltAdet = "1";
      adetEtiket.htmlFor = adetGiris.id;
      adetGiris.addEventListener("input", () => {
        kd.kasa = adetGiris.value;
        kd.degisti = true;
      });
      adetAlan.append(adetEtiket, adetGiris);
      form.append(adetAlan);
    }

    if (kd.brutVar) {
      const ikili = el("div", "ki-duzelt-ikili");
      const brAlan = el("div", "ki-duzelt-alan");
      const brEtiket = el("label", "ki-duzelt-etiket", "Brüt (kg)");
      const brGiris = el("input", "ki-duzelt-giris");
      brGiris.id = "ki-duzelt-brut";
      brGiris.inputMode = "decimal";
      brGiris.value = kd.brut;
      brGiris.dataset.kiDuzeltBrut = "1";
      brEtiket.htmlFor = brGiris.id;
      brGiris.addEventListener("input", () => {
        kd.brut = brGiris.value;
        kd.degisti = true;
        if (kd.brutSoru) {
          kd.brutSoru = null;
          const eski = form.querySelector("[data-ki-brut-onay]");
          if (eski) {
            eski.remove();
          }
        }
      });
      brAlan.append(brEtiket, brGiris);

      const drAlan = el("div", "ki-duzelt-alan");
      const drEtiket = el("label", "ki-duzelt-etiket", "Dara (kg)");
      const drGiris = el("input", "ki-duzelt-giris");
      drGiris.id = "ki-duzelt-dara";
      drGiris.inputMode = "decimal";
      drGiris.value = kd.dara;
      drGiris.placeholder = "Dara bekleniyorsa boş";
      drGiris.dataset.kiDuzeltDara = "1";
      drEtiket.htmlFor = drGiris.id;
      drGiris.addEventListener("input", () => {
        kd.dara = drGiris.value;
        kd.degisti = true;
      });
      drAlan.append(drEtiket, drGiris);
      ikili.append(brAlan, drAlan);
      form.append(ikili);
      if (kd.brutSoru) {
        const soru = kd.brutSoru;
        form.append(
          brutOnayKutusu(
            soru.metin,
            () => {
              kd.brutOnay = soru.deger;
              kd.brutSoru = null;
              kDuzeltKaydet();
            },
            () => {
              kd.brutSoru = null;
              ciz();
              const g = st.kok ? st.kok.querySelector("#ki-duzelt-brut") : null;
              if (g) {
                g.focus();
              }
            }
          )
        );
      }
    } else {
      const kgAlan = el("div", "ki-duzelt-alan");
      const kgEtiket = el("label", "ki-duzelt-etiket", "Net zeytin (kg)");
      const kgGiris = el("input", "ki-duzelt-giris");
      kgGiris.id = "ki-duzelt-kg";
      kgGiris.inputMode = "decimal";
      kgGiris.value = kd.kg;
      kgGiris.dataset.kiDuzeltKg = "1";
      kgEtiket.htmlFor = kgGiris.id;
      kgGiris.addEventListener("input", () => {
        kd.kg = kgGiris.value;
        kd.degisti = true;
      });
      kgAlan.append(kgEtiket, kgGiris);
      form.append(kgAlan);
    }

    const bidonSatir = el("div", "ki-duzelt-ikili");
    const baAlan = el("div", "ki-duzelt-alan");
    const baEtiket = el("label", "ki-duzelt-etiket", "Bidon adedi");
    const baGiris = el("input", "ki-duzelt-giris");
    baGiris.id = "ki-duzelt-bidon-adet";
    baGiris.inputMode = "numeric";
    baGiris.value = kd.bidonAdet;
    baGiris.placeholder = "Boş = yok";
    baGiris.dataset.kiDuzeltBidonAdet = "1";
    baEtiket.htmlFor = baGiris.id;
    baGiris.addEventListener("input", () => {
      kd.bidonAdet = baGiris.value;
      kd.degisti = true;
    });
    baAlan.append(baEtiket, baGiris);

    const blAlan = el("div", "ki-duzelt-alan");
    const blEtiket = el("label", "ki-duzelt-etiket", "Bidon litresi (lt)");
    const blGiris = el("input", "ki-duzelt-giris");
    blGiris.id = "ki-duzelt-bidon-lt";
    blGiris.inputMode = "decimal";
    blGiris.value = kd.bidonLt;
    blGiris.placeholder = "Örn. 18";
    blGiris.dataset.kiDuzeltBidonLt = "1";
    blEtiket.htmlFor = blGiris.id;
    blGiris.addEventListener("input", () => {
      kd.bidonLt = blGiris.value;
      kd.degisti = true;
    });
    blAlan.append(blEtiket, blGiris);
    bidonSatir.append(baAlan, blAlan);
    form.append(bidonSatir);

    form.append(
      el("p", "ki-duzelt-etiket-not", "Kaydedildiğinde etiket ofiste yeniden basılacak (kantar tableti etiket basmaz).")
    );

    const altDugmeler = el("div", "ki-alt-dugmeler");
    const kaydetBtn = el("button", "ki-alt-btn yesil", "Kaydet");
    kaydetBtn.type = "submit";
    kaydetBtn.dataset.kiDuzeltKaydet = "1";
    const vazBtn = dugme("Vazgeç", "ki-alt-btn ikincil", () => vazgecTetikle());
    vazBtn.dataset.kiDuzeltVazgec = "1";
    altDugmeler.append(kaydetBtn, vazBtn);
    form.append(altDugmeler);

    govde.append(form);
    st.kok.append(ust, govde);
  }

  // ===================================================================== ANA ÇİZİM VE VERİ DÖNGÜSÜ

  /** YD22 (6): odaktaki giriş kutusu ve imleç konumu (aynı ekran yeniden çizilince geri konur). */
  function odakAl() {
    if (typeof document === "undefined" || !st.kok) {
      return null;
    }
    const a = document.activeElement;
    if (!a || !a.id || !st.kok.contains(a)) {
      return null;
    }
    let bas = null;
    let son = null;
    try {
      bas = typeof a.selectionStart === "number" ? a.selectionStart : null;
      son = typeof a.selectionEnd === "number" ? a.selectionEnd : null;
    } catch {
      bas = null;
      son = null;
    }
    return { id: a.id, bas, son };
  }

  function odakGeriKoy(odak) {
    if (!odak || !st.kok) {
      return;
    }
    const yeni = st.kok.querySelector("#" + odak.id);
    if (!yeni || typeof yeni.focus !== "function") {
      return;
    }
    try {
      yeni.focus({ preventScroll: true });
      if (odak.bas !== null && typeof yeni.setSelectionRange === "function") {
        yeni.setSelectionRange(odak.bas, odak.son === null ? odak.bas : odak.son);
      }
    } catch {
      // odak geri konamadı; çizim bozulmaz
    }
  }

  function kaydirmaAl() {
    if (typeof window === "undefined") {
      return 0;
    }
    return Number(window.scrollY || window.pageYOffset || 0);
  }

  function kaydir(y) {
    if (typeof window === "undefined" || typeof window.scrollTo !== "function") {
      return;
    }
    try {
      window.scrollTo(0, y);
    } catch {
      // kaydırılamadı
    }
  }

  /**
   * YD22 (6): ekran değişince (ya da basaDon istenince) sayfa başa döner; aynı ekran yeniden çizilince (arka plan
   * yenilemesi, seçim) kaydırma ve odaktaki kutunun imleci yerinde kalır.
   */
  function ciz(secenek = {}) {
    if (!st.aktif || !st.kok) {
      return;
    }
    const ayniEkran = st.kok.dataset.kiEkran === st.ekran && !secenek.basaDon;
    const eskiKaydirma = ayniEkran ? kaydirmaAl() : 0;
    const odak = ayniEkran ? odakAl() : null;
    cizIc();
    if (ayniEkran) {
      kaydir(eskiKaydirma);
      odakGeriKoy(odak);
    } else {
      kaydir(0);
    }
  }

  function cizIc() {
    st.kok.textContent = "";
    st.kok.dataset.kiEkran = st.ekran;
    st.kok.classList.toggle("ki-k5-mod", st.ekran === "K5");
    if (st.ekran === "K_PLAKA") {
      kPlakaCiz();
    } else if (st.ekran === "K2") {
      k2Ciz();
    } else if (st.ekran === "K3") {
      k3Ciz();
    } else if (st.ekran === "K4") {
      k4Ciz();
    } else if (st.ekran === "K_DUZELT") {
      kDuzeltCiz();
    } else if (st.ekran === "K5") {
      k5Ciz();
    } else {
      k1Ciz();
    }
    kutusuzBelirsizGoster();
    if (herhangiGonderiliyor() || herhangiBelirsiz()) {
      formuKilitle(st.kok, true);
    }
  }

  async function adlariCoz(veri) {
    if (!veri || !Array.isArray(veri.sira) || !st.yardim || !st.yardim.adOf) {
      return;
    }
    await Promise.all(
      veri.sira.map(async (s) => {
        if (!s || !s.ad_sifreli) {
          return;
        }
        const ad = await st.yardim.adOf(s).catch(() => "");
        if (ad) {
          st.adlar.set(s.id, ad);
          st.adlar.set(s.ad_sifreli, ad);
        }
      })
    );
  }

  async function verisi(veri, anahtarDurumu) {
    st.veri = veri || null;
    st.anahtarDurumu = anahtarDurumu || null;
    const acik = kantarIstasyonAcikMi(st.veri);
    const oncekiAktif = st.aktif;
    st.aktif = acik;
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("kantar-istasyon-acik", acik);
    }
    if (!acik) {
      k5ZamanlayiciDurdur(false);
      if (st.kok) {
        st.kok.classList.add("gizli");
        st.kok.removeAttribute("data-form-acik");
      }
      return;
    }
    kokHazirla();
    if (st.kok) {
      st.kok.classList.remove("gizli");
    }
    await adlariCoz(st.veri);
    if (!oncekiAktif) {
      st.ekran = "K1";
      formAcikOzelligiGuncelle();
      ciz();
      return;
    }
    if (st.ekran === "K1") {
      ciz();
    }
  }

  function kapat() {
    if (!st.aktif || st.ekran === "K1") {
      return false;
    }
    if (st.ekran === "K5") {
      ekranaGec("K1");
      return true;
    }
    vazgecTetikle();
    return true;
  }

  return {
    verisi,
    aktifMi: () => st.aktif,
    ekranAl: () => st.ekran,
    kapat,
  };
}
