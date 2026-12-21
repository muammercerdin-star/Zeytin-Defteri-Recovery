// YD18 (D4) — Telegram bildirimleri (Worker secret'ları: TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID).
// - Secret değerleri hiçbir dosyaya yazılmaz; ikisinden biri yoksa bildirim sessizce atlanır.
// - Mesajda YALNIZ: fabrika kısa adı, talep kodu, arıza kodu, kategori, saat, durum ve konsol bağlantısı.
//   Not metni, isim, telefon, plaka ve tutar ASLA bulunmaz.
// - Gönderim ctx.waitUntil ile yapılır; başarısız olursa yalnız hata_kaydi'na (S-102) düşer, kullanıcıyı bekletmez.
// - Fabrika başına saatte en çok 20 mesaj; 15 dk'da >=5 yeni hata imzasında aynı fabrika için saatte en çok 1 uyarı.
import { sha256 } from "./guvenlik.mjs";
import { sutunVar } from "./sema.mjs";
import { SAAT, saatDakika, yaghaneGunu } from "./zaman.mjs";

export const KONSOL_BAGLANTISI = "https://sira.zeytindefteri.tr/destek/";
export const FABRIKA_SAATLIK_SINIR = 20;
export const HATA_ARTISI_ARALIK_MS = SAAT;

const KATEGORI_ADLARI = {
  kantar: "Kantar okumuyor",
  internet: "İnternet yok",
  yazici: "Yazıcı basmıyor",
  ekran: "Ekran dondu",
  rakam: "Rakam yanlış görünüyor",
  kota: "Sunucu kotası",
  diger: "Başka bir şey",
};

const DURUM_ADLARI = {
  otomatik_cevap: "Otomatik çözüm",
  insan_bekliyor: "İnsan bekliyor",
  cozuldu: "Çözüldü",
  kapandi: "Kapandı",
};

const saatlikPencere = new Map();
const sonHataUyarisi = new Map();
const sonOzetUyarisi = new Map();
let ozelFetch = null;

/** Yalnız testler için sahte fetch enjekte eder (null = varsayılan globalThis.fetch). */
export function telegramFetchAyarla(fn) {
  ozelFetch = typeof fn === "function" ? fn : null;
}

/** Yalnız testler için saatlik hız sınırı belleklerini sıfırlar. */
export function telegramDurumSifirla() {
  saatlikPencere.clear();
  sonHataUyarisi.clear();
  sonOzetUyarisi.clear();
}

/** İki secret de tanımlı ve boş değil mi. Değerler okunup loglanmaz. */
export function telegramHazirMi(env) {
  if (!env || typeof env !== "object") {
    return false;
  }
  const token = typeof env.TELEGRAM_BOT_TOKEN === "string" ? env.TELEGRAM_BOT_TOKEN.trim() : "";
  const chatId = typeof env.TELEGRAM_CHAT_ID === "string" ? env.TELEGRAM_CHAT_ID.trim() : "";
  return token.length > 0 && chatId.length > 0;
}

function fabrikaSiniriKontrol(anahtar, simdi) {
  const k = String(anahtar || "sistem");
  const mevcut = (saatlikPencere.get(k) || []).filter((z) => simdi - z < SAAT);
  if (mevcut.length >= FABRIKA_SAATLIK_SINIR) {
    saatlikPencere.set(k, mevcut);
    return false;
  }
  mevcut.push(simdi);
  saatlikPencere.set(k, mevcut);
  return true;
}

function temizKisaAd(ham) {
  const s = String(ham || "sistem").replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 32);
  return s || "sistem";
}

function temizKod(ham, yedek) {
  const s = String(ham || "").trim();
  return /^[A-Z0-9-]{3,16}$/.test(s) ? s : yedek;
}

/**
 * Gönderilecek Telegram metnini katı beyaz listeyle üretir.
 * Not metni, isim, telefon, plaka ve tutar hiçbir dalda eklenmez.
 */
export function telegramMetniKur(olay) {
  const simdi = Number(olay && olay.simdi) || Date.now();
  const saat = saatDakika(simdi);
  const kisa = temizKisaAd(olay && olay.kisa_ad);

  if (olay.tur === "yeni_talep" || olay.tur === "acil_talep") {
    const t = olay.talep || {};
    const talepKod = temizKod(t.kod, "DT-0000");
    const arizaKod = temizKod(t.ariza_kodu, "S-101");
    const katAd = KATEGORI_ADLARI[t.kategori] || "Başka bir şey";
    const durumAd = DURUM_ADLARI[t.durum] || "Bekliyor";
    const baslik = olay.acil || olay.tur === "acil_talep"
      ? "ACİL · Destek talebi · " + kisa
      : "Yeni destek talebi · " + kisa;
    return [
      baslik,
      "Kod: " + talepKod + " · Arıza: " + arizaKod,
      "Kategori: " + katAd,
      "Saat: " + saat + " · Durum: " + durumAd,
      KONSOL_BAGLANTISI,
    ].join("\n");
  }

  if (olay.tur === "hata_artisi") {
    const arizaKod = temizKod(olay.ariza_kodu, "S-101");
    const sayi = Math.max(1, Math.floor(Number(olay.yeni_imza_sayisi) || 5));
    return [
      "Hata artışı · " + kisa,
      "Arıza: " + arizaKod + " · Son 15 dk: " + sayi + " yeni hata imzası",
      "Saat: " + saat + " · Durum: İzleniyor",
      KONSOL_BAGLANTISI,
    ].join("\n");
  }

  if (olay.tur === "kota_esik") {
    const esik = Number(olay.esik) === 90 ? 90 : 70;
    const metrikAd = olay.metrik && olay.metrik.etiket ? String(olay.metrik.etiket).slice(0, 32) : "Kota";
    const yuzde = olay.metrik && Number.isFinite(olay.metrik.oran) ? Math.round(olay.metrik.oran * 100) : esik;
    const baslik = esik >= 90 ? "ACİL · Cloudflare kota uyarısı (%90)" : "Cloudflare kota uyarısı (%70)";
    return [
      baslik,
      "Arıza: L-200 · " + metrikAd + " yaklaşık %" + yuzde,
      "Saat: " + saat + " · Durum: Yaklaşık ölçüm",
      KONSOL_BAGLANTISI,
    ].join("\n");
  }

  if (olay.tur === "d1_sinir") {
    const arizaKod = olay.kod === "L-202" ? "L-202" : "L-201";
    return [
      "ACİL · Cloudflare D1 kotası doldu",
      "Arıza: " + arizaKod,
      "Saat: " + saat + " · Durum: İş durdu",
      KONSOL_BAGLANTISI,
    ].join("\n");
  }

  if (olay.tur === "ozet_tutarsiz") {
    const arizaKod = temizKod(olay.ariza_kodu, "V-301");
    const izinli = new Set(["sira_gun_ozet", "tank_bakiye", "ambalaj_bakiye"]);
    const tablolar = Array.isArray(olay.tablolar)
      ? olay.tablolar.filter((t) => izinli.has(t)).join(", ")
      : "ozet";
    return [
      "Özet tutarsızlığı düzeltildi · " + kisa,
      "Arıza: " + arizaKod + " · Tablo: " + (tablolar || "ozet"),
      "Saat: " + saat + " · Durum: Otomatik düzeltildi",
      KONSOL_BAGLANTISI,
    ].join("\n");
  }

  return null;
}

async function telegramHatasiKaydet(db, yaghaneId, httpKod, simdi) {
  if (!db) {
    return;
  }
  const ham = db._hamDb || db;
  try {
    if (!(await sutunVar(ham, "hata_kaydi", "imza"))) {
      return;
    }
    const kodVar = await sutunVar(ham, "hata_kaydi", "ariza_kodu");
    const gun = yaghaneGunu(simdi, "00:00");
    const mesaj = "Telegram bildirimi gönderilemedi";
    const imza = await sha256("panel|api|" + mesaj + "|");
    const yId = Number(yaghaneId) > 0 ? Number(yaghaneId) : 0;
    const http = Number.isInteger(httpKod) && httpKod >= 0 && httpKod <= 599 ? httpKod : 0;
    if (kodVar) {
      await ham
        .prepare(
          "INSERT INTO hata_kaydi (yaghane_id, gun, imza, sayfa, gorunum, rol, tur, mesaj, yer, tarayici, surum, uc, http, ariza_kodu, sayi, ilk_zaman, son_zaman) " +
            "VALUES (?, ?, ?, 'panel', null, 'ofis', 'api', ?, null, null, null, '/api/telegram', ?, 'S-102', 1, ?, ?) " +
            "ON CONFLICT(yaghane_id, gun, imza) DO UPDATE SET sayi = sayi + 1, son_zaman = excluded.son_zaman"
        )
        .bind(yId, gun, imza, mesaj, http, simdi, simdi)
        .run();
    } else {
      await ham
        .prepare(
          "INSERT INTO hata_kaydi (yaghane_id, gun, imza, sayfa, gorunum, rol, tur, mesaj, yer, tarayici, surum, uc, http, sayi, ilk_zaman, son_zaman) " +
            "VALUES (?, ?, ?, 'panel', null, 'ofis', 'api', ?, null, null, null, '/api/telegram', ?, 1, ?, ?) " +
            "ON CONFLICT(yaghane_id, gun, imza) DO UPDATE SET sayi = sayi + 1, son_zaman = excluded.son_zaman"
        )
        .bind(yId, gun, imza, mesaj, http, simdi, simdi)
        .run();
    }
  } catch {
    // Hata kaydı yazılamazsa ana akış bozulmaz.
  }
}

/**
 * Telegram bildirimini gönderir. Secret yoksa sessizce atlar; hız sınırları ve hata kaydı korunur.
 */
export async function telegramBildir(olay) {
  const env = olay && olay.env ? olay.env : null;
  const simdi = Number(olay && olay.simdi) || Date.now();
  if (!telegramHazirMi(env)) {
    return { gonderildi: false, neden: "yapilandirilmadi" };
  }
  if (olay.tur === "hata_artisi") {
    const fKey = String(olay.yaghane_id || "0");
    const son = sonHataUyarisi.get(fKey) || 0;
    if (son > 0 && simdi - son < HATA_ARTISI_ARALIK_MS) {
      return { gonderildi: false, neden: "hata_artisi_sinir" };
    }
    sonHataUyarisi.set(fKey, simdi);
  }
  if (olay.tur === "ozet_tutarsiz") {
    const fKey = String(olay.yaghane_id || "0");
    const son = sonOzetUyarisi.get(fKey) || 0;
    if (son > 0 && simdi - son < HATA_ARTISI_ARALIK_MS) {
      return { gonderildi: false, neden: "ozet_tutarsiz_sinir" };
    }
    sonOzetUyarisi.set(fKey, simdi);
  }
  const kova = olay.yaghane_id ? "f:" + olay.yaghane_id : "sistem";
  if (!fabrikaSiniriKontrol(kova, simdi)) {
    return { gonderildi: false, neden: "saatlik_sinir" };
  }
  const metin = telegramMetniKur(olay);
  if (!metin) {
    return { gonderildi: false, neden: "gecersiz_olay" };
  }
  const token = env.TELEGRAM_BOT_TOKEN.trim();
  const chatId = env.TELEGRAM_CHAT_ID.trim();
  const url = "https://api.telegram.org/bot" + token + "/sendMessage";
  const fetchFn = ozelFetch || globalThis.fetch;
  if (typeof fetchFn !== "function") {
    return { gonderildi: false, neden: "fetch_yok" };
  }
  try {
    const res = await fetchFn(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: metin,
        disable_web_page_preview: true,
      }),
    });
    if (!res || !res.ok) {
      const durum = res ? Number(res.status) : 0;
      await telegramHatasiKaydet(env.DB, olay.yaghane_id, durum, simdi);
      return { gonderildi: false, neden: "http_" + durum };
    }
    return { gonderildi: true, metin };
  } catch {
    await telegramHatasiKaydet(env.DB, olay.yaghane_id, 0, simdi);
    return { gonderildi: false, neden: "ag_hatasi" };
  }
}
