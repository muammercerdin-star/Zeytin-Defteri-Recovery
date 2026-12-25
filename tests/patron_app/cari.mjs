// T3b ortak cari testi: tests/patron_app/ornek-cari.json'daki düz örneği web'in GERÇEK kodu ile işler.
// 1) anahtar.js kayitSifrele ile sunucu biçiminde (veri_sifreli) şifreler: Java bu ham hâli çözer.
//    IV'ler sayaçtır (rastgelelik yok); "bozuk" satırlar başka op_id ile şifrelenir (çözülemez).
// 2) Çözülen satırları kasa.js'teki gibi birleştirir ({...içerik, ...düz alanlar}) ve cari.js ile bakiye, ekstre,
//    borçlular, özet, TL biçimi ve aramayı hesaplar. Defter rozetinin cari.js'te karşılığı yoktur; kural (CariModel.rozet)
//    burada cari.js'in ekstre / etki / tlYaz fonksiyonlarıyla aynen yazılır.
// Kullanım: node cari.mjs <anahtar.js> <cari.js> <ornek-cari.json> <çıktı.json>
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const [, , anahtarYolu, cariYolu, ornekYolu, cikti] = process.argv;
if (!anahtarYolu || !cariYolu || !ornekYolu || !cikti) {
  console.error("kullanım: node cari.mjs <anahtar.js> <cari.js> <ornek-cari.json> <çıktı.json>");
  process.exit(2);
}
const A = await import(pathToFileURL(resolve(anahtarYolu)).href);
const C = await import(pathToFileURL(resolve(cariYolu)).href);
const ornek = JSON.parse(readFileSync(ornekYolu, "utf8"));

const sir = Uint8Array.from(Buffer.from(ornek.sir_hex, "hex"));
const kisaAd = ornek.kisa_ad;
const anahtar = await A.veriAnahtari(sir, kisaAd);

let sayac = 0;
function sabitIv() {
  sayac += 1;
  const iv = new Uint8Array(12);
  new DataView(iv.buffer).setUint32(8, sayac);
  return iv;
}

async function sifrele(tablo, op, nesne, bozuk) {
  const aadOp = bozuk ? op + "-baska" : op;
  return A.kayitSifrele(anahtar, kisaAd, tablo, aadOp, nesne, sabitIv());
}

// ---------------------------------------------------------------- sunucu biçimi (ham)
const hamUreticiler = [];
for (const u of ornek.ureticiler) {
  hamUreticiler.push({ id: u.id, veri_sifreli: await sifrele("uretici", u.op_id, u.nesne, u.bozuk), olusturma: u.olusturma, op_id: u.op_id });
}
const hamHareketler = [];
for (const h of ornek.hareketler) {
  hamHareketler.push({
    id: h.id,
    uretici_id: h.uretici_id,
    sira_id: h.sira_id,
    zaman: h.zaman,
    veri_sifreli: await sifrele("cari_hareket", h.op_id, h.nesne, h.bozuk),
    ters_id: h.ters_id,
    silindi: h.silindi,
    op_id: h.op_id,
    kullanici_adi: h.kullanici_adi,
  });
}

// ---------------------------------------------------------------- kasa.js'teki gibi çöz ve birleştir
async function ureticiCoz(r) {
  const n = await A.kayitCoz(anahtar, kisaAd, "uretici", r.op_id, r.veri_sifreli);
  const temel = { id: r.id, op_id: r.op_id, olusturma: r.olusturma };
  if (!n) {
    return { ...temel, ad: "(okunamadı)", koy: "", not: "", cozulemedi: true };
  }
  return { ...temel, ad: String(n.ad || ""), koy: String(n.koy || ""), not: String(n.not || "") };
}

async function hareketCoz(r) {
  const n = await A.kayitCoz(anahtar, kisaAd, "cari_hareket", r.op_id, r.veri_sifreli);
  const meta = { id: r.id, uretici_id: r.uretici_id, sira_id: r.sira_id, zaman: r.zaman, ters_id: r.ters_id, silindi: r.silindi, op_id: r.op_id, kullanici_adi: r.kullanici_adi };
  return n ? { ...n, ...meta } : { ...meta, cozulemedi: true };
}

const ureticiler = await Promise.all(hamUreticiler.map(ureticiCoz));
const hareketler = await Promise.all(hamHareketler.map(hareketCoz));

// ---------------------------------------------------------------- Defter rozeti (CariModel.rozet ile aynı kural)
const SEKILLER = Object.keys(C.ODEME_SEKILLERI);

function ltYaz(n) {
  return String(C.yuvarla2(n)).replace(".", ",") + " lt";
}

function rozet(siraId) {
  const sira = C.ekstre(hareketler).filter((s) => s.h.sira_id !== null && s.h.sira_id !== undefined && Number(s.h.sira_id) === Number(siraId));
  if (!sira.length) {
    return { durum: "KAYIT_YOK", borc: 0, hak: 0, sekiller: [] };
  }
  if (sira.some((s) => s.h.cozulemedi)) {
    return { durum: "OKUNAMADI", borc: 0, hak: 0, sekiller: [] };
  }
  const kalan = sira.filter((s) => !s.ters && !s.duzeltildi);
  if (!kalan.length) {
    return { durum: "KAYIT_YOK", borc: 0, hak: 0, sekiller: [] };
  }
  let net = 0;
  let hak = 0;
  const var_ = new Set();
  for (const s of kalan) {
    net += C.etki(s.h);
    if (s.h.tur === "SIKIM" && (s.h.ucret_sekli === "yag" || s.h.ucret_sekli === "karisik")) {
      hak += Number(s.h.hak_lt) || 0;
    }
    if (s.h.tur === "TAHSILAT" && SEKILLER.includes(s.h.sekil)) {
      var_.add(s.h.sekil);
    }
  }
  hak = C.yuvarla2(hak);
  const sekiller = SEKILLER.filter((x) => var_.has(x));
  const yag = hak > 0;
  if (net > 0) {
    return { durum: yag ? "KARISIK" : "BORCTA", borc: net, hak, sekiller };
  }
  if (yag && sekiller.length) {
    return { durum: "KARISIK", borc: 0, hak, sekiller };
  }
  if (yag) {
    return { durum: "YAG_ILE", borc: 0, hak, sekiller };
  }
  return { durum: "ODENDI", borc: 0, hak: 0, sekiller };
}

function rozetMetni(r) {
  if (r.durum === "ODENDI") {
    return r.sekiller.length ? "Ödendi · " + r.sekiller.join(" + ") : "Ödendi";
  }
  if (r.durum === "BORCTA") {
    return "Borçta · " + C.tlYaz(r.borc);
  }
  if (r.durum === "YAG_ILE") {
    return "Yağ ile · " + ltYaz(r.hak);
  }
  if (r.durum === "KARISIK") {
    const y = ltYaz(r.hak) + " yağ";
    return r.borc > 0 ? "Karışık · " + y + " + " + C.tlYaz(r.borc) + " borç" : "Karışık · " + y + " + " + r.sekiller.join(" + ");
  }
  if (r.durum === "OKUNAMADI") {
    return "Okunamadı";
  }
  return "Cari kaydı yok";
}

// ---------------------------------------------------------------- kokpit kartı: bugün (CariModel.bugun* ile aynı, 05:00 sınırı)
function gunAraligi(gun, gunBaslangic = "05:00") {
  const [y, m, d] = gun.split("-").map(Number);
  const eslesme = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(gunBaslangic || "");
  const dk = eslesme ? Number(eslesme[1]) * 60 + Number(eslesme[2]) : 5 * 60;
  const bas = Date.UTC(y, m - 1, d) - 3 * 3600 * 1000 + dk * 60 * 1000;
  return [bas, bas + 24 * 3600 * 1000];
}

function bugunTahsilat(gun) {
  const [bas, son] = gunAraligi(gun);
  let t = 0;
  for (const s of C.ekstre(hareketler)) {
    if (s.h.cozulemedi || s.ters || s.duzeltildi || s.h.tur !== "TAHSILAT") {
      continue;
    }
    if (Number(s.h.zaman) >= bas && Number(s.h.zaman) < son) {
      t += Math.round(Number(s.h.tutar_kurus) || 0);
    }
  }
  return t;
}

function bugunVeresiye(gun) {
  const [bas, son] = gunAraligi(gun);
  const siralar = [];
  for (const h of C.gecerliHareketler(hareketler)) {
    if (h.sira_id === null || h.sira_id === undefined || Number(h.zaman) < bas || Number(h.zaman) >= son) {
      continue;
    }
    if (!siralar.includes(Number(h.sira_id))) {
      siralar.push(Number(h.sira_id));
    }
  }
  return siralar.map(rozet).reduce((t, r) => t + (r.borc > 0 ? r.borc : 0), 0);
}

// ---------------------------------------------------------------- beklenenler
const harita = C.bakiyeHaritasi(hareketler);
let fabrikaninBorcu = 0;
for (const u of ureticiler) {
  const b = harita.get(Number(u.id)) || 0;
  if (b < 0) {
    fabrikaninBorcu -= b;
  }
}
const b = C.borclular(ureticiler, hareketler);
const tumu = C.bakiye(hareketler);
const okunamayan = Object.fromEntries(C.okunamayanHaritasi(hareketler).entries());

const uretici = {};
for (const u of ureticiler) {
  const hs = C.ureticininHareketleri(hareketler, u.id);
  const oz = C.ureticiOzeti(hs, ornek.simdi);
  const bak = C.bakiye(hs);
  uretici[u.id] = {
    ad: u.ad,
    koy: u.koy,
    not: u.not,
    cozulemedi: Boolean(u.cozulemedi),
    bakiye: bak.kurus,
    eksik: bak.eksik,
    bakiye_yaz: C.bakiyeYaz(bak.kurus),
    bakiye_cumlesi: C.bakiyeCumlesi(bak.kurus),
    ozet: {
      ...oz,
      son_odeme_yaz: oz.sonOdeme ? C.uzunTarih(oz.sonOdeme) : null,
      odeme_sekli_yazi: C.odemeSekliYazi(oz),
    },
    ekstre: C.ekstre(hs).map((s) => ({
      id: s.h.id,
      borc: s.borc,
      alacak: s.alacak,
      bakiye: s.bakiye,
      ters: s.ters,
      duzeltildi: s.duzeltildi,
      islem: C.islemMetni(s.h),
      tarih: C.kisaTarih(s.h.zaman),
    })),
  };
}

const rozetler = {};
const odemeRozetleri = {};
for (const id of ornek.siralar) {
  const r = rozet(id);
  rozetler[id] = { ...r, metin: rozetMetni(r) };
  const siraH = hareketler.filter((h) => h.sira_id !== null && h.sira_id !== undefined && Number(h.sira_id) === Number(id) && !h.silindi);
  odemeRozetleri[id] = {
    teslim_var: C.odemeRozetleri(true, siraH),
    teslim_yok: C.odemeRozetleri(false, siraH),
    kapali_teslim_var: C.odemeRozetleri(true, null),
    kapali_teslim_yok: C.odemeRozetleri(false, null),
  };
}

const tl = ornek.tl.map((k) => ({ kurus: k, tutar: C.tutarYaz(k), tl: C.tlYaz(k), bakiye: C.bakiyeYaz(k), cumle: C.bakiyeCumlesi(k) }));
const arama = ornek.arama.map((a) => ({ aranan: a, anahtar: C.aramaAnahtari(a), sonuc: C.ureticiAra(ureticiler, a).map((u) => u.id) }));

const sonuc = {
  kaynak: "web/sira/yaghane/js/cari.js + anahtar.js",
  kisa_ad: kisaAd,
  sir_hex: ornek.sir_hex,
  simdi: ornek.simdi,
  gun: ornek.gun,
  ham_uretici: { ureticiler: hamUreticiler },
  ham_cari: { hareketler: hamHareketler, devam: false },
  beklenen: {
    toplam_veresiye: b.toplam,
    borclular: b.liste.map((x) => ({ id: x.uretici.id, bakiye: x.bakiye })),
    borclu_sayisi: b.liste.length,
    fabrikanin_borcu: fabrikaninBorcu,
    bakiye_tumu: tumu.kurus,
    eksik_tumu: tumu.eksik,
    okunamayan,
    uretici,
    rozetler,
    odeme_rozetleri: odemeRozetleri,
    bugun_tahsilat: bugunTahsilat(ornek.gun),
    bugun_veresiye: bugunVeresiye(ornek.gun),
    tl,
    arama,
  },
};
writeFileSync(cikti, JSON.stringify(sonuc, null, 1) + "\n", "utf8");
console.log("cari örneği: " + ureticiler.length + " üretici, " + hareketler.length + " hareket, toplam veresiye " + C.tlYaz(b.toplam));
