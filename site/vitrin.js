/* Zeytin Defteri — B2B Vitrin v2 etkileşim ve canlı animasyon katmanı (saf vanilla JS, harici bağımlılık yok). */
(function () {
  'use strict';

  var HEX_CHARS = '0123456789abcdef';

  /* Sıfır bilgi animasyonu örnek kayıtları (yalnız maskeli/örnek veriler, gerçek kişisel veri yok). */
  var ZK_RECORDS = [
    { hex: '9f8a...c41e', hexSub: 'e3b0...7d2a', name: 'Örnek Üretici', kg: '890 kg', ok: 'Kasa OK' },
    { hex: '4c2d...8b9f', hexSub: 'a71f...03e4', name: 'Me* Ka***', kg: '1.140 kg', ok: 'Emanet 220 L' },
    { hex: '7e1b...5a60', hexSub: 'd90c...4f82', name: 'Al* Oz***', kg: '640 kg', ok: 'Tahsilat OK' },
    { hex: 'b3d5...2f19', hexSub: '61a8...9c7b', name: 'Ha* De***', kg: '1.320 kg', ok: 'Kasa OK' }
  ];

  /* 04 Patron Kokpiti randıman eğrisi serileri (0..1 arası normalize değerler). */
  var YIELD_SERIES = [
    [0.16, 0.40, 0.31, 0.56, 0.42, 0.72, 0.90],
    [0.20, 0.34, 0.46, 0.52, 0.64, 0.78, 0.93]
  ];

  var TELEMETRY_CYCLE_MS = 4200;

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

  function nextCyclicIndex(current, length) {
    if (!length || length <= 0) {
      return 0;
    }
    return ((current % length) + length + 1) % length;
  }

  function resolveTabIndex(current, key, length) {
    if (!length || length <= 0) {
      return -1;
    }
    if (key === 'ArrowRight' || key === 'ArrowDown') {
      return (current + 1) % length;
    }
    if (key === 'ArrowLeft' || key === 'ArrowUp') {
      return (current - 1 + length) % length;
    }
    if (key === 'Home') {
      return 0;
    }
    if (key === 'End') {
      return length - 1;
    }
    return -1;
  }

  function easeOutCubic(t) {
    var x = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - x, 3);
  }

  function scrambleHexString(template, seed) {
    var src = String(template || '0000...0000');
    var state = (seed >>> 0) || 1;
    var out = '';
    for (var i = 0; i < src.length; i++) {
      var ch = src.charAt(i);
      if (ch === '.') {
        out += '.';
      } else {
        state = (state * 1664525 + 1013904223) >>> 0;
        out += HEX_CHARS.charAt((state >>> 24) & 15);
      }
    }
    return out;
  }

  function computeTelemetrySegment(elapsedMs, cycleMs) {
    var total = cycleMs || TELEMETRY_CYCLE_MS;
    var t = ((elapsedMs % total) + total) % total;
    if (t < 1200) {
      return { segment: 0, progress: t / 1200, node: t < 950 ? '01' : '02' };
    }
    if (t < 2550) {
      return { segment: 1, progress: (t - 1200) / 1350, node: t < 2300 ? '02' : '03' };
    }
    if (t < 3850) {
      return { segment: 2, progress: (t - 2550) / 1300, node: t < 3600 ? '03' : '04' };
    }
    return { segment: -1, progress: 1, node: '04' };
  }

  function createMotionController() {
    var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    var reduced = Boolean(mq && mq.matches);
    var entries = [];
    var observed = [];
    var observer = null;

    function syncEntry(entry) {
      var shouldRun = !reduced && !document.hidden && entry.visible;
      if (entry.el) {
        entry.el.classList.toggle('is-paused', !shouldRun);
      }
      if (shouldRun) {
        entry.reducedApplied = false;
        if (!entry.running) {
          entry.running = true;
          if (entry.onStart) {
            entry.onStart();
          }
        }
        return;
      }
      var needsReducedReset = reduced && !entry.reducedApplied;
      if (entry.running || needsReducedReset) {
        entry.running = false;
        if (reduced) {
          entry.reducedApplied = true;
        }
        if (entry.onPause) {
          entry.onPause(reduced);
        }
      }
    }

    function syncAll() {
      for (var i = 0; i < entries.length; i++) {
        syncEntry(entries[i]);
      }
    }

    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(function (list) {
        for (var i = 0; i < list.length; i++) {
          var item = list[i];
          for (var j = 0; j < entries.length; j++) {
            if (entries[j].el === item.target) {
              entries[j].visible = item.isIntersecting;
              syncEntry(entries[j]);
            }
          }
        }
      }, { threshold: 0.05, rootMargin: '40px 0px' });
    }

    document.addEventListener('visibilitychange', syncAll);
    if (mq) {
      var onMotionChange = function (e) {
        reduced = Boolean(e.matches);
        syncAll();
      };
      if (mq.addEventListener) {
        mq.addEventListener('change', onMotionChange);
      } else if (mq.addListener) {
        mq.addListener(onMotionChange);
      }
    }

    return {
      isReduced: function () { return reduced; },
      register: function (el, handlers) {
        if (!el) {
          return;
        }
        var entry = {
          el: el,
          visible: !observer,
          running: false,
          reducedApplied: false,
          onStart: handlers && handlers.onStart,
          onPause: handlers && handlers.onPause
        };
        entries.push(entry);
        if (observer && observed.indexOf(el) === -1) {
          observed.push(el);
          observer.observe(el);
        }
        el.classList.toggle('is-paused', true);
        if (reduced) {
          entry.reducedApplied = true;
          if (entry.onPause) {
            entry.onPause(true);
          }
        } else if (!observer) {
          syncEntry(entry);
        }
      }
    };
  }

  function initTelemetryFlow(motion) {
    var root = document.getElementById('tele-kokpit');
    if (!root) {
      return;
    }

    var paths = [
      document.getElementById('tele-path-1'),
      document.getElementById('tele-path-2'),
      document.getElementById('tele-path-3')
    ];
    var dots = [
      document.getElementById('tele-dot-1'),
      document.getElementById('tele-dot-2'),
      document.getElementById('tele-dot-3')
    ];
    var glows = [
      document.getElementById('tele-glow-1'),
      document.getElementById('tele-glow-2'),
      document.getElementById('tele-glow-3')
    ];
    var nodes = root.querySelectorAll('[data-tele-node]');
    var lengths = [];

    for (var i = 0; i < paths.length; i++) {
      lengths.push(paths[i] && paths[i].getTotalLength ? paths[i].getTotalLength() : 0);
    }

    var rafId = 0;
    var startTs = 0;
    var activeNodeKey = '';

    function setActiveNode(key) {
      if (key === activeNodeKey) {
        return;
      }
      activeNodeKey = key;
      for (var n = 0; n < nodes.length; n++) {
        nodes[n].classList.toggle('is-active', Boolean(key) && nodes[n].getAttribute('data-tele-node') === key);
      }
    }

    function hidePulses() {
      for (var k = 0; k < dots.length; k++) {
        if (dots[k]) {
          dots[k].setAttribute('opacity', '0');
        }
        if (glows[k]) {
          glows[k].setAttribute('opacity', '0');
        }
      }
    }

    function placePulse(idx, progress, alpha) {
      var path = paths[idx];
      var len = lengths[idx];
      if (!path || !len || !path.getPointAtLength) {
        return;
      }
      var pt = path.getPointAtLength(Math.max(0, Math.min(1, progress)) * len);
      var x = pt.x.toFixed(1);
      var y = pt.y.toFixed(1);
      if (dots[idx]) {
        dots[idx].setAttribute('cx', x);
        dots[idx].setAttribute('cy', y);
        dots[idx].setAttribute('opacity', alpha.toFixed(2));
      }
      if (glows[idx]) {
        glows[idx].setAttribute('cx', x);
        glows[idx].setAttribute('cy', y);
        glows[idx].setAttribute('opacity', (alpha * 0.34).toFixed(2));
      }
    }

    function tick(now) {
      if (!startTs) {
        startTs = now;
      }
      var elapsed = now - startTs;
      var primary = computeTelemetrySegment(elapsed, TELEMETRY_CYCLE_MS);
      var secondary = computeTelemetrySegment(elapsed + TELEMETRY_CYCLE_MS * 0.52, TELEMETRY_CYCLE_MS);

      hidePulses();
      if (primary.segment >= 0) {
        var fade1 = Math.sin(primary.progress * Math.PI);
        placePulse(primary.segment, primary.progress, 0.35 + fade1 * 0.65);
      }
      if (secondary.segment >= 0 && secondary.segment !== primary.segment) {
        var fade2 = Math.sin(secondary.progress * Math.PI);
        placePulse(secondary.segment, secondary.progress, (0.25 + fade2 * 0.45));
      }
      setActiveNode(primary.node);
      rafId = window.requestAnimationFrame(tick);
    }

    motion.register(root, {
      onStart: function () {
        if (!rafId) {
          rafId = window.requestAnimationFrame(tick);
        }
      },
      onPause: function (isReduced) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (isReduced) {
          hidePulses();
          setActiveNode('');
        }
      }
    });
  }

  function initPatronYieldChart(motion) {
    var canvas = document.getElementById('patron-yield-canvas');
    var root = document.getElementById('tele-kokpit') || canvas;
    if (!canvas || !canvas.getContext) {
      return;
    }

    var ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    var w = canvas.width;
    var h = canvas.height;
    var padX = 12;
    var padTop = 14;
    var padBottom = 12;
    var rafId = 0;
    var startTs = 0;
    var seriesIndex = 0;
    var hasDrawnOnce = false;

    function buildCoords(values) {
      var pts = [];
      var spanX = w - padX * 2;
      var spanY = h - padTop - padBottom;
      for (var i = 0; i < values.length; i++) {
        pts.push({
          x: padX + (spanX * i) / (values.length - 1),
          y: padTop + spanY * (1 - values[i])
        });
      }
      return pts;
    }

    function traceSmoothCurve(pts) {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (var i = 0; i < pts.length - 1; i++) {
        var midX = (pts[i].x + pts[i + 1].x) * 0.5;
        var midY = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      var last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
    }

    function sampleYAtX(pts, targetX) {
      for (var i = 0; i < pts.length - 1; i++) {
        if (targetX <= pts[i + 1].x) {
          var ratio = (targetX - pts[i].x) / (pts[i + 1].x - pts[i].x || 1);
          return pts[i].y + (pts[i + 1].y - pts[i].y) * ratio;
        }
      }
      return pts[pts.length - 1].y;
    }

    function drawFrame(progress, shimmerPos, pulsePhase, ghostValues) {
      var values = YIELD_SERIES[seriesIndex];
      var pts = buildCoords(values);
      var last = pts[pts.length - 1];
      var clipX = padX + (w - padX * 2) * progress;

      ctx.clearRect(0, 0, w, h);

      /* İnce kokpit ızgara çizgileri */
      ctx.strokeStyle = '#1E4045';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(h * 0.34));
      ctx.lineTo(w, Math.round(h * 0.34));
      ctx.moveTo(0, Math.round(h * 0.68));
      ctx.lineTo(w, Math.round(h * 0.68));
      ctx.stroke();

      /* Ortalama randıman altın kesikli çizgisi */
      ctx.save();
      ctx.strokeStyle = 'rgba(212, 160, 23, 0.36)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.moveTo(padX, Math.round(h * 0.48));
      ctx.lineTo(w - padX, Math.round(h * 0.48));
      ctx.stroke();
      ctx.restore();

      /* Önceki serinin soluk izi (yeniden çizimde kart boş kalmasın) */
      if (ghostValues) {
        var gPts = buildCoords(ghostValues);
        ctx.save();
        traceSmoothCurve(gPts);
        ctx.strokeStyle = 'rgba(120, 214, 75, 0.18)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }

      /* Yumuşak çizilen randıman eğrisi + degrade dolgu */
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, clipX + 6, h);
      ctx.clip();

      var areaGrad = ctx.createLinearGradient(0, padTop, 0, h);
      areaGrad.addColorStop(0, 'rgba(120, 214, 75, 0.28)');
      areaGrad.addColorStop(1, 'rgba(120, 214, 75, 0.01)');

      traceSmoothCurve(pts);
      ctx.lineTo(last.x, h);
      ctx.lineTo(pts[0].x, h);
      ctx.closePath();
      ctx.fillStyle = areaGrad;
      ctx.fill();

      var lineGrad = ctx.createLinearGradient(padX, 0, w - padX, 0);
      lineGrad.addColorStop(0, '#5FB936');
      lineGrad.addColorStop(0.7, '#78D64B');
      lineGrad.addColorStop(1, '#D4A017');

      traceSmoothCurve(pts);
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();

      /* Çizim ucu veya canlı tarama parıltısı */
      var dotX = progress < 1 ? clipX : last.x;
      var dotY = progress < 1 ? sampleYAtX(pts, clipX) : last.y;
      var haloR = 11 + Math.sin(pulsePhase) * 3;

      ctx.beginPath();
      ctx.arc(dotX, dotY, haloR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(120, 214, 75, 0.22)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(dotX, dotY, 6, 0, Math.PI * 2);
      ctx.fillStyle = progress < 1 ? '#78D64B' : '#D4A017';
      ctx.fill();

      if (progress >= 1 && shimmerPos > 0 && shimmerPos < 1) {
        var sx = padX + (w - padX * 2) * shimmerPos;
        var sy = sampleYAtX(pts, sx);
        ctx.beginPath();
        ctx.arc(sx, sy, 8, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(212, 160, 23, 0.28)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sx, sy, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = '#E8F1EE';
        ctx.fill();
      }
    }

    /* İlk karede eğriyi hazır çiz (reduced-motion veya anlık görüntü için boş kalmasın). */
    drawFrame(1, -1, 0, null);

    var CYCLE_MS = 7800;
    var DRAW_MS = 1550;

    function tick(now) {
      if (!startTs) {
        startTs = now;
      }
      var elapsed = now - startTs;
      if (elapsed >= CYCLE_MS) {
        startTs = now;
        elapsed = 0;
        seriesIndex = nextCyclicIndex(seriesIndex, YIELD_SERIES.length);
        hasDrawnOnce = true;
      }
      var ghost = hasDrawnOnce ? YIELD_SERIES[(seriesIndex + YIELD_SERIES.length - 1) % YIELD_SERIES.length] : null;
      var progress = elapsed < DRAW_MS ? easeOutCubic(elapsed / DRAW_MS) : 1;
      var shimmer = (elapsed > 2600 && elapsed < 4400) ? (elapsed - 2600) / 1800 : -1;
      drawFrame(progress, shimmer, now * 0.004, ghost);
      rafId = window.requestAnimationFrame(tick);
    }

    motion.register(root, {
      onStart: function () {
        if (!rafId) {
          startTs = 0;
          rafId = window.requestAnimationFrame(tick);
        }
      },
      onPause: function (isReduced) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        if (isReduced) {
          seriesIndex = 0;
          drawFrame(1, -1, 0, null);
        }
      }
    });
  }

  function initZeroKnowledgeAnimation(motion) {
    var card = document.getElementById('zk-card');
    var serverBox = document.getElementById('zk-server-box');
    var hexEl = document.getElementById('zk-hex');
    var hexSubEl = document.getElementById('zk-hex-sub');
    var packet = document.getElementById('zk-packet');
    var lock = document.getElementById('zk-lock');
    var clientBox = document.getElementById('zk-client-box');
    var nameEl = document.getElementById('zk-name');
    var kgEl = document.getElementById('zk-kg');
    var okEl = document.getElementById('zk-ok');

    if (!card || !hexEl || !nameEl || !kgEl || !okEl) {
      return;
    }

    var recordIndex = 0;
    var seedCounter = 17;
    var timers = [];
    var running = false;

    function clearTimers() {
      for (var i = 0; i < timers.length; i++) {
        window.clearTimeout(timers[i]);
      }
      timers = [];
    }

    function later(fn, ms) {
      var id = window.setTimeout(function () {
        fn();
      }, ms);
      timers.push(id);
    }

    function applyRecord(rec) {
      hexEl.textContent = rec.hex;
      if (hexSubEl) {
        hexSubEl.textContent = rec.hexSub;
      }
      nameEl.textContent = rec.name;
      kgEl.textContent = rec.kg;
      okEl.textContent = rec.ok;
    }

    function clearVisualClasses() {
      if (serverBox) { serverBox.classList.remove('is-active'); }
      if (packet) { packet.classList.remove('is-sending'); }
      if (lock) { lock.classList.remove('is-pulsing'); }
      if (clientBox) { clientBox.classList.remove('is-decrypting'); }
    }

    function runCycle() {
      if (!running) {
        return;
      }
      recordIndex = nextCyclicIndex(recordIndex, ZK_RECORDS.length);
      var target = ZK_RECORDS[recordIndex];

      if (serverBox) {
        serverBox.classList.add('is-active');
      }

      /* Sol kutuda şifreli hex satırlarının kısa karıştırma efekti */
      var steps = 5;
      for (var s = 0; s < steps; s++) {
        (function (step) {
          later(function () {
            if (!running) { return; }
            seedCounter += 31;
            hexEl.textContent = scrambleHexString(target.hex, seedCounter);
            if (hexSubEl) {
              hexSubEl.textContent = scrambleHexString(target.hexSub, seedCounter + 7);
            }
          }, step * 55);
        })(s);
      }

      later(function () {
        if (!running) { return; }
        hexEl.textContent = target.hex;
        if (hexSubEl) {
          hexSubEl.textContent = target.hexSub;
        }
      }, steps * 55 + 10);

      /* Altın kilitten geçen veri paketi */
      later(function () {
        if (!running || !packet) { return; }
        packet.classList.remove('is-sending');
        void packet.offsetWidth;
        packet.classList.add('is-sending');
      }, 240);

      /* Ortadaki altın kilit nabzı */
      later(function () {
        if (!running) { return; }
        if (serverBox) { serverBox.classList.remove('is-active'); }
        if (lock) { lock.classList.add('is-pulsing'); }
      }, 640);

      later(function () {
        if (lock) { lock.classList.remove('is-pulsing'); }
      }, 1060);

      /* Sağ kutuda ("Sizin Ekranınız") okunabilir satıra dönüşme */
      later(function () {
        if (!running) { return; }
        nameEl.textContent = target.name;
        kgEl.textContent = target.kg;
        okEl.textContent = target.ok;
        if (clientBox) {
          clientBox.classList.add('is-decrypting');
        }
      }, 940);

      later(function () {
        if (clientBox) { clientBox.classList.remove('is-decrypting'); }
        if (packet) { packet.classList.remove('is-sending'); }
      }, 1680);

      later(runCycle, 3400);
    }

    motion.register(card, {
      onStart: function () {
        if (running) {
          return;
        }
        running = true;
        clearTimers();
        later(runCycle, 1100);
      },
      onPause: function (isReduced) {
        running = false;
        clearTimers();
        clearVisualClasses();
        if (isReduced) {
          recordIndex = 0;
          applyRecord(ZK_RECORDS[0]);
        }
      }
    });
  }

  function initSoundWaveObserver(motion) {
    var queueCard = document.getElementById('queue-card');
    if (!queueCard) {
      return;
    }
    motion.register(queueCard, {});
  }

  function initStationSelector(motion) {
    var shell = document.getElementById('istasyon-secici');
    if (!shell) {
      return;
    }
    var tabs = shell.querySelectorAll('.station-btn[role="tab"]');
    var panels = shell.querySelectorAll('.station-panel[role="tabpanel"]');
    if (!tabs.length || !panels.length) {
      return;
    }

    var currentIndex = 0;

    function activate(index, moveFocus) {
      if (index < 0 || index >= tabs.length) {
        return;
      }
      currentIndex = index;
      var activeControlId = tabs[index].getAttribute('aria-controls');

      for (var i = 0; i < tabs.length; i++) {
        var isCurrent = i === index;
        tabs[i].setAttribute('aria-selected', isCurrent ? 'true' : 'false');
        tabs[i].setAttribute('tabindex', isCurrent ? '0' : '-1');
      }

      for (var j = 0; j < panels.length; j++) {
        var show = panels[j].id === activeControlId;
        panels[j].hidden = !show;
        panels[j].classList.remove('is-entering');
        if (show && (!motion || !motion.isReduced())) {
          void panels[j].offsetWidth;
          panels[j].classList.add('is-entering');
        }
      }

      if (moveFocus) {
        tabs[index].focus();
      }
    }

    for (var t = 0; t < tabs.length; t++) {
      (function (idx) {
        tabs[idx].addEventListener('click', function () {
          activate(idx, false);
        });
        tabs[idx].addEventListener('keydown', function (event) {
          var next = resolveTabIndex(currentIndex, event.key, tabs.length);
          if (next >= 0) {
            event.preventDefault();
            activate(next, true);
          }
        });
      })(t);
    }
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
      ZK_RECORDS: ZK_RECORDS,
      YIELD_SERIES: YIELD_SERIES,
      TELEMETRY_CYCLE_MS: TELEMETRY_CYCLE_MS,
      cleanDigits: cleanDigits,
      buildDemoMessage: buildDemoMessage,
      buildWhatsappUrl: buildWhatsappUrl,
      buildMailtoUrl: buildMailtoUrl,
      validateDemoFields: validateDemoFields,
      nextCyclicIndex: nextCyclicIndex,
      resolveTabIndex: resolveTabIndex,
      easeOutCubic: easeOutCubic,
      scrambleHexString: scrambleHexString,
      computeTelemetrySegment: computeTelemetrySegment
    };
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      initMobileMenu();
      initDemoForm();
      var motion = createMotionController();
      initTelemetryFlow(motion);
      initPatronYieldChart(motion);
      initZeroKnowledgeAnimation(motion);
      initSoundWaveObserver(motion);
      initStationSelector(motion);
    });
  }
})();
