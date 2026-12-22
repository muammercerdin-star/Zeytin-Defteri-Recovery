// Makine ve bakım ekranı (#bakim) ve Ayarlar kartı (T13).
// Yalnız yeni görünümde, bakim_acik = 1 iken görünür. Yapılan iş, değişen parça, usta adı, tutar ve not bu
// bilgisayarda fabrika anahtarından türetilen veri anahtarıyla şifrelenir; sunucu okuyamaz. Hesaplar saf
// bakimHesap.js'te; burada DOM, istek ve şifreleme var. Veri ekrana yalnız textContent ile yazılır (CSP).
import { kayitCoz, kayitSifrele } from "./anahtar.js";
import {
  BAKIM_TURLERI, MAKINE_TURLERI, bakimIptalNesnesi, bakimKasaNesnesi, bakimNesnesi,
  bakimOzeti, bakimTuruAdi, makineDurumu, makineTuruAdi, saatSayi, sezonBaslangicGunu, sureYazisi,
} from "./bakimHesap.js";
import { kurusOku, tlYaz, tutarYaz } from "./cari.js";
import { kasaOnbellekTemizle } from "./kasaDefteri.js";
import { KASA_SEKILLERI, iptalNesnesi } from "./kasaHesap.js";
import { islemKimligi } from "./kuyruk.js";
import { api, dugme, el } from "./ortak.js";

const b = {
  veri: null,
  anahtarDurumu: null,
  yardim: {},
  kap: null,
  ayarKap: null,
  ayarOnay: false,
  sayfa: null,
  yuklendi: false,
  yukleniyor: false,
  yukHatasi: null,
  hatSaat: 0,
  makineler: [],
  kayitlar: [],
  kasaSatirlari: [],
  kapaliGun: null,
  onbellek: new Map(),
  sonAnahtar: null,
  form: { makineId: null, tur: "PERIYODIK", yapilanIs: "", degisenParca: "", ustaAdi: "", durus: "", masraf: "", not: "", kasayaYaz: false, sekil: "nakit", op: null, kasaOp: null, iz: null, onay: false, gonderiliyor: false },
  makineForm: null,
  sayacForm: null,
  iptal: null,
};

function ayar() {
  return (b.veri && b.veri.ayar) || {};
}

function veriAnahtari() {
  const a = b.yardim.anahtarlar ? b.yardim.anahtarlar() : null;
  return a && a.veri ? a.veri : null;
}

function kisaAd() {
  return b.veri ? b.veri.yaghane.kisa_ad : "";
}

function bakimHazir() {
  return Boolean(ayar().bakim_acik) && b.anahtarDurumu === "tamam" && Boolean(veriAnahtari());
}

function mesaj(metin, tur) {
  if (b.yardim.mesaj) {
    b.yardim.mesaj(metin, tur);
  }
}

function rozetleriYenile() {
  if (b.yardim.rozet) {
    b.yardim.rozet();
  }
}

function baglanti(href, metin, sinif) {
  const a = el("a", sinif || null, metin);
  a.href = href;
  return a;
}

function kisaTarih(ms) {
  const t = new Date(Number(ms));
  const gun = t.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", timeZone: "Europe/Istanbul" });
  return gun;
}

function girisAlani(etiketMetni, id, deger, ek) {
  const kutu = el("div", "panel-kasa-alan");
  const l = el("label", null, etiketMetni);
  l.htmlFor = id;
  const g = el("input");
  g.id = id;
  g.autocomplete = "off";
  g.value = deger === undefined || deger === null ? "" : String(deger);
  if (ek && ek.mod) {
    g.inputMode = ek.mod;
  }
  if (ek && ek.yer) {
    g.placeholder = ek.yer;
  }
  if (ek && ek.uzunluk) {
    g.maxLength = ek.uzunluk;
  }
  kutu.append(l, g);
  return { kutu, giris: g };
}

function pilGrubu(etiket, secenekler, secili, sec) {
  const kutu = el("div", "panel-kasa-secim-grup");
  kutu.setAttribute("role", "group");
  kutu.setAttribute("aria-label", etiket);
  for (const [deger, ad] of secenekler) {
    const d = dugme(ad, "panel-cip-dugme", () => {
      for (const x of kutu.querySelectorAll("button")) {
        x.setAttribute("aria-pressed", x === d ? "true" : "false");
      }
      sec(deger);
    });
    d.dataset.deger = String(deger);
    d.setAttribute("aria-pressed", String(deger) === String(secili) ? "true" : "false");
    kutu.append(d);
  }
  return kutu;
}

// ---------------------------------------------------------------- panel bağlantısı

/** panel.js sayfa kabı (bir kez). */
export function bakimKabi() {
  const kap = el("div", "panel-kasa panel-bakim");
  kap.id = "bakim-kap";
  b.kap = kap;
  return kap;
}

/** Ayarlar sayfasına eklenen "Makine ve bakım (deneme)" kartı (bir kez). */
export function bakimAyarKabi() {
  const kap = el("section", "kart panel-kasa-ayar");
  kap.id = "bakim-ayar-kart";
  kap.setAttribute("aria-labelledby", "bakim-ayar-baslik");
  b.ayarKap = kap;
  ayarKartiCiz();
  return kap;
}

export function bakimYardimi(yardim) {
  b.yardim = yardim || {};
}

export function bakimVerisi(veri, anahtarDurumu) {
  const onceHazir = bakimHazir();
  b.veri = veri || null;
  b.anahtarDurumu = anahtarDurumu || null;
  const anahtar = veriAnahtari();
  if (anahtar !== b.sonAnahtar) {
    b.sonAnahtar = anahtar;
    b.onbellek.clear();
    b.yuklendi = false;
  }
  ayarKartiCiz();
  if (!bakimHazir()) {
    b.yuklendi = false;
    b.makineler = [];
    b.kayitlar = [];
    b.kasaSatirlari = [];
  }
  if (onceHazir !== bakimHazir() && b.sayfa === "bakim") {
    bakimSayfa("bakim");
  }
}

export async function bakimSayfa(sayfa) {
  b.sayfa = sayfa;
  if (sayfa !== "bakim" || !b.kap) {
    return;
  }
  if (!bakimHazir()) {
    kilitCiz(b.kap);
    return;
  }
  if (!b.yuklendi) {
    bekleCiz(b.kap, "Makine ve bakım kayıtları bu bilgisayarda çözülüyor…");
  }
  await veriYukle();
  if (b.sayfa !== "bakim") {
    return;
  }
  if (!b.yuklendi) {
    hataCiz(b.kap, b.yukHatasi || "Bakım kayıtları yüklenemedi.", () => bakimSayfa("bakim"));
    return;
  }
  sayfaCiz(b.kap);
}

export function bakimUyariSayisi() {
  if (!ayar().bakim_acik) {
    return undefined;
  }
  if (b.yuklendi) {
    return b.makineler.filter((m) => Number(m.aktif) === 1 && makineDurumu(m).uyari).length;
  }
  return Array.isArray(ayar().bakim_uyari) ? ayar().bakim_uyari.length : 0;
}

// ---------------------------------------------------------------- ayar kartı (#ayarlar)

function ayarKartiCiz() {
  const kap = b.ayarKap;
  if (!kap) {
    return;
  }
  const a = ayar();
  const acik = Boolean(a.bakim_acik);
  kap.textContent = "";
  const h = el("h2", null, "Makine ve bakım (deneme)");
  h.id = "bakim-ayar-baslik";
  kap.append(h);
  kap.append(el("p", "not", "Kırıcı, malaksör, dekantör ve separatörlerin çalışma saatini sıkımlardan hesaplar; bakım zamanı yaklaşınca uyarır. Yapılan iş, parça, usta adı ve masraflar fabrika anahtarıyla şifreli saklanır. Varsayılan kapalıdır."));
  const dug = dugme(acik ? "Makine ve bakım: açık (kapat)" : "Makine ve bakım: kapalı (aç)", acik ? "" : "ana", () => {
    if (acik) {
      ayarYaz({ bakim_acik: 0 }, "Makine ve bakım kapatıldı.");
      return;
    }
    b.ayarOnay = true;
    ayarKartiCiz();
  });
  dug.id = "bakim-anahtar";
  dug.setAttribute("aria-pressed", acik ? "true" : "false");
  const satir = el("div", "dugmeler");
  satir.append(dug);
  kap.append(satir);
  if (b.ayarOnay && !acik) {
    const kutu = el("div", "panel-kasa-onay");
    kutu.setAttribute("role", "alertdialog");
    kutu.append(
      el("p", null, "Bakım kayıtları fabrika parolasıyla şifrelenir. Basılı yedeğiniz var mı?"),
      el("p", "not", "Parola kaybolursa bakım notları ve usta bilgileri açılamaz."),
      dugme("Evet, basılı yedeğim var — aç", "ana", () => {
        b.ayarOnay = false;
        ayarYaz({ bakim_acik: 1 }, "Makine ve bakım açıldı. Menüde İşletme → Makine ve bakım göründü.");
      }),
      dugme("Vazgeç", "", () => {
        b.ayarOnay = false;
        ayarKartiCiz();
      })
    );
    kap.append(kutu);
  }
}

async function ayarYaz(govde, basari) {
  const r = await api("/api/yaghane/ayar", "PUT", govde).catch(() => null);
  if (!r || r.status !== 200) {
    mesaj((r && r.body && r.body.mesaj) || "İnternet yok; ayar kaydedilmedi.", "hata");
    ayarKartiCiz();
    return;
  }
  mesaj(basari);
  if (b.yardim.yenile) {
    await b.yardim.yenile();
  }
}

// ---------------------------------------------------------------- veri ve şifreleme

async function coz(tablo, op, metin) {
  const iz = tablo + "|" + op + "|" + metin;
  if (b.onbellek.has(iz)) {
    return b.onbellek.get(iz);
  }
  const n = await kayitCoz(veriAnahtari(), kisaAd(), tablo, op, metin);
  b.onbellek.set(iz, n);
  return n;
}

async function satirCoz(r) {
  const n = await coz("bakim_kayit", r.op_id, r.veri_sifreli);
  if (!n) {
    return { ...r, cozulemedi: true };
  }
  return { ...n, ...r };
}

async function kasaSatirCoz(r) {
  const n = await coz("kasa_hareket", r.op_id, r.veri_sifreli);
  if (!n) {
    return { ...r, cozulemedi: true };
  }
  return { ...n, ...r };
}

async function sezonKasaMasraflariCek(bugun) {
  const bas = sezonBaslangicGunu(bugun);
  const ham = [];
  let sonra = 0;
  for (let i = 0; i < 40; i++) {
    const r = await api("/api/yaghane/kasa?bas=" + bas + "&sonra=" + sonra + "&limit=500").catch(() => null);
    if (!r || r.status !== 200 || !r.body || !Array.isArray(r.body.hareketler)) {
      return [];
    }
    const liste = r.body.hareketler;
    for (const s of liste) {
      if (s.kaynak === "MASRAF") {
        ham.push(s);
      }
    }
    if (!r.body.devam || !liste.length) {
      break;
    }
    sonra = liste[liste.length - 1].id;
  }
  return Promise.all(ham.map(kasaSatirCoz));
}

async function veriYukle() {
  if (b.yukleniyor) {
    return;
  }
  b.yukleniyor = true;
  b.yukHatasi = null;
  try {
    const r = await api("/api/yaghane/bakim?limit=200").catch(() => null);
    if (!r || r.status !== 200) {
      b.yukHatasi = (r && r.body && r.body.mesaj) || "Bakım verileri alınamadı (internet?).";
      return;
    }
    b.hatSaat = r.body.hat_calisma_saat || 0;
    b.makineler = r.body.makineler || [];
    b.kayitlar = await Promise.all((r.body.kayitlar || []).map(satirCoz));
    b.kasaSatirlari = [];
    b.kapaliGun = null;
    if (r.body.kasa_acik && r.body.kasa_gunu) {
      const [kr, kasaSatir] = await Promise.all([
        api("/api/yaghane/gun-kapanis?gun=" + r.body.kasa_gunu).catch(() => null),
        sezonKasaMasraflariCek(r.body.kasa_gunu),
      ]);
      if (kr && kr.status === 200 && kr.body && kr.body.kapanis) {
        b.kapaliGun = r.body.kasa_gunu;
      }
      b.kasaSatirlari = kasaSatir;
    }
    if (!b.form.makineId) {
      const ilkAktif = b.makineler.find((m) => Number(m.aktif) === 1);
      b.form.makineId = ilkAktif ? ilkAktif.id : null;
    }
    b.yuklendi = true;
    rozetleriYenile();
  } finally {
    b.yukleniyor = false;
  }
}

// ---------------------------------------------------------------- kilit / bekle / hata

function kilitCiz(kap) {
  kap.textContent = "";
  const kart = el("section", "kart panel-kasa-kilit");
  kart.setAttribute("role", "status");
  if (!ayar().bakim_acik) {
    kart.append(el("h3", "panel-kasa-baslik", "Makine ve bakım kapalı"));
    kart.append(el("p", "not", "Ayarlar ve tarife → Makine ve bakım bölümünden açılır."));
    kart.append(baglanti("#ayarlar", "Ayarlar ve tarife →", "panel-ozet-git"));
  } else {
    kart.append(el("h3", "panel-kasa-baslik", "Makine ve bakım için fabrika parolası gerekli"));
    kart.append(el("p", "not", "Yapılan iş, parça, usta adı ve masraf tutarları fabrika anahtarıyla şifrelidir."));
    kart.append(baglanti("#anahtar", "Fabrika anahtarı →", "panel-ozet-git"));
  }
  kap.append(kart);
}

function bekleCiz(kap, metin) {
  kap.textContent = "";
  const p = el("p", "panel-bos", metin);
  p.setAttribute("role", "status");
  kap.append(p);
}

function hataCiz(kap, metin, yeniden) {
  kap.textContent = "";
  const k = el("section", "kart panel-kasa-kilit");
  k.append(el("p", "hata", metin), dugme("Yeniden dene", "ana", yeniden));
  kap.append(k);
}

// ---------------------------------------------------------------- ekran çizimi (#bakim)

function sayfaCiz(kap) {
  kap.textContent = "";
  if (b.yardim.baslik) {
    b.yardim.baslik("Makine ve bakım", el("span", null, "Çalışma saati hattın işleme süresinden kendiliğinden artar"));
  }
  kap.append(ustAraclar());
  if (b.kapaliGun && ayar().kasa_acik && ayar().kasa_gunu) {
    kap.append(el("p", "panel-kasa-bant", "Bugünkü kasa (" + b.kapaliGun + ") kapatılmış. Kasaya bakım masrafı yazmadan önce ek onay istenir."));
  }
  const oz = bakimOzeti(b.makineler, b.kayitlar, b.hatSaat, b.veri ? b.veri.gun : null, b.kasaSatirlari);
  kap.append(ozetKartlari(oz));
  if (oz.cozulemeyen) {
    kap.append(el("p", "uyari", oz.cozulemeyen + " bakım kaydı bu bilgisayarın anahtarıyla okunamadı; masraf toplamı eksik olabilir."));
  }
  if (b.sayacForm) {
    kap.append(sayacDuzeltKarti());
  }
  if (b.makineForm) {
    kap.append(makineFormKarti());
  }
  if (b.iptal) {
    kap.append(iptalKarti());
  }
  const izgara = el("div", "panel-kasa-izgara");
  const sol = el("div", "panel-gunsonu-sol");
  sol.append(sayaclarKarti(), kayitlarKarti());
  izgara.append(sol, yeniKayitKarti());
  kap.append(izgara);
}

function ustAraclar() {
  const arac = el("div", "panel-kasa-arac panel-kasa-ust");
  const sag = el("div", "panel-kasa-arac-sag");
  const sayacBtn = dugme("Sayaç düzelt", "", () => {
    const aktif = b.makineler.filter((m) => Number(m.aktif) === 1);
    if (!aktif.length) {
      mesaj("Önce bir makine ekleyin.", "hata");
      return;
    }
    const secili = aktif.find((m) => m.id === b.form.makineId) || aktif[0];
    b.sayacForm = { id: secili.id, saat: String(secili.guncel_saat), surum: secili.surum };
    b.makineForm = null;
    sayfaCiz(b.kap);
  });
  sayacBtn.id = "bakim-sayac-ac";
  const yeniBtn = dugme("+ Bakım / arıza kaydı", "ana", () => {
    const g = document.getElementById("bakim-yapilan");
    if (g) {
      g.focus();
    }
  });
  yeniBtn.id = "bakim-yeni-odak";
  sag.append(sayacBtn, yeniBtn);
  arac.append(el("span", "not", ""), sag);
  return arac;
}

function ozetKart(ad, deger, sinif) {
  const a = el("article", "panel-ozet-kart" + (sinif ? " " + sinif : ""));
  a.append(el("h3", "panel-ozet-kart-ad", ad), el("p", "panel-ozet-deger", deger));
  return a;
}

function ozetKartlari(oz) {
  const kartlar = el("div", "panel-ozet-kartlar panel-kasa-kartlar");
  kartlar.append(
    ozetKart("Bakımı yaklaşan", oz.yaklasanSayi + " makine", oz.yaklasanSayi > 0 ? "cikis" : ""),
    ozetKart("Bu sezon duruş", sureYazisi(oz.sezonDurusDk)),
    ozetKart("Bu sezon bakım masrafı", tlYaz(oz.sezonMasrafKurus)),
    ozetKart("Hat çalışma (sezon)", saatSayi(oz.hatSaat) + " saat")
  );
  return kartlar;
}

function sayaclarKarti() {
  const k = el("section", "kart panel-kasa-kart");
  const bas = el("div", "panel-kasa-kart-bas");
  bas.append(el("h3", "panel-kasa-baslik", "Makine sayaçları"));
  const ekle = dugme("+ Makine ekle", "", () => {
    b.makineForm = { id: null, ad: "", tur: "DEKANTOR", periyot: "500", baz: "0", sonBakim: "0", aktif: 1, surum: 1 };
    b.sayacForm = null;
    sayfaCiz(b.kap);
  });
  ekle.id = "bakim-makine-ekle";
  bas.append(ekle);
  k.append(bas);
  if (!b.makineler.length) {
    k.append(el("p", "not", "Henüz tanımlı makine yok. \"+ Makine ekle\" ile kırıcı, malaksör, dekantör ekleyin."));
    return k;
  }
  const liste = el("div", "panel-bakim-sayaclar");
  for (const m of b.makineler) {
    const d = makineDurumu(m);
    const satir = el("div", "panel-bakim-satir" + (Number(m.aktif) === 0 ? " pasif" : ""));
    const ust = el("div", "panel-bakim-ust");
    const adKutu = el("div", "panel-bakim-ad");
    adKutu.append(el("strong", null, m.ad));
    if (Number(m.aktif) === 0) {
      adKutu.append(el("span", "not", " (pasif)"));
    }
    const sag = el("div", "panel-bakim-sag-bilgi");
    sag.append(el("span", "panel-bakim-saat", saatSayi(d.bakimdanBeri) + " / " + saatSayi(d.periyot) + " saat"));
    const duz = dugme("Düzenle", "panel-bakim-mini", () => {
      b.makineForm = {
        id: m.id,
        ad: m.ad,
        tur: m.tur,
        periyot: String(m.periyot_saat),
        baz: String(m.guncel_saat),
        sonBakim: String(m.son_bakim_saat),
        aktif: m.aktif,
        surum: m.surum,
      };
      b.sayacForm = null;
      sayfaCiz(b.kap);
    });
    sag.append(duz);
    ust.append(adKutu, sag);

    const cubuk = el("div", "panel-ilerleme panel-bakim-cubuk");
    cubuk.setAttribute("role", "progressbar");
    cubuk.setAttribute("aria-valuemin", "0");
    cubuk.setAttribute("aria-valuemax", "100");
    cubuk.setAttribute("aria-valuenow", String(d.cubukYuzde));
    cubuk.append(el("span", "panel-ilerleme-dolu panel-g-" + d.basamak + " " + d.renk));
    const alt = el("p", "panel-bakim-alt " + d.renk, d.durumMetni + " · Toplam " + saatSayi(d.guncel) + " saat");
    satir.append(ust, cubuk, alt);
    liste.append(satir);
  }
  k.append(liste);
  return k;
}

function kayitlarKarti() {
  const k = el("section", "kart panel-kasa-kart");
  k.append(el("h3", "panel-kasa-baslik", "Son bakım ve arıza kayıtları"));
  const tablo = el("table", "kart-tablo panel-defter-tablo panel-bakim-tablo");
  const thead = el("thead");
  const tr0 = el("tr");
  for (const h of ["Tarih", "Makine", "Tür", "Yapılan iş", "Duruş", "Masraf"]) {
    tr0.append(el("th", null, h));
  }
  thead.append(tr0);
  const tbody = el("tbody");
  if (!b.kayitlar.length) {
    const tr = el("tr");
    const td = el("td", "not", "Henüz bakım ya da arıza kaydı yok.");
    td.colSpan = 6;
    tr.append(td);
    tbody.append(tr);
  }
  for (const r of b.kayitlar) {
    const tr = el("tr", Number(r.iptal) === 1 ? "iptal" : "");
    tr.dataset.bakim = String(r.id);
    const turTd = el("td");
    const turSinif = r.tur === "ARIZA" ? "ariza" : (r.tur === "PARCA" ? "parca" : "periyodik");
    turTd.append(el("span", "panel-bakim-tur " + turSinif, bakimTuruAdi(r.tur)));

    const isTd = el("td", "aciklama");
    if (r.cozulemedi) {
      isTd.append(el("span", null, "(bu anahtarla çözülemedi)"));
    } else {
      isTd.append(el("span", null, r.yapilan_is || "—"));
      const altParcalar = [];
      if (r.degisen_parca) {
        altParcalar.push("Parça: " + r.degisen_parca);
      }
      if (r.usta_adi) {
        altParcalar.push("Usta: " + r.usta_adi);
      }
      if (r.not) {
        altParcalar.push(r.not);
      }
      if (r.kasa_op_id) {
        altParcalar.push(r.kasa_iptal === 1 ? "Kasa satırı iptal" : "Kasaya yazıldı");
      }
      if (Number(r.iptal) === 1 && r.iptal_sebep) {
        altParcalar.push("İptal: " + r.iptal_sebep);
      }
      if (altParcalar.length) {
        isTd.append(el("span", "alt", altParcalar.join(" · ")));
      }
      if (Number(r.iptal) !== 1) {
        const islem = el("div", "islem");
        const ipt = dugme("İptal et", "", () => {
          b.iptal = { kayit: r, sebep: "", onay: false };
          sayfaCiz(b.kap);
        });
        islem.append(ipt);
        isTd.append(islem);
      }
    }
    const masrafYazi = r.cozulemedi ? "—" : (r.tutar_kurus ? tlYaz(r.tutar_kurus) : "—");
    const durusYazi = r.durus_dk > 0 ? sureYazisi(r.durus_dk) : "—";
    tr.append(
      el("td", "saat", kisaTarih(r.zaman)),
      el("td", null, r.makine_ad || "—"),
      turTd,
      isTd,
      el("td", null, durusYazi),
      el("td", "tutar", masrafYazi)
    );
    tbody.append(tr);
  }
  tablo.append(thead, tbody);
  const kutu = el("div", "tablo-kutu");
  kutu.append(tablo);
  k.append(kutu);
  return k;
}

function yeniKayitKarti() {
  const sag = el("div", "panel-kasa-sag");
  const k = el("section", "kart panel-kasa-kart");
  k.append(el("h3", "panel-kasa-baslik", "Yeni kayıt"));
  const aktifler = b.makineler.filter((m) => Number(m.aktif) === 1);
  if (!aktifler.length) {
    k.append(el("p", "not", "Kayıt girmek için önce \"+ Makine ekle\" ile makine ekleyin."));
    sag.append(k);
    return sag;
  }
  const f = b.form;
  if (!aktifler.some((m) => m.id === f.makineId)) {
    f.makineId = aktifler[0].id;
  }
  const form = el("form", "panel-kasa-satir-form");
  form.noValidate = true;

  form.append(pilGrubu("Makine", aktifler.map((m) => [m.id, m.ad]), f.makineId, (id) => {
    f.makineId = Number(id);
  }));
  form.append(pilGrubu("Bakım türü", Object.entries(BAKIM_TURLERI), f.tur, (t) => {
    f.tur = t;
  }));

  const yapilan = girisAlani("Yapılan iş (şifreli)", "bakim-yapilan", f.yapilanIs, { uzunluk: 140, yer: "örn. Ana rulman sesi, yağlandı" });
  yapilan.giris.addEventListener("input", () => {
    f.yapilanIs = yapilan.giris.value;
  });
  const parca = girisAlani("Değişen parça (isteğe bağlı, şifreli)", "bakim-parca", f.degisenParca, { uzunluk: 120, yer: "örn. Elek ızgarası" });
  parca.giris.addEventListener("input", () => {
    f.degisenParca = parca.giris.value;
  });
  const usta = girisAlani("Usta / servis (isteğe bağlı, şifreli)", "bakim-usta", f.ustaAdi, { uzunluk: 80, yer: "örn. Ahmet Usta" });
  usta.giris.addEventListener("input", () => {
    f.ustaAdi = usta.giris.value;
  });
  const durus = girisAlani("Duruş (dk)", "bakim-durus", f.durus, { mod: "numeric", yer: "0" });
  durus.giris.addEventListener("input", () => {
    f.durus = durus.giris.value;
  });
  const masraf = girisAlani("Masraf (TL, isteğe bağlı, şifreli)", "bakim-masraf", f.masraf, { mod: "decimal", yer: "0" });
  masraf.giris.addEventListener("input", () => {
    f.masraf = masraf.giris.value;
  });
  const notAlani = girisAlani("Not (isteğe bağlı, şifreli)", "bakim-not", f.not, { uzunluk: 120 });
  notAlani.giris.addEventListener("input", () => {
    f.not = notAlani.giris.value;
  });

  const kasaAcik = Boolean(ayar().kasa_acik && ayar().kasa_gunu);
  const kasaSec = el("label", "panel-bakim-sec");
  const chk = el("input");
  chk.type = "checkbox";
  chk.id = "bakim-kasaya-yaz";
  chk.checked = kasaAcik && f.kasayaYaz;
  chk.disabled = !kasaAcik;
  const sekilKutu = el("div", "panel-kasa-alan" + (chk.checked ? "" : " gizli"));
  sekilKutu.append(el("label", null, "Ödeme şekli"), pilGrubu("Ödeme şekli", Object.entries(KASA_SEKILLERI), f.sekil, (s) => {
    f.sekil = s;
  }));
  chk.addEventListener("change", () => {
    f.kasayaYaz = chk.checked;
    f.onay = false;
    sekilKutu.classList.toggle("gizli", !chk.checked);
  });
  kasaSec.append(chk, el("span", null, "Masrafı kasaya \"Bakım/arıza\" çıkışı olarak yaz"));

  const kaydet = el("button", "ana genis", "Kaydet");
  kaydet.type = "submit";
  kaydet.id = "bakim-kaydet";
  form.append(yapilan.kutu, parca.kutu, usta.kutu, durus.kutu, masraf.kutu, notAlani.kutu, kasaSec);
  if (!kasaAcik) {
    form.append(el("p", "not", "Kasaya yazmak için Ayarlar'dan Kasa ve cari'yi açın."));
  }
  form.append(sekilKutu, kaydet);

  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    await kayitGonder(form, kaydet);
  });
  k.append(form);
  sag.append(k, el("p", "not panel-kasa-sifre-not", "Yapılan iş, parça, usta adı ve tutar fabrika anahtarıyla şifrelenir. Arıza kaydı patronun telefonuna içeriksiz uyarı olarak gider."));
  return sag;
}

async function kayitGonder(form, kaydet) {
  const f = b.form;
  if (f.gonderiliyor) {
    return;
  }
  const durusHam = f.durus.trim();
  const durusDk = durusHam === "" ? 0 : Number(durusHam);
  if (!Number.isInteger(durusDk) || durusDk < 0 || durusDk > 100000) {
    mesaj("Duruş dakikasını 0 ya da pozitif tam sayı olarak yaz.", "hata");
    return;
  }
  let tutarKurus = null;
  if (f.masraf.trim() !== "") {
    tutarKurus = kurusOku(f.masraf);
    if (tutarKurus === null || tutarKurus < 0) {
      mesaj("Masraf tutarını TL olarak yaz (örn. 850).", "hata");
      return;
    }
  }
  const nesneSonuc = bakimNesnesi({
    yapilanIs: f.yapilanIs,
    degisenParca: f.degisenParca,
    ustaAdi: f.ustaAdi,
    tutarKurus,
    not: f.not,
  });
  if (nesneSonuc.hata) {
    mesaj(nesneSonuc.hata, "hata");
    return;
  }
  const kasayaYaz = Boolean(f.kasayaYaz && ayar().kasa_acik && ayar().kasa_gunu);
  if (kasayaYaz && !(tutarKurus > 0)) {
    mesaj("Kasaya yazmak için 0'dan büyük bir masraf tutarı yazın.", "hata");
    return;
  }
  if (kasayaYaz && b.kapaliGun && !f.onay) {
    f.onay = true;
    const uyari = el("p", "uyari panel-kasa-onay-metni", "Bu gün kapatılmış. Değişiklik gün sonu hesabını bozar; kaydettikten sonra gün sonunu yeniden kapatın. Yine de kaydetmek için düğmeye bir kez daha bas.");
    if (!form.querySelector(".panel-kasa-onay-metni")) {
      form.prepend(uyari);
    }
    return;
  }
  const makine = b.makineler.find((m) => m.id === f.makineId);
  const iz = JSON.stringify({ m: f.makineId, t: f.tur, d: durusDk, n: nesneSonuc.nesne, k: kasayaYaz, s: f.sekil });
  if (f.iz !== iz) {
    f.op = islemKimligi();
    f.kasaOp = islemKimligi();
    f.iz = iz;
  }
  const govde = {
    op_id: f.op,
    makine_id: f.makineId,
    tur: f.tur,
    durus_dk: durusDk,
    veri_sifreli: await kayitSifrele(veriAnahtari(), kisaAd(), "bakim_kayit", f.op, nesneSonuc.nesne),
  };
  if (kasayaYaz) {
    const kn = bakimKasaNesnesi(makine ? makine.ad : "", nesneSonuc.nesne.yapilan_is, tutarKurus, f.sekil);
    if (kn.hata) {
      mesaj(kn.hata, "hata");
      return;
    }
    govde.kasa = {
      op_id: f.kasaOp,
      veri_sifreli: await kayitSifrele(veriAnahtari(), kisaAd(), "kasa_hareket", f.kasaOp, kn.nesne),
    };
    if (f.onay) {
      govde.kapali_onay = true;
    }
  }
  f.gonderiliyor = true;
  kaydet.disabled = true;
  const r = await api("/api/yaghane/bakim/kayit", "POST", govde).catch(() => null);
  f.gonderiliyor = false;
  kaydet.disabled = false;
  if (r && r.status === 409 && r.body && r.body.hata === "KAPANIS_VAR" && !f.onay) {
    f.onay = true;
    b.kapaliGun = ayar().kasa_gunu || "bugün";
    mesaj("Bugün kasa kapatılmış; kasaya yazmayı onaylamak için Kaydet'e bir kez daha basın.", "hata");
    return;
  }
  if (!r || (r.status !== 200 && r.status !== 201)) {
    mesaj((r && r.body && r.body.mesaj) || "İnternet yok; kayıt yazılmadı. Yeniden dene (aynı kayıt iki kez yazılmaz).", "hata");
    return;
  }
  if (kasayaYaz) {
    kasaOnbellekTemizle();
  }
  b.form = { ...b.form, yapilanIs: "", degisenParca: "", ustaAdi: "", durus: "", masraf: "", not: "", kasayaYaz: false, op: null, kasaOp: null, iz: null, onay: false };
  mesaj(bakimTuruAdi(govde.tur) + " kaydı yazıldı.");
  await veriYukle();
  if (b.yardim.yenile) {
    await b.yardim.yenile();
  }
  if (b.sayfa === "bakim") {
    sayfaCiz(b.kap);
  }
}

// ---------------------------------------------------------------- makine ekle / düzenle / sayaç / iptal

function sayacDuzeltKarti() {
  const f = b.sayacForm;
  const k = el("section", "kart panel-kasa-kart panel-duzeltme");
  k.append(el("h3", "panel-kasa-baslik", "Sayaç düzelt"));
  const form = el("form", "panel-kasa-satir-form");
  form.noValidate = true;
  const aktifler = b.makineler.filter((m) => Number(m.aktif) === 1);
  form.append(pilGrubu("Makine", aktifler.map((m) => [m.id, m.ad]), f.id, (id) => {
    const m = aktifler.find((x) => x.id === Number(id));
    if (m) {
      f.id = m.id;
      f.saat = String(m.guncel_saat);
      f.surum = m.surum;
      sayfaCiz(b.kap);
    }
  }));
  const saatG = girisAlani("Güncel çalışma saati", "bakim-sayac-saat", f.saat, { mod: "decimal" });
  saatG.giris.addEventListener("input", () => {
    f.saat = saatG.giris.value;
  });
  const kaydet = el("button", "ana", "Sayacı güncelle");
  kaydet.type = "submit";
  form.append(saatG.kutu, kaydet, dugme("Vazgeç", "", () => {
    b.sayacForm = null;
    sayfaCiz(b.kap);
  }));
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const deger = Number(f.saat.trim().replace(",", "."));
    if (!Number.isFinite(deger) || deger < 0 || deger > 1000000) {
      mesaj("Geçerli bir saat değeri yazın.", "hata");
      return;
    }
    kaydet.disabled = true;
    const r = await api("/api/yaghane/bakim/makine/" + f.id + "/sayac", "POST", { guncel_saat: deger, surum: f.surum }).catch(() => null);
    kaydet.disabled = false;
    if (!r || r.status !== 200) {
      mesaj((r && r.body && r.body.mesaj) || "Sayaç güncellenemedi.", "hata");
      return;
    }
    b.sayacForm = null;
    mesaj("Makine sayacı güncellendi.");
    await veriYukle();
    if (b.yardim.yenile) {
      await b.yardim.yenile();
    }
    sayfaCiz(b.kap);
  });
  k.append(form);
  return k;
}

function makineFormKarti() {
  const f = b.makineForm;
  const k = el("section", "kart panel-kasa-kart panel-duzeltme");
  k.append(el("h3", "panel-kasa-baslik", f.id ? "Makine düzenle" : "Yeni makine"));
  const form = el("form", "panel-kasa-satir-form");
  form.noValidate = true;
  const adG = girisAlani("Makine adı", "bakim-m-ad", f.ad, { uzunluk: 60, yer: "örn. Dekantör (ana ünite)" });
  adG.giris.addEventListener("input", () => {
    f.ad = adG.giris.value;
  });
  const periyotG = girisAlani("Bakım periyodu (saat)", "bakim-m-periyot", f.periyot, { mod: "decimal", yer: "500" });
  periyotG.giris.addEventListener("input", () => {
    f.periyot = periyotG.giris.value;
  });
  const sonG = girisAlani("Son bakım saati", "bakim-m-son", f.sonBakim, { mod: "decimal", yer: "0" });
  sonG.giris.addEventListener("input", () => {
    f.sonBakim = sonG.giris.value;
  });
  form.append(pilGrubu("Makine türü", Object.entries(MAKINE_TURLERI), f.tur, (t) => {
    f.tur = t;
  }));
  form.append(adG.kutu, periyotG.kutu, sonG.kutu);
  if (!f.id) {
    const bazG = girisAlani("Başlangıç saati", "bakim-m-baz", f.baz, { mod: "decimal", yer: "0" });
    bazG.giris.addEventListener("input", () => {
      f.baz = bazG.giris.value;
    });
    form.append(bazG.kutu);
  } else {
    form.append(pilGrubu("Durum", [[1, "Aktif"], [0, "Pasif"]], f.aktif, (v) => {
      f.aktif = Number(v);
    }));
  }
  const kaydet = el("button", "ana", f.id ? "Güncelle" : "Makine ekle");
  kaydet.type = "submit";
  form.append(kaydet, dugme("Vazgeç", "", () => {
    b.makineForm = null;
    sayfaCiz(b.kap);
  }));
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const periyot = Number(f.periyot.trim().replace(",", "."));
    const son = Number((f.sonBakim || "0").trim().replace(",", "."));
    const baz = Number((f.baz || "0").trim().replace(",", "."));
    if (!f.ad.trim() || !Number.isFinite(periyot) || periyot <= 0 || !Number.isFinite(son) || son < 0) {
      mesaj("Makine adı, periyot ve saat değerlerini kontrol edin.", "hata");
      return;
    }
    kaydet.disabled = true;
    const r = f.id
      ? await api("/api/yaghane/bakim/makine/" + f.id, "PUT", { ad: f.ad, tur: f.tur, periyot_saat: periyot, son_bakim_saat: son, aktif: f.aktif, surum: f.surum }).catch(() => null)
      : await api("/api/yaghane/bakim/makine", "POST", { ad: f.ad, tur: f.tur, periyot_saat: periyot, sayac_baz_saat: Number.isFinite(baz) ? baz : 0, son_bakim_saat: son }).catch(() => null);
    kaydet.disabled = false;
    if (!r || (r.status !== 200 && r.status !== 201)) {
      mesaj((r && r.body && r.body.mesaj) || "Makine kaydedilemedi.", "hata");
      return;
    }
    b.makineForm = null;
    mesaj(f.id ? "Makine güncellendi." : "Makine eklendi.");
    await veriYukle();
    if (b.yardim.yenile) {
      await b.yardim.yenile();
    }
    sayfaCiz(b.kap);
  });
  k.append(form);
  return k;
}

function iptalKarti() {
  const f = b.iptal;
  const r = f.kayit;
  const k = el("section", "kart panel-kasa-kart panel-duzeltme");
  k.append(el("h3", "panel-kasa-baslik", "Bakım kaydını iptal et"));
  k.append(el("p", null, (r.makine_ad || "") + " · " + (r.yapilan_is || bakimTuruAdi(r.tur))));
  const form = el("form", "panel-kasa-satir-form");
  form.noValidate = true;
  const sebepG = girisAlani("İptal sebebi (zorunlu)", "bakim-iptal-sebep", f.sebep, { uzunluk: 120, yer: "örn. yanlış makineye girildi" });
  sebepG.giris.addEventListener("input", () => {
    f.sebep = sebepG.giris.value;
  });
  const onay = el("button", "tehlike", "İptal et");
  onay.type = "submit";
  form.append(sebepG.kutu, onay, dugme("Vazgeç", "", () => {
    b.iptal = null;
    sayfaCiz(b.kap);
  }));
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const s = bakimIptalNesnesi(r, f.sebep);
    if (s.hata) {
      mesaj(s.hata, "hata");
      return;
    }
    const govde = {
      veri_sifreli: await kayitSifrele(veriAnahtari(), kisaAd(), "bakim_kayit", r.op_id, s.nesne),
    };
    if (r.kasa_op_id && r.kasa_iptal === 0) {
      const kasaRes = await api("/api/yaghane/kasa?gun=" + r.kasa_gun + "&limit=500").catch(() => null);
      const ks = kasaRes && kasaRes.status === 200 ? (kasaRes.body.hareketler || []).find((x) => x.op_id === r.kasa_op_id) : null;
      if (!ks) {
        mesaj("Bağlı kasa satırı okunamadı; iptal uygulanmadı.", "hata");
        return;
      }
      const eskiKasa = await coz("kasa_hareket", ks.op_id, ks.veri_sifreli);
      const ksIptal = iptalNesnesi(eskiKasa || { yon: "C", kategori: "bakim", tutar_kurus: r.tutar_kurus || 0, sekil: "nakit", aciklama: r.yapilan_is || "Bakım" }, f.sebep);
      if (ksIptal.hata) {
        mesaj(ksIptal.hata, "hata");
        return;
      }
      govde.kasa_veri_sifreli = await kayitSifrele(veriAnahtari(), kisaAd(), "kasa_hareket", ks.op_id, ksIptal.nesne);
      if (f.onay) {
        govde.kapali_onay = true;
      }
    }
    onay.disabled = true;
    const resp = await api("/api/yaghane/bakim/kayit/" + r.id + "/iptal", "POST", govde).catch(() => null);
    onay.disabled = false;
    if (resp && resp.status === 409 && resp.body && resp.body.hata === "KAPANIS_VAR" && !f.onay) {
      f.onay = true;
      mesaj("Kasa günü kapatılmış; bağlı masrafı da iptal etmek için düğmeye bir kez daha basın.", "hata");
      return;
    }
    if (!resp || resp.status !== 200) {
      mesaj((resp && resp.body && resp.body.mesaj) || "İptal edilemedi.", "hata");
      return;
    }
    if (r.kasa_op_id && r.kasa_iptal === 0) {
      kasaOnbellekTemizle();
    }
    b.iptal = null;
    mesaj("Bakım kaydı iptal edildi.");
    await veriYukle();
    if (b.yardim.yenile) {
      await b.yardim.yenile();
    }
    sayfaCiz(b.kap);
  });
  k.append(form);
  return k;
}
