// YD22 — Kantar tableti düzeltmeleri (web): 11 madde.
// A) 1 fazla sıfır onayı (ofisteki brutDenetle), 2 "Kiloyu düzelt" (POST /kabul/:id/brut, yalnız kilo),
//    3 K2 kilosu "Değiştir"de korunur ama sonraki araca geçmez, 4 K1 özeti = ofis bugunOzeti.
// B) 5 K4 alt bölüm sabit, 6 başa dönme / arka plan yenilemesinde kaydırma ve imleç, 7 SMS kapalıyken "sıraya alınır" yok,
//    8 tablet yazı boyları ve "Bu plakayı kayıtlı araçlara ekle", 9 ofis seçim yazıları.
// C) 10 /kur/ kullanıcı oturumu sorusu (üç yol, Vazgeç daveti harcamaz), 11 iptal → kullanıcı girişi → panel. zs-106.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const yag = join(root, "web/sira/yaghane");
const js = join(yag, "js");
const ice = (ad) => import(pathToFileURL(join(js, ad)).href);

const H = await ice("kantarIstasyonHesap.js");
const KB = await ice("kantarBekleyen.js");
const KK = await ice("kurKapisi.js");
const GR = await ice("giris.js");
const { SURUM } = await ice("surum.js");

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}
function esit(a, b, m) {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  check(ok, ok ? m : m + " (beklenen " + JSON.stringify(b) + ", gelen " + JSON.stringify(a) + ")");
}
const oku = (...p) => readFileSync(join(root, ...p), "utf8");

// ===================================================================== (4) K1 özeti = ofis bugunOzeti
{
  const veri = {
    gun: "2026-12-22",
    ozet: { bekleyen: 4 },
    kabuller: [
      { id: 1, gun: "2026-12-21", tur: "dokme", durum: "isim_bekliyor", brut_kg: 3000, dara_kg: null, net_kg: null },
      { id: 2, gun: "2026-12-22", tur: "dokme", durum: "isim_bekliyor", brut_kg: 2400, dara_kg: null, net_kg: null },
      { id: 3, gun: "2026-12-22", tur: "dokme", durum: "tamam", brut_kg: 2500, dara_kg: 1000, net_kg: 1500 },
      { id: 4, gun: "2026-12-22", tur: "dokme", durum: "iptal", brut_kg: 9000, dara_kg: null, net_kg: null },
    ],
    sira: [
      { id: 10, gun: "2026-12-21", kabul_id: null, durum: "sirada", brut_kg: 900, dara_kg: 500, kg: 400 },
      { id: 11, gun: "2026-12-22", kabul_id: null, durum: "sirada", brut_kg: null, dara_kg: null, kg: 250 },
      { id: 12, gun: "2026-12-22", kabul_id: 3, durum: "sirada", brut_kg: 2500, dara_kg: 1000, kg: 1500 },
      { id: 13, gun: "2026-12-22", kabul_id: null, durum: "sirada", brut_kg: 1200, dara_kg: 400, kg: 800 },
    ],
  };
  const o = H.k1GunOzeti(veri);
  const ofis = KB.bugunOzeti(veri);
  esit([o.bugunArac, o.bugunKg, o.daraEksik], [ofis.arac, ofis.kg, ofis.daraEksik], "(4) tablet özeti ofis bugunOzeti ile aynı araç, kilo ve darası eksik");
  esit([o.bugunArac, o.bugunKg], [3, 4700], "(4) dünden kalan kabul/sıra, kantardan geçmemiş elle kayıt ve iptal sayılmaz (3 araç, 4.700 kg)");
  esit([o.kgEtiket, o.daraEksik, o.siradaKisi], ["Bugün kilo", 1, 4], "(4) darası eksik araç varken etiket 'Bugün kilo', darası eksik 1");
  const tamam = H.k1GunOzeti({ ...veri, kabuller: veri.kabuller.filter((k) => k.id !== 2) });
  esit([tamam.kgEtiket, tamam.daraEksik], ["Bugün net", 0], "(4) darası eksik yokken etiket 'Bugün net'");
  // Fabrika günü /gun'un "gun" alanından; yoksa simdi + ayar.gun_baslangic'ten aynı hesap
  const gunsuz = { ...veri, gun: undefined, simdi: Date.parse("2026-12-22T07:00:00Z"), ayar: { gun_baslangic: "05:00" } };
  esit(KB.fabrikaGunu(gunsuz), "2026-12-22", "(4) gun alanı yoksa fabrika günü simdi + gun_baslangic ile bulunur");
  esit(KB.fabrikaGunu({ ...gunsuz, simdi: Date.parse("2026-12-22T01:00:00Z") }), "2026-12-21", "(4) 05:00'ten önce fabrika günü önceki gün");
  esit(H.k1GunOzeti(gunsuz).bugunArac, 3, "(4) gun alanı yokken de dünkü kayıtlar sayılmaz");
  esit(KB.fabrikaGunu(null), null, "(4) veri yoksa fabrika günü null");
}

// ===================================================================== (7) SMS kapalıyken "SMS sıraya alınır" yok
{
  const acik = { sms: { acik: true, kayit_acik: true, saglayici_hazir: true } };
  const kapali = { sms: { acik: false, kayit_acik: false, saglayici_hazir: true } };
  const kayitKapali = { sms: { acik: true, kayit_acik: false, saglayici_hazir: true } };
  esit(H.smsKayitKapaliMi(kapali), true, "(7) SMS kapalı");
  esit(H.smsKayitKapaliMi(kayitKapali), true, "(7) kayıt SMS'i kapalı da kapalı sayılır");
  esit(H.smsKayitKapaliMi({}), true, "(7) /gun'da sms yoksa kapalı");
  esit(H.smsKayitKapaliMi(acik), false, "(7) SMS açık");
  for (const tur of ["isim_bekliyor", "on_dara"]) {
    esit(H.k5SmsDurumu({ tur, veri: kapali }).metin, "", "(7) SMS kapalı + " + tur + ": SMS satırı yok");
    esit(H.k5SmsDurumu({ tur, veri: kayitKapali }).metin, "", "(7) kayıt SMS'i kapalı + " + tur + ": SMS satırı yok");
    check(H.k5SmsDurumu({ tur, veri: acik }).metin.includes("SMS sıraya alınır"), "(7) SMS açık + " + tur + ": eski bilgi aynı");
  }
  const k4Kapali = H.k4SmsBilgiMetni({ secili: { kaynak: "kabul" }, veri: kapali, ad: "", netKg: 900 });
  check(!k4Kapali.includes("SMS") && k4Kapali.includes("isim girilince araç sıraya alınır"), "(7) K4 bilgi yazısı SMS kapalıyken SMS demez");
  check(H.k4SmsBilgiMetni({ secili: { kaynak: "kabul" }, veri: acik }).includes("SMS sıraya alınır"), "(7) K4 bilgi yazısı SMS açıkken aynı");
  esit(H.k5SmsDurumu({ tur: "dokme", veri: kapali, telGirildi: true, smsOnayli: true, daraBekliyor: true }).metin, "SMS sıraya alınmadı · SMS kapalı", "(7) SMS kapalı + dara bekliyor: 'Dara alınınca SMS sıraya alınır' yazmaz");
  const kaynak = oku("web/sira/yaghane/js/kantarIstasyonHesap.js");
  const k5Govde = kaynak.slice(kaynak.indexOf("export function k5SmsDurumu"));
  check(k5Govde.indexOf("smsKayitKapaliMi(veri)") < k5Govde.indexOf('tur === "isim_bekliyor"'), "(7) k5SmsDurumu isim_bekliyor dalından önce SMS kapalı mı diye bakar");
}

// ===================================================================== (1) brutDenetle tek kural, tablette üç yerde
{
  const ekran = oku("web/sira/yaghane/js/kantarIstasyon.js");
  check(ekran.includes('import { brutDenetle, gelisYazisi } from "./kantarBekleyen.js";'), "(1) tablet ofisteki brutDenetle'yi kullanır");
  check(!/BRUT_ONAY_ESIGI\s*=|20000/.test(ekran), "(1) tablette ikinci eşik/kural yazılmadı");
  check(!ekran.includes("1 ile 200.000 kg arasında olmalı"), "(1) tabletteki eski elle aralık denetimleri kaldırıldı");
  const dokme = ekran.slice(ekran.indexOf("async function dokmeKabulAcVeGit"), ekran.indexOf("async function parcaliKabulAcVeGit"));
  const parcali = ekran.slice(ekran.indexOf("async function parcaliKabulAcVeGit"), ekran.indexOf("function k2Ciz"));
  const duzelt = ekran.slice(ekran.indexOf("async function kDuzeltKaydet"), ekran.indexOf("function kDuzeltCiz"));
  check(dokme.includes("k2BrutDenetle(") && dokme.indexOf("k2BrutDenetle(") < dokme.indexOf('api("/api/yaghane/kabul"'), "(1) dökme brüt: istekten önce denetim");
  check(parcali.includes("k2BrutDenetle(") && parcali.indexOf("k2BrutDenetle(") < parcali.indexOf('api("/api/yaghane/kabul"'), "(1) parçalı ilk tartım: istekten önce denetim");
  check(duzelt.includes("brutDenetle(kd.brut, kd.brutOnay, true)") && duzelt.indexOf("brutDenetle(") < duzelt.indexOf("/duzelt"), "(1) kayıt düzeltmede brüt: istekten önce denetim");
  check(ekran.includes("brutOnay: brVar ? Number(satir.brut_kg) : null"), "(1) kayıt düzeltmede değişmeyen eski brüt yeniden sorulmaz (yalnız yeni değer)");
  esit(KB.brutDenetle("34200", null).metin, "34.200 kg yazdın, doğru mu?", "(1) metin: '34.200 kg yazdın, doğru mu?'");
  esit(KB.brutDenetle("34200", 34200).onayGerekli, undefined, "(1) aynı değer onaylıysa yeniden sorulmaz");
  esit(KB.brutDenetle("35000", 34200).onayGerekli, true, "(1) değer değişince yeniden sorulur");
}

// ===================================================================== (8) tablet yazıları, düğme ve metin; (5) CSS
{
  const css = oku("web/sira/yaghane/kantar-istasyon.css");
  check(!/\/\*\s*YD2/.test(css), "CSS yorumları '/* YD2' ile başlamaz");
  const ek = css.slice(css.indexOf("Kantar tableti düzeltmeleri (YD22)"));
  check(/\.ki-k4-alt \{[^}]*position: sticky;[^}]*bottom: 0;/.test(ek), "(5) K4 alt bölümü ekranın altında sabit (sticky, bottom 0)");
  check(/\.ki-uclu-deger\.brut \{[^}]*font-size: (3[4-9]|4\d)px/.test(ek), "(5) K4 brüt yazısı büyüdü");
  check(/\.ki-ikincil-bag \{[^}]*min-height: 56px;[^}]*border: 2px solid/.test(ek), "(8) 'küçük kantara geç' en az 56 px ve düğme gibi (kenarlık)");
  const tablet = ek.slice(ek.indexOf("@media (min-width: 601px)"));
  for (const secici of [".ki-ust-alt", ".ki-bolum-baslik", ".ki-bekleyen-meta", ".ki-ozet-etiket", ".ki-ikincil-bag", ".ki-buyuk-dugme span", ".ki-k5-sayac", ".ki-uclu-etiket"]) {
    check(tablet.includes(secici + ",") || tablet.includes(secici + " {"), "(8) tablet genişliğinde " + secici + " 16 px listesinde");
  }
  check(/@media \(min-width: 601px\) \{[\s\S]*?font-size: 16px;/.test(ek), "(8) tablet kuralı 16 px");
  const ekran = oku("web/sira/yaghane/js/kantarIstasyon.js");
  check(ekran.includes('"Bu plakayı kayıtlı araçlara ekle"') && !ekran.includes('createTextNode("Bu aracı kaydet")'), "(8) 'Bu aracı kaydet' → 'Bu plakayı kayıtlı araçlara ekle'");
}

// ===================================================================== (9) ofis Kantar sayfası seçim yazıları
{
  esit(KB.GIRIS_SECIMLERI.sira.ad, "Hemen sıraya al", "(9) 'Sıraya al' → 'Hemen sıraya al'");
  esit(KB.GIRIS_SECIMLERI.dokme.ad, "İsmi gelince sıraya al", "(9) 'İsmi sonra yazılacak' → 'İsmi gelince sıraya al'");
  esit(Object.keys(KB.GIRIS_SECIMLERI), ["sira", "dokme", "parcali"], "(9) seçim anahtarları (davranış) aynı");
  check(KB.GIRIS_SECIMLERI.dokme.aciklama.includes("ismi yazılınca araç sıraya girer"), "(9) kart alt yazısı yeni adla uyumlu");
  check(oku("web/sira/yaghane/js/kabulPanel.js").includes('"Brütü kaydet · ismi gelince sıraya al"'), "(9) dökme gönder düğmesi yeni adla uyumlu");
}

// ===================================================================== (10) kurKapisi saf
{
  esit(
    KK.kurOturumSoruMetni(),
    "Bu tarayıcıda kullanıcı girişi açık. Devam edersen bu cihaz kurulacak ekrana dönüşür ve kullanıcı oturumu kapanır.",
    "(10) rol bilinmiyorken metin 'kurulacak ekrana'"
  );
  check(KK.kurOturumSoruMetni("kantar").includes("kantar ekranına dönüşür"), "(10) rol bilinirse ekran adı yazılır");
  const sahte = (status, body, at = false) => async (yol, init) => {
    sahte.son = { yol, init };
    if (at) {
      throw new TypeError("Failed to fetch");
    }
    return { status, json: async () => body };
  };
  esit(await KK.kullaniciOturumuVarMi(sahte(200, { ben: { rol: "ofis" } })), true, "(10) /gun 200 + kullanıcı → oturum var");
  esit(await KK.kullaniciOturumuVarMi(sahte(200, { ben: { rol: "ofis" }, cihaz: { rol: "kantar" } })), false, "(10) cihaz oturumu sorulmaz");
  esit(await KK.kullaniciOturumuVarMi(sahte(401, { hata: "OTURUM_YOK" })), false, "(10) oturum yok → sorulmaz");
  esit(await KK.kullaniciOturumuVarMi(sahte(401, { hata: "CIHAZ_IPTAL" })), false, "(10) iptal edilmiş cihaz çerezi → sorulmaz");
  esit(await KK.kullaniciOturumuVarMi(sahte(0, null, true)), false, "(10) ağ hatası → kurulum engellenmez");
  let istenen = null;
  await KK.kullaniciOturumuVarMi(async (yol, init) => {
    istenen = { yol, init };
    return { status: 401, json: async () => ({}) };
  });
  esit([istenen.yol, istenen.init.method, "body" in istenen.init], ["/api/yaghane/gun", "GET", false], "(10) denetim yalnız gövdesiz GET /api/yaghane/gun (davet parçası gitmez)");
  // Vazgeç daveti harcamaz: kapı false dönünce esles çağrılmaz
  let esles = 0;
  const akis = async (cevap) => {
    if (await KK.kurKapisi({ denetim: Promise.resolve(true), sor: async () => cevap })) {
      esles += 1;
    }
  };
  await akis(false);
  esit(esles, 0, "(10) Vazgeç → /api/kur/esles çağrılmaz (davet harcanmaz)");
  await akis(true);
  esit(esles, 1, "(10) Bu cihazı kur → esles çağrılır");
  let soruldu = false;
  esit(await KK.kurKapisi({ denetim: Promise.resolve(false), sor: async () => { soruldu = true; return false; } }), true, "(10) oturum yoksa kapı açık");
  esit(soruldu, false, "(10) oturum yoksa soru çıkmaz");
  esit(await KK.kurKapisi({ denetim: Promise.reject(new Error("ağ")), sor: async () => false }), true, "(10) denetim düşerse kurulum engellenmez");
  const kur = oku("web/sira/yaghane/js/kur.js");
  const basla = kur.slice(kur.indexOf("async function eslesmeyiBaslat"));
  check(basla.indexOf("kurKapisi(") > 0 && basla.indexOf("kurKapisi(") < basla.indexOf('"/api/kur/esles"'), "(10) kapı /api/kur/esles'ten ÖNCE");
  check(basla.indexOf("hashTemizle()") < basla.indexOf("kurKapisi("), "(10) gizli parça soru sırasında adreste kalmaz (önce hash temizlenir)");
  check(kur.includes("okut: (metin) => eslesmeyiBaslat(metin)") && kur.includes("(metin) => eslesmeyiBaslat(metin),") && kur.includes("eslesmeyiBaslat(window.location.hash)"), "(10) yapıştırma, QR ve bağlantı yollarının üçü eslesmeyiBaslat (aynı kapı)");
  const kapi = oku("web/sira/yaghane/js/kurKapisi.js");
  check(!/console\.|hataBildir|localStorage|sessionStorage|gizli/.test(kapi.replace(/\/\/.*$/gm, "")), "(10) kapı gizli parçayı görmez, loga ya da depoya yazmaz");
  const html = oku("web/sira/kur/index.html");
  check(html.includes('id="kur-oturum-vazgec"') && html.includes(">Vazgeç<") && html.includes(">Bu cihazı kur<"), "(10) düğmeler: Vazgeç / Bu cihazı kur");
  check(!/<style|\bstyle=|\bon[a-z]+=/i.test(html), "(10) kur/index.html CSP uyumlu");
  check(oku("web/sira/yaghane/sw.js").includes('"/yaghane/js/kurKapisi.js"'), "(10) kurKapisi.js servis çalışanı önbelleğinde");
}

// ===================================================================== (11) iptal → kullanıcı girişi
{
  const html = oku("web/sira/kur/index.html");
  check(/id="kur-iptal-uyari"[^>]*>[^<]*<a[^>]*href="\/yaghane\/\?kullanici=1"[^>]*>Kullanıcı girişi yap<\/a>/.test(html), "(11) iptal uyarısında 'Kullanıcı girişi yap' → /yaghane/?kullanici=1");
  esit(GR.kullaniciGirisiIstendiMi("?kullanici=1"), true, "(11) ?kullanici=1 tanınır");
  esit(GR.kullaniciGirisiIstendiMi("?gorunum=yeni"), false, "(11) parametresiz eski davranış");
  const r401 = await GR.gunYonlendirmesizSor(async () => ({ status: 401, json: async () => ({ hata: "CIHAZ_IPTAL" }) }));
  esit(r401, { status: 401, body: { hata: "CIHAZ_IPTAL" } }, "(11) /gun 401 CIHAZ_IPTAL yönlendirmesiz döner");
  esit(await GR.gunYonlendirmesizSor(async () => { throw new TypeError("ağ"); }), null, "(11) ağ hatası null");
  const ce = oku("web/sira/yaghane/js/cihazEkran.js");
  check(ce.includes('yonlendir("/kur/?iptal=1")') && ce.includes("CIHAZ_ANAHTAR_ONEK"), "(11) iptalde yerel anahtarın silinmesi aynen duruyor");
}

// ===================================================================== Sürüm
esit(SURUM, "zs-106", "surum.js = zs-106");
check(oku("web/sira/yaghane/sw.js").includes('const SURUM = "zs-106";'), "sw.js = zs-106");

// ===================================================================== DOM akışları (ayrı süreç)
function akisCalistir(dosya, ekEnv) {
  const r = spawnSync(process.execPath, ["--no-warnings", join(root, "tests/sira_web", dosya)], {
    env: { ...process.env, TEST_ANAHTAR: join(js, "anahtar.js"), ...ekEnv },
    encoding: "utf8",
    timeout: 120000,
  });
  check(r.status === 0, dosya + " çıkış kodu 0: " + String(r.stderr || "").trim().slice(0, 400));
  let sonuc = {};
  try {
    sonuc = JSON.parse(String(r.stdout || "").trim().split("\n").pop() || "{}");
  } catch {
    sonuc = {};
  }
  esit(sonuc.hatalar, [], dosya + ": sıfır JS hatası ve sıfır hataBildir");
  return sonuc.b || {};
}

// ---- Kantar tableti
{
  const b = akisCalistir("yd22_akis.mjs", {
    TEST_HTML: join(yag, "ofis.html"),
    TEST_JS: join(js, "ofis.js"),
    TEST_GORUNUM: join(js, "gorunum.js"),
    TEST_KB: join(js, "kantarBekleyen.js"),
  });
  // (4)
  esit(b.ozetAcilisArac, "Bugün araç" + b.ofisAcilis.arac, "(4) açılış: K1 araç sayısı = ofis (dünkü ve kantardan geçmemiş kayıt yok)");
  esit(b.ofisAcilis.arac, 2, "(4) açılış: yalnız bugünkü 2 kabul (dünkü kabul, dünkü sıra ve brütsüz elle kayıt sayılmadı)");
  esit(b.ozetAcilisKilo, "Bugün net1.500 kg", "(4) açılış: darası eksik yok → 'Bugün net', kilo ofisle aynı");
  esit(b.daraEksikNotAcilis, false, "(4) açılış: 'darası eksik' notu yok");
  esit(b.ozetSonraArac, "Bugün araç" + b.ofisSonra.arac, "(4) yeni dökme sonrası: araç sayısı ofisle aynı");
  esit(b.ozetSonraKilo, "Bugün kilo4.920 kgdarası eksik 1", "(4) darası eksik araç: 'Bugün kilo' + 'darası eksik 1', kilo ofisle aynı (" + JSON.stringify(b.ofisSonra) + ")");
  // (1)
  esit(b.onayMetni, "34.200 kg yazdın, doğru mu?EvetHayır, düzelt", "(1) dökme 34.200: soru ve Evet / Hayır, düzelt");
  esit(b.onayIstekYok, 0, "(1) soru açıkken istek yok");
  esit(b.hayirSonrasi, { istek: 0, ekran: "K2", deger: "34200", onayKapandi: true }, "(1) Hayır → istek sayısı 0, yazılan durur");
  esit(b.yenidenSoruldu, true, "(1) onaylanmayan değer yeniden sorulur");
  esit(b.parcaliSoru1, "21.000 kg yazdın, doğru mu?EvetHayır, düzelt", "(1) parçalı ilk tartım 21.000 sorulur");
  esit(b.degisinceSoruKapandi, true, "(1) değer değişince soru kapanır");
  esit(b.parcaliSoru2, "22.000 kg yazdın, doğru mu?EvetHayır, düzelt", "(1) yeni değer yeniden sorulur");
  esit(b.parcaliIstekOnaysiz, 0, "(1) onaysız parçalı istek yok");
  esit(b.parcaliIstek, { sayi: 1, brut: 22000 }, "(1) Evet → tek istek, onaylanan değerle");
  // (3)
  esit(b.degistirPlaka, true, "(3) Değiştir → plaka ekranı");
  esit(b.degistirSonrasiKilo, "34200", "(3) plakaya dönüp devam edince kilo korunur");
  esit(b.dokmeGovde, { brut: 3420, kaynak: "ELLE", sayi: 1 }, "(3) dökme isteği yazılan kilo ve tartım kaynağıyla bir kez");
  esit(b.sonrakiAracKiloA, "", "(3) kilo bir sonraki araca taşınmaz");
  esit(b.sonrakiAracKiloB, "", "(3) Değiştir → Vazgeç → yeni araç: kilo silinmiş");
  // (2)
  esit([b.kiloDugmeYeni, b.kiloDugmeParcali, b.kiloDugmeDarali], [true, false, false], "(2) 'Kiloyu düzelt' yalnız darasız isim bekleyen dökmede");
  esit(b.kiloFormEskiYeni, true, "(2) küçük form: eski → yeni kilo");
  esit(b.kiloOnayMetni, "34.200 kg yazdın, doğru mu?EvetHayır, düzelt", "(2) kilo düzeltmede de 1. maddedeki denetim");
  esit(b.kiloHayir, { istek: 0, deger: "34200" }, "(2) Hayır → /brut isteği 0, yazılan durur");
  esit(b.brutIstek, { yol: "/api/yaghane/kabul/101/brut", anahtarlar: ["brut_kg", "op_id"], brut: 3400, sayi: 1 }, "(2) POST /kabul/:id/brut yalnız op_id + brut_kg");
  esit(b.brutSonrasiKart, true, "(2) kart yeni brütü gösterir");
  // (6)
  esit(b.k2BasaDondu, true, "(6) ekran değişince sayfa başa döner");
  esit(b.ekranDegisinceBasaDon, true, "(6) K1 → plaka: başa döner");
  esit(b.arkaPlan, { yeniDugum: true, odak: true, imlec: [2, 2], deger: "3400", kaydirma: [480] }, "(6) arka plan yenilemesinde kaydırma ve imleç yerinde");
  esit(b.sonrakiMalSahibi, { ekran: "K3", basaDondu: true, isimBos: "" }, "(6) 'Kaydet · sonraki mal sahibi' sonrası başa döner, isim kutusu boş ve görünür");
  // (7)
  esit(b.k5SmsAcikSatir, true, "(7) SMS açıkken isim bekleyen K5'te SMS satırı (eski davranış)");
  esit(b.smsKapaliK5, { satir: false, metin: false }, "(7) SMS kapalı + isim bekliyor: SMS satırı hiç yok");
  check(String(b.k4SmsKapali).length > 0 && !String(b.k4SmsKapali).includes("SMS"), "(7) K4 bilgi yazısı SMS kapalıyken SMS demez");
  // (5)
  esit(b.k4Alt, { var: true, sonCocuk: true, uclu: true, onay: true, hata: true, brutBuyuk: true }, "(5) K4: Brüt/Dara/Net, uyarı ve Darayı onayla altta tek bölümde");
  // (8)
  esit(b.plakaEkleMetni, true, "(8) plaka ekranında 'Bu plakayı kayıtlı araçlara ekle'");
  check(String(b.kucukKantarSinif).includes("ki-ikincil-bag"), "(8) 'küçük kantara geç' düğmesi");
}

// ---- /kur/ (10)
{
  const ortak = { TEST_HTML: join(root, "web/sira/kur/index.html"), TEST_JS: join(js, "kur.js"), TEST_ESLESME: join(js, "eslesme.js") };
  const b = akisCalistir("yd22_kur_akis.mjs", { ...ortak, TEST_GUN: "kullanici" });
  esit(b.soru, { acik: true, metin: KK.kurOturumSoruMetni(), okutGizli: true }, "(10) bağlantı yolu: kullanıcı oturumunda soru açılır");
  esit(b.soruAninda, { esles: 0, hashTemiz: true }, "(10) soru açıkken esles yok; gizli parça adresten silinmiş");
  esit(b.vazgec, { esles: 0, okutAcik: true, bilgi: true, soruKapandi: true }, "(10) Vazgeç: esles yok (davet hâlâ geçerli), okutma kartı geri");
  esit(b.yapistirSoru, { acik: true, esles: 0 }, "(10) yapıştırma yolu da aynı soruya düşer");
  esit(b.hataSonrasi, { okutAcik: true, soruGizli: true }, "(10) eşleşme başarısız olursa yapıştırma kutusu yine görünür");
  esit(b.devam, { esles: 1, govdeAnahtarlar: ["belirtec", "cihaz_acik_anahtar"], gizliYok: true }, "(10) Bu cihazı kur → esles; gizli parça hiçbir istekte yok");
  esit(b.gunIstekleri, ["GET"], "(10) oturum denetimi tek, gövdesiz GET");
  for (const tur of ["ag", "cihaz", "yok"]) {
    const s = akisCalistir("yd22_kur_akis.mjs", { ...ortak, TEST_GUN: tur });
    esit(s.soruYok, { esles: 1, soruGizli: true }, "(10) " + tur + ": soru yok, kurulum engellenmez");
  }
}

// ---- Giriş (11)
{
  const ortak = { TEST_HTML: join(yag, "index.html"), TEST_JS: join(js, "giris.js") };
  const b = akisCalistir("yd22_giris_akis.mjs", { ...ortak, TEST_GIRIS: "iptal_param" });
  esit(b.ilk.yonlendirmeler, [], "(11) ?kullanici=1 + 401 CIHAZ_IPTAL: /kur'a atmaz, giriş formu açık");
  esit(b.giris.yonlendirmeler, ["/yaghane/ofis.html"], "(11) giriş → panel (ofis.html)");
  esit(b.giris.cihazIsareti, null, "(11) girişte eski cihaz işareti temizlenir");
  esit(b.giris.istekler, ["GET /api/yaghane/gun", "POST /api/yaghane/giris"], "(11) /gun tek, yönlendirmesiz; sonra giriş");
  const aktif = akisCalistir("yd22_giris_akis.mjs", { ...ortak, TEST_GIRIS: "aktif_param" });
  esit(aktif.ilk.yonlendirmeler, ["/yaghane/ofis.html?gorunum=yeni#kantar"], "(11) ?kullanici=1 + etkin tablet (200): giriş formu görülmeden bugünkü hedefe");
  const eski = akisCalistir("yd22_giris_akis.mjs", { ...ortak, TEST_GIRIS: "iptal_eski" });
  esit(eski.ilk, { yonlendirmeler: ["/kur/?iptal=1"], anahtarVar: false, cihazIsareti: null }, "(11) parametresiz: eski davranış, yerel anahtar silinir ve /kur/?iptal=1");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD22 kantar tableti düzeltmeleri (web)");
process.exit(bad ? 1 : 0);
