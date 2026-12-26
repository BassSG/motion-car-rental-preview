/* Safeway Car Rentals · date limits, booking message builder and live summary */
(() => {
  function shopLineId() {
    const cfg = window.SafewayLine && typeof window.SafewayLine.getConfig === 'function'
      ? window.SafewayLine.getConfig()
      : null;
    return String(cfg?.lineBasicId || cfg?.lineId || '@603cjcmq').trim() || '@603cjcmq';
  }
  function shopLineUrl() {
    return 'https://line.me/R/oaMessage/' + encodeURIComponent(shopLineId());
  }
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
  const thaiMonthCalendar = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'long',
  });
  const thaiShortMonthCalendar = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'UTC',
    year: 'numeric',
    month: 'short',
  });

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatIsoDate(year, monthIndex, day) {
    return year + '-' + pad2(monthIndex + 1) + '-' + pad2(day);
  }

  function parseIsoDate(iso) {
    const [year, month, day] = String(iso).split('-').map(Number);
    return { year, monthIndex: month - 1, day };
  }

  function addDaysIso(iso, amount) {
    const date = new Date(iso + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + amount);
    return date.toISOString().slice(0, 10);
  }

  function daysInMonthUtc(year, monthIndex) {
    return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  }

  function mondayOffsetUtc(year, monthIndex) {
    return (new Date(Date.UTC(year, monthIndex, 1)).getUTCDay() + 6) % 7;
  }

  function shiftMonthYm(year, monthIndex, delta) {
    const total = year * 12 + monthIndex + delta;
    return { year: Math.floor(total / 12), monthIndex: ((total % 12) + 12) % 12 };
  }

  function thaiMonthLabel(year, monthIndex) {
    return thaiMonthCalendar.format(new Date(Date.UTC(year, monthIndex, 1)));
  }

  function thaiMonthChipLabel(year, monthIndex) {
    const shortMonth = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', month: 'short' })
      .format(new Date(Date.UTC(year, monthIndex, 1)));
    return shortMonth + ' ' + String(year + 543).slice(-2);
  }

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
  // Same six models as cars.html, in the same order, with the same per-model image assets.
  // A showroom model can be booked when the API lists the same ID as a real, priced vehicle.
  const FLEET_MODELS = Object.freeze([
    { id: 'corolla-cross', name: 'Toyota Corolla Cross 1.8 Hybrid', shortName: 'Corolla Cross', fuel: 'ไฮบริด', imageUrl: 'assets/drive-cross.webp', note: 'SUV ไฮบริดสำหรับเดินทางในเมืองและออกทริป' },
    { id: 'v23', name: 'V23', shortName: 'V23', fuel: 'ไฟฟ้า', imageUrl: 'assets/drive-v23.webp', note: 'รถไฟฟ้าทรงกล่องสำหรับขับในเมืองหรือทริปวันหยุด' },
    { id: 'v-yaris', name: 'Toyota Yaris Ativ Premium', shortName: 'Yaris Ativ', fuel: 'น้ำมัน', imageUrl: 'assets/drive-yaris.webp', note: 'ซีดานสีเงิน เบาะหนังสีแดง เครื่องเสียง Pioneer' },
    { id: 'jaecoo', name: 'JAECOO J5', shortName: 'JAECOO J5', fuel: 'ไฟฟ้า', imageUrl: 'assets/drive-jaecoo.webp', note: 'SUV ไฟฟ้า สอบถามรุ่นย่อยและวันรับรถกับร้าน' },
    { id: 'aion-ut', name: 'AION UT', shortName: 'AION UT', fuel: 'ไฟฟ้า', imageUrl: 'assets/drive-aion.webp', note: 'แฮทช์แบ็กไฟฟ้า สอบถามค่าเช่ารายวันหรือรายเดือน' },
    { id: 'xpeng-l03', name: 'XPENG L03', shortName: 'XPENG L03', fuel: 'ไฟฟ้า', imageUrl: 'assets/drive-xpeng.webp', note: 'ฟาสต์แบ็กไฟฟ้า สอบถามรายละเอียดและค่าเช่ากับร้าน' },
  ]);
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
  const quoteNote = document.querySelector('#quote-note');
  const rangeOptions = document.querySelector('#range-options');
  const rangeOptionsTitle = document.querySelector('#range-options-title');
  const rangeOptionsCars = document.querySelector('#range-options-cars');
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
  const liveSubmit = document.querySelector('#send-request');
  const draftKey = 'safeway-line-booking-draft';
  let sending = false;
  let submissionLocked = false;
  let savingDemoRequest = false;
  let previewSnapshot = '';
  let selectedVehicleId = '';
  let selectedVehicleNotice = '';
  let selectedVehicleNoticeTone = 'warn';
  let availabilityList = [];
  let availabilityState = 'dates_missing';
  let availabilitySeq = 0;
  let availabilityPromise = null;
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
      demo: v.demo === true,
      // Never assume a vehicle is free unless the live queue explicitly says so.
      available: v.available === true,
    };
  }

  function isBookableVehicle(row) {
    return row?.demo === false && normalizeVehicle(row).dailyRate > 0;
  }

  function liveVehiclesFromConfig() {
    const cfg = LineBridge && typeof LineBridge.getConfig === 'function' ? LineBridge.getConfig() : null;
    if (!cfg || cfg.ok === false || !Array.isArray(cfg.vehicles)) return [];
    return cfg.vehicles.filter((row) => row?.status === 'ready' && isBookableVehicle(row));
  }

  function catalogueVehicles() {
    const configured = liveVehiclesFromConfig();
    return FLEET_MODELS.map((model) => {
      const slot = availabilityList.find((row) => row.id === model.id);
      const priceRow = configured.find((row) => row.id === model.id);
      const pricing = slot || (priceRow ? normalizeVehicle(priceRow) : null);
      const live = Boolean(pricing);
      const available = availabilityState === 'ready' && slot?.available === true;
      let queueLabel = 'ร้านยืนยันคิว';
      if (live) {
        if (availabilityState === 'loading') queueLabel = 'กำลังเช็กคิว';
        else if (slot) queueLabel = available ? 'ว่าง' : 'ไม่ว่าง';
        else if (availabilityState === 'ready') queueLabel = 'ยังเช็กคิวไม่ได้';
        else if (availabilityState === 'error') queueLabel = 'ยังเช็กคิวไม่ได้';
        else queueLabel = 'เลือกวันเพื่อเช็กคิว';
      }
      return {
        ...model,
        live,
        color: pricing?.color || '',
        plate: pricing?.plate || '',
        dailyRate: pricing?.dailyRate || 0,
        monthlyRate: pricing?.monthlyRate || 0,
        available,
        queueLabel,
        selectable: true,
      };
    });
  }

  function findVehicleById(id) {
    return catalogueVehicles().find((vehicle) => vehicle.id === id) || null;
  }

  function selectedVehicle() {
    return findVehicleById(selectedVehicleId);
  }

  function matchVehicleQuery(query, list) {
    const value = String(query || '').trim();
    const vehicles = Array.isArray(list) ? list : [];
    if (!vehicles.length) return null;
    const wanted = value.toLowerCase();
    if (!wanted) return null;
    if (exactCalendarCar) return vehicles.find((vehicle) => vehicle.id === value) || null;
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
    const type = selectedRentalType();
    const isMonthlyRate = type === 'monthly' && Number(vehicle.monthlyRate) > 0;
    const displayRate = isMonthlyRate ? vehicleEffectiveRate(vehicle) : vehicleDailyAdjusted(vehicle);
    const rateUnit = isMonthlyRate ? 'บาท/เดือน' : 'บาท/วัน';
    const unitLabel = type === 'monthly' ? 'เดือน' : 'วัน';
    const units = range.valid ? rentalUnitsFor(type, range) : 0;
    const total = units > 0 ? Store.round2(vehicleEffectiveRate(vehicle) * units) : 0;
    const showLiveQueue = range.valid && vehicle.live && (availabilityState === 'ready' || availabilityState === 'loading');
    const badgeState = showLiveQueue
      ? (vehicle.available ? 'free' : vehicle.queueLabel === 'ไม่ว่าง' ? 'busy' : 'unconfirmed')
      : 'fuel';
    const badgeLabel = showLiveQueue
      ? (availabilityState === 'loading' ? 'เช็กคิว…' : vehicle.queueLabel)
      : vehicle.fuel;
    const subMeta = vehicle.color ? ('สี' + vehicle.color.replace(/^สี/, '')) : '';
    const price = vehicle.live && displayRate > 0
      ? `<span class="vehicle-card-price"><strong>${Store.money(displayRate)} <small>${rateUnit}</small></strong>${multiplier !== 1 ? `<span class="vehicle-card-zone">${escapeHtml(province.name)} ×${multiplier.toFixed(2)}</span>` : ''}</span>`
      : '<span class="vehicle-card-meta">สอบถามราคากับร้าน</span>';
    const flowHint = selected && !range.valid
      ? '<span class="vehicle-card-flow-hint"><span class="vehicle-card-flow-desktop">เลือกวันใช้งานในปฏิทินด้านขวา →</span><span class="vehicle-card-flow-mobile">เลือกวันใช้งานในปฏิทินด้านล่าง ↓</span></span>'
      : '';
    return `<label class="vehicle-card${selected ? ' is-selected' : ''}${showLiveQueue && vehicle.queueLabel === 'ไม่ว่าง' ? ' is-busy' : ''}" data-vehicle-card data-vehicle-id="${escapeHtml(vehicle.id)}">
      <input type="radio" name="vehicle-choice" value="${escapeHtml(vehicle.id)}" class="vehicle-radio" aria-label="${escapeHtml(vehicle.name)}"${selected ? ' checked' : ''}>
      <span class="vehicle-card-media">
        <img src="${escapeHtml(vehicle.imageUrl)}" alt="" loading="lazy">
        <span class="vehicle-card-queue" data-queue="${badgeState}">${escapeHtml(badgeLabel)}</span>
        <span class="vehicle-card-check" aria-hidden="true">✓</span>
      </span>
      <span class="vehicle-card-body">
        ${selected ? '<span class="vehicle-card-selected-tag">✓ เลือกคันนี้</span>' : ''}
        <span class="vehicle-card-name">${escapeHtml(vehicle.shortName)}</span>
        ${subMeta ? `<span class="vehicle-card-meta">${escapeHtml(subMeta)}</span>` : ''}
        ${price}
        ${range.valid && vehicle.available && total > 0 ? `<span class="vehicle-card-total">รวม ${units} ${escapeHtml(unitLabel)} ≈ ${Store.money(total)} บ.</span>` : ''}
        ${flowHint}
        <button type="button" class="vehicle-card-showcase-btn" data-open-showcase="${escapeHtml(vehicle.id)}">ดูโชว์รูม</button>
      </span>
    </label>`;
  }

  function renderVehicleMessage() {
    if (!vehicleMsg) return;
    const range = currentRange();
    const vehicle = selectedVehicle();
    let text = selectedVehicleNotice;
    let tone = selectedVehicleNoticeTone;
    if (!text && range.valid && vehicle?.queueLabel === 'ไม่ว่าง') {
      text = vehicle.shortName + ' ไม่ว่างในช่วงวันที่เลือก ลองเปลี่ยนวันหรือเลือกรุ่นอื่น';
      tone = 'error';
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

  const mobileBookingQuery = window.matchMedia('(max-width: 979px)');
  let calendarGuideTimer = 0;

  function isMobileBookingLayout() {
    return mobileBookingQuery.matches;
  }

  function scrollElementToTop(el, offset = 12) {
    if (!el) return;
    const targetTop = Math.max(0, window.scrollY + el.getBoundingClientRect().top - offset);
    try {
      window.scrollTo({ top: targetTop, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    } catch {
      window.scrollTo(0, targetTop);
    }
  }

  function guideToBookingCalendar({ scroll = false } = {}) {
    const cal = document.querySelector('#booking-calendar');
    if (!cal) return;
    cal.classList.remove('is-flow-ready');
    void cal.offsetWidth;
    cal.classList.add('is-flow-ready');
    if (calendarGuideTimer) {
      window.clearTimeout(calendarGuideTimer);
      calendarGuideTimer = 0;
    }
    if (!scroll) return;
    const delay = reduceMotion.matches ? 0 : 120;
    calendarGuideTimer = window.setTimeout(() => {
      calendarGuideTimer = 0;
      window.requestAnimationFrame(() => {
        scrollElementToTop(cal, 12);
      });
    }, delay);
  }

  function scrollToVehiclePicker() {
    const picker = document.querySelector('#vehicle-picker');
    if (!picker) return;
    scrollElementToTop(picker, 12);
  }

  function syncBookingCalSelectedCar() {
    const bar = document.querySelector('[data-bcal-selected-car]');
    if (!bar) return;
    const vehicle = selectedVehicle();
    if (!vehicle) {
      bar.hidden = true;
      return;
    }
    const img = bar.querySelector('[data-bcal-car-img]');
    const nameEl = bar.querySelector('[data-bcal-car-name]');
    const rateEl = bar.querySelector('[data-bcal-car-rate]');
    if (img) img.src = vehicle.imageUrl;
    if (nameEl) nameEl.textContent = vehicle.shortName;
    if (rateEl) {
      const Store = window.SafewayStore;
      const type = selectedRentalType();
      const isMonthlyRate = type === 'monthly' && Number(vehicle.monthlyRate) > 0;
      const rate = isMonthlyRate ? vehicleEffectiveRate(vehicle) : vehicleDailyAdjusted(vehicle);
      const unit = isMonthlyRate ? 'บ./เดือน' : 'บ./วัน';
      rateEl.textContent = vehicle.live && rate > 0 && Store
        ? Store.money(rate) + ' ' + unit
        : 'สอบถามราคากับร้าน';
    }
    bar.hidden = false;
  }

  function renderVehiclePicker() {
    if (!vehicleGrid || !vehicleStatus) return;
    const range = currentRange();
    const chosen = selectedVehicle();
    const pickerEl = document.querySelector('#vehicle-picker');
    vehicleGrid.classList.toggle('has-selection', Boolean(chosen));
    if (pickerEl) pickerEl.dataset.hasSelection = chosen ? 'true' : 'false';
    if (range.bothDates && range.start && range.end && range.end <= range.start) {
      vehicleStatus.textContent = 'กรุณาเลือกวันคืนรถหลังวันรับรถอย่างน้อย 1 วัน';
    } else if (!chosen) {
      vehicleStatus.textContent = 'แตะรุ่นที่สนใจเพื่อเลือกและดูวันว่างในปฏิทิน';
    } else if (!range.valid) {
      vehicleStatus.textContent = 'เลือก ' + chosen.shortName + ' แล้ว · เลือกวันใช้งานในปฏิทินต่อได้เลย';
    } else if (availabilityState === 'loading') {
      vehicleStatus.textContent = 'กำลังเช็กคิว ' + chosen.shortName + '…';
    } else if (chosen.available) {
      vehicleStatus.textContent = chosen.shortName + ' ว่างในช่วงวันที่เลือก';
    } else if (chosen.queueLabel === 'ไม่ว่าง') {
      vehicleStatus.textContent = chosen.shortName + ' ไม่ว่างในช่วงวันที่เลือก · แตะวันสีเขียวใหม่ในปฏิทิน';
    } else {
      vehicleStatus.textContent = 'แตะรุ่นที่สนใจเพื่อเลือกและดูวันว่างในปฏิทิน';
    }
    const gridHtml = catalogueVehicles().map((vehicle) => vehicleCardHtml(vehicle, range)).join('');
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
    syncBookingCalSelectedCar();
  }

  function chooseVehicle(id, { userInitiated = false } = {}) {
    if (!id) return;
    const candidate = findVehicleById(id);
    if (!candidate?.selectable) return;
    const changed = id !== selectedVehicleId;
    if (changed) {
      selectedVehicleId = candidate.id;
      calendarViewAll = false;
      setVehicleNotice('');
      updateSummary();
      void renderBookingCalendar();
      if (!preview.hidden) {
        if (!previewSnapshot || currentFormSnapshot() !== previewSnapshot) hidePreview();
      }
    }
    if (userInitiated) {
      guideToBookingCalendar({ scroll: isMobileBookingLayout() });
    }
  }

  function vehicleSelectionError({ allowInquiry = true } = {}) {
    const range = currentRange();
    if (!range.validTimes) return 'กรุณาระบุเวลารับรถและเวลาคืนรถ';
    if (!range.valid) return 'กรุณาเลือกวันรับ–คืนรถให้ถูกต้อง โดยวันคืนต้องหลังวันรับอย่างน้อย 1 วัน';
    const vehicle = selectedVehicle();
    if (!vehicle) return 'กรุณาเลือกรถที่ต้องการ';
    if (!vehicle.live) return allowInquiry ? '' : 'รถรุ่นนี้ต้องให้ร้านยืนยันคิวทาง LINE';
    if (availabilityState === 'loading' || availabilityState === 'dates_missing') return 'กำลังตรวจสอบคิว กรุณารอสักครู่';
    if (vehicle.available) return '';
    return vehicle.queueLabel === 'ไม่ว่าง'
      ? vehicle.shortName + ' ไม่ว่างในช่วงวันที่เลือก กรุณาเปลี่ยนวัน'
      : 'ยังเช็กคิวของ ' + vehicle.shortName + ' ไม่ได้ กรุณาลองใหม่หรือทัก LINE ' + shopLineId();
  }

  function focusBookingCalendar(messageText) {
    const cal = document.querySelector('#booking-calendar');
    if (!cal) return;
    cal.classList.remove('is-attention');
    void cal.offsetWidth;
    cal.classList.add('is-attention');
    try { cal.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' }); } catch {}
    try { cal.focus({ preventScroll: true }); } catch {}
    const statusEl = cal.querySelector('[data-bcal-status]');
    if (statusEl && messageText) {
      statusEl.textContent = messageText;
      statusEl.classList.add('is-conflict');
    }
  }

  function validateVehicleSelection(showMessage = true, options) {
    const error = vehicleSelectionError(options);
    if (!error) return true;
    if (showMessage) {
      setVehicleNotice(error, 'error');
      renderVehicleMessage();
      const range = currentRange();
      const vehicle = selectedVehicle();
      if (!range.valid || vehicle?.queueLabel === 'ไม่ว่าง') {
        focusBookingCalendar(error);
      } else if (vehicleMsg) {
        try { vehicleMsg.scrollIntoView({ block: 'center', behavior: 'auto' }); } catch (errorScroll) {}
      }
    }
    return false;
  }

  function applyLiveAvailability(rows) {
    availabilityList = rows.filter((row) => isBookableVehicle(row)
      && typeof row.available === 'boolean' && FLEET_MODELS.some((model) => model.id === row.id))
      .map(normalizeVehicle);
    availabilityState = 'ready';
    const vehicle = selectedVehicle();
    if (vehicle?.live && !vehicle.available && !preview.hidden) hidePreview();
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
          if (selectedVehicle()?.live && !preview.hidden) hidePreview();
          updateSummary();
          return;
        }
        applyLiveAvailability(res.vehicles);
        updateSummary();
      })();
      availabilityPromise = pending;
      await pending;
      return;
    }
    availabilityList = [];
    availabilityState = 'error';
    availabilityPromise = Promise.resolve();
    updateSummary();
  }

  function renderRangeOptions() {
    const range = currentRange();
    const chosen = selectedVehicle();
    rangeOptions.hidden = !range.valid || Boolean(chosen && chosen.queueLabel !== 'ไม่ว่าง');
    if (rangeOptions.hidden) return;

    const cars = availabilityState === 'ready'
      ? availabilityList.filter((vehicle) => vehicle.available)
      : [];
    let title = 'ยังตรวจคิวไม่ได้ ลองเช็กอีกครั้งหรือติดต่อร้าน';
    if (availabilityState === 'loading') {
      title = 'กำลังเช็กคิวตลอดช่วงที่เลือก…';
    } else if (cars.length) {
      title = chosen ? 'รถคันอื่นที่ว่างตลอดช่วงที่เลือก' : 'รถที่ว่างตลอดช่วงที่เลือก';
    } else if (availabilityState === 'ready' && availabilityList.length) {
      title = 'ไม่มีรถว่างตลอดช่วงที่เลือก ลองเปลี่ยนวันหรือติดต่อร้าน';
    }
    if (rangeOptionsTitle.textContent !== title) rangeOptionsTitle.textContent = title;

    const signature = cars.map((vehicle) => vehicle.id).join('|');
    if (rangeOptionsCars.dataset.signature === signature) return;
    rangeOptionsCars.dataset.signature = signature;
    rangeOptionsCars.replaceChildren(...cars.map((vehicle) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'bcal-change-car-btn';
      button.textContent = vehicle.shortName;
      button.addEventListener('click', () => {
        chooseVehicle(vehicle.id);
        bookingCal.focus({ preventScroll: true });
      });
      return button;
    }));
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
    quoteNote.hidden = !vehicle || !range.valid || !vehicle.live || !vehicle.dailyRate;
    let text = '';
    if (!vehicle) {
      if (range.valid && availabilityState === 'ready' && availabilityList.length && !availabilityList.some((v) => v.available)) {
        text = 'รถที่เปิดรับจองไม่ว่างในช่วงวันที่เลือก ลองเปลี่ยนวันหรือสอบถามคิวกับร้าน';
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
    if (!vehicle.live || !vehicle.dailyRate) {
      priceEstimate.textContent = 'สอบถามราคาและคิวของ ' + vehicle.name + ' กับร้าน';
      priceEstimate.hidden = false;
      return;
    }
    if (range.valid) {
      const rate = vehicleEffectiveRate(vehicle);
      const units = rentalUnitsFor(type, range);
      const total = Store.round2(rate * units);
      text = 'ค่าเช่าประมาณการ ' + Store.money(total) + ' บาท (' + units + ' ' + unitLabel + ' × ' + Store.money(rate) + ' บาท)';
    } else {
      const daily = vehicleDailyAdjusted(vehicle);
      text = 'ค่าเช่าตามจังหวัดที่เลือก ' + Store.money(daily) + ' บาท/วัน';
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
    const needsInquiry = selectedVehicle()?.live === false;
    liveSubmit.querySelector('span').textContent = needsInquiry ? 'เตรียมข้อความสอบถามคิว' : 'ส่งคำขอให้ร้าน';
    setSummaryValue(summary.type, rentalLabel(selectedRentalType()), false);
    setSummaryValue(summary.pickup, pickup.value ? (thaiShortDate(pickup.value) + (pickupTime.value ? ' · ' + pickupTime.value + ' น.' : '')) : 'ยังไม่เลือก', !pickup.value);
    setSummaryValue(summary.returnDate, returnDate.value ? (thaiShortDate(returnDate.value) + (returnTime.value ? ' · ' + returnTime.value + ' น.' : '')) : 'ยังไม่เลือก', !returnDate.value);
    setSummaryValue(summary.province, selectedProvince().name, false);
    const vehicle = selectedVehicle();
    setSummaryValue(summary.model, vehicle ? vehicle.name : 'ยังไม่เลือกรถ', !vehicle);
    if (selectedVehicleInput) selectedVehicleInput.value = selectedVehicleId;
    if (preferredModelNote) preferredModelNote.hidden = Boolean(vehicle) || !requestedModel;
    renderVehiclePicker();
    renderRangeOptions();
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
    lineLink.href = shopLineUrl();
    message.value = '';
    if (adminSaveNote) {
      adminSaveNote.hidden = true;
      adminSaveNote.classList.remove('is-error');
    }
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
    if (LineBridge.DEFAULT_API) params.set('api', LineBridge.DEFAULT_API);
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
      lineLink.href = shopLineUrl() + '/?' + encodeURIComponent(message.value);
      updatePreviewContactWarning();
      previewSnapshot = currentFormSnapshot();
      fitMessageHeight();
    }
  }

  function showLiveResult(kind, title, detail, statusUrl = '') {
    lineSyncResult.hidden = false;
    lineSyncResult.className = 'line-sync-result is-' + kind;
    const heading = document.createElement('strong');
    heading.textContent = title;
    const text = document.createElement('p');
    text.textContent = detail;
    lineSyncResult.replaceChildren(heading, text);
    if (statusUrl) {
      const link = document.createElement('a');
      link.className = 'btn btn-gold btn-sm line-status-link';
      link.href = statusUrl;
      link.textContent = 'ดูการจองของฉัน';
      lineSyncResult.append(link);
    }
    if (kind !== 'loading') lineSyncResult.focus();
  }

  function showReceipt(receipt) {
    submissionLocked = true;
    const nextStep = receipt.confirmed
      ? 'ร้านยืนยันแล้ว เปิดลิงก์เพื่อตรวจขั้นตอนถัดไป'
      : 'สถานะ: รอร้านยืนยันคิวและราคา';
    const lineNotice = receipt.lineSent
      ? 'ระบบแจ้งผลผ่าน LINE แล้ว'
      : 'ยังยืนยันการแจ้งผ่าน LINE ไม่ได้ ใช้ลิงก์นี้ติดตามได้เลย';
    showLiveResult('success', 'รับคำขอแล้ว · เลขอ้างอิง ' + receipt.ref,
      nextStep + ' · ' + lineNotice, relativeStatusLink(receipt.ref, receipt.token));
  }

  function showUncertainResult() {
    submissionLocked = true;
    showLiveResult('error', 'ยังตรวจสอบผลการส่งไม่ได้',
      'ระบบอาจได้รับคำขอแล้ว กรุณาตรวจข้อความใน LINE หรือติดต่อร้านก่อนส่งอีกครั้ง');
  }

  async function postLiveBooking(markerKey, body) {
    try {
      if (window.localStorage.getItem(markerKey)) {
        const saved = window.sessionStorage.getItem(markerKey);
        if (saved) showReceipt(JSON.parse(saved));
        else showUncertainResult();
        return;
      }
      saveSubmissionMarker(markerKey, { state: 'pending' });
    } catch {
      showLiveResult('error', 'ยังส่งคำขอไม่ได้', 'กรุณาอนุญาตพื้นที่จัดเก็บของเว็บ แล้วลองอีกครั้ง');
      return;
    }

    showLiveResult('loading', 'กำลังส่งคำขอให้ร้าน…', 'รอระบบออกเลขรับเรื่อง');
    let response;
    try {
      response = await LineBridge.createBooking(body);
    } catch {
      showUncertainResult();
      return;
    }
    const ref = response?.booking?.ref;
    const token = response?.statusToken;
    if (response?.ok && ref && token) {
      const receipt = {
        ref, token,
        confirmed: response.booking.status === 'confirmed',
        lineSent: Array.isArray(response.notifications) && response.notifications.some(
          (item) => item?.recipientType === 'customer' && item.ok === true && !item.skipped
        ),
      };
      try {
        window.sessionStorage.setItem(markerKey, JSON.stringify(receipt));
      } catch { /* The receipt can still be shown on this page. */ }
      showReceipt(receipt);
      return;
    }
    if (response?.ok || ![400, 401, 403, 404, 409, 422, 429].includes(response?.status)) {
      showUncertainResult();
      return;
    }
    removeSubmissionMarker(markerKey);
    showLiveResult('error', 'ยังไม่ได้รับคำขอ', response.error || 'กรุณาตรวจข้อมูลแล้วลองใหม่');
    if (response.code === 'BOOKING_CONFLICT' || response.code === 'VEHICLE_UNAVAILABLE') {
      void refreshAvailability();
    }
  }

  async function submitLiveBooking() {
    if (sending || submissionLocked) return;
    sending = true;
    liveSubmit.disabled = true;
    liveSubmit.setAttribute('aria-busy', 'true');
    try {
      if (availabilityPromise) await availabilityPromise;
      syncDateLimits(form);
      if (!currentRange().valid) {
        validateVehicleSelection(true, { allowInquiry: false });
        return;
      }
      validateContactFields();
      if (!form.reportValidity() || !validateVehicleSelection(true, { allowInquiry: false })) return;
      const snapshot = currentFormSnapshot();
      if (!(await window.SafewayBookingLine?.canSendBooking())) {
        if (!window.SafewayBookingLine) {
          showLiveResult('error', 'ยังเชื่อมต่อ LINE ไม่ได้', 'กรุณาโหลดหน้าใหม่เพื่อลองอีกครั้ง');
          return;
        }
        const gate = document.querySelector('#line-login-gate');
        const gateNote = document.querySelector('#line-gate-note');
        if (gate) {
          gate.hidden = false;
          gate.classList.remove('is-attention');
          void gate.offsetWidth;
          gate.classList.add('is-attention');
          try { gate.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' }); } catch {}
          gate.focus({ preventScroll: true });
        }
        showLiveResult(
          'error',
          'กรุณาเชื่อมต่อ LINE ด้านบนก่อนส่งคำขอ',
          (gateNote && gateNote.textContent.trim()) || 'กดเข้าสู่ระบบด้วย LINE และเพิ่มเพื่อนให้เรียบร้อยก่อนส่งคำขอ',
        );
        return;
      }
      if (snapshot !== currentFormSnapshot() || !validateVehicleSelection(true, { allowInquiry: false })) return;

      const session = LineBridge.getSession();
      if (!session?.sessionToken || !session.customer?.lineUserId) {
        showLiveResult('error', 'ยังยืนยันบัญชี LINE ไม่ได้', 'กรุณาเชื่อมต่อ LINE อีกครั้ง');
        return;
      }
      const payload = buildStorePayload(buildDemoRequestPayload());
      const vehicle = selectedVehicle();
      const body = {
        pickup: payload.pickup,
        return: payload.return,
        pickupTime: payload.pickupTime,
        returnTime: payload.returnTime,
        type: payload.type,
        destinationProvince: payload.destinationProvince,
        customer: payload.customer,
        customerNote: payload.customerNote,
        vehicleId: vehicle.id,
        model: vehicle.name,
        notifyLine: true,
        lineSessionToken: session.sessionToken,
      };
      const fingerprint = await fingerprintRequest([session.customer.lineUserId, vehicle.id,
        body.pickup, body.pickupTime, body.return, body.returnTime]);
      const markerKey = 'safeway-booking-line-request-v1:' + fingerprint;
      if (snapshot !== currentFormSnapshot() || !validateVehicleSelection(true, { allowInquiry: false })) return;
      if (navigator.locks) {
        await navigator.locks.request(markerKey, () => postLiveBooking(markerKey, body));
      } else {
        await postLiveBooking(markerKey, body);
      }
    } catch {
      showLiveResult('error', 'ยังเตรียมคำขอไม่ได้', 'กรุณาโหลดหน้าใหม่เพื่อลองอีกครั้ง');
    } finally {
      sending = false;
      liveSubmit.removeAttribute('aria-busy');
      liveSubmit.disabled = submissionLocked;
    }
  }

  function draftFields() {
    return [pickup, returnDate, pickupTime, returnTime, destinationSelect,
      tripNoteInput, customerName, customerPhone, customerEmail, customerLine];
  }

  function saveBookingDraft() {
    const fields = Object.fromEntries(draftFields().map((field) => [field.id, field.value]));
    try {
      window.sessionStorage.setItem(draftKey, JSON.stringify({ fields,
        vehicleId: selectedVehicleId, type: selectedRentalType(), savedAt: Date.now() }));
    } catch { /* Private browsing may block storage. */ }
  }

  function restoreBookingDraft() {
    try {
      const raw = window.sessionStorage.getItem(draftKey);
      if (!raw) return;
      window.sessionStorage.removeItem(draftKey);
      const draft = JSON.parse(raw);
      if (Date.now() - draft.savedAt > 30 * 60 * 1000) return;
      draftFields().forEach((field) => {
        if (typeof draft.fields?.[field.id] === 'string') field.value = draft.fields[field.id];
      });
      if (findVehicleById(draft.vehicleId)) selectedVehicleId = draft.vehicleId;
      const radios = form.querySelectorAll('input[name="rental-type"]');
      const radio = Array.from(radios).find((item) => item.value === draft.type);
      if (radio) {
        radio.checked = true;
        paintSegmented(radio.closest('.segmented'));
      }
      returnTimeEdited = pickupTime.value !== returnTime.value;
    } catch { /* Keep the normal form defaults if the draft cannot be restored. */ }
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

  async function fingerprintRequest(payload) {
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
    if (!validateVehicleSelection(true, { allowInquiry: false })) return;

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
      const fingerprint = await fingerprintRequest(payload);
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
      if (!currentRange().valid) {
        validateVehicleSelection(true);
        return;
      }
      validateContactFields();
      if (!form.reportValidity()) return;
      if (!validateVehicleSelection(true)) return;
    }

    message.value = buildMessage();
    lineLink.href = shopLineUrl() + '/?' + encodeURIComponent(message.value);
    updatePreviewContactWarning();
    if (submitDemoButton) submitDemoButton.hidden = !selectedVehicle()?.live;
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
      chooseVehicle(target.value, { userInitiated: true });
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
  if (vehicleGrid) {
    vehicleGrid.addEventListener('click', (event) => {
      if (event.target instanceof Element && event.target.closest('[data-open-showcase]')) return;
      if (event.target instanceof HTMLInputElement && event.target.name === 'vehicle-choice') return;
      const card = event.target instanceof Element ? event.target.closest('[data-vehicle-card]') : null;
      if (!card) return;
      const id = card.dataset.vehicleId || '';
      if (id && id === selectedVehicleId && isMobileBookingLayout()) {
        guideToBookingCalendar({ scroll: true });
      }
    });
  }
  const bcalChangeCarBtn = document.querySelector('[data-bcal-change-car]');
  if (bcalChangeCarBtn) {
    bcalChangeCarBtn.addEventListener('click', () => {
      scrollToVehiclePicker();
    });
  }
  /* ---------- Interactive availability calendar inside booking.html ---------- */

  const bookingCal = document.querySelector('#booking-calendar');
  const bcalTarget = bookingCal?.querySelector('[data-bcal-target]');
  const bcalStep = bookingCal?.querySelector('[data-bcal-step]');
  const bcalReset = bookingCal?.querySelector('[data-bcal-reset]');
  const bcalRangeBar = bookingCal?.querySelector('[data-bcal-range-bar]');
  const bcalPickupSlot = bookingCal?.querySelector('[data-bcal-slot="pickup"]');
  const bcalReturnSlot = bookingCal?.querySelector('[data-bcal-slot="return"]');
  const bcalPickupDisplay = bookingCal?.querySelector('[data-bcal-pickup-display]');
  const bcalReturnDisplay = bookingCal?.querySelector('[data-bcal-return-display]');
  const bcalDuration = bookingCal?.querySelector('[data-bcal-duration]');
  const bcalCars = bookingCal?.querySelector('[data-bcal-cars]');
  const bcalMonths = bookingCal?.querySelector('[data-bcal-months]');
  const bcalPrev = bookingCal?.querySelector('[data-bcal-prev]');
  const bcalNext = bookingCal?.querySelector('[data-bcal-next]');
  const bcalPeriod = bookingCal?.querySelector('[data-bcal-period]');
  const bcalDays = bookingCal?.querySelector('[data-bcal-days]');
  const bcalStatus = bookingCal?.querySelector('[data-bcal-status]');
  const bcalRetry = bookingCal?.querySelector('[data-bcal-retry]');
  const bcalAllCars = bookingCal?.querySelector('[data-bcal-all-cars]');

  const calendarSlotCache = new Map();
  const calendarPendingCache = new Map();
  let calendarViewAll = false;
  let calYear = 0;
  let calMonth = 0;
  let calRenderSeq = 0;
  let calLoading = false;
  let calHasConflict = false;

  function activeCalendarVehicle() {
    if (calendarViewAll || !selectedVehicleId) return null;
    return FLEET_MODELS.find((m) => m.id === selectedVehicleId) || null;
  }

  function diffCalendarDays(startIso, endIso) {
    const startMs = Date.parse(startIso + 'T00:00:00Z');
    const endMs = Date.parse(endIso + 'T00:00:00Z');
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0;
    return Math.round((endMs - startMs) / 86400000);
  }

  function syncBookingCalRangeBar({ pVal, rVal, hasConflict }) {
    if (bcalRangeBar) bcalRangeBar.dataset.conflict = hasConflict ? 'true' : 'false';
    if (bcalPickupDisplay) {
      bcalPickupDisplay.textContent = pVal ? thaiShortDate(pVal) : 'แตะเลือกในปฏิทิน';
      bcalPickupDisplay.classList.toggle('is-placeholder', !pVal);
    }
    if (bcalReturnDisplay) {
      bcalReturnDisplay.textContent = rVal
        ? thaiShortDate(rVal)
        : (pVal && !hasConflict ? 'แตะเลือกวันคืน' : 'ยังไม่เลือก');
      bcalReturnDisplay.classList.toggle('is-placeholder', !rVal);
    }
    const days = pVal && rVal && !hasConflict ? diffCalendarDays(pVal, rVal) : 0;
    if (bcalDuration) {
      bcalDuration.hidden = days <= 0;
      bcalDuration.textContent = days > 0 ? days + ' วัน' : '';
    }
    const waitingPickup = !pVal || hasConflict;
    const waitingReturn = Boolean(pVal && !rVal && !hasConflict);
    if (bcalPickupSlot) bcalPickupSlot.dataset.active = waitingPickup ? 'true' : 'false';
    if (bcalReturnSlot) bcalReturnSlot.dataset.active = waitingReturn ? 'true' : 'false';
  }

  function renderBookingCalCarChips() {
    if (!bcalCars) return;
    const active = activeCalendarVehicle();
    const items = [{ id: '', label: 'ทุกรุ่น' }, ...FLEET_MODELS.map((m) => ({ id: m.id, label: m.shortName }))];
    let activeBtn = null;
    bcalCars.replaceChildren(...items.map((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'booking-cal-car-chip';
      btn.dataset.carId = item.id;
      const pressed = item.id ? active?.id === item.id : !active;
      btn.setAttribute('aria-pressed', String(pressed));
      btn.textContent = item.label;
      if (pressed) activeBtn = btn;
      btn.addEventListener('click', () => {
        if (item.id) {
          calendarViewAll = false;
          if (selectedVehicleId !== item.id) {
            selectedVehicleId = item.id;
            setVehicleNotice('');
            updateSummary();
          }
        } else {
          calendarViewAll = true;
        }
        void renderBookingCalendar();
      });
      return btn;
    }));
    if (activeBtn && typeof activeBtn.scrollIntoView === 'function') {
      try { activeBtn.scrollIntoView({ inline: 'nearest', block: 'nearest' }); } catch {}
    }
  }

  function renderBookingCalMonthChips(minDate) {
    if (!bcalMonths) return;
    const start = parseIsoDate(minDate);
    const minTotal = start.year * 12 + start.monthIndex;
    const viewTotal = calYear * 12 + calMonth;
    const baseTotal = Math.min(minTotal, viewTotal);
    const count = Math.min(12, Math.max(6, viewTotal - baseTotal + 3));
    let activeChip = null;
    bcalMonths.replaceChildren();
    for (let i = 0; i < count; i += 1) {
      const total = baseTotal + i;
      const target = { year: Math.floor(total / 12), monthIndex: ((total % 12) + 12) % 12 };
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'bcal-month-chip';
      const active = target.year === calYear && target.monthIndex === calMonth;
      chip.setAttribute('aria-pressed', String(active));
      chip.setAttribute('aria-label', 'ดูเดือน' + thaiMonthLabel(target.year, target.monthIndex));
      chip.textContent = thaiMonthChipLabel(target.year, target.monthIndex);
      if (active) activeChip = chip;
      chip.addEventListener('click', () => {
        if (active) return;
        calYear = target.year;
        calMonth = target.monthIndex;
        void renderBookingCalendar();
      });
      bcalMonths.append(chip);
    }
    if (activeChip && bcalMonths) {
      const left = activeChip.offsetLeft - Math.max(0, (bcalMonths.clientWidth - activeChip.offsetWidth) / 2);
      bcalMonths.scrollLeft = Math.max(0, left);
    }
  }

  async function fetchSlotAvailability(start, end, pTime, rTime) {
    const key = [start, end, pTime, rTime].join('|');
    if (calendarSlotCache.has(key)) return calendarSlotCache.get(key);
    if (calendarPendingCache.has(key)) return calendarPendingCache.get(key);
    if (!LineBridge || !LineBridge.enabled || typeof LineBridge.availability !== 'function') {
      return null;
    }
    const promise = (async () => {
      try {
        const res = await LineBridge.availability({ startDate: start, endDate: end, pickupTime: pTime, returnTime: rTime });
        if (!res || !res.ok || !Array.isArray(res.vehicles)) return null;
        const map = new Map();
        for (const row of res.vehicles) {
          if (isBookableVehicle(row) && typeof row.available === 'boolean' && FLEET_MODELS.some((m) => m.id === row.id)) {
            map.set(row.id, row.available);
          }
        }
        if (map.size > 0) calendarSlotCache.set(key, map);
        return map.size > 0 ? map : null;
      } catch {
        return null;
      } finally {
        calendarPendingCache.delete(key);
      }
    })();
    calendarPendingCache.set(key, promise);
    return promise;
  }

  function evaluateSlotForTarget(slotMap, car) {
    if (!slotMap) return { state: 'unknown', label: '—', ariaLabel: 'เช็กคิวไม่ได้' };
    if (car) {
      if (!slotMap.has(car.id)) return { state: 'unknown', label: '—', ariaLabel: 'เช็กคิวไม่ได้' };
      return slotMap.get(car.id)
        ? { state: 'free', label: 'ว่าง', ariaLabel: 'ว่าง' }
        : { state: 'busy', label: 'ไม่ว่าง', ariaLabel: 'ไม่ว่าง' };
    }
    let freeCount = 0;
    let totalCount = 0;
    for (const model of FLEET_MODELS) {
      if (slotMap.has(model.id)) {
        totalCount += 1;
        if (slotMap.get(model.id) === true) freeCount += 1;
      }
    }
    if (!totalCount) return { state: 'unknown', label: '—', ariaLabel: 'เช็กคิวไม่ได้' };
    if (freeCount > 0) return { state: 'free', label: freeCount + ' คัน', ariaLabel: 'ว่าง ' + freeCount + ' คัน' };
    return { state: 'busy', label: 'เต็ม', ariaLabel: 'รถเต็มทั้งหมด' };
  }

  async function renderBookingCalendar() {
    if (!bookingCal || !bcalDays) return;
    const today = todayInBangkok();
    const pVal = isIsoDate(pickup.value) && pickup.value >= today ? pickup.value : '';
    const rVal = pVal && isIsoDate(returnDate.value) && returnDate.value > pVal ? returnDate.value : '';
    const car = activeCalendarVehicle();
    const pTime = pickupTime.value || defaultTime;
    const rTime = returnTime.value || defaultTime;

    if (!calYear) {
      const seed = parseIsoDate(pVal || today);
      calYear = seed.year;
      calMonth = seed.monthIndex;
    }

    const seq = ++calRenderSeq;
    calLoading = true;
    calHasConflict = false;
    bookingCal.classList.remove('is-attention');

    if (bcalTarget) bcalTarget.textContent = car ? car.shortName : 'ทุกรุ่น (6 คัน)';
    if (bcalAllCars) bcalAllCars.hidden = !car;
    if (bcalReset) bcalReset.hidden = !pVal;
    if (bcalRetry) bcalRetry.hidden = true;
    if (bcalStatus) {
      bcalStatus.classList.remove('is-conflict');
      bcalStatus.textContent = 'กำลังเช็กคิวเดือน' + thaiMonthLabel(calYear, calMonth) + '…';
    }
    syncBookingCalRangeBar({ pVal, rVal, hasConflict: false });
    renderBookingCalCarChips();

    // Verify selected pickup day (and full range if both dates set) first so we never
    // mask a busy date under gold "วันรับ/วันคืน" or lock return selection on a busy pickup.
    let pickupBusy = false;
    let rangeBusy = false;
    if (pVal) {
      const [pickupMap, fullRangeMap] = await Promise.all([
        fetchSlotAvailability(pVal, addDaysIso(pVal, 1), pTime, rTime),
        rVal ? fetchSlotAvailability(pVal, rVal, pTime, rTime) : Promise.resolve(null),
      ]);
      if (seq !== calRenderSeq) return;
      pickupBusy = evaluateSlotForTarget(pickupMap, car).state === 'busy';
      if (rVal) {
        rangeBusy = pickupBusy || evaluateSlotForTarget(fullRangeMap, car).state === 'busy';
      }
    }

    const hasConflict = Boolean(pickupBusy || rangeBusy);
    calHasConflict = hasConflict;
    const choosingReturn = Boolean(pVal && !rVal && !pickupBusy);
    const minDate = choosingReturn ? addDaysIso(pVal, 1) : today;
    const minParts = parseIsoDate(minDate);

    if (calYear * 12 + calMonth < minParts.year * 12 + minParts.monthIndex) {
      calYear = minParts.year;
      calMonth = minParts.monthIndex;
    }

    syncBookingCalRangeBar({ pVal, rVal, hasConflict });
    if (bcalStep) {
      if (hasConflict) {
        bcalStep.textContent = 'แตะวันสีเขียวเพื่อเลือกวันรับรถใหม่ได้เลย';
      } else if (choosingReturn) {
        bcalStep.textContent = 'เลือกวันรับรถแล้ว · แตะวันสีเขียวเพื่อเลือกวันคืนรถ';
      } else if (pVal && rVal) {
        bcalStep.textContent = 'เลือกช่วงวันเรียบร้อย · แตะวันใหม่หากต้องการเปลี่ยน';
      } else if (!car) {
        bcalStep.textContent = 'เลือกรถที่ต้องการ หรือแตะวันสีเขียวเพื่อเลือกวันรับรถ';
      } else {
        bcalStep.textContent = 'แตะวันสีเขียวเพื่อเลือกวันรับรถของ ' + car.shortName;
      }
    }
    if (bcalPrev) bcalPrev.disabled = calYear * 12 + calMonth <= minParts.year * 12 + minParts.monthIndex;
    if (bcalPeriod) bcalPeriod.textContent = thaiMonthLabel(calYear, calMonth);
    renderBookingCalMonthChips(minDate);

    const totalDays = daysInMonthUtc(calYear, calMonth);
    const offset = mondayOffsetUtc(calYear, calMonth);
    const dayList = [];
    for (let d = 1; d <= totalDays; d += 1) {
      dayList.push(formatIsoDate(calYear, calMonth, d));
    }

    bcalDays.setAttribute('aria-busy', 'true');
    bcalDays.replaceChildren();
    for (let i = 0; i < offset; i += 1) {
      const blank = document.createElement('span');
      blank.className = 'show-cal-blank bcal-blank';
      blank.setAttribute('aria-hidden', 'true');
      bcalDays.append(blank);
    }

    const buttonMap = new Map();
    for (const date of dayList) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'show-calendar-day show-cal-cell bcal-cell';
      btn.dataset.date = date;
      if (date === today) btn.dataset.today = 'true';
      const isPickup = Boolean(pVal && date === pVal);
      const isReturn = Boolean(rVal && date === rVal);
      const isPast = choosingReturn ? (date < minDate && !isPickup) : date < today;
      btn.disabled = true;
      if (isPickup && !hasConflict) {
        btn.dataset.state = 'pickup';
        btn.setAttribute('aria-pressed', 'true');
      } else if (isReturn && !hasConflict) {
        btn.dataset.state = 'return';
        btn.setAttribute('aria-pressed', 'true');
      } else if (isPast) {
        btn.dataset.state = 'past';
      } else {
        btn.dataset.state = 'loading';
      }
      const num = document.createElement('strong');
      num.textContent = String(Number(date.slice(-2)));
      const detail = document.createElement('small');
      detail.textContent = (isPickup && !hasConflict) ? 'วันรับ' : (isReturn && !hasConflict) ? 'วันคืน' : isPast ? '' : '…';
      btn.append(num, detail);
      bcalDays.append(btn);
      buttonMap.set(date, { btn, detail });
    }

    const checkable = dayList.filter((date) => {
      if (choosingReturn) return date >= minDate || date === pVal;
      return date >= today;
    });
    const results = new Array(checkable.length);
    const batchSize = 8;
    for (let i = 0; i < checkable.length; i += batchSize) {
      if (seq !== calRenderSeq) return;
      const slice = checkable.slice(i, i + batchSize);
      const batch = await Promise.all(slice.map((date) => {
        const useRangeQuery = choosingReturn && date >= minDate;
        const slotStart = useRangeQuery ? pVal : date;
        const slotEnd = useRangeQuery ? date : addDaysIso(date, 1);
        return fetchSlotAvailability(slotStart, slotEnd, pTime, rTime);
      }));
      for (let j = 0; j < batch.length; j += 1) results[i + j] = batch[j];
    }
    if (seq !== calRenderSeq) return;

    let anyUnknown = false;
    let anyFree = false;
    let conflictInVisibleRange = hasConflict;
    for (let i = 0; i < checkable.length; i += 1) {
      const date = checkable[i];
      const evalRes = evaluateSlotForTarget(results[i], car);
      const inRange = Boolean(pVal && rVal && date >= pVal && date < rVal);
      if (inRange && evalRes.state === 'busy') conflictInVisibleRange = true;
    }
    if (conflictInVisibleRange && !hasConflict) {
      calHasConflict = true;
      syncBookingCalRangeBar({ pVal, rVal, hasConflict: true });
    }

    const effectiveConflict = Boolean(hasConflict || conflictInVisibleRange);
    for (let i = 0; i < checkable.length; i += 1) {
      const date = checkable[i];
      const entry = buttonMap.get(date);
      if (!entry) continue;
      const { btn, detail } = entry;
      const evalRes = evaluateSlotForTarget(results[i], car);
      const isPickup = Boolean(pVal && date === pVal);
      const isReturn = Boolean(rVal && date === rVal);
      const inRange = Boolean(pVal && rVal && date > pVal && date < rVal);
      if (evalRes.state === 'unknown') anyUnknown = true;
      if (evalRes.state === 'free') anyFree = true;

      // Never mask a busy day under pickup/return/in-range gold styling!
      if (evalRes.state === 'busy') {
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
        btn.dataset.state = 'busy';
        btn.removeAttribute('aria-pressed');
        btn.removeAttribute('data-in-range');
        if (isPickup || isReturn || inRange) btn.dataset.conflict = 'true';
        else btn.removeAttribute('data-conflict');
        detail.textContent = evalRes.label;
        btn.setAttribute('aria-label', thaiShortDate(date) + ' ' + evalRes.ariaLabel);
        continue;
      }

      btn.removeAttribute('data-conflict');
      const isValidSelection = !effectiveConflict;
      const isSelectedReturn = isValidSelection && isReturn;
      const isSelectedPickup = isValidSelection && isPickup;
      const selectable = (evalRes.state === 'free' || isSelectedReturn) && !(choosingReturn && isPickup);

      btn.disabled = !selectable;
      if (!selectable) btn.setAttribute('aria-disabled', 'true');
      else btn.removeAttribute('aria-disabled');

      if (isSelectedPickup) {
        btn.dataset.state = 'pickup';
        btn.setAttribute('aria-pressed', 'true');
        btn.removeAttribute('data-in-range');
        detail.textContent = 'วันรับ';
        btn.setAttribute('aria-label', thaiShortDate(date) + ' วันที่รับรถที่เลือก');
      } else if (isSelectedReturn) {
        btn.dataset.state = 'return';
        btn.setAttribute('aria-pressed', 'true');
        btn.removeAttribute('data-in-range');
        detail.textContent = 'วันคืน';
        btn.setAttribute('aria-label', thaiShortDate(date) + ' วันที่คืนรถที่เลือก');
      } else {
        btn.dataset.state = evalRes.state;
        btn.removeAttribute('aria-pressed');
        if (isValidSelection && inRange) btn.dataset.inRange = 'true';
        else btn.removeAttribute('data-in-range');
        detail.textContent = evalRes.label;
        btn.setAttribute('aria-label', thaiShortDate(date) + ' ' + evalRes.ariaLabel);
      }
    }

    calLoading = false;
    bcalDays.setAttribute('aria-busy', 'false');
    if (bcalRetry) bcalRetry.hidden = !anyUnknown;
    if (bcalStatus) {
      bcalStatus.classList.toggle('is-conflict', effectiveConflict);
      if (effectiveConflict) {
        const targetName = car ? car.shortName : 'รถที่เลือก';
        bcalStatus.textContent = 'ช่วงวันที่เลือกมีวันไม่ว่างสำหรับ ' + targetName + ' · แตะวันสีเขียวในปฏิทินเพื่อเลือกวันใหม่ได้เลย';
      } else if (anyUnknown) {
        bcalStatus.textContent = 'เช็กคิวได้ไม่ครบ กรุณากดลองเช็กคิวอีกครั้ง';
      } else if (!anyFree && checkable.length) {
        bcalStatus.textContent = car
          ? car.shortName + ' ไม่ว่างในวันที่เหลือของเดือนนี้ ลองกด «ดูวันว่างทุกรุ่น» หรือเปลี่ยนเดือน'
          : 'เดือนนี้รถเต็มทั้งหมด ลองเลือกเดือนอื่นด้านบน';
      } else {
        bcalStatus.textContent = '';
      }
    }
  }

  if (bcalDays) {
    bcalDays.addEventListener('click', (event) => {
      const btn = event.target.closest('button.show-cal-cell:not(:disabled)');
      if (!btn || calLoading) return;
      const chosen = btn.dataset.date;
      if (!isIsoDate(chosen)) return;
      const today = todayInBangkok();
      const hasPickup = isIsoDate(pickup.value) && pickup.value >= today;
      const hasReturn = hasPickup && isIsoDate(returnDate.value) && returnDate.value > pickup.value;
      if (calHasConflict || !hasPickup || hasReturn || chosen <= pickup.value) {
        pickup.value = chosen;
        returnDate.value = '';
        syncDateLimits(form);
        const nextParts = parseIsoDate(addDaysIso(chosen, 1));
        calYear = nextParts.year;
        calMonth = nextParts.monthIndex;
      } else {
        returnDate.value = chosen;
        syncDateLimits(form);
      }
      setVehicleNotice('');
      updateSummary();
      void refreshAvailability();
      void renderBookingCalendar();
    });
  }
  if (bcalPrev) {
    bcalPrev.addEventListener('click', () => {
      const target = shiftMonthYm(calYear, calMonth, -1);
      calYear = target.year;
      calMonth = target.monthIndex;
      void renderBookingCalendar();
    });
  }
  if (bcalNext) {
    bcalNext.addEventListener('click', () => {
      const target = shiftMonthYm(calYear, calMonth, 1);
      calYear = target.year;
      calMonth = target.monthIndex;
      void renderBookingCalendar();
    });
  }
  if (bcalReset) {
    bcalReset.addEventListener('click', () => {
      pickup.value = '';
      returnDate.value = '';
      syncDateLimits(form);
      const nowParts = parseIsoDate(todayInBangkok());
      calYear = nowParts.year;
      calMonth = nowParts.monthIndex;
      updateSummary();
      void refreshAvailability();
      void renderBookingCalendar();
    });
  }
  if (bcalRetry) {
    bcalRetry.addEventListener('click', () => {
      calendarSlotCache.clear();
      void renderBookingCalendar();
    });
  }
  if (bcalAllCars) {
    bcalAllCars.addEventListener('click', () => {
      calendarViewAll = true;
      bookingCal.focus({ preventScroll: true });
      void renderBookingCalendar();
    });
  }

  function handleDateRangeChange() {
    if (isIsoDate(pickup.value) && pickup.value >= todayInBangkok()) {
      const p = parseIsoDate(pickup.value);
      calYear = p.year;
      calMonth = p.monthIndex;
    }
    void refreshAvailability();
    void renderBookingCalendar();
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
    if (!demoMode && selectedVehicle()?.live !== false) {
      void submitLiveBooking();
      return;
    }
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
    document.querySelector('#preferred-model-line').href = shopLineUrl() + '/?' + encodeURIComponent(question);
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
    const initialList = catalogueVehicles();
    let matched = null;
    for (let i = 0; i < requestedVehicleQueries.length && !matched; i += 1) {
      matched = matchVehicleQuery(requestedVehicleQueries[i], initialList);
    }
    if (matched) {
      selectedVehicleId = matched.id;
      prefilled = true;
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
  document.addEventListener('safeway:save-booking-draft', saveBookingDraft);
  document.addEventListener('safeway:api-status', updateSummary);
  document.addEventListener('safeway:showcase-apply', (event) => {
    const detail = event && event.detail ? event.detail : null;
    if (!detail) return;
    if (detail.rentalType === 'monthly' || detail.rentalType === 'daily') {
      const radio = form.querySelector('input[name="rental-type"][value="' + detail.rentalType + '"]');
      if (radio) {
        radio.checked = true;
        paintSegmented(radio.closest('.segmented'));
      }
    }
    const todayNow = todayInBangkok();
    if (isIsoDate(detail.pickup) && detail.pickup >= todayNow) {
      pickup.value = detail.pickup;
    }
    if (isIsoDate(detail.returnDate) && detail.returnDate >= todayNow && (!pickup.value || detail.returnDate > pickup.value)) {
      returnDate.value = detail.returnDate;
    }
    if (detail.vehicleId) {
      chooseVehicle(detail.vehicleId, { userInitiated: false });
    }
    syncDateLimits(form);
    updateSummary();
    void refreshAvailability();
    void renderBookingCalendar();
  });
  restoreBookingDraft();
  const restoredLineSession = LineBridge && typeof LineBridge.getSession === 'function' ? LineBridge.getSession() : null;
  if (restoredLineSession) applyLineSession(restoredLineSession);

  syncDateLimits(form);
  if (prefillNote && prefilled) prefillNote.hidden = false;
  void refreshAvailability();
  void renderBookingCalendar();

  // If both dates arrived valid from the previous page, prepare the message straight away once
  // the availability check finished (and only when a free vehicle is selected).
  if (pickup.value && returnDate.value && pickup.value >= today && returnDate.value > pickup.value) {
    const waitForAvailability = availabilityPromise || Promise.resolve();
    void waitForAvailability.then(() => {
      if (!pickup.value || !returnDate.value || returnDate.value <= pickup.value) return;
      if (demoMode || selectedVehicle()?.live === false) showPreview(null, { auto: true });
    });
  }
})();
