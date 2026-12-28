// YD32 uçtan uca: aynı ad sorusu, bilinmeyen borç, tahsilat vazgeç ve kısa yol, üst aramada müşteri kartı.
import { createRequire } from "node:module";
const R=new URL("../../",import.meta.url).pathname;
const { baslat } = await import(R+"tests/sira_e2e/sunucu.mjs");
const chromium = createRequire(import.meta.url)(process.env.PLAYWRIGHT_YOLU).chromium;
const E=(process.env.EKRAN_KLASOR||"/tmp/sira-ekran")+"/";let n=0,bad=0;const check=(o,m)=>{n++;if(!o){bad++;console.log("FAIL "+m)}};const jsHata=[];
const { sunucu, db } = await baslat(0,{gocler:["goc-sms.sql","goc-istasyon.sql","goc-yetki.sql","goc-stok.sql","goc-destek.sql","goc-cihaz.sql","goc-kabul.sql","goc-arac.sql","goc-iz.sql","goc-dolum.sql","goc-dolum-2.sql","goc-duzeltme-sebep.sql","goc-durakla-2.sql","goc-kasa-acilis.sql","goc-stok-2.sql","goc-hak-tank.sql","goc-iz-para.sql","goc-destek-talep.sql","goc-sorgu-yuku.sql","goc-yedek-sahip.sql"]});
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
const ay=await ctx.request.put(S+"/api/yaghane/ayar",{data:{kasa_acik:1,ucret_kg:5,hak_orani:8,kapasite_kg_saat:1500,yag_birimi:"litre"},headers:{Origin:S}});
console.log("ayar",ay.status(),(await ay.text()).slice(0,150));

const T=async(q)=>(await p.innerText(q)).replace(/\s+/g," ").trim();const say=async(t)=>Number((await db.prepare("SELECT COUNT(*) AS n FROM "+t).first()).n);
await don("ureticiler");
const ac=async(ad)=>{await p.click("#ureticiler-yeni");await p.fill("#ureticiler-yeni-ad",ad);await p.locator("form:has(#ureticiler-yeni-ad) button[type=submit]").click();await p.waitForTimeout(1200);};
await ac("DENEME YILDIRIM");check((await say("uretici"))===1,"ilk kart sormadan");
await ac("Deneme yıldırım");check((await say("uretici"))===1&&(await T(".panel-ayni-ad")).includes("Bu adla kart zaten var"),"ikinci kart sorulur");await cek("y32-ayni-ad");
await p.fill("#ureticiler-yeni-ad","Deneme Yıldırım 2");check((await p.locator(".panel-ayni-ad").count())===0,"ad değişince soru kalkar");
await p.fill("#ureticiler-yeni-ad","deneme yildirim");await p.locator("form:has(#ureticiler-yeni-ad) button[type=submit]").click();await p.click(".panel-ayni-ad button");await p.waitForSelector("#kart-tahsilat");check((await say("uretici"))===1&&(await T("h2, h1")).length>0,"var olan kart açılır");
await don("ureticiler");await ac("Deneme Yıldırım");await p.locator("form:has(#ureticiler-yeni-ad) button[type=submit]").click();await p.waitForTimeout(1200);check((await say("uretici"))===2,"yine de denirse açılır");
// borç: alacak satırı (tahsilat) ve bozuk satır
const id1=Number((await db.prepare("SELECT MIN(id) AS n FROM uretici").first()).n);
await don("uretici/"+id1);await p.click("#kart-tahsilat");await p.fill("#tahsilat-tutar","300");await p.locator("form:has(#tahsilat-tutar) button[type=submit]").click();await p.waitForSelector("[data-tutar-vazgec]");await cek("y32-vazgec");await p.click("[data-tutar-vazgec]");
check((await p.locator("[data-tutar-onay]").count())===0&&(await T("form:has(#tahsilat-tutar) button[type=submit]"))==="300 TL tahsil et"&&(await say("cari_hareket"))===0,"vazgeç: soru kalkar, yazılmaz");
await p.locator("form:has(#tahsilat-tutar) button[type=submit]").click();await p.waitForTimeout(900);await p.locator("form:has(#tahsilat-tutar) button[type=submit]").click();await p.waitForTimeout(1500);check((await say("cari_hareket"))===1,"onayla yazılır");
await db.prepare("UPDATE cari_hareket SET veri_sifreli = replace(veri_sifreli, substr(veri_sifreli,-12,6), 'AAAAAA')").run();await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1").run();
await don("ureticiler");const tb=await T(".panel-kasa-tablo tbody");check(tb.includes("Bilinmiyor")&&(tb.match(/Bilinmiyor/g)||[]).length===1,"okunamayan borç Bilinmiyor: "+tb);check((await p.locator(".uyari",{hasText:"bu bilgisayarda açılmıyor"}).isVisible()),"açıklama yazar");await cek("y32-bilinmiyor");
await don("uretici/"+id1);check((await T(".panel-kart-ozet")).includes("Bilinmiyor"),"kartta da Bilinmiyor");
await db.prepare("DELETE FROM cari_hareket").run();await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1").run();
// teslim → veresiye, defter, kısa yol
await p.click('#panel-nav a[href="#sira"]');await p.keyboard.press("F2");await p.waitForSelector("#yeni-form:not(.gizli)");await p.fill("#y-ad","Deneme Sekiz");await p.fill("#y-kasa","6");await p.fill("#y-kg","300");await p.click("#yeni-form button[type=submit]");await p.waitForTimeout(1500);
await db.prepare("UPDATE sira SET durum='bitti', baslama="+(Date.now()-600000)+", bitis="+Date.now()+", yag_kg=60").run();const sid=Number((await db.prepare("SELECT MAX(id) AS n FROM sira").first()).n);await db.prepare("UPDATE yaghane SET veri_surum = veri_surum + 1").run();
await don("teslim/"+sid);
await p.click("#teslim-uretici-degistir");
await p.click("#teslim-hizli-uretici");
await p.waitForTimeout(1200);
await p.locator("button",{hasText:"Tamamı veresiye"}).click();
await p.waitForTimeout(300);
await cek("y32-teslim");
await p.click("#teslim-fissiz");await p.waitForTimeout(2500);
await don("cari");const df=await T(".panel-kasa-tablo");check(df.includes("1.500 borçlu")&&/KAÇ GÜNDÜR BORÇLU/i.test(df)&&df.includes("Bugün")&&df.includes("Hiç ödemedi"),"defter: "+df);await cek("y32-defter");
await p.setViewportSize({width:390,height:844});await cek("y32-defter-dar");check(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"390 px taşma yok");await p.setViewportSize({width:1366,height:900});
await p.click(".panel-kasa-tahsil button");await p.waitForSelector("#tahsilat-tutar");check((await p.inputValue("#tahsilat-tutar"))==="1.500","Tahsilat al: form açık, borç yazılı");check((await T(".panel-ekstre-tablo")).includes("yağı teslim edildi"),"kartta teslim yazar: "+(await T(".panel-ekstre-tablo")));await cek("y32-kart");
await don("ureticiler");await p.fill("#ara","yildirim");await p.waitForSelector(".ara-liste-satir");await p.waitForTimeout(500);const al=await T(".ara-liste-satir >> nth=0");check(al.includes("Müşteri kartı"),"üst arama kartı bulur: "+al);await cek("y32-arama");await p.locator(".ara-liste-satir button").first().click();await p.waitForSelector("#kart-tahsilat");check(/#uretici\//.test(p.url()),"kart açılır");
check(jsHata.length===0,"JS hatası yok "+jsHata);
}catch(e){bad++;console.log("HATA",e.message.slice(0,700));await cek("y23-hata").catch(()=>{});}
console.log((bad?"FAIL ":"PASS ")+(n-bad)+"/"+n+" YD32 para sayfaları (e2e)");await b.close();sunucu.close();process.exit(bad?1:0);
