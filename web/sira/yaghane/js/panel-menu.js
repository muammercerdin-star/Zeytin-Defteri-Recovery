// Yeni ofis paneli (T1, T2): menü verisi, sayfa yönlendirmesi, rozet sayıları ve klavye kısayolları.
// DOM'a dokunmaz; tarayıcıda panel.js kullanır, Node'da tests/sira_web aynısını sınar.
import { DESTEK_YASAK_SAYFALAR } from "./destekGorunum.js";
import { daraBekleyenKabuller } from "./kabulHesap.js";

/**
 * Görünüm seçimi bu tarayıcıda bu anahtarla saklanır ("yeni" | "eski"; yoksa eski). Kişisel veri değildir:
 * "zd_" önekli olduğu için çıkışta silinmez (cikisYap yalnız "zs_" önekli anahtarları siler).
 */
export const GORUNUM_ANAHTARI = "zd_gorunum";

/** T1'deki eski ad: bir kez okunup GORUNUM_ANAHTARI'na aktarılır, sonra silinir. */
export const ESKI_GORUNUM_ANAHTARI = "zs_gorunum";

/**
 * Sol menü: tek dizi. Sıra = ekrandaki sıra; aynı "grup" değeri art arda gelen öğeleri tek başlık altında toplar.
 * Alanlar:
 *   id      — sayfa kimliği ve adres (#id). "yeni" sayfa değil, eylemdir (Yeni müşteri formunu açar).
 *   grup    — menüdeki başlık.
 *   ad      — menüde ve sayfa başlığında görünen ad.
 *   rozet   — sayı rozeti (rozetSayilari anahtarı); renk: "sari" ya da yok.
 *   kisayol — menüde sağda görünen kısayol yazısı.
 *   nokta   — uyarı noktası ("anahtar": fabrika anahtarı bu bilgisayarda yoksa).
 *   dis     — sayfa yerine açılan bağlantı (yeni sekmede).
 *   kosul   — ayar adı: /api/yaghane/gun cevabındaki ayar[kosul] doğru değilse öğe görünmez.
 *   kosulAd — { ayar adı: başka ad }: o ayar açıkken öğe bu adla görünür (T3a: "Teslim ve tahsilat").
 * Kasa açıkken Teslim ve tahsilat, Veresiye defteri ve Üreticiler görünür.
 * T4a: kasa defteri açıkken (kasa_acik = 1 ve goc-kasa uygulanmış: ayar.kasa_gunu dolu) Kasa, Masraflar ve Gün sonu görünür.
 * Koşulun adı "kasa_defteri" (türetilmiş; ayarKosulu).
 */
export const MENU = [
  { id: "ozet", grup: "Günlük iş", ad: "Ana sayfa" },
  { id: "kantar", grup: "Günlük iş", ad: "Kantar", rozet: "kantar", kosul: "kantar_acik" },
  { id: "yeni", grup: "Günlük iş", ad: "Yeni müşteri", kisayol: "F2" },
  { id: "sira", grup: "Günlük iş", ad: "Canlı sıra", rozet: "bekleyen" },
  { id: "teslim", grup: "Günlük iş", ad: "Teslim bekleyenler", rozet: "teslim", rozetRenk: "sari", kosulAd: { kasa_acik: "Teslim ve tahsilat" } },
  { id: "bitenler", grup: "Günlük iş", ad: "Bitenler", rozet: "bitenler" },
  { id: "kasa", grup: "Para", ad: "Kasa", kosul: "kasa_defteri" },
  { id: "cari", grup: "Para", ad: "Veresiye defteri", rozet: "borclu", kosul: "kasa_acik" },
  { id: "gunsonu", grup: "Para", ad: "Gün sonu", rozet: "gunsonu", rozetRenk: "sari", kosul: "kasa_defteri" },
  { id: "ureticiler", grup: "Müşteri ve stok", ad: "Üreticiler", kosul: "kasa_acik" },
  { id: "depo", grup: "Müşteri ve stok", ad: "Yağ deposu", rozet: "depo", rozetRenk: "sari", kosul: "stok_acik" },
  { id: "ambalaj", grup: "Müşteri ve stok", ad: "Teneke ve bidon", rozet: "ambalaj", rozetRenk: "sari", kosul: "stok_acik" },
  { id: "pirina", grup: "Müşteri ve stok", ad: "Pirina", kosul: "stok_acik" },
  { id: "rapor", grup: "Rapor ve işletme", ad: "Raporlar" },
  { id: "masraflar", grup: "Rapor ve işletme", ad: "Masraflar", kosul: "kasa_defteri" },
  { id: "kayitlar", grup: "Rapor ve işletme", ad: "Kayıtlar" },
  { id: "bakim", grup: "Rapor ve işletme", ad: "Makine ve bakım", rozet: "bakim", rozetRenk: "sari", kosul: "bakim_acik" },
  { id: "iz", grup: "Rapor ve işletme", ad: "Kim ne yaptı", kosul: "iz_acik" },
  { id: "ayarlar", grup: "Yönetim", ad: "Ayarlar ve tarife" },
  { id: "anahtar", grup: "Yönetim", ad: "Fabrika anahtarı", nokta: "anahtar" },
  { id: "kullanicilar", grup: "Yönetim", ad: "Kullanıcılar" },
  { id: "tv", grup: "Yönetim", ad: "TV ekranı", dis: "/yaghane/tv.html" },
  { id: "kullanim", grup: "Yönetim", ad: "Kullanım" },
];

/** Yeni görünümün sayfaları (ofis.html'deki mevcut bölümler bunların içine taşınır; T3a sayfaları kasa.js'te). */
export const SAYFALAR = ["ozet", "sira", "teslim", "bitenler", "kayitlar", "ayarlar", "anahtar", "kullanicilar", "kullanim", "ureticiler", "cari", "kasa", "masraflar", "gunsonu", "kantar", "bakim"];
SAYFALAR.push("depo", "ambalaj", "pirina", "rapor", "iz");

/**
 * Kimlikli sayfalar (T3a): "#teslim/12" → teslim ekranı (sıra 12), "#uretici/7" → üretici kartı (üretici 7).
 * Menüde görünmezler; başlıkları ve seçili menü öğesi "ana" sayfadan gelir.
 */
export const KIMLIKLI_SAYFALAR = { teslim: { sayfa: "teslim-et", ana: "teslim" }, uretici: { sayfa: "uretici", ana: "cari" } };

/** Yalnız bir ayar açıkken var olan sayfalar: ayar kapalıysa adres Gösterge paneline düşer. */
export const KOSULLU_SAYFALAR = {
  ureticiler: "kasa_acik",
  cari: "kasa_acik",
  "teslim-et": "kasa_acik",
  uretici: "kasa_acik",
  kasa: "kasa_defteri",
  masraflar: "kasa_defteri",
  gunsonu: "kasa_defteri",
  kantar: "kantar_acik",
  bakim: "bakim_acik",
  depo: "stok_acik",
  ambalaj: "stok_acik",
  pirina: "stok_acik",
  iz: "iz_acik",
};

/**
 * Koşul sağlanıyor mu. "kasa_defteri" türetilmiştir: kasa açık VE goc-kasa uygulanmış (sunucu /gun cevabında
 * kasa_gunu'nu yalnız göç varsa doldurur). Öteki koşullar ayarın kendisidir.
 */
export function ayarKosulu(ayar, kosul) {
  const a = ayar || {};
  if (kosul === "kasa_defteri") {
    return Boolean(a.kasa_acik && a.kasa_gunu);
  }
  if (kosul === "kantar_acik") {
    return Boolean(a.kantar_acik || (a.kabul && a.kabul.acik));
  }
  if (kosul === "iz_acik") {
    return Boolean(a.iz && a.iz.goc);
  }
  return Boolean(a[kosul]);
}

/** Yeni görünüm Gösterge paneli ile açılır (T2). Eski adresler (#sira, #yeni) aynen çalışır. */
export const VARSAYILAN_SAYFA = "ozet";

/** Canlı sıra: Yeni müşteri formu ve arama sonuçları bu sayfada açılır. */
export const SIRA_SAYFASI = "sira";

/**
 * YD17.1 (K3 + E3): Menü ögesine basılınca açık Yeni müşteri formu kapanır mı. Kapanma yalnız menüden sayfa
 * değiştirirken olur; "Yeni müşteri" ögesi (formu açar) ve dış bağlantı (TV, yeni sekme) formu kapatmaz.
 * Sayfa geçişinin kendisi (sayfaGoster, adres değişimi, F2, "+ Yeni müşteri") formu kapatmaz.
 */
/**
 * YD17.1 (E4): Sayfa geçişinde odak başlığa taşınır mı. Açık Yeni müşteri formunda bir alan odaktaysa taşınmaz
 * (F2 / "+ Yeni müşteri" sonrası isim kutusu odakta kalır).
 */
export function baslikOdaklanir(odakla, yeniFormdaOdak) {
  return Boolean(odakla) && !yeniFormdaOdak;
}

export function menuFormuKapatir(ogeId, dis) {
  return !dis && ogeId !== "yeni";
}

/**
 * YD17.3 (H1): Üst sırada "+ Yeni müşteri" (#yeni-ac) düğmesinin gizlendiği sayfalar (yönetim ve Raporlar/işletme).
 * Günlük iş, para, müşteri ve stok sayfalarında görünür.
 */
export const YENI_AC_GIZLI_SAYFALAR = ["ayarlar", "anahtar", "kullanicilar", "kullanim", "rapor", "kayitlar", "bakim", "iz"];

/** Verilen sayfada üst sıradaki "+ Yeni müşteri" düğmesi görünür mü. */
export function yeniAcGorunurMu(sayfa) {
  return !YENI_AC_GIZLI_SAYFALAR.includes(String(sayfa || ""));
}

/**
 * YD17.1 (K4 + E2): Sağ üst "+ Yeni müşteri" basılınca formun açılacağı sayfa. Olağan görünümde form yalnız Canlı
 * sırada görünür (v6.css), başka sayfadan Canlı sıraya geçilir. Büyük düğmeli ekranda (saha modu) form her sayfada
 * görünür: yerinde açılır (null = sayfa değişmez), kayıttan sonra büyük düğmeli ekran görünür kalır.
 */
export function yeniAcHedefSayfa(sayfa, sahaModu) {
  if (sahaModu || sayfa === SIRA_SAYFASI) {
    return null;
  }
  return SIRA_SAYFASI;
}

/**
 * Arama kutusunun tabloyu süzdüğü sayfalar. YD19.5 (1): başka sayfada aranınca sayfa değişmez (eskiden Canlı sıra
 * açılırdı); kutunun altında sonuç listesi açılır (aramaHesap.js, panel.js aramaListesiCiz).
 */
export const ARAMA_SAYFALARI = ["sira", "teslim", "bitenler"];

/** YD17.2 (B3) + YD46: Sayfa değişince üst arama kutusu doluysa boşaltılır (aramayla geçiş ve teslimden listeye dönüş hariç). */
export function sayfaDegisinceAramaTemizlenirMi(eskiSayfa, yeniSayfa, aramaMetni, aramadan = false) {
  if (aramadan || !eskiSayfa || eskiSayfa === yeniSayfa) {
    return false;
  }
  if (eskiSayfa === "teslim-et" && yeniSayfa === "teslim") {
    return false;
  }
  return String(aramaMetni || "").length > 0;
}

/** Öğenin görünen adı: kosulAd'daki ayar açıksa o ad (T3a: kasa açıkken "Teslim ve tahsilat"). */
export function ogeAdi(o, ayar) {
  const a = ayar || {};
  for (const [kosul, ad] of Object.entries(o.kosulAd || {})) {
    if (a[kosul]) {
      return ad;
    }
  }
  return o.ad;
}

/**
 * Ayar koşulu sağlanan öğeler (koşulsuz öğe her zaman görünür). YD9.1-D1: secenek.destek ise destek oturumunda yasak
 * sayfalar da düşer; altı boş kalan grup başlığı (Para, Müşteri) menuGruplari'nda hiç oluşmaz.
 * YD12.1 (S7): kantar / havuz / dolum cihaz rollerinde ofis menüsü hiç oluşturulmaz (boş dizi).
 */
export function gorunurOgeler(menu, ayar, secenek) {
  const a = ayar || {};
  const destek = Boolean(secenek && secenek.destek);
  const cihazRol = secenek && secenek.cihazRol ? String(secenek.cihazRol) : "";
  if (!destek && (cihazRol === "kantar" || cihazRol === "havuz" || cihazRol === "dolum")) {
    return [];
  }
  return menu.filter((o) => {
    if (destek && DESTEK_YASAK_SAYFALAR.includes(o.id)) {
      return false;
    }
    if (!o.kosul) {
      return true;
    }
    return ayarKosulu(a, o.kosul);
  });
}

/** Art arda aynı gruptaki öğeler tek başlık altında: [{ grup, ogeler: [...] }]. */
export function menuGruplari(ogeler) {
  const gruplar = [];
  for (const o of ogeler) {
    const son = gruplar[gruplar.length - 1];
    if (son && son.grup === o.grup) {
      son.ogeler.push(o);
      continue;
    }
    gruplar.push({ grup: o.grup, ogeler: [o] });
  }
  return gruplar;
}

/**
 * Adres parçasından (#teslim) sayfa, eylem ve kimlik. Bilinmeyen ya da boş → varsayılan sayfa (Gösterge paneli).
 * "#yeni" → Canlı sıra sayfası + Yeni müşteri formu. "#teslim/12", "#uretici/7" → kimlikli sayfa (T3a).
 * ayar verilirse (panel /gun cevabını almışsa) koşulu kapalı sayfa varsayılana düşer; ayar henüz yoksa (ilk
 * açılış) sayfa açılır, veri gelince yeniden çözülür.
 * YD9.1-D1: secenek.destek ise yasak sayfa (ve "#yeni") varsayılana düşer, cevapta destekYasak: true olur.
 */
export function sayfaCoz(hash, ayar, secenek) {
  const destek = Boolean(secenek && secenek.destek);
  const cihazRol = secenek && secenek.cihazRol ? String(secenek.cihazRol) : "";
  if (!destek && cihazRol === "kantar") {
    return { sayfa: "kantar", eylem: null, cihazKilitli: true };
  }
  const c = sayfaCozTemel(hash, ayar);
  if (destek && (c.eylem === "yeni" || DESTEK_YASAK_SAYFALAR.includes(anaSayfa(c.sayfa)))) {
    return { sayfa: VARSAYILAN_SAYFA, eylem: null, destekYasak: true };
  }
  return c;
}

function sayfaCozTemel(hash, ayar) {
  const ad = String(hash || "").replace(/^#/, "").trim().toLowerCase();
  const varsayilan = { sayfa: VARSAYILAN_SAYFA, eylem: null };
  if (ad === "yeni") {
    return { sayfa: SIRA_SAYFASI, eylem: "yeni" };
  }
  let sonuc = null;
  const kimlikli = /^([a-z]+)\/([0-9]{1,12})$/.exec(ad);
  if (kimlikli && KIMLIKLI_SAYFALAR[kimlikli[1]]) {
    // kimlik alanı yalnız kimlikli sayfada bulunur (öteki adreslerin cevabı T1/T2'deki gibi kalır).
    sonuc = { sayfa: KIMLIKLI_SAYFALAR[kimlikli[1]].sayfa, eylem: null, kimlik: Number(kimlikli[2]) };
  } else if (SAYFALAR.includes(ad)) {
    sonuc = { sayfa: ad, eylem: null };
  }
  if (!sonuc) {
    return varsayilan;
  }
  const kosul = KOSULLU_SAYFALAR[sonuc.sayfa];
  if (kosul && ayar && !ayarKosulu(ayar, kosul)) {
    return varsayilan;
  }
  return sonuc;
}

/** Kimlikli sayfanın menüdeki ana sayfası (seçili öğe ve başlık için); öteki sayfalar kendisi. */
export function anaSayfa(sayfa) {
  for (const k of Object.values(KIMLIKLI_SAYFALAR)) {
    if (k.sayfa === sayfa) {
      return k.ana;
    }
  }
  return sayfa;
}

/** Sayfa başlığı menüdeki addan gelir (ayar verilirse koşullu adla). */
export function sayfaBasligi(sayfa, ayar) {
  const o = MENU.find((m) => m.id === anaSayfa(sayfa));
  return o ? ogeAdi(o, ayar) : MENU[0].ad;
}

/** YD19.5 (6): Teslim sayfası boşken yazan metin; /gun gelmeden "Yükleniyor…". */
export function teslimBosMetni(veri) {
  return veri ? "Teslim bekleyen müşteri yok." : "Yükleniyor…";
}

/** Teslim bekleyen: bitmiş, henüz teslim edilmemiş (yağı yazılmamış olan da dahil). */
export function teslimBekliyor(s) {
  return s.durum === "bitti" && !s.teslim;
}

/**
 * Rozet sayıları /api/yaghane/gun cevabından (ek istek yok).
 * bekleyen: özetteki bekleyen; teslim: bitip teslim edilmeyen; bitenler: Bitenler tablosundaki (bitti + iptal).
 * borclu (T3a, Cari hesaplar): bakiyesi borçlu üretici sayısı; kasa açıkken kasa.js'in çözdüğü cariden gelir (ek).
 * gunsonu (T4a, Gün sonu): bugün kapanmadıysa "açık" yazılı sarı rozet; ek.gunsonu verilmezse alan yok.
 */
export function rozetSayilari(veri, ek) {
  const sayilar = { bekleyen: 0, teslim: 0, bitenler: 0 };
  if (ek) {
    sayilar.borclu = Number(ek.borclu || 0);
  }
  if (ek && ek.gunsonu !== undefined) {
    sayilar.gunsonu = ek.gunsonu ? "açık" : 0;
  }
  const bakimRozeti = ek && ek.bakim !== undefined ? ek.bakim : (veri && veri.ayar && veri.ayar.bakim_acik ? (Array.isArray(veri.ayar.bakim_uyari) ? veri.ayar.bakim_uyari.length : 0) : undefined);
  if (bakimRozeti !== undefined) {
    sayilar.bakim = bakimRozeti;
  }
  const depoRozeti = ek && ek.depo !== undefined ? ek.depo : (veri && veri.ayar && veri.ayar.stok_acik ? Number(veri.ayar.depo_uyari_sayisi || 0) : undefined);
  if (depoRozeti !== undefined) {
    sayilar.depo = depoRozeti;
  }
  const ambRozeti = ek && ek.ambalaj !== undefined ? ek.ambalaj : (veri && veri.ayar && veri.ayar.stok_acik ? Number(veri.ayar.ambalaj_uyari_sayisi || 0) : undefined);
  if (ambRozeti !== undefined) {
    sayilar.ambalaj = ambRozeti;
  }
  if (!veri) {
    return sayilar;
  }
  const sira = Array.isArray(veri.sira) ? veri.sira : [];
  sayilar.bekleyen = Number((veri.ozet && veri.ozet.bekleyen) || 0);
  sayilar.teslim = sira.filter(teslimBekliyor).length;
  sayilar.bitenler = sira.filter((s) => s.durum === "bitti" || s.durum === "iptal").length;
  if (veri.ayar && (veri.ayar.kantar_acik || (veri.ayar.kabul && veri.ayar.kabul.acik))) {
    const siraAcik = sira.filter((s) => s.durum !== "iptal" && s.brut_kg !== null && s.brut_kg !== undefined && (s.dara_kg === null || s.dara_kg === undefined)).length;
    sayilar.kantar = siraAcik + daraBekleyenKabuller(veri.kabuller).length;
  }
  return sayilar;
}

/** Yazı girilen bir alanda mıyız (kısayollar orada çalışmaz). */
export function yaziAlaniMi(hedef) {
  if (!hedef) {
    return false;
  }
  if (hedef.isContentEditable) {
    return true;
  }
  const etiket = String(hedef.tagName || "").toUpperCase();
  return etiket === "INPUT" || etiket === "TEXTAREA" || etiket === "SELECT";
}

/**
 * Klavye kısayolu: F2 → "yeni" (Yeni müşteri, yazı alanlarında da çalışır), Escape → "kapat",
 * "/" → "ara" (yazı alanı odaktayken null). Ctrl/Alt/Meta ile null.
 * olay: keydown olayı (ya da { key, target, ctrlKey, altKey, metaKey } taşıyan düz nesne).
 */
export function kisayolEylemi(olay) {
  if (!olay || olay.isComposing) {
    return null;
  }
  if (olay.ctrlKey || olay.altKey || olay.metaKey) {
    return null;
  }
  if (olay.key === "F2") {
    return "yeni";
  }
  if (olay.key === "Escape") {
    return "kapat";
  }
  if (yaziAlaniMi(olay.target)) {
    return null;
  }
  if (olay.key === "/") {
    return "ara";
  }
  return null;
}

/** "?gorunum=yeni|eski" adres seçimi; geçersizse null. */
export function adresGorunumu(arama) {
  let deger = null;
  try {
    deger = new URLSearchParams(String(arama || "")).get("gorunum");
  } catch {
    deger = null;
  }
  if (deger === "yeni" || deger === "eski") {
    return deger;
  }
  return null;
}

/**
 * Görünüm seçiminin T1 adından (zs_gorunum) yeni ada (zd_gorunum) bir kez aktarımı. Yeni adda değer varsa ona
 * dokunulmaz; eski ad her durumda silinir. Dönen: geçerli kayıtlı seçim ("yeni" | "eski" | null).
 * gorunum.js (modül değil, <head> içinde) aynı kuralı uygular; testler ikisini de sınar.
 */
export function gorunumAktar(depo) {
  if (!depo) {
    return null;
  }
  let yeniDeger = null;
  let eskiDeger = null;
  try {
    yeniDeger = depo.getItem(GORUNUM_ANAHTARI);
    eskiDeger = depo.getItem(ESKI_GORUNUM_ANAHTARI);
  } catch {
    return null;
  }
  try {
    if (yeniDeger === null && (eskiDeger === "yeni" || eskiDeger === "eski")) {
      depo.setItem(GORUNUM_ANAHTARI, eskiDeger);
      yeniDeger = eskiDeger;
    }
    if (eskiDeger !== null) {
      depo.removeItem(ESKI_GORUNUM_ANAHTARI);
    }
  } catch {
    // depolama yazılamıyorsa okunan değer bu açılış için geçerli
  }
  return yeniDeger === "yeni" || yeniDeger === "eski" ? yeniDeger : null;
}


/** YD40: yalnız ekrana ait gruplar. Ödeme kaynağı doğrulanmamışsa sayı da bilinmez. */
export const SIRA_FILTRELERI = ["Tümü", "Bekleyen", "İşleniyor", "Yağ bekleyen", "Ödeme bekleyen"];

export function siraGruplari(liste, rozetOku) {
  const gruplar = Object.fromEntries(SIRA_FILTRELERI.map(ad => [ad, []]));
  if (!rozetOku) {
    gruplar["Ödeme bekleyen"] = null;
  }
  for (const s of liste) {
    if (s.durum === "sirada" || s.durum === "isleniyor") {
      gruplar["Tümü"].push(s);
      gruplar[s.durum === "sirada" ? "Bekleyen" : "İşleniyor"].push(s);
    } else if (s.durum === "bitti" && !s.teslim) {
      if (!s.yag_kg) {
        gruplar["Yağ bekleyen"].push(s);
      }
      if (gruplar["Ödeme bekleyen"]) {
        const rozetler = rozetOku(s);
        if (!rozetler.length) {
          gruplar["Ödeme bekleyen"] = null;
        } else if (rozetler.includes("Ödenmedi") || rozetler.includes("Veresiye")) {
          gruplar["Ödeme bekleyen"].push(s);
        }
      }
    }
  }
  return gruplar;
}

export function grupRozeti(ogeler, sayilar, anahtarYok) {
  let toplam = 0;
  for (const o of ogeler) {
    if (o.rozet) {
      toplam += Number(sayilar[o.rozet]) || 0;
    }
    if (o.nokta === "anahtar" && anahtarYok) {
      toplam++;
    }
  }
  return toplam;
}
