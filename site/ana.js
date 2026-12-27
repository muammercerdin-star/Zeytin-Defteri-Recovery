/* Zeytin Defteri ana sayfa: demo formu.
 * Form hiçbir sunucuya veri göndermez. Mesajı tarayıcıda hazırlar; ziyaretçi WhatsApp'ta ya da e-postada
 * "Gönder"e basınca bize ulaşır.
 * CSP (script-src 'self') nedeniyle satır içi kod yoktur; DOM yalnız textContent ile yazılır. */
(function () {
  'use strict';

  function cleanDigits(value) {
    return String(value || '').replace(/\D+/g, '');
  }

  function buildDemoMessage(fields) {
    var lines = [
      'Merhaba, Zeytin Defteri için canlı demo istiyorum.',
      'Ad Soyad: ' + fields.ad,
      'Fabrika / İlçe: ' + fields.fabrika,
      'Cep Telefonu: ' + fields.telefon
    ];
    return lines.join('\n');
  }

  function buildWhatsappUrl(phone, message) {
    var digits = cleanDigits(phone);
    if (digits.length < 10 || digits.length > 15) {
      return '';
    }
    return 'https://wa.me/' + digits + '?text=' + encodeURIComponent(message);
  }

  function buildMailtoUrl(email, message) {
    var addr = String(email || '').trim();
    if (!addr) {
      return '';
    }
    var subject = 'Zeytin Defteri demo talebi';
    return 'mailto:' + addr + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(message);
  }

  function validateDemoFields(fields) {
    if (!fields.ad) {
      return { field: 'ad', message: 'Adını ve soyadını yaz.' };
    }
    if (!fields.fabrika) {
      return { field: 'fabrika', message: 'Fabrikanın adını ve ilçesini yaz.' };
    }
    var digits = cleanDigits(fields.telefon);
    if (digits.length < 10) {
      return { field: 'telefon', message: 'Cep telefonunu en az 10 rakamla yaz.' };
    }
    return null;
  }

  function renderFeedback(box, titleText, actionLinks, copyText, email) {
    box.hidden = false;
    box.textContent = '';

    var msg = document.createElement('p');
    msg.textContent = titleText;
    box.appendChild(msg);

    var row = document.createElement('div');
    row.className = 'eylem';

    (actionLinks || []).forEach(function (item) {
      var anchor = document.createElement('a');
      anchor.href = item.href;
      anchor.textContent = item.label;
      if (item.external) {
        anchor.target = '_blank';
        anchor.rel = 'noopener';
      }
      row.appendChild(anchor);
    });

    var copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.textContent = 'Mesajı kopyala';
    copyBtn.addEventListener('click', async function () {
      try {
        await navigator.clipboard.writeText(copyText);
        msg.textContent = 'Mesajı kopyaladın. ' + email + ' adresine gönder.';
      } catch {
        msg.textContent = 'Aşağıdaki mesajı seçip kopyala ve ' + email + ' adresine gönder.';
        var preview = box.querySelector('pre') || document.createElement('pre');
        preview.textContent = copyText;
        box.appendChild(preview);
      }
    });
    row.appendChild(copyBtn);
    box.appendChild(row);
  }

  function initDemoForm() {
    var form = document.getElementById('demo-talep-form');
    var feedback = document.getElementById('demo-geri-bildirim');
    if (!form || !feedback) {
      return;
    }

    var inputs = {
      ad: document.getElementById('demo-ad'),
      fabrika: document.getElementById('demo-fabrika'),
      telefon: document.getElementById('demo-telefon')
    };

    Object.keys(inputs).forEach(function (key) {
      var input = inputs[key];
      if (!input) {
        return;
      }
      input.addEventListener('input', function () {
        input.removeAttribute('aria-invalid');
        document.getElementById(input.id + '-hata').textContent = '';
        feedback.hidden = true;
        feedback.textContent = '';
      });
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();

      var fields = {
        ad: inputs.ad ? inputs.ad.value.trim() : '',
        fabrika: inputs.fabrika ? inputs.fabrika.value.trim() : '',
        telefon: inputs.telefon ? inputs.telefon.value.trim() : ''
      };

      Object.keys(inputs).forEach(function (key) {
        if (inputs[key]) {
          inputs[key].removeAttribute('aria-invalid');
          document.getElementById(inputs[key].id + '-hata').textContent = '';
        }
      });

      var error = validateDemoFields(fields);
      if (error) {
        var badInput = inputs[error.field];
        if (badInput) {
          badInput.setAttribute('aria-invalid', 'true');
          document.getElementById(badInput.id + '-hata').textContent = error.message;
          badInput.focus();
        }
        feedback.hidden = true;
        return;
      }

      var message = buildDemoMessage(fields);
      var waPhone = form.getAttribute('data-whatsapp-phone') || '';
      var contactEmail = form.getAttribute('data-contact-email') || '';
      var waUrl = buildWhatsappUrl(waPhone, message);

      var mailUrl = buildMailtoUrl(contactEmail, message);
      var actions = [{ href: mailUrl, label: 'E-posta ile gönder', external: false }];
      if (waUrl) {
        actions.unshift({ href: waUrl, label: 'WhatsApp ile gönder', external: true });
      }
      renderFeedback(feedback, 'Mesajın hazır. E-posta adresimiz ' + contactEmail,
                     actions, message, contactEmail);
    });
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      cleanDigits: cleanDigits,
      buildDemoMessage: buildDemoMessage,
      buildWhatsappUrl: buildWhatsappUrl,
      buildMailtoUrl: buildMailtoUrl,
      validateDemoFields: validateDemoFields
    };
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initDemoForm);
    } else {
      initDemoForm();
    }
  }
})();
