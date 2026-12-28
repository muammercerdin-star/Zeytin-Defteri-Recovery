// YD11 (K2 + K3 + K5 + S1) — Ayarlar → "Cihazlar" kartı, davet QR/paylaşım, bekleyen eşleşme onay şeridi.
// S1 güvenliği: davet oluştururken 32 baytlık gizli parça ve geçici ECDH gizli anahtarı yalnız bu sekmenin
// RAM'inde tutulur (sunucuya HİÇ gitmez). Sekme yenilenirse onaylanamaz; iptal edilip yeni davet açılır.
import { parolaOku } from "./anahtar.js";
import { CIHAZ_ROLLER, CIHAZ_ROL_ADLARI } from "./cihazEkran.js";
import { anahtarPaketle, davetBaglantisi, ecdhAnahtarUret, eslesmeKodu, yeniGizliParca } from "./eslesme.js";
import { qrTuvali } from "./fis.js";
import { api, dugme, el, ONAY_KORUMA_MS } from "./ortak.js";
import { YETKI_MESAJI, yetkiKisitliMi } from "./yetki.js";

// Yalnız bu tarayıcı sekmesinin RAM'inde durur: davet_id → { gizliKey, acik, gizliParca, kisaAd, baglanti, bitis, ad, rol }.
const etkinDavetler = new Map();

const p = {
  veri: null,
  anahtarDurumu: null,
  parola: null,
  yenile: null,
  mesaj: null,
  cihazlar: null,
  yukleniyor: false,
  tekrarOku: false,
  iptalOnayi: null,
  iptalEdiliyor: new Set(),
  sonDavetId: null,
  sonCekme: 0,
};

function tarihSaat(ms) {
  if (!ms) {
    return "–";
  }
  try {
    return new Date(Number(ms)).toLocaleString("tr-TR", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Istanbul",
    });
  } catch {
    return String(ms);
  }
}

function kaliciYazi(deger) {
  if (deger === true) {
    return "kalıcı depolama: var";
  }
  if (deger === false) {
    return "kalıcı depolama: yok";
  }
  return "kalıcı depolama: bilinmiyor";
}

function yonetimAcikMi(veri) {
  if (!veri || veri.cihaz || veri.destek) {
    return false;
  }
  // goc-cihaz.sql uygulanmadıysa kurtarma_karti_zaman hiç gelmez; kart çizilmez.
  if (veri.kurtarma_karti_zaman === undefined) {
    return false;
  }
  return Boolean(veri.ben && veri.ben.rol === "ofis");
}

function bildir(metin, tur) {
  if (p.mesaj) {
    p.mesaj(metin, tur);
  }
}

async function cihazlariYukle(zorla) {
  if (p.yukleniyor) {
    p.tekrarOku ||= zorla;
    return;
  }
  const simdi = Date.now();
  if (!zorla && p.cihazlar !== null && simdi - p.sonCekme < 15000) {
    return;
  }
  p.yukleniyor = true;
  const r = await api("/api/yaghane/cihazlar").catch(() => null);
  p.yukleniyor = false;
  if (p.tekrarOku) {
    p.tekrarOku = false;
    return cihazlariYukle(true);
  }
  if (r && r.status === 200 && r.body && Array.isArray(r.body.cihazlar)) {
    p.cihazlar = r.body.cihazlar;
    p.sonCekme = simdi;
    kartCiz();
  }
}

async function davetiOnayla(davet) {
  const kayit = etkinDavetler.get(davet.id);
  if (!kayit) {
    bildir("Bu davet başka sekmede açıldı ya da sayfa yenilendi; iptal edip yeni davet açın.", "hata");
    return;
  }
  const govde = { patron_acik_anahtar: kayit.acik };
  if (davet.anahtarli) {
    const sir = p.anahtarDurumu === "tamam" ? parolaOku(p.parola) : null;
    if (!sir) {
      bildir("Bu tarayıcıda geçerli fabrika anahtarı yok; önce anahtarı yükleyin.", "hata");
      return;
    }
    govde.sifreli_anahtar = await anahtarPaketle(kayit.gizliKey, davet.cihaz_acik_anahtar, sir, {
      gizliParca: kayit.gizliParca,
      kisaAd: kayit.kisaAd,
      davetId: davet.id,
      patronAcik: kayit.acik,
    });
  }
  const r = await api("/api/yaghane/cihazlar/davet/" + davet.id + "/onayla", "POST", govde).catch(() => null);
  if (!r || r.status !== 200) {
    bildir((r && r.body && r.body.mesaj) || "Eşleşme onaylanamadı.", "hata");
    return;
  }
  etkinDavetler.delete(davet.id);
  if (p.sonDavetId === davet.id) {
    p.sonDavetId = null;
  }
  bildir(davet.ad + " onaylandı.");
  await cihazlariYukle(true);
  if (p.yenile) {
    await p.yenile();
  }
}

async function davetiReddet(davetId) {
  const r = await api("/api/yaghane/cihazlar/davet/" + davetId + "/reddet", "POST", {}).catch(() => null);
  etkinDavetler.delete(davetId);
  if (p.sonDavetId === davetId) {
    p.sonDavetId = null;
  }
  if (!r || r.status !== 200) {
    bildir((r && r.body && r.body.mesaj) || "Davet iptal edilemedi.", "hata");
    return;
  }
  bildir("Davet iptal edildi.");
  if (p.yenile) {
    await p.yenile();
  }
}

async function onaySeridiCiz() {
  const bekleyen = (p.veri && Array.isArray(p.veri.bekleyen_davetler) && p.veri.bekleyen_davetler) || [];
  let serit = document.getElementById("cihaz-onay-serit");
  if (!bekleyen.length || !yonetimAcikMi(p.veri) || yetkiKisitliMi(p.veri)) {
    if (serit) {
      serit.remove();
    }
    return;
  }
  if (!serit) {
    serit = el("section", "cihaz-onay-serit");
    serit.id = "cihaz-onay-serit";
    serit.setAttribute("aria-live", "polite");
    const ana = document.querySelector("main") || document.body;
    ana.prepend(serit);
  }
  const parcalar = [];
  for (const d of bekleyen) {
    const kayit = etkinDavetler.get(d.id);
    const kod = kayit && d.patron_acik_anahtar && d.cihaz_acik_anahtar
      ? await eslesmeKodu(d.patron_acik_anahtar, d.cihaz_acik_anahtar)
      : null;
    parcalar.push({ d, kayit, kod });
  }
  serit.textContent = "";
  serit.append(el("h3", null, "Cihaz eşleşme isteği"));
  for (const { d, kayit, kod } of parcalar) {
    const satir = el("div", "cihaz-onay-satir");
    const bilgi = el("div");
    const rolEtiket = CIHAZ_ROL_ADLARI[d.rol] || d.rol;
    if (kayit && kod) {
      bilgi.append(el("strong", null, d.ad + " (" + rolEtiket + ") eşleşmek istiyor."));
      const kodSatir = el("p", null, "Eşleşme kodu: ");
      kodSatir.append(el("span", "cihaz-onay-kod", kod));
      kodSatir.append(document.createTextNode(" — yeni cihazdaki kodla aynıysa onaylayın."));
      bilgi.append(kodSatir);
    } else {
      bilgi.append(el("strong", null, d.ad + " (" + rolEtiket + ") eşleşme isteği"));
      bilgi.append(
        el(
          "p",
          "not",
          "Bu davet başka sekmede açıldı ya da sayfa yenilendi; güvenlik için iptal edip yeni davet açın."
        )
      );
    }
    const dugmeler = el("div", "dugmeler");
    if (kayit && kod) {
      const onaylaBtn = dugme("Onayla", "ana", () => davetiOnayla(d));
      onaylaBtn.dataset.davetOnayla = String(d.id);
      dugmeler.append(onaylaBtn);
    }
    const redBtn = dugme(kayit ? "Reddet" : "İptal et", "tehlike", () => davetiReddet(d.id));
    redBtn.dataset.davetReddet = String(d.id);
    dugmeler.append(redBtn);
    satir.append(bilgi, dugmeler);
    serit.append(satir);
  }
}

async function davetOlustur(ad, rol, dugmeEl) {
  const temizAd = String(ad || "").trim();
  if (!temizAd) {
    bildir("Cihaz adı yazın (örn. Havuz tableti 1).", "hata");
    return;
  }
  dugmeEl.disabled = true;
  let cift;
  try {
    cift = await ecdhAnahtarUret();
  } catch {
    dugmeEl.disabled = false;
    bildir("Bu tarayıcı güvenli eşleşmeyi (WebCrypto) desteklemiyor.", "hata");
    return;
  }
  const gizliParca = yeniGizliParca();
  const r = await api("/api/yaghane/cihazlar/davet", "POST", {
    ad: temizAd,
    rol,
    patron_acik_anahtar: cift.acik,
  }).catch(() => null);
  dugmeEl.disabled = false;
  if (!r || r.status !== 201 || !r.body) {
    bildir((r && r.body && r.body.mesaj) || "Davet oluşturulamadı.", "hata");
    return;
  }
  const baglanti = davetBaglantisi(window.location.origin, r.body.belirtec, gizliParca);
  etkinDavetler.set(r.body.id, {
    id: r.body.id,
    gizliKey: cift.gizli,
    acik: cift.acik,
    gizliParca,
    kisaAd: p.veri.yaghane.kisa_ad,
    baglanti,
    bitis: r.body.bitis,
    ad: r.body.ad,
    rol: r.body.rol,
  });
  p.sonDavetId = r.body.id;
  kartCiz();
}

async function baglantiPaylas(baglanti, ad) {
  try {
    if (navigator.share) {
      await navigator.share({ title: "Cihaz kurulumu · " + ad, url: baglanti });
      return;
    }
  } catch {
    // kullanıcı vazgeçti ya da paylaşım desteklenmedi; kopyalamaya düş
  }
  try {
    await navigator.clipboard.writeText(baglanti);
    bildir("Davet bağlantısı kopyalandı.");
  } catch {
    bildir("Bağlantı kopyalanamadı; kutudan elle seçip kopyalayın.", "hata");
  }
}

async function cihazIptalEt(cihaz) {
  const r = await api("/api/yaghane/cihazlar/" + cihaz.id, "DELETE").catch(() => null);
  if (!r || r.status !== 200) {
    bildir((r && r.body && r.body.mesaj) || "Cihaz iptal edilemedi.", "hata");
    return;
  }
  bildir(cihaz.ad + " iptal edildi.");
  await cihazlariYukle(true);
}

async function cihazOrtakDegistir(cihaz, ortak) {
  const r = await api("/api/yaghane/cihazlar/" + cihaz.id + "/ortak", "PUT", { ortak: ortak ? 1 : 0 }).catch(() => null);
  if (!r || r.status !== 200) {
    bildir((r && r.body && r.body.mesaj) || "Ortak cihaz ayarı güncellenemedi.", "hata");
    await cihazlariYukle(true);
    return;
  }
  cihaz.ortak = Boolean(ortak);
  bildir(
    ortak
      ? cihaz.ad + " ortak cihaz yapıldı; kullanımdan önce personel kartı istenecek."
      : cihaz.ad + " kişisel cihaz yapıldı."
  );
  kartCiz();
}

function davetKutusuCiz(kart) {
  if (!p.sonDavetId) {
    return;
  }
  const kayit = etkinDavetler.get(p.sonDavetId);
  if (!kayit || kayit.bitis <= Date.now()) {
    p.sonDavetId = null;
    return;
  }
  const kutu = el("div", "cihaz-davet-kutu");
  kutu.id = "cihaz-davet-kutu";
  kutu.append(
    el(
      "p",
      null,
      "Yeni cihazda QR kodu okutun ya da bağlantıyı açın (10 dakika geçerli, tek kullanımlık): " +
        kayit.ad +
        " · " +
        (CIHAZ_ROL_ADLARI[kayit.rol] || kayit.rol)
    )
  );
  const qr = qrTuvali(kayit.baglanti);
  qr.className = "cihaz-davet-qr";
  qr.setAttribute("aria-label", "Cihaz davet QR kodu");
  kutu.append(qr);
  const linkGiris = el("input");
  linkGiris.id = "cihaz-davet-link";
  linkGiris.readOnly = true;
  linkGiris.value = kayit.baglanti;
  linkGiris.setAttribute("aria-label", "Davet bağlantısı");
  kutu.append(linkGiris);
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(dugme("Bağlantıyı paylaş / kopyala", "ana", () => baglantiPaylas(kayit.baglanti, kayit.ad)));
  dugmeler.append(dugme("Daveti iptal et", "tehlike", () => davetiReddet(kayit.id)));
  kutu.append(dugmeler);
  kart.append(kutu);
}

function kartCiz() {
  const ayarForm = document.getElementById("ayar-form");
  let kart = document.getElementById("cihazlar-kart");
  if (!ayarForm || !yonetimAcikMi(p.veri)) {
    if (kart) {
      kart.remove();
    }
    return;
  }
  if (!kart) {
    kart = el("section", "kart");
    kart.id = "cihazlar-kart";
    kart.setAttribute("aria-labelledby", "cihazlar-baslik");
    const yetkiKart = document.getElementById("yetki-kart");
    (yetkiKart || ayarForm).after(kart);
  }
  const kisitli = yetkiKisitliMi(p.veri);
  kart.textContent = "";
  const h = el("h2", null, "Cihazlar");
  h.id = "cihazlar-baslik";
  kart.append(h);
  kart.append(
    el(
      "p",
      "not",
      "Tablet ve bilgisayarları davet QR koduyla tek seferde kurun. Personel giriş ve şifre görmez; istediğiniz an iptal edebilirsiniz."
    )
  );
  if (kisitli) {
    kart.append(el("p", "not", YETKI_MESAJI));
  }
  const form = el("form", "cihaz-form-satir");
  form.id = "cihaz-ekle-form";
  const adKutu = el("div", "cihaz-form-alan");
  const adEtiket = el("label", null, "Cihaz adı");
  const adGiris = el("input");
  adGiris.id = "cihaz-ad";
  adGiris.maxLength = 40;
  adGiris.placeholder = "Örn. Dolum tableti 1";
  adGiris.disabled = kisitli;
  adEtiket.htmlFor = adGiris.id;
  adKutu.append(adEtiket, adGiris);

  const rolKutu = el("div", "cihaz-form-alan");
  const rolEtiket = el("label", null, "Rol");
  const rolSec = el("select");
  rolSec.id = "cihaz-rol";
  rolSec.disabled = kisitli;
  rolEtiket.htmlFor = rolSec.id;
  for (const r of CIHAZ_ROLLER) {
    const opt = el("option", null, CIHAZ_ROL_ADLARI[r] || r);
    opt.value = r;
    rolSec.append(opt);
  }
  rolKutu.append(rolEtiket, rolSec);

  const ekleBtn = el("button", "ana", "Cihaz ekle");
  ekleBtn.id = "cihaz-ekle-dugme";
  ekleBtn.type = "submit";
  ekleBtn.disabled = kisitli;
  form.append(adKutu, rolKutu, ekleBtn);
  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    if (!kisitli) {
      davetOlustur(adGiris.value, rolSec.value, ekleBtn);
    }
  });
  kart.append(form);
  kart.append(
    el(
      "p",
      "not",
      "Cihaz adı sunucuda düz saklanır; zorunlu olmadıkça tam ad soyad yerine kısa ad (örn. Kantar 1) yazın."
    )
  );
  davetKutusuCiz(kart);

  const liste = el("div", "cihaz-liste");
  liste.id = "cihaz-liste";
  if (p.cihazlar === null) {
    liste.append(el("p", "not", "Cihazlar yükleniyor…"));
  } else if (p.cihazlar.length === 0) {
    liste.append(el("p", "not", "Henüz eşlenmiş cihaz yok."));
  } else {
    // YD52: iptal edilenler listeyi uzatmasın; katlı durur, kart yeniden çizilince açık kalır.
    const iptalSayi = p.cihazlar.filter((c) => c.iptal_zaman).length;
    const iptaller = el("details", "cihaz-iptaller");
    iptaller.id = "cihaz-iptaller";
    iptaller.open = Boolean(p.iptallerAcik);
    iptaller.append(el("summary", null, "İptal edilen cihazlar (" + iptalSayi + ")"));
    iptaller.addEventListener("toggle", () => {
      p.iptallerAcik = iptaller.open;
    });
    if (iptalSayi === p.cihazlar.length) {
      liste.append(el("p", "not", "Şu an bağlı cihaz yok."));
    }
    for (const c of p.cihazlar) {
      const satir = el("div", "cihaz-satir" + (c.iptal_zaman ? " iptal" : ""));
      satir.dataset.cihazId = String(c.id);
      const bilgi = el("div", "cihaz-satir-bilgi");
      bilgi.append(el("span", "cihaz-satir-ad", c.ad + " · " + (CIHAZ_ROL_ADLARI[c.rol] || c.rol)));
      const parcalar = [
        c.anahtarli ? "anahtarlı" : "anahtarsız",
        kaliciYazi(c.kalici_depolama),
        "eklenme: " + tarihSaat(c.olusturma),
        "son görülme: " + tarihSaat(c.son_gorulme),
      ];
      if (c.rol === "havuz" && !c.anahtarli && !c.iptal_zaman) {
        parcalar.push("İsimler için patrondan yeni davet isteyin.");
      }
      if (c.ortak) {
        parcalar.push("ortak cihaz (nöbetli)");
      }
      if (c.son_surum) {
        parcalar.push("sürüm: " + c.son_surum);
      }
      if (c.iptal_zaman) {
        parcalar.push("iptal edildi: " + tarihSaat(c.iptal_zaman));
      }
      bilgi.append(el("span", "cihaz-satir-meta", parcalar.join(" · ")));
      satir.append(bilgi);
      if (!c.iptal_zaman) {
        const islem = el("div", "cihaz-satir-islemler");
        const izGoc = Boolean(p.veri && p.veri.ayar && p.veri.ayar.iz && p.veri.ayar.iz.goc);
        if (izGoc && c.rol !== "tv") {
          const ortakEtiket = el("label", "cihaz-ortak-secim");
          const ortakKutu = el("input");
          ortakKutu.type = "checkbox";
          ortakKutu.checked = Boolean(c.ortak);
          ortakKutu.disabled = kisitli;
          ortakKutu.dataset.cihazOrtak = String(c.id);
          ortakKutu.addEventListener("change", () => cihazOrtakDegistir(c, ortakKutu.checked));
          ortakEtiket.append(ortakKutu, document.createTextNode(" Ortak cihaz (nöbetle kullanılır)"));
          islem.append(ortakEtiket);
        }
        // Otomatik çizim ikinci dokunuşu aynı cihaz için kısa süre korur.
        const onayli = () => p.iptalOnayi?.id === c.id && Date.now() < p.iptalOnayi.son;
        const soru = "Emin misin? İptal et";
        const iptalBtn = dugme(onayli() ? soru : "İptal et", "tehlike kucuk", async () => {
          if (p.iptalEdiliyor.has(c.id)) {
            return;
          }
          if (!onayli()) {
            p.iptalOnayi = { id: c.id, ilk: Date.now(), son: Date.now() + 6000 };
            kartCiz();
            return;
          }
          if (Date.now() - p.iptalOnayi.ilk < ONAY_KORUMA_MS) {
            return;
          }
          p.iptalOnayi = null;
          p.iptalEdiliyor.add(c.id);
          iptalBtn.disabled = true;
          try {
            await cihazIptalEt(c);
          } finally {
            p.iptalEdiliyor.delete(c.id);
            kartCiz();
          }
        });
        iptalBtn.disabled = kisitli || p.iptalEdiliyor.has(c.id);
        if (onayli() && !iptalBtn.disabled) {
          const kalan = p.iptalOnayi.ilk + ONAY_KORUMA_MS - Date.now();
          if (kalan > 0) {
            iptalBtn.disabled = true;
            setTimeout(() => {
              if (iptalBtn.isConnected && !yetkiKisitliMi(p.veri)) {
                iptalBtn.disabled = false;
              }
            }, kalan);
          }
        }
        iptalBtn.dataset.cihazIptal = String(c.id);
        islem.append(iptalBtn);
        satir.append(islem);
      }
      (c.iptal_zaman ? iptaller : liste).append(satir);
    }
    if (iptalSayi > 0) {
      liste.append(iptaller);
    }
  }
  kart.append(liste);
}

/** ofis.js her /gun yüklemesinden sonra çağırır. */
export function cihazPanelCiz(veri, anahtarDurumu, parola, yenile, mesajGoster) {
  p.veri = veri || null;
  p.anahtarDurumu = anahtarDurumu || null;
  p.parola = parola || null;
  p.yenile = yenile || null;
  p.mesaj = mesajGoster || null;
  onaySeridiCiz();
  kartCiz();
  if (yonetimAcikMi(p.veri) && !yetkiKisitliMi(p.veri)) {
    cihazlariYukle(false);
  }
}
