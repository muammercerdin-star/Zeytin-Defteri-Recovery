// YD53–56 uçtan uca: iki raporun ofis paneli düzeltmeleri gerçek tarayıcıda yeniden denenir.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { baslat } from "./sunucu.mjs";

const EKRAN_KLASOR = process.env.EKRAN_KLASOR || "/tmp/sira-ekran";
const [KW, KH] = (process.env.KANTAR_EKRAN || "800x1280").split("x").map(Number);
const ONEK = process.env.EKRAN_ONEK || "yd53";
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

  // Yeni müşteri düzeni
  await patron.setViewportSize({ width: 1366, height: 768 });
  await git("#sira");
  await patron.keyboard.press("F2");
  await patron.waitForSelector("#yeni-form .bidon-sec");
  await cek("yeni", 1366);
  const yer = await patron.evaluate(() => {
    const a = document.getElementById("y-kasa").getBoundingClientRect();
    const b = document.getElementById("y-kg").getBoundingClientRect();
    const c = document.querySelector("#yeni-form > .dugmeler").getBoundingClientRect();
    return { yan: Math.abs(a.top - b.top) < 12, gorunur: b.bottom < c.top, a: Math.round(a.top), b: Math.round(b.top), c: Math.round(c.top) };
  });
  check(yer.yan && yer.gorunur, "adet ile kilo yan yana ve görünür " + JSON.stringify(yer));
  for (const w of [1201, 1024, 500, 393]) {
    await cek("yeni", w, w < 600 ? 873 : 768);
  }
  await patron.setViewportSize({ width: 1366, height: 768 });
  const a = await yeni("Ali Bir", 20, 800, 2);
  // QR menüden geçince kapanır
  await patron.click('.panel-oge[data-oge="sira"]');
  await patron.waitForTimeout(500);
  check(!(await patron.locator("#qr-panel").isVisible()), "menüden Canlı sıraya geçince QR kapanır");
  const b = await yeni("Veli İki", 10, 400);
  const c = await yeni("Can Üç", 31, 1240);
  const e = await yeni("Ece Dört", 5, 200);

  // Canlı sıra menüsü
  await git("#sira");
  const satir = patron.locator('#tablo tr', { hasText: String(a.kod) });
  const once = await satir.locator(".baslat").boundingBox();
  await satir.locator('.baslat + button').click();
  await patron.waitForTimeout(400);
  const sonra = await patron.locator('#tablo tr', { hasText: String(a.kod) }).locator(".baslat").boundingBox();
  check(Math.abs(once.x - sonra.x) < 6, "⋯ açılınca Başlat yana kaymaz (YD58: sayfa menü sığsın diye kayabilir) " + JSON.stringify([once.x, once.y, sonra.x, sonra.y].map(Math.round)));
  await cek("sira-menu", 1366, 900);
  await cek("sira-menu", 393, 873);
  await patron.setViewportSize({ width: 1366, height: 768 });

  // Ana sayfa kartları
  await git("#ozet");
  await cek("ana", 1366);
  check((await patron.locator("#ozet-sabah").innerText()).includes("Ali Bir"), "ana sayfada sıradaki Ali");
  await patron.locator("#ozet-sabah").getByRole("button", { name: "Sıkımı başlat" }).click();
  await patron.waitForTimeout(1500);
  check((await db.prepare("SELECT durum FROM sira WHERE id=" + a.id).first()).durum === "isleniyor", "ana sayfadan sıkım başlar");
  await patron.waitForTimeout(3500);
  await patron.locator("#ozet-sabah").getByRole("button", { name: "Sıkımı bitir" }).click();
  await patron.waitForTimeout(1500);
  check((await db.prepare("SELECT durum FROM sira WHERE id=" + a.id).first()).durum === "bitti", "ana sayfadan sıkım biter");
  const bildirim = await patron.innerText("#mesajlar");
  check(bildirim.includes("Sıkım tamamlandı"), "bildirim: " + bildirim.replace(/\s+/g, " "));
  await cek("ana-bitti", 1366);
  await patron.locator("#mesajlar").getByText("Yağı yaz").click();
  await patron.waitForTimeout(1200);
  check(await patron.evaluate(() => document.activeElement?.classList.contains("yag-giris")), "Yağı yaz: imleç yağ kutusunda");
  await cek("yag", 1366);
  await patron.locator("#biten-tablo .yag-giris").first().click();
  await patron.keyboard.type("195");
  await patron.keyboard.press("Enter");
  await patron.waitForTimeout(1500);
  check((await db.prepare("SELECT yag_kg FROM sira WHERE id=" + a.id).first()).yag_kg === 195, "yağ 195 yazıldı");
  await bitir(b.id, 80);
  await bitir(c.id, 270);

  // Teslim ekranı
  await git("#teslim/" + a.id);
  await patron.waitForSelector("#teslim-et-yazdir");
  for (const w of [1366, 1200, 1093, 1024, 768, 500, 393]) {
    await cek("teslim", w, w < 600 ? 873 : 768);
    await cek("teslim-tam", w, w < 600 ? 873 : 768, true);
    const x = await binen(".panel-teslim *");
    check(!x.length, "teslim " + w + ": yazı binmez " + x.slice(0, 4).join(" | "));
    const k = await patron.evaluate(() => {
      const g = document.getElementById("teslim-kendi");
      return g.scrollWidth <= g.clientWidth + 1 && g.clientWidth > 50;
    });
    check(k, "teslim " + w + ": kendi kabına kutusu rakamı gösterir");
    check((await patron.locator("#teslim-tamami-nakit").count()) === 1, "tek Tamamı nakit " + w);
  }
  await patron.setViewportSize({ width: 1366, height: 768 });
  await patron.waitForTimeout(400);
  const nb = await patron.locator("#teslim-tamami-nakit").boundingBox();
  check(nb && nb.y + nb.height < 768, "Tamamı nakit ilk ekranda");
  const tb = await patron.locator("#teslim-et-yazdir").boundingBox();
  check(tb && tb.y + tb.height < 768, "Teslim et ilk ekranda " + Math.round(tb.y + tb.height));
  check((await patron.innerText(".panel-bidonlar")).includes("Müşteri 2 bidon getirdi"), "bidon uyarısı 2 bidonu söyler");
  await patron.click("#teslim-tamami-nakit");
  check(await patron.evaluate(() => document.activeElement?.id === "teslim-tamami-nakit"), "odak düğmede kalır");
  await cek("teslim-nakit", 1366);
  await patron.click("#teslim-et-yazdir");
  await patron.waitForFunction(() => location.hash === "#teslim");
  // Yağ ile
  await git("#teslim/" + c.id);
  await patron.waitForSelector("#teslim-et-yazdir");
  await patron.check('input[name="teslim-ucret-sekli"][value="yag"]');
  check((await patron.innerText(".panel-hesap")).includes("Teslim 243 lt"), "yağ ile: Teslim 243 lt büyük");
  await cek("teslim-yag", 1366);
  await patron.check('input[name="teslim-ucret-sekli"][value="karisik"]');
  check(/Toplam\s*—/.test(await patron.innerText(".panel-hesap")), "karışık boş: Toplam —");
  await cek("teslim-karisik", 1366);
  // Veli: 600 nakit, 1.000 veresiye
  await git("#teslim/" + b.id);
  await patron.waitForSelector("#teslim-et-yazdir");
  await patron.fill("#teslim-nakit", "600");
  await patron.fill("#teslim-veresiye", "1000");
  await cek("teslim-kismi", 1366);
  await patron.click("#teslim-et-yazdir");
  await patron.waitForFunction(() => location.hash === "#teslim");

  // Tahsilat: açık formda ikinci düğme yok, kayıt, makbuz
  await git("#cari");
  await cek("veresiye", 1366);
  await patron.locator("#main, main").getByText("Tahsilat al", { exact: true }).last().click();
  await patron.waitForSelector("#tahsilat-tutar");
  await patron.waitForTimeout(500);
  check((await patron.locator("#kart-tahsilat").count()) === 0, "form açıkken üstte Tahsilat al düğmesi yok");
  await patron.fill("#tahsilat-tutar", "400");
  await cek("tahsilat", 1366);
  await cek("tahsilat", 393, 873);
  await patron.setViewportSize({ width: 1366, height: 768 });
  await patron.waitForTimeout(300);
  const kb = await patron.locator("#tahsilat-kaydet").boundingBox();
  check(kb && kb.y + kb.height <= 768, "tahsil et ilk ekranda " + JSON.stringify(kb && Math.round(kb.y + kb.height)));
  check((await patron.innerText("#tahsilat-kaydet")) === "400 TL tahsil et", "düğme 400 TL tahsil et");
  let soru = "";
  patron.once("dialog", (d) => {
    soru = d.message();
    void d.dismiss();
  });
  await patron.locator(".tahsilat-vazgec").click();
  check(soru.includes("vazgeçilsin") && (await patron.inputValue("#tahsilat-tutar")) === "400", "Vazgeç yazılmış tutarı sormadan silmez");
  await patron.click("#tahsilat-kaydet");
  await patron.waitForFunction(() => document.getElementById("mesajlar").textContent.includes("tahsilat kaydedildi"));
  await cek("makbuz-bildirim", 1366);
  await patron.getByRole("button", { name: "Makbuz yazdır" }).click();
  const mk = (await patron.evaluate(() => window.__baskilar.at(-1) || [])).join(" | ");
  check(mk.includes("Alınan: 400 TL") && mk.includes("Kalan borç: 600 TL") && mk.includes("Veli İki"), "makbuz: " + mk);
  await patron.waitForTimeout(500);
  check((await patron.innerText("main")).includes("600 TL"), "borç 600 TL");

  // Üst şerit Tahsilat al
  await patron.locator("#ust-tahsilat-al").click();
  await patron.waitForTimeout(1000);
  const ilkSatir = await patron.locator("main .tablo-kutu:visible tbody tr").first().innerText();
  check(ilkSatir.includes("Veli İki"), "tahsilat seçiminde borçlu üstte: " + ilkSatir.replace(/\s+/g, " "));
  await cek("tahsilat-sec", 1366);

  // Kasa
  await git("#kasa");
  check(/—/.test(await kasaNakit()), "devir yokken Kasa —");
  await cek("kasa", 1366);
  await git("#ozet");
  check((await patron.innerText("main")).includes("Bugünkü nakit") && !(await patron.innerText("main")).includes("Çekmecedeki nakit"), "Ana sayfa da Bugünkü nakit der");
  await git("#kasa");
  await patron.fill("#kasa-acilis-tutar", "2500");
  await patron.click("#kasa-acilis-kaydet");
  await patron.waitForTimeout(1500);
  check((await kasaNakit()).includes("6.700"), "2.500 + 3.200 + 600 + 400 = 6.700: " + (await kasaNakit()));
  await patron.locator("#kasa-acilis-kutu").getByRole("button", { name: "Düzelt" }).click();
  await patron.fill("#kasa-acilis-tutar", "3000");
  await patron.click("#kasa-acilis-kaydet");
  await patron.waitForTimeout(1500);
  check((await kasaNakit()).includes("7.200"), "devir düzeltilince 7.200");
  await patron.fill("#kasa-masraf-tutar", "100");
  await patron.click("#kasa-masraf-kaydet");
  await patron.waitForTimeout(400);
  check((await patron.innerText("#mesajlar")).includes("masraf türünü"), "tür seçilmeden masraf yazılmaz");
  await patron.locator(".panel-hizli-masraf").getByRole("button", { name: "Elektrik" }).click();
  await patron.waitForTimeout(300);
  check((await patron.inputValue("#kasa-masraf-tutar")) === "100", "tür seçince tutar silinmez");
  await patron.click("#kasa-masraf-kaydet");
  await patron.waitForTimeout(1500);
  check((await kasaNakit()).includes("7.100"), "masraf sonrası 7.100");
  for (const w of [1366, 1024, 600, 500, 393]) {
    await cek("kasa-dolu", w, w < 700 ? 873 : 768, true);
    const x = await binen(".panel-kasa-hareketler *");
    check(!x.length, "kasa " + w + ": satırlar binmez " + x.slice(0, 3).join(" | "));
  }
  await patron.setViewportSize({ width: 1366, height: 768 });

  // Bitenler: teslimi geri al
  await git("#bitenler");
  await cek("bitenler", 1366);
  const bs = patron.locator("#biten-tablo tr, #bitenler tr").filter({ hasText: String(a.kod) }).first();
  await bs.getByRole("button", { name: /Diğer işlemler/ }).click();
  await patron.waitForTimeout(400);
  const ga = patron.getByRole("button", { name: /Teslimi geri al/ }).first();
  const gb = await ga.boundingBox();
  await ga.click();
  await patron.waitForTimeout(200);
  await cek("geri-al", 1366);
  await cek("geri-al", 393, 873);
  await patron.setViewportSize({ width: 1366, height: 768 });
  await patron.waitForTimeout(300);
  check((await patron.innerText("#bitenler")).includes("3.200 TL nakit kasadan çıkacak"), "geri alma tutarı söyler");
  const ev = await patron.getByRole("button", { name: "Evet, geri al" }).first().boundingBox();
  const orta = { x: gb.x + gb.width / 2, y: gb.y + gb.height / 2 };
  check(!(orta.x > ev.x && orta.x < ev.x + ev.width && orta.y > ev.y && orta.y < ev.y + ev.height), "Evet ilk düğmenin yerinde değil");
  await patron.waitForTimeout(1500);
  await patron.getByRole("button", { name: "Evet, geri al" }).first().click();
  await patron.waitForTimeout(2000);
  check((await patron.innerText("#mesajlar")).includes("Teslim geri alındı"), "geri alındı bildirimi");
  check(!(await db.prepare("SELECT teslim FROM sira WHERE id=" + a.id).first()).teslim, "teslim geri alındı");
  await git("#kasa");
  check((await kasaNakit()).includes("3.900"), "geri alınca kasa 7.100 − 3.200 = 3.900: " + (await kasaNakit()));

  // Gün sonu, stok, Ayarlar, Kullanıcılar, kantar
  await git("#gunsonu");
  check((await patron.innerText("#v6-gunsonu-serit")).includes("Sırada bekleyen: 1 kişi"), "gün sonu bekleyeni söyler");
  await cek("gunsonu", 1366);
  await cek("gunsonu", 393, 873);
  await git("#ambalaj");
  const amb = await patron.innerText("main");
  check(amb.includes("0 çeşit kritik") && !amb.includes("tükendi") && amb.includes("Alım girilmedi"), "stok çelişkisi yok");
  await cek("stok", 1366);
  await istek("put", "ayar", { kantar_acik: 1 });
  await git("#kantar");
  await cek("kantar", 1366);
  await cek("kantar", 393, 873);
  await patron.setViewportSize({ width: 1366, height: 768 });
  await patron.click('.panel-oge[data-oge="sira"]');
  await patron.waitForTimeout(600);
  await patron.click('.panel-oge[data-oge="kantar"]');
  await patron.waitForTimeout(1200);
  const kutular = await patron.evaluate(() => ["#kantar-plaka", "#kantar-giris-form .panel-kantar-brut-satir input", "#kantar-giris-form .panel-kantar-kaydet-satir"].map((x) => {
    const r = document.querySelector(x).getBoundingClientRect();
    return [Math.round(r.top), Math.round(r.bottom)];
  }));
  check(kutular[0][1] <= kutular[2][0] && kutular[1][1] <= kutular[2][0] && kutular[2][1] <= 768, "kantar: plaka, brüt ve kaydet birlikte görünür " + JSON.stringify(kutular));
  check(await patron.evaluate(() => /plaka/i.test(document.activeElement?.id || "")), "kantarda imleç plakada");
  await git("#kullanicilar");
  await cek("kullanicilar", 1366);
  await git("#ayarlar");
  await istek("post", "bidon", { op_id: crypto.randomUUID(), ad: "Mavi", litre: 30, fiyat_kurus: 40000, esik: 0 });
  await git("#ayarlar");
  await patron.locator(".kap-kart").scrollIntoViewIfNeeded();
  await cek("ayar-bidon", 1366);

  // Menü
  await git("#ozet");
  await cek("menu", 1366);
  const kapali = await patron.locator(".panel-grup-ac").evaluateAll((x) => x.map((y) => y.textContent + ":" + y.getAttribute("aria-expanded")));
  check(kapali.length === 3 && kapali.every((x) => x.endsWith("false")), "üç kapalı başlık " + kapali.join(" · "));
  const enAlt = await patron.evaluate(() => {
    const n = document.getElementById("panel-nav");
    return n.scrollHeight - n.clientHeight;
  });
  check(enAlt <= 2, "kapalı başlıklarla menü 768'e sığar (" + enAlt + ")");
  await patron.locator(".panel-grup-ac", { hasText: "Müşteri ve stok" }).click();
  await patron.locator('.panel-oge[data-oge="depo"]').click();
  await patron.waitForTimeout(800);
  check(await patron.evaluate(() => location.hash === "#depo"), "kapalı başlıktan depo açılır");
  await patron.reload();
  await patron.waitForTimeout(1500);
  check(await patron.locator('.panel-oge[data-oge="depo"]').isVisible(), "açık başlık hatırlanır");
  await cek("menu-acik", 1366);
  await git("#ozet");
  await patron.setViewportSize({ width: 393, height: 873 });
  await patron.waitForTimeout(300);
  await cek("ana", 393, 873);
  await patron.locator(".panel-menu-dugme").click();
  await cek("menu-telefon", 393, 873);
  await patron.goto(SITE + "/yaghane/ofis.html?gorunum=yeni&saha=1#ozet");
  await patron.waitForTimeout(1800);
  await cek("saha", 1366);
  check(!(await patron.locator("#ozet-sabah").isVisible()), "saha modunda kartlar iki kez çıkmaz");
  check(sayfaHatalari.length === 0, "JS/CSP hatası yok: " + sayfaHatalari.join(" / "));
  check(ag403Hatalari.length === 0, "403 yok: " + ag403Hatalari.join(" / "));
} catch (e) {
  bad += 1;
  console.log("HATA " + String(e && e.stack).slice(0, 900));
} finally {
  await tarayici.close();
  sunucu.close();
}
console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD53–56 ofis (e2e)");
process.exit(bad ? 1 : 0);
