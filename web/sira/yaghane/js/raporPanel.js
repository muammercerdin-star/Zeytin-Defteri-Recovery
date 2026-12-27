// T9: Yeni paneldeki "Raporlar" (#rapor) sayfası: gün, dün, hafta, ay, sezon ve seçilen günler.
// Sunucu yalnız anonim günlük toplamları ve şifreli kasa/cari satırlarını verir; tutarlar ve kategoriler bu
// bilgisayarda fabrika anahtarıyla çözülür. Hiçbir çözülmüş veri depolamaya yazılmaz; DOM'a yalnız textContent ile
// yazılır (CSP uyumlu, satır içi stil yok, grafik kütüphanesi yok).
import { kayitCoz, yerCoz } from "./anahtar.js";
import { raporKoyleri } from "./kasa.js";
import { tlYaz } from "./cari.js";
import { a4RaporYazdir } from "./fis.js";
import { yerRaporuHesapla } from "./kabulHesap.js";
import { api, dugme, el, yagsizNotu } from "./ortak.js";
import { darasizNotuSayi } from "./ozet.js";
import {
  DONEMLER,
  a4RaporVerisi,
  beklemeYaz,
  birimEtiketi,
  donemAraligi,
  ozelAralikHatasi,
  isaretliTlYaz,
  kgYaz,
  ltYaz,
  randimanBirimi,
  randimanYaz,
  raporCsvOlustur,
  raporHesapla,
  sayiYaz,
  tarihTamYaz,
  tonYaz,
  yagYaz,
} from "./raporHesap.js";

const SAYFA_LIMIT = 500;
const EN_COK_SAYFA = 20;

const r = {
  veri: null,
  anahtarDurumu: null,
  yardim: {},
  aktif: false,
  kap: null,
  donem: "gun",
  ozel: { bas: "", son: "" },
  // Yazılıp henüz "Göster"e basılmamış tarihler; rapor yüklenip ekran yeniden çizilince kaybolmasın (YD40).
  ozelTaslak: null,
  yukleniyor: false,
  hata: null,
  ozet: null,
  gunSonuHazirlaniyor: false,
  istekNo: 0,
  sonAnahtar: null,
  sonBugun: null,
};

function ayar() {
  return (r.veri && r.veri.ayar) || {};
}

function kisaAd() {
  return r.veri && r.veri.yaghane ? r.veri.yaghane.kisa_ad : "";
}

function fabrikaAdi() {
  return r.veri && r.veri.yaghane ? r.veri.yaghane.ad : "Yağhane";
}

function kullaniciAdi() {
  return r.veri && r.veri.ben ? r.veri.ben.kullanici_adi : "";
}

function veriAnahtari() {
  const a = r.yardim.anahtarlar ? r.yardim.anahtarlar() : null;
  return a && a.veri ? a.veri : null;
}

function yerAnahtari() {
  const a = r.yardim.anahtarlar ? r.yardim.anahtarlar() : null;
  return a && a.yer ? a.yer : null;
}

function anahtarHazir() {
  return r.anahtarDurumu === "tamam" && Boolean(veriAnahtari());
}

function mesaj(metin, tur) {
  if (r.yardim.mesaj) {
    r.yardim.mesaj(metin, tur);
  }
}

function baglanti(href, metin, sinif) {
  const a = el("a", sinif || null, metin);
  a.href = href;
  return a;
}

function kartKutusu(etiket, deger, alt, ekSinif) {
  const k = el("article", "panel-ozet-kart" + (ekSinif ? " " + ekSinif : ""));
  k.append(el("h3", "panel-ozet-kart-ad", etiket));
  k.append(el("p", "panel-ozet-deger", deger));
  if (alt) {
    k.append(el("p", "panel-ozet-alt", alt));
  }
  return k;
}

async function tumKasaSayfalari(bas, son) {
  const satirlar = [];
  let sonra = 0;
  for (let i = 0; i < EN_COK_SAYFA; i++) {
    const yol = "/api/yaghane/kasa?bas=" + bas + "&son=" + son + "&sonra=" + sonra + "&limit=" + SAYFA_LIMIT;
    const res = await api(yol);
    if (res.status !== 200 || !res.body) {
      return null;
    }
    const liste = res.body.hareketler || [];
    for (const s of liste) {
      satirlar.push(s);
    }
    if (!res.body.devam || liste.length === 0) {
      break;
    }
    sonra = liste[liste.length - 1].id;
  }
  return satirlar;
}

async function tumCariSayfalari() {
  const satirlar = [];
  let sonra = 0;
  for (let i = 0; i < EN_COK_SAYFA; i++) {
    const yol = "/api/yaghane/cari?sonra=" + sonra + "&limit=" + SAYFA_LIMIT;
    const res = await api(yol);
    if (res.status !== 200 || !res.body) {
      return null;
    }
    const liste = res.body.hareketler || [];
    for (const s of liste) {
      satirlar.push(s);
    }
    if (!res.body.devam || liste.length === 0) {
      break;
    }
    sonra = liste[liste.length - 1].id;
  }
  return satirlar;
}

async function tumDepoHareketleri(bas, son) {
  const satirlar = [];
  let tanklar = [];
  let sonra = 0;
  for (let i = 0; i < EN_COK_SAYFA; i++) {
    const yol = "/api/yaghane/depo?bas=" + bas + "&son=" + son + "&sonra=" + sonra + "&limit=" + SAYFA_LIMIT;
    const res = await api(yol);
    if (res.status !== 200 || !res.body) {
      return null;
    }
    if (i === 0 && Array.isArray(res.body.tanklar)) {
      tanklar = res.body.tanklar;
    }
    const liste = res.body.hareketler || [];
    for (const h of liste) {
      satirlar.push(h);
    }
    if (liste.length < SAYFA_LIMIT) {
      break;
    }
    sonra = liste[liste.length - 1].id;
  }
  return { tanklar, hareketler: satirlar };
}

async function kasaCoz(hamListe, vk, ka) {
  const sonuc = [];
  for (const s of hamListe || []) {
    if (Number(s.iptal) === 1) {
      sonuc.push({ gun: s.gun, zaman: s.zaman, kaynak: s.kaynak, iptal: 1 });
      continue;
    }
    const ic = await kayitCoz(vk, ka, "kasa_hareket", s.op_id, s.veri_sifreli);
    if (!ic) {
      sonuc.push({ gun: s.gun, zaman: s.zaman, kaynak: s.kaynak, iptal: 0, cozulemedi: true });
      continue;
    }
    sonuc.push({
      gun: s.gun,
      zaman: s.zaman,
      kaynak: s.kaynak,
      iptal: 0,
      yon: ic.yon,
      kategori: ic.kategori,
      tutar_kurus: ic.tutar_kurus,
      sekil: ic.sekil,
    });
  }
  return sonuc;
}

async function cariCoz(hamListe, vk, ka) {
  const sonuc = [];
  for (const h of hamListe || []) {
    if (Number(h.silindi) === 1) {
      continue;
    }
    const ic = await kayitCoz(vk, ka, "cari_hareket", h.op_id, h.veri_sifreli);
    if (!ic) {
      sonuc.push({
        id: h.id,
        sira_id: h.sira_id !== undefined ? h.sira_id : null,
        ters_id: h.ters_id !== undefined ? h.ters_id : null,
        zaman: h.zaman,
        silindi: 0,
        cozulemedi: true,
      });
      continue;
    }
    sonuc.push({
      id: h.id,
      sira_id: h.sira_id !== undefined ? h.sira_id : null,
      ters_id: h.ters_id !== undefined ? h.ters_id : null,
      zaman: h.zaman,
      silindi: 0,
      yon: ic.yon,
      tur: ic.tur,
      tutar_kurus: ic.tutar_kurus,
      kilo_duzeltme: Boolean(ic.kilo_duzeltme),
    });
  }
  return sonuc;
}

async function donemVerisiniGetir(donem) {
  const ilkBugun = r.veri && r.veri.gun ? r.veri.gun : null;
  let raporYol = "/api/yaghane/rapor";
  if (ilkBugun) {
    const ar = donemAraligi(ilkBugun, donem, r.ozel);
    raporYol += "?bas=" + ar.bas + "&son=" + ar.son;
  }
  let raporRes = await api(raporYol);
  if (raporRes.status !== 200 || !raporRes.body) {
    throw new Error("Rapor verisi sunucudan alınamadı.");
  }
  let raporBody = raporRes.body;
  const bugun = raporBody.bugun;
  const aralik = donemAraligi(bugun, donem, r.ozel);
  if (raporBody.bas !== aralik.bas || raporBody.son !== aralik.son) {
    const ikinci = await api("/api/yaghane/rapor?bas=" + aralik.bas + "&son=" + aralik.son);
    if (ikinci.status !== 200 || !ikinci.body) {
      throw new Error("Dönem verisi alınamadı.");
    }
    raporBody = ikinci.body;
  }

  const a = ayar();
  const gunBaslangic = raporBody.gun_baslangic || a.gun_baslangic || "05:00";
  const yagBirimi = raporBody.yag_birimi || a.yag_birimi || "litre";
  const kasaAcik = raporBody.kasa_acik !== undefined ? Boolean(raporBody.kasa_acik) : Boolean(a.kasa_acik);
  const kasaDefteri = raporBody.kasa_defteri !== undefined ? Boolean(raporBody.kasa_defteri) : Boolean(a.kasa_acik && a.kasa_gunu);
  const stokAcik = raporBody.stok_acik !== undefined ? Boolean(raporBody.stok_acik) : Boolean(a.stok_acik);
  const personelAcik = Boolean(a.personel_acik);

  let paraAcik = false;
  let kasaSatirlari = [];
  let cariSatirlari = [];
  let paraKilitli = false;
  if (kasaAcik) {
    if (anahtarHazir()) {
      const vk = veriAnahtari();
      const ka = kisaAd();
      const [hamKasa, hamCari] = await Promise.all([
        kasaDefteri ? tumKasaSayfalari(aralik.bas, aralik.son) : Promise.resolve([]),
        tumCariSayfalari(),
      ]);
      if (hamKasa === null || hamCari === null) {
        throw new Error("Kasa veya cari hareketleri alınamadı.");
      }
      kasaSatirlari = await kasaCoz(hamKasa, vk, ka);
      cariSatirlari = await cariCoz(hamCari, vk, ka);
      paraAcik = true;
    } else {
      paraKilitli = true;
    }
  }

  let depoHareketler = [];
  let tanklar = [];
  let pirinaGunler = [];
  if (stokAcik) {
    const [depoSonuc, pirinaRes] = await Promise.all([
      tumDepoHareketleri(aralik.bas, aralik.son),
      api("/api/yaghane/pirina?bas=" + aralik.bas + "&son=" + aralik.son + "&limit=365"),
    ]);
    if (depoSonuc === null || pirinaRes.status !== 200 || !pirinaRes.body) {
      throw new Error("Stok ve pirina verileri alınamadı.");
    }
    tanklar = depoSonuc.tanklar;
    depoHareketler = depoSonuc.hareketler;
    pirinaGunler = pirinaRes.body.gunler || [];
  }

  const ozet = raporHesapla({
    donem,
    bugun,
    bas: aralik.bas,
    son: aralik.son,
    gunBaslangic,
    yagBirimi,
    raporGunler: raporBody.gunler || [],
    paraAcik,
    kasaSatirlari,
    cariSatirlari,
    stokAcik,
    depoHareketler,
    tanklar,
    pirinaGunler,
    personelAcik,
    personelOdemeler: [],
  });

  let yerAcik = false;
  let yerKilitli = false;
  let yerSatirlari = [];
  if (Array.isArray(raporBody.yer_satirlari)) {
    yerAcik = true;
    const yk = yerAnahtari();
    const ka = kisaAd();
    if (r.anahtarDurumu === "tamam" && yk && ka) {
      const cozulmus = [];
      const kartGerekli = raporBody.yer_satirlari.some(s => s?.uretici_id && !s.yer_sifreli);
      const koyler = kartGerekli ? await raporKoyleri() : new Map();
      for (const s of raporBody.yer_satirlari) {
        if (!s) {
          continue;
        }
        const yer = s.yer_sifreli ? await yerCoz(yk, ka, s.yer_sifreli) : koyler.get(Number(s.uretici_id));
        if (yer) {
          cozulmus.push({ yer, uretici_id: s.uretici_id, kg: Number(s.kg || 0) });
        }
      }
      yerSatirlari = yerRaporuHesapla(cozulmus);
    } else {
      yerKilitli = true;
    }
  }

  return {
    ozet,
    // YD19.4 (B2): sunucunun isteğe bağlı darası bekleyen iş SAYISI (yalnız sayı; tutar istemcide hesaplanır).
    darasizSayi: Number(raporBody.darasiz_sayi) || 0,
    darasizGunler: raporBody.darasiz_gunler && typeof raporBody.darasiz_gunler === "object" ? raporBody.darasiz_gunler : {},
    kasaAcik,
    paraKilitli,
    stokAcik,
    personelAcik,
    yerAcik,
    yerKilitli,
    yerSatirlari,
  };
}

async function yukle(donem) {
  if (donem) {
    if (donem !== r.donem || donem === "ozel") {
      // YD39: yeni dönem gelene kadar önceki dönemin sayıları yeni düğmenin altında durmaz.
      r.ozet = null;
    }
    r.donem = donem;
  }
  const no = ++r.istekNo;
  r.yukleniyor = true;
  r.hata = null;
  ciz();
  try {
    const sonuc = await donemVerisiniGetir(r.donem);
    if (no !== r.istekNo) {
      return;
    }
    r.ozet = sonuc;
    r.sonBugun = sonuc.ozet.bugun;
    r.sonAnahtar = r.anahtarDurumu;
    r.yukleniyor = false;
    ciz();
  } catch (e) {
    if (no !== r.istekNo) {
      return;
    }
    r.yukleniyor = false;
    r.hata = (e && e.message) || "Rapor yüklenemedi.";
    ciz();
  }
}

function csvIndir() {
  if (!r.ozet || !r.ozet.ozet) {
    return;
  }
  const oz = r.ozet.ozet;
  const icerik = raporCsvOlustur(oz, { fabrika: fabrikaAdi() });
  const blob = new Blob([icerik], { type: "text/csv;charset=utf-8" });
  const a = el("a");
  a.href = URL.createObjectURL(blob);
  const onEk = kisaAd() || "yaghane";
  a.download = onEk + "-rapor-" + oz.donem + "-" + oz.bas + "_" + oz.son + ".csv";
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function mevcutRaporYazdir() {
  if (!r.ozet || !r.ozet.ozet) {
    return;
  }
  const veri = a4RaporVerisi(r.ozet.ozet, {
    fabrika: fabrikaAdi(),
    kullanici: kullaniciAdi(),
    zaman: Date.now(),
    gunSonu: r.ozet.ozet.donem === "gun",
  });
  a4RaporYazdir(veri);
}

async function gunSonuRaporuYazdir() {
  if (r.gunSonuHazirlaniyor) {
    return;
  }
  if (r.ozet && r.ozet.ozet && r.ozet.ozet.donem === "gun" && !r.yukleniyor) {
    mevcutRaporYazdir();
    return;
  }
  r.gunSonuHazirlaniyor = true;
  ciz();
  try {
    const sonuc = await donemVerisiniGetir("gun");
    const veri = a4RaporVerisi(sonuc.ozet, {
      fabrika: fabrikaAdi(),
      kullanici: kullaniciAdi(),
      zaman: Date.now(),
      gunSonu: true,
    });
    a4RaporYazdir(veri);
  } catch (e) {
    mesaj((e && e.message) || "Gün sonu raporu hazırlanamadı.", "hata");
  } finally {
    r.gunSonuHazirlaniyor = false;
    ciz();
  }
}

// ---------------------------------------------------------------- çizim

/** YD39: "Tarih seç" düğmesi; ilk açılışta ekrandaki dönemin tarihleri dolu gelir. */
function ozelAc() {
  const oz = r.ozet && r.ozet.ozet;
  const bugun = (oz && oz.bugun) || (r.veri && r.veri.gun) || "";
  if (!r.ozel.bas) {
    r.ozel = { bas: (oz && oz.bas) || bugun, son: (oz && oz.son) || bugun };
  }
  yukle("ozel");
}

function tarihAlani(id, etiket, deger, enCok) {
  const kutu = el("label", "panel-rapor-tarih");
  const giris = el("input");
  giris.type = "date";
  giris.id = id;
  giris.value = deger;
  if (enCok) {
    giris.max = enCok;
  }
  kutu.append(el("span", null, etiket), giris);
  return { kutu, giris };
}

function ozelTarihFormu() {
  const form = el("form", "panel-rapor-ozel");
  form.noValidate = true;
  const bugun = (r.veri && r.veri.gun) || "";
  const ilk = r.ozelTaslak || r.ozel;
  const bas = tarihAlani("rapor-bas", "İlk gün", ilk.bas, bugun);
  const son = tarihAlani("rapor-son", "Son gün", ilk.son, bugun);
  for (const alan of [bas, son]) {
    alan.giris.addEventListener("input", () => {
      r.ozelTaslak = { bas: bas.giris.value, son: son.giris.value };
    });
  }
  const goster = el("button", "ana kucuk", "Göster");
  goster.type = "submit";
  form.append(bas.kutu, son.kutu, goster);
  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    const hata = ozelAralikHatasi(bas.giris.value, son.giris.value, bugun);
    if (hata) {
      mesaj(hata, "hata");
      return;
    }
    const eskiHata = document.querySelector("#mesajlar > .mesaj-oge.hata");
    if (eskiHata) {
      eskiHata.remove();
    }
    r.ozel = { bas: bas.giris.value, son: son.giris.value };
    r.ozelTaslak = null;
    yukle("ozel");
  });
  return form;
}

/** YD39: anahtarla açılamayan para kaydı varsa toplamlardan ÖNCE söylenir. */
function eksikParaUyarisi(p) {
  const n = p ? p.kasaCozulemeyen + p.cariCozulemeyen : 0;
  if (n < 1) {
    return null;
  }
  const kutu = el("div", "uyari panel-rapor-eksik");
  kutu.setAttribute("role", "alert");
  kutu.append(el("strong", null, "Para toplamları eksik: " + n + " kayıt açılamadı."));
  const gunler = p.cozulemeyenGunler || [];
  if (gunler.length > 0) {
    const ilk = gunler.slice(0, 5).map(tarihTamYaz).join(", ");
    kutu.append(el("p", null, "Günler: " + ilk + (gunler.length > 5 ? " ve " + (gunler.length - 5) + " gün daha" : "") + " (kasa " + p.kasaCozulemeyen + ", veresiye " + p.cariCozulemeyen + ")."));
  }
  kutu.append(el("p", null, "Bu kayıtlar başka bir fabrika anahtarıyla yazılmış; tutarları aşağıdaki toplamlarda yok. Eski anahtarın kurtarma kartı varsa o tarayıcıda görülebilir."));
  return kutu;
}

function aracCubuguKur() {
  const kart = el("section", "kart panel-kasa-kart panel-rapor-arac");
  const sol = el("div", "panel-rapor-donemler");
  sol.setAttribute("role", "group");
  sol.setAttribute("aria-label", "Rapor dönemi");
  for (const d of DONEMLER) {
    const b = dugme(d.etiket, "panel-cip-dugme", () => {
      if (d.id === "ozel") {
        ozelAc();
        return;
      }
      yukle(d.id);
    });
    b.dataset.donem = d.id;
    b.setAttribute("aria-pressed", String(r.donem === d.id));
    sol.append(b);
  }
  const sag = el("div", "panel-rapor-ciktilar");
  const yenile = dugme("↻ Yenile", "kucuk", () => yukle(r.donem));
  yenile.disabled = r.yukleniyor;
  const csv = dugme("CSV indir", "kucuk", csvIndir);
  csv.disabled = !r.ozet || r.yukleniyor;
  const a4 = dugme("A4 yazdır", "kucuk", mevcutRaporYazdir);
  a4.disabled = !r.ozet || r.yukleniyor;
  const gunSonu = dugme(r.gunSonuHazirlaniyor ? "Hazırlanıyor…" : "Gün sonu raporu", "ana kucuk", gunSonuRaporuYazdir);
  gunSonu.disabled = r.gunSonuHazirlaniyor;
  sag.append(yenile, csv, a4, gunSonu);
  kart.append(sol, sag);
  if (r.donem === "ozel") {
    kart.append(ozelTarihFormu());
  }
  if (r.ozet && r.ozet.ozet) {
    const oz = r.ozet.ozet;
    const aralikMetin = oz.bas === oz.son ? tarihTamYaz(oz.bas) : tarihTamYaz(oz.bas) + " – " + tarihTamYaz(oz.son);
    const alt = el(
      "p",
      "not panel-rapor-meta",
      ((DONEMLER.find((d) => d.id === oz.donem) || {}).etiket || oz.donemAdi).replace("Tarih seç", oz.donemAdi) + " · " + aralikMetin + " · Gün başı " + oz.gunBaslangic + " (Europe/Istanbul)"
    );
    kart.append(alt);
  }
  return kart;
}

function isletmeBolumu(oz, sonuc = null) {
  const bolum = el("section", "panel-rapor-bolum");
  const darasizSayi = sonuc ? sonuc.darasizSayi : 0;
  const darasizGunler = (sonuc && sonuc.darasizGunler) || {};
  const darasizNot = darasizNotuSayi(darasizSayi);
  const iz = oz.isletme;
  const kartlar = el("div", "panel-ozet-kartlar panel-rapor-kartlar");
  const donemYagsiz = yagsizNotu(iz.yagsizSayisi);
  let randAlt = iz.ortalamaRandiman !== null ? randimanBirimi(oz.yagBirimi) : "Yağ girilmiş sıkım yok";
  if (donemYagsiz) {
    randAlt += " · " + donemYagsiz;
  }
  kartlar.append(
    kartKutusu(
      "İşlenen zeytin",
      kgYaz(iz.islenenKg),
      [iz.gelenKg > 0 ? "Gelen " + kgYaz(iz.gelenKg) : "", darasizNot].filter(Boolean).join(" · ") || null
    ),
    kartKutusu("Çıkan yağ", yagYaz(iz.yag, oz.yagBirimi), "Birim: " + birimEtiketi(oz.yagBirimi)),
    kartKutusu("Ortalama randıman", randimanYaz(iz.ortalamaRandiman), randAlt),
    kartKutusu(
      "Gelen müşteri",
      String(iz.musteriSayisi),
      String(iz.islenenSayisi) + " iş bitti" + (iz.iptalSayisi > 0 ? " · " + iz.iptalSayisi + " iptal" : "")
    ),
    kartKutusu("Ort. bekleme", beklemeYaz(iz.ortalamaBeklemeDk), "Geliş → sıkım başı")
  );
  bolum.append(kartlar);

  const grafikKart = el("section", "kart panel-kasa-kart panel-rapor-grafik-kart");
  const baslik = el("h3", "panel-kasa-baslik", "Günlük randıman ve işlenen zeytin");
  grafikKart.append(baslik);
  if (iz.grafikGunler.length === 0) {
    grafikKart.append(el("p", "not", "Bu dönemde kayıtlı sıkım günü yok."));
  } else {
    const kaydir = el("div", "panel-rapor-grafik-kaydir");
    const izgara = el("div", "panel-rapor-cubuklar");
    for (const g of iz.grafikGunler) {
      const sutun = el("div", "panel-rapor-sutun" + (g.bugunMu ? " bugun" : ""));
      const kuyu = el("div", "panel-rapor-kuyu");
      const ikili = el("div", "panel-rapor-ikili");
      const kgCubuk = el("span", "panel-rapor-cubuk kg panel-y-" + g.kgBasamak);
      kgCubuk.setAttribute("aria-hidden", "true");
      const gunDara = darasizNotuSayi(darasizGunler[g.gun]);
      kgCubuk.title = g.kisaTarih + " · İşlenen " + kgYaz(g.islenenKg) + (gunDara ? " (" + gunDara + ")" : "");
      const randCubuk = el("span", "panel-rapor-cubuk randiman panel-y-" + g.randimanBasamak);
      randCubuk.setAttribute("aria-hidden", "true");
      const gunYagsiz = yagsizNotu(g.yagsiz);
      randCubuk.title = g.kisaTarih + " · Randıman " + randimanYaz(g.randiman, oz.yagBirimi) + (gunYagsiz ? " (" + gunYagsiz + ")" : "");
      ikili.append(kgCubuk, randCubuk);
      kuyu.append(ikili);
      sutun.append(
        el("span", "panel-rapor-ust-deger", g.randiman !== null ? randimanYaz(g.randiman) : "–"),
        kuyu,
        el("span", "panel-rapor-gun-ad", g.kisaTarih),
        el("span", "panel-rapor-kg-alt", sayiYaz(g.islenenKg, 0, 0) + " kg")
      );
      izgara.append(sutun);
    }
    kaydir.append(izgara);
    // YD43: uzun dönemde son günler sağda kalıyordu; grafik en yeni günle açılır.
    requestAnimationFrame(() => {
      kaydir.scrollLeft = kaydir.scrollWidth;
    });
    const aciklama = el("p", "not panel-rapor-aciklama");
    const kgGoster = el("span", "panel-rapor-renk kg", "■");
    const randGoster = el("span", "panel-rapor-renk randiman", "■");
    aciklama.append(kgGoster, " İşlenen zeytin (kg) · ", randGoster, " Günlük randıman (" + randimanBirimi(oz.yagBirimi) + ")");
    if (donemYagsiz) {
      aciklama.append(" · " + donemYagsiz);
    }
    if (darasizNot) {
      aciklama.append(" · " + darasizNot);
    }
    grafikKart.append(kaydir, aciklama);
  }
  bolum.append(grafikKart);
  return bolum;
}

function paraBolumu(sonuc) {
  if (!sonuc.kasaAcik) {
    return null;
  }
  if (sonuc.paraKilitli) {
    const kilit = el("section", "kart panel-kasa-kart panel-kasa-kilit");
    kilit.append(
      el("h3", "panel-kasa-baslik", "Para ve cari özeti"),
      el("p", "not", "Kasa ve cari tutarları bu bilgisayarda fabrika anahtarıyla çözülür. Tutarları görmek için fabrika parolasını girin."),
      baglanti("#anahtar", "Fabrika anahtarını aç", "dugme-bag ana")
    );
    return kilit;
  }
  const p = sonuc.ozet.para;
  if (!p) {
    return null;
  }
  const bolum = el("section", "kart panel-kasa-kart");
  bolum.append(el("h3", "panel-kasa-baslik", "Para ve cari özeti"));

  const kartlar = el("div", "panel-ozet-kartlar panel-kasa-kartlar");
  const tahsilatAlt = "Nakit " + tlYaz(p.tahsilat.nakit) + " · Kart " + tlYaz(p.tahsilat.kart) + " · Havale " + tlYaz(p.tahsilat.havale);
  const veresiyeAlt =
    "Hesap " +
    tlYaz(p.toplamHesap) +
    " · Peşin " +
    tlYaz(p.pesinAlinan) +
    " · Veresiye " +
    tlYaz(p.veresiyeYazilan) +
    " · Eski borç " +
    tlYaz(p.eskiBorctanToplanan);
  const netSinif = p.netKurus > 0 ? "giris" : p.netKurus < 0 ? "cikis" : "koyu";
  kartlar.append(
    kartKutusu("Net tahsilat", tlYaz(p.tahsilat.net), tahsilatAlt, "giris"),
    kartKutusu("Veresiye değişimi", isaretliTlYaz(p.veresiyeDegisimi), veresiyeAlt),
    kartKutusu("Toplam masraf", tlYaz(p.masrafToplam), p.masrafDagilimi.length + " kategori", "cikis"),
    kartKutusu("Kasa net", isaretliTlYaz(p.netKurus), "Giriş " + tlYaz(p.toplamGiris) + " · Çıkış " + tlYaz(p.toplamCikis), netSinif)
  );
  bolum.append(kartlar);

  if (p.masrafDagilimi.length > 0) {
    bolum.append(el("h4", "panel-rapor-alt-baslik", "Masraf dağılımı"));
    const liste = el("ul", "panel-rapor-dagitim");
    for (const m of p.masrafDagilimi) {
      const li = el("li", "panel-rapor-dagitim-satir");
      const ust = el("div", "panel-rapor-dagitim-ust");
      ust.append(el("strong", null, m.ad), el("span", null, tlYaz(m.kurus) + " (%" + sayiYaz(m.yuzde, 1, 0) + ")"));
      const cubuk = el("div", "panel-ilerleme panel-bakim-cubuk");
      const dolu = el("span", "panel-ilerleme-dolu sari panel-g-" + m.basamak);
      cubuk.append(dolu);
      li.append(ust, cubuk);
      liste.append(li);
    }
    bolum.append(liste);
  } else {
    bolum.append(el("p", "not panel-rapor-bos-not", "Bu dönemde masraf kaydı yok."));
  }

  bolum.append(el("p", "not panel-rapor-dip", "Tutarlar yalnız bu bilgisayarda çözüldü; sunucu göremez."));
  return bolum;
}

function stokBolumu(sonuc) {
  const s = sonuc.ozet.stok;
  if (!sonuc.stokAcik || !s) {
    return null;
  }
  const bolum = el("section", "kart panel-kasa-kart");
  bolum.append(el("h3", "panel-kasa-baslik", "Stok ve pirina"));

  const kartlar = el("div", "panel-ozet-kartlar panel-kasa-kartlar");
  kartlar.append(
    kartKutusu("Tank girişi", ltYaz(s.tankGirisLt), s.tankHareketSayisi + " hareket · hak yağı " + ltYaz(s.hakYagGirisLt), "giris"),
    kartKutusu("Tank çıkışı", ltYaz(s.tankCikisLt), null, "cikis"),
    kartKutusu("Tank net hareket", (s.tankNetLt > 0 ? "+" : "") + ltYaz(s.tankNetLt), s.depoMevcutLt !== null ? "Anlık depo " + ltYaz(s.depoMevcutLt) : null),
    kartKutusu("Pirina", tonYaz(s.pirinaTon), s.pirinaGunSayisi + " günde kayıtlı")
  );
  bolum.append(kartlar);

  if (s.tankTurleri.length > 0) {
    const kutu = el("div", "panel-ekstre-kutu panel-rapor-tablo-kutu");
    const tablo = el("table", "panel-ekstre-tablo");
    const thead = el("thead");
    const bas = el("tr");
    for (const ad of ["Tank türü", "Giriş", "Çıkış", "Net"]) {
      bas.append(el("th", null, ad));
    }
    thead.append(bas);
    const tbody = el("tbody");
    for (const t of s.tankTurleri) {
      const tr = el("tr");
      tr.append(
        el("td", null, t.ad),
        el("td", "tutar", "+" + ltYaz(t.girisLt)),
        el("td", "tutar", "−" + ltYaz(t.cikisLt)),
        el("td", "tutar", (t.netLt > 0 ? "+" : "") + ltYaz(t.netLt))
      );
      tbody.append(tr);
    }
    tablo.append(thead, tbody);
    kutu.append(tablo);
    bolum.append(kutu);
  }
  return bolum;
}

function personelBolumu(sonuc) {
  const per = sonuc.ozet.personel;
  if (!sonuc.personelAcik || !per) {
    return null;
  }
  const bolum = el("section", "kart panel-kasa-kart");
  bolum.append(el("h3", "panel-kasa-baslik", "Personel yevmiye"));
  const kartlar = el("div", "panel-ozet-kartlar");
  kartlar.append(kartKutusu("Yevmiye toplamı", tlYaz(per.yevmiyeToplam), per.odemeSayisi + " ödeme"));
  bolum.append(kartlar);
  return bolum;
}

function gunlukTabloBolumu(oz) {
  const bolum = el("section", "kart panel-kasa-kart");
  bolum.append(el("h3", "panel-kasa-baslik", "Günlük dağılım"));
  if (oz.isletme.gunler.length === 0) {
    bolum.append(el("p", "not", "Bu dönemde günlük sıkım kaydı yok."));
    return bolum;
  }
  const kutu = el("div", "panel-ekstre-kutu");
  const tablo = el("table", "panel-ekstre-tablo panel-rapor-tablo");
  const thead = el("thead");
  const bas = el("tr");
  const basliklar = [
    "Gün",
    "Gelen müşteri",
    "İşlenen zeytin",
    "Çıkan yağ (" + birimEtiketi(oz.yagBirimi) + ")",
    "Randıman",
    "Ort. bekleme",
    "İptal",
  ];
  for (const ad of basliklar) {
    bas.append(el("th", null, ad));
  }
  thead.append(bas);
  const tbody = el("tbody");
  for (const g of oz.isletme.gunler) {
    const tr = el("tr");
    const musteri = g.gelen === null ? String(g.islenen) + "*" : String(g.gelen);
    const gunYagsiz = yagsizNotu(g.yagsiz);
    const randHucre = randimanYaz(g.randiman) + (gunYagsiz ? " (" + gunYagsiz + ")" : "");
    tr.append(
      el("td", "tarih", tarihTamYaz(g.gun)),
      el("td", null, musteri + " (" + g.islenen + " işl.)"),
      el("td", "tutar", kgYaz(g.islenenKg)),
      el("td", "tutar", g.yag > 0 ? yagYaz(g.yag, oz.yagBirimi) : "–"),
      el("td", "tutar", randHucre),
      el("td", "tutar", beklemeYaz(g.beklemeDk)),
      el("td", "tutar", g.iptal === null ? "–" : String(g.iptal))
    );
    tbody.append(tr);
  }
  tablo.append(thead, tbody);
  kutu.append(tablo);
  bolum.append(kutu);
  if (oz.isletme.eskiOzetVar) {
    bolum.append(el("p", "not panel-rapor-dip", "* 90 günden eski günler özet tablosundan gelir; gelen müşteri, bekleme ve iptal ayrı tutulmaz."));
  }
  return bolum;
}

function yerBolumu(sonuc) {
  if (!sonuc.yerAcik) {
    return null;
  }
  const bolum = el("section", "kart panel-kasa-kart");
  bolum.id = "rapor-yer-kart";
  bolum.append(el("h3", "panel-kasa-baslik", "Geldiği yere göre"));
  if (sonuc.yerKilitli) {
    bolum.append(el("p", "not", "Geldiği yer dağılımı fabrika anahtarıyla çözülür; bu bilgisayarda anahtar yok."));
    return bolum;
  }
  const satirlar = sonuc.yerSatirlari || [];
  if (!satirlar.length) {
    bolum.append(el("p", "not", "Bu dönemde geldiği yer kaydı yok."));
    return bolum;
  }
  const kutu = el("div", "panel-ekstre-kutu panel-rapor-tablo-kutu");
  const tablo = el("table", "panel-ekstre-tablo");
  const thead = el("thead");
  const bas = el("tr");
  for (const ad of ["Köy / Mevki", "Müşteri", "Net zeytin"]) {
    bas.append(el("th", null, ad));
  }
  thead.append(bas);
  const tbody = el("tbody");
  for (const y of satirlar) {
    const tr = el("tr");
    tr.append(
      el("td", null, y.yer),
      el("td", "tutar", sayiYaz(y.musteriSayisi, 0, 0)),
      el("td", "tutar", kgYaz(y.netKg))
    );
    tbody.append(tr);
  }
  tablo.append(thead, tbody);
  kutu.append(tablo);
  bolum.append(kutu);
  bolum.append(el("p", "not panel-rapor-dip", "Geldiği yer bilgisi yalnız bu tarayıcıda çözülüp gruplanır; sunucu düz köy adı görmez."));
  return bolum;
}

function ciz() {
  if (!r.kap || !r.aktif) {
    return;
  }
  r.kap.textContent = "";
  r.kap.append(aracCubuguKur());
  if (r.yukleniyor && !r.ozet) {
    r.kap.append(el("p", "panel-bos", "Rapor yükleniyor…"));
    return;
  }
  if (r.hata) {
    r.kap.append(el("p", "hata", r.hata));
    return;
  }
  if (!r.ozet) {
    return;
  }
  const oz = r.ozet.ozet;
  const eksik = eksikParaUyarisi(oz.para);
  if (eksik) {
    r.kap.append(eksik);
  }
  r.kap.append(isletmeBolumu(oz, r.ozet));
  const para = paraBolumu(r.ozet);
  if (para) {
    r.kap.append(para);
  }
  const stok = stokBolumu(r.ozet);
  if (stok) {
    r.kap.append(stok);
  }
  const personel = personelBolumu(r.ozet);
  if (personel) {
    r.kap.append(personel);
  }
  const yer = yerBolumu(r.ozet);
  if (yer) {
    r.kap.append(yer);
  }
  r.kap.append(gunlukTabloBolumu(oz));
}

// ---------------------------------------------------------------- panel.js bağlantısı

export function raporPanelKabi() {
  const kap = el("div", "panel-rapor");
  kap.id = "panel-rapor";
  r.kap = kap;
  return kap;
}

export function raporPanelYardimi(yardim) {
  r.yardim = yardim || {};
}

export function raporPanelVerisi(veri, anahtarDurumu) {
  const onceAnahtar = r.anahtarDurumu;
  const onceBugun = r.veri ? r.veri.gun : null;
  r.veri = veri || null;
  r.anahtarDurumu = anahtarDurumu || null;
  if (!r.aktif) {
    return;
  }
  const yeniBugun = r.veri ? r.veri.gun : null;
  if (!r.ozet || onceAnahtar !== r.anahtarDurumu || onceBugun !== yeniBugun) {
    yukle(r.donem);
  }
}

export function raporPanelSayfa(sayfa) {
  const gorunur = sayfa === "rapor";
  const yeniAcildi = gorunur && !r.aktif;
  r.aktif = gorunur;
  if (yeniAcildi) {
    yukle(r.donem);
  }
}
