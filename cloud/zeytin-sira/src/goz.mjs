// YD65 — Makine göz ayarı ve aktif sıkım gözü ataması (goc-goz-panel.sql).
// Ana kural: Başlat, bitir, iptal, geri al, tahmin, bakım, SMS, rapor, TV ve çiftçi sayfası değişmez.
// Göz, yalnız bağlı sıra hâlâ 'isleniyor' VE sira.baslama = sira_goz.baslama ise doludur; bitir/iptalde silme yazılmaz.
import { gocGozVar } from "./sema.mjs";
import { veriSurumArtir, veriSurumSorgusu } from "./surum.mjs";

export const VARSAYILAN_GOZ_AYAR = {
  acik: 0,
  adet: 8,
  hedef_kg: 700,
  en_cok_kg: 1000,
  sure_dk: 75,
};

export const GOC_GOZ_MESAJ = "Makine göz paneli için veritabanı güncellemesi (goc-goz-panel.sql) henüz uygulanmadı.";
const DESTEK_GOZ_MESAJ = "Uzaktan destek oturumu makine gözü işlemini yapamaz.";
const OP_DESENI = /^[A-Za-z0-9_-]{8,40}$/;
const AYAR_ALANLARI = new Set(["acik", "adet", "hedef_kg", "en_cok_kg", "sure_dk"]);

function tamSayiOku(deger, alt, ust) {
  if (typeof deger === "boolean" || deger === null || deger === undefined || deger === "") {
    return null;
  }
  const n = Number(deger);
  if (!Number.isInteger(n) || n < alt || n > ust) {
    return null;
  }
  return n;
}

function ikiliOku(deger) {
  if (deger === true || deger === 1 || deger === "1") {
    return 1;
  }
  if (deger === false || deger === 0 || deger === "0") {
    return 0;
  }
  return null;
}

async function gocGozGerekli(db, Hata) {
  if (!(await gocGozVar(db))) {
    throw new Hata(503, "GOC_GEREKLI", GOC_GOZ_MESAJ);
  }
}

async function gozAyariOku(db, yaghaneId) {
  const r = await db
    .prepare("SELECT acik, adet, hedef_kg, en_cok_kg, sure_dk FROM goz_ayar WHERE yaghane_id = ?")
    .bind(yaghaneId)
    .first();
  if (!r) {
    return { ...VARSAYILAN_GOZ_AYAR };
  }
  return {
    acik: Number(r.acik) === 1 ? 1 : 0,
    adet: Number(r.adet),
    hedef_kg: Number(r.hedef_kg),
    en_cok_kg: Number(r.en_cok_kg),
    sure_dk: Number(r.sure_dk),
  };
}

/**
 * /api/yaghane/gun cevabı için göz alanı.
 * Yalnız göç varsa VE ayar açıksa { goz: { adet, hedef_kg, en_cok_kg, sure_dk, atama } } döner; değilse {}.
 * Ad hiçbir zaman gönderilmez.
 */
export async function gozGunAlani(db, yaghaneId) {
  if (!(await gocGozVar(db))) {
    return {};
  }
  const r = await db
    .prepare("SELECT acik, adet, hedef_kg, en_cok_kg, sure_dk FROM goz_ayar WHERE yaghane_id = ?")
    .bind(yaghaneId)
    .first();
  if (!r || Number(r.acik) !== 1) {
    return {};
  }
  const adet = Number(r.adet);
  const atamaSorgu = await db
    .prepare(
      "SELECT g.goz_no, g.sira_id " +
        "FROM sira_goz g " +
        "JOIN sira s ON s.id = g.sira_id AND s.yaghane_id = g.yaghane_id " +
        "WHERE g.yaghane_id = ? AND g.goz_no <= ? AND s.durum = 'isleniyor' AND s.baslama = g.baslama " +
        "ORDER BY g.goz_no ASC"
    )
    .bind(yaghaneId, adet)
    .all();
  const satirlar = atamaSorgu.results || [];
  const atama = satirlar.map((satir) => ({
    goz_no: Number(satir.goz_no),
    sira_id: Number(satir.sira_id),
  }));
  return {
    goz: {
      adet,
      hedef_kg: Number(r.hedef_kg),
      en_cok_kg: Number(r.en_cok_kg),
      sure_dk: Number(r.sure_dk),
      atama,
    },
  };
}

async function gozAyarGetir(request, env, simdi, yardim) {
  const { Hata, json, oturumGerekli, patronGerekli } = yardim;
  const o = await oturumGerekli(request, env, simdi);
  if (o.destek) {
    throw new Hata(403, "DESTEK_YASAK", DESTEK_GOZ_MESAJ);
  }
  await gocGozGerekli(env.DB, Hata);
  patronGerekli(o);
  const ayar = await gozAyariOku(env.DB, o.yaghane_id);
  return json(ayar);
}

function yeniAyarDogrula(mevcut, veri, Hata) {
  const anahtarlar = Object.keys(veri || {});
  if (anahtarlar.length === 0) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Güncellenecek göz ayarı gerekli.");
  }
  for (const k of anahtarlar) {
    if (!AYAR_ALANLARI.has(k)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Bilinmeyen göz ayarı alanı.");
    }
  }
  const acik = veri.acik !== undefined ? ikiliOku(veri.acik) : mevcut.acik;
  if (acik === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Açık alanı 0 ya da 1 olmalı.");
  }
  const adet = veri.adet !== undefined ? tamSayiOku(veri.adet, 1, 12) : mevcut.adet;
  if (adet === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Göz sayısı 1 ile 12 arasında tam sayı olmalı.");
  }
  const hedefKg = veri.hedef_kg !== undefined ? tamSayiOku(veri.hedef_kg, 1, 100000) : mevcut.hedef_kg;
  if (hedefKg === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Hedef kilo 1 ile 100.000 kg arasında tam sayı olmalı.");
  }
  const enCokKg = veri.en_cok_kg !== undefined ? tamSayiOku(veri.en_cok_kg, 1, 100000) : mevcut.en_cok_kg;
  if (enCokKg === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "En çok kilo 1 ile 100.000 kg arasında tam sayı olmalı.");
  }
  if (hedefKg > enCokKg) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Hedef kilo en çok kiloyu aşamaz.");
  }
  const sureDk = veri.sure_dk !== undefined ? tamSayiOku(veri.sure_dk, 1, 1440) : mevcut.sure_dk;
  if (sureDk === null) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Sıkım süresi 1 ile 1440 dakika arasında tam sayı olmalı.");
  }
  return {
    acik,
    adet,
    hedef_kg: hedefKg,
    en_cok_kg: enCokKg,
    sure_dk: sureDk,
  };
}

async function gozAyarYaz(request, env, simdi, yardim) {
  const { Hata, json, govdeOku, oturumGerekli, patronGerekli } = yardim;
  const o = await oturumGerekli(request, env, simdi);
  if (o.destek) {
    throw new Hata(403, "DESTEK_YASAK", DESTEK_GOZ_MESAJ);
  }
  await gocGozGerekli(env.DB, Hata);
  patronGerekli(o);
  const veri = await govdeOku(request);
  const mevcut = await gozAyariOku(env.DB, o.yaghane_id);
  const yeni = yeniAyarDogrula(mevcut, veri, Hata);
  const adetDenetle = yeni.acik === 1 || (mevcut.acik === 1 && veri.adet !== undefined) ? 1 : 0;
  try {
    await env.DB.prepare(
      "INSERT INTO goz_ayar (yaghane_id, acik, adet, hedef_kg, en_cok_kg, sure_dk) " +
        "VALUES (?, ?, CASE WHEN ? = 0 OR ? >= COALESCE((" +
        "SELECT MAX(g.goz_no) FROM sira_goz g " +
        "JOIN sira s ON s.id = g.sira_id AND s.yaghane_id = g.yaghane_id " +
        "WHERE g.yaghane_id = ? AND s.durum = 'isleniyor' AND s.baslama = g.baslama" +
        "), 0) THEN ? ELSE 0 END, ?, ?, ?) " +
        "ON CONFLICT(yaghane_id) DO UPDATE SET " +
        "acik = excluded.acik, adet = excluded.adet, hedef_kg = excluded.hedef_kg, " +
        "en_cok_kg = excluded.en_cok_kg, sure_dk = excluded.sure_dk"
    )
      .bind(
        o.yaghane_id,
        yeni.acik,
        adetDenetle,
        yeni.adet,
        o.yaghane_id,
        yeni.adet,
        yeni.hedef_kg,
        yeni.en_cok_kg,
        yeni.sure_dk
      )
      .run();
  } catch (err) {
    const ileti = String((err && err.message) || "");
    if (/CHECK constraint failed/i.test(ileti)) {
      throw new Hata(409, "GOZ_DOLU", "Dolu göz varken göz sayısı bu değerin altına düşürülemez.");
    }
    throw err;
  }
  await veriSurumArtir(env.DB, o.yaghane_id);
  return json(yeni);
}

function gozListesiDogrula(hamGozler, Hata) {
  if (!Array.isArray(hamGozler)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "Göz listesi dizi olmalı.");
  }
  const gorulen = new Set();
  const temiz = [];
  for (const x of hamGozler) {
    const no = tamSayiOku(x, 1, 12);
    if (no === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Göz numarası 1 ile 12 arasında tam sayı olmalı.");
    }
    if (gorulen.has(no)) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Aynı göz numarası iki kez seçilemez.");
    }
    gorulen.add(no);
    temiz.push(no);
  }
  temiz.sort((a, b) => a - b);
  return temiz;
}

async function doluGozleriBul(db, yaghaneId, siraId, istenen) {
  if (!istenen.length) {
    return [];
  }
  const yerler = istenen.map(() => "?").join(", ");
  const r = await db
    .prepare(
      "SELECT g.goz_no FROM sira_goz g " +
        "JOIN sira s ON s.id = g.sira_id AND s.yaghane_id = g.yaghane_id " +
        "WHERE g.yaghane_id = ? AND g.sira_id != ? AND g.goz_no IN (" +
        yerler +
        ") AND s.durum = 'isleniyor' AND s.baslama = g.baslama " +
        "ORDER BY g.goz_no ASC"
    )
    .bind(yaghaneId, siraId, ...istenen)
    .all();
  const liste = r.results || [];
  return liste.map((x) => Number(x.goz_no));
}

async function islemKaydiOku(db, yaghaneId, op) {
  return db
    .prepare("SELECT durum, sonuc FROM islem_kaydi WHERE yaghane_id = ? AND op_id = ?")
    .bind(yaghaneId, op)
    .first();
}

async function islemHatasiKaydet(db, yaghaneId, op, durum, sonuc, simdi) {
  await db
    .prepare("INSERT OR IGNORE INTO islem_kaydi (yaghane_id, op_id, durum, sonuc, zaman) VALUES (?, ?, ?, ?, ?)")
    .bind(yaghaneId, op, durum, JSON.stringify(sonuc), simdi)
    .run();
}

/**
 * PUT /api/yaghane/sira/:id/goz { op_id, baslama, gozler:[1,2] }.
 * Boş liste atamayı kaldırır. Tek D1 batch içinde sıra (bu fabrika, isleniyor, baslama eşit), ayar (acik=1, goz<=adet)
 * ve seçilen gözlerin başka aktif işte olmaması SQL kısıtlarıyla denetlenir. Koşul tutmazsa tüm batch ROLLBACK olur:
 * hiçbir göz yazılmaz ve varsa eski atama aynen kalır.
 */
async function siraGozAta(request, env, simdi, siraId, yardim) {
  const { Hata, json, govdeOku, oturumGerekli } = yardim;
  const o = await oturumGerekli(request, env, simdi);
  if (o.destek) {
    throw new Hata(403, "DESTEK_YASAK", DESTEK_GOZ_MESAJ);
  }
  await gocGozGerekli(env.DB, Hata);
  const veri = await govdeOku(request);
  const op = veri.op_id;
  if (typeof op !== "string" || !OP_DESENI.test(op)) {
    throw new Hata(400, "GECERSIZ_ISTEK", "İşlem kimliği eksik.");
  }
  const once = await islemKaydiOku(env.DB, o.yaghane_id, op);
  if (once) {
    const kayitli = JSON.parse(once.sonuc);
    return json({ ...kayitli, tekrar: true }, Number(once.durum));
  }
  let baslama;
  let temiz;
  try {
    baslama = tamSayiOku(veri.baslama, 1, 9999999999999);
    if (baslama === null) {
      throw new Hata(400, "GECERSIZ_ISTEK", "Başlama zamanı geçersiz.");
    }
    temiz = gozListesiDogrula(veri.gozler, Hata);
  } catch (e) {
    if (e instanceof Hata && e.durum >= 400 && e.durum < 500) {
      const hataSonuc = { hata: e.kod, mesaj: e.mesaj, ...e.ek };
      await islemHatasiKaydet(env.DB, o.yaghane_id, op, e.durum, hataSonuc, simdi);
    }
    throw e;
  }
  const sonuc = { id: siraId, baslama, gozler: temiz };
  const enBuyukGoz = temiz.length > 0 ? temiz[temiz.length - 1] : 1;
  const sorgular = [
    env.DB.prepare(
      "INSERT INTO sira_goz (yaghane_id, goz_no, sira_id, baslama) " +
        "SELECT ?, 0, ?, ? " +
        "WHERE NOT EXISTS (" +
        "SELECT 1 FROM goz_ayar a " +
        "JOIN sira s ON s.yaghane_id = a.yaghane_id " +
        "WHERE a.yaghane_id = ? AND a.acik = 1 AND a.adet >= ? " +
        "AND s.id = ? AND s.durum = 'isleniyor' AND s.baslama = ?" +
        ")"
    ).bind(o.yaghane_id, siraId, baslama, o.yaghane_id, enBuyukGoz, siraId, baslama),
    env.DB.prepare("DELETE FROM sira_goz WHERE yaghane_id = ? AND sira_id = ?").bind(o.yaghane_id, siraId),
  ];
  for (const gozNo of temiz) {
    sorgular.push(
      env.DB.prepare(
        "INSERT INTO sira_goz (yaghane_id, goz_no, sira_id, baslama) " +
          "VALUES (?, CASE WHEN NOT EXISTS (" +
          "SELECT 1 FROM sira_goz g " +
          "JOIN sira s ON s.id = g.sira_id AND s.yaghane_id = g.yaghane_id " +
          "WHERE g.yaghane_id = ? AND g.goz_no = ? AND g.sira_id != ? " +
          "AND s.durum = 'isleniyor' AND s.baslama = g.baslama" +
          ") THEN ? ELSE NULL END, ?, ?) " +
          "ON CONFLICT(yaghane_id, goz_no) DO UPDATE SET " +
          "sira_id = excluded.sira_id, baslama = excluded.baslama"
      ).bind(o.yaghane_id, o.yaghane_id, gozNo, siraId, gozNo, siraId, baslama)
    );
  }
  const surumSorgu = await veriSurumSorgusu(env.DB, o.yaghane_id);
  if (surumSorgu) {
    sorgular.push(surumSorgu);
  }
  sorgular.push(
    env.DB.prepare("INSERT INTO islem_kaydi (yaghane_id, op_id, durum, sonuc, zaman) VALUES (?, ?, 200, ?, ?)").bind(
      o.yaghane_id,
      op,
      JSON.stringify(sonuc),
      simdi
    )
  );
  try {
    await env.DB.batch(sorgular);
    return json(sonuc, 200);
  } catch (err) {
    const ileti = String((err && err.message) || "");
    if (/UNIQUE constraint failed:\s*islem_kaydi/i.test(ileti)) {
      const kazanan = await islemKaydiOku(env.DB, o.yaghane_id, op);
      if (kazanan) {
        const kayitli = JSON.parse(kazanan.sonuc);
        return json({ ...kayitli, tekrar: true }, Number(kazanan.durum));
      }
    }
    if (/NOT NULL constraint failed/i.test(ileti)) {
      const doluGozler = await doluGozleriBul(env.DB, o.yaghane_id, siraId, temiz);
      const mesaj = doluGozler.length
        ? "Seçilen göz dolu: Göz " + doluGozler.join(", ") + "."
        : "Seçilen gözlerden biri başka sıkımda dolu.";
      const hataSonuc = { hata: "GOZ_DOLU", mesaj, dolu_gozler: doluGozler };
      await islemHatasiKaydet(env.DB, o.yaghane_id, op, 409, hataSonuc, simdi);
      throw new Hata(409, "GOZ_DOLU", mesaj, { dolu_gozler: doluGozler });
    }
    if (/CHECK constraint failed/i.test(ileti)) {
      const mesaj = "Sıkım durumu ya da göz ayarı değişti; liste yenilendi.";
      const hataSonuc = { hata: "CAKISMA", mesaj };
      await islemHatasiKaydet(env.DB, o.yaghane_id, op, 409, hataSonuc, simdi);
      throw new Hata(409, "CAKISMA", mesaj);
    }
    throw err;
  }
}

/** Göz ayarı ve sıra-göz ataması uçlarını yönlendirir; eşleşmezse null döner. */
export async function gozIstegi(yol, yontem, request, env, simdi, yardim) {
  if (yol === "/api/yaghane/goz/ayar") {
    if (yontem === "GET") {
      return gozAyarGetir(request, env, simdi, yardim);
    }
    if (yontem === "PUT") {
      return gozAyarYaz(request, env, simdi, yardim);
    }
    return null;
  }
  const eslesme = /^\/api\/yaghane\/sira\/([0-9]{1,12})\/goz$/.exec(yol);
  if (eslesme && yontem === "PUT") {
    const siraId = Number(eslesme[1]);
    return siraGozAta(request, env, simdi, siraId, yardim);
  }
  return null;
}
