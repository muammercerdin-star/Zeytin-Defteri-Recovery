// Tahmini saat (İP9 §4): tahmini = şimdi + (işlenen kalan kg + öndekilerin kg toplamı) / kapasite.
// Saf hesap: veritabanı ve saat dışarıdan gelir. Gerçek saatlerle kendini düzeltme ikinci aşamadır.
import { DAKIKA, GUN_MS, SAAT, TR_OFFSET_MS, saatDakika } from "./zaman.mjs";

const GUNLER = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];
const AYLAR = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];

export const YUVARLAMA_MS = 10 * DAKIKA;

/** Çiftçiye "civarı" diye gösterilen saat: 10 dakikaya YUKARI yuvarlanır (erken gelip beklemesin). */
export function yukariYuvarla(ms) {
  return Math.ceil(ms / YUVARLAMA_MS) * YUVARLAMA_MS;
}

function kapasiteOf(kapasite) {
  const k = Number(kapasite);
  if (!Number.isFinite(k) || k <= 0) {
    return 1200;
  }
  return k;
}

/**
 * Etkin başlama: gerçek başlama + duraklamada geçen süre (YD17, goc-durakla-2.sql: durak_ms). Göç yoksa durak_ms yoktur
 * ve baslama zaten (eski davranışla) duraklama kadar ileri alınmıştır.
 */
export function etkinBaslama(satir, simdi) {
  const bas = Number(satir.baslama || simdi);
  return bas + Math.max(0, Number(satir.durak_ms) || 0);
}

/** İşlenen satırın kalan kilosu: başlamadan bu yana kapasite kadar işlendiği varsayılır; eksiye düşmez. */
export function kalanKg(satir, kapasite, simdi) {
  const k = kapasiteOf(kapasite);
  const gecen = Math.max(0, simdi - etkinBaslama(satir, simdi));
  const islenen = (gecen / SAAT) * k;
  return Math.max(0, Number(satir.kg) - islenen);
}

/**
 * Sıradaki ve işlenen satırlar için tahmin.
 * satirlar: {id, durum, konum, kg, baslama} (bitti/iptal yok sayılır).
 * Dönen: { byId: {id: {baslangic, bitis}}, kuyrukSonu, bekleyen, bekleyenKg }
 */
export function netBekliyor(s) {
  return s.brut_kg != null && s.dara_kg == null;
}

export function tahminEt(satirlar, kapasite, simdi, goz = null, bosalan = null, tartim = null) {
  const k = kapasiteOf(kapasite);
  const isleniyor = satirlar.filter((s) => s.durum === "isleniyor");
  const sirada = satirlar.filter((s) => s.durum === "sirada");
  sirada.sort((a, b) => Number(a.konum) - Number(b.konum));
  const byId = {};
  // Kuyruk her iki yolda da kalan kiloya göre ilerler.
  let sonBitis = bosalan ? null : simdi;
  let kalan = 0;
  for (const s of isleniyor) {
    kalan += kalanKg(s, k, simdi);
    if (bosalan) {
      const acik = goz.atama.filter(a => a.sira_id === s.id);
      const plan = netBekliyor(tartim?.get(Number(s.id)) || s)
        ? null
        : Math.max(1, Math.round(s.kg / goz.hedef_kg), Math.ceil(s.kg / goz.en_cok_kg));
      const dolum = (bosalan.get(s.id) || 0) + acik.length;
      const belli = plan != null && dolum >= plan && acik.length > 0 && acik.every(a => a.bitis_ms != null);
      const bitis = belli ? Math.max(...acik.map(a => a.bitis_ms)) : null;
      byId[s.id] = {
        baslangic: s.baslama,
        bitis: belli ? Math.max(simdi, bitis) : null,
        akis: {
          asama: acik.length ? "malaksorde" : "havuzda",
          goz_dolum: dolum,
          goz_plan: plan,
          goz_bitis_ms: bitis,
        },
      };
      if (belli) {
        sonBitis = Math.max(sonBitis ?? simdi, simdi, bitis);
      }
      continue;
    }
    const sure = goz ? goz.sure_dk * DAKIKA : (Number(s.kg) / k) * SAAT;
    const bitis = etkinBaslama(s, simdi) + sure;
    sonBitis = Math.max(sonBitis, bitis);
    byId[s.id] = { baslangic: Number(s.baslama || simdi), bitis: Math.max(simdi, bitis) };
    if (goz) {
      byId[s.id].gozBitis = bitis;
    }
  }
  let imlec = simdi + (kalan / k) * SAAT;
  let bekleyenKg = 0;
  for (const s of sirada) {
    const sure = (Number(s.kg) / k) * SAAT;
    const bitis = imlec + Math.max(sure, (goz?.sure_dk || 0) * DAKIKA);
    byId[s.id] = { baslangic: imlec, bitis };
    if (goz) {
      sonBitis = Math.max(sonBitis ?? simdi, bitis);
    }
    imlec += sure;
    bekleyenKg += Number(s.kg);
  }
  const belirsiz = bosalan && isleniyor.some(s => byId[s.id].akis.goz_plan === null);
  const panelSonu = belirsiz ? null : bosalan && !sirada.length ? sonBitis : goz ? Math.max(imlec, sonBitis ?? imlec) : imlec;
  return { byId, panelSonu, kuyrukSonu: imlec, bekleyen: sirada.length, bekleyenKg };
}

/** Bir satırın önünde sırada bekleyen kişi sayısı (işlenen sayılmaz; taslaktaki "önünüzde 2 kişi"). */
export function onundekiler(satirlar, satir) {
  if (satir.durum !== "sirada") {
    return 0;
  }
  let n = 0;
  for (const s of satirlar) {
    if (s.durum === "sirada" && Number(s.konum) < Number(satir.konum)) {
      n += 1;
    }
  }
  return n;
}

/** Ekranda gösterilecek yuvarlanmış saat. */
export function gosterilenSaat(ms) {
  return saatDakika(yukariYuvarla(ms));
}

/** Türkiye takvim gününe göre iki anın gün farkı (bugün 0, yarın 1, dün -1). */
export function gunFarki(ms, simdi) {
  const a = new Date(ms + TR_OFFSET_MS).toISOString().slice(0, 10);
  const b = new Date(simdi + TR_OFFSET_MS).toISOString().slice(0, 10);
  return Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / GUN_MS);
}

/**
 * Tahminin gün eki: aynı gün "" (yalnız saat), ertesi gün "yarın", bir hafta içinde hafta günü ("Perşembe"),
 * daha uzaksa tarih ("1 Ara"). 3 gün biriken sırada "12:00" değil "Perşembe 12:00" demek için.
 */
export function gunOneki(ms, simdi) {
  const fark = gunFarki(ms, simdi);
  if (fark <= 0) {
    return "";
  }
  if (fark === 1) {
    return "yarın";
  }
  const tr = new Date(ms + TR_OFFSET_MS);
  if (fark < 7) {
    return GUNLER[tr.getUTCDay()];
  }
  return tr.getUTCDate() + " " + AYLAR[tr.getUTCMonth()];
}

/** Gün ekiyle birlikte yuvarlanmış saat: "12:00", "yarın 12:00" ya da "Perşembe 12:00". */
export function gosterilenGun(ms, simdi) {
  // Gün, yazılan (yuvarlanmış) saate göre bulunur: 23:52 "00:00" diye yazılır ve o artık yarındır.
  const on = gunOneki(yukariYuvarla(ms), simdi);
  const saat = gosterilenSaat(ms);
  return on ? on + " " + saat : saat;
}
