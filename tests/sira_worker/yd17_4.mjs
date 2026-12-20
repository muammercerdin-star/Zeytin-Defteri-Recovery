// YD17.4 sunucu testleri (P1..P7).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const API = await import(join(dir, "src/api.mjs"));
const S = await import(join(dir, "src/sema.mjs"));
const tohum = await import(join(dir, "tohum.mjs"));

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}
function esit(a, b, m) {
  check(JSON.stringify(a) === JSON.stringify(b), m + ": " + JSON.stringify(a) + " beklenen " + JSON.stringify(b));
}

const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "yd17-4-test-gizli-tuz-0123456789abcdef0123456789abcdef";

const TUM_GOCLER = [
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
];

let opSayac = 0;
function op() {
  opSayac += 1;
  return "op-yd174-" + opSayac + "-abcdef123456";
}

async function ortamKur(basZaman) {
  API.kapOnbellegiSifirla();
  S.sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  for (const g of TUM_GOCLER) {
    db.exec(readFileSync(join(dir, g), "utf8"));
  }
  const a = tohum.argumanlar([
    "--fabrika",
    "Ortahan",
    "--kisa",
    "ortahan",
    "--ofis",
    "patron1",
    "--havuzcu",
    "havuz1",
    "--tekrar",
    "2000",
  ]);
  db.exec(await tohum.tohumSql(a, { ofis: "patron-sifresi-1", havuzcu: "havuz-sifresi-1" }, basZaman));
  db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'patron1'");
  let simdi = basZaman;
  const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
  const istek = async (yontem, yol, govde, baslik = {}) => {
    const headers = { "CF-Connecting-IP": "198.51.100.24", Origin: SITE, ...baslik };
    const init = { method: yontem, headers };
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(govde);
    }
    const arka = [];
    const res = await handle(new Request(SITE + yol, init), env, { waitUntil(p) { arka.push(p); } }, simdi);
    let body = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    await Promise.allSettled(arka);
    return { status: res.status, body, res };
  };
  const giris = async (ad, sifre) => {
    const r = await istek("POST", "/api/yaghane/giris", { kullanici_adi: ad, sifre });
    esit(r.status, 200, "giriş " + ad);
    const cookie = (r.res.headers.get("Set-Cookie") || "").split(";")[0];
    return { Cookie: cookie };
  };
  return {
    db,
    env,
    istek,
    giris,
    zaman(yeni) {
      simdi = yeni;
    },
  };
}

// ===================================================================== P1: Randıman yalnız yağı yazılmış kayıtlardan + yagsiz sayısı
{
  const T13 = Date.parse("2026-12-13T09:00:00Z"); // 12:00 TR (2026-12-13)
  const T14 = Date.parse("2026-12-14T09:00:00Z"); // 12:00 TR (2026-12-14)
  const o = await ortamKur(T13);
  const P = await o.giris("patron1", "patron-sifresi-1");

  // 13 Aralık: 7.251 kg toplam işlenen zeytin
  // - 780 kg yağı yazılmış (150 lt → randıman 5,20)
  // - 3 kayıt yağı yazılmamış (3.000 + 2.000 + 1.471 = 6.471 kg)
  const ekleVeBitir = async (kg, yag) => {
    const s = await o.istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 0, kg }, P);
    esit(s.status, 201, "sıra açıldı " + kg);
    const id = s.body.id;
    const b1 = await o.istek("POST", "/api/yaghane/sira/" + id + "/baslat", { op_id: op() }, P);
    esit(b1.status, 200, "sıra başladı " + id);
    const b2 = await o.istek("POST", "/api/yaghane/sira/" + id + "/bitti", { op_id: op() }, P);
    esit(b2.status, 200, "sıra bitti " + id);
    if (yag !== null) {
      const y = await o.istek("POST", "/api/yaghane/sira/" + id + "/yag", { op_id: op(), yag_kg: yag }, P);
      esit(y.status, 200, "yağ yazıldı " + yag);
    }
    return id;
  };

  await ekleVeBitir(780, 150);
  await ekleVeBitir(3000, null);
  await ekleVeBitir(2000, null);
  const idSifirYag = await ekleVeBitir(1471, null);
  // Veritabanında yag_kg = 0 gibi bozuk/sıfır kayıt olsa bile yagli_kg'ye girmemeli ve yagsiz sayılmalı
  o.db.exec("UPDATE sira SET yag_kg = 0 WHERE id = " + idSifirYag);

  // 14 Aralık: 12.836 kg toplam işlenen zeytin
  // - 6.872 kg yağı yazılmış (1.660 lt → randıman 6872/1660 = 4,14)
  // - 2 kayıt yağı yazılmamış (3.500 + 2.464 = 5.964 kg)
  o.zaman(T14);
  await ekleVeBitir(6872, 1660);
  await ekleVeBitir(3500, null);
  await ekleVeBitir(2464, null);

  const rap = await o.istek("GET", "/api/yaghane/rapor?bas=2026-12-13&son=2026-12-14", undefined, P);
  esit(rap.status, 200, "P1: /rapor 200");
  const g14 = rap.body.gunler.find((x) => x.gun === "2026-12-14");
  const g13 = rap.body.gunler.find((x) => x.gun === "2026-12-13");
  esit([g13.islenen_kg, g13.yag_kg, g13.yagli_kg, g13.yagsiz], [7251, 150, 780, 3], "P1: 13 Aralık 7251 kg toplam, 780 kg yağlı / 150 lt, 3 yağsız");
  esit([g14.islenen_kg, g14.yag_kg, g14.yagli_kg, g14.yagsiz], [12836, 1660, 6872, 2], "P1: 14 Aralık 12836 kg toplam, 6872 kg yağlı / 1660 lt, 2 yağsız");
  esit(
    [rap.body.toplam.islenen_kg, rap.body.toplam.yag_kg, rap.body.toplam.yagli_kg, rap.body.toplam.yagsiz],
    [20087, 1810, 7652, 5],
    "P1: rapor toplamı tüm işlenen kg + yalnız yağlı kg + toplam yagsiz"
  );

  // /gun: kabul kapalıyken bile ozet.sezon_randiman ve ozet.sezon_yagsiz gelir; ayar.kabul.sezon_randiman null kalır
  const gun1 = await o.istek("GET", "/api/yaghane/gun", undefined, P);
  esit(gun1.status, 200, "P1: /gun 200 (kabul kapalı)");
  esit(gun1.body.ozet.sezon_randiman, 4.23, "P1: /gun ozet.sezon_randiman = 7652/1810 = 4,23");
  esit(gun1.body.ozet.sezon_yagsiz, 5, "P1: /gun ozet.sezon_yagsiz = 5");
  esit(gun1.body.ayar.kabul.sezon_randiman, null, "P1: kabul kapalıyken ayar.kabul.sezon_randiman null (eski sözleşme korunur)");

  // kabul açılınca Kantar'daki ayar.kabul.sezon_randiman ile ozet.sezon_randiman birebir aynı
  const ay = await o.istek("PUT", "/api/yaghane/ayar", { kabul_acik: 1 }, P);
  esit(ay.status, 200, "P1: kabul_acik=1 açıldı");
  const gun2 = await o.istek("GET", "/api/yaghane/gun", undefined, P);
  esit(gun2.body.ayar.kabul.sezon_randiman, gun2.body.ozet.sezon_randiman, "P1: Kantar sezon ortalaması ile Gösterge sezon ortalaması aynı kaynak");
  esit(gun2.body.ozet.sezon_yagsiz, 5, "P1: kabul açıkken de sezon_yagsiz = 5");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17.4 (sunucu)");
process.exit(bad ? 1 : 0);
