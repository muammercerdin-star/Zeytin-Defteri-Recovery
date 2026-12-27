// YD3 — Ofis tarafı: "İstasyon akışı" ayar kartı, etiket okutma kutusu (klavye gibi yazan USB barkod okuyucu, elle kod,
// varsa kamera) ve "Ödeme bekliyor" listesi. Okutulan etiket o satırın MEVCUT teslim akışını açar (ofis.js teslimEt:
// yeni görünüm + kasa açıksa #teslim/:id, değilse bugünkü tek dokunuş). Kasa ve tahsilat mantığına dokunulmaz.
// Göç (goc-istasyon.sql) yoksa hiçbir şey eklenmez; göç var ama akış kapalıyken yalnız ayar kartı görünür.
import { api, dugme, el } from "./ortak.js";
import { haberVer, kameraDugmesi, okutmaKutusu } from "./okutma.js";
import { bugunYagsizBekleyenler, istasyonAcikMi, odemeBekleyenYokMetni, odemeBekleyenler, oncekiGunTeslimBekleyenSayisi, okutulanCoz, satirBul } from "./okutmaHesap.js";
// YD19.5 (4): önceki gün / bugün yağsız sayısı "Henüz ödenmeyen" ile aynı hesap (cariye yazılan ve ödenen sayılmaz).
import { odenmeyenHesabi } from "./ozet.js";
import { cariV6Durumu, cariV6Hareketleri } from "./kasa.js";

const HAVUZ_SECENEKLERI = [1, 2, 3, 4, 5];
const GOZ_SECENEKLERI = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/**
 * b: { veri(), adOf(s), teslimEt(s), mesaj(metin, tur), yukle() }. Dönen: { ciz() } — ofis.js her yüklemede çağırır.
 */
export function ofisIstasyonBagla(b) {
  const $ = (id) => document.getElementById(id);
  const d = { kart: null, bolum: null, liste: null };

  function secim(id, secenekler) {
    const s = el("select");
    s.id = id;
    for (const [deger, yazi] of secenekler) {
      const o = el("option", "", yazi);
      o.value = String(deger);
      s.append(o);
    }
    return s;
  }

  function etiketli(kap, id, yazi, giris) {
    const l = el("label", "", yazi);
    l.htmlFor = id;
    l.id = id + "-etiket";
    kap.append(l, giris);
  }

  // ---------------------------------------------------------------- ayar kartı

  function kartKur() {
    const kap = document.querySelector(".ayarlar");
    const form = $("ayar-form");
    if (!kap || !form) {
      return null;
    }
    const kart = el("form", "kart");
    kart.id = "istasyon-kart";
    kart.noValidate = true;
    kart.append(el("h2", "", "İstasyon akışı"));
    kart.append(el("p", "not", "Tek etiket malla dolaşır: ofis kaydeder, havuzcu tableti havuza girerken, yağ operatörü dolumda okutur, ofis ödemede okutur. Kapalıyken bütün ekranlar bugünkü gibidir."));
    const acik = el("input");
    acik.type = "checkbox";
    acik.id = "ist-acik";
    const acikEtiket = el("label", "secim-satir");
    acikEtiket.htmlFor = "ist-acik";
    acikEtiket.append(acik, document.createTextNode(" İstasyon akışını aç"));
    kart.append(acikEtiket);
    etiketli(kart, "ist-havuz", "Havuz sayısı", secim("ist-havuz", HAVUZ_SECENEKLERI.map((n) => [n, String(n)])));
    etiketli(kart, "ist-goz", "Malaksör gözü seçimi", secim("ist-goz", GOZ_SECENEKLERI.map((n) => [n, n === 0 ? "Kapalı" : n + " göz"])));
    const not = el("p", "not", "Göz sayısı Malaksör ayarından gelir");
    not.id = "ist-goz-not";
    kart.append(not);
    etiketli(kart, "ist-fis", "Fiş türü", secim("ist-fis", [["fis", "Sıra fişi (bugünkü)"], ["etiket58", "58 mm yapışkan etiket"]]));
    const kaydet = el("button", "ana", "Kaydet");
    kaydet.type = "submit";
    const alt = el("div", "dugmeler");
    alt.append(kaydet);
    kart.append(alt);
    kart.addEventListener("submit", kartKaydet);
    form.after(kart);
    return kart;
  }

  function kartDoldur(ist) {
    if (document.activeElement && document.activeElement.closest && document.activeElement.closest("#istasyon-kart")) {
      return;
    }
    $("ist-acik").checked = Boolean(ist.acik);
    $("ist-havuz").value = String(ist.havuz_sayisi || 1);
    $("ist-goz").value = String(ist.goz_sayisi || 0);
    $("ist-fis").value = ist.fis_turu === "etiket58" ? "etiket58" : "fis";
  }

  async function kartKaydet(olay) {
    olay.preventDefault();
    const v = b.veri();
    const ist = (v && v.ayar.istasyon) || {};
    const govde = {};
    const acik = $("ist-acik").checked ? 1 : 0;
    if (acik !== (ist.acik ? 1 : 0)) {
      govde.istasyon_acik = acik;
    }
    const havuz = Number($("ist-havuz").value);
    if (havuz !== Number(ist.havuz_sayisi || 1)) {
      govde.havuz_sayisi = havuz;
    }
    const goz = Number($("ist-goz").value);
    if (!v.goz && goz !== Number(ist.goz_sayisi || 0)) {
      govde.goz_sayisi = goz;
    }
    const fis = $("ist-fis").value;
    if (fis !== (ist.fis_turu || "fis")) {
      govde.fis_turu = fis;
    }
    if (Object.keys(govde).length === 0) {
      b.mesaj("Değişiklik yok.");
      return;
    }
    const r = await api("/api/yaghane/ayar", "PUT", govde).catch(() => null);
    if (!r || r.status !== 200) {
      b.mesaj((r && r.body && r.body.mesaj) || "İstasyon ayarı kaydedilemedi; bağlantıyı kontrol et.", "hata");
      return;
    }
    b.mesaj("İstasyon ayarı kaydedildi.");
    await b.yukle();
  }

  // ---------------------------------------------------------------- okutma ve ödeme bekliyor

  function bolumKur() {
    const tablo = document.getElementById("tablo");
    const hedef = (tablo && tablo.closest ? tablo.closest(".tablo-kutu") : null) || document.querySelector(".sira-baslik");
    if (!hedef || !hedef.parentNode) {
      return null;
    }
    const bolum = el("section", "kart ofis-okutma gizli");
    bolum.id = "ofis-okutma";
    bolum.setAttribute("aria-label", "Etiket okut ve ödeme bekleyenler");
    bolum.append(el("h2", "", "Etiket okut · Ödeme bekliyor"));
    const kutu = okutmaKutusu({ etiket: "Çiftçinin etiketini okut (ya da 4 haneli kodu yaz)", ipucu: "Kod ya da okuyucu", okut });
    bolum.append(kutu.kutu);
    const kamera = kameraDugmesi(okut, (m) => b.mesaj(m, "uyari"));
    if (kamera) {
      bolum.append(kamera.kap);
    }
    bolum.append(el("h3", "", "Ödeme bekliyor"));
    d.liste = el("ul", "odeme-bekliyor-liste");
    bolum.append(d.liste);
    if (typeof hedef.after === "function") {
      hedef.after(bolum);
    } else {
      hedef.parentNode.insertBefore(bolum, hedef.nextSibling);
    }
    return bolum;
  }

  function okut(metin) {
    const okunan = okutulanCoz(metin);
    if (!okunan) {
      haberVer("uyari");
      b.mesaj("Etiket okunamadı; 4 haneli kodu yaz.", "uyari");
      return;
    }
    const v = b.veri();
    const s = v ? satirBul(v.sira, okunan, v.gun) : null;
    if (!s) {
      haberVer("uyari");
      b.mesaj("Bu etiket bugünkü sırada yok.", "uyari");
      return;
    }
    const no = "Sıra " + (s.sira_no || "–");
    if (s.durum === "iptal") {
      b.mesaj(no + " iptal edilmiş.", "uyari");
      return;
    }
    if (s.durum !== "bitti") {
      b.mesaj(no + " henüz bitmedi (" + (s.durum === "isleniyor" ? "işleniyor" : "sırada") + ").", "uyari");
      return;
    }
    if (s.teslim) {
      b.mesaj(no + " zaten teslim edildi.", "uyari");
      return;
    }
    if (!s.yag_kg) {
      b.mesaj(no + " için yağ yazılmamış; önce dolumda yağ girilmeli.", "uyari");
      return;
    }
    haberVer("tamam");
    b.teslimEt(s);
  }

  async function listeCiz(v) {
    const bekleyenler = odemeBekleyenler(v.sira, v.gun, v.ayar && v.ayar.gun_baslangic);
    d.liste.textContent = "";
    if (bekleyenler.length === 0) {
      // YD19.4 (C4): bugün yoksa önceki günlerden bekleyenler Teslim sayfasına yönlendirilir.
      // YD19.5 (4): sayılar odenmeyenHesabi ile (ödenmiş/veresiyeye yazılmış iş sayılmaz); cari okunurken Yükleniyor….
      const li = el("li", "not");
      const cari = cariV6Hareketleri();
      if (!Array.isArray(cari) && cariV6Durumu() === "yukleniyor") {
        li.textContent = "Yükleniyor…";
        d.liste.append(li);
        return;
      }
      const baslangic = v.ayar && v.ayar.gun_baslangic;
      const odenmeyenSayisi = (liste) => odenmeyenHesabi(liste, v.ayar ? v.ayar.ucret_kg : null, cari).sayi;
      const onceki = oncekiGunTeslimBekleyenSayisi(v.sira, v.gun, baslangic, odenmeyenSayisi);
      const bugunYagsiz = odenmeyenSayisi(bugunYagsizBekleyenler(v.sira, v.gun, baslangic));
      if (onceki > 0 || bugunYagsiz > 0) {
        const a = el("a", "ofis-istasyon-onceki", odemeBekleyenYokMetni(onceki, bugunYagsiz));
        a.href = "#teslim";
        li.append(a);
      } else {
        li.textContent = odemeBekleyenYokMetni(0);
      }
      d.liste.append(li);
      return;
    }
    const adlar = await Promise.all(bekleyenler.map((s) => Promise.resolve(b.adOf(s)).catch(() => "")));
    bekleyenler.forEach((s, i) => {
      const li = el("li");
      const yazi = "Sıra " + (s.sira_no || "–") + " · kod " + s.kod + (adlar[i] ? " · " + adlar[i] : "");
      li.append(el("span", "", yazi), dugme("Teslim / ödeme", "ana kucuk", () => b.teslimEt(s)));
      d.liste.append(li);
    });
  }

  async function ciz() {
    const v = b.veri();
    if (!v || !v.ayar || !v.ayar.istasyon || !v.ayar.istasyon.goc) {
      return;
    }
    if (!d.kart) {
      d.kart = kartKur();
    }
    if (d.kart) {
      kartDoldur(v.ayar.istasyon);
      $("ist-goz").hidden = Boolean(v.goz);
      $("ist-goz-etiket").hidden = Boolean(v.goz);
      $("ist-goz-not").hidden = !v.goz;
    }
    const acik = istasyonAcikMi(v.ayar);
    if (!d.bolum && acik) {
      d.bolum = bolumKur();
    }
    if (!d.bolum) {
      return;
    }
    d.bolum.classList.toggle("gizli", !acik);
    if (acik) {
      await listeCiz(v);
    }
  }

  return { ciz };
}
