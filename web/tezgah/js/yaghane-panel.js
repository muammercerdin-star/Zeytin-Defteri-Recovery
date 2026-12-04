// Yağhane Kantar Paneli: kantar odasındaki bilgisayarın operatör ekranı.
// Bütün kayıtlar telefona gider ve telefonda doğrulanır; bu modül kalıcı saklama yapmaz.
// Telefon numarası web'e hiç gelmez; plaka yalnız bu operatör ekranında görünür, TV'ye geçmez.
import { decimal } from './operations.js';
import { CHANNEL, DEFAULT_TITLE, tvSnapshot } from './yaghane-tv.js';
import { ScaleReader, serialSupported } from './scale-serial.js';

export const REFRESH_MS = 5000;
export const TV_ALIVE_MS = 30000;

/**
 * Eski APK'nın yağhane okumasına verdiği yanıtlar: bilinmeyen okuma ya da yetki hatası.
 * Bağlantıdaki ilk yağhane okuması bunlardan biriyle dönerse panel sessizce Tezgâh'a döner.
 */
export const UNSUPPORTED_CODES = new Set([
  'VERI_OKUNAMADI',
  'BILINMEYEN_OKUMA',
  'SALT_OKUNUR',
  'ONAY_GEREKLI',
  'YETKI_YOK',
  'GECERSIZ_ISTEK'
]);

export function unsupportedRead(error) {
  return !!error && UNSUPPORTED_CODES.has(error.code);
}

const TYPES = [['DOKME', 'Dökme'], ['BOX', 'Box'], ['CUVAL', 'Çuval']];
const CHANNELS = [['NAKIT', 'Nakit'], ['IBAN', 'IBAN'], ['POS', 'POS'], ['HAK_YAG', 'Hak yağ (lt)']];
const TYPE_LABEL = { DOKME: 'Dökme', BOX: 'Box', CUVAL: 'Çuval' };
const GROUPS = [
  ['PRESSING', 'Sıkımda'],
  ['QUEUED', 'Sırada'],
  ['READY', 'Yağı hazır']
];

export function formatKg(value) {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(safe) + ' kg';
}

export function formatTl(value) {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(safe) + ' ₺';
}

export function formatLt(value) {
  const n = Number(value);
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(safe) + ' lt';
}

/** Kantar okumasını Türkçe sayı kutusuna yazılacak metne çevirir (14520.5 → "14520,5"). */
export function scaleText(kg) {
  return String(Math.round(Number(kg) * 10) / 10).replace('.', ',');
}

/** Boş isteğe bağlı metin alanı komuta hiç yazılmaz. */
function optionalText(fields, key, input) {
  const value = input.value.trim();
  if (value) {
    fields[key] = value;
  }
}

/** Boş isteğe bağlı adet alanı komuta hiç yazılmaz; doluysa tam sayı olmalı. */
function optionalCount(fields, key, input) {
  const value = input.value.trim();
  if (!value) {
    return;
  }
  fields[key] = Number(decimal(value, 0));
}

/** 1. tartım komut alanları (telefon numarası web'den gönderilmez). */
export function firstWeighingFields(form) {
  const fields = {
    plaka: form.plate.value.trim(),
    uretici: form.producer.value.trim(),
    kap_tipi: form.type.value,
    brut_kg: decimal(form.gross.value, 1)
  };
  if (!fields.plaka) {
    throw new Error('Plakayı yazın.');
  }
  if (!fields.uretici) {
    throw new Error('Üretici adını yazın.');
  }
  optionalText(fields, 'kap_etiket', form.label);
  optionalCount(fields, 'kap_adet', form.count);
  optionalText(fields, 'not', form.note);
  return fields;
}

/** Tahsilat komut alanları; Hak yağ kanalında litre, diğerlerinde tutar zorunlu. */
export function feeFields(ticket, channel, amountText, noteText) {
  const fields = { uretici: ticket.uretici, kanal: channel, queue_id: ticket.id };
  if (channel === 'HAK_YAG') {
    fields.hak_yag_litre = decimal(amountText, 2);
  } else {
    fields.tutar_tl = decimal(amountText, 2);
  }
  const note = noteText.trim();
  if (note) {
    fields.not = note;
  }
  return fields;
}

/** Bilet listesini duruma göre gruplar ve sıra numarasına göre dizer. */
export function groupTickets(tickets) {
  const groups = { WEIGHING_1: [], QUEUED: [], PRESSING: [], READY: [] };
  for (const ticket of Array.isArray(tickets) ? tickets : []) {
    if (groups[ticket?.durum]) {
      groups[ticket.durum].push(ticket);
    }
  }
  for (const list of Object.values(groups)) {
    list.sort((a, b) => Number(a.sira) - Number(b.sira));
  }
  return groups;
}

export class YaghanePanel {
  constructor(document, app, {
    now = () => Date.now(),
    channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null,
    nav = globalThis.navigator,
    openWindow = (url, name, features) => globalThis.open?.(url, name, features)
  } = {}) {
    this.document = document;
    this.app = app;
    this.now = now;
    this.channel = channel;
    this.openWindow = openWindow;
    this.mode = 'tezgah';
    // Rol/yetenek kilidi (İş Emri #05): Yağhane yalnız telefon izin verince açılır.
    this.autoOpened = false;
    this.blocked = false;
    this.proven = false;
    this.pano = null;
    this.ozet = null;
    this.fetchedAt = 0;
    this.dirty = false;
    this.loading = false;
    this.epoch = 0;
    this.tvSeenAt = 0;
    this.lastState = null;
    this.mine = new Map();
    this.editor = null;
    this.listKey = '';
    this.title = DEFAULT_TITLE;
    this.serialAvailable = serialSupported(nav);
    this.scale = new ScaleReader({
      nav,
      onReading: reading => this.showReading(reading),
      onState: state => this.scaleState(state)
    });
    this.reading = null;
    if (this.channel) {
      this.channel.onmessage = event => this.tvMessage(event.data);
    }
    this.root = document.getElementById('yaghane');
    if (this.root) {
      this.build();
    }
    this.bindSwitch();
  }

  // ---------------------------------------------------------------- DOM yardımcıları

  byId(id) {
    return this.document.getElementById(id);
  }

  element(tag, text = '', className = '') {
    const node = this.document.createElement(tag);
    node.textContent = text;
    node.className = className;
    return node;
  }

  button(parent, text, action, className = 'quiet') {
    const node = this.element('button', text, className);
    node.type = 'button';
    node.addEventListener('click', () => this.safe(action));
    parent.append(node);
    return node;
  }

  input(parent, label, hint = '', numeric = false) {
    const wrapper = this.element('label', label);
    const node = this.element('input');
    node.autocomplete = 'off';
    node.maxLength = numeric ? 24 : 100;
    if (hint) {
      node.placeholder = hint;
    }
    if (numeric) {
      node.inputMode = 'decimal';
    }
    wrapper.append(node);
    parent.append(wrapper);
    return node;
  }

  select(parent, label, choices) {
    const wrapper = this.element('label', label);
    const node = this.element('select');
    for (const [value, text] of choices) {
      const option = this.element('option', text);
      option.value = value;
      node.append(option);
    }
    node.value = choices[0][0];
    wrapper.append(node);
    parent.append(wrapper);
    return node;
  }

  /** Kantar kilosu aktarılabilen kutu: odaklanınca "aktif kutu" olur. */
  weightInput(parent, label, name) {
    const node = this.input(parent, label, '', true);
    node.addEventListener('focus', () => this.activate(node, name));
    return node;
  }

  say(message) {
    if (this.message) {
      this.message.textContent = message;
    }
  }

  async safe(action) {
    const epoch = this.epoch;
    try {
      await action();
    } catch (error) {
      if (epoch === this.epoch) {
        this.say(error.message || 'İşlem tamamlanamadı.');
      }
    }
  }

  // ---------------------------------------------------------------- iskelet

  bindSwitch() {
    const tezgah = this.byId('mode-tezgah');
    const yaghane = this.byId('mode-yaghane');
    tezgah?.addEventListener('click', () => this.setMode('tezgah'));
    yaghane?.addEventListener('click', () => this.setMode('yaghane'));
  }

  build() {
    this.root.replaceChildren();
    const head = this.element('div', '', 'yg-head');
    const titleBox = this.element('div');
    titleBox.append(this.element('p', 'KANTAR ODASI', 'eyebrow'));
    titleBox.append(this.element('h1', 'Yağhane Kantar'));
    this.updated = this.element('p', '', 'subtitle');
    titleBox.append(this.updated);
    head.append(titleBox);
    const actions = this.element('div', '', 'yg-actions');
    this.button(actions, 'TV panosunu aç (yeni pencere)', () => this.openTv(), 'primary');
    this.serialButton = this.button(actions, 'Kantara bağlan (COM)', () => this.toggleScale());
    this.serialButton.hidden = !this.serialAvailable;
    this.button(actions, 'Yenile', () => this.refresh());
    head.append(actions);
    this.root.append(head);

    this.message = this.element('p', '', 'message');
    this.message.setAttribute('role', 'status');
    this.message.setAttribute('aria-live', 'polite');
    this.root.append(this.message);

    this.strip = this.element('div', '', 'yg-strip');
    this.root.append(this.strip);
    this.renderStrip();

    this.buildScale();

    this.layout = this.element('div', '', 'yg-layout');
    this.root.append(this.layout);
    this.writeBox = this.element('fieldset', '', 'write-fields yg-write');
    this.writeBox.disabled = true;
    this.layout.append(this.writeBox);
    this.buildFirst();
    this.buildEditor();
    this.buildTitle();
    this.lists = this.element('div', '', 'yg-lists');
    this.layout.append(this.lists);
    this.renderLists();
  }

  buildScale() {
    this.scaleBox = this.element('div', '', 'card yg-scale');
    this.scaleBox.hidden = true;
    this.scaleValue = this.element('strong', '— kg', 'yg-scale-value');
    this.scaleStatus = this.element('span', 'Kantar bağlı değil', 'yg-scale-status');
    this.scaleTarget = this.element('span', 'Aktif kutu: Brüt kg', 'yg-scale-target');
    this.scaleBox.append(this.scaleValue, this.scaleStatus, this.scaleTarget);
    this.button(this.scaleBox, 'Kiloyu aktif kutuya aktar', () => this.transfer(), 'primary');
    this.root.append(this.scaleBox);
  }

  buildFirst() {
    const card = this.element('section', '', 'card operation quick yg-first');
    card.append(this.element('h2', '1. Tartım · Brüt giriş'));
    const form = this.element('form', '', 'operation-form');
    const grid = this.element('div', '', 'form-grid');
    form.append(grid);
    const first = {};
    first.plate = this.input(grid, 'Plaka', '34 ABC 123');
    first.plate.maxLength = 20;
    first.producer = this.input(grid, 'Üretici adı', 'Ad soyad');
    first.type = this.select(grid, 'Geliş tipi', TYPES);
    first.label = this.input(grid, 'Yer / etiket (isteğe bağlı)', 'Havuz 14');
    first.count = this.input(grid, 'Adet (isteğe bağlı)', '0', true);
    first.gross = this.weightInput(grid, 'Brüt kg', 'Brüt kg');
    first.note = this.input(grid, 'Not (isteğe bağlı)');
    first.note.maxLength = 500;
    const submit = this.element('button', '1. tartımı telefona gönder', 'primary send');
    submit.type = 'submit';
    form.append(submit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      this.safe(async () => {
        const fields = firstWeighingFields(first);
        await this.send('kantar_ilk_tartim', fields, () => this.resetFirst());
      });
    });
    card.append(form);
    this.writeBox.append(card);
    this.first = first;
    this.activeWeight = first.gross;
  }

  resetFirst() {
    for (const key of ['plate', 'producer', 'label', 'count', 'gross', 'note']) {
      this.first[key].value = '';
    }
    this.first.type.value = 'DOKME';
    this.first.plate.focus?.();
  }

  buildEditor() {
    this.editorBox = this.element('section', '', 'card operation quick yg-editor');
    this.editorBox.hidden = true;
    this.writeBox.append(this.editorBox);
  }

  buildTitle() {
    const box = this.element('details', '', 'card operation yg-title');
    box.append(this.element('summary', 'TV başlığı'));
    const grid = this.element('div', '', 'form-grid');
    this.titleInput = this.input(grid, 'Bekleme salonu TV başlığı', DEFAULT_TITLE);
    this.titleInput.maxLength = 80;
    this.titleInput.value = this.title;
    this.titleInput.addEventListener('change', () => {
      this.title = this.titleInput.value.trim() || DEFAULT_TITLE;
      this.dirty = true;
    });
    box.append(grid);
    this.layout.append(box);
  }

  // ---------------------------------------------------------------- mod ve durum

  setMode(mode) {
    const wanted = mode === 'yaghane' ? 'yaghane' : 'tezgah';
    this.mode = wanted === 'yaghane' && this.allowed() ? 'yaghane' : 'tezgah';
    if (this.mode === 'yaghane') {
      this.dirty = true;
    }
    if (typeof this.app.publish === 'function') {
      // Ana sayfa yeniden çizilir: Tezgâh'a dönünce kasa defteri ve işlemler hemen görünür.
      this.app.publish();
    } else if (this.lastState) {
      this.state(this.lastState);
    }
    this.poll();
  }

  online() {
    const s = this.lastState;
    return !!s && s.approved && !s.stale && !s.locked;
  }

  tvAlive() {
    return this.tvSeenAt > 0 && this.now() - this.tvSeenAt < TV_ALIVE_MS;
  }

  /** Telefon yağhane desteği + "mill" rolü bildirdi ve okuma reddedilmedi mi? */
  allowed() {
    const s = this.lastState;
    if (!s || this.blocked) {
      return false;
    }
    return s.yaghane === true;
  }

  /** Ana sayfanın her yayınında çağrılır; mod görünürlüğünü uygular. */
  state(state) {
    this.lastState = state;
    const allowed = this.allowed();
    let opening = false;
    if (!allowed) {
      // Eski tercih (bellekte ya da başka yerde) yok sayılır: görünüm zorunlu Tezgâh.
      this.mode = 'tezgah';
    } else if (!this.autoOpened && this.online()) {
      this.autoOpened = true;
      this.mode = 'yaghane';
      this.dirty = true;
      opening = true;
    }
    const connected = state.approved || !!state.data || !!this.pano;
    const yaghane = this.mode === 'yaghane';
    const switcher = this.byId('mode-switch');
    if (switcher) {
      switcher.hidden = !connected || !allowed;
    }
    this.byId('mode-tezgah')?.setAttribute('aria-pressed', String(!yaghane));
    this.byId('mode-yaghane')?.setAttribute('aria-pressed', String(yaghane));
    if (yaghane) {
      for (const id of ['ledger', 'operations', 'tezgah-heading']) {
        const node = this.byId(id);
        if (node) {
          node.hidden = true;
        }
      }
    } else {
      const heading = this.byId('tezgah-heading');
      if (heading) {
        heading.hidden = false;
      }
    }
    if (!this.root) {
      return;
    }
    this.root.hidden = !yaghane || !connected;
    this.root.classList.toggle('stale', !!state.stale);
    this.writable = !!state.writable;
    this.writeBox.hidden = !this.writable;
    this.writeBox.disabled = !this.online() || this.app.commands.size >= 16;
    if (this.permissionShown !== this.writable) {
      this.permissionShown = this.writable;
      this.listKey = '';
      this.renderLists();
    }
    if (opening) {
      this.poll();
    }
  }

  /** Saniyede bir: gerekiyorsa telefondan yeni pano ve özet ister. */
  poll() {
    if (!this.online() || this.loading) {
      return;
    }
    if (!this.allowed()) {
      return;
    }
    const needed = this.mode === 'yaghane' || this.tvAlive();
    if (!needed) {
      return;
    }
    if (this.dirty || this.now() - this.fetchedAt >= REFRESH_MS) {
      void this.refresh();
    }
  }

  async refresh() {
    if (!this.online()) {
      throw new Error('Telefon bağlantısını bekleyin.');
    }
    if (this.loading || !this.allowed()) {
      return;
    }
    const epoch = this.epoch;
    this.loading = true;
    this.dirty = false;
    try {
      const withSummary = this.mode === 'yaghane';
      const pano = await this.app.operation('yaghane_pano', { baslik: this.title });
      const ozet = withSummary ? await this.app.operation('yaghane_ozet', {}) : this.ozet;
      if (epoch !== this.epoch) {
        return;
      }
      this.pano = pano;
      this.ozet = ozet;
      this.proven = true;
      this.fetchedAt = this.now();
      this.render();
      this.broadcast();
    } catch (error) {
      if (epoch === this.epoch && !this.proven && unsupportedRead(error)) {
        this.fallback(error);
      } else if (epoch === this.epoch) {
        this.fetchedAt = this.now();
        this.say(error.message || 'Yağhane verisi alınamadı.');
      }
    } finally {
      if (epoch === this.epoch) {
        this.loading = false;
      }
    }
  }

  /** Telefon yağhane okumasını tanımadı: ekrana hata basmadan Tezgâh'a dön, seçiciyi gizle. */
  fallback(error) {
    this.blocked = true;
    this.mode = 'tezgah';
    this.pano = null;
    this.ozet = null;
    this.fetchedAt = this.now();
    globalThis.console?.warn?.('Yağhane okuması desteklenmiyor; Tezgâh görünümüne dönüldü.', error.code);
    if (typeof this.app.publish === 'function') {
      this.app.publish();
    } else if (this.lastState) {
      this.state(this.lastState);
    }
  }

  /** Telefon "veri değişti" dediğinde. */
  changed() {
    this.dirty = true;
    this.poll();
  }

  /** Oturum kapandı / ekran kilitlendi: bellekteki iş verisi silinir. */
  wipe() {
    this.epoch++;
    this.loading = false;
    this.pano = null;
    this.ozet = null;
    this.fetchedAt = 0;
    this.mine.clear();
    this.editor = null;
    this.mode = 'tezgah';
    this.autoOpened = false;
    this.blocked = false;
    this.proven = false;
    this.listKey = '';
    if (this.root) {
      this.build();
      this.root.hidden = true;
    }
  }

  // ---------------------------------------------------------------- TV

  openTv() {
    this.openWindow('./tv.html', 'zd-yaghane-tv', 'popup=yes,width=1280,height=720');
    this.say('TV penceresini bekleme salonu ekranına sürükleyip "Tam ekran" düğmesine basın.');
  }

  tvMessage(message) {
    if (!message || message.v !== 1 || message.type !== 'hello') {
      return;
    }
    const wasAlive = this.tvAlive();
    this.tvSeenAt = this.now();
    if (this.pano) {
      this.broadcast();
    }
    if (!wasAlive) {
      this.poll();
    }
  }

  broadcast() {
    if (!this.channel || !this.pano) {
      return;
    }
    const data = tvSnapshot(this.pano, this.title);
    this.channel.postMessage({ v: 1, type: 'pano', at: this.now(), data });
  }

  // ---------------------------------------------------------------- kantar (COM)

  async toggleScale() {
    if (this.scale.port) {
      await this.scale.disconnect();
      return;
    }
    await this.scale.connect();
  }

  scaleState(state) {
    if (!this.scaleBox) {
      return;
    }
    const connected = state === 'bagli';
    this.scaleBox.hidden = !connected && !this.reading;
    this.serialButton.textContent = connected ? 'Kantar bağlantısını kes' : 'Kantara bağlan (COM)';
    if (!connected) {
      this.reading = null;
      this.scaleValue.textContent = '— kg';
      this.scaleStatus.textContent = state === 'koptu' ? 'Kantar bağlantısı koptu · elle girin' : 'Kantar bağlı değil';
      this.scaleBox.hidden = true;
    }
  }

  showReading(reading) {
    this.reading = reading;
    this.scaleBox.hidden = false;
    this.scaleValue.textContent = formatKg(reading.kg);
    let status = 'Durum bilinmiyor';
    if (reading.stable === true) {
      status = 'Sabit';
    }
    if (reading.stable === false) {
      status = 'Hareketli';
    }
    this.scaleStatus.textContent = status;
    this.scaleBox.classList.toggle('moving', reading.stable === false);
  }

  activate(input, name) {
    this.activeWeight = input;
    if (this.scaleTarget) {
      this.scaleTarget.textContent = 'Aktif kutu: ' + name;
    }
  }

  transfer() {
    const reading = this.reading;
    if (!reading) {
      throw new Error('Kantardan okuma gelmedi. Kiloyu elle yazın.');
    }
    if (reading.negative || reading.kg <= 0) {
      throw new Error('Kantar sıfır ya da eksi gösteriyor; aktarılmadı.');
    }
    if (reading.stable === false) {
      throw new Error('Kantar hareketli; sabitlenince aktarın.');
    }
    const target = this.activeWeight || this.first.gross;
    target.value = scaleText(reading.kg);
    target.dispatchEvent?.(new Event('input'));
    target.focus?.();
  }

  // ---------------------------------------------------------------- komutlar

  async send(type, fields, done = () => {}) {
    if (!this.app.canWrite()) {
      throw new Error('Bu bilgisayar yalnız görüntüleme yetkisine sahip.');
    }
    if (!this.online()) {
      throw new Error('Telefon bağlantısını bekleyin.');
    }
    this.say('Telefon işlemi doğruluyor…');
    const id = await this.app.command(type, fields);
    this.mine.set(id, { type, done });
    return id;
  }

  /** app.onCommand üzerinden gelen sonuç; yalnız bu panelin gönderdiği komutlar işlenir. */
  result(result) {
    const own = this.mine.get(result.id);
    if (!own) {
      return;
    }
    const waiting = result.durum === 'onay_bekleniyor';
    const message = waiting
      ? 'Telefonda onay bekleniyor · 60 saniye içinde onaylayın.'
      : result.hata || result.ozet?.mesaj || result.durum;
    this.say(message);
    if (['tamam', 'reddedildi', 'iptal'].includes(result.durum)) {
      this.mine.delete(result.id);
    }
    if (result.durum === 'tamam') {
      own.done(result);
      this.dirty = true;
      this.poll();
    }
  }

  ticket(id) {
    const list = Array.isArray(this.pano?.biletler) ? this.pano.biletler : [];
    return list.find(item => item.id === id) || null;
  }

  closeEditor() {
    this.editor = null;
    this.editorBox.hidden = true;
    this.editorBox.replaceChildren();
    this.activeWeight = this.first.gross;
    if (this.scaleTarget) {
      this.scaleTarget.textContent = 'Aktif kutu: Brüt kg';
    }
  }

  openEditor(kind, ticket) {
    this.editor = { kind, id: ticket.id };
    const box = this.editorBox;
    box.replaceChildren();
    box.hidden = false;
    const titles = {
      ara: 'Ara tartım (parçalı boşaltma)',
      ikinci: '2. tartım · dara → net',
      hazir: 'Yağınız hazır · anons',
      tahsilat: 'Tahsilat / hak yağ'
    };
    box.append(this.element('h2', titles[kind]));
    box.append(this.element('p', this.describe(ticket), 'pay-info'));
    const form = this.element('form', '', 'operation-form');
    const grid = this.element('div', '', 'form-grid');
    form.append(grid);
    box.append(form);
    const builders = {
      ara: () => this.partialForm(form, grid, ticket),
      ikinci: () => this.secondForm(form, grid, ticket),
      hazir: () => this.readyForm(form, grid, ticket),
      tahsilat: () => this.feeForm(form, grid, ticket)
    };
    builders[kind]();
    this.button(form, 'Vazgeç', () => this.closeEditor());
    box.scrollIntoView?.({ block: 'nearest' });
  }

  submitter(form, label, action) {
    const submit = this.element('button', label, 'primary send');
    submit.type = 'submit';
    form.append(submit);
    form.addEventListener('submit', event => {
      event.preventDefault();
      this.safe(action);
    });
  }

  netPreview(grid, ticket, input, label) {
    const preview = this.element('p', '', 'preview');
    grid.append(preview);
    const update = () => {
      const gross = Number(ticket.brutKg);
      let value = NaN;
      try {
        value = Number(decimal(input.value.trim() || '0', 1));
      } catch {
        value = NaN;
      }
      if (!Number.isFinite(value)) {
        preview.textContent = 'Sayıyı kontrol edin · Örnek: 1.140,5';
        preview.classList.toggle('warn', true);
        return;
      }
      const net = Math.round((gross - value) * 10) / 10;
      preview.textContent = label + ' ' + formatKg(Math.max(0, net)) + ' · brüt ' + formatKg(gross);
      preview.classList.toggle('warn', !(net > 0));
    };
    input.addEventListener('input', update);
    update();
    return update;
  }

  partialForm(form, grid, ticket) {
    const weight = this.weightInput(grid, 'Kamyonun yeni ağırlığı kg', 'Yeni ağırlık');
    this.netPreview(grid, ticket, weight, 'Bu üreticinin neti');
    const producer = this.input(grid, 'Sıradaki üretici', 'Ad soyad');
    const type = this.select(grid, 'Sıradakinin geliş tipi', TYPES);
    const label = this.input(grid, 'Yer / etiket (isteğe bağlı)', 'Havuz 15');
    const count = this.input(grid, 'Adet (isteğe bağlı)', '0', true);
    const note = this.input(grid, 'Not (isteğe bağlı)');
    note.maxLength = 500;
    this.submitter(form, 'Ara tartımı telefona gönder', async () => {
      const fields = {
        id: ticket.id,
        yeni_agirlik_kg: decimal(weight.value, 1),
        sonraki_uretici: producer.value.trim(),
        sonraki_kap_tipi: type.value
      };
      if (!fields.sonraki_uretici) {
        throw new Error('Sıradaki üreticinin adını yazın.');
      }
      optionalText(fields, 'sonraki_kap_etiket', label);
      optionalCount(fields, 'sonraki_kap_adet', count);
      optionalText(fields, 'sonraki_not', note);
      await this.send('kantar_ara_tartim', fields, () => this.closeEditor());
    });
    this.activate(weight, 'Yeni ağırlık');
    weight.focus?.();
  }

  secondForm(form, grid, ticket) {
    const tare = this.weightInput(grid, 'Boş dara kg', 'Dara kg');
    this.netPreview(grid, ticket, tare, 'Net');
    this.submitter(form, '2. tartımı telefona gönder', async () => {
      const fields = { id: ticket.id, dara_kg: decimal(tare.value, 1) };
      await this.send('kantar_ikinci_tartim', fields, () => this.closeEditor());
    });
    this.activate(tare, 'Dara kg');
    tare.focus?.();
  }

  readyForm(form, grid, ticket) {
    const litre = this.input(grid, 'Çıkan yağ lt (isteğe bağlı)', '0', true);
    if (Number(ticket.yagLitre) > 0) {
      litre.value = String(Number(ticket.yagLitre)).replace('.', ',');
    }
    form.append(this.element('p', 'Gönderince TV panosunda zil çalar ve üreticinin adı sesli okunur.', 'hint'));
    this.submitter(form, 'Yağı hazır · anons et', async () => {
      const fields = { id: ticket.id };
      const value = litre.value.trim();
      if (value) {
        fields.yag_litre = decimal(value, 2);
      }
      await this.send('yaghane_yag_hazir', fields, () => this.closeEditor());
    });
    litre.focus?.();
  }

  feeForm(form, grid, ticket) {
    const channel = this.select(grid, 'Kanal', CHANNELS);
    const amount = this.input(grid, 'Tutar ₺', '0', true);
    const amountLabel = amount.parentElement;
    channel.addEventListener('change', () => {
      const oil = channel.value === 'HAK_YAG';
      if (amountLabel?.firstChild) {
        amountLabel.firstChild.textContent = oil ? 'Hak yağ lt' : 'Tutar ₺';
      }
    });
    const note = this.input(grid, 'Not (isteğe bağlı)');
    note.maxLength = 500;
    this.submitter(form, 'Tahsilatı telefona gönder', async () => {
      const fields = feeFields(ticket, channel.value, amount.value, note.value);
      await this.send('yaghane_tahsilat', fields, () => this.closeEditor());
    });
    amount.focus?.();
  }

  // ---------------------------------------------------------------- çizim

  describe(ticket) {
    const parts = ['Sıra ' + ticket.sira, ticket.uretici];
    if (ticket.plaka) {
      parts.push(ticket.plaka);
    }
    parts.push(TYPE_LABEL[ticket.kapTipi] || ticket.kapTipi);
    if (ticket.kapEtiket) {
      parts.push(ticket.kapEtiket);
    }
    if (Number(ticket.kapAdet) > 0) {
      parts.push(ticket.kapAdet + ' adet');
    }
    return parts.join(' · ');
  }

  render() {
    if (!this.root) {
      return;
    }
    this.renderStrip();
    this.renderLists();
    if (this.pano?.tarih) {
      const time = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        .format(new Date(this.fetchedAt));
      this.updated.textContent = this.pano.tarih.split('-').reverse().join('.') + ' · son güncelleme ' + time;
    }
    if (this.editor && !this.ticket(this.editor.id)) {
      this.closeEditor();
      this.say('Seçili kayıt artık açık değil; işlem penceresi kapatıldı.');
    }
  }

  stat(label, value, sub, className = '') {
    const card = this.element('article', '', 'card stat ' + className);
    card.append(this.element('p', label));
    card.append(this.element('strong', value));
    card.append(this.element('small', sub));
    this.strip.append(card);
  }

  renderStrip() {
    this.strip.replaceChildren();
    const day = this.pano?.ozet;
    const money = this.ozet?.paraKasasi;
    const oil = this.ozet?.hakYagKasasi;
    const pressing = day?.sikimda;
    this.stat('Sıkımda', pressing ? pressing.uretici : '—',
      pressing ? 'Sıra ' + pressing.sira + ' · net ' + formatKg(pressing.netKg) : 'Sıkımda kimse yok', 'yg-pressing');
    this.stat('Sırada bekleyen', day ? day.siradaUretici + ' kişi' : '—',
      day ? formatKg(day.siradaNetKg) + ' net · kantarda ' + day.kantardaArac + ' araç' : '');
    this.stat('Günlük para kasası', money ? formatTl(money.totalTl) : '—',
      money ? 'Nakit ' + formatTl(money.nakitTl) + ' · IBAN ' + formatTl(money.ibanTl) + ' · POS ' + formatTl(money.posTl) : '');
    this.stat('Hak yağ kasası', oil ? formatLt(oil.hakYagLitre) : '—', 'Bugün alınan hak yağ', 'remaining');
  }

  renderLists() {
    if (!this.lists) {
      return;
    }
    const key = JSON.stringify(this.pano?.biletler ?? null) + '|' + this.writable;
    if (key === this.listKey) {
      return;
    }
    this.listKey = key;
    this.lists.replaceChildren();
    const groups = groupTickets(this.pano?.biletler);
    const scale = this.element('section', '', 'card yg-group yg-scale-list');
    scale.append(this.element('h2', 'Kantarda bekleyenler · 1. tartımı yapılmış araçlar'));
    this.rows(scale, groups.WEIGHING_1, ticket => this.scaleActions(ticket), 'Kantarda açık araç yok.');
    this.lists.append(scale);
    const production = this.element('section', '', 'card yg-group');
    production.append(this.element('h2', 'Üretim sırası ve hazır listesi'));
    for (const [status, label] of GROUPS) {
      const list = groups[status];
      production.append(this.element('h3', label + ' · ' + list.length, 'yg-sub yg-' + status.toLowerCase()));
      this.rows(production, list, ticket => this.queueActions(ticket), 'Kayıt yok.');
    }
    this.lists.append(production);
  }

  rows(parent, list, actions, empty) {
    if (!list.length) {
      parent.append(this.element('p', this.pano ? empty : 'Veriler telefondan bekleniyor…', 'empty'));
      return;
    }
    const table = this.element('div', '', 'yg-rows');
    for (const ticket of list) {
      const row = this.element('div', '', 'yg-row yg-' + String(ticket.durum).toLowerCase());
      row.append(this.element('span', String(ticket.sira), 'yg-no'));
      const main = this.element('div', '', 'yg-main');
      main.append(this.element('strong', ticket.uretici));
      const meta = [ticket.plaka, TYPE_LABEL[ticket.kapTipi] || ticket.kapTipi, ticket.kapEtiket];
      if (Number(ticket.kapAdet) > 0) {
        meta.push(ticket.kapAdet + ' adet');
      }
      main.append(this.element('small', meta.filter(Boolean).join(' · ')));
      row.append(main);
      const weight = ticket.durum === 'WEIGHING_1'
        ? 'Brüt ' + formatKg(ticket.brutKg)
        : 'Net ' + formatKg(ticket.netKg) + (Number(ticket.yagLitre) > 0 ? ' · ' + formatLt(ticket.yagLitre) : '');
      row.append(this.element('span', weight, 'yg-kg'));
      if (this.writable) {
        const box = this.element('div', '', 'yg-row-actions');
        actions(ticket).forEach(([label, action, className]) => {
          this.button(box, label, action, (className || 'quiet') + ' row-action');
        });
        row.append(box);
      }
      table.append(row);
    }
    parent.append(table);
  }

  scaleActions(ticket) {
    return [
      ['Ara tartım (parçalı)', () => this.openEditor('ara', ticket)],
      ['2. tartım (dara → net)', () => this.openEditor('ikinci', ticket), 'primary'],
      ['İptal', () => this.cancel(ticket)]
    ];
  }

  queueActions(ticket) {
    const list = [];
    if (ticket.durum === 'QUEUED') {
      list.push(['Üretime al', () => this.send('yaghane_uretime_al', { id: ticket.id }), 'primary']);
    }
    const again = ticket.durum === 'READY' && Number(ticket.anons) > 0;
    list.push([again ? 'Tekrar anons' : 'Yağınız hazır / anons', () => this.openEditor('hazir', ticket)]);
    list.push(['Tahsilat / hak yağ', () => this.openEditor('tahsilat', ticket)]);
    if (ticket.durum === 'READY') {
      list.push(['Teslim edildi', () => this.send('yaghane_teslim', { id: ticket.id }), 'primary']);
    }
    list.push(['İptal', () => this.cancel(ticket)]);
    return list;
  }

  async cancel(ticket) {
    this.say(this.describe(ticket) + ' · iptal isteği telefona gidiyor; telefonda onaylayın.');
    await this.send('yaghane_iptal', { id: ticket.id });
  }
}
