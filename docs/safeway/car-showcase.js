/* Safeway Car Rentals · Premium Showroom Showcase Modal */
(() => {
  'use strict';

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

  function diffDays(startIso, endIso) {
    const a = Date.parse(startIso + 'T00:00:00Z');
    const b = Date.parse(endIso + 'T00:00:00Z');
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
    return Math.round((b - a) / 86400000);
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
  let pickupVal = '';
  let returnVal = '';
  let isOpenState = false;
  let lastTrigger = null;
  let availabilitySeq = 0;
  let availabilityById = new Map();
  let availabilityState = 'idle'; // idle | loading | ready | error
  let switchTimer = 0;

  let els = {};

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
              <span class="sf-stage-counter" data-sf-counter>1 / 6</span>
              <button type="button" class="sf-stage-close" data-sf-close aria-label="ปิดหน้าต่างโชว์รถ">✕</button>
            </div>
          </div>

          <div class="sf-stage-controls">
            <label class="sf-stage-date-field">
              <span>วันรับรถ</span>
              <input type="date" data-sf-pickup lang="th" aria-label="วันรับรถ">
            </label>
            <label class="sf-stage-date-field">
              <span>วันคืนรถ</span>
              <input type="date" data-sf-return lang="th" aria-label="วันคืนรถ">
            </label>
            <div class="sf-stage-rental-switch" role="group" aria-label="ประเภทการเช่า">
              <button type="button" class="sf-stage-rental-btn" data-sf-rental="daily" aria-pressed="true">รายวัน</button>
              <button type="button" class="sf-stage-rental-btn" data-sf-rental="monthly" aria-pressed="false">รายเดือน</button>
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
                <span class="sf-stage-queue-pill" data-sf-queue data-state="idle">เลือกวันเพื่อเช็กคิว</span>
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
              <div class="sf-stage-viewport">
                <span class="sf-stage-caption"><b data-sf-stage-fuel></b> · <span data-sf-stage-body></span></span>
                <button type="button" class="sf-stage-nav sf-stage-nav--prev" data-sf-prev aria-label="รุ่นก่อนหน้า">‹</button>
                <img class="sf-stage-image" data-sf-stage-img src="" alt="" width="1280" height="720">
                <button type="button" class="sf-stage-nav sf-stage-nav--next" data-sf-next aria-label="รุ่นถัดไป">›</button>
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
      pickup: backdrop.querySelector('[data-sf-pickup]'),
      ret: backdrop.querySelector('[data-sf-return]'),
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
      stageFuel: backdrop.querySelector('[data-sf-stage-fuel]'),
      stageBody: backdrop.querySelector('[data-sf-stage-body]'),
      stageImg: backdrop.querySelector('[data-sf-stage-img]'),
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
      btn.innerHTML = `<span class="sf-stage-model-dot" aria-hidden="true"></span><span class="sf-stage-model-text">${car.shortName}</span>`;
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
        renderCarDetails();
      });
    });

    const handleDateInput = () => {
      const today = todayIso();
      els.pickup.min = today;
      pickupVal = isIso(els.pickup.value) && els.pickup.value >= today ? els.pickup.value : '';
      const minRet = pickupVal ? addDays(pickupVal, 1) : addDays(today, 1);
      els.ret.min = minRet;
      if (els.ret.value && els.ret.value < minRet) {
        els.ret.value = minRet;
      }
      returnVal = isIso(els.ret.value) && els.ret.value >= minRet ? els.ret.value : '';
      if (pickupVal && returnVal) {
        void loadAvailability();
      } else {
        availabilityState = 'idle';
        availabilityById = new Map();
        renderCarDetails();
      }
    };
    els.pickup.addEventListener('change', handleDateInput);
    els.ret.addEventListener('change', handleDateInput);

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
      }
    });

    document.addEventListener('safeway:api-status', () => {
      if (isOpenState) renderCarDetails();
    });
  }

  function stepCar(delta) {
    const idx = FLEET.findIndex((car) => car.id === currentId);
    const nextIdx = (idx + delta + FLEET.length) % FLEET.length;
    selectCar(FLEET[nextIdx].id, true);
  }

  function liveVehiclePricing(carId) {
    const slot = availabilityById.get(carId);
    if (slot) return slot;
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
          available: undefined,
        };
      }
    }
    return null;
  }

  async function loadAvailability() {
    const bridge = window.SafewayLine;
    if (!bridge || !bridge.enabled || !bridge.api || typeof bridge.api.availability !== 'function') {
      availabilityState = 'idle';
      availabilityById = new Map();
      renderCarDetails();
      return;
    }
    if (!pickupVal || !returnVal || returnVal <= pickupVal) return;
    const seq = ++availabilitySeq;
    availabilityState = 'loading';
    renderCarDetails();
    try {
      const res = await bridge.api.availability({
        startDate: pickupVal,
        endDate: returnVal,
        pickupTime: '09:00',
        returnTime: '09:00',
      });
      if (seq !== availabilitySeq) return;
      if (res && res.ok && Array.isArray(res.vehicles)) {
        const nextMap = new Map();
        for (const row of res.vehicles) {
          if (!row || row.demo || !row.id) continue;
          nextMap.set(row.id, {
            id: row.id,
            dailyRate: Number(row.dailyRate || row.daily_rate || 0),
            monthlyRate: Number(row.monthlyRate || row.monthly_rate || 0),
            color: row.color || '',
            available: typeof row.available === 'boolean' ? row.available : undefined,
          });
        }
        availabilityById = nextMap;
        availabilityState = 'ready';
      } else {
        availabilityState = 'error';
      }
    } catch (error) {
      if (seq !== availabilitySeq) return;
      availabilityState = 'error';
    }
    renderCarDetails();
  }

  function renderRentalButtons() {
    els.rentalBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.sfRental === rentalType));
    });
  }

  function renderCarDetails(animateImage = false) {
    const car = ID_TO_CAR.get(currentId) || FLEET[0];
    const index = FLEET.findIndex((item) => item.id === car.id);

    els.counter.textContent = (index + 1) + ' / ' + FLEET.length;
    els.kicker.textContent = car.body + ' · ' + (car.fuel === 'ไฟฟ้า' ? 'ไฟฟ้า EV' : car.fuel);
    els.name.textContent = car.name;
    els.desc.textContent = car.desc;
    els.stageFuel.textContent = car.fuel === 'ไฟฟ้า' ? 'ไฟฟ้า EV' : car.fuel;
    els.stageBody.textContent = car.body;

    els.thumb.src = car.thumb;
    els.thumb.alt = car.name;
    els.thumb.classList.toggle('is-contain', Boolean(car.containThumb));

    if (animateImage) {
      window.clearTimeout(switchTimer);
      els.stageImg.classList.add('is-switching');
      els.stageImg.src = car.stage;
      els.stageImg.alt = car.name + ' บนแท่นโชว์รูม Safeway';
      switchTimer = window.setTimeout(() => {
        els.stageImg.classList.remove('is-switching');
      }, 90);
    } else {
      els.stageImg.classList.remove('is-switching');
      els.stageImg.src = car.stage;
      els.stageImg.alt = car.name + ' บนแท่นโชว์รูม Safeway';
    }

    // Update active rail button
    for (const btn of els.models.children) {
      const active = btn.dataset.carId === car.id;
      btn.setAttribute('aria-pressed', String(active));
      if (active && isOpenState && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }

    // Pricing & live availability
    const pricing = liveVehiclePricing(car.id);
    const hasDates = Boolean(pickupVal && returnVal && returnVal > pickupVal);
    const days = hasDates ? diffDays(pickupVal, returnVal) : 0;
    const isMonthly = rentalType === 'monthly' && pricing && pricing.monthlyRate > 0;
    const unitRate = pricing
      ? (isMonthly ? pricing.monthlyRate : pricing.dailyRate)
      : 0;
    const unitLabel = isMonthly ? 'บาท/เดือน' : 'บาท/วัน';

    if (unitRate > 0) {
      els.priceMain.innerHTML = `<strong>${formatMoney(unitRate)}</strong><span>${unitLabel}</span>`;
      if (hasDates && days > 0) {
        const units = isMonthly ? Math.max(1, Math.ceil(days / 30)) : days;
        const total = unitRate * units;
        const unitWord = isMonthly ? 'เดือน' : 'วัน';
        els.priceSub.innerHTML = `ประมาณการ ${units} ${unitWord} <strong>≈ ${formatMoney(total)} บาท</strong> · เงินประกันและคิวยืนยันโดยร้าน`;
      } else {
        els.priceSub.textContent = 'เลือกวันรับ–คืนด้านบนเพื่อคำนวณค่าเช่าและเช็กคิว · เงินประกันและคิวยืนยันโดยร้าน';
      }
    } else {
      els.priceMain.innerHTML = '<strong>สอบถามราคากับร้าน</strong>';
      els.priceSub.textContent = 'เลือกวันรับ–คืนแล้วกดจองต่อ เพื่อให้ร้านยืนยันคิว ค่าเช่า และเงินประกัน';
    }

    // Queue badge
    if (!hasDates) {
      els.queue.dataset.state = 'idle';
      els.queue.textContent = 'เลือกวันเพื่อเช็กคิว';
    } else if (availabilityState === 'loading') {
      els.queue.dataset.state = 'idle';
      els.queue.textContent = 'กำลังเช็กคิว…';
    } else if (availabilityState === 'ready' && pricing && typeof pricing.available === 'boolean') {
      els.queue.dataset.state = pricing.available ? 'free' : 'busy';
      els.queue.textContent = pricing.available ? '✓ ว่างในช่วงวันที่เลือก' : 'ช่วงวันที่เลือกไม่ว่าง';
    } else {
      els.queue.dataset.state = 'idle';
      els.queue.textContent = 'ร้านยืนยันคิว';
    }

    // Links and CTA labels per page
    const page = currentPage();
    els.detailLink.href = 'cars.html#' + car.anchor;
    els.lineLink.href = shopLineUrl(car);
    els.railLine.href = shopLineUrl(car);

    if (page === 'booking') {
      els.secondary.textContent = 'ปิดหน้าต่าง';
      els.primary.textContent = 'เลือกรุ่นนี้และใช้วันนี้';
    } else {
      els.secondary.textContent = 'เช็กวันว่างคันนี้';
      els.primary.textContent = 'จองรุ่นนี้เลย';
    }
  }

  function selectCar(carId, animate = false) {
    currentId = resolveCarId(carId);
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
    if (pickupVal) params.set('pickup', pickupVal);
    if (returnVal) params.set('return', returnVal);
    const currentApi = new URLSearchParams(location.search).get('api');
    if (currentApi) params.set('api', currentApi);
    return 'booking.html?' + params.toString();
  }

  function handleSecondaryAction() {
    const car = ID_TO_CAR.get(currentId) || FLEET[0];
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
    const car = ID_TO_CAR.get(currentId) || FLEET[0];
    const page = currentPage();
    if (page === 'booking') {
      document.dispatchEvent(new CustomEvent('safeway:showcase-apply', {
        detail: {
          vehicleId: car.id,
          pickup: pickupVal,
          returnDate: returnVal,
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
    if (!p && page === 'booking') {
      p = document.querySelector('#pickup')?.value || '';
      r = document.querySelector('#return')?.value || '';
      const checked = document.querySelector('#inquiry input[name="rental-type"]:checked');
      if (!type && checked) type = checked.value;
    }

    pickupVal = isIso(p) && p >= today ? p : '';
    const minRet = pickupVal ? addDays(pickupVal, 1) : addDays(today, 1);
    returnVal = isIso(r) && r >= minRet ? r : '';
    rentalType = type === 'monthly' ? 'monthly' : 'daily';

    els.pickup.min = today;
    els.pickup.value = pickupVal;
    els.ret.min = minRet;
    els.ret.value = returnVal;
    renderRentalButtons();
  }

  function openModal(carId, options = {}) {
    createModal();
    lastTrigger = options.trigger || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    currentId = resolveCarId(carId);
    readInitialContext(options);

    availabilityById = new Map();
    availabilityState = 'idle';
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

    if (pickupVal && returnVal) {
      void loadAvailability();
    } else if (window.SafewayLine && window.SafewayLine.enabled && typeof window.SafewayLine.loadConfig === 'function') {
      void window.SafewayLine.loadConfig().then(() => {
        if (isOpenState) renderCarDetails(false);
      });
    }
  }

  function closeModal() {
    if (!isOpenState || !backdrop) return;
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

    // 2. Fleet card images & titles on cars.html (keeps "ดูวันว่างของคันนี้" button untouched)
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
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindStorefrontTriggers, { once: true });
  } else {
    bindStorefrontTriggers();
  }
})();
