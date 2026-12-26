// T5: Yağ deposu, ambalaj ve pirina için saf hesap ve şifrelenecek kayıt kurucuları.
// DOM, ağ ya da tarayıcı depolaması içermez; hem web ekranları hem Node testleri doğrudan kullanır.

export const TANK_TURLERI = [
  ["HAK", "Hak yağı"],
  ["ALIM", "Alınan yağ"],
  ["EMANET", "Emanet yağ"],
  ["DIGER", "Diğer"],
];

export const AMBALAJ_TURLERI = [
  ["TENEKE16", "16 lt teneke"],
  ["BIDON5", "5 lt bidon"],
  ["BIDON_YESIL", "Yeşil bidon"],
  ["DIGER", "Diğer"],
];

export const TANK_UYARI_YUZDE = 90;
const SEBEP_EN_COK = 240;
/** YD38: hareketi yazan kullanıcının adı; şifreli açıklamanın içindedir, sunucu okuyamaz. */
const KIM_EN_COK = 60;
const NOT_EN_COK = 240;
const TEDARIKCI_EN_COK = 120;

export function yuvarla1(n) {
  return Math.round(Number(n) * 10) / 10;
}

export function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

export function besBasamak(yuzde) {
  const n = Number(yuzde);
  if (!Number.isFinite(n) || n <= 0) {
    return 0;
  }
  if (n >= 100) {
    return 100;
  }
  return Math.round(n / 5) * 5;
}

export function tankTuruAdi(tur) {
  for (const [kod, ad] of TANK_TURLERI) {
    if (kod === tur) {
      return ad;
    }
  }
  return "Diğer";
}

export function ambalajTuruAdi(tur) {
  for (const [kod, ad] of AMBALAJ_TURLERI) {
    if (kod === tur) {
      return ad;
    }
  }
  return "Diğer";
}

export function litreMetni(deger) {
  const n = yuvarla2(Number(deger) || 0);
  return n.toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " lt";
}

export function tonMetni(deger) {
  const n = yuvarla2(Number(deger) || 0);
  return n.toLocaleString("tr-TR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " ton";
}

function temizMetin(deger, ust) {
  const s = String(deger === undefined || deger === null ? "" : deger).replace(/\s+/g, " ").trim();
  if (!s) {
    return "";
  }
  return s.slice(0, ust);
}

/** Tank doluluk yüzdesi, 5'lik CSS çubuk basamağı ve %90 üstü uyarı bayrağı. */
export function tankDurumu(tank, hareketler) {
  const kapasiteLt = yuvarla2(Number(tank && tank.kapasite_lt) || 0);
  let netLt = 0;
  if (Array.isArray(hareketler)) {
    for (const h of hareketler) {
      if (!h || Number(h.silindi) === 1 || Number(h.tank_id) !== Number(tank.id)) {
        continue;
      }
      const miktar = Number(h.lt) || 0;
      if (h.yon === "GIRIS") {
        netLt += miktar;
      } else if (h.yon === "CIKIS") {
        netLt -= miktar;
      }
    }
    netLt = yuvarla2(netLt);
  } else {
    netLt = yuvarla2(Number(tank && tank.dolu_lt) || 0);
  }
  const doluLt = netLt < 0 ? 0 : netLt;
  const dolulukYuzde = kapasiteLt > 0 ? yuvarla1((doluLt / kapasiteLt) * 100) : 0;
  const aktif = Number(tank && tank.aktif) !== 0;
  const uyari = aktif && dolulukYuzde > TANK_UYARI_YUZDE;
  const cubukBasamak = besBasamak(dolulukYuzde);
  return {
    doluLt,
    netLt,
    kapasiteLt,
    dolulukYuzde,
    cubukBasamak,
    aktif,
    uyari,
  };
}

/** EMANET tanklarındaki silinmemiş hareketlerden üretici bazında bakiye listesi ve toplam emanet litresi. */
export function emanetBakiyeleri(hareketler, tanklar) {
  const emanetTanklar = new Set();
  for (const t of tanklar || []) {
    if (t && t.tur === "EMANET") {
      emanetTanklar.add(Number(t.id));
    }
  }
  const harita = new Map();
  for (const h of hareketler || []) {
    if (!h || Number(h.silindi) === 1 || h.uretici_id === null || h.uretici_id === undefined) {
      continue;
    }
    const emanetMi = emanetTanklar.size > 0 ? emanetTanklar.has(Number(h.tank_id)) : h.tank_tur === "EMANET";
    if (!emanetMi) {
      continue;
    }
    const uid = Number(h.uretici_id);
    const kayit = harita.get(uid) || { uretici_id: uid, giris_lt: 0, cikis_lt: 0 };
    const lt = Number(h.lt) || 0;
    if (h.yon === "GIRIS") {
      kayit.giris_lt = yuvarla2(kayit.giris_lt + lt);
    } else if (h.yon === "CIKIS") {
      kayit.cikis_lt = yuvarla2(kayit.cikis_lt + lt);
    }
    harita.set(uid, kayit);
  }
  const emanetler = [];
  let toplamLt = 0;
  const sirali = [...harita.values()].sort((a, b) => a.uretici_id - b.uretici_id);
  for (const k of sirali) {
    const bakiye = yuvarla2(k.giris_lt - k.cikis_lt);
    if (bakiye > 0.005) {
      emanetler.push({
        uretici_id: k.uretici_id,
        giris_lt: k.giris_lt,
        cikis_lt: k.cikis_lt,
        bakiye_lt: bakiye,
      });
      toplamLt = yuvarla2(toplamLt + bakiye);
    }
  }
  return { emanetler, toplamLt };
}

/** Ambalaj hareketlerinden TENEKE16, BIDON5, BIDON_YESIL ve DIGER stok ve eşik altı uyarı hesabı. */
export function stokTurleri(liste) {
  if (!liste) return AMBALAJ_TURLERI;
  return [...liste.map(t=>[t.eski_tur || "K"+t.id,t.ad+" "+t.litre+" lt"]),["DIGER","Diğer"]];
}

export function ambalajOzeti(hareketler, esikler, liste) {
  const tEsik = esikler && Number.isInteger(Number(esikler.teneke16_esik)) ? Number(esikler.teneke16_esik) : 20;
  const bEsik = esikler && Number.isInteger(Number(esikler.bidon5_esik)) ? Number(esikler.bidon5_esik) : 20;
  const yEsik = esikler && Number.isInteger(Number(esikler.bidon_yesil_esik)) ? Number(esikler.bidon_yesil_esik) : 10;
  const sayac = {
    TENEKE16: { giris: 0, cikis: 0 },
    BIDON5: { giris: 0, cikis: 0 },
    BIDON_YESIL: { giris: 0, cikis: 0 },
    DIGER: { giris: 0, cikis: 0 },
  };
  for (const t of liste||[]) {
    if (!t.eski_tur) sayac["K"+t.id] = {giris:0,cikis:0};
  }
  for (const h of hareketler || []) {
    const kod = h?.tur_id ? "K"+h.tur_id : h?.tur;
    if (!h || Number(h.silindi) === 1 || !sayac[kod]) {
      continue;
    }
    const adet = Math.floor(Number(h.adet) || 0);
    if (h.yon === "GIRIS") {
      sayac[kod].giris += adet;
    } else if (h.yon === "CIKIS") {
      sayac[kod].cikis += adet;
    }
  }
  const sonuc = {};
  for (const [kod] of stokTurleri(liste)) {
    const mevcut = sayac[kod].giris - sayac[kod].cikis;
    const hareketVar = sayac[kod].giris > 0 || sayac[kod].cikis > 0;
    let esik = null;
    if (kod === "TENEKE16") {
      esik = tEsik;
    } else if (kod === "BIDON5") {
      esik = bEsik;
    } else if (kod === "BIDON_YESIL") {
      esik = yEsik;
    } else if (kod.startsWith("K")) {
      esik = liste.find(t=>"K"+t.id===kod).esik;
    }
    const uyari = hareketVar && esik !== null && esik > 0 && mevcut < esik;
    sonuc[kod] = {
      giris: sayac[kod].giris,
      cikis: sayac[kod].cikis,
      mevcut,
      esik,
      uyari,
    };
  }
  return sonuc;
}

/** Günlük pirina kayıtlarından bugünkü ton, toplam ton ve yeniden eskiye sıralı liste. */
export function pirinaOzeti(gunler, bugun) {
  const temiz = [];
  let toplamTon = 0;
  let bugunTon = 0;
  for (const g of gunler || []) {
    if (!g || !g.gun) {
      continue;
    }
    const ton = yuvarla2(Number(g.ton) || 0);
    temiz.push({ gun: String(g.gun), ton });
    toplamTon = yuvarla2(toplamTon + ton);
    if (String(g.gun) === String(bugun)) {
      bugunTon = ton;
    }
  }
  temiz.sort((a, b) => (a.gun < b.gun ? 1 : a.gun > b.gun ? -1 : 0));
  return {
    bugunTon,
    toplamTon,
    gunler: temiz,
  };
}

/** stok_hareket.aciklama_sifreli içine şifrelenecek JSON nesnesi (sebep zorunlu). */
export function stokAciklamaNesnesi(girdi) {
  const sebep = temizMetin(girdi && girdi.sebep, SEBEP_EN_COK);
  if (!sebep) {
    return { hata: "Sebep yazılmalı." };
  }
  const tur = temizMetin((girdi && girdi.tur) || "DUZELTME", 32) || "DUZELTME";
  const nesne = { v: 1, tur, sebep };
  const kim = temizMetin(girdi && girdi.kim, KIM_EN_COK);
  if (kim) {
    nesne.kim = kim;
  }
  const not = temizMetin(girdi && girdi.not, NOT_EN_COK);
  if (not) {
    nesne.not = not;
  }
  return { nesne };
}

/** ambalaj_hareket.aciklama_sifreli içine şifrelenecek JSON nesnesi (fiyat ve açıklama şifreli kalır). */
export function ambalajAciklamaNesnesi(girdi) {
  const tur = temizMetin((girdi && girdi.tur) || "ALIM", 32) || "ALIM";
  const sebep = temizMetin(girdi && girdi.sebep, SEBEP_EN_COK);
  if (tur === "DUZELTME" && !sebep) {
    return { hata: "Düzeltme sebebi yazılmalı." };
  }
  const nesne = { v: 1, tur };
  const kim = temizMetin(girdi && girdi.kim, KIM_EN_COK);
  if (kim) {
    nesne.kim = kim;
  }
  if (sebep) {
    nesne.sebep = sebep;
  }
  const tedarikci = temizMetin(girdi && girdi.tedarikci, TEDARIKCI_EN_COK);
  if (tedarikci) {
    nesne.tedarikci = tedarikci;
  }
  if (girdi && Number.isInteger(girdi.birimKurus) && girdi.birimKurus >= 0) {
    nesne.birim_kurus = girdi.birimKurus;
  }
  if (girdi && Number.isInteger(girdi.tutarKurus) && girdi.tutarKurus >= 0) {
    nesne.tutar_kurus = girdi.tutarKurus;
  }
  const not = temizMetin(girdi && girdi.not, NOT_EN_COK);
  if (not) {
    nesne.not = not;
  }
  return { nesne };
}

/** Teslim işlem kimliğinden deterministik alt op_id'lerle teslim stok gövdesi üretir. */
export function teslimStokPlani(girdi) {
  const kok = String((girdi && girdi.teslimOp) || "").slice(0, 36);
  if (kok.length < 8) {
    return null;
  }
  const hakLt = yuvarla2(Math.max(0, Number(girdi && girdi.hakLt) || 0));
  const emanetLt = yuvarla2(Math.max(0, Number(girdi && girdi.emanetLt) || 0));
  const teneke16 = Math.max(0, Math.floor(Number(girdi && girdi.teneke16) || 0));
  const bidon5 = Math.max(0, Math.floor(Number(girdi && girdi.bidon5) || 0));
  const bidonYesil = Math.max(0, Math.floor(Number(girdi && girdi.bidonYesil) || 0));
  const plan = {
    hak_lt: hakLt,
    emanet_lt: emanetLt,
    teneke16,
    bidon5,
  };
  if (hakLt > 0) {
    plan.hak_op_id = kok + "-sh";
  }
  if (emanetLt > 0) {
    plan.emanet_op_id = kok + "-se";
  }
  if (teneke16 > 0) {
    plan.teneke16_op_id = kok + "-at";
  }
  if (bidon5 > 0) {
    plan.bidon5_op_id = kok + "-ab";
  }
  if (bidonYesil > 0) {
    plan.bidon_yesil = bidonYesil;
    plan.bidon_yesil_op_id = kok + "-ay";
  }
  return plan;
}

const TR_OFFSET_MS = 3 * 60 * 60 * 1000;
const SAAT_DESENI = /^([01][0-9]|2[0-3]):([0-5][0-9])$/;

function stokYaghaneGunu(ms, gunBaslangic) {
  const m = SAAT_DESENI.exec(String(gunBaslangic || ""));
  const dk = m ? Number(m[1]) * 60 + Number(m[2]) : 5 * 60;
  return new Date(Number(ms) + TR_OFFSET_MS - dk * 60000).toISOString().slice(0, 10);
}

/**
 * YD17.4 (P5): Bir stok hareketi gerçek hak yağı girişi mi?
 * Geri alınmış (silindi = 1) ya da çıkış hareketleri hariç; hem HAK türündeki tanka girişleri hem de
 * teslimde varsayılan tanka yazılan hak yağı girişlerini (sira_id dolu ve op_id "-sh" ile biten) kapsar.
 */
export function hakYagiHareketiMi(h, tankTurHarita = null) {
  if (!h || Number(h.silindi) === 1 || h.yon !== "GIRIS") {
    return false;
  }
  const tur = h.tank_tur || (tankTurHarita && tankTurHarita.get(Number(h.tank_id))) || null;
  if (tur === "HAK") {
    return true;
  }
  const op = typeof h.op_id === "string" ? h.op_id : "";
  return h.sira_id !== null && h.sira_id !== undefined && op.endsWith("-sh");
}

/**
 * YD17.4 (P5): [bas, son] aralığındaki gerçek hak yağı girişleri toplamı (lt), geri almalar düşülmüş.
 * Teorik sira.hak_yag değil, stok_hareket tablosundaki gerçek girişleri kullanır.
 */
export function gercekHakYagiLt(hareketler, bas, son, gunBaslangic = "05:00", tanklar = null) {
  const tankTurHarita = new Map();
  for (const t of Array.isArray(tanklar) ? tanklar : []) {
    if (t && t.id !== undefined && t.id !== null) {
      tankTurHarita.set(Number(t.id), t.tur || "DIGER");
    }
  }
  let toplam = 0;
  for (const h of Array.isArray(hareketler) ? hareketler : []) {
    if (!hakYagiHareketiMi(h, tankTurHarita)) {
      continue;
    }
    const lt = Number(h.lt);
    if (!Number.isFinite(lt) || lt <= 0) {
      continue;
    }
    if (bas || son) {
      const hGun = h.gun || (h.zaman !== undefined && h.zaman !== null ? stokYaghaneGunu(h.zaman, gunBaslangic) : null);
      if (!hGun || (bas && hGun < bas) || (son && hGun > son)) {
        continue;
      }
    }
    toplam += lt;
  }
  return yuvarla2(toplam);
}
