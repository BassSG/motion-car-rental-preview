(() => {
  'use strict';

  const storageKey = 'safeway-booking-exercise-v1';
  const fleet = {
    'v-yaris': { name: 'Toyota Yaris Ativ Premium', rate: 1500, monthly: 21000 },
    'corolla-cross': { name: 'Toyota Corolla Cross 1.8 Hybrid', rate: 1900, monthly: 26000 },
    v23: { name: 'V23', rate: 2100, monthly: 28000 },
    jaecoo: { name: 'JAECOO J5', rate: 2000, monthly: 27000 },
    'aion-ut': { name: 'AION UT', rate: 1700, monthly: 23000 },
    'xpeng-l03': { name: 'XPENG L03', rate: 2200, monthly: 29000 },
  };
  const stages = [
    { label: 'รอร้านยืนยันคิว', message: 'รับคำขอจองแล้ว ร้านจะตรวจคิวและยืนยันราคา', summary: 'รับคำขอจอง' },
    { label: 'รอลูกค้าส่งหลักฐานมัดจำ', message: 'ร้านยืนยันคิวและราคาแล้ว เปิดรายการเพื่อส่งหลักฐานมัดจำตัวอย่าง', summary: 'ยืนยันคิวและราคา' },
    { label: 'รอร้านตรวจหลักฐาน', message: 'ระบบได้รับสลิปและเอกสารตัวอย่างแล้ว ร้านจะตรวจยอดก่อนเปิดให้เซ็นสัญญา', summary: 'ส่งหลักฐาน' },
    { label: 'รอลูกค้าลงนาม', message: 'ร้านยืนยันมัดจำแล้ว เปิดรายการเพื่อลงนามสัญญาตัวอย่าง', summary: 'ตรวจมัดจำ' },
    { label: 'รอร้านลงนามและออกเอกสาร', message: 'ระบบบันทึกลายเซ็นลูกค้าแล้ว รอร้านลงนามและออกเอกสาร', summary: 'ลูกค้าลงนาม' },
    { label: 'พร้อมรับรถ', message: 'ใบจองและสัญญาตัวอย่างพร้อมแล้ว เปิดรายการเพื่อดูเอกสารและยอดคงเหลือ', summary: 'ออกเอกสาร' },
    { label: 'รับรถแล้ว', message: 'ร้านบันทึกการรับรถและยอดคงเหลือแล้ว กรุณาคืนรถตามวันและเวลาที่จอง', summary: 'รับรถ' },
    { label: 'คืนรถแล้ว · รอปิดงาน', message: 'ร้านบันทึกการคืนรถแล้ว กำลังสรุปรายการเช่า', summary: 'คืนรถ' },
    { label: 'ปิดงานแล้ว', message: 'ปิดงานเรียบร้อย เปิดรายการเพื่อดูสรุปและเอกสารตัวอย่างได้', summary: 'ปิดงาน' },
  ];
  const actions = [
    { role: 'shop', label: 'ยืนยันคิวและราคาตัวอย่าง' },
    { role: 'customer', label: 'ส่งสลิปและเอกสารตัวอย่าง' },
    { role: 'shop', label: 'ตรวจหลักฐานและยืนยันมัดจำ' },
    { role: 'customer', label: 'บันทึกลายเซ็นผู้เช่า' },
    { role: 'shop', label: 'ร้านลงนามและออกเอกสาร' },
    { role: 'shop', label: 'บันทึกรับรถและชำระยอดคงเหลือ' },
    { role: 'shop', label: 'บันทึกคืนรถ' },
    { role: 'shop', label: 'ปิดงานเช่า' },
  ];

  const $ = (selector) => document.querySelector(selector);
  const form = $('#demo-form');
  const detail = $('#demo-detail');
  const picker = $('#demo-picker');
  const selectBooking = $('#demo-booking');
  const feedback = $('#demo-feedback');
  const params = new URLSearchParams(location.search);
  const formatDate = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium' });
  const formatStamp = new Intl.DateTimeFormat('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'short' });
  const money = new Intl.NumberFormat('th-TH', { maximumFractionDigits: 2 });
  let role = 'customer';
  let selected = params.get('ref') || '';
  let acting = false;
  let drawn = false;

  function read() {
    const raw = localStorage.getItem(storageKey);
    const items = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(items)) throw Error('อ่านรายการทดสอบเดิมไม่ได้');
    return items;
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  }

  function thaiDay(date) {
    return formatDate.format(new Date(date + 'T12:00:00+07:00'));
  }

  function rangeFromForm() {
    const input = new FormData(form);
    const vehicle = input.get('vehicle');
    const type = input.get('type');
    const pickup = input.get('pickup');
    const pickupTime = input.get('pickupTime');
    const returnDate = input.get('returnDate');
    const returnTime = input.get('returnTime');
    const start = Date.parse(`${pickup}T${pickupTime}:00+07:00`);
    const end = Date.parse(`${returnDate}T${returnTime}:00+07:00`);
    if (!Object.hasOwn(fleet, vehicle) || !Number.isFinite(start) || !Number.isFinite(end) || pickup >= returnDate || end <= start) return null;
    const days = Math.ceil((end - start) / 86400000);
    const monthly = type === 'monthly';
    const units = monthly ? Math.ceil(days / 30) : days;
    const unit = monthly ? 'เดือน' : 'วัน';
    const rate = monthly ? fleet[vehicle].monthly : fleet[vehicle].rate;
    return { vehicle, pickup, pickupTime, returnDate, returnTime, start, end, units, unit, rate, total: units * rate };
  }

  function overlaps(bookings, candidate) {
    return bookings.some((b) => b.vehicle === candidate.vehicle && !b.cancelled && b.step < 7
      && b.start < candidate.end && candidate.start < b.end);
  }

  function showEstimate() {
    const sample = rangeFromForm();
    const output = $('#demo-estimate');
    if (!sample) { output.textContent = 'เลือกวันคืนหลังวันรับรถอย่างน้อย 1 วัน'; return; }
    try {
      output.textContent = overlaps(read(), sample) ? 'รถรุ่นนี้มีคิวทดสอบในช่วงเวลาที่เลือก' :
        `ราคาตัวอย่าง ${sample.units} ${sample.unit} × ${money.format(sample.rate)} บาท = ${money.format(sample.total)} บาท`;
    } catch (error) { output.textContent = error.message; }
  }

  function changeRole(next) {
    role = next;
    feedback.textContent = '';
    render();
  }

  function messageFor(booking, step) {
    if (step === 'cancelled') return 'ร้านยกเลิกคำขอทดสอบและคืนคิวให้รถแล้ว';
    return stages[step].message;
  }

  function render() {
    let bookings;
    try { bookings = read(); }
    catch { feedback.textContent = 'เปิดข้อมูลทดสอบไม่ได้ กรุณาอนุญาตให้เบราว์เซอร์เก็บข้อมูลของเว็บ'; return; }
    const booking = bookings.find((entry) => entry.ref === selected) || bookings.at(-1);
    selected = booking?.ref || '';
    for (const button of document.querySelectorAll('[data-role]')) {
      button.setAttribute('aria-pressed', String(button.dataset.role === role));
    }
    $('#demo-create').hidden = role !== 'customer';
    picker.hidden = !bookings.length;
    selectBooking.replaceChildren(...bookings.toReversed().map((b) => new Option(`${b.ref} · ${fleet[b.vehicle].name}`, b.ref)));
    selectBooking.value = selected;
    detail.hidden = false;
    if (!booking) { detail.textContent = 'ยังไม่มีรายการทดสอบ เริ่มจากส่งคำขอในมุมมองลูกค้า'; return; }
    const state = booking.cancelled ? 'ยกเลิกแล้ว' : stages[booking.step].label;
    const header = `<h2>${esc(booking.ref)} · ${esc(fleet[booking.vehicle].name)}</h2>
      <p>${thaiDay(booking.pickup)} ${esc(booking.pickupTime)} น. ถึง ${thaiDay(booking.returnDate)} ${esc(booking.returnTime)} น.</p>
      <p><strong>${state}</strong> · ค่าเช่าตัวอย่าง ${money.format(booking.total)} บาท</p>`;
    if (role === 'inbox') {
      detail.innerHTML = header + `<h3>ข้อความจาก Safeway ถึงลูกค้าทดสอบ</h3>` + booking.events.toReversed().map((entry) => `
        <article class="demo-message"><strong>${esc(booking.ref)} · ${formatStamp.format(new Date(entry.at))}</strong>
          <p>${messageFor(booking, entry.step)}</p>
          <a href="?ref=${encodeURIComponent(booking.ref)}" data-customer-link>เปิดรายการฝั่งลูกค้า</a>
        </article>`).join('');
      return;
    }
    const progress = `<ol class="demo-steps" aria-label="ความคืบหน้าการจอง">${stages.map((stage, i) =>
      `<li${!booking.cancelled && i === booking.step ? ' aria-current="step"' : ''}>${stage.summary}</li>`).join('')}</ol>`;
    detail.innerHTML = header + progress + renderAction(booking) + renderDocuments(booking);
    initializeSignature();
  }

  function renderAction(booking) {
    const action = booking.cancelled ? null : actions[booking.step];
    if (!action) return '';
    if (role !== action.role) return `<p>ขั้นนี้รอ${action.role === 'shop' ? 'ร้าน' : 'ลูกค้า'}</p>`;
    let fields = '';
    if (booking.step === 1) {
      fields = `<p>ยอดมัดจำทดสอบ ${money.format(booking.deposit)} บาท · ใช้เอกสารตัวอย่างที่ระบบเตรียมไว้</p>
        <label class="demo-grid"><span>ยอดโอนตัวอย่าง</span><input name="amount" type="number" min="1" step="0.01" value="${booking.deposit}" required></label>
        <button type="button" class="btn btn-outline-navy" data-attach-samples>แนบสลิปและเอกสารตัวอย่าง</button>
        <p id="demo-proof" hidden>แนบแล้ว · สลิปทดสอบ ${esc(booking.ref)} และเอกสารผู้เช่าทดสอบ</p>`;
    } else if (booking.step === 2) {
      fields = `<p>หลักฐานตัวอย่างที่ลูกค้าส่ง · ยอด ${money.format(booking.deposit)} บาท · เอกสารผู้เช่าทดสอบ</p>`;
    } else if (booking.step === 3) {
      fields = `<p>ข้อตกลงทดสอบ · ผู้เช่ารับและคืนรถตามวันเวลาที่ระบุ ค่าเช่าตัวอย่าง ${money.format(booking.total)} บาท</p>
        <canvas id="demo-signature" width="450" height="125" aria-label="พื้นที่วาดลายเซ็นตัวอย่าง"></canvas>
        <button type="button" class="btn btn-outline-navy" data-clear-signature>ล้างลายเซ็น</button>
        <label class="demo-field">หรือพิมพ์ชื่อสมมติแทนการวาด<input name="signer" maxlength="60" placeholder="เช่น ผู้เช่าทดสอบ" autocomplete="off"></label>`;
    } else if (booking.step === 4) {
      fields = '<p>ร้านตรวจสัญญาที่ลูกค้าลงนามแล้วและยืนยันออกเอกสารตัวอย่าง</p>';
    } else if (booking.step === 5) {
      fields = `<p>ยอดคงเหลือจำลอง ${money.format(booking.total - booking.deposit)} บาท</p>`;
    } else if (booking.step === 7) {
      fields = '<p>คืนรถแล้ว ยอดค่าเช่าจำลองชำระครบ</p>';
    }
    return `<form id="demo-action" data-ref="${esc(booking.ref)}" data-step="${booking.step}">${fields}
      <button class="btn btn-gold" type="submit">${action.label}</button></form>
      ${role === 'shop' && booking.step === 0 ? '<button class="btn btn-outline-navy" type="button" data-cancel>ยกเลิกคำขอทดสอบ</button>' : ''}`;
  }

  function renderDocuments(booking) {
    if (booking.step < 5 || booking.cancelled) return '';
    const signature = booking.signature?.image;
    const drawing = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(signature || '')
      ? `<p>ลายเซ็นผู้เช่าทดสอบ</p><img src="${signature}" alt="ลายเซ็นตัวอย่าง" width="225" height="63">` : '';
    return `<button type="button" class="btn btn-outline-navy" data-show-document>เปิดใบจองและสัญญาตัวอย่าง</button>
      <article id="demo-document" hidden>
        <p><strong>เอกสารจำลอง · ใช้ทดสอบเท่านั้น</strong></p>
        <h3>ใบจองรถและสัญญาเช่าตัวอย่าง</h3>
        <p>${esc(booking.ref)} · ${esc(fleet[booking.vehicle].name)}</p>
        <p>รับ ${thaiDay(booking.pickup)} ${esc(booking.pickupTime)} น. · คืน ${thaiDay(booking.returnDate)} ${esc(booking.returnTime)} น.</p>
        <p>ค่าเช่าจำลอง ${money.format(booking.total)} บาท · มัดจำ ${money.format(booking.deposit)} บาท</p>
        <p>ผู้เช่า ${esc(booking.signature?.name || 'ผู้เช่าทดสอบ')} · ผู้รับจอง Safeway (ตัวอย่าง)</p>${drawing}
        <button type="button" class="btn btn-outline-navy" data-print-document>พิมพ์หรือบันทึก PDF</button>
      </article>`;
  }

  function initializeSignature() {
    drawn = false;
    const canvas = $('#demo-signature');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#142b4b';
    const point = (event) => {
      const rect = canvas.getBoundingClientRect();
      return [(event.clientX - rect.left) * canvas.width / rect.width,
        (event.clientY - rect.top) * canvas.height / rect.height];
    };
    canvas.addEventListener('pointerdown', (event) => {
      canvas.setPointerCapture(event.pointerId);
      ctx.beginPath();
      ctx.moveTo(...point(event));
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!canvas.hasPointerCapture(event.pointerId)) return;
      ctx.lineTo(...point(event));
      ctx.stroke();
      drawn = true;
    });
    $('[data-clear-signature]').addEventListener('click', () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      drawn = false;
    });
  }

  async function mutate(operation) {
    if (acting) return;
    acting = true;
    try {
      const update = () => {
        const bookings = read();
        const ref = operation(bookings);
        localStorage.setItem(storageKey, JSON.stringify(bookings));
        selected = ref;
      };
      if (navigator.locks) await navigator.locks.request(storageKey, update);
      else update();
      render();
      showEstimate();
      feedback.textContent = `บันทึกขั้นตอนแล้ว · ${selected}`;
    } catch (error) { feedback.textContent = error.message || 'บันทึกรายการทดสอบไม่สำเร็จ'; }
    finally { acting = false; }
  }

  function advance(actionForm) {
    const ref = actionForm.dataset.ref;
    const step = Number(actionForm.dataset.step);
    const view = role;
    const input = new FormData(actionForm);
    const proofAttached = step === 1 && !$('#demo-proof').hidden;
    const name = String(input.get('signer') || '').trim();
    const image = step === 3 && drawn ? $('#demo-signature').toDataURL() : '';
    void mutate((bookings) => {
      const booking = bookings.find((entry) => entry.ref === ref);
      if (!booking || booking.cancelled || booking.step !== step || actions[step]?.role !== view) {
        throw Error('รายการเปลี่ยนขั้นตอนแล้ว กรุณาเปิดข้อมูลล่าสุด');
      }
      if (step === 1 && (!proofAttached || Number(input.get('amount')) !== booking.deposit)) {
        throw Error('แนบหลักฐานตัวอย่างและตรวจยอดมัดจำให้ตรงก่อนส่ง');
      }
      if (step === 3) {
        if (!image && !name) throw Error('วาดลายเซ็นหรือพิมพ์ชื่อสมมติก่อนบันทึก');
        booking.signature = { name, image };
      }
      booking.step += 1;
      booking.events.push({ step: booking.step, at: new Date().toISOString() });
      return booking.ref;
    });
  }

  form.elements.vehicle.replaceChildren(...Object.entries(fleet).map(([id, vehicle]) => new Option(vehicle.name, id)));
  if (Object.hasOwn(fleet, params.get('vehicle'))) form.elements.vehicle.value = params.get('vehicle');
  if (params.get('type') === 'monthly') form.elements.type.value = 'monthly';
  for (const field of ['pickupTime', 'returnTime']) {
    const time = params.get(field) || '';
    if (/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) form.elements[field].value = time;
  }
  const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' });
  const today = dayFormat.format(new Date());
  for (const [field, param] of [['pickup', 'pickup'], ['returnDate', 'return']]) {
    const date = params.get(param) || '';
    form.elements[field].min = today;
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && date >= today) form.elements[field].value = date;
  }
  form.addEventListener('input', showEstimate);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const range = rangeFromForm();
    if (!range) { feedback.textContent = 'กรุณาเลือกวันและเวลารับ–คืนรถให้ถูกต้อง'; return; }
    void mutate((bookings) => {
      if (overlaps(bookings, range)) throw Error('รถรุ่นนี้มีคิวทดสอบในช่วงที่เลือก กรุณาเปลี่ยนวันหรือรถ');
      const ref = 'TEST-' + crypto.randomUUID().slice(0, 8).toUpperCase();
      bookings.push({ ...range, ref, step: 0, deposit: Math.min(1000, range.total), events: [{ step: 0, at: new Date().toISOString() }] });
      return ref;
    });
  });
  selectBooking.addEventListener('change', () => { selected = selectBooking.value; render(); });
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-role], [data-customer-link], [data-attach-samples], [data-show-document], [data-print-document], [data-cancel]');
    if (!button) return;
    if (button.hasAttribute('data-customer-link')) { event.preventDefault(); changeRole('customer'); }
    else if (button.dataset.role) changeRole(button.dataset.role);
    else if (button.hasAttribute('data-attach-samples')) $('#demo-proof').hidden = false;
    else if (button.hasAttribute('data-show-document')) $('#demo-document').hidden = !$('#demo-document').hidden;
    else if (button.hasAttribute('data-print-document')) window.print();
    else if (button.hasAttribute('data-cancel') && role === 'shop') {
      const ref = selected;
      void mutate((bookings) => {
        const booking = bookings.find((entry) => entry.ref === ref);
        if (!booking || booking.step !== 0 || booking.cancelled) throw Error('รายการนี้ยกเลิกจากขั้นตอนปัจจุบันไม่ได้');
        booking.cancelled = true;
        booking.events.push({ step: 'cancelled', at: new Date().toISOString() });
        return ref;
      });
    }
  });
  detail.addEventListener('submit', (event) => { event.preventDefault(); advance(event.target); });
  window.addEventListener('storage', (event) => {
    if (event.key === storageKey) { render(); showEstimate(); }
  });
  render();
  showEstimate();
})();
