// Çiftçi sayfası: yalnız linkteki token ile, yalnız kendi sırası. İsim gösterilmez.
// Sayfa ekrandayken 60 saniyede bir yenilenir; sıkım bitince ya da iptalde durur (bulut kotası korunur).

import { bildirimKur } from "./ciftci-bildirim.js";

const YENILEME_MS = 60000;
const $ = (id) => document.getElementById(id);
let zamanlayici = null;
let bitti = false;

function token() {
  // Hem /s/<token> (uygulama bağlantısı için önekli) hem eski /<token> desteklenir.
  const yol = window.location.pathname.replace(/^\/+|\/+$/g, "").replace(/^s\//, "");
  return /^[A-Za-z0-9_-]{22}$/.test(yol) ? yol : null;
}

function goster(id, acik) {
  $(id).classList.toggle("gizli", !acik);
}

function adimlar(durum) {
  const sira = ["teslim", "sirada", "isleniyor", "bitti"];
  const at = durum === "iptal" ? -1 : sira.indexOf(durum);
  for (const li of $("adimlar").children) {
    const i = sira.indexOf(li.dataset.adim);
    li.className = "";
    if (i < at || (durum === "bitti" && i === at)) {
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
  const kg = Number(v.kg).toLocaleString("tr-TR");
  // Kap: kasa, çuval ya da dökme (eski sunucu "kap" göndermez: kasa sayılır).
  let kapYazi = "";
  if (v.kap === "dokme") {
    kapYazi = " · dökme";
  } else if (Number(v.kasa) > 0) {
    kapYazi = " · " + v.kasa + (v.kap === "cuval" ? " çuval" : " kasa");
  }
  $("teslim").textContent = kg + " kg" + kapYazi + " · teslim " + v.gelis;
  goster("sira-kutu", v.durum === "sirada");
  goster("saat-kutu", v.durum === "sirada" || v.durum === "isleniyor");
  if (v.durum === "sirada") {
    $("baslik").textContent = "Zeytininiz sırada";
    $("onunde").textContent = v.onunde === 0 ? "Sıradaki sizsiniz." : "Önünüzde " + v.onunde + " kişi var.";
    $("saat-etiket").textContent = "Tahmini işlenme";
    $("saat").textContent = v.tahmini + " civarı";
  } else if (v.durum === "isleniyor") {
    $("baslik").textContent = "Zeytininiz şu an işleniyor";
    $("onunde").textContent = "";
    $("saat-etiket").textContent = "Tahmini bitiş";
    $("saat").textContent = v.biter + " civarı";
  } else if (v.durum === "bitti") {
    $("baslik").textContent = v.teslim ? "Yağınız teslim edildi" : "Bitti · yağınız hazır";
    if (v.yag_kg) {
      const birim = v.yag_birimi === "kg" ? " kg" : " litre";
      const sayi = (x) => Number(x).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
      let metin = kg + " kg zeytinden " + sayi(v.yag_kg) + birim + " yağ çıktı.";
      if (v.hak_yag) {
        metin += " Hak yağı " + sayi(v.hak_yag) + birim + ", size kalan " + sayi(v.kalan_yag) + birim + ".";
      }
      if (v.asit !== null && v.asit !== undefined) {
        metin += " Asit " + sayi(v.asit) + ".";
      }
      if (v.ucret) {
        metin += " Sıkım ücreti " + sayi(v.ucret) + " TL (" + sayi(v.ucret_kg) + " TL/kg).";
      }
      if (v.teslim) {
        metin += " Teslim saati " + v.teslim + ".";
      }
      $("onunde").textContent = metin;
    } else {
      // Havuzcu yoğunken yağ litresini sonra yazar; sayfa yazılana kadar yenilenir.
      $("onunde").textContent = "Yağınızı yağhaneden alabilirsiniz. Yağ litresi birazdan burada görünür.";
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
  $("guncel").textContent = "Son güncelleme " + v.guncel + (v.durum === "sirada" || v.durum === "isleniyor" ? " · sayfa kendiliğinden yenilenir" : "");
  bitti = (v.durum === "bitti" && Boolean(v.yag_kg)) || v.durum === "iptal";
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
