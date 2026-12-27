import { bitirOnayi } from "./ortak.js";
import { asama, gozYeri } from "./gozHesap.js";
import { yeniKap, yeniBilgi, kapDuzelt } from "./bidon.js";
import { siraGruplari, SIRA_FILTRELERI } from "./panel-menu.js";
// Ofis paneli (geniş ekran): aynı liste, kayıtlar (gün/hafta/ay/sezon), kapasite ve gün başlangıcı, fabrika anahtarı, TV'ye yansıtma.
import { adCoz, iz, kayitSifrele, kisalt, parolaYaz, yeniSir } from "./anahtar.js";
import { teslimGeriSorusu, SEBEP_SECENEKLERI, aramaAnahtari, bitenTeslimOzeti, eskiMusteriOneriOzeti, eskiMusteriOnerileri, sebepNesnesi, tlYaz } from "./cari.js";
import { etiketYazdir, sonucFisiYazdir, fisYazdir, qrTuvali, yagEtiketi58Yazdir, yagEtiketiA4Yazdir } from "./fis.js";
import { islemKimligi } from "./kuyruk.js";
import { BOX_SECIM_HATA, duzeltGovdesi, yeniMusteriBoxHesapla, yeniMusteriGovdesi, yeniSiraSonucMetni } from "./musteri.js";
import { sayiOku } from "./kantar.js";
import { bitenTarihYazilari, bitenleriGrupla, bitisSatirYazisi, bugunDarasizSayisi, darasizMi, darasizNotuSayi } from "./ozet.js";
import { panelBagla, panelCihazKilidiniUygula, panelKantarYeniKurulduMu, panelVerisi } from "./panel.js";
import { raporKur } from "./rapor.js";
import { sahaAgHatasi, sahaBaslat, sahaTazelikCiz } from "./saha.js";
import { TelefonDefteri } from "./telefon.js";
import { smsKayitGonder, smsVerisi, smsYardimi } from "./sms.js";
import { qrcode } from "./vendor/qrcode.js";
import { adGosterimi, destekModu, destekOturumunuSonlandir, destekSuresiDolduMu } from "./destekGorunum.js";
import { bildirimMetniKodla, kesintiKoduMu } from "./hataKodlari.js";
import { adKutusuBagla } from "./adKutusu.js";
import { ONAY_KORUMA_MS, anahtariKaydet, anahtariSil, api, ayarDoldur, ayarTemizle, cihazAnahtari, cikisYap, depo, dugme, el, kesintiBeklemedeMi, kg, listeliLink, maskeleriTamamla, parolaKaydet, qrAnahtariniAl, randiman, saat, yagMiktar, teslimKisaSonuc, sonucOzeti, asitGirdisi, teslimGeriAlinabilir, teslimGeriKalanDk, takiliDakika, geriAlinabilir, geriAlMetni, kasaUyarisi, yagSinirMetni, yagUyarisi, onaylandiMi, aramaEslesir, cizimKilitleri, duraklamaCiz, tartimYazi, kapSecimiBagla } from "./ortak.js";
// YD1: yönetim yetkisi kartı ve kısıt açıkken pasif düğmeler (yalnız görünüm; kural sunucuda).
import { yetkiCiz } from "./yetki.js";
import { destekIzniCiz } from "./destekIzni.js";
// YD3: istasyon akışı ayar kartı, etiket okutma ve "Ödeme bekliyor" (ayar kapalıyken ekran bugünkü gibi).
import { ofisIstasyonBagla } from "./ofisIstasyon.js";
import { istasyonAcikMi, yerYazisi } from "./okutmaHesap.js";
import { kantarBagla, kantarFisEkBilgi, kantarFormOdakla, kantarHataAlani, kantarSeciminiBirak, kantarFormOku, kantarFormSifirla, kantarPlakaHafizaKaydet, kantarPlakasi, kantarSatirBilgisi, kantarSatirDugmesi, kantarSatirFormuAcikMi, kantarSatirFormuGetir, kantarSatirFormuKapat, kantarSatirFormuVarMi, kantarSayfa, kantarSayfaKabi, kantarUreticilerYenilendi, kantarVerisi, kiloOku as kantarKiloOku } from "./kantarPanel.js";
import { yardimBagla, yardimDugmesiOlustur, yardimVerisi } from "./yardimPanel.js";
import { cariV6Durumu, cariOnbellekTemizle, kasaVerisi, kasaYardimi, kiloDuzeltmeCarisi, kiloDuzeltmeSatiri, siraOdemeDurumu, siraOdemeRozetleri, siraUreticiAdi, siraKoyleri, koyKaydiAcik, ureticiHizliEkle, ureticilerYukle, ureticiListesiAl } from "./kasa.js";
// YD12: mal kabul akışı (araç → mal sahipleri, box darası, geldiği yer, getirilen bidon).
import { kabulAyrintiDugmesi, kabulAyrintiSatiri, kabulBagla, kabulBidonEksikLt, kabulKapat, kabulSatirBilgisi, kabulVerisi } from "./kabulPanel.js";
// YD14: kayıtlı araçlar deposu ve ofis ayar kartı.
import { aracBagla, aracVerisi } from "./aracPanel.js";
// YD15: personel yönetimi, ortak cihaz nöbeti ve Patron İz kaydı ekranı.
import { personelBagla, personelVerisi } from "./personelPanel.js";
import { izPanelBaglaEski, izPanelVerisi } from "./izPanel.js";
import { nobetEkranKur } from "./nobetEkran.js";
// YD12.1: kantar rolünde kabul açıkken açılan tek işe odaklı tablet istasyon ekranı (K1–K5).
import { kantarIstasyonKur } from "./kantarIstasyon.js";
import { etiketKuyruguKur } from "./etiketKuyrugu.js";
import { dolumAyarBagla, dolumAyarVerisi } from "./dolumAyar.js";
import { KANTAR_YENILEME_MS } from "./kantarIstasyonHesap.js";
// YD11 + YD18.2: cihaz kurulumu, cihaz listesi, kurtarma kartı, ilk kurulum sihirbazı ve destek kilidi.
import { cihazKilidiGeriKoy, cihazIptalCevabiMi, cihazOturumuUygula, kilitliCihazRoluOku } from "./cihazEkran.js";
import { cihazPanelCiz } from "./cihazPanel.js";
import { kurtarmaKartiBolumuEkle, kurtarmaKartiOkutEkle } from "./kurtarma.js";
import { sihirbazDenetle } from "./sihirbaz.js";
import {
  CIKIS_IPTAL_METNI, KALDIR_DUGME_METNI, KALDIR_ONAY_METNI, KALDIR_SONUC_METNI, ONAY_SURE_MS,
  cihazSatiri, etkiSatirlari, fabrikaAdiEsitMi, yenileOnayEtiketi,
} from "./anahtarGuvenlik.js";
import { sonGunBuCihazinMi, sonGunKaydet, sonGunOku } from "./cevrimdisi.js";
import { bekleyenSayisi, cakisanSayisi, kuyrukGonder, kuyrukOrtusu, yedekAl, yedekGeriKoy, yedekHavuzuTamamla, yeniKayitKuyruga } from "./cevrimdisiKuyruk.js";
import { baglantiBandiMetni, bayatsaMetin, hatDugmeleriniGuncelle, hatDugmesi, hatKilitle, okumaBasarili, sonOkuma } from "./tazelik.js";
import { cevrimdisiEkranGuncelle, cevrimdisiEkranKur, cevrimdisiSatirGorunur } from "./cevrimdisiEkran.js";

const YENILEME_MS = 15000;
// YD17 (M2): /gun okuması bu süreyi aşarsa kesilir; yenileme döngüsü takılı kalmaz ("son güncelleme" eskir, rozet düşer).
const GUN_ZAMAN_ASIMI_MS = 10000;
const TAZELIK_DENETIM_MS = 5000;
const UCRETSIZ_SINIR = 100000;
const d = depo();
const durum = {
  veri: null,
  anahtar: null,
  anahtarDurumu: null,
  parola: null,
  adlar: new Map(),
  acik: null,
  qr: false,
  qrBilgi: null,
  onay: {},
  menu: null,
  ara: "",
  duzenle: null,
  yeniGonderiliyor: false,
  yeniUretici: null,
  islemKilit: new Set(),
  panelArayuz: null,
  cikisZamanlayici: null,
  yenilemeZamanlayici: null,
  kantarCihazi: false,
  ofisEklentileriKuruldu: false,
  kullanicilarYuklendi: false,
  baslatilanSaha: false,
  eskiKasaBagli: false,
  kantarIstasyon: null,
  personelAnahtar: null,
  nobetEkran: null,
  ilkOkumaTamam: false,
  ilkYenidenZamanlayici: null,
  sonBenPatron: null,
  zorlaCiz: false,
  cevrimdisi: false,
  cevrimdisiAcildi: false,
  mesajZamanlayici: null,
};
const $ = (id) => document.getElementById(id);

function mesajGoster(metin, tur = "bilgilendirme", ek = null) {
  const hedef = $("mesajlar");
  if (!hedef) {
    return;
  }
  if (durum.mesajZamanlayici) {
    clearTimeout(durum.mesajZamanlayici);
    durum.mesajZamanlayici = null;
  }
  // YD17.3 (H5): Yeni bildirim gelince eskisi kalkar; bildirimler üst üste binmez.
  hedef.textContent = "";
  const kutu = el("div", "mesaj-oge " + tur);
  kutu.setAttribute("role", tur === "hata" || tur === "uyari" ? "alert" : "status");
  if (ek && (ek.teslimSiraId || (ek.href === "#bitenler" && /Geri al/.test(String(ek.etiket || ""))))) {
    kutu.dataset.teslimBildirim = "1";
    if (ek.teslimSiraId) {
      kutu.dataset.siraId = String(ek.teslimSiraId);
    }
  }
  if (ek && ek.uyariKaynak) {
    kutu.dataset.uyariKaynak = String(ek.uyariKaynak);
    if (ek.siraId !== undefined && ek.siraId !== null) {
      kutu.dataset.siraId = String(ek.siraId);
    }
  }
  const gosterilen = bildirimMetniKodla(metin, ek && ek.kod, tur);
  kutu.append(el("span", "mesaj-metin", gosterilen));
  if (ek && ek.href && ek.etiket) {
    const a = el("a", "mesaj-eylem", ek.etiket);
    a.href = ek.href;
    a.addEventListener("click", () => {
      if (ek.href === "#bitenler" && $("bitenler")) {
        $("bitenler").open = true;
        if (ek.teslimSiraId) {
          teslimGeriSorusuAc(ek.teslimSiraId);
        }
      }
      if (ek.tikla) {
        ek.tikla();
      }
      kutu.remove();
    });
    kutu.append(a);
  }
  if (ek?.teslimAc) {
    kutu.append(dugme("Şimdi teslim et", "kucuk destek-yasak", ek.teslimAc));
  }
  if (ek?.yazdir) {
    kutu.append(dugme("Makbuz yazdır", "kucuk", ek.yazdir));
  }
  if (ek?.geri) {
    const geri = dugme("↶ Geri al", "kucuk", () => {
      geri.disabled = true;
      ek.geri();
    });
    kutu.append(geri);
    if (ek.href) {
      setTimeout(() => geri.remove(), 10000);
    }
  }
  const kapat = dugme("✕", "mesaj-kapat", () => kutu.remove());
  kapat.setAttribute("aria-label", "Bildirimi kapat");
  kutu.append(kapat);
  hedef.appendChild(kutu);
  const sure = ek?.href ? 15000 : ek?.geri ? 10000 : ek || tur !== "bilgilendirme" ? 12000 : 5000;
  durum.mesajZamanlayici = setTimeout(() => {
    durum.mesajZamanlayici = null;
    kutu.remove();
  }, sure);
}

/** YD46: yalnız belirli kaynak ve (verildiyse) aynı işe ait uyarıyı kaldırır; başka işin uyarısına dokunmaz. */
function uyariKaldir(kaynak, siraId = null) {
  const hedef = $("mesajlar");
  if (!hedef) {
    return;
  }
  const oge = hedef.querySelector(".mesaj-oge");
  if (!oge || oge.dataset.uyariKaynak !== kaynak) {
    return;
  }
  if (siraId !== null && oge.dataset.siraId !== String(siraId)) {
    return;
  }
  if (durum.mesajZamanlayici) {
    clearTimeout(durum.mesajZamanlayici);
    durum.mesajZamanlayici = null;
  }
  oge.remove();
}

/** YD12.1 (S7): Kantar cihazı eski görünümde açılırsa da kantar ekranı kabı ve üretici yardımcısı hazır olsun. */
function eskiKantarHazirla() {
  if (document.documentElement.classList.contains("yeni-panel")) {
    return;
  }
  const main = document.querySelector("main.genis");
  if (main && !main.querySelector(".panel-kantar")) {
    main.append(kantarSayfaKabi());
    kantarSayfa("kantar");
  }
  if (!durum.eskiKasaBagli) {
    durum.eskiKasaBagli = true;
    kasaYardimi({
      anahtarlar: () => ({ veri: durum.veriAnahtar, ad: durum.anahtar, yer: durum.yerAnahtar }),
      yenile: yukle,
      mesaj: mesajGoster,
      ureticilerHazir: () => kantarUreticilerYenilendi(),
    });
  }
}

/** Numara yalnız bu tarayıcıda, o günün defterinde durur; sunucuya gitmez, gün başında silinir. */
function defter() {
  return new TelefonDefteri(d, durum.veri ? durum.veri.gun : "bilinmiyor");
}

/** YD18.2: Kayıtlı kilitli cihazda ofis eklentileri yalnız sunucu kilitli cihaz dönmediğinde (ör. 200 destek: true) kurulur. */
function ofisEklentileriniKur(veri) {
  if (!durum.ofisEklentileriKuruldu) {
    durum.ofisEklentileriKuruldu = true;
    if ($("rapor-aralik")) {
      raporKur(() => (durum.veri ? durum.veri.yaghane.kisa_ad : ""));
    }
    if (!durum.baslatilanSaha && document.documentElement.classList.contains("saha-modu")) {
      durum.baslatilanSaha = true;
      sahaBaslat({ d, durum, adOf, islem, baslatYap, bittiYap, bittiYapBildir, bittiYagYaz, teslimEt, ciz, yukle, mesajGoster, defter });
    }
    if (!durum.etiketKuyrugu) {
      durum.etiketKuyrugu = etiketKuyruguKur({
        depo: d,
        el,
        dugme,
        adOf,
        fisBas,
        yagEtiketi58Yazdir,
        yagEtiketiA4Yazdir,
        satirBilgisi: (s, ad) => ({ siraNo: s.sira_no, kod: s.kod, kap: s.kap, kasa: s.kasa, kg: s.kg, zaman: s.gelis, ad, token: s.token, bidon_adet: s.bidon_adet, bidon_lt: s.bidon_lt, duzeltme_no: Number(s.duzeltme_no || 0) }),
      });
    }
    if (!durum.istasyon) {
      durum.istasyon = ofisIstasyonBagla({
        veri: () => durum.veri,
        adOf,
        teslimEt: (s) => teslimEt(s, "/api/yaghane/sira/" + s.id + "/"),
        mesaj: mesajGoster,
        yukle,
      });
    }
    yardimBagla({ kantarOku: kantarKiloOku, mesajGoster });
    if (!document.documentElement.classList.contains("yeni-panel")) {
      const ustDugmeler = document.querySelector(".ust .dugmeler");
      if (ustDugmeler && !document.getElementById("yardim-destek-dugme")) {
        ustDugmeler.append(yardimDugmesiOlustur("eski-gorunum"));
      }
    }
  }
  if (!durum.kullanicilarYuklendi && (!veri || !veri.destek)) {
    durum.kullanicilarYuklendi = true;
    kullanicilariYukle();
  }
}

/** YD18.2: Destek oturumu kapanınca, 401 dönünce veya bitiş süresi dolunca cihazı eski kilitli haline döndürür. */
function cihazKilidiniGeriUygula(rol) {
  destekOturumunuSonlandir();
  if (rol === "kantar") {
    durum.kantarCihazi = true;
    cihazKilidiGeriKoy("kantar", document);
    panelCihazKilidiniUygula();
    eskiKantarHazirla();
    return;
  }
  if (rol === "havuz" || rol === "dolum") {
    cihazKilidiGeriKoy(rol, document);
  }
}

/** YD18.2: Destek oturumu bitişi geçmişse sunucu cevabını beklemeden kilidi geri koyar. */
function destekSureDenetle() {
  if (!destekModu() || !destekSuresiDolduMu(Date.now())) {
    return;
  }
  const kayitli = kilitliCihazRoluOku(d);
  if (kayitli) {
    cihazKilidiniGeriUygula(kayitli);
  } else {
    destekOturumunuSonlandir();
  }
}

// Zamanlayıcı, sekmeye dönüş ve işlem yanıtı aynı anda gelebilir.
// Devam eden okumadan sonra en fazla bir yeni okuma planlanır.
let siradakiOkuma = null;
let okumaSonu = Promise.resolve();

async function yukle() {
  if (!siradakiOkuma) {
    siradakiOkuma = okumaSonu.then(async () => {
      siradakiOkuma = null;
      return gunOku();
    });
    okumaSonu = siradakiOkuma.catch(() => null);
  }
  const okuma = siradakiOkuma;
  const govde = await okuma;
  if (govde && okuma.arkaPlan === undefined) {
    okuma.arkaPlan = cevrimdisiArkaPlan(govde);
  }
  await okuma.arkaPlan;
}

async function gunOku() {
  destekSureDenetle();
  const r = await api("/api/yaghane/gun", "GET", undefined, { zamanAsimiMs: GUN_ZAMAN_ASIMI_MS }).catch(() => null);
  if (r && r.status === 401) {
    if (cihazIptalCevabiMi(r.status, r.body)) {
      return;
    }
    const kayitliKilitli = kilitliCihazRoluOku(d);
    if (destekModu() || kayitliKilitli) {
      if (kayitliKilitli) {
        cihazKilidiniGeriUygula(kayitliKilitli);
      } else {
        destekOturumunuSonlandir();
      }
    }
    if (d.getItem("zs_cihaz_kurulu") === "1") {
      if (durum.ilkOkumaTamam) {
        mesajGoster("Oturum yenilenemedi; bağlantı birazdan tekrar denenecek.", "uyari");
      }
      return;
    }
    window.location.replace("/yaghane/");
    return;
  }
  if (r && r.status === 304) {
    if (r.destekAktif === true) {
      okumaBasarili();
      tazelikDenetle();
      return;
    }
    const kayitliKilitli = kilitliCihazRoluOku(d);
    if (kayitliKilitli) {
      cihazKilidiniGeriUygula(kayitliKilitli);
    }
    return;
  }
  if (!r || r.status !== 200) {
    destekSureDenetle();
    // YD18.2: Sunucuya ulaşılamıyorsa (çevrimdışı sabah açılışı) kayıtlı kilitli cihaz beklemeden kilitli ekranla açılır.
    // Kilidi yalnız taze 200 destek: true kaldırır; o yoksa cihaz kilitli kalır.
    const kilitliRol = kilitliCihazRoluOku(d);
    if (kilitliRol && !destekModu()) {
      cihazKilidiniGeriUygula(kilitliRol);
    }
    // YD17.1 (K10a): İlk başarılı okumadan önce "Sunucuya ulaşılamadı" / "Bağlantı yok" uyarısı gösterme;
    // "Yükleniyor…" gösterip kısa süre içinde otomatik yeniden dene.
    if (!durum.ilkOkumaTamam) {
      // YD19 (Ç1): saklı son veri varsa onunla açılır; normal 15 sn yenileme bağlantıyı denemeyi sürdürür.
      if (durum.cevrimdisiAcildi || (await cevrimdisiAc())) {
        return;
      }
      if ($("tarih")) {
        $("tarih").textContent = "Yükleniyor…";
      }
      if (!durum.ilkYenidenZamanlayici) {
        durum.ilkYenidenZamanlayici = setTimeout(() => {
          durum.ilkYenidenZamanlayici = null;
          yukle();
        }, 2500);
      }
      return;
    }
    if (r && r.body && kesintiKoduMu(r.body.kod) && r.body.mesaj) {
      mesajGoster(r.body.mesaj, "uyari", { kod: r.body.kod });
      tazelikDenetle();
      return;
    }
    mesajGoster("Sunucuya ulaşılamadı; liste birazdan yeniden denenecek.", "uyari", { kod: (r && r.body && r.body.kod) || "B-101" });
    // YD19: açık oturumda bağlantı koparsa da üst satır "Çevrimdışı" olur (yalnız soğuk açılışta değil).
    if (!r) {
      durum.cevrimdisi = true;
      yeniKoyGoster();
      cevrimdisiEkranGuncelle();
    }
    tazelikDenetle();
    return;
  }
  const kayitliKilitli = kilitliCihazRoluOku(d);
  if (r.degismedi === true && r.body.destek !== true && kayitliKilitli && !(r.body.cihaz && r.body.cihaz.rol)) {
    cihazKilidiniGeriUygula(kayitliKilitli);
    return;
  }
  durum.ilkOkumaTamam = true;
  if (durum.ilkYenidenZamanlayici) {
    clearTimeout(durum.ilkYenidenZamanlayici);
    durum.ilkYenidenZamanlayici = null;
  }
  okumaBasarili();
  tazelikDenetle();
  // YD19 (Ç1): son başarılı /gun cevabı cihazda saklanır (destek oturumu hariç); çevrimdışı açılış bununla dolar.
  sonGunKaydet(d, r.body, Date.now(), r.degismedi !== true);
  durum.cevrimdisi = false;
  await veriUygula(r.body, false);
  return r.body;
}

/**
 * YD19 (Ç2): kuyruğa kayıt eklenince listeyi ağa gitmeden yeniden çizer (son sunucu ya da saklı veri + kuyruk).
 * İnternet varsa normal yükleme yapılır.
 */
async function yerelYenile() {
  if (!durum.sonGovde) {
    return;
  }
  await veriUygula(durum.sonGovde.govde, durum.sonGovde.cevrimdisi);
}

function sahaModuMu() {
  return document.documentElement.classList.contains("saha-modu");
}

/**
 * YD19 (Ç2): internet varken (başarılı /gun) bekleyen çevrimdışı kayıtları gönderir ve yedek kod havuzunu tamamlar.
 * Saha modunda bu işleri saha.js yapar (aynı kuyruk, aynı kilit). Destek oturumunda yapılmaz.
 */
async function cevrimdisiArkaPlan(govde) {
  if (!govde || govde.destek === true || sahaModuMu()) {
    return;
  }
  yedekHavuzuTamamla(d, api, govde).catch(() => 0);
  if (bekleyenSayisi(d) === 0) {
    return;
  }
  const sonuc = await kuyrukGonder(d, api, { sunucuIzi: govde.ayar ? govde.ayar.anahtar_izi : null }).catch(() => null);
  if (!sonuc) {
    return;
  }
  for (const m of sonuc.mesajlar) {
    mesajGoster(m, "uyari");
  }
  if (sonuc.durdu === "anahtar") {
    mesajGoster("Fabrika anahtarı değişmiş; bekleyen kayıtlar eski anahtarla yazıldı ve duruyor. Yeni anahtarı bu cihaza girin.", "hata", { kod: "A-102" });
  } else if (sonuc.durdu === "kosul" && sonuc.kosul) {
    mesajGoster((sonuc.kosul.mesaj || "Bekleyen kayıtlar duruyor.") + " Bekleyen kayıtlar silinmedi.", "uyari", { kod: sonuc.kosul.hata });
  }
  if (sonuc.sonuclar.some((x) => x.islem && (x.islem.tur === "para" || x.islem.tur === "teslim"))) {
    // YD19 (Ç3): gönderilen para kayıtlarından sonra cari ve kasa sunucudan yeniden okunur ("gönderilmedi" işareti kalkar).
    if (durum.panelArayuz && durum.panelArayuz.teslimGeri) {
      durum.panelArayuz.teslimGeri();
    } else {
      cariOnbellekTemizle();
    }
  }
  cevrimdisiEkranGuncelle();
  if (sonuc.gonderilen > 0) {
    await yukle();
  }
}

/**
 * YD19 (Ç1): Soğuk çevrimdışı açılış. İnternet yokken sayfa açılınca cihazda saklı son /gun verisi (24 saat liste,
 * 7 gün ayar) aynı çizim yolundan gösterilir. Son okuma saati saklı verinin saatidir: liste bayat sayılır, ofiste
 * Başlat / Bitti YD17 kuralıyla kapalı kalır ve bantta "son güncelleme SS:DD" yazar. Anahtar, saklı veride sunucunun
 * son verdiği anahtar iziyle doğrulanır (cihazAnahtari). Dönen: açıldıysa true.
 */
async function cevrimdisiAc() {
  if (durum.ilkOkumaTamam || durum.cevrimdisiAcildi) {
    return false;
  }
  const kayit = sonGunOku(d, Date.now());
  if (!kayit || !sonGunBuCihazinMi(kayit, d.getItem("zs_cihaz_kisa_ad"))) {
    return false;
  }
  durum.cevrimdisiAcildi = true;
  durum.cevrimdisi = true;
  okumaBasarili(kayit.zaman);
  await veriUygula(kayit.govde, true);
  tazelikDenetle();
  return true;
}

/** /gun cevabını (ya da çevrimdışı açılışta saklı veriyi) ekrana uygular. cevrimdisi: ağa giden yan işler atlanır. */
async function veriUygula(govdeHam, cevrimdisi) {
  durum.sonGovde = { govde: govdeHam, cevrimdisi };
  cevrimdisiEkranGuncelle();
  // YD19 (Ç2): kuyruktaki yeni kayıtlar listeye geçici satır olarak eklenir (saha modu kendisi ekler).
  const govde = sahaModuMu() ? govdeHam : kuyrukOrtusu(govdeHam, d);
  yeniKap(govde.ayar?.bidonlar);
  const cihaz = cihazOturumuUygula(govde, "ofis", d);
  if (cihaz && cihaz.rol !== "ofis" && cihaz.rol !== "kantar") {
    return;
  }
  if (govde.ben.rol !== "ofis") {
    window.location.replace("/yaghane/havuzcu.html");
    return;
  }
  if (cihaz && cihaz.rol === "kantar") {
    durum.kantarCihazi = true;
    eskiKantarHazirla();
    if (window.location.hash !== "#kantar") {
      window.location.hash = "#kantar";
    }
  } else {
    durum.kantarCihazi = false;
    ofisEklentileriniKur(govde);
  }
  const izDegisti = !durum.veri || durum.veri.ayar.anahtar_izi !== govde.ayar.anahtar_izi;
  const yeniPatron = patronOturumuMu(govde);
  const patronDegisti = durum.sonBenPatron !== yeniPatron;
  durum.sonBenPatron = yeniPatron;
  durum.veri = govde;
  if (!cevrimdisi) {
    defter().temizle();
  }
  if (izDegisti) {
    const a = await cihazAnahtari(d, govde.yaghane.kisa_ad, govde.ayar.anahtar_izi);
    durum.anahtar = a.anahtar;
    durum.listeHam = a.liste || null;
    // Kasa / cari kayıtlarının anahtarı (T3a; yalnız yeni görünümde kasa açıkken kullanılır).
    durum.veriAnahtar = a.veri || null;
    durum.plakaAnahtar = a.plaka || null;
    durum.yerAnahtar = a.yer || null;
    durum.aracAnahtar = a.arac || null;
    durum.personelAnahtar = a.personel || null;
    durum.anahtarDurumu = a.durum;
    durum.parola = a.parola || null;
    durum.adlar.clear();
    anahtarCiz();
  } else if (patronDegisti) {
    anahtarCiz();
  }
  await ciz();
  panelVerisi(govde, durum.anahtarDurumu);
  ayarlarHazir(true);
  if (!durum.kantarCihazi) {
    yardimVerisi(govde);
  }
  if (!document.documentElement.classList.contains("yeni-panel")) {
    if (!durum.eskiKasaBagli) {
      durum.eskiKasaBagli = true;
      kasaYardimi({
        anahtarlar: () => ({ veri: durum.veriAnahtar, ad: durum.anahtar, yer: durum.yerAnahtar }),
        yenile: yukle,
        yerelYenile,
        mesaj: mesajGoster,
        ureticilerHazir: () => kantarUreticilerYenilendi(),
        // YD41: cari okununca ödeme rozetleri ve "Ödeme bekliyor" listesi burada da yenilenir ("Yükleniyor…" kalmaz).
        listeCiz: () => {
          ciz(false, true);
          if (durum.istasyon) {
            durum.istasyon.ciz();
          }
        },
      });
    }
    kasaVerisi(govde, durum.anahtarDurumu);
  }
  await kantarVerisi(govde, durum.anahtarDurumu);
  yetkiCiz(govde, yukle);
  if (panelKantarYeniKurulduMu() && durum.kantarCihazi) {
    // YD18.2: Kabuk ayarlar gelmeden çizildiyse "1. Tartım" kartı için kantar sayfası ayarlarla bir kez yeniden çizilir.
    kantarSayfa("kantar");
  }
  if (!durum.kantarCihazi) {
    destekIzniCiz(govde, yukle);
    cihazPanelCiz(govde, durum.anahtarDurumu, durum.parola, yukle, mesajGoster);
    await personelVerisi(govde, durum.anahtarDurumu);
    if (!document.documentElement.classList.contains("yeni-panel")) {
      izPanelVerisi(govde, durum.anahtarDurumu);
    }
    sihirbazDenetle(govde, d, yukle);
    if (durum.istasyon) {
      await durum.istasyon.ciz();
    }
  }
  await kabulVerisi(govde, durum.anahtarDurumu);
  await aracVerisi(govde, durum.anahtarDurumu);
  dolumAyarVerisi(govde);
  if (durum.etiketKuyrugu && !durum.kantarCihazi) {
    await durum.etiketKuyrugu.ciz(govde);
  }
  if (!document.documentElement.classList.contains("yeni-panel")) {
    smsVerisi(govde, durum.anahtarDurumu);
  }
  if (durum.kantarIstasyon && !cevrimdisi) {
    await durum.kantarIstasyon.verisi(govde, durum.anahtarDurumu);
  }
  if (durum.nobetEkran && !cevrimdisi) {
    await durum.nobetEkran.verisi(govde, durum.anahtarDurumu);
  }
  if (cevrimdisi) {
    return;
  }
  // Maske özelliğinden önce eklenmiş aktif müşterilerin liste maskesini arka planda tamamla.
  durum.maskeDenenen = durum.maskeDenenen || new Set();
  maskeleriTamamla(govde.sira, adOf, durum.listeHam, durum.maskeDenenen).catch(() => {});
}

async function adOf(s) {
  if (!s.ad_sifreli || !durum.anahtar) {
    return "";
  }
  if (!durum.adlar.has(s.ad_sifreli)) {
    durum.adlar.set(s.ad_sifreli, await adCoz(durum.anahtar, durum.veri.yaghane.kisa_ad, s.ad_sifreli));
  }
  return durum.adlar.get(s.ad_sifreli) || "";
}

/**
 * YD19.6: listede ve aramada görünen ad. Sıranın kendi şifreli adı yoksa (süresi dolmuş ya da hiç yazılmamış) teslim
 * edilmemiş işte bağlı üreticinin adı: teslim ekranındaki adla aynı. Maske üretiminde KULLANILMAZ (orada adOf).
 */
async function gorunenAd(s) {
  return (await adOf(s)) || siraUreticiAdi(s);
}

async function islem(yol, govde, ozet, dugmeEl = null) {
  if (durum.islemKilit.has(yol)) {
    return null;
  }
  durum.islemKilit.add(yol);
  const eskiMetin = dugmeEl ? dugmeEl.textContent : "";
  if (dugmeEl) {
    dugmeEl.disabled = true;
    dugmeEl.dataset.gonderiliyor = "1";
    dugmeEl.textContent = "Kaydediliyor…";
  }
  // YD17 (M2): Başlat / Bitti hat düğmelerini kısa süre kilitler (gönderirken ve cevap gelince yeniden).
  const hatIslemi = /\/(baslat|bitti)$/.test(yol);
  if (hatIslemi) {
    hatKilitle();
    hatDugmeleriniGuncelle();
  }
  try {
    govde.op_id = islemKimligi();
    const r = await api(yol, "POST", govde).catch(() => null);
    durum.acik = null;
    durum.menu = null;
    durum.duzenle = null;
    if (hatIslemi) {
      hatKilitle();
    }
    const lKesinti = Boolean(r && r.body && kesintiKoduMu(r.body.kod));
    if ((!r || lKesinti) && document.documentElement.classList.contains("saha-modu")) {
      // Çevrimdışı kuyruğa "hat boş" varsayımı girmez: bağlantı gelince gönderilen başlatma bugünkü gibi uygulanır.
      const kuyrukGovde = { ...govde };
      delete kuyrukGovde.hat_bos;
      const ky = sahaAgHatasi(yol, kuyrukGovde, ozet);
      if (lKesinti && r.body.mesaj) {
        mesajGoster(r.body.mesaj, "uyari", { kod: r.body.kod });
      }
      return ky;
    }
    if (!r) {
      mesajGoster("Bağlantı kesildi. İşlemin sonucunu listeden kontrol edin. " + ozet, "hata", { kod: "B-101" });
    } else if (lKesinti) {
      mesajGoster(r.body.mesaj, "uyari", { kod: r.body.kod });
    } else if (r.status === 409 && r.body && r.body.hata === "HAT_DOLU") {
      mesajGoster("Hatta işlenen var, liste yenilendi.", "uyari", { kod: r.body.kod || "V-105" });
    } else if (r.status >= 400) {
      mesajGoster("Uygulanmadı: " + ozet + ". " + ((r.body && r.body.mesaj) || ""), "uyari", { kod: r.body && (r.body.kod || r.body.hata) });
    } else if (yol.endsWith("/teslim")) {
      const mId = /\/sira\/(\d+)\/teslim$/.exec(yol);
      const satir = mId && durum.veri && Array.isArray(durum.veri.sira)
        ? durum.veri.sira.find((x) => Number(x.id) === Number(mId[1]))
        : null;
      const metin = satir && satir.sira_no ? "Sıra " + satir.sira_no + " teslim edildi" : ozet + " teslim edildi";
      mesajGoster(metin, "bilgilendirme", { href: "#bitenler", etiket: "· Geri al", teslimSiraId: satir ? satir.id : mId ? Number(mId[1]) : null });
    }
    durum.zorlaCiz = true;
    await yukle();
    return r;
  } finally {
    durum.islemKilit.delete(yol);
    if (dugmeEl) {
      delete dugmeEl.dataset.gonderiliyor;
      if (dugmeEl.isConnected) {
        dugmeEl.disabled = false;
        dugmeEl.textContent = eskiMetin;
      }
    }
    if (hatIslemi) {
      hatKilitle();
      hatDugmeleriniGuncelle();
    }
  }
}

/**
 * Canlı sıradaki ve saha kartındaki "Başlat". YD17 (M2): panel hattı boş görüyorsa hat_bos: true gönderir; sunucu o anda
 * işlenen varsa (bayat liste, başka cihaz) 409 HAT_DOLU verir ve liste yeniden okunur. Hatta işlenen görünüyorsa (çok
 * havuzlu çalışma) gövde bugünkü gibidir.
 */
function ofisSor(metin, eylem) {
  return new Promise((coz) => {
    const pencere = el("dialog", "ofis-onay");
    pencere.setAttribute("aria-label", eylem);
    let sure;
    let bitti = false;
    // Cevap "close" olayını beklemez: tarayıcı arka plandaki sekmede o olayı 1 sn geciktiriyor.
    const cevapla = (sonuc) => {
      if (bitti) {
        return;
      }
      bitti = true;
      clearTimeout(sure);
      pencere.close();
      pencere.remove();
      coz(sonuc);
    };
    const vazgec = dugme("Vazgeç", "", () => cevapla(false));
    const kabul = dugme(eylem, "ana", () => cevapla(true));
    pencere.append(el("p", "", metin));
    if (eylem !== "Anladım") {
      pencere.append(vazgec);
    }
    pencere.append(kabul);
    if (eylem === "Yine de başlat" || eylem === "Yine de havuza al") {
      kabul.disabled = true;
      setTimeout(() => {
        kabul.disabled = false;
      }, ONAY_KORUMA_MS);
      sure = setTimeout(() => {
        cevapla(false);
        mesajGoster("Cevap verilmedi; sıkım başlatılmadı.");
      }, 20000);
    }
    pencere.addEventListener("close", () => cevapla(false), { once: true });
    document.body.append(pencere);
    pencere.showModal();
    (vazgec.isConnected ? vazgec : kabul).focus();
  });
}

function siradakiAd(id) {
  const ad = durum.adMap?.get(id) || "";
  const koy = durum.koyler?.get(id);
  return ad && koy ? ad + " (" + koy + ")" : ad;
}

async function baslatYap(s, dugmeEl = null, liste = () => durum.veri.sira, kuyrugaAl = null) {
  const bekleyen = () => liste().filter(x => x.durum === "sirada");
  const satirlar = bekleyen();
  const onunde = satirlar.findIndex(x => x.id === s.id);
  const kimlik = x => [x.id, x.konum, x.kg, x.ad_sifreli].join("/");
  const imza = satirlar.slice(0, onunde + 1).map(kimlik).join("|");
  if (onunde > 0) {
    const ad = siradakiAd(s.id);
    const metin = "Sıra " + s.sira_no + " · " + ad + " · Kod " + s.kod + " · " + kg(s.kg)
      + "\nÖnünde " + onunde + " kişi bekliyor.";
    if (!await ofisSor(metin, durum.veri.goz ? "Yine de havuza al" : "Yine de başlat")) {
      return;
    }
  }
  if ((bayatsaMetin() || durum.cevrimdisi) && !kuyrugaAl) {
    await yukle();
  }
  if (bayatsaMetin() || (durum.cevrimdisi && !kuyrugaAl) || onunde < 0 || kimlik(satirlar[onunde]) !== kimlik(s) ||
      imza !== bekleyen().slice(0, onunde + 1).map(kimlik).join("|")) {
    mesajGoster("Sıra değişti. Müşteriyi yeniden seçin.", "uyari");
    return;
  }
  const yol = "/api/yaghane/sira/" + s.id + "/baslat";
  const kontrol = { onunde, konum: s.konum, kg: s.kg };
  if (kuyrugaAl) {
    return kuyrugaAl(kontrol);
  }
  const hatBos = !liste().some(x => x.durum === "isleniyor");
  const govde = hatBos ? { hat_bos: true } : {};
  const r = await islem(yol, { ...govde, ...kontrol }, "Başlat · kod " + s.kod, dugmeEl);
  if (r?.status === 200) {
    mesajGoster("Sıra " + s.sira_no + (durum.veri.goz ? " · Havuzda" : " · Sıkım başladı."));
  }
  return r;
}

/**
 * YD17 (M2): bağlantı bandı JS'te, #durakla-bant'ın hemen arkasına kurulur (eski görünümün ofis.html gövdesi aynı kalır).
 * panelBagla'dan önce çağrılmalı: yeni görünüm uyarıları kurarken bandı yerinde bulur.
 */
function baglantiBandiKur() {
  if ($("baglanti-bant")) {
    return;
  }
  const bant = document.createElement("div");
  bant.id = "baglanti-bant";
  bant.className = "uyari gizli";
  bant.setAttribute("role", "status");
  const once = $("durakla-bant");
  if (once && once.parentNode) {
    once.after(bant);
  } else if (document.body) {
    document.body.prepend(bant);
  }
}

/** YD19.1: "Bağlantı yok" bandı; YD19 çevrimdışı satırı görünürken gizli (Başlat/Bitti notu o satırda). */
function baglantiBandiCiz() {
  const bant = $("baglanti-bant");
  if (!bant) {
    return;
  }
  const metin = baglantiBandiMetni(bayatsaMetin(), cevrimdisiSatirGorunur());
  bant.textContent = metin;
  bant.classList.toggle("gizli", !metin);
}

/** Bağlantı bandı ve hat düğmeleri: son başarılı okuma 30 sn'den eskiyse bant görünür, Başlat / Bitti pasif olur. */
function tazelikDenetle() {
  destekSureDenetle();
  baglantiBandiCiz();
  hatDugmeleriniGuncelle();
  sahaTazelikCiz();
  cevrimdisiEkranGuncelle();
}

/** Canlı sıradaki "Bitti" (tek dokunuş). Gösterge panelindeki "Bitti · yağı yaz" da bunu çağırır. */
function bittiYap(s, dugmeEl = null) {
  const yol = "/api/yaghane/sira/" + s.id + "/";
  const kontrol = { baslama: s.baslama, kg: s.kg };
  return islem(yol + "bitti", kontrol, "Bitti · kod " + s.kod, dugmeEl);
}

function teslimGeriSorusuAc(id) {
  const ac = async () => {
    if (location.hash !== "#bitenler") {
      return;
    }
    siraSuzgeciSifirla();
    durum.menu = id;
    await ciz(true);
    requestAnimationFrame(() => {
      if (location.hash !== "#bitenler") {
        return;
      }
      const satir = document.querySelector('#biten-tablo tr[data-sira-id="' + id + '"]');
      const alan = satir?.querySelector(".teslim-geri");
      alan?.querySelector(":scope > button:only-child")?.click();
      (alan || satir)?.scrollIntoView({ block: "center" });
    });
  };
  if (location.hash === "#bitenler") {
    void ac();
  } else {
    window.addEventListener("hashchange", ac, { once: true });
  }
}

function bitenYaginaOdaklan(id) {
  const yagiAc = async () => {
    if (location.hash !== "#bitenler") {
      return;
    }
    durum.acik = id;
    await ciz(true);
    requestAnimationFrame(() => {
      const kutu = document.querySelector('#biten-tablo tr[data-sira-id="' + id + '"] .yag-giris');
      if (kutu && location.hash === "#bitenler") {
        kutu.focus({ preventScroll: true });
        kutu.scrollIntoView({ block: "center" });
      }
    });
  };
  if (location.hash === "#bitenler") {
    void yagiAc();
  } else {
    window.addEventListener("hashchange", yagiAc, { once: true });
  }
}

/** YD24: satırdan "Bitti": satır listeden kalkınca ne olduğu ve "Yağı yaz" yolu bildirimde görünür (sayfa değişmez). */
async function bittiYapBildir(s, dugmeEl, sonGozOnayli = false) {
  if (!sonGozOnayli && durum.veri.goz && !await bitirOnayi(s, durum.veri.goz, adOf)) {
    return;
  }
  const r = await bittiYap(s, dugmeEl);
  if (r && r.status === 200) {
    const not = istasyonAcikMi(durum.veri.ayar) ? " Yağı yağcı yazacak." : "";
    mesajGoster("Sıra " + s.sira_no + " · kod " + s.kod + " · Sıkım tamamlandı." + not, "bilgilendirme", {
      href: "#bitenler",
      etiket: "Yağı yaz",
      geri: async () => {
        const x = durum.veri.sira.find(x => x.id === s.id);
        if (!r.body?.bitis || x?.bitis !== r.body.bitis || x.teslim || x.yag_kg || !geriAlinabilir(x, Date.now())) {
          mesajGoster("Bitiş doğrulanamadı veya sonraki işlem var. Bitenler’i kontrol edin.", "uyari");
          return;
        }
        const yanit = await islem("/api/yaghane/sira/" + s.id + "/geri",
          { beklenen: "bitti", bitis: x.bitis, hizli: true }, "Sıkımı geri al");
        if (yanit?.status === 200) {
          mesajGoster("Sıra " + s.sira_no + " yeniden işleniyor.");
        }
      },
      tikla: () => {
        const guncel = durum.veri.sira.find(x => x.id === s.id);
        if (!guncel || guncel.teslim || guncel.yag_kg != null || guncel.bitis !== r.body.bitis) {
          mesajGoster("Kayıt değişti. Bitenler’i kontrol edin.", "uyari");
          return;
        }
        bitenYaginaOdaklan(s.id);
      },
    });
  }
  return r;
}

async function tasiYap(s, yon, b, geri = false) {
  const liste = durum.veri.sira.filter(x => x.durum === "sirada");
  const i = liste.findIndex(x => x.id === s.id);
  const j = i + (yon === "yukari" ? -1 : 1);
  const hedef = liste[j];
  if (i < 0 || !hedef || liste[i].konum !== s.konum) {
    mesajGoster("Sıra değişti. Yeniden seçin.", "uyari");
    return;
  }
  const govde = { yon, konum: s.konum, komsu: hedef.id, hedef: hedef.konum };
  const r = await islem("/api/yaghane/sira/" + s.id + "/tasi", govde, "Sıra değişikliği", b);
  if (!r?.body?.degisti) {
    return;
  }
  mesajGoster("Kod " + s.kod + " · Bekleyenlerde " + (j + 1) + ". sıraya taşındı.", "bilgilendirme", geri ? null : {
    geri: () => {
      const simdi = durum.veri.sira.filter(x => x.durum === "sirada");
      if (simdi[j]?.id !== s.id || simdi[i]?.id !== hedef.id || simdi[i].konum !== s.konum || simdi[j].konum !== hedef.konum) {
        mesajGoster("Liste değişti. Taşıma geri alınamadı.", "uyari");
        return;
      }
      tasiYap(simdi[j], yon === "yukari" ? "asagi" : "yukari", null, true);
    },
  });
}

/**
 * Gösterge paneli (yeni görünüm): "Bitti"nin aynısı; başarılıysa Bitenler'de o satırın mevcut yağ formu açılır.
 * Yeni akış yok: aynı bitti işlemi ve aynı yagFormu.
 */
async function bittiYagYaz(id, dugmeEl = null) {
  const s = durum.veri ? durum.veri.sira.find((x) => x.id === id) : null;
  if (!s || s.durum !== "isleniyor") {
    return;
  }
  const r = await bittiYapBildir(s, dugmeEl);
  if (!r || r.status !== 200) {
    return;
  }
  durum.acik = s.id;
  if ($("bitenler")) {
    $("bitenler").open = true;
  }
  if (document.documentElement.classList.contains("yeni-panel")) {
    window.location.hash = "#bitenler";
  }
  await ciz(true);
}

/** Tahmin isabeti metni: çiftçiye söylenen başlama ile gerçek başlama farkı. İşaretli pozitif = geç başladı. */
function isabetMetni(isabet) {
  if (!isabet || !isabet.n) {
    return "henüz ölçülmedi (bir müşteri başlayınca ölçülür)";
  }
  let metin = isabet.n + " işlemde ort. ±" + isabet.ort_mutlak_dk + " dk sapma";
  const yon = isabet.ort_isaretli_dk;
  if (yon >= 5) {
    metin += "; ortalama " + yon + " dk geç başladı";
  } else if (yon <= -5) {
    metin += "; ortalama " + Math.abs(yon) + " dk erken başladı";
  }
  return metin;
}

const ODEME_ROZET_SINIFI = { "Ödenmedi": "odenmedi", "Ödendi · yağ bekliyor": "odendi", "Parası yazılmadı": "veresiye", "Veresiye": "veresiye" };

/**
 * Durum rozetleri. YD17 (M3): biten sırada ödeme durumu tarayıcıda çözülmüş cari satırlarından yazılır (kasa.js
 * siraOdemeRozetleri; sunucuya alan gitmez). İlk rozet "durum bitti" / "durum teslim" sınıfını korur (teslim sayfası ve
 * v6 süzgeçleri buna bakar); teslim + borç kalmışsa ikinci rozet "Veresiye".
 */
function durumEtiketleri(s) {
  const adlar = { sirada: "Sırada", isleniyor: durum.veri?.goz ? asama(s) : "İşleniyor", bitti: "Bitti", iptal: "İptal" };
  if (s.durum !== "bitti") {
    return [el("span", "durum " + s.durum, adlar[s.durum])];
  }
  const rozetler = siraOdemeRozetleri(s);
  const ilk = rozetler[0] || (s.teslim ? "Teslim edildi" : adlar.bitti);
  const ana = s.teslim
    ? el("span", "durum teslim", "Teslim edildi")
    : el("span", "durum bitti" + (ODEME_ROZET_SINIFI[ilk] ? " odeme-" + ODEME_ROZET_SINIFI[ilk] : ""), ilk);
  const out = [ana];
  if (!s.teslim) {
    out.push(el("span", "odeme-rozet", "Teslim bekliyor"));
    if (!rozetler.length && durum.veri.ayar.kasa_acik) {
      const yukleniyor = cariV6Durumu() === "yukleniyor";
      out.push(el("span", "not", yukleniyor ? "Ödeme yükleniyor…" : "Ödeme bilgisi yüklenemedi"));
    }
  }
  for (const r of rozetler.slice(1)) {
    out.push(el("span", "odeme-rozet odeme-" + (ODEME_ROZET_SINIFI[r] || "diger"), r));
  }
  return out;
}

/** Fiş: ad yalnız bu bilgisayarda çözüldüyse yazılır; fiş sunucuya bir şey göndermez. Fiş türü "etiket58" ise etiket (YD3). */
function fisBas(bilgi) {
  const v = durum.veri;
  const yazdir = v.ayar.istasyon && v.ayar.istasyon.fis_turu === "etiket58" ? etiketYazdir : fisYazdir;
  yazdir({
    fabrika: v.yaghane.ad,
    kisaAd: v.yaghane.kisa_ad,
    siraNo: bilgi.siraNo,
    kod: bilgi.kod,
    kap: bilgi.kap,
    kasa: bilgi.kasa,
    kg: bilgi.kg,
    zaman: bilgi.zaman,
    ad: bilgi.ad,
    gecici: bilgi.gecici || null,
    link: listeliLink(window.location.origin + "/s/" + bilgi.token, durum.listeHam),
    site: window.location.host,
    kapOzet: bilgi.kapOzet || (bilgi.bidon_adet ? bilgi.bidon_adet+" bidon · "+(bilgi.bidon_lt*bilgi.bidon_adet).toLocaleString("tr-TR")+" lt" : ""),
    bidonEksikLt: bilgi.bidonEksikLt !== undefined ? bilgi.bidonEksikLt : kabulBidonEksikLt(bilgi),
    ...kantarFisEkBilgi(bilgi),
  });
  if (durum.etiketKuyrugu && bilgi.kod) {
    durum.etiketKuyrugu.basildi(bilgi.kod, bilgi.duzeltme_no);
  }
}

/** Sıkım fişi: yağ yazılmış biten müşteri için. Ad yalnız bu bilgisayarda çözüldüyse; telefon yazılmaz. */
function sonucFisBas(s, ad) {
  const v = durum.veri;
  const destek = destekModu();
  const temel = {
    fabrika: v.yaghane.ad,
    kisaAd: v.yaghane.kisa_ad,
    siraNo: s.sira_no,
    kod: s.kod,
    ad: ad || "",
    kap: s.kap,
    kasa: s.kasa,
    kg: s.kg,
    yag: s.yag_kg,
    birim: v.ayar.yag_birimi,
    asit: s.asit,
    ucretKg: s.ucret_kg,
    teslim: s.teslim,
    zaman: s.bitis || v.simdi,
    ...kantarFisEkBilgi(s),
  };
  if (s.teslim) {
    const odeme = siraOdemeDurumu(s, { destek });
    if (odeme && odeme.durum === "yukleniyor") {
      mesajGoster("Ödeme bilgisi yükleniyor; birkaç saniye sonra yeniden bas.", "uyari");
      return;
    }
    const u = odeme && odeme.uretici && !odeme.uretici.cozulemedi ? odeme.uretici : null;
    sonucFisiYazdir({
      ...temel,
      ad: (u ? u.ad : ad) || "",
      koy: u ? u.koy || "" : "",
      ucretKg: destek ? null : temel.ucretKg,
      hakYag: odeme && odeme.okunabilir ? odeme.hakYag : 0,
      dagitim: odeme && odeme.okunabilir ? odeme.dagitim : null,
      hesap: odeme && odeme.okunabilir ? odeme.hesap : null,
      odemeDurum: odeme ? odeme.durum : "yok",
      odemeMesaj: odeme && !odeme.okunabilir ? odeme.ozet : null,
    });
    return;
  }
  sonucFisiYazdir({
    ...temel,
    ucretKg: destek ? null : temel.ucretKg,
    hakYag: destek ? null : s.hak_yag,
    yalnizYag: destek,
  });
}

/** Yeni görünümde kasa açıksa teslim ve tahsilat ekranı açılır (T3a); yoksa teslim bugünkü gibi tek dokunuş. */
function kasaliTeslimMi() {
  return document.documentElement.classList.contains("yeni-panel") && Boolean(durum.veri && durum.veri.ayar.kasa_acik);
}

async function teslimEt(s, yol, b = null) {
  if (durum.veri && durum.veri.ayar.kasa_acik && !kasaliTeslimMi()) {
    // YD36: eski görünümde tahsilat ekranı yok; kasa açıkken teslim yeni görünümde parasıyla yapılır.
    window.location.href = "/yaghane/ofis.html?gorunum=yeni#teslim/" + s.id;
    return;
  }
  if (kasaliTeslimMi()) {
    window.location.hash = "#teslim/" + s.id;
    return;
  }
  const kontrol = { bitis: s.bitis, kg: s.kg, yag_kg: s.yag_kg };
  return islem(yol + "teslim", kontrol, "Teslim · kod " + s.kod, b);
}

/** YD36: teslim edilmiş ama parası hiç yazılmamış satır: teslim açılır ve tahsilat ekranına gidilir (süre sınırı yok). */
function parasizTeslimDugmesi(s, yol) {
  if (!s.teslim || !kasaliTeslimMi() || !siraOdemeRozetleri(s).includes("Parası yazılmadı")) {
    return null;
  }
  const b = dugme("Parasını yaz", "ana kucuk destek-yasak", async () => {
    const r = await islem(yol + "geri", { beklenen: "teslim", teslim: s.teslim }, "Para yazılacak · kod " + s.kod, b);
    if (r && r.status === 200) {
      window.location.hash = "#teslim/" + s.id;
    }
  });
  return b;
}

/** Teslim geri al (30 dk içinde, iki dokunuş). */
function teslimGeriDugmesi(s, yol) {
  if (!teslimGeriAlinabilir(s, Date.now())) {
    return null;
  }
  const dk = teslimGeriKalanDk(s, Date.now());
  const alan = el("div", "teslim-geri destek-yasak");
  const b = dugme("Teslimi geri al (" + dk + " dk)", "kucuk destek-yasak", () => {
    const odeme = siraOdemeDurumu(s, { destek: destekModu() });
    const kalan = teslimGeriKalanDk(s, Date.now());
    const soru = el("p", null, teslimGeriSorusu(odeme) + " Geri almak için " + kalan + " dk kaldı.");
    const baslangic = Date.now();
    const vazgec = dugme("Vazgeç", "kucuk", () => {
      delete alan.dataset.emin;
      alan.replaceChildren(b);
      b.focus();
    });
    const evet = dugme("Evet, geri al", "kucuk tehlike destek-yasak", async () => {
      if (Date.now() - baslangic < ONAY_KORUMA_MS || evet.disabled) {
        return;
      }
      vazgec.disabled = true;
      delete alan.dataset.emin;
      const r = await islem(yol + "geri", { beklenen: "teslim", teslim: s.teslim }, "Teslim geri alındı · kod " + s.kod, evet);
      if (r?.status === 200) {
        await durum.panelArayuz?.teslimGeri?.();
        mesajGoster("Teslim geri alındı · kod " + s.kod);
      }
      vazgec.disabled = false;
    });
    alan.dataset.emin = "1";
    alan.replaceChildren(soru, vazgec, evet);
    vazgec.focus();
  });
  alan.append(b);
  return alan;
}

/** Büyük QR: çiftçi ofis ekranından kendi telefonuyla okutur; telefon numarası ve yazıcı gerekmez. */
function qrGoster(bilgi) {
  const yer = $("qr-yer");
  yer.textContent = "";
  yer.append(qrTuvali(listeliLink(window.location.origin + "/s/" + bilgi.token, durum.listeHam)));
  const kisa = durum.veri && durum.veri.yaghane ? durum.veri.yaghane.kisa_ad : "";
  const onundeNot = bilgi.onunde !== undefined && bilgi.onunde !== null ? " · önünde " + bilgi.onunde + " kişi" : "";
  let kodParca = "Kod " + bilgi.kod + (bilgi.siraNo ? " · Sıra no " + bilgi.siraNo + onundeNot : "");
  if (!bilgi.siraNo && bilgi.gecici) {
    kodParca += " · geçici no " + bilgi.gecici + " (sıra no internet gelince)";
  }
  $("qr-kod").textContent = kisa ? kodParca + " · Yağhane adı: " + kisa : kodParca;
  durum.qrBilgi = bilgi;
  $("qr-panel").classList.remove("gizli");
  $("qr-panel").scrollIntoView({ block: "center", behavior: "smooth" });
}

/**
 * YD24: yalnız yeni görünümde QR kartına "+ Sonraki müşteri" ve "Bugünkü sıra" başlığına kısa özet eklenir
 * (ofis.html gövdesi, yani eski görünüm değişmez).
 */
function yd24EkleriKur() {
  if (!document.documentElement.classList.contains("yeni-panel")) {
    return;
  }
  const kapat = $("qr-kapat");
  if (kapat && kapat.parentElement && !$("qr-sonraki")) {
    const sonraki = dugme("+ Sonraki müşteri", "ana", () => {
      qrKapat();
      if ($("y-sonuc")) {
        $("y-sonuc").classList.add("gizli");
      }
      if ($("yeni-ac")) {
        $("yeni-ac").click();
      }
    });
    sonraki.id = "qr-sonraki";
    kapat.parentElement.prepend(sonraki);
  }
  const baslik = document.querySelector(".sira-baslik h2");
  if (baslik && !$("sira-kisa-ozet")) {
    const ozet = el("p", "sira-kisa-ozet", "");
    ozet.id = "sira-kisa-ozet";
    baslik.after(ozet);
  }
}

function qrKapat() {
  $("qr-panel").classList.add("gizli");
  $("qr-yer").textContent = "";
  durum.qrBilgi = null;
}

/** "Ara" düğmesi: numara bu tarayıcıda kayıtlıysa telefonu açar (tel:). Mesaj atmaz; numara sunucuya gitmez. */
function araDugmesi(s) {
  const kayit = defter().al(s.kod);
  if (!kayit || !kayit.tel) {
    return null;
  }
  const ara = el("a", "dugme kucuk", "Ara");
  ara.href = "tel:+" + kayit.tel;
  ara.setAttribute("aria-label", "Çiftçiyi ara");
  return ara;
}

/** Yanlış dokunuşu geri alma (30 dk içinde). İki dokunuş: ilk basışta "Evet, geri al" olur. */
function geriDugmesi(s, yol) {
  if (!geriAlinabilir(s, Date.now())) {
    return null;
  }
  if (s.durum === "bitti" && !s.bitis) {
    return null;
  }
  const yagli = s.durum === "bitti" && (s.yag_kg != null || Boolean(s.dolum));
  const beklenen = { beklenen: s.durum };
  if (s.durum === "isleniyor") {
    beklenen.baslama = s.baslama;
  } else {
    beklenen.bitis = s.bitis;
  }
  if (yagli) {
    // Yanlış müşteriye basılıp yağı da yazıldıysa: silinecek yağ soruda yazar, sunucu aynı yağı görürse siler.
    beklenen.yag_sil = true;
    beklenen.eski_yag = s.yag_kg ?? null;
  }
  const b = dugme(geriAlMetni(s), "kucuk geri-al", () => {
    if (b.dataset.emin === "1") {
      delete b.dataset.emin;
      islem(yol + "geri", beklenen, geriAlMetni(s) + " · kod " + s.kod, b);
      return;
    }
    b.dataset.emin = "1";
    b.textContent = yagli ? "Yazılan yağ da silinir · evet, geri al" : "Evet, geri al";
  });
  return b;
}

/** Tablo hücresi: telefonda kart görünümü için sınıf ve etiket (data-etiket) taşır. */
function hucre(sinif, metin, etiket) {
  const td = el("td", sinif, metin === undefined || metin === null ? "" : String(metin));
  if (etiket) {
    td.dataset.etiket = etiket;
  }
  return td;
}

/** "⋯" menüsünü açar/kapar (tek satırda açık kalır). */
async function menuDegistir(id) {
  durum.menu = durum.menu === id ? null : id;
  await ciz(true);
  if (durum.menu === id) {
    document.querySelector("#tablo .islemler .menu")?.scrollIntoView({ block: "nearest" });
  }
}

/** "⋯" düğmesi: açıkken "✕" olur. aciklama, ekran okuyucuya menüde ne olduğunu söyler. */
function menuDugmesi(s, aciklama) {
  const acik = durum.menu === s.id;
  const b = dugme(acik ? "✕" : "⋯", "kucuk", () => menuDegistir(s.id));
  b.setAttribute("aria-label", acik ? "Menüyü kapat" : "Diğer işlemler: " + aciklama);
  b.setAttribute("aria-expanded", acik ? "true" : "false");
  return b;
}

/** Satırın "Düzenle" düğmesi: kasa, kilo ve isim formu satırın içinde açılır. */
function duzenleDugmesi(s) {
  return dugme("Düzenle", "kucuk destek-yasak", () => {
    durum.menu = null;
    durum.duzenle = s.id;
    ciz(true);
  });
}

/** Küçük başlıklı giriş kutusu (dolu kutuda da ne olduğu görünsün). */
function etiketli(baslik, giris) {
  const l = el("label", "mini");
  l.append(el("span", null, baslik), giris);
  return l;
}

/** "2400,5" → 2400.5 (Kilo kutusuyla aynı kural: "1.240" bin iki yüz kırktır); boş ya da geçersizse NaN. */
function kiloOku(metin) {
  return sayiOku(metin) ?? NaN;
}

/** Satır kantarla tartılmış mı (brüt ve dara ikisi de var): düzeltme brüt/dara ile yapılır, net = brüt − dara. */
function tartimliSatir(s) {
  return s.brut_kg !== null && s.brut_kg !== undefined && s.dara_kg !== null && s.dara_kg !== undefined;
}

function kiloMetni(n) {
  return String(n).replace(".", ",");
}

/** Sebep seçimi: hazır seçenekler + "Diğer"de kısa metin (yalnız Diğer seçilince görünür). */
function sebepAlanlari(s) {
  const sec = el("select");
  sec.setAttribute("aria-label", "Düzeltme sebebi, kod " + s.kod);
  const bos = el("option", null, "Seç (kilo değişirse zorunlu)");
  bos.value = "";
  sec.append(bos);
  for (const [deger, ad] of SEBEP_SECENEKLERI) {
    const o = el("option", null, ad);
    o.value = deger;
    sec.append(o);
  }
  const not = el("input");
  not.maxLength = 80;
  not.autocomplete = "off";
  not.placeholder = "Kısa açıklama";
  not.setAttribute("aria-label", "Diğer sebep açıklaması, kod " + s.kod);
  const notEtiket = etiketli("Açıklama", not);
  notEtiket.classList.add("gizli");
  const sebepTemizle = () => {
    if (!sebepNesnesi(s.id, sec.value, not.value).hata) {
      uyariKaldir("duzelt-sebep", s.id);
    }
  };
  sec.addEventListener("change", () => {
    notEtiket.classList.toggle("gizli", sec.value !== "diger");
    sebepTemizle();
  });
  not.addEventListener("input", sebepTemizle);
  return { sec, not, alanlar: [etiketli("Düzeltme sebebi", sec), notEtiket] };
}

/**
 * Kayıt düzeltme formu: isim bu bilgisayarda yeniden şifrelenir (maske de); kasa ve kilo düz gider.
 * YD17 (M1): tartılmış satırda brüt ve dara düzeltilir (net = brüt − dara). Kilo değişirse sebep zorunludur ve
 * fabrika anahtarıyla şifreli gider. Ödemesi / cari kaydı yazılmış kayıtta fark cariye ayrı düzeltme satırı olarak
 * yazılır; önce onay istenir. Kaydet'e basınca hemen "Kaydediliyor…" görünür.
 */
function duzenleFormu(s, ad, yol) {
  const form = el("form", "duzenle-form");
  const adGiris = el("input");
  adGiris.placeholder = durum.anahtar ? "İsim (boş = isimsiz)" : "İsim (anahtar yok)";
  adGiris.value = ad || "";
  adGiris.disabled = !durum.anahtar;
  adKutusuBagla(adGiris);
  adGiris.autocomplete = "off";
  adGiris.setAttribute("aria-label", "İsim, kod " + s.kod);
  const kapSec = el("select");
  const kapSecenekleri = [["kasa", "Kasa"], ["cuval", "Çuval"], ["dokme", "Dökme"]];
  const kabulAyar = durum.veri && durum.veri.ayar && durum.veri.ayar.kabul;
  if (s.kap === "box" || (kabulAyar && (kabulAyar.acik || kabulAyar.goc))) {
    kapSecenekleri.push(["box", "Box"]);
  }
  for (const [deger, ad] of kapSecenekleri) {
    const secenek = el("option", null, ad);
    secenek.value = deger;
    secenek.selected = (s.kap || "kasa") === deger;
    kapSec.append(secenek);
  }
  kapSec.setAttribute("aria-label", "Nasıl geldi, kod " + s.kod);
  const kasaGiris = el("input");
  kasaGiris.inputMode = "numeric";
  kasaGiris.value = String(s.kasa);
  kasaGiris.setAttribute("aria-label", "Adet (kasa, çuval ya da box), kod " + s.kod);
  const tartimli = tartimliSatir(s);
  const kgGiris = el("input");
  kgGiris.inputMode = "decimal";
  kgGiris.value = kiloMetni(s.kg);
  kgGiris.setAttribute("aria-label", "Kilo, kod " + s.kod);
  const brutGiris = el("input");
  brutGiris.inputMode = "decimal";
  brutGiris.value = tartimli ? kiloMetni(s.brut_kg) : "";
  brutGiris.setAttribute("aria-label", "Brüt kilo, kod " + s.kod);
  const daraGiris = el("input");
  daraGiris.inputMode = "decimal";
  daraGiris.value = tartimli ? kiloMetni(s.dara_kg) : "";
  daraGiris.setAttribute("aria-label", "Dara kilo, kod " + s.kod);
  const netYazi = el("span", "duzenle-net");
  const netGuncelle = () => {
    const net = kiloOku(brutGiris.value) - kiloOku(daraGiris.value);
    netYazi.textContent = Number.isFinite(net) && net > 0 ? "Net " + kg(Math.round(net * 100) / 100) : "Net –";
  };
  brutGiris.addEventListener("input", netGuncelle);
  daraGiris.addEventListener("input", netGuncelle);
  netGuncelle();
  const sebep = sebepAlanlari(s);
  const onayYazi = el("p", "duzenle-onay uyari gizli");
  onayYazi.setAttribute("role", "status");
  const kaydet = el("button", "ana kucuk", "Kaydet");
  kaydet.type = "submit";
  const vazgec = dugme("Vazgeç", "kucuk", () => {
    durum.duzenle = null;
    durum.kiloOnay = null;
    ciz(true);
  });
  form.append(etiketli("İsim", adGiris), etiketli("Kap", kapSec), etiketli("Adet", kasaGiris));
  if (tartimli) {
    form.append(etiketli("Brüt", brutGiris), etiketli("Dara", daraGiris), netYazi);
  } else {
    form.append(etiketli("Kilo", kgGiris));
  }
  form.append(...sebep.alanlar, onayYazi, kaydet, vazgec);
  const kaydediliyor = (acik) => {
    kaydet.disabled = acik;
    vazgec.disabled = acik;
    kaydet.textContent = acik ? "Kaydediliyor…" : "Kaydet";
    form.setAttribute("aria-busy", acik ? "true" : "false");
  };
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    if (kaydet.disabled) {
      return;
    }
    kaydediliyor(true);
    let gonderildi = false;
    try {
      gonderildi = await duzeltGonder(s, ad, yol, {
        adGiris, kapSec, kasaGiris, kgGiris, brutGiris, daraGiris, tartimli, sebep, onayYazi, kaydet,
      });
    } finally {
      if (!gonderildi && form.isConnected) {
        kaydediliyor(false);
        if (durum.kiloOnay && durum.kiloOnay.id === s.id) {
          kaydet.textContent = "Evet, kaydet";
        }
      }
    }
  });
  setTimeout(() => kasaGiris.focus(), 0);
  return form;
}

/**
 * Düzeltme formunun gönderimi. Gönderildiyse true (form kapanır); doğrulama hatası ya da onay bekliyorsa false.
 * Onay: ödemeli kayıtta ilk Kaydet farkı gösterir, aynı değerlerle ikinci Kaydet yazar.
 */
async function duzeltGonder(s, ad, yol, f) {
  const v = durum.veri;
  let kgMetni = f.kgGiris.value;
  let tartim = null;
  if (f.tartimli) {
    const brut = kiloOku(f.brutGiris.value);
    const dara = kiloOku(f.daraGiris.value);
    if (!(brut > 0) || !(dara >= 0) || !(dara < brut)) {
      mesajGoster("Brüt ve darayı yaz; dara brütten küçük olmalı.", "hata");
      return false;
    }
    tartim = { brut, dara };
    kgMetni = String(Math.round((brut - dara) * 100) / 100);
  }
  const g = await duzeltGovdesi(
    { ad: f.adGiris.value, kap: f.kapSec.value, kasa: f.kasaGiris.value, kg: kgMetni },
    ad || "",
    durum.anahtar,
    v.yaghane.kisa_ad,
    islemKimligi(),
    durum.listeHam
  );
  if (g.hata) {
    mesajGoster(g.hata, "hata");
    return false;
  }
  if (tartim && (tartim.brut !== Number(s.brut_kg) || tartim.dara !== Number(s.dara_kg))) {
    g.govde.brut_kg = tartim.brut;
    g.govde.dara_kg = tartim.dara;
  }
  const uyari = kasaUyarisi(g.govde.kasa, g.govde.kg, g.govde.kap);
  if (uyari && !onaylandiMi(durum.onay, "duzelt-" + s.id, g.govde.kasa + "|" + g.govde.kg)) {
    mesajGoster(uyari + " Doğruysa yeniden Kaydet'e bas.", "uyari");
    return false;
  }
  const kiloDegisti = Math.abs(Number(g.govde.kg) - Number(s.kg)) > 0.0001;
  let cariOzet = null;
  if (kiloDegisti) {
    const sb = sebepNesnesi(s.id, f.sebep.sec.value, f.sebep.not.value);
    if (sb.hata) {
      mesajGoster(sb.hata, "hata", { uyariKaynak: "duzelt-sebep", siraId: s.id });
      f.sebep.sec.focus();
      return false;
    }
    if (durum.veriAnahtar) {
      g.govde.sebep_sifreli = await kayitSifrele(durum.veriAnahtar, v.yaghane.kisa_ad, "olay", "sebep:" + s.id, sb.nesne);
    }
    const cari = await kiloDuzeltmeCarisi(s.id);
    if (cari.durum === "var") {
      const imza = s.id + "|" + g.govde.kg + "|" + sb.yazi;
      if (!durum.kiloCariOp || durum.kiloCariOp.imza !== imza) {
        durum.kiloCariOp = { imza, op: islemKimligi() };
      }
      const satir = await kiloDuzeltmeSatiri({
        siraId: s.id,
        siraNo: s.sira_no,
        eskiKg: Number(s.kg),
        yeniKg: Number(g.govde.kg),
        sebep: sb.yazi,
        opId: durum.kiloCariOp.op,
        ureticiId: cari.ureticiId,
        hareketler: cari.hareketler,
      });
      if (satir.hata) {
        mesajGoster(satir.hata, "hata");
        return false;
      }
      if (!durum.kiloOnay || durum.kiloOnay.id !== s.id || durum.kiloOnay.imza !== imza) {
        durum.kiloOnay = { id: s.id, imza };
        f.onayYazi.textContent = satir.onay + " Doğruysa \"Evet, kaydet\"e bas.";
        f.onayYazi.classList.remove("gizli");
        return false;
      }
      g.govde.cari_duzeltme = satir.cari;
      cariOzet = satir.hesap;
    }
  }
  durum.kiloOnay = null;
  const r = await islem(yol + "duzelt", g.govde, "Düzelt · kod " + s.kod);
  if (r && r.status === 200) {
    uyariKaldir("duzelt-sebep", s.id);
  }
  if (r && r.status === 200 && cariOzet) {
    durum.kiloCariOp = null;
    const fark = cariOzet.farkKurus;
    let ek = "kilo farkı cariye not olarak yazıldı.";
    if (fark > 0) {
      ek = "+" + tlYaz(fark) + " müşterinin carisine borç yazıldı.";
    } else if (fark < 0) {
      ek = "−" + tlYaz(-fark) + " müşterinin carisine alacak yazıldı.";
    }
    mesajGoster("Düzelt · kod " + s.kod + " · " + ek, "bilgilendirme");
    await cariOnbellekTemizle();
  } else if (r && r.status === 200) {
    mesajGoster("Kayıt güncellendi · Sıra " + s.sira_no + " · kod " + s.kod + ".", "bilgilendirme");
  } else if (r && r.status === 409 && r.body && r.body.hata === "CARI_DUZELTME_GEREKLI" && !document.documentElement.classList.contains("yeni-panel")) {
    mesajGoster("Bu kaydın ödemesi alınmış: kilo düzeltmesini \"Yeni panel görünümü\"nde (kasa açıkken) yap; fark orada cariye yazılır.", "uyari");
  }
  return true;
}

function islemHucresi(s, ilk, son, ad) {
  const td = el("td", "islem-h");
  const kutu = el("div", "islemler");
  td.append(kutu);
  const yol = "/api/yaghane/sira/" + s.id + "/";
  if (durum.duzenle === s.id && s.durum !== "iptal") {
    kutu.append(duzenleFormu(s, ad, yol));
    return td;
  }
  if (kantarSatirFormuAcikMi(s.id)) {
    kutu.append(kantarSatirFormuGetir(s, ad));
    return td;
  }
  const menu = el("div", "menu");
  if (s.durum === "sirada") {
    const baslat = hatDugmesi(dugme(durum.veri.goz ? "Havuza al" : "Başlat", "ana kucuk", () => {
      baslatYap(s, baslat);
    }));
    baslat.classList.add("baslat");
    kutu.append(baslat, menuDugmesi(s, "sırayı değiştir, QR, fiş, düzenle, ara, iptal"));
    // Sadece açık menünün ikincil düğmelerini ve fiş bilgisini oluştur.
    if (durum.menu === s.id) {
      const tasima = el("details", "tasima");
      tasima.append(el("summary", "", "Sırayı değiştir"));
      const yukari = dugme("↑ Yukarı taşı", "kucuk", () => tasiYap(s, "yukari", yukari));
      yukari.disabled = ilk;
      const asagi = dugme("↓ Aşağı taşı", "kucuk", () => tasiYap(s, "asagi", asagi));
      asagi.disabled = son;
      tasima.append(yukari, asagi);
      menu.append(tasima);
      const satirBilgi = { siraNo: s.sira_no, kod: s.kod, kap: s.kap, kasa: s.kasa, kg: s.kg, zaman: s.gelis, ad, token: s.token, bidon_adet: s.bidon_adet, bidon_lt: s.bidon_lt, yag_kg: s.yag_kg, brut_kg: s.brut_kg, dara_kg: s.dara_kg, duzeltme_no: Number(s.duzeltme_no || 0) };
      menu.append(dugme("QR göster", "kucuk", () => qrGoster(satirBilgi)), dugme("Fiş yazdır", "kucuk", () => fisBas(satirBilgi)));
      menu.append(duzenleDugmesi(s));
      if (!s.gecici && durum.veri.ayar?.bidonlar && !durum.veri.destek) menu.append(kapDuzelt(s,durum.veri.ayar.bidonlar,async()=>{
        await yukle();
        mesajGoster("Bidonlar kaydedildi.");
      }));
      const ekranAd = ekranAdDugmesi(s, yol);
      if (ekranAd) {
        menu.append(ekranAd);
      }
      const ara = araDugmesi(s);
      if (ara) {
        menu.append(ara);
      }
      const iptalSatir = el("div", "menu-iptal-satir");
      const sor = dugme("Sırayı iptal et", "kucuk tehlike destek-yasak", () => {
        if (iptalSatir.childElementCount > 1) {
          iptalSatir.replaceChildren(sor);
          sor.classList.add("tehlike");
          sor.textContent = "Sırayı iptal et";
          return;
        }
        sor.classList.remove("tehlike");
        sor.textContent = "Vazgeç";
        const soruldu = Date.now();
        const kisi = ad || s.kod;
        const soru = el("p", null, "Sıra " + s.sira_no + " · " + kisi + " iptal edilsin mi?");
        const iptal = dugme("Evet, iptal et", "kucuk tehlike destek-yasak", (olay) => {
          // Kaydırma ikinci tıklamayı onay düğmesinin üzerine getirebilir.
          if (olay.isTrusted && Date.now() - soruldu < ONAY_KORUMA_MS) {
            return;
          }
          if (iptal.dataset.emin === "1") {
            delete iptal.dataset.emin;
            islem(yol + "iptal", { beklenen: s.durum }, "İptal · kod " + s.kod, iptal);
          }
        });
        iptalSatir.append(soru, iptal);
        iptal.dataset.emin = "1";
        iptalSatir.scrollIntoView({ block: "nearest" });
      });
      iptalSatir.append(sor);
      menu.append(iptalSatir);
    }
  }
  if (s.durum === "isleniyor") {
    // YD17.1 (E1): Olağan görünümde "Bitti" yalnız bitirir (Bitenler'e götürmez); yağ Bitenler'deki "Yağ yaz" ile girilir.
    // "Bitti · yağı yaz" Büyük düğmeli ekranda ve Gösterge hat kutusunda kalır. K7: düğme basılınca hemen kilitlenir.
    const bitti = hatDugmesi(dugme("Sıkımı bitir", "ana kucuk", () => bittiYapBildir(s, bitti)));
    bitti.classList.add("bitir");
    kutu.append(bitti);
    const geri = geriDugmesi(s, yol);
    if (geri) {
      kutu.append(geri);
    }
    kutu.append(menuDugmesi(s, "düzenle, ara"));
    menu.append(duzenleDugmesi(s));
    const ekranAd = ekranAdDugmesi(s, yol);
    if (ekranAd) {
      menu.append(ekranAd);
    }
    const ara = araDugmesi(s);
    if (ara) {
      menu.append(ara);
    }
  }
  if (s.durum === "bitti") {
    if (durum.acik === s.id) {
      kutu.append(yagFormu(s, yol));
      return td;
    }
    if (s.yag_kg && !s.teslim) {
      const teslim = dugme("Teslim et", "ana kucuk destek-yasak", () => teslimEt(s, yol, teslim));
      teslim.classList.add("teslim-et");
      kutu.append(teslim);
    }
    if (!s.teslim) {
      const hedef = s.yag_kg ? menu : kutu;
      hedef.append(dugme(s.yag_kg ? "Yağı düzelt" : "Yağ yaz", "kucuk destek-yasak", () => {
        durum.menu = null;
        durum.acik = s.id;
        ciz(true);
      }));
    }
    if (s.yag_kg) {
      kutu.append(dugme("Fiş yazdır", "kucuk", () => sonucFisBas(s, ad)));
    }
    const parasiz = parasizTeslimDugmesi(s, yol);
    if (parasiz) {
      kutu.append(parasiz);
    }
    const geri = s.teslim ? teslimGeriDugmesi(s, yol) : geriDugmesi(s, yol);
    if (geri && !parasiz) {
      menu.append(geri);
    }
    const diger = menuDugmesi(s, "yağ, kilo, isim ve geri alma");
    diger.textContent = durum.menu === s.id ? "Kapat" : "Diğer işlemler";
    kutu.append(diger);
    const duzenle = duzenleDugmesi(s);
    duzenle.textContent = "Kilo / isim düzelt";
    menu.append(duzenle);
  }
  if (s.durum === "iptal") {
    const geri = geriDugmesi(s, yol);
    if (geri) {
      kutu.append(geri);
    }
  }
  const kantarDugme = kantarSatirDugmesi(s, ad);
  if (kantarDugme) {
    kutu.append(kantarDugme);
  }
  const ayrintiDugme = kabulAyrintiDugmesi(s);
  if (ayrintiDugme) {
    kutu.append(ayrintiDugme);
  }
  if (durum.menu === s.id && menu.childNodes.length) {
    kutu.append(menu);
  }
  return td;
}

/** Biten müşterinin çıkan yağı (fabrikanın biriminde) ve isteğe bağlı asidi (yazma ya da düzeltme). */
function yagFormu(s, yol) {
  const birimAdi = durum.veri.ayar.yag_birimi === "kg" ? "kg" : "litre";
  const form = el("form", "islemler");
  const giris = el("input", "yag-giris");
  giris.inputMode = "decimal";
  giris.placeholder = "yağ " + birimAdi;
  giris.setAttribute("aria-label", "Çıkan yağ (" + birimAdi + "), kod " + s.kod);
  if (s.yag_kg) {
    giris.value = String(s.yag_kg).replace(".", ",");
  }
  const asitKutu = el("input", "asit-giris");
  asitKutu.inputMode = "decimal";
  asitKutu.placeholder = "asit (boş olabilir)";
  asitKutu.setAttribute("aria-label", "Asit, kod " + s.kod);
  if (s.asit !== null && s.asit !== undefined) {
    asitKutu.value = String(s.asit).replace(".", ",");
  }
  const kaydet = el("button", "ana kucuk", "Kaydet");
  kaydet.type = "submit";
  form.append(giris, asitKutu, kaydet, dugme("Vazgeç", "kucuk", () => {
    durum.acik = null;
    ciz(true);
  }));
  setTimeout(() => {
    if (giris.isConnected) {
      giris.focus();
    }
  }, 0);
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const yag = sayiOku(giris.value) ?? NaN;
    if (!Number.isFinite(yag) || yag <= 0 || yag > Number(s.kg)) {
      mesajGoster(yagSinirMetni(birimAdi, s.kg), "hata");
      return;
    }
    const asit = asitGirdisi(asitKutu.value);
    if (asit === undefined) {
      mesajGoster("Asit 0 ile 10 arasında olmalı (örn. 0,2).", "hata");
      return;
    }
    const uyari = yagUyarisi(s.kg, yag);
    if (uyari && !onaylandiMi(durum.onay, "yag-" + s.id, String(yag))) {
      mesajGoster(uyari + " Doğruysa yeniden Kaydet'e bas.", "uyari");
      return;
    }
    const aktifEl = document.activeElement;
    if (aktifEl && form.contains(aktifEl) && typeof aktifEl.blur === "function") {
      aktifEl.blur();
    }
    const veri = { yag_kg: yag, asit, bitis: s.bitis, eski_yag: s.yag_kg ?? null, kg: s.kg };
    const r = await islem(yol + "yag", veri, "Yağ · kod " + s.kod, kaydet);
    if (r?.status >= 200 && r.status < 300 && !s.teslim) {
      const ek = {
        uyariKaynak: "yag-kaydi",
        siraId: s.id,
        teslimAc: () => {
          uyariKaldir("yag-kaydi", s.id);
          const guncel = durum.veri.sira.find(x => x.id === s.id);
          if (!guncel || guncel.teslim || !guncel.yag_kg) {
            mesajGoster("Sıra değişti. Listeyi kontrol edin.", "uyari");
            return;
          }
          if (durum.veri.ayar.kasa_acik) {
            teslimEt(guncel, yol);
          } else {
            window.location.hash = "#bitenler";
            $("bitenler").open = true;
            requestAnimationFrame(() => {
              const hedef = document.querySelector('#biten-tablo [data-sira-id="' + s.id + '"] .teslim-et');
              hedef?.focus();
            });
          }
        },
      };
      const kisi = siradakiAd(s.id) || "Kod " + s.kod;
      mesajGoster(kisi + " · " + yagMiktar(yag, birimAdi) + " kaydedildi.", "bilgilendirme", ek);
    }
  });
  return form;
}

/**
 * Tabloyu yeniden çizer. Otomatik yenileme (zorla=false), yağ kutusuna yazılırken tabloyu bozmaz.
 * Düğmeyle açma/kapama zorla=true çağırır: yoksa basılan düğme tabloda odakta kaldığı için çizim atlanıyor,
 * "Yağ yaz" formu hiç açılmıyordu.
 */
async function ciz(zorla = false, cariDegisti = false) {
  zorla = Boolean(zorla || durum.zorlaCiz);
  durum.zorlaCiz = false;
  const v = durum.veri;
  if (!v || durum.kantarCihazi || !$("tablo")) {
    return;
  }
  if ($("fabrika")) {
    $("fabrika").textContent = v.yaghane.ad;
  }
  if ($("y-ad-gizli-kutu")) {
    $("y-ad-gizli-kutu").classList.toggle("gizli", !v.ayar.ad_gizli);
  }
  yeniKoyGoster();
  yeniBoxGuncelle();
  if ($("tarih")) {
    const rolYazi = patronOturumuMu(v) ? "patron" : v.ben.rol || "ofis";
    $("tarih").textContent = new Date(v.simdi).toLocaleDateString("tr-TR", { day: "numeric", month: "long", weekday: "long", timeZone: "Europe/Istanbul" }) + " · " + v.ben.kullanici_adi + " (" + rolYazi + ")";
  }
  if ($("bekleyen")) {
    $("bekleyen").textContent = v.ozet.bekleyen + " kişi";
  }
  if ($("isleniyor-sayi")) {
    $("isleniyor-sayi").textContent = v.sira.filter((s) => s.durum === "isleniyor").length + " kişi";
  }
  if ($("bekleyen-kg")) {
    $("bekleyen-kg").textContent = kg(v.ozet.bekleyen_kg);
  }
  if ($("sira-kisa-ozet")) {
    $("sira-kisa-ozet").textContent = v.ozet.bekleyen
      ? v.ozet.bekleyen + " kişi bekliyor · " + kg(v.ozet.bekleyen_kg) + (v.ozet.biter ? " · Tahmini bitiş " + v.ozet.biter : "")
      : "";
  }
  if ($("islenen")) {
    $("islenen").textContent = kg(v.ozet.islenen_kg);
  }
  if ($("cikan-yag")) {
    $("cikan-yag").textContent = v.ozet.yag_kg ? yagMiktar(v.ozet.yag_kg, v.ayar.yag_birimi) : "–";
  }
  if ($("biter")) {
    $("biter").textContent = v.ozet.biter ? "~" + v.ozet.biter : (v.ayar.duraklama ? "duraklatıldı" : "–");
  }
  // Duraklat bandı yalnız durum değişince yeniden çizilir (iki dokunuşlu düğme yenilemede sıfırlanmasın).
  const duraklaYer = $("durakla-yer");
  if (duraklaYer) {
    const durakOnayAcik = Boolean(duraklaYer.querySelector('[data-emin="1"]'));
    if (!durakOnayAcik && (durum.sonDuraklama !== v.ayar.duraklama || !duraklaYer.childNodes.length && !v.ayar.duraklama)) {
      durum.sonDuraklama = v.ayar.duraklama;
      duraklamaCiz($("durakla-bant"), duraklaYer, v.ayar.duraklama, yukle, mesajGoster);
    }
  }
  if ($("isabet-deger")) {
    $("isabet-deger").textContent = isabetMetni(v.isabet);
  }
  if ($("istek")) {
    $("istek").textContent = "Bugünkü API isteği: " + v.istek_bugun.toLocaleString("tr-TR") + " / " + UCRETSIZ_SINIR.toLocaleString("tr-TR") + " (ücretsiz plan, UTC gün)";
  }
  const ms = d.getItem("zs_giris_ms");
  if ($("giris-suresi")) {
    $("giris-suresi").textContent = ms ? "Son giriş süresi (bu tarayıcıda, şifre özeti + ağ): " + ms + " ms" : "";
  }
  if ($("ayar-form")) {
    // kullanıcı yazarken ya da değiştirip kaydetmediyse ayar alanlarına dokunulmaz (YD39)
    if (!(document.activeElement && document.activeElement.closest && document.activeElement.closest("#ayar-form"))) {
      const sayi = (n) => (n === null || n === undefined ? "" : String(n).replace(".", ","));
      ayarDoldur($("kapasite"), v.ayar.kapasite_kg_saat);
      ayarDoldur($("baslangic"), v.ayar.gun_baslangic);
      ayarDoldur($("yag-birimi"), v.ayar.yag_birimi === "kg" ? "kg" : "litre");
      ayarDoldur($("ucret-kg"), sayi(v.ayar.ucret_kg));
      ayarDoldur($("hak-orani"), sayi(v.ayar.hak_orani));
    }
  }
  const odak = document.activeElement;
  const yaziOdak = odak && (odak.tagName === "INPUT" || odak.tagName === "SELECT" || odak.tagName === "TEXTAREA") && odak.closest;
  // YD17.1 (E1): açık form / menü / onay hangi tablodaysa yalnız o tablo bekler; Bitenler'de yağ kutusu açıkken
  // Canlı sıraya yeni gelen müşteri yine görünür (eskiden iki tablo birden donuyordu).
  let kantarSatir = null;
  if (kantarSatirFormuVarMi()) {
    const ks = v.sira.find((s) => kantarSatirFormuAcikMi(s.id));
    kantarSatir = ks ? ks.id : -1;
  }
  const kilit = cizimKilitleri({
    sira: v.sira,
    acik: durum.acik,
    duzenle: durum.duzenle,
    menu: durum.menu,
    kantarSatir,
    onay: { aktif: Boolean(document.querySelector('#tablo [data-emin="1"]')), biten: Boolean(document.querySelector('#biten-tablo [data-emin="1"]')) },
    odak: { aktif: Boolean(yaziOdak && odak.closest("#tablo")), biten: Boolean(yaziOdak && odak.closest("#biten-tablo")) },
  });
  if (!zorla && kilit.aktif && kilit.biten) {
    return;
  }
  if ($("ara")) {
    const plakali = Boolean(v.ayar.kantar_acik || (v.ayar.kabul && v.ayar.kabul.acik));
    $("ara").placeholder = plakali ? "Kod, sıra no, isim ya da plaka ara" : "Kod, sıra no ya da isim ara";
  }
  const adlar = await Promise.all(v.sira.map(gorunenAd));
  if (v !== durum.veri) {
    return;
  }
  const adMap = new Map(v.sira.map((s, i) => [s.id, adlar[i]]));
  durum.adMap = adMap;
  const oncekiKoyler = durum.koyler;
  durum.ortakAdlar = new Set();
  durum.koyler = v.destek ? new Map() : siraKoyleri(v.sira, adlar, durum.ortakAdlar);
  const gorunen = !durum.ara.trim() ? v.sira : v.sira.filter((s) => aramaEslesir(s, adMap.get(s.id), durum.ara, kantarPlakasi(s)));
  const aktifler = siraSec(gorunen);
  // Bitenler sıra numarasına göre, yeniden eskiye (en son gelen üstte).
  const bitenler = gorunen
    .filter((s) => s.durum === "bitti" || s.durum === "iptal")
    .sort((a, b) => Number(b.sira_no || 0) - Number(a.sira_no || 0));
  // Cari çözülünce aynı bekleme listesini ikinci kez kurma. Üretici adı
  // değişebileceğinden görünen kimlik ve adların tamamını karşılaştır.
  const son = durum.aktifCizim;
  const ayni = cariDegisti && son?.veri === v && son.secim === secim && son.ara === durum.ara &&
    aktifler?.length === son.satirlar?.length && aktifler?.every((s, i) =>
      s.durum !== "bitti" && s === son.satirlar[i] && oncekiKoyler?.get(s.id) === durum.koyler.get(s.id) && adMap.get(s.id) === son.adlar.get(s.id));
  if (zorla || (!kilit.aktif && !ayni)) {
    aktifTablo(aktifler, adMap, v);
    durum.aktifCizim = { veri: v, secim, ara: durum.ara, satirlar: aktifler, adlar: adMap };
  }
  if (zorla || !kilit.biten) {
    bitenTablo(bitenler, adMap);
  }
  const eslesenAktif = gorunen.filter(x => x.durum === "sirada" || x.durum === "isleniyor");
  const sonuc = $("ara-sonuc");
  const eskiUreticiler = $("ara-ureticiler");
  if (eskiUreticiler) {
    eskiUreticiler.remove();
  }
  const aramaDolu = Boolean(durum.ara.trim());
  if (aramaDolu) {
    document.documentElement.dataset.aramaAktif = "1";
  } else {
    delete document.documentElement.dataset.aramaAktif;
  }
  if (aramaDolu) {
    sonuc.textContent = "";
    const yeniPanel = document.documentElement.classList.contains("yeni-panel");
    const aktifSayfa = document.documentElement.dataset.sayfa;
    const yeniAcik = document.documentElement.classList.contains("v6-yeni-acik");
    const ureticiOzet = eskiMusteriOneriOzeti(ureticiListesiAl(), durum.ara, 4);
    const bulunanUreticiler = ureticiOzet.satirlar;
    let yeniSiraKutu = null;
    if (!gorunen.length && !bulunanUreticiler.length) {
      sonuc.textContent = "Eşleşen müşteri yok.";
    } else {
      if (gorunen.length && !yeniAcik) {
        const detay = [];
        if (eslesenAktif.length) {
          detay.push(eslesenAktif.length + " sırada");
        }
        if (bitenler.length) {
          detay.push(bitenler.length + " biten");
        }
        sonuc.append(el("span", null, gorunen.length + " eşleşme (" + detay.join(", ") + ")"));
        if (yeniPanel) {
          if (aktifSayfa === "sira" && !eslesenAktif.length && bitenler.length) {
            const git = el("a", "mesaj-eylem", "Bitenler'e git →");
            git.href = "#bitenler";
            sonuc.append(" ", git);
          } else if ((aktifSayfa === "bitenler" || aktifSayfa === "teslim") && !bitenler.length && eslesenAktif.length) {
            const git = el("a", "mesaj-eylem", "Canlı sıraya git →");
            git.href = "#sira";
            sonuc.append(" ", git);
          }
        }
      }
      if (bulunanUreticiler.length) {
        const kutu = el("div", "ara-ureticiler");
        kutu.id = "ara-ureticiler";
        for (const u of bulunanUreticiler) {
          const satir = el("span", "ara-uretici-oge");
          const etiket = u.ad + (u.koy ? " (" + u.koy + ")" : "");
          satir.append(el("strong", null, etiket));
          const yeniBtn = dugme("Yeni sıra ver", "kucuk ara-yeni-sira", () => {
            if ($("ara")) {
              $("ara").value = "";
            }
            durum.ara = "";
            ciz(true);
            yeniMusteriFormuAc({ id: u.id, ad: u.ad, koy: u.koy || "" });
          });
          yeniBtn.dataset.ureticiId = String(u.id);
          satir.append(yeniBtn);
          if (yeniPanel) {
            const kart = el("a", "mesaj-eylem", "Kart →");
            kart.href = "#uretici/" + u.id;
            satir.append(kart);
          }
          kutu.append(satir);
        }
        if (ureticiOzet.fazlaMetni) {
          kutu.append(el("span", "ara-uretici-fazla", ureticiOzet.fazlaMetni));
        }
        yeniSiraKutu = kutu;
      } else if (bitenler.length) {
        const ilkBiten = bitenler[0];
        const ilkAd = adMap.get(ilkBiten.id) || "";
        if (ilkAd) {
          const kutu = el("div", "ara-ureticiler");
          kutu.id = "ara-ureticiler";
          const yeniBtn = dugme("Yeni sıra ver", "kucuk ara-yeni-sira", () => {
            if ($("ara")) {
              $("ara").value = "";
            }
            durum.ara = "";
            ciz(true);
            yeniMusteriFormuAc({ id: ilkBiten.uretici_id || null, ad: ilkAd, koy: "" });
          });
          kutu.append(yeniBtn);
          yeniSiraKutu = kutu;
        }
      }
    }
    if (yeniSiraKutu) {
      if (yeniPanel && aktifSayfa === "sira" && !yeniAcik && $("tablo") && $("tablo").closest(".tablo-kutu")) {
        $("tablo").closest(".tablo-kutu").after(yeniSiraKutu);
      } else if (yeniPanel && (aktifSayfa === "teslim" || aktifSayfa === "bitenler") && $("bitenler")) {
        $("bitenler").after(yeniSiraKutu);
      } else {
        sonuc.append(yeniSiraKutu);
      }
    }
    sonuc.classList.toggle("gizli", sonuc.childNodes.length === 0);
    // Aranan müşteri bitmişse bitenler kendiliğinden açılır.
    if (bitenler.length) {
      $("bitenler").open = true;
    }
  } else {
    sonuc.classList.add("gizli");
  }
}

function adHucresi(s, ad) {
  // YD9: destek oturumunda isim "(gizli)" görünür (destek görevlisinde fabrika anahtarı yoktur).
  const td = hucre("ad", adGosterimi(ad, Boolean(s.ad_sifreli)));
  if (durum.koyler.has(s.id)) {
    td.append(el("small", "sira-koy", durum.koyler.get(s.id)));
  }
  return td;
}

function durumHucresi(s) {
  const td = hucre("durum-h", "", "Durum");
  td.append(...durumEtiketleri(s));
  // YD3: havuz okutmasında seçilen havuz / malaksör gözü (yalnız işlenirken ve seçildiyse).
  const yer = s.durum === "isleniyor" ? (durum.veri.goz ? gozYeri(s, durum.veri.goz) : yerYazisi(s)) : "";
  if (yer) {
    td.append(el("div", "sira-yer", yer));
  }
  return td;
}

/** YD41: ayarlar okunmadan boş kutuya yazılıp yanlış değer kaydedilmesin. */
function ayarlarHazir(hazir) {
  const form = $("ayar-form");
  if (!form || !form.querySelectorAll || durum.ayarlarHazir === hazir) {
    return;
  }
  durum.ayarlarHazir = hazir;
  const kap = form.closest('[data-sayfa="ayarlar"]') || form;
  kap.inert = !hazir;
  kap.setAttribute("aria-busy", String(!hazir));
  kap.classList.toggle("ayar-bekliyor", !hazir);
}

let secim = "Tümü";

/** YD50: yeni eklenen müşteri eski arama ya da süzgeç yüzünden listede kaybolmasın. */
function siraSuzgeciSifirla() {
  secim = "Tümü";
  durum.ara = "";
  $("ara").value = "";
}

function siraSec(liste) {
  const hazir = !durum.cevrimdisi && cariV6Durumu() === "hazir";
  const gruplar = siraGruplari(liste, hazir ? siraOdemeRozetleri : null);
  for (const b of $("sira-sec").children) {
    const ad = b.dataset.filtre;
    const grup = gruplar[ad];
    b.disabled = !grup;
    b.title = grup ? "" : "Ödeme bilgisi doğrulanamadı";
    b.textContent = ad + " · " + (grup ? grup.length : "—");
    b.setAttribute("aria-pressed", String(ad === secim));
  }
  $("ara-sil").classList.toggle("gizli", !durum.ara);
  return gruplar[secim];
}

function siraAraclari() {
  document.body.classList.add("ofis40");
  const baslik = document.querySelector(".sira-baslik");
  const grup = el("div");
  grup.id = "sira-sec";
  grup.setAttribute("role", "group");
  grup.setAttribute("aria-label", "Sırayı süz");
  baslik.append(grup);
  const gorunum = el("button", "kucuk", "Kompakt");
  gorunum.id = "yogunluk";
  const temizle = el("button", "kucuk gizli", "Aramayı temizle");
  temizle.id = "ara-sil";
  const yardim = el("button", "kucuk", "?");
  yardim.id = "tuslar";
  yardim.title = "Klavye kısayolları";
  yardim.setAttribute("aria-label", "Klavye kısayolları");
  for (const tus of [gorunum, temizle, yardim]) {
    tus.type = "button";
    baslik.append(tus);
  }
  for (const ad of SIRA_FILTRELERI) {
    const b = dugme(ad, "kucuk", () => {
      if (document.querySelector("#tablo form")) {
        mesajGoster("Önce açık satırı kaydedin veya kapatın.", "uyari");
        return;
      }
      secim = ad;
      ciz();
    });
    b.dataset.filtre = ad;
    grup.append(b);
  }
  temizle.onclick = () => {
    $("ara").value = "";
    $("ara").dispatchEvent(new Event("input"));
    $("ara").focus();
  };
  const yogunluk = ac => {
    document.documentElement.classList.toggle("kompakt", ac);
    gorunum.textContent = ac ? "Normal" : "Kompakt";
    gorunum.setAttribute("aria-label", ac ? "Normal görünüme geç" : "Kompakt görünüme geç");
  };
  yogunluk(d.getItem("zd_kompakt") === "1");
  gorunum.onclick = () => {
    const ac = !document.documentElement.classList.contains("kompakt");
    yogunluk(ac);
    try {
      d.setItem("zd_kompakt", ac ? "1" : "0");
    } catch {
      mesajGoster("Görünüm yalnız bu oturumda değişti.", "uyari");
    }
  };
  yardim.onclick = () => ofisSor("Yeni panel · F2 Yeni müşteri · / Ara\nAlt + Shift ile birlikte\n3 Canlı sıra · 4 Kantar · 6 Teslim · 7 Üreticiler · 8 Veresiye\nEsc Açık pencereyi kapatır.", "Anladım");
}

function teslimBaglantisi(s) {
  const td = el("td", "islem-h");
  const a = el("a", "dugme", "Bitenlerde göster");
  a.href = "#bitenler";
  a.onclick = () => {
    $("bitenler").open = true;
    requestAnimationFrame(() => {
      document.querySelector('#biten-tablo tr[data-sira-id="' + s.id + '"]')?.scrollIntoView({ block: "center" });
    });
  };
  td.append(a);
  return td;
}

/** YD46: Liste yenilenmeden önce tablo içindeki odaklanan satır/düğmeyi kaydeder. */
function tabloOdakKaydet(tablo) {
  const aktif = document.activeElement;
  if (!aktif || !tablo || !tablo.contains(aktif)) {
    return null;
  }
  const tr = aktif.closest("tr[data-sira-id]");
  if (!tr) {
    return null;
  }
  if (aktif.tagName !== "BUTTON" && aktif.tagName !== "A") {
    return null;
  }
  const anahtar = aktif.dataset.odak || aktif.getAttribute("aria-label") || aktif.textContent.trim();
  return { siraId: tr.dataset.siraId, anahtar };
}

/** YD46: Liste yenilenince klavye odağını aynı işin aynı düğmesine geri verir; iş yoksa odak arama kutusuna gider. */
function tabloOdakYukle(tablo, kayit) {
  if (!kayit || !tablo) {
    return;
  }
  const tr = tablo.querySelector('tr[data-sira-id="' + kayit.siraId + '"]');
  if (tr) {
    const adaylar = [...tr.querySelectorAll("button, a")];
    const hedef = adaylar.find((e) => (e.dataset.odak || e.getAttribute("aria-label") || e.textContent.trim()) === kayit.anahtar);
    if (hedef && !hedef.disabled) {
      hedef.focus({ preventScroll: true });
      return;
    }
    // Düğme değiştiyse (Başlat → Sıkımı bitir) odak satırda kalır: ikinci Enter başka işlemi başlatmasın.
    tr.tabIndex = -1;
    tr.focus({ preventScroll: true });
    return;
  }
  const ara = $("ara");
  if (ara && !ara.disabled) {
    ara.dataset.programOdak = "1";
    ara.focus({ preventScroll: true });
  }
}

/** Açık sıra: işlenenler ve sıradakiler. Takılı "İşleniyor" turuncu ve üstte toplu uyarı. */
function aktifTablo(aktifler, adMap, v) {
  const tablo = $("tablo");
  const odakKayit = tabloOdakKaydet(tablo);
  const kap = tablo.closest(".tablo-kutu");
  const konum = tablo.childElementCount ? kap.scrollTop : 0;
  const parca = document.createDocumentFragment();
  const sirada = v.sira.filter((s) => s.durum === "sirada");
  const kapasite = v.ayar.kapasite_kg_saat;
  let takiliSayi = 0;
  for (const s of aktifler || []) {
    const tr = el("tr");
    // YD19.5 (1): aramadan "Canlı sırada göster" bu satırı bulur (iç kimlik; kişisel veri değil).
    tr.dataset.siraId = String(s.id);
    const ad = adMap.get(s.id);
    let tahmini = v.goz && s.durum === "isleniyor" ? "–" : "";
    if (s.durum === "sirada" && s.tahmini) {
      tahmini = "~" + s.tahmini;
    }
    if (s.durum === "isleniyor" && s.tahmini) {
      tahmini = s.tahmini;
    }
    // Duraklamada takılı uyarısı verilmez: makine zaten durdu, devamda başlama kaydırılır.
    const takili = v.goz || v.ayar.duraklama ? 0 : takiliDakika(s, kapasite, v.simdi);
    if (takili) {
      takiliSayi += 1;
      tr.className = "takili";
      tahmini = "⚠ " + takili + " dk'dır işleniyor · bitti mi?";
    }
    const ilk = s === sirada[0];
    const son = s === sirada[sirada.length - 1];
    tr.append(
      hucre("no", s.sira_no),
      adHucresi(s, ad),
      hucre("bilgi-h", s.kod, "Kod"),
      hucre("bilgi-h tartim-h", tartimYazi(s.kap, s.kasa, s.kg), "Tartım"),
      hucre("bilgi-h", saat(s.gelis), "Geliş"),
      hucre("bilgi-h tahmin-h", tahmini, s.durum === "isleniyor" ? "Tahmini bitiş" : "Tahmini"),
      durumHucresi(s),
      s.durum === "bitti" ? teslimBaglantisi(s) : islemHucresi(s, ilk, son, ad)
    );
    const tartim = tr.querySelector("td.tartim-h");
    kantarSatirBilgisi(s, tartim);
    kabulSatirBilgisi(s, tartim);
    parca.append(tr);
    const ayrinti = kabulAyrintiSatiri(s, 8);
    if (ayrinti) {
      parca.append(ayrinti);
    }
  }
  const takiliKutu = $("takili-uyari");
  if (takiliSayi) {
    takiliKutu.textContent = takiliSayi + " müşteri " + "uzun süredir “İşleniyor” görünüyor. Bittiyse “Sıkımı bitir”e bas; "
      + "yoksa sıradakilere yanlış saat gider.";
    takiliKutu.classList.remove("gizli");
  } else {
    takiliKutu.classList.add("gizli");
  }
  if (!aktifler?.length) {
    const tr = el("tr");
    const td = el("td", "not", !aktifler ? "Ödeme bilgisi doğrulanamadı." : durum.ara.trim() || secim !== "Tümü" ? "Bu seçimle eşleşen kayıt yok." : "Şu an sırada bekleyen ya da işlenen yok.");
    td.colSpan = 8;
    tr.append(td);
    parca.append(tr);
  }
  tablo.replaceChildren(parca);
  if (konum) {
    kap.scrollTop = konum;
  }
  tabloOdakYukle(tablo, odakKayit);
}

/** Bitenler ve iptaller (katlanır bölüm): bugünküler üstte, eski günler "Önceki günler" grubunda tarihle. */
function bitenTablo(bitenler, adMap) {
  const tablo = $("biten-tablo");
  const odakKayit = tabloOdakKaydet(tablo);
  tablo.textContent = "";
  let yagsiz = 0;
  const bugun = durum.veri ? durum.veri.gun : null;
  const baslangic = durum.veri && durum.veri.ayar ? durum.veri.ayar.gun_baslangic : "05:00";
  // YD19.3: gruplar ve tarihler bitiş gününe göre; geliş günü farklıysa "geliş 20.12" notu.
  const { bugunkuler, oncekiler } = bitenleriGrupla(bitenler, bugun, baslangic);
  const satirEkle = (s) => {
    const tr = el("tr");
    tr.dataset.siraId = String(s.id);
    // YD23: Teslim süzgeci (yağı hazır / yazılmamış) satırı bu işaretle gizler.
    if (s.durum === "bitti") {
      tr.dataset.yag = Number(s.yag_kg) > 0 ? "hazir" : "yagsiz";
    }
    const ad = adMap.get(s.id);
    let sonuc = "iptal edildi";
    let sinif = "bilgi-h sonuc-yok";
    if (s.durum === "bitti" && s.yag_kg) {
      if (s.teslim) {
        sonuc = bitenTeslimOzeti(s, durum.veri.ayar.yag_birimi, siraOdemeDurumu(s, { destek: destekModu() }));
      } else {
        sonuc = sonucOzeti(s, durum.veri.ayar.yag_birimi);
      }
      sinif = "bilgi-h";
      // YD19.4 (B2): darası alınmamışsa ücret brüt kiloyla hesaplandı.
      if (darasizMi(s) && sonuc.includes("ücret ")) {
        sonuc += " (" + darasizNotuSayi(1) + ")";
      }
    } else if (s.durum === "bitti") {
      sonuc = "yağ yazılmadı";
      yagsiz += 1;
    }
    const t = bitenTarihYazilari(s, bugun, baslangic, saat);
    const gelisYazi = t.gelis;
    // YD19.4 (C1): bugün biten (önceki gün gelmiş) iş "bugün 09:09 · geliş 20.12".
    const bitisYazi = bitisSatirYazisi(t);
    // İki sayfa aynı tabloyu kullanır. Sekme değişimi tabloyu yeniden çizmek zorunda değil.
    const ortakHucre = (tip, uzun, kisa, etiket) => {
      const td = hucre(tip, "", etiket);
      if (s.durum !== "bitti" || s.teslim || uzun === kisa) {
        td.textContent = uzun;
      } else {
        td.append(el("span", "biten-uzun", uzun), el("span", "panel-teslim-kisa", kisa));
      }
      return td;
    };
    tr.append(
      hucre("no", s.sira_no),
      adHucresi(s, ad),
      hucre("bilgi-h", s.kod, "Kod"),
      hucre("bilgi-h tartim-h", tartimYazi(s.kap, s.kasa, s.kg), "Tartım"),
      ortakHucre("bilgi-h", gelisYazi, t.gelis.replace(" · ", " "), t.gelisTarih ? "Tarih / Geliş" : "Geliş"),
      ortakHucre("bilgi-h", bitisYazi, t.bitis.replace(" · ", " "), "Bitiş"),
      ortakHucre(sinif, sonuc, teslimKisaSonuc(s, durum.veri.ayar.yag_birimi, destekModu()), "Sonuç"),
      durumHucresi(s),
      islemHucresi(s, false, false, ad)
    );
    const tartim = tr.querySelector("td.tartim-h");
    kantarSatirBilgisi(s, tartim);
    kabulSatirBilgisi(s, tartim);
    tablo.append(tr);
    const ayrinti = kabulAyrintiSatiri(s, 9);
    if (ayrinti) {
      tablo.append(ayrinti);
    }
  };
  for (const s of bugunkuler) {
    satirEkle(s);
  }
  if (oncekiler.length) {
    const baslikTr = el("tr", "biten-grup-satir");
    baslikTr.dataset.grup = "onceki";
    const baslikTd = el("td", null, "Önceki günler (" + oncekiler.length + ")");
    baslikTd.colSpan = 9;
    baslikTr.append(baslikTd);
    tablo.append(baslikTr);
    for (const s of oncekiler) {
      satirEkle(s);
    }
  }
  let ozet = bitenler.length ? bitenler.length + " müşteri" : "bugün biten yok";
  if (oncekiler.length) {
    ozet += " (" + bugunkuler.length + " bugün · " + oncekiler.length + " önceki günler)";
  }
  if (yagsiz) {
    ozet += " · " + yagsiz + " yağ yazılmadı";
  }
  // YD19.5 (2): bugün biten darasız iş varsa Bitenler özetinde de not.
  const daraNotu = durum.veri ? darasizNotuSayi(bugunDarasizSayisi(durum.veri)) : "";
  if (daraNotu) {
    ozet += " · " + daraNotu;
  }
  $("bitenler-ozet").textContent = ozet;
  if (!bitenler.length) {
    const tr = el("tr");
    const td = el("td", "not", durum.ara.trim() ? "Aramaya uyan biten yok." : "Bugün biten yok.");
    td.colSpan = 9;
    tr.append(td);
    tablo.append(tr);
  }
  tabloOdakYukle(tablo, odakKayit);
}

// ---------------------------------------------------------------- fabrika anahtarı

function qrCiz(metin) {
  const qr = qrcode(0, "M");
  qr.addData(metin);
  qr.make();
  const n = qr.getModuleCount();
  const olcek = 6;
  const canvas = el("canvas", "qr");
  canvas.width = n * olcek;
  canvas.height = n * olcek;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Fabrika anahtarı QR kodu");
  const c = canvas.getContext("2d");
  c.fillStyle = "#fff";
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.fillStyle = "#000";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (qr.isDark(y, x)) {
        c.fillRect(x * olcek, y * olcek, olcek, olcek);
      }
    }
  }
  return canvas;
}

async function anahtarOlustur(yenile, fabrikaAdi) {
  const v = durum.veri;
  const sir = yeniSir();
  const parola = parolaYaz(sir);
  const govde = { iz: await iz(sir, v.yaghane.kisa_ad), yenile };
  if (yenile) {
    // YD17 (M5-i): sunucu yenilemede fabrika adını ister (ikinci onay).
    govde.fabrika_adi = String(fabrikaAdi || "");
  }
  const r = await api("/api/yaghane/anahtar", "PUT", govde);
  if (!r || r.status !== 200) {
    mesajGoster((r && r.body && r.body.mesaj) || "Anahtar kaydedilemedi.", "hata");
    return;
  }
  anahtariKaydet(d, v.yaghane.kisa_ad, parola);
  durum.veri = null;
  durum.qr = true;
  await yukle();
  mesajGoster("Fabrika anahtarı oluşturuldu. Şimdi havuzcunun telefonuna aktar ve parolayı güvenli bir yere yaz.");
}

function anahtarCiz() {
  const kutu = $("anahtar-icerik");
  const uyari = $("anahtar-uyari");
  if (uyari) {
    uyari.classList.add("gizli");
  }
  if (!kutu) {
    if (uyari && durum.anahtarDurumu && durum.anahtarDurumu !== "tamam") {
      uyari.textContent =
        durum.anahtarDurumu === "kurulmadi"
          ? "Fabrika anahtarı oluşturulmadı: isimler girilemez, sıra kodlarla çalışır."
          : "Bu cihazda fabrika anahtarı yok: isimler okunamaz. Patrondan yeniden eşleme isteyin.";
      uyari.classList.remove("gizli");
    }
    return;
  }
  kutu.textContent = "";
  const v = durum.veri;
  if (durum.anahtarDurumu === "kurulmadi") {
    kutu.append(el("p", null, "Henüz anahtar yok. Oluşturunca müşteri isimleri şifreli yazılabilir."));
    kutu.append(dugme("Fabrika anahtarı oluştur", "ana", () => anahtarOlustur(false)));
    uyari.textContent = "Fabrika anahtarı oluşturulmadı: isimler girilemez, sıra kodlarla çalışır.";
    uyari.classList.remove("gizli");
    return;
  }
  if (durum.anahtarDurumu !== "tamam") {
    uyari.textContent = "";
    uyari.append(el("span", null, "Müşteri isimleri bu cihazda kapalı. Açmak için fabrika parolasını girin → "));
    const git = el("a", "mesaj-eylem", "Fabrika anahtarı");
    git.id = "anahtar-uyari-git";
    git.href = document.documentElement.classList.contains("yeni-panel") ? "#anahtar" : "#anahtar-kart";
    uyari.append(git);
    uyari.classList.remove("gizli");
    const form = el("form");
    const etiket = el("label", null, "Anahtar parolası");
    const giris = el("input", "parola");
    giris.id = "ofis-parola";
    etiket.htmlFor = giris.id;
    giris.autocomplete = "off";
    const kaydet = el("button", "ana", "Kaydet");
    kaydet.type = "submit";
    form.append(etiket, giris, el("div", "dugmeler"));
    form.lastChild.append(kaydet);
    form.addEventListener("submit", async (olay) => {
      olay.preventDefault();
      const hata = await parolaKaydet(d, v.yaghane.kisa_ad, v.ayar.anahtar_izi, giris.value);
      if (hata) {
        mesajGoster(hata, "hata");
        return;
      }
      durum.veri = null;
      await yukle();
    });
    kutu.append(form);
    kurtarmaKartiOkutEkle(kutu, {
      d,
      kisaAd: v.yaghane.kisa_ad,
      sunucuIzi: v.ayar.anahtar_izi,
      onKaydedildi: async () => {
        durum.veri = null;
        await yukle();
      },
      mesajGoster,
    });
    if (patronOturumuMu(v)) {
      kutu.append(gelismisAnahtarBolumu());
    }
    return;
  }
  kutu.append(el("p", "bilgilendirme", "Anahtar bu bilgisayarda. İsimler şifreli yazılıp okunuyor."));
  if (durum.qr) {
    const link = window.location.origin + "/yaghane/#anahtar=" + durum.parola.replaceAll("-", "");
    kutu.append(el("p", null, "Havuzcu telefonunun kamerasıyla okutsun (yalnız onun telefonuna; QR'ın fotoğrafını kimseyle paylaşma):"));
    kutu.append(qrCiz(link));
    kutu.append(el("p", "not", "Ya da parolayı elle yazsın:"));
    kutu.append(el("p", "parola", durum.parola));
    kutu.append(dugme("Gizle", "", () => {
      durum.qr = false;
      anahtarCiz();
    }));
  } else {
    kutu.append(dugme("Havuzcu telefonuna aktar (QR / parola)", "ana", () => {
      durum.qr = true;
      anahtarCiz();
    }));
  }
  if (!v.cihaz && !v.destek) {
    kurtarmaKartiBolumuEkle(kutu, {
      fabrikaAd: v.yaghane.ad,
      parola: durum.parola,
      kartAlindi: Boolean(v.kurtarma_karti_zaman),
      gocVar: v.kurtarma_karti_zaman !== undefined,
      onAlindi: async () => {
        durum.veri = null;
        await yukle();
      },
      mesajGoster,
    });
  }
  kurtarmaKartiOkutEkle(kutu, {
    d,
    kisaAd: v.yaghane.kisa_ad,
    sunucuIzi: v.ayar.anahtar_izi,
    onKaydedildi: async () => {
      durum.veri = null;
      await yukle();
    },
    mesajGoster,
  });
  kutu.append(kaldirDugmesi());
  if (patronOturumuMu(v)) {
    kutu.append(gelismisAnahtarBolumu());
  }
}

function patronOturumuMu(v) {
  return Boolean(v && v.yetki && v.yetki.ben_patron === true);
}

/**
 * YD19 (Ç4, T1): bu cihazda gönderilmemiş ya da çakışan kayıt varsa engel metni (çıkış ve anahtar kaldırma için).
 * Kayıtlar sessizce silinmesin diye bu işler, kuyruk boşalana ve çakışanlar çözülene kadar yapılmaz.
 */
function kuyrukSilinirMetni() {
  const n = bekleyenSayisi(d);
  const c = cakisanSayisi(d);
  if (!n && !c) {
    return "";
  }
  const parca = [];
  if (n) {
    parca.push(n + " gönderilmemiş kayıt");
  }
  if (c) {
    parca.push(c + " çakışan kayıt");
  }
  return "Bu cihazda " + parca.join(" ve ") + " var. İnternet gelip kayıtlar gidince (çakışanları çözünce) yeniden deneyin.";
}

/** YD17.1 (K10e): "Anahtarı yenile" kapalı "Gelişmiş" bölümünde ve yalnız patrona görünür. */
function gelismisAnahtarBolumu() {
  const detay = el("details", "anahtar-gelismis");
  detay.id = "anahtar-gelismis";
  const ozet = el("summary", null, "Gelişmiş");
  detay.append(ozet, el("p", "not", "Anahtarı yenilemek yalnızca güvenlik şüphesi durumunda patron tarafından yapılır."), yenileDugmesi());
  return detay;
}

/** YD17 (M5): onaylı "Anahtarı bu cihazdan kaldır" (yalnız bu cihazın yerel deposu; sunucuya bir şey gitmez). */
function kaldirDugmesi() {
  let zamanlayici = null;
  const b = dugme(KALDIR_DUGME_METNI, "tehlike", async () => {
    const kuyrukEngeli = kuyrukSilinirMetni();
    if (kuyrukEngeli) {
      mesajGoster(kuyrukEngeli + " Anahtar kaldırılmadı.", "hata", { kod: "B-104" });
      return;
    }
    if (b.dataset.emin === "1") {
      clearTimeout(zamanlayici);
      anahtariSil(d, durum.veri.yaghane.kisa_ad);
      durum.parola = null;
      durum.qr = false;
      durum.veri = null;
      await yukle();
      mesajGoster(KALDIR_SONUC_METNI, "uyari");
      return;
    }
    b.dataset.emin = "1";
    b.textContent = KALDIR_ONAY_METNI;
    zamanlayici = setTimeout(() => {
      delete b.dataset.emin;
      b.textContent = KALDIR_DUGME_METNI;
    }, ONAY_SURE_MS);
  });
  b.id = "anahtar-kaldir";
  const kap = el("div", "dugmeler");
  kap.append(b);
  return kap;
}

/**
 * YD17 (M5): "Anahtarı yenile" önce etkiyi gösterir: okunamaz olacak kayıt SAYILARI (GET /anahtar/etki; içerik yok) ve
 * anahtarı yeniden aktarılacak cihazlar. Fabrika adı aynen yazılmadan "Yeni anahtar oluştur" açılmaz; sunucu da adı ister.
 */
async function yenilemeOnayiCiz(kap) {
  const v = durum.veri;
  kap.textContent = "";
  const kutu = el("div", "kart uyari anahtar-etki");
  kutu.id = "anahtar-etki";
  kap.append(kutu);
  const vazgec = dugme("Vazgeç", "", () => {
    kap.replaceWith(yenileDugmesi());
  });
  kutu.append(el("p", null, "Etki hesaplanıyor…"));
  const r = await api("/api/yaghane/anahtar/etki").catch(() => null);
  kutu.textContent = "";
  if (!r || r.status !== 200) {
    kutu.append(el("p", null, "Etki bilgisi alınamadı; anahtar yenilenmedi. " + ((r && r.body && r.body.mesaj) || "İnternet bağlantısını denetle.")), vazgec);
    return;
  }
  kutu.append(el("p", null, "Anahtar yenilenirse şu kayıtlar bu fabrikada okunamaz olur:"));
  const liste = el("ul");
  for (const satir of etkiSatirlari(r.body.sayilar)) {
    liste.append(el("li", null, satir));
  }
  kutu.append(liste);
  const cihazlar = r.body.cihazlar || [];
  kutu.append(el("p", null, cihazlar.length ? "Anahtarı olan cihazlar (yeniden eşlenmeleri gerekir):" : "Anahtarlı eşlenmiş cihaz yok."));
  if (cihazlar.length) {
    const cl = el("ul");
    for (const c of cihazlar) {
      cl.append(el("li", null, cihazSatiri(c)));
    }
    kutu.append(cl);
  }
  const etiket = el("label", null, yenileOnayEtiketi(v.yaghane.ad));
  const giris = el("input");
  giris.id = "anahtar-yenile-ad";
  giris.autocomplete = "off";
  etiket.htmlFor = giris.id;
  const onay = dugme("Yeni anahtar oluştur", "tehlike", async () => {
    if (!fabrikaAdiEsitMi(giris.value, v.yaghane.ad)) {
      return;
    }
    onay.disabled = true;
    await anahtarOlustur(true, giris.value);
    onay.disabled = false;
  });
  onay.id = "anahtar-yenile-onay";
  onay.disabled = true;
  giris.addEventListener("input", () => {
    onay.disabled = !fabrikaAdiEsitMi(giris.value, v.yaghane.ad);
  });
  const dugmeler = el("div", "dugmeler");
  dugmeler.append(onay, vazgec);
  kutu.append(etiket, giris, dugmeler);
  giris.focus();
}

function yenileDugmesi() {
  const kap = el("div", "dugmeler");
  // YD17 (M5): tek dokunuşla "Emin misin?" yerine önce etki ve fabrika adıyla ikinci onay.
  const b = dugme("Anahtarı yenile", "tehlike", () => {
    // YD19 (Ç4, T1): bekleyen kayıtlar eski anahtarla şifreli; anahtar yenilenirse sunucu bunları okuyamaz.
    const kuyrukEngeli = kuyrukSilinirMetni();
    if (kuyrukEngeli) {
      mesajGoster(kuyrukEngeli + " Anahtar yenilenmedi.", "hata", { kod: "B-104" });
      return;
    }
    b.disabled = true;
    yenilemeOnayiCiz(kap);
  });
  b.id = "anahtar-yenile";
  kap.append(b);
  return kap;
}

// ---------------------------------------------------------------- kullanıcılar (yalnız ofis)

const ROL_ADI = { ofis: "ofis", havuzcu: "havuzcu" };

/** Listede görünen rol: patron işaretli ofis hesabı "patron" etiketiyle görünür. */
function rolAdi(k) {
  if (k.patron) {
    return "patron";
  }
  return ROL_ADI[k.rol];
}

/** Bu bilgisayardaki kullanıcı patron mu (liste "ben" ve "patron" işaretlerini taşır). */
function benPatronum() {
  const ben = (durum.kullanicilar || []).find((k) => k.ben);
  return Boolean(ben && ben.patron);
}

/** Patron hesabının şifresini değiştirmek ve silmek yalnız patrona açıktır (sunucu da 403 verir). */
function yonetebilirMi(k) {
  if (!k.patron) {
    return true;
  }
  return benPatronum();
}

/** Rol seçiminde Patron seçilince kısa not görünür. */
function patronNotunuGuncelle() {
  const patron = $("k-rol").value === "patron";
  $("k-patron-not").classList.toggle("gizli", !patron);
}

async function kullanicilariYukle() {
  if (durum.veri && durum.veri.cihaz) {
    return;
  }
  const r = await api("/api/yaghane/kullanicilar").catch(() => null);
  if (r && r.status === 403) {
    return;
  }
  if (!r || r.status !== 200) {
    $("kullanici-liste").textContent = "Kullanıcılar yüklenemedi.";
    return;
  }
  durum.kullanicilar = r.body.kullanicilar;
  kullanicilariCiz();
}

/** Şifre değiştirme formu: kendi şifresinde eski şifre de sorulur. */
function sifreFormu(k) {
  const form = el("form");
  let eski = null;
  if (k.ben) {
    eski = el("input");
    eski.type = "password";
    eski.autocomplete = "current-password";
    eski.placeholder = "Şu anki şifren";
    eski.setAttribute("aria-label", "Şu anki şifren");
    form.append(eski);
  }
  const yeni = el("input");
  yeni.type = "password";
  yeni.autocomplete = "new-password";
  yeni.placeholder = "Yeni şifre (en az 10)";
  yeni.setAttribute("aria-label", "Yeni şifre, " + k.kullanici_adi);
  const kaydet = el("button", "ana kucuk", "Kaydet");
  kaydet.type = "submit";
  form.append(yeni, kaydet, dugme("Vazgeç", "kucuk", () => {
    durum.sifreAcik = null;
    kullanicilariCiz();
  }));
  form.addEventListener("submit", async (olay) => {
    olay.preventDefault();
    const govde = { sifre: yeni.value };
    if (eski) {
      govde.eski_sifre = eski.value;
    }
    const r = await api("/api/yaghane/kullanicilar/" + k.id + "/sifre", "PUT", govde).catch(() => null);
    if (!r || r.status !== 200) {
      mesajGoster((r && r.body && r.body.mesaj) || "İnternet yok; şifre değişmedi.", "hata");
      return;
    }
    durum.sifreAcik = null;
    mesajGoster(k.kullanici_adi + " şifresi değişti." + (k.ben ? " Bu bilgisayar açık kaldı; diğer cihazlarda yeniden giriş gerekir." : " Diğer cihazlarındaki oturumları kapandı."));
    kullanicilariCiz();
  });
  setTimeout(() => (eski || yeni).focus(), 0);
  return form;
}

function kullanicilariCiz() {
  const kap = $("kullanici-liste");
  kap.textContent = "";
  for (const k of durum.kullanicilar || []) {
    const satir = el("div", "kullanici-satir");
    satir.dataset.ben = k.ben ? "1" : "0";
    const ad = el("div", "ad");
    ad.append(el("strong", null, k.kullanici_adi), el("div", "rol", rolAdi(k) + (k.ben ? " · sen" : "")));
    satir.append(ad);
    const yonetir = yonetebilirMi(k);
    if (yonetir) {
      satir.append(dugme("Şifre değiştir", "kucuk", () => {
        durum.sifreAcik = durum.sifreAcik === k.id ? null : k.id;
        kullanicilariCiz();
      }));
    }
    if (!k.ben && yonetir) {
      const sil = dugme("Sil", "kucuk tehlike uzak", async () => {
        if (sil.dataset.emin !== "1") {
          sil.dataset.emin = "1";
          sil.textContent = "Evet, " + k.kullanici_adi + " silinsin";
          return;
        }
        const r = await api("/api/yaghane/kullanicilar/" + k.id, "DELETE").catch(() => null);
        if (!r || r.status !== 200) {
          mesajGoster((r && r.body && r.body.mesaj) || "İnternet yok; silinmedi.", "hata");
          return;
        }
        mesajGoster(k.kullanici_adi + " silindi; açık oturumları kapandı.");
        await kullanicilariYukle();
      });
      satir.append(sil);
    }
    if (durum.sifreAcik === k.id && yonetir) {
      satir.append(sifreFormu(k));
    }
    kap.append(satir);
  }
}

async function kullaniciEkle(olay) {
  olay.preventDefault();
  const govde = { kullanici_adi: $("k-ad").value.trim().toLocaleLowerCase("tr-TR"), sifre: $("k-sifre").value, rol: $("k-rol").value };
  const r = await api("/api/yaghane/kullanicilar", "POST", govde).catch(() => null);
  if (!r || r.status !== 201) {
    mesajGoster((r && r.body && r.body.mesaj) || "İnternet yok; kullanıcı eklenmedi.", "hata");
    return;
  }
  $("k-ad").value = "";
  $("k-sifre").value = "";
  mesajGoster(r.body.kullanici_adi + " eklendi (" + rolAdi(r.body) + "). Şifreyi kişiye kendin söyle; hiçbir yere kaydedilmedi.");
  await kullanicilariYukle();
}

// ---------------------------------------------------------------- formlar

/** YD17.1 (K2): #y-ad isim kutusuna tarayıcı içi eski müşteri önerisi ve seçili üretici rozeti kurar. */
function yeniAdOneriKur() {
  const adGiris = $("y-ad");
  if (!adGiris || !adGiris.parentElement || $("y-ad-oneriler")) {
    return;
  }
  const secili = el("div", "yeni-uretici-secili gizli");
  secili.id = "y-uretici-secili";
  secili.setAttribute("aria-live", "polite");
  const oneriler = el("div", "yeni-ad-oneriler gizli");
  oneriler.id = "y-ad-oneriler";
  oneriler.setAttribute("role", "listbox");
  oneriler.setAttribute("aria-label", "Kayıtlı müşteri önerileri");
  const ayni = el("p", "uyari yeni-ayni-isim gizli");
  ayni.id = "y-ad-sirada";
  ayni.setAttribute("role", "status");
  // YD29: çiftçi istemezse salondaki ekranda adı yerine yalnız kodu yazar (goc-ad-gizli.sql yoksa görünmez).
  const gizliKutu = el("label", "yeni-ad-gizli gizli");
  gizliKutu.id = "y-ad-gizli-kutu";
  const gizli = el("input");
  gizli.type = "checkbox";
  gizli.id = "y-ad-gizli";
  gizliKutu.append(gizli, el("span", null, "TV'de adı görünmesin (yalnız kod yazar)"));
  adGiris.after(oneriler, ayni);
  const alan = el("div", "gizli");
  alan.id = "y-koy-kutu";
  const etiket = el("label", null, "Köy (isteğe bağlı)");
  etiket.htmlFor = "y-koy";
  const koy = el("input");
  koy.id = "y-koy";
  koy.maxLength = 40;
  koy.autocomplete = "off";
  alan.append(etiket, koy);
  adGiris.parentElement.after(alan, $("y-kasa-kutu"), gizliKutu, secili);
  koy.addEventListener("input", ayniIsimNotuCiz);
  adGiris.setAttribute("role", "combobox");
  adGiris.setAttribute("aria-controls", oneriler.id);
  adGiris.setAttribute("aria-expanded", "false");
  adGiris.addEventListener("keydown", olay => {
    const secenekler = [...oneriler.children];
    if (!secenekler.length) {
      return;
    }
    const i = secenekler.findIndex(b => b.getAttribute("aria-selected") === "true");
    if (olay.key === "Enter" && i >= 0) {
      olay.preventDefault();
      secenekler[i].click();
    } else if (olay.key === "ArrowDown" || olay.key === "ArrowUp") {
      olay.preventDefault();
      const son = secenekler.length - 1;
      const hedef = olay.key === "ArrowDown" ? (i === son ? 0 : i + 1) : (i <= 0 ? son : i - 1);
      secenekler.forEach((b, j) => b.setAttribute("aria-selected", String(j === hedef)));
      adGiris.setAttribute("aria-activedescendant", secenekler[hedef].id);
      secenekler[hedef].scrollIntoView({ block: "nearest" });
    }
  });
  yeniKoyGoster();
  // YD34: ofis.html gövdesi değişmez; 60 harf sınırı buradan bağlanır.
  adKutusuBagla(adGiris);
  adGiris.addEventListener("input", () => {
    if (durum.yeniUretici && adGiris.value.trim() !== durum.yeniUretici.ad) {
      durum.yeniUretici = null;
      yeniUreticiRozetCiz();
    }
    yeniAdOnerileriCiz();
    ayniIsimNotuCiz();
  });
}

/** YD24: yazılan isim zaten sıradaysa ya da işleniyorsa bilgi notu (engellemez; isimler yalnız bu bilgisayarda çözülür). */
function ayniIsimNotuCiz() {
  const not = $("y-ad-sirada");
  if (!not) {
    return;
  }
  const ad = $("y-ad") ? aramaAnahtari($("y-ad").value) : "";
  const satir = ad && durum.veri && durum.adMap
    ? durum.veri.sira.find((s) => (s.durum === "sirada" || s.durum === "isleniyor") && aramaAnahtari(durum.adMap.get(s.id) || "") === ad)
    : null;
  not.classList.toggle("gizli", !satir);
  if (!satir) {
    not.textContent = "";
    return;
  }
  const koy = satir.uretici_id && ureticiListesiAl().find(u => Number(u.id) === Number(satir.uretici_id))?.koy;
  const konum = satir.durum === "isleniyor" ? "işleniyor" : "sırada";
  const yazilan = aramaAnahtari($("y-koy")?.value || "");
  if (koy && yazilan && yazilan !== aramaAnahtari(koy)) {
    not.textContent = "Aynı isimde başka köyden biri " + konum + ": " + koy + ", sıra " + satir.sira_no + ".";
    return;
  }
  const yer = koy ? koy + ", " : "";
  not.textContent = "Bu isim zaten " + konum + ": " + yer + "sıra " + satir.sira_no +
    " · kod " + satir.kod + " · " + kg(satir.kg) + ". İkinci kez zeytin getirdiyse devam et.";
}

function yeniUreticiRozetCiz() {
  const koy = $("y-koy");
  if (koy) {
    koy.readOnly = Boolean(durum.yeniUretici);
    koy.value = durum.yeniUretici?.koy || "";
  }
  const secili = $("y-uretici-secili");
  if (!secili) {
    return;
  }
  secili.textContent = "";
  if (!durum.yeniUretici || !durum.yeniUretici.id) {
    secili.classList.add("gizli");
    return;
  }
  const u = durum.yeniUretici;
  secili.append(
    el("span", null, "Kayıtlı müşteri: " + u.ad + (u.koy ? " (" + u.koy + ")" : "")),
    dugme("Değiştir", "kucuk", () => {
      yeniUreticiTemizle();
      if ($("y-ad")) {
        $("y-ad").focus();
      }
    })
  );
  secili.classList.remove("gizli");
}

function yeniAdOnerileriCiz() {
  const kutu = $("y-ad-oneriler");
  const adGiris = $("y-ad");
  if (!kutu || !adGiris) {
    return;
  }
  kutu.textContent = "";
  adGiris.removeAttribute("aria-activedescendant");
  adGiris.setAttribute("aria-expanded", "false");
  if (durum.yeniUretici && durum.yeniUretici.id) {
    kutu.classList.add("gizli");
    return;
  }
  const eslesenler = eskiMusteriOnerileri(ureticiListesiAl(), adGiris.value, 6);
  if (!eslesenler.length) {
    kutu.classList.add("gizli");
    return;
  }
  for (const u of eslesenler) {
    const etiket = u.ad + (u.koy ? " · " + u.koy : "");
    const b = dugme(etiket, "kucuk yeni-ad-oneri", () => yeniUreticiSec({ id: u.id, ad: u.ad, koy: u.koy || "" }));
    b.setAttribute("role", "option");
    b.tabIndex = -1;
    b.id = "y-oneri-" + u.id;
    b.dataset.ureticiId = String(u.id);
    kutu.append(b);
  }
  adGiris.setAttribute("aria-expanded", "true");
  kutu.classList.remove("gizli");
}

function yeniUreticiSec(u) {
  if (!u) {
    return;
  }
  yeniAdOneriKur();
  kantarSeciminiBirak(u.id);
  const kart = u.id && ureticiListesiAl().find(x => Number(x.id) === Number(u.id));
  durum.yeniUretici = u.id ? { id: Number(u.id), ad: String(u.ad || ""), koy: kart?.koy || u.koy || "" } : null;
  if ($("y-ad") && u.ad) {
    $("y-ad").value = String(u.ad);
  }
  yeniUreticiRozetCiz();
  ayniIsimNotuCiz();
  onerileriKapat();
  $("yeni-form")?.dispatchEvent(new Event("input"));
}

function onerileriKapat() {
  $("y-ad")?.removeAttribute("aria-activedescendant");
  $("y-ad")?.setAttribute("aria-expanded", "false");
  const kutu = $("y-ad-oneriler");
  if (kutu) {
    kutu.textContent = "";
    kutu.classList.add("gizli");
  }
}

function adGizliSifirla() {
  if ($("y-ad-gizli")) {
    $("y-ad-gizli").checked = false;
  }
}

/** YD29: satır menüsündeki "TV'de adını gizle / göster". */
function ekranAdDugmesi(s, yol) {
  if (!durum.veri || !durum.veri.ayar.ad_gizli) {
    return null;
  }
  const b = dugme(s.ad_gizli ? "TV'de adını göster" : "TV'de adını gizle", "kucuk", () =>
    islem(yol + "ekran-ad", { gizli: !s.ad_gizli }, (s.ad_gizli ? "TV'de ad görünür · kod " : "TV'de ad gizli · kod ") + s.kod, b)
  );
  return b;
}

function canliSiraBasa() {
  const kap = $("tablo")?.closest(".tablo-kutu");
  if (kap) {
    kap.scrollTop = 0;
  }
  if (document.documentElement.dataset.sayfa === "sira") {
    window.scrollTo(0, 0);
  }
}

function yeniAlanlariTemizle() {
  $("y-ad").value = "";
  $("y-kasa").value = "";
  durum.kapSecim.sifirla();
  yeniBoxSifirla();
  yeniKap(durum.veri?.ayar?.bidonlar, true);
  $("y-kg").value = "";
  $("y-tel").value = "";
  const ekBilgi = document.getElementById("y-ek-bilgi");
  if (ekBilgi) {
    ekBilgi.open = false;
  }
  adGizliSifirla();
  yeniUreticiTemizle();
  $("yeni-form").dispatchEvent(new Event("input"));
}

function yeniFormKapat() {
  if (durum.yeniGonderiliyor) {
    return;
  }
  $("yeni-form").reset();
  kantarFormSifirla();
  yeniAlanlariTemizle();
  for (const id of ["y-hata", "y-sonuc"]) {
    $(id).textContent = "";
    $(id).classList.add("gizli");
  }
  $("yeni-form").classList.add("gizli");
}

function yeniUreticiTemizle() {
  kantarSeciminiBirak();
  durum.yeniUretici = null;
  yeniUreticiRozetCiz();
  if ($("y-ad-sirada")) {
    $("y-ad-sirada").classList.add("gizli");
  }
  onerileriKapat();
}

/**
 * YD19 (Ç2): internetsiz yeni müşteri. Kayıt kâtibin "Sıraya ekle" onayıyla kuyruğa girer; bağlantı gelince
 * gönderilir, gerçek numarayı sunucu verir. Yedek kod varsa geçici fişteki kod ve QR geçerlidir.
 */
function cevrimdisiYeniKaydet(g, form) {
  const v = durum.veri;
  const yedek = g.govde.yedek ? null : yedekAl(d, v);
  if (yedek) {
    g.govde.yedek = { kod: yedek.kod, token: yedek.token };
  }
  const ozet = "Yeni müşteri · " + tartimYazi(g.govde.kap, g.govde.kasa, g.govde.kg);
  let islem = null;
  try {
    islem = yeniKayitKuyruga(d, v, g.govde, ozet);
  } catch {
    yedekGeriKoy(d, yedek);
    $("y-hata").textContent = "Kayıt bu cihazda saklanamadı (depolama dolu); müşteri eklenmedi.";
    yeniHataGoster();
    return null;
  }
  const ad = String(form.ad || "").trim();
  let metin = "✓ Çevrimdışı kaydedildi · geçici no " + islem.gecici;
  if (g.govde.yedek) {
    metin += " · kod " + g.govde.yedek.kod;
  }
  metin += " · gerçek sıra numarası internet gelince verilecek. ";
  $("y-sonuc").textContent = metin;
  if (g.tel && g.govde.yedek) {
    defter().kaydet(g.govde.yedek.kod, { tel: g.tel });
  }
  if (g.govde.yedek) {
    const bilgi = {
      siraNo: null,
      kapOzet: yeniBilgi(v.ayar?.bidonlar,g.govde),
      gecici: islem.gecici,
      kod: g.govde.yedek.kod,
      kap: g.govde.kap,
      kasa: g.govde.kasa,
      kg: g.govde.kg,
      zaman: islem.zaman,
      ad,
      token: g.govde.yedek.token,
    };
    $("y-sonuc").append(dugme("Geçici fiş yazdır", "kucuk", () => fisBas(bilgi)));
    qrGoster(bilgi);
  }
  $("y-sonuc").classList.remove("gizli");
  yeniAlanlariTemizle();
  canliSiraBasa();
  siraSuzgeciSifirla();
  ciz();
  return { status: 0, body: { kuyrukta: true, op_id: g.govde.op_id, gecici: islem.gecici } };
}

function boxDaraAyarAl() {
  const kabul = durum.veri && durum.veri.ayar && durum.veri.ayar.kabul;
  if (!kabul || kabul.box_dara_kg === undefined) {
    return null;
  }
  return kabul.box_dara_kg;
}

function boxTartimOku() {
  const form = $("yeni-form");
  if (!form) {
    return "";
  }
  const secili = form.querySelector('input[name="y-box-tartim"]:checked');
  return secili ? secili.value : "";
}

function yeniBoxSifirla() {
  const form = $("yeni-form");
  if (!form) {
    return;
  }
  for (const r of form.querySelectorAll('input[name="y-box-tartim"]')) {
    r.checked = false;
  }
  const bilgi = $("y-box-bilgi");
  if (bilgi) {
    bilgi.textContent = "";
    bilgi.className = "box-bilgi gizli";
  }
  const kutu = $("y-box-kutu");
  if (kutu) {
    kutu.classList.add("gizli");
  }
}

function yeniAracBrutDaraOku() {
  const form = $("yeni-form");
  const aracli = form ? form.querySelector("#yk-aracli") : null;
  // İşaret kaldırıldıysa gizli kutularda kalan eski kilo sayılmaz.
  if (!aracli || !aracli.checked) {
    return { brutKg: "", daraKg: "" };
  }
  const brutEl = form.querySelector("#yk-brut");
  const daraEl = form.querySelector("#yk-dara");
  return {
    brutKg: brutEl ? String(brutEl.value || "").trim() : "",
    daraKg: daraEl ? String(daraEl.value || "").trim() : "",
  };
}

function yeniHataAlani(metin) {
  if (metin === BOX_SECIM_HATA) return $("y-box-brut");
  if (/^(Kasa|Çuval|Box sayısı)/.test(metin)) return $("y-kasa");
  if (/^Telefon/.test(metin)) return $("y-tel");
  if (/ismi boş/.test(metin)) return $("y-ad");
  const kantar = kantarHataAlani(metin);
  if (kantar) return kantar;
  return $("y-kg");
}

function yeniHataGoster(alan) {
  const hata = $("y-hata");
  if (alan) {
    const detay = alan.closest("details");
    if (detay) {
      detay.open = true;
    }
    const hedef = alan.closest(".box-tartim-sec") || alan;
    hedef.after(hata);
  } else {
    $("y-sonuc").before(hata);
  }
  hata.classList.remove("gizli");
  alan?.focus({ preventScroll: true });
  (alan || hata).scrollIntoView({ block: "center" });
}

function boxSecimUyarisiTemizle() {
  const hata = $("y-hata");
  if (!hata) {
    return;
  }
  if (hata.dataset.uyariKaynak === "box-secim" || hata.textContent === BOX_SECIM_HATA) {
    hata.textContent = "";
    hata.classList.add("gizli");
    delete hata.dataset.uyariKaynak;
  }
}

function yeniBoxBilgiGuncelle() {
  const kutu = $("y-box-kutu");
  const bilgi = $("y-box-bilgi");
  if (!kutu || !bilgi) {
    return;
  }
  const boxSecili = Boolean(durum.kapSecim && durum.kapSecim.kap() === "box");
  if (!boxSecili) {
    boxSecimUyarisiTemizle();
    yeniBoxSifirla();
    return;
  }
  kutu.classList.remove("gizli");
  const mod = boxTartimOku();
  if (mod) {
    boxSecimUyarisiTemizle();
  }
  const arac = yeniAracBrutDaraOku();
  if (arac.brutKg !== "" || arac.daraKg !== "") {
    const engel = yeniMusteriBoxHesapla({ brutKg: arac.brutKg, daraKg: arac.daraKg });
    bilgi.textContent = engel.hata;
    bilgi.className = "box-bilgi hata";
    return;
  }
  if (!mod) {
    bilgi.textContent = "";
    bilgi.className = "box-bilgi gizli";
    return;
  }
  const kasaHam = $("y-kasa") ? String($("y-kasa").value || "").trim() : "";
  const kgHam = $("y-kg") ? String($("y-kg").value || "").trim() : "";
  if (!kasaHam || !kgHam) {
    if (mod === "brut") {
      const dara = boxDaraAyarAl();
      const daraBos = dara === null || dara === undefined || String(dara).trim() === "";
      if (daraBos) {
        bilgi.textContent = "Box darası ayarlarda girilmemiş; dara düşülmedi.";
        bilgi.className = "box-bilgi uyari";
        return;
      }
      if (Number(dara) === 0) {
        bilgi.textContent = "Box darası ayarlarda 0 kg; dara düşülmedi.";
        bilgi.className = "box-bilgi uyari";
        return;
      }
    }
    bilgi.textContent = "";
    bilgi.className = "box-bilgi gizli";
    return;
  }
  const hesap = yeniMusteriBoxHesapla({
    kasa: kasaHam,
    kg: kgHam,
    boxTartim: mod,
    boxDaraKg: boxDaraAyarAl(),
  });
  if (hesap.hata) {
    bilgi.textContent = hesap.hata;
    bilgi.className = "box-bilgi hata";
    return;
  }
  bilgi.textContent = hesap.bilgi;
  bilgi.className = "box-bilgi" + (hesap.uyari ? " uyari" : "");
}

function yeniBoxGuncelle() {
  const form = $("yeni-form");
  if (!form) {
    return;
  }
  const kapSec = form.querySelector(".kap-sec");
  const boxEtiket = $("y-kap-box-etiket");
  const boxGoster = Boolean(durum.veri && durum.veri.ayar && durum.veri.ayar.kabul && durum.veri.ayar.kabul.goc);
  if (boxEtiket) {
    boxEtiket.classList.toggle("gizli", !boxGoster);
  }
  if (kapSec) {
    kapSec.classList.toggle("kap-dort", boxGoster);
  }
  if (!boxGoster && durum.kapSecim && durum.kapSecim.kap() === "box") {
    durum.kapSecim.sifirla();
    yeniBoxSifirla();
    return;
  }
  if (durum.kapSecim && typeof durum.kapSecim.guncelle === "function") {
    durum.kapSecim.guncelle();
  }
  yeniBoxBilgiGuncelle();
}

function yeniBoxKur() {
  const form = $("yeni-form");
  if (!form || $("y-kap-box")) {
    return;
  }
  const kapSec = form.querySelector(".kap-sec");
  if (kapSec) {
    const boxEtiket = el("label", "gizli");
    boxEtiket.id = "y-kap-box-etiket";
    const boxRadio = el("input");
    boxRadio.type = "radio";
    boxRadio.name = "y-kap";
    boxRadio.value = "box";
    boxRadio.id = "y-kap-box";
    boxEtiket.append(boxRadio, document.createTextNode(" Box"));
    kapSec.append(boxEtiket);
  }
  const kgGiris = $("y-kg");
  const kgAlan = kgGiris ? kgGiris.parentElement : null;
  if (kgAlan) {
    const kutu = el("div", "box-kutu gizli");
    kutu.id = "y-box-kutu";
    const baslik = el("span", "etiket-yazi", "Box kilosu nasıl tartıldı?");
    const grup = el("div", "box-tartim-sec");
    grup.setAttribute("role", "radiogroup");
    grup.setAttribute("aria-label", "Box kilosu nasıl tartıldı");

    const brutEtiket = el("label");
    const brutRadio = el("input");
    brutRadio.type = "radio";
    brutRadio.name = "y-box-tartim";
    brutRadio.value = "brut";
    brutRadio.id = "y-box-brut";
    brutEtiket.append(brutRadio, document.createTextNode(" Kutularla tartıldı"));

    const netEtiket = el("label");
    const netRadio = el("input");
    netRadio.type = "radio";
    netRadio.name = "y-box-tartim";
    netRadio.value = "net";
    netRadio.id = "y-box-net";
    netEtiket.append(netRadio, document.createTextNode(" Kutusuz net kilo"));

    grup.append(brutEtiket, netEtiket);
    const bilgi = el("p", "box-bilgi gizli");
    bilgi.id = "y-box-bilgi";
    bilgi.setAttribute("role", "status");
    kutu.append(baslik, grup, bilgi);
    kgAlan.after(kutu);
  }
  form.addEventListener("change", () => {
    yeniBoxBilgiGuncelle();
  });
  form.addEventListener("input", () => {
    if (durum.kapSecim && durum.kapSecim.kap() === "box") {
      yeniBoxBilgiGuncelle();
    }
  });
  yeniBoxGuncelle();
}

/** Müşteri kartından ya da üst aramadan yeni müşteri formunu seçili üreticiyle açar. */
function yeniMusteriFormuAc(u) {
  if (durum.panelArayuz && durum.panelArayuz.yeniMusteriAc) {
    durum.panelArayuz.yeniMusteriAc(u);
    return;
  }
  if ($("yeni-form")) {
    $("yeni-form").classList.remove("gizli");
  }
  yeniUreticiSec(u);
  if ($("y-kasa")) {
    $("y-kasa").focus();
  }
}

function yeniKoyGoster() {
  const gizle = durum.cevrimdisi || !durum.veri?.ayar.kasa_acik || !koyKaydiAcik();
  $("y-koy-kutu")?.classList.toggle("gizli", gizle);
}

async function yeniKoyBagla(form, koy) {
  if (!await ureticilerYukle() || !koyKaydiAcik()) {
    return "Üretici listesi doğrulanamadı. İnterneti kontrol edin.";
  }
  const ad = aramaAnahtari(form.ad);
  const yer = aramaAnahtari(koy);
  const ayni = ureticiListesiAl().filter(u =>
    !u.cozulemedi && aramaAnahtari(u.ad) === ad && aramaAnahtari(u.koy) === yer
  );
  if (ayni.length > 1) {
    return "Aynı ad ve köyde birden çok kart var. Listeden müşteriyi seçin.";
  }
  const iz = JSON.stringify([ad, yer]);
  if (durum.koyKaydi?.iz !== iz) {
    durum.koyKaydi = { iz };
  }
  const sonuc = ayni[0] || await ureticiHizliEkle(form.ad, koy, [], durum.koyKaydi);
  if (!sonuc.id) {
    return sonuc.hata || "Üretici kartı açılamadı.";
  }
  form.ureticiId = sonuc.id;
  return "";
}

async function yeniEkle(olay) {
  olay.preventDefault();
  if (durum.yeniGonderiliyor) {
    return;
  }
  const v = durum.veri;
  const gonderDugme = $("yeni-form").querySelector('button[type="submit"]');
  const gonderEskiMetin = gonderDugme ? gonderDugme.textContent : "";
  durum.yeniGonderiliyor = true;
  if (gonderDugme) {
    gonderDugme.disabled = true;
    gonderDugme.textContent = "Kaydediliyor…";
  }
  try {
    const form = { ad: $("y-ad").value, telefon: $("y-tel").value, kap: durum.kapSecim.kap(), kasa: $("y-kasa").value, kg: $("y-kg").value };
    const koy = $("y-koy-kutu")?.classList.contains("gizli") ? "" : $("y-koy")?.value.trim();
    Object.assign(form, kantarFormOku());
    if (form.kap === "box") {
      form.boxTartim = boxTartimOku();
      form.boxDaraKg = boxDaraAyarAl();
      const arac = yeniAracBrutDaraOku();
      if (arac.brutKg !== "") {
        form.brutKg = arac.brutKg;
      }
      if (arac.daraKg !== "") {
        form.daraKg = arac.daraKg;
      }
    }
    if (durum.yeniUretici && durum.yeniUretici.id) {
      if (form.ad.trim() !== durum.yeniUretici.ad.trim()) {
        $("y-hata").textContent = "İsim değişti. Müşteriyi yeniden seçin.";
        yeniHataGoster($("y-ad"));
        return;
      }
      form.ureticiId = durum.yeniUretici.id;
    }
    const g = await yeniMusteriGovdesi(form, durum.anahtar, v.yaghane.kisa_ad, islemKimligi(), null, durum.listeHam);
    $("y-hata").classList.add("gizli");
    delete $("y-hata").dataset.uyariKaynak;
    $("y-sonuc").classList.add("gizli");
    if (g.hata) {
      $("y-hata").textContent = g.hata;
      if (g.hata === BOX_SECIM_HATA) {
        $("y-hata").dataset.uyariKaynak = "box-secim";
      }
      yeniHataGoster(yeniHataAlani(g.hata));
      return;
    }
    if ($("y-ad-gizli") && $("y-ad-gizli").checked) {
      g.govde.ad_gizli = true;
    }
    const kapOzet = yeniBilgi(durum.veri.ayar?.bidonlar,g.govde);
    const uyari = kasaUyarisi(g.govde.kasa, g.govde.kg, g.govde.kap);
    if (uyari && !onaylandiMi(durum.onay, "yeni", g.govde.kap + "|" + g.govde.kasa + "|" + g.govde.kg)) {
      $("y-hata").textContent = uyari + " Doğruysa yeniden “Sıraya ekle”ye bas.";
      yeniHataGoster($("y-kg"));
      return;
    }
    if (koy && form.ad.trim() && !form.ureticiId) {
      const hata = await yeniKoyBagla(form, koy);
      if (hata) {
        $("y-hata").textContent = hata;
        yeniHataGoster($("y-koy"));
        return;
      }
      g.govde.uretici_id = form.ureticiId;
    }
    const r = await api("/api/yaghane/sira", "POST", g.govde).catch(() => null);
    if (!r && document.documentElement.classList.contains("saha-modu")) {
      return sahaAgHatasi("/api/yaghane/sira", g.govde, "Yeni müşteri · " + tartimYazi(g.govde.kap, g.govde.kasa, g.govde.kg), { tur: "yeni", form, tel: g.tel });
    }
    if (!r) {
      // YD19 (Ç2): internet yok → kayıt bu cihazda kuyruğa girer; geçici numara verilir, yedek kod varsa kod ve QR geçerlidir.
      return cevrimdisiYeniKaydet(g, form);
    }
    if (!r || r.status !== 201) {
      $("y-hata").textContent = (r && r.body && r.body.mesaj) || "İnternet yok; müşteri eklenmedi.";
      yeniHataGoster();
      return;
    }
    const ad = String(form.ad || "").trim();
    const onundeSayi = durum.veri && Array.isArray(durum.veri.sira)
      ? durum.veri.sira.filter((x) => x.durum === "sirada" && x.id !== r.body.id).length
      : null;
    $("y-sonuc").textContent = yeniSiraSonucMetni(r.body.sira_no, onundeSayi, ad ? kisalt(ad) : "", r.body.kod);
    const bilgi = { kapOzet, siraNo: r.body.sira_no, onunde: onundeSayi, kod: r.body.kod, kap: g.govde.kap, kasa: g.govde.kasa, kg: g.govde.kg, zaman: Date.now(), ad, token: r.body.token };
    Object.assign(bilgi, { brutKg: r.body.brut_kg ?? g.govde.brut_kg ?? null, araKg: r.body.ara_kg ?? g.govde.ara_kg ?? null, daraKg: r.body.dara_kg ?? g.govde.dara_kg ?? null, plaka: form.plaka || "" });
    // Numara yalnız bu tarayıcıda: "Ara" düğmesi için koda bağlı deftere yazılır, sunucuya gitmez.
    if (g.tel) {
      defter().kaydet(r.body.kod, { tel: g.tel });
    }
    await smsKayitGonder(r.body, g.tel);
    $("y-sonuc").append(dugme("Fiş yazdır", "kucuk", () => fisBas(bilgi)));
    $("y-sonuc").classList.remove("gizli");
    qrGoster(bilgi);
    if (bilgi.daraKg !== null && bilgi.daraKg !== undefined && form.ureticiId && form.plaka) {
      await kantarPlakaHafizaKaydet(form.ureticiId, form.plaka, bilgi.daraKg);
    }
    yeniAlanlariTemizle();
    kantarFormSifirla();
    canliSiraBasa();
    siraSuzgeciSifirla();
    await yukle();
  } finally {
    durum.yeniGonderiliyor = false;
    if (gonderDugme) {
      gonderDugme.disabled = false;
      gonderDugme.textContent = gonderEskiMetin;
    }
  }
}

async function ayarKaydet(olay) {
  olay.preventDefault();
  const kapasite = sayiOku($("kapasite").value);
  if (kapasite === null || !(kapasite > 0)) {
    mesajGoster("Kapasiteyi kg/saat olarak yaz (örn. 1500).", "hata");
    return;
  }
  const govde = { kapasite_kg_saat: kapasite, gun_baslangic: $("baslangic").value };
  // Sıkım ayarları yalnız değiştiyse gider: göç (goc-sonuc.sql) çalışmadıysa kapasite kaydı bozulmasın.
  const ayar = durum.veri ? durum.veri.ayar : {};
  const birim = $("yag-birimi").value;
  const oranMetni = $("hak-orani").value.trim().replace(",", ".");
  const oran = oranMetni === "" ? null : Number(oranMetni);
  if (oran !== null && (!Number.isFinite(oran) || oran < 0 || oran > 50)) {
    mesajGoster("Hak yağı oranı 0 ile 50 arasında olmalı (boş bırakılabilir).", "hata");
    return;
  }
  if (birim !== (ayar.yag_birimi || "litre")) {
    govde.yag_birimi = birim;
  }
  if (oran !== (ayar.hak_orani === undefined ? null : ayar.hak_orani)) {
    govde.hak_orani = oran;
  }
  // Sıkım ücreti (goc-ucret.sql): yalnız değiştiyse gider.
  const ucretMetni = $("ucret-kg").value.trim().replace(",", ".");
  const ucret = ucretMetni === "" ? null : Number(ucretMetni);
  if (ucret !== null && (!Number.isFinite(ucret) || ucret < 0 || ucret > 1000)) {
    mesajGoster("Sıkım ücreti kilo başına 0 ile 1000 TL arasında olmalı (boş bırakılabilir).", "hata");
    return;
  }
  if (ucret !== (ayar.ucret_kg === undefined ? null : ayar.ucret_kg)) {
    govde.ucret_kg = ucret;
  }
  const r = await api("/api/yaghane/ayar", "PUT", govde).catch(() => null);
  if (!r || r.status !== 200) {
    mesajGoster((r && r.body && r.body.mesaj) || "Ayar kaydedilemedi.", "hata");
    return;
  }
  document.activeElement.blur();
  ayarTemizle($("ayar-form"));
  mesajGoster("Ayarlar kaydedildi.");
  await yukle();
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

/** Merkezi Esc kapatma: QR paneli, satır menüsü, satır içi formlar, yeni müşteri formu ve çıkış onayı. */
function acikOlanlariKapat() {
  if (document.querySelector("dialog[open]")) {
    return false;
  }
  if (durum.kantarIstasyon && durum.kantarIstasyon.kapat()) {
    return true;
  }
  if ($("qr-panel") && !$("qr-panel").classList.contains("gizli")) {
    qrKapat();
    return true;
  }
  if (durum.menu !== null) {
    durum.menu = null;
    ciz(true);
    return true;
  }
  if ((durum.acik !== null || durum.duzenle !== null || kantarSatirFormuVarMi()) &&
      !window.confirm("Satırdaki değişiklikleri kaydetmeden kapatmak istiyor musunuz?")) {
    return true;
  }
  if (durum.acik !== null || durum.duzenle !== null) {
    durum.acik = null;
    durum.duzenle = null;
    ciz(true);
    return true;
  }
  if (kantarSatirFormuKapat()) {
    return true;
  }
  if (kabulKapat()) {
    return true;
  }
  if ($("yeni-form") && !$("yeni-form").classList.contains("gizli")) {
    const dolu = [...$("yeni-form").querySelectorAll("input:not([type=radio]):not([type=checkbox]):not([type=hidden]), textarea")]
      .some(alan => alan.value.trim());
    if (durum.yeniGonderiliyor || (dolu && !window.confirm("Yeni müşteri formunu kaydetmeden kapatmak istiyor musunuz?"))) {
      return true;
    }
    yeniFormKapat();
    return true;
  }
  if ($("cikis") && $("cikis").dataset.emin === "1") {
    cikisOnaySifirla();
    return true;
  }
  return false;
}

function basla() {
  baglantiBandiKur();
  // YD19 (Ç4): "Çevrimdışı · son veri 08:12 · 3 kayıt bekliyor" satırı, bekleyenler ve çakışan kayıtlar.
  cevrimdisiEkranKur(d, {
    durum: () => ({
      cevrimdisi: Boolean(durum.cevrimdisi || bayatsaMetin()),
      sonVeri: sonOkuma(),
      sunucuIzi: durum.veri && durum.veri.ayar ? durum.veri.ayar.anahtar_izi : null,
      saha: sahaModuMu(),
      hatKapali: Boolean(bayatsaMetin()),
    }),
    gonder: async () => {
      if (!durum.cevrimdisi && durum.sonGovde && !durum.sonGovde.cevrimdisi) {
        await cevrimdisiArkaPlan(durum.sonGovde.govde);
      }
    },
    yenile: yerelYenile,
    mesaj: mesajGoster,
    gorunurlukDegisti: baglantiBandiCiz,
  });
  // YD19: tarayıcı bağlantının koptuğunu bildirince 15 sn'lik yenilemeyi beklemeden "Çevrimdışı" gösterilir;
  // bağlantı gelince hemen yeniden okunur (bekleyen kayıtlar başarılı /gun'dan sonra gönderilir).
  if (typeof window.addEventListener === "function") {
    window.addEventListener("offline", () => {
      durum.cevrimdisi = true;
      yeniKoyGoster();
      cevrimdisiEkranGuncelle();
    });
    window.addEventListener("online", () => {
      yukle();
    });
  }
  qrAnahtariniAl();
  const kayitliKilitli = kilitliCihazRoluOku(d);
  if ($("yeni-ac") && $("yeni-form")) {
    $("yeni-ac").addEventListener("click", () => {
      qrKapat();
      $("yeni-form").classList.remove("gizli");
      if (!kantarFormOdakla() && $("y-ad")) {
        $("y-ad").focus();
      }
    });
  }
  if ($("yeni-vazgec") && $("yeni-form")) {
    $("yeni-vazgec").addEventListener("click", yeniFormKapat);
  }
  if ($("yeni-form")) {
    $("yeni-form").addEventListener("submit", yeniEkle);
    durum.kapSecim = kapSecimiBagla($("yeni-form"));
    yeniBoxKur();
    yeniAdOneriKur();
    $("yeni-form").addEventListener("input", () => {
      $("y-hata").classList.add("gizli");
    });
  }
  if ($("qr-kapat")) {
    $("qr-kapat").addEventListener("click", qrKapat);
  }
  if (!kayitliKilitli) {
    yd24EkleriKur();
  }
  if ($("qr-fis")) {
    $("qr-fis").addEventListener("click", () => {
      if (durum.qrBilgi) {
        fisBas(durum.qrBilgi);
      }
    });
  }
  if ($("ayar-form")) {
    $("ayar-form").addEventListener("submit", ayarKaydet);
  }
  if ($("kullanici-form")) {
    $("kullanici-form").addEventListener("submit", kullaniciEkle);
  }
  if ($("k-rol")) {
    $("k-rol").addEventListener("change", patronNotunuGuncelle);
  }
  if ($("ara")) {
    siraAraclari();
    ayarlarHazir(false);
    $("ara").addEventListener("input", () => {
      durum.ara = $("ara").value;
      ciz();
    });
  }
  if ($("cikis")) {
    $("cikis").addEventListener("click", () => {
      const b = $("cikis");
      // YD19 (Ç4, T1): çıkış cihazdaki bütün zs_ kayıtlarını siler; bekleyen ya da çakışan kayıt varken çıkılmaz.
      const kuyrukEngeli = kuyrukSilinirMetni();
      if (kuyrukEngeli) {
        cikisOnaySifirla();
        mesajGoster(kuyrukEngeli + " Çıkış yapılmadı.", "hata", { kod: "B-104" });
        return;
      }
      if (b.dataset.emin === "1") {
        cikisOnaySifirla();
        b.disabled = true;
        b.textContent = "Kaydediliyor…";
        cikisYap(d, durum.veri ? durum.veri.yaghane.kisa_ad : "");
        return;
      }
      b.dataset.emin = "1";
      b.textContent = "Emin misin? Çık";
      // YD17 (M5): onay süresi dolunca sessizce geri dönmez; ne olduğu yazılır.
      durum.cikisZamanlayici = setTimeout(() => {
        cikisOnaySifirla();
        mesajGoster(CIKIS_IPTAL_METNI, "uyari");
      }, 6000);
    });
  }
  const yenilemePlanla = () => {
    const sure = durum.kantarIstasyon && durum.kantarIstasyon.aktifMi() ? KANTAR_YENILEME_MS : YENILEME_MS;
    durum.yenilemeZamanlayici = setTimeout(async () => {
      // YD17 (M2): yukle hata fırlatsa da döngü durmaz (önceden takılan istek yenilemeyi dakikalarca kesiyordu).
      try {
        if (document.visibilityState === "visible" && !kesintiBeklemedeMi()) {
          await yukle();
        }
      } catch {
        tazelikDenetle();
      } finally {
        yenilemePlanla();
      }
    }, sure);
  };
  yenilemePlanla();
  setInterval(tazelikDenetle, TAZELIK_DENETIM_MS);
  // Yeni görünüm (T2) veya kantar istasyonu: sekme yeniden görünür olunca beklemeden yenilenir.
  if (document.documentElement.classList.contains("yeni-panel") || durum.kantarCihazi) {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") {
        yukle();
      }
    });
  }
  if (!document.documentElement.classList.contains("yeni-panel")) {
    document.addEventListener("keydown", (olay) => {
      if (olay.key === "Escape" && !olay.ctrlKey && !olay.altKey && !olay.metaKey && acikOlanlariKapat()) {
        olay.preventDefault();
      }
    });
  }
  durum.panelArayuz = panelBagla({
    adOf: gorunenAd,
    ortakAdlar: () => destekModu() ? null : durum.ortakAdlar,
    agYok: () => durum.cevrimdisi,
    baslatYap,
    bittiYapBildir,
    teslimEt,
    bittiYagYaz,
    // T3a (kasa ve cari): veri anahtarı, listeyi yenileme ve mesaj.
    anahtarlar: () => ({ veri: durum.veriAnahtar, ad: durum.anahtar, yer: durum.yerAnahtar, personel: durum.personelAnahtar }),
    yenile: yukle,
    // YD38: elle yazılan stok hareketinin şifreli açıklamasına yazan kullanıcı.
    kim: () => ((durum.kullanicilar || []).find((k) => k.ben) || {}).kullanici_adi || "",
    // YD19 (Ç3): çevrimdışı teslim kuyruğa girince liste ağa gitmeden yeniden çizilir.
    yerelYenile,
    mesaj: mesajGoster,
    kapat: acikOlanlariKapat,
    qrKapat,
    aramaTemizle: () => {
      if ($("ara")) {
        $("ara").value = "";
      }
      durum.ara = "";
      delete document.documentElement.dataset.aramaAktif;
      ciz(true);
    },
    yeniUreticiSec,
    // YD17 (M3): cari yüklenince listedeki ödeme rozetleri yeniden çizilir.
    // YD19.5 (4): "Ödeme bekliyor" listesi de (cari okunurken "Yükleniyor…" yazıyordu).
    listeCiz: () => {
      ciz(false, true);
      if (durum.istasyon) {
        durum.istasyon.ciz();
      }
    },
  });
  if (!document.documentElement.classList.contains("yeni-panel")) {
    smsYardimi({
      anahtarlar: () => ({ veri: durum.veriAnahtar, ad: durum.anahtar, yer: durum.yerAnahtar }),
      yenile: yukle,
      mesaj: mesajGoster,
    });
  }
  kantarBagla({ d, durum, yeniUreticiSec, yeniUreticiTemizle, yukle, yerelYenile, mesajGoster, islem, adOf, ciz, qrGoster, defter });
  kabulBagla({ d, durum, yukle, mesajGoster, adOf, ciz, fisBas, defter });
  aracBagla({ d, durum, yukle, mesajGoster });
  dolumAyarBagla({ yukle, mesajGoster });
  personelBagla({ d, durum, yukle, mesajGoster });
  izPanelBaglaEski({ durum });
  durum.nobetEkran = nobetEkranKur({ durum, yukle, mesajGoster });
  durum.kantarIstasyon = kantarIstasyonKur({ durum, yukle, mesajGoster, adOf, defter });
  if (!kayitliKilitli) {
    ofisEklentileriniKur(null);
  }
  // YD19 (Ç1): sayfa dosyaları her ofis ve kantar ekranında önbelleğe alınır (önceden yalnız saha modu ve havuzcu
  // kaydediyordu; kantar tableti internetsiz hiç açılamıyordu). Kayıt tekrarı zararsızdır.
  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/yaghane/sw.js", { scope: "/yaghane/" }).catch(() => null);
  }
  yukle();
}

if (typeof document !== "undefined") {
  basla();
}
