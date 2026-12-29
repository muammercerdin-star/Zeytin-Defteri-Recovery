// Çiftçi sayfası: yalnız linkteki token ile, yalnız kendi sırası. İsim gösterilmez.
// Sayfa ekrandayken 60 saniyede bir yenilenir; sıkım bitince ya da iptalde durur (bulut kotası korunur).

import { bildirimKur } from "./ciftci-bildirim.js";

const YENILEME_MS = 60000;
const $ = (id) => document.getElementById(id);
let zamanlayici = null;
let bitti = false;
/** YD26: sıkım bitti ama yağ henüz yazılmadı ("yağınız hazır" denmez; TV de "ölçülüyor" yazar). */
let olculuyor = false;

function token() {
  // Hem /s/<token> (uygulama bağlantısı için önekli) hem eski /<token> desteklenir.
  const yol = window.location.pathname.replace(/^\/+|\/+$/g, "").replace(/^s\//, "");
  return /^[A-Za-z0-9_-]{22}$/.test(yol) ? yol : null;
}

function goster(id, acik) {
  $(id).classList.toggle("gizli", !acik);
}

/** YD26: "03:40" → "bugün 03:40"; "yarın 03:40" ve "Perşembe 12:00" olduğu gibi (gün sunucudan gelir). */
function gunluSaat(metin) {
  const m = String(metin || "");
  return /^\d{1,2}:\d{2}$/.test(m) ? "bugün " + m : m;
}

/**
 * YD26: sıkım ücreti ile hak yağı birbirinin yerinedir (para ile ya da yağ ile). İkisi birden kesiliyor gibi yazılmaz.
 */
function karsilikMetni(v, sayi, birim) {
  const para = v.ucret ? sayi(v.ucret) + " TL (" + sayi(v.ucret_kg) + " TL/kg)" : "";
  const yag = v.hak_yag ? sayi(v.hak_yag) + birim + " hak yağı (size " + sayi(v.kalan_yag) + birim + " kalır)" : "";
  if (para && yag && v.teslim) {
    return "";
  }
  if (para && yag) {
    return " Sıkım karşılığı: para ile " + para + " ya da yağ ile " + yag + ".";
  }
  if (yag) {
    return " Hak yağı " + sayi(v.hak_yag) + birim + ", size kalan " + sayi(v.kalan_yag) + birim + ".";
  }
  return para ? " Sıkım ücreti " + para + "." : "";
}

/** YD26: "Ne zaman geleyim?" notu; yalnız sıradayken ve saat verilebiliyorken. */
function gelisNotu(acik) {
  let not = $("gelis-not");
  if (!not) {
    not = document.createElement("p");
    not.id = "gelis-not";
    not.className = "ciftci-ortada not";
    $("saat-kutu").after(not);
  }
  not.textContent = "Zeytininizin başında olmak isterseniz bu saatten 20 dakika önce gelin. Saat değişebilir; yola çıkmadan buraya bir daha bakın.";
  not.classList.toggle("gizli", !acik);
}

function adimlar(durum) {
  const sira = ["teslim", "sirada", "isleniyor", "bitti"];
  const at = durum === "iptal" ? -1 : sira.indexOf(durum);
  for (const li of $("adimlar").children) {
    const i = sira.indexOf(li.dataset.adim);
    if (li.dataset.adim === "bitti") {
      li.textContent = olculuyor ? "Bitti · yağ ölçülüyor" : "Bitti · yağ hazır";
    }
    li.className = "";
    if (i < at || (durum === "bitti" && i === at && !olculuyor)) {
      li.classList.add("tamam");
    } else if (i === at) {
      li.classList.add("simdi");
    }
  }
}

/**
 * YD19 (Ç2): geçici fişin QR'ı: kayıt fabrikada internetsiz alındı, henüz sunucuya ulaşmadı. Sahte numara ya da
 * saat gösterilmez; kayıt ulaşınca aynı sayfa gerçek sıra numarasını gösterir (sayfa kendiliğinden yenilenir).
 */
function cizBekliyor(v) {
  goster("yukleniyor", false);
  goster("yok", false);
  goster("icerik", true);
  $("fabrika").textContent = v.fabrika;
  $("kod").textContent = "Kod " + v.kod;
  $("no").textContent = "–";
  $("teslim").textContent = "";
  goster("sira-kutu", true);
  goster("saat-kutu", false);
  $("baslik").textContent = "Kaydınız alındı";
  $("onunde").textContent = v.mesaj || "Kaydınız alındı, sıra numarası internet gelince verilecek.";
  if (v.guncel) {
    $("guncel").textContent = "Son bakış " + v.guncel;
  }
}

function ciz(v) {
  if (v && v.bekliyor === true) {
    cizBekliyor(v);
    return;
  }
  goster("yukleniyor", false);
  goster("yok", false);
  goster("icerik", true);
  $("fabrika").textContent = v.fabrika;
  $("kod").textContent = "Kod " + v.kod;
  $("no").textContent = v.sira_no;
  const kg = Number(v.brut_kg ?? v.kg).toLocaleString("tr-TR");
  const tartim = kg + (v.brut_kg != null ? " kg brüt · net bekleniyor" : " kg");
  // Kap: kasa, çuval ya da dökme (eski sunucu "kap" göndermez: kasa sayılır).
  let kapYazi = "";
  if (v.kap === "dokme") {
    kapYazi = " · dökme";
  } else if (Number(v.kasa) > 0) {
    kapYazi = " · " + v.kasa + (v.kap === "cuval" ? " çuval" : " kasa");
  }
  $("teslim").textContent = tartim + kapYazi + " · getirildi " + v.gelis;
  olculuyor = v.durum === "bitti" && !v.yag_kg && !v.teslim;
  gelisNotu(v.durum === "sirada" && !v.duraklama && Boolean(v.tahmini));
  goster("sira-kutu", v.durum === "sirada");
  goster("saat-kutu", v.durum === "sirada" || v.durum === "isleniyor");
  if (v.durum === "sirada") {
    $("baslik").textContent = "Zeytininiz sırada";
    $("onunde").textContent = v.onunde === 0 ? "Sıradaki sizsiniz." : "Önünüzde " + v.onunde + " kişi var.";
    $("saat-etiket").textContent = "Zeytininizin sıkılacağı saat";
    $("saat").textContent = gunluSaat(v.tahmini) + " civarı";
  } else if (v.durum === "isleniyor") {
    let baslik = "Zeytininiz şu an işleniyor";
    if (v.yag_akiyor === true) {
      baslik = "Yağınız akıyor";
    } else if (v.asama === "havuzda") {
      baslik = "Zeytininiz havuzda";
    } else if (v.asama === "malaksorde") {
      baslik = "Zeytininiz malaksörde yoğruluyor";
    }
    $("baslik").textContent = baslik;
    $("onunde").textContent = "";
    $("saat-etiket").textContent = "Tahmini bitiş";
    $("saat").textContent = v.biter ? gunluSaat(v.biter) + " civarı" : "";
    if (!v.biter && v.asama) {
      goster("saat-kutu", false);
      $("onunde").textContent = "Bitiş saati, zeytininizin tamamı malaksöre girince burada görünür.";
    }
  } else if (v.durum === "bitti") {
    $("baslik").textContent = v.teslim ? "Yağınız teslim edildi" : olculuyor ? "Sıkım bitti · yağınız ölçülüyor" : "Bitti · yağınız hazır";
    if (v.yag_kg) {
      const birim = v.yag_birimi === "kg" ? " kg" : " litre";
      const sayi = (x) => Number(x).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
      const giris = v.brut_kg != null ? "" : kg + " kg zeytinden ";
      let metin = giris + sayi(v.yag_kg) + birim + " yağ çıktı.";
      if (v.asit !== null && v.asit !== undefined) {
        metin += " Asit " + sayi(v.asit) + ".";
      }
      metin += karsilikMetni(v, sayi, birim);
      if (v.teslim) {
        metin += " Teslim saati " + v.teslim + ".";
      }
      $("onunde").textContent = metin;
    } else {
      // Havuzcu yoğunken yağ litresini sonra yazar; sayfa yazılana kadar yenilenir.
      $("onunde").textContent = "Yağınız ölçülüyor. Yağ litresi birazdan burada görünür; o zaman yağhaneden alabilirsiniz.";
    }
  } else {
    $("baslik").textContent = "Bu sıra iptal edildi";
    $("onunde").textContent = "Bilgi için yağhaneye sor.";
  }
  // Fabrikada arıza/mola: saat verilmez (yanlış saatle yola çıkılmasın).
  if (v.duraklama && (v.durum === "sirada" || v.durum === "isleniyor")) {
    $("saat-etiket").textContent = "Fabrikada kısa ara";
    $("saat").textContent = "Saat, ara bitince güncellenir";
    const once = $("onunde").textContent;
    $("onunde").textContent = (once ? once + " " : "") + "Makineler " + v.duraklama + " itibarıyla kısa bir süre durdu.";
  }
  adimlar(v.durum);
  bildirimKur(token(), v.bildirim, v.durum);
  $("guncel").textContent = "Son güncelleme " + v.guncel + (v.durum === "sirada" || v.durum === "isleniyor" || olculuyor ? " · sayfa kendiliğinden yenilenir" : "");
  bitti = (v.durum === "bitti" && Boolean(v.yag_kg) && (v.brut_kg == null || v.teslim)) || v.durum === "iptal";
}

async function yukle() {
  const t = token();
  if (!t) {
    goster("yukleniyor", false);
    goster("yok", true);
    return;
  }
  let r = null;
  try {
    r = await fetch("/api/sira/" + t, { credentials: "omit", cache: "no-store" });
  } catch {
    $("guncel").textContent = "İnternet yok; bağlantı gelince yenilenecek.";
    return;
  }
  if (r.status === 404) {
    goster("yukleniyor", false);
    goster("icerik", false);
    goster("yok", true);
    bitti = true;
    return;
  }
  if (!r.ok) {
    $("guncel").textContent = "Sunucu şu an cevap vermedi; biraz sonra yenilenecek.";
    return;
  }
  ciz(await r.json());
}

function zamanla() {
  clearInterval(zamanlayici);
  zamanlayici = setInterval(() => {
    if (document.visibilityState === "visible" && !bitti) {
      yukle();
    }
  }, YENILEME_MS);
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && !bitti) {
    yukle();
  }
});
zamanla();
yukle();
