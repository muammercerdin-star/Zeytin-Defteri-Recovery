// Fabrika anahtarı: görünen ad tarayıcıda şifrelenir, sunucu (Cloudflare) yalnız şifreli metni görür.
// Ofis kurulumda üretir; havuzcu telefonuna QR (adres #anahtar=… parçası sunucuya gitmez) ya da parola ile
// bir kez aktarılır. Giriş şifresinden ayrıdır. Sunucuda yalnız parmak izi (iz) durur.
// Ağ, CDN ve depolama yok: saf WebCrypto (tarayıcı ve Node testleri aynı kodu çalıştırır).

export const SURUM = "1";
export const SIR_BAYT = 20;
export const AD_EN_COK_BAYT = 80;
const ALFABE = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64u(bytes) {
  let s = "";
  for (const b of bytes) {
    s += String.fromCharCode(b);
  }
  return btoa(s).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

export function unb64u(text) {
  const raw = atob(text.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export function yeniSir() {
  return crypto.getRandomValues(new Uint8Array(SIR_BAYT));
}

function base32(bytes) {
  let out = "";
  let acc = 0;
  let bits = 0;
  for (const b of bytes) {
    acc = (acc << 8) | b;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      out += ALFABE[(acc >>> bits) & 31];
    }
  }
  if (bits > 0) {
    out += ALFABE[(acc << (5 - bits)) & 31];
  }
  return out;
}

/** Tek ağırlıklar (2i+1): tek bir harfin yanlış yazılması her zaman yakalanır. */
function denetimHarfi(govde) {
  let t = 0;
  for (let i = 0; i < govde.length; i++) {
    t = (t + (2 * i + 1) * ALFABE.indexOf(govde[i])) % 32;
  }
  return ALFABE[t];
}

/** Elle yazılabilen parola: 32 harf + 1 denetim harfi, 4'lü gruplar ("ABCD-EFGH-…-K"). */
export function parolaYaz(sir) {
  const govde = base32(sir);
  const tam = govde + denetimHarfi(govde);
  return tam.match(/.{1,4}/g).join("-");
}

/** Yazılan parolayı okur (boşluk/tire/küçük harf, O→0, I/L→1 düzeltilir); yanlışsa null. */
export function parolaOku(text) {
  if (typeof text !== "string") {
    return null;
  }
  const temiz = text.toUpperCase().replace(/[\s-]/g, "").replaceAll("O", "0").replaceAll("I", "1").replaceAll("L", "1");
  if (temiz.length !== 33 || [...temiz].some((c) => !ALFABE.includes(c))) {
    return null;
  }
  const govde = temiz.slice(0, 32);
  if (denetimHarfi(govde) !== temiz[32]) {
    return null;
  }
  const out = new Uint8Array(SIR_BAYT);
  let acc = 0;
  let bits = 0;
  let n = 0;
  for (const c of govde) {
    acc = (acc << 5) | ALFABE.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      out[n] = (acc >>> bits) & 255;
      n += 1;
    }
  }
  return out;
}

async function hkdf(sir, bilgi, bitSayisi) {
  const anahtar = await crypto.subtle.importKey("raw", sir, "HKDF", false, ["deriveBits"]);
  const params = { name: "HKDF", hash: "SHA-256", salt: enc.encode("zeytin-sira"), info: enc.encode(bilgi) };
  const bits = await crypto.subtle.deriveBits(params, anahtar, bitSayisi);
  return new Uint8Array(bits);
}

/** Sunucuda duran parmak izi (11 karakter): anahtarı vermez, doğru anahtar mı diye bakmaya yarar. */
export async function iz(sir, kisaAd) {
  return b64u(await hkdf(sir, "zeytin-sira/iz/" + kisaAd, 64));
}

/** AES-GCM 256 ad anahtarı (dışarı aktarılamaz). */
export async function adAnahtari(sir, kisaAd) {
  const ham = await hkdf(sir, "zeytin-sira/ad/" + kisaAd, 256);
  return crypto.subtle.importKey("raw", ham, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

/** Görünen adı kısaltıp temizler; çok uzunsa keser (en çok 80 bayt). */
export function adTemizle(ad) {
  let temiz = String(ad || "").replace(/\s+/g, " ").trim();
  while (enc.encode(temiz).length > AD_EN_COK_BAYT) {
    temiz = temiz.slice(0, -1);
  }
  return temiz;
}

export async function adSifrele(anahtar, kisaAd, ad) {
  const temiz = adTemizle(ad);
  if (!temiz) {
    return null;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const params = { name: "AES-GCM", iv, additionalData: enc.encode("zeytin-sira|" + kisaAd) };
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, anahtar, enc.encode(temiz)));
  const birlesik = new Uint8Array(iv.length + ct.length);
  birlesik.set(iv, 0);
  birlesik.set(ct, iv.length);
  return SURUM + "." + b64u(birlesik);
}

/** Çözülemezse (yanlış anahtar, başka fabrika, bozuk) null. */
export async function adCoz(anahtar, kisaAd, metin) {
  if (typeof metin !== "string" || !metin.startsWith(SURUM + ".")) {
    return null;
  }
  try {
    const birlesik = unb64u(metin.slice(2));
    const iv = birlesik.slice(0, 12);
    const params = { name: "AES-GCM", iv, additionalData: enc.encode("zeytin-sira|" + kisaAd) };
    const acik = await crypto.subtle.decrypt(params, anahtar, birlesik.slice(12));
    return dec.decode(acik);
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------- sıra listesi maskesi
// Çiftçilerin gördüğü sıra listesindeki "Al* Özd**" maskesi de sunucuda şifreli durur. Liste anahtarı fabrika
// sırrından tek yönlü türetilir (fabrika anahtarını vermez); çiftçiye yalnız fiş/QR linkinin # parçasıyla gider
// (tarayıcılar # sonrasını sunucuya göndermez). Uygulama maskeyi telefonda çözer.

export const LISTE_EK_VERI = "zeytin-sira-liste";

/** 32 baytlık ham liste anahtarı (çiftçiye link # parçasında b64u olarak verilir). */
export async function listeAnahtariHam(sir, kisaAd) {
  return hkdf(sir, "zeytin-sira/liste/" + kisaAd, 256);
}

async function listeAnahtari(ham, kullanim) {
  return crypto.subtle.importKey("raw", ham, { name: "AES-GCM" }, false, [kullanim]);
}

/** Maskeyi şifreler: "1." + b64u(iv(12) + şifreli + etiket(16)). Maske boşsa null. */
export async function maskeSifrele(ham, maske) {
  const temiz = String(maske || "").trim();
  if (!temiz || !ham) {
    return null;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const params = { name: "AES-GCM", iv, additionalData: enc.encode(LISTE_EK_VERI) };
  const anahtar = await listeAnahtari(ham, "encrypt");
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, anahtar, enc.encode(temiz)));
  const birlesik = new Uint8Array(iv.length + ct.length);
  birlesik.set(iv, 0);
  birlesik.set(ct, iv.length);
  return SURUM + "." + b64u(birlesik);
}

/** Çözülemezse null (testler ve web çiftçi sayfası için; uygulama aynısını Java'da yapar). */
export async function maskeCoz(ham, metin) {
  if (typeof metin !== "string" || !metin.startsWith(SURUM + ".") || !ham) {
    return null;
  }
  try {
    const birlesik = unb64u(metin.slice(2));
    const iv = birlesik.slice(0, 12);
    const params = { name: "AES-GCM", iv, additionalData: enc.encode(LISTE_EK_VERI) };
    const anahtar = await listeAnahtari(ham, "decrypt");
    return dec.decode(await crypto.subtle.decrypt(params, anahtar, birlesik.slice(12)));
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------- kasa / cari / üretici kayıtları (T3a)
// Üreticinin adı, köyü, notu ve her cari hareketin tutarı (kuruş), yönü, ödeme şekli ve açıklaması JSON olarak
// fabrika anahtarından türetilen AYRI bir veri anahtarıyla şifrelenir. Ad anahtarıyla karışmaz: ayrı HKDF info
// ("zeytin-sira/veri/…") ve ayrı ek veri (AAD). AAD satırın tablosunu ve op_id'sini taşır: şifreli metin başka
// tabloya ya da başka satıra taşınırsa çözülmez. Biçim "1." + b64u(iv(12) || şifreli + etiket(16)).
// Android (T3b) aynı test vektörlerini kullanır: tests/sira_web/veri-vektorleri.json.

export const VERI_EK_VERI = "zeytin-sira-veri";
/** Düz JSON en çok 1000 bayt: şifreli metin 1400 karakteri (sunucu sınırı) geçmez. */
export const VERI_EN_COK_BAYT = 1000;

/** Kasa / cari / üretici anahtarı: HKDF-SHA256(sır, tuz "zeytin-sira", info "zeytin-sira/veri/" + kısa ad), 256 bit. */
export async function veriAnahtari(sir, kisaAd) {
  const ham = await hkdf(sir, "zeytin-sira/veri/" + kisaAd, 256);
  return crypto.subtle.importKey("raw", ham, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

function veriEkVerisi(kisaAd, tablo, opId) {
  return enc.encode(VERI_EK_VERI + "|" + kisaAd + "|" + tablo + "|" + opId);
}

/**
 * Bir kaydı (düz nesne) şifreler. tablo: "uretici" | "cari_hareket"; opId: satırın op_id'si (sunucuda düz durur).
 * iv yalnız testler içindir (sabit vektör); uygulama her zaman rastgele iv kullanır. Çok uzunsa hata fırlatır.
 */
export async function kayitSifrele(anahtar, kisaAd, tablo, opId, nesne, iv) {
  const duz = enc.encode(JSON.stringify(nesne));
  if (duz.length > VERI_EN_COK_BAYT) {
    throw new Error("Kayıt çok uzun (en çok " + VERI_EN_COK_BAYT + " bayt).");
  }
  const ivBayt = iv || crypto.getRandomValues(new Uint8Array(12));
  const params = { name: "AES-GCM", iv: ivBayt, additionalData: veriEkVerisi(kisaAd, tablo, opId) };
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, anahtar, duz));
  const birlesik = new Uint8Array(ivBayt.length + ct.length);
  birlesik.set(ivBayt, 0);
  birlesik.set(ct, ivBayt.length);
  return SURUM + "." + b64u(birlesik);
}

/** Çözülemezse (yanlış anahtar, tablo, op_id ya da fabrika; bozuk metin) null. */
export async function kayitCoz(anahtar, kisaAd, tablo, opId, metin) {
  if (!anahtar || typeof metin !== "string" || !metin.startsWith(SURUM + ".")) {
    return null;
  }
  try {
    const birlesik = unb64u(metin.slice(2));
    const iv = birlesik.slice(0, 12);
    const params = { name: "AES-GCM", iv, additionalData: veriEkVerisi(kisaAd, tablo, opId) };
    const acik = await crypto.subtle.decrypt(params, anahtar, birlesik.slice(12));
    const nesne = JSON.parse(dec.decode(acik));
    return nesne && typeof nesne === "object" && !Array.isArray(nesne) ? nesne : null;
  } catch {
    return null;
  }
}

/** TV için kısaltma: "Ayşe Demir" → "Ayşe D." */
export function kisalt(ad) {
  const parca = String(ad || "").trim().split(/\s+/).filter(Boolean);
  if (parca.length === 0) {
    return "";
  }
  if (parca.length === 1) {
    return parca[0];
  }
  const son = parca[parca.length - 1];
  return parca[0] + " " + son.charAt(0).toLocaleUpperCase("tr-TR") + ".";
}

// ---------------------------------------------------------------- kantar plakası (T8, şifreli)
// Plaka araç/kişi tanımlayıcıdır: sunucu hiçbir zaman düz plaka görmez. Ad anahtarından ayrı HKDF info
// ("zeytin-sira/plaka/...") ve ayrı AAD ("zeytin-sira-plaka|...") ile AES-GCM-256 şifrelenir.

export const PLAKA_EN_COK_BAYT = 24;
export const PLAKA_EK_VERI = "zeytin-sira-plaka";

/** AES-GCM 256 plaka anahtarı (dışarı aktarılamaz). */
export async function plakaAnahtari(sir, kisaAd) {
  const ham = await hkdf(sir, "zeytin-sira/plaka/" + kisaAd, 256);
  return crypto.subtle.importKey("raw", ham, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

/** Plakayı büyük harfe çevirip boşlukları temizler; en çok 24 bayta keser. */
export function plakaTemizle(plaka) {
  let temiz = String(plaka || "").replace(/\s+/g, " ").trim().toLocaleUpperCase("tr-TR");
  while (enc.encode(temiz).length > PLAKA_EN_COK_BAYT) {
    temiz = temiz.slice(0, -1);
  }
  return temiz;
}

/** Plakayı şifreler: "1." + b64u(iv(12) + şifreli + etiket(16)). Boşsa null. */
export async function plakaSifrele(anahtar, kisaAd, plaka) {
  const temiz = plakaTemizle(plaka);
  if (!temiz || !anahtar) {
    return null;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const params = { name: "AES-GCM", iv, additionalData: enc.encode(PLAKA_EK_VERI + "|" + kisaAd) };
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, anahtar, enc.encode(temiz)));
  const birlesik = new Uint8Array(iv.length + ct.length);
  birlesik.set(iv, 0);
  birlesik.set(ct, iv.length);
  return SURUM + "." + b64u(birlesik);
}

/** Çözülemezse (yanlış anahtar, başka fabrika, bozuk) null. */
export async function plakaCoz(anahtar, kisaAd, metin) {
  if (!anahtar || typeof metin !== "string" || !metin.startsWith(SURUM + ".")) {
    return null;
  }
  try {
    const birlesik = unb64u(metin.slice(2));
    const iv = birlesik.slice(0, 12);
    const params = { name: "AES-GCM", iv, additionalData: enc.encode(PLAKA_EK_VERI + "|" + kisaAd) };
    const acik = await crypto.subtle.decrypt(params, anahtar, birlesik.slice(12));
    return dec.decode(acik);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- geldiği yer / köy-mevki (YD12, şifreli)
// Geldiği yer kişisel veriyle birleşince kişiyi belirleyebilir: sunucu düz köy adı görmez.
// Ad, veri ve plaka anahtarlarından ayrı HKDF info ("zeytin-sira/yer/...") ve ayrı AAD ("zeytin-sira-yer|...") kullanılır.

export const YER_EN_COK_KARAKTER = 40;
export const YER_EN_COK_BAYT = 80;
export const YER_EK_VERI = "zeytin-sira-yer";

/** AES-GCM 256 geldiği yer anahtarı (dışarı aktarılamaz). */
export async function yerAnahtari(sir, kisaAd) {
  const ham = await hkdf(sir, "zeytin-sira/yer/" + kisaAd, 256);
  return crypto.subtle.importKey("raw", ham, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

/** Geldiği yeri temizler; en çok 40 karakter ve 80 UTF-8 bayta keser. */
export function yerTemizle(yer) {
  let temiz = String(yer || "").replace(/\s+/g, " ").trim();
  const harfler = Array.from(temiz);
  if (harfler.length > YER_EN_COK_KARAKTER) {
    temiz = harfler.slice(0, YER_EN_COK_KARAKTER).join("").trim();
  }
  while (enc.encode(temiz).length > YER_EN_COK_BAYT) {
    temiz = temiz.slice(0, -1);
  }
  return temiz;
}

/** Geldiği yeri şifreler: "1." + b64u(iv(12) + şifreli + etiket(16)). Boşsa null. */
export async function yerSifrele(anahtar, kisaAd, yer) {
  const temiz = yerTemizle(yer);
  if (!temiz || !anahtar) {
    return null;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const params = { name: "AES-GCM", iv, additionalData: enc.encode(YER_EK_VERI + "|" + kisaAd) };
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, anahtar, enc.encode(temiz)));
  const birlesik = new Uint8Array(iv.length + ct.length);
  birlesik.set(iv, 0);
  birlesik.set(ct, iv.length);
  return SURUM + "." + b64u(birlesik);
}

/** Çözülemezse (yanlış anahtar, başka fabrika, bozuk) null. */
export async function yerCoz(anahtar, kisaAd, metin) {
  if (!anahtar || typeof metin !== "string" || !metin.startsWith(SURUM + ".")) {
    return null;
  }
  try {
    const birlesik = unb64u(metin.slice(2));
    const iv = birlesik.slice(0, 12);
    const params = { name: "AES-GCM", iv, additionalData: enc.encode(YER_EK_VERI + "|" + kisaAd) };
    const acik = await crypto.subtle.decrypt(params, anahtar, birlesik.slice(12));
    return dec.decode(acik);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- kayıtlı araçlar ve araç türü (YD14, şifreli)
// Plaka kişisel veridir: kayıtlı araç nesnesinin tamamı ve kayıtsız aracın serbest yazılabilen araç türü
// ayrı HKDF info ("zeytin-sira/arac/...") ve ayrı AAD'lerle AES-GCM-256 şifrelenir.

export const ARAC_EK_VERI = "zeytin-sira-arac";
export const ARAC_TUR_EK_VERI = "zeytin-sira-arac-tur";
export const ARAC_EN_COK_BAYT = 1000;
export const ARAC_TUR_EN_COK_KARAKTER = 30;
export const ARAC_TUR_EN_COK_BAYT = 60;

/** AES-GCM 256 araç anahtarı (dışarı aktarılamaz). */
export async function aracAnahtari(sir, kisaAd) {
  const ham = await hkdf(sir, "zeytin-sira/arac/" + kisaAd, 256);
  return crypto.subtle.importKey("raw", ham, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

/** Kayıtlı araç nesnesini şifreler: "1." + b64u(iv(12) + şifreli + etiket(16)). Çok uzunsa hata fırlatır. */
export async function aracSifrele(anahtar, kisaAd, nesne, iv) {
  if (!anahtar) {
    throw new Error("Araç anahtarı hazır değil.");
  }
  const duz = enc.encode(JSON.stringify(nesne));
  if (duz.length > ARAC_EN_COK_BAYT) {
    throw new Error("Araç kaydı çok uzun (en çok " + ARAC_EN_COK_BAYT + " bayt).");
  }
  const ivBayt = iv || crypto.getRandomValues(new Uint8Array(12));
  const params = { name: "AES-GCM", iv: ivBayt, additionalData: enc.encode(ARAC_EK_VERI + "|" + kisaAd) };
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, anahtar, duz));
  const birlesik = new Uint8Array(ivBayt.length + ct.length);
  birlesik.set(ivBayt, 0);
  birlesik.set(ct, ivBayt.length);
  return SURUM + "." + b64u(birlesik);
}

/** Kayıtlı araç nesnesini çözer; çözülemezse (yanlış anahtar, başka fabrika, bozuk) null. */
export async function aracCoz(anahtar, kisaAd, metin) {
  if (!anahtar || typeof metin !== "string" || !metin.startsWith(SURUM + ".")) {
    return null;
  }
  try {
    const birlesik = unb64u(metin.slice(2));
    const iv = birlesik.slice(0, 12);
    const params = { name: "AES-GCM", iv, additionalData: enc.encode(ARAC_EK_VERI + "|" + kisaAd) };
    const acik = await crypto.subtle.decrypt(params, anahtar, birlesik.slice(12));
    const nesne = JSON.parse(dec.decode(acik));
    return nesne && typeof nesne === "object" && !Array.isArray(nesne) ? nesne : null;
  } catch {
    return null;
  }
}

/** Araç türünü temizler; en çok 30 karakter ve 60 UTF-8 bayta keser. */
export function aracTuruTemizle(tur) {
  let temiz = String(tur || "").replace(/\s+/g, " ").trim();
  const harfler = Array.from(temiz);
  if (harfler.length > ARAC_TUR_EN_COK_KARAKTER) {
    temiz = harfler.slice(0, ARAC_TUR_EN_COK_KARAKTER).join("").trim();
  }
  while (enc.encode(temiz).length > ARAC_TUR_EN_COK_BAYT) {
    temiz = temiz.slice(0, -1);
  }
  return temiz;
}

/** Kayıtsız aracın tür etiketini şifreler (kabul_meta.arac_turu_sifreli). Boşsa null. */
export async function aracTuruSifrele(anahtar, kisaAd, tur) {
  const temiz = aracTuruTemizle(tur);
  if (!temiz || !anahtar) {
    return null;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const params = { name: "AES-GCM", iv, additionalData: enc.encode(ARAC_TUR_EK_VERI + "|" + kisaAd) };
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, anahtar, enc.encode(temiz)));
  const birlesik = new Uint8Array(iv.length + ct.length);
  birlesik.set(iv, 0);
  birlesik.set(ct, iv.length);
  return SURUM + "." + b64u(birlesik);
}

/** Kayıtsız aracın tür etiketini çözer; çözülemezse null. */
export async function aracTuruCoz(anahtar, kisaAd, metin) {
  if (!anahtar || typeof metin !== "string" || !metin.startsWith(SURUM + ".")) {
    return null;
  }
  try {
    const birlesik = unb64u(metin.slice(2));
    const iv = birlesik.slice(0, 12);
    const params = { name: "AES-GCM", iv, additionalData: enc.encode(ARAC_TUR_EK_VERI + "|" + kisaAd) };
    const acik = await crypto.subtle.decrypt(params, anahtar, birlesik.slice(12));
    return dec.decode(acik);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- personel adı ve görev notu (YD15, şifreli)
// Personel adı ve görev notu kişisel veridir: sunucu düz personel adı görmez. Ayrı HKDF info
// ("zeytin-sira/personel/...") ve ayrı AAD'lerle ("zeytin-sira-personel-ad|...", "zeytin-sira-personel-gorev|...")
// AES-GCM-256 şifrelenir.

export const PERSONEL_AD_EK_VERI = "zeytin-sira-personel-ad";
export const PERSONEL_GOREV_EK_VERI = "zeytin-sira-personel-gorev";
export const PERSONEL_AD_EN_COK_KARAKTER = 40;
export const PERSONEL_AD_EN_COK_BAYT = 60;
export const PERSONEL_GOREV_EN_COK_KARAKTER = 80;
export const PERSONEL_GOREV_EN_COK_BAYT = 120;

/** AES-GCM 256 personel anahtarı (dışarı aktarılamaz). */
export async function personelAnahtari(sir, kisaAd) {
  const ham = await hkdf(sir, "zeytin-sira/personel/" + kisaAd, 256);
  return crypto.subtle.importKey("raw", ham, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

function personelMetinTemizle(deger, maxKrk, maxBayt) {
  let temiz = String(deger || "").replace(/\s+/g, " ").trim();
  const harfler = Array.from(temiz);
  if (harfler.length > maxKrk) {
    temiz = harfler.slice(0, maxKrk).join("").trim();
  }
  while (enc.encode(temiz).length > maxBayt) {
    temiz = temiz.slice(0, -1);
  }
  return temiz;
}

/** Personel adını temizler; en çok 40 karakter ve 60 UTF-8 bayta keser. */
export function personelAdTemizle(ad) {
  return personelMetinTemizle(ad, PERSONEL_AD_EN_COK_KARAKTER, PERSONEL_AD_EN_COK_BAYT);
}

/** Personel görev notunu temizler; en çok 80 karakter ve 120 UTF-8 bayta keser. */
export function personelGorevTemizle(gorev) {
  return personelMetinTemizle(gorev, PERSONEL_GOREV_EN_COK_KARAKTER, PERSONEL_GOREV_EN_COK_BAYT);
}

/** Personel adını şifreler: "1." + b64u(iv(12) + şifreli + etiket(16)). Boşsa null. */
export async function personelAdSifrele(anahtar, kisaAd, ad) {
  const temiz = personelAdTemizle(ad);
  if (!temiz || !anahtar) {
    return null;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const params = { name: "AES-GCM", iv, additionalData: enc.encode(PERSONEL_AD_EK_VERI + "|" + kisaAd) };
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, anahtar, enc.encode(temiz)));
  const birlesik = new Uint8Array(iv.length + ct.length);
  birlesik.set(iv, 0);
  birlesik.set(ct, iv.length);
  return SURUM + "." + b64u(birlesik);
}

/** Personel adını çözer; çözülemezse (yanlış anahtar, başka fabrika, bozuk) null. */
export async function personelAdCoz(anahtar, kisaAd, metin) {
  if (!anahtar || typeof metin !== "string" || !metin.startsWith(SURUM + ".")) {
    return null;
  }
  try {
    const birlesik = unb64u(metin.slice(2));
    const iv = birlesik.slice(0, 12);
    const params = { name: "AES-GCM", iv, additionalData: enc.encode(PERSONEL_AD_EK_VERI + "|" + kisaAd) };
    const acik = await crypto.subtle.decrypt(params, anahtar, birlesik.slice(12));
    return dec.decode(acik);
  } catch {
    return null;
  }
}

/** Personel görev notunu şifreler. Boşsa null. */
export async function personelGorevSifrele(anahtar, kisaAd, gorev) {
  const temiz = personelGorevTemizle(gorev);
  if (!temiz || !anahtar) {
    return null;
  }
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const params = { name: "AES-GCM", iv, additionalData: enc.encode(PERSONEL_GOREV_EK_VERI + "|" + kisaAd) };
  const ct = new Uint8Array(await crypto.subtle.encrypt(params, anahtar, enc.encode(temiz)));
  const birlesik = new Uint8Array(iv.length + ct.length);
  birlesik.set(iv, 0);
  birlesik.set(ct, iv.length);
  return SURUM + "." + b64u(birlesik);
}

/** Personel görev notunu çözer; çözülemezse null. */
export async function personelGorevCoz(anahtar, kisaAd, metin) {
  if (!anahtar || typeof metin !== "string" || !metin.startsWith(SURUM + ".")) {
    return null;
  }
  try {
    const birlesik = unb64u(metin.slice(2));
    const iv = birlesik.slice(0, 12);
    const params = { name: "AES-GCM", iv, additionalData: enc.encode(PERSONEL_GOREV_EK_VERI + "|" + kisaAd) };
    const acik = await crypto.subtle.decrypt(params, anahtar, birlesik.slice(12));
    return dec.decode(acik);
  } catch {
    return null;
  }
}
