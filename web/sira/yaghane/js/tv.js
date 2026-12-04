// Ekrana yansıt (TV) · bekleme salonu panosu: şimdi işlenen, yağı hazır olanlar, üretim sırası.
// İsimler bu bilgisayarda çözülür ve kısaltılır ("Ayşe D."); sunucuya isim gitmez. Kilo, kasa ve telefon gösterilmez.
// Yağı yeni yazılan çiftçi sesli okunur ("Sıra 23, Ayşe D., yağınız hazır."); ses için bir kez "Sesi aç"a basılır.
import { adCoz, kisalt } from "./anahtar.js";
import { api, cihazAnahtari, depo, el } from "./ortak.js";

const YENILEME_MS = 10000;
const GOSTERILEN = 7;
const ANONS_MS = 9000;
const BOSTA_MS = 8000;
const d = depo();
const durum = { anahtar: null, iz: undefined, sesAcik: false, duyurulan: null, kuyruk: [], konusuyor: false };
const $ = (id) => document.getElementById(id);

/** Yağı hazır (yağ yazılmış, teslim edilmemiş) satırlar; en yeni bitiş önce. */
export function hazirlar(sira) {
  return sira
    .filter((s) => s.durum === "bitti" && s.yag_kg && !s.teslim)
    .sort((a, b) => Number(b.bitis || 0) - Number(a.bitis || 0));
}

/**
 * Yeni duyurulacaklar: önceki görülenlerde olmayan hazır satırlar. İlk yüklemede (onceki null) kimse okunmaz;
 * ekran açılınca geçmiş anonslar sıralanmasın.
 */
export function yeniHazirlar(onceki, simdiki) {
  if (onceki === null) {
    return [];
  }
  return simdiki.filter((s) => !onceki.has(s.id));
}

export function anonsMetni(siraNo, ad) {
  return "Sıra " + siraNo + ", " + ad + ", yağınız hazır.";
}

async function kisaAd(v, s) {
  if (s.ad_sifreli && durum.anahtar) {
    const ad = await adCoz(durum.anahtar, v.yaghane.kisa_ad, s.ad_sifreli).catch(() => "");
    if (ad) {
      return kisalt(ad);
    }
  }
  return "Kod " + s.kod;
}

function saatCiz() {
  const t = new Date();
  $("saat").textContent = t.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  $("tarih").textContent = t.toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric", weekday: "long" });
}

function zil() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) {
      return;
    }
    const ctx = zil.ctx || (zil.ctx = new Ctx());
    const t = ctx.currentTime;
    for (const [i, f] of [[0, 784], [1, 523]]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + i * 0.45);
      g.gain.exponentialRampToValueAtTime(0.3, t + i * 0.45 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.45 + 0.6);
      o.connect(g).connect(ctx.destination);
      o.start(t + i * 0.45);
      o.stop(t + i * 0.45 + 0.65);
    }
  } catch (e) {
    // ses yoksa sessiz geç
  }
}

function konus(metin, bitince) {
  const s = window.speechSynthesis;
  if (!s || typeof SpeechSynthesisUtterance !== "function") {
    bitince();
    return;
  }
  const u = new SpeechSynthesisUtterance(metin);
  u.lang = "tr-TR";
  u.rate = 0.9;
  const tr = s.getVoices().find((v) => /^tr/i.test(v.lang));
  if (tr) {
    u.voice = tr;
  }
  u.onend = bitince;
  u.onerror = bitince;
  s.speak(u);
}

function siradakiAnons() {
  if (durum.konusuyor || durum.kuyruk.length === 0) {
    return;
  }
  durum.konusuyor = true;
  const metin = durum.kuyruk.shift();
  const serit = $("anons");
  serit.textContent = metin;
  serit.classList.remove("gizli");
  const bitti = () => {
    setTimeout(() => {
      serit.classList.add("gizli");
      durum.konusuyor = false;
      siradakiAnons();
    }, ANONS_MS);
  };
  if (durum.sesAcik) {
    zil();
    setTimeout(() => konus(metin, () => konus(metin, bitti)), 1200);
  } else {
    bitti();
  }
}

async function yukle() {
  const r = await api("/api/yaghane/gun").catch(() => null);
  if (r && r.status === 401) {
    window.location.replace("/yaghane/");
    return;
  }
  if (!r || r.status !== 200) {
    $("baglanti").classList.remove("gizli");
    return;
  }
  $("baglanti").classList.add("gizli");
  const v = r.body;
  if (durum.iz !== v.ayar.anahtar_izi) {
    durum.iz = v.ayar.anahtar_izi;
    durum.anahtar = (await cihazAnahtari(d, v.yaghane.kisa_ad, v.ayar.anahtar_izi)).anahtar;
  }
  $("baslik").textContent = v.yaghane.ad;
  document.title = v.yaghane.ad + " · sıra ekranı";

  const isleniyor = v.sira.filter((s) => s.durum === "isleniyor");
  if (v.ayar.duraklama) {
    $("isleniyor").textContent = "Kısa ara";
    $("isleniyor-alt").textContent = "Makineler durdu; saatler ara bitince güncellenir.";
  } else if (isleniyor.length) {
    const adlar = [];
    for (const s of isleniyor) {
      adlar.push(await kisaAd(v, s));
    }
    $("isleniyor").textContent = adlar.join(" · ");
    $("isleniyor-alt").textContent = "Sıra No " + isleniyor.map((s) => s.sira_no).join(", ");
  } else {
    $("isleniyor").textContent = "Şu an işlenen yok";
    $("isleniyor-alt").textContent = "";
  }

  const hazir = hazirlar(v.sira);
  const hazirKutu = $("hazir");
  hazirKutu.textContent = "";
  if (hazir.length === 0) {
    hazirKutu.append(el("p", "tvp-bos", "Şu an teslim bekleyen yağ yok."));
  }
  const adlar = new Map();
  for (const s of hazir) {
    const ad = await kisaAd(v, s);
    adlar.set(s.id, ad);
    const kart = el("div", "tvp-hazir-kart");
    kart.append(el("span", "tvp-no", String(s.sira_no)), el("span", null, ad));
    hazirKutu.append(kart);
  }
  for (const s of yeniHazirlar(durum.duyurulan, hazir)) {
    durum.kuyruk.push(anonsMetni(s.sira_no, adlar.get(s.id)));
  }
  durum.duyurulan = new Set(hazir.map((s) => s.id));
  siradakiAnons();

  const govde = $("liste");
  govde.textContent = "";
  const siradakiler = v.sira.filter((s) => s.durum === "sirada");
  for (const s of siradakiler.slice(0, GOSTERILEN)) {
    const tr = el("tr");
    tr.append(el("td", "tvp-no", String(s.sira_no)), el("td", null, await kisaAd(v, s)), el("td", "tvp-tahmini", s.tahmini ? "~" + s.tahmini : ""));
    govde.append(tr);
  }
  if (siradakiler.length === 0) {
    const tr = el("tr");
    const td = el("td", "tvp-bos", "Sırada bekleyen yok.");
    td.colSpan = 3;
    tr.append(td);
    govde.append(tr);
  } else if (siradakiler.length > GOSTERILEN) {
    const tr = el("tr");
    const td = el("td", "tvp-bos", "+ " + (siradakiler.length - GOSTERILEN) + " kişi daha");
    td.colSpan = 3;
    tr.append(td);
    govde.append(tr);
  }
  $("sayac").textContent = "Sırada bekleyen: " + siradakiler.length + (v.ozet && v.ozet.biter ? " · Sıra biter ~" + v.ozet.biter : "");
}

$("ses").addEventListener("click", () => {
  durum.sesAcik = true;
  zil();
  konus("Ses açık. Yağı hazır olanlar okunacak.", () => {});
  $("ses").textContent = "Ses açık · Test et";
});
$("tam-ekran").addEventListener("click", () => {
  document.documentElement.requestFullscreen?.().catch(() => null);
});
let bosta = null;
document.addEventListener("mousemove", () => {
  document.body.classList.remove("bosta");
  clearTimeout(bosta);
  bosta = setTimeout(() => document.body.classList.add("bosta"), BOSTA_MS);
});
saatCiz();
setInterval(saatCiz, 15000);
setInterval(yukle, YENILEME_MS);
yukle();
