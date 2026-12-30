import { satirDaraBekliyorMu } from "./kantar.js";
import { iyelikliAd } from "./gozHesap.js";
// Panel sayfalarının ortak parçaları: API çağrısı, güvenli depolama, fabrika anahtarı, küçük DOM yardımcıları.
// Veri ekrana yalnız textContent ile yazılır (HTML olarak hiçbir zaman).
import { adAnahtari, b64u, iz, listeAnahtariHam, maskeSifrele, parolaOku, parolaYaz, veriAnahtari } from "./anahtar.js";
import { aracAnahtari, personelAnahtari, plakaAnahtari, yerAnahtari } from "./anahtar.js";
import { adMaskele } from "./maske.js";
import { apiHatasi, buSayfa, hataGonder } from "./hataBildir.js";
import { KESINTI_BEKLEME_MS, cloudflareCevapGovdesi, cloudflareHataKodu, kesintiKoduMu } from "./hataKodlari.js";
import { gunGeldi, istekBasladi, istekBitti } from "./guncelle.js";
import { gunIfNoneMatch, gunOnbellekKaydet, gunOnbellekTemizle, gunOtuzDortUygula } from "./gunOnbellek.js";
import { DESTEK_YASAK_METNI, destekBitisi, destekGunGeldi, destekOtuzDortDenetle, destekYasakIstek, destekYasakMesaji } from "./destekGorunum.js";
import { destekEkraniGunGeldi } from "./destekEkrani.js";
import { ANAHTAR_UYUSMAZ_MESAJ, anahtarUyusmazGoster, anahtarUyusmazMi, apiCihazIptalDenetle } from "./cihazEkran.js";
import { SURUM } from "./surum.js";
import { CIKIS_BILGI_ANAHTARI, CIKIS_ZAMAN_ASIMI_MS, cikisBilgisi } from "./anahtarGuvenlik.js";

let yerelAnahtarIzi = "";
/** YD17 (M5): izin hesaplandığı fabrikanın kısa adı; iz henüz yoksa şifreli yazımdan önce yeniden hesaplanır. */
let izKisaAd = "";

// YD18 (D6): Cloudflare / D1 kota kesintisi durumu (en çok 5 dakikada bir yeniden dene; dönünce hata kaydına yaz).
const kesinti = { kod: null, baslangic: 0, sonrakiDeneme: 0 };
const sonOlcum = { rttMs: null, zaman: 0 };

function kesintiSaatYazi(ms) {
  const t = new Date(Number(ms) + 3 * 60 * 60 * 1000);
  const s = String(t.getUTCHours()).padStart(2, "0");
  const dk = String(t.getUTCMinutes()).padStart(2, "0");
  return s + ":" + dk;
}

function kesintiBaslat(kod, simdi) {
  if (!kesinti.kod) {
    kesinti.baslangic = simdi;
  }
  kesinti.kod = kod;
  kesinti.sonrakiDeneme = simdi + KESINTI_BEKLEME_MS;
}

function kesintiKapatVeKaydet(yol, simdi) {
  if (!kesinti.kod) {
    return;
  }
  const kod = kesinti.kod;
  const bas = kesinti.baslangic || simdi;
  kesinti.kod = null;
  kesinti.baslangic = 0;
  kesinti.sonrakiDeneme = 0;
  const metin = "kesinti " + kod + " " + kesintiSaatYazi(bas) + "-" + kesintiSaatYazi(simdi);
  hataGonder("api", metin, null, { uc: yol, http: 503, kod });
}

/** Aktif Cloudflare/D1 kota kesintisi özeti (D1a durum kartı ve testler için). */
export function kesintiDurumu() {
  return {
    aktif: Boolean(kesinti.kod),
    kod: kesinti.kod,
    baslangic: kesinti.baslangic,
    sonrakiDeneme: kesinti.sonrakiDeneme,
  };
}

/** Kota kesintisi yüzünden ekran 5 dakikalık bekleme süresinde mi. */
export function kesintiBeklemedeMi(simdi = Date.now()) {
  return Boolean(kesinti.kod && Number(simdi) < kesinti.sonrakiDeneme);
}

/** Yalnız testler için kesinti durumunu sıfırlar. */
export function kesintiSifirla() {
  kesinti.kod = null;
  kesinti.baslangic = 0;
  kesinti.sonrakiDeneme = 0;
}

/** Son başarılı /gun isteğinin gidiş-dönüş süresi (ms) ve zamanı. */
export function sonGunOlcumu() {
  return { rttMs: sonOlcum.rttMs, zaman: sonOlcum.zaman };
}

function sifreliGovdeMi(deger, derinlik = 0) {
  if (!deger || typeof deger !== "object" || derinlik > 3) {
    return false;
  }
  if (Array.isArray(deger)) {
    return deger.some((o) => sifreliGovdeMi(o, derinlik + 1));
  }
  for (const [k, v] of Object.entries(deger)) {
    if ((k === "ad_maske" || k.endsWith("_sifreli")) && typeof v === "string" && v.trim() !== "") {
      return true;
    }
    if (v && typeof v === "object" && sifreliGovdeMi(v, derinlik + 1)) {
      return true;
    }
  }
  return false;
}

/** K7 + S4: Yerel depodaki fabrika anahtarının tam izini (slice olmadan) hesaplayıp önbelleğe alır. */
export async function yerelIziGuncelle(d, kisaAd) {
  if (!d || !kisaAd) {
    yerelAnahtarIzi = "";
    return "";
  }
  izKisaAd = kisaAd;
  const kayitli = d.getItem(ANAHTAR_ON_EK + kisaAd);
  if (!kayitli) {
    yerelAnahtarIzi = "";
    return "";
  }
  const sir = parolaOku(kayitli);
  if (!sir) {
    yerelAnahtarIzi = "";
    return "";
  }
  yerelAnahtarIzi = await iz(sir, kisaAd);
  return yerelAnahtarIzi;
}

export function depo() {
  try {
    const d = window.localStorage;
    d.setItem("zs_deneme", "1");
    d.removeItem("zs_deneme");
    return d;
  } catch {
    const bellek = new Map();
    return {
      get length() {
        return bellek.size;
      },
      key(i) {
        return [...bellek.keys()][i] || null;
      },
      getItem(k) {
        return bellek.has(k) ? bellek.get(k) : null;
      },
      setItem(k, v) {
        bellek.set(k, String(v));
      },
      removeItem(k) {
        bellek.delete(k);
      },
    };
  }
}

/** /gun isteği mi (YD9: sürüm başlıkları gider, cevap güncelleme ve destek görünümüne verilir). */
function gunIstegiMi(yol, yontem) {
  return yontem === "GET" && /^\/api\/yaghane\/gun(\?|$)/.test(String(yol));
}

function anMs() {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}

/**
 * secenek.zamanAsimiMs (YD17, M2): istek (gövde okuması dahil) bu süreyi aşarsa kesilir ve hata fırlatır; çağıranın
 * .catch(() => null) yolu "sunucuya ulaşılamadı" olarak işler. Verilmezse bugünkü gibi süresiz.
 */
export async function api(yol, yontem = "GET", govde, secenek = {}) {
  // YD9.1-D2: destek oturumunda yasak uca istek hiç gitmez (sunucu zaten 403 verir); yazma işlerinde uyarı çıkar.
  if (destekYasakIstek(yol, yontem, govde)) {
    if (String(yontem).toUpperCase() !== "GET") {
      destekYasakMesaji();
    }
    return { status: 403, body: { hata: "DESTEK_YASAK", mesaj: DESTEK_YASAK_METNI } };
  }
  // YD11 (K7): anahtar uyuşmazlığı tespit edildiyse şifreli yazım durdurulur.
  if (anahtarUyusmazMi() && govde !== undefined && sifreliGovdeMi(govde)) {
    anahtarUyusmazGoster();
    return { status: 409, body: { hata: "ANAHTAR_UYUSMAZ", mesaj: ANAHTAR_UYUSMAZ_MESAJ } };
  }
  // YD17 (M5-ii): cihaz oturumunda başlıksız şifreli yazım 409 alır. Anahtar yeni kaydedildiyse (parola, kurtarma kartı,
  // yenileme) iz bir sonraki /gun'u beklemeden burada hesaplanır.
  if (!yerelAnahtarIzi && izKisaAd && govde !== undefined && sifreliGovdeMi(govde)) {
    await yerelIziGuncelle(depo(), izKisaAd).catch(() => {});
  }
  const init = { method: yontem, credentials: "same-origin", headers: {} };
  if (govde !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
    if (yerelAnahtarIzi && String(yontem).toUpperCase() !== "GET" && String(yol).startsWith("/api/yaghane/")) {
      init.headers["X-Anahtar-Izi"] = yerelAnahtarIzi;
    }
  }
  const gunMu = gunIstegiMi(yol, yontem);
  if (gunMu) {
    init.headers["X-ZS-Surum"] = SURUM;
    init.headers["X-ZS-Sayfa"] = buSayfa().sayfa;
    if (!secenek || !secenek.tamYenile) {
      const inm = gunIfNoneMatch(Date.now());
      if (inm) {
        init.headers["If-None-Match"] = inm;
      }
    }
  }
  let kesici = null;
  let zamanlayici = null;
  if (secenek && secenek.zamanAsimiMs > 0 && typeof AbortController === "function") {
    kesici = new AbortController();
    init.signal = kesici.signal;
    zamanlayici = setTimeout(() => kesici.abort(), secenek.zamanAsimiMs);
  }
  istekBasladi();
  let res;
  const bas = anMs();
  try {
    res = await fetch(yol, init);
  } catch (e) {
    if (zamanlayici) {
      clearTimeout(zamanlayici);
    }
    throw e;
  } finally {
    istekBitti();
  }
  // YD9.1-A4: destek ekranının "bağlantı süresi" ve "saat farkı" ölçümü bu isteğin kendisidir.
  const olcum = { rtt_ms: anMs() - bas, bitis: Date.now() };
  // YD18.1 (S1) + YD18.2: /gun 304 Not Modified — veri değişmedi; 304 tek başına destek kilidini açamaz,
  // mevcut destek oturumunun bitişi geçmişse kilidi hemen geri koyar.
  if (gunMu && res.status === 304) {
    if (zamanlayici) {
      clearTimeout(zamanlayici);
    }
    const hdr = res.headers && typeof res.headers.get === "function" ? res.headers : null;
    const sunucuZaman = hdr ? Number(hdr.get("X-Sunucu-Zaman")) : NaN;
    const an = Number.isFinite(sunucuZaman) && sunucuZaman > 0 ? sunucuZaman : olcum.bitis;
    const yeniEtag = hdr ? hdr.get("ETag") : null;
    const destekAktif = destekOtuzDortDenetle(an);
    const taze = gunOtuzDortUygula(yeniEtag, an);
    if (taze) {
      if (destekAktif) {
        taze.destek = true;
        taze.destek_bitis = destekBitisi();
      } else {
        delete taze.destek;
        delete taze.destek_bitis;
      }
      if (kesinti.kod) {
        kesintiKapatVeKaydet(yol, olcum.bitis);
      }
      sonOlcum.rttMs = olcum.rtt_ms;
      sonOlcum.zaman = olcum.bitis;
      gunGeldi(taze);
      destekEkraniGunGeldi(taze, olcum);
      return { status: 200, body: taze, degismedi: true, destekAktif };
    }
    if (kesinti.kod) {
      kesintiKapatVeKaydet(yol, olcum.bitis);
    }
    sonOlcum.rttMs = olcum.rtt_ms;
    sonOlcum.zaman = olcum.bitis;
    return { status: 304, body: null, degismedi: true, destekAktif };
  }
  let hamMetin = "";
  let body = null;
  try {
    if (typeof res.text === "function") {
      hamMetin = await res.text();
      if (hamMetin) {
        body = JSON.parse(hamMetin);
      }
    } else if (typeof res.json === "function") {
      body = await res.json();
    }
  } catch (e) {
    if (kesici && kesici.signal.aborted) {
      throw e;
    }
    body = null;
  } finally {
    if (zamanlayici) {
      clearTimeout(zamanlayici);
    }
  }
  // YD18 (D6): JSON olmayan cevapta Cloudflare 1027/1102/1xxx hata sayfasını tanıyıp L kodu üret.
  let cfKod = null;
  if (body === null && hamMetin) {
    cfKod = cloudflareHataKodu(res.status, hamMetin);
    if (cfKod) {
      body = cloudflareCevapGovdesi(cfKod);
    }
  }
  const yanitKod = body && typeof body === "object" ? body.kod : null;
  if (yanitKod && kesintiKoduMu(yanitKod)) {
    kesintiBaslat(yanitKod, olcum.bitis);
  }
  // YD9-A: 5xx ve JSON olmayan beklenmedik cevap isimsiz bildirilir (ağ reddi ve 4xx bildirilmez).
  if (cfKod) {
    apiHatasi(yol, res.status, false, cfKod);
  } else if (res.status >= 500) {
    apiHatasi(yol, res.status, false, yanitKod || undefined);
  } else if (body === null && res.ok && res.status !== 204) {
    apiHatasi(yol, res.status, true, "E-103");
  }
  if (res.ok && kesinti.kod) {
    kesintiKapatVeKaydet(yol, olcum.bitis);
  }
  // YD11 (S2): yalnız açık 401 CIHAZ_IPTAL cevabında yerel anahtar silinir ve /kur/?iptal=1'e dönülür.
  if (res.status === 401) {
    gunOnbellekTemizle();
  }
  if (apiCihazIptalDenetle(res.status, body, depo())) {
    yerelAnahtarIzi = "";
    return { status: res.status, body };
  }
  // YD11 (K7): anahtar uyuşmazlığında sabit uyarı çıkar ve sonraki şifreli yazımlar durdurulur.
  if (res.status === 409 && body && body.hata === "ANAHTAR_UYUSMAZ") {
    anahtarUyusmazGoster(body.mesaj);
  }
  if (gunMu && res.ok && body) {
    const hdr = res.headers && typeof res.headers.get === "function" ? res.headers : null;
    const etag = hdr ? hdr.get("ETag") : null;
    const sunucuAn = Number.isFinite(Number(body.simdi)) ? Number(body.simdi) : olcum.bitis;
    gunOnbellekKaydet(etag, body, olcum.bitis);
    sonOlcum.rttMs = olcum.rtt_ms;
    sonOlcum.zaman = olcum.bitis;
    gunGeldi(body);
    destekGunGeldi(body, { agdan200: true, simdi: sunucuAn });
    destekEkraniGunGeldi(body, olcum);
    if (body.yaghane && body.yaghane.kisa_ad) {
      await yerelIziGuncelle(depo(), body.yaghane.kisa_ad).catch(() => {});
    }
  }
  return { status: res.status, body };
}

/**
 * Maske özelliğinden önce eklenmiş (maske_var === false) AKTİF müşterilerin liste maskesini tamamlar: ad bu
 * cihazda çözülür, maskelenir, liste anahtarıyla şifrelenip sunucuya yazılır. Her satır oturumda bir kez denenir;
 * ağ hatasında sonraki çizimde yeniden denenir. Dönen: yazılan satır sayısı.
 * api ve adOf dışarıdan verilir (testlerde sahte).
 */
export async function maskeleriTamamla(satirlar, adOf, listeHam, denenen, apiCagri = api) {
  if (!listeHam || !Array.isArray(satirlar) || !denenen) {
    return 0;
  }
  let yazilan = 0;
  for (const s of satirlar) {
    if (s.maske_var !== false || !s.ad_sifreli || typeof s.id !== "number" || denenen.has(s.id)) {
      continue;
    }
    if (s.durum !== "sirada" && s.durum !== "isleniyor") {
      continue;
    }
    denenen.add(s.id);
    const maske = adMaskele(await adOf(s));
    if (!maske) {
      continue;
    }
    const sifreli = await maskeSifrele(listeHam, maske);
    try {
      const r = await apiCagri("/api/yaghane/sira/" + s.id + "/maske", "PUT", { ad_maske: sifreli });
      if (r && r.status === 200) {
        yazilan++;
      } else if (!r || r.status >= 500) {
        denenen.delete(s.id);
      }
    } catch {
      denenen.delete(s.id);
    }
  }
  return yazilan;
}

export function el(etiket, sinif, metin) {
  const e = document.createElement(etiket);
  if (sinif) {
    e.className = sinif;
  }
  if (metin !== undefined && metin !== null) {
    e.textContent = String(metin);
  }
  return e;
}

/** YD36: "Emin misin" sorusu çıktıktan sonra bu süre içindeki dokunuş sayılmaz (yağlı elle çift dokunuş onay olmasın). */
/**
 * YD39: ayar alanına sunucudaki değeri yazar; kişi alanı değiştirmiş ama kaydetmemişse DOKUNMAZ.
 * Yüklenen değer data-yuklenen'de durur (kaydedilmemiş değişiklik ayarKirliMi ile anlaşılır).
 */
export function ayarDoldur(e, deger) {
  if (!e) {
    return;
  }
  const yeni = deger === null || deger === undefined ? "" : String(deger);
  if (e.dataset && ayarKirliMi(e)) {
    return;
  }
  e.value = yeni;
  if (e.dataset) {
    e.dataset.yuklenen = e.value;
  }
}

export function ayarKirliMi(e) {
  return Boolean(e && e.dataset && e.dataset.yuklenen !== undefined && e.value !== e.dataset.yuklenen);
}

/** Kaydedilen alanlar artık "yüklenmiş" sayılır. */
export function ayarTemizle(kap) {
  if (!kap || !kap.querySelectorAll) {
    return;
  }
  for (const e of kap.querySelectorAll("[data-yuklenen]")) {
    e.dataset.yuklenen = e.value;
  }
}

/** Kapta kaydedilmemiş değişiklik var mı. */
export function kirliAyarVarMi(kap) {
  if (!kap || !kap.querySelectorAll) {
    return false;
  }
  return [...kap.querySelectorAll("[data-yuklenen]")].some(ayarKirliMi);
}

export const ONAY_KORUMA_MS = 700;

/** Uyarının ilk gösterildiği anlar (onaylandiMi); hafıza nesnesine bağlıdır, nesne atılınca kaybolur. */
const sorulmaAnlari = new WeakMap();

/** Şu an kullanıcının gerçek bir dokunuşu mu işleniyor (betikten çağrı değil). */
export function gercekDokunus() {
  return Boolean(typeof window !== "undefined" && window.event && window.event.isTrusted);
}

export function dugme(metin, sinif, tik) {
  const b = el("button", sinif, metin);
  b.type = "button";
  let soruldu = 0;
  b.addEventListener("click", (olay) => {
    const eminOnce = b.dataset ? b.dataset.emin === "1" : false;
    if (eminOnce && olay && olay.isTrusted && Date.now() - soruldu < ONAY_KORUMA_MS) {
      return undefined;
    }
    const sonuc = tik(olay);
    if (!eminOnce && b.dataset && b.dataset.emin === "1") {
      soruldu = Date.now();
    }
    return sonuc;
  });
  return b;
}

/** Yağ kutusu boş, 0 ya da zeytin kilosundan çoksa yazılan yardım (YD36). */
export function yagSinirMetni(birim, zeytinKg) {
  const ust = Number(zeytinKg || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  return "Çıkan yağı " + birim + " olarak yaz. 0 olamaz, en çok " + ust + " olabilir.";
}

const kiloBicimi = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const saatBicimi = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

export function kg(n) {
  return kiloBicimi.format(Number(n || 0)) + " kg";
}

/**
 * Çıkan yağ LİTRE yazılır (yağhane yağı litreyle teslim eder). Alan adı tarihî olarak "yag_kg" kaldı;
 * içindeki sayı litredir. Zeytin kilo, yağ litre.
 */
export function litre(n) {
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 }) + " lt";
}

// ---------------------------------------------------------------- sıkım sonucu (birim, hak yağı, kalan, asit)

/** Fabrikanın yağ birimiyle: litre "185 lt" (bir ondalık), kg "1.033,5 kg" (iki ondalık; fişteki gibi). */
export function yagMiktar(n, birim) {
  if (birim === "kg") {
    return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + " kg";
  }
  return litre(n);
}

/** Çiftçiye kalan yağ: çıkan − hak yağı (iki ondalık). Yağ yoksa null. */
export function kalanYag(s) {
  if (!s || s.yag_kg === null || s.yag_kg === undefined) {
    return null;
  }
  return Math.round((Number(s.yag_kg) - Number(s.hak_yag || 0)) * 100) / 100;
}

/** Asit "0,2" (en çok iki ondalık). */
export function asitYazi(a) {
  return Number(a).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
}

/** Para: "4.000 TL" / "4.012,50 TL". */
export function tlYazi(n) {
  return Number(n || 0).toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " TL";
}

/** Sıkım ücreti = kantar kilosu × bitince dondurulan TL/kg fiyatı; fiyat yoksa null. */
export function sikimUcreti(s) {
  if (!s || s.ucret_kg === null || s.ucret_kg === undefined) {
    return null;
  }
  return Math.round(Number(s.kg) * Number(s.ucret_kg) * 100) / 100;
}

/** YD48: Teslim listesindeki kısa sonuç: "80 lt · 1.600 TL". */
export function teslimKisaSonuc(s, birim, destek = false) {
  if (!s.yag_kg) {
    return "yağ yazılmadı";
  }
  const ucret = sikimUcreti(s);
  const ek = !destek && ucret > 0 ? " · " + tlYazi(ucret) : "";
  return yagMiktar(s.yag_kg, birim) + ek;
}

/** Bitenler tablosundaki Sonuç: "1.033,5 kg · 5 kg/kg · hak 103,35 · kalan 930,15 · asit 0,2". */
export function sonucOzeti(s, birim) {
  if (!s || s.yag_kg === null || s.yag_kg === undefined) {
    return "";
  }
  const parca = [yagMiktar(s.yag_kg, birim) + " · " + (satirDaraBekliyorMu(s) ? "Net tartım bekleniyor" : randiman(s.kg, s.yag_kg) + (birim === "kg" ? " kg/kg" : " kg/lt"))];
  const ucret = sikimUcreti(s);
  const ucretVar = ucret !== null && ucret > 0;
  let hak = "";
  if (s.hak_yag) {
    // İki ondalık: toplam çıkan yağa birebir eşit görünsün (9,25 + 175,75 = 185).
    const pay = (n) => Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + (birim === "kg" ? " kg" : " lt");
    hak = "hak " + pay(s.hak_yag) + " · kalan " + pay(kalanYag(s));
  }
  if (hak && !ucretVar) {
    parca.push(hak);
  }
  if (s.asit !== null && s.asit !== undefined) {
    parca.push("asit " + asitYazi(s.asit));
  }
  // YD19.6: ikisi birden ödenmez; "kalan 405 lt" parayla ödeyene eksik yağ verilecek sanılmasın.
  if (ucretVar && hak) {
    parca.push("ücret " + tlYazi(ucret) + " (para ile) ya da " + hak + " (yağ ile)");
  } else if (ucretVar) {
    parca.push("ücret " + tlYazi(ucret));
  }
  return parca.join(" · ");
}

/** Teslim geri alınabilir mi (30 dk içinde). */
export function teslimGeriAlinabilir(s, simdi) {
  return Boolean(s && s.teslim && Number(simdi) - Number(s.teslim) < GERI_AL_MS);
}

/** Teslimin geri alınabilmesi için kalan dakika (süre dolduysa 0). */
export function teslimGeriKalanDk(s, simdi) {
  if (!s || !s.teslim) {
    return 0;
  }
  const kalan = GERI_AL_MS - (Number(simdi) - Number(s.teslim));
  if (kalan <= 0) {
    return 0;
  }
  return Math.min(30, Math.max(1, Math.ceil(kalan / DAKIKA_MS)));
}

/** Yağ formundaki asit kutusu: boş = null (yazılmadı), sayı 0–10; geçersizse undefined. */
export function asitGirdisi(metin) {
  const t = String(metin || "").trim().replace(",", ".");
  if (!t) {
    return null;
  }
  const a = Number(t);
  if (!Number.isFinite(a) || a < 0 || a > 10) {
    return undefined;
  }
  return a;
}

export function saat(ms) {
  if (!ms) {
    return "";
  }
  return Number.isFinite(Number(ms)) ? saatBicimi.format(Number(ms)) : "";
}

// ---------------------------------------------------------------- yanlış dokunuş ve yazım hatasına karşı

const DAKIKA_MS = 60 * 1000;

/** Yanlış "Başlat/Bitti/İptal" bu süre içinde geri alınabilir (sunucudaki GERI_AL_MS ile aynı). */
export const GERI_AL_MS = 30 * DAKIKA_MS;

/** İşleniyor satırı en az bu kadar sürmeden "takıldı" sayılmaz (malaksör + dekantör bir saati bulur). */
export const TAKILI_EN_AZ_DK = 90;

/** Bir satırın beklenen işlenme süresi (dakika): kg / kapasite (kapasite yoksa 1200 kg/saat; sunucu tahminiyle aynı). */
export function beklenenDakika(kgDeger, kapasite) {
  const kap = Number(kapasite) > 0 ? Number(kapasite) : 1200;
  return (Number(kgDeger) / kap) * 60;
}

/**
 * "İşleniyor" unutuldu mu: geçen dakika, beklenen süreyi (kg / kapasite) 30 dk aşmış ve en az 90 dk ise
 * geçen dakikayı döndürür; değilse 0. Unutulan "Bitti" tahminleri kaydırır, çiftçiye yanlış saat gider.
 */
export function takiliDakika(s, kapasite, simdi) {
  if (!s || s.durum !== "isleniyor" || !s.baslama) {
    return 0;
  }
  // YD17 (M2): duraklamada geçen süre (durak_ms, goc-durakla-2.sql) işleme süresinden düşülür; baslama gerçek saattir.
  const gecen = Math.floor((Number(simdi) - Number(s.baslama) - (Number(s.durak_ms) || 0)) / DAKIKA_MS);
  const beklenen = beklenenDakika(s.kg, kapasite);
  const esik = Math.max(TAKILI_EN_AZ_DK, beklenen + 30);
  if (gecen < esik) {
    return 0;
  }
  return gecen;
}

/**
 * YD17.1 (E1): Otomatik yenilemede hangi tablo bekletilir. Açık yağ formu, düzenleme, satır menüsü ya da kantar satır
 * formu hangi tablodaki satıra aitse yalnız o tablo bekler; öteki tablo (yeni gelen sıra dahil) güncellenir.
 * Eskiden herhangi biri açıkken iki tablo da donuyordu: Bitenler'de yağ kutusu açıkken Canlı sıraya yeni müşteri gelmiyordu.
 * acik / duzenle / menu / kantarSatir: satır kimliği ya da null. Kimlik listede yoksa (güvenli taraf) iki tablo da bekler.
 * onay / odak: { aktif, biten } — iki dokunuşlu onay ya da yazı odağı hangi tablodaysa.
 */
export function cizimKilitleri({ sira, acik = null, duzenle = null, menu = null, kantarSatir = null, onay = null, odak = null } = {}) {
  const kilit = {
    aktif: Boolean((onay && onay.aktif) || (odak && odak.aktif)),
    biten: Boolean((onay && onay.biten) || (odak && odak.biten)),
  };
  const liste = Array.isArray(sira) ? sira : [];
  for (const id of [acik, duzenle, menu, kantarSatir]) {
    if (id === null || id === undefined || id === false) {
      continue;
    }
    const s = liste.find((x) => x.id === id);
    if (!s) {
      kilit.aktif = true;
      kilit.biten = true;
    } else if (s.durum === "sirada" || s.durum === "isleniyor") {
      kilit.aktif = true;
    } else {
      kilit.biten = true;
    }
  }
  return kilit;
}

/** Satırın son işlemi (başlat, bitti, iptal) hâlâ geri alınabilir mi. */
export function geriAlinabilir(s, simdi) {
  if (!s || s.gecici) {
    return false;
  }
  let an = 0;
  if (s.durum === "isleniyor") {
    an = Number(s.baslama || 0);
  } else if (s.durum === "bitti" || s.durum === "iptal") {
    an = Number(s.bitis || 0);
  } else {
    return false;
  }
  return an > 0 && Number(simdi) - an < GERI_AL_MS;
}

/** "Geri al" düğmesinin söyleyeceği şey. */
export function geriAlMetni(s) {
  if (s.durum === "isleniyor") {
    return "Başlatmayı geri al";
  }
  if (s.durum === "bitti") {
    return "Bitti'yi geri al";
  }
  return "İptali geri al";
}

// ---------------------------------------------------------------- kap: kasa / çuval / dökme

export const KAP_ADI = { kasa: "kasa", cuval: "çuval", dokme: "dökme", box: "box" };

/** Tartım yazısı: "80 kasa · 800 kg", "12 çuval · 600 kg", "dökme · 2.400 kg"; adet yoksa yalnız kilo. */
export function satirKg(s) {
  return satirDaraBekliyorMu(s) ? kg(s.brut_kg) + " brüt" : kg(s.kg);
}

export function tartimYazi(kap, adet, kgDeger, satir = null) {
  const kilo = satir ? satirKg(satir) : kg(kgDeger);
  if (kap === "dokme") {
    return "dökme · " + kilo;
  }
  const n = Number(adet);
  if (!(n > 0)) {
    return kilo;
  }
  return n + " " + (KAP_ADI[kap] || "kasa") + " · " + kilo;
}

/**
 * Yeni müşteri formundaki "Nasıl geldi?" seçimi (name="y-kap"): seçilen kap, adet etiketini ve dökmede adet
 * kutusunun gizlenmesini yönetir. Dönen: { kap(), sifirla() }.
 */
export function kapSecimiBagla(form) {
  const etiket = form.querySelector("#y-kasa-etiket");
  const kutu = form.querySelector("#y-kasa-kutu");
  const bagli = new WeakSet();
  const radyolar = () => Array.from(form.querySelectorAll('input[name="y-kap"]'));
  const kap = () => {
    const secili = radyolar().find((r) => r.checked);
    return secili ? secili.value : "kasa";
  };
  const guncelle = () => {
    const k = kap();
    if (etiket) {
      etiket.textContent = k === "cuval" ? "Çuval sayısı" : k === "box" ? "Box sayısı" : "Kasa sayısı";
    }
    if (kutu) {
      kutu.classList.toggle("gizli", k === "dokme");
    }
  };
  const dinleyicileriBagla = () => {
    for (const r of radyolar()) {
      if (!bagli.has(r)) {
        bagli.add(r);
        r.addEventListener("change", guncelle);
      }
    }
  };
  form.addEventListener("change", (olay) => {
    if (olay && olay.target && olay.target.name === "y-kap") {
      guncelle();
    }
  });
  dinleyicileriBagla();
  guncelle();
  return {
    kap,
    guncelle() {
      dinleyicileriBagla();
      guncelle();
    },
    sifirla() {
      dinleyicileriBagla();
      for (const r of radyolar()) {
        r.checked = r.value === "kasa";
      }
      guncelle();
    },
  };
}

/** Kasa/çuval başına kilo olağan dışıysa uyarı metni (engellemez, "emin misin" diye sorar); olağansa "". Dökmede yok. */
export function kasaUyarisi(kasa, kgDeger, kap = "kasa") {
  const k = Number(kasa);
  const z = Number(kgDeger);
  // YD24: fazla sıfır. Dökmede kap sayısı olmadığı için yalnız kiloya bakılır.
  if (z > ((kap || "kasa") === "dokme" ? DOKME_COK_KG : KAPLI_COK_KG)) {
    return z.toLocaleString("tr-TR", { maximumFractionDigits: 1 }) + " kg yazdın; bir sıfır fazla olabilir.";
  }
  if (kap === "dokme" || kap === "box" || !(k > 0) || !(z > 0)) {
    return "";
  }
  const birim = kap === "cuval" ? "Çuval" : "Kasa";
  const kasaBasi = z / k;
  const yazi = kasaBasi.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  // Aralık geniş tutuldu: bazı yağhanelerde "kasa" çuval ya da sandıktır (kasa başı 45–70 kg görülüyor).
  if (kasaBasi < 5 || kasaBasi > 80) {
    return birim + " başına " + yazi + " kg düşüyor; kilo ya da " + birim.toLocaleLowerCase("tr-TR") + " sayısı yanlış olabilir.";
  }
  return "";
}

/** YD24: tek müşteride bunun üstündeki net kilo bir kez sorulur (kg). */
export const DOKME_COK_KG = 10000;
export const KAPLI_COK_KG = 20000;

/** Randıman olağan dışıysa (1 litreye 3 kg'dan az ya da 12 kg'dan çok zeytin) uyarı metni; olağansa "". */
export function yagUyarisi(zeytinKg, yagLt) {
  const z = Number(zeytinKg);
  const y = Number(yagLt);
  if (!(z > 0) || !(y > 0)) {
    return "";
  }
  const oran = z / y;
  const yazi = oran.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  if (oran < 3 || oran > 12) {
    return "1 litre yağa " + yazi + " kg zeytin düşüyor; litre yanlış yazılmış olabilir.";
  }
  return "";
}

/**
 * İkinci basışta onay: uyarı ilk kez çıkınca false döner (form uyarıyı gösterir); aynı değerlerle tekrar
 * basılırsa true. Değer değişirse yeniden sorar. hafiza düz bir nesnedir (tablo yeniden çizilse de kalır).
 */
export function onaylandiMi(hafiza, anahtar, imza) {
  if (hafiza[anahtar] === imza) {
    // YD37: uyarı görünür görünmez gelen ikinci dokunuş onay sayılmaz; uyarı ekranda kalır.
    if (gercekDokunus() && Date.now() - (sorulmaAnlari.get(hafiza)?.[anahtar] || 0) < ONAY_KORUMA_MS) {
      return false;
    }
    delete hafiza[anahtar];
    return true;
  }
  hafiza[anahtar] = imza;
  sorulmaAnlari.set(hafiza, { ...(sorulmaAnlari.get(hafiza) || {}), [anahtar]: Date.now() });
  return false;
}

/**
 * YD19.4 (B2): "2 aracın darası bekliyor, kesin değil" ya da "". YD19.5 (2): Gün sonu, Bitenler özeti ve Kayıtlar da bu
 * metni kullanır (ozet.js yeniden dışa aktarır).
 */
export function darasizNotuSayi(n) {
  const sayi = Number(n);
  const k = Number.isFinite(sayi) ? Math.max(0, Math.floor(sayi)) : 0;
  return k > 0 ? k + " aracın darası bekliyor, kesin değil" : "";
}

/**
 * Arama: rakamsa kodun başı, sıra no ya da plaka; yazıysa isim ya da çözülmüş plaka (Türkçe küçük harfle) eşleşir.
 * İsim ve plaka yalnız bu bilgisayarda çözülür; arama sunucuya gitmez.
 */
export function aramaEslesir(s, ad, aranan, plaka = "") {
  const q = String(aranan || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("tr-TR");
  if (!q) {
    return true;
  }
  const p = String(plaka || "").trim().toLocaleLowerCase("tr-TR");
  const qTemiz = q.replace(/[\s._/-]+/g, "");
  const pTemiz = p.replace(/[\s._/-]+/g, "");
  const plakaEslesir = Boolean(p && qTemiz && (p.includes(q) || pTemiz.includes(qTemiz)));
  if (/^[0-9]+$/.test(q)) {
    return String(s.kod || "").startsWith(q) || String(s.sira_no || "") === q || plakaEslesir;
  }
  return String(ad || "").replace(/\s+/g, " ").toLocaleLowerCase("tr-TR").includes(q) || plakaEslesir;
}

/** Duraklama bandının metni ("11:10" gibi saatle; Türkçe ek sorunu olmasın diye "başlangıç" denir). */
export function duraklamaMetni(saatYazi) {
  return "⏸ Sıra duraklatıldı · başlangıç " + saatYazi + ". Çiftçiler “kısa ara” görüyor; tahmini saatler gizli.";
}

/**
 * Duraklat / devam et bandı ve düğmesi (ofis ve havuzcu aynı). bant: uyarı kutusu, dugmeYeri: düğmenin konacağı
 * kap, duraklama: ms ya da null, yenile: işlemden sonra listeyi yeniden yükleyen fonksiyon, mesaj: mesaj gösterici.
 * Duraklatmak iki dokunuş ister; devam etmek tek dokunuş.
 */
export function duraklamaCiz(bant, dugmeYeri, duraklama, yenile, mesaj) {
  dugmeYeri.textContent = "";
  let gonderiliyor = false;
  const gonder = async (deger, hedef) => {
    if (gonderiliyor) {
      return;
    }
    gonderiliyor = true;
    const eskiMetin = hedef ? hedef.textContent : "";
    if (hedef) {
      hedef.disabled = true;
      hedef.textContent = deger ? "Duraklatılıyor…" : "Devam ediliyor…";
    }
    try {
      const r = await api("/api/yaghane/durakla", "POST", { durakla: deger }).catch(() => null);
      if (!r || r.status !== 200) {
        mesaj((r && r.body && r.body.mesaj) || "İnternet yok; işlem uygulanmadı.", "hata");
        if (hedef) {
          if (hedef.dataset.emin === "1") {
            // Onay açık kalmasın: panel yenilemesi düğmeyi yeniden çizebilsin.
            delete hedef.dataset.emin;
            hedef.textContent = "Duraklat (arıza/mola)";
          } else {
            hedef.textContent = eskiMetin || (deger ? "Duraklat (arıza/mola)" : "Devam et");
          }
        }
        return;
      }
      // YD17 (M2) + YD17.1 (K7): onay işareti kalkar ama düğme "Duraklatılıyor…" diyerek yenileme bitene dek kalır;
      // böylece sarı bant gelene kadar ekranda boşluk oluşmaz, yenileme sarı bandı çizince düğme yeri temizlenir.
      if (hedef) {
        delete hedef.dataset.emin;
      }
      await yenile();
      if (deger && hedef && hedef.isConnected) {
        dugmeYeri.textContent = "";
      }
    } finally {
      gonderiliyor = false;
      if (hedef && hedef.isConnected) {
        hedef.disabled = false;
      }
    }
  };
  if (duraklama) {
    bant.textContent = "";
    const saatYazi = new Date(Number(duraklama)).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
    bant.append(el("span", null, duraklamaMetni(saatYazi)));
    const devam = dugme("Devam et", "ana kucuk", () => gonder(false, devam));
    bant.append(devam);
    bant.classList.remove("gizli");
    return;
  }
  bant.classList.add("gizli");
  const vazgec = dugme("Vazgeç", "kucuk", () => {
    delete b.dataset.emin;
    b.textContent = "Duraklat (arıza/mola)";
    vazgec.remove();
  });
  const b = dugme("Duraklat (arıza/mola)", "", () => {
    if (b.dataset.emin === "1") {
      vazgec.remove();
      gonder(true, b);
      return;
    }
    b.dataset.emin = "1";
    b.textContent = "Evet, duraklat";
    b.after(vazgec);
  });
  b.title = "Makine durduysa: çiftçilere kısa ara denir, tahmini saatler gizlenir.";
  dugmeYeri.append(b);
}

function randimanDegerKur(yagliKg, yag, ondalik, minOndalik) {
  if (!(yag > 0) || !(yagliKg > 0)) {
    return { deger: null, metin: "" };
  }
  const carpan = Math.pow(10, ondalik);
  const deger = Math.round((yagliKg / yag) * carpan + 1e-9) / carpan;
  const metin = deger.toLocaleString("tr-TR", {
    minimumFractionDigits: minOndalik,
    maximumFractionDigits: ondalik,
  });
  return { deger, metin };
}

/**
 * YD17.4 (P1): Tek ortak randıman hesabı — bütün ekranlar bu fonksiyonu kullanır.
 * YALNIZ yağı yazılmış (yag > 0) ve kilosu geçerli (kg > 0) kayıtlardan hesaplar;
 * yağı yazılmamış kayıtlar randıman payına girmez, yagsiz sayacında döner.
 */
export function randimanHesapla(kayitlar, secenek = {}) {
  const liste = Array.isArray(kayitlar) ? kayitlar : [];
  const ondalik = Number.isInteger(secenek.ondalik) && secenek.ondalik >= 0 ? secenek.ondalik : 1;
  const minOndalik = Number.isInteger(secenek.minOndalik) && secenek.minOndalik >= 0 ? secenek.minOndalik : 0;
  let toplamKg = 0;
  let yagliKg = 0;
  let yag = 0;
  let netYag = 0;
  let yagliSayisi = 0;
  let yagsiz = 0;
  for (const s of liste) {
    if (!s) {
      continue;
    }
    const z = Number(s.kg);
    const kgGecerli = Number.isFinite(z) && z > 0 ? z : 0;
    const yHam = s.yag_kg !== undefined ? s.yag_kg : s.yag;
    const y = Number(yHam);
    const yagVar = yHam !== null && yHam !== undefined && yHam !== "" && Number.isFinite(y) && y > 0;
    toplamKg += kgGecerli;
    if (yagVar) {
      yag += y;
      if (!satirDaraBekliyorMu(s)) {
        netYag += y;
        yagliKg += kgGecerli;
      }
      yagliSayisi += 1;
    } else {
      yagsiz += 1;
    }
  }
  const sonuc = randimanDegerKur(yagliKg, netYag, ondalik, minOndalik);
  return {
    deger: sonuc.deger,
    metin: sonuc.metin,
    toplamKg,
    yagliKg,
    yag,
    netYag,
    yagliSayisi,
    yagsiz,
  };
}

/**
 * YD17.4 (P1): Gün toplam satırlarından (rapor, haftalık grafik, Gösterge) tek ortak randıman hesabı.
 * YALNIZ yağı yazılmış kayıtların kilosunu (yagli_kg) ve yağını (yag_kg > 0) kullanır; yagsiz sayısını toplar.
 */
export function randimanGunlerden(gunler, secenek = {}) {
  const liste = Array.isArray(gunler) ? gunler : [];
  const ondalik = Number.isInteger(secenek.ondalik) && secenek.ondalik >= 0 ? secenek.ondalik : 1;
  const minOndalik = Number.isInteger(secenek.minOndalik) && secenek.minOndalik >= 0 ? secenek.minOndalik : 0;
  let toplamKg = 0;
  let yagliKg = 0;
  let yag = 0;
  let netYag = 0;
  let yagsiz = 0;
  for (const g of liste) {
    if (!g) {
      continue;
    }
    const tKg = Number(g.islenen_kg !== undefined ? g.islenen_kg : g.islenenKg);
    const yDeger = Number(g.yag_kg !== undefined ? g.yag_kg : g.yag);
    const yKg = Number(g.yagli_kg !== undefined ? g.yagli_kg : g.yagliKg);
    const yagsizN = Number(g.yagsiz);
    if (Number.isFinite(tKg) && tKg > 0) {
      toplamKg += tKg;
    }
    if (Number.isFinite(yDeger) && yDeger > 0 && Number.isFinite(yKg) && yKg > 0) {
      yag += yDeger;
      netYag += g.netYag ?? yDeger;
      yagliKg += yKg;
    }
    if (Number.isFinite(yagsizN) && yagsizN > 0) {
      yagsiz += Math.round(yagsizN);
    }
  }
  const sonuc = randimanDegerKur(yagliKg, netYag, ondalik, minOndalik);
  return {
    deger: sonuc.deger,
    metin: sonuc.metin,
    toplamKg,
    yagliKg,
    yag,
    yagsiz,
  };
}

/** YD17.4 (P1): Yağı yazılmamış kayıt notu: N > 0 ise "yağı yazılmamış N kayıt", değilse "". */
export function yagsizNotu(sayi) {
  const n = Math.floor(Number(sayi) || 0);
  if (!(n > 0)) {
    return "";
  }
  return "yağı yazılmamış " + n + " kayıt";
}

/** Randıman: 1 litre yağ için kaç kg zeytin gitti (örn. "5,3"). Tek ortak randimanHesapla kullanır. */
export function randiman(zeytinKg, yagLt, ondalik = 1) {
  return randimanHesapla([{ kg: zeytinKg, yag_kg: yagLt }], { ondalik }).metin;
}

// ---------------------------------------------------------------- fabrika anahtarı (bu cihazda)

const ANAHTAR_ON_EK = "zs_anahtar_";
const BEKLEYEN = "zs_bekleyen_anahtar";

/** QR ile gelen "#anahtar=…" parçası: adres çubuğundan hemen silinir, doğrulanana kadar oturumda bekler. */
export function qrAnahtariniAl() {
  const m = /[#&]anahtar=([0-9A-Za-z-]+)/.exec(window.location.hash || "");
  if (!m) {
    return;
  }
  try {
    window.sessionStorage.setItem(BEKLEYEN, m[1]);
  } catch {
    // oturum deposu yoksa parola elle girilir
  }
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
}

/** Cihazdaki anahtarı (ya da QR'dan bekleyeni) sunucudaki izle doğrular. Dönen: {anahtar, durum}. */
export async function cihazAnahtari(d, kisaAd, sunucuIzi) {
  let bekleyen = null;
  try {
    bekleyen = window.sessionStorage.getItem(BEKLEYEN);
    window.sessionStorage.removeItem(BEKLEYEN);
  } catch {
    bekleyen = null;
  }
  if (bekleyen && sunucuIzi) {
    const sir = parolaOku(bekleyen);
    if (sir && (await iz(sir, kisaAd)) === sunucuIzi) {
      d.setItem(ANAHTAR_ON_EK + kisaAd, parolaYaz(sir));
    }
  }
  const kayitli = d.getItem(ANAHTAR_ON_EK + kisaAd);
  if (!kayitli) {
    yerelAnahtarIzi = "";
    return { anahtar: null, durum: sunucuIzi ? "yok" : "kurulmadi" };
  }
  const sir = parolaOku(kayitli);
  if (!sir) {
    yerelAnahtarIzi = "";
    return { anahtar: null, durum: sunucuIzi ? "eski" : "kurulmadi" };
  }
  const hesapIz = await iz(sir, kisaAd);
  yerelAnahtarIzi = hesapIz;
  if (!sunucuIzi || hesapIz !== sunucuIzi) {
    return { anahtar: null, durum: sunucuIzi ? "eski" : "kurulmadi" };
  }
  return {
    anahtar: await adAnahtari(sir, kisaAd),
    liste: await listeAnahtariHam(sir, kisaAd),
    // Kasa / cari / üretici kayıtlarının anahtarı (T3a); ad anahtarından ayrıdır.
    veri: await veriAnahtari(sir, kisaAd),
    plaka: await plakaAnahtari(sir, kisaAd),
    yer: await yerAnahtari(sir, kisaAd),
    arac: await aracAnahtari(sir, kisaAd),
    personel: await personelAnahtari(sir, kisaAd),
    durum: "tamam",
    parola: kayitli,
  };
}

/**
 * Çiftçi linkine liste anahtarını # parçası olarak ekler ("…/<token>#l=<anahtar>"). # sonrası sunucuya gitmez;
 * uygulama QR'dan bu anahtarı alıp sıra listesindeki maskeli adları telefonda çözer. Anahtar yoksa link aynen döner.
 */
export function listeliLink(link, listeHam) {
  if (!link) {
    return link;
  }
  const yalin = String(link).split("#")[0];
  if (!listeHam) {
    return yalin;
  }
  return yalin + "#l=" + b64u(listeHam);
}

/** Elle yazılan parolayı doğrulayıp kaydeder. */
export async function parolaKaydet(d, kisaAd, sunucuIzi, yazilan) {
  const sir = parolaOku(yazilan);
  if (!sir) {
    return "Parola hatalı yazılmış; harfleri kontrol et.";
  }
  if ((await iz(sir, kisaAd)) !== sunucuIzi) {
    return "Bu parola bu fabrikanın anahtarı değil.";
  }
  anahtariKaydet(d, kisaAd, parolaYaz(sir));
  return null;
}

export function anahtariKaydet(d, kisaAd, parola) {
  d.setItem(ANAHTAR_ON_EK + kisaAd, parola);
  // YD17 (M5): yeni anahtarın izi sonraki şifreli yazımda hesaplanır (eski iz başlıkta gitmesin).
  yerelAnahtarIzi = "";
}

/** Bu cihazdaki fabrika anahtarını siler (YD17 M5: "Anahtarı bu cihazdan kaldır" ve çıkış). */
export function anahtariSil(d, kisaAd) {
  d.removeItem(ANAHTAR_ON_EK + kisaAd);
  yerelAnahtarIzi = "";
}

/** Bu cihazda bu fabrikanın anahtarı kayıtlı mı. */
export function anahtarKayitliMi(d, kisaAd) {
  return Boolean(d && kisaAd && d.getItem(ANAHTAR_ON_EK + kisaAd));
}

/**
 * Çıkış: bu cihazdaki oturum biter; anahtar ve telefonlar da silinir (ortak bilgisayarda iz kalmasın).
 * YD17 (M5): istek 5 sn'de kesilir (yerel silme beklemez); giriş ekranında "Fabrika anahtarı bu cihazdan silindi" yazar.
 */
export async function cikisYap(d, kisaAd) {
  const anahtarVardi = anahtarKayitliMi(d, kisaAd);
  await api("/api/yaghane/cikis", "POST", {}, { zamanAsimiMs: CIKIS_ZAMAN_ASIMI_MS }).catch(() => null);
  gunOnbellekTemizle();
  anahtariSil(d, kisaAd);
  try {
    sessionStorage.setItem(CIKIS_BILGI_ANAHTARI, cikisBilgisi(anahtarVardi));
  } catch {
    // özel tarama kipi: bilgi gösterilmez, çıkış yine tamamlanır
  }
  const sil = [];
  for (let i = 0; i < d.length; i++) {
    const k = d.key(i);
    if (k && k.startsWith("zs_")) {
      sil.push(k);
    }
  }
  for (const k of sil) {
    d.removeItem(k);
  }
  window.location.href = "/yaghane/";
}


let bitirAcik = false;

export async function bitirOnayi(s, goz, adOf, yagci = false) {
  if (bitirAcik) {
    return false;
  }
  const gozler = goz?.atama?.filter(a => a.sira_id === s.id && (!yagci || a.yag_ms == null)).map(a => a.goz_no) || [];
  if (!gozler.length) {
    return true;
  }
  bitirAcik = true;
  const ad = await Promise.resolve().then(() => adOf(s)).catch(() => "");
  const kimin = ad ? iyelikliAd(ad) : "Sıra " + s.sira_no + " için";
  const son = gozler.pop();
  const yer = gozler.length ? gozler.join(", ") + " ve " + son : son;
  return new Promise(coz => {
    const pencere = el("dialog", "ofis-onay bitir-onay");
    let bitti = false;
    let ac;
    const cevapla = sonuc => {
      if (bitti) {
        return;
      }
      bitti = true;
      bitirAcik = false;
      clearTimeout(ac);
      pencere.close();
      pencere.remove();
      coz(sonuc);
    };
    const vazgec = dugme(yagci ? "HAYIR, BEKLE" : "Vazgeç", "", () => cevapla(false));
    const kabul = dugme(yagci ? "EVET, HEPSİ ALINDI" : "Evet, bitir", "ana", () => {
      if (!kabul.disabled) {
        cevapla(true);
      }
    });
    kabul.disabled = true;
    ac = setTimeout(() => {
      kabul.disabled = false;
    }, ONAY_KORUMA_MS);
    const soru = yagci
      ? kimin + " " + yer + " numaralı " + (gozler.length ? "gözleri" : "gözü") +
        " hâlâ dolu. Yağı yazarsan iş biter ve gözler boş sayılır. Hepsinin yağı alındı mı?"
      : "Göz " + yer + " hâlâ dolu. " + kimin + " sıkımı bitsin mi?";
    pencere.append(el("p", "", soru));
    pencere.append(vazgec);
    pencere.append(kabul);
    pencere.addEventListener("cancel", e => {
      e?.preventDefault?.();
      cevapla(false);
    }, { once: true });
    pencere.addEventListener("keydown", e => {
      if (e?.key === "Escape") {
        e.preventDefault?.();
        e.stopPropagation?.();
        cevapla(false);
      }
    });
    pencere.addEventListener("close", () => cevapla(false), { once: true });
    document.body.append(pencere);
    pencere.showModal();
    vazgec.focus?.();
  });
}
