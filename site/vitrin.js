/* Zeytin Defteri — B2B Vitrin etkileşimleri (saf vanilla JS, harici bağımlılık yok). */
(function () {
  'use strict';

  function cleanDigits(value) {
    return String(value || '').replace(/\D+/g, '');
  }

  function buildDemoMessage(fields) {
    var lines = [
      'Merhaba, Zeytin Defteri 15 dk canlı demo talep ediyorum.',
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
    var subject = 'Zeytin Defteri 15 Dk Canlı Demo Talebi';
    return 'mailto:' + addr + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(message);
  }

  function validateDemoFields(fields) {
    if (!fields.ad) {
      return { field: 'ad', message: 'Lütfen adınızı ve soyadınızı yazın.' };
    }
    if (!fields.fabrika) {
      return { field: 'fabrika', message: 'Lütfen fabrika adını ve ilçeyi yazın.' };
    }
    var digits = cleanDigits(fields.telefon);
    if (digits.length < 10) {
      return { field: 'telefon', message: 'Lütfen geçerli bir cep telefonu numarası yazın (en az 10 hane).' };
    }
    return null;
  }

  function initMobileMenu() {
    var toggle = document.getElementById('nav-toggle');
    var drawer = document.getElementById('mobil-menu');
    if (!toggle || !drawer) {
      return;
    }

    function setOpen(open) {
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Menüyü kapat' : 'Menüyü aç');
      drawer.hidden = !open;
    }

    toggle.addEventListener('click', function () {
      var expanded = toggle.getAttribute('aria-expanded') === 'true';
      setOpen(!expanded);
    });

    drawer.addEventListener('click', function (event) {
      if (event.target && event.target.closest('a')) {
        setOpen(false);
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        toggle.focus();
      }
    });
  }

  function renderFeedback(box, isError, titleText, actionLinks, copyText) {
    box.hidden = false;
    box.className = 'form-feedback ' + (isError ? 'form-feedback-err' : 'form-feedback-ok');
    box.textContent = '';

    var msg = document.createElement('p');
    msg.textContent = titleText;
    box.appendChild(msg);

    if ((!actionLinks || !actionLinks.length) && !copyText) {
      return;
    }

    var row = document.createElement('div');
    row.className = 'feedback-actions';

    (actionLinks || []).forEach(function (item) {
      var anchor = document.createElement('a');
      anchor.className = 'btn btn-primary btn-sm';
      anchor.href = item.href;
      anchor.textContent = item.label;
      if (item.external) {
        anchor.target = '_blank';
        anchor.rel = 'noopener';
      }
      row.appendChild(anchor);
    });

    if (copyText) {
      var copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'btn btn-secondary btn-sm';
      copyBtn.textContent = 'Mesajı Kopyala';
      copyBtn.addEventListener('click', function () {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(copyText).then(function () {
            copyBtn.textContent = 'Kopyalandı';
          }).catch(function () {
            copyBtn.textContent = 'Kopyalanamadı';
          });
        }
      });
      row.appendChild(copyBtn);
    }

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
        }
      });

      var error = validateDemoFields(fields);
      if (error) {
        var badInput = inputs[error.field];
        if (badInput) {
          badInput.setAttribute('aria-invalid', 'true');
          badInput.focus();
        }
        renderFeedback(feedback, true, error.message, [], '');
        return;
      }

      var message = buildDemoMessage(fields);
      var waPhone = form.getAttribute('data-whatsapp-phone') || '';
      var contactEmail = form.getAttribute('data-contact-email') || '';
      var waUrl = buildWhatsappUrl(waPhone, message);

      if (waUrl) {
        renderFeedback(
          feedback,
          false,
          'Demo talebiniz WhatsApp mesajı olarak hazırlandı. Pencere otomatik açılmazsa aşağıdaki düğmeye dokunun.',
          [{ href: waUrl, label: 'WhatsApp ile Gönder', external: true }],
          message
        );
        window.open(waUrl, '_blank', 'noopener');
        return;
      }

      var mailUrl = buildMailtoUrl(contactEmail, message);
      var actions = mailUrl ? [{ href: mailUrl, label: 'E-posta ile Gönder', external: false }] : [];
      renderFeedback(
        feedback,
        false,
        'Demo talebiniz hazırlandı. Şu an doğrudan e-posta hattımız aktiftir; tek dokunuşla gönderebilir veya mesajı kopyalayabilirsiniz.',
        actions,
        message
      );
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
    document.addEventListener('DOMContentLoaded', function () {
      initMobileMenu();
      initDemoForm();
    });
  }
})();
