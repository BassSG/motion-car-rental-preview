/* Safeway Car Rentals · Premium Showroom Showcase Modal (Clean Header + 360° Pilot) */
(() => {
  'use strict';

  const SPIN_LABELS = Object.freeze([
    'หน้าเฉียงซ้าย',
    'หน้าตรง',
    'หน้าเฉียงขวา',
    'ด้านข้างขวา',
    'ท้ายเฉียงขวา',
    'ด้านท้าย',
    'ท้ายเฉียงซ้าย',
    'ด้านข้างซ้าย',
  ]);

  const FLEET = Object.freeze([
    {
      id: 'corolla-cross',
      anchor: 'corolla-cross',
      name: 'Toyota Corolla Cross 1.8 Hybrid',
      shortName: 'Corolla Cross',
      body: 'SUV',
      fuel: 'ไฮบริด',
      thumb: 'assets/drive-cross.webp',
      stage: 'assets/stage-corolla-cross.webp',
      spinFrames: [
        'assets/stage-corolla-cross.webp',
        'assets/spin-corolla-cross-1.webp',
        'assets/spin-corolla-cross-2.webp',
        'assets/spin-corolla-cross-3.webp',
        'assets/spin-corolla-cross-4.webp',
        'assets/spin-corolla-cross-5.webp',
        'assets/spin-corolla-cross-6.webp',
        'assets/spin-corolla-cross-7.webp',
      ],
      desc: 'SUV ไฮบริดที่ร้านแนะนำสำหรับเดินทางในเมืองและออกทริปต่างจังหวัด ขับนุ่ม ประหยัดน้ำมัน',
      containThumb: false,
    },
    {
      id: 'v23',
      anchor: 'v23',
      name: 'V23',
      shortName: 'V23',
      body: 'SUV',
      fuel: 'ไฟฟ้า',
      thumb: 'assets/drive-v23.webp',
      stage: 'assets/stage-v23.webp',
      desc: 'รถไฟฟ้าทรงกล่องดีไซน์เท่ โดดเด่นสำหรับขับในเมืองหรือทริปวันหยุด',
      containThumb: false,
    },
    {
      id: 'v-yaris',
      anchor: 'yaris-ativ',
      name: 'Toyota Yaris Ativ Premium',
      shortName: 'Yaris Ativ',
      body: 'Sedan',
      fuel: 'น้ำมัน',
      thumb: 'assets/drive-yaris.webp',
      stage: 'assets/stage-yaris.webp',
      desc: 'ซีดานสีเงิน เบาะหนังสีแดง เครื่องเสียง Pioneer ขับคล่องตัวทุกวัน',
      containThumb: false,
    },
    {
      id: 'jaecoo',
      anchor: 'jaecoo',
      name: 'JAECOO J5',
      shortName: 'JAECOO J5',
      body: 'SUV',
      fuel: 'ไฟฟ้า',
      thumb: 'assets/drive-jaecoo.webp',
      stage: 'assets/stage-jaecoo.webp',
      desc: 'รถ SUV ไฟฟ้าดีไซน์หรู ห้องโดยสารกว้าง สอบถามรุ่นย่อยและวันรับรถกับร้าน',
      containThumb: false,
    },
    {
      id: 'aion-ut',
      anchor: 'aion-ut',
      name: 'AION UT',
      shortName: 'AION UT',
      body: 'Hatchback',
      fuel: 'ไฟฟ้า',
      thumb: 'assets/drive-aion.webp',
      stage: 'assets/stage-aion.webp',
      desc: 'แฮทช์แบ็กไฟฟ้าขนาดคล่องตัว ขับง่ายจอดสะดวก สอบถามค่าเช่ารายวันหรือรายเดือน',
      containThumb: false,
    },
    {
      id: 'xpeng-l03',
      anchor: 'xpeng-l03',
      name: 'XPENG L03',
      shortName: 'XPENG L03',
      body: 'Fastback',
      fuel: 'ไฟฟ้า',
      thumb: 'assets/stage-xpeng.webp',
      stage: 'assets/stage-xpeng.webp',
      desc: 'ฟาสต์แบ็กไฟฟ้าทรงสปอร์ตพรีเมียม สอบถามรายละเอียดและค่าเช่ากับร้าน',
      containThumb: false,
    },
  ]);

  const ANCHOR_TO_ID = new Map(FLEET.map((item) => [item.anchor, item.id]));
  const ID_TO_CAR = new Map(FLEET.map((item) => [item.id, item]));
  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  const bangkokDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  function todayIso() {
    return bangkokDate.format(new Date());
  }

  function addDays(iso, delta) {
    const d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  }

  function isIso(value) {
    if (!ISO_RE.test(String(value || ''))) return false;
    const d = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
  }

  function formatMoney(amount) {
    const n = Math.round((Number(amount) || 0) * 100) / 100;
    if (!(n > 0)) return '';
    return n.toLocaleString('en-US', {
      minimumFractionDigits: Math.abs(n - Math.round(n)) > 1e-9 ? 2 : 0,
      maximumFractionDigits: 2,
    });
  }

  function shopLineUrl(car) {
    const cfg = window.SafewayLine && typeof window.SafewayLine.getConfig === 'function'
      ? window.SafewayLine.getConfig()
      : null;
    const lineId = String(cfg?.lineBasicId || cfg?.lineId || '@603cjcmq').trim() || '@603cjcmq';
    const base = 'https://line.me/R/oaMessage/' + encodeURIComponent(lineId);
    if (!car) return base;
    return base + '/?' + encodeURIComponent('สนใจสอบถามคิวและราคาเช่ารถรุ่น ' + car.name);
  }

  function resolveCarId(raw) {
    const val = String(raw || '').trim().toLowerCase().replace(/^#/, '');
    if (!val) return FLEET[0].id;
    if (ID_TO_CAR.has(val)) return val;
    if (ANCHOR_TO_ID.has(val)) return ANCHOR_TO_ID.get(val);
    const byName = FLEET.find((car) =>
      car.name.toLowerCase() === val
      || car.shortName.toLowerCase() === val
      || car.name.toLowerCase().includes(val)
    );
    return byName ? byName.id : FLEET[0].id;
  }

  function currentPage() {
    return document.body?.dataset?.page || '';
  }

  let backdrop = null;
  let dialog = null;
  let currentId = FLEET[0].id;
  let rentalType = 'daily';
  let carriedPickup = '';
  let carriedReturn = '';
  let isOpenState = false;
  let lastTrigger = null;
  let switchTimer = 0;

  // 360° turntable state
  let spinIndex = 0;
  let hasSpunOnce = false;
  let isDragging = false;
  let dragPointerId = null;
  let dragLastX = 0;
  let dragAccum = 0;
  let autoSpinTimer = 0;
  const spinPreloadedIds = new Set();
  const spinImageCache = new Map();
  const DRAG_STEP_PX = 34;
  const AUTO_SPIN_MS = 450;

  let els = {};

  function getCurrentCar() {
    return ID_TO_CAR.get(currentId) || FLEET[0];
  }

  function hasSpin(car) {
    return Boolean(car && Array.isArray(car.spinFrames) && car.spinFrames.length > 1);
  }

  function preloadSpinFrames(car) {
    if (!hasSpin(car) || spinPreloadedIds.has(car.id)) return;
    spinPreloadedIds.add(car.id);
    car.spinFrames.forEach((url) => {
      if (spinImageCache.has(url)) return;
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      spinImageCache.set(url, img);
    });
  }

  function stopAutoSpin() {
    if (autoSpinTimer) {
      window.clearInterval(autoSpinTimer);
      autoSpinTimer = 0;
    }
    if (els.autoSpin) {
      els.autoSpin.setAttribute('aria-pressed', 'false');
      els.autoSpin.textContent = '▶ หมุน 360°';
    }
  }

  function startAutoSpin() {
    const car = getCurrentCar();
    if (!hasSpin(car)) return;
    preloadSpinFrames(car);
    stopAutoSpin();
    hasSpunOnce = true;
    autoSpinTimer = window.setInterval(() => {
      const activeCar = getCurrentCar();
      if (!isOpenState || !hasSpin(activeCar)) {
        stopAutoSpin();
        return;
      }
      setSpinFrame(spinIndex + 1, { fromInteraction: true });
    }, AUTO_SPIN_MS);
    if (els.autoSpin) {
      els.autoSpin.setAttribute('aria-pressed', 'true');
      els.autoSpin.textContent = '⏸ หยุดหมุน';
    }
  }

  function toggleAutoSpin() {
    if (autoSpinTimer) {
      stopAutoSpin();
    } else {
      startAutoSpin();
    }
  }

  function renderSpinHud() {
    const car = getCurrentCar();
    const spinEnabled = hasSpin(car);
    els.viewport.classList.toggle('has-360', spinEnabled);
    els.spinBadge.hidden = !spinEnabled;
    els.spinBar.hidden = !spinEnabled;

    if (!spinEnabled) return;

    const label = SPIN_LABELS[spinIndex] || '';
    els.spinBadgeText.textContent = hasSpunOnce && label
      ? '360° · ' + label
      : '360° · ลากหมุนดูรอบคัน';

    els.angleBtns.forEach((btn) => {
      const target = Number(btn.dataset.sfAngle);
      let active = target === spinIndex;
      if (!active && target === 3 && spinIndex === 7) active = true;
      if (!active && target === 0 && spinIndex === 2) active = true;
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function setSpinFrame(nextIndex, options = {}) {
    const car = getCurrentCar();
    if (!hasSpin(car)) return;
    const len = car.spinFrames.length;
    spinIndex = ((nextIndex % len) + len) % len;
    if (options.fromInteraction) hasSpunOnce = true;
    const nextUrl = car.spinFrames[spinIndex];
    if (els.stageImg.getAttribute('src') !== nextUrl) {
      els.stageImg.classList.remove('is-switching');
      els.stageImg.src = nextUrl;
      const angleName = SPIN_LABELS[spinIndex] || '';
      els.stageImg.alt = car.name + (angleName ? ' มุม' + angleName : '') + ' บนแท่นโชว์รูม Safeway';
    }
    renderSpinHud();
  }

  function endDrag() {
    if (!isDragging) return;
    isDragging = false;
    dragPointerId = null;
    dragAccum = 0;
    els.viewport.classList.remove('is-dragging');
  }

  function createModal() {
    if (backdrop) return;
    backdrop = document.createElement('div');
    backdrop.className = 'sf-stage-backdrop';
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="sf-stage-dialog" role="dialog" aria-modal="true" aria-labelledby="sf-stage-title">
        <aside class="sf-stage-rail" aria-label="เลือกรุ่นรถในโชว์รูม">
          <div class="sf-stage-brand">
            <img src="assets/safeway-profile.jpg" alt="" width="34" height="34">
            <div class="sf-stage-brand-copy">
              <strong>safeway</strong>
              <small>Showroom</small>
            </div>
          </div>
          <p class="sf-stage-rail-label">รุ่นรถทั้งหมด (6)</p>
          <div class="sf-stage-models" data-sf-models role="group" aria-label="รุ่นรถ"></div>
          <div class="sf-stage-rail-foot">
            <a class="sf-stage-line-chip" data-sf-rail-line href="https://line.me/R/oaMessage/%40603cjcmq" target="_blank" rel="noopener noreferrer">
              <span class="sf-stage-line-badge">LINE</span>
              <span>@603cjcmq</span>
            </a>
          </div>
        </aside>

        <div class="sf-stage-main">
          <div class="sf-stage-topbar">
            <div class="sf-stage-heading-wrap">
              <h2 class="sf-stage-title" id="sf-stage-title">เลือกรถที่ต้องการ</h2>
              <span class="sf-stage-subtitle">Safeway Luxury Showroom</span>
            </div>
            <div class="sf-stage-top-actions">
              <div class="sf-stage-rental-switch" role="group" aria-label="ประเภทการเช่า">
                <button type="button" class="sf-stage-rental-btn" data-sf-rental="daily" aria-pressed="true">รายวัน</button>
                <button type="button" class="sf-stage-rental-btn" data-sf-rental="monthly" aria-pressed="false">รายเดือน</button>
              </div>
              <span class="sf-stage-counter" data-sf-counter>1 / 6</span>
              <button type="button" class="sf-stage-close" data-sf-close aria-label="ปิดหน้าต่างโชว์รถ">✕</button>
            </div>
          </div>

          <div class="sf-stage-grid">
            <article class="sf-stage-card">
              <div class="sf-stage-card-head">
                <div>
                  <p class="sf-stage-card-kicker" data-sf-kicker></p>
                  <h3 class="sf-stage-card-name" data-sf-name></h3>
                </div>
                <span class="sf-stage-check" aria-hidden="true">✓</span>
              </div>

              <div class="sf-stage-thumb-wrap">
                <img class="sf-stage-thumb" data-sf-thumb src="" alt="">
                <span class="sf-stage-queue-pill" data-sf-queue data-state="idle">เช็กวันว่างบนปฏิทิน</span>
              </div>

              <p class="sf-stage-desc" data-sf-desc></p>

              <div class="sf-stage-price-box">
                <div class="sf-stage-price-main" data-sf-price-main></div>
                <p class="sf-stage-price-sub" data-sf-price-sub></p>
              </div>

              <div class="sf-stage-card-pills">
                <a class="sf-stage-mini-btn" data-sf-detail-link href="cars.html">ดูรายละเอียด</a>
                <a class="sf-stage-mini-btn sf-stage-mini-btn--gold" data-sf-line-link href="https://line.me/R/oaMessage/%40603cjcmq" target="_blank" rel="noopener noreferrer">ทัก LINE ร้าน</a>
              </div>
            </article>

            <div class="sf-stage-hero">
              <div class="sf-stage-viewport" data-sf-viewport>
                <span class="sf-stage-caption"><b data-sf-stage-fuel></b> · <span data-sf-stage-body></span></span>
                <span class="sf-stage-360-badge" data-sf-360-badge hidden>
                  <span class="sf-stage-360-icon" aria-hidden="true">↻</span>
                  <span data-sf-360-text>360° · ลากหมุนดูรอบคัน</span>
                </span>
                <button type="button" class="sf-stage-nav sf-stage-nav--prev" data-sf-prev aria-label="รุ่นก่อนหน้า">‹</button>
                <img class="sf-stage-image" data-sf-stage-img src="" alt="" width="1280" height="720" draggable="false">
                <button type="button" class="sf-stage-nav sf-stage-nav--next" data-sf-next aria-label="รุ่นถัดไป">›</button>

                <div class="sf-stage-spin-bar" data-sf-spin-bar role="group" aria-label="ควบคุมมุมมอง 360 องศา" hidden>
                  <button type="button" class="sf-stage-spin-btn sf-stage-spin-btn--auto" data-sf-autospin aria-pressed="false">▶ หมุน 360°</button>
                  <button type="button" class="sf-stage-spin-btn" data-sf-angle="0" aria-pressed="true">หน้าเฉียง</button>
                  <button type="button" class="sf-stage-spin-btn" data-sf-angle="1" aria-pressed="false">หน้าตรง</button>
                  <button type="button" class="sf-stage-spin-btn" data-sf-angle="3" aria-pressed="false">ด้านข้าง</button>
                  <button type="button" class="sf-stage-spin-btn" data-sf-angle="5" aria-pressed="false">ด้านท้าย</button>
                </div>
              </div>

              <div class="sf-stage-actions">
                <button type="button" class="sf-stage-btn sf-stage-btn--secondary" data-sf-secondary>เช็กวันว่างคันนี้</button>
                <button type="button" class="sf-stage-btn sf-stage-btn--primary" data-sf-primary>จองรุ่นนี้เลย</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    dialog = backdrop.querySelector('.sf-stage-dialog');

    els = {
      models: backdrop.querySelector('[data-sf-models]'),
      counter: backdrop.querySelector('[data-sf-counter]'),
      close: backdrop.querySelector('[data-sf-close]'),
      rentalBtns: Array.from(backdrop.querySelectorAll('[data-sf-rental]')),
      kicker: backdrop.querySelector('[data-sf-kicker]'),
      name: backdrop.querySelector('[data-sf-name]'),
      thumb: backdrop.querySelector('[data-sf-thumb]'),
      queue: backdrop.querySelector('[data-sf-queue]'),
      desc: backdrop.querySelector('[data-sf-desc]'),
      priceMain: backdrop.querySelector('[data-sf-price-main]'),
      priceSub: backdrop.querySelector('[data-sf-price-sub]'),
      detailLink: backdrop.querySelector('[data-sf-detail-link]'),
      lineLink: backdrop.querySelector('[data-sf-line-link]'),
      railLine: backdrop.querySelector('[data-sf-rail-line]'),
      viewport: backdrop.querySelector('[data-sf-viewport]'),
      stageFuel: backdrop.querySelector('[data-sf-stage-fuel]'),
      stageBody: backdrop.querySelector('[data-sf-stage-body]'),
      stageImg: backdrop.querySelector('[data-sf-stage-img]'),
      spinBadge: backdrop.querySelector('[data-sf-360-badge]'),
      spinBadgeText: backdrop.querySelector('[data-sf-360-text]'),
      spinBar: backdrop.querySelector('[data-sf-spin-bar]'),
      autoSpin: backdrop.querySelector('[data-sf-autospin]'),
      angleBtns: Array.from(backdrop.querySelectorAll('[data-sf-angle]')),
      prev: backdrop.querySelector('[data-sf-prev]'),
      next: backdrop.querySelector('[data-sf-next]'),
      secondary: backdrop.querySelector('[data-sf-secondary]'),
      primary: backdrop.querySelector('[data-sf-primary]'),
    };

    // Build model rail buttons
    els.models.replaceChildren(...FLEET.map((car) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sf-stage-model-btn';
      btn.dataset.carId = car.id;
      btn.dataset.fuel = car.fuel;
      btn.setAttribute('aria-pressed', 'false');
      const tag = hasSpin(car) ? '<span class="sf-stage-360-tag">360°</span>' : '';
      btn.innerHTML = `<span class="sf-stage-model-dot" aria-hidden="true"></span><span class="sf-stage-model-text">${car.shortName}</span>${tag}`;
      btn.addEventListener('click', () => selectCar(car.id, true));
      return btn;
    }));

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeModal();
    });
    els.close.addEventListener('click', closeModal);
    els.prev.addEventListener('click', () => stepCar(-1));
    els.next.addEventListener('click', () => stepCar(1));

    els.rentalBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        rentalType = btn.dataset.sfRental === 'monthly' ? 'monthly' : 'daily';
        renderRentalButtons();
        renderCarDetails(false);
      });
    });

    // 360° controls
    els.autoSpin.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleAutoSpin();
    });

    els.angleBtns.forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        stopAutoSpin();
        const car = getCurrentCar();
        if (!hasSpin(car)) return;
        preloadSpinFrames(car);
        setSpinFrame(Number(btn.dataset.sfAngle) || 0, { fromInteraction: true });
      });
    });

    // Pointer drag-to-rotate on stage viewport
    els.viewport.addEventListener('pointerdown', (event) => {
      const car = getCurrentCar();
      if (!hasSpin(car)) return;
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      if (event.target instanceof Element && event.target.closest('button, a')) return;
      stopAutoSpin();
      preloadSpinFrames(car);
      isDragging = true;
      dragPointerId = event.pointerId;
      dragLastX = event.clientX;
      dragAccum = 0;
      els.viewport.classList.add('is-dragging');
      if (typeof els.viewport.setPointerCapture === 'function') {
        try {
          els.viewport.setPointerCapture(event.pointerId);
        } catch (err) {
          // Ignore synthetic pointer capture error
        }
      }
    });

    els.viewport.addEventListener('pointermove', (event) => {
      if (!isDragging || event.pointerId !== dragPointerId) return;
      const dx = event.clientX - dragLastX;
      dragLastX = event.clientX;
      dragAccum += dx;
      if (Math.abs(dragAccum) >= DRAG_STEP_PX) {
        const steps = Math.trunc(dragAccum / DRAG_STEP_PX);
        dragAccum -= steps * DRAG_STEP_PX;
        setSpinFrame(spinIndex + steps, { fromInteraction: true });
      }
    });

    els.viewport.addEventListener('pointerup', (event) => {
      if (event.pointerId === dragPointerId) endDrag();
    });
    els.viewport.addEventListener('pointercancel', endDrag);
    els.viewport.addEventListener('lostpointercapture', endDrag);

    els.secondary.addEventListener('click', handleSecondaryAction);
    els.primary.addEventListener('click', handlePrimaryAction);

    document.addEventListener('keydown', (event) => {
      if (!isOpenState) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        stepCar(-1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        stepCar(1);
      } else if (event.key === '[' && hasSpin(getCurrentCar())) {
        event.preventDefault();
        stopAutoSpin();
        preloadSpinFrames(getCurrentCar());
        setSpinFrame(spinIndex - 1, { fromInteraction: true });
      } else if (event.key === ']' && hasSpin(getCurrentCar())) {
        event.preventDefault();
        stopAutoSpin();
        preloadSpinFrames(getCurrentCar());
        setSpinFrame(spinIndex + 1, { fromInteraction: true });
      }
    });

    document.addEventListener('safeway:api-status', () => {
      if (isOpenState) renderCarDetails(false);
    });
  }

  function stepCar(delta) {
    const idx = FLEET.findIndex((car) => car.id === currentId);
    const nextIdx = (idx + delta + FLEET.length) % FLEET.length;
    selectCar(FLEET[nextIdx].id, true);
  }

  function liveVehiclePricing(carId) {
    const bridge = window.SafewayLine;
    const cfg = bridge && typeof bridge.getConfig === 'function' ? bridge.getConfig() : null;
    if (cfg && Array.isArray(cfg.vehicles)) {
      const found = cfg.vehicles.find((row) => row && row.id === carId && !row.demo && row.status === 'ready');
      if (found) {
        return {
          id: found.id,
          dailyRate: Number(found.dailyRate || found.daily_rate || 0),
          monthlyRate: Number(found.monthlyRate || found.monthly_rate || 0),
          color: found.color || '',
        };
      }
    }
    return null;
  }

  function renderRentalButtons() {
    els.rentalBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.sfRental === rentalType));
    });
  }

  function renderCarDetails(animateImage = false) {
    const car = getCurrentCar();
    const index = FLEET.findIndex((item) => item.id === car.id);
    const spinEnabled = hasSpin(car);

    els.counter.textContent = (index + 1) + ' / ' + FLEET.length;
    els.kicker.textContent = car.body + ' · ' + (car.fuel === 'ไฟฟ้า' ? 'ไฟฟ้า EV' : car.fuel);
    els.name.textContent = car.name;
    els.desc.textContent = car.desc;
    els.stageFuel.textContent = car.fuel === 'ไฟฟ้า' ? 'ไฟฟ้า EV' : car.fuel;
    els.stageBody.textContent = car.body;

    els.thumb.src = car.thumb;
    els.thumb.alt = car.name;
    els.thumb.classList.toggle('is-contain', Boolean(car.containThumb));

    const stageUrl = spinEnabled ? car.spinFrames[spinIndex] : car.stage;
    if (animateImage) {
      window.clearTimeout(switchTimer);
      els.stageImg.classList.add('is-switching');
      els.stageImg.src = stageUrl;
      els.stageImg.alt = car.name + ' บนแท่นโชว์รูม Safeway';
      switchTimer = window.setTimeout(() => {
        els.stageImg.classList.remove('is-switching');
      }, 90);
    } else {
      els.stageImg.classList.remove('is-switching');
      els.stageImg.src = stageUrl;
      els.stageImg.alt = car.name + ' บนแท่นโชว์รูม Safeway';
    }

    if (spinEnabled) {
      preloadSpinFrames(car);
    }
    renderSpinHud();

    // Update active rail button
    for (const btn of els.models.children) {
      const active = btn.dataset.carId === car.id;
      btn.setAttribute('aria-pressed', String(active));
      if (active && isOpenState && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }

    // Live pricing from API config (no invented rates)
    const pricing = liveVehiclePricing(car.id);
    const isMonthly = rentalType === 'monthly' && pricing && pricing.monthlyRate > 0;
    const unitRate = pricing
      ? (isMonthly ? pricing.monthlyRate : pricing.dailyRate)
      : 0;
    const unitLabel = isMonthly ? 'บาท/เดือน' : 'บาท/วัน';

    if (unitRate > 0) {
      els.priceMain.innerHTML = `<strong>${formatMoney(unitRate)}</strong><span>${unitLabel}</span>`;
      els.priceSub.textContent = 'เช็กวันว่างจริงบนปฏิทินก่อนจอง · เงินประกันและคิวยืนยันโดยร้าน';
    } else {
      els.priceMain.innerHTML = '<strong>สอบถามราคากับร้าน</strong>';
      els.priceSub.textContent = 'กดเช็กวันว่างหรือจองต่อ เพื่อให้ร้านยืนยันคิว ค่าเช่า และเงินประกัน';
    }

    // Clean highlight badge on thumbnail (no date-picker prompt)
    if (spinEnabled) {
      els.queue.dataset.state = 'spin';
      els.queue.textContent = '↻ หมุนดู 360° ได้';
    } else {
      els.queue.dataset.state = 'idle';
      els.queue.textContent = 'เช็กวันว่างบนปฏิทิน';
    }

    // Links and CTA labels per page
    const page = currentPage();
    els.detailLink.href = 'cars.html#' + car.anchor;
    els.lineLink.href = shopLineUrl(car);
    els.railLine.href = shopLineUrl(car);

    if (page === 'booking') {
      els.secondary.textContent = 'ปิดหน้าต่าง';
      els.primary.textContent = 'เลือกรุ่นนี้';
    } else {
      els.secondary.textContent = 'เช็กวันว่างคันนี้';
      els.primary.textContent = 'จองรุ่นนี้เลย';
    }
  }

  function selectCar(carId, animate = false) {
    stopAutoSpin();
    endDrag();
    currentId = resolveCarId(carId);
    spinIndex = 0;
    hasSpunOnce = false;
    renderCarDetails(animate);
  }

  function buildBookingUrl(car) {
    const params = new URLSearchParams({
      vehicle: car.id,
      model: car.name,
      calendar: '1',
    });
    if (rentalType === 'monthly' || rentalType === 'daily') {
      params.set('rental-type', rentalType);
    }
    if (carriedPickup) params.set('pickup', carriedPickup);
    if (carriedReturn) params.set('return', carriedReturn);
    const currentApi = new URLSearchParams(location.search).get('api');
    if (currentApi) params.set('api', currentApi);
    return 'booking.html?' + params.toString();
  }

  function handleSecondaryAction() {
    const car = getCurrentCar();
    const page = currentPage();
    if (page === 'booking') {
      closeModal();
      return;
    }
    if (page === 'cars') {
      closeModal();
      const trigger = document.querySelector(`[data-calendar-vehicle="${car.id}"]`);
      if (trigger instanceof HTMLElement) {
        trigger.click();
        return;
      }
    }
    const params = new URLSearchParams({ vehicle: car.id });
    const currentApi = new URLSearchParams(location.search).get('api');
    if (currentApi) params.set('api', currentApi);
    window.location.href = 'cars.html?' + params.toString() + '#car-calendar';
  }

  function handlePrimaryAction() {
    const car = getCurrentCar();
    const page = currentPage();
    if (page === 'booking') {
      document.dispatchEvent(new CustomEvent('safeway:showcase-apply', {
        detail: {
          vehicleId: car.id,
          rentalType,
        },
      }));
      closeModal();
      return;
    }
    window.location.href = buildBookingUrl(car);
  }

  function readInitialContext(options = {}) {
    const today = todayIso();
    let p = options.pickup || '';
    let r = options.returnDate || '';
    let type = options.rentalType || '';
    const page = currentPage();

    if (!p && page === 'home') {
      p = document.querySelector('#quick-pickup')?.value || '';
      r = document.querySelector('#quick-return')?.value || '';
    }
    if (page === 'booking') {
      const checked = document.querySelector('#inquiry input[name="rental-type"]:checked');
      if (!type && checked) type = checked.value;
    }

    carriedPickup = isIso(p) && p >= today ? p : '';
    const minRet = carriedPickup ? addDays(carriedPickup, 1) : addDays(today, 1);
    carriedReturn = isIso(r) && r >= minRet ? r : '';
    rentalType = type === 'monthly' ? 'monthly' : 'daily';
    renderRentalButtons();
  }

  function openModal(carId, options = {}) {
    createModal();
    stopAutoSpin();
    endDrag();
    lastTrigger = options.trigger || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    currentId = resolveCarId(carId);
    spinIndex = 0;
    hasSpunOnce = false;
    readInitialContext(options);

    isOpenState = true;
    backdrop.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    renderCarDetails(false);

    window.requestAnimationFrame(() => {
      if (!backdrop) return;
      backdrop.classList.add('is-open');
      void backdrop.offsetWidth;
      els.close?.focus({ preventScroll: true });
    });

    if (window.SafewayLine && window.SafewayLine.enabled && typeof window.SafewayLine.loadConfig === 'function') {
      void window.SafewayLine.loadConfig().then(() => {
        if (isOpenState) renderCarDetails(false);
      });
    }
  }

  function closeModal() {
    if (!isOpenState || !backdrop) return;
    stopAutoSpin();
    endDrag();
    isOpenState = false;
    backdrop.classList.remove('is-open');
    document.documentElement.style.overflow = '';
    window.setTimeout(() => {
      if (!isOpenState && backdrop) backdrop.hidden = true;
    }, 220);
    if (lastTrigger && typeof lastTrigger.focus === 'function' && document.contains(lastTrigger)) {
      lastTrigger.focus({ preventScroll: true });
    }
  }

  function bindStorefrontTriggers() {
    const page = currentPage();

    // 1. Carousel cards on index.html and cars.html
    document.querySelectorAll('.drive-rail a').forEach((link) => {
      link.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        const hash = (link.getAttribute('href') || '').split('#')[1] || '';
        const carId = resolveCarId(hash || link.querySelector('h3')?.textContent);
        event.preventDefault();
        openModal(carId, { trigger: link });
      });
    });

    // 2. Fleet card images on cars.html (keeps "ดูวันว่างของคันนี้" button untouched)
    if (page === 'cars') {
      document.querySelectorAll('.show-fleet-card').forEach((card) => {
        const carId = resolveCarId(card.id);
        const img = card.querySelector('.drive-detail');
        if (img) {
          img.tabIndex = 0;
          img.setAttribute('role', 'button');
          img.setAttribute('aria-label', 'เปิดดูโชว์รูม ' + (ID_TO_CAR.get(carId)?.name || ''));
          img.addEventListener('click', (event) => {
            event.preventDefault();
            openModal(carId, { trigger: img });
          });
          img.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openModal(carId, { trigger: img });
            }
          });
        }
      });
    }

    // 3. Dedicated showcase triggers on booking.html
    if (page === 'booking') {
      document.addEventListener('click', (event) => {
        const trigger = event.target instanceof Element ? event.target.closest('[data-open-showcase]') : null;
        if (!trigger) return;
        event.preventDefault();
        event.stopPropagation();
        const rawId = trigger.getAttribute('data-open-showcase')
          || document.querySelector('#selected-vehicle-id')?.value
          || FLEET[0].id;
        openModal(rawId, { trigger });
      });
    }
  }

  window.SafewayShowcase = {
    open: openModal,
    close: closeModal,
    isOpen: () => isOpenState,
    fleet: FLEET,
    setSpinFrame: (idx) => setSpinFrame(idx, { fromInteraction: true }),
    toggleAutoSpin,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindStorefrontTriggers, { once: true });
  } else {
    bindStorefrontTriggers();
  }
})();
