// YD17 web testleri (pilot öncesi düzeltmeler). Saf hesaplar gerçek modüllerden, ekran bağlantıları kaynak denetimiyle.
// M1: kilo düzeltmesi (sebep, cari farkı, onay metni, üretici kartı, iz kaydı metni, düzenleme formu).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const js = join(root, "web/sira/yaghane/js");
const CR = await import(join(js, "cari.js"));
const IH = await import(join(js, "izHesap.js"));
const A = await import(join(js, "anahtar.js"));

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
const kaynak = (ad) => readFileSync(join(js, ad), "utf8");

// ================================================================ M1) kilo düzeltmesi
{
  // Sebep: hazır seçenekler ve "Diğer"de zorunlu kısa metin.
  esit(CR.SEBEP_SECENEKLERI.map((x) => x[1]), ["Yazım hatası", "Yeniden tartıldı", "Diğer"], "M1: sebep seçenekleri iş emrindeki gibi");
  check(Boolean(CR.sebepNesnesi(5, "", "").hata), "M1: sebep seçilmeden kilo düzeltmesi olmaz");
  check(Boolean(CR.sebepNesnesi(5, "diger", " ").hata), "M1: Diğer'de açıklama zorunlu");
  esit(CR.sebepNesnesi(5, "yazim", "yok sayılır"), { nesne: { sira_id: 5, kod: "yazim" }, yazi: "Yazım hatası" }, "M1: hazır seçenekte metin gönderilmez");
  esit(CR.sebepNesnesi(5, "diger", "  çuval   eksik "), { nesne: { sira_id: 5, kod: "diger", not: "çuval eksik" }, yazi: "Diğer: çuval eksik" }, "M1: Diğer metni temizlenir");

  // Fark hesabı: ödemeli 600 kg × 4 TL.
  const hs = [
    { id: 1, tur: "SIKIM", tutar_kurus: 240000, yon: "B", zaman: 1, kg: 600 },
    { id: 2, tur: "TENEKE", tutar_kurus: 50000, yon: "B", zaman: 2 },
    { id: 3, tur: "TAHSILAT", tutar_kurus: 290000, yon: "A", zaman: 3 },
  ];
  const art = CR.kiloDuzeltmeHesabi(hs, 600, 660);
  esit([art.eskiKurus, art.yeniKurus, art.farkKurus, art.yon], [240000, 264000, 24000, "B"], "M1: 600 → 660 +240 TL (teneke kiloya bağlı değil)");
  esit(CR.kiloDuzeltmeOnayMetni(art), "Ücret 2.400 → 2.640 TL. +240 TL müşterinin carisine borç yazılacak.", "M1: artış onay metni");
  const az = CR.kiloDuzeltmeHesabi(hs, 600, 540);
  esit(CR.kiloDuzeltmeOnayMetni(az), "Ücret 2.400 → 2.160 TL. −240 TL müşterinin carisine alacak yazılacak.", "M1: azalış onay metni");
  const yagla = CR.kiloDuzeltmeHesabi([{ id: 1, tur: "SIKIM", tutar_kurus: 0, yon: "B", zaman: 1, ucret_sekli: "yag" }], 600, 660);
  esit(yagla.farkKurus, 0, "M1: yağla ödenmiş sıkımda TL farkı 0");
  check(/ücret değişmiyor/.test(CR.kiloDuzeltmeOnayMetni(yagla)), "M1: ücret değişmiyorsa onay bunu söyler");
  check(Boolean(CR.kiloDuzeltmeHesabi([{ id: 1, cozulemedi: true, zaman: 1 }], 600, 660).hata), "M1: okunamayan cari satırında hesap yapılmaz");
  // Ters kayıtla düzeltilmiş (geri çevrilmiş) sıkım hesaba girmez.
  const ters = [
    { id: 1, tur: "SIKIM", tutar_kurus: 240000, yon: "B", zaman: 1 },
    { id: 2, tur: "DUZELTME", tutar_kurus: 240000, yon: "A", zaman: 2, ters_id: 1 },
  ];
  esit(CR.kiloDuzeltmeHesabi(ters, 600, 660).farkKurus, 0, "M1: ters kayıtla kapatılmış sıkım ölçeklenmez");

  // Düzeltme satırı içeriği ve kartlara etkisi.
  const satir = CR.kiloDuzeltmeKaydi({ siraNo: 7, eskiKg: 600, yeniKg: 660, farkKurus: 24000, sebep: "Yeniden tartıldı" });
  esit(
    [satir.tur, satir.tutar_kurus, satir.yon, satir.kilo_duzeltme, satir.kg_fark, satir.aciklama],
    ["DUZELTME", 24000, "B", true, 60, "Kilo düzeltmesi · Sıra 7 · 600 → 660 kg"],
    "M1: düzeltme satırı"
  );
  const sonra = [...hs, { id: 4, zaman: 4, ...satir }];
  esit(CR.bakiyeCumlesi(CR.bakiye(sonra).kurus), "240 TL borçlu", "M1: bakiye 240 TL borçlu");
  esit(CR.ureticiOzeti([{ id: 1, tur: "SIKIM", tutar_kurus: 240000, yon: "B", zaman: Date.now(), kg: 600 }, { id: 4, zaman: Date.now(), ...satir }], Date.now()).kg, 660, "M1: üretici kartında kilo 660");
  esit(CR.islemMetni({ id: 4, ...satir }), "Kilo düzeltmesi · Sıra 7 · 600 → 660 kg (sebep: Yeniden tartıldı)", "M1: ekstrede sebep görünür");
  esit(CR.ekstreSuz(CR.ekstre(sonra), "duzeltmeler").map((x) => x.h.id), [4], "M1: Düzeltmeler süzgecinde kilo düzeltmesi var");
  // İkinci düzeltme öncekinin üstüne hesaplanır.
  esit(CR.kiloDuzeltmeHesabi(sonra, 660, 600).farkKurus, -24000, "M1: 660 → 600 geri dönüş −240 TL");

  // Şifreli sebep: anahtar + AAD "olay" / "sebep:<sira_id>"; başka sıranın kimliğiyle çözülmez.
  const sir = A.yeniSir();
  const veri = await A.veriAnahtari(sir, "deneme");
  const sif = await A.kayitSifrele(veri, "deneme", "olay", "sebep:5", { sira_id: 5, kod: "yazim" });
  check(/^1\.[A-Za-z0-9_-]{38,598}$/.test(sif), "M1: şifreli sebep sunucu desenine uyar");
  esit(CR.sebepYazisi(await A.kayitCoz(veri, "deneme", "olay", "sebep:5", sif)), "Yazım hatası", "M1: sebep çözülür");
  esit(await A.kayitCoz(veri, "deneme", "olay", "sebep:6", sif), null, "M1: başka sıranın kimliğiyle çözülmez");

  // İz kaydı metni.
  const izMetin = IH.izAyrintiMetni({ kod: "KAYIT_DUZELTILDI", islem: "kilo", eski: 600, yeni: 660, sebep_yazi: "Yeniden tartıldı" });
  check(/600 → 660/.test(izMetin) && /sebep: Yeniden tartıldı/.test(izMetin), "M1: iz kaydında eski/yeni ve sebep: " + izMetin);

  // Düzenleme formu bağlantıları (ofis.js; eski ve yeni görünüm aynı formu kullanır).
  const ofis = kaynak("ofis.js");
  check(/etiketli\("Brüt", brutGiris\)/.test(ofis) && /etiketli\("Dara", daraGiris\)/.test(ofis), "M1: tartılmış satırda brüt ve dara alanları");
  check(/Net " \+ kg\(/.test(ofis), "M1: net = brüt − dara canlı gösterilir");
  check(/etiketli\("Düzeltme sebebi", sec\)/.test(ofis), "M1: sebep alanı formda");
  check(/"Kaydediliyor…"/.test(ofis) && /kaydediliyor\(true\);\s*\n\s*let gonderildi/.test(ofis), "M1: Kaydet'e basınca önce 'Kaydediliyor…'");
  check(/kayitSifrele\(durum\.veriAnahtar, v\.yaghane\.kisa_ad, "olay", "sebep:" \+ s\.id/.test(ofis), "M1: sebep tarayıcıda şifrelenir");
  check(/g\.govde\.cari_duzeltme = satir\.cari/.test(ofis), "M1: ödemeli kayıtta düzeltme satırı aynı isteğe eklenir");
  check(/durum\.kiloOnay\.imza !== imza/.test(ofis) && /Evet, kaydet/.test(ofis), "M1: önce onay, sonra yazım");
  check(!/sebep_sifreli: sb\.yazi|sebep: sb\.yazi,\s*\n\s*op_id/.test(ofis), "M1: düz sebep gövdeye konmaz");
  const kasa = kaynak("kasa.js");
  check(/export async function kiloDuzeltmeCarisi/.test(kasa) && /export async function kiloDuzeltmeSatiri/.test(kasa), "M1: kasa.js düzeltme yardımcıları");
  check(/kayitSifrele\(anahtar, kisaAd\(\), "cari_hareket", g\.opId, nesne\)/.test(kasa), "M1: düzeltme satırı şifreli");
  check(/sebepleriCoz\(iz\.kayitlar\)/.test(kaynak("izPanel.js")), "M1: iz kaydı sebebi çözer");
}

// ================================================================ M2) bayat liste, hat düğmesi kilidi, duraklama
{
  const TZ = await import(join(js, "tazelik.js"));
  const SH = await import(join(js, "sahaHesap.js"));
  const O = await import(join(js, "ortak.js"));
  const Z = await import(join(js, "ozet.js"));
  const DK = 60 * 1000;
  const t = Date.parse("2026-12-19T18:47:00Z"); // 21:47 Türkiye

  // Bayatlık son BAŞARILI okumaya bağlı (navigator.onLine'a değil).
  esit(TZ.BAYAT_ESIK_MS, 30000, "M2: bayat eşiği 30 sn");
  esit(TZ.listeBayatMi(0, t), false, "M2: hiç okuma yokken (sayfa açılıyor) bayat sayılmaz");
  esit(TZ.listeBayatMi(t, t + 30000), false, "M2: 30 sn tam: henüz bayat değil");
  esit(TZ.listeBayatMi(t, t + 30001), true, "M2: 30 sn'den eski okuma bayat");
  esit(TZ.bayatMetni(t), "Bağlantı yok · son güncelleme 21:47", "M2: bayat metni Türkiye saatiyle");
  esit(TZ.hatDugmeDurumu({ sonOkuma: t, simdi: t + 1000, kilitBitis: 0 }), { pasif: false, neden: "", bayat: false }, "M2: taze liste, kilit yok: düğmeler açık");
  esit(TZ.hatDugmeDurumu({ sonOkuma: t, simdi: t + 1000, kilitBitis: t + 1500 }).neden, TZ.KILIT_NEDEN, "M2: Başlat/Bitti sonrası kısa kilit");
  const bayatDurum = TZ.hatDugmeDurumu({ sonOkuma: t, simdi: t + 60000, kilitBitis: t + 70000 });
  esit([bayatDurum.pasif, bayatDurum.bayat, bayatDurum.neden], [true, true, TZ.BAYAT_NEDEN], "M2: bayatlık kilitten önce gelir, neden yazılı");

  // Modül durumu ve düğme işaretleme (sahte DOM).
  TZ.tazelikSifirla();
  const sahte = () => {
    const at = {};
    return { dataset: {}, disabled: false, title: "", setAttribute(k, v) { at[k] = v; }, removeAttribute(k) { delete at[k]; if (k === "title") this.title = ""; }, at };
  };
  const b1 = TZ.hatDugmesi(sahte());
  esit([b1.dataset.hatDugme, b1.disabled], ["1", false], "M2: yeni hat düğmesi işaretlenir, okuma yokken açık");
  TZ.okumaBasarili(Date.now() - 60000);
  check(/^Bağlantı yok · son güncelleme \d\d:\d\d$/.test(TZ.bayatsaMetin() || ""), "M2: 60 sn önceki okuma: bayat metni döner");
  const b2 = sahte();
  const b3 = sahte();
  b3.dataset.gonderiliyor = "1";
  b3.disabled = true;
  const kok = { querySelectorAll: () => [b1, b2, b3] };
  TZ.hatDugmeleriniGuncelle(kok);
  esit([b1.disabled, b1.title, b1.at["aria-disabled"], b2.disabled], [true, TZ.BAYAT_NEDEN, "true", true], "M2: bayat listede Başlat/Bitti pasif ve nedeni title'da");
  TZ.okumaBasarili(Date.now());
  TZ.hatDugmeleriniGuncelle(kok);
  esit([b1.disabled, b1.title, "aria-disabled" in b1.at], [false, "", false], "M2: okuma gelince düğmeler kendiliğinden açılır");
  esit(b3.disabled, true, "M2: gönderilmekte olan düğmeye dokunulmaz");
  TZ.hatKilitle(Date.now());
  TZ.hatDugmeleriniGuncelle(kok);
  esit([b1.disabled, b1.title], [true, TZ.KILIT_NEDEN], "M2: Başlat/Bitti sonrası çift dokunuş kilidi");
  TZ.tazelikSifirla();

  // Saha rozeti "Çevrimiçi" demez.
  const rz = SH.baglantiRozeti(true, 0, false, "Bağlantı yok · son güncelleme 21:47");
  esit([rz.durum, rz.metin], ["kapali", "● Bağlantı yok · son güncelleme 21:47"], "M2: bayat listede rozet bağlantı yok der");
  esit(SH.baglantiRozeti(true, 0, false).metin, "● Çevrimiçi", "M2: taze listede rozet bugünkü gibi");
  esit(SH.baglantiRozeti(true, 2, false, "Bağlantı yok · son güncelleme 21:47").tekrarGonder, true, "M2: bayat + bekleyen kayıt: Tekrar gönder görünür");

  // Duraklama: gerçek başlama değişmez, geçen süreden durak_ms düşülür.
  const isl = { durum: "isleniyor", kg: 1200, baslama: t, durak_ms: 0 };
  esit(O.takiliDakika({ ...isl }, 1200, t + 120 * DK), 120, "M2: duraklamasız 120 dk takılı");
  esit(O.takiliDakika({ ...isl, durak_ms: 60 * DK }, 1200, t + 120 * DK), 0, "M2: 60 dk duraklama düşülünce takılı değil");
  esit(Z.ilerlemeYuzdesi({ ...isl, durak_ms: 30 * DK }, 1200, t + 60 * DK), 50, "M2: ilerleme yüzdesi duraklamayı saymaz");

  // /gun okuması zaman aşımıyla kesilir (takılı istek yenileme döngüsünü durdurmaz).
  const eskiFetch = globalThis.fetch;
  globalThis.fetch = (_yol, init) =>
    new Promise((_, red) => {
      if (init && init.signal) {
        init.signal.addEventListener("abort", () => red(new Error("abort")));
      }
    });
  let kesildi = false;
  try {
    await Promise.race([
      O.api("/api/yaghane/gun", "GET", undefined, { zamanAsimiMs: 30 }),
      new Promise((_, red) => setTimeout(() => red(new Error("kesilmedi")), 1000)),
    ]);
  } catch (e) {
    kesildi = String(e && e.message) === "abort";
  }
  globalThis.fetch = eskiFetch;
  check(kesildi, "M2: api zamanAsimiMs ile takılan istek kesilir");

  // Ekran bağlantıları (kaynak denetimi).
  const ofis = kaynak("ofis.js");
  check(/api\("\/api\/yaghane\/gun", "GET", undefined, \{ zamanAsimiMs: GUN_ZAMAN_ASIMI_MS \}\)/.test(ofis), "M2: /gun okuması zaman aşımlı");
  check(/okumaBasarili\(\);\s*\n\s*tazelikDenetle\(\);/.test(ofis), "M2: başarılı okumada tazelik güncellenir");
  check(/\} finally \{\s*\n\s*yenilemePlanla\(\);/.test(ofis), "M2: yenileme döngüsü hata olsa da sürer");
  check(/setInterval\(tazelikDenetle, TAZELIK_DENETIM_MS\)/.test(ofis), "M2: tazelik okuma olmasa da düzenli denetlenir");
  check(/hatBos \? \{ hat_bos: true \} : \{\}/.test(ofis), "M2: panel hattı boş görüyorsa hat_bos gönderir");
  check(/delete kuyrukGovde\.hat_bos/.test(ofis), "M2: çevrimdışı kuyruğa hat_bos girmez");
  check(/"HAT_DOLU"/.test(ofis) && /Hatta işlenen var, liste yenilendi\./.test(ofis), "M2: 409 HAT_DOLU mesajı");
  check(/hatDugmesi\(dugme\(durum\.veri\.goz \? "Havuza al" : "Başlat", "ana kucuk"/.test(ofis) && /hatDugmesi\(dugme\("Sıkımı bitir", "ana kucuk"/.test(ofis), "M2: canlı sıradaki Başlat/Bitti kilitli düğme");
  check(/hatDugmesi\(dugme\("Sıkımı bitir · yağı yaz"/.test(kaynak("gosterge.js")), "M2: gösterge panelindeki Bitti kilitli düğme");
  const saha = kaynak("saha.js");
  check(/s\.ofis\.baslatYap\(/.test(saha), "M2: saha Başlat ofis baslatYap'ı kullanır (hat_bos)");
  check(/dugmeEl\.dataset\.gonderiliyor = "1"/.test(saha) && /delete dugmeEl\.dataset\.gonderiliyor/.test(saha), "M2: saha gönderimi sürerken düğme açılmaz");
  check(/baglantiRozeti\(s\.cevrimici, kuyrukSayisi\(\), s\.basarisiz, bayatsaMetin\(\)\)/.test(saha), "M2: saha rozeti son okumaya bağlı");
  const html = readFileSync(join(root, "web/sira/yaghane/ofis.html"), "utf8");
  check(!/baglanti-bant/.test(html) && /function basla\(\) \{\s*\n\s*baglantiBandiKur\(\);/.test(ofis), "M2: bağlantı bandı JS'te kurulur (eski görünüm gövdesi aynı)");
  check(/\$\("baglanti-bant"\)/.test(kaynak("panel.js")) && /p\.uyarilar\.filter\(Boolean\)/.test(kaynak("panel.js")), "M2: yeni panel bandı uyarılara taşır");
  check(/"\/yaghane\/js\/tazelik\.js"/.test(readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8")), "M2: tazelik.js service worker listesinde");
  // Duraklat onayı: başarıda düğme yeri boşalır (bant çizilir), "Vazgeç" var, hatada onay kapanır.
  const ortak = kaynak("ortak.js");
  // YD17.1 (K7): onay işareti kalkar ama düğme "Duraklatılıyor…" göstererek yenile() bitene dek ekranda kalır.
  check(/delete hedef\.dataset\.emin;\s*\n\s*\}\s*\n\s*await yenile\(\);/.test(ortak), "M2+K7: duraklatma başarılıysa onay işareti kalkar ve durum yeniden okunur");
  check(/dugme\("Vazgeç", "kucuk"/.test(ortak), "M2: duraklatma onayında Vazgeç");
}

// ================================================================ M3) fişsiz teslim ve ödeme rozetleri
{
  const R = (teslim, hs) => CR.odemeRozetleri(teslim, hs);
  const sikim = { id: 1, tur: "SIKIM", tutar_kurus: 240000, yon: "B", zaman: 1 };
  const tahsil = { id: 2, tur: "TAHSILAT", tutar_kurus: 240000, yon: "A", zaman: 2, sekil: "nakit" };
  const kismi = { id: 3, tur: "TAHSILAT", tutar_kurus: 100000, yon: "A", zaman: 2, sekil: "nakit" };
  // Onaylı eşleme (beş durum).
  esit(R(false, []), ["Ödenmedi"], "M3: teslim yok + cari satırı yok → Ödenmedi");
  esit(R(false, [sikim, tahsil]), ["Ödendi · yağ bekliyor"], "M3: teslim yok + tahsilat yazılmış, borç yok → Ödendi · yağ bekliyor");
  esit(R(false, [sikim, kismi]), ["Veresiye"], "M3: teslim yok + borç kalmış → Veresiye");
  esit(R(true, [sikim, tahsil]), ["Teslim edildi"], "M3: teslim var + borç yok → Teslim edildi");
  esit(R(true, [sikim, kismi]), ["Teslim edildi", "Veresiye"], "M3: teslim var + borçlu → Teslim edildi · Veresiye");
  // Bilinmiyor: kasa kapalı / anahtar yok / cari yüklenmedi (null) ya da çözülemeyen satır.
  esit(R(true, []), ["Teslim edildi", "Parası yazılmadı"], "YD36: teslim var + hiç satır yok → parası yazılmadı");
  esit(R(true, null), ["Teslim edildi"], "M3: kasa kapalı ya da anahtar yok: yalnız Teslim edildi");
  esit(R(false, null), [], "M3: bilinmiyor + teslim yok: bugünkü Bitti");
  esit(R(false, [sikim, { id: 4, cozulemedi: true, zaman: 3 }]), [], "M3: çözülemeyen satırda tahmin yürütülmez");
  // Geri alınmış (silindi) tahsilat sayılmaz; ters kayıtla kapanmış sıkım borç bırakmaz.
  esit(R(false, [sikim, { ...tahsil, silindi: 1 }]), ["Veresiye"], "M3: geri alınmış tahsilat ödeme sayılmaz");
  esit(R(false, [sikim, { id: 5, tur: "DUZELTME", tutar_kurus: 240000, yon: "A", zaman: 3, ters_id: 1 }]), ["Ödendi · yağ bekliyor"], "M3: ters kayıtla kapanan sıkım borç bırakmaz");
  esit(R(false, [{ id: 6, tur: "SIKIM", tutar_kurus: 0, yon: "B", zaman: 1, ucret_sekli: "yag" }]), ["Ödendi · yağ bekliyor"], "M3: yağla ödenmiş sıkım: ödendi");

  // Fişsiz teslim: iki teslim ekranında da var; aynı istek, fiş penceresi açılmaz.
  const kasa = kaynak("kasa.js");
  const govdeAl = (ad) => {
    const bas = kasa.indexOf("async function " + ad + "(");
    const son = kasa.indexOf("\n}\n", bas);
    return kasa.slice(bas, son);
  };
  check(/dugme\("Fişsiz teslim et", "panel-hesap-ikincil", \(\) => teslimGonder\(false, true\)\)/.test(kasa), "M3: yeni teslim ekranında Fişsiz teslim et");
  check(/dugme\("Fişsiz teslim et", "panel-hesap-ikincil", \(\) => kayitliTeslim\(s, teslimYag, true\)\)/.test(kasa), "M3: kayıtlı (ödemesi alınmış) teslim ekranında Fişsiz teslim et");
  check((kasa.match(/fissiz\.id = "teslim-fissiz";/g) || []).length === 2, "M3: iki ekranda da #teslim-fissiz");
  for (const ad of ["teslimGonder", "kayitliTeslim"]) {
    const g = govdeAl(ad);
    const cagrilar = g.split("\n").map((x, i, a) => [x, a[i - 1] || ""]).filter(([x]) => /\bfisBas\(/.test(x));
    check(cagrilar.length >= 2 && cagrilar.every(([, once]) => /if \(!fissiz\) \{\s*$/.test(once)), "M3: " + ad + " içindeki her fisBas fişsizde atlanır (" + cagrilar.length + ")");
    check(!/fissiz/.test(g.replace(/if \(!fissiz\)|fissiz \? FISSIZ_NOT : ""|fissiz = false/g, "").replace(/async function \w+\([^)]*\)/, "")), "M3: " + ad + " gövdesine/isteğe fissiz alanı girmez");
  }
  // YD17.3 (H5): Fişsiz teslimde uzun FISSIZ_NOT kaldırıldı; bildirim tek satır (Sıra N teslim edildi · Geri al), fiş sonra Bitenler'den basılır.
  check(kasa.includes('export function teslimBildirimMetni(siraNo)') && kasa.includes('mesaj(teslimBildirimMetni(s.sira_no), "bilgilendirme", { href: "#bitenler", etiket: "· Geri al" })'), "M3: teslim (fişsiz dahil) tek satır bildirim ve Bitenler bağlantısı verir");
  // Sıkım fişi düğmesi teslimden sonra da durur (yağ yazılmışsa).
  check(/if \(s\.yag_kg\) \{\s*\n\s*kutu\.append\(dugme\("Fiş yazdır"/.test(kaynak("ofis.js")), "M3: Sıkım fişi teslimli satırda da var");
  // Rozet bağlantısı: tarayıcıda, cari yüklenince liste yeniden çizilir; sunucuya yeni alan gitmez.
  const ofis = kaynak("ofis.js");
  check(/siraOdemeRozetleri\(s\)/.test(ofis) && /td\.append\(\.\.\.durumEtiketleri\(s\)\)/.test(ofis), "M3: durum hücresi ödeme rozetlerini yazar");
  // YD19.5 (4): aynı geri çağırma "Ödeme bekliyor" listesini de yeniden çizer.
  check(/listeCiz: \(\) => \{\s*ciz\(false, true\);/.test(ofis) && /k\.yardim\.listeCiz\(\)/.test(kasa), "M3: cari yüklenince liste yeniden çizilir");
  check(ofis.includes('el("span", "durum teslim", "Teslim edildi")') && /"durum bitti" \+/.test(ofis), "M3: teslim sayfası ve v6 süzgeç sınıfları korunur");
}

// ================================================================ M4) borçlu bakiye kutusu okunur
{
  const yag = join(root, "web/sira/yaghane");
  const v6 = readFileSync(join(yag, "v6.css"), "utf8");
  const panelCss = readFileSync(join(yag, "panel.css"), "utf8");
  // Basit özgüllük: (kimlik, sınıf+öznitelik, öğe) — seçicilerde yalnız html, .sınıf ve #kimlik kullanılıyor.
  const ozgulluk = (sec) => [(sec.match(/#[\w-]+/g) || []).length, (sec.match(/\.[\w-]+|\[[^\]]+\]/g) || []).length, (sec.match(/(^|\s)[a-z]+(?=[.#\s[]|$)/g) || []).length];
  const buyukEsit = (a, b) => a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] >= b[2];
  const ezenSec = "html.yeni-panel.v6 .panel-ozet-kart";
  const borcluSec = "html.yeni-panel.v6 .panel-kart-borclu";
  const ezenYer = v6.indexOf(ezenSec + " {");
  const borcluYer = v6.indexOf(borcluSec + " {");
  check(ezenYer >= 0 && borcluYer > ezenYer, "M4: v6'da borçlu kuralı beyaz kart kuralından sonra");
  check(buyukEsit(ozgulluk(borcluSec), ozgulluk(ezenSec)), "M4: borçlu kuralı en az aynı özgüllükte: " + ozgulluk(borcluSec) + " / " + ozgulluk(ezenSec));
  const kural = v6.slice(borcluYer, v6.indexOf("}", borcluYer));
  const zemin = (kural.match(/background:\s*(#[0-9A-Fa-f]{6})/) || [])[1];
  // Yazı rengi: panel.css'teki borçlu kartın yazı kuralı; v6 bunu ezmez.
  const yaziKurali = panelCss.match(/html\.yeni-panel \.panel-kart-borclu \.panel-ozet-deger[^{]*\{\s*color:\s*(#[0-9A-Fa-f]{6})/);
  const yazi = yaziKurali ? yaziKurali[1] : null;
  check(!/panel-ozet-deger[^{]*\{[^}]*color/.test(v6) && !/panel-ozet-kart-ad[^{]*\{[^}]*color/.test(v6), "M4: v6 kart yazı rengini ezmiyor");
  const lum = (hex) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const oran = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const k = zemin && yazi ? oran(zemin, yazi) : 0;
  console.log("M4 kontrast: yazı " + yazi + " / zemin " + zemin + " = " + k.toFixed(2) + ":1 (en az 4,5:1)");
  check(k >= 4.5, "M4: borçlu kutusu kontrastı ≥ 4,5:1 (" + k.toFixed(2) + ")");
  // Önceki (hatalı) durumun ölçüsü: beyaz yazı / v6 beyaz kart.
  esit(Number(oran("#FFFFFF", "#FFFFFF").toFixed(2)), 1, "M4: düzeltme öncesi beyaz üstüne beyaz 1:1 idi");
  // M3 rozet renkleri de okunur.
  for (const [ad, z, y] of [["Ödenmedi", "#FFF1DC", "#7A4300"], ["Ödendi", "#E6EFFA", "#1D4A85"], ["Veresiye", "#FCE8E7", "#9B1F1A"]]) {
    check(oran(z, y) >= 4.5, "M3/M4: " + ad + " rozeti kontrastı " + oran(z, y).toFixed(2));
  }
}

// ================================================================ M5) fabrika anahtarı güvenliği
{
  const AG = await import(join(js, "anahtarGuvenlik.js"));
  const O = await import(join(js, "ortak.js"));
  const SUNUCU = await import(join(root, "cloud/zeytin-sira/src/api.mjs"));

  // Fabrika adı onayı tarayıcı ve sunucuda aynı kural.
  const adOrnekleri = [["Deneme Yağhanesi", "deneme  yağhanesi "], ["Deneme Yağhanesi", "DENEME YAĞHANESİ"], ["İzmir Yağ", "izmir yağ"], ["Işık Yağ", "ışık yağ"], ["Işık Yağ", "isik yag"], ["Deneme", ""], ["Deneme", "Deneme2"]];
  for (const [ad, yazilan] of adOrnekleri) {
    esit(AG.fabrikaAdiEsitMi(yazilan, ad), SUNUCU.fabrikaAdiEsitMi(yazilan, ad), "M5: ad karşılaştırması sunucuyla aynı: " + JSON.stringify([ad, yazilan]));
  }
  esit([AG.fabrikaAdiEsitMi("deneme  yağhanesi ", "Deneme Yağhanesi"), AG.fabrikaAdiEsitMi("isik yag", "Işık Yağ"), AG.fabrikaAdiEsitMi("", "")], [true, false, false], "M5: boşluk/harf serbest, harf farkı ve boş ad reddedilir");
  esit(AG.etkiSatirlari({ uretici: 12, cari: 1340, kasa: 0, arac: null, personel: 3 }), ["12 üretici kaydı", "1.340 cari satırı", "0 kasa satırı", "3 personel kaydı"], "M5: etki sayıları (göçsüz kalem yazılmaz)");
  esit(AG.cihazSatiri({ ad: "Kantar tableti", rol: "kantar" }), "Kantar tableti · kantar", "M5: anahtarlı cihaz satırı");
  esit([AG.cikisBilgisi(true), AG.cikisBilgisi(false)], ["Çıkış yapıldı. Fabrika anahtarı bu cihazdan silindi.", "Çıkış yapıldı."], "M5: çıkış bilgisi");
  esit(AG.CIKIS_IPTAL_METNI, "Çıkış iptal oldu, yeniden bas.", "M5: çıkış onayı süresi dolunca metin");
  esit(AG.CIKIS_ZAMAN_ASIMI_MS, 5000, "M5: çıkış isteği 5 sn'de kesilir");
  check(/okunamaz/.test(AG.KALDIR_SONUC_METNI) && /isim/.test(AG.KALDIR_SONUC_METNI), "M5: kaldırınca isimlerin okunamayacağı söylenir");

  // "Kaldır" yerel anahtarı siler ve izi başlıktan düşürür; yeniden kaydedilen anahtarın izi ilk şifreli yazımda gider.
  const depoYap = () => {
    const m = new Map();
    return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; }, m };
  };
  const dd = depoYap();
  const sir = A.yeniSir();
  const KISA = "deneme";
  const beklenenIz = await A.iz(sir, KISA);
  O.anahtariKaydet(dd, KISA, A.parolaYaz(sir));
  esit(await O.yerelIziGuncelle(dd, KISA), beklenenIz, "M5: yerel iz hesaplanır");
  const basliklar = [];
  const eskiFetch = globalThis.fetch;
  globalThis.fetch = async (_yol, init) => {
    basliklar.push((init && init.headers && init.headers["X-Anahtar-Izi"]) || null);
    return new Response("{}", { status: 200, headers: { "Content-Type": "application/json" } });
  };
  await O.api("/api/yaghane/uretici", "POST", { op_id: "x", veri_sifreli: "1.abc" });
  check(O.anahtarKayitliMi(dd, KISA), "M5: kaldırmadan önce anahtar kayıtlı");
  O.anahtariSil(dd, KISA);
  check(!O.anahtarKayitliMi(dd, KISA) && dd.getItem("zs_anahtar_" + KISA) === null, "M5: Kaldır yerel anahtarı siler");
  await O.api("/api/yaghane/uretici", "POST", { op_id: "y", veri_sifreli: "1.abc" });
  esit(basliklar, [beklenenIz, null], "M5: kaldırınca X-Anahtar-Izi gitmez (eski iz kullanılmaz)");
  // Anahtar yeniden kaydedilince /gun beklenmeden iz hesaplanıp başlıkta gider (depo() gerçek tarayıcıda localStorage).
  const pencereOnce = globalThis.window;
  globalThis.window = { ...(pencereOnce || {}), localStorage: dd };
  O.anahtariKaydet(dd, KISA, A.parolaYaz(sir));
  await O.api("/api/yaghane/uretici", "POST", { op_id: "z", veri_sifreli: "1.abc" });
  esit(basliklar[2], beklenenIz, "M5: yeniden kaydedilen anahtarın izi /gun beklenmeden ilk şifreli yazımda gider");
  globalThis.window = pencereOnce;

  // Çıkış: istek 5 sn'de kesilir, yerel anahtar silinir, giriş ekranı için bilgi bırakılır.
  const oturumDepo = depoYap();
  const eskiWindow = globalThis.window;
  const eskiSession = globalThis.sessionStorage;
  globalThis.sessionStorage = oturumDepo;
  globalThis.window = { ...(eskiWindow || {}), location: { href: "/yaghane/ofis.html", pathname: "/yaghane/ofis.html", search: "", hash: "" }, sessionStorage: oturumDepo };
  globalThis.fetch = (_yol, init) =>
    new Promise((_, red) => {
      if (init && init.signal) {
        init.signal.addEventListener("abort", () => red(new Error("abort")));
      }
    });
  O.anahtariKaydet(dd, KISA, A.parolaYaz(sir));
  dd.setItem("zs_tel_1", "05xx");
  const bas = Date.now();
  await Promise.race([O.cikisYap(dd, KISA), new Promise((_, red) => setTimeout(() => red(new Error("çıkış takıldı")), 9000))]).catch((e) => check(false, "M5: " + e.message));
  const sure = Date.now() - bas;
  check(sure >= 4500 && sure < 8000, "M5: sunucu cevap vermezse çıkış ~5 sn'de tamamlanır (" + sure + " ms)");
  check(!O.anahtarKayitliMi(dd, KISA) && dd.getItem("zs_tel_1") === null, "M5: çıkışta anahtar ve zs_ kayıtları silinir");
  esit(oturumDepo.getItem(AG.CIKIS_BILGI_ANAHTARI), "Çıkış yapıldı. Fabrika anahtarı bu cihazdan silindi.", "M5: giriş ekranı için 'anahtar silindi' bilgisi");
  esit(globalThis.window.location.href, "/yaghane/", "M5: çıkıştan sonra giriş ekranı");
  globalThis.fetch = eskiFetch;
  globalThis.window = eskiWindow;
  globalThis.sessionStorage = eskiSession;

  // Ekran bağlantıları (YD17.1 K10e: yenileDugmesi kapalı Gelişmiş bölümüne ve yalnız patrona taşındı).
  const ofis = kaynak("ofis.js");
  check(/function kaldirDugmesi\(\)/.test(ofis) && /kutu\.append\(kaldirDugmesi\(\)\);/.test(ofis) && /gelismisAnahtarBolumu\(\)/.test(ofis), "M5+K10e: anahtar sayfasında Kaldır düğmesi ve patron için Gelişmiş içinde yenile");
  check(/if \(b\.dataset\.emin === "1"\) \{\s*\n\s*clearTimeout\(zamanlayici\);\s*\n\s*anahtariSil\(d, durum\.veri\.yaghane\.kisa_ad\);/.test(ofis), "M5: Kaldır ikinci dokunuşta (onaylı) siler");
  check(/mesajGoster\(KALDIR_SONUC_METNI, "uyari"\)/.test(ofis), "M5: kaldırınca isimlerin okunamayacağı yazılır");
  check(/api\("\/api\/yaghane\/anahtar\/etki"\)/.test(ofis) && /etkiSatirlari\(r\.body\.sayilar\)/.test(ofis) && /cihazSatiri\(c\)/.test(ofis), "M5: yenilemeden önce sayılar ve anahtarlı cihazlar");
  check(/onay\.disabled = !fabrikaAdiEsitMi\(giris\.value, v\.yaghane\.ad\)/.test(ofis) && /onay\.disabled = true;/.test(ofis), "M5: fabrika adı yazılmadan Yeni anahtar oluştur kapalı");
  check(/govde\.fabrika_adi = String\(fabrikaAdi \|\| ""\)/.test(ofis), "M5: yenileme isteği fabrika adını taşır");
  check(!/anahtarOlustur\(true\)\s*;/.test(ofis), "M5: tek dokunuşla yenileme kalmadı");
  for (const ad of ["ofis.js", "havuzcu.js"]) {
    check(/cikisOnaySifirla\(\);\s*\n\s*mesajGoster\(CIKIS_IPTAL_METNI, "uyari"\);/.test(kaynak(ad)), "M5: " + ad + " çıkış onayı dolunca bilgi verir");
  }
  check(/cikisBilgisiGoster\(form\)/.test(kaynak("giris.js")), "M5: giriş ekranı çıkış bilgisini gösterir");
  check(/"\/yaghane\/js\/anahtarGuvenlik\.js"/.test(readFileSync(join(root, "web/sira/yaghane/sw.js"), "utf8")), "M5: anahtarGuvenlik.js service worker listesinde");
}

console.log((bad ? "FAIL " : "PASS ") + (n - bad) + "/" + n + " YD17 pilot öncesi düzeltmeler (web)");
process.exit(bad ? 1 : 0);
