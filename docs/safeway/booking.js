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
  const destinationSelect = form.querySelector('#destination-province');
  const priceEstimate = document.querySelector('#price-estimate');
  const modelInput = form.querySelector('input[name="model"]');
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
  const submitDemoButton = document.querySelector('#submit-demo-request');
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

  function estimateVehicles() {
    const cfg = LineBridge && typeof LineBridge.getConfig === 'function' ? LineBridge.getConfig() : null;
    let list = cfg && cfg.ok !== false && Array.isArray(cfg.vehicles) ? cfg.vehicles.filter((v) => v && v.status === 'ready') : [];
    if (!list.length) {
      try {
        const db = window.SafewayStore ? window.SafewayStore.load() : null;
        list = (db && Array.isArray(db.vehicles) ? db.vehicles : []).filter((v) => v && v.status === 'ready');
      } catch (error) { list = []; }
    }
    return list;
  }

  function findEstimateVehicle(vehicles) {
    const list = Array.isArray(vehicles) ? vehicles : [];
    if (!list.length) return null;
    const wanted = String(modelInput ? modelInput.value : '').trim().toLowerCase();
    if (wanted) {
      const exact = list.find((v) => String(v.name || '').toLowerCase() === wanted || String(v.shortName || v.short || '').toLowerCase() === wanted);
      if (exact) return exact;
      const partial = list.find((v) => {
        const name = String(v.name || '').toLowerCase();
        const short = String(v.shortName || v.short || '').toLowerCase();
        return (name && (wanted.includes(name) || name.includes(wanted))) || (short && wanted.includes(short));
      });
      if (partial) return partial;
    }
    return list[0];
  }

  function renderPriceEstimate() {
    if (!priceEstimate) return;
    const Store = window.SafewayStore;
    if (!Store) { priceEstimate.hidden = true; return; }
    const provinceInfo = selectedProvince();
    const pricing = currentProvincePricing();
    const multiplier = Number(pricing[provinceInfo.code]) > 0 ? Number(pricing[provinceInfo.code]) : 1;
    const vehicle = findEstimateVehicle(estimateVehicles());
    const type = selectedRentalType();
    const unitLabel = type === 'monthly' ? 'เดือน' : 'วัน';
    let text = '';
    if (vehicle) {
      const baseRate = type === 'monthly' && Number(vehicle.monthlyRate) > 0
        ? Number(vehicle.monthlyRate)
        : (Number(vehicle.dailyRate) || 0);
      if (baseRate > 0) {
        const rate = Store.provinceRate(baseRate, provinceInfo.code, pricing);
        const hasRange = isIsoDate(pickup.value) && isIsoDate(returnDate.value) && returnDate.value >= pickup.value;
        const zoneNote = provinceInfo.zone === 'bangkok_vicinity' ? 'กรุงเทพฯ และปริมณฑลราคาเดียวกัน' : 'ต่างจังหวัด · ราคาตามจังหวัด';
        const multiplierText = multiplier.toFixed(2);
        if (hasRange) {
          const days = Math.max(1, Store.diffDays(pickup.value, returnDate.value));
          const units = type === 'monthly' ? Math.max(1, Math.ceil(days / 30)) : days;
          const total = Store.round2(rate * units);
          text = 'ประเมินราคาเบื้องต้น: ' + vehicle.name + ' · ' + units + ' ' + unitLabel + ' × ' + Store.money(rate) + ' บาท = ' + Store.money(total) + ' บาท (' + provinceInfo.name + ' · ' + zoneNote + ' · ตัวคูณ ' + multiplierText + ') — ยังไม่รวมค่าบริการรับ–ส่งและส่วนลด';
        } else {
          text = 'อัตราตามจังหวัด (' + provinceInfo.name + '): ' + vehicle.name + ' ' + Store.money(rate) + ' บาท/' + unitLabel + ' · ตัวคูณ ' + multiplierText + ' (' + zoneNote + ')';
        }
      }
    }
    if (!text) text = 'จังหวัดปลายทาง: ' + provinceInfo.name + ' · ' + provinceInfo.zoneLabel + ' · ตัวคูณ ' + multiplier.toFixed(2);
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
    if (!pickup.value || !returnDate.value) return false;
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
    setSummaryValue(summary.pickup, pickup.value ? thaiShortDate(pickup.value) : 'ยังไม่เลือก', !pickup.value);
    setSummaryValue(summary.returnDate, returnDate.value ? thaiShortDate(returnDate.value) : 'ยังไม่เลือก', !returnDate.value);
    setSummaryValue(summary.province, selectedProvince().name, false);
    const model = modelInput.value.trim();
    setSummaryValue(summary.model, model || 'ให้ร้านแนะนำ', !model);
    renderPriceEstimate();
  }

  // v7 dedupe fingerprint shape stays exactly the same (pickup, return, type, preferredModel,
  // customer, customerNote, message). The destination province lives inside the human-readable
  // message (so changing it changes the fingerprint) and is added separately when saving.
  function currentFormSnapshot() {
    try {
      const payload = buildDemoRequestPayload();
      payload.destinationProvince = selectedProvince().code;
      payload.customerEmail = contactEmail();
      return JSON.stringify(payload);
    } catch (error) { return ''; }
  }

  function buildStorePayload(payload) {
    const province = selectedProvince();
    return Object.assign({}, payload, {
      destinationProvince: province.code,
      destinationProvinceName: province.name,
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
    const wanted = String(payload.preferredModel || '').trim().toLowerCase();
    let chosen = null;
    if (wanted && vehicles.length) {
      chosen = vehicles.find((v) => String(v.name || '').toLowerCase() === wanted || String(v.shortName || '').toLowerCase() === wanted) || null;
      if (!chosen) {
        chosen = vehicles.find((v) => {
          const name = String(v.name || '').toLowerCase();
          const short = String(v.shortName || '').toLowerCase();
          return (name && (wanted.includes(name) || name.includes(wanted))) || (short && wanted.includes(short));
        }) || null;
      }
    }
    if (!chosen && vehicles.length) chosen = vehicles[0];
    const noteBits = [payload.customerNote || ''];
    if (payload.preferredModel && chosen && payload.preferredModel !== chosen.name) {
      noteBits.push('รุ่นที่ลูกค้าสนใจเป็นพิเศษ: ' + payload.preferredModel);
    }
    if (payload.message) noteBits.push(payload.message);
    const province = selectedProvince();
    const body = {
      pickup: payload.pickup,
      return: payload.return,
      type: payload.type,
      pickupTime: '09:00',
      returnTime: '09:00',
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
    if (chosen) body.vehicleId = chosen.id;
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
    const model = modelInput.value.trim();
    const name = customerName ? customerName.value.trim() : '';
    const phone = customerPhone ? customerPhone.value.trim() : '';
    const email = contactEmail();
    const lineId = customerLine ? customerLine.value.trim() : '';
    const province = selectedProvince();
    const lines = [
      'สวัสดีค่ะ/ครับ ขอสอบถามรถว่าง SafewayCarRentals',
      'เช่า' + rentalLabel(selectedRentalType()),
      'รับรถ ' + thaiLongDate(pickup.value),
      'คืนรถ ' + thaiLongDate(returnDate.value),
      'จังหวัดปลายทาง: ' + province.name + ' (' + (province.zone === 'bangkok_vicinity' ? 'กรุงเทพฯ และปริมณฑลราคาเดียวกัน' : 'ต่างจังหวัด ราคาตามจังหวัด') + ')',
      model ? 'สนใจ/รายละเอียด: ' + model : 'ขอคำแนะนำรุ่นที่ว่าง',
      'รบกวนแจ้งค่าเช่า ค่ารับและส่ง และเงินประกันด้วยค่ะ/ครับ',
    ];
    if (name) lines.push('ชื่อผู้จอง: ' + name);
    if (phone) lines.push('เบอร์โทรติดต่อ: ' + phone);
    if (email) lines.push('อีเมล: ' + email);
    if (lineId) lines.push('LINE ID: ' + lineId);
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
    const hasProvince = Object.prototype.hasOwnProperty.call(payload, 'destinationProvince');
    const recordProvince = String(record.destinationProvince || 'bangkok');
    const hasEmail = Boolean(payload.customer && Object.prototype.hasOwnProperty.call(payload.customer, 'email'));
    return record.pickup === payload.pickup
      && record.return === payload.return
      && record.type === payload.type
      && (!hasProvince || recordProvince === String(payload.destinationProvince || 'bangkok'))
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
    } else {
      validateContactFields();
      if (!form.reportValidity()) return;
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

  function handleFormEdited() {
    updateSummary();
    if (preview.hidden) return;
    // Browsers can emit change/blur events without an actual edit; only clear the preview when
    // the request content truly changed (keeps save confirmations and LINE links visible).
    if (previewSnapshot && currentFormSnapshot() === previewSnapshot) return;
    hidePreview();
  }
  form.addEventListener('input', handleFormEdited);
  form.addEventListener('change', handleFormEdited);
  form.addEventListener('submit', (event) => showPreview(event));
  [customerName, customerPhone, customerEmail].forEach((field) => {
    if (!field) return;
    field.addEventListener('input', () => {
      field.setCustomValidity('');
      delete field.dataset.prefilled;
    });
  });
  if (customerLine) customerLine.addEventListener('input', () => { delete customerLine.dataset.prefilled; });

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

  const requestedModel = (params.get('model') || '').trim().slice(0, 100);
  if (requestedModel) {
    modelInput.value = requestedModel;
    prefilled = true;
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
  updateSummary();

  // If both dates arrived valid from the previous page, prepare the message straight away
  if (pickup.value && returnDate.value && pickup.value >= today && returnDate.value >= pickup.value) {
    showPreview(null, { auto: true });
  }
})();
