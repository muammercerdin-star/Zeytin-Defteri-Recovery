// YD9-C — Destek konsolu (/destek/). Yalnız sistem sahibi: Worker secret DESTEK_ANAHTARI ile girilir (anahtar bu
// tarayıcıda saklanmaz; oturum HttpOnly çerezdir, 8 saat). Fabrikaların sağlık durumu ve hata kayıtları görünür;
// patronun izin verdiği fabrikaya 2 saatlik destek oturumu açılır ve ofis paneli yeni sekmede açılır.
// Kişisel veri yok: ad, plaka, telefon, tutar ve kullanıcı adı sunucudan hiç gelmez. Veri yalnız textContent ile yazılır.

const $ = (id) => document.getElementById(id);
const d = { secili: null };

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
  $("mesaj").textContent = metin || "";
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

function hucre(satir, metin) {
  satir.append(el("td", null, metin));
}

async function listeYukle() {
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
  const kap = $("fabrikalar");
  kap.textContent = "";
  const tablo = el("table", "tablo");
  const bas = el("tr");
  for (const b of ["Fabrika", "Son etkinlik", "Bugün sıra", "Açık modüller", "SMS", "Ekran sürümleri", "Hata (24 sa)", "Destek izni", ""]) {
    bas.append(el("th", null, b));
  }
  tablo.append(bas);
  for (const y of r.body.yaghaneler || []) {
    const s = el("tr");
    hucre(s, y.kisa_ad);
    hucre(s, zamanYaz(y.son_etkinlik));
    hucre(s, y.bugun_sira);
    hucre(s, modulYazi(y.moduller));
    hucre(s, smsYazi(y.sms));
    hucre(s, surumYazi(y.surumler));
    hucre(s, y.hata_24s);
    hucre(s, Number(y.destek_izni) === 1 ? (y.destek_oturum_bitis ? "açık · oturum " + zamanYaz(y.destek_oturum_bitis) + "'e dek" : "açık") : "kapalı");
    const td = el("td");
    td.append(dugme("Ayrıntı", "kucuk", () => ayrintiYukle(y.id)));
    s.append(td);
    tablo.append(s);
  }
  kap.append(tablo);
}

async function ayrintiYukle(id) {
  d.secili = id;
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
  const tablo = el("table", "tablo");
  const bas = el("tr");
  for (const b of ["Son", "Sayı", "Sayfa", "Rol", "Tür", "Mesaj", "Yer", "Uç", "HTTP", "Tarayıcı", "Sürüm"]) {
    bas.append(el("th", null, b));
  }
  tablo.append(bas);
  for (const h of hatalar) {
    const s = el("tr");
    hucre(s, zamanYaz(h.son_zaman));
    hucre(s, h.sayi);
    hucre(s, h.sayfa + (h.gorunum ? " (" + h.gorunum + ")" : ""));
    hucre(s, h.rol || "–");
    hucre(s, h.tur);
    hucre(s, h.mesaj);
    hucre(s, h.yer || "–");
    hucre(s, h.uc || "–");
    hucre(s, h.http === null || h.http === undefined ? "–" : h.http);
    hucre(s, h.tarayici || "–");
    hucre(s, h.surum || "–");
    tablo.append(s);
  }
  kap.append(tablo);
}

async function ekranlariYenile(id) {
  const r = await api("/api/destek/yaghane/" + id + "/yenile", "POST", {}).catch(() => null);
  mesaj(r && r.status === 200 ? "Ekranlar boşta oldukları ilk anda yenilenecek." : "Yenileme isteği gönderilemedi.");
  await ayrintiYukle(id);
}

async function oturumAc(id) {
  // Sekme tıklama anında açılır (açılır pencere engeline takılmasın); oturum açılamazsa kapatılır.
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
  await ayrintiYukle(id);
}

async function oturumKapat(id) {
  const r = await api("/api/destek/yaghane/" + id + "/oturum", "DELETE").catch(() => null);
  mesaj(r && r.status === 200 ? "Destek oturumu kapatıldı." : "Destek oturumu kapatılamadı.");
  await ayrintiYukle(id);
}

function girisGoster() {
  $("liste").classList.add("gizli");
  $("ayrinti").classList.add("gizli");
  $("giris-form").classList.remove("gizli");
}

async function giris(olay) {
  olay.preventDefault();
  const kutu = $("anahtar");
  const r = await api("/api/destek/giris", "POST", { anahtar: kutu.value }).catch(() => null);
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

async function basla() {
  $("giris-form").addEventListener("submit", giris);
  $("yenile-liste").addEventListener("click", listeYukle);
  $("cikis").addEventListener("click", cikis);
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
