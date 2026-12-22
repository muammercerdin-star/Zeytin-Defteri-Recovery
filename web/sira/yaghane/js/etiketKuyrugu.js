/**
 * Ofiste basılacak etiketler (YD12.1 + YD15 + YD16).
 *
 * Kantar tableti etiket basmaz; kabul akışıyla sıraya giren her mal sahibinin etiketi
 * ofis bilgisayarından basılır. Hangi etiketin basıldığı yalnız bu tarayıcıda, o günün
 * listesinde tutulur (kod + ":" + duzeltme_no → basıldı). Kayıt düzeltilince duzeltme_no
 * artar ve satır ofisin "Basılacak etiketler" listesine kendiliğinden geri düşer.
 * YD16: Yağcı dolum kırılımı girince her kap ayrı bir "Yağ etiketi" satırı olarak kuyruğa
 * düşer (anahtar: kod + ":yag:" + kap_no; kantar anahtarıyla çakışmaz).
 * Sunucuya hiçbir şey gitmez; ad tarayıcıda çözülür (yağ etiketinde ad basılmaz).
 */
import { yagEtiketleriOlustur } from "./yagciHesap.js";
import { gununBiteni } from "./gunHesap.js";

const DEPO_ANAHTARI = "zs_etiket_basildi";
const OTOMATIK_ANAHTARI = "zs_etiket_otomatik";

/** Bir sıra satırının etiket basım anahtarı: kod + ":" + duzeltme_no (YD15). */
export function etiketAnahtari(s) {
  if (!s || typeof s !== "object") {
    return String(s || "");
  }
  const no = Number(s.duzeltme_no || 0);
  return String(s.kod) + ":" + no;
}

function basildiMi(s, basilanlar) {
  if (!s || !basilanlar) {
    return false;
  }
  if (basilanlar.has(etiketAnahtari(s))) {
    return true;
  }
  const no = Number(s.duzeltme_no || 0);
  return no === 0 && basilanlar.has(String(s.kod));
}

/** Günün basılan kodları. Gün değiştiyse liste boşalır. */
export function basilanlariOku(depo, gun) {
  try {
    const kayit = JSON.parse(depo.getItem(DEPO_ANAHTARI) || "null");
    if (kayit && kayit.gun === gun && Array.isArray(kayit.kodlar)) {
      return new Set(kayit.kodlar.map(String));
    }
  } catch {
    // Bozuk kayıt: boş liste.
  }
  return new Set();
}

export function basildiIsaretle(depo, gun, kodlar) {
  const set = basilanlariOku(depo, gun);
  for (const k of kodlar) {
    if (k !== undefined && k !== null && k !== "") {
      set.add(String(k));
    }
  }
  try {
    depo.setItem(DEPO_ANAHTARI, JSON.stringify({ gun, kodlar: [...set] }));
  } catch {
    // Depo dolu ya da kapalı: işaret yalnız bu oturumda kalmaz; liste yine çalışır.
  }
}

/** Dökmede dara alınmadan net kilo belli değil; etiket dara sonrası listeye girer. */
function daraBekliyor(s) {
  return s.brut_kg !== null && s.brut_kg !== undefined && (s.dara_kg === null || s.dara_kg === undefined);
}

/** Saf: kabul akışından gelen, sırada bekleyen, darası tamam ve bu bilgisayarda basılmamış satırlar (sıra no artan).
 * YD17.1 (K3): gun verilirse yalnız o güne ait (bugünkü) etiketler döner; bugünden eski etiketler gizlenir.
 */
export function etiketBekleyenler(sira, basilanlar, gun = null) {
  if (!Array.isArray(sira)) {
    return [];
  }
  return sira
    .filter((s) => s && s.kabul_id !== null && s.kabul_id !== undefined && s.durum === "sirada" && !basildiMi(s, basilanlar))
    .filter((s) => !gun || !s.gun || s.gun === gun)
    .filter((s) => !daraBekliyor(s))
    .sort((a, b) => Number(a.sira_no) - Number(b.sira_no));
}

/** YD16: Yağ bidon etiketi basım anahtarı (kantar <kod>:<duzeltme_no> anahtarıyla çakışmaz). */
export function yagEtiketAnahtari(kod, kapNo) {
  return String(kod) + ":yag:" + Number(kapNo || 0);
}

/**
 * YD16: Dolum kırılımı girilmiş biten sıraların her kabı için basılmamış "Yağ etiketi" listesi.
 * Sıra no artan, aynı sırada kap no artan. Müşteri adı taşımaz.
 * YD17.1 (K3): gun verilirse yalnız o günün etiketleri döner; eski günlerin etiketleri varsayılan gizlenir.
 */
export function yagEtiketBekleyenler(sira, basilanlar, ayar, fabrikaAdi, gun = null) {
  if (!Array.isArray(sira)) {
    return [];
  }
  const set = basilanlar || new Set();
  const baslangic = ayar && ayar.gun_baslangic ? ayar.gun_baslangic : "05:00";
  // YD19.3: bugün BİTEN sıralar (dün gelip bugün biten de); kod geliş gününde tekildir.
  const bitenler = sira
    .filter((s) => s && s.dolum && gununBiteni(s, gun, baslangic))
    .sort((a, b) => Number(a.sira_no || 0) - Number(b.sira_no || 0) || Number(a.id || 0) - Number(b.id || 0));
  const out = [];
  for (const s of bitenler) {
    const etiketler = yagEtiketleriOlustur(s, ayar, fabrikaAdi);
    // Geliş günü bugün değilse anahtara geliş günü eklenir: dünkü "A12" ile bugünkü "A12" çakışmasın.
    const baskaGun = Boolean(gun && s.gun && s.gun !== gun);
    for (const e of etiketler) {
      if (baskaGun) {
        e.anahtar = String(s.kod) + "@" + s.gun + ":yag:" + e.kapNo;
      }
      if (!set.has(e.anahtar)) {
        out.push(e);
      }
    }
  }
  return out;
}

export function otomatikAcikMi(depo) {
  try {
    return depo.getItem(OTOMATIK_ANAHTARI) === "1";
  } catch {
    return false;
  }
}

function otomatikYaz(depo, acik) {
  try {
    if (acik) {
      depo.setItem(OTOMATIK_ANAHTARI, "1");
    } else {
      depo.removeItem(OTOMATIK_ANAHTARI);
    }
  } catch {
    // Depo kapalı: seçim yalnız bu açılışta geçerli olmaz.
  }
}

/**
 * yardim: { depo, el, dugme, adOf, fisBas, satirBilgisi(s, ad) }
 * Dönen nesne: { ciz(veri), basildi(kod) }
 */
export function etiketKuyruguKur(yardim) {
  const y = yardim;
  const st = { kap: null, veri: null, acik: false, otomatikBasilan: new Set() };

  function kapKur() {
    if (st.kap || typeof document === "undefined") {
      return st.kap;
    }
    const tablo = document.getElementById("tablo");
    const hedef = (tablo && tablo.closest ? tablo.closest(".tablo-kutu") : null) || document.querySelector(".sira-baslik");
    if (!hedef || !hedef.parentNode) {
      return null;
    }
    const kap = y.el("section", "kart etiket-kuyrugu gizli");
    kap.id = "etiket-kuyrugu";
    kap.setAttribute("aria-label", "Basılacak etiketler");
    if (typeof hedef.after === "function") {
      hedef.after(kap);
    } else {
      hedef.parentNode.insertBefore(kap, hedef.nextSibling);
    }
    st.kap = kap;
    return kap;
  }

  function gun() {
    return st.veri ? st.veri.gun : "bilinmiyor";
  }

  async function bas(s) {
    const ad = await y.adOf(s);
    y.fisBas(y.satirBilgisi(s, ad));
    basildiIsaretle(y.depo, gun(), [etiketAnahtari(s)]);
  }

  async function ciz(veri) {
    st.veri = veri || null;
    const kap = kapKur();
    if (!kap || !st.veri) {
      return;
    }
    const kabulAcik = Boolean(st.veri.ayar && st.veri.ayar.kabul && st.veri.ayar.kabul.acik);
    const bugun = gun();
    const basilanlar = basilanlariOku(y.depo, bugun);
    const liste = kabulAcik ? etiketBekleyenler(st.veri.sira, basilanlar, bugun) : [];
    const fabrikaAdi = st.veri.yaghane && st.veri.yaghane.ad ? st.veri.yaghane.ad : "Yağhane";
    const yagListe = kabulAcik ? yagEtiketBekleyenler(st.veri.sira, basilanlar, st.veri.ayar, fabrikaAdi, bugun) : [];
    const toplamAdet = liste.length + yagListe.length;
    kap.replaceChildren();
    if (!toplamAdet) {
      st.acik = false;
      kap.classList.add("gizli");
      return;
    }
    kap.classList.remove("gizli");
    const bar = y.el("div", "etiket-kuyrugu-bar");
    bar.append(y.el("strong", null, "Basılacak etiket: " + toplamAdet));
    const acKapa = y.dugme(st.acik ? "gizle" : "göster", "kucuk", async () => {
      st.acik = !st.acik;
      await ciz(st.veri);
    });
    acKapa.id = "etiket-kuyrugu-ac";
    acKapa.setAttribute("aria-expanded", st.acik ? "true" : "false");
    bar.append(acKapa);
    kap.append(bar);
    if (st.acik) {
      const ust = y.el("div", "etiket-kuyrugu-ust");
      const otoEtiket = y.el("label", "etiket-oto");
      const otoKutu = document.createElement("input");
      otoKutu.type = "checkbox";
      otoKutu.checked = otomatikAcikMi(y.depo);
      otoKutu.addEventListener("change", () => otomatikYaz(y.depo, otoKutu.checked));
      otoEtiket.append(otoKutu, document.createTextNode("Yeni geleni otomatik bas (bu bilgisayar)"));
      ust.append(otoEtiket);
      kap.append(ust);
      for (const s of liste) {
        const ad = await y.adOf(s);
        const satir = y.el("div", "etiket-kuyrugu-satir");
        const duzeltildi = Number(s.duzeltme_no || 0) > 0;
        const adYazi = (ad || "Kod " + s.kod) + (duzeltildi ? " · düzeltildi" : "");
        satir.append(
          y.el("span", "etiket-sira", "Sıra " + s.sira_no),
          y.el("span", "etiket-ad", adYazi),
          y.el("span", "etiket-kg", Number(s.kg || 0).toLocaleString("tr-TR") + " kg"),
          y.dugme("Bas", "ana kucuk", async () => {
            await bas(s);
            await ciz(st.veri);
          })
        );
        kap.append(satir);
      }
      for (const e of yagListe) {
        const satir = y.el("div", "etiket-kuyrugu-satir etiket-kuyrugu-yag");
        satir.dataset.yagEtiket = e.anahtar;
        const islemler = y.el("div", "etiket-yag-dugmeler");
        islemler.append(
          y.dugme("Bas (58 mm)", "ana kucuk", async () => {
            if (y.yagEtiketi58Yazdir) {
              y.yagEtiketi58Yazdir([e]);
            }
            basildiIsaretle(y.depo, bugun, [e.anahtar]);
            await ciz(st.veri);
          }),
          y.dugme("A4", "kucuk", async () => {
            if (y.yagEtiketiA4Yazdir) {
              y.yagEtiketiA4Yazdir([e]);
            }
            basildiIsaretle(y.depo, bugun, [e.anahtar]);
            await ciz(st.veri);
          })
        );
        satir.append(
          y.el("span", "etiket-sira", "Sıra " + e.siraKapMetni),
          y.el("span", "etiket-ad", "Yağ etiketi · " + e.partiNo + " (" + e.kapAd + ")"),
          y.el("span", "etiket-kg", e.netMetni),
          islemler
        );
        kap.append(satir);
      }
      const altDugmeler = y.el("div", "dugmeler");
      if (yagListe.length > 1 && y.yagEtiketiA4Yazdir) {
        altDugmeler.append(
          y.dugme("Tüm yağ etiketlerini A4 bas (" + yagListe.length + ")", "ana kucuk", async () => {
            y.yagEtiketiA4Yazdir(yagListe);
            basildiIsaretle(
              y.depo,
              bugun,
              yagListe.map((e) => e.anahtar)
            );
            await ciz(st.veri);
          })
        );
      }
      altDugmeler.append(
        y.dugme("Bu etiketleri listeden kaldır", "kucuk", async () => {
          const tumAnahtarlar = [
            ...liste.map((s) => etiketAnahtari(s)),
            ...yagListe.map((e) => e.anahtar),
          ];
          basildiIsaretle(y.depo, bugun, tumAnahtarlar);
          await ciz(st.veri);
        })
      );
      kap.append(altDugmeler);
    }
    // Otomatik: her yenilemede en çok bir etiket (yazdırma penceresi üst üste açılmasın).
    if (otomatikAcikMi(y.depo)) {
      const ilk = liste.find((s) => !st.otomatikBasilan.has(etiketAnahtari(s)));
      if (ilk) {
        st.otomatikBasilan.add(etiketAnahtari(ilk));
        await bas(ilk);
        await ciz(st.veri);
      }
    }
  }

  return {
    ciz,
    basildi(kod, duzeltmeNo) {
      const anahtar =
        duzeltmeNo !== undefined && duzeltmeNo !== null
          ? String(kod) + ":" + Number(duzeltmeNo || 0)
          : String(kod);
      basildiIsaretle(y.depo, gun(), [anahtar]);
    },
  };
}
