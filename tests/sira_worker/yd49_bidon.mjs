import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const S = await import(join(dir, "src/sema.mjs"));
import { cihazIzinli } from "../../cloud/zeytin-sira/src/cihaz.mjs";
import { destekIzinli } from "../../cloud/zeytin-sira/src/destek.mjs";
import { turler } from "../../cloud/zeytin-sira/src/bidon.mjs";
const tohum = await import(join(dir,"tohum.mjs"));
const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "yd16-test-gizli-tuz-0123456789abcdef0123456789";
const DESTEK_ANAHTAR = "yd16-test-destek-anahtari-en-az-32-krk-999";
const DAKIKA = 60 * 1000;
const GUN = 24 * 60 * DAKIKA;
const T = Date.parse("2026-12-14T09:00:00Z"); // 12:00 Türkiye
let simdi = T;
let env = null;
let opSayac = 0;
function op() {
  opSayac++;
  return "op-yd49-" + String(opSayac).padStart(4, "0");
}

const GOCLER = [
  "goc-sms.sql",
  "goc-istasyon.sql",
  "goc-yetki.sql",
  "goc-stok.sql",
  "goc-destek.sql",
  "goc-cihaz.sql",
  "goc-kabul.sql",
  "goc-arac.sql",
  "goc-iz.sql",
  "goc-dolum.sql",
  "goc-dolum-2.sql",
  "goc-duzeltme-sebep.sql",
  "goc-durakla-2.sql",
  "goc-kasa-acilis.sql",
  "goc-stok-2.sql",
  "goc-hak-tank.sql",
  "goc-iz-para.sql",
  "goc-destek-talep.sql",
  "goc-sorgu-yuku.sql",
  "goc-yedek-sahip.sql",
  "goc-ad-gizli.sql",
  "goc-iz-2.sql",
];

async function yeniDb(gocler) {
  S.sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of gocler) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  const a1 = tohum.argumanlar([
    "--fabrika",
    "Ege Zeytin Yağhanesi",
    "--kisa",
    "egeyag",
    "--ofis",
    "ofis1",
    "--havuzcu",
    "havuz1",
    "--tekrar",
    "2000",
  ]);
  db.exec(await tohum.tohumSql(a1, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, T));
  db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
  return db;
}

async function istek(yontem, yol, govde, B) {
  const headers = { "CF-Connecting-IP": "198.51.100.16", Origin: SITE, ...(B || {}) };
  const init = { method: yontem, headers };
  if (govde !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(govde);
  }
  const arka = [];
  const res = await handle(new Request(SITE + yol, init), env, { waitUntil(p) { arka.push(p); } }, simdi);
  const text = await res.text();
  if (arka.length > 0) {
    await Promise.allSettled(arka);
  }
  const cerez = res.headers.get("set-cookie") || "";
  return { status: res.status, body: text ? JSON.parse(text) : null, cerez };
}

async function giris(ad, sifre) {
  const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre });
  return { Cookie: r.cerez.split(";")[0] };
}


const db = await yeniDb(GOCLER);
env = {DB:db,GIZLI_TUZ:TUZ,SITE_ORIGIN:SITE};
const ikinci = tohum.argumanlar(["--fabrika","İkinci","--kisa","ikinci","--ofis","ofis2","--havuzcu","havuz2","--tekrar","2000"]);
db.exec(await tohum.tohumSql(ikinci,{ofis:"ofis-sifresi-2",havuzcu:"havuz-sifresi-2"},T));
const O = await giris("ofis1","ofis-sifresi-1");
const H = await giris("havuz1","havuz-sifresi-1");
const B = await giris("ofis2","ofis-sifresi-2");
async function api(yol,v,k=O,status=200) {
  const r = await istek(v?"POST":"GET","/api/yaghane/"+yol,v,k);
  assert.equal(r.status,status,yol+" "+r.status+" "+r.body?.mesaj);
  return r.body;
}
assert.equal((await api("gun")).ayar.bidonlar,undefined);
await api("bidon",undefined,O,503);
db.exec("UPDATE yaghane SET kasa_acik=1,yesil_bidon_lt=50,bidon_yesil_kurus=900,teneke16_esik=12");
db.exec("INSERT INTO ambalaj_hareket(yaghane_id,tur,adet,yon,zaman) VALUES(1,'TENEKE16',8,'GIRIS',1)");
const eski = await db.prepare("SELECT * FROM ambalaj_hareket").first();
db.exec(readFileSync(join(dir,"goc-bidon.sql"),"utf8"));
S.sutunOnbellegiSifirla();
assert.deepEqual(await db.prepare("SELECT * FROM ambalaj_hareket").first(),{...eski,tur_id:null});
const l = (await api("gun")).ayar.bidonlar;
assert.equal(l.length,3);
assert.equal(l[0].esik,12);
assert.equal(l[2].litre,50);
assert.equal(l[2].fiyat_kurus,900);
assert.equal((await api("gun",undefined,H)).ayar.teneke16_kurus,undefined);
assert.equal((await api("bidon",undefined,H)).bidonlar[2].fiyat_kurus,undefined);
db.exec("UPDATE yaghane SET teneke16_kurus=777 WHERE id=1");
assert.equal((await api("bidon")).bidonlar[0].fiyat_kurus,777);
await api("bidon",{id:l[2].id,op_id:op(),litre:55,esik:8});
assert.deepEqual(await db.prepare("SELECT yesil_bidon_lt,bidon_yesil_esik FROM yaghane WHERE id=1").first(),{yesil_bidon_lt:55,bidon_yesil_esik:8});
const v = {ad:"Mavi",litre:30,esik:5,fiyat_kurus:4400,op_id:op()};
await api("bidon",v,H,403);
const {id} = await api("bidon",v);
assert.equal((await api("bidon",v)).id,id);
assert.equal((await api("bidon")).bidonlar.length,4);
await api("bidon",{op_id:op(),id,aktif:0},B,404);
for (const foto of [btoa("<svg>deneme</svg>"),btoa("x".repeat(61441))]) {
  await api("bidon",{op_id:op(),id,foto},O,400);
}
const foto = btoa("\xff\xd8\xff"+"x".repeat(20));
await api("bidon",{op_id:op(),id,foto});
await api("bidon?foto="+id,undefined,B,404);
const res = await handle(new Request(SITE+"/api/yaghane/bidon?foto="+id,{headers:O}),env,null,simdi);
assert.equal(res.headers.get("Content-Type"),"image/jpeg");
assert.equal(Buffer.from(await res.arrayBuffer()).toString("base64"),foto);
assert.ok(!JSON.stringify(await api("gun")).includes(foto));
const alim = {op_id:op(),tur_id:id,adet:10,islem:"alim"};
await api("ambalaj",alim,O,201);
await api("ambalaj",alim);
await api("bidon",{op_id:op(),id,litre:40},O,409);
// Yeni tür sınırın altına inince patron uyarısı bir kez yazılır; hiç hareketi olmayan tür uyarı vermez.
const { stokEsikDenetle } = await import("../../cloud/zeytin-sira/src/stok.mjs");
await api("bidon",{op_id:op(),id,esik:20});
await stokEsikDenetle(db,1,"05:00",simdi);
await stokEsikDenetle(db,1,"05:00",simdi);
assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM olay WHERE kod='STOK_UYARI' AND kasa_id=?").bind(-1000-id).first()).n,1);
await api("bidon",{op_id:op(),id,esik:5});
const bidonlar = [{tur_id:id,adet:1}];
const s = await api("sira",{op_id:op(),kasa:20,kg:500,bidonlar},O,201);
const yol = "sira/"+s.id+"/";
await api(yol+"baslat",{op_id:op()});
const dolum = {bidonlar:[{tur_id:id,dolu:2,litre:99}]};
await api(yol+"bitti",{op_id:op(),yag_kg:60,dolum},O,400);
dolum.bidonlar[0].fabrika = 1;
await api(yol+"bitti",{op_id:op(),yag_kg:70,dolum},O,400);
await api(yol+"bitti",{op_id:op(),yag_kg:60,dolum});
assert.equal((await api("gun")).sira.find(x=>x.id===s.id).bidonlar[0].fabrika,1);
const veri_sifreli = "1."+"z".repeat(48);
const u = await api("uretici",{op_id:op(),veri_sifreli},O,201);
const teslim = {op_id:op(),uretici_id:u.uretici.id,hareketler:[{op_id:op(),veri_sifreli,tahsilat:false}],kasa:[],stok:{bidonlar}};
await api(yol+"teslim",teslim);
await api(yol+"teslim",teslim);
const stok = (await api("ambalaj")).stok;
assert.equal(stok["K"+id].mevcut,9);
assert.equal(stok.DIGER.mevcut,0);
await api(yol+"geri",{op_id:op(),beklenen:"teslim"});
assert.equal((await api("ambalaj")).stok["K"+id].mevcut,10);
for (const cihaz_rol of ["dolum","kantar","havuz"]) {
  assert.equal(cihazIzinli(cihaz_rol,"/api/yaghane/bidon","POST"),false);
  const liste = await turler(db,{rol:"ofis",cihaz_rol,yaghane_id:1});
  assert.ok(liste.every(t=>!("fiyat_kurus" in t)));
  assert.equal(liste.find(t=>t.id===id).satilir,1);
}
assert.ok(!destekIzinli("/api/yaghane/bidon","POST"));
await api("bidon",{id,op_id:op(),foto:null});
await api("bidon?foto="+id,undefined,O,404);
await api("bidon",{id,op_id:op(),sil:true},O,409);
await api("bidon",{id,op_id:op(),aktif:0});
assert.equal((await api("bidon")).bidonlar.find(t=>t.id===id).satilir,0);
const bos = await api("bidon",{...v,ad:"Sarı",op_id:op(),fiyat_kurus:null});
await api("bidon",{id:bos.id,op_id:op(),sil:true});
assert.equal((await api("bidon")).bidonlar.length,4);
db.exec("UPDATE yaghane SET yonetim_patron=1 WHERE id=2");
await api("bidon",{...v,op_id:op()},B,403);
console.log("PASS YD49 bidon sunucu");
