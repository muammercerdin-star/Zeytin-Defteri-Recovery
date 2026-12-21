// YD19 (Ç3) — Çevrimdışı para ve teslim (web):
// - Tahsilat (/cari), masraf (/kasa) ve tahsilatlı teslim cihaz kuyruğuna girer; kuyrukta düz tutar/isim yok.
// - /cari ve /kasa kaydı çakışırsa op_id DEĞİŞMEDEN yeniden gönderilir (şifreli veri op'a bağlı); "Bugünün kasasına
//   yaz" (bugune) gönderilen gövdeye cevrimdisi.bugune olarak eklenir. Teslimde dış op_id yenilenir.
// - Kuyruktaki cari/kasa satırları sunucu satırı biçiminde döner (bakiye ve çevrimdışı kasa görünümü için).
// - Saklı cari: 7 gün; başka fabrika ya da başka anahtar iziyle okunmaz; personel adı saklanmaz.
// - Kuyruktaki teslim listede sırayı "teslim edildi" gösterir; aynı sıra ikinci kez kuyruğa girmez.
// - Kaynak denetimleri: ters kayıt çevrimdışı yok (B-104), gün kapanışı kuyruk doluyken kapalı, sw listesinde dosya.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const js = join(root, "web/sira/yaghane/js");

const K = await import(pathToFileURL(join(js, "kuyruk.js")).href);
const CK = await import(pathToFileURL(join(js, "cevrimdisiKuyruk.js")).href);
const CP = await import(pathToFileURL(join(js, "cevrimdisiPara.js")).href);
const HK = await import(pathToFileURL(join(js, "hataKodlari.js")).href);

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
function sahteDepo() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    key: (i) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
    _harita: m,
  };
}
const depoMetni = (d) => JSON.stringify([...d._harita.entries()]);

const SAAT = 60 * 60 * 1000;
const T = Date.UTC(2026, 11, 22, 6, 0, 0);
const VERI = { gun: "2026-12-22", ben: { rol: "ofis" }, ayar: { anahtar_izi: "IZ_A" } };
const SIFRELI = (i) => "1." + ("SIFRELI" + i).padEnd(60, "Q");

// ===================================================================== 1) Kuyruğa giriş ve kuyruktaki satırlar
const d = sahteDepo();
const tahsilat = {
  op_id: "op-tah-1",
  uretici_id: 12,
  veri_sifreli: SIFRELI(1),
  tahsilat: true,
  kasa: { op_id: "op-tah-1-k", veri_sifreli: SIFRELI(2) },
};
const i1 = CP.paraKuyruga(d, VERI, { tur: "para", yol: "/api/yaghane/cari", govde: tahsilat, ozet: "Tahsilat · üretici no 12", zaman: T });
esit([i1.tur, i1.cevrimdisi, i1.op_sabit, i1.iz, i1.zaman], ["para", true, true, "IZ_A", T], "tahsilat kuyrukta: çevrimdışı, op sabit, anahtar izi, kayıt anı");
CP.paraKuyruga(d, VERI, { tur: "para", yol: "/api/yaghane/cari", govde: tahsilat, ozet: "Tahsilat · üretici no 12", zaman: T + 5 });
esit(CK.bekleyenSayisi(d), 1, "aynı op ikinci kez kuyruğa girmez");
const masraf = { op_id: "op-mas-1", kaynak: "MASRAF", veri_sifreli: SIFRELI(3) };
CP.paraKuyruga(d, VERI, { tur: "para", yol: "/api/yaghane/kasa", govde: masraf, ozet: "Masraf", zaman: T + 1000 });
const teslim = {
  op_id: "op-tes-1",
  uretici_id: 12,
  hareketler: [
    { op_id: "op-h-1", veri_sifreli: SIFRELI(4), tahsilat: false },
    { op_id: "op-h-2", veri_sifreli: SIFRELI(5), tahsilat: true },
  ],
  kasa: [{ op_id: "op-h-2-k", cari_op: "op-h-2", veri_sifreli: SIFRELI(6) }],
  uygulanan_kg_ucret: 5,
};
const i3 = CP.paraKuyruga(d, VERI, { tur: "teslim", id: 41, yol: "/api/yaghane/sira/41/teslim", govde: teslim, ozet: "Teslim · sıra 9 · kod 4821", zaman: T + 2000 });
esit(i3.op_sabit, false, "teslimde dış op sabit değil (tekSefer reddi saklar)");
esit(CP.bekleyenParaSayisi(d), 3, "üç para kaydı bekliyor");
check(CP.kuyruktaTeslimVar(d, 41) && CP.kuyruktaTeslimVar(d, "41") && !CP.kuyruktaTeslimVar(d, 42), "kuyrukta teslim var/yok");
const cari = CP.kuyruktakiCariSatirlari(d);
esit(
  cari.map((x) => [x.id, x.op_id, x.uretici_id, x.sira_id, x.zaman, x.bekliyor]),
  [
    ["yerel-op-tah-1", "op-tah-1", 12, null, T, true],
    ["yerel-op-h-1", "op-h-1", 12, 41, T + 2000, true],
    ["yerel-op-h-2", "op-h-2", 12, 41, T + 2000, true],
  ],
  "kuyruktaki cari satırları (tahsilat + teslimin iki satırı)"
);
const kasa = CP.kuyruktakiKasaSatirlari(d);
esit(
  kasa.map((x) => [x.op_id, x.kaynak, x.zaman]),
  [
    ["op-tah-1-k", "CARI", T],
    ["op-mas-1", "MASRAF", T + 1000],
    ["op-h-2-k", "CARI", T + 2000],
  ],
  "kuyruktaki kasa satırları (tahsilatın, masrafın ve teslimin)"
);
// Sıfır bilgi: kuyrukta düz tutar, isim, telefon yok.
const metin = depoMetni(d);
check(!/tutar|kurus|"ad"|telefon|plaka"|Ahmet/i.test(metin), "kuyrukta düz tutar / isim / telefon alanı yok");

// ===================================================================== 2) Gönderim: kayıt anı, GUN_KAPANDI, bugune, op sabit
{
  const giden = [];
  let simdi = T + 3 * SAAT;
  const cevaplar = [
    { status: 409, body: { hata: "GUN_KAPANDI", kod: "V-204", gun: "2026-12-21", mesaj: "2026-12-21 kasa günü kapatılmış." } },
    { status: 201, body: { hareket: { id: 501 } } },
    { status: 200, body: { id: 41, teslim: T + 2000 } },
  ];
  const k = CK.cihazKuyrugu(d);
  const s = await k.gonderHepsi(
    async (yol, govde) => {
      giden.push({ yol, govde });
      return cevaplar.shift();
    },
    { sunucuIzi: "IZ_A", simdi: () => simdi }
  );
  esit([s.gonderilen, s.cakisan, s.durdu], [3, 1, null], "üç kayıt gitti, biri çakıştı");
  esit(giden[0].govde.cevrimdisi, { gecen_ms: 3 * SAAT }, "tahsilat gecen_ms ile gitti (mutlak saat yok)");
  esit(giden[1].govde.cevrimdisi, { gecen_ms: 3 * SAAT - 1000 }, "masraf gecen_ms");
  esit(giden[2].yol, "/api/yaghane/sira/41/teslim", "teslim yolu");
  check(s.mesajlar.some((m) => /Uygulanmadı: Tahsilat/.test(typeof m === "string" ? m : m.metin || JSON.stringify(m))), "ret kâtibe mesaj olarak döner");
  const c = k.cakisanlar();
  esit([c.length, c[0].hata, c[0].islem.govde.op_id], [1, "GUN_KAPANDI", "op-tah-1"], "GUN_KAPANDI çakışan listesinde (sessizce düşmedi)");
  esit(HK.SUNUCU_HATA_ESLEME.GUN_KAPANDI, "V-204", "GUN_KAPANDI → V-204");
  // Bugünün kasasına yaz: op_id aynı kalır, gövdeye bugune eklenir, kayıt anı korunur.
  const yeni = k.cakisanYenidenGonder("op-tah-1", { bugune: true });
  esit(yeni, "op-tah-1", "op_sabit kayıt yeniden gönderilirken op_id değişmez");
  esit(k.cakisanlar().length, 0, "çakışan listesinden çıktı");
  const giden2 = [];
  await k.gonderHepsi(
    async (yol, govde) => {
      giden2.push(govde);
      return { status: 201, body: { hareket: { id: 502 } } };
    },
    { sunucuIzi: "IZ_A", simdi: () => simdi }
  );
  esit([giden2[0].op_id, giden2[0].cevrimdisi], ["op-tah-1", { gecen_ms: 3 * SAAT, bugune: true }], "bugune ile ve aynı op ile gitti; kayıt anı korundu");
  esit(CP.bekleyenParaSayisi(d), 0, "kuyruk boş");
}

// ===================================================================== 3) Teslim çakışması: başka cihaz teslim etti
{
  const d2 = sahteDepo();
  CP.paraKuyruga(d2, VERI, { tur: "teslim", id: 41, yol: "/api/yaghane/sira/41/teslim", govde: { ...teslim }, ozet: "Teslim · sıra 9 · kod 4821", zaman: T });
  const k = CK.cihazKuyrugu(d2);
  const s = await k.gonderHepsi(async () => ({ status: 409, body: { hata: "DURUM_DEGISTI", mesaj: "Sıra durumu değişmiş." } }), { sunucuIzi: "IZ_A", simdi: () => T + SAAT });
  esit([s.cakisan, k.cakisanlar()[0].hata], [1, "DURUM_DEGISTI"], "çift teslim çakışan listesine düştü");
  const yeniOp = k.cakisanYenidenGonder("op-tes-1");
  check(yeniOp && yeniOp !== "op-tes-1", "teslim yeniden gönderilirken dış op yenilenir");
  esit(k.liste()[0].govde.hareketler.map((h) => h.op_id), ["op-h-1", "op-h-2"], "teslimin cari op'ları aynı kalır (şifreli veri bağlı)");
  check(k.cakisanSil(yeniOp) === false && k.liste().length === 1, "kuyruktaki kayıt çakışan silme ile silinmez");
}

// ===================================================================== 4) Yerel görünüm: kuyruktaki teslim
{
  const d3 = sahteDepo();
  const govde = { sira: [{ id: 41, sira_no: 9, durum: "bitti", yag_kg: 180, teslim: null, konum: 1 }, { id: 42, sira_no: 10, durum: "sirada", konum: 2 }] };
  check(CK.kuyrukOrtusu(govde, d3) === govde, "kuyruk boşken liste aynı nesne (internet varken akış değişmez)");
  CP.paraKuyruga(d3, VERI, { tur: "teslim", id: 41, yol: "/api/yaghane/sira/41/teslim", govde: { ...teslim, op_id: "op-tes-9" }, ozet: "Teslim", zaman: T });
  const o = CK.kuyrukOrtusu(govde, d3, T + 10);
  const s41 = o.sira.find((x) => x.id === 41);
  check(s41.teslim && s41.bekliyor === true, "kuyruktaki teslim listede teslim edildi ve 'bekliyor' görünür");
}

// ===================================================================== 5) Saklı cari
{
  const d4 = sahteDepo();
  const ureticiler = [{ id: 12, op_id: "op-u-12", olusturma: T - SAAT, veri_sifreli: SIFRELI(7), ad: "SIZMAMALI" }];
  const hareketler = [{ id: 900, uretici_id: 12, sira_id: 41, zaman: T - SAAT, ters_id: null, silindi: 0, op_id: "op-c-900", veri_sifreli: SIFRELI(8), kullanici_adi: "ortahan.katip" }];
  check(CP.cariSakla(d4, { kisaAd: "ortahan", iz: "IZ_A", ureticiler, hareketler }, T), "cari saklandı");
  const ham = d4.getItem(CP.CARI_SAKLI_ANAHTARI);
  check(!/SIZMAMALI|ortahan\.katip|kullanici_adi/.test(ham), "saklı caride düz ad ve personel adı yok");
  const o = CP.cariOku(d4, { kisaAd: "ortahan", iz: "IZ_A" }, T + 6 * 24 * SAAT);
  esit([o && o.zaman, o && o.ureticiler.length, o && o.hareketler[0].op_id], [T, 1, "op-c-900"], "6 gün sonra okunur");
  esit(CP.cariOku(d4, { kisaAd: "ikinci", iz: "IZ_A" }, T), null, "başka fabrika okuyamaz");
  esit(CP.cariOku(d4, { kisaAd: "ortahan", iz: "IZ_B" }, T), null, "anahtar değiştiyse okunmaz");
  check(d4.getItem(CP.CARI_SAKLI_ANAHTARI) !== null, "başka anahtar izi saklı kaydı silmez");
  esit(CP.cariOku(d4, { kisaAd: "ortahan", iz: "IZ_A" }, T + 7 * 24 * SAAT + 1), null, "7 günden eski okunmaz");
  esit(d4.getItem(CP.CARI_SAKLI_ANAHTARI), null, "7 günden eski silinir");
  CP.cariSakla(d4, { kisaAd: "ortahan", iz: "IZ_A", ureticiler, hareketler }, T + SAAT);
  esit(CP.cariOku(d4, { kisaAd: "ortahan", iz: "IZ_A" }, T), null, "gelecekten (saat geri alınmış) kayıt okunmaz");
  const dolu = { ...sahteDepo(), setItem() {
    throw new Error("QuotaExceededError");
  }, removeItem() {} };
  check(CP.cariSakla(dolu, { kisaAd: "ortahan", iz: "IZ_A", ureticiler, hareketler }, T) === false, "yer yetmezse false (fırlatmaz)");
  esit(CP.itibarenMetni(new Date(2026, 11, 22, 8, 12).getTime()), "08:12 itibarıyla", "bakiye saati metni");
}

// ===================================================================== 6) Kaynak denetimleri
{
  const kasa = readFileSync(join(js, "kasa.js"), "utf8");
  const defter = readFileSync(join(js, "kasaDefteri.js"), "utf8");
  const ofis = readFileSync(join(js, "ofis.js"), "utf8");
  const sw = readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8");
  check(/if \(ek && ek\.ters_id\) \{\s*return \{ hata: "Düzeltme internet varken yapılır/.test(kasa), "ters kayıt çevrimdışı yok (B-104)");
  check(/paraKuyruga\(dp\(\), k\.veri, \{ tur: "para", yol: "\/api\/yaghane\/cari"/.test(kasa), "tahsilat cihaz kuyruğuna girer");
  check(!/ozet:[^\n]*ureticiAdi\(/.test(kasa), "kuyruk özetinde üretici adı yok");
  check(/tur: "teslim", id: s\.id/.test(kasa) && /kuyruktaTeslimVar\(dp\(\), s\.id\)/.test(kasa), "teslim kuyruğa girer, aynı sıra iki kez girmez");
  check(/cariSakla\(dp\(\)/.test(kasa) && /sakliCariYukle\(\)/.test(kasa), "cari saklanır ve çevrimdışı saklı veriden açılır");
  check(/gunKapanisEngeli\(\)/.test(defter) && /kapat\.disabled = true/.test(defter), "kuyruk doluyken gün kapanmaz");
  check(/const kuyrukEngeli = gunKapanisEngeli\(\);\s*if \(kuyrukEngeli\) \{\s*mesaj\(/.test(defter), "gunuKapat de engeller");
  check(/kaynak === "MASRAF" && yol === "\/api\/yaghane\/kasa"/.test(defter), "yalnız masraf kuyruğa girer (düzelt/iptal/açılış girmez)");
  check(/Gün sonu kapanışı, kasa sayımı, dünden kalan para, düzeltme ve iptal internet varken yapılır\. \(B-104\)/.test(defter), "çevrimdışı kasa kartı B-104 metni");
  check(/x\.islem\.tur === "para" \|\| x\.islem\.tur === "teslim"/.test(ofis), "para gidince cari ve kasa yeniden okunur");
  check(sw.includes('"/yaghane/js/cevrimdisiPara.js"'), "sw listesinde cevrimdisiPara.js");
}

if (bad) {
  console.log("FAIL " + (n - bad) + "/" + n + " YD19 çevrimdışı para (web)");
  process.exit(1);
}
console.log("PASS " + n + "/" + n + " YD19 çevrimdışı para (web)");
