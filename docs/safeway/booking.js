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
  if (!form) return;

  const pickup = form.querySelector('input[name="pickup"]');
  const returnDate = form.querySelector('input[name="return"]');
  const modelInput = form.querySelector('input[name="model"]');
  const preview = document.querySelector('#message-preview');
  const previewTitle = document.querySelector('#message-title');
  const lineLink = document.querySelector('#line-message');
  const message = document.querySelector('#message');
  const copyButton = document.querySelector('#copy-message');
  const copyStatus = document.querySelector('#copy-status');
  const prefillNote = document.querySelector('#prefill-note');
  const summary = {
    type: document.querySelector('#summary-type'),
    pickup: document.querySelector('#summary-pickup'),
    returnDate: document.querySelector('#summary-return'),
    model: document.querySelector('#summary-model'),
  };

  function selectedRentalType() {
    const checked = form.querySelector('input[name="rental-type"]:checked');
    return checked && checked.value === 'monthly' ? 'monthly' : 'daily';
  }

  function rentalLabel(type) {
    return type === 'monthly' ? 'รายเดือน' : 'รายวัน';
  }

  function setSummaryValue(node, text, isEmpty) {
    if (!node) return;
    node.textContent = text;
    node.classList.toggle('is-empty', Boolean(isEmpty));
  }

  function updateSummary() {
    setSummaryValue(summary.type, rentalLabel(selectedRentalType()), false);
    setSummaryValue(summary.pickup, pickup.value ? thaiShortDate(pickup.value) : 'ยังไม่เลือก', !pickup.value);
    setSummaryValue(summary.returnDate, returnDate.value ? thaiShortDate(returnDate.value) : 'ยังไม่เลือก', !returnDate.value);
    const model = modelInput.value.trim();
    setSummaryValue(summary.model, model || 'ให้ร้านแนะนำ', !model);
  }

  function hidePreview() {
    preview.hidden = true;
    lineLink.href = shopLine;
    message.value = '';
    if (copyStatus) {
      copyStatus.textContent = '';
      copyStatus.classList.remove('is-error');
    }
  }

  function buildMessage() {
    const model = modelInput.value.trim();
    return [
      'สวัสดีค่ะ/ครับ ขอสอบถามรถว่าง SafewayCarRentals',
      'เช่า' + rentalLabel(selectedRentalType()),
      'รับรถ ' + thaiLongDate(pickup.value),
      'คืนรถ ' + thaiLongDate(returnDate.value),
      model ? 'สนใจ/รายละเอียด: ' + model : 'ขอคำแนะนำรุ่นที่ว่าง',
      'รบกวนแจ้งค่าเช่า ค่ารับและส่ง และเงินประกันด้วยค่ะ/ครับ',
    ].join('\n');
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
    if (!form.reportValidity()) return;

    message.value = buildMessage();
    lineLink.href = shopLine + '/?' + encodeURIComponent(message.value);
    preview.hidden = false;
    fitMessageHeight();
    if (copyStatus) {
      copyStatus.textContent = '';
      copyStatus.classList.remove('is-error');
    }

    if (!options.auto) {
      if (previewTitle) {
        previewTitle.focus({ preventScroll: true });
        previewTitle.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'center' });
      }
    }
  }

  window.addEventListener('resize', fitMessageHeight);

  form.addEventListener('input', () => {
    hidePreview();
    updateSummary();
  });
  form.addEventListener('change', () => {
    hidePreview();
    updateSummary();
  });
  form.addEventListener('submit', (event) => showPreview(event));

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
  const params = new URLSearchParams(location.search);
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

  const requestedModel = (params.get('model') || '').trim().slice(0, 100);
  if (requestedModel) {
    modelInput.value = requestedModel;
    prefilled = true;
  }

  syncDateLimits(form);
  if (prefillNote && prefilled) prefillNote.hidden = false;
  updateSummary();

  // If both dates arrived valid from the previous page, prepare the message straight away
  if (pickup.value && returnDate.value && pickup.value >= today && returnDate.value >= pickup.value) {
    showPreview(null, { auto: true });
  }
})();
