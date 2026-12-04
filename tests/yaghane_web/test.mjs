// İş Emri #04 host testleri: kantar satır ayrıştırıcı, TV anons motoru, TV veri süzgeci,
// statik CSP uyumu ve sahte DOM üzerinde operatör paneli / TV ekranı.
// Gerçek tarayıcı, gerçek kantar, gerçek ses ve TV donanımı DEĞİLDİR.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseScaleLine, LineSplitter, ScaleReader, serialSupported } from '../../web/tezgah/js/scale-serial.js';
import {
  collectNewAnnouncements, cleanTv, tvSnapshot, announcementText, pageRows, TvBoard, playChime, CHANNEL,
  DEFAULT_TITLE, STALE_MS, BANNER_MS
} from '../../web/tezgah/js/yaghane-tv.js';
import {
  YaghanePanel, firstWeighingFields, feeFields, groupTickets, scaleText, REFRESH_MS
} from '../../web/tezgah/js/yaghane-panel.js';
import { TezgahPage, capabilitiesFrom } from '../../web/tezgah/app.js';

let checks = 0;
function check(value, message) {
  assert.ok(value, message);
  checks++;
}
function equal(actual, expected, message) {
  assert.deepEqual(actual, expected, message);
  checks++;
}
const pause = () => new Promise(resolve => setImmediate(resolve));

// ------------------------------------------------------------------ 1) parseScaleLine

equal(parseScaleLine('ST,GS,+00014520 kg'), { kg: 14520, stable: true, negative: false }, 'sabit brüt satırı');
equal(parseScaleLine('US,GS,+00014490 kg'), { kg: 14490, stable: false, negative: false }, 'hareketli satır');
equal(parseScaleLine('ST,NT,+0001234.5kg'), { kg: 1234.5, stable: true, negative: false }, 'ondalıklı net satırı');
equal(parseScaleLine('14520'), { kg: 14520, stable: null, negative: false }, 'sade sayısal satır');
equal(parseScaleLine('   14520 kg  '), { kg: 14520, stable: null, negative: false }, 'boşluklu sade satır');
equal(parseScaleLine('\u0002ST,GS,+00014520 kg\u0003\r'), { kg: 14520, stable: true, negative: false }, 'STX/ETX gürültüsü atılır');
equal(parseScaleLine('ST,GS,-00000120 kg'), { kg: -120, stable: true, negative: true }, 'eksi ağırlık işaretlenir');
equal(parseScaleLine('-00012 kg'), { kg: -12, stable: null, negative: true }, 'sade eksi satır');
equal(parseScaleLine('ST,GS,+00000000 kg'), { kg: 0, stable: true, negative: false }, 'sıfır, eksi sıfır değil');
equal(parseScaleLine('US,GS,+14,5 t'), { kg: 14500, stable: false, negative: false }, 'ton birimi kiloya çevrilir');
for (const bad of ['', '   ', 'ST,GS,OL', 'OVER', 'ERR 12', 'abc', null, undefined, 42, 'x'.repeat(200), 'ST,GS,+999999999 kg']) {
  equal(parseScaleLine(bad), null, 'anlaşılmayan satır null: ' + String(bad).slice(0, 20));
}
const splitter = new LineSplitter();
equal(splitter.push('ST,GS,+0001'), [], 'yarım satır bekler');
equal(splitter.push('4520 kg\r\nUS,GS,+00014'), ['ST,GS,+00014520 kg'], 'satır birleşir');
equal(splitter.push('490 kg\n\n'), ['US,GS,+00014490 kg'], 'boş satır atılır');
equal(splitter.push('y'.repeat(1000)), [], 'satır sonu gelmeyen uzun veri');
equal(splitter.buffer, '', 'satır sonu göndermeyen cihaz belleği şişirmez');
check(!serialSupported({}), 'serial yoksa desteklenmiyor');
check(serialSupported({ serial: {} }), 'serial varsa destekleniyor');
check(!serialSupported(undefined), 'navigator yoksa desteklenmiyor');

// Sahte Web Serial portu: gerçek okuma döngüsü parçalı veriyi okumaya çevirir.
{
  const chunks = ['ST,GS,+000', '14520 kg\r\nUS,GS,+00014', '490 kg\r\nOL\r\n'];
  const encoder = new TextEncoder();
  let opened = null;
  let closed = false;
  const port = {
    async open(options) {
      opened = options;
    },
    async close() {
      closed = true;
    },
    readable: {
      getReader() {
        return {
          async read() {
            if (chunks.length) {
              return { value: encoder.encode(chunks.shift()), done: false };
            }
            return { value: undefined, done: true };
          },
          releaseLock() {},
          async cancel() {}
        };
      }
    }
  };
  const readings = [];
  const states = [];
  const reader = new ScaleReader({
    nav: { serial: { requestPort: async () => port } },
    onReading: reading => readings.push(reading),
    onState: state => states.push(state)
  });
  await reader.connect();
  for (let i = 0; i < 20; i++) {
    await pause();
  }
  equal(opened.baudRate, 9600, 'varsayılan 9600 baud');
  equal(readings.map(r => [r.kg, r.stable]), [[14520, true], [14490, false]], 'akıştan sabit ve hareketli okuma');
  check(states.includes('bagli'), 'bağlandı durumu');
  await reader.disconnect();
  check(closed && reader.port === null && reader.last === null, 'bağlantı kesilince port ve son okuma bırakılır');
  const none = new ScaleReader({ nav: {} });
  await assert.rejects(() => none.connect(), /desteklemiyor/);
  checks++;
}

// ------------------------------------------------------------------ 2) collectNewAnnouncements

function snapshot(items, date = '2026-12-04') {
  return {
    millTitle: 'Test Yağhanesi',
    date,
    pressing: items.pressing ?? null,
    readyList: items.ready ?? [],
    queuedList: items.queued ?? [],
    weighing1List: items.weighing ?? [],
    totalQueuedNetKg: 0
  };
}
const ahmet = { ticketNo: 1, name: 'Ahmet Yılmaz', containerType: 'BOX', netKg: 1200, oilLitre: 0, announceSeq: 0 };
const fatma = { ticketNo: 2, name: 'Fatma Kaya', containerType: 'DOKME', netKg: 900, oilLitre: 150, announceSeq: 3 };
{
  const first = collectNewAnnouncements(null, snapshot({ queued: [ahmet], ready: [fatma] }));
  equal(first.announcements, [], 'ilk açılışta geçmiş anons okunmaz');
  equal(first.map.get('2026-12-04#2'), 3, 'ilk açılışta sayaç ezberlenir');
  const same = collectNewAnnouncements(first.map, snapshot({ queued: [ahmet], ready: [fatma] }));
  equal(same.announcements, [], 'değişmeyen sayaç anons üretmez');
  const readyAhmet = { ...ahmet, announceSeq: 1, oilLitre: 180 };
  const next = collectNewAnnouncements(same.map, snapshot({ ready: [readyAhmet, fatma] }));
  equal(next.announcements, [{ ticketNo: 1, name: 'Ahmet Yılmaz', seq: 1 }], 'announce_seq artınca doğru üretici yakalanır');
  const again = collectNewAnnouncements(next.map, snapshot({ ready: [readyAhmet, fatma] }));
  equal(again.announcements, [], 'aynı seq iki kez okunmaz');
  const repeat = collectNewAnnouncements(again.map, snapshot({ ready: [readyAhmet, { ...fatma, announceSeq: 4 }] }));
  equal(repeat.announcements.map(a => a.name), ['Fatma Kaya'], 'tekrar anons (seq 3→4) yakalanır');
  equal(same.map.get('2026-12-04#1'), 0, 'önceki harita değiştirilmez (saf fonksiyon)');
  const older = collectNewAnnouncements(repeat.map, snapshot({ ready: [{ ...readyAhmet, announceSeq: 0 }] }));
  equal(older.announcements, [], 'geri giden sayaç anons üretmez');
  const fresh = { ticketNo: 9, name: 'Yeni Gelen', containerType: 'BOX', netKg: 10, oilLitre: 0, announceSeq: 1 };
  const appeared = collectNewAnnouncements(repeat.map, snapshot({ ready: [fresh] }));
  equal(appeared.announcements.map(a => a.ticketNo), [9], 'açılıştan sonra doğrudan hazır görünen fiş anons edilir');
  const nextDay = collectNewAnnouncements(repeat.map, snapshot({ queued: [{ ...ahmet, ticketNo: 1 }] }, '2026-12-05'));
  equal(nextDay.announcements, [], 'yeni gün aynı sıra no ile karışmaz (seq 0)');
  const twoAtOnce = collectNewAnnouncements(first.map, snapshot({ ready: [readyAhmet, { ...fatma, announceSeq: 5 }] }));
  equal(twoAtOnce.announcements.length, 2, 'aynı anda iki anons kuyruğa girer');
  equal(announcementText('Ahmet Yılmaz'), 'Sayın Ahmet Yılmaz, yağınız hazırdır.', 'Türkçe anons metni');
}

// ------------------------------------------------------------------ 3) TV veri süzgeci

const PHONE = '05321234567';
const PLATE = '34ABC123';
const pano = {
  tarih: '2026-12-04',
  baslik: 'Yağhane',
  tv: {
    millTitle: 'Yağhane',
    date: '2026-12-04',
    pressing: { ticketNo: 3, name: 'Hasan Demir', containerType: 'CUVAL', netKg: 2000, oilLitre: 0, announceSeq: 0,
      phone: PHONE, plate: PLATE, plaka: PLATE, telefon: PHONE },
    readyList: [{ ...fatma, phone: PHONE, plaka: PLATE }],
    queuedList: [{ ...ahmet, telefon: PHONE, plate: PLATE }],
    weighing1List: [{ ticketNo: 4, name: 'Ali Veli', containerType: 'DOKME', netKg: 0, oilLitre: 0, announceSeq: 0 }],
    totalQueuedNetKg: 1200,
    gizli: PHONE
  },
  ozet: { sikimda: { id: '3', sira: 3, uretici: 'Hasan Demir', netKg: '2000.0' }, kantardaArac: 1, siradaUretici: 1, siradaNetKg: '1200.0', yagHazir: 1 },
  biletler: [
    { id: '1', tarih: '2026-12-04', sira: 1, plaka: '35XYZ99', uretici: 'Ahmet Yılmaz', kapTipi: 'BOX', kapEtiket: 'Havuz 14', kapAdet: 20, brutKg: '15000.0', daraKg: '13800.0', netKg: '1200.0', yagLitre: '0.00', durum: 'QUEUED', anons: 0, not: '', surum: 'a' },
    { id: '2', tarih: '2026-12-04', sira: 2, plaka: '35XYZ98', uretici: 'Fatma Kaya', kapTipi: 'DOKME', kapEtiket: '', kapAdet: 0, brutKg: '9000.0', daraKg: '8100.0', netKg: '900.0', yagLitre: '150.00', durum: 'READY', anons: 3, not: '', surum: 'b' },
    { id: '3', tarih: '2026-12-04', sira: 3, plaka: '35XYZ97', uretici: 'Hasan Demir', kapTipi: 'CUVAL', kapEtiket: 'Çuval 40', kapAdet: 40, brutKg: '12000.0', daraKg: '10000.0', netKg: '2000.0', yagLitre: '0.00', durum: 'PRESSING', anons: 0, not: '', surum: 'c' },
    { id: '4', tarih: '2026-12-04', sira: 4, plaka: PLATE, uretici: 'Ali Veli', kapTipi: 'DOKME', kapEtiket: 'Havuz 2', kapAdet: 0, brutKg: '14520.0', daraKg: '0.0', netKg: '0.0', yagLitre: '0.00', durum: 'WEIGHING_1', anons: 0, not: 'telefon ' + PHONE, surum: 'd' },
    { id: '5', tarih: '2026-12-04', sira: 5, plaka: '35AAA1', uretici: 'Teslim Edilen', kapTipi: 'BOX', kapEtiket: '', kapAdet: 0, brutKg: '1.0', daraKg: '0.0', netKg: '1.0', yagLitre: '0.00', durum: 'DONE', anons: 1, not: '', surum: 'e' }
  ]
};
{
  const tv = tvSnapshot(pano, 'Kocaman Yağhane · Üretim Sırası');
  const json = JSON.stringify(tv);
  for (const secret of [PHONE, PLATE, '35XYZ99', '35XYZ98', '35XYZ97', 'Havuz', 'plaka', 'telefon', 'phone', 'plate', 'gizli', 'kapEtiket', 'not']) {
    check(!json.includes(secret), 'TV verisine sızmadı: ' + secret);
  }
  equal(tv.millTitle, 'Kocaman Yağhane · Üretim Sırası', 'operatör başlığı TV başlığı olur');
  equal(tv.pressing.name, 'Hasan Demir', 'sıkımdaki tam ad');
  equal(tv.weighing1List[0].grossKg, 14520, 'kantardaki brüt yalnız sayı olarak gelir');
  equal(Object.keys(tv.queuedList[0]).sort(), ['announceSeq', 'containerType', 'name', 'netKg', 'oilLitre', 'ticketNo'], 'beyaz liste alanları');
  equal(tvSnapshot(pano, '').millTitle, 'Yağhane', 'boş başlıkta telefonun başlığı');
  const hostile = cleanTv({ millTitle: '<b>x</b>\u0007', date: '2026-12-04<script>', readyList: [null, 5, { name: 7, netKg: -3, ticketNo: 'abc' }], queuedList: 'x' });
  equal(hostile.date, '', 'bozuk tarih atılır');
  equal(hostile.readyList, [{ ticketNo: 0, name: '', containerType: '', netKg: 0, oilLitre: 0, announceSeq: 0 }], 'bozuk satırlar zararsızlaştırılır');
  equal(hostile.queuedList, [], 'dizi olmayan liste boş');
  equal(cleanTv(null).millTitle, DEFAULT_TITLE, 'veri yoksa varsayılan başlık');
  equal(pageRows([1, 2, 3, 4, 5], 2, 0), { rows: [1, 2], page: 0, pages: 3 }, 'sayfa 1');
  equal(pageRows([1, 2, 3, 4, 5], 2, 4), { rows: [3, 4], page: 1, pages: 3 }, 'sayfalar döner');
  equal(pageRows([], 0, 7), { rows: [], page: 0, pages: 1 }, 'boş liste');
}

// ------------------------------------------------------------------ 4) statik: index.html / tv.html / CSP

{
  const root = 'web/tezgah';
  const headers = readFileSync(join(root, '_headers'), 'utf8');
  for (const rule of ["default-src 'self'", "script-src 'self'", "style-src 'self'", "img-src 'self'", "object-src 'none'", "frame-ancestors 'none'"]) {
    check(headers.includes(rule), 'CSP korunuyor: ' + rule);
  }
  check(!/unsafe-inline|unsafe-eval/.test(headers), 'CSP inline/eval izni yok');
  for (const page of ['index.html', 'tv.html']) {
    const html = readFileSync(join(root, page), 'utf8');
    check(!/https?:\/\//i.test(html), page + ': harici adres / CDN yok');
    check(!/<script(?![^>]*\bsrc=)[^>]*>/i.test(html), page + ': satır içi script yok');
    check(!/\sstyle\s*=/i.test(html), page + ': satır içi style özniteliği yok');
    check(!/<style[\s>]/i.test(html), page + ': <style> bloğu yok');
    check(!/\son[a-z]+\s*=/i.test(html), page + ': satır içi olay işleyicisi yok');
    check(!/<(iframe|object|embed|audio|video|source)\b/i.test(html), page + ': gömülü medya / çerçeve yok');
    for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
      const target = match[1];
      if (target === './') {
        continue;
      }
      check(target.startsWith('./') && existsSync(join(root, target)), page + ': yerel dosya var: ' + target);
    }
    for (const match of html.matchAll(/<script\b[^>]*>/g)) {
      check(/type="module"/.test(match[0]), page + ': script ES modülü');
    }
  }
  const css = readFileSync(join(root, 'style.css'), 'utf8');
  check(!/@import|@font-face|url\(/i.test(css), 'stil: harici font / import / url yok');
  const tvHtml = readFileSync(join(root, 'tv.html'), 'utf8');
  for (const id of ['tv-root', 'tv-title', 'tv-clock', 'tv-date', 'tv-sound', 'tv-full', 'tv-wait', 'tv-banner', 'tv-banner-name', 'tv-hero-name', 'tv-hero-kg', 'tv-hero-no', 'tv-ready', 'tv-ready-list', 'tv-ready-empty', 'tv-rows', 'tv-table-box', 'tv-page', 'tv-empty', 'tv-count', 'tv-total', 'tv-scale']) {
    check(tvHtml.includes('id="' + id + '"'), 'tv.html öğesi: ' + id);
  }
  const index = readFileSync(join(root, 'index.html'), 'utf8');
  for (const id of ['mode-switch', 'mode-tezgah', 'mode-yaghane', 'yaghane', 'tezgah-heading', 'ledger', 'operations', 'pairing', 'qr']) {
    check(index.includes('id="' + id + '"'), 'index.html öğesi: ' + id);
  }
  const jsFiles = readdirSync(join(root, 'js')).filter(name => name.endsWith('.js')).map(name => join(root, 'js', name));
  for (const file of [join(root, 'app.js'), ...jsFiles]) {
    // Yorumlar ayıklanır: "localStorage yok" gibi açıklama satırları kod sayılmaz.
    const source = readFileSync(file, 'utf8').replace(/^\s*\/\/.*$/gm, '');
    check(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\s*\(|new Function|localStorage|sessionStorage|document\.cookie/.test(source), file + ': güvensiz DOM / saklama yok');
  }
  for (const name of ['yaghane-panel.js', 'yaghane-tv.js', 'scale-serial.js']) {
    const source = readFileSync(join(root, 'js', name), 'utf8');
    check(!/https?:\/\//.test(source), name + ': harici adres yok');
    check(!/\.mp3|\.wav|\.ogg|fetch\(/.test(source), name + ': dış ses dosyası / ağ isteği yok');
    check(!/telefon/.test(source.replace(/\/\/.*$/gm, '').replace(/'[^']*telefon[^']*'/g, '')), name + ': telefon alanı kodda kullanılmıyor');
  }
  check(!existsSync(join(root, 'package.json')), 'NPM yapısı yok');
}

// ------------------------------------------------------------------ 5) sahte DOM

class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.events = {};
    this.attributes = {};
    this.value = '';
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.className = '';
    const classes = new Set();
    this.classes = classes;
    this.classList = {
      toggle: (name, on) => {
        const value = on === undefined ? !classes.has(name) : on;
        if (value) {
          classes.add(name);
        } else {
          classes.delete(name);
        }
      },
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      contains: name => classes.has(name)
    };
  }
  get parentElement() {
    return this.parent;
  }
  append(...children) {
    for (const child of children) {
      child.parent = this;
      this.children.push(child);
    }
  }
  replaceChildren() {
    this.children = [];
  }
  setAttribute(name, value) {
    this.attributes[name] = value;
  }
  addEventListener(name, fn) {
    this.events[name] = fn;
  }
  focus() {
    this.focused = true;
    this.events.focus?.();
  }
  set innerHTML(value) {
    throw new Error('HTML enjeksiyonu: ' + value);
  }
}
function walk(node) {
  return [node, ...node.children.flatMap(walk)];
}
function allText(node) {
  return walk(node).map(item => item.textContent).join(' | ');
}
function makeDocument(ids) {
  const map = {};
  for (const id of ids) {
    map[id] = new Element('div');
    map[id].id = id;
  }
  return {
    map,
    body: new Element('body'),
    title: '',
    getElementById: id => map[id] || null,
    createElement: tag => new Element(tag)
  };
}
function findButton(root, label) {
  return walk(root).find(node => node.tag === 'button' && node.textContent === label);
}
function submitForm(form) {
  form.events.submit({ preventDefault() {} });
}

// ---- operatör paneli
{
  const doc = makeDocument(['yaghane', 'mode-switch', 'mode-tezgah', 'mode-yaghane', 'ledger', 'operations', 'tezgah-heading']);
  const posted = [];
  const channel = { postMessage: message => posted.push(structuredClone(message)), onmessage: null };
  const reads = [];
  const commands = [];
  let clock = 1000000;
  const app = {
    commands: new Map(),
    canWrite: () => true,
    async operation(op, args) {
      reads.push([op, args]);
      if (op === 'yaghane_pano') {
        return structuredClone(pano);
      }
      return { tarih: '2026-12-04', paraKasasi: { nakitTl: '1000.00', ibanTl: '500.00', posTl: '250.00', totalTl: '1750.00' }, hakYagKasasi: { hakYagLitre: '42.50' } };
    },
    async command(type, fields) {
      commands.push([type, fields]);
      return 'k' + commands.length;
    }
  };
  const opened = [];
  const panel = new YaghanePanel(doc, app, {
    now: () => clock,
    channel,
    nav: {},
    openWindow: (...args) => opened.push(args)
  });
  check(panel.serialButton.hidden, 'Web Serial yoksa kantar düğmesi gizli');
  // İş Emri #05: telefon yağhane desteği + "mill" rolü bildirdi (app.js publish → yaghane: true).
  const state = { state: 'bagli', approved: true, writable: true, stale: false, locked: false, data: null, yaghane: true };
  panel.state(state);
  check(!doc.map['mode-switch'].hidden, 'bağlantıdan sonra mod seçici görünür');
  for (let i = 0; i < 5; i++) {
    await pause();
  }
  check(!doc.map.yaghane.hidden && panel.mode === 'yaghane', 'mill rolünde Yağhane Kantar kendiliğinden açılır');
  equal(reads.map(r => r[0]), ['yaghane_pano', 'yaghane_ozet'], 'kendiliğinden açılışta pano ve özet istenir');
  panel.setMode('tezgah');
  reads.length = 0;
  posted.length = 0;
  clock += REFRESH_MS;
  check(doc.map.yaghane.hidden, 'kullanıcı Tezgâh görünümüne geçebilir');
  check(!doc.map['tezgah-heading'].hidden, 'Tezgâh başlığı geri gelir');
  panel.state(state);
  check(panel.mode === 'tezgah', 'kendiliğinden açılış bağlantı başına bir kez; seçim korunur');
  panel.poll();
  await pause();
  equal(reads.length, 0, 'Tezgâh modunda ve TV yokken yağhane verisi çekilmez');
  panel.setMode('yaghane');
  for (let i = 0; i < 5; i++) {
    await pause();
  }
  check(!doc.map.yaghane.hidden, 'Yağhane modu açıldı');
  check(doc.map.ledger.hidden && doc.map.operations.hidden && doc.map['tezgah-heading'].hidden, 'Tezgâh alanları gizlendi');
  equal(doc.map['mode-yaghane'].attributes['aria-pressed'], 'true', 'seçili mod işaretli');
  equal(reads.map(r => r[0]), ['yaghane_pano', 'yaghane_ozet'], 'pano ve özet telefondan istendi');
  equal(reads[0][1], { baslik: DEFAULT_TITLE }, 'TV başlığı pano isteğine gider');
  const text = allText(doc.map.yaghane);
  check(text.includes('Hasan Demir') && text.includes('35XYZ99') && text.includes('Havuz 14'), 'plaka ve etiket operatör ekranında görünür');
  check(text.includes('1.750,00 ₺') && text.includes('Nakit 1.000,00 ₺ · IBAN 500,00 ₺ · POS 250,00 ₺'), 'para kasası kırılımı');
  check(text.includes('42,5 lt'), 'hak yağ kasası');
  check(text.includes('1 kişi') && text.includes('1.200 kg net'), 'sırada bekleyen özet');
  check(!text.includes('Teslim Edilen'), 'teslim edilen fiş listelenmez');
  check(!text.includes(PHONE), 'telefon numarası ekranda yok');
  equal(posted.length, 1, 'pano gelince TV kanalına yayın yapılır');

  // 1. tartım formu
  const firstCard = walk(doc.map.yaghane).find(node => node.tag === 'form');
  panel.first.plate.value = '34 abc 123';
  panel.first.producer.value = 'Mehmet Öz';
  panel.first.type.value = 'BOX';
  panel.first.label.value = 'Havuz 14';
  panel.first.count.value = '20';
  panel.first.gross.value = '14.520';
  submitForm(firstCard);
  await pause();
  equal(commands.at(-1), ['kantar_ilk_tartim', { plaka: '34 abc 123', uretici: 'Mehmet Öz', kap_tipi: 'BOX', brut_kg: '14520', kap_etiket: 'Havuz 14', kap_adet: 20 }], '1. tartım komutu');
  check(!('telefon' in commands.at(-1)[1]), 'web 1. tartımda telefon göndermez');
  panel.result({ id: 'k1', durum: 'tamam', hata: '', ozet: { mesaj: '34ABC123 · Mehmet Öz · brüt 14.520 kg 1. tartım kaydedildi.' } });
  equal(panel.first.plate.value, '', 'başarılı 1. tartımdan sonra form temizlenir');
  check(panel.message.textContent.includes('kaydedildi'), 'telefonun mesajı gösterilir');
  equal(firstWeighingFields({
    plate: { value: '35XY1' }, producer: { value: 'A' }, type: { value: 'CUVAL' }, label: { value: ' ' }, count: { value: '' }, gross: { value: '100,5' }, note: { value: '' }
  }), { plaka: '35XY1', uretici: 'A', kap_tipi: 'CUVAL', brut_kg: '100.5' }, 'boş isteğe bağlı alanlar gönderilmez');
  assert.throws(() => firstWeighingFields({ plate: { value: '' }, producer: { value: 'A' }, type: { value: 'BOX' }, label: { value: '' }, count: { value: '' }, gross: { value: '1' }, note: { value: '' } }), /Plaka/);
  checks++;
  assert.throws(() => firstWeighingFields({ plate: { value: 'X' }, producer: { value: 'A' }, type: { value: 'BOX' }, label: { value: '' }, count: { value: '' }, gross: { value: '1.2.3' }, note: { value: '' } }));
  checks++;

  // 2. tartım: dara → net önizleme ve komut
  const scaleSection = walk(doc.map.yaghane).find(node => node.textContent === '2. tartım (dara → net)');
  scaleSection.events.click();
  await pause();
  check(!panel.editorBox.hidden, '2. tartım penceresi açıldı');
  const tareInput = walk(panel.editorBox).find(node => node.tag === 'input');
  tareInput.value = '10.000';
  tareInput.events.input();
  check(allText(panel.editorBox).includes('Net 4.520 kg · brüt 14.520 kg'), 'anlık net önizleme');
  submitForm(walk(panel.editorBox).find(node => node.tag === 'form'));
  await pause();
  equal(commands.at(-1), ['kantar_ikinci_tartim', { id: '4', dara_kg: '10000' }], '2. tartım komutu');
  panel.result({ id: 'k2', durum: 'tamam', ozet: { mesaj: 'tamam' } });
  check(panel.editorBox.hidden, 'başarıdan sonra pencere kapanır');

  // Ara tartım
  findButton(doc.map.yaghane, 'Ara tartım (parçalı)').events.click();
  await pause();
  const partInputs = walk(panel.editorBox).filter(node => node.tag === 'input');
  partInputs[0].value = '13.000';
  partInputs[0].events.input();
  check(allText(panel.editorBox).includes('Bu üreticinin neti 1.520 kg'), 'ara tartım net önizleme');
  partInputs[1].value = 'Zeynep Ak';
  partInputs[2].value = 'Havuz 15';
  submitForm(walk(panel.editorBox).find(node => node.tag === 'form'));
  await pause();
  equal(commands.at(-1), ['kantar_ara_tartim', { id: '4', yeni_agirlik_kg: '13000', sonraki_uretici: 'Zeynep Ak', sonraki_kap_tipi: 'DOKME', sonraki_kap_etiket: 'Havuz 15' }], 'ara tartım komutu');
  findButton(panel.editorBox, 'Vazgeç').events.click();
  await pause();
  check(panel.editorBox.hidden, 'Vazgeç pencereyi kapatır');

  // Üretim sırası satır aksiyonları
  findButton(doc.map.yaghane, 'Üretime al').events.click();
  await pause();
  equal(commands.at(-1), ['yaghane_uretime_al', { id: '1' }], 'üretime al komutu');
  findButton(doc.map.yaghane, 'Teslim edildi').events.click();
  await pause();
  equal(commands.at(-1), ['yaghane_teslim', { id: '2' }], 'teslim komutu yalnız hazır fişte');
  check(findButton(doc.map.yaghane, 'Tekrar anons'), 'anons edilmiş hazır fişte "Tekrar anons"');
  const readyButtons = walk(doc.map.yaghane).filter(node => node.tag === 'button' && node.textContent === 'Yağınız hazır / anons');
  readyButtons[0].events.click();
  await pause();
  const litre = walk(panel.editorBox).find(node => node.tag === 'input');
  litre.value = '182,5';
  submitForm(walk(panel.editorBox).find(node => node.tag === 'form'));
  await pause();
  equal(commands.at(-1)[0], 'yaghane_yag_hazir', 'yağ hazır komutu');
  equal(commands.at(-1)[1].yag_litre, '182.5', 'çıkan litre isteğe bağlı gönderilir');
  findButton(panel.editorBox, 'Vazgeç').events.click();
  walk(doc.map.yaghane).filter(node => node.textContent === 'Tahsilat / hak yağ')[0].events.click();
  await pause();
  const feeSelect = walk(panel.editorBox).find(node => node.tag === 'select');
  const feeInputs = walk(panel.editorBox).filter(node => node.tag === 'input');
  feeSelect.value = 'HAK_YAG';
  feeInputs[0].value = '12,5';
  submitForm(walk(panel.editorBox).find(node => node.tag === 'form'));
  await pause();
  equal(commands.at(-1)[0], 'yaghane_tahsilat', 'tahsilat komutu');
  equal(commands.at(-1)[1].kanal, 'HAK_YAG', 'hak yağ kanalı');
  equal(commands.at(-1)[1].hak_yag_litre, '12.5', 'hak yağ litresi');
  check(!('tutar_tl' in commands.at(-1)[1]), 'hak yağda tutar zorunlu değil');
  equal(feeFields({ id: '2', uretici: 'Fatma Kaya' }, 'POS', '1.250,00', ' '), { uretici: 'Fatma Kaya', kanal: 'POS', queue_id: '2', tutar_tl: '1250.00' }, 'POS tahsilatı');
  findButton(panel.editorBox, 'Vazgeç').events.click();
  const cancelButtons = walk(doc.map.yaghane).filter(node => node.tag === 'button' && node.textContent === 'İptal');
  cancelButtons[0].events.click();
  await pause();
  equal(commands.at(-1), ['yaghane_iptal', { id: '4' }], 'iptal komutu');
  panel.result({ id: 'k' + commands.length, durum: 'onay_bekleniyor' });
  check(panel.message.textContent.includes('Telefonda onay bekleniyor'), 'iptal telefon onayını bekler');
  panel.result({ id: 'yabanci', durum: 'tamam', ozet: { mesaj: 'Tezgâh alımı' } });
  check(panel.message.textContent.includes('Telefonda onay'), 'Tezgâh komut sonucu yağhane mesajını ezmez');

  // Kantar okuması → aktif kutu
  panel.showReading({ kg: 14480, stable: false, negative: false });
  assert.throws(() => panel.transfer(), /hareketli/);
  checks++;
  panel.showReading({ kg: -20, stable: true, negative: true });
  assert.throws(() => panel.transfer(), /eksi/);
  checks++;
  panel.showReading({ kg: 14480.5, stable: true, negative: false });
  panel.transfer();
  equal(panel.first.gross.value, '14480,5', 'sabit okuma brüt kutusuna aktarıldı');
  equal(scaleText(14520), '14520', 'tam kilo metni');

  // Yalnız görüntüleme yetkisi
  panel.state({ ...state, writable: false });
  check(panel.writeBox.hidden, 'görüntüleme yetkisinde formlar gizli');
  check(!findButton(doc.map.yaghane, 'Üretime al'), 'görüntüleme yetkisinde satır aksiyonu yok');
  panel.state(state);

  // TV ile canlı aktarım
  const before = posted.length;
  channel.onmessage({ data: { v: 1, type: 'hello' } });
  equal(posted.length, before + 1, 'TV hello mesajına son snapshot anında gönderilir');
  const message = posted.at(-1);
  equal(message.type, 'pano', 'yayın türü');
  const sent = JSON.stringify(message);
  for (const secret of [PHONE, PLATE, '35XYZ99', 'Havuz', 'plaka']) {
    check(!sent.includes(secret), 'yayına sızmadı: ' + secret);
  }
  reads.length = 0;
  panel.titleInput.value = 'Ege Yağhanesi';
  panel.titleInput.events.change();
  clock += 1000;
  panel.setMode('tezgah');
  check(!doc.map['tezgah-heading'].hidden && doc.map.yaghane.hidden, 'Tezgâh moduna dönüş');
  for (let i = 0; i < 5; i++) {
    await pause();
  }
  equal(reads.map(r => r[0]), ['yaghane_pano'], 'TV açıkken Tezgâh modunda da pano yenilenir (özet değil)');
  equal(reads[0][1], { baslik: 'Ege Yağhanesi' }, 'değişen TV başlığı');
  equal(posted.at(-1).data.millTitle, 'Ege Yağhanesi', 'başlık TV yayınında');
  reads.length = 0;
  clock += REFRESH_MS - 1;
  panel.poll();
  await pause();
  equal(reads.length, 0, 'yenileme aralığı dolmadan istek yok');
  clock += 40000;
  panel.poll();
  await pause();
  equal(reads.length, 0, 'TV 30 sn sessizse Tezgâh modunda pano çekilmez');
  panel.openTv();
  equal(opened[0][0], './tv.html', 'TV penceresi yerel sayfa');

  // Oturum kapanınca bellek silinir
  panel.setMode('yaghane');
  panel.wipe();
  for (let i = 0; i < 5; i++) {
    await pause();
  }
  reads.length = 0;
  check(panel.pano === null && panel.ozet === null && panel.mode === 'tezgah', 'oturum kapanınca yağhane verisi silinir (geç dönen istek dahil)');
  check(doc.map.yaghane.hidden, 'panel gizlenir');
  check(!allText(doc.map.yaghane).includes('Hasan Demir'), 'ekranda eski veri kalmaz');
  panel.state({ ...state, approved: false, stale: true });
  panel.poll();
  await pause();
  equal(reads.length, 0, 'bağlantı yokken istek yok');
  equal(groupTickets(pano.biletler).WEIGHING_1.map(t => t.id), ['4'], 'kantar grubu');
}

// ---- İş Emri #05: rol ve yetenek kilidi (gerçek app.js durum makinesi + gerçek panel)
{
  const LOCK_IDS = ['yaghane', 'mode-switch', 'mode-tezgah', 'mode-yaghane', 'ledger', 'operations', 'tezgah-heading'];
  const warnings = [];
  const realWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  const savedStorage = globalThis.localStorage;
  try {
    // Telefonun "onaylandi" paketini gerçek TezgahPage'e verir; yayınlanan görünüm durumunu döner.
    async function approvedState(extra) {
      const views = [];
      const page = new TezgahPage({ view: state => views.push(state) });
      page.session = 'oturum-1';
      await page.payload({ v: 1, type: 'onaylandi', session: 'oturum-1', permissions: ['tezgah.read', 'tezgah.write'], ...extra });
      return { page, state: views.at(-1) };
    }
    function harness(failWith = null) {
      const doc = makeDocument(LOCK_IDS);
      const reads = [];
      const app = {
        commands: new Map(),
        canWrite: () => true,
        async operation(op) {
          reads.push(op);
          if (failWith) {
            const error = new Error('Veri okunamadı. Telefonda bağlantıyı kontrol et.');
            error.code = failWith;
            throw error;
          }
          if (op === 'yaghane_pano') {
            return structuredClone(pano);
          }
          return { tarih: '2026-12-04', paraKasasi: { nakitTl: '0', ibanTl: '0', posTl: '0', totalTl: '0' }, hakYagKasasi: { hakYagLitre: '0' } };
        },
        async command() {
          return 'k1';
        }
      };
      const panel = new YaghanePanel(doc, app, { now: () => 5000000, channel: null, nav: {} });
      return { doc, reads, panel };
    }
    async function settle() {
      for (let i = 0; i < 6; i++) {
        await pause();
      }
    }
    function locked(h, label) {
      check(h.doc.map['mode-switch'].hidden, label + ': mod seçici gizli');
      check(h.panel.mode === 'tezgah' && h.doc.map.yaghane.hidden, label + ': görünüm Tezgâh');
      equal(h.reads.length, 0, label + ': yaghane_pano / yaghane_ozet çağrılmadı');
    }

    // capabilitiesFrom: eksik / yanlış tipte alan güvenli varsayılana düşer.
    equal(capabilitiesFrom({}), { yaghaneDestek: false, rol: '' }, 'eski APK paketi: destek yok, rol boş');
    equal(capabilitiesFrom({ yaghane_destek: 'true', kullanici_rol: 5 }), { yaghaneDestek: false, rol: '' }, 'yanlış tipte alanlar kabul edilmez');
    equal(capabilitiesFrom({ yaghane_destek: true, kullanici_rol: 'mill' }), { yaghaneDestek: true, rol: 'mill' }, 'destek + mill okunur');

    // a) Eski APK: alanlar yok.
    {
      const { page, state } = await approvedState({});
      check(page.approved && state.approved && state.yaghane === false, 'a: eski APK bağlantısı açılır, yağhane izni yok');
      const h = harness();
      h.panel.state(state);
      h.panel.setMode('yaghane');
      h.panel.tvMessage({ v: 1, type: 'hello' });
      h.panel.poll();
      await settle();
      locked(h, 'a (eski APK, TV açık)');
    }

    // b) Destek var, rol "trader".
    {
      const { state } = await approvedState({ yaghane_destek: true, kullanici_rol: 'trader' });
      equal(state.yaghane, false, 'b: trader rolünde yağhane izni yok');
      const h = harness();
      h.panel.state(state);
      h.panel.setMode('yaghane');
      h.panel.tvMessage({ v: 1, type: 'hello' });
      await settle();
      locked(h, 'b (trader)');
    }

    // c) Destek var, rol "mill": seçici görünür, Yağhane Kantar kendiliğinden açılır, Tezgâh'a geçilebilir.
    {
      const { page, state } = await approvedState({ yaghane_destek: true, kullanici_rol: 'mill' });
      check(state.yaghane === true && page.yaghaneAllowed(), 'c: mill rolünde yağhane izni var');
      const h = harness();
      h.panel.state(state);
      await settle();
      check(!h.doc.map['mode-switch'].hidden, 'c: mod seçici görünür');
      check(h.panel.mode === 'yaghane' && !h.doc.map.yaghane.hidden, 'c: Yağhane Kantar kendiliğinden açıldı');
      equal(h.reads, ['yaghane_pano', 'yaghane_ozet'], 'c: pano ve özet okundu');
      h.panel.setMode('tezgah');
      h.panel.state(state);
      check(h.panel.mode === 'tezgah' && h.doc.map.yaghane.hidden, 'c: kullanıcı Tezgâh\'a geçebildi');
      check(!h.doc.map['mode-switch'].hidden, 'c: Tezgâh\'tayken seçici görünür kalır');
      h.panel.setMode('yaghane');
      check(h.panel.mode === 'yaghane', 'c: tekrar Yağhane Kantar seçilebilir');
      page.wipe(false);
      h.panel.wipe();
      check(page.capabilities === null && !page.yaghaneAllowed(), 'c: oturum kapanınca yetenek bilgisi silinir');
    }

    // d) Eski "yaghane" tercihi (localStorage ve bellekte) varken trader bağlanıyor.
    {
      const stored = new Map([['zd-tezgah-mode', 'yaghane'], ['mode', 'yaghane'], ['yaghane', '1']]);
      globalThis.localStorage = {
        getItem: key => (stored.has(key) ? stored.get(key) : null),
        setItem: (key, value) => stored.set(key, String(value)),
        removeItem: key => stored.delete(key)
      };
      const { state } = await approvedState({ yaghane_destek: true, kullanici_rol: 'trader' });
      const h = harness();
      h.panel.mode = 'yaghane';
      h.panel.state(state);
      h.panel.poll();
      await settle();
      locked(h, 'd (eski yaghane tercihi + trader)');
      for (const file of ['web/tezgah/app.js', 'web/tezgah/js/yaghane-panel.js']) {
        check(!readFileSync(file, 'utf8').includes('localStorage'), 'd: ' + file + ' kalıcı görünüm tercihi okumaz');
      }
    }

    // e) Telefon yağhane okumasını tanımıyor (eski APK'nın "bilinmeyen okuma" yanıtı).
    {
      const { state } = await approvedState({ yaghane_destek: true, kullanici_rol: 'mill' });
      const h = harness('VERI_OKUNAMADI');
      const before = warnings.length;
      h.panel.state(state);
      await settle();
      equal(h.reads, ['yaghane_pano'], 'e: tek okuma denendi');
      check(h.panel.mode === 'tezgah' && h.doc.map.yaghane.hidden, 'e: Tezgâh görünümüne dönüldü');
      check(h.doc.map['mode-switch'].hidden, 'e: mod seçici gizlendi');
      check(!h.panel.message.textContent.includes('Veri okunamadı'), 'e: ekrana kırık hata basılmadı');
      equal(warnings.length - before, 1, 'e: konsola tek kısa uyarı');
      h.panel.state(state);
      h.panel.setMode('yaghane');
      h.panel.tvMessage({ v: 1, type: 'hello' });
      await settle();
      equal(h.reads.length, 1, 'e: aynı bağlantıda yeniden yağhane okuması yapılmaz');
      h.panel.wipe();
      h.panel.state(state);
      await settle();
      equal(h.reads.length, 2, 'e: yeni bağlantıda yeniden denenir');
    }

    // Başarılı ilk okumadan sonraki geçici hata paneli kapatmaz (yalnız mesaj).
    {
      const { state } = await approvedState({ yaghane_destek: true, kullanici_rol: 'mill' });
      const h = harness();
      h.panel.state(state);
      await settle();
      h.panel.app.operation = async () => {
        const error = new Error('Veri okunamadı. Telefonda bağlantıyı kontrol et.');
        error.code = 'VERI_OKUNAMADI';
        throw error;
      };
      await h.panel.refresh();
      check(h.panel.mode === 'yaghane' && !h.doc.map['mode-switch'].hidden, 'çalışan yağhanede geçici hata Tezgâh\'a atmaz');
      check(h.panel.message.textContent.includes('Veri okunamadı'), 'geçici hata mesaj olarak gösterilir');
    }
  } finally {
    console.warn = realWarn;
    globalThis.localStorage = savedStorage;
  }
}

// ---- TV ekranı
{
  const ids = ['tv-root', 'tv-title', 'tv-clock', 'tv-date', 'tv-sound', 'tv-full', 'tv-wait', 'tv-banner', 'tv-banner-name', 'tv-hero-name', 'tv-hero-kg', 'tv-hero-no', 'tv-ready', 'tv-ready-list', 'tv-ready-empty', 'tv-rows', 'tv-table-box', 'tv-page', 'tv-empty', 'tv-count', 'tv-total', 'tv-scale'];
  const doc = makeDocument(ids);
  doc.map['tv-banner'].hidden = true;
  let clock = Date.parse('2026-12-04T10:00:00+03:00');
  const spoken = [];
  const synth = { speak: utterance => spoken.push(utterance), getVoices: () => [{ lang: 'en-US' }, { lang: 'tr-TR', name: 'Türkçe' }] };
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
  const tones = [];
  const audio = {
    currentTime: 0,
    destination: {},
    resume: async () => {},
    createOscillator: () => ({ type: '', frequency: {}, connect() {}, start(at) { tones.push(at); }, stop() {} }),
    createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} })
  };
  const hellos = [];
  const board = new TvBoard(doc, { now: () => clock, channel: { postMessage: m => hellos.push(m) }, audio: () => audio, synth });
  board.hello();
  equal(hellos, [{ v: 1, type: 'hello' }], 'TV açılınca hello gönderir');
  board.tick();
  check(!doc.map['tv-wait'].hidden, 'veri gelmeden "Veri bekleniyor"');
  check(doc.map['tv-clock'].textContent.includes('10'), 'canlı saat');
  board.unlockSound();
  equal(tones.length, 2, 'test zili iki nota');
  equal(spoken[0].lang, 'tr-TR', 'Türkçe ses');
  equal(spoken[0].voice.lang, 'tr-TR', 'Türkçe ses seçildi');
  spoken.length = 0;
  tones.length = 0;
  const first = tvSnapshot(pano);
  board.receive({ v: 1, type: 'pano', data: first });
  board.tick();
  check(doc.map['tv-wait'].hidden, 'veri gelince bekleme göstergesi kalkar');
  equal(spoken.length, 0, 'ilk yüklemede eski anons okunmaz');
  check(doc.map['tv-banner'].hidden, 'ilk yüklemede şerit yok');
  equal(doc.map['tv-hero-name'].textContent, 'Hasan Demir', 'hero: sıkımdaki tam ad');
  equal(doc.map['tv-hero-kg'].textContent, 'NET 2.000 kg', 'hero: net kg');
  equal(doc.map['tv-hero-no'].textContent, 'Sıra No 3', 'hero: sıra no');
  check(allText(doc.map['tv-ready-list']).includes('Fatma Kaya'), 'yağı hazır şeridi');
  const table = allText(doc.map['tv-rows']);
  check(table.includes('Ahmet Yılmaz') && table.includes('1.200 kg'), 'ana tablo net kg');
  check(table.includes('Kantarda · brüt 14.520 kg'), 'kantardaki araç brüt bilgisi');
  const screen = ids.map(id => allText(doc.map[id])).join(' ');
  for (const secret of [PHONE, PLATE, '35XYZ99', 'Havuz']) {
    check(!screen.includes(secret), 'TV ekranında yok: ' + secret);
  }
  equal(doc.map['tv-count'].textContent, '1', 'alt bant: bekleyen sayısı');
  equal(doc.map['tv-total'].textContent, '1.200 kg', 'alt bant: toplam net');
  const next = structuredClone(first);
  next.readyList.push({ ...next.queuedList[0], announceSeq: 1 });
  next.queuedList = [];
  board.receive({ v: 1, type: 'pano', data: next });
  board.tick();
  equal(spoken.map(u => u.text), ['Sayın Ahmet Yılmaz, yağınız hazırdır.'], 'yeni anons sesli okunur');
  equal(tones.length, 2, 'anons öncesi iki notalı zil');
  check(!doc.map['tv-banner'].hidden, 'şerit görünür');
  equal(doc.map['tv-banner-name'].textContent, 'YAĞINIZ HAZIR · Ahmet Yılmaz', 'şerit metni');
  board.receive({ v: 1, type: 'pano', data: next });
  board.tick();
  equal(spoken.length, 1, 'aynı snapshot tekrar okunmaz');
  clock += BANNER_MS;
  board.tick();
  check(doc.map['tv-banner'].hidden, '8 saniye sonra şerit kapanır');
  board.receive({ v: 1, type: 'bilinmeyen', data: next });
  board.receive(null);
  equal(spoken.length, 1, 'bilinmeyen mesaj yok sayılır');
  clock += STALE_MS + 1;
  board.tick();
  check(!doc.map['tv-wait'].hidden, '30 sn güncelleme yoksa "Veri bekleniyor"');
  playChime(null);
  check(true, 'ses bağlamı yokken zil sessizce atlanır');
  equal(CHANNEL, 'zd-yaghane-tv', 'BroadcastChannel adı');
  // Sığmayan liste: 25 satır, sayfa başına 10 → 3 sayfa, 9 sn'de bir çevrilir.
  const many = structuredClone(first);
  many.queuedList = Array.from({ length: 25 }, (_, i) => ({ ...first.queuedList[0], ticketNo: 100 + i, name: 'Üretici ' + (i + 1) }));
  board.receive({ v: 1, type: 'pano', data: many });
  equal(doc.map['tv-page'].textContent, 'Sayfa 1 / 3', 'uzun liste sayfalara bölünür');
  equal(doc.map['tv-rows'].children.length, 10, 'sayfa başına 10 satır');
  clock += 9000;
  board.tick();
  equal(doc.map['tv-page'].textContent, 'Sayfa 2 / 3', 'sayfa kendiliğinden çevrilir');
  check(allText(doc.map['tv-rows']).includes('Üretici 11'), 'ikinci sayfa satırları');
  board.receive({ v: 1, type: 'pano', data: first });
  clock += 9000;
  board.tick();
  equal(doc.map['tv-page'].textContent, '', 'tek sayfada sayfa yazısı yok, tablo sabit');
}

console.log(`PASS ${checks} yağhane web: kantar ayrıştırıcı / TV anons / veri süzgeci / CSP / panel (host simülasyonu; gerçek tarayıcı, kantar ve ses donanımı değil)`);
