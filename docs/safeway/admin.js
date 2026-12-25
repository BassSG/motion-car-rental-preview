/* Safeway Car Rentals · Admin console (preview build, all data stays in this browser) */
(() => {
  const Store = window.SafewayStore;
  const root = document.documentElement;
  if (!Store) return;

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const esc = (value) => String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const TABS = ['overview', 'bookings', 'calendar', 'customers', 'documents', 'fleet', 'reports', 'admins', 'settings', 'line'];
  const TAB_TITLES = {
    overview: 'ภาพรวมร้าน',
    bookings: 'กล่องคำขอจอง',
    calendar: 'ปฏิทินรถว่าง',
    customers: 'ฐานข้อมูลลูกค้า',
    documents: 'ใบจองรถ & บิล',
    fleet: 'รถในร้าน',
    reports: 'วิเคราะห์ & รายงาน',
    admins: 'ทีมผู้ดูแล & สิทธิ์',
    settings: 'ตั้งค่าร้าน',
    line: 'ศูนย์ควบคุม LINE OA',
  };
  const VEHICLE_LIMIT = 20;
  const VEHICLE_PHOTO_FALLBACK = 'assets/drive-yaris.webp';
  const VEHICLE_PHOTO_BY_ID = {
    'v-yaris': 'assets/drive-yaris.webp',
    'corolla-cross': 'assets/drive-cross.webp',
    'v23': 'assets/drive-v23.webp',
    'jaecoo': 'assets/drive-jaecoo.webp',
    'aion-ut': 'assets/drive-aion.webp',
    'xpeng-l03': 'assets/safeway-car.jpg',
  };
  function vehicleImage(vOrId, fallbackName) {
    const v = typeof vOrId === 'object' && vOrId ? vOrId : getVehicle(vOrId);
    const id = String((v && v.id) || (typeof vOrId === 'string' ? vOrId : '')).toLowerCase();
    if (VEHICLE_PHOTO_BY_ID[id]) return VEHICLE_PHOTO_BY_ID[id];
    if (v && v.imageUrl && /^(assets\/|https?:\/\/)/i.test(String(v.imageUrl).trim()) && !/safeway-yaris-ativ\.jpg/i.test(String(v.imageUrl))) {
      return String(v.imageUrl).trim();
    }
    const name = String((v && v.name) || fallbackName || '').toLowerCase();
    if (name.includes('yaris')) return 'assets/drive-yaris.webp';
    if (name.includes('corolla') || name.includes('cross')) return 'assets/drive-cross.webp';
    if (name.includes('v23')) return 'assets/drive-v23.webp';
    if (name.includes('jaecoo') || name.includes('j5')) return 'assets/drive-jaecoo.webp';
    if (name.includes('aion')) return 'assets/drive-aion.webp';
    if (name.includes('xpeng') || name.includes('l03')) return 'assets/safeway-car.jpg';
    return VEHICLE_PHOTO_FALLBACK;
  }
  function isLiveConnected() {
    return Boolean(typeof lineState !== 'undefined' && lineState.bootstrap && lineState.bootstrap.ok);
  }
  function activeBookings() {
    const all = (state.db && Array.isArray(state.db.bookings)) ? state.db.bookings : [];
    if (isLiveConnected() && !state.showDemoInLive) {
      return all.filter((b) => b && (b.serverSynced || !b.demo));
    }
    return all;
  }
  function activeVehicles() {
    const all = (state.db && Array.isArray(state.db.vehicles)) ? state.db.vehicles : [];
    const real = all.filter((v) => v && !v.demo);
    if (real.length && (isLiveConnected() || state.publicFleetSynced) && !state.showDemoInLive) {
      return real;
    }
    return all;
  }
  const TYPE_LABEL = { daily: 'รายวัน', monthly: 'รายเดือน' };
  const UNIT_LABEL = { daily: 'วัน', monthly: 'เดือน' };
  const METHOD_LABEL = { '': '—', cash: 'เงินสด', transfer: 'โอนเงิน', other: 'อื่น ๆ' };
  const PAY_LABEL = { none: 'ไม่มียอดชำระ', unpaid: 'ยังไม่ชำระ', partial: 'ชำระบางส่วน', paid: 'ชำระแล้ว' };
  const DEPOSIT_LABEL = { none: 'ยังไม่รับเงินประกัน', held: 'ถือเงินประกันอยู่', returned: 'คืนเงินประกันแล้ว' };
  const VEHICLE_STATUS_LABEL = { ready: 'พร้อมให้เช่า', service: 'ซ่อมบำรุง', hidden: 'ปิดรับชั่วคราว' };

  const fmtDate = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  const fmtDateLong = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const fmtMonth = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const fmtWeekday = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', weekday: 'short' });
  const fmtDateTime = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  const fmtTodayLong = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  function thaiDate(iso) { return Store.isIso(iso) ? fmtDate.format(new Date(iso + 'T00:00:00Z')) : '—'; }
  function thaiDateLong(iso) { return Store.isIso(iso) ? fmtDateLong.format(new Date(iso + 'T00:00:00Z')) : '—'; }
  function thaiMonth(ym) { return fmtMonth.format(new Date(ym + '-01T00:00:00Z')); }
  function thaiDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '—' : fmtDateTime.format(d);
  }
  function formatMinutes(mins) {
    const n = Math.max(0, Math.round(mins || 0));
    const h = Math.floor(n / 60);
    const m = n % 60;
    return h ? `${h} ชม. ${m} นาที` : `${m} นาที`;
  }
  function timeRange(b) {
    if (!b || !Store.isIso(b.pickup)) return 'ยังไม่ระบุวัน';
    const start = thaiDate(b.pickup) + (b.pickupTime ? ' ' + b.pickupTime : '');
    const endIso = b.return || b.pickup;
    const end = thaiDate(endIso) + (b.returnTime ? ' ' + b.returnTime : '');
    return start + ' → ' + end;
  }
  function dateRange(b) {
    if (!Store.isIso(b.pickup)) return 'ยังไม่ระบุวัน';
    const end = b.return || b.pickup;
    const times = b.pickupTime || b.returnTime ? ` · ${b.pickupTime || '00:00'} → ${b.returnTime || '00:00'} (ไทย)` : '';
    return thaiDate(b.pickup) + ' → ' + thaiDate(end) + times + ' · ' + Store.rentalDays(b) + ' ' + (b.type === 'monthly' ? 'วัน (คิดรายเดือน)' : 'วัน');
  }
  function money(v) { return Store.money(v); }
  function payState(b) { return Store.paymentState(b); }
  function payBadge(b) {
    const s = payState(b);
    const cls = s === 'paid' ? 'paid' : s === 'partial' ? 'partial' : s === 'unpaid' ? 'unpaid' : 'none';
    return `<span class="admin-chip admin-chip--pay-${cls}">${PAY_LABEL[s]}</span>`;
  }
  function statusBadge(b) {
    const meta = Store.STATUS[b.status] || Store.STATUS.new;
    return `<span class="st-badge st-${meta.tone}"><i class="st-dot st-dot--${meta.tone}"></i>${meta.label}</span>`;
  }
  function demoBadge(b) { return b.demo ? '<span class="admin-chip admin-chip--demo">ตัวอย่าง</span>' : ''; }
  function sourceBadge(b) { return `<span class="admin-chip admin-chip--source">${esc(Store.SOURCES[b.source] || b.source || '—')}</span>`; }

  function bookingWorkflowInfo(b) {
    const status = String((b && b.status) || 'new').toLowerCase();
    const serverStep = String((b && (b.workflowStep || b.currentStep)) || '').toLowerCase();
    let key = ['pending', 'deposit', 'deposit_review', 'sign', 'documents', 'handover', 'returned', 'cancelled'].includes(serverStep) ? serverStep : '';
    if (!key) {
      if (status === 'cancelled') key = 'cancelled';
      else if (status === 'returned') key = 'returned';
      else if (status === 'picked_up') key = 'handover';
      else if (status !== 'confirmed') key = 'pending';
      else {
        const deposit = Math.max(0, Number(b.bookingDepositAmount) || 0);
        const depositStatus = String(b.depositStatus || 'none');
        if (deposit > 0 && depositStatus !== 'confirmed') key = depositStatus === 'review' ? 'deposit_review' : 'deposit';
        else if (!b.contractSignedAt) key = 'sign';
        else key = 'documents';
      }
    }
    const docs = Array.isArray(b.documents) ? b.documents : [];
    const hasInvoice = docs.some((d) => d && d.docType === 'invoice') || Boolean(b.invoiceIssuedAt) || Boolean(b.docs && b.docs.versions && Array.isArray(b.docs.versions.invoice) && b.docs.versions.invoice.length);
    const map = {
      pending: { stepNumber: 0, label: 'ขั้น 0 · รออนุมัติคำขอ' },
      deposit: { stepNumber: 1, label: 'ขั้น 1/3 รอโอนมัดจำ' },
      deposit_review: { stepNumber: 1, label: 'ขั้น 1/3 รอตรวจสอบสลิป' },
      sign: { stepNumber: 2, label: 'ขั้น 2/3 รอเซ็นสัญญา' },
      documents: { stepNumber: 3, label: hasInvoice ? 'ขั้น 3/3 เซ็นแล้ว · ออกใบแจ้งหนี้แล้ว' : 'ขั้น 3/3 เซ็นแล้ว · รอออกใบแจ้งหนี้' },
      handover: { stepNumber: 3, label: 'ขั้น 3/3 ครบแล้ว · กำลังเช่า' },
      returned: { stepNumber: 3, label: 'ขั้น 3/3 ครบแล้ว · คืนรถแล้ว' },
      cancelled: { stepNumber: 0, label: 'ยกเลิกแล้ว' },
    };
    return { key, ...(map[key] || map.pending) };
  }

  function workflowBadge(b) {
    const info = bookingWorkflowInfo(b);
    return `<span class="admin-chip admin-chip--step admin-chip--step-${esc(info.key)}" data-workflow-badge="${esc(info.key)}">${esc(info.label)}</span>`;
  }

  const state = {
    db: Store.load(),
    tab: 'overview',
    filters: { q: '', status: 'all', source: 'all', sort: 'newest' },
    customerFilter: 'all',
    customerQuery: '',
    docFilter: 'all',
    docQuery: '',
    alertsExpanded: false,
    showDemoInLive: false,
    publicFleetSynced: false,
    publicFleetLoading: false,
    publicConfig: null,
    auth: { verified: false, status: 'checking', error: '', lineName: '' },
    roles: { loading: false, loaded: false, error: '', data: null, search: '' },
    calMonth: Store.todayIso().slice(0, 7),
    reportMonth: Store.todayIso().slice(0, 7),
    doc: { bookingId: '', type: 'invoice', versionId: '' },
    openBookingId: '',
    editBookingId: '',
    reopenDetailAfterEdit: false,
    editVehicleId: '',
    closureVehicleId: '',
    confirmResolver: null,
    pendingDeepLinkRef: '',
    started: false,
  };

  const DRAFT = {
    manual: 'safeway-draft-manual-v1',
    settings: 'safeway-draft-settings-v1',
    payment: 'safeway-draft-payment-v1',
    note: 'safeway-draft-note-v1',
  };
  function readDraft(key) {
    try {
      const raw = window.localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (error) { return null; }
  }
  function writeDraft(key, value) {
    try {
      if (value == null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {}
  }
  function formValues(form) {
    const out = {};
    if (!form || !form.elements) return out;
    Array.from(form.elements).forEach((el) => {
      if (!el.name || el.type === 'file' || el.type === 'submit' || el.type === 'button') return;
      out[el.name] = el.type === 'checkbox' || el.type === 'radio' ? String(el.checked) : el.value;
    });
    return out;
  }
  function applyFormValues(form, values) {
    if (!form || !values) return;
    Object.entries(values).forEach(([name, value]) => {
      const el = form.elements[name];
      if (!el) return;
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = String(value) === 'true';
      else el.value = value;
    });
  }

  const el = {
    gate: $('#admin-gate'),
    app: $('#admin-app'),
    toast: $('#admin-toast'),
    side: $('#studio-side'),
    backdrop: $('#studio-backdrop'),
    menuBtn: $('#studio-menu-btn'),
    connectDialog: $('#connect-dialog'),
    connectBody: $('#connect-dialog-body'),
    customerDialog: $('#customer-dialog'),
    customerBody: $('#customer-dialog-body'),
    bookingDialog: $('#booking-dialog'),
    bookingBody: $('#booking-dialog-body'),
    manualDialog: $('#manual-dialog'),
    manualBody: $('#manual-form-body'),
    manualTitle: $('#manual-dialog-title'),
    vehicleDialog: $('#vehicle-dialog'),
    vehicleBody: $('#vehicle-form-body'),
    vehicleTitle: $('#vehicle-dialog-title'),
    docDialog: $('#doc-dialog'),
    docBody: $('#doc-body'),
    docTitle: $('#doc-dialog-title'),
    confirmDialog: $('#confirm-dialog'),
    confirmTitle: $('#confirm-title'),
    confirmMessage: $('#confirm-message'),
    confirmOk: $('#confirm-ok'),
    confirmCancel: $('#confirm-cancel'),
    imageDialog: $('#image-preview-dialog'),
    imageTitle: $('#image-preview-title'),
    imageImg: $('#image-preview-img'),
    imageFallback: $('#image-preview-fallback'),
    imageMeta: $('#image-preview-meta'),
    imageOpen: $('#image-preview-open'),
  };

  // ---------- dialogs / toast / confirm ----------
  function openDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }
  function clearImagePreview() {
    if (el.imageImg) { el.imageImg.hidden = true; el.imageImg.removeAttribute('src'); el.imageImg.onload = null; el.imageImg.onerror = null; }
    if (el.imageFallback) el.imageFallback.hidden = true;
    if (el.imageOpen) el.imageOpen.removeAttribute('href');
  }
  function closeDialog(dialog) {
    if (!dialog) return;
    if (dialog === el.imageDialog) clearImagePreview();
    if (dialog === el.bookingDialog) teardownLessorPad();
    if (typeof dialog.close === 'function') {
      if (dialog.open) dialog.close();
    } else {
      dialog.removeAttribute('open');
    }
  }

  function openImagePreview(url, title, meta) {
    const safeUrl = /^https?:\/\//i.test(String(url || '').trim()) ? String(url).trim() : '';
    if (!safeUrl || !el.imageDialog) {
      if (safeUrl) window.open(safeUrl, '_blank', 'noopener,noreferrer');
      else toast('ไม่มีลิงก์รูปให้เปิดดู');
      return;
    }
    if (el.imageTitle) el.imageTitle.textContent = title || 'ภาพเอกสารลูกค้า';
    if (el.imageMeta) el.imageMeta.textContent = meta || '';
    if (el.imageImg) {
      el.imageImg.hidden = true;
      el.imageImg.alt = title || 'ภาพเอกสารลูกค้า';
      el.imageImg.referrerPolicy = 'no-referrer';
    }
    if (el.imageFallback) el.imageFallback.hidden = true;
    if (el.imageOpen) el.imageOpen.href = safeUrl;
    if (el.imageImg) {
      el.imageImg.onload = () => { if (el.imageImg) el.imageImg.hidden = false; if (el.imageFallback) el.imageFallback.hidden = true; };
      el.imageImg.onerror = () => { if (el.imageImg) el.imageImg.hidden = true; if (el.imageFallback) el.imageFallback.hidden = false; };
      el.imageImg.src = safeUrl;
    }
    openDialog(el.imageDialog);
  }

  let toastTimer = 0;
  function toast(message) {
    if (!el.toast) return;
    el.toast.textContent = message;
    el.toast.hidden = false;
    el.toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      el.toast.classList.remove('is-visible');
      toastTimer = window.setTimeout(() => { if (!el.toast.classList.contains('is-visible')) el.toast.hidden = true; }, 250);
    }, 3400);
  }

  function askConfirm(options) {
    const opts = options || {};
    return new Promise((resolve) => {
      state.confirmResolver = resolve;
      el.confirmTitle.textContent = opts.title || 'ยืนยันการทำรายการ';
      el.confirmMessage.textContent = opts.message || '';
      el.confirmOk.textContent = opts.okLabel || 'ยืนยัน';
      el.confirmOk.classList.toggle('btn-gold', !opts.danger);
      el.confirmOk.classList.toggle('btn-danger', Boolean(opts.danger));
      openDialog(el.confirmDialog);
      try { el.confirmCancel.focus(); } catch (error) {}
    });
  }
  function finishConfirm(value) {
    const resolve = state.confirmResolver;
    state.confirmResolver = null;
    closeDialog(el.confirmDialog);
    if (resolve) resolve(Boolean(value));
  }

  function getVehicle(id) {
    return (state.db.vehicles || []).find((v) => v.id === id) || null;
  }
  function currentProvincePricing() {
    const settings = state.db && state.db.settings ? state.db.settings : {};
    return Store.normalizeProvincePricing(settings.provincePricing);
  }

  function vehicleBaseRateFor(vehicle, type) {
    if (!vehicle) return 0;
    if (type === 'monthly') return Math.max(0, Number(vehicle.monthlyRate) || 0);
    return Math.max(0, Number(vehicle.dailyRate) || 0);
  }

  function vehicleRateFor(vehicle, type, provinceCode) {
    if (!vehicle) return 0;
    const base = vehicleBaseRateFor(vehicle, type);
    const code = Store.normalizeProvinceCode(provinceCode || 'bangkok') || 'bangkok';
    return Store.provinceRate(base, code, currentProvincePricing());
  }

  function provinceOptionsHtml(selected) {
    const active = Store.normalizeProvinceCode(selected || 'bangkok') || 'bangkok';
    const groups = [
      ['กรุงเทพฯ และปริมณฑล (ราคาเดียวกัน)', Store.PROVINCES.filter((p) => p.zone === 'bangkok_vicinity')],
      ['ภาคกลาง (ต่างจังหวัด)', Store.PROVINCES.filter((p) => p.zone === 'upcountry' && p.region === 'central')],
      ['ภาคตะวันออก', Store.PROVINCES.filter((p) => p.region === 'east')],
      ['ภาคตะวันตก', Store.PROVINCES.filter((p) => p.region === 'west')],
      ['ภาคตะวันออกเฉียงเหนือ', Store.PROVINCES.filter((p) => p.region === 'northeast')],
      ['ภาคเหนือ', Store.PROVINCES.filter((p) => p.region === 'north')],
      ['ภาคใต้', Store.PROVINCES.filter((p) => p.region === 'south')],
    ];
    return groups.map(([label, list]) => `<optgroup label="${esc(label)}">${list.map((p) => `<option value="${esc(p.code)}"${p.code === active ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>`).join('');
  }

  function provincePricingEditorHtml(pricing) {
    const list = Store.listProvinces(pricing);
    const byCode = Object.fromEntries(list.map((p) => [p.code, p]));
    const exampleVehicle = (state.db.vehicles || []).find((v) => v && v.status === 'ready' && vehicleBaseRateFor(v, 'daily') > 0) || null;
    const base = exampleVehicle ? vehicleBaseRateFor(exampleVehicle, 'daily') : 1500;
    const exampleText = (code) => `${exampleVehicle ? 'เช่น ' + exampleVehicle.name + ' ' : ''}≈ ${money(Store.round2(base * (byCode[code] ? byCode[code].multiplier : 1)))} บาท/วัน`;
    const fieldHtml = (key, label, code, multiplier) => `<label class="admin-field admin-province-field">
      <span>${esc(label)}</span>
      <span class="admin-province-input"><em>×</em><input name="provincePrice_${esc(key)}" data-province-price="${esc(key)}" type="number" min="0.10" max="10" step="0.01" inputmode="decimal" value="${esc(Number(multiplier).toFixed(2))}" aria-label="ตัวคูณราคาปลายทาง ${esc(label)}"></span>
      <small>${esc(exampleText(code))}</small>
    </label>`;
    const vicinityCode = 'bangkok';
    const shared = fieldHtml('bangkok_vicinity', 'กรุงเทพฯ และปริมณฑล (กรุงเทพฯ นนทบุรี ปทุมธานี สมุทรปราการ สมุทรสาคร นครปฐม)', vicinityCode, byCode[vicinityCode].multiplier);
    const regions = [
      ['central', 'ภาคกลาง (นอกปริมณฑล)'],
      ['east', 'ภาคตะวันออก'],
      ['west', 'ภาคตะวันตก'],
      ['northeast', 'ภาคตะวันออกเฉียงเหนือ'],
      ['north', 'ภาคเหนือ'],
      ['south', 'ภาคใต้'],
    ];
    const groups = regions.map(([region, label]) => {
      const items = list.filter((p) => p.zone === 'upcountry' && p.region === region);
      return `<div class="admin-province-region"><h4>${esc(label)} <span>${items.length} จังหวัด</span></h4><div class="admin-province-grid">${items.map((p) => fieldHtml(p.code, p.name, p.code, p.multiplier)).join('')}</div></div>`;
    }).join('');
    return `<div class="admin-province-editor">
      <div class="admin-province-shared"><h3>กรุงเทพฯ และปริมณฑล · ราคาเดียวกันทั้งโซน</h3><div class="admin-province-grid admin-province-grid--shared">${shared}</div></div>
      <details class="admin-province-details">
        <summary>ตั้งราคาต่างจังหวัดรายจังหวัด (${Store.UPCOUNTRY_CODES.length} จังหวัด) <span>แตะเพื่อเปิด/ปิด</span></summary>
        <div class="admin-province-groups">${groups}</div>
      </details>
      <p class="admin-province-note">ตัวคูณราคาปลายทางจะคูณกับค่าเช่าพื้นฐานของรถแต่ละคัน — ${exampleVehicle ? esc(exampleVehicle.name) + ' ' + money(base) + ' บาท/วัน × 1.20 = ' + money(Store.round2(base * 1.2)) + ' บาท/วัน' : 'ค่าเริ่มต้นเป็นตัวอย่าง ปรับทุกจังหวัดก่อนเปิดใช้จริง'} · ค่าเริ่มต้นเป็นราคาตัวอย่าง ปรับได้ทุกจังหวัด</p>
    </div>`;
  }

  function collectProvincePricingFromForm(form) {
    const raw = {};
    const shared = form.elements['provincePrice_bangkok_vicinity'];
    if (shared) raw.bangkok_vicinity = shared.value;
    Store.UPCOUNTRY_CODES.forEach((code) => {
      const input = form.elements['provincePrice_' + code];
      if (input) raw[code] = input.value;
    });
    return Store.validateProvincePricingInput(raw);
  }

  function rateRequiredMessage(type, vehicle) {
    if (type === 'monthly') return `ยังไม่ได้ระบุค่าเช่ารายเดือนที่ตกลง${vehicle ? ' ของ ' + vehicle.name : ''} — กด “แก้ไขการจอง” แล้วกรอกราคาต่อเดือนก่อนยืนยัน (ห้ามใช้ราคารายวันแทน)`;
    return 'ยังไม่ได้ระบุค่าเช่าที่ตกลง — กด “แก้ไขการจอง” แล้วกรอกราคาต่อหน่วยก่อนยืนยัน';
  }
  function vehicleLabel(id) {
    const v = getVehicle(id);
    return v ? v.name : '';
  }
  function bookingById(id) {
    return (state.db.bookings || []).find((b) => b.id === id) || null;
  }
  function saveDb(message) {
    const ok = Store.save(state.db);
    if (!ok) {
      toast((message ? message + ' · ' : '') + 'บันทึกในเครื่องไม่สำเร็จ กรุณาตรวจพื้นที่ว่างแล้วลองใหม่');
      return false;
    }
    renderAll();
    if (message) toast(message);
    return true;
  }

  // ---------- role gate ----------
  function syncRoleSwitchButtons() {
    $$('[data-role-set]').forEach((button) => {
      const active = button.dataset.roleSet === root.dataset.role;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
    });
  }

  function findBookingByRefOrId(ref) {
    const wanted = String(ref || '').trim();
    if (!wanted) return null;
    const list = state.db.bookings || [];
    return list.find((b) => b && b.serverSynced && (String(b.serverRef || '') === wanted || String(b.ref) === wanted || String(b.id) === wanted))
      || list.find((b) => b && (String(b.ref) === wanted || String(b.id) === wanted))
      || null;
  }

  // LINE OA admin buttons open admin.html?ref=...&ak=<signed token>. line-sync.js strips ak from
  // the URL into sessionStorage and exposes hadAdminToken; only then does Admin unlock itself.
  function openDeepLinkedBooking() {
    try {
      const sp = new URLSearchParams(location.search);
      const ref = String(sp.get('ref') || '').trim();
      const modal = String(sp.get('modal') || '').trim().toLowerCase();
      if (modal) state.pendingDeepLinkModal = modal;
      if (!ref) return;
      const found = findBookingByRefOrId(ref);
      try { history.replaceState(null, '', location.pathname + location.search + '#bookings'); } catch (error) { /* ignore */ }
      applyTab('bookings');
      if (found) {
        state.pendingDeepLinkRef = '';
        openBooking(found.id);
        return;
      }
      state.pendingDeepLinkRef = ref;
      if (LineBridge && LineBridge.enabled && LineBridge.hasAdminKey()) {
        toast('กำลังซิงก์รายการ ' + ref + ' จากเซิร์ฟเวอร์ LINE OA…');
      } else {
        toast('ไม่พบรายการ ' + ref + ' ในเครื่องนี้ — กดซิงก์ข้อมูลจากเซิร์ฟเวอร์ในแท็บ LINE OA');
      }
    } catch (error) { /* ignore malformed URLs */ }
  }

  function renderAuthGate() {
    const statusBox = $('#admin-gate-status');
    const loginBtn = $('#gate-line-login-btn');
    const switchBtn = $('#gate-switch-line-btn');
    if (!statusBox) return;
    const status = state.auth.status;
    if (status === 'checking') {
      statusBox.innerHTML = `
        <span class="studio-gate-badge is-lock">กำลังยืนยันสิทธิ์</span>
        <h1 class="studio-gate-title">กำลังตรวจสอบสิทธิ์ผู้ดูแล…</h1>
        <p class="studio-gate-sub">ระบบกำลังตรวจสอบบัญชี LINE ของคุณกับฐานข้อมูลผู้ดูแลร้าน Safeway</p>`;
      if (loginBtn) loginBtn.disabled = true;
      if (switchBtn) switchBtn.hidden = true;
      return;
    }
    if (loginBtn) loginBtn.disabled = false;
    if (status === 'forbidden') {
      const who = state.auth.lineName ? `บัญชี LINE: <strong>${esc(state.auth.lineName)}</strong>` : 'บัญชี LINE ที่ใช้งานอยู่';
      statusBox.innerHTML = `
        <span class="studio-gate-badge is-danger">ไม่มีสิทธิ์เข้าใช้งานหลังบ้าน</span>
        <h1 class="studio-gate-title">จำกัดสิทธิ์เฉพาะผู้ดูแลร้านเท่านั้น</h1>
        <p class="studio-gate-sub">${who} ยังไม่ได้รับแต่งตั้งเป็นผู้ดูแลร้าน Safeway แม้มีลิงก์ตรงก็ไม่สามารถเข้าถึงหน้าหลังบ้านได้</p>
        <div class="studio-gate-alert">${esc(state.auth.error || 'กรุณาให้ Admin ผู้สูงสุดแต่งตั้งสิทธิ์จากรายชื่อ LINE ก่อนเข้าใช้งาน หรือสลับเป็นบัญชี LINE ที่มีสิทธิ์')}</div>`;
      if (switchBtn) switchBtn.hidden = false;
      return;
    }
    const errHtml = state.auth.error ? `<div class="studio-gate-alert">${esc(state.auth.error)}</div>` : '';
    statusBox.innerHTML = `
      <span class="studio-gate-badge is-lock">ระบบล็อกสิทธิ์ด้วย LINE</span>
      <h1 class="studio-gate-title">เข้าสู่หลังบ้านผู้ดูแลร้าน</h1>
      <p class="studio-gate-sub">กรุณายืนยันตัวตนด้วยบัญชี LINE ที่ได้รับสิทธิ์ Admin หรือ Admin ผู้สูงสุด หากเป็นบัญชีอื่นจะไม่สามารถเข้าถึงข้อมูลหลังบ้านได้</p>
      ${errHtml}`;
    if (switchBtn) switchBtn.hidden = true;
  }

  function lockAdminGate(status, error = '', lineName = '') {
    state.auth.verified = false;
    state.auth.status = status || 'prompt';
    state.auth.error = String(error || '');
    state.auth.lineName = String(lineName || '');
    root.dataset.role = 'locked';
    if (el.gate) el.gate.hidden = false;
    if (el.app) el.app.hidden = true;
    renderAuthGate();
  }

  function unlockAdminApp() {
    state.auth.verified = true;
    state.auth.status = 'verified';
    state.auth.error = '';
    root.dataset.role = 'admin';
    applyRoleVisibility();
  }

  function applyRoleVisibility() {
    const isAdmin = Boolean(state.auth.verified);
    root.dataset.role = isAdmin ? 'admin' : 'locked';
    if (el.gate) el.gate.hidden = isAdmin;
    if (el.app) el.app.hidden = !isAdmin;
    if (!isAdmin) {
      renderAuthGate();
      return;
    }
    if (!state.started) {
      state.started = true;
      state.db = reloadDbFromStore();
      initHash();
      renderAll();
      openDeepLinkedBooking();
    } else {
      state.db = reloadDbFromStore();
      renderAll();
    }
    if (typeof maybeAutoSyncLineHub === 'function') maybeAutoSyncLineHub();
  }

  async function bootAdminAuth() {
    lockAdminGate('checking');
    if (!LineBridge || !LineBridge.enabled) {
      lockAdminGate('prompt', 'กรุณาเปิดหน้านี้ผ่านเว็บ HTTPS ของร้านเพื่อยืนยันตัวตนผู้ดูแลด้วย LINE');
      return;
    }
    try { await LineBridge.ready; } catch (error) {}

    if (LineBridge.hasAdminKey()) {
      const ok = await syncLineHub({ manual: false, fromGate: true });
      if (ok && isLiveConnected()) {
        unlockAdminApp();
        return;
      }
      LineBridge.clearAdminKey();
    }

    const silent = await LineBridge.loginAdminWithLine({ interactive: false });
    if (silent && silent.ok) {
      const ok = await syncLineHub({ manual: false, fromGate: true });
      if (ok && isLiveConnected()) {
        unlockAdminApp();
        return;
      }
    }
    if (silent && silent.code === 'ADMIN_FORBIDDEN') {
      const sess = LineBridge.getSession ? LineBridge.getSession() : null;
      lockAdminGate('forbidden', silent.error, sess && sess.customer ? sess.customer.displayName : '');
      return;
    }
    lockAdminGate('prompt', '');
  }

  async function handleSwitchLineAccount() {
    if (!LineBridge) return;
    LineBridge.clearAdminKey();
    if (LineBridge.clearSession) LineBridge.clearSession();
    try {
      const liff = window.liff;
      if (liff && typeof liff.isLoggedIn === 'function' && liff.isLoggedIn() && !(typeof liff.isInClient === 'function' && liff.isInClient())) {
        if (typeof liff.logout === 'function') liff.logout();
      }
    } catch (error) {}
    await handleLineAdminLogin(true);
  }

  function setMobileDrawer(open) {
    const isOpen = Boolean(open);
    if (el.side) el.side.classList.toggle('is-open', isOpen);
    if (el.backdrop) el.backdrop.hidden = !isOpen;
    if (el.menuBtn) el.menuBtn.setAttribute('aria-expanded', String(isOpen));
  }

  function applyPublicConfigToDb(db, cfg) {
    if (!db || !cfg || !cfg.ok || !Array.isArray(cfg.vehicles)) return false;
    const liveVehicles = cfg.vehicles.filter((v) => v && v.demo === false);
    if (!liveVehicles.length) return false;
    db.vehicles = Array.isArray(db.vehicles) ? db.vehicles : [];
    liveVehicles.forEach((raw) => {
      const vid = String(raw.id || '').trim();
      if (!vid) return;
      const idx = db.vehicles.findIndex((v) => v && String(v.id) === vid);
      const mapped = workerVehicleToLocal(raw, idx >= 0 ? db.vehicles[idx] : null);
      if (idx >= 0) db.vehicles[idx] = mapped;
      else db.vehicles.push(mapped);
    });
    if (cfg.lineId && db.settings && (!db.settings.lineId || db.settings.lineId === '@safeway789')) {
      db.settings.lineId = String(cfg.lineId);
    }
    return true;
  }

  function reloadDbFromStore() {
    const db = Store.load();
    if (state.publicConfig) applyPublicConfigToDb(db, state.publicConfig);
    return db;
  }

  async function syncPublicFleet() {
    if (!LineBridge || !LineBridge.enabled) return;
    if (state.publicConfig) {
      applyPublicConfigToDb(state.db, state.publicConfig);
      state.publicFleetSynced = true;
      return;
    }
    if (state.publicFleetLoading) return;
    state.publicFleetLoading = true;
    try {
      const cfg = await LineBridge.loadConfig();
      if (!cfg || !cfg.ok || !Array.isArray(cfg.vehicles)) return;
      state.publicConfig = cfg;
      if (!applyPublicConfigToDb(state.db, cfg)) return;
      state.publicFleetSynced = true;
      if (state.started) renderAll();
    } catch (error) { /* keep local fallback silently */ }
    finally {
      state.publicFleetLoading = false;
    }
  }

  function currentAdminInfo() {
    const fromBoot = lineState.bootstrap && lineState.bootstrap.currentAdmin ? lineState.bootstrap.currentAdmin : null;
    const fromRoles = state.roles.data && state.roles.data.currentAdmin ? state.roles.data.currentAdmin : null;
    const fromProfile = LineBridge && typeof LineBridge.getAdminProfile === 'function' ? LineBridge.getAdminProfile() : null;
    const src = fromRoles || fromBoot || fromProfile || {};
    const role = src.role === 'super_admin' || src.isSuperAdmin ? 'super_admin' : 'admin';
    return {
      lineUserId: String(src.lineUserId || ''),
      lineUserIdMasked: String(src.lineUserIdMasked || ''),
      displayName: String(src.displayName || 'ผู้ดูแลร้าน'),
      pictureUrl: String(src.pictureUrl || ''),
      role,
      isSuperAdmin: role === 'super_admin',
      method: String(src.method || ''),
    };
  }

  function updateChromeStatus() {
    const live = isLiveConnected();
    const adminInfo = currentAdminInfo();
    const pill = $('#studio-conn-pill');
    const connTitle = $('#studio-conn-title');
    const connSub = $('#studio-conn-sub');
    const syncMeta = $('#studio-sync-meta');
    const liveBtnLabel = $('#studio-live-btn-label');
    const pageTitle = $('#studio-page-title');
    const banner = $('#studio-live-banner');

    if (pageTitle) pageTitle.textContent = TAB_TITLES[state.tab] || 'ภาพรวมร้าน';
    if (pill) {
      pill.classList.toggle('is-live', live);
      pill.classList.toggle('is-demo', !live);
    }
    if (connTitle) {
      connTitle.textContent = live
        ? (adminInfo.isSuperAdmin ? '★ Admin ผู้สูงสุด' : 'ผู้ดูแลร้าน (Admin)')
        : 'โหมดตัวอย่าง';
    }
    if (connSub) {
      if (live) {
        connSub.textContent = (adminInfo.displayName ? adminInfo.displayName + ' · ' : '')
          + (lineState.lastSyncAt ? 'ซิงก์ ' + thaiDateTime(lineState.lastSyncAt) : 'ออนไลน์');
      } else {
        connSub.textContent = 'คลิกเชื่อมต่อ LINE แอดมิน';
      }
    }
    if (syncMeta) {
      syncMeta.textContent = live
        ? `ข้อมูลจริงจากเซิร์ฟเวอร์ · อัปเดต ${lineState.lastSyncAt ? thaiDateTime(lineState.lastSyncAt) : 'ล่าสุด'}`
        : `${fmtTodayLong.format(new Date())} · กำลังแสดงข้อมูลตัวอย่าง`;
    }
    if (liveBtnLabel) liveBtnLabel.textContent = live ? 'ซิงก์ล่าสุด' : 'เชื่อมต่อข้อมูลจริง';

    if (banner) {
      if (live) {
        banner.hidden = true;
        banner.innerHTML = '';
      } else {
        banner.hidden = false;
        banner.innerHTML = `
          <div class="studio-live-banner-copy">
            <strong>กำลังแสดงข้อมูลตัวอย่างในเครื่อง — เชื่อมต่อเพื่อดึงข้อมูลลูกค้าและคิวจริงทั้งหมด</strong>
            <span>เข้าสู่ระบบด้วย LINE แอดมินของร้าน (1 คลิก) หรือใส่ Admin API Key เพื่อดึงรายการจอง สลิป ลูกค้า LINE และรายงานสด</span>
          </div>
          <div class="studio-live-banner-actions">
            <button type="button" class="studio-btn studio-btn--line studio-btn--sm" data-action="line-admin-login">เข้าสู่ระบบแอดมินด้วย LINE</button>
            <button type="button" class="studio-btn studio-btn--ghost studio-btn--sm" data-open-connect>ใช้ Admin Key</button>
          </div>`;
      }
    }
  }

  function renderConnectDialog() {
    if (!el.connectBody) return;
    const live = isLiveConnected();
    const adminProfile = LineBridge && typeof LineBridge.getAdminProfile === 'function' ? LineBridge.getAdminProfile() : null;
    const liveCount = live ? (lineState.bootstrap.bookings || []).length : 0;
    const custCount = live ? (lineState.bootstrap.customers || []).length : 0;
    const msg = lineState.message ? `<div class="line-hub-message is-${esc(lineState.messageTone || 'info')}">${esc(lineState.message)}</div>` : '';

    if (live) {
      el.connectBody.innerHTML = `
        <div class="studio-connect-stack">
          ${msg}
          <div class="studio-connect-box">
            <h3>สถานะ: เชื่อมต่อข้อมูลจริงแล้ว</h3>
            <p>${adminProfile ? `ผู้ดูแล: <strong>${esc(adminProfile.displayName)}</strong> · ` : ''}ดึงรายการจองจริง <strong>${liveCount}</strong> รายการ และฐานลูกค้า LINE <strong>${custCount}</strong> ราย · อัปเดตล่าสุด ${esc(lineState.lastSyncAt ? thaiDateTime(lineState.lastSyncAt) : 'เมื่อสักครู่')}</p>
            <label class="admin-check-row" style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer">
              <input type="checkbox" id="studio-toggle-demo" ${state.showDemoInLive ? 'checked' : ''}>
              <span>แสดงข้อมูลตัวอย่างในเครื่องร่วมกับข้อมูลจริง</span>
            </label>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="studio-btn studio-btn--gold studio-btn--sm" data-action="sync-now">ซิงก์ข้อมูลล่าสุดทันที</button>
              <button type="button" class="studio-btn studio-btn--ghost studio-btn--sm" data-action="disconnect-live">ออกจากระบบ / ล้างคีย์</button>
            </div>
          </div>
        </div>`;
      return;
    }

    el.connectBody.innerHTML = `
      <div class="studio-connect-stack">
        ${msg}
        <div class="studio-connect-box">
          <h3>1. เข้าสู่ระบบแอดมินด้วย LINE (แนะนำ)</h3>
          <p>ระบบจะตรวจสอบบัญชี LINE ของคุณกับรายชื่อผู้ดูแลร้านที่ตั้งค่าไว้ แล้วดึงข้อมูลลูกค้า รายการจอง สลิป และรายงานจริงทั้งหมดอัตโนมัติโดยไม่ต้องพิมพ์คีย์</p>
          <div>
            <button type="button" class="studio-btn studio-btn--line" data-action="line-admin-login">เข้าสู่ระบบแอดมินด้วย LINE</button>
          </div>
        </div>
        <form class="studio-connect-box" id="studio-key-form" novalidate>
          <h3>2. เชื่อมต่อด้วย Admin API Key</h3>
          <p>สำหรับผู้ดูแลที่ถือคีย์เซิร์ฟเวอร์ (คีย์เก็บเฉพาะในเบราว์เซอร์นี้เท่านั้น ไม่แสดงซ้ำบนหน้าจอ)</p>
          <label class="admin-field">
            <span>Admin API Key</span>
            <input type="password" name="adminKey" autocomplete="off" placeholder="วาง Admin API Key ที่นี่">
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer">
            <input type="checkbox" name="remember" checked>
            <span>จดจำไว้ในเครื่องนี้ (ไม่ต้องกรอกซ้ำตอนเปิดรอบหน้า)</span>
          </label>
          <div>
            <button type="submit" class="studio-btn studio-btn--gold studio-btn--sm">บันทึกคีย์และดึงข้อมูลจริง</button>
          </div>
        </form>
      </div>`;
  }

  function openConnectDialog() {
    renderConnectDialog();
    openDialog(el.connectDialog);
  }

  async function handleLineAdminLogin(interactive) {
    if (!LineBridge || typeof LineBridge.loginAdminWithLine !== 'function') {
      toast('ไม่พบโมดูลเชื่อมต่อ LINE');
      return false;
    }
    if (interactive) toast('กำลังยืนยันสิทธิ์แอดมินผ่าน LINE…');
    const res = await LineBridge.loginAdminWithLine({ interactive: Boolean(interactive) });
    if (res && res.redirecting) return true;
    if (res && res.ok) {
      const synced = await syncLineHub({ manual: Boolean(interactive), fromGate: !state.auth.verified });
      if (synced && isLiveConnected()) {
        if (!state.auth.verified) unlockAdminApp();
        if (el.connectDialog && el.connectDialog.open) closeDialog(el.connectDialog);
        return true;
      }
      if (!state.auth.verified) lockAdminGate('prompt', lineState.message || 'ซิงก์ข้อมูลผู้ดูแลไม่สำเร็จ กรุณาลองใหม่');
      return false;
    }
    if (res && res.code === 'ADMIN_FORBIDDEN') {
      const sess = LineBridge.getSession ? LineBridge.getSession() : null;
      if (!state.auth.verified) {
        lockAdminGate('forbidden', res.error, sess && sess.customer ? sess.customer.displayName : '');
      }
      toast(res.error || 'บัญชี LINE นี้ไม่มีสิทธิ์ผู้ดูแลร้าน');
      return false;
    }
    if (interactive && res && res.error) {
      lineState.message = res.error;
      lineState.messageTone = 'error';
      if (!state.auth.verified) lockAdminGate('prompt', res.error);
      if (el.connectDialog && el.connectDialog.open) renderConnectDialog();
      toast(res.error);
    }
    return false;
  }

  // ---------- tabs ----------
  function currentHashTab() {
    const raw = (location.hash || '').replace(/^#/, '');
    return TABS.includes(raw) ? raw : '';
  }
  function initHash() {
    const raw = currentHashTab();
    state.tab = raw || 'overview';
    applyTab(raw || 'overview', true);
  }
  function applyTab(tab, silent) {
    const next = TABS.includes(tab) ? tab : 'overview';
    state.tab = next;
    setMobileDrawer(false);
    $$('.admin-tab').forEach((link) => {
      const active = link.dataset.adminTab === next;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    $$('.admin-panel').forEach((panel) => { panel.hidden = panel.dataset.adminPanel !== next; });
    updateChromeStatus();
    renderTab(next);
    if (!silent) {
      try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (error) { window.scrollTo(0, 0); }
    }
  }
  function activateTab(tab, opts) {
    const next = TABS.includes(tab) ? tab : 'overview';
    if (opts && opts.preset) {
      if (next === 'bookings' && (opts.preset === 'all' || Store.STATUS[opts.preset])) {
        state.filters.status = opts.preset;
        syncFilterInputs();
      }
    }
    if (state.tab === next && currentHashTab() === next) {
      applyTab(next);
      return;
    }
    try { history.pushState(null, '', '#' + next); } catch (error) { location.hash = next; }
    applyTab(next);
  }

  function renderTab(tab) {
    if (!state.started) return;
    if (tab === 'overview') renderOverview();
    else if (tab === 'bookings') renderBookings();
    else if (tab === 'calendar') renderCalendar();
    else if (tab === 'customers') renderCustomers();
    else if (tab === 'documents') renderDocuments();
    else if (tab === 'fleet') renderFleet();
    else if (tab === 'reports') renderReports();
    else if (tab === 'admins') {
      renderAdmins();
      if (!state.roles.loaded && !state.roles.loading) void loadAdminRoles(false);
    }
    else if (tab === 'settings') renderSettings();
    else if (tab === 'line') {
      if (typeof renderLineHub === 'function') {
        renderLineHub();
        if (typeof maybeAutoSyncLineHub === 'function') maybeAutoSyncLineHub();
      }
    }
  }

  function updateAdminNewBadges() {
    const bookings = activeBookings();
    const newCount = bookings.filter((b) => b.status === 'new').length;
    $$('[data-admin-new-count]').forEach((badge) => {
      badge.textContent = String(newCount);
      badge.hidden = newCount === 0;
    });
    const custCount = buildCustomerDirectory().length;
    $$('[data-admin-customer-count]').forEach((badge) => {
      badge.textContent = String(custCount);
      badge.hidden = custCount === 0;
    });
    const fleetCount = activeVehicles().length;
    $$('[data-admin-fleet-count]').forEach((badge) => {
      badge.textContent = String(fleetCount);
      badge.hidden = fleetCount === 0;
    });
    const teamCount = state.roles.data && Array.isArray(state.roles.data.admins)
      ? state.roles.data.admins.length
      : (lineState.bootstrap && lineState.bootstrap.adminSummary ? Number(lineState.bootstrap.adminSummary.total) || 0 : 0);
    $$('[data-admin-team-count]').forEach((badge) => {
      badge.textContent = String(teamCount);
      badge.hidden = teamCount === 0;
    });
  }

  // ---------- ADMINS & ROLE MANAGEMENT (SINGLE SUPER ADMIN) ----------
  function memberAvatarHtml(member, small = false) {
    const pic = String((member && member.pictureUrl) || '').trim();
    const name = String((member && member.displayName) || 'A').trim();
    const initial = name.slice(0, 1).toUpperCase() || 'A';
    const cls = small ? 'studio-member-avatar studio-member-avatar--sm' : 'studio-member-avatar';
    if (/^https?:\/\//i.test(pic)) {
      return `<img class="${cls}" src="${esc(pic)}" alt="${esc(name)}" referrerpolicy="no-referrer">`;
    }
    return `<div class="${cls}" aria-hidden="true">${esc(initial)}</div>`;
  }

  async function loadAdminRoles(force = false) {
    if (!LineBridge || !LineBridge.enabled || !LineBridge.hasAdminKey()) return;
    if (state.roles.loading) return;
    if (state.roles.loaded && !force) return;
    state.roles.loading = true;
    state.roles.error = '';
    if (state.tab === 'admins') renderAdmins();
    const res = await LineBridge.getAdminRoles();
    state.roles.loading = false;
    if (res && res.ok) {
      state.roles.loaded = true;
      state.roles.data = res;
      if (res.currentAdmin && LineBridge.saveAdminProfile) {
        LineBridge.saveAdminProfile(res.currentAdmin);
      }
      updateAdminNewBadges();
      updateChromeStatus();
    } else {
      state.roles.error = (res && res.error) || 'โหลดรายชื่อทีมผู้ดูแลไม่สำเร็จ';
    }
    if (state.tab === 'admins') renderAdmins();
  }

  async function handleAppointAdmin(lineUserId, displayName = '') {
    if (!LineBridge || !lineUserId) return;
    const label = displayName || lineUserId;
    const ok = await askConfirm({
      title: 'แต่งตั้งเป็น Admin?',
      message: `ยืนยันแต่งตั้ง "${label}" เป็นผู้ดูแลร้าน (Admin) หรือไม่? บัญชี LINE นี้จะเห็นปุ่มสลับเข้าหลังบ้านและจัดการงานร้านได้ทันที`,
      okLabel: 'แต่งตั้งเป็น Admin',
    });
    if (!ok) return;
    const res = await LineBridge.appointAdminRole({ lineUserId, displayName });
    if (res && res.ok) {
      state.roles.data = res;
      state.roles.loaded = true;
      updateAdminNewBadges();
      renderAdmins();
      toast(`แต่งตั้ง ${label} เป็น Admin เรียบร้อยแล้ว`);
    } else {
      toast((res && res.error) || 'แต่งตั้ง Admin ไม่สำเร็จ');
    }
  }

  async function handleRevokeAdmin(lineUserId, displayName = '') {
    if (!LineBridge || !lineUserId) return;
    const label = displayName || lineUserId;
    const ok = await askConfirm({
      title: 'ถอดสิทธิ์ผู้ดูแล (Admin)?',
      message: `ยืนยันถอดสิทธิ์ของ "${label}" หรือไม่? ปุ่มสลับเข้าหลังบ้านจะหายไปและเซสชันที่เปิดค้างอยู่จะถูกตัดสิทธิ์ทันที`,
      okLabel: 'ถอดสิทธิ์ทันที',
      danger: true,
    });
    if (!ok) return;
    const res = await LineBridge.revokeAdminRole({ lineUserId });
    if (res && res.ok) {
      state.roles.data = res;
      state.roles.loaded = true;
      updateAdminNewBadges();
      renderAdmins();
      toast(`ถอดสิทธิ์ผู้ดูแลของ ${label} แล้ว`);
    } else {
      toast((res && res.error) || 'ถอดสิทธิ์ไม่สำเร็จ');
    }
  }

  async function handleTransferSuperAdmin(targetLineUserId, displayName = '') {
    if (!LineBridge || !targetLineUserId) return;
    const label = displayName || targetLineUserId;
    const step1 = await askConfirm({
      title: 'โอนตำแหน่ง Admin ผู้สูงสุด?',
      message: `Admin ผู้สูงสุดมีได้เพียง 1 คนเท่านั้น — หากโอนให้ "${label}" คุณจะถูกลดระดับเป็น Admin ปกติทันที และจะไม่สามารถแต่งตั้ง/ถอดสิทธิ์ Admin ได้อีกจนกว่าผู้สูงสุดคนใหม่จะโอนคืน`,
      okLabel: 'ดำเนินการต่อ',
      danger: true,
    });
    if (!step1) return;
    const step2 = await askConfirm({
      title: 'ยืนยันครั้งสุดท้าย: มอบ Admin ผู้สูงสุด',
      message: `ยืนยันมอบตำแหน่ง Admin ผู้สูงสุด 1 เดียวในระบบให้ "${label}" ทันทีหรือไม่?`,
      okLabel: 'ยืนยันโอนตำแหน่งผู้สูงสุด',
      danger: true,
    });
    if (!step2) return;
    const res = await LineBridge.transferSuperAdmin({ targetLineUserId, displayName, keepSelfAsAdmin: true });
    if (res && res.ok) {
      state.roles.data = res;
      state.roles.loaded = true;
      if (res.currentAdmin && LineBridge.saveAdminProfile) {
        LineBridge.saveAdminProfile(res.currentAdmin);
      }
      if (lineState.bootstrap && res.currentAdmin) {
        lineState.bootstrap.currentAdmin = { ...(lineState.bootstrap.currentAdmin || {}), ...res.currentAdmin };
      }
      updateAdminNewBadges();
      updateChromeStatus();
      renderAdmins();
      toast(`โอนตำแหน่ง Admin ผู้สูงสุดให้ ${label} เรียบร้อยแล้ว`);
    } else {
      toast((res && res.error) || 'โอนตำแหน่ง Admin ผู้สูงสุดไม่สำเร็จ');
    }
  }

  function formatAuditAction(a) {
    if (a.action === 'appoint_admin') return 'แต่งตั้ง Admin';
    if (a.action === 'revoke_admin') return 'ถอดสิทธิ์ Admin';
    if (a.action === 'transfer_super_admin') return 'โอนตำแหน่ง Admin ผู้สูงสุด';
    return a.action || 'เปลี่ยนสิทธิ์';
  }

  function renderAdmins() {
    const rootEl = $('#admins-view');
    if (!rootEl) return;
    if (state.roles.loading && !state.roles.data) {
      rootEl.innerHTML = '<div class="studio-surface"><p class="admin-muted">กำลังโหลดรายชื่อทีมผู้ดูแลและรายชื่อ LINE…</p></div>';
      return;
    }
    if (state.roles.error && !state.roles.data) {
      rootEl.innerHTML = `<div class="studio-surface"><div class="line-hub-message is-error">${esc(state.roles.error)}</div><button type="button" class="studio-btn studio-btn--gold studio-btn--sm" data-action="refresh-roles" style="margin-top:12px">ลองโหลดใหม่</button></div>`;
      return;
    }
    const data = state.roles.data;
    if (!data) {
      rootEl.innerHTML = '<div class="studio-surface"><p class="admin-muted">กดปุ่ม “รีเฟรชรายชื่อ” เพื่อโหลดข้อมูลทีมผู้ดูแลจากเซิร์ฟเวอร์</p></div>';
      return;
    }
    const me = data.currentAdmin || currentAdminInfo();
    const isSuper = Boolean(me.isSuperAdmin);
    const superAdmin = data.superAdmin;
    const standardAdmins = (data.admins || []).filter((a) => !a.isSuperAdmin);
    const q = String(state.roles.search || '').trim().toLowerCase();
    const candidates = (data.candidates || []).filter((c) => {
      if (!q) return true;
      return `${c.displayName} ${c.phone} ${c.email} ${c.lineUserId}`.toLowerCase().includes(q);
    });
    const audit = Array.isArray(data.audit) ? data.audit : [];

    const superHtml = superAdmin
      ? `<div class="studio-super-card">
          <div class="studio-member-person">
            ${memberAvatarHtml(superAdmin)}
            <div class="studio-member-meta">
              <strong>
                <span>${esc(superAdmin.displayName)}</span>
                <span class="studio-role-pill studio-role-pill--super">★ Admin ผู้สูงสุด (1 เดียว)</span>
              </strong>
              <p>LINE ID: <code>${esc(superAdmin.lineUserIdMasked)}</code>${superAdmin.appointedAt ? ' · ดำรงตำแหน่ง ' + esc(thaiDateTime(superAdmin.appointedAt)) : ''}</p>
            </div>
          </div>
          <div style="font-size:12.5px;color:var(--st-ink-soft);max-width:300px">
            สิทธิ์สูงสุดเพียง 1 เดียวในระบบ: แต่งตั้ง/ถอดสิทธิ์ Admin และโอนตำแหน่งผู้สูงสุดให้บัญชี LINE อื่นได้
          </div>
        </div>`
      : '<div class="studio-role-notice">ยังไม่ได้กำหนด Admin ผู้สูงสุด</div>';

    const teamCardsHtml = standardAdmins.length
      ? `<div class="studio-role-grid">${standardAdmins.map((m) => `
          <article class="studio-member-card">
            <div class="studio-member-person">
              ${memberAvatarHtml(m, true)}
              <div class="studio-member-meta">
                <strong>
                  <span>${esc(m.displayName)}</span>
                  <span class="studio-role-pill studio-role-pill--admin">Admin</span>
                </strong>
                <p>LINE: <code>${esc(m.lineUserIdMasked)}</code>${m.phone ? ' · ' + esc(m.phone) : ''}</p>
                ${m.appointedAt ? `<p>แต่งตั้งเมื่อ ${esc(thaiDateTime(m.appointedAt))}</p>` : ''}
              </div>
            </div>
            ${isSuper ? `
              <div class="studio-member-actions">
                <button type="button" class="studio-btn studio-btn--gold studio-btn--sm" data-role-transfer="${esc(m.lineUserId)}" data-role-name="${esc(m.displayName)}">★ มอบตำแหน่งผู้สูงสุด</button>
                <button type="button" class="studio-btn studio-btn--danger-ghost studio-btn--sm" data-role-revoke="${esc(m.lineUserId)}" data-role-name="${esc(m.displayName)}">ถอดสิทธิ์</button>
              </div>` : ''}
          </article>`).join('')}</div>`
      : '<div class="studio-role-notice">ยังไม่มี Admin เพิ่มเติม — Admin ผู้สูงสุดสามารถเลือกรายชื่อ LINE ด้านล่างเพื่อแต่งตั้งได้ทันที</div>';

    const appointSectionHtml = isSuper ? `
      <section class="studio-surface">
        <div class="studio-surface-head">
          <div>
            <h3>แต่งตั้ง Admin จากรายชื่อ LINE</h3>
            <p class="studio-surface-sub">เลือกจากบัญชี LINE ที่เคยทักแชต LINE OA หรือเข้าใช้งานเว็บ Safeway (${(data.candidates || []).length} รายชื่อ)</p>
          </div>
        </div>
        <div class="studio-toolbar" style="margin-bottom:14px">
          <label class="admin-search">
            <span class="visually-hidden">ค้นหารายชื่อ LINE</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input id="admin-candidate-search" type="search" value="${esc(state.roles.search)}" placeholder="ค้นหาชื่อ LINE เบอร์โทร หรือ LINE User ID…" autocomplete="off">
          </label>
        </div>
        ${candidates.length ? `<div class="studio-role-grid">${candidates.map((c) => `
          <article class="studio-member-card">
            <div class="studio-member-person">
              ${memberAvatarHtml(c, true)}
              <div class="studio-member-meta">
                <strong>
                  <span>${esc(c.displayName)}</span>
                  ${c.isFollowing ? '<span class="studio-role-pill studio-role-pill--line">ติดตาม OA</span>' : ''}
                </strong>
                <p>LINE: <code>${esc(c.lineUserIdMasked)}</code>${c.phone ? ' · ' + esc(c.phone) : ''}${c.bookingCount ? ' · จอง ' + c.bookingCount + ' ครั้ง' : ''}</p>
                ${c.lastSeenAt ? `<p>ใช้งานล่าสุด ${esc(thaiDateTime(c.lastSeenAt))}</p>` : ''}
              </div>
            </div>
            <div class="studio-member-actions">
              <button type="button" class="studio-btn studio-btn--gold studio-btn--sm" data-role-appoint="${esc(c.lineUserId)}" data-role-name="${esc(c.displayName)}">+ แต่งตั้งเป็น Admin</button>
              <button type="button" class="studio-btn studio-btn--ghost studio-btn--sm" data-role-transfer="${esc(c.lineUserId)}" data-role-name="${esc(c.displayName)}">★ มอบผู้สูงสุด</button>
            </div>
          </article>`).join('')}</div>`
          : `<div class="studio-role-notice">${q ? 'ไม่พบรายชื่อ LINE ที่ตรงกับคำค้นหา' : 'ยังไม่มีรายชื่อ LINE อื่นในระบบ — ให้คนที่จะแต่งตั้งทักแชต LINE OA @603cjcmq หรือกดเข้าหน้าเว็บผ่าน LINE 1 ครั้ง แล้วกดรีเฟรชรายชื่อ'}</div>`}
        <details class="studio-manual-appoint">
          <summary>กรณีพิเศษ: แต่งตั้งด้วย LINE User ID โดยตรง</summary>
          <form id="manual-appoint-form" class="studio-manual-appoint-form" novalidate>
            <label class="admin-field">
              <span>LINE User ID (ขึ้นต้นด้วย U…)</span>
              <input type="text" name="lineUserId" placeholder="Uxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" required autocomplete="off">
            </label>
            <label class="admin-field">
              <span>ชื่อเรียก (ไม่บังคับ)</span>
              <input type="text" name="displayName" placeholder="เช่น คุณต้น (แอดมิน)" autocomplete="off">
            </label>
            <button type="submit" class="studio-btn studio-btn--gold studio-btn--sm">แต่งตั้งเป็น Admin</button>
          </form>
        </details>
      </section>`
      : `<section class="studio-surface"><div class="studio-role-notice">คุณกำลังใช้งานในสิทธิ์ <strong>Admin ปกติ</strong> — เฉพาะ <strong>Admin ผู้สูงสุด</strong> เท่านั้นที่สามารถแต่งตั้ง ถอดสิทธิ์ หรือโอนตำแหน่ง Admin ผู้สูงสุดได้</div></section>`;

    const auditHtml = isSuper && audit.length ? `
      <section class="studio-surface">
        <div class="studio-surface-head">
          <div>
            <h3>ประวัติการเปลี่ยนสิทธิ์ล่าสุด</h3>
            <p class="studio-surface-sub">บันทึกการแต่งตั้ง ถอดสิทธิ์ และโอนตำแหน่งผู้สูงสุด</p>
          </div>
        </div>
        <div class="studio-audit-list">${audit.map((a) => `
          <div class="studio-audit-row">
            <span><strong>${esc(formatAuditAction(a))}</strong> · เป้าหมาย <code>${esc(a.targetMasked)}</code>${a.note ? ' (' + esc(a.note) + ')' : ''}</span>
            <span>${esc(thaiDateTime(a.createdAt))}</span>
          </div>`).join('')}</div>
      </section>` : '';

    rootEl.innerHTML = `
      <div class="studio-role-stack">
        ${superHtml}
        <section class="studio-surface">
          <div class="studio-surface-head">
            <div>
              <h3>ทีมผู้ดูแล (Admin) ปัจจุบัน</h3>
              <p class="studio-surface-sub">ทุกคนในรายการนี้จะเห็นปุ่มสลับหน้าไป Admin บนหัวเว็บเมื่อเข้าใช้งานด้วย LINE ของตนเอง (${standardAdmins.length} คน)</p>
            </div>
          </div>
          ${teamCardsHtml}
        </section>
        ${appointSectionHtml}
        ${auditHtml}
      </div>`;
  }
  function renderAll() {
    if (!state.started) return;
    if (Store.expireHolds(state.db)) Store.save(state.db);
    updateAdminNewBadges();
    updateChromeStatus();
    $$('[data-bind="shopName"]').forEach((node) => { node.textContent = state.db.settings.shopName || 'Safeway Car Rentals'; });
    renderTab(state.tab);
    if (el.connectDialog && el.connectDialog.open) renderConnectDialog();
  }

  // ---------- OVERVIEW ----------
  function conflictSummaryText(conflict) {
    const v = vehicleLabel(conflict.vehicleId) || conflict.preferredModel || 'ยังไม่ระบุรถ';
    const who = conflict.kind === 'maintenance' ? (conflict.customer && conflict.customer.name || 'ปิดซ่อม') : (conflict.customer && conflict.customer.name || 'ไม่ระบุชื่อ');
    return `${conflict.ref} (${esc(who)} · ${esc(v)} · ${esc(timeRange(conflict))})`;
  }

  function renderOverview() {
    const db = state.db;
    const today = Store.todayIso();
    const live = isLiveConnected();
    const dateNode = $('#overview-date');
    if (dateNode) {
      dateNode.textContent = live
        ? `${fmtTodayLong.format(new Date())} · เชื่อมต่อข้อมูลจริงจากเซิร์ฟเวอร์ Safeway`
        : `${fmtTodayLong.format(new Date())} · โหมดตัวอย่าง (เชื่อมต่อ LINE แอดมินเพื่อดึงข้อมูลจริงทั้งหมด)`;
    }

    const bookings = activeBookings();
    const vehicles = activeVehicles();
    const byStatus = (st) => bookings.filter((b) => b.status === st);
    const newOnes = byStatus('new');
    const pending = byStatus('pending');
    const confirmed = byStatus('confirmed');
    const picked = byStatus('picked_up');
    const pickupsToday = confirmed.filter((b) => b.pickup === today);
    const returnsToday = picked.filter((b) => Store.normEnd(b) === today);
    const month = today.slice(0, 7);
    const { first, days, nextFirst } = monthDays(month);
    let monthBilled = 0;
    let monthPaid = 0;
    let monthOutstanding = 0;
    let heldDeposit = 0;
    bookings.forEach((b) => {
      if (b.status === 'cancelled') return;
      const t = Store.calcTotals(b);
      if ((b.pickup || '').slice(0, 7) === month) {
        monthBilled += t.total;
        monthPaid += t.paid;
        monthOutstanding += t.balance;
      }
      if (b.depositStatus === 'held') heldDeposit += t.deposit;
    });

    // Fleet utilization today & this month
    const readyVehicles = vehicles.filter((v) => v.status === 'ready');
    const busyTodayIds = new Set(
      bookings.filter((b) => Store.isBlocking(b) && b.vehicleId && b.pickup <= today && today < Store.normEnd(b)).map((b) => b.vehicleId),
    );
    const freeTodayCount = readyVehicles.filter((v) => !busyTodayIds.has(v.id)).length;
    let occupiedMonthDays = 0;
    readyVehicles.forEach((v) => {
      const set = new Set();
      bookings.forEach((b) => {
        if (b.vehicleId !== v.id || !['pending', 'confirmed', 'picked_up', 'returned', 'closed'].includes(b.status) || !Store.isIso(b.pickup)) return;
        const s = b.pickup > first ? b.pickup : first;
        const e = Store.normEnd(b) < nextFirst ? Store.normEnd(b) : nextFirst;
        let cur = s;
        while (cur < e) { set.add(cur); cur = Store.addDays(cur, 1); }
      });
      occupiedMonthDays += set.size;
    });
    const monthUtilPct = readyVehicles.length ? Math.round((occupiedMonthDays / (readyVehicles.length * days)) * 100) : 0;

    // Collapsible unified Alert Center
    const alerts = [];
    const blockingPairs = new Set();
    bookings.forEach((b) => {
      if (!Store.BLOCKING.includes(b.status)) return;
      Store.conflictsFor(db, b, b.id).forEach((other) => {
        if (isLiveConnected() && !state.showDemoInLive && other.demo && !other.serverSynced) return;
        const key = [b.id, other.id].sort().join('|');
        if (blockingPairs.has(key)) return;
        blockingPairs.add(key);
        alerts.push({ tone: 'danger', kind: 'คิวชน', text: `พบรายการกันคิวซ้อนกัน: ${conflictSummaryText(b)} กับ ${conflictSummaryText(other)}`, bookingId: b.id });
      });
    });
    newOnes.forEach((b) => {
      const hints = Store.requestConflictHints(db, b);
      const relevant = hints.conflicts.filter((o) => !(isLiveConnected() && !state.showDemoInLive && o.demo && !o.serverSynced));
      if (!relevant.length) return;
      alerts.push({
        tone: 'warn',
        kind: 'อาจชนคิว',
        text: `คำขอ ${esc(b.ref)} (${esc(b.customer.name || 'ไม่ระบุชื่อ')} · ${thaiDate(b.pickup)} → ${thaiDate(b.return)}) อาจชนกับ ${esc(relevant.map((o) => o.ref).join(', '))}`,
        bookingId: b.id,
      });
    });
    pending.forEach((b) => {
      if (b.pickup && b.pickup <= Store.addDays(today, 2)) {
        alerts.push({ tone: 'warn', kind: 'ใกล้วันรับ', text: `รายการ ${esc(b.ref)} ยังเป็น “กันคิวชั่วคราว” แต่ใกล้วันรับรถ (${esc(timeRange(b))})`, bookingId: b.id });
      }
    });
    bookings.forEach((b) => {
      const late = Store.lateReturnInfo(b);
      if (!late) return;
      alerts.push({
        tone: 'danger',
        kind: 'คืนช้า',
        text: `เลยกำหนดคืนรถ: ${esc(b.ref)} (${esc(b.customer.name || 'ไม่ระบุชื่อ')} · ${esc(vehicleLabel(b.vehicleId) || b.preferredModel || 'ไม่ระบุรถ')}) คืนช้าแล้ว ${esc(formatMinutes(late.minutes))}`,
        bookingId: b.id,
      });
    });
    vehicles.forEach((v) => {
      if (v.status !== 'ready') {
        alerts.push({ tone: 'info', kind: 'รถไม่พร้อม', text: `รถ ${esc(v.name)} อยู่ในสถานะ “${VEHICLE_STATUS_LABEL[v.status] || v.status}”`, bookingId: '' });
      }
    });

    const alertsNode = $('#overview-alerts');
    if (alertsNode) {
      if (!alerts.length) {
        alertsNode.innerHTML = '';
      } else {
        const dangerCount = alerts.filter((a) => a.tone === 'danger').length;
        const warnCount = alerts.filter((a) => a.tone === 'warn').length;
        const infoCount = alerts.filter((a) => a.tone === 'info').length;
        alertsNode.innerHTML = `
          <div class="studio-alert-bar${dangerCount ? ' has-danger' : ''}">
            <button type="button" class="studio-alert-summary" data-action="toggle-alerts" aria-expanded="${String(Boolean(state.alertsExpanded))}">
              <span class="studio-alert-summary-left">
                <span class="studio-alert-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                </span>
                <strong>แจ้งเตือนต้องตรวจสอบ ${alerts.length} รายการ</strong>
                <span class="studio-alert-pills">
                  ${dangerCount ? `<span class="studio-alert-pill is-danger">ด่วน ${dangerCount}</span>` : ''}
                  ${warnCount ? `<span class="studio-alert-pill is-warn">ควรตรวจ ${warnCount}</span>` : ''}
                  ${infoCount ? `<span class="studio-alert-pill is-info">แจ้งทราบ ${infoCount}</span>` : ''}
                </span>
              </span>
              <span class="studio-alert-toggle-text">${state.alertsExpanded ? 'ซ่อนรายละเอียด ▴' : 'ดูรายละเอียด ▾'}</span>
            </button>
            <div class="studio-alert-list"${state.alertsExpanded ? '' : ' hidden'}>
              ${alerts.map((a) => `<div class="studio-alert-item is-${a.tone}"><span>${a.text}</span>${a.bookingId ? `<button type="button" class="studio-btn studio-btn--ghost studio-btn--sm" data-open-booking="${esc(a.bookingId)}">เปิดรายการ</button>` : ''}</div>`).join('')}
            </div>
          </div>`;
      }
    }

    // 4 Hero KPI Cards
    const slipReviewCount = bookings.filter((b) => bookingWorkflowInfo(b).key === 'deposit_review').length;
    const lessorWaitCount = bookings.filter((b) => b.awaitingLessor).length;
    const actionTotal = newOnes.length + slipReviewCount + lessorWaitCount;
    const paidPct = monthBilled > 0 ? Math.min(100, Math.round((monthPaid / monthBilled) * 100)) : 0;

    const kpisNode = $('#overview-kpis');
    if (kpisNode) {
      kpisNode.innerHTML = `
        <button type="button" class="studio-kpi studio-kpi--emerald" data-kpi-tab="reports">
          <div class="studio-kpi-top">
            <span class="studio-kpi-label">ยอดรับชำระเดือนนี้</span>
            <span class="studio-kpi-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg></span>
          </div>
          <div class="studio-kpi-val">฿${money(monthPaid)}</div>
          <div class="studio-kpi-bar"><i style="width:${paidPct}%"></i></div>
          <span class="studio-kpi-sub">เก็บแล้ว ${paidPct}% · ค้างรับ ฿${money(monthOutstanding)} · ประกัน ฿${money(heldDeposit)}</span>
        </button>

        <button type="button" class="studio-kpi ${actionTotal > 0 ? 'studio-kpi--amber' : 'studio-kpi--sky'}" data-kpi-tab="bookings" data-kpi-preset="${newOnes.length ? 'new' : 'all'}">
          <div class="studio-kpi-top">
            <span class="studio-kpi-label">งานรอจัดการด่วน</span>
            <span class="studio-kpi-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></span>
          </div>
          <div class="studio-kpi-val">${actionTotal}</div>
          <span class="studio-kpi-sub">รอตรวจ ${newOnes.length} · สลิป ${slipReviewCount} · รอร้านเซ็น ${lessorWaitCount}</span>
        </button>

        <button type="button" class="studio-kpi" data-kpi-tab="fleet">
          <div class="studio-kpi-top">
            <span class="studio-kpi-label">สถานะรถวันนี้</span>
            <span class="studio-kpi-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M4 16v-4l2.1-4.1A2 2 0 0 1 7.9 6.8h8.2a2 2 0 0 1 1.8 1.1L20 12v4"/><path d="M2.5 16h19"/><circle cx="7" cy="17.3" r="1.8"/><circle cx="17" cy="17.3" r="1.8"/></svg></span>
          </div>
          <div class="studio-kpi-val">${freeTodayCount}/${readyVehicles.length} ว่าง</div>
          <div class="studio-kpi-bar"><i style="width:${Math.min(100, monthUtilPct)}%"></i></div>
          <span class="studio-kpi-sub">กำลังเช่า ${picked.length} · ยืนยันรอรับ ${confirmed.length} · ใช้รถเดือนนี้ ${monthUtilPct}%</span>
        </button>

        <button type="button" class="studio-kpi studio-kpi--sky" data-kpi-tab="calendar">
          <div class="studio-kpi-top">
            <span class="studio-kpi-label">รับ–คืนรถวันนี้</span>
            <span class="studio-kpi-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg></span>
          </div>
          <div class="studio-kpi-val">${pickupsToday.length + returnsToday.length} คิว</div>
          <span class="studio-kpi-sub">ส่งมอบ ${pickupsToday.length} คัน · รับคืน ${returnsToday.length} คัน (${thaiDate(today)})</span>
        </button>`;
    }

    // Priority Action Queue (visual cards with car thumbnails & 1-click button)
    const priorityItems = bookings
      .filter((b) => b.status === 'new' || b.status === 'pending' || bookingWorkflowInfo(b).key === 'deposit_review' || b.awaitingLessor)
      .sort((a, b) => {
        const rank = (x) => (x.status === 'new' ? 0 : bookingWorkflowInfo(x).key === 'deposit_review' ? 1 : x.awaitingLessor ? 2 : 3);
        return rank(a) - rank(b) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
      })
      .slice(0, 6);
    const newNode = $('#overview-new');
    if (newNode) {
      if (!priorityItems.length) {
        newNode.innerHTML = '<div class="admin-empty admin-empty--sm"><strong>เคลียร์งานด่วนครบแล้ว</strong><p>ยังไม่มีคำขอใหม่ สลิปรอตรวจ หรือใบจองที่รอร้านลงนาม</p></div>';
      } else {
        newNode.innerHTML = `<div class="studio-queue-list">${priorityItems.map((b) => {
          const t = Store.calcTotals(b);
          const carName = vehicleLabel(b.vehicleId) || b.preferredModel || 'ให้ร้านแนะนำรถ';
          const thumb = vehicleImage(b.vehicleId, b.preferredModel);
          const wf = bookingWorkflowInfo(b);
          const cta = b.status === 'new' ? 'ตรวจ & อนุมัติ' : wf.key === 'deposit_review' ? 'ตรวจสลิป' : b.awaitingLessor ? 'เซ็นใบจอง' : 'เปิดจัดการ';
          return `<article class="studio-queue-card">
            <img class="studio-car-thumb" src="${esc(thumb)}" alt="" loading="lazy">
            <div class="studio-queue-main">
              <div class="studio-queue-top">
                <strong>${esc(b.customer.name || 'ไม่ระบุชื่อลูกค้า')}</strong>
                ${statusBadge(b)}
                ${demoBadge(b)}
              </div>
              <div class="studio-queue-meta">${esc(b.ref)} · ${esc(carName)} · ${thaiDate(b.pickup)} → ${thaiDate(b.return)}</div>
              <div class="studio-queue-top">${workflowBadge(b)} ${sourceBadge(b)}</div>
            </div>
            <div class="studio-queue-actions">
              <span class="studio-queue-price">฿${money(t.total)}</span>
              <button type="button" class="studio-btn studio-btn--gold studio-btn--sm" data-open-booking="${esc(b.id)}">${esc(cta)}</button>
            </div>
          </article>`;
        }).join('')}</div>`;
      }
    }

    // Today board
    const todayNode = $('#overview-today');
    const todayCount = $('#today-count');
    if (todayCount) todayCount.textContent = `${pickupsToday.length + returnsToday.length} รายการ`;
    if (todayNode) {
      const block = (title, list, emptyText, kind) => `
        <div class="today-block">
          <h3><span class="today-dot today-dot--${kind}"></span>${title} <small>${list.length}</small></h3>
          ${list.length ? `<div class="today-list">${list.map((b) => `
            <button type="button" class="today-item" data-open-booking="${esc(b.id)}">
              <span class="today-item-main"><strong>${esc(b.customer.name || 'ไม่ระบุชื่อ')}</strong><small>${esc(vehicleLabel(b.vehicleId) || b.preferredModel || 'ยังไม่ระบุรถ')}</small></span>
              <span class="today-item-side">${statusBadge(b)}<small>${esc(b.ref)}${b.pickupTime || b.returnTime ? ' · ' + esc(kind === 'pickup' ? b.pickupTime : b.returnTime) : ''}</small></span>
            </button>`).join('')}</div>` : `<p class="admin-empty admin-empty--sm">${emptyText}</p>`}
        </div>`;
      todayNode.innerHTML = block('รับรถวันนี้', pickupsToday, 'ไม่มีลูกค้ารับรถวันนี้', 'pickup') + block('คืนรถวันนี้', returnsToday, 'ไม่มีลูกค้าคืนรถวันนี้', 'return');
    }

    // Mini Insights (Top cars + conversion)
    const insightsNode = $('#overview-insights');
    if (insightsNode) {
      const activeList = bookings.filter((b) => b.status !== 'cancelled');
      const confirmedTotal = bookings.filter((b) => ['confirmed', 'picked_up', 'returned', 'closed'].includes(b.status)).length;
      const convRate = bookings.length ? Math.round((confirmedTotal / bookings.length) * 100) : 0;
      const carStats = vehicles.map((v) => {
        const list = activeList.filter((b) => b.vehicleId === v.id);
        const rev = list.reduce((s, b) => s + Store.calcTotals(b).total, 0);
        return { v, count: list.length, rev };
      }).sort((a, b) => b.rev - a.rev || b.count - a.count).slice(0, 3);
      const maxRev = Math.max(1, ...carStats.map((x) => x.rev));
      const custDir = buildCustomerDirectory();
      const repeatCust = custDir.filter((c) => c.bookingCount >= 2).length;
      insightsNode.innerHTML = `
        <div class="studio-insight-list">
          ${carStats.map((row) => `
            <div class="studio-insight-row">
              <img src="${esc(vehicleImage(row.v))}" alt="" loading="lazy">
              <div class="studio-insight-mid">
                <strong>${esc(row.v.short || row.v.name)}</strong>
                <div class="studio-insight-bar"><i style="width:${Math.max(row.rev > 0 ? 10 : 0, Math.round((row.rev / maxRev) * 100))}%"></i></div>
              </div>
              <div class="studio-insight-val">฿${money(row.rev)}<small>${row.count} คิว</small></div>
            </div>`).join('') || '<p class="admin-empty admin-empty--sm">ยังไม่มีสถิติรถ</p>'}
        </div>
        <div class="studio-cust-stats" style="margin-top:14px">
          <div><span>อัตราปิดการจอง</span><strong>${convRate}%</strong></div>
          <div><span>ลูกค้าทั้งหมด</span><strong>${custDir.length} ราย</strong></div>
          <div><span>ลูกค้าประจำ</span><strong>${repeatCust} ราย</strong></div>
        </div>`;
    }

    // Visual 7-day Fleet Matrix
    const weekNode = $('#overview-week');
    if (weekNode) {
      const dayCols = [];
      for (let i = 0; i < 7; i++) {
        const iso = Store.addDays(today, i);
        dayCols.push({ iso, label: i === 0 ? 'วันนี้' : fmtWeekday.format(new Date(iso + 'T00:00:00Z')), short: iso.slice(8) + '/' + iso.slice(5, 7), isToday: i === 0 });
      }
      if (!vehicles.length) {
        weekNode.innerHTML = '<p class="admin-empty admin-empty--sm">ยังไม่มีรถในร้าน</p>';
      } else {
        weekNode.innerHTML = `<div class="studio-week-wrap"><table class="studio-week-matrix">
          <thead><tr><th>รถในร้าน (${vehicles.length} คัน)</th>${dayCols.map((d) => `<th class="${d.isToday ? 'is-today' : ''}">${esc(d.label)}<br><small>${esc(d.short)}</small></th>`).join('')}</tr></thead>
          <tbody>
            ${vehicles.map((v) => `<tr>
              <td><div class="studio-week-car"><img src="${esc(vehicleImage(v))}" alt="" loading="lazy"><div><strong>${esc(v.short || v.name)}</strong><small>${v.dailyRate ? '฿' + money(v.dailyRate) + '/วัน' : '—'}</small></div></div></td>
              ${dayCols.map((d) => {
                if (v.status !== 'ready') return `<td class="studio-week-cell"><button type="button" class="studio-week-slot is-off" data-week-day="${d.iso}">${esc(VEHICLE_STATUS_LABEL[v.status] || 'พัก')}</button></td>`;
                const dayStart = Store.toBangkokMs(d.iso, '00:00');
                const dayEnd = dayStart + 86400000;
                if (Store.vehicleClosures(v).some((c) => dayStart < c.range.end && c.range.start < dayEnd)) {
                  return `<td class="studio-week-cell"><button type="button" class="studio-week-slot is-off" data-week-day="${d.iso}">ปิดซ่อม</button></td>`;
                }
                const busy = bookings.find((b) => Store.isBlocking(b) && b.vehicleId === v.id && b.pickup <= d.iso && d.iso < Store.normEnd(b));
                if (busy) {
                  const who = (busy.customer && busy.customer.name ? busy.customer.name.replace(/\s*\(ตัวอย่าง\)\s*/, '') : busy.ref.slice(-4)).slice(0, 12);
                  const cls = busy.status === 'picked_up' ? 'is-picked' : 'is-busy';
                  return `<td class="studio-week-cell"><button type="button" class="studio-week-slot ${cls}" data-open-booking="${esc(busy.id)}" title="${esc(busy.ref + ' · ' + (busy.customer.name || '') + ' · ' + timeRange(busy))}">${esc(who)}</button></td>`;
                }
                return `<td class="studio-week-cell"><button type="button" class="studio-week-slot is-free" data-week-day="${d.iso}" title="ว่าง · คลิกเปิดปฏิทิน">ว่าง</button></td>`;
              }).join('')}
            </tr>`).join('')}
          </tbody>
        </table></div>`;
      }
    }

    // Activity
    const actNode = $('#overview-activity');
    if (actNode) {
      const items = (db.activity || []).slice(0, 6);
      actNode.innerHTML = items.length
        ? items.map((a) => `<div class="admin-timeline-row"><span class="admin-timeline-dot"></span><span class="admin-timeline-main">${esc(a.label)}</span><time>${esc(thaiDateTime(a.at))}</time></div>`).join('')
        : '<p class="admin-empty admin-empty--sm">ยังไม่มีความเคลื่อนไหว</p>';
    }
  }

  // ---------- BOOKINGS LIST ----------
  function syncFilterInputs() {
    const q = $('#booking-search'); if (q) q.value = state.filters.q;
    const st = $('#booking-status'); if (st) st.value = state.filters.status;
    const src = $('#booking-source'); if (src) src.value = state.filters.source;
    const sort = $('#booking-sort'); if (sort) sort.value = state.filters.sort;
  }
  function filteredBookings() {
    const q = state.filters.q.trim().toLowerCase();
    let list = activeBookings().slice();
    if (state.filters.status !== 'all') list = list.filter((b) => b.status === state.filters.status);
    if (state.filters.source !== 'all') list = list.filter((b) => b.source === state.filters.source);
    if (q) {
      list = list.filter((b) => {
        const hay = [b.ref, b.customer && b.customer.name, b.customer && b.customer.phone, b.customer && b.customer.lineId, b.preferredModel, vehicleLabel(b.vehicleId), b.destinationProvinceName].join(' ').toLowerCase();
        return hay.includes(q);
      });
    }
    if (state.filters.sort === 'pickup') list.sort((a, b) => String(a.pickup).localeCompare(String(b.pickup)));
    else if (state.filters.sort === 'total') list.sort((a, b) => Store.calcTotals(b).total - Store.calcTotals(a).total);
    else list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    return list;
  }
  function renderBookings() {
    const all = activeBookings();
    const pillsNode = $('#booking-status-pills');
    if (pillsNode) {
      const pillDefs = [
        { key: 'all', label: 'ทั้งหมด', count: all.length },
        { key: 'new', label: 'รอตรวจ', count: all.filter((b) => b.status === 'new').length },
        { key: 'pending', label: 'กันคิวชั่วคราว', count: all.filter((b) => b.status === 'pending').length },
        { key: 'confirmed', label: 'ยืนยันแล้ว', count: all.filter((b) => b.status === 'confirmed').length },
        { key: 'picked_up', label: 'กำลังเช่า', count: all.filter((b) => b.status === 'picked_up').length },
        { key: 'returned', label: 'คืนรถแล้ว', count: all.filter((b) => b.status === 'returned').length },
        { key: 'closed', label: 'ปิดงาน', count: all.filter((b) => b.status === 'closed').length },
        { key: 'cancelled', label: 'ยกเลิก', count: all.filter((b) => b.status === 'cancelled').length },
      ];
      pillsNode.innerHTML = pillDefs.map((p) => `<button type="button" class="studio-filter-pill${state.filters.status === p.key ? ' is-active' : ''}" data-booking-pill="${p.key}">${esc(p.label)}<b>${p.count}</b></button>`).join('');
    }
    const list = filteredBookings();
    const countNode = $('#booking-count');
    if (countNode) countNode.textContent = `แสดง ${list.length} จาก ${all.length} รายการ` + (state.filters.q ? ` · ค้นหา “${state.filters.q}”` : '');
    const listNode = $('#booking-list');
    if (!listNode) return;
    if (!list.length) {
      listNode.innerHTML = `<div class="admin-empty">
        <strong>ยังไม่พบรายการที่ตรงเงื่อนไข</strong>
        <p>ลองล้างตัวกรอง หรือเพิ่มการจองด้วยมือสำหรับลูกค้าที่โทร/มาคุยหน้าร้าน</p>
        <div class="admin-empty-actions">
          <button type="button" class="studio-btn studio-btn--ghost studio-btn--sm" data-action="clear-booking-filters">ล้างตัวกรอง</button>
          <button type="button" class="studio-btn studio-btn--gold studio-btn--sm" data-action="open-manual">เพิ่มการจองด้วยมือ</button>
        </div>
      </div>`;
      return;
    }
    listNode.innerHTML = list.map((b) => {
      const t = Store.calcTotals(b);
      const vehicle = vehicleLabel(b.vehicleId) || b.preferredModel || 'ให้ร้านแนะนำรถ';
      const thumb = vehicleImage(b.vehicleId, b.preferredModel);
      return `<article class="studio-booking-card" data-open-booking="${esc(b.id)}" tabindex="0" role="button">
        <img class="studio-booking-thumb" src="${esc(thumb)}" alt="" loading="lazy">
        <div class="studio-booking-body">
          <div class="studio-booking-head">
            <span class="studio-booking-ref">${esc(b.ref)}</span>
            ${statusBadge(b)}
            ${workflowBadge(b)}
            ${payBadge(b)}
            ${sourceBadge(b)}
            ${demoBadge(b)}
          </div>
          <div class="studio-booking-cust">${esc(b.customer.name || 'ไม่ระบุชื่อลูกค้า')}<small>${esc(b.customer.phone || b.customer.lineId || 'ไม่มีข้อมูลติดต่อ')}</small></div>
          <div class="studio-booking-info">
            <span>${esc(vehicle)} (${TYPE_LABEL[b.type] || 'รายวัน'})</span>
            <span>${esc(dateRange(b))}</span>
            ${b.destinationProvinceName ? `<span>ปลายทาง ${esc(b.destinationProvinceName)}</span>` : ''}
          </div>
        </div>
        <div class="studio-booking-side">
          <span class="studio-booking-total">฿${money(t.total)}</span>
          <span class="studio-booking-paid">${t.paid > 0 ? 'ชำระแล้ว ฿' + money(t.paid) : 'ยังไม่ชำระ'}${t.balance > 0 ? ' · ค้าง ฿' + money(t.balance) : ''}</span>
          <span class="studio-btn studio-btn--ghost studio-btn--sm">เปิดจัดการ</span>
        </div>
      </article>`;
    }).join('');
  }

  // ---------- CALENDAR ----------
  function monthDays(ym) {
    const [y, m] = ym.split('-').map(Number);
    const first = `${ym}-01`;
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const nextFirst = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
    return { first, days, nextFirst };
  }
  function lanesFor(events) {
    const lanes = [];
    const sorted = events.slice().sort((a, b) => a.startIdx - b.startIdx || b.span - a.span);
    sorted.forEach((ev) => {
      let lane = 0;
      while (lane < lanes.length && lanes[lane] > ev.startIdx) lane++;
      ev.lane = lane;
      lanes[lane] = ev.startIdx + ev.span;
    });
    return lanes.length;
  }
  function renderCalendar() {
    const db = state.db;
    const ym = state.calMonth;
    const { first, days, nextFirst } = monthDays(ym);
    const today = Store.todayIso();
    const labelNode = $('#cal-month-label');
    if (labelNode) labelNode.textContent = `${thaiMonth(ym)} (${days} วัน)`;
    const view = $('#calendar-view');
    if (!view) return;

    const weekdayOf = (iso) => new Date(iso + 'T00:00:00Z').getUTCDay();
    const dayIsos = [];
    for (let d = 1; d <= days; d++) dayIsos.push(`${ym}-${String(d).padStart(2, '0')}`);
    const head = [`<div class="cal-head" style="--days:${days}">
        <div class="cal-head-label">รถ / วัน</div>
        <div class="cal-head-days">`];
    dayIsos.forEach((iso, idx) => {
      const wd = weekdayOf(iso);
      head.push(`<span class="cal-day-head${wd === 0 || wd === 6 ? ' is-weekend' : ''}${iso === today ? ' is-today' : ''}"><small>${esc(fmtWeekday.format(new Date(iso + 'T00:00:00Z')))}</small><b>${idx + 1}</b></span>`);
    });
    head.push('</div></div>');

    function timeLabel(b) {
      if (!b || (!b.pickupTime && !b.returnTime)) return '';
      return `${b.pickupTime || '00:00'}–${b.returnTime || '00:00'}`;
    }

    const bookings = activeBookings();
    function eventsFor(filterFn) {
      const events = [];
      bookings.forEach((b) => {
        if (b.status === 'cancelled') return;
        if (!filterFn(b)) return;
        if (!Store.isIso(b.pickup)) return;
        const end = Store.normEnd(b);
        if (b.pickup >= nextFirst || end <= first) return;
        const start = b.pickup > first ? b.pickup : first;
        const clippedEnd = end < nextFirst ? end : nextFirst;
        const startIdx = Store.diffDays(first, start);
        const span = Store.diffDays(start, clippedEnd);
        if (span <= 0) return;
        events.push({ b, startIdx, span, lane: 0, clippedStart: startIdx > 0, clippedEnd: clippedEnd < end });
      });
      events.lanes = lanesFor(events);
      return events;
    }

    function barsHtml(events) {
      return events.map((ev) => {
        const b = ev.b;
        const tone = (Store.STATUS[b.status] || {}).tone || 'confirmed';
        const left = (ev.startIdx / days * 100).toFixed(4) + '%';
        const width = (ev.span / days * 100).toFixed(4) + '%';
        const top = 36 + ev.lane * 27;
        const baseLabel = `${b.customer.name ? b.customer.name.replace(/\s*\(ตัวอย่าง\)\s*/, '') : b.ref.slice(-4)} · ${b.ref.slice(-4)}`;
        const tLabel = timeLabel(b);
        const label = baseLabel + (tLabel ? ' · ' + tLabel : '');
        return `<button type="button" class="cal-bar st-${tone}${b.status === 'new' ? ' is-soft' : ''}${b.demo ? ' is-demo' : ''}${ev.clippedStart ? ' clip-start' : ''}${ev.clippedEnd ? ' clip-end' : ''}" style="left:${left};width:${width};top:${top}px" data-open-booking="${esc(b.id)}" data-pickup-time="${esc(b.pickupTime || '')}" data-return-time="${esc(b.returnTime || '')}" title="${esc((Store.STATUS[b.status] || {}).label || '')} · ${esc(b.ref)} · ${esc(b.customer.name || 'ไม่ระบุชื่อ')} · ${esc(timeRange(b))}${b.pickupTime || b.returnTime ? ' · เวลา ' + esc(tLabel) : ''}">
          <span class="cal-bar-face">${esc(label)}</span>
        </button>`;
      }).join('');
    }

    function bkkMsText(ms, dayEnd) {
      if (ms >= dayEnd) return '24:00';
      return new Date(ms + 7 * 3600000).toISOString().slice(11, 16);
    }

    function availabilityFor(vehicleId, dayIso) {
      const dayStart = Store.toBangkokMs(dayIso, '00:00');
      const dayEnd = dayStart + 86400000;
      const blocks = [];
      (db.bookings || []).forEach((b) => {
        if (!b || b.status === 'cancelled' || b.vehicleId !== vehicleId || !Store.isIso(b.pickup)) return;
        if (b.status === 'new') return;
        const raw = Store.bookingInterval(b);
        if (!raw || !raw.valid) return;
        const pad = Store.getBufferMinutes(db, b) * 60000;
        // Preparation time is counted once, after the return; never before pickup.
        const s = Math.max(dayStart, raw.start);
        const e = Math.min(dayEnd, raw.end + pad);
        if (e > s) blocks.push([s, e]);
      });
      const v = getVehicle(vehicleId);
      if (v) Store.vehicleClosures(v).forEach((c) => {
        const s = Math.max(dayStart, c.range.start);
        const e = Math.min(dayEnd, c.range.end);
        if (e > s) blocks.push([s, e]);
      });
      if (!blocks.length) return { status: 'free', note: 'ว่างทั้งวัน', freeText: '' };
      blocks.sort((a, b) => a[0] - b[0]);
      const merged = [];
      blocks.forEach((cur) => {
        const last = merged[merged.length - 1];
        if (last && cur[0] <= last[1]) last[1] = Math.max(last[1], cur[1]);
        else merged.push(cur.slice());
      });
      const gaps = [];
      let cursor = dayStart;
      merged.forEach(([s, e]) => {
        if (s > cursor) gaps.push([cursor, s]);
        cursor = Math.max(cursor, e);
      });
      if (cursor < dayEnd) gaps.push([cursor, dayEnd]);
      if (!gaps.length) return { status: 'full', note: 'ไม่ว่างทั้งวัน', freeText: '' };
      const freeText = gaps.map(([s, e]) => `${bkkMsText(s, dayEnd)}–${bkkMsText(e, dayEnd)}`).join(', ');
      return { status: 'partial', note: `ว่างบางช่วง ${freeText}`, freeText };
    }

    const vehicles = activeVehicles().slice().sort((a, b) => Number(Boolean(a.demo)) - Number(Boolean(b.demo)));
    const monthBookings = bookings.filter((b) => b.status !== 'cancelled' && Store.isIso(b.pickup) && b.pickup < nextFirst && Store.normEnd(b) > first);
    const readyCount = vehicles.filter((v) => v.status === 'ready').length;
    let totalOccDays = 0;
    let topCarName = '—';
    let topCarDays = 0;
    const occByVehicle = new Map();
    vehicles.forEach((v) => {
      const dSet = new Set();
      monthBookings.forEach((b) => {
        if (b.vehicleId !== v.id || !Store.isBlocking(b)) return;
        let cur = b.pickup > first ? b.pickup : first;
        const end = Store.normEnd(b) < nextFirst ? Store.normEnd(b) : nextFirst;
        while (cur < end) { dSet.add(cur); cur = Store.addDays(cur, 1); }
      });
      occByVehicle.set(v.id, dSet.size);
      if (v.status === 'ready') totalOccDays += dSet.size;
      if (dSet.size > topCarDays) { topCarDays = dSet.size; topCarName = v.short || v.name; }
    });
    const avgOccPct = readyCount ? Math.round((totalOccDays / (readyCount * days)) * 100) : 0;
    const calSummary = $('#cal-summary');
    if (calSummary) {
      calSummary.innerHTML = `
        <div class="studio-cal-stat"><span>คิวในเดือน ${esc(thaiMonth(ym))}</span><strong>${monthBookings.length} รายการ</strong></div>
        <div class="studio-cal-stat"><span>อัตราการใช้รถเฉลี่ย</span><strong>${avgOccPct}%</strong></div>
        <div class="studio-cal-stat"><span>รถที่มีคิวหนาแน่นสุด</span><strong>${esc(topCarName)}${topCarDays ? ' (' + topCarDays + ' วัน)' : ''}</strong></div>`;
    }

    let html = `<div class="cal-scroll" role="region" aria-label="ปฏิทินรถประจำเดือน ${esc(thaiMonth(ym))}" tabindex="0">
      <div class="cal-inner" style="--days:${days}">${head.join('')}`;

    if (!vehicles.length) {
      html += '<div class="admin-empty"><strong>ยังไม่มีรถในร้าน</strong><p>เพิ่มรถได้ที่แท็บ “รถในร้าน” เพื่อเริ่มจัดคิวและดูปฏิทิน</p></div>';
    }
    vehicles.forEach((v) => {
      const events = eventsFor((b) => b.vehicleId === v.id);
      const lanes = Math.max(1, events.lanes || 1);
      const avail = dayIsos.map((iso) => ({ iso, ...availabilityFor(v.id, iso) }));
      const partials = avail.filter((a) => a.status === 'partial');
      const fulls = avail.filter((a) => a.status === 'full').length;
      const hasClosures = Store.vehicleClosures(v).length > 0;
      const vOccPct = Math.round(((occByVehicle.get(v.id) || 0) / days) * 100);
      html += `<div class="cal-row${v.status !== 'ready' ? ' is-off' : ''}" style="--lanes:${lanes}">
        <div class="cal-label">
          <div class="cal-label-car">
            <img src="${esc(vehicleImage(v))}" alt="" loading="lazy">
            <div style="min-width:0">
              <strong>${esc(v.short || v.name)}</strong>
              <small>${esc([v.plate ? 'ทะเบียน ' + v.plate : '', v.color || '', v.status !== 'ready' ? (VEHICLE_STATUS_LABEL[v.status] || v.status) : ''].filter(Boolean).join(' · ') || 'พร้อมให้เช่า')}</small>
            </div>
          </div>
          <span class="cal-rate">${v.dailyRate ? '฿' + money(v.dailyRate) + '/วัน' : 'ยังไม่ตั้งราคา'} <span class="cal-occ-pill">ใช้รถ ${vOccPct}%</span></span>
          ${Store.vehicleClosures(v).length ? '<small class="cal-closure-note">มีช่วงปิดซ่อม ' + Store.vehicleClosures(v).length + ' ช่วง</small>' : ''}
        </div>
        <div class="cal-days" style="--days:${days};--lanes:${lanes}">
          <div class="cal-cells">`;
      dayIsos.forEach((iso, idx) => {
        const wd = weekdayOf(iso);
        const a = avail[idx];
        const title = `${thaiDateLong(iso)} · ${a.note}${v.status !== 'ready' ? ' · ' + (VEHICLE_STATUS_LABEL[v.status] || v.status) : ''}`;
        html += `<button type="button" class="cal-cell${wd === 0 || wd === 6 ? ' is-weekend' : ''}${iso === today ? ' is-today' : ''}${iso < today ? ' is-past' : ''}${a.status === 'partial' ? ' is-partial' : ''}${a.status === 'full' ? ' is-full' : ''}" data-cal-day="${iso}" data-cal-vehicle="${esc(v.id)}" data-cal-free="${esc(a.freeText)}" title="${esc(title)}" aria-label="${esc(`เพิ่มการจองรถ ${v.name} วันที่ ${thaiDateLong(iso)} · ${a.note}`)}"><span>${idx + 1}</span></button>`;
      });
      let hint;
      if (v.status !== 'ready') hint = `<span>${esc(VEHICLE_STATUS_LABEL[v.status] || v.status)} — จองช่วงนี้ไม่ได้</span>`;
      else if (!events.length && !hasClosures) hint = '<span>ว่างทั้งเดือน</span>';
      else if (!events.length) hint = `<span>มีช่วงปิดซ่อม ${Store.vehicleClosures(v).length} ช่วง — วันที่ปิดจองไม่ได้</span>`;
      else if (partials.length) hint = `<span>ว่างบางช่วง: ${partials.map((a) => `${Number(a.iso.slice(-2))} (${a.freeText})`).join(' · ')}${fulls ? ` · ไม่ว่าง ${fulls} วัน` : ''}</span>`;
      else hint = '<span>ไม่ว่างทั้งเดือน</span>';
      html += `</div><div class="cal-bars">${barsHtml(events)}</div><div class="cal-free-hint">${hint}</div></div>
      </div>`;
    });

    const unassigned = eventsFor((b) => !b.vehicleId && (b.status === 'new' || b.status === 'pending'));
    const uLanes = Math.max(1, unassigned.lanes || 1);
    html += `<div class="cal-row cal-row--unassigned" style="--lanes:${uLanes}">
      <div class="cal-label">
        <strong>รอจัดสรรรถ</strong>
        <small>คำขอใหม่/กันคิวที่ยังไม่ระบุรถ</small>
        <span class="cal-rate">${unassigned.length} รายการในเดือนนี้</span>
      </div>
      <div class="cal-days" style="--days:${days};--lanes:${uLanes}">
        <div class="cal-cells">`;
    dayIsos.forEach((iso, idx) => {
      const wd = weekdayOf(iso);
      html += `<span class="cal-cell cal-cell--static${wd === 0 || wd === 6 ? ' is-weekend' : ''}${iso === today ? ' is-today' : ''}${iso < today ? ' is-past' : ''}"><span>${idx + 1}</span></span>`;
    });
    html += `</div><div class="cal-bars">${barsHtml(unassigned)}</div><div class="cal-free-hint">${unassigned.length ? '' : '<span>ไม่มีคำขอค้างจัดสรร</span>'}</div></div>
    </div></div></div>`;
    view.innerHTML = html;
  }

  // ---------- CUSTOMERS CRM ----------
  function buildCustomerDirectory() {
    const map = new Map();
    const keyFor = (lineUserId, phone, email, name) => {
      const uid = String(lineUserId || '').trim();
      if (uid) return 'uid:' + uid;
      const digits = String(phone || '').replace(/\D/g, '');
      if (digits.length >= 8) return 'tel:' + digits;
      const mail = String(email || '').trim().toLowerCase();
      if (mail) return 'mail:' + mail;
      return 'name:' + String(name || 'ไม่ระบุชื่อ').trim().toLowerCase();
    };

    const ensure = (key, seed) => {
      if (!map.has(key)) {
        map.set(key, {
          key,
          lineUserId: seed.lineUserId || '',
          name: seed.name || 'ไม่ระบุชื่อลูกค้า',
          phone: seed.phone || '',
          email: seed.email || '',
          lineId: seed.lineId || '',
          pictureUrl: seed.pictureUrl || '',
          isFollowing: seed.isFollowing === true,
          hasLine: Boolean(seed.lineUserId || seed.isFollowing),
          joinedAt: seed.joinedAt || '',
          lastSeenAt: seed.lastSeenAt || '',
          bookingCount: 0,
          completedCount: 0,
          activeRental: false,
          totalDays: 0,
          totalSpend: 0,
          totalPaid: 0,
          totalBalance: 0,
          idDocCount: 0,
          slipCount: 0,
          latestDate: '',
          latestCar: '',
          bookings: [],
        });
      }
      const cur = map.get(key);
      if (seed.name && (!cur.name || cur.name === 'ไม่ระบุชื่อลูกค้า' || cur.name === 'สมาชิก LINE')) cur.name = seed.name;
      if (seed.phone && !cur.phone) cur.phone = seed.phone;
      if (seed.email && !cur.email) cur.email = seed.email;
      if (seed.lineId && !cur.lineId) cur.lineId = seed.lineId;
      if (seed.pictureUrl && !cur.pictureUrl) cur.pictureUrl = seed.pictureUrl;
      if (seed.lineUserId && !cur.lineUserId) { cur.lineUserId = seed.lineUserId; cur.hasLine = true; }
      if (seed.isFollowing) { cur.isFollowing = true; cur.hasLine = true; }
      if (seed.lastSeenAt && seed.lastSeenAt > cur.lastSeenAt) cur.lastSeenAt = seed.lastSeenAt;
      return cur;
    };

    const serverCustomers = (typeof lineState !== 'undefined' && lineState.bootstrap && Array.isArray(lineState.bootstrap.customers))
      ? lineState.bootstrap.customers
      : [];
    serverCustomers.forEach((c) => {
      const k = keyFor(c.lineUserId, c.phone, c.email, c.displayName || c.name);
      ensure(k, {
        lineUserId: c.lineUserId || '',
        name: c.displayName || c.name || 'สมาชิก LINE',
        phone: c.phone || '',
        email: c.email || '',
        pictureUrl: c.pictureUrl || '',
        isFollowing: Boolean(c.isFollowing),
        joinedAt: c.joinedAt || '',
        lastSeenAt: c.lastSeenAt || '',
      });
    });

    activeBookings().forEach((b) => {
      const cust = b.customer || {};
      const k = keyFor(b.lineUserId, cust.phone, cust.email, cust.name);
      const entry = ensure(k, {
        lineUserId: b.lineUserId || '',
        name: cust.name || 'ไม่ระบุชื่อลูกค้า',
        phone: cust.phone || '',
        email: cust.email || '',
        lineId: cust.lineId || '',
        lastSeenAt: b.updatedAt || b.createdAt || '',
      });
      const t = Store.calcTotals(b);
      entry.bookings.push(b);
      entry.bookingCount += 1;
      if (['confirmed', 'picked_up', 'returned', 'closed'].includes(b.status)) entry.completedCount += 1;
      if (b.status === 'picked_up') entry.activeRental = true;
      if (b.status !== 'cancelled') {
        entry.totalDays += Math.max(0, Store.rentalDays(b));
        entry.totalSpend += Math.max(0, Number(t.total) || 0);
        entry.totalPaid += Math.max(0, Number(t.paid) || 0);
        entry.totalBalance += Math.max(0, Number(t.balance) || 0);
      }
      entry.idDocCount += Array.isArray(b.identityDocuments) ? b.identityDocuments.length : 0;
      entry.slipCount += Array.isArray(b.slips) ? b.slips.length : 0;
      const stamp = String(b.pickup || b.createdAt || '');
      if (stamp > entry.latestDate) {
        entry.latestDate = stamp;
        entry.latestCar = vehicleLabel(b.vehicleId) || b.preferredModel || '';
      }
    });

    return Array.from(map.values()).sort((a, b) => (b.totalSpend - a.totalSpend) || (b.bookingCount - a.bookingCount) || String(b.lastSeenAt).localeCompare(String(a.lastSeenAt)));
  }

  function customerInitials(name) {
    const clean = String(name || '').replace(/^(คุณ|นาย|นางสาว|นาง)\s*/i, '').trim();
    return (clean.slice(0, 2) || 'SW').toUpperCase();
  }

  function renderCustomers() {
    const all = buildCustomerDirectory();
    const repeatCount = all.filter((c) => c.bookingCount >= 2).length;
    const balanceCount = all.filter((c) => c.totalBalance > 0).length;
    const activeCount = all.filter((c) => c.activeRental).length;
    const lineCount = all.filter((c) => c.hasLine).length;
    const buyers = all.filter((c) => c.totalSpend > 0);
    const avgLtv = buyers.length ? Math.round(buyers.reduce((s, c) => s + c.totalSpend, 0) / buyers.length) : 0;

    const kpiNode = $('#customers-kpis');
    if (kpiNode) {
      kpiNode.innerHTML = `
        <div class="studio-kpi studio-kpi--sky">
          <div class="studio-kpi-top"><span class="studio-kpi-label">ลูกค้าทั้งหมด</span></div>
          <div class="studio-kpi-val">${all.length} ราย</div>
          <span class="studio-kpi-sub">เคยจองแล้ว ${buyers.length} ราย · เพื่อน LINE ${lineCount} ราย</span>
        </div>
        <div class="studio-kpi studio-kpi--emerald">
          <div class="studio-kpi-top"><span class="studio-kpi-label">ยอดเช่าเฉลี่ยต่อลูกค้า</span></div>
          <div class="studio-kpi-val">฿${money(avgLtv)}</div>
          <span class="studio-kpi-sub">คำนวณจากลูกค้าที่มีรายการเช่าจริง</span>
        </div>
        <div class="studio-kpi">
          <div class="studio-kpi-top"><span class="studio-kpi-label">ลูกค้าประจำ (2+ ครั้ง)</span></div>
          <div class="studio-kpi-val">${repeatCount} ราย</div>
          <span class="studio-kpi-sub">${all.length ? Math.round((repeatCount / all.length) * 100) : 0}% ของฐานลูกค้าทั้งหมด</span>
        </div>
        <div class="studio-kpi ${balanceCount ? 'studio-kpi--amber' : 'studio-kpi--emerald'}">
          <div class="studio-kpi-top"><span class="studio-kpi-label">มียอดค้างชำระ</span></div>
          <div class="studio-kpi-val">${balanceCount} ราย</div>
          <span class="studio-kpi-sub">กำลังเช่าอยู่ตอนนี้ ${activeCount} ราย</span>
        </div>`;
    }

    const pillsNode = $('#customers-filter-pills');
    if (pillsNode) {
      const defs = [
        { key: 'all', label: 'ทั้งหมด', count: all.length },
        { key: 'repeat', label: 'ลูกค้าประจำ', count: repeatCount },
        { key: 'active', label: 'กำลังเช่าอยู่', count: activeCount },
        { key: 'balance', label: 'มียอดค้างชำระ', count: balanceCount },
        { key: 'line', label: 'เชื่อมต่อ LINE OA', count: lineCount },
      ];
      pillsNode.innerHTML = defs.map((p) => `<button type="button" class="studio-filter-pill${state.customerFilter === p.key ? ' is-active' : ''}" data-customer-pill="${p.key}">${esc(p.label)}<b>${p.count}</b></button>`).join('');
    }

    const q = (state.customerQuery || '').trim().toLowerCase();
    let list = all;
    if (state.customerFilter === 'repeat') list = list.filter((c) => c.bookingCount >= 2);
    else if (state.customerFilter === 'active') list = list.filter((c) => c.activeRental);
    else if (state.customerFilter === 'balance') list = list.filter((c) => c.totalBalance > 0);
    else if (state.customerFilter === 'line') list = list.filter((c) => c.hasLine);
    if (q) {
      list = list.filter((c) => [c.name, c.phone, c.email, c.lineId, c.latestCar].join(' ').toLowerCase().includes(q));
    }

    const countNode = $('#customers-count');
    if (countNode) countNode.textContent = `แสดง ${list.length} จาก ${all.length} ราย`;
    const listNode = $('#customers-list');
    if (!listNode) return;
    if (!list.length) {
      listNode.innerHTML = '<div class="admin-empty" style="grid-column:1/-1"><strong>ไม่พบข้อมูลลูกค้าในกลุ่มนี้</strong><p>ลองล้างคำค้นหา หรือเชื่อมต่อ LINE แอดมินเพื่อซิงก์ฐานลูกค้าจริงจากเซิร์ฟเวอร์</p></div>';
      return;
    }

    listNode.innerHTML = list.map((c) => {
      const avatarHtml = c.pictureUrl
        ? `<img class="studio-avatar" src="${esc(c.pictureUrl)}" alt="" loading="lazy">`
        : `<span class="studio-avatar" aria-hidden="true">${esc(customerInitials(c.name))}</span>`;
      const contact = [c.phone, c.email, c.lineId].filter(Boolean).join(' · ') || 'เชื่อมต่อผ่าน LINE OA';
      return `<button type="button" class="studio-customer-card" data-open-customer="${esc(c.key)}">
        <div class="studio-cust-top">
          ${avatarHtml}
          <div class="studio-cust-ident">
            <strong>${esc(c.name)}</strong>
            <span>${esc(contact)}</span>
          </div>
        </div>
        <div class="studio-cust-badges">
          ${c.hasLine ? `<span class="studio-badge is-line">${c.isFollowing ? 'เพื่อน LINE OA' : 'เชื่อม LINE แล้ว'}</span>` : ''}
          ${c.bookingCount >= 2 ? '<span class="studio-badge is-gold">ลูกค้าประจำ</span>' : ''}
          ${c.activeRental ? '<span class="studio-badge is-emerald">กำลังเช่าอยู่</span>' : ''}
          ${c.totalBalance > 0 ? `<span class="studio-badge is-rose">ค้างชำระ ฿${money(c.totalBalance)}</span>` : ''}
          ${c.idDocCount ? `<span class="studio-badge">เอกสารตัวตน ${c.idDocCount}</span>` : ''}
        </div>
        <div class="studio-cust-stats">
          <div><span>จำนวนการจอง</span><strong>${c.bookingCount} ครั้ง (${c.totalDays} วัน)</strong></div>
          <div><span>ยอดเช่าสะสม</span><strong>฿${money(c.totalSpend)}</strong></div>
          <div><span>รถล่าสุด</span><strong>${esc(c.latestCar || 'ยังไม่เคยจอง')}</strong></div>
        </div>
      </button>`;
    }).join('');
  }

  function openCustomerProfile(customerKey) {
    const c = buildCustomerDirectory().find((item) => item.key === customerKey);
    if (!c || !el.customerBody) return;
    const avatarHtml = c.pictureUrl
      ? `<img class="studio-avatar" src="${esc(c.pictureUrl)}" alt="" style="width:56px;height:56px">`
      : `<span class="studio-avatar" style="width:56px;height:56px;font-size:20px">${esc(customerInitials(c.name))}</span>`;
    const sortedBookings = c.bookings.slice().sort((a, b) => String(b.pickup || b.createdAt || '').localeCompare(String(a.pickup || a.createdAt || '')));
    el.customerBody.innerHTML = `
      <div class="admin-dialog-head">
        <div style="display:flex;align-items:center;gap:14px">
          ${avatarHtml}
          <div>
            <h2 id="customer-dialog-title" style="margin:0">${esc(c.name)}</h2>
            <p class="studio-surface-sub" style="margin:4px 0 0">${esc([c.phone, c.email, c.lineId].filter(Boolean).join(' · ') || 'ลูกค้า LINE OA')}</p>
          </div>
        </div>
        <button class="admin-dialog-x" type="button" data-close-dialog aria-label="ปิดหน้าต่างข้อมูลลูกค้า">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
        </button>
      </div>
      <div class="studio-cust-stats" style="margin:14px 0 18px;padding:14px;border-radius:12px;background:var(--st-bg-subtle);border:1px solid var(--st-border)">
        <div><span>จองทั้งหมด</span><strong>${c.bookingCount} ครั้ง (${c.totalDays} วัน)</strong></div>
        <div><span>ยอดเช่าสะสม / ชำระแล้ว</span><strong>฿${money(c.totalSpend)} / ฿${money(c.totalPaid)}</strong></div>
        <div><span>ยอดค้างชำระ</span><strong style="color:${c.totalBalance > 0 ? 'var(--st-rose)' : 'var(--st-emerald)'}">฿${money(c.totalBalance)}</strong></div>
      </div>
      <div class="studio-cust-badges" style="margin-bottom:16px">
        ${c.hasLine ? `<span class="studio-badge is-line">${c.isFollowing ? 'เป็นเพื่อน LINE OA' : 'เชื่อมต่อ LINE แล้ว'}</span>` : '<span class="studio-badge">ยังไม่เชื่อม LINE</span>'}
        <span class="studio-badge">เอกสารยืนยันตัวตน ${c.idDocCount} ไฟล์</span>
        <span class="studio-badge">สลิปโอนเงิน ${c.slipCount} รายการ</span>
      </div>
      <h3 style="margin:0 0 10px;font-size:15px">ประวัติการจองทั้งหมด (${sortedBookings.length})</h3>
      ${sortedBookings.length ? `<div class="studio-queue-list">${sortedBookings.map((b) => {
        const t = Store.calcTotals(b);
        return `<article class="studio-queue-card">
          <img class="studio-car-thumb" src="${esc(vehicleImage(b.vehicleId, b.preferredModel))}" alt="">
          <div class="studio-queue-main">
            <div class="studio-queue-top"><strong>${esc(b.ref)}</strong> ${statusBadge(b)} ${payBadge(b)}</div>
            <div class="studio-queue-meta">${esc(vehicleLabel(b.vehicleId) || b.preferredModel || 'ไม่ระบุรถ')} · ${esc(dateRange(b))}</div>
          </div>
          <div class="studio-queue-actions">
            <span class="studio-queue-price">฿${money(t.total)}</span>
            <button type="button" class="studio-btn studio-btn--gold studio-btn--sm" data-open-booking="${esc(b.id)}">เปิดรายการ</button>
          </div>
        </article>`;
      }).join('')}</div>` : '<p class="admin-empty admin-empty--sm">ลูกค้าเพิ่มเพื่อน LINE OA แล้ว แต่ยังไม่มีรายการจอง</p>'}`;
    openDialog(el.customerDialog);
  }

  // ---------- FLEET ----------
  function renderFleet() {
    const node = $('#fleet-list');
    if (!node) return;
    const vehicles = activeVehicles();
    const bookings = activeBookings();
    const addBtn = $('#add-vehicle-btn');
    if (addBtn) addBtn.disabled = vehicles.length >= VEHICLE_LIMIT;
    const today = Store.todayIso();
    const ym = today.slice(0, 7);
    const { first, days, nextFirst } = monthDays(ym);
    const bkk = (ms) => new Date(ms + 7 * 3600000).toISOString();

    node.innerHTML = vehicles.map((v) => {
      const upcoming = bookings.filter((b) => b.vehicleId === v.id && ['new', 'pending', 'confirmed', 'picked_up'].includes(b.status)).length;
      const dSet = new Set();
      bookings.forEach((b) => {
        if (b.vehicleId !== v.id || !['pending', 'confirmed', 'picked_up', 'returned', 'closed'].includes(b.status) || !Store.isIso(b.pickup)) return;
        let cur = b.pickup > first ? b.pickup : first;
        const end = Store.normEnd(b) < nextFirst ? Store.normEnd(b) : nextFirst;
        while (cur < end) { dSet.add(cur); cur = Store.addDays(cur, 1); }
      });
      const occPct = Math.round((dSet.size / days) * 100);
      const closures = Store.vehicleClosures(v);
      const closureRows = closures.map((c) => {
        const s = bkk(c.range.start);
        const e = bkk(c.range.end);
        return `<li class="fleet-closure-item">
          <span>${esc(s.slice(0, 10))} ${esc(s.slice(11, 16))} → ${esc(e.slice(0, 10))} ${esc(e.slice(11, 16))}${c.reason ? ' · ' + esc(c.reason) : ''}</span>
          <button type="button" class="admin-text-link admin-text-link--danger" data-remove-closure="${esc(c.id)}" data-closure-vehicle="${esc(v.id)}">ลบ</button>
        </li>`;
      }).join('');
      return `<article class="studio-fleet-card${v.status !== 'ready' ? ' is-off' : ''}">
        <div class="studio-fleet-media">
          <img src="${esc(vehicleImage(v))}" alt="${esc(v.name)}" loading="lazy">
          <div class="studio-fleet-media-badges">
            <span class="st-badge ${v.status === 'ready' ? 'st-confirmed' : v.status === 'service' ? 'st-pending' : 'st-cancelled'}">${esc(VEHICLE_STATUS_LABEL[v.status] || v.status)}</span>
            <span class="studio-badge is-gold">ใช้รถเดือนนี้ ${occPct}%</span>
          </div>
        </div>
        <div class="studio-fleet-body">
          <div class="studio-fleet-head">
            <h3>${esc(v.name)} ${v.demo ? '<span class="admin-chip admin-chip--demo">ตัวอย่าง</span>' : ''}</h3>
            <p>${esc([v.color, v.plate ? 'ทะเบียน ' + v.plate : '', upcoming + ' คิวที่เกี่ยวข้อง'].filter(Boolean).join(' · '))}</p>
          </div>
          <dl class="studio-fleet-prices">
            <div><dt>รายวัน</dt><dd>${v.dailyRate ? '฿' + money(v.dailyRate) : 'ยังไม่ตั้ง'}</dd></div>
            <div><dt>รายเดือน</dt><dd>${v.monthlyRate ? '฿' + money(v.monthlyRate) : 'สอบถาม'}</dd></div>
          </dl>
          <div class="fleet-closures">
            <span>ช่วงปิดซ่อม/พักรถ: ${closures.length ? closures.length + ' ช่วง' : 'ไม่มี'}</span>
            ${closureRows ? `<ul>${closureRows}</ul>` : ''}
            ${state.closureVehicleId === v.id ? `<form class="closure-form" data-closure-form="${esc(v.id)}" novalidate>
              <div class="admin-form-grid">
                <label class="admin-field"><span>เริ่มปิด (วันที่)</span><input name="from" type="date" required></label>
                <label class="admin-field"><span>เวลาเริ่ม</span><input name="fromTime" type="time"></label>
                <label class="admin-field"><span>ถึงวันที่</span><input name="to" type="date" required></label>
                <label class="admin-field"><span>เวลาสิ้นสุด</span><input name="toTime" type="time"></label>
                <label class="admin-field admin-field--full"><span>เหตุผล / หมายเหตุ</span><input name="reason" type="text" maxlength="120" placeholder="เช่น เข้าศูนย์เช็กระยะ"></label>
              </div>
              <div class="admin-alert admin-alert--danger" data-closure-error hidden></div>
              <div class="admin-form-actions">
                <button type="button" class="studio-btn studio-btn--ghost studio-btn--sm" data-toggle-closure="${esc(v.id)}">ยกเลิก</button>
                <button type="submit" class="studio-btn studio-btn--gold studio-btn--sm">บันทึก</button>
              </div>
            </form>` : ''}
          </div>
          <div class="studio-fleet-foot">
            <button type="button" class="studio-btn studio-btn--ghost studio-btn--sm" data-edit-vehicle="${esc(v.id)}">แก้ไขรถ</button>
            <button type="button" class="studio-btn studio-btn--ghost studio-btn--sm" data-toggle-closure="${esc(v.id)}">${state.closureVehicleId === v.id ? 'ปิดฟอร์ม' : '+ ปิดซ่อม'}</button>
            <button type="button" class="studio-btn studio-btn--ghost studio-btn--sm" data-admin-tab-link="calendar">ดูคิว</button>
            <button type="button" class="admin-text-link admin-text-link--danger" style="margin-left:auto" data-delete-vehicle="${esc(v.id)}">ลบ</button>
          </div>
        </div>
      </article>`;
    }).join('');
  }

  // ---------- DOCUMENTS ----------
  // Standalone download styles: fixed light paper, centred S logo and A4 print layout.
  const DOC_LIGHT_CSS = `
    @page{size:A4;margin:12mm 10mm}
    *{box-sizing:border-box}
    body.doc-download{margin:0;padding:24px;background:#f3efe6;color:#14202e;font-family:"Noto Sans Thai","Sarabande","Leelawadee UI",Tahoma,system-ui,sans-serif}
    .doc-sheet{--ink:#14202e;--navy:#12233b;--muted:#5d6572;--gold:#8a6524;--gold-bg:#f6efe2;--line:#d8cfbf;--paper:#ffffff;box-sizing:border-box;max-width:820px;margin:0 auto;padding:34px 38px;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:14px;font-family:"Noto Sans Thai","Sarabande","Leelawadee UI",Tahoma,system-ui,sans-serif;line-height:1.6}
    .doc-sheet *{box-sizing:border-box}
    .doc-head{display:flex;justify-content:space-between;gap:18px;border-bottom:2px solid #b58b3e;padding-bottom:14px;margin-bottom:18px}
    .doc-brandmark{display:flex;gap:10px;align-items:center}
    .doc-logo{display:grid;place-items:center;width:46px;height:46px;flex:none;border-radius:50%;background:#142b4b;color:#f7e3bd;font-family:"Noto Sans Thai","Sarabande","Leelawadee UI",Tahoma,system-ui,sans-serif;font-size:22px;font-weight:800;line-height:1;letter-spacing:0;text-align:center;text-indent:0;box-shadow:inset 0 0 0 1px rgba(241,214,164,.35);-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .doc-brandmark strong{display:block;font-size:17px;letter-spacing:.06em;color:#12233b}
    .doc-brandmark > div > span{display:block;font-size:12px;line-height:1.5;color:#5d6572}
    .doc-title{flex:1 1 14rem;min-width:0;text-align:right}
    .doc-title h1{margin:0;font-size:22px;color:#12233b}
    .doc-title .doc-no{margin:4px 0 0;font-weight:700;color:#8a6524}
    .doc-kicker{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.08em;color:#8a6524;text-transform:uppercase}
    .doc-demo-stamp{display:inline-block;padding:2px 8px;border:1px dashed rgba(138,101,36,.7);border-radius:999px;font-size:10px;font-weight:800;letter-spacing:.06em;color:#8a6524}
    .doc-meta{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px 14px;margin:0 0 16px}
    .doc-meta div{border:1px solid #d8cfbf;border-radius:10px;padding:8px 10px}
    .doc-meta dt{font-size:11px;color:#5d6572}
    .doc-meta dd{margin:2px 0 0;font-weight:700;font-size:13px}
    .doc-parties{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:0 0 16px}
    .doc-party{border:1px solid #d8cfbf;border-radius:10px;padding:10px 12px}
    .doc-party h3{margin:0 0 4px;font-size:12px;letter-spacing:.04em;color:#8a6524}
    .doc-party p{margin:0;font-size:13px}
    .doc-table{width:100%;border-collapse:collapse;margin:0 0 14px;font-size:13px}
    .doc-table th,.doc-table td{border:1px solid #d8cfbf;padding:8px 10px;text-align:left;vertical-align:top}
    .doc-table th{background:#f6efe2;color:#12233b;font-size:12px}
    .doc-table td.num,.doc-table th.num{text-align:right;white-space:nowrap}
    .doc-totals{margin:0 0 14px auto;max-width:340px;border:1px solid #d8cfbf;border-radius:10px;overflow:hidden}
    .doc-total-row{display:flex;justify-content:space-between;gap:14px;padding:7px 12px;font-size:13px;border-bottom:1px solid #eee7da}
    .doc-total-row:last-child{border-bottom:0}
    .doc-total-row strong{color:#12233b}
    .doc-total-row.doc-grand{background:#f6efe2;font-weight:800;font-size:14px}
    .doc-note{font-size:12px;color:#5d6572;margin:8px 0 0}
    .doc-terms{margin:10px 0 0;font-size:13px}
    .doc-terms h3{margin:0 0 4px;font-size:13px;color:#12233b}
    .doc-terms p{margin:0 0 4px}
    .doc-signs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px;margin-top:28px;break-inside:avoid;page-break-inside:avoid}
    .doc-sign{text-align:center;font-size:12px;color:#5d6572;break-inside:avoid;page-break-inside:avoid}
    .doc-sign i{display:block;border-bottom:1px dashed #8a6524;height:42px;margin-bottom:6px}
    .doc-foot{margin-top:20px;padding-top:10px;border-top:1px solid #d8cfbf;font-size:11px;color:#5d6572;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;break-inside:avoid;page-break-inside:avoid;break-before:avoid;page-break-before:avoid}
    @media print{
      html,body.doc-download{margin:0;padding:0;background:#fff}
      .doc-sheet{width:auto;max-width:none;margin:0;padding:0;border:0;border-radius:0;background:#fff;color:#14202e;box-shadow:none;font-size:11.4pt;line-height:1.45;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .doc-sheet *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .doc-logo{display:grid;place-items:center;width:2.5rem;height:2.5rem;border:0;background:#142b4b;color:#f7e3bd;font-size:1.25rem;line-height:1;box-shadow:inset 0 0 0 1px rgba(241,214,164,.35)}
      .doc-head{align-items:flex-start;gap:.6rem 1rem;margin-bottom:.65rem;padding-bottom:.5rem;break-inside:avoid;page-break-inside:avoid}
      .doc-brandmark{gap:.5rem}
      .doc-brandmark strong{margin-bottom:.1rem;font-size:11.5pt;line-height:1.25}
      .doc-brandmark > div > span{font-size:7.8pt;line-height:1.35}
      .doc-title h1{margin-top:.1rem;font-size:15pt;line-height:1.25}
      .doc-title .doc-no{margin-top:.1rem;font-size:9pt;line-height:1.3}
      .doc-demo-stamp{padding:.1rem .42rem;font-size:7.6pt;line-height:1.35}
      .doc-meta{gap:.3rem .42rem;margin-bottom:.55rem}
      .doc-meta div{padding:.3rem .45rem;border-radius:.45rem;break-inside:avoid;page-break-inside:avoid}
      .doc-meta dt{font-size:7.8pt;line-height:1.35}
      .doc-meta dd{margin-top:.08rem;font-size:9pt;line-height:1.38}
      .doc-parties{gap:.45rem;margin-bottom:.55rem}
      .doc-party{padding:.36rem .48rem;border-radius:.45rem;break-inside:avoid;page-break-inside:avoid}
      .doc-party h3{margin-bottom:.12rem;font-size:7.8pt;line-height:1.3}
      .doc-party p{font-size:8.8pt;line-height:1.45}
      .doc-table{margin-bottom:.5rem;font-size:9pt;break-inside:avoid;page-break-inside:avoid}
      .doc-table th,.doc-table td{padding:.3rem .42rem;line-height:1.4}
      .doc-table th{font-size:8pt}
      .doc-table tr{break-inside:avoid;page-break-inside:avoid}
      .doc-totals{max-width:20rem;margin-bottom:.5rem;border-radius:.45rem;break-inside:avoid;page-break-inside:avoid}
      .doc-total-row{padding:.26rem .55rem;font-size:9pt;line-height:1.4}
      .doc-total-row.doc-grand{font-size:9.4pt}
      .doc-note{margin-top:.32rem;font-size:8.2pt;line-height:1.42;break-inside:avoid;page-break-inside:avoid}
      .doc-terms{margin-top:.45rem;font-size:9.4pt;line-height:1.5}
      .doc-terms h3{margin-bottom:.18rem;font-size:9.5pt}
      .doc-terms p{margin-bottom:.14rem;break-inside:avoid;page-break-inside:avoid}
      .doc-signs{gap:.65rem 1.2rem;margin-top:1.05rem;break-inside:avoid;page-break-inside:avoid;break-after:avoid;page-break-after:avoid}
      .doc-sign{font-size:9pt;line-height:1.42;break-inside:avoid;page-break-inside:avoid}
      .doc-sign i{height:2.15rem;margin-bottom:.25rem}
      .doc-foot{margin-top:.7rem;padding-top:.4rem;font-size:7.8pt;line-height:1.4;break-inside:avoid;page-break-inside:avoid;break-before:avoid;page-break-before:avoid}
    }
    .doc-sheet.doc-contract-company{max-width:210mm;padding:8mm 10mm 6mm;background:#fff;color:#222;border:1px solid #d8e4ef;border-radius:6px;font-family:"Leelawadee UI","Sarabun","Noto Sans Thai","Tahoma",sans-serif;font-size:10pt;line-height:1.45}
    .doc-contract-company .bf-head{display:flex;justify-content:space-between;align-items:flex-start;gap:6mm}
    .doc-contract-company .bf-head-left{max-width:132mm}
    .doc-contract-company .bf-head-left img{width:63mm;height:auto;display:block;margin:0 0 1.6mm -1mm}
    .doc-contract-company .bf-co{font-weight:700;font-size:12pt;color:#111;margin-bottom:.8mm}
    .doc-contract-company .bf-info{color:#6b6b6b;font-size:9.6pt;line-height:1.5}
    .doc-contract-company .bf-doc{text-align:right;padding-top:1mm;flex:0 0 auto}
    .doc-contract-company .bf-doc .bf-t{color:#1b86c9;font-size:25pt;font-weight:700;line-height:1.1}
    .doc-contract-company .bf-doc .bf-no{font-size:14pt;font-weight:700;color:#111;margin-top:1mm}
    .doc-contract-company .bf-doc .bf-sub{font-size:8.4pt;color:#6b6b6b;margin-top:.8mm}
    .doc-contract-company .bf-rule{height:1.4mm;background:#1b86c9;margin:2.2mm 0 0}
    .doc-contract-company table.bf-info-grid{width:100%;border-collapse:collapse;table-layout:fixed}
    .doc-contract-company table.bf-info-grid td{padding:1.5mm 0;border-bottom:.4pt solid #ececec;vertical-align:middle}
    .doc-contract-company table.bf-info-grid .lbl{color:#7a7a7a;font-size:9.6pt}
    .doc-contract-company table.bf-info-grid .val{font-weight:700;color:#161616;font-size:10.4pt;padding-right:2mm}
    .doc-contract-company table.bf-price{width:100%;border-collapse:collapse;margin-top:2.4mm;table-layout:fixed}
    .doc-contract-company table.bf-price th{background:#e9f3fb;color:#1b86c9;font-weight:700;font-size:9.8pt;padding:1.8mm 2mm;text-align:right}
    .doc-contract-company table.bf-price th:first-child{text-align:left}
    .doc-contract-company table.bf-price thead tr{border-bottom:1pt solid #1b86c9}
    .doc-contract-company table.bf-price td{padding:1.6mm 2mm;border-bottom:.4pt solid #ededed;text-align:right;font-size:10pt}
    .doc-contract-company table.bf-price td:first-child{text-align:left}
    .doc-contract-company table.bf-price tr.after td{background:#f1f6fb;font-weight:700;border-bottom:none}
    .doc-contract-company table.bf-price tr.grand td{border-bottom:none;font-weight:700;font-size:12pt;padding-top:2mm;padding-bottom:1.4mm}
    .doc-contract-company table.bf-price tr.grand td:last-child{color:#1b6fc0;font-size:14pt}
    .doc-contract-company table.bf-price tr.deduct td{border-bottom:none;color:#555;padding-top:.6mm;padding-bottom:1.4mm}
    .doc-contract-company table.bf-price tr.deduct td:last-child{color:#2f9e58;font-weight:700;font-size:10.6pt}
    .doc-contract-company table.bf-price tr.balance td{background:#e9f3fb;font-weight:700;font-size:10.8pt;border-bottom:none;padding:1.8mm 2mm}
    .doc-contract-company table.bf-price tr.balance td:first-child{border-radius:1.2mm 0 0 1.2mm}
    .doc-contract-company table.bf-price tr.balance td:last-child{border-radius:0 1.2mm 1.2mm 0;color:#d93025;font-size:12.5pt}
    .doc-contract-company .bf-terms{display:flex;gap:8mm;margin-top:3mm}
    .doc-contract-company .bf-terms .col-l{width:47%}
    .doc-contract-company .bf-terms .col-r{width:53%}
    .doc-contract-company .bf-sec{font-weight:700;color:#111;font-size:10.2pt;margin-bottom:.6mm}
    .doc-contract-company .bf-item{padding-left:5mm;text-indent:-5mm;font-size:9.6pt;line-height:1.55;color:#222}
    .doc-contract-company .bf-gap{height:2.6mm}
    .doc-contract-company .bf-pay{margin-top:3.4mm}
    .doc-contract-company .bf-pay-row{display:flex;font-size:9.8pt;line-height:1.6}
    .doc-contract-company .bf-pay-row .k{width:31mm;color:#7a7a7a}
    .doc-contract-company .bf-pay-row .v{font-weight:700;color:#161616}
    .doc-contract-company .bf-sign{display:flex;gap:6mm;margin:4.5mm 0 0 auto;width:118mm;align-items:flex-end}
    .doc-contract-company .bf-sign .box{flex:1;text-align:center}
    .doc-contract-company .bf-sign .sig-slot{min-height:10mm;max-height:14mm;display:flex;align-items:flex-end;justify-content:center;padding-bottom:.8mm}
    .doc-contract-company .bf-sign .sig-img{display:block;max-width:100%;max-height:13mm;width:auto;height:auto;object-fit:contain}
    .doc-contract-company .bf-sign .line{border-bottom:.6pt solid #bdbdbd}
    .doc-contract-company .bf-sign .cap{font-size:10.2pt;color:#444;margin-top:1.4mm;font-weight:700}
    .doc-contract-company .bf-sign .sig-meta{font-size:7.6pt;color:#555;line-height:1.35;margin-top:.5mm}
    .doc-contract-company .bf-endline{border-top:.6pt solid #cfcfcf;margin-top:3mm;padding-top:1.4mm;text-align:right;color:#6b6b6b;font-size:9.4pt}
    @media print{@page{size:A4;margin:0}body.doc-download .doc-sheet.doc-contract-company{border:0;border-radius:0;width:210mm;height:297mm;padding:8mm 10mm 6mm}}
`;

  function docParts(b, type, opts) {
    const o = opts || {};
    const s = o.settings || state.db.settings;
    const v = o.vehicle !== undefined ? o.vehicle : getVehicle(b.vehicleId);
    const t = Store.calcTotals(b);
    const issueIso = o.issueIso || Store.todayIso();
    const isContract = type === 'contract';
    const cust = b.customer || {};
    const vehicleName = v ? v.name : (b.preferredModel || 'รถตามที่ตกลง');
    return { s, v, t, issueIso, isContract, cust, vehicleName, versionNo: Number(o.versionNo) || 0, reason: o.reason || '' };
  }

  function buildDocHtml(b, type, opts) {
    const { s, v, t, issueIso, isContract, cust, vehicleName, versionNo, reason } = docParts(b, type, opts);
    const typeLabel = TYPE_LABEL[b.type] || 'รายวัน';
    const unitLabel = UNIT_LABEL[b.type] || 'วัน';
    const payText = PAY_LABEL[payState(b)];
    const shopContact = [
      s.phone ? 'โทร ' + s.phone : '',
      s.lineId ? 'LINE ' + s.lineId : '',
      s.facebook ? 'Facebook: ' + s.facebook.replace(/^https?:\/\/(www\.)?facebook\.com\//i, '') : '',
    ].filter(Boolean).join(' · ');
    const custContact = [
      cust.phone ? 'โทร ' + cust.phone : '',
      cust.lineId ? 'LINE ' + cust.lineId : '',
      cust.email ? cust.email : '',
    ].filter(Boolean).join(' · ');
    const demoStamp = '<span class="doc-demo-stamp">ตัวอย่าง · PREVIEW · ห้ามใช้จริง</span>';
    const versionText = versionNo ? ` · ฉบับที่ ${versionNo}` : '';
    const versionMeta = versionNo ? `<div><dt>ฉบับเอกสาร</dt><dd>ฉบับที่ ${versionNo}${reason ? ' · ' + esc(reason) : ''}</dd></div>` : '';

    if (!isContract) {
      const deliveryRow = t.delivery > 0 ? `<tr><td>ค่าบริการรับ–ส่งรถ</td><td>ตามที่ตกลง</td><td class="num">1</td><td class="num">${money(t.delivery)}</td><td class="num">${money(t.delivery)}</td></tr>` : '';
      const discountRow = t.discount > 0 ? `<tr><td>ส่วนลด</td><td>ตามที่ตกลง</td><td class="num">1</td><td class="num">-</td><td class="num">-${money(t.discount)}</td></tr>` : '';
      const depositBlock = t.deposit > 0 ? `<div class="doc-total-row"><span>เงินประกัน (คืนเมื่อคืนรถตามเงื่อนไข)</span><strong>${money(t.deposit)} บาท</strong></div><div class="doc-total-row"><span>สถานะเงินประกัน</span><strong>${DEPOSIT_LABEL[b.depositStatus] || DEPOSIT_LABEL.none}</strong></div>` : '';
      return `<article class="doc-sheet doc-invoice" data-doc-type="invoice" data-doc-version-no="${versionNo || 0}">
        <header class="doc-head">
          <div class="doc-brandmark">
            <span class="doc-logo" aria-hidden="true">S</span>
            <div><strong>${esc(s.shopName || 'Safeway Car Rentals')}</strong><span>รถเช่ารายวันและรายเดือน · กรุงเทพฯ</span><span>${esc(shopContact)}</span></div>
          </div>
          <div class="doc-title">
            <span class="doc-kicker">${demoStamp}</span>
            <h1>ใบแจ้งหนี้ / ใบเสร็จรับเงิน</h1>
            <p class="doc-no">เลขที่ ${esc(b.invoiceNo || '—')}${esc(versionText)}</p>
          </div>
        </header>
        <dl class="doc-meta">
          <div><dt>วันที่ออกเอกสาร</dt><dd>${esc(thaiDateLong(issueIso))}</dd></div>
          <div><dt>เลขอ้างอิงการจอง</dt><dd>${esc(b.ref || '—')}</dd></div>
          <div><dt>สถานะการชำระ</dt><dd>${esc(payText)}</dd></div>
          ${versionMeta}
        </dl>
        <div class="doc-parties">
          <div class="doc-party"><h3>ผู้ให้บริการ (ร้าน)</h3><p><strong>${esc(s.shopName || 'Safeway Car Rentals')}</strong><br>${esc(shopContact || '—')}${s.address ? '<br>' + esc(s.address) : ''}</p></div>
          <div class="doc-party"><h3>ลูกค้า</h3><p><strong>${esc(cust.name || '—')}</strong><br>${esc(custContact || '—')}${cust.address ? '<br>' + esc(cust.address) : ''}</p></div>
        </div>
        <table class="doc-table">
          <thead><tr><th>รายการ</th><th>รายละเอียด</th><th class="num">จำนวน</th><th class="num">หน่วยละ</th><th class="num">รวม (บาท)</th></tr></thead>
          <tbody>
            <tr>
              <td>ค่าเช่ารถ ${esc(vehicleName)}${v && v.plate ? ' (' + esc(v.plate) + ')' : ''}</td>
              <td>${esc(typeLabel)} · รับรถ ${esc(thaiDate(b.pickup))}${b.pickupTime ? ' ' + esc(b.pickupTime) : ''} → คืนรถ ${esc(thaiDate(b.return))}${b.returnTime ? ' ' + esc(b.returnTime) : ''}${b.type === 'monthly' ? ' · ' + Store.rentalDays(b) + ' วัน' : ''}</td>
              <td class="num">${t.units} ${esc(unitLabel)}</td>
              <td class="num">${money(t.rate)}</td>
              <td class="num">${money(t.rent)}</td>
            </tr>
            ${deliveryRow}${discountRow}
          </tbody>
        </table>
        <div class="doc-totals">
          <div class="doc-total-row"><span>ยอดรวมค่าเช่า</span><strong>${money(t.total)} บาท</strong></div>
          <div class="doc-total-row"><span>ชำระแล้ว</span><strong>${money(t.paid)} บาท</strong></div>
          <div class="doc-total-row doc-grand"><span>ยอดคงเหลือ</span><strong>${money(t.balance)} บาท</strong></div>
          ${depositBlock}
        </div>
        <p class="doc-note">วิธีชำระเงิน: ${esc(METHOD_LABEL[b.paymentMethod] || '—')}${b.paymentNote ? ' · ' + esc(b.paymentNote) : ''}${s.paymentNote ? '<br>ช่องทางชำระเงินของร้าน: ' + esc(s.paymentNote) : ''}${b.customerNote ? '<br>หมายเหตุลูกค้า: ' + esc(b.customerNote) : ''}</p>
        <p class="doc-note">${esc(s.invoiceNote || '')}</p>
        <div class="doc-signs">
          <div class="doc-sign"><i></i>ผู้รับเงิน / ผู้มีอำนาจลงนาม<br><small>วันที่ ......../......../........</small></div>
          <div class="doc-sign"><i></i>ลูกค้า / ผู้ชำระเงิน<br><small>วันที่ ......../......../........</small></div>
        </div>
        <footer class="doc-foot"><span>${esc(s.shopName || 'Safeway Car Rentals')}${s.phone ? ' · โทร ' + esc(s.phone) : ''}${s.lineId ? ' · LINE ' + esc(s.lineId) : ''}</span><span>เอกสารตัวอย่างสำหรับพรีวิว — ข้อมูลสมมติ ห้ามใช้แทนเอกสารจริง</span></footer>
      </article>`;
    }

    const slashDate = (iso) => {
      const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? `${m[3]}/${m[2]}/${m[1]}` : '—';
    };
    const timeTh = (val) => {
      const str = String(val || '09:00').trim().replace(/\s*น\.?$/, '');
      return str ? `${str} น.` : '-';
    };
    const safeImg = (val) => {
      const str = String(val || '').trim();
      return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(str) && str.length <= 520000 ? str : '';
    };
    const logoSrc = (opts && opts.logoSrc) || 'assets/safeway-logo.png';
    const insurance = Number(b.insuranceDepositAmount ?? t.deposit ?? 0) || 0;
    const bookingDeposit = Number(b.bookingDepositAmount ?? 1000) || 1000;
    const grandTotal = t.total + insurance;
    const deductAmount = Math.max(t.paid || 0, b.depositStatus === 'confirmed' ? bookingDeposit : 0) || (t.paid || bookingDeposit);
    const pickupBalance = Math.max(0, grandTotal - deductAmount);
    const destProvince = b.destinationProvinceName || 'กทม';
    const pickupPlace = String(b.pickupLocation || b.customerNote || '-').trim().slice(0, 64) || '-';
    const custSigImg = safeImg(b.contractSignatureImage);
    const lessorSigImg = safeImg(b.lessorSignatureImage);
    const bankName = (s.paymentInfo && s.paymentInfo.bankName) || s.bankName || 'ธนาคารกสิกรไทย';
    const accountName = (s.paymentInfo && s.paymentInfo.accountName) || s.bankAccountName || 'บริษัท เซฟเวย์ลักซ์ซูรี่คาร์ส จำกัด';
    const accountNo = (s.paymentInfo && s.paymentInfo.accountNo) || s.bankAccountNo || '219-1-10937-9';
    const shopPhoneDigits = String(s.phone || '081-619-9245').replace(/\D/g, '');
    const shopPhone = shopPhoneDigits.length === 10 ? `${shopPhoneDigits.slice(0, 3)}-${shopPhoneDigits.slice(3, 6)}-${shopPhoneDigits.slice(6)}` : (s.phone || '081-619-9245');
    const shopLine = s.lineId || '@603cjcmq';
    const docRef = b.ref || b.contractNo || '—';
    return `<article class="doc-sheet doc-contract doc-contract-company" data-doc-type="contract" data-doc-version-no="${versionNo || 0}">
      <div class="bf-head">
        <div class="bf-head-left">
          <img src="${esc(logoSrc)}" alt="Safeway Car Rentals">
          <div class="bf-co">บริษัท เซฟเวย์ลักซ์ซูรี่คาร์ส จำกัด</div>
          <div class="bf-info">
            ตลาดสบายใจ 2/7 ห้อง A03 ถนนบรมราชชนนี แขวงศาลาธรรมสพน์ เขตทวีวัฒนา กรุงเทพฯ 10170<br>
            เลขประจำตัวผู้เสียภาษี 0105568037395 · โทร ${esc(shopPhone)}<br>
            safewaycarrentals789@gmail.com · Line: ${esc(shopLine)}
          </div>
        </div>
        <div class="bf-doc">
          <div class="bf-t">ใบจองรถ</div>
          <div class="bf-no">${esc(docRef)}</div>
          ${b.contractNo && b.contractNo !== docRef ? `<div class="bf-sub">${esc(b.contractNo)}${esc(versionText)}</div>` : (versionText ? `<div class="bf-sub">${esc(versionText.replace(/^\s*·\s*/, ''))}</div>` : '')}
        </div>
      </div>
      <div class="bf-rule"></div>
      <table class="bf-info-grid">
        <colgroup><col style="width:20%"><col style="width:33%"><col style="width:20%"><col style="width:27%"></colgroup>
        <tr>
          <td class="lbl">ชื่อผู้จอง</td><td class="val">${esc(cust.name || '-')}</td>
          <td class="lbl">เบอร์ติดต่อ</td><td class="val">${esc(cust.phone || '-')}</td>
        </tr>
        <tr>
          <td class="lbl">รถที่จอง</td><td class="val">${esc(vehicleName)}${v && v.plate ? ' (' + esc(v.plate) + ')' : ''}</td>
          <td class="lbl">บริษัท</td><td class="val">${esc(cust.company || '-')}</td>
        </tr>
        <tr>
          <td class="lbl">วันที่ออกเอกสาร</td><td class="val">${esc(slashDate(issueIso))}</td>
          <td class="lbl">จังหวัดปลายทาง</td><td class="val">${esc(destProvince)}</td>
        </tr>
        <tr>
          <td class="lbl">วันที่รับ - คืนรถ</td>
          <td class="val" colspan="3">${esc(slashDate(b.pickup))} ${esc(timeTh(b.pickupTime))} — ${esc(slashDate(b.return))} ${esc(timeTh(b.returnTime))}</td>
        </tr>
        <tr>
          <td class="lbl">ระยะเวลาเช่า</td><td class="val">${esc(String(t.units) + ' ' + unitLabel)}</td>
          <td class="lbl">เวลารับรถ</td><td class="val">${esc(timeTh(b.pickupTime))}</td>
        </tr>
        <tr>
          <td class="lbl">สถานที่รับรถ</td><td class="val">${esc(pickupPlace)}</td>
          <td class="lbl">เวลาคืนรถ</td><td class="val">${esc(timeTh(b.returnTime))}</td>
        </tr>
      </table>
      <table class="bf-price">
        <colgroup><col style="width:46%"><col style="width:14%"><col style="width:20%"><col style="width:20%"></colgroup>
        <thead><tr><th>รายการ</th><th>จำนวน</th><th>ราคาต่อหน่วย</th><th>จำนวนเงิน</th></tr></thead>
        <tbody>
          <tr><td>ค่าเช่ารถ</td><td>${esc(String(t.units))}</td><td>${money(t.rate)}</td><td>${money(t.rent)}</td></tr>
          ${t.delivery > 0 ? `<tr><td>จัดส่งรถนอกสถานที่</td><td>1</td><td>${money(t.delivery)}</td><td>${money(t.delivery)}</td></tr>` : ''}
          ${t.discount > 0 ? `<tr><td>ส่วนลด</td><td>1</td><td>-</td><td>-${money(t.discount)}</td></tr>` : ''}
          <tr class="after"><td>ยอดหลังหักส่วนลด</td><td></td><td></td><td>${money(t.total)}</td></tr>
          <tr><td>ค่ามัดจำ (คืนให้ ณ วันที่คืนรถ)</td><td>1</td><td>${money(insurance)}</td><td>${money(insurance)}</td></tr>
          <tr class="grand"><td>ยอดรวมทั้งสิ้น</td><td></td><td></td><td>${money(grandTotal)} บาท</td></tr>
          <tr class="deduct"><td>หักเงินจอง (ชำระแล้ว)</td><td></td><td></td><td>${deductAmount > 0 ? '-' : ''}${money(deductAmount)} บาท</td></tr>
          <tr class="balance"><td>ยอดคงเหลือชำระ ณ วันรับรถ</td><td></td><td></td><td>${money(pickupBalance)} บาท</td></tr>
        </tbody>
      </table>
      <div class="bf-terms">
        <div class="col-l">
          <div class="bf-sec">* เงื่อนไขการจองรถ</div>
          <div class="bf-item">1. โอนเงินจอง ${money(bookingDeposit)} บาท</div>
          <div class="bf-item">2. กรุณาส่งหลักฐานการโอนเงินจองทาง Line@ หรือ Facebook</div>
          <div class="bf-item">3. สงวนสิทธิ์การล็อกคิวรถให้ลูกค้าที่ชำระเงินจองแล้วเท่านั้น</div>
          <div class="bf-item">4. สงวนสิทธิ์ไม่คืนเงินจองกรณียกเลิกการเช่า กรุณาตรวจสอบข้อมูลในใบจองให้ถูกต้อง</div>
        </div>
        <div class="col-r">
          <div class="bf-sec">* เอกสารวันรับรถ</div>
          <div class="bf-item">1. แสดงบัตรประชาชนตัวจริง พร้อมใบขับขี่</div>
          <div class="bf-gap"></div>
          <div class="bf-sec">* การส่งคืนรถ</div>
          <div class="bf-item">1. คืนรถช้าได้ไม่เกิน 1 ชั่วโมงโดยไม่มีค่าปรับ ตั้งแต่ชั่วโมงที่ 2 ปรับชั่วโมงละ 200 บาท เกิน 400 บาทคิดเป็น 1 วัน เศษเกิน 30 นาทีคิดเป็น 1 ชั่วโมง</div>
          <div class="bf-item">2. ค่าทำความสะอาด 150 บาท หักจากเงินมัดจำ เฉพาะกรณีที่รถสกปรกเกินปกติ สอบถามรายละเอียดได้จากเจ้าหน้าที่</div>
        </div>
      </div>
      <div class="bf-pay">
        <div class="bf-sec">ช่องทางการชำระเงิน</div>
        <div class="bf-pay-row"><span class="k">ธนาคาร</span><span class="v">${esc(bankName)}</span></div>
        <div class="bf-pay-row"><span class="k">ชื่อบัญชี</span><span class="v">${esc(accountName)}</span></div>
        <div class="bf-pay-row"><span class="k">เลขที่บัญชี</span><span class="v">${esc(accountNo)}</span></div>
        <div class="bf-pay-row"><span class="k">โอนเงินจอง</span><span class="v">${money(bookingDeposit)} บาท</span></div>
      </div>
      <div class="bf-sign">
        <div class="box">
          <div class="sig-slot">${custSigImg ? `<img class="sig-img" src="${esc(custSigImg)}" alt="ลายมือชื่อผู้จอง">` : ''}</div>
          <div class="line"></div>
          <div class="cap">ผู้จอง</div>
          ${b.contractSignerName || b.contractSignedAt ? `<div class="sig-meta"><strong>${esc(b.contractSignerName || cust.name || '')}</strong></div>` : ''}
        </div>
        <div class="box">
          <div class="sig-slot">${lessorSigImg ? `<img class="sig-img" src="${esc(lessorSigImg)}" alt="ลายมือชื่อผู้รับจอง">` : ''}</div>
          <div class="line"></div>
          <div class="cap">ผู้รับจอง</div>
          ${b.lessorSignerName ? `<div class="sig-meta"><strong>${esc(b.lessorSignerName)}</strong></div>` : ''}
        </div>
      </div>
      <div class="bf-endline">บริษัท เซฟเวย์ลักซ์ซูรี่คาร์ส จำกัด</div>
    </article>`;
  }

  function docVersions(b, type) {
    if (!b) return [];
    b.docs = b.docs && typeof b.docs === 'object' ? b.docs : {};
    b.docs.versions = b.docs.versions && typeof b.docs.versions === 'object' ? b.docs.versions : {};
    const key = type === 'contract' ? 'contract' : 'invoice';
    if (!Array.isArray(b.docs.versions[key])) b.docs.versions[key] = [];
    return b.docs.versions[key];
  }

  function selectedDocVersion(b, type) {
    const versions = docVersions(b, type);
    if (state.doc.versionId) {
      const found = versions.find((v) => v.id === state.doc.versionId);
      if (found) return found;
    }
    return null;
  }

  function renderDocuments() {
    const node = $('#documents-list');
    if (!node) return;
    const all = activeBookings().slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const signedBothCount = all.filter((b) => b.contractSignedAt && b.lessorSignedAt).length;
    const waitLessorCount = all.filter((b) => b.awaitingLessor).length;
    const issuedCount = all.filter((b) => docVersions(b, 'invoice').length || (b.docs && b.docs.invoiceIssuedAt)).length;
    const pillsNode = $('#doc-filter-pills');
    if (pillsNode) {
      const defs = [
        { key: 'all', label: 'ทั้งหมด', count: all.length },
        { key: 'wait_lessor', label: 'รอร้านเซ็นใบจอง', count: waitLessorCount },
        { key: 'signed', label: 'เซ็นครบ 2 ฝ่าย', count: signedBothCount },
        { key: 'invoiced', label: 'ออกใบแจ้งหนี้แล้ว', count: issuedCount },
      ];
      pillsNode.innerHTML = defs.map((p) => `<button type="button" class="studio-filter-pill${state.docFilter === p.key ? ' is-active' : ''}" data-doc-pill="${p.key}">${esc(p.label)}<b>${p.count}</b></button>`).join('');
    }
    let list = all;
    if (state.docFilter === 'wait_lessor') list = list.filter((b) => b.awaitingLessor);
    else if (state.docFilter === 'signed') list = list.filter((b) => b.contractSignedAt && b.lessorSignedAt);
    else if (state.docFilter === 'invoiced') list = list.filter((b) => docVersions(b, 'invoice').length || (b.docs && b.docs.invoiceIssuedAt));
    const q = (state.docQuery || '').trim().toLowerCase();
    if (q) {
      list = list.filter((b) => [b.ref, b.invoiceNo, b.contractNo, b.customer && b.customer.name, vehicleLabel(b.vehicleId), b.preferredModel].join(' ').toLowerCase().includes(q));
    }
    if (!list.length) {
      node.innerHTML = '<div class="admin-empty"><strong>ไม่พบรายการเอกสารที่ตรงเงื่อนไข</strong><p>ลองเลือกตัวกรองทั้งหมด หรือเพิ่มการจองใหม่</p></div>';
      return;
    }
    node.innerHTML = list.map((b) => {
      const t = Store.calcTotals(b);
      const invVersions = docVersions(b, 'invoice');
      const conVersions = docVersions(b, 'contract');
      const issuedInv = b.docs && b.docs.invoiceIssuedAt;
      const issuedCon = b.docs && b.docs.contractIssuedAt;
      const signBadge = b.contractSignedAt && b.lessorSignedAt
        ? '<span class="studio-badge is-emerald">เซ็นครบ 2 ฝ่าย</span>'
        : b.awaitingLessor
          ? '<span class="studio-badge is-amber">ลูกค้าเซ็นแล้ว · รอร้านเซ็น</span>'
          : '<span class="studio-badge">ยังไม่เซ็น</span>';
      return `<article class="doc-item">
        <div class="doc-item-main">
          <span class="doc-item-ref"><strong>${esc(b.ref)}</strong> ${statusBadge(b)} ${signBadge} ${demoBadge(b)}</span>
          <span class="doc-item-cust">${esc(b.customer.name || 'ไม่ระบุชื่อลูกค้า')} · ${esc(vehicleLabel(b.vehicleId) || b.preferredModel || 'ยังไม่ระบุรถ')}</span>
          <span class="doc-item-meta">${esc(dateRange(b))} · ยอดรวม ฿${money(t.total)}</span>
        </div>
        <div class="doc-item-docs">
          <div class="doc-pill">
            <span><small>ใบแจ้งหนี้</small><strong>${esc(b.invoiceNo || '—')}</strong></span>
            <span class="doc-issued">${invVersions.length ? `ออกแล้ว ${invVersions.length} ฉบับ` : (issuedInv ? 'ออกแล้ว ' + esc(thaiDate(issuedInv.slice(0, 10))) : 'พร้อมออกบิล')}</span>
            <button type="button" class="studio-btn studio-btn--ghost studio-btn--sm" data-open-doc="invoice" data-doc-booking="${esc(b.id)}">เปิดบิล</button>
          </div>
          <div class="doc-pill">
            <span><small>ใบจองรถ (สัญญาเช่ารถ)</small><strong>${esc(b.contractNo || '—')}</strong></span>
            <span class="doc-issued">${conVersions.length ? `ออกแล้ว ${conVersions.length} ฉบับ` : (issuedCon ? 'ออกแล้ว ' + esc(thaiDate(issuedCon.slice(0, 10))) : 'ฟอร์มบริษัท A4')}</span>
            <button type="button" class="studio-btn studio-btn--gold studio-btn--sm" data-open-doc="contract" data-doc-booking="${esc(b.id)}">เปิดใบจองรถ A4</button>
          </div>
        </div>
      </article>`;
    }).join('');
  }

  function issueDocVersion(bookingId, type, reason) {
    const b = bookingById(bookingId);
    if (!b) return null;
    const docType = type === 'contract' ? 'contract' : 'invoice';
    const versions = docVersions(b, docType);
    const versionNo = versions.length + 1;
    const now = Store.nowIso();
    const snapshot = {
      booking: JSON.parse(JSON.stringify(b)),
      vehicle: getVehicle(b.vehicleId) ? JSON.parse(JSON.stringify(getVehicle(b.vehicleId))) : null,
      settings: JSON.parse(JSON.stringify(state.db.settings || {})),
    };
    const issueIso = Store.todayIso();
    const html = buildDocHtml(snapshot.booking, docType, {
      settings: snapshot.settings,
      vehicle: snapshot.vehicle,
      issueIso,
      versionNo,
      reason: reason || '',
    });
    const docNo = docType === 'contract' ? b.contractNo : b.invoiceNo;
    const version = {
      id: 'doc-' + docType + '-' + versionNo + '-' + Date.now().toString(36),
      version: versionNo,
      type: docType,
      docNo: docNo || '',
      issuedAt: now,
      reason: reason || '',
      snapshot,
      html,
    };
    const backup = JSON.parse(JSON.stringify(state.db));
    versions.push(version);
    b.docs[docType === 'contract' ? 'contractIssuedAt' : 'invoiceIssuedAt'] = now;
    b.updatedAt = now;
    b.history = b.history || [];
    const typeLabel = docType === 'contract' ? 'สัญญาเช่า' : 'ใบแจ้งหนี้';
    const label = versionNo === 1
      ? `พิมพ์/ออก${typeLabel} ${docNo || ''} (ฉบับที่ 1)`
      : `ออก${typeLabel} ฉบับที่ ${versionNo} ${docNo || ''}${reason ? ' · ' + reason : ''}`;
    b.history.push({ at: now, type: 'document', label });
    Store.logActivity(state.db, { at: now, type: 'document', bookingId: b.id, label: `${b.ref}: ${label}` });
    if (!Store.save(state.db)) {
      state.db = backup;
      renderAll();
      toast('ออกเอกสารไม่สำเร็จ: บันทึกในเครื่องไม่ได้ กรุณาตรวจพื้นที่ว่าง');
      return null;
    }
    renderAll();
    return version;
  }

  function markDocIssued(bookingId, type, opts) {
    const b = bookingById(bookingId);
    if (!b) return null;
    const docType = type === 'contract' ? 'contract' : 'invoice';
    const existing = selectedDocVersion(b, docType);
    if (existing) return existing;
    return issueDocVersion(bookingId, docType, (opts && opts.reason) || '');
  }

  function openDoc(bookingId, type) {
    const b = bookingById(bookingId);
    if (!b) return;
    const docType = type === 'contract' ? 'contract' : 'invoice';
    const versions = docVersions(b, docType);
    state.doc = { bookingId: b.id, type: docType, versionId: versions.length ? versions[versions.length - 1].id : '' };
    closeDialog(el.bookingDialog);
    renderDocDialog();
    openDialog(el.docDialog);
  }

  function renderDocDialog() {
    const b = bookingById(state.doc.bookingId);
    if (!b) { closeDialog(el.docDialog); return; }
    const type = state.doc.type === 'contract' ? 'contract' : 'invoice';
    const versions = docVersions(b, type);
    const selected = selectedDocVersion(b, type);
    if (!selected && state.doc.versionId && !versions.length) state.doc.versionId = '';
    const isContract = type === 'contract';
    el.docTitle.textContent = `${isContract ? 'ใบจองรถ (สัญญาเช่ารถ)' : 'ใบแจ้งหนี้'} · ${b.ref}`;
    $$('.doc-switch-btn').forEach((btn) => {
      const active = btn.dataset.docType === type;
      btn.setAttribute('aria-selected', String(active));
      btn.classList.toggle('is-active', active);
    });
    const versionButtons = versions.map((v) => `<button type="button" class="doc-version-btn${selected && selected.id === v.id ? ' is-active' : ''}" data-doc-version="${esc(v.id)}" aria-pressed="${selected && selected.id === v.id ? 'true' : 'false'}">ฉบับที่ ${v.version} · ${esc(thaiDate(String(v.issuedAt).slice(0, 10)))}${v.reason ? ' · ' + esc(v.reason) : ''}</button>`).join('');
    const versionBar = `<div class="doc-version-bar" aria-label="ฉบับเอกสารของ ${esc(b.ref)}">
      <div class="doc-version-list">${versionButtons || '<span class="doc-version-draft">ฉบับร่าง · ยังไม่บันทึกฉบับที่ออก</span>'}</div>
      ${versions.length ? `<form id="doc-reissue-form" class="doc-reissue-form" novalidate>
        <label><span>เหตุผลออกฉบับใหม่</span><input name="reason" type="text" maxlength="160" placeholder="เช่น เปลี่ยนรถ/เลื่อนวัน/แก้ยอดหลังออกเอกสาร"></label>
        <button type="submit" class="btn btn-outline-navy btn-sm" data-issue-new-doc>ออกฉบับใหม่</button>
      </form>` : '<button type="button" class="btn btn-gold btn-sm" data-issue-new-doc>ออกเอกสารฉบับแรก</button>'}
    </div>`;
    // Live Worker document metadata has no local HTML snapshot; render a populated A4 preview from
    // the synced booking instead of showing an empty sheet.
    const sheetHtml = selected && selected.html ? selected.html : buildDocHtml(b, type, { versionNo: selected ? selected.version : 0 });
    el.docBody.innerHTML = lineQuickBarHtml(b, { key: 'doc', docType: type }) + versionBar + '<div class="doc-sheet-wrap">' + sheetHtml + '</div>';
  }

  let activePrintCleanup = null;
  function cleanupPrintState() {
    if (typeof activePrintCleanup === 'function') {
      const fn = activePrintCleanup;
      activePrintCleanup = null;
      try { fn(); } catch (error) {}
    }
  }

  function printDoc() {
    const b = bookingById(state.doc.bookingId);
    if (!b) return;
    const type = state.doc.type === 'contract' ? 'contract' : 'invoice';
    let version = selectedDocVersion(b, type);
    if (!version) {
      version = issueDocVersion(b.id, type, '');
      if (!version) return;
      state.doc.versionId = version.id;
      renderDocDialog();
    }
    // Restore any interrupted previous print before starting a new one.
    cleanupPrintState();
    const sheet = el.docBody.querySelector('.doc-sheet');
    const media = typeof window.matchMedia === 'function' ? window.matchMedia('print') : null;
    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.classList.remove('printing-doc');
      if (sheet) sheet.classList.remove('doc-light');
      window.removeEventListener('afterprint', cleanup);
      if (media) {
        if (typeof media.removeEventListener === 'function') media.removeEventListener('change', onMediaChange);
        else if (typeof media.removeListener === 'function') media.removeListener(onMediaChange);
      }
      if (activePrintCleanup === cleanup) activePrintCleanup = null;
    };
    const onMediaChange = (event) => {
      if (!event.matches) cleanup();
    };
    activePrintCleanup = cleanup;
    document.body.classList.add('printing-doc');
    if (sheet) sheet.classList.add('doc-light');
    window.addEventListener('afterprint', cleanup);
    if (media) {
      if (typeof media.addEventListener === 'function') media.addEventListener('change', onMediaChange);
      else if (typeof media.addListener === 'function') media.addListener(onMediaChange);
    }
    try {
      window.print();
    } catch (error) {
      cleanup();
      toast('พิมพ์ไม่สำเร็จหรือถูกยกเลิก — กลับสู่หน้าเอกสารแล้ว ลองใหม่อีกครั้งได้');
    }
  }

  function downloadDoc() {
    const b = bookingById(state.doc.bookingId);
    if (!b) return;
    const type = state.doc.type === 'contract' ? 'contract' : 'invoice';
    let version = selectedDocVersion(b, type);
    if (!version) {
      version = issueDocVersion(b.id, type, '');
      if (!version) return;
      state.doc.versionId = version.id;
      renderDocDialog();
    }
    const absLogo = new URL('assets/safeway-logo.png', location.href).href;
    const html = String(version.html || '').replace(/src="assets\/safeway-logo\.png"/g, `src="${esc(absLogo)}"`);
    const docNo = type === 'contract' ? b.contractNo : b.invoiceNo;
    const suffix = version.version > 1 ? '-v' + version.version : '';
    const standalone = `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(docNo)} · ฉบับที่ ${version.version} · ${esc(state.db.settings.shopName || 'Safeway Car Rentals')}</title><style>${DOC_LIGHT_CSS}</style></head><body class="doc-download">${html}</body></html>`;
    try {
      const blob = new Blob([standalone], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${docNo || 'safeway-document'}${suffix}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast('ดาวน์โหลดไฟล์เอกสารแล้ว: ' + a.download + ' (ฉบับที่ ' + version.version + ')');
    } catch (error) {
      toast('ดาวน์โหลดไม่สำเร็จในเบราว์เซอร์นี้');
    }
  }

  // ---------- BOOKING DETAIL ----------
  const IDENTITY_DOC_LABELS = {
    id_card: 'บัตรประชาชน',
    driver_license: 'ใบขับขี่',
    identity: 'เอกสารยืนยันตัวตน (บัตรประชาชน/ใบขับขี่)',
  };
  const IDENTITY_SOURCE_LABELS = { web: 'หน้าเว็บ', line: 'LINE' };
  const IDENTITY_STATUS_LABELS = { submitted: 'รอตรวจสอบ', verified: 'ตรวจสอบแล้ว', rejected: 'ต้องส่งใหม่' };

  function identityDocsHtml(docs) {
    const list = Array.isArray(docs) ? docs.slice().reverse() : [];
    if (!list.length) {
      return '<div class="detail-note" data-identity-empty><strong>ยังไม่ได้รับเอกสารยืนยันตัวตน:</strong> รอลูกค้าส่งบัตรประชาชนหรือใบขับขี่ — เอกสารจากหน้าเว็บและ LINE จะแสดงที่นี่รวมกัน</div>';
    }
    return `<div class="detail-docs" data-identity-docs>${list.map((d, idx) => {
      const typeLabel = IDENTITY_DOC_LABELS[d.docType] || d.docTypeLabel || 'เอกสารยืนยันตัวตน';
      const sourceLabel = IDENTITY_SOURCE_LABELS[d.source] || d.sourceLabel || '—';
      const statusLabel = IDENTITY_STATUS_LABELS[d.status] || d.status || 'รอตรวจสอบ';
      const previewUrl = /^https?:\/\//i.test(String(d.previewUrl || '')) ? String(d.previewUrl) : '';
      const bits = ['ส่งผ่าน ' + sourceLabel, d.createdAt ? thaiDateTime(d.createdAt) : '', d.originalName || ''].filter(Boolean).join(' · ');
      const viewLabel = d.docType === 'id_card' ? 'ดูรูปบัตรประชาชน' : (d.docType === 'driver_license' ? 'ดูรูปใบขับขี่' : 'ดูรูปเอกสารตัวตน');
      return `<div data-identity-doc="${esc(d.id != null ? d.id : idx)}" data-identity-type="${esc(d.docType || 'identity')}">
        <span class="detail-doc-label">${esc(typeLabel)} <span class="admin-chip admin-chip--source">${esc(sourceLabel)}</span></span>
        <strong>${esc(statusLabel)}</strong>
        <small>${esc(bits)}${d.rejectReason ? ' · ' + esc(d.rejectReason) : ''}</small>
        ${previewUrl ? `<a class="btn btn-gold btn-sm" href="${esc(previewUrl)}" target="_blank" rel="noopener noreferrer" data-identity-preview data-open-image-preview data-image-url="${esc(previewUrl)}" data-image-title="รูป${esc(typeLabel)} · ${esc(statusLabel)}" data-image-meta="${esc(bits)}">${esc(viewLabel)} ↗</a>` : '<span class="admin-muted">เปิดดูรูปได้เมื่อซิงก์กับเซิร์ฟเวอร์ LINE OA</span>'}
      </div>`;
    }).join('')}</div>`;
  }

  const SLIP_METHOD_LABELS = { bank_transfer: 'โอนผ่านธนาคาร', promptpay: 'พร้อมเพย์ (PromptPay)', mobile_banking: 'โมบายแบงก์กิ้ง', other: 'อื่น ๆ', line_image: 'ส่งรูปสลิปผ่าน LINE', transfer: 'โอนเงิน' };
  const SLIP_STATUS_LABELS = { submitted: 'รอตรวจสอบ', verified: 'ร้านยืนยันแล้ว', rejected: 'ต้องส่งใหม่' };

  function slipsHtml(slips) {
    const list = Array.isArray(slips) ? slips.slice().reverse() : [];
    if (!list.length) {
      return '<div class="detail-note" data-slips-empty><strong>ยังไม่ได้รับสลิปโอนเงิน:</strong> หากลูกค้าโอนมัดจำแล้ว รอสลิปและหลักฐานการโอนผ่านหน้าเว็บหรือ LINE — รูปสลิปจะแสดงที่นี่พร้อมปุ่มเปิดดู</div>';
    }
    return `<div class="detail-docs" data-slip-docs>${list.map((s, idx) => {
      const amount = Math.max(0, Number(s.amount) || 0);
      const methodLabel = SLIP_METHOD_LABELS[s.method] || s.method || 'โอนเงิน';
      const statusLabel = SLIP_STATUS_LABELS[s.status] || s.status || 'รอตรวจสอบ';
      const previewUrl = /^https?:\/\//i.test(String(s.previewUrl || '')) ? String(s.previewUrl) : '';
      const bits = [
        s.transferDate ? 'โอนเมื่อ ' + thaiDate(s.transferDate) + (s.transferTime ? ' · ' + s.transferTime + ' น.' : '') : '',
        methodLabel,
        s.createdAt ? 'ส่งเมื่อ ' + thaiDateTime(s.createdAt) + ' น.' : '',
        s.note ? 'หมายเหตุ: ' + s.note : '',
      ].filter(Boolean).join(' · ');
      const viewerMeta = `${money(amount)} บาท · ${methodLabel} · ${statusLabel}${bits ? ' · ' + bits : ''}`;
      return `<div data-slip-doc="${esc(s.id != null ? s.id : idx)}" data-slip-status="${esc(s.status || 'submitted')}">
        <span class="detail-doc-label">สลิปโอนเงิน ${esc(money(amount))} บาท <span class="admin-chip admin-chip--source">${esc(statusLabel)}</span></span>
        <strong>${s.transferDate ? esc(thaiDate(s.transferDate)) + (s.transferTime ? ' · ' + esc(s.transferTime) + ' น.' : '') : 'ไม่ระบุวันโอน'}</strong>
        <small>${esc(bits)}${s.rejectReason ? ' · ' + esc(s.rejectReason) : ''}</small>
        ${previewUrl ? `<a class="btn btn-gold btn-sm" href="${esc(previewUrl)}" target="_blank" rel="noopener noreferrer" data-slip-preview data-open-image-preview data-image-url="${esc(previewUrl)}" data-image-title="รูปสลิปโอนเงิน ${esc(money(amount))} บาท" data-image-meta="${esc(viewerMeta)}">ดูรูปสลิปโอนเงิน ↗</a>` : '<span class="admin-muted">ยังไม่มีไฟล์รูปในโหมดพรีวิวในเครื่อง — จะเปิดดูได้เมื่อซิงก์กับเซิร์ฟเวอร์ LINE OA</span>'}
      </div>`;
    }).join('')}</div>`;
  }

  const SIGNATURE_METHOD_LABELS = { handwritten_canvas: 'ลายมือชื่ออิเล็กทรอนิกส์ (วาดบนหน้าจอ)' };

  function adminSafeSignatureImage(value) {
    const s = String(value || '').trim();
    if (!s || s.length > 520000) return '';
    return /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(s) ? s : '';
  }

  function bookingSignatureHtml(b) {
    const img = adminSafeSignatureImage(b && b.contractSignatureImage);
    const signedAt = String((b && b.contractSignedAt) || '').trim();
    const signer = String((b && b.contractSignerName) || '').trim();
    const phone = String((b && b.contractSignerPhone) || '').trim();
    const lessorImg = adminSafeSignatureImage(b && b.lessorSignatureImage);
    const lessorSignedAt = String((b && b.lessorSignedAt) || '').trim();
    const lessorSigner = String((b && b.lessorSignerName) || '').trim();
    const lessorTitle = String((b && b.lessorSignerTitle) || '').trim();
    const contracts = Array.isArray(b && b.documents) ? b.documents.filter((d) => d && d.docType === 'contract') : [];

    if (!img && !signedAt) {
      return '<div class="detail-note" data-booking-signature-empty><strong>ยังไม่ได้ลงนามสัญญาออนไลน์:</strong> เมื่อลูกค้าเซ็นลายมือชื่อจริงบนหน้าจอ ภาพลายเซ็นจะแสดงที่นี่เพื่อเทียบกับบัตรประชาชน/ใบขับขี่</div>';
    }
    const methodLabel = img
      ? 'ลายมือชื่ออิเล็กทรอนิกส์จากอุปกรณ์ผู้เช่า'
      : (SIGNATURE_METHOD_LABELS[b.signatureMethod] || 'ยืนยันออนไลน์ (เอกสารก่อนใช้ลายเซ็น)');
    const meta = `<div class="admin-signature-meta">
      <div><span>ชื่อ-นามสกุลผู้ลงนาม (ตามบัตร)</span><strong data-booking-signature-name>${esc(signer || '—')}</strong></div>
      <div><span>เวลาที่ลงนาม (เวลาไทย)</span><strong data-booking-signature-time>${esc(signedAt ? thaiDateTime(signedAt) + ' น.' : '—')}</strong></div>
      <div><span>วิธีลงนาม</span><strong>${esc(methodLabel)}</strong></div>
      <div><span>เบอร์ติดต่อผู้ลงนาม</span><strong data-booking-signature-phone>${esc(phone || '—')}</strong></div>
    </div>`;
    const customerHtml = !img
      ? `<div class="detail-note" data-booking-signature-legacy>เอกสารนี้ลงนามด้วยวิธียืนยันออนไลน์เดิมก่อนเปิดใช้กระดานเซ็นลายมือ (ไม่มีภาพลายเซ็นบันทึกไว้)</div>${meta}`
      : `<figure class="admin-signature-figure">
          <img src="${esc(img)}" alt="ลายมือชื่อจริงของลูกค้า ${esc(signer || '')}" data-booking-signature-img>
          <figcaption>ภาพลายเซ็นจริงที่ลูกค้าเซ็นบนอุปกรณ์ (บันทึกอยู่ในสัญญา A4) — ใช้เทียบลายมือชื่อกับเอกสารยืนยันตัวตน</figcaption>
        </figure>${meta}`;

    let lessorHtml = '';
    if (lessorSignedAt && lessorImg) {
      lessorHtml = `<div class="detail-note" data-booking-lessor-signed><strong>สถานะสัญญา: ลงนามครบทั้งสองฝ่ายแล้ว</strong></div>
        <figure class="admin-signature-figure" data-booking-lessor-signature-figure>
          <img src="${esc(lessorImg)}" alt="ลายมือชื่อจริงของผู้ให้เช่า ${esc(lessorSigner || '')}" data-booking-lessor-signature-img>
          <figcaption>ลายเซ็นผู้มีอำนาจฝั่งผู้ให้เช่า: <strong>${esc(lessorSigner || '—')}</strong>${lessorTitle ? ` (${esc(lessorTitle)})` : ''} · เมื่อ ${esc(thaiDateTime(lessorSignedAt))} น.</figcaption>
        </figure>`;
    } else if (signedAt) {
      lessorHtml = `<div class="detail-note" data-booking-lessor-pending>
        <strong>สถานะสัญญา: รอผู้ให้เช่าลงนาม</strong> · ส่งคำขอลงนามฝั่งร้านผ่านช่องทางแอดมินที่ยืนยันตัวตนแล้ว (<code>POST /api/admin/bookings/${esc(b.ref || b.id)}/contract/lessor-sign</code>)
      </div>`;
    }

    const versionHtml = contracts.length
      ? `<div class="admin-contract-versions" data-booking-contract-versions>
          <strong>เวอร์ชันสัญญา (${contracts.length}):</strong>
          <ul>${contracts.map((doc) => {
            const viewUrl = /^https?:\/\//i.test(String(doc.viewUrl || '').trim()) ? String(doc.viewUrl).trim() : '';
            return `<li data-contract-version="${esc(String(Math.max(1, Number(doc.version) || 1)))}" data-contract-status="${esc(doc.status || '')}"><code>${esc(doc.docNo || '')}</code> · v${Math.max(1, Number(doc.version) || 1)} · ${doc.status === 'superseded' ? 'ฉบับเดิม (เก็บเป็นประวัติ)' : (doc.lessorSignedAt ? 'ฉบับสมบูรณ์สองฝ่าย' : 'รอผู้ให้เช่าลงนาม')}${viewUrl ? ` · <a class="btn btn-outline-navy btn-sm" href="${esc(viewUrl)}" target="_blank" rel="noopener noreferrer" data-open-contract-version="${esc(doc.docNo || '')}">เปิดอ่านสัญญาฉบับนี้ ↗</a>` : ''}</li>`;
          }).join('')}</ul>
        </div>`
      : '';

    return customerHtml + lessorHtml + versionHtml;
  }

  function lessorSignPanelHtml(b) {
    if (!b || !b.serverSynced) return '';
    const signedAt = String(b.contractSignedAt || '').trim();
    const lessorSignedAt = String(b.lessorSignedAt || '').trim();
    const pendingLessor = Boolean(signedAt && !lessorSignedAt && (b.signingStatus === 'pending_lessor' || b.awaitingLessor));
    if (!pendingLessor) return '';
    const authed = Boolean(LineBridge && LineBridge.enabled && LineBridge.hasAdminKey());
    if (!authed) {
      return `<section class="detail-box detail-box--lessor-sign" data-booking-lessor-sign-section>
        <h3>ลงนามผู้ให้เช่า (ปิดสัญญาสองฝ่าย)</h3>
        <div class="detail-note" data-lessor-sign-locked><strong>ยังไม่ได้ยืนยันตัวตนแอดมิน:</strong> กรุณาเชื่อมต่อเซิร์ฟเวอร์และบันทึก Admin API Key ก่อนเปิดกระดานเซ็นผู้ให้เช่า</div>
      </section>`;
    }
    const contracts = Array.isArray(b.documents) ? b.documents.filter((d) => d && d.docType === 'contract') : [];
    const latest = contracts.slice().sort((a, c) => (Number(c.version) || 0) - (Number(a.version) || 0))[0] || null;
    const latestUrl = latest && /^https?:\/\//i.test(String(latest.viewUrl || '').trim()) ? String(latest.viewUrl).trim() : '';
    const docNo = (latest && latest.docNo) || b.contractNo || '';
    const ref = b.serverRef || b.ref || b.id || '';
    return `<section class="detail-box detail-box--lessor-sign" data-booking-lessor-sign-section>
      <h3>ลงนามผู้ให้เช่า (ปิดสัญญาสองฝ่าย)</h3>
      <div class="admin-lessor-sign" id="lessor-sign-panel" data-lessor-sign-panel data-lessor-sign-ref="${esc(ref)}">
      <p class="admin-muted" data-lessor-sign-status>สัญญา${docNo ? 'เลขที่ ' + esc(docNo) : ''} ลงนามโดยผู้เช่าแล้ว · รอผู้มีอำนาจฝั่งผู้ให้เช่าลงนาม${latestUrl ? ` · <a class="btn btn-outline-navy btn-sm" href="${esc(latestUrl)}" target="_blank" rel="noopener noreferrer" data-open-contract-current>เปิดอ่านสัญญาฉบับปัจจุบัน ↗</a>` : ''}</p>
      <form id="lessor-sign-form" class="admin-form" data-lessor-sign-form novalidate>
        <label class="admin-field">ชื่อ-นามสกุลผู้มีอำนาจลงนามฝั่งผู้ให้เช่า <b>(จำเป็น)</b>
          <input id="lessor-signer-name" name="lessorSignerName" type="text" maxlength="120" autocomplete="name" placeholder="เช่น นายสมชาย ใจดี (ผู้มีอำนาจลงนาม)" required>
        </label>
        <label class="admin-field">ตำแหน่งผู้ลงนาม
          <input id="lessor-signer-title" name="lessorSignerTitle" type="text" maxlength="120" value="ผู้มีอำนาจลงนาม" placeholder="เช่น เจ้าของร้าน / ผู้จัดการ">
        </label>
        <div class="portal-sign-pad-field">
          <span class="admin-field">ลายเซ็นจริงของผู้ให้เช่า <b>(จำเป็น · ใช้นิ้วหรือเมาส์เซ็นในกรอบ)</b></span>
          <div class="sign-pad" id="lessor-sign-pad" data-has-ink="false" data-signature-ready="false">
            <div class="sign-pad-stage">
              <canvas id="lessor-sign-pad-canvas" class="sign-pad-canvas" width="640" height="220" tabindex="0" aria-label="กระดานเซ็นลายเซ็นจริงของผู้ให้เช่า ใช้นิ้วหรือเมาส์เซ็นชื่อในกรอบ"></canvas>
              <span class="sign-pad-placeholder" id="lessor-sign-pad-placeholder" aria-hidden="true">ใช้นิ้วหรือเมาส์เซ็นชื่อผู้ให้เช่าในกรอบนี้</span>
            </div>
            <div class="sign-pad-bar">
              <span class="sign-pad-hint">ลายเซ็นผู้ให้เช่าจะถูกบันทึกเป็นภาพ PNG และแนบไว้ในสัญญาฉบับสมบูรณ์ A4</span>
              <button type="button" class="btn btn-outline-navy btn-sm" id="lessor-sign-clear" disabled>ล้างลายเซ็น</button>
            </div>
          </div>
          <input type="hidden" id="lessor-sign-signature-image" name="lessorSignatureImage" value="">
        </div>
        <p id="lessor-sign-msg" class="booking-action-msg" role="status" hidden></p>
        <div class="booking-actions">
          <button type="submit" class="btn btn-gold btn-sm" id="lessor-sign-submit">ยืนยันลงนามผู้ให้เช่า</button>
        </div>
        <p class="admin-muted">หลังยืนยัน ระบบจะออกสัญญาฉบับสมบูรณ์ฉบับใหม่ เก็บฉบับเดิมเป็นประวัติ และรีเฟรชข้อมูลจากเซิร์ฟเวอร์ให้อัตโนมัติ</p>
      </form>
      </div>
    </section>`;
  }

  /* ------------------------------------------------------------------------ */
  /* Lessor handwritten signature pad (pointer/touch + mouse, DPR-aware)      */
  /* ------------------------------------------------------------------------ */

  const LESSOR_PAD_BG = '#fffdf7';
  const LESSOR_INK_COLOR = '#0c2340';
  const LESSOR_LINE_WIDTH = 2.6;
  const LESSOR_MIN_INK = 150;
  const LESSOR_MIN_WIDTH = 45;
  const LESSOR_MIN_HEIGHT = 12;
  const LESSOR_MIN_POINTS = 6;
  const LESSOR_MAX_EXPORT_WIDTH = 900;
  const LESSOR_EXPORT_MAX_BYTES = 330 * 1024;
  let lessorPad = null;

  function lessorPadRoot() {
    return (el.bookingBody && $('#lessor-sign-panel', el.bookingBody)) || $('#lessor-sign-panel');
  }

  function teardownLessorPad() {
    if (!lessorPad) return;
    try { if (lessorPad.abort) lessorPad.abort.abort(); } catch (error) { /* ignore */ }
    try { if (lessorPad.resizeObserver) lessorPad.resizeObserver.disconnect(); } catch (error) { /* ignore */ }
    lessorPad = null;
    const root = $('#lessor-sign-pad');
    if (root) root.classList.remove('is-error');
  }

  function clearLessorCanvasOnly() {
    if (!lessorPad) return;
    const ctx = lessorPad.ctx;
    const canvas = lessorPad.canvas;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = LESSOR_PAD_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function redrawLessorStrokes() {
    if (!lessorPad) return;
    const ctx = lessorPad.ctx;
    ctx.strokeStyle = LESSOR_INK_COLOR;
    ctx.fillStyle = LESSOR_INK_COLOR;
    ctx.lineWidth = LESSOR_LINE_WIDTH;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    lessorPad.strokes.forEach((stroke) => {
      const pts = stroke.points || [];
      if (!pts.length) return;
      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, LESSOR_LINE_WIDTH * 0.55, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    });
  }

  function lessorSignatureMetrics(strokes) {
    let length = 0;
    let points = 0;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    (strokes || []).forEach((stroke) => {
      const pts = stroke.points || [];
      points += pts.length;
      pts.forEach((p, index) => {
        if (index > 0) {
          const prev = pts[index - 1];
          length += Math.hypot(p.x - prev.x, p.y - prev.y);
        }
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      });
    });
    if (!points) return { length: 0, points: 0, width: 0, height: 0 };
    return { length, points, width: Math.max(0, maxX - minX), height: Math.max(0, maxY - minY) };
  }

  function lessorSignatureAcceptable(metrics) {
    return Boolean(metrics && metrics.points >= LESSOR_MIN_POINTS
      && metrics.length >= LESSOR_MIN_INK
      && metrics.width >= LESSOR_MIN_WIDTH
      && metrics.height >= LESSOR_MIN_HEIGHT);
  }

  function resizeLessorPad() {
    if (!lessorPad || !lessorPad.canvas) return;
    const canvas = lessorPad.canvas;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(3, Math.max(1, Number(window.devicePixelRatio) || 1));
    const newWidth = Math.round(rect.width);
    const newHeight = Math.round(rect.height);
    const previousWidth = lessorPad.cssWidth;
    const previousHeight = lessorPad.cssHeight;
    if (previousWidth > 0 && previousHeight > 0 && lessorPad.strokes.length && (newWidth !== previousWidth || newHeight !== previousHeight)) {
      const scaleX = newWidth / previousWidth;
      const scaleY = newHeight / previousHeight;
      lessorPad.strokes.forEach((stroke) => stroke.points.forEach((p) => { p.x *= scaleX; p.y *= scaleY; }));
    }
    lessorPad.cssWidth = newWidth;
    lessorPad.cssHeight = newHeight;
    lessorPad.dpr = dpr;
    canvas.width = Math.max(1, Math.round(newWidth * dpr));
    canvas.height = Math.max(1, Math.round(newHeight * dpr));
    lessorPad.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    clearLessorCanvasOnly();
    redrawLessorStrokes();
  }

  function exportLessorSignaturePng() {
    if (!lessorPad || !lessorPad.canvas || !lessorPad.strokes.length) return '';
    const source = lessorPad.canvas;
    const ratio = (source.height || 1) / (source.width || 1);
    let targetWidth = Math.min(LESSOR_MAX_EXPORT_WIDTH, source.width || LESSOR_MAX_EXPORT_WIDTH);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const width = Math.max(280, Math.round(targetWidth));
      const height = Math.max(48, Math.round(width * ratio));
      const out = document.createElement('canvas');
      out.width = width;
      out.height = height;
      const ctx = out.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = LESSOR_PAD_BG;
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(source, 0, 0, width, height);
      let dataUrl = '';
      try { dataUrl = out.toDataURL('image/png'); } catch (error) { return ''; }
      if (dataUrl.startsWith('data:image/png;base64,')) {
        const b64 = dataUrl.slice('data:image/png;base64,'.length);
        const padding = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
        const bytes = (b64.length * 3) / 4 - padding;
        if (bytes <= LESSOR_EXPORT_MAX_BYTES) return dataUrl;
      }
      targetWidth *= 0.78;
    }
    return '';
  }

  function updateLessorPadUi() {
    const panel = lessorPad && lessorPad.panel;
    if (!panel) return;
    const root = $('#lessor-sign-pad', panel);
    const placeholder = $('#lessor-sign-pad-placeholder', panel);
    const hidden = $('#lessor-sign-signature-image', panel);
    const clearBtn = $('#lessor-sign-clear', panel);
    const hasInk = Boolean(lessorPad && lessorPad.strokes.some((stroke) => stroke.points && stroke.points.length));
    const metrics = lessorPad ? lessorSignatureMetrics(lessorPad.strokes) : null;
    const ready = hasInk && lessorSignatureAcceptable(metrics);
    if (root) {
      root.dataset.hasInk = hasInk ? 'true' : 'false';
      root.dataset.signatureReady = ready ? 'true' : 'false';
    }
    if (placeholder) placeholder.hidden = hasInk;
    if (clearBtn) clearBtn.disabled = !hasInk;
    if (hidden) hidden.value = ready ? (exportLessorSignaturePng() || '') : '';
  }

  function lessorPointFromClient(clientX, clientY) {
    if (!lessorPad) return { x: 0, y: 0 };
    const rect = lessorPad.canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(lessorPad.cssWidth, clientX - rect.left)),
      y: Math.max(0, Math.min(lessorPad.cssHeight, clientY - rect.top)),
    };
  }

  function beginLessorStroke(clientX, clientY, pointerId = null) {
    if (!lessorPad) return;
    const point = lessorPointFromClient(clientX, clientY);
    const stroke = { points: [point] };
    lessorPad.strokes.push(stroke);
    lessorPad.activeStroke = stroke;
    lessorPad.activePointerId = pointerId;
    lessorPad.drawing = true;
    const panel = lessorPad.panel;
    const root = $('#lessor-sign-pad', panel);
    if (root) { root.dataset.hasInk = 'true'; root.dataset.signatureReady = 'false'; root.classList.remove('is-error'); }
    const placeholder = $('#lessor-sign-pad-placeholder', panel);
    if (placeholder) placeholder.hidden = true;
    const hidden = $('#lessor-sign-signature-image', panel);
    if (hidden) hidden.value = '';
    const ctx = lessorPad.ctx;
    ctx.fillStyle = LESSOR_INK_COLOR;
    ctx.beginPath();
    ctx.arc(point.x, point.y, LESSOR_LINE_WIDTH * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function extendLessorStroke(clientX, clientY) {
    if (!lessorPad || !lessorPad.drawing || !lessorPad.activeStroke) return;
    const stroke = lessorPad.activeStroke;
    const prev = stroke.points[stroke.points.length - 1];
    const point = lessorPointFromClient(clientX, clientY);
    if (Math.hypot(point.x - prev.x, point.y - prev.y) < 0.8) return;
    stroke.points.push(point);
    const ctx = lessorPad.ctx;
    ctx.strokeStyle = LESSOR_INK_COLOR;
    ctx.fillStyle = LESSOR_INK_COLOR;
    ctx.lineWidth = LESSOR_LINE_WIDTH;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  }

  function endLessorStroke(pointerId = null) {
    if (!lessorPad || !lessorPad.drawing) return;
    if (pointerId !== null && lessorPad.activePointerId !== null && pointerId !== lessorPad.activePointerId) return;
    lessorPad.drawing = false;
    lessorPad.activeStroke = null;
    lessorPad.activePointerId = null;
    updateLessorPadUi();
  }

  function clearLessorPad() {
    if (!lessorPad) return;
    const panel = lessorPad.panel;
    lessorPad.strokes = [];
    lessorPad.activeStroke = null;
    lessorPad.activePointerId = null;
    lessorPad.drawing = false;
    clearLessorCanvasOnly();
    const root = $('#lessor-sign-pad', panel);
    if (root) { root.dataset.hasInk = 'false'; root.dataset.signatureReady = 'false'; root.classList.remove('is-error'); }
    const placeholder = $('#lessor-sign-pad-placeholder', panel);
    if (placeholder) placeholder.hidden = false;
    const hidden = $('#lessor-sign-signature-image', panel);
    if (hidden) hidden.value = '';
    const clearBtn = $('#lessor-sign-clear', panel);
    if (clearBtn) clearBtn.disabled = true;
    const msg = $('#lessor-sign-msg', panel);
    if (msg) { msg.hidden = true; msg.textContent = ''; msg.className = 'booking-action-msg'; }
  }

  function validateLessorPad() {
    if (!lessorPad) return { ok: false, error: 'ไม่พบกระดานเซ็นลายเซ็น กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง' };
    const metrics = lessorSignatureMetrics(lessorPad.strokes);
    if (!metrics.points) {
      return { ok: false, error: 'กรุณาเซ็นลายเซ็นจริงในกรอบด้วยนิ้วหรือเมาส์ก่อนกดยืนยัน (ใช้ชื่อพิมพ์หรือชื่อ LINE แทนลายเซ็นไม่ได้)' };
    }
    if (!lessorSignatureAcceptable(metrics)) {
      return { ok: false, error: 'ลายเซ็นสั้นเกินไปหรือเป็นการแตะจุดเดียว กรุณาเซ็นชื่อให้ชัดเจนในกรอบแล้วกดยืนยันอีกครั้ง' };
    }
    const dataUrl = exportLessorSignaturePng();
    if (!dataUrl) return { ok: false, error: 'บันทึกลายเซ็นไม่สำเร็จ กรุณาล้างลายเซ็นแล้วเซ็นใหม่อีกครั้ง' };
    return { ok: true, dataUrl, metrics };
  }

  function setupLessorPad() {
    teardownLessorPad();
    const panel = lessorPadRoot();
    if (!panel) return;
    const canvas = $('#lessor-sign-pad-canvas', panel);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const root = $('#lessor-sign-pad', panel);
      if (root) root.classList.add('is-unsupported');
      return;
    }
    const pad = {
      panel,
      canvas,
      ctx,
      strokes: [],
      activeStroke: null,
      activePointerId: null,
      drawing: false,
      cssWidth: 0,
      cssHeight: 0,
      dpr: 1,
      abort: new AbortController(),
      resizeObserver: null,
    };
    lessorPad = pad;
    const signal = pad.abort.signal;
    const clearBtn = $('#lessor-sign-clear', panel);
    if (clearBtn) {
      clearBtn.disabled = true;
      clearBtn.addEventListener('click', (event) => { event.preventDefault(); clearLessorPad(); }, { signal });
    }
    resizeLessorPad();
    clearLessorCanvasOnly();
    updateLessorPadUi();

    if (typeof window.PointerEvent === 'function') {
      canvas.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        event.preventDefault();
        try { canvas.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
        beginLessorStroke(event.clientX, event.clientY, event.pointerId);
      }, { signal });
      canvas.addEventListener('pointermove', (event) => {
        if (!lessorPad || !lessorPad.drawing || event.pointerId !== lessorPad.activePointerId) return;
        event.preventDefault();
        extendLessorStroke(event.clientX, event.clientY);
      }, { signal });
      const finish = (event) => {
        if (!lessorPad || !lessorPad.drawing) return;
        endLessorStroke(event && event.pointerId != null ? event.pointerId : null);
      };
      canvas.addEventListener('pointerup', finish, { signal });
      canvas.addEventListener('pointercancel', finish, { signal });
      canvas.addEventListener('lostpointercapture', finish, { signal });
    } else {
      canvas.addEventListener('mousedown', (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        beginLessorStroke(event.clientX, event.clientY, 'mouse');
      }, { signal });
      window.addEventListener('mousemove', (event) => {
        if (!lessorPad || !lessorPad.drawing || lessorPad.activePointerId !== 'mouse') return;
        extendLessorStroke(event.clientX, event.clientY);
      }, { signal });
      window.addEventListener('mouseup', () => {
        if (!lessorPad || lessorPad.activePointerId !== 'mouse') return;
        endLessorStroke('mouse');
      }, { signal });
      canvas.addEventListener('touchstart', (event) => {
        event.preventDefault();
        const touch = event.changedTouches && event.changedTouches[0];
        if (!touch) return;
        beginLessorStroke(touch.clientX, touch.clientY, touch.identifier);
      }, { passive: false, signal });
      canvas.addEventListener('touchmove', (event) => {
        if (!lessorPad || !lessorPad.drawing) return;
        event.preventDefault();
        const touch = Array.from(event.changedTouches || []).find((item) => item.identifier === lessorPad.activePointerId) || (event.changedTouches && event.changedTouches[0]);
        if (touch) extendLessorStroke(touch.clientX, touch.clientY);
      }, { passive: false, signal });
      const touchEnd = (event) => {
        if (!lessorPad || !lessorPad.drawing) return;
        const touch = Array.from(event.changedTouches || []).find((item) => item.identifier === lessorPad.activePointerId);
        if (touch) endLessorStroke(touch.identifier);
      };
      canvas.addEventListener('touchend', touchEnd, { signal });
      canvas.addEventListener('touchcancel', touchEnd, { signal });
    }
    if (typeof window.ResizeObserver === 'function') {
      try {
        const observer = new window.ResizeObserver(() => {
          if (lessorPad === pad) resizeLessorPad();
        });
        observer.observe(canvas);
        pad.resizeObserver = observer;
      } catch (error) { /* ignore */ }
    } else {
      window.addEventListener('resize', () => {
        if (lessorPad === pad) resizeLessorPad();
      }, { signal });
    }
  }

  function mergeLessorSignDocuments(baseDocs, result) {
    const prev = result && result.previousContract && typeof result.previousContract === 'object' ? result.previousContract : null;
    const contract = result && result.contract && typeof result.contract === 'object' ? result.contract : null;
    const invoice = result && result.invoice && typeof result.invoice === 'object' ? result.invoice : null;
    const list = (Array.isArray(baseDocs) ? baseDocs : []).map((d) => (d && typeof d === 'object' ? { ...d } : null)).filter(Boolean);
    const typeOf = (d) => String((d && (d.docType || d.type)) || '').toLowerCase();
    const upsert = (doc) => {
      if (!doc) return;
      const next = { ...doc };
      const incomingId = String(next.id || '');
      const incomingNo = String(next.docNo || '');
      const incomingVersion = Number(next.version) || 0;
      let idx = list.findIndex((d) => (incomingId && String(d.id || '') === incomingId) || (incomingNo && String(d.docNo || '') === incomingNo));
      if (idx < 0 && incomingVersion > 0) {
        idx = list.findIndex((d) => typeOf(d) === typeOf(next) && Math.max(1, Number(d.version) || 1) === incomingVersion);
      }
      if (idx >= 0) list[idx] = { ...list[idx], ...next };
      else list.push(next);
    };
    const latestVersion = contract ? Math.max(1, Number(contract.version) || 1) : 0;
    if (contract && latestVersion > 1) {
      list.forEach((d, idx) => {
        if (typeOf(d) === 'contract' && Math.max(1, Number(d.version) || 1) < latestVersion) {
          list[idx] = { ...d, status: 'superseded', signingStatus: 'superseded', awaitingLessor: false };
        }
      });
    }
    if (prev) upsert({ ...prev, status: 'superseded', signingStatus: 'superseded', awaitingLessor: false });
    if (contract) upsert({ ...contract, status: contract.status === 'superseded' ? 'superseded' : 'signed', signingStatus: contract.status === 'superseded' ? 'superseded' : 'completed', awaitingLessor: false });
    if (invoice) upsert(invoice);
    return list;
  }

  async function submitLessorSignature(form) {
    const booking = bookingById(state.openBookingId);
    if (!booking || !form) return;
    const msg = $('#lessor-sign-msg', form);
    const submit = $('#lessor-sign-submit', form);
    const nameInput = $('#lessor-signer-name', form);
    const titleInput = $('#lessor-signer-title', form);
    const showErr = (text) => {
      if (msg) {
        msg.className = 'booking-action-msg is-error';
        msg.textContent = text;
        msg.hidden = false;
      }
      const padRoot = $('#lessor-sign-pad', form);
      if (padRoot) padRoot.classList.add('is-error');
      toast(text);
    };
    if (!booking.serverSynced) {
      showErr('รายการนี้ยังไม่ได้ซิงก์กับเซิร์ฟเวอร์กลาง จึงยังลงนามผู้ให้เช่าไม่ได้');
      return;
    }
    if (!LineBridge || !LineBridge.enabled || !LineBridge.hasAdminKey()) {
      showErr('กรุณาเชื่อมต่อเซิร์ฟเวอร์และยืนยันตัวตนแอดมินก่อนลงนามผู้ให้เช่า');
      return;
    }
    const signerName = String(nameInput && nameInput.value || '').trim().slice(0, 120);
    if (signerName.length < 2) {
      showErr('กรุณาระบุชื่อ-นามสกุลผู้มีอำนาจลงนามฝั่งผู้ให้เช่า (อย่างน้อย 2 ตัวอักษร)');
      if (nameInput) { try { nameInput.focus(); } catch (error) { /* ignore */ } }
      return;
    }
    const signerTitle = String(titleInput && titleInput.value || '').trim().slice(0, 120) || 'ผู้มีอำนาจลงนาม';
    const checked = validateLessorPad();
    if (!checked.ok) {
      showErr(checked.error);
      return;
    }
    const ref = booking.serverRef || booking.ref || booking.id || '';
    if (submit) {
      submit.disabled = true;
      submit.dataset.busy = 'true';
    }
    if (msg) {
      msg.className = 'booking-action-msg is-info';
      msg.textContent = 'กำลังบันทึกลายเซ็นผู้ให้เช่าและออกสัญญาฉบับสมบูรณ์…';
      msg.hidden = false;
    }
    let result;
    try {
      result = await LineBridge.request('/api/admin/bookings/' + encodeURIComponent(ref) + '/contract/lessor-sign', {
        method: 'POST',
        json: { lessorSignerName: signerName, lessorSignerTitle: signerTitle, lessorSignatureImage: checked.dataUrl },
        admin: true,
      });
    } catch (error) {
      result = { ok: false, error: 'เชื่อมต่อระบบกลางไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' };
    }
    if (!result || !result.ok) {
      if (submit) {
        submit.disabled = false;
        delete submit.dataset.busy;
      }
      showErr((result && result.error) || 'บันทึกลงนามผู้ให้เช่าไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      return;
    }

    const now = Store.nowIso();
    const mergedDocs = mergeLessorSignDocuments(booking.documents, result);
    const rawForMerge = {
      ...(result.booking && typeof result.booking === 'object' ? result.booking : {}),
      documents: mergedDocs,
    };
    let updated = mergeWorkerBooking(rawForMerge, booking) || booking;
    const docNo = (result.contract && result.contract.docNo) || '';
    if (!updated.lessorSignedAt) updated.lessorSignedAt = (result.contract && result.contract.lessorSignedAt) || now;
    if (!updated.lessorSignerName) updated.lessorSignerName = (result.contract && result.contract.lessorSignerName) || signerName;
    if (!updated.lessorSignerTitle) updated.lessorSignerTitle = (result.contract && result.contract.lessorSignerTitle) || signerTitle;
    if (!updated.lessorSignatureImage) updated.lessorSignatureImage = checked.dataUrl;
    updated.signingStatus = 'completed';
    updated.awaitingLessor = false;
    updated.updatedAt = updated.updatedAt || now;
    if (!result.alreadySigned && !result.idempotent) {
      updated.history = Array.isArray(updated.history) ? updated.history : [];
      updated.history.push({
        at: now,
        type: 'contract',
        label: `ผู้ให้เช่าลงนามสัญญาฉบับสมบูรณ์ ${docNo ? docNo + ' ' : ''}โดย ${signerName}${signerTitle ? ' (' + signerTitle + ')' : ''}`,
      });
    }
    updateBootstrapBooking(rawForMerge);
    try { Store.save(state.db); } catch (error) { /* keep the server-confirmed view in memory */ }
    renderAll();
    if (state.openBookingId === booking.id && el.bookingDialog.open) {
      renderBookingDetail(booking.id);
      showBookingActionMsg(
        result.alreadySigned || result.idempotent
          ? `สัญญาลงนามผู้ให้เช่าไว้แล้ว${docNo ? ' · ' + docNo : ''}`
          : `ลงนามผู้ให้เช่า ${signerName} เรียบร้อย · สัญญาฉบับสมบูรณ์${docNo ? ' ' + docNo : ''} พร้อมเก็บฉบับเดิมเป็นประวัติแล้ว`,
        'success',
      );
    }
    toast('ลงนามผู้ให้เช่าเรียบร้อย · ออกสัญญาฉบับสมบูรณ์แล้ว');
  }

  function conflictAlertFor(b) {
    if (!b) return '';
    if (b.status === 'new') {
      const hints = Store.requestConflictHints(state.db, b);
      if (hints.conflicts.length) {
        const refs = hints.conflicts.map((o) => conflictSummaryText(o)).join(' · ');
        return `<div class="admin-alert admin-alert--warn"><span>คำขอนี้อาจทับคิวของรถที่แนะนำ: ${refs} — เลือกรถคันอื่นหรือเลื่อนวันก่อนยืนยัน</span></div>`;
      }
    }
    const alerts = [];
    if (Store.BLOCKING.includes(b.status)) {
      const conflicts = Store.conflictsFor(state.db, b, b.id);
      if (conflicts.length) {
        alerts.push(`<div class="admin-alert admin-alert--danger"><span>พบรายการกันคิวซ้อนกัน: ${conflicts.map((o) => conflictSummaryText(o)).join(' · ')}</span></div>`);
      }
    }
    const late = Store.lateReturnInfo(b);
    if (late) {
      alerts.push(`<div class="admin-alert admin-alert--danger" data-late-warning><span>เลยกำหนดคืนรถแล้ว ${esc(formatMinutes(late.minutes))} — ต้องบันทึกคืนรถก่อนส่งมอบรถคันนี้ให้คิวถัดไป (ห้ามส่งมอบซ้ำ)</span></div>`);
    }
    if (b.vehicleId && ['pending', 'confirmed'].includes(b.status)) {
      const stillOut = Store.unreturnedForVehicle(state.db, b.vehicleId, b.id);
      if (stillOut.length) {
        alerts.push(`<div class="admin-alert admin-alert--danger" data-unreturned-warning><span>รถคันนี้ยังไม่คืนจาก ${stillOut.map((o) => esc(o.ref)).join(', ')} — ยังส่งมอบซ้ำไม่ได้จนกว่าจะบันทึกคืนรถ</span></div>`);
      }
    }
    return alerts.join('');
  }

  function freeSuggestionHtml(b) {
    if (!b || !Store.isIso(b.pickup)) return '';
    const free = Store.freeVehiclesFor(state.db, b, b.id).filter((v) => v.id !== b.vehicleId);
    if (!free.length) return 'ไม่พบรถคันอื่นที่ว่างในช่วงวันเวลานี้ — ลองเลื่อนวันหรือตรวจรถในร้าน';
    return 'รถที่ว่างในช่วงวันเวลานี้: ' + free.map((v) => esc(v.name)).join(', ');
  }

  function serverBookingOperationForm(b) {
    if (!b.serverSynced) return '';
    if (b.status === 'returned') {
      const balance = Math.max(0, Number(b.serverRentalBalance) || 0);
      return `<details class="detail-box">
        <summary>เคลียร์ยอดและปิดงาน</summary>
        <form class="admin-form" data-booking-operation="close_booking">
          <p>ยอดค่าเช่าคงเหลือ <strong>${money(balance)} บาท</strong></p>
          ${balance > 0 ? `<label>วิธีชำระ <select name="method" required>
            <option value="">เลือกวิธีชำระ</option><option value="transfer">โอนเงิน</option><option value="cash">เงินสด</option><option value="other">อื่น ๆ</option>
          </select></label><label><input type="checkbox" name="received" required> ได้รับชำระ ${money(balance)} บาทแล้ว</label>` : ''}
          <button class="btn btn-gold btn-sm" type="submit">ยืนยันปิดงาน</button>
          <p role="status" data-operation-message hidden></p>
        </form>
      </details>`;
    }
    const extend = b.status === 'picked_up';
    if (!extend && !['pending', 'confirmed'].includes(b.status)) return '';
    const label = extend ? 'ต่อเวลาเช่า' : 'เลื่อนวันหรือเวลานัด';
    return `<details class="detail-box">
      <summary>${label}</summary>
      <form class="admin-form" data-booking-operation="${extend ? 'extend_booking' : 'reschedule'}">
        ${extend ? '' : `<label>วันรับรถ <input type="date" name="pickupDate" value="${esc(b.pickup)}" required></label>
          <label>เวลารับรถ <input type="time" name="pickupTime" value="${esc(b.pickupTime)}" required></label>`}
        <label>วันคืนรถ <input type="date" name="returnDate" value="${esc(b.return)}" required></label>
        <label>เวลาคืนรถ <input type="time" name="returnTime" value="${esc(b.returnTime)}" required></label>
        ${b.contractSignedAt ? '<p>สัญญาที่ลงนามแล้วเก็บตามเดิม กรุณาบันทึกข้อตกลงแก้ไขกับลูกค้าก่อนเปลี่ยนคิว</p>' : ''}
        <label>เหตุผล <input type="text" name="reason" maxlength="300" ${b.contractSignedAt ? 'required' : ''}></label>
        <button class="btn btn-gold btn-sm" type="submit">บันทึก${label}</button>
        <p role="status" data-operation-message hidden></p>
      </form>
    </details>`;
  }

  async function submitBookingOperation(form) {
    const booking = bookingById(state.openBookingId);
    const message = form.querySelector('[data-operation-message]');
    const submit = form.querySelector('button[type="submit"]');
    if (!booking?.serverSynced || submit.disabled) return;
    const show = (text) => { message.hidden = false; message.textContent = text; };
    if (!LineBridge?.enabled || !LineBridge.hasAdminKey()) {
      show('กรุณาเชื่อมต่อระบบกลางด้วยสิทธิ์แอดมินก่อนบันทึก');
      return;
    }

    const action = form.dataset.bookingOperation;
    const values = Object.fromEntries(new FormData(form));
    const payload = { ...values, action, notifyLine: false, expectedUpdatedAt: booking.updatedAt };
    if (action === 'close_booking') {
      payload.balanceReceived = values.received ? booking.serverRentalBalance : 0;
      delete payload.received;
    }
    const fingerprint = JSON.stringify(payload);
    if (form.dataset.quoteFor === fingerprint) payload.expectedTotal = Number(form.dataset.quoteTotal);
    submit.disabled = true;
    show('กำลังบันทึกกับระบบกลาง…');
    let result;
    try { result = await LineBridge.bookingAction(booking.serverRef || booking.ref, payload); }
    catch { result = { ok: false, error: 'เชื่อมต่อระบบกลางไม่สำเร็จ กรุณาลองอีกครั้ง' }; }
    finally { submit.disabled = false; }
    if (!result?.ok) {
      if (result?.code === 'REVIEW_RENTAL_TOTAL') {
        form.dataset.quoteFor = fingerprint;
        form.dataset.quoteTotal = String(result.rentalTotal);
        show(`ยอดค่าเช่าใหม่ ${money(result.rentalTotal)} บาท กดบันทึกอีกครั้งเพื่อยืนยันยอดนี้`);
      } else {
        show(result?.error || 'บันทึกไม่สำเร็จ กรุณาตรวจข้อมูลอีกครั้ง');
      }
      return;
    }

    mergeWorkerBooking(result.booking, booking);
    updateBootstrapBooking(result.booking);
    Store.save(state.db);
    renderAll();
    if (state.openBookingId === booking.id && el.bookingDialog.open) {
      renderBookingDetail(booking.id);
      showBookingActionMsg(result.adminReplyText || 'บันทึกในระบบกลางแล้ว', 'success');
    }
  }

  const HANDOVER_ANGLE_PRESETS = ['ด้านหน้ารถ', 'ด้านหลังรถ', 'ข้างซ้าย', 'ข้างขวา', 'หน้าปัดไมล์/แบต', 'ภายในห้องโดยสาร'];

  function handoverPhotosFor(b) {
    if (!b || !Array.isArray(b.handoverPhotos)) return [];
    return b.handoverPhotos.filter((p) => p && p.url && (p.stage || 'handover') === 'handover');
  }

  function bookingPickupMs(b) {
    if (!b) return NaN;
    if (Number.isFinite(Number(b.pickupTs)) && Number(b.pickupTs) > 0) return Number(b.pickupTs);
    const d = String(b.pickup || b.pickupDate || '').trim();
    const t = String(b.pickupTime || '09:00').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return NaN;
    return Date.parse(`${d}T${/^\d{2}:\d{2}$/.test(t) ? t : '09:00'}:00+07:00`);
  }

  function focusHandoverSection(noticeText) {
    const sec = el.bookingBody ? el.bookingBody.querySelector('[data-handover-section]') : null;
    if (sec) {
      sec.classList.remove('is-spotlight');
      void sec.offsetWidth;
      sec.classList.add('is-spotlight');
      try { sec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (error) { /* ignore */ }
    }
    if (noticeText) {
      showBookingActionMsg(noticeText, 'danger');
      toast(noticeText);
    }
  }

  function compressHandoverImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('อ่านไฟล์รูปไม่สำเร็จ'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ'));
        img.onload = () => {
          const maxSide = 1400;
          let w = img.naturalWidth || img.width || 1200;
          let h = img.naturalHeight || img.height || 900;
          if (w > maxSide || h > maxSide) {
            const ratio = Math.min(maxSide / w, maxSide / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) { resolve(String(reader.result || '')); return; }
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.82));
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    });
  }

  function handoverSectionHtml(b) {
    if (!b || !['confirmed', 'picked_up', 'returned', 'closed'].includes(b.status)) return '';
    const photos = handoverPhotosFor(b);
    const count = photos.length;
    const isConfirmed = b.status === 'confirmed';
    const isPickedUp = b.status === 'picked_up';
    const defaultReturnLoc = String(b.returnLocation || (lineState.bootstrap && lineState.bootstrap.settings && lineState.bootstrap.settings.returnLocation) || (state.db.settings && state.db.settings.returnLocation) || (state.db.settings && state.db.settings.address) || '').trim();
    const pickupMs = bookingPickupMs(b);
    const beforePickup = Number.isFinite(pickupMs) && Date.now() < pickupMs;
    const pickupTimeLabel = `${thaiDateLong(b.pickup)}${b.pickupTime ? ' เวลา ' + b.pickupTime + ' น.' : ''}`;

    const galleryHtml = count
      ? `<div class="handover-photo-grid">${photos.map((p, idx) => `
          <figure class="handover-photo-card" data-handover-photo-id="${esc(p.id || String(idx))}">
            <button type="button" class="handover-photo-thumb" data-open-image-preview data-image-url="${esc(p.url)}" data-image-title="รูปสภาพรถตอนรับ #${idx + 1}${p.caption ? ' · ' + esc(p.caption) : ''}" data-image-meta="${esc(b.ref + (p.createdAt ? ' · ' + thaiDateTime(p.createdAt) : ''))}">
              <img src="${esc(p.url)}" alt="${esc(p.caption || 'รูปสภาพรถตอนรับ ' + (idx + 1))}" loading="lazy">
            </button>
            <figcaption>
              <span>${esc(p.caption || 'มุมที่ ' + (idx + 1))}</span>
              ${isConfirmed ? `<button type="button" class="handover-photo-del" data-delete-handover-photo="${esc(p.id || '')}" aria-label="ลบรูปที่ ${idx + 1}">ลบ</button>` : ''}
            </figcaption>
          </figure>`).join('')}</div>`
      : `<div class="handover-photo-empty">ยังไม่มีรูปสภาพรถก่อนส่งมอบ — ถ่ายอย่างน้อย 1 รูป (รอบคัน / หน้าปัดไมล์ / ภายใน) เพื่อปลดล็อกปุ่มส่งมอบรถ</div>`;

    if (isConfirmed) {
      const canConfirm = count >= 1;
      const timingBanner = beforePickup
        ? `<div class="handover-timing-banner is-scheduled"><strong>ส่งหาลูกค้าตรงเวลานัดอัตโนมัติ:</strong> แอดมินถ่ายรูปและกดยืนยันล่วงหน้าได้ทันที ระบบจะส่งการ์ดรับรถพร้อมรูปให้ลูกค้าอัตโนมัติในวันที่ <strong>${esc(pickupTimeLabel)}</strong></div>`
        : `<div class="handover-timing-banner is-now"><strong>ถึงเวลานัดรับรถแล้ว:</strong> เมื่อกดยืนยัน ระบบจะส่งการ์ดรับรถพร้อมรูปสภาพรถและกำหนดคืนให้ลูกค้าทาง LINE ทันที</div>`;

      return `<section class="detail-box handover-box" id="booking-handover-section" data-handover-section>
        <div class="handover-box-head">
          <div>
            <p class="eyebrow">ขั้นตอนส่งมอบรถ · HANDOVER INSPECTION</p>
            <h3>ถ่ายรูปสภาพรถก่อนส่งมอบ <span class="handover-count-pill ${canConfirm ? 'is-ready' : 'is-req'}">${count} / 10 รูป · ${canConfirm ? 'พร้อมส่งมอบ' : 'บังคับขั้นต่ำ 1 รูป'}</span></h3>
          </div>
        </div>
        <div class="handover-upload-bar">
          <div class="handover-presets" role="group" aria-label="เลือกมุมถ่ายด่วน">
            ${HANDOVER_ANGLE_PRESETS.map((lbl) => `<button type="button" class="handover-preset-btn" data-handover-angle="${esc(lbl)}">${esc(lbl)}</button>`).join('')}
          </div>
          <div class="handover-upload-controls">
            <input type="text" class="handover-caption-input" id="handover-caption-input" maxlength="120" placeholder="คำบรรยายมุมถ่าย (ไม่บังคับ) เช่น ด้านหน้ารถ">
            <label class="btn btn-gold btn-sm handover-file-btn">
              <span>ถ่ายรูปด้วยกล้อง</span>
              <input type="file" accept="image/*" capture="environment" data-handover-photo-input ${count >= 10 ? 'disabled' : ''}>
            </label>
            <label class="btn btn-outline-navy btn-sm handover-file-btn">
              <span>เลือกหลายรูปจากคลัง</span>
              <input type="file" accept="image/*" multiple data-handover-photo-input ${count >= 10 ? 'disabled' : ''}>
            </label>
          </div>
          <p class="handover-upload-msg" id="handover-upload-msg" role="status" hidden></p>
        </div>
        ${galleryHtml}
        <form id="booking-handover-form" class="handover-confirm-form" novalidate>
          <div class="handover-fields-grid">
            <label class="admin-field"><span>เลขไมล์ตอนรับรถ (กม.)</span><input name="odometer" type="number" min="0" step="1" inputmode="numeric" value="${b.handoverOdometer != null ? esc(String(b.handoverOdometer)) : ''}" placeholder="เช่น 24580"></label>
            <label class="admin-field"><span>ระดับแบต EV / น้ำมัน</span><input name="fuelLevel" type="text" maxlength="60" value="${esc(b.handoverFuelLevel || '')}" placeholder="เช่น แบต 100% หรือ เต็มถัง"></label>
            <label class="admin-field admin-field--full"><span>สถานที่คืนรถ (แสดงใน Flex ให้ลูกค้า)</span><input name="returnLocation" type="text" maxlength="300" value="${esc(defaultReturnLoc)}" placeholder="เช่น หน้าร้าน Safeway หรือสนามบินสุวรรณภูมิ"></label>
            <label class="admin-field admin-field--full"><span>หมายเหตุสภาพรถตอนส่งมอบ</span><input name="handoverNote" type="text" maxlength="300" value="${esc(b.handoverNote || '')}" placeholder="เช่น รอบคันปกติ ยางอะไหล่ครบ กุญแจ 1 ดอก"></label>
          </div>
          ${timingBanner}
          <div class="handover-confirm-actions">
            <button type="submit" class="btn btn-gold" id="btn-confirm-handover" data-confirm-handover ${canConfirm ? '' : 'disabled'}>ยืนยันส่งมอบรถให้ลูกค้า (${count} รูป)</button>
            ${canConfirm ? '' : '<span class="handover-lock-hint">กรุณาถ่ายหรือแนบรูปรถอย่างน้อย 1 รูปเพื่อเปิดปุ่มยืนยันส่งมอบรถ</span>'}
          </div>
        </form>
      </section>`;
    }

    const deliveryStatusText = b.customerHandoverSentAt
      ? `ส่งการ์ดรับรถพร้อมรูปให้ลูกค้าแล้ว · ${thaiDateTime(b.customerHandoverSentAt)}`
      : (isPickedUp ? `บันทึกส่งมอบแล้ว · รอส่งการ์ดรับรถพร้อมรูปให้ลูกค้าอัตโนมัติเวลา ${pickupTimeLabel}` : 'เสร็จสิ้นขั้นตอนรับ–คืนรถแล้ว');
    const metaBits = [
      b.handoverOdometer != null ? `เลขไมล์ ${Number(b.handoverOdometer).toLocaleString('th-TH')} กม.` : '',
      b.handoverFuelLevel ? `พลังงาน ${b.handoverFuelLevel}` : '',
      defaultReturnLoc ? `จุดคืนรถ: ${defaultReturnLoc}` : '',
      b.handoverNote ? `หมายเหตุ: ${b.handoverNote}` : '',
    ].filter(Boolean);

    return `<section class="detail-box handover-box handover-box--done" id="booking-handover-section" data-handover-section>
      <div class="handover-box-head">
        <div>
          <p class="eyebrow">หลักฐานสภาพรถตอนส่งมอบ · ${count} รูป</p>
          <h3>${esc(deliveryStatusText)}</h3>
        </div>
        ${isPickedUp ? `<button type="button" class="btn btn-gold btn-sm" ${b.serverSynced ? `data-line-booking-action="return_car" data-booking-id="${esc(b.id)}"` : 'data-status-action="returned"'}>ยืนยันรับรถคืนแล้ว</button>` : ''}
      </div>
      ${isPickedUp ? '<p class="handover-early-return-note">หากลูกค้าคืนรถก่อนกำหนด กด “ยืนยันรับรถคืนแล้ว” ได้ทันที ระบบจะยกเลิกแจ้งเตือนก่อนคืนรถ 1 ชม. ให้ลูกค้าอัตโนมัติ</p>' : ''}
      ${metaBits.length ? `<p class="handover-meta-line">${esc(metaBits.join(' · '))}</p>` : ''}
      ${galleryHtml}
    </section>`;
  }

  async function handleHandoverPhotoUpload(input) {
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length) return;
    const b = bookingById(state.openBookingId);
    if (!b) return;
    const msgEl = $('#handover-upload-msg', el.bookingBody);
    const setMsg = (text, tone) => {
      if (!msgEl) return;
      msgEl.hidden = !text;
      msgEl.textContent = text || '';
      msgEl.className = 'handover-upload-msg' + (tone ? ' is-' + tone : '');
    };
    const existingCount = handoverPhotosFor(b).length;
    const room = Math.max(0, 10 - existingCount);
    if (room <= 0) {
      setMsg('แนบรูปครบสูงสุด 10 รูปแล้ว หากต้องการเพิ่มกรุณาลบรูปเก่าออกก่อน', 'error');
      return;
    }
    const chosen = files.slice(0, room);
    const captionInput = $('#handover-caption-input', el.bookingBody);
    const caption = captionInput ? String(captionInput.value || '').trim() : '';
    setMsg(`กำลังย่อและอัปโหลดรูปสภาพรถ ${chosen.length} รูป…`, 'info');
    let compressed;
    try {
      compressed = [];
      for (const file of chosen) {
        const dataUrl = await compressHandoverImage(file);
        compressed.push({ imageBase64: dataUrl, caption });
      }
    } catch (error) {
      setMsg((error && error.message) || 'ไม่สามารถประมวลผลไฟล์รูปภาพได้', 'error');
      return;
    }

    if (b.serverSynced && LineBridge && LineBridge.enabled && LineBridge.hasAdminKey()) {
      const target = b.serverRef || b.ref;
      let res;
      try {
        res = await LineBridge.uploadHandoverPhotos(target, { stage: 'handover', photos: compressed });
      } catch (error) {
        res = { ok: false, error: 'อัปโหลดรูปไม่สำเร็จ กรุณาลองใหม่' };
      }
      if (!res || !res.ok) {
        setMsg((res && res.error) || 'อัปโหลดรูปไม่สำเร็จ กรุณาลองใหม่', 'error');
        toast((res && res.error) || 'อัปโหลดรูปไม่สำเร็จ');
        return;
      }
      b.handoverPhotos = Array.isArray(res.photos) ? res.photos : [];
      b.handoverPhotoCount = Number(res.photoCount || b.handoverPhotos.length);
      updateBootstrapBooking({ id: b.id, ref: b.ref, handoverPhotos: b.handoverPhotos, handoverPhotoCount: b.handoverPhotoCount });
      try { Store.save(state.db); } catch (error) { /* keep in memory */ }
      renderBookingDetail(b.id);
      toast(`อัปโหลดรูปสภาพรถแล้ว (${b.handoverPhotoCount} รูป)`);
      return;
    }

    // Local preview fallback when offline
    const now = Store.nowIso();
    b.handoverPhotos = Array.isArray(b.handoverPhotos) ? b.handoverPhotos : [];
    compressed.forEach((item, i) => {
      b.handoverPhotos.push({
        id: 'local-hp-' + Date.now().toString(36) + '-' + i,
        stage: 'handover',
        mimeType: 'image/jpeg',
        caption: item.caption || '',
        createdAt: now,
        url: item.imageBase64,
      });
    });
    b.handoverPhotoCount = handoverPhotosFor(b).length;
    try { Store.save(state.db); } catch (error) { /* ignore */ }
    renderBookingDetail(b.id);
    toast(`แนบรูปสภาพรถในโหมดพรีวิวแล้ว (${b.handoverPhotoCount} รูป)`);
  }

  async function handleDeleteHandoverPhoto(photoId) {
    const b = bookingById(state.openBookingId);
    if (!b || !photoId) return;
    if (b.serverSynced && LineBridge && LineBridge.enabled && LineBridge.hasAdminKey()) {
      const target = b.serverRef || b.ref;
      let res;
      try { res = await LineBridge.deleteHandoverPhoto(target, photoId); }
      catch (error) { res = { ok: false, error: 'ลบรูปไม่สำเร็จ' }; }
      if (!res || !res.ok) {
        toast((res && res.error) || 'ลบรูปไม่สำเร็จ');
        return;
      }
      b.handoverPhotos = Array.isArray(res.photos) ? res.photos : [];
      b.handoverPhotoCount = Number(res.photoCount || b.handoverPhotos.length);
      updateBootstrapBooking({ id: b.id, ref: b.ref, handoverPhotos: b.handoverPhotos, handoverPhotoCount: b.handoverPhotoCount });
      try { Store.save(state.db); } catch (error) { /* ignore */ }
      renderBookingDetail(b.id);
      toast('ลบรูปสภาพรถแล้ว');
      return;
    }
    b.handoverPhotos = (b.handoverPhotos || []).filter((p) => p && String(p.id) !== String(photoId));
    b.handoverPhotoCount = handoverPhotosFor(b).length;
    try { Store.save(state.db); } catch (error) { /* ignore */ }
    renderBookingDetail(b.id);
    toast('ลบรูปสภาพรถแล้ว');
  }

  async function handleConfirmHandoverForm(form) {
    const b = bookingById(state.openBookingId);
    if (!b) return;
    const photos = handoverPhotosFor(b);
    if (photos.length < 1) {
      focusHandoverSection('กรุณาถ่ายหรือแนบรูปรถอย่างน้อย 1 รูปก่อนยืนยันส่งมอบรถ');
      return;
    }
    const val = (name) => (form.elements[name] ? String(form.elements[name].value || '').trim() : '');
    const odometerRaw = val('odometer');
    const odometer = odometerRaw !== '' && Number.isFinite(Number(odometerRaw)) ? Math.max(0, Math.round(Number(odometerRaw))) : null;
    const fuelLevel = val('fuelLevel');
    const returnLocation = val('returnLocation');
    const handoverNote = val('handoverNote');

    if (b.serverSynced && LineBridge && LineBridge.enabled && LineBridge.hasAdminKey()) {
      const submitBtn = $('#btn-confirm-handover', form);
      if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'กำลังยืนยันส่งมอบรถ…'; }
      const target = b.serverRef || b.ref;
      let res;
      try {
        res = await LineBridge.bookingAction(target, {
          action: 'handover',
          depositHeld: true,
          odometer,
          fuelLevel,
          returnLocation,
          handoverNote,
          note: handoverNote,
        });
      } catch (error) {
        res = { ok: false, error: 'เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาลองใหม่' };
      }
      if (!res || !res.ok) {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = `ยืนยันส่งมอบรถให้ลูกค้า (${photos.length} รูป)`; }
        showBookingActionMsg((res && res.error) || 'ยืนยันส่งมอบรถไม่สำเร็จ', 'danger');
        toast((res && res.error) || 'ยืนยันส่งมอบรถไม่สำเร็จ');
        return;
      }
      if (res.booking) {
        const updated = mergeWorkerBooking(res.booking, b);
        updateBootstrapBooking(res.booking);
        try { Store.save(state.db); } catch (error) { /* ignore */ }
        renderAll();
        if (updated) {
          renderBookingDetail(updated.id);
          showBookingActionMsg(res.adminReplyText || 'บันทึกส่งมอบรถเรียบร้อยแล้ว', 'success');
        }
      }
      toast(res.customerHandoverScheduled ? 'บันทึกส่งมอบรถแล้ว · ระบบจะส่งการ์ดพร้อมรูปให้ลูกค้าตรงเวลานัด' : 'ส่งมอบรถและแจ้งลูกค้าพร้อมรูปเรียบร้อย');
      return;
    }

    // Local preview fallback
    b.handoverOdometer = odometer;
    b.handoverFuelLevel = fuelLevel;
    b.returnLocation = returnLocation;
    b.handoverNote = handoverNote;
    setBookingStatus(b.id, 'picked_up');
  }

  function renderBookingDetail(id) {
    const b = bookingById(id);
    if (!b) { closeDialog(el.bookingDialog); return; }
    const t = Store.calcTotals(b);
    const v = getVehicle(b.vehicleId);
    const cust = b.customer || {};
    const actions = [];
    if (b.status === 'new') {
      actions.push('<button type="button" class="btn btn-outline-navy btn-sm" data-status-action="pending">ติดต่อแล้ว · กันคิวชั่วคราว</button>');
      actions.push('<button type="button" class="btn btn-gold btn-sm" data-status-action="confirmed">ยืนยันการจอง</button>');
      actions.push('<button type="button" class="btn btn-outline-navy btn-sm admin-btn-danger-ghost" data-status-action="cancel">ปฏิเสธ / ยกเลิก</button>');
    } else if (b.status === 'pending') {
      actions.push('<button type="button" class="btn btn-gold btn-sm" data-status-action="confirmed">ยืนยันการจอง</button>');
      actions.push('<button type="button" class="btn btn-outline-navy btn-sm admin-btn-danger-ghost" data-status-action="cancel">ยกเลิก</button>');
    } else if (b.status === 'confirmed') {
      actions.push('<button type="button" class="btn btn-gold btn-sm" data-status-action="picked_up">ลูกค้ารับรถแล้ว</button>');
      actions.push('<button type="button" class="btn btn-outline-navy btn-sm" data-status-action="cancel">ยกเลิกการจอง</button>');
    } else if (b.status === 'picked_up') {
      actions.push('<button type="button" class="btn btn-gold btn-sm" data-status-action="returned">ลูกค้าคืนรถแล้ว</button>');
    } else if (b.status === 'returned' && !b.serverSynced) {
      actions.push('<button type="button" class="btn btn-gold btn-sm" data-status-action="closed">ปิดงาน (ต้องเคลียร์ยอดและเงินประกัน)</button>');
    }

    const paymentDraft = readDraft(DRAFT.payment + ':' + b.id) || {};
    const noteDraft = readDraft(DRAFT.note + ':' + b.id);
    const payments = (b.payments || []).map((pay) => `<li><span>${esc(thaiDateTime(pay.at))} · ${esc(METHOD_LABEL[pay.method] || 'ไม่ระบุวิธี')}${pay.note ? ' · ' + esc(pay.note) : ''}</span><strong>+${money(pay.amount)} บาท</strong></li>`).join('');
    const refunds = (b.depositRefunds || []).map((r) => `<li><span>${esc(thaiDateTime(r.at))} · คืนเงินประกัน${r.note ? ' · ' + esc(r.note) : ''}</span><strong>-${money(r.amount)} บาท</strong></li>`).join('');
    const invCount = b.docs && b.docs.versions ? (b.docs.versions.invoice || []).length : 0;
    const conCount = b.docs && b.docs.versions ? (b.docs.versions.contract || []).length : 0;
    const destInfo = Store.provinceInfo(b.destinationProvince || b.destinationProvinceName || '');
    const destName = b.destinationProvinceName || (destInfo ? destInfo.name : '');
    const destZoneLabel = (destInfo ? destInfo.zoneLabel : '') || b.destinationZoneLabel || '';
    const destMultiplier = Number(b.provinceMultiplier) > 0 ? Number(b.provinceMultiplier) : 1;

    teardownLessorPad();
    el.bookingBody.innerHTML = `
      <div class="admin-dialog-head">
        <div>
          <p class="eyebrow">รายละเอียดการจอง · ${esc(b.ref)} · เวลาไทย</p>
          <h2 id="booking-dialog-title">${esc(cust.name || 'ไม่ระบุชื่อลูกค้า')}</h2>
          <div class="booking-detail-badges">${statusBadge(b)} ${workflowBadge(b)} ${demoBadge(b)} ${sourceBadge(b)} ${payBadge(b)}</div>
        </div>
        <button class="admin-dialog-x" type="button" data-close-dialog aria-label="ปิดรายละเอียดการจอง">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
        </button>
      </div>
      ${conflictAlertFor(b)}
      ${serverBookingOperationForm(b)}
      <div class="booking-action-msg" hidden></div>
      <div class="booking-actions">
        ${actions.join('')}
        ${b.serverSynced ? '' : `<button type="button" class="btn btn-outline-navy btn-sm" data-edit-booking="${esc(b.id)}">แก้ไขการจอง</button>`}
        <button type="button" class="btn btn-outline-navy btn-sm" data-open-doc="invoice" data-doc-booking="${esc(b.id)}">ใบแจ้งหนี้${invCount ? ' (' + invCount + ')' : ''}</button>
        <button type="button" class="btn btn-outline-navy btn-sm" data-open-doc="contract" data-doc-booking="${esc(b.id)}">สัญญาเช่า${conCount ? ' (' + conCount + ')' : ''}</button>
      </div>
      ${lineQuickBarHtml(b, { key: 'booking' })}
      ${handoverSectionHtml(b)}

      <div class="detail-grid">
        <section class="detail-box">
          <h3>ข้อมูลลูกค้า (ข้อมูลสมมติสำหรับพรีวิว)</h3>
          <dl class="detail-dl">
            <div><dt>ชื่อ</dt><dd>${esc(cust.name || '—')}</dd></div>
            <div><dt>เบอร์โทร</dt><dd>${cust.phone ? `<a href="tel:${esc(cust.phone.replace(/[^\d+]/g, ''))}">${esc(cust.phone)}</a>` : '—'}</dd></div>
            <div><dt>LINE ID</dt><dd>${esc(cust.lineId || '—')}</dd></div>
            <div><dt>บัญชี LINE ที่ผูกกับการจอง</dt><dd data-booking-line-link>${b.lineUserId ? 'ผูกบัญชี LINE แล้ว · ' + esc(cust.name || 'ลูกค้า LINE') + ' (แอดมินเห็นว่าเป็นผู้กดจอง)' : (b.source === 'line' ? 'จองผ่าน LINE (ไม่มีรหัสผู้ใช้ในโหมดพรีวิว)' : 'ยังไม่ผูกบัญชี LINE — จองผ่านเว็บ/ฟอร์มหรือยังไม่ได้ซิงก์')}</dd></div>
            <div><dt>อีเมล</dt><dd>${esc(cust.email || '—')}</dd></div>
            <div><dt>ที่อยู่</dt><dd>${esc(cust.address || '—')}</dd></div>
            <div><dt>ช่องทาง / สร้างเมื่อ</dt><dd>${esc(Store.SOURCES[b.source] || b.source || '—')} · ${esc(thaiDateTime(b.createdAt))}</dd></div>
          </dl>
          <p class="admin-muted">ข้อมูลลูกค้าส่วนอื่นเป็นข้อมูลสมมติสำหรับพรีวิว — เอกสารยืนยันตัวตนที่ลูกค้าส่งจะแสดงในกล่อง “เอกสารยืนยันตัวตนลูกค้า” ด้านล่าง และต้องเก็บเป็นความลับ</p>
          ${b.customerNote ? `<p class="detail-note"><strong>หมายเหตุลูกค้า:</strong> ${esc(b.customerNote)}</p>` : ''}
          ${b.cancelReason ? `<p class="detail-note detail-note--danger"><strong>เหตุผลที่ยกเลิก:</strong> ${esc(b.cancelReason)}</p>` : ''}
        </section>

        <section class="detail-box">
          <h3>รถและการเดินทาง (Asia/Bangkok)</h3>
          <dl class="detail-dl">
            <div><dt>รถที่จัดให้</dt><dd>${v ? esc(v.name) + (v.plate ? ' · ' + esc(v.plate) : '') + (v.color ? ' · ' + esc(v.color) : '') : '<span class="admin-warnish">ยังไม่ระบุรถ</span>'}</dd></div>
            <div><dt>รุ่นที่ลูกค้าสนใจ</dt><dd>${esc(b.preferredModel || '—')}</dd></div>
            <div><dt>จังหวัดปลายทาง</dt><dd data-booking-destination>${destName ? esc(destName) + (destZoneLabel ? ' <small class="admin-muted">· ' + esc(destZoneLabel) + ((destInfo && destInfo.zone === 'upcountry') || (Number(b.provinceMultiplier) > 0 && b.provinceMultiplier !== 1) ? ' · ตัวคูณ ' + destMultiplier.toFixed(2) : '') + '</small>' : '') : '<span class="admin-warnish">ยังไม่ระบุ (ข้อมูลก่อนเพิ่มฟีเจอร์)</span>'}</dd></div>
            <div><dt>วันรับรถ</dt><dd>${esc(thaiDateLong(b.pickup))}${b.pickupTime ? ' · ' + esc(b.pickupTime) + ' น.' : (b.status === 'new' ? ' · ยังไม่ระบุเวลา' : ' · ไม่ระบุเวลา')}</dd></div>
            <div><dt>วันคืนรถ</dt><dd>${esc(thaiDateLong(b.return))}${b.returnTime ? ' · ' + esc(b.returnTime) + ' น.' : (b.status === 'new' ? ' · ยังไม่ระบุเวลา' : ' · ไม่ระบุเวลา')}</dd></div>
            <div><dt>ช่วงเวลาที่กันไว้</dt><dd>${esc(timeRange(b))}</dd></div>
            <div><dt>ประเภท / จำนวนวัน</dt><dd>${esc(TYPE_LABEL[b.type] || 'รายวัน')} · ${Store.rentalDays(b)} วัน (คิด ${t.units} ${esc(UNIT_LABEL[b.type] || 'วัน')})</dd></div>
            ${b.status === 'pending' && b.holdExpiresAt ? `<div><dt>กันคิวถึง</dt><dd>${esc(thaiDateTime(b.holdExpiresAt))} น. (ไทย)</dd></div>` : ''}
            ${b.actualPickupAt ? `<div><dt>รับรถจริง</dt><dd>${esc(thaiDateTime(b.actualPickupAt))} น.</dd></div>` : ''}
            ${b.actualReturnAt ? `<div><dt>คืนรถจริง</dt><dd>${esc(thaiDateTime(b.actualReturnAt))} น.${b.lateReturnMinutes ? ' · ช้า ' + esc(formatMinutes(b.lateReturnMinutes)) : ''}</dd></div>` : ''}
            ${b.message ? `<div><dt>ข้อความจากหน้าเว็บ</dt><dd><pre class="detail-pre">${esc(b.message)}</pre></dd></div>` : ''}
          </dl>
        </section>

        <section class="detail-box detail-box--money">
          <h3>การเงินและการชำระ</h3>
          <div class="money-lines">
            <div><span>ค่าเช่า (${esc(TYPE_LABEL[b.type] || 'รายวัน')} ${t.units} ${esc(UNIT_LABEL[b.type] || 'วัน')} × ${money(t.rate)})</span><strong>${money(t.rent)} บาท</strong></div>
            <div><span>ค่าบริการรับ–ส่งรถ</span><strong>${money(t.delivery)} บาท</strong></div>
            <div><span>ส่วนลด</span><strong>-${money(t.discount)} บาท</strong></div>
            <div class="money-total"><span>ยอดรวมค่าเช่า</span><strong>${money(t.total)} บาท</strong></div>
            <div><span>ชำระแล้ว (จาก ${(b.payments || []).length} งวด)</span><strong>${money(t.paid)} บาท</strong></div>
            <div class="money-balance"><span>ยอดคงเหลือ</span><strong>${money(t.balance)} บาท</strong></div>
            <div><span>เงินประกัน · ${esc(DEPOSIT_LABEL[b.depositStatus] || DEPOSIT_LABEL.none)}</span><strong>${money(t.deposit)} บาท</strong></div>
          </div>
          ${payments ? `<ul class="payment-history">${payments}</ul>` : ''}
          ${refunds ? `<ul class="payment-history payment-history--refund">${refunds}</ul>` : ''}
          <form class="pay-form" id="booking-pay-form" novalidate>
            <h4>บันทึกรับชำระครั้งนี้ (แยกงวด)</h4>
            <p class="admin-muted">ชำระแล้ว ${money(t.paid)} บาท · คงเหลือ ${money(t.balance)} บาท</p>
            <div class="pay-form-row">
              <label><span>ยอดรับชำระครั้งนี้ (บาท)</span><input name="paid" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(paymentDraft.paid != null ? paymentDraft.paid : '')}" placeholder="เช่น 1000 หรือ 1000.50"></label>
              <label><span>วิธีชำระ</span>
                <select name="method">
                  ${Object.keys(METHOD_LABEL).map((k) => `<option value="${k}"${(paymentDraft.method != null ? paymentDraft.method : (b.paymentMethod || '')) === k ? ' selected' : ''}>${METHOD_LABEL[k]}</option>`).join('')}
                </select>
              </label>
            </div>
            <label class="pay-note-label"><span>บันทึกการชำระ (เช่น เวลา/เลขอ้างอิง)</span><input name="paymentNote" type="text" maxlength="120" value="${esc(paymentDraft.note != null ? paymentDraft.note : (b.paymentNote || ''))}"></label>
            <div class="pay-form-actions">
              <button class="btn btn-gold btn-sm" type="submit">บันทึกยอดชำระครั้งนี้</button>
              ${t.deposit > 0 && b.depositStatus !== 'returned' ? `<button class="btn btn-outline-navy btn-sm" type="button" data-deposit-toggle>คืนเงินประกัน ${money(t.deposit)} บาท</button>` : ''}
            </div>
          </form>
        </section>

        <section class="detail-box">
          <h3>เอกสารของการจองนี้ (แยกตามเลขจอง)</h3>
          <div class="detail-docs">
            <div><span class="detail-doc-label">ใบแจ้งหนี้ / ใบเสร็จ</span><strong>${esc(b.invoiceNo || '—')}</strong><small>${invCount ? 'ออกแล้ว ' + invCount + ' ฉบับ · ล่าสุด ' + esc(thaiDate(String(b.docs.invoiceIssuedAt).slice(0, 10))) : 'ยังไม่ได้พิมพ์/ออกเอกสาร'}</small><button type="button" class="btn btn-outline-navy btn-sm" data-open-doc="invoice" data-doc-booking="${esc(b.id)}">เปิดบิล</button></div>
            <div><span class="detail-doc-label">สัญญาเช่ารถ</span><strong>${esc(b.contractNo || '—')}</strong><small>${conCount ? 'ออกแล้ว ' + conCount + ' ฉบับ · ล่าสุด ' + esc(thaiDate(String(b.docs.contractIssuedAt).slice(0, 10))) : 'ยังไม่ได้พิมพ์/ออกเอกสาร'}</small><button type="button" class="btn btn-outline-navy btn-sm" data-open-doc="contract" data-doc-booking="${esc(b.id)}">เปิดสัญญา</button></div>
          </div>
          <p class="admin-muted">เอกสารทุกฉบับเป็นตัวอย่าง · เก็บสำเนาฉบับเดิมและออกฉบับใหม่แยกได้ในหน้าต่างเอกสาร</p>
        </section>

        <section class="detail-box detail-box--identity" data-booking-identity>
          <h3>เอกสารยืนยันตัวตนลูกค้า (บัตรประชาชน / ใบขับขี่)</h3>
          ${identityDocsHtml(b.identityDocuments)}
          <p class="admin-muted">เอกสารจากหน้าเว็บลูกค้าและ LINE ถูกบันทึกเข้าที่การจองเดียวกัน — กดปุ่มเพื่อดูรูปภาพแนบเต็มจอ เอกสารส่วนบุคคล กรุณาเก็บเป็นความลับและไม่ส่งต่อ</p>
        </section>

        <section class="detail-box detail-box--slips" data-booking-slips>
          <h3>สลิปโอนเงิน / หลักฐานการชำระ</h3>
          ${slipsHtml(b.slips)}
          <p class="admin-muted">สลิปจากหน้าเว็บลูกค้าและ LINE ถูกบันทึกเข้าที่การจองเดียวกัน — กดปุ่ม “ดูรูปสลิปโอนเงิน” เพื่อตรวจยอดก่อนยืนยันรับมัดจำ</p>
        </section>

        <section class="detail-box detail-box--signature" data-booking-signature>
          <h3>ลายเซ็นผู้เช่าในสัญญาออนไลน์</h3>
          ${bookingSignatureHtml(b)}
          <p class="admin-muted">ภาพลายเซ็นนี้บันทึกจากกระดานเซ็นของผู้เช่าโดยตรงและแสดงในสัญญา A4 — เก็บเป็นข้อมูลส่วนบุคคลเช่นเดียวกับเอกสารยืนยันตัวตน</p>
        </section>

        ${lessorSignPanelHtml(b)}

        <section class="detail-box">
          <h3>โน้ตภายในร้าน</h3>
          <form id="booking-note-form" class="note-form">
            <label for="booking-admin-note">บันทึกช่วยจำ (ลูกค้าเห็นเฉพาะในทีมร้าน)</label>
            <textarea id="booking-admin-note" name="adminNote" rows="3" maxlength="500" placeholder="เช่น ลูกค้าขอรับรถช้าถึง 11:00 / รอโอนส่วนที่เหลือ">${esc(noteDraft != null ? noteDraft : (b.adminNote || ''))}</textarea>
            <button class="btn btn-outline-navy btn-sm" type="submit">บันทึกโน้ต</button>
          </form>
        </section>
      </div>

      <section class="detail-history">
        <h3>ประวัติการทำงาน</h3>
        <ol class="admin-history">
          ${(b.history || []).slice().reverse().map((h) => `<li><time>${esc(thaiDateTime(h.at))}</time><span>${esc(h.label)}</span></li>`).join('')}
        </ol>
      </section>
    `;
    if ($('#lessor-sign-panel', el.bookingBody)) setupLessorPad();
  }

  function showBookingActionMsg(text, tone) {
    const node = $('.booking-action-msg', el.bookingBody);
    if (!node) return;
    node.className = 'booking-action-msg' + (tone === 'danger' ? ' is-error' : ' is-info');
    node.textContent = text;
    node.hidden = false;
  }

  function setBookingStatus(id, action) {
    let b = bookingById(id);
    if (!b) return;
    const previousStatus = b.status;
    // Re-read the latest stored copy (also expires overdue holds with history) so a stale
    // detail dialog cannot confirm a released hold or overwrite a newer booking.
    state.db = reloadDbFromStore();
    b = bookingById(id);
    if (!b) { renderAll(); return; }
    const db = state.db;
    const now = Store.nowIso();
    const fail = (message) => {
      if (b.status !== previousStatus) {
        renderAll();
        renderBookingDetail(id);
      }
      showBookingActionMsg(message, 'danger');
      toast(message);
    };
    const commitStatus = (nextStatus, label, extra) => {
      const backup = JSON.parse(JSON.stringify(db));
      b.status = nextStatus;
      if (extra) Object.assign(b, extra);
      b.updatedAt = now;
      b.history = b.history || [];
      b.history.push({ at: now, type: 'status', label });
      Store.logActivity(db, { at: now, type: 'status', bookingId: b.id, label: `${b.ref}: ${label}` });
      if (!Store.save(db)) {
        state.db = backup;
        renderAll();
        renderBookingDetail(id);
        const restoredMsg = $('.booking-action-msg', el.bookingBody);
        if (restoredMsg) { restoredMsg.className = 'booking-action-msg is-error'; restoredMsg.textContent = 'บันทึกไม่สำเร็จ: พื้นที่จัดเก็บในเบราว์เซอร์เต็มหรือถูกปิด'; restoredMsg.hidden = false; }
        toast('บันทึกสถานะไม่สำเร็จ กรุณาตรวจพื้นที่ว่าง');
        return false;
      }
      renderAll();
      renderBookingDetail(b.id);
      toast(label);
      return true;
    };

    if (action === 'pending') {
      if (b.status !== 'new') return fail('กันคิวได้เฉพาะรายการรอตรวจเท่านั้น');
      if (!b.vehicleId) return fail('ยังไม่ได้เลือกรถ — กด “แก้ไขการจอง” เพื่อเลือกรถและตรวจราคาก่อนกันคิว');
      const v = getVehicle(b.vehicleId);
      if (!v) return fail('ไม่พบรถที่เลือกในระบบ');
      const timeErr = Store.validateBookingTimes(b, { requireTimes: true, checkPast: true, checkEndNotPast: true });
      if (timeErr) return fail(timeErr);
      const conflicts = Store.conflictsFor(db, Object.assign({}, b, { status: 'pending' }), b.id);
      if (conflicts.length) {
        return fail(`กันคิวไม่ได้ เพราะทับหรือติดช่วงปิดซ่อม: ${conflicts.map((o) => conflictSummaryText(o)).join(', ')} · ${freeSuggestionHtml(b)}`);
      }
      const holdMs = Math.max(1, Number(db.settings.holdMinutes) || 30) * 60000;
      return commitStatus('pending', 'ติดต่อลูกค้าแล้ว · กันคิวชั่วคราว', { holdExpiresAt: new Date(Date.now() + holdMs).toISOString() });
    }
    if (action === 'confirmed') {
      if (!Store.canTransition(b.status, 'confirmed')) return fail(`เปลี่ยนจาก “${(Store.STATUS[b.status] || {}).label || b.status}” เป็นยืนยันไม่ได้ตามลำดับสถานะ`);
      if (!b.vehicleId) return fail('ยังไม่ได้เลือกรถ — กด “แก้ไขการจอง” เพื่อเลือกรถและตรวจราคาก่อนยืนยัน');
      const v = getVehicle(b.vehicleId);
      if (!v) return fail('ไม่พบรถที่เลือกในระบบ');
      if (v.status !== 'ready') return fail(`รถ ${v.name} อยู่ระหว่างซ่อม/ปิดรับ — เปลี่ยนรถหรือเปิดรถก่อนยืนยัน`);
      const timeErr = Store.validateBookingTimes(b, { requireTimes: true, checkPast: true, checkEndNotPast: true });
      if (timeErr) return fail(timeErr);
      const candidate = Object.assign({}, b, { status: 'confirmed' });
      const conflicts = Store.conflictsFor(db, candidate, b.id);
      if (conflicts.length) {
        return fail(`ยืนยันไม่ได้ เพราะทับกับคิวยืนยัน/กันคิว/ช่วงปิดซ่อม: ${conflicts.map((o) => conflictSummaryText(o)).join(', ')} · ${freeSuggestionHtml(b)}`);
      }
      const existingRate = Number(b.rate) > 0 ? Number(b.rate) : 0;
      const finalRate = existingRate > 0 ? existingRate : vehicleRateFor(v, b.type, b.destinationProvince);
      if (!(finalRate > 0)) return fail(rateRequiredMessage(b.type, v));
      const extra = { holdExpiresAt: '' };
      if (existingRate <= 0) {
        extra.rate = finalRate;
        extra.billingUnits = Number(b.billingUnits) > 0 ? Number(b.billingUnits) : Store.defaultUnits(Object.assign({}, b, { rate: finalRate }));
      }
      return commitStatus('confirmed', `ยืนยันการจองแล้ว · ${vehicleLabel(b.vehicleId) || ''}${finalRate ? ' · ' + money(finalRate) + ' บาท/' + (UNIT_LABEL[b.type] || 'วัน') : ''}`, extra);
    }
    if (action === 'picked_up') {
      if (b.status !== 'confirmed') return fail(`ยังรับรถไม่ได้: ต้องอยู่ในสถานะ “ยืนยันแล้ว” ก่อน (ปัจจุบัน ${(Store.STATUS[b.status] || {}).label || b.status})`);
      const v = getVehicle(b.vehicleId);
      if (!v) return fail('ยังไม่ได้เลือกรถในร้าน');
      const endMs = Store.bookingEndMs(b);
      if (Number.isFinite(endMs) && endMs <= Date.now()) return fail('เลยกำหนดเวลาคืนรถแล้ว — เลื่อนช่วงเวลาเช่าก่อนบันทึกรับรถ');
      const stillOut = Store.unreturnedForVehicle(db, b.vehicleId, b.id);
      if (stillOut.length) {
        return fail(`ส่งมอบซ้ำไม่ได้: รถ ${v.name} ยังไม่คืนจาก ${stillOut.map((o) => o.ref).join(', ')} — บันทึกคืนรถคันเดิมก่อน`);
      }
      const conflicts = Store.conflictsFor(db, Object.assign({}, b, { status: 'picked_up' }), b.id);
      if (conflicts.length) return fail(`รับรถไม่ได้ เพราะทับกับรายการอื่น: ${conflicts.map((o) => conflictSummaryText(o)).join(', ')}`);
      return commitStatus('picked_up', 'บันทึกรับรถแล้ว · กำลังเช่า', { actualPickupAt: now });
    }
    if (action === 'returned') {
      if (b.status !== 'picked_up') return fail(`บันทึกคืนรถซ้ำไม่ได้: รายการนี้ไม่ได้อยู่ในสถานะกำลังเช่า (ปัจจุบัน ${(Store.STATUS[b.status] || {}).label || b.status})`);
      if (b.actualReturnAt) return fail('บันทึกคืนรถแล้ว — ไม่บันทึกซ้ำ');
      const late = Store.lateReturnInfo(b, Date.now());
      const lateNote = late ? ` · คืนช้า ${formatMinutes(late.minutes)}` : '';
      return commitStatus('returned', 'บันทึกคืนรถแล้ว' + lateNote + (b.depositStatus === 'held' && Number(b.depositAmount) > 0 ? ' · ยังถือเงินประกัน' : ''), { actualReturnAt: now, lateReturnMinutes: late ? late.minutes : 0 });
    }
    if (action === 'closed') {
      if (b.status !== 'returned') return fail('ปิดงานได้เมื่อสถานะ “คืนรถแล้ว” เท่านั้น');
      const t = Store.calcTotals(b);
      if (t.balance > 0) return fail(`ยังมียอดค่าเช่าค้าง ${money(t.balance)} บาท — บันทึกรับชำระเพิ่มก่อนปิดงาน`);
      if (b.depositStatus === 'held' && t.deposit > 0) return fail(`ยังไม่ได้คืนเงินประกัน ${money(t.deposit)} บาท — กดคืนเงินประกันก่อนปิดงาน`);
      return commitStatus('closed', 'ปิดงานแล้ว · เคลียร์ยอดและเงินประกันครบ', { closedAt: now });
    }
    if (action === 'cancel') {
      if (b.status === 'picked_up') return fail('รถออกไปแล้ว — ต้องบันทึกคืนรถก่อน จึงจะปิดหรือยกเลิกรายการได้');
      if (b.status === 'returned' || b.status === 'closed') return fail('รายการนี้คืนรถแล้ว — ไม่สามารถยกเลิกย้อนหลังได้');
      if (b.status === 'cancelled') return fail('รายการนี้ยกเลิกแล้ว');
      askConfirm({
        title: 'ยกเลิก / ปฏิเสธรายการนี้?',
        message: `รายการ ${b.ref} (${b.customer.name || 'ไม่ระบุชื่อ'}) จะถูกบันทึกเป็นยกเลิกและไม่กันคิวรถอีก — ประวัติและเอกสารเดิมยังเปิดดูได้`,
        okLabel: 'ยืนยันยกเลิก',
        danger: true,
      }).then((ok) => {
        if (!ok) return;
        const current = bookingById(id);
        if (!current || current.status === 'cancelled') return;
        commitStatus('cancelled', 'ยกเลิก/ปฏิเสธรายการโดยผู้ดูแล', { cancelReason: 'ยกเลิกโดยผู้ดูแลร้าน (โหมดตัวอย่าง)', holdExpiresAt: '' });
      });
    }
  }

  function openBooking(id) {
    state.openBookingId = id;
    if (!bookingById(id)) return;
    renderBookingDetail(id);
    openDialog(el.bookingDialog);
    if (state.pendingDeepLinkModal === 'handover') {
      state.pendingDeepLinkModal = '';
      window.setTimeout(() => focusHandoverSection(''), 80);
    }
  }

  // ---------- MANUAL BOOKING FORM ----------
  function vehicleOptions(selectedId, includeEmpty) {
    const opts = [];
    if (includeEmpty) opts.push(`<option value="">— ยังไม่ระบุรถ (รอจัดสรร) —</option>`);
    (state.db.vehicles || []).forEach((v) => {
      const meta = [v.status !== 'ready' ? VEHICLE_STATUS_LABEL[v.status] : '', v.plate, v.dailyRate ? money(v.dailyRate) + '/วัน' : ''].filter(Boolean).join(' · ');
      opts.push(`<option value="${esc(v.id)}"${v.id === selectedId ? ' selected' : ''}>${esc(v.name)}${meta ? ' (' + esc(meta) + ')' : ''}</option>`);
    });
    return opts.join('');
  }

  function manualDraftKey() {
    return DRAFT.manual + ':' + (state.editBookingId || 'new');
  }

  function persistManualDraft(form) {
    if (!form) return;
    writeDraft(manualDraftKey(), {
      values: formValues(form),
      unitsEdited: Boolean(form.elements.units && form.elements.units.dataset.edited === '1'),
    });
  }

  function openManualDialog(options) {
    const opts = options || {};
    const editing = opts.bookingId ? bookingById(opts.bookingId) : null;
    state.editBookingId = editing ? editing.id : '';
    state.reopenDetailAfterEdit = Boolean(opts.reopenDetail);
    const today = Store.todayIso();
    const draft = editing ? JSON.parse(JSON.stringify(editing)) : {
      source: 'walkin',
      status: 'confirmed',
      type: 'daily',
      pickup: (opts.prefill && opts.prefill.pickup) || today,
      pickupTime: '09:00',
      return: (opts.prefill && opts.prefill.pickup) ? Store.addDays(opts.prefill.pickup, 1) : Store.addDays(today, 1),
      returnTime: '09:00',
      destinationProvince: (opts.prefill && opts.prefill.province) || 'bangkok',
      destinationProvinceName: '',
      vehicleId: (opts.prefill && opts.prefill.vehicleId) || '',
      preferredModel: '',
      rate: 0,
      billingUnits: null,
      deliveryFee: 0,
      discount: 0,
      depositAmount: Number(state.db.settings.defaultDeposit) || 0,
      depositStatus: Number(state.db.settings.defaultDeposit) > 0 ? 'held' : 'none',
      paidAmount: 0,
      paymentMethod: '',
      paymentNote: '',
      customerNote: '',
      adminNote: '',
      customer: {},
    };
    const cust = draft.customer || {};
    const draftProvince = Store.provinceInfo(draft.destinationProvince || draft.destinationProvinceName || '') || Store.provinceInfo('bangkok');
    draft.destinationProvince = draftProvince.code;
    draft.destinationProvinceName = draftProvince.name;
    if (!editing) {
      const v = getVehicle(draft.vehicleId);
      draft.rate = vehicleRateFor(v, draft.type, draft.destinationProvince);
    }
    const units = Number(draft.billingUnits) > 0 ? Number(draft.billingUnits) : Store.defaultUnits(draft);
    el.manualTitle.textContent = editing ? `แก้ไขการจอง · ${editing.ref}` : 'เพิ่มการจองด้วยมือ';
    el.manualBody.innerHTML = `
      <p class="admin-form-lead">${editing ? 'แก้ไขรายละเอียดการจองนี้ — ระบบจะตรวจลำดับสถานะและคิวซ้ำก่อนบันทึก โดยไม่ลบของเดิมถ้าไม่ผ่าน' : 'สำหรับลูกค้าที่โทรจอง เดินเข้ามาคุยหน้าร้าน หรือทักผ่านช่องทางอื่น — ข้อมูลสมมติเท่านั้น ระบบตรวจคิวซ้อนและออกเลขที่บิล/สัญญาของรายการนี้ให้ทันที'}</p>
      <div class="admin-alert admin-alert--warn" data-demo-form-note><span><strong>โหมดทดลอง:</strong> ใช้ข้อมูลสมมติเท่านั้น · ห้ามกรอกข้อมูลอัตลักษณ์ส่วนบุคคลหรือเอกสารสิทธิ์จริง — ระบบไม่มีช่องรับและไม่เก็บข้อมูลเหล่านี้</span></div>
      <form id="manual-form" class="admin-form" novalidate>
        <div class="admin-form-grid">
          <label class="admin-field"><span>ช่องทางที่จอง</span>
            <select name="source">${Object.keys(Store.SOURCES).map((k) => `<option value="${k}"${(draft.source || 'walkin') === k ? ' selected' : ''}>${Store.SOURCES[k]}</option>`).join('')}</select>
          </label>
          <label class="admin-field"><span>สถานะ (ตามลำดับที่อนุญาต)</span>
            <select name="status">${Object.keys(Store.STATUS).map((k) => `<option value="${k}"${(draft.status || 'confirmed') === k ? ' selected' : ''}>${Store.STATUS[k].label}</option>`).join('')}</select>
          </label>
        </div>

        <fieldset class="admin-fieldset">
          <legend>ข้อมูลลูกค้า (สมมติ)</legend>
          <div class="admin-form-grid">
            <label class="admin-field"><span>ชื่อ-นามสกุล <b>*</b></span><input name="name" type="text" maxlength="80" value="${esc(cust.name || '')}" placeholder="เช่น ลูกค้าทดสอบ ใจดี (ไม่ใช่ข้อมูลจริง)" autocomplete="off"></label>
            <label class="admin-field"><span>เบอร์โทร <b>*</b></span><input name="phone" type="text" inputmode="tel" maxlength="40" value="${esc(cust.phone || '')}" placeholder="เช่น 080-000-0000"></label>
            <label class="admin-field"><span>LINE ID (ไม่บังคับ)</span><input name="lineId" type="text" maxlength="60" value="${esc(cust.lineId || '')}" placeholder="เช่น @demo-line"></label>
            <label class="admin-field"><span>อีเมล <b>*</b></span><input name="email" type="email" maxlength="120" value="${esc(cust.email || '')}" placeholder="เช่น name@example.com (ข้อมูลสมมติ)"></label>
            <label class="admin-field admin-field--full"><span>ที่อยู่สำหรับออกสัญญา</span><input name="address" type="text" maxlength="180" value="${esc(cust.address || '')}" placeholder="บ้านเลขที่ / ถนน / เขต / จังหวัด (ข้อมูลสมมติ)"></label>
          </div>
        </fieldset>

        <fieldset class="admin-fieldset">
          <legend>รถและช่วงเวลาเช่า (เวลาไทย Asia/Bangkok · ช่วง [รับ, คืน))</legend>
          <div class="admin-form-grid">
            <label class="admin-field admin-field--full"><span>รถในร้าน</span>
              <select name="vehicleId">${vehicleOptions(draft.vehicleId || '', true)}</select>
            </label>
            <label class="admin-field admin-field--full"><span>จังหวัดปลายทางที่จะนำรถไป <b>*</b></span>
              <select name="destinationProvince">${provinceOptionsHtml(draft.destinationProvince)}</select>
              <small class="admin-muted" data-province-rate-hint></small>
            </label>
            <label class="admin-field"><span>ประเภทการเช่า</span>
              <select name="type">
                <option value="daily"${draft.type !== 'monthly' ? ' selected' : ''}>รายวัน</option>
                <option value="monthly"${draft.type === 'monthly' ? ' selected' : ''}>รายเดือน</option>
              </select>
            </label>
            <label class="admin-field"><span>จำนวนที่คิดเงิน (วัน/เดือน)</span><input name="units" type="number" min="1" step="1" inputmode="numeric" value="${units}"${editing ? ' data-edited="1"' : ''}></label>
            <label class="admin-field"><span>วันรับรถ <b>*</b></span><input name="pickup" type="date" value="${esc(draft.pickup || '')}"></label>
            <label class="admin-field"><span>เวลารับรถ (ไทย) <b>*</b></span><input name="pickupTime" type="time" value="${esc(draft.pickupTime || '09:00')}"></label>
            <label class="admin-field"><span>วันคืนรถ <b>*</b></span><input name="return" type="date" value="${esc(draft.return || '')}"></label>
            <label class="admin-field"><span>เวลาคืนรถ (ไทย) <b>*</b></span><input name="returnTime" type="time" value="${esc(draft.returnTime || '09:00')}"></label>
            ${editing ? '' : `<label class="admin-field admin-field--full"><span>รุ่นที่ลูกค้าสนใจ / รายละเอียดทริป</span><input name="preferredModel" type="text" maxlength="100" value="${esc(draft.preferredModel || '')}" placeholder="ถ้ามี"></label>`}
          </div>
        </fieldset>

        <fieldset class="admin-fieldset">
          <legend>ราคาและการชำระ (ทุกยอดเป็นสมมติ)</legend>
          <div class="admin-form-grid admin-form-grid--money">
            <label class="admin-field"><span>ค่าเช่าต่อหน่วย (บาท)</span><input name="rate" type="number" min="0" step="0.01" inputmode="decimal" value="${Number(draft.rate) || 0}"><small class="admin-muted" data-rate-hint></small></label>
            <label class="admin-field"><span>ค่าบริการรับ–ส่งรถ</span><input name="deliveryFee" type="number" min="0" step="0.01" inputmode="decimal" value="${Number(draft.deliveryFee) || 0}"></label>
            <label class="admin-field"><span>ส่วนลด</span><input name="discount" type="number" min="0" step="0.01" inputmode="decimal" value="${Number(draft.discount) || 0}"></label>
            <label class="admin-field"><span>เงินประกัน (คืนเมื่อคืนรถ)</span><input name="depositAmount" type="number" min="0" step="0.01" inputmode="decimal" value="${Number(draft.depositAmount) || 0}"></label>
            <label class="admin-field"><span>สถานะเงินประกัน<span class="admin-muted" data-deposit-lock-note></span></span>
              <select name="depositStatus"${editing ? ' data-locked="1"' : ''}>
                <option value="none"${(draft.depositStatus || 'none') === 'none' ? ' selected' : ''}>ยังไม่รับเงินประกัน</option>
                <option value="held"${draft.depositStatus === 'held' ? ' selected' : ''}>ถือเงินประกันอยู่</option>
                <option value="returned"${draft.depositStatus === 'returned' ? ' selected' : ''}>คืนเงินประกันแล้ว</option>
              </select>
            </label>
            <label class="admin-field"><span>ยอดชำระแล้ว (ค่าเช่าทั้งหมด)</span><input name="paidAmount" type="number" min="0" step="0.01" inputmode="decimal" value="${Number(draft.paidAmount) || 0}"></label>
            <label class="admin-field"><span>วิธีชำระ</span>
              <select name="paymentMethod">${Object.keys(METHOD_LABEL).map((k) => `<option value="${k}"${(draft.paymentMethod || '') === k ? ' selected' : ''}>${METHOD_LABEL[k]}</option>`).join('')}</select>
            </label>
            <label class="admin-field"><span>หมายเหตุการชำระ</span><input name="paymentNote" type="text" maxlength="120" value="${esc(draft.paymentNote || '')}" placeholder="เช่น โอนเมื่อ 10:30"></label>
          </div>
          <div class="admin-calc" id="manual-summary" aria-live="polite"></div>
        </fieldset>

        <div class="admin-form-grid">
          <label class="admin-field admin-field--full"><span>หมายเหตุจากลูกค้า / รายละเอียดทริป</span><textarea name="customerNote" rows="2" maxlength="400">${esc(draft.customerNote || '')}</textarea></label>
          <label class="admin-field admin-field--full"><span>โน้ตภายในร้าน (ลูกค้าไม่เห็น)</span><textarea name="adminNote" rows="2" maxlength="500">${esc(draft.adminNote || '')}</textarea></label>
        </div>
        <div class="admin-alert admin-alert--danger" id="manual-error" role="alert" hidden></div>
        <div class="admin-form-actions">
          <button class="btn btn-outline-navy" type="button" data-close-dialog>ยกเลิก (เก็บร่างไว้)</button>
          <button class="btn btn-gold" type="submit">${editing ? 'บันทึกการแก้ไข' : 'บันทึกการจอง'}</button>
        </div>
      </form>`;
    const form = el.manualBody.querySelector('#manual-form');
    const savedDraft = readDraft(manualDraftKey());
    if (savedDraft && savedDraft.values) {
      applyFormValues(form, savedDraft.values);
      if (savedDraft.unitsEdited && form.elements.units) form.elements.units.dataset.edited = '1';
    }
    const lockNote = form.querySelector('[data-deposit-lock-note]');
    if (lockNote && editing) lockNote.textContent = editing.depositStatus === 'returned' ? ' · คืนแล้ว เปลี่ยนย้อนหลังไม่ได้' : (editing.depositStatus === 'held' ? ' · คืนผ่านปุ่มในรายละเอียดเท่านั้น' : '');
    refreshManualSummary(form);
    openDialog(el.manualDialog);
  }

  function readManualForm(form) {
    const get = (name) => (form.elements[name] ? form.elements[name].value : '');
    const num = (name) => {
      const raw = get(name);
      const value = Number(raw);
      return Number.isFinite(value) ? value : 0;
    };
    return {
      source: get('source') || 'walkin',
      status: get('status') || 'confirmed',
      type: get('type') === 'monthly' ? 'monthly' : 'daily',
      pickup: get('pickup'),
      pickupTime: get('pickupTime'),
      return: get('return'),
      returnTime: get('returnTime'),
      destinationProvince: Store.normalizeProvinceCode(get('destinationProvince') || 'bangkok') || 'bangkok',
      vehicleId: get('vehicleId'),
      preferredModel: (get('preferredModel') || '').trim(),
      hasPreferredField: Boolean(form.elements.preferredModel),
      billingUnits: Math.max(1, Math.round(num('units') || 1)),
      rate: Math.max(0, num('rate')),
      deliveryFee: Math.max(0, num('deliveryFee')),
      discount: Math.max(0, num('discount')),
      depositAmount: Math.max(0, num('depositAmount')),
      depositStatus: get('depositStatus') || 'none',
      paidAmount: Math.max(0, num('paidAmount')),
      paymentMethod: get('paymentMethod') || '',
      paymentNote: (get('paymentNote') || '').trim(),
      customerNote: (get('customerNote') || '').trim(),
      adminNote: (get('adminNote') || '').trim(),
      customer: {
        name: (get('name') || '').trim(),
        phone: (get('phone') || '').trim(),
        lineId: (get('lineId') || '').trim(),
        email: (get('email') || '').trim(),
        address: (get('address') || '').trim(),
      },
    };
  }

  function refreshManualSummary(form) {
    if (!form) return;
    const data = readManualForm(form);
    const unitsEl = form.elements.units;
    const pick = data.pickup, ret = data.return;
    if (!unitsEl.dataset.edited && Store.isIso(pick)) {
      unitsEl.value = Store.defaultUnits({ type: data.type, pickup: pick, return: ret && ret > pick ? ret : Store.addDays(pick, 1) });
      data.billingUnits = Math.max(1, Math.round(Number(unitsEl.value) || 1));
    }
    if (data.depositAmount <= 0) data.depositStatus = 'none';
    const province = Store.provinceInfo(data.destinationProvince) || Store.provinceInfo('bangkok');
    const pricing = currentProvincePricing();
    const multiplier = Store.provinceMultiplierFor(pricing, province.code);
    const t = Store.calcTotals(data);
    const summary = $('#manual-summary', form);
    const rateHint = form.querySelector('[data-rate-hint]');
    const provinceHint = form.querySelector('[data-province-rate-hint]');
    if (provinceHint) {
      provinceHint.textContent = `${province.zoneLabel}${province.zone === 'upcountry' ? ' · ตัวคูณ ' + multiplier.toFixed(2) : ' · ราคาเดียวกับกรุงเทพฯ'} — ระบบคิดค่าเช่าตามจังหวัดให้อัตโนมัติ (แก้ราคาที่ตกลงเองได้)`;
    }
    if (rateHint) {
      const v = getVehicle(data.vehicleId);
      rateHint.textContent = data.type === 'monthly' && v && vehicleRateFor(v, 'monthly', province.code) <= 0 && !(data.rate > 0)
        ? 'ยังไม่มีราคารายเดือนในระบบ — กรุณากรอกราคาที่ตกลงก่อนยืนยัน (ห้ามใช้ราคารายวันแทน)'
        : '';
    }
    if (!summary) return;
    const days = Store.isIso(pick) ? Store.rentalDays({ pickup: pick, return: ret }) : 1;
    summary.innerHTML = `
      <div><span>ระยะเวลา</span><strong>${days} วัน</strong></div>
      <div><span>ช่วงเวลา (ไทย)</span><strong>${esc(Store.isIso(pick) && Store.isIso(ret) ? timeRange({ pickup: pick, pickupTime: data.pickupTime, return: ret, returnTime: data.returnTime }) : 'ยังไม่ครบ')}</strong></div>
      <div><span>จังหวัดปลายทาง</span><strong>${esc(province.name)} · ×${multiplier.toFixed(2)}</strong></div>
      <div><span>ค่าเช่า ${t.units} ${esc(UNIT_LABEL[data.type])} × ${money(t.rate)}</span><strong>${money(t.rent)} บาท</strong></div>
      <div><span>รวมค่าเช่า + บริการ - ส่วนลด</span><strong>${money(t.total)} บาท</strong></div>
      <div><span>ชำระแล้ว / คงเหลือ</span><strong>${money(t.paid)} / ${money(t.balance)} บาท</strong></div>`;
  }

  function submitManualForm(form) {
    const data = readManualForm(form);
    const err = $('#manual-error', form);
    const fail = (msg) => {
      if (err) { err.textContent = msg; err.hidden = false; try { err.scrollIntoView({ block: 'nearest' }); } catch (error) {} }
      toast(msg);
    };
    if (!data.customer.name) return fail('กรุณากรอกชื่อลูกค้า (ข้อมูลสมมติ)');
    if (!data.customer.phone) return fail('กรุณากรอกเบอร์โทรติดต่อ');
    if (!data.customer.email) return fail('กรุณากรอกอีเมล');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(data.customer.email)) return fail('กรุณากรอกอีเมลให้ถูกต้อง เช่น name@example.com');
    // LINE ID is optional; name, phone and email are required for every booking.
    // Refresh from storage so overdue holds are released with history and conflicts are checked against latest data.
    state.db = reloadDbFromStore();
    const db = state.db;
    const existing = state.editBookingId ? bookingById(state.editBookingId) : null;
    if (state.editBookingId && !existing) return fail('ไม่พบรายการที่จะแก้ไข — อาจถูกนำเข้าหรือล้างข้อมูลแล้ว');
    const status = Store.STATUS[data.status] ? data.status : 'confirmed';
    if (!existing) {
      if (!['new', 'pending', 'confirmed'].includes(status)) {
        return fail(`ลำดับสถานะ: สร้างรายการใหม่เป็น “${Store.STATUS[status].label}” ไม่ได้ — ต้องเริ่มที่รอตรวจ/กันคิวชั่วคราว/ยืนยันแล้วก่อน`);
      }
    } else if (status !== existing.status && !Store.canTransition(existing.status, status)) {
      return fail(`ลำดับสถานะ: เปลี่ยนจาก “${(Store.STATUS[existing.status] || {}).label || existing.status}” เป็น “${Store.STATUS[status].label}” ไม่ได้`);
    }
    const vehicle = data.vehicleId ? getVehicle(data.vehicleId) : null;
    if (data.vehicleId && !vehicle) return fail('ไม่พบรถที่เลือกในระบบ');
    const destination = Store.provinceInfo(data.destinationProvince);
    if (!destination) return fail('กรุณาเลือกจังหวัดปลายทางที่จะนำรถไป (กรุงเทพฯ และปริมณฑลราคาเดียวกัน · ต่างจังหวัดคิดราคาตามจังหวัด)');
    data.destinationProvince = destination.code;
    data.destinationProvinceName = destination.name;
    data.destinationZone = destination.zone;
    data.destinationZoneLabel = destination.zoneLabel;
    data.provinceMultiplier = Store.provinceMultiplierFor(currentProvincePricing(), destination.code);
    if (['pending', 'confirmed', 'picked_up', 'returned', 'closed'].includes(status) && !vehicle) {
      return fail('กรุณาเลือกรถในร้านก่อนบันทึกในสถานะนี้');
    }
    if (vehicle && ['pending', 'confirmed', 'picked_up'].includes(status) && vehicle.status !== 'ready') {
      return fail(`รถ ${vehicle.name} อยู่ระหว่างซ่อม/ปิดรับ — เลือกสถานะปิดรับหรือเปลี่ยนรถก่อน`);
    }

    // Deposit status is never editable around the return workflow: a returned deposit cannot be
    // reverted or repeated, and marking returned (or dropping held) must use the Deposit button.
    const rawDepositStatus = data.depositStatus;
    if (existing) {
      if (existing.depositStatus === 'returned') {
        if (rawDepositStatus !== 'returned') return fail('เงินประกันรายการนี้คืนแล้ว — เปลี่ยนสถานะเงินประกันย้อนหลังไม่ได้ (กันการคืนซ้ำและรักษาประวัติ)');
        if (Number(data.depositAmount) !== Number(existing.depositAmount)) return fail('เงินประกันรายการนี้คืนแล้ว — แก้จำนวนเงินประกันย้อนหลังไม่ได้');
        data.depositStatus = 'returned';
      } else if (rawDepositStatus === 'returned') {
        return fail('คืนเงินประกันผ่านฟอร์มไม่ได้ — ใช้ปุ่ม “คืนเงินประกัน” ในรายละเอียดการจองเพื่อบันทึกประวัติและกันคืนซ้ำ');
      } else if (existing.depositStatus === 'held') {
        if (rawDepositStatus !== 'held' || !(Number(data.depositAmount) > 0)) {
          return fail('มีเงินประกันที่ถืออยู่ — ต้องคืนผ่านปุ่ม “คืนเงินประกัน” ในรายละเอียดก่อน จึงจะเปลี่ยนสถานะหรือลดเงินประกันได้');
        }
        data.depositStatus = 'held';
      } else if (data.depositAmount <= 0) {
        data.depositStatus = 'none';
      } else {
        data.depositStatus = rawDepositStatus === 'held' ? 'held' : 'none';
      }
    } else {
      if (rawDepositStatus === 'returned' && Number(data.depositAmount) > 0) {
        return fail('สร้างรายการพร้อมสถานะคืนเงินประกันไม่ได้ — บันทึกเป็นถือเงินประกันก่อน แล้วใช้ปุ่มคืนเงินประกันเพื่อเก็บประวัติ');
      }
      if (data.depositAmount <= 0) data.depositStatus = 'none';
      else data.depositStatus = rawDepositStatus === 'held' ? 'held' : 'none';
    }

    // Price is never assumed for confirmed or later states (monthly with no rate must enter agreed price).
    if (['confirmed', 'picked_up', 'returned', 'closed'].includes(status) && !(Number(data.rate) > 0)) {
      return fail(rateRequiredMessage(data.type, vehicle));
    }

    const candidate = {
      id: existing ? existing.id : '__new_manual__',
      status,
      vehicleId: data.vehicleId,
      pickup: data.pickup,
      pickupTime: data.pickupTime,
      return: data.return,
      returnTime: data.returnTime,
      type: data.type,
      destinationProvince: data.destinationProvince,
      rate: data.rate,
      billingUnits: data.billingUnits,
      deliveryFee: data.deliveryFee,
      discount: data.discount,
      bufferMinutes: existing ? existing.bufferMinutes : undefined,
    };
    const scheduleChanged = !existing || existing.pickup !== data.pickup || existing.return !== data.return || existing.pickupTime !== data.pickupTime || existing.returnTime !== data.returnTime || existing.vehicleId !== data.vehicleId;
    const needsTimes = !existing || scheduleChanged || status !== existing.status || !['confirmed', 'picked_up', 'returned', 'closed'].includes(existing.status);
    const checkPast = !existing || (scheduleChanged && !['picked_up', 'returned', 'closed', 'cancelled'].includes(existing.status));
    const checkEndNotPast = ['pending', 'confirmed'].includes(status) && (!existing || scheduleChanged || existing.status !== status);
    const timeErr = Store.validateBookingTimes(candidate, { requireTimes: needsTimes, checkPast, checkEndNotPast });
    if (timeErr) return fail(timeErr);
    if (status === 'picked_up' && (!existing || existing.status !== 'picked_up')) {
      const endMs = Store.bookingEndMs(candidate);
      if (Number.isFinite(endMs) && endMs <= Date.now()) return fail('เลยกำหนดเวลาคืนรถแล้ว — เลื่อนช่วงเวลาเช่าก่อนบันทึกรับรถ');
    }
    if (status === 'picked_up' && Store.unreturnedForVehicle(db, data.vehicleId, existing ? existing.id : '').length) {
      return fail(`ส่งมอบซ้ำไม่ได้: รถ ${vehicle ? vehicle.name : ''} ยังไม่คืนจาก ${Store.unreturnedForVehicle(db, data.vehicleId, existing ? existing.id : '').map((o) => o.ref).join(', ')}`);
    }
    const needsConflictCheck = Store.BLOCKING.includes(status) && (!existing || scheduleChanged || status !== existing.status);
    if (needsConflictCheck) {
      const conflicts = Store.conflictsFor(db, candidate, existing ? existing.id : '');
      if (conflicts.length) {
        const free = Store.freeVehiclesFor(db, candidate, existing ? existing.id : '');
        return fail(`บันทึกไม่ได้: วันที่เลือกทับกับคิวยืนยัน/กันคิว/ช่วงปิดซ่อม — ${conflicts.map((o) => conflictSummaryText(o)).join(', ')}${free.length ? ' · รถที่ว่างช่วงนี้: ' + free.map((v) => v.name).join(', ') : ' · ไม่มีรถว่างในช่วงนี้'}`);
      }
    }
    const now = Store.nowIso();
    const holdMs = Math.max(1, Number(db.settings.holdMinutes) || 30) * 60000;
    if (existing) {
      const beforeStatus = (Store.STATUS[existing.status] || {}).label || existing.status;
      const existingPaid = Store.calcTotals(existing).paid;
      if (data.paidAmount + 0.009 < existingPaid) {
        return fail(`ลดยอดชำระเดิมไม่ได้ (ชำระแล้ว ${money(existingPaid)} บาท) — บันทึกยอดชำระผ่านช่องการเงิน`);
      }
      const newPayment = Store.round2(Math.max(0, data.paidAmount - existingPaid));
      const total = Store.calcTotals(candidate).total;
      if (newPayment > total - existingPaid + 0.009) return fail('ยอดชำระเกินยอดรวมค่าเช่า');
      const balanceAfter = Store.round2(Math.max(0, total - existingPaid - newPayment));
      if (status === 'closed') {
        if (balanceAfter > 0) return fail(`ปิดงานไม่ได้: ยังมียอดค่าเช่าค้าง ${money(balanceAfter)} บาท — บันทึกรับชำระเพิ่มก่อนปิดงาน`);
        if (data.depositStatus === 'held' && Number(data.depositAmount) > 0) return fail(`ปิดงานไม่ได้: ยังไม่ได้คืนเงินประกัน ${money(data.depositAmount)} บาท — กดคืนเงินประกันก่อนปิดงาน`);
      }
      const backup = JSON.parse(JSON.stringify(db));
      const update = Object.assign({}, data, { updatedAt: now });
      delete update.hasPreferredField;
      delete update.paidAmount;
      if (!data.hasPreferredField) update.preferredModel = existing.preferredModel || '';
      // A new or changed-to hold gets a fresh expiry; leaving pending clears it.
      if (status === 'pending') {
        if (existing.status !== 'pending' || !Store.isHoldActive(existing, Date.now())) {
          update.holdExpiresAt = new Date(Date.now() + holdMs).toISOString();
        }
      } else {
        update.holdExpiresAt = '';
      }
      if (status === 'cancelled' && !update.cancelReason && !existing.cancelReason) update.cancelReason = 'ยกเลิกผ่านฟอร์มแก้ไขการจอง';
      const docsChanged = scheduleChanged || String(existing.destinationProvince || '') !== String(data.destinationProvince || '') || Number(data.rate) !== Number(existing.rate) || Number(data.billingUnits) !== Number(existing.billingUnits) || Number(data.deliveryFee) !== Number(existing.deliveryFee) || Number(data.discount) !== Number(existing.discount);
      Object.assign(existing, update);
      existing.customer = Store.sanitizeCustomer(update.customer);
      existing.payments = Array.isArray(existing.payments) ? existing.payments : [];
      if (newPayment > 0) {
        existing.payments.push({ id: 'pay-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5), at: now, amount: newPayment, method: data.paymentMethod || '', note: data.paymentNote || '', kind: 'rent' });
        existing.paidAmount = Store.calcTotals(existing).paid;
        existing.history = existing.history || [];
        existing.history.push({ at: now, type: 'payment', label: `รับชำระเพิ่ม ${money(newPayment)} บาท (ระหว่างแก้ไขการจอง)` });
      }
      existing.updatedAt = now;
      if (status === 'picked_up' && !existing.actualPickupAt) existing.actualPickupAt = now;
      if (status === 'returned' && !existing.actualReturnAt) {
        const late = Store.lateReturnInfo(Object.assign({}, existing, { status: 'picked_up' }), Date.now());
        existing.actualReturnAt = now;
        existing.lateReturnMinutes = late ? late.minutes : 0;
      }
      existing.history = existing.history || [];
      existing.history.push({ at: now, type: 'edit', label: `แก้ไขการจอง (${beforeStatus} → ${Store.STATUS[status].label})` });
      if (docsChanged && ((existing.docs && existing.docs.versions && existing.docs.versions.invoice && existing.docs.versions.invoice.length) || (existing.docs && existing.docs.versions && existing.docs.versions.contract && existing.docs.versions.contract.length))) {
        existing.history.push({ at: now, type: 'document', label: 'แก้ไขหลังออกเอกสาร — ฉบับเดิมยังเก็บไว้ ต้องออกฉบับใหม่พร้อมเหตุผล' });
      }
      Store.logActivity(db, { at: now, type: 'edit', bookingId: existing.id, label: `แก้ไขการจอง ${existing.ref}` });
      if (!Store.save(db)) {
        state.db = backup;
        renderAll();
        return fail('บันทึกไม่สำเร็จ: พื้นที่จัดเก็บในเบราว์เซอร์เต็มหรือถูกปิด — ข้อมูลเดิมยังอยู่');
      }
      writeDraft(manualDraftKey(), null);
      renderAll();
      closeDialog(el.manualDialog);
      state.editBookingId = '';
      toast('บันทึกการแก้ไขแล้ว · ' + existing.ref);
      if (state.reopenDetailAfterEdit) {
        state.reopenDetailAfterEdit = false;
        openBooking(existing.id);
      }
      return;
    }
    const total = Store.calcTotals(candidate).total;
    if (data.paidAmount > total + 0.009) return fail('ยอดชำระเกินยอดรวมค่าเช่า');
    const backup = JSON.parse(JSON.stringify(db));
    const numbers = Store.nextNumbers(db);
    const paidNow = Store.round2(Math.max(0, data.paidAmount));
    const holdExpiresAt = status === 'pending' ? new Date(Date.now() + holdMs).toISOString() : '';
    const payments = paidNow > 0 ? [{ id: 'pay-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5), at: now, amount: paidNow, method: data.paymentMethod || '', note: data.paymentNote || '', kind: 'rent' }] : [];
    const booking = Object.assign({}, data, numbers, {
      id: 'b-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
      preferredModel: data.preferredModel || (vehicle ? vehicle.name : ''),
      paidAmount: paidNow,
      payments,
      holdExpiresAt,
      depositRefunds: [],
      demo: false,
      createdAt: now,
      updatedAt: now,
      docs: { invoiceIssuedAt: '', contractIssuedAt: '', versions: { invoice: [], contract: [] } },
      cancelReason: '',
      message: '',
      history: [{ at: now, type: 'created', label: `บันทึกการจองด้วยมือ (${Store.SOURCES[data.source] || data.source}) · จังหวัดปลายทาง ${destination.name}${status === 'pending' ? ' · กันคิวชั่วคราว' : ''}` }].concat(paidNow > 0 ? [{ at: now, type: 'payment', label: `รับชำระครั้งแรก ${money(paidNow)} บาท (${Store.SOURCES[data.source] || data.source})` }] : []),
    });
    delete booking.hasPreferredField;
    booking.customer = Store.sanitizeCustomer(booking.customer);
    db.bookings.push(booking);
    Store.logActivity(db, { at: now, type: 'created', bookingId: booking.id, label: `เพิ่มการจองด้วยมือ ${booking.ref} · ${booking.customer.name}` });
    if (!Store.save(db)) {
      state.db = backup;
      renderAll();
      return fail('บันทึกไม่สำเร็จ: พื้นที่จัดเก็บในเบราว์เซอร์เต็มหรือถูกปิด — ไม่ได้สร้างเลขจอง');
    }
    writeDraft(manualDraftKey(), null);
    renderAll();
    closeDialog(el.manualDialog);
    state.editBookingId = '';
    toast('เพิ่มการจองแล้ว · ' + booking.ref);
  }

  // ---------- VEHICLE FORM ----------
  function openVehicleDialog(vehicleId) {
    const editing = vehicleId ? getVehicle(vehicleId) : null;
    if (editing && state.db.vehicles.length >= VEHICLE_LIMIT && false) return;
    state.editVehicleId = editing ? editing.id : '';
    const v = editing || { name: '', short: '', color: '', plate: '', dailyRate: 0, monthlyRate: 0, status: 'ready', sourceNote: '' };
    el.vehicleTitle.textContent = editing ? `แก้ไขรถ · ${editing.name}` : 'เพิ่มรถในร้าน';
    el.vehicleBody.innerHTML = `
      ${editing && editing.demo ? '<div class="admin-alert admin-alert--info"><span>นี่คือรถตัวอย่างสำหรับเดโม — เมื่อกดบันทึก รถคันนี้จะเป็นข้อมูลจริงของร้าน (ไม่ถูกติดป้ายตัวอย่างอีก)</span></div>' : ''}
      <form id="vehicle-form" class="admin-form" novalidate>
        <div class="admin-form-grid">
          <label class="admin-field admin-field--full"><span>ชื่อรุ่น / ชื่อรถ <b>*</b></span><input name="name" type="text" maxlength="80" value="${esc(v.name || '')}" placeholder="เช่น Toyota Yaris Ativ Premium"></label>
          <label class="admin-field"><span>ชื่อย่อ (ใช้ในปฏิทิน)</span><input name="short" type="text" maxlength="24" value="${esc(v.short || '')}" placeholder="เช่น Yaris Ativ"></label>
          <label class="admin-field"><span>สี</span><input name="color" type="text" maxlength="30" value="${esc(v.color || '')}" placeholder="เช่น สีขาว"></label>
          <label class="admin-field"><span>ทะเบียนรถ</span><input name="plate" type="text" maxlength="24" value="${esc(v.plate || '')}" placeholder="เช่น 1กข 1234 กรุงเทพฯ"></label>
          <label class="admin-field"><span>สถานะรถ</span>
            <select name="status">${Object.keys(VEHICLE_STATUS_LABEL).map((k) => `<option value="${k}"${(v.status || 'ready') === k ? ' selected' : ''}>${VEHICLE_STATUS_LABEL[k]}</option>`).join('')}</select>
          </label>
          <label class="admin-field"><span>ค่าเช่ารายวัน (บาท)</span><input name="dailyRate" type="number" min="0" step="0.01" inputmode="decimal" value="${Number(v.dailyRate) || 0}"></label>
          <label class="admin-field"><span>ค่าเช่ารายเดือน (บาท · เว้น 0 = สอบถาม)</span><input name="monthlyRate" type="number" min="0" step="0.01" inputmode="decimal" value="${Number(v.monthlyRate) || 0}"></label>
          <label class="admin-field admin-field--full"><span>ที่มาของข้อมูล / โน้ต (ไม่บังคับ)</span><input name="sourceNote" type="text" maxlength="160" value="${esc(v.sourceNote || '')}" placeholder="เช่น ข้อมูลจากโพสต์ร้าน / ราคาที่ยืนยันแล้ว"></label>
        </div>
        <div class="admin-alert admin-alert--danger" id="vehicle-error" hidden></div>
        <div class="admin-form-actions">
          <button class="btn btn-outline-navy" type="button" data-close-dialog>ยกเลิก</button>
          <button class="btn btn-gold" type="submit">${editing ? 'บันทึกการแก้ไข' : 'เพิ่มรถในร้าน'}</button>
        </div>
      </form>`;
    openDialog(el.vehicleDialog);
  }

  function submitVehicleForm(form) {
    const get = (n) => (form.elements[n] ? form.elements[n].value : '');
    const err = $('#vehicle-error', form);
    const fail = (msg) => { if (err) { err.textContent = msg; err.hidden = false; } };
    const name = get('name').trim();
    const dailyRate = Math.max(0, Number(get('dailyRate')) || 0);
    const monthlyRate = Math.max(0, Number(get('monthlyRate')) || 0);
    if (!name) return fail('กรุณากรอกชื่อรุ่นหรือชื่อรถ');
    const editing = state.editVehicleId ? getVehicle(state.editVehicleId) : null;
    if (!editing && state.db.vehicles.length >= VEHICLE_LIMIT) return fail(`รองรับสูงสุด ${VEHICLE_LIMIT} คัน — ลบรถที่ไม่ใช้ก่อนเพิ่มคันใหม่`);
    const data = {
      name,
      short: get('short').trim() || name.split(/\s+/).slice(-2).join(' '),
      color: get('color').trim(),
      plate: get('plate').trim(),
      status: get('status') || 'ready',
      dailyRate,
      monthlyRate,
      sourceNote: get('sourceNote').trim(),
    };
    if (editing) {
      Object.assign(editing, data, { demo: false });
      Store.logActivity(state.db, { type: 'vehicle', label: `แก้ไขรถในร้าน: ${editing.name}` });
      closeDialog(el.vehicleDialog);
      state.editVehicleId = '';
      saveDb('บันทึกข้อมูลรถแล้ว');
    } else {
      const v = Object.assign({ id: 'v-' + Date.now().toString(36), demo: false }, data);
      state.db.vehicles.push(v);
      Store.logActivity(state.db, { type: 'vehicle', label: `เพิ่มรถในร้าน: ${v.name}` });
      closeDialog(el.vehicleDialog);
      saveDb('เพิ่มรถในร้านแล้ว');
    }
  }

  async function deleteVehicle(vehicleId) {
    const v = getVehicle(vehicleId);
    if (!v) return;
    if (state.db.vehicles.length <= 1) { toast('ต้องมีรถในร้านอย่างน้อย 1 คัน'); return; }
    const linked = (state.db.bookings || []).some((b) => b.vehicleId === vehicleId);
    if (linked) { toast('ลบไม่ได้: มีประวัติการจองผูกกับรถคันนี้ — ใช้สถานะ “ปิดรับชั่วคราว” แทน'); return; }
    const ok = await askConfirm({ title: `ลบ ${v.name}?`, message: 'รถคันนี้จะถูกลบออกจากรายการรถในร้าน (ไม่มีประวัติการจองผูกอยู่)', okLabel: 'ลบรถคันนี้', danger: true });
    if (!ok) return;
    state.db.vehicles = state.db.vehicles.filter((x) => x.id !== vehicleId);
    Store.logActivity(state.db, { type: 'vehicle', label: `ลบรถในร้าน: ${v.name}` });
    saveDb('ลบรถแล้ว');
  }

  // ---------- REPORTS & ANALYTICS ----------
  function renderReports() {
    const node = $('#reports-view');
    if (!node) return;
    const monthInput = $('#report-month');
    const ym = state.reportMonth;
    const bookings = activeBookings();
    const vehicles = activeVehicles();
    if (monthInput) {
      const months = new Set([Store.todayIso().slice(0, 7), ym]);
      bookings.forEach((b) => {
        const m = String(b.pickup || '').slice(0, 7);
        if (/^\d{4}-\d{2}$/.test(m)) months.add(m);
      });
      monthInput.innerHTML = Array.from(months).sort().reverse().map((m) => `<option value="${esc(m)}">${esc(thaiMonth(m))}</option>`).join('');
      monthInput.value = ym;
    }
    const { first, days, nextFirst } = monthDays(ym);
    const inMonth = bookings.filter((b) => b.status !== 'cancelled' && Store.isIso(b.pickup) && b.pickup >= first && b.pickup < nextFirst);
    const allActive = bookings.filter((b) => b.status !== 'cancelled');
    let totalBilled = 0, totalPaid = 0, totalOutstanding = 0;
    inMonth.forEach((b) => { const t = Store.calcTotals(b); totalBilled += t.total; totalPaid += t.paid; totalOutstanding += t.balance; });
    const heldDeposit = allActive.filter((b) => b.depositStatus === 'held').reduce((sum, b) => sum + Store.calcTotals(b).deposit, 0);
    const returnedDeposit = allActive.filter((b) => b.depositStatus === 'returned').reduce((sum, b) => sum + Store.calcTotals(b).depositReturned, 0);
    const closedCount = bookings.filter((b) => b.status === 'closed').length;
    const readyVehicles = vehicles.filter((v) => v.status === 'ready');
    let occupiedTotal = 0;
    const perVehicle = vehicles.map((v) => {
      const list = inMonth.filter((b) => b.vehicleId === v.id);
      const dateSet = new Set();
      allActive.forEach((b) => {
        if (b.vehicleId !== v.id || !['confirmed', 'picked_up', 'returned', 'closed', 'pending'].includes(b.status)) return;
        if (!Store.isIso(b.pickup)) return;
        const start = b.pickup > first ? b.pickup : first;
        const end = Store.normEnd(b) < nextFirst ? Store.normEnd(b) : nextFirst;
        if (start >= end) return;
        let cur = start;
        while (cur < end) { dateSet.add(cur); cur = Store.addDays(cur, 1); }
      });
      const occupied = dateSet.size;
      const rev = list.reduce((s, b) => s + Store.calcTotals(b).total, 0);
      const paid = list.reduce((s, b) => s + Store.calcTotals(b).paid, 0);
      if (v.status === 'ready') occupiedTotal += occupied;
      return { v, count: list.length, occupied, rate: Math.round(occupied / days * 100), rev, paid };
    }).sort((a, b) => b.rev - a.rev || b.rate - a.rate);
    const avgOccupancy = readyVehicles.length ? Math.round(occupiedTotal / (readyVehicles.length * days) * 100) : 0;
    const confirmedAll = bookings.filter((b) => ['confirmed', 'picked_up', 'returned', 'closed'].includes(b.status)).length;
    const convPct = bookings.length ? Math.round((confirmedAll / bookings.length) * 100) : 0;

    // 6-Month Revenue & Bookings Trend SVG Chart
    const [curY, curM] = ym.split('-').map(Number);
    const trendMonths = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(curY, curM - 1 - i, 1));
      const mKey = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      const mList = allActive.filter((b) => String(b.pickup || '').slice(0, 7) === mKey);
      const rev = mList.reduce((s, b) => s + Store.calcTotals(b).total, 0);
      const paid = mList.reduce((s, b) => s + Store.calcTotals(b).paid, 0);
      const shortLabel = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', month: 'short' }).format(d);
      trendMonths.push({ mKey, label: shortLabel, count: mList.length, rev, paid, isCurrent: mKey === ym });
    }
    const maxTrendRev = Math.max(1000, ...trendMonths.map((m) => m.rev));
    const chartW = 540, chartH = 210, padL = 16, padR = 16, padT = 26, padB = 34;
    const innerW = chartW - padL - padR;
    const innerH = chartH - padT - padB;
    const stepW = innerW / trendMonths.length;
    const barW = Math.min(44, stepW * 0.46);
    const trendSvg = `<svg class="studio-svg-chart" viewBox="0 0 ${chartW} ${chartH}" role="img" aria-label="กราฟแนวโน้มรายได้ 6 เดือน">
      ${[0, 0.5, 1].map((f) => {
        const y = Math.round(padT + innerH * (1 - f));
        return `<line x1="${padL}" y1="${y}" x2="${chartW - padR}" y2="${y}" stroke="currentColor" stroke-opacity="0.1" stroke-dasharray="3 4"/>`;
      }).join('')}
      ${trendMonths.map((m, idx) => {
        const cx = padL + stepW * idx + stepW / 2;
        const hRev = m.rev > 0 ? Math.max(8, Math.round((m.rev / maxTrendRev) * innerH)) : 4;
        const hPaid = m.paid > 0 ? Math.max(4, Math.round((m.paid / maxTrendRev) * innerH)) : 0;
        const yRev = padT + innerH - hRev;
        const yPaid = padT + innerH - hPaid;
        const fillRev = m.isCurrent ? 'var(--st-gold-soft)' : 'var(--st-sky-soft)';
        const fillPaid = m.isCurrent ? 'var(--st-gold)' : 'var(--st-sky)';
        const revShort = m.rev >= 1000 ? (m.rev / 1000).toFixed(m.rev % 1000 === 0 ? 0 : 1) + 'k' : String(m.rev);
        return `<g>
          <rect x="${(cx - barW / 2).toFixed(1)}" y="${yRev}" width="${barW.toFixed(1)}" height="${hRev}" rx="7" fill="${fillRev}" stroke="${fillPaid}" stroke-opacity="0.35"/>
          ${hPaid > 0 ? `<rect x="${(cx - barW / 2).toFixed(1)}" y="${yPaid}" width="${barW.toFixed(1)}" height="${hPaid}" rx="7" fill="${fillPaid}"/>` : ''}
          <text x="${cx.toFixed(1)}" y="${Math.max(14, yRev - 7)}" text-anchor="middle" font-size="11" font-weight="700" fill="var(--st-ink)">${m.rev > 0 ? '฿' + revShort : '—'}</text>
          <text x="${cx.toFixed(1)}" y="${chartH - 12}" text-anchor="middle" font-size="11.5" font-weight="${m.isCurrent ? '700' : '500'}" fill="${m.isCurrent ? 'var(--st-gold)' : 'var(--st-ink-muted)'}">${esc(m.label)} (${m.count})</text>
        </g>`;
      }).join('')}
    </svg>`;

    // Channel Donut SVG
    const sourcePalette = { website: '#efcb90', line: '#1fd66b', phone: '#60a5fa', walkin: '#a78bfa', facebook: '#38bdf8', other: '#94a3b8' };
    const sourceCounts = {};
    allActive.forEach((b) => { const k = b.source || 'other'; sourceCounts[k] = (sourceCounts[k] || 0) + 1; });
    const sourceEntries = Object.entries(sourceCounts).sort((a, b) => b[1] - a[1]);
    const totalSources = sourceEntries.reduce((s, [, c]) => s + c, 0);
    const r = 52, circ = 2 * Math.PI * r;
    let offset = 0;
    const donutSlices = sourceEntries.map(([k, count]) => {
      const len = totalSources ? (count / totalSources) * circ : 0;
      const slice = `<circle cx="75" cy="75" r="${r}" fill="none" stroke="${sourcePalette[k] || '#94a3b8'}" stroke-width="18" stroke-dasharray="${len.toFixed(2)} ${(circ - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 75 75)"/>`;
      offset += len;
      return slice;
    }).join('');
    const donutSvg = `<svg viewBox="0 0 150 150" width="150" height="150" role="img" aria-label="สัดส่วนช่องทางการจอง">
      <circle cx="75" cy="75" r="${r}" fill="none" stroke="var(--st-bg-subtle)" stroke-width="18"/>
      ${donutSlices}
      <text x="75" y="71" text-anchor="middle" font-size="22" font-weight="800" fill="var(--st-ink)">${totalSources}</text>
      <text x="75" y="89" text-anchor="middle" font-size="11" fill="var(--st-ink-muted)">การจองรวม</text>
    </svg>`;

    // Destination & Mix breakdown
    const provMap = new Map();
    allActive.forEach((b) => {
      const p = b.destinationProvinceName || 'กรุงเทพมหานคร';
      provMap.set(p, (provMap.get(p) || 0) + 1);
    });
    const topProvinces = Array.from(provMap.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const maxProv = Math.max(1, ...topProvinces.map(([, c]) => c));
    const dailyCount = allActive.filter((b) => b.type !== 'monthly').length;
    const monthlyCount = allActive.filter((b) => b.type === 'monthly').length;
    const custDir = buildCustomerDirectory();
    const repeatCust = custDir.filter((c) => c.bookingCount >= 2).length;
    const paidPct = totalBilled > 0 ? Math.min(100, Math.round((totalPaid / totalBilled) * 100)) : 0;

    node.innerHTML = `
      <div class="studio-kpi-grid">
        <div class="studio-kpi studio-kpi--emerald">
          <div class="studio-kpi-top"><span class="studio-kpi-label">รับชำระแล้ว (${esc(thaiMonth(ym))})</span></div>
          <div class="studio-kpi-val">฿${money(totalPaid)}</div>
          <div class="studio-kpi-bar"><i style="width:${paidPct}%"></i></div>
          <span class="studio-kpi-sub">จากยอดบิล ฿${money(totalBilled)} · ค้างรับ ฿${money(totalOutstanding)}</span>
        </div>
        <div class="studio-kpi">
          <div class="studio-kpi-top"><span class="studio-kpi-label">อัตราการใช้รถเฉลี่ย</span></div>
          <div class="studio-kpi-val">${avgOccupancy}%</div>
          <div class="studio-kpi-bar"><i style="width:${Math.min(100, avgOccupancy)}%"></i></div>
          <span class="studio-kpi-sub">${readyVehicles.length} คันพร้อมเช่า × ${days} วัน (${inMonth.length} คิวในเดือนนี้)</span>
        </div>
        <div class="studio-kpi studio-kpi--sky">
          <div class="studio-kpi-top"><span class="studio-kpi-label">อัตราปิดการจอง</span></div>
          <div class="studio-kpi-val">${convPct}%</div>
          <span class="studio-kpi-sub">ยืนยัน/เช่า/ปิดงาน ${confirmedAll} จาก ${bookings.length} คำขอ · ปิดงาน ${closedCount}</span>
        </div>
        <div class="studio-kpi studio-kpi--amber">
          <div class="studio-kpi-top"><span class="studio-kpi-label">เงินประกันที่ถืออยู่</span></div>
          <div class="studio-kpi-val">฿${money(heldDeposit)}</div>
          <span class="studio-kpi-sub">คืนเงินประกันแล้วสะสม ฿${money(returnedDeposit)}</span>
        </div>
      </div>

      <p class="admin-report-reconcile" data-report-reconcile style="margin:14px 0 18px">ชำระแล้วรวม ${money(totalPaid)} บาท · เงินประกันถืออยู่ ${money(heldDeposit)} บาท · คืนประกันแล้ว ${money(returnedDeposit)} บาท · ปิดงานแล้ว ${closedCount} รายการ</p>

      <div class="studio-charts-grid" style="margin-bottom:18px">
        <section class="studio-surface">
          <div class="studio-surface-head">
            <div><h3>แนวโน้มรายได้และจำนวนจอง (6 เดือน)</h3><p class="studio-surface-sub">แท่งทึบ = ยอดรับชำระจริง · กรอบจาง = ยอดรวมตามใบจอง · (ตัวเลข) = จำนวนคิว</p></div>
          </div>
          ${trendSvg}
        </section>
        <section class="studio-surface">
          <div class="studio-surface-head">
            <div><h3>สัดส่วนช่องทางลูกค้า</h3><p class="studio-surface-sub">คำนวณจากรายการจองที่ไม่ยกเลิกทั้งหมด</p></div>
          </div>
          <div class="studio-donut-wrap">
            ${donutSvg}
            <div class="studio-donut-legend">
              ${sourceEntries.map(([k, count]) => {
                const pct = totalSources ? Math.round((count / totalSources) * 100) : 0;
                return `<div class="studio-donut-row"><span><i style="background:${sourcePalette[k] || '#94a3b8'}"></i>${esc(Store.SOURCES[k] || k)}</span><strong>${count} (${pct}%)</strong></div>`;
              }).join('') || '<p class="admin-empty admin-empty--sm">ยังไม่มีข้อมูลช่องทาง</p>'}
            </div>
          </div>
        </section>
      </div>

      <div class="studio-analytics-bottom">
        <section class="studio-surface">
          <div class="studio-surface-head">
            <div><h3>อันดับรถทำเงิน &amp; อัตราการใช้รถ (${esc(thaiMonth(ym))})</h3><p class="studio-surface-sub">เรียงจากยอดค่าเช่าสูงสุดในเดือนที่เลือก</p></div>
          </div>
          <div class="studio-insight-list">
            ${perVehicle.map((row) => `
              <div class="studio-insight-row">
                <img src="${esc(vehicleImage(row.v))}" alt="" loading="lazy">
                <div class="studio-insight-mid">
                  <strong>${esc(row.v.short || row.v.name)} <small style="font-weight:500;color:var(--st-ink-muted)">· ${row.occupied}/${days} วัน (${row.rate}%)</small></strong>
                  <div class="studio-insight-bar"><i style="width:${Math.max(row.rate > 0 ? 8 : 0, Math.min(100, row.rate))}%"></i></div>
                </div>
                <div class="studio-insight-val">฿${money(row.rev)}<small>${row.count} จอง · รับแล้ว ฿${money(row.paid)}</small></div>
              </div>`).join('') || '<p class="admin-empty admin-empty--sm">ยังไม่มีรถในร้าน</p>'}
          </div>
        </section>

        <section class="studio-surface">
          <div class="studio-surface-head">
            <div><h3>จังหวัดปลายทาง &amp; พฤติกรรมลูกค้า</h3><p class="studio-surface-sub">ข้อมูลประกอบการวางแผนราคาและโปรโมชัน</p></div>
          </div>
          <div class="studio-cust-stats" style="margin-bottom:16px;padding:12px;border-radius:12px;background:var(--st-bg-subtle)">
            <div><span>เช่ารายวัน / รายเดือน</span><strong>${dailyCount} / ${monthlyCount}</strong></div>
            <div><span>ฐานลูกค้าทั้งหมด</span><strong>${custDir.length} ราย</strong></div>
            <div><span>ลูกค้าประจำ (2+)</span><strong>${repeatCust} ราย</strong></div>
          </div>
          <div class="studio-insight-list">
            ${topProvinces.map(([prov, count]) => `
              <div class="rep-bar-row">
                <span class="rep-bar-label">${esc(prov)}</span>
                <div class="rep-bar"><i class="rep-bar-fill rep-bar-fill--confirmed" style="width:${Math.round((count / maxProv) * 100)}%"></i></div>
                <b>${count}</b>
              </div>`).join('') || '<p class="admin-empty admin-empty--sm">ยังไม่มีข้อมูลจังหวัด</p>'}
          </div>
        </section>
      </div>`;
  }

  function csvCell(value, isHeader) {
    let text = String(value == null ? '' : value).replace(/\r?\n/g, ' ').replace(/\r/g, ' ');
    if (!isHeader && /^[=+\-@\t]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  }

  function buildArchiveWorkbookSheets(db) {
    const bookings = (db.bookings || []).slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const adminBookingUrl = (booking) => {
      const ref = booking.serverRef || booking.ref;
      if (!ref) return '';
      const url = new URL('admin.html', window.location.href);
      url.searchParams.set('ref', ref);
      return url.href;
    };
    const linkOrText = (text, url) => (url && /^https?:\/\//i.test(String(url)) ? { text, url } : text);
    const bookingRows = bookings.map((b) => {
      const t = Store.calcTotals(b);
      const cust = b.customer || {};
      const wf = bookingWorkflowInfo(b);
      const identityDocs = Array.isArray(b.identityDocuments) ? b.identityDocuments : [];
      const slips = Array.isArray(b.slips) ? b.slips : [];
      const docs = Array.isArray(b.documents) ? b.documents : [];
      const identityImages = identityDocs.filter((doc) => doc.hasImage || doc.previewUrl).length;
      const slipImages = slips.filter((slip) => slip.hasImage || slip.previewUrl).length;
      const bookingUrl = adminBookingUrl(b);
      const cid = `${cust.name || ''}_${String(cust.phone || '').replace(/\D/g, '').slice(-4)}`;
      const bookingFolder = `${String(b.pickup || '').slice(0, 10)}_${String(b.pickupTime || '09:00').replace(':', '-')}_รับรถ_${b.ref || ''}_${vehicleLabel(b.vehicleId) || b.preferredModel || ''}`.replace(/[\\/:*?"<>|]/g, '-').slice(0, 110);
      return {
        b, t, cust, wf, identityDocs, slips, docs, bookingUrl, cid, bookingFolder,
        row: [
          b.ref || '', b.createdAt ? thaiDateTime(b.createdAt) : '', (Store.STATUS[b.status] || {}).label || b.status || '', wf.label,
          cust.name || '', cust.phone || '', cust.email || '', `${vehicleLabel(b.vehicleId) || b.preferredModel || ''}${b.destinationProvinceName ? ' · ปลายทาง ' + b.destinationProvinceName : ''}`,
          b.pickup || '', b.pickupTime || '', b.return || '', b.returnTime || '', TYPE_LABEL[b.type] || b.type, t.units,
          b.destinationProvinceName || '', t.total, b.bookingDepositAmount != null ? Number(b.bookingDepositAmount) || 0 : (Number(b.depositAmount) || 0), t.paid, t.balance, t.deposit, DEPOSIT_LABEL[b.depositStatus] || b.depositStatus || '',
          b.invoiceNo || '', b.contractNo || '', identityDocs.length, slips.length,
          cid, bookingFolder,
          identityImages ? linkOrText('ดูเอกสารยืนยันตัวตนในหลังบ้าน (' + identityImages + ')', bookingUrl) : '—',
          slipImages ? linkOrText('ดูสลิปในหลังบ้าน (' + slipImages + ')', bookingUrl) : '—',
          docs.length ? linkOrText('ดูเอกสารการจองในหลังบ้าน', bookingUrl) : '—',
          b.adminNote || b.customerNote || '', b.demo ? 'ใช่' : '',
        ],
      };
    });
    const customersMap = new Map();
    for (const item of bookingRows) {
      const { b, t, cust, identityDocs, slips } = item;
      const key = (String(cust.phone || '').replace(/\D/g, '') || String(cust.name || '').trim() || 'ไม่ระบุลูกค้า').toLowerCase();
      if (!customersMap.has(key)) customersMap.set(key, { name: cust.name || 'ไม่ระบุชื่อ', phone: cust.phone || '', email: cust.email || '', lineId: cust.lineId || '', total: 0, success: 0, days: 0, rental: 0, paid: 0, balance: 0, latest: '', latestCar: '', refs: [], profileFolder: item.cid, idCount: 0, slipCount: 0 });
      const c = customersMap.get(key);
      c.total += 1;
      if (['confirmed', 'picked_up', 'returned', 'closed'].includes(b.status)) c.success += 1;
      c.days += Math.max(0, Number(t.units) || 0);
      c.rental += Math.max(0, Number(t.total) || 0);
      c.paid += Math.max(0, Number(t.paid) || 0);
      c.balance += Math.max(0, Number(t.balance) || 0);
      c.idCount += identityDocs.length;
      c.slipCount += slips.length;
      const stamp = String(b.pickup || b.createdAt || '');
      if (!c.latest || stamp > c.latest) { c.latest = stamp; c.latestCar = vehicleLabel(b.vehicleId) || b.preferredModel || ''; }
      if (b.ref) c.refs.push(b.ref);
      if (!c.email && cust.email) c.email = cust.email;
      if (!c.lineId && cust.lineId) c.lineId = cust.lineId;
    }
    const customerRows = Array.from(customersMap.values()).sort((a, b) => String(b.latest).localeCompare(String(a.latest)));
    const docRows = [];
    for (const item of bookingRows) {
      const { b, cust } = item;
      for (const d of item.identityDocs) {
        docRows.push(['เอกสารยืนยันตัวตน (' + (d.docType === 'id_card' ? 'บัตรประชาชน' : d.docType === 'driver_license' ? 'ใบขับขี่' : 'เอกสารตัวตน') + ')', b.ref || '', cust.name || '', d.createdAt ? thaiDateTime(d.createdAt) : '', `${d.originalName || ''}${d.source ? ' · ส่งผ่าน ' + (d.source === 'line' ? 'LINE' : 'หน้าเว็บ') : ''}`.trim(), ({ submitted: 'รอตรวจสอบ', verified: 'ตรวจสอบแล้ว', rejected: 'ต้องส่งใหม่' })[d.status] || d.status || '', (d.hasImage || d.previewUrl) ? linkOrText('ดูรูปเอกสารในหลังบ้าน', item.bookingUrl) : '—']);
      }
      for (const s of item.slips) {
        docRows.push(['สลิปโอนเงิน', b.ref || '', cust.name || '', s.createdAt ? thaiDateTime(s.createdAt) : '', `${Number(s.amount) || 0} บาท · ${SLIP_METHOD_LABELS[s.method] || s.method || 'โอนเงิน'}${s.transferDate ? ' · โอนเมื่อ ' + thaiDate(s.transferDate) + (s.transferTime ? ' ' + s.transferTime + ' น.' : '') : ''}`, ({ submitted: 'รอตรวจสอบ', verified: 'ร้านยืนยันแล้ว', rejected: 'ต้องส่งใหม่' })[s.status] || s.status || '', (s.hasImage || s.previewUrl) ? linkOrText('ดูรูปสลิปในหลังบ้าน', item.bookingUrl) : '—']);
      }
      for (const d of item.docs) {
        docRows.push([d.docType === 'contract' ? 'สัญญาเช่ารถ' : 'ใบแจ้งหนี้ / ใบเสร็จ', b.ref || '', cust.name || '', (d.issuedAt || d.createdAt) ? thaiDateTime(d.issuedAt || d.createdAt) : '', `${d.docNo || ''} · ฉบับที่ ${d.version || 1}${d.signatureMethod === 'handwritten_canvas' ? ' · เซ็นลายมือชื่อแล้ว' : ''}`.trim(), d.status || 'ออกแล้ว', linkOrText('ดูเอกสาร A4 ในหลังบ้าน', item.bookingUrl)]);
      }
      // Trailing empty-link row if the booking already has a signed flag or no uploaded files? Keep only actual documents.
    }
    // Always include a "หลักฐานหน้างาน / ลิงก์ที่เกี่ยวข้อง" row for overflowing docs? Handled by rows above.
    const paymentRows = [];
    for (const item of bookingRows) {
      const { b, t, cust } = item;
      const pays = Array.isArray(b.payments) ? b.payments : [];
      if (!pays.length) continue;
      for (const p of pays) {
        const when = p.receivedAt || p.at || p.confirmedAt || p.createdAt || '';
        paymentRows.push([when ? thaiDateTime(when) : '', b.ref || '', cust.name || '', p.kind === 'booking_deposit' || p.kind === 'deposit' ? 'มัดจำจอง' : p.kind === 'rental' || p.kind === 'rent' ? 'ค่าเช่า' : p.kind === 'insurance_deposit' ? 'เงินประกัน' : p.kind === 'insurance_refund' ? 'คืนเงินประกัน' : (p.kind || 'ชำระเงิน'), Math.max(0, Number(p.amount) || 0), METHOD_LABEL[p.method] || p.method || '', p.status || 'confirmed', p.note || '']);
      }
    }
    const totalRental = bookingRows.filter((x) => x.b.status !== 'cancelled').reduce((sum, x) => sum + (Number(x.t.total) || 0), 0);
    const totalPaid = bookingRows.filter((x) => x.b.status !== 'cancelled').reduce((sum, x) => sum + (Number(x.t.paid) || 0), 0);
    const totalBalance = bookingRows.filter((x) => x.b.status !== 'cancelled').reduce((sum, x) => sum + (Number(x.t.balance) || 0), 0);
    const today = Store.todayIso();
    const driveLink = (text) => ({ text, url: 'https://drive.google.com/drive/folders/12RliBynHvMDdw_2vcLTM1zYyz3cONTA4' });
    return [
      {
        name: 'เริ่มต้นที่นี่', colWidths: [34, 78],
        rows: [
          ['หัวข้อ', 'รายละเอียด'],
          ['ไฟล์ Excel รวมทุกอย่าง Safeway Car Rentals', 'สร้างจากข้อมูลหลังบ้านเมื่อ ' + thaiDateTime(new Date().toISOString()) + ' น. (เวลาไทย)'],
          ['สรุปภาพรวม', `ลูกค้า ${customerRows.length} ราย · การจอง ${bookingRows.length} รายการ · ยอดค่าเช่ารวม ${Store.formatAmount(totalRental)} บาท · ชำระแล้ว ${Store.formatAmount(totalPaid)} บาท · คงเหลือ ${Store.formatAmount(totalBalance)} บาท`],
          ['คลังเอกสาร Google Drive', driveLink('เปิดโฟลเดอร์ Safeway Car Rentals')],
          ['โฟลเดอร์ลูกค้าที่ใช้บริการ', { text: 'เปิดโฟลเดอร์ ลูกค้าที่ใช้บริการ', url: 'https://drive.google.com/drive/folders/1XGy5g-m5rMlREyvy-vmwp4nUP4uQgl5P' }],
          ['โฟลเดอร์ประวัติลูกค้า', { text: 'เปิดโฟลเดอร์ ประวัติลูกค้า', url: 'https://drive.google.com/drive/folders/1k9DPaw0XC5tWFF1mApNuc1sLQTQn85D5' }],
          ['โฟลเดอร์ Excel รวมทุกอย่าง', { text: 'เปิดโฟลเดอร์ Excel รวมทุกอย่าง', url: 'https://drive.google.com/drive/folders/1inh6Sxcl53wcNcoDHO_vbqlJAMsOp5F_' }],
          ['โฟลเดอร์คู่มือการใช้งาน', { text: 'เปิดโฟลเดอร์ คู่มือการใช้งาน', url: 'https://drive.google.com/drive/folders/1HZNlMyt3cur48zmet7m5Fbk5lol-DyUT' }],
          ['โครงสร้างโฟลเดอร์ลูกค้า', 'ลูกค้าที่ใช้บริการ/{ชื่อลูกค้า}_{เบอร์4ตัวท้าย}/{วันที่ YYYY-MM-DD}_{เวลา HH-MM}_รับรถ_{เลขอ้างอิง}_{รุ่นรถ}/'],
          ['โฟลเดอร์ย่อยในการจอง', '02_บัตรประชาชน-ใบขับขี่ · 03_สลิปโอนเงิน · 04_เอกสารการจอง (สัญญา/ใบแจ้งหนี้)'],
          ['ประวัติลูกค้า', 'ประวัติลูกค้า/{ชื่อลูกค้า}_{เบอร์4ตัวท้าย}/ประวัติลูกค้า_{ชื่อลูกค้า}.xlsx'],
          ['วิธีอัปเดตไฟล์นี้', 'หลังบ้าน Safeway > รายงาน > “ส่งออก Excel รวมทุกอย่าง (.xlsx)” แล้วอัปโหลดทับ/เพิ่มในโฟลเดอร์ Excel รวมทุกอย่าง'],
          ['ความเป็นส่วนตัว', 'เอกสารบัตรประชาชนและสลิปเป็นข้อมูลส่วนบุคคล — ตั้งสิทธิ์โฟลเดอร์เป็นส่วนตัว ไม่แชร์ลิงก์สาธารณะ'],
        ],
      },
      {
        name: 'ลูกค้า', colWidths: [26, 15, 26, 22, 14, 14, 12, 14, 14, 14, 18, 26, 32, 18],
        moneyCols: [7, 8, 9],
        rows: [
          ['ชื่อลูกค้า', 'เบอร์โทร', 'อีเมล', 'LINE ID', 'จำนวนการจองทั้งหมด', 'จำนวนที่สำเร็จ', 'จำนวนวันรวม', 'ยอดค่าเช่ารวม', 'ชำระแล้วรวม', 'คงเหลือรวม', 'ครั้งล่าสุด', 'รถล่าสุด', 'โฟลเดอร์ลูกค้า (แนะนำ)', 'เอกสารยืนยันตัวตน / สลิป'],
          ...customerRows.map((c) => [c.name, c.phone, c.email, c.lineId, c.total, c.success, c.days, Store.round2(c.rental), Store.round2(c.paid), Store.round2(c.balance), c.latest, c.latestCar, c.profileFolder, `${c.idCount} / ${c.slipCount}`]),
        ],
      },
      {
        name: 'การจอง', colWidths: [14, 16, 12, 20, 22, 14, 30, 32, 12, 11, 12, 11, 10, 8, 12, 12, 12, 12, 12, 11, 14, 18, 18, 18, 10, 8, 34, 44, 28, 26, 28, 26, 10],
        moneyCols: [15, 16, 17, 18, 19],
        rows: [
          ['เลขอ้างอิง', 'วันที่สร้าง', 'สถานะ', 'ขั้นตอนปัจจุบัน', 'ชื่อลูกค้า', 'เบอร์โทร', 'อีเมล', 'รุ่นรถ/ทะเบียน', 'วันรับรถ', 'เวลารับรถ', 'วันคืนรถ', 'เวลาคืนรถ', 'ประเภท', 'จำนวนวัน', 'จังหวัดปลายทาง', 'ยอดค่าเช่ารวม', 'มัดจำจอง', 'ชำระแล้ว', 'คงเหลือ', 'เงินประกัน', 'สถานะเงินประกัน', 'ใบแจ้งหนี้', 'สัญญาเช่า', 'จำนวนเอกสารยืนยันตัวตน', 'จำนวนสลิป', 'โฟลเดอร์ลูกค้า (แนะนำ)', 'โฟลเดอร์การจอง (แนะนำ)', 'ลิงก์เอกสารยืนยันตัวตน', 'ลิงก์สลิปโอนเงิน', 'ลิงก์สัญญา/ใบแจ้งหนี้', 'หมายเหตุ', 'ตัวอย่าง'],
          ...bookingRows.map((x) => x.row),
        ],
      },
      {
        name: 'เอกสารและลิงก์', colWidths: [26, 14, 24, 20, 48, 18, 40],
        rows: [
          ['ประเภทเอกสาร', 'เลขอ้างอิง', 'ชื่อลูกค้า', 'วันที่/เวลา', 'ชื่อไฟล์ / รายละเอียด', 'สถานะ', 'ลิงก์เปิดดู'],
          ...(docRows.length ? docRows : [['—', '—', '—', '—', 'ยังไม่มีเอกสารยืนยันตัวตน/สลิป/เอกสารการจองที่ซิงก์เข้าระบบ', '—', '—']]),
        ],
      },
      {
        name: 'การชำระเงิน', colWidths: [18, 14, 24, 18, 14, 18, 14, 36],
        moneyCols: [4],
        rows: [
          ['วันที่ชำระ', 'เลขอ้างอิง', 'ชื่อลูกค้า', 'ประเภท', 'จำนวนเงิน', 'วิธีชำระ', 'สถานะ', 'หมายเหตุ'],
          ...(paymentRows.length ? paymentRows : [['—', '—', '—', '—', 0, '—', '—', 'ยังไม่มีรายการชำระเงิน']]),
        ],
      },
    ];
  }

  function exportXlsx() {
    const Xlsx = window.SafewayXlsx;
    if (!Xlsx || typeof Xlsx.downloadWorkbook !== 'function') {
      toast('ยังโหลดตัวสร้างไฟล์ Excel ไม่สำเร็จ — กรุณารีเฟรชหน้าแล้วลองใหม่');
      return;
    }
    try {
      const sheets = buildArchiveWorkbookSheets(state.db);
      const filename = `Safeway_Master_Data_${Store.todayIso()}.xlsx`;
      const result = Xlsx.downloadWorkbook(filename, { title: `${filename} · Safeway Car Rentals`, sheets });
      toast('ส่งออก Excel รวมทุกอย่างแล้ว: ' + (result && result.filename ? result.filename : filename) + ' (' + sheets.length + ' ชีต)');
    } catch (error) {
      toast('ส่งออก Excel ไม่สำเร็จ: ' + (error && error.message ? error.message : 'ไม่ทราบสาเหตุ'));
    }
  }

  function exportCsv() {
    const list = filteredBookings();
    const headers = ['เลขอ้างอิง', 'วันที่สร้าง', 'สถานะ', 'ช่องทาง', 'ชื่อลูกค้า', 'เบอร์โทร', 'LINE ID', 'รถ', 'จังหวัดปลายทาง', 'วันรับรถ', 'เวลารับ', 'วันคืนรถ', 'เวลาคืน', 'ประเภท', 'จำนวนหน่วย', 'อัตราต่อหน่วย', 'ค่ารับส่ง', 'ส่วนลด', 'ยอดรวมค่าเช่า', 'ชำระแล้ว', 'คงเหลือ', 'เงินประกัน', 'สถานะเงินประกัน', 'วิธีชำระ', 'ใบแจ้งหนี้', 'สัญญาเช่า', 'หมายเหตุภายใน'];
    const rows = list.map((b) => {
      const t = Store.calcTotals(b);
      return [b.ref, thaiDateTime(b.createdAt), (Store.STATUS[b.status] || {}).label || b.status, Store.SOURCES[b.source] || b.source, b.customer.name, b.customer.phone, b.customer.lineId, vehicleLabel(b.vehicleId) || b.preferredModel, b.destinationProvinceName || '', b.pickup, b.pickupTime, b.return, b.returnTime, TYPE_LABEL[b.type] || b.type, t.units, Store.formatAmount(t.rate), Store.formatAmount(t.delivery), Store.formatAmount(t.discount), Store.formatAmount(t.total), Store.formatAmount(t.paid), Store.formatAmount(t.balance), Store.formatAmount(t.deposit), DEPOSIT_LABEL[b.depositStatus] || '', METHOD_LABEL[b.paymentMethod] || '', b.invoiceNo, b.contractNo, b.adminNote].map((v) => csvCell(v, false)).join(',');
    });
    const csv = '\uFEFF' + headers.map((h) => csvCell(h, true)).join(',') + '\r\n' + rows.join('\r\n');
    try {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `safeway-bookings-${Store.todayIso()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast('ส่งออก CSV ตามตัวกรองแล้ว (' + rows.length + ' รายการ)');
    } catch (error) {
      toast('ส่งออก CSV ไม่สำเร็จในเบราว์เซอร์นี้');
    }
  }

  // ---------- SETTINGS ----------
  function renderSettings() {
    const node = $('#settings-view');
    if (!node) return;
    const s = state.db.settings || Store.defaultSettings();
    const db = state.db;
    const demoCount = (db.bookings || []).filter((b) => b.demo).length;
    let sizeKb = 0;
    try { sizeKb = Math.round(new Blob([JSON.stringify(db)]).size / 1024); } catch (error) { sizeKb = 0; }
    node.innerHTML = `
      <form id="settings-form" class="admin-form admin-card" novalidate>
        <div class="admin-card-head"><h2>ข้อมูลร้านและเอกสาร</h2><span class="admin-muted">ใช้ในหัวบิล/สัญญาและการติดต่อ</span></div>
        <div class="admin-form-grid">
          <label class="admin-field"><span>ชื่อร้าน</span><input name="shopName" type="text" maxlength="80" value="${esc(s.shopName || '')}"></label>
          <label class="admin-field"><span>ชื่อผู้ดูแลที่แสดงในระบบ</span><input name="adminName" type="text" maxlength="60" value="${esc(s.adminName || '')}"></label>
          <label class="admin-field"><span>เบอร์โทรร้าน</span><input name="phone" type="text" maxlength="40" value="${esc(s.phone || '')}"></label>
          <label class="admin-field"><span>LINE ID ร้าน</span><input name="lineId" type="text" maxlength="60" value="${esc(s.lineId || '')}"></label>
          <label class="admin-field admin-field--full"><span>ลิงก์ Facebook</span><input name="facebook" type="url" maxlength="160" value="${esc(s.facebook || '')}"></label>
          <label class="admin-field admin-field--full"><span>ที่อยู่ร้าน (สำหรับเอกสาร)</span><textarea name="address" rows="2" maxlength="200" placeholder="เว้นว่างได้ เอกสารจะไม่แสดงที่อยู่">${esc(s.address || '')}</textarea></label>
          <label class="admin-field admin-field--full"><span>สถานที่คืนรถเริ่มต้น (แสดงในการ์ด LINE ลูกค้า)</span><input name="returnLocation" type="text" maxlength="300" value="${esc(s.returnLocation || '')}" placeholder="เช่น หน้าร้าน Safeway หรือสนามบินสุวรรณภูมิ (เว้นว่างจะใช้ที่อยู่ร้าน)"></label>
          <label class="admin-field admin-field--full"><span>ข้อความช่องทางชำระเงิน (แสดงในบิล)</span><textarea name="paymentNote" rows="2" maxlength="240" placeholder="เช่น ชื่อบัญชี / เลขบัญชี / พร้อมเพย์ (กรอกเองก่อนใช้จริง)">${esc(s.paymentNote || '')}</textarea></label>
          <label class="admin-field"><span>เงินประกันเริ่มต้น (บาท)</span><input name="defaultDeposit" type="number" min="0" step="0.01" inputmode="decimal" value="${Number(s.defaultDeposit) || 0}"></label>
          <label class="admin-field"><span>เวลาเตรียมรถ / บัฟเฟอร์กันคิว (นาที)</span><input name="bufferMinutes" type="number" min="0" step="5" inputmode="numeric" value="${Number(s.bufferMinutes) || 0}"></label>
          <label class="admin-field admin-field--full"><span>ข้อความท้ายบิล / ใบเสร็จ</span><textarea name="invoiceNote" rows="2" maxlength="300">${esc(s.invoiceNote || '')}</textarea></label>
          <label class="admin-field admin-field--full"><span>ข้อตกลงและเงื่อนไขในสัญญาเช่า (บรรทัดละข้อ — ปรับได้ตามเงื่อนไขจริงของร้าน)</span><textarea name="contractTerms" rows="8" maxlength="3000">${esc(s.contractTerms || '')}</textarea></label>
        </div>
        <div class="admin-card-head admin-settings-subhead">
          <div>
            <h2>ราคาตามจังหวัดปลายทาง (กรุงเทพฯ–ปริมณฑลราคาเดียวกัน · ต่างจังหวัดแยกตามจังหวัด)</h2>
            <p class="admin-muted">ตัวคูณนี้ใช้กับค่าเช่าพื้นฐานของรถแต่ละคันเมื่อลูกค้าเลือกจังหวัดปลายทาง — ค่าที่นี่ใช้กับงานในเบราว์เซอร์/คู่มือจองมือ ส่วนเว็บลูกค้าจริงใช้ค่าที่บันทึกในแท็บ “LINE OA” (Worker)</p>
          </div>
        </div>
        ${provincePricingEditorHtml(Store.normalizeProvincePricing(s.provincePricing))}
        <div class="admin-alert admin-alert--danger" id="settings-error" role="alert" hidden></div></div>
        <div class="admin-form-actions"><button class="btn btn-gold" type="submit">บันทึกการตั้งค่า</button></div>
      </form>

      <div class="admin-reports-grid admin-settings-grid">
        <section class="admin-card admin-future-card">
          <div class="admin-card-head"><h2>LINE Login สำหรับผู้ดูแล (ขั้นถัดไป)</h2><span class="admin-chip admin-chip--demo">ยังไม่เชื่อมต่อ</span></div>
          <p>อนาคตระบบจะให้เฉพาะ LINE ID ของผู้ดูแลร้าน (หรือ LINE OA ที่ผูกสิทธิ์) เข้าหลังบ้านได้โดยตรง ตอนนี้ยังเป็นปุ่มสลับ <strong>Admin / User</strong> ด้านบนเพื่อพรีวิวทุกหน้าจอ</p>
          <button class="btn btn-outline-navy btn-sm" type="button" disabled>เชื่อมต่อ LINE Login (ยังไม่เปิดใช้ในตัวอย่าง)</button>
        </section>

        <section class="admin-card">
          <div class="admin-card-head"><h2>ข้อมูลระบบ</h2><span class="admin-muted">${(db.bookings || []).length} การจอง · ${(db.vehicles || []).length} คัน · ${demoCount} ตัวอย่าง · ~${sizeKb} KB</span></div>
          <p class="admin-muted admin-muted--block">ข้อมูลพรีวิวทั้งหมดเก็บใน <strong>localStorage ของเบราว์เซอร์เครื่องนี้</strong> เท่านั้น — ยังไม่ซิงก์ข้ามอุปกรณ์หรือขึ้นเซิร์ฟเวอร์จริง ควรสำรองข้อมูลก่อนล้างเบราว์เซอร์ · โหมดทดลองใช้ข้อมูลสมมติเท่านั้น</p>
          <div class="admin-data-actions">
            <button type="button" class="btn btn-outline-navy btn-sm" id="btn-export-json">ดาวน์โหลดข้อมูลสำรอง JSON</button>
            <label class="btn btn-outline-navy btn-sm admin-file-btn">นำเข้าข้อมูลจากไฟล์<input id="import-json" type="file" accept="application/json,.json"></label>
            <button type="button" class="btn btn-outline-navy btn-sm" id="btn-clear-demo">ล้างข้อมูลตัวอย่าง</button>
            <button type="button" class="btn btn-outline-navy btn-sm" id="btn-reset-demo">โหลดข้อมูลตัวอย่างเริ่มต้น</button>
            <button type="button" class="btn btn-outline-navy btn-sm admin-btn-danger-ghost" id="btn-clear-all">ล้างข้อมูลทั้งหมด</button>
          </div>
          <p class="admin-muted admin-muted--block">อัปเดตล่าสุด: ${esc(thaiDateTime(db.updatedAt))}</p>
        </section>
      </div>

      <section class="admin-card">
        <div class="admin-card-head"><h2>ประวัติการทำงานล่าสุด</h2><span class="admin-muted">บันทึกการกระทำในหลังบ้านเครื่องนี้</span></div>
        <ol class="admin-history admin-history--wide">
          ${(db.activity || []).slice(0, 18).map((a) => `<li><time>${esc(thaiDateTime(a.at))}</time><span>${esc(a.label)}</span></li>`).join('') || '<li><span>ยังไม่มีความเคลื่อนไหว</span></li>'}
        </ol>
      </section>`;
    const form = $('#settings-form', node);
    const savedDraft = readDraft(DRAFT.settings);
    if (form && savedDraft) applyFormValues(form, savedDraft);
  }

  function submitSettingsForm(form) {
    const get = (n) => (form.elements[n] ? form.elements[n].value : '');
    const err = $('#settings-error', form);
    const fail = (message) => {
      if (err) { err.textContent = message; err.hidden = false; }
      toast(message);
    };
    const buffer = Number(get('bufferMinutes'));
    if (!Number.isFinite(buffer) || buffer < 0) return fail('เวลาเตรียมรถ/บัฟเฟอร์ต้องเป็น 0 นาทีขึ้นไป');
    const backup = JSON.parse(JSON.stringify(state.db));
    const s = state.db.settings;
    s.shopName = get('shopName').trim() || 'Safeway Car Rentals';
    s.adminName = get('adminName').trim() || 'ผู้ดูแลร้าน';
    s.phone = get('phone').trim();
    s.lineId = get('lineId').trim();
    s.facebook = get('facebook').trim();
    s.address = get('address').trim();
    s.returnLocation = get('returnLocation').trim();
    s.paymentNote = get('paymentNote').trim();
    s.defaultDeposit = Math.max(0, Number(get('defaultDeposit')) || 0);
    s.bufferMinutes = Math.max(0, Math.round(buffer));
    s.prepMinutes = s.bufferMinutes;
    s.holdMinutes = Math.max(1, Math.round(Number(s.holdMinutes) || 30));
    s.invoiceNote = get('invoiceNote').trim();
    s.contractTerms = get('contractTerms').trim();
    const checkedPricing = collectProvincePricingFromForm(form);
    if (!checkedPricing.ok) return fail(checkedPricing.error || 'ข้อมูลราคาตามจังหวัดไม่ถูกต้อง (ตัวคูณต้องอยู่ระหว่าง 0.10 ถึง 10.00)');
    s.provincePricing = checkedPricing.pricing;
    Store.logActivity(state.db, { type: 'settings', label: 'บันทึกการตั้งค่าร้าน เอกสาร และราคาตามจังหวัดปลายทาง (รวมบัฟเฟอร์/อายุกันคิว)' });
    if (!Store.save(state.db)) {
      state.db = backup;
      return fail('บันทึกการตั้งค่าไม่สำเร็จ: พื้นที่จัดเก็บในเบราว์เซอร์เต็มหรือถูกปิด — ค่าที่พิมพ์ยังอยู่ในฟอร์ม');
    }
    writeDraft(DRAFT.settings, null);
    renderAll();
    toast('บันทึกการตั้งค่าแล้ว');
  }

  function exportJson() {
    try {
      const blob = new Blob([JSON.stringify(state.db, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `safeway-admin-backup-${Store.todayIso()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      toast('ดาวน์โหลดข้อมูลสำรองแล้ว');
    } catch (error) { toast('ดาวน์โหลดไม่สำเร็จในเบราว์เซอร์นี้'); }
  }

  function importJsonFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const raw = JSON.parse(String(reader.result || ''));
        if (!raw || !Array.isArray(raw.bookings) || !Array.isArray(raw.vehicles)) throw new Error('bad shape');
        const ok = await askConfirm({ title: 'นำเข้าข้อมูลสำรอง?', message: `จะเขียนทับข้อมูลปัจจุบันด้วยไฟล์นี้ (${raw.bookings.length} การจอง · ${raw.vehicles.length} คัน) — ระบบจะล้างข้อมูลอัตลักษณ์และเอกสารสิทธิ์ส่วนบุคคลออกก่อนบันทึก`, okLabel: 'นำเข้าข้อมูล', danger: true });
        if (!ok) return;
        const clean = Store.normalizeDb(raw);
        if (!clean) throw new Error('bad shape');
        clean.settings = Object.assign(Store.defaultSettings(), clean.settings || {});
        const previous = state.db;
        state.db = clean;
        Store.logActivity(state.db, { type: 'import', label: `นำเข้าข้อมูลสำรองจากไฟล์ ${file.name} (ล้างข้อมูลอ่อนไหวแล้ว)` });
        if (!saveDb('นำเข้าข้อมูลสำรองแล้ว')) { state.db = previous; throw new Error('save failed'); }
      } catch (error) {
        toast('ไฟล์ไม่ถูกต้องหรือบันทึกไม่สำเร็จ: ต้องเป็นไฟล์สำรอง JSON ของ Safeway Admin');
      }
    };
    reader.onerror = () => toast('อ่านไฟล์ไม่สำเร็จ');
    reader.readAsText(file);
  }

  // ---------- LINE OA HUB (tab #line) ----------
  const LineBridge = window.SafewayLine || null;
  const LINE_QUICK_ACTIONS = {
    approve: { label: 'อนุมัติ + ส่ง Flex ลูกค้า', primary: true, payload: () => ({ action: 'approve', notifyLine: true }), done: 'อนุมัติการจองและส่ง Flex แจ้งลูกค้าแล้ว' },
    confirm_deposit: { label: 'ยืนยันมัดจำ + แจ้ง LINE', primary: false, payload: () => ({ action: 'confirm_deposit', notifyLine: true }), done: 'ยืนยันรับมัดจำและแจ้ง LINE แล้ว' },
    send_invoice: { label: 'ส่งบิลเข้า LINE', primary: false, payload: () => ({ action: 'send_doc', docType: 'invoice' }), done: 'ส่งใบแจ้งหนี้/ใบเสร็จเข้า LINE แล้ว' },
    send_contract: { label: 'ส่งสัญญาเข้า LINE', primary: false, payload: () => ({ action: 'send_doc', docType: 'contract' }), done: 'ส่งสัญญาเช่าเข้า LINE แล้ว' },
    handover: { label: 'ส่งมอบรถ + แจ้ง LINE', primary: false, payload: () => ({ action: 'handover', notifyLine: true }), done: 'บันทึกส่งมอบรถและแจ้ง LINE แล้ว' },
    return_car: { label: 'คืนรถ + แจ้ง LINE', primary: false, payload: () => ({ action: 'return_car', notifyLine: true }), done: 'บันทึกรับคืนรถและแจ้ง LINE แล้ว' },
    remind_pickup: { label: 'เตือนรับรถ', primary: false, payload: () => ({ action: 'send_reminder', kind: 'pickup' }), done: 'ส่งคำเตือนก่อนรับรถแล้ว' },
    remind_return: { label: 'เตือนคืนรถ', primary: false, payload: () => ({ action: 'send_reminder', kind: 'return' }), done: 'ส่งคำเตือนก่อนคืนรถแล้ว' },
  };

  const lineState = {
    syncing: false,
    autoSyncStarted: false,
    authRequired: false,
    bootstrap: null,
    catalog: null,
    catalogSource: '',
    filter: 'all',
    lastSyncAt: '',
    message: '',
    messageTone: 'info',
    actionResult: {},
    remindersBusy: false,
  };

  function lineCatalogFallback() {
    const fb = window.SafewayFlexFallback;
    if (fb && Array.isArray(fb.templates)) {
      return { logicalCount: fb.logicalCount || 21, templateCount: fb.templateCount || fb.templates.length, templates: fb.templates };
    }
    return { logicalCount: 0, templateCount: 0, templates: [] };
  }

  function ensureLineCatalog() {
    if (lineState.catalog && Array.isArray(lineState.catalog.templates) && lineState.catalog.templates.length) return lineState.catalog;
    lineState.catalog = lineCatalogFallback();
    lineState.catalogSource = 'fallback';
    return lineState.catalog;
  }

  function catalogTitle(templateId) {
    const list = ensureLineCatalog().templates || [];
    const found = list.find((t) => t.id === templateId);
    return found ? found.title : '';
  }

  function quotaInfo(quota) {
    const q = quota && typeof quota === 'object' ? quota : {};
    const limit = Number.isFinite(Number(q.limit)) && q.limit !== null ? Number(q.limit) : (Number.isFinite(Number(q.value)) && q.value !== null ? Number(q.value) : null);
    const used = Number.isFinite(Number(q.used)) && q.used !== null ? Number(q.used) : (Number.isFinite(Number(q.totalUsage)) && q.totalUsage !== null ? Number(q.totalUsage) : null);
    const remaining = Number.isFinite(Number(q.remaining)) && q.remaining !== null ? Number(q.remaining) : (limit !== null && used !== null ? Math.max(0, limit - used) : null);
    const pct = limit !== null && limit > 0 && used !== null ? Math.min(100, Math.max(0, Math.round((used / limit) * 100))) : 0;
    return { limit, used, remaining, pct, type: String(q.type || '') };
  }

  function maskUserId(value) {
    const s = String(value || '');
    if (s.length <= 10) return s;
    return s.slice(0, 5) + '••••' + s.slice(-4);
  }

  function localCustomerRows() {
    const map = new Map();
    (state.db.bookings || []).forEach((b) => {
      const c = b.customer || {};
      const key = String(c.lineId || c.name || '').trim();
      if (!key) return;
      const current = map.get(key) || { displayName: c.name || 'ลูกค้าในเครื่อง', lineId: c.lineId || '', bookingCount: 0, lastSeenAt: '', isFollowing: null, local: true };
      current.bookingCount += 1;
      const stamp = String(b.updatedAt || b.createdAt || '');
      if (stamp > current.lastSeenAt) current.lastSeenAt = stamp;
      map.set(key, current);
    });
    return Array.from(map.values());
  }

  /* ----- Live Worker bootstrap data -> local Admin store ----- */
  const WORKER_VEHICLE_STATUS = { ready: 'ready', service: 'service', maintenance: 'service', hidden: 'hidden', inactive: 'hidden' };

  function lineNum(value, fallback) {
    if (value === undefined || value === null || value === '') return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function linePick() {
    for (let i = 0; i < arguments.length; i += 1) {
      const value = arguments[i];
      if (value !== undefined && value !== null) return value;
    }
    return undefined;
  }

  function lineText(value, fallback) {
    if (value === undefined || value === null) return String(fallback == null ? '' : fallback);
    return String(value);
  }

  function lineLinkedServerRef(localRef) {
    try {
      if (!LineBridge || typeof LineBridge.getLinkedBooking !== 'function') return '';
      const info = LineBridge.getLinkedBooking(localRef);
      return info && info.serverRef ? String(info.serverRef) : '';
    } catch (error) { return ''; }
  }

  function workerVehicleToLocal(raw, existing) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const base = existing && typeof existing === 'object' ? existing : {};
    const rawStatus = String(src.status || '').toLowerCase();
    return {
      ...base,
      id: String(src.id || base.id || ''),
      name: String(src.name || base.name || ''),
      short: String(linePick(src.shortName, src.short, base.short, src.name, '')),
      color: String(lineText(linePick(src.color, base.color), '')),
      plate: String(lineText(linePick(src.plate, base.plate), '')),
      dailyRate: Math.max(0, Store.round2(lineNum(linePick(src.dailyRate, base.dailyRate), 0))),
      monthlyRate: Math.max(0, Store.round2(lineNum(linePick(src.monthlyRate, base.monthlyRate), 0))),
      status: WORKER_VEHICLE_STATUS[rawStatus] || base.status || 'ready',
      imageUrl: String(lineText(linePick(src.imageUrl, base.imageUrl), '')),
      sourceNote: String(lineText(linePick(src.sourceNote, base.sourceNote), '')),
      demo: src.demo !== undefined ? Boolean(src.demo) : Boolean(base.demo),
      closures: Array.isArray(base.closures) ? base.closures : [],
      serverSynced: true,
    };
  }

  function findLineMergeTarget(bookings, raw) {
    const serverRef = String(raw && (raw.ref || raw.id) || '').trim();
    const serverId = String(raw && (raw.id || raw.ref) || '').trim();
    if (!serverRef) return null;
    const list = Array.isArray(bookings) ? bookings : [];
    let found = list.find((b) => b && b.serverSynced && (String(b.serverRef || '') === serverRef || String(b.id) === serverId || String(b.ref) === serverRef));
    if (found) return found;
    found = list.find((b) => b && String(b.serverRef || '') === serverRef);
    if (found) return found;
    found = list.find((b) => b && lineLinkedServerRef(b.ref) === serverRef);
    if (found) return found;
    found = list.find((b) => b && (String(b.id) === serverId || String(b.ref) === serverRef));
    if (found) {
      const linked = lineLinkedServerRef(found.ref);
      if (!linked || linked === serverRef || found.serverSynced) return found;
    }
    return null;
  }

  function workerBookingToLocal(raw, existing) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const base = existing && typeof existing === 'object' ? existing : {};
    const hasBase = Boolean(existing);
    const serverRef = String(src.ref || src.id || base.serverRef || base.ref || '').trim();
    const id = String(base.id || src.id || serverRef || '').trim();
    const ref = String(base.ref || serverRef || id).trim();
    const rawStatus = String(src.status || '').toLowerCase();
    const status = Store.STATUS[rawStatus] ? rawStatus : (hasBase && Store.STATUS[base.status] ? base.status : 'new');
    const rawSource = String(src.source || '').toLowerCase();
    const source = rawSource === 'manual' ? 'walkin' : (Store.SOURCES[rawSource] ? rawSource : (base.source || 'website'));
    const type = String(linePick(src.rentalType, src.type, base.type, 'daily')) === 'monthly' ? 'monthly' : 'daily';
    const isoDate = (value, fallback) => (Store.isIso(String(value || '')) ? String(value) : (Store.isIso(String(fallback || '')) ? String(fallback) : ''));
    const clock = (value, fallback) => (Store.isTime(String(value || '')) ? String(value) : (Store.isTime(String(fallback || '')) ? String(fallback) : ''));
    const pickup = isoDate(linePick(src.pickupDate, src.pickup), base.pickup);
    const returnDate = isoDate(linePick(src.returnDate, src.return), base.return);
    const pickupTime = clock(linePick(src.pickupTime, base.pickupTime), base.pickupTime);
    const returnTime = clock(linePick(src.returnTime, base.returnTime), base.returnTime);
    const destinationRaw = linePick(src.destinationProvince, src.destination_province, '') || linePick(src.destinationProvinceName, src.destination_province_name, '') || base.destinationProvince || '';
    const destinationProvince = Store.normalizeProvinceCode(destinationRaw) || '';
    const destinationInfo = destinationProvince ? Store.provinceInfo(destinationProvince) : null;
    const destinationProvinceName = String(lineText(linePick(src.destinationProvinceName, src.destination_province_name, ''), '') || base.destinationProvinceName || (destinationInfo ? destinationInfo.name : '')).slice(0, 80);
    const destinationZone = destinationInfo ? destinationInfo.zone : '';
    const destinationZoneLabel = destinationInfo ? destinationInfo.zoneLabel : '';
    const rawProvinceMultiplier = lineNum(linePick(src.provinceMultiplier, src.province_multiplier, base.provinceMultiplier), 1);
    const provinceMultiplier = rawProvinceMultiplier > 0 ? Store.round2(rawProvinceMultiplier) : 1;

    const customerSrc = src.customer && typeof src.customer === 'object' ? src.customer : {};
    const customerBase = base.customer && typeof base.customer === 'object' ? base.customer : {};
    const customer = {
      name: String(lineText(customerSrc.name, '') || src.customerName || customerBase.name || '').trim(),
      phone: String(lineText(customerSrc.phone, '') || src.customerPhone || customerBase.phone || '').trim(),
      lineId: String(lineText(customerSrc.lineId, '') || src.customerLineId || customerBase.lineId || '').trim(),
      email: String(lineText(customerSrc.email, '') || src.customerEmail || customerBase.email || '').trim(),
      address: String(lineText(customerSrc.address, '') || src.customerAddress || customerBase.address || '').trim(),
    };

    const serverPayments = Array.isArray(src.payments) ? src.payments : null;
    const hasExplicitPaid = src.paidAmount !== undefined || src.paid !== undefined;
    const targetPaid = hasExplicitPaid ? Math.max(0, Store.round2(lineNum(linePick(src.paidAmount, src.paid), 0))) : null;
    const localPayments = [];
    const refundsFromWorker = [];
    if (serverPayments) {
      serverPayments.forEach((p, idx) => {
        if (!p || typeof p !== 'object') return;
        const amount = Math.max(0, Store.round2(lineNum(p.amount, 0)));
        if (!(amount > 0)) return;
        const pKind = String(p.kind || 'rental').toLowerCase();
        const pStatus = String(p.status || 'confirmed').toLowerCase();
        const at = String(linePick(p.receivedAt, p.createdAt, p.at, p.confirmedAt, base.updatedAt, Store.nowIso()));
        if (pKind === 'insurance_refund' || pStatus === 'refunded') {
          refundsFromWorker.push({ id: 'srv-refund-' + String(p.id || idx), at, amount, note: String(p.note || 'คืนเงินประกันเมื่อคืนรถ') });
          return;
        }
        if (pKind === 'insurance_deposit') return;
        localPayments.push({
          id: 'srv-pay-' + String(p.id || idx),
          at,
          amount,
          method: String(p.method || ''),
          note: String(p.note || (pKind === 'booking_deposit' ? 'ยืนยันรับมัดจำจอง' : 'ชำระค่าเช่าจากเซิร์ฟเวอร์ LINE OA')),
        });
      });
    }
    const paidSum = () => Store.round2(localPayments.reduce((sum, p) => sum + p.amount, 0));
    if (targetPaid !== null) {
      const diff = Store.round2(targetPaid - paidSum());
      if (diff > 0.009) {
        localPayments.push({
          id: 'srv-paid-' + (serverRef || id),
          at: String(src.updatedAt || src.createdAt || Store.nowIso()),
          amount: diff,
          method: '',
          note: 'ยอดชำระจากเซิร์ฟเวอร์ LINE OA',
        });
      }
    } else if (hasBase && Array.isArray(base.payments)) {
      base.payments.forEach((p) => { if (p && typeof p === 'object') localPayments.push({ ...p }); });
    }
    const paidAmount = Store.round2(localPayments.reduce((sum, p) => sum + p.amount, 0));

    const rawDepositStatus = String(src.depositStatus || '').toLowerCase();
    const insuranceStatus = String(linePick(src.insuranceDepositStatus, base.insuranceDepositStatus, '')).toLowerCase();
    const depositRefundAmount = Math.max(0, Store.round2(lineNum(linePick(src.depositRefundAmount, base.depositRefundAmount), 0)));
    const depositHeldAmount = Math.max(0, Store.round2(lineNum(linePick(src.depositHeld, base.depositHeld), 0)));
    let depositStatus = 'none';
    if (rawDepositStatus === 'returned' || insuranceStatus === 'refunded' || depositRefundAmount > 0) depositStatus = 'returned';
    else if (insuranceStatus === 'held' || depositHeldAmount > 0 || rawDepositStatus === 'held') depositStatus = 'held';
    const depositAmount = Math.max(0, Store.round2(lineNum(
      src.depositAmount !== undefined ? src.depositAmount
        : src.insuranceDepositAmount !== undefined ? src.insuranceDepositAmount
          : base.depositAmount !== undefined ? base.depositAmount
            : src.bookingDepositAmount,
      0,
    )));
    const depositRefunds = refundsFromWorker.length
      ? refundsFromWorker
      : (Array.isArray(base.depositRefunds) ? base.depositRefunds.map((r) => ({ ...r })) : []);

    const workerDocuments = Array.isArray(src.documents)
      ? src.documents.map((d) => (d && typeof d === 'object' ? { ...d } : null)).filter(Boolean)
      : null;
    const docsBase = base.docs && typeof base.docs === 'object' ? base.docs : {};
    const docBaseVersions = docsBase.versions && typeof docsBase.versions === 'object' ? docsBase.versions : {};
    const mergeVersions = (existingVersions, docsList, docTypeKey) => {
      const out = (Array.isArray(existingVersions) ? existingVersions : []).map((v) => ({ ...v }));
      (docsList || []).forEach((doc, idx) => {
        const docType = String(doc.docType || doc.type || '').toLowerCase();
        if (docType !== docTypeKey) return;
        const docNo = String(doc.docNo || '');
        const versionNo = Math.max(1, Math.round(lineNum(doc.version, 1)));
        const workerDocId = String(doc.id || '');
        const matchIdx = out.findIndex((v) => (workerDocId && String(v.workerDocId || '') === workerDocId) || (docNo && String(v.docNo || '') === docNo && Number(v.version) === versionNo));
        const prev = matchIdx >= 0 ? out[matchIdx] : null;
        const mapped = {
          ...(prev || {}),
          id: prev && prev.id ? prev.id : 'srv-doc-' + docTypeKey + '-' + (workerDocId || idx),
          version: versionNo,
          type: docTypeKey,
          docNo,
          issuedAt: String(doc.issuedAt || doc.createdAt || (prev && prev.issuedAt) || Store.nowIso()),
          reason: prev && prev.reason ? prev.reason : '',
          html: prev && prev.html ? prev.html : '',
          workerDocId,
          workerViewUrl: String(doc.viewUrl || (prev && prev.workerViewUrl) || ''),
          docStatus: String(doc.status || 'issued'),
          signerName: String(doc.signerName || (prev && prev.signerName) || ''),
          signedAt: doc.signedAt || (prev && prev.signedAt) || null,
        };
        if (matchIdx >= 0) out[matchIdx] = mapped; else out.push(mapped);
      });
      out.sort((a, b) => Number(a.version || 0) - Number(b.version || 0));
      return out;
    };
    const invoiceVersions = mergeVersions(docBaseVersions.invoice, workerDocuments || [], 'invoice');
    const contractVersions = mergeVersions(docBaseVersions.contract, workerDocuments || [], 'contract');
    const docs = {
      invoiceIssuedAt: String(linePick(src.invoiceIssuedAt, invoiceVersions.length ? invoiceVersions[invoiceVersions.length - 1].issuedAt : '', docsBase.invoiceIssuedAt, '') || ''),
      contractIssuedAt: String(linePick(src.contractIssuedAt, contractVersions.length ? contractVersions[contractVersions.length - 1].issuedAt : '', docsBase.contractIssuedAt, '') || ''),
      versions: { invoice: invoiceVersions, contract: contractVersions },
    };
    const documents = workerDocuments !== null
      ? workerDocuments
      : (Array.isArray(base.documents) ? base.documents.map((d) => ({ ...d })) : []);
    const slips = Array.isArray(src.slips)
      ? src.slips.map((s) => (s && typeof s === 'object' ? { ...s } : null)).filter(Boolean)
      : (Array.isArray(base.slips) ? base.slips.map((s) => ({ ...s })) : []);
    const identityDocuments = Array.isArray(src.identityDocuments)
      ? src.identityDocuments.map((d) => (d && typeof d === 'object' ? { ...d } : null)).filter(Boolean)
      : (Array.isArray(base.identityDocuments) ? base.identityDocuments.map((d) => ({ ...d })) : []);

    const billingUnits = src.billingUnits !== undefined && src.billingUnits !== null
      ? Math.max(1, Math.round(lineNum(src.billingUnits, 1)))
      : (src.rentalDays !== undefined && src.rentalDays !== null
        ? Math.max(1, Math.round(lineNum(src.rentalDays, 1)))
        : (base.billingUnits !== undefined ? base.billingUnits : null));
    const createdAt = String(linePick(src.createdAt, base.createdAt, Store.nowIso()));
    const updatedAt = String(linePick(src.updatedAt, base.updatedAt, createdAt));
    const holdExpiresAt = src.holdExpiresAt !== undefined ? (src.holdExpiresAt ? String(src.holdExpiresAt) : '') : String(base.holdExpiresAt || '');
    const actualPickupAt = src.actualPickupAt !== undefined ? (src.actualPickupAt ? String(src.actualPickupAt) : '') : String(base.actualPickupAt || '');
    const actualReturnAt = src.actualReturnAt !== undefined ? (src.actualReturnAt ? String(src.actualReturnAt) : '') : String(base.actualReturnAt || '');
    const history = hasBase && Array.isArray(base.history) && base.history.length
      ? base.history.map((h) => ({ ...h }))
      : [{ at: createdAt, type: 'server-sync', label: 'ซิงก์รายการจองออนไลน์จากเซิร์ฟเวอร์ LINE OA' }];
    const preferredModel = String(lineText(src.preferredModel, '') || lineText(src.vehicleName, '') || (src.vehicle && src.vehicle.name) || base.preferredModel || '');
    const rawContractSignatureImage = String(src.contractSignatureImage !== undefined || src.contract_signature_image !== undefined ? linePick(src.contractSignatureImage, src.contract_signature_image, '') : linePick(base.contractSignatureImage, '') || '');
    const contractSignatureImage = adminSafeSignatureImage(rawContractSignatureImage);
    const contractSignedAt = String(src.contractSignedAt !== undefined || src.contract_signed_at !== undefined ? linePick(src.contractSignedAt, src.contract_signed_at, '') : linePick(base.contractSignedAt, '') || '');
    const contractSignerName = String(lineText(src.contractSignerName !== undefined || src.contract_signer_name !== undefined ? linePick(src.contractSignerName, src.contract_signer_name, '') : linePick(base.contractSignerName, ''), '') || '');
    const contractSignerPhone = String(lineText(src.contractSignerPhone !== undefined || src.contract_signer_phone !== undefined ? linePick(src.contractSignerPhone, src.contract_signer_phone, '') : linePick(base.contractSignerPhone, ''), '') || '');
    const rawLessorSignatureImage = String(src.lessorSignatureImage !== undefined || src.lessor_signature_image !== undefined ? linePick(src.lessorSignatureImage, src.lessor_signature_image, '') : linePick(base.lessorSignatureImage, '') || '');
    const lessorSignatureImage = adminSafeSignatureImage(rawLessorSignatureImage);
    const lessorSignedAt = String(src.lessorSignedAt !== undefined || src.lessor_signed_at !== undefined ? linePick(src.lessorSignedAt, src.lessor_signed_at, '') : linePick(base.lessorSignedAt, '') || '');
    const lessorSignerName = String(lineText(src.lessorSignerName !== undefined || src.lessor_signer_name !== undefined ? linePick(src.lessorSignerName, src.lessor_signer_name, '') : linePick(base.lessorSignerName, ''), '') || '');
    const lessorSignerTitle = String(lineText(src.lessorSignerTitle !== undefined || src.lessor_signer_title !== undefined ? linePick(src.lessorSignerTitle, src.lessor_signer_title, '') : linePick(base.lessorSignerTitle, ''), '') || '');
    const signingStatus = String(linePick(src.signingStatus, src.signing_status, base.signingStatus, '') || '')
      || (contractSignedAt ? (lessorSignedAt ? 'completed' : 'pending_lessor') : 'pending_customer');
    const awaitingLessor = Boolean(contractSignedAt && !lessorSignedAt);
    const workflowStep = String(linePick(src.workflowStep, src.workflow_step, src.currentStep, base.workflowStep, '') || '');
    const currentStep = String(linePick(src.currentStep, src.current_step, src.workflowStep, base.currentStep, '') || '');
    const stepNumber = Math.max(0, Math.round(lineNum(linePick(src.stepNumber, src.step_number, base.stepNumber), 0)));

    return {
      ...base,
      id,
      ref,
      invoiceNo: src.invoiceNo !== undefined ? String(src.invoiceNo || '') : String(base.invoiceNo || ''),
      contractNo: src.contractNo !== undefined ? String(src.contractNo || '') : String(base.contractNo || ''),
      source,
      status,
      type,
      pickup,
      pickupTime,
      return: returnDate,
      returnTime,
      destinationProvince,
      destinationProvinceName,
      destinationZone,
      destinationZoneLabel,
      provinceMultiplier,
      vehicleId: src.vehicleId !== undefined ? String(src.vehicleId || '') : String(base.vehicleId || ''),
      preferredModel,
      billingUnits,
      rate: Math.max(0, Store.round2(lineNum(linePick(src.rate, base.rate), 0))),
      deliveryFee: Math.max(0, Store.round2(lineNum(linePick(src.deliveryFee, base.deliveryFee), 0))),
      discount: Math.max(0, Store.round2(lineNum(linePick(src.discount, base.discount), 0))),
      depositAmount,
      depositStatus,
      paidAmount,
      payments: localPayments,
      depositRefunds,
      paymentMethod: localPayments.length ? String(localPayments[localPayments.length - 1].method || base.paymentMethod || '') : String(base.paymentMethod || ''),
      paymentNote: localPayments.length ? String(localPayments[localPayments.length - 1].note || '') : String(base.paymentNote || ''),
      customer,
      customerNote: src.customerNote !== undefined ? String(src.customerNote || '') : String(base.customerNote || ''),
      adminNote: src.adminNote !== undefined ? String(src.adminNote || '') : String(base.adminNote || ''),
      cancelReason: String(linePick(src.rejectReason, src.cancelReason, base.cancelReason, '') || ''),
      message: String(base.message || ''),
      contractSignedAt: contractSignedAt || null,
      contractSignerName,
      contractSignerPhone,
      contractSignatureImage,
      lessorSignedAt: lessorSignedAt || null,
      lessorSignerName,
      lessorSignerTitle,
      lessorSignatureImage,
      signingStatus,
      awaitingLessor,
      workflowStep,
      currentStep,
      stepNumber,
      demo: src.demo !== undefined ? Boolean(src.demo) : false,
      createdAt,
      updatedAt,
      holdExpiresAt,
      actualPickupAt,
      actualReturnAt,
      closedAt: src.closedAt || base.closedAt || null,
      serverRentalBalance: lineNum(linePick(src.rentalBalance, base.serverRentalBalance), 0),
      lateReturnMinutes: lineNum(linePick(src.lateReturnMinutes, base.lateReturnMinutes), 0),
      docs,
      documents,
      slips,
      identityDocuments,
      history,
      lineUserId: String(linePick(src.lineUserId, base.lineUserId, '') || ''),
      statusUrl: String(linePick(src.statusUrl, base.statusUrl, '') || ''),
      serverSynced: true,
      serverRef: serverRef || ref,
      serverStatusLabel: String(src.statusLabel || base.serverStatusLabel || ''),
      bookingDepositAmount: Math.max(0, Store.round2(lineNum(linePick(src.bookingDepositAmount, base.bookingDepositAmount), 0))),
      bookingDepositPaid: Math.max(0, Store.round2(lineNum(linePick(src.bookingDepositPaid, base.bookingDepositPaid), 0))),
      bookingDepositStatus: rawDepositStatus || String(base.bookingDepositStatus || ''),
      insuranceDepositAmount: Math.max(0, Store.round2(lineNum(linePick(src.insuranceDepositAmount, base.insuranceDepositAmount), 0))),
      insuranceDepositStatus: insuranceStatus || String(base.insuranceDepositStatus || ''),
      depositHeld: depositHeldAmount,
      depositRefundAmount,
      handoverPhotos: Array.isArray(raw.handoverPhotos) ? raw.handoverPhotos : (Array.isArray(base.handoverPhotos) ? base.handoverPhotos : []),
      handoverPhotoCount: Number.isFinite(Number(raw.handoverPhotoCount))
        ? Number(raw.handoverPhotoCount)
        : (Array.isArray(raw.handoverPhotos) ? raw.handoverPhotos.filter((p) => !p.stage || p.stage === 'handover').length : Number(base.handoverPhotoCount || 0)),
      handoverReadyAt: raw.handoverReadyAt || base.handoverReadyAt || null,
      customerHandoverSentAt: raw.customerHandoverSentAt || base.customerHandoverSentAt || null,
      handoverOdometer: raw.handoverOdometer !== undefined ? raw.handoverOdometer : (base.handoverOdometer ?? null),
      handoverFuelLevel: String(raw.handoverFuelLevel ?? base.handoverFuelLevel ?? ''),
      handoverNote: String(raw.handoverNote ?? base.handoverNote ?? ''),
      returnLocation: String(raw.returnLocation ?? base.returnLocation ?? ''),
      returnNote: String(raw.returnNote ?? base.returnNote ?? ''),
    };
  }

  function mergeWorkerBooking(raw, targetBooking) {
    if (!raw || typeof raw !== 'object') return null;
    state.db.bookings = Array.isArray(state.db.bookings) ? state.db.bookings : [];
    const list = state.db.bookings;
    let target = targetBooking && typeof targetBooking === 'object' ? targetBooking : null;
    if (target && list.indexOf(target) === -1) {
      target = list.find((b) => b && String(b.id) === String(target.id)) || null;
    }
    if (!target) target = findLineMergeTarget(list, raw);
    const mapped = workerBookingToLocal(raw, target);
    if (target) {
      list[list.indexOf(target)] = mapped;
    } else {
      const existingIdx = list.findIndex((b) => b && String(b.id) === String(mapped.id));
      if (existingIdx >= 0) list[existingIdx] = mapped;
      else list.push(mapped);
    }
    return mapped;
  }

  function mergeBootstrapData(boot) {
    if (!boot || typeof boot !== 'object') return { vehicles: 0, bookings: 0 };
    let vehicleCount = 0;
    let bookingCount = 0;
    let settingsChanged = false;
    state.db.settings = Object.assign(Store.defaultSettings(), state.db.settings || {});
    const serverSettings = boot.settings && typeof boot.settings === 'object' ? boot.settings : null;
    if (serverSettings && serverSettings.provincePricing) {
      state.db.settings.provincePricing = Store.normalizeProvincePricing(serverSettings.provincePricing);
      settingsChanged = true;
    }
    if (serverSettings && typeof serverSettings.returnLocation === 'string') {
      state.db.settings.returnLocation = serverSettings.returnLocation;
      settingsChanged = true;
    }
    state.db.vehicles = Array.isArray(state.db.vehicles) ? state.db.vehicles : [];
    (Array.isArray(boot.vehicles) ? boot.vehicles : []).forEach((raw) => {
      if (!raw || typeof raw !== 'object') return;
      const vid = String(raw.id || '').trim();
      if (!vid) return;
      const idx = state.db.vehicles.findIndex((v) => v && String(v.id) === vid);
      const mapped = workerVehicleToLocal(raw, idx >= 0 ? state.db.vehicles[idx] : null);
      if (idx >= 0) state.db.vehicles[idx] = mapped; else state.db.vehicles.push(mapped);
      vehicleCount += 1;
    });
    state.db.bookings = Array.isArray(state.db.bookings) ? state.db.bookings : [];
    (Array.isArray(boot.bookings) ? boot.bookings : []).forEach((raw) => {
      if (!raw || typeof raw !== 'object') return;
      if (!String(raw.ref || raw.id || '').trim()) return;
      if (mergeWorkerBooking(raw)) bookingCount += 1;
    });
    if (vehicleCount || bookingCount || settingsChanged) {
      try { Store.save(state.db); } catch (error) { /* keep the merged view in memory if storage is full */ }
    }
    return { vehicles: vehicleCount, bookings: bookingCount };
  }

  function updateBootstrapBooking(raw) {
    if (!raw || typeof raw !== 'object' || !lineState.bootstrap || !Array.isArray(lineState.bootstrap.bookings)) return;
    const ref = String(raw.ref || raw.id || '');
    const id = String(raw.id || ref);
    const idx = lineState.bootstrap.bookings.findIndex((b) => b && (String(b.ref) === ref || String(b.id) === id));
    if (idx >= 0) lineState.bootstrap.bookings[idx] = { ...lineState.bootstrap.bookings[idx], ...raw };
    else lineState.bootstrap.bookings.push({ ...raw });
  }

  /* ----- Flex JSON -> LINE-style chat bubble renderer (preview only, no external images) ----- */
  const FLEX_SIZE = { xxs: '10px', xs: '11.5px', sm: '13px', md: '14.5px', lg: '17px', xl: '20px', xxl: '24px', '3xl': '28px', '4xl': '32px', '5xl': '36px' };
  const FLEX_SPACE = { none: '0px', xxs: '2px', xs: '4px', sm: '6px', md: '10px', lg: '14px', xl: '18px', xxl: '22px' };

  function flexSpace(value) {
    if (value === undefined || value === null || value === '') return '0px';
    const key = String(value);
    if (FLEX_SPACE[key]) return FLEX_SPACE[key];
    if (/^\d+(\.\d+)?$/.test(key)) return key + 'px';
    return /^\d/.test(key) ? key : '0px';
  }
  function flexColor(value, fallback) {
    return /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(String(value || '')) ? String(value) : fallback;
  }
  function flexTextOn(bg) {
    const hex = String(bg || '#C9A15A').replace('#', '').slice(0, 6);
    const n = parseInt(hex, 16);
    if (!Number.isFinite(n)) return '#08182C';
    const r = (n >> 16) & 255; const g = (n >> 8) & 255; const b = n & 255;
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) > 155 ? '#08182C' : '#FFFFFF';
  }
  function flexLocalImage(url) {
    const s = String(url || '');
    if (/safeway-yaris-ativ\.jpg/i.test(s)) return 'assets/safeway-yaris-ativ.jpg';
    if (/safeway-profile\.jpg/i.test(s)) return 'assets/safeway-profile.jpg';
    return '';
  }
  function flexImagePlaceholder(url) {
    const s = String(url || '');
    if (/\/api\/slips\//i.test(s)) return { label: 'ตัวอย่างรูปสลิปโอนเงิน', cls: 'is-slip' };
    if (/line-scdn|profile|avatar/i.test(s)) return { label: 'รูปโปรไฟล์ LINE', cls: 'is-avatar' };
    if (/\/api\/documents\//i.test(s)) return { label: 'ตัวอย่างเอกสาร A4', cls: 'is-doc' };
    return { label: 'ภาพประกอบ', cls: 'is-generic' };
  }
  function renderFlexContents(contents) {
    if (!contents || typeof contents !== 'object') return '<div class="flexmsg-empty">ไม่พบตัวอย่างข้อความ</div>';
    if (Array.isArray(contents)) return '<div class="flexmsg-carousel">' + contents.map((b) => renderFlexBubble(b)).join('') + '</div>';
    if (contents.type === 'carousel' && Array.isArray(contents.contents)) return '<div class="flexmsg-carousel">' + contents.contents.map((b) => renderFlexBubble(b)).join('') + '</div>';
    if (contents.type === 'bubble') return renderFlexBubble(contents);
    return '<div class="flexmsg-bubble">' + renderFlexNode(contents, 'body') + '</div>';
  }
  function renderFlexHero(hero) {
    if (!hero || hero.type !== 'image') return '';
    const local = flexLocalImage(hero.url);
    if (local) return `<img class="flexmsg-hero-img" src="${esc(local)}" alt="" loading="lazy">`;
    const ph = flexImagePlaceholder(hero.url);
    return `<div class="flexmsg-hero-img flexmsg-image-ph ${ph.cls}"><span>${esc(ph.label)}</span></div>`;
  }
  function renderFlexBubble(bubble) {
    if (!bubble || typeof bubble !== 'object') return '';
    const parts = [];
    if (bubble.hero) parts.push('<div class="flexmsg-hero">' + renderFlexHero(bubble.hero) + '</div>');
    if (bubble.header) parts.push(renderFlexNode(bubble.header, 'header'));
    if (bubble.body) parts.push(renderFlexNode(bubble.body, 'body'));
    if (bubble.footer) parts.push(renderFlexNode(bubble.footer, 'footer'));
    const bg = flexColor(bubble.backgroundColor, '');
    return `<div class="flexmsg-bubble"${bg ? ` style="background:${bg}"` : ''}>${parts.join('')}</div>`;
  }
  function renderFlexNode(node, slot) {
    if (Array.isArray(node)) return node.map((child) => renderFlexNode(child, slot)).join('');
    if (!node || typeof node !== 'object') return '';
    const type = node.type;
    if (type === 'box') {
      const style = ['display:flex', `flex-direction:${node.layout === 'horizontal' ? 'row' : 'column'}`];
      if (node.layout === 'horizontal') {
        const ai = node.alignItems === 'flex-start' ? 'flex-start' : node.alignItems === 'flex-end' ? 'flex-end' : 'center';
        style.push('align-items:' + ai);
      }
      if (node.justifyContent === 'center') style.push('justify-content:center');
      else if (node.justifyContent === 'flex-end') style.push('justify-content:flex-end');
      else if (node.justifyContent === 'space-between') style.push('justify-content:space-between');
      const bg = flexColor(node.backgroundColor, '');
      if (bg) style.push('background:' + bg);
      const border = flexColor(node.borderColor, '');
      if (border) style.push(`border:${flexSpace(node.borderWidth || '1px')} solid ${border}`);
      if (node.cornerRadius) style.push('border-radius:' + flexSpace(node.cornerRadius));
      const padTop = node.paddingTop || node.paddingAll;
      const padBottom = node.paddingBottom || node.paddingAll;
      const padStart = node.paddingStart || node.paddingAll;
      const padEnd = node.paddingEnd || node.paddingAll;
      if (padTop || padBottom || padStart || padEnd) {
        style.push(`padding:${flexSpace(padTop)} ${flexSpace(padEnd)} ${flexSpace(padBottom)} ${flexSpace(padStart)}`);
      }
      if (node.margin && node.margin !== 'none') style.push('margin-top:' + flexSpace(node.margin));
      if (node.spacing && node.spacing !== 'none') style.push('gap:' + flexSpace(node.spacing));
      if (Number(node.flex) > 0) style.push(`flex:${Number(node.flex)} 1 0%`);
      if (node.height) style.push('min-height:' + flexSpace(node.height));
      const cls = `flexmsg-box flexmsg-${slot || 'body'}${node.layout === 'horizontal' ? ' is-row' : ' is-col'}`;
      const children = Array.isArray(node.contents) ? node.contents.map((child) => renderFlexNode(child, slot)).join('') : '';
      return `<div class="${cls}" style="${esc(style.join(';'))}">${children}</div>`;
    }
    if (type === 'text') {
      const style = [`font-size:${FLEX_SIZE[node.size] || '13px'}`];
      const color = flexColor(node.color, '');
      if (color) style.push('color:' + color);
      if (node.weight === 'bold') style.push('font-weight:700');
      style.push('text-align:' + (node.align === 'center' ? 'center' : node.align === 'end' ? 'right' : 'left'));
      if (node.margin && node.margin !== 'none') style.push('margin-top:' + flexSpace(node.margin));
      if (Number(node.flex) > 0) style.push(`flex:${Number(node.flex)} 1 0%`);
      style.push(node.wrap === false ? 'white-space:nowrap' : 'overflow-wrap:anywhere');
      return `<div class="flexmsg-text" style="${esc(style.join(';'))}">${esc(String(node.text == null ? '' : node.text))}</div>`;
    }
    if (type === 'separator') {
      const color = flexColor(node.color, 'rgba(18,35,59,0.14)');
      const thickness = node.thickness ? flexSpace(node.thickness) : '1px';
      const margin = node.margin && node.margin !== 'none' ? `margin-top:${flexSpace(node.margin)};` : '';
      return `<div class="flexmsg-sep" style="${margin}border-top:${thickness} solid ${color}"></div>`;
    }
    if (type === 'filler') return '<div class="flexmsg-filler" aria-hidden="true"></div>';
    if (type === 'image') {
      // LINE image components can carry a fixed px size + aspect ratio (e.g. a 48px avatar inside a row).
      const rawSize = String(node.size || '');
      const pxMatch = rawSize.match(/^(\d+(?:\.\d+)?)(?:px)?$/);
      let dims = '';
      if (pxMatch) {
        const w = parseFloat(pxMatch[1]);
        let h = w;
        const ratio = String(node.aspectRatio || '').match(/^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/);
        if (ratio) {
          const a = parseFloat(ratio[1]); const b = parseFloat(ratio[2]);
          if (a > 0 && b > 0) h = Math.round((w * b) / a);
        }
        dims = `width:${w}px;height:${h}px;flex:none;`;
      }
      const local = flexLocalImage(node.url);
      if (local) return `<img class="flexmsg-inline-img" src="${esc(local)}" alt="" loading="lazy"${dims ? ` style="${dims}"` : ''}>`;
      const ph = flexImagePlaceholder(node.url);
      const label = ph.cls === 'is-avatar' ? '' : `<span>${esc(ph.label)}</span>`;
      return `<div class="flexmsg-inline-img flexmsg-image-ph ${ph.cls}"${dims ? ` style="${dims}"` : ''}>${label}</div>`;
    }
    if (type === 'button') {
      const action = node.action && typeof node.action === 'object' ? node.action : {};
      const label = String(action.label || node.label || 'ปุ่ม').slice(0, 40);
      const tone = node.style === 'secondary' ? 'secondary' : node.style === 'link' ? 'link' : 'primary';
      const color = flexColor(node.color, tone === 'primary' ? '#A67C2E' : tone === 'secondary' ? '#EFE9DD' : '#08182C');
      const style = [];
      if (tone === 'primary') {
        // LINE primary buttons force white text regardless of fill colour.
        style.push('background:' + color, 'color:#FFFFFF', 'border:1px solid transparent');
      } else if (tone === 'secondary') {
        // LINE secondary buttons force near-black text; mirror that exactly so light fills are visible.
        style.push('background:' + color, 'color:#111111', 'border:1px solid rgba(15,23,42,.08)');
      } else {
        style.push('background:transparent', 'color:' + color, 'border:0');
      }
      if (node.height === 'sm') style.push('min-height:28px', 'font-size:11px', 'padding:3px 8px');
      else style.push('min-height:36px', 'font-size:12px', 'padding:6px 10px');
      if (Number(node.flex) > 0) style.push(`flex:${Number(node.flex)} 1 0%`);
      if (node.margin && node.margin !== 'none') style.push('margin-top:' + flexSpace(node.margin));
      return `<button type="button" class="flexmsg-btn is-${tone}" style="${esc(style.join(';'))}" data-flex-preview-action="1" title="ปุ่มตัวอย่างใน Flex — ใช้งานจริงในแอป LINE">${esc(label)}</button>`;
    }
    return '';
  }

  /* ----- Quick LINE OA action bar (Booking dialog + Doc dialog) ----- */
  function lineQuickBarHtml(b, options = {}) {
    if (!b) return '';
    const keys = options.docType === 'invoice'
      ? ['send_invoice', 'approve', 'confirm_deposit', 'handover', 'remind_pickup', 'remind_return']
      : options.docType === 'contract'
        ? ['send_contract', 'approve', 'confirm_deposit', 'handover', 'remind_pickup', 'remind_return']
        : ['approve', 'confirm_deposit', 'send_invoice', 'send_contract', 'handover', 'return_car', 'remind_pickup', 'remind_return'];
    const linked = window.SafewayLine && typeof window.SafewayLine.getLinkedBooking === 'function' ? window.SafewayLine.getLinkedBooking(b.ref) : null;
    return `<div class="line-quick-bar" data-line-quick-bar="${esc(options.key || 'booking')}" data-line-booking-id="${esc(b.id)}">
      <div class="line-quick-head">
        <span class="line-quick-title"><span class="line-quick-dot" aria-hidden="true"></span>LINE OA · สั่งงานด่วน</span>
        ${linked && linked.statusUrl ? `<a class="line-quick-link" href="${esc(linked.statusUrl)}" target="_blank" rel="noopener noreferrer">สถานะออนไลน์ · ${esc(linked.serverRef || b.ref)} ↗</a>` : ''}
      </div>
      <div class="line-quick-actions">
        ${keys.filter((key) => b.contractSignedAt || !key.startsWith('send_')).map((k) => `<button type="button" class="btn btn-sm ${LINE_QUICK_ACTIONS[k].primary ? 'btn-gold' : 'line-btn-soft'}" data-line-booking-action="${k}" data-booking-id="${esc(b.id)}">${esc(LINE_QUICK_ACTIONS[k].label)}</button>`).join('')}
      </div>
      <p class="line-quick-result" data-line-quick-result role="status" hidden></p>
    </div>`;
  }

  function setLineQuickResult(bar, text, tone) {
    const node = bar ? bar.querySelector('[data-line-quick-result]') : null;
    if (!node) return;
    node.hidden = !text;
    node.className = 'line-quick-result' + (tone ? ' is-' + tone : '');
    node.textContent = text || '';
  }

  async function runLineBookingAction(btn) {
    if (!btn || btn.disabled) return;
    const actionKey = btn.getAttribute('data-line-booking-action') || '';
    const def = LINE_QUICK_ACTIONS[actionKey];
    if (!def) return;
    const bar = btn.closest('.line-quick-bar');
    const bookingId = btn.getAttribute('data-booking-id') || (bar && bar.getAttribute('data-line-booking-id')) || state.openBookingId || state.doc.bookingId;
    const booking = bookingById(bookingId);
    if (!booking) { setLineQuickResult(bar, 'ไม่พบรายการจองนี้ในเครื่อง', 'error'); return; }
    if (!LineBridge || !LineBridge.enabled) {
      setLineQuickResult(bar, 'โหมดพรีวิวในเครื่อง: ปุ่ม LINE OA จะส่งคำสั่งจริงเมื่อเชื่อมต่อเซิร์ฟเวอร์ (เปิดผ่านเว็บ HTTPS หรือระบุ ?api=)', 'info');
      toast('โหมดพรีวิว: ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์ LINE OA');
      return;
    }
    if (!LineBridge.hasAdminKey()) {
      setLineQuickResult(bar, 'ต้องใส่ Admin API Key ในแท็บ “LINE OA” ก่อนส่งคำสั่งเข้า LINE', 'warn');
      toast('กรุณาใส่ Admin API Key ในแท็บ LINE OA ก่อน');
      return;
    }
    const linked = typeof LineBridge.getLinkedBooking === 'function' ? LineBridge.getLinkedBooking(booking.ref) : null;
    if (actionKey === 'handover' && handoverPhotosFor(booking).length < 1) {
      focusHandoverSection('กรุณาถ่ายหรือแนบรูปสภาพรถอย่างน้อย 1 รูปในกล่องส่งมอบรถด้านล่างก่อนยืนยัน');
      return;
    }
    const target = booking.serverRef || (linked && linked.serverRef) || booking.ref;
    const original = btn.textContent;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = 'กำลังส่งคำสั่ง…';
    setLineQuickResult(bar, 'กำลังส่งคำสั่งไปยังเซิร์ฟเวอร์ LINE OA…', 'info');
    let res;
    try { res = await LineBridge.bookingAction(target, def.payload()); }
    catch (error) { res = { ok: false, offline: true, error: 'เรียกเซิร์ฟเวอร์ LINE ไม่สำเร็จ' }; }
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    btn.textContent = original;
    if (res && res.ok) {
      const items = Array.isArray(res.notifications) ? res.notifications : [];
      const sent = items.filter((n) => n && n.ok !== false && !n.skipped).length;
      const base = String(res.adminReplyText || '').trim() || def.done;
      const extra = [];
      if (res.document && res.document.docNo) extra.push((res.created ? 'ออกเอกสาร ' : 'ใช้เอกสารเดิม ') + res.document.docNo + ' ฉบับที่ ' + (res.document.version || 1));
      if (sent > 0) extra.push('ส่งแจ้งเตือน LINE แล้ว ' + sent + ' รายการ');
      else if (res.notified === false || (res.booking && !res.booking.lineUserId)) extra.push('ลูกค้ายังไม่ได้ผูก LINE — บันทึกสถานะในระบบแล้ว');
      const resultText = base + (extra.length ? ' · ' + extra.join(' · ') : '');
      if (res.booking && typeof res.booking === 'object') {
        const updated = mergeWorkerBooking(res.booking, booking);
        updateBootstrapBooking(res.booking);
        try { Store.save(state.db); } catch (error) { /* the updated booking still renders from memory */ }
        renderAll();
        if (updated) {
          renderBookingDetail(updated.id);
          const bookingBar = el.bookingBody ? el.bookingBody.querySelector('.line-quick-bar[data-line-quick-bar="booking"]') : null;
          if (bookingBar) setLineQuickResult(bookingBar, resultText, 'success');
          if (el.docDialog && el.docDialog.open && state.doc.bookingId === updated.id) {
            renderDocDialog();
            const docBar = el.docBody ? el.docBody.querySelector('.line-quick-bar[data-line-quick-bar="doc"]') : null;
            if (docBar) setLineQuickResult(docBar, resultText, 'success');
          }
        } else {
          setLineQuickResult(bar, resultText, 'success');
        }
      } else {
        setLineQuickResult(bar, resultText, 'success');
      }
      toast('LINE OA: ' + base);
    } else {
      let message = (res && res.error) || 'ส่งคำสั่งไม่สำเร็จ';
      if (res && res.status === 401) message = 'Admin API Key ไม่ถูกต้องหรือไม่มีสิทธิ์ — ตรวจสอบคีย์ในแท็บ LINE OA';
      else if (res && (res.offline || res.code === 'NETWORK_ERROR' || res.code === 'TIMEOUT')) message = 'เชื่อมต่อเซิร์ฟเวอร์ LINE ไม่ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง';
      setLineQuickResult(bar, message, 'error');
      toast('LINE OA: ' + message);
    }
  }

  /* ----- LINE hub HTML builders ----- */
  function lineConnectionCardHtml() {
    const enabled = Boolean(LineBridge && LineBridge.enabled);
    const hasKey = Boolean(LineBridge && LineBridge.hasAdminKey());
    const apiBase = LineBridge ? LineBridge.apiBase : '';
    const online = Boolean(LineBridge && LineBridge.online);
    return `<section class="line-hub-card line-connect-card" aria-labelledby="line-connect-title">
      <div class="line-connect-head">
        <div>
          <h3 id="line-connect-title">การเชื่อมต่อเซิร์ฟเวอร์ LINE OA</h3>
          <p>Worker API: <code>${esc(apiBase)}</code></p>
        </div>
        <div class="line-connect-pills">
          <span class="line-chip ${enabled ? (online ? 'is-ok' : 'is-warn') : 'is-muted'}" data-line-connection-pill>${enabled ? (online ? 'เชื่อมต่อเซิร์ฟเวอร์แล้ว' : 'เซิร์ฟเวอร์ยังไม่ตอบกลับ') : 'โหมดพรีวิวในเครื่อง'}</span>
          <span class="line-chip ${hasKey ? 'is-ok' : 'is-warn'}" data-line-auth-pill>${hasKey ? 'มี Admin API Key ในเซสชันนี้' : 'ยังไม่มี Admin API Key'}</span>
          ${lineState.lastSyncAt ? `<span class="line-chip is-muted">ซิงก์ล่าสุด ${esc(thaiDateTime(lineState.lastSyncAt))}</span>` : ''}
        </div>
      </div>
      ${enabled ? '' : `<div class="line-connect-offline"><span>ตอนนี้ยังไม่มีการยิงคำขอออกภายนอกเพื่อรักษาโหมดพรีวิวออฟไลน์ — เมื่อพร้อมเชื่อม Worker จริงกดปุ่มนี้ได้เลย</span><button type="button" class="btn btn-outline-navy btn-sm" data-line-action="connect">เชื่อมต่อเซิร์ฟเวอร์ LINE</button></div>`}
      <form id="line-auth-form" class="line-auth-form" novalidate autocomplete="off">
        <label class="line-auth-field" for="line-admin-key"><span>Admin API Key ${hasKey ? '(บันทึกไว้แล้ว — พิมพ์ใหม่เพื่อเปลี่ยน)' : ''}</span>
          <input id="line-admin-key" name="adminKey" type="password" autocomplete="new-password" spellcheck="false" placeholder="${hasKey ? '•••••••••••• (บันทึกไว้ในเบราว์เซอร์นี้แล้ว)' : 'วาง Admin API Key จาก Worker Secrets (ADMIN_API_KEY)'}">
        </label>
        <label class="line-check"><input type="checkbox" name="remember" value="1"><span>จำคีย์ในเครื่องนี้ (localStorage) — ถ้าไม่ติ๊กจะเก็บเฉพาะแท็บนี้ (sessionStorage)</span></label>
        <div class="line-auth-actions">
          <button type="submit" class="btn btn-gold btn-sm" id="line-auth-submit">บันทึกคีย์ &amp; ซิงก์</button>
          ${hasKey ? '<button type="button" class="btn btn-outline-navy btn-sm" data-line-action="clear-key">ล้างคีย์ออกจากเบราว์เซอร์</button>' : ''}
        </div>
        <p class="line-hint">ไม่มีการฝังคีย์ในโค้ดและไม่แสดงคีย์กลับมา — คีย์ถูกส่งเป็น header <code>X-Admin-Key</code> ไปยัง Worker เท่านั้น</p>
      </form>
    </section>`;
  }

  function lineBotCardHtml() {
    const boot = lineState.bootstrap;
    const hasBoot = Boolean(boot);
    const bot = hasBoot && boot.botInfo && typeof boot.botInfo === 'object' ? boot.botInfo : {};
    const quota = hasBoot ? quotaInfo(boot.quota) : { limit: null, used: null, remaining: null, pct: 0 };
    const webhook = hasBoot && boot.webhook && typeof boot.webhook === 'object' ? boot.webhook : {};
    const settings = hasBoot && boot.settings && typeof boot.settings === 'object' ? boot.settings : null;
    const botName = hasBoot ? String(bot.displayName || 'Safeway Car Rentals') : 'ยังไม่ได้ซิงก์ข้อมูล LINE OA';
    const basicId = hasBoot ? String(bot.basicId || '—') : '—';
    const picture = hasBoot ? String(bot.pictureUrl || '') : '';
    const active = Boolean(webhook.active);
    const webhookLabel = !hasBoot ? 'ยังไม่ทราบสถานะ' : active ? 'เชื่อมต่อแล้ว · รับ event ปกติ' : (webhook.configured ? 'ยังไม่เปิดใช้งาน' : 'ยังไม่ได้ตั้งค่า');
    const webhookCls = !hasBoot ? 'is-muted' : active ? 'is-ok' : 'is-warn';
    const adminConfigured = Boolean(settings && settings.adminLineConfigured);
    const liffConfigured = Boolean(settings && settings.liffLoginConfigured);
    const fmtQuota = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('en-US'));
    return `<section class="admin-card line-bot-card" aria-labelledby="line-bot-title">
      <div class="admin-card-head">
        <h2 id="line-bot-title">สถานะ LINE OA สด</h2>
        ${hasBoot ? '<span class="line-chip is-ok">ข้อมูลจากเซิร์ฟเวอร์</span>' : '<span class="line-chip is-muted">ตัวอย่างในเครื่อง</span>'}
      </div>
      <div class="line-bot-identity">
        <div class="line-bot-avatar">${picture ? `<img src="${esc(picture)}" alt="">` : '<span>LINE</span>'}</div>
        <div class="line-bot-text">
          <strong data-line-bot-name>${esc(botName)}</strong>
          <span>Basic ID <b data-line-basic-id>${esc(basicId)}</b>${hasBoot && bot.premiumId ? ' · Premium ID ' + esc(String(bot.premiumId)) : ''}</span>
        </div>
      </div>
      <div class="line-quota">
        <div class="line-quota-head">
          <span>โควตาข้อความ Push (เดือนนี้)</span>
          <strong><span data-line-quota-used>${fmtQuota(quota.used)}</span> / <span data-line-quota-limit>${fmtQuota(quota.limit)}</span> ข้อความ</strong>
        </div>
        <div class="line-quota-track" role="progressbar" aria-label="การใช้โควตาข้อความ LINE" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${quota.pct}"><span id="line-quota-bar" style="width:${quota.pct}%"></span></div>
        <div class="line-quota-foot"><span>ใช้ไปแล้ว ${quota.pct}%</span><span>คงเหลือ <strong data-line-quota-remaining>${fmtQuota(quota.remaining)}</strong> ข้อความ</span></div>
      </div>
      <div class="line-status-list">
        <div><span>สถานะ Webhook</span><strong data-line-webhook-status class="${webhookCls}">${esc(webhookLabel)}</strong><small>${esc(hasBoot ? (webhook.endpoint || '—') : '—')}</small></div>
        <div><span>ผู้ดูแล LINE (Admin User IDs)</span><strong class="${!hasBoot ? 'is-muted' : adminConfigured ? 'is-ok' : 'is-warn'}">${!hasBoot ? '—' : adminConfigured ? 'ตั้งค่ารายชื่อแอดมินแล้ว' : 'ยังไม่ได้ตั้งค่า LINE_ADMIN_USER_IDS'}</strong></div>
        <div><span>LINE Login / LIFF</span><strong class="${!hasBoot ? 'is-muted' : liffConfigured ? 'is-ok' : 'is-warn'}">${!hasBoot ? '—' : liffConfigured ? 'ตั้งค่า LINE Login แล้ว' : 'ยังไม่ได้ตั้งค่า LINE_LOGIN_CHANNEL_ID'}</strong></div>
      </div>
      <div class="line-bot-actions">
        <button type="button" class="btn btn-outline-navy btn-sm" data-line-action="sync"${lineState.syncing ? ' disabled' : ''}>${lineState.syncing ? 'กำลังซิงก์…' : 'ซิงก์ข้อมูลจากเซิร์ฟเวอร์'}</button>
        <button type="button" class="btn btn-gold btn-sm" id="line-run-reminders" data-line-action="run-reminders"${lineState.remindersBusy ? ' disabled' : ''}>${lineState.remindersBusy ? 'กำลังรัน…' : 'รันแจ้งเตือน / สรุปรายวัน'}</button>
      </div>
    </section>`;
  }

  function lineSideCardHtml() {
    const boot = lineState.bootstrap;
    if (!boot) {
      return `<section class="admin-card line-guide-card" aria-labelledby="line-guide-title">
        <div class="admin-card-head"><h2 id="line-guide-title">เริ่มเชื่อมต่อ LINE OA ใน 3 ขั้น</h2><span class="line-chip is-muted">คู่มือย่อ</span></div>
        <ol class="line-guide-steps">
          <li><strong>ใส่ Admin API Key</strong><span>คีย์อยู่ใน Worker Secrets ชื่อ <code>ADMIN_API_KEY</code> — วางในช่องด้านบนแล้วกด “บันทึกคีย์ &amp; ซิงก์”</span></li>
          <li><strong>ซิงก์ข้อมูล LINE OA</strong><span>ระบบจะดึงชื่อบอท Basic ID โควตาข้อความ สถานะ Webhook ฐานลูกค้า และประวัติแจ้งเตือนล่าสุด</span></li>
          <li><strong>ทดสอบส่ง Flex &amp; ตั้งค่า</strong><span>กด “ส่งทดสอบเข้า LINE แอดมิน” ที่การ์ดใดก็ได้ และตั้งค่าบัญชีโอนเงิน/มัดจำ/ประกัน/LIFF ให้ตรงกับร้านก่อนเปิดใช้จริง</span></li>
        </ol>
        <p class="line-hint">ระหว่างออฟไลน์ แกลเลอรี Flex ด้านล่างยังแสดงจากชุดตัวอย่างในเครื่องได้ตามปกติ</p>
      </section>`;
    }
    const stats = boot.stats && typeof boot.stats === 'object' ? boot.stats : {};
    const customers = Array.isArray(boot.customers) ? boot.customers.length : 0;
    const logs = Array.isArray(boot.notificationLogs) ? boot.notificationLogs.length : 0;
    const tiles = [
      ['ผู้ติดตาม LINE OA', stats.totalFollowers ?? '—'],
      ['ฐานลูกค้า LINE ทั้งหมด', stats.totalCustomers ?? customers],
      ['คิวรออนุมัติ', stats.pending ?? '—'],
      ['รอตรวจสอบสลิป', stats.pendingSlips ?? '—'],
      ['ยืนยันแล้ว / รอรับรถ', stats.confirmed ?? '—'],
      ['เกินกำหนดคืนรถ', stats.overdue ?? '—'],
    ];
    return `<section class="admin-card line-stats-card" aria-labelledby="line-stats-title">
      <div class="admin-card-head"><h2 id="line-stats-title">ภาพรวมจากเซิร์ฟเวอร์</h2><span class="admin-muted">${logs} รายการแจ้งเตือนล่าสุด</span></div>
      <div class="line-stat-grid">
        ${tiles.map(([label, value]) => `<div class="line-stat"><span>${esc(label)}</span><strong>${esc(String(value))}</strong></div>`).join('')}
      </div>
      <div class="line-status-list line-status-list--compact">
        <div><span>วันที่สรุปฝั่งเซิร์ฟเวอร์</span><strong>${esc(String(stats.date || '—'))}</strong></div>
        <div><span>ผู้ติดตามในฐานลูกค้า</span><strong>${customers} คน</strong></div>
      </div>
    </section>`;
  }

  function lineCustomersCardHtml() {
    const boot = lineState.bootstrap;
    const rows = boot && Array.isArray(boot.customers)
      ? boot.customers.map((c) => ({
        displayName: c.displayName || c.name || 'สมาชิก LINE',
        pictureUrl: c.pictureUrl || '',
        lineUserId: c.lineUserId || '',
        phone: c.phone || '',
        email: c.email || '',
        isFollowing: Boolean(c.isFollowing),
        bookingCount: Number(c.bookingCount) || 0,
        updatedAt: c.lastSeenAt || c.lastFollowedAt || c.joinedAt || '',
      }))
      : localCustomerRows().map((c) => ({
        displayName: c.displayName,
        pictureUrl: '',
        lineUserId: '',
        phone: '',
        email: '',
        isFollowing: c.isFollowing,
        bookingCount: c.bookingCount,
        updatedAt: c.lastSeenAt || '',
        local: true,
      }));
    const isLive = Boolean(boot);
    return `<section class="admin-card line-table-card" aria-labelledby="line-customers-title">
      <div class="admin-card-head">
        <h2 id="line-customers-title">ฐานลูกค้า LINE OA</h2>
        <span class="line-chip ${isLive ? 'is-ok' : 'is-muted'}">${isLive ? rows.length + ' คนจากเซิร์ฟเวอร์' : 'ข้อมูลในเครื่อง (ยังไม่ซิงก์)'}</span>
      </div>
      ${rows.length ? `<div class="line-table-wrap"><table class="line-table">
        <thead><tr><th>ลูกค้า</th><th>สถานะติดตาม</th><th>จำนวนการจอง</th><th>อัปเดตล่าสุด</th></tr></thead>
        <tbody>${rows.map((c) => `<tr data-line-customer-row>
          <td><div class="line-cust-cell">${c.pictureUrl ? `<img class="line-cust-avatar" src="${esc(c.pictureUrl)}" alt="" loading="lazy">` : `<span class="line-cust-avatar line-cust-avatar--initial" aria-hidden="true">${esc(String(c.displayName || 'L').trim().slice(0, 1))}</span>`}<div><strong>${esc(c.displayName)}</strong><small>${c.local ? esc(c.phone || 'บันทึกจากหน้าเว็บในเครื่องนี้') : esc([c.phone, c.email].filter(Boolean).join(' · ') || maskUserId(c.lineUserId))}</small></div></div></td>
          <td>${c.isFollowing === true ? '<span class="line-chip is-ok">ติดตามอยู่</span>' : c.isFollowing === false ? '<span class="line-chip is-muted">เลิกติดตาม</span>' : '<span class="line-chip is-muted">ในเครื่อง</span>'}</td>
          <td><strong>${esc(String(c.bookingCount))}</strong> การจอง</td>
          <td>${esc(c.updatedAt ? thaiDateTime(c.updatedAt) : '—')}</td>
        </tr>`).join('')}</tbody>
      </table></div>` : '<div class="admin-empty"><strong>ยังไม่มีลูกค้า LINE OA ในระบบ</strong><p>เมื่อลูกค้าเพิ่มเพื่อน LINE OA หรือกดเปิดหน้าจองผ่าน LIFF/จองรถผ่าน LINE ระบบจะบันทึกรายชื่อไว้ที่นี่อัตโนมัติ รวมถึงลูกค้าเดิมที่ไม่ต้องบล็อกแล้วแอดใหม่</p></div>'}
    </section>`;
  }

  function lineServerBookingsCardHtml() {
    const boot = lineState.bootstrap;
    const list = boot && Array.isArray(boot.bookings) ? boot.bookings : [];
    if (!list.length) return '';
    const rows = list.map((b) => {
      const ref = String(b.ref || b.id || '');
      const customer = b.customer && typeof b.customer === 'object' ? b.customer : {};
      const customerName = customer.name || b.customerName || 'ไม่ระบุชื่อ';
      const vehicleName = b.vehicleName || (b.vehicle && b.vehicle.name) || b.preferredModel || '—';
      const pickup = b.pickupDate || b.pickup || '';
      const ret = b.returnDate || b.return || '';
      const dateText = Store.isIso(pickup)
        ? `${esc(thaiDate(pickup))}${b.pickupTime ? ' ' + esc(b.pickupTime) : ''} → ${esc(Store.isIso(ret) ? thaiDate(ret) : '—')}${b.returnTime ? ' ' + esc(b.returnTime) : ''}`
        : '—';
      return `<tr data-line-server-booking data-line-server-ref="${esc(ref)}">
        <td><strong>${esc(ref)}</strong>${b.invoiceNo ? `<small class="line-id-text">${esc(b.invoiceNo)}</small>` : ''}</td>
        <td><strong>${esc(customerName)}</strong>${customer.phone || b.customerPhone ? `<small class="line-id-text">${esc(customer.phone || b.customerPhone)}</small>` : ''}</td>
        <td>${esc(vehicleName)}</td>
        <td>${dateText}</td>
        <td>${statusBadge({ status: b.status })}</td>
        <td><button type="button" class="btn btn-gold btn-sm" data-line-open-booking="${esc(ref)}">เปิดจัดการ / ส่ง LINE</button></td>
      </tr>`;
    }).join('');
    return `<section class="admin-card line-table-card line-server-bookings" aria-labelledby="line-server-bookings-title" data-line-server-bookings>
      <div class="admin-card-head">
        <div>
          <h2 id="line-server-bookings-title">รายการจองออนไลน์จากเซิร์ฟเวอร์</h2>
          <p class="admin-muted">ซิงก์รายการจริงจาก Worker เข้า “กล่องจอง” แล้ว — กดปุ่มเดียวเพื่อเปิดจัดการและส่ง LINE</p>
        </div>
        <span class="line-chip is-ok">${list.length} รายการ</span>
      </div>
      <div class="line-table-wrap"><table class="line-table line-booking-table">
        <thead><tr><th>เลขจอง</th><th>ชื่อลูกค้า</th><th>รถ</th><th>วันที่</th><th>สถานะ</th><th>จัดการ</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
    </section>`;
  }

  function openLineServerBooking(idOrRef) {
    const key = String(idOrRef || '').trim();
    if (!key) return;
    const serverList = lineState.bootstrap && Array.isArray(lineState.bootstrap.bookings) ? lineState.bootstrap.bookings : [];
    const raw = serverList.find((b) => b && (String(b.ref) === key || String(b.id) === key));
    const local = raw ? mergeWorkerBooking(raw) : findBookingByRefOrId(key);
    if (raw) {
      try { Store.save(state.db); } catch (error) { /* keep the merged view in memory if storage is full */ }
      renderAll();
    }
    if (local) openBooking(local.id);
    else toast('ไม่พบรายการจอง ' + key + ' ในระบบ');
  }

  function lineGalleryCardHtml() {
    const catalog = ensureLineCatalog();
    const total = (catalog.templates || []).length;
    const source = lineState.catalogSource === 'live' ? 'ข้อมูลสดจาก Worker' : 'ชุดตัวอย่างในเครื่อง (ออฟไลน์)';
    return `<section class="admin-card line-gallery-card" aria-labelledby="line-flex-title">
      <div class="admin-card-head line-gallery-head">
        <div>
          <h2 id="line-flex-title">แกลเลอรีพรีวิว Flex Message พรีเมียม</h2>
          <p class="admin-muted">${catalog.logicalCount} แบบ · <span data-line-flex-count>${total}</span> การ์ด · แยกสีตามความสำคัญสำหรับแอดมิน · <span data-line-flex-source>${esc(source)}</span></p>
        </div>
        <span class="line-chip ${lineState.catalogSource === 'live' ? 'is-ok' : 'is-muted'}">${lineState.catalogSource === 'live' ? 'LIVE CATALOG' : 'LOCAL PREVIEW'}</span>
      </div>
      <div class="line-filter-bar" id="line-flex-filters" role="group" aria-label="ตัวกรองแกลเลอรี Flex"></div>
      <div class="line-flex-gallery" id="line-flex-gallery"></div>
    </section>`;
  }

  function lineLogsCardHtml() {
    const boot = lineState.bootstrap;
    const logs = boot && Array.isArray(boot.notificationLogs) ? boot.notificationLogs : [];
    const tone = (status) => {
      const s = String(status || '').toLowerCase();
      if (s === 'sent' || s === 'ok' || s === 'delivered') return { cls: 'is-ok', label: 'ส่งแล้ว' };
      if (s === 'failed' || s === 'error') return { cls: 'is-error', label: 'ไม่สำเร็จ' };
      if (s === 'skipped') return { cls: 'is-muted', label: 'ข้าม' };
      return { cls: 'is-warn', label: s || 'รอดำเนินการ' };
    };
    return `<section class="admin-card line-table-card" aria-labelledby="line-logs-title">
      <div class="admin-card-head">
        <h2 id="line-logs-title">ประวัติการแจ้งเตือน LINE ล่าสุด</h2>
        <span class="admin-muted">${boot ? logs.length + ' รายการล่าสุดจากเซิร์ฟเวอร์' : 'ยังไม่ได้ซิงก์ข้อมูล'}</span>
      </div>
      ${logs.length ? `<div class="line-table-wrap"><table class="line-table">
        <thead><tr><th>เวลา</th><th>แบบข้อความ Flex</th><th>ผู้รับ</th><th>สถานะ</th><th>รายละเอียด</th></tr></thead>
        <tbody>${logs.map((n) => {
          const t = tone(n.status);
          const title = catalogTitle(n.templateId) || n.templateId || '—';
          const recipient = (n.recipientType === 'admin' ? 'แอดมิน' : n.recipientType === 'customer' ? 'ลูกค้า' : (n.recipientType || '—')) + (n.recipientMasked ? ' · ' + n.recipientMasked : '');
          return `<tr data-line-log-row>
            <td>${esc(thaiDateTime(n.createdAt))}</td>
            <td><strong>${esc(title)}</strong><small class="line-id-text">${esc(n.templateId || '')}</small></td>
            <td>${esc(recipient)}</td>
            <td><span class="line-chip ${t.cls}">${esc(t.label)}</span></td>
            <td>${esc(n.detail || '—')}</td>
          </tr>`;
        }).join('')}</tbody>
      </table></div>` : `<div class="admin-empty"><strong>ยังไม่มีประวัติการแจ้งเตือนจากเซิร์ฟเวอร์</strong><p>${boot ? 'เมื่อมีการส่ง Flex แจ้งเตือนแอดมินหรือลูกค้า รายการจะแสดงที่นี่' : 'ใส่ Admin API Key แล้วกด “ซิงก์ข้อมูลจากเซิร์ฟเวอร์” เพื่อดูประวัติล่าสุด'}</p></div>`}
    </section>`;
  }

  function lineSettingsValues() {
    const boot = lineState.bootstrap;
    const server = boot && boot.settings && typeof boot.settings === 'object' ? boot.settings : null;
    const local = state.db.settings || {};
    if (server) {
      return {
        bankName: server.bankName || '',
        bankAccountNo: server.bankAccountNo || '',
        bankAccountName: server.bankAccountName || '',
        promptpayId: server.promptpayId || '',
        defaultBookingDeposit: server.defaultBookingDeposit ?? '',
        defaultInsuranceDeposit: server.defaultInsuranceDeposit ?? '',
        holdMinutes: server.holdMinutes ?? '',
        liffId: server.liffId || '',
        webBaseUrl: server.webBaseUrl || '',
        returnLocation: server.returnLocation || local.returnLocation || '',
        paymentNote: server.paymentNote || '',
        lineBasicId: server.lineBasicId || '',
        shopName: server.shopName || '',
        provincePricing: Store.normalizeProvincePricing(server.provincePricing || local.provincePricing),
      };
    }
    return {
      bankName: '',
      bankAccountNo: '',
      bankAccountName: '',
      promptpayId: '',
      defaultBookingDeposit: '',
      defaultInsuranceDeposit: local.defaultDeposit ?? '',
      holdMinutes: local.holdMinutes ?? '',
      liffId: '',
      webBaseUrl: '',
      returnLocation: local.returnLocation || '',
      paymentNote: local.paymentNote || '',
      lineBasicId: '',
      shopName: local.shopName || '',
      provincePricing: Store.normalizeProvincePricing(local.provincePricing),
    };
  }

  function lineSettingsCardHtml() {
    const v = lineSettingsValues();
    const connected = Boolean(LineBridge && LineBridge.enabled && LineBridge.hasAdminKey());
    return `<section class="admin-card line-settings-card" aria-labelledby="line-settings-title">
      <div class="admin-card-head">
        <div>
          <h2 id="line-settings-title">ตั้งค่าการโอนเงิน มัดจำ ประกันรถ และ LIFF</h2>
          <p class="admin-muted">บันทึกลงตาราง <code>settings</code> ของ Worker โดยตรง — ใช้ทั้งใน Flex ใบแจ้งหนี้/สัญญา และหน้าสถานะลูกค้า (ไม่เก็บ secret ที่นี่)</p>
        </div>
        <span class="line-chip ${connected ? 'is-ok' : 'is-warn'}">${connected ? 'พร้อมบันทึกขึ้นเซิร์ฟเวอร์' : 'ต้องซิงก์เซิร์ฟเวอร์ก่อน'}</span>
      </div>
      <form id="line-settings-form" class="admin-form line-settings-form" novalidate>
        <div class="admin-form-grid">
          <label class="admin-field"><span>ธนาคาร</span><input id="line-bank-name" name="bankName" type="text" maxlength="120" value="${esc(v.bankName)}" placeholder="เช่น ธนาคารกสิกรไทย"></label>
          <label class="admin-field"><span>เลขที่บัญชี</span><input id="line-bank-account" name="bankAccountNo" type="text" maxlength="100" value="${esc(v.bankAccountNo)}" placeholder="เช่น 123-4-56789-0"></label>
          <label class="admin-field"><span>ชื่อบัญชี</span><input id="line-bank-account-name" name="bankAccountName" type="text" maxlength="160" value="${esc(v.bankAccountName)}" placeholder="เช่น ชื่อ-นามสกุลเจ้าของบัญชี"></label>
          <label class="admin-field"><span>PromptPay</span><input id="line-promptpay" name="promptpayId" type="text" maxlength="100" value="${esc(v.promptpayId)}" placeholder="เช่น 0812345678 หรือเลขบัตรประชาชน"></label>
          <label class="admin-field"><span>ค่ามัดจำจองเริ่มต้น (บาท)</span><input id="line-booking-deposit" name="defaultBookingDeposit" type="number" min="0" step="1" inputmode="decimal" value="${esc(String(v.defaultBookingDeposit))}"></label>
          <label class="admin-field"><span>ค่าประกันรถเริ่มต้น (บาท)</span><input id="line-insurance-deposit" name="defaultInsuranceDeposit" type="number" min="0" step="1" inputmode="decimal" value="${esc(String(v.defaultInsuranceDeposit))}"></label>
          <label class="admin-field"><span>เวลากันคิว (นาที)</span><input id="line-hold-minutes" name="holdMinutes" type="number" min="1" step="1" inputmode="numeric" value="${esc(String(v.holdMinutes))}"></label>
          <label class="admin-field"><span>LIFF ID (ถ้าเปิดใช้ LINE Login)</span><input id="line-liff-id" name="liffId" type="text" maxlength="160" value="${esc(v.liffId)}" placeholder="เช่น 1234567890-AbCdEfGh"></label>
          <label class="admin-field admin-field--full"><span>URL หน้าเว็บลูกค้า (ใช้สร้างลิงก์ใน Flex)</span><input id="line-web-base-url" name="webBaseUrl" type="url" maxlength="500" value="${esc(v.webBaseUrl)}" placeholder="https://basssg.github.io/motion-car-rental-preview/safeway"></label>
          <label class="admin-field admin-field--full"><span>สถานที่คืนรถเริ่มต้น (แสดงในการ์ดรับรถและแจ้งเตือนคืนรถ)</span><input id="line-return-location" name="returnLocation" type="text" maxlength="400" value="${esc(v.returnLocation || '')}" placeholder="เช่น หน้าร้าน Safeway หรือจุดรับ-ส่งรถตามนัด"></label>
          <label class="admin-field admin-field--full"><span>หมายเหตุการโอนเงิน (แสดงใน Flex และหน้าสถานะ)</span><textarea id="line-payment-note" name="paymentNote" rows="2" maxlength="800">${esc(v.paymentNote || '')}</textarea></label>
        </div>
        <p class="line-form-msg" id="line-settings-msg" role="status" hidden></p>
        <div class="admin-form-actions">
          <button type="submit" class="btn btn-gold" id="line-settings-submit">บันทึกการตั้งค่าขึ้นเซิร์ฟเวอร์</button>
          <span class="line-hint">คีย์ลับ LINE ทั้งหมดอยู่ใน Worker Secrets เท่านั้น — ฟอร์มนี้ไม่รับหรือเก็บ token/secret</span>
        </div>
      </form>
    </section>`;
  }

  function lineProvincePricingCardHtml() {
    const v = lineSettingsValues();
    const connected = Boolean(LineBridge && LineBridge.enabled && LineBridge.hasAdminKey());
    return `<section class="admin-card line-settings-card line-province-card" aria-labelledby="line-province-title">
      <div class="admin-card-head">
        <div>
          <h2 id="line-province-title">ราคาตามจังหวัดปลายทาง (ใช้กับเว็บจองและ Worker จริง)</h2>
          <p class="admin-muted">กรุงเทพฯ และปริมณฑลใช้ตัวคูณเดียวกัน · ต่างจังหวัดแยกตัวคูณรายจังหวัด — บันทึกลง <code>settings.province_pricing</code> ของ Worker เมื่อลูกค้าจอง ระบบจะคิดค่าเช่าจากราคารถ × ตัวคูณจังหวัดนั้นทันที</p>
        </div>
        <span class="line-chip ${connected ? 'is-ok' : 'is-warn'}">${connected ? 'พร้อมบันทึกขึ้นเซิร์ฟเวอร์' : 'ต้องซิงก์เซิร์ฟเวอร์ก่อน'}</span>
      </div>
      <form id="line-province-form" class="admin-form line-settings-form" novalidate>
        ${provincePricingEditorHtml(v.provincePricing)}
        <p class="line-form-msg" id="line-province-msg" role="status" hidden></p>
        <div class="admin-form-actions">
          <button type="submit" class="btn btn-gold" id="line-province-submit">บันทึกราคาตามจังหวัดขึ้นเซิร์ฟเวอร์</button>
          <span class="line-hint">ค่าเริ่มต้นเป็นราคาตัวอย่างแยกตามภาค — ตรวจราคาจริงกับร้านก่อนเปิดรับจอง</span>
        </div>
      </form>
    </section>`;
  }

  function flexCardHtml(tpl) {
    if (!tpl || typeof tpl !== 'object') return '';
    const id = esc(tpl.id || '');
    const code = esc(tpl.designCode || '');
    const audience = tpl.audience === 'admin' ? 'admin' : 'customer';
    const title = tpl.title || tpl.id || '';
    const sample = tpl.sampleFlex && typeof tpl.sampleFlex === 'object'
      ? tpl.sampleFlex
      : { type: 'flex', altText: title, contents: { type: 'bubble', body: { type: 'box', layout: 'vertical', contents: [{ type: 'text', text: title, size: 'md', color: '#08182C', weight: 'bold', wrap: true }] } } };
    const altText = String(sample.altText || title);
    const result = lineState.actionResult[tpl.id];
    return `<article class="flex-card" data-flex-card data-flex-id="${id}" data-audience="${audience}" data-design-code="${code}">
      <header class="flex-card-head">
        <div class="flex-card-tags"><span class="flex-code">${code}</span><span class="flex-aud ${audience === 'admin' ? 'is-admin' : 'is-customer'}">${audience === 'admin' ? 'ฝั่งแอดมิน' : 'ฝั่งลูกค้า'}</span></div>
        <h3>${esc(title)}</h3>
        <p>${esc(tpl.description || '')}</p>
      </header>
      <div class="line-chat-mock" aria-label="ตัวอย่างข้อความ LINE: ${esc(title)}">
        <div class="line-chat-head"><span class="line-chat-avatar" aria-hidden="true">S</span><span class="line-chat-name">Safeway Car Rentals</span><span class="line-chat-badge">LINE OA</span></div>
        <div class="line-chat-body">${renderFlexContents(sample.contents || sample)}</div>
        <p class="line-chat-alt"><span>altText</span>${esc(altText)}</p>
      </div>
      <div class="flex-card-actions">
        <button type="button" class="btn btn-gold btn-sm" data-line-test-flex="${id}">ส่งทดสอบเข้า LINE แอดมิน</button>
        <button type="button" class="btn btn-outline-navy btn-sm" data-line-json-toggle="${id}" aria-expanded="false" aria-controls="flex-json-${id}">ดู Flex JSON</button>
      </div>
      <p class="flex-card-result${result ? ' is-' + result.tone : ''}" data-result-for="${id}" role="status"${result ? '' : ' hidden'}>${esc(result ? result.text : '')}</p>
      <pre class="flex-json" id="flex-json-${id}" hidden>${esc(JSON.stringify(sample, null, 2))}</pre>
    </article>`;
  }

  function renderFlexGallery() {
    const wrap = $('#line-flex-gallery');
    if (!wrap) return;
    const catalog = ensureLineCatalog();
    const list = Array.isArray(catalog.templates) ? catalog.templates : [];
    const counts = {
      all: list.length,
      admin: list.filter((t) => t.audience === 'admin').length,
      customer: list.filter((t) => t.audience === 'customer').length,
    };
    const filters = $('#line-flex-filters');
    if (filters) {
      const defs = [['all', 'ทั้งหมด'], ['admin', 'ฝั่งแอดมิน'], ['customer', 'ฝั่งลูกค้า C1–C11']];
      filters.innerHTML = defs.map(([key, label]) => `<button type="button" class="line-filter-btn${lineState.filter === key ? ' is-active' : ''}" data-line-filter="${key}" aria-pressed="${lineState.filter === key ? 'true' : 'false'}">${label} <b>${counts[key]}</b></button>`).join('');
    }
    const visible = lineState.filter === 'all' ? list : list.filter((t) => t.audience === lineState.filter);
    wrap.innerHTML = visible.length ? visible.map((tpl) => flexCardHtml(tpl)).join('') : '<div class="admin-empty"><strong>ไม่พบแบบ Flex ในหมวดนี้</strong><p>ลองเลือกตัวกรอง “ทั้งหมด” อีกครั้ง</p></div>';
  }

  function renderLineHub() {
    const rootNode = $('#line-hub-root');
    if (!rootNode) return;
    ensureLineCatalog();
    const headSync = $('#line-sync-btn');
    if (headSync) headSync.disabled = Boolean(lineState.syncing);
    const msg = lineState.message;
    const tone = lineState.messageTone || 'info';
    rootNode.innerHTML = `<div class="line-hub">
      <div class="line-hub-message is-${esc(tone)}" id="line-hub-message" role="status"${msg ? '' : ' hidden'}>${esc(msg)}</div>
      ${lineConnectionCardHtml()}
      <div class="line-oa-grid">
        ${lineBotCardHtml()}
        ${lineSideCardHtml()}
      </div>
      ${lineServerBookingsCardHtml()}
      ${lineCustomersCardHtml()}
      ${lineGalleryCardHtml()}
      ${lineLogsCardHtml()}
      ${lineSettingsCardHtml()}
      ${lineProvincePricingCardHtml()}
    </div>`;
    renderFlexGallery();
  }

  function maybeAutoSyncLineHub() {
    if (!state.publicConfig && !state.publicFleetLoading) void syncPublicFleet();
    if (!LineBridge || !LineBridge.enabled) return;
    if (lineState.syncing || lineState.bootstrap || lineState.autoSyncStarted) return;
    lineState.autoSyncStarted = true;
    if (LineBridge.hasAdminKey()) {
      void syncLineHub({ manual: false });
      return;
    }
    // If the admin is already logged into LINE LIFF in this browser, silently exchange for live data.
    Promise.resolve(LineBridge.ready).then(() => {
      if (!LineBridge.hasAdminKey() && !lineState.bootstrap) {
        void handleLineAdminLogin(false);
      }
    }).catch(() => {});
  }

  async function syncLineHub(options = {}) {
    if (lineState.syncing) return;
    if (!LineBridge || !LineBridge.enabled) {
      lineState.message = 'โหมดพรีวิวในเครื่อง: ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์ LINE — กด “เชื่อมต่อเซิร์ฟเวอร์ LINE” หรือเปิดผ่านเว็บ HTTPS เพื่อซิงก์ข้อมูลจริง';
      lineState.messageTone = 'info';
      renderLineHub();
      return;
    }
    if (!LineBridge.hasAdminKey()) {
      lineState.authRequired = true;
      lineState.message = 'กรุณาใส่ Admin API Key แล้วกด “บันทึกคีย์ & ซิงก์” เพื่อดึงข้อมูล LINE OA จากเซิร์ฟเวอร์';
      lineState.messageTone = 'warn';
      renderLineHub();
      const input = $('#line-admin-key');
      if (input) { try { input.focus(); } catch (error) {} }
      return;
    }
    lineState.syncing = true;
    lineState.authRequired = false;
    lineState.message = options.manual ? 'กำลังซิงก์ข้อมูลจากเซิร์ฟเวอร์…' : '';
    lineState.messageTone = 'info';
    renderLineHub();
    let bootstrapRes;
    let catalogRes;
    try {
      [bootstrapRes, catalogRes] = await Promise.all([LineBridge.bootstrap(), LineBridge.flexCatalog()]);
    } catch (error) {
      bootstrapRes = { ok: false, offline: true, error: 'เรียกเซิร์ฟเวอร์ LINE ไม่สำเร็จ' };
      catalogRes = null;
    }
    lineState.syncing = false;
    if (bootstrapRes && bootstrapRes.ok) {
      lineState.bootstrap = bootstrapRes;
      lineState.lastSyncAt = new Date().toISOString();
      lineState.authRequired = false;
      if (bootstrapRes.currentAdmin && LineBridge.saveAdminProfile) {
        LineBridge.saveAdminProfile(bootstrapRes.currentAdmin);
      }
      const merged = mergeBootstrapData(bootstrapRes);
      lineState.message = 'ซิงก์ข้อมูล LINE OA ล่าสุดแล้ว' + (merged.bookings ? ' · รายการจองจากเซิร์ฟเวอร์ ' + merged.bookings + ' รายการ' : '');
      lineState.messageTone = 'success';
    } else if (bootstrapRes && bootstrapRes.status === 401) {
      lineState.authRequired = true;
      lineState.bootstrap = null;
      lineState.message = 'Admin API Key ไม่ถูกต้องหรือสิทธิ์ถูกเพิกถอน — กรุณายืนยันตัวตนด้วย LINE หรือตรวจรหัสผู้ดูแลใหม่';
      lineState.messageTone = 'error';
    } else {
      lineState.message = (bootstrapRes && bootstrapRes.error) || 'ซิงก์ข้อมูลไม่สำเร็จ';
      lineState.messageTone = 'error';
    }
    if (catalogRes && catalogRes.ok && Array.isArray(catalogRes.templates) && catalogRes.templates.length) {
      lineState.catalog = {
        logicalCount: catalogRes.logicalCount || 21,
        templateCount: catalogRes.templateCount || catalogRes.templates.length,
        templates: catalogRes.templates,
      };
      lineState.catalogSource = 'live';
    } else {
      ensureLineCatalog();
    }
    if (state.started) renderAll(); else renderLineHub();
    if (state.pendingDeepLinkRef) {
      const wanted = state.pendingDeepLinkRef;
      const found = findBookingByRefOrId(wanted);
      if (found) {
        state.pendingDeepLinkRef = '';
        openBooking(found.id);
      } else if (bootstrapRes && bootstrapRes.ok) {
        state.pendingDeepLinkRef = '';
        toast('ไม่พบรายการจอง ' + wanted + ' บนเซิร์ฟเวอร์ LINE — ตรวจสอบเลขจองอีกครั้ง');
      }
    } else if (el.bookingDialog && el.bookingDialog.open && state.openBookingId) {
      renderBookingDetail(state.openBookingId);
    }
    if (el.docDialog && el.docDialog.open && state.doc.bookingId) renderDocDialog();
    if (lineState.message && !options.fromGate) toast(lineState.message);
    return Boolean(bootstrapRes && bootstrapRes.ok);
  }

  async function handleLineAuthSubmit(form) {
    if (!form) return;
    const input = form.elements.adminKey;
    const key = String(input && input.value || '').trim();
    const remember = Boolean(form.elements.remember && form.elements.remember.checked);
    const isGateForm = form.id === 'gate-key-form';
    if (!LineBridge) return;
    if (!key) {
      lineState.message = 'กรุณาวาง Admin API Key ก่อนบันทึก';
      lineState.messageTone = 'error';
      if (isGateForm) lockAdminGate('prompt', lineState.message);
      else renderLineHub();
      return;
    }
    LineBridge.setAdminKey(key, remember);
    if (input) input.value = ''; // never keep the raw key in the DOM
    if (isGateForm) lockAdminGate('checking');
    const ok = await syncLineHub({ manual: true, fromGate: isGateForm });
    if (isGateForm) {
      if (ok && isLiveConnected()) {
        unlockAdminApp();
        toast('ยืนยันสิทธิ์ผู้ดูแลเรียบร้อยแล้ว');
      } else {
        LineBridge.clearAdminKey();
        lockAdminGate('prompt', lineState.message || 'รหัสผู้ดูแล (Admin API Key) ไม่ถูกต้อง');
      }
      return;
    }
    lineState.message = ok ? 'ยืนยันรหัสและซิงก์ข้อมูลแล้ว' : (lineState.message || 'รหัสผู้ดูแลไม่ถูกต้อง');
    lineState.messageTone = ok ? 'success' : 'error';
    renderLineHub();
  }

  async function handleLineProvinceSettingsSubmit(form) {
    if (!form) return;
    const msg = $('#line-province-msg');
    const setMsg = (text, isError) => {
      if (!msg) return;
      msg.hidden = !text;
      msg.textContent = text || '';
      msg.className = 'line-form-msg ' + (isError ? 'is-error' : 'is-success');
    };
    if (!LineBridge || !LineBridge.enabled) { setMsg('ต้องเชื่อมต่อเซิร์ฟเวอร์ LINE OA ก่อนบันทึกราคาตามจังหวัด', true); return; }
    if (!LineBridge.hasAdminKey()) { setMsg('กรุณาใส่ Admin API Key แล้วซิงก์ข้อมูลก่อนบันทึกราคาตามจังหวัด', true); return; }
    const checked = collectProvincePricingFromForm(form);
    if (!checked.ok) { setMsg(checked.error || 'ข้อมูลราคาตามจังหวัดไม่ถูกต้อง', true); return; }
    const submitBtn = $('#line-province-submit');
    if (submitBtn) { submitBtn.disabled = true; submitBtn.setAttribute('aria-busy', 'true'); submitBtn.textContent = 'กำลังบันทึก…'; }
    const res = await LineBridge.updateSettings({ provincePricing: checked.pricing });
    if (submitBtn) { submitBtn.disabled = false; submitBtn.removeAttribute('aria-busy'); submitBtn.textContent = 'บันทึกราคาตามจังหวัดขึ้นเซิร์ฟเวอร์'; }
    if (res && res.ok) {
      const saved = Store.normalizeProvincePricing(res.settings && res.settings.provincePricing ? res.settings.provincePricing : checked.pricing);
      if (lineState.bootstrap) {
        lineState.bootstrap.settings = { ...(lineState.bootstrap.settings || {}), ...(res.settings || {}), provincePricing: saved };
      }
      try {
        state.db = reloadDbFromStore();
        state.db.settings = Object.assign(Store.defaultSettings(), state.db.settings || {});
        state.db.settings.provincePricing = saved;
        Store.save(state.db);
      } catch (error) { /* local preview sync is best-effort */ }
      lineState.message = 'บันทึกราคาตามจังหวัดปลายทางขึ้นเซิร์ฟเวอร์แล้ว — เว็บจองและ Worker ใช้ราคาชุดนี้';
      lineState.messageTone = 'success';
      renderLineHub();
      toast('บันทึกราคาตามจังหวัดขึ้นเซิร์ฟเวอร์แล้ว');
    } else {
      let message = (res && res.error) || 'บันทึกราคาตามจังหวัดไม่สำเร็จ';
      if (res && res.status === 401) message = 'Admin API Key ไม่ถูกต้องหรือไม่มีสิทธิ์';
      setMsg(message, true);
      toast(message);
    }
  }

  async function handleLineSettingsSubmit(form) {
    if (!form) return;
    const msg = $('#line-settings-msg');
    const setMsg = (text, isError) => {
      if (!msg) return;
      msg.hidden = !text;
      msg.textContent = text || '';
      msg.className = 'line-form-msg ' + (isError ? 'is-error' : 'is-success');
    };
    const val = (name) => (form.elements[name] ? String(form.elements[name].value || '').trim() : '');
    if (!LineBridge || !LineBridge.enabled) { setMsg('ต้องเชื่อมต่อเซิร์ฟเวอร์ LINE OA ก่อนบันทึกการตั้งค่า', true); return; }
    if (!LineBridge.hasAdminKey()) { setMsg('กรุณาใส่ Admin API Key แล้วซิงก์ข้อมูลก่อนบันทึกการตั้งค่า', true); return; }
    const deposit = Number(val('defaultBookingDeposit') || 0);
    const insurance = Number(val('defaultInsuranceDeposit') || 0);
    const hold = Number(val('holdMinutes') || 0);
    const webBaseUrl = val('webBaseUrl');
    if (!Number.isFinite(deposit) || deposit < 0) { setMsg('ค่ามัดจำจองเริ่มต้นต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป', true); return; }
    if (!Number.isFinite(insurance) || insurance < 0) { setMsg('ค่าประกันรถเริ่มต้นต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป', true); return; }
    if (!Number.isInteger(hold) || hold < 1 || hold > 10080) { setMsg('เวลากันคิวต้องเป็นจำนวนเต็มตั้งแต่ 1 ถึง 10,080 นาที', true); return; }
    if (webBaseUrl && !/^https?:\/\/[^\s]+$/i.test(webBaseUrl)) { setMsg('URL หน้าเว็บลูกค้าต้องขึ้นต้นด้วย http:// หรือ https://', true); return; }
    const payload = {
      bankName: val('bankName'),
      bankAccountNo: val('bankAccountNo'),
      bankAccountName: val('bankAccountName'),
      promptpayId: val('promptpayId'),
      paymentNote: val('paymentNote'),
      defaultBookingDeposit: deposit,
      defaultInsuranceDeposit: insurance,
      holdMinutes: hold,
      liffId: val('liffId'),
      webBaseUrl,
      returnLocation: val('returnLocation'),
    };
    const submitBtn = $('#line-settings-submit');
    if (submitBtn) { submitBtn.disabled = true; submitBtn.setAttribute('aria-busy', 'true'); submitBtn.textContent = 'กำลังบันทึก…'; }
    const res = await LineBridge.updateSettings(payload);
    if (submitBtn) { submitBtn.disabled = false; submitBtn.removeAttribute('aria-busy'); submitBtn.textContent = 'บันทึกการตั้งค่าขึ้นเซิร์ฟเวอร์'; }
    if (res && res.ok) {
      if (lineState.bootstrap) {
        lineState.bootstrap.settings = { ...(lineState.bootstrap.settings || {}), ...(res.settings || {}), ...payload };
      }
      lineState.message = 'บันทึกการตั้งค่าการโอนเงิน/มัดจำ/ประกัน/LIFF ขึ้นเซิร์ฟเวอร์แล้ว';
      lineState.messageTone = 'success';
      renderLineHub();
      toast('บันทึกการตั้งค่าลงเซิร์ฟเวอร์แล้ว');
    } else {
      let message = (res && res.error) || 'บันทึกการตั้งค่าไม่สำเร็จ';
      if (res && res.status === 401) message = 'Admin API Key ไม่ถูกต้องหรือไม่มีสิทธิ์';
      setMsg(message, true);
      toast(message);
    }
  }

  async function handleLineTestFlex(btn) {
    if (!btn || btn.disabled) return;
    const templateId = btn.getAttribute('data-line-test-flex') || '';
    const card = btn.closest('[data-flex-card]');
    const resultNode = card ? card.querySelector('[data-result-for]') : null;
    const setInline = (text, tone) => {
      lineState.actionResult[templateId] = { text, tone };
      if (resultNode) {
        resultNode.hidden = !text;
        resultNode.className = 'flex-card-result' + (tone ? ' is-' + tone : '');
        resultNode.textContent = text || '';
      }
    };
    if (!templateId) return;
    if (!LineBridge || !LineBridge.enabled) {
      const message = 'โหมดพรีวิวในเครื่อง: ต้องเชื่อมต่อเซิร์ฟเวอร์ LINE OA และบันทึก Admin API Key ก่อนจึงจะส่งทดสอบเข้า LINE แอดมินได้';
      setInline(message, 'info');
      toast(message);
      return;
    }
    if (!LineBridge.hasAdminKey()) {
      const message = 'กรุณาใส่ Admin API Key ด้านบนก่อนส่งข้อความทดสอบเข้า LINE แอดมิน';
      setInline(message, 'warn');
      toast(message);
      return;
    }
    const original = btn.textContent;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = 'กำลังส่ง…';
    setInline('กำลังส่งข้อความทดสอบเข้า LINE แอดมิน…', 'info');
    let res;
    try { res = await LineBridge.testFlex(templateId); }
    catch (error) { res = { ok: false, offline: true, error: 'เรียกเซิร์ฟเวอร์ LINE ไม่สำเร็จ' }; }
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    btn.textContent = original;
    const title = catalogTitle(templateId) || templateId;
    if (res && res.ok) {
      const message = 'ส่งข้อความทดสอบ “' + title + '” เข้า LINE แอดมินแล้ว (' + (res.sent || 0) + ' รายการ)';
      setInline(message, 'success');
      toast(message);
    } else {
      let message = (res && res.error) || 'ส่งข้อความทดสอบไม่สำเร็จ';
      if (res && res.status === 401) message = 'Admin API Key ไม่ถูกต้องหรือไม่มีสิทธิ์';
      setInline(message, 'error');
      toast(message);
    }
  }

  async function handleLineAction(btn) {
    const action = btn.getAttribute('data-line-action') || '';
    if (action === 'sync') { await syncLineHub({ manual: true }); return; }
    if (action === 'clear-key') {
      if (LineBridge) LineBridge.clearAdminKey();
      lineState.bootstrap = null;
      lineState.authRequired = false;
      lineState.message = 'ล้างคีย์ผู้ดูแลออกจากเบราว์เซอร์นี้แล้ว';
      lineState.messageTone = 'info';
      renderLineHub();
      toast('ล้าง Admin API Key ออกจากเบราว์เซอร์นี้แล้ว');
      return;
    }
    if (action === 'connect') {
      if (!LineBridge) return;
      lineState.message = 'กำลังเชื่อมต่อเซิร์ฟเวอร์ LINE…';
      lineState.messageTone = 'info';
      renderLineHub();
      const cfg = await LineBridge.connect();
      if (cfg && cfg.ok) {
        lineState.message = 'เชื่อมต่อเซิร์ฟเวอร์ LINE แล้ว';
        lineState.messageTone = 'success';
        renderLineHub();
        if (LineBridge.hasAdminKey()) void syncLineHub({ manual: false });
      } else {
        lineState.message = (cfg && cfg.error) || 'เชื่อมต่อเซิร์ฟเวอร์ LINE ไม่สำเร็จ';
        lineState.messageTone = 'error';
        renderLineHub();
      }
      return;
    }
    if (action === 'run-reminders') {
      if (lineState.remindersBusy) return;
      if (!LineBridge || !LineBridge.enabled) {
        lineState.message = 'โหมดพรีวิวในเครื่อง: ต้องเชื่อมต่อเซิร์ฟเวอร์ LINE OA ก่อนสั่งรันแจ้งเตือน/สรุปรายวัน';
        lineState.messageTone = 'info';
        renderLineHub();
        return;
      }
      if (!LineBridge.hasAdminKey()) {
        lineState.message = 'กรุณาใส่ Admin API Key ก่อนสั่งรันแจ้งเตือน/สรุปรายวัน';
        lineState.messageTone = 'warn';
        renderLineHub();
        return;
      }
      lineState.remindersBusy = true;
      lineState.message = 'กำลังรันสรุปรายวันและคำเตือน…';
      lineState.messageTone = 'info';
      renderLineHub();
      let res;
      try { res = await LineBridge.runReminders(); }
      catch (error) { res = { ok: false, offline: true, error: 'เรียกเซิร์ฟเวอร์ LINE ไม่สำเร็จ' }; }
      lineState.remindersBusy = false;
      if (res && res.ok) {
        const rem = res.reminders || {};
        const total = res.totalNotifications !== undefined ? res.totalNotifications : (Array.isArray(res.notifications) ? res.notifications.length : 0);
        lineState.message = 'รันแจ้งเตือนแล้ว · วันที่ ' + (res.date || '') + ' · เตือนรับรถ ' + (rem.pickup || 0) + ' · เตือนคืนรถ ' + (rem.return || 0) + ' · เกินกำหนด ' + (rem.overdue || 0) + ' · ส่งแล้ว ' + total + ' รายการ';
        lineState.messageTone = 'success';
      } else {
        let message = (res && res.error) || 'รันแจ้งเตือนไม่สำเร็จ';
        if (res && res.status === 401) message = 'Admin API Key ไม่ถูกต้องหรือไม่มีสิทธิ์';
        lineState.message = message;
        lineState.messageTone = 'error';
      }
      renderLineHub();
      toast(lineState.message);
    }
  }

  function toggleLineFlexJson(btn) {
    const id = btn.getAttribute('data-line-json-toggle') || '';
    const pre = document.getElementById('flex-json-' + id);
    if (!pre) return;
    const willShow = pre.hidden;
    pre.hidden = !willShow;
    btn.setAttribute('aria-expanded', String(willShow));
    btn.textContent = willShow ? 'ซ่อน Flex JSON' : 'ดู Flex JSON';
  }

  // ---------- EVENTS ----------
  // static clicks
  document.addEventListener('click', (event) => {
    const tabLink = event.target.closest('[data-admin-tab]');
    if (tabLink) {
      event.preventDefault();
      activateTab(tabLink.dataset.adminTab);
      return;
    }
    const tabTextLink = event.target.closest('[data-admin-tab-link]');
    if (tabTextLink) {
      event.preventDefault();
      activateTab(tabTextLink.dataset.adminTabLink, { preset: tabTextLink.dataset.filterPreset || '' });
      return;
    }
    const lineOpenBookingBtn = event.target.closest('[data-line-open-booking]');
    if (lineOpenBookingBtn) {
      event.preventDefault();
      openLineServerBooking(lineOpenBookingBtn.getAttribute('data-line-open-booking'));
      return;
    }
    const lineBookingBtn = event.target.closest('[data-line-booking-action]');
    if (lineBookingBtn) {
      event.preventDefault();
      void runLineBookingAction(lineBookingBtn);
      return;
    }
    const lineFilterBtn = event.target.closest('[data-line-filter]');
    if (lineFilterBtn) {
      event.preventDefault();
      lineState.filter = lineFilterBtn.getAttribute('data-line-filter') || 'all';
      renderFlexGallery();
      return;
    }
    const lineTestBtn = event.target.closest('[data-line-test-flex]');
    if (lineTestBtn) {
      event.preventDefault();
      void handleLineTestFlex(lineTestBtn);
      return;
    }
    const lineJsonBtn = event.target.closest('[data-line-json-toggle]');
    if (lineJsonBtn) {
      event.preventDefault();
      toggleLineFlexJson(lineJsonBtn);
      return;
    }
    const lineActionBtn = event.target.closest('[data-line-action]');
    if (lineActionBtn) {
      event.preventDefault();
      void handleLineAction(lineActionBtn);
      return;
    }
    const closeBtn = event.target.closest('[data-close-dialog]');
    if (closeBtn) {
      const dialog = closeBtn.closest('dialog');
      closeDialog(dialog);
      return;
    }
    const openConnectBtn = event.target.closest('[data-open-connect]');
    if (openConnectBtn) {
      event.preventDefault();
      openConnectDialog();
      return;
    }
    const bookingPill = event.target.closest('[data-booking-pill]');
    if (bookingPill) {
      state.filters.status = bookingPill.getAttribute('data-booking-pill') || 'all';
      syncFilterInputs();
      renderBookings();
      return;
    }
    const customerPill = event.target.closest('[data-customer-pill]');
    if (customerPill) {
      state.customerFilter = customerPill.getAttribute('data-customer-pill') || 'all';
      renderCustomers();
      return;
    }
    const openCustBtn = event.target.closest('[data-open-customer]');
    if (openCustBtn) {
      event.preventDefault();
      openCustomerProfile(openCustBtn.getAttribute('data-open-customer'));
      return;
    }
    const docPill = event.target.closest('[data-doc-pill]');
    if (docPill) {
      state.docFilter = docPill.getAttribute('data-doc-pill') || 'all';
      renderDocuments();
      return;
    }
    if (event.target.closest('#studio-menu-btn')) {
      setMobileDrawer(!(el.side && el.side.classList.contains('is-open')));
      return;
    }
    if (event.target.closest('#studio-side-close') || event.target === el.backdrop) {
      setMobileDrawer(false);
      return;
    }
    const imageTrigger = event.target.closest('[data-open-image-preview]');
    if (imageTrigger) {
      event.preventDefault();
      openImagePreview(
        imageTrigger.getAttribute('data-image-url') || imageTrigger.getAttribute('href') || '',
        imageTrigger.getAttribute('data-image-title') || 'ภาพเอกสารลูกค้า',
        imageTrigger.getAttribute('data-image-meta') || '',
      );
      return;
    }
    const action = event.target.closest('[data-action]');
    if (action) {
      const name = action.dataset.action;
      if (name === 'open-manual') openManualDialog({});
      else if (name === 'open-vehicle') openVehicleDialog('');
      else if (name === 'clear-booking-filters') { state.filters = { q: '', status: 'all', source: 'all', sort: 'newest' }; syncFilterInputs(); renderBookings(); }
      else if (name === 'toggle-alerts') { state.alertsExpanded = !state.alertsExpanded; renderOverview(); }
      else if (name === 'line-admin-login') { void handleLineAdminLogin(true); }
      else if (name === 'switch-line-account') { void handleSwitchLineAccount(); }
      else if (name === 'refresh-roles') { void loadAdminRoles(true); }
      else if (name === 'sync-now') { void syncLineHub({ manual: true }); }
      else if (name === 'disconnect-live') {
        if (LineBridge && typeof LineBridge.logoutLine === 'function') LineBridge.logoutLine();
        else if (LineBridge) LineBridge.clearAdminKey();
        lineState.bootstrap = null;
        lineState.authRequired = true;
        lineState.autoSyncStarted = false;
        state.roles = { loading: false, loaded: false, error: '', data: null, search: '' };
        if (el.connectDialog && el.connectDialog.open) closeDialog(el.connectDialog);
        lockAdminGate('prompt', 'ออกจากระบบผู้ดูแลเรียบร้อยแล้ว');
        toast('ออกจากระบบผู้ดูแลแล้ว');
      }
      return;
    }
    const appointBtn = event.target.closest('[data-role-appoint]');
    if (appointBtn) {
      void handleAppointAdmin(appointBtn.dataset.roleAppoint, appointBtn.dataset.roleName || '');
      return;
    }
    const revokeBtn = event.target.closest('[data-role-revoke]');
    if (revokeBtn) {
      void handleRevokeAdmin(revokeBtn.dataset.roleRevoke, revokeBtn.dataset.roleName || '');
      return;
    }
    const transferBtn = event.target.closest('[data-role-transfer]');
    if (transferBtn) {
      void handleTransferSuperAdmin(transferBtn.dataset.roleTransfer, transferBtn.dataset.roleName || '');
      return;
    }
    const kpi = event.target.closest('[data-kpi-tab]');
    if (kpi) {
      activateTab(kpi.dataset.kpiTab, { preset: kpi.dataset.kpiPreset || '' });
      return;
    }
    const bookingTrigger = event.target.closest('[data-open-booking]');
    if (bookingTrigger) {
      event.preventDefault();
      openBooking(bookingTrigger.dataset.openBooking);
      return;
    }
    const docTrigger = event.target.closest('[data-open-doc]');
    if (docTrigger) {
      event.preventDefault();
      openDoc(docTrigger.dataset.docBooking, docTrigger.dataset.openDoc);
      return;
    }
    const editBookingTrigger = event.target.closest('[data-edit-booking]');
    if (editBookingTrigger) {
      event.preventDefault();
      const id = editBookingTrigger.dataset.editBooking;
      closeDialog(el.bookingDialog);
      openManualDialog({ bookingId: id, reopenDetail: true });
      return;
    }
    const handoverAngleBtn = event.target.closest('[data-handover-angle]');
    if (handoverAngleBtn) {
      event.preventDefault();
      const capInput = $('#handover-caption-input', el.bookingBody);
      if (capInput) {
        capInput.value = handoverAngleBtn.getAttribute('data-handover-angle') || '';
        capInput.focus();
      }
      return;
    }
    const delHandoverPhotoBtn = event.target.closest('[data-delete-handover-photo]');
    if (delHandoverPhotoBtn) {
      event.preventDefault();
      void handleDeleteHandoverPhoto(delHandoverPhotoBtn.getAttribute('data-delete-handover-photo') || '');
      return;
    }
    const statusTrigger = event.target.closest('[data-status-action]');
    if (statusTrigger) {
      event.preventDefault();
      const nextAct = statusTrigger.dataset.statusAction;
      const curBooking = bookingById(state.openBookingId);
      if (nextAct === 'picked_up' && curBooking && curBooking.serverSynced && handoverPhotosFor(curBooking).length < 1) {
        focusHandoverSection('กรุณาถ่ายหรือแนบรูปสภาพรถอย่างน้อย 1 รูปในกล่องส่งมอบรถด้านล่างก่อนยืนยัน');
        return;
      }
      setBookingStatus(state.openBookingId, nextAct);
      return;
    }
    const depositToggle = event.target.closest('[data-deposit-toggle]');
    if (depositToggle) {
      const b = bookingById(state.openBookingId);
      if (!b) return;
      const showErr = (msg) => { showBookingActionMsg(msg, 'danger'); toast(msg); };
      if (b.depositStatus === 'returned') return showErr('คืนเงินประกันแล้ว — ไม่บันทึกซ้ำ');
      if (!['returned', 'closed', 'cancelled'].includes(b.status)) return showErr('ยังคืนเงินประกันไม่ได้: ต้องบันทึกคืนรถก่อน');
      if (b.status !== 'cancelled' && Store.calcTotals(b).balance > 0) return showErr(`ยังคืนเงินประกันไม่ได้: ยังมียอดค่าเช่าค้าง ${money(Store.calcTotals(b).balance)} บาท`);
      if (!(Number(b.depositAmount) > 0)) return showErr('รายการนี้ไม่มีเงินประกันให้คืน');
      const now = Store.nowIso();
      const backup = JSON.parse(JSON.stringify(state.db));
      b.depositStatus = 'returned';
      b.depositRefunds = Array.isArray(b.depositRefunds) ? b.depositRefunds : [];
      b.depositRefunds.push({ id: 'refund-' + Date.now().toString(36), at: now, amount: Number(b.depositAmount) || 0, note: 'คืนเงินประกันให้ลูกค้าแล้ว' });
      b.depositReturnedAt = now;
      b.updatedAt = now;
      b.history = b.history || [];
      b.history.push({ at: now, type: 'deposit', label: `คืนเงินประกันให้ลูกค้าแล้ว ${money(b.depositAmount)} บาท` });
      Store.logActivity(state.db, { at: now, type: 'deposit', bookingId: b.id, label: `${b.ref}: คืนเงินประกัน ${money(b.depositAmount)} บาท` });
      if (!Store.save(state.db)) {
        state.db = backup;
        renderAll();
        renderBookingDetail(b.id);
        const node = $('.booking-action-msg', el.bookingBody);
        if (node) { node.className = 'booking-action-msg is-error'; node.textContent = 'บันทึกคืนเงินประกันไม่สำเร็จ: พื้นที่จัดเก็บเต็มหรือถูกปิด'; node.hidden = false; }
        toast('บันทึกคืนเงินประกันไม่สำเร็จ');
        return;
      }
      renderAll();
      renderBookingDetail(b.id);
      toast('บันทึกคืนเงินประกันแล้ว (บันทึกครั้งเดียว ไม่นับซ้ำ)');
      return;
    }
    const editVehicleBtn = event.target.closest('[data-edit-vehicle]');
    if (editVehicleBtn) { openVehicleDialog(editVehicleBtn.dataset.editVehicle); return; }
    const deleteVehicleBtn = event.target.closest('[data-delete-vehicle]');
    if (deleteVehicleBtn) { deleteVehicle(deleteVehicleBtn.dataset.deleteVehicle); return; }
    const toggleClosure = event.target.closest('[data-toggle-closure]');
    if (toggleClosure) {
      const vid = toggleClosure.dataset.toggleClosure;
      state.closureVehicleId = state.closureVehicleId === vid ? '' : vid;
      renderFleet();
      if (state.closureVehicleId) {
        const form = el.app.querySelector(`[data-closure-form="${CSS.escape(vid)}"]`);
        const first = form && form.querySelector('input[name="from"]');
        if (first) { try { first.focus(); } catch (error) {} }
      }
      return;
    }
    const removeClosure = event.target.closest('[data-remove-closure]');
    if (removeClosure) {
      const vid = removeClosure.dataset.closureVehicle;
      const cid = removeClosure.dataset.removeClosure;
      const backup = JSON.parse(JSON.stringify(state.db));
      if (!Store.removeMaintenance(state.db, vid, cid)) return;
      Store.logActivity(state.db, { type: 'vehicle', label: `ลบช่วงปิดซ่อมรถ ${vehicleLabel(vid) || vid}` });
      if (!Store.save(state.db)) {
        state.db = backup;
        renderAll();
        toast('ลบช่วงปิดซ่อมไม่สำเร็จ');
        return;
      }
      renderAll();
      toast('ลบช่วงปิดซ่อมแล้ว');
      return;
    }
    const weekDay = event.target.closest('[data-week-day]');
    if (weekDay) {
      state.calMonth = weekDay.dataset.weekDay.slice(0, 7);
      activateTab('calendar');
      return;
    }
    const calCell = event.target.closest('[data-cal-day]');
    if (calCell) {
      const dayIso = calCell.dataset.calDay;
      if (dayIso < Store.todayIso()) {
        toast('จองไม่ได้: วันที่ผ่านมาแล้ว (ห้ามจองย้อนหลัง)');
        return;
      }
      const calVeh = getVehicle(calCell.dataset.calVehicle);
      const dayStart = Store.toBangkokMs(dayIso, '00:00');
      const dayEnd = dayStart + 86400000;
      const closedAllDay = calVeh && Store.vehicleClosures(calVeh).some((c) => c.range.start <= dayStart && c.range.end >= dayEnd);
      if (calVeh && calVeh.status !== 'ready') {
        toast(`จองไม่ได้: ${calVeh.name} อยู่ในสถานะ ${VEHICLE_STATUS_LABEL[calVeh.status] || calVeh.status}`);
        return;
      }
      if (closedAllDay) {
        toast(`จองไม่ได้: ${calVeh.name} ปิดซ่อม/พักรถในวันนี้ — เลือกวันอื่นหรือรถคันอื่น`);
        return;
      }
      openManualDialog({ prefill: { pickup: dayIso, vehicleId: calCell.dataset.calVehicle } });
      return;
    }
    const calBtn = event.target.closest('[data-cal]');
    if (calBtn) {
      const step = calBtn.dataset.cal;
      if (step === 'today') state.calMonth = Store.todayIso().slice(0, 7);
      else {
        const [y, m] = state.calMonth.split('-').map(Number);
        const d = new Date(Date.UTC(y, m - 1 + (step === 'next' ? 1 : -1), 1));
        state.calMonth = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      }
      renderCalendar();
      return;
    }
    const docSwitch = event.target.closest('[data-doc-type]');
    if (docSwitch) {
      const nextType = docSwitch.dataset.docType === 'contract' ? 'contract' : 'invoice';
      const b = bookingById(state.doc.bookingId);
      state.doc.type = nextType;
      const versions = b ? docVersions(b, nextType) : [];
      state.doc.versionId = versions.length ? versions[versions.length - 1].id : '';
      renderDocDialog();
      return;
    }
    const docVersionBtn = event.target.closest('[data-doc-version]');
    if (docVersionBtn) {
      state.doc.versionId = docVersionBtn.dataset.docVersion || '';
      renderDocDialog();
      return;
    }
    const issueNewBtn = event.target.closest('[data-issue-new-doc]');
    if (issueNewBtn && !issueNewBtn.closest('#doc-reissue-form')) {
      const b = bookingById(state.doc.bookingId);
      if (!b) return;
      const version = issueDocVersion(b.id, state.doc.type, '');
      if (version) { state.doc.versionId = version.id; renderDocDialog(); toast('ออกเอกสารฉบับที่ ' + version.version + ' แล้ว'); }
      return;
    }
    if (event.target.closest('#doc-print')) { printDoc(); return; }
    if (event.target.closest('#doc-download')) { downloadDoc(); return; }
    if (event.target.closest('#export-xlsx')) { exportXlsx(); return; }
    if (event.target.closest('#export-csv')) { exportCsv(); return; }
    if (event.target.closest('#btn-export-json')) { exportJson(); return; }
    if (event.target.closest('#btn-clear-demo')) {
      askConfirm({ title: 'ล้างข้อมูลตัวอย่าง?', message: 'รายการจองและรถที่ติดป้าย “ตัวอย่าง” จะถูกลบออก ส่วนข้อมูลที่เพิ่มเองยังอยู่', okLabel: 'ล้างข้อมูลตัวอย่าง', danger: true }).then((ok) => {
        if (!ok) return;
        Store.clearDemo(state.db);
        state.db = reloadDbFromStore();
        renderAll();
        toast('ล้างข้อมูลตัวอย่างแล้ว');
      });
      return;
    }
    if (event.target.closest('#btn-reset-demo')) {
      askConfirm({ title: 'โหลดข้อมูลตัวอย่างเริ่มต้น?', message: 'ข้อมูลปัจจุบันทั้งหมดในเบราว์เซอร์นี้จะถูกแทนที่ด้วยชุดตัวอย่างเริ่มต้น', okLabel: 'โหลดตัวอย่างใหม่', danger: true }).then((ok) => {
        if (!ok) return;
        state.db = Store.resetDemo();
        if (state.publicConfig) applyPublicConfigToDb(state.db, state.publicConfig);
        renderAll();
        toast('โหลดข้อมูลตัวอย่างเริ่มต้นแล้ว');
      });
      return;
    }
    if (event.target.closest('#btn-clear-all')) {
      askConfirm({ title: 'ล้างข้อมูลทั้งหมด?', message: 'การจอง ประวัติ และรถที่เพิ่มเองทั้งหมดจะถูกลบ (เก็บตั้งค่าร้านและรถเริ่มต้น)', okLabel: 'ลบข้อมูลทั้งหมด', danger: true }).then((ok) => {
        if (!ok) return;
        state.db = Store.clearAll();
        renderAll();
        toast('ล้างข้อมูลทั้งหมดแล้ว');
      });
      return;
    }
    // backdrop click closes dialogs
    if (event.target instanceof HTMLDialogElement && event.target.classList.contains('admin-dialog') && event.target.open) {
      closeDialog(event.target);
    }
  });

  // filters
  const searchInput = $('#booking-search');
  if (searchInput) searchInput.addEventListener('input', () => { state.filters.q = searchInput.value; renderBookings(); });
  ['booking-status:status', 'booking-source:source', 'booking-sort:sort'].forEach((pair) => {
    const [id, key] = pair.split(':');
    const node = document.getElementById(id);
    if (node) node.addEventListener('change', () => { state.filters[key] = node.value; renderBookings(); });
  });
  const clearBtn = $('#booking-clear');
  if (clearBtn) clearBtn.addEventListener('click', () => { state.filters = { q: '', status: 'all', source: 'all', sort: 'newest' }; syncFilterInputs(); renderBookings(); });
  const monthInput = $('#report-month');
  if (monthInput) monthInput.addEventListener('change', () => {
    state.reportMonth = /^\d{4}-\d{2}$/.test(monthInput.value) ? monthInput.value : Store.todayIso().slice(0, 7);
    renderReports();
  });
  // Settings controls are re-rendered with the panel, so file import is handled by delegation below.
  document.addEventListener('change', (event) => {
    if (event.target && event.target.closest && event.target.closest('#settings-form')) {
      writeDraft(DRAFT.settings, formValues(event.target.closest('#settings-form')));
    }
    if (!event.target || event.target.id !== 'import-json') return;
    const input = event.target;
    importJsonFile(input.files && input.files[0]);
    try { input.value = ''; } catch (error) {}
  });

  // forms (delegated from dialog bodies / settings)
  document.addEventListener('input', (event) => {
    if (!event.target || !event.target.closest) return;
    const sf = event.target.closest('#settings-form');
    if (sf) writeDraft(DRAFT.settings, formValues(sf));
  });
  el.manualBody.addEventListener('input', (event) => {
    const form = event.target.closest('#manual-form');
    if (!form) return;
    if (event.target.name === 'units') event.target.dataset.edited = '1';
    const err = $('#manual-error', form); if (err) err.hidden = true;
    refreshManualSummary(form);
    persistManualDraft(form);
  });
  el.manualBody.addEventListener('change', (event) => {
    const form = event.target.closest('#manual-form');
    if (!form) return;
    const name = event.target.name;
    if (name === 'vehicleId' || name === 'type' || name === 'destinationProvince') {
      const v = getVehicle(form.elements.vehicleId.value);
      const type = form.elements.type.value === 'monthly' ? 'monthly' : 'daily';
      const provinceCode = form.elements.destinationProvince ? form.elements.destinationProvince.value : 'bangkok';
      // Always refresh or clear the rate so an old daily/monthly/province price never lingers.
      const rate = vehicleRateFor(v, type, provinceCode);
      form.elements.rate.value = String(rate);
    }
    if (name === 'pickup') {
      const pick = event.target.value;
      if (Store.isIso(pick)) {
        const ret = form.elements.return;
        if (!Store.isIso(ret.value) || ret.value <= pick) ret.value = Store.addDays(pick, 1);
      }
    }
    const err = $('#manual-error', form); if (err) err.hidden = true;
    refreshManualSummary(form);
    persistManualDraft(form);
  });
  el.manualBody.addEventListener('submit', (event) => {
    if (event.target.id !== 'manual-form') return;
    event.preventDefault();
    submitManualForm(event.target);
  });
  el.vehicleBody.addEventListener('submit', (event) => {
    if (event.target.id !== 'vehicle-form') return;
    event.preventDefault();
    submitVehicleForm(event.target);
  });
  el.vehicleBody.addEventListener('input', () => { const err = $('#vehicle-error', el.vehicleBody); if (err) err.hidden = true; });

  el.bookingBody.addEventListener('input', (event) => {
    if (!state.openBookingId || !event.target || !event.target.closest) return;
    const payForm = event.target.closest('#booking-pay-form');
    if (payForm) {
      writeDraft(DRAFT.payment + ':' + state.openBookingId, {
        paid: payForm.elements.paid ? payForm.elements.paid.value : '',
        method: payForm.elements.method ? payForm.elements.method.value : '',
        note: payForm.elements.paymentNote ? payForm.elements.paymentNote.value : '',
      });
    }
    const noteForm = event.target.closest('#booking-note-form');
    if (noteForm) writeDraft(DRAFT.note + ':' + state.openBookingId, noteForm.elements.adminNote ? noteForm.elements.adminNote.value : '');
  });

  el.bookingBody.addEventListener('submit', (event) => {
    if (event.target.matches('[data-booking-operation]')) {
      event.preventDefault();
      void submitBookingOperation(event.target);
      return;
    }
    if (event.target.id === 'lessor-sign-form') {
      event.preventDefault();
      void submitLessorSignature(event.target);
      return;
    }
    if (event.target.id === 'booking-pay-form') {
      event.preventDefault();
      const b = bookingById(state.openBookingId);
      if (!b) return;
      const amount = Store.round2(Math.max(0, Number(event.target.elements.paid.value) || 0));
      const method = event.target.elements.method.value || '';
      const note = String(event.target.elements.paymentNote.value || '').trim();
      const t = Store.calcTotals(b);
      if (!(amount > 0)) return showBookingActionMsg('กรุณากรอกยอดรับชำระครั้งนี้มากกว่า 0 บาท', 'danger');
      if (t.balance <= 0) return showBookingActionMsg('ไม่มียอดค้างชำระ — ไม่บันทึกเพิ่ม', 'danger');
      if (amount > t.balance + 0.009) return showBookingActionMsg(`ยอดรับชำระเกินยอดคงเหลือ (${money(t.balance)} บาท)`, 'danger');
      if (['cancelled'].includes(b.status)) return showBookingActionMsg('รายการยกเลิกแล้ว — บันทึกชำระไม่ได้', 'danger');
      const backup = JSON.parse(JSON.stringify(state.db));
      const now = Store.nowIso();
      b.payments = Array.isArray(b.payments) ? b.payments : [];
      const seq = b.payments.length + 1;
      b.payments.push({ id: 'pay-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5), at: now, amount, method, note, kind: 'rent' });
      b.paymentMethod = method;
      b.paymentNote = note;
      b.paidAmount = Store.calcTotals(b).paid;
      b.updatedAt = now;
      b.history = b.history || [];
      b.history.push({ at: now, type: 'payment', label: `รับชำระงวดที่ ${seq} ${money(amount)} บาท${method ? ' (' + (METHOD_LABEL[method] || method) + ')' : ''}` });
      Store.logActivity(state.db, { at: now, type: 'payment', bookingId: b.id, label: `${b.ref}: รับชำระงวดที่ ${seq} ${money(amount)} บาท` });
      if (!Store.save(state.db)) {
        state.db = backup;
        renderAll();
        renderBookingDetail(b.id);
        const msgNode = $('.booking-action-msg', el.bookingBody);
        if (msgNode) { msgNode.className = 'booking-action-msg is-error'; msgNode.textContent = 'บันทึกการชำระไม่สำเร็จ: พื้นที่จัดเก็บเต็มหรือถูกปิด — งวดเดิมยังอยู่'; msgNode.hidden = false; }
        toast('บันทึกการชำระไม่สำเร็จ');
        return;
      }
      writeDraft(DRAFT.payment + ':' + b.id, null);
      renderAll();
      renderBookingDetail(b.id);
      toast(`บันทึกชำระงวดที่ ${seq} · ${money(amount)} บาทแล้ว`);
      return;
    }
    if (event.target.id === 'booking-note-form') {
      event.preventDefault();
      const b = bookingById(state.openBookingId);
      if (!b) return;
      const backup = JSON.parse(JSON.stringify(state.db));
      const now = Store.nowIso();
      b.adminNote = String(event.target.elements.adminNote.value || '').trim().slice(0, 500);
      b.updatedAt = now;
      if (!Store.save(state.db)) {
        state.db = backup;
        renderAll();
        renderBookingDetail(b.id);
        const msgNode = $('.booking-action-msg', el.bookingBody);
        if (msgNode) { msgNode.className = 'booking-action-msg is-error'; msgNode.textContent = 'บันทึกโน้ตไม่สำเร็จ — ข้อความยังอยู่ในช่อง'; msgNode.hidden = false; }
        toast('บันทึกโน้ตไม่สำเร็จ');
        return;
      }
      writeDraft(DRAFT.note + ':' + b.id, null);
      renderAll();
      renderBookingDetail(b.id);
      toast('บันทึกโน้ตภายในแล้ว');
    }
  });

  document.addEventListener('submit', (event) => {
    if (event.target.id === 'line-auth-form' || event.target.id === 'studio-key-form' || event.target.id === 'gate-key-form') {
      event.preventDefault();
      void handleLineAuthSubmit(event.target);
      return;
    }
    if (event.target.id === 'manual-appoint-form') {
      event.preventDefault();
      const uid = String(event.target.elements.lineUserId && event.target.elements.lineUserId.value || '').trim();
      const displayName = String(event.target.elements.displayName && event.target.elements.displayName.value || '').trim();
      if (!/^U[0-9a-zA-Z_-]{10,40}$/.test(uid)) {
        toast('LINE User ID ไม่ถูกต้อง (ต้องขึ้นต้นด้วย U และยาวอย่างน้อย 11 ตัวอักษร)');
        return;
      }
      void handleAppointAdmin(uid, displayName);
      return;
    }
    if (event.target.id === 'line-settings-form') {
      event.preventDefault();
      void handleLineSettingsSubmit(event.target);
      return;
    }
    if (event.target.id === 'line-province-form') {
      event.preventDefault();
      void handleLineProvinceSettingsSubmit(event.target);
      return;
    }
    if (event.target.id === 'settings-form') {
      event.preventDefault();
      submitSettingsForm(event.target);
      return;
    }
    if (event.target.id === 'doc-reissue-form') {
      event.preventDefault();
      const b = bookingById(state.doc.bookingId);
      if (!b) return;
      const types = state.doc.type === 'contract' ? 'contract' : 'invoice';
      const reasonInput = event.target.elements.reason;
      const reason = String(reasonInput && reasonInput.value || '').trim() || 'แก้ไขข้อมูลหลังออกเอกสาร';
      const version = issueDocVersion(b.id, types, reason);
      if (!version) return;
      state.doc.versionId = version.id;
      renderDocDialog();
      toast(`ออกเอกสารฉบับที่ ${version.version} แล้ว · ฉบับเดิมยังเปิดได้`);
      return;
    }
    const closureForm = event.target.closest && event.target.closest('[data-closure-form]');
    if (closureForm) {
      event.preventDefault();
      const vid = closureForm.dataset.closureForm;
      const err = closureForm.querySelector('[data-closure-error]');
      const fail = (msg) => { if (err) { err.textContent = msg; err.hidden = false; } toast(msg); };
      const from = closureForm.elements.from.value;
      const to = closureForm.elements.to.value;
      const fromTime = closureForm.elements.fromTime.value;
      const toTime = closureForm.elements.toTime.value;
      if (!Store.isIso(from) || !Store.isIso(to)) return fail('กรุณาเลือกวันที่เริ่มและสิ้นสุดช่วงปิดซ่อม');
      if (to < from) return fail('วันที่สิ้นสุดต้องไม่ก่อนวันที่เริ่ม');
      const draftClosure = { from, fromTime, to, toTime, reason: String(closureForm.elements.reason.value || '').trim() };
      const range = Store.closureInterval(draftClosure);
      if (!range) return fail('ช่วงเวลาปิดซ่อมไม่ถูกต้อง หรือสิ้นสุดไม่หลังเริ่มต้น');
      if (Store.todayIso() > to) return fail('ไม่สามารถเพิ่มช่วงปิดซ่อมย้อนหลังได้');
      const conflicts = Store.closureConflictsFor(state.db, vid, draftClosure);
      if (conflicts.length) {
        return fail(`เพิ่มช่วงปิดซ่อมไม่ได้: ทับคิวยืนยัน/กันคิว/กำลังเช่าที่มีอยู่ — ${conflicts.map((o) => conflictSummaryText(o)).join(', ')} · เลือกช่วงเวลาอื่นหรือยกเลิก/เลื่อนคิวก่อน`);
      }
      const backup = JSON.parse(JSON.stringify(state.db));
      const added = Store.addMaintenance(state.db, vid, draftClosure);
      if (!added) { state.db = backup; return fail('เพิ่มช่วงปิดซ่อมไม่สำเร็จ: ทับคิวที่มีอยู่หรือช่วงเวลาไม่ถูกต้อง'); }
      Store.logActivity(state.db, { type: 'vehicle', label: `เพิ่มช่วงปิดซ่อมรถ ${vehicleLabel(vid) || vid}: ${from} → ${to}${draftClosure.reason ? ' · ' + draftClosure.reason : ''}` });
      if (!Store.save(state.db)) { state.db = backup; renderAll(); return fail('บันทึกช่วงปิดซ่อมไม่สำเร็จ: พื้นที่จัดเก็บเต็มหรือถูกปิด'); }
      state.closureVehicleId = '';
      renderAll();
      toast('เพิ่มช่วงปิดซ่อมแล้ว — ช่วงนั้นจะจองไม่ได้');
      return;
    }
  });

  el.confirmOk.addEventListener('click', () => finishConfirm(true));
  el.confirmCancel.addEventListener('click', () => finishConfirm(false));
  el.confirmDialog.addEventListener('cancel', (event) => { event.preventDefault(); finishConfirm(false); });
  el.confirmDialog.addEventListener('click', (event) => { if (event.target === el.confirmDialog) finishConfirm(false); });
  [el.bookingDialog, el.manualDialog, el.vehicleDialog, el.docDialog, el.imageDialog, el.connectDialog, el.customerDialog].forEach((dialog) => {
    if (!dialog) return;
    dialog.addEventListener('click', (event) => { if (event.target === dialog) closeDialog(dialog); });
  });

  document.addEventListener('input', (event) => {
    if (event.target.id === 'admin-candidate-search') {
      state.roles.search = event.target.value || '';
      renderAdmins();
    } else if (event.target.id === 'customers-search') {
      state.customerQuery = event.target.value || '';
      renderCustomers();
    } else if (event.target.id === 'doc-search') {
      state.docQuery = event.target.value || '';
      renderDocuments();
    } else if (event.target.id === 'studio-global-search') {
      const val = event.target.value || '';
      if (state.tab === 'customers') {
        state.customerQuery = val;
        const cIn = $('#customers-search');
        if (cIn) cIn.value = val;
        renderCustomers();
      } else {
        state.filters.q = val;
        if (state.tab !== 'bookings' && val.trim().length >= 2) activateTab('bookings');
        else { syncFilterInputs(); renderBookings(); }
      }
    }
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'studio-toggle-demo') {
      state.showDemoInLive = Boolean(event.target.checked);
      renderAll();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      const card = event.target.closest && event.target.closest('.studio-booking-card[data-open-booking]');
      if (card) {
        event.preventDefault();
        openBooking(card.dataset.openBooking);
      }
    }
  });
  if (el.bookingDialog) {
    el.bookingDialog.addEventListener('close', () => teardownLessorPad());
    el.bookingDialog.addEventListener('change', (event) => {
      const photoInput = event.target && event.target.closest ? event.target.closest('[data-handover-photo-input]') : null;
      if (photoInput) void handleHandoverPhotoUpload(photoInput);
    });
    el.bookingDialog.addEventListener('submit', (event) => {
      const form = event.target;
      if (form && form.id === 'booking-handover-form') {
        event.preventDefault();
        void handleConfirmHandoverForm(form);
      }
    });
  }
  if (el.imageDialog) {
    el.imageDialog.addEventListener('close', () => {
      if (!el.imageDialog.open) clearImagePreview();
    });
    el.imageDialog.addEventListener('cancel', () => {
      window.setTimeout(() => { if (el.imageDialog && !el.imageDialog.open) clearImagePreview(); }, 0);
    });
  }

  // tab links inside content are handled by the document click delegate; external hash changes:
  window.addEventListener('hashchange', () => {
    const tab = currentHashTab();
    if (tab && tab !== state.tab) applyTab(tab, true);
  });

  // Store updates from another tab (e.g. a customer submits the booking page while Admin is open)
  window.addEventListener('storage', (event) => {
    if (event.key === Store.DB_KEY) {
      state.db = reloadDbFromStore();
      renderAll();
      if (el.bookingDialog.open && state.openBookingId) renderBookingDetail(state.openBookingId);
      if (el.docDialog.open && state.doc.bookingId) renderDocDialog();
    }
  });
  window.addEventListener('safeway:db-changed', () => {
    state.db = reloadDbFromStore();
    renderAll();
    if (el.bookingDialog.open && state.openBookingId) renderBookingDetail(state.openBookingId);
  });

  document.addEventListener('safeway:admin-unauthorized', () => {
    if (state.auth.verified) {
      if (LineBridge) LineBridge.clearAdminKey();
      lineState.bootstrap = null;
      state.roles = { loading: false, loaded: false, error: '', data: null, search: '' };
      lockAdminGate('prompt', 'สิทธิ์ผู้ดูแลของคุณหมดอายุหรือถูกเพิกถอน กรุณายืนยันตัวตนด้วย LINE ใหม่อีกครั้ง');
    }
  });
  // Release expired holds even when the page stays open on the same screen.
  window.setInterval(() => {
    if (!state.auth.verified || !state.started) return;
    if (!Store.expireHolds(state.db, Date.now())) return;
    if (Store.save(state.db)) {
      renderAll();
      if (el.bookingDialog.open && state.openBookingId) renderBookingDetail(state.openBookingId);
    } else {
      state.db = reloadDbFromStore();
      renderAll();
    }
  }, 1000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.auth.verified) {
      state.db = reloadDbFromStore();
      renderAll();
    }
  });

  // Strict server-verified Admin boot: never unlock via localStorage['safeway-role'].
  void bootAdminAuth();
})();
