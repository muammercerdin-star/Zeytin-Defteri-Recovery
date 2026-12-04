// Bekleme salonu TV panosu. Veri telefondan değil, aynı tarayıcıdaki kantar penceresinden
// BroadcastChannel ile gelir. TV'ye yalnız beyaz listedeki alanlar geçer: telefon ve plaka asla.

export const CHANNEL = 'zd-yaghane-tv';
export const DEFAULT_TITLE = 'Zeytin Defteri · Üretim Sırası';
export const STALE_MS = 30000;
export const BANNER_MS = 8000;
const MAX_ITEMS = 300;

function text(value, max = 100) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

function number(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) {
    return 0;
  }
  return n;
}

function whole(value) {
  return Math.floor(number(value));
}

/** TV satırı: yalnız sıra no, ad, geliş tipi, kilo, litre ve anons sayacı. */
export function cleanItem(item) {
  if (!item || typeof item !== 'object') {
    return null;
  }
  const row = {
    ticketNo: whole(item.ticketNo),
    name: text(item.name),
    containerType: text(item.containerType, 10),
    netKg: number(item.netKg),
    oilLitre: number(item.oilLitre),
    announceSeq: whole(item.announceSeq)
  };
  if (item.grossKg !== undefined) {
    row.grossKg = number(item.grossKg);
  }
  return row;
}

function cleanList(list) {
  if (!Array.isArray(list)) {
    return [];
  }
  const out = [];
  for (const item of list.slice(0, MAX_ITEMS)) {
    const row = cleanItem(item);
    if (row) {
      out.push(row);
    }
  }
  return out;
}

/** TV verisini beyaz listeden yeniden kurar (gönderen ve alan pencere ikisi de uygular). */
export function cleanTv(tv) {
  const source = tv && typeof tv === 'object' ? tv : {};
  const pressing = source.pressing ? cleanItem(source.pressing) : null;
  return {
    millTitle: text(source.millTitle, 80) || DEFAULT_TITLE,
    date: /^\d{4}-\d{2}-\d{2}$/.test(source.date) ? source.date : '',
    pressing,
    readyList: cleanList(source.readyList),
    queuedList: cleanList(source.queuedList),
    weighing1List: cleanList(source.weighing1List),
    totalQueuedNetKg: number(source.totalQueuedNetKg)
  };
}

/**
 * yaghane_pano cevabından TV verisini üretir. Kantardaki araçların brüt kilosu, sıra numarasıyla
 * kantar biletlerinden yalnız sayı olarak alınır; biletlerin plaka/etiket alanları kopyalanmaz.
 */
export function tvSnapshot(pano, title = '') {
  const tv = cleanTv(pano?.tv);
  const custom = text(title, 80);
  if (custom) {
    tv.millTitle = custom;
  }
  const gross = new Map();
  for (const ticket of Array.isArray(pano?.biletler) ? pano.biletler : []) {
    if (ticket && ticket.durum === 'WEIGHING_1') {
      gross.set(whole(ticket.sira), number(ticket.brutKg));
    }
  }
  for (const row of tv.weighing1List) {
    if (gross.has(row.ticketNo)) {
      row.grossKg = gross.get(row.ticketNo);
    }
  }
  return tv;
}

function key(date, item) {
  return (date || '-') + '#' + item.ticketNo;
}

function allItems(snapshot) {
  const list = [];
  if (snapshot.pressing) {
    list.push(snapshot.pressing);
  }
  list.push(...snapshot.readyList, ...snapshot.queuedList, ...snapshot.weighing1List);
  return list;
}

/**
 * Yeni anonsları toplar. prevMap null ise ilk açılıştır: sayaçlar yalnız ezberlenir, geçmiş okunmaz.
 * Dönüş: { map, announcements } — map yeni bir Map'tir, prevMap değiştirilmez.
 */
export function collectNewAnnouncements(prevMap, nextSnapshot) {
  const snapshot = cleanTv(nextSnapshot);
  const first = !(prevMap instanceof Map);
  const map = first ? new Map() : new Map(prevMap);
  const announcements = [];
  for (const item of allItems(snapshot)) {
    const id = key(snapshot.date, item);
    const before = first ? undefined : prevMap.get(id);
    const seq = item.announceSeq;
    if (!first && seq > 0 && (before === undefined || seq > before)) {
      announcements.push({ ticketNo: item.ticketNo, name: item.name, seq });
    }
    const keep = before === undefined ? seq : Math.max(before, seq);
    map.set(id, keep);
  }
  return { map, announcements };
}

/** Sesli anons metni. */
export function announcementText(name) {
  const who = text(name) || 'üreticimiz';
  return 'Sayın ' + who + ', yağınız hazırdır.';
}

/** Tabloyu sayfalara böler; sayfa sırası döner. */
export function pageRows(rows, perPage, pageIndex) {
  const size = Math.max(1, Math.floor(perPage) || 1);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = ((Math.floor(pageIndex) % pages) + pages) % pages;
  return { rows: rows.slice(page * size, page * size + size), page, pages };
}

export function formatKg(value) {
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(number(value));
}

// ------------------------------------------------------------------ ses

/** Harici dosya olmadan iki notalı yumuşak zil. */
export function playChime(context) {
  if (!context) {
    return;
  }
  const start = context.currentTime + 0.05;
  const notes = [[784, 0], [587.33, 0.42]];
  for (const [frequency, offset] of notes) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.35, start + offset + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.9);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start + offset);
    oscillator.stop(start + offset + 1);
  }
}

function turkishVoice(synth) {
  const voices = synth.getVoices ? synth.getVoices() : [];
  return voices.find(voice => /^tr(-|_|$)/i.test(voice.lang)) || null;
}

export function speak(synth, message, Utterance = globalThis.SpeechSynthesisUtterance) {
  if (!synth || typeof Utterance !== 'function') {
    return;
  }
  const utterance = new Utterance(message);
  utterance.lang = 'tr-TR';
  utterance.rate = 0.92;
  const voice = turkishVoice(synth);
  if (voice) {
    utterance.voice = voice;
  }
  synth.speak(utterance);
}

// ------------------------------------------------------------------ ekran

export class TvBoard {
  constructor(document, { now = () => Date.now(), channel = null, audio = null, synth = null } = {}) {
    this.document = document;
    this.now = now;
    this.channel = channel;
    this.audioFactory = audio;
    this.synth = synth;
    this.audio = null;
    this.snapshot = null;
    this.seqs = null;
    this.lastAt = 0;
    this.page = 0;
    this.pages = 1;
    this.pageAt = 0;
    this.queue = [];
    this.bannerUntil = 0;
    this.idleAt = now();
  }

  byId(id) {
    return this.document.getElementById(id);
  }

  element(tag, value = '', className = '') {
    const node = this.document.createElement(tag);
    node.textContent = value;
    node.className = className;
    return node;
  }

  hello() {
    this.channel?.postMessage({ v: 1, type: 'hello' });
  }

  receive(message) {
    if (!message || message.v !== 1 || message.type !== 'pano') {
      return;
    }
    const snapshot = cleanTv(message.data);
    const result = collectNewAnnouncements(this.seqs, snapshot);
    this.seqs = result.map;
    this.snapshot = snapshot;
    this.lastAt = this.now();
    for (const item of result.announcements) {
      this.queue.push(item);
    }
    this.render();
  }

  unlockSound() {
    if (!this.audio && this.audioFactory) {
      this.audio = this.audioFactory();
    }
    void this.audio?.resume?.();
    playChime(this.audio);
    speak(this.synth, 'Ses açık. Duyurular bu ekrandan okunacak.');
    this.byId('tv-sound').textContent = 'Ses açık · Test et';
  }

  announce(item) {
    playChime(this.audio);
    speak(this.synth, announcementText(item.name));
    this.byId('tv-banner-name').textContent = 'YAĞINIZ HAZIR · ' + (item.name || 'Sıra ' + item.ticketNo);
    this.byId('tv-banner').hidden = false;
    this.bannerUntil = this.now() + BANNER_MS;
  }

  tick() {
    const now = this.now();
    this.renderClock(now);
    const waiting = !this.lastAt || now - this.lastAt > STALE_MS;
    this.byId('tv-wait').hidden = !waiting;
    if (this.bannerUntil && now >= this.bannerUntil) {
      this.bannerUntil = 0;
      this.byId('tv-banner').hidden = true;
    }
    if (!this.bannerUntil && this.queue.length) {
      this.announce(this.queue.shift());
    }
    if (now - this.pageAt >= 9000) {
      this.pageAt = now;
      // Tek sayfada tablo yerinde durur; yalnız sığmayan listede sayfa çevrilir.
      if (this.pages > 1) {
        this.page++;
        this.renderTable();
      }
    }
    this.document.body?.classList.toggle('idle', now - this.idleAt > 4000);
  }

  renderClock(now) {
    const date = new Date(now);
    this.byId('tv-clock').textContent = new Intl.DateTimeFormat('tr-TR', {
      hour: '2-digit', minute: '2-digit'
    }).format(date);
    this.byId('tv-date').textContent = new Intl.DateTimeFormat('tr-TR', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    }).format(date);
  }

  render() {
    const s = this.snapshot;
    if (!s) {
      return;
    }
    this.byId('tv-title').textContent = s.millTitle;
    this.document.title = s.millTitle + ' · TV';
    const pressing = s.pressing;
    this.byId('tv-hero-name').textContent = pressing ? pressing.name : 'Sıkımda kimse yok';
    this.byId('tv-hero-kg').textContent = pressing ? 'NET ' + formatKg(pressing.netKg) + ' kg' : '';
    this.byId('tv-hero-no').textContent = pressing ? 'Sıra No ' + pressing.ticketNo : '';
    const ready = this.byId('tv-ready-list');
    ready.replaceChildren();
    for (const item of s.readyList) {
      const chip = this.element('li', '', 'tv-ready-item');
      chip.append(this.element('span', String(item.ticketNo), 'tv-ready-no'));
      chip.append(this.element('strong', item.name));
      ready.append(chip);
    }
    this.byId('tv-ready').classList.toggle('empty', s.readyList.length === 0);
    this.byId('tv-ready-empty').hidden = s.readyList.length !== 0;
    const waiting = s.queuedList.length + s.weighing1List.length;
    this.byId('tv-count').textContent = String(s.queuedList.length);
    this.byId('tv-total').textContent = formatKg(s.totalQueuedNetKg) + ' kg';
    this.byId('tv-scale').textContent = String(s.weighing1List.length);
    this.byId('tv-empty').hidden = waiting !== 0;
    this.renderTable();
  }

  rows() {
    const s = this.snapshot;
    if (!s) {
      return [];
    }
    const queued = s.queuedList.map(item => ({ item, state: 'sira' }));
    const scale = s.weighing1List.map(item => ({ item, state: 'kantar' }));
    return [...queued, ...scale];
  }

  perPage() {
    const box = this.byId('tv-table-box');
    const height = box?.clientHeight || 0;
    if (!height) {
      return 10;
    }
    return Math.max(3, Math.floor((height - 70) / 74));
  }

  renderTable() {
    const body = this.byId('tv-rows');
    if (!body) {
      return;
    }
    const view = pageRows(this.rows(), this.perPage(), this.page);
    this.page = view.page;
    this.pages = view.pages;
    body.replaceChildren();
    for (const { item, state } of view.rows) {
      const row = this.element('tr', '', state === 'kantar' ? 'tv-row scale' : 'tv-row');
      row.append(this.element('td', String(item.ticketNo), 'tv-no'));
      row.append(this.element('td', item.name, 'tv-name'));
      const weight = state === 'kantar'
        ? 'Kantarda' + (item.grossKg ? ' · brüt ' + formatKg(item.grossKg) + ' kg' : '')
        : formatKg(item.netKg) + ' kg';
      row.append(this.element('td', weight, 'tv-kg'));
      body.append(row);
    }
    body.classList.remove('fade');
    void body.offsetWidth;
    body.classList.add('fade');
    this.byId('tv-page').textContent = view.pages > 1 ? 'Sayfa ' + (view.page + 1) + ' / ' + view.pages : '';
  }
}

export function bootTv(document) {
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;
  const AudioType = globalThis.AudioContext || globalThis.webkitAudioContext;
  const board = new TvBoard(document, {
    channel,
    audio: AudioType ? () => new AudioType() : null,
    synth: globalThis.speechSynthesis || null
  });
  if (channel) {
    channel.onmessage = event => board.receive(event.data);
  }
  document.getElementById('tv-sound').addEventListener('click', () => board.unlockSound());
  document.getElementById('tv-full').addEventListener('click', () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
  });
  for (const name of ['pointermove', 'pointerdown', 'keydown']) {
    document.addEventListener(name, () => {
      board.idleAt = Date.now();
    }, { passive: true });
  }
  board.hello();
  board.tick();
  setInterval(() => board.tick(), 1000);
  // Kantar penceresi TV'nin hâlâ açık olduğunu bilsin; son veriyi yeniden istemek için de kullanılır.
  setInterval(() => board.hello(), 10000);
  return board;
}

if (typeof document !== 'undefined' && document.getElementById('tv-root')) {
  bootTv(document);
}
