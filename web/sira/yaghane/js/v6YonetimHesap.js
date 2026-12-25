// YD7 — yeni panel düzeni (v6) "Yönetim": saf yardımcılar. DOM oluşturmaz; tarayıcıda v6Yonetim.js, v6Guvenlik.js ve
// v6Sistem.js, Node'da tests/sira_web/v6yonetim.mjs kullanır. Yeni iş kuralı yoktur: değerler /gun cevabından ve sayfada
// zaten olan bilgilerden gelir; verisi olmayan alan "—" olur. Metinler docs/yaghane-mimari.md
// (YD1 yönetim yetkisi, YD2 üretici telefonu, T11 SMS) ve AGENTS.md ile birebir tutarlı tutulur.
import { YOK } from "./v6ParaHesap.js";

export { YOK };

/** v6 menüsünde yeni adı olan öğeler (MENU dizisi değişmez; ad yalnız yeni görünümde ekrana yazılır). */
export const V6_MENU_ADLARI = { kullanim: "Sistem & Kullanım" };

/**
 * v6 menüsünde gösterilmeyen öğeler (sayfaları ve adresleri çalışmaya devam eder). Masraflar (karar M/a): #masraflar
 * sayfası aynen kalır, yönlendirilmez; Kasa'da "Masraflar" süzgeci seçiliyken "Dönemlik masraf dökümü →" bağlantısıyla açılır.
 */
export const V6_GIZLI_OGELER = ["kayitlar", "masraflar"];

/** Menüde gizli sayfa açıkken seçili görünen öğe: Masraflar sayfasında "Kasa". */
export const V6_MENU_ANA = { masraflar: "kasa" };

/** Sayfa açıkken menüde seçili görünecek v6 öğesi (yoksa null: panel.js'in seçimi aynen kalır). */
export function v6MenuAnaOgesi(sayfa) {
  return V6_MENU_ANA[sayfa] || null;
}

/** Dönemlik masraf dökümü bağlantısı (Kasa sayfası, "Masraflar" süzgeci seçiliyken). */
export const MASRAF_DOKUM = { href: "#masraflar", ad: "Dönemlik masraf dökümü →", filtre: "masraflar" };

/**
 * Kasa süzgeç düğmelerinden ([{ filtre, basili }]) döküm bağlantısı gösterilsin mi: yalnız "Masraflar" basılıyken.
 */
export function masrafDokumuGosterilsinMi(dugmeler) {
  return (dugmeler || []).some((d) => d.filtre === MASRAF_DOKUM.filtre && d.basili === true);
}

/**
 * Eski yer imleri: v6'da taşınan sayfanın adresi yeni yerine yönlenir.
 * "#kayitlar" → Raporlar sayfasının "Kayıtlar" sekmesi.
 */
export const V6_YONLENDIRMELER = { kayitlar: { sayfa: "rapor", sekme: "kayitlar" } };

/** Adres parçası (#kayitlar) yönlenecekse hedef, yoksa null. */
export function v6Yonlendirme(hash) {
  const ad = String(hash || "").replace(/^#/, "");
  const hedef = V6_YONLENDIRMELER[ad];
  if (!hedef) {
    return null;
  }
  return { sayfa: hedef.sayfa, sekme: hedef.sekme };
}

/** Sayfa başlığının v6'daki adı (yeni ad yoksa null: başlık panel.js'teki gibi kalır). */
export function v6SayfaAdi(sayfa) {
  return V6_MENU_ADLARI[sayfa] || null;
}

// ---------------------------------------------------------------- Ayarlar: aktif modüller

/**
 * Aktif modüller kartının satırları. Açma/kapama mevcut kartlarda yapılır; burada yalnız durum gösterilir.
 * kart: mevcut ayar kartının id'si (kaydırma hedefi) ya da null.
 */
export const V6_MODULLER = [
  {
    kod: "kasa",
    ad: "Kasa ve cari",
    alt: "Teslimde sıkım ücreti, kap ve ödeme sorulur; ödenmeyen kısım üreticinin carisine şifreli yazılır.",
    ayar: "kasa_acik",
    kart: "kasa-ayar-kart",
  },
  {
    kod: "kantar",
    ad: "Kantar",
    alt: "Brüt / ara / dara tartımı ve şifreli plaka.",
    ayar: "kantar_acik",
    kart: "kantar-ayar-kart",
  },
  {
    kod: "bakim",
    ad: "Makine ve bakım",
    alt: "Makine sayaçları hattın işleme süresinden artar; bakım ve arıza günlüğü.",
    ayar: "bakim_acik",
    kart: "bakim-ayar-kart",
  },
  {
    kod: "stok",
    ad: "Stok (yağ deposu, teneke ve bidon, pirina)",
    alt: "Kasa ve cari açıkken ve stok güncellemesi uygulanmışken kendiliğinden açılır.",
    ayar: "stok_acik",
    kart: null,
  },
];

/** Modül satırları: { kod, ad, alt, acik, durum, kart }. ayar yoksa hepsi kapalı görünür. */
export function modulSatirlari(ayar) {
  const a = ayar || {};
  return V6_MODULLER.map((m) => {
    const acik = Boolean(a[m.ayar]);
    return { kod: m.kod, ad: m.ad, alt: m.alt, acik, durum: acik ? "Açık" : "Kapalı", kart: m.kart };
  });
}

// ---------------------------------------------------------------- Fabrika anahtarı

/** Anahtar durumunun ekrandaki metni (ofis.js anahtarDurumu: "tamam" | "kurulmadi" | başka = bu bilgisayarda yok). */
export function anahtarDurumMetni(anahtarDurumu) {
  if (anahtarDurumu === "tamam") {
    return { tur: "tamam", metin: "İsim kilidi bu bilgisayarda açık" };
  }
  if (anahtarDurumu === "kurulmadi") {
    return { tur: "yok", metin: "Fabrika anahtarı henüz oluşturulmadı: isimler girilemez, sıra kodlarla çalışır." };
  }
  if (!anahtarDurumu) {
    return { tur: "bekle", metin: YOK };
  }
  return { tur: "uyari", metin: "Bu bilgisayarda fabrika anahtarı yok: isimler okunamaz. Parolayı yazarak yükleyin." };
}

/** Sunucudaki doğrulama kodu (11 karakter; anahtarı vermez) okunur biçimde: "abcd efgh ijk". Yoksa "—". */
export function parmakIziYaz(iz) {
  const t = String(iz || "").trim();
  if (!t) {
    return YOK;
  }
  const parcalar = [];
  for (let i = 0; i < t.length; i += 4) {
    parcalar.push(t.slice(i, i + 4));
  }
  return parcalar.join(" ");
}

/**
 * YD17.2: Fabrika anahtarı teknik ayrıntısı (parmak izi, sıfır bilgi şifreleme, AES-GCM).
 * Ofis rolünde hiç gösterilmez (null); patronda kapalı "Ayrıntı" kutusunda görünür.
 */
export function anahtarTeknikAyrinti(benPatron, iz) {
  if (benPatron !== true) {
    return null;
  }
  return {
    baslik: "Ayrıntı",
    aciklama: "Sıfır bilgi şifreleme (AES-GCM): bilgiler bu cihazda şifrelenir, sunucu okuyamaz; sunucuda yalnız doğrulama kodu (parmak izi) durur.",
    parmakIziEtiket: "Parmak izi (doğrulama kodu): ",
    parmakIzi: parmakIziYaz(iz),
  };
}

/** Fabrika anahtarıyla şifrelenenler (AGENTS.md "KVKK / sıfır bilgi" ve mimari YD2 ile aynı liste). */
export const SIFRELI_KAPSAM = [
  "Müşteri ve üretici adları",
  "Araç plakaları",
  "Tutar, kasa, cari, masraf ve fiyatlar",
  "Makbuz / fatura no ve notlar",
  "Onaylı üretici telefonu",
];

/** Kontrollü yenileme uyarısı: mevcut davranış (ofis.js anahtarOlustur(true)). Kayıtlar yeniden şifrelenmez. */
export const YENILEME_UYARISI = [
  "Anahtarı yenilemek yeni bir fabrika anahtarı oluşturur; mevcut şifreli kayıtlar yeni anahtarla yeniden şifrelenmez.",
  "Eski anahtarla yazılmış isimler ve kayıtlar bu bilgisayarda okunamaz olur.",
  "Havuzcu telefonuna ve öteki cihazlara yeni QR / parola yeniden aktarılmalıdır.",
  "\"Anahtarı yenile\" düğmesi iki adımlı onay ister.",
];

// ---------------------------------------------------------------- Kullanıcılar

/** Satırdaki rol yazısından ("patron", "ofis · sen", "havuzcu") rozet adı. */
export function rolRozeti(rolMetni) {
  const rol = String(rolMetni || "").split("·")[0].trim();
  if (rol === "patron") {
    return { rol: "patron", ad: "Patron" };
  }
  if (rol === "ofis") {
    return { rol: "ofis", ad: "Ofis" };
  }
  if (rol === "havuzcu") {
    return { rol: "havuzcu", ad: "Havuzcu" };
  }
  return { rol: "", ad: rol || YOK };
}

/**
 * Rol yetki matrisi (yalnız metin). YD1 kuralıyla birebir: yonetim_patron = 1 iken yönetim işleri yalnız patronda.
 * Her satır: { ad, rozet, maddeler: [{ var: true|false, metin }] }.
 */
export function yetkiMatrisi(yetki) {
  const y = yetki || {};
  const yalnizPatron = Boolean(y.goc) && Number(y.yonetim_patron) === 1;
  const yonetimMetni = "Yönetim işleri: kullanıcı ekleme/silme, başkasının şifresi, fabrika anahtarı, SMS ayarı, makine tanımı, kapasite/tarife, kap fiyatları ve modül açma-kapama";
  return [
    {
      rol: "patron",
      ad: "Patron",
      rozet: "Tam yetki",
      maddeler: [
        { var: true, metin: "Ofis panelinin tamamı ve telefonda patron kokpiti" },
        { var: true, metin: yonetimMetni },
        { var: true, metin: "\"Yönetim yetkisi\" ayarını yalnız patron değiştirir" },
      ],
    },
    {
      rol: "ofis",
      ad: "Ofis",
      rozet: yalnizPatron ? "Günlük iş" : "Günlük iş ve yönetim",
      maddeler: [
        { var: true, metin: "Sıra, yeni müşteri, teslim, tahsilat, cari, kasa, masraf, gün sonu, stok, kantar tartımı, bakım kaydı" },
        { var: true, metin: "Raporlar, okuma ve kendi şifresini değiştirme" },
        { var: !yalnizPatron, metin: yalnizPatron ? "Yönetim işleri yalnız patronda (Yönetim yetkisi: yalnız patron)" : "Yönetim işleri de açık (Yönetim yetkisi: ofis de yönetebilir)" },
      ],
    },
    {
      rol: "havuzcu",
      ad: "Havuzcu",
      rozet: "Saha",
      maddeler: [
        { var: true, metin: "Havuzcu ekranı: sıra listesi ve durum (sırada → işleniyor → bitti)" },
        { var: true, metin: "İnternet yokken yedek kodla yeni sıra" },
        { var: false, metin: "Ofis paneli, kasa, cari, raporlar ve ayarlar kapalı" },
      ],
    },
  ];
}

// ---------------------------------------------------------------- Sistem & Kullanım

/** Tahmin isabeti (ofis.js isabetMetni ile aynı kural): { deger, alt }. Ölçüm yoksa "—". */
export function isabetOzeti(isabet) {
  if (!isabet || !isabet.n) {
    return { deger: YOK, alt: "Henüz ölçülmedi (bir müşteri başlayınca ölçülür)" };
  }
  const deger = "±" + isabet.ort_mutlak_dk + " dk sapma";
  let alt = isabet.n + " işlemde ortalama";
  const yon = isabet.ort_isaretli_dk;
  if (yon >= 5) {
    alt += "; ortalama " + yon + " dk geç başladı";
  } else if (yon <= -5) {
    alt += "; ortalama " + Math.abs(yon) + " dk erken başladı";
  } else {
    alt += "; erken/geç farkı 5 dk'nın altında";
  }
  return { deger, alt };
}

/** Önbellek adlarından (caches.keys) sürüm: "zs-35". Yoksa "—". En büyük numara seçilir. */
export function surumBul(adlar) {
  let en = null;
  let enNo = -1;
  for (const ad of adlar || []) {
    const m = /^zs-(\d+)$/.exec(String(ad));
    if (!m) {
      continue;
    }
    const no = Number(m[1]);
    if (no > enNo) {
      enNo = no;
      en = String(ad);
    }
  }
  return en || YOK;
}

/** Bağlantı kartı: çevrimiçi durumu ve (saha modunda) kuyruk rozetinin metni. */
export function baglantiOzeti(cevrimici, sahaRozetMetni) {
  const deger = cevrimici ? "Çevrimiçi" : "Çevrimdışı";
  if (sahaRozetMetni) {
    return { deger, alt: "Saha kuyruğu: " + sahaRozetMetni };
  }
  return { deger, alt: "Büyük düğmeli ekran kapalı: çevrimdışı ofis kuyruğu yok" };
}

/**
 * Saklama takvimi: bugün geçerli kurallar (AGENTS.md "Şifreli röle istisnası", mimari T11 ve YD2). Ayrıntılı takvim
 * (YD4 tablosu) henüz yok.
 */
export const SAKLAMA_KURALLARI = [
  {
    ad: "Şifreli isimler",
    metin:
      "Fabrika anahtarıyla tarayıcıda çözülür; sunucuda teslimden 24 saat sonra, iptalde gelişten 24 saat sonra silinir. " +
      "Yağını almamış müşterinin adı en çok 7 gün (gelişten) durur.",
    sure: "Teslim + 24 saat · en çok 7 gün",
  },
  {
    ad: "Liste maskeleri ve sıra sayfası özeti",
    metin: "Maskeli ad ve elle giriş özeti sunucuda gelişten 24 saat sonra silinir.",
    sure: "24 saat",
  },
  {
    ad: "Sıra satırları",
    metin: "Kod, sıra no, kasa, kg, durum ve saatler; 90 gün sonra silinir.",
    sure: "90 gün",
  },
  {
    ad: "SMS için telefon numarası",
    metin: "Yalnız SMS açık fabrikada, fabrika anahtarıyla şifreli ve geçici; SMS gidince silinir, gönderilmeyen 24 saatte temizlenir.",
    sure: "SMS gidince",
  },
  {
    ad: "Onaylı üretici telefonu",
    metin: "Şifreli, silinene kadar; Telefonu sil ya da pasif üretici temizliği (90/180/365 gün) ile silinir.",
    sure: "Silinene kadar",
  },
];

/** Klavye kısayolları: yalnız kodda olanlar (panel-menu.js kisayolEylemi, sahaHesap.js adresSahaModu). */
export const KISAYOLLAR = [
  { tus: "F2", metin: "Yeni müşteri (yazı alanındayken de)" },
  { tus: "/", metin: "Aramaya git" },
  { tus: "Alt + Shift + 3", metin: "Canlı sıra (4 Kantar, 6 Teslim, 7 Üreticiler, 8 Veresiye)" },
  { tus: "Esc", metin: "Açık formu ya da paneli kapat" },
  { tus: "?saha=1", metin: "Adres ekiyle büyük düğmeli ekran; ?saha=0 kapatır" },
];
