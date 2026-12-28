// YD58 uçtan uca: 20 müşterilik kâtip testinin düzeltmeleri (aynı ad, köy, iptal, F2, fazla tahsilat, stok, uyarı yeri).
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { baslat } from "./sunucu.mjs";

const EKRAN_KLASOR = process.env.EKRAN_KLASOR || "/tmp/sira-ekran";
const [KW, KH] = (process.env.KANTAR_EKRAN || "800x1280").split("x").map(Number);
const ONEK = process.env.EKRAN_ONEK || "yd58";
const TELEFON = KW < 600;

let chromium;
try {
  const require = createRequire(import.meta.url);
  const yollar = [process.env.PLAYWRIGHT_YOLU, "/opt/npm-tools/node_modules/playwright", "playwright"].filter(Boolean);
  for (const y of yollar) {
    try {
      chromium = require(y).chromium;
      break;
    } catch {
      chromium = null;
    }
  }
} catch {
  chromium = null;
}
if (!chromium) {
  console.log("SKIP Playwright yok");
  process.exit(0);
}

let n = 0;
let bad = 0;
function check(ok, m) {
  n++;
  if (!ok) {
    bad++;
    console.log("FAIL " + m);
  }
}

mkdirSync(EKRAN_KLASOR, { recursive: true });

async function ekranDenetle(sayfa, ad) {
  await sayfa.screenshot({ path: join(EKRAN_KLASOR, ONEK + "-" + ad + ".png"), fullPage: true });
  const o = await sayfa.evaluate(() => ({
    w: document.documentElement.scrollWidth,
    iw: window.innerWidth,
  }));
  check(o.w <= o.iw + 1, ad + ": yana taşma yok (" + o.w + " <= " + o.iw + ")");
}

const { sunucu, db } = await baslat(0, {
  gocler: [
    "goc-sms.sql", "goc-istasyon.sql", "goc-yetki.sql", "goc-stok.sql", "goc-destek.sql", "goc-cihaz.sql",
    "goc-kabul.sql", "goc-arac.sql", "goc-iz.sql", "goc-dolum.sql", "goc-dolum-2.sql", "goc-duzeltme-sebep.sql",
    "goc-durakla-2.sql", "goc-kasa-acilis.sql", "goc-stok-2.sql", "goc-hak-tank.sql", "goc-iz-para.sql",
    "goc-destek-talep.sql", "goc-sorgu-yuku.sql", "goc-yedek-sahip.sql", "goc-ad-gizli.sql", "goc-iz-2.sql",
    "goc-bidon.sql",
  ],
});
db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
const SITE = "http://localhost:" + sunucu.address().port;

let tarayici;
try {
  tarayici = await chromium.launch({
    executablePath: process.env.CHROME_YOLU || "/usr/bin/google-chrome",
    args: ["--no-sandbox"],
  });
} catch (e) {
  console.log("SKIP Chrome açılamadı: " + String(e.message).split("\n")[0]);
  sunucu.close();
  process.exit(0);
}

const sayfaHatalari = [];
const ag403Hatalari = [];
function izle(sayfa, ad) {
  sayfa.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy|Refused/.test(m.text())) {
      sayfaHatalari.push(ad + ": " + m.text());
    }
  });
  sayfa.on("pageerror", (e) => sayfaHatalari.push(ad + " JS: " + e.message));
  sayfa.on("response", (r) => {
    if (r.status() === 403 && r.url().includes("/api/yaghane/")) {
      ag403Hatalari.push(ad + " 403: " + r.url());
    }
  });
}

async function girisYap(sayfa, ad, sifre) {
  await sayfa.goto(SITE + "/yaghane/");
  await sayfa.fill("#ad", ad);
  await sayfa.fill("#sifre", sifre);
  await sayfa.click("#gir");
  await sayfa.waitForURL("**/yaghane/ofis.html");
}

async function dolumEsle(patron, ctx, ad) {
  await patron.goto(SITE + "/yaghane/ofis.html?saha=0#ayarlar");
  await patron.waitForSelector("#cihazlar-kart");
  await patron.fill("#cihaz-ad", ad);
  await patron.selectOption("#cihaz-rol", "dolum");
  await patron.click("#cihaz-ekle-dugme");
  await patron.waitForSelector("#cihaz-davet-link");
  const baglanti = await patron.inputValue("#cihaz-davet-link");

  const dolum = await ctx.newPage();
  izle(dolum, ad);
  await dolum.goto(baglanti);
  await dolum.waitForSelector("#kur-kod-kutu:not(.gizli)");
  await patron.waitForSelector("#cihaz-onay-serit .cihaz-onay-kod", { timeout: 20000 });
  await patron.click("#cihaz-onay-serit [data-davet-onayla]");
  await dolum.waitForSelector("#kur-son-dugmeler:not(.gizli)", { timeout: 15000 });
  await dolum.click("#kur-ac-link");
  await dolum.waitForURL("**/yaghane/havuzcu.html*");
  await dolum.waitForSelector("#yagci-istasyon", { timeout: 15000 });
  return dolum;
}

try {
  const patCtx = await tarayici.newContext({
    viewport: { width: 1366, height: 900 },
    locale: "tr-TR",
    timezoneId: "Europe/Istanbul",
  });
  const patron = await patCtx.newPage();
  izle(patron, "patron");
  await girisYap(patron, "ofis1", "ofis-sifresi-1");
  await patron.waitForSelector("#anahtar-icerik button");
  // İlk kurulum sihirbazı (YD11 K8) kaplamasını kaldır (YD15 denetim deseni)
  await patron.waitForTimeout(500);
  await patron.evaluate(() => {
    const k = document.getElementById("ilk-kurulum-sihirbazi");
    if (k) {
      k.remove();
    }
  });
  await patron.click("#anahtar-icerik button");
  await patron.waitForFunction(() => Boolean(window.localStorage.getItem("zs_anahtar_ornekyaghane")));


  await patron.addInitScript(() => {
    window.__baskilar = [];
    window.print = () => {
      const alan = document.getElementById("fis-alan");
      window.__baskilar.push(alan ? [...alan.querySelectorAll("p")].map((x) => x.textContent) : []);
    };
  });
  const istek = async (yontem, yol, data) => {
    const r = await patCtx.request[yontem](SITE + "/api/yaghane/" + yol, { data, headers: { Origin: SITE } });
    check(r.ok(), yontem + " " + yol + " " + r.status() + " " + (r.ok() ? "" : await r.text()));
    return r.json();
  };
  await istek("put", "ayar", { kabul_acik: 1, istasyon_acik: 1, kasa_acik: 1, ucret_kg: 4, hak_orani: 10, bidon_yesil_kurus: 55000 });
  const git = async (hash) => {
    await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=0&x=" + Math.random() + hash);
    await patron.waitForTimeout(1800);
  };
  const olcek = async (ad, boylar) => {
    for (const [w, h] of boylar) {
      await patron.setViewportSize({ width: w, height: h });
      await patron.waitForTimeout(300);
      await ekranDenetle(patron, ad + "-" + w);
    }
    await patron.setViewportSize({ width: 1366, height: 900 });
  };


  const cek = async (ad, w = 1366, h = 768, tam = false) => {
    await patron.setViewportSize({ width: w, height: h });
    await patron.waitForTimeout(350);
    await patron.screenshot({ path: join(EKRAN_KLASOR, ONEK + "-" + ad + "-" + w + ".png"), fullPage: tam });
    const t = await patron.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(t <= 1, ad + " " + w + ": yana taşma yok (" + t + ")");
  };
  // Görünür yazıların kutusundan taşması / üst üste binmesi
  const binen = (kok) => patron.evaluate((k) => {
    // Alttaki yapışkan hesap çubuğu bilerek içeriğin üstünde durur; ölçüme girmez.
    const yapiskan = (x) => {
      for (let u = x; u; u = u.parentElement) {
        if (["sticky", "fixed"].includes(getComputedStyle(u).position)) {
          return true;
        }
      }
      return false;
    };
    const e = [...document.querySelectorAll(k)].filter((x) => x.offsetParent && x.textContent.trim() && !x.children.length && !yapiskan(x));
    const r = [];
    for (let i = 0; i < e.length; i += 1) {
      const a = document.createRange();
      a.selectNodeContents(e[i]);
      const p = a.getBoundingClientRect();
      for (let j = i + 1; j < e.length; j += 1) {
        const b = document.createRange();
        b.selectNodeContents(e[j]);
        const q = b.getBoundingClientRect();
        const w = Math.min(p.right, q.right) - Math.max(p.left, q.left);
        const h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
        if (w > 3 && h > 4) {
          r.push(e[i].textContent.trim().slice(0, 20) + " × " + e[j].textContent.trim().slice(0, 20));
        }
      }
    }
    return r;
  }, kok);
  const yeni = async (ad, kasa, kg, bidon = 0) => {
    await git("#sira");
    await patron.keyboard.press("F2");
    await patron.waitForSelector("#yeni-form .bidon-sec");
    await patron.fill("#y-ad", ad);
    await patron.fill("#y-kasa", String(kasa));
    await patron.fill("#y-kg", String(kg));
    for (let i = 0; i < bidon; i += 1) {
      await patron.locator("#yeni-form .kap-grup", { hasText: "Yeşil" }).getByRole("button", { name: "artır" }).click();
    }
    await patron.click('#yeni-form button[type="submit"]');
    await patron.waitForSelector("#qr-panel:not(.gizli) #qr-kod");
    await patron.waitForTimeout(500);
    return db.prepare("SELECT id, kod, sira_no FROM sira ORDER BY id DESC LIMIT 1").first();
  };
  const bitir = async (id, yag) => {
    await istek("post", "sira/" + id + "/baslat", { op_id: "yd53-bas-" + id });
    await istek("post", "sira/" + id + "/bitti", { op_id: "yd53-bit-" + id, yag_kg: yag });
  };
  const kasaNakit = async () => (await patron.innerText(".panel-kasa-kartlar")).replace(/\s+/g, " ");

  const kayit = async (ad, koy, kasa, kg) => {
    await git("#sira");
    await patron.keyboard.press("F2");
    await patron.waitForSelector("#yeni-form .bidon-sec");
    await patron.fill("#y-ad", ad);
    if (koy) {
      await patron.fill("#y-koy", koy);
    }
    await patron.fill("#y-kasa", String(kasa));
    await patron.fill("#y-kg", String(kg));
    await patron.click('#yeni-form button[type="submit"]');
    await patron.waitForSelector("#qr-panel:not(.gizli) #qr-kod");
    await patron.waitForTimeout(600);
    return db.prepare("SELECT id, kod, sira_no, uretici_id FROM sira ORDER BY id DESC LIMIT 1").first();
  };
  const metin = async (sec) => (await patron.innerText(sec)).replace(/\s+/g, " ");
  const teslimAc = async (kod) => {
    await git("#teslim");
    await patron.locator("#biten-tablo tr", { hasText: String(kod) }).getByRole("button", { name: "Teslim et" }).click();
    await patron.waitForSelector(".panel-hesap");
    await patron.waitForTimeout(700);
  };
  const kartSay = async () => (await db.prepare("SELECT COUNT(*) n FROM uretici").first()).n;
  await patron.setViewportSize({ width: 1366, height: 768 });

  // 3: köy kayıtta kart açar, sıraya bağlar; düz metin gitmez
  const gonderilen = [];
  patron.on("request", (r) => {
    if (r.method() !== "GET" && r.url().includes("/api/")) {
      gonderilen.push(r.postData() || "");
    }
  });
  const a = await kayit("Mehmet Yılmaz", "Kavaklıdere", 25, 1000);
  check(a.uretici_id > 0, "köylü kayıt karta bağlı " + JSON.stringify(a));
  check(!gonderilen.some((g) => /Mehmet|Yılmaz|Kavakl/i.test(g)), "ad ve köy düz metin gitmez");
  const a2 = await kayit("Mehmet Yılmaz", "KAVAKLIDERE", 3, 120);
  check(a2.uretici_id === a.uretici_id && await kartSay() === 1, "aynı ad ve köyde ikinci kart açılmaz " + JSON.stringify(a2));
  const b = await kayit("Mehmet Yılmaz", "", 8, 320);
  check(!b.uretici_id, "köysüz kayıt eskisi gibi kartsız");
  const c = await kayit("Mehmet Yılmaz", "Yeşilyurt", 5, 200);
  check(c.uretici_id && c.uretici_id !== a.uretici_id && await kartSay() === 2, "köy farklıysa ayrı kart");

  // Köy yazıldıktan sonra isim düzeltilirse köy durur
  await git("#sira");
  await patron.keyboard.press("F2");
  await patron.waitForSelector("#y-koy");
  await patron.fill("#y-ad", "Ali Kay");
  await patron.fill("#y-koy", "Killik");
  await patron.focus("#y-ad");
  await patron.keyboard.press("End");
  await patron.keyboard.type("a");
  check((await patron.inputValue("#y-koy")) === "Killik", "isim düzeltilince yazılan köy durur");
  check((await patron.title()).startsWith("Yeni müşteri"), "sekme: " + (await patron.title()));
  await patron.waitForTimeout(12000);
  check((await patron.inputValue("#y-koy")) === "Killik", "liste yenilenince köy durur");
  for (const [w, h] of [[1366, 768], [1024, 768], [393, 873]]) {
    await cek("yeni-koy", w, h);
  }
  await patron.setViewportSize({ width: 1366, height: 768 });

  // 4: Canlı sırada köy
  await git("#sira");
  await patron.waitForTimeout(800);
  const liste = await metin("#tablo");
  check(liste.includes("Kavaklıdere") && liste.includes("Yeşilyurt"), "aynı adlılarda köy yazar: " + liste.slice(0, 200));
  await cek("sira", 1366);

  // 1: teslimde sorar
  for (const [x, yag] of [[a, 222], [b, 71], [c, 44]]) {
    await bitir(x.id, yag);
  }
  await teslimAc(a.kod);
  check(!(await metin("main")).includes("Bu müşteri hangisi?"), "karta bağlı sırada soru yok");
  check((await metin("main")).includes("Aynı adla bekleyen bir kayıt daha var"), "başka karta bağlı Mehmet sayılmaz");
  check((await metin("#teslim-uretici")).includes("Kavaklıdere"), "doğru kart seçili");
  await teslimAc(b.kod);
  check((await metin("main")).includes("Bu müşteri hangisi?"), "yalnız isimle bulununca sorar");
  check(await patron.isDisabled("#teslim-et-yazdir") && await patron.isDisabled("#teslim-fissiz"), "seçmeden teslim kapalı");
  check((await metin("main")).includes("Aynı adla bekleyen 2 kayıt daha var"), "aynı adlılar için doğru yazı");
  check((await metin(".panel-hesap")).includes("Önce müşteriyi seçin"), "nedeni yazar: " + (await metin(".panel-hesap")));
  await cek("teslim-hangisi", 1366);
  await cek("teslim-hangisi", 393, 873);
  await patron.setViewportSize({ width: 1366, height: 768 });
  await patron.getByRole("button", { name: "Başka kişi, yeni kart" }).click();
  check((await patron.evaluate(() => document.activeElement?.id)) === "teslim-yeni-koy", "imleç köyde");
  await patron.fill("#teslim-yeni-koy", "Uluderbent");
  await patron.click(".panel-uretici-secici form button[type=submit]");
  await patron.waitForTimeout(500);
  await cek("teslim-ayni-ad", 1366);
  const yesil = await patron.evaluate(() => {
    const d = [...document.querySelectorAll(".panel-uretici-secici form button")];
    return d.map((x) => [x.textContent.slice(0, 40), x.classList.contains("ana")]);
  });
  check(yesil.some((x) => x[0].startsWith("Başka kişi") && x[1]) && !yesil.some((x) => x[0].startsWith("Bu kartı") && x[1]), "köy farklıysa yeni kart öne çıkar " + JSON.stringify(yesil));
  await patron.waitForTimeout(800);
  await patron.locator(".panel-uretici-secici form button", { hasText: "Başka kişi" }).click();
  await patron.waitForTimeout(1200);
  check((await metin("#teslim-uretici")).includes("Uluderbent"), "yeni kart seçildi: " + (await metin("#teslim-uretici")));

  // 8: bidon stoğu
  await patron.locator(".panel-bidonlar summary").click();
  const bidonAlan = await patron.evaluate(() => [...document.querySelectorAll(".panel-bidonlar .teslim-kap, .panel-bidonlar input")].map((x) => x.id || x.className).slice(0, 12));
  const artir = patron.locator(".panel-bidonlar .teslim-kap", { hasText: "Yeşil" }).locator("input").first();
  if (await artir.count()) {
    await artir.fill("2");
    await patron.waitForTimeout(500);
    check((await metin(".panel-bidonlar")).includes("alımı girilmemiş"), "stok uyarısı çıkar: " + (await metin(".panel-bidonlar")).slice(0, 300));
    await cek("teslim-stok", 1366);
    await artir.fill("0");
    await patron.waitForTimeout(400);
  } else {
    check(false, "yeşil bidon kutusu bulunamadı " + bidonAlan.join());
  }

  // 6: F2 yarım teslimi uyarmadan silmez
  await patron.click("#teslim-tamami-nakit");
  await patron.keyboard.press("F2");
  await patron.waitForTimeout(700);
  check((await patron.evaluate(() => document.documentElement.dataset.sayfa)) === "teslim-et", "F2 ödeme yazılmış teslimden uyarmadan çıkmaz");
  await teslimAc(b.kod);
  await patron.locator(".teslim-musteriler button", { hasText: "Uluderbent" }).click();
  await patron.click("#teslim-tamami-veresiye");
  await patron.waitForTimeout(300);
  await patron.click("#teslim-fissiz");
  await patron.waitForTimeout(1800);
  const kartlar = await db.prepare("SELECT DISTINCT uretici_id FROM cari_hareket WHERE sira_id = ?").bind(b.id).all();
  check(kartlar.results.length === 1 && ![a.uretici_id, c.uretici_id].includes(kartlar.results[0].uretici_id), "veresiye doğru Mehmet'e yazıldı " + JSON.stringify(kartlar.results));

  // 7: fazla tahsilat
  await git("#cari");
  await patron.waitForTimeout(600);
  const defter = await metin("main");
  check(defter.includes("Uluderbent") && defter.includes("1.280 TL") && defter.includes("Bugün"), "veresiye defteri: " + defter.slice(0, 300));
  await git("#uretici/" + kartlar.results[0].uretici_id);
  if (!(await patron.locator("#tahsilat-kaydet").count())) {
    await patron.getByRole("button", { name: /Tahsilat al/ }).last().click();
  }
  await patron.waitForSelector("#tahsilat-kaydet");
  await patron.locator(".panel-kasa-satir-form input").first().fill("5000");
  await patron.waitForTimeout(300);
  check((await metin(".tahsilat-fazla")).includes("Borcu 1.280 TL. 3.720 TL fazla yazdınız."), "fazla uyarısı: " + (await metin(".tahsilat-fazla")));
  await patron.setViewportSize({ width: 1536, height: 647 });
  await patron.waitForTimeout(300);
  const tk = await patron.locator("#tahsilat-kaydet").boundingBox();
  check(tk.y + tk.height <= 647, "1536x647 tahsil düğmesi görünür " + Math.round(tk.y + tk.height));
  const kutular = await patron.evaluate(() => {
    const f = document.querySelector(".tahsilat-fazla");
    const y = [...f.parentElement.querySelectorAll("input, select")].slice(0, 2).map((x) => Math.round(x.getBoundingClientRect().top));
    return { y, f: Math.round(f.getBoundingClientRect().height) };
  });
  check(Math.abs(kutular.y[0] - kutular.y[1]) <= 3 && kutular.f < 40, "tutar ve ödeme şekli aynı hizada, uyarı tek satır " + JSON.stringify(kutular));
  await cek("tahsilat-fazla", 1536, 647);
  await patron.setViewportSize({ width: 1366, height: 768 });
  await patron.click("#tahsilat-kaydet");
  await patron.waitForTimeout(600);
  check((await db.prepare("SELECT COUNT(*) n FROM cari_hareket WHERE uretici_id = ? AND sira_id IS NULL").bind(kartlar.results[0].uretici_id).first()).n === 0, "fazla tahsilat onaysız yazılmaz");

  // 5: iptal çift tıkta gitmez
  await git("#sira");
  const satir = () => patron.locator("#tablo tr", { hasText: String(a2.kod) });
  await satir().locator(".baslat + button").click();
  await patron.waitForTimeout(500);
  await satir().getByRole("button", { name: "Sırayı iptal et" }).dblclick();
  await patron.waitForTimeout(700);
  const durumu = async () => (await db.prepare("SELECT durum FROM sira WHERE id = ?").bind(a2.id).first()).durum;
  check(await durumu() === "sirada", "çift tık iptal etmez");
  // Çift tıktan sonra soru açık da kapalı da kalabilir; iptal olmaması yeter.
  if (await satir().getByRole("button", { name: "Sırayı iptal et" }).count()) {
    await satir().getByRole("button", { name: "Sırayı iptal et" }).click();
  }
  await patron.waitForTimeout(700);
  check((await metin("#tablo .menu-iptal-satir")).includes("Mehmet Yılmaz iptal edilsin mi?"), "soru kişiyi söyler: " + (await metin("#tablo .menu-iptal-satir")));
  const ib = await patron.locator("#tablo .menu-iptal-satir").boundingBox();
  check(ib.y >= 0 && ib.y + ib.height <= 768, "iptal sorusu ekranda " + JSON.stringify(ib));
  await cek("iptal", 1366);
  await satir().getByRole("button", { name: "Evet, iptal et" }).click();
  await patron.waitForTimeout(1200);
  check(await durumu() === "iptal", "onayla iptal olur: " + (await durumu()));

  // 11: liste iç kaydırmasız, son satırın menüsü görünür
  for (let i = 0; i < 9; i += 1) {
    await yeni("Uzun İsimli Müşteri " + "ABCDEFGHI"[i], 5 + i, 200 + i * 40);
  }
  await git("#sira");
  const ic = await patron.evaluate(() => {
    const k = document.querySelector(".tablo-kutu:has(#tablo)");
    return [k.scrollHeight, k.clientHeight];
  });
  check(ic[0] - ic[1] < 3, "liste kendi içinde kaymaz " + ic);
  await patron.locator("#tablo tr").last().locator(".baslat + button").click();
  await patron.waitForTimeout(600);
  const mk = await patron.locator("#tablo .islemler .menu").boundingBox();
  check(mk.y >= 0 && mk.y + mk.height <= 769, "son satırın menüsü ekranda " + JSON.stringify(mk));
  await cek("son-menu", 1366);

  // 9, 10: uyarı kutunun altında
  await git("#sira");
  await patron.keyboard.press("F2");
  await patron.waitForSelector("#yeni-form .bidon-sec");
  await patron.click('#yeni-form button[type="submit"]');
  await patron.waitForTimeout(500);
  const u1 = await patron.evaluate(() => {
    const k = document.getElementById("y-kasa").getBoundingClientRect();
    const h = document.getElementById("y-hata").getBoundingClientRect();
    return { odak: document.activeElement?.id, alt: h.top - k.bottom, metin: document.getElementById("y-hata").textContent, ekran: k.top > 0 && h.bottom < innerHeight };
  });
  check(u1.odak === "y-kasa" && u1.alt >= -1 && u1.alt < 30 && u1.ekran, "uyarı kasa kutusunun altında " + JSON.stringify(u1));
  await cek("uyari", 1366);
  await patron.fill("#y-kasa", "5");
  check(!(await patron.isVisible("#y-hata")), "yazınca uyarı kalkar");
  await patron.fill("#y-kg", "999999");
  await patron.click('#yeni-form button[type="submit"]');
  await patron.waitForTimeout(500);
  check((await metin("#y-hata")).includes("Kilo en çok 100.000 olabilir."), "kilo sınırı: " + (await metin("#y-hata")));

  // 6: Kantarda F2, yarım giriş
  await istek("put", "ayar", { kantar_acik: 1 });
  await git("#sira");
  await patron.click('.panel-oge[data-oge="kantar"]');
  await patron.waitForTimeout(1200);
  check((await patron.evaluate(() => document.activeElement?.id)) === "kantar-plaka", "kantarda imleç plakada");
  await patron.fill("#kantar-plaka", "45 TS 901");
  await patron.keyboard.press("F2");
  await patron.waitForTimeout(900);
  check((await patron.evaluate(() => document.activeElement?.id)) === "y-ad", "kantarda F2 Yeni müşteri açar");
  await patron.click('.panel-oge[data-oge="kantar"]');
  await patron.waitForTimeout(900);
  check((await patron.inputValue("#kantar-plaka")) === "45 TS 901", "yarım kantar girişi durur");

  // 12: yağdan sonra teslim
  const y = await yeni("Yağ Bekleyen", 5, 200);
  await istek("post", "sira/" + y.id + "/baslat", { op_id: "yd58-baslat-y1" });
  await istek("post", "sira/" + y.id + "/bitti", { op_id: "yd58-bitti-y2" });
  await git("#bitenler");
  await patron.locator("#biten-tablo tr", { hasText: String(y.kod) }).getByRole("button", { name: /Yağ yaz/ }).click();
  await patron.fill(".yag-giris", "44");
  await patron.keyboard.press("Enter");
  await patron.waitForTimeout(1200);
  await cek("yag-teslim", 1366);
  await patron.locator("#mesajlar").getByRole("button", { name: "Şimdi teslim et" }).click();
  await patron.waitForTimeout(1200);
  check((await metin("main")).includes("Yağ Bekleyen") && await patron.locator(".panel-hesap").count() === 1, "Şimdi teslim et doğru kişiyi açar");
  check(sayfaHatalari.length === 0, "JS/CSP hatası yok: " + sayfaHatalari.join(" / "));
  check(ag403Hatalari.length === 0, "403 yok: " + ag403Hatalari.join(" / "));
} catch (e) {
  bad += 1;
  console.log("HATA " + String(e && e.stack).slice(0, 900));
} finally {
  await tarayici.close();
  sunucu.close();
}
console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD58 kâtip testi (e2e)");
process.exit(bad ? 1 : 0);
