// Gerçek yerel Worker ve bellek içi SQLite ile hareketlerin sonucunu doğrular.
import assert from "node:assert/strict";
import { deneme } from "./yd40_ortam.mjs";

await deneme(async (p, adres) => {
  await p.unrouteAll();
  const api = p.context().request;
  const yol = adres + "/api/yaghane/sira";
  const gun = async () => {
    const r = await api.get(adres + "/api/yaghane/gun");
    return (await r.json()).sira;
  };
  const kimlikler = async () => (await gun()).map(s => s.id);
  for (let i = 0; i < 3; i++) {
    const r = await api.post(yol, {
      data: { op_id: "op-yd40-kayit-" + i, kg: 500, kasa: 25 },
      headers: { Origin: adres }
    });
    assert.equal(r.status(), 201);
  }
  const [a, b, c] = await kimlikler();
  await p.goto(adres + "/yaghane/ofis.html?gorunum=yeni#sira");
  const satir = id => p.locator('#tablo tr[data-sira-id="' + id + '"]');
  const geri = p.locator("#mesajlar button", { hasText: "Geri al" });
  await satir(b).locator("button[aria-expanded]").click();
  await satir(b).locator("summary").click();
  await satir(b).getByText("Yukarı taşı", { exact: false }).click();
  await geri.waitFor();
  assert.deepEqual(await kimlikler(), [b, a, c]);
  await geri.click();
  await p.waitForFunction(id => Number(document.querySelector("#tablo tr").dataset.siraId) === id, a);
  assert.deepEqual(await kimlikler(), [a, b, c]);
  console.log("PASS 2/2 Taşı ve geri al");

  await satir(a).locator("button.baslat").click();
  await satir(a).locator("button.bitir").click();
  await geri.waitFor();
  assert.equal((await gun()).find(s => s.id === a).durum, "bitti");
  await geri.click();
  await satir(a).locator("button.bitir").waitFor();
  assert.equal((await gun()).find(s => s.id === a).durum, "isleniyor");
  console.log("PASS 2/2 Başlat, sıkımı bitir ve hızlı geri al");

  await satir(a).locator("button.bitir").click();
  await geri.waitFor();
  const yag = await api.post(yol + "/" + a + "/yag", {
    headers: { Origin: adres },
    data: { op_id: "op-yd40-baska-yag", yag_kg: 96 }
  });
  assert.equal(yag.status(), 200);
  await geri.click();
  await p.waitForSelector("#mesajlar .uyari");
  const son = (await gun()).find(s => s.id === a);
  assert.equal(son.durum, "bitti");
  assert.equal(son.yag_kg, 96);
  console.log("PASS 3/3 İkinci personelin yağı korunur");

  // Yağı da yazılmış yanlış bitiş: ofis yağın silineceğini görüp ikinci basışta geri alır.
  await p.evaluate(() => location.hash = "#bitenler");
  const biten = p.locator('#biten-tablo tr[data-sira-id="' + a + '"]');
  await biten.getByText("Diğer işlemler").click();
  await biten.locator("button.geri-al").click();
  assert.match(await biten.locator("button.geri-al").innerText(), /yağ da silinir/);
  await p.waitForTimeout(900);
  await biten.locator("button.geri-al").click();
  await biten.waitFor({ state: "detached" });
  const donen = (await gun()).find(s => s.id === a);
  assert.deepEqual([donen.durum, donen.yag_kg], ["isleniyor", null]);
  console.log("PASS 2/2 Yağı yazılmış yanlış bitiş onayla geri alınır");
});
