// Opsiyonel Web Serial kantar okuyucu. Bağımlılıksızdır; kantar bağlı değilse elle giriş aynen çalışır.
// Kantar verisi yalnız bu sayfanın belleğinde durur, hiçbir yere gönderilmez ve saklanmaz.

const MAX_LINE = 120;
const MAX_KG = 100000;

/**
 * Ham RS-232 / ASCII kantar satırını ayrıştırır.
 * Örnekler: "ST,GS,+00014520 kg" (sabit), "US,GS,+00014490 kg" (hareketli), "  14520", "-00012 kg".
 * Dönüş: { kg, stable, negative } ya da anlaşılamayan / aşırı yük satırında null.
 * stable: true (sabit), false (hareketli) ya da null (satır durum bildirmiyor).
 */
export function parseScaleLine(line) {
  if (typeof line !== 'string') {
    return null;
  }
  // STX/ETX gibi denetim karakterleri ve baştaki/sondaki boşluklar atılır.
  const clean = line.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (!clean || clean.length > MAX_LINE) {
    return null;
  }
  const upper = clean.toUpperCase();
  if (/\b(OL|OVER|ERR|ERROR)\b/.test(upper)) {
    return null;
  }
  let stable = null;
  if (/(^|[\s,])(ST|S S)([\s,]|$)/.test(upper)) {
    stable = true;
  }
  if (/(^|[\s,])(US|S D|MO|MOT)([\s,]|$)/.test(upper)) {
    stable = false;
  }
  // Brüt / net işaretinden sonraki ilk sayı ağırlıktır; işaret ve boşluk sayıya bitişik olabilir.
  const matches = [...upper.matchAll(/([+-])?\s*(\d{1,9}(?:[.,]\d{1,3})?)\s*(KG|K|G|T)?(?=[^0-9]|$)/g)];
  if (matches.length === 0) {
    return null;
  }
  const last = matches[matches.length - 1];
  const sign = last[1] === '-' ? -1 : 1;
  const digits = last[2].replace(',', '.');
  let value = Number(digits);
  if (!Number.isFinite(value)) {
    return null;
  }
  if (last[3] === 'T') {
    value = value * 1000;
  }
  if (last[3] === 'G') {
    value = value / 1000;
  }
  value = Math.round(value * 10) / 10 * sign;
  if (Math.abs(value) > MAX_KG) {
    return null;
  }
  return {
    kg: Object.is(value, -0) ? 0 : value,
    stable,
    negative: value < 0
  };
}

/** Tarayıcı Web Serial destekliyor mu? (Masaüstü Chrome / Edge, güvenli bağlam.) */
export function serialSupported(nav = globalThis.navigator) {
  return !!nav && typeof nav === 'object' && 'serial' in nav;
}

/** Akış parçalarını satırlara böler; yarım satır bir sonraki parçaya kalır. */
export class LineSplitter {
  constructor() {
    this.buffer = '';
  }

  push(chunk) {
    this.buffer += chunk;
    const parts = this.buffer.split(/\r\n|\r|\n/);
    this.buffer = parts.pop() ?? '';
    if (this.buffer.length > MAX_LINE * 4) {
      // Satır sonu göndermeyen cihaz belleği şişirmesin.
      this.buffer = '';
    }
    return parts.filter(part => part.trim() !== '');
  }
}

/** Kantar okuyucu: kullanıcı jesti ile port seçilir, okumalar onReading'e verilir. */
export class ScaleReader {
  constructor({ nav = globalThis.navigator, onReading = () => {}, onState = () => {} } = {}) {
    this.nav = nav;
    this.onReading = onReading;
    this.onState = onState;
    this.port = null;
    this.reader = null;
    this.running = false;
    this.last = null;
  }

  supported() {
    return serialSupported(this.nav);
  }

  async connect(baudRate = 9600) {
    if (!this.supported()) {
      throw new Error('Bu tarayıcı kantar bağlantısını desteklemiyor. Elle giriş yapın.');
    }
    await this.disconnect();
    const port = await this.nav.serial.requestPort();
    await port.open({ baudRate, dataBits: 8, stopBits: 1, parity: 'none' });
    this.port = port;
    this.running = true;
    this.onState('bagli');
    void this.loop();
  }

  async loop() {
    const decoder = new TextDecoder('ascii');
    const splitter = new LineSplitter();
    let errors = 0;
    while (this.running && this.port?.readable && errors < 5) {
      const reader = this.port.readable.getReader();
      this.reader = reader;
      try {
        let done = false;
        while (this.running && !done) {
          const chunk = await reader.read();
          done = chunk.done;
          if (!done) {
            this.receive(decoder.decode(chunk.value, { stream: true }), splitter);
          }
        }
        // Akış bitti: port kapandı ya da okuma iptal edildi.
        this.running = false;
      } catch {
        // Taşma gibi geçici hatada port yeni bir akış açar; birkaç kez yeniden denenir.
        errors++;
      } finally {
        reader.releaseLock();
        this.reader = null;
      }
    }
    const lost = this.running;
    this.running = false;
    if (lost) {
      this.onState('koptu');
    }
  }

  receive(text, splitter) {
    for (const line of splitter.push(text)) {
      const reading = parseScaleLine(line);
      if (reading) {
        this.last = reading;
        this.onReading(reading);
      }
    }
  }

  async disconnect() {
    this.running = false;
    try {
      await this.reader?.cancel();
    } catch {
      // Okuyucu zaten kapanmış olabilir.
    }
    try {
      await this.port?.close();
    } catch {
      // Port zaten kapalı.
    }
    this.port = null;
    this.last = null;
    this.onState('kapali');
  }
}
