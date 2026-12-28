// YD11 (K3 + K4 + S1) — /kur hoş geldin ve 3 adımlı cihaz kurulum sayfası.
// Davet bağlantısındaki gizli parça (#d=<belirteç>.<gizli>) yalnız bu sayfanın RAM'inde kalır;
// sunucuya, D1'e, günlüğe ya da hata bildirimine HİÇ gönderilmez.
import { parolaYaz } from "./anahtar.js";
import { anahtarPaketiAc, davetParcala, ecdhAnahtarUret, eslesmeKodu, kurAdimMetinleri } from "./eslesme.js";
import { kurKapisi, kullaniciOturumuVarMi } from "./kurKapisi.js";
import { kameraDugmesi, okutmaKutusu } from "./okutma.js";
import { depo } from "./ortak.js";
import { SURUM } from "./surum.js";

const YOKLA_MS = 2000;
const k = {
  zaman: null,
  kamera: null,
  kurulumIstemi: null,
  suruyor: false,
  oturumDenetimi: null,
};

function $(id) {
  return document.getElementById(id);
}

function hataGoster(metin) {
  const kutu = $("kur-hata");
  if (!kutu) {
    return;
  }
  if (!metin) {
    kutu.textContent = "";
    kutu.classList.add("gizli");
    return;
  }
  kutu.textContent = metin;
  kutu.classList.remove("gizli");
}

function adimDurumu(etkin) {
  for (let i = 1; i <= 3; i++) {
    const oge = $("kur-adim-" + i);
    if (!oge) {
      continue;
    }
    oge.classList.toggle("tamam", i < etkin);
    oge.classList.toggle("etkin", i === etkin);
  }
}

function yoklamaDurdur() {
  if (k.zaman) {
    clearTimeout(k.zaman);
    k.zaman = null;
  }
}

async function istek(yol, govde) {
  const res = await fetch(yol, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(govde),
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, body };
}

async function kaliciDepolamaIste() {
  try {
    if (navigator.storage && typeof navigator.storage.persist === "function") {
      return Boolean(await navigator.storage.persist());
    }
  } catch {
    // tarayıcı desteklemiyor
  }
  return null;
}

function yerelAnahtarSakla(kisaAd, sir) {
  const d = depo();
  d.setItem("zs_anahtar_" + kisaAd, parolaYaz(sir));
}

function cihazIsaretiSakla(kisaAd, rol) {
  const d = depo();
  d.setItem("zs_cihaz_kurulu", "1");
  d.setItem("zs_cihaz_kisa_ad", String(kisaAd || ""));
  d.setItem("zs_cihaz_rol", String(rol || ""));
}

/** Adres çubuğundaki #d=<belirteç>.<gizli> parçasını geçmişe bırakmamak için temizler. */
function hashTemizle() {
  try {
    if (window.location.hash) {
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    }
  } catch {
    // geçmiş değiştirilemedi
  }
}

/**
 * YD22 (10): kullanıcı oturumu sorusu. Okutma kartı gizlenir, soru kartı açılır; "Bu cihazı kur" → true,
 * "Vazgeç" → false. Davet bu aşamada harcanmamıştır (/api/kur/esles henüz çağrılmadı).
 */
function oturumSorusu(metin) {
  const kart = $("kur-oturum-soru");
  const metinEl = $("kur-oturum-soru-metin");
  const devam = $("kur-oturum-devam");
  const vazgec = $("kur-oturum-vazgec");
  if (!kart || !metinEl || !devam || !vazgec) {
    return Promise.resolve(true);
  }
  metinEl.textContent = metin;
  $("kur-okut-kart").classList.add("gizli");
  kart.classList.remove("gizli");
  return new Promise((coz) => {
    const bitir = (sonuc) => {
      devam.removeEventListener("click", evet);
      vazgec.removeEventListener("click", hayir);
      kart.classList.add("gizli");
      coz(sonuc);
    };
    const evet = () => bitir(true);
    const hayir = () => bitir(false);
    devam.addEventListener("click", evet);
    vazgec.addEventListener("click", hayir);
    // Güvenli seçenek odakta: yanlışlıkla Enter oturumu kapatmaz.
    vazgec.focus();
  });
}

async function eslesmeyiBaslat(hamMetin) {
  if (k.suruyor) {
    return;
  }
  const parca = davetParcala(hamMetin);
  if (!parca) {
    hataGoster("Davet bağlantısı ya da QR kodu okunamadı. Patronun ekranındaki kodu yeniden okutun.");
    return;
  }
  k.suruyor = true;
  yoklamaDurdur();
  if (k.kamera) {
    k.kamera.kapat();
  }
  hataGoster("");
  const iptalUyari = $("kur-iptal-uyari");
  if (iptalUyari) {
    iptalUyari.classList.add("gizli");
  }
  hashTemizle();
  const oncekiBilgi = $("kur-oturum-bilgi");
  if (oncekiBilgi) {
    oncekiBilgi.classList.add("gizli");
  }
  // YD22 (10): üç yol (yapıştırma, QR, bağlantı) aynı kapıdan geçer; kullanıcı oturumu açıksa esles'ten önce sorulur.
  if (!k.oturumDenetimi) {
    k.oturumDenetimi = kullaniciOturumuVarMi();
  }
  const devam = await kurKapisi({ denetim: k.oturumDenetimi, sor: oturumSorusu });
  if (!devam) {
    k.suruyor = false;
    $("kur-okut-kart").classList.remove("gizli");
    const bilgi = $("kur-oturum-bilgi");
    if (bilgi) {
      bilgi.classList.remove("gizli");
    }
    return;
  }
  // Soru kartı okutma kartını gizlemişti; eşleşme başarısız olursa yapıştırma kutusu görünür kalmalı.
  $("kur-okut-kart").classList.remove("gizli");
  let cift;
  try {
    cift = await ecdhAnahtarUret();
  } catch {
    k.suruyor = false;
    hataGoster("Bu tarayıcı güvenli eşleşmeyi (WebCrypto) desteklemiyor.");
    return;
  }
  let r;
  try {
    r = await istek("/api/kur/esles", {
      belirtec: parca.belirtec,
      cihaz_acik_anahtar: cift.acik,
    });
  } catch {
    k.suruyor = false;
    hataGoster("İnternet bağlantısı yok. Bağlanıp yeniden deneyin.");
    return;
  }
  if (r.status !== 200 || !r.body) {
    k.suruyor = false;
    hataGoster((r.body && r.body.mesaj) || "Davet kabul edilmedi. Patrondan yeni davet isteyin.");
    return;
  }
  const bilgi = r.body;
  const kod = await eslesmeKodu(bilgi.patron_acik_anahtar, cift.acik);
  const metinler = kurAdimMetinleri({ fabrikaAd: bilgi.fabrika_ad, cihazAd: bilgi.cihaz_ad, kod });
  $("kur-okut-kart").classList.add("gizli");
  $("kur-adimlar").classList.remove("gizli");
  $("kur-adim-1-metin").textContent = metinler.adim1;
  $("kur-adim-2-metin").textContent = metinler.adim2;
  $("kur-adim-3-metin").textContent = metinler.adim3;
  const kodKutu = $("kur-kod-kutu");
  kodKutu.textContent = kod;
  kodKutu.classList.remove("gizli");
  adimDurumu(2);

  const yokla = async () => {
    let dRes;
    try {
      dRes = await istek("/api/kur/durum", {
        belirtec: parca.belirtec,
        eslesme_jetonu: bilgi.eslesme_jetonu,
      });
    } catch {
      k.zaman = setTimeout(yokla, YOKLA_MS);
      return;
    }
    if (dRes.status === 410 || dRes.status === 403 || dRes.status === 404) {
      k.suruyor = false;
      $("kur-adimlar").classList.add("gizli");
      $("kur-okut-kart").classList.remove("gizli");
      hataGoster((dRes.body && dRes.body.mesaj) || "Davet iptal edildi ya da süresi doldu. Yeni davet isteyin.");
      return;
    }
    if (dRes.status !== 200 || !dRes.body) {
      k.zaman = setTimeout(yokla, YOKLA_MS);
      return;
    }
    if (dRes.body.durum === "bekliyor") {
      k.zaman = setTimeout(yokla, YOKLA_MS);
      return;
    }
    if (dRes.body.durum !== "onaylandi") {
      k.zaman = setTimeout(yokla, YOKLA_MS);
      return;
    }
    // Patron onayladı: anahtarlı rol ise şifreli fabrika anahtarını çöz ve iziyle doğrula.
    const anahtarli = bilgi.rol === "havuz" ? dRes.body.anahtarli ?? bilgi.anahtarli : bilgi.anahtarli;
    if (anahtarli) {
      if (!dRes.body.sifreli_anahtar || dRes.body.patron_acik_anahtar !== bilgi.patron_acik_anahtar) {
        k.suruyor = false;
        hataGoster("Anahtar doğrulanamadı. Patrondan yeni davet isteyin.");
        return;
      }
      const sir = await anahtarPaketiAc(cift.gizli, bilgi.patron_acik_anahtar, dRes.body.sifreli_anahtar, {
        gizliParca: parca.gizli,
        kisaAd: bilgi.kisa_ad,
        davetId: bilgi.davet_id,
        cihazAcik: cift.acik,
        beklenenIz: dRes.body.anahtar_izi,
      });
      if (!sir) {
        k.suruyor = false;
        hataGoster("Fabrika anahtarı çözülemedi ya da izi uyuşmadı. Yeni davet isteyin.");
        return;
      }
      yerelAnahtarSakla(bilgi.kisa_ad, sir);
    }
    const kalici = await kaliciDepolamaIste();
    let tRes;
    try {
      tRes = await istek("/api/kur/tamamla", {
        belirtec: parca.belirtec,
        eslesme_jetonu: bilgi.eslesme_jetonu,
        kalici_depolama: kalici,
        surum: SURUM,
      });
    } catch {
      k.suruyor = false;
      hataGoster("Kurulum tamamlanamadı (ağ hatası). Yeniden deneyin.");
      return;
    }
    if (tRes.status !== 200 || !tRes.body) {
      k.suruyor = false;
      hataGoster((tRes.body && tRes.body.mesaj) || "Kurulum tamamlanamadı. Patrondan yeni davet isteyin.");
      return;
    }
    // Geçici gizli anahtar ve davet gizli parçası artık kullanılmaz; cihaz işareti kaydedilir.
    cihazIsaretiSakla(bilgi.kisa_ad, bilgi.rol);
    k.suruyor = false;
    adimDurumu(4);
    $("kur-adim-3").classList.add("tamam");
    $("kur-kod-kutu").classList.add("gizli");
    $("kur-ana-ekran-not").classList.remove("gizli");
    $("kur-son-dugmeler").classList.remove("gizli");
    const acLink = $("kur-ac-link");
    if (acLink && tRes.body.hedef) {
      acLink.href = tRes.body.hedef;
    }
    if (k.kurulumIstemi) {
      $("kur-pwa-ekle").classList.remove("gizli");
    }
  };
  k.zaman = setTimeout(yokla, YOKLA_MS);
}

function kurBaslat() {
  window.addEventListener("beforeinstallprompt", (olay) => {
    olay.preventDefault();
    k.kurulumIstemi = olay;
    const dugme = $("kur-pwa-ekle");
    if (dugme && !$("kur-son-dugmeler").classList.contains("gizli")) {
      dugme.classList.remove("gizli");
    }
  });
  const pwaDugme = $("kur-pwa-ekle");
  if (pwaDugme) {
    pwaDugme.addEventListener("click", async () => {
      if (!k.kurulumIstemi) {
        return;
      }
      const istem = k.kurulumIstemi;
      k.kurulumIstemi = null;
      pwaDugme.classList.add("gizli");
      try {
        await istem.prompt();
      } catch {
        // kullanıcı kapattı
      }
    });
  }
  const arama = new URLSearchParams(window.location.search);
  if (arama.get("iptal") === "1") {
    $("kur-iptal-uyari").classList.remove("gizli");
  }
  // YD22 (10): oturum denetimi sayfa açılınca bir kez başlar (davet okutulmadan; davet parçası gönderilmez).
  k.oturumDenetimi = kullaniciOturumuVarMi();
  const kutuYer = $("kur-kutu-yer");
  const kutu = okutmaKutusu({
    etiket: "Davet bağlantısı",
    ipucu: "https://sira.zeytindefteri.tr/kur/#d=…",
    okut: (metin) => eslesmeyiBaslat(metin),
  });
  const tamam = kutu.kutu.querySelector("button[type=submit]");
  if (tamam) {
    tamam.textContent = "Devam et";
  }
  kutuYer.append(kutu.kutu);
  const kamera = kameraDugmesi(
    (metin) => eslesmeyiBaslat(metin),
    (hata) => hataGoster(hata)
  );
  if (kamera) {
    k.kamera = kamera;
    $("kur-kamera-yer").append(kamera.kap);
  }
  if (window.location.hash && davetParcala(window.location.hash)) {
    eslesmeyiBaslat(window.location.hash);
  }
}

if (typeof document !== "undefined") {
  kurBaslat();
}
