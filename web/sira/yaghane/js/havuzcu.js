import { satirKg } from "./ortak.js";
import { bitirOnayi } from "./ortak.js";
import { asama, gozYeri } from "./gozHesap.js";
import { yeniKap, yeniBilgi } from "./bidon.js";
// Havuzcu ekranı (telefon): yeni müşteri, Başlat, tek dokunuş Bitti, sonradan yağ kg, ↑↓, iptal. İnternet giderse işlemler
// kuyruğa girer, ekranda hemen görünür, bağlantı gelince sırayla gönderilir.
import { adCoz, plakaCoz, yerCoz } from "./anahtar.js";
import { etiketYazdir, fisYazdir, sonucFisiYazdir } from "./fis.js";
import { bidonUyarisi, satirDaraBekliyorMu } from "./kabulHesap.js";
import { eskiHavuzListesiniSil, istasyonKur } from "./istasyon.js";
import { yagciIstasyonKur } from "./yagciIstasyon.js";
import { Kuyruk, YedekKodlar, islemKimligi, yerelGorunum } from "./kuyruk.js";
import { yeniMusteriGovdesi } from "./musteri.js";
import { sayiOku } from "./kantar.js";
import { onundekiler, yerYazisi } from "./okutmaHesap.js";
import { TelefonDefteri, sirraMesaji, smsLinki, whatsappLinki } from "./telefon.js";
import { cihazIptalCevabiMi, cihazKilidiGeriKoy, cihazOturumuUygula, kilitliCihazRoluOku } from "./cihazEkran.js";
import { destekModu, destekOturumunuSonlandir, destekSuresiDolduMu, onbellekDestekTemizle } from "./destekGorunum.js";
import { nobetEkranKur } from "./nobetEkran.js";
import { CIKIS_IPTAL_METNI } from "./anahtarGuvenlik.js";
import { bildirimMetniKodla, kesintiKoduMu } from "./hataKodlari.js";
import { yardimBagla, yardimDugmesiOlustur, yardimVerisi } from "./yardimPanel.js";
import { adKutusuBagla } from "./adKutusu.js";
import { api, cihazAnahtari, cikisYap, depo, dugme, el, kesintiBeklemedeMi, kg, listeliLink, maskeleriTamamla, parolaKaydet, qrAnahtariniAl, saat, sonucOzeti, asitGirdisi, teslimGeriAlinabilir, teslimGeriKalanDk, takiliDakika, geriAlinabilir, geriAlMetni, kasaUyarisi, yagSinirMetni, yagUyarisi, onaylandiMi, duraklamaCiz, tartimYazi, kapSecimiBagla } from "./ortak.js";

const YENILEME_MS = 15000;
const d = depo();
const kuyruk = new Kuyruk(d);
const yedekler = new YedekKodlar(d);
const durum = {
  veri: null,
  cevrimici: navigator.onLine !== false,
  anahtar: null,
  anahtarDurumu: null,
  adlar: new Map(),
  gonderiliyor: false,
  yeniGonderiliyor: false,
  sonIslem: new Map(),
  cikisZamanlayici: null,
  acik: null,
  onay: {},
  personelAnahtar: null,
  nobetEkran: null,
  yagciIstasyon: null,
};

const $ = (id) => document.getElementById(id);

function acilisKapat() {
  if (typeof document === "undefined" || !document.documentElement) {
    return;
  }
  document.documentElement.classList.remove("acilis-bekliyor", "acilis-hata", "acilis-malaksor");
  const yenile = $("acilis-yenile");
  if (yenile) {
    yenile.remove();
  }
}

function mesajGoster(metin, tur = "bilgilendirme", ek = null) {
  const hedef = $("mesajlar");
  if (!hedef) {
    return;
  }
  const kutu = el("div", "mesaj-oge " + tur);
  kutu.setAttribute("role", tur === "hata" || tur === "uyari" ? "alert" : "status");
  kutu.append(el("span", "mesaj-metin", bildirimMetniKodla(metin, ek && ek.kod, tur)));
  const kapat = dugme("✕", "mesaj-kapat", () => kutu.remove());
  kapat.setAttribute("aria-label", "Bildirimi kapat");
  kutu.append(kapat);
  hedef.appendChild(kutu);
  setTimeout(() => kutu.remove(), 12000);
}

function oncekiGun(gun) {
  const ms = Date.parse(gun + "T00:00:00Z") - 86400000;
  return new Date(ms).toISOString().slice(0, 10);
}

function defter() {
  return new TelefonDefteri(d, durum.veri ? durum.veri.gun : "bilinmiyor");
}

async function yukle() {
  let r = null;
  try {
    r = await api("/api/yaghane/gun");
  } catch {
    r = null;
  }
  if (r && r.status === 401) {
    if (cihazIptalCevabiMi(r.status, r.body)) {
      return;
    }
    const kayitliKilitli = kilitliCihazRoluOku(d);
    if (destekModu() || kayitliKilitli) {
      destekOturumunuSonlandir();
      if (kayitliKilitli === "havuz" || kayitliKilitli === "dolum") {
        cihazKilidiGeriKoy(kayitliKilitli, document);
      }
    }
    if (d.getItem("zs_cihaz_kurulu") === "1") {
      durum.cevrimici = false;
      await ciz();
      return;
    }
    window.location.replace("/yaghane/");
    return;
  }
  if (r && r.status === 304) {
    const kayitliKilitli = kilitliCihazRoluOku(d);
    if (r.destekAktif !== true && (kayitliKilitli === "havuz" || kayitliKilitli === "dolum")) {
      destekOturumunuSonlandir();
      cihazKilidiGeriKoy(kayitliKilitli, document);
    }
    return;
  }
  if (r && r.status === 200) {
    if (r.body.destek === true && r.degismedi !== true) {
      cihazOturumuUygula(r.body, "havuzcu", d);
      acilisKapat();
      if (typeof window !== "undefined" && window.location) {
        window.location.replace("/yaghane/ofis.html");
      }
      return;
    }
    const kayitliKilitli = kilitliCihazRoluOku(d);
    if (r.degismedi === true && r.body.destek !== true && (kayitliKilitli === "havuz" || kayitliKilitli === "dolum") && !(r.body.cihaz && r.body.cihaz.rol)) {
      destekOturumunuSonlandir();
      cihazKilidiGeriKoy(kayitliKilitli, document);
      return;
    }
    const cihaz = cihazOturumuUygula(r.body, "havuzcu", d);
    if (cihaz && cihaz.rol !== "havuz" && cihaz.rol !== "dolum") {
      return;
    }
    durum.cevrimici = true;
    durum.veri = r.body;
    yeniKap(durum.veri.ayar?.bidonlar);
    if (!cihaz) {
      yardimVerisi(r.body);
    }
    // YD18.2 güvenlik: destek: true bilgisi localStorage'a yazılmaz.
    if (r.body.destek !== true && (cihaz?.rol !== "havuz" || r.body.havuz_bicim === 1)) {
      d.setItem("zs_son_liste", JSON.stringify(onbellekDestekTemizle(r.body)));
    }
    defter().temizle();
    if (durum.anahtarDurumu === null || durum.anahtarIzi !== r.body.ayar.anahtar_izi) {
      durum.anahtarIzi = r.body.ayar.anahtar_izi;
      const a = await cihazAnahtari(d, r.body.yaghane.kisa_ad, r.body.ayar.anahtar_izi);
      durum.plaka = a.plaka;
      durum.yer = a.yer;
      durum.anahtar = a.anahtar;
      durum.listeHam = a.liste || null;
      durum.personelAnahtar = a.personel || null;
      durum.anahtarDurumu = a.durum;
      anahtarUyarisi();
    }
    yedekTamamla();
    // Maske özelliğinden önce eklenmiş aktif müşterilerin liste maskesini arka planda tamamla.
    durum.maskeDenenen = durum.maskeDenenen || new Set();
    if (cihaz?.rol !== "havuz") {
      maskeleriTamamla(r.body.sira, adOf, durum.listeHam, durum.maskeDenenen).catch(() => {});
    }
    if (durum.nobetEkran) {
      await durum.nobetEkran.verisi(r.body, durum.anahtarDurumu);
    }
  } else {
    durum.cevrimici = false;
    if (destekModu() && destekSuresiDolduMu(Date.now())) {
      destekOturumunuSonlandir();
    }
    const kayitliKilitli = kilitliCihazRoluOku(d);
    if (!destekModu() && (kayitliKilitli === "havuz" || kayitliKilitli === "dolum")) {
      cihazKilidiGeriKoy(kayitliKilitli, document);
    }
    if (r && r.body && kesintiKoduMu(r.body.kod) && r.body.mesaj) {
      mesajGoster(r.body.mesaj, "uyari", { kod: r.body.kod });
    }
    if (!durum.veri) {
      try {
        const sakli = JSON.parse(d.getItem("zs_son_liste") || "null");
        durum.veri = onbellekDestekTemizle(sakli);
        yeniKap(durum.veri?.ayar?.bidonlar);
      } catch {
        durum.veri = null;
      }
    }
    // YD19 (Ç1): çevrimdışı açılışta isimler okunabilsin: saklı listedeki (sunucunun son verdiği) anahtar iziyle
    // bu cihazdaki anahtar doğrulanıp yüklenir. Anahtar başka cihazda değiştiyse "eski" kalır, isim gösterilmez.
    if (durum.veri && durum.anahtarDurumu === null && durum.veri.yaghane && durum.veri.ayar) {
      const a = await cihazAnahtari(d, durum.veri.yaghane.kisa_ad, durum.veri.ayar.anahtar_izi).catch(() => null);
      if (a) {
        durum.anahtarIzi = durum.veri.ayar.anahtar_izi;
        durum.plaka = a.plaka;
        durum.yer = a.yer;
        durum.anahtar = a.anahtar;
        durum.listeHam = a.liste || null;
        durum.personelAnahtar = a.personel || null;
        durum.anahtarDurumu = a.durum;
      }
    }
  }
  await ciz();
  return durum.cevrimici ? durum.veri : null;
}

async function yedekTamamla() {
  if (!durum.veri || durum.veri.cihaz) {
    return;
  }
  const eksik = yedekler.eksik(durum.veri.gun);
  if (eksik < 5) {
    return;
  }
  const r = await api("/api/yaghane/yedek", "POST", { adet: eksik }).catch(() => null);
  if (r && r.status === 201) {
    yedekler.ekle(r.body.yedek);
  }
}

function anahtarUyarisi() {
  const kutu = $("anahtar-uyari");
  const form = $("anahtar-form");
  const metin = $("anahtar-metni");
  if (!kutu || !form || !metin) {
    return;
  }
  kutu.classList.add("gizli");
  form.classList.add("gizli");
  // Havuz cihazı (anahtarli = 0) anahtar almaz; parola uyarısı gösterilmez.
  if (durum.veri && durum.veri.cihaz && !durum.veri.cihaz.anahtarli) {
    return;
  }
  if (durum.anahtarDurumu === "kurulmadi") {
    metin.textContent = "Ofis henüz fabrika anahtarını oluşturmadı. İsimsiz çalışabilirsin; isimler kod olarak görünür.";
    kutu.classList.remove("gizli");
  }
  if (durum.anahtarDurumu === "yok" || durum.anahtarDurumu === "eski") {
    metin.textContent = "Bu telefonda fabrika anahtarı yok: isimler görünmez ve yazılamaz. Ofis panelindeki QR'ı telefonun kamerasıyla okut ya da parolayı yaz.";
    kutu.classList.remove("gizli");
    form.classList.remove("gizli");
  }
}

async function adOf(s) {
  if (durum.veri?.cihaz?.rol === "havuz" && !durum.veri.cihaz.anahtarli) {
    return "";
  }
  if (!s.ad_sifreli || !durum.anahtar) {
    return "";
  }
  if (!durum.adlar.has(s.ad_sifreli)) {
    durum.adlar.set(s.ad_sifreli, await adCoz(durum.anahtar, durum.veri.yaghane.kisa_ad, s.ad_sifreli));
  }
  return durum.adlar.get(s.ad_sifreli) || "";
}

function islem(tur, id, yol, govde, ozet, secenek) {
  const anahtar = tur + ":" + id + ":" + (govde.yon || "");
  const simdi = Date.now();
  const bekleMs = tur === "tasi" ? 400 : 1500;
  if (!(secenek && secenek.zorla) && simdi - (durum.sonIslem.get(anahtar) || 0) < bekleMs) {
    return;
  }
  durum.sonIslem.set(anahtar, simdi);
  govde.op_id = islemKimligi();
  kuyruk.ekle({ tur, id, yol, govde, ozet });
  durum.acik = null;
  ciz(true);
  gonder();
}

async function gonder() {
  if (durum.gonderiliyor || kuyruk.sayi() === 0) {
    return null;
  }
  durum.gonderiliyor = true;
  const sonuc = await kuyruk.gonderHepsi((yol, govde) => api(yol, "POST", govde));
  durum.gonderiliyor = false;
  for (const m of sonuc.mesajlar) {
    mesajGoster(m, "uyari");
  }
  if (sonuc.durdu === "oturum") {
    mesajGoster("Oturum kapanmış. Bekleyen işlemler duruyor; yeniden giriş yap.", "hata", { kod: "C-101" });
  }
  if (sonuc.durdu === "sunucu" && sonuc.kesintiMesaj) {
    mesajGoster(sonuc.kesintiMesaj, "uyari");
  }
  if (sonuc.durdu === "ag") {
    durum.cevrimici = false;
  }
  if (sonuc.gonderilen > 0) {
    for (const s of sonuc.sonuclar) {
      eklendiGuncelle(s);
    }
    if (durum.yagciIstasyon) {
      durum.yagciIstasyon.kuyrukSonucu(sonuc.sonuclar);
    }
    await yukle();
  } else {
    await ciz();
  }
  return sonuc;
}

// ---------------------------------------------------------------- yeni müşteri

function formAc(ac) {
  if (!$("yeni-form")) {
    return;
  }
  $("yeni-form").classList.toggle("gizli", !ac);
  if ($("eklendi")) {
    $("eklendi").classList.add("gizli");
  }
  if ($("y-hata")) {
    $("y-hata").classList.add("gizli");
  }
  if (ac) {
    $("yeni-form").reset();
    if (durum.kapSecim) {
      durum.kapSecim.sifirla();
      yeniKap(durum.veri?.ayar?.bidonlar,true);
    }
    if ($("y-kasa")) {
      $("y-kasa").focus();
    }
  }
}

async function yeniEkle(olay) {
  olay.preventDefault();
  if (durum.yeniGonderiliyor) {
    return;
  }
  const v = durum.veri;
  if (!v) {
    return;
  }
  const gonderDugme = $("yeni-form").querySelector('button[type="submit"]');
  const gonderEskiMetin = gonderDugme ? gonderDugme.textContent : "";
  durum.yeniGonderiliyor = true;
  if (gonderDugme) {
    gonderDugme.disabled = true;
    gonderDugme.textContent = "Kaydediliyor…";
  }
  try {
    const yedek = yedekler.al(v.gun, oncekiGun(v.gun));
    if (!yedek && !durum.cevrimici) {
      $("y-hata").textContent = "İnternet yok ve yedek kod kalmadı. Kodu fişe elle yaz, bağlantı gelince müşteriyi ekle.";
      $("y-hata").classList.remove("gizli");
      return;
    }
    const form = { ad: $("y-ad").value, telefon: $("y-tel").value, kap: durum.kapSecim.kap(), kasa: $("y-kasa").value, kg: $("y-kg").value };
    const opId = islemKimligi();
    const g = await yeniMusteriGovdesi(form, durum.anahtar, v.yaghane.kisa_ad, opId, yedek, durum.listeHam);
    if (g.hata) {
      if (yedek) {
        yedekler.ekle([yedek]);
      }
      $("y-hata").textContent = g.hata;
      $("y-hata").classList.remove("gizli");
      return;
    }
    const kapOzet = yeniBilgi(durum.veri.ayar?.bidonlar,g.govde);
    const uyari = kasaUyarisi(g.govde.kasa, g.govde.kg, g.govde.kap);
    if (uyari && !onaylandiMi(durum.onay, "yeni", g.govde.kap + "|" + g.govde.kasa + "|" + g.govde.kg)) {
      if (yedek) {
        yedekler.ekle([yedek]);
      }
      $("y-hata").textContent = uyari + " Doğruysa yeniden “Sıraya ekle”ye bas.";
      $("y-hata").classList.remove("gizli");
      return;
    }
    kuyruk.ekle({ tur: "yeni", id: null, yol: "/api/yaghane/sira", govde: g.govde, ozet: "Yeni müşteri · " + tartimYazi(g.govde.kap, g.govde.kasa, g.govde.kg, g.govde) });
    durum.sonEklenen = {
      kapOzet,
      opId,
      tel: g.tel,
      kod: yedek ? yedek.kod : null,
      link: yedek ? yedek.link : null,
      siraNo: null,
      ad: String(form.ad || "").trim(),
      kap: g.govde.kap,
      kasa: g.govde.kasa,
      kg: g.govde.kg,
      zaman: Date.now(),
    };
    if (g.tel && yedek) {
      defter().kaydet(yedek.kod, { tel: g.tel, link: yedek.link, siraNo: null, kap: g.govde.kap, kasa: g.govde.kasa, kg: g.govde.kg });
    }
    formAc(false);
    eklendiGoster();
    await ciz(true);
    await gonder();
  } finally {
    durum.yeniGonderiliyor = false;
    if (gonderDugme) {
      gonderDugme.disabled = false;
      gonderDugme.textContent = gonderEskiMetin;
    }
  }
}

function eklendiGuncelle(s) {
  const son = durum.sonEklenen;
  if (!son || s.islem.govde.op_id !== son.opId || s.status !== 201) {
    return;
  }
  son.kod = s.body.kod;
  son.link = s.body.link;
  son.siraNo = s.body.sira_no;
  if (son.tel) {
    defter().kaydet(son.kod, { tel: son.tel, link: son.link, siraNo: son.siraNo, kap: son.kap, kasa: son.kasa, kg: son.kg });
  }
  eklendiGoster();
}

function gonderDugmeleri(kutu, kayit, kod) {
  kutu.textContent = "";
  if (!kayit || !kayit.tel || !kayit.link) {
    return;
  }
  const mesaj = sirraMesaji(durum.veri.yaghane.ad, kayit.siraNo, kod, listeliLink(kayit.link, durum.listeHam), { kap: kayit.kap, kasa: kayit.kasa, kg: kayit.kg });
  const wa = el("a", "dugme ana", "WhatsApp'la gönder");
  wa.href = whatsappLinki(kayit.tel, mesaj);
  wa.target = "_blank";
  wa.rel = "noopener noreferrer";
  const sms = el("a", "dugme", "SMS gönder");
  sms.href = smsLinki(kayit.tel, mesaj);
  kutu.append(wa, sms);
}

function eklendiGoster() {
  const son = durum.sonEklenen;
  if (!son || !$("eklendi")) {
    return;
  }
  $("eklendi").classList.remove("gizli");
  $("eklendi-kod").textContent = son.kod || "····";
  $("eklendi-fis").disabled = !son.kod;
  const baslik = son.siraNo ? "✓ Sıraya eklendi · " + son.siraNo + ". sıra" : "✓ Sıraya alındı · sıra no bağlantı gelince";
  $("eklendi-baslik").textContent = baslik;
  gonderDugmeleri($("eklendi-gonder"), son.tel ? son : null, son.kod);
  if (!son.kod) {
    $("eklendi-gonder").textContent = "Kod bağlantı gelince çıkacak.";
  }
}

// ---------------------------------------------------------------- liste

function satirBilgisi(s, ad) {
  const b = el("div", "bilgi");
  b.append(el("div", "ad", ad || "Kod " + s.kod));
  let alt = tartimYazi(s.kap, s.kasa, s.kg, s);
  if (ad) {
    alt += " · kod " + s.kod;
  }
  if (s.tahmini && s.durum === "sirada") {
    alt += " · ~" + s.tahmini;
  }
  if (s.gecici) {
    alt += " · gönderilmeyi bekliyor";
  } else if (s.bekliyor) {
    alt += " · bekliyor";
  }
  b.append(el("div", "alt", alt));
  return b;
}

/** YD36: önünde bekleyen varken Başlat bir kez sorar (yanlış satıra basılınca sıra atlanmasın); 6 sn'de vazgeçer. */
function baslatDugmesi(s) {
  const b = dugme(durum.veri?.goz ? "Havuza al" : "Başlat", "ana kucuk", () => {
    const onde = onundekiler(yerelGorunum(durum.veri ? durum.veri.sira : [], kuyruk.liste(), Date.now()), s).length;
    if (onde > 0 && b.dataset.emin !== "1") {
      b.dataset.emin = "1";
      b.textContent = "Önünde " + onde + " kişi var · yine de başlat";
      setTimeout(() => {
        if (b.isConnected && b.dataset.emin === "1") {
          delete b.dataset.emin;
          b.textContent = durum.veri?.goz ? "Havuza al" : "Başlat";
        }
      }, 6000);
      return;
    }
    delete b.dataset.emin;
    islem("baslat", s.id, "/api/yaghane/sira/" + s.id + "/baslat", {}, "Başlat · kod " + s.kod);
  });
  return b;
}

/** YD36: kasa açıkken teslim ve geri alması para yazdığı için yalnız ofistedir. */
function teslimBurada() {
  return !(durum.veri && durum.veri.ayar.kasa_acik);
}

function siradaSatiri(s, ad, ilk, son) {
  const satir = el("div", "satir");
  satir.append(el("div", "no", s.sira_no || "–"), satirBilgisi(s, ad));
  const is = el("div", "islemler");
  if (!s.gecici) {
    const yukari = dugme("↑", "kucuk", () => islem("tasi", s.id, "/api/yaghane/sira/" + s.id + "/tasi", { yon: "yukari" }, "↑ " + s.kod));
    yukari.setAttribute("aria-label", "Yukarı taşı");
    yukari.disabled = ilk;
    const asagi = dugme("↓", "kucuk", () => islem("tasi", s.id, "/api/yaghane/sira/" + s.id + "/tasi", { yon: "asagi" }, "↓ " + s.kod));
    asagi.setAttribute("aria-label", "Aşağı taşı");
    asagi.disabled = son;
    const diger = dugme("⋯", "kucuk", () => {
      durum.acik = durum.acik === s.id ? null : s.id;
      ciz(true);
    });
    diger.setAttribute("aria-label", "Diğer işlemler");
    is.append(baslatDugmesi(s), yukari, asagi, diger);
  }
  satir.append(is);
  const kap = el("div");
  kap.append(satir);
  if (durum.acik === s.id) {
    kap.append(digerIslemler(s, ad));
  }
  return kap;
}

/** Fiş: ad yalnız bu cihazda çözüldüyse yazılır; fiş sunucuya bir şey göndermez. Fiş türü "etiket58" ise etiket (YD3). */
function fisBas(bilgi) {
  const v = durum.veri;
  const yazdir = v.ayar.istasyon && v.ayar.istasyon.fis_turu === "etiket58" ? etiketYazdir : fisYazdir;
  const sezonRandiman = v.ayar && v.ayar.kabul ? v.ayar.kabul.sezon_randiman : null;
  const uy = bidonUyarisi({
    netKg: bilgi.kg,
    bidonAdet: bilgi.bidon_adet,
    bidonLt: bilgi.bidon_lt,
    sezonRandiman,
    gercekYagLt: bilgi.yag_kg,
    daraBekliyor: satirDaraBekliyorMu(bilgi),
  });
  yazdir({
    fabrika: v.yaghane.ad,
    kisaAd: v.yaghane.kisa_ad,
    siraNo: bilgi.siraNo,
    kod: bilgi.kod,
    kap: bilgi.kap,
    kasa: bilgi.kasa,
    kg: bilgi.kg,
    brutKg: bilgi.brut_kg,
    daraKg: bilgi.dara_kg,
    zaman: bilgi.zaman,
    ad: bilgi.ad,
    link: listeliLink(bilgi.token ? window.location.origin + "/" + bilgi.token : bilgi.link, durum.listeHam),
    site: window.location.host,
    kapOzet:bilgi.kapOzet || (bilgi.bidon_adet ? bilgi.bidon_adet+" bidon · "+(bilgi.bidon_lt*bilgi.bidon_adet).toLocaleString("tr-TR")+" lt" : ""),
    bidonEksikLt: uy ? uy.eksikLt : 0,
  });
}

function digerIslemler(s, ad) {
  const kutu = el("div", "dugmeler");
  kutu.append(dugme("Fiş yazdır", "", () => fisBas({ siraNo: s.sira_no, kod: s.kod, kap: s.kap, kasa: s.kasa, kg: s.kg, zaman: s.gelis, ad, token: s.token, bidon_adet: s.bidon_adet, bidon_lt: s.bidon_lt, yag_kg: s.yag_kg, brut_kg: s.brut_kg, dara_kg: s.dara_kg })));
  const kayit = defter().al(s.kod);
  if (kayit) {
    const gonderKutu = el("div", "dugmeler");
    gonderDugmeleri(gonderKutu, { ...kayit, siraNo: kayit.siraNo || s.sira_no }, s.kod);
    kutu.append(gonderKutu);
  }
  const iptal = dugme("İptal et", "tehlike", () => {
    if (iptal.dataset.emin === "1") {
      islem("iptal", s.id, "/api/yaghane/sira/" + s.id + "/iptal", { beklenen: s.durum }, "İptal · kod " + s.kod);
      return;
    }
    iptal.dataset.emin = "1";
    iptal.textContent = "Evet, iptal et";
  });
  kutu.append(iptal);
  return kutu;
}

/** Yanlış dokunuşu geri alma (30 dk içinde, çevrimdışı da kuyruğa girer). İki dokunuş ister. */
function geriDugmesi(s) {
  if (s.bekliyor || !geriAlinabilir(s, Date.now())) {
    return null;
  }
  const b = dugme(geriAlMetni(s), "kucuk", () => {
    if (b.dataset.emin === "1") {
      islem("geri", s.id, "/api/yaghane/sira/" + s.id + "/geri", { beklenen: s.durum }, geriAlMetni(s) + " · kod " + s.kod);
      return;
    }
    b.dataset.emin = "1";
    b.textContent = "Evet, geri al";
  });
  return b;
}

function isleniyorKarti(s, ad) {
  const takili = durum.veri && !durum.veri.goz ? takiliDakika(s, durum.veri.ayar.kapasite_kg_saat, Date.now()) : 0;
  const k = el("div", takili ? "kart vurgu takili" : "kart vurgu");
  k.append(el("div", "ad", (s.sira_no || "–") + " · " + (ad || "Kod " + s.kod)));
  const goz = durum.veri?.goz;
  const yer = goz ? [asama(s), gozYeri(s, goz)].filter(Boolean).join(" · ") : yerYazisi(s);
  k.append(el("div", "alt", tartimYazi(s.kap, s.kasa, s.kg, s) + " · başladı " + saat(s.baslama) + (yer ? " · " + yer : "") + (s.tahmini || goz ? " · tahmini bitiş " + (s.tahmini || "–") : "")));
  if (takili) {
    // Unutulan "Bitti" sıradakilerin saatini kaydırır.
    k.append(el("div", "takili-not", "⚠ " + takili + " dk'dır işleniyor. Bittiyse “Bitti”ye bas."));
  }
  // Yoğun saatte tek dokunuş: yağ litresi "Biten" listesinden sonra yazılır.
  k.append(el("div", "dugmeler"));
  k.lastChild.append(
    dugme(goz ? "Sıkımı bitir" : "Bitti", "ana", async () => {
      if (!goz || await bitirOnayi(s, durum.veri.goz, adOf)) {
        islem("bitti", s.id, "/api/yaghane/sira/" + s.id + "/bitti", {}, "Bitti · kod " + s.kod);
      }
    })
  );
  const geri = geriDugmesi(s);
  if (geri) {
    k.lastChild.append(geri);
  }
  return k;
}

function yagBirimi() {
  return durum.veri && durum.veri.ayar.yag_birimi === "kg" ? "kg" : "litre";
}

/** Teslim geri al (30 dk içinde, iki dokunuş, çevrimdışı da kuyruğa girer). */
function teslimGeriDugmesi(s) {
  if (s.bekliyor || !teslimBurada() || !teslimGeriAlinabilir(s, Date.now())) {
    return null;
  }
  const dk = teslimGeriKalanDk(s, Date.now());
  const b = dugme("Teslimi geri al (" + dk + " dk)", "kucuk", () => {
    if (b.dataset.emin === "1") {
      islem("geri", s.id, "/api/yaghane/sira/" + s.id + "/geri", { beklenen: "teslim" }, "Teslim geri alındı · kod " + s.kod);
      return;
    }
    b.dataset.emin = "1";
    b.textContent = "Evet, geri al";
  });
  return b;
}

/** Sıkım fişi (yağ yazılmışsa). Ad yalnız bu telefonda çözüldüyse; telefon, para ve hak yağı yazılmaz. */
function sonucFisBas(s, ad) {
  const v = durum.veri;
  sonucFisiYazdir({
    fabrika: v.yaghane.ad,
    kisaAd: v.yaghane.kisa_ad,
    siraNo: s.sira_no,
    kod: s.kod,
    ad: ad || "",
    kap: s.kap,
    kasa: s.kasa,
    kg: s.kg,
    brutKg: s.brut_kg,
    daraKg: s.dara_kg,
    yag: s.yag_kg,
    birim: v.ayar.yag_birimi,
    asit: s.asit,
    hakYag: null,
    ucretKg: null,
    yalnizYag: true,
    teslim: s.teslim,
    zaman: s.bitis || Date.now(),
  });
}

/** Biten müşterinin yağını (fabrikanın biriminde) ve isteğe bağlı asidi yazma ya da düzeltme formu (çevrimdışı da kuyruğa girer). */
function yagFormu(s) {
  const birimAdi = yagBirimi();
  const form = el("form", "yag-form");
  const giris = el("input");
  giris.id = "yag-" + s.id;
  giris.inputMode = "decimal";
  giris.autocomplete = "off";
  giris.placeholder = "yağ " + birimAdi;
  giris.setAttribute("aria-label", "Çıkan yağ (" + birimAdi + "), kod " + s.kod);
  if (s.yag_kg) {
    giris.value = String(s.yag_kg).replace(".", ",");
  }
  const asitKutu = el("input");
  asitKutu.inputMode = "decimal";
  asitKutu.autocomplete = "off";
  asitKutu.placeholder = "asit (boş olabilir)";
  asitKutu.setAttribute("aria-label", "Asit, kod " + s.kod);
  if (s.asit !== null && s.asit !== undefined) {
    asitKutu.value = String(s.asit).replace(".", ",");
  }
  const hata = el("div", "hata gizli");
  hata.setAttribute("role", "alert");
  const kaydet = el("button", "ana kucuk", "Kaydet");
  kaydet.type = "submit";
  form.append(giris, asitKutu, kaydet, dugme("Vazgeç", "kucuk", () => {
    durum.acik = null;
    ciz(true);
  }), hata);
  form.addEventListener("submit", (olay) => {
    olay.preventDefault();
    const yag = sayiOku(giris.value) ?? NaN;
    if (!Number.isFinite(yag) || yag <= 0 || yag > Number(s.kg)) {
      hata.textContent = yagSinirMetni(birimAdi, s.kg);
      hata.classList.remove("gizli");
      return;
    }
    const asit = asitGirdisi(asitKutu.value);
    if (asit === undefined) {
      hata.textContent = "Asit 0 ile 10 arasında olmalı (örn. 0,2).";
      hata.classList.remove("gizli");
      return;
    }
    const uyari = satirDaraBekliyorMu(s) ? null : yagUyarisi(s.kg, yag);
    if (uyari && !onaylandiMi(durum.onay, "yag-" + s.id, String(yag))) {
      hata.textContent = uyari + " Doğruysa yeniden Kaydet'e bas.";
      hata.classList.remove("gizli");
      return;
    }
    islem("yag", s.id, "/api/yaghane/sira/" + s.id + "/yag", { yag_kg: yag, asit }, "Yağ · kod " + s.kod);
  });
  setTimeout(() => giris.focus(), 0);
  return form;
}

function bitenSatiri(s, ad) {
  const satir = el("div", "satir");
  let alt = "iptal";
  if (s.durum === "bitti") {
    alt = s.yag_kg ? satirKg(s) + " → " + sonucOzeti(s, yagBirimi()) : satirKg(s) + " · yağ yazılmadı";
    if (s.teslim) {
      alt += " · ✓ teslim edildi";
    }
  }
  satir.append(el("div", "no", s.sira_no || "–"), el("div", "bilgi"));
  satir.lastChild.append(el("div", "ad", ad || "Kod " + s.kod), el("div", "alt", alt));
  if (s.gecici) {
    return [satir];
  }
  const is = el("div", "islemler");
  satir.append(is);
  const geri = geriDugmesi(s);
  if (s.durum !== "bitti") {
    if (geri) {
      is.append(geri);
    }
    return [satir];
  }
  const anahtar = "yag-" + s.id;
  if (durum.acik === anahtar) {
    return [satir, yagFormu(s)];
  }
  if (s.yag_kg && !s.teslim && !s.bekliyor && !teslimBurada()) {
    is.append(el("span", "not", "Teslim ofiste"));
  }
  if (s.yag_kg && !s.teslim && !s.bekliyor && teslimBurada()) {
    is.append(dugme("Teslim et", "ana kucuk", () => islem("teslim", s.id, "/api/yaghane/sira/" + s.id + "/teslim", {}, "Teslim · kod " + s.kod)));
  }
  if (!s.teslim) {
    is.append(dugme(s.yag_kg ? "Düzelt" : "Yağ yaz", "kucuk", () => {
      durum.acik = anahtar;
      ciz(true);
    }));
  }
  if (s.yag_kg) {
    is.append(dugme("Fiş", "kucuk", () => sonucFisBas(s, ad)));
  }
  const geriSon = s.teslim ? teslimGeriDugmesi(s) : geri;
  if (geriSon) {
    is.append(geriSon);
  }
  return [satir];
}

async function ciz(zorla = false) {
  const v = durum.veri;
  const bekleyen = kuyruk.sayi();
  const cevrim = $("cevrim");
  if (cevrim) {
    if (durum.cevrimici) {
      cevrim.textContent = bekleyen ? "● Bağlı · " + bekleyen + " işlem gönderiliyor" : "● Bağlı";
      cevrim.className = "cevrim acik";
    } else {
      cevrim.textContent = "● Çevrimdışı, " + bekleyen + " işlem bekliyor";
      cevrim.className = "cevrim kapali";
    }
  }
  if (!v) {
    return;
  }
  if ($("fabrika")) {
    $("fabrika").textContent = v.yaghane.ad;
  }
  if ($("bekleyen")) {
    $("bekleyen").classList.remove("yukleniyor");
    $("bekleyen").textContent = v.ozet.bekleyen + " kişi";
  }
  if ($("bekleyen-kg")) {
    const agirlik = $("bekleyen-kg");
    agirlik.classList.remove("yukleniyor");
    agirlik.textContent = kg(v.ozet.bekleyen_kg);
    agirlik.classList.toggle("uzun", Boolean(v.goz));
  }
  if ($("biter")) {
    $("biter").classList.remove("yukleniyor");
    $("biter").classList.toggle("uzun", String(v.ozet.biter || "").length > 5);
    $("biter").textContent = v.ozet.biter ? "~" + v.ozet.biter : (v.ayar.duraklama ? "ara" : "–");
  }
  const duraklaYer = $("durakla-yer");
  if (duraklaYer) {
    const durakOnayAcik = Boolean(duraklaYer.querySelector('[data-emin="1"]'));
    if (!durakOnayAcik && (durum.sonDuraklama !== v.ayar.duraklama || !duraklaYer.childNodes.length && !v.ayar.duraklama)) {
      durum.sonDuraklama = v.ayar.duraklama;
      duraklamaCiz($("durakla-bant"), duraklaYer, v.ayar.duraklama, yukle, mesajGoster);
    }
  }
  // YD3: istasyon seçici ve Havuz/Dolum ekranı (ayar kapalıyken hiçbir şey eklenmez).
  if (durum.istasyon) {
    durum.istasyon.ciz();
  }
  // YD16: dolum cihazı + kabul açıkken Yağcı istasyonu ekranı.
  if (durum.yagciIstasyon) {
    durum.yagciIstasyon.ciz();
  }
  acilisKapat();
  const isleniyor = $("isleniyor");
  const sirada = $("sirada");
  const biten = $("biten");
  if (!isleniyor || !sirada || !biten) {
    return;
  }
  const odak = document.activeElement;
  const acikOnay = document.querySelector('#isleniyor [data-emin="1"], #sirada [data-emin="1"], #biten [data-emin="1"]');
  const listeOdak = odak && (odak.tagName === "INPUT" || odak.tagName === "SELECT" || odak.tagName === "TEXTAREA") && odak.closest && odak.closest("#isleniyor, #sirada, #biten");
  if (!zorla && (durum.acik !== null || acikOnay || listeOdak)) {
    return;
  }
  const liste = yerelGorunum(v.sira, kuyruk.liste(), Date.now());
  const adlar = await Promise.all(liste.map(adOf));
  isleniyor.textContent = "";
  sirada.textContent = "";
  biten.textContent = "";
  const siradakiler = liste.filter((s) => s.durum === "sirada");
  liste.forEach((s, i) => {
    if (s.durum === "isleniyor") {
      isleniyor.append(isleniyorKarti(s, adlar[i]));
    }
    if (s.durum === "sirada") {
      const at = siradakiler.indexOf(s);
      sirada.append(siradaSatiri(s, adlar[i], at === 0, at === siradakiler.length - 1));
    }
  });
  if (!isleniyor.childNodes.length) {
    isleniyor.append(el("p", "not", "Şu an işlenen yok."));
  }
  if (!siradakiler.length) {
    sirada.append(el("p", "not", "Sırada bekleyen yok."));
  }
  const bitenler = liste.filter((s) => s.durum === "bitti" || s.durum === "iptal").slice(0, 8);
  for (const s of bitenler) {
    biten.append(...bitenSatiri(s, adlar[liste.indexOf(s)]));
  }
  if (!bitenler.length) {
    biten.append(el("p", "not", "Bugün biten yok."));
  }
}

/** Önce bekleyenleri gönderir (gönderildiyse liste zaten yenilenir), yoksa yalnız listeyi yeniler. */
async function tazele() {
  const sonuc = await gonder();
  if (!sonuc || sonuc.gonderilen === 0) {
    await yukle();
  }
}

function cikisOnaySifirla() {
  const b = $("cikis");
  if (!b) {
    return;
  }
  delete b.dataset.emin;
  b.textContent = "Çıkış";
  if (durum.cikisZamanlayici) {
    clearTimeout(durum.cikisZamanlayici);
    durum.cikisZamanlayici = null;
  }
}

function basla() {
  qrAnahtariniAl();
  const kilitli = kilitliCihazRoluOku(d);
  eskiHavuzListesiniSil(d, kilitli);
  if (kilitli === "havuz" || kilitli === "dolum") {
    document.documentElement.classList.add("cihaz-oturumu", "cihaz-rol-" + kilitli);
  }
  durum.istasyon = istasyonKur({
    depo: d,
    veri: () => durum.veri,
    liste: () => (durum.veri ? yerelGorunum(durum.veri.sira, kuyruk.liste(), Date.now()) : []),
    adOf,
    plakaOf: s => plakaCoz(durum.plaka, durum.veri.yaghane.kisa_ad, s.plaka_sifreli),
    yerOf: s => yerCoz(durum.yer, durum.veri.yaghane.kisa_ad, s.yer_sifreli),
    yenile: yukle,
    agYok: () => !durum.cevrimici,
    havuzIsareti: (yol, govde) => api(yol, "POST", govde, { zamanAsimiMs: 10000 }),
    islem,
    yagBirimi,
    mesaj: mesajGoster,
  });
  durum.yagciIstasyon = yagciIstasyonKur({
    veri: () => durum.veri,
    liste: () => (durum.veri ? yerelGorunum(durum.veri.sira, kuyruk.liste(), Date.now()) : []),
    adOf,
    islem,
    kuyrukSayisi: () => kuyruk.sayi(),
    cevrimici: () => durum.cevrimici,
    mesaj: mesajGoster,
  });
  durum.nobetEkran = nobetEkranKur({ durum, yukle, mesajGoster });
  if ($("yeni-ac")) {
    $("yeni-ac").addEventListener("click", () => formAc(true));
  }
  if ($("yeni-vazgec")) {
    $("yeni-vazgec").addEventListener("click", () => formAc(false));
  }
  if ($("yeni-form")) {
    $("yeni-form").addEventListener("submit", yeniEkle);
    durum.kapSecim = kapSecimiBagla($("yeni-form"));
  }
  if ($("y-ad")) {
    adKutusuBagla($("y-ad"));
  }
  if ($("eklendi-fis")) {
    $("eklendi-fis").addEventListener("click", () => {
      const son = durum.sonEklenen;
      if (son && son.kod) {
        fisBas(son);
      }
    });
  }
  if ($("eklendi-kapat") && $("eklendi")) {
    $("eklendi-kapat").addEventListener("click", () => {
      $("eklendi").classList.add("gizli");
      durum.sonEklenen = null;
    });
  }
  if ($("anahtar-form")) {
    $("anahtar-form").addEventListener("submit", async (olay) => {
      olay.preventDefault();
      const v = durum.veri;
      const hata = await parolaKaydet(d, v.yaghane.kisa_ad, v.ayar.anahtar_izi, $("parola").value);
      if (hata) {
        mesajGoster(hata, "hata");
        return;
      }
      durum.anahtarDurumu = null;
      durum.adlar.clear();
      await yukle();
      mesajGoster("Fabrika anahtarı bu telefona kaydedildi.");
    });
  }
  if ($("cikis")) {
    $("cikis").addEventListener("click", () => {
      if (kuyruk.sayi() > 0) {
        mesajGoster("Gönderilmeyi bekleyen işlem var; bağlantı gelince çıkış yap.", "uyari");
        return;
      }
      const b = $("cikis");
      if (b.dataset.emin === "1") {
        cikisOnaySifirla();
        b.disabled = true;
        b.textContent = "Kaydediliyor…";
        cikisYap(d, durum.veri ? durum.veri.yaghane.kisa_ad : "");
        return;
      }
      b.dataset.emin = "1";
      b.textContent = "Emin misin? Çık";
      // YD17 (M5): onay süresi dolunca ne olduğu yazılır.
      durum.cikisZamanlayici = setTimeout(() => {
        cikisOnaySifirla();
        mesajGoster(CIKIS_IPTAL_METNI, "uyari");
      }, 6000);
    });
  }
  document.addEventListener("keydown", (olay) => {
    if (olay.key !== "Escape" || olay.ctrlKey || olay.altKey || olay.metaKey) {
      return;
    }
    if ($("eklendi") && !$("eklendi").classList.contains("gizli")) {
      $("eklendi").classList.add("gizli");
      durum.sonEklenen = null;
      return;
    }
    if (durum.acik !== null) {
      durum.acik = null;
      ciz(true);
      return;
    }
    if ($("yeni-form") && !$("yeni-form").classList.contains("gizli")) {
      formAc(false);
      return;
    }
    if ($("cikis") && $("cikis").dataset.emin === "1") {
      cikisOnaySifirla();
    }
  });
  window.addEventListener("online", tazele);
  window.addEventListener("offline", () => {
    durum.cevrimici = false;
    ciz(true);
  });
  setInterval(() => {
    if (document.visibilityState === "visible" && !kesintiBeklemedeMi()) {
      tazele();
    }
  }, YENILEME_MS);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      tazele();
    }
  });
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/yaghane/sw.js", { scope: "/yaghane/" }).catch(() => null);
  }
  const kilitliRol = kilitliCihazRoluOku(d);
  if (!kilitliRol) {
    yardimBagla({ mesajGoster });
    const cikisBtn = $("cikis");
    if (cikisBtn && cikisBtn.parentElement) {
      cikisBtn.parentElement.append(yardimDugmesiOlustur("havuzcu-dugme"));
    }
  }
  yukle().then(gonder);
}

if (typeof document !== "undefined") {
  basla();
}
