/* Safeway Car Rentals v8 · Customer booking status portal (status.html)
 * One page: status stepper, itemized finance + bank/PromptPay copy, slip upload with canvas
 * compression, A4 documents, online contract signing and timeline. Works with the Worker API
 * (`?ref=...&t=...`) or in a clearly-labelled local demo mode when opened without parameters.
 */
(() => {
  'use strict';

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const Line = window.SafewayLine || null;

  const esc = (value) => String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  function clean(value, fallback = '') {
    if (value === null || value === undefined) return fallback;
    const s = String(value).trim();
    if (!s || /^(undefined|null|NaN)$/i.test(s)) return fallback;
    return s;
  }
  function num(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }
  function round2(value) {
    return Math.round((num(value) + Number.EPSILON) * 100) / 100;
  }

  const fmtDate = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
  const fmtDateLong = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  const fmtDateTime = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const isoBkk = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' });
  const timeBkk = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false });
  const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

  function todayBangkok() {
    const parts = Object.fromEntries(isoBkk.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    return [parts.year, parts.month, parts.day].join('-');
  }
  function nowBangkokTime() {
    const parts = Object.fromEntries(timeBkk.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    return (parts.hour === '24' ? '00' : parts.hour) + ':' + parts.minute;
  }
  function isIsoDate(value) {
    if (!ISO_DATE.test(value || '')) return false;
    const d = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
  }
  function addDays(iso, days) {
    const d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }
  function thaiDate(iso) {
    if (!isIsoDate(String(iso || '').slice(0, 10))) return '—';
    return fmtDate.format(new Date(String(iso).slice(0, 10) + 'T00:00:00Z'));
  }
  function thaiDateLong(iso) {
    if (!isIsoDate(String(iso || '').slice(0, 10))) return '—';
    return fmtDateLong.format(new Date(String(iso).slice(0, 10) + 'T00:00:00Z'));
  }
  function thaiDateTime(value) {
    if (!value) return '—';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '—' : fmtDateTime.format(d);
  }
  function formatMoney(value) {
    const n = round2(value);
    const hasFraction = Math.abs(n - Math.round(n)) > 1e-9;
    return n.toLocaleString('en-US', { minimumFractionDigits: hasFraction ? 2 : 0, maximumFractionDigits: 2 });
  }
  function baht(value) {
    return formatMoney(value) + ' บาท';
  }
  function plainAmount(value) {
    return String(round2(value));
  }

  const METHOD_LABEL = {
    bank_transfer: 'โอนผ่านธนาคาร',
    promptpay: 'พร้อมเพย์ (PromptPay)',
    mobile_banking: 'โมบายแบงก์กิ้ง',
    line_image: 'ส่งรูปสลิปทาง LINE',
    counter: 'เคาน์เตอร์ธนาคาร',
    other: 'อื่น ๆ',
  };
  const PAYMENT_KIND_LABEL = {
    booking_deposit: 'ค่ามัดจำจอง',
    rental: 'ค่าเช่า',
    insurance_deposit: 'ค่าประกันรถ',
    refund: 'คืนเงินประกัน',
    other: 'รายการอื่น',
  };
  const ACTOR_LABEL = { customer: 'ลูกค้า', admin: 'ร้าน', system: 'ระบบ', line: 'LINE' };
  const IDENTITY_TYPE_LABEL = {
    id_card: 'บัตรประชาชน',
    driver_license: 'ใบขับขี่',
    identity: 'เอกสารยืนยันตัวตน (บัตรประชาชน/ใบขับขี่)',
  };
  const IDENTITY_SOURCE_LABEL = { web: 'หน้าเว็บ', line: 'LINE' };

  const CONTRACT_TERMS = [
    'เงื่อนไขการจองรถ: โอนเงินจอง 1,000 บาท และส่งหลักฐานการโอนเงินจองทาง Line@ หรือ Facebook',
    'สงวนสิทธิ์การล็อกคิวรถให้ลูกค้าที่ชำระเงินจองแล้วเท่านั้น และสงวนสิทธิ์ไม่คืนเงินจองกรณียกเลิกการเช่า กรุณาตรวจสอบข้อมูลในใบจองให้ถูกต้อง',
    'เอกสารวันรับรถ: แสดงบัตรประชาชนตัวจริง พร้อมใบขับขี่',
    'การส่งคืนรถ: คืนรถช้าได้ไม่เกิน 1 ชั่วโมงโดยไม่มีค่าปรับ ตั้งแต่ชั่วโมงที่ 2 ปรับชั่วโมงละ 200 บาท เกิน 400 บาทคิดเป็น 1 วัน เศษเกิน 30 นาทีคิดเป็น 1 ชั่วโมง',
    'ค่าทำความสะอาด 150 บาท หักจากเงินมัดจำ เฉพาะกรณีที่รถสกปรกเกินปกติ สอบถามรายละเอียดได้จากเจ้าหน้าที่',
  ];

  /* ------------------------------------------------------------------------ */
  /* State                                                                     */
  /* ------------------------------------------------------------------------ */

  const state = {
    mode: 'idle', // idle | loading | live | demo | error
    ref: '',
    token: '',
    data: null,
    demo: false,
    lastSlipResult: null,
    lastIdentityResult: null,
    lastSignResult: null,
    slipImage: null, // { dataUrl, width, height, bytes, sourceWidth, sourceHeight }
    identityImages: {}, // keyed by form prefix: identity | identity-only
    firstRevealDone: false,
    activeView: '', // deposit | sign | documents | overview (wizard shows one page at a time)
    pendingRequestedView: '',
    workflowNotice: '',
  };

  let toastTimer = 0;
  function showToast(message, isError = false) {
    const node = $('#portal-toast');
    if (!node) return;
    node.textContent = message;
    node.hidden = false;
    node.classList.toggle('is-error', Boolean(isError));
    node.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      node.classList.remove('is-visible');
      window.setTimeout(() => {
        if (!node.classList.contains('is-visible')) node.hidden = true;
      }, 260);
    }, 3800);
  }

  /* ------------------------------------------------------------------------ */
  /* Demo data (clearly labelled sample; never touches the network)            */
  /* ------------------------------------------------------------------------ */

  function buildDemoData() {
    const today = todayBangkok();
    const pickup = addDays(today, 4);
    const ret = addDays(today, 7);
    const now = new Date();
    const holdExpiresAt = new Date(now.getTime() + 42 * 60000).toISOString();
    const createdAt = new Date(now.getTime() - 55 * 60000).toISOString();
    const approvedAt = new Date(now.getTime() - 20 * 60000).toISOString();
    const statusUrl = statusHref('BK-2569-0001', 'demo-sample-token').replace(/^status\.html/, location.pathname.split('/').pop() || 'status.html');
    return {
      demo: true,
      booking: {
        id: 'BK-2569-0001',
        ref: 'BK-2569-0001',
        status: 'confirmed',
        statusLabel: 'ยืนยันแล้ว',
        paymentStatus: 'unpaid',
        paymentStatusLabel: 'ยังไม่ชำระ',
        customer: { name: 'ณิชา ตัวอย่าง', phone: '080-000-0000', lineId: 'LINE: ณิชา ตัวอย่าง' },
        vehicleName: 'Toyota Yaris Ativ Premium',
        pickupDate: pickup,
        pickupTime: '10:00',
        returnDate: ret,
        returnTime: '10:00',
        pickupDateText: thaiDate(pickup),
        returnDateText: thaiDate(ret),
        destinationProvince: 'bangkok',
        destinationProvinceName: 'กรุงเทพมหานคร',
        destinationZone: 'bangkok_vicinity',
        destinationZoneLabel: 'กรุงเทพฯ และปริมณฑล (ราคาเดียวกัน)',
        provinceMultiplier: 1,
        rentalType: 'daily',
        rentalTypeLabel: 'รายวัน',
        unitLabel: 'วัน',
        billingUnits: 3,
        rentalDays: 3,
        rate: 1500,
        deliveryFee: 0,
        discount: 0,
        rentalTotal: 4500,
        rentalBalance: 4500,
        bookingDepositAmount: 1000,
        bookingDepositPaid: 0,
        depositStatus: 'pending',
        depositStatusLabel: 'รอชำระมัดจำ',
        insuranceDepositAmount: 3000,
        insuranceDepositPaid: 0,
        insuranceDepositStatus: 'pending',
        depositHeld: 0,
        depositRefundAmount: 0,
        paidAmount: 0,
        total: 4500,
        paid: 0,
        pickupBalance: 6500,
        balanceDueOnPickup: 6500,
        holdExpiresAt,
        contractSignedAt: null,
        contractSignerName: '',
        contractSignerPhone: '',
        contractSignatureImage: '',
        invoiceNo: 'INV-2569-0001',
        contractNo: 'CT-2569-0001',
        customerNote: 'ตัวอย่างข้อมูลสำหรับสาธิตหน้าจอลูกค้า',
        rejectReason: '',
        createdAt,
        updatedAt: approvedAt,
        canSubmitSlip: true,
        canSubmitIdentity: true,
        canSignContract: false,
        workflowStep: 'deposit',
        currentStep: 'deposit',
        stepNumber: 1,
        statusUrl,
        invoiceUrl: statusUrl + '&step=documents',
        contractUrl: statusUrl + '&step=documents',
        signUrl: statusUrl + '&step=sign',
        slipUrl: statusUrl + '&step=deposit',
      },
      vehicle: {
        id: 'sample-yaris',
        name: 'Toyota Yaris Ativ Premium',
        shortName: 'Yaris Ativ',
        color: 'สีเงิน',
        plate: 'กข 1234 ตัวอย่าง',
        dailyRate: 1500,
      },
      settings: {
        shopName: 'Safeway Car Rentals',
        phone: '081 619 9245',
        lineId: '@603cjcmq',
        lineBasicId: '@603cjcmq',
        address: 'กรุงเทพมหานคร (ตัวอย่าง)',
        facebook: 'https://www.facebook.com/SafewayCarRentals/',
        paymentInfo: {
          bankName: 'ธนาคารกสิกรไทย (ตัวอย่าง)',
          accountNo: '123-4-56789-0 (ตัวอย่าง)',
          accountName: 'Safeway Car Rentals (ตัวอย่าง)',
          promptpay: '0816199245 (ตัวอย่าง)',
          note: 'ช่องทางโอนตัวอย่างสำหรับสาธิตหน้าจอ — เปลี่ยนเป็นบัญชีร้านจริงก่อนเปิดใช้',
        },
        bankName: 'ธนาคารกสิกรไทย (ตัวอย่าง)',
        bankAccountNo: '123-4-56789-0 (ตัวอย่าง)',
        bankAccountName: 'Safeway Car Rentals (ตัวอย่าง)',
        promptpayId: '0816199245 (ตัวอย่าง)',
        paymentNote: 'ช่องทางโอนตัวอย่างสำหรับสาธิตหน้าจอ — เปลี่ยนเป็นบัญชีร้านจริงก่อนเปิดใช้',
        holdMinutes: 60,
        emergencyPhone: '081 619 9245',
      },
      documents: [],
      slips: [],
      identityDocuments: [],
      payments: [],
      timeline: [
        { eventType: 'created', label: 'สร้างคำขอจองออนไลน์ BK-2569-0001', actor: 'customer', createdAt },
        { eventType: 'approved', label: 'ร้านอนุมัติการจองแล้ว · รอลูกค้าโอนมัดจำจอง 1,000 บาท', actor: 'admin', createdAt: approvedAt },
      ],
    };
  }

  /* ------------------------------------------------------------------------ */
  /* Normalisation + helpers                                                   */
  /* ------------------------------------------------------------------------ */

  function normalizePayload(raw) {
    const data = raw && typeof raw === 'object' ? raw : {};
    const booking = data.booking && typeof data.booking === 'object' ? data.booking : {};
    const settings = data.settings && typeof data.settings === 'object' ? data.settings : {};
    const payInfo = settings.paymentInfo && typeof settings.paymentInfo === 'object' ? settings.paymentInfo : {};
    return {
      booking,
      vehicle: data.vehicle && typeof data.vehicle === 'object' ? data.vehicle : (booking.vehicle || {}),
      settings: { ...settings, paymentInfo: payInfo },
      documents: Array.isArray(data.documents) ? data.documents : (Array.isArray(booking.documents) ? booking.documents : []),
      slips: Array.isArray(data.slips) ? data.slips : [],
      identityDocuments: Array.isArray(data.identityDocuments)
        ? data.identityDocuments
        : (Array.isArray(booking.identityDocuments) ? booking.identityDocuments : []),
      payments: Array.isArray(data.payments) ? data.payments : [],
      timeline: Array.isArray(data.timeline) ? data.timeline : [],
    };
  }

  function statusHref(ref, token, apiOverride = '') {
    const params = new URLSearchParams();
    params.set('ref', ref);
    params.set('t', token);
    const pageApi = new URLSearchParams(location.search).get('api') || apiOverride;
    if (pageApi) params.set('api', pageApi);
    return 'status.html?' + params.toString();
  }

  function statusMeta(b) {
    const status = clean(b.status, 'pending');
    const deposit = clean(b.depositStatus, 'none');
    if (status === 'cancelled') return { label: 'ยกเลิกแล้ว', cls: 'is-cancelled', tone: 'cancelled' };
    if (status === 'returned' || status === 'closed') return { label: 'คืนรถเรียบร้อย', cls: 'is-done', tone: 'done' };
    if (status === 'picked_up') return { label: 'กำลังเช่า', cls: 'is-active', tone: 'active' };
    if (status === 'confirmed') {
      if (deposit === 'confirmed' || num(b.bookingDepositAmount) <= 0) return { label: 'ยืนยันมัดจำแล้ว · รอรับรถ', cls: 'is-confirmed', tone: 'confirmed' };
      if (deposit === 'review') return { label: 'อนุมัติแล้ว · รอตรวจสอบสลิป', cls: 'is-approved', tone: 'approved' };
      if (deposit === 'rejected') return { label: 'อนุมัติแล้ว · สลิปต้องแก้ไข', cls: 'is-approved', tone: 'approved' };
      return { label: 'อนุมัติแล้ว · รอชำระมัดจำ', cls: 'is-approved', tone: 'approved' };
    }
    if (status === 'new') return { label: 'รอตรวจสอบคำขอ', cls: 'is-pending', tone: 'pending' };
    return { label: clean(b.statusLabel, 'รออนุมัติ'), cls: 'is-pending', tone: 'pending' };
  }

  function computeStepper(b) {
    const status = clean(b.status, 'pending');
    const depositConfirmed = clean(b.depositStatus) === 'confirmed' || num(b.bookingDepositAmount) <= 0;
    const steps = [
      { key: 'pending', label: 'รออนุมัติ', sub: 'ส่งคำขอจองเข้าระบบแล้ว' },
      { key: 'approved', label: 'อนุมัติแล้ว', sub: 'ร้านยืนยันคิวและเงื่อนไข' },
      { key: 'deposit', label: 'ยืนยันมัดจำ', sub: 'โอนมัดจำจองและรอตรวจสอบยอด' },
      { key: 'active', label: 'กำลังเช่า', sub: 'รับรถและเดินทาง' },
      { key: 'done', label: 'คืนรถเรียบร้อย', sub: 'คืนรถและรับเงินประกันคืน' },
    ];
    if (clean(b.depositStatus) === 'review') steps[2].sub = 'ส่งสลิปแล้ว · รอตรวจสอบยอด';
    else if (clean(b.depositStatus) === 'rejected') steps[2].sub = 'สลิปไม่ผ่าน · กรุณาส่งใหม่';
    else if (depositConfirmed) steps[2].sub = 'ยืนยันมัดจำแล้ว · คิวถูกล็อก';

    let completed = 0;
    let activeIndex = 0;
    let cancelledAt = -1;
    if (status === 'cancelled') {
      const everApproved = Boolean(b.contractSignedAt) || depositConfirmed || num(b.paidAmount) > 0;
      cancelledAt = everApproved ? 3 : 1;
    } else if (status === 'pending' || status === 'new') {
      completed = 0; activeIndex = 0;
    } else if (status === 'confirmed') {
      if (!depositConfirmed) { completed = 2; activeIndex = 2; }
      else { completed = 3; activeIndex = 3; steps[3].sub = 'พร้อมรับรถตามนัด'; }
    } else if (status === 'picked_up') {
      completed = 3; activeIndex = 3; steps[3].sub = 'รถอยู่ระหว่างเช่า';
    } else if (status === 'returned' || status === 'closed') {
      completed = 5; activeIndex = 5;
    }
    const out = steps.map((step, index) => {
      let s = 'todo';
      if (cancelledAt >= 0) {
        if (index < cancelledAt) s = 'done';
        else if (index === cancelledAt) s = 'cancelled';
      } else if (index < completed) s = 'done';
      else if (index === activeIndex) s = 'current';
      return { ...step, index, state: s };
    });
    return { steps: out, cancelledAt, completed, activeIndex, depositConfirmed };
  }

  function paymentBadge(b) {
    const status = clean(b.status);
    const deposit = clean(b.depositStatus);
    if (status === 'cancelled') return '<span class="portal-pill portal-pill--muted">ไม่มียอดต้องชำระ</span>';
    if (status === 'closed') return '<span class="portal-pill portal-pill--done">ปิดยอดแล้ว</span>';
    if (status === 'returned') return '<span class="portal-pill portal-pill--muted">รอร้านปิดยอด</span>';
    if (deposit === 'confirmed') return '<span class="portal-pill portal-pill--ok">ยืนยันมัดจำแล้ว</span>';
    if (deposit === 'review') return '<span class="portal-pill portal-pill--warn">รอตรวจสอบสลิป</span>';
    if (deposit === 'rejected') return '<span class="portal-pill portal-pill--danger">สลิปไม่ผ่าน · ส่งใหม่</span>';
    if (status === 'confirmed') return '<span class="portal-pill portal-pill--warn">รอโอนมัดจำจอง</span>';
    return '<span class="portal-pill portal-pill--muted">รออนุมัติ</span>';
  }

  function depositStateText(b) {
    const status = clean(b.status);
    const deposit = clean(b.depositStatus);
    if (status === 'cancelled') return 'ยกเลิกรายการแล้ว';
    if (deposit === 'confirmed') return 'ชำระแล้ว · ร้านยืนยันยอด';
    if (num(b.bookingDepositAmount) <= 0) return 'ไม่ต้องชำระมัดจำ';
    if (deposit === 'review') return 'ส่งสลิปแล้ว · รอตรวจสอบยอด';
    if (deposit === 'rejected') return 'สลิปไม่ผ่าน · กรุณาส่งใหม่';
    if (status === 'confirmed') return 'โอนตอนนี้เพื่อยืนยันคิว';
    if (status === 'pending' || status === 'new') return 'รออนุมัติก่อนชำระ';
    if (num(b.bookingDepositPaid) > 0) return 'ชำระแล้ว';
    if (num(b.bookingDepositAmount) <= 0) return 'ไม่ต้องชำระมัดจำ';
    return 'โอนตอนนี้เพื่อยืนยันคิว';
  }

  function insuranceStateText(b) {
    const status = clean(b.status);
    const insStatus = clean(b.insuranceDepositStatus);
    if (status === 'cancelled') return 'ยกเลิกรายการแล้ว';
    if (insStatus === 'refunded' || (status === 'returned' || status === 'closed') && num(b.depositRefundAmount) > 0) return 'คืนเงินประกันแล้ว';
    if (insStatus === 'held' || num(b.depositHeld) > 0 || status === 'picked_up') return 'ร้านถือไว้ · คืนเมื่อคืนรถ';
    return 'ชำระวันรับรถ · คืนเมื่อคืนรถ';
  }

  /* ------------------------------------------------------------------------ */
  /* Rendering sections                                                        */
  /* ------------------------------------------------------------------------ */

  /* ------------------------------------------------------------------------ */
  /* Step workflow (3 post-approval steps + overview)                          */
  /* ------------------------------------------------------------------------ */

  const WORKFLOW_STEP_META = Object.freeze({
    deposit: { key: 'deposit', number: 1, title: 'ขั้นที่ 1: โอนมัดจำ & ยืนยันตัวตน', short: 'โอนมัดจำ & ยืนยันตัวตน', kicker: 'ขั้นที่ 1/3' },
    sign: { key: 'sign', number: 2, title: 'ขั้นที่ 2: เซ็นสัญญาออนไลน์', short: 'เซ็นสัญญาออนไลน์', kicker: 'ขั้นที่ 2/3' },
    documents: { key: 'documents', number: 3, title: 'ขั้นที่ 3: ใบแจ้งหนี้ & เอกสารครบถ้วน', short: 'ใบแจ้งหนี้ & เอกสาร', kicker: 'ขั้นที่ 3/3' },
  });
  const LOCKED_BADGE = 'ล็อก · ทำขั้นก่อนหน้าก่อน';

  function requestedStepFromLocation() {
    const params = new URLSearchParams(location.search);
    const stepParam = clean(params.get('step')).toLowerCase();
    if (['deposit', 'sign', 'documents', 'overview', 'handover'].includes(stepParam)) return stepParam;
    return viewFromHash();
  }

  function viewFromHash() {
    const hash = clean(location.hash).replace(/^#/, '').toLowerCase();
    if (hash === 'slip' || hash === 'deposit') return 'deposit';
    if (hash === 'sign') return 'sign';
    if (hash === 'documents') return 'documents';
    if (hash === 'handover-photos' || hash === 'handover') return 'handover';
    if (['overview', 'timeline', 'portal-timeline', 'contact'].includes(hash)) return 'overview';
    return '';
  }

  function workflowInfo() {
    const d = state.data || {};
    const b = d.booking || {};
    const docs = Array.isArray(d.documents) ? d.documents : [];
    const status = clean(b.status, 'pending');
    const depositAmount = Math.max(0, num(b.bookingDepositAmount));
    const depositStatus = clean(b.depositStatus, 'none');
    const approved = ['confirmed', 'picked_up', 'returned', 'closed'].includes(status);
    const cancelled = status === 'cancelled';
    const zeroDeposit = depositAmount <= 0;
    const depositDone = approved && (zeroDeposit || depositStatus === 'confirmed');
    const signedAt = clean(b.contractSignedAt);
    const contractDoc = docs.filter((doc) => doc && doc.docType === 'contract').slice(-1)[0] || null;
    const invoiceDoc = docs.filter((doc) => doc && doc.docType === 'invoice').slice(-1)[0] || null;
    const closedRental = approved && (status === 'returned' || status === 'closed');
    const signDone = approved && (closedRental || Boolean(signedAt || (contractDoc && (clean(contractDoc.status) === 'signed' || contractDoc.signedAt))));
    const documentsDone = signDone && (closedRental || Boolean(invoiceDoc || clean(b.invoiceIssuedAt)));
    const serverStep = clean(b.workflowStep || b.currentStep).toLowerCase();
    let currentKey = '';
    if (!approved || cancelled) currentKey = '';
    else if (!depositDone) currentKey = 'deposit';
    else if (!signDone) currentKey = 'sign';
    else currentKey = 'documents';
    if (serverStep === 'pending' || serverStep === 'cancelled') currentKey = '';
    else if (serverStep === 'deposit' || serverStep === 'deposit_review') currentKey = 'deposit';
    else if (serverStep === 'sign') currentKey = 'sign';
    else if (['documents', 'handover', 'returned'].includes(serverStep)) currentKey = 'documents';
    const depositReview = approved && !depositDone && depositStatus === 'review';
    const depositRejected = approved && !depositDone && depositStatus === 'rejected';
    const steps = [
      {
        key: 'deposit',
        number: 1,
        title: WORKFLOW_STEP_META.deposit.title,
        unlocked: approved && !cancelled,
        done: depositDone,
        current: currentKey === 'deposit',
        badge: depositDone
          ? (zeroDeposit ? 'ข้ามแล้ว · ไม่มีมัดจำ' : 'ผ่านแล้ว')
          : currentKey === 'deposit'
            ? (depositReview ? 'รอตรวจสอบสลิป' : depositRejected ? 'ต้องส่งสลิปใหม่' : 'ขั้นปัจจุบัน')
            : LOCKED_BADGE,
      },
      {
        key: 'sign',
        number: 2,
        title: WORKFLOW_STEP_META.sign.title,
        unlocked: approved && !cancelled && depositDone,
        done: signDone,
        current: currentKey === 'sign',
        badge: signDone ? 'ผ่านแล้ว' : currentKey === 'sign' ? 'ขั้นปัจจุบัน' : LOCKED_BADGE,
      },
      {
        key: 'documents',
        number: 3,
        title: WORKFLOW_STEP_META.documents.title,
        unlocked: approved && !cancelled && signDone,
        done: documentsDone,
        current: currentKey === 'documents',
        badge: documentsDone ? 'ผ่านแล้ว · เอกสารครบ' : currentKey === 'documents' ? 'ขั้นปัจจุบัน' : LOCKED_BADGE,
      },
    ];
    return { status, approved, cancelled, zeroDeposit, depositStatus, depositReview, depositRejected, signedAt, signDone, documentsDone, currentKey, steps, contractDoc, invoiceDoc };
  }

  function handoverPhotosList() {
    const b = (state.data && state.data.booking) || {};
    const list = Array.isArray(b.handoverPhotos) ? b.handoverPhotos : [];
    return list.filter((p) => p && p.url && (clean(p.stage, 'handover') === 'handover'));
  }

  function isWorkflowViewAllowed(view, info = workflowInfo()) {
    if (view === 'overview') return true;
    if (view === 'handover') return handoverPhotosList().length > 0;
    const step = info.steps.find((item) => item.key === view);
    return Boolean(step && step.unlocked);
  }

  function workflowFallbackView(info) {
    if (isWorkflowViewAllowed(info.currentKey, info)) return info.currentKey;
    if (isWorkflowViewAllowed('documents', info)) return 'documents';
    return 'overview';
  }

  function workflowLockedNotice(view) {
    if (view === 'handover') return 'รูปสภาพรถตอนรับจะแสดงที่นี่เมื่อถึงเวลารับรถและร้านส่งมอบรถเรียบร้อยแล้ว';
    if (view === 'deposit') return 'ขั้นที่ 1 ยังไม่เปิดให้ทำในขณะนี้ · รอแอดมินอนุมัติคำขอจองก่อน';
    if (view === 'sign') return 'ขั้นที่ 2 ยังล็อกอยู่ · กรุณาทำขั้นที่ 1 โอนมัดจำและรอร้านยืนยันก่อน';
    if (view === 'documents') return 'ขั้นที่ 3 ยังล็อกอยู่ · กรุณาทำขั้นก่อนหน้าให้เสร็จก่อน';
    return '';
  }

  function syncWorkflowUrl(view) {
    try {
      const url = new URL(location.href);
      if (['deposit', 'sign', 'documents', 'overview', 'handover'].includes(view)) url.searchParams.set('step', view);
      else url.searchParams.delete('step');
      url.hash = view === 'handover' ? '#handover-photos' : '';
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    } catch (error) { /* history unavailable: wizard still works in-page */ }
  }

  function ensureActiveView(info) {
    const allowed = (view) => isWorkflowViewAllowed(view, info);
    if (!state.activeView) {
      const requested = state.pendingRequestedView || requestedStepFromLocation();
      state.pendingRequestedView = '';
      if (requested) {
        if (allowed(requested)) {
          state.activeView = requested;
        } else {
          state.activeView = workflowFallbackView(info);
          state.workflowNotice = workflowLockedNotice(requested);
        }
      } else {
        state.activeView = workflowFallbackView(info);
      }
    } else if (!allowed(state.activeView)) {
      const blocked = state.activeView;
      state.activeView = workflowFallbackView(info);
      state.workflowNotice = workflowLockedNotice(blocked);
    }
    if (!allowed(state.activeView)) state.activeView = 'overview';
    return state.activeView;
  }

  function navigateToStep(view, options = {}) {
    if (!state.data) return false;
    const info = workflowInfo();
    if (!isWorkflowViewAllowed(view, info)) {
      state.workflowNotice = workflowLockedNotice(view);
      syncWorkflowUrl(state.activeView || 'overview');
      renderWorkflowNav(info);
      return false;
    }
    state.activeView = view;
    state.pendingRequestedView = '';
    state.workflowNotice = '';
    syncWorkflowUrl(view);
    renderPortal();
    if (options.scroll !== false) {
      try {
        const nav = $('#portal-workflow');
        if (nav) nav.scrollIntoView({ block: 'start', behavior: options.instant ? 'auto' : 'smooth' });
      } catch (error) { /* ignore */ }
    }
    return true;
  }

  function renderWorkflowNav(info) {
    const nav = $('#portal-workflow');
    const msg = $('#portal-workflow-msg');
    if (msg) {
      msg.hidden = !state.workflowNotice;
      msg.textContent = state.workflowNotice || '';
    }
    if (!nav) return;
    const stepHtml = info.steps.map((step) => {
      const locked = !step.unlocked;
      const stateName = locked ? 'locked' : step.current ? 'current' : step.done ? 'done' : 'open';
      const active = state.activeView === step.key;
      return `<button type="button" class="portal-wf-step is-${stateName}${active ? ' is-active' : ''}" data-workflow-tab="${step.key}" data-step-state="${stateName}"${locked ? ' disabled aria-disabled="true"' : ''}${active ? ' aria-current="step"' : ''}>
        <span class="portal-wf-num" aria-hidden="true">${step.done ? '✓' : String(step.number)}</span>
        <span class="portal-wf-text"><strong>${esc(step.title)}</strong><small data-step-badge>${esc(step.badge)}</small></span>
      </button>`;
    }).join('');
    const overviewActive = state.activeView === 'overview';
    const handoverPhotos = handoverPhotosList();
    const handoverActive = state.activeView === 'handover';
    nav.innerHTML = `<div class="portal-wf-head">
        <div><p class="eyebrow">ขั้นตอนหลังอนุมัติ · 3 STEPS</p><h2 id="workflow-title">ทำทีละขั้นให้ครบ</h2></div>
        <div class="portal-wf-head-actions">
          ${handoverPhotos.length ? `<button type="button" class="portal-wf-overview portal-wf-handover${handoverActive ? ' is-active' : ''}" data-workflow-tab="handover"${handoverActive ? ' aria-current="page"' : ''}>รูปสภาพรถตอนรับ (${handoverPhotos.length} รูป)</button>` : ''}
          <button type="button" class="portal-wf-overview${overviewActive ? ' is-active' : ''}" data-workflow-tab="overview"${overviewActive ? ' aria-current="page"' : ''}>สรุปการจอง &amp; ประวัติ</button>
        </div>
      </div>
      <div class="portal-wf-steps" role="group" aria-labelledby="workflow-title">${stepHtml}</div>`;
  }

  function renderActiveView(info) {
    const host = $('#portal-workflow-content');
    if (!host) return;
    teardownSignaturePad();
    const app = $('#portal-app');
    if (app) app.dataset.activeStep = state.activeView;
    host.dataset.activeStep = state.activeView;
    const view = state.activeView;
    if (view === 'deposit') {
      host.innerHTML = `<div class="portal-step-page" data-workflow-panel="deposit" data-step-panel="deposit">
        <header class="portal-step-head">
          <span class="portal-step-kicker">ขั้นที่ 1/3</span>
          <h2>โอนมัดจำ &amp; ยืนยันตัวตน</h2>
          <p>โอนมัดจำจองพร้อมแนบสลิปและรูปบัตรประชาชนหรือใบขับขี่ให้ครบในหน้านี้ จากนั้นรอร้านตรวจสอบและยืนยันมัดจำ เพื่อปลดล็อกขั้นที่ 2</p>
        </header>
        <section class="portal-card" id="portal-finance" aria-labelledby="finance-title">
          <div class="portal-card-head"><div><p class="eyebrow">สรุปค่าใช้จ่าย · PAYMENT BREAKDOWN</p><h2 id="finance-title">ยอดชำระและช่องทางโอนเงิน</h2></div></div>
          <div id="portal-finance-body"></div>
        </section>
        <section class="portal-card" id="slip" aria-labelledby="slip-title">
          <div class="portal-card-head"><div><p class="eyebrow">แจ้งโอน · PAYMENT SLIP &amp; IDENTITY</p><h2 id="slip-title">แจ้งโอน / แนบสลิป และเอกสารยืนยันตัวตน</h2></div></div>
          <div id="slip-body"></div>
        </section>
      </div>`;
      renderFinance();
      renderSlip();
      return;
    }
    if (view === 'sign') {
      host.innerHTML = `<div class="portal-step-page" data-workflow-panel="sign" data-step-panel="sign">
        <header class="portal-step-head">
          <span class="portal-step-kicker">ขั้นที่ 2/3</span>
          <h2>เซ็นสัญญาออนไลน์ด้วยลายมือชื่อจริง</h2>
          <p>อ่านข้อตกลงด้านล่าง แล้วเซ็นชื่อจริงด้วยนิ้วหรือเมาส์ในกรอบ ระบบจะบันทึกลายเซ็นไว้ในสัญญา A4 และออกเอกสารขั้นที่ 3 ให้อัตโนมัติ</p>
        </header>
        <section class="portal-card" id="sign" aria-labelledby="sign-title">
          <div class="portal-card-head"><div><p class="eyebrow">ลงนามออนไลน์ · E-SIGNATURE</p><h2 id="sign-title">อ่านและลงนามสัญญาด้วยลายมือชื่อจริง</h2></div></div>
          <div id="sign-body"></div>
        </section>
      </div>`;
      renderSign();
      return;
    }
    if (view === 'handover') {
      host.innerHTML = `<div class="portal-step-page" data-workflow-panel="handover" data-step-panel="handover">
        <section class="portal-card portal-handover-card" id="handover-photos" aria-labelledby="handover-photos-title">
          <div class="portal-card-head"><div><p class="eyebrow">หลักฐานรับรถ · HANDOVER CONDITION</p><h2 id="handover-photos-title">สภาพรถตอนรับรถ &amp; กำหนดคืนรถ</h2></div></div>
          <div id="handover-photos-body"></div>
        </section>
      </div>`;
      renderHandoverView();
      return;
    }
    if (view === 'documents') {
      const hasPhotos = handoverPhotosList().length > 0;
      host.innerHTML = `<div class="portal-step-page" data-workflow-panel="documents" data-step-panel="documents">
        <header class="portal-step-head">
          <span class="portal-step-kicker">ขั้นที่ 3/3</span>
          <h2>ใบแจ้งหนี้ &amp; เอกสารฉบับสมบูรณ์</h2>
          <p>ลงนามครบแล้ว ระบบออกใบแจ้งหนี้/ใบเสร็จและสัญญาฉบับสมบูรณ์ให้อัตโนมัติ เปิดดูหรือบันทึกเป็น PDF A4 ได้ทันที</p>
        </header>
        ${hasPhotos ? `<section class="portal-card portal-handover-card" id="handover-photos" aria-labelledby="handover-photos-title">
          <div class="portal-card-head"><div><p class="eyebrow">หลักฐานรับรถ · HANDOVER CONDITION</p><h2 id="handover-photos-title">สภาพรถตอนรับรถ &amp; กำหนดคืนรถ</h2></div></div>
          <div id="handover-photos-body"></div>
        </section>` : ''}
        <section class="portal-card" id="documents" aria-labelledby="documents-title">
          <div class="portal-card-head"><div><p class="eyebrow">เอกสารการจอง · DOCUMENTS</p><h2 id="documents-title">ใบแจ้งหนี้ / ใบเสร็จ และสัญญาเช่า</h2></div></div>
          <div id="documents-body"></div>
        </section>
      </div>`;
      if (hasPhotos) renderHandoverView();
      renderDocuments();
      return;
    }
    // Overview: trip summary + timeline + contact
    host.innerHTML = `<div class="portal-step-page" data-workflow-panel="overview" data-step-panel="overview">
      <section class="portal-card" id="portal-overview" aria-labelledby="overview-title">
        <div class="portal-card-head"><div><p class="eyebrow">สรุปการจอง · OVERVIEW</p><h2 id="overview-title">สรุปการจอง &amp; ประวัติ</h2></div></div>
        <div id="portal-overview-body"></div>
      </section>
      <section class="portal-card" id="portal-timeline" aria-labelledby="timeline-title">
        <div class="portal-card-head"><div><p class="eyebrow">ความเคลื่อนไหว · TIMELINE</p><h2 id="timeline-title">ประวัติการจองและรายการแจ้งโอน</h2></div></div>
        <div id="portal-timeline-body"></div>
      </section>
      <section class="portal-card portal-contact-card" id="portal-contact" aria-labelledby="contact-title">
        <div class="portal-card-head"><div><p class="eyebrow">ติดต่อร้าน · CONTACT</p><h2 id="contact-title">ต้องการความช่วยเหลือ?</h2></div></div>
        <div id="portal-contact-body"></div>
      </section>
    </div>`;
    renderOverview();
    renderTimeline();
    renderContact();
    void info;
  }

  function renderHandoverView() {
    const node = $('#handover-photos-body');
    if (!node || !state.data) return;
    const d = state.data;
    const b = d.booking || {};
    const v = d.vehicle || {};
    const s = d.settings || {};
    const photos = handoverPhotosList();
    const vehicleName = clean(v.name || b.vehicleName || b.preferredModel, 'รถเช่าตามที่ตกลง');
    const plate = clean(v.plate, '');
    const pickupText = thaiDateLong(b.pickupDate) + (b.pickupTime ? ' · ' + b.pickupTime + ' น.' : '');
    const returnText = thaiDateLong(b.returnDate) + (b.returnTime ? ' · ' + b.returnTime + ' น.' : '');
    const returnLocation = clean(b.returnLocation || s.returnLocation || s.address, 'หน้าร้าน Safeway Car Rentals');
    const phone = clean(s.emergencyPhone || s.phone, '081 619 9245');
    const phoneHref = 'tel:' + phone.replace(/[^\d+]/g, '');
    const depositHeld = num(b.depositHeld || b.insuranceDepositAmount);

    const extraRows = [
      b.handoverOdometer != null ? ['เลขไมล์ตอนรับรถ', `${Number(b.handoverOdometer).toLocaleString('th-TH')} กม.`] : null,
      clean(b.handoverFuelLevel) ? ['ระดับแบต / น้ำมัน', clean(b.handoverFuelLevel)] : null,
      depositHeld > 0 ? ['เงินประกันรถ (ถือไว้ระหว่างเช่า)', baht(depositHeld)] : null,
      clean(b.handoverNote) ? ['หมายเหตุสภาพรถ', clean(b.handoverNote)] : null,
    ].filter(Boolean);

    node.innerHTML = `
      <div class="portal-handover-return-box">
        <div class="portal-handover-return-main">
          <span class="portal-handover-badge">${b.status === 'returned' || b.status === 'closed' ? 'คืนรถเรียบร้อย' : 'รับรถเรียบร้อย · กำลังเช่า'} · รูปสภาพรถ ${photos.length} รูป</span>
          <h3>${esc(vehicleName)}${plate ? ' · ทะเบียน ' + esc(plate) : ''}</h3>
          <dl class="portal-handover-dl">
            <div><dt>วัน-เวลารับรถ</dt><dd>${esc(pickupText)}</dd></div>
            <div class="is-highlight"><dt>กำหนดคืนรถ</dt><dd><strong>${esc(returnText)}</strong></dd></div>
            <div class="is-highlight"><dt>สถานที่คืนรถ</dt><dd><strong>${esc(returnLocation)}</strong></dd></div>
            ${extraRows.map(([k, val]) => `<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('')}
          </dl>
        </div>
        <div class="portal-handover-return-actions">
          <a href="${esc(phoneHref)}" class="btn btn-gold btn-sm">โทรหาร้าน (${esc(phone)})</a>
          <a href="https://line.me/R/oaMessage/%40603cjcmq" target="_blank" rel="noopener noreferrer" class="btn btn-outline-navy btn-sm">แชต LINE ร้าน</a>
        </div>
      </div>
      <div class="portal-handover-gallery" role="list" aria-label="รูปสภาพรถตอนรับรถ">
        ${photos.map((p, idx) => `
          <figure class="portal-handover-item" role="listitem">
            <button type="button" class="portal-handover-thumb" data-handover-open-idx="${idx}" aria-label="ดูรูปสภาพรถรูปที่ ${idx + 1}${p.caption ? ' ' + esc(p.caption) : ''} เต็มจอ">
              <img src="${esc(p.url)}" alt="${esc(p.caption || 'รูปสภาพรถตอนรับ ' + (idx + 1))}" loading="lazy">
            </button>
            <figcaption>
              <strong>${esc(p.caption || 'มุมที่ ' + (idx + 1))}</strong>
              ${p.createdAt ? `<small>${esc(thaiDateTime(p.createdAt))}</small>` : ''}
            </figcaption>
          </figure>`).join('')}
      </div>
      <p class="portal-handover-tip">แตะที่รูปภาพใดก็ได้เพื่อขยายดูสภาพรถเต็มหน้าจอ · ระบบจะแจ้งเตือนก่อนถึงกำหนดคืนรถ 1 ชั่วโมง (ยกเว้นกรณีคืนรถก่อนกำหนด)</p>`;
  }

  let lightboxIdx = -1;

  function ensureLightboxEl() {
    let box = $('#handover-lightbox');
    if (box) return box;
    box = document.createElement('div');
    box.id = 'handover-lightbox';
    box.className = 'portal-lightbox';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'ดูรูปสภาพรถเต็มจอ');
    box.hidden = true;
    box.innerHTML = `
      <div class="portal-lightbox-backdrop" data-lightbox-close></div>
      <div class="portal-lightbox-panel">
        <div class="portal-lightbox-bar">
          <span class="portal-lightbox-counter" id="portal-lightbox-counter">1 / 1</span>
          <button type="button" class="portal-lightbox-close" data-lightbox-close aria-label="ปิดรูปขยาย">ปิด ✕</button>
        </div>
        <div class="portal-lightbox-stage">
          <button type="button" class="portal-lightbox-nav is-prev" data-lightbox-prev aria-label="รูปก่อนหน้า">‹</button>
          <img id="portal-lightbox-img" src="" alt="รูปสภาพรถตอนรับ">
          <button type="button" class="portal-lightbox-nav is-next" data-lightbox-next aria-label="รูปถัดไป">›</button>
        </div>
        <p class="portal-lightbox-caption" id="portal-lightbox-caption"></p>
      </div>`;
    document.body.appendChild(box);
    return box;
  }

  function renderLightboxImage() {
    const photos = handoverPhotosList();
    const box = ensureLightboxEl();
    if (!photos.length || lightboxIdx < 0) {
      box.hidden = true;
      document.body.style.overflow = '';
      return;
    }
    lightboxIdx = ((lightboxIdx % photos.length) + photos.length) % photos.length;
    const item = photos[lightboxIdx];
    const img = $('#portal-lightbox-img', box);
    const counter = $('#portal-lightbox-counter', box);
    const caption = $('#portal-lightbox-caption', box);
    if (img) {
      img.src = item.url;
      img.alt = item.caption || `รูปสภาพรถตอนรับ ${lightboxIdx + 1}`;
    }
    if (counter) counter.textContent = `${lightboxIdx + 1} / ${photos.length}`;
    if (caption) caption.textContent = [item.caption || `มุมที่ ${lightboxIdx + 1}`, item.createdAt ? thaiDateTime(item.createdAt) : ''].filter(Boolean).join(' · ');
    const multi = photos.length > 1;
    const prevBtn = $('[data-lightbox-prev]', box);
    const nextBtn = $('[data-lightbox-next]', box);
    if (prevBtn) prevBtn.hidden = !multi;
    if (nextBtn) nextBtn.hidden = !multi;
    box.hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function openHandoverLightbox(idx) {
    lightboxIdx = Math.max(0, Number(idx) || 0);
    renderLightboxImage();
  }

  function closeHandoverLightbox() {
    lightboxIdx = -1;
    const box = $('#handover-lightbox');
    if (box) box.hidden = true;
    document.body.style.overflow = '';
  }

  function renderOverview() {
    const d = state.data;
    const b = d.booking;
    const v = d.vehicle || {};
    const node = $('#portal-overview-body');
    if (!node) return;
    const info = workflowInfo();
    const vehicleName = clean(v.name || b.vehicleName || b.preferredModel, 'รถเช่าตามที่ตกลง');
    const cust = b.customer || {};
    let notice = '';
    if (!info.approved && !info.cancelled) {
      notice = `<div class="portal-notice" data-workflow-pending-notice><span class="portal-notice-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 7 12 12 15.5 14"/></svg></span><p><strong>รอแอดมินอนุมัติคำขอจอง</strong> — ยังไม่ต้องโอนเงิน เมื่อร้านอนุมัติแล้ว ระบบจะเปิดขั้นที่ 1 โอนมัดจำให้ทำต่อทันที</p></div>`;
    } else if (info.cancelled) {
      notice = `<div class="portal-notice" data-workflow-cancelled-notice><span class="portal-notice-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg></span><p><strong>รายการจองนี้ถูกยกเลิกแล้ว</strong> — ไม่สามารถดำเนินการขั้นตอนต่อได้ หากต้องการจองใหม่หรือสอบถามคิวรถ กรุณาติดต่อร้านทาง LINE หรือโทร</p></div>`;
    }
    const rentalTotal = num(b.rentalTotal ?? b.total);
    const depositAmount = Math.max(0, num(b.bookingDepositAmount));
    const depositPaid = Math.max(0, num(b.bookingDepositPaid));
    const insuranceAmount = Math.max(0, num(b.insuranceDepositAmount));
    const paidAmount = Math.max(0, num(b.paidAmount));
    const pickupBalance = num(b.pickupBalance ?? b.balanceDueOnPickup);
    const handoverPhotos = handoverPhotosList();
    const returnLocation = clean(b.returnLocation || (d.settings && (d.settings.returnLocation || d.settings.address)), '');
    const handoverBanner = handoverPhotos.length
      ? `<div class="portal-notice portal-notice--handover"><p><strong>รูปสภาพรถตอนรับรถ (${handoverPhotos.length} รูป) พร้อมให้ตรวจสอบแล้ว</strong>${returnLocation ? ' · จุดคืนรถ: ' + esc(returnLocation) : ''}</p><button type="button" class="btn btn-gold btn-sm" data-workflow-tab="handover">เปิดดูรูปสภาพรถ</button></div>`
      : '';
    const rows = [
      ['เลขอ้างอิงการจอง', clean(b.ref, '—')],
      ['รถที่จัดให้', vehicleName],
      ['วันรับรถ', thaiDateLong(b.pickupDate) + (b.pickupTime ? ' · ' + b.pickupTime + ' น.' : '')],
      ['วันคืนรถ', thaiDateLong(b.returnDate) + (b.returnTime ? ' · ' + b.returnTime + ' น.' : '')],
      ...(returnLocation ? [['สถานที่คืนรถ', returnLocation]] : []),
      ['จังหวัดปลายทาง', clean(b.destinationProvinceName, '—') + (clean(b.destinationZoneLabel, '') ? ' · ' + clean(b.destinationZoneLabel, '') : '')],
      ['ผู้จอง', clean(cust.name || b.customerName, '—') + (clean(cust.phone || b.customerPhone, '') ? ' · ' + clean(cust.phone || b.customerPhone, '') : '')],
    ];
    node.innerHTML = `${notice}${handoverBanner}
      <div class="portal-overview-grid">
        <div class="portal-overview-block">
          <h3>สรุปการเดินทาง</h3>
          <dl class="portal-overview-list">${rows.map(([label, value]) => `<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>
        </div>
        <div class="portal-overview-block">
          <h3>สรุปยอดชำระ</h3>
          <dl class="portal-overview-list">
            <div><dt>ค่าเช่ารวม</dt><dd>${baht(rentalTotal)}</dd></div>
            <div><dt>ค่ามัดจำจอง</dt><dd>${baht(depositAmount)}${depositPaid > 0 ? ' (ชำระแล้ว ' + baht(depositPaid) + ')' : ''}</dd></div>
            <div><dt>ค่าประกันรถ</dt><dd>${baht(insuranceAmount)}</dd></div>
            <div><dt>ชำระแล้วทั้งหมด</dt><dd>${baht(paidAmount)}</dd></div>
            <div class="is-total"><dt>ยอดคงเหลือวันรับรถ</dt><dd>${baht(pickupBalance)}</dd></div>
          </dl>
        </div>
      </div>`;
  }

  function renderHero() {
    const d = state.data;
    const b = d.booking;
    const v = d.vehicle || {};
    const node = $('#portal-hero-body');
    if (!node) return;
    const meta = statusMeta(b);
    const customerName = clean((b.customer && b.customer.name) || b.customerName, 'ลูกค้า');
    const vehicleName = clean(v.name || b.vehicleName || b.preferredModel, 'รถเช่าตามที่ตกลง');
    const plateBits = [v.plate ? 'ทะเบียน ' + v.plate : '', v.color && v.color !== '—' ? (/^สี/.test(v.color) ? v.color : 'สี' + v.color) : ''].filter(Boolean).join(' · ');
    const typeLabel = clean(b.rentalTypeLabel, b.rentalType === 'monthly' ? 'รายเดือน' : 'รายวัน');
    const units = Math.max(1, Math.round(num(b.billingUnits ?? b.rentalDays, 1)));
    const unitLabel = clean(b.unitLabel, b.rentalType === 'monthly' ? 'เดือน' : 'วัน');
    const pickupText = thaiDateLong(b.pickupDate) + (b.pickupTime ? ' · ' + b.pickupTime + ' น.' : '');
    const returnText = thaiDateLong(b.returnDate) + (b.returnTime ? ' · ' + b.returnTime + ' น.' : '');
    const status = clean(b.status, 'pending');
    const deposit = clean(b.depositStatus, 'none');
    const depositAmount = Math.max(0, num(b.bookingDepositAmount));
    const showDeadline = Boolean(b.holdExpiresAt) && (status === 'pending' || status === 'new' || (status === 'confirmed' && deposit !== 'confirmed' && depositAmount > 0));
    const deadlineCopy = status === 'pending' || status === 'new'
      ? 'ร้านจะกันคิวชั่วคราวให้ถึง'
      : 'กรุณาโอนมัดจำจองและแจ้งสลิปภายใน';

    const checkIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>';
    const xIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>';

    node.innerHTML = `
      <div class="portal-hero-top">
        <div class="portal-hero-main">
          <p class="portal-hero-eyebrow">${state.demo ? 'โหมดตัวอย่าง · SAMPLE BOOKING' : 'ลิงก์สถานะส่วนตัว · SECURE BOOKING LINK'}</p>
          <div class="portal-hero-badges">
            <span class="portal-status-badge ${meta.cls}" data-portal-status="${esc(status)}">${esc(meta.label)}</span>
            ${paymentBadge(b)}
          </div>
          <h2 class="portal-hero-title">${esc(vehicleName)}</h2>
          <p class="portal-hero-sub">${esc(customerName)}${plateBits ? ' · ' + esc(plateBits) : ''}</p>
        </div>
        <div class="portal-hero-ref">
          <span>เลขอ้างอิงการจอง</span>
          <strong data-portal-ref>${esc(clean(b.ref, '—'))}</strong>
          <small>${esc(typeLabel)} · ${units} ${esc(unitLabel)}</small>
        </div>
      </div>
      ${status === 'cancelled' ? `<div class="portal-cancelled" role="alert"><strong>รายการจองนี้ถูกยกเลิกแล้ว</strong><span>${esc(clean(b.rejectReason, 'หากต้องการจองใหม่หรือสอบถามคิวรถ กรุณาติดต่อร้านทาง LINE หรือโทร'))}</span></div>` : ''}
      ${showDeadline ? `<div class="portal-deadline" data-hold-expires="${esc(b.holdExpiresAt)}">
        <span class="portal-deadline-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg></span>
        <div><strong>${deadlineCopy} ${esc(thaiDateTime(b.holdExpiresAt))} น.</strong><span data-hold-countdown>กำลังคำนวณเวลาคงเหลือ…</span></div>
      </div>` : ''}
      <div class="portal-facts">
        <div class="portal-fact"><span>วันรับรถ</span><strong>${esc(pickupText)}</strong></div>
        <div class="portal-fact"><span>วันคืนรถ</span><strong>${esc(returnText)}</strong></div>
        ${clean(b.destinationProvinceName, '') ? `<div class="portal-fact" data-portal-destination><span>จังหวัดปลายทาง</span><strong>${esc(clean(b.destinationProvinceName, ''))}</strong><small>${esc(clean(b.destinationZoneLabel, ''))}${num(b.provinceMultiplier) > 0 && clean(b.destinationZone, '') === 'upcountry' ? ' · ตัวคูณ ' + num(b.provinceMultiplier).toFixed(2) : ''}</small></div>` : ''}
        <div class="portal-fact"><span>รถที่จัดให้</span><strong>${esc(vehicleName)}</strong><small>${esc(plateBits || 'รายละเอียดรถตามที่ตรวจรับ')}</small></div>
        <div class="portal-fact"><span>ประเภทการเช่า</span><strong>${esc(typeLabel)} · ${units} ${esc(unitLabel)}</strong><small>อัตรา ${baht(b.rate)} / ${esc(unitLabel)}</small></div>
      </div>`;
  }

  function renderFinance() {
    const d = state.data;
    const b = d.booking;
    const s = d.settings || {};
    const p = s.paymentInfo || {};
    const node = $('#portal-finance-body');
    if (!node) return;
    const bankName = clean(s.bankName || p.bankName, '');
    const accountNo = clean(s.bankAccountNo || p.accountNo, '');
    const accountName = clean(s.bankAccountName || p.accountName, '');
    const promptpay = clean(s.promptpayId || p.promptpay, '');
    const note = clean(s.paymentNote || p.note, '');

    const rentalTotal = num(b.rentalTotal ?? b.total);
    const rate = num(b.rate);
    const units = Math.max(1, Math.round(num(b.billingUnits ?? b.rentalDays, 1)));
    const unitLabel = clean(b.unitLabel, b.rentalType === 'monthly' ? 'เดือน' : 'วัน');
    const deliveryFee = num(b.deliveryFee);
    const discount = num(b.discount);
    const depositAmount = num(b.bookingDepositAmount);
    const insuranceAmount = num(b.insuranceDepositAmount);
    const pickupBalance = num(b.pickupBalance ?? b.balanceDueOnPickup ?? b.balanceDue);
    const paidAmount = num(b.paidAmount);
    const status = clean(b.status, 'pending');
    const depositHot = status === 'confirmed' && !['confirmed'].includes(clean(b.depositStatus)) && depositAmount > 0;
    const insuranceNote = insuranceStateText(b);
    const insuranceDetail = /ชำระวันรับรถ|คืนเมื่อคืนรถ/.test(insuranceNote)
      ? insuranceNote
      : 'ชำระวันรับรถ · คืนเมื่อคืนรถ — ' + insuranceNote;

    node.innerHTML = `
      <div class="portal-pay-grid">
        <div class="portal-finance-table" role="table" aria-label="ตารางแจกแจงยอดชำระ">
          <div class="portal-finance-row" role="row" data-finance-row="rental">
            <span role="cell">ค่าเช่ารวม<small>${esc(clean(b.rentalTypeLabel, 'รายวัน'))} ${units} ${esc(unitLabel)} × ${baht(rate)}${deliveryFee ? ' + รับ–ส่ง ' + baht(deliveryFee) : ''}${discount ? ' − ส่วนลด ' + baht(discount) : ''}</small></span>
            <strong role="cell">${baht(rentalTotal)}</strong>
          </div>
          <div class="portal-finance-row is-highlight${depositHot ? ' is-due' : ''}" role="row" data-finance-row="deposit">
            <span role="cell"><b>ค่ามัดจำจอง</b><small>${esc(depositStateText(b))}</small></span>
            <strong role="cell">${baht(depositAmount)}</strong>
          </div>
          <div class="portal-finance-row" role="row" data-finance-row="insurance">
            <span role="cell"><b>ค่าประกันรถ</b><small>${esc(insuranceDetail)}</small></span>
            <strong role="cell">${baht(insuranceAmount)}</strong>
          </div>
          <div class="portal-finance-row is-total" role="row" data-finance-row="pickup-balance">
            <span role="cell">ยอดคงเหลือวันรับรถ<small>ค่าเช่าส่วนที่เหลือ + ค่าประกันรถ (ถ้ายังไม่ชำระวันรับรถ)</small></span>
            <strong role="cell">${baht(pickupBalance)}</strong>
          </div>
          <div class="portal-finance-row is-muted" role="row" data-finance-row="paid">
            <span role="cell">ชำระแล้วทั้งหมด</span>
            <strong role="cell">${baht(paidAmount)}</strong>
          </div>
        </div>
        <div class="portal-payment-box" aria-label="ข้อมูลการโอนเงิน">
          <h3>ช่องทางโอนเงิน</h3>
          <dl class="portal-bank">
            <div><dt>ธนาคาร</dt><dd>${esc(bankName || 'ติดต่อร้านเพื่อขอข้อมูลบัญชี')}</dd></div>
            <div><dt>ชื่อบัญชี</dt><dd>${esc(accountName || '—')}</dd></div>
            <div class="portal-bank-acct"><dt>เลขที่บัญชี</dt><dd><span class="portal-acct-no" data-account-no>${esc(accountNo || '—')}</span>${accountNo ? `<button type="button" class="btn btn-gold btn-sm portal-copy-btn" id="copy-account" data-copy-value="${esc(accountNo)}" data-copy-label="เลขบัญชี">คัดลอกเลขบัญชี</button>` : ''}</dd></div>
            ${promptpay ? `<div class="portal-bank-acct"><dt>PromptPay</dt><dd><span class="portal-acct-no" data-promptpay-id>${esc(promptpay)}</span><button type="button" class="btn btn-outline-navy btn-sm portal-copy-btn" id="copy-promptpay" data-copy-value="${esc(promptpay)}" data-copy-label="PromptPay">คัดลอก</button></dd></div>` : ''}
          </dl>
          ${note ? `<p class="portal-payment-note">${esc(note)}</p>` : ''}
          <p class="portal-payment-warn"><strong>โอนแล้วอย่าลืมแจ้งโอน</strong> พร้อมแนบสลิปในหัวข้อถัดไป ระบบจะส่ง Flex แจ้งแอดมินและยืนยันกลับทาง LINE โดยอัตโนมัติ</p>
        </div>
      </div>`;
  }

  function slipResultHtml(result) {
    if (!result) return '';
    const slip = result.slip || {};
    const identity = result.identityDocument || result.identity || null;
    const identityText = identity ? ' · แนบ' + esc(IDENTITY_TYPE_LABEL[clean(identity.docType)] || 'เอกสารยืนยันตัวตน') + 'แล้ว' : '';
    const count = Array.isArray(result.notifications) ? result.notifications.filter((n) => n && n.ok !== false).length : 0;
    return `<div class="portal-result portal-result--success" id="slip-result" role="status">
      <span class="portal-result-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>
      <div>
        <strong>${state.demo ? 'โหมดตัวอย่าง: จำลองการส่งแจ้งโอน + เอกสารแล้ว' : 'ส่งแจ้งโอนและเอกสารแล้ว · รอแอดมินตรวจสอบ'}</strong>
        <p>ยอดโอน ${baht(result.amount)} · วันที่ ${esc(thaiDate(result.transferDate))}${result.transferTime ? ' เวลา ' + esc(result.transferTime) + ' น.' : ''} · ${esc(METHOD_LABEL[result.method] || result.method || 'โอนเงิน')}${slip.hasImage || result.hasImage ? ' · แนบรูปสลิปแล้ว' : ''}${identityText}</p>
        ${state.demo ? '<p>หน้านี้เป็นข้อมูลสมมติ ยังไม่มีการส่งข้อมูลขึ้นเซิร์ฟเวอร์จริง</p>' : `<p>ระบบแจ้งเตือน LINE แล้ว ${count} รายการ — สถานะมัดจำจะเปลี่ยนเป็น “ยืนยันมัดจำแล้ว” เมื่อร้านตรวจสอบยอดและเอกสารเรียบร้อย</p>`}
      </div>
    </div>`;
  }

  function identityResultHtml(doc) {
    if (!doc) return '';
    const label = IDENTITY_TYPE_LABEL[clean(doc.docType)] || clean(doc.docTypeLabel, 'เอกสารยืนยันตัวตน');
    const sourceLabel = IDENTITY_SOURCE_LABEL[clean(doc.source)] || clean(doc.sourceLabel, 'หน้าเว็บ');
    return `<div class="portal-result portal-result--success" id="identity-result" role="status">
      <span class="portal-result-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>
      <div>
        <strong>${state.demo ? 'โหมดตัวอย่าง: จำลองการส่งเอกสารยืนยันตัวตนแล้ว' : 'ส่งเอกสารยืนยันตัวตนแล้ว · รอแอดมินตรวจสอบ'}</strong>
        <p>${esc(label)} · ${esc(thaiDateTime(doc.createdAt || new Date().toISOString()))} · ส่งผ่าน ${esc(sourceLabel)} — เอกสารบันทึกเข้าที่การจองเดียวกันกับสลิป</p>
      </div>
    </div>`;
  }

  function slipsHistoryHtml(slips) {
    if (!slips || !slips.length) return '';
    const badge = (status) => {
      if (status === 'verified') return '<span class="portal-pill portal-pill--ok">ยืนยันยอดแล้ว</span>';
      if (status === 'rejected') return '<span class="portal-pill portal-pill--danger">ต้องส่งใหม่</span>';
      return '<span class="portal-pill portal-pill--warn">รอตรวจสอบ</span>';
    };
    return `<div class="portal-history-block">
      <h3>รายการแจ้งโอนที่ส่งไว้</h3>
      <ul class="portal-history-list">
        ${slips.map((s) => `<li>
          <div class="portal-history-main">
            <strong>${baht(s.amount)} · ${esc(METHOD_LABEL[s.method] || s.method || 'โอนเงิน')}</strong>
            <span>${esc(thaiDate(s.transferDate))}${s.transferTime ? ' · ' + esc(s.transferTime) + ' น.' : ''}${s.hasImage ? ' · มีรูปสลิป' : ''}${s.note ? ' · ' + esc(s.note) : ''}</span>
            ${s.status === 'rejected' && s.rejectReason ? `<span class="portal-history-reason">เหตุผล: ${esc(s.rejectReason)}</span>` : ''}
          </div>
          ${badge(clean(s.status, 'submitted'))}
        </li>`).join('')}
      </ul>
    </div>`;
  }

  function identityHistoryHtml(docs) {
    if (!docs || !docs.length) return '';
    const badge = (status) => {
      if (status === 'verified') return '<span class="portal-pill portal-pill--ok">ตรวจสอบแล้ว</span>';
      if (status === 'rejected') return '<span class="portal-pill portal-pill--danger">ต้องส่งใหม่</span>';
      return '<span class="portal-pill portal-pill--warn">รอตรวจสอบ</span>';
    };
    return `<div class="portal-history-block" data-identity-history>
      <h3>เอกสารยืนยันตัวตนที่ส่งไว้</h3>
      <ul class="portal-history-list">
        ${docs.map((d) => `<li>
          <div class="portal-history-main">
            <strong>${esc(IDENTITY_TYPE_LABEL[clean(d.docType)] || clean(d.docTypeLabel, 'เอกสารยืนยันตัวตน'))}${d.hasImage ? ' · มีรูปเอกสาร' : ''}</strong>
            <span>${esc(thaiDateTime(d.createdAt))} · ส่งผ่าน ${esc(IDENTITY_SOURCE_LABEL[clean(d.source)] || clean(d.sourceLabel, 'หน้าเว็บ'))}${d.originalName ? ' · ' + esc(d.originalName) : ''}</span>
            ${d.status === 'rejected' && d.rejectReason ? `<span class="portal-history-reason">เหตุผล: ${esc(d.rejectReason)}</span>` : ''}
          </div>
          ${badge(clean(d.status, 'submitted'))}
        </li>`).join('')}
      </ul>
    </div>`;
  }

  function identityUploadFieldsHtml(prefix = 'identity') {
    const id = (suffix) => prefix + '-' + suffix;
    return `<div class="portal-field-full portal-upload" data-identity-upload="${esc(prefix)}">
      <span class="portal-label">เอกสารยืนยันตัวตน <small>(จำเป็น · เลือกบัตรประชาชนหรือใบขับขี่อย่างน้อย 1 อย่าง)</small></span>
      <label class="portal-identity-type" for="${esc(id('doc-type'))}"><span>ประเภทเอกสาร</span>
        <select id="${esc(id('doc-type'))}" name="identityDocType" data-identity-doc-type="${esc(prefix)}">
          <option value="id_card">บัตรประชาชน</option>
          <option value="driver_license">ใบขับขี่</option>
        </select>
      </label>
      <div class="portal-upload-row">
        <label class="btn btn-outline-navy btn-sm portal-upload-btn" for="${esc(id('file'))}">เลือกรูปเอกสาร</label>
        <input id="${esc(id('file'))}" name="identityFile" type="file" accept="image/png,image/jpeg,image/webp,image/*" class="visually-hidden" data-identity-file="${esc(prefix)}">
        <span class="portal-upload-status" id="${esc(id('file-status'))}">ยังไม่ได้เลือกรูป</span>
      </div>
      <div class="portal-upload-preview" id="${esc(id('preview-wrap'))}" hidden>
        <img id="${esc(id('preview'))}" alt="ตัวอย่างเอกสารยืนยันตัวตนที่แนบ" width="96" height="96">
        <div>
          <strong id="${esc(id('preview-meta'))}"></strong>
          <button type="button" class="btn btn-outline-navy btn-sm" id="${esc(id('file-remove'))}" data-identity-remove="${esc(prefix)}">ลบรูปนี้ออก</button>
        </div>
      </div>
      <input type="hidden" id="${esc(id('image-data'))}" name="identityImageBase64" value="" data-identity-image-data="${esc(prefix)}">
      <p class="portal-form-hint">ส่งข้อมูลเข้าที่การจองนี้ทันที — ร้านจะเห็นทั้งจากเว็บไซต์และ LINE ในที่เดียวกัน</p>
    </div>`;
  }

  function slipFormHtml(b) {
    const today = todayBangkok();
    const maxDate = addDays(today, 1);
    const defaultAmount = num(b.bookingDepositAmount) > 0 ? num(b.bookingDepositAmount) : num(b.pickupBalance);
    return `<form id="slip-form" class="portal-form" novalidate>
      <div class="portal-form-grid">
        <label><span>ยอดโอน (บาท)</span><input id="slip-amount" name="amount" type="number" min="0.01" step="0.01" inputmode="decimal" value="${esc(plainAmount(defaultAmount))}" required></label>
        <label><span>วันที่โอน</span><input id="slip-date" name="transferDate" type="date" value="${today}" max="${maxDate}" required></label>
        <label><span>เวลาที่โอน</span><input id="slip-time" name="transferTime" type="time" value="${nowBangkokTime()}" required></label>
        <label><span>ช่องทางการโอน</span>
          <select id="slip-method" name="method">
            <option value="bank_transfer">โอนผ่านธนาคาร</option>
            <option value="promptpay">พร้อมเพย์ (PromptPay)</option>
            <option value="mobile_banking">โมบายแบงก์กิ้ง</option>
            <option value="other">อื่น ๆ</option>
          </select>
        </label>
        <label class="portal-field-full"><span>หมายเหตุ (ถ้ามี)</span><input id="slip-note" name="note" type="text" maxlength="300" autocomplete="off" placeholder="เช่น โอนจากบัญชีชื่อ… / เลขอ้างอิงรายการโอน"></label>
        <div class="portal-field-full portal-upload">
          <span class="portal-label">แนบรูปสลิปโอนมัดจำ <small>(จำเป็น · รองรับ JPG, PNG, WEBP — ระบบย่อขนาดให้อัตโนมัติ)</small></span>
          <div class="portal-upload-row">
            <label class="btn btn-outline-navy btn-sm portal-upload-btn" for="slip-file">เลือกรูปสลิป</label>
            <input id="slip-file" name="slipFile" type="file" accept="image/png,image/jpeg,image/webp,image/*" class="visually-hidden">
            <span class="portal-upload-status" id="slip-file-status">ยังไม่ได้เลือกรูป</span>
          </div>
          <div class="portal-upload-preview" id="slip-preview-wrap" hidden>
            <img id="slip-preview" alt="ตัวอย่างรูปสลิปที่แนบ" width="96" height="96">
            <div>
              <strong id="slip-preview-meta"></strong>
              <button type="button" class="btn btn-outline-navy btn-sm" id="slip-file-remove">ลบรูปนี้ออก</button>
            </div>
          </div>
          <input type="hidden" id="slip-image-data" name="slipImageBase64" value="">
        </div>
        ${identityUploadFieldsHtml('identity')}
      </div>
      <p id="slip-form-msg" class="portal-form-msg" role="status" hidden></p>
      <div class="portal-form-actions">
        <button type="submit" id="slip-submit" class="btn btn-gold btn-lg">ส่งสลิป + เอกสารยืนยันตัวตน</button>
        <span class="portal-form-hint">ส่งแล้วระบบจะแจ้งแอดมินทันที และส่งข้อความยืนยันกลับทาง LINE — ข้อมูลทั้งสองอย่างอยู่ในการจองเดียวกัน</span>
      </div>
    </form>`;
  }

  function identityStandaloneHtml() {
    return `<div class="portal-subsection" data-identity-standalone>
      <h3>ส่งเอกสารยืนยันตัวตนเพิ่มเติม</h3>
      <p class="portal-form-hint">ใช้สำหรับส่งบัตรประชาชนหรือใบขับขี่ (เช่น กรณีส่งสลิปผ่าน LINE แล้ว หรือต้องการเพิ่มเอกสาร) เอกสารจะเข้าที่การจองนี้ทันที</p>
      <form id="identity-only-form" class="portal-form" novalidate>
        <div class="portal-form-grid">${identityUploadFieldsHtml('identity-only')}</div>
        <p id="identity-only-form-msg" class="portal-form-msg" role="status" hidden></p>
        <div class="portal-form-actions">
          <button type="submit" id="identity-only-submit" class="btn btn-gold btn-lg">ส่งเอกสารยืนยันตัวตน</button>
          <span class="portal-form-hint">เอกสารจะไปอยู่ที่การจองเดียวกันกับสลิป และแสดงในหลังบ้านแอดมินทันที</span>
        </div>
      </form>
    </div>`;
  }

  function renderSlip() {
    const d = state.data;
    const b = d.booking;
    const node = $('#slip-body');
    if (!node) return;
    const info = workflowInfo();
    const status = clean(b.status, 'pending');
    const deposit = clean(b.depositStatus, 'none');
    const depositAmount = Math.max(0, num(b.bookingDepositAmount));
    const canSubmit = state.demo
      ? (!['cancelled', 'returned', 'closed', 'picked_up'].includes(status) && depositAmount > 0 && deposit !== 'confirmed' && deposit !== 'review')
      : (Boolean(b.canSubmitSlip) && depositAmount > 0 && deposit !== 'review');
    const canIdentity = state.demo
      ? (status === 'confirmed' && deposit !== 'confirmed')
      : (b.canSubmitIdentity !== undefined ? Boolean(b.canSubmitIdentity) : status === 'confirmed');
    const hasSlipHistory = Array.isArray(d.slips) && d.slips.length > 0;
    let body = '';
    if (state.lastSlipResult) body += slipResultHtml(state.lastSlipResult);
    if (state.lastIdentityResult) body += identityResultHtml(state.lastIdentityResult);
    if (state.demo && info.approved && !info.depositDone && info.currentKey === 'deposit') {
      body += `<div class="portal-demo-next" data-demo-next-step>
        <div><strong>โหมดตัวอย่าง: เดินต่อทีละขั้น</strong><p>คุณสามารถทดลองส่งสลิปหรือข้ามไปจำลองร้านยืนยันมัดจำ แล้วไปขั้นที่ 2 เซ็นลายมือจริงได้ทันที</p></div>
        <button type="button" class="btn btn-gold btn-sm" id="demo-confirm-deposit" data-demo-confirm-deposit>จำลองร้านยืนยันมัดจำ → ขั้นที่ 2</button>
      </div>`;
    }
    if (canSubmit) {
      body += slipFormHtml(b);
    } else {
      let reason = 'ขณะนี้ยังไม่เปิดให้แจ้งโอนผ่านหน้าเว็บ กรุณาติดต่อร้านทาง LINE';
      if (status === 'cancelled') reason = 'รายการจองนี้ถูกยกเลิกแล้ว จึงไม่สามารถแจ้งโอนหรือแนบสลิปได้';
      else if (status === 'pending' || status === 'new') reason = 'รอแอดมินอนุมัติการจองก่อน จึงจะแจ้งโอนมัดจำจองได้ — ระบบจะส่ง Flex แจ้งเตือนพร้อมลิงก์แจ้งโอนเมื่ออนุมัติแล้ว';
      else if (status === 'picked_up') reason = 'รายการนี้เข้าสู่ขั้นตอนรับรถแล้ว ไม่ต้องแจ้งโอนมัดจำอีก — หากต้องการส่งเอกสารยืนยันตัวตนเพิ่มเติม สามารถส่งได้ด้านล่าง';
      else if (status === 'returned' || status === 'closed') reason = 'รายการนี้เข้าสู่ขั้นตอนรับรถ/คืนรถแล้ว ไม่ต้องแจ้งโอนมัดจำอีก';
      else if (info.zeroDeposit && (status === 'confirmed' || info.approved)) reason = 'รายการจองนี้ไม่ต้องชำระมัดจำจอง — ข้ามไปขั้นที่ 2 เซ็นสัญญาออนไลน์ได้เลย';
      else if (deposit === 'review') reason = 'ได้รับสลิปและเอกสารแล้ว · รอร้านตรวจสอบยอดและยืนยันมัดจำ — ยังไม่เปิดขั้นที่ 2 จนกว่าจะยืนยัน (ระบบจะแจ้งเตือนเมื่อพร้อม)';
      else if (deposit === 'confirmed') reason = 'ร้านยืนยันรับมัดจำการจองนี้แล้ว ไม่ต้องส่งสลิปซ้ำ — ขั้นตอนต่อไปคือขั้นที่ 2 เซ็นสัญญาออนไลน์';
      body += `<div class="portal-notice"><span class="portal-notice-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg></span><p>${esc(reason)}</p></div>`;
    }
    if (canIdentity && (!canSubmit || hasSlipHistory)) body += identityStandaloneHtml();
    body += slipsHistoryHtml(d.slips);
    body += identityHistoryHtml(d.identityDocuments);
    node.innerHTML = body;
  }

  function docCardHtml(doc, label) {
    const viewUrl = clean(doc.viewUrl);
    const isContract = doc.docType === 'contract';
    const isSuperseded = clean(doc.status) === 'superseded';
    const isSigned = clean(doc.status) === 'signed' || Boolean(doc.signedAt);
    const lessorSigned = Boolean(doc.lessorSignedAt);
    const customerLabel = isSigned
      ? (clean(doc.signatureMethod) === 'handwritten_canvas' ? 'ลงนามด้วยลายมือชื่อแล้ว' : 'ลงนามออนไลน์แล้ว') + (doc.signerName ? ' โดย ' + doc.signerName : '')
      : '';
    const bilateralLabel = isSuperseded
      ? 'ฉบับเดิม (เก็บเป็นประวัติ)'
      : (isContract && isSigned
        ? (lessorSigned ? 'ลงนามครบสองฝ่ายแล้ว' + (doc.lessorSignerName ? ' · ผู้ให้เช่า ' + doc.lessorSignerName : '') : 'รอผู้ให้เช่าลงนาม')
        : '');
    const metaBits = [
      'ฉบับที่ ' + Math.max(1, Math.round(num(doc.version, 1))),
      doc.issuedAt ? 'ออกเมื่อ ' + thaiDateTime(doc.issuedAt) : '',
      customerLabel,
      bilateralLabel,
    ].filter(Boolean).join(' · ');
    const btn = viewUrl
      ? `<a class="btn btn-gold btn-sm" href="${esc(viewUrl)}" target="_blank" rel="noopener">เปิดดู / พิมพ์ A4</a>`
      : (state.demo && isContract
        ? '<button type="button" class="btn btn-gold btn-sm" data-open-demo-contract>เปิดดูใบจองรถ / พิมพ์ A4</button>'
        : '<span class="portal-pill portal-pill--muted">ยังไม่มีลิงก์เอกสาร</span>');
    return `<article class="portal-doc-card" data-doc-type="${esc(doc.docType || '')}" data-doc-status="${esc(doc.status || '')}" data-signing-status="${esc(doc.signingStatus || '')}">
      <span class="portal-doc-mark" aria-hidden="true">${isContract ? 'ใบจอง' : 'บิล'}</span>
      <div class="portal-doc-info">
        <span class="portal-doc-kicker">${esc(label)}${isSuperseded ? ' · ฉบับเดิม' : ''}</span>
        <strong>${esc(clean(doc.docNo, '—'))}</strong>
        <small>${esc(metaBits)}</small>
      </div>
      ${btn}
    </article>`;
  }

  function preliminarySummaryHtml() {
    const d = state.data;
    const b = d.booking;
    const rentalTotal = num(b.rentalTotal ?? b.total);
    const depositAmount = num(b.bookingDepositAmount);
    const insuranceAmount = num(b.insuranceDepositAmount);
    const pickupBalance = num(b.pickupBalance ?? b.balanceDueOnPickup);
    return `<div class="portal-doc-pending" data-documents-pending>
      <div class="portal-doc-pending-head">
        <strong>ยังไม่มีเอกสารทางการที่ออกโดยร้าน — ระหว่างนี้ดูสรุปยอดและเงื่อนไขเบื้องต้นได้</strong>
        <span>เมื่อแอดมินออกใบแจ้งหนี้/สัญญา เอกสาร A4 จะปรากฏที่นี่และส่งลิงก์มาให้ทาง LINE</span>
      </div>
      <div class="portal-doc-pending-grid">
        <div class="portal-mini-finance">
          <div><span>ค่าเช่ารวม</span><strong>${baht(rentalTotal)}</strong></div>
          <div><span>ค่ามัดจำจอง (โอนตอนนี้)</span><strong>${baht(depositAmount)}</strong></div>
          <div><span>ค่าประกันรถ (ชำระวันรับรถ · คืนเมื่อคืนรถ)</span><strong>${baht(insuranceAmount)}</strong></div>
          <div class="is-total"><span>ยอดคงเหลือวันรับรถ</span><strong>${baht(pickupBalance)}</strong></div>
        </div>
        <div class="portal-preliminary-terms">
          <h3>เงื่อนไขสำคัญเบื้องต้น</h3>
          <ul>
            <li>ผู้เช่าต้องแสดง<strong>บัตรประชาชนตัวจริง</strong>และ<strong>ใบขับขี่ที่ยังใช้ได้</strong>ตอนรับรถ</li>
            <li>ตรวจสภาพรถและอุปกรณ์ร่วมกับร้านก่อนรับรถ และส่งคืนในสภาพเดิม</li>
            <li>ค่าประกันรถชำระวันรับรถและได้รับคืนเมื่อคืนรถครบถ้วนไม่มีค่าเสียหาย</li>
            <li>คืนรถช้ากว่ากำหนดคิดค่าเช่าเพิ่มตามอัตรารายวัน</li>
            <li>รายละเอียดและข้อตกลงฉบับเต็มจะระบุในสัญญาเช่าทางการของร้าน</li>
          </ul>
        </div>
      </div>
    </div>`;
  }

  function step3SignedBannerHtml(info, invoices, contracts) {
    if (!info.signedAt) return '';
    const b = state.data.booking;
    const signerName = clean(b.contractSignerName || (b.customer && b.customer.name) || b.customerName, 'ลูกค้า');
    const rawSignature = clean(b.contractSignatureImage);
    const signatureImage = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(rawSignature) && rawSignature.length <= 520000 ? rawSignature : '';
    const lessorSignedAt = clean(b.lessorSignedAt);
    const lessorSignerName = clean(b.lessorSignerName);
    const rawLessorSignature = clean(b.lessorSignatureImage);
    const lessorSignatureImage = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(rawLessorSignature) && rawLessorSignature.length <= 520000 ? rawLessorSignature : '';
    const bothDocs = invoices.length > 0 && contracts.length > 0;
    const statusHeadline = lessorSignedAt
      ? `${state.demo ? 'โหมดตัวอย่าง: ' : ''}สัญญาลงนามครบทั้งสองฝ่ายแล้ว · เอกสารฉบับสมบูรณ์พร้อมเปิดดู`
      : `${state.demo ? 'โหมดตัวอย่าง: ' : ''}ลงนามผู้เช่าเรียบร้อย · ขั้นที่ 3/3 รอผู้ให้เช่าลงนาม (ใบแจ้งหนี้พร้อมแล้ว)`;
    return `<div class="portal-result portal-result--success" id="documents-signed-banner" data-step3-ready data-signing-status="${lessorSignedAt ? 'completed' : 'pending_lessor'}" role="status">
      <span class="portal-result-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>
      <div>
        <strong>${statusHeadline}</strong>
        <p>ผู้เช่าลงนาม ${esc(signerName)} · เมื่อ ${esc(thaiDateTime(info.signedAt))} น.${lessorSignedAt ? ` · ผู้ให้เช่าลงนาม ${esc(lessorSignerName || 'ผู้มีอำนาจลงนาม')} เมื่อ ${esc(thaiDateTime(lessorSignedAt))} น.` : ' · อยู่ระหว่างรอผู้มีอำนาจฝั่งร้านลงนาม'}${bothDocs ? ' · เปิดดูหรือบันทึก PDF A4 ได้จากรายการด้านล่าง' : ''}</p>
        ${signatureImage ? `<figure class="portal-signed-signature" data-step3-signature>
          <img src="${esc(signatureImage)}" alt="ลายมือชื่อจริงของผู้ลงนาม ${esc(signerName)}" data-signed-signature-img>
          <figcaption>ลายมือชื่อจริงที่ลูกค้าเซ็นบนหน้าจอ (บันทึกไว้ในสัญญา A4)${state.demo ? ' · ภาพตัวอย่างในโหมดทดลอง' : ''}</figcaption>
        </figure>` : ''}
        ${lessorSignatureImage ? `<figure class="portal-signed-signature" data-step3-lessor-signature>
          <img src="${esc(lessorSignatureImage)}" alt="ลายมือชื่อจริงของผู้ให้เช่า ${esc(lessorSignerName || 'ผู้มีอำนาจลงนาม')}" data-lessor-signed-signature-img>
          <figcaption>ลายมือชื่อจริงของผู้มีอำนาจฝั่งผู้ให้เช่า (บันทึกไว้ในสัญญาฉบับสมบูรณ์ A4)</figcaption>
        </figure>` : ''}
      </div>
    </div>`;
  }

  function renderDocuments() {
    const d = state.data;
    const node = $('#documents-body');
    if (!node) return;
    const docs = d.documents || [];
    const invoices = docs.filter((doc) => doc && doc.docType === 'invoice');
    const contracts = docs.filter((doc) => doc && doc.docType === 'contract');
    const activeContracts = contracts.filter((doc) => clean(doc.status) !== 'superseded');
    const archivedContracts = contracts.filter((doc) => clean(doc.status) === 'superseded');
    const latestContract = activeContracts.length ? activeContracts[activeContracts.length - 1] : contracts[contracts.length - 1];
    const info = workflowInfo();
    let html = step3SignedBannerHtml(info, invoices, contracts);
    if (invoices.length) html += `<div class="portal-doc-group">${docCardHtml(invoices[invoices.length - 1], 'ใบแจ้งหนี้ / ใบเสร็จรับเงิน')}</div>`;
    if (latestContract) html += `<div class="portal-doc-group">${docCardHtml(latestContract, 'ใบจองรถ (สัญญาเช่ารถ) · Safeway Car Rentals')}</div>`;
    if (archivedContracts.length) {
      html += `<div class="portal-doc-group" data-contract-history>${archivedContracts.map((doc) => docCardHtml(doc, 'ประวัติใบจองรถฉบับเดิม')).join('')}</div>`;
    }
    if (!invoices.length || !contracts.length) html += preliminarySummaryHtml();
    if ((invoices.length || contracts.length) && (!invoices.length || !contracts.length)) {
      const note = info.signDone && !invoices.length
        ? 'ระบบกำลังออกใบแจ้งหนี้/ใบเสร็จอัตโนมัติหลังลงนาม — กรุณากดรีเฟรชหรือเปิดลิงก์ใหม่อีกครั้งหากไม่แสดง'
        : !invoices.length
          ? 'ใบแจ้งหนี้/ใบเสร็จจะออกโดยอัตโนมัติทันทีที่ลงนามสัญญาในขั้นที่ 2 สำเร็จ'
          : 'สัญญาฉบับทางการจะออกโดยอัตโนมัติเมื่อคุณยืนยันลงนามในขั้นที่ 2';
      html += `<p class="portal-hint portal-doc-note">${esc(note)}</p>`;
    }
    node.innerHTML = html;
  }

  function contractTermsHtml() {
    const depAmt = formatMoney(num(state.data && state.data.booking && state.data.booking.bookingDepositAmount, 1000) || 1000);
    return `<div class="portal-terms" tabindex="0" aria-label="เงื่อนไขใบจองรถและสัญญาเช่ารถ">
      <h3>เงื่อนไขใบจองรถ (สัญญาเช่ารถ) · บริษัท เซฟเวย์ลักซ์ซูรี่คาร์ส จำกัด</h3>
      <p><strong>* เงื่อนไขการจองรถ</strong></p>
      <ol>
        <li>โอนเงินจอง ${esc(depAmt)} บาท</li>
        <li>กรุณาส่งหลักฐานการโอนเงินจองทาง Line@ หรือ Facebook</li>
        <li>สงวนสิทธิ์การล็อกคิวรถให้ลูกค้าที่ชำระเงินจองแล้วเท่านั้น</li>
        <li>สงวนสิทธิ์ไม่คืนเงินจองกรณียกเลิกการเช่า กรุณาตรวจสอบข้อมูลในใบจองให้ถูกต้อง</li>
      </ol>
      <p><strong>* เอกสารวันรับรถ</strong></p>
      <ol>
        <li>แสดงบัตรประชาชนตัวจริง พร้อมใบขับขี่</li>
      </ol>
      <p><strong>* การส่งคืนรถ</strong></p>
      <ol>
        <li>คืนรถช้าได้ไม่เกิน 1 ชั่วโมงโดยไม่มีค่าปรับ ตั้งแต่ชั่วโมงที่ 2 ปรับชั่วโมงละ 200 บาท เกิน 400 บาทคิดเป็น 1 วัน เศษเกิน 30 นาทีคิดเป็น 1 ชั่วโมง</li>
        <li>ค่าทำความสะอาด 150 บาท หักจากเงินมัดจำ เฉพาะกรณีที่รถสกปรกเกินปกติ สอบถามรายละเอียดได้จากเจ้าหน้าที่</li>
      </ol>
      <p class="portal-terms-foot">การเซ็นลายมือชื่อจริงในกรอบและการกดยืนยันถือเป็นการแสดงเจตนาตกลงตามเงื่อนไขใบจองรถ (สัญญาเช่ารถ) ข้างต้น และระบบจะบันทึกลายมือชื่อ ชื่อ-นามสกุล เบอร์โทร และเวลาลงนามไว้ในใบจองรถฉบับทางการ A4</p>
    </div>`;
  }

  function buildDemoBookingFormHtml() {
    const d = state.data || {};
    const b = d.booking || {};
    const v = d.vehicle || {};
    const s = d.settings || {};
    const pi = (s.paymentInfo && typeof s.paymentInfo === 'object') ? s.paymentInfo : {};
    const slashDate = (iso) => {
      const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
      return m ? `${m[3]}/${m[2]}/${m[1]}` : '-';
    };
    const timeTh = (val) => {
      const str = clean(val, '09:00').replace(/\s*น\.?$/, '');
      return str ? `${str} น.` : '-';
    };
    const units = Math.max(1, Math.round(num(b.billingUnits, 1)));
    const unitLabel = clean(b.unitLabel, b.rentalType === 'monthly' ? 'เดือน' : 'วัน');
    const rate = round2(num(b.rate, 0));
    const baseRent = round2(rate * units);
    const deliveryFee = round2(num(b.deliveryFee, 0));
    const discount = round2(num(b.discount, 0));
    const rentalTotal = round2(num(b.rentalTotal ?? b.total, Math.max(0, baseRent + deliveryFee - discount)));
    const insurance = round2(num(b.insuranceDepositAmount, 3000));
    const grandTotal = round2(rentalTotal + insurance);
    const bookingDeposit = round2(num(b.bookingDepositAmount, 1000)) || 1000;
    const pickupBalance = round2(num(b.pickupBalance ?? b.balanceDueOnPickup, Math.max(0, grandTotal - bookingDeposit)));
    const deductAmount = round2(Math.max(0, grandTotal - pickupBalance));
    const logoUrl = new URL('assets/safeway-logo.png', location.href).href;
    const signerName = clean(b.contractSignerName || (b.customer && b.customer.name), 'ลูกค้า');
    const signerPhone = clean(b.contractSignerPhone || (b.customer && b.customer.phone), '-');
    const rawSig = clean(b.contractSignatureImage);
    const sigImg = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(rawSig) && rawSig.length <= 520000 ? rawSig : '';
    const refNo = clean(b.ref, 'BK-2569-0001');
    const docNo = clean(b.contractNo, 'CT-2569-0001');
    const shopLine = clean(s.lineId, '@603cjcmq');
    const bankName = clean(pi.bankName || s.bankName, 'ธนาคารกสิกรไทย');
    const accountName = clean(pi.accountName || s.bankAccountName, 'บริษัท เซฟเวย์ลักซ์ซูรี่คาร์ส จำกัด');
    const accountNo = clean(pi.accountNo || s.bankAccountNo, '219-1-10937-9');
    return `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ใบจองรถ ${esc(refNo)}</title><style>
      @page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      body{font-family:"Leelawadee UI","Sarabun","Noto Sans Thai","Tahoma",sans-serif;color:#222;background:#e9edf2;font-size:10pt;line-height:1.45}
      .tb{position:sticky;top:0;z-index:10;display:flex;justify-content:space-between;align-items:center;padding:10px 18px;background:#0d3b66;color:#fff;border-bottom:2px solid #1b86c9}
      .tb button{border:1px solid #7cc4ee;background:#1b86c9;color:#fff;padding:7px 14px;border-radius:999px;font-weight:700;cursor:pointer;font-family:inherit}
      .wrap{padding:18px 12px 30px;display:flex;justify-content:center}
      .sheet{width:210mm;height:297mm;background:#fff;box-shadow:0 16px 40px rgba(8,24,44,.18);padding:8mm 10mm 6mm;display:flex;flex-direction:column;overflow:hidden}
      .head{display:flex;justify-content:space-between;align-items:flex-start}.head-left{max-width:132mm}.head-left img{width:63mm;display:block;margin:0 0 1.6mm -1mm}
      .co{font-weight:700;font-size:12pt;color:#111;margin-bottom:.8mm}.info{color:#6b6b6b;font-size:9.6pt;line-height:1.5}
      .doc{text-align:right;padding-top:1mm}.doc .t{color:#1b86c9;font-size:25pt;font-weight:700;line-height:1.1}.doc .no{font-size:14pt;font-weight:700;color:#111;margin-top:1mm}.doc .sub{font-size:8.2pt;color:#6b6b6b;margin-top:.8mm}
      .rule{height:1.4mm;background:#1b86c9;margin:2.2mm 0 0}
      table.info-grid{width:100%;border-collapse:collapse;table-layout:fixed}table.info-grid td{padding:1.4mm 0;border-bottom:.4pt solid #ececec;vertical-align:middle}
      table.info-grid .lbl{color:#7a7a7a;font-size:9.6pt}table.info-grid .val{font-weight:700;color:#161616;font-size:10.3pt}
      table.price{width:100%;border-collapse:collapse;margin-top:2.2mm;table-layout:fixed}
      table.price th{background:#e9f3fb;color:#1b86c9;font-weight:700;font-size:9.8pt;padding:1.7mm 2mm;text-align:right}table.price th:first-child{text-align:left}
      table.price thead tr{border-bottom:1pt solid #1b86c9}table.price td{padding:1.5mm 2mm;border-bottom:.4pt solid #ededed;text-align:right;font-size:10pt}table.price td:first-child{text-align:left}
      table.price tr.after td{background:#f1f6fb;font-weight:700;border-bottom:none}
      table.price tr.grand td{border-bottom:none;font-weight:700;font-size:12pt;padding-top:1.8mm;padding-bottom:1.2mm}table.price tr.grand td:last-child{color:#1b6fc0;font-size:14pt}
      table.price tr.deduct td{border-bottom:none;color:#555;padding-top:.5mm;padding-bottom:1.2mm}table.price tr.deduct td:last-child{color:#2f9e58;font-weight:700;font-size:10.6pt}
      table.price tr.balance td{background:#e9f3fb;font-weight:700;font-size:10.8pt;border-bottom:none;padding:1.7mm 2mm}
      table.price tr.balance td:first-child{border-radius:1.2mm 0 0 1.2mm}table.price tr.balance td:last-child{border-radius:0 1.2mm 1.2mm 0;color:#d93025;font-size:12.5pt}
      .terms{display:flex;gap:8mm;margin-top:2.8mm}.terms .col-l{width:47%}.terms .col-r{width:53%}
      .sec{font-weight:700;color:#111;font-size:10.1pt;margin-bottom:.5mm}.item{padding-left:5mm;text-indent:-5mm;font-size:9.4pt;line-height:1.5;color:#222}.gap{height:2.2mm}
      .pay{margin-top:2.8mm}.pay-row{display:flex;font-size:9.6pt;line-height:1.55}.pay-row .k{width:31mm;color:#7a7a7a}.pay-row .v{font-weight:700;color:#161616}
      .sign{display:flex;gap:6mm;margin:2.6mm 0 2mm auto;width:126mm;align-items:flex-end}.sign .box{flex:1;text-align:center}
      .sig-slot{min-height:11mm;max-height:14mm;display:flex;align-items:flex-end;justify-content:center;padding-bottom:.8mm}
      .sig-slot img{display:block;max-width:100%;max-height:13mm;object-fit:contain}.line{border-bottom:.6pt solid #bdbdbd}
      .cap{font-size:10pt;color:#444;margin-top:1.1mm;font-weight:700}.sig-meta{font-size:7.4pt;color:#555;line-height:1.32;margin-top:.5mm}
      .endline{border-top:.6pt solid #cfcfcf;margin-top:auto;padding-top:1.4mm;text-align:right;color:#6b6b6b;font-size:9.4pt}
      @media print{.tb{display:none}.wrap{padding:0}.sheet{box-shadow:none}}
    </style></head><body>
      <div class="tb"><strong>ใบจองรถ ${esc(refNo)} (โหมดตัวอย่าง)</strong><button type="button" onclick="window.print()">พิมพ์ / บันทึก PDF A4</button></div>
      <div class="wrap"><article class="sheet">
        <div class="head"><div class="head-left"><img src="${esc(logoUrl)}" alt="Safeway Car Rentals"><div class="co">บริษัท เซฟเวย์ลักซ์ซูรี่คาร์ส จำกัด</div><div class="info">ตลาดสบายใจ 2/7 ห้อง A03 ถนนบรมราชชนนี แขวงศาลาธรรมสพน์ เขตทวีวัฒนา กรุงเทพฯ 10170<br>เลขประจำตัวผู้เสียภาษี 0105568037395 · โทร 081-619-9245<br>safewaycarrentals789@gmail.com · Line: ${esc(shopLine)}</div></div><div class="doc"><div class="t">ใบจองรถ</div><div class="no">${esc(refNo)}</div><div class="sub">${esc(docNo)} · ฉบับที่ 1</div></div></div>
        <div class="rule"></div>
        <table class="info-grid"><colgroup><col style="width:36mm"><col style="width:66mm"><col style="width:40mm"><col></colgroup>
          <tr><td class="lbl">ชื่อผู้จอง</td><td class="val">${esc(signerName)}</td><td class="lbl">เบอร์ติดต่อ</td><td class="val">${esc(signerPhone)}</td></tr>
          <tr><td class="lbl">รถที่จอง</td><td class="val">${esc(clean(v.name || b.vehicleName, 'รถเช่าตามที่ตกลง'))}</td><td class="lbl">บริษัท</td><td class="val">-</td></tr>
          <tr><td class="lbl">วันที่ออกเอกสาร</td><td class="val">${esc(slashDate(todayBangkok()))}</td><td class="lbl">จังหวัดปลายทาง</td><td class="val">${esc(clean(b.destinationProvinceName, 'กรุงเทพมหานคร'))}</td></tr>
          <tr><td class="lbl">วันที่รับ - คืนรถ</td><td class="val" colspan="3">${esc(slashDate(b.pickupDate))} ${esc(timeTh(b.pickupTime))} — ${esc(slashDate(b.returnDate))} ${esc(timeTh(b.returnTime))}</td></tr>
          <tr><td class="lbl">ระยะเวลาเช่า</td><td class="val">${esc(formatMoney(units) + ' ' + unitLabel)}</td><td class="lbl">เวลารับรถ</td><td class="val">${esc(timeTh(b.pickupTime))}</td></tr>
          <tr><td class="lbl">สถานที่รับรถ</td><td class="val">${esc(clean(b.customerNote, '-').slice(0, 60))}</td><td class="lbl">เวลาคืนรถ</td><td class="val">${esc(timeTh(b.returnTime))}</td></tr>
        </table>
        <table class="price"><colgroup><col style="width:46%"><col style="width:14%"><col style="width:20%"><col style="width:20%"></colgroup>
          <thead><tr><th>รายการ</th><th>จำนวน</th><th>ราคาต่อหน่วย</th><th>จำนวนเงิน</th></tr></thead>
          <tbody>
            <tr><td>ค่าเช่ารถ</td><td>${esc(formatMoney(units))}</td><td>${esc(formatMoney(rate))}</td><td>${esc(formatMoney(baseRent))}</td></tr>
            ${deliveryFee > 0 ? `<tr><td>จัดส่งรถนอกสถานที่</td><td>1</td><td>${esc(formatMoney(deliveryFee))}</td><td>${esc(formatMoney(deliveryFee))}</td></tr>` : ''}
            <tr class="after"><td>ยอดหลังหักส่วนลด</td><td></td><td></td><td>${esc(formatMoney(rentalTotal))}</td></tr>
            <tr><td>ค่ามัดจำ (คืนให้ ณ วันที่คืนรถ)</td><td>1</td><td>${esc(formatMoney(insurance))}</td><td>${esc(formatMoney(insurance))}</td></tr>
            <tr class="grand"><td>ยอดรวมทั้งสิ้น</td><td></td><td></td><td>${esc(formatMoney(grandTotal))} บาท</td></tr>
            <tr class="deduct"><td>หักเงินจอง (ชำระแล้ว)</td><td></td><td></td><td>${deductAmount > 0 ? '-' : ''}${esc(formatMoney(deductAmount))} บาท</td></tr>
            <tr class="balance"><td>ยอดคงเหลือชำระ ณ วันรับรถ</td><td></td><td></td><td>${esc(formatMoney(pickupBalance))} บาท</td></tr>
          </tbody>
        </table>
        <div class="terms">
          <div class="col-l"><div class="sec">* เงื่อนไขการจองรถ</div><div class="item">1. โอนเงินจอง ${esc(formatMoney(bookingDeposit))} บาท</div><div class="item">2. กรุณาส่งหลักฐานการโอนเงินจองทาง Line@ หรือ Facebook</div><div class="item">3. สงวนสิทธิ์การล็อกคิวรถให้ลูกค้าที่ชำระเงินจองแล้วเท่านั้น</div><div class="item">4. สงวนสิทธิ์ไม่คืนเงินจองกรณียกเลิกการเช่า กรุณาตรวจสอบข้อมูลในใบจองให้ถูกต้อง</div></div>
          <div class="col-r"><div class="sec">* เอกสารวันรับรถ</div><div class="item">1. แสดงบัตรประชาชนตัวจริง พร้อมใบขับขี่</div><div class="gap"></div><div class="sec">* การส่งคืนรถ</div><div class="item">1. คืนรถช้าได้ไม่เกิน 1 ชั่วโมงโดยไม่มีค่าปรับ ตั้งแต่ชั่วโมงที่ 2 ปรับชั่วโมงละ 200 บาท เกิน 400 บาทคิดเป็น 1 วัน เศษเกิน 30 นาทีคิดเป็น 1 ชั่วโมง</div><div class="item">2. ค่าทำความสะอาด 150 บาท หักจากเงินมัดจำ เฉพาะกรณีที่รถสกปรกเกินปกติ สอบถามรายละเอียดได้จากเจ้าหน้าที่</div></div>
        </div>
        <div class="pay"><div class="sec">ช่องทางการชำระเงิน</div><div class="pay-row"><span class="k">ธนาคาร</span><span class="v">${esc(bankName)}</span></div><div class="pay-row"><span class="k">ชื่อบัญชี</span><span class="v">${esc(accountName)}</span></div><div class="pay-row"><span class="k">เลขที่บัญชี</span><span class="v">${esc(accountNo)}</span></div><div class="pay-row"><span class="k">โอนเงินจอง</span><span class="v">${esc(formatMoney(bookingDeposit))} บาท</span></div></div>
        <div class="sign">
          <div class="box"><div class="sig-slot">${sigImg ? `<img src="${esc(sigImg)}" alt="ลายมือชื่อผู้จอง">` : ''}</div><div class="line"></div><div class="cap">ผู้จอง</div>${b.contractSignedAt ? `<div class="sig-meta"><strong>${esc(signerName)}</strong><br>วันที่ลงนาม: ${esc(thaiDateTime(b.contractSignedAt))}</div>` : ''}</div>
          <div class="box"><div class="sig-slot"></div><div class="line"></div><div class="cap">ผู้รับจอง</div></div>
        </div>
        <div class="endline">บริษัท เซฟเวย์ลักซ์ซูรี่คาร์ส จำกัด</div>
      </article></div>
    </body></html>`;
  }

  function openDemoBookingForm() {
    const html = buildDemoBookingFormHtml();
    try {
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank', 'noopener');
      if (!win) {
        showToast('กรุณาอนุญาตป๊อปอัปเพื่อเปิดหน้าใบจองรถ A4', true);
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) {
      showToast('ไม่สามารถเปิดใบจองรถตัวอย่างได้ในเบราว์เซอร์นี้', true);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Handwritten signature pad (pointer/touch + mouse, DPR-aware canvas)       */
  /* ------------------------------------------------------------------------ */

  const SIGNATURE_PAD_BG = '#fffdf7';
  const SIGNATURE_INK_COLOR = '#0c2340';
  const SIGNATURE_LINE_WIDTH = 2.6;
  const SIGNATURE_MIN_INK = 150;
  const SIGNATURE_MIN_WIDTH = 45;
  const SIGNATURE_MIN_HEIGHT = 12;
  const SIGNATURE_MIN_POINTS = 6;
  const SIGNATURE_MAX_EXPORT_WIDTH = 900;
  const SIGNATURE_EXPORT_MAX_BYTES = 330 * 1024;
  let signaturePad = null;

  function teardownSignaturePad() {
    if (!signaturePad) return;
    try { if (signaturePad.abort) signaturePad.abort.abort(); } catch (error) { /* ignore */ }
    try { if (signaturePad.resizeObserver) signaturePad.resizeObserver.disconnect(); } catch (error) { /* ignore */ }
    signaturePad = null;
  }

  function clearSignatureCanvasOnly() {
    if (!signaturePad) return;
    const ctx = signaturePad.ctx;
    const canvas = signaturePad.canvas;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = SIGNATURE_PAD_BG;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }

  function redrawSignatureStrokes() {
    if (!signaturePad) return;
    const ctx = signaturePad.ctx;
    ctx.strokeStyle = SIGNATURE_INK_COLOR;
    ctx.fillStyle = SIGNATURE_INK_COLOR;
    ctx.lineWidth = SIGNATURE_LINE_WIDTH;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    signaturePad.strokes.forEach((stroke) => {
      const pts = stroke.points || [];
      if (!pts.length) return;
      if (pts.length === 1) {
        ctx.beginPath();
        ctx.arc(pts[0].x, pts[0].y, SIGNATURE_LINE_WIDTH * 0.55, 0, Math.PI * 2);
        ctx.fill();
        return;
      }
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    });
  }

  function signatureMetrics(strokes) {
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

  function isSignatureInkAcceptable(metrics) {
    return Boolean(metrics && metrics.points >= SIGNATURE_MIN_POINTS
      && metrics.length >= SIGNATURE_MIN_INK
      && metrics.width >= SIGNATURE_MIN_WIDTH
      && metrics.height >= SIGNATURE_MIN_HEIGHT);
  }

  function resizeSignaturePad() {
    if (!signaturePad || !signaturePad.canvas) return;
    const canvas = signaturePad.canvas;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(3, Math.max(1, Number(window.devicePixelRatio) || 1));
    const newWidth = Math.round(rect.width);
    const newHeight = Math.round(rect.height);
    const previousWidth = signaturePad.cssWidth;
    const previousHeight = signaturePad.cssHeight;
    if (previousWidth > 0 && previousHeight > 0 && signaturePad.strokes.length && (newWidth !== previousWidth || newHeight !== previousHeight)) {
      const scaleX = newWidth / previousWidth;
      const scaleY = newHeight / previousHeight;
      signaturePad.strokes.forEach((stroke) => stroke.points.forEach((p) => { p.x *= scaleX; p.y *= scaleY; }));
    }
    signaturePad.cssWidth = newWidth;
    signaturePad.cssHeight = newHeight;
    signaturePad.dpr = dpr;
    canvas.width = Math.max(1, Math.round(newWidth * dpr));
    canvas.height = Math.max(1, Math.round(newHeight * dpr));
    signaturePad.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    clearSignatureCanvasOnly();
    redrawSignatureStrokes();
  }

  function exportSignaturePng() {
    if (!signaturePad || !signaturePad.canvas || !signaturePad.strokes.length) return '';
    const source = signaturePad.canvas;
    const ratio = (source.height || 1) / (source.width || 1);
    let targetWidth = Math.min(SIGNATURE_MAX_EXPORT_WIDTH, source.width || SIGNATURE_MAX_EXPORT_WIDTH);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const width = Math.max(280, Math.round(targetWidth));
      const height = Math.max(48, Math.round(width * ratio));
      const out = document.createElement('canvas');
      out.width = width;
      out.height = height;
      const ctx = out.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = SIGNATURE_PAD_BG;
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(source, 0, 0, width, height);
      let dataUrl = '';
      try { dataUrl = out.toDataURL('image/png'); } catch (error) { return ''; }
      if (dataUrl.startsWith('data:image/png;base64,')) {
        const b64 = dataUrl.slice('data:image/png;base64,'.length);
        const padding = b64.endsWith('==') ? 2 : (b64.endsWith('=') ? 1 : 0);
        const bytes = (b64.length * 3) / 4 - padding;
        if (bytes <= SIGNATURE_EXPORT_MAX_BYTES) return dataUrl;
      }
      targetWidth *= 0.78;
    }
    return '';
  }

  function updateSignaturePadUi() {
    const root = $('#sign-pad');
    const placeholder = $('#sign-pad-placeholder');
    const hidden = $('#sign-signature-image');
    const clearBtn = $('#sign-clear');
    const hasInk = Boolean(signaturePad && signaturePad.strokes.some((stroke) => stroke.points && stroke.points.length));
    const metrics = signaturePad ? signatureMetrics(signaturePad.strokes) : null;
    const ready = hasInk && isSignatureInkAcceptable(metrics);
    if (root) {
      root.dataset.hasInk = hasInk ? 'true' : 'false';
      root.dataset.signatureReady = ready ? 'true' : 'false';
    }
    if (placeholder) placeholder.hidden = hasInk;
    if (clearBtn) clearBtn.disabled = !hasInk;
    if (hidden) hidden.value = ready ? (exportSignaturePng() || '') : '';
  }

  function signaturePointFromClient(clientX, clientY) {
    if (!signaturePad) return { x: 0, y: 0 };
    const rect = signaturePad.canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(signaturePad.cssWidth, clientX - rect.left)),
      y: Math.max(0, Math.min(signaturePad.cssHeight, clientY - rect.top)),
    };
  }

  function beginSignatureStroke(clientX, clientY, pointerId = null) {
    if (!signaturePad) return;
    const point = signaturePointFromClient(clientX, clientY);
    const stroke = { points: [point] };
    signaturePad.strokes.push(stroke);
    signaturePad.activeStroke = stroke;
    signaturePad.activePointerId = pointerId;
    signaturePad.drawing = true;
    const root = $('#sign-pad');
    if (root) { root.dataset.hasInk = 'true'; root.dataset.signatureReady = 'false'; root.classList.remove('is-error'); }
    const placeholder = $('#sign-pad-placeholder');
    if (placeholder) placeholder.hidden = true;
    const hidden = $('#sign-signature-image');
    if (hidden) hidden.value = '';
    const ctx = signaturePad.ctx;
    ctx.fillStyle = SIGNATURE_INK_COLOR;
    ctx.beginPath();
    ctx.arc(point.x, point.y, SIGNATURE_LINE_WIDTH * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  function extendSignatureStroke(clientX, clientY) {
    if (!signaturePad || !signaturePad.drawing || !signaturePad.activeStroke) return;
    const stroke = signaturePad.activeStroke;
    const prev = stroke.points[stroke.points.length - 1];
    const point = signaturePointFromClient(clientX, clientY);
    if (Math.hypot(point.x - prev.x, point.y - prev.y) < 0.8) return;
    stroke.points.push(point);
    const ctx = signaturePad.ctx;
    ctx.strokeStyle = SIGNATURE_INK_COLOR;
    ctx.fillStyle = SIGNATURE_INK_COLOR;
    ctx.lineWidth = SIGNATURE_LINE_WIDTH;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(point.x, point.y);
    ctx.stroke();
  }

  function endSignatureStroke(pointerId = null) {
    if (!signaturePad || !signaturePad.drawing) return;
    if (pointerId !== null && signaturePad.activePointerId !== null && pointerId !== signaturePad.activePointerId) return;
    signaturePad.drawing = false;
    signaturePad.activeStroke = null;
    signaturePad.activePointerId = null;
    updateSignaturePadUi();
  }

  function clearSignaturePad() {
    if (!signaturePad) return;
    signaturePad.strokes = [];
    signaturePad.activeStroke = null;
    signaturePad.activePointerId = null;
    signaturePad.drawing = false;
    clearSignatureCanvasOnly();
    const root = $('#sign-pad');
    if (root) { root.dataset.hasInk = 'false'; root.dataset.signatureReady = 'false'; root.classList.remove('is-error'); }
    const placeholder = $('#sign-pad-placeholder');
    if (placeholder) placeholder.hidden = false;
    const hidden = $('#sign-signature-image');
    if (hidden) hidden.value = '';
    const clearBtn = $('#sign-clear');
    if (clearBtn) clearBtn.disabled = true;
    const msg = $('#sign-form-msg');
    if (msg) { msg.hidden = true; msg.textContent = ''; msg.className = 'portal-form-msg'; }
  }

  function validateSignaturePad() {
    if (!signaturePad) return { ok: false, error: 'ไม่พบกระดานเซ็นลายเซ็น กรุณาโหลดหน้าใหม่แล้วลองอีกครั้ง' };
    const metrics = signatureMetrics(signaturePad.strokes);
    if (!metrics.points) {
      return { ok: false, error: 'กรุณาเซ็นลายเซ็นจริงในกรอบด้วยนิ้วหรือเมาส์ก่อนกดยืนยัน (ใช้ชื่อพิมพ์หรือชื่อ LINE แทนลายเซ็นไม่ได้)' };
    }
    if (!isSignatureInkAcceptable(metrics)) {
      return { ok: false, error: 'ลายเซ็นสั้นเกินไปหรือเป็นการแตะจุดเดียว กรุณาเซ็นชื่อให้ชัดเจนในกรอบแล้วกดยืนยันอีกครั้ง' };
    }
    const dataUrl = exportSignaturePng();
    if (!dataUrl) return { ok: false, error: 'บันทึกลายเซ็นไม่สำเร็จ กรุณาล้างลายเซ็นแล้วเซ็นใหม่อีกครั้ง' };
    return { ok: true, dataUrl, metrics };
  }

  function setupSignaturePad() {
    teardownSignaturePad();
    const canvas = $('#sign-pad-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const root = $('#sign-pad');
      if (root) root.classList.add('is-unsupported');
      return;
    }
    const pad = {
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
    signaturePad = pad;
    const signal = pad.abort.signal;
    const clearBtn = $('#sign-clear');
    if (clearBtn) {
      clearBtn.disabled = true;
      clearBtn.addEventListener('click', (event) => { event.preventDefault(); clearSignaturePad(); }, { signal });
    }
    resizeSignaturePad();
    clearSignatureCanvasOnly();
    updateSignaturePadUi();

    if (typeof window.PointerEvent === 'function') {
      canvas.addEventListener('pointerdown', (event) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        event.preventDefault();
        try { canvas.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
        beginSignatureStroke(event.clientX, event.clientY, event.pointerId);
      }, { signal });
      canvas.addEventListener('pointermove', (event) => {
        if (!signaturePad || !signaturePad.drawing || event.pointerId !== signaturePad.activePointerId) return;
        event.preventDefault();
        extendSignatureStroke(event.clientX, event.clientY);
      }, { signal });
      const finish = (event) => {
        if (!signaturePad || !signaturePad.drawing) return;
        endSignatureStroke(event && event.pointerId != null ? event.pointerId : null);
      };
      canvas.addEventListener('pointerup', finish, { signal });
      canvas.addEventListener('pointercancel', finish, { signal });
      canvas.addEventListener('lostpointercapture', finish, { signal });
    } else {
      canvas.addEventListener('mousedown', (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        beginSignatureStroke(event.clientX, event.clientY, 'mouse');
      }, { signal });
      window.addEventListener('mousemove', (event) => {
        if (!signaturePad || !signaturePad.drawing || signaturePad.activePointerId !== 'mouse') return;
        extendSignatureStroke(event.clientX, event.clientY);
      }, { signal });
      window.addEventListener('mouseup', () => {
        if (!signaturePad || signaturePad.activePointerId !== 'mouse') return;
        endSignatureStroke('mouse');
      }, { signal });
      canvas.addEventListener('touchstart', (event) => {
        event.preventDefault();
        const touch = event.changedTouches && event.changedTouches[0];
        if (!touch) return;
        beginSignatureStroke(touch.clientX, touch.clientY, touch.identifier);
      }, { passive: false, signal });
      canvas.addEventListener('touchmove', (event) => {
        if (!signaturePad || !signaturePad.drawing) return;
        event.preventDefault();
        const touch = Array.from(event.changedTouches || []).find((item) => item.identifier === signaturePad.activePointerId) || (event.changedTouches && event.changedTouches[0]);
        if (touch) extendSignatureStroke(touch.clientX, touch.clientY);
      }, { passive: false, signal });
      const touchEnd = (event) => {
        if (!signaturePad || !signaturePad.drawing) return;
        const touch = Array.from(event.changedTouches || []).find((item) => item.identifier === signaturePad.activePointerId);
        if (touch) endSignatureStroke(touch.identifier);
      };
      canvas.addEventListener('touchend', touchEnd, { signal });
      canvas.addEventListener('touchcancel', touchEnd, { signal });
    }
    if (typeof window.ResizeObserver === 'function') {
      try {
        const observer = new window.ResizeObserver(() => {
          if (signaturePad === pad) resizeSignaturePad();
        });
        observer.observe(canvas);
        pad.resizeObserver = observer;
      } catch (error) { /* ignore */ }
    } else {
      window.addEventListener('resize', () => {
        if (signaturePad === pad) resizeSignaturePad();
      }, { signal });
    }
  }

  function renderSign() {
    const d = state.data;
    const b = d.booking;
    const node = $('#sign-body');
    if (!node) return;
    teardownSignaturePad();
    const status = clean(b.status, 'pending');
    const signedAt = clean(b.contractSignedAt);
    const contractDoc = (d.documents || []).filter((doc) => doc.docType === 'contract').slice(-1)[0] || null;
    const documentUrl = clean((contractDoc && contractDoc.viewUrl) || (!state.demo && b.contractUrl && !/[?&]step=sign(?:&|$)/.test(b.contractUrl) ? b.contractUrl : ''));
    const canSign = state.demo
      ? !signedAt && ['confirmed', 'picked_up'].includes(status)
      : Boolean(b.canSignContract);
    const latestResult = state.lastSignResult;
    const signerName = clean(b.contractSignerName || (latestResult && latestResult.contract && latestResult.contract.signerName), '');
    const docNo = clean((contractDoc && contractDoc.docNo) || (latestResult && latestResult.contract && latestResult.contract.docNo) || b.contractNo, '');
    const rawSignatureImage = clean(b.contractSignatureImage || (latestResult && (latestResult.signatureImage || (latestResult.contract && latestResult.contract.signatureImage))) || '');
    const signatureImage = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(rawSignatureImage) && rawSignatureImage.length <= 520000 ? rawSignatureImage : '';
    const displaySigner = signerName || clean((b.customer && b.customer.name), 'ลูกค้า');

    let html = '';
    if (signedAt) {
      const isHandwritten = Boolean(signatureImage) || clean(contractDoc && contractDoc.signatureMethod, '') === 'handwritten_canvas';
      html += `<div class="portal-result portal-result--success" id="sign-result" role="status" data-signed="true">
        <span class="portal-result-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg></span>
        <div>
          <strong>${state.demo && latestResult ? 'โหมดตัวอย่าง: บันทึกลายเซ็นและจำลองการลงนามแล้ว' : (isHandwritten ? 'ลงนามสัญญาด้วยลายมือชื่อเรียบร้อยแล้ว' : 'ลงนามสัญญาออนไลน์เรียบร้อยแล้ว')}</strong>
          <p>ผู้ลงนาม ${esc(displaySigner)}${docNo ? ' · สัญญาเลขที่ ' + esc(docNo) : ''} · เมื่อ ${esc(thaiDateTime(signedAt))} น.</p>
          ${signatureImage ? `<figure class="portal-signed-signature" data-signed-signature>
            <img src="${esc(signatureImage)}" alt="ลายมือชื่อจริงของผู้ลงนาม ${esc(displaySigner)}" data-signed-signature-img>
            <figcaption>ลายมือชื่อจริงที่ลูกค้าเซ็นบนหน้าจอ (บันทึกไว้ในสัญญา A4)${state.demo ? ' · ภาพตัวอย่างในโหมดทดลอง' : ''}</figcaption>
          </figure>` : ''}
          ${documentUrl ? `<a class="btn btn-gold btn-sm" href="${esc(documentUrl)}" target="_blank" rel="noopener" data-open-contract>เปิดใบจองรถ A4</a>` : (state.demo ? '<button type="button" class="btn btn-gold btn-sm" data-open-demo-contract>เปิดดูใบจองรถ / พิมพ์ A4</button>' : '<p>ใบจองรถฉบับทางการจะแสดงในหัวข้อเอกสาร</p>')}
        </div>
      </div>`;
      html += `<details class="portal-terms-details"><summary>ดูข้อตกลงและเงื่อนไขที่ได้ยอมรับ</summary>${contractTermsHtml()}</details>`;
    } else if (canSign) {
      html += contractTermsHtml();
      html += `<form id="sign-form" class="portal-form" novalidate>
        <div class="portal-form-grid">
          <label class="portal-field-full" for="sign-name"><span>ชื่อ-นามสกุลจริง (ตามบัตรประชาชน/ใบขับขี่) <small>(จำเป็น)</small></span>
            <input id="sign-name" name="signerName" type="text" maxlength="120" autocomplete="name" placeholder="เช่น นายสมชาย ใจดี (ตรงตามบัตรประชาชน/ใบขับขี่)" required>
            <small class="portal-sign-name-hint">กรอกชื่อ-นามสกุลจริงตามบัตรประชาชนหรือใบขับขี่ให้ตรงกับเอกสารยืนยันตัวตน (ไม่ใช่ชื่อที่แสดงใน LINE) — ช่องนี้ใช้พิมพ์ชื่อคู่กับลายเซ็น ไม่สามารถใช้แทนลายเซ็นจริงได้</small>
          </label>
          <label><span>เบอร์โทรติดต่อ</span><input id="sign-phone" name="phone" type="tel" inputmode="tel" maxlength="40" autocomplete="tel" value="${esc(clean((b.customer && b.customer.phone) || b.customerPhone, ''))}"></label>
        </div>
        <div class="portal-field-full portal-sign-pad-field">
          <span class="portal-label">ลายเซ็นจริงของผู้เช่า <small>(จำเป็น · ใช้นิ้วหรือปากกา/เมาส์เซ็นในกรอบด้านล่าง)</small></span>
          <div class="sign-pad" id="sign-pad" data-has-ink="false" data-signature-ready="false">
            <div class="sign-pad-stage">
              <canvas id="sign-pad-canvas" class="sign-pad-canvas" width="640" height="220" tabindex="0" aria-label="กระดานเซ็นลายเซ็นจริงของผู้เช่า ใช้นิ้วหรือเมาส์เซ็นชื่อในกรอบ"></canvas>
              <span class="sign-pad-placeholder" id="sign-pad-placeholder" aria-hidden="true">ใช้นิ้วหรือปากกาเซ็นชื่อในกรอบนี้</span>
            </div>
            <div class="sign-pad-bar">
              <span class="sign-pad-hint">ลายเซ็นจะถูกบันทึกเป็นภาพ PNG และแนบไว้ในสัญญา A4 โดยตรง</span>
              <button type="button" class="btn btn-outline-navy btn-sm" id="sign-clear" disabled>ล้างลายเซ็น</button>
            </div>
          </div>
          <input type="hidden" id="sign-signature-image" name="signatureImage" value="">
        </div>
        <label class="portal-check"><input type="checkbox" id="sign-accept" name="acceptedTerms"><span>ข้าพเจ้าได้อ่านและยอมรับข้อตกลงและเงื่อนไขการเช่าทั้งหมด รวมถึงยินยอมให้บันทึกลายมือชื่อ ชื่อ-นามสกุล เบอร์โทร และเวลาลงนามอิเล็กทรอนิกส์ไว้ในสัญญา</span></label>
        <p id="sign-form-msg" class="portal-form-msg" role="status" hidden></p>
        <div class="portal-form-actions">
          <button type="submit" id="sign-submit" class="btn btn-gold btn-lg">ยืนยันและลงนามด้วยลายเซ็นนี้</button>
          <span class="portal-form-hint">กรุณาเซ็นลายมือชื่อจริงในกรอบก่อนกดยืนยัน — หลังลงนาม ระบบจะออกร่างสัญญาฉบับทางการและแจ้งแอดมินทันที</span>
        </div>
      </form>`;
    } else {
      let reason = 'อ่านข้อตกลงเบื้องต้นไว้ก่อนได้ — เมื่อถึงขั้นตอนลงนาม ระบบจะเปิดฟอร์มให้อัตโนมัติ';
      if (status === 'pending' || status === 'new') reason = 'รอแอดมินอนุมัติการจองก่อน จึงจะลงนามสัญญาออนไลน์ได้ — ระบบจะแจ้งเตือนพร้อมลิงก์เมื่อพร้อม';
      else if (status === 'cancelled') reason = 'รายการจองนี้ถูกยกเลิกแล้ว จึงไม่สามารถลงนามในสัญญาได้';
      else if (status === 'returned' || status === 'closed') reason = 'รายการเช่านี้คืนรถและปิดสัญญาเรียบร้อยแล้ว';
      html += `<div class="portal-notice"><span class="portal-notice-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg></span><p>${esc(reason)}</p></div>`;
      html += `<details class="portal-terms-details" open><summary>ข้อตกลงและเงื่อนไขการเช่า (ฉบับอ่านล่วงหน้า)</summary>${contractTermsHtml()}</details>`;
    }
    node.innerHTML = html;
    if ($('#sign-form')) setupSignaturePad();
  }

  function renderTimeline() {
    const d = state.data;
    const node = $('#portal-timeline-body');
    if (!node) return;
    const timeline = (d.timeline || []).slice().sort((a, b) => String(b.createdAt || b.at || '').localeCompare(String(a.createdAt || a.at || '')));
    const payments = d.payments || [];
    let html = '';
    if (timeline.length) {
      html += `<ol class="portal-timeline">${timeline.map((ev) => {
        const actor = clean(ev.actor, 'system');
        const tone = ['approved', 'deposit_confirmed', 'contract_signed', 'invoice_issued', 'contract_issued', 'picked_up', 'handover'].includes(clean(ev.eventType || ev.event_type)) ? 'is-good' : ['cancelled', 'rejected', 'slip_rejected', 'hold_expired'].includes(clean(ev.eventType || ev.event_type)) ? 'is-bad' : 'is-info';
        return `<li class="portal-timeline-item ${tone}">
          <span class="portal-timeline-dot" aria-hidden="true"></span>
          <div><strong>${esc(clean(ev.label, 'อัปเดตสถานะ'))}</strong><span>${esc(thaiDateTime(ev.createdAt || ev.at))} น. · ${esc(ACTOR_LABEL[actor] || actor)}</span></div>
        </li>`;
      }).join('')}</ol>`;
    } else {
      html += '<p class="portal-hint">ยังไม่มีความเคลื่อนไหวของรายการนี้</p>';
    }
    if (payments.length) {
      html += `<div class="portal-history-block"><h3>รายการชำระเงินที่ร้านยืนยันแล้ว</h3><ul class="portal-history-list">
        ${payments.map((p) => `<li><div class="portal-history-main"><strong>${baht(p.amount)} · ${esc(PAYMENT_KIND_LABEL[clean(p.kind)] || clean(p.kind, 'ชำระเงิน'))}</strong><span>${esc(thaiDateTime(p.receivedAt || p.confirmedAt || p.createdAt))} น. · ${esc(METHOD_LABEL[clean(p.method)] || clean(p.method, 'โอนเงิน'))}${p.note ? ' · ' + esc(p.note) : ''}</span></div><span class="portal-pill portal-pill--ok">ยืนยันแล้ว</span></li>`).join('')}
      </ul></div>`;
    }
    node.innerHTML = html;
  }

  function renderContact() {
    const d = state.data;
    const s = d.settings || {};
    const node = $('#portal-contact-body');
    if (!node) return;
    const phone = clean(s.phone, '081 619 9245');
    const phoneDigits = phone.replace(/[^\d+]/g, '');
    const lineBasic = clean(s.lineBasicId || s.lineId, '@603cjcmq');
    const emergency = clean(s.emergencyPhone || phone, phone);
    const address = clean(s.address, '');
    node.innerHTML = `<div class="portal-contact-grid">
      <div class="portal-contact-item"><span>โทรหาร้าน</span><a class="btn btn-outline-navy btn-sm" href="tel:${esc(phoneDigits)}">${esc(phone)}</a></div>
      <div class="portal-contact-item"><span>LINE OA</span><a class="btn btn-outline-navy btn-sm" href="https://line.me/R/oaMessage/${encodeURIComponent(lineBasic)}" target="_blank" rel="noopener noreferrer">${esc(lineBasic)}</a></div>
      <div class="portal-contact-item"><span>เบอร์ฉุกเฉินระหว่างเช่า</span><a class="btn btn-outline-navy btn-sm" href="tel:${esc(emergency.replace(/[^\d+]/g, ''))}">${esc(emergency)}</a></div>
      ${address ? `<div class="portal-contact-item portal-contact-item--full"><span>ที่ตั้งร้าน</span><strong>${esc(address)}</strong></div>` : ''}
    </div>
    <p class="portal-hint">แจ้งเลขอ้างอิง <strong>${esc(clean(d.booking.ref, ''))}</strong> ทุกครั้งที่ติดต่อร้าน เพื่อให้ตรวจสอบได้รวดเร็วขึ้น</p>`;
  }

  /* ------------------------------------------------------------------------ */
  /* Countdowns                                                                */
  /* ------------------------------------------------------------------------ */

  function updateCountdowns() {
    $$('[data-hold-expires]').forEach((node) => {
      const iso = node.getAttribute('data-hold-expires') || '';
      const expires = new Date(iso).getTime();
      const label = node.querySelector('[data-hold-countdown]');
      if (!label || !Number.isFinite(expires)) return;
      const diff = expires - Date.now();
      if (diff <= 0) {
        node.classList.add('is-expired');
        label.textContent = 'เลยกำหนดเวลาที่กันคิวไว้แล้ว — กรุณาติดต่อร้านเพื่อตรวจสอบคิวก่อนโอน';
        return;
      }
      const totalMin = Math.ceil(diff / 60000);
      const hours = Math.floor(totalMin / 60);
      const mins = totalMin % 60;
      label.textContent = 'เหลืออีก ' + (hours ? hours + ' ชม. ' + mins + ' นาที' : mins + ' นาที') + ' (' + thaiDateTime(new Date(expires).toISOString()) + ' น.)';
    });
  }
  window.setInterval(updateCountdowns, 15000);

  /* ------------------------------------------------------------------------ */
  /* Portal visibility + master render                                         */
  /* ------------------------------------------------------------------------ */

  function setView(view) {
    const map = { loading: '#portal-loading', error: '#portal-error', lookup: '#portal-lookup', app: '#portal-app' };
    Object.entries(map).forEach(([key, sel]) => {
      const node = $(sel);
      if (node) node.hidden = key !== view;
    });
  }

  function revealHashOnce() {
    if (state.firstRevealDone) return;
    state.firstRevealDone = true;
    if (!location.hash) return;
    const id = location.hash.slice(1);
    if (!/^[a-z0-9_-]+$/i.test(id)) return;
    window.setTimeout(() => {
      const target = document.getElementById(id);
      if (!target) return;
      try { target.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (error) { target.scrollIntoView(); }
    }, 120);
  }

  function renderPortal() {
    if (!state.data) return;
    setView('app');
    const banner = $('#portal-demo-banner');
    if (banner) banner.hidden = !state.demo;
    const app = $('#portal-app');
    if (app) app.dataset.portalMode = state.demo ? 'demo' : 'live';
    const info = workflowInfo();
    ensureActiveView(info);
    renderHero();
    renderWorkflowNav(info);
    renderActiveView(info);
    updateCountdowns();
    revealHashOnce();
  }

  function showLookup(message = '') {
    state.mode = 'idle';
    setView('lookup');
    const msg = $('#lookup-msg');
    if (msg) {
      msg.hidden = !message;
      msg.textContent = message || '';
      msg.classList.toggle('is-error', Boolean(message));
    }
  }

  function showError(res = {}) {
    state.mode = 'error';
    setView('error');
    const title = $('#portal-error-title');
    const message = $('#portal-error-message');
    const code = clean(res.code);
    if (code === 'API_DISABLED') {
      if (title) title.textContent = 'ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์ LINE';
      if (message) message.textContent = 'โหมดพรีวิวในเครื่องยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์ความปลอดภัย — กรุณาเปิดผ่านเว็บ HTTPS ของร้าน หรือส่งพารามิเตอร์ api=… เพื่อเชื่อมต่อ';
    } else if (code === 'INVALID_STATUS_TOKEN' || code === 'STATUS_TOKEN_MISMATCH' || res.status === 403) {
      if (title) title.textContent = 'ลิงก์ติดตามสถานะไม่ถูกต้องหรือหมดอายุ';
      if (message) message.textContent = clean(res.error, 'ลิงก์นี้อาจหมดอายุหรือถูกแก้ไข') + ' — กรุณากดลิงก์ล่าสุดจาก LINE หรือติดต่อร้านเพื่อขอลิงก์ใหม่';
    } else if (code === 'BOOKING_NOT_FOUND' || res.status === 404) {
      if (title) title.textContent = 'ไม่พบรายการจองนี้ในระบบ';
      if (message) message.textContent = clean(res.error, 'ไม่พบเลขอ้างอิงการจอง') + ' — กรุณาตรวจสอบลิงก์จาก LINE อีกครั้ง หรือติดต่อร้าน';
    } else {
      if (title) title.textContent = 'โหลดข้อมูลการจองไม่สำเร็จ';
      if (message) message.textContent = clean(res.error, 'กรุณาลองใหม่อีกครั้ง หรือติดต่อร้านทาง LINE');
    }
  }

  async function refreshStatus(options = {}) {
    if (state.demo || !Line || !state.ref || !state.token) return false;
    const res = await Line.status(state.ref, state.token);
    if (res && res.ok) {
      const previousSignature = state.data && state.data.booking ? clean(state.data.booking.contractSignatureImage) : '';
      state.data = normalizePayload(res);
      if (previousSignature && state.data.booking && state.data.booking.contractSignedAt && !clean(state.data.booking.contractSignatureImage)) {
        state.data.booking.contractSignatureImage = previousSignature;
      }
      renderPortal();
      return true;
    }
    if (!options.silent) showError(res || {});
    return false;
  }

  async function loadStatus(ref, token) {
    teardownSignaturePad();
    state.ref = ref;
    state.token = token;
    state.demo = false;
    state.lastSlipResult = null;
    state.lastIdentityResult = null;
    state.lastSignResult = null;
    state.slipImage = null;
    state.identityImages = {};
    state.firstRevealDone = false;
    state.activeView = '';
    state.pendingRequestedView = requestedStepFromLocation();
    state.workflowNotice = '';
    state.mode = 'loading';
    setView('loading');
    if (!Line) {
      showError({ code: 'API_DISABLED' });
      return;
    }
    const res = await Line.status(ref, token);
    if (res && res.ok) {
      state.data = normalizePayload(res);
      state.mode = 'live';
      renderPortal();
    } else {
      state.data = null;
      showError(res || {});
    }
  }

  function enterDemo() {
    teardownSignaturePad();
    state.demo = true;
    state.mode = 'demo';
    state.ref = 'BK-2569-0001';
    state.token = '';
    state.data = normalizePayload(buildDemoData());
    state.lastSlipResult = null;
    state.lastIdentityResult = null;
    state.lastSignResult = null;
    state.slipImage = null;
    state.identityImages = {};
    state.firstRevealDone = true;
    state.activeView = '';
    state.pendingRequestedView = requestedStepFromLocation();
    state.workflowNotice = '';
    renderPortal();
    try { window.scrollTo({ top: 0, behavior: 'auto' }); } catch (error) { window.scrollTo(0, 0); }
  }

  /* ------------------------------------------------------------------------ */
  /* Lookup                                                                    */
  /* ------------------------------------------------------------------------ */

  function parseStatusLink(raw) {
    const text = clean(raw);
    if (!text) return null;
    try {
      const url = new URL(text, location.href);
      const ref = clean(url.searchParams.get('ref'));
      const t = clean(url.searchParams.get('t'));
      if (ref && t) return { ref, t, api: clean(url.searchParams.get('api')) };
    } catch (error) { /* not a URL */ }
    return null;
  }

  function handleLookupSubmit() {
    const msg = $('#lookup-msg');
    const setMsg = (text) => { if (msg) { msg.hidden = false; msg.textContent = text; msg.classList.add('is-error'); } };
    const linkText = clean(($('#status-lookup-link') || {}).value);
    const refInput = clean(($('#status-lookup-ref') || {}).value).toUpperCase();
    const tokenInput = clean(($('#status-lookup-token') || {}).value);
    const parsed = parseStatusLink(linkText);
    if (parsed) {
      location.href = statusHref(parsed.ref, parsed.t, parsed.api);
      return;
    }
    if (!refInput) return setMsg('กรุณาวางลิงก์ติดตามสถานะจาก LINE หรือกรอกรหัสการจองพร้อมโทเค็น');
    let token = tokenInput;
    if (!token && linkText && !/\s/.test(linkText) && linkText.length >= 12) token = linkText;
    if (!token) {
      return setMsg('กรุณาวางลิงก์ติดตามสถานะจาก LINE หรือกรอกโทเค็นท้ายลิงก์ (ค่า t=) ร่วมกับรหัสการจอง — ระบบไม่แสดงข้อมูลการจองจากรหัสอย่างเดียวเพื่อความปลอดภัย');
    }
    location.href = statusHref(refInput, token);
  }

  /* ------------------------------------------------------------------------ */
  /* Clipboard                                                                 */
  /* ------------------------------------------------------------------------ */

  async function copyToClipboard(value) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch (error) { /* fall through to execCommand */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '-1000px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, value.length);
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (error) { return false; }
  }

  async function handleCopyButton(btn) {
    const value = btn.getAttribute('data-copy-value') || '';
    if (!value) return;
    const label = btn.getAttribute('data-copy-label') || 'ข้อความ';
    const ok = await copyToClipboard(value);
    if (!ok) {
      showToast('คัดลอกอัตโนมัติไม่สำเร็จ กรุณากดค้างที่ข้อความแล้วคัดลอกเอง', true);
      return;
    }
    showToast('คัดลอก' + label + 'แล้ว: ' + value);
    btn.classList.add('is-copied');
    const original = btn.getAttribute('data-original-label') || btn.textContent;
    btn.setAttribute('data-original-label', original);
    btn.textContent = 'คัดลอกแล้ว ✓';
    window.setTimeout(() => {
      if (btn.isConnected) {
        btn.textContent = original;
        btn.classList.remove('is-copied');
      }
    }, 1800);
  }

  /* ------------------------------------------------------------------------ */
  /* Slip upload (canvas compression: max width 1000px, JPEG 0.78)             */
  /* ------------------------------------------------------------------------ */

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('อ่านไฟล์รูปไม่สำเร็จ'));
      reader.readAsDataURL(file);
    });
  }

  function loadImageElement(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('เปิดไฟล์รูปไม่สำเร็จ (รองรับ JPG, PNG, WEBP)'));
      img.src = src;
    });
  }

  async function compressSlipImage(file) {
    if (!file) throw new Error('ไม่พบไฟล์รูป');
    if (!/^image\//i.test(file.type || '')) throw new Error('กรุณาเลือกไฟล์รูปภาพ (JPG, PNG หรือ WEBP)');
    if (file.size > 15 * 1024 * 1024) throw new Error('ไฟล์รูปใหญ่เกิน 15 MB กรุณาเลือกรูปที่เล็กลง');
    const source = await readFileAsDataUrl(file);
    const img = await loadImageElement(source);
    const sw = img.naturalWidth || img.width || 1;
    const sh = img.naturalHeight || img.height || 1;
    const maxWidth = 1000;
    const scale = Math.min(1, maxWidth / sw);
    const w = Math.max(1, Math.round(sw * scale));
    const h = Math.max(1, Math.round(sh * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('เบราว์เซอร์นี้ไม่รองรับการย่อรูป');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    const base64 = dataUrl.split(',')[1] || '';
    const bytes = Math.round((base64.length * 3) / 4);
    return { dataUrl, width: w, height: h, sourceWidth: sw, sourceHeight: sh, bytes };
  }

  function resetSlipImage() {
    state.slipImage = null;
    const input = $('#slip-file');
    if (input) { try { input.value = ''; } catch (error) {} }
    const hidden = $('#slip-image-data');
    if (hidden) hidden.value = '';
    const wrap = $('#slip-preview-wrap');
    if (wrap) wrap.hidden = true;
    const status = $('#slip-file-status');
    if (status) {
      status.textContent = 'ยังไม่ได้เลือกรูป';
      status.classList.remove('is-error', 'is-ok');
    }
  }

  async function handleSlipFileChange(input) {
    const file = input.files && input.files[0];
    const status = $('#slip-file-status');
    if (!file) return;
    if (status) {
      status.textContent = 'กำลังย่อขนาดรูป…';
      status.classList.remove('is-error', 'is-ok');
    }
    try {
      const result = await compressSlipImage(file);
      state.slipImage = result;
      const hidden = $('#slip-image-data');
      if (hidden) hidden.value = result.dataUrl;
      const wrap = $('#slip-preview-wrap');
      const img = $('#slip-preview');
      const meta = $('#slip-preview-meta');
      if (img) img.src = result.dataUrl;
      if (meta) meta.textContent = 'แนบรูปสลิปแล้ว · ย่อเป็น ' + result.width + '×' + result.height + 'px · ประมาณ ' + Math.max(1, Math.round(result.bytes / 1024)) + ' KB';
      if (wrap) wrap.hidden = false;
      if (status) {
        status.textContent = 'ย่อรูปสำเร็จ (' + result.sourceWidth + '×' + result.sourceHeight + ' → ' + result.width + '×' + result.height + 'px)';
        status.classList.add('is-ok');
      }
    } catch (error) {
      resetSlipImage();
      if (status) {
        status.textContent = error && error.message ? error.message : 'แนบรูปไม่สำเร็จ';
        status.classList.add('is-error');
      }
      showToast((error && error.message) || 'แนบรูปไม่สำเร็จ', true);
    }
  }

  function identityFieldEls(prefix = 'identity') {
    const id = (suffix) => '#' + prefix + '-' + suffix;
    return {
      docType: $(id('doc-type')),
      input: $(id('file')),
      hidden: $(id('image-data')),
      wrap: $(id('preview-wrap')),
      img: $(id('preview')),
      meta: $(id('preview-meta')),
      status: $(id('file-status')),
    };
  }

  function resetIdentityImage(prefix = 'identity') {
    delete state.identityImages[prefix];
    const els = identityFieldEls(prefix);
    if (els.input) { try { els.input.value = ''; } catch (error) {} }
    if (els.hidden) { els.hidden.value = ''; delete els.hidden.dataset.originalName; }
    if (els.wrap) els.wrap.hidden = true;
    if (els.status) {
      els.status.textContent = 'ยังไม่ได้เลือกรูป';
      els.status.classList.remove('is-error', 'is-ok');
    }
  }

  async function handleIdentityFileChange(input, prefix = 'identity') {
    const file = input.files && input.files[0];
    const els = identityFieldEls(prefix);
    if (!file) return;
    if (els.status) {
      els.status.textContent = 'กำลังย่อขนาดรูปเอกสาร…';
      els.status.classList.remove('is-error', 'is-ok');
    }
    try {
      const result = await compressSlipImage(file);
      state.identityImages[prefix] = { ...result, fileName: file.name || '' };
      if (els.hidden) {
        els.hidden.value = result.dataUrl;
        els.hidden.dataset.originalName = String(file.name || '').slice(0, 120);
      }
      if (els.img) els.img.src = result.dataUrl;
      if (els.meta) els.meta.textContent = 'แนบเอกสารยืนยันตัวตนแล้ว · ย่อเป็น ' + result.width + '×' + result.height + 'px · ประมาณ ' + Math.max(1, Math.round(result.bytes / 1024)) + ' KB';
      if (els.wrap) els.wrap.hidden = false;
      if (els.status) {
        els.status.textContent = 'ย่อรูปสำเร็จ (' + result.sourceWidth + '×' + result.sourceHeight + ' → ' + result.width + '×' + result.height + 'px)';
        els.status.classList.add('is-ok');
      }
    } catch (error) {
      resetIdentityImage(prefix);
      if (els.status) {
        els.status.textContent = error && error.message ? error.message : 'แนบรูปเอกสารไม่สำเร็จ';
        els.status.classList.add('is-error');
      }
      showToast((error && error.message) || 'แนบรูปเอกสารไม่สำเร็จ', true);
    }
  }

  function setFormMessage(sel, text, isError = false) {
    const node = $(sel);
    if (!node) return;
    node.hidden = !text;
    node.textContent = text || '';
    node.classList.toggle('is-error', Boolean(isError));
    node.classList.toggle('is-success', Boolean(text) && !isError);
  }

  function setButtonBusy(button, busy, busyLabel, idleLabel) {
    if (!button) return;
    if (busy) {
      if (!button.getAttribute('data-idle-label')) button.setAttribute('data-idle-label', button.textContent);
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      button.textContent = busyLabel;
    } else {
      button.disabled = false;
      button.removeAttribute('aria-busy');
      button.textContent = idleLabel || button.getAttribute('data-idle-label') || button.textContent;
    }
  }

  /* ------------------------------------------------------------------------ */
  /* Slip + contract submit                                                    */
  /* ------------------------------------------------------------------------ */

  function appendLocalEvent(eventType, label, actor) {
    if (!state.data) return;
    state.data.timeline.push({ eventType, label, actor, createdAt: new Date().toISOString() });
  }

  function upsertStatusDocument(doc) {
    if (!state.data || !doc) return;
    state.data.documents = Array.isArray(state.data.documents) ? state.data.documents : [];
    const index = state.data.documents.findIndex((item) => item && item.docType === doc.docType && item.docNo === doc.docNo);
    if (index >= 0) state.data.documents[index] = { ...state.data.documents[index], ...doc };
    else state.data.documents.push(doc);
  }

  function demoConfirmDeposit() {
    if (!state.demo || !state.data) return;
    const b = state.data.booking;
    const deposit = Math.max(0, num(b.bookingDepositAmount));
    const nowIso = new Date().toISOString();
    if (deposit > 0) {
      const previousDepositPaid = Math.max(0, num(b.bookingDepositPaid));
      const previousPaid = Math.max(0, num(b.paidAmount));
      b.depositStatus = 'confirmed';
      b.depositStatusLabel = 'ยืนยันมัดจำแล้ว';
      b.depositPaidAmount = deposit;
      b.bookingDepositPaid = deposit;
      b.bookingDepositStatus = 'confirmed';
      b.paidAmount = previousPaid + Math.max(0, deposit - previousDepositPaid);
      b.rentalBalance = Math.max(0, num(b.rentalTotal ?? b.total) - num(b.paidAmount));
      b.paymentStatus = 'deposit_confirmed';
      b.holdExpiresAt = null;
      b.canSubmitSlip = false;
      appendLocalEvent('deposit_confirmed', 'ร้านยืนยันรับมัดจำ ' + baht(deposit) + ' · คิวถูกล็อก (โหมดตัวอย่าง)', 'admin');
    } else {
      appendLocalEvent('approved', 'ไม่มีมัดจำจอง · ไปขั้นที่ 2 เซ็นสัญญา (โหมดตัวอย่าง)', 'admin');
    }
    b.workflowStep = 'sign';
    b.currentStep = 'sign';
    b.stepNumber = 2;
    b.canSignContract = true;
    state.workflowNotice = '';
    showToast('โหมดตัวอย่าง: ร้านยืนยันมัดจำแล้ว → ขั้นที่ 2 เซ็นสัญญา');
    navigateToStep('sign');
  }

  async function handleSlipSubmit(form) {
    if (!state.data || !form) return;
    const b = state.data.booking;
    const amount = round2(num(($('#slip-amount') || {}).value));
    const transferDate = clean(($('#slip-date') || {}).value);
    const transferTime = clean(($('#slip-time') || {}).value);
    const method = clean(($('#slip-method') || {}).value, 'bank_transfer');
    const note = clean(($('#slip-note') || {}).value).slice(0, 300);
    const msgSel = '#slip-form-msg';
    if (!(amount > 0)) { setFormMessage(msgSel, 'กรุณาระบุยอดโอนที่มากกว่า 0 บาท', true); return; }
    if (!isIsoDate(transferDate)) { setFormMessage(msgSel, 'กรุณาเลือกวันที่โอนให้ถูกต้อง', true); return; }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(transferTime)) { setFormMessage(msgSel, 'กรุณาระบุเวลาที่โอนในรูปแบบ ชม:นาที', true); return; }
    const image = state.slipImage || null;
    if (!image || !image.dataUrl) {
      setFormMessage(msgSel, 'กรุณาแนบรูปสลิปการโอนมัดจำ', true);
      showToast('กรุณาแนบรูปสลิปการโอนมัดจำ', true);
      return;
    }
    const identityType = clean(($('#identity-doc-type') || {}).value);
    if (!['id_card', 'driver_license'].includes(identityType)) {
      setFormMessage(msgSel, 'กรุณาเลือกประเภทเอกสารยืนยันตัวตน: บัตรประชาชน หรือใบขับขี่', true);
      return;
    }
    const identityHidden = $('#identity-image-data');
    const identityDataUrl = clean(identityHidden && identityHidden.value);
    if (!identityDataUrl) {
      setFormMessage(msgSel, 'กรุณาแนบรูปบัตรประชาชนหรือใบขับขี่', true);
      showToast('กรุณาแนบรูปบัตรประชาชนหรือใบขับขี่', true);
      return;
    }
    const identityOriginalName = clean(identityHidden && identityHidden.dataset.originalName).slice(0, 120);
    const payload = {
      amount,
      transferDate,
      transferTime,
      method,
      note,
      slipImageBase64: image.dataUrl,
      identityDocType: identityType,
      identityImageBase64: identityDataUrl,
      identityOriginalName,
    };

    const button = $('#slip-submit');
    if (state.demo) {
      const nowIso = new Date().toISOString();
      const slip = { id: Date.now(), amount, transferDate, transferTime, method, note, status: 'submitted', hasImage: Boolean(image), createdAt: nowIso };
      const identityDocument = {
        id: Date.now() + 1,
        bookingId: b.id || state.ref,
        docType: identityType,
        docTypeLabel: IDENTITY_TYPE_LABEL[identityType],
        originalName: identityOriginalName,
        source: 'web',
        sourceLabel: 'หน้าเว็บ',
        status: 'submitted',
        hasImage: true,
        createdAt: nowIso,
      };
      state.data.slips.unshift(slip);
      state.data.identityDocuments = state.data.identityDocuments || [];
      state.data.identityDocuments.unshift(identityDocument);
      b.depositStatus = 'review';
      b.canSubmitSlip = true;
      b.paymentStatus = 'slip_review';
      appendLocalEvent('slip_submitted', 'ลูกค้าแจ้งโอน ' + baht(amount) + ' พร้อม' + IDENTITY_TYPE_LABEL[identityType] + ' · รอตรวจสอบ (โหมดตัวอย่าง)', 'customer');
      state.lastSlipResult = { amount, transferDate, transferTime, method, slip, identityDocument, notifications: [], demo: true };
      state.slipImage = null;
      resetIdentityImage('identity');
      showToast('โหมดตัวอย่าง: จำลองการส่งแจ้งโอนและเอกสารแล้ว');
      renderPortal();
      const resNode = $('#slip-result');
      if (resNode) resNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!Line || !Line.enabled) {
      setFormMessage(msgSel, 'ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์ LINE — กรุณาเปิดผ่านลิงก์จาก LINE อีกครั้ง', true);
      return;
    }
    setFormMessage(msgSel, '');
    setButtonBusy(button, true, 'กำลังส่งสลิปและเอกสาร…');
    const res = await Line.submitSlip(state.ref, state.token, payload);
    setButtonBusy(button, false, '', 'ส่งสลิป + เอกสารยืนยันตัวตน');
    if (!res || !res.ok) {
      setFormMessage(msgSel, clean(res && res.error, 'ส่งแจ้งโอนไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'), true);
      showToast(clean(res && res.error, 'ส่งแจ้งโอนไม่สำเร็จ'), true);
      return;
    }
    state.lastSlipResult = {
      amount,
      transferDate,
      transferTime,
      method,
      slip: res.slip || {},
      identityDocument: res.identityDocument || null,
      notifications: Array.isArray(res.notifications) ? res.notifications : [],
    };
    state.slipImage = null;
    resetIdentityImage('identity');
    if (res.identityDocument) {
      state.data.identityDocuments = state.data.identityDocuments || [];
      state.data.identityDocuments = [res.identityDocument, ...state.data.identityDocuments.filter((d) => d && d.id !== res.identityDocument.id)];
    }
    if (res.booking && typeof res.booking === 'object') {
      state.data.booking = { ...state.data.booking, ...res.booking };
    } else {
      state.data.booking.depositStatus = 'review';
    }
    appendLocalEvent('slip_submitted', 'ลูกค้าแจ้งโอน ' + baht(amount) + ' พร้อม' + (IDENTITY_TYPE_LABEL[clean(res.identityDocument && res.identityDocument.docType)] || 'เอกสารยืนยันตัวตน'), 'customer');
    showToast('ส่งสลิปและเอกสารแล้ว · รอแอดมินตรวจสอบ');
    renderPortal();
    // Pull the authoritative state (slips list, identity docs, timeline, deposit status) without blocking the confirmation.
    refreshStatus({ silent: true }).then((ok) => { if (ok) renderPortal(); });
  }

  async function handleStandaloneIdentitySubmit(form) {
    if (!state.data || !form) return;
    const msgSel = '#identity-only-form-msg';
    const docType = clean(($('#identity-only-doc-type') || {}).value);
    if (!['id_card', 'driver_license'].includes(docType)) {
      setFormMessage(msgSel, 'กรุณาเลือกประเภทเอกสาร: บัตรประชาชน หรือใบขับขี่', true);
      return;
    }
    const hidden = $('#identity-only-image-data');
    const imageDataUrl = clean(hidden && hidden.value);
    if (!imageDataUrl) {
      setFormMessage(msgSel, 'กรุณาแนบรูปบัตรประชาชนหรือใบขับขี่', true);
      showToast('กรุณาแนบรูปบัตรประชาชนหรือใบขับขี่', true);
      return;
    }
    const originalName = clean(hidden && hidden.dataset.originalName).slice(0, 120);
    const button = $('#identity-only-submit');
    if (state.demo) {
      const nowIso = new Date().toISOString();
      const identityDocument = {
        id: Date.now(),
        bookingId: state.data.booking.id || state.ref,
        docType,
        docTypeLabel: IDENTITY_TYPE_LABEL[docType],
        originalName,
        source: 'web',
        sourceLabel: 'หน้าเว็บ',
        status: 'submitted',
        hasImage: true,
        createdAt: nowIso,
      };
      state.data.identityDocuments = state.data.identityDocuments || [];
      state.data.identityDocuments.unshift(identityDocument);
      state.lastIdentityResult = identityDocument;
      resetIdentityImage('identity-only');
      appendLocalEvent('identity_submitted', 'ลูกค้าส่ง' + IDENTITY_TYPE_LABEL[docType] + 'ผ่านหน้าเว็บ · รอตรวจสอบ (โหมดตัวอย่าง)', 'customer');
      showToast('โหมดตัวอย่าง: จำลองการส่งเอกสารยืนยันตัวตนแล้ว');
      renderPortal();
      const resNode = $('#identity-result');
      if (resNode) resNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (!Line || !Line.enabled) {
      setFormMessage(msgSel, 'ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์ LINE — กรุณาเปิดผ่านลิงก์จาก LINE อีกครั้ง', true);
      return;
    }
    setFormMessage(msgSel, '');
    setButtonBusy(button, true, 'กำลังส่งเอกสารยืนยันตัวตน…');
    const res = await Line.submitIdentityDocument(state.ref, state.token, { docType, identityImageBase64: imageDataUrl, originalName });
    setButtonBusy(button, false, '', 'ส่งเอกสารยืนยันตัวตน');
    if (!res || !res.ok) {
      setFormMessage(msgSel, clean(res && res.error, 'ส่งเอกสารยืนยันตัวตนไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'), true);
      showToast(clean(res && res.error, 'ส่งเอกสารยืนยันตัวตนไม่สำเร็จ'), true);
      return;
    }
    const identityDocument = res.identityDocument || {};
    state.lastIdentityResult = identityDocument;
    state.data.identityDocuments = state.data.identityDocuments || [];
    state.data.identityDocuments = [identityDocument, ...state.data.identityDocuments.filter((d) => d && d.id !== identityDocument.id)];
    resetIdentityImage('identity-only');
    appendLocalEvent('identity_submitted', 'ลูกค้าส่ง' + (IDENTITY_TYPE_LABEL[docType] || 'เอกสารยืนยันตัวตน') + 'ผ่านหน้าเว็บ', 'customer');
    showToast('ส่งเอกสารยืนยันตัวตนแล้ว · รอแอดมินตรวจสอบ');
    renderPortal();
    refreshStatus({ silent: true }).then((ok) => { if (ok) renderPortal(); });
  }

  async function handleSignSubmit(form) {
    if (!state.data || !form) return;
    const signerName = clean(($('#sign-name') || {}).value).replace(/\s+/g, ' ').slice(0, 120);
    const phone = clean(($('#sign-phone') || {}).value).slice(0, 40);
    const accepted = Boolean(($('#sign-accept') || {}).checked);
    const msgSel = '#sign-form-msg';
    if (signerName.length < 2) { setFormMessage(msgSel, 'กรุณากรอกชื่อ-นามสกุลจริงตามบัตรประชาชน/ใบขับขี่ (อย่างน้อย 2 ตัวอักษร และไม่ใช่ชื่อที่แสดงใน LINE)', true); return; }
    if (phone && !/^[0-9+\-()\s]{6,20}$/.test(phone)) { setFormMessage(msgSel, 'รูปแบบเบอร์โทรไม่ถูกต้อง เช่น 081-234-5678', true); return; }
    if (!accepted) { setFormMessage(msgSel, 'กรุณาติ๊กยอมรับข้อตกลงและเงื่อนไขการเช่าก่อนยืนยันลงนาม', true); return; }
    const signature = validateSignaturePad();
    if (!signature.ok) {
      setFormMessage(msgSel, signature.error, true);
      const padRoot = $('#sign-pad');
      if (padRoot) padRoot.classList.add('is-error');
      showToast(signature.error, true);
      return;
    }
    const signatureImage = signature.dataUrl;

    const button = $('#sign-submit');
    const nowIso = new Date().toISOString();
    if (state.demo) {
      const b = state.data.booking;
      const contractNo = clean(b.contractNo, 'CT-2569-0001');
      const invoiceNo = clean(b.invoiceNo, 'INV-2569-0001');
      b.contractSignedAt = nowIso;
      b.contractSignerName = signerName;
      b.contractSignerPhone = phone;
      b.contractSignatureImage = signatureImage;
      b.contractIssuedAt = b.contractIssuedAt || nowIso;
      b.invoiceIssuedAt = b.invoiceIssuedAt || nowIso;
      b.canSignContract = false;
      b.workflowStep = 'documents';
      b.currentStep = 'documents';
      b.stepNumber = 3;
      appendLocalEvent('contract_signed', 'ลูกค้าเซ็นลายมือชื่อและลงนามสัญญาออนไลน์ ' + contractNo + ' โดย ' + signerName + ' (โหมดตัวอย่าง)', 'customer');
      // Step 3/3 in demo: invoice + signed contract appear immediately (same as the Worker auto-issue).
      upsertStatusDocument({ docType: 'invoice', docNo: invoiceNo, version: 1, status: 'issued', issuedAt: nowIso, signerName: '', signatureMethod: '', viewUrl: '' });
      upsertStatusDocument({ docType: 'contract', docNo: contractNo, version: 1, status: 'signed', issuedAt: b.contractIssuedAt, signedAt: nowIso, signerName, signatureMethod: 'handwritten_canvas', viewUrl: '' });
      appendLocalEvent('invoice_issued', 'ออกใบแจ้งหนี้/ใบเสร็จ ' + invoiceNo + ' อัตโนมัติหลังลงนาม (โหมดตัวอย่าง)', 'system');
      state.lastSignResult = { contract: { docNo: contractNo, signerName, signedAt: nowIso, signatureMethod: 'handwritten_canvas', viewUrl: '' }, signatureImage, alreadySigned: false, demo: true };
      showToast('โหมดตัวอย่าง: บันทึกลายเซ็นและออกเอกสารขั้นที่ 3 แล้ว');
      navigateToStep('documents');
      return;
    }
    if (!Line || !Line.enabled) {
      setFormMessage(msgSel, 'ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์ LINE — กรุณาเปิดผ่านลิงก์จาก LINE อีกครั้ง', true);
      return;
    }
    setFormMessage(msgSel, '');
    setButtonBusy(button, true, 'กำลังบันทึกลายเซ็นและลงนาม…');
    const res = await Line.signContract(state.ref, state.token, {
      signerName,
      acceptedTerms: true,
      phone,
      signatureImage,
      signatureMethod: 'handwritten_canvas',
    });
    setButtonBusy(button, false, '', 'ยืนยันและลงนามด้วยลายเซ็นนี้');
    if (!res || !res.ok) {
      setFormMessage(msgSel, clean(res && res.error, 'บันทึกลงนามไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'), true);
      showToast(clean(res && res.error, 'บันทึกลงนามไม่สำเร็จ'), true);
      return;
    }
    const contract = res.contract && typeof res.contract === 'object' ? res.contract : {};
    const signedAt = clean(contract.signedAt) || nowIso;
    state.lastSignResult = { contract, alreadySigned: Boolean(res.alreadySigned), signatureImage };
    state.data.booking.contractSignedAt = signedAt;
    state.data.booking.contractSignerName = clean(contract.signerName, signerName);
    state.data.booking.contractSignatureImage = signatureImage;
    state.data.booking.canSignContract = false;
    if (res.booking && typeof res.booking === 'object') {
      state.data.booking = {
        ...state.data.booking,
        ...res.booking,
        contractSignedAt: signedAt,
        canSignContract: false,
        contractSignatureImage: clean(res.booking.contractSignatureImage) || signatureImage,
        workflowStep: 'documents',
        currentStep: 'documents',
        stepNumber: 3,
      };
    } else {
      state.data.booking.workflowStep = 'documents';
      state.data.booking.currentStep = 'documents';
      state.data.booking.stepNumber = 3;
    }
    if (contract.docNo) {
      upsertStatusDocument({
        docType: 'contract',
        docNo: contract.docNo,
        version: num(contract.version, 1),
        status: 'signed',
        issuedAt: contract.issuedAt || signedAt,
        signedAt,
        signerName: clean(contract.signerName, signerName),
        signatureMethod: clean(contract.signatureMethod, 'handwritten_canvas'),
        viewUrl: clean(contract.viewUrl),
      });
    }
    // Step 3/3: the Worker auto-issues the invoice/receipt at the same moment as signing.
    const invoice = res.invoice && typeof res.invoice === 'object' ? res.invoice : null;
    if (invoice && invoice.docNo) {
      upsertStatusDocument({
        docType: 'invoice',
        docNo: invoice.docNo,
        version: num(invoice.version, 1),
        status: clean(invoice.status, 'issued'),
        issuedAt: invoice.issuedAt || signedAt,
        signerName: '',
        signatureMethod: '',
        viewUrl: clean(invoice.viewUrl),
      });
    }
    appendLocalEvent('contract_signed', 'ลูกค้าเซ็นลายมือชื่อและลงนามสัญญาออนไลน์ ' + clean(contract.docNo, '') + ' โดย ' + signerName, 'customer');
    if (invoice && invoice.docNo) appendLocalEvent('invoice_issued', 'ออกใบแจ้งหนี้/ใบเสร็จ ' + invoice.docNo + ' อัตโนมัติหลังลงนาม', 'system');
    showToast(invoice && invoice.docNo ? 'ลงนามเรียบร้อย · ออกใบแจ้งหนี้แล้ว → ขั้นที่ 3' : 'บันทึกลายเซ็นและลงนามสัญญาออนไลน์เรียบร้อยแล้ว');
    navigateToStep('documents');
    refreshStatus({ silent: true }).then((ok) => { if (ok) renderPortal(); });
  }

  /* ------------------------------------------------------------------------ */
  /* Events + boot                                                             */
  /* ------------------------------------------------------------------------ */

  function bindEvents() {
    document.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;

      const copyBtn = target.closest('[data-copy-value]');
      if (copyBtn) {
        event.preventDefault();
        void handleCopyButton(copyBtn);
        return;
      }
      const workflowTab = target.closest('[data-workflow-tab]');
      if (workflowTab) {
        event.preventDefault();
        if (workflowTab.disabled || workflowTab.getAttribute('aria-disabled') === 'true') return;
        navigateToStep(workflowTab.getAttribute('data-workflow-tab') || 'overview');
        return;
      }
      const demoConfirm = target.closest('[data-demo-confirm-deposit]');
      if (demoConfirm) {
        event.preventDefault();
        demoConfirmDeposit();
        return;
      }
      if (target.closest('[data-open-demo-contract]')) {
        event.preventDefault();
        openDemoBookingForm();
        return;
      }
      if (target.closest('#portal-demo-btn')) {
        event.preventDefault();
        enterDemo();
        return;
      }
      if (target.closest('#portal-exit-demo')) {
        event.preventDefault();
        state.demo = false;
        state.data = null;
        if (location.search) {
          try { history.replaceState(null, '', location.pathname); } catch (error) { /* ignore */ }
        }
        showLookup();
        return;
      }
      if (target.closest('#portal-error-lookup')) {
        event.preventDefault();
        showLookup();
        return;
      }
      if (target.closest('#portal-error-retry')) {
        event.preventDefault();
        if (state.ref && state.token) loadStatus(state.ref, state.token);
        else showLookup();
        return;
      }
      if (target.closest('#slip-file-remove')) {
        event.preventDefault();
        resetSlipImage();
        return;
      }
      const identityRemove = target.closest('[data-identity-remove]');
      if (identityRemove) {
        event.preventDefault();
        resetIdentityImage(identityRemove.getAttribute('data-identity-remove') || 'identity');
        return;
      }
      const openPhotoBtn = target.closest('[data-handover-open-idx]');
      if (openPhotoBtn) {
        event.preventDefault();
        openHandoverLightbox(Number(openPhotoBtn.getAttribute('data-handover-open-idx') || 0));
        return;
      }
      if (target.closest('[data-lightbox-close]')) {
        event.preventDefault();
        closeHandoverLightbox();
        return;
      }
      if (target.closest('[data-lightbox-prev]')) {
        event.preventDefault();
        lightboxIdx -= 1;
        renderLightboxImage();
        return;
      }
      if (target.closest('[data-lightbox-next]')) {
        event.preventDefault();
        lightboxIdx += 1;
        renderLightboxImage();
        return;
      }
    });

    document.addEventListener('keydown', (event) => {
      if (lightboxIdx < 0) return;
      if (event.key === 'Escape') closeHandoverLightbox();
      else if (event.key === 'ArrowLeft') { lightboxIdx -= 1; renderLightboxImage(); }
      else if (event.key === 'ArrowRight') { lightboxIdx += 1; renderLightboxImage(); }
    });

    document.addEventListener('submit', (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      if (form.id === 'status-lookup-form') {
        event.preventDefault();
        handleLookupSubmit();
      } else if (form.id === 'slip-form') {
        event.preventDefault();
        void handleSlipSubmit(form);
      } else if (form.id === 'identity-only-form') {
        event.preventDefault();
        void handleStandaloneIdentitySubmit(form);
      } else if (form.id === 'sign-form') {
        event.preventDefault();
        void handleSignSubmit(form);
      }
    });

    document.addEventListener('change', (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement)) return;
      if (target.id === 'slip-file') {
        void handleSlipFileChange(target);
        return;
      }
      const prefix = target.getAttribute('data-identity-file');
      if (prefix) void handleIdentityFileChange(target, prefix);
    });

    // Backward-compatible hash links: #slip / #sign / #documents map to wizard steps (locked steps stay locked).
    window.addEventListener('hashchange', () => {
      if (!state.data) return;
      const view = viewFromHash();
      if (view) navigateToStep(view);
    });
  }

  function init() {
    bindEvents();
    const params = new URLSearchParams(location.search);
    const ref = clean(params.get('ref'));
    const token = clean(params.get('t'));
    const demoParam = clean(params.get('demo')).toLowerCase();
    if (ref && token) {
      void loadStatus(ref, token);
    } else if (ref || token) {
      showLookup('ลิงก์ติดตามสถานะไม่ครบถ้วน (ต้องมีทั้งรหัสการจองและโทเค็น) — กรุณากดลิงก์ล่าสุดจาก LINE อีกครั้ง');
    } else if (demoParam === '1' || demoParam === 'true') {
      enterDemo();
    } else {
      showLookup();
    }
  }

  init();
})();
