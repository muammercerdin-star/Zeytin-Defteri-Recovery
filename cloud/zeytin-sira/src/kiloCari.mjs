// YD17 (M1): Cari satırı yazılmış (ödemesi alınmış ya da "Yalnız kaydet"le borcu yazılmış) sırada kilo değişirse fark
// cariye ayrı bir DÜZELTME satırı olarak yazılmalıdır. Sunucu tutarı göremez (satır tarayıcıda şifreli gelir); yalnız
// satırın varlığını ister. Bu denetim kilo değiştiren bütün uçlarda (düzeltme, tartım, parça) ortaktır.
import { gocCariVar } from "./sema.mjs";

export const CARI_DUZELTME_GEREKLI_MESAJI =
  "Bu kaydın ödemesi ya da cari kaydı yazılmış; kilo değişirse fark cariye düzeltme satırı olarak yazılmalı. " +
  "Kiloyu ofis panelindeki Düzenle ile düzelt (sayfa eskiyse önce yenile).";

/** Sıranın geri alınmamış cari satırı var mı. goc-cari.sql yoksa cari de yoktur: false. */
export async function siraCariSatiriVar(db, yaghaneId, siraId) {
  if (!(await gocCariVar(db))) {
    return false;
  }
  const r = await db
    .prepare("SELECT 1 AS x FROM cari_hareket WHERE yaghane_id = ? AND sira_id = ? AND silindi = 0 LIMIT 1")
    .bind(yaghaneId, siraId)
    .first();
  return Boolean(r);
}

/** İki kilo arasında gerçek fark var mı (yuvarlama gürültüsü sayılmaz). */
export function kiloFarkli(eski, yeni) {
  return Math.abs(Number(eski) - Number(yeni)) > 0.0001;
}
