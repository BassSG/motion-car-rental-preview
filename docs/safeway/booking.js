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
  const customerName = document.querySelector('#customer-name');
  const customerPhone = document.querySelector('#customer-phone');
  const customerLine = document.querySelector('#customer-line');
  const adminSaveNote = document.querySelector('#admin-save-note');
  const submitDemoButton = document.querySelector('#submit-demo-request');
  const submissionKeyPrefix = 'safeway-booking-demo-request-v1:';
  let savingDemoRequest = false;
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

  function buildMessage() {
    const model = modelInput.value.trim();
    const name = customerName ? customerName.value.trim() : '';
    const phone = customerPhone ? customerPhone.value.trim() : '';
    const lineId = customerLine ? customerLine.value.trim() : '';
    const lines = [
      'สวัสดีค่ะ/ครับ ขอสอบถามรถว่าง SafewayCarRentals',
      'เช่า' + rentalLabel(selectedRentalType()),
      'รับรถ ' + thaiLongDate(pickup.value),
      'คืนรถ ' + thaiLongDate(returnDate.value),
      model ? 'สนใจ/รายละเอียด: ' + model : 'ขอคำแนะนำรุ่นที่ว่าง',
      'รบกวนแจ้งค่าเช่า ค่ารับและส่ง และเงินประกันด้วยค่ะ/ครับ',
    ];
    if (name) lines.push('ชื่อผู้จอง: ' + name);
    const contact = [phone, lineId ? 'LINE ' + lineId : ''].filter(Boolean).join(' / ');
    if (contact) lines.push('ติดต่อกลับ: ' + contact);
    return lines.join('\n');
  }

  function buildDemoRequestPayload() {
    return {
      pickup: pickup.value,
      return: returnDate.value,
      type: selectedRentalType(),
      preferredModel: modelInput.value.trim().slice(0, 120),
      customer: {
        name: customerName ? customerName.value.trim().slice(0, 80) : '',
        phone: customerPhone ? customerPhone.value.trim().slice(0, 30) : '',
        lineId: customerLine ? customerLine.value.trim().slice(0, 60) : '',
      },
      customerNote: modelInput.value.trim().slice(0, 400),
      message: message.value,
    };
  }

  function matchesDemoRequest(record, payload) {
    if (!record || record.source !== 'website' || record.demo === true) return false;
    return record.pickup === payload.pickup
      && record.return === payload.return
      && record.type === payload.type
      && record.preferredModel === payload.preferredModel
      && record.customerNote === payload.customerNote
      && record.message === payload.message
      && String(record.customer && record.customer.name || '') === payload.customer.name
      && String(record.customer && record.customer.phone || '') === payload.customer.phone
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
    const payload = buildDemoRequestPayload();
    if (payload.customer.name || payload.customer.phone || payload.customer.lineId) {
      try { window.localStorage.setItem('safeway-customer-last', JSON.stringify(payload.customer)); } catch (error) {}
    }
  }

  async function saveRequestToAdminInbox() {
    if (!submitDemoButton || savingDemoRequest || preview.hidden) return;
    syncDateLimits(form);
    updateSummary();
    if (!form.reportValidity()) return;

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
      const fingerprint = await fingerprintDemoRequest(payload);
      markerKey = submissionKeyPrefix + fingerprint;
      const rows = readRequestStore(Store);
      let marker = null;
      const markerText = window.localStorage.getItem(markerKey);
      if (markerText) marker = JSON.parse(markerText);

      if (marker && (marker.state === 'saved' || marker.state === 'pending') && marker.id && marker.ref) {
        const existing = findStoredRequest(Store, marker.id, marker.ref, payload);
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
            && matchesDemoRequest(pending, payload)
            && currentPending
            && matchesDemoRequest(currentPending, payload)) {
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
        returned = Store.addWebsiteRequest(payload);
      } catch (error) {
        const afterError = readRequestStore(Store);
        const committed = afterError.persisted.find((booking) => booking.ref === expectedRef);
        const stillReadable = committed && afterError.current.some((booking) => booking.id === committed.id && booking.ref === committed.ref);
        const currentCommitted = committed && afterError.current.find((booking) => booking.id === committed.id && booking.ref === committed.ref);
        if (committed && stillReadable && matchesDemoRequest(committed, payload) && matchesDemoRequest(currentCommitted, payload)) {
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
        ? findStoredRequest(Store, returned.id, returned.ref, payload)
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

  // Convenience: remember the visitor's own contact details on this device only.
  try {
    const last = JSON.parse(window.localStorage.getItem('safeway-customer-last') || 'null');
    if (last && typeof last === 'object') {
      if (customerName && !customerName.value) customerName.value = String(last.name || '').slice(0, 80);
      if (customerPhone && !customerPhone.value) customerPhone.value = String(last.phone || '').slice(0, 40);
      if (customerLine && !customerLine.value) customerLine.value = String(last.lineId || '').slice(0, 60);
    }
  } catch (error) {}

  syncDateLimits(form);
  if (prefillNote && prefilled) prefillNote.hidden = false;
  updateSummary();

  // If both dates arrived valid from the previous page, prepare the message straight away
  if (pickup.value && returnDate.value && pickup.value >= today && returnDate.value >= pickup.value) {
    showPreview(null, { auto: true });
  }
})();
