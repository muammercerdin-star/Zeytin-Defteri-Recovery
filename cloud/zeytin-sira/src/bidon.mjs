import { gocBidonVar } from "./sema.mjs";

export async function turler(db, o) {
  const fiyat = o.rol === "ofis" && !o.destek && (!o.cihaz_rol || o.cihaz_rol === "ofis");
  const alan = fiyat ? ",fiyat_kurus" : "";
  const r = await db.prepare("SELECT id,ad,litre,esik,aktif,sira,eski_tur,foto_surum,kullanildi," +
    "(aktif AND fiyat_kurus IS NOT NULL) AS satilir" + alan +
    " FROM bidon_tur WHERE yaghane_id=? ORDER BY sira,id").bind(o.yaghane_id).all();
  return r.results;
}

export async function turBul(db, y, id, Hata) {
  const t = await db.prepare("SELECT * FROM bidon_tur WHERE yaghane_id=? AND id=?").bind(y,id).first();
  if (!t) {
    throw new Hata(404,"YOK","Kap bulunamadı.");
  }
  return t;
}

export function fotoOku(veri,Hata) {
  let b = "";
  if (typeof veri === "string" && veri.length <= 81920) {
    try {
      b = atob(veri);
    } catch {
      b = "";
    }
  }
  if (b.length >= 12 && b.length <= 61440) {
    if (b.startsWith("\xff\xd8\xff")) return "image/jpeg";
    if (b.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
    if (b.startsWith("RIFF") && b.slice(8,12) === "WEBP") return "image/webp";
  }
  throw new Hata(400,"GECERSIZ_ISTEK","En çok 60 KB JPEG, PNG veya WebP seçin.");
}

export async function turYaz(db,o,v,Hata) {
  const y = o.yaghane_id;
  const t = v.id!=null ? await turBul(db,y,v.id,Hata) : null;
  if (!t && (v.sil || v.foto!==undefined)) throw new Hata(400,"GECERSIZ_ISTEK","Kap seçin.");
  if (v.foto !== undefined && t) {
    const q = v.foto === null
      ? db.prepare("DELETE FROM bidon_foto WHERE tur_id=?").bind(t.id)
      : db.prepare("INSERT OR REPLACE INTO bidon_foto VALUES(?,?,?)").bind(t.id,fotoOku(v.foto,Hata),v.foto);
    await db.batch([q,db.prepare("UPDATE bidon_tur SET foto_surum=? WHERE id=? AND yaghane_id=?")
      .bind(v.foto === null ? 0 : Date.now(),t.id,y)]);
    return t.id;
  }
  if (v.sil && t) {
    if (t.eski_tur || t.kullanildi) {
      throw new Hata(409,"GECERSIZ_ISTEK","Bu kap yalnız satışa kapatılabilir.");
    }
    await db.prepare("DELETE FROM bidon_tur WHERE id=? AND yaghane_id=? AND kullanildi=0").bind(t.id,y).run();
    return t.id;
  }
  const a = {...t,...v};
  const ad = typeof a.ad === "string" ? a.ad.trim() : "";
  const fiyat = a.fiyat_kurus ?? null;
  const aktif = a.aktif ?? 1;
  if (!ad || [...ad].length>40 || !(typeof a.litre==="number" && a.litre>=0.5 && a.litre<=250)
      || !Number.isInteger(a.esik) || a.esik<0 || a.esik>100000 || ![0,1].includes(aktif)
      || (fiyat!==null && (!Number.isInteger(fiyat) || fiyat<0 || fiyat>10000000))) {
    throw new Hata(400,"GECERSIZ_ISTEK","Ad, litre, fiyat ve uyarı sınırını kontrol edin.");
  }
  if (t && t.litre!==a.litre && (t.kullanildi || (t.eski_tur && (t.eski_tur!=="BIDON_YESIL" || a.litre<1)))) {
    throw new Hata(409,"GECERSIZ_ISTEK","Litre farklıysa yeni bidon oluştur.");
  }
  const once = await db.prepare("SELECT id FROM bidon_tur WHERE yaghane_id=? AND op_id=?").bind(y,v.op_id).first();
  if (once) return once.id;
  const liste = await turler(db,o);
  if (liste.some(x=>x.id!==t?.id && x.litre===a.litre && x.ad.toLocaleLowerCase("tr")===ad.toLocaleLowerCase("tr"))) {
    throw new Hata(409,"GECERSIZ_ISTEK","Aynı ad ve litrede bir kap var.");
  }
  if (t) {
    await db.prepare("UPDATE bidon_tur SET ad=?,litre=?,fiyat_kurus=?,esik=?,aktif=? WHERE id=? AND yaghane_id=?")
      .bind(ad,a.litre,fiyat,a.esik,aktif,t.id,y).run();
    return t.id;
  }
  const r = await db.prepare("INSERT OR IGNORE INTO bidon_tur(yaghane_id,ad,litre,fiyat_kurus,esik,aktif,op_id) VALUES(?,?,?,?,?,?,?) RETURNING id")
    .bind(y,ad,a.litre,fiyat,a.esik,aktif,v.op_id).first();
  if (r) return r.id;
  const tekrar = await db.prepare("SELECT id FROM bidon_tur WHERE yaghane_id=? AND op_id=?").bind(y,v.op_id).first();
  if (tekrar) return tekrar.id;
  throw new Hata(409,"GECERSIZ_ISTEK","Aynı ad ve litrede bir kap var.");
}

export async function bidonGun(db,o,g) {
  if (!(await gocBidonVar(db))) return;
  g.ayar.bidonlar = await turler(db,o);
  if (o.destek || o.rol!=="ofis" || (o.cihaz_rol && o.cihaz_rol!=="ofis")) {
    delete g.ayar.teneke16_kurus;
    delete g.ayar.bidon5_kurus;
    delete g.ayar.bidon_yesil_kurus;
  }
  if (!g.sira.length) return;
  const r = await db.prepare("SELECT b.*,t.ad FROM sira_bidon b JOIN bidon_tur t ON t.id=b.tur_id " +
    "WHERE t.yaghane_id=? AND b.sira_id IN (SELECT value FROM json_each(?))")
    .bind(o.yaghane_id,JSON.stringify(g.sira.map(s=>s.id))).all();
  const map = new Map(g.sira.map(s=>[s.id,s]));
  for (const b of r.results) {
    const s = map.get(b.sira_id);
    (s.bidonlar ??= []).push(b);
  }
}

export async function getirilenOku(db,o,v,Hata) {
  if (v.bidonlar===undefined || !(await gocBidonVar(db))) return null;
  const liste = await turler(db,o);
  const ids = new Set();
  let adet = 0;
  let toplam = 0;
  const satir = [];
  if (!Array.isArray(v.bidonlar)) throw new Hata(400,"GECERSIZ_ISTEK","Kap listesi geçersiz.");
  for (const b of v.bidonlar) {
    const t = liste.find(x=>x.id===b?.tur_id);
    if (!t || ids.has(t.id) || !Number.isInteger(b.adet) || b.adet<1 || adet+b.adet>200) {
      throw new Hata(400,"GECERSIZ_ISTEK","Kap veya adet geçersiz.");
    }
    ids.add(t.id);
    satir.push({id:t.id,adet:b.adet,litre:t.litre});
    adet += b.adet;
    toplam += b.adet*t.litre;
  }
  return {adet:adet||null,lt:adet?toplam/adet:null,satir};
}

export function getiriSorgu(db,id,b) {
  return db.prepare("INSERT INTO sira_bidon(sira_id,tur_id,getirilen,litre) " +
    "SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.adet'),json_extract(value,'$.litre') FROM json_each(?) WHERE 1 " +
    "ON CONFLICT(sira_id,tur_id) DO UPDATE SET getirilen=excluded.getirilen")
    .bind(id,JSON.stringify(b.satir));
}
