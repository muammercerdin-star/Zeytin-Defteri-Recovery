// Yazdırılabilir sıra fişi (58 mm termal yazıcı, telefonun ya da bilgisayarın tarayıcısından yazdırılır).
// İçerik: fabrika adı, sıra no, kod, QR (çiftçi linki), kasa ve kg, tarih ve saat; elle giriş için kısa adres.
// Çiftçinin adı yalnız bu cihazda çözülmüşse yazılır; fiş sunucuya hiçbir şey göndermez.
import { qrcode } from "./vendor/qrcode.js";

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
  alan.classList.add("olcum");
  const boy = sayfaBoyu(alan.getBoundingClientRect().height);
  alan.classList.remove("olcum");
  // CSP (style-src 'self') <style> etiketine izin vermez; oluşturulan stil sayfası (adoptedStyleSheets) serbesttir.
  // Desteklenmeyen tarayıcıda stil.css'teki sabit 58 × 120 mm sayfa kalır.
  try {
    if (!fisSayfasiKur.sayfa) {
      fisSayfasiKur.sayfa = new CSSStyleSheet();
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, fisSayfasiKur.sayfa];
    }
    fisSayfasiKur.sayfa.replaceSync("@media print { @page { size: 58mm " + boy + "mm; margin: 0; } }");
  } catch (e) {
    // eski tarayıcı: sabit boy
  }
  return boy;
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

/** Fişteki tartım satırı: "80 kasa · 800 kg", "12 çuval · 600 kg", "dökme · 2.400 kg". */
function tartimMetniFis(b) {
  if (b.kap === "dokme") {
    return "dökme · " + kgMetni(b.kg);
  }
  const birim = b.kap === "cuval" ? " çuval" : " kasa";
  if (!(Number(b.kasa) > 0)) {
    return kgMetni(b.kg);
  }
  return b.kasa + birim + " · " + kgMetni(b.kg);
}

/**
 * Fişin satırları (saf; testler bunu denetler).
 * b: {fabrika, kisaAd, siraNo, kod, kap, kasa, kg, zaman, ad, link, site}
 */
export function fisSatirlari(b) {
  const satirlar = [{ tur: "fabrika", metin: b.fabrika }];
  satirlar.push({ tur: "etiket", metin: "SIRA NO" });
  satirlar.push({ tur: "no", metin: b.siraNo ? String(b.siraNo) : "–" });
  if (!b.siraNo) {
    satirlar.push({ tur: "not", metin: "Sıra no bağlantı gelince verilecek" });
  }
  satirlar.push({ tur: "kod", metin: "Kod " + b.kod });
  if (b.ad) {
    satirlar.push({ tur: "ad", metin: b.ad });
  }
  satirlar.push({ tur: "bilgi", metin: tartimMetniFis(b) });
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
    satirlar.push({ tur: "not", metin: "Son 2 hane: telefonun (yoksa " + (b.kap === "cuval" ? "çuval" : "kasa") + " sayın)" });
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

/**
 * Sıkım fişi (yağ yazılınca; fabrikalardaki "Yağ sıkım fişi" gibi): fiş no, tarih, isim (yalnız bu cihazda
 * çözüldüyse), zeytin, çıkan yağ, randıman, asit, hak yağı, KALAN YAĞ ve teslim durumu. Telefon numarası yazılmaz.
 * b: {fabrika, kisaAd, siraNo, kod, ad, kap, kasa, kg, yag, birim, asit, hakYag, ucretKg, teslim, zaman}
 */
export function sonucFisSatirlari(b) {
  const satirlar = [{ tur: "fabrika", metin: b.fabrika }];
  satirlar.push({ tur: "etiket", metin: "YAĞ SIKIM FİŞİ" });
  satirlar.push({ tur: "bilgi", metin: "Fiş no " + (b.siraNo || "–") + " · Kod " + b.kod });
  satirlar.push({ tur: "bilgi", metin: fisZamani(b.zaman) });
  if (b.ad) {
    satirlar.push({ tur: "ad", metin: b.ad });
  }
  let kap = "";
  if (b.kap === "dokme") {
    kap = " (dökme)";
  } else if (Number(b.kasa) > 0) {
    kap = " (" + b.kasa + (b.kap === "cuval" ? " çuval)" : " kasa)");
  }
  satirlar.push({ tur: "satir", metin: "Zeytin: " + kgMetni(b.kg) + kap });
  satirlar.push({ tur: "satir", metin: "Çıkan yağ: " + miktarFis(b.yag, b.birim) });
  const oran = (Number(b.kg) / Number(b.yag)).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let randiman = "Randıman: " + oran;
  if (b.asit !== null && b.asit !== undefined) {
    randiman += " · Asit " + Number(b.asit).toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  satirlar.push({ tur: "satir", metin: randiman });
  if (b.hakYag) {
    satirlar.push({ tur: "satir", metin: "Hak yağı: " + payFis(b.hakYag, b.birim) });
  }
  const kalan = Math.round((Number(b.yag) - Number(b.hakYag || 0)) * 100) / 100;
  satirlar.push({ tur: "no", metin: payFis(kalan, b.birim) });
  satirlar.push({ tur: "not", metin: b.hakYag ? "Size kalan yağ" : "Size teslim edilecek yağ" });
  if (b.ucretKg !== null && b.ucretKg !== undefined && Number(b.ucretKg) > 0) {
    const tl = (n) => Number(n).toLocaleString("tr-TR", { maximumFractionDigits: 2 }) + " TL";
    const ucret = Math.round(Number(b.kg) * Number(b.ucretKg) * 100) / 100;
    satirlar.push({ tur: "satir", metin: "Sıkım ücreti: " + kgMetni(b.kg) + " × " + tl(b.ucretKg) });
    satirlar.push({ tur: "ad", metin: "Ödenecek: " + tl(ucret) });
  }
  satirlar.push({ tur: "etiket", metin: b.teslim ? "TESLİM EDİLDİ" : "TESLİM BEKLİYOR" });
  satirlar.push({ tur: "not", metin: "Yağhane: " + b.kisaAd + " · Bereketli olsun" });
  return satirlar;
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
    p.className = "fis-" + s.tur;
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
    p.className = "fis-" + s.tur;
    p.textContent = s.metin;
    alan.append(p);
  }
  fisSayfasiKur(alan);
  window.print();
  return true;
}
