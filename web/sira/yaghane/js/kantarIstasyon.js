// YD12.1 — Kantar istasyon ekranı (K1–K5, tek sayfa durum makinesi, 800×1280 tablet dikey odaklı).
// Yalnız cihaz rolü "kantar" ve kabul akışı açıkken (ayar.kabul.acik === true) açılır.
// Sunucu göçü veya yeni uç yoktur; YD12 kabul uçları ve mevcut 58 mm etiket şablonu kullanılır.
// CSP uyumlu: satır içi stil ve HTML yok; ad, plaka ve köy önerileri yalnız tarayıcıda çözülmüş yerel veriden üretilir.
import { plakaSifrele } from "./anahtar.js";
import {
  KABUL_KAPLAR,
  KABUL_KAP_ETIKET,
  bidonUyarisi,
  boxDaraHesapla,
  kabulParcaGovdesi,
} from "./kabulHesap.js";
import { kabulPlakaHaritasiAl, kabulPlakasi, kabulYerHaritasiAl, kabulYeri } from "./kabulPanel.js";
import { plakaBicimle, sayiOku } from "./kantar.js";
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
  k3KayitKontrol,
  k4DaraListesi,
  k4SmsBilgiMetni,
  k5SmsDurumu,
  kantarIstasyonAcikMi,
  kiloTusEkle,
  plakaGecenSefer,
  sonKoyOnerileri,
  sonPlakaOnerileri,
} from "./kantarIstasyonHesap.js";
import {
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
import { api, dugme, el, kg, listeliLink, saat } from "./ortak.js";
import { smsKayitGonderKabul } from "./sms.js";
import { smsAcikMi } from "./smsHesap.js";

const TUS_DUZENI = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "Temizle", "0", "⌫"];

function kgSayi(n) {
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
}

function bosK2() {
  return {
    plaka: "",
    brut: "",
    tartimKaynak: "ELLE",
  };
}

function bosK3Plaka() {
  return {
    plaka: "",
  };
}

function bosK3(kabul, plaka, onDoldur = null) {
  const dokme = Boolean(kabul && kabul.tur === "dokme");
  return {
    kabul: kabul || null,
    dokme,
    plaka: plaka || "",
    ad: onDoldur && onDoldur.ad ? String(onDoldur.ad) : "",
    ureticiId: onDoldur && onDoldur.ureticiId ? Number(onDoldur.ureticiId) : null,
    tel: "",
    smsOnay: false,
    yer: onDoldur && onDoldur.koy ? String(onDoldur.koy) : "",
    yerGirisAcik: Boolean(onDoldur && onDoldur.koy),
    kap: dokme ? "dokme" : "box",
    adet: 1,
    tartilan: "",
    tartimKaynak: "ELLE",
    bidon: { secim: {}, lt: null, adet: 0, toplamLt: 0 },
    tusAcik: !kiloOku().bagli,
    kaydedilenler: [],
    kuyruklananSms: 0,
    sonEtiket: null,
  };
}

function bosK4(secimAnahtari = null) {
  return {
    secimAnahtari,
    dara: "",
    tartimKaynak: "ELLE",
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
    mesaj: null,
    mesajZamanlayici: null,
    gonderiliyor: false,
    k2: bosK2(),
    k3Plaka: bosK3Plaka(),
    k3: bosK3(null, ""),
    k4: bosK4(null),
    k5: null,
    k5Kalan: K5_DONUS_SN,
    k5Zamanlayici: null,
    k5Durdu: false,
    kiloAbonelikKapat: null,
    adlar: new Map(),
    smsBilgi: new Map(),
  };

  function kisaAd() {
    return st.veri && st.veri.yaghane ? st.veri.yaghane.kisa_ad : "";
  }

  function fabrikaAdi() {
    return st.veri && st.veri.yaghane ? st.veri.yaghane.ad : "Yağhane";
  }

  function kabulAyari() {
    return (st.veri && st.veri.ayar && st.veri.ayar.kabul) || {};
  }

  function anahtarlarAl() {
    const d = st.yardim && st.yardim.durum ? st.yardim.durum : {};
    return {
      ad: d.anahtar || null,
      liste: d.listeHam || null,
      veri: d.veriAnahtar || null,
      plaka: d.plakaAnahtar || null,
      yer: d.yerAnahtar || null,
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
    const formEkrani = st.aktif && (st.ekran === "K2" || st.ekran === "K3_PLAKA" || st.ekran === "K3" || st.ekran === "K4");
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

  function etiketBilgisiKur({ siraNo, kod, ad, kap, kasa, kgDeger, zaman, token, bidonAdet, bidonLt }) {
    const ayar = kabulAyari();
    const uy = bidonUyarisi({
      netKg: kgDeger,
      bidonAdet,
      bidonLt,
      sezonRandiman: ayar.sezon_randiman,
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
      zaman: zaman || Date.now(),
      link,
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
      bagEl.textContent = d.bagli ? "● Kantar bağlı" : "● Kantar bağlı değil · elle giriş";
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
    let kirli = false;
    if (st.ekran === "K2") {
      kirli = formKirliMi("K2", st.k2);
    } else if (st.ekran === "K3_PLAKA") {
      kirli = formKirliMi("K3_PLAKA", st.k3Plaka);
    } else if (st.ekran === "K3") {
      kirli = formKirliMi("K3", {
        ad: st.k3.ad,
        tel: st.k3.tel,
        yer: st.k3.yer,
        tartilan: st.k3.tartilan,
        bidonAdet: st.k3.bidon.adet,
      });
    } else if (st.ekran === "K4") {
      kirli = formKirliMi("K4", st.k4);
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

  function ilerlemeCubugu(aktifAdim, metin) {
    const kap = el("div", "ki-ilerleme");
    const cubuk = el("div", "ki-ilerleme-cubuk");
    for (let i = 1; i <= 3; i++) {
      cubuk.append(el("span", "ki-ilerleme-parca" + (i <= aktifAdim ? " dolu" : "")));
    }
    kap.append(cubuk, el("div", "ki-ilerleme-yazi", metin));
    return kap;
  }

  // ===================================================================== K1 — ANA EKRAN

  function k1Ciz() {
    const veri = st.veri || {};
    const d = kiloOku();
    const ust = el("header", "ki-ust");
    const sol = el("div", "ki-ust-sol");
    const rozet = el("span", "ki-marka-rozet", "Z");
    rozet.setAttribute("aria-hidden", "true");
    const adKap = el("div");
    adKap.append(el("h1", "ki-ust-baslik", fabrikaAdi()), el("div", "ki-ust-alt", "Kantar istasyonu"));
    sol.append(rozet, adKap);

    const bagBtn = dugme(
      d.bagli ? "● Kantar bağlı" : "● Kantar bağlı değil · elle giriş",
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

    // Kantar bağlı değilken büyük "—" bandı yer kaplamasın; durum üst şeritteki düğmede yazar.
    const bant = el("section", "ki-canli-bant" + (d.bagli ? "" : " kapali"));
    bant.setAttribute("aria-label", "Canlı kantar göstergesi");
    const sayi = el("div", "ki-canli-sayi", d.bagli && d.kg !== null ? kgSayi(d.kg) + " kg" : "—");
    sayi.dataset.kiCanliDeger = "1";
    const alt = el(
      "p",
      "ki-canli-alt",
      !d.bagli ? "Kantar bağlı değil · elle giriş" : d.kararli ? "Kantar sabit" : "Okunuyor…"
    );
    alt.dataset.kiCanliAlt = "1";
    bant.append(sayi, alt);

    const govde = el("div", "ki-govde");
    govde.append(mesajKutusuKur());
    if (st.anahtarDurumu && st.anahtarDurumu !== "tamam") {
      govde.append(el("div", "ki-mesaj uyari", "Fabrika anahtarı bu cihazda hazır değil; ofisten cihaz eşleştirmesini denetle."));
    }

    const iki = el("div", "ki-iki-dugme");
    const traktorBtn = el("button", "ki-buyuk-dugme ana-yesil");
    traktorBtn.type = "button";
    traktorBtn.dataset.kiEylem = "traktor";
    traktorBtn.append(el("strong", null, "Traktör geldi"), el("span", null, "Dökme · brüt tartım"));
    traktorBtn.addEventListener("click", () => {
      st.k2 = bosK2();
      ekranaGec("K2");
    });

    const transitBtn = el("button", "ki-buyuk-dugme");
    transitBtn.type = "button";
    transitBtn.dataset.kiEylem = "transit";
    transitBtn.append(el("strong", null, "Transit geldi"), el("span", null, "Parçalı · box / çuval"));
    transitBtn.addEventListener("click", () => {
      st.k3Plaka = bosK3Plaka();
      ekranaGec("K3_PLAKA");
    });
    iki.append(traktorBtn, transitBtn);
    govde.append(iki);

    const daraListesi = k4DaraListesi(veri.sira, veri.kabuller);
    const daraBtn = el("button", "ki-dara-dugme");
    daraBtn.type = "button";
    daraBtn.dataset.kiEylem = "dara";
    daraBtn.append(document.createTextNode("Boş araç · dara al"));
    const rozetSayi = el("span", "ki-rozet", String(daraListesi.length));
    rozetSayi.dataset.kiDaraSayi = "1";
    daraBtn.append(rozetSayi);
    daraBtn.addEventListener("click", () => {
      st.k4 = bosK4(null);
      ekranaGec("K4");
    });
    govde.append(daraBtn);

    const bekleyenler = k1Bekleyenler(veri.sira, veri.kabuller);
    govde.append(el("h2", "ki-bolum-baslik", "BEKLEYENLER (" + bekleyenler.length + ")"));
    const liste = el("div", "ki-bekleyen-liste");
    if (!bekleyenler.length) {
      liste.append(el("p", "not", "Şu an bekleyen araç yok."));
    } else {
      for (const b of bekleyenler) {
        const kart = el("article", "ki-bekleyen-kart" + (b.tur !== "dara_bekliyor" ? " isim-bekliyor" : ""));
        const bilgi = el("div", "ki-bekleyen-bilgi");
        const plaka = plakaBul(b.kabul || b.satir);
        if (b.tur === "isim_bekliyor") {
          bilgi.append(
            el("p", "ki-bekleyen-baslik", plaka || "Plakasız traktör"),
            el(
              "p",
              "ki-bekleyen-meta",
              "İsim bekliyor · Brüt " +
                kg(b.brut_kg) +
                (b.dara_kg !== null ? " · Dara " + kg(b.dara_kg) : "") +
                " · " +
                saat(b.zaman)
            )
          );
          const btn = dugme("İsim gir", "ki-kart-aksiyon yesil", () => {
            const gecen = plaka ? plakaGecenSefer(kantarIndeksAl(), plaka) : null;
            st.k3 = bosK3(b.kabul, plaka, gecen && gecen.ad ? gecen : null);
            ekranaGec("K3");
          });
          btn.dataset.kiBekleyenIsim = String(b.kabulId);
          kart.append(bilgi, btn);
        } else if (b.tur === "transit_acik") {
          bilgi.append(
            el("p", "ki-bekleyen-baslik", "Transit · " + (plaka || "Plakasız")),
            el("p", "ki-bekleyen-meta", b.parca_sayisi + " mal sahibi kaydedildi · " + saat(b.zaman))
          );
          const btn = dugme("Devam et", "ki-kart-aksiyon yesil", () => {
            st.k3 = bosK3(b.kabul, plaka, null);
            st.k3.kaydedilenler = aracKaydedilenler(veri.sira, b.kabulId, adBul);
            ekranaGec("K3");
          });
          btn.dataset.kiBekleyenTransit = String(b.kabulId);
          kart.append(bilgi, btn);
        } else {
          const ad = adBul(b.satir);
          const baslikMetni = (plaka ? plaka + " · " : "") + (ad || "İsimsiz");
          bilgi.append(
            el("p", "ki-bekleyen-baslik", baslikMetni),
            el("p", "ki-bekleyen-meta", "Dara bekliyor · Sıra " + (b.sira_no || "–") + " · Brüt " + kg(b.brut_kg) + " · " + saat(b.zaman))
          );
          const btn = dugme("Dara al", "ki-kart-aksiyon", () => {
            st.k4 = bosK4("sira:" + b.siraId);
            ekranaGec("K4");
          });
          btn.dataset.kiBekleyenDara = String(b.siraId);
          kart.append(bilgi, btn);
        }
        liste.append(kart);
      }
    }
    govde.append(liste);

    const ozet = k1GunOzeti(veri.sira, veri.kabuller, veri.ozet);
    const altOzet = el("section", "ki-alt-ozet");
    altOzet.setAttribute("aria-label", "Bugünün özeti");
    const kutu = (etiket, deger) => {
      const k = el("div", "ki-ozet-kutu");
      k.append(el("div", "ki-ozet-etiket", etiket), el("div", "ki-ozet-deger", deger));
      return k;
    };
    altOzet.append(
      kutu("Bugün araç", String(ozet.bugunArac)),
      kutu("Bugün net", kgSayi(ozet.bugunNetKg) + " kg"),
      kutu("Sırada", ozet.siradaKisi + " kişi")
    );
    govde.append(altOzet);

    st.kok.append(ust, bant, govde);
  }

  // ===================================================================== K2 — TRAKTÖR GELDİ (DÖKME BRÜT)

  async function dokmeKabulAcVeGit(simdiGir) {
    if (st.gonderiliyor) {
      return;
    }
    const a = anahtarlarAl();
    const plakaMetni = plakaBicimle(st.k2.plaka);
    if (plakaMetni && !a.plaka) {
      bildirimGoster("Bu cihazda fabrika anahtarı yok; plaka şifrelenemedi.", "hata");
      return;
    }
    const brutSayi = sayiOku(st.k2.brut);
    if (brutSayi === null || brutSayi < 1 || brutSayi > 200000) {
      bildirimGoster("Brüt kilo 1 ile 200.000 kg arasında olmalı.", "hata");
      return;
    }
    const brut = Math.round(brutSayi * 100) / 100;
    const govde = {
      op_id: islemKimligi(),
      tur: "dokme",
      brut_kg: brut,
      tartim_kaynak: st.k2.tartimKaynak,
    };
    if (plakaMetni) {
      govde.plaka_sifreli = await plakaSifrele(a.plaka, kisaAd(), plakaMetni);
    }
    st.gonderiliyor = true;
    try {
      const r = await api("/api/yaghane/kabul", "POST", govde).catch(() => null);
      if (!r || r.status !== 201 || !r.body || !r.body.kabul) {
        bildirimGoster((r && r.body && r.body.mesaj) || "Araç kabulü açılamadı; bağlantıyı kontrol et.", "hata");
        return;
      }
      const kabul = r.body.kabul;
      const gecen = plakaMetni ? plakaGecenSefer(kantarIndeksAl(), plakaMetni) : null;
      if (st.yardim && st.yardim.yukle) {
        await st.yardim.yukle();
      }
      if (simdiGir) {
        st.k3 = bosK3(kabul, plakaMetni, gecen && gecen.ad ? gecen : null);
        ekranaGec("K3");
        return;
      }
      st.k5 = {
        tur: "isim_bekliyor",
        plaka: plakaMetni,
        brutKg: brut,
        smsDurum: k5SmsDurumu({ tur: "isim_bekliyor", veri: st.veri }),
        etiketVeri: null,
        etiketBasildi: false,
      };
      ekranaGec("K5");
    } finally {
      st.gonderiliyor = false;
    }
  }

  function k2Ciz() {
    const veri = st.veri || {};
    const d = kiloOku();
    const ust = altEkranUstBar("Traktör geldi", "Dökme · brüt tartım");
    const govde = el("div", "ki-govde");
    const onaySerit = vazgecOnaySeridi();
    if (onaySerit) {
      govde.append(onaySerit);
    }
    govde.append(ilerlemeCubugu(1, "1 / 3 · Plaka ve brüt ağırlık"));
    govde.append(mesajKutusuKur());

    // Plaka kartı
    const plakaKart = el("section", "ki-kart");
    const plakaUst = el("div", "ki-plaka-satir");
    const plakaEtiket = el("label", "ki-etiket", "Plaka (önerilen)");
    plakaEtiket.htmlFor = "ki-k2-plaka";
    const degistirBtn = dugme("Değiştir", "ki-cip", () => {
      st.k2.plaka = "";
      plakaGiris.value = "";
      plakaBilgiGuncelle();
      plakaGiris.focus();
    });
    degistirBtn.dataset.kiEylem = "k2-plaka-degistir";
    plakaUst.append(plakaEtiket, degistirBtn);

    const plakaGiris = el("input", "ki-giris ki-plaka-buyuk");
    plakaGiris.id = "ki-k2-plaka";
    plakaGiris.type = "text";
    plakaGiris.maxLength = 24;
    plakaGiris.autocomplete = "off";
    plakaGiris.placeholder = "45 ABC 123";
    plakaGiris.value = st.k2.plaka;

    const plakaCipler = el("div", "ki-cipler");
    const gecenSatir = el("p", "ki-gecen-sefer gizli", "");
    const acikUyari = el("div", "ki-mesaj uyari gizli");

    const plakaBilgiGuncelle = () => {
      degistirBtn.classList.toggle("gizli", !st.k2.plaka.trim());
      plakaCipler.textContent = "";
      const oneriler = sonPlakaOnerileri({
        indeks: kantarIndeksAl(),
        kabuller: veri.kabuller,
        sira: veri.sira,
        plakaHarita: birlesikPlakaHaritasi(),
        yazilan: st.k2.plaka,
      });
      for (const o of oneriler) {
        const b = dugme(o.plaka, "ki-cip", () => {
          st.k2.plaka = o.plaka;
          plakaGiris.value = o.plaka;
          plakaBilgiGuncelle();
        });
        b.dataset.kiPlakaCip = o.plaka;
        plakaCipler.append(b);
      }
      const gecen = plakaGecenSefer(kantarIndeksAl(), st.k2.plaka);
      if (gecen && gecen.durum === "acik" && gecen.acikTartim) {
        gecenSatir.classList.add("gizli");
        acikUyari.textContent = "";
        acikUyari.append(
          el("span", null, "Bu araç zaten havuzda dara bekliyor (Brüt " + kg(gecen.acikTartim.brutKg) + "). "),
          dugme("Dara al →", "ki-cip secili", () => {
            st.k4 = bosK4("sira:" + gecen.acikTartim.id);
            ekranaGec("K4");
          })
        );
        acikUyari.classList.remove("gizli");
      } else {
        acikUyari.classList.add("gizli");
        if (gecen && gecen.ad) {
          gecenSatir.textContent = "Geçen sefer: " + gecen.ad + (gecen.koy ? " · " + gecen.koy : "");
          gecenSatir.classList.remove("gizli");
        } else {
          gecenSatir.textContent = "";
          gecenSatir.classList.add("gizli");
        }
      }
    };

    plakaGiris.addEventListener("input", () => {
      st.k2.plaka = plakaGiris.value;
      plakaBilgiGuncelle();
    });
    plakaKart.append(plakaUst, plakaGiris, plakaCipler, gecenSatir, acikUyari);
    plakaBilgiGuncelle();
    govde.append(plakaKart);

    // Brüt kilo kutusu + rakam tuşları
    const kiloKutu = el("section", "ki-kilo-kutu");
    kiloKutu.append(el("div", "ki-kilo-baslik", "BRÜT KİLO (KG)"));
    const brutGiris = el("input", "ki-kilo-giris-koyu");
    brutGiris.id = "ki-k2-brut";
    brutGiris.type = "text";
    brutGiris.inputMode = "numeric";
    brutGiris.autocomplete = "off";
    brutGiris.placeholder = "0";
    brutGiris.setAttribute("aria-label", "Brüt kilo (kg)");
    brutGiris.value = st.k2.brut;
    brutGiris.addEventListener("input", () => {
      st.k2.brut = brutGiris.value;
      st.k2.tartimKaynak = "ELLE";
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
        })
      );
    }

    const alt = el("div", "ki-alt-dugmeler");
    const simdiBtn = dugme("İsmi şimdi gir", "ki-alt-btn yesil", () => dokmeKabulAcVeGit(true));
    simdiBtn.dataset.kiEylem = "k2-simdi";
    const sonraBtn = dugme("İsim sonra · sıraya al", "ki-alt-btn ikincil", () => dokmeKabulAcVeGit(false));
    sonraBtn.dataset.kiEylem = "k2-sonra";
    alt.append(simdiBtn, sonraBtn);
    govde.append(alt);

    st.kok.append(ust, govde);
  }

  // ===================================================================== K3_PLAKA — TRANSİT PLAKA SEÇİMİ (KARAR 2)

  async function transitKabulAc(plakaHam) {
    if (st.gonderiliyor) {
      return;
    }
    const plakaMetni = plakaBicimle(plakaHam);
    if (!plakaMetni) {
      bildirimGoster("Transit araç için plaka zorunlu.", "hata");
      return;
    }
    const a = anahtarlarAl();
    if (!a.plaka) {
      bildirimGoster("Bu cihazda fabrika anahtarı yok; plaka şifrelenemedi.", "hata");
      return;
    }
    st.gonderiliyor = true;
    try {
      const govde = {
        op_id: islemKimligi(),
        tur: "parcali",
        plaka_sifreli: await plakaSifrele(a.plaka, kisaAd(), plakaMetni),
        tartim_kaynak: "ELLE",
      };
      const r = await api("/api/yaghane/kabul", "POST", govde).catch(() => null);
      if (!r || r.status !== 201 || !r.body || !r.body.kabul) {
        bildirimGoster((r && r.body && r.body.mesaj) || "Transit kabulü açılamadı.", "hata");
        return;
      }
      const kabul = r.body.kabul;
      if (st.yardim && st.yardim.yukle) {
        await st.yardim.yukle();
      }
      st.k3 = bosK3(kabul, plakaMetni, null);
      ekranaGec("K3");
    } finally {
      st.gonderiliyor = false;
    }
  }

  function k3PlakaCiz() {
    const veri = st.veri || {};
    const ust = altEkranUstBar("Transit geldi", "Parçalı · araç plakası");
    const govde = el("div", "ki-govde");
    const onaySerit = vazgecOnaySeridi();
    if (onaySerit) {
      govde.append(onaySerit);
    }
    govde.append(mesajKutusuKur());

    const kart = el("section", "ki-kart");
    const etiket = el("label", "ki-etiket", "Araç plakası (zorunlu)");
    etiket.htmlFor = "ki-transit-plaka";
    const giris = el("input", "ki-giris ki-plaka-buyuk");
    giris.id = "ki-transit-plaka";
    giris.type = "text";
    giris.maxLength = 24;
    giris.autocomplete = "off";
    giris.placeholder = "45 TR 101";
    giris.value = st.k3Plaka.plaka;

    const cipler = el("div", "ki-cipler");
    const cipleriCiz = () => {
      cipler.textContent = "";
      const oneriler = sonPlakaOnerileri({
        indeks: kantarIndeksAl(),
        kabuller: veri.kabuller,
        sira: veri.sira,
        plakaHarita: birlesikPlakaHaritasi(),
        yazilan: st.k3Plaka.plaka,
      });
      for (const o of oneriler) {
        const b = dugme(o.plaka, "ki-cip", () => {
          st.k3Plaka.plaka = o.plaka;
          giris.value = o.plaka;
          cipleriCiz();
        });
        b.dataset.kiPlakaCip = o.plaka;
        cipler.append(b);
      }
    };
    giris.addEventListener("input", () => {
      st.k3Plaka.plaka = giris.value;
      cipleriCiz();
    });
    cipleriCiz();
    kart.append(etiket, giris, cipler);
    govde.append(kart);

    const alt = el("div", "ki-alt-dugmeler tek");
    const devamBtn = dugme("Devam · mal sahiplerine geç", "ki-alt-btn yesil", () => transitKabulAc(st.k3Plaka.plaka));
    devamBtn.dataset.kiEylem = "transit-devam";
    alt.append(devamBtn);
    govde.append(alt);

    st.kok.append(ust, govde);
  }

  // ===================================================================== K3 — MAL SAHİBİ FORMU

  async function k3ParcaKaydet() {
    const k3 = st.k3;
    const ayar = kabulAyari();
    const kontrol = k3KayitKontrol({
      dokme: k3.dokme,
      ad: k3.ad,
      telefon: k3.tel,
      kap: k3.kap,
      adet: k3.adet,
      tartilanKg: k3.tartilan,
      boxDaraKg: ayar.box_dara_kg,
    });
    if (!kontrol.gecerli) {
      bildirimGoster(kontrol.hata, "hata");
      return null;
    }
    const g = await kabulParcaGovdesi(
      {
        tur: k3.dokme ? "dokme" : "parcali",
        ad: kontrol.ad,
        telefon: kontrol.telefon || "",
        yer: k3.yer,
        kap: k3.dokme ? "dokme" : k3.kap,
        kasa: k3.dokme || k3.kap === "dokme" ? 0 : k3.adet,
        tartilanKg: k3.dokme ? "" : k3.tartilan,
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
      return null;
    }
    const r = await api("/api/yaghane/kabul/" + k3.kabul.id + "/parca", "POST", g.govde).catch(() => null);
    if (r && r.status === 409 && r.body && r.body.hata === "KABUL_KAYDEDILDI") {
      if (st.yardim && st.yardim.yukle) {
        await st.yardim.yukle();
      }
      ekranaGec("K1");
      bildirimGoster(r.body.mesaj || "Bu araç az önce başka cihazdan kaydedildi.", "uyari");
      return null;
    }
    if (!r || r.status !== 201 || !r.body) {
      bildirimGoster((r && r.body && r.body.mesaj) || "Kayıt eklenemedi; bağlantıyı kontrol et.", "hata");
      return null;
    }
    const yanit = r.body;
    st.adlar.set(yanit.id, g.ad);
    if (g.tel && st.yardim && st.yardim.defter) {
      st.yardim.defter().kaydet(yanit.kod, { tel: g.tel });
    }
    const smsIzin = Boolean(smsAcikMi(st.veri) && k3.smsOnay);
    let smsSonuc = null;
    if (smsIzin && g.tel) {
      smsSonuc = await smsKayitGonderKabul(yanit, g.tel, true);
    }
    st.smsBilgi.set(yanit.id, {
      telGirildi: Boolean(g.tel),
      smsOnayli: smsIzin,
    });
    const etiketVeri = etiketBilgisiKur({
      siraNo: yanit.sira_no,
      kod: yanit.kod,
      ad: g.ad,
      kap: yanit.kap,
      kasa: yanit.kasa,
      kgDeger: yanit.kg,
      zaman: yanit.gelis || Date.now(),
      token: yanit.token,
      bidonAdet: yanit.bidon_adet,
      bidonLt: yanit.bidon_lt,
    });
    const etiketBasildi = guvenliEtiketBas(etiketVeri);
    const daraBekliyor = Boolean(k3.dokme && !yanit.net_kesin);
    const smsDurum = k5SmsDurumu({
      tur: k3.dokme ? "dokme" : "parcali",
      veri: st.veri,
      telGirildi: Boolean(g.tel),
      smsOnayli: smsIzin,
      smsSonuc,
      daraBekliyor,
    });
    const oge = {
      id: yanit.id,
      siraNo: yanit.sira_no,
      kod: yanit.kod,
      ad: g.ad,
      yer: g.yer || "",
      kap: yanit.kap,
      kasa: yanit.kasa,
      kg: yanit.kg,
      daraBekliyor,
      etiketVeri,
      etiketBasildi,
      smsDurum,
      smsKuyrukta: Boolean(!daraBekliyor && smsSonuc && smsSonuc.ok && smsDurum.renk === "yesil"),
    };
    k3.kaydedilenler.push(oge);
    k3.sonEtiket = etiketVeri;
    if (oge.smsKuyrukta) {
      k3.kuyruklananSms += 1;
    }
    return oge;
  }

  async function k3DokmeKaydetTikla() {
    if (st.gonderiliyor) {
      return;
    }
    st.gonderiliyor = true;
    try {
      const sonuc = await k3ParcaKaydet();
      if (!sonuc) {
        return;
      }
      if (st.yardim && st.yardim.yukle) {
        await st.yardim.yukle();
      }
      st.k5 = {
        tur: "dokme",
        plaka: st.k3.plaka,
        tek: sonuc,
        liste: [sonuc],
        smsDurum: sonuc.smsDurum,
        etiketVeri: sonuc.etiketVeri,
        etiketBasildi: sonuc.etiketBasildi,
      };
      ekranaGec("K5");
    } finally {
      st.gonderiliyor = false;
    }
  }

  async function k3SonrakiTikla() {
    if (st.gonderiliyor) {
      return;
    }
    st.gonderiliyor = true;
    try {
      const sonuc = await k3ParcaKaydet();
      if (!sonuc) {
        return;
      }
      const eskiKaydedilen = st.k3.kaydedilenler.slice();
      const eskiSms = st.k3.kuyruklananSms;
      const eskiEtiket = st.k3.sonEtiket;
      const kabul = st.k3.kabul;
      const plaka = st.k3.plaka;
      if (st.yardim && st.yardim.yukle) {
        await st.yardim.yukle();
      }
      st.k3 = bosK3(kabul, plaka, null);
      st.k3.kaydedilenler = eskiKaydedilen;
      st.k3.kuyruklananSms = eskiSms;
      st.k3.sonEtiket = eskiEtiket;
      ciz();
      bildirimGoster("✓ Sıra " + sonuc.siraNo + " · " + sonuc.ad + " kaydedildi — sonraki mal sahibini girebilirsin.", "tamam");
    } finally {
      st.gonderiliyor = false;
    }
  }

  async function k3AracBittiTikla() {
    if (st.gonderiliyor) {
      return;
    }
    st.gonderiliyor = true;
    try {
      const k3 = st.k3;
      const kirli = formKirliMi("K3", {
        ad: k3.ad,
        tel: k3.tel,
        yer: k3.yer,
        tartilan: k3.tartilan,
        bidonAdet: k3.bidon.adet,
      });
      let sonKayit = k3.kaydedilenler.length ? k3.kaydedilenler[k3.kaydedilenler.length - 1] : null;
      if (kirli || k3.kaydedilenler.length === 0) {
        const yeni = await k3ParcaKaydet();
        if (!yeni) {
          return;
        }
        sonKayit = yeni;
      }
      const r = await api("/api/yaghane/kabul/" + k3.kabul.id + "/kapat", "POST", { op_id: islemKimligi() }).catch(() => null);
      if (!r || r.status !== 200) {
        bildirimGoster((r && r.body && r.body.mesaj) || "Araç kabulü kapatılamadı.", "hata");
        return;
      }
      if (st.yardim && st.yardim.yukle) {
        await st.yardim.yukle();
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
              zaman: sonOge.zaman,
              token: sonOge.token,
              bidonAdet: sonOge.bidon_adet,
              bidonLt: sonOge.bidon_lt,
            })
          : null);
      let smsDurum = sonKayit && sonKayit.smsDurum
        ? sonKayit.smsDurum
        : k5SmsDurumu({ tur: "parcali", veri: st.veri, telGirildi: false, smsOnayli: false });
      if (tumListe.length > 1 && k3.kuyruklananSms > 0) {
        smsDurum = {
          renk: "yesil",
          metin: k3.kuyruklananSms > 1 ? "✓ " + k3.kuyruklananSms + " SMS sıraya alındı" : "✓ SMS sıraya alındı",
        };
      }
      st.k5 = {
        tur: "parcali",
        plaka: k3.plaka,
        tek: tumListe.length === 1 ? tumListe[0] : null,
        liste: tumListe,
        smsDurum,
        etiketVeri: sonEtiket,
        etiketBasildi: Boolean(sonKayit && sonKayit.etiketBasildi),
      };
      ekranaGec("K5");
    } finally {
      st.gonderiliyor = false;
    }
  }

  function k3Ciz() {
    const k3 = st.k3;
    const ayar = kabulAyari();
    const d = kiloOku();
    const baslik = (k3.dokme ? "Traktör · " : "Transit · ") + (k3.plaka || "Plakasız");
    const altYazi = k3.dokme ? "Mal sahibi bilgisi" : k3.kaydedilenler.length + 1 + ". mal sahibi";
    const ust = altEkranUstBar(baslik, altYazi);

    const govde = el("div", "ki-govde");
    const onaySerit = vazgecOnaySeridi();
    if (onaySerit) {
      govde.append(onaySerit);
    }
    govde.append(mesajKutusuKur());

    if (!k3.dokme && k3.kaydedilenler.length > 0) {
      const kayitCipler = el("div", "ki-cipler");
      kayitCipler.dataset.kiKaydedilenler = "1";
      for (const o of k3.kaydedilenler) {
        const kapYazi =
          o.kap === "dokme"
            ? "dökme"
            : (o.kasa || 0) + " " + String(KABUL_KAP_ETIKET[o.kap] || o.kap || "kasa").toLocaleLowerCase("tr-TR");
        kayitCipler.append(el("span", "ki-cip kaydedilen", "✓ " + o.ad + " · " + kapYazi + " · " + kgSayi(o.kg) + " kg"));
      }
      govde.append(kayitCipler);
    }

    if (k3.dokme && k3.kabul) {
      const oz =
        k3.kabul.dara_kg !== null && k3.kabul.dara_kg !== undefined
          ? "Dökme · Brüt " + kg(k3.kabul.brut_kg) + " · Dara " + kg(k3.kabul.dara_kg) + " · Net " + kg(k3.kabul.net_kg)
          : "Dökme · Brüt " + kg(k3.kabul.brut_kg) + " (boşaltım sonrası dara alınınca net kesinleşir)";
      govde.append(el("div", "ki-dara-satir", oz));
    }

    // Ad soyad + eski müşteri öneri çipleri (S3, en çok 3)
    const adKart = el("section", "ki-kart");
    const adEtiket = el("label", "ki-etiket", "Mal sahibi adı (zorunlu)");
    adEtiket.htmlFor = "ki-k3-ad";
    const adGiris = el("input", "ki-giris");
    adGiris.id = "ki-k3-ad";
    adGiris.type = "text";
    adGiris.maxLength = 40;
    adGiris.autocomplete = "off";
    adGiris.placeholder = "Ad soyad";
    adGiris.value = k3.ad;
    const musteriCipler = el("div", "ki-cipler gizli");
    adKart.append(adEtiket, adGiris, musteriCipler);
    govde.append(adKart);

    // Telefon + SMS onay kutusu (Karar 5: SMS kapalıyken kutu gizli)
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

    // Kap türü + adet + küçük kantar kilosu + box darası (yalnız Transit / parçalı)
    let daraSatir = null;
    let daraHata = null;
    let bidonUyariEl = null;
    let kaydetBtnler = [];

    const hesapGuncelle = () => {
      let netKg = 0;
      let daraEngeli = false;
      if (k3.dokme && k3.kabul) {
        netKg = k3.kabul.net_kg !== null && k3.kabul.net_kg !== undefined ? Number(k3.kabul.net_kg) : Number(k3.kabul.brut_kg || 0);
      } else if (daraSatir && daraHata) {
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
              daraSatir.textContent = h.daraSatiri + " · Net " + kgSayi(h.netKg) + " kg";
              daraSatir.classList.remove("gizli");
            } else {
              daraSatir.classList.add("gizli");
            }
          }
        }
      }
      for (const b of kaydetBtnler) {
        b.disabled = daraEngeli;
      }
      if (bidonUyariEl) {
        const uy = bidonUyarisi({
          netKg,
          bidonAdet: k3.bidon.adet,
          bidonLt: k3.bidon.lt,
          sezonRandiman: ayar.sezon_randiman,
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

      const kiloKutu = el("div", "ki-kilo-kutu yatay");
      const solKilo = el("div");
      solKilo.append(el("div", "ki-kilo-baslik", "KÜÇÜK KANTAR KİLOSU (KG)"));
      const kgGiris = el("input", "ki-kilo-giris-koyu");
      kgGiris.id = "ki-k3-kg";
      kgGiris.type = "text";
      kgGiris.inputMode = "numeric";
      kgGiris.autocomplete = "off";
      kgGiris.placeholder = "0";
      kgGiris.setAttribute("aria-label", "Tartılan kilo (kg)");
      kgGiris.value = k3.tartilan;
      kgGiris.addEventListener("input", () => {
        k3.tartilan = kgGiris.value;
        k3.tartimKaynak = "ELLE";
        hesapGuncelle();
      });
      solKilo.append(kgGiris);
      kiloKutu.append(solKilo);

      const tusKap = el("div", k3.tusAcik ? "" : "gizli");
      if (d.bagli) {
        const alBtn = dugme("Kantardan al", "ki-cip secili", () => {
          const ok = kantarKararliOku();
          if (ok.hata) {
            bildirimGoster(ok.hata, "uyari");
            return;
          }
          k3.tartilan = String(Math.round(ok.kg));
          k3.tartimKaynak = "KANTAR";
          kgGiris.value = k3.tartilan;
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
          k3.tartilan = kiloTusEkle(k3.tartilan, tus);
          k3.tartimKaynak = "ELLE";
          kgGiris.value = k3.tartilan;
          hesapGuncelle();
        })
      );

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

    // Alt kaydet düğmeleri
    if (k3.dokme) {
      const alt = el("div", "ki-alt-dugmeler tek");
      const btn = dugme("Kaydet ve sıraya al", "ki-alt-btn yesil", k3DokmeKaydetTikla);
      btn.dataset.kiEylem = "k3-dokme-kaydet";
      kaydetBtnler = [btn];
      alt.append(btn);
      govde.append(alt);
    } else {
      const alt = el("div", "ki-alt-dugmeler");
      const sonrakiBtn = dugme("Kaydet · sonraki mal sahibi", "ki-alt-btn ikincil", k3SonrakiTikla);
      sonrakiBtn.dataset.kiEylem = "k3-sonraki";
      const bitirBtn = dugme("Kaydet · araç bitti", "ki-alt-btn yesil", k3AracBittiTikla);
      bitirBtn.dataset.kiEylem = "k3-bitir";
      kaydetBtnler = [sonrakiBtn, bitirBtn];
      alt.append(sonrakiBtn, bitirBtn);
      govde.append(alt);
    }

    hesapGuncelle();
    st.kok.append(ust, govde);
  }

  // ===================================================================== K4 — BOŞ ARAÇ · DARA AL

  async function k4OnaylaTikla(secili) {
    if (st.gonderiliyor || !secili) {
      return;
    }
    const kontrol = daraOnayKontrol(secili.brut_kg, st.k4.dara);
    if (!kontrol.gecerli) {
      bildirimGoster(kontrol.hata || "Dara kilosunu kontrol et.", "hata");
      return;
    }
    st.gonderiliyor = true;
    try {
      const plaka = plakaBul(secili.kabul || secili.satir);
      if (secili.kaynak === "sira") {
        const satir = secili.satir;
        const r = await api("/api/yaghane/sira/" + satir.id + "/tartim", "POST", {
          op_id: islemKimligi(),
          dara_kg: kontrol.daraKg,
          tartim_kaynak: st.k4.tartimKaynak,
        }).catch(() => null);
        if (r && r.status === 409) {
          if (st.yardim && st.yardim.yukle) {
            await st.yardim.yukle();
          }
          ekranaGec("K1");
          bildirimGoster((r.body && r.body.mesaj) || "Bu aracın darası az önce kaydedildi.", "uyari");
          return;
        }
        if (!r || r.status !== 200 || !r.body) {
          bildirimGoster((r && r.body && r.body.mesaj) || "Dara kaydedilemedi.", "hata");
          return;
        }
        if (satir.uretici_id && plaka) {
          await kantarPlakaHafizaKaydet(satir.uretici_id, plaka, kontrol.daraKg).catch(() => {});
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
          await st.yardim.yukle();
        }
        st.k5 = {
          tur: "dara",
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
        };
        ekranaGec("K5");
        return;
      }

      // İsim bekleyen dökme kabulde ön dara
      const r = await api("/api/yaghane/kabul/" + secili.id + "/dara", "POST", {
        op_id: islemKimligi(),
        dara_kg: kontrol.daraKg,
        tartim_kaynak: st.k4.tartimKaynak,
      }).catch(() => null);
      if (r && r.status === 409) {
        if (st.yardim && st.yardim.yukle) {
          await st.yardim.yukle();
        }
        ekranaGec("K1");
        bildirimGoster((r.body && r.body.mesaj) || "Bu araç az önce güncellendi.", "uyari");
        return;
      }
      if (!r || r.status !== 200 || !r.body) {
        bildirimGoster((r && r.body && r.body.mesaj) || "Ön dara kaydedilemedi.", "hata");
        return;
      }
      if (st.yardim && st.yardim.yukle) {
        await st.yardim.yukle();
      }
      st.k5 = {
        tur: "on_dara",
        plaka,
        brutKg: kontrol.brutKg,
        daraKg: kontrol.daraKg,
        netKg: Number(r.body.net_kg),
        smsDurum: k5SmsDurumu({ tur: "on_dara", veri: st.veri }),
        etiketVeri: null,
        etiketBasildi: false,
      };
      ekranaGec("K5");
    } finally {
      st.gonderiliyor = false;
    }
  }

  function k4Ciz() {
    const veri = st.veri || {};
    const d = kiloOku();
    const ust = altEkranUstBar("Boş araç · dara al", "2. tartım · net kesinleştir");
    const govde = el("div", "ki-govde");
    const onaySerit = vazgecOnaySeridi();
    if (onaySerit) {
      govde.append(onaySerit);
    }
    govde.append(mesajKutusuKur());

    const araclar = k4DaraListesi(veri.sira, veri.kabuller);
    if (!araclar.length) {
      govde.append(el("div", "ki-kart", "Şu an dara bekleyen araç yok."));
      const donBtn = dugme("Ana ekrana dön", "ki-alt-btn yesil", () => ekranaGec("K1"));
      govde.append(donBtn);
      st.kok.append(ust, govde);
      return;
    }

    let secili = araclar.find((a) => aracAnahtari(a) === st.k4.secimAnahtari) || null;
    if (!secili && araclar.length === 1) {
      secili = araclar[0];
      st.k4.secimAnahtari = aracAnahtari(secili);
    }

    govde.append(el("h2", "ki-bolum-baslik", "HANGİ ARAÇ DÖNDÜ?"));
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
      const ad = a.kaynak === "sira" ? adBul(a.satir) : "İsim bekliyor";
      bilgi.append(
        el("p", "ki-bekleyen-baslik", (plaka ? plaka + " · " : "") + (ad || "İsimsiz")),
        el(
          "p",
          "ki-bekleyen-meta",
          (a.sira_no ? "Sıra " + a.sira_no + " · " : "") + "Brüt " + kg(a.brut_kg) + " · Geliş " + saat(a.gelis)
        )
      );
      kart.append(isaret, bilgi);
      kart.addEventListener("click", () => {
        st.k4.secimAnahtari = anahtar;
        ciz();
      });
      liste.append(kart);
    }
    govde.append(liste);

    // Dara kilo kutusu
    const kiloKutu = el("section", "ki-kilo-kutu");
    kiloKutu.append(el("div", "ki-kilo-baslik", "BOŞ ARAÇ DARASI (KG)"));
    const daraGiris = el("input", "ki-kilo-giris-koyu");
    daraGiris.id = "ki-k4-dara";
    daraGiris.type = "text";
    daraGiris.inputMode = "numeric";
    daraGiris.autocomplete = "off";
    daraGiris.placeholder = "0";
    daraGiris.setAttribute("aria-label", "Boş araç darası (kg)");
    daraGiris.value = st.k4.dara;
    kiloKutu.append(daraGiris);
    if (d.bagli) {
      const alBtn = dugme("Kantardan al", "ki-onay-dugme", () => {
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
          st.k4.dara = kiloTusEkle(st.k4.dara, tus);
          st.k4.tartimKaynak = "ELLE";
          daraGiris.value = st.k4.dara;
          ucluGuncelle();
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
    uclu.append(ucluHucre("Brüt", brutDeger), ucluHucre("Dara", daraDeger), ucluHucre("Net", netDeger));
    govde.append(uclu);

    const hataBant = el("div", "ki-mesaj hata gizli", "");
    hataBant.dataset.kiDaraHata = "1";
    hataBant.setAttribute("role", "alert");
    govde.append(hataBant);

    const smsBilgiEl = el("div", "ki-sms-bilgi gizli", "");
    smsBilgiEl.dataset.kiK4Sms = "1";
    govde.append(smsBilgiEl);

    const onaylaBtn = dugme("Darayı onayla", "ki-onay-dugme", () => k4OnaylaTikla(secili));
    onaylaBtn.dataset.kiEylem = "k4-onayla";
    govde.append(onaylaBtn);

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
        smsBilgiEl.textContent = smsMetin;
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

    sar.append(el("div", "ki-k5-tik", "✓"), el("h1", "ki-k5-baslik", "Kaydedildi"));

    const kart = el("div", "ki-k5-kart");
    const liste = Array.isArray(k5.liste) ? k5.liste : [];
    if (k5.tur === "isim_bekliyor") {
      kart.append(
        el("div", "ki-k5-etiket", "DURUM"),
        el("div", "ki-k5-no metin", "İsim bekliyor"),
        el("div", "ki-k5-ad", k5.plaka || "Plakasız traktör"),
        el("div", "ki-k5-alt", "Brüt " + kg(k5.brutKg) + " · Geliş sırası korundu")
      );
    } else if (k5.tur === "on_dara") {
      kart.append(
        el("div", "ki-k5-etiket", "ÖN DARA KAYDEDİLDİ"),
        el("div", "ki-k5-no metin", kg(k5.netKg) + " net"),
        el("div", "ki-k5-ad", k5.plaka || "Plakasız traktör"),
        el("div", "ki-k5-alt", "Brüt " + kg(k5.brutKg) + " · Dara " + kg(k5.daraKg) + " · İsim bekliyor")
      );
    } else if (liste.length > 1) {
      // E1: "Kaydet · araç bitti" sonrası birden çok mal sahibi varsa hepsini listele.
      const toplamNet = liste.reduce((t, x) => t + Number(x.kg || 0), 0);
      kart.append(
        el("div", "ki-k5-etiket", "ARAÇ TAMAMLANDI · " + liste.length + " MAL SAHİBİ"),
        el("div", "ki-k5-alt", [k5.plaka || "Plakasız", "Toplam net " + kg(toplamNet)].join(" · "))
      );
      const ul = el("ul", "ki-k5-liste");
      ul.dataset.kiK5Liste = "1";
      for (const o of liste) {
        const li = el("li");
        li.append(
          el("span", "ki-k5-liste-no", "Sıra " + (o.siraNo || "–")),
          el("span", null, o.ad || "İsimsiz"),
          el("span", null, kg(o.kg))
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
        altParca.push(tek.daraBekliyor ? "Brüt " + kg(tek.kg) + " (dara bekliyor)" : "Net " + kg(tek.kg));
      }
      kart.append(
        el("div", "ki-k5-etiket", "SIRA NO"),
        el("div", "ki-k5-no", tek.siraNo ? String(tek.siraNo) : "–"),
        el("div", "ki-k5-ad", tek.ad || "İsimsiz"),
        el("div", "ki-k5-alt", altParca.join(" · "))
      );
    }
    sar.append(kart);

    const durumlar = el("div", "ki-k5-durumlar");
    if (k5.tur === "dara" && Number(k5.netKg) > 0) {
      durumlar.append(el("div", "ki-k5-durum yesil", "✓ Net kilo kesinleşti · " + kg(k5.netKg)));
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

    const sayac = el("p", "ki-k5-sayac", st.k5Durdu ? "Otomatik dönüş durduruldu" : st.k5Kalan + " sn sonra ana ekrana dönülür");
    sayac.dataset.kiK5Sayac = "1";
    sar.append(sayac);

    st.kok.append(sar);
  }

  // ===================================================================== ANA ÇİZİM VE VERİ DÖNGÜSÜ

  function ciz() {
    if (!st.aktif || !st.kok) {
      return;
    }
    st.kok.textContent = "";
    st.kok.dataset.kiEkran = st.ekran;
    st.kok.classList.toggle("ki-k5-mod", st.ekran === "K5");
    if (st.ekran === "K2") {
      k2Ciz();
    } else if (st.ekran === "K3_PLAKA") {
      k3PlakaCiz();
    } else if (st.ekran === "K3") {
      k3Ciz();
    } else if (st.ekran === "K4") {
      k4Ciz();
    } else if (st.ekran === "K5") {
      k5Ciz();
    } else {
      k1Ciz();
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
