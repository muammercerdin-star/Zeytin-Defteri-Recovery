import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const vitrin = require('../../site/vitrin.js');

assert.equal(vitrin.cleanDigits('+90 (555) 123 45 67'), '905551234567');
assert.equal(vitrin.cleanDigits(''), '');

assert.equal(vitrin.validateDemoFields({ ad: '', fabrika: 'Örnek', telefon: '05551234567' }).field, 'ad');
assert.equal(vitrin.validateDemoFields({ ad: 'Ali Örnek', fabrika: '', telefon: '05551234567' }).field, 'fabrika');
assert.equal(vitrin.validateDemoFields({ ad: 'Ali Örnek', fabrika: 'Örnek / Alaşehir', telefon: '12345' }).field, 'telefon');
assert.equal(vitrin.validateDemoFields({ ad: 'Ali Örnek', fabrika: 'Örnek / Alaşehir', telefon: '0555 123 45 67' }), null);

const msg = vitrin.buildDemoMessage({
  ad: 'Ali Örnek',
  fabrika: 'Örnek Yağhane / Alaşehir',
  telefon: '0555 000 00 00'
});
assert.ok(msg.includes('Ad Soyad: Ali Örnek'));
assert.ok(msg.includes('Fabrika / İlçe: Örnek Yağhane / Alaşehir'));
assert.ok(msg.includes('Cep Telefonu: 0555 000 00 00'));

assert.equal(vitrin.buildWhatsappUrl('', msg), '');
assert.equal(vitrin.buildWhatsappUrl('12345', msg), '');
const waUrl = vitrin.buildWhatsappUrl('905550000000', msg);
assert.ok(waUrl.startsWith('https://wa.me/905550000000?text='));
assert.ok(decodeURIComponent(waUrl.split('?text=')[1]).includes('Örnek Yağhane / Alaşehir'));

assert.equal(vitrin.buildMailtoUrl('', msg), '');
const mailUrl = vitrin.buildMailtoUrl('muammercerdin@gmail.com', msg);
assert.ok(mailUrl.startsWith('mailto:muammercerdin@gmail.com?subject='));
assert.ok(decodeURIComponent(mailUrl).includes('Ali Örnek'));

/* Faz 2: canlı animasyon ve etkileşim yardımcıları */
assert.equal(vitrin.nextCyclicIndex(0, 4), 1);
assert.equal(vitrin.nextCyclicIndex(3, 4), 0);

assert.equal(vitrin.resolveTabIndex(0, 'ArrowRight', 4), 1);
assert.equal(vitrin.resolveTabIndex(3, 'ArrowRight', 4), 0);
assert.equal(vitrin.resolveTabIndex(0, 'ArrowLeft', 4), 3);
assert.equal(vitrin.resolveTabIndex(2, 'Home', 4), 0);
assert.equal(vitrin.resolveTabIndex(1, 'End', 4), 3);
assert.equal(vitrin.resolveTabIndex(1, 'Enter', 4), -1);

assert.equal(vitrin.easeOutCubic(0), 0);
assert.equal(vitrin.easeOutCubic(1), 1);
assert.ok(vitrin.easeOutCubic(0.5) > 0.8 && vitrin.easeOutCubic(0.5) < 0.9);

const scrambled = vitrin.scrambleHexString('9f8a...c41e', 42);
assert.match(scrambled, /^[0-9a-f]{4}\.\.\.[0-9a-f]{4}$/);
assert.notEqual(scrambled, vitrin.scrambleHexString('9f8a...c41e', 99));

assert.ok(Array.isArray(vitrin.ZK_RECORDS) && vitrin.ZK_RECORDS.length >= 3);
for (const rec of vitrin.ZK_RECORDS) {
  assert.match(rec.hex, /^[0-9a-f]{4}\.\.\.[0-9a-f]{4}$/);
  assert.match(rec.hexSub, /^[0-9a-f]{4}\.\.\.[0-9a-f]{4}$/);
  assert.ok(rec.name === 'Örnek Üretici' || rec.name.includes('*'), `Maskesiz ad bulunmamalı: ${rec.name}`);
}

const seg0 = vitrin.computeTelemetrySegment(300, vitrin.TELEMETRY_CYCLE_MS);
assert.equal(seg0.segment, 0);
assert.equal(seg0.node, '01');
const seg1 = vitrin.computeTelemetrySegment(1600, vitrin.TELEMETRY_CYCLE_MS);
assert.equal(seg1.segment, 1);
assert.equal(seg1.node, '02');
const seg2 = vitrin.computeTelemetrySegment(3000, vitrin.TELEMETRY_CYCLE_MS);
assert.equal(seg2.segment, 2);
assert.equal(seg2.node, '03');
const segIdle = vitrin.computeTelemetrySegment(4000, vitrin.TELEMETRY_CYCLE_MS);
assert.equal(segIdle.segment, -1);
assert.equal(segIdle.node, '04');

assert.ok(Array.isArray(vitrin.YIELD_SERIES) && vitrin.YIELD_SERIES.length >= 2);
for (const series of vitrin.YIELD_SERIES) {
  assert.ok(series.length >= 5);
  for (const v of series) {
    assert.ok(v >= 0 && v <= 1);
  }
}

console.log('PASS: vitrin.js doğrulama, WhatsApp/e-posta, telemetri, ZK ve istasyon seçici testleri');
