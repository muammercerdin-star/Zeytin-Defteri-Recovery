import assert from "node:assert/strict";
import { deneme } from "./yd40_ortam.mjs";

await deneme(async (p, adres, listeKur, baslatma, dizin) => {
  for (const adet of [100, 500, 10]) {
    listeKur(adet);
    const t = Date.now();
    await p.goto(adres + "/yaghane/ofis.html?gorunum=yeni&n=" + adet + "#sira");
    await p.waitForSelector("#tablo tr:nth-child(" + adet + ")");
    console.log(adet, Date.now() - t, "ms");
  }
  if (await p.locator("#yogunluk").count()) {
    await p.click("#yogunluk");
    await p.fill("#ara", "1004");
    await p.press("#ara", "Escape");
    await p.fill("#ara", "1004");
    await p.click("#sira-sec button[data-filtre=Bekleyen]");
    await p.waitForSelector("#tablo tr:only-child .baslat");
    await p.click("#tablo .baslat");
    assert.match(await p.innerText("dialog"), /Önünde 4 kişi/);
    await p.keyboard.press("Escape");
    await p.click("#ara-sil");
    await p.click("#sira-sec button:first-child");
    await p.fill("#ara", "  örnek   ÜRETİCİ  ");
    await p.waitForSelector('#tablo tr:only-child[data-sira-id="1"]');
    await p.click("#ara-sil");
    assert.equal(baslatma(), 0);
    await p.click("#tuslar");
    await p.keyboard.press("Escape");
    await p.waitForSelector("dialog", {state: "detached"});
    console.log("PASS Yeni panel aramalı sıra atlama, Türkçe arama ve yardım");
  }
  for (const [width, height] of [[360,800],[390,844],[412,915],[844,390],[768,1024],[1024,768],[1366,768],[1920,1080]]) {
    await p.setViewportSize({width,height});
    for (const sayfa of ["ozet","kantar","teslim","bitenler","ureticiler","cari","rapor","sira","yeni"]) {
      await p.evaluate(h => location.hash = h, sayfa);
      if (sayfa === "yeni") {
        await p.waitForSelector("#y-ad");
      } else {
        await p.waitForSelector('html[data-sayfa="' + sayfa + '"]', {state: "attached"});
      }
      await p.waitForTimeout(180);
      const bilgi = await p.evaluate(() => ({
        sayfa: document.documentElement.dataset.sayfa,
        tasma: document.documentElement.scrollWidth - innerWidth,
        satir: [...document.querySelectorAll("#tablo tr")].filter(x => x.offsetHeight && x.getBoundingClientRect().bottom <= innerHeight).length
      }));
      if (bilgi.tasma || sayfa === "sira" || (sayfa !== "yeni" && bilgi.sayfa !== sayfa)) {
        console.log(width, sayfa, bilgi);
      }
      if (bilgi.tasma > 0 || (sayfa !== "yeni" && bilgi.sayfa !== sayfa)) {
        process.exitCode = 1;
      }
      if (width === 844 && sayfa === "sira" && await p.locator("#yogunluk").count()) {
        await p.screenshot({ path: dizin + "/844-sira.png" });
        assert.ok(bilgi.satir > 0, "Yatay telefonda ilk müşteri tam görünmeli");
      }
      if ([390,1366].includes(width) && ["sira","yeni"].includes(sayfa)) {
        if (sayfa === "yeni" && await p.isVisible("#y-ad")) {
          await p.fill("#y-ad", "Örnek Üretici");
          await p.fill("#y-kasa", "25");
          await p.fill("#y-kg", "500");
          if (await p.locator("#kayit-bilgi").count()) {
            assert.match(await p.innerText("#kayit-bilgi"), /2[.]500/);
            if (width === 1366) {
              const ad = await p.locator("#y-ad").boundingBox();
              const ozet = await p.locator("#v6-yeni-onizleme").boundingBox();
              assert.ok(ozet.x >= ad.x + ad.width);
            }
          }
        }
        await p.screenshot({ path: dizin + "/" + width + "-" + sayfa + ".png" });
      }
    }
    if (await p.isVisible("#yeni-vazgec")) {
      await p.click("#yeni-vazgec");
    }
  }
  if (await p.locator("#yogunluk").count()) {
    await p.evaluate(() => localStorage.setItem("zd_saha_modu", "1"));
    await p.goto(adres + "/yaghane/ofis.html?gorunum=yeni#ozet");
    await p.waitForSelector("#saha-ekran .panel-saha-satir-dugme");
    for (const [width,height] of [[360,800],[390,844],[412,915],[844,390],[768,1024],[1024,768],[1366,768],[1920,1080]]) {
      await p.setViewportSize({width,height});
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    }
    await p.locator("#saha-ekran .panel-saha-satir-dugme").nth(1).click();
    await p.waitForSelector("dialog");
    await p.keyboard.press("Escape");
    await p.goto(adres + "/yaghane/ofis.html?gorunum=eski");
    await p.click("#tablo tr:nth-child(3) .baslat");
    assert.match(await p.innerText("dialog"), /Önünde 2 kişi/);
    await p.keyboard.press("Escape");
    assert.equal(baslatma(), 0);
    await p.locator("#tablo .baslat").first().evaluate(b => {
      b.click();
      b.click();
    });
    await p.waitForSelector("#mesajlar .uyari");
    assert.equal(baslatma(), 1);
    assert.doesNotMatch(await p.innerText("#mesajlar"), /Sıkım başladı/);
    console.log("PASS Saha ve eski panel sıra atlama, çift tıklama ve hata");
  }
});
