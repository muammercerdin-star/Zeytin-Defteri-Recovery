// YD18 (D1) — "Yardım ve destek" panelinin saf durum kartı, genel özet ve teşhis paketi hesapları.
// DOM'a dokunmaz; tarayıcıda yardimPanel.js, Node'da tests/sira_web/yardim_panel.mjs sınar.
import { KATEGORI_VARSAYILAN_KOD, gecerliArizaKodu } from "./hataKodlari.js";
import { tarayiciKisa } from "./hataBildir.js";

export const EKRAN_SESSIZ_ESIK_MS = 30 * 60 * 1000;
export const KANTAR_SESSIZ_ESIK_MS = 3 * 60 * 1000;
export const TALEP_YOKLAMA_MS = 30 * 1000;

export const SORUN_KATEGORILERI = [
  { id: "kantar", etiket: "Kantar okumuyor", varsayilanKod: "K-102" },
  { id: "internet", etiket: "İnternet yok", varsayilanKod: "B-101" },
  { id: "yazici", etiket: "Yazıcı basmıyor", varsayilanKod: "Y-101" },
  { id: "ekran", etiket: "Ekran dondu", varsayilanKod: "E-103" },
  { id: "rakam", etiket: "Rakam yanlış görünüyor", varsayilanKod: "V-101" },
  { id: "diger", etiket: "Başka bir şey", varsayilanKod: "S-101" },
];

export const DURUM_ETIKETLERI = {
  otomatik_cevap: "Otomatik çözüm",
  insan_bekliyor: "İnsan bekliyor",
  cozuldu: "Çözüldü",
  kapandi: "Kapandı",
};

/** Türkiye saati "SS:DD". */
export function trSaat(ms) {
  if (!ms || !Number.isFinite(Number(ms))) {
    return "";
  }
  const t = new Date(Number(ms) + 3 * 60 * 60 * 1000);
  const s = String(t.getUTCHours()).padStart(2, "0");
  const dk = String(t.getUTCMinutes()).padStart(2, "0");
  return s + ":" + dk;
}

/** Geçen süreyi sade Türkçe yazar: "12 sn önce", "4 dk önce", "2 sa önce". */
export function gecenSureYazi(farkMs) {
  const f = Math.max(0, Number(farkMs) || 0);
  const sn = Math.floor(f / 1000);
  if (sn < 60) {
    return Math.max(1, sn) + " sn önce";
  }
  const dk = Math.floor(sn / 60);
  if (dk < 60) {
    return dk + " dk önce";
  }
  const sa = Math.floor(dk / 60);
  if (sa < 24) {
    return sa + " sa önce";
  }
  return Math.floor(sa / 24) + " gün önce";
}

/** Bugünkü /gun verisinden en son kantar tartımının zamanını (ms) bulur; yoksa null. */
export function sonTartimZamani(veri) {
  if (!veri || typeof veri !== "object") {
    return null;
  }
  let enSon = 0;
  for (const s of Array.isArray(veri.sira) ? veri.sira : []) {
    if (!s) {
      continue;
    }
    const kantarVar =
      (s.brut_kg !== null && s.brut_kg !== undefined) ||
      (s.dara_kg !== null && s.dara_kg !== undefined) ||
      Boolean(s.tartim_kaynak);
    if (!kantarVar) {
      continue;
    }
    const z = Number(s.olusturma || s.gelis || 0);
    if (z > enSon) {
      enSon = z;
    }
  }
  for (const k of Array.isArray(veri.kabuller) ? veri.kabuller : []) {
    if (!k) {
      continue;
    }
    const z = Number(k.kapanis || k.olusturma || 0);
    if (z > enSon) {
      enSon = z;
    }
  }
  return enSon > 0 ? enSon : null;
}

/**
 * 6 sistem durum kartını hesaplar. Her kartta renk dışında şekil (daire / kare / üçgen) ve yazı farkı vardır.
 * Sorunlu kartlar kendi arıza kodunu taşır (ör. K-102, E-101, B-102, M-101, L-101).
 */
export function sistemDurumKartlari({
  veri = null,
  surum = "",
  sonOkumaMs = 0,
  rttMs = null,
  bayat = false,
  kesinti = null,
  kuyrukSayisi = 0,
  kantarDurum = null,
  ekranlar = [],
  simdi = Date.now(),
} = {}) {
  const kartlar = [];
  const ayar = veri && veri.ayar ? veri.ayar : {};

  // 1) İnternet
  if (kesinti && kesinti.aktif && kesinti.kod) {
    kartlar.push({
      id: "internet",
      baslik: "İnternet",
      durum: "kritik",
      sekil: "ucgen",
      alt: "Sunucu geçici olarak kullanılamıyor · kayıtlar cihazda",
      kod: kesinti.kod,
      eylem: null,
    });
  } else if (bayat) {
    kartlar.push({
      id: "internet",
      baslik: "İnternet",
      durum: "uyari",
      sekil: "kare",
      alt: sonOkumaMs ? "Bağlantı yok · son " + trSaat(sonOkumaMs) : "Bağlantı yok",
      kod: "B-103",
      eylem: null,
    });
  } else if (sonOkumaMs > 0) {
    const rttYazi = Number.isFinite(Number(rttMs)) && Number(rttMs) >= 0
      ? " · " + (Number(rttMs) / 1000).toFixed(1).replace(".", ",") + " sn"
      : "";
    kartlar.push({
      id: "internet",
      baslik: "İnternet",
      durum: "tamam",
      sekil: "daire",
      alt: "Bağlı" + rttYazi,
      kod: null,
      eylem: null,
    });
  } else {
    kartlar.push({
      id: "internet",
      baslik: "İnternet",
      durum: "kapali",
      sekil: "daire",
      alt: "Denetleniyor…",
      kod: null,
      eylem: null,
    });
  }

  // 2) Program sürümü
  const webSurum = veri && typeof veri.web_surum === "string" ? veri.web_surum : "";
  if (webSurum && surum && webSurum !== surum) {
    kartlar.push({
      id: "program",
      baslik: "Program",
      durum: "uyari",
      sekil: "kare",
      alt: "Yeni sürüm var · Yenile",
      kod: "E-101",
      eylem: "yenile",
    });
  } else {
    kartlar.push({
      id: "program",
      baslik: "Program",
      durum: "tamam",
      sekil: "daire",
      alt: "Güncel sürüm" + (surum ? " · " + surum : ""),
      kod: null,
      eylem: null,
    });
  }

  // 3) Bekleyen kayıt (çevrimdışı kuyruk)
  const bekleyen = Number(kuyrukSayisi) || 0;
  if (bekleyen > 0) {
    kartlar.push({
      id: "kuyruk",
      baslik: "Bekleyen kayıt",
      durum: "uyari",
      sekil: "kare",
      alt: bekleyen + " kayıt gönderilmeyi bekliyor",
      kod: "B-102",
      eylem: null,
    });
  } else {
    kartlar.push({
      id: "kuyruk",
      baslik: "Bekleyen kayıt",
      durum: "tamam",
      sekil: "daire",
      alt: "Yok · hepsi gönderildi",
      kod: null,
      eylem: null,
    });
  }

  // 4) TV ve havuz/istasyon ekranları (ekran_surum son görülme)
  const sahaEkranlari = (Array.isArray(ekranlar) ? ekranlar : []).filter(
    (e) => e && (e.sayfa === "tv" || e.sayfa === "havuzcu" || e.sayfa === "istasyon")
  );
  if (sahaEkranlari.length === 0) {
    kartlar.push({
      id: "ekranlar",
      baslik: "TV ve havuz ekranları",
      durum: "kapali",
      sekil: "daire",
      alt: "Kayıt yok · ekran bekleniyor",
      kod: null,
      eylem: null,
    });
  } else {
    const enSon = sahaEkranlari.reduce((m, e) => Math.max(m, Number(e.son_zaman) || 0), 0);
    const fark = Math.max(0, Number(simdi) - enSon);
    if (fark > EKRAN_SESSIZ_ESIK_MS) {
      kartlar.push({
        id: "ekranlar",
        baslik: "TV ve havuz ekranları",
        durum: "uyari",
        sekil: "kare",
        alt: "Sessiz · " + gecenSureYazi(fark),
        kod: "E-102",
        eylem: null,
      });
    } else {
      kartlar.push({
        id: "ekranlar",
        baslik: "TV ve havuz ekranları",
        durum: "tamam",
        sekil: "daire",
        alt: "Açık · " + gecenSureYazi(fark),
        kod: null,
        eylem: null,
      });
    }
  }

  // 5) Kantar (bu cihaz bağlıysa bağlantı durumu; değilse bugünkü son tartım saati)
  const kantarModuluAcik = Boolean(ayar.kantar_acik || (ayar.kabul && ayar.kabul.acik));
  if (kantarDurum && (kantarDurum.bagli || kantarDurum.durum === "koptu")) {
    const koptu = kantarDurum.durum === "koptu";
    const sonVeriFark = kantarDurum.sonOkumaMs ? Number(simdi) - Number(kantarDurum.sonOkumaMs) : 0;
    const sessiz = !koptu && kantarDurum.sonOkumaMs > 0 && sonVeriFark > KANTAR_SESSIZ_ESIK_MS;
    if (koptu || sessiz) {
      kartlar.push({
        id: "kantar",
        baslik: "Kantar",
        durum: "uyari",
        sekil: "kare",
        alt: koptu ? "Bağlantı koptu · elle giriş açık" : "3 dk'dır veri yok · elle giriş açık",
        kod: "K-102",
        eylem: null,
      });
    } else {
      kartlar.push({
        id: "kantar",
        baslik: "Kantar",
        durum: "tamam",
        sekil: "daire",
        alt: Number(kantarDurum.kg) > 0 ? "Bağlı · " + kantarDurum.kg + " kg" : "Bağlı · canlı okuma",
        kod: null,
        eylem: null,
      });
    }
  } else if (!kantarModuluAcik) {
    kartlar.push({
      id: "kantar",
      baslik: "Kantar",
      durum: "kapali",
      sekil: "daire",
      alt: "Kapalı · elle giriş",
      kod: null,
      eylem: null,
    });
  } else {
    const sonTartim = sonTartimZamani(veri);
    if (sonTartim) {
      kartlar.push({
        id: "kantar",
        baslik: "Kantar",
        durum: "tamam",
        sekil: "daire",
        alt: "Son tartım " + trSaat(sonTartim),
        kod: null,
        eylem: null,
      });
    } else {
      kartlar.push({
        id: "kantar",
        baslik: "Kantar",
        durum: "kapali",
        sekil: "daire",
        alt: "Bugün tartım yok · elle giriş açık",
        kod: null,
        eylem: null,
      });
    }
  }

  // 6) SMS
  const sms = veri && veri.sms ? veri.sms : null;
  if (!sms || !sms.acik) {
    kartlar.push({
      id: "sms",
      baslik: "SMS",
      durum: "kapali",
      sekil: "daire",
      alt: "Kapalı",
      kod: null,
      eylem: null,
    });
  } else if (sms.durdu) {
    kartlar.push({
      id: "sms",
      baslik: "SMS",
      durum: "uyari",
      sekil: "kare",
      alt: "Durdu · gönderim bekliyor",
      kod: "M-101",
      eylem: null,
    });
  } else if (!sms.saglayici_hazir) {
    kartlar.push({
      id: "sms",
      baslik: "SMS",
      durum: "uyari",
      sekil: "kare",
      alt: "Açık · sağlayıcı hazır değil",
      kod: "M-102",
      eylem: null,
    });
  } else {
    const bek = Number(sms.bekleyen) || 0;
    kartlar.push({
      id: "sms",
      baslik: "SMS",
      durum: "tamam",
      sekil: "daire",
      alt: bek > 0 ? "Açık · " + bek + " bekliyor" : "Açık · hazır",
      kod: null,
      eylem: null,
    });
  }

  return kartlar;
}

/** Sol menü altındaki genel durum özeti: renk + şekil + metin ("Sistem izleniyor · 1 uyarı"). */
export function genelDurumOzeti(kartlar) {
  const liste = Array.isArray(kartlar) ? kartlar : [];
  let uyariSayisi = 0;
  let kritik = false;
  for (const k of liste) {
    if (k.durum === "kritik") {
      uyariSayisi += 1;
      kritik = true;
    } else if (k.durum === "uyari") {
      uyariSayisi += 1;
    }
  }
  if (uyariSayisi === 0) {
    return { durum: "tamam", sekil: "daire", uyariSayisi: 0, metin: "Sistem izleniyor · sorun yok" };
  }
  return {
    durum: kritik ? "kritik" : "uyari",
    sekil: kritik ? "ucgen" : "kare",
    uyariSayisi,
    metin: "Sistem izleniyor · " + uyariSayisi + " uyarı",
  };
}

/** Seçili kategori için en ilgili aktif arıza kodunu seçer (yoksa kategori varsayılanı). */
export function seciliArizaKodu(kategori, kartlar) {
  const harita = new Map((Array.isArray(kartlar) ? kartlar : []).map((k) => [k.id, k]));
  if (kategori === "internet") {
    const k = harita.get("internet");
    if (k && gecerliArizaKodu(k.kod)) {
      return k.kod;
    }
    const q = harita.get("kuyruk");
    if (q && gecerliArizaKodu(q.kod)) {
      return q.kod;
    }
  } else if (kategori === "kantar") {
    const k = harita.get("kantar");
    if (k && gecerliArizaKodu(k.kod)) {
      return k.kod;
    }
  } else if (kategori === "ekran") {
    const p = harita.get("program");
    if (p && gecerliArizaKodu(p.kod)) {
      return p.kod;
    }
    const e = harita.get("ekranlar");
    if (e && gecerliArizaKodu(e.kod)) {
      return e.kod;
    }
  }
  return KATEGORI_VARSAYILAN_KOD[kategori] || "S-101";
}

/**
 * Teşhis paketini yalnız izinli alanlarla kurar (sunucu ikinci kez beyaz listeler).
 * İsim, telefon, plaka, tutar, kullanıcı adı, kayıt içeriği YOKTUR.
 */
export function teshisPaketiKur({
  surum = "",
  sayfa = "panel",
  gorunum = "yeni",
  rol = "ofis",
  bayat = false,
  kesinti = null,
  kuyrukSayisi = 0,
  sonHatalar = [],
  ua = "",
} = {}) {
  const baglanti = kesinti && kesinti.aktif ? "kesinti" : bayat ? "bayat" : "bagli";
  const hatalar = (Array.isArray(sonHatalar) ? sonHatalar : []).slice(0, 10).map((h) => ({
    imza: String((h && h.imza) || "").slice(0, 64),
    kod: gecerliArizaKodu(h && h.kod) ? h.kod : "S-101",
    tur: (h && h.tur) || null,
    zaman: h && Number.isFinite(Number(h.zaman)) ? Math.floor(Number(h.zaman)) : null,
  }));
  return {
    surum: surum || null,
    sayfa: sayfa || "ofis",
    gorunum: gorunum || null,
    rol: rol || "ofis",
    baglanti,
    kuyruk_sayisi: Math.max(0, Math.floor(Number(kuyrukSayisi) || 0)),
    son_hatalar: hatalar,
    tarayici: tarayiciKisa(ua),
  };
}
