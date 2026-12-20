/* Safeway Car Rentals · date limits, booking message builder and live summary */
(() => {
  const shopLine = 'https://line.me/R/oaMessage/%40safeway789';
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const shopCalendar = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const thaiLongCalendar = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const thaiShortCalendar = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  function todayInBangkok() {
    const parts = Object.fromEntries(shopCalendar.formatToParts().map(({ type, value }) => [type, value]));
    return [parts.year, parts.month, parts.day].join('-');
  }

  function isIsoDate(value) {
    if (!ISO_DATE.test(value || '')) return false;
    const date = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function thaiLongDate(isoDate) {
    return thaiLongCalendar.format(new Date(isoDate + 'T00:00:00Z'));
  }

  function thaiShortDate(isoDate) {
    return thaiShortCalendar.format(new Date(isoDate + 'T00:00:00Z'));
  }

  // Segmented radio styling fallback for browsers without :has()
  function paintSegmented(group) {
    group.querySelectorAll('label').forEach((label) => {
      const input = label.querySelector('input[type="radio"]');
      if (input) label.classList.toggle('is-checked', input.checked);
    });
  }

  document.querySelectorAll('.segmented').forEach((group) => {
    paintSegmented(group);
    group.querySelectorAll('input[type="radio"]').forEach((input) => {
      input.addEventListener('change', () => paintSegmented(group));
    });
  });

  // Keep pickup/return limits in sync on every form that has a date pair
  function syncDateLimits(form) {
    const pickup = form.querySelector('input[type="date"][name="pickup"]');
    const returnDate = form.querySelector('input[type="date"][name="return"]');
    if (!pickup || !returnDate) return;

    const today = todayInBangkok();
    pickup.min = today;
    const earliestReturn = pickup.value && pickup.value > today ? pickup.value : today;
    returnDate.min = earliestReturn;
    if (returnDate.value && returnDate.value < earliestReturn) returnDate.value = '';
  }

  const dateForms = Array.from(document.querySelectorAll('form.js-booking-dates'));
  dateForms.forEach((form) => {
    syncDateLimits(form);
    const handleDateChange = (event) => {
      if (event.target instanceof HTMLInputElement && event.target.type === 'date') {
        syncDateLimits(form);
      }
    };
    form.addEventListener('input', handleDateChange);
    form.addEventListener('change', handleDateChange);
  });

  // Booking page
  const form = document.querySelector('#inquiry');
  const params = new URLSearchParams(location.search);
  if (!form) return;

  const requestedModel = (params.get('model') || '').trim().slice(0, 120);
  const exactCalendarCar = params.get('calendar') === '1';
  const pickup = form.querySelector('input[name="pickup"]');
  const returnDate = form.querySelector('input[name="return"]');
  const pickupTime = form.querySelector('#pickup-time');
  const returnTime = form.querySelector('#return-time');
  const defaultTime = '09:00';
  for (const field of [pickupTime, returnTime]) {
    const slots = [];
    for (let minutes = 8 * 60; minutes <= 20 * 60; minutes += 30) {
      const hour = String(Math.floor(minutes / 60)).padStart(2, '0');
      const minute = String(minutes % 60).padStart(2, '0');
      const time = hour + ':' + minute;
      slots.push(new Option(time + ' น.', time, time === defaultTime));
    }
    field.replaceChildren(...slots);
    field.value = defaultTime;
  }
  let returnTimeEdited = false;
  const destinationSelect = form.querySelector('#destination-province');
  const priceEstimate = document.querySelector('#price-estimate');
  const tripNoteInput = form.querySelector('#trip-note');
  const vehicleGrid = document.querySelector('#vehicle-grid');
  const vehicleStatus = document.querySelector('#vehicle-availability-status');
  const vehicleMsg = document.querySelector('#vehicle-picker-msg');
  const selectedVehicleInput = document.querySelector('#selected-vehicle-id');
  const preview = document.querySelector('#message-preview');
  const previewTitle = document.querySelector('#message-title');
  const lineLink = document.querySelector('#line-message');
  const message = document.querySelector('#message');
  const previewContactWarning = document.querySelector('#preview-contact-warning');
  const copyButton = document.querySelector('#copy-message');
  const copyStatus = document.querySelector('#copy-status');
  const prefillNote = document.querySelector('#prefill-note');
  const customerName = document.querySelector('#customer-name');
  const customerPhone = document.querySelector('#customer-phone');
  const customerEmail = document.querySelector('#customer-email');
  const customerLine = document.querySelector('#customer-line');
  const adminSaveNote = document.querySelector('#admin-save-note');
  const demoMode = params.get('demo') === '1';
  const submitDemoButton = demoMode ? document.querySelector('#submit-demo-request') : null;
  const demoNotice = document.querySelector('#demo-request-notice');
  if (submitDemoButton) submitDemoButton.hidden = false;
  if (demoNotice && demoMode) demoNotice.hidden = false;
  const preferredModelNote = document.querySelector('#preferred-model-note');
  const lineBanner = document.querySelector('#line-connected-banner');
  const lineBannerName = document.querySelector('#line-connected-name');
  const lineBannerAvatar = document.querySelector('#line-connected-avatar');
  const lineSyncResult = document.querySelector('#line-sync-result');
  const LineBridge = window.SafewayLine || null;
  const LINE_FALLBACK_AVATAR = 'assets/safeway-profile.jpg';
  const submissionKeyPrefix = 'safeway-booking-demo-request-v1:';
  let savingDemoRequest = false;
  let pendingLineSync = null;
  let previewSnapshot = '';
  let selectedVehicleId = '';
  let selectedVehicleNotice = '';
  let selectedVehicleNoticeTone = 'warn';
  let availabilityList = [];
  let availabilityState = 'dates_missing';
  let availabilitySeq = 0;
  let availabilityPromise = null;
  let initialVehicleQueryPending = '';
  const summary = {
    type: document.querySelector('#summary-type'),
    pickup: document.querySelector('#summary-pickup'),
    returnDate: document.querySelector('#summary-return'),
    province: document.querySelector('#summary-province'),
    model: document.querySelector('#summary-model'),
  };

  const FALLBACK_PROVINCE = Object.freeze({
    code: 'bangkok',
    name: 'กรุงเทพมหานคร',
    zone: 'bangkok_vicinity',
    zoneLabel: 'กรุงเทพฯ และปริมณฑล (ราคาเดียวกัน)',
  });

  function selectedRentalType() {
    const checked = form.querySelector('input[name="rental-type"]:checked');
    return checked && checked.value === 'monthly' ? 'monthly' : 'daily';
  }

  function selectedProvince() {
    const Store = window.SafewayStore;
    const raw = destinationSelect ? destinationSelect.value : '';
    try {
      const info = Store && typeof Store.provinceInfo === 'function' ? Store.provinceInfo(raw) : null;
      if (info) return info;
    } catch (error) { /* fall through to Bangkok default */ }
    return FALLBACK_PROVINCE;
  }

  function currentProvincePricing() {
    const Store = window.SafewayStore;
    if (!Store) return {};
    try {
      const cfg = LineBridge && typeof LineBridge.getConfig === 'function' ? LineBridge.getConfig() : null;
      if (cfg && cfg.provincePricing) return Store.normalizeProvincePricing(cfg.provincePricing);
      const db = Store.load();
      return Store.normalizeProvincePricing(db && db.settings ? db.settings.provincePricing : null);
    } catch (error) {
      return Store.defaultProvincePricing();
    }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function todayIso() {
    return todayInBangkok();
  }

  function currentRange() {
    const start = pickup ? pickup.value : '';
    const end = returnDate ? returnDate.value : '';
    const validStart = isIsoDate(start) && start >= todayIso();
    const validEnd = isIsoDate(end) && validStart && end > start;
    const validTimes = Boolean(pickupTime.value && returnTime.value && pickupTime.validity.valid && returnTime.validity.valid);
    return {
      valid: Boolean(validStart && validEnd && validTimes),
      start, end, validTimes,
      pickupTime: pickupTime.value, returnTime: returnTime.value,
      bothDates: Boolean(isIsoDate(start) && isIsoDate(end)),
    };
  }

  function normalizeVehicle(raw) {
    const v = raw && typeof raw === 'object' ? raw : {};
    return {
      id: String(v.id || '').trim(),
      name: String(v.name || '').trim(),
      shortName: String(v.shortName || v.short || v.name || '').trim(),
      color: String(v.color || '').trim(),
      plate: String(v.plate || '').trim(),
      dailyRate: Math.max(0, Number(v.dailyRate != null ? v.dailyRate : v.daily_rate) || 0),
      monthlyRate: Math.max(0, Number(v.monthlyRate != null ? v.monthlyRate : v.monthly_rate) || 0),
      imageUrl: String(v.imageUrl || v.image_url || '').trim(),
      demo: Boolean(v.demo),
      available: v.available === undefined ? true : Boolean(v.available),
    };
  }

  function readyVehiclesFromConfig() {
    const cfg = LineBridge && typeof LineBridge.getConfig === 'function' ? LineBridge.getConfig() : null;
    if (!cfg || cfg.ok === false || !Array.isArray(cfg.vehicles)) return null;
    return cfg.vehicles.filter((v) => v && v.status === 'ready').map(normalizeVehicle).filter((v) => v.id);
  }

  function readyVehiclesFromStore() {
    try {
      const db = window.SafewayStore ? window.SafewayStore.load() : null;
      return (db && Array.isArray(db.vehicles) ? db.vehicles : []).filter((v) => v && v.status === 'ready').map(normalizeVehicle).filter((v) => v.id && (!exactCalendarCar || !v.demo));
    } catch (error) { return []; }
  }

  function readyVehiclesList() {
    const fromConfig = readyVehiclesFromConfig();
    const vehicles = fromConfig || readyVehiclesFromStore();
    return exactCalendarCar ? vehicles.filter((v) => !v.demo) : vehicles;
  }

  function findVehicleById(id) {
    const wanted = String(id || '').trim();
    if (!wanted) return null;
    const lists = [availabilityList, readyVehiclesList()];
    for (let i = 0; i < lists.length; i += 1) {
      const found = (lists[i] || []).find((v) => v && v.id === wanted);
      if (found) return found;
    }
    return null;
  }

  function selectedVehicle() {
    return findVehicleById(selectedVehicleId);
  }

  function matchVehicleQuery(query, list) {
    const value = String(query || '').trim();
    const vehicles = Array.isArray(list) ? list : [];
    if (exactCalendarCar) return vehicles.find((v) => v.id === value && !v.demo) || null;
    const wanted = value.toLowerCase();
    if (!wanted || !vehicles.length) return null;
    const exact = vehicles.find((v) => v.id.toLowerCase() === wanted || v.name.toLowerCase() === wanted || v.shortName.toLowerCase() === wanted);
    if (exact) return exact;
    return vehicles.find((v) => {
      const name = v.name.toLowerCase();
      const short = v.shortName.toLowerCase();
      return (name && (name.includes(wanted) || wanted.includes(name))) || (short && wanted.includes(short));
    }) || null;
  }

  function vehicleDailyAdjusted(vehicle) {
    const Store = window.SafewayStore;
    const base = Math.max(0, Number(vehicle && vehicle.dailyRate) || 0);
    if (!Store) return base;
    return Store.provinceRate(base, selectedProvince().code, currentProvincePricing());
  }

  function vehicleEffectiveRate(vehicle) {
    const Store = window.SafewayStore;
    const type = selectedRentalType();
    const base = type === 'monthly' && Number(vehicle && vehicle.monthlyRate) > 0
      ? Number(vehicle.monthlyRate)
      : Math.max(0, Number(vehicle && vehicle.dailyRate) || 0);
    if (!Store) return base;
    return Store.provinceRate(base, selectedProvince().code, currentProvincePricing());
  }

  function rentalUnitsFor(type, range) {
    const Store = window.SafewayStore;
    if (!Store || !range || !range.valid) return 0;
    const extraDay = range.returnTime > range.pickupTime ? 1 : 0;
    const days = Math.max(1, Store.diffDays(range.start, range.end) + extraDay);
    return type === 'monthly' ? Math.max(1, Math.ceil(days / 30)) : days;
  }

  function setVehicleNotice(text, tone = 'warn') {
    selectedVehicleNotice = String(text || '');
    selectedVehicleNoticeTone = tone;
  }

  function vehicleCardHtml(vehicle, range) {
    const Store = window.SafewayStore;
    const province = selectedProvince();
    const pricing = currentProvincePricing();
    const multiplier = Number(pricing[province.code]) > 0 ? Number(pricing[province.code]) : 1;
    const selected = vehicle.id === selectedVehicleId;
    const daily = vehicleDailyAdjusted(vehicle);
    const type = selectedRentalType();
    const unitLabel = type === 'monthly' ? 'เดือน' : 'วัน';
    const units = range.valid ? rentalUnitsFor(type, range) : 0;
    const total = units > 0 ? Store.round2(vehicleEffectiveRate(vehicle) * units) : 0;
    const metaBits = [vehicle.color || '', vehicle.plate ? 'ทะเบียน ' + vehicle.plate : ''].filter(Boolean).join(' · ');
    const imageUrl = vehicle.imageUrl || '';
    const media = imageUrl
      ? `<span class="vehicle-card-media"><img src="${escapeHtml(imageUrl)}" alt="" loading="lazy"></span>`
      : `<span class="vehicle-card-media vehicle-card-media--placeholder" aria-hidden="true"><svg viewBox="0 0 48 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 15v-3l3-6.2A3 3 0 0 1 10.7 4h14.6a3 3 0 0 1 2.7 1.8L31 12v3"/><path d="M3.5 15h29"/><circle cx="10" cy="16.5" r="2.6"/><circle cx="25" cy="16.5" r="2.6"/><path d="M12.6 16.5h9.8"/></svg><span>${escapeHtml(vehicle.shortName || vehicle.name)}</span></span>`;
    return `<label class="vehicle-card${selected ? ' is-selected' : ''}" data-vehicle-card data-vehicle-id="${escapeHtml(vehicle.id)}">
      <input type="radio" name="vehicle-choice" value="${escapeHtml(vehicle.id)}" class="vehicle-radio"${selected ? ' checked' : ''}>
      <span class="vehicle-card-head">
        <span class="vehicle-card-name">${escapeHtml(vehicle.name)}</span>
        <span class="vehicle-card-badges">${vehicle.demo ? '<span class="vehicle-badge-demo">ตัวอย่าง</span>' : ''}<span class="vehicle-card-check" aria-hidden="true">✓</span></span>
      </span>
      ${media}
      <span class="vehicle-card-meta">${escapeHtml(metaBits || 'รายละเอียดรุ่นตามที่ร้านแจ้ง')}</span>
      <span class="vehicle-card-price"><strong>${Store.money(daily)} บาท/วัน</strong><small>${escapeHtml(province.name)}${multiplier !== 1 ? ' · ×' + multiplier.toFixed(2) : ' · ราคาปกติ'}</small></span>
      ${range.valid ? `<span class="vehicle-card-total">รวม ${units} ${escapeHtml(unitLabel)} ≈ ${Store.money(total)} บาท</span>` : ''}
    </label>`;
  }

  function renderVehicleMessage() {
    if (!vehicleMsg) return;
    const range = currentRange();
    const availableCount = availabilityList.filter((v) => v.available).length;
    let text = '';
    let tone = 'warn';
    if (range.valid && availabilityState === 'ready' && availableCount === 0) {
      text = 'ไม่มีรถว่างในช่วงวันที่เลือก แนะนำให้เปลี่ยนวันรับ–คืนหรือทัก LINE @safeway789';
      tone = 'error';
    } else if (selectedVehicleNotice) {
      text = selectedVehicleNotice;
      tone = selectedVehicleNoticeTone;
    }
    if (text) {
      vehicleMsg.hidden = false;
      vehicleMsg.textContent = text;
      vehicleMsg.className = 'vehicle-picker-msg' + (tone === 'error' ? ' is-error' : tone === 'info' ? ' is-info' : '');
    } else {
      vehicleMsg.hidden = true;
      vehicleMsg.textContent = '';
      vehicleMsg.className = 'vehicle-picker-msg';
    }
  }

  function renderVehiclePicker() {
    if (!vehicleGrid || !vehicleStatus) return;
    const Store = window.SafewayStore;
    const range = currentRange();
    let candidates = [];
    let statusText = '';
    if (!range.valid) {
      candidates = readyVehiclesList();
      statusText = range.bothDates && range.start && range.end && range.end <= range.start
        ? 'กรุณาเลือกวันคืนรถหลังวันรับรถ (อย่างน้อย 1 วัน) เพื่อคัดเฉพาะรถที่ว่างจริง'
        : 'เลือกวันรับ–คืนเพื่อคัดเฉพาะรถที่ว่างจริง · แสดงรถพร้อมให้บริการทั้งหมด ' + candidates.length + ' รุ่น';
    } else if (availabilityState === 'loading') {
      statusText = 'กำลังตรวจสอบรถว่างในช่วงวันที่เลือก…';
    } else if (availabilityState === 'error') {
      statusText = 'ตรวจสอบรถว่างไม่สำเร็จ กรุณาลองใหม่อีกครั้งหรือทัก LINE @safeway789';
    } else {
      candidates = availabilityList.filter((v) => v.available);
      statusText = 'ว่าง ' + candidates.length + ' จาก ' + availabilityList.length + ' รุ่นในช่วงวันที่เลือก';
    }
    vehicleStatus.textContent = statusText;
    vehicleStatus.classList.toggle('is-empty', range.valid && availabilityState === 'ready' && candidates.length === 0);
    let gridHtml = '';
    if (!Store || !candidates.length) {
      let emptyText = '<strong>ไม่พบรถพร้อมให้บริการ</strong><span>กรุณาทัก LINE @safeway789 เพื่อให้ร้านช่วยตรวจสอบคิวรถ</span>';
      if (availabilityState === 'loading' && range.valid) {
        emptyText = '<strong>กำลังตรวจสอบรถว่าง…</strong><span>ระบบกำลังคัดเฉพาะรถที่ว่างในช่วงวันที่เลือก</span>';
      } else if (availabilityState === 'error' && range.valid) {
        emptyText = '<strong>ตรวจสอบรถว่างไม่สำเร็จ</strong><span>กรุณาลองใหม่อีกครั้งหรือทัก LINE @safeway789</span>';
      } else if (range.valid && availabilityState === 'ready') {
        emptyText = '<strong>ไม่มีรถว่างในช่วงวันที่เลือก</strong><span>ลองเปลี่ยนวันรับ–คืน หรือทัก LINE @safeway789 เพื่อให้ร้านช่วยจัดคิว</span>';
      }
      gridHtml = `<div class="vehicle-empty">${emptyText}</div>`;
    } else {
      gridHtml = candidates.map((v) => vehicleCardHtml(v, range)).join('');
    }
    if (vehicleGrid.dataset.renderHtml !== gridHtml) {
      // Re-rendering replaces the radio the visitor just activated; restore keyboard focus on
      // the same vehicle card so arrow keys continue to work without losing the selection.
      const active = document.activeElement;
      const activeVehicle = active && active.matches && active.matches('input[name="vehicle-choice"]') ? active.value : '';
      vehicleGrid.innerHTML = gridHtml;
      vehicleGrid.dataset.renderHtml = gridHtml;
      if (activeVehicle) {
        const radios = vehicleGrid.querySelectorAll('input[name="vehicle-choice"]');
        for (let i = 0; i < radios.length; i += 1) {
          if (radios[i].value === activeVehicle) {
            try { radios[i].focus({ preventScroll: true }); } catch (error) { /* older browsers */ }
            break;
          }
        }
      }
    }
    renderVehicleMessage();
  }

  function chooseVehicle(id) {
    if (!id || id === selectedVehicleId) return;
    const range = currentRange();
    const pool = range.valid && availabilityState === 'ready' ? availabilityList : readyVehiclesList();
    const candidate = (pool || []).find((v) => v && v.id === id);
    if (!candidate) {
      // While the Worker is still answering, keep the optimistic choice only if the car exists in
      // the ready fleet; refreshAvailability() will clear it when it is not actually free.
      const known = findVehicleById(id);
      if (!known) return;
    }
    if (range.valid && availabilityState === 'ready' && candidate && !candidate.available) {
      setVehicleNotice('รถคันนี้ไม่ว่างในช่วงวันที่เลือก กรุณาเลือกคันที่ว่างแทน', 'warn');
      renderVehiclePicker();
      return;
    }
    selectedVehicleId = candidate ? candidate.id : id;
    initialVehicleQueryPending = '';
    setVehicleNotice('');
    updateSummary();
    if (!preview.hidden) {
      if (previewSnapshot && currentFormSnapshot() === previewSnapshot) return;
      hidePreview();
    }
  }

  function vehicleSelectionError() {
    const range = currentRange();
    if (range.bothDates && range.start && range.end && range.start >= todayIso() && range.end <= range.start) {
      return 'กรุณาเลือกวันคืนรถหลังวันรับรถ (อย่างน้อย 1 วัน)';
    }
    if (!range.validTimes) return 'กรุณาระบุเวลารับรถและเวลาคืนรถ';
    if (range.valid) {
      if (availabilityState === 'loading' || !availabilityState || availabilityState === 'dates_missing') {
        return 'กำลังตรวจสอบรถว่างในช่วงวันที่เลือก กรุณารอสักครู่';
      }
      if (availabilityState === 'error') {
        return 'ตรวจสอบรถว่างไม่สำเร็จ กรุณาลองใหม่อีกครั้งหรือทัก LINE @safeway789';
      }
      if (!availabilityList.length) return 'ไม่มีรถว่างในช่วงวันที่เลือก กรุณาเปลี่ยนวันหรือทัก LINE @safeway789';
    }
    const selected = selectedVehicle();
    if (!selectedVehicleId || !selected) return 'กรุณาเลือกรถที่ต้องการก่อนส่งคำขอจอง';
    if (range.valid) {
      const current = availabilityList.find((v) => v && v.id === selectedVehicleId);
      if (!current || !current.available) return 'รถที่เลือกไว้ไม่ว่างในช่วงวันที่เลือก กรุณาเลือกคันที่ว่างแทน';
    }
    return '';
  }

  function validateVehicleSelection(showMessage = true) {
    const error = vehicleSelectionError();
    if (!error) return true;
    if (showMessage) {
      setVehicleNotice(error, 'error');
      renderVehicleMessage();
      if (vehicleMsg) {
        try { vehicleMsg.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch (errorScroll) {}
      }
    }
    return false;
  }

  function computeLocalAvailability(range) {
    const Store = window.SafewayStore;
    const ready = readyVehiclesFromStore();
    if (!Store) return ready.map((v) => Object.assign({}, v, { available: true }));
    try {
      const db = Store.load();
      const free = Store.freeVehiclesFor(db, {
        pickup: range.start,
        return: range.end,
        pickupTime: range.pickupTime,
        returnTime: range.returnTime,
        type: selectedRentalType(),
        status: 'confirmed',
      });
      const freeIds = new Set((free || []).map((v) => v.id));
      return ready.map((v) => Object.assign({}, v, { available: freeIds.has(v.id) }));
    } catch (error) {
      return ready.map((v) => Object.assign({}, v, { available: true }));
    }
  }

  function applyAvailabilitySelection() {
    const range = currentRange();
    if (!range.valid || availabilityState !== 'ready') return;
    const availableIds = new Set(availabilityList.filter((v) => v.available).map((v) => v.id));
    if (selectedVehicleId && !availableIds.has(selectedVehicleId)) {
      const previous = findVehicleById(selectedVehicleId);
      const previousName = previous && previous.name ? previous.name : 'รถที่เลือกไว้';
      selectedVehicleId = '';
      setVehicleNotice('รถที่คุณเลือกไว้ (' + previousName + ') ไม่ว่างในช่วงวันที่เลือก กรุณาเลือกคันที่ว่างแทน', 'warn');
      if (!preview.hidden) hidePreview();
    }
    if (!selectedVehicleId && initialVehicleQueryPending) {
      const linked = matchVehicleQuery(initialVehicleQueryPending, availabilityList);
      if (linked && availableIds.has(linked.id)) {
        selectedVehicleId = linked.id;
        setVehicleNotice('เลือกรถ ' + linked.name + ' จากลิงก์ให้แล้ว', 'info');
      } else if (linked) {
        setVehicleNotice('รถที่ระบุในลิงก์ (' + linked.name + ') ไม่ว่างในช่วงวันที่เลือก กรุณาเลือกคันที่ว่างแทน', 'warn');
      } else {
        setVehicleNotice('ไม่พบรถตามลิงก์ที่ระบุในช่วงวันที่เลือก กรุณาเลือกคันที่ว่างแทน', 'warn');
      }
    }
    initialVehicleQueryPending = '';
  }

  async function refreshAvailability() {
    const seq = ++availabilitySeq;
    setVehicleNotice('');
    const range = currentRange();
    if (!range.valid) {
      availabilityState = 'dates_missing';
      availabilityList = [];
      availabilityPromise = Promise.resolve();
      updateSummary();
      return;
    }
    if (LineBridge && LineBridge.enabled && typeof LineBridge.availability === 'function') {
      availabilityState = 'loading';
      availabilityList = [];
      updateSummary();
      const pending = (async () => {
        let res = null;
        try {
          res = await LineBridge.availability({ startDate: range.start, endDate: range.end, pickupTime: range.pickupTime, returnTime: range.returnTime });
        } catch (error) { res = null; }
        if (seq !== availabilitySeq) return;
        if (!res || !res.ok || !Array.isArray(res.vehicles)) {
          availabilityState = 'error';
          availabilityList = [];
          setVehicleNotice('ตรวจสอบรถว่างไม่สำเร็จ กรุณาลองใหม่อีกครั้งหรือทัก LINE @safeway789', 'error');
          if (!preview.hidden) hidePreview();
          updateSummary();
          return;
        }
        availabilityState = 'ready';
        availabilityList = res.vehicles.map(normalizeVehicle).filter((v) => v.id && (!exactCalendarCar || !v.demo));
        applyAvailabilitySelection();
        updateSummary();
      })();
      availabilityPromise = pending;
      await pending;
      return;
    }
    availabilityState = 'ready';
    availabilityList = computeLocalAvailability(range);
    applyAvailabilitySelection();
    availabilityPromise = Promise.resolve();
    updateSummary();
  }

  function renderPriceEstimate() {
    if (!priceEstimate) return;
    const Store = window.SafewayStore;
    if (!Store) { priceEstimate.hidden = true; return; }
    const provinceInfo = selectedProvince();
    const pricing = currentProvincePricing();
    const multiplier = Number(pricing[provinceInfo.code]) > 0 ? Number(pricing[provinceInfo.code]) : 1;
    const vehicle = selectedVehicle();
    const range = currentRange();
    const zoneNote = provinceInfo.zone === 'bangkok_vicinity' ? 'กรุงเทพฯ และปริมณฑลราคาเดียวกัน' : 'ต่างจังหวัด · ราคาตามจังหวัด';
    let text = '';
    if (!vehicle) {
      if (range.valid && availabilityState === 'ready' && availabilityList.length && !availabilityList.some((v) => v.available)) {
        text = 'ไม่มีรถว่างในช่วงวันที่เลือก — เปลี่ยนวันหรือทัก LINE @safeway789';
      } else if (range.valid && availabilityState === 'loading') {
        text = 'กำลังตรวจสอบรถว่างในช่วงวันที่เลือก…';
      } else {
        text = 'จังหวัดปลายทาง: ' + provinceInfo.name + ' · ' + provinceInfo.zoneLabel + ' · ตัวคูณ ' + multiplier.toFixed(2) + ' — เลือกรถที่ต้องการเพื่อประเมินราคา';
      }
      priceEstimate.textContent = text;
      priceEstimate.hidden = false;
      return;
    }
    const type = selectedRentalType();
    const unitLabel = type === 'monthly' ? 'เดือน' : 'วัน';
    const multiplierText = multiplier.toFixed(2);
    if (range.valid) {
      const rate = vehicleEffectiveRate(vehicle);
      const units = rentalUnitsFor(type, range);
      const total = Store.round2(rate * units);
      text = 'ประเมินราคาเบื้องต้น: ' + vehicle.name + ' · ' + units + ' ' + unitLabel + ' × ' + Store.money(rate) + ' บาท = ' + Store.money(total) + ' บาท (' + provinceInfo.name + ' · ' + zoneNote + ' · ตัวคูณ ' + multiplierText + ') — ยังไม่รวมค่าบริการรับ–ส่งและส่วนลด';
    } else {
      const daily = vehicleDailyAdjusted(vehicle);
      text = 'อัตราตามจังหวัด (' + provinceInfo.name + '): ' + vehicle.name + ' ' + Store.money(daily) + ' บาท/วัน · ตัวคูณ ' + multiplierText + ' (' + zoneNote + ')';
    }
    priceEstimate.textContent = text;
    priceEstimate.hidden = false;
  }

  function rentalLabel(type) {
    return type === 'monthly' ? 'รายเดือน' : 'รายวัน';
  }

  function contactEmail() {
    return customerEmail ? customerEmail.value.trim().slice(0, 120) : '';
  }

  function isValidEmail(value) {
    const email = String(value || '').trim();
    return email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  }

  // Required booking fields: name, phone, email. LINE ID stays optional.
  // Whitespace-only values pass the native `required` check, so custom messages cover both.
  function validateContactFields() {
    let ok = true;
    if (customerName) {
      const missing = !customerName.value.trim();
      customerName.setCustomValidity(missing ? 'กรุณากรอกชื่อผู้จอง' : '');
      if (missing) ok = false;
    }
    if (customerPhone) {
      const missing = !customerPhone.value.trim();
      customerPhone.setCustomValidity(missing ? 'กรุณากรอกเบอร์โทรติดต่อ' : '');
      if (missing) ok = false;
    }
    if (customerEmail) {
      const email = contactEmail();
      const message = !email ? 'กรุณากรอกอีเมล' : (isValidEmail(email) ? '' : 'กรุณากรอกอีเมลให้ถูกต้อง เช่น name@example.com');
      customerEmail.setCustomValidity(message);
      if (message) ok = false;
    }
    return ok;
  }

  function contactFieldsReady() {
    const name = customerName ? customerName.value.trim() : '';
    const phone = customerPhone ? customerPhone.value.trim() : '';
    return Boolean(name && phone && isValidEmail(contactEmail()));
  }

  function updatePreviewContactWarning() {
    if (!previewContactWarning) return;
    previewContactWarning.hidden = contactFieldsReady();
  }

  // Auto-preview on landing (before the visitor fills contact fields) only checks the schedule.
  function scheduleFieldsValid() {
    if (!pickup.value || !returnDate.value || !currentRange().validTimes) return false;
    if (pickup.validity && !pickup.validity.valid) return false;
    if (returnDate.validity && !returnDate.validity.valid) return false;
    if (destinationSelect && destinationSelect.validity && !destinationSelect.validity.valid) return false;
    return true;
  }

  function setSummaryValue(node, text, isEmpty) {
    if (!node) return;
    node.textContent = text;
    node.classList.toggle('is-empty', Boolean(isEmpty));
  }

  function updateSummary() {
    setSummaryValue(summary.type, rentalLabel(selectedRentalType()), false);
    setSummaryValue(summary.pickup, pickup.value ? (thaiShortDate(pickup.value) + (pickupTime.value ? ' · ' + pickupTime.value + ' น.' : '')) : 'ยังไม่เลือก', !pickup.value);
    setSummaryValue(summary.returnDate, returnDate.value ? (thaiShortDate(returnDate.value) + (returnTime.value ? ' · ' + returnTime.value + ' น.' : '')) : 'ยังไม่เลือก', !returnDate.value);
    setSummaryValue(summary.province, selectedProvince().name, false);
    const vehicle = selectedVehicle();
    setSummaryValue(summary.model, vehicle ? vehicle.name : 'ยังไม่เลือกรถ', !vehicle);
    if (selectedVehicleInput) selectedVehicleInput.value = selectedVehicleId;
    if (preferredModelNote) preferredModelNote.hidden = Boolean(vehicle) || !requestedModel;
    renderVehiclePicker();
    renderPriceEstimate();
  }

  // Dedupe fingerprint keeps the v7 payload shape (pickup, return, type, preferredModel,
  // customer, customerNote, message). Selected vehicle is reflected in preferredModel/message;
  // province, selected vehicleId and email are compared separately via buildStorePayload.
  function currentFormSnapshot() {
    try {
      const payload = buildDemoRequestPayload();
      payload.destinationProvince = selectedProvince().code;
      payload.customerEmail = contactEmail();
      payload.vehicleId = selectedVehicleId;
      return JSON.stringify(payload);
    } catch (error) { return ''; }
  }

  function buildStorePayload(payload) {
    const province = selectedProvince();
    return Object.assign({}, payload, {
      destinationProvince: province.code,
      destinationProvinceName: province.name,
      pickupTime: pickupTime.value,
      returnTime: returnTime.value,
      vehicleId: selectedVehicleId,
      customer: Object.assign({}, payload.customer || {}, { email: contactEmail() }),
    });
  }

  function hidePreview() {
    preview.hidden = true;
    previewSnapshot = '';
    lineLink.href = shopLine;
    message.value = '';
    if (adminSaveNote) {
      adminSaveNote.hidden = true;
      adminSaveNote.classList.remove('is-error');
    }
    if (lineSyncResult) {
      lineSyncResult.hidden = true;
      lineSyncResult.className = 'line-sync-result';
      lineSyncResult.replaceChildren();
    }
    pendingLineSync = null;
    if (submitDemoButton) {
      submitDemoButton.disabled = false;
      submitDemoButton.textContent = 'ส่งคำขอทดลองเข้า Admin';
    }
    if (copyStatus) {
      copyStatus.textContent = '';
      copyStatus.classList.remove('is-error');
    }
  }

  /* ---------- LINE OA live sync (only when the API bridge is enabled) ---------- */

  function relativeStatusLink(ref, token) {
    const params = new URLSearchParams();
    if (ref) params.set('ref', ref);
    if (token) params.set('t', token);
    const pageApi = new URLSearchParams(location.search).get('api');
    if (pageApi) params.set('api', pageApi);
    return 'status.html?' + params.toString();
  }

  function applyLineSession(session) {
    const customer = session && session.customer ? session.customer : null;
    if (!customer) return;
    const displayName = String(customer.displayName || '').trim() || 'ลูกค้า LINE';
    const pictureUrl = String(customer.pictureUrl || '').trim();
    const storedPhone = String(customer.phone || '').trim().slice(0, 40);
    const storedEmail = String(customer.email || '').trim().slice(0, 120);
    // A verified LINE session may replace auto-prefilled local values, but never overwrite
    // something the visitor typed themselves.
    const canPrefill = (field) => Boolean(field && (!field.value.trim() || field.dataset.prefilled === '1'));
    if (lineBanner) lineBanner.hidden = false;
    if (lineBannerName) lineBannerName.textContent = displayName;
    if (lineBannerAvatar) {
      lineBannerAvatar.src = pictureUrl || LINE_FALLBACK_AVATAR;
      lineBannerAvatar.alt = 'รูปโปรไฟล์ LINE ของ ' + displayName;
    }
    if (canPrefill(customerName)) {
      customerName.value = displayName.slice(0, 80);
      delete customerName.dataset.prefilled;
    }
    if (canPrefill(customerPhone) && storedPhone) {
      customerPhone.value = storedPhone;
      customerPhone.setCustomValidity('');
      delete customerPhone.dataset.prefilled;
    }
    if (canPrefill(customerEmail) && isValidEmail(storedEmail)) {
      customerEmail.value = storedEmail;
      customerEmail.setCustomValidity('');
      delete customerEmail.dataset.prefilled;
    }
    if (canPrefill(customerLine)) {
      customerLine.value = ('LINE: ' + displayName).slice(0, 60);
      delete customerLine.dataset.prefilled;
    }
    updateSummary();
    // If the automatic preview already opened before LIFF finished resolving, refresh it with the
    // captured customer profile / saved contact details so the first message is complete.
    if (!preview.hidden) {
      message.value = buildMessage();
      lineLink.href = shopLine + '/?' + encodeURIComponent(message.value);
      updatePreviewContactWarning();
      previewSnapshot = currentFormSnapshot();
      fitMessageHeight();
    }
  }

  function liveLineFriendInfo() {
    if (!LineBridge || !LineBridge.enabled || !LineBridge.online) return null;
    const config = typeof LineBridge.getConfig === 'function' ? LineBridge.getConfig() : null;
    const basicId = config && config.lineBasicId ? String(config.lineBasicId).trim() : '';
    if (!basicId) return null;
    const session = typeof LineBridge.getSession === 'function' ? LineBridge.getSession() : null;
    if (session) return null;
    return { basicId, url: 'https://line.me/R/ti/p/' + encodeURIComponent(basicId) };
  }

  function showLineSyncResult(kind, info) {
    if (!lineSyncResult) return;
    const data = info || {};
    lineSyncResult.hidden = false;
    lineSyncResult.className = 'line-sync-result is-' + kind;
    lineSyncResult.replaceChildren();

    const title = document.createElement('strong');
    const text = document.createElement('p');
    if (kind === 'loading') {
      title.textContent = 'กำลังส่งคำขอขึ้นระบบ LINE OA…';
      text.textContent = 'บันทึกคำขอในเบราว์เซอร์นี้แล้ว กำลังแจ้งแอดมินและเตรียมลิงก์ติดตามสถานะ';
      lineSyncResult.append(title, text);
      return;
    }
    if (kind === 'error') {
      title.textContent = 'ยังส่งขึ้นระบบ LINE OA ไม่สำเร็จ';
      const offline = Boolean(data.offline);
      text.textContent = (data.error || 'เชื่อมต่อเซิร์ฟเวอร์ LINE ไม่ได้ในขณะนี้')
        + (offline ? ' — คำขอถูกบันทึกไว้ในเบราว์เซอร์นี้แล้ว' : ' · คำขอในเบราว์เซอร์นี้ยังอยู่ครบ');
      lineSyncResult.append(title, text);
      if (pendingLineSync && (!data.code || data.code === 'NETWORK_ERROR' || data.code === 'TIMEOUT')) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'btn btn-outline-navy btn-sm line-sync-retry';
        retry.textContent = 'ลองส่งขึ้น LINE อีกครั้ง';
        retry.addEventListener('click', () => {
          if (pendingLineSync) void syncBookingToLine(pendingLineSync.ref, pendingLineSync.payload);
        });
        lineSyncResult.append(retry);
      }
      return;
    }
    const serverRef = data.serverRef || '';
    const notifications = Array.isArray(data.notifications) ? data.notifications : [];
    const sentCount = notifications.filter((n) => n && n.ok !== false && !n.skipped).length;
    title.textContent = 'ส่งคำขอขึ้นระบบ LINE OA แล้ว' + (serverRef ? ' · ' + serverRef : '');
    text.textContent = sentCount > 0
      ? 'ส่ง Flex แจ้งเตือนแล้ว ' + sentCount + ' รายการ (แอดมิน/ลูกค้า) — เก็บลิงก์ติดตามสถานะด้านล่างไว้ใช้แจ้งโอนและเซ็นสัญญา'
      : 'บันทึกคำขอในระบบกลางแล้ว — เมื่อเชื่อมบัญชี LINE ระบบจะส่ง Flex แจ้งเตือนทุกขั้นตอนให้อัตโนมัติ';
    lineSyncResult.append(title, text);
    const actions = document.createElement('div');
    actions.className = 'line-sync-actions';
    if (data.statusUrl) {
      const link = document.createElement('a');
      link.className = 'btn btn-gold btn-sm line-status-link';
      link.setAttribute('data-line-status-link', '');
      link.href = data.statusUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'เปิดหน้าติดตามสถานะ →';
      actions.append(link);
    }
    const friend = liveLineFriendInfo();
    if (friend) {
      const addFriend = document.createElement('a');
      addFriend.className = 'btn btn-outline-navy btn-sm line-friend-link';
      addFriend.setAttribute('data-line-friend-link', '');
      addFriend.href = friend.url;
      addFriend.target = '_blank';
      addFriend.rel = 'noopener noreferrer';
      addFriend.textContent = 'เพิ่มเพื่อน LINE OA (' + friend.basicId + ') รับแจ้งเตือน';
      actions.append(addFriend);
    }
    if (actions.childElementCount) lineSyncResult.append(actions);
  }

  function buildLineBookingPayload(payload, config) {
    const session = LineBridge && typeof LineBridge.getSession === 'function' ? LineBridge.getSession() : null;
    const vehicles = config && Array.isArray(config.vehicles) ? config.vehicles.filter((v) => v && v.status === 'ready') : [];
    const chosenFromState = selectedVehicle();
    const wantedId = String(payload.vehicleId || selectedVehicleId || (chosenFromState && chosenFromState.id) || '').trim();
    const chosen = wantedId
      ? (vehicles.find((v) => v.id === wantedId) || readyVehiclesList().find((v) => v.id === wantedId) || chosenFromState)
      : chosenFromState;
    const vehicleId = wantedId || (chosen && chosen.id) || '';
    const vehicleName = String((chosen && chosen.name) || payload.preferredModel || '').trim();
    const noteBits = [payload.customerNote || ''];
    if (payload.message) noteBits.push(payload.message);
    const province = selectedProvince();
    const body = {
      pickup: payload.pickup,
      return: payload.return,
      type: payload.type,
      pickupTime: payload.pickupTime || defaultTime,
      returnTime: payload.returnTime || defaultTime,
      destinationProvince: payload.destinationProvince || province.code,
      destinationProvinceName: payload.destinationProvinceName || province.name,
      customer: {
        ...(payload.customer || {}),
        name: String((payload.customer && payload.customer.name) || '').trim(),
        phone: String((payload.customer && payload.customer.phone) || '').trim(),
        email: String((payload.customer && payload.customer.email) || contactEmail()).trim().slice(0, 120),
        lineId: String((payload.customer && payload.customer.lineId) || '').trim().slice(0, 60),
      },
      customerNote: noteBits.filter(Boolean).join('\n').slice(0, 800),
      notifyLine: true,
    };
    if (vehicleId) {
      body.vehicleId = vehicleId;
      if (vehicleName) {
        body.model = vehicleName;
        body.preferredModel = vehicleName;
      }
    }
    if (session && session.sessionToken) body.lineSessionToken = session.sessionToken;
    return body;
  }

  async function syncBookingToLine(localRef, payload) {
    if (!LineBridge || !LineBridge.enabled || !payload) return;
    const alreadyLinked = typeof LineBridge.getLinkedBooking === 'function' ? LineBridge.getLinkedBooking(localRef) : null;
    if (alreadyLinked && alreadyLinked.statusUrl) {
      showLineSyncResult('success', { serverRef: alreadyLinked.serverRef, statusUrl: alreadyLinked.statusUrl, notifications: [] });
      return;
    }
    pendingLineSync = { ref: localRef, payload };
    showLineSyncResult('loading', {});
    let config = typeof LineBridge.getConfig === 'function' ? LineBridge.getConfig() : null;
    if (!config || config.ok === false) {
      const loaded = await LineBridge.loadConfig(false);
      if (loaded && loaded.ok) config = loaded;
    }
    const body = buildLineBookingPayload(payload, config && config.ok !== false ? config : null);
    const res = await LineBridge.createBooking(body);
    if (!res || !res.ok) {
      showLineSyncResult('error', {
        error: (res && res.error) || '',
        code: res && res.code,
        offline: Boolean(res && res.offline),
      });
      return;
    }
    const serverRef = (res.booking && res.booking.ref) || '';
    const statusToken = res.statusToken || '';
    const info = {
      serverRef,
      statusToken,
      statusUrl: res.statusUrl || (serverRef && statusToken ? relativeStatusLink(serverRef, statusToken) : ''),
      notifications: Array.isArray(res.notifications) ? res.notifications : [],
    };
    try {
      if (typeof LineBridge.linkBooking === 'function') LineBridge.linkBooking(localRef, info);
    } catch (error) { /* storage can be unavailable in private mode; the status link is still shown */ }
    pendingLineSync = null;
    showLineSyncResult('success', info);
  }

  function buildMessage() {
    const selected = selectedVehicle();
    const note = tripNoteInput ? tripNoteInput.value.trim() : '';
    const name = customerName ? customerName.value.trim() : '';
    const phone = customerPhone ? customerPhone.value.trim() : '';
    const email = contactEmail();
    const lineId = customerLine ? customerLine.value.trim() : '';
    const province = selectedProvince();
    const lines = [
      'สวัสดีค่ะ/ครับ ขอสอบถามรถว่าง SafewayCarRentals',
      'เช่า' + rentalLabel(selectedRentalType()),
      'รับรถ ' + thaiLongDate(pickup.value) + (pickupTime.value !== defaultTime ? ' เวลา ' + pickupTime.value + ' น.' : ''),
      'คืนรถ ' + thaiLongDate(returnDate.value) + (returnTime.value !== defaultTime ? ' เวลา ' + returnTime.value + ' น.' : ''),
      'จังหวัดปลายทาง: ' + province.name + ' (' + (province.zone === 'bangkok_vicinity' ? 'กรุงเทพฯ และปริมณฑลราคาเดียวกัน' : 'ต่างจังหวัด ราคาตามจังหวัด') + ')',
      selected ? 'รถที่ต้องการ: ' + selected.name : 'ยังไม่ได้เลือกรถที่ต้องการ',
    ];
    if (note) lines.push('หมายเหตุ/รายละเอียดทริป: ' + note);
    lines.push('รบกวนแจ้งค่าเช่า ค่ารับและส่ง และเงินประกันด้วยค่ะ/ครับ');
    if (name) lines.push('ชื่อผู้จอง: ' + name);
    if (phone) lines.push('เบอร์โทรติดต่อ: ' + phone);
    if (email) lines.push('อีเมล: ' + email);
    if (lineId) lines.push('LINE ID: ' + lineId);
    return lines.join('\n');
  }

  function buildDemoRequestPayload() {
    const selected = selectedVehicle();
    const note = tripNoteInput ? tripNoteInput.value.trim() : '';
    return {
      pickup: pickup.value,
      return: returnDate.value,
      type: selectedRentalType(),
      preferredModel: selected ? selected.name.slice(0, 120) : '',
      customer: {
        name: customerName ? customerName.value.trim().slice(0, 80) : '',
        phone: customerPhone ? customerPhone.value.trim().slice(0, 30) : '',
        lineId: customerLine ? customerLine.value.trim().slice(0, 60) : '',
      },
      customerNote: note.slice(0, 400),
      message: message.value,
    };
  }

  function matchesDemoRequest(record, payload) {
    if (!record || record.source !== 'website' || record.demo === true) return false;
    const hasProvince = Object.prototype.hasOwnProperty.call(payload, 'destinationProvince');
    const recordProvince = String(record.destinationProvince || 'bangkok');
    const hasEmail = Boolean(payload.customer && Object.prototype.hasOwnProperty.call(payload.customer, 'email'));
    const hasVehicleId = Object.prototype.hasOwnProperty.call(payload, 'vehicleId');
    return record.pickup === payload.pickup
      && record.return === payload.return
      && (!payload.pickupTime || (record.pickupTime || defaultTime) === payload.pickupTime)
      && (!payload.returnTime || (record.returnTime || defaultTime) === payload.returnTime)
      && record.type === payload.type
      && (!hasProvince || recordProvince === String(payload.destinationProvince || 'bangkok'))
      && (!hasVehicleId || String(record.vehicleId || '') === String(payload.vehicleId || ''))
      && record.preferredModel === payload.preferredModel
      && record.customerNote === payload.customerNote
      && record.message === payload.message
      && String(record.customer && record.customer.name || '') === payload.customer.name
      && String(record.customer && record.customer.phone || '') === payload.customer.phone
      && (!hasEmail || String(record.customer && record.customer.email || '') === String(payload.customer.email || ''))
      && String(record.customer && record.customer.lineId || '') === payload.customer.lineId;
  }

  async function fingerprintDemoRequest(payload) {
    if (!window.crypto || !window.crypto.subtle || typeof window.TextEncoder !== 'function') {
      throw new Error('fingerprint-unavailable');
    }
    const bytes = new window.TextEncoder().encode(JSON.stringify(payload));
    const digest = await window.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function readRequestStore(Store) {
    if (!Store || typeof Store.DB_KEY !== 'string' || typeof Store.load !== 'function') {
      throw new Error('store-unavailable');
    }
    const raw = window.localStorage.getItem(Store.DB_KEY);
    if (!raw) throw new Error('store-readback-unavailable');
    const persisted = JSON.parse(raw);
    const current = Store.load();
    if (!persisted || !Array.isArray(persisted.bookings) || !current || !Array.isArray(current.bookings)) {
      throw new Error('store-readback-invalid');
    }
    return { persisted: persisted.bookings, current: current.bookings };
  }

  function findStoredRequest(Store, id, ref, payload) {
    const rows = readRequestStore(Store);
    const persisted = rows.persisted.find((booking) => booking.id === id && booking.ref === ref);
    const current = rows.current.find((booking) => booking.id === id && booking.ref === ref);
    if (!persisted || !current || persisted.source !== 'website' || persisted.demo === true) return null;
    if (payload && (!matchesDemoRequest(persisted, payload) || !matchesDemoRequest(current, payload))) return null;
    return persisted;
  }

  function saveSubmissionMarker(key, marker) {
    window.localStorage.setItem(key, JSON.stringify(marker));
  }

  function removeSubmissionMarker(key) {
    try { window.localStorage.removeItem(key); } catch (error) {}
  }

  function setDemoRequestStatus(text, isError = false) {
    if (!adminSaveNote) return;
    adminSaveNote.hidden = false;
    adminSaveNote.textContent = text;
    adminSaveNote.classList.toggle('is-error', isError);
  }

  function confirmDemoRequest(ref, wasAlreadySaved = false) {
    setDemoRequestStatus(
      (wasAlreadySaved ? 'คำขอนี้ถูกบันทึกไว้แล้ว' : 'บันทึกคำขอทดลองสำเร็จ')
        + ' · เลขอ้างอิง ' + ref + ' · ดูได้ในโหมด Admin ของเบราว์เซอร์นี้',
    );
    if (submitDemoButton) submitDemoButton.textContent = 'ส่งคำขอทดลองแล้ว';
    // Keep the visible confirmation stable if a browser fires a no-op change event on blur.
    previewSnapshot = currentFormSnapshot();
    const payload = buildDemoRequestPayload();
    const savedContact = {
      name: payload.customer.name,
      phone: payload.customer.phone,
      email: contactEmail(),
      lineId: payload.customer.lineId,
    };
    if (savedContact.name || savedContact.phone || savedContact.email || savedContact.lineId) {
      try { window.localStorage.setItem('safeway-customer-last', JSON.stringify(savedContact)); } catch (error) {}
    }
    // If this local request was already synced to the Worker earlier, show its status link again
    // without creating a duplicate booking on the server.
    const linked = LineBridge && typeof LineBridge.getLinkedBooking === 'function' ? LineBridge.getLinkedBooking(ref) : null;
    if (linked && linked.statusUrl) {
      showLineSyncResult('success', { serverRef: linked.serverRef, statusUrl: linked.statusUrl, notifications: [] });
    }
  }

  async function saveRequestToAdminInbox() {
    if (!submitDemoButton || savingDemoRequest || preview.hidden) return;
    syncDateLimits(form);
    updateSummary();
    validateContactFields();
    if (!form.reportValidity()) return;
    if (!validateVehicleSelection(true)) return;

    savingDemoRequest = true;
    submitDemoButton.disabled = true;
    submitDemoButton.setAttribute('aria-busy', 'true');
    if (adminSaveNote) {
      adminSaveNote.hidden = true;
      adminSaveNote.classList.remove('is-error');
    }

    let keepButtonDisabled = false;
    let markerKey = '';
    let expectedRef = '';
    try {
      const Store = window.SafewayStore;
      if (!Store || typeof Store.addWebsiteRequest !== 'function') throw new Error('store-unavailable');
      const payload = buildDemoRequestPayload();
      const storePayload = buildStorePayload(payload);
      const fingerprint = await fingerprintDemoRequest(payload);
      markerKey = submissionKeyPrefix + fingerprint;
      const rows = readRequestStore(Store);
      let marker = null;
      const markerText = window.localStorage.getItem(markerKey);
      if (markerText) marker = JSON.parse(markerText);

      if (marker && (marker.state === 'saved' || marker.state === 'pending') && marker.id && marker.ref) {
        const existing = findStoredRequest(Store, marker.id, marker.ref, storePayload);
        if (existing) {
          confirmDemoRequest(existing.ref, true);
          keepButtonDisabled = true;
          return;
        }
        if (marker.state === 'saved') {
          const changed = rows.persisted.some((booking) => booking.id === marker.id && booking.ref === marker.ref);
          setDemoRequestStatus(
            changed
              ? 'ข้อมูลของคำขอเดิมเปลี่ยนไปแล้ว จึงหยุดไว้เพื่อไม่สร้างซ้ำหรือแก้ทับรายการ กรุณาตรวจในโหมด Admin'
              : 'ไม่พบคำขอเดิมในข้อมูลของเบราว์เซอร์นี้ จึงยังไม่สร้างรายการซ้ำ กรุณาตรวจโหมด Admin ก่อนส่งใหม่',
            true,
          );
          return;
        }
      }

      if (marker && marker.state === 'pending' && marker.ref) {
        const pending = rows.persisted.find((booking) => booking.ref === marker.ref);
        const currentPending = pending && rows.current.find((booking) => booking.id === pending.id && booking.ref === pending.ref);
        if (pending) {
          if ((!marker.id || pending.id === marker.id)
            && matchesDemoRequest(pending, storePayload)
            && currentPending
            && matchesDemoRequest(currentPending, storePayload)) {
            saveSubmissionMarker(markerKey, { state: 'saved', id: pending.id, ref: pending.ref });
            confirmDemoRequest(pending.ref, true);
            keepButtonDisabled = true;
          } else {
            setDemoRequestStatus('มีรายการอื่นใช้เลขอ้างอิงที่กำลังตรวจสอบ จึงหยุดไว้เพื่อไม่แก้ทับรายการนั้น', true);
          }
          return;
        }
        removeSubmissionMarker(markerKey);
      }

      const numberSource = JSON.parse(JSON.stringify(Store.load()));
      if (typeof Store.nextNumbers !== 'function') throw new Error('request-number-unavailable');
      expectedRef = Store.nextNumbers(numberSource).ref;
      if (!expectedRef) throw new Error('request-number-unavailable');
      saveSubmissionMarker(markerKey, { state: 'pending', ref: expectedRef });

      let returned;
      try {
        returned = Store.addWebsiteRequest(storePayload);
      } catch (error) {
        const afterError = readRequestStore(Store);
        const committed = afterError.persisted.find((booking) => booking.ref === expectedRef);
        const stillReadable = committed && afterError.current.some((booking) => booking.id === committed.id && booking.ref === committed.ref);
        const currentCommitted = committed && afterError.current.find((booking) => booking.id === committed.id && booking.ref === committed.ref);
        if (committed && stillReadable && matchesDemoRequest(committed, storePayload) && matchesDemoRequest(currentCommitted, storePayload)) {
          saveSubmissionMarker(markerKey, { state: 'saved', id: committed.id, ref: committed.ref });
          confirmDemoRequest(committed.ref);
          void syncBookingToLine(committed.ref, storePayload);
          keepButtonDisabled = true;
          return;
        }
        removeSubmissionMarker(markerKey);
        throw error;
      }

      if (returned && returned.id && returned.ref) {
        try { saveSubmissionMarker(markerKey, { state: 'pending', id: returned.id, ref: returned.ref }); } catch (error) {}
      }
      const stored = returned && returned.id && returned.ref
        ? findStoredRequest(Store, returned.id, returned.ref, storePayload)
        : null;
      if (!stored) {
        setDemoRequestStatus('ยังยืนยันการบันทึกไม่ได้ จึงยังไม่มีเลขรับเรื่องแสดง กรุณาลองใหม่อีกครั้ง', true);
        return;
      }

      try { saveSubmissionMarker(markerKey, { state: 'saved', id: stored.id, ref: stored.ref }); } catch (error) {}
      confirmDemoRequest(stored.ref);
      void syncBookingToLine(stored.ref, storePayload);
      keepButtonDisabled = true;
    } catch (error) {
      setDemoRequestStatus('บันทึกคำขอทดลองไม่สำเร็จ ยังไม่มีเลขรับเรื่องแสดง กรุณาตรวจข้อมูลแล้วลองใหม่', true);
    } finally {
      savingDemoRequest = false;
      submitDemoButton.removeAttribute('aria-busy');
      submitDemoButton.disabled = keepButtonDisabled;
    }
  }

  function fitMessageHeight() {
    if (!message || preview.hidden) return;
    message.style.height = 'auto';
    const wanted = Math.min(Math.max(message.scrollHeight + 4, 160), 480);
    message.style.height = wanted + 'px';
  }

  function showPreview(event, options = {}) {
    if (event) event.preventDefault();
    syncDateLimits(form);
    updateSummary();
    if (options.auto) {
      if (!scheduleFieldsValid()) return;
      if (vehicleSelectionError()) return;
    } else {
      validateContactFields();
      if (!form.reportValidity()) return;
      if (!validateVehicleSelection(true)) return;
    }

    message.value = buildMessage();
    lineLink.href = shopLine + '/?' + encodeURIComponent(message.value);
    updatePreviewContactWarning();
    preview.hidden = false;
    previewSnapshot = currentFormSnapshot();
    fitMessageHeight();
    if (copyStatus) {
      copyStatus.textContent = '';
      copyStatus.classList.remove('is-error');
    }
    if (!options.auto) {
      if (previewTitle) {
        previewTitle.focus({ preventScroll: true });
        // Instant (non-animated) scroll: html { scroll-behavior: smooth } otherwise still animates
        // even with behavior:'auto', moving the submit button between pointer-down and pointer-up.
        const rootStyle = document.documentElement.style;
        const previousBehavior = rootStyle.scrollBehavior;
        rootStyle.scrollBehavior = 'auto';
        try { previewTitle.scrollIntoView({ block: 'center' }); }
        finally { rootStyle.scrollBehavior = previousBehavior; }
      }
    }
  }

  window.addEventListener('resize', fitMessageHeight);

  function handleFormEdited(event) {
    const target = event && event.target;
    if (target && target.matches && target.matches('input[name="vehicle-choice"]')) {
      chooseVehicle(target.value);
      return;
    }
    updateSummary();
    if (preview.hidden) return;
    // Browsers can emit change/blur events without an actual edit; only clear the preview when
    // the request content truly changed (keeps save confirmations and LINE links visible).
    if (previewSnapshot && currentFormSnapshot() === previewSnapshot) return;
    hidePreview();
  }
  form.addEventListener('input', handleFormEdited);
  form.addEventListener('change', handleFormEdited);
  function handleDateRangeChange() {
    void refreshAvailability();
  }
  if (pickup) pickup.addEventListener('change', handleDateRangeChange);
  if (returnDate) returnDate.addEventListener('change', handleDateRangeChange);
  pickupTime.addEventListener('input', () => {
    if (!returnTimeEdited) returnTime.value = pickupTime.value;
    handleDateRangeChange();
  });
  returnTime.addEventListener('input', () => {
    returnTimeEdited = true;
    handleDateRangeChange();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void (async () => {
      if (availabilityPromise) {
        try { await availabilityPromise; } catch (error) { /* show validation message below */ }
      }
      showPreview(null);
    })();
  });
  [customerName, customerPhone, customerEmail].forEach((field) => {
    if (!field) return;
    field.addEventListener('input', () => {
      field.setCustomValidity('');
      delete field.dataset.prefilled;
    });
  });
  if (customerLine) customerLine.addEventListener('input', () => { delete customerLine.dataset.prefilled; });

  // Refresh the ready-car list when the public config arrives (e.g. live Worker fleet).
  document.addEventListener('safeway:api-status', (event) => {
    const config = event && event.detail && event.detail.config;
    if (!config) return;
    if (currentRange().valid) return;
    if (initialVehicleQueryPending) {
      const linked = matchVehicleQuery(initialVehicleQueryPending, readyVehiclesFromConfig());
      selectedVehicleId = linked ? linked.id : '';
      if (linked) {
        initialVehicleQueryPending = '';
        if (prefillNote) prefillNote.hidden = false;
      }
    }
    updateSummary();
  });

  if (submitDemoButton) {
    submitDemoButton.addEventListener('click', () => {
      void saveRequestToAdminInbox();
    });
  }

  if (copyButton) {
    copyButton.addEventListener('click', async () => {
      if (!message.value) return;
      let copied = false;
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(message.value);
          copied = true;
        }
      } catch (error) {
        copied = false;
      }
      if (!copied) {
        try {
          message.focus();
          message.select();
          copied = document.execCommand('copy');
        } catch (error) {
          copied = false;
        }
      }
      if (copyStatus) {
        copyStatus.textContent = copied ? 'คัดลอกข้อความแล้ว' : 'คัดลอกไม่สำเร็จ กรุณาเลือกข้อความแล้วคัดลอกเอง';
        copyStatus.classList.toggle('is-error', !copied);
      }
      if (copied) copyButton.focus();
    });
  }

  // Prefill when arriving from the home featured car or the cars page
  if (preferredModelNote && requestedModel) {
    document.querySelector('#preferred-model-name').textContent = requestedModel;
    const question = 'สวัสดีครับ สนใจสอบถามคิวรถ ' + requestedModel;
    document.querySelector('#preferred-model-line').href = shopLine + '/?' + encodeURIComponent(question);
  }
  let prefilled = false;

  const rawType = params.get('rental-type');
  const requestedType = rawType === 'monthly' || rawType === 'รายเดือน'
    ? 'monthly'
    : rawType === 'daily' || rawType === 'รายวัน'
      ? 'daily'
      : '';
  if (requestedType) {
    const radio = form.querySelector('input[name="rental-type"][value="' + requestedType + '"]');
    if (radio) {
      radio.checked = true;
      paintSegmented(radio.closest('.segmented'));
      prefilled = true;
    }
  }

  const today = todayInBangkok();
  const requestedPickup = params.get('pickup') || '';
  const requestedReturn = params.get('return') || '';
  if (isIsoDate(requestedPickup) && requestedPickup >= today) {
    pickup.value = requestedPickup;
    prefilled = true;
  }
  if (isIsoDate(requestedReturn) && requestedReturn >= today && (!pickup.value || requestedReturn >= pickup.value)) {
    returnDate.value = requestedReturn;
    prefilled = true;
  }

  const requestedProvince = params.get('province') || params.get('destinationProvince') || params.get('destination') || '';
  if (requestedProvince && destinationSelect) {
    const province = window.SafewayStore && typeof window.SafewayStore.provinceInfo === 'function'
      ? window.SafewayStore.provinceInfo(requestedProvince)
      : null;
    if (province) {
      destinationSelect.value = province.code;
      prefilled = true;
    }
  }

  const requestedVehicleQueries = (exactCalendarCar
    ? [params.get('vehicle')]
    : [params.get('vehicle'), params.get('vehicleId'), requestedModel])
    .map((value) => String(value || '').trim())
    .filter(Boolean);
  if (requestedVehicleQueries.length) {
    const initialList = readyVehiclesList();
    let matched = null;
    for (let i = 0; i < requestedVehicleQueries.length && !matched; i += 1) {
      matched = matchVehicleQuery(requestedVehicleQueries[i], initialList);
    }
    if (matched) {
      selectedVehicleId = matched.id;
      prefilled = true;
    }
    if (!matched || (LineBridge && LineBridge.enabled && !readyVehiclesFromConfig())) {
      initialVehicleQueryPending = requestedVehicleQueries[0];
    }
  }

  // Convenience: remember the visitor's own contact details on this device only.
  try {
    const last = JSON.parse(window.localStorage.getItem('safeway-customer-last') || 'null');
    if (last && typeof last === 'object') {
      const prefillLocal = (field, value) => {
        if (!field || field.value.trim()) return;
        const text = String(value || '').trim();
        if (!text) return;
        field.value = text;
        field.dataset.prefilled = '1';
      };
      prefillLocal(customerName, String(last.name || '').slice(0, 80));
      prefillLocal(customerPhone, String(last.phone || '').slice(0, 40));
      prefillLocal(customerEmail, String(last.email || '').slice(0, 120));
      prefillLocal(customerLine, String(last.lineId || '').slice(0, 60));
    }
  } catch (error) {}

  // LINE OA / LIFF session: show the connected banner and prefill the customer's LINE name.
  document.addEventListener('safeway:line-connected', (event) => {
    applyLineSession(event.detail);
  });
  const restoredLineSession = LineBridge && typeof LineBridge.getSession === 'function' ? LineBridge.getSession() : null;
  if (restoredLineSession) applyLineSession(restoredLineSession);

  syncDateLimits(form);
  if (prefillNote && prefilled) prefillNote.hidden = false;
  void refreshAvailability();

  // If both dates arrived valid from the previous page, prepare the message straight away once
  // the availability check finished (and only when a free vehicle is selected).
  if (pickup.value && returnDate.value && pickup.value >= today && returnDate.value > pickup.value) {
    const waitForAvailability = availabilityPromise || Promise.resolve();
    void waitForAvailability.then(() => {
      if (!pickup.value || !returnDate.value || returnDate.value <= pickup.value) return;
      showPreview(null, { auto: true });
    });
  }
})();
