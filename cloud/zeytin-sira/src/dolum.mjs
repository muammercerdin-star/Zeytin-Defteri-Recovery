import { gocBidonVar } from "./sema.mjs";
import { turler } from "./bidon.mjs";
// YD16 — Yağcı istasyonu sunucu modülü: tank sayacı, bidon kırılımı, fabrikadan teneke/bidon adedi,
// yesil_bidon_lt / skt_ay ayarları, 10 dk düzeltme denetimi, YAG_GIRILDI / YAG_DUZELTILDI olayları
// ve dolum cihazına giden cevaplardan fiyat/ücret alanlarının temizlenmesi.
// Kişisel veri yoktur; tüm alanlar sayıdır. Göç (goc-dolum.sql) yoksa dolum nesnesi yok sayılır ve eski akış sürer.
import { DUZELTME_SURESI_MESAJ, DUZELTME_SURESI_MS, NOBET_GEREKLI_MESAJ, olayEkleSorgusu, olayKimlik } from "./iz.mjs";
import { gocDolum2Var, gocDolumVar, gocOlayVar } from "./sema.mjs";

export const GOC_DOLUM = "Yağcı istasyonu için veritabanı güncellemesi (goc-dolum.sql) henüz uygulanmadı.";
export const GOC_DOLUM_2 = "Fabrikadan yeşil bidon için veritabanı güncellemesi (goc-dolum-2.sql) henüz uygulanmadı.";
export const VARSAYILAN_YESIL_BIDON_LT = 55;
export const VARSAYILAN_SKT_AY = 12;
export const YESIL_BIDON_ALT = 1;
export const YESIL_BIDON_UST = 250;
export const SKT_AY_ALT = 1;
export const SKT_AY_UST = 36;
export const ADET_UST = 200;
export const YARIM_LT_UST = 1000;
export const KURUS_EN_COK = 10000000;
export const TENEKE16_LT = 16;
export const BIDON5_LT = 5;

function bosIse(deger) {
  return deger === undefined || deger === null;
}

function yuvarla2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function sayiOku(deger, alt, ust) {
  if (typeof deger !== "number" || !Number.isFinite(deger)) {
    return null;
  }
  if (deger < alt || deger > ust) {
    return null;
  }
  return yuvarla2(deger);
}

function tamSayiOku(deger, alt, ust) {
  if (typeof deger !== "number" || !Number.isInteger(deger)) {
    return null;
  }
  if (deger < alt || deger > ust) {
    return null;
  }
  return deger;
}

function ikiliOku(deger) {
  if (deger === true || deger === 1) {
    return 1;
  }
  if (deger === false || deger === 0) {
    return 0;
  }
  return null;
}

/** Tutmama eşiği: max(2 lt, tankın %1'i). */
export function dolumEsigi(tankLt) {
  return Math.max(2, Number(tankLt || 0) * 0.01);
}

/**
 * Kırılım toplamını ve tank farkını sunucuda hesaplar (istemciden gelen fark_lt'ye güvenilmez).
 * Kırılım hepsi 0 ise fark 0 sayılır (yalnız tank yazılır).
 */
export function dolumFarkHesapla(d) {
  const dolu = Number(d.dolu_adet || 0);
  const bidonLt = Number(d.bidon_lt || VARSAYILAN_YESIL_BIDON_LT);
  const yarim = Number(d.yarim_lt || 0);
  const teneke = Number(d.teneke16_adet || 0);
  const bidon5 = Number(d.bidon5_adet || 0);
  const tank = Number(d.tank_lt || 0);
  const kirilimGirildi = d.toplam>0 || dolu > 0 || yarim > 0 || teneke > 0 || bidon5 > 0;
  const kirilimToplam = yuvarla2(d.toplam ?? (dolu * bidonLt + yarim + teneke * TENEKE16_LT + bidon5 * BIDON5_LT));
  const farkLt = kirilimGirildi ? yuvarla2(tank - kirilimToplam) : 0;
  const esik = dolumEsigi(tank);
  const esikAsildi = kirilimGirildi && Math.abs(farkLt) > esik;
  return {
    kirilimGirildi,
    kirilimToplam,
    fark_lt: farkLt,
    esik,
    esikAsildi,
  };
}

/**
 * bitti/yag isteğindeki isteğe bağlı dolum nesnesini doğrular ve fark_lt'yi sunucuda hesaplar.
 * dolum gönderilmediyse null döner (eski davranış korunur).
 * secenek.goc2 === false ise (goc-dolum-2.sql yok) yesil_fabrika_adet sessizce yok sayılır.
 */
export function dolumOku(veri, yagLt, varsayilanBidonLt, Hata, secenek) {
  if (!veri || veri.dolum === undefined || veri.dolum === null) {
    return null;
  }
  if (typeof veri.dolum !== "object" || Array.isArray(veri.dolum)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Dolum kırılımı geçerli bir nesne olmalı.");
  }
  if (yagLt === null || yagLt === undefined || !(Number(yagLt) > 0)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Dolum kırılımı için tank yağ litresi (yag_kg) gerekli.");
  }
  const goc2 = !(secenek && secenek.goc2 === false);
  const ham = veri.dolum;
  const tankLt = yuvarla2(Number(yagLt));
  if (!bosIse(ham.tank_lt)) {
    const gelenTank = sayiOku(ham.tank_lt, 0.1, 100000);
    if (gelenTank === null || Math.abs(gelenTank - tankLt) > 0.001) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Tank litresi (tank_lt) yağ miktarıyla (yag_kg) aynı olmalı.");
    }
  }
  const temelBidonLt = Number(varsayilanBidonLt) || VARSAYILAN_YESIL_BIDON_LT;
  const bidonLt = bosIse(ham.bidon_lt) ? temelBidonLt : sayiOku(ham.bidon_lt, YESIL_BIDON_ALT, YESIL_BIDON_UST);
  if (bidonLt === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Bidon litresi 1 ile 250 arasında olmalı.");
  }
  const doluAdet = bosIse(ham.dolu_adet) ? 0 : tamSayiOku(ham.dolu_adet, 0, ADET_UST);
  if (doluAdet === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Dolu bidon adedi 0 ile 200 arasında tam sayı olmalı.");
  }
  const yarimLt = bosIse(ham.yarim_lt) ? 0 : sayiOku(ham.yarim_lt, 0, YARIM_LT_UST);
  if (yarimLt === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Yarım bidon litresi 0 ile 1000 arasında olmalı.");
  }
  const teneke16Adet = bosIse(ham.teneke16_adet) ? 0 : tamSayiOku(ham.teneke16_adet, 0, ADET_UST);
  if (teneke16Adet === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "16 lt teneke adedi 0 ile 200 arasında tam sayı olmalı.");
  }
  const bidon5Adet = bosIse(ham.bidon5_adet) ? 0 : tamSayiOku(ham.bidon5_adet, 0, ADET_UST);
  if (bidon5Adet === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "5 lt bidon adedi 0 ile 200 arasında tam sayı olmalı.");
  }
  let yesilFabrikaAdet = 0;
  if (goc2) {
    const okunan = bosIse(ham.yesil_fabrika_adet) ? 0 : tamSayiOku(ham.yesil_fabrika_adet, 0, ADET_UST);
    if (okunan === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Fabrikadan yeşil bidon adedi 0 ile 200 arasında tam sayı olmalı.");
    }
    const yesilKapSayisi = doluAdet + (yarimLt > 0 ? 1 : 0);
    if (okunan > yesilKapSayisi) {
      throw new Hata(
        400,
        "GECERSIZ_ISTEK",
        "Fabrikadan yeşil bidon adedi doldurulan yeşil kap sayısını (" + yesilKapSayisi + ") aşamaz."
      );
    }
    yesilFabrikaAdet = okunan;
  }
  let farkOnaylandi = 0;
  if (!bosIse(ham.fark_onaylandi)) {
    const ok = ikiliOku(ham.fark_onaylandi);
    if (ok === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "fark_onaylandi 0 ya da 1 olmalı.");
    }
    farkOnaylandi = ok;
  }
  const hesap = dolumFarkHesapla({
    toplam: secenek?.toplam,
    tank_lt: tankLt,
    bidon_lt: bidonLt,
    dolu_adet: doluAdet,
    yarim_lt: yarimLt,
    teneke16_adet: teneke16Adet,
    bidon5_adet: bidon5Adet,
  });
  if (hesap.esikAsildi && farkOnaylandi !== 1) {
    const farkYazi = Math.abs(hesap.fark_lt).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
    throw new Hata(400, "FARK_ONAY_GEREKLI", "Tank ile bidon kırılımı arasında " + farkYazi + " lt fark var; \"Tank doğru\" onayı gerekli.");
  }
  const sonuc = {
    tank_lt: tankLt,
    bidon_lt: bidonLt,
    dolu_adet: doluAdet,
    yarim_lt: yarimLt,
    teneke16_adet: teneke16Adet,
    bidon5_adet: bidon5Adet,
    fark_lt: hesap.fark_lt,
    fark_onaylandi: hesap.kirilimGirildi ? farkOnaylandi : 0,
  };
  if (goc2) {
    sonuc.yesil_fabrika_adet = yesilFabrikaAdet;
  }
  return sonuc;
}

/** Fabrikanın yeşil bidon fiyatı (kuruş; göç yoksa ya da boşsa null). */
export async function bidonYesilKurusOku(db, yaghaneId, ySatir = null) {
  if (!(await gocDolum2Var(db))) {
    return null;
  }
  const r = ySatir || (await db.prepare("SELECT bidon_yesil_kurus FROM yaghane WHERE id = ?").bind(yaghaneId).first());
  return r && !bosIse(r.bidon_yesil_kurus) ? Number(r.bidon_yesil_kurus) : null;
}

/** /gun → ayar.dolum: { goc, goc2, yesil_bidon_lt, skt_ay, teneke16_var, bidon5_var, bidon_yesil_var }. Fiyat içermez. */
export async function dolumAyari(db, yaghaneId, kasaAyar, bidonYesilKurus, ySatir = null) {
  const teneke16Var = Boolean(kasaAyar && !bosIse(kasaAyar.teneke16_kurus));
  const bidon5Var = Boolean(kasaAyar && !bosIse(kasaAyar.bidon5_kurus));
  if (!(await gocDolumVar(db))) {
    return {
      goc: false,
      goc2: false,
      yesil_bidon_lt: VARSAYILAN_YESIL_BIDON_LT,
      skt_ay: VARSAYILAN_SKT_AY,
      teneke16_var: teneke16Var,
      bidon5_var: bidon5Var,
      bidon_yesil_var: false,
    };
  }
  const goc2 = await gocDolum2Var(db);
  const r = ySatir || (await db.prepare("SELECT yesil_bidon_lt, skt_ay FROM yaghane WHERE id = ?").bind(yaghaneId).first());
  const yesilKurus =
    bidonYesilKurus !== undefined ? bidonYesilKurus : goc2 ? await bidonYesilKurusOku(db, yaghaneId, ySatir) : null;
  return {
    goc: true,
    goc2,
    yesil_bidon_lt: r && !bosIse(r.yesil_bidon_lt) ? Number(r.yesil_bidon_lt) : VARSAYILAN_YESIL_BIDON_LT,
    skt_ay: r && !bosIse(r.skt_ay) ? Number(r.skt_ay) : VARSAYILAN_SKT_AY,
    teneke16_var: teneke16Var,
    bidon5_var: bidon5Var,
    bidon_yesil_var: Boolean(goc2 && !bosIse(yesilKurus)),
  };
}

/** Fabrikanın güncel yeşil bidon litresi (göç yoksa 55). */
export async function yesilBidonLtOku(db, yaghaneId) {
  if (!(await gocDolumVar(db))) {
    return VARSAYILAN_YESIL_BIDON_LT;
  }
  const r = await db.prepare("SELECT yesil_bidon_lt FROM yaghane WHERE id = ?").bind(yaghaneId).first();
  return r && !bosIse(r.yesil_bidon_lt) ? Number(r.yesil_bidon_lt) : VARSAYILAN_YESIL_BIDON_LT;
}

/** PUT /api/yaghane/ayar: yesil_bidon_lt (1–250), skt_ay (1–36) ve bidon_yesil_kurus (null | 0–10.000.000). */
export async function dolumAyariYaz(db, o, veri, sonuc, Hata) {
  const ltVar = veri.yesil_bidon_lt !== undefined;
  const sktVar = veri.skt_ay !== undefined;
  const fiyatVar = veri.bidon_yesil_kurus !== undefined;
  if (!ltVar && !sktVar && !fiyatVar) {
    return;
  }
  const yeni = {};
  if (ltVar) {
    const v = tamSayiOku(veri.yesil_bidon_lt, YESIL_BIDON_ALT, YESIL_BIDON_UST);
    if (v === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Yeşil bidon litresi 1 ile 250 arasında tam sayı olmalı.");
    }
    yeni.yesil_bidon_lt = v;
  }
  if (sktVar) {
    const v = tamSayiOku(veri.skt_ay, SKT_AY_ALT, SKT_AY_UST);
    if (v === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Son kullanma süresi 1 ile 36 ay arasında tam sayı olmalı.");
    }
    yeni.skt_ay = v;
  }
  if (fiyatVar) {
    let deger = null;
    if (veri.bidon_yesil_kurus !== null) {
      deger = tamSayiOku(veri.bidon_yesil_kurus, 0, KURUS_EN_COK);
      if (deger === null) {
        throw new Hata(400, "GECERSIZ_ISTEK", "Yeşil bidon fiyatı 0 ile 100.000 TL arasında (kuruş, tam sayı) olmalı.");
      }
    }
    yeni.bidon_yesil_kurus = deger;
  }
  if ((ltVar || sktVar) && !(await gocDolumVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_DOLUM);
  }
  if (fiyatVar && !(await gocDolum2Var(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_DOLUM_2);
  }
  const setler = [];
  const bag = [];
  if (ltVar) {
    setler.push("yesil_bidon_lt = ?");
    bag.push(yeni.yesil_bidon_lt);
    sonuc.yesil_bidon_lt = yeni.yesil_bidon_lt;
  }
  if (sktVar) {
    setler.push("skt_ay = ?");
    bag.push(yeni.skt_ay);
    sonuc.skt_ay = yeni.skt_ay;
  }
  if (fiyatVar) {
    setler.push("bidon_yesil_kurus = ?");
    bag.push(yeni.bidon_yesil_kurus);
    sonuc.bidon_yesil_kurus = yeni.bidon_yesil_kurus;
  }
  bag.push(o.yaghane_id);
  await db.prepare("UPDATE yaghane SET " + setler.join(", ") + " WHERE id = ?").bind(...bag).run();
}

/** sira_dolum satırını upsert eder; ilk giren cihaz_id, personel_id ve zaman korunur (10 dk penceresi uzatılamaz). */
export async function dolumKaydet(db, o, siraId, dolum, simdi) {
  if (!dolum || !(await gocDolumVar(db))) {
    return;
  }
  const kim = olayKimlik(o);
  const goc2 = await gocDolum2Var(db);
  if (goc2) {
    const ana = db
      .prepare(
        "INSERT INTO sira_dolum (sira_id, yaghane_id, tank_lt, bidon_lt, dolu_adet, yarim_lt, teneke16_adet, bidon5_adet, yesil_fabrika_adet, fark_lt, fark_onaylandi, cihaz_id, personel_id, zaman) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) " +
          "ON CONFLICT(sira_id) DO UPDATE SET " +
          "tank_lt = excluded.tank_lt, bidon_lt = excluded.bidon_lt, dolu_adet = excluded.dolu_adet, " +
          "yarim_lt = excluded.yarim_lt, teneke16_adet = excluded.teneke16_adet, bidon5_adet = excluded.bidon5_adet, " +
          "yesil_fabrika_adet = excluded.yesil_fabrika_adet, fark_lt = excluded.fark_lt, fark_onaylandi = excluded.fark_onaylandi"
      )
      .bind(
        siraId,
        o.yaghane_id,
        dolum.tank_lt,
        dolum.bidon_lt,
        dolum.dolu_adet,
        dolum.yarim_lt,
        dolum.teneke16_adet,
        dolum.bidon5_adet,
        Number(dolum.yesil_fabrika_adet || 0),
        dolum.fark_lt,
        dolum.fark_onaylandi,
        kim.cihaz_id,
        kim.personel_id,
        simdi
      );
    if (dolum.bidonlar) {
      await db.batch([ana,
        db.prepare("UPDATE sira_bidon SET dolu=0,yarim_lt=0,fabrika=0 WHERE sira_id=?").bind(siraId),
        db.prepare("INSERT INTO sira_bidon(sira_id,tur_id,dolu,yarim_lt,fabrika,litre) " +
          "SELECT ?,json_extract(value,'$.tur_id'),json_extract(value,'$.dolu'),json_extract(value,'$.yarim_lt')," +
          "json_extract(value,'$.fabrika'),json_extract(value,'$.litre') FROM json_each(?) WHERE 1 " +
          "ON CONFLICT(sira_id,tur_id) DO UPDATE SET dolu=excluded.dolu,yarim_lt=excluded.yarim_lt,fabrika=excluded.fabrika")
          .bind(siraId,JSON.stringify(dolum.bidonlar))
      ]);
    } else {
      await ana.run();
    }
    return;
  }
  await db
    .prepare(
      "INSERT INTO sira_dolum (sira_id, yaghane_id, tank_lt, bidon_lt, dolu_adet, yarim_lt, teneke16_adet, bidon5_adet, fark_lt, fark_onaylandi, cihaz_id, personel_id, zaman) " +
        "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) " +
        "ON CONFLICT(sira_id) DO UPDATE SET " +
        "tank_lt = excluded.tank_lt, bidon_lt = excluded.bidon_lt, dolu_adet = excluded.dolu_adet, " +
        "yarim_lt = excluded.yarim_lt, teneke16_adet = excluded.teneke16_adet, bidon5_adet = excluded.bidon5_adet, " +
        "fark_lt = excluded.fark_lt, fark_onaylandi = excluded.fark_onaylandi"
    )
    .bind(
      siraId,
      o.yaghane_id,
      dolum.tank_lt,
      dolum.bidon_lt,
      dolum.dolu_adet,
      dolum.yarim_lt,
      dolum.teneke16_adet,
      dolum.bidon5_adet,
      dolum.fark_lt,
      dolum.fark_onaylandi,
      kim.cihaz_id,
      kim.personel_id,
      simdi
    )
    .run();
}

/** Tek bir sıranın sira_dolum kaydını döner; göç ya da kayıt yoksa null. */
export async function dolumOkuSatir(db, yaghaneId, siraId) {
  if (!(await gocDolumVar(db))) {
    return null;
  }
  return db
    .prepare("SELECT * FROM sira_dolum WHERE sira_id = ? AND yaghane_id = ?")
    .bind(siraId, yaghaneId)
    .first();
}

/**
 * Yağ litresi kırılımsız düzeltildiğinde (/yag dolum'suz ya da ofis /duzelt) sira_dolum'daki tank_lt ve
 * fark_lt güncel litreyle eşitlenir; kırılım ve onay olduğu gibi kalır. Kayıt ya da göç yoksa sessiz.
 */
export async function dolumTankEsitle(db, yaghaneId, siraId, yeniLt) {
  const d = await dolumOkuSatir(db, yaghaneId, siraId);
  if (!d) {
    return false;
  }
  const tank = yuvarla2(Number(yeniLt));
  if (await gocBidonVar(db)) {
    const r = await db.prepare("SELECT SUM(dolu*litre+yarim_lt) AS lt FROM sira_bidon WHERE sira_id=?").bind(siraId).first();
    if (r?.lt) d.toplam = r.lt;
  }
  const h = dolumFarkHesapla({ ...d, tank_lt: tank });
  await db
    .prepare("UPDATE sira_dolum SET tank_lt = ?, fark_lt = ? WHERE sira_id = ? AND yaghane_id = ?")
    .bind(tank, h.fark_lt, siraId, yaghaneId)
    .run();
  return true;
}

/** Bitti geri alınınca sira_dolum kaydı da silinir (göç yoksa sessiz). */
export async function dolumSil(db, yaghaneId, siraId) {
  if (!(await gocDolumVar(db))) {
    return;
  }
  if (await gocBidonVar(db)) {
    await db.prepare("UPDATE sira_bidon SET dolu=0,yarim_lt=0,fabrika=0 WHERE sira_id=? AND EXISTS(SELECT 1 FROM sira WHERE id=? AND yaghane_id=?)")
      .bind(siraId,siraId,yaghaneId).run();
  }
  await db.prepare("DELETE FROM sira_dolum WHERE sira_id = ? AND yaghane_id = ?").bind(siraId, yaghaneId).run();
}

/** /gun satırlarına (göç varsa) dolum nesnesini ekler. Kişisel veri ve fiyat içermez. */
export async function dolumBilgisiEkle(db, satirlar, yaghaneId) {
  if (!Array.isArray(satirlar) || satirlar.length === 0) {
    return;
  }
  if (!(await gocDolumVar(db))) {
    return;
  }
  const ids = satirlar.map((s) => Number(s.id)).filter((id) => Number.isInteger(id) && id > 0);
  if (ids.length === 0) {
    return;
  }
  const goc2 = await gocDolum2Var(db);
  const yerler = ids.map(() => "?").join(", ");
  const sutunlar =
    "sira_id, tank_lt, bidon_lt, dolu_adet, yarim_lt, teneke16_adet, bidon5_adet" +
    (goc2 ? ", yesil_fabrika_adet" : "") +
    ", fark_lt, fark_onaylandi, cihaz_id, personel_id, zaman";
  const r = await db
    .prepare("SELECT " + sutunlar + " FROM sira_dolum WHERE yaghane_id = ? AND sira_id IN (" + yerler + ")")
    .bind(yaghaneId, ...ids)
    .all();
  const harita = new Map((r.results || []).map((x) => [Number(x.sira_id), x]));
  for (const s of satirlar) {
    const d = harita.get(Number(s.id));
    if (!d) {
      continue;
    }
    const dolum = {
      tank_lt: Number(d.tank_lt),
      bidon_lt: Number(d.bidon_lt),
      dolu_adet: Number(d.dolu_adet),
      yarim_lt: Number(d.yarim_lt),
      teneke16_adet: Number(d.teneke16_adet),
      bidon5_adet: Number(d.bidon5_adet),
      fark_lt: Number(d.fark_lt),
      fark_onaylandi: Number(d.fark_onaylandi) === 1,
      cihaz_id: bosIse(d.cihaz_id) ? null : Number(d.cihaz_id),
      personel_id: bosIse(d.personel_id) ? null : Number(d.personel_id),
      zaman: Number(d.zaman),
    };
    if (goc2) {
      dolum.yesil_fabrika_adet = Number(d.yesil_fabrika_adet || 0);
    }
    s.dolum = dolum;
  }
}

/**
 * Dolum cihazının 10 dakikalık kendi kaydını düzeltme kapısı (YD15 + YD16).
 * Ofis süresiz düzeltir. Kabul kapalı ve sira_dolum kaydı yokken eski YD3 davranışı korunur.
 */
export function dolumDuzeltmeDenetle(o, s, mevcutDolum, kabulAcik, simdi, Hata) {
  if (!o || o.cihaz_rol !== "dolum") {
    return;
  }
  if (!bosIse(s.teslim)) {
    throw new Hata(409, "CAKISMA", "Bu kayıt teslim edilmiş; düzeltmeyi ofis yapar.");
  }
  if (bosIse(s.yag_kg)) {
    return;
  }
  if (!mevcutDolum && !kabulAcik) {
    return;
  }
  if (!mevcutDolum || bosIse(mevcutDolum.cihaz_id) || Number(mevcutDolum.cihaz_id) !== Number(o.cihaz_id)) {
    throw new Hata(403, "BASKA_CIHAZ", "Bu yağı başka bir cihaz girdi; düzeltmeyi ofis yapar.");
  }
  if (o.cihaz_ortak) {
    if (!o.personel_id) {
      throw new Hata(409, "NOBET_GEREKLI", NOBET_GEREKLI_MESAJ);
    }
    if (bosIse(mevcutDolum.personel_id) || Number(mevcutDolum.personel_id) !== Number(o.personel_id)) {
      throw new Hata(403, "BASKA_PERSONEL", "Bu kayıt başka nöbete ait; düzeltmeyi ofis yapar.");
    }
  }
  const basMs = Number(s.bitis || mevcutDolum.zaman || 0);
  if (!(basMs + DUZELTME_SURESI_MS > simdi)) {
    throw new Hata(403, "DUZELTME_SURESI_DOLDU", DUZELTME_SURESI_MESAJ);
  }
}

/** YAG_GIRILDI veya YAG_DUZELTILDI olayını yazar (yalnız goc-dolum.sql ve olay tablosu varken). */
export async function dolumOlayiYaz(db, o, a) {
  if (!(await gocDolumVar(db)) || !(await gocOlayVar(db))) {
    return false;
  }
  const sorgu = await olayEkleSorgusu(db, o, {
    simdi: a.simdi,
    kod: a.kod,
    sira_id: a.sira_id,
    eski: bosIse(a.eski) ? null : a.eski,
    yeni: bosIse(a.yeni) ? null : a.yeni,
    islem: a.farkOnaylandi ? "fark_onay" : null,
  });
  await sorgu.run();
  return true;
}

/**
 * Dolum cihazına giden /gun cevabından bütün fiyat ve ücret alanlarını siler.
 * Yalnız teneke16_var / bidon5_var / bidon_yesil_var boolean bayrakları ayar.dolum içinde kalır.
 */
export function dolumCevabindanFiyatSil(govde) {
  if (!govde || typeof govde !== "object") {
    return govde;
  }
  if (govde.ayar && typeof govde.ayar === "object") {
    delete govde.ayar.teneke16_kurus;
    delete govde.ayar.bidon5_kurus;
    delete govde.ayar.bidon_yesil_kurus;
    delete govde.ayar.ucret_kg;
    for (const anahtar of Object.keys(govde.ayar)) {
      if (anahtar.endsWith("_kurus") || anahtar.includes("ucret") || anahtar.includes("fiyat")) {
        delete govde.ayar[anahtar];
      }
    }
  }
  if (Array.isArray(govde.sira)) {
    for (const s of govde.sira) {
      if (s && typeof s === "object") {
        delete s.ucret_kg;
      }
    }
  }
  return govde;
}

export async function turDolumOku(db,o,id,veri,yag,lt,Hata,goc2) {
  const liste = veri.dolum.bidonlar;
  if (!liste || !(await gocBidonVar(db))) return dolumOku(veri,yag,lt,Hata,{goc2});
  if (!Array.isArray(liste)) throw new Hata(400,"GECERSIZ_ISTEK","Kap listesi geçersiz.");
  const tur = await turler(db,o);
  const r = await db.prepare("SELECT tur_id,getirilen,fabrika FROM sira_bidon WHERE sira_id=?").bind(id).all();
  const satir = [];
  let toplam = 0;
  let yarim = 0;
  for (const b of liste) {
    const t = tur.find(x=>x.id===b?.tur_id);
    const n = b?.dolu;
    const y = b?.yarim_lt ?? 0;
    const f = b?.fabrika ?? 0;
    const adet = n + Number(y>0);
    if (!t || satir.some(x=>x.tur_id===t.id) || !Number.isInteger(n) || n<0 || adet>200 ||
        typeof y!=="number" || y<0 || y>=t.litre || (y && yarim) ||
        !Number.isInteger(f) || f<0 || f>adet || (f && !t.satilir && !r.results.some(x=>x.tur_id===t.id && x.fabrika===f))) {
      throw new Hata(400,"GECERSIZ_ISTEK","Kap, yarım litre veya fabrikadan verilen adet geçersiz.");
    }
    const getirdi = r.results.find(x=>x.tur_id===t.id)?.getirilen || 0;
    if (t.satilir && adet>getirdi && b.fabrika==null) {
      throw new Hata(400,"GECERSIZ_ISTEK","Kaçı fabrikadan?");
    }
    yarim += y;
    toplam += n*t.litre+y;
    satir.push({tur_id:t.id,dolu:n,yarim_lt:y,fabrika:f,litre:t.litre});
  }
  const dolum = {tank_lt:yag,bidon_lt:lt,fark_onaylandi:veri.dolum.fark_onaylandi};
  const d = dolumOku({dolum},yag,lt,Hata,{goc2,toplam});
  return {...d,bidonlar:satir};
}
