// YD40 · otomatik yenileme, açık onay, kısayol ve hatalı kayıt yarışları.
import assert from "node:assert/strict";
import { deneme } from "./yd40_ortam.mjs";

await deneme(async (p, adres, listeKur, baslatma) => {
  listeKur(100);
  await p.goto(adres + "/yaghane/ofis.html?gorunum=yeni#sira");
  await p.waitForSelector("#tablo tr:nth-child(100)");
  const yenile = async n => {
    listeKur(n);
    await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await p.waitForFunction(adet => document.querySelectorAll("#tablo tr[data-sira-id]").length === adet, n);
  };
  const konum = () => p.evaluate(() => document.querySelector("#tablo").closest(".tablo-kutu").scrollTop);
  await p.evaluate(() => {
    document.querySelector("#tablo").closest(".tablo-kutu").scrollTop = 500;
  });
  const once = await konum();
  assert.ok(once > 0);
  await yenile(99);
  assert.equal(await konum(), once);
  console.log("PASS Kaydırma konumu yenilemede korundu");

  await p.click('#tablo tr[data-sira-id="12"] .baslat');
  await p.waitForSelector("dialog");
  await yenile(10);
  await p.click("dialog button.ana");
  await p.waitForSelector("#mesajlar .uyari");
  assert.match(await p.innerText("#mesajlar"), /Sıra değişti/);
  assert.equal(baslatma(), 0);
  console.log("PASS Onay açıkken başka cihazın kaldırdığı müşteri başlatılmadı");

  await p.evaluate(async () => {
    const saat = await import("/yaghane/js/tazelik.js");
    saat.okumaBasarili(Date.now() - 31000);
    saat.hatDugmeleriniGuncelle();
  });
  assert.equal(await p.locator("#tablo .baslat:enabled").count(), 0);
  await yenile(11);
  assert.equal(await p.locator("#tablo .baslat:enabled").count(), 11);
  await p.click('#tablo tr[data-sira-id="4"] .baslat');
  await p.waitForSelector("dialog");
  await p.evaluate(async () => {
    const saat = await import("/yaghane/js/tazelik.js");
    saat.okumaBasarili(Date.now() - 31000);
  });
  const istek = p.waitForRequest(r => r.url().endsWith("/4/baslat"));
  await p.click("dialog button.ana");
  assert.equal((await istek).postDataJSON().onunde, 3);
  await p.waitForFunction(() => document.querySelector("#mesajlar").textContent.includes("Deneme çakışması"));
  assert.equal(baslatma(), 1);
  console.log("PASS Bayat liste kilitlenir, onay sırasında bayatlarsa yeniden okunur");

  for (const [tus, sayfa] of [[4,"kantar"],[6,"teslim"],[7,"ureticiler"],[8,"cari"],[3,"sira"]]) {
    await p.evaluate(() => document.activeElement.blur());
    await p.keyboard.press("Alt+Shift+Digit" + tus);
    await p.waitForFunction(ad => document.documentElement.dataset.sayfa === ad, sayfa);
    if (sayfa === "ureticiler") {
      await p.waitForSelector("#ureticiler-ara:focus");
    }
  }
  console.log("PASS Beş gezinme kısayolu");
  await p.focus("#ara");
  await p.keyboard.press("F2");
  await p.waitForSelector("#y-ad", { state: "visible" });
  console.log("PASS F2 arama kutusundayken de Yeni müşteri açar");
  await p.fill("#y-ad", "Örnek Üretici");
  await p.fill("#y-kasa", "25");
  await p.fill("#y-kg", "500");
  await p.keyboard.press("Alt+Shift+Digit4");
  await yenile(12);
  assert.equal(await p.inputValue("#y-ad"), "Örnek Üretici");
  assert.equal(await p.inputValue("#y-kg"), "500");
  p.once("dialog", dialog => dialog.dismiss());
  await p.keyboard.press("Escape");
  assert.ok(await p.isVisible("#y-ad"));
  let kayit = 0;
  await p.route("**/api/yaghane/sira", async r => {
    kayit++;
    await new Promise(coz => setTimeout(coz, 400));
    await r.fulfill({ status: 500, json: { mesaj: "Kayıt tamamlanamadı." } });
  });
  const gonder = () => p.locator("#yeni-form button[type=submit]").evaluate(b => {
    b.click();
    b.click();
  });
  await p.fill("#y-kg", "-1");
  await gonder();
  await p.waitForSelector("#y-hata:not(.gizli)");
  assert.equal(kayit, 0);
  await p.fill("#y-kg", "500");
  await gonder();
  await p.waitForFunction(() => document.querySelector("#y-hata").textContent.includes("Kayıt tamamlanamadı"));
  assert.equal(kayit, 1);
  assert.equal(await p.inputValue("#y-kg"), "500");
  assert.equal(await p.inputValue("#y-ad"), "Örnek Üretici");
  console.log("PASS Yazarken kısayol, Esc, otomatik yenileme, negatif kg, çift kayıt ve 500 yanıtı");
});
