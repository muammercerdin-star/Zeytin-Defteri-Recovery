// YD40_KOK ile aynı tarayıcı ayarlarında başka bir yerel sürümü ölçer.
import { deneme } from "./yd40_ortam.mjs";

await deneme(async (p, adres, listeKur) => {
  const cdp = await p.context().newCDPSession(p);
  let istek = 0;
  p.on("request", r => {
    if (r.url().includes("/api/")) {
      istek++;
    }
  });
  await p.addInitScript(() => {
    const olcu = { cizim: 0, ilk: 0, tur: 0 };
    window.olcu = olcu;
    const olustur = Document.prototype.createElement;
    Document.prototype.createElement = function (isim, ...args) {
      if (isim === "tr" && !olcu.bas) {
        olcu.bas = performance.now();
      }
      return olustur.call(this, isim, ...args);
    };
    document.addEventListener("DOMContentLoaded", () => {
      const tablo = document.querySelector("#tablo");
      if (!tablo) {
        return;
      }
      new MutationObserver(() => {
        if (!tablo.querySelector("tr[data-sira-id]")) {
          return;
        }
        const bas = olcu.bas;
        olcu.bas = 0;
        const son = performance.now();
        if (!olcu.ilk && bas) {
          olcu.cizim = son - bas;
          olcu.ilk = son;
        }
        olcu.tur++;
        requestAnimationFrame(() => {
          if (!olcu.hazir && tablo.querySelector("button:not(:disabled)")?.offsetHeight) {
            olcu.hazir = performance.now();
          }
        });
      }).observe(tablo, { childList: true });
    });
  });
  for (let tekrar = 1; tekrar <= 3; tekrar++) {
    for (const adet of [10, 100, 500]) {
      listeKur(adet);
      istek = 0;
      await p.goto(adres + "/yaghane/ofis.html?gorunum=yeni&n=" + adet + "#sira");
      await p.waitForFunction(n => window.olcu.hazir && document.querySelectorAll("#tablo tr[data-sira-id]").length === n, adet);
      const ilk = await p.evaluate(() => ({ ...window.olcu, yukleme: performance.getEntriesByType("navigation")[0].loadEventEnd }));
      const acilisIstegi = istek;
      const zaman = await p.evaluate(async n => {
        const tablo = document.querySelector("#tablo");
        const ara = document.querySelector("#ara");
        function olc(islem, sayi) {
          return new Promise(coz => {
            const bas = performance.now();
            const gozlem = new MutationObserver(() => {
              if (tablo.querySelectorAll("tr[data-sira-id]").length !== sayi) {
                return;
              }
              gozlem.disconnect();
              requestAnimationFrame(() => {
                tablo.getBoundingClientRect();
                coz(performance.now() - bas);
              });
            });
            gozlem.observe(tablo, { childList: true });
            islem();
          });
        }
        const yaz = metin => {
          ara.value = metin;
          ara.dispatchEvent(new Event("input", { bubbles: true }));
        };
        const arama = await olc(() => yaz("1004"), 1);
        const temizle = await olc(() => yaz(""), n);
        const sec = document.querySelector('[data-filtre="Bekleyen"]');
        const filtre = sec ? await olc(() => sec.click(), n) : null;
        const yenile = await olc(() => document.dispatchEvent(new Event("visibilitychange")), n);
        return { arama, temizle, filtre, yenile, toplamCizim: window.olcu.tur };
      }, adet);
      // Önceki çizimin kaldırılan düğümleri aynı karede bellekte kalabilir.
      await p.evaluate(() => new Promise(coz => requestAnimationFrame(() => requestAnimationFrame(coz))));
      await cdp.send("HeapProfiler.collectGarbage");
      const bellek = await cdp.send("Runtime.getHeapUsage");
      const { nodes } = await cdp.send("Memory.getDOMCounters");
      console.log(JSON.stringify({ tekrar, adet, ...ilk, ...zaman, acilisIstegi, istek, nodes, mb: bellek.usedSize / 1048576 }));
    }
  }
});
