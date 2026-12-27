// Ofis "Kayıtlar" bölümü: gün gün gelen iş, zeytin, işlenen, yağ, randıman, bekleme.
// Kayıtlarda isim, kod ya da link yoktur. Saf yardımcılar (aralık, süre, CSV) testte DOM'suz çalışır.
import { api, darasizNotuSayi, dugme, el, kg, litre, randimanGunlerden, yagsizNotu } from "./ortak.js";

export const ARALIKLAR = [
  { tur: "bugun", ad: "Bugün" },
  { tur: "hafta", ad: "Son 7 gün" },
  { tur: "ay", ad: "Son 30 gün" },
  { tur: "sezon", ad: "Bu sezon" },
];

const GUN_MS = 24 * 60 * 60 * 1000;

function gunEkle(gun, fark) {
  return new Date(Date.parse(gun + "T00:00:00Z") + fark * GUN_MS).toISOString().slice(0, 10);
}

/** Yağhane gününe göre aralık; sezon 1 Eylül'de başlar (Ocak–Ağustos önceki yılın sezonudur). */
export function aralikHesapla(bugun, tur) {
  if (tur === "hafta") {
    return { bas: gunEkle(bugun, -6), son: bugun };
  }
  if (tur === "ay") {
    return { bas: gunEkle(bugun, -29), son: bugun };
  }
  if (tur === "sezon") {
    const yil = Number(bugun.slice(0, 4));
    const ay = Number(bugun.slice(5, 7));
    return { bas: (ay >= 9 ? yil : yil - 1) + "-09-01", son: bugun };
  }
  return { bas: bugun, son: bugun };
}

/** Ortalama bekleme (geliş → işleme başlama). */
export function sureYaz(toplamMs, adet) {
  if (!adet) {
    return "–";
  }
  const dk = Math.round(Number(toplamMs) / Number(adet) / 60000);
  if (dk < 60) {
    return dk + " dk";
  }
  return Math.floor(dk / 60) + " sa " + (dk % 60) + " dk";
}

export function gunYaz(gun) {
  const t = new Date(gun + "T12:00:00Z");
  return t.toLocaleDateString("tr-TR", { day: "numeric", month: "short", weekday: "short", timeZone: "UTC" });
}

function sayiCsv(n) {
  if (n === null || n === undefined) {
    return "";
  }
  return String(Math.round(Number(n) * 10) / 10).replace(".", ",");
}

/** Excel'in Türkçe ayarıyla açılan CSV: noktalı virgül, ondalık virgül, UTF-8 BOM. */
export function csvOlustur(veri) {
  const baslik = ["Gün", "Gelen iş", "Gelen zeytin kg", "İşlenen müşteri", "İşlenen zeytin kg", "Çıkan yağ lt", "Randıman (kg zeytin / 1 lt yağ)", "Ort. bekleme dk", "İptal"];
  const satirlar = [baslik];
  const ekle = (g, ad) => {
    const rand = randimanGunlerden([g], { ondalik: 1 }).deger;
    const bekleme = g.baslayan ? Number(g.bekleme_ms) / Number(g.baslayan) / 60000 : null;
    satirlar.push([ad, sayiCsv(g.gelen), sayiCsv(g.gelen_kg), sayiCsv(g.islenen), sayiCsv(g.islenen_kg), sayiCsv(g.yag_kg), sayiCsv(rand), sayiCsv(bekleme), sayiCsv(g.iptal)]);
  };
  for (const g of veri.gunler) {
    ekle(g, g.gun);
  }
  ekle(veri.toplam, "TOPLAM");
  return "﻿" + satirlar.map((s) => s.join(";")).join("\r\n") + "\r\n";
}

// ---------------------------------------------------------------- ekran

const durum = { tur: "bugun", veri: null, bugun: null, kisaAd: "yaghane", yukleniyor: false };
const $ = (id) => document.getElementById(id);

function kutu(etiket, deger, not = "") {
  const k = el("div", "kutu");
  k.append(el("div", "etiket", etiket), el("div", "deger", deger));
  // YD19.4 (C5): açıklama (ör. "2 kayıtta yağ yazılmadı") değerin altında ayrı satır; tek satırlık değerde kesiliyordu.
  if (not) {
    k.append(el("div", "kutu-not", not));
  }
  return k;
}

/** YD19.5 (2): o günün işlenen kilosunun yanına raporun darasiz_gunler alanından " (N aracın darası bekliyor, kesin değil)". */
export function gunDaraNotu(rapor, gun) {
  const gunler = rapor && rapor.darasiz_gunler && typeof rapor.darasiz_gunler === "object" ? rapor.darasiz_gunler : {};
  const not = darasizNotuSayi(gunler[gun]);
  return not ? " (" + not + ")" : "";
}

function ciz() {
  const v = durum.veri;
  for (const b of $("rapor-aralik").querySelectorAll("button")) {
    b.setAttribute("aria-pressed", String(b.dataset.tur === durum.tur));
  }
  const ust = $("rapor-ozet");
  ust.textContent = "";
  const tablo = $("rapor-tablo");
  const gelen = tablo.closest?.("table")?.tHead?.rows[0]?.cells[1];
  if (gelen) {
    gelen.textContent = "Gelen iş";
  }
  tablo.textContent = "";
  if (!v) {
    return;
  }
  const t = v.toplam;
  const eskiVar = v.gunler.some((g) => g.ozet);
  const tRand = randimanGunlerden([t]);
  const tYagsiz = yagsizNotu(t.yagsiz);
  const tRandMetin = tRand.metin ? tRand.metin + " kg / 1 lt yağ" : "–";
  ust.append(
    kutu("Gelen iş", eskiVar ? String(t.gelen) + "+" : String(t.gelen)),
    kutu("Gelen zeytin", kg(t.gelen_kg)),
    kutu("İşlenen zeytin", kg(t.islenen_kg), darasizNotuSayi(v.darasiz_sayi)),
    kutu("Çıkan yağ", litre(t.yag_kg)),
    kutu("Randıman", tRandMetin, tYagsiz),
    kutu("Ort. bekleme", sureYaz(t.bekleme_ms, t.baslayan))
  );
  if (!v.gunler.length) {
    const tr = el("tr");
    const td = el("td", "not", "Bu aralıkta kayıt yok.");
    td.colSpan = 8;
    tr.append(td);
    tablo.append(tr);
  }
  for (const g of v.gunler) {
    const tr = el("tr");
    const bos = (x) => (x === null || x === undefined ? "–" : x);
    const gRand = randimanGunlerden([g]);
    const gYagsiz = yagsizNotu(g.yagsiz);
    const gRandMetin = gRand.metin
      ? gRand.metin + (gYagsiz ? " (" + gYagsiz + ")" : "")
      : gYagsiz || "–";
    tr.append(
      el("td", "", gunYaz(g.gun)),
      el("td", "", bos(g.gelen === null ? null : String(g.gelen))),
      el("td", "", g.gelen_kg === null ? "–" : kg(g.gelen_kg)),
      el("td", "", String(g.islenen) + " · " + kg(g.islenen_kg) + gunDaraNotu(v, g.gun)),
      el("td", "", g.yag_kg ? litre(g.yag_kg) : "–"),
      el("td", "", gRandMetin),
      el("td", "", sureYaz(g.bekleme_ms, g.baslayan)),
      el("td", "", bos(g.iptal === null ? null : String(g.iptal)))
    );
    tablo.append(tr);
  }
  $("rapor-not").textContent = eskiVar
    ? "90 günden eski günler yalnız toplam olarak saklanır; o günlerin gelen iş, bekleme ve iptal sayısı yoktur."
    : "Kayıtlarda isim ve kod yoktur; yalnız gün toplamları.";
}

async function yukle(tur) {
  if (durum.yukleniyor) {
    return;
  }
  durum.yukleniyor = true;
  durum.tur = tur || durum.tur;
  let yol = "/api/yaghane/rapor";
  if (durum.bugun) {
    const a = aralikHesapla(durum.bugun, durum.tur);
    yol += "?bas=" + a.bas + "&son=" + a.son;
  }
  const r = await api(yol).catch(() => null);
  durum.yukleniyor = false;
  if (!r || r.status !== 200) {
    $("rapor-not").textContent = "Kayıtlar alınamadı; birazdan yeniden denenecek.";
    return;
  }
  const ilk = !durum.bugun;
  durum.bugun = r.body.bugun;
  durum.veri = r.body;
  if (ilk && durum.tur !== "bugun") {
    yukle(durum.tur);
    return;
  }
  ciz();
}

function indir() {
  if (!durum.veri) {
    return;
  }
  const blob = new Blob([csvOlustur(durum.veri)], { type: "text/csv;charset=utf-8" });
  const a = el("a");
  a.href = URL.createObjectURL(blob);
  a.download = durum.kisaAd + "-kayitlar-" + durum.veri.bas + "_" + durum.veri.son + ".csv";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Ofis sayfası açılınca bir kez çağrılır; dakikada bir tazelenir. */
export function raporKur(kisaAdVer) {
  const grup = $("rapor-aralik");
  for (const a of ARALIKLAR) {
    const b = dugme(a.ad, "kucuk", () => yukle(a.tur));
    b.dataset.tur = a.tur;
    grup.append(b);
  }
  $("rapor-indir").addEventListener("click", () => {
    durum.kisaAd = kisaAdVer() || "yaghane";
    indir();
  });
  yukle("bugun");
  setInterval(() => {
    if (!document.hidden) {
      yukle();
    }
  }, 60000);
}
