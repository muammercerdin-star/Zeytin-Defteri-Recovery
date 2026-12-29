import { satirDaraBekliyorMu } from "./kantar.js";
// Yazdırılabilir sıra fişi (58 mm termal yazıcı, telefonun ya da bilgisayarın tarayıcısından yazdırılır).
// İçerik: fabrika adı, sıra no, kod, QR (çiftçi linki), kasa ve kg, tarih ve saat; elle giriş için kısa adres.
// Çiftçinin adı yalnız bu cihazda çözülmüşse yazılır; fiş sunucuya hiçbir şey göndermez.
import { qrcode } from "./vendor/qrcode.js";
import { bakiyeYaz, sikimUcretiKurus, tlYaz, tutarYaz } from "./cari.js";
import { personelKartSatirlari } from "./izHesap.js";

/** Türkiye saatiyle "22.11.2026 21:14". */
/**
 * 58 mm termal kâğıt: fişin gerçek yüksekliğini ölçüp yazdırma sayfasını ona göre kurar (@page 58mm × boy).
 * Böylece yazdırma penceresi A4 açmaz ve boş ikinci sayfa çıkmaz. Ölçüm ekranda görünmeden yapılır.
 */
export function sayfaBoyu(yukseklikPx) {
  // +14 mm pay: telefon yazıyı ekrandakinden biraz büyük basabiliyor; taşan birkaç mm boş 2. sayfa açıyordu.
  const mm = Math.ceil((Number(yukseklikPx) || 0) * 25.4 / 96) + 14;
  return Math.max(60, Math.min(mm, 400));
}

function fisSayfasiKur(alan) {
  alan.classList.remove("a4", "rapor-a4", "etiket");
  alan.classList.add("olcum");
  const boy = sayfaBoyu(alan.getBoundingClientRect().height);
  alan.classList.remove("olcum");
  baskiSayfasi("@media print { @page { size: 58mm " + boy + "mm; margin: 0; } }");
  return boy;
}

/** 58 mm fişte uzun tutar/miktarların 30pt rakam ortasından bölünmesini önleyen sınıf. */
export function fisSatirSinifi(s) {
  if (!s || s.tur !== "no") {
    return "fis-" + (s ? s.tur : "satir");
  }
  const len = String(s.metin || "").length;
  if (len > 10) {
    return "fis-no fis-no-tutar fis-no-uzun";
  }
  if (len > 4) {
    return "fis-no fis-no-tutar";
  }
  return "fis-no";
}

/**
 * Yazdırma sayfası kuralı. CSP (style-src 'self') <style> etiketine izin vermez; oluşturulan stil sayfası
 * (adoptedStyleSheets) serbesttir. Desteklenmeyen tarayıcıda stil.css'teki sabit 58 × 120 mm sayfa kalır.
 */
function baskiSayfasi(kural) {
  try {
    if (!fisSayfasiKur.sayfa) {
      fisSayfasiKur.sayfa = new CSSStyleSheet();
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, fisSayfasiKur.sayfa];
    }
    fisSayfasiKur.sayfa.replaceSync(kural);
  } catch (e) {
    // eski tarayıcı: sabit boy
  }
}

export function fisZamani(ms) {
  const t = new Date(Number(ms));
  const gun = t.toLocaleDateString("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Istanbul" });
  const saat = t.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });
  return gun + " " + saat;
}

function kgMetni(kg) {
  return Number(kg || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 }) + " kg";
}

function fisKilosu(b) {
  const brut_kg = b.brutKg ?? b.brut_kg;
  const dara_kg = b.daraKg ?? b.dara_kg;
  return satirDaraBekliyorMu({ brut_kg, dara_kg }) ? kgMetni(brut_kg) + " brüt" : kgMetni(b.kg);
}

function kantarFisSatirlari(b) {
  const out = [];
  if (b.plaka) {
    out.push({ tur: "satir", metin: "Plaka: " + b.plaka });
  }
  if (b.brutKg !== null && b.brutKg !== undefined) {
    out.push({ tur: "satir", metin: "Brüt: " + kgMetni(b.brutKg) });
    if (b.araKg !== null && b.araKg !== undefined) {
      out.push({ tur: "satir", metin: "Ara tartım: " + kgMetni(b.araKg) });
    }
    if (b.daraKg !== null && b.daraKg !== undefined) {
      out.push({ tur: "satir", metin: "Dara: " + kgMetni(b.daraKg) + " · Net: " + kgMetni(b.kg) });
    } else {
      out.push({ tur: "not", metin: "Dara tartımı bekleniyor" });
    }
  }
  return out;
}

/** Fişteki tartım satırı: "80 kasa · 800 kg", "2 box · 530 kg", "12 çuval · 600 kg", "dökme · 2.400 kg". */
function tartimMetniFis(b) {
  if (b.kap === "dokme") {
    return "dökme · " + fisKilosu(b);
  }
  const birim = b.kap === "cuval" ? " çuval" : b.kap === "box" ? " box" : " kasa";
  if (!(Number(b.kasa) > 0)) {
    return fisKilosu(b);
  }
  return b.kasa + birim + " · " + fisKilosu(b);
}

/**
 * Fişin satırları (saf; testler bunu denetler).
 * b: {fabrika, kisaAd, siraNo, kod, kap, kasa, kg, zaman, ad, link, site}
 */
export function fisSatirlari(b) {
  const satirlar = [{ tur: "fabrika", metin: b.fabrika }];
  // YD19 (Ç2): internetsiz kayıtta geçici fiş: gerçek sıra numarası yok, geçici numara ve kod/QR geçerlidir.
  if (b.gecici) {
    satirlar.push({ tur: "etiket", metin: "GEÇİCİ FİŞ" });
    satirlar.push({ tur: "bilgi", metin: "Geçici no " + b.gecici });
  }
  satirlar.push({ tur: "etiket", metin: "SIRA NO" });
  satirlar.push({ tur: "no", metin: b.siraNo ? String(b.siraNo) : "–" });
  if (!b.siraNo) {
    satirlar.push({ tur: "not", metin: "Sıra no bağlantı gelince verilecek" });
  }
  satirlar.push({ tur: "kod", metin: "Kod " + b.kod });
  if (b.ad) {
    satirlar.push({ tur: "ad", metin: b.ad });
  }
  if (b.kapOzet) satirlar.push({tur:"bilgi",metin:b.kapOzet});
  satirlar.push({ tur: "bilgi", metin: tartimMetniFis(b) });
  satirlar.push(...kantarFisSatirlari(b));
  satirlar.push({ tur: "bilgi", metin: fisZamani(b.zaman) });
  // İlk kez fiş gören üretici için: QR'ı nasıl okutacağı ve uygulamanın ne işe yaradığı (tanıtım).
  if (b.link) {
    satirlar.push({ tur: "etiket", metin: "TELEFONDAN TAKİP ET" });
    satirlar.push({ tur: "qr", metin: b.link });
    satirlar.push({ tur: "satir", metin: "Telefonunun kamerasını bu kareye tut, çıkan bağlantıya dokun: sıran açılır." });
  }
  satirlar.push({ tur: "satir", metin: "Zeytin Defteri uygulamasıyla sıran yaklaşınca telefonun sesli haber verir; çıkan yağın bilgisi de gelir." });
  satirlar.push({ tur: "not", metin: "Ücretsiz · Play Store'da “Zeytin Defteri” ara" });
  const site = (b.site || "sira.zeytindefteri.tr").replace(/^https?:\/\//, "");
  satirlar.push({ tur: "not", metin: (b.link ? "QR açılmazsa: " : "Sıranı görmek için: ") + site + "/bul" });
  satirlar.push({ tur: "not", metin: "Yağhane: " + b.kisaAd + " · Kod: " + b.kod });
  // Dökmede adet yok: kodla elle bulmak için ikinci bilgi yalnız telefonun son 2 hanesi.
  if (b.kap === "dokme") {
    satirlar.push({ tur: "not", metin: "Son 2 hane: telefonun (yoksa QR'ı okut)" });
  } else {
    const kapAd = b.kap === "cuval" ? "çuval" : b.kap === "box" ? "box" : "kasa";
    satirlar.push({ tur: "not", metin: "Son 2 hane: telefonun (yoksa " + kapAd + " sayın)" });
  }
  return satirlar;
}

/** Hak ve kalan iki ondalık (9,25 + 175,75 = 185): tek ondalıkta 9,3 + 175,8 = 185,1 görünüyordu. */
function payFis(n, birim) {
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + (birim === "kg" ? " kg" : " lt");
}

function miktarFis(n, birim) {
  if (birim === "kg") {
    return Number(n || 0).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " kg";
  }
  return Number(n || 0).toLocaleString("tr-TR", { maximumFractionDigits: 1 }) + " lt";
}

/** YD51: fabrikadan alınan bidonlara giren yağ = size verilen yağ − teneke, 5 lt, kendi kabı ve emanet. */
function fabrikaBidonLt(kalan, dag, ambalaj) {
  if (!ambalaj?.length) {
    return 0;
  }
  const g = dag || {};
  const yazilan = Math.floor(Number(g.teneke) || 0) * 16 + Math.floor(Number(g.bidon) || 0) * 5 + (Number(g.kendi) || 0) + (Number(g.emanet) || 0);
  return Math.max(0, Math.round((kalan - yazilan) * 100) / 100);
}

function dagitimSatirlari(dag, birim, bidonLt = 0) {
  if (!dag && !bidonLt) {
    return [];
  }
  dag = dag || {};
  const parcalar = [];
  const teneke = Math.floor(Number(dag.teneke) || 0);
  const bidon = Math.floor(Number(dag.bidon) || 0);
  const kendi = Number(dag.kendi) || 0;
  const emanet = Number(dag.emanet) || 0;
  if (teneke > 0) {
    parcalar.push({ tur: "satir", metin: "16 lt teneke: " + teneke + " adet (" + payFis(teneke * 16, "litre") + ")" });
  }
  if (bidon > 0) {
    parcalar.push({ tur: "satir", metin: "5 lt bidon: " + bidon + " adet (" + payFis(bidon * 5, "litre") + ")" });
  }
  if (bidonLt > 0) {
    parcalar.push({ tur: "satir", metin: "Fabrikadan alınan bidona: " + payFis(bidonLt, birim) });
  }
  if (kendi > 0) {
    parcalar.push({ tur: "satir", metin: "Kendi kabına: " + payFis(kendi, birim) });
  }
  if (emanet > 0) {
    parcalar.push({ tur: "satir", metin: "Depoda emanet: " + payFis(emanet, birim) });
  }
  if (!parcalar.length) {
    return [];
  }
  return [{ tur: "etiket", metin: "YAĞ DAĞITIMI" }, ...parcalar];
}

/**
 * Sıkım fişi (yağ yazılınca; fabrikalardaki "Yağ sıkım fişi" gibi): fiş no, tarih, isim (yalnız bu cihazda
 * çözüldüyse), köy, zeytin, çıkan yağ, randıman, asit, hak yağı, KALAN YAĞ, dağıtım/emanet ve teslim durumu.
 * b: {fabrika, kisaAd, siraNo, kod, ad, koy, kap, kasa, kg, yag, birim, asit, hakYag, ucretKg, teslim, zaman, dagitim}
 */
export function sonucFisSatirlari(b) {
  const satirlar = [{ tur: "fabrika", metin: b.fabrika }];
  satirlar.push({ tur: "etiket", metin: "YAĞ SIKIM FİŞİ" });
  satirlar.push({ tur: "bilgi", metin: "Fiş no " + (b.siraNo || "–") + " · Kod " + b.kod });
  satirlar.push({ tur: "bilgi", metin: fisZamani(b.zaman) });
  if (b.ad) {
    satirlar.push({ tur: "ad", metin: b.ad });
  }
  if (b.koy) {
    satirlar.push({ tur: "bilgi", metin: "Köy: " + b.koy });
  }
  let kap = "";
  if (b.kap === "dokme") {
    kap = " (dökme)";
  } else if (Number(b.kasa) > 0) {
    kap = " (" + b.kasa + (b.kap === "cuval" ? " çuval)" : b.kap === "box" ? " box)" : " kasa)");
  }
  satirlar.push({ tur: "satir", metin: "Zeytin: " + fisKilosu(b) + kap });
  satirlar.push(...kantarFisSatirlari(b));
  satirlar.push({ tur: "satir", metin: "Çıkan yağ: " + miktarFis(b.yag, b.birim) });
  const oranSayi = Number(b.kg) > 0 && Number(b.yag) > 0
    ? Math.round((Number(b.kg) / Number(b.yag)) * 10 + 1e-9) / 10
    : null;
  if (oranSayi !== null) {
    const oranYazi = oranSayi.toLocaleString("tr-TR", { maximumFractionDigits: 1 });
    const yagBirimYazi = b.birim === "kg" ? "kilo" : "litre";
    satirlar.push({ tur: "satir", metin: "1 " + yagBirimYazi + " yağ " + oranYazi + " kilo zeytinden" });
  }
  if (b.asit !== null && b.asit !== undefined) {
    satirlar.push({ tur: "satir", metin: "Asit " + Number(b.asit).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) });
  }
  if (b.yalnizYag) {
    satirlar.push({ tur: "no", metin: payFis(b.yag, b.birim) });
    satirlar.push({ tur: "not", metin: "Çıkan yağ" });
  } else if (b.hesap) {
    const gercekHak = Math.round(Math.max(0, Number(b.hesap.yagOdeme || 0)) * 100) / 100;
    if (gercekHak > 0) {
      satirlar.push({ tur: "satir", metin: "Hak yağı: " + payFis(gercekHak, b.birim) });
    }
    const kalan = Math.round((Number(b.yag) - gercekHak) * 100) / 100;
    satirlar.push({ tur: "no", metin: payFis(kalan, b.birim) });
    satirlar.push({ tur: "not", metin: gercekHak > 0 ? "Size kalan yağ" : "Size teslim edilecek yağ" });
    satirlar.push(...dagitimSatirlari(b.dagitim, b.birim, fabrikaBidonLt(kalan, b.dagitim, b.hesap.ambalaj)));
    // Teslim ve tahsilat (T3a): tutarlar yalnız bu cihazda çözülmüş kayıtlardan gelir; fiş sunucuya gitmez.
    satirlar.push(...hesapSatirlari(b.hesap, b.birim));
  } else if (b.teslim) {
    // YD46: teslim edilmiş ama ödeme kaydı yok / okunamıyorsa hak yağı düşülmez, tahmin yazılmaz.
    satirlar.push({ tur: "no", metin: payFis(b.yag, b.birim) });
    satirlar.push({ tur: "not", metin: "Çıkan yağ" });
    satirlar.push(...dagitimSatirlari(b.dagitim, b.birim));
    if (b.odemeDurum !== "destek") {
      const bilgiYazi = b.odemeMesaj || (b.odemeDurum === "okunamadi" ? "Ödeme bilgisi okunamadı" : "Ödeme bilgisi yok");
      satirlar.push({ tur: "not", metin: bilgiYazi });
    }
  } else {
    // YD46: teslim edilmemiş işte ödeme şekli belli değildir; seçenekler ayrı gösterilir, hak yağı düşülmez.
    satirlar.push({ tur: "no", metin: payFis(b.yag, b.birim) });
    satirlar.push({ tur: "not", metin: "Çıkan yağ" });
    satirlar.push(...dagitimSatirlari(b.dagitim, b.birim));
    const ucretKurus = b.ucretKg !== null && b.ucretKg !== undefined && Number(b.ucretKg) > 0
      ? sikimUcretiKurus(b.kg, b.ucretKg)
      : null;
    const paraVar = ucretKurus !== null && ucretKurus > 0;
    const yagVar = Number(b.hakYag) > 0;
    if (paraVar && yagVar) {
      satirlar.push({ tur: "etiket", metin: "ÖDEME SEÇENEKLERİ" });
    }
    if (paraVar) {
      satirlar.push({ tur: "satir", metin: "Parayla: " + tlYaz(ucretKurus) + " · size " + payFis(b.yag, b.birim) });
    }
    if (yagVar) {
      const hak = Math.round(Number(b.hakYag) * 100) / 100;
      const yagKalan = Math.round((Number(b.yag) - hak) * 100) / 100;
      satirlar.push({ tur: "satir", metin: "Yağ ile: " + payFis(hak, b.birim) + " hak · size " + payFis(yagKalan, b.birim) });
    }
  }
  satirlar.push({ tur: "etiket", metin: b.teslim ? "TESLİM EDİLDİ" : "TESLİM BEKLİYOR" });
  if (b.teslim && Number(b.teslim) > 100000) {
    satirlar.push({ tur: "bilgi", metin: "Teslim saati: " + fisZamani(b.teslim) });
  }
  satirlar.push({ tur: "not", metin: "Yağhane: " + b.kisaAd + " · Bereketli olsun" });
  return satirlar;
}

/**
 * Sıkım fişindeki tutarlar (T3a, kasa açıkken). h: { sikimYazi, sikimKurus, yagOdeme, ambalaj: [{ad, kurus}],
 * indirimKurus, oncekiKurus, toplamKurus, odemeler: [{ad, kurus}], cariyeKurus, yeniBakiyeKurus }. Kuruş tamsayı.
 */
export function hesapSatirlari(h, birim) {
  const out = [{ tur: "etiket", metin: "HESAP" }];
  if (h.yagOdeme > 0 && !(h.sikimKurus > 0)) {
    out.push({ tur: "satir", metin: "Sıkım ücreti yağ ile: " + payFis(h.yagOdeme, birim) });
  } else {
    out.push({ tur: "satir", metin: h.sikimYazi + ": " + tlYaz(h.sikimKurus) });
  }
  if (h.yagOdeme > 0 && h.sikimKurus > 0) {
    const dusum = h.yagKurus > 0 ? " (−" + tlYaz(h.yagKurus) + ")" : "";
    out.push({ tur: "satir", metin: "Yağ ile ödenen: " + payFis(h.yagOdeme, birim) + dusum });
  }
  if (h.indirimKurus > 0) {
    out.push({ tur: "satir", metin: "İndirim: −" + tlYaz(h.indirimKurus) });
  }
  for (const a of h.ambalaj || []) {
    out.push({ tur: "satir", metin: a.ad + (a.ad.includes(" × ") ? " = " : ": ") + tlYaz(a.kurus) });
  }
  if (h.oncekiKurus) {
    out.push({ tur: "satir", metin: "Önceki bakiye: " + bakiyeYaz(h.oncekiKurus) });
  }
  out.push({ tur: "ad", metin: "Toplam: " + tlYaz(h.toplamKurus) });
  for (const o of h.odemeler || []) {
    out.push({ tur: "satir", metin: o.ad + " alınan: " + tlYaz(o.kurus) });
  }
  if (h.cariyeKurus) {
    out.push({ tur: "satir", metin: "Veresiye yazılan: " + tlYaz(h.cariyeKurus) });
  }
  if (h.sonradanKurus > 0) {
    const liste = Array.isArray(h.sonradanOdemeler) ? h.sonradanOdemeler : [];
    let ek = "";
    if (liste.length === 1) {
      ek = " (" + liste[0].ad + ")";
    } else if (liste.length > 1) {
      ek = " (" + liste.map((o) => o.ad + " " + tlYaz(o.kurus)).join(" · ") + ")";
    }
    out.push({ tur: "satir", metin: (h.sonradanGenel ? "Sonradan hesaba ödenen: " : "Sonradan ödenen: ") + tlYaz(h.sonradanKurus) + ek });
  }
  if (h.yeniBakiyeKurus !== null && h.yeniBakiyeKurus !== undefined) {
    const tarihEk = h.bakiyeTarihi ? " (" + fisZamani(h.bakiyeTarihi) + ")" : "";
    out.push({ tur: "ad", metin: "Güncel bakiye" + tarihEk + ": " + (h.yeniBakiyeKurus ? bakiyeYaz(h.yeniBakiyeKurus) : "borç yok") });
  }
  return out;
}

/**
 * Cari ekstre fişi (58 mm). b: { fabrika, ad, koy, sezon, zaman, satirlar: [{ tarih, islem, borc, alacak, bakiye,
 * ters }], bakiye }. Telefon yazılmaz. Satırlar ve tutarlar yalnız bu cihazda çözülmüş kayıtlardan gelir.
 */
export function ekstreFisSatirlari(b) {
  const out = [{ tur: "fabrika", metin: b.fabrika }];
  out.push({ tur: "etiket", metin: "HESAP DÖKÜMÜ" });
  out.push({ tur: "ad", metin: b.ad || "–" });
  if (b.koy) {
    out.push({ tur: "satir", metin: b.koy });
  }
  out.push({ tur: "bilgi", metin: b.sezon + " sezonu · " + fisZamani(b.zaman) });
  for (const s of b.satirlar || []) {
    out.push({ tur: "satir", metin: s.tarih + " " + (s.ters ? "↺ " : "") + s.islem });
    const parca = [];
    if (s.borc) {
      parca.push("Borç " + tutarYaz(s.borc));
    }
    if (s.alacak) {
      parca.push("Alacak " + tutarYaz(s.alacak));
    }
    parca.push("Bakiye " + bakiyeYaz(s.bakiye));
    out.push({ tur: "not", metin: parca.join(" · ") });
  }
  out.push({ tur: "etiket", metin: "BAKİYE" });
  out.push({ tur: "no", metin: b.bakiye ? bakiyeYaz(b.bakiye) : "0" });
  out.push({ tur: "not", metin: "Düzeltmeler ters kayıtla (↺)" });
  return out;
}

/** Tahsilat makbuzu yalnız bu cihazda yazdırılır. */
export function makbuzSatirlari(b) {
  const kalan = b.bakiye === null ? "Bilinmiyor" : tlYaz(Math.max(0, b.bakiye));
  const satirlar = [
    { tur: "fabrika", metin: b.fabrika },
    { tur: "etiket", metin: "TAHSİLAT MAKBUZU" },
    { tur: "bilgi", metin: fisZamani(b.zaman) },
    { tur: "ad", metin: b.ad },
    { tur: "satir", metin: "Alınan: " + tlYaz(b.kurus) },
    { tur: "satir", metin: "Ödeme şekli: " + b.sekil },
    { tur: "satir", metin: "Kalan borç: " + kalan },
  ];
  if (b.bakiye < 0) {
    satirlar.push({ tur: "satir", metin: "Alacak: " + tlYaz(-b.bakiye) });
  }
  return satirlar;
}

export function makbuzYazdir(b) {
  return satirlariYazdir(makbuzSatirlari(b));
}

export function ekstreFisiYazdir(b) {
  return satirlariYazdir(ekstreFisSatirlari(b));
}

function satirlariYazdir(satirlar) {
  const alan = document.getElementById("fis-alan");
  if (!alan) {
    return false;
  }
  alan.textContent = "";
  for (const s of satirlar) {
    const p = document.createElement("p");
    p.className = fisSatirSinifi(s);
    p.textContent = s.metin;
    alan.append(p);
  }
  fisSayfasiKur(alan);
  window.print();
  return true;
}

/** A4 ekstre tablosunun satırları (saf): [tarih, işlem, borç, alacak, bakiye] metinleri ve ters işareti. */
export function a4EkstreSatirlari(b) {
  return (b.satirlar || []).map((s) => ({
    hucreler: [s.tarih, s.islem, s.borc ? tutarYaz(s.borc) : "—", s.alacak ? tutarYaz(s.alacak) : "—", bakiyeYaz(s.bakiye)],
    ters: Boolean(s.ters),
  }));
}

/** A4 ekstre: #fis-alan "a4" kipine girer (panel.css), tablo kurulur, A4 sayfası açılır; baskıdan sonra kip kalkar. */
export function a4EkstreYazdir(b) {
  const alan = document.getElementById("fis-alan");
  if (!alan) {
    return false;
  }
  alan.textContent = "";
  alan.classList.remove("rapor-a4");
  alan.classList.add("a4");
  const yeni = (etiket, metin) => {
    const e = document.createElement(etiket);
    e.textContent = metin;
    return e;
  };
  alan.append(yeni("h1", b.fabrika), yeni("h2", "Hesap dökümü · " + (b.ad || "–")));
  alan.append(yeni("p", [b.koy, b.sezon + " sezonu", fisZamani(b.zaman)].filter(Boolean).join(" · ")));
  const tablo = document.createElement("table");
  const bas = document.createElement("tr");
  for (const ad of ["Tarih", "İşlem", "Borç", "Alacak", "Bakiye"]) {
    bas.append(yeni("th", ad));
  }
  const thead = document.createElement("thead");
  thead.append(bas);
  const tbody = document.createElement("tbody");
  for (const s of a4EkstreSatirlari(b)) {
    const tr = document.createElement("tr");
    if (s.ters) {
      tr.className = "ters";
    }
    s.hucreler.forEach((h, i) => {
      const td = yeni("td", h);
      if (i >= 2) {
        td.className = "tutar";
      }
      tr.append(td);
    });
    tbody.append(tr);
  }
  tablo.append(thead, tbody);
  alan.append(tablo, yeni("p", "Bakiye: " + (b.bakiye ? bakiyeYaz(b.bakiye) : "0") + " · Kayıt silinmez; düzeltme ters kayıtla yapılır."));
  baskiSayfasi("@media print { @page { size: A4; margin: 15mm; } }");
  window.addEventListener("afterprint", () => alan.classList.remove("a4"), { once: true });
  window.print();
  return true;
}

/** Sıkım fişini #fis-alan içine kurar ve yazdırma penceresini açar. */
export function sonucFisiYazdir(b) {
  const alan = document.getElementById("fis-alan");
  if (!alan) {
    return false;
  }
  alan.textContent = "";
  for (const s of sonucFisSatirlari(b)) {
    const p = document.createElement("p");
    p.className = fisSatirSinifi(s);
    p.textContent = s.metin;
    alan.append(p);
  }
  fisSayfasiKur(alan);
  window.print();
  return true;
}

/** Linkin QR kodunu tuvale çizer (fiş ve ofis ekranındaki büyük QR ortak kullanır). */
export function qrTuvali(link) {
  const qr = qrcode(0, "M");
  qr.addData(link);
  qr.make();
  const n = qr.getModuleCount();
  const olcek = 8;
  const kenar = 2 * olcek;
  const tuval = document.createElement("canvas");
  tuval.className = "fis-qr";
  tuval.width = n * olcek + 2 * kenar;
  tuval.height = n * olcek + 2 * kenar;
  tuval.setAttribute("role", "img");
  tuval.setAttribute("aria-label", "Sıra linki QR kodu");
  const c = tuval.getContext("2d");
  c.fillStyle = "#fff";
  c.fillRect(0, 0, tuval.width, tuval.height);
  c.fillStyle = "#000";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) {
        c.fillRect(kenar + x * olcek, kenar + y * olcek, olcek, olcek);
      }
    }
  }
  return tuval;
}

/** Fişi #fis-alan içine kurar ve yazdırma penceresini açar. */
export function fisYazdir(b) {
  const alan = document.getElementById("fis-alan");
  if (!alan) {
    return false;
  }
  alan.textContent = "";
  for (const s of fisSatirlari(b)) {
    if (s.tur === "qr") {
      alan.append(qrTuvali(s.metin));
      continue;
    }
    const p = document.createElement("p");
    p.className = fisSatirSinifi(s);
    p.textContent = s.metin;
    alan.append(p);
  }
  fisSayfasiKur(alan);
  window.print();
  return true;
}

// ---------------------------------------------------------------- 58 mm etiket (YD3)

/** Etiket sayfası: 58 × 60 mm kesik etikete sığar; sürekli ruloda da aynı boyla tek sayfa çıkar. */
export const ETIKET_SAYFASI = "@media print { @page { size: 58mm 60mm; margin: 0; } }";

/** Uzun adı tek etikete sığdırmak için yazı boyu sınıfı (ad hiçbir zaman kısaltılmaz). */
export function etiketAdSinifi(ad) {
  const n = String(ad || "").length;
  if (n > 26) {
    return "etiket-ad etiket-ad-uzun";
  }
  if (n > 18) {
    return "etiket-ad etiket-ad-orta";
  }
  return "etiket-ad";
}

/**
 * 58 mm yapışkan etiketin satırları (saf; testler bunu denetler). Malla birlikte fabrikada dolaşır ve üç yerde
 * okutulur. En üstte tam ad soyad (yalnız bu tarayıcıda çözülmüşse; sunucuya düz gitmez), çok büyük sıra no ve kod,
 * en az 38 mm QR, isteğe bağlı kap × adet · net kg (YD12), varsa bidon eksik uyarısı, tarih-saat ve fabrika kısa adı.
 * Geldiği yer, tanıtım ve uzun not satırları etikete yazılmaz.
 * b: {kisaAd, siraNo, kod, zaman, ad, link, kap?, kasa?, kg?, bidonEksikLt?}
 */
export function etiketSatirlari(b) {
  const satirlar = [];
  const ad = String(b.ad || "").replace(/\s+/g, " ").trim();
  if (ad) {
    satirlar.push({ tur: "etiket-ad", metin: ad });
  }
  satirlar.push({ tur: "etiket-no", metin: b.siraNo ? String(b.siraNo) : "–" });
  if (!b.siraNo && b.gecici) {
    // YD19 (Ç2): geçici etiket; gerçek numara bağlantı gelince QR'dan görülür.
    satirlar.push({ tur: "etiket-kod", metin: "Geçici " + b.gecici });
  }
  satirlar.push({ tur: "etiket-kod", metin: "Kod " + b.kod });
  if (b.link) {
    satirlar.push({ tur: "qr", metin: b.link });
  }
  if (Number(b.kg) > 0) {
    satirlar.push({ tur: "etiket-tartim", metin: tartimMetniFis(b) });
  }
  if (b.kapOzet) satirlar.push({tur:"bilgi",metin:b.kapOzet});
  const eksikLt = Math.round(Number(b.bidonEksikLt || 0));
  if (eksikLt > 0) {
    satirlar.push({ tur: "etiket-bidon", metin: "Bidon eksik ~" + eksikLt.toLocaleString("tr-TR") + " lt" });
  }
  satirlar.push({ tur: "etiket-alt", metin: fisZamani(b.zaman) + " · " + (b.kisaAd || "") });
  return satirlar;
}

/** Etiketi #fis-alan içine kurar ve yazdırma penceresini açar (sabit 58 × 60 mm sayfa). */
export function etiketYazdir(b) {
  const alan = document.getElementById("fis-alan");
  if (!alan) {
    return false;
  }
  alan.textContent = "";
  alan.classList.remove("a4", "rapor-a4");
  alan.classList.add("etiket");
  const ust = document.createElement("div");
  ust.className = "etiket-ust";
  for (const s of etiketSatirlari(b)) {
    if (s.tur === "qr") {
      alan.append(qrTuvali(s.metin));
      continue;
    }
    const p = document.createElement("p");
    p.className = s.tur === "etiket-ad" ? etiketAdSinifi(s.metin) : s.tur;
    p.textContent = s.metin;
    if (s.tur === "etiket-no" || s.tur === "etiket-kod") {
      ust.append(p);
      if (s.tur === "etiket-kod") {
        alan.append(ust);
      }
      continue;
    }
    alan.append(p);
  }
  baskiSayfasi(ETIKET_SAYFASI);
  window.addEventListener("afterprint", () => alan.classList.remove("etiket"), { once: true });
  window.print();
  return true;
}

// ---------------------------------------------------------------- 58 mm kantar giriş / çıkış fişleri

function kaynakMetni(kaynak) {
  if (kaynak === "KANTAR") {
    return "Kantar (kablo)";
  }
  if (kaynak === "ELLE") {
    return "Elle giriş";
  }
  return "";
}

/**
 * 58 mm Kantar Giriş Fişi (1. Tartım — Brüt; şoför havuza geçerken verilir).
 * b: { fabrika, kisaAd, siraNo, kod, plaka, ad, koy, zaman, brutKg, tahminiDara, kg, tartimKaynak, link? }
 * Telefon numarası asla basılmaz; plaka ve isim yalnız tarayıcıda çözüldüyse yazılır.
 */
export function kantarGirisFisSatirlari(b) {
  const out = [{ tur: "fabrika", metin: b.fabrika || "Yağhane" }];
  out.push({ tur: "etiket", metin: "KANTAR GİRİŞ (1. TARTIM)" });
  if (b.gecici) {
    // YD19 (Ç2): internetsiz brüt: geçici fiş; gerçek sıra numarası bağlantı gelince verilir.
    out.push({ tur: "etiket", metin: "GEÇİCİ FİŞ" });
    out.push({ tur: "bilgi", metin: "Geçici no " + b.gecici + " · Kod " + (b.kod || "–") });
    out.push({ tur: "not", metin: "Sıra no bağlantı gelince verilecek" });
  } else {
    out.push({ tur: "bilgi", metin: "Sıra " + (b.siraNo || "–") + " · Kod " + (b.kod || "–") });
  }
  if (b.plaka) {
    out.push({ tur: "plaka", metin: b.plaka });
  }
  if (b.ad) {
    out.push({ tur: "ad", metin: b.ad });
  }
  if (b.koy) {
    out.push({ tur: "bilgi", metin: "Köy: " + b.koy });
  }
  if (b.zaman) {
    out.push({ tur: "bilgi", metin: "Giriş: " + fisZamani(b.zaman) });
  }
  out.push({ tur: "etiket", metin: "BRÜT AĞIRLIK" });
  out.push({ tur: "no", metin: kgMetni(b.brutKg) });
  const kaynak = kaynakMetni(b.tartimKaynak);
  if (kaynak) {
    out.push({ tur: "not", metin: "Tartım: " + kaynak });
  }
  if (b.tahminiDara !== null && b.tahminiDara !== undefined && Number(b.tahminiDara) > 0) {
    out.push({ tur: "not", metin: "Önceki dara: " + kgMetni(b.tahminiDara) + " (tahmini net ~" + kgMetni(b.kg) + ")" });
  }
  out.push({ tur: "uyari", metin: "DARA BEKLENİYOR · Boşaltım sonrası çıkışta tartım yaptırınız." });
  if (b.link) {
    out.push({ tur: "qr", metin: b.link });
    out.push({ tur: "not", metin: "Sıranı takip için kamerayla okut" });
  }
  if (b.kisaAd) {
    out.push({ tur: "not", metin: "Yağhane: " + b.kisaAd + " · Kod " + (b.kod || "–") });
  }
  return out;
}

/** 58 mm Kantar Giriş Fişini #fis-alan içine kurar ve yazdırma penceresini açar. */
export function kantarGirisFisiYazdir(b) {
  const alan = document.getElementById("fis-alan");
  if (!alan) {
    return false;
  }
  alan.textContent = "";
  for (const s of kantarGirisFisSatirlari(b)) {
    if (s.tur === "qr") {
      alan.append(qrTuvali(s.metin));
      continue;
    }
    const p = document.createElement("p");
    p.className = fisSatirSinifi(s);
    p.textContent = s.metin;
    alan.append(p);
  }
  fisSayfasiKur(alan);
  window.print();
  return true;
}

/**
 * 58 mm Kantar Çıkış / Kesin Tartım Fişi (2. Tartım — Dara sonrası Net kesinleşince).
 * b: { fabrika, kisaAd, siraNo, kod, plaka, ad, koy, girisZaman, cikisZaman, brutKg, araKg, daraKg, kg, kap, kasa, tartimKaynak }
 * Telefon numarası asla basılmaz.
 */
export function kantarCikisFisSatirlari(b) {
  const out = [{ tur: "fabrika", metin: b.fabrika || "Yağhane" }];
  out.push({ tur: "etiket", metin: "KANTAR FİŞİ · KESİN TARTIM" });
  out.push({ tur: "bilgi", metin: "Fiş no " + (b.siraNo || "–") + " · Kod " + (b.kod || "–") });
  if (b.plaka) {
    out.push({ tur: "plaka", metin: b.plaka });
  }
  if (b.ad) {
    out.push({ tur: "ad", metin: b.ad });
  }
  if (b.koy) {
    out.push({ tur: "bilgi", metin: "Köy: " + b.koy });
  }
  if (b.girisZaman) {
    out.push({ tur: "bilgi", metin: "Giriş: " + fisZamani(b.girisZaman) });
  }
  if (b.cikisZaman) {
    out.push({ tur: "bilgi", metin: "Çıkış: " + fisZamani(b.cikisZaman) });
  }
  out.push({ tur: "satir", metin: "Brüt: " + kgMetni(b.brutKg) });
  if (b.araKg !== null && b.araKg !== undefined) {
    out.push({ tur: "satir", metin: "Ara tartım: " + kgMetni(b.araKg) });
  }
  out.push({ tur: "satir", metin: "Dara: " + kgMetni(b.daraKg) });
  out.push({ tur: "etiket", metin: "NET ZEYTİN" });
  out.push({ tur: "no", metin: kgMetni(b.kg) });
  if (b.kap && b.kap !== "dokme" && Number(b.kasa) > 0) {
    out.push({ tur: "bilgi", metin: b.kasa + (b.kap === "cuval" ? " çuval" : b.kap === "box" ? " box" : " kasa") });
  }
  const kaynak = kaynakMetni(b.tartimKaynak);
  if (kaynak) {
    out.push({ tur: "not", metin: "Tartım: " + kaynak });
  }
  out.push({ tur: "not", metin: "Yağhane: " + (b.kisaAd || "–") + " · Bereketli olsun" });
  return out;
}

/** 58 mm Kantar Çıkış (Kesin Tartım) Fişini #fis-alan içine kurar ve yazdırma penceresini açar. */
export function kantarCikisFisiYazdir(b) {
  const alan = document.getElementById("fis-alan");
  if (!alan) {
    return false;
  }
  alan.textContent = "";
  for (const s of kantarCikisFisSatirlari(b)) {
    const p = document.createElement("p");
    p.className = fisSatirSinifi(s);
    p.textContent = s.metin;
    alan.append(p);
  }
  fisSayfasiKur(alan);
  window.print();
  return true;
}

// ---------------------------------------------------------------- gün sonu fişi (T4a)

/** İşaretli tutar: −5000 → "−50 TL", 2000 → "+20 TL", 0 → "0 TL". */
export function farkYaz(kurus) {
  const n = Math.round(Number(kurus) || 0);
  if (n === 0) {
    return "0 TL";
  }
  return (n > 0 ? "+" : "−") + tlYaz(Math.abs(n));
}

/**
 * Gün sonu fişinin satırları (saf; 58 mm). b: { fabrika, gunYazi, zaman, kullanici, devirYazi, devir, nakitGiris,
 * nakitCikis, beklenen, sayilan, kart, havale, fark, not, girisler: {nakit, kart, havale}, kategoriler: [{ad, kurus}],
 * surum }. Tutarlar yalnız bu bilgisayarda çözülmüş kayıtlardan gelir; fiş sunucuya bir şey göndermez.
 */
export function gunSonuFisSatirlari(b) {
  const out = [{ tur: "fabrika", metin: b.fabrika }];
  out.push({ tur: "etiket", metin: "GÜN SONU" });
  out.push({ tur: "bilgi", metin: b.gunYazi + (b.surum > 1 ? " · düzeltme " + b.surum : "") });
  out.push({ tur: "satir", metin: b.devirYazi + ": " + tlYaz(b.devir) });
  out.push({ tur: "satir", metin: "+ Nakit giriş: " + tlYaz(b.nakitGiris) });
  out.push({ tur: "satir", metin: "− Nakit çıkış: " + tlYaz(b.nakitCikis) });
  out.push({ tur: "satir", metin: "Kasada olması gereken: " + tlYaz(b.beklenen) });
  out.push({ tur: "satir", metin: "Sayılan nakit: " + tlYaz(b.sayilan) });
  out.push({ tur: "etiket", metin: "NAKİT FARKI" });
  out.push({ tur: "no", metin: farkYaz(b.fark) });
  if (b.not) {
    out.push({ tur: "not", metin: "Not: " + b.not });
  }
  out.push({ tur: "satir", metin: "Kart (POS): " + tlYaz(b.kart) + " · Havale: " + tlYaz(b.havale) });
  const g = b.girisler || {};
  out.push({ tur: "not", metin: "Giren: nakit " + tutarYaz(g.nakit || 0) + " · kart " + tutarYaz(g.kart || 0) + " · havale " + tutarYaz(g.havale || 0) });
  for (const k of b.kategoriler || []) {
    out.push({ tur: "not", metin: "Çıkan · " + k.ad + ": " + tutarYaz(k.kurus) });
  }
  out.push({ tur: "bilgi", metin: fisZamani(b.zaman) + (b.kullanici ? " · " + b.kullanici : "") });
  return out;
}

/** Gün sonu fişini (58 mm) #fis-alan içine kurar ve yazdırma penceresini açar. */
export function gunSonuFisiYazdir(b) {
  const alan = document.getElementById("fis-alan");
  if (!alan) {
    return false;
  }
  alan.textContent = "";
  for (const s of gunSonuFisSatirlari(b)) {
    const p = document.createElement("p");
    p.className = fisSatirSinifi(s);
    p.textContent = s.metin;
    alan.append(p);
  }
  fisSayfasiKur(alan);
  window.print();
  return true;
}

/** A4 gün sonu: hesap tablosu (ad, tutar) ve not; #fis-alan "a4" kipinde (panel.css). */
export function a4GunSonuYazdir(b) {
  const alan = document.getElementById("fis-alan");
  if (!alan) {
    return false;
  }
  alan.textContent = "";
  alan.classList.remove("rapor-a4");
  alan.classList.add("a4");
  const yeni = (etiket, metin, sinif) => {
    const e = document.createElement(etiket);
    if (sinif) {
      e.className = sinif;
    }
    e.textContent = metin;
    return e;
  };
  alan.append(yeni("h1", b.fabrika), yeni("h2", "Gün sonu kapanışı · " + b.gunYazi));
  const tablo = document.createElement("table");
  tablo.className = "a4-gunsonu-tablo";
  const tbody = document.createElement("tbody");
  const satirlar = [
    [b.devirYazi, tlYaz(b.devir)],
    ["+ Nakit giriş", tlYaz(b.nakitGiris)],
    ["− Nakit çıkış", tlYaz(b.nakitCikis)],
    ["Kasada olması gereken", tlYaz(b.beklenen)],
    ["Sayılan nakit", tlYaz(b.sayilan)],
    ["Nakit farkı", farkYaz(b.fark)],
    ["Kart (POS gün sonu fişi)", tlYaz(b.kart)],
    ["Havale (banka)", tlYaz(b.havale)],
  ];
  for (const k of b.kategoriler || []) {
    satirlar.push(["Çıkan · " + k.ad, tlYaz(k.kurus)]);
  }
  for (const [ad, deger] of satirlar) {
    const tr = document.createElement("tr");
    tr.append(yeni("td", ad), yeni("td", deger, "tutar"));
    tbody.append(tr);
  }
  tablo.append(tbody);
  alan.append(tablo);
  if (b.not) {
    alan.append(yeni("p", "Not: " + b.not));
  }
  const imza = document.createElement("div");
  imza.className = "a4-imza";
  const hazirlayan = document.createElement("div");
  hazirlayan.className = "a4-imza-kutu";
  hazirlayan.append(yeni("span", "Hazırlayan"), yeni("span", b.kullanici || "—", "a4-imza-alt"), yeni("div", "", "a4-imza-cizgi"));
  const onaylayan = document.createElement("div");
  onaylayan.className = "a4-imza-kutu";
  onaylayan.append(yeni("span", "Teslim alan / Onay"), yeni("span", "Ad soyad", "a4-imza-alt"), yeni("div", "", "a4-imza-cizgi"));
  imza.append(hazirlayan, onaylayan);
  alan.append(imza);
  alan.append(yeni("p", fisZamani(b.zaman) + (b.kullanici ? " · " + b.kullanici : "") + " · Tutarlar fabrika anahtarıyla şifreli tutulur."));
  baskiSayfasi("@media print { @page { size: A4; margin: 15mm; } }");
  window.addEventListener("afterprint", () => alan.classList.remove("a4"), { once: true });
  window.print();
  return true;
}

function a4IkiliTablo(yeni, satirlar) {
  const tablo = document.createElement("table");
  const tbody = document.createElement("tbody");
  for (const [ad, deger] of satirlar) {
    const tr = document.createElement("tr");
    tr.append(yeni("td", ad), yeni("td", deger));
    tbody.append(tr);
  }
  tablo.append(tbody);
  return tablo;
}

/**
 * T9 A4 dönem / gün sonu raporu: #fis-alan "a4 rapor-a4" kipine girer, dinamik @page A4 kuralı kurulur (adoptedStyleSheets),
 * yazdırma sonrası kip kaldırılır. b: raporHesap.a4RaporVerisi() çıktısı.
 */
export function a4RaporYazdir(b) {
  const alan = document.getElementById("fis-alan");
  if (!alan || !b) {
    return false;
  }
  alan.textContent = "";
  alan.classList.add("a4", "rapor-a4");
  const yeni = (etiket, metin) => {
    const e = document.createElement(etiket);
    e.textContent = metin;
    return e;
  };
  alan.append(yeni("h1", b.fabrika || "Yağhane"));
  alan.append(yeni("h2", b.baslik || "Dönem raporu"));
  const meta = [];
  if (b.gunBaslangic) {
    meta.push("Gün başlangıcı " + b.gunBaslangic);
  }
  if (b.zaman) {
    meta.push(fisZamani(b.zaman));
  }
  if (b.kullanici) {
    meta.push(b.kullanici);
  }
  if (meta.length > 0) {
    alan.append(yeni("p", meta.join(" · ")));
  }
  if (b.ozetSatirlari && b.ozetSatirlari.length > 0) {
    alan.append(yeni("h3", "İşletme özeti"), a4IkiliTablo(yeni, b.ozetSatirlari));
  }
  if (b.paraSatirlari && b.paraSatirlari.length > 0) {
    alan.append(yeni("h3", "Para ve cari özeti"), a4IkiliTablo(yeni, b.paraSatirlari));
  }
  if (b.masrafSatirlari && b.masrafSatirlari.length > 0) {
    alan.append(yeni("h3", "Masraf dağılımı"), a4IkiliTablo(yeni, b.masrafSatirlari));
  }
  if (b.stokSatirlari && b.stokSatirlari.length > 0) {
    alan.append(yeni("h3", "Stok ve pirina"), a4IkiliTablo(yeni, b.stokSatirlari));
  }
  if (b.personelSatirlari && b.personelSatirlari.length > 0) {
    alan.append(yeni("h3", "Personel yevmiye"), a4IkiliTablo(yeni, b.personelSatirlari));
  }
  if (b.gunSatirlari && b.gunSatirlari.length > 0) {
    alan.append(yeni("h3", "Günlük dağılım"));
    const tablo = document.createElement("table");
    const thead = document.createElement("thead");
    const bas = document.createElement("tr");
    for (const ad of b.gunBasliklari || []) {
      bas.append(yeni("th", ad));
    }
    thead.append(bas);
    const tbody = document.createElement("tbody");
    for (const satir of b.gunSatirlari) {
      const tr = document.createElement("tr");
      for (const hucre of satir) {
        tr.append(yeni("td", hucre));
      }
      tbody.append(tr);
    }
    tablo.append(thead, tbody);
    alan.append(tablo);
  }
  alan.append(yeni("p", "Şifreli kayıtlar bu bilgisayarda fabrika anahtarıyla çözüldü; sunucu tutar ve ayrıntıları göremez."));
  baskiSayfasi("@media print { @page { size: A4; margin: 15mm; } }");
  window.addEventListener("afterprint", () => alan.classList.remove("a4", "rapor-a4"), { once: true });
  window.print();
  return true;
}

// ---------------------------------------------------------------- personel QR kartı (YD15, 58 mm ve A4)

/** 58 mm termal personel kartı: QR içeriğinde yalnız "zd-kart:1:<belirtec>" vardır, ad yoktur. */
export function personelKart58Yazdir(b) {
  const alan = document.getElementById("fis-alan");
  if (!alan || !b || !b.belirtec) {
    return false;
  }
  alan.textContent = "";
  alan.classList.remove("a4", "rapor-a4", "etiket");
  alan.classList.add("personel-kart-58");
  for (const s of personelKartSatirlari(b)) {
    if (s.tur === "qr") {
      alan.append(qrTuvali(s.metin));
      continue;
    }
    const p = document.createElement("p");
    p.className = fisSatirSinifi(s);
    p.textContent = s.metin;
    alan.append(p);
  }
  fisSayfasiKur(alan);
  window.addEventListener("afterprint", () => alan.classList.remove("personel-kart-58"), { once: true });
  window.print();
  return true;
}

/** A4 kesilebilir personel kartı (85 × 54 mm çerçeve): QR içeriğinde yalnız "zd-kart:1:<belirtec>" vardır. */
export function personelKartA4Yazdir(b) {
  const alan = document.getElementById("fis-alan");
  if (!alan || !b || !b.belirtec) {
    return false;
  }
  alan.textContent = "";
  alan.classList.remove("rapor-a4", "etiket", "personel-kart-58");
  alan.classList.add("a4");
  const cerceve = document.createElement("div");
  cerceve.className = "personel-kart-a4-cerceve";
  for (const s of personelKartSatirlari(b)) {
    if (s.tur === "qr") {
      const qr = qrTuvali(s.metin);
      qr.className = "personel-kart-qr";
      cerceve.append(qr);
      continue;
    }
    const p = document.createElement("p");
    p.className = fisSatirSinifi(s);
    p.textContent = s.metin;
    cerceve.append(p);
  }
  alan.append(cerceve);
  baskiSayfasi("@media print { @page { size: A4; margin: 15mm; } }");
  window.addEventListener("afterprint", () => alan.classList.remove("a4"), { once: true });
  window.print();
  return true;
}

// ---------------------------------------------------------------- YD16: yağ bidon etiketi (58 mm ve A4 kesilebilir)

/**
 * Tek yağ bidon etiketinin satırları (saf; testler bunu denetler).
 * Müşteri adı, telefon, URL ya da takip belirteci ASLA basılmaz.
 * QR yalnız parti kodunu ("ZD:P-GGAAYY-sira_no") taşır.
 */
export function yagEtiketSatirlari(etiket) {
  if (!etiket || !etiket.partiNo) {
    return [];
  }
  const qr = etiket.qrMetni || "ZD:" + String(etiket.partiNo);
  return [
    { tur: "yag-etiket-fabrika", metin: String(etiket.fabrika || "Yağhane") },
    { tur: "yag-etiket-baslik", metin: etiket.kapTur==="tur" ? etiket.kapAd : "YAĞ ETİKETİ" },
    { tur: "yag-etiket-kap", metin: "Sıra " + String(etiket.siraKapMetni || "") },
    { tur: "yag-etiket-parti", metin: "Parti: " + String(etiket.partiNo) },
    { tur: "qr", metin: qr },
    { tur: "yag-etiket-net", metin: "Net: " + String(etiket.netMetni || "") },
    { tur: "yag-etiket-tarih", metin: "Üretim: " + String(etiket.uretimTarihi || "") },
    { tur: "yag-etiket-tarih", metin: "SKT: " + String(etiket.sktTarihi || "") },
  ];
}

function yagEtiketKartOlustur(etiket, sinif) {
  const kart = document.createElement("div");
  kart.className = sinif;
  for (const s of yagEtiketSatirlari(etiket)) {
    if (s.tur === "qr") {
      const qr = qrTuvali(s.metin);
      qr.className = "yag-etiket-qr";
      qr.setAttribute("aria-label", "Parti QR kodu");
      kart.append(qr);
      continue;
    }
    const p = document.createElement("p");
    p.className = s.tur;
    p.textContent = s.metin;
    kart.append(p);
  }
  return kart;
}

/** 58 mm termal yağ bidon etiketi (tek veya çoklu; her kap ayrı 58 × 60 mm sayfa). */
export function yagEtiketi58Yazdir(etiketler) {
  const liste = Array.isArray(etiketler) ? etiketler : etiketler ? [etiketler] : [];
  const alan = document.getElementById("fis-alan");
  if (!alan || liste.length === 0) {
    return false;
  }
  alan.textContent = "";
  alan.classList.remove("a4", "rapor-a4", "personel-kart-58", "yag-etiket-a4");
  alan.classList.add("etiket", "yag-etiket-58");
  for (const e of liste) {
    alan.append(yagEtiketKartOlustur(e, "yag-etiket-sayfa"));
  }
  baskiSayfasi(ETIKET_SAYFASI);
  window.addEventListener("afterprint", () => alan.classList.remove("etiket", "yag-etiket-58"), { once: true });
  window.print();
  return true;
}

/** A4 kesilebilir yağ bidon etiketleri (çoklu kart ızgarası; müşteri adı yok). */
export function yagEtiketiA4Yazdir(etiketler) {
  const liste = Array.isArray(etiketler) ? etiketler : etiketler ? [etiketler] : [];
  const alan = document.getElementById("fis-alan");
  if (!alan || liste.length === 0) {
    return false;
  }
  alan.textContent = "";
  alan.classList.remove("rapor-a4", "etiket", "personel-kart-58", "yag-etiket-58");
  alan.classList.add("a4", "yag-etiket-a4");
  const izgara = document.createElement("div");
  izgara.className = "yag-etiket-a4-izgara";
  for (const e of liste) {
    izgara.append(yagEtiketKartOlustur(e, "yag-etiket-a4-kart"));
  }
  alan.append(izgara);
  baskiSayfasi("@media print { @page { size: A4; margin: 10mm; } }");
  window.addEventListener("afterprint", () => alan.classList.remove("a4", "yag-etiket-a4"), { once: true });
  window.print();
  return true;
}
