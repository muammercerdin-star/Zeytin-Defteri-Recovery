/**
 * Ofiste basılacak etiketler (YD12.1 denetim ek).
 *
 * Kantar tableti etiket basmaz; kabul akışıyla sıraya giren her mal sahibinin etiketi
 * ofis bilgisayarından basılır. Hangi etiketin basıldığı yalnız bu tarayıcıda, o günün
 * listesinde tutulur (kod → basıldı). Sunucuya hiçbir şey gitmez; ad tarayıcıda çözülür.
 */

const DEPO_ANAHTARI = "zs_etiket_basildi";
const OTOMATIK_ANAHTARI = "zs_etiket_otomatik";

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

/** Saf: kabul akışından gelen, sırada bekleyen, darası tamam ve bu bilgisayarda basılmamış satırlar (sıra no artan). */
export function etiketBekleyenler(sira, basilanlar) {
  if (!Array.isArray(sira)) {
    return [];
  }
  return sira
    .filter((s) => s && s.kabul_id !== null && s.kabul_id !== undefined && s.durum === "sirada" && !basilanlar.has(String(s.kod)))
    .filter((s) => !daraBekliyor(s))
    .sort((a, b) => Number(a.sira_no) - Number(b.sira_no));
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
  const st = { kap: null, veri: null, otomatikBasilan: new Set() };

  function kapKur() {
    if (st.kap || typeof document === "undefined") {
      return st.kap;
    }
    const baslik = document.querySelector(".sira-baslik");
    if (!baslik || !baslik.parentNode) {
      return null;
    }
    const kap = y.el("section", "kart etiket-kuyrugu gizli");
    kap.id = "etiket-kuyrugu";
    kap.setAttribute("aria-label", "Basılacak etiketler");
    baslik.parentNode.insertBefore(kap, baslik);
    st.kap = kap;
    return kap;
  }

  function gun() {
    return st.veri ? st.veri.gun : "bilinmiyor";
  }

  async function bas(s) {
    const ad = await y.adOf(s);
    y.fisBas(y.satirBilgisi(s, ad));
    basildiIsaretle(y.depo, gun(), [s.kod]);
  }

  async function ciz(veri) {
    st.veri = veri || null;
    const kap = kapKur();
    if (!kap || !st.veri) {
      return;
    }
    const kabulAcik = Boolean(st.veri.ayar && st.veri.ayar.kabul && st.veri.ayar.kabul.acik);
    const liste = kabulAcik ? etiketBekleyenler(st.veri.sira, basilanlariOku(y.depo, gun())) : [];
    kap.replaceChildren();
    if (!liste.length) {
      kap.classList.add("gizli");
      return;
    }
    kap.classList.remove("gizli");
    const ust = y.el("div", "etiket-kuyrugu-ust");
    ust.append(y.el("h2", null, "Basılacak etiketler (" + liste.length + ")"));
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
      satir.append(
        y.el("span", "etiket-sira", "Sıra " + s.sira_no),
        y.el("span", "etiket-ad", ad || "Kod " + s.kod),
        y.el("span", "etiket-kg", Number(s.kg || 0).toLocaleString("tr-TR") + " kg"),
        y.dugme("Bas", "ana kucuk", async () => {
          await bas(s);
          await ciz(st.veri);
        })
      );
      kap.append(satir);
    }
    kap.append(
      y.dugme("Hepsini basıldı say", "kucuk", async () => {
        basildiIsaretle(
          y.depo,
          gun(),
          liste.map((s) => s.kod)
        );
        await ciz(st.veri);
      })
    );
    // Otomatik: her yenilemede en çok bir etiket (yazdırma penceresi üst üste açılmasın).
    if (otomatikAcikMi(y.depo)) {
      const ilk = liste.find((s) => !st.otomatikBasilan.has(String(s.kod)));
      if (ilk) {
        st.otomatikBasilan.add(String(ilk.kod));
        await bas(ilk);
        await ciz(st.veri);
      }
    }
  }

  return {
    ciz,
    basildi(kod) {
      basildiIsaretle(y.depo, gun(), [kod]);
    },
  };
}
