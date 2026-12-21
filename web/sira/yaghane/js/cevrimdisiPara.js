// YD19 (Ç3, T4) — Çevrimdışı para: tahsilat, masraf ve tahsilatlı teslim cihaz kuyruğuna girer.
// - Kuyruk kaydı sunucuya gidecek gövdenin aynısıdır: tutar, kategori, not şifreli (veri_sifreli); düz tutar yok.
// - /cari ve /kasa kayıtlarında op_id şifreli kaydın parçasıdır (kayitSifrele op'a bağlı): çakışan kayıt yeniden
//   gönderilirken op_id DEĞİŞMEZ (op_sabit). Sunucu bu uçlarda reddi saklamaz; aynı op ikinci kez yazılmaz.
// - Teslimde dış op_id (tekSefer) yenilenebilir; cari/kasa satırlarının op'ları gövdede aynı kalır.
// - Saklı cari: üretici ve cari satırları sunucudan geldiği gibi (şifreli) 7 gün saklanır; personel adı saklanmaz.
import { cihazKuyrugu } from "./cevrimdisiKuyruk.js";

export const CARI_SAKLI_ANAHTARI = "zs_cevrimdisi_cari";
export const CARI_OMRU_MS = 7 * 24 * 60 * 60 * 1000;
const SAAT_KAYMA_PAYI_MS = 10 * 60 * 1000;

/** Para işlemini kuyruğa koyar. tur: "para" (/cari, /kasa) ya da "teslim". Aynı op ikinci kez eklenmez. */
export function paraKuyruga(d, veri, { tur, yol, govde, ozet, id = null, zaman = Date.now() }) {
  const k = cihazKuyrugu(d);
  const mevcut = k.liste().find((x) => x.govde && x.govde.op_id === govde.op_id);
  if (mevcut) {
    return mevcut;
  }
  const islem = {
    tur,
    id,
    yol,
    govde,
    ozet,
    cevrimdisi: true,
    op_sabit: tur === "para",
    iz: veri && veri.ayar ? veri.ayar.anahtar_izi || null : null,
    zaman: Number(zaman),
  };
  k.ekle(islem);
  return islem;
}

function paraKayitlari(d) {
  if (!d) {
    return [];
  }
  return cihazKuyrugu(d)
    .liste()
    .filter((x) => x && x.govde && (x.tur === "para" || x.tur === "teslim"));
}

/**
 * Kuyruktaki (gönderilmemiş) cari satırları, sunucu satırı biçiminde: {id: "yerel-<op>", op_id, uretici_id, sira_id,
 * zaman, veri_sifreli, bekliyor: true}. Bakiye ve ekstre bunları da sayar ("gönderilmedi" işaretiyle).
 */
export function kuyruktakiCariSatirlari(d) {
  const l = [];
  for (const x of paraKayitlari(d)) {
    const g = x.govde;
    if (x.tur === "para" && /\/api\/yaghane\/cari$/.test(x.yol) && g.veri_sifreli) {
      l.push({ id: "yerel-" + g.op_id, op_id: g.op_id, uretici_id: g.uretici_id, sira_id: g.sira_id ?? null, zaman: x.zaman, ters_id: null, silindi: 0, veri_sifreli: g.veri_sifreli, bekliyor: true });
    } else if (x.tur === "teslim" && Array.isArray(g.hareketler)) {
      for (const h of g.hareketler) {
        l.push({ id: "yerel-" + h.op_id, op_id: h.op_id, uretici_id: g.uretici_id, sira_id: x.id, zaman: x.zaman, ters_id: null, silindi: 0, veri_sifreli: h.veri_sifreli, bekliyor: true });
      }
    }
  }
  return l;
}

/** Kuyruktaki kasa satırları (masraf/giriş, tahsilatın ve teslimin kasa satırı), sunucu satırı biçiminde. */
export function kuyruktakiKasaSatirlari(d) {
  const l = [];
  const ekle = (op, kaynak, veriSifreli, zaman) => l.push({ id: "yerel-" + op, op_id: op, kaynak, veri_sifreli: veriSifreli, zaman, iptal: 0, surum: 1, bekliyor: true });
  for (const x of paraKayitlari(d)) {
    const g = x.govde;
    if (x.tur === "para" && /\/api\/yaghane\/kasa$/.test(x.yol)) {
      ekle(g.op_id, g.kaynak, g.veri_sifreli, x.zaman);
    } else if (x.tur === "para" && g.kasa && g.kasa.op_id) {
      ekle(g.kasa.op_id, "CARI", g.kasa.veri_sifreli, x.zaman);
    } else if (x.tur === "teslim" && Array.isArray(g.kasa)) {
      for (const k of g.kasa) {
        ekle(k.op_id, "CARI", k.veri_sifreli, x.zaman);
      }
    }
  }
  return l;
}

/** Bu sıra için kuyrukta teslim var mı (aynı sıra iki kez teslim kuyruğa girmesin). */
export function kuyruktaTeslimVar(d, siraId) {
  return paraKayitlari(d).some((x) => x.tur === "teslim" && String(x.id) === String(siraId));
}

/** Bekleyen para kaydı sayısı (gün kapanışı bunlar varken yapılmaz). */
export function bekleyenParaSayisi(d) {
  return paraKayitlari(d).length;
}

/**
 * Sunucudan gelen şifreli üretici ve cari satırlarını saklar. kisaAd ve anahtar izi birlikte saklanır; başka fabrika
 * ya da başka anahtarla okunmaz. Yer yetmezse sessizce eski kaydı siler (çevrimdışı tahsilat o zaman açılmaz).
 */
export function cariSakla(d, { kisaAd, iz, ureticiler, hareketler }, simdi = Date.now()) {
  if (!d || !kisaAd) {
    return false;
  }
  const kayit = {
    v: 1,
    zaman: Number(simdi),
    kisa: kisaAd,
    iz: iz || null,
    ureticiler: (ureticiler || []).map((u) => ({ id: u.id, op_id: u.op_id, olusturma: u.olusturma, veri_sifreli: u.veri_sifreli })),
    hareketler: (hareketler || []).map((h) => ({ id: h.id, uretici_id: h.uretici_id, sira_id: h.sira_id ?? null, zaman: h.zaman, ters_id: h.ters_id ?? null, silindi: h.silindi ?? 0, op_id: h.op_id, veri_sifreli: h.veri_sifreli })),
  };
  try {
    d.setItem(CARI_SAKLI_ANAHTARI, JSON.stringify(kayit));
    return true;
  } catch {
    try {
      d.removeItem(CARI_SAKLI_ANAHTARI);
    } catch {
      // yok sayılır
    }
    return false;
  }
}

/** Saklı cari: 7 günden eski, gelecekten, başka fabrika ya da başka anahtar izliyse null (ve silinir). */
export function cariOku(d, { kisaAd, iz }, simdi = Date.now()) {
  if (!d) {
    return null;
  }
  let k = null;
  try {
    k = JSON.parse(d.getItem(CARI_SAKLI_ANAHTARI) || "null");
  } catch {
    k = null;
  }
  if (!k || k.v !== 1 || !Array.isArray(k.ureticiler) || !Array.isArray(k.hareketler)) {
    return null;
  }
  const yas = Number(simdi) - Number(k.zaman);
  if (!(yas >= -SAAT_KAYMA_PAYI_MS) || yas > CARI_OMRU_MS) {
    d.removeItem(CARI_SAKLI_ANAHTARI);
    return null;
  }
  if (k.kisa !== kisaAd || (iz && k.iz && k.iz !== iz)) {
    return null;
  }
  return { zaman: Number(k.zaman), ureticiler: k.ureticiler, hareketler: k.hareketler };
}

export function cariSil(d) {
  if (d) {
    d.removeItem(CARI_SAKLI_ANAHTARI);
  }
}

/** "08:12 itibarıyla" (bakiye son eşitlemeye göre). */
export function itibarenMetni(zaman) {
  const t = new Date(Number(zaman));
  return String(t.getHours()).padStart(2, "0") + ":" + String(t.getMinutes()).padStart(2, "0") + " itibarıyla";
}
