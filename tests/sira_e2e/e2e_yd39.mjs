// YD39 uçtan uca: ayar yazısı kaybolmaz, 1.500 kapasite, rapor dönemleri, Kim ne yaptı satırları.
//   PLAYWRIGHT_YOLU=... node --no-warnings tests/sira_e2e/e2e_yd39.mjs
import { createRequire } from "node:module";
const R=new URL("../../",import.meta.url).pathname;
const { baslat } = await import(R+"tests/sira_e2e/sunucu.mjs");
const chromium = createRequire(import.meta.url)(process.env.PLAYWRIGHT_YOLU).chromium;
const E=(process.env.EKRAN_KLASOR||"/tmp/sira-ekran")+"/";let n=0,bad=0;const check=(o,m)=>{n++;if(!o){bad++;console.log("FAIL "+m)}};const jsHata=[];
const { sunucu, db } = await baslat(0,{gocler:["goc-sms.sql","goc-istasyon.sql","goc-yetki.sql","goc-stok.sql","goc-destek.sql","goc-cihaz.sql","goc-kabul.sql","goc-arac.sql","goc-iz.sql","goc-dolum.sql","goc-dolum-2.sql","goc-duzeltme-sebep.sql","goc-durakla-2.sql","goc-kasa-acilis.sql","goc-stok-2.sql","goc-hak-tank.sql","goc-iz-para.sql","goc-destek-talep.sql","goc-sorgu-yuku.sql","goc-yedek-sahip.sql","goc-ad-gizli.sql","goc-iz-2.sql"]});
db.exec("UPDATE kullanici SET patron = 1 WHERE kullanici_adi = 'ofis1'");
const S="http://localhost:"+sunucu.address().port;
const b=await chromium.launch({executablePath:process.env.CHROME_YOLU||"/usr/bin/google-chrome",args:["--no-sandbox"]});
const ctx=await b.newContext({viewport:{width:1366,height:900},locale:"tr-TR",timezoneId:"Europe/Istanbul"});
const p=await ctx.newPage(); p.setDefaultTimeout(15000);
p.on("pageerror",e=>jsHata.push(e.message));
p.on("console",m=>{if(m.type()==="error")console.log("KONSOL",m.text().slice(0,160))});
const sihirbaz=()=>p.evaluate(()=>{const k=document.getElementById("ilk-kurulum-sihirbazi");if(k)k.remove();});
async function don(hash){await p.goto(S+"/yaghane/ofis.html?gorunum=yeni&saha=0#"+hash);await p.reload();await p.waitForTimeout(2500);await sihirbaz();}
let i=0;
const cek=async(ad,s=p)=>{await s.waitForTimeout(1500);await s.screenshot({path:E+ad+".png",fullPage:true});};
try{
await p.goto(S+"/yaghane/");await p.fill("#ad","ofis1");await p.fill("#sifre","ofis-sifresi-1");await p.click("#gir");
await p.waitForURL("**/ofis.html");
await p.goto(S + "/yaghane/ofis.html?saha=0#anahtar");
await p.waitForSelector("#anahtar-icerik button");
await p.waitForTimeout(600);
await sihirbaz();
await p.click("#anahtar-icerik button");await p.waitForFunction(()=>localStorage.getItem("zs_anahtar_ornekyaghane"));
const ay=await ctx.request.put(S+"/api/yaghane/ayar",{data:{kasa_acik:1,kantar_acik:1,ucret_kg:5,hak_orani:8,kapasite_kg_saat:1500,yag_birimi:"litre"},headers:{Origin:S}});
console.log("ayar",ay.status(),(await ay.text()).slice(0,150));
await don("ozet");await cek("0-bos-gun");
const ekleEski=async(ad,kg,kasa)=>{
 await p.click('#panel-nav a[href="#sira"]');await p.keyboard.press("F2");await p.waitForSelector("#yeni-form:not(.gizli)");
 await p.fill("#y-ad",ad);await p.fill("#y-kasa",String(kasa));await p.fill("#y-kg",String(kg));await p.click("#yeni-form button[type=submit]");
 await p.waitForSelector("#qr-panel:not(.gizli) canvas");const kod=((await p.textContent("#qr-kod")).match(/Kod (\d+)/)||[])[1];
 await p.click("#qr-kapat");await p.click("#yeni-vazgec");return kod;};
const bitirEski=async(kod,yag)=>{
 await p.click('#panel-nav a[href="#sira"]');
 const s=p.locator("#tablo tr").filter({hasText:kod});await s.locator("button",{hasText:"Başlat"}).click();
 if(yag===null)return;
 const bt=s.locator("button",{hasText:/^Sıkımı bitir$/});await bt.waitFor();await p.waitForTimeout(400);await bt.click();
 await p.click('#panel-nav a[href="#teslim"]');const t=p.locator("#biten-tablo tr").filter({hasText:kod});
 await t.locator("button",{hasText:"Yağ yaz"}).waitFor();
 if(!yag)return;
 await t.locator("button",{hasText:"Yağ yaz"}).click();await t.locator("input").first().fill(String(yag));await t.locator("button[type=submit]").click();await t.locator("button",{hasText:"Teslim et"}).waitFor();};
const teslim=async(kod,nakit,ver)=>{
 await p.click('#panel-nav a[href="#teslim"]');
 await p.locator("#biten-tablo tr").filter({hasText:kod}).locator("button",{hasText:"Teslim et"}).click();
 await p.waitForSelector("#teslim-et-yazdir");await p.waitForTimeout(500);
 if((await p.getAttribute("#teslim-uretici-degistir","aria-expanded"))!=="true")await p.click("#teslim-uretici-degistir");
 await p.click("#teslim-yeni-uretici");await p.fill("#teslim-yeni-koy","Yukarıköy");await p.click(".panel-uretici-secici form button[type=submit]");await p.waitForSelector(".panel-uretici-secili:not(.bos)");
 await p.fill("#teslim-nakit",String(nakit));await p.fill("#teslim-veresiye",String(ver));await p.waitForTimeout(400);
 if(await p.isDisabled("#teslim-et-yazdir")){console.log("PASIF",(await p.textContent(".panel-hesap")).slice(0,300));await cek("hata-teslim");}
 await p.click("#teslim-et-yazdir");await p.waitForFunction(()=>location.hash==="#teslim");};
const masraf=async(tl,n)=>{await p.click("#ust-masraf-gir");await p.waitForSelector("#kasa-masraf-tutar");await p.fill("#kasa-masraf-tutar",String(tl));await p.fill("#kasa-masraf-not",n);await p.locator(".panel-hizli-masraf").getByRole("button",{name:"Mazot"}).click();await p.click("#kasa-masraf-kaydet");await p.waitForTimeout(1200);};



const kayit=async(ad,kap,kasa,kg)=>{await p.click('#panel-nav a[href="#sira"]');await p.keyboard.press("F2");await p.waitForSelector("#yeni-form:not(.gizli)");await p.fill("#y-ad",ad);await p.check('input[name="y-kap"][value="'+kap+'"]',{force:true});if(kap!=="dokme")await p.fill("#y-kasa",String(kasa));await p.fill("#y-kg",String(kg));await p.click("#yeni-form button[type=submit]");await p.waitForSelector("#qr-panel:not(.gizli) canvas");await p.click("#qr-kapat");await p.click("#yeni-vazgec");};
await don("sira");
await kayit("Depo Bir","kasa",5,300);await kayit("Dün Biten","kasa",5,300);
const O={headers:{Origin:S}};const simdi=Date.now();
const mesajlar=()=>p.locator("#mesajlar").innerText();
await cek("y39-gosterge");
// 1) Ayarlar: yarım kalan yazı ezilmez, sayfadan çıkınca söylenir; 1.500 bin beş yüzdür
await don("ayarlar");await p.waitForSelector("#kapasite");
await p.fill("#kapasite","2.000");await p.click("h1");await p.request.put(S+"/api/yaghane/ayar",{...O,data:{hak_orani:9}});await p.waitForTimeout(500);
await p.evaluate(()=>{document.dispatchEvent(new Event("visibilitychange"));});await p.waitForTimeout(6500);
check((await p.inputValue("#kapasite"))==="2.000","yenileme yarım yazıyı ezmez: "+(await p.inputValue("#kapasite")));
await p.click('#panel-nav a[href="#sira"]');await p.waitForTimeout(500);check((await mesajlar()).includes("kaydetmedin"),"sayfadan çıkınca uyarı: "+(await mesajlar()));
await p.click("#mesajlar a.mesaj-eylem");await p.waitForTimeout(500);check((await p.inputValue("#kapasite"))==="2.000","Ayarlara dön: yazı duruyor");
await p.click("#ayar-form button[type=submit]");await p.waitForTimeout(1200);check((await mesajlar()).includes("Ayarlar kaydedildi"),"kaydedildi: "+(await mesajlar()));
check((await db.prepare("SELECT kapasite_kg_saat AS n FROM yaghane").first()).n===2000,"2.000 iki bin yazıldı");
await p.click('#panel-nav a[href="#sira"]');await p.waitForTimeout(500);check(!(await mesajlar()).includes("Ayarlar kaydedildi")&&!(await mesajlar()).includes("kaydetmedin"),"kaydedildi yazısı başka sayfada kalmaz");
// 2) teneke fiyatı yarım kalır
await don("ayarlar");await p.waitForSelector("#kasa-teneke");await p.fill("#kasa-teneke","120");await p.click("h1");await p.request.put(S+"/api/yaghane/ayar",{...O,data:{hak_orani:8}});await p.waitForTimeout(8000);
check((await p.inputValue("#kasa-teneke"))==="120","fiyat yazısı ezilmez: "+(await p.inputValue("#kasa-teneke")));await p.click("button:has-text(\"Fiyatları kaydet\")");await p.waitForTimeout(1200);check((await db.prepare("SELECT teneke16_kurus AS n FROM yaghane").first()).n===12000,"fiyat kaydedildi");
await cek("y39-ayarlar");
// 3) teslimler ve raporlar
await db.prepare("UPDATE sira SET durum='bitti',baslama=?,bitis=?,yag_kg=60").bind(simdi-3*3600e3,simdi-2*3600e3).run();await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1").run();
await don("rapor");await p.waitForSelector('[data-donem="dun"]');
const meta=()=>p.innerText(".panel-rapor-meta");
check((await p.innerText(".panel-rapor-donemler")).replace(/\n/g,"|").includes("Son 7 gün"),"dönem düğmeleri");
for(const d of ["dun","hafta","buay","gecenay","ay","sezon"]){await p.click('[data-donem="'+d+'"]');await p.waitForSelector(".panel-rapor-meta");await p.waitForTimeout(400);console.log(d,await meta());}
await p.click('[data-donem="ozel"]');await p.waitForSelector("#rapor-bas");const b0=await p.inputValue("#rapor-son");await p.fill("#rapor-bas",b0);await p.fill("#rapor-son","2026-01-01");await p.click(".panel-rapor-ozel button");await p.waitForFunction(()=>document.querySelector("#mesajlar").textContent.includes("sonra olamaz"),null,{timeout:5000}).catch(()=>{});check((await mesajlar()).includes("sonra olamaz"),"ters aralık söylenir");
await p.fill("#rapor-bas","2026-11-01");await p.fill("#rapor-son","2026-11-05");await p.click(".panel-rapor-ozel button");await p.waitForTimeout(1200);console.log("ozel",await meta());check(/1.*Kasım.*5.*Kasım|01\.11\.2026.*05\.11\.2026/.test(await meta()),"seçilen günler ekranda");check((await p.inputValue("#rapor-bas"))==="2026-11-01","seçim durur");
await cek("y39-rapor-ozel");
await p.setViewportSize({width:390,height:800});await cek("y39-rapor-tel");check(await p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"telefonda yana taşma yok");await p.setViewportSize({width:1366,height:900});
// 4) Kim ne yaptı
const tk=await p.request.post(S+"/api/yaghane/kullanicilar",{...O,data:{kullanici_adi:"gecici1",sifre:"gecici-sifre-1",rol:"havuzcu"}});const kid=(await tk.json()).id;await p.request.delete(S+"/api/yaghane/kullanicilar/"+kid,O);
await don("iz");await p.waitForSelector(".iz-satir");const liste=await p.innerText(".iz-liste");console.log(liste.slice(0,900));
for(const m of ["Kapasite: 1.500 → 2.000 kg/saat","16 lt teneke fiyatı: boş → 120","Kullanıcı eklendi · gecici1","Kullanıcı silindi · gecici1","Kasa ve cari: açıldı"])check(liste.replace(/\u00a0/g," ").includes(m),"iz: "+m);
await cek("y39-iz");
check(jsHata.length===0,"JS hatası yok "+jsHata);
}catch(e){bad++;console.log("HATA",e.message.slice(0,700));await cek("y39-hata").catch(()=>{});}
console.log((bad?"FAIL ":"PASS ")+(n-bad)+"/"+n+" YD39 raporlar ve ayarlar (e2e)");await b.close();sunucu.close();process.exit(bad?1:0);
