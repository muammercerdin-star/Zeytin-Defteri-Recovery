// YD9-C + YD9.1 + YD18 (D5) — Destek merkezi (/destek/).
// Yalnız sistem sahibi: Worker secret DESTEK_ANAHTARI ile girilir (oturum HttpOnly çerezdir: 8 saat / 30 gün).
// Fabrikaların sağlık durumu, açık talepler, talep ayrıntısı (teşhis paketi, son 24 sa hata özeti, cevap yazma,
// durum değiştirme), Cloudflare yaklaşık kota çubuğu + son 7 gün, en sık arıza kodları ve destek oturumu.
// Kişisel veri yok: ad, plaka, telefon, tutar ve kullanıcı adı sunucudan hiç gelmez. Veri yalnız textContent ile yazılır.
import { notTemizle } from "../yaghane/js/hataBildir.js";

const $ = (id) => document.getElementById(id);
const d = { secili: null, seciliTalep: null, durumSuzgec: "hepsi", talepGoc: false };

const KATEGORI_AD = {
  kantar: "Kantar okumuyor",
  internet: "İnternet yok",
  yazici: "Yazıcı basmıyor",
  ekran: "Ekran dondu",
  rakam: "Rakam yanlış görünüyor",
  kota: "Sunucu kotası",
  diger: "Başka bir şey",
};

const DURUM_AD = {
  insan_bekliyor: "İnsan bekliyor",
  otomatik_cevap: "Otomatik çözüm",
  cozuldu: "Çözüldü",
  kapandi: "Kapandı",
};

const SUZGEC_SECENEKLERI = [
  { id: "hepsi", ad: "Tümü" },
  { id: "acik", ad: "Açık" },
  { id: "insan_bekliyor", ad: "İnsan bekliyor" },
  { id: "otomatik_cevap", ad: "Otomatik çözüm" },
  { id: "cozuldu", ad: "Çözüldü" },
  { id: "kapandi", ad: "Kapandı" },
];

function el(etiket, sinif, metin) {
  const e = document.createElement(etiket);
  if (sinif) {
    e.className = sinif;
  }
  if (metin !== undefined && metin !== null) {
    e.textContent = String(metin);
  }
  return e;
}

function dugme(metin, sinif, tik) {
  const b = el("button", sinif, metin);
  b.type = "button";
  b.addEventListener("click", tik);
  return b;
}

async function api(yol, yontem = "GET", govde) {
  const init = { method: yontem, credentials: "same-origin", headers: {} };
  if (govde !== undefined) {
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const r = await fetch(yol, init);
  let body = null;
  try {
    body = await r.json();
  } catch {
    body = null;
  }
  return { status: r.status, body };
}

function mesaj(metin) {
  if ($("mesaj")) {
    $("mesaj").textContent = metin || "";
  }
}

/** "13 Ara 14:20" (Türkiye saati). */
export function zamanYaz(ms) {
  if (!ms) {
    return "–";
  }
  const t = new Date(Number(ms) + 3 * 60 * 60 * 1000);
  const aylar = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
  const saat = String(t.getUTCHours()).padStart(2, "0") + ":" + String(t.getUTCMinutes()).padStart(2, "0");
  return t.getUTCDate() + " " + aylar[t.getUTCMonth()] + " " + saat;
}

/** Yaş metni ("4 dk", "2 sa", "3 gün"). */
export function yasYazi(ms, simdi = Date.now()) {
  if (!ms) {
    return "–";
  }
  const fark = Math.max(0, Number(simdi) - Number(ms));
  const dk = Math.floor(fark / 60000);
  if (dk < 1) {
    return "az önce";
  }
  if (dk < 60) {
    return dk + " dk";
  }
  const sa = Math.floor(dk / 60);
  if (sa < 24) {
    return sa + " sa";
  }
  return Math.floor(sa / 24) + " gün";
}

/** Açık modüllerin kısa listesi ("kantar, kasa"). */
export function modulYazi(m) {
  const acik = Object.keys(m || {}).filter((k) => Number(m[k]) === 1);
  return acik.length ? acik.join(", ") : "–";
}

/** SMS durumu: kapalı / açık · durdu / sağlayıcı hazır değil. */
export function smsYazi(s) {
  if (!s || Number(s.acik) !== 1) {
    return "kapalı";
  }
  const parca = ["açık"];
  if (Number(s.durdu) === 1) {
    parca.push("durdu");
  }
  parca.push(Number(s.saglayici_hazir) === 1 ? "sağlayıcı hazır" : "sağlayıcı hazır değil");
  return parca.join(" · ");
}

/** Ekran sürümleri ("havuzcu zs-38, tv zs-37"). Aynı sayfanın yalnız en son sürümü. */
export function surumYazi(liste) {
  const gorulen = new Map();
  for (const s of liste || []) {
    if (!gorulen.has(s.sayfa)) {
      gorulen.set(s.sayfa, s.surum);
    }
  }
  const parca = [...gorulen.entries()].map(([sayfa, surum]) => sayfa + " " + surum);
  return parca.length ? parca.join(", ") : "–";
}

/** Fabrikanın açık talep ve en kötü durum özeti ("2 · İnsan bekliyor", "1 · Otomatik", "–"). */
export function talepDurumYazi(y) {
  const n = Number(y && y.acik_talep) || 0;
  if (n <= 0) {
    return "–";
  }
  const kotu = y.en_kotu_durum === "insan_bekliyor" ? "▲ İnsan bekliyor" : "■ Otomatik çözüm";
  return n + " · " + kotu;
}

/** Dar ekrandaki fabrika kartının üst sağındaki en kötü durum rozeti (saf). */
export function fabrikaDurumRozeti(y) {
  if (y && y.en_kotu_durum === "insan_bekliyor") {
    return { sinif: "insan_bekliyor", metin: "▲ İnsan bekliyor" };
  }
  if (y && y.en_kotu_durum === "otomatik_cevap") {
    return { sinif: "otomatik_cevap", metin: "■ Otomatik çözüm" };
  }
  const hata = Number(y && y.hata_24s) || 0;
  const smsDurdu = Boolean(y && y.sms && Number(y.sms.durdu) === 1);
  if (hata > 0 || smsDurdu) {
    return { sinif: "uyari", metin: "■ Dikkat" };
  }
  return { sinif: "saglikli", metin: "● Sağlıklı" };
}

const DURUM_ONCELIK = {
  insan_bekliyor: 0,
  otomatik_cevap: 1,
  cozuldu: 2,
  kapandi: 3,
};

/** Talepleri öncelik sırasına dizer: insan_bekliyor her zaman en üstte, ardından en güncel önce. */
export function talepleriSirala(liste) {
  return [...(Array.isArray(liste) ? liste : [])].sort((a, b) => {
    const pa = a && a.durum in DURUM_ONCELIK ? DURUM_ONCELIK[a.durum] : 9;
    const pb = b && b.durum in DURUM_ONCELIK ? DURUM_ONCELIK[b.durum] : 9;
    if (pa !== pb) {
      return pa - pb;
    }
    const za = Number((a && (a.guncelleme || a.olusturma)) || 0);
    const zb = Number((b && (b.guncelleme || b.olusturma)) || 0);
    return zb - za;
  });
}

/** Fabrika tablosunun sütunları (dar ekranda kartın alan adları). Son sütun "Ayrıntı" düğmesidir. */
export const FABRIKA_SUTUNLARI = [
  "Fabrika",
  "Son etkinlik",
  "Bugün sıra",
  "Açık talep",
  "Açık modüller",
  "SMS",
  "Ekran sürümleri",
  "Hata (24 sa)",
  "Destek izni",
  "",
];
/** Hata kayıtları tablosunun sütunları. */
export const HATA_SUTUNLARI = ["Son", "Sayı", "Kod", "Sayfa", "Rol", "Tür", "Mesaj", "Yer", "Uç", "HTTP", "Tarayıcı", "Sürüm"];

const FABRIKA_HUCRE_SINIF = [
  "konsol-fabrika-baslik",
  "konsol-dar",
  "konsol-dar",
  "konsol-orta",
  "konsol-orta",
  "konsol-orta",
  "konsol-genis",
  "konsol-dar",
  "konsol-orta",
];

const HATA_HUCRE_SINIF = [
  "hata-meta konsol-dar",
  "hata-meta konsol-dar",
  "hata-kod konsol-dar",
  "hata-meta konsol-orta",
  "hata-meta konsol-dar",
  "hata-meta konsol-dar",
  "hata-mesaj konsol-genis",
  "hata-meta hata-teknik konsol-orta",
  "hata-meta hata-teknik konsol-orta",
  "hata-meta konsol-dar",
  "hata-meta konsol-dar",
  "hata-meta konsol-dar",
];

function hucre(satir, metin, etiket, sinif) {
  const td = el("td", sinif || null, metin);
  if (etiket) {
    td.dataset.etiket = etiket;
  }
  satir.append(td);
  return td;
}

function baslikSatiri(sutunlar) {
  const bas = el("tr", "baslik-satir");
  for (const b of sutunlar) {
    bas.append(el("th", null, b));
  }
  return bas;
}

/** Satırın hücre metinleri sütunlarla aynı sırada; etiketler sütun adlarından gelir. */
function satirYaz(s, sutunlar, degerler, siniflar = []) {
  degerler.forEach((deger, i) => hucre(s, deger, sutunlar[i], siniflar[i]));
}

/** Geniş ekranda tablonun sayfayı taşırmadan yatay kayması için kaydırma kabı. */
function tabloKabi(tablo) {
  const kutu = el("div", "konsol-tablo-kutu");
  kutu.append(tablo);
  return kutu;
}

function haplariCiz(yaghaneler, ozet) {
  const kap = $("ozet-haplar");
  if (!kap) {
    return;
  }
  kap.textContent = "";
  kap.classList.remove("gizli");
  kap.append(el("span", "konsol-hap", (yaghaneler || []).length + " fabrika"));
  const acik = Number(ozet && ozet.acik) || 0;
  kap.append(el("span", "konsol-hap" + (acik > 0 ? " uyari" : ""), acik + " açık talep"));
  const insan = Number(ozet && ozet.insan_bekliyor) || 0;
  kap.append(el("span", "konsol-hap" + (insan > 0 ? " kritik" : ""), insan + " insan bekliyor"));
}

function kotaCubukSatiri(etiket, deger, sinir, yuzde) {
  const kutu = el("div", "kota-satir");
  const bas = el("div", "kota-satir-bas");
  bas.append(
    el("strong", null, etiket),
    el("span", null, Number(deger || 0).toLocaleString("tr-TR") + " / " + Number(sinir || 0).toLocaleString("tr-TR") + " (yaklaşık %" + yuzde + ")")
  );
  const cubuk = el("progress", "kota-cubuk" + (yuzde >= 90 ? " kritik" : yuzde >= 70 ? " uyari" : ""));
  cubuk.max = 100;
  cubuk.value = Math.min(100, Math.max(0, Number(yuzde) || 0));
  kutu.append(bas, cubuk);
  return kutu;
}

function kotaVeKodlariCiz(kota, kodlar) {
  const bolum = $("kota-bolum");
  const kap = $("kota-icerik");
  if (!bolum || !kap) {
    return;
  }
  bolum.classList.remove("gizli");
  kap.textContent = "";

  if (kota && kota.bugun) {
    kap.append(el("p", "not", "Bugünkü kullanım (UTC " + kota.bugun.gun + ") — yaklaşık değerdir (birden çok Worker örneği yüzünden)."));
    const cubuklar = el("div", "kota-cubuklar");
    cubuklar.append(
      kotaCubukSatiri("Günlük istek", kota.bugun.istek, kota.sinirlar.istek, kota.bugun.yuzde.istek),
      kotaCubukSatiri("D1 satır okuma", kota.bugun.rows_read, kota.sinirlar.rows_read, kota.bugun.yuzde.rows_read),
      kotaCubukSatiri("D1 satır yazma", kota.bugun.rows_written, kota.sinirlar.rows_written, kota.bugun.yuzde.rows_written)
    );
    kap.append(cubuklar);
    if (Array.isArray(kota.son_7_gun) && kota.son_7_gun.length) {
      kap.append(el("h3", null, "Son 7 gün (yaklaşık)"));
      const tablo = el("table", "tablo konsol-tablo konsol-kota-tablo");
      const sut = ["Gün (UTC)", "İstek", "Satır okuma", "Satır yazma"];
      tablo.append(baslikSatiri(sut));
      for (const g of kota.son_7_gun) {
        const tr = el("tr", "konsol-kota-kart");
        satirYaz(
          tr,
          sut,
          [
            g.gun,
            Number(g.istek || 0).toLocaleString("tr-TR"),
            Number(g.rows_read || 0).toLocaleString("tr-TR"),
            Number(g.rows_written || 0).toLocaleString("tr-TR"),
          ],
          ["konsol-kota-gun konsol-dar", "konsol-dar", "konsol-dar", "konsol-dar"]
        );
        tablo.append(tr);
      }
      kap.append(tabloKabi(tablo));
    }
  } else {
    kap.append(el("p", "not", "Kota ölçümü henüz etkin değil (goc-destek-talep.sql uygulanınca yaklaşık kullanım görünür)."));
  }

  kap.append(el("h3", null, "Son 7 günde en sık arıza kodları"));
  if (!Array.isArray(kodlar) || kodlar.length === 0) {
    kap.append(el("p", "not", "Son 7 günde kayıtlı arıza kodu yok."));
    return;
  }
  const liste = el("ul", "konsol-kod-liste");
  for (const k of kodlar) {
    const li = el("li", "konsol-kod-oge");
    li.append(el("span", "konsol-kod-rozet", k.kod), el("span", "konsol-kod-ad", k.ad), el("strong", null, k.sayi + " kez"));
    liste.append(li);
  }
  kap.append(liste);
}

function suzgecCiz() {
  const kap = $("talep-suzgec");
  if (!kap) {
    return;
  }
  kap.textContent = "";
  for (const s of SUZGEC_SECENEKLERI) {
    const b = dugme(s.ad, "kucuk" + (d.durumSuzgec === s.id ? " ana" : ""), () => {
      d.durumSuzgec = s.id;
      suzgecCiz();
      talepleriYukle();
    });
    b.dataset.suzgec = s.id;
    kap.append(b);
  }
}

async function talepleriYukle() {
  const bolum = $("talepler-bolum");
  const kap = $("talepler-liste");
  if (!bolum || !kap) {
    return;
  }
  if (!d.talepGoc) {
    bolum.classList.add("gizli");
    return;
  }
  bolum.classList.remove("gizli");
  suzgecCiz();
  const r = await api("/api/destek/talepler?durum=" + encodeURIComponent(d.durumSuzgec)).catch(() => null);
  if (!r || r.status !== 200) {
    kap.textContent = "";
    kap.append(el("p", "not", (r && r.body && r.body.mesaj) || "Talepler alınamadı."));
    return;
  }
  const liste = talepleriSirala((r.body && r.body.talepler) || []);
  kap.textContent = "";
  if (liste.length === 0) {
    kap.append(el("p", "not", "Bu süzgeçte talep yok."));
    return;
  }
  const wrap = el("div", "konsol-talep-liste");
  for (const t of liste) {
    const satir = el("button", "konsol-talep-satir " + t.durum + (d.seciliTalep === t.id ? " secili" : ""));
    satir.type = "button";
    satir.dataset.talepId = String(t.id);
    const sol = el("div", "konsol-talep-sol");
    const ust = el("strong", null, t.kod + " · " + t.kisa_ad + " · " + (KATEGORI_AD[t.kategori] || t.kategori));
    const alt = el("span", "not", "Kod " + t.ariza_kodu + " · " + yasYazi(t.olusturma) + (t.cevap_metni ? " · cevaplandı" : ""));
    sol.append(ust, alt);
    const rozet = el("span", "konsol-durum-rozet " + t.durum, DURUM_AD[t.durum] || t.durum);
    satir.append(sol, rozet);
    satir.addEventListener("click", () => talepAyrintiYukle(t.id));
    wrap.append(satir);
  }
  kap.append(wrap);
}

async function talepAyrintiYukle(id) {
  d.seciliTalep = id;
  const r = await api("/api/destek/talep/" + id).catch(() => null);
  if (!r || r.status !== 200 || !r.body || !r.body.talep) {
    mesaj((r && r.body && r.body.mesaj) || "Talep ayrıntısı alınamadı.");
    return;
  }
  const t = r.body.talep;
  const y = r.body.yaghane;
  const hatalar24 = r.body.hatalar_24s || [];

  $("ayrinti").classList.remove("gizli");
  $("ayrinti-baslik").textContent = t.kod + " · " + (KATEGORI_AD[t.kategori] || t.kategori);
  const kap = $("ayrinti-icerik");
  kap.textContent = "";

  kap.append(
    el(
      "p",
      "not",
      t.kisa_ad + " · Arıza " + t.ariza_kodu + " · " + (DURUM_AD[t.durum] || t.durum) + " · " + zamanYaz(t.olusturma)
    )
  );
  if (t.not_temiz) {
    const notKutu = el("div", "konsol-kutu");
    notKutu.append(el("strong", null, "Temizlenmiş kâtip notu"), el("p", null, t.not_temiz));
    kap.append(notKutu);
  }

  // Teşhis paketi
  const teshisKutu = el("div", "konsol-kutu");
  teshisKutu.append(el("strong", null, "Teşhis paketi (isim ve tutar yok)"));
  const tp = t.teshis || {};
  const teshisSatir = [
    "Sürüm: " + (tp.surum || "–"),
    "Sayfa: " + (tp.sayfa || "–") + (tp.gorunum ? " (" + tp.gorunum + ")" : ""),
    "Rol: " + (tp.rol || "–"),
    "Bağlantı: " + (tp.baglanti || "–"),
    "Kuyruk: " + Number(tp.kuyruk_sayisi || 0),
    "Tarayıcı: " + (tp.tarayici || "–"),
  ].join(" · ");
  teshisKutu.append(el("p", null, teshisSatir));
  if (Array.isArray(tp.son_hatalar) && tp.son_hatalar.length > 0) {
    const ul = el("ul", "konsol-hata-mini");
    for (const h of tp.son_hatalar) {
      ul.append(el("li", null, (h.kod || "S-101") + " · " + (h.imza || "–")));
    }
    teshisKutu.append(ul);
  }
  kap.append(teshisKutu);

  // Cevap yaz (<= 500 krk, temizlenir)
  const cevapForm = el("form", "konsol-cevap-form");
  const lbl = el("label", null, "Kâtibe cevap yaz (en fazla 500 karakter; telefon/tutar temizlenir)");
  lbl.setAttribute("for", "konsol-cevap-girdi");
  const ta = el("textarea");
  ta.id = "konsol-cevap-girdi";
  ta.rows = 3;
  ta.maxLength = 500;
  ta.value = t.cevap_metni || "";
  const gonder = el("button", "ana", "Cevabı gönder");
  gonder.type = "submit";
  cevapForm.append(lbl, ta, el("div", "dugmeler")).lastChild.append(gonder);
  cevapForm.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const temiz = notTemizle(ta.value, 500);
    if (!temiz) {
      mesaj("Cevap metni boş olamaz.");
      return;
    }
    const g = await api("/api/destek/talep/" + t.id, "PUT", { cevap_metni: temiz }).catch(() => null);
    if (!g || g.status !== 200) {
      mesaj((g && g.body && g.body.mesaj) || "Cevap kaydedilemedi.");
      return;
    }
    mesaj("Cevap kaydedildi; kâtibin panelinde görünecek.");
    await talepAyrintiYukle(t.id);
    await listeYukle(false);
  });
  kap.append(cevapForm);

  // Durum değiştirme + mevcut uzaktan destek araçları
  const dg = el("div", "dugmeler");
  dg.append(
    dugme("Çözüldü", "ana", () => talepDurumDegistir(t.id, "cozuldu")),
    dugme("Kapandı", "", () => talepDurumDegistir(t.id, "kapandi")),
    dugme("Ekranları yenile", "", () => ekranlariYenile(y.id))
  );
  const ac = dugme("Destek oturumu aç", "", () => oturumAc(y.id));
  ac.disabled = Number(y.destek_izni) !== 1;
  dg.append(ac);
  if (y.destek_oturum_bitis) {
    dg.append(dugme("Destek oturumunu kapat", "tehlike", () => oturumKapat(y.id)));
  }
  kap.append(dg);

  // Fabrikanın son 24 saat hata özeti
  kap.append(el("h3", null, "Son 24 saat hata özeti (" + hatalar24.length + ")"));
  if (!hatalar24.length) {
    kap.append(el("p", "not", "Son 24 saatte hata kaydı yok."));
  } else {
    const ul = el("ul", "konsol-hata-mini");
    for (const h of hatalar24.slice(0, 15)) {
      ul.append(
        el(
          "li",
          null,
          zamanYaz(h.son_zaman) + " · " + (h.ariza_kodu || "–") + " · " + h.sayfa + " · " + h.mesaj + " (" + h.sayi + "x)"
        )
      );
    }
    kap.append(ul);
  }
}

async function talepDurumDegistir(id, durum) {
  const r = await api("/api/destek/talep/" + id, "PUT", { durum }).catch(() => null);
  if (!r || r.status !== 200) {
    mesaj((r && r.body && r.body.mesaj) || "Durum güncellenemedi.");
    return;
  }
  mesaj("Talep durumu güncellendi: " + (DURUM_AD[durum] || durum));
  await talepAyrintiYukle(id);
  await listeYukle(false);
}

async function listeYukle(talepleriCek = true) {
  const r = await api("/api/destek/yaghaneler").catch(() => null);
  if (!r) {
    mesaj("İnternet yok.");
    return;
  }
  if (r.status === 401) {
    girisGoster();
    return;
  }
  if (r.status !== 200) {
    mesaj((r.body && r.body.mesaj) || "Liste alınamadı.");
    return;
  }
  $("giris-form").classList.add("gizli");
  $("liste").classList.remove("gizli");
  d.talepGoc = Boolean(r.body.talep_goc);
  const yaghaneler = r.body.yaghaneler || [];
  haplariCiz(yaghaneler, r.body.talep_ozet);
  const kap = $("fabrikalar");
  kap.textContent = "";
  const tablo = el("table", "tablo konsol-tablo konsol-fabrika-tablo");
  tablo.append(baslikSatiri(FABRIKA_SUTUNLARI));
  for (const y of yaghaneler) {
    const s = el("tr", "konsol-fabrika-kart");
    const izin = Number(y.destek_izni) === 1 ? (y.destek_oturum_bitis ? "açık · oturum " + zamanYaz(y.destek_oturum_bitis) + "'e dek" : "açık") : "kapalı";
    satirYaz(s, FABRIKA_SUTUNLARI, [
      y.kisa_ad,
      zamanYaz(y.son_etkinlik),
      y.bugun_sira,
      talepDurumYazi(y),
      modulYazi(y.moduller),
      smsYazi(y.sms),
      surumYazi(y.surumler),
      y.hata_24s,
      izin,
    ], FABRIKA_HUCRE_SINIF);
    const basHucre = s.firstChild;
    if (basHucre) {
      basHucre.textContent = "";
      const rozet = fabrikaDurumRozeti(y);
      basHucre.append(
        el("strong", "konsol-fabrika-ad", y.kisa_ad),
        el("span", "konsol-durum-rozet konsol-kart-rozet " + rozet.sinif, rozet.metin)
      );
    }
    const td = el("td", "eylem");
    td.append(dugme("Ayrıntı", "kucuk", () => ayrintiYukle(y.id)));
    s.append(td);
    tablo.append(s);
  }
  kap.append(tabloKabi(tablo));
  kotaVeKodlariCiz(r.body.kota, r.body.en_sik_kodlar);
  if (talepleriCek) {
    await talepleriYukle();
  }
}

async function ayrintiYukle(id) {
  d.secili = id;
  d.seciliTalep = null;
  const r = await api("/api/destek/yaghane/" + id).catch(() => null);
  if (!r || r.status !== 200) {
    mesaj((r && r.body && r.body.mesaj) || "Ayrıntı alınamadı.");
    return;
  }
  const y = r.body.yaghane;
  $("ayrinti").classList.remove("gizli");
  $("ayrinti-baslik").textContent = "Fabrika: " + y.kisa_ad;
  const kap = $("ayrinti-icerik");
  kap.textContent = "";
  kap.append(el("p", null, "Ekran sürümleri: " + surumYazi(y.surumler) + " · Ekran yenileme: " + zamanYaz(y.yenile_zaman)));
  const dg = el("div", "dugmeler");
  dg.append(dugme("Ekranları yenile", "", () => ekranlariYenile(id)));
  const ac = dugme("Destek oturumu aç", "ana", () => oturumAc(id));
  ac.disabled = Number(y.destek_izni) !== 1;
  dg.append(ac);
  if (y.destek_oturum_bitis) {
    dg.append(dugme("Destek oturumunu kapat", "tehlike", () => oturumKapat(id)));
  }
  kap.append(dg);
  if (Number(y.destek_izni) !== 1) {
    kap.append(el("p", "not", "Patron Ayarlar → \"Uzaktan destek erişimi\"ni açmadıkça destek oturumu açılamaz."));
  } else {
    kap.append(el("p", "not", "Destek oturumu bu tarayıcıdaki fabrika girişinin yerine geçer (2 saat). İsimler \"(gizli)\" görünür."));
  }
  kap.append(el("h3", null, "Hata kayıtları (14 gün)"));
  const hatalar = r.body.hatalar || [];
  if (!hatalar.length) {
    kap.append(el("p", "not", "Kayıt yok."));
    return;
  }
  const tablo = el("table", "tablo konsol-tablo konsol-hata-tablo");
  tablo.append(baslikSatiri(HATA_SUTUNLARI));
  for (const h of hatalar) {
    const s = el("tr", "konsol-hata-kart");
    const kodMetni = h.ariza_kodu || "–";
    satirYaz(s, HATA_SUTUNLARI, [
      zamanYaz(h.son_zaman),
      h.sayi,
      kodMetni,
      h.sayfa + (h.gorunum ? " (" + h.gorunum + ")" : ""),
      h.rol || "–",
      h.tur,
      h.mesaj,
      h.yer || "–",
      h.uc || "–",
      h.http === null || h.http === undefined ? "–" : h.http,
      h.tarayici || "–",
      h.surum || "–",
    ], HATA_HUCRE_SINIF);
    const kodHucre = s.children[2];
    if (kodHucre) {
      kodHucre.textContent = "";
      kodHucre.append(el("span", "konsol-kod-rozet", kodMetni));
    }
    tablo.append(s);
  }
  kap.append(tabloKabi(tablo));
}

async function ekranlariYenile(id) {
  const r = await api("/api/destek/yaghane/" + id + "/yenile", "POST", {}).catch(() => null);
  mesaj(r && r.status === 200 ? "Ekranlar boşta oldukları ilk anda yenilenecek." : "Yenileme isteği gönderilemedi.");
  if (d.seciliTalep) {
    await talepAyrintiYukle(d.seciliTalep);
  } else {
    await ayrintiYukle(id);
  }
}

async function oturumAc(id) {
  const sekme = window.open("about:blank", "_blank");
  const r = await api("/api/destek/yaghane/" + id + "/oturum", "POST", {}).catch(() => null);
  if (!r || r.status !== 201) {
    if (sekme) {
      sekme.close();
    }
    mesaj((r && r.body && r.body.mesaj) || "Destek oturumu açılamadı.");
    return;
  }
  mesaj("Destek oturumu açıldı · bitiş " + zamanYaz(r.body.bitis) + ". Patrona bildirim gitti.");
  if (sekme) {
    sekme.location.href = r.body.panel;
  } else {
    window.location.href = r.body.panel;
  }
  if (d.seciliTalep) {
    await talepAyrintiYukle(d.seciliTalep);
  } else {
    await ayrintiYukle(id);
  }
}

async function oturumKapat(id) {
  const r = await api("/api/destek/yaghane/" + id + "/oturum", "DELETE").catch(() => null);
  mesaj(r && r.status === 200 ? "Destek oturumu kapatıldı." : "Destek oturumu kapatılamadı.");
  if (d.seciliTalep) {
    await talepAyrintiYukle(d.seciliTalep);
  } else {
    await ayrintiYukle(id);
  }
}

function girisGoster() {
  $("liste").classList.add("gizli");
  $("ayrinti").classList.add("gizli");
  if ($("talepler-bolum")) {
    $("talepler-bolum").classList.add("gizli");
  }
  if ($("kota-bolum")) {
    $("kota-bolum").classList.add("gizli");
  }
  if ($("ozet-haplar")) {
    $("ozet-haplar").classList.add("gizli");
  }
  $("giris-form").classList.remove("gizli");
}

async function giris(olay) {
  olay.preventDefault();
  const kutu = $("anahtar");
  const hatirla = Boolean($("hatirla") && $("hatirla").checked);
  const r = await api("/api/destek/giris", "POST", { anahtar: kutu.value, hatirla }).catch(() => null);
  kutu.value = "";
  if (!r) {
    mesaj("İnternet yok.");
    return;
  }
  if (r.status === 404) {
    mesaj("Destek konsolu bu sunucuda kapalı.");
    return;
  }
  if (r.status !== 200) {
    mesaj((r.body && r.body.mesaj) || "Girilemedi.");
    return;
  }
  mesaj("");
  await listeYukle();
}

async function cikis() {
  await api("/api/destek/cikis", "POST", {}).catch(() => null);
  girisGoster();
  mesaj("Çıkış yapıldı.");
}

async function hepsindenCik() {
  if (!window.confirm("Bu cihaz dahil, destek konsoluna girilmiş bütün cihazlardan çıkılsın mı?")) {
    return;
  }
  const r = await api("/api/destek/cikis-hepsi", "POST", {}).catch(() => null);
  if (!r || r.status !== 200) {
    mesaj((r && r.body && r.body.mesaj) || "Çıkış yapılamadı.");
    return;
  }
  girisGoster();
  mesaj("Bütün cihazlardan çıkış yapıldı (" + (Number(r.body.silinen) || 0) + " oturum).");
}

async function basla() {
  $("giris-form").addEventListener("submit", giris);
  $("yenile-liste").addEventListener("click", () => listeYukle(true));
  $("cikis").addEventListener("click", cikis);
  $("cikis-hepsi").addEventListener("click", hepsindenCik);
  const r = await api("/api/destek/durum").catch(() => null);
  if (r && r.status === 404) {
    mesaj("Destek konsolu bu sunucuda kapalı.");
    return;
  }
  if (r && r.status === 200) {
    await listeYukle();
    return;
  }
  girisGoster();
}

if (typeof document !== "undefined") {
  basla();
}
