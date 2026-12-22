// YD19.4 (B2) sunucu: /api/yaghane/rapor isteğe bağlı darasiz_sayi / darasiz_gunler (yalnız SAYI). Gün satırlarının ve
// toplamın alanları değişmez; kantar sütunları yoksa (göçsüz) alan hiç gelmez. Aynı sorgu: okunan satır artmaz.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { D1 } from "./d1.mjs";
import { gocsuzKantar } from "./gocsuz.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const dir = join(root, "cloud/zeytin-sira");
const { handle } = await import(join(dir, "worker.js"));
const tohum = await import(join(dir, "tohum.mjs"));
const { sutunOnbellegiSifirla } = await import(join(dir, "src/sema.mjs"));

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
  const sa = JSON.stringify(a);
  const sb = JSON.stringify(b);
  check(sa === sb, m + (sa === sb ? "" : ": " + sa + " beklenen " + sb));
}

const SITE = "https://sira.zeytindefteri.tr";
const TUZ = "test-tuzu-yd19-4-guven-0123456789abcdef01";
const tr = (metin) => Date.parse(metin + "+03:00");
let opSayac = 0;
const op = () => "op-yd194-" + String(++opSayac).padStart(6, "0");

async function ortamKur(kantar) {
  sutunOnbellegiSifirla();
  const db = new D1();
  db.exec(readFileSync(join(dir, "schema.sql"), "utf8"));
  if (!kantar) {
    gocsuzKantar(db);
  }
  const a = tohum.argumanlar(["--fabrika", "Örnek Yağhane", "--kisa", "ortahan", "--ofis", "ofis1", "--havuzcu", "havuz1", "--tekrar", "2000"]);
  db.exec(await tohum.tohumSql(a, { ofis: "ofis-sifresi-1", havuzcu: "havuz-sifresi-1" }, tr("2026-12-20T08:00:00")));
  const env = { DB: db, GIZLI_TUZ: TUZ, SITE_ORIGIN: SITE };
  let simdi = tr("2026-12-20T08:00:00");
  const istek = async (yontem, yol, govde, cerez) => {
    const headers = { "CF-Connecting-IP": "198.51.100.34", Origin: SITE };
    if (cerez) {
      headers.Cookie = cerez;
    }
    if (govde !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    const req = new Request(SITE + yol, { method: yontem, headers, body: govde === undefined ? undefined : JSON.stringify(govde) });
    const res = await handle(req, env, { waitUntil() {} }, simdi);
    const metin = await res.text();
    return { status: res.status, body: metin ? JSON.parse(metin) : null, headers: res.headers };
  };
  const g = await istek("POST", "/api/yaghane/giris", { kullanici_adi: "ofis1", sifre: "ofis-sifresi-1" });
  const O = (g.headers.get("set-cookie") || "").split(";")[0];
  return { db, istek: (y, yol, govde) => istek(y, yol, govde, O), zaman: (t) => (simdi = t) };
}

for (const kantar of [true, false]) {
  const ad = kantar ? "[kantar] " : "[göçsüz] ";
  const o = await ortamKur(kantar);
  const isler = [];
  for (const [gun, saat, kg] of [["2026-12-20", "09:00", 800], ["2026-12-20", "09:30", 900], ["2026-12-21", "09:00", 700], ["2026-12-21", "10:00", 600]]) {
    o.zaman(tr(gun + "T" + saat + ":00"));
    const r = await o.istek("POST", "/api/yaghane/sira", { op_id: op(), kap: "dokme", kasa: 0, kg });
    esit(r.status, 201, ad + "sıra açıldı");
    isler.push({ id: r.body.id, gun, saat });
  }
  for (const is of isler) {
    o.zaman(tr(is.gun + "T" + is.saat + ":00") + 5 * 60000);
    esit((await o.istek("POST", "/api/yaghane/sira/" + is.id + "/baslat", { op_id: op() })).status, 200, ad + "başladı");
    o.zaman(tr(is.gun + "T" + is.saat + ":00") + 20 * 60000);
    esit((await o.istek("POST", "/api/yaghane/sira/" + is.id + "/bitti", { op_id: op(), yag_kg: 100 })).status, 200, ad + "bitti");
  }
  if (kantar) {
    // 20.12: iki işin biri darasız; 21.12: biri darasız, biri darası alınmış.
    o.db.db.prepare("UPDATE sira SET brut_kg = 3400, dara_kg = NULL WHERE id = ?").run(isler[0].id);
    o.db.db.prepare("UPDATE sira SET brut_kg = 2400, dara_kg = NULL WHERE id = ?").run(isler[2].id);
    o.db.db.prepare("UPDATE sira SET brut_kg = 2000, dara_kg = 1400 WHERE id = ?").run(isler[3].id);
  }
  o.zaman(tr("2026-12-22T10:00:00"));
  const r = await o.istek("GET", "/api/yaghane/rapor?bas=2026-12-16&son=2026-12-22");
  esit(r.status, 200, ad + "rapor 200");
  const g20 = r.body.gunler.find((g) => g.gun === "2026-12-20");
  esit(Object.keys(g20), ["gun", "ozet", "gelen", "iptal", "gelen_kg", "islenen", "islenen_kg", "yag_kg", "yagli_kg", "yagsiz", "baslayan", "bekleme_ms"], ad + "gün satırı alanları değişmedi");
  check(!("darasiz" in r.body.toplam), ad + "toplam alanları değişmedi");
  if (kantar) {
    esit([r.body.darasiz_sayi, r.body.darasiz_gunler], [2, { "2026-12-20": 1, "2026-12-21": 1 }], ad + "darası bekleyen iş SAYISI (gün gün)");
    const metin = JSON.stringify({ s: r.body.darasiz_sayi, g: r.body.darasiz_gunler });
    check(!/3400|2400|plaka|TL|ad/.test(metin), ad + "yeni alanda kilo, plaka, ad ya da tutar yok");
  } else {
    check(!("darasiz_sayi" in r.body) && !("darasiz_gunler" in r.body), ad + "kantar sütunu yokken alan hiç gelmez");
  }
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD19.4 rapor dara sayısı (sunucu)");
if (bad) {
  process.exit(1);
}
