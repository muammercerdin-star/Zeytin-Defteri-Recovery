// Yağhane sırası web tarafı: fabrika anahtarı (şifreleme), telefon (sunucuya gitmez), çevrimdışı kuyruk,
// yeni müşteri gövdesi ve sayfaların statik denetimi. Tarayıcıdaki kodun aynısı Node'da çalışır.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira");
const js = join(web, "yaghane/js");
const A = await import(join(js, "anahtar.js"));
const Tel = await import(join(js, "telefon.js"));
const K = await import(join(js, "kuyruk.js"));
const M = await import(join(js, "musteri.js"));
globalThis.document = globalThis.document || undefined;
const F = await import(join(js, "fis.js"));
const R = await import(join(js, "rapor.js"));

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
  check(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

class Depo {
  constructor() {
    this.m = new Map();
  }
  get length() {
    return this.m.size;
  }
  key(i) {
    return [...this.m.keys()][i] || null;
  }
  getItem(k) {
    return this.m.has(k) ? this.m.get(k) : null;
  }
  setItem(k, v) {
    this.m.set(k, String(v));
  }
  removeItem(k) {
    this.m.delete(k);
  }
}

// ---------------------------------------------------------------- fabrika anahtarı
const SUNUCU_AD_DESENI = /^1\.[A-Za-z0-9_-]{24,150}$/;
{
  const sir = A.yeniSir();
  const parola = A.parolaYaz(sir);
  check(/^([0-9A-Z]{4}-){8}[0-9A-Z]$/.test(parola), "parola 8 × 4 harf + denetim harfi: " + parola);
  esit([...A.parolaOku(parola)], [...sir], "parola geri okunur");
  const kucuk = parola.toLowerCase().replaceAll("-", " ").replaceAll("0", "o");
  esit([...(A.parolaOku(kucuk) || [])], [...sir], "küçük harf, boşluk ve O/0 karışıklığı düzeltilir");
  let yakalanan = 0;
  let deneme = 0;
  const temiz = parola.replaceAll("-", "");
  const alfabe = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  for (let i = 0; i < 32; i++) {
    for (const c of alfabe) {
      if (c === temiz[i]) {
        continue;
      }
      deneme++;
      if (A.parolaOku(temiz.slice(0, i) + c + temiz.slice(i + 1)) === null) {
        yakalanan++;
      }
    }
  }
  esit(yakalanan, deneme, "tek harflik her yazım hatası yakalanır");
  esit(A.parolaOku("ABCD"), null, "kısa parola");
  esit(A.parolaOku(null), null, "boş parola");
  const iz1 = await A.iz(sir, "ornekyaghane");
  check(/^[A-Za-z0-9_-]{11}$/.test(iz1), "iz 11 karakter (sunucu deseni)");
  esit(await A.iz(sir, "ornekyaghane"), iz1, "iz sabit");
  check((await A.iz(sir, "ikinci")) !== iz1, "iz fabrikaya bağlı");
  check((await A.iz(A.yeniSir(), "ornekyaghane")) !== iz1, "başka anahtarın izi farklı");
  const anahtar = await A.adAnahtari(sir, "ornekyaghane");
  const s1 = await A.adSifrele(anahtar, "ornekyaghane", "Örnek Üretici");
  check(SUNUCU_AD_DESENI.test(s1), "şifreli ad sunucunun kabul ettiği biçimde");
  check(!s1.includes("rnek") && !s1.includes("retici"), "şifreli metinde ad okunmaz");
  esit(await A.adCoz(anahtar, "ornekyaghane", s1), "Örnek Üretici", "ad çözülür");
  check((await A.adSifrele(anahtar, "ornekyaghane", "Örnek Üretici")) !== s1, "aynı ad her seferinde farklı şifrelenir");
  const baskaAnahtar = await A.adAnahtari(A.yeniSir(), "ornekyaghane");
  esit(await A.adCoz(baskaAnahtar, "ornekyaghane", s1), null, "yanlış anahtarla çözülmez");
  const baskaFabrika = await A.adAnahtari(sir, "ikinci");
  esit(await A.adCoz(baskaFabrika, "ikinci", s1), null, "başka fabrikada çözülmez");
  const bozuk = s1.slice(0, -3) + (s1.endsWith("A") ? "BBB" : "AAA");
  esit(await A.adCoz(anahtar, "ornekyaghane", bozuk), null, "değiştirilmiş metin reddedilir");
  esit(await A.adCoz(anahtar, "ornekyaghane", "Örnek Üretici"), null, "şifresiz metin ad sayılmaz");
  check(SUNUCU_AD_DESENI.test(await A.adSifrele(anahtar, "ornekyaghane", "A")), "tek harfli ad da sunucu biçiminde");
  const uzun = await A.adSifrele(anahtar, "ornekyaghane", "Şükrü Çağlar Öztürkoğlu İğneciğüşöçŞĞÜ ".repeat(4) + "😀😀😀");
  check(SUNUCU_AD_DESENI.test(uzun), "en uzun ad da sunucu sınırında (80 bayta kesilir)");
  esit(await A.adSifrele(anahtar, "ornekyaghane", "   "), null, "boş ad gönderilmez");
  esit(A.kisalt("Ayşe Demir"), "Ayşe D.", "TV kısaltması");
  esit(A.kisalt("ayşe ilkay  işçi"), "ayşe İ.", "Türkçe büyük harf");
  esit(A.kisalt("Mehmet"), "Mehmet", "tek kelime");
}

// ---------------------------------------------------------------- telefon
{
  esit(Tel.telefonDuzelt("0532 111 22 33"), "905321112233", "0'lı numara");
  esit(Tel.telefonDuzelt("+90 (532) 111-22-33"), "905321112233", "+90'lı numara");
  esit(Tel.telefonDuzelt("5321112233"), "905321112233", "çıplak numara");
  esit(Tel.telefonDuzelt("0212 111 22 33"), null, "sabit hat (WhatsApp için cep gerekir)");
  esit(Tel.telefonDuzelt("123"), null, "kısa");
  esit(Tel.sonIki("905321112233"), "33", "son iki hane");
  const mesaj = Tel.sirraMesaji("[FABRİKA ADI]", 7, "4827", "https://sira.zeytindefteri.tr/" + "A".repeat(22));
  check(mesaj.includes("Sıranız 7") && mesaj.includes("4827") && mesaj.includes("https://sira.zeytindefteri.tr/"), "mesaj: sıra, kod, link");
  check(!/Ayşe|Üretici/.test(mesaj), "mesajda isim yok");
  check(Tel.whatsappLinki("905321112233", mesaj).startsWith("https://wa.me/905321112233?text="), "WhatsApp linki");
  check(Tel.smsLinki("905321112233", mesaj).startsWith("sms:+905321112233?&body="), "SMS linki (Android + iPhone)");
  check(Tel.sirraMesaji("F", null, "1234", "L").includes("Sıra kodunuz 1234"), "sıra no yokken (çevrimdışı) yalnız kod");
  const tartimli = Tel.sirraMesaji("F", 15, "9224", "L", { kasa: 70, kg: 1500 });
  check(tartimli.includes("Zeytininiz tartıldı: 1.500 kg (70 kasa).") && tartimli.includes("Sıranız 15"), "mesajda tartım: " + tartimli);
  check(!Tel.sirraMesaji("F", 15, "9224", "L").includes("tartıldı"), "tartım yoksa mesajda yok");
  esit(Tel.tartimMetni({ kasa: 0, kg: 600 }), "Zeytininiz tartıldı: 600 kg. ", "kasasız tartım");
  esit(Tel.tartimMetni({ kasa: 5, kg: 0 }), "", "kg yoksa tartım metni yok");
  const havSrc2 = readFileSync(join(js, "havuzcu.js"), "utf8");
  check(/kap: son\.kap, kasa: son\.kasa, kg: son\.kg/.test(havSrc2) && /\{ kap: kayit\.kap, kasa: kayit\.kasa, kg: kayit\.kg \}/.test(havSrc2), "havuzcu WhatsApp mesajına tartımı (kapla) koyar");
  esit(Tel.tartimMetni({ kap: "cuval", kasa: 12, kg: 600 }), "Zeytininiz tartıldı: 600 kg (12 çuval). ", "çuvallı tartım");
  esit(Tel.tartimMetni({ kap: "dokme", kasa: 0, kg: 2400 }), "Zeytininiz tartıldı: 2.400 kg (dökme). ", "dökme tartım");
  const depo = new Depo();
  depo.setItem("zs_tel_2026-11-21", JSON.stringify({ 1111: { tel: "905001112233" } }));
  depo.setItem("zs_kuyruk", "[]");
  const defter = new Tel.TelefonDefteri(depo, "2026-11-22");
  esit(defter.temizle(), 1, "dünün telefonları gün başında silinir");
  esit(depo.getItem("zs_tel_2026-11-21"), null, "dünkü defter yok");
  check(depo.getItem("zs_kuyruk") !== null, "başka kayıtlara dokunulmaz");
  defter.kaydet("4827", { tel: "905321112233", link: "L" });
  esit(defter.al("4827").tel, "905321112233", "tekrar gönder için numara bugün durur");
  esit(defter.al("0000"), null, "bilinmeyen kod");
}

// ---------------------------------------------------------------- yeni müşteri gövdesi (sunucuya ne gider)
{
  const sir = A.yeniSir();
  const anahtar = await A.adAnahtari(sir, "ornekyaghane");
  const r = await M.yeniMusteriGovdesi({ ad: "Örnek Üretici", telefon: "0532 111 22 33", kasa: "6", kg: "390,5" }, anahtar, "ornekyaghane", "op-12345678", null);
  check(!r.hata, "geçerli form");
  check(Object.keys(r.govde).every((k) => M.IZINLI_ALANLAR.includes(k)), "gövdede yalnız izinli alanlar: " + Object.keys(r.govde));
  const metin = JSON.stringify(r.govde);
  check(!metin.includes("532") && !metin.includes("1112233") && !metin.includes("Örnek"), "telefon ve ad düz gitmez");
  esit(r.govde.son2, "33", "yalnız son iki hane");
  esit(r.govde.kg, 390.5, "virgüllü kilo");
  esit(r.tel, "905321112233", "numara yalnız tarayıcıda kalır");
  esit(await A.adCoz(anahtar, "ornekyaghane", r.govde.ad_sifreli), "Örnek Üretici", "ad şifreli");
  const anahtarsiz = await M.yeniMusteriGovdesi({ ad: "Örnek", kasa: "6", kg: "390" }, null, "ornekyaghane", "op-12345678", null);
  check(Boolean(anahtarsiz.hata), "anahtar yoksa isim gönderilmez (hata söylenir)");
  const isimsiz = await M.yeniMusteriGovdesi({ kasa: "6", kg: "390" }, null, "ornekyaghane", "op-12345678", { kod: "4827", token: "T".repeat(22), link: "x" });
  check(!isimsiz.hata && !("ad_sifreli" in isimsiz.govde) && !("son2" in isimsiz.govde), "isimsiz ve telefonsuz da olur");
  esit(isimsiz.govde.yedek, { kod: "4827", token: "T".repeat(22) }, "çevrimdışı yedek kod gövdede");
  check(Boolean((await M.yeniMusteriGovdesi({ kasa: "x", kg: "390" }, null, "a", "op", null)).hata), "kasa sayı olmalı");
  check(Boolean((await M.yeniMusteriGovdesi({ kasa: "1", kg: "0" }, null, "a", "op", null)).hata), "kilo gerekli");
  check(Boolean((await M.yeniMusteriGovdesi({ kasa: "1", kg: "5", telefon: "123" }, null, "a", "op", null)).hata), "hatalı telefon söylenir");
}

// ---------------------------------------------------------------- çevrimdışı kuyruk
{
  const depo = new Depo();
  const q = new K.Kuyruk(depo);
  const id1 = q.ekle({ tur: "baslat", id: 5, yol: "/api/yaghane/sira/5/baslat", govde: {}, ozet: "Başlat · kod 4825" });
  q.ekle({ tur: "tasi", id: 6, yol: "/api/yaghane/sira/6/tasi", govde: { yon: "yukari" }, ozet: "↑ kod 4826" });
  q.ekle({ tur: "bitti", id: 4, yol: "/api/yaghane/sira/4/bitti", govde: { yag_kg: 100 }, ozet: "Bitti · kod 4824" });
  check(/^[A-Za-z0-9_-]{22}$/.test(id1), "işlem kimliği sunucu desenine uyar");
  esit(q.sayi(), 3, "3 işlem bekliyor");
  const gorulen = [];
  const agYok = await q.gonderHepsi(async (yol, govde) => {
    gorulen.push(govde.op_id);
    throw new TypeError("Failed to fetch");
  });
  esit(agYok.durdu, "ag", "internet yok: durur");
  esit(q.sayi(), 3, "işlemler kaybolmaz");
  const cevaplar = [
    { status: 200, body: {} },
    { status: 409, body: { hata: "CAKISMA", mesaj: "Bu müşteri şu an işleniyor; işlem uygulanmadı." } },
    { status: 200, body: {} },
  ];
  const sirali = [];
  const sonuc = await q.gonderHepsi(async (yol, govde) => {
    sirali.push(yol);
    if (sirali.length === 1) {
      esit(govde.op_id, gorulen[0], "yeniden denemede aynı işlem kimliği (sunucu iki kez uygulamaz)");
    }
    return cevaplar.shift();
  });
  esit(sirali, ["/api/yaghane/sira/5/baslat", "/api/yaghane/sira/6/tasi", "/api/yaghane/sira/4/bitti"], "sırayla gönderilir");
  esit(q.sayi(), 0, "kuyruk boşaldı");
  esit(sonuc.gonderilen, 3, "3 gönderildi");
  esit(sonuc.mesajlar.length, 1, "çakışma söylenir");
  check(sonuc.mesajlar[0].includes("↑ kod 4826") && sonuc.mesajlar[0].includes("işleniyor"), "hangi işlemin neden uygulanmadığı: " + sonuc.mesajlar[0]);
  q.ekle({ tur: "baslat", id: 1, yol: "/a", govde: {}, ozet: "x" });
  esit((await q.gonderHepsi(async () => ({ status: 401, body: {} }))).durdu, "oturum", "oturum kapanınca durur");
  esit(q.sayi(), 1, "oturum yokken işlem silinmez");
  esit((await q.gonderHepsi(async () => ({ status: 503, body: null }))).durdu, "sunucu", "sunucu hatasında durur");
  esit((await q.gonderHepsi(async () => ({ status: 429, body: null }))).durdu, "sunucu", "kota/sınırda durur");
  esit(q.sayi(), 1, "işlem bekler");
  q.ekle({ tur: "yeni", id: null, yol: "/api/yaghane/sira", govde: { kasa: 1, kg: 5 }, ozet: "Yeni müşteri 1 kasa" });
  const degisti = await q.gonderHepsi(async (yol) => (yol === "/a" ? { status: 200, body: {} } : { status: 201, body: { kod: "9999", kod_degisti: true } }));
  check(degisti.mesajlar.some((m) => m.includes("9999")), "çevrimdışı yedek kod değiştiyse yeni kod söylenir");
  depo.setItem("zs_kuyruk", "bozuk");
  esit(q.liste(), [], "bozuk depo kuyruğu çökertmez");
}

// ---------------------------------------------------------------- ekranda hemen görünme
{
  const sira = [
    { id: 4, durum: "isleniyor", konum: 1, kod: "4824", kg: 620, kasa: 9 },
    { id: 5, durum: "sirada", konum: 2, kod: "4825", kg: 480, kasa: 7 },
    { id: 6, durum: "sirada", konum: 3, kod: "4826", kg: 1150, kasa: 16 },
  ];
  const l = K.yerelGorunum(
    sira,
    [
      { tur: "bitti", id: 4, govde: { yag_kg: 100 } },
      { tur: "tasi", id: 6, govde: { yon: "yukari" } },
      { tur: "baslat", id: 6, govde: {} },
      { tur: "yeni", id: null, govde: { op_id: "o1", kasa: 2, kg: 50, yedek: { kod: "7777", token: "t" } } },
    ],
    1000
  );
  esit(l.map((s) => s.durum + ":" + s.kod), ["isleniyor:4826", "sirada:4825", "sirada:7777", "bitti:4824"], "bekleyen işlemler ekranda");
  check(l.find((s) => s.kod === "7777").gecici === true, "çevrimdışı eklenen geçici görünür");
  check(l.find((s) => s.kod === "4824").bekliyor === true, "gönderilmeyen işaretli");
  esit(sira[0].durum, "isleniyor", "sunucu listesi değişmez");
}

// ---------------------------------------------------------------- tek dokunuş Bitti, yağ sonradan
{
  const sira = [
    { id: 4, durum: "isleniyor", konum: 1, kod: "4824", kg: 620, kasa: 9 },
    { id: 7, durum: "bitti", konum: 0, kod: "4827", kg: 300, kasa: 5, yag_kg: null },
  ];
  const l = K.yerelGorunum(
    sira,
    [
      { tur: "bitti", id: 4, govde: {} },
      { tur: "yag", id: 7, govde: { yag_kg: 48.5 } },
      { tur: "yag", id: 4, govde: { yag_kg: 90 } },
    ],
    1000
  );
  const s4 = l.find((s) => s.id === 4);
  check(s4.durum === "bitti" && s4.yag_kg === 90, "yağsız Bitti sonrası çevrimdışı yazılan yağ ekranda: " + JSON.stringify(s4));
  esit(l.find((s) => s.id === 7).yag_kg, 48.5, "biten satıra sonradan yağ");
  const l2 = K.yerelGorunum([{ id: 5, durum: "sirada", konum: 1, kod: "4825", kg: 480, kasa: 7 }], [{ tur: "yag", id: 5, govde: { yag_kg: 10 } }], 1000);
  check(!l2[0].yag_kg, "sıradakine yağ yazılmaz");
  const l3 = K.yerelGorunum([{ id: 4, durum: "isleniyor", konum: 1, kod: "4824", kg: 620, kasa: 9 }], [{ tur: "bitti", id: 4, govde: {} }], 1000);
  esit(l3[0].yag_kg, null, "yağsız Bitti: yağ boş");
  // geri al (çevrimdışı da ekranda hemen görünür; beklenen durum tutmazsa uygulanmaz)
  const g = K.yerelGorunum(
    [
      { id: 1, durum: "bitti", konum: 1, kod: "1111", kg: 500, kasa: 20, baslama: 100, bitis: 900, yag_kg: 80 },
      { id: 2, durum: "iptal", konum: 2, kod: "2222", kg: 300, kasa: 12, baslama: null, bitis: 900 },
      { id: 3, durum: "isleniyor", konum: 3, kod: "3333", kg: 400, kasa: 16, baslama: 800 },
      { id: 6, durum: "iptal", konum: 6, kod: "6666", kg: 200, kasa: 8, baslama: 700, bitis: 900 },
      { id: 8, durum: "bitti", konum: 8, kod: "8888", kg: 200, kasa: 8, baslama: 700, bitis: 900 },
    ],
    [
      { tur: "geri", id: 1, govde: { beklenen: "bitti" } },
      { tur: "geri", id: 2, govde: { beklenen: "iptal" } },
      { tur: "geri", id: 3, govde: { beklenen: "isleniyor" } },
      { tur: "geri", id: 6, govde: { beklenen: "iptal" } },
      { tur: "geri", id: 8, govde: { beklenen: "isleniyor" } },
    ],
    1000
  );
  const gb = (id) => g.find((x) => x.id === id);
  check(gb(1).durum === "isleniyor" && gb(1).yag_kg === null && gb(1).bitis === null, "geri: bitti → işleniyor, yağ silinir");
  esit(gb(2).durum, "sirada", "geri: başlamamış iptal → sırada");
  check(gb(3).durum === "sirada" && gb(3).baslama === null, "geri: yanlış başlat → sırada");
  esit(gb(6).durum, "isleniyor", "geri: başlamış iptal → işleniyor");
  esit(gb(8).durum, "bitti", "geri: beklenen tutmazsa yerelde de uygulanmaz");
  const hv = readFileSync(join(js, "havuzcu.js"), "utf8");
  check(!hv.includes("Bitti · yağı yaz"), "havuzcu Bitti tek dokunuş (yağ formu açmaz)");
  check(hv.includes('"/yag"'), "havuzcu sonradan yağ yazar");
  const of = readFileSync(join(js, "ofis.js"), "utf8");
  check(of.includes('yol + "bitti", kontrol') && of.includes("baslama: s.baslama, kg: s.kg"), "ofis Bitti tek dokunuş");
  // "Yağ yaz" düğmesi formu açabilmeli: düğmeyle çizim zorlanır, otomatik yenileme yalnız yağ kutusu odaktayken durur.
  check(/durum\.acik = s\.id;\s+ciz\(true\);/.test(of), "ofis Yağ yaz formu zorla çizer");
  check(/durum\.acik = null;\s+ciz\(true\);/.test(of), "ofis Vazgeç zorla çizer");
  // Çıkan yağ litre: panel, havuzcu, kayıtlar ve çiftçi sayfası "lt"/"litre" yazar, yağ için "kg" yazmaz.
  {
    const O = await import(join(js, "ortak.js"));
    esit(O.litre(150), "150 lt", "litre biçimi");
    esit(O.litre(92.46), "92,5 lt", "litre ondalık");
    esit(O.randiman(800, 150), "5,3", "randıman kg/lt");
    const hv = readFileSync(join(js, "havuzcu.js"), "utf8");
    const rp = readFileSync(join(js, "rapor.js"), "utf8");
    const cf = readFileSync(join(web, "js/ciftci.js"), "utf8");
    check(of.includes('placeholder = "yağ " + birimAdi') && hv.includes('placeholder = "yağ " + birimAdi'), "yağ kutusu fabrikanın birimini ister");
    check(!of.includes("kg(s.yag_kg)") && !hv.includes("kg(s.yag_kg)"), "panelde yağ kg yazılmaz");
    check(rp.includes('"Çıkan yağ lt"') && rp.includes("litre(t.yag_kg)"), "kayıtlarda yağ litre");
    check(cf.includes('" litre"') && cf.includes('" yağ çıktı."'), "çiftçi sayfasında litre");
  }
  // Paket 1: takılı "İşleniyor", geri alma süresi, olağan dışı değer uyarıları
  {
    const O = await import(join(js, "ortak.js"));
    const DK = 60 * 1000;
    const t0 = 10 * 60 * DK;
    const isl = (kgDeger, dk) => ({ durum: "isleniyor", kg: kgDeger, baslama: t0 - dk * DK });
    esit(O.takiliDakika(isl(500, 60), 5000, t0), 0, "1 saatlik işlem takılı sayılmaz (malaksör)");
    esit(O.takiliDakika(isl(500, 95), 5000, t0), 95, "95 dk'dır işleniyor: takılı");
    esit(O.takiliDakika(isl(3000, 95), 1200, t0), 0, "büyük parti: beklenen 150 dk, 95 dk takılı değil");
    esit(O.takiliDakika(isl(3000, 181), 1200, t0), 181, "büyük parti beklenen + 30 dk aşınca takılı");
    esit(O.takiliDakika({ durum: "sirada", kg: 500 }, 5000, t0), 0, "sıradaki takılı olmaz");
    esit(O.takiliDakika({ durum: "isleniyor", kg: 500, baslama: null }, 5000, t0), 0, "başlama yoksa takılı denmez");
    check(O.geriAlinabilir({ durum: "bitti", bitis: t0 - 29 * DK }, t0), "29 dk önceki Bitti geri alınır");
    check(!O.geriAlinabilir({ durum: "bitti", bitis: t0 - 31 * DK }, t0), "31 dk önceki Bitti geri alınmaz");
    check(O.geriAlinabilir({ durum: "isleniyor", baslama: t0 - 5 * DK }, t0), "yanlış başlat geri alınır");
    check(O.geriAlinabilir({ durum: "iptal", bitis: t0 - 5 * DK }, t0), "iptal geri alınır");
    check(!O.geriAlinabilir({ durum: "sirada" }, t0), "sıradakinin geri alınacak işlemi yok");
    check(!O.geriAlinabilir({ durum: "bitti", bitis: t0, gecici: true }, t0), "gönderilmemiş satır geri alınmaz");
    esit(O.geriAlMetni({ durum: "isleniyor" }), "Başlatmayı geri al", "geri al metni");
    check(O.kasaUyarisi(40, 75).includes("1,9 kg"), "40 kasa · 75 kg uyarı verir");
    esit(O.kasaUyarisi(80, 800), "", "80 kasa · 800 kg olağan");
    check(O.kasaUyarisi(2, 200) !== "", "kasa başı 100 kg uyarı verir");
    esit(O.kasaUyarisi(10, 450), "", "kasa başı 45 kg (çuval/sandık) olağan");
    esit(O.kasaUyarisi(16, 1150), "", "kasa başı 72 kg olağan");
    check(O.kasaUyarisi(10, 45) !== "", "10 kasa · 45 kg uyarı verir");
    esit(O.kasaUyarisi(0, 600), "", "kasa yazılmadıysa uyarı yok");
    // YD24: fazla sıfır (dökmede de)
    esit(O.kasaUyarisi(0, 80000, "dokme"), "80.000 kg yazdın; bir sıfır fazla olabilir.", "dökme 80.000 kg sorulur");
    esit(O.kasaUyarisi(0, 10000, "dokme"), "", "dökme 10.000 kg olağan");
    check(O.kasaUyarisi(300, 21000).includes("21.000 kg yazdın"), "kasalı 21.000 kg sorulur");
    esit(O.kasaUyarisi(300, 20000), "", "300 kasa · 20.000 kg olağan");
    check(O.yagUyarisi(800, 750).includes("1,1 kg"), "800 kg'a 750 lt uyarı verir");
    esit(O.yagUyarisi(800, 150), "", "800 kg'a 150 lt olağan");
    check(O.yagUyarisi(800, 50) !== "", "800 kg'a 50 lt (16 kg/lt) uyarı verir");
    const h = {};
    check(!O.onaylandiMi(h, "a", "40|75"), "ilk basışta sorar");
    check(O.onaylandiMi(h, "a", "40|75"), "aynı değerle ikinci basış geçer");
    check(!O.onaylandiMi(h, "a", "40|75"), "onay bir kez kullanılır");
    check(!O.onaylandiMi(h, "a", "40|80") && !O.onaylandiMi(h, "a", "40|85"), "değer değişince yeniden sorar");
    const hv2 = readFileSync(join(js, "havuzcu.js"), "utf8");
    const ofHtml = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
    const hvHtml = readFileSync(join(web, "yaghane/havuzcu.html"), "utf8");
    check(of.includes('yol + "geri"') && hv2.includes('"/geri"'), "ofis ve havuzcu geri al gönderir");
    check(of.includes("kasaUyarisi(") && hv2.includes("kasaUyarisi("), "yeni müşteride kasa/kilo uyarısı");
    check(of.includes("yagUyarisi(") && hv2.includes("yagUyarisi("), "yağ yazarken randıman uyarısı");
    check(of.includes("takiliDakika(") && hv2.includes("takiliDakika(") && ofHtml.includes('id="takili-uyari"'), "takılı işleniyor uyarısı");
    check(!ofHtml.includes("yalnız kendi sırasını") && !hvHtml.includes("yalnız kendi sırasını"), "eski gizlilik cümlesi kalmadı");
    check(ofHtml.includes("maskeli adla") && hvHtml.includes("maskeli adla"), "gizlilik metni maskeli listeyi söyler");
  }
  // Paket 3: kodla arama
  {
    const O = await import(join(js, "ortak.js"));
    const s1 = { kod: "9224", sira_no: 15 };
    check(O.aramaEslesir(s1, "Ahmet Mert", ""), "boş arama hepsini gösterir");
    check(O.aramaEslesir(s1, "Ahmet Mert", "92"), "kodun başıyla bulunur");
    check(!O.aramaEslesir(s1, "Ahmet Mert", "24"), "kodun ortası eşleşmez (yanlış satır çıkmasın)");
    check(O.aramaEslesir(s1, "Ahmet Mert", "15"), "sıra no ile bulunur");
    check(O.aramaEslesir(s1, "Ahmet Mert", "mert"), "isimle bulunur");
    check(O.aramaEslesir({ kod: "1", sira_no: 1 }, "İsmail Işık", "ismail ışık"), "Türkçe büyük/küçük harf (İ/ı)");
    check(!O.aramaEslesir(s1, "", "ahmet"), "isim çözülmediyse isimle eşleşmez");
    const ofHtml = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
    check(ofHtml.includes('id="ara"') && of.includes("aramaEslesir(s, adMap.get(s.id), durum.ara, kantarPlakasi(s))"), "ofiste arama kutusu iki tabloyu süzer");
  }
  // Paket 3: kayıt düzeltme gövdesi
  {
    const M = await import(join(js, "musteri.js"));
    const A = await import(join(js, "anahtar.js"));
    const sir = A.yeniSir();
    const anahtar = await A.adAnahtari(sir, "ornekyaghane");
    const liste = await A.listeAnahtariHam(sir, "ornekyaghane");
    const g1 = await M.duzeltGovdesi({ ad: "Ali Veli", kasa: "8", kg: "500,5" }, "Ali Veli", anahtar, "ornekyaghane", "op-12345678", liste);
    esit(g1.govde, { op_id: "op-12345678", kap: "kasa", kasa: 8, kg: 500.5 }, "isim aynıysa yalnız tartım gider");
    const g2 = await M.duzeltGovdesi({ ad: "Ali Yeni", kasa: "8", kg: "500" }, "Ali Veli", anahtar, "ornekyaghane", "op-12345678", liste);
    check(g2.govde.ad_degisti === true && g2.govde.ad_sifreli && g2.govde.ad_maske, "isim değişince şifreli isim ve maske gider");
    esit(await A.adCoz(anahtar, "ornekyaghane", g2.govde.ad_sifreli), "Ali Yeni", "yeni isim çözülür");
    check(!JSON.stringify(g2.govde).includes("Ali Yeni"), "isim düz gitmez");
    const g3 = await M.duzeltGovdesi({ ad: "", kasa: "8", kg: "500" }, "Ali Veli", anahtar, "ornekyaghane", "op-12345678", liste);
    check(g3.govde.ad_degisti === true && g3.govde.ad_sifreli === null && g3.govde.ad_maske === null, "isim silinir");
    const g4 = await M.duzeltGovdesi({ ad: "Ali Yeni", kasa: "8", kg: "500" }, "Ali Veli", null, "ornekyaghane", "op-12345678", liste);
    check(Boolean(g4.hata), "anahtar yoksa isim değişmez");
    check(Boolean((await M.duzeltGovdesi({ ad: "", kasa: "x", kg: "500" }, "", anahtar, "ornekyaghane", "op-1", liste)).hata), "kasa denetlenir");
    check(of.includes('islem(yol + "duzelt"') && of.includes("duzenleDugmesi(s)"), "ofiste Düzenle menüde, düzeltme gönderilir");
  }

  // Paket 3: duraklatma
  {
    const O = await import(join(js, "ortak.js"));
    check(O.duraklamaMetni("11:10").includes("11:10") && O.duraklamaMetni("11:10").includes("kısa ara"), "duraklama bandı saati ve kısa arayı söyler");
    const hv3 = readFileSync(join(js, "havuzcu.js"), "utf8");
    const cf3 = readFileSync(join(web, "js/ciftci.js"), "utf8");
    const tv3 = readFileSync(join(js, "tv.js"), "utf8");
    const ofHtml = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
    const hvHtml = readFileSync(join(web, "yaghane/havuzcu.html"), "utf8");
    check(of.includes("duraklamaCiz(") && hv3.includes("duraklamaCiz("), "ofis ve havuzcuda Duraklat / Devam et");
    check(ofHtml.includes('id="durakla-bant"') && hvHtml.includes('id="durakla-bant"') && hvHtml.includes('id="durakla-yer"'), "duraklama bandı iki sayfada");
    check(cf3.includes("Fabrikada kısa ara") && cf3.includes("v.duraklama"), "çiftçi sayfası kısa arayı söyler, saat vermez");
    check(tv3.includes("v.ayar.duraklama"), "TV kısa arayı gösterir");
    check(of.includes("v.ayar.duraklama ? 0 : takiliDakika("), "duraklamada takılı uyarısı verilmez");
  }

  // Paket 3: kullanıcı yönetimi
  {
    const ofHtml = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
    check(ofHtml.includes('id="kullanici-kart"') && ofHtml.includes('id="k-sifre" type="password" autocomplete="new-password"'), "ofiste kullanıcılar kartı, şifre gizli alan");
    check(of.includes('"/api/yaghane/kullanicilar/" + k.id + "/sifre", "PUT"') && of.includes('"DELETE"'), "şifre değiştir ve sil");
    check(of.includes("govde.eski_sifre = eski.value"), "kendi şifresinde eski şifre sorulur");
    check(!/localStorage|setItem\(.*sifre/.test(of.slice(of.indexOf("kullanıcılar (yalnız ofis)"), of.indexOf("// ---------------------------------------------------------------- formlar"))), "şifre tarayıcıya kaydedilmez");
  }

  // Faz 1: Kullanıcılar kartında Patron seçeneği (ofis panelinin tek görünür eki)
  {
    const ofHtml = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
    const secim = ofHtml.slice(ofHtml.indexOf('<select id="k-rol">'), ofHtml.indexOf("</select>", ofHtml.indexOf('<select id="k-rol">')));
    const secenekler = [...secim.matchAll(/<option value="([a-z]+)">([^<]+)<\/option>/g)].map((x) => x[1] + "=" + x[2]);
    check(JSON.stringify(secenekler) === JSON.stringify(["havuzcu=Havuzcu", "ofis=Ofis", "patron=Patron (cep kokpiti)"]), "rol listesinde havuzcu, ofis ve patron seçeneği");
    check(ofHtml.includes('id="k-patron-not" class="not gizli"') && ofHtml.includes("Patron telefondan kullanıcı adı ve şifreyle girer; ilk girişte fabrika parolasını bir kez yazar."), "patron notu var, başta gizli");
    check(of.includes('$("k-rol").addEventListener("change", patronNotunuGuncelle)') && of.includes('$("k-patron-not").classList.toggle("gizli", !patron)'), "Patron seçilince not görünür");
    check(of.includes('return "patron";') && of.includes("rolAdi(k) + (k.ben"), "listede patron etiketi");
    const kullanicilar = of.slice(of.indexOf("function kullanicilariCiz()"), of.indexOf("async function kullaniciEkle("));
    check(kullanicilar.includes("const yonetir = yonetebilirMi(k);") && kullanicilar.includes("if (yonetir) {") && kullanicilar.includes("if (!k.ben && yonetir) {"), "ofis patron hesabında Şifre değiştir ve Sil düğmelerini görmez");
    check(of.includes("function yonetebilirMi(k) {") && of.includes("return benPatronum();"), "patron hesabını yalnız patron yönetir");
    const sw = readFileSync(join(web, "yaghane/sw.js"), "utf8");
    check(/const SURUM = "zs-\d+";/.test(sw), "sw önbellek sürümü bir arttı (zs-NN)");
  }

  // Kap: kasa / çuval / dökme
  {
    const O = await import(join(js, "ortak.js"));
    const M = await import(join(js, "musteri.js"));
    const F = await import(join(js, "fis.js"));
    esit(O.tartimYazi("kasa", 80, 800), "80 kasa · 800 kg", "kasa yazısı");
    esit(O.tartimYazi(undefined, 80, 800), "80 kasa · 800 kg", "eski satır kasa");
    esit(O.tartimYazi("cuval", 12, 600), "12 çuval · 600 kg", "çuval yazısı");
    esit(O.tartimYazi("dokme", 0, 2400), "dökme · 2.400 kg", "dökme yazısı");
    esit(O.tartimYazi("kasa", 0, 600), "600 kg", "adet yoksa yalnız kilo (\"0 kasa\" yazılmaz)");
    esit(O.kasaUyarisi(0, 2400, "dokme"), "", "dökmede kasa uyarısı yok");
    check(O.kasaUyarisi(2, 600, "cuval").startsWith("Çuval başına"), "çuvalda uyarı çuval der");
    esit(M.kapVeAdet({ kap: "dokme", kasa: "" }), { kap: "dokme", kasa: 0 }, "dökmede adet sorulmaz");
    check(Boolean(M.kapVeAdet({ kap: "cuval", kasa: "x" }).hata), "çuvalda adet denetlenir");
    esit(M.kapVeAdet({ kap: "kamyon", kasa: "3" }), { kap: "kasa", kasa: 3 }, "bilinmeyen kap kasa sayılır");
    check(M.IZINLI_ALANLAR.includes("kap"), "kap sunucuya izinli alan");
    const fd = F.fisSatirlari({ fabrika: "F", kisaAd: "f", siraNo: 3, kod: "1234", kap: "dokme", kasa: 0, kg: 2400, zaman: 0 });
    check(fd.some((x) => x.metin === "dökme · 2.400 kg") && fd.some((x) => x.metin.includes("yoksa QR")), "fişte dökme ve QR notu");
    const fc = F.fisSatirlari({ fabrika: "F", kisaAd: "f", siraNo: 3, kod: "1234", kap: "cuval", kasa: 12, kg: 600, zaman: 0 });
    check(fc.some((x) => x.metin === "12 çuval · 600 kg") && fc.some((x) => x.metin.includes("çuval sayın")), "fişte çuval");
    const ofHtml = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
    const hvHtml = readFileSync(join(web, "yaghane/havuzcu.html"), "utf8");
    check(ofHtml.includes('name="y-kap" value="dokme"') && hvHtml.includes('name="y-kap" value="dokme"'), "iki formda Kasa / Çuval / Dökme seçimi");
  }

  // Paket 2: düzen
  {
    const ofHtml = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
    const css = readFileSync(join(web, "stil.css"), "utf8");
    check(ofHtml.includes('<details id="bitenler"') && ofHtml.includes('id="biten-tablo"'), "bitenler katlanır ayrı bölümde");
    check(ofHtml.includes("<th>Sonuç</th>") && ofHtml.includes("<th>Bitiş</th>"), "bitenlerde Bitiş ve Sonuç sütunu");
    check(ofHtml.includes('id="isleniyor-sayi"') && ofHtml.includes('id="cikan-yag"'), "üstte İşleniyor ve Bugün çıkan yağ kutuları");
    check(/<details class="teknik">[\s\S]*id="istek"[\s\S]*id="giris-suresi"[\s\S]*<\/details>/.test(ofHtml), "teknik bilgiler katlı");
    check(of.includes("menuDegistir(s.id)") && of.includes('"Fiş yazdır"') && of.includes('"QR göster"'), "QR, Fiş, Ara, İptal ⋯ menüsünde");
    check(of.includes("Number(b.sira_no || 0) - Number(a.sira_no || 0)"), "bitenler sıra no'ya göre yeniden eskiye");
    // YD17.1 E1: odak artık tablo başına değerlendirilir (yazılan tablo bekler, öteki güncellenir).
    check(of.includes('odak.closest("#tablo")') && of.includes('odak.closest("#biten-tablo")'), "yağ yazarken iki tabloda da yenileme bozmaz");
    check(css.includes(".kart-tablo td::before") === false && css.includes(".kart-tablo td.bilgi-h::before"), "telefonda kart görünümü etiketleri");
  }
  check(/async function ciz\(zorla = false, cariDegisti = false\)/.test(of) && of.includes('odak.tagName === "INPUT"'), "ofis yazarken koruma yalnız yağ kutusunda");
  const cf = readFileSync(join(web, "js/ciftci.js"), "utf8");
  check(cf.includes("Yağ litresi birazdan"), "çiftçi sayfası yağsız bitişi söyler");
}

// ---------------------------------------------------------------- ofiste büyük QR
{
  const of = readFileSync(join(js, "ofis.js"), "utf8");
  const html = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
  check(html.includes('id="qr-panel"') && html.includes('id="qr-yer"') && html.includes('id="qr-kapat"'), "ofis sayfasında QR paneli");
  check(/qrGoster\(bilgi\)/.test(of), "müşteri eklenince QR kendiliğinden açılır");
  check(of.includes('dugme("QR göster"') && of.includes("menuDegistir(s.id)"), "sıradaki satırda QR düğmesi (⋯ menüsünde)");
  check(/window\.location\.origin \+ "\/s\/" \+ bilgi\.token/.test(of), "QR çiftçi linkini taşır (/s/ önekli; ad ya da telefon taşımaz)");
  check(/export function qrTuvali/.test(readFileSync(join(js, "fis.js"), "utf8")), "QR çizimi fiş ile ortak");
}

// ---------------------------------------------------------------- ofis kayıtları
{
  esit(R.aralikHesapla("2026-11-23", "bugun"), { bas: "2026-11-23", son: "2026-11-23" }, "bugün");
  esit(R.aralikHesapla("2026-11-23", "hafta"), { bas: "2026-11-17", son: "2026-11-23" }, "son 7 gün");
  esit(R.aralikHesapla("2026-03-01", "ay"), { bas: "2026-01-31", son: "2026-03-01" }, "son 30 gün ay sınırı");
  esit(R.aralikHesapla("2026-11-23", "sezon").bas, "2026-09-01", "sezon eylülde başlar");
  esit(R.aralikHesapla("2027-01-15", "sezon").bas, "2026-09-01", "ocakta önceki yılın sezonu");
  esit(R.sureYaz(0, 0), "–", "bekleme yok");
  esit(R.sureYaz(3 * 35 * 60000, 3), "35 dk", "ortalama dakika");
  esit(R.sureYaz(80 * 60000, 1), "1 sa 20 dk", "saat ve dakika");
  const veri = {
    bas: "2026-11-22", son: "2026-11-23",
    gunler: [
      { gun: "2026-11-23", ozet: false, gelen: 2, iptal: 1, gelen_kg: 550, islenen: 1, islenen_kg: 300, yag_kg: 50, yagli_kg: 300, baslayan: 1, bekleme_ms: 1800000 },
      { gun: "2026-11-22", ozet: true, gelen: null, iptal: null, gelen_kg: null, islenen: 1, islenen_kg: 620, yag_kg: 102.5, yagli_kg: 620, baslayan: 0, bekleme_ms: 0 },
    ],
    toplam: { gun_sayisi: 2, gelen: 2, iptal: 1, gelen_kg: 550, islenen: 2, islenen_kg: 920, yag_kg: 152.5, yagli_kg: 920, baslayan: 1, bekleme_ms: 1800000 },
  };
  const csv = R.csvOlustur(veri);
  check(csv.startsWith("\ufeffGün;Gelen iş;"), "CSV Excel için BOM ve noktalı virgül");
  const satirlar = csv.trim().split("\r\n");
  esit(satirlar.length, 4, "başlık + 2 gün + toplam");
  esit(satirlar[1], "2026-11-23;2;550;1;300;50;6;30;1", "gün satırı");
  esit(satirlar[2], "2026-11-22;;;1;620;102,5;6;;", "eski gün: gelen ve bekleme boş, ondalık virgül");
  check(satirlar[3].startsWith("TOPLAM;2;550;2;920;152,5;6"), "toplam satırı: " + satirlar[3]);
  check(!/kod|token|ad/i.test(satirlar.slice(1).join("")), "CSV'de isim, kod yok");
  const html = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
  check(html.includes('id="rapor-aralik"') && html.includes('id="rapor-tablo"') && html.includes('id="rapor-indir"'), "ofis sayfasında Kayıtlar bölümü");
  check(readFileSync(join(js, "ofis.js"), "utf8").includes("raporKur("), "ofis kayıtları kurar");
  check(!readFileSync(join(web, "yaghane/havuzcu.html"), "utf8").includes("rapor"), "havuzcu ekranında kayıt yok");
}

// ---------------------------------------------------------------- ortak tasarım dili (zeytindefteri.tr)
{
  const css = readFileSync(join(web, "stil.css"), "utf8");
  check(css.includes("--lacivert: #0B1D28") && css.includes("--yesil-dolu: #6CC24A"), "site renkleri");
  check(/button\.ana, \.dugme\.ana \{ background: var\(--yesil-dolu\)/.test(css), "ana düğme sitedeki yeşil");
  for (const f of ["index.html", "bul/index.html", "yaghane/index.html", "yaghane/havuzcu.html", "yaghane/ofis.html"]) {
    check(readFileSync(join(web, f), "utf8").includes('class="marka-cubuk"'), "lacivert üst çubuk: " + f);
  }
}

// ---------------------------------------------------------------- yedek kodlar
{
  const depo = new Depo();
  const y = new K.YedekKodlar(depo);
  y.ekle([{ kod: "1111", token: "a", gun: "2026-11-20" }, { kod: "2222", token: "b", gun: "2026-11-21" }, { kod: "3333", token: "c", gun: "2026-11-22" }]);
  esit(y.eksik("2026-11-22"), 9, "bugün için 9 eksik");
  esit(y.al("2026-11-22", "2026-11-21").kod, "2222", "dünkü yedek de kullanılabilir");
  esit(y.liste().map((x) => x.kod), ["3333"], "daha eski yedek atılır");
  esit(y.al("2026-11-22", "2026-11-21").kod, "3333", "sonraki");
  esit(y.al("2026-11-22", "2026-11-21"), null, "yedek bitti");
}

// ---------------------------------------------------------------- fiş (58 mm)
{
  const T = Date.parse("2026-11-22T08:00:00Z");
  esit(F.fisZamani(T), "22.11.2026 11:00", "fiş tarihi Türkiye saatiyle");
  const link = "https://sira.zeytindefteri.tr/s/" + "A".repeat(22);
  const b = { fabrika: "[FABRİKA ADI]", kisaAd: "ornekyaghane", siraNo: 7, kod: "4827", kasa: 6, kg: 390.5, zaman: T, ad: "", link, site: "sira.zeytindefteri.tr" };
  const satirlar = F.fisSatirlari(b);
  const metin = satirlar.map((x) => x.metin).join("\n");
  esit(satirlar[0], { tur: "fabrika", metin: "[FABRİKA ADI]" }, "fişin başında fabrika adı");
  check(satirlar.some((x) => x.tur === "no" && x.metin === "7"), "sıra no");
  check(satirlar.some((x) => x.tur === "kod" && x.metin === "Kod 4827"), "kod");
  check(metin.includes("6 kasa · 390,5 kg"), "kasa ve kg: " + metin);
  check(metin.includes("22.11.2026 11:00"), "tarih ve saat");
  esit(satirlar.filter((x) => x.tur === "qr").map((x) => x.metin), [link], "QR çiftçi linkini taşır");
  check(metin.includes("sira.zeytindefteri.tr/bul") && metin.includes("Yağhane: ornekyaghane · Kod: 4827"), "link açılmazsa elle giriş bilgisi");
  check(!satirlar.some((x) => x.tur === "ad"), "ad çözülmediyse fişte ad yok");
  const adli = F.fisSatirlari({ ...b, ad: "Örnek Üretici" });
  check(adli.some((x) => x.tur === "ad" && x.metin === "Örnek Üretici"), "ad bu cihazda çözüldüyse fişe yazılır");
  const cevrimdisi = F.fisSatirlari({ ...b, siraNo: null });
  check(cevrimdisi.some((x) => x.tur === "no" && x.metin === "–") && cevrimdisi.some((x) => /bağlantı gelince/.test(x.metin)), "çevrimdışı fişte sıra no yerine not");
  const fisKaynak = readFileSync(join(js, "fis.js"), "utf8");
  check(!/fetch|api\(|XMLHttpRequest|sendBeacon/.test(fisKaynak), "fiş sunucuya bir şey göndermez");
  check(/from "\.\/vendor\/qrcode\.js"/.test(fisKaynak), "QR yerel kodlayıcıyla (dış servis yok)");
  const css = readFileSync(join(web, "stil.css"), "utf8");
  check(/@page \{ size: 58mm 120mm; margin: 0; \}/.test(css), "58 mm kâğıt");
  check(/\.fis-alan \{ display: none; width: 48mm;/.test(css), "basılabilir alan 48 mm");
  check(fisKaynak.includes("adoptedStyleSheets") && !fisKaynak.includes('createElement("style")'), "sayfa boyu CSP'ye uygun kurulur");
  for (const sayfa of ["yaghane/havuzcu.html", "yaghane/ofis.html"]) {
    const t = readFileSync(join(web, sayfa), "utf8");
    check(/<\/main>\n<div id="fis-alan" class="fis-alan"><\/div>/.test(t), "fiş alanı ana içeriğin dışında: " + sayfa);
  }
  check(/fisYazdir/.test(readFileSync(join(js, "havuzcu.js"), "utf8")) && /fisYazdir/.test(readFileSync(join(js, "ofis.js"), "utf8")), "fiş havuzcu ve ofis ekranında");
  check(/\/yaghane\/js\/fis\.js/.test(readFileSync(join(web, "yaghane/sw.js"), "utf8")), "fiş internetsizken de basılır (önbellekte)");
}

// ---------------------------------------------------------------- statik denetim
{
  function dosyalar(dir) {
    const out = [];
    for (const ad of readdirSync(dir)) {
      const p = join(dir, ad);
      if (statSync(p).isDirectory()) {
        out.push(...dosyalar(p));
      } else {
        out.push(p);
      }
    }
    return out;
  }
  const hepsi = dosyalar(web).filter((p) => !p.includes("/vendor/"));
  const htmller = hepsi.filter((p) => p.endsWith(".html"));
  const jsler = hepsi.filter((p) => p.endsWith(".js"));
  for (const h of htmller) {
    const t = readFileSync(h, "utf8");
    check(!/<script(?![^>]*src="\/)/.test(t.replace(/<script type="module" src="\/[^"]+"><\/script>/g, "")), "satır içi script yok: " + h);
    check(!/style="/.test(t), "satır içi stil yok (CSP): " + h);
    // Yalnız üç bağlantıya izin var: KVKK sayfası, üst çubuktaki marka (zeytindefteri.tr) ve uygulamanın Play sayfası
    // (yalnız tıklanınca açılan bağlantı; sayfa açılırken hiçbir dış kaynak yüklenmez).
    const play = /https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.zeytindefteri\.app" rel="noopener"/g;
    check(!/https?:\/\/(?!zeytindefteri\.tr\/kvkk|zeytindefteri\.tr\/" rel="noopener")/.test(t.replace(/sira\.zeytindefteri\.tr/g, "").replace(play, "")), "dış kaynak yok: " + h);
    check(/<html lang="tr">/.test(t), "Türkçe sayfa: " + h);
  }
  for (const f of jsler) {
    const t = readFileSync(f, "utf8");
    check(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(/.test(t), "veri HTML olarak yazılmaz: " + f);
    check(!/console\./.test(t), "konsola kişisel veri yazılmaz: " + f);
  }
  const basliklar = readFileSync(join(web, "_headers"), "utf8");
  check(/script-src 'self'/.test(basliklar) && /frame-ancestors 'none'/.test(basliklar) && /connect-src 'self'/.test(basliklar), "CSP");
  check(/Referrer-Policy: no-referrer/.test(basliklar), "token başka siteye yönlendiren olarak gitmez");
  const ciftci = readFileSync(join(web, "js/ciftci.js"), "utf8");
  check(!/ad_sifreli|\.ad\b/.test(ciftci), "çiftçi sayfası isim göstermez");
  check(/credentials: "omit"/.test(ciftci), "çiftçi sayfası çerez göndermez");
  check(/visibilityState === "visible"/.test(ciftci) && /60000/.test(ciftci), "çiftçi sayfası 60 sn'de bir, yalnız ekrandayken yenilenir");
  check(/bildirimKur\(/.test(ciftci), "çiftçi sayfası bildirimi kurar");
  const cbild = readFileSync(join(web, "js/ciftci-bildirim.js"), "utf8");
  check(/userVisibleOnly: true/.test(cbild) && /applicationServerKey/.test(cbild), "bildirim aboneliği görünür + VAPID açık anahtarıyla");
  check(/endpoint: sub\.endpoint/.test(cbild) && /p256dh: j\.keys\.p256dh/.test(cbild) && /auth: j\.keys\.auth/.test(cbild), "bildirim gövdesi yalnız push alanları (isim/telefon yok)");
  check(/Ana Ekrana Ekle/.test(cbild), "desteklemeyen tarayıcıya iPhone yolu anlatılır");
  const swb = readFileSync(join(web, "sw-bildirim.js"), "utf8");
  check(/addEventListener\("push"/.test(swb) && /showNotification/.test(swb), "bildirim SW push'u gösterir");
  check(/addEventListener\("notificationclick"/.test(swb), "bildirim SW tıklamayı sıra sayfasına açar");
  const sw = readFileSync(join(web, "yaghane/sw.js"), "utf8");
  check(/startsWith\("\/api\/"\)/.test(sw), "servis çalışanı API'yi önbelleğe almaz");
  const havuzcu = readFileSync(join(js, "havuzcu.js"), "utf8");
  check(/yeniMusteriGovdesi/.test(havuzcu) && !/telefon:\s*tel|tel:\s*g\.tel\s*}\s*\)/.test(havuzcu.replace(/defter\(\)\.kaydet[^;]*;/g, "")), "havuzcu numarayı yalnız tarayıcıdaki deftere yazar");
  const ofis = readFileSync(join(js, "ofis.js"), "utf8");
  check(!/whatsappLinki|smsLinki/.test(ofis), "ofis mesaj (WhatsApp/SMS) göndermez");
  check(/araDugmesi/.test(ofis) && /"tel:\+"/.test(ofis), "ofiste yalnız Ara (tel:) düğmesi var");
  const ofisHtml = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
  check(/id="y-tel"/.test(ofisHtml), "ofis formunda isteğe bağlı telefon (aramak için)");
  check(/id="isabet-deger"/.test(ofisHtml) && /isabetMetni\(v\.isabet\)/.test(ofis), "ofis paneli tahmin isabetini gösterir");
  check(/henüz ölçülmedi/.test(ofis) && /geç başladı/.test(ofis) && /erken başladı/.test(ofis), "isabet metni: ölçülmedi / geç / erken");
  const ortak = readFileSync(join(js, "ortak.js"), "utf8");
  check(/history\.replaceState/.test(ortak), "QR'daki anahtar adres çubuğundan silinir");
  check(/localStorage\.setItem\("zs_giris_ms"/.test(readFileSync(join(js, "giris.js"), "utf8")), "giriş süresi ölçülür (pilot)");
  check(!/wa\.me/.test(readFileSync(join(js, "ofis.js"), "utf8")), "ofis WhatsApp açmaz");
  esit(readFileSync(join(js, "vendor/qrcode.js"), "utf8"), readFileSync(join(root, "web/tezgah/js/vendor/qrcode.js"), "utf8"), "QR kodlayıcı Web Tezgâh'takiyle aynı");
}

// ----------------------------------------------------------------- sıra listesi maskesi (şifreli)
{
  const Mk = await import(join(js, "maske.js"));
  esit(Mk.adMaskele("Ali Özdemir"), "Al* Özd**", "maske: Ali Özdemir");
  esit(Mk.adMaskele("  saadet ferda ADIRNAZLI "), "Sa* Adı**", "maske: orta ad gizli, harf düzeni");
  esit(Mk.adMaskele("Mehmet"), "Me*", "maske: tek kelime");
  esit(Mk.adMaskele("Al Öz"), "A* Ö**", "maske: kısa kelimede en az bir harf gizli");
  esit(Mk.adMaskele("İsmail Işık"), "İs* Işı**", "maske: Türkçe büyük İ/I");
  esit(Mk.adMaskele(""), "", "maske: boş");
  esit(Mk.adMaskele("123 -"), "", "maske: harfsiz");
  for (const ad of ["Ali Özdemir", "Mehmet", "Al Öz", "Saadet Ferda Adırnazlı", "İsmail Işık"]) {
    check(Mk.MASKE_DESENI.test(Mk.adMaskele(ad)), "maske deseni tutar: " + ad);
  }
  check(!Mk.MASKE_DESENI.test("Ali Özdemir") && !Mk.MASKE_DESENI.test("Ali* Özdemir**"), "desen tam adı kabul etmez");

  const sir = A.yeniSir();
  const ham = await A.listeAnahtariHam(sir, "ornekyaghane");
  esit(ham.length, 32, "liste anahtarı 32 bayt");
  const baska = await A.listeAnahtariHam(sir, "baskayaghane");
  check(A.b64u(ham) !== A.b64u(baska), "liste anahtarı fabrikaya özgü");
  const adK = await A.adAnahtari(sir, "ornekyaghane");
  const sif = await A.maskeSifrele(ham, "Al* Özd**");
  check(/^1\.[A-Za-z0-9_-]{30,96}$/.test(sif), "şifreli maske biçimi (sunucu deseni): " + sif);
  // Şifreli metin [A-Za-z0-9_-] harflerinden oluşur; "Al" gibi iki harf rastgele denk gelebilir (~%1).
  // Maskenin kendisi (yıldız ve boşluklu) ve Türkçe harf bu alfabede olamaz: bunları ara.
  check(!sif.includes("Al*") && !sif.includes("Özd") && !sif.includes("Al* Özd**"), "şifreli maskede açık harf yok");
  esit(await A.maskeCoz(ham, sif), "Al* Özd**", "maske çözülür");
  esit(await A.maskeCoz(baska, sif), null, "başka fabrikanın anahtarı çözemez");
  esit(await A.maskeCoz(ham, "1.bozuk"), null, "bozuk maske null");
  esit(await A.maskeSifrele(null, "Al*"), null, "anahtarsız maske gönderilmez");

  const g = await M.yeniMusteriGovdesi({ ad: "Ali Özdemir", kasa: "48", kg: "480" }, adK, "ornekyaghane", "op-1", null, ham);
  check(typeof g.govde.ad_maske === "string" && g.govde.ad_maske.startsWith("1."), "gövdede şifreli maske var");
  check(!JSON.stringify(g.govde).includes("Al*") && !JSON.stringify(g.govde).includes("Özdemir"), "gövdede açık ad ya da açık maske yok");
  esit(await A.maskeCoz(ham, g.govde.ad_maske), "Al* Özd**", "gövdedeki maske doğru");
  const g2 = await M.yeniMusteriGovdesi({ ad: "Ali Özdemir", kasa: "48", kg: "480" }, adK, "ornekyaghane", "op-2", null, null);
  check(!("ad_maske" in g2.govde), "liste anahtarı yoksa maske gönderilmez");
  const g3 = await M.yeniMusteriGovdesi({ kasa: "48", kg: "480" }, null, "ornekyaghane", "op-3", null, ham);
  check(!("ad_maske" in g3.govde), "isimsiz müşteride maske yok");

  // Link # parçası: anahtar linke eklenir, sunucuya giden yol değişmez; anahtar yoksa # parçası atılır.
  const ortakSrc = readFileSync(join(js, "ortak.js"), "utf8");
  check(/export function listeliLink/.test(ortakSrc), "listeliLink var");
  const ofisSrc = readFileSync(join(js, "ofis.js"), "utf8");
  const havSrc = readFileSync(join(js, "havuzcu.js"), "utf8");
  check((ofisSrc.match(/listeliLink\(/g) || []).length >= 2, "ofis fiş ve büyük QR liste anahtarlı");
  check((havSrc.match(/listeliLink\(/g) || []).length >= 2, "havuzcu fiş ve WhatsApp mesajı liste anahtarlı");

  // Uygulamanın Java testi için sabit vektör (anahtar 0..31, iv 12 bayt sabit). Burada Node ile doğrulanır.
  const sabitHam = Uint8Array.from({ length: 32 }, (_, i) => i);
  const iv = Uint8Array.from({ length: 12 }, (_, i) => 100 + i);
  const k = await crypto.subtle.importKey("raw", sabitHam, { name: "AES-GCM" }, false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(A.LISTE_EK_VERI) }, k, new TextEncoder().encode("Al* Özd**")));
  const bir = new Uint8Array(12 + ct.length);
  bir.set(iv, 0);
  bir.set(ct, 12);
  const vektor = "1." + A.b64u(bir);
  esit(await A.maskeCoz(sabitHam, vektor), "Al* Özd**", "sabit vektör çözülür");
  if (process.env.VEKTOR_YAZ) {
    console.log("VEKTOR " + A.b64u(sabitHam) + " " + vektor);
  }
}

// ----------------------------------------------------------------- eski müşterilerin maskesini tamamlama
{
  const O = await import(join(js, "ortak.js"));
  const sir = A.yeniSir();
  const ham = await A.listeAnahtariHam(sir, "ornekyaghane");
  const adlar = { 1: "Ali Özdemir", 2: "Mehmet Yılmaz", 3: "Ayşe Kaya", 4: "Bitti Adam", 5: "Var Olan", 6: "Ağ Hatası" };
  const adOf = async (s) => adlar[s.id] || "";
  const satirlar = [
    { id: 1, durum: "sirada", maske_var: false, ad_sifreli: "1.x" },
    { id: 2, durum: "isleniyor", maske_var: false, ad_sifreli: "1.x" },
    { id: 3, durum: "sirada", maske_var: false, ad_sifreli: null },
    { id: 4, durum: "bitti", maske_var: false, ad_sifreli: "1.x" },
    { id: 5, durum: "sirada", maske_var: true, ad_sifreli: "1.x" },
    { id: 7, durum: "sirada", ad_sifreli: "1.x" },
  ];
  const giden = [];
  const sahteApi = async (yol, yontem, govde) => {
    giden.push({ yol, yontem, govde });
    return { status: 200, body: { yazildi: true } };
  };
  const denenen = new Set();
  const n1 = await O.maskeleriTamamla(satirlar, adOf, ham, denenen, sahteApi);
  esit(n1, 2, "yalnız aktif, maskesiz ve adlı satırlar tamamlanır");
  esit(giden.map((g) => g.yol), ["/api/yaghane/sira/1/maske", "/api/yaghane/sira/2/maske"], "doğru satırlara PUT");
  check(giden.every((g) => g.yontem === "PUT"), "yöntem PUT");
  esit(await A.maskeCoz(ham, giden[0].govde.ad_maske), "Al* Özd**", "giden maske şifreli ve doğru");
  check(!JSON.stringify(giden).includes("Özdemir") && !JSON.stringify(giden).includes("Al*"), "sunucuya açık ad/maske gitmez");
  const n2 = await O.maskeleriTamamla(satirlar, adOf, ham, denenen, sahteApi);
  esit(n2, 0, "aynı oturumda ikinci kez gönderilmez");
  esit(await O.maskeleriTamamla(satirlar, adOf, null, new Set(), sahteApi), 0, "liste anahtarı yoksa hiçbir şey gönderilmez");
  let say = 0;
  const kopukApi = async () => {
    say++;
    throw new Error("ağ yok");
  };
  const d2 = new Set();
  await O.maskeleriTamamla([{ id: 6, durum: "sirada", maske_var: false, ad_sifreli: "1.x" }], adOf, ham, d2, kopukApi);
  check(!d2.has(6), "ağ hatasında satır yeniden denenmek üzere bırakılır");
  check(say === 1, "ağ hatası bir kez denendi");
  const ofisSrc = readFileSync(join(js, "ofis.js"), "utf8");
  const havSrc = readFileSync(join(js, "havuzcu.js"), "utf8");
  // YD19 (Ç1): ofis.js /gun cevabını veriUygula(govde, cevrimdisi) ile işler (çevrimdışı açılış aynı yoldan); ad r.body → govde.
  check(/maskeleriTamamla\(govde\.sira/.test(ofisSrc) && /maskeleriTamamla\(r\.body\.sira/.test(havSrc), "ofis ve havuzcu listeyi yükleyince maskeleri tamamlar");
}

// Sıkım sonucu: birim, hak yağı, kalan, asit, teslim ve sıkım fişi
{
  const js2 = join(dirname(fileURLToPath(import.meta.url)), "../../web/sira/yaghane/js");
  const O = await import(join(js2, "ortak.js"));
  const F = await import(join(js2, "fis.js"));
  const K = await import(join(js2, "kuyruk.js"));
  esit(O.yagMiktar(1033.5, "kg"), "1.033,5 kg", "kg birimi");
  esit(O.yagMiktar(185, "litre"), "185 lt", "litre birimi");
  esit(O.kalanYag({ yag_kg: 103.35, hak_yag: 10.34 }), 93.01, "kalan yağ");
  esit(O.kalanYag({ yag_kg: 50 }), 50, "hak yoksa kalan = çıkan");
  esit(O.kalanYag({ yag_kg: null }), null, "yağ yoksa kalan yok");
  esit(O.asitGirdisi(""), null, "boş asit yazılmadı");
  esit(O.asitGirdisi("0,2"), 0.2, "virgüllü asit");
  esit(O.asitGirdisi("11"), undefined, "asit 10'dan büyük olamaz");
  esit(O.asitGirdisi("abc"), undefined, "harfli asit geçersiz");
  const oz = O.sonucOzeti({ kg: 800, yag_kg: 160, hak_yag: 16, asit: 0.3 }, "litre");
  check(oz.includes("160 lt") && oz.includes("hak 16 lt") && oz.includes("kalan 144 lt") && oz.includes("asit 0,3"), "sonuç özeti: " + oz);
  check(!O.sonucOzeti({ kg: 800, yag_kg: 160 }, "litre").includes("hak"), "hak yoksa özet yazmaz");
  check(O.sonucOzeti({ kg: 800, yag_kg: 160 }, "kg").includes("kg/kg"), "kg biriminde randıman kg/kg");
  check(O.teslimGeriAlinabilir({ teslim: 1000 }, 1000 + 60000), "teslim 30 dk içinde geri alınır");
  check(!O.teslimGeriAlinabilir({ teslim: 1000 }, 1000 + 31 * 60000), "30 dk sonra geri alınmaz");
  const b = { fabrika: "Örnek Fabrika", kisaAd: "ornek", siraNo: 2032, kod: "4821", kap: "cuval", kasa: 12, kg: 517.1, yag: 103.35, birim: "kg", asit: 0.2, hakYag: 10.34, teslim: null, zaman: 0 };
  const sat = F.sonucFisSatirlari(b);
  const metin = sat.map((x) => x.metin).join("\n");
  check(metin.includes("YAĞ SIKIM FİŞİ") && metin.includes("Fiş no 2032"), "sıkım fişi başlığı ve no");
  check(metin.includes("103,35 kg") && metin.includes("10,34 kg") && metin.includes("93,01 kg"), "fişte çıkan, hak ve kalan");
  check(sat.some((x) => x.metin === "1 kilo yağ 5 kilo zeytinden") && sat.some((x) => x.metin === "Asit 0,20"), "fişte 1 kilo yağ açıklaması ve ayrı satırda asit");
  check(metin.includes("TESLİM BEKLİYOR") && !metin.includes("TESLİM EDİLDİ"), "teslim edilmedi");
  check(F.sonucFisSatirlari({ ...b, teslim: 5 }).some((x) => x.metin === "TESLİM EDİLDİ"), "teslim edildi fişte");
  check(!/\+?90|5\d{9}/.test(metin), "fişte telefon yok");
  check(!sat.some((x) => x.tur === "ad"), "ad çözülmediyse fişte isim yok");
  check(!F.sonucFisSatirlari({ ...b, hakYag: null, birim: "litre" }).some((x) => x.metin.startsWith("Hak yağı") || x.metin.startsWith("Yağ ile:")), "hak yoksa satır yok");
  const tl = K.yerelGorunum([{ id: 7, durum: "bitti", konum: 1, kod: "1", kg: 500, yag_kg: 100 }], [{ tur: "teslim", id: 7, govde: {} }], 5000);
  esit(tl[0].teslim, 5000, "kuyrukta teslim iyimser işlenir");
  const tg = K.yerelGorunum([{ id: 7, durum: "bitti", konum: 1, kod: "1", kg: 500, yag_kg: 100, teslim: 5 }], [{ tur: "geri", id: 7, govde: { beklenen: "teslim" } }], 5000);
  check(tg[0].teslim === null && tg[0].durum === "bitti" && tg[0].yag_kg === 100, "teslim geri alınınca yağ ve durum kalır");
  const ty = K.yerelGorunum([{ id: 7, durum: "bitti", konum: 1, kod: "1", kg: 500, yag_kg: null }], [{ tur: "teslim", id: 7, govde: {} }], 5000);
  check(!ty[0].teslim, "yağ yazılmadan teslim olmaz");
  const ta = K.yerelGorunum([{ id: 7, durum: "bitti", konum: 1, kod: "1", kg: 500, yag_kg: null }], [{ tur: "yag", id: 7, govde: { yag_kg: 90, asit: 0.4 } }], 5000);
  check(ta[0].yag_kg === 90 && ta[0].asit === 0.4, "kuyrukta asit işlenir");
  esit(F.sayfaBoyu(340), 104, "fiş boyu px → mm (+14 mm pay)");
  esit(F.sayfaBoyu(0), 60, "en az 60 mm");
  esit(F.sayfaBoyu(99999), 400, "en çok 400 mm");
  const css = readFileSync(join(js2, "../../stil.css"), "utf8");
  check(!css.includes("58mm auto"), "geçersiz @page size kalmadı (A4'e düşüyordu)");
  check(css.includes("body > *:not(.fis-alan) { display: none !important; }"), "baskıda yalnız fiş (üst çubuk yok)");
  // T3a: üçüncü 58 mm fiş (cari ekstre), T4a: dördüncüsü (gün sonu), kantar giriş ve çıkış fişleriyle toplam 6; hepsi aynı sayfa kurulumunu kullanır.
  check((readFileSync(join(js2, "fis.js"), "utf8").match(/fisSayfasiKur\(alan\);\n  window\.print\(\);/g) || []).length === 6, "altı 58 mm fiş de (sıra, sıkım, ekstre, gün sonu, kantar giriş, kantar çıkış) sayfa boyunu kurar");
  const yv = F.sonucFisSatirlari({ ...b, birim: "litre", kg: 800, yag: 185, hakYag: 9.25, asit: 0.3 }).map((x) => x.metin).join("\n");
  check(yv.includes("Yağ ile: 9,25 lt hak · size 175,75 lt") && yv.includes("1 litre yağ 4,3 kilo zeytinden"), "teslim edilmemiş fişte hak ve kalan toplamı çıkan yağa eşit: " + yv);
  const yo = O.sonucOzeti({ kg: 800, yag_kg: 185, hak_yag: 9.25 }, "litre");
  check(yo.includes("hak 9,25 lt") && yo.includes("kalan 175,75 lt"), "panelde de iki ondalık: " + yo);
  // Sıra fişinde ilk kez gören üretici için QR tarifi ve uygulama tanıtımı
  const sf = F.fisSatirlari({ fabrika: "F", kisaAd: "ortahan", siraNo: 25, kod: "7283", kap: "cuval", kasa: 28, kg: 1300, zaman: 0, link: "https://sira.zeytindefteri.tr/s/x", site: "sira.zeytindefteri.tr" }).map((x) => x.metin).join("\n");
  check(sf.includes("kamerasını bu kareye tut") && sf.includes("Zeytin Defteri uygulamasıyla") && sf.includes("Play Store"), "fişte QR tarifi ve uygulama tanıtımı");
  check(sf.includes("QR açılmazsa: sira.zeytindefteri.tr/bul") && sf.includes("Kod: 7283"), "fişte elle bulma yolu kalır");
  const sfl = F.fisSatirlari({ fabrika: "F", kisaAd: "o", siraNo: 1, kod: "1", kap: "kasa", kasa: 1, kg: 10, zaman: 0 }).map((x) => x.metin).join("\n");
  check(!sfl.includes("kamerasını") && sfl.includes("Sıranı görmek için: sira.zeytindefteri.tr/bul"), "QR yoksa kamera tarifi yok");
  check(readFileSync(join(js2, "../../index.html"), "utf8").includes("details?id=com.zeytindefteri.app"), "çiftçi sayfasında uygulama bağlantısı");
  // TV panosu: yağı hazır olanlar ve sesli anons (ilk açılışta geçmiş okunmaz)
  {
    globalThis.document = globalThis.document || { getElementById: () => ({ addEventListener() {}, classList: { add() {}, remove() {} } }), addEventListener() {}, body: { classList: { add() {}, remove() {} } }, documentElement: {} };
    const T = await import(join(js2, "tv.js"));
    const sira = [
      { id: 1, durum: "bitti", yag_kg: 120, teslim: null, bitis: 10, sira_no: 3 },
      { id: 2, durum: "bitti", yag_kg: null, teslim: null, bitis: 20, sira_no: 4 },
      { id: 3, durum: "bitti", yag_kg: 90, teslim: 5, bitis: 30, sira_no: 5 },
      { id: 4, durum: "bitti", yag_kg: 80, teslim: null, bitis: 40, sira_no: 6 },
      { id: 5, durum: "sirada", sira_no: 7 },
    ];
    esit(T.yagiHazirlar(sira, 1000).map((s) => s.id), [1, 4], "yağı hazır: yağ yazılmış, teslim edilmemiş, önce biten önce");
    esit(T.yeniHazirlar(null, T.yagiHazirlar(sira, 1000)), [], "ilk açılışta geçmiş anons okunmaz");
    esit(T.yeniHazirlar(new Set([1]), T.yagiHazirlar(sira, 1000)).map((s) => s.id), [4], "yalnız yeni hazır olan okunur");
    esit(T.anonsMetni(23, "Ayşe D."), "Sıra 23, Ayşe D., yağınız hazır.", "anons metni");
    esit([T.okunusAdi("HASAN ÖRNEK"), T.okunusAdi("ışıl çağlayan"), T.okunusAdi("Kod 4821")], ["Hasan Örnek", "Işıl Çağlayan", "Kod 4821"], "ad okunacak biçime çevrilir");
    const tvK = readFileSync(join(js2, "tv.js"), "utf8");
    const tvKod = tvK.replace(/\/\/.*$/gm, "");
    check(!/\b(kasa|tel(efon)?|plaka)\b/i.test(tvKod), "TV kodunda kasa, telefon ve plaka gösterimi yok");
  }
  // Sıkım ücreti
  esit(O.sikimUcreti({ kg: 800, ucret_kg: 5 }), 4000, "ücret = kg × fiyat");
  esit(O.sikimUcreti({ kg: 800, ucret_kg: null }), null, "fiyat yoksa ücret yok");
  esit(O.tlYazi(4012.5), "4.012,5 TL", "TL biçimi");
  check(O.sonucOzeti({ kg: 800, yag_kg: 185, ucret_kg: 5 }, "litre").includes("ücret 4.000 TL"), "bitenlerde ücret");
  const uf = F.sonucFisSatirlari({ ...b, birim: "litre", kg: 800, yag: 185, hakYag: null, ucretKg: 5 }).map((x) => x.metin).join("\n");
  check(uf.includes("Parayla: 4.000 TL · size 185 lt") && !uf.includes("Yağ ile:"), "teslim edilmemiş fişte yalnız para seçeneği: " + uf);
  check(!F.sonucFisSatirlari({ ...b, ucretKg: null }).some((x) => x.metin.startsWith("Parayla:")), "ücret yoksa fişte yok");
  const ofS = readFileSync(join(js2, "ofis.js"), "utf8");
  check(ofS.includes("govde.ucret_kg = ucret") && ofS.includes("ucretKg: s.ucret_kg"), "ofis ücreti ayarlar ve fişe verir");
  check(ofS.includes("govde.yag_birimi = birim") && ofS.includes("govde.hak_orani = oran"), "ayar formu birim ve hak oranı gönderir");
  check(/beklenen: "teslim"/.test(ofS) && /beklenen: "teslim"/.test(readFileSync(join(js2, "havuzcu.js"), "utf8")), "teslim geri al iki panelde");
}

// ---------------------------------------------------------------- T1: yeni panel iskeleti (sol menü)
{
  const P = await import(join(js, "panel-menu.js"));
  const ofHtml = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
  const of = readFileSync(join(js, "ofis.js"), "utf8");
  const pj = readFileSync(join(js, "panel.js"), "utf8");
  const css = readFileSync(join(web, "yaghane/panel.css"), "utf8");
  const gor = readFileSync(join(js, "gorunum.js"), "utf8");
  const vm = await import("node:vm");

  // Görünüm seçimi (YD71): ofis artık tek görünüm (yeni-panel); zd_gorunum, zs_gorunum ve ?gorunum=eski yok sayılır, eski kayıt silinir.
  const gorunumCalistir = (arama, kayitli, eskiKayit, depoVer) => {
    const depo = depoVer || new Depo();
    if (kayitli) {
      depo.setItem("zd_gorunum", kayitli);
    }
    if (eskiKayit) {
      depo.setItem("zs_gorunum", eskiKayit);
    }
    const siniflar = new Set();
    const ctx = {
      URLSearchParams,
      window: { location: { search: arama }, localStorage: depo, setTimeout: () => 0 },
      document: { documentElement: { classList: { add: (c) => siniflar.add(c), contains: (c) => siniflar.has(c) } } },
    };
    vm.runInNewContext(gor, ctx);
    return { yeni: siniflar.has("yeni-panel"), kayit: depo.getItem("zd_gorunum"), eski: depo.getItem("zs_gorunum") };
  };
  esit(gorunumCalistir("", null), { yeni: true, kayit: null, eski: null }, "hiç kayıt yok → yeni görünüm");
  esit(gorunumCalistir("", "eski"), { yeni: true, kayit: null, eski: null }, "localStorage zd_gorunum=eski yok sayılır ve silinir");
  esit(gorunumCalistir("", "yeni"), { yeni: true, kayit: null, eski: null }, "localStorage zd_gorunum=yeni yeni görünümü açar ve eski anahtarı siler");
  esit(gorunumCalistir("?gorunum=yeni", null), { yeni: true, kayit: null, eski: null }, "?gorunum=yeni çalışır");
  esit(gorunumCalistir("?gorunum=eski", "eski"), { yeni: true, kayit: null, eski: null }, "?gorunum=eski yok sayılır, yeni görünüm açılır");
  esit(gorunumCalistir("?gorunum=baska", "eski"), { yeni: true, kayit: null, eski: null }, "geçersiz adres değeri yok sayılır");
  esit([P.adresGorunumu("?gorunum=yeni"), P.adresGorunumu("?gorunum=eski"), P.adresGorunumu("?x=1")], ["yeni", "eski", null], "adres kuralı modülde de aynı");
  check(!gor.includes("YEDEK_MS"), "3 sn yedeği kaldırıldı (eski düzen gösterilmez)");

  // Eski görünüm: ofis.js'in kullandığı bütün id'ler sayfada aynen duruyor.
  const idler = [...new Set([...of.matchAll(/\$\("([a-z0-9-]+)"\)/g)].map((m) => m[1]))];
  const jsUretir = [...of.matchAll(/\.id = "([a-z0-9-]+)"/g)].map((m) => m[1]);
  const eksik = idler.filter((id) => !ofHtml.includes('id="' + id + '"') && !jsUretir.includes(id));
  esit(eksik, [], "ofis.js'in kullandığı id'lerin hepsi ofis.html'de (" + idler.length + " id)");
  for (const id of ["yeni-form", "qr-panel", "tablo", "biten-tablo", "bitenler", "rapor-tablo", "ayar-form", "anahtar-kart", "kullanici-kart", "isabet", "ara", "durakla-yer", "yeni-ac", "cikis", "mesajlar"]) {
    check(ofHtml.includes('id="' + id + '"'), "eski id duruyor: " + id);
  }
  check(!ofHtml.includes('id="gorunum-dugme"') && !ofHtml.includes("Yeni görünüm solda menülü"), "YD71: Kullanım kartından görünüm düğmesi ve açıklaması kalktı");
  check(ofHtml.includes('<link rel="stylesheet" href="/yaghane/panel.css">') && ofHtml.includes('<script src="/yaghane/js/gorunum.js"></script>'), "panel stili ayrı dosyada, seçim head içinde");
  // ofis.js mantığı değişmedi: yalnız panel bildirimi eklendi.
  // YD18.2: panel.js içe aktarımına panelCihazKilidiniUygula eklendi (destek oturumu kapanınca kantar kilidini geri koyar).
  // YD19 (Ç1): veri r.body yerine veriUygula'nın govde parametresinden verilir (çevrimdışı açılışta saklı veri).
  check(of.includes('import { panelBagla, panelCihazKilidiniUygula, panelKantarYeniKurulduMu, panelVerisi } from "./panel.js";') && of.includes("  await ciz();\n  panelVerisi(govde, durum.anahtarDurumu);\n"), "ofis.js yalnız yüklemeden sonra panele veriyi verir");
  // YD18.2: kayıtlı kilitli cihazda /gun beklenirken yardım saklanır; ardından panel kurulu değilse erken döner.
  check(/export function panelBagla\(yardim\) \{\s+if \(panel\.cihazBekliyor\) \{[\s\S]*?\n  \}\n  if \(!panel\.kuruldu\) \{\s+return;/.test(pj), "kurulmadan panelBagla hiçbir şey yapmaz");
  check(/if \(!panel\.kuruldu\) \{\s+return;/.test(pj), "kurulmadan panelVerisi hiçbir şey yapmaz");
  check(/if \(typeof document !== "undefined"\) \{\s+document\.documentElement\.classList\.add\("yeni-panel"\);\s+kur\(\);/.test(pj), "YD71: panel her zaman yeni-panel ile kurulur");
  // Eski görünümde panel.css hiçbir şeyi değiştirmez: her kural yeni görünüme ya da panelin kendi sınıflarına bağlı.
  const kurallar = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@media[^{]*\{/g, "").split("}").map((k) => k.split("{")[0].trim()).filter(Boolean);
  const kapsamsiz = kurallar.flatMap((k) => k.split(",").map((x) => x.trim())).filter((x) => !/^(html\.yeni-panel|\.panel-|body\.panel-menu-acik)/.test(x));
  esit(kapsamsiz, [], "panel.css kuralları yalnız yeni görünümde");
  check(css.includes("#0F1F2A") && css.includes("#6CC04A") && css.includes("#F2B33D") && css.includes("#EEF2EC"), "iş emrindeki renkler");
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML/.test(pj + gor), "panel satır içi stil ve HTML kullanmaz (CSP)");
  check(!/fetch\(|api\(/.test(pj), "panel ek istek atmaz");
  const swP = readFileSync(join(web, "yaghane/sw.js"), "utf8");
  check(swP.includes('"/yaghane/panel.css",'), "panel.css önbellek listesinde");

  // Menü: tek dizi, gruplar, sayfalara ulaşım.
  // Kasa kapalıyken (varsayılan) menü T1/T2'deki gibidir; T3a öğeleri yalnız kasa_acik ile görünür.
  const gruplar = P.menuGruplari(P.gorunurOgeler(P.MENU, { kasa_acik: false })).map((g) => g.grup + ":" + g.ogeler.map((o) => o.ad).join("|"));
  esit(gruplar, [
    "Günlük iş:Ana sayfa|Yeni müşteri|Canlı sıra|Teslim bekleyenler|Bitenler",
    "Rapor ve işletme:Raporlar|Kayıtlar",
    "Yönetim:Ayarlar ve tarife|Fabrika anahtarı|Kullanıcılar|TV ekranı|Kullanım",
  ], "menü grupları ve sırası (kasa kapalı)");
  // T5: Depo, Ambalaj ve Pirina artık var, ama yalnız stok_acik koşuluyla (kasa_acik + goc-stok); Personel hâlâ yok.
  check(!P.MENU.some((o) => /personel/i.test(o.id + o.ad)), "bugün olmayan işlev (Personel) menüde yok");
  check(P.MENU.filter((o) => /^(depo|ambalaj|pirina)$/.test(o.id)).every((o) => o.kosul === "stok_acik"), "Depo, Ambalaj ve Pirina yalnız stok_acik koşuluyla");
  check(P.MENU.filter((o) => /kasa|masraf|gunsonu/i.test(o.id)).every((o) => o.kosul === "kasa_defteri"), "Kasa, Masraflar, Gün sonu yalnız kasa defteri koşuluyla");
  check(P.MENU.filter((o) => /cari|uretici/i.test(o.id)).every((o) => o.kosul === "kasa_acik"), "Cari ve Üreticiler yalnız kasa açıkken (kosul)");
  for (const sayfa of P.SAYFALAR) {
    check(P.MENU.some((o) => o.id === sayfa), "her sayfaya menüden ulaşılır: " + sayfa);
    esit(P.sayfaCoz("#" + sayfa), { sayfa, eylem: null }, "yönlendirme #" + sayfa);
    check(sayfa === "teslim" || pj.includes('sayfaKabi("' + sayfa + '"'), "sayfa kabı kurulur: " + sayfa);
  }
  check(pj.includes('panel.kaplar.set("teslim", panel.kaplar.get("bitenler"));'), "teslim sayfası Bitenler bölümünü süzer");
  check(css.includes('html.yeni-panel[data-sayfa="teslim"] #biten-tablo tr:not(:has(.durum.bitti))'), "teslim sayfasında yalnız teslim bekleyenler");
  esit(P.sayfaCoz(""), { sayfa: "ozet", eylem: null }, "varsayılan sayfa Gösterge paneli (T2)");
  esit(P.sayfaCoz("#yok-boyle"), { sayfa: "ozet", eylem: null }, "bilinmeyen adres Gösterge paneline düşer");
  esit(P.sayfaCoz("#sira"), { sayfa: "sira", eylem: null }, "eski adres #sira Canlı sırayı açar");
  check(P.MENU[0].id === "ozet" && P.MENU[0].grup === "Günlük iş" && P.MENU[0].ad === "Ana sayfa" && P.VARSAYILAN_SAYFA === "ozet", "menünün başında Ana sayfa, varsayılan sayfa");
  check(pj.includes('history.pushState(null, "", "#" + SIRA_SAYFASI);') && !/pushState\(null, "", "#" \+ VARSAYILAN_SAYFA\)/.test(pj), "Yeni müşteri ve arama Canlı sırada açılır");
  esit(P.sayfaCoz("#yeni"), { sayfa: "sira", eylem: "yeni" }, "#yeni Yeni müşteri formunu açar");
  check(P.MENU.find((o) => o.id === "tv").dis === "/yaghane/tv.html" && ofHtml.includes('href="/yaghane/tv.html"'), "TV ekranı mevcut Ekrana yansıt bağlantısını açar");
  esit(P.sayfaBasligi("ayarlar"), "Ayarlar ve tarife", "sayfa başlığı menüden");
  // Ayar koşulu: ileride Kasa gibi öğe tek satırla eklenir, ayar kapalıyken görünmez.
  const deneme = [...P.MENU, { id: "kasa", grup: "Günlük iş", ad: "Kasa", kosul: "kasa_acik" }];
  check(!P.gorunurOgeler(deneme, { kasa_acik: 0 }).some((o) => o.id === "kasa"), "ayar kapalıyken koşullu öğe görünmez");
  check(P.gorunurOgeler(deneme, { kasa_acik: 1 }).some((o) => o.id === "kasa"), "ayar açıkken koşullu öğe görünür");
  check(!P.gorunurOgeler(deneme, null).some((o) => o.id === "kasa") && P.gorunurOgeler(deneme, null).length === P.MENU.filter((o) => !o.kosul).length, "veri yokken koşulsuz öğeler");

  // Rozetler: yalnız /gun cevabından.
  const gunVeri = {
    ozet: { bekleyen: 3 },
    sira: [
      { durum: "sirada" }, { durum: "sirada" }, { durum: "sirada" }, { durum: "isleniyor" },
      { durum: "bitti", yag_kg: 50, teslim: null }, { durum: "bitti", yag_kg: null, teslim: null },
      { durum: "bitti", yag_kg: 40, teslim: 1700000000000 }, { durum: "iptal" },
    ],
  };
  esit(P.rozetSayilari(gunVeri), { bekleyen: 3, teslim: 2, bitenler: 4 }, "rozetler: bekleyen, teslim bekleyen, bitenler");
  esit(P.rozetSayilari(null), { bekleyen: 0, teslim: 0, bitenler: 0 }, "veri yokken rozet 0");

  // Klavye: F2 ve Escape yazı alanlarında da çalışır; / yazı alanında çalışmaz.
  const govde = { tagName: "BODY" };
  esit(P.kisayolEylemi({ key: "F2", target: govde }), "yeni", "F2 → Yeni müşteri");
  esit(P.kisayolEylemi({ key: "/", target: govde }), "ara", "/ → arama");
  esit(P.kisayolEylemi({ key: "/", target: { tagName: "INPUT" } }), null, "input odaktayken / yazıdır");
  esit(P.kisayolEylemi({ key: "F2", target: { tagName: "TEXTAREA" } }), "yeni", "yazı alanında da F2 Yeni müşteri açar");
  esit(P.kisayolEylemi({ key: "F2", target: { tagName: "SELECT" } }), "yeni", "seçim kutusunda da F2 Yeni müşteri açar");
  esit(P.kisayolEylemi({ key: "Escape", target: { tagName: "INPUT" } }), "kapat", "yazı alanında da Escape kapatır");
  esit(P.kisayolEylemi({ key: "/", target: govde, ctrlKey: true }), null, "Ctrl ile kısayol yok");
  esit(P.kisayolEylemi({ key: "a", target: govde }), null, "başka tuş yok");
  check(/document\.addEventListener\("keydown", kisayol\)/.test(pj) && pj.indexOf('addEventListener("keydown"') > pj.indexOf("function tamKabuguKur(") && pj.indexOf("function tamKabuguKur(") > 0, "kısayollar yalnız yeni görünümde bağlanır");

  // Erişilebilirlik
  check(pj.includes('nav.setAttribute("aria-label", "Ana menü")') && pj.includes('a.setAttribute("aria-current", "page")'), "nav aria-label ve aria-current");
  check(pj.includes('dugme.setAttribute("aria-expanded", "false")') && pj.includes('dugme.setAttribute("aria-expanded", ac ? "true" : "false")'), "telefonda Menü düğmesi aria-expanded");
  check(/\.panel-oge \{[^}]*min-height: 48px/.test(css) && /\.panel-menu-dugme \{[^}]*min-height: 48px/.test(css), "dokunma hedefi en az 44 px");
  check(/a\.href = "#" \+ o\.id;/.test(pj), "menü öğeleri <a href=\"#…\">");
}

// ---------------------------------------------------------------- T2: gösterge paneli (saf hesaplar, ozet.js)
{
  const Z = await import(join(js, "ozet.js"));
  const O = await import(join(js, "ortak.js"));
  const P = await import(join(js, "panel-menu.js"));
  const DK = 60000;
  // Sabit an (rastgelelik yok): 5 Aralık 2026 14:32 İstanbul.
  const T = Date.parse("2026-12-05T11:32:00Z");
  const GUN = "2026-12-05";
  const temelAyar = { kapasite_kg_saat: 5000, gun_baslangic: "05:00", yag_birimi: "litre", ucret_kg: null, hak_orani: null, duraklama: null };
  const gunVerisi = (ek = {}) => ({
    gun: GUN,
    simdi: T,
    ayar: { ...temelAyar, ...(ek.ayar || {}) },
    ozet: { bekleyen: 0, bekleyen_kg: 0, islenen_kg: 0, yag_kg: 0, biter: null, ...(ek.ozet || {}) },
    isabet: ek.isabet || { n: 0, ort_mutlak_dk: 0, ort_isaretli_dk: 0 },
    sira: ek.sira || [],
  });
  const satir = (id, durum, ek = {}) => ({ id, gun: GUN, sira_no: id, kod: String(1000 + id), konum: id, kg: 1000, durum, gelis: T - (200 - id) * DK, ...ek });
  const kartAdlari = (v) => Z.ozetKartlari(v).map((k) => k.id);
  const kartOf = (v, id) => Z.ozetKartlari(v).find((k) => k.id === id);

  // Boş gün
  const bos = gunVerisi();
  esit(kartAdlari(bos), ["bekleyen", "biter", "islenen", "yag", "teslim"], "boş gün: ücret ayarı yoksa beş kart (ücret kartı HİÇ yok)");
  esit(Z.ozetKartlari(bos).map((k) => k.deger), ["0 kişi", "–", "0 kg", "–", "0 kişi"], "boş gün kart değerleri");
  const bosHat = Z.hatDurumu(bos, new Map(), T);
  check(bosHat.islenen === null && bosHat.islenenYok === "Şu an işlenen yok" && bosHat.siradaYok === "Sırada bekleyen yok", "boş gün: hat durumu metinleri");
  esit(Z.sonIslemler(bos, new Map()), [], "boş gün: son işlem yok");
  esit(Z.dikkatUyarilari(bos, "tamam", T), [], "boş gün, anahtar tamam: dikkat yok");
  check(Z.DIKKAT_YOK === "Şu an dikkat gerektiren bir şey yok", "dikkat yok metni");
  esit(Z.ozetKartlari(null), [], "veri yokken kart yok");

  // Yalnız bekleyen
  const bekleyen = gunVerisi({
    ozet: { bekleyen: 4, bekleyen_kg: 2350, biter: "17:40" },
    sira: [1, 2, 3, 4].map((i) => satir(i, "sirada", { kg: 500 + i * 10, tahmini: "1" + (4 + i) + ":00" })),
  });
  esit(kartOf(bekleyen, "bekleyen"), { id: "bekleyen", baslik: "Bekleyen", deger: "4 kişi", alt: "2.350 kg zeytin" }, "bekleyen kartı: kişi + kg (ofisteki kg() ile)");
  esit(kartOf(bekleyen, "biter"), { id: "biter", baslik: "Sıra biter", deger: "17:40", alt: "tahmini" }, "sıra biter kartı");
  const bh = Z.hatDurumu(bekleyen, new Map([[2, "Mehmet Kaya"]]), T);
  check(bh.islenen === null && bh.islenenYok === "Şu an işlenen yok", "yalnız bekleyen: işlenen yok");
  esit(bh.siradakiler.map((s) => s.siraNo + " · " + s.ad + " · " + s.kg + " · " + s.tahmini), ["1 · kod 1001 · 510 kg · ~15:00", "2 · Mehmet Kaya · 520 kg · ~16:00", "3 · kod 1003 · 530 kg · ~17:00"], "sıradaki en çok 3 kişi; ad çözülmüşse ad, değilse kod");

  // Duraklama
  const durakli = gunVerisi({ ayar: { duraklama: T - 30 * DK }, ozet: { bekleyen: 2, bekleyen_kg: 900, biter: null }, sira: [satir(1, "isleniyor", { baslama: T - 400 * DK, kg: 1000 })] });
  esit(kartOf(durakli, "biter").deger, "Duraklatıldı", "duraklamada Sıra biter: Duraklatıldı");
  check(!Z.dikkatUyarilari(durakli, "tamam", T).length, "duraklama Dikkat'te tekrar edilmez, duraklamada takılı uyarısı yok");

  // Yağ birimi kg / litre ve randıman (Bitenler/Kayıtlar biçimiyle aynı)
  const yagli = (birim) => gunVerisi({
    ayar: { yag_birimi: birim },
    ozet: { islenen_kg: 3200, yag_kg: 640 },
    sira: [satir(1, "bitti", { kg: 1600, yag_kg: 320, baslama: T - 300 * DK, bitis: T - 200 * DK }), satir(2, "bitti", { kg: 1600, yag_kg: 320, baslama: T - 200 * DK, bitis: T - 100 * DK }), satir(3, "bitti", { kg: 500, yag_kg: null, baslama: T - 100 * DK, bitis: T - 50 * DK })],
  });
  esit(kartOf(yagli("litre"), "yag"), { id: "yag", baslik: "Çıkan yağ", deger: "640 lt", alt: "randıman 5 kg/lt · yağı yazılmamış 1 kayıt" }, "çıkan yağ litre; randıman yalnız yağı yazılmış zeytinden ve yağsız notu (P1)");
  esit(kartOf(yagli("kg"), "yag"), { id: "yag", baslik: "Çıkan yağ", deger: "640 kg", alt: "randıman 5 kg/kg · yağı yazılmamış 1 kayıt" }, "çıkan yağ kg biriminde ve yağsız notu (P1)");
  check(kartOf(yagli("litre"), "yag").deger === O.yagMiktar(640, "litre") && kartOf(yagli("kg"), "yag").deger === O.yagMiktar(640, "kg"), "yağ değeri ofisteki yagMiktar ile aynı");
  esit(kartOf(yagli("litre"), "islenen"), { id: "islenen", baslik: "Bugün işlenen", deger: "3.200 kg", alt: "3 müşteri" }, "bugün işlenen: kg (ozet) + müşteri sayısı");
  esit(Z.bugunToplami(yagli("litre")), { islenen: 3, islenen_kg: 3200, yag_kg: 640, yagli_kg: 3200, yagsiz: 1 }, "bugünün toplamı Kayıtlar alan adlarıyla (P1: yagsiz dahil)");

  // Ücret kartı: yokken gizli, varken işlenen kg × ücret (satırda dondurulmuş fiyat önce)
  const ucretli = (ucret) => gunVerisi({ ayar: { ucret_kg: ucret }, ozet: { islenen_kg: 3200 }, sira: [satir(1, "bitti", { kg: 2000, ucret_kg: 5 }), satir(2, "bitti", { kg: 1200 })] });
  check(!kartAdlari(ucretli(null)).includes("ucret"), "ücret yokken kart gizli");
  check(!kartAdlari(ucretli(undefined)).includes("ucret"), "ücret alanı hiç yokken (göçsüz) kart gizli");
  esit(kartAdlari(ucretli(5)), ["bekleyen", "biter", "islenen", "yag", "ucret", "teslim"], "ücret varken altı kart, sırası doğru");
  esit(kartOf(ucretli(5), "ucret"), { id: "ucret", baslik: "Beklenen sıkım ücreti", deger: "16.000 TL", alt: "5 TL/kg · işlenen" }, "beklenen sıkım ücreti = işlenen kg × ücret");
  esit(kartOf(ucretli(6), "ucret").deger, O.tlYazi(2000 * 5 + 1200 * 6), "satırın dondurulmuş fiyatı korunur, fiyatsız satıra ayar uygulanır");
  esit(Z.beklenenUcret(ucretli(5)), O.sikimUcreti({ kg: 2000, ucret_kg: 5 }) + O.sikimUcreti({ kg: 1200, ucret_kg: 5 }), "ücret toplamı sikimUcreti toplamıyla aynı");

  // Teslim bekleyen; hak oranı yokken alt satır yok
  const teslimVeri = (oran) => gunVerisi({ ayar: { hak_orani: oran }, sira: [satir(1, "bitti", { yag_kg: 100, hak_yag: 10 }), satir(2, "bitti", { yag_kg: 120, hak_yag: 12 }), satir(3, "bitti", { yag_kg: 90, hak_yag: 9, teslim: T - DK }), satir(4, "bitti", { yag_kg: null })] });
  esit(kartOf(teslimVeri(null), "teslim"), { id: "teslim", baslik: "Teslim bekleyen", deger: "3 kişi", alt: "" }, "hak oranı yokken alt satır yok");
  esit(kartOf(teslimVeri(10), "teslim"), { id: "teslim", baslik: "Teslim bekleyen", deger: "3 kişi", alt: "hak yağı 22 lt" }, "hak oranı varken teslim bekleyenlerin hak yağı toplamı");
  esit(Number(kartOf(teslimVeri(10), "teslim").deger.split(" ")[0]), P.rozetSayilari(teslimVeri(10)).teslim, "teslim kartı menü rozetiyle aynı (teslimBekliyor)");

  // İlerleme sınırları (0 ve %100 üstü)
  const isl = (dakika) => ({ durum: "isleniyor", kg: 1000, baslama: T - dakika * DK });
  esit(Z.ilerlemeYuzdesi(isl(0), 1000, T), 0, "ilerleme başlarken %0");
  esit(Z.ilerlemeYuzdesi(isl(30), 1000, T), 50, "ilerleme yarıda %50 (1000 kg, 1000 kg/saat, 30 dk)");
  esit(Z.ilerlemeYuzdesi(isl(500), 1000, T), 100, "ilerleme %100'de durur");
  esit(Z.ilerlemeYuzdesi({ ...isl(0), baslama: T + 10 * DK }, 1000, T), 0, "saat kayması: eksiye düşmez");
  esit(Z.ilerlemeYuzdesi({ durum: "isleniyor", kg: 600, baslama: T - 15 * DK }, 0, T), 50, "kapasite yoksa 1200 kg/saat (takiliDakika ile aynı)");
  esit([0, 2, 3, 47, 98, 100, 140].map(Z.besBasamak), [0, 5, 5, 45, 100, 100, 100], "%5'lik basamak (sıfırdan büyük değer en az 5)");
  const hatVeri = gunVerisi({ sira: [satir(5, "isleniyor", { kg: 1100, baslama: T - 27 * DK, tahmini: "15:05" }), satir(6, "isleniyor", { kg: 300, baslama: T - 5 * DK })] });
  const hat = Z.hatDurumu(hatVeri, new Map([[5, "Ayşe Öztürk"]]), T);
  esit({ ...hat.islenen, yuzde: undefined }, { id: 5, siraNo: 5, kod: "1005", ad: "Ayşe Öztürk", kg: "1.100 kg", baslama: "14:05", bitis: "15:05", yuzde: undefined }, "şimdi işlenen: sıra no, ad, kg, başlama, tahmini bitiş");
  check(hat.ayricaIslenen === 1, "aynı anda ikinci işlenen sayılır");

  // Haftalık seri: eksik günler 0, yağsız gün randımanı boş, bugün canlı veriden
  const rapor = { gunler: [
    { gun: "2026-11-29", islenen_kg: 3800, yag_kg: 730, yagli_kg: 3800 },
    { gun: "2026-12-01", islenen_kg: 1900, yag_kg: 0, yagli_kg: 0 },
    { gun: "2026-12-05", islenen_kg: 99, yag_kg: 1, yagli_kg: 99 },
  ] };
  esit(Z.haftaAraligi(GUN), R.aralikHesapla(GUN, "hafta"), "grafik aralığı Kayıtlar'ın Son 7 gün aralığı");
  const seri = Z.haftalikSeri(rapor, GUN, { islenen_kg: 3200, yag_kg: 640, yagli_kg: 3200 });
  esit(seri.gunler.map((g) => g.gun), ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"], "her zaman 7 gün, eskiden yeniye");
  esit(seri.gunler.map((g) => g.kg), [3800, 0, 1900, 0, 0, 0, 3200], "eksik günler 0 kg; bugün canlı veriden");
  esit(seri.gunler.map((g) => g.randiman), [O.randiman(3800, 730), "", "", "", "", "", "5"], "yağ yazılmamış gün randımanı boş");
  esit(seri.gunler.map((g) => g.etiket), ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"], "gün adları kısa");
  esit(seri.gunler.map((g) => g.bugun), [false, false, false, false, false, false, true], "yalnız bugün işaretli (ayrı renk)");
  esit(seri.gunler.map((g) => g.yukseklik), [100, 0, 50, 0, 0, 0, 85], "çubuk yükseklikleri %5'lik");
  esit([seri.toplamKg, seri.toplamYazi, seri.ortalama], [8900, "8.900 kg", O.randiman(3800 + 3200, 730 + 640)], "toplam kg ve tartılı ortalama randıman");
  esit(Z.haftalikSeri(null, GUN, null).gunler.map((g) => g.kg), [0, 0, 0, 0, 0, 0, 0], "veri yoksa yedi gün 0");
  check(Z.haftalikSeri(null, GUN, null).ortalama === "", "yağ yoksa ortalama randıman boş");

  // Son işlemler: yeniden eskiye, en çok 8, iptal işaretli
  const islemVeri = gunVerisi({ sira: [
    satir(1, "bitti", { gelis: T - 300 * DK, baslama: T - 280 * DK, bitis: T - 200 * DK, yag_kg: 180, teslim: T - 20 * DK }),
    satir(2, "iptal", { gelis: T - 250 * DK, kg: 600, bitis: T - 34 * DK }),
    satir(3, "isleniyor", { gelis: T - 120 * DK, baslama: T - 27 * DK }),
    satir(4, "sirada", { gelis: T - 12 * DK }),
    satir(5, "sirada", { gelis: T - 12 * DK }),
  ] });
  const olaylar = Z.sonIslemler(islemVeri, new Map([[4, "Ali Yılmaz"]]));
  esit(olaylar.map((o) => o.saat + " " + o.metin), [
    "14:20 Sıra 5 eklendi",
    "14:20 Sıra 4 eklendi · Ali Yılmaz",
    "14:12 Sıra 1 teslim edildi",
    "14:05 Sıra 3 başladı",
    "13:58 Sıra 2 iptal edildi · 600 kg",
    "12:32 Sıra 3 eklendi",
    "11:12 Sıra 1 bitti · 180 lt",
    "10:22 Sıra 2 eklendi",
  ], "son işlemler yeniden eskiye, en çok 8 (aynı dakikada büyük sıra no üstte)");
  esit(olaylar.filter((o) => o.iptal).map((o) => o.metin), ["Sıra 2 iptal edildi · 600 kg"], "yalnız iptal satırı işaretli (kırmızı)");
  check(!olaylar.some((o) => o.metin === "Sıra 2 başladı"), "iptal edilen için başladı yazılmaz");
  esit(Z.sonIslemler(islemVeri, new Map(), 3).length, 3, "üst sınır parametresi");

  // Dikkat: takılı, anahtar, isabet eşiği ve ölçülen hız
  const takiliVeri = gunVerisi({ sira: [satir(1, "isleniyor", { kg: 500, baslama: T - 100 * DK })] });
  const takili = Z.dikkatUyarilari(takiliVeri, "tamam", T);
  check(takili.length === 1 && takili[0].tur === "takili" && O.takiliDakika(takiliVeri.sira[0], 5000, T) >= O.TAKILI_EN_AZ_DK, "takılı sıra: mevcut takiliDakika ≥ TAKILI_EN_AZ_DK");
  check(!Z.dikkatUyarilari(gunVerisi({ sira: [satir(1, "isleniyor", { kg: 500, baslama: T - 60 * DK })] }), "tamam", T).length, "60 dk işlenen takılı sayılmaz");
  for (const d of ["yok", "eski", "kurulmadi"]) {
    const u = Z.dikkatUyarilari(bos, d, T);
    check(u.length === 1 && u[0].tur === "anahtar" && u[0].baglanti.href === "#anahtar", "anahtar durumu " + d + " → uyarı (T1'deki nokta ile aynı kaynak)");
  }
  const bitmis = (adet, kgDeger, dakika) => Array.from({ length: adet }, (_, i) => satir(10 + i, "bitti", { kg: kgDeger, baslama: T - (i + 1) * 100 * DK, bitis: T - (i + 1) * 100 * DK + dakika * DK }));
  const isabetVeri = (n, sapma, sira) => gunVerisi({ isabet: { n, ort_mutlak_dk: sapma, ort_isaretli_dk: sapma }, sira });
  check(!Z.dikkatUyarilari(isabetVeri(9, 121, []), "tamam", T).length, "isabet: n < 10 → uyarı yok");
  check(!Z.dikkatUyarilari(isabetVeri(58, 44, []), "tamam", T).length, "isabet: sapma < 45 → uyarı yok");
  esit(Z.dikkatUyarilari(isabetVeri(10, 45, []), "tamam", T), [], "P7a: bugün yeterli veri (<5 kayıt / <2 saat) yokken isabet uyarısı gösterilmez");
  check(Z.dikkatUyarilari(isabetVeri(10, 45, bitmis(5, 3000, 60)), "tamam", T).length === 1, "isabet eşiği yeterli veri (≥5 kayıt, ≥2 saat) varken tam sınırda uyarır");
  esit(Z.olculenHiz(isabetVeri(58, 121, bitmis(4, 1150, 60))), null, "ölçülen hız: 5'ten az bitmiş sıra → hız yok");
  esit(Z.olculenHiz(isabetVeri(58, 121, bitmis(5, 1150, 20))), null, "ölçülen hız: 5 kayıt ama toplam <2 saat (100 dk) → hız yok");
  esit(Z.olculenHiz(isabetVeri(58, 121, bitmis(5, 1150, 60))), 1150, "ölçülen hız = toplam kg / toplam (bitis − baslama) saati");
  const yavas = Z.dikkatUyarilari(isabetVeri(58, 121, bitmis(5, 1150, 60)), "tamam", T);
  esit(yavas.map(Z.uyariMetni), ["Tahminler tutmuyor: Son 7 günde 58 işlemde ortalama ±121 dk sapma. Bugün ölçülen hız ≈ 1.150 kg/saat, ayar 5.000 kg/saat. Ayarlar ve tarife sayfasından kapasiteyi gözden geçir."], "hız ayardan %50'den fazla farklı → Ayarlar bağlantısı");
  check(yavas[0].baglanti.href === "#ayarlar", "bağlantı #ayarlar (öneri ayarı değiştirmez)");
  const yakin = Z.dikkatUyarilari(isabetVeri(58, 121, bitmis(5, 3000, 60)), "tamam", T);
  check(yakin.length === 1 && !yakin[0].baglanti && yakin[0].metin.includes("≈ 3.000 kg/saat, ayar 5.000 kg/saat"), "hız %50 içinde → hız yazılır, bağlantı yok");
  check(!readFileSync(join(js, "ozet.js"), "utf8").includes("api("), "ozet.js istek atmaz (saf)");

  // Görünüm anahtarı: çıkıştan sağ çıkar, eski ad bir kez aktarılır
  const d1 = new Depo();
  d1.setItem("zs_gorunum", "yeni");
  esit(P.gorunumAktar(d1), "yeni", "eski zs_gorunum değeri okunur");
  esit([d1.getItem("zd_gorunum"), d1.getItem("zs_gorunum")], ["yeni", null], "eski ad yeni ada aktarılır, eskisi silinir");
  const d2 = new Depo();
  d2.setItem("zd_gorunum", "eski");
  d2.setItem("zs_gorunum", "yeni");
  esit([P.gorunumAktar(d2), d2.getItem("zd_gorunum"), d2.getItem("zs_gorunum")], ["eski", "eski", null], "yeni adda değer varsa eski değer üstüne yazmaz");
  esit(P.gorunumAktar(new Depo()), null, "kayıt yoksa null");
  const vm2 = await import("node:vm");
  const gor2 = readFileSync(join(js, "gorunum.js"), "utf8");
  const gorunumCalistir = (arama, kayitli, eskiKayit, depoVer) => {
    const depo = depoVer || new Depo();
    if (eskiKayit) {
      depo.setItem("zs_gorunum", eskiKayit);
    }
    const siniflar = new Set();
    const ctx = {
      URLSearchParams,
      window: { location: { search: arama }, localStorage: depo, setTimeout: () => 0 },
      document: { documentElement: { classList: { add: (c) => siniflar.add(c) } } },
    };
    vm2.runInNewContext(gor2, ctx);
    return { yeni: siniflar.has("yeni-panel"), kayit: depo.getItem("zd_gorunum") };
  };
  esit(gorunumCalistir("", null, "yeni"), { yeni: true, kayit: null }, "YD71: gorunum.js zs_gorunum=yeni ile yeni görünümü açar ve eski anahtarı siler");
  const d3 = new Depo();
  gorunumCalistir("", null, "eski", d3);
  esit([d3.getItem("zd_gorunum"), d3.getItem("zs_gorunum")], [null, null], "YD71: gorunum.js eski görünüm anahtarlarını sessizce siler");
  // cikisYap: zs_ önekli kişisel kayıtlar silinir, zd_gorunum kalır.
  const cikisDepo = new Depo();
  cikisDepo.setItem("zd_gorunum", "yeni");
  cikisDepo.setItem("zs_anahtar_ornek", "GIZLI");
  cikisDepo.setItem("zs_tel_x", "905551112233");
  const eskiWindow = globalThis.window;
  const eskiFetch = globalThis.fetch;
  globalThis.window = { location: { href: "/yaghane/ofis.html" } };
  globalThis.fetch = async () => ({ status: 200, json: async () => ({}) });
  try {
    await O.cikisYap(cikisDepo, "ornek");
  } finally {
    globalThis.window = eskiWindow;
    globalThis.fetch = eskiFetch;
  }
  esit([cikisDepo.getItem("zd_gorunum"), cikisDepo.getItem("zs_anahtar_ornek"), cikisDepo.getItem("zs_tel_x")], ["yeni", null, null], "çıkışta görünüm seçimi kalır, anahtar ve telefon silinir");

  // Sayfa bağlantıları (statik)
  const gj = readFileSync(join(js, "gosterge.js"), "utf8");
  const pj2 = readFileSync(join(js, "panel.js"), "utf8");
  const of2 = readFileSync(join(js, "ofis.js"), "utf8");
  const css2 = readFileSync(join(web, "yaghane/panel.css"), "utf8");
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML/.test(gj + readFileSync(join(js, "ozet.js"), "utf8")), "gösterge satır içi stil ve HTML kullanmaz (CSP)");
  check(pj2.includes('sayfaKabi("ozet", sabahKabi(), gostergeKabi(), kasaGostergeKabi())'), "ana sayfada önce sabah kartları, ardından gösterge ve kasa kurulur");
  check(gj.includes('cubuk.setAttribute("aria-hidden", "true")') || gj.includes('cubuklar.setAttribute("aria-hidden", "true")'), "görsel çubuklar ekran okuyucudan gizli");
  check(gj.includes('el("figure", "panel-hafta")') && gj.includes('el("div", "gizli-etiket")') && gj.includes('tabloKap.append(tablo)'), "grafik <figure> + görünmez tablo");
  check(gj.includes('cubuk.setAttribute("role", "progressbar")') && gj.includes('cubuk.setAttribute("aria-valuenow", String(yuzde))'), "ilerleme çubuğu role=progressbar, aria-valuenow");
  check((gj.match(/api\("\/api\//g) || []).length === 1 && gj.includes('api("/api/yaghane/rapor?bas="') && !/setInterval/.test(gj), "gösterge tek ek istek (rapor), döngüye bağlı değil");
  check(gj.includes("document.hidden"), "sayfa gizliyken haftalık istek atılmaz");
  // YD17.1 (K6 + K7): Canlı sıradaki "Bitti" de bittiYagYaz ile yağ kutusunu açar ve düğmeyi kilitler; bittiYagYaz yine bittiYap'ı çağırır.
  check(/function bittiYap\(s(?:, dugmeEl = null)?\) \{[\s\S]*?return islem\(yol \+ "bitti", kontrol, "Bitti · kod " \+ s\.kod(?:, dugmeEl)?\);/.test(of2) && of2.includes('dugme("Sıkımı bitir", "ana kucuk", () => bittiYapBildir(s, bitti))') && of2.includes('const r = await bittiYap(s, dugmeEl);') && of2.includes("const r = await bittiYap(s, dugmeEl);"), "Bitti · yağı yaz Canlı sıradaki Bitti işlemini aynen çağırır");
  check(/addEventListener\("visibilitychange", \(\) => \{\s+if \(document\.visibilityState === "visible"\) \{\s+yukle\(\);/.test(of2), "görünür olunca bir kez yenilenir");
  for (let i = 0; i <= 100; i += 5) {
    check(css2.includes(".panel-y-" + i + " { height: " + i + "%; }") && css2.includes(".panel-g-" + i + " { width: " + i + "%; }"), "yükseklik/genişlik sınıfı %" + i);
  }
  check(/\.panel-araclar \.ara-kutu \{[^}]*min-width: 180px/.test(css2) && /\.panel-araclar \{[^}]*flex-wrap: wrap/.test(css2), "üst şerit: arama esner (min 180 px), araçlar dar ekranda sarar");
}

// ---------------------------------------------------------------- T3a: kasa / cari kayıt şifrelemesi (sabit vektörler)
{
  const V = JSON.parse(readFileSync(join(root, "tests/sira_web/veri-vektorleri.json"), "utf8"));
  const bayt = (h) => Uint8Array.from(h.match(/../g).map((x) => parseInt(x, 16)));
  const ee = new TextEncoder();
  const sir = bayt(V.sir_hex);
  const anahtar = await A.veriAnahtari(sir, V.kisa_ad);
  // Anahtar türetmeyi kod yolundan bağımsız, doğrudan WebCrypto ile yeniden hesapla.
  const hk = await crypto.subtle.importKey("raw", sir, "HKDF", false, ["deriveBits"]);
  const ham = new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: ee.encode("zeytin-sira"), info: ee.encode("zeytin-sira/veri/" + V.kisa_ad) }, hk, 256));
  esit([...ham].map((b) => b.toString(16).padStart(2, "0")).join(""), V.anahtar_hex, "vektör: veri anahtarı = HKDF(sır, 'zeytin-sira', 'zeytin-sira/veri/' + kısa ad)");
  const hamAnahtar = await crypto.subtle.importKey("raw", ham, { name: "AES-GCM" }, false, ["encrypt"]);
  check(V.vakalar.length >= 4 && V.red.length >= 5, "vektör dosyasında 4 vaka ve 5 red durumu var");
  for (const v of V.vakalar) {
    const c1 = await A.kayitSifrele(anahtar, V.kisa_ad, v.tablo, v.op_id, v.nesne, bayt(v.iv_hex));
    const c2 = await A.kayitSifrele(anahtar, V.kisa_ad, v.tablo, v.op_id, v.nesne, bayt(v.iv_hex));
    esit(c1, v.beklenen, "vektör: aynı girdi → beklenen çıktı (" + v.op_id + ")");
    esit(c2, c1, "vektör: aynı girdi iki kez → aynı çıktı (" + v.op_id + ")");
    esit(JSON.stringify(v.nesne), v.duz_metin, "vektör: düz metin JSON.stringify ile aynı (" + v.op_id + ")");
    esit(v.aad, A.VERI_EK_VERI + "|" + V.kisa_ad + "|" + v.tablo + "|" + v.op_id, "vektör: AAD biçimi (" + v.op_id + ")");
    // Bağımsız yol: ham anahtar + AAD + düz metin ile WebCrypto doğrudan.
    const iv = bayt(v.iv_hex);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: ee.encode(v.aad) }, hamAnahtar, ee.encode(v.duz_metin)));
    const birlesik = new Uint8Array(iv.length + ct.length);
    birlesik.set(iv, 0);
    birlesik.set(ct, iv.length);
    esit("1." + A.b64u(birlesik), v.beklenen, "vektör: bağımsız WebCrypto aynı sonucu verir (" + v.op_id + ")");
    esit(await A.kayitCoz(anahtar, V.kisa_ad, v.tablo, v.op_id, v.beklenen), v.nesne, "vektör: çözülür (" + v.op_id + ")");
    check(/^1\.[A-Za-z0-9_-]+$/.test(v.beklenen) && v.beklenen.length <= 1402, "vektör: biçim '1.' + b64u, dolgu yok (" + v.op_id + ")");
  }
  for (const r of V.red) {
    const a = await A.veriAnahtari(bayt(r.sir_hex), r.kisa_ad);
    esit(await A.kayitCoz(a, r.kisa_ad, r.tablo, r.op_id, r.metin), null, "vektör red: " + r.neden + " → null");
  }
  // T4a: kasa_hareket ve gun_kapanis vakaları eklendi; T3a vakaları ve red durumları aynen kaldı (Java da okur).
  const { createHash } = await import("node:crypto");
  const t3a = createHash("sha256").update(JSON.stringify(V.vakalar.slice(0, 4)) + JSON.stringify(V.red.slice(0, 5))).digest("hex");
  esit(t3a, "f608edee948ffc242d1f47bcc9a68f674e4f25e5fafbe80ee842fb185286a7f2", "vektör: T3a'nın 4 vakası ve 5 red durumu değişmedi");
  const tablolar = new Set(V.vakalar.map((v) => v.tablo));
  check(tablolar.has("kasa_hareket") && tablolar.has("gun_kapanis"), "vektör: kasa_hareket ve gun_kapanis vakaları var");
  const kp = V.vakalar.find((v) => v.tablo === "gun_kapanis");
  esit(kp.op_id, "kapanis|" + "2026-12-05", "vektör: kapanış op_id = 'kapanis|' + gün");
  esit((await A.kayitCoz(anahtar, V.kisa_ad, kp.tablo, kp.op_id, kp.beklenen)).fark_kurus, -5000, "vektör: kapanış farkı kuruş tamsayı (eksi)");
  const tahsilKasa = V.vakalar.find((v) => v.op_id === "op-cari-tahsilat-0001-k");
  check(tahsilKasa && tahsilKasa.nesne.tutar_kurus === V.vakalar[2].nesne.tutar_kurus, "vektör: tahsilatın kasa satırı (op_id + '-k') cari tahsilatıyla aynı tutar");
  check(V.red.filter((r) => r.tablo === "gun_kapanis" || r.tablo === "kasa_hareket" || /kasa|kapanış/.test(r.neden)).length >= 6, "vektör: kasa / kapanış red durumları (en az 6)");
  const ilk = V.vakalar[0];
  const adA = await A.adAnahtari(sir, V.kisa_ad);
  esit(await A.kayitCoz(adA, V.kisa_ad, ilk.tablo, ilk.op_id, ilk.beklenen), null, "ad anahtarı veri kaydını çözemez (ayrı info)");
  esit(await A.adCoz(anahtar, V.kisa_ad, ilk.beklenen), null, "veri anahtarı ad çözücüsüyle açılmaz (ayrı AAD)");
  const adMetni = await A.adSifrele(adA, V.kisa_ad, "Hasan Çelik");
  esit(await A.kayitCoz(anahtar, V.kisa_ad, "uretici", ilk.op_id, adMetni), null, "şifreli ad veri kaydı olarak çözülmez");
  esit(await A.kayitCoz(null, V.kisa_ad, ilk.tablo, ilk.op_id, ilk.beklenen), null, "anahtar yoksa null");
  esit(await A.kayitCoz(anahtar, V.kisa_ad, ilk.tablo, ilk.op_id, "Hasan Çelik"), null, "düz metin null");
  // Rastgele IV'li gerçek kullanım: çözülür; sonuç vektörlerle karşılaştırılmaz (rastgele).
  const gercek = await A.kayitSifrele(anahtar, V.kisa_ad, "cari_hareket", "op-gercek-0001", { tur: "TAHSILAT", tutar_kurus: 235000, yon: "A" });
  esit(await A.kayitCoz(anahtar, V.kisa_ad, "cari_hareket", "op-gercek-0001", gercek), { tur: "TAHSILAT", tutar_kurus: 235000, yon: "A" }, "rastgele IV ile şifrelenen kayıt çözülür");
  const SUNUCU_VERI = /^1\.[A-Za-z0-9_-]{38,1400}$/;
  check(SUNUCU_VERI.test(gercek), "şifreli kayıt sunucunun kabul ettiği biçimde");
  let uzun = null;
  try {
    await A.kayitSifrele(anahtar, V.kisa_ad, "uretici", "op-uzun-0001", { not: "x".repeat(A.VERI_EN_COK_BAYT) });
  } catch (e) {
    uzun = e;
  }
  check(uzun !== null, "1000 bayttan uzun kayıt şifrelenmez (sunucu sınırı aşılmasın)");
  const enUzun = await A.kayitSifrele(anahtar, V.kisa_ad, "uretici", "op-uzun-0002", { n: "x".repeat(A.VERI_EN_COK_BAYT - 8) });
  check(SUNUCU_VERI.test(enUzun), "en uzun izinli kayıt sunucu sınırına (1400) sığar: " + enUzun.length);
  // cihazAnahtari veri anahtarını da verir (ofis bu anahtarla kasa ve cariyi açar).
  const O = await import(join(js, "ortak.js"));
  const d = new Depo();
  const parola = A.parolaYaz(sir);
  d.setItem("zs_anahtar_" + V.kisa_ad, parola);
  globalThis.window = globalThis.window || { sessionStorage: new Depo() };
  const c = await O.cihazAnahtari(d, V.kisa_ad, await A.iz(sir, V.kisa_ad));
  esit(c.durum, "tamam", "cihaz anahtarı yüklenir");
  esit(await A.kayitCoz(c.veri, V.kisa_ad, ilk.tablo, ilk.op_id, ilk.beklenen), ilk.nesne, "cihazAnahtari().veri vektörü çözer");
}

// ---------------------------------------------------------------- T3a: cari.js saf hesaplar (kuruş)
{
  const Cr = await import(join(js, "cari.js"));
  // Para yazımı ve okuma: kuruş tamsayı.
  esit([Cr.tlYaz(235000), Cr.tlYaz(5), Cr.tlYaz(123456789), Cr.tlYaz(0), Cr.tutarYaz(-50000)], ["2.350 TL", "0,05 TL", "1.234.567,89 TL", "0 TL", "−500"], "TL biçimi (\"2.350 TL\")");
  esit([Cr.bakiyeYaz(235000), Cr.bakiyeYaz(-50000), Cr.bakiyeYaz(0)], ["2.350 borçlu", "500 alacaklı", "0"], "bakiye biçimi borçlu/alacaklı");
  esit([Cr.bakiyeCumlesi(235000), Cr.bakiyeCumlesi(-50000), Cr.bakiyeCumlesi(0)], ["2.350 TL borçlu", "500 TL alacaklı", "Borcu yok"], "bakiye cümlesi");
  esit(["3.000", "3.000,50", "2350", "2350,5", "", " 1.234.567 TL ", "0,05"].map(Cr.kurusOku), [300000, 300050, 235000, 235050, 0, 123456700, 5], "kuruş okuma");
  esit(["-5", "3.5", "3,555", "abc", "1.23"].map(Cr.kurusOku), [null, null, null, null, null], "geçersiz TL null");
  esit([Cr.sikimUcretiKurus(850, 5), Cr.sikimUcretiKurus(800, 5), Cr.sikimUcretiKurus(1033.5, 4.35), Cr.sikimUcretiKurus(850, null)], [425000, 400000, 449573, null], "sıkım ücreti kuruş (kg × fiyat, kuruşa yuvarlı)");
  check(Number.isInteger(Cr.sikimUcretiKurus(333.3, 4.1)), "sıkım ücreti her zaman tamsayı kuruş");

  // Görseldeki üretici kartı: ekstre ve bakiye (ters kayıt, yağ ile ödeme, teneke).
  const g = (gun) => Date.parse("2026-" + gun + "T10:00:00+03:00");
  let id = 0;
  const hr = (gun, nesne, ek = {}) => ({ id: ++id, uretici_id: 7, zaman: g(gun), silindi: 0, ters_id: null, ...nesne, ...ek });
  const hareketler = [
    hr("11-22", { tur: "SIKIM", tutar_kurus: 400000, yon: "B", aciklama: "Sıkım ücreti · Sıra 12 · 800 kg × 5 TL", kg: 800, yag: 170, ucret_sekli: "para" }),
    hr("11-22", { tur: "TAHSILAT", tutar_kurus: 400000, yon: "A", sekil: "nakit", aciklama: "Nakit tahsilat" }),
    hr("11-29", { tur: "SIKIM", tutar_kurus: 0, yon: "B", aciklama: "Sıkım · Sıra 8 · 800 kg · yağ ile ödendi (13,6 lt)", kg: 800, yag: 170, ucret_sekli: "yag", hak_lt: 13.6 }),
    hr("12-01", { tur: "TAHSILAT", tutar_kurus: 50000, yon: "A", sekil: "nakit", aciklama: "Tahsilat (nakit) — yanlış girildi" }),
  ];
  const ters = Cr.tersKaydi(hareketler[3], "yanlış kişi", "01.12");
  esit([ters.nesne.tur, ters.nesne.tutar_kurus, ters.nesne.yon, ters.nesne.sebep], ["DUZELTME", 50000, "B", "yanlış kişi"], "ters kayıt: aynı tutar, ters yön, sebep");
  hareketler.push(hr("12-01", ters.nesne, { ters_id: hareketler[3].id }));
  hareketler.push(hr("12-04", { tur: "SIKIM", tutar_kurus: 425000, yon: "B", aciklama: "Sıkım ücreti · Sıra 4 · 850 kg × 5 TL", kg: 850, yag: 180, ucret_sekli: "para" }));
  hareketler.push(hr("12-04", { tur: "TENEKE", tutar_kurus: 110000, yon: "B", aciklama: "Teneke · 11 adet" }));
  hareketler.push(hr("12-04", { tur: "TAHSILAT", tutar_kurus: 300000, yon: "A", sekil: "nakit", aciklama: "Nakit tahsilat" }));
  // Geri alınmış teslimin satırı (silindi) ekstreye ve bakiyeye girmez.
  hareketler.push(hr("12-04", { tur: "SIKIM", tutar_kurus: 999900, yon: "B", aciklama: "geri alındı" }, { silindi: 1 }));
  const ek = Cr.ekstre(hareketler);
  esit(ek.map((s) => Cr.bakiyeYaz(s.bakiye)), ["4.000 borçlu", "0", "0", "500 alacaklı", "0", "4.250 borçlu", "5.350 borçlu", "2.350 borçlu"], "ekstre yürüyen bakiye (görseldeki gibi)");
  esit(ek.map((s) => [s.borc, s.alacak]), [[400000, null], [null, 400000], [null, null], [null, 50000], [50000, null], [425000, null], [110000, null], [null, 300000]], "ekstre borç / alacak sütunları");
  esit(Cr.bakiye(hareketler), { kurus: 235000, eksik: 0 }, "bakiye kuruş hassasiyetinde: 2.350 B");
  check(ek[4].ters && ek[3].duzeltildi === ek[4].h.id, "ters kayıt işaretli; düzeltilen satır düzeltmeyi gösterir");
  esit(Cr.islemMetni(ek[4].h), "Düzeltme: 01.12 tahsilatın tersi (sebep: yanlış kişi)", "düzeltme satırı metni (sebep)");
  check(!ek.some((s) => s.h.silindi), "silinmiş (geri alınan) satır ekstrede yok");
  esit(Cr.bakiye(hareketler.filter((h) => h.id !== 5)).kurus, 185000, "ters kaydı olmayan düzeltilmiş tahsilat bakiyeyi düşürür (kontrol)");
  esit(Cr.ekstreSuz(ek, "sikimlar").length, 4, "süzgeç: sıkımlar (sıkım + teneke)");
  esit(Cr.ekstreSuz(ek, "odemeler").length, 3, "süzgeç: ödemeler");
  esit(Cr.ekstreSuz(ek, "duzeltmeler").map((s) => s.h.id), [4, 5], "süzgeç: düzeltmeler (ters kayıt ve düzeltilen)");
  esit(Cr.ekstreSuz(ek, "hepsi").length, 8, "süzgeç: hepsi");
  esit(Cr.tersKaydi(ek[4].h, "tekrar", "").hata !== undefined, true, "düzeltme kaydı düzeltilmez");
  esit(Cr.tersKaydi(hareketler[0], "  ", "").hata !== undefined, true, "sebep zorunlu");
  esit(Cr.tersKaydi(hareketler[8], "sebep var", "").hata !== undefined, true, "geri alınmış satır düzeltilmez");
  const coz = [...hareketler, { id: 99, uretici_id: 7, zaman: g("12-05"), cozulemedi: true }];
  esit(Cr.bakiye(coz), { kurus: 235000, eksik: 1 }, "çözülemeyen satır sayılır ama tutara girmez (eksik uyarısı)");
  // Üretici kartı özetleri.
  const oz = Cr.ureticiOzeti(hareketler, g("12-05"));
  esit([...Cr.okunamayanHaritasi([{ id: 1, uretici_id: 7, cozulemedi: true }, { id: 2, uretici_id: 7, cozulemedi: true, silindi: 1 }, { id: 3, uretici_id: 8, tutar_kurus: 5, yon: "B" }])], [[7, 1]], "borcu bilinmeyen üretici (okunamayan satır)");
  esit(Cr.ayniAdliUreticiler([{ id: 1, ad: "DENEME YILDIRIM" }, { id: 2, ad: "Deneme Yıldırımlı" }, { id: 3, ad: "x", cozulemedi: true }], " deneme  yıldırım ").map((u) => u.id), [1], "aynı ad: harf ve boşluk duyarsız, parça eşleşmez");
  esit([oz.bakiye, oz.sikim, oz.kg, oz.yag, oz.randiman, oz.para, oz.yagIle, oz.hakYag, oz.sezon], [235000, 3, 2450, 520, 4.7, 2, 1, 13.6, 2026], "üretici kartı: bakiye, 3 sıkım, 2.450 kg, 520 lt, ort. randıman 4,7, 2 para · 1 yağ, hak 13,6 lt");
  esit([Cr.odemeSekliYazi(oz), Cr.uzunTarih(oz.sonOdeme)], ["2 kez parayla · 1 kez yağla", "4 Aralık"], "ödeme şekli ve son ödeme (düzeltilen tahsilat sayılmaz)");
  esit([Cr.sezonBaslangici(g("12-04")).yil, Cr.sezonBaslangici(Date.parse("2027-03-01T10:00:00+03:00")).yil, Cr.sezonBaslangici(Date.parse("2026-08-31T10:00:00+03:00")).yil, Cr.sezonBaslangici(Date.parse("2026-09-01T00:30:00+03:00")).yil], [2026, 2026, 2025, 2026], "sezon 1 Eylül'de başlar (Türkiye saati)");
  esit(Cr.ureticiOzeti(hareketler, Date.parse("2027-09-05T10:00:00+03:00")).sikim, 0, "yeni sezonda sıkım sayısı sıfırlanır, bakiye sürer");

  // Teslim: ücret şekilleri, karışık, indirim, teneke, yağ dağıtımı, ödeme denetimi.
  const temel = { kg: 850, ucretKg: 5, yag: 180, hakYag: 14.4, hakOrani: 8 };
  const para = Cr.ucretHesabi({ ...temel, sekil: "para" });
  esit([para.tarifeKurus, para.paraKurus, para.yagOdeme, para.teslimYag, para.uygulananKgUcret, para.tarifeAlti, para.hatalar.length], [425000, 425000, 0, 180, 5, false, 0], "para ile: 850 kg × 5 = 4.250 TL");
  const yagIle = Cr.ucretHesabi({ ...temel, sekil: "yag" });
  esit([yagIle.paraKurus, yagIle.yagOdeme, yagIle.teslimYag, yagIle.uygulananKgUcret, yagIle.tarifeAlti], [0, 14.4, 165.6, 5, false], "yağ ile: %8 hak yağı 14,4 lt, teslim 165,6 lt, tarife altı değil");
  esit(Cr.ucretHesabi({ ...temel, hakYag: null, sekil: "yag" }).yagOdeme, 14.4, "hak yağı dondurulmamışsa orandan hesaplanır");
  const karisik = Cr.ucretHesabi({ ...temel, sekil: "karisik", yagLt: 7.2 });
  esit([karisik.paraKurus, karisik.yagOdeme, karisik.teslimYag, karisik.uygulananKgUcret, karisik.tarifeAlti], [212500, 7.2, 172.8, 5, false], "karışık: 7,2 lt yağ + kalan 2.125 TL para");
  const indirim = Cr.ucretHesabi({ ...temel, sekil: "para", indirimKurus: 25000 });
  esit([indirim.paraKurus, indirim.indirimKurus, indirim.uygulananKgUcret, indirim.tarifeAlti], [400000, 25000, 4.71, true], "indirim 250 TL: uygulanan 4,71 TL/kg → tarife altı");
  const kIndirim = Cr.ucretHesabi({ ...temel, sekil: "karisik", yagLt: 7.2, indirimKurus: 25000 });
  esit([kIndirim.paraKurus, kIndirim.uygulananKgUcret, kIndirim.tarifeAlti], [187500, 4.71, true], "karışık + indirim: indirim para kısmından düşer, uygulanan ücret düşer");
  check(Cr.ucretHesabi({ ...temel, hakYag: null, hakOrani: null, sekil: "yag" }).hatalar.length === 1, "hak oranı yoksa yağ ile ödeme hatası");
  check(Cr.ucretHesabi({ ...temel, sekil: "karisik", yagLt: 14.4 }).hatalar.length === 1, "karışıkta litre hak yağından küçük olmalı");
  check(Cr.ucretHesabi({ ...temel, sekil: "karisik", yagLt: 0 }).hatalar.length === 1, "karışıkta litre 0 olamaz");
  check(Cr.ucretHesabi({ ...temel, sekil: "para", indirimKurus: 500000 }).hatalar.length === 1, "indirim ücretten büyük olamaz");
  check(Cr.ucretHesabi({ ...temel, sekil: "yag", indirimKurus: 100 }).hatalar.length === 1, "yağ ile ödemede para indirimi yok");
  const ucretsiz = Cr.ucretHesabi({ ...temel, ucretKg: null, sekil: "para" });
  esit([ucretsiz.paraKurus, ucretsiz.uygulananKgUcret, ucretsiz.tarifeAlti, ucretsiz.hatalar.length], [0, null, false, 0], "ücret tanımsızsa para yok, tarife denetimi yok");
  esit(Cr.ucretHesabi({ kg: 333.3, ucretKg: 4.1, yag: 70, sekil: "para", indirimKurus: 0 }).uygulananKgUcret, 4.1, "yuvarlama tarife altı uyarısı üretmez");
  const amb = Cr.ambalajHesabi(11, 0, 10000, null);
  esit([amb.toplamKurus, amb.tenekeKurus, amb.fiyatYok], [110000, 110000, false], "11 teneke × 100 TL = 1.100 TL");
  esit([Cr.ambalajHesabi(2, 3, 10000, 4000).toplamKurus, Cr.ambalajHesabi(0, 1, 10000, null).fiyatYok], [32000, true], "teneke + bidon; fiyatı olmayan kap uyarısı");
  esit(Cr.yagDagitimi({ teneke: 11, bidon: 0, kendi: "4", emanet: "0" }, 180), { toplam: 180, fark: 0, tamam: true }, "11 × 16 lt + 4 lt = 180 lt: yağın tamamı dağıtıldı");
  esit(Cr.yagDagitimi({ teneke: 10, bidon: 1, kendi: "0,6", emanet: "0" }, 165.6).tamam, true, "yağ ile ödemede hak yağı düşülmüş yağ dağıtılır");
  esit(Cr.yagDagitimi({ teneke: 11, bidon: 0, kendi: "3", emanet: "0" }, 180), { toplam: 179, fark: 1, tamam: false }, "eksik dağıtım yakalanır");
  // Görseldeki hesap özeti: 4.250 + 1.100 + 0 = 5.350; nakit 3.000 + veresiye 2.350.
  const oz2 = Cr.hesapOzeti(para.paraKurus, amb.toplamKurus, 0, { nakit: 300000, kart: 0, havale: 0, veresiye: 235000 });
  esit([oz2.toplam, oz2.alinan, oz2.veresiye, oz2.tamam, oz2.yeniBakiye], [535000, 300000, 235000, true, 235000], "hesap özeti: toplam 5.350, alınan 3.000, cariye 2.350");
  check(!Cr.hesapOzeti(425000, 110000, 0, { nakit: 300000, veresiye: 200000 }).tamam, "ödenen + veresiye tutmazsa düğme pasif");
  esit(Cr.hesapOzeti(425000, 0, 100000, Cr.tamamiOdeme(525000, "nakit")).tamam, true, "önceki borç da toplama girer; tamamı nakit");
  esit(Cr.tamamiOdeme(535000, "veresiye"), { nakit: 0, kart: 0, havale: 0, veresiye: 535000 }, "tamamı veresiye");
  const alacakli = Cr.hesapOzeti(0, 0, -60000, {});
  esit([alacakli.toplam, alacakli.veresiye, alacakli.tamam], [-60000, -60000, true], "üretici alacaklıysa ödeme alınmaz, alacak cariye kalır");
  check(!Cr.hesapOzeti(0, 0, -60000, { nakit: 100 }).tamam, "alacaklı üreticiden ödeme alınmaz");
  const karma = Cr.hesapOzeti(425000, 110000, 0, { nakit: 100000, kart: 150000, havale: 50000, veresiye: 235000 });
  check(karma.tamam && karma.alinan === 300000, "nakit + kart + havale + veresiye birlikte");
  // Teslim satırları: bunlar boş cariye yazılınca bakiye 2.350 B olur.
  const satir = Cr.teslimHareketleri({ siraNo: 4, kg: 850, ucretKg: 5, yag: 180, ucret: para, ambalaj: amb, dagitim: { kendi: 4, emanet: 0 }, odeme: oz2 });
  esit(satir.map((x) => [x.tur, x.tutar_kurus, x.yon, x.sekil]), [["SIKIM", 425000, "B", null], ["TENEKE", 110000, "B", null], ["TAHSILAT", 300000, "A", "nakit"]], "teslim satırları: sıkım, teneke, nakit (veresiye satır açmaz)");
  esit(satir[0].aciklama, "Sıkım ücreti · Sıra 4 · 850 kg × 5 TL", "sıkım açıklaması");
  esit([satir[0].kendi_lt, satir[0].emanet_lt, satir[0].ucret_sekli], [4, undefined, "para"], "kendi kabı litresi sıkım satırında (emanet yoksa yazılmaz)");
  esit(Cr.bakiye(satir.map((x, i) => ({ ...x, id: i + 1, uretici_id: 1, zaman: 1 }))).kurus, 235000, "teslimden sonra ekstrede 2.350 B");
  const yagSatir = Cr.teslimHareketleri({ siraNo: 8, kg: 800, ucretKg: 5, yag: 170, ucret: Cr.ucretHesabi({ kg: 800, ucretKg: 5, yag: 170, hakYag: 13.6, sekil: "yag" }), ambalaj: Cr.ambalajHesabi(0, 0, null, null), dagitim: { emanet: 20 }, odeme: Cr.hesapOzeti(0, 0, 0, {}) });
  esit([yagSatir.length, yagSatir[0].tutar_kurus, yagSatir[0].aciklama, yagSatir[0].emanet_lt], [1, 0, "Sıkım · Sıra 8 · 800 kg · yağ ile ödendi (13,6 lt)", 20], "yağ ile ödeme: tutarsız sıkım satırı; emanet not olarak");
  const iSatir = Cr.teslimHareketleri({ siraNo: 5, kg: 850, ucretKg: 5, yag: 180, ucret: indirim, ambalaj: Cr.ambalajHesabi(0, 2, 10000, 4000), indirimSebep: "eski müşteri", odeme: { kart: 408000 } });
  esit([iSatir[0].tutar_kurus, iSatir[0].aciklama, iSatir[1].aciklama, iSatir[2].sekil, iSatir[0].uygulanan_kg], [400000, "Sıkım ücreti · Sıra 5 · 850 kg × 5 TL · indirim 250 TL (eski müşteri)", "Bidon · 2 adet", "kart", 4.71], "indirimli teslim: sebep açıklamada, bidon, kart");
  // Elle tahsilat ve üretici kaydı.
  esit(Cr.tahsilatKaydi(235000, "havale", "hasat sonu").nesne, { tur: "TAHSILAT", tutar_kurus: 235000, yon: "A", sekil: "havale", aciklama: "Havale / EFT tahsilat — hasat sonu" }, "elle tahsilat");
  check(Cr.tahsilatKaydi(0, "nakit").hata && Cr.tahsilatKaydi(100, "cek").hata, "geçersiz tahsilat");
  esit(Cr.ureticiKaydi("  Hasan   Çelik ", "Yukarıköy", "").nesne, { ad: "Hasan Çelik", koy: "Yukarıköy", not: "" }, "üretici kaydı (telefon alanı yok)");
  check(!("telefon" in Cr.ureticiKaydi("Hasan", "", "").nesne), "üretici kaydında telefon yok");
  check(Cr.ureticiKaydi("H", "", "").hata, "ad zorunlu");
  // Borçlular, arama, öneri.
  const ur = [{ id: 7, ad: "Hasan Çelik", koy: "Yukarıköy" }, { id: 8, ad: "Ayşe Demir", koy: "Ortahan" }, { id: 9, ad: "Hasan Çelik", koy: "Aşağıköy" }, { id: 10, ad: "Ali Kaya", koy: "" }];
  const bor = Cr.borclular(ur, [...hareketler, { id: 50, uretici_id: 8, zaman: 1, tur: "SIKIM", tutar_kurus: 500000, yon: "B" }, { id: 51, uretici_id: 10, zaman: 1, tur: "TAHSILAT", tutar_kurus: 1000, yon: "A" }]);
  esit([bor.liste.map((x) => x.uretici.id), bor.toplam], [[8, 7], 735000], "borçlular büyükten küçüğe, toplam veresiye (alacaklı sayılmaz)");
  esit(Cr.ureticiAra(ur, "celik").map((u) => u.id), [7, 9], "Türkçe duyarsız arama");
  esit(Cr.ureticiAra(ur, "ortahan").map((u) => u.id), [8], "köye göre arama");
  esit(Cr.ureticiAra(ur, "").length, 4, "boş arama hepsi");
  esit(Cr.ureticiOner(ur, "AYŞE DEMİR", null).id, 8, "sıradaki addan öneri (tek eşleşme)");
  esit(Cr.ureticiOner(ur, "Hasan Çelik", null), null, "aynı adlı iki üretici: öneri yok");
  esit(Cr.ureticiOner(ur, "Hasan Çelik", 9).id, 9, "sıraya yazılmış üretici önce gelir");
  esit(Cr.ureticiOner(ur, "", null), null, "isimsiz sıra: öneri yok");
  const cj = readFileSync(join(js, "cari.js"), "utf8");
  check(!/document|window|localStorage|fetch\(/.test(cj), "cari.js saf (DOM, depolama ve ağ yok)");
  check(!/toFixed\(|parseFloat\(/.test(cj), "cari.js'te ondalıklı TL ara değeri yok");
}

// ---------------------------------------------------------------- T3a: menü koşulu, yönlendirme, fiş, ekranların statik denetimi
{
  const P = await import(join(js, "panel-menu.js"));
  const acik = { kasa_acik: true };
  const gruplar = P.menuGruplari(P.gorunurOgeler(P.MENU, acik)).map((g) => g.grup + ":" + g.ogeler.map((o) => P.ogeAdi(o, acik)).join("|"));
  esit(gruplar.slice(0, 3), ["Günlük iş:Ana sayfa|Yeni müşteri|Canlı sıra|Teslim ve tahsilat|Bitenler", "Para:Veresiye defteri", "Müşteri ve stok:Üreticiler"], "kasa açık: Teslim ve tahsilat + MÜŞTERİ grubu");
  esit(P.MENU.find((o) => o.id === "cari").rozet, "borclu", "Cari hesaplar rozeti borçlu sayısı");
  esit([P.sayfaBasligi("teslim", acik), P.sayfaBasligi("teslim", { kasa_acik: false }), P.sayfaBasligi("teslim")], ["Teslim ve tahsilat", "Teslim bekleyenler", "Teslim bekleyenler"], "başlık ayara göre");
  esit(P.sayfaCoz("#teslim/12", acik), { sayfa: "teslim-et", eylem: null, kimlik: 12 }, "#teslim/12 → teslim ekranı");
  esit(P.sayfaCoz("#uretici/7", acik), { sayfa: "uretici", eylem: null, kimlik: 7 }, "#uretici/7 → üretici kartı");
  esit(P.sayfaCoz("#uretici/7", { kasa_acik: false }), { sayfa: "ozet", eylem: null }, "kasa kapalıyken üretici kartı açılmaz");
  esit(P.sayfaCoz("#cari", { kasa_acik: 0 }), { sayfa: "ozet", eylem: null }, "kasa kapalıyken #cari Gösterge paneline");
  esit(P.sayfaCoz("#cari"), { sayfa: "cari", eylem: null }, "ayar henüz yokken adres korunur (veri gelince yeniden çözülür)");
  esit(P.sayfaCoz("#teslim/abc", acik), { sayfa: "ozet", eylem: null }, "bozuk kimlik varsayılana");
  esit([P.anaSayfa("teslim-et"), P.anaSayfa("uretici"), P.anaSayfa("ayarlar")], ["teslim", "cari", "ayarlar"], "kimlikli sayfada seçili menü öğesi");
  esit(P.rozetSayilari(null, { borclu: 18 }).borclu, 18, "borçlu rozeti kasa.js'ten");
  // Fiş: hesap yoksa teslim edilmemişte sıkım fişi seçenekleri basar; teslim edilmişte tahmin yazmaz ("Ödeme bilgisi yok").
  const temel = { fabrika: "F", kisaAd: "f", siraNo: 4, kod: "5512", ad: "Hasan Çelik", kap: "kasa", kasa: 25, kg: 850, yag: 180, birim: "litre", asit: 0.4, hakYag: 0, ucretKg: 5, teslim: null, zaman: Date.parse("2026-12-04T13:40:00+03:00") };
  const eski = F.sonucFisSatirlari(temel).map((x) => x.metin);
  check(eski.includes("Parayla: 4.250 TL · size 180 lt") && !eski.includes("HESAP"), "teslim edilmemiş hesapsız sıkım fişi para seçeneğini basar");
  const teslimliEski = F.sonucFisSatirlari({ ...temel, teslim: Date.parse("2026-12-04T14:15:00+03:00") }).map((x) => x.metin);
  check(!teslimliEski.some((m) => m.startsWith("Parayla:") || m.startsWith("Ödenecek:")) && teslimliEski.includes("Ödeme bilgisi yok") && teslimliEski.some((m) => m.startsWith("Teslim saati:")), "teslim edilmiş hesapsız yeniden basımda tahmin yazılmaz, 'Ödeme bilgisi yok' ve teslim saati yazar");
  const yeni = F.sonucFisSatirlari({ ...temel, hesap: { sikimYazi: "Sıkım ücreti (850 kg × 5 TL)", sikimKurus: 425000, yagOdeme: 0, indirimKurus: 0, ambalaj: [{ ad: "Teneke (11 adet)", kurus: 110000 }], oncekiKurus: 0, toplamKurus: 535000, odemeler: [{ ad: "Nakit", kurus: 300000 }], cariyeKurus: 235000, yeniBakiyeKurus: 235000 } }).map((x) => x.metin);
  for (const m of ["Sıkım ücreti (850 kg × 5 TL): 4.250 TL", "Teneke (11 adet): 1.100 TL", "Toplam: 5.350 TL", "Nakit alınan: 3.000 TL", "Veresiye yazılan: 2.350 TL", "Güncel bakiye: 2.350 borçlu"]) {
    check(yeni.includes(m), "tutarlı fiş satırı: " + m);
  }
  check(!yeni.includes("Ödenecek: 4.250 TL"), "tutarlı fişte eski 'Ödenecek' satırı tekrar etmez");
  const ek = { fabrika: "F", ad: "Hasan Çelik", koy: "Yukarıköy", sezon: 2026, zaman: 1, satirlar: [{ tarih: "04.12", islem: "Nakit tahsilat", borc: null, alacak: 300000, bakiye: 235000, ters: false }, { tarih: "05.12", islem: "Düzeltme", borc: 50000, alacak: null, bakiye: 285000, ters: true }], bakiye: 285000 };
  const e58 = F.ekstreFisSatirlari(ek).map((x) => x.metin);
  check(e58.includes("HESAP DÖKÜMÜ") && e58.includes("Alacak 3.000 · Bakiye 2.350 borçlu") && e58.includes("05.12 ↺ Düzeltme") && e58.includes("2.850 borçlu"), "58 mm ekstre satırları");
  esit(F.a4EkstreSatirlari(ek).map((x) => [x.hucreler.join("|"), x.ters]), [["04.12|Nakit tahsilat|—|3.000|2.350 borçlu", false], ["05.12|Düzeltme|500|—|2.850 borçlu", true]], "A4 ekstre satırları");
  // Ekranların statik denetimi (CSP, şifreleme, telefon yok).
  const kj = readFileSync(join(js, "kasa.js"), "utf8");
  const pj3 = readFileSync(join(js, "panel.js"), "utf8");
  const oj3 = readFileSync(join(js, "ofis.js"), "utf8");
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML/.test(kj), "kasa ekranları satır içi stil ve HTML kullanmaz (CSP)");
  check(/kayitSifrele\(veriAnahtari\(\)/.test(kj) && /kayitCoz\(veriAnahtari\(\)/.test(kj), "kasa ekranları veri anahtarıyla şifreler ve çözer");
  check(!/y-tel|tel:|"tel"|telefon:|telefon =/i.test(kj), "kasa ekranlarında telefon alanı yok (yalnız 'tutulmaz' notu)");
  check(!/localStorage|sessionStorage/.test(kj), "çözülmüş cari tarayıcı deposuna yazılmaz");
  check(kj.includes("Kasa ve cari için fabrika parolası gerekli") && kj.includes('"#anahtar"'), "anahtar yoksa kilit ve #anahtar bağlantısı");
  check(kj.includes("Basılı yedeğiniz var mı?"), "kasayı açmadan önce onay metni");
  check(/function kasaliTeslimMi\(\) \{\n  return document\.documentElement\.classList\.contains\("yeni-panel"\) && Boolean\(durum\.veri && durum\.veri\.ayar\.kasa_acik\);/.test(oj3), "teslim ekranı yalnız yeni görünüm + kasa açıkken; yoksa bugünkü teslim");
  check(oj3.includes('const kontrol = { bitis: s.bitis, kg: s.kg, yag_kg: s.yag_kg };') &&
    oj3.includes('islem(yol + "teslim", kontrol, "Teslim · kod " + s.kod, b);'), "kasasız teslim para alanı taşımadan görülen sonucu doğrular");
  check(pj3.includes('sayfaKabi("ayarlar", p.ayarForm, kasaAyarKabi())'), "Ayarlar sayfasında Kasa ve cari kartı");
  const css3 = readFileSync(join(web, "yaghane/panel.css"), "utf8");
  check(/\.panel-ekstre-tablo tr\.ters td\.islem \{[^}]*font-style: italic/.test(css3), "ters kayıt satırı italik");
  const korunan = ["havuzcu.html", "tv.html", "js/havuzcu.js", "js/tv.js"].map((f) => readFileSync(join(web, "yaghane", f), "utf8")).join("");
  check(!/kasa\.js|cari\.js/.test(korunan), "havuzcu ve TV ekranları kasaya bağlanmadı");
  const hj36 = readFileSync(join(web, "yaghane/js/havuzcu.js"), "utf8");
  check(hj36.includes('"Teslim ofiste"') && hj36.includes('" kişi var · yine de başlat"'), "YD36: havuzcuda kasa açıkken teslim yok, Başlat önündekileri sorar");
}

// ---------------------------------------------------------------- T4a: kasa hesabı (saf; ortak örnek kasa-ornek.json)
{
  const KH = await import(join(js, "kasaHesap.js"));
  const ornek = JSON.parse(readFileSync(join(root, "tests/sira_web/kasa-ornek.json"), "utf8"));
  // Devir zinciri: her günün devri bir önceki günün SAYILAN nakdi; iptal ve kartlı masraf nakde girmez.
  esit(KH.devirZinciri(ornek.acilis_devri_kurus, ornek.gunler), ornek.beklenen.zincir, "örnek: devir zinciri (açılış devri → 4 gün)");
  const son = ornek.gunler[ornek.gunler.length - 1];
  const t = KH.gunToplami(son.satirlar);
  const b = ornek.beklenen.son_gun_toplami;
  esit([t.giris, t.cikis, t.kategoriler, t.net, t.iptal], [b.giris, b.cikis, b.kategoriler, b.net, b.iptal], "örnek: son günün toplamları (ödeme şekli, kategori, net, iptal)");
  // Gün sonu: kapanış için devir önceki kapanıştan, kapanış yoksa açılış devri.
  const kapanislar = ornek.beklenen.zincir.slice(0, 3).map((z) => ({ gun: z.gun, sayilan_kurus: z.sayilan }));
  esit(KH.devirBul(kapanislar, son.gun), { gun: "2026-12-04", cozulemedi: false, devir: 400000 }, "devir = bir önceki kapanışın sayılan nakdi");
  esit(KH.devirBul(kapanislar, "2026-12-03"), { gun: "2026-12-02", cozulemedi: false, devir: 290000 }, "devir: seçilen günden önceki en yeni kapanış (aynı gün sayılmaz)");
  esit(KH.devirBul([], son.gun), null, "hiç kapanış yok: açılış devri gerekir (null)");
  esit(KH.devirBul([{ gun: "2026-12-04", cozulemedi: true }], son.gun), { gun: "2026-12-04", cozulemedi: true, devir: null }, "önceki kapanış çözülemezse devir bilinmez (yanlış hesap yok)");
  esit(KH.kasadakiNakit(KH.devirBul(kapanislar, son.gun), t), 420000, "kasadaki nakit (tahmini) = devir + nakit giriş − nakit çıkış");
  esit(KH.kasadakiNakit(null, t), null, "devir yoksa tahmini nakit gösterilmez");
  const k = KH.kapanisNesnesi({ devir: 400000, acilis: false, toplam: t, sayilan: son.sayilan_kurus, kart: son.kart_kurus, havale: son.havale_kurus, not: "" });
  esit([k.hata, k.fark], ["Fark var; not zorunlu.", -5000], "fark ≠ 0: not zorunlu");
  const k2 = KH.kapanisNesnesi({ devir: 400000, acilis: false, toplam: t, sayilan: 415000, kart: 425000, havale: 500000, not: " 50 TL  bozuk para eksik " });
  esit(k2.nesne, { devir_kurus: 400000, nakit_giris_kurus: 300000, nakit_cikis_kurus: 280000, beklenen_kurus: 420000, sayilan_kurus: 415000, kart_kurus: 425000, havale_kurus: 500000, fark_kurus: -5000, not: "50 TL bozuk para eksik", acilis: false }, "kapanış içeriği (kuruş tamsayı, not temiz)");
  const k3 = KH.kapanisNesnesi({ devir: 290000, acilis: true, toplam: KH.gunToplami(ornek.gunler[0].satirlar), sayilan: 290000, kart: 0, havale: 0, not: "" });
  esit([k3.hata, k3.fark, k3.nesne.acilis], [undefined, 0, true], "açılış devriyle ilk kapanış; fark 0 iken not gerekmez");
  esit(KH.kapanisNesnesi({ devir: 1.5, toplam: t, sayilan: 0, kart: 0, havale: 0 }).hata, "Devir TL olarak yazılmalı.", "kuruş olmayan devir reddedilir");
  esit(KH.kapanisNesnesi({ devir: 0, toplam: t, sayilan: -1, kart: 0, havale: 0 }).hata, "Sayılan nakit TL olarak yazılmalı.", "eksi sayım reddedilir");
  // İptal ve çözülemeyen satır hesaba girmez; sayıları ayrıca verilir.
  const karisik = [...son.satirlar, { cozulemedi: true, iptal: 0 }, { yon: "G", tutar_kurus: 1.5, sekil: "nakit" }, { yon: "X", tutar_kurus: 100, sekil: "nakit" }];
  const tk = KH.gunToplami(karisik);
  esit([tk.giris.toplam, tk.cikis.toplam, tk.iptal, tk.cozulemeyen], [1225000, 280000, 1, 1], "çözülemeyen ve bozuk satırlar sayılmaz");
  // Kuruş hassasiyeti: kayan nokta hatası yok.
  const kurusluk = [{ yon: "G", tutar_kurus: 10, sekil: "nakit" }, { yon: "G", tutar_kurus: 20, sekil: "nakit" }, { yon: "C", tutar_kurus: 30, sekil: "nakit" }];
  esit(KH.beklenenNakit(1, KH.gunToplami(kurusluk)), 1, "0,10 + 0,20 − 0,30 TL = 0 (kuruş tamsayı)");
  // Gün sınırı (05:00 ve gece yarısı): sunucunun yaghaneGunu ile aynı.
  const { yaghaneGunu } = await import(join(root, "cloud/zeytin-sira/src/zaman.mjs"));
  for (const g of ornek.gun_siniri) {
    const ms = Date.parse(g.an);
    esit(KH.kasaGunu(ms, g.gun_baslangic), g.kasa_gunu, "kasa günü: " + g.not);
    esit(yaghaneGunu(ms, g.gun_baslangic), g.kasa_gunu, "sunucu aynı günü verir: " + g.not);
  }
  esit(new Date(KH.kasaGunuBasi("2026-12-05", "05:00")).toISOString(), "2026-12-05T02:00:00.000Z", "kasa günü 05:00 Türkiye'de başlar");
  esit([KH.gunKaydir("2026-12-01", -1), KH.gunKaydir("2026-02-28", 1)], ["2026-11-30", "2026-03-01"], "gün kaydırma (ay sonu)");
  // İçerik kurucuları.
  esit(KH.masrafNesnesi("mazot", 180000, "nakit", " jeneratör ").nesne, { yon: "C", kategori: "mazot", tutar_kurus: 180000, sekil: "nakit", aciklama: "jeneratör" }, "masraf içeriği");
  esit([KH.masrafNesnesi("roket", 1, "nakit").hata, KH.masrafNesnesi("mazot", 0, "nakit").hata, KH.masrafNesnesi("mazot", 1, "veresiye").hata], ["Kategori seç.", "Tutar 0'dan büyük olmalı.", "Ödeme şekli seç."], "masraf doğrulaması (veresiye kasada yok)");
  esit(KH.girisNesnesi(75000, "havale", "").hata, "Açıklama zorunlu (örn. pirina peşin).", "diğer girişte açıklama zorunlu");
  esit(KH.girisNesnesi(75000, "havale", "pirina peşin").nesne, { yon: "G", kategori: "giris", tutar_kurus: 75000, sekil: "havale", aciklama: "pirina peşin" }, "diğer giriş içeriği");
  esit(KH.iptalNesnesi({ yon: "C", tutar_kurus: 5 }, "  ").hata, "İptal sebebi zorunlu.", "iptal sebebi zorunlu");
  esit(KH.iptalNesnesi({ yon: "C", tutar_kurus: 5, cozulemedi: false }, "yanlış").nesne, { yon: "C", tutar_kurus: 5, iptal_sebep: "yanlış" }, "iptal içeriği eski içerik + sebep");
  esit(KH.duzeltilmisNesne({ yon: "G" }, "mazot", 100, "kart", "eski alacak").nesne.kategori, "giris", "girişin düzeltmesi giriş kalır");
  check(KH.kasaliTahsilatMi({ tur: "TAHSILAT", tutar_kurus: 5, sekil: "kart" }) && !KH.kasaliTahsilatMi({ tur: "TAHSILAT", tutar_kurus: 5, sekil: "veresiye" }) && !KH.kasaliTahsilatMi({ tur: "SIKIM", tutar_kurus: 5, sekil: null }), "yalnız nakit/kart/havale tahsilatı kasaya");
  esit(KH.cariKasaNesnesi({ tutar_kurus: 300000, sekil: "nakit" }, "teslim"), { yon: "G", kategori: "tahsilat", tutar_kurus: 300000, sekil: "nakit", aciklama: "Cari tahsilat (teslim)" }, "tahsilatın kasa satırı");
  esit(KH.tersKasaNesnesi({ tutar_kurus: 300000, sekil: "nakit" }, "yanlış kişi"), { yon: "C", kategori: "duzeltme", tutar_kurus: 300000, sekil: "nakit", aciklama: "Tahsilat düzeltmesi", sebep: "yanlış kişi" }, "ters kaydın karşı kasa satırı");
  esit([KH.kasaOpu("abc"), KH.kapanisOpu("2026-12-05")], ["abc-k", "kapanis|2026-12-05"], "op_id türetme");
  // Süzgeçler ve dönemler.
  const sz = son.satirlar;
  esit([KH.kasaSuz(sz, "hepsi").length, KH.kasaSuz(sz, "girisler").length, KH.kasaSuz(sz, "masraflar").length, KH.kasaSuz(sz, "nakit").length], [6, 3, 3, 4], "süzgeçler: hepsi / girişler / masraflar / nakit");
  esit(KH.donemAraligi("2026-12-05", "hafta"), { bas: "2026-11-30", bit: "2026-12-05" }, "bu hafta Pazartesi'den");
  esit(KH.donemAraligi("2026-12-07", "hafta"), { bas: "2026-12-07", bit: "2026-12-07" }, "Pazartesi: hafta o gün başlar");
  esit(KH.donemAraligi("2026-12-05", "ay"), { bas: "2026-12-01", bit: "2026-12-05" }, "bu ay");
  esit([KH.donemAraligi("2026-12-05", "sezon").bas, KH.donemAraligi("2027-03-01", "sezon").bas, KH.donemAraligi("2026-08-31", "sezon").bas], ["2026-09-01", "2026-09-01", "2025-09-01"], "sezon 1 Eylül'de başlar");
  const hepsi = ornek.gunler.flatMap((g) => g.satirlar.map((s) => ({ ...s, gun: g.gun })));
  const dm = KH.donemMasraflari(hepsi, { bas: "2026-12-03", bit: "2026-12-05" });
  esit([dm.toplam, dm.iptal, dm.kategoriler.map((x) => x.kategori)], [434345, 2, ["mazot", "yevmiye", "nakliye", "elektrik", "yedek_parca"]], "dönem masrafları: toplam, iptal sayısı, kategori sırası");
  esit(KH.kategoriAdi("yedek_parca"), "Yedek parça", "kategori adı");
  esit(Object.keys(KH.MASRAF_KATEGORILERI).map(KH.kategoriAdi), ["Mazot", "Elektrik", "Su", "Bakım/arıza", "Yedek parça", "Yevmiye", "Kira", "Nakliye", "Ambalaj alımı", "Diğer"], "hızlı masraf kategorileri (görseldeki sıra)");
  const kaynak = readFileSync(join(js, "kasaHesap.js"), "utf8");
  check(!/document|window|fetch\(|crypto\.|Math\.random|Date\.now/.test(kaynak), "kasaHesap.js saf: DOM, istek, şifreleme, rastgelelik ve saat yok");
}

// ---------------------------------------------------------------- T4a: menü koşulu, rozet, gün sonu fişi, ekran kuralları
{
  const PM = await import(join(js, "panel-menu.js"));
  const F = await import(join(js, "fis.js"));
  const grup = (ayar) => PM.menuGruplari(PM.gorunurOgeler(PM.MENU, ayar)).map((g) => g.grup + ":" + g.ogeler.map((o) => o.ad).join("|"));
  const para = "Para:Kasa|Veresiye defteri|Gün sonu";
  check(!grup({ kasa_acik: false, kasa_gunu: null }).includes(para), "kasa kapalı: PARA grubu yok");
  check(grup({ kasa_acik: true, kasa_gunu: null }).includes("Para:Veresiye defteri"), "göç yoksa yalnız Veresiye defteri");
  check(!grup({ kasa_acik: false, kasa_gunu: "2026-12-05" }).includes(para), "göç var ama kasa kapalı: PARA grubu yok");
  const acik = grup({ kasa_acik: true, kasa_gunu: "2026-12-05" });
  esit(acik.slice(1, 3), [para, "Müşteri ve stok:Üreticiler"], "kasa defteri açık: PARA (Kasa, Veresiye defteri, Gün sonu) MÜŞTERİ'den önce (fabrika akışı)");
  esit([PM.ayarKosulu({ kasa_acik: true, kasa_gunu: "2026-12-05" }, "kasa_defteri"), PM.ayarKosulu({ kasa_acik: true }, "kasa_defteri"), PM.ayarKosulu({ kasa_acik: 1 }, "kasa_acik")], [true, false, true], "ayarKosulu: kasa_defteri türetilmiş");
  for (const sayfa of ["kasa", "masraflar", "gunsonu"]) {
    esit(PM.sayfaCoz("#" + sayfa, { kasa_acik: true, kasa_gunu: "2026-12-05" }), { sayfa, eylem: null }, "#" + sayfa + " defter açıkken açılır");
    esit(PM.sayfaCoz("#" + sayfa, { kasa_acik: true, kasa_gunu: null }).sayfa, "ozet", "#" + sayfa + " göç yokken Gösterge paneline düşer");
    esit(PM.sayfaCoz("#" + sayfa, { kasa_acik: false }).sayfa, "ozet", "#" + sayfa + " kasa kapalıyken Gösterge paneline düşer");
    esit(PM.sayfaCoz("#" + sayfa, null), { sayfa, eylem: null }, "#" + sayfa + " ayar gelmeden açılır (veri gelince yeniden çözülür)");
  }
  esit(PM.sayfaBasligi("gunsonu"), "Gün sonu", "Gün sonu sayfa başlığı");
  const gs = PM.MENU.find((o) => o.id === "gunsonu");
  esit([gs.rozet, gs.rozetRenk], ["gunsonu", "sari"], "Gün sonu: sarı rozet");
  esit(PM.rozetSayilari(null, { borclu: 0, gunsonu: true }).gunsonu, "açık", "bugün kapanmadıysa rozet 'açık'");
  esit(PM.rozetSayilari(null, { borclu: 0, gunsonu: false }).gunsonu, 0, "kapandıysa rozet gizli (0)");
  check(!("gunsonu" in PM.rozetSayilari(null, { borclu: 2 })), "ek.gunsonu verilmezse rozet alanı yok (T3a cevabı aynı)");
  // Gün sonu fişi (58 mm, saf satırlar).
  const satirlar = F.gunSonuFisSatirlari({
    fabrika: "[FABRİKA]", gunYazi: "5 Aralık 2026 Cumartesi", zaman: Date.parse("2026-12-05T18:30:00Z"), kullanici: "ortahan.ofis",
    devirYazi: "Devir (4 Aralık)", devir: 400000, nakitGiris: 300000, nakitCikis: 280000, beklenen: 420000, sayilan: 415000,
    kart: 425000, havale: 500000, fark: -5000, not: "50 TL bozuk para eksik", girisler: { nakit: 300000, kart: 425000, havale: 500000 },
    kategoriler: [{ ad: "Mazot", kurus: 180000 }, { ad: "Yevmiye", kurus: 100000 }], surum: 1,
  });
  const fm = satirlar.map((x) => x.metin).join("\n");
  check(fm.includes("GÜN SONU") && fm.includes("Devir (4 Aralık): 4.000 TL") && fm.includes("Kasada olması gereken: 4.200 TL") && fm.includes("Sayılan nakit: 4.150 TL"), "gün sonu fişi: devir, beklenen, sayılan");
  check(satirlar.some((x) => x.tur === "no" && x.metin === "−50 TL") && fm.includes("Not: 50 TL bozuk para eksik"), "gün sonu fişi: fark −50 TL ve not");
  check(fm.includes("Kart (POS): 4.250 TL · Havale: 5.000 TL") && fm.includes("Çıkan · Mazot: 1.800"), "gün sonu fişi: kart, havale, kategori");
  check(!/905|telefon|5\d{9}/.test(fm), "gün sonu fişinde telefon yok");
  esit([F.farkYaz(-5000), F.farkYaz(2000), F.farkYaz(0)], ["−50 TL", "+20 TL", "0 TL"], "fark yazısı işaretli");
  check(F.gunSonuFisSatirlari({ fabrika: "F", gunYazi: "g", zaman: 0, devirYazi: "Açılış devri", devir: 0, nakitGiris: 0, nakitCikis: 0, beklenen: 0, sayilan: 0, kart: 0, havale: 0, fark: 0, surum: 2 })[2].metin.includes("düzeltme 2"), "yeniden kapanış fişte sürümüyle");
  // Ekran kuralları (CSP, şifreleme, depolama, korunan sayfalar).
  const kd = readFileSync(join(js, "kasaDefteri.js"), "utf8");
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML/.test(kd), "kasa defteri ekranları satır içi stil ve HTML kullanmaz (CSP)");
  check(/kayitSifrele\(veriAnahtari\(\)/.test(kd) && /kayitCoz\(veriAnahtari\(\)/.test(kd), "kasa defteri veri anahtarıyla şifreler ve çözer");
  check(kd.includes('"kasa_hareket"') && kd.includes('"gun_kapanis"') && kd.includes("kapanisOpu("), "doğru tablo adları ve kapanış op_id'si (AAD)");
  check(!/localStorage|sessionStorage/.test(kd), "çözülmüş kasa tarayıcı deposuna yazılmaz");
  check(!/window\.confirm|confirm\(|alert\(/.test(kd), "onaylar sayfa içinde (tarayıcı penceresi yok)");
  check(!/tel:|"tel"|telefon:/.test(kd), "kasa defterinde telefon alanı yok");
  check(kd.includes("Kasa için fabrika parolası gerekli") && kd.includes('"#anahtar"'), "anahtar yoksa kilit ve #anahtar bağlantısı");
  const pj4 = readFileSync(join(js, "panel.js"), "utf8");
  for (const parca of ['sayfaKabi("kasa", kasaDefteriKabi("kasa"))', 'sayfaKabi("masraflar", kasaDefteriKabi("masraflar"))', 'sayfaKabi("gunsonu", kasaDefteriKabi("gunsonu"))', "kasaDefteriVerisi(veri, anahtarDurumu);", "kasaDefteriSayfa(panel.sayfa);", "kasaUstDugmeleri()", "gunsonu: gunSonuAcikMi()"]) {
    check(pj4.includes(parca), "panel.js bağlantısı: " + parca);
  }
  // Gösterge kartı (#ozet): kasa defteri açıkken; çözülemezse "—" ve "kasa okunamadı", hata paneli bozmaz (YD17.1 K8b: Çekmecedeki nakit).
  check(kd.includes('kap.id = "ozet-kasa"') && kd.includes('"Çekmecedeki nakit"') && kd.includes('"kasa okunamadı"') && /catch \{\n    d\.gostergeHata = true;\n    gostergeCiz\(null, "hata"\);/.test(kd), "gösterge kasa kartı: '—' yedeği ve hata yakalama (YD19.4: okunamadı yalnız gerçek hatada)");
  check(kd.includes("GOSTERGE_SATIR = 6"), "gösterge: son 6 kasa hareketi");
  const korunan = ["havuzcu.html", "tv.html", "js/havuzcu.js", "js/tv.js", "js/gosterge.js", "js/ozet.js", "js/ofis.js"].map((f) => readFileSync(join(web, "yaghane", f), "utf8")).join("");
  check(!/kasaDefteri|kasaHesap|kasa_hareket|gun_kapanis/.test(korunan), "havuzcu, TV, gösterge hesapları ve ofis.js kasa defterine bağlanmadı");
  const ofHtml4 = readFileSync(join(web, "yaghane/ofis.html"), "utf8");
  check(!/kasaDefteri|<style|style=/.test(ofHtml4), "ofis.html'e satır içi stil ya da yeni betik eklenmedi");
}

// ---------------------------------------------------------------- T15: tablet saha modu (anahtar, öneri, hızlı kartlar, kuyruk ve para tekrar gönder)
{
  const SH = await import(join(js, "sahaHesap.js"));
  const O = await import(join(js, "ortak.js"));
  const vm = await import("node:vm");
  const gor = readFileSync(join(js, "gorunum.js"), "utf8");

  // 1) Anahtarlar ve seçim kuralları (?saha=1|0, zd_saha_modu, eski görünümde kapalı).
  esit([SH.SAHA_ANAHTARI, SH.SAHA_ONERI_ANAHTARI, SH.SAHA_ONERI_GENISLIK], ["zd_saha_modu", "zd_saha_oneri_kapali", 1024], "saha modu sabit anahtarları (zd_ önekli)");
  esit([SH.adresSahaModu("?saha=1"), SH.adresSahaModu("?saha=0"), SH.adresSahaModu("?saha=evet"), SH.adresSahaModu("")], [true, false, null, null], "?saha=1|0 ayrıştırma");
  const dEski = new Depo();
  esit(SH.sahaModuSec(false, "?saha=1", dEski), false, "eski görünümde ?saha=1 bile saha modunu açmaz");
  esit(dEski.getItem("zd_saha_modu"), null, "eski görünümde zd_saha_modu yazılmaz");
  const dYeni = new Depo();
  // YD17.1 (K6): tercihi kaydedilmemiş her cihazda yeni görünümde Saha modu (Büyük düğmeli ekran) varsayılan AÇIK.
  esit(SH.sahaModuSec(true, "", dYeni), true, "yeni görünümde saha modu varsayılan AÇIK");
  esit(SH.sahaModuSec(true, "?saha=1", dYeni), true, "?saha=1 açar");
  esit(dYeni.getItem("zd_saha_modu"), "1", "zd_saha_modu=1 kaydedilir");
  esit(SH.sahaModuSec(true, "", dYeni), true, "kayıtlı zd_saha_modu=1 açar");
  esit(SH.sahaModuSec(true, "?saha=0", dYeni), false, "?saha=0 kapatır");
  esit(dYeni.getItem("zd_saha_modu"), "0", "zd_saha_modu=0 kaydedilir");
  esit(SH.sahaModuSec(true, "", dYeni), false, "kayıtlı zd_saha_modu=0 kapalı kalır");

  // gorunum.js erken sınıf denetimi
  const gorSaha = (arama, kayitGorunum, kayitSaha) => {
    const dp = new Depo();
    if (kayitGorunum) {
      dp.setItem("zd_gorunum", kayitGorunum);
    }
    if (kayitSaha) {
      dp.setItem("zd_saha_modu", kayitSaha);
    }
    const siniflar = new Set();
    const ctx = {
      URLSearchParams,
      window: { location: { search: arama }, localStorage: dp, setTimeout: () => 0 },
      document: { documentElement: { classList: { add: (c) => siniflar.add(c) } } },
    };
    vm.runInNewContext(gor, ctx);
    return { yeni: siniflar.has("yeni-panel"), saha: siniflar.has("saha-modu"), kayit: dp.getItem("zd_saha_modu") };
  };
  esit(gorSaha("?saha=1", "eski", "1"), { yeni: true, saha: true, kayit: "1" }, "YD71: zd_gorunum=eski yok sayılır, ?saha=1 saha-modu ekler");
  esit(gorSaha("", "yeni", null), { yeni: true, saha: true, kayit: null }, "gorunum.js: yeni görünümde saha modu varsayılan açık (K6)");
  esit(gorSaha("", "yeni", "0"), { yeni: true, saha: false, kayit: "0" }, "gorunum.js: kayıtlı zd_saha_modu=0 kapalı kalır");
  esit(gorSaha("?saha=1", "yeni", null), { yeni: true, saha: true, kayit: "1" }, "gorunum.js: yeni görünümde ?saha=1 html.saha-modu ekler");
  esit(gorSaha("?saha=0", "yeni", "1"), { yeni: true, saha: false, kayit: "0" }, "gorunum.js: ?saha=0 html.saha-modu eklemez");

  // Çıkışta zs_ ofis kuyruğu/önbelleği silinir, zd_saha_modu ve zd_saha_oneri_kapali korunur.
  const cikisDepo = new Depo();
  cikisDepo.setItem("zd_saha_modu", "1");
  cikisDepo.setItem("zd_saha_oneri_kapali", "1");
  cikisDepo.setItem("zs_ofis_kuyruk", "[]");
  cikisDepo.setItem("zs_ofis_yedek", "[]");
  cikisDepo.setItem("zs_ofis_son_liste", "{}");
  const eskiWindow = globalThis.window;
  const eskiFetch = globalThis.fetch;
  globalThis.window = { location: { href: "/yaghane/ofis.html" } };
  globalThis.fetch = async () => ({ status: 200, json: async () => ({}) });
  try {
    await O.cikisYap(cikisDepo, "ornek");
  } finally {
    globalThis.window = eskiWindow;
    globalThis.fetch = eskiFetch;
  }
  esit(
    [
      cikisDepo.getItem("zd_saha_modu"),
      cikisDepo.getItem("zd_saha_oneri_kapali"),
      cikisDepo.getItem("zs_ofis_kuyruk"),
      cikisDepo.getItem("zs_ofis_yedek"),
      cikisDepo.getItem("zs_ofis_son_liste"),
    ],
    ["1", "1", null, null, null],
    "çıkışta zd_saha_* kalır, zs_ofis_* silinir"
  );

  // 2) Öneri şeridi: ekran ≤ 1024 px'te bir kez, kapatılırsa bir daha sorulmaz.
  const dOneri = new Depo();
  esit(SH.oneriGosterilsinMi(false, false, 768, dOneri), false, "öneri: eski görünümde yok");
  esit(SH.oneriGosterilsinMi(true, false, 1366, dOneri), false, "öneri: masaüstünde (>1024 px) yok");
  esit(SH.oneriGosterilsinMi(true, false, 1025, dOneri), false, "öneri: 1025 px'te yok");
  esit(SH.oneriGosterilsinMi(true, true, 1024, dOneri), false, "öneri: saha modu zaten açıkken yok");
  // YD17.1: Büyük düğmeli ekran varsayılan açık; öneri şeridi hiç gösterilmez (saha kapatılmış tablette de).
  esit(SH.oneriGosterilsinMi(true, false, 1024, dOneri), false, "öneri: 1024 px'te de gösterilmez (YD17.1)");
  esit(SH.oneriGosterilsinMi(true, false, 390, dOneri), false, "öneri: 390 px'te de gösterilmez (YD17.1)");
  SH.oneriyiKapat(dOneri);
  esit(dOneri.getItem("zd_saha_oneri_kapali"), "1", "öneri kapatma kaydedilir");
  esit(SH.oneriGosterilsinMi(true, false, 768, dOneri), false, "öneri kapatılınca bir daha sorulmaz");

  // 3) Hızlı kartlar ve bekleyenler listesi (sabit örnek veri)
  const T15 = Date.parse("2026-12-06T08:30:00Z");
  const ornekVeri = {
    ayar: { kasa_acik: 1, kasa_gunu: "2026-12-06", stok_acik: 0, duraklama: null },
    sira: [
      { id: 10, sira_no: 2, kod: "2002", konum: 2, kap: "kasa", kasa: 8, kg: 500, durum: "isleniyor", baslama: T15 - 600000, tahmini: "12:15" },
      { id: 9, sira_no: 1, kod: "2001", konum: 1, kap: "kasa", kasa: 6, kg: 400, durum: "isleniyor", baslama: T15 - 1200000, tahmini: "11:55" },
      { id: 12, sira_no: 4, kod: "2004", konum: 4, kap: "cuval", kasa: 10, kg: 620, durum: "sirada", tahmini: "13:10" },
      { id: 11, sira_no: 3, kod: "2003", konum: 3, kap: "kasa", kasa: 5, kg: 350, durum: "sirada", tahmini: "12:30" },
      { id: 8, sira_no: 5, kod: "2005", konum: 5, kap: "kasa", kasa: 7, kg: 450, durum: "bitti", yag_kg: null, teslim: null },
      { id: 7, sira_no: 6, kod: "2006", konum: 6, kap: "kasa", kasa: 9, kg: 600, durum: "bitti", yag_kg: 120, teslim: null },
      { id: 6, sira_no: 7, kod: "2007", konum: 7, kap: "kasa", kasa: 4, kg: 250, durum: "bitti", yag_kg: 50, teslim: T15 - 10000 },
    ],
  };
  const adMap = new Map([[9, "Ayşe Demir"], [11, "Ali Yılmaz"], [7, "Hasan Çelik"]]);
  const kv = SH.sahaKartVerisi(ornekVeri, adMap);
  esit([kv.hatta.id, kv.hatta.ad, kv.hatta.ayricaIslenen], [9, "Ayşe Demir", 1], "Hatta kartı en erken başlayanı seçer");
  esit([kv.siradaki.id, kv.siradaki.ad, kv.bekleyenler.map((x) => x.id)], [11, "Ali Yılmaz", [11, 12]], "Sıradaki ve bekleyenler konum sırasıyla");
  esit([kv.teslim.toplam, kv.teslim.hazirSayi, kv.teslim.yagBekleyenSayi, kv.teslim.ilk.id, kv.teslim.ilk.hazir], [2, 1, 1, 7, true], "Teslim kartı yağı yazılmış hazır satırı öne alır, teslim edilmişi saymaz");
  esit([kv.depoAcik, kv.kasaAcik], [false, true], "T5 kapalıyken depo kartı yok, kasa açıkken Masraf gir var");
  esit(SH.sahaKartVerisi({ ...ornekVeri, ayar: { stok_acik: 1, kasa_acik: 0, kasa_gunu: null } }, adMap).depoAcik, true, "T5 açıksa depo kartı açılır");

  // 4) Bağlantı durumu rozeti
  esit(SH.baglantiRozeti(true, 0, false), { durum: "acik", metin: "● Çevrimiçi", bekleyen: 0, tekrarGonder: false }, "rozet: çevrimiçi, 0 kayıt");
  esit(SH.baglantiRozeti(true, 2, false), { durum: "acik", metin: "● Çevrimiçi · 2 kayıt gönderilmeyi bekliyor", bekleyen: 2, tekrarGonder: false }, "rozet: çevrimiçi, 2 kayıt gönderiliyor");
  esit(SH.baglantiRozeti(true, 2, true), { durum: "acik", metin: "● Çevrimiçi · 2 kayıt gönderilmeyi bekliyor", bekleyen: 2, tekrarGonder: true }, "rozet: başarısızsa Tekrar gönder çıkar");
  esit(SH.baglantiRozeti(false, 3, false), { durum: "kapali", metin: "● Çevrimdışı · 3 kayıt gönderilmeyi bekliyor", bekleyen: 3, tekrarGonder: true }, "rozet: çevrimdışı + 3 kayıt");

  // 5) Otomatik kuyruk: mevcut op_id korunur, aynı op_id iki kez girmez; para kayıtları kuyruğa HİÇ girmez.
  const kDepo = new Depo();
  const ofKuyruk = new K.Kuyruk(kDepo, "zs_ofis_kuyruk");
  const opBaslat = "op-saha-baslat-001";
  esit(SH.kuyrugaGuvenliEkle(ofKuyruk, { tur: "baslat", id: 11, yol: "/api/yaghane/sira/11/baslat", govde: { op_id: opBaslat }, ozet: "Başlat · kod 2003" }), { eklendi: true, opId: opBaslat }, "mevcut op_id ile kuyruğa eklenir (yeni kimlik üretilmez)");
  esit(SH.kuyrugaGuvenliEkle(ofKuyruk, { tur: "baslat", id: 11, yol: "/api/yaghane/sira/11/baslat", govde: { op_id: opBaslat }, ozet: "Başlat · kod 2003" }), { eklendi: false, opId: opBaslat }, "aynı op_id kuyruğa ikinci kez eklenmez");
  esit(ofKuyruk.sayi(), 1, "kuyrukta tek kayıt var");
  // Para kayıtları (teslim, masraf, kasa, cari) ve geri alma (teslim/bitti geri al cari+kasayı da geri alır) otomatik kuyruğa kesinlikle girmez.
  esit(SH.kuyrugaGuvenliEkle(ofKuyruk, { tur: "teslim", id: 7, yol: "/api/yaghane/sira/7/teslim", govde: { op_id: "op-teslim-01" }, ozet: "Teslim" }), { eklendi: false, opId: null }, "teslim kaydı otomatik kuyruğa girmez");
  esit(SH.kuyrugaGuvenliEkle(ofKuyruk, { tur: "geri", id: 7, yol: "/api/yaghane/sira/7/geri", govde: { op_id: "op-geri-01", beklenen: "teslim" }, ozet: "Teslim geri al" }), { eklendi: false, opId: null }, "teslim geri al otomatik kuyruğa girmez");
  esit(SH.kuyrugaGuvenliEkle(ofKuyruk, { tur: "geri", id: 7, yol: "/api/yaghane/sira/7/geri", govde: { op_id: "op-geri-02", beklenen: "bitti" }, ozet: "Bitti geri al" }), { eklendi: false, opId: null }, "bitti geri al otomatik kuyruğa girmez");
  esit(SH.kuyrugaGuvenliEkle(ofKuyruk, { tur: "diger", id: 7, yol: "/api/yaghane/sira/7/geri", govde: { op_id: "op-geri-03" }, ozet: "Geri yol" }), { eklendi: false, opId: null }, "/geri yolu da otomatik kuyruğa girmez");
  esit(SH.GERI_CEVRIMDISI_MESAJI, "Geri alma için internet gerekli; bağlantı gelince tekrar deneyin", "çevrimdışı geri alma uyarı metni");
  esit(SH.kuyrugaGuvenliEkle(ofKuyruk, { tur: "masraf", id: null, yol: "/api/yaghane/kasa", govde: { op_id: "op-masraf-01" }, ozet: "Masraf" }), { eklendi: false, opId: null }, "masraf kaydı otomatik kuyruğa girmez");
  esit(SH.kuyrugaGuvenliEkle(ofKuyruk, { tur: "kasa", id: null, yol: "/api/yaghane/kasa", govde: { op_id: "op-kasa-01" }, ozet: "Kasa" }), { eklendi: false, opId: null }, "kasa kaydı otomatik kuyruğa girmez");
  esit(ofKuyruk.sayi(), 1, "para kayıtları ve geri al reddedildikten sonra kuyruk hâlâ 1");
  // Gönderimde sunucuya yalnız 1 kez ve aynı op_id ile gider.
  const gidenler = [];
  const sunucuKayit = new Map();
  const sahteGonder = async (yol, govde) => {
    gidenler.push({ yol, op_id: govde.op_id });
    if (!sunucuKayit.has(govde.op_id)) {
      sunucuKayit.set(govde.op_id, { yol, govde });
    }
    return { status: 200, body: { tamam: true } };
  };
  const gSonuc = await ofKuyruk.gonderHepsi(sahteGonder);
  esit([gSonuc.gonderilen, ofKuyruk.sayi(), gidenler.length, gidenler[0].op_id, sunucuKayit.size], [1, 0, 1, opBaslat, 1], "bağlantı gelince tek gönderim, aynı op_id, tek kayıt");

  // 6) Para kayıtları elle "Tekrar gönder": aynı op_id değişmez, iki kez gönderimde tek kayıt, 409 op_id tekrarında özel mesaj + yenile, başka 4xx'te silinmez.
  const paraGovde = { op_id: "op-teslim-para-001", uretici_id: 7, hareketler: [{ op_id: "op-cari-001", veri_sifreli: "1.abc" }] };
  const bekleyenTeslim = { yol: "/api/yaghane/sira/7/teslim", govde: paraGovde, ozet: "Teslim · kod 2006" };
  // Ağ hatası: kayıt silinmez, op_id değişmez.
  const agSonuc = await SH.paraTekrarGonder(bekleyenTeslim, async () => {
    throw new Error("offline");
  });
  esit([agSonuc.durum, agSonuc.silindi, bekleyenTeslim.govde.op_id], ["ag", false, "op-teslim-para-001"], "para tekrar gönder ağ hatası: silinmez, op_id aynı");
  // Başka 409 / 4xx (ör. YAG_YOK): hata mesajı açıkça döner, kayıt sessizce silinmez.
  const yagYokSonuc = await SH.paraTekrarGonder(bekleyenTeslim, async () => ({ status: 409, body: { hata: "YAG_YOK", mesaj: "Önce çıkan yağı yaz, sonra teslim et." } }));
  esit([yagYokSonuc.durum, yagYokSonuc.silindi, yagYokSonuc.yenile, yagYokSonuc.mesaj], ["hata", false, false, "Önce çıkan yağı yaz, sonra teslim et."], "409 YAG_YOK: hata mesajı açıkça gösterilir, kayıt silinmez");
  // Sunucu op_id tekrarı nedeniyle 409 CAKISMA dönerse: özel mesaj, yenile=true, silindi=true (yeniden gönderilmeye çalışılmaz).
  const gonderilenOplar = [];
  const tekrarSonuc = await SH.paraTekrarGonder(bekleyenTeslim, async (yol, govde) => {
    gonderilenOplar.push(govde.op_id);
    return { status: 409, body: { hata: "CAKISMA", mesaj: "Bu cari satırı daha önce yazılmış; teslim uygulanmadı." } };
  });
  esit(
    [tekrarSonuc.durum, tekrarSonuc.silindi, tekrarSonuc.yenile, tekrarSonuc.mesaj, gonderilenOplar[0]],
    ["tekrar", true, true, "Bu kayıt sunucuya daha önce ulaşmış olabilir; listeyi yenileyip kontrol edin", "op-teslim-para-001"],
    "op_id tekrar hatasında özel mesaj, panel yenileme, yeniden gönderim durur ve op_id değişmedi"
  );
  // Masraf kaydı: aynı op_id ile iki kez gönderimde sunucuda tek kayıt, op_id değişmez.
  const masrafGovde = { op_id: "op-masraf-001", kaynak: "MASRAF", veri_sifreli: "1.xyz" };
  const bekleyenMasraf = { yol: "/api/yaghane/kasa", govde: masrafGovde, ozet: "Masraf · Mazot" };
  const masrafDb = new Map();
  const masrafApi = async (yol, govde) => {
    if (!masrafDb.has(govde.op_id)) {
      masrafDb.set(govde.op_id, { yol, govde });
    }
    return { status: 201, body: { hareket: { id: 1, op_id: govde.op_id } } };
  };
  const m1 = await SH.paraTekrarGonder(bekleyenMasraf, masrafApi);
  const m2 = await SH.paraTekrarGonder(bekleyenMasraf, masrafApi);
  esit([m1.durum, m2.durum, masrafDb.size, bekleyenMasraf.govde.op_id], ["tamam", "tamam", 1, "op-masraf-001"], "masraf aynı op_id ile iki kez gönderimde tek kayıt, op_id değişmez");

  // 7) Statik / CSP / CSS / sw.js / eski görünüm korunum denetimleri
  const shKaynak = readFileSync(join(js, "sahaHesap.js"), "utf8");
  const sKaynak = readFileSync(join(js, "saha.js"), "utf8");
  const cssT15 = readFileSync(join(web, "yaghane/panel.css"), "utf8");
  const swT15 = readFileSync(join(web, "yaghane/sw.js"), "utf8");
  check(!/document|window|localStorage|fetch\(/.test(shKaynak), "sahaHesap.js saf (DOM, depolama ve ağ yok)");
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML/.test(sKaynak), "saha.js satır içi stil ve HTML kullanmaz (CSP)");
  check(sKaynak.includes('from "./kuyruk.js"') && !/class\s+Kuyruk/.test(sKaynak), "saha.js mevcut kuyruk.js'i kullanır (yeni kuyruk yazılmaz)");
  check(/if \(tur === "geri"[\s\S]*?mesaj\(GERI_CEVRIMDISI_MESAJI, "hata"\);\s+return null;/.test(sKaynak), "saha.js: geri işlemi çevrimdışıyken kuyruğa/paraBeklet'e girmez, sabit hata mesajı gösterir");
  check(cssT15.includes("min-height: 52px; min-width: 52px;") && cssT15.includes("min-height: 62px;"), "panel.css: dokunma hedefleri ≥ 52 px, bekleyen satırlar ≥ 62 px");
  check(cssT15.includes("html.yeni-panel.saha-modu"), "panel.css saha stilleri yalnız html.yeni-panel.saha-modu altında");
  check(swT15.includes('"/yaghane/ofis.html"') && swT15.includes('"/yaghane/js/saha.js"') && swT15.includes('"/yaghane/js/sahaHesap.js"'), "sw.js DOSYALAR listesinde ofis.html, saha.js, sahaHesap.js var");
  const kjT15 = readFileSync(join(js, "kasa.js"), "utf8");
  const kdT15 = readFileSync(join(js, "kasaDefteri.js"), "utf8");
  check(/function teslimSonra\(siraId, metin\) \{[\s\S]*?if \(k\.t && k\.t\.siraId === siraId\)[\s\S]*?if \(k\.yardim\.yenile\)/.test(kjT15), "kasa.js teslimSonra: k.t yalnız aynı siraId ise sıfırlanır ve k.yardim.yenile çağrılır");
  check(/const bekleyenOp = cevap\.govde\.op_id;[\s\S]*?if \(d\.masraf && d\.masraf\.op === bekleyenOp\)/.test(kdT15), "kasaDefteri.js masraf basari: d.masraf yalnız aynı op ise sıfırlanır");
}

// ---------------------------------------------------------------- T8-TV: bekleme salonu TV panosu yeniden tasarımı
{
  const T = await import(join(js, "tv.js"));

  // 1) Tarih-saat, sıra rengi, kantar ve NET kilo biçimi
  esit(T.tarihSaatParcalari(new Date("2026-12-06T16:52:00Z")), { tarih: "6 Aralık Pazar", saat: "19:52" }, "TV tarih-saat: yılsız tarih, ayrı saat");
  // YD27: tam ekran çağrı 20 sn, 2 dk sonra bir kez daha; üst üste binmez, teslim edilen çağrılmaz.
  {
    const t0 = 100 * 60 * 60 * 1000;
    const S = 1000;
    const tek = T.cagriEkle([], [1], t0);
    esit(tek, [{ id: 1, basla: t0, son: t0 + 20 * S, tekrar: false }, { id: 1, basla: t0 + 120 * S, son: t0 + 140 * S, tekrar: true }], "çağrı iki kez: hemen ve 2 dk sonra");
    const cok = T.cagriEkle(tek, [2, 3], t0 + 5 * S);
    check(cok.every((c, i) => i === 0 || c.basla >= cok[i - 1].son + T.CAGRI_ARA_MS) && cok.length === 6, "çağrılar üst üste binmez: " + JSON.stringify(cok.map((c) => [c.id, (c.basla - t0) / S])));
    const cs = [{ id: 1, durum: "bitti", bitis: t0 - 9 * 60 * S, yag_kg: 80, sira_no: 7 }];
    esit(T.aktifCagri(tek, cs, t0 + S).satir.sira_no, 7, "geç yazılan yağ da çağrılır");
    esit([T.aktifCagri(tek, cs, t0 + 30 * S), T.aktifCagri(tek, [{ ...cs[0], teslim: 1 }], t0 + 125 * S), T.aktifCagri(tek, [{ ...cs[0], yag_kg: null }], t0 + S)], [null, null, null], "arada, teslimde ve yağ yazılmamışken çağrı yok");
    // YD32: yeni müşteri, öncekinin tekrarını beklemez; tekrar arkaya kayar.
    const once = T.cagriEkle(tek, [9], t0 + 119 * S);
    esit(once.map((c) => [c.id, (c.basla - t0) / S]), [[9, 119], [1, 142], [9, 239]], "ilk çağrı tekrarın önüne geçer");
    esit(T.cagriEkle(tek, [], t0 + 130 * S).length, 1, "biten çağrı düşer");
  }
  // YD25: gece yarısından sonra Türkiye günü (UTC'de hâlâ önceki gün), önündeki kişi, ölçülen yağ, çağrı yazısı
  esit(T.tarihSaatParcalari(new Date("2026-12-22T21:30:00Z")), { tarih: "23 Aralık Çarşamba", saat: "00:30" }, "TV saati cihaz dilimine bakmaz, Türkiye saatidir");
  esit([T.onundeMetni(0), T.onundeMetni(9)], ["Sıradaki", "9 kişi"], "bekleyenin önündeki kişi");
  esit([T.toplamMetni(0), T.toplamMetni(11)], ["", "Toplam 11 kişi bekliyor"], "liste başlığındaki sayı");
  esit(T.tarihSaatParcalari(new Date("2026-01-05T05:05:00Z")), { tarih: "5 Ocak Pazartesi", saat: "08:05" }, "TV tarih-saat: tek haneli saat ve dakika sıfır dolgulu");

  const renkler = [11, 12, 13, 14, 15, 16, 17].map((no) => T.noRengi(no));
  esit(renkler, ["turuncu", "mavi", "mor", "pembe", "turkuaz", "amber", "turuncu"], "sıra numarası renk paleti döngüsel ve sabit");

  esit(T.kiloParcalari({ kg: 1015, brut_kg: 1240, dara_kg: 225 }), { brut: "Brüt 1.240 kg", net: "Net 1.015 kg", bekliyor: false }, "tartılan malda brüt ve net");
  esit(T.kiloParcalari({ kg: 1015, brut_kg: 1240, dara_kg: null }).net, "Net 1.015 kg", "tahmini darayla net");
  esit(T.kiloParcalari({ kg: 1240, brut_kg: 1240, dara_kg: null }), { brut: "Brüt 1.240 kg", net: "Boş tartım bekleniyor", bekliyor: true }, "boş tartım yoksa brüt net diye yazılmaz");
  esit(T.kiloParcalari({ kg: 450 }), { brut: "", net: "450 kg", bekliyor: false }, "elle girilende brüt uydurulmaz");
  esit(T.kiloParcalari({ kg: 0 }).net, "", "kilo yoksa boş");
  esit([T.adBoyu("Hatice Yılmaz"), T.adBoyu("Gülay Çetinkayalar"), T.adBoyu("Abdurrahman Karaosmanoğlu"), T.adBoyu("A".repeat(28)), T.adBoyu("A".repeat(60))], ["", " orta", " uzun", " cok-uzun", " en-uzun"], "uzun ad küçülür");
  esit(T.adBoyu("Gülay Çetinkaya", "önceki günden"), " uzun", "adın yanındaki not da yer tutar");
  esit([T.adBoyu("Test Muhammed Abdurrahman Kurmacaoğulları"), T.adBoyu("Test Muhammed Abdurrahman Kurmacaoğulları", "önceki günden")], [" uzun", " cok-uzun"], "YD35: iki satıra sığan ad küçülmez");

  // 2) KVKK ad seçimi
  esit(T.adSecimi("Selami Karak", false, "4821"), "Selami K.", "varsayılan gizlilikte ad kısaltılır");
  esit(T.adSecimi("Selami Karak", true, "4821"), "Selami Karak", "Tam ad açık + çözülmüş ad varsa tam ad");
  esit(T.adSecimi("", true, "4821"), "Kod 4821", "anahtar yoksa Tam ad açık olsa da Kod gösterilir");
  esit(T.adSecimi("", false, "4821"), "Kod 4821", "anahtar yoksa Kod gösterilir");

  // 3) zd_tv_ayar okuma/yazma, duyuru maddeleri ve sabit QR notu
  esit(T.AYAR_ANAHTARI, "zd_tv_ayar", "ayar anahtarı zd_tv_ayar");
  const varsayilan = T.tvAyarOku(null);
  esit(varsayilan.karsilama, "Mahsulünüz Bereketli Olsun", "varsayılan karşılama metni");
  check(varsayilan.duyuru.includes("1-2 saatte hazır olur") && varsayilan.duyuru.includes("üretim alanına girmeyiniz"), "varsayılan duyuru metni");
  esit(varsayilan.tamAd, false, "Tam ad göster varsayılan olarak kapalı");
  esit([T.tamAdAcikMi({ tamAd: true }, {}), T.tamAdAcikMi({ tamAd: true }, { ad_gizli: true }), T.tamAdAcikMi({ tamAd: false }, { ad_gizli: true })], [false, true, false], "tam ad, gizleme işareti yokken açılmaz");
  esit(T.tvAyarOku("{bozuk"), varsayilan, "bozuk JSON varsayılana düşer");
  esit(T.tvAyarOku("[]"), varsayilan, "dizi JSON varsayılana düşer");
  esit(T.tvAyarOku('{"tamAd":"true"}').tamAd, false, "tamAd yalnız boolean true ile açılır");

  const uzunKarsilama = "A".repeat(120);
  const uzunDuyuru = "B".repeat(500);
  const kaydedilen = T.tvAyarYaz({ karsilama: "  " + uzunKarsilama + "  ", duyuru: uzunDuyuru, tamAd: true });
  const okunan = T.tvAyarOku(kaydedilen);
  esit(okunan.karsilama.length, T.KARSILAMA_EN_COK, "karşılama uzunluk sınırı uygulanır");
  esit(okunan.duyuru.length, T.DUYURU_EN_COK, "duyuru uzunluk sınırı uygulanır");
  esit(okunan.tamAd, true, "tamAd true gidiş-dönüş korunur");

  esit(T.duyuruMaddeleri("• Birinci\n  \n- İkinci\n* Üçüncü"), ["Birinci", "İkinci", "Üçüncü"], "duyuru satırları temizlenir");
  const serit = T.seritMaddeleri(varsayilan);
  esit(serit.slice(-2), [T.QR_NOTU, "Mahsulünüz Bereketli Olsun"], "alt bandın sonunda QR notu ve karşılama yazısı");
  check(serit.length === 4, "varsayılan şeritte 2 duyuru + sabit QR notu + karşılama");
  esit(T.tarifeMetni({ ucret_kg: 4, hak_orani: 10 }), "Sıkım ücreti: kilo başına 4 TL ya da çıkan yağın %10'u", "şeritte ücret");
  esit(T.tarifeMetni({}), "", "tarife yoksa ücret yazılmaz");
  esit(T.seritMaddeleri(varsayilan, "", "Sıkım ücreti: x")[0], "Sıkım ücreti: x", "ücret şeridin başında");

  // 4) Otomatik kayma adımı ve liste imzası
  esit([T.akisSuresi(1080, 1000), T.akisSuresi(120, 100)], [30857, 10000], "akış hızı ekran yüksekliğine göre, en az 12 px/sn");
  esit([T.akisAni(15000, 10000, 200, 5000, 100), T.akisAni(2500, 10000, 200, 20000, 400), T.akisAni(5, 0, 0, 10, 10)], [0, 2500, 0], "tur değişince akış aynı yerden sürer");
  esit([T.gelisGunuNotu("2026-12-23", "2026-12-23"), T.gelisGunuNotu("2026-12-22", "2026-12-23"), T.gelisGunuNotu("2026-12-20", "2026-12-23"), T.gelisGunuNotu(null, "2026-12-23")], ["", "dünden", "önceki günden", ""], "dünden kalan belli olur");
  const imzaA = T.listeImzasi([{ no: 11, ad: "Eyüp Ş.", kilo: "NET: 1.118 kg" }]);
  const imzaB = T.listeImzasi([{ no: 11, ad: "Eyüp Ş.", kilo: "NET: 1.118 kg" }]);
  const imzaC = T.listeImzasi([{ no: 11, ad: "Eyüp Ş.", kilo: "NET: 1.200 kg" }]);
  check(imzaA === imzaB && imzaA !== imzaC, "listeImzasi aynı veride sabit, değişiklikte farklı");

  // 5) Statik, CSP, KVKK, sw.js ve tasarım denetimleri
  const tvHtml = readFileSync(join(web, "yaghane/tv.html"), "utf8");
  const tvCss = readFileSync(join(web, "yaghane/tv.css"), "utf8");
  const tvJs = readFileSync(join(web, "yaghane/js/tv.js"), "utf8");
  const swTv = readFileSync(join(web, "yaghane/sw.js"), "utf8");

  check(tvHtml.includes('href="/yaghane/tv.css"'), "tv.html tv.css dosyasını yükler");
  check(!/<style|style=|onclick=/i.test(tvHtml), "tv.html satır içi stil ve olay kullanmaz (CSP)");
  const tvIdler = [
    "baslik", "dilek", "saat", "baglanti", "ses", "tam-ekran", "ayar",
    "kahraman", "kahraman-etiket", "isleniyor", "isleniyor-net", "isleniyor-alt",
    "hazir-kutu", "hazir", "sayac", "pencere", "liste", "liste-kopya",
    "duyuru", "anons", "ayar-pencere", "ayar-form", "ayar-karsilama",
    "ayar-duyuru", "ayar-tam-ad", "ayar-varsayilan", "ayar-kapat",
  ];
  for (const id of tvIdler) {
    check(tvHtml.includes('id="' + id + '"'), "tv.html öğesi var: " + id);
  }
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML/.test(tvJs), "tv.js satır içi stil ve HTML kullanmaz (CSP)");
  check(tvJs.includes('api("/api/yaghane/gun")') && !/\/api\/yaghane\/tv/.test(tvJs), "tv.js mevcut /api/yaghane/gun ucunu kullanır");
  check(tvJs.includes("cagriAdlari.set(s.id, await gosterilenAd(v, s))"), "sesli anons ekranda yazan adı okur");
  check(tvCss.includes(".tv2-kahraman.durakli") && tvCss.includes(".tv2-buyuk { text-transform: uppercase; }"), "tv.css duraklama ve Türkçe büyük harf kuralı");
  check(tvCss.includes("prefers-reduced-motion: reduce"), "tv.css hareket azaltma kuralı");
  for (const renk of ["turuncu", "mavi", "mor", "pembe", "turkuaz", "amber"]) {
    check(tvCss.includes(".tv2-no.renk-" + renk), "tv.css sıra no rengi var: " + renk);
  }
  check(/const SURUM = "zs-\d+";/.test(swTv) && swTv.includes('"/yaghane/tv.css"'), "sw.js zs-NN ve /yaghane/tv.css içerir");
  check(swTv.includes('"/yaghane/tv.html"') && swTv.includes('"/yaghane/js/tv.js"'), "sw.js listesinde tv.html ve tv.js de var");
}

// ---------------------------------------------------------------- T13: makine ve bakım takibi
{
  const BH = await import(join(js, "bakimHesap.js"));
  const P = await import(join(js, "panel-menu.js"));
  const Oz = await import(join(js, "ozet.js"));

  // Çubuk renk ve eşik kuralları (80% sarı, 90% / kalan <= %10 kırmızı)
  const normal = BH.makineDurumu({ periyot_saat: 500, guncel_saat: 300, son_bakim_saat: 0, kalan_saat: 200, doluluk_yuzde: 60, uyari: false, aktif: 1 });
  const sari = BH.makineDurumu({ periyot_saat: 500, guncel_saat: 420, son_bakim_saat: 0, kalan_saat: 80, doluluk_yuzde: 84, uyari: false, aktif: 1 });
  const kirmizi = BH.makineDurumu({ periyot_saat: 500, guncel_saat: 480, son_bakim_saat: 0, kalan_saat: 20, doluluk_yuzde: 96, uyari: true, aktif: 1 });
  const asik = BH.makineDurumu({ periyot_saat: 500, guncel_saat: 515, son_bakim_saat: 0, kalan_saat: 0, doluluk_yuzde: 103, uyari: true, aktif: 1 });
  esit([normal.renk, sari.renk, kirmizi.renk, asik.renk], ["yesil", "sari", "kirmizi", "kirmizi"], "doluluk renk eşikleri (80 sarı, 90+ kırmızı)");
  esit(kirmizi.basamak, 95, "doluluk 96 → panel-g-95");
  esit(asik.cubukYuzde, 100, "aşan saatte çubuk 100'de kalır");
  check(kirmizi.durumMetni.includes("Bakıma 20 saat kaldı"), "kırmızı durum metni kalan saati yazar");
  check(asik.durumMetni === "Bakım süresi doldu", "aşım metni");

  // Özet hesaplama: aktif sezon duruş + masraf toplamı (iptal hariç, önceki sezon hariç)
  const gunT = Date.parse("2026-12-05T10:00:00Z");
  const eskiT = Date.parse("2026-08-15T10:00:00Z");
  const oz = BH.bakimOzeti(
    [{ id: 1, periyot_saat: 500, guncel_saat: 480, son_bakim_saat: 0, uyari: true, aktif: 1 }],
    [
      { zaman: gunT, durus_dk: 45, tutar_kurus: 150000, iptal: 0 },
      { zaman: gunT, durus_dk: 90, tutar_kurus: 500000, iptal: 1 },
      { zaman: eskiT, durus_dk: 60, tutar_kurus: 300000, iptal: 0 },
      { zaman: gunT, durus_dk: 15, cozulemedi: true, iptal: 0 },
    ],
    245.44,
    "2026-12-05"
  );
  esit([oz.yaklasanSayi, oz.sezonDurusDk, oz.sezonMasrafKurus, oz.cozulemeyen, oz.hatSaat], [1, 60, 150000, 1, 245.4], "bakimOzeti aktif sezon toplamları");
  esit(BH.sureYazisi(135), "2 sa 15 dk", "duruş biçimi");

  // Şifreli nesne + kasa + iptal yardımcıları
  check(BH.bakimNesnesi({ yapilanIs: "" }).hata, "yapılan iş boşsa reddedilir");
  const n1 = BH.bakimNesnesi({ yapilanIs: "Rulman yağlandı", degisenParca: "Keçe", ustaAdi: "Ali Usta", tutarKurus: 120000, not: "Sorunsuz" });
  esit(n1.nesne, { yapilan_is: "Rulman yağlandı", degisen_parca: "Keçe", usta_adi: "Ali Usta", tutar_kurus: 120000, not: "Sorunsuz" }, "bakimNesnesi şifreli alanları kurar");
  const ipt1 = BH.bakimIptalNesnesi({ ...n1.nesne, cozulemedi: false }, "Yanlış giriş");
  esit([ipt1.nesne.iptal_sebep, "cozulemedi" in ipt1.nesne], ["Yanlış giriş", false], "bakimIptalNesnesi temiz nesne döner");
  const kn = BH.bakimKasaNesnesi("Dekantör 1", "Rulman yağlandı", 120000, "nakit");
  esit([kn.nesne.yon, kn.nesne.kategori, kn.nesne.tutar_kurus], ["C", "bakim", 120000], "bakimKasaNesnesi 'bakim' çıkışı kurar");

  // panel-menu.js: bakim_acik yokken gizli + ozet'e düşer; açıkken görünür + rozet
  esit(P.sayfaCoz("#bakim", { bakim_acik: false }), { sayfa: "ozet", eylem: null }, "bakim_acik=false iken #bakim ozet'e düşer");
  esit(P.sayfaCoz("#bakim", { bakim_acik: true }), { sayfa: "bakim", eylem: null }, "bakim_acik=true iken #bakim açılır");
  check(!P.gorunurOgeler(P.MENU, { bakim_acik: false }).some((o) => o.id === "bakim"), "bakim_acik=false iken menüde yok");
  check(P.gorunurOgeler(P.MENU, { bakim_acik: true }).some((o) => o.id === "bakim"), "bakim_acik=true iken İşletme menüsünde görünür");
  const rozet = P.rozetSayilari({ ozet: { bekleyen: 1 }, sira: [], ayar: { bakim_acik: true, bakim_uyari: [{ id: 1 }] } });
  esit(rozet.bakim, 1, "rozetSayilari bakim uyarısını sayar");

  // ozet.js: Dikkat kartında bakım uyarısı
  const uKapali = Oz.dikkatUyarilari({ ayar: { bakim_acik: false, bakim_uyari: [{ ad: "Dekantör", kalan_saat: 10 }] } }, "tamam", Date.now());
  check(!uKapali.some((x) => x.tur === "bakim"), "bakim_acik=false iken Dikkat kartında bakım uyarısı yok");
  const uAcik = Oz.dikkatUyarilari({ ayar: { bakim_acik: true, bakim_uyari: [{ ad: "Dekantör", kalan_saat: 20 }] } }, "tamam", Date.now());
  const ub = uAcik.find((x) => x.tur === "bakim");
  check(ub && ub.baslik.includes("Dekantör") && ub.metin.includes("20") && ub.baglanti.href === "#bakim", "bakim_acik=true iken Dikkat kartı bakım uyarısı verir");

  // CSP, depolama, kuyruk, sw.js kontrolleri
  const bhKaynak = readFileSync(join(js, "bakimHesap.js"), "utf8");
  const bkKaynak = readFileSync(join(js, "bakim.js"), "utf8");
  const swBakim = readFileSync(join(web, "yaghane/sw.js"), "utf8");
  check(!/document|window|localStorage|fetch\(/.test(bhKaynak), "bakimHesap.js saf");
  check(!/style=|\.style\b|innerHTML|insertAdjacentHTML|localStorage|sessionStorage/.test(bkKaynak), "bakim.js CSP güvenli (inline stil/HTML/depolama yok)");
  check(!/(ekle|yaz)\(/.test(bkKaynak) && !/bekleyen|Kuyruk/.test(bkKaynak), "bakim.js çevrimdışı kuyruk yazmaz");
  check(swBakim.includes('"/yaghane/js/bakimHesap.js"') && swBakim.includes('"/yaghane/js/bakim.js"'), "sw.js bakim dosyalarını önbelleğe alır");

}

// ---------------------------------------------------------------- UX ofis-saha iyileştirmeleri
{
  const M = await import(join(js, "musteri.js"));
  const F = await import(join(js, "fis.js"));
  const O = await import(join(js, "ortak.js"));
  const KP = await import(join(js, "kantarPanel.js"));
  const KA = await import(join(js, "kasa.js"));
  const KN = await import(join(js, "kantar.js"));
  const OK = await import(join(js, "okutmaHesap.js"));
  const GI = await import(join(js, "giris.js"));
  const T = await import(join(js, "tv.js"));

  // 1) sayiOku ondalık nokta/virgül ayrıştırması (kasa.js & stok.js)
  for (const [etiket, fn] of [["kasa", KA.sayiOku], ["kantar (stok, kilo, yağ)", KN.sayiOku]]) {
    esit(fn("12.5"), 12.5, etiket + " sayiOku: '12.5' -> 12.5");
    esit(fn("4.5"), 4.5, etiket + " sayiOku: '4.5' -> 4.5");
    esit(fn("12,5"), 12.5, etiket + " sayiOku: '12,5' -> 12.5");
    esit(fn("1.250,5"), 1250.5, etiket + " sayiOku: '1.250,5' -> 1250.5");
    esit(fn("1.250.000"), 1250000, etiket + " sayiOku: '1.250.000' -> 1250000");
    esit([fn("1.000"), fn("12.345"), fn("0.500"), fn("1.25")], [1000, 12345, 0.5, 1.25], etiket + " YD38: '1.000' bindir, 1 değil");
  }
  esit([KN.sayiOku("beş"), KN.sayiOku("5o"), KN.sayiOku("")], [null, null, null], "YD38: okunamayan yazı 0 sayılmaz");
  esit(OK.yagOku("1.200", 6000), 1200, "YD38: yağ kutusunda 1.200 lt bin iki yüzdür");
  esit([KN.kantarSatirAyristir("12.345 kg").kg, KN.kantarSatirAyristir("12.345", { regex: "([0-9.]+)" }).kg], [12.35, 12.35], "YD38: tartıdan gelen 12.345 kg on iki kilodur");
  {
    const g = await M.yeniMusteriGovdesi({ kap: "kasa", kasa: "5", kg: "1.240" }, null, "x", "op-yd38-kilo");
    esit(g.govde.kg, 1240, "YD38: yeni müşteride 1.240 kg bin iki yüz kırktır");
  }

  // 2) musteri.js boş kasa/çuval doğrulaması
  check(Boolean(M.kapVeAdet({ kap: "kasa", kasa: "" }).hata), "boş kasa sayısı hata verir");
  check(Boolean(M.kapVeAdet({ kap: "cuval", kasa: "   " }).hata), "boş çuval sayısı hata verir");
  esit(M.kapVeAdet({ kap: "dokme", kasa: "" }), { kap: "dokme", kasa: 0 }, "dökmede boş adet hâlâ geçerli");

  // 3) Kantar kararlı okuma kilidi ve bağlantı kopunca sıfırlama
  check(Boolean(KP.kararliKantarOkumasi("koptu", { kg: 800, kararli: true }).hata), "kantar bağlı değilken reddeder");
  check(Boolean(KP.kararliKantarOkumasi("bagli", { kg: 800, kararli: false }).hata), "kararsız kantar okuması reddedilir");
  check(Boolean(KP.kararliKantarOkumasi("bagli", { kg: 0, kararli: true }).hata), "0 kg kantar okuması reddedilir");
  esit(KP.kararliKantarOkumasi("bagli", { kg: 1420, kararli: true }), { kg: 1420 }, "bağlı + kararlı + >0 kg kabul edilir");
  const kpKaynak = readFileSync(join(js, "kantarPanel.js"), "utf8");
  check(kpKaynak.includes('if (durum !== "bagli") {\n        kp.sonOkuma = null;'), "kantarPanel bağlantı kopunca sonOkuma'yı sıfırlar");
  check(kpKaynak.includes("tartim_kaynak: daraKaynak") && kpKaynak.includes("tartim_kaynak: araKaynak"), "kantarPanel elle girilen tartımda ELLE gönderir");

  // 4) Teslim geri al kalan dakika + 58mm/A4 fiş iyileştirmeleri
  esit(O.teslimGeriKalanDk({ teslim: 1000 }, 1000), 30, "teslim anında 30 dk kalan");
  esit(O.teslimGeriKalanDk({ teslim: 1000 }, 1000 + 10 * 60000), 20, "10 dk sonra 20 dk kalan");
  esit(O.teslimGeriKalanDk({ teslim: 1000 }, 1000 + 30 * 60000), 0, "30 dk dolunca 0 dk");
  esit(F.fisSatirSinifi({ tur: "no", metin: "25" }), "fis-no", "kısa sıra no 30pt kalır");
  esit(F.fisSatirSinifi({ tur: "no", metin: "175,75 lt" }), "fis-no fis-no-tutar", "tutar/miktar bölünmez sınıfa geçer");
  esit(F.fisSatirSinifi({ tur: "no", metin: "12.345,50 TL" }), "fis-no fis-no-tutar fis-no-uzun", "çok uzun tutar ek küçültme alır");
  const dagFis = F.sonucFisSatirlari({
    fabrika: "F", kisaAd: "f", siraNo: 8, kod: "9102", ad: "Veli Demir", koy: "Aşağıköy",
    kap: "kasa", kasa: 20, kg: 800, yag: 160, birim: "litre", asit: 0.3, hakYag: 0,
    teslim: Date.parse("2026-12-06T12:20:00+03:00"), zaman: Date.parse("2026-12-06T11:50:00+03:00"),
    dagitim: { teneke: 2, bidon: 1, kendi: 100, emanet: 23 },
  }).map((x) => x.metin);
  check(dagFis.includes("Köy: Aşağıköy"), "teslim fişinde köy bilgisi var");
  check(dagFis.includes("YAĞ DAĞITIMI") && dagFis.some((m) => m.includes("16 lt teneke: 2 adet")) && dagFis.some((m) => m.includes("Depoda emanet: 23 lt")), "teslim fişinde yağ dağıtımı ve emanet kırılımı var");
  check(dagFis.some((m) => m.startsWith("Teslim saati:")), "teslim fişinde teslim saati var");
  const fisKaynak = readFileSync(join(js, "fis.js"), "utf8");
  check(fisKaynak.includes('alan.classList.remove("a4", "rapor-a4");'), "fisSayfasiKur önceki rapor-a4 sınıfını temizler");
  check(fisKaynak.includes("a4-imza") && fisKaynak.includes("Hazırlayan") && fisKaynak.includes("Teslim alan / Onay"), "A4 Gün Sonu'nda imza alanı var");

  // 5) Giriş hedefi (TV 401 koruması) ve Türkçe küçük harf + yazım düzeltmeleri
  esit(GI.girisHedefi("ofis", "?don=/yaghane/tv.html"), "/yaghane/tv.html", "TV 401 sonrası ofis kullanıcısı tv.html'e döner");
  esit(GI.girisHedefi("ofis", "?don=https://evil.example"), "/yaghane/ofis.html", "dış adres reddedilir");
  esit(GI.girisHedefi("havuzcu", "?don=/yaghane/tv.html"), "/yaghane/havuzcu.html", "havuzcu tv.html'e yönlendirilmez");
  check(readFileSync(join(js, "giris.js"), "utf8").includes('toLocaleLowerCase("tr-TR")'), "giris.js Türkçe küçük harf kullanır");
  check(readFileSync(join(web, "js/bul.js"), "utf8").includes('toLocaleLowerCase("tr-TR")'), "bul.js Türkçe küçük harf kullanır");
  check(!readFileSync(join(web, "index.html"), "utf8").includes("haber geliriz") && readFileSync(join(web, "index.html"), "utf8").includes("haber veririz"), "index.html yazım hatası düzeltildi");
  check(!readFileSync(join(web, "js/ciftci-bildirim.js"), "utf8").includes("haber geleceğiz") && readFileSync(join(web, "js/ciftci-bildirim.js"), "utf8").includes("haber vereceğiz"), "ciftci-bildirim.js yazım hatası düzeltildi");

  // 6) TV wakeLock, 401 ve ≥7:1 kontrast
  const tvJs2 = readFileSync(join(js, "tv.js"), "utf8");
  const tvCss2 = readFileSync(join(web, "yaghane/tv.css"), "utf8");
  check(tvJs2.includes("navigator.wakeLock") && tvJs2.includes("/yaghane/?don=/yaghane/tv.html"), "tv.js wakeLock ve 401 TV dönüş linki içerir");
  const kontrastOrani = (hexA, hexB) => {
    const lum = (h) => {
      const c = [1, 3, 5].map((i) => {
        const v = parseInt(h.slice(i, i + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const [l1, l2] = [lum(hexA), lum(hexB)].sort((a, b) => b - a);
    return (l1 + 0.05) / (l2 + 0.05);
  };
  for (const [renk, yazi] of [["mavi", "#FFFFFF"], ["mor", "#FFFFFF"], ["pembe", "#FFFFFF"], ["turkuaz", "#FFFFFF"], ["turuncu", "#FFFFFF"], ["amber", "#0B1D28"]]) {
    const m = tvCss2.match(new RegExp("\\.tv2-no\\.renk-" + renk + "\\s*\\{[^}]*background:\\s*(#[0-9A-Fa-f]{6})"));
    check(Boolean(m) && kontrastOrani(m[1], yazi) >= 7, "TV sıra no rengi " + renk + " >= 7:1 kontrast (" + (m ? m[1] + " " + kontrastOrani(m[1], yazi).toFixed(2) : "yok") + ")");
  }

  // 7) CSS söz dizimi, dokunma hedefleri ve ofis/kasa/gün sonu korumaları
  const stilCss = readFileSync(join(web, "stil.css"), "utf8");
  const acilan = (stilCss.match(/\{/g) || []).length;
  const kapanan = (stilCss.match(/\}/g) || []).length;
  esit(acilan, kapanan, "stil.css süslü parantezleri dengeli (fazla '}' yok)");
  check(stilCss.includes("button.kucuk { min-height: 44px; min-width: 44px;") && stilCss.includes("#mesajlar {\n  position: fixed;"), "stil.css 44px dokunma hedefi ve sabit #mesajlar");
  const panelCss2 = readFileSync(join(web, "yaghane/panel.css"), "utf8");
  check(panelCss2.includes(".panel-araclar { flex: 1 1 auto; display: flex; align-items: center; justify-content: flex-end; gap: 10px 12px; flex-wrap: wrap; }"), "panel.css .panel-araclar wrap ile taşma giderildi");
  check(panelCss2.includes(".panel-cip-dugme { min-height: 44px;") && panelCss2.includes(".panel-bakim-mini { min-height: 44px;"), "panel.css çip ve bakım butonları >= 44px");
  const of2 = readFileSync(join(js, "ofis.js"), "utf8");
  const hv2 = readFileSync(join(js, "havuzcu.js"), "utf8");
  const kd2 = readFileSync(join(js, "kasaDefteri.js"), "utf8");
  const ks2 = readFileSync(join(js, "kasa.js"), "utf8");
  check(!/\.style\b/.test(of2), "ofis.js satır içi .style kullanmaz");
  check(of2.includes("durum.yeniGonderiliyor") && of2.includes("durum.islemKilit") && of2.includes("Emin misin? Çık"), "ofis.js çift tık kilidi ve Çıkış onayı var");
  check(hv2.includes("durum.yeniGonderiliyor") && hv2.includes("durum.sonIslem") && hv2.includes("Emin misin? Çık"), "havuzcu.js çift tık kilidi ve Çıkış onayı var");
  check(kd2.includes("gunsonu-sistem-kart") && kd2.includes("gunsonu-sistem-havale") && kd2.includes("gunsonu-engel"), "kasaDefteri.js POS/Havale sistem toplamı ve kapanış engel nedeni görünür");
  check(ks2.includes("teslim-kalani-") && ks2.includes("kendiKabiniHesapla") && ks2.includes("indirimHatasi"), "kasa.js Kalanı buraya, kendi kabı düşümü ve geçersiz indirim uyarısı var");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " Yağhane sırası web");
process.exit(bad ? 1 : 0);
