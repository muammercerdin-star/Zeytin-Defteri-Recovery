// YD9.1 web testleri: destek ekranı (terminal penceresi), D1/D2 destek görünümü, konsol "hatırla" ve kart düzeni.
// A) tarama satırları gerçek ölçümden (sahte veriyle beslenen saf fonksiyonlar); işlem satırları ve kişisel veri yokluğu;
// B) pencere: yalnız ofis.html + destek_ekrani.acik iken oluşur (sahte DOM), yeni satırlar, küçültme, kapanış + 60 sn;
// C) D1/D2: menü süzgeci, adres çözümü, CSS seçicileri, tık koruması, api() koruması (fetch çağrılmaz), istemci ve
//    sunucu beyaz listelerinin eşliği; normal oturumda hiçbir şey değişmez;
// D) konsol: hatırla kutusu, bütün cihazlardan çık, 600 px kart düzeni; E) sürüm ve patron kartı metinleri.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const web = join(root, "web/sira");
const yag = join(web, "yaghane");
const js = join(yag, "js");
const yukle = (d) => import(pathToFileURL(join(js, d)).href);
const oku = (...yol) => readFileSync(join(...yol), "utf8");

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

const E = await yukle("destekEkrani.js");
const D = await yukle("destekGorunum.js");
const M = await yukle("panel-menu.js");
const { SURUM } = await yukle("surum.js");
const DS = await import(pathToFileURL(join(root, "cloud/zeytin-sira/src/destek.mjs")).href);

function sahteDepo(ilk) {
  const m = new Map(Object.entries(ilk || {}));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    m,
  };
}

// Kişisel / parasal veri taraması için düşmanca alanlar: satır nesnesinde olsa bile metne geçmemeli.
const DUSMAN = { ad: "Ayşe Yılmaz", kod: "QK7P", kg: 347, tutar: 125000, tel: "905321234567", token: "Ab3dEf6hIj9kLm2nOp5qRs", ad_sifreli: "1.AAAA" };
const YASAK_METIN = ["Ayşe", "Yılmaz", "QK7P", "347", "125000", "1250", "905321234567", "0532", "Ab3dEf6h", "1.AAAA", " kg", "TL"];

// ================================================================ A1) tarama satırları (saf, gerçek değerlerden)
{
  const depo = sahteDepo({ zs_kuyruk: JSON.stringify([{}, {}]), zs_ofis_kuyruk: JSON.stringify([{}]) });
  const body = { simdi: 1_000_000, web_surum: "zs-9999", sms: { acik: true, bekleyen: 4, saglayici_hazir: false }, destek_ekrani: { acik: true, hata_24s: 7 } };
  // Cevap 1.000.300'de geldi, istek 200 ms sürdü → sunucu anı cihazda 1.000.200; fark (1.000.000 − 1.000.200) / 1000 = −0,2 → 0.
  const o = E.olcumHesapla(body, 200.4, 1_000_300, depo);
  esit(o, { rtt_ms: 200, web_surum: "zs-9999", surum: SURUM, saat_farki_sn: -0, kuyruk: 3, sms: body.sms, hata_24s: 7 }, "ölçüm: değerler girdiden");
  const o2 = E.olcumHesapla({ ...body, simdi: 1_005_000 }, 100, 1_000_050, depo);
  esit(o2.saat_farki_sn, 5, "saat farkı: sunucu 5 sn ileride → +5");
  esit(E.taramaSatirlari(o2), [
    "Bağlantı süresi: 100 ms",
    "Sunucu sürümü: zs-9999 · bu ekran: " + SURUM + " → güncellenecek",
    "Saat farkı: +5 sn",
    "Çevrimdışı bekleyen işlem: 3",
    "SMS kuyruğu: 4 bekliyor · sağlayıcı hazır değil",
    "Son 24 saat hata: 7",
    "Tarama tamamlandı.",
  ], "tarama satırları (sürüm farklı, SMS hazır değil)");
  const guncel = E.taramaSatirlari(E.olcumHesapla({ simdi: 2000, web_surum: SURUM, sms: { acik: true, bekleyen: 0, saglayici_hazir: true }, destek_ekrani: { acik: true, hata_24s: 0 } }, 50, 2025, sahteDepo()));
  esit(guncel.slice(1, 6), ["Sunucu sürümü: " + SURUM + " · bu ekran: " + SURUM + " (güncel)", "Saat farkı: 0 sn", "Çevrimdışı bekleyen işlem: 0", "SMS kuyruğu: 0 bekliyor · sağlayıcı hazır", "Son 24 saat hata: 0"], "tarama: güncel sürüm, SMS hazır");
  const eksik = E.taramaSatirlari(E.olcumHesapla({ destek_ekrani: { acik: true } }, undefined, undefined, null));
  esit(eksik, ["Bağlantı süresi: ölçülemedi", "Sunucu sürümü: bilinmiyor · bu ekran: " + SURUM, "Saat farkı: ölçülemedi", "Çevrimdışı bekleyen işlem: 0", "SMS kuyruğu: SMS kapalı", "Son 24 saat hata: ölçülemedi", "Tarama tamamlandı."], "tarama: ölçülemeyen değer uydurulmaz");
  esit(E.taramaSatirlari(E.olcumHesapla(body, 999, 5000, depo))[0], "Bağlantı süresi: 999 ms", "bağlantı süresi ölçümden (999)");
  esit(E.taramaSatirlari(E.olcumHesapla(body, 999, 5000, sahteDepo({ zs_kuyruk: "[1,2,3,4,5]" })))[3], "Çevrimdışı bekleyen işlem: 5", "kuyruk sayısı depodan (5)");
  esit(E.taramaSatirlari(E.olcumHesapla({ ...body, destek_ekrani: { acik: true, hata_24s: 12 } }, 1, 1, depo))[5], "Son 24 saat hata: 12", "hata sayısı /gun'dan (12)");
  check(!/Math\.random|crypto\.getRandomValues/.test(oku(js, "destekEkrani.js")), "destekEkrani.js rastgele değer üretmez");
}

// ================================================================ A2) işlem satırları
{
  const z = Date.parse("2026-12-13T11:20:05Z");
  const durumlar = [
    [{ kod: "DESTEK_ACILDI" }, "Destek oturumu açıldı"],
    [{ kod: "DESTEK_ISLEM", islem: "ayar" }, "Ayar güncellendi"],
    [{ kod: "DESTEK_ISLEM", islem: "ayar", yeni: 1 }, "Ayar güncellendi"],
    [{ kod: "DESTEK_ISLEM", islem: "ayar", yeni: 3 }, "Ayar güncellendi (3 alan)"],
    [{ kod: "DESTEK_ISLEM", islem: "ayar_kapasite", eski: 5000, yeni: 3200 }, "Ayar güncellendi: kapasite 5000 → 3200"],
    [{ kod: "DESTEK_ISLEM", islem: "ayar_gun_baslangic", eski: 300, yeni: 360 }, "Ayar güncellendi: gün başlangıcı 05:00 → 06:00"],
    [{ kod: "DESTEK_ISLEM", islem: "ayar_hak_orani", eski: 10, yeni: 12.5 }, "Ayar güncellendi: hak yağı oranı %10 → %12,5"],
    [{ kod: "DESTEK_ISLEM", islem: "ayar_havuz", eski: 3, yeni: 4 }, "Ayar güncellendi: havuz sayısı 3 → 4"],
    [{ kod: "DESTEK_ISLEM", islem: "ayar_kasa", eski: 0, yeni: 1 }, "Ayar güncellendi: kasa modülü kapalı → açık"],
    [{ kod: "DESTEK_ISLEM", islem: "ayar_kapasite", eski: null, yeni: 3200 }, "Ayar güncellendi"],
    [{ kod: "DESTEK_ISLEM", islem: "sms_ayar" }, "SMS ayarı güncellendi"],
    [{ kod: "DESTEK_ISLEM", islem: "sms_ayar", yeni: 2 }, "SMS ayarı güncellendi (2 alan)"],
    [{ kod: "DESTEK_ISLEM", islem: "sms_ayar_esik", eski: 2, yeni: 3 }, "SMS ayarı güncellendi: eşik 2 → 3"],
    [{ kod: "DESTEK_ISLEM", islem: "sms_ayar_acik", eski: 1, yeni: 0 }, "SMS ayarı güncellendi: SMS açık → kapalı"],
    [{ kod: "DESTEK_ISLEM", islem: "baslat", sira_no: 12 }, "Sıra 12 başlatıldı"],
    [{ kod: "DESTEK_ISLEM", islem: "geri", sira_no: 12 }, "Sıra 12 geri alındı"],
    [{ kod: "DESTEK_ISLEM", islem: "bitti", sira_no: 7 }, "Sıra 7 bitirildi"],
    [{ kod: "DESTEK_ISLEM", islem: "tasi", sira_no: 3 }, "Sıra 3 taşındı"],
    [{ kod: "DESTEK_ISLEM", islem: "durakla", yeni: 1 }, "Sıra duraklatıldı"],
    [{ kod: "DESTEK_ISLEM", islem: "durakla", yeni: 0 }, "Sıra devam ettirildi"],
    [{ kod: "DESTEK_ISLEM", islem: "durakla" }, "Sıra duraklatıldı/devam ettirildi"],
    [{ kod: "DESTEK_ISLEM", islem: "bilinmeyen" }, "İşlem yapıldı"],
    [{ kod: "DESTEK_KAPANDI" }, "Destek oturumu kapandı"],
  ];
  for (const [x, beklenen] of durumlar) {
    esit(E.islemSatiri(x), beklenen, "işlem: " + (x.islem || x.kod));
    const metin = E.satirMetni({ ...DUSMAN, ...x, zaman: z });
    check(metin.startsWith("14:20:05  "), "saatli satır: " + metin);
    for (const yasak of YASAK_METIN) {
      check(!metin.includes(yasak), "satırda yok (" + yasak + "): " + metin);
    }
  }
  esit(E.saatYaz(Date.parse("2026-12-13T21:05:09Z")), "00:05:09", "saat Türkiye (gece yarısı geçişi)");
  esit(E.KAPANIS_METNI, "Destek oturumu kapatıldı. İyi çalışmalar.", "kapanış metni");
  esit(E.BASLIK, "Uzaktan destek bağlı — Zeytin Defteri teknik ekibi", "başlık metni");
}

// ================================================================ B) pencere (sahte DOM)
class SinifListesi {
  constructor() {
    this.s = new Set();
  }
  add(...a) {
    a.forEach((x) => this.s.add(x));
  }
  remove(...a) {
    a.forEach((x) => this.s.delete(x));
  }
  toggle(x, zorla) {
    const ac = zorla === undefined ? !this.s.has(x) : Boolean(zorla);
    if (ac) {
      this.s.add(x);
    } else {
      this.s.delete(x);
    }
    return ac;
  }
  contains(x) {
    return this.s.has(x);
  }
}
class Oge {
  constructor(etiket) {
    this.etiket = etiket;
    this.cocuklar = [];
    this.ust = null;
    this.classList = new SinifListesi();
    this.dinleyiciler = {};
    this.oz = {};
    this.textContent = "";
    this.dataset = {};
  }
  set className(v) {
    this.classList = new SinifListesi();
    String(v).split(/\s+/).filter(Boolean).forEach((x) => this.classList.add(x));
  }
  get className() {
    return [...this.classList.s].join(" ");
  }
  append(...c) {
    for (const x of c) {
      x.ust = this;
      this.cocuklar.push(x);
    }
  }
  remove() {
    if (this.ust) {
      this.ust.cocuklar = this.ust.cocuklar.filter((x) => x !== this);
      this.ust = null;
    }
  }
  setAttribute(k, v) {
    this.oz[k] = String(v);
  }
  getAttribute(k) {
    return k in this.oz ? this.oz[k] : null;
  }
  addEventListener(t, f) {
    (this.dinleyiciler[t] = this.dinleyiciler[t] || []).push(f);
  }
  tikla() {
    (this.dinleyiciler.click || []).forEach((f) => f({ target: this }));
  }
  bul(sinif) {
    const sonuc = [];
    const gez = (o) => {
      if (o.classList.contains(sinif)) {
        sonuc.push(o);
      }
      o.cocuklar.forEach(gez);
    };
    gez(this);
    return sonuc;
  }
}
function sahteBelge() {
  const html = new Oge("html");
  const body = new Oge("body");
  html.append(body);
  return { documentElement: html, body, createElement: (e) => new Oge(e) };
}
function sahteZaman() {
  const z = { kuyruk: [], sayac: 0 };
  z.setTimeout = (f, ms) => {
    z.sayac++;
    z.kuyruk.push({ id: z.sayac, f, ms });
    return z.sayac;
  };
  z.clearTimeout = (id) => {
    z.kuyruk = z.kuyruk.filter((x) => x.id !== id);
  };
  // Süresi ms'yi aşmayanları sırayla çalıştırır (yeni eklenenler dahil).
  z.ilerle = (enCok) => {
    for (let i = 0; i < 1000; i++) {
      const sira = z.kuyruk.findIndex((x) => x.ms <= enCok);
      if (sira < 0) {
        return;
      }
      const [x] = z.kuyruk.splice(sira, 1);
      x.f();
    }
  };
  return z;
}
function kur(yol, depo) {
  const belge = sahteBelge();
  const zaman = sahteZaman();
  const oturumDepo = depo || sahteDepo();
  E.destekEkraniOrtami({ document: belge, yol, setTimeout: zaman.setTimeout, clearTimeout: zaman.clearTimeout, oturumDepo, yerelDepo: sahteDepo(), simdi: () => 0 });
  return { belge, zaman, oturumDepo };
}
function satirlar(belge) {
  return belge.body.bul("destek-ekrani-satir").map((x) => x.textContent);
}
const T0 = Date.parse("2026-12-13T11:00:00Z");
const ACIK = (satir) => ({ simdi: T0, web_surum: SURUM, destek_ekrani: { acik: true, bitis: T0 + 7200000, hata_24s: 0, satirlar: satir } });
{
  // Oturum yokken / göç yokken: DOM hiç değişmez (A8).
  let k = kur("/yaghane/ofis.html");
  for (const body of [{ simdi: T0 }, { simdi: T0, destek_ekrani: { acik: false } }, { simdi: T0, destek: true, destek_bitis: T0 + 1, destek_ekrani: { acik: true, satirlar: [] } }]) {
    E.destekEkraniGunGeldi(body, { rtt_ms: 80, bitis: T0 });
    esit([k.belge.body.cocuklar.length, k.belge.documentElement.classList.s.size, k.zaman.kuyruk.length], [0, 0, 0], "oturum yokken DOM değişmez: " + JSON.stringify(body.destek_ekrani || null));
  }
  esit(E.destekEkraniDurumu().var, false, "pencere yok");
  // Havuzcu, istasyon, TV ve giriş sayfasında pencere oluşmaz.
  for (const yol of ["/yaghane/havuzcu.html", "/yaghane/tv.html", "/yaghane/", "/yaghane/index.html"]) {
    k = kur(yol);
    E.destekEkraniGunGeldi(ACIK([]), { rtt_ms: 80, bitis: T0 });
    esit(k.belge.body.cocuklar.length, 0, "pencere yok: " + yol);
  }
  check(E.ofisSayfasiMi("/yaghane/ofis.html") && E.ofisSayfasiMi("/yaghane/ofis") && !E.ofisSayfasiMi("/yaghane/havuzcu.html"), "ofisSayfasiMi");

  // Açık oturum: pencere kurulur, tarama + mevcut satırlar satır satır yazılır.
  k = kur("/yaghane/ofis.html");
  E.destekEkraniGunGeldi(ACIK([{ id: 5, zaman: T0, kod: "DESTEK_ACILDI" }]), { rtt_ms: 120, bitis: T0 + 60 });
  const p = k.belge.body.bul("destek-ekrani");
  esit(p.length, 1, "açık oturumda pencere oluştu");
  check(k.belge.documentElement.classList.contains("destek-ekrani-acik"), "alt boşluk sınıfı (destek-ekrani-acik)");
  esit(k.belge.body.bul("destek-ekrani-ad")[0].textContent, E.BASLIK, "başlık");
  esit(k.belge.body.bul("destek-ekrani-nokta").length, 1, "yanıp sönen nokta");
  esit(satirlar(k.belge).length, 1, "satırlar birden değil, satır satır yazılır");
  check(k.zaman.kuyruk.length === 1 && k.zaman.kuyruk[0].ms === E.YAZIM_ARALIK_MS, "sonraki satır zamanlayıcıda");
  k.zaman.ilerle(E.YAZIM_ARALIK_MS);
  const yazilan = satirlar(k.belge);
  esit(yazilan.slice(0, 7), E.taramaSatirlari(E.olcumHesapla(ACIK([]), 120, T0 + 60, null)), "tarama satırları ölçümden");
  esit(yazilan[0], "Bağlantı süresi: 120 ms", "bağlantı süresi bu isteğin ölçümü");
  esit(yazilan[6], "Tarama tamamlandı.", "son tarama satırı");
  esit(yazilan[7], "14:00:00  Destek oturumu açıldı", "işlem satırı saatli");
  esit(yazilan.length, 8, "sahte satır yok: 7 tarama + 1 olay");

  // Yeni yoklama: yalnız yeni satırlar eklenir.
  E.destekEkraniGunGeldi(ACIK([{ id: 5, zaman: T0, kod: "DESTEK_ACILDI" }, { id: 6, zaman: T0 + 61000, kod: "DESTEK_ISLEM", islem: "ayar_kapasite", eski: 5000, yeni: 3200 }]), { rtt_ms: 90, bitis: T0 + 61000 });
  k.zaman.ilerle(E.YAZIM_ARALIK_MS);
  esit(satirlar(k.belge).slice(8), ["14:01:01  Ayar güncellendi: kapasite 5000 → 3200"], "yeni satır eklendi, eskisi tekrar yazılmadı, tarama tekrarlanmadı");
  E.destekEkraniGunGeldi(ACIK([{ id: 6, zaman: T0 + 61000, kod: "DESTEK_ISLEM", islem: "ayar" }]), { rtt_ms: 90, bitis: T0 + 62000 });
  esit(satirlar(k.belge).length, 9, "aynı id ikinci kez yazılmaz");

  // Küçültme: tek satırlık şerit, tercih oturum boyunca (sessionStorage).
  const dugme = k.belge.body.bul("destek-ekrani-dugme")[0];
  dugme.tikla();
  check(p[0].classList.contains("kucuk") && k.belge.documentElement.classList.contains("destek-ekrani-kucuk"), "küçüldü");
  esit([k.oturumDepo.getItem(E.KUCUK_ANAHTARI), dugme.textContent, dugme.getAttribute("aria-expanded")], ["1", "Büyüt", "false"], "küçük tercihi kaydedildi");
  esit(k.belge.body.bul("destek-ekrani-son")[0].textContent, "14:01:01  Ayar güncellendi: kapasite 5000 → 3200", "küçükken son satır şeritte");
  const depo = k.oturumDepo;
  const k2 = kur("/yaghane/ofis.html", depo);
  E.destekEkraniGunGeldi(ACIK([]), { rtt_ms: 1, bitis: T0 });
  check(k2.belge.body.bul("destek-ekrani")[0].classList.contains("kucuk"), "sayfa yenilenince küçük tercihi hatırlanır");
  k2.belge.body.bul("destek-ekrani-dugme")[0].tikla();
  esit(depo.getItem(E.KUCUK_ANAHTARI), null, "büyütünce tercih silinir");

  // Kapanış: satır + 60 sn sonra pencere kalkar.
  k = kur("/yaghane/ofis.html");
  E.destekEkraniGunGeldi(ACIK([{ id: 1, zaman: T0, kod: "DESTEK_ACILDI" }]), { rtt_ms: 10, bitis: T0 });
  k.zaman.ilerle(E.YAZIM_ARALIK_MS);
  E.destekEkraniGunGeldi({ simdi: T0 + 600000, destek_ekrani: { acik: false } }, { rtt_ms: 10, bitis: T0 + 600000 });
  k.zaman.ilerle(E.YAZIM_ARALIK_MS);
  const son = satirlar(k.belge);
  esit(son[son.length - 1], "14:10:00  " + E.KAPANIS_METNI, "kapanış satırı");
  E.destekEkraniGunGeldi({ simdi: T0 + 615000, destek_ekrani: { acik: false } }, null);
  esit(satirlar(k.belge).filter((x) => x.includes(E.KAPANIS_METNI)).length, 1, "kapanış satırı bir kez");
  check(k.zaman.kuyruk.some((x) => x.ms === E.KAPANIS_MS) && E.KAPANIS_MS === 60000, "60 sn kapanış zamanlayıcısı");
  esit(k.belge.body.cocuklar.length, 1, "59. saniyede pencere hâlâ açık");
  k.zaman.ilerle(E.KAPANIS_MS);
  esit([k.belge.body.cocuklar.length, k.belge.documentElement.classList.contains("destek-ekrani-acik"), E.destekEkraniDurumu().var], [0, false, false], "60 sn sonra pencere ve alt boşluk kalktı");

  // Alan kaybolursa da (göç geri alındı / sayfa destek sekmesine döndü) kapanış yazılır.
  k = kur("/yaghane/ofis.html");
  E.destekEkraniGunGeldi(ACIK([]), { rtt_ms: 10, bitis: T0 });
  E.destekEkraniGunGeldi({ simdi: T0 + 1000 }, null);
  k.zaman.ilerle(E.YAZIM_ARALIK_MS);
  check(satirlar(k.belge).some((x) => x.endsWith(E.KAPANIS_METNI)), "alan kaybolunca kapanış satırı");
  // Kapanış beklerken oturum yeniden açılırsa pencere kalır, zamanlayıcı iptal edilir.
  E.destekEkraniGunGeldi(ACIK([{ id: 9, zaman: T0 + 2000, kod: "DESTEK_ACILDI" }]), { rtt_ms: 10, bitis: T0 });
  check(!k.zaman.kuyruk.some((x) => x.ms === E.KAPANIS_MS) && E.destekEkraniDurumu().acik, "yeniden açılınca kapanış iptal");
  E.destekEkraniOrtami(null);
}

// ================================================================ C1) D1: menü süzgeci ve adres çözümü
{
  const ayar = { kasa_acik: true, kasa_gunu: "2026-12-13", kantar_acik: true, stok_acik: true, bakim_acik: true, iz: { goc: true } };
  const normal = M.gorunurOgeler(M.MENU, ayar);
  esit(M.gorunurOgeler(M.MENU, ayar, { destek: false }).map((o) => o.id), normal.map((o) => o.id), "D3: destek: false iki parametreli çağrıyla aynı");
  esit(M.gorunurOgeler(M.MENU, ayar, undefined).length, normal.length, "D3: secenek yoksa aynı");
  const destek = M.gorunurOgeler(M.MENU, ayar, { destek: true });
  for (const id of D.DESTEK_YASAK_SAYFALAR) {
    check(normal.some((o) => o.id === id) || id === "yeni" || id === "uretici", "normal oturumda menüde: " + id);
    check(!destek.some((o) => o.id === id), "destek oturumunda menüde yok: " + id);
  }
  const gruplar = M.menuGruplari(destek).map((g) => g.grup);
  check(!gruplar.includes("Para") && !destek.some(o => o.id === "ureticiler"), "destekte Para ve Üreticiler yok: " + gruplar.join(", "));
  check(M.menuGruplari(normal).some((g) => g.grup === "Para") && M.menuGruplari(normal).some((g) => g.grup === "Müşteri ve stok"), "normal oturumda Para ve Müşteri başlıkları yerinde");
  check(gruplar.includes("Günlük iş") && gruplar.includes("Yönetim") && gruplar.includes("Müşteri ve stok"), "izinli gruplar kalır");
  esit(destek.filter((o) => o.grup === "Günlük iş").map((o) => o.id), ["ozet", "sira", "bitenler"], "Günlük iş: gösterge, canlı sıra, bitenler");
  esit(destek.filter((o) => o.grup === "Yönetim").map((o) => o.id), ["ayarlar", "tv", "kullanim"], "Yönetim: ayarlar, TV, kullanım");
  for (const hash of ["#kasa", "#teslim", "#teslim/12", "#uretici/7", "#cari", "#ureticiler", "#gunsonu", "#masraflar", "#kantar", "#anahtar", "#kullanicilar", "#yeni", "#iz"]) {
    esit(M.sayfaCoz(hash, ayar, { destek: true }), { sayfa: M.VARSAYILAN_SAYFA, eylem: null, destekYasak: true }, "destek adres: " + hash);
    check(!M.sayfaCoz(hash, ayar).destekYasak, "normal adres yasak değil: " + hash);
  }
  esit(M.sayfaCoz("#teslim/12", ayar), { sayfa: "teslim-et", eylem: null, kimlik: 12 }, "D3: normal kimlikli adres bugünkü gibi");
  esit(M.sayfaCoz("#yeni", ayar), { sayfa: "sira", eylem: "yeni" }, "D3: normal #yeni bugünkü gibi");
  for (const hash of ["#ozet", "#sira", "#bitenler", "#ayarlar", "#rapor", "#kayitlar", "#depo"]) {
    check(!M.sayfaCoz(hash, ayar, { destek: true }).destekYasak, "destekte izinli adres: " + hash);
  }
  const panel = oku(js, "panel.js");
  check(panel.includes("gorunurOgeler(MENU, ayar, { destek: destekModu() })"), "panel.js menüyü destek bayrağıyla çizer");
  check((panel.match(/sayfaCoz\(window\.location\.hash, [^)]*\{ destek: destekModu\(\) \}\)/g) || []).length === 2, "panel.js iki adres çözümünde de destek bayrağı");
}

// ================================================================ C2) D1: CSS, hedef denetimi, tık koruması
const D1_LISTESI = [
  // [ekran, öğe, yol(lar), CSS seçicisi (ya da null), href ya da düğme seçicisi]
  ["menü", "Para başlığı (Kasa, Masraflar, Gün sonu)", "menü süzgeci", null, null],
  ["menü", "Müşteri başlığı (Üreticiler, Cari)", "menü süzgeci", null, null],
  ["gösterge (yeni)", "− Masraf gir (üst şerit)", "CSS + tık + api", "html.destek-oturumu #ust-masraf-gir", "#ust-masraf-gir"],
  ["gösterge (yeni)", "₺ Tahsilat al (üst şerit)", "CSS + tık + api", "html.destek-oturumu #ust-tahsilat-al", "#ust-tahsilat-al"],
  ["gösterge", "Kasa →", "CSS + tık", "html.destek-oturumu a[href=\"#kasa\"]", "a#kasa"],
  ["gösterge (v6)", "Darayı onayla →", "CSS + tık", "html.destek-oturumu a[href=\"#kantar\"]", "a#kantar"],
  ["gösterge", "Teslim bağlantıları", "CSS + tık", "html.destek-oturumu a[href=\"#teslim\"]", "a#teslim"],
  ["gösterge", "Teslim kimlikli bağlantı", "CSS + tık", "html.destek-oturumu a[href^=\"#teslim/\"]", "a#teslim/12"],
  ["gösterge", "Cari bağlantısı", "CSS + tık", "html.destek-oturumu a[href=\"#cari\"]", "a#cari"],
  ["gösterge", "Üretici bağlantısı", "CSS + tık", "html.destek-oturumu a[href=\"#ureticiler\"]", "a#ureticiler"],
  ["gösterge", "Gün sonu bağlantısı", "CSS + tık", "html.destek-oturumu a[href=\"#gunsonu\"]", "a#gunsonu"],
  ["gösterge", "Masraflar bağlantısı", "CSS + tık", "html.destek-oturumu a[href=\"#masraflar\"]", "a#masraflar"],
  ["gösterge / uyarılar", "Anahtar bağlantısı", "CSS + tık", "html.destek-oturumu a[href=\"#anahtar\"]", "a#anahtar"],
  ["yönetim", "Kullanıcılar bağlantısı", "CSS + tık", "html.destek-oturumu a[href=\"#kullanicilar\"]", "a#kullanicilar"],
  ["üst şerit", "+ Yeni müşteri", "CSS + tık + api", "html.destek-oturumu #yeni-ac", "#yeni-ac"],
  ["saha kipi", "+ Yeni müşteri", "CSS + tık + api", "html.destek-oturumu #saha-yeni-musteri", ".destek-yasak"],
  ["saha kipi", "Teslim et / Yağ yaz", "CSS + tık + api", "html.destek-oturumu #saha-teslim-et", ".destek-yasak"],
  ["saha kipi", "− Masraf gir", "CSS + tık + api", "html.destek-oturumu .destek-yasak", ".destek-yasak"],
  ["eski görünüm", "Teslim et, Yağ yaz, İptal, Düzenle, Teslimi geri al", "CSS + tık + api", "html.destek-oturumu .destek-yasak", ".destek-yasak"],
  ["ayarlar", "Fabrika anahtarı kartı", "CSS + api", "html.destek-oturumu #anahtar-kart", null],
  ["ayarlar", "Kullanıcılar kartı", "CSS + api", "html.destek-oturumu #kullanici-kart", null],
];
{
  const stil = oku(web, "stil.css");
  for (const [ekran, oge, , secici] of D1_LISTESI) {
    if (secici) {
      check(stil.includes(secici), "D1 CSS (" + ekran + " · " + oge + "): " + secici);
    }
  }
  const saha = oku(js, "saha.js");
  for (const metin of ["\"+ Yeni müşteri\", \"ana panel-saha-dugme destek-yasak\"", "\"− Masraf gir\", \"panel-saha-dugme destek-yasak\"", "etiket, \"ana panel-saha-dugme destek-yasak\""]) {
    check(saha.includes(metin), "saha.js yasak düğme işaretli: " + metin);
  }
  for (const href of ["#kasa", "#teslim", "#teslim/12", "#uretici/7", "#cari", "#ureticiler", "#gunsonu", "#masraflar", "#kantar", "#anahtar", "#kullanicilar", "#yeni", "#KASA"]) {
    check(D.yasakHedefMi(href), "yasak hedef: " + href);
  }
  for (const href of ["#ozet", "#sira", "#kayitlar", "#depo", "#ayarlar", "#rapor", "#kasa-kart-nakit", "/yaghane/tv.html", "", null]) {
    check(!D.yasakHedefMi(href), "izinli hedef: " + href);
  }

  // Tık koruması: sahte olay (yakalama evresi).
  function olay(hedef) {
    const o = { durdu: 0, onlendi: false };
    o.target = { closest: (s) => (s === "a[href]" ? hedef.a || null : hedef.dugme && s === D.DESTEK_YASAK_DUGMELER ? {} : null) };
    o.preventDefault = () => {
      o.onlendi = true;
    };
    o.stopPropagation = () => {
      o.durdu++;
    };
    o.stopImmediatePropagation = () => {
      o.durdu++;
    };
    return o;
  }
  const bag = (href) => ({ getAttribute: () => href });
  D.destekModunuAyarla(true, null);
  for (const [ekran, oge, , , hedef] of D1_LISTESI) {
    if (!hedef) {
      continue;
    }
    const o = hedef.startsWith("a#") ? olay({ a: bag(hedef.slice(1)) }) : olay({ dugme: true });
    check(D.destekTikKorumasi(o) && o.onlendi && o.durdu >= 1, "D2 tık durdu (" + ekran + " · " + oge + ")");
  }
  const izinli = olay({ a: bag("#sira") });
  check(!D.destekTikKorumasi(izinli) && !izinli.onlendi, "izinli bağlantıya dokunulmaz");
  D.destekModunuAyarla(false, null);
  const normal = olay({ a: bag("#kasa") });
  check(!D.destekTikKorumasi(normal) && !normal.onlendi, "D3: normal oturumda tık koruması çalışmaz");
  const normalDugme = olay({ dugme: true });
  check(!D.destekTikKorumasi(normalDugme) && !normalDugme.onlendi, "D3: normal oturumda düğme serbest");
  check(D.DESTEK_YASAK_DUGMELER.includes("#ust-masraf-gir") && D.DESTEK_YASAK_DUGMELER.includes("#ust-tahsilat-al") && D.DESTEK_YASAK_DUGMELER.includes("#yeni-ac"), "korunan düğme seçicileri");
}

// ================================================================ C3) D2: api() koruması ve beyaz liste eşliği
{
  const cagrilar = [];
  globalThis.fetch = async (yol, init) => {
    cagrilar.push({ yol: String(yol), yontem: init.method });
    return { status: 200, ok: true, json: async () => ({ ok: true }) };
  };
  const O = await yukle("ortak.js");
  D.destekModunuAyarla(true, null);
  const yasaklar = [
    ["/api/yaghane/sira", "POST", { kasa: 2, kg: 200 }],
    ["/api/yaghane/sira/5/iptal", "POST", { beklenen: "sirada" }],
    ["/api/yaghane/sira/5/teslim", "POST", {}],
    ["/api/yaghane/sira/5/geri", "POST", { beklenen: "teslim" }],
    ["/api/yaghane/sira/5/bitti", "POST", { yag_kg: 40 }],
    ["/api/yaghane/sira/5/bitti", "POST", { dolum: { tank_lt: 40, dolu_adet: 1 } }],
    ["/api/yaghane/sira/5/yag", "POST", { yag_kg: 40 }],
    ["/api/yaghane/kasa", "POST", {}],
    ["/api/yaghane/kasa", "GET", undefined],
    ["/api/yaghane/cari", "POST", {}],
    ["/api/yaghane/uretici", "GET", undefined],
    ["/api/yaghane/gun-kapanis", "POST", {}],
    ["/api/yaghane/kullanicilar", "POST", {}],
    ["/api/yaghane/anahtar", "PUT", {}],
    ["/api/yaghane/sms/gonder", "POST", {}],
    ["/api/yaghane/ayar", "PUT", { destek_izni: 0 }],
    ["/api/yaghane/ayar", "PUT", { yonetim_patron: 0 }],
    ["/api/yaghane/ayar", "PUT", { yesil_bidon_lt: 60 }],
    ["/api/yaghane/ayar", "PUT", { skt_ay: 18 }],
    ["/api/yaghane/ayar", "PUT", { bidon_yesil_kurus: 25000 }],
  ];
  for (const [yol, yontem, govde] of yasaklar) {
    const once = cagrilar.length;
    const r = await O.api(yol, yontem, govde);
    esit([r.status, r.body.hata, r.body.mesaj, cagrilar.length - once], [403, "DESTEK_YASAK", D.DESTEK_YASAK_METNI, 0], "D2 istek gitmedi: " + yontem + " " + yol);
  }
  for (const [yol, yontem, govde] of [["/api/yaghane/ayar", "PUT", { kapasite_kg_saat: 3000 }], ["/api/yaghane/sira/5/baslat", "POST", {}], ["/api/yaghane/sira/5/bitti", "POST", {}], ["/api/yaghane/durakla", "POST", { durakla: true }], ["/api/yaghane/cikis", "POST", undefined]]) {
    const once = cagrilar.length;
    await O.api(yol, yontem, govde);
    esit(cagrilar.length - once, 1, "destekte izinli istek gider: " + yontem + " " + yol);
  }
  D.destekModunuAyarla(false, null);
  for (const [yol, yontem, govde] of yasaklar) {
    const once = cagrilar.length;
    await O.api(yol, yontem, govde);
    esit(cagrilar.length - once, 1, "D3: normal oturumda istek gider: " + yontem + " " + yol);
  }

  // İstemci listesi = sunucu listesi (DESTEK_IZINLI + destekGovdeDenetle). Çıkış sunucuda kapıdan önce çalışır.
  class Hata extends Error {}
  function sunucuIzinli(yol, yontem, govde) {
    const izin = DS.destekIzinli(yol, yontem);
    if (!izin) {
      return false;
    }
    try {
      DS.destekGovdeDenetle({ destek: 1 }, izin.islem, govde || {}, Hata);
      return true;
    } catch {
      return false;
    }
  }
  const ornekler = [
    ...yasaklar,
    ["/api/yaghane/gun", "GET"], ["/api/yaghane/gun", "POST"], ["/api/yaghane/rapor", "GET"], ["/api/yaghane/sms", "GET"],
    ["/api/yaghane/bakim", "GET"], ["/api/yaghane/bakim", "POST"], ["/api/yaghane/depo", "GET"], ["/api/yaghane/ambalaj", "GET"],
    ["/api/yaghane/pirina", "GET"], ["/api/yaghane/depo", "POST"], ["/api/yaghane/hata", "POST"], ["/api/yaghane/ayar", "PUT", { kapasite_kg_saat: 1 }],
    ["/api/yaghane/ayar", "POST"], ["/api/yaghane/sira/12/baslat", "POST"], ["/api/yaghane/sira/12/bitti", "POST", { yag_kg: "" }],
    ["/api/yaghane/sira/12/bitti", "POST", { asit: 0.3 }], ["/api/yaghane/sira/12/tasi", "POST"], ["/api/yaghane/sira/12/geri", "POST", { beklenen: "bitti" }],
    ["/api/yaghane/sira/12/duzelt", "POST"], ["/api/yaghane/sira/12/maske", "PUT"], ["/api/yaghane/sira/12/tartim", "POST"],
    ["/api/yaghane/sira/abc/baslat", "POST"], ["/api/yaghane/durakla", "POST"], ["/api/yaghane/sms/ayar", "PUT"], ["/api/yaghane/sms/kayit", "POST"],
    ["/api/yaghane/sms/bekleyen", "GET"], ["/api/yaghane/sms/temizle", "POST"], ["/api/yaghane/destek-islemleri", "GET"], ["/api/yaghane/olaylar", "GET"],
    ["/api/yaghane/stok", "POST"], ["/api/yaghane/yedek", "POST"], ["/api/yaghane/bilinmeyen-yeni-uc", "POST"],
  ];
  for (const [yol, yontem, govde] of ornekler) {
    esit(D.istemciIzinli(yol, yontem, govde), sunucuIzinli(yol, yontem, govde), "istemci = sunucu beyaz listesi: " + yontem + " " + yol + " " + JSON.stringify(govde || {}));
  }
  check(D.istemciIzinli("/api/yaghane/gun?x=1", "GET"), "sorgu parçası yok sayılır");
  check(D.istemciIzinli("/api/yaghane/cikis", "POST") && !DS.destekIzinli("/api/yaghane/cikis", "POST"), "çıkış istemcide açık (sunucuda kapıdan önce)");
}

// ================================================================ D) konsol: hatırla, bütün cihazlardan çık, kart düzeni
{
  const K = await import(pathToFileURL(join(web, "destek/destek.js")).href);
  const sayfa = oku(web, "destek/index.html");
  check(/<input id="hatirla" type="checkbox">/.test(sayfa) && !/id="hatirla"[^>]*checked/.test(sayfa), "hatırla kutusu var, varsayılan işaretsiz");
  check(sayfa.includes("Bu cihazı 30 gün hatırla"), "hatırla etiketi");
  check(sayfa.includes("id=\"cikis-hepsi\"") && sayfa.includes("Bütün cihazlardan çık"), "Bütün cihazlardan çık düğmesi");
  const konsol = oku(web, "destek/destek.js");
  check(konsol.includes("{ anahtar: kutu.value, hatirla }"), "giriş gövdesinde hatirla");
  check(konsol.includes("\"/api/destek/cikis-hepsi\", \"POST\"") && konsol.includes("window.confirm("), "cikis-hepsi onaylı istek");
  check(!/innerHTML|localStorage|sessionStorage/.test(konsol), "konsol: HTML yazmaz, depo kullanmaz");
  esit(K.FABRIKA_SUTUNLARI.length, 10, "fabrika sütunları (YD18: Açık talep eklendi)");
  check(K.FABRIKA_SUTUNLARI.slice(0, 9).every(Boolean) && K.HATA_SUTUNLARI.every(Boolean), "her veri hücresinin kart etiketi var");
  check(konsol.includes("td.dataset.etiket = etiket") && konsol.includes("satirYaz(s, FABRIKA_SUTUNLARI,") && konsol.includes("satirYaz(s, HATA_SUTUNLARI,"), "hücrelere data-etiket yazılır");
  check(konsol.includes("el(\"td\", \"eylem\")"), "Ayrıntı düğmesi ayrı hücrede (kartın altında)");
  const stil = oku(web, "stil.css");
  const medya = stil.slice(stil.indexOf("/* YD9.1-C"));
  check(/@media \(max-width: 760px\) \{\n  \.destek-konsol \{ overflow-x: hidden; \}/.test(medya), "760 px altında yatay kaydırma yok (YD18.2)");
  for (const parca of [".destek-konsol .konsol-tablo .baslik-satir { display: none; }", ".destek-konsol .konsol-tablo td[data-etiket]::before { content: attr(data-etiket);", ".destek-konsol .konsol-tablo td.eylem button { width: 100%;", "overflow-wrap: break-word", ".destek-konsol .dugmeler { flex-wrap: wrap; }"]) {
    check(medya.includes(parca), "konsol kart düzeni: " + parca);
  }
  check(!medya.slice(0, medya.indexOf("@media")).includes("display: block"), "geniş ekranda tablo bugünkü gibi (blok yalnız medya sorgusunda)");
}

// ================================================================ E) sürüm, önbellek, CSS, patron kartı
{
  const sw = oku(yag, "sw.js");
  const swSurum = (/const SURUM = "(zs-[0-9]+)";/.exec(sw) || [])[1];
  check(Number(String(swSurum).slice(3)) >= 39, "sw.js SURUM en az zs-39 (YD9.1): " + swSurum);
  esit(SURUM, swSurum, "surum.js SURUM = sw.js SURUM");
  check(sw.includes("\"/yaghane/js/destekEkrani.js\""), "sw.js önbellek listesinde: destekEkrani.js");
  const ortak = oku(js, "ortak.js");
  check(ortak.includes("destekEkraniGunGeldi(body, olcum)") && ortak.includes("if (destekYasakIstek(yol, yontem, govde))"), "ortak.js: destek ekranı ve api koruması bağlı");
  const stil = oku(web, "stil.css");
  for (const parca of [".destek-ekrani { position: fixed;", "background: #0B140E", "font-family: ui-monospace", "html.destek-ekrani-acik body { padding-bottom:", ".destek-ekrani.kucuk { height: 36px; }", "@keyframes destek-ekrani-nokta", "@media (prefers-reduced-motion: reduce) { .destek-ekrani-nokta { animation: none; } }"]) {
    check(stil.includes(parca), "destek ekranı CSS: " + parca);
  }
  globalThis.fetch = async () => ({ status: 200, ok: true, json: async () => ({}) });
  const I = await yukle("destekIzni.js");
  const z = Date.parse("2026-12-13T11:20:00Z");
  esit(I.islemMetni({ zaman: z, kod: "DESTEK_ISLEM", islem: "ayar_kapasite", eski: 5000, yeni: 3200 }), "14:20 · Ayar güncellendi: kapasite 5000 → 3200", "patron kartı: önce → sonra");
  esit(I.islemMetni({ zaman: z, kod: "DESTEK_ISLEM", islem: "ayar", yeni: 2 }), "14:20 · Ayar değiştirildi (2 alan)", "patron kartı: N alan");
  esit(I.islemMetni({ zaman: z, kod: "DESTEK_ISLEM", islem: "ayar" }), "14:20 · Ayar değiştirildi", "patron kartı: bugünkü metin");
}

console.log((bad === 0 ? "PASS " : "FAIL ") + (n - bad) + "/" + n + " YD9.1 destek ekranı ve destek görünümü (web)");
process.exit(bad === 0 ? 0 : 1);
