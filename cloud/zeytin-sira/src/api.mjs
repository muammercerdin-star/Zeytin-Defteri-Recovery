import { getirilenOku, getiriSorgu, bidonGun, turler, turYaz } from "./bidon.mjs";
import { gocBidonVar } from "./sema.mjs";
// Yağhane sırası API'si. Kişisel veri: sunucu adı yalnız şifreli görür, telefonu hiç görmez.
// Hata cevapları sebebi ayrıntılandırmaz (bilinmeyen token ve yanlış kod aynı 404'ü alır).
import {
  BUL_PENCERE_MS,
  BUL_SINIRI,
  GIRIS_HATA_SINIRI,
  GIRIS_PENCERE_MS,
  PBKDF2_EN_COK,
  PBKDF2_VARSAYILAN,
  bulOzeti,
  b64u,
  cihazOturumuIptalMi,
  denemeleriSil,
  denemeSayisi,
  denemeYaz,
  esit,
  ipOzeti,
  kodBicimi,
  oturumAc,
  oturumBul,
  oturumCerezi,
  oturumKapat,
  oturumSilCerezi,
  rastgele,
  sifreDogru,
  sifreOzeti,
  tokenBicimi,
  yeniKod,
  yeniToken,
} from "./guvenlik.mjs";
import { bakimAyari, bakimAyariYaz, bakimGunYaniti, bakimIstegi, bakimOlayAdlariEkle } from "./bakim.mjs";
import {
  stokGunAlani, stokGunYaniti, stokHakTankAyariYaz, stokIstegi, stokOlayBilgisiEkle, teslimGeriAlStokSorgulari, teslimStokHazirla, teslimStokSonrasi,
} from "./stok.mjs";
import { mesajGovdesi, webPushGonder } from "./bildirim.mjs";
import { fcmAcikMi, fcmGonder } from "./fcm.mjs";
import { patronItele, randimanDenetle } from "./patron_bildirim.mjs";
import { gosterilenGun, gosterilenSaat, netBekliyor, onundekiler, tahminEt } from "./tahmin.mjs";
import { durakSutunu, gocCariVar, gocDolum2Var, gocDolumVar, gocDurakla2Var, gocDuzeltmeSebepVar, gocIz2Var, gocIzVar, gocKabulVar, gocKantarVar, gocKasaAcilisVar, gocKasaVar, gocOlayVar, gocPatronVar, gocSorguYukuHazir, gocStokVar, patronCihazVar, semaHazirla, sutunOnbellegiSifirla, sutunVar } from "./sema.mjs";
import {
  bidonYesilKurusOku,
  dolumAyari,
  dolumAyariYaz,
  dolumBilgisiEkle,
  dolumCevabindanFiyatSil,
  dolumDuzeltmeDenetle,
  dolumKaydet,
  turDolumOku,
  dolumOkuSatir,
  dolumOlayiYaz,
  dolumSil,
  dolumTankEsitle,
  yesilBidonLtOku,
} from "./dolum.mjs";
import { kantarAcikMi, kantarAyari, kantarAyariYaz, kantarBilgisiEkle, kantarCagir, kantarIstegi, kantarSatirKaydet, kantarSatiriEkle, kantarSonucEkle, kantarYeniMusteriHazirla, kokpitKantarEkle } from "./kantar.mjs";
import { adilKonumHesapla, kabulAcikMi, kabulAyari, kabulAyariYaz, kabulBilgisiEkle, kabulGunAlani, kabulIstegi, kabulRaporYerSatirlari, kabulSatiriEkle, kokpitKabulEkle, sezonRandimanOzeti } from "./kabul.mjs";
import { aracAyari, aracIstegi } from "./arac.mjs";
import { YEDEK_GECERLILIK_MS, cevrimdisiOku, paraZamani, yedekGecerliMi, yedekKalanHak, yedekSahibi } from "./cevrimdisi.mjs";
import { smsBekleyenIptal, smsGonderildiMi, smsGunAlani, smsHazirBilgisiEkle, smsIstegi, smsNetKesinlesti, smsSiraDegistiGuvenli } from "./sms.mjs";
import { baslatYeriOku, baslatYeriSil, istasyonAyari, istasyonAyariYaz, istasyonSutunlari } from "./istasyon.mjs";
import { gozGunAlani, gozIstegi } from "./goz.mjs";
// YD1: yönetim yetkisi (yaghane.yonetim_patron; goc-yetki.sql). Yeni davranış yetki.mjs içinde.
import { ayarYetkisiDenetle, yetkiDurumu, yonetimAyariYaz, yonetimGerekli } from "./yetki.mjs";
import { hataBildirimBagla, hataBildirimi } from "./hata.mjs";
import { sunucuHataKodu } from "./hataKodlari.mjs";
import { d1SinirYakala, kotaBildirimBagla, kotaBosaltPlanla, kotaDbSar, kotaIstekArtir, sayacBekleyen, sayacIstekArtir } from "./kota.mjs";
import { CARI_DUZELTME_GEREKLI_MESAJI, kiloFarkli, siraCariSatiriVar } from "./kiloCari.mjs";
import { DESTEK_ADI_LIKE, destekCikisKaydi, destekGovdeDenetle, destekGunAlani, destekIslemiKaydet, destekIslemleri, destekIstegi, destekIzniYaz, destekKapisi, destekKullanicisiMi, webSurum } from "./destek.mjs";
import { gocHavuzVar } from "./sema.mjs";
import { havuzGunu, havuzSonucu } from "./havuz.mjs";
import { etagEslesirMi, gunEtagHesapla, veriSurumArtir, veriSurumSorgusu } from "./surum.mjs";
import { gecmisGunOzetleriOku, sezonRandimanHesaplaBellek, siraGunOzetGuncelle } from "./ozet.mjs";
import { talepBildirimBagla, talepIstegi } from "./talep.mjs";
import { telegramBildir } from "./telegram.mjs";
import { GIZLI_KULLANICI_LIKE, anahtarIziDenetle, cihazGovdeDenetle, cihazGunAlani, cihazIstegi, cihazKapisi } from "./cihaz.mjs";
import {
  DUZELTME_SURESI_MESAJ,
  DUZELTME_SURESI_MS,
  UYARI_OLAY_KOSULU,
  UYARI_OLAY_KOSULU_YALIN,
  islemEtiketi,
  izAyari,
  izBilgisiEkle,
  izIstegi,
  izOlayiParaYaz,
  izOlayi2Yaz,
  ayarIziYaz,
  nobetKapisi,
  nobetYukle,
  olayEkleSorgusu,
  olayKimlik,
} from "./iz.mjs";
import { DAKIKA, GUN_MS, gecerliSaat, gunBasiMs, gunGeri, gunKaydirmaMs, gununBiteni, oncekiGun, saatDakika, sonrakiGun, utcGunu, yaghaneGunu } from "./zaman.mjs";

// YD18 (D4): Telegram bildirim kancaları (secret yoksa sessizce atlanır; kullanıcıyı bekletmez).
kotaBildirimBagla(telegramBildir);
talepBildirimBagla(telegramBildir);
hataBildirimBagla(telegramBildir);

const GOVDE_SINIRI = 4096;
const AKTIF = "('sirada', 'isleniyor')";
const TOKEN_OMRU_MS = GUN_MS;
// YD19 (E2): tek istekte en çok 20 (cihaz başına havuz sınırı da 20; cevrimdisi.mjs).
const YEDEK_EN_COK = 20;
const AD_DESENI = /^1\.[A-Za-z0-9_-]{24,150}$/;
const YER_DESENI = /^1\.[A-Za-z0-9_-]{24,150}$/;
// Sıra listesindeki maske ("Al* Özd**") liste anahtarıyla tarayıcıda şifrelenir; sunucu yalnız bu biçimi kabul eder.
// En kısa maske ("A*") 12+2+16 = 30 bayt → 40 karakter; en uzunu ~ 12+22+16 bayt → 67 karakter.
const MASKE_DESENI = /^1\.[A-Za-z0-9_-]{36,96}$/;
const OP_DESENI = /^[A-Za-z0-9_-]{8,40}$/;
const KULLANICI_DESENI = /^[a-z0-9._-]{3,40}$/;
const IZ_DESENI = /^[A-Za-z0-9_-]{11}$/;
const B64U_DESENI = /^[A-Za-z0-9_-]+={0,2}$/;
const BILDIRIM_PENCERE_MS = 10 * DAKIKA;
const BILDIRIM_SINIRI = 20;
const ENDPOINT_EN_COK = 1024;

export class Hata extends Error {
  constructor(durum, kod, mesaj, ek) {
    super(kod);
    this.durum = durum;
    this.kod = kod;
    this.mesaj = mesaj;
    this.ek = ek || {};
  }
}

export function json(body, durum = 200, basliklar = {}) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    ...basliklar,
  };
  return new Response(JSON.stringify(body), { status: durum, headers });
}

function hataCevabi(h) {
  return json({ hata: h.kod, kod: sunucuHataKodu(h.kod), mesaj: h.mesaj, ...h.ek }, h.durum);
}

async function govdeOku(request, sinir = GOVDE_SINIRI) {
  const tur = (request.headers.get("Content-Type") || "").toLowerCase();
  if (!tur.startsWith("application/json")) {
    throw new Hata(415, "GECERSIZ_ISTEK", "İstek biçimi geçersiz.");
  }
  const metin = await request.text();
  if (metin.length > sinir) {
    throw new Hata(413, "GECERSIZ_ISTEK", "İstek çok büyük.");
  }
  try {
    const veri = metin ? JSON.parse(metin) : {};
    if (!veri || typeof veri !== "object" || Array.isArray(veri)) {
      throw new Error("nesne");
    }
    return veri;
  } catch {
    throw new Hata(400, "GECERSIZ_ISTEK", "İstek okunamadı.");
  }
}

/** Tarayıcı isteği başka bir siteden gelmiş olamaz (SameSite=Strict çereze ek ikinci kilit). */
function kaynakDenetle(request, env) {
  if (request.method === "GET") {
    return;
  }
  const origin = request.headers.get("Origin");
  if (!origin) {
    return;
  }
  const izinli = new Set([new URL(request.url).origin]);
  if (env.SITE_ORIGIN) {
    izinli.add(env.SITE_ORIGIN);
  }
  if (!izinli.has(origin)) {
    throw new Hata(403, "YETKI_YOK", "Bu istek kabul edilmedi.");
  }
}

function gizliTuz(env) {
  const tuz = env.GIZLI_TUZ;
  if (typeof tuz !== "string" || tuz.length < 32) {
    throw new Hata(503, "YAPILANDIRILMADI", "Sunucu ayarı eksik (GIZLI_TUZ).");
  }
  return tuz;
}

function siteOrigin(env, request) {
  if (env.SITE_ORIGIN) {
    return env.SITE_ORIGIN;
  }
  return new URL(request.url).origin;
}

function tamSayi(deger, alt, ust) {
  const n = Number(deger);
  return Number.isInteger(n) && n >= alt && n <= ust ? n : null;
}

/** Yağ alanı (litre; adı tarihî olarak yag_kg) doldurulmuş mu (boş, null ya da hiç yoksa "yazılmadı" sayılır). */
function yagGeldi(deger) {
  if (deger === undefined || deger === null) {
    return false;
  }
  return String(deger).trim() !== "";
}

function sayi(deger, alt, ust) {
  const n = Number(deger);
  return Number.isFinite(n) && n >= alt && n <= ust ? n : null;
}

async function istekSay(env, ctx, simdi) {
  const is = sayacIstekArtir(env.DB, ctx, simdi);
  if (is && (!ctx || typeof ctx.waitUntil !== "function")) {
    await is;
  }
}

// ===================================================================== GİRİŞ

async function giris(request, env, simdi) {
  const veri = await govdeOku(request);
  const ad = String(veri.kullanici_adi || "").trim().toLowerCase();
  const sifre = String(veri.sifre || "");
  const ipKey = "i:" + (await ipOzeti(request, gizliTuz(env), simdi));
  const adKey = "k:" + ad;
  for (const anahtar of [adKey, ipKey]) {
    const d = await denemeSayisi(env.DB, anahtar, simdi, GIRIS_PENCERE_MS);
    if (d.n >= GIRIS_HATA_SINIRI) {
      const bekle = Math.max(1, Math.ceil((d.ilk + GIRIS_PENCERE_MS - simdi) / 1000));
      throw new Hata(429, "COK_DENEME", "Çok fazla hatalı deneme. Biraz bekle.", { bekle_sn: bekle });
    }
  }
  let kullanici = null;
  if (KULLANICI_DESENI.test(ad) && sifre.length >= 8 && sifre.length <= 200) {
    // patron sütunu (goc-patron.sql) yoksa 0 okunur: giriş göçsüz veritabanında da bugünkü gibi çalışır.
    const patronAlani = (await sutunVar(env.DB, "kullanici", "patron")) ? "patron" : "0 AS patron";
    kullanici = await env.DB.prepare("SELECT id, sifre_ozeti, rol, " + patronAlani + " FROM kullanici WHERE kullanici_adi = ?").bind(ad).first();
  }
  // Kullanıcı yoksa da özet hesaplanır: cevap süresinden kullanıcı adının varlığı anlaşılmasın.
  const kayit = kullanici ? kullanici.sifre_ozeti : "pbkdf2-sha256$" + PBKDF2_VARSAYILAN + "$AAAAAAAAAAAAAAAAAAAAAA$x";
  const dogru = await sifreDogru(sifre, kayit);
  if (!kullanici || !dogru) {
    await denemeYaz(env.DB, adKey, simdi);
    await denemeYaz(env.DB, ipKey, simdi);
    throw new Hata(401, "GIRIS", "Kullanıcı adı ya da şifre yanlış.");
  }
  await denemeleriSil(env.DB, adKey);
  const deger = await oturumAc(env.DB, kullanici.id, simdi);
  const ben = await env.DB.prepare(
    "SELECT y.ad, y.kisa_ad FROM kullanici k JOIN yaghane y ON y.id = k.yaghane_id WHERE k.id = ?"
  ).bind(kullanici.id).first();
  const patron = kullanici.rol === "ofis" && Number(kullanici.patron) === 1;
  const body = { rol: kullanici.rol, kullanici_adi: ad, yaghane: { ad: ben.ad, kisa_ad: ben.kisa_ad }, patron };
  return json(body, 200, { "Set-Cookie": oturumCerezi(deger, simdi) });
}

async function cikis(request, env, simdi) {
  const o = await oturumBul(env.DB, request, simdi).catch(() => null);
  if (o && o.cihaz_id) {
    throw new Hata(403, "CIHAZ_YASAK", "Bu cihaz çıkış yapamaz.");
  }
  if (!o && (await cihazOturumuIptalMi(env.DB, request, simdi).catch(() => false))) {
    throw new Hata(401, "CIHAZ_IPTAL", "Bu cihazın yetkisi iptal edildi.");
  }
  await destekCikisKaydi(env.DB, o, simdi);
  if (o && o.destek) {
    await veriSurumArtir(env.DB, o.yaghane_id);
  }
  await oturumKapat(env.DB, request);
  return new Response(null, { status: 204, headers: { "Set-Cookie": oturumSilCerezi(), "Cache-Control": "no-store" } });
}

async function oturumGerekli(request, env, simdi) {
  const o = await oturumBul(env.DB, request, simdi);
  if (!o) {
    if (await cihazOturumuIptalMi(env.DB, request, simdi)) {
      throw new Hata(401, "CIHAZ_IPTAL", "Bu cihazın yetkisi iptal edildi.");
    }
    throw new Hata(401, "OTURUM_YOK", "Önce giriş yap.");
  }
  // YD9: destek oturumu yalnız beyaz listedeki uçlara girer; ötekilerde iş çalışmadan 403.
  await destekKapisi(o, request, Hata, env.DB);
  // YD11: cihaz oturumu yalnız rolünün beyaz listesindeki uçlara girer; ötekilerde iş çalışmadan 403.
  cihazKapisi(o, request, Hata);
  // YD15: ortak cihazda aktif nöbeti yükler; ortak kantar/ofis cihazında nöbetsiz yazma 409 NOBET_GEREKLI alır.
  await nobetYukle(env.DB, o, simdi);
  nobetKapisi(o, request, Hata);
  return o;
}

function ofisGerekli(o) {
  if (o.rol !== "ofis") {
    throw new Hata(403, "YETKI_YOK", "Bu ayarı yalnız ofis değiştirebilir.");
  }
}

const GOC_PATRON = "Patron özellikleri için veritabanı güncellemesi (goc-patron.sql) henüz uygulanmadı.";
const GOC_OLAY = "Denetim olayları için veritabanı güncellemesi (goc-olay.sql) henüz uygulanmadı.";

/** goc-patron.sql yoksa 503 GOC_GEREKLI. */
async function gocPatronGerekli(db) {
  if (!(await gocPatronVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_PATRON);
  }
}

/** Yalnız patron (rol 'ofis' + patron işareti). Ofis ve havuzcu 403. */
function patronGerekli(o) {
  if (!o.patron) {
    throw new Hata(403, "YETKI_YOK", "Bu bölümü yalnız patron görebilir.");
  }
}

// ===================================================================== GÜN LİSTESİ

/** "YYYY-MM-DD" gününden n gün önceki gün (takvim hesabı, saat dilimsiz). */
function gunEksi(gun, n) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(gun || ""));
  if (!m) {
    return String(gun || "");
  }
  const t = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - n));
  return t.toISOString().slice(0, 10);
}

/** Panel listesi. token: fişteki QR (çiftçi linki) için; yalnız o fabrikanın oturumu açık çalışanına gider. */
const EK_KANTAR_ALANLARI = ["brut_kg", "ara_kg", "dara_kg", "plaka_sifreli", "tartim_kaynak"];
const EK_KABUL_ALANLARI = ["kabul_id", "kap_turu", "yer_sifreli", "bidon_adet", "bidon_lt"];
const EK_IZ_ALANLARI = ["olusturma", "olusturan_cihaz_id", "olusturan_personel_id", "duzeltme_no"];

/** "TV'de adı görünmesin" işareti (goc-ad-gizli.sql) var mı. */
function gocAdGizliVar(db) {
  return sutunVar(db, "sira", "ad_gizli");
}

async function gorunenSatirlar(db, o, gun, ekHarita = null) {
  const adGizli = await gocAdGizliVar(db);
  if (ekHarita) {
    ekHarita.adGizli = adGizli;
  }
  let alanlar =
    "id, gun, sira_no, konum, kod, token, ad_sifreli, kasa, kg, durum, gelis, baslama, bitis, yag_kg" +
    (await durakSutunu(db)) +
    ((await kapVarMi(db)) ? ", kap" : "") +
    (adGizli ? ", ad_gizli" : "") +
    (await sonucSutunlari(db, "")) +
    (await ureticiSutunu(db)) +
    (await istasyonSutunlari(db, ""));
  const ekler = [];
  if (ekHarita) {
    if (await gocHavuzVar(db)) {
      alanlar += ", dokuldu_ms, havuz_rev";
    }
    if (await gocKantarVar(db)) {
      ekler.push(...EK_KANTAR_ALANLARI);
    }
    if (await gocKabulVar(db)) {
      ekler.push(...EK_KABUL_ALANLARI);
    }
    if (await gocIzVar(db)) {
      ekler.push(...EK_IZ_ALANLARI);
    }
    if (ekler.length) {
      alanlar += ", " + ekler.join(", ");
    }
  }
  // Önceki günden devreden ve gün içinde biten (teslim edilmemiş) satır da listede kalır; yoksa gece yarısını /
  // gün başını geçen sıkım bitince ofisin Teslim ve tahsilat ekranından kayboluyordu. Pencere son 7 gün.
  const devirVar = await sutunVar(db, "sira", "teslim");
  const hazir = await gocSorguYukuHazir(db);
  const devirGun = devirVar ? gunEksi(gun, 7) : null;
  // YD19.3: o gün BİTEN satır (geliş günü önce olsa, teslim de edilmiş olsa) listede olur; yoksa teslim anında
  // "bugün işlenen" düşerdi. Yalnız [gün başı, ertesi gün başı) aralığında biten satırlar okunur (sira_durum_bitis).
  const bitisAlt = gunBasiMs(gun, o.gun_baslangic);
  const bitisUst = gunBasiMs(sonrakiGun(gun), o.gun_baslangic);
  const teslimAlt = gunBasiMs(gunEksi(gun, 3), o.gun_baslangic);
  const sorguKur = (secim) => {
    // YD18.1 (S2): hazır işareti varsa OR yerine UNION ile indeks kullanan parçalara böl (sira_gun, sira_durum, sira_teslim_bekleyen).
    if (hazir) {
      const kollar = [
        "SELECT " + secim + " FROM sira WHERE yaghane_id = ? AND gun = ?",
        "SELECT " + secim + " FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF,
      ];
      const bag = [o.yaghane_id, gun, o.yaghane_id];
      kollar.push(
        "SELECT " + secim + " FROM sira INDEXED BY sira_durum_bitis WHERE yaghane_id = ? AND durum = 'bitti' AND bitis >= ? AND bitis < ?"
      );
      bag.push(o.yaghane_id, bitisAlt, bitisUst);
      if (devirVar) {
        // YD38: önceki 3 günde bitip bugün TESLİM edilen satır da listede kalır (Bitenler, "Teslimi geri al").
        kollar.push(
          "SELECT " + secim + " FROM sira INDEXED BY sira_durum_bitis WHERE yaghane_id = ? AND durum = 'bitti' AND bitis >= ? AND bitis < ? AND teslim >= ? AND teslim < ?"
        );
        bag.push(o.yaghane_id, teslimAlt, bitisAlt, bitisAlt, bitisUst);
        kollar.push(
          "SELECT " + secim + " FROM sira INDEXED BY sira_teslim_bekleyen WHERE yaghane_id = ? AND durum = 'bitti' AND teslim IS NULL AND gun >= ?"
        );
        bag.push(o.yaghane_id, devirGun);
      }
      return { sql: kollar.join(" UNION "), bag };
    }
    const devir = devirVar ? " OR (durum = 'bitti' AND teslim IS NULL AND gun >= ?)" : "";
    const bag = [o.yaghane_id, gun, bitisAlt, bitisUst];
    let teslimBugun = "";
    if (devirVar) {
      bag.push(devirGun, teslimAlt, bitisAlt, bitisAlt, bitisUst);
      teslimBugun = " OR (durum = 'bitti' AND bitis >= ? AND bitis < ? AND teslim >= ? AND teslim < ?)";
    }
    const biten = " OR (durum = 'bitti' AND bitis >= ? AND bitis < ?)";
    return {
      sql: "SELECT " + secim + " FROM sira WHERE yaghane_id = ? AND (gun = ? OR durum IN " + AKTIF + biten + devir + teslimBugun + ")",
      bag,
    };
  };
  const ayir = (ham) => {
    if (!ekHarita || !ekler.length) {
      return ham;
    }
    const temiz = { ...ham };
    const ek = { id: ham.id };
    for (const a of ekler) {
      ek[a] = ham[a];
      delete temiz[a];
    }
    ekHarita.set(Number(ham.id), ek);
    return temiz;
  };
  // maske_var: panel, liste maskesi eksik aktif satırları tamamlasın diye (maskenin kendisi panele gitmez).
  // ad_maske sütunu (goc-liste.sql) yoksa eski sorguya düşülür.
  try {
    const q = sorguKur(alanlar + ", (ad_maske IS NOT NULL) AS maske_var");
    const r = await db.prepare(q.sql).bind(...q.bag).all();
    return (r.results || []).map((s) => ({ ...ayir(s), maske_var: Boolean(s.maske_var) }));
  } catch (e) {
    if (!/no such column|has no column/i.test(String(e && e.message))) {
      throw e;
    }
    const q = sorguKur(alanlar);
    const r = await db.prepare(q.sql).bind(...q.bag).all();
    return (r.results || []).map(ayir);
  }
}

function sirala(satirlar) {
  const sira = { isleniyor: 0, sirada: 1, bitti: 2, iptal: 3 };
  return satirlar.slice().sort((a, b) => {
    const fark = sira[a.durum] - sira[b.durum];
    if (fark !== 0) {
      return fark;
    }
    if (a.durum === "sirada") {
      return Number(a.konum) - Number(b.konum);
    }
    if (a.durum === "isleniyor") {
      return Number(a.baslama) - Number(b.baslama);
    }
    return Number(b.bitis || 0) - Number(a.bitis || 0);
  });
}

/**
 * Panelin (/gun) ve patron kokpitinin ortak gün hesabı: duraklama, tahmin, o günün işlenen kilosu ve yağı,
 * tahmini saatleriyle sıralı satırlar ve kuyruğun tahmini bitişi. Hesap tek yerde durur; iki uç kopyalamaz.
 */
async function gunHesabi(db, o, gun, satirlar, simdi, ySatir = null, tartim = null) {
  const duraklama = await duraklamaOku(db, o.yaghane_id, ySatir);
  const aktif = satirlar.some(s => s.durum === "isleniyor");
  const { bosalan, ...gozGun } = ySatir || aktif || satirlar.some(s => s.durum === "sirada") ? await gozGunAlani(db, o.yaghane_id, aktif, duraklama) : {};
  const t = tahminEt(satirlar, o.kapasite_kg_saat, simdi, gozGun.goz, bosalan, tartim);
  let islenenKg = 0;
  let yagKg = 0;
  // YD19.3: işlenen kilo ve yağ bitiş gününe yazılır (geliş gününe değil).
  for (const s of satirlar) {
    if (gununBiteni(s, gun, o.gun_baslangic)) {
      islenenKg += Number(s.kg);
      yagKg += Number(s.yag_kg || 0);
    }
  }
  const sira = sirala(satirlar).map((s) => {
    const tah = duraklama ? null : t.byId[s.id];
    let tahmini = null;
    if (tah && s.durum === "sirada") {
      tahmini = gosterilenGun(tah.baslangic, simdi);
    }
    if (tah?.bitis != null && s.durum === "isleniyor") {
      tahmini = gosterilenGun(tah.bitis, simdi);
    }
    if (t.byId[s.id]?.akis) {
      return { ...s, tahmini, ...t.byId[s.id].akis };
    }
    if (tah?.gozBitis) {
      return { ...s, tahmini, goz_bitis_ms: tah.gozBitis };
    }
    return { ...s, tahmini };
  });
  let biter = null;
  if (!duraklama && t.panelSonu != null && (t.bekleyen > 0 || aktif)) {
    biter = gosterilenGun(t.panelSonu, simdi);
  }
  return { gozGun, duraklama, t, islenenKg, yagKg, sira, biter };
}

/**
 * YD17.1 (K10b): /api/yaghane/gun tek oturum, tek sqlite_master şema taraması, tek SELECT * FROM yaghane,
 * tek zenginleştirilmiş sira sorgusu, arka plan ctx.waitUntil ve Promise.all ile paralel yürütülür.
 */
async function gunListesi(request, env, ctx, simdi) {
  const [, o] = await Promise.all([semaHazirla(env.DB), oturumGerekli(request, env, simdi)]);
  const gun = yaghaneGunu(simdi, o.gun_baslangic);
  const hazir = await gocSorguYukuHazir(env.DB);
  let etag = null;
  if (hazir) {
    const ws = await webSurum(env, siteOrigin(env, request), simdi);
    etag = gunEtagHesapla(o, gun, ws);
    const inm = request.headers.get("If-None-Match");
    if (!o.destek && etagEslesirMi(inm, etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control": "no-store",
          Vary: "Cookie",
          "X-Sunucu-Zaman": String(simdi),
        },
      });
    }
  }
  const ekHarita = new Map();
  const [ySatir, satirlar, sayac, isabet, sezonVeyaGecmis] = await Promise.all([
    env.DB.prepare("SELECT * FROM yaghane WHERE id = ?").bind(o.yaghane_id).first(),
    gorunenSatirlar(env.DB, o, gun, ekHarita),
    env.DB.prepare("SELECT n FROM sayac WHERE gun = ?").bind(utcGunu(simdi)).first(),
    isabetOzeti(env.DB, o.yaghane_id, gun),
    hazir
      ? gecmisGunOzetleriOku(env.DB, o.yaghane_id, gun, o.ozet_surum, simdi)
      : sezonRandimanOzeti(env.DB, o.yaghane_id, gun),
  ]);
  const sezonOzet = hazir ? sezonRandimanHesaplaBellek(sezonVeyaGecmis, gun, satirlar) : sezonVeyaGecmis;
  const h = await gunHesabi(env.DB, o, gun, satirlar, simdi, ySatir, ekHarita);
  const [kasaAyar, bidonYesilKurus] = await Promise.all([
    kasaAyari(env.DB, o.yaghane_id, ySatir),
    bidonYesilKurusOku(env.DB, o.yaghane_id, ySatir),
  ]);
  const [
    ,
    ,
    ,
    ,
    ,
    cihazGun,
    dolumAyar,
    sonucAyar,
    kantarAyar,
    kasaGunuAyar,
    istasyonAyar,
    kabulAyar,
    aracAyar,
    izAyar,
    yetki,
    kabulGun,
    smsGun,
    destekGun,
    bakimAyar,
    stokAyar,
  ] = await Promise.all([
    kantarBilgisiEkle(env.DB, h.sira, ekHarita),
    kabulBilgisiEkle(env.DB, h.sira, ekHarita),
    izBilgisiEkle(env.DB, h.sira, o, ekHarita),
    dolumBilgisiEkle(env.DB, h.sira, o.yaghane_id),
    smsHazirBilgisiEkle(env.DB, o.yaghane_id, h.sira, ySatir),
    cihazGunAlani(env.DB, o, request, simdi, ySatir),
    dolumAyari(env.DB, o.yaghane_id, kasaAyar, bidonYesilKurus, ySatir),
    sonucAyari(env.DB, o.yaghane_id, ySatir),
    kantarAyari(env.DB, o.yaghane_id, ySatir),
    kasaGunuAyari(env.DB, o, simdi),
    istasyonAyari(env.DB, o.yaghane_id, ySatir),
    kabulAyari(env.DB, o.yaghane_id, gun, ySatir, sezonOzet),
    aracAyari(env.DB),
    izAyari(env.DB),
    yetkiDurumu(env.DB, o, ySatir),
    kabulGunAlani(env.DB, o, gun, ySatir),
    smsGunAlani(env, o, satirlar, simdi, ySatir),
    destekGunAlani(env, o, request, simdi, ctx, siteOrigin(env, request), ySatir),
    bakimAyari(
      env.DB,
      o.yaghane_id,
      simdi,
      o.gun_baslangic,
      ySatir,
      hazir ? { gecmisOzet: sezonVeyaGecmis, bugunSatirlar: satirlar, ozetSurum: o.ozet_surum } : null
    ),
    stokGunAlani(env.DB, o.yaghane_id, kasaAyar.kasa_acik, ySatir, gun, o.gun_baslangic),
  ]);
  const govde = {
    gun,
    simdi,
    saat: saatDakika(simdi),
    ben: { kullanici_adi: o.kullanici_adi, rol: o.rol },
    yaghane: { ad: o.ad, kisa_ad: o.kisa_ad },
    ayar: {
      kapasite_kg_saat: o.kapasite_kg_saat,
      gun_baslangic: o.gun_baslangic,
      anahtar_izi: o.anahtar_izi,
      duraklama: h.duraklama,
      ...sonucAyar,
      ...kasaAyar,
      bidon_yesil_kurus: bidonYesilKurus,
      ...kantarAyar,
      kasa_gunu: kasaGunuAyar,
      istasyon: istasyonAyar,
      kabul: kabulAyar,
      arac: aracAyar,
      iz: izAyar,
      dolum: dolumAyar,
      ...bakimAyar,
      ...stokAyar,
      ...(ekHarita.adGizli ? { ad_gizli: true } : {}),
    },
    ozet: {
      bekleyen: h.t.bekleyen,
      bekleyen_kg: h.t.bekleyenKg,
      islenen_kg: h.islenenKg,
      yag_kg: h.yagKg,
      biter: h.biter,
      ...(h.gozGun.goz && !h.duraklama && (h.t.bekleyen || h.sira.some(s => s.durum === "isleniyor")) ? { kuyruk_sonu: gosterilenGun(h.t.kuyrukSonu, simdi) } : {}),
      sezon_randiman: sezonOzet.randiman,
      sezon_yagsiz: sezonOzet.yagsiz,
    },
    istek_bugun: Number(sayac?.n || 0) + sayacBekleyen(env.DB, simdi),
    isabet,
    sira: h.sira,
    yetki,
    ...kabulGun,
    ...smsGun,
    ...destekGun,
    ...cihazGun.ek,
    ...h.gozGun,
    // YD41: açık ekranlar başka ekranda kayıt yazıldığını bununla anlar (kasa, cari, depo arkada tazelenir).
    ...(hazir ? { veri_surum: Number(o.veri_surum) || 1 } : {}),
  };
  await bidonGun(env.DB,o,govde);
  if (o.cihaz_rol === "dolum") {
    dolumCevabindanFiyatSil(govde);
  }
  const basliklar = {};
  if (cihazGun.cerez) {
    basliklar["Set-Cookie"] = cihazGun.cerez;
  }
  if (etag) {
    basliklar.ETag = etag;
    basliklar.Vary = "Cookie";
    basliklar["X-Sunucu-Zaman"] = String(simdi);
  }
  return json(o.cihaz_rol === "havuz" ? havuzGunu(govde) : govde, 200, basliklar);
}

// ===================================================================== PATRON KOKPİTİ (yalnız patron)

/** Kokpit satırında gönderilen alanlar (beyaz liste). token, bul_*, ad_maske ve kişisel veri yoktur. */
export const KOKPIT_SATIR_ALANLARI = [
  "id", "sira_no", "kod", "durum", "kap", "kasa", "kg", "gelis", "baslama", "bitis", "tahmini",
  "yag_kg", "asit", "hak_yag", "ucret_kg", "teslim", "ad_sifreli",
];

function bosIse(deger) {
  return deger === undefined || deger === null;
}

/** Kokpit satırı: yalnız beyaz listedeki alanlar; göç yoksa olmayan alan null, kap boşsa "kasa". */
function kokpitSatiri(s) {
  const satir = {};
  for (const alan of KOKPIT_SATIR_ALANLARI) {
    satir[alan] = bosIse(s[alan]) ? null : s[alan];
  }
  satir.kap = s.kap || "kasa";
  kantarSatiriEkle(satir, s);
  kabulSatiriEkle(satir, s);
  return satir;
}

/** Patron ayarları (goc-patron.sql): hat eşiği (null = hat uyarısı kapalı, Faz 3), kantar ve kasa açık mı. */
async function patronAyari(db, yaghaneId) {
  const y = await db.prepare("SELECT hat_esik_dk, kantar_acik, kasa_acik FROM yaghane WHERE id = ?").bind(yaghaneId).first();
  return {
    hat_esik_dk: y && !bosIse(y.hat_esik_dk) ? Number(y.hat_esik_dk) : null,
    kantar_acik: Boolean(y && Number(y.kantar_acik) === 1),
    kasa_acik: Boolean(y && Number(y.kasa_acik) === 1),
  };
}

/** Kokpit özeti: sayılar isimsizdir. Randıman = yağı yazılmış satırların kilosu ÷ çıkan yağ (2 ondalık). */
function kokpitOzeti(h, satirlar, gun, teslimVar, gunBaslangic) {
  const oz = {
    sirada_sayi: 0,
    sirada_kg: 0,
    isleniyor_sayi: 0,
    bitti_sayi: 0,
    teslim_bekleyen_sayi: teslimVar ? 0 : null,
  };
  let yagliKg = 0;
  let hakToplam = 0;
  let ucretToplam = 0;
  for (const s of satirlar) {
    if (s.durum === "sirada") {
      oz.sirada_sayi++;
      oz.sirada_kg += Number(s.kg);
    }
    if (s.durum === "isleniyor") {
      oz.isleniyor_sayi++;
    }
    if (!gununBiteni(s, gun, gunBaslangic)) {
      continue;
    }
    oz.bitti_sayi++;
    const yagVar = !bosIse(s.yag_kg) && Number(s.yag_kg) > 0;
    if (yagVar) {
      yagliKg += Number(s.kg);
    }
    hakToplam += Number(s.hak_yag || 0);
    if (!bosIse(s.ucret_kg)) {
      ucretToplam += Number(s.kg) * Number(s.ucret_kg);
    }
    if (teslimVar && yagVar && !s.teslim) {
      oz.teslim_bekleyen_sayi++;
    }
  }
  const randiman = h.yagKg > 0 ? yuvarla2(yagliKg / h.yagKg) : null;
  return {
    islenen_kg: h.islenenKg,
    cikan_yag: yuvarla2(h.yagKg),
    randiman,
    sirada_sayi: oz.sirada_sayi,
    sirada_kg: oz.sirada_kg,
    isleniyor_sayi: oz.isleniyor_sayi,
    bitti_sayi: oz.bitti_sayi,
    teslim_bekleyen_sayi: oz.teslim_bekleyen_sayi,
    biter: h.biter,
    hak_yag_toplam: yuvarla2(hakToplam),
    beklenen_ucret_toplam: yuvarla2(ucretToplam),
  };
}

/** Patronun okunmamış olay sayısı ve son olay kimliği; goc-olay yoksa ikisi de 0. */
async function olayDurumu(db, o) {
  if (!(await gocOlayVar(db))) {
    return { okunmamis: 0, son_id: 0 };
  }
  const k = await db.prepare("SELECT olay_son_okunan FROM kullanici WHERE id = ?").bind(o.kullanici_id).first();
  const okunan = Number(k && k.olay_son_okunan) || 0;
  const kosul = (await gocIzVar(db)) ? " AND " + UYARI_OLAY_KOSULU_YALIN : "";
  const r = await db.prepare(
    "SELECT COALESCE(MAX(id), 0) AS son, COALESCE(SUM(CASE WHEN id > ? THEN 1 ELSE 0 END), 0) AS n FROM olay WHERE yaghane_id = ?" + kosul
  ).bind(okunan, o.yaghane_id).first();
  return { okunmamis: Number(r && r.n) || 0, son_id: Number(r && r.son) || 0 };
}

// ===================================================================== DENETİM OLAYLARI (sunucu yazar, patron okur)

const OLAY_LIMIT_VARSAYILAN = 50;
const OLAY_LIMIT_EN_COK = 200;

/**
 * Olay yazımını ve asıl yazımı aynı D1 batch'inde (tek işlem) çalıştırır: biri yazılıp öteki yazılmamış olamaz.
 * Olay sorguları asıl yazımdan ÖNCE ve onunla aynı koşulla çalışır; böylece asıl yazım uygulanmazsa olay da yazılmaz.
 * goc-olay.sql yoksa olay sorguları batch'e hiç eklenmez; asıl işlem bugünkü gibi çalışır. Asıl yazımın sonucu döner.
 */
async function olayliYaz(db, olaylar, asil) {
  const sorgular = [];
  if (await gocOlayVar(db)) {
    sorgular.push(...olaylar);
  }
  sorgular.push(asil);
  const sonuclar = await db.batch(sorgular);
  return sonuclar[sonuclar.length - 1];
}

async function gocOlayGerekli(db) {
  if (!(await gocOlayVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_OLAY);
  }
}

/** Olay uçlarının ortak kapısı: oturum, goc-patron, patron, goc-olay. */
async function olayOturumu(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  await gocPatronGerekli(env.DB);
  patronGerekli(o);
  await gocOlayGerekli(env.DB);
  return o;
}

/** Sorgu parametresi: yoksa varsayılan; tam sayı ve aralıkta değilse 400. */
function sorguSayisi(url, ad, varsayilan, alt, ust) {
  const ham = url.searchParams.get(ad);
  if (ham === null || ham === "") {
    return varsayilan;
  }
  const n = /^[0-9]{1,15}$/.test(ham) ? tamSayi(ham, alt, ust) : null;
  if (n === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", ad + " " + alt + " ile " + ust + " arasında bir tam sayı olmalı.");
  }
  return n;
}

/**
 * GET /api/yaghane/olaylar?sonra=<id>&limit=<1..200>: yalnız patron. Kimliği "sonra"dan büyük olaylar, eskiden yeniye.
 * Her olayda yalnız kod, sayılar, sıra no ve işlemi yapan kullanıcı adı vardır; isim, telefon, tutar yoktur.
 */
async function olaylar(request, env, simdi) {
  const o = await olayOturumu(request, env, simdi);
  const url = new URL(request.url);
  const sonra = sorguSayisi(url, "sonra", 0, 0, Number.MAX_SAFE_INTEGER);
  const limit = sorguSayisi(url, "limit", OLAY_LIMIT_VARSAYILAN, 1, OLAY_LIMIT_EN_COK);
  const izVar = await gocIzVar(env.DB);
  const cihazSelect = izVar ? ", c.ad AS cihaz_ad" : "";
  const cihazJoin = izVar ? "LEFT JOIN cihaz c ON c.id = ol.cihaz_id AND c.yaghane_id = ol.yaghane_id " : "";
  const uyariKosul = izVar ? " AND " + UYARI_OLAY_KOSULU : "";
  const sql =
    "SELECT ol.id, ol.zaman, ol.kod, ol.sira_id, s.sira_no, s.ad_sifreli, ol.eski, ol.yeni, k.kullanici_adi" +
    cihazSelect +
    " " +
    "FROM olay ol " +
    "LEFT JOIN sira s ON s.id = ol.sira_id AND s.yaghane_id = ol.yaghane_id " +
    "LEFT JOIN kullanici k ON k.id = ol.kullanici_id AND k.yaghane_id = ol.yaghane_id " +
    cihazJoin +
    "WHERE ol.yaghane_id = ? AND ol.id > ?" +
    uyariKosul +
    " ORDER BY ol.id LIMIT ?";
  const r = await env.DB.prepare(sql).bind(o.yaghane_id, sonra, limit).all();
  const liste = (r.results || []).map((x) => {
    let kullaniciAdi = null;
    if (destekKullanicisiMi(x.kullanici_adi)) {
      kullaniciAdi = "Destek";
    } else if (izVar && x.cihaz_ad) {
      kullaniciAdi = x.cihaz_ad;
    } else if (x.kullanici_adi && !String(x.kullanici_adi).startsWith("~")) {
      kullaniciAdi = x.kullanici_adi;
    }
    return {
      id: x.id,
      zaman: x.zaman,
      kod: x.kod,
      sira_id: bosIse(x.sira_id) ? null : x.sira_id,
      sira_no: bosIse(x.sira_no) ? null : x.sira_no,
      // Sıranın adı fabrika anahtarıyla şifreli gelir; sunucu okuyamaz, patron telefonu çözer. Olay tablosuna yazılmaz.
      ad_sifreli: x.ad_sifreli || null,
      eski: bosIse(x.eski) ? null : x.eski,
      yeni: bosIse(x.yeni) ? null : x.yeni,
      kullanici_adi: kullaniciAdi,
    };
  });
  const durum = await olayDurumu(env.DB, o);
  await bakimOlayAdlariEkle(env.DB, o, liste);
  await stokOlayBilgisiEkle(env.DB, o, liste);
  return json({ olaylar: liste, okunmamis: durum.okunmamis });
}

/** POST /api/yaghane/olaylar/okundu {son_id}: yalnız patron. Okunan sınır yalnız ileri gider. */
async function olaylarOkundu(request, env, simdi) {
  const o = await olayOturumu(request, env, simdi);
  const veri = await govdeOku(request);
  const sonId = tamSayi(veri.son_id, 0, Number.MAX_SAFE_INTEGER);
  if (sonId === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "son_id 0 ya da daha büyük bir tam sayı olmalı.");
  }
  await env.DB.prepare("UPDATE kullanici SET olay_son_okunan = MAX(olay_son_okunan, ?) WHERE id = ? AND yaghane_id = ?")
    .bind(sonId, o.kullanici_id, o.yaghane_id)
    .run();
  const durum = await olayDurumu(env.DB, o);
  return json({ okunmamis: durum.okunmamis });
}

/**
 * GET /api/yaghane/kokpit?gun=YYYY-MM-DD (gun yoksa bugün). Yalnız patron. Panelle aynı hesap (gunHesabi).
 * Bugün için aktif (önceki günden kalan) satırlar da gelir; başka bir gün için yalnız o günün satırları.
 * Ad şifreli kalır (ad_sifreli); telefon cihazda fabrika anahtarıyla çözer.
 */
async function kokpit(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  await gocPatronGerekli(env.DB);
  patronGerekli(o);
  const bugun = yaghaneGunu(simdi, o.gun_baslangic);
  const gun = new URL(request.url).searchParams.get("gun") || bugun;
  if (!GUN_DESENI.test(gun) || Number.isNaN(Date.parse(gun + "T00:00:00Z"))) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Gün YYYY-AA-GG biçiminde olmalı.");
  }
  let satirlar = await gorunenSatirlar(env.DB, o, gun);
  if (gun !== bugun) {
    // Geçmiş gün: o gün gelenler ve (YD19.3) o gün bitenler.
    satirlar = satirlar.filter((s) => s.gun === gun || gununBiteni(s, gun, o.gun_baslangic));
  }
  await kantarBilgisiEkle(env.DB, satirlar);
  const h = await gunHesabi(env.DB, o, gun, satirlar, simdi);
  const teslimVar = await sutunVar(env.DB, "sira", "teslim");
  const sonuc = await sonucAyari(env.DB, o.yaghane_id);
  const patron = await patronAyari(env.DB, o.yaghane_id);
  await kokpitKantarEkle(env.DB, patron.kantar_acik, h.sira);
  await kokpitKabulEkle(env.DB, o.yaghane_id, h.sira);
  return json({
    yaghane: { ad: o.ad, kisa_ad: o.kisa_ad },
    gun,
    saat: saatDakika(simdi),
    simdi,
    ayar: {
      kapasite_kg_saat: o.kapasite_kg_saat,
      gun_baslangic: o.gun_baslangic,
      yag_birimi: sonuc.yag_birimi,
      hak_orani: sonuc.hak_orani,
      ucret_kg: sonuc.ucret_kg,
      hat_esik_dk: patron.hat_esik_dk,
      kantar_acik: patron.kantar_acik,
      kasa_acik: patron.kasa_acik,
      anahtar_izi: o.anahtar_izi,
      duraklama: h.duraklama,
    },
    ozet: kokpitOzeti(h, satirlar, gun, teslimVar, o.gun_baslangic),
    sira: h.sira.map(kokpitSatiri),
    olay: await olayDurumu(env.DB, o),
    bildirim: await bildirimDurumu(env.DB, o),
  });
}

// ===================================================================== PATRON BİLDİRİMİ (Faz 3, yalnız patron)

/** Bir patron kullanıcısının en çok kayıtlı cihaz sayısı; fazlası en eski kayıttan silinir. */
export const PATRON_CIHAZ_EN_COK = 5;
/** Hat durma eşiği aralığı (dakika); null = hat uyarısı kapalı. goc-patron.sql CHECK ile aynı. */
export const HAT_ESIK_EN_AZ = 15;
export const HAT_ESIK_EN_COK = 600;
const GOC_PATRON_CIHAZ = "Patron bildirimi için veritabanı güncellemesi (goc-patron.sql) henüz uygulanmadı.";

/**
 * Kokpitteki "bildirim" alanı: bu patron kullanıcısının kayıtlı cihazı var mı ve en son kaydedilen cihazın gece
 * ayarı (yoksa null). Kayıt kullanıcı başınadır; telefon kendi kaydını girişte ve kokpit açılışında yeniler.
 */
async function bildirimDurumu(db, o) {
  if (!(await patronCihazVar(db))) {
    return { cihaz_kayitli: false, gece: null };
  }
  const r = await db.prepare(
    "SELECT gece FROM patron_cihaz WHERE kullanici_id = ? ORDER BY olusturma DESC, rowid DESC LIMIT 1"
  ).bind(o.kullanici_id).first();
  if (!r) {
    return { cihaz_kayitli: false, gece: null };
  }
  return { cihaz_kayitli: true, gece: Number(r.gece) === 1 ? 1 : 0 };
}

/** Patron bildirim uçlarının ortak kapısı: oturum, goc-patron (patron_cihaz dahil), patron. */
async function patronBildirimOturumu(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  await gocPatronGerekli(env.DB);
  if (!(await patronCihazVar(env.DB))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_PATRON_CIHAZ);
  }
  patronGerekli(o);
  return o;
}

/** gece alanı: 0/1 ya da true/false; yoksa 1 (tablo varsayılanı). Başka değer null (400). */
function geceOku(deger) {
  if (deger === undefined) {
    return 1;
  }
  if (deger === 1 || deger === true) {
    return 1;
  }
  if (deger === 0 || deger === false) {
    return 0;
  }
  return null;
}

/**
 * POST /api/yaghane/patron/cihaz {fcm, gece:0|1}: patron telefonunun FCM kaydı. (kullanici_id, fcm) varsa gece ve
 * olusturma güncellenir. Aynı jeton başka kullanıcıya kayıtlıysa o kayıt silinir (telefon bir hesaba bağlıdır).
 * Kullanıcı başına en çok 5 cihaz; fazlası en eskiden silinir. FCM kapalıysa 503 FCM_KAPALI.
 */
async function patronCihazKaydet(request, env, simdi) {
  const o = await patronBildirimOturumu(request, env, simdi);
  if (!fcmAcikMi(env)) {
    throw new Hata(503, "FCM_KAPALI", "Anlık bildirim şu an kapalı.");
  }
  const veri = await govdeOku(request);
  const fcm = String(veri.fcm || "");
  if (!fcmTokenBicimi(fcm)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Bildirim bilgisi geçersiz.");
  }
  const gece = geceOku(veri.gece);
  if (gece === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "gece 0 ya da 1 olmalı.");
  }
  const fazlasiniSil =
    "DELETE FROM patron_cihaz WHERE kullanici_id = ? AND rowid NOT IN " +
    "(SELECT rowid FROM patron_cihaz WHERE kullanici_id = ? ORDER BY olusturma DESC, rowid DESC LIMIT ?)";
  await env.DB.batch([
    env.DB.prepare("DELETE FROM patron_cihaz WHERE fcm = ? AND kullanici_id != ?").bind(fcm, o.kullanici_id),
    env.DB.prepare(
      "INSERT INTO patron_cihaz (kullanici_id, fcm, gece, olusturma) VALUES (?, ?, ?, ?) " +
        "ON CONFLICT(kullanici_id, fcm) DO UPDATE SET gece = excluded.gece, olusturma = excluded.olusturma"
    ).bind(o.kullanici_id, fcm, gece, simdi),
    env.DB.prepare(fazlasiniSil).bind(o.kullanici_id, o.kullanici_id, PATRON_CIHAZ_EN_COK),
  ]);
  return json({ ok: true, bildirim: { cihaz_kayitli: true, gece } });
}

/** DELETE /api/yaghane/patron/cihaz {fcm}: bu kullanıcının o cihaz kaydını siler (yoksa da 200). */
async function patronCihazSil(request, env, simdi) {
  const o = await patronBildirimOturumu(request, env, simdi);
  const veri = await govdeOku(request);
  const fcm = String(veri.fcm || "");
  if (!fcmTokenBicimi(fcm)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Bildirim bilgisi geçersiz.");
  }
  await env.DB.prepare("DELETE FROM patron_cihaz WHERE kullanici_id = ? AND fcm = ?").bind(o.kullanici_id, fcm).run();
  return json({ ok: true, bildirim: await bildirimDurumu(env.DB, o) });
}

/** POST /api/yaghane/patron/ayar {hat_esik_dk: null | 15..600}: yalnız patron. null = hat uyarısı kapalı. */
async function patronAyarDegistir(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  await gocPatronGerekli(env.DB);
  patronGerekli(o);
  const veri = await govdeOku(request);
  if (!("hat_esik_dk" in veri)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "hat_esik_dk gerekli (null ya da " + HAT_ESIK_EN_AZ + "–" + HAT_ESIK_EN_COK + ").");
  }
  let esik = null;
  if (veri.hat_esik_dk !== null) {
    esik = typeof veri.hat_esik_dk === "number" ? tamSayi(veri.hat_esik_dk, HAT_ESIK_EN_AZ, HAT_ESIK_EN_COK) : null;
    if (esik === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "hat_esik_dk null ya da " + HAT_ESIK_EN_AZ + "–" + HAT_ESIK_EN_COK + " dakika olmalı.");
    }
  }
  await env.DB.prepare("UPDATE yaghane SET hat_esik_dk = ? WHERE id = ?").bind(esik, o.yaghane_id).run();
  return json({ ayar: { hat_esik_dk: esik } });
}

/** Olay yazıldıktan SONRA patronu iter; cevabı bloklamaz (waitUntil), hatası yutulur. */
function patronIteleGuvenli(env, ctx, yaghaneId, simdi, kod) {
  const is = patronItele(env, yaghaneId, simdi, kod).catch(() => 0);
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(is);
  }
}

// ===================================================================== İŞLEMLER (çevrimdışı kuyruk: op_id ile tek sefer)

async function havuzSifirla(db) {
  return await gocHavuzVar(db) ? ", dokuldu_ms=NULL, havuz_rev=havuz_rev+1" : "";
}

async function havuzIsareti(request, env, simdi, id, geri) {
  const o = await oturumGerekli(request, env, simdi);
  if (o.destek || (o.cihaz_rol && !["ofis", "havuz"].includes(o.cihaz_rol))) {
    throw new Hata(403, "YETKI_YOK", "Bu işlem havuz ve ofise açık.");
  }
  const db = env.DB;
  if (!(await gocHavuzVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", "Havuz işareti henüz hazır değil.");
  }
  const veri = await govdeOku(request);
  const op = opOku(veri.op_id);
  const { baslama, havuz_rev, dokuldu_ms } = veri;
  if (!Number.isSafeInteger(baslama) || !Number.isSafeInteger(havuz_rev) || havuz_rev < 0 ||
      (geri && !Number.isSafeInteger(dokuldu_ms)) || Object.keys(veri).length !== (geri ? 4 : 3)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Havuz bilgilerini yenileyin.");
  }
  const y = o.yaghane_id;
  const sonuc = {
    id, baslama, havuz_rev: havuz_rev + 1, dokuldu_ms: geri ? null : simdi,
    islem: geri ? "dokuldu/geri" : "dokuldu",
  };
  const kosul = geri
    ? "durum IN ('isleniyor','bitti') AND dokuldu_ms=? AND dokuldu_ms>=?"
    : "durum='isleniyor' AND dokuldu_ms IS NULL";
  const bag = geri ? [dokuldu_ms, simdi - 1800000] : [];
  // Koşul tutmazsa durum NOT NULL kısıtı tüm batch'i geri alır.
  const yazilar = [
    db.prepare(
      "INSERT INTO islem_kaydi (yaghane_id, op_id, durum, sonuc, zaman) " +
      "VALUES (?, ?, (SELECT 200 FROM sira WHERE id=? AND yaghane_id=? AND baslama=? " +
      "AND havuz_rev=? AND teslim IS NULL AND " + kosul + "), ?, ?)"
    ).bind(y, op, id, y, baslama, havuz_rev, ...bag, JSON.stringify({ ...sonuc, gorulen: dokuldu_ms }), simdi),
    db.prepare("UPDATE sira SET dokuldu_ms=?, havuz_rev=havuz_rev+1 WHERE id=? AND yaghane_id=?")
      .bind(sonuc.dokuldu_ms, id, y),
  ];
  const surum = await veriSurumSorgusu(db, y);
  if (surum) {
    yazilar.push(surum);
  }
  try {
    await db.batch(yazilar);
  } catch (e) {
    if (!/constraint failed.*islem_kaydi/i.test(e.message)) {
      throw e;
    }
    const kayit = await db.prepare("SELECT sonuc FROM islem_kaydi WHERE yaghane_id=? AND op_id=?").bind(y, op).first();
    const { gorulen, ...eski } = JSON.parse(kayit?.sonuc || "{}");
    if (eski.id === id && eski.baslama === baslama && eski.islem === sonuc.islem &&
        eski.havuz_rev === sonuc.havuz_rev && gorulen === dokuldu_ms) {
      return json(havuzSonucu(o, { ...eski, tekrar: true }), 200);
    }
    throw new Hata(409, "CAKISMA", "Havuz kaydı değişti veya geri alma süresi doldu. Listeyi yenileyin.");
  }
  return json(havuzSonucu(o, sonuc), 200);
}

async function tekSefer(env, o, veri, simdi, is) {
  const op = veri.op_id;
  if (typeof op !== "string" || !OP_DESENI.test(op)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "İşlem kimliği eksik.");
  }
  const once = await env.DB.prepare("SELECT durum, sonuc FROM islem_kaydi WHERE yaghane_id = ? AND op_id = ?")
    .bind(o.yaghane_id, op)
    .first();
  if (once) {
    const onceki = JSON.parse(once.sonuc);
    if (onceki.islem === "dokuldu" || onceki.islem === "dokuldu/geri") {
      throw new Hata(409, "CAKISMA", "İşlem kimliği başka bir işte kullanıldı.");
    }
    return json(havuzSonucu(o, { ...onceki, tekrar: true }), Number(once.durum));
  }
  let durum = 200;
  let sonuc;
  try {
    const r = await is();
    durum = r.durum;
    sonuc = r.sonuc;
  } catch (e) {
    if (!(e instanceof Hata) || e.durum >= 500 || e.durum === 401) {
      throw e;
    }
    durum = e.durum;
    sonuc = { hata: e.kod, mesaj: e.mesaj, ...e.ek };
  }
  await env.DB.prepare("INSERT OR IGNORE INTO islem_kaydi (yaghane_id, op_id, durum, sonuc, zaman) VALUES (?, ?, ?, ?, ?)")
    .bind(o.yaghane_id, op, durum, JSON.stringify(sonuc), simdi)
    .run();
  return json(havuzSonucu(o, sonuc), durum);
}

async function kodKullanildi(db, yaghaneId, gun, kod) {
  const a = await db.prepare("SELECT 1 AS x FROM sira WHERE yaghane_id = ? AND gun = ? AND kod = ?").bind(yaghaneId, gun, kod).first();
  if (a) {
    return true;
  }
  const b = await db.prepare("SELECT 1 AS x FROM kod_yedegi WHERE yaghane_id = ? AND gun = ? AND kod = ?").bind(yaghaneId, gun, kod).first();
  return Boolean(b);
}

async function bosKod(db, yaghaneId, gun) {
  for (let i = 0; i < 40; i++) {
    const kod = yeniKod();
    if (!(await kodKullanildi(db, yaghaneId, gun, kod))) {
      return kod;
    }
  }
  throw new Hata(503, "KOD_YOK", "Bugün için boş kod kalmadı.");
}

async function yeniMusteri(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  const veri = await govdeOku(request);
  anahtarIziDenetle(request, o, veri, Hata);
  return tekSefer(env, o, veri, simdi, async () => {
    // YD19 (Ç2): çevrimdışı yazılan kayıt "kaç ms önce yazıldı" bilgisini taşır; geliş saati ve sıradaki yer ona göre.
    const cevrimdisi = cevrimdisiOku(veri, simdi, Hata);
    const kayitAni = cevrimdisi ? cevrimdisi.kayitAni : simdi;
    const kantar = await kantarCagir(Hata, () => kantarYeniMusteriHazirla(env.DB, o, veri));
    if (kantar && veri.kg === undefined) {
      veri.kg = kantar.kg;
    }
    const kasaGelen = tamSayi(veri.kasa === undefined && veri.kap === "dokme" ? 0 : veri.kasa, 0, 500);
    const kg = sayi(veri.kg, 1, 100000);
    if (kasaGelen === null || kg === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Kasa ve kilo gerekli.");
    }
    const { kap, kasa } = kapOku(veri, kasaGelen);
    let adSifreli = null;
    if (veri.ad_sifreli !== undefined && veri.ad_sifreli !== null && veri.ad_sifreli !== "") {
      if (typeof veri.ad_sifreli !== "string" || !AD_DESENI.test(veri.ad_sifreli)) {
        throw new Hata(400, "GECERSIZ_ISTEK", "İsim şifreli gelmeli.");
      }
      adSifreli = veri.ad_sifreli;
    }
    let adMaske = null;
    if (veri.ad_maske !== undefined && veri.ad_maske !== null && veri.ad_maske !== "") {
      if (typeof veri.ad_maske !== "string" || !MASKE_DESENI.test(veri.ad_maske)) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Liste maskesi şifreli gelmeli.");
      }
      adMaske = veri.ad_maske;
    }
    let son2 = null;
    if (veri.son2 !== undefined && veri.son2 !== null && veri.son2 !== "") {
      if (typeof veri.son2 !== "string" || !/^[0-9]{2}$/.test(veri.son2)) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Telefonun son iki hanesi geçersiz.");
      }
      son2 = veri.son2;
    }
    let ureticiId = null;
    if (veri.uretici_id !== undefined && veri.uretici_id !== null) {
      ureticiId = kimlikOku(veri.uretici_id, "Üretici");
      if (!(await sutunVar(env.DB, "sira", "uretici_id")) || !(await gocCariVar(env.DB))) {
        throw new Hata(503, "GOC_GEREKLI", GOC_CARI);
      }
      if (!(await ureticiVarMi(env.DB, o, ureticiId))) {
        throw new Hata(404, "YOK", "Üretici bulunamadı.");
      }
    }
    const getirilen = await getirilenOku(env.DB,o,veri,Hata);
    if (getirilen) {
      veri.bidon_adet = getirilen.adet;
      veri.bidon_lt = getirilen.lt;
    }
    let bidonAdet = null;
    let bidonLt = null;
    const bidonGeldi =
      Object.prototype.hasOwnProperty.call(veri, "bidon_adet") ||
      Object.prototype.hasOwnProperty.call(veri, "bidon_lt");
    if (bidonGeldi) {
      const adetBos = bosIse(veri.bidon_adet) || veri.bidon_adet === "";
      const ltBos = bosIse(veri.bidon_lt) || veri.bidon_lt === "";
      if (!adetBos || !ltBos) {
        if (adetBos !== ltBos) {
          throw new Hata(400, "GECERSIZ_ISTEK", "Getirilen bidon için adet ve litre birlikte girilmeli.");
        }
        const adet = tamSayi(veri.bidon_adet, 1, 200);
        const lt = sayi(veri.bidon_lt, 0.5, 1000);
        if (adet === null || lt === null) {
          throw new Hata(400, "GECERSIZ_ISTEK", "Bidon adedi ya da litresi geçersiz.");
        }
        if (!(await gocKabulVar(env.DB))) {
          throw new Hata(503, "GOC_GEREKLI", "Bidon bilgisi için veritabanı güncellemesi (goc-kabul.sql) henüz uygulanmadı.");
        }
        bidonAdet = adet;
        bidonLt = lt;
      }
    }
    const gun = yaghaneGunu(simdi, o.gun_baslangic);
    // Çiftçiye söylenen tahmini başlama: kuyruğun o anki sonu (bu müşteri eklenmeden önce). İsabet ölçümü için saklanır.
    const kuyruk = await env.DB.prepare("SELECT id, durum, konum, kg, baslama" + (await durakSutunu(env.DB)) + " FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF)
      .bind(o.yaghane_id)
      .all();
    // Sıra duraklatılmışken söylenen saat yoktur: isabet ölçümüne yanlış veri girmesin.
    const durakli = await duraklamaOku(env.DB, o.yaghane_id);
    // Çevrimdışı kayıtta çiftçiye sunucu tahmini söylenmedi: isabet ölçümüne girmez.
    const tahminBaslama = durakli || cevrimdisi ? null : Math.round(tahminEt(kuyruk.results || [], o.kapasite_kg_saat, simdi).kuyrukSonu);
    let kod = null;
    let token = null;
    let kodDegisti = false;
    if (veri.yedek) {
      const y = veri.yedek;
      if (!kodBicimi(y.kod) || !tokenBicimi(y.token)) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Yedek kod geçersiz.");
      }
      const ayrilan = await env.DB.prepare("SELECT gun, ayrilma FROM kod_yedegi WHERE yaghane_id = ? AND kod = ? AND token = ?")
        .bind(o.yaghane_id, y.kod, y.token)
        .first();
      if (!ayrilan) {
        // YD19 (Ç2): token zaten bir sırada kullanıldıysa kayıt sessizce ikinci kez açılmaz; hangi sırada olduğu söylenir.
        const kullanilan = await env.DB.prepare("SELECT id, sira_no, kod FROM sira WHERE yaghane_id = ? AND token = ?")
          .bind(o.yaghane_id, y.token)
          .first();
        if (kullanilan) {
          throw new Hata(409, "YEDEK_KULLANILDI", "Bu yedek kod zaten " + kullanilan.sira_no + ". sırada kullanıldı; kayıt sırada.", {
            id: kullanilan.id,
            sira_no: kullanilan.sira_no,
            // "kod" alanı arıza koduna ayrılmıştır; sıranın 4 haneli kodu ayrı adla döner.
            sira_kod: kullanilan.kod,
          });
        }
        throw new Hata(409, "YEDEK_YOK", "Yedek kod bulunamadı; müşteriyi yeniden ekle.");
      }
      // YD19 (E2): yedek kod ayrıldıktan sonra 24 saat geçerli; ölçü kaydın yazıldığı an (çevrimdışı kayıtta kayıt anı).
      if (!yedekGecerliMi(ayrilan.ayrilma, kayitAni)) {
        throw new Hata(409, "YEDEK_SURESI_DOLDU", "Yedek kodun 24 saatlik süresi dolmuş; kaydı yeni kodla gönderin.");
      }
      await env.DB.prepare("DELETE FROM kod_yedegi WHERE yaghane_id = ? AND token = ?").bind(o.yaghane_id, y.token).run();
      token = y.token;
      kod = y.kod;
      // Yedek dünkü güne ayrıldıysa ve kod bugün doluysa: yeni kod verilir, havuzcuya söylenir. Token aynı kalır.
      if (ayrilan.gun !== gun && (await kodKullanildi(env.DB, o.yaghane_id, gun, kod))) {
        kod = await bosKod(env.DB, o.yaghane_id, gun);
        kodDegisti = true;
      }
    }
    let bulTuz = null;
    let bulOz = null;
    for (let deneme = 0; deneme < 5; deneme++) {
      if (!token) {
        token = yeniToken();
      }
      if (!kod) {
        kod = await bosKod(env.DB, o.yaghane_id, gun);
      }
      if (son2) {
        bulTuz = b64u(rastgele(16));
        bulOz = await bulOzeti(gizliTuz(env), bulTuz, kod, son2);
      }
      const ust = await env.DB.prepare(
        "SELECT COALESCE(MAX(sira_no), 0) + 1 AS no, " +
          "(SELECT COALESCE(MAX(konum), 0) + 1 FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF + ") AS konum " +
          "FROM sira WHERE yaghane_id = ? AND gun = ?"
      ).bind(o.yaghane_id, o.yaghane_id, gun).first();
      // YD19 (Ç2, E1): numara geliş sırasına göre (ust.no); çevrimdışı kaydın yeri kayıt anına göre, yalnız BEKLEYENLER
      // (durum = 'sirada') arasında bulunur. İşlenen, biten ya da teslim edilen sıranın önüne asla geçmez.
      let konum = ust.konum;
      let onuneGecti = 0;
      if (cevrimdisi) {
        konum = await adilKonumHesapla(env.DB, o.yaghane_id, kayitAni);
        const geride = await env.DB.prepare("SELECT COUNT(*) AS n FROM sira WHERE yaghane_id = ? AND durum = 'sirada' AND konum > ?")
          .bind(o.yaghane_id, konum)
          .first();
        onuneGecti = Number((geride && geride.n) || 0);
      }
      try {
        const r = await satirEkle(env.DB, [o.yaghane_id, gun, ust.no, konum, kod, token, adSifreli, bulTuz, bulOz, kasa, kg, kayitAni, tahminBaslama], adMaske,getirilen);
        if (kap !== "kasa") {
          await kapYaz(env.DB, o.yaghane_id, r.meta.last_row_id, kap);
        }
        if (veri.ad_gizli === true && (await gocAdGizliVar(env.DB))) {
          await env.DB.prepare("UPDATE sira SET ad_gizli = 1 WHERE id = ? AND yaghane_id = ?").bind(r.meta.last_row_id, o.yaghane_id).run();
        }
        if (kantar) {
          await kantarSatirKaydet(env.DB, o.yaghane_id, r.meta.last_row_id, kantar);
        }
        if (ureticiId !== null) {
          await env.DB.prepare("UPDATE sira SET uretici_id = ? WHERE id = ? AND yaghane_id = ?")
            .bind(ureticiId, r.meta.last_row_id, o.yaghane_id)
            .run();
        }
        if (bidonAdet !== null) {
          await env.DB.prepare("UPDATE sira SET bidon_adet = ?, bidon_lt = ? WHERE id = ? AND yaghane_id = ?")
            .bind(bidonAdet, bidonLt, r.meta.last_row_id, o.yaghane_id)
            .run();
        }
        if (await gocIzVar(env.DB)) {
          const kim = olayKimlik(o);
          await env.DB.prepare(
            "UPDATE sira SET olusturma = ?, olusturan_cihaz_id = ?, olusturan_personel_id = ? WHERE id = ? AND yaghane_id = ?"
          )
            .bind(simdi, kim.cihaz_id, kim.personel_id, r.meta.last_row_id, o.yaghane_id)
            .run();
        }
        const sonuc = {
          id: r.meta.last_row_id,
          sira_no: ust.no,
          kod,
          token,
          link: siteOrigin(env, request) + "/" + token,
          gun,
        };
        if (ureticiId !== null) {
          sonuc.uretici_id = ureticiId;
        }
        if (bidonAdet !== null) {
          sonuc.bidon_adet = bidonAdet;
          sonuc.bidon_lt = bidonLt;
        }
        if (kodDegisti) {
          sonuc.kod_degisti = true;
        }
        if (kantar) {
          kantarSonucEkle(sonuc, kantar);
        }
        if (cevrimdisi) {
          // Kâtibe tek satır bilgi için: kaç bekleyenin önüne yerleşti (isim yok, yalnız sayı).
          sonuc.cevrimdisi = { gelis: kayitAni, onune_gecti: onuneGecti };
        }
        await veriSurumArtir(env.DB, o.yaghane_id);
        return { durum: 201, sonuc };
      } catch (e) {
        if (!/UNIQUE/i.test(String(e && e.message))) {
          throw e;
        }
        // Aynı anda iki ekleme: numara, kod ya da token çakıştı; çakışan değer yenilenip yeniden denenir.
        // Yedek token korunur; yedek kod yalnız kod çakıştıysa değişir ve havuzcuya söylenir.
        const mesaj = String(e.message);
        if (mesaj.includes("sira.kod")) {
          kod = null;
          if (veri.yedek) {
            kodDegisti = true;
          }
        }
        if (mesaj.includes("sira.token") && !veri.yedek) {
          token = null;
        }
      }
    }
    throw new Hata(503, "TEKRAR_DENE", "Şu an eklenemedi, tekrar dene.");
  });
}

/**
 * Satırı ekler. ad_maske sütunu (goc-liste.sql) canlıda henüz yoksa maskesiz eklenir: göç ile yayının sırası
 * müşteri eklemeyi hiçbir zaman bozmaz. Diğer hatalar aynen yukarı gider (UNIQUE yeniden denemesi dahil).
 */
// ===================================================================== SIKIM SONUCU (birim, hak yağı, asit, teslim)

// sutunVar() ortak modülde (sema.mjs); testlerin kullandığı sıfırlama kancası buradan da dışa açık kalır.
export { sutunOnbellegiSifirla };

const GOC_SONUC = "Bu özellik için veritabanı güncellemesi (goc-sonuc.sql) henüz uygulanmadı.";
const GOC_UCRET = "Sıkım ücreti için veritabanı güncellemesi (goc-ucret.sql) henüz uygulanmadı.";

/** Fabrikanın sıkım ücreti (TL / kg zeytin); göç yoksa ya da girilmediyse null. */
async function ucretAyari(db, yaghaneId, ySatir = null) {
  if (!(await sutunVar(db, "yaghane", "ucret_kg"))) {
    return null;
  }
  const r = ySatir || (await db.prepare("SELECT ucret_kg FROM yaghane WHERE id = ?").bind(yaghaneId).first());
  return r && r.ucret_kg !== null && r.ucret_kg !== undefined ? Number(r.ucret_kg) : null;
}

/** Sıkım bitince fiyat satıra DONDURULUR (fiyat sonra değişirse eski sıkım bozulmaz). Göç yoksa geçilir. */
async function ucretDondur(env, o, id) {
  if (!(await sutunVar(env.DB, "sira", "ucret_kg"))) {
    return;
  }
  const fiyat = await ucretAyari(env.DB, o.yaghane_id);
  await env.DB.prepare("UPDATE sira SET ucret_kg = ? WHERE id = ? AND yaghane_id = ? AND ucret_kg IS NULL")
    .bind(fiyat, id, o.yaghane_id)
    .run();
}

/** Fabrikanın sonuç ayarları; göç yoksa varsayılan (litre, hak yağı yok). */
async function sonucAyari(db, yaghaneId, ySatir = null) {
  if (!(await sutunVar(db, "yaghane", "hak_orani"))) {
    return { yag_birimi: "litre", hak_orani: null, ucret_kg: await ucretAyari(db, yaghaneId, ySatir) };
  }
  const r = ySatir || (await db.prepare("SELECT yag_birimi, hak_orani FROM yaghane WHERE id = ?").bind(yaghaneId).first());
  return {
    yag_birimi: r && r.yag_birimi === "kg" ? "kg" : "litre",
    hak_orani: r && r.hak_orani !== null && r.hak_orani !== undefined ? Number(r.hak_orani) : null,
    ucret_kg: await ucretAyari(db, yaghaneId, ySatir),
  };
}

/** İstekteki asit: alan yoksa undefined (dokunma), boşsa null (sil), sayıysa 0–10 arası; geçersizse hata. */
function asitOku(veri) {
  if (!Object.prototype.hasOwnProperty.call(veri, "asit")) {
    return undefined;
  }
  if (veri.asit === null || veri.asit === "") {
    return null;
  }
  const a = sayi(veri.asit, 0, 10);
  if (a === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Asit 0 ile 10 arasında olmalı.");
  }
  return a;
}

/** İki ondalığa yuvarlar (hak yağı fişteki gibi: 1.033,50 × %10 = 103,35). */
function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

/**
 * Yağ yazılınca: hak yağı o anki orana göre hesaplanıp satıra DONDURULUR (oran sonra değişirse eski sıkım bozulmaz);
 * asit istekte varsa yazılır. Göç yoksa sessizce geçilir (yağ zaten yazıldı).
 */
async function sonucEkYaz(env, o, id, yag, asit) {
  await ucretDondur(env, o, id);
  if (!(await sutunVar(env.DB, "sira", "hak_yag"))) {
    return;
  }
  const ayar = await sonucAyari(env.DB, o.yaghane_id);
  let hak = null;
  if (yag !== null && ayar.hak_orani !== null && ayar.hak_orani > 0) {
    hak = yuvarla2((yag * ayar.hak_orani) / 100);
  }
  await env.DB.prepare("UPDATE sira SET hak_yag = ? WHERE id = ? AND yaghane_id = ?").bind(hak, id, o.yaghane_id).run();
  if (asit !== undefined) {
    await env.DB.prepare("UPDATE sira SET asit = ? WHERE id = ? AND yaghane_id = ?").bind(asit, id, o.yaghane_id).run();
  }
}

/**
 * YD36: kasa açıkken parası yazılmadan teslim olmaz (satır teslim görünür, borç hiçbir yerde görünmezdi). Teslim ofiste,
 * tahsilat ekranından yapılır; eski kalmış sayfa ve çevrimdışı kuyruk da buraya takılır.
 */
async function parasizTeslimYasak(db, o) {
  if (!(await kasaAyari(db, o.yaghane_id)).kasa_acik) {
    return;
  }
  if (o.rol !== "ofis") {
    throw new Hata(403, "YETKI_YOK", "Teslim ofiste yapılır; para orada yazılır.");
  }
  throw new Hata(409, "ISTEMCI_ESKI", "Bu teslimde para yazılmamış. Sayfayı yenileyip teslimi Teslim ve tahsilat ekranından yap.");
}

/** Kasa açık ve bu sıranın (silinmemiş) hiç cari satırı yok. */
async function parasizTeslimMi(db, o, id) {
  if (!(await kasaAyari(db, o.yaghane_id)).kasa_acik) {
    return false;
  }
  const r = await db.prepare("SELECT 1 AS x FROM cari_hareket WHERE yaghane_id = ? AND sira_id = ? AND silindi = 0 LIMIT 1").bind(o.yaghane_id, id).first();
  return !r;
}

/** Yağ teslim edildi (yalnız bitmiş ve yağı yazılmış satır, bir kez). */
async function teslimEt(env, o, id, simdi, veri) {
  if (!(await sutunVar(env.DB, "sira", "teslim"))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_SONUC);
  }
  const s = await env.DB.prepare("SELECT durum, yag_kg, teslim FROM sira WHERE id = ? AND yaghane_id = ?").bind(id, o.yaghane_id).first();
  if (!s) {
    await cakisma(env.DB, o, id);
  }
  if (s.durum === "bitti" && (s.yag_kg === null || s.yag_kg === undefined)) {
    throw new Hata(409, "YAG_YOK", "Önce çıkan yağı yaz, sonra teslim et.");
  }
  const kontrol = veri.bitis !== undefined;
  const kosul = kontrol ? " AND bitis = ? AND kg = ? AND yag_kg = ?" : "";
  const bag = kontrol ? [veri.bitis, veri.kg, veri.yag_kg] : [];
  const r = await env.DB.prepare(
    "UPDATE sira SET teslim = ? WHERE id = ? AND yaghane_id = ? AND durum = 'bitti' AND teslim IS NULL AND yag_kg IS NOT NULL" + kosul
  ).bind(simdi, id, o.yaghane_id, ...bag).run();
  if (r.meta.changes !== 1) {
    await cakisma(env.DB, o, id);
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  await izOlayi2Yaz(env.DB, o, { simdi, kod: "TESLIM_EDILDI", sira_id: id });
  return { durum: 200, sonuc: { id, durum: "bitti", teslim: simdi } };
}

/** Satır sorgularına eklenecek sonuç sütunları (göç varsa). onEk: "s." gibi tablo öneki. */
async function sonucSutunlari(db, onEk) {
  const parca = [];
  for (const sutun of ["asit", "hak_yag", "teslim", "ucret_kg"]) {
    if (await sutunVar(db, "sira", sutun)) {
      parca.push(onEk + sutun);
    }
  }
  return parca.length ? ", " + parca.join(", ") : "";
}

// ===================================================================== TESLİM VE TAHSİLAT, ÜRETİCİ, CARİ (T3a)
// İsim, köy, not ve her hareketin türü, tutarı (kuruş), yönü ve açıklaması tarayıcıda fabrika anahtarıyla şifrelenir
// (veri_sifreli). Sunucu bunları okuyamaz, bakiye hesaplamaz. Düz gelen tek para sayısı kilo başı uygulanan ücrettir
// (TL/kg; anonim işletme sayısı): sunucu tarife altını KENDİSİ karşılaştırır, istemcinin "tarife altı" sözüne güvenmez.
// Yazma yalnız ofis (patron da ofis kullanıcısıdır) ve yalnız kasa_acik = 1 iken; havuzcu 403.

const GOC_CARI = "Kasa ve cari için veritabanı güncellemesi (goc-cari.sql) henüz uygulanmadı.";
/** "1." + b64u(iv(12) + şifreli + etiket(16)): en kısa ~40, en uzun 1400 karakter (sütun sınırı 2000). */
const VERI_DESENI = /^1\.[A-Za-z0-9_-]{38,1400}$/;
/** Bir teslimde en çok bu kadar cari satırı (sıkım, teneke, bidon, üç ödeme şekli + pay). */
export const CARI_HAREKET_EN_COK = 8;
/** Teslim ve cari uçlarında gövde sınırı (şifreli cari ve kasa satırları yer tutar); öteki uçlar 4 KB'ta kalır. */
export const CARI_GOVDE_SINIRI = 24576;
const CARI_LIMIT_VARSAYILAN = 200;
const CARI_LIMIT_EN_COK = 500;
/** Teneke / bidon fiyatı üst sınırı (kuruş): 100.000 TL. */
const KURUS_EN_COK = 10000000;

async function gocCariGerekli(db) {
  if (!(await gocCariVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_CARI);
  }
}

/** Kasa / cari uçlarının kapısı: oturum, yalnız ofis (patron dahil; havuzcu 403), goc-cari. */
async function cariOturumu(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  if (o.rol !== "ofis") {
    throw new Hata(403, "YETKI_YOK", "Kasa ve cari yalnız ofiste açılır.");
  }
  await gocCariGerekli(env.DB);
  return o;
}

/** kasa_acik ayarı (goc-patron.sql); sütun yoksa kapalı. */
async function kasaAcikMi(db, yaghaneId, ySatir = null) {
  if (!(await sutunVar(db, "yaghane", "kasa_acik"))) {
    return false;
  }
  const r = ySatir || (await db.prepare("SELECT kasa_acik FROM yaghane WHERE id = ?").bind(yaghaneId).first());
  return Boolean(r && Number(r.kasa_acik) === 1);
}

async function kasaAcikGerekli(db, yaghaneId) {
  if (!(await kasaAcikMi(db, yaghaneId))) {
    throw new Hata(409, "KASA_KAPALI", "Kasa ve cari bu fabrikada kapalı (Ayarlar → Kasa ve cari).");
  }
}

/** Üretici yazma kapısı: kasa, kantar ya da kabul açıkken izinli; hepsi kapalıysa 409. */
async function ureticiAcikGerekli(db, yaghaneId) {
  if ((await kasaAcikMi(db, yaghaneId)) || (await kantarAcikMi(db, yaghaneId)) || (await kabulAcikMi(db, yaghaneId))) {
    return;
  }
  throw new Hata(409, "KASA_KAPALI", "Kasa ve cari ya da kantar bu fabrikada kapalı (Ayarlar).");
}

/** Panelin (/gun) kasa ayarları. kasa_acik yalnız goc-cari de uygulanmışsa true (menü ve ekranlar ona bakar). */
async function kasaAyari(db, yaghaneId, ySatir = null) {
  const ayar = { kasa_acik: false, teneke16_kurus: null, bidon5_kurus: null };
  if (!(await gocCariVar(db))) {
    return ayar;
  }
  ayar.kasa_acik = await kasaAcikMi(db, yaghaneId, ySatir);
  const r = ySatir || (await db.prepare("SELECT teneke16_kurus, bidon5_kurus FROM yaghane WHERE id = ?").bind(yaghaneId).first());
  ayar.teneke16_kurus = r && !bosIse(r.teneke16_kurus) ? Number(r.teneke16_kurus) : null;
  ayar.bidon5_kurus = r && !bosIse(r.bidon5_kurus) ? Number(r.bidon5_kurus) : null;
  return ayar;
}

function veriOku(deger) {
  if (typeof deger !== "string" || !VERI_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Şifreli kayıt geçersiz.");
  }
  return deger;
}

function opOku(deger) {
  if (typeof deger !== "string" || !OP_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "İşlem kimliği eksik.");
  }
  return deger;
}

/** İsteğe bağlı kimlik: yoksa null, varsa pozitif tam sayı (değilse 400). */
function kimlikOku(deger, ad) {
  if (deger === undefined || deger === null) {
    return null;
  }
  const n = typeof deger === "number" ? tamSayi(deger, 1, Number.MAX_SAFE_INTEGER) : null;
  if (n === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", ad + " geçersiz.");
  }
  return n;
}

/** Uygulanan kilo başı ücret (TL/kg, düz): yoksa null; varsa 0–1000. */
function ucretOku(deger) {
  if (deger === undefined || deger === null) {
    return null;
  }
  const n = typeof deger === "number" ? sayi(deger, 0, 1000) : null;
  if (n === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Uygulanan kilo başı ücret 0 ile 1000 TL arasında olmalı.");
  }
  return n;
}

/** UNIQUE ihlali (op_id, ters_id): batch bütünüyle geri alınmıştır. */
function kisitHatasi(e) {
  return /UNIQUE|constraint/i.test(String((e && e.message) || ""));
}

function ureticiSatiri(r) {
  return { id: r.id, veri_sifreli: r.veri_sifreli, olusturma: r.olusturma, op_id: r.op_id };
}

function hareketSatiri(r) {
  return {
    id: r.id,
    uretici_id: r.uretici_id,
    sira_id: bosIse(r.sira_id) ? null : r.sira_id,
    zaman: r.zaman,
    veri_sifreli: r.veri_sifreli,
    ters_id: bosIse(r.ters_id) ? null : r.ters_id,
    silindi: Number(r.silindi) === 1 ? 1 : 0,
    op_id: r.op_id,
    kullanici_adi: r.kullanici_adi || null,
  };
}

async function opIleUretici(db, op) {
  return db.prepare("SELECT id, yaghane_id, veri_sifreli, olusturma, op_id FROM uretici WHERE op_id = ?").bind(op).first();
}

const HAREKET_ALANLARI =
  "h.id, h.yaghane_id, h.uretici_id, h.sira_id, h.zaman, h.veri_sifreli, h.ters_id, h.silindi, h.op_id, k.kullanici_adi " +
  "FROM cari_hareket h LEFT JOIN kullanici k ON k.id = h.kullanici_id AND k.yaghane_id = h.yaghane_id";

async function opIleHareket(db, op) {
  return db.prepare("SELECT " + HAREKET_ALANLARI + " WHERE h.op_id = ?").bind(op).first();
}

/** Aynı op_id başka fabrikadaysa 409; bu fabrikadaysa ilk yazılan satır döner (ikinci kayıt açılmaz). */
function tekrarDenetle(once, o) {
  if (Number(once.yaghane_id) !== Number(o.yaghane_id)) {
    throw new Hata(409, "CAKISMA", "Bu işlem kimliği kullanılmış; işlem uygulanmadı.");
  }
}

async function ureticiVarMi(db, o, id) {
  const r = await db.prepare("SELECT id FROM uretici WHERE id = ? AND yaghane_id = ?").bind(id, o.yaghane_id).first();
  return Boolean(r);
}

async function siraVarMi(db, o, id) {
  const r = await db.prepare("SELECT id FROM sira WHERE id = ? AND yaghane_id = ?").bind(id, o.yaghane_id).first();
  return Boolean(r);
}

/** GET /api/yaghane/uretici: o fabrikanın bütün üreticileri (şifreli). Ofis ve patron okur. */
async function ureticiListesi(request, env, simdi) {
  const o = await cariOturumu(request, env, simdi);
  const r = await env.DB.prepare("SELECT id, veri_sifreli, olusturma, op_id FROM uretici WHERE yaghane_id = ? ORDER BY id")
    .bind(o.yaghane_id)
    .all();
  return json({ ureticiler: (r.results || []).map(ureticiSatiri) });
}

/** POST /api/yaghane/uretici {op_id, veri_sifreli}: yeni üretici. op_id tekrarında aynı satır döner. */
async function ureticiEkle(request, env, simdi) {
  const o = await cariOturumu(request, env, simdi);
  await ureticiAcikGerekli(env.DB, o.yaghane_id);
  const veri = await govdeOku(request);
  anahtarIziDenetle(request, o, veri, Hata);
  const op = opOku(veri.op_id);
  const sifreli = veriOku(veri.veri_sifreli);
  const once = await opIleUretici(env.DB, op);
  if (once) {
    tekrarDenetle(once, o);
    return json({ uretici: ureticiSatiri(once), tekrar: true });
  }
  try {
    await env.DB.prepare("INSERT INTO uretici (yaghane_id, veri_sifreli, olusturma, op_id) VALUES (?, ?, ?, ?)")
      .bind(o.yaghane_id, sifreli, simdi, op)
      .run();
  } catch (e) {
    if (!kisitHatasi(e)) {
      throw e;
    }
  }
  const yeni = await opIleUretici(env.DB, op);
  tekrarDenetle(yeni, o);
  await veriSurumArtir(env.DB, o.yaghane_id);
  return json({ uretici: ureticiSatiri(yeni) }, 201);
}

/**
 * PUT /api/yaghane/uretici/:id {veri_sifreli}: ad, köy ya da not değişti (istemci aynı op_id'yi AAD'ye koyarak yeniden
 * şifreler). Son yazan kazanır; sunucu içeriği görmediği için alan bazında birleştirme yapılmaz.
 */
async function ureticiDegistir(request, env, simdi, id) {
  const o = await cariOturumu(request, env, simdi);
  await ureticiAcikGerekli(env.DB, o.yaghane_id);
  const veri = await govdeOku(request);
  anahtarIziDenetle(request, o, veri, Hata);
  const sifreli = veriOku(veri.veri_sifreli);
  const r = await env.DB.prepare("UPDATE uretici SET veri_sifreli = ? WHERE id = ? AND yaghane_id = ?").bind(sifreli, id, o.yaghane_id).run();
  if (r.meta.changes !== 1) {
    throw new Hata(404, "YOK", "Üretici bulunamadı.");
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  const s = await env.DB.prepare("SELECT id, veri_sifreli, olusturma, op_id FROM uretici WHERE id = ?").bind(id).first();
  return json({ uretici: ureticiSatiri(s) });
}

/**
 * GET /api/yaghane/cari?sonra=<id>&limit=<1..500>: şifreli hareketler, kimliğe göre eskiden yeniye. Geri alınmış
 * (silindi = 1) satırlar da işaretiyle gelir; ekstre ve bakiye onları dışarıda bırakır. devam: sonraki sayfa var mı.
 */
async function cariListesi(request, env, simdi) {
  const o = await cariOturumu(request, env, simdi);
  const url = new URL(request.url);
  const sonra = sorguSayisi(url, "sonra", 0, 0, Number.MAX_SAFE_INTEGER);
  const limit = sorguSayisi(url, "limit", CARI_LIMIT_VARSAYILAN, 1, CARI_LIMIT_EN_COK);
  const r = await env.DB.prepare("SELECT " + HAREKET_ALANLARI + " WHERE h.yaghane_id = ? AND h.id > ? ORDER BY h.id LIMIT ?")
    .bind(o.yaghane_id, sonra, limit)
    .all();
  const liste = (r.results || []).map(hareketSatiri);
  return json({ hareketler: liste, devam: liste.length === limit });
}

/** Sıranın tarifesi (TL/kg): sıkımda dondurulan fiyat, yoksa fabrikanın bugünkü fiyatı; ikisi de yoksa null. */
async function tarifeOku(db, o, siraId) {
  let fiyat = null;
  if (await sutunVar(db, "sira", "ucret_kg")) {
    const s = await db.prepare("SELECT ucret_kg FROM sira WHERE id = ? AND yaghane_id = ?").bind(siraId, o.yaghane_id).first();
    fiyat = s && !bosIse(s.ucret_kg) ? Number(s.ucret_kg) : null;
  }
  if (fiyat === null) {
    fiyat = await ucretAyari(db, o.yaghane_id);
  }
  return fiyat;
}

/**
 * TARIFE_ALTI olayı (eski = tarife TL/kg, yeni = uygulanan TL/kg): yalnız uygulanan < tarife (iki ondalık) ise ve o
 * sıra için daha önce yazılmadıysa. teslimAni verilirse olay yalnız aynı batch'te teslim uygulandıysa yazılır.
 * Tutar yok: yalnız kilo başı oran (anonim). Gerekmiyorsa null.
 */
async function tarifeAltiSorgusu(db, o, siraId, uygulanan, simdi, teslimAni) {
  if (uygulanan === null || !(await gocOlayVar(db))) {
    return null;
  }
  const tarife = await tarifeOku(db, o, siraId);
  if (tarife === null || !(yuvarla2(uygulanan) < yuvarla2(tarife))) {
    return null;
  }
  if (await gocIzVar(db)) {
    const kim = olayKimlik(o);
    let sql =
      "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kullanici_id, eski, yeni, destek, islem, cihaz_id, personel_id) " +
      "SELECT ?, ?, 'TARIFE_ALTI', ?, ?, ?, ?, 0, ?, ?, ? " +
      "WHERE NOT EXISTS (SELECT 1 FROM olay WHERE yaghane_id = ? AND sira_id = ? AND kod = 'TARIFE_ALTI')";
    const bag = [
      o.yaghane_id,
      simdi,
      siraId,
      kim.kullanici_id,
      yuvarla2(tarife),
      yuvarla2(uygulanan),
      islemEtiketi(null, kim.nobetsiz),
      kim.cihaz_id,
      kim.personel_id,
      o.yaghane_id,
      siraId,
    ];
    if (teslimAni !== null) {
      sql += " AND EXISTS (SELECT 1 FROM sira WHERE id = ? AND yaghane_id = ? AND teslim = ?)";
      bag.push(siraId, o.yaghane_id, teslimAni);
    }
    return db.prepare(sql).bind(...bag);
  }
  let sql =
    "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kullanici_id, eski, yeni) " +
    "SELECT ?, ?, 'TARIFE_ALTI', ?, ?, ?, ? " +
    "WHERE NOT EXISTS (SELECT 1 FROM olay WHERE yaghane_id = ? AND sira_id = ? AND kod = 'TARIFE_ALTI')";
  const bag = [o.yaghane_id, simdi, siraId, o.kullanici_id, yuvarla2(tarife), yuvarla2(uygulanan), o.yaghane_id, siraId];
  if (teslimAni !== null) {
    sql += " AND EXISTS (SELECT 1 FROM sira WHERE id = ? AND yaghane_id = ? AND teslim = ?)";
    bag.push(siraId, o.yaghane_id, teslimAni);
  }
  return db.prepare(sql).bind(...bag);
}

/**
 * Düzeltilecek satır: aynı fabrikada, aynı üreticide, geri alınmamış, kendisi bir düzeltme değil ve daha önce
 * düzeltilmemiş olmalı (ters_id UNIQUE ayrıca veritabanında da korur).
 */
async function tersHedefi(db, o, tersId, ureticiId) {
  const h = await db.prepare("SELECT id, uretici_id, sira_id, ters_id, silindi FROM cari_hareket WHERE id = ? AND yaghane_id = ?")
    .bind(tersId, o.yaghane_id)
    .first();
  if (!h) {
    throw new Hata(404, "YOK", "Düzeltilecek kayıt bulunamadı.");
  }
  if (Number(h.uretici_id) !== ureticiId) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Düzeltme aynı üreticinin kaydına yapılır.");
  }
  if (Number(h.silindi) === 1) {
    throw new Hata(409, "CAKISMA", "Geri alınmış kayıt düzeltilmez.");
  }
  if (!bosIse(h.ters_id)) {
    throw new Hata(409, "CAKISMA", "Düzeltme kaydı yeniden düzeltilmez; gerekirse yeni bir kayıt gir.");
  }
  const once = await db.prepare("SELECT id FROM cari_hareket WHERE ters_id = ?").bind(tersId).first();
  if (once) {
    throw new Hata(409, "ZATEN_DUZELTILDI", "Bu kayıt daha önce düzeltildi.");
  }
  return h;
}

/** Yazılan olay kodları için tek içeriksiz itme (kayıttan SONRA; cevabı bekletmez). */
function olaylarIcinItele(env, ctx, o, simdi, kodlar) {
  if (kodlar.length > 0) {
    patronIteleGuvenli(env, ctx, o.yaghane_id, simdi, kodlar[kodlar.length - 1]);
  }
}

/**
 * POST /api/yaghane/cari {op_id, uretici_id, sira_id?, veri_sifreli, ters_id?, uygulanan_kg_ucret?}: tahsilat, elle
 * kayıt ya da teslimsiz "Yalnız kaydet" satırı. ters_id varsa düzeltmedir (ters kayıt): CARI_DUZELTME olayı aynı
 * batch'te yazılır ve patrona içeriksiz itme gider. sira_id varsa sıranın üreticisi (boşsa) yazılır; uygulanan
 * ücret gelirse tarife altı burada da denetlenir. op_id tekrarında ilk satır döner.
 */
async function cariEkle(request, env, simdi, ctx) {
  const o = await cariOturumu(request, env, simdi);
  await kasaAcikGerekli(env.DB, o.yaghane_id);
  const veri = await govdeOku(request, CARI_GOVDE_SINIRI);
  anahtarIziDenetle(request, o, veri, Hata);
  const op = opOku(veri.op_id);
  const sifreli = veriOku(veri.veri_sifreli);
  const ureticiId = kimlikOku(veri.uretici_id, "Üretici");
  const siraId = kimlikOku(veri.sira_id, "Sıra");
  const tersId = kimlikOku(veri.ters_id, "Düzeltilen kayıt");
  const ucret = ucretOku(veri.uygulanan_kg_ucret);
  if (ureticiId === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Üretici gerekli.");
  }
  // T4a: goc-kasa varsa istemci her cari satırında düz "tahsilat" işaretini (nakit / kart / havale ile ödenen
  // TAHSILAT mı) gönderir; işaret hiç yoksa sayfa eski sürümdür (409). Göç yoksa kasa alanları yok sayılır.
  const kasaVar = await gocKasaVar(env.DB);
  let kasa = null;
  if (kasaVar) {
    if (veri.tahsilat === undefined) {
      throw new Hata(409, "ISTEMCI_ESKI", ISTEMCI_ESKI);
    }
    if (typeof veri.tahsilat !== "boolean") {
      throw new Hata(400, "GECERSIZ_ISTEK", "Tahsilat işareti geçersiz.");
    }
    kasa = tekKasaOku(veri.kasa);
    if (kasa && kasa.op === op) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Aynı işlem kimliği iki kez gönderildi.");
    }
  }
  const once = await opIleHareket(env.DB, op);
  if (once) {
    tekrarDenetle(once, o);
    return json({ hareket: hareketSatiri(once), tekrar: true });
  }
  if (!(await ureticiVarMi(env.DB, o, ureticiId))) {
    throw new Hata(404, "YOK", "Üretici bulunamadı.");
  }
  if (siraId !== null && !(await siraVarMi(env.DB, o, siraId))) {
    throw new Hata(404, "YOK", "Sıra bulunamadı.");
  }
  const hedef = tersId === null ? null : await tersHedefi(env.DB, o, tersId, ureticiId);
  const db = env.DB;
  if (kasaVar) {
    // Kasa satırı gerekli mi: ödemeli tahsilat ya da kasaya yazılmış bir tahsilatın düzeltmesi (karşı satır, yön C).
    if (hedef && veri.tahsilat) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Düzeltme satırı tahsilat olarak işaretlenmez.");
    }
    const gerekli = veri.tahsilat || (hedef !== null && (await kasaliCariMi(db, o, hedef.id)));
    if (gerekli && !kasa) {
      throw new Hata(400, "KASA_SAYISI", "Bu kayıt için bir kasa satırı gerekli; uygulanmadı.");
    }
    if (!gerekli && kasa) {
      throw new Hata(400, "KASA_SAYISI", "Bu kayıt kasaya yazılmaz (veresiye ya da kasasız düzeltme); uygulanmadı.");
    }
    await kasaOplariBos(db, kasa ? [kasa] : []);
  }
  // YD19 (Ç3): çevrimdışı tahsilat kayıt anıyla ve kayıt anının kasa gününe yazılır (ters kayıt çevrimdışı yapılmaz).
  if (tersId !== null && veri.cevrimdisi !== undefined) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Düzeltme (ters kayıt) internet varken yapılır.");
  }
  const pz = await paraZamani(db, o, veri, simdi, Hata, kasaGunu);
  // Yalnız kaydet akışında ilk satır sırayı sahiplenir. Diğer satırlar aynı
  // işlem grubuna ait olmalı. Koşul bozulursa NOT NULL tüm batch'i geri alır.
  let fabrika = "?";
  const kimlik = [o.yaghane_id];
  if (veri.ilk_op !== undefined) {
    const ilk = opOku(veri.ilk_op);
    if (siraId === null || tersId !== null || ![veri.bitis, veri.kg, veri.yag_kg].every(Number.isFinite)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Sıra ve tartım bilgilerini kontrol edin.");
    }
    fabrika = "(SELECT s.yaghane_id FROM sira s WHERE s.yaghane_id = ? AND s.id = ? " +
      "AND s.durum = 'bitti' AND s.teslim IS NULL AND s.bitis = ? AND s.kg = ? AND s.yag_kg = ? ";
    kimlik.push(siraId, veri.bitis, veri.kg, veri.yag_kg);
    if (ilk === op) {
      fabrika += "AND NOT EXISTS (SELECT 1 FROM cari_hareket h WHERE h.sira_id = s.id AND h.silindi = 0))";
    } else {
      fabrika += "AND EXISTS (SELECT 1 FROM cari_hareket h WHERE h.sira_id = s.id AND h.silindi = 0 AND h.op_id = ? AND h.uretici_id = ?))";
      kimlik.push(ilk, ureticiId);
    }
  }
  const sorgular = [
    db.prepare(
      "INSERT INTO cari_hareket (yaghane_id, uretici_id, sira_id, zaman, veri_sifreli, ters_id, kullanici_id, silindi, op_id) " +
        "VALUES (" + fabrika + ", ?, ?, ?, ?, ?, ?, 0, ?)"
    ).bind(...kimlik, ureticiId, siraId, pz.zaman, sifreli, tersId, o.kullanici_id, op),
  ];
  if (siraId !== null) {
    sorgular.push(
      db.prepare("UPDATE sira SET uretici_id = ? WHERE id = ? AND yaghane_id = ? AND uretici_id IS NULL").bind(ureticiId, siraId, o.yaghane_id)
    );
  }
  if (kasa) {
    sorgular.push(cariKasaSorgusu(db, o, pz.zaman, { ...kasa, cariOp: op }, "", [], pz.gun));
  }
  const olayVar = await gocOlayVar(db);
  let duzeltmeYeri = -1;
  if (hedef && olayVar) {
    // Olayda tutar ya da isim yok: yalnız kod, (varsa) düzeltilen kaydın sırası ve işlemi yapan kimlik.
    duzeltmeYeri = sorgular.length;
    sorgular.push(
      await olayEkleSorgusu(db, o, {
        simdi,
        kod: "CARI_DUZELTME",
        sira_id: bosIse(hedef.sira_id) ? null : hedef.sira_id,
      })
    );
  }
  let tarifeYeri = -1;
  const tarife = siraId === null ? null : await tarifeAltiSorgusu(db, o, siraId, ucret, simdi, null);
  if (tarife) {
    tarifeYeri = sorgular.length;
    sorgular.push(tarife);
  }
  let sonuclar;
  try {
    sonuclar = await db.batch(sorgular);
  } catch (e) {
    if (!kisitHatasi(e)) {
      throw e;
    }
    const yarisan = await opIleHareket(db, op);
    if (yarisan && Number(yarisan.yaghane_id) === Number(o.yaghane_id)) {
      return json({ hareket: hareketSatiri(yarisan), tekrar: true });
    }
    if (veri.ilk_op !== undefined) {
      throw new Hata(409, "CAKISMA", "Sıra veya ödeme değişti. Tahsilatı yeniden girmeden önce kayıtları kontrol edin.");
    }
    throw new Hata(409, "CAKISMA", "Kayıt çakıştı (aynı kayda ikinci düzeltme ya da kullanılmış işlem kimliği); uygulanmadı.");
  }
  const kodlar = [];
  if (duzeltmeYeri >= 0 && sonuclar[duzeltmeYeri].meta.changes === 1) {
    kodlar.push("CARI_DUZELTME");
  }
  if (tarifeYeri >= 0 && sonuclar[tarifeYeri].meta.changes === 1) {
    kodlar.push("TARIFE_ALTI");
  }
  // YD41: açık öteki ekranlar kasa ve cariyi yeniden okusun.
  await veriSurumArtir(env.DB, o.yaghane_id);
  olaylarIcinItele(env, ctx, o, simdi, kodlar);
  const cevap = { hareket: hareketSatiri(await opIleHareket(db, op)) };
  const k = kasaVar && kasa ? await opIleKasa(db, kasa.op) : null;
  if (kasaVar) {
    cevap.kasa = k ? kasaSatiri(k) : null;
  }
  if (veri.tahsilat === true && !hedef) {
    await izOlayiParaYaz(db, o, {
      simdi,
      kod: "TAHSILAT_ALINDI",
      sira_id: siraId,
      kasa_id: k ? Number(k.id) : null,
      islem: "cari",
    });
  }
  return json(cevap, 201);
}

/** Teslim gövdesindeki cari satırları: en çok 8, op_id'ler biçimli ve birbirinden farklı. */
function hareketlerOku(liste, sinir = CARI_HAREKET_EN_COK) {
  if (liste === undefined) {
    return [];
  }
  if (!Array.isArray(liste) || liste.length > sinir) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Teslimde en çok " + sinir + " cari satırı yazılır.");
  }
  const gorulen = new Set();
  return liste.map((h) => {
    if (!h || typeof h !== "object") {
      throw new Hata(400, "GECERSIZ_ISTEK", "Cari satırı geçersiz.");
    }
    const op = opOku(h.op_id);
    if (gorulen.has(op)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Aynı işlem kimliği iki kez gönderildi.");
    }
    gorulen.add(op);
    if (h.tahsilat !== undefined && typeof h.tahsilat !== "boolean") {
      throw new Hata(400, "GECERSIZ_ISTEK", "Tahsilat işareti geçersiz.");
    }
    // tahsilat: nakit / kart / havale ile ödenen TAHSILAT satırı (T4a kasa bağlantısı); veresiye işaretlenmez.
    return { op, sifreli: veriOku(h.veri_sifreli), tahsilat: h.tahsilat === true };
  });
}

/** Teslim isteği gövdeli mi (kasa / cari alanları var mı). Gövdesiz teslim bugünkü gibi çalışır. */
function teslimKasaliMi(veri) {
  return veri.uretici_id !== undefined || veri.hareketler !== undefined || veri.uygulanan_kg_ucret !== undefined;
}

/**
 * Kasalı teslim (kasa_acik = 1 ve goc-cari): TEK db.batch içinde teslim anı, sira.uretici_id, cari satırları ve
 * gerekirse TARIFE_ALTI. Cari satırları ve olay, aynı batch'te teslimin uygulanmasına (teslim = bu an) bağlıdır:
 * teslim uygulanmazsa hiçbiri yazılmaz; bir satır kısıta takılırsa (op_id tekrarı) bütün batch geri döner.
 */
async function teslimKasali(env, o, id, veri, simdi, yazilanOlaylar) {
  if (o.rol !== "ofis") {
    throw new Hata(403, "YETKI_YOK", "Tahsilatlı teslim yalnız ofiste yapılır.");
  }
  if (!(await sutunVar(env.DB, "sira", "teslim"))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_SONUC);
  }
  await gocCariGerekli(env.DB);
  await kasaAcikGerekli(env.DB, o.yaghane_id);
  const ureticiId = kimlikOku(veri.uretici_id, "Üretici");
  if (ureticiId === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Üretici gerekli.");
  }
  const hareketler = hareketlerOku(veri.hareketler,await gocBidonVar(env.DB) ? 40 : CARI_HAREKET_EN_COK);
  const ucret = ucretOku(veri.uygulanan_kg_ucret);
  const db = env.DB;
  // T4a: goc-kasa varsa tahsilat satırlarının kasa satırları da aynı batch'te yazılır. Göç yoksa kasa alanı yok
  // sayılır (T3a akışı aynen). Göç varken kasa alanı hiç gelmezse sayfa eski sürümdür: 409, hiçbir şey yazılmaz.
  let kasa = [];
  if (await gocKasaVar(db)) {
    if (veri.kasa === undefined) {
      throw new Hata(409, "ISTEMCI_ESKI", ISTEMCI_ESKI);
    }
    kasa = teslimKasasiOku(veri.kasa, hareketler);
  }
  if (!(await ureticiVarMi(db, o, ureticiId))) {
    throw new Hata(404, "YOK", "Üretici bulunamadı.");
  }
  for (const h of hareketler) {
    if (await opIleHareket(db, h.op)) {
      throw new Hata(409, "CAKISMA", "Bu cari satırı daha önce yazılmış; teslim uygulanmadı.");
    }
  }
  await kasaOplariBos(db, kasa);
  const s = await db.prepare("SELECT durum, yag_kg, teslim FROM sira WHERE id = ? AND yaghane_id = ?").bind(id, o.yaghane_id).first();
  if (!s) {
    await cakisma(db, o, id);
  }
  if (s.durum === "bitti" && bosIse(s.yag_kg)) {
    throw new Hata(409, "YAG_YOK", "Önce çıkan yağı yaz, sonra teslim et.");
  }
  if (s.teslim != null) {
    await cakisma(db, o, id);
  }
  // Eski istemcilerde alanlar yok. Yeni ofiste gösterilen tartım ve yağ aynı kalmış olmalı.
  let kosul = "";
  const bag = [];
  if (veri.bitis !== undefined) {
    kosul = " AND bitis = ? AND kg = ? AND yag_kg = ?";
    bag.push(veri.bitis, veri.kg, veri.yag_kg);
    if (hareketler.length) {
      kosul += " AND NOT EXISTS (SELECT 1 FROM cari_hareket h WHERE h.sira_id = sira.id AND h.silindi = 0)";
    } else {
      kosul += " AND EXISTS (SELECT 1 FROM cari_hareket h WHERE h.sira_id = sira.id AND h.uretici_id = ? AND h.silindi = 0)";
      bag.push(ureticiId);
    }
  }
  const digerOplar = [...hareketler.map((h) => h.op), ...kasa.map((k) => k.op)];
  // Aynı milisaniyede iki cihaz ön okumayı geçebilir. Yalnız batch içinde
  // negatif anı kullan. Diğer cihaz tamamlanmış (pozitif) teslimi sahiplenemez.
  const teslimSarti = "EXISTS (SELECT 1 FROM sira WHERE id = ? AND yaghane_id = ? AND teslim = -?)";
  // YD19 (Ç3): çevrimdışı tahsilatlı teslim: teslim, cari ve kasa zamanı kayıt anı; kasa günü kayıt anının günü.
  const pz = await paraZamani(db, o, veri, simdi, Hata, kasaGunu);
  const tz = pz.zaman;
  // YD39: stok satırları teslim anına (tz) bağlıdır; çevrimdışı teslimde "şimdi" ile aranınca hiç yazılmıyordu.
  const stokPlan = await teslimStokHazirla(db, o, id, ureticiId, veri, digerOplar, tz, Hata);
  const sorgular = [
    db.prepare(
      "UPDATE sira SET teslim = ?, uretici_id = ? WHERE id = ? AND yaghane_id = ? AND durum = 'bitti' AND teslim IS NULL AND yag_kg IS NOT NULL" + kosul
    ).bind(-tz, ureticiId, id, o.yaghane_id, ...bag),
  ];
  for (const h of hareketler) {
    sorgular.push(
      db.prepare(
        "INSERT INTO cari_hareket (yaghane_id, uretici_id, sira_id, zaman, veri_sifreli, ters_id, kullanici_id, silindi, op_id) " +
          "SELECT ?, ?, ?, ?, ?, NULL, ?, 0, ? WHERE " + teslimSarti
      ).bind(o.yaghane_id, ureticiId, id, tz, h.sifreli, o.kullanici_id, h.op, id, o.yaghane_id, tz)
    );
  }
  // Kasa satırı yalnız kendi cari satırı bu batch'te (teslim anıyla) yazıldıysa yazılır.
  for (const k of kasa) {
    sorgular.push(cariKasaSorgusu(db, o, tz, k, " AND c.zaman = ? AND c.sira_id = ?", [tz, id], pz.gun));
  }
  for (const stSorgu of stokPlan.sorgular) {
    sorgular.push(stSorgu);
  }
  const tarife = await tarifeAltiSorgusu(db, o, id, ucret, simdi, -tz);
  let tarifeYeri = -1;
  if (tarife) {
    tarifeYeri = sorgular.length;
    sorgular.push(tarife);
  }
  sorgular.push(
    db.prepare("UPDATE sira SET teslim = ? WHERE id = ? AND yaghane_id = ? AND teslim = ?")
      .bind(tz, id, o.yaghane_id, -tz)
  );
  const surumSorgu = await veriSurumSorgusu(db, o.yaghane_id);
  if (surumSorgu) {
    sorgular.push(surumSorgu);
  }
  let sonuclar;
  try {
    sonuclar = await db.batch(sorgular);
  } catch (e) {
    if (!kisitHatasi(e)) {
      throw e;
    }
    throw new Hata(409, "CAKISMA", "Cari kaydı çakıştı; teslim uygulanmadı.");
  }
  if (sonuclar[0].meta.changes !== 1) {
    await cakisma(db, o, id);
  }
  if (tarifeYeri >= 0 && sonuclar[tarifeYeri].meta.changes === 1) {
    yazilanOlaylar.push("TARIFE_ALTI");
  }
  const sonuc = { id, durum: "bitti", teslim: tz, uretici_id: ureticiId, cari: hareketler.length };
  if (veri.kasa !== undefined && (await gocKasaVar(db))) {
    sonuc.kasa = kasa.length;
  }
  if (kasa.length > 0) {
    for (const k of kasa) {
      const kRow = await opIleKasa(db, k.op);
      if (kRow) {
        await izOlayiParaYaz(db, o, {
          simdi,
          kod: "TAHSILAT_ALINDI",
          sira_id: id,
          kasa_id: Number(kRow.id),
          islem: "teslim",
        });
      }
    }
  } else if (hareketler.some((h) => h.tahsilat)) {
    await izOlayiParaYaz(db, o, {
      simdi,
      kod: "TAHSILAT_ALINDI",
      sira_id: id,
      islem: "teslim",
    });
  }
  await teslimStokSonrasi(db, o, simdi, stokPlan, yazilanOlaylar, sonuc);
  await izOlayi2Yaz(db, o, { simdi, kod: "TESLIM_EDILDI", sira_id: id });
  return { durum: 200, sonuc };
}

/**
 * Teslimi geri al (30 dk) goc-cari varken: aynı batch'te teslim anı silinir ve o teslimle yazılan cari satırları
 * (sira_id = bu sıra, zaman = teslim anı) silindi = 1 olur. Android /olaylar uyarısı ve bildirim yazılmaz;
 * goc-iz-para.sql uygulanmışsa yalnız Patron "Kim ne yaptı" ekranı için TESLIM_GERI_ALINDI (sira_id) düşer.
 * Bu satırlardan biri ters kayıtla düzeltilmişse geri alma yapılmaz (bakiye bozulmasın).
 */
async function teslimGeriAlKasali(env, o, id, teslimAni, simdi) {
  const db = env.DB;
  const duzeltilmis = await db.prepare(
    "SELECT 1 AS x FROM cari_hareket h WHERE h.yaghane_id = ? AND h.sira_id = ? AND h.zaman = ? AND h.silindi = 0 " +
      "AND EXISTS (SELECT 1 FROM cari_hareket t WHERE t.ters_id = h.id)"
  ).bind(o.yaghane_id, id, teslimAni).first();
  if (duzeltilmis) {
    throw new Hata(409, "DUZELTILMIS", "Bu teslimin cari kaydı düzeltilmiş; teslim geri alınamaz.");
  }
  const sorgular = [
    db.prepare(
      "UPDATE sira SET teslim = NULL WHERE id = ? AND yaghane_id = ? AND teslim = ? " +
      "AND NOT EXISTS (SELECT 1 FROM cari_hareket h JOIN cari_hareket t ON t.ters_id = h.id " +
      "WHERE h.sira_id = sira.id AND h.zaman = sira.teslim AND h.silindi = 0)"
    ).bind(id, o.yaghane_id, teslimAni),
    db.prepare(
      "UPDATE cari_hareket SET silindi = 1 WHERE yaghane_id = ? AND sira_id = ? AND zaman = ? AND silindi = 0 " +
        "AND EXISTS (SELECT 1 FROM sira WHERE id = ? AND yaghane_id = ? AND teslim IS NULL)"
    ).bind(o.yaghane_id, id, teslimAni, id, o.yaghane_id),
  ];
  // T4a: o teslimin kasa satırları da aynı batch'te iptal = 1 olur (Android uyarısı yoktur).
  if (await gocKasaVar(db)) {
    sorgular.push(
      db.prepare(
        "UPDATE kasa_hareket SET iptal = 1, surum = surum + 1 WHERE yaghane_id = ? AND kaynak = 'CARI' AND iptal = 0 " +
          "AND cari_id IN (SELECT id FROM cari_hareket WHERE yaghane_id = ? AND sira_id = ? AND zaman = ?) " +
          "AND EXISTS (SELECT 1 FROM sira WHERE id = ? AND yaghane_id = ? AND teslim IS NULL)"
      ).bind(o.yaghane_id, o.yaghane_id, id, teslimAni, id, o.yaghane_id)
    );
  }
  for (const stGeri of await teslimGeriAlStokSorgulari(db, o, id, teslimAni, Hata)) {
    sorgular.push(stGeri);
  }
  const surumSorgu = await veriSurumSorgusu(db, o.yaghane_id);
  if (surumSorgu) {
    sorgular.push(surumSorgu);
  }
  const sonuclar = await db.batch(sorgular);
  if (sonuclar[0].meta.changes !== 1) {
    await cakisma(db, o, id);
  }
  await izOlayiParaYaz(db, o, {
    simdi,
    kod: "TESLIM_GERI_ALINDI",
    sira_id: id,
  });
}

// ===================================================================== KASA DEFTERİ VE GÜN SONU (T4a)
// Her kasa satırının yönü (G/C), kategorisi, tutarı (kuruş), ödeme şekli, açıklaması ve iptal sebebi; her kapanışın
// rakamları ve notu tarayıcıda fabrika anahtarıyla şifrelenir (veri_sifreli). Sunucu toplam, devir ya da fark
// HESAPLAMAZ. Düz duranlar: kimlik, zaman, kasa günü, kaynak (CARI / MASRAF / GIRIS), cari_id, iptal, sürüm.
// Yazma yalnız ofis (patron da ofis kullanıcısıdır) ve kasa_acik = 1 iken; havuzcu 403. goc-kasa yoksa 503.
// CARI satırlarını yalnız sunucu yazar: teslim ve tahsilat batch'inde, cari satırıyla aynı işlemde.

const GOC_KASA = "Kasa defteri için veritabanı güncellemesi (goc-kasa.sql) henüz uygulanmadı.";
const ISTEMCI_ESKI = "Bu sayfa eski sürüm: kasa kaydı için sayfayı yenileyin. İşlem uygulanmadı.";
const KASA_GUN_DESENI = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const KASA_ELLE_KAYNAKLAR = ["MASRAF", "GIRIS"];
const KASA_LIMIT_VARSAYILAN = 200;
const KASA_LIMIT_EN_COK = 500;
/** Son kapanışlar listesi (?son=N): varsayılan 7, en çok 60. */
export const KAPANIS_SON_VARSAYILAN = 7;
export const KAPANIS_SON_EN_COK = 60;

async function gocKasaGerekli(db) {
  if (!(await gocKasaVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_KASA);
  }
}

/** Kasa uçlarının kapısı: oturum, yalnız ofis (patron dahil; havuzcu 403), goc-cari, goc-kasa. */
async function kasaOturumu(request, env, simdi) {
  const o = await cariOturumu(request, env, simdi);
  await gocKasaGerekli(env.DB);
  return o;
}

/** Bugünkü kasa günü (YYYY-AA-GG): yağhane günüyle aynı tanım (gun_baslangic, Türkiye saati). */
function kasaGunu(o, simdi) {
  return yaghaneGunu(simdi, o.gun_baslangic);
}

/** /gun cevabı için kasa günü: goc-kasa yoksa null (menü kasa sayfalarını göstermez). */
async function kasaGunuAyari(db, o, simdi) {
  if (!(await gocKasaVar(db))) {
    return null;
  }
  return kasaGunu(o, simdi);
}

/** "2026-12-05" biçiminde, takvimde var olan bir gün; değilse 400. */
function gunOku(deger) {
  if (typeof deger !== "string" || !KASA_GUN_DESENI.test(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Gün YYYY-AA-GG biçiminde olmalı.");
  }
  const ms = Date.parse(deger + "T00:00:00Z");
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== deger) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Gün geçersiz.");
  }
  return deger;
}

/** Sorgudaki isteğe bağlı gün: yoksa null. */
function sorguGunu(url, ad) {
  const ham = url.searchParams.get(ad);
  if (ham === null || ham === "") {
    return null;
  }
  return gunOku(ham);
}

/** Sürüm (pozitif tam sayı); zorunluysa ve yoksa 400, değilse null. */
function surumOku(deger, zorunlu) {
  if ((deger === undefined || deger === null) && !zorunlu) {
    return null;
  }
  const n = typeof deger === "number" ? tamSayi(deger, 1, Number.MAX_SAFE_INTEGER) : null;
  if (n === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Sürüm geçersiz.");
  }
  return n;
}

const KASA_ALANLARI =
  "h.id, h.yaghane_id, h.zaman, h.gun, h.veri_sifreli, h.kaynak, h.cari_id, h.iptal, h.surum, h.op_id, " +
  "c.uretici_id, c.sira_id, k.kullanici_adi " +
  "FROM kasa_hareket h " +
  "LEFT JOIN cari_hareket c ON c.id = h.cari_id AND c.yaghane_id = h.yaghane_id " +
  "LEFT JOIN kullanici k ON k.id = h.kullanici_id AND k.yaghane_id = h.yaghane_id";

/** Cevaptaki kasa satırı. uretici_id / sira_id yalnız CARI satırlarında dolu (üretici kartına bağlantı için). */
function kasaSatiri(r) {
  return {
    id: r.id,
    zaman: r.zaman,
    gun: r.gun,
    veri_sifreli: r.veri_sifreli,
    kaynak: r.kaynak,
    cari_id: bosIse(r.cari_id) ? null : r.cari_id,
    uretici_id: bosIse(r.uretici_id) ? null : r.uretici_id,
    sira_id: bosIse(r.sira_id) ? null : r.sira_id,
    iptal: Number(r.iptal) === 1 ? 1 : 0,
    surum: Number(r.surum),
    op_id: r.op_id,
    kullanici_adi: r.kullanici_adi || null,
  };
}

async function opIleKasa(db, op) {
  return db.prepare("SELECT " + KASA_ALANLARI + " WHERE h.op_id = ?").bind(op).first();
}

async function kasaBul(db, o, id) {
  const r = await db.prepare("SELECT " + KASA_ALANLARI + " WHERE h.id = ? AND h.yaghane_id = ?").bind(id, o.yaghane_id).first();
  if (!r) {
    throw new Hata(404, "YOK", "Kasa satırı bulunamadı.");
  }
  return r;
}

/** Elle düzeltme / iptal yalnız MASRAF ve GIRIS satırlarında; CARI 409, iptal edilmiş satır 409. */
function elleDegisirMi(h) {
  if (h.kaynak === "CARI") {
    throw new Hata(409, "CARI_SATIRI", "Bu satır cari tahsilatından geldi; cari kartından ters kayıtla düzeltin.");
  }
  if (Number(h.iptal) === 1) {
    throw new Hata(409, "IPTAL_EDILMIS", "Bu kasa satırı iptal edilmiş; değiştirilemez.");
  }
}

/** Kasa satırı INSERT'ü (CARI): cari satırı aynı batch'te yazıldıysa onun kimliğiyle; yazılmadıysa hiçbir şey. */
function cariKasaSorgusu(db, o, simdi, k, ek, ekBag, gun) {
  // YD19 (Ç3): çevrimdışı kayıtta zaman kayıt anı, gün kayıt anının kasa günü (paraZamani).
  const kasaGun = gun || kasaGunu(o, simdi);
  return db.prepare(
    "INSERT INTO kasa_hareket (yaghane_id, zaman, gun, veri_sifreli, kaynak, cari_id, kullanici_id, iptal, surum, op_id) " +
      "SELECT ?, ?, ?, ?, 'CARI', c.id, ?, 0, 1, ? FROM cari_hareket c WHERE c.op_id = ? AND c.yaghane_id = ?" + ek
  ).bind(o.yaghane_id, simdi, kasaGun, k.sifreli, o.kullanici_id, k.op, k.cariOp, o.yaghane_id, ...ekBag);
}

/** Aynı kasa op_id'si daha önce yazılmışsa 409 (kasa satırları çoğalmaz). */
async function kasaOplariBos(db, satirlar) {
  for (const k of satirlar) {
    if (await opIleKasa(db, k.op)) {
      throw new Hata(409, "CAKISMA", "Bu kasa satırı daha önce yazılmış; işlem uygulanmadı.");
    }
  }
}

/** Tek kasa satırı nesnesi {op_id, veri_sifreli}: yoksa null. */
function tekKasaOku(deger) {
  if (deger === undefined || deger === null) {
    return null;
  }
  if (typeof deger !== "object" || Array.isArray(deger)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Kasa satırı geçersiz.");
  }
  return { op: opOku(deger.op_id), sifreli: veriOku(deger.veri_sifreli) };
}

/**
 * Teslim gövdesindeki kasa satırları [{op_id, cari_op, veri_sifreli}]. Sayı denetimi: tahsilat işaretli (nakit / kart
 * / havale) her cari satırı için TAM BİR kasa satırı; her kasa satırı tahsilat işaretli bir cari satırına bağlı.
 * Sunucu içeriği göremez; denetim istemcinin düz "tahsilat" işaretine ve op_id bağlarına dayanır. Eksik ya da fazla
 * satırda 400 (hiçbir şey yazılmaz).
 */
function teslimKasasiOku(liste, hareketler) {
  if (!Array.isArray(liste) || liste.length > CARI_HAREKET_EN_COK) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Kasa satırları geçersiz.");
  }
  const cariOplari = new Set(hareketler.map((h) => h.op));
  const tahsilatlar = new Set(hareketler.filter((h) => h.tahsilat).map((h) => h.op));
  const gorulen = new Set();
  const bagli = new Set();
  const satirlar = liste.map((k) => {
    if (!k || typeof k !== "object") {
      throw new Hata(400, "GECERSIZ_ISTEK", "Kasa satırı geçersiz.");
    }
    const op = opOku(k.op_id);
    const cariOp = opOku(k.cari_op);
    if (gorulen.has(op) || cariOplari.has(op)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Aynı işlem kimliği iki kez gönderildi.");
    }
    gorulen.add(op);
    if (!tahsilatlar.has(cariOp) || bagli.has(cariOp)) {
      throw new Hata(400, "KASA_SAYISI", "Kasa satırı bir tahsilat satırına bağlı değil; teslim uygulanmadı.");
    }
    bagli.add(cariOp);
    return { op, cariOp, sifreli: veriOku(k.veri_sifreli) };
  });
  if (bagli.size !== tahsilatlar.size) {
    throw new Hata(400, "KASA_SAYISI", "Her tahsilat için bir kasa satırı gerekli; teslim uygulanmadı.");
  }
  return satirlar;
}

/** Bu cari satırının iptal edilmemiş bir kasa satırı var mı (yani ödemeli tahsilat mı). */
async function kasaliCariMi(db, o, cariId) {
  const r = await db.prepare("SELECT 1 AS x FROM kasa_hareket WHERE yaghane_id = ? AND kaynak = 'CARI' AND cari_id = ? AND iptal = 0")
    .bind(o.yaghane_id, cariId)
    .first();
  return Boolean(r);
}

/**
 * GET /api/yaghane/kasa?gun=YYYY-AA-GG | ?bas=YYYY-AA-GG&son=YYYY-AA-GG | ?sonra=<id>&limit=<1..500> | ?cari_id=<id>:
 * şifreli kasa satırları, kimliğe göre eskiden yeniye (iptaller işaretiyle). gun verilirse yalnız o kasa günü;
 * bas/son verilirse o kasa gün aralığı (yine sayfalı); cari_id verilirse o cari satırına bağlı satırlar.
 * Ofis ve patron okur.
 */
async function kasaListesi(request, env, simdi) {
  const o = await kasaOturumu(request, env, simdi);
  const url = new URL(request.url);
  const gun = sorguGunu(url, "gun");
  const bas = sorguGunu(url, "bas");
  const son = sorguGunu(url, "son");
  if (bas !== null && son !== null && bas > son) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Başlangıç tarihi bitiş tarihinden sonra olamaz.");
  }
  const sonra = sorguSayisi(url, "sonra", 0, 0, Number.MAX_SAFE_INTEGER);
  const limit = sorguSayisi(url, "limit", KASA_LIMIT_VARSAYILAN, 1, KASA_LIMIT_EN_COK);
  let sql = "SELECT " + KASA_ALANLARI + " WHERE h.yaghane_id = ? AND h.id > ?";
  const bag = [o.yaghane_id, sonra];
  if (gun !== null) {
    sql += " AND h.gun = ?";
    bag.push(gun);
  } else {
    if (bas !== null) {
      sql += " AND h.gun >= ?";
      bag.push(bas);
    }
    if (son !== null) {
      sql += " AND h.gun <= ?";
      bag.push(son);
    }
  }
  const cariId = sorguSayisi(url, "cari_id", 0, 1, Number.MAX_SAFE_INTEGER);
  if (cariId > 0) {
    sql += " AND h.cari_id = ?";
    bag.push(cariId);
  }
  sql += " ORDER BY h.id LIMIT ?";
  bag.push(limit);
  const r = await env.DB.prepare(sql).bind(...bag).all();
  const liste = (r.results || []).map(kasaSatiri);
  return json({ hareketler: liste, devam: liste.length === limit, kasa_gunu: kasaGunu(o, simdi) });
}

/** POST /api/yaghane/kasa {op_id, kaynak: MASRAF | GIRIS, veri_sifreli}: elle masraf ya da giriş (bugünkü kasa günü). */
async function kasaEkle(request, env, simdi) {
  const o = await kasaOturumu(request, env, simdi);
  await kasaAcikGerekli(env.DB, o.yaghane_id);
  const veri = await govdeOku(request);
  anahtarIziDenetle(request, o, veri, Hata);
  const op = opOku(veri.op_id);
  const sifreli = veriOku(veri.veri_sifreli);
  if (veri.kaynak === "CARI") {
    throw new Hata(400, "GECERSIZ_ISTEK", "Cari tahsilatı kasaya elle yazılmaz; teslimde ya da cari kartında alın.");
  }
  if (!KASA_ELLE_KAYNAKLAR.includes(veri.kaynak)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Kaynak MASRAF ya da GIRIS olmalı.");
  }
  const once = await opIleKasa(env.DB, op);
  if (once) {
    tekrarDenetle(once, o);
    return json({ hareket: kasaSatiri(once), tekrar: true });
  }
  // YD19 (Ç3): çevrimdışı masraf kayıt anının kasa gününe; o gün kapandıysa 409 GUN_KAPANDI (kâtip bugüne yazabilir).
  const pz = await paraZamani(env.DB, o, veri, simdi, Hata, kasaGunu);
  let eklendi = false;
  try {
    await env.DB.prepare(
      "INSERT INTO kasa_hareket (yaghane_id, zaman, gun, veri_sifreli, kaynak, cari_id, kullanici_id, iptal, surum, op_id) " +
        "VALUES (?, ?, ?, ?, ?, NULL, ?, 0, 1, ?)"
    ).bind(o.yaghane_id, pz.zaman, pz.gun, sifreli, veri.kaynak, o.kullanici_id, op).run();
    eklendi = true;
  } catch (e) {
    if (!kisitHatasi(e)) {
      throw e;
    }
  }
  const yeni = await opIleKasa(env.DB, op);
  tekrarDenetle(yeni, o);
  if (eklendi) {
    await veriSurumArtir(env.DB, o.yaghane_id);
    await izOlayiParaYaz(env.DB, o, {
      simdi,
      kod: "MASRAF_EKLENDI",
      kasa_id: Number(yeni.id),
      islem: veri.kaynak === "GIRIS" ? "giris" : "masraf",
    });
  }
  return json({ hareket: kasaSatiri(yeni) }, 201);
}

/**
 * POST /api/yaghane/kasa/:id/duzelt {veri_sifreli, surum}: yalnız MASRAF / GIRIS. İstemci aynı op_id'yi AAD'ye koyarak
 * yeniden şifreler. Son yazan kazanır: istemcinin sürümü güncel değilse de yazılır, sürüm artar ve aynı batch'te
 * KASA_EZILDI olayı (kasa_id, eski = istemcinin sürümü, yeni = yeni sürüm) düşer; ardından patrona içeriksiz itme.
 */
async function kasaDuzelt(request, env, simdi, ctx, id) {
  const o = await kasaOturumu(request, env, simdi);
  await kasaAcikGerekli(env.DB, o.yaghane_id);
  const veri = await govdeOku(request);
  anahtarIziDenetle(request, o, veri, Hata);
  const sifreli = veriOku(veri.veri_sifreli);
  const surum = surumOku(veri.surum, true);
  const db = env.DB;
  elleDegisirMi(await kasaBul(db, o, id));
  const kosul = " WHERE id = ? AND yaghane_id = ? AND iptal = 0 AND kaynak IN ('MASRAF', 'GIRIS')";
  const sorgular = [];
  const olayVar = await gocOlayVar(db);
  if (olayVar) {
    // Olayda tutar yok: yalnız kod, kasa satırının kimliği, iki sürüm numarası ve işlemi yapan kimlik.
    if (await gocIzVar(db)) {
      const kim = olayKimlik(o);
      sorgular.push(
        db.prepare(
          "INSERT INTO olay (yaghane_id, zaman, kod, kasa_id, kullanici_id, eski, yeni, destek, islem, cihaz_id, personel_id) " +
            "SELECT yaghane_id, ?, 'KASA_EZILDI', id, ?, ?, surum + 1, 0, ?, ?, ? FROM kasa_hareket" + kosul + " AND surum <> ?"
        ).bind(simdi, kim.kullanici_id, surum, islemEtiketi(null, kim.nobetsiz), kim.cihaz_id, kim.personel_id, id, o.yaghane_id, surum)
      );
    } else {
      sorgular.push(
        db.prepare(
          "INSERT INTO olay (yaghane_id, zaman, kod, kasa_id, kullanici_id, eski, yeni) " +
            "SELECT yaghane_id, ?, 'KASA_EZILDI', id, ?, ?, surum + 1 FROM kasa_hareket" + kosul + " AND surum <> ?"
        ).bind(simdi, o.kullanici_id, surum, id, o.yaghane_id, surum)
      );
    }
  }
  sorgular.push(db.prepare("UPDATE kasa_hareket SET veri_sifreli = ?, surum = surum + 1" + kosul).bind(sifreli, id, o.yaghane_id));
  const sonuclar = await db.batch(sorgular);
  if (sonuclar[sonuclar.length - 1].meta.changes !== 1) {
    throw new Hata(409, "CAKISMA", "Kasa satırı bu arada değişti; düzeltme uygulanmadı.");
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  const ezildi = olayVar && sonuclar[0].meta.changes === 1;
  if (ezildi) {
    patronIteleGuvenli(env, ctx, o.yaghane_id, simdi, "KASA_EZILDI");
  }
  return json({ hareket: kasaSatiri(await kasaBul(db, o, id)), ezildi });
}

/**
 * POST /api/yaghane/kasa/:id/iptal {veri_sifreli}: yumuşak iptal (satır silinmez). Sebep şifreli içerikte ve
 * zorunludur (istemci denetler; sunucu göremez). Aynı batch'te KASA_SILINDI olayı (kasa_id) ve patrona itme.
 */
async function kasaIptal(request, env, simdi, ctx, id) {
  const o = await kasaOturumu(request, env, simdi);
  await kasaAcikGerekli(env.DB, o.yaghane_id);
  const veri = await govdeOku(request);
  anahtarIziDenetle(request, o, veri, Hata);
  const sifreli = veriOku(veri.veri_sifreli);
  const db = env.DB;
  elleDegisirMi(await kasaBul(db, o, id));
  const kosul = " WHERE id = ? AND yaghane_id = ? AND iptal = 0 AND kaynak IN ('MASRAF', 'GIRIS')";
  const izVar = await gocIzVar(db);
  const kim = olayKimlik(o);
  const olay = izVar
    ? db.prepare(
        "INSERT INTO olay (yaghane_id, zaman, kod, kasa_id, kullanici_id, destek, islem, cihaz_id, personel_id) " +
          "SELECT yaghane_id, ?, 'KASA_SILINDI', id, ?, 0, ?, ?, ? FROM kasa_hareket" + kosul
      ).bind(simdi, kim.kullanici_id, islemEtiketi(null, kim.nobetsiz), kim.cihaz_id, kim.personel_id, id, o.yaghane_id)
    : db.prepare(
        "INSERT INTO olay (yaghane_id, zaman, kod, kasa_id, kullanici_id) SELECT yaghane_id, ?, 'KASA_SILINDI', id, ? FROM kasa_hareket" + kosul
      ).bind(simdi, o.kullanici_id, id, o.yaghane_id);
  const guncelle = db.prepare("UPDATE kasa_hareket SET iptal = 1, veri_sifreli = ?, surum = surum + 1" + kosul).bind(sifreli, id, o.yaghane_id);
  const olayVar = await gocOlayVar(db);
  const r = await olayliYaz(db, [olay], guncelle);
  if (r.meta.changes !== 1) {
    throw new Hata(409, "CAKISMA", "Kasa satırı bu arada değişti; iptal uygulanmadı.");
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  if (olayVar) {
    patronIteleGuvenli(env, ctx, o.yaghane_id, simdi, "KASA_SILINDI");
  }
  return json({ hareket: kasaSatiri(await kasaBul(db, o, id)) });
}

function kapanisSatiri(r) {
  return {
    gun: r.gun,
    veri_sifreli: r.veri_sifreli,
    zaman: r.zaman,
    surum: Number(r.surum),
    kullanici_adi: r.kullanici_adi || null,
  };
}

const KAPANIS_ALANLARI =
  "g.gun, g.veri_sifreli, g.zaman, g.surum, k.kullanici_adi FROM gun_kapanis g " +
  "LEFT JOIN kullanici k ON k.id = g.kullanici_id AND k.yaghane_id = g.yaghane_id";

async function kapanisBul(db, o, gun) {
  return db.prepare("SELECT " + KAPANIS_ALANLARI + " WHERE g.yaghane_id = ? AND g.gun = ?").bind(o.yaghane_id, gun).first();
}

const GOC_KASA_ACILIS = "Açılış devri için veritabanı güncellemesi (goc-kasa-acilis.sql) henüz uygulanmadı.";

const KASA_ACILIS_ALANLARI =
  "a.gun, a.veri_sifreli, a.zaman, a.surum, k.kullanici_adi FROM kasa_acilis a " +
  "LEFT JOIN kullanici k ON k.id = a.kullanici_id AND k.yaghane_id = a.yaghane_id";

async function kasaAcilisBul(db, o, gun) {
  return db.prepare("SELECT " + KASA_ACILIS_ALANLARI + " WHERE a.yaghane_id = ? AND a.gun = ?").bind(o.yaghane_id, gun).first();
}

async function gocKasaAcilisGerekli(db) {
  if (!(await gocKasaAcilisVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_KASA_ACILIS);
  }
}

/**
 * GET /api/yaghane/kasa-acilis?gun=YYYY-AA-GG → {acilis | null, kasa_gunu} (YD17.1 K1).
 * Gün içi şifreli açılış devrini döner; gun_kapanis'e dokunmaz. Ofis ve patron okur.
 */
async function kasaAcilisGetir(request, env, simdi) {
  const o = await kasaOturumu(request, env, simdi);
  await gocKasaAcilisGerekli(env.DB);
  const url = new URL(request.url);
  const bugun = kasaGunu(o, simdi);
  const gun = sorguGunu(url, "gun") || bugun;
  const r = await kasaAcilisBul(env.DB, o, gun);
  return json({ acilis: r ? kapanisSatiri(r) : null, kasa_gunu: bugun });
}

/**
 * POST /api/yaghane/kasa-acilis {gun, veri_sifreli}: gün içi açılış devri kaydı/güncellemesi (YD17.1 K1).
 * AAD: tablo "kasa_acilis", op_id = "kasa_acilis|" + gun. Sunucu tutarı göremez; gun_kapanis'e dokunmaz.
 */
async function kasaAcilisYaz(request, env, simdi) {
  const o = await kasaOturumu(request, env, simdi);
  await kasaAcikGerekli(env.DB, o.yaghane_id);
  await gocKasaAcilisGerekli(env.DB);
  const veri = await govdeOku(request);
  anahtarIziDenetle(request, o, veri, Hata);
  const gun = gunOku(veri.gun);
  const sifreli = veriOku(veri.veri_sifreli);
  if (gun > kasaGunu(o, simdi)) {
    throw new Hata(400, "GELECEK_GUN", "Gelecekteki bir gün için açılış devri kaydedilemez.");
  }
  const db = env.DB;
  const mevcut = await kasaAcilisBul(db, o, gun);
  await db.prepare(
    "INSERT INTO kasa_acilis (yaghane_id, gun, veri_sifreli, kullanici_id, zaman, surum) VALUES (?, ?, ?, ?, ?, 1) " +
      "ON CONFLICT (yaghane_id, gun) DO UPDATE SET " +
      "veri_sifreli = excluded.veri_sifreli, kullanici_id = excluded.kullanici_id, zaman = excluded.zaman, surum = surum + 1"
  ).bind(o.yaghane_id, gun, sifreli, o.kullanici_id, simdi).run();
  await veriSurumArtir(env.DB, o.yaghane_id);
  const guncel = await kasaAcilisBul(db, o, gun);
  await izOlayiParaYaz(db, o, {
    simdi,
    kod: "KASA_ACILIS",
    eski: kapanisGunSayisi(gun),
    yeni: Number(guncel.surum),
    islem: mevcut ? "guncelle" : "ilk",
  });
  return json({ acilis: kapanisSatiri(guncel), guncellendi: Boolean(mevcut) }, mevcut ? 200 : 201);
}

/**
 * GET /api/yaghane/gun-kapanis?gun=YYYY-AA-GG → {kapanis | null}; ?son=N[&once=YYYY-AA-GG] → en yeni N kapanış (gün
 * azalan; once verilirse yalnız o günden önceki günler: devir zinciri için). Ofis ve patron okur.
 */
async function kapanisListesi(request, env, simdi) {
  const o = await kasaOturumu(request, env, simdi);
  const url = new URL(request.url);
  const gun = sorguGunu(url, "gun");
  if (gun !== null) {
    const r = await kapanisBul(env.DB, o, gun);
    return json({ kapanis: r ? kapanisSatiri(r) : null, kasa_gunu: kasaGunu(o, simdi) });
  }
  const son = sorguSayisi(url, "son", KAPANIS_SON_VARSAYILAN, 1, KAPANIS_SON_EN_COK);
  const once = sorguGunu(url, "once");
  let sql = "SELECT " + KAPANIS_ALANLARI + " WHERE g.yaghane_id = ?";
  const bag = [o.yaghane_id];
  if (once !== null) {
    sql += " AND g.gun < ?";
    bag.push(once);
  }
  sql += " ORDER BY g.gun DESC LIMIT ?";
  bag.push(son);
  const r = await env.DB.prepare(sql).bind(...bag).all();
  return json({ kapanislar: (r.results || []).map(kapanisSatiri), kasa_gunu: kasaGunu(o, simdi) });
}

/** KAPANIS_DEGISTI olayının "eski" alanı: kapanış günü sayı olarak (2026-12-05 → 20261205). Tutar değildir. */
function kapanisGunSayisi(gun) {
  return Number(gun.replace(/-/g, ""));
}

/**
 * POST /api/yaghane/gun-kapanis {gun, veri_sifreli, surum?}: gün başına bir kapanış (AAD op_id = "kapanis|" + gün).
 * Gelecekteki güne yazılamaz (400). Gün kapanmışsa yeniden yazım istemcinin onayıyla (surum gönderir) yapılır: son
 * yazan kazanır, sürüm artar ve aynı batch'te KAPANIS_DEGISTI olayı (eski = gün sayısı, yeni = yeni sürüm) düşer,
 * ardından patrona içeriksiz itme. surum gönderilmeden kapanmış güne yazılırsa 409 KAPANIS_VAR (mevcut sürümle).
 */
async function kapanisYaz(request, env, simdi, ctx) {
  const o = await kasaOturumu(request, env, simdi);
  await kasaAcikGerekli(env.DB, o.yaghane_id);
  const veri = await govdeOku(request);
  anahtarIziDenetle(request, o, veri, Hata);
  const gun = gunOku(veri.gun);
  const sifreli = veriOku(veri.veri_sifreli);
  const surum = surumOku(veri.surum, false);
  if (gun > kasaGunu(o, simdi)) {
    throw new Hata(400, "GELECEK_GUN", "Gelecekteki bir gün kapatılamaz.");
  }
  const db = env.DB;
  const mevcut = await kapanisBul(db, o, gun);
  if (!mevcut) {
    const r = await db.prepare(
      "INSERT INTO gun_kapanis (yaghane_id, gun, veri_sifreli, kullanici_id, zaman, surum) VALUES (?, ?, ?, ?, ?, 1) " +
        "ON CONFLICT (yaghane_id, gun) DO NOTHING"
    ).bind(o.yaghane_id, gun, sifreli, o.kullanici_id, simdi).run();
    if (r.meta.changes === 1) {
      await veriSurumArtir(env.DB, o.yaghane_id);
      await izOlayiParaYaz(db, o, {
        simdi,
        kod: "GUN_KAPATILDI",
        eski: kapanisGunSayisi(gun),
        yeni: 1,
      });
      return json({ kapanis: kapanisSatiri(await kapanisBul(db, o, gun)), degisti: false }, 201);
    }
    const yarisan = await kapanisBul(db, o, gun);
    throw new Hata(409, "KAPANIS_VAR", "Bu gün az önce başka bir bilgisayardan kapatıldı.", { surum: Number(yarisan.surum) });
  }
  if (surum === null) {
    throw new Hata(409, "KAPANIS_VAR", "Bu gün zaten kapatılmış; yeniden kapatmak onay ister.", { surum: Number(mevcut.surum) });
  }
  const kosul = " WHERE yaghane_id = ? AND gun = ?";
  const izVar = await gocIzVar(db);
  const kim = olayKimlik(o);
  const olay = izVar
    ? db.prepare(
        "INSERT INTO olay (yaghane_id, zaman, kod, kullanici_id, eski, yeni, destek, islem, cihaz_id, personel_id) " +
          "SELECT yaghane_id, ?, 'KAPANIS_DEGISTI', ?, ?, surum + 1, 0, ?, ?, ? FROM gun_kapanis" + kosul
      ).bind(simdi, kim.kullanici_id, kapanisGunSayisi(gun), islemEtiketi(null, kim.nobetsiz), kim.cihaz_id, kim.personel_id, o.yaghane_id, gun)
    : db.prepare(
        "INSERT INTO olay (yaghane_id, zaman, kod, kullanici_id, eski, yeni) " +
          "SELECT yaghane_id, ?, 'KAPANIS_DEGISTI', ?, ?, surum + 1 FROM gun_kapanis" + kosul
      ).bind(simdi, o.kullanici_id, kapanisGunSayisi(gun), o.yaghane_id, gun);
  const guncelle = db.prepare(
    "UPDATE gun_kapanis SET veri_sifreli = ?, kullanici_id = ?, zaman = ?, surum = surum + 1" + kosul
  ).bind(sifreli, o.kullanici_id, simdi, o.yaghane_id, gun);
  const olayVar = await gocOlayVar(db);
  await olayliYaz(db, [olay], guncelle);
  await veriSurumArtir(env.DB, o.yaghane_id);
  if (olayVar) {
    patronIteleGuvenli(env, ctx, o.yaghane_id, simdi, "KAPANIS_DEGISTI");
  }
  return json({ kapanis: kapanisSatiri(await kapanisBul(db, o, gun)), degisti: true });
}

/** /gun satırlarına eklenecek üretici sütunu (goc-cari varsa). Kokpit beyaz listesi değişmez. */
async function ureticiSutunu(db) {
  return (await sutunVar(db, "sira", "uretici_id")) ? ", uretici_id" : "";
}

/** 0/1 ya da true/false → 0/1; başka değer null. */
function ikiliOku(deger) {
  if (deger === true || deger === 1) {
    return 1;
  }
  if (deger === false || deger === 0) {
    return 0;
  }
  return null;
}

/** Ayar ucunda kasa / teneke / bidon (T3a): yalnız gönderilen alanlar işlenir ve cevaba eklenir. */
async function kasaAyariYaz(db, o, veri, sonuc) {
  if (veri.kasa_acik !== undefined) {
    const acik = ikiliOku(veri.kasa_acik);
    if (acik === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "kasa_acik 0 ya da 1 olmalı.");
    }
    await gocPatronGerekli(db);
    if (acik === 1) {
      await gocCariGerekli(db);
    }
    await db.prepare("UPDATE yaghane SET kasa_acik = ? WHERE id = ?").bind(acik, o.yaghane_id).run();
    sonuc.kasa_acik = acik === 1;
  }
  for (const alan of ["teneke16_kurus", "bidon5_kurus"]) {
    if (veri[alan] === undefined) {
      continue;
    }
    let deger = null;
    if (veri[alan] !== null) {
      deger = typeof veri[alan] === "number" ? tamSayi(veri[alan], 0, KURUS_EN_COK) : null;
      if (deger === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Teneke / bidon fiyatı 0 ile 100.000 TL arasında (kuruş, tam sayı) olmalı.");
      }
    }
    await gocCariGerekli(db);
    await db.prepare("UPDATE yaghane SET " + alan + " = ? WHERE id = ?").bind(deger, o.yaghane_id).run();
    sonuc[alan] = deger;
  }
}

// ===================================================================== KAP (kasa / çuval / dökme)

export const KAPLAR = ["kasa", "cuval", "dokme", "box"];
let kapSutunuVar = false;

/** "kap" sütunu (goc-kap.sql) var mı. Var bulununca hatırlanır; yoksa her seferinde yeniden bakılır (göç gelince açılsın). */
async function kapVarMi(db) {
  if (kapSutunuVar) {
    return true;
  }
  const varMi = await sutunVar(db, "sira", "kap");
  if (varMi) {
    kapSutunuVar = true;
  }
  return varMi;
}

/** Yalnız testler için: göç öncesini taklit ederken hatırlanan bilgiyi siler. */
export function kapOnbellegiSifirla() {
  kapSutunuVar = false;
  sutunOnbellegiSifirla();
}

/** İstekten kap: yoksa kasa. Dökmede adet 0'a çekilir (sayılmaz). */
function kapOku(veri, kasa) {
  const kap = veri.kap === undefined || veri.kap === null || veri.kap === "" ? "kasa" : veri.kap;
  if (!KAPLAR.includes(kap)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Kap kasa, çuval, dökme ya da box olmalı.");
  }
  return { kap, kasa: kap === "dokme" ? 0 : kasa };
}

/** Kap yazımı (göç yoksa sessizce geçilir; box için sira.kap_turu kullanılır, sira yeniden kurulmaz). */
async function kapYaz(db, yaghaneId, id, kap) {
  if (kap === "box") {
    if (!(await sutunVar(db, "sira", "kap_turu"))) {
      throw new Hata(503, "GOC_GEREKLI", "Box kap türü için veritabanı güncellemesi (goc-kabul.sql) henüz uygulanmadı.");
    }
    if (await kapVarMi(db)) {
      await db.prepare("UPDATE sira SET kap = NULL, kap_turu = 'box' WHERE id = ? AND yaghane_id = ?").bind(id, yaghaneId).run();
    } else {
      await db.prepare("UPDATE sira SET kap_turu = 'box' WHERE id = ? AND yaghane_id = ?").bind(id, yaghaneId).run();
    }
    return;
  }
  const kapTuruVar = await sutunVar(db, "sira", "kap_turu");
  if (!(await kapVarMi(db))) {
    return;
  }
  if (kapTuruVar) {
    await db
      .prepare("UPDATE sira SET kap = ?, kap_turu = NULL WHERE id = ? AND yaghane_id = ?")
      .bind(kap === "kasa" ? null : kap, id, yaghaneId)
      .run();
    return;
  }
  await db.prepare("UPDATE sira SET kap = ? WHERE id = ? AND yaghane_id = ?").bind(kap === "kasa" ? null : kap, id, yaghaneId).run();
}

async function satirEkle(db, d, adMaske, getirilen) {
  const temel = "yaghane_id, gun, sira_no, konum, kod, token, ad_sifreli, bul_tuz, bul_ozet, kasa, kg, durum, gelis, tahmin_baslama";
  const yerler = "?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sirada', ?, ?";
  if (getirilen?.adet) {
    const q = db.prepare("INSERT INTO sira ("+temel+",ad_maske,bidon_adet,bidon_lt) VALUES ("+yerler+",?,?,?)")
      .bind(...d,adMaske,getirilen.adet,getirilen.lt);
    const ek = db.prepare("INSERT INTO sira_bidon(sira_id,tur_id,getirilen,litre) " +
      "SELECT s.id,json_extract(j.value,'$.id'),json_extract(j.value,'$.adet'),json_extract(j.value,'$.litre') " +
      "FROM sira s,json_each(?) j WHERE s.yaghane_id=? AND s.token=?")
      .bind(JSON.stringify(getirilen.satir),d[0],d[5]);
    const [r] = await db.batch([q,ek]);
    return r;
  }
  if (adMaske !== null) {
    try {
      return await db.prepare("INSERT INTO sira (" + temel + ", ad_maske) VALUES (" + yerler + ", ?)").bind(...d, adMaske).run();
    } catch (e) {
      if (!/no such column|has no column/i.test(String(e && e.message))) {
        throw e;
      }
    }
  }
  return db.prepare("INSERT INTO sira (" + temel + ") VALUES (" + yerler + ")").bind(...d).run();
}

/**
 * Liste maskesini sonradan yazar (maske özelliğinden önce eklenmiş aktif müşteriler için). Panel adı kendi
 * cihazında çözer, maskeleyip liste anahtarıyla şifreler; sunucu yalnız şifreli biçimi kabul eder. Yalnız bu
 * fabrikanın AKTİF ve maskesi BOŞ satırına yazılır (var olan maskenin üstüne yazılmaz; tekrar gönderim zararsız).
 */
async function maskeYaz(request, env, simdi, id) {
  const o = await oturumGerekli(request, env, simdi);
  const veri = await govdeOku(request);
  anahtarIziDenetle(request, o, veri, Hata);
  if (typeof veri.ad_maske !== "string" || !MASKE_DESENI.test(veri.ad_maske)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Liste maskesi şifreli gelmeli.");
  }
  const r = await env.DB.prepare(
    "UPDATE sira SET ad_maske = ? WHERE id = ? AND yaghane_id = ? AND durum IN " + AKTIF + " AND ad_maske IS NULL"
  ).bind(veri.ad_maske, id, o.yaghane_id).run();
  const yazildi = Number(r.meta && r.meta.changes) > 0;
  if (yazildi) {
    await veriSurumArtir(env.DB, o.yaghane_id);
  }
  return json({ yazildi });
}

/** "TV'de adı görünmesin" işaretini açar ya da kaldırır; yalnız bu fabrikanın satırı, yalnız işaret değişir. */
async function ekranAdYaz(request, env, simdi, id) {
  const o = await oturumGerekli(request, env, simdi);
  const veri = await govdeOku(request);
  if (typeof veri.gizli !== "boolean") {
    throw new Hata(400, "GECERSIZ_ISTEK", "Ekran adı işareti geçersiz.");
  }
  if (!(await gocAdGizliVar(env.DB))) {
    throw new Hata(503, "GOC_GEREKLI", "Bu işaret için veritabanı güncellemesi (goc-ad-gizli.sql) henüz uygulanmadı.");
  }
  const r = await env.DB.prepare("UPDATE sira SET ad_gizli = ? WHERE id = ? AND yaghane_id = ?")
    .bind(veri.gizli ? 1 : null, id, o.yaghane_id)
    .run();
  if (!(Number(r.meta && r.meta.changes) > 0)) {
    throw new Hata(404, "YOK", "Sıra bulunamadı.");
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  return json({ id, ad_gizli: veri.gizli });
}

/** Tahmin isabeti: gün bazında işlem sayısı, mutlak ve işaretli (gerçek - söylenen) dakika toplamı. */
async function isabetYaz(db, yaghaneId, gun, farkMs) {
  const dk = farkMs / 60000;
  const mutlak = Math.abs(dk);
  await db
    .prepare(
      "INSERT INTO isabet (yaghane_id, gun, n, toplam_mutlak_dk, toplam_isaretli_dk) VALUES (?, ?, 1, ?, ?) " +
        "ON CONFLICT(yaghane_id, gun) DO UPDATE SET n = n + 1, " +
        "toplam_mutlak_dk = toplam_mutlak_dk + ?, toplam_isaretli_dk = toplam_isaretli_dk + ?"
    )
    .bind(yaghaneId, gun, mutlak, dk, mutlak, dk)
    .run();
}

/** Son 7 günün isabet özeti: {n, ort_mutlak_dk, ort_isaretli_dk}. Panelde "tahmin tuttu mu?" yanıtı. */
async function isabetOzeti(db, yaghaneId, bugun) {
  const yediOnce = gunGeri(bugun, 7);
  const r = await db
    .prepare(
      "SELECT COALESCE(SUM(n), 0) AS n, COALESCE(SUM(toplam_mutlak_dk), 0) AS m, COALESCE(SUM(toplam_isaretli_dk), 0) AS i " +
        "FROM isabet WHERE yaghane_id = ? AND gun >= ?"
    )
    .bind(yaghaneId, yediOnce)
    .first();
  const n = Number(r?.n || 0);
  if (n === 0) {
    return { n: 0, ort_mutlak_dk: null, ort_isaretli_dk: null };
  }
  return {
    n,
    ort_mutlak_dk: Math.round(Number(r.m) / n),
    ort_isaretli_dk: Math.round(Number(r.i) / n),
  };
}

async function satirGetir(db, o, id) {
  const teslimSutun = (await sutunVar(db, "sira", "teslim")) ? ", teslim" : "";
  return db
    .prepare("SELECT id, gun, durum, konum, kg, bitis, yag_kg" + teslimSutun + " FROM sira WHERE id = ? AND yaghane_id = ?")
    .bind(id, o.yaghane_id)
    .first();
}

const DURUM_ADI = { sirada: "sırada", isleniyor: "işleniyor", bitti: "bitti", iptal: "iptal edildi" };

async function cakisma(db, o, id) {
  const s = await satirGetir(db, o, id);
  if (!s) {
    throw new Hata(404, "YOK", "Bu müşteri bulunamadı.");
  }
  const mesaj = "Bu müşteri şu an " + DURUM_ADI[s.durum] + "; işlem uygulanmadı.";
  throw new Hata(409, "CAKISMA", mesaj, { simdiki: { durum: s.durum } });
}

/**
 * Yağ yazıldıktan sonra RANDIMAN denetimi (Faz 3). Olay yazılırsa kodu listeye eklenir (itme için). Denetim hatası
 * yağ yazımını bozmaz: yutulur, yağ zaten yazıldı.
 */
async function randimanYaz(env, o, id, simdi, yazilanOlaylar) {
  let yazildi = false;
  try {
    yazildi = await randimanDenetle(env.DB, o.yaghane_id, id, simdi, o);
  } catch {
    yazildi = false;
  }
  if (yazildi) {
    yazilanOlaylar.push("RANDIMAN");
  }
}

async function durumIslemi(request, env, simdi, id, islem, ctx) {
  const o = await oturumGerekli(request, env, simdi);
  // Kasalı teslim (T3a) şifreli cari satırları taşır: yalnız teslimde gövde sınırı daha geniştir.
  // YD17: kilo düzeltmesi şifreli cari düzeltme satırı ve şifreli sebep taşıyabilir; gövde sınırı teslimdeki gibidir.
  const veri = await govdeOku(request, islem === "teslim" || islem === "duzelt" ? CARI_GOVDE_SINIRI : GOVDE_SINIRI);
  destekGovdeDenetle(o, islem, veri, Hata);
  cihazGovdeDenetle(o, islem, veri, Hata);
  if (o.cihaz_rol === "havuz" && islem === "bitti") {
    const { goz } = await gozGunAlani(env.DB, o.yaghane_id, true, null);
    if (!goz || goz.atama.filter(a => a.sira_id === id).length > 1) {
      throw new Hata(403, "CIHAZ_YASAK", "Bu cihaz bu sıkımı bitiremez.");
    }
  }
  anahtarIziDenetle(request, o, veri, Hata);
  // Bu istekte yazılan denetim olaylarının kodları (Faz 3): olay kaydından SONRA patron itilir. Tekrar eden
  // (op_id ile kaydedilmiş) istek iş gövdesini çalıştırmaz; böylece aynı olay için ikinci itme gitmez.
  const yazilanOlaylar = [];
  const cevap = await tekSefer(env, o, veri, simdi, async () => {
    if (islem === "baslat") {
      const once = await env.DB.prepare("SELECT gun, tahmin_baslama FROM sira WHERE id = ? AND yaghane_id = ?")
        .bind(id, o.yaghane_id)
        .first();
      // YD3: isteğe bağlı havuz / malaksör gözü (goc-istasyon.sql). Denetim yazımdan önce; göç yoksa yok sayılır.
      const yer = await baslatYeriOku(env.DB, o, veri, Hata);
      // YD17 (M2): panel hattı boş görüyorsa hat_bos: true gönderir; o anda işlenen varsa (bayat liste, çift dokunuş)
      // başlatma uygulanmaz (409 HAT_DOLU). Koşul aynı UPDATE içinde: arada başka başlatma araya giremez.
      // hat_bos göndermeyen istemci (havuzcu, istasyon, çok havuzlu akış) bugünkü gibi çalışır.
      const hatBos = veri.hat_bos === true;
      let hatKosulu = hatBos ? " AND NOT EXISTS (SELECT 1 FROM sira h WHERE h.yaghane_id = ? AND h.durum = 'isleniyor')" : "";
      const hatBag = hatBos ? [o.yaghane_id] : [];
      if (veri.onunde !== undefined) {
        hatKosulu += " AND konum = ? AND kg = ? AND (SELECT COUNT(*) FROM sira h WHERE h.yaghane_id = sira.yaghane_id AND h.durum = 'sirada' AND h.konum < sira.konum) = ?";
        hatBag.push(veri.konum, veri.kg, veri.onunde);
      }
      const temizle = await havuzSifirla(env.DB);
      const r = yer
        ? await env.DB.prepare(
            "UPDATE sira SET durum = 'isleniyor', baslama = ?, havuz_no = ?, goz_no = ?" + temizle + " WHERE id = ? AND yaghane_id = ? AND durum = 'sirada'" + hatKosulu
          ).bind(simdi, yer.havuz_no, yer.goz_no, id, o.yaghane_id, ...hatBag).run()
        : await env.DB.prepare(
            "UPDATE sira SET durum = 'isleniyor', baslama = ?" + temizle + " WHERE id = ? AND yaghane_id = ? AND durum = 'sirada'" + hatKosulu
          ).bind(simdi, id, o.yaghane_id, ...hatBag).run();
      if (r.meta.changes !== 1) {
        const once = await satirGetir(env.DB, o, id);
        if (veri.onunde !== undefined && once && once.durum === "sirada") {
          throw new Hata(409, "CAKISMA", "Sıra veya hat değişti. Listeyi kontrol edip yeniden başlatın.");
        }
        if (hatBos && once && once.durum === "sirada") {
          throw new Hata(409, "HAT_DOLU", "Hatta işlenen var; başlatma uygulanmadı. Liste yenilendi.");
        }
        await cakisma(env.DB, o, id);
      }
      // İsabet: çiftçiye söylenen başlama ile gerçek başlama farkı (op_id ile korunduğu için iki kez sayılmaz).
      if (once && once.tahmin_baslama !== null && once.tahmin_baslama !== undefined) {
        await isabetYaz(env.DB, o.yaghane_id, once.gun, simdi - Number(once.tahmin_baslama));
      }
      await veriSurumArtir(env.DB, o.yaghane_id);
      if (yer) {
        return { durum: 200, sonuc: { id, durum: "isleniyor", havuz_no: yer.havuz_no, goz_no: yer.goz_no } };
      }
      return { durum: 200, sonuc: { id, durum: "isleniyor" } };
    }
    if (islem === "bitti") {
      // Yoğun saatte havuzcu tek dokunuşla bitirir; yağ litresi isteğe bağlıdır, sonradan "yag" ile yazılır.
      const s = await satirGetir(env.DB, o, id);
      const yagVar = yagGeldi(veri.yag_kg);
      const yag = s && yagVar ? sayi(veri.yag_kg, 0.1, Number(s.kg)) : null;
      if (s && s.durum === "isleniyor" && yagVar && yag === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Yağ miktarı 0 ile zeytin kilosu arasında olmalı.");
      }
      const asit = asitOku(veri);
      const dolumVar = await gocDolumVar(env.DB);
      const dolum2Var = dolumVar ? await gocDolum2Var(env.DB) : false;
      let dolumVeri = null;
      if (s && s.durum === "isleniyor" && dolumVar && veri.dolum !== undefined && veri.dolum !== null) {
        const bidonLt = await yesilBidonLtOku(env.DB, o.yaghane_id);
        dolumVeri = await turDolumOku(env.DB,o,id,veri,yag,bidonLt,Hata,dolum2Var);
      }
      let baslama = veri.baslama;
      if (veri.baslat_op !== undefined) {
        const kayit = await env.DB.prepare(
          "SELECT sonuc, zaman FROM islem_kaydi WHERE yaghane_id = ? AND op_id = ? AND durum = 200"
        ).bind(o.yaghane_id, opOku(veri.baslat_op)).first();
        const onceki = kayit && JSON.parse(kayit.sonuc);
        if (onceki?.id !== id || onceki.durum !== "isleniyor") {
          throw new Hata(409, "CAKISMA", "Bekleyen başlatma doğrulanamadı. Sıkımı kontrol edin.");
        }
        baslama = kayit.zaman;
      }
      const kontrol = baslama != null;
      const kosul = kontrol ? " AND baslama = ? AND kg = ?" : "";
      const bag = kontrol ? [baslama, veri.kg] : [];
      const r = await env.DB.prepare(
        "UPDATE sira SET durum = 'bitti', bitis = ?, yag_kg = ? WHERE id = ? AND yaghane_id = ? AND durum = 'isleniyor'" + kosul
      ).bind(simdi, yag, id, o.yaghane_id, ...bag).run();
      if (r.meta.changes !== 1) {
        await cakisma(env.DB, o, id);
      }
      if (yag !== null) {
        await sonucEkYaz(env, o, id, yag, asit);
        if (dolumVeri) {
          await dolumKaydet(env.DB, o, id, dolumVeri, simdi);
        }
        if (dolumVar) {
          await dolumOlayiYaz(env.DB, o, {
            simdi,
            kod: "YAG_GIRILDI",
            sira_id: id,
            eski: dolumVeri && dolumVeri.fark_lt !== 0 ? dolumVeri.fark_lt : null,
            yeni: yag,
            farkOnaylandi: Boolean(dolumVeri && dolumVeri.fark_onaylandi),
          });
        }
        await randimanYaz(env, o, id, simdi, yazilanOlaylar);
      }
      const cikti = { id, durum: "bitti", yag_kg: yag, bitis: simdi };
      if (dolumVeri) {
        cikti.dolum = dolumVeri;
      }
      if (s && s.gun) {
        await siraGunOzetGuncelle(env.DB, o.yaghane_id, s.gun, yaghaneGunu(simdi, o.gun_baslangic), { veriSurum: true });
      } else {
        await veriSurumArtir(env.DB, o.yaghane_id);
      }
      return { durum: 200, sonuc: cikti };
    }
    if (islem === "yag") {
      // Biten müşterinin yağ litresi sonradan yazılır ya da düzeltilir (yalnız "bitti" satırında).
      const s = await satirGetir(env.DB, o, id);
      if (!s || s.durum !== "bitti") {
        await cakisma(env.DB, o, id);
      }
      const dolumVar = await gocDolumVar(env.DB);
      const mevcutDolum = dolumVar ? await dolumOkuSatir(env.DB, o.yaghane_id, id) : null;
      if (dolumVar && o.cihaz_rol === "dolum") {
        const kabulAcik = await kabulAcikMi(env.DB, o.yaghane_id);
        dolumDuzeltmeDenetle(o, s, mevcutDolum, kabulAcik, simdi, Hata);
      }
      const yag = sayi(veri.yag_kg, 0.1, Number(s.kg));
      if (yag === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Yağ miktarı 0 ile zeytin kilosu arasında olmalı.");
      }
      const asit = asitOku(veri);
      const dolum2Var = dolumVar ? await gocDolum2Var(env.DB) : false;
      let dolumVeri = null;
      if (dolumVar && veri.dolum !== undefined && veri.dolum !== null) {
        const bidonLt = await yesilBidonLtOku(env.DB, o.yaghane_id);
        dolumVeri = await turDolumOku(env.DB,o,id,veri,yag,bidonLt,Hata,dolum2Var);
      }
      const eskiYag = bosIse(s.yag_kg) ? null : Number(s.yag_kg);
      const bag = [];
      let kosul = "";
      if (veri.bitis !== undefined) {
        kosul = " AND bitis = ? AND yag_kg IS ? AND kg = ?";
        bag.push(veri.bitis, veri.eski_yag ?? null, veri.kg);
        if (await sutunVar(env.DB, "sira", "teslim")) {
          kosul += " AND teslim IS NULL";
        }
      }
      const r = await env.DB.prepare(
        "UPDATE sira SET yag_kg = ? WHERE id = ? AND yaghane_id = ? AND durum = 'bitti'" + kosul
      ).bind(yag, id, o.yaghane_id, ...bag).run();
      if (r.meta.changes !== 1) {
        await cakisma(env.DB, o, id);
      }
      await sonucEkYaz(env, o, id, yag, asit);
      if (dolumVeri) {
        await dolumKaydet(env.DB, o, id, dolumVeri, simdi);
      } else if (dolumVar) {
        await dolumTankEsitle(env.DB, o.yaghane_id, id, yag);
      }
      if (dolumVar) {
        if (eskiYag === null) {
          await dolumOlayiYaz(env.DB, o, {
            simdi,
            kod: "YAG_GIRILDI",
            sira_id: id,
            eski: dolumVeri && dolumVeri.fark_lt !== 0 ? dolumVeri.fark_lt : null,
            yeni: yag,
            farkOnaylandi: Boolean(dolumVeri && dolumVeri.fark_onaylandi),
          });
        } else {
          await dolumOlayiYaz(env.DB, o, {
            simdi,
            kod: "YAG_DUZELTILDI",
            sira_id: id,
            eski: eskiYag,
            yeni: yag,
            farkOnaylandi: Boolean(dolumVeri && dolumVeri.fark_onaylandi),
          });
        }
      }
      await randimanYaz(env, o, id, simdi, yazilanOlaylar);
      if (s && s.gun) {
        await siraGunOzetGuncelle(env.DB, o.yaghane_id, s.gun, yaghaneGunu(simdi, o.gun_baslangic), { veriSurum: true });
      } else {
        await veriSurumArtir(env.DB, o.yaghane_id);
      }
      const cikti = { id, durum: "bitti", yag_kg: yag };
      if (dolumVeri) {
        cikti.dolum = dolumVeri;
      }
      return { durum: 200, sonuc: cikti };
    }
    if (islem === "iptal") {
      // Çevrimdışı kuyruktan gelen iptal, havuzcunun o an gördüğü durumu taşır ("beklenen"). Bu arada başka
      // cihaz durumu değiştirdiyse (ör. ofis başlattı) iptal uygulanmaz: sunucu kazanır, havuzcuya söylenir.
      let kosul = "durum IN " + AKTIF;
      if (veri.beklenen === "sirada" || veri.beklenen === "isleniyor") {
        kosul = "durum = '" + veri.beklenen + "'";
      }
      // Denetim olayı (goc-olay.sql): güncellemeden ÖNCE, aynı batch'te ve AYNI koşulla yazılır; işlem içinde ikisi
      // aynı durumu görür, iptal uygulanmazsa olay da yazılmaz.
      const izVar = await gocIzVar(env.DB);
      const kim = olayKimlik(o);
      const olay = izVar
        ? env.DB.prepare(
            "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kullanici_id, eski, destek, islem, cihaz_id, personel_id) " +
              "SELECT yaghane_id, ?, 'IPTAL', id, ?, kg, 0, ?, ?, ? FROM sira WHERE id = ? AND yaghane_id = ? AND " + kosul
          ).bind(simdi, kim.kullanici_id, islemEtiketi(null, kim.nobetsiz), kim.cihaz_id, kim.personel_id, id, o.yaghane_id)
        : env.DB.prepare(
            "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kullanici_id, eski) " +
              "SELECT yaghane_id, ?, 'IPTAL', id, ?, kg FROM sira WHERE id = ? AND yaghane_id = ? AND " + kosul
          ).bind(simdi, o.kullanici_id, id, o.yaghane_id);
      const guncelle = env.DB.prepare(
        "UPDATE sira SET durum = 'iptal', bitis = ? WHERE id = ? AND yaghane_id = ? AND " + kosul
      ).bind(simdi, id, o.yaghane_id);
      const olayVar = await gocOlayVar(env.DB);
      const r = await olayliYaz(env.DB, [olay], guncelle);
      if (r.meta.changes !== 1) {
        await cakisma(env.DB, o, id);
      }
      if (olayVar) {
        yazilanOlaylar.push("IPTAL");
      }
      await veriSurumArtir(env.DB, o.yaghane_id);
      return { durum: 200, sonuc: { id, durum: "iptal" } };
    }
    if (islem === "geri") {
      return geriAl(env, o, veri, id, simdi);
    }
    if (islem === "duzelt") {
      return kayitDuzelt(env, o, veri, id, simdi, yazilanOlaylar);
    }
    if (islem === "teslim") {
      // Gövdesiz (yalnız op_id) teslim bugünkü gibi; uretici_id / hareketler gelirse kasalı teslim (T3a).
      if (teslimKasaliMi(veri)) {
        return teslimKasali(env, o, id, veri, simdi, yazilanOlaylar);
      }
      await parasizTeslimYasak(env.DB, o);
      return teslimEt(env, o, id, simdi, veri);
    }
    return tasi(env, o, veri, id);
  });
  // Patron bildirimi (Faz 3): olay yazıldıysa, kayıttan SONRA içeriksiz itme. Cevabı bloklamaz (waitUntil).
  if (yazilanOlaylar.length > 0) {
    patronIteleGuvenli(env, ctx, o.yaghane_id, simdi, yazilanOlaylar[yazilanOlaylar.length - 1]);
  }
  // Sıra değişti (yağ yazımı hariç): eşiğe inen çiftçilere haber at. Cevabı bloklamaz (waitUntil).
  if (islem !== "yag" && islem !== "teslim") {
    bildirimTetikleGuvenli(env, ctx, o.yaghane_id, simdi);
  }
  // Yağ yazıldıysa (sonradan ya da Bitti'yle birlikte) çiftçiye "Yağın hazır".
  if (islem === "yag" || islem === "bitti") {
    const is = yagBildir(env, o.yaghane_id, id, simdi).catch(() => {});
    if (ctx && typeof ctx.waitUntil === "function") {
      ctx.waitUntil(is);
    }
  }
  await smsSiraDegistiGuvenli(env, ctx, o.yaghane_id, id, islem, simdi, cevap.status);
  return cevap;
}

/** Kantar cihazının kendi kaydını 10 dk içinde düzeltme kapısı (YD15). */
function kantarDuzeltmeDenetle(o, s, simdi) {
  if (o.cihaz_rol !== "kantar") {
    return;
  }
  if (s.durum !== "sirada") {
    throw new Hata(409, "CAKISMA", "Bu kayıt artık sırada değil; düzeltmeyi ofis yapar.");
  }
  if (bosIse(s.olusturan_cihaz_id) || Number(s.olusturan_cihaz_id) !== Number(o.cihaz_id)) {
    throw new Hata(403, "BASKA_CIHAZ", "Bu kaydı başka bir cihaz oluşturdu; düzeltmeyi ofis yapar.");
  }
  if (o.cihaz_ortak) {
    if (!o.personel_id) {
      throw new Hata(409, "NOBET_GEREKLI", "Önce nöbet başlatın (kartınızı okutun).");
    }
    if (bosIse(s.olusturan_personel_id) || Number(s.olusturan_personel_id) !== Number(o.personel_id)) {
      throw new Hata(403, "BASKA_PERSONEL", "Bu kayıt başka nöbete ait; düzeltmeyi ofis yapar.");
    }
  }
  const olusturmaMs = !bosIse(s.olusturma) ? Number(s.olusturma) : Number(s.gelis);
  if (!(olusturmaMs + DUZELTME_SURESI_MS > simdi)) {
    throw new Hata(403, "DUZELTME_SURESI_DOLDU", DUZELTME_SURESI_MESAJ);
  }
}

/** KAYIT_DUZELTILDI olayının islem bayrakları (yalnız küçük harf ve alt çizgi, ≤ 24 krk). */
function duzeltmeBayraklari(b) {
  const parcalar = [];
  if (b.kiloDegisti) {
    parcalar.push("kilo");
  }
  if (b.adDegisti) {
    parcalar.push("ad");
  }
  if (b.detayDegisti) {
    parcalar.push("detay");
  }
  if (b.smsGonderilmisti) {
    parcalar.push("sms");
  }
  if (parcalar.length === 0) {
    parcalar.push("diger");
  }
  return parcalar.join("_");
}

const SEBEP_DESENI = /^1\.[A-Za-z0-9_-]{38,598}$/;

/**
 * YD17 (M1): kilo değişikliğinde cari düzeltme satırı. Sıranın geri alınmamış cari satırı varken kilo değişirse
 * {op_id, uretici_id, veri_sifreli} zorunludur (yoksa 409 CARI_DUZELTME_GEREKLI, hiçbir şey yazılmaz). Tutar ve yön
 * şifrelidir; sunucu yalnız üreticinin sıranın cari satırlarındaki üreticiyle aynı olduğunu denetler.
 */
async function kiloCariDuzeltmeOku(db, o, veri, siraId, kiloDegisti) {
  const geldi = veri.cari_duzeltme !== undefined && veri.cari_duzeltme !== null;
  const cariVar = kiloDegisti || geldi ? await siraCariSatiriVar(db, o.yaghane_id, siraId) : false;
  if (!geldi) {
    if (kiloDegisti && cariVar) {
      throw new Hata(409, "CARI_DUZELTME_GEREKLI", CARI_DUZELTME_GEREKLI_MESAJI);
    }
    return null;
  }
  const c = veri.cari_duzeltme;
  if (typeof c !== "object" || Array.isArray(c)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Cari düzeltme satırı geçersiz.");
  }
  if (!kiloDegisti || !cariVar) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Cari düzeltme satırı yalnız cari kaydı olan bir sırada kilo değişince yazılır.");
  }
  if (o.rol !== "ofis" || (o.cihaz_rol && o.cihaz_rol !== "ofis")) {
    throw new Hata(403, "YETKI_YOK", "Cari düzeltmesini yalnız ofis yazar.");
  }
  const op = opOku(c.op_id);
  if (op === veri.op_id) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Aynı işlem kimliği iki kez gönderildi.");
  }
  const ureticiId = kimlikOku(c.uretici_id, "Üretici");
  const sahip = await db
    .prepare("SELECT uretici_id FROM cari_hareket WHERE yaghane_id = ? AND sira_id = ? AND silindi = 0 ORDER BY id ASC LIMIT 1")
    .bind(o.yaghane_id, siraId)
    .first();
  if (ureticiId === null || !sahip || Number(sahip.uretici_id) !== ureticiId) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Düzeltme, sıranın cari kayıtlarındaki üreticiye yazılır.");
  }
  return { op, ureticiId, veriSifreli: veriOku(c.veri_sifreli) };
}

/**
 * YD17 (M1): kilo düzeltmesinin şifreli sebebi. İstemci (ofis formu) her kilo değişikliğinde gönderir; kantar
 * istasyonu göndermez (karar: kantarda sebep yok), bu yüzden sunucu zorunlu tutmaz. Göç (goc-duzeltme-sebep.sql) ya da
 * iz kaydı (goc-iz.sql) yoksa ya da kilo değişmediyse yok sayılır.
 */
async function duzeltmeSebebiOku(db, veri, kiloDegisti, izVar) {
  const ham = veri.sebep_sifreli;
  if (ham === undefined || ham === null || ham === "") {
    return null;
  }
  if (typeof ham !== "string" || !SEBEP_DESENI.test(ham)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Düzeltme sebebi şifreli gelmeli.");
  }
  if (!kiloDegisti || !izVar || !(await gocDuzeltmeSebepVar(db))) {
    return null;
  }
  return ham;
}

/** Düzeltme isteğindeki kap ve kasa sayısını okur ('box' desteği dahil). */
function duzeltmeKapOku(veri, kabulVar) {
  if (veri.kap === "box") {
    if (!kabulVar) {
      throw new Hata(503, "GOC_GEREKLI", "Box kap türü için veritabanı güncellemesi (goc-kabul.sql) henüz uygulanmadı.");
    }
    const kasa = tamSayi(veri.kasa, 1, 500);
    if (kasa === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Box adedi 1 ile 500 arasında olmalı.");
    }
    return { kap: "box", kasa };
  }
  const kasaGelen = tamSayi(veri.kasa === undefined && veri.kap === "dokme" ? 0 : veri.kasa, 0, 500);
  if (kasaGelen === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Kasa ve kilo gerekli.");
  }
  return kapOku(veri, kasaGelen);
}

/** Düzeltme isteğindeki brüt/dara ve net kiloyu doğrular. */
function duzeltmeTartimOku(veri, s, kap, kasa, kantarVar) {
  const brutGeldi = Object.prototype.hasOwnProperty.call(veri, "brut_kg");
  const daraGeldi = Object.prototype.hasOwnProperty.call(veri, "dara_kg");
  if (!brutGeldi && !daraGeldi) {
    const kg = sayi(veri.kg, 1, 100000);
    if (kg === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Kasa ve kilo gerekli.");
    }
    return { kg, tartimDegisti: false, brut: null, dara: null };
  }
  if (!kantarVar) {
    throw new Hata(503, "GOC_GEREKLI", "Kantar sütunları (goc-kantar.sql) henüz uygulanmadı.");
  }
  let brut = !bosIse(s.brut_kg) ? Number(s.brut_kg) : null;
  if (brutGeldi) {
    if (veri.brut_kg === null || veri.brut_kg === "") {
      brut = null;
    } else {
      brut = sayi(veri.brut_kg, 1, 200000);
      if (brut === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Brüt kilo 1 ile 200.000 kg arasında olmalı.");
      }
    }
  }
  let dara = !bosIse(s.dara_kg) ? Number(s.dara_kg) : null;
  if (daraGeldi) {
    if (veri.dara_kg === null || veri.dara_kg === "") {
      dara = null;
    } else {
      const ust = brut !== null ? brut : 200000;
      dara = sayi(veri.dara_kg, 0, ust);
      if (dara === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Dara 0 ile brüt kilo arasında olmalı.");
      }
    }
  }
  let hesapKg = null;
  if (brut !== null && dara !== null) {
    if (dara >= brut) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Dara brüt kilodan küçük olmalı.");
    }
    hesapKg = yuvarla2(brut - dara);
  } else if (kap === "dokme" && brut !== null && dara === null) {
    hesapKg = brut;
  }
  let kg;
  if (veri.kg !== undefined && veri.kg !== null && veri.kg !== "") {
    kg = sayi(veri.kg, 1, 100000);
    if (kg === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Net zeytin kilosu 1 ile 100.000 kg arasında olmalı.");
    }
    if (hesapKg !== null && Math.abs(kg - hesapKg) > 0.05) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Net kilo brüt ve dara ile uyuşmuyor.");
    }
  } else {
    kg = sayi(hesapKg, 1, 100000);
    if (kg === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Net zeytin kilosu 1 ile 100.000 kg arasında olmalı.");
    }
  }
  return { kg, tartimDegisti: true, brut, dara };
}

/** Düzeltme isteğindeki geldiği yer, bidon, son2 ve üretici alanlarını doğrular. */
async function duzeltmeEkAlanlarOku(env, o, veri, s, kabulVar) {
  const out = {
    yerDegisti: false,
    yerSifreli: null,
    bidonDegisti: false,
    bidonAdet: null,
    bidonLt: null,
    son2Degisti: false,
    bulTuz: null,
    bulOz: null,
    ureticiDegisti: false,
    ureticiId: null,
  };
  if (veri.yer_degisti === true || Object.prototype.hasOwnProperty.call(veri, "yer_sifreli")) {
    if (!kabulVar) {
      throw new Hata(503, "GOC_GEREKLI", "Geldiği yer için veritabanı güncellemesi (goc-kabul.sql) henüz uygulanmadı.");
    }
    out.yerDegisti = true;
    if (!bosIse(veri.yer_sifreli) && veri.yer_sifreli !== "") {
      if (typeof veri.yer_sifreli !== "string" || !YER_DESENI.test(veri.yer_sifreli)) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Geldiği yer şifreli gelmeli.");
      }
      out.yerSifreli = veri.yer_sifreli;
    }
  }
  const bidonGeldi =
    veri.bidon_degisti === true ||
    Object.prototype.hasOwnProperty.call(veri, "bidon_adet") ||
    Object.prototype.hasOwnProperty.call(veri, "bidon_lt");
  if (bidonGeldi) {
    if (!kabulVar) {
      throw new Hata(503, "GOC_GEREKLI", "Bidon bilgisi için veritabanı güncellemesi (goc-kabul.sql) henüz uygulanmadı.");
    }
    out.bidonDegisti = true;
    const adetBos = bosIse(veri.bidon_adet) || veri.bidon_adet === "";
    const ltBos = bosIse(veri.bidon_lt) || veri.bidon_lt === "";
    if (!adetBos || !ltBos) {
      if (adetBos !== ltBos) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Getirilen bidon için adet ve litre birlikte girilmeli.");
      }
      const adet = tamSayi(veri.bidon_adet, 1, 200);
      const lt = sayi(veri.bidon_lt, 0.5, 1000);
      if (adet === null || lt === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Bidon adedi ya da litresi geçersiz.");
      }
      out.bidonAdet = adet;
      out.bidonLt = lt;
    }
  }
  if (Object.prototype.hasOwnProperty.call(veri, "son2")) {
    out.son2Degisti = true;
    if (!bosIse(veri.son2) && veri.son2 !== "") {
      if (typeof veri.son2 !== "string" || !/^[0-9]{2}$/.test(veri.son2)) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Telefonun son iki hanesi geçersiz.");
      }
      out.bulTuz = b64u(rastgele(16));
      out.bulOz = await bulOzeti(gizliTuz(env), out.bulTuz, s.kod, veri.son2);
    }
  }
  if (Object.prototype.hasOwnProperty.call(veri, "uretici_id")) {
    out.ureticiDegisti = true;
    if (!bosIse(veri.uretici_id) && veri.uretici_id !== "") {
      const uid = kimlikOku(veri.uretici_id, "Üretici");
      if (!(await sutunVar(env.DB, "sira", "uretici_id")) || !(await gocCariVar(env.DB))) {
        throw new Hata(503, "GOC_GEREKLI", GOC_CARI);
      }
      if (!(await ureticiVarMi(env.DB, o, uid))) {
        throw new Hata(404, "YOK", "Üretici bulunamadı.");
      }
      out.ureticiId = uid;
    }
  }
  return out;
}

/**
 * Kayıt düzeltme: kasa/kap, kilo, (dökmede) brüt/dara, köy, bidon, telefon özeti ve (istenirse) isim.
 * İsim yalnız şifreli gelir; ad_degisti=true ise ad_sifreli ve ad_maske birlikte yazılır (null = isim silindi).
 * Biten satırda kilo yağdan az olamaz. İptal satırı düzeltilmez.
 * YD15: kantar cihazı yalnız kendi oluşturduğu, sırada bekleyen ve 10 dk dolmamış kayıtları düzeltebilir;
 * ofis süresizdir. Her düzeltmede duzeltme_no +1 artar ve KAYIT_DUZELTILDI olayı yazılır.
 */
async function kayitDuzelt(env, o, veri, id, simdi, yazilanOlaylar) {
  const izVar = await gocIzVar(env.DB);
  // S3: dolum cihazı /duzelt ile yalnız bitmiş satırın yağ/asit alanlarını düzeltebilir.
  if (o.cihaz_rol === "dolum") {
    const s = await satirGetir(env.DB, o, id);
    if (!s || s.durum !== "bitti") {
      await cakisma(env.DB, o, id);
    }
    const dolumVar = await gocDolumVar(env.DB);
    if (dolumVar) {
      const mevcutDolum = await dolumOkuSatir(env.DB, o.yaghane_id, id);
      const kabulAcik = await kabulAcikMi(env.DB, o.yaghane_id);
      dolumDuzeltmeDenetle(o, s, mevcutDolum, kabulAcik, simdi, Hata);
    }
    const yagVar = yagGeldi(veri.yag_kg);
    const asitVar = veri.asit !== undefined;
    if (!yagVar && !asitVar) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Yağ ya da asit değeri gerekli.");
    }
    const yag = yagVar ? sayi(veri.yag_kg, 0.1, Number(s.kg)) : (s.yag_kg === null || s.yag_kg === undefined ? null : Number(s.yag_kg));
    if (yagVar && yag === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Yağ miktarı 0 ile zeytin kilosu arasında olmalı.");
    }
    const asit = asitOku(veri);
    if (yagVar) {
      await env.DB.prepare("UPDATE sira SET yag_kg = ? WHERE id = ? AND yaghane_id = ? AND durum = 'bitti'")
        .bind(yag, id, o.yaghane_id)
        .run();
      await sonucEkYaz(env, o, id, yag, asit);
      if (dolumVar) {
        await dolumTankEsitle(env.DB, o.yaghane_id, id, yag);
      }
      await randimanYaz(env, o, id, simdi, yazilanOlaylar);
    } else if (await sutunVar(env.DB, "sira", "asit")) {
      await env.DB.prepare("UPDATE sira SET asit = ? WHERE id = ? AND yaghane_id = ? AND durum = 'bitti'")
        .bind(asit, id, o.yaghane_id)
        .run();
    }
    if (izVar) {
      await env.DB.prepare("UPDATE sira SET duzeltme_no = duzeltme_no + 1 WHERE id = ? AND yaghane_id = ?")
        .bind(id, o.yaghane_id)
        .run();
      const olayKodu = dolumVar && yagVar ? "YAG_DUZELTILDI" : "KAYIT_DUZELTILDI";
      const olaySorgu = await olayEkleSorgusu(env.DB, o, {
        simdi,
        kod: olayKodu,
        sira_id: id,
        eski: bosIse(s.yag_kg) ? null : Number(s.yag_kg),
        yeni: yag,
        islem: olayKodu === "KAYIT_DUZELTILDI" ? "yag" : null,
      });
      await olaySorgu.run();
    }
    if (yagVar && s.gun) {
      await siraGunOzetGuncelle(env.DB, o.yaghane_id, s.gun, yaghaneGunu(simdi, o.gun_baslangic), { veriSurum: true });
    } else {
      await veriSurumArtir(env.DB, o.yaghane_id);
    }
    return { durum: 200, sonuc: { id, durum: "bitti", yag_kg: yag, asit } };
  }

  const kabulVar = await gocKabulVar(env.DB);
  const kantarVar = await gocKantarVar(env.DB);
  const kapSutunu = (await kapVarMi(env.DB)) ? ", kap" : "";
  const kantarSutunlari = kantarVar ? ", brut_kg, dara_kg" : "";
  const kabulSutunlari = kabulVar ? ", kabul_id, kap_turu, yer_sifreli, bidon_adet, bidon_lt" : "";
  const izSutunlari = izVar ? ", olusturma, olusturan_cihaz_id, olusturan_personel_id, duzeltme_no" : "";
  const s = await env.DB.prepare(
    "SELECT id, gun, kod, durum, kasa, kg, gelis, yag_kg" +
      kapSutunu +
      kantarSutunlari +
      kabulSutunlari +
      izSutunlari +
      " FROM sira WHERE id = ? AND yaghane_id = ?"
  )
    .bind(id, o.yaghane_id)
    .first();
  if (!s) {
    await cakisma(env.DB, o, id);
  }
  if (s.durum === "iptal") {
    throw new Hata(409, "CAKISMA", "İptal edilen müşteri düzeltilmez; önce iptali geri al.");
  }
  if (izVar) {
    kantarDuzeltmeDenetle(o, s, simdi);
  }

  const { kap, kasa } = duzeltmeKapOku(veri, kabulVar);
  const tartim = duzeltmeTartimOku(veri, s, kap, kasa, kantarVar);
  const kg = tartim.kg;
  if (s.yag_kg !== null && s.yag_kg !== undefined && Number(s.yag_kg) > kg) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Zeytin kilosu yazılan yağdan az olamaz.");
  }
  const ek = await duzeltmeEkAlanlarOku(env, o, veri, s, kabulVar);

  const eskiKg = Number(s.kg);
  const kiloDegisti = kiloFarkli(eskiKg, kg);
  const cariDuzeltme = await kiloCariDuzeltmeOku(env.DB, o, veri, id, kiloDegisti);
  const sebepSifreli = await duzeltmeSebebiOku(env.DB, veri, kiloDegisti, izVar);
  const eskiKap = s.kap_turu || s.kap || "kasa";
  const detayDegisti =
    eskiKap !== kap ||
    Number(s.kasa) !== kasa ||
    tartim.tartimDegisti ||
    ek.yerDegisti ||
    ek.bidonDegisti ||
    ek.son2Degisti ||
    ek.ureticiDegisti ||
    veri.sms_iptal === true;
  const smsGonderilmisti = await smsGonderildiMi(env.DB, o.yaghane_id, id);

  const sorgular = [];
  const olayVar = await gocOlayVar(env.DB);
  let kiloYeri = -1;
  if (olayVar) {
    kiloYeri = sorgular.length;
    if (izVar) {
      const kim = olayKimlik(o);
      const kabulDegeri = kabulVar ? "kabul_id" : "NULL";
      sorgular.push(
        env.DB.prepare(
          "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kullanici_id, eski, yeni, destek, islem, cihaz_id, personel_id, kabul_id) " +
            "SELECT yaghane_id, ?, 'KILO_DEGISTI', id, ?, kg, ?, 0, ?, ?, ?, " +
            kabulDegeri +
            " FROM sira WHERE id = ? AND yaghane_id = ? AND durum != 'iptal' AND kg != ?"
        ).bind(simdi, kim.kullanici_id, kg, islemEtiketi(null, kim.nobetsiz), kim.cihaz_id, kim.personel_id, id, o.yaghane_id, kg)
      );
    } else {
      sorgular.push(
        env.DB.prepare(
          "INSERT INTO olay (yaghane_id, zaman, kod, sira_id, kullanici_id, eski, yeni) " +
            "SELECT yaghane_id, ?, 'KILO_DEGISTI', id, ?, kg, ? FROM sira WHERE id = ? AND yaghane_id = ? AND durum != 'iptal' AND kg != ?"
        ).bind(simdi, o.kullanici_id, kg, id, o.yaghane_id, kg)
      );
    }
  }
  if (izVar) {
    const bayraklar = duzeltmeBayraklari({
      kiloDegisti,
      adDegisti: veri.ad_degisti === true,
      detayDegisti,
      smsGonderilmisti,
    });
    sorgular.push(
      await olayEkleSorgusu(env.DB, o, {
        simdi,
        kod: "KAYIT_DUZELTILDI",
        sira_id: id,
        kabul_id: kabulVar && !bosIse(s.kabul_id) ? Number(s.kabul_id) : null,
        eski: eskiKg,
        yeni: kg,
        islem: bayraklar,
        sebep_sifreli: sebepSifreli,
      })
    );
  }
  let cariOlayYeri = -1;
  if (cariDuzeltme) {
    // YD17 (M1): eski cari satırlarına dokunulmaz; fark ayrı bir düzeltme satırıdır (ters_id yok, kasa satırı yok:
    // para hareketi değil, borç ya da alacaktır). Kilo ile aynı batch'te yazılır: biri yazılıp öteki kalamaz.
    sorgular.push(
      env.DB.prepare(
        "INSERT INTO cari_hareket (yaghane_id, uretici_id, sira_id, zaman, veri_sifreli, ters_id, kullanici_id, silindi, op_id) " +
          "VALUES (?, ?, ?, ?, ?, NULL, ?, 0, ?)"
      ).bind(o.yaghane_id, cariDuzeltme.ureticiId, id, simdi, cariDuzeltme.veriSifreli, o.kullanici_id, cariDuzeltme.op)
    );
    if (olayVar) {
      cariOlayYeri = sorgular.length;
      sorgular.push(await olayEkleSorgusu(env.DB, o, { simdi, kod: "CARI_DUZELTME", sira_id: id }));
    }
  }
  if (izVar) {
    sorgular.push(
      env.DB.prepare(
        "UPDATE sira SET kasa = ?, kg = ?, duzeltme_no = duzeltme_no + 1 WHERE id = ? AND yaghane_id = ? AND durum != 'iptal'"
      ).bind(kasa, kg, id, o.yaghane_id)
    );
  } else {
    sorgular.push(
      env.DB.prepare("UPDATE sira SET kasa = ?, kg = ? WHERE id = ? AND yaghane_id = ? AND durum != 'iptal'").bind(kasa, kg, id, o.yaghane_id)
    );
  }

  let maskeVar = false;
  let adMaske = null;
  if (veri.ad_degisti === true) {
    let adSifreli = null;
    if (veri.ad_sifreli !== null && veri.ad_sifreli !== undefined && veri.ad_sifreli !== "") {
      if (typeof veri.ad_sifreli !== "string" || !AD_DESENI.test(veri.ad_sifreli)) {
        throw new Hata(400, "GECERSIZ_ISTEK", "İsim şifreli gelmeli.");
      }
      adSifreli = veri.ad_sifreli;
    }
    if (veri.ad_maske !== null && veri.ad_maske !== undefined && veri.ad_maske !== "") {
      if (typeof veri.ad_maske !== "string" || !MASKE_DESENI.test(veri.ad_maske)) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Liste maskesi şifreli gelmeli.");
      }
      adMaske = veri.ad_maske;
    }
    maskeVar = true;
    sorgular.push(env.DB.prepare("UPDATE sira SET ad_sifreli = ? WHERE id = ? AND yaghane_id = ?").bind(adSifreli, id, o.yaghane_id));
  }
  if (tartim.tartimDegisti) {
    sorgular.push(
      env.DB.prepare("UPDATE sira SET brut_kg = ?, dara_kg = ? WHERE id = ? AND yaghane_id = ?")
        .bind(tartim.brut, tartim.dara, id, o.yaghane_id)
    );
  }
  if (ek.yerDegisti) {
    sorgular.push(
      env.DB.prepare("UPDATE sira SET yer_sifreli = ? WHERE id = ? AND yaghane_id = ?")
        .bind(ek.yerSifreli, id, o.yaghane_id)
    );
  }
  if (ek.bidonDegisti) {
    sorgular.push(
      env.DB.prepare("UPDATE sira SET bidon_adet = ?, bidon_lt = ? WHERE id = ? AND yaghane_id = ?")
        .bind(ek.bidonAdet, ek.bidonLt, id, o.yaghane_id)
    );
  }
  if (ek.son2Degisti) {
    sorgular.push(
      env.DB.prepare("UPDATE sira SET bul_tuz = ?, bul_ozet = ? WHERE id = ? AND yaghane_id = ?")
        .bind(ek.bulTuz, ek.bulOz, id, o.yaghane_id)
    );
  }
  if (ek.ureticiDegisti) {
    sorgular.push(
      env.DB.prepare("UPDATE sira SET uretici_id = ? WHERE id = ? AND yaghane_id = ?")
        .bind(ek.ureticiId, id, o.yaghane_id)
    );
  }
  const surumSorgu = await veriSurumSorgusu(env.DB, o.yaghane_id);
  if (surumSorgu) {
    sorgular.push(surumSorgu);
  }

  let sonuclar;
  try {
    sonuclar = await env.DB.batch(sorgular);
  } catch (e) {
    if (cariDuzeltme && kisitHatasi(e)) {
      throw new Hata(409, "CAKISMA", "Cari düzeltme satırı yazılamadı (kullanılmış işlem kimliği); hiçbir şey değişmedi.");
    }
    throw e;
  }
  if (cariOlayYeri >= 0 && sonuclar[cariOlayYeri].meta.changes === 1 && yazilanOlaylar) {
    yazilanOlaylar.push("CARI_DUZELTME");
  }
  if (!smsGonderilmisti && veri.sms_iptal === true) {
    await smsBekleyenIptal(env.DB, o.yaghane_id, id);
  }
  if (kiloYeri >= 0 && sonuclar[kiloYeri].meta.changes === 1 && yazilanOlaylar) {
    yazilanOlaylar.push("KILO_DEGISTI");
  }
  if (s.durum === "bitti" && kiloDegisti && s.gun) {
    await siraGunOzetGuncelle(env.DB, o.yaghane_id, s.gun, yaghaneGunu(simdi, o.gun_baslangic), { veriSurum: false });
  }
  if (izVar && smsGonderilmisti && yazilanOlaylar) {
    yazilanOlaylar.push("KAYIT_DUZELTILDI");
  }

  if (kap === "box") {
    await env.DB.prepare("UPDATE sira SET kap_turu = 'box' WHERE id = ? AND yaghane_id = ?").bind(id, o.yaghane_id).run();
    await kapYaz(env.DB, o.yaghane_id, id, "kasa");
  } else {
    if (kabulVar) {
      await env.DB.prepare("UPDATE sira SET kap_turu = NULL WHERE id = ? AND yaghane_id = ?").bind(id, o.yaghane_id).run();
    }
    await kapYaz(env.DB, o.yaghane_id, id, kap);
  }

  if (kabulVar && !bosIse(s.kabul_id)) {
    const k = await env.DB.prepare("SELECT id, tur, durum FROM kabul WHERE id = ? AND yaghane_id = ?")
      .bind(Number(s.kabul_id), o.yaghane_id)
      .first();
    if (k && k.tur === "dokme") {
      if (tartim.tartimDegisti) {
        await env.DB.prepare("UPDATE kabul SET brut_kg = ?, dara_kg = ?, net_kg = ? WHERE id = ? AND yaghane_id = ?")
          .bind(tartim.brut, tartim.dara, tartim.dara !== null ? kg : null, k.id, o.yaghane_id)
          .run();
      } else if (kiloDegisti) {
        await env.DB.prepare("UPDATE kabul SET net_kg = ? WHERE id = ? AND yaghane_id = ?")
          .bind(kg, k.id, o.yaghane_id)
          .run();
      }
    } else if (k && k.tur === "parcali" && k.durum === "tamam" && kiloDegisti) {
      const oz = await env.DB.prepare(
        "SELECT COALESCE(SUM(kg), 0) AS net FROM sira WHERE yaghane_id = ? AND kabul_id = ? AND durum != 'iptal'"
      )
        .bind(o.yaghane_id, k.id)
        .first();
      await env.DB.prepare("UPDATE kabul SET net_kg = ? WHERE id = ? AND yaghane_id = ?")
        .bind(yuvarla2(Number((oz && oz.net) || 0)), k.id, o.yaghane_id)
        .run();
    }
  }

  if (maskeVar) {
    // Maske sütunu (goc-liste.sql) yoksa sessizce geçilir; isim yine düzelir.
    await env.DB.prepare("UPDATE sira SET ad_maske = ? WHERE id = ? AND yaghane_id = ?")
      .bind(adMaske, id, o.yaghane_id)
      .run()
      .catch(() => {});
    if (veri.ad_sifreli && !smsGonderilmisti) {
      await smsNetKesinlesti(env, null, o.yaghane_id, id, simdi).catch(() => 0);
    }
  }
  // YD15 denetim: dara bekleyen dökme kaydın darası düzeltmeyle girildiyse net bu anda kesinleşir;
  // "Boş araç · dara al" yolundaki gibi KAYIT_ALINDI SMS'i (gönderilmemişse) kuyruğa alınır.
  const daraIlkKezGirildi =
    tartim.tartimDegisti && tartim.dara !== null && tartim.dara !== undefined && (s.dara_kg === null || s.dara_kg === undefined);
  if (daraIlkKezGirildi && s.yag_kg != null) {
    await randimanYaz(env, o, id, simdi, yazilanOlaylar);
  }
  if (daraIlkKezGirildi && !smsGonderilmisti && !(maskeVar && veri.ad_sifreli)) {
    await smsNetKesinlesti(env, null, o.yaghane_id, id, simdi).catch(() => 0);
  }
  const sonuc = { id, kap, kasa, kg };
  if (izVar) {
    sonuc.duzeltme_no = Number(s.duzeltme_no || 0) + 1;
    sonuc.sms_gonderilmisti = smsGonderilmisti;
  }
  if (tartim.tartimDegisti) {
    sonuc.brut_kg = tartim.brut;
    sonuc.dara_kg = tartim.dara;
  }
  return { durum: 200, sonuc };
}

// ===================================================================== KULLANICILAR (yalnız ofis)

export const YENI_SIFRE_EN_AZ = 10;
const KULLANICI_EN_COK = 20;

/** Mevcut özetin tekrar sayısı (yeni özetler aynı güçte olsun); okunamazsa varsayılan. */
function ozetTekrari(kayit) {
  const parca = String(kayit || "").split("$");
  const n = Number(parca[1]);
  if (parca.length === 4 && Number.isInteger(n) && n >= 1000 && n <= PBKDF2_EN_COK) {
    return n;
  }
  return PBKDF2_VARSAYILAN;
}

function yeniSifreDenetle(sifre) {
  if (typeof sifre !== "string" || sifre.length < YENI_SIFRE_EN_AZ || sifre.length > 200) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Şifre en az " + YENI_SIFRE_EN_AZ + " karakter olmalı.");
  }
}

async function benimOzetim(db, o) {
  const r = await db.prepare("SELECT sifre_ozeti FROM kullanici WHERE id = ?").bind(o.kullanici_id).first();
  return r ? r.sifre_ozeti : "";
}

/** Kullanıcı sorgularına eklenecek patron alanı: sütun (goc-patron.sql) yoksa hep 0. */
async function patronAlani(db) {
  return (await sutunVar(db, "kullanici", "patron")) ? "patron" : "0 AS patron";
}

/** Satırdaki patron işareti: rol 'ofis' ve patron = 1. */
function patronMu(k) {
  return k.rol === "ofis" && Number(k.patron) === 1;
}

/** Yağhanedeki patron sayısı; göç yoksa 0. */
async function patronSayisi(db, yaghaneId) {
  if (!(await sutunVar(db, "kullanici", "patron"))) {
    return 0;
  }
  const r = await db.prepare("SELECT COUNT(*) AS n FROM kullanici WHERE yaghane_id = ? AND rol = 'ofis' AND patron = 1")
    .bind(yaghaneId)
    .first();
  return Number(r && r.n) || 0;
}

const PATRON_YETKI = "Patron hesabını yalnız patron yönetebilir.";

async function kullaniciListesi(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  ofisGerekli(o);
  const alan = await patronAlani(env.DB);
  const r = await env.DB.prepare("SELECT id, kullanici_adi, rol, " + alan + " FROM kullanici WHERE yaghane_id = ? AND kullanici_adi NOT LIKE ? ORDER BY rol DESC, kullanici_adi")
    .bind(o.yaghane_id, GIZLI_KULLANICI_LIKE)
    .all();
  const liste = (r.results || []).map((k) => ({
    id: k.id,
    kullanici_adi: k.kullanici_adi,
    rol: k.rol,
    patron: patronMu(k),
    ben: k.id === o.kullanici_id,
  }));
  return json({ kullanicilar: liste, sifre_en_az: YENI_SIFRE_EN_AZ });
}

/**
 * Kullanıcı ekle. rol "patron" = veritabanında rol 'ofis' + patron 1 (goc-patron.sql yoksa 503).
 * Yağhanede hiç patron yoksa ofis ilk patronu açabilir; patron varken yeni patronu yalnız patron açar.
 */
async function kullaniciEkle(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  ofisGerekli(o);
  await yonetimGerekli(env.DB, o, Hata);
  const veri = await govdeOku(request);
  const ad = String(veri.kullanici_adi || "").trim().toLowerCase();
  if (!KULLANICI_DESENI.test(ad)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Kullanıcı adı 3-40 karakter; küçük harf, rakam, nokta, tire ya da alt çizgi.");
  }
  const patronIstegi = veri.rol === "patron";
  if (veri.rol !== "ofis" && veri.rol !== "havuzcu" && !patronIstegi) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Rol ofis, havuzcu ya da patron olmalı.");
  }
  yeniSifreDenetle(veri.sifre);
  if (patronIstegi) {
    await gocPatronGerekli(env.DB);
    const varOlan = await patronSayisi(env.DB, o.yaghane_id);
    if (varOlan > 0 && !o.patron) {
      throw new Hata(403, "YETKI_YOK", "Patron varken yeni patronu yalnız patron açabilir.");
    }
  }
  const say = await env.DB.prepare("SELECT COUNT(*) AS n FROM kullanici WHERE yaghane_id = ? AND kullanici_adi NOT LIKE ?")
    .bind(o.yaghane_id, GIZLI_KULLANICI_LIKE)
    .first();
  if (Number(say.n) >= KULLANICI_EN_COK) {
    throw new Hata(409, "COK_KULLANICI", "Bir yağhanede en çok " + KULLANICI_EN_COK + " kullanıcı olabilir.");
  }
  const var_ = await env.DB.prepare("SELECT 1 AS x FROM kullanici WHERE kullanici_adi = ?").bind(ad).first();
  if (var_) {
    throw new Hata(409, "AD_ALINMIS", "Bu kullanıcı adı alınmış; başka bir ad seç.");
  }
  const ozet = await sifreOzeti(veri.sifre, ozetTekrari(await benimOzetim(env.DB, o)));
  const rol = patronIstegi ? "ofis" : veri.rol;
  let r;
  // YD39: silinen kullanıcının numarası yeniden verilmez; yoksa eskinin yaptığı işler yeni kullanıcıya yazılmış görünür.
  const kaynaklar = ["(SELECT MAX(id) FROM kullanici)"];
  if (await gocOlayVar(env.DB)) {
    kaynaklar.push("(SELECT MAX(kullanici_id) FROM olay)");
  }
  if (await gocIz2Var(env.DB)) {
    kaynaklar.push("(SELECT MAX(id) FROM silinen_kullanici)");
  }
  const enBuyuk = await env.DB.prepare("SELECT " + kaynaklar.map((x, i) => "COALESCE(" + x + ", 0) AS n" + i).join(", ")).first();
  const yeniKimlik = 1 + Math.max(...Object.values(enBuyuk || { n0: 0 }).map(Number));
  if (patronIstegi) {
    r = await env.DB.prepare("INSERT INTO kullanici (id, yaghane_id, kullanici_adi, sifre_ozeti, rol, patron) VALUES (?, ?, ?, ?, 'ofis', 1)")
      .bind(yeniKimlik, o.yaghane_id, ad, ozet)
      .run();
  } else {
    r = await env.DB.prepare("INSERT INTO kullanici (id, yaghane_id, kullanici_adi, sifre_ozeti, rol) VALUES (?, ?, ?, ?, ?)")
      .bind(yeniKimlik, o.yaghane_id, ad, ozet, rol)
      .run();
  }
  await izOlayi2Yaz(env.DB, o, { simdi, kod: "KULLANICI_EKLENDI", yeni: Number(r.meta.last_row_id) });
  return json({ id: Number(r.meta.last_row_id), kullanici_adi: ad, rol, patron: patronIstegi }, 201);
}

async function hedefKullanici(db, o, id) {
  const alan = await patronAlani(db);
  const k = await db.prepare("SELECT id, rol, sifre_ozeti, " + alan + " FROM kullanici WHERE id = ? AND yaghane_id = ? AND kullanici_adi NOT LIKE ?")
    .bind(id, o.yaghane_id, GIZLI_KULLANICI_LIKE)
    .first();
  if (!k) {
    throw new Hata(404, "YOK", "Bu kullanıcı bulunamadı.");
  }
  k.patron = patronMu(k);
  return k;
}

/**
 * Şifre değiştir. Kendi şifresini değiştiren eski şifreyi yazar. O kullanıcının BAŞKA oturumları kapanır.
 * Patronun şifresini yalnız patron değiştirir (ofis 403).
 */
async function kullaniciSifre(request, env, simdi, id) {
  const o = await oturumGerekli(request, env, simdi);
  ofisGerekli(o);
  const veri = await govdeOku(request);
  const k = await hedefKullanici(env.DB, o, id);
  if (k.patron && !o.patron) {
    throw new Hata(403, "YETKI_YOK", PATRON_YETKI);
  }
  // Kişinin kendi şifresi her zaman serbest; başkasınınki yonetim_patron = 1 iken yalnız patronda.
  if (k.id !== o.kullanici_id) {
    await yonetimGerekli(env.DB, o, Hata);
  }
  yeniSifreDenetle(veri.sifre);
  if (k.id === o.kullanici_id && !(await sifreDogru(String(veri.eski_sifre || ""), k.sifre_ozeti))) {
    throw new Hata(403, "ESKI_SIFRE", "Şu anki şifren yanlış.");
  }
  const ozet = await sifreOzeti(veri.sifre, ozetTekrari(k.sifre_ozeti));
  await env.DB.batch([
    env.DB.prepare("UPDATE kullanici SET sifre_ozeti = ? WHERE id = ?").bind(ozet, k.id),
    env.DB.prepare("DELETE FROM oturum WHERE kullanici_id = ? AND ozet != ?").bind(k.id, o.ozet),
  ]);
  return json({ id: k.id, degisti: true });
}

/**
 * Kullanıcıyı sil (oturumları ve patron cihaz kayıtları da). Kendini silemezsin; son patron kendini hiç silemez.
 * Patronu yalnız patron siler (ofis 403).
 */
async function kullaniciSil(request, env, simdi, id) {
  const o = await oturumGerekli(request, env, simdi);
  ofisGerekli(o);
  const k = await hedefKullanici(env.DB, o, id);
  if (k.patron && !o.patron) {
    throw new Hata(403, "YETKI_YOK", PATRON_YETKI);
  }
  await yonetimGerekli(env.DB, o, Hata);
  if (k.id === o.kullanici_id && k.patron && (await patronSayisi(env.DB, o.yaghane_id)) <= 1) {
    throw new Hata(409, "SON_PATRON", "Son patron kendi hesabını silemez.");
  }
  if (k.id === o.kullanici_id) {
    throw new Hata(409, "KENDIN", "Kendi hesabını silemezsin.");
  }
  const sorgular = [env.DB.prepare("DELETE FROM oturum WHERE kullanici_id = ?").bind(k.id)];
  // patron_cihaz kullanıcıya bağlıdır (REFERENCES): tablo varsa önce o silinir.
  if (await patronCihazVar(env.DB)) {
    sorgular.push(env.DB.prepare("DELETE FROM patron_cihaz WHERE kullanici_id = ?").bind(k.id));
  }
  const iz2 = await gocIz2Var(env.DB);
  if (iz2) {
    // YD39: yaptığı işler "Sistem" adına dönmesin; ad olaylarla aynı süre (90 gün) durur.
    sorgular.push(
      env.DB.prepare(
        "INSERT OR REPLACE INTO silinen_kullanici (id, yaghane_id, kullanici_adi, zaman) SELECT id, yaghane_id, substr(kullanici_adi, 1, 60), ? FROM kullanici WHERE id = ? AND yaghane_id = ?"
      ).bind(simdi, k.id, o.yaghane_id)
    );
  }
  sorgular.push(env.DB.prepare("DELETE FROM kullanici WHERE id = ? AND yaghane_id = ?").bind(k.id, o.yaghane_id));
  await env.DB.batch(sorgular);
  await izOlayi2Yaz(env.DB, o, { simdi, kod: "KULLANICI_SILINDI", yeni: k.id });
  return json({ id: k.id, silindi: true });
}

// ===================================================================== DURAKLATMA (arıza / mola)

/** Sıra duraklatıldıysa o an (ms), değilse null. Göç (goc-durakla.sql) uygulanmadıysa null: sistem çalışır. */
export async function duraklamaOku(db, yaghaneId, ySatir = null) {
  if (ySatir) {
    return ySatir.duraklama ? Number(ySatir.duraklama) : null;
  }
  try {
    const r = await db.prepare("SELECT duraklama FROM yaghane WHERE id = ?").bind(yaghaneId).first();
    return r && r.duraklama ? Number(r.duraklama) : null;
  } catch (e) {
    if (/no such column|has no column/i.test(String(e && e.message))) {
      return null;
    }
    throw e;
  }
}

/**
 * Duraklat / devam et (ofis ve havuzcu). Duraklarken tahminler gösterilmez, çiftçiye "kısa ara" denir.
 * Devamda ara süresi işlenen satırların durak_ms'ine eklenir (YD17, goc-durakla-2.sql): gerçek başlama saati değişmez,
 * kalan kilo ve takılı uyarısı etkin başlamadan (baslama + durak_ms) hesaplanır. Göç yoksa eski davranış: başlama anı
 * ara süresi kadar ileri alınır.
 */
async function duraklat(request, env, simdi, ctx) {
  const o = await oturumGerekli(request, env, simdi);
  const veri = await govdeOku(request);
  if (veri.durakla !== true && veri.durakla !== false) {
    throw new Hata(400, "GECERSIZ_ISTEK", "durakla true ya da false olmalı.");
  }
  let simdiki;
  try {
    simdiki = await env.DB.prepare("SELECT duraklama FROM yaghane WHERE id = ?").bind(o.yaghane_id).first();
  } catch (e) {
    if (/no such column|has no column/i.test(String(e && e.message))) {
      throw new Hata(503, "GOC_GEREKLI", "Duraklatma için veritabanı güncellemesi (goc-durakla.sql) henüz uygulanmadı.");
    }
    throw e;
  }
  const once = simdiki && simdiki.duraklama ? Number(simdiki.duraklama) : null;
  if (veri.durakla) {
    if (!once) {
      await env.DB.prepare("UPDATE yaghane SET duraklama = ? WHERE id = ? AND duraklama IS NULL").bind(simdi, o.yaghane_id).run();
      await veriSurumArtir(env.DB, o.yaghane_id);
    }
    return json({ duraklama: once || simdi });
  }
  if (once) {
    const fark = Math.max(0, simdi - once);
    // durak_ms'e yalnız satırın duraklamayla örtüşen kısmı eklenir: ara sırasında başlatılan satır, başlamadan önceki
    // ara süresini taşımaz.
    const kaydirma = (await gocDurakla2Var(env.DB))
      ? env.DB.prepare(
          "UPDATE sira SET durak_ms = durak_ms + MAX(0, ? - MAX(baslama, ?)) WHERE yaghane_id = ? AND durum = 'isleniyor' AND baslama IS NOT NULL"
        ).bind(simdi, once, o.yaghane_id)
      : env.DB.prepare("UPDATE sira SET baslama = baslama + ? WHERE yaghane_id = ? AND durum = 'isleniyor' AND baslama IS NOT NULL")
        .bind(fark, o.yaghane_id);
    const toplu = [
      kaydirma,
      env.DB.prepare("UPDATE yaghane SET duraklama = NULL WHERE id = ?").bind(o.yaghane_id),
    ];
    const surumSorgu = await veriSurumSorgusu(env.DB, o.yaghane_id);
    if (surumSorgu) {
      toplu.push(surumSorgu);
    }
    await env.DB.batch(toplu);
    // Sıra yeniden akınca eşiğe inen çiftçilere haber gider.
    bildirimTetikleGuvenli(env, ctx, o.yaghane_id, simdi);
  }
  return json({ duraklama: null });
}

/** Yanlış dokunuşu geri alma süresi: son işlemden bu kadar sonra geri alınamaz. */
export const GERI_AL_MS = 30 * 60 * 1000;

/**
 * Geri al: bitti → işleniyor (yağ yazılmışsa ofis yag_sil ile onaylar, yağ silinir), iptal → önceki hâli (başlamışsa işleniyor, yoksa sırada; yeri aynı),
 * işleniyor → sırada (yanlış "Başlat"). "beklenen" şart: çift dokunuşta ikinci geri al uygulanmaz.
 * Kod gün içinde başkasına verilmediği için iptal edilen satır çakışmadan geri gelir.
 */
async function geriAl(env, o, veri, id, simdi) {
  // Teslimi geri al ("beklenen: teslim"): satır bitmiş kalır, teslim anı silinir.
  if (veri.beklenen === "teslim") {
    // YD36: geri alma o teslimin cari ve kasa satırlarını da siler; kasa açıkken yalnız ofis yapar.
    if (o.rol !== "ofis" && (await kasaAyari(env.DB, o.yaghane_id)).kasa_acik) {
      throw new Hata(403, "YETKI_YOK", "Teslimi yalnız ofis geri alır; para kaydı da geri alınır.");
    }
    let t = null;
    if (await sutunVar(env.DB, "sira", "teslim")) {
      t = await env.DB.prepare("SELECT teslim FROM sira WHERE id = ? AND yaghane_id = ? AND durum = 'bitti'").bind(id, o.yaghane_id).first();
    }
    if (!t || !t.teslim) {
      await cakisma(env.DB, o, id);
    }
    if (veri.teslim !== undefined && veri.teslim !== t.teslim) {
      throw new Hata(409, "CAKISMA", "Teslim kaydı değişti. Son teslimi kontrol edin.");
    }
    // YD36: kasa açıkken parası hiç yazılmamış teslimde süre aranmaz; ofis teslimi açıp parasını yazabilsin.
    if (Number(t.teslim) < simdi - GERI_AL_MS && !(await parasizTeslimMi(env.DB, o, id))) {
      throw new Hata(409, "GERI_SURE", "Geri alma süresi (30 dakika) doldu; işlem uygulanmadı.");
    }
    // goc-cari varsa o teslimle yazılan cari satırları da aynı batch'te geri alınır (silindi = 1).
    if (await gocCariVar(env.DB)) {
      if (o.rol !== "ofis" && await env.DB.prepare(
        "SELECT 1 FROM cari_hareket WHERE sira_id = ? AND yaghane_id = ? AND silindi = 0 LIMIT 1"
      ).bind(id, o.yaghane_id).first()) {
        throw new Hata(403, "YETKI_YOK", "Ödeme kaydı bulunan teslimi yalnız ofis geri alabilir.");
      }
      await teslimGeriAlKasali(env, o, id, Number(t.teslim), simdi);
      return { durum: 200, sonuc: { id, durum: "bitti", teslim: null } };
    }
    const gr = await env.DB.prepare("UPDATE sira SET teslim = NULL WHERE id = ? AND yaghane_id = ? AND teslim = ?")
      .bind(id, o.yaghane_id, t.teslim).run();
    if (gr.meta.changes !== 1) {
      await cakisma(env.DB, o, id);
    }
    if (gr.meta && gr.meta.changes === 1) {
      await veriSurumArtir(env.DB, o.yaghane_id);
      await izOlayiParaYaz(env.DB, o, {
        simdi,
        kod: "TESLIM_GERI_ALINDI",
        sira_id: id,
      });
    }
    return { durum: 200, sonuc: { id, durum: "bitti", teslim: null } };
  }
  const s = await env.DB.prepare("SELECT id, gun, durum, baslama, bitis, yag_kg FROM sira WHERE id = ? AND yaghane_id = ?")
    .bind(id, o.yaghane_id)
    .first();
  if (!s || veri.beklenen !== s.durum) {
    await cakisma(env.DB, o, id);
  }
  const sinir = simdi - GERI_AL_MS;
  let anan = null;
  if (s.durum === "isleniyor") {
    anan = Number(s.baslama || 0);
  } else if (s.durum === "bitti" || s.durum === "iptal") {
    anan = Number(s.bitis || 0);
  } else {
    throw new Hata(409, "GERI_YOK", "Bu müşteri için geri alınacak işlem yok.");
  }
  if (anan < sinir) {
    throw new Hata(409, "GERI_SURE", "Geri alma süresi (30 dakika) doldu; işlem uygulanmadı.");
  }
  let sql;
  let yeni;
  if (s.durum === "bitti") {
    yeni = "isleniyor";
    sql = "UPDATE sira SET durum = 'isleniyor', bitis = NULL, yag_kg = NULL WHERE id = ? AND yaghane_id = ? AND durum = 'bitti'";
  } else if (s.durum === "iptal") {
    yeni = s.baslama ? "isleniyor" : "sirada";
    sql = "UPDATE sira SET durum = '" + yeni + "', bitis = NULL WHERE id = ? AND yaghane_id = ? AND durum = 'iptal'";
  } else {
    yeni = "sirada";
    // YD17 (M2): yanlış başlatma geri alınınca biriken duraklama süresi de sıfırlanır (yeniden başlatmaya taşınmaz).
    const durakSifir = (await gocDurakla2Var(env.DB)) ? ", durak_ms = 0" : "";
    sql = "UPDATE sira SET durum = 'sirada', baslama = NULL" + await havuzSifirla(env.DB) + durakSifir + " WHERE id = ? AND yaghane_id = ? AND durum = 'isleniyor'";
  }
  const bag = [id, o.yaghane_id];
  const yagSil = veri.yag_sil === true && o.rol === "ofis" && veri.hizli !== true;
  if (s.durum === "isleniyor") {
    sql += " AND baslama = ?";
    bag.push(veri.baslama ?? s.baslama);
  } else if (s.durum === "iptal") {
    sql += " AND bitis = ?";
    bag.push(veri.bitis ?? s.bitis);
  }
  if (s.durum === "bitti") {
    sql += " AND bitis = ?";
    bag.push(veri.bitis ?? s.bitis);
    if (await sutunVar(env.DB, "sira", "teslim")) {
      sql += " AND teslim IS NULL";
    }
    if (await gocCariVar(env.DB)) {
      sql += " AND NOT EXISTS (SELECT 1 FROM cari_hareket h WHERE h.sira_id = sira.id AND h.silindi = 0)";
    }
    if (await gocStokVar(env.DB)) {
      sql += " AND NOT EXISTS (SELECT 1 FROM stok_hareket h WHERE h.sira_id = sira.id AND h.silindi = 0)";
      sql += " AND NOT EXISTS (SELECT 1 FROM ambalaj_hareket h WHERE h.sira_id = sira.id AND h.silindi = 0)";
    }
    // Ofis hem normal hem hızlı geri almada gördüğü bitişi gönderir.
    // Eski dolum istemcisinin açık geri alma sözleşmesi korunur.
    if (veri.hizli === true || veri.bitis !== undefined) {
      // yag_sil: ofis, silinecek yağı ekranda görüp ikinci kez onayladı. Yağ o arada değiştiyse uygulanmaz.
      sql += " AND yag_kg IS ? AND NOT EXISTS (SELECT 1 FROM sira h WHERE h.yaghane_id = sira.yaghane_id AND h.baslama >= sira.bitis AND h.id <> sira.id)";
      bag.push(yagSil ? veri.eski_yag ?? null : null);
      if (!yagSil && await gocDolumVar(env.DB)) {
        sql += " AND NOT EXISTS (SELECT 1 FROM sira_dolum h WHERE h.sira_id = sira.id)";
      }
    }
  }
  const r = await env.DB.prepare(sql).bind(...bag).run();
  if (r.meta.changes !== 1) {
    if (s.durum === "bitti") {
      throw new Hata(409, "CAKISMA", "Geri alınamadı: teslim, para ya da depo kaydı var, yağ değişti ya da başka sıkım başladı. Liste yenilendi.");
    }
    await cakisma(env.DB, o, id);
  }
  // YD3: yanlış başlatma geri alınınca havuz/göz de silinir. YD16: yanlış bitti geri alınınca sira_dolum da silinir.
  if (s.durum === "isleniyor") {
    await baslatYeriSil(env.DB, o.yaghane_id, id);
  }
  if (s.durum === "bitti") {
    if (yagSil || (veri.bitis === undefined && veri.hizli !== true)) {
      await dolumSil(env.DB, o.yaghane_id, id);
    }
    if (!bosIse(s.yag_kg)) {
      await izOlayi2Yaz(env.DB, o, { simdi, kod: "YAG_DUZELTILDI", sira_id: id, eski: Number(s.yag_kg), islem: "bitti_geri" });
    }
    await siraGunOzetGuncelle(env.DB, o.yaghane_id, s.gun, yaghaneGunu(simdi, o.gun_baslangic), { veriSurum: true });
  } else {
    await veriSurumArtir(env.DB, o.yaghane_id);
  }
  return { durum: 200, sonuc: { id, durum: yeni } };
}

async function tasi(env, o, veri, id) {
  if (veri.yon !== "yukari" && veri.yon !== "asagi") {
    throw new Hata(400, "GECERSIZ_ISTEK", "Yön yukarı ya da aşağı olmalı.");
  }
  const s = await satirGetir(env.DB, o, id);
  if (!s || s.durum !== "sirada") {
    await cakisma(env.DB, o, id);
  }
  const yukari = veri.yon === "yukari";
  const sql = yukari
    ? "SELECT id, konum FROM sira WHERE yaghane_id = ? AND durum = 'sirada' AND konum < ? ORDER BY konum DESC LIMIT 1"
    : "SELECT id, konum FROM sira WHERE yaghane_id = ? AND durum = 'sirada' AND konum > ? ORDER BY konum ASC LIMIT 1";
  const komsu = await env.DB.prepare(sql).bind(o.yaghane_id, s.konum).first();
  if (!komsu) {
    return { durum: 200, sonuc: { id, degisti: false } };
  }
  if (veri.komsu !== undefined && (veri.komsu !== komsu.id || veri.konum !== s.konum || veri.hedef !== komsu.konum)) {
    await cakisma(env.DB, o, id);
  }
  // İki konumu aynı UPDATE içinde değiştir. Arada başka bir kayıt girmişse ikisine de dokunma.
  const toplu = [
    env.DB.prepare(
      "UPDATE sira SET konum = CASE id WHEN ? THEN ? ELSE ? END WHERE id IN (?, ?) AND yaghane_id = ? " +
      "AND (SELECT COUNT(*) FROM sira WHERE yaghane_id = ? AND durum = 'sirada' AND konum BETWEEN ? AND ?) = 2 " +
      "AND EXISTS (SELECT 1 FROM sira WHERE id = ? AND durum = 'sirada' AND konum = ?) " +
      "AND EXISTS (SELECT 1 FROM sira WHERE id = ? AND durum = 'sirada' AND konum = ?)"
    ).bind(id, komsu.konum, s.konum, id, komsu.id, o.yaghane_id, o.yaghane_id,
      Math.min(s.konum, komsu.konum), Math.max(s.konum, komsu.konum), id, s.konum, komsu.id, komsu.konum),
  ];
  const surumSorgu = await veriSurumSorgusu(env.DB, o.yaghane_id);
  if (surumSorgu) {
    toplu.push(surumSorgu);
  }
  const [degisim] = await env.DB.batch(toplu);
  if (degisim.meta.changes !== 2) {
    await cakisma(env.DB, o, id);
  }
  return { durum: 200, sonuc: { id, degisti: true } };
}

async function kodYedegi(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  const veri = await govdeOku(request);
  const adet = tamSayi(veri.adet, 1, YEDEK_EN_COK);
  if (adet === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "En çok " + YEDEK_EN_COK + " yedek kod alınır.");
  }
  const gun = yaghaneGunu(simdi, o.gun_baslangic);
  // YD19 (E2): cihaz başına en çok 20 kullanılabilir kod (göçsüz: fabrika başına 60); fazlası verilmez, hata da değildir.
  const hak = await yedekKalanHak(env.DB, o, simdi);
  const verilecek = Math.min(adet, hak.kalan);
  const sahip = yedekSahibi(o);
  const gecerliSon = simdi + YEDEK_GECERLILIK_MS;
  const liste = [];
  for (let i = 0; i < verilecek; i++) {
    const kod = await bosKod(env.DB, o.yaghane_id, gun);
    const token = yeniToken();
    if (hak.sahipli) {
      await env.DB.prepare("INSERT INTO kod_yedegi (yaghane_id, gun, kod, token, ayrilma, sahip) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(o.yaghane_id, gun, kod, token, simdi, sahip)
        .run();
    } else {
      await env.DB.prepare("INSERT INTO kod_yedegi (yaghane_id, gun, kod, token, ayrilma) VALUES (?, ?, ?, ?, ?)")
        .bind(o.yaghane_id, gun, kod, token, simdi)
        .run();
    }
    liste.push({ kod, token, gun, link: siteOrigin(env, request) + "/" + token, ayrilma: simdi, gecerli_son: gecerliSon });
  }
  return json({ yedek: liste, havuz: { kalan_hak: hak.kalan - verilecek } }, 201);
}

async function ayarDegistir(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  ofisGerekli(o);
  const veri = await govdeOku(request);
  await ayarYetkisiDenetle(env.DB, o, veri, Hata);
  let kapasite = o.kapasite_kg_saat;
  if (o.destek && (veri.teneke16_kurus!==undefined || veri.bidon5_kurus!==undefined) && await gocBidonVar(env.DB)) {
    throw new Hata(403,"DESTEK_YASAK","Destek oturumunda kap fiyatı değiştirilemez.");
  }
  if (veri.yesil_bidon_lt !== undefined && await gocBidonVar(env.DB)) {
    const t = await env.DB.prepare("SELECT litre,kullanildi FROM bidon_tur WHERE yaghane_id=? AND eski_tur='BIDON_YESIL'").bind(o.yaghane_id).first();
    if (t?.kullanildi && Number(veri.yesil_bidon_lt)!==t.litre) {
      throw new Hata(409,"GECERSIZ_ISTEK","Litre farklıysa yeni bidon oluştur.");
    }
  }
  const ayarOku = () => env.DB.prepare("SELECT * FROM yaghane WHERE id = ?").bind(o.yaghane_id).first();
  const onceki = await ayarOku();
  let baslangic = o.gun_baslangic;
  if (veri.kapasite_kg_saat !== undefined) {
    kapasite = tamSayi(veri.kapasite_kg_saat, 100, 20000);
    if (kapasite === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Kapasite saatte 100 ile 20.000 kg arasında olmalı.");
    }
  }
  if (veri.gun_baslangic !== undefined) {
    if (!gecerliSaat(veri.gun_baslangic)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Gün başlangıcı SS:DD biçiminde olmalı.");
    }
    baslangic = veri.gun_baslangic;
  }
  let fabrikaAd = null;
  if (veri.ad !== undefined) {
    const temizAd = String(veri.ad || "").replace(/\s+/g, " ").trim();
    if (temizAd.length < 2 || temizAd.length > 60) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Fabrika adı 2 ile 60 karakter arasında olmalı.");
    }
    fabrikaAd = temizAd;
  }
  if (fabrikaAd !== null) {
    await env.DB.prepare("UPDATE yaghane SET ad = ?, kapasite_kg_saat = ?, gun_baslangic = ? WHERE id = ?")
      .bind(fabrikaAd, kapasite, baslangic, o.yaghane_id)
      .run();
  } else {
    await env.DB.prepare("UPDATE yaghane SET kapasite_kg_saat = ?, gun_baslangic = ? WHERE id = ?")
      .bind(kapasite, baslangic, o.yaghane_id)
      .run();
  }
  const sonuc = { kapasite_kg_saat: kapasite, gun_baslangic: baslangic };
  if (fabrikaAd !== null) {
    sonuc.ad = fabrikaAd;
  }
  // Yağ birimi ve hak yağı oranı (goc-sonuc.sql). Oran boş = ücret parayla alınır (hak yağı yok).
  if (veri.yag_birimi !== undefined || veri.hak_orani !== undefined) {
    if (!(await sutunVar(env.DB, "yaghane", "hak_orani"))) {
      throw new Hata(503, "GOC_GEREKLI", GOC_SONUC);
    }
    const ayar = await sonucAyari(env.DB, o.yaghane_id);
    let birim = ayar.yag_birimi;
    let oran = ayar.hak_orani;
    if (veri.yag_birimi !== undefined) {
      if (veri.yag_birimi !== "litre" && veri.yag_birimi !== "kg") {
        throw new Hata(400, "GECERSIZ_ISTEK", "Yağ birimi litre ya da kg olmalı.");
      }
      birim = veri.yag_birimi;
    }
    if (veri.hak_orani !== undefined) {
      if (veri.hak_orani === null || veri.hak_orani === "") {
        oran = null;
      } else {
        oran = sayi(veri.hak_orani, 0, 50);
        if (oran === null) {
          throw new Hata(400, "GECERSIZ_ISTEK", "Hak yağı oranı %0 ile %50 arasında olmalı.");
        }
      }
    }
    await env.DB.prepare("UPDATE yaghane SET yag_birimi = ?, hak_orani = ? WHERE id = ?")
      .bind(birim === "kg" ? "kg" : null, oran, o.yaghane_id)
      .run();
    sonuc.yag_birimi = birim;
    sonuc.hak_orani = oran;
  }
  // Sıkım ücreti TL / kg zeytin (goc-ucret.sql). Boş = ücret yok. Yalnız bundan sonra biten sıkımlara uygulanır.
  if (veri.ucret_kg !== undefined) {
    if (!(await sutunVar(env.DB, "yaghane", "ucret_kg"))) {
      throw new Hata(503, "GOC_GEREKLI", GOC_UCRET);
    }
    let fiyat = null;
    if (veri.ucret_kg !== null && veri.ucret_kg !== "") {
      fiyat = sayi(veri.ucret_kg, 0, 1000);
      if (fiyat === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Sıkım ücreti kilo başına 0 ile 1000 TL arasında olmalı.");
      }
    }
    await env.DB.prepare("UPDATE yaghane SET ucret_kg = ? WHERE id = ?").bind(fiyat, o.yaghane_id).run();
    sonuc.ucret_kg = fiyat;
  }
  // Kasa ve cari (T3a): kasa_acik 0/1, teneke16_kurus, bidon5_kurus. Yalnız ofis; kokpitteki kasa_acik aynı sütundur.
  await kasaAyariYaz(env.DB, o, veri, sonuc);
  await kantarCagir(Hata, () => kantarAyariYaz(env.DB, o, veri, sonuc));
  await bakimAyariYaz(env.DB, o, veri, sonuc, bakimYardim());
  await istasyonAyariYaz(env.DB, o, veri, sonuc, Hata);
  await kabulAyariYaz(env.DB, o, veri, sonuc, Hata);
  await dolumAyariYaz(env.DB, o, veri, sonuc, Hata);
  await stokHakTankAyariYaz(env.DB, o, veri, sonuc, Hata);
  await yonetimAyariYaz(env.DB, o, veri, sonuc);
  await destekIzniYaz(env.DB, o, veri, sonuc, simdi);
  await veriSurumArtir(env.DB, o.yaghane_id);
  await ayarIziYaz(env.DB, o, onceki, await ayarOku(), simdi);
  return json(sonuc);
}

/** Fabrika adı onayı: boşluklar sadeleşir, büyük/küçük harf (Türkçe) ayırt edilmez. */
export function fabrikaAdiEsitMi(yazilan, ad) {
  const sade = (x) => String(x || "").normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("tr");
  return typeof yazilan === "string" && sade(yazilan) !== "" && sade(yazilan) === sade(ad);
}

/**
 * YD17 (M5): GET /api/yaghane/anahtar/etki — anahtar yenilenirse okunamaz olacak kayıtların YALNIZ SAYILARI ve anahtarlı
 * cihazlar (adı, rolü; ikisi de sunucuda zaten düz). Şifreli içerik dönmez. Göçü olmayan tablo null döner.
 */
async function anahtarEtkisi(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  ofisGerekli(o);
  await yonetimGerekli(env.DB, o, Hata);
  const say = async (sql) => {
    try {
      const r = await env.DB.prepare(sql).bind(o.yaghane_id).first();
      return Number(r && r.n) || 0;
    } catch (e) {
      if (/no such table|no such column|has no column/i.test(String(e && e.message))) {
        return null;
      }
      throw e;
    }
  };
  const sayilar = {
    uretici: await say("SELECT COUNT(*) AS n FROM uretici WHERE yaghane_id = ?"),
    cari: await say("SELECT COUNT(*) AS n FROM cari_hareket WHERE yaghane_id = ? AND silindi = 0"),
    kasa: await say("SELECT COUNT(*) AS n FROM kasa_hareket WHERE yaghane_id = ? AND iptal = 0"),
    arac: await say("SELECT COUNT(*) AS n FROM arac WHERE yaghane_id = ?"),
    personel: await say("SELECT COUNT(*) AS n FROM personel WHERE yaghane_id = ?"),
  };
  let cihazlar = [];
  try {
    const r = await env.DB.prepare(
      "SELECT id, ad, rol, son_gorulme FROM cihaz WHERE yaghane_id = ? AND iptal_zaman IS NULL AND anahtarli = 1 ORDER BY id"
    ).bind(o.yaghane_id).all();
    cihazlar = (r.results || []).map((c) => ({ id: c.id, ad: c.ad, rol: c.rol, son_gorulme: c.son_gorulme }));
  } catch (e) {
    if (!/no such table|no such column|has no column/i.test(String(e && e.message))) {
      throw e;
    }
  }
  return json({ anahtar_var: Boolean(o.anahtar_izi), sayilar, cihazlar });
}

async function anahtarIzi(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  ofisGerekli(o);
  await yonetimGerekli(env.DB, o, Hata);
  const veri = await govdeOku(request);
  if (typeof veri.iz !== "string" || !IZ_DESENI.test(veri.iz)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Anahtar izi geçersiz.");
  }
  if (o.anahtar_izi && veri.yenile !== true) {
    throw new Hata(409, "ANAHTAR_VAR", "Fabrika anahtarı zaten var.");
  }
  // YD17 (M5-i): anahtar izi varken yenileme ikinci onay ister: fabrika adı aynen yazılmalı (sunucu adı zaten bilir;
  // yeni düz veri saklanmaz). Yanlış dokunuşla bütün isimler okunamaz olmasın.
  if (o.anahtar_izi && !fabrikaAdiEsitMi(veri.fabrika_adi, o.ad)) {
    throw new Hata(400, "FABRIKA_ADI_GEREKLI", "Anahtarı yenilemek için fabrika adını aynen yazın.");
  }
  if (await sutunVar(env.DB, "yaghane", "kurtarma_karti_zaman")) {
    await env.DB.prepare("UPDATE yaghane SET anahtar_izi = ?, kurtarma_karti_zaman = NULL WHERE id = ?")
      .bind(veri.iz, o.yaghane_id)
      .run();
  } else {
    await env.DB.prepare("UPDATE yaghane SET anahtar_izi = ? WHERE id = ?").bind(veri.iz, o.yaghane_id).run();
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  return json({ anahtar_izi: veri.iz });
}

// ===================================================================== KAYITLAR (yalnız ofis; isimsiz gün toplamları)

const GUN_DESENI = /^\d{4}-\d{2}-\d{2}$/;
const RAPOR_EN_COK_GUN = 400;
const RAPOR_SAYI_ALANLARI = ["gelen", "iptal", "gelen_kg", "islenen", "islenen_kg", "yag_kg", "yagli_kg", "yagsiz", "baslayan", "bekleme_ms"];

function gunSayisi(bas, son) {
  return Math.round((Date.parse(son + "T00:00:00Z") - Date.parse(bas + "T00:00:00Z")) / GUN_MS) + 1;
}

/** Ofis kayıtları: gün gün gelen, işlenen, kilo, yağ, bekleme. Ad, kod, token yoktur; 90 günden eskisi gun_ozet'ten. */
async function rapor(request, env, simdi) {
  const o = await oturumGerekli(request, env, simdi);
  ofisGerekli(o);
  const url = new URL(request.url);
  const bugun = yaghaneGunu(simdi, o.gun_baslangic);
  const son = url.searchParams.get("son") || bugun;
  const bas = url.searchParams.get("bas") || son;
  if (!GUN_DESENI.test(bas) || !GUN_DESENI.test(son) || Number.isNaN(Date.parse(bas)) || Number.isNaN(Date.parse(son))) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Tarihler YYYY-AA-GG biçiminde olmalı.");
  }
  const n = gunSayisi(bas, son);
  if (n < 1 || n > RAPOR_EN_COK_GUN) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Aralık 1 ile " + RAPOR_EN_COK_GUN + " gün arasında olmalı.");
  }
  // YD19.3: gelen, iptal, gelen kg ve bekleme GELİŞ gününe (sira.gun); işlenen, kilo, yağ, yağlı kg ve yağsız BİTİŞ
  // gününe (yaghaneGunu(bitis), bitis boşsa sira.gun) yazılır. Tek sorgu iki indeks aralığını okur (sira_gun ∪
  // sira_durum_bitis): aralıktan önce gelip aralıkta biten iş sayılır, aralıkta gelip sonra biten işin yalnız geliş
  // değerleri sayılır. Satırlar (geliş günü, bitiş günü) çiftine göre toplanır; günlere JS'de dağıtılır.
  const kaydir = gunKaydirmaMs(o.gun_baslangic);
  const bitisAlt = gunBasiMs(bas, o.gun_baslangic);
  const bitisUst = gunBasiMs(sonrakiGun(son), o.gun_baslangic);
  const bitisliMi = "durum = 'bitti' AND bitis IS NOT NULL";
  const yagli = "yag_kg IS NOT NULL AND yag_kg > 0";
  // YD19.4 (B2): darası alınmamış biten iş sayısı (ücreti brüt kiloyla hesaplanır). Aynı sorguda, yalnız SAYI;
  // gün satırlarının alanları değişmez, cevapta ayrı ve isteğe bağlı alan (göçsüz şemada yok).
  const kantarVar = await gocKantarVar(env.DB);
  const darasizSutun = kantarVar
    ? ", SUM(CASE WHEN durum = 'bitti' AND brut_kg IS NOT NULL AND dara_kg IS NULL THEN 1 ELSE 0 END) AS darasiz "
    : " ";
  const sql =
    "SELECT gun, " +
    "CASE WHEN " + bitisliMi + " THEN strftime('%Y-%m-%d', (bitis + ?) / 1000, 'unixepoch') ELSE gun END AS bgun, " +
    "SUM(CASE WHEN durum != 'iptal' THEN 1 ELSE 0 END) AS gelen, " +
    "SUM(CASE WHEN durum = 'iptal' THEN 1 ELSE 0 END) AS iptal, " +
    "SUM(CASE WHEN durum != 'iptal' THEN kg ELSE 0 END) AS gelen_kg, " +
    "SUM(CASE WHEN durum = 'bitti' THEN 1 ELSE 0 END) AS islenen, " +
    "SUM(CASE WHEN durum = 'bitti' THEN kg ELSE 0 END) AS islenen_kg, " +
    "SUM(CASE WHEN durum = 'bitti' AND " + yagli + " THEN yag_kg ELSE 0 END) AS yag_kg, " +
    "SUM(CASE WHEN durum = 'bitti' AND " + yagli + " THEN kg ELSE 0 END) AS yagli_kg, " +
    "SUM(CASE WHEN durum = 'bitti' AND (yag_kg IS NULL OR yag_kg <= 0) THEN 1 ELSE 0 END) AS yagsiz, " +
    "SUM(CASE WHEN baslama IS NOT NULL AND durum != 'iptal' THEN 1 ELSE 0 END) AS baslayan, " +
    "SUM(CASE WHEN baslama IS NOT NULL AND durum != 'iptal' THEN baslama - gelis ELSE 0 END) AS bekleme_ms" +
    darasizSutun +
    "FROM sira WHERE (yaghane_id = ? AND gun >= ? AND gun <= ?) " +
    "OR (yaghane_id = ? AND durum = 'bitti' AND bitis >= ? AND bitis < ?) GROUP BY gun, bgun";
  const ciftler = (
    await env.DB.prepare(sql).bind(kaydir, o.yaghane_id, bas, son, o.yaghane_id, bitisAlt, bitisUst).all()
  ).results || [];
  const eski = (await env.DB.prepare(
    "SELECT gun, toplam_kg, toplam_yag_kg, islem_sayisi FROM gun_ozet WHERE yaghane_id = ? AND gun >= ? AND gun <= ?"
  ).bind(o.yaghane_id, bas, son).all()).results || [];
  const GELIS_ALANLARI = ["gelen", "iptal", "gelen_kg", "baslayan", "bekleme_ms"];
  const BITIS_ALANLARI = ["islenen", "islenen_kg", "yag_kg", "yagli_kg", "yagsiz"];
  const canli = new Map();
  const gelisGunleri = new Set();
  const darasizGunler = {};
  let darasizSayi = 0;
  const canliGun = (g) => {
    let satir = canli.get(g);
    if (!satir) {
      // Alan sırası eskisiyle aynı (patron uygulaması ve rapor örnekleri).
      satir = { gun: g, ozet: false };
      for (const k of RAPOR_SAYI_ALANLARI) {
        satir[k] = 0;
      }
      canli.set(g, satir);
    }
    return satir;
  };
  for (const c of ciftler) {
    if (c.gun >= bas && c.gun <= son) {
      const satir = canliGun(c.gun);
      gelisGunleri.add(c.gun);
      for (const k of GELIS_ALANLARI) {
        satir[k] += Number(c[k] || 0);
      }
    }
    const bgun = c.bgun || c.gun;
    if (bgun >= bas && bgun <= son && Number(c.islenen || 0) > 0) {
      const satir = canliGun(bgun);
      for (const k of BITIS_ALANLARI) {
        satir[k] += Number(c[k] || 0);
      }
      const d = Number(c.darasiz || 0);
      if (kantarVar && d > 0) {
        darasizGunler[bgun] = (darasizGunler[bgun] || 0) + d;
        darasizSayi += d;
      }
    }
  }
  const gunler = new Map();
  for (const g of eski) {
    gunler.set(g.gun, {
      gun: g.gun, ozet: true, gelen: null, iptal: null, gelen_kg: null,
      islenen: Number(g.islem_sayisi), islenen_kg: Number(g.toplam_kg), yag_kg: Number(g.toplam_yag_kg),
      yagli_kg: Number(g.toplam_yag_kg) > 0 ? Number(g.toplam_kg) : 0, yagsiz: 0, baslayan: 0, bekleme_ms: 0,
    });
  }
  // 90 günden eski gün (gun_ozet, geliş gününe yazılmış) canlı geliş satırı yoksa olduğu gibi kalır.
  for (const satir of canli.values()) {
    if (!gelisGunleri.has(satir.gun) && gunler.has(satir.gun)) {
      continue;
    }
    gunler.set(satir.gun, satir);
  }
  const liste = [...gunler.values()].sort((a, b) => (a.gun < b.gun ? 1 : -1));
  const toplam = { gun_sayisi: liste.length, gelen: 0, iptal: 0, gelen_kg: 0, islenen: 0, islenen_kg: 0, yag_kg: 0, yagli_kg: 0, yagsiz: 0, baslayan: 0, bekleme_ms: 0 };
  for (const g of liste) {
    for (const k of Object.keys(toplam)) {
      if (k !== "gun_sayisi") {
        toplam[k] += Number(g[k] || 0);
      }
    }
  }
  const sonuc = await sonucAyari(env.DB, o.yaghane_id);
  const kasa = await kasaAyari(env.DB, o.yaghane_id);
  const kasaDefteri = Boolean(kasa.kasa_acik && (await gocKasaVar(env.DB)));
  const stokAcik = Boolean(kasa.kasa_acik && (await gocStokVar(env.DB)));
  const yerSatirlari = await kabulRaporYerSatirlari(env.DB, o, bas, son);
  return json({
    bas,
    son,
    bugun,
    gun_baslangic: o.gun_baslangic,
    yag_birimi: sonuc.yag_birimi,
    kasa_acik: kasa.kasa_acik,
    kasa_defteri: kasaDefteri,
    stok_acik: stokAcik,
    gunler: liste,
    toplam,
    ...(yerSatirlari !== null ? { yer_satirlari: yerSatirlari } : {}),
    ...(kantarVar ? { darasiz_sayi: darasizSayi, darasiz_gunler: darasizGunler } : {}),
  });
}

// ===================================================================== ÇİFTÇİ (yalnız token; başkasının hiçbir bilgisi yok)

async function tartimSutunlari(db, onek = "") {
  return await gocKantarVar(db) ? ", " + onek + "brut_kg, " + onek + "dara_kg" : "";
}

async function tokenSatiri(db, token, simdi) {
  if (!tokenBicimi(token)) {
    return null;
  }
  const kapTuruVar = await sutunVar(db, "sira", "kap_turu");
  const kapAlani = kapTuruVar ? "COALESCE(s.kap_turu, s.kap) AS kap, " : ((await kapVarMi(db)) ? "s.kap, " : "");
  const sql =
    "SELECT s.id, s.yaghane_id, s.sira_no, s.konum, s.kod, s.kasa, s.kg, s.durum, s.gelis, s.baslama, s.bitis, s.yag_kg" + (await tartimSutunlari(db, "s.")) + (await sonucSutunlari(db, "s.")) + ", " + kapAlani +
    "y.ad AS fabrika, y.kapasite_kg_saat FROM sira s JOIN yaghane y ON y.id = s.yaghane_id WHERE s.token = ?";
  const s = await db.prepare(sql).bind(token).first();
  if (!s) {
    return null;
  }
  const bittiMi = s.durum === "bitti" || s.durum === "iptal";
  if (bittiMi && simdi - Number(s.bitis || s.gelis) > TOKEN_OMRU_MS) {
    return null;
  }
  return s;
}

async function ciftciDurumu(env, token, simdi) {
  const s = await tokenSatiri(env.DB, token, simdi);
  if (!s) {
    // YD19 (Ç2): çevrimdışı verilen geçici fişin QR'ı ayrılmış yedek koda bağlıdır; kayıt henüz sunucuya ulaşmadı.
    const yedek = await env.DB.prepare(
      "SELECT y.ad AS fabrika, k.kod, k.ayrilma FROM kod_yedegi k JOIN yaghane y ON y.id = k.yaghane_id WHERE k.token = ?"
    )
      .bind(token)
      .first();
    if (yedek && Number(yedek.ayrilma) + YEDEK_GECERLILIK_MS + 24 * 60 * 60 * 1000 > simdi) {
      return json({
        fabrika: yedek.fabrika,
        kod: yedek.kod,
        bekliyor: true,
        mesaj: "Kaydınız alındı, sıra numarası internet gelince verilecek.",
        guncel: saatDakika(simdi),
      });
    }
    throw new Hata(404, "YOK", "Bu sıra bulunamadı ya da süresi doldu.");
  }
  // Tahmin için yalnız sayılar okunur: başka satırların adı, kodu ya da kilosu cevaba girmez.
  const aktif = await env.DB.prepare("SELECT id, durum, konum, kg, baslama" + (await tartimSutunlari(env.DB)) + (await durakSutunu(env.DB)) + " FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF)
    .bind(s.yaghane_id)
    .all();
  const satirlar = aktif.results || [];
  const duraklama = await duraklamaOku(env.DB, s.yaghane_id);
  const { goz, bosalan } = s.durum === "isleniyor"
    ? await gozGunAlani(env.DB, s.yaghane_id, true, duraklama)
    : {};
  const t = tahminEt(satirlar, s.kapasite_kg_saat, simdi, goz, bosalan);
  const tah = t.byId[s.id];
  const body = {
    fabrika: s.fabrika,
    kod: s.kod,
    sira_no: s.sira_no,
    durum: s.durum,
    onunde: onundekiler(satirlar, s),
    tahmini: null,
    biter: null,
    kasa: s.kasa,
    kap: s.kap || "kasa",
    kg: s.durum === "bitti" && netBekliyor(s) ? null : s.kg,
    ...(netBekliyor(s) ? { brut_kg: s.brut_kg } : {}),
    gelis: saatDakika(Number(s.gelis)),
    yag_kg: s.durum === "bitti" ? s.yag_kg : null,
    guncel: saatDakika(simdi),
  };
  // Sıkım sonucu (fişteki gibi): birim, asit, hak yağı, size kalan yağ, teslim saati. Kişisel veri değil.
  const ayar = await sonucAyari(env.DB, s.yaghane_id);
  body.yag_birimi = ayar.yag_birimi;
  const bitti = s.durum === "bitti" && s.yag_kg !== null && s.yag_kg !== undefined;
  body.asit = bitti && s.asit !== null && s.asit !== undefined ? Number(s.asit) : null;
  body.hak_yag = bitti && s.hak_yag !== null && s.hak_yag !== undefined ? Number(s.hak_yag) : null;
  body.kalan_yag = bitti ? yuvarla2(Number(s.yag_kg) - (body.hak_yag || 0)) : null;
  body.teslim = bitti && s.teslim ? saatDakika(Number(s.teslim)) : null;
  // Sıkım ücreti: bitince dondurulan fiyat × kantar kilosu (kilo sonradan düzeltilirse ücret de düzelir).
  const fiyat = s.durum === "bitti" && s.ucret_kg !== null && s.ucret_kg !== undefined ? Number(s.ucret_kg) : null;
  body.ucret_kg = fiyat;
  body.ucret = fiyat !== null ? yuvarla2(Number(s.kg) * fiyat) : null;
  // Duraklama (arıza/mola): saat verilmez, "kısa ara" denir. Ne zaman başladığı söylenir (kişisel veri değil).
  if (tah?.akis) {
    body.asama = tah.akis.asama;
  }
  if (goz?.yag) {
    body.yag_akiyor = goz.atama.some(a => a.sira_id === s.id && a.yag_ms != null);
  }
  body.duraklama = duraklama ? saatDakika(duraklama) : null;
  if (tah && s.durum === "sirada" && !duraklama) {
    body.tahmini = gosterilenGun(tah.baslangic, simdi);
  }
  if (tah?.bitis != null && s.durum === "isleniyor" && !duraklama) {
    body.biter = gosterilenGun(tah.bitis, simdi);
  }
  // Çiftçi sayfası bildirim düğmesini bununla kurar: açık VAPID anahtarı sır değildir. Kapalıysa düğme gösterilmez.
  body.bildirim = bildirimAcikMi(env) ? { acik: true, anahtar: env.VAPID_ACIK_ANAHTAR } : { acik: false };
  // Uygulama anlık bildirimi (FCM) bununla açar: açıksa sıra eklenince cihaz kaydını yollar. Sır değil.
  body.anlik = fcmAcikMi(env);
  return json(body);
}

/**
 * Çiftçinin gördüğü sıra listesi: aynı yağhanenin aktif satırları (işleniyor + sırada), sırayla.
 * Her satırda yalnız sıra no, durum, tahmini saat ve ŞİFRELİ maske (ad_maske) gider; kod, token, kasa, kg ve
 * şifreli tam ad gitmez. Maskeyi yalnız fişteki QR'ın # parçasındaki liste anahtarını taşıyan uygulama çözer.
 */
async function ciftciListesi(env, token, simdi) {
  const s = await tokenSatiri(env.DB, token, simdi);
  if (!s) {
    throw new Hata(404, "YOK", "Bu sıra bulunamadı ya da süresi doldu.");
  }
  const temel = "SELECT id, durum, konum, kg, baslama, sira_no" +
    (await tartimSutunlari(env.DB)) + (await durakSutunu(env.DB));
  const kosul = " FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF;
  let r;
  try {
    r = await env.DB.prepare(temel + ", ad_maske" + kosul).bind(s.yaghane_id).all();
  } catch (e) {
    if (!/no such column|has no column/i.test(String(e && e.message))) {
      throw e;
    }
    r = await env.DB.prepare(temel + kosul).bind(s.yaghane_id).all();
  }
  const satirlar = r.results || [];
  const duraklama = await duraklamaOku(env.DB, s.yaghane_id);
  const aktif = satirlar.some(x => x.durum === "isleniyor");
  const { goz, bosalan } = !duraklama && aktif ? await gozGunAlani(env.DB, s.yaghane_id, true, duraklama) : {};
  const t = tahminEt(satirlar, s.kapasite_kg_saat, simdi, goz, bosalan);
  const liste = sirala(satirlar).map((x) => {
    const tah = duraklama ? null : t.byId[x.id];
    let saat = null;
    if (tah && x.durum === "sirada") {
      saat = gosterilenGun(tah.baslangic, simdi);
    }
    if (tah?.bitis != null && x.durum === "isleniyor") {
      saat = gosterilenGun(tah.bitis, simdi);
    }
    return {
      sira_no: x.sira_no,
      durum: x.durum,
      saat,
      maske: x.ad_maske || null,
      sen: x.id === s.id,
    };
  });
  return json({ fabrika: s.fabrika, guncel: saatDakika(simdi), duraklama: duraklama ? saatDakika(duraklama) : null, liste });
}

const BUL_YOK_MESAJ =
  "Bu bilgilerle sıra bulunamadı. Fişteki 4 haneli kodu ve ikinci bilgiyi (telefonun son 2 hanesi, kasa/çuval sayısı ya da dökmede kilo) kontrol et.";
const DUMMY_BUL_TUZ = "0000000000000000";
const DUMMY_BUL_OZET = "0000000000000000000000000000000000000000000";
const TURKCE_HARF = {
  ç: "c",
  ğ: "g",
  ı: "i",
  ö: "o",
  ş: "s",
  ü: "u",
  â: "a",
  î: "i",
  û: "u",
};

/** YD17.3 (H6): Yağhane adını büyük/küçük harf, Türkçe karakter ve noktalama farkı gözetmeden normalize eder. */
export function fabrikaAnahtari(metin) {
  const kucuk = String(metin || "")
    .trim()
    .replace(/İ/g, "i")
    .replace(/I/g, "ı")
    .toLowerCase()
    .replace(/\u0307/g, "");
  let sade = "";
  for (const ch of kucuk) {
    sade += TURKCE_HARF[ch] || ch;
  }
  return sade.replace(/[^a-z0-9]+/g, " ").trim();
}

/** YD17.3 (H6): Girilen yağhane adını kayıtlı yağhanelerle eşleştirir (önce tam, yoksa parça / kelime). */
export function fabrikaEsle(yaghaneler, giris) {
  const ham = String(giris || "").trim();
  if (ham.length > 120) {
    return [];
  }
  const aranan = fabrikaAnahtari(ham);
  const arananBitisik = aranan.replace(/ /g, "");
  if (arananBitisik.length < 2) {
    return [];
  }
  const arananKelimeler = aranan.split(" ").filter(Boolean);
  const tamlar = [];
  const parcalar = [];
  for (const y of yaghaneler) {
    const yKisa = fabrikaAnahtari(y.kisa_ad).replace(/ /g, "");
    const yAd = fabrikaAnahtari(y.ad);
    const yAdBitisik = yAd.replace(/ /g, "");
    const yAdKelimeler = yAd.split(" ").filter(Boolean);
    const tamMi =
      (yKisa && yKisa === arananBitisik) ||
      (yAd && yAd === aranan) ||
      (yAdBitisik && yAdBitisik === arananBitisik);
    if (tamMi) {
      tamlar.push(y);
      continue;
    }
    const ileri =
      (yAd && yAd.includes(aranan)) ||
      (yAdBitisik && yAdBitisik.includes(arananBitisik)) ||
      (yKisa && yKisa.includes(arananBitisik)) ||
      (arananKelimeler.length > 0 &&
        arananKelimeler.every((k) => yAdBitisik.includes(k) || yKisa.includes(k)));
    const geri =
      (yKisa && yKisa.length >= 2 && arananKelimeler.includes(yKisa)) ||
      (yAdKelimeler.length > 0 && yAdKelimeler.every((k) => arananKelimeler.includes(k)));
    if (ileri || geri) {
      parcalar.push(y);
    }
  }
  if (tamlar.length > 0) {
    return tamlar;
  }
  return parcalar;
}

/** YD17.3 (H6): Dökme satırda ikinci bilgi olarak girilen zeytin kilosunu ayrıştırır (4+ hane destekler, 0 reddeder). */
export function ekKgOku(metin) {
  const s = String(metin || "").trim().replace(/\s+/g, "");
  if (!s || s.length > 12) {
    return null;
  }
  let temiz = s;
  let ondalikli = false;
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    temiz = s.replace(/\./g, "");
  } else if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(s)) {
    temiz = s.replace(/\./g, "").replace(",", ".");
    ondalikli = true;
  } else if (/^\d{1,6}[,.]\d{1,2}$/.test(s)) {
    temiz = s.replace(",", ".");
    ondalikli = true;
  } else if (!/^\d{1,6}$/.test(s)) {
    return null;
  }
  const deger = Number(temiz);
  if (!Number.isFinite(deger) || deger <= 0 || deger > 200000) {
    return null;
  }
  return { deger, ondalikli };
}

async function ciftciBul(request, env, simdi) {
  const veri = await govdeOku(request);
  const gTuz = gizliTuz(env);
  const anahtar = "b:" + (await ipOzeti(request, gTuz, simdi));
  const d = await denemeSayisi(env.DB, anahtar, simdi, BUL_PENCERE_MS);
  if (d.n >= BUL_SINIRI) {
    const bekle = Math.max(1, Math.ceil((d.ilk + BUL_PENCERE_MS - simdi) / 1000));
    throw new Hata(429, "COK_DENEME", "Çok fazla deneme. Biraz bekle.", { bekle_sn: bekle });
  }
  await denemeYaz(env.DB, anahtar, simdi);
  const fabrikaHam = String(veri.fabrika || "").trim();
  const kod = String(veri.kod || "").trim();
  const ek = String(veri.ek ?? "").trim();
  const yaghaneler = await env.DB.prepare("SELECT id, ad, kisa_ad, gun_baslangic FROM yaghane").all();
  const eslesen = fabrikaEsle(yaghaneler.results || [], fabrikaHam);
  if (eslesen.length === 0) {
    throw new Hata(404, "FABRIKA_YOK", "Bu adla kayıtlı yağhane bulunamadı. Yağhanenin adını kontrol et.");
  }
  if (eslesen.length > 1) {
    throw new Hata(404, "COK_FABRIKA", "Birden fazla yağhane bu adla eşleşti. Yağhanenin adını biraz daha tam yaz.");
  }
  if (kod && !kodBicimi(kod)) {
    throw new Hata(404, "KOD_GECERSIZ", "Sıra kodu 4 rakam olmalı.");
  }
  const bulunamadi = new Hata(404, "YOK", BUL_YOK_MESAJ);
  const y = eslesen[0];
  const gun = yaghaneGunu(simdi, y.gun_baslangic);
  const kapTuruVar = await sutunVar(env.DB, "sira", "kap_turu");
  const kapSutunVar = await kapVarMi(env.DB);
  let kapSec = "";
  if (kapTuruVar && kapSutunVar) {
    kapSec = ", COALESCE(kap_turu, kap) AS kap";
  } else if (kapTuruVar) {
    kapSec = ", kap_turu AS kap";
  } else if (kapSutunVar) {
    kapSec = ", kap";
  }
  const adaylar = await env.DB.prepare(
    "SELECT token, kasa, kg, bul_tuz, bul_ozet" + kapSec + " FROM sira WHERE yaghane_id = ? AND kod = ? AND gun IN (?, ?)"
  ).bind(y.id, kod, gun, oncekiGun(gun)).all();
  const liste = adaylar.results || [];
  let bulunanToken = null;
  let kriptoYapildi = false;
  const kasaSayi = /^[0-9]{1,4}$/.test(ek) ? Number(ek) : 0;
  const ekKg = ekKgOku(ek);
  for (const a of liste) {
    const tuz = a.bul_tuz || DUMMY_BUL_TUZ;
    const oz = await bulOzeti(gTuz, tuz, kod, ek);
    kriptoYapildi = true;
    const telUyar = a.bul_ozet ? esit(oz, a.bul_ozet) : esit(oz, DUMMY_BUL_OZET);
    let uyar = false;
    if (a.bul_ozet) {
      uyar = telUyar;
    } else if (Number(a.kasa) > 0 && a.kap !== "dokme") {
      uyar = kasaSayi > 0 && kasaSayi === Number(a.kasa);
    } else {
      const satirKg = Number(a.kg);
      if (ekKg && Number.isFinite(satirKg) && satirKg > 0) {
        uyar = Math.abs(satirKg - ekKg.deger) < 0.01 || (!ekKg.ondalikli && Math.round(satirKg) === ekKg.deger);
      }
    }
    if (uyar && !bulunanToken) {
      bulunanToken = a.token;
    }
  }
  if (!kriptoYapildi) {
    const bosOz = await bulOzeti(gTuz, DUMMY_BUL_TUZ, kod || "0000", ek);
    esit(bosOz, DUMMY_BUL_OZET);
  }
  if (bulunanToken && (await tokenSatiri(env.DB, bulunanToken, simdi))) {
    return json({ token: bulunanToken });
  }
  throw bulunamadi;
}

// ===================================================================== ÇİFTÇİ BİLDİRİMİ

/** Bildirim yalnız açık VAPID anahtarı tanımlıysa çalışır; yoksa özellik uykudadır (düğme gösterilmez). */
function bildirimAcikMi(env) {
  return typeof env.VAPID_ACIK_ANAHTAR === "string" && env.VAPID_ACIK_ANAHTAR.length >= 80;
}

/** Tarayıcının push aboneliğinden gelen üç alan. Kişisel veri değil; endpoint bir cihaz tanımlayıcısıdır. */
function abonelikOku(veri) {
  const endpoint = String(veri.endpoint || "");
  const p256dh = String(veri.p256dh || "");
  const auth = String(veri.auth || "");
  if (!/^https:\/\//.test(endpoint) || endpoint.length > ENDPOINT_EN_COK) {
    return null;
  }
  if (!B64U_DESENI.test(p256dh) || p256dh.length < 40 || p256dh.length > 200) {
    return null;
  }
  if (!B64U_DESENI.test(auth) || auth.length < 8 || auth.length > 100) {
    return null;
  }
  return { endpoint, p256dh, auth };
}

/** "Sıram gelince haber ver": çiftçinin telefonunu bu sıraya (yalnız token'a) bağlar. İsim/telefon istenmez. */
async function bildirimAbone(request, env, simdi, token) {
  if (!bildirimAcikMi(env)) {
    throw new Hata(503, "KAPALI", "Bildirim şu an kapalı.");
  }
  const anahtar = "n:" + (await ipOzeti(request, gizliTuz(env), simdi));
  const d = await denemeSayisi(env.DB, anahtar, simdi, BILDIRIM_PENCERE_MS);
  if (d.n >= BILDIRIM_SINIRI) {
    const bekle = Math.max(1, Math.ceil((d.ilk + BILDIRIM_PENCERE_MS - simdi) / 1000));
    throw new Hata(429, "COK_DENEME", "Çok fazla istek. Biraz bekle.", { bekle_sn: bekle });
  }
  await denemeYaz(env.DB, anahtar, simdi);
  const veri = await govdeOku(request);
  const ab = abonelikOku(veri);
  if (!ab) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Bildirim bilgisi geçersiz.");
  }
  const s = await tokenSatiri(env.DB, token, simdi);
  if (!s) {
    throw new Hata(404, "YOK", "Bu sıra bulunamadı ya da süresi doldu.");
  }
  if (s.durum === "bitti" || s.durum === "iptal") {
    throw new Hata(409, "BITTI", "Bu sıra tamamlanmış; bildirim gerekmez.");
  }
  // Aynı telefon aynı sıraya yeniden abone olursa esik_durumu korunur: gönderilmiş haber tekrar gitmez.
  await env.DB.prepare(
    "INSERT INTO bildirim_abone (yaghane_id, token, endpoint, p256dh, auth, esik_durumu, olusturma) " +
      "VALUES (?, ?, ?, ?, ?, 0, ?) " +
      "ON CONFLICT(token, endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, olusturma = excluded.olusturma"
  )
    .bind(s.yaghane_id, token, ab.endpoint, ab.p256dh, ab.auth, simdi)
    .run();
  return json({ ok: true }, 201);
}

/** "Vazgeç": bu telefonun (endpoint verilirse) ya da bu sıraya bağlı tüm aboneliklerin silinmesi. */
async function bildirimVazgec(request, env, simdi, token) {
  if (!tokenBicimi(token)) {
    throw new Hata(404, "YOK", "Bulunamadı.");
  }
  const veri = await govdeOku(request).catch(() => ({}));
  const endpoint = String(veri.endpoint || "");
  if (endpoint && endpoint.length <= ENDPOINT_EN_COK) {
    await env.DB.prepare("DELETE FROM bildirim_abone WHERE token = ? AND endpoint = ?").bind(token, endpoint).run().catch(() => {});
  } else {
    await env.DB.prepare("DELETE FROM bildirim_abone WHERE token = ?").bind(token).run().catch(() => {});
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

// FCM kayıt anahtarı: cihaz tanımlayıcısı (uzun, nokta/iki nokta/alt çizgi/tire içerebilir). Kişisel veri değil.
function fcmTokenBicimi(v) {
  return typeof v === "string" && /^[A-Za-z0-9:_.-]{64,4096}$/.test(v);
}

/** "Sıram gelince anında haber ver": çiftçinin cihazını bu sıraya (yalnız token'a) bağlar. İsim/telefon istenmez. */
async function fcmAbone(request, env, simdi, token) {
  if (!fcmAcikMi(env)) {
    throw new Hata(503, "KAPALI", "Anlık bildirim şu an kapalı.");
  }
  const anahtar = "n:" + (await ipOzeti(request, gizliTuz(env), simdi));
  const d = await denemeSayisi(env.DB, anahtar, simdi, BILDIRIM_PENCERE_MS);
  if (d.n >= BILDIRIM_SINIRI) {
    const bekle = Math.max(1, Math.ceil((d.ilk + BILDIRIM_PENCERE_MS - simdi) / 1000));
    throw new Hata(429, "COK_DENEME", "Çok fazla istek. Biraz bekle.", { bekle_sn: bekle });
  }
  await denemeYaz(env.DB, anahtar, simdi);
  const veri = await govdeOku(request);
  const fcm = String(veri.fcm || "");
  if (!fcmTokenBicimi(fcm)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Bildirim bilgisi geçersiz.");
  }
  const s = await tokenSatiri(env.DB, token, simdi);
  if (!s) {
    throw new Hata(404, "YOK", "Bu sıra bulunamadı ya da süresi doldu.");
  }
  if (s.durum === "bitti" || s.durum === "iptal") {
    throw new Hata(409, "BITTI", "Bu sıra tamamlanmış; bildirim gerekmez.");
  }
  // Aynı cihaz aynı sıraya yeniden abone olursa esik_durumu korunur: gönderilmiş haber tekrar gitmez.
  await env.DB.prepare(
    "INSERT INTO fcm_abone (yaghane_id, token, fcm, esik_durumu, olusturma) VALUES (?, ?, ?, 0, ?) " +
      "ON CONFLICT(token, fcm) DO UPDATE SET olusturma = excluded.olusturma"
  )
    .bind(s.yaghane_id, token, fcm, simdi)
    .run();
  return json({ ok: true }, 201);
}

/** "Vazgeç": bu cihazın (fcm verilirse) ya da bu sıraya bağlı tüm FCM aboneliklerinin silinmesi. */
async function fcmVazgec(request, env, simdi, token) {
  if (!tokenBicimi(token)) {
    throw new Hata(404, "YOK", "Bulunamadı.");
  }
  const veri = await govdeOku(request).catch(() => ({}));
  const fcm = String(veri.fcm || "");
  if (fcm && fcm.length <= 4096) {
    await env.DB.prepare("DELETE FROM fcm_abone WHERE token = ? AND fcm = ?").bind(token, fcm).run().catch(() => {});
  } else {
    await env.DB.prepare("DELETE FROM fcm_abone WHERE token = ?").bind(token).run().catch(() => {});
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}

function ciftciLinki(env, token) {
  const taban = env.SITE_ORIGIN || "https://sira.zeytindefteri.tr";
  return taban + "/" + token;
}

// Uygulamanın App Link'i /s/<token>'ı açar (AndroidManifest pathPrefix="/s/"). Anlık bildirim bu linki taşır.
function ciftciAppLinki(env, token) {
  const taban = env.SITE_ORIGIN || "https://sira.zeytindefteri.tr";
  return taban + "/s/" + token;
}

/** Bir satırın hedef bildirimi: {bit, baslik, metin} ya da null. Web push ile FCM aynı metni kullanır. */
function siraHedefMesaji(s, satirlar) {
  const hedef = hedefEsik(s, satirlar);
  if (hedef === 0) {
    return null;
  }
  if (hedef === 2) {
    return { bit: 2, baslik: "Sıra sende", metin: "Sıra sana geldi. (kod " + s.kod + ")" };
  }
  const onunde = onundekiler(satirlar, s);
  return { bit: 1, baslik: "Sıran yaklaştı", metin: "Önünde " + onunde + " kişi kaldı, yola çıkabilirsin. (kod " + s.kod + ")" };
}

/** Bir satırın hedef eşiği: 2 = sıra sende (başladı ya da önünde 0), 1 = yaklaştı (önünde 1-2), 0 = yok. */
function hedefEsik(s, satirlar) {
  if (s.durum === "isleniyor") {
    return 2;
  }
  if (s.durum !== "sirada") {
    return 0;
  }
  const onunde = onundekiler(satirlar, s);
  if (onunde === 0) {
    return 2;
  }
  if (onunde <= 2) {
    return 1;
  }
  return 0;
}

/** Tek aboneye gönderim + sonuç kaydı. Hata yutulur: bir çiftçiye ulaşılamaması ötekileri etkilemez. */
async function aboneyeGonder(env, a, mesaj, bit, simdi) {
  try {
    const r = await webPushGonder(env, a, mesaj, simdi);
    if (r.sil) {
      await env.DB.prepare("DELETE FROM bildirim_abone WHERE token = ? AND endpoint = ?").bind(a.token, a.endpoint).run().catch(() => {});
      return;
    }
    await env.DB.prepare("UPDATE bildirim_abone SET esik_durumu = esik_durumu | ? WHERE token = ? AND endpoint = ?").bind(bit, a.token, a.endpoint).run().catch(() => {});
  } catch {
    // Gönderim hatası sıra işlemini etkilemez; sonraki durum değişiminde yeniden denenir.
  }
}

/** Durum değişince eşiğe inen çiftçilere haber atar. Her eşik bir kez (esik_durumu biti).
 *  Gece kuralı yok: fabrikalar sezonda gece de çalışır, çiftçi gece de sırasını bekler. */
export async function bildirimTetikle(env, yaghaneId, simdi) {
  if (!bildirimAcikMi(env)) {
    return;
  }
  const abonelerR = await env.DB.prepare("SELECT token, endpoint, p256dh, auth, esik_durumu FROM bildirim_abone WHERE yaghane_id = ?")
    .bind(yaghaneId)
    .all()
    .catch(() => null);
  const aboneler = abonelerR && abonelerR.results ? abonelerR.results : [];
  if (!aboneler.length) {
    return;
  }
  const satirlarR = await env.DB.prepare("SELECT id, token, kod, durum, konum FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF).bind(yaghaneId).all();
  const satirlar = satirlarR.results || [];
  const satirByToken = new Map();
  for (const s of satirlar) {
    satirByToken.set(s.token, s);
  }
  const isler = [];
  for (const a of aboneler) {
    const s = satirByToken.get(a.token);
    if (!s) {
      continue;
    }
    const m = siraHedefMesaji(s, satirlar);
    if (!m) {
      continue;
    }
    if ((a.esik_durumu & m.bit) !== 0) {
      continue;
    }
    const mesaj = mesajGovdesi(m.baslik, m.metin, ciftciLinki(env, s.token));
    isler.push(aboneyeGonder(env, a, mesaj, m.bit, simdi));
  }
  await Promise.allSettled(isler);
}

/** Tek FCM cihazına gönderim + sonuç kaydı. Hata yutulur: bir çiftçiye ulaşılamaması ötekileri etkilemez. */
async function fcmAboneyeGonder(env, a, s, m, simdi) {
  try {
    const veri = {
      type: "sira",
      sira_token: s.token,
      baslik: m.baslik,
      metin: m.metin,
      url: ciftciAppLinki(env, s.token),
      id: s.token + "-" + m.bit,
    };
    if (m.tur) {
      veri.tur = m.tur;
    }
    const r = await fcmGonder(env, a.fcm, { baslik: m.baslik, metin: m.metin, data: veri, veriYalniz: Boolean(m.veriYalniz) }, simdi);
    if (r.sil) {
      await env.DB.prepare("DELETE FROM fcm_abone WHERE token = ? AND fcm = ?").bind(a.token, a.fcm).run().catch(() => {});
      return;
    }
    // Yalnız başarılı gönderimde eşik işaretlenir: OAuth/FCM erişilemezse sonraki durum değişiminde yeniden denenir.
    if (r.durum >= 200 && r.durum < 300) {
      await env.DB.prepare("UPDATE fcm_abone SET esik_durumu = esik_durumu | ? WHERE token = ? AND fcm = ?").bind(m.bit, a.token, a.fcm).run().catch(() => {});
    }
  } catch {
    // Gönderim hatası sıra işlemini etkilemez.
  }
}

/** Durum değişince eşiğe inen çiftçilere ANLIK (FCM) haber atar. Web push'tan bağımsız; aynı eşik mantığı. */
export async function fcmTetikle(env, yaghaneId, simdi) {
  if (!fcmAcikMi(env)) {
    return;
  }
  const abonelerR = await env.DB.prepare("SELECT token, fcm, esik_durumu FROM fcm_abone WHERE yaghane_id = ?")
    .bind(yaghaneId)
    .all()
    .catch(() => null);
  const aboneler = abonelerR && abonelerR.results ? abonelerR.results : [];
  if (!aboneler.length) {
    return;
  }
  const satirlarR = await env.DB.prepare("SELECT id, token, kod, durum, konum FROM sira WHERE yaghane_id = ? AND durum IN " + AKTIF).bind(yaghaneId).all();
  const satirlar = satirlarR.results || [];
  const satirByToken = new Map();
  for (const s of satirlar) {
    satirByToken.set(s.token, s);
  }
  const isler = [];
  for (const a of aboneler) {
    const s = satirByToken.get(a.token);
    if (!s) {
      continue;
    }
    const m = siraHedefMesaji(s, satirlar);
    if (!m) {
      continue;
    }
    if ((a.esik_durumu & m.bit) !== 0) {
      continue;
    }
    isler.push(fcmAboneyeGonder(env, a, s, m, simdi));
  }
  await Promise.allSettled(isler);
}

/** Sıra işlemini bloklamadan tetikle: waitUntil ile cevaptan sonra çalışır, hatası yutulur.
 *  Web push (VAPID) ve anlık FCM birbirinden bağımsız; biri kapalıyken öteki çalışır. */
/** Yağ hazır biti (eşik bitleriyle aynı alanda): 1 = yaklaştı, 2 = sıra sende, 4 = yağ hazır. */
export const YAG_HAZIR_BITI = 4;

/**
 * Yağ yazılınca o sırayı takip eden cihazlara BİR KEZ "Yağın hazır" haberi. Mesajda litre yok: FCM bildirimi
 * Google'dan açık geçer; miktar çiftçinin kendi sayfasında/uygulamasında görünür (yalnız kod gider).
 * Yağ düzeltilince ya da geri alınıp yeniden yazılınca tekrar gönderilmez (bit işaretli).
 */
export async function yagBildir(env, yaghaneId, siraId, simdi) {
  const s = await env.DB.prepare("SELECT id, token, kod, durum, yag_kg FROM sira WHERE id = ? AND yaghane_id = ?")
    .bind(siraId, yaghaneId)
    .first();
  if (!s || s.durum !== "bitti" || !s.yag_kg) {
    return;
  }
  // tur "yag" + yalnız veri: uygulama uyanır, isimli tam mesajı ("Sayın …, 718 kg zeytininizden 153 litre…")
  // telefonda kendisi kurar. Buradaki kısa metin yalnız eski sürümler ve ağ yokken yedektir.
  const m = {
    bit: YAG_HAZIR_BITI,
    tur: "yag",
    veriYalniz: true,
    baslik: "Yağın hazır",
    metin: "Sıkım bitti, yağın hazır. Litresini sıra sayfanda gör. (kod " + s.kod + ")",
  };
  const isler = [];
  if (fcmAcikMi(env)) {
    const r = await env.DB.prepare("SELECT token, fcm, esik_durumu FROM fcm_abone WHERE token = ?").bind(s.token).all().catch(() => null);
    for (const a of (r && r.results) || []) {
      if ((a.esik_durumu & m.bit) === 0) {
        isler.push(fcmAboneyeGonder(env, a, s, m, simdi));
      }
    }
  }
  if (bildirimAcikMi(env)) {
    const r = await env.DB.prepare("SELECT token, endpoint, p256dh, auth, esik_durumu FROM bildirim_abone WHERE token = ?")
      .bind(s.token)
      .all()
      .catch(() => null);
    for (const a of (r && r.results) || []) {
      if ((a.esik_durumu & m.bit) === 0) {
        isler.push(aboneyeGonder(env, a, mesajGovdesi(m.baslik, m.metin, ciftciLinki(env, s.token)), m.bit, simdi));
      }
    }
  }
  await Promise.allSettled(isler);
}

function bildirimTetikleGuvenli(env, ctx, yaghaneId, simdi) {
  const is = Promise.allSettled([
    bildirimTetikle(env, yaghaneId, simdi),
    fcmTetikle(env, yaghaneId, simdi),
  ]);
  if (ctx && typeof ctx.waitUntil === "function") {
    ctx.waitUntil(is);
  }
}

// ===================================================================== YÖNLENDİRME

/** API girişi: yönlendirme, kota ölçümü (YD18 D6) ve destek oturumunun başarılı yazma işlemi olay tablosuna (YD9, C9). */
export async function apiIstegi(request, env, ctx, simdi) {
  const rawDb = env && env.DB ? env.DB : null;
  const sariliEnv = rawDb ? { ...env, DB: kotaDbSar(rawDb) } : env;
  const oncekiGun = rawDb ? kotaIstekArtir(rawDb, simdi) : null;
  const cevap = await apiYonlendir(request, sariliEnv, ctx, simdi, rawDb);
  if (sariliEnv.DB) {
    // İş zaten yapıldı; olay yazılamazsa cevap bozulmaz (ayrıntı loglanmaz).
    await destekIslemiKaydet(request, sariliEnv, simdi, cevap).catch(() => null);
  }
  if (rawDb) {
    kotaBosaltPlanla(rawDb, env, ctx, simdi, oncekiGun);
  }
  return cevap;
}

async function apiYonlendir(request, env, ctx, simdi, rawDb = null) {
  const url = new URL(request.url);
  const yol = url.pathname;
  const yontem = request.method;
  try {
    if (!env.DB) {
      throw new Hata(503, "YAPILANDIRILMADI", "Veritabanı bağlı değil.");
    }
    kaynakDenetle(request, env);
    await istekSay(env, ctx, simdi);
    if (yol === "/api/saglik" && yontem === "GET") {
      return json({ ok: true });
    }
    if (yol === "/api/yaghane/giris" && yontem === "POST") {
      return await giris(request, env, simdi);
    }
    if (yol === "/api/yaghane/cikis" && yontem === "POST") {
      return await cikis(request, env, simdi);
    }
    if (yol === "/api/yaghane/gun" && yontem === "GET") {
      return await gunListesi(request, env, ctx, simdi);
    }
    if (yol === "/api/yaghane/hata" && yontem === "POST") {
      return await hataBildirimi(request, env, simdi, { Hata, govdeOku, oturumGerekli }, ctx);
    }
    if (yol === "/api/yaghane/destek-islemleri" && yontem === "GET") {
      return await destekIslemleri(request, env, simdi, { Hata, json, oturumGerekli });
    }
    const talepCevap = await talepIstegi(yol, yontem, request, env, simdi, ctx, {
      Hata, json, govdeOku, oturumGerekli,
    });
    if (talepCevap) {
      return talepCevap;
    }
    const destekCevap = await destekIstegi(yol, yontem, request, env, simdi, ctx, {
      Hata, json, govdeOku, gizliTuz: () => gizliTuz(env), patronIteleGuvenli,
    });
    if (destekCevap) {
      return destekCevap;
    }
    const cihazCevap = await cihazIstegi(yol, yontem, request, env, simdi, {
      Hata, json, govdeOku, oturumGerekli, gizliTuz: () => gizliTuz(env),
    });
    if (cihazCevap) {
      return cihazCevap;
    }
    const izCevap = await izIstegi(yol, yontem, request, env, simdi, {
      Hata, json, govdeOku, oturumGerekli, anahtarIziDenetle,
    });
    if (izCevap) {
      return izCevap;
    }
    const dokuldu = /^\/api\/yaghane\/sira\/([0-9]{1,12})\/dokuldu(\/geri)?$/.exec(yol);
    if (dokuldu && yontem === "POST") {
      return await havuzIsareti(request, env, simdi, Number(dokuldu[1]), Boolean(dokuldu[2]));
    }
    const gozCevap = await gozIstegi(yol, yontem, request, env, simdi, {
      Hata,
      json,
      govdeOku,
      oturumGerekli,
      patronGerekli,
    });
    if (gozCevap) {
      return gozCevap;
    }
    if (yol === "/api/yaghane/kokpit" && yontem === "GET") {
      return await kokpit(request, env, simdi);
    }
    if (yol === "/api/yaghane/olaylar" && yontem === "GET") {
      return await olaylar(request, env, simdi);
    }
    if (yol === "/api/yaghane/olaylar/okundu" && yontem === "POST") {
      return await olaylarOkundu(request, env, simdi);
    }
    if (yol === "/api/yaghane/patron/cihaz" && yontem === "POST") {
      return await patronCihazKaydet(request, env, simdi);
    }
    if (yol === "/api/yaghane/patron/cihaz" && yontem === "DELETE") {
      return await patronCihazSil(request, env, simdi);
    }
    if (yol === "/api/yaghane/patron/ayar" && yontem === "POST") {
      return await patronAyarDegistir(request, env, simdi);
    }
    if (yol === "/api/yaghane/sira" && yontem === "POST") {
      return await yeniMusteri(request, env, simdi);
    }
    if (yol === "/api/yaghane/yedek" && yontem === "POST") {
      return await kodYedegi(request, env, simdi);
    }
    if (yol === "/api/yaghane/rapor" && yontem === "GET") {
      return await rapor(request, env, simdi);
    }
    if (yol === "/api/yaghane/bidon" && ["GET","POST"].includes(yontem)) {
      const o = await oturumGerekli(request,env,simdi);
      const db = env.DB;
      if (!(await gocBidonVar(db))) throw new Hata(503,"GOC_GEREKLI","Bidon göçü gerekli.");
      if (yontem === "GET") {
        if (!url.searchParams.has("foto")) return json({bidonlar:await turler(db,o)});
        const r = await db.prepare("SELECT f.* FROM bidon_foto f JOIN bidon_tur t ON t.id=f.tur_id WHERE t.yaghane_id=? AND t.id=?")
          .bind(o.yaghane_id,Number(url.searchParams.get("foto"))).first();
        if (!r) throw new Hata(404,"YOK","Fotoğraf bulunamadı.");
        return new Response(Uint8Array.from(atob(r.veri),x=>x.charCodeAt(0)),{headers:{
          "Content-Type":r.mime,"Cache-Control":"private, max-age=86400","Vary":"Cookie","X-Content-Type-Options":"nosniff"
        }});
      }
      ofisGerekli(o);
      const v = await govdeOku(request,83000);
      if (v.sira_id && Array.isArray(v.bidonlar)) {
        return await tekSefer(env,o,v,simdi,async()=>{
          const s = await db.prepare("SELECT id FROM sira WHERE id=? AND yaghane_id=? AND durum IN ('sirada','isleniyor')")
            .bind(v.sira_id,o.yaghane_id).first();
          if (!s) throw new Hata(409,"GECERSIZ_ISTEK","Sıra değişti.");
          const b = await getirilenOku(db,o,v,Hata);
          await db.batch([
            db.prepare("UPDATE sira SET bidon_adet=?,bidon_lt=? WHERE id=?").bind(b.adet,b.lt,s.id),
            db.prepare("UPDATE sira_bidon SET getirilen=0 WHERE sira_id=?").bind(s.id),
            getiriSorgu(db,s.id,b)
          ]);
          await veriSurumArtir(db,o.yaghane_id);
          return {durum:200,sonuc:{id:s.id}};
        });
      }
      await yonetimGerekli(db,o,Hata);
      return await tekSefer(env,o,v,simdi,async()=>{
        const once = v.id!=null && v.fiyat_kurus!==undefined
          ? await db.prepare("SELECT fiyat_kurus FROM bidon_tur WHERE id=? AND yaghane_id=?").bind(v.id,o.yaghane_id).first()
          : null;
        const id = await turYaz(db,o,v,Hata);
        await veriSurumArtir(db,o.yaghane_id);
        await izOlayi2Yaz(db,o,{simdi,kod:"AYAR_DEGISTI",islem:v.id?"bidon_duzenle":"bidon_ekle",yeni:id});
        if (once && once.fiyat_kurus!==v.fiyat_kurus) {
          await izOlayi2Yaz(db,o,{simdi,kod:"AYAR_DEGISTI",islem:"kap_fiyat",eski:once.fiyat_kurus,yeni:v.fiyat_kurus});
        }
        return {durum:200,sonuc:{id}};
      });
    }
    if (yol === "/api/yaghane/ayar" && yontem === "PUT") {
      return await ayarDegistir(request, env, simdi);
    }
    if (yol === "/api/yaghane/kullanicilar" && yontem === "GET") {
      return await kullaniciListesi(request, env, simdi);
    }
    if (yol === "/api/yaghane/kullanicilar" && yontem === "POST") {
      return await kullaniciEkle(request, env, simdi);
    }
    const kSifre = /^\/api\/yaghane\/kullanicilar\/([0-9]{1,12})\/sifre$/.exec(yol);
    if (kSifre && yontem === "PUT") {
      return await kullaniciSifre(request, env, simdi, Number(kSifre[1]));
    }
    const kSil = /^\/api\/yaghane\/kullanicilar\/([0-9]{1,12})$/.exec(yol);
    if (kSil && yontem === "DELETE") {
      return await kullaniciSil(request, env, simdi, Number(kSil[1]));
    }
    if (yol === "/api/yaghane/uretici" && yontem === "GET") {
      return await ureticiListesi(request, env, simdi);
    }
    if (yol === "/api/yaghane/uretici" && yontem === "POST") {
      return await ureticiEkle(request, env, simdi);
    }
    const uretici = /^\/api\/yaghane\/uretici\/([0-9]{1,12})$/.exec(yol);
    if (uretici && yontem === "PUT") {
      return await ureticiDegistir(request, env, simdi, Number(uretici[1]));
    }
    if (yol === "/api/yaghane/cari" && yontem === "GET") {
      return await cariListesi(request, env, simdi);
    }
    if (yol === "/api/yaghane/cari" && yontem === "POST") {
      return await cariEkle(request, env, simdi, ctx);
    }
    if (yol === "/api/yaghane/kasa" && yontem === "GET") {
      return await kasaListesi(request, env, simdi);
    }
    if (yol === "/api/yaghane/kasa" && yontem === "POST") {
      return await kasaEkle(request, env, simdi);
    }
    const kasaIslem = /^\/api\/yaghane\/kasa\/([0-9]{1,12})\/(duzelt|iptal)$/.exec(yol);
    if (kasaIslem && yontem === "POST" && kasaIslem[2] === "duzelt") {
      return await kasaDuzelt(request, env, simdi, ctx, Number(kasaIslem[1]));
    }
    if (kasaIslem && yontem === "POST") {
      return await kasaIptal(request, env, simdi, ctx, Number(kasaIslem[1]));
    }
    if (yol === "/api/yaghane/gun-kapanis" && yontem === "GET") {
      return await kapanisListesi(request, env, simdi);
    }
    if (yol === "/api/yaghane/gun-kapanis" && yontem === "POST") {
      return await kapanisYaz(request, env, simdi, ctx);
    }
    if (yol === "/api/yaghane/kasa-acilis" && yontem === "GET") {
      return await kasaAcilisGetir(request, env, simdi);
    }
    if (yol === "/api/yaghane/kasa-acilis" && yontem === "POST") {
      return await kasaAcilisYaz(request, env, simdi);
    }
    if (yol === "/api/yaghane/durakla" && yontem === "POST") {
      return await duraklat(request, env, simdi, ctx);
    }
    if (yol.startsWith("/api/yaghane/sms")) {
      return await smsIstegi(request, env, simdi, ctx, yol, yontem, { Hata, govdeOku, json, ofisGerekli, oturumGerekli });
    }
    const kabulCevap = await kabulIstegi(yol, yontem, request, env, simdi, {
      Hata,
      govdeOku,
      json,
      ofisGerekli,
      oturumGerekli,
      tekSefer,
      duraklamaOku,
      gizliTuz: () => gizliTuz(env),
      satirEkle,
      kapYaz,
      origin: siteOrigin(env, request),
    });
    if (kabulCevap) {
      return kabulCevap;
    }
    const aracCevap = await aracIstegi(yol, yontem, request, env, simdi, {
      Hata,
      govdeOku,
      json,
      ofisGerekli,
      oturumGerekli,
      tekSefer,
    });
    if (aracCevap) {
      return aracCevap;
    }
    if (yol === "/api/yaghane/anahtar" && yontem === "PUT") {
      return await anahtarIzi(request, env, simdi);
    }
    if (yol === "/api/yaghane/anahtar/etki" && yontem === "GET") {
      return await anahtarEtkisi(request, env, simdi);
    }
    const maske = /^\/api\/yaghane\/sira\/([0-9]{1,12})\/maske$/.exec(yol);
    if (maske && yontem === "PUT") {
      return await maskeYaz(request, env, simdi, Number(maske[1]));
    }
    const ekranAd = /^\/api\/yaghane\/sira\/([0-9]{1,12})\/ekran-ad$/.exec(yol);
    if (ekranAd && yontem === "POST") {
      return await ekranAdYaz(request, env, simdi, Number(ekranAd[1]));
    }
    const islem = /^\/api\/yaghane\/sira\/([0-9]{1,12})\/(baslat|bitti|yag|iptal|tasi|geri|duzelt|teslim)$/.exec(yol);
    if (islem && yontem === "POST") {
      return await durumIslemi(request, env, simdi, Number(islem[1]), islem[2], ctx);
    }
    const kantarIslem = /^\/api\/yaghane\/sira\/([0-9]{1,12})\/(tartim|parca)$/.exec(yol);
    if (kantarIslem && yontem === "POST") {
      return await kantarIstegi(request, env, simdi, Number(kantarIslem[1]), kantarIslem[2], {
        Hata, oturumGerekli, govdeOku, tekSefer, duraklamaOku, gizliTuz: () => gizliTuz(env), satirEkle, kapYaz, origin: siteOrigin(env, request), ctx,
      });
    }
    if (yol === "/api/sira/bul" && yontem === "POST") {
      return await ciftciBul(request, env, simdi);
    }
    const ciftci = /^\/api\/sira\/([A-Za-z0-9_-]{1,64})$/.exec(yol);
    if (ciftci && yontem === "GET") {
      return await ciftciDurumu(env, ciftci[1], simdi);
    }
    const liste = /^\/api\/sira\/([A-Za-z0-9_-]{1,64})\/liste$/.exec(yol);
    if (liste && yontem === "GET") {
      return await ciftciListesi(env, liste[1], simdi);
    }
    const bildirim = /^\/api\/sira\/([A-Za-z0-9_-]{1,64})\/bildirim$/.exec(yol);
    if (bildirim && yontem === "POST") {
      return await bildirimAbone(request, env, simdi, bildirim[1]);
    }
    if (bildirim && yontem === "DELETE") {
      return await bildirimVazgec(request, env, simdi, bildirim[1]);
    }
    const fcm = /^\/api\/sira\/([A-Za-z0-9_-]{1,64})\/fcm$/.exec(yol);
    if (fcm && yontem === "POST") {
      return await fcmAbone(request, env, simdi, fcm[1]);
    }
    if (fcm && yontem === "DELETE") {
      return await fcmVazgec(request, env, simdi, fcm[1]);
    }
    const stokCevap = await stokIstegi(yol, yontem, request, env, simdi, ctx, bakimYardim());
    if (stokCevap) {
      return stokCevap;
    }
    const bakimCevap = await bakimIstegi(yol, yontem, request, env, simdi, ctx, bakimYardim());
    if (bakimCevap) {
      return bakimCevap;
    }
    throw new Hata(404, "YOK", "Bulunamadı.");
  } catch (e) {
    if (e instanceof Hata) {
      return hataCevabi(e);
    }
    const d1Sinir = d1SinirYakala(e, rawDb, env, ctx, simdi);
    if (d1Sinir) {
      return json(d1Sinir.govde, d1Sinir.durum);
    }
    // İç hata: ayrıntı (ve olası kişisel veri) cevaba ya da loga yazılmaz.
    return json({ hata: "SUNUCU", kod: "S-101", mesaj: "Bir sorun oldu, tekrar dene." }, 500);
  }
}

function bakimYardim() {
  return {
    Hata,
    json,
    govdeOku,
    oturumGerekli,
    ofisGerekli,
    kasaAcikGerekli,
    gocKasaGerekli,
    kasaGunu,
    kasaOplariBos,
    kapanisBul,
    gocOlayVar,
    patronIteleGuvenli,
  };
}
