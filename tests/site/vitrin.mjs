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

console.log('PASS: vitrin.js doğrulama, WhatsApp ve e-posta yönlendirme testleri');
