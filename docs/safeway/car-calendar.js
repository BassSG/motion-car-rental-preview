(() => {
  'use strict';

  const calendar = document.querySelector('#car-calendar');
  const bridge = window.SafewayLine;
  if (!calendar || !bridge) return;

  const find = (name) => calendar.querySelector('[data-calendar-' + name + ']');
  const dates = find('dates');
  const days = find('days');
  const status = find('status');
  const previous = find('prev');
  const next = find('next');
  const reset = find('reset');
  const retry = find('retry');
  const proceed = find('continue');
  const dayCount = 7;
  const hour = '09:00';
  const timeZone = 'Asia/Bangkok';
  const thaiDay = new Intl.DateTimeFormat('th-TH', { timeZone, weekday: 'short', day: 'numeric', month: 'short' });
  const bangkokDay = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const bangkokTime = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const requestedCar = new URLSearchParams(location.search).get('vehicle');
  const api = new URLSearchParams(location.search).get('api');

  let cars = [];
  let selected = null;
  let pickup = '';
  let returnDate = '';
  let week = '';
  let requestNumber = 0;
  let loading = false;

  function addDays(date, amount) {
    const value = new Date(date + 'T00:00:00Z');
    value.setUTCDate(value.getUTCDate() + amount);
    return value.toISOString().slice(0, 10);
  }

  function earliestDay() {
    const now = new Date();
    const today = bangkokDay.format(now);
    return bangkokTime.format(now) >= hour ? addDays(today, 1) : today;
  }

  function label(date) {
    return thaiDay.format(new Date(date + 'T00:00:00Z'));
  }

  function bookingLink(car, start = '', end = '') {
    const params = new URLSearchParams({ vehicle: car.id, model: car.name, calendar: '1' });
    if (start && end) {
      params.set('pickup', start);
      params.set('return', end);
    }
    if (api) params.set('api', api);
    return 'booking.html?' + params;
  }

  async function checkSlot(car, start, end) {
    if (car.isPreview) return 'inquiry';
    try {
      const result = await bridge.availability({ startDate: start, endDate: end, pickupTime: hour, returnTime: hour });
      if (!result?.ok || !Array.isArray(result.vehicles)) return 'unknown';
      const vehicle = result.vehicles.find((row) => row.id === car.id && row.demo === false);
      if (vehicle?.available === true) return 'free';
      return vehicle?.available === false ? 'busy' : 'unknown';
    } catch {
      return 'unknown';
    }
  }

  async function showWeek(moveFocus = false) {
    const minimum = pickup ? addDays(pickup, 1) : earliestDay();
    if (week < minimum) week = minimum;
    const currentRequest = ++requestNumber;
    const incoming = Array.from({ length: dayCount }, (_, index) => addDays(week, index));
    const car = selected;
    const from = pickup;
    previous.disabled = week <= minimum;
    find('period').textContent = label(week) + ' – ' + label(incoming.at(-1));
    find('step').textContent = from ? 'เลือกวันคืนรถ · รับ ' + label(from) : 'เลือกวันรับรถ';
    reset.hidden = !from;
    retry.hidden = true;
    loading = true;
    days.setAttribute('aria-busy', 'true');
    days.replaceChildren();
    status.textContent = 'กำลังเช็กคิว…';

    const results = await Promise.all(incoming.map((day) => checkSlot(car, from || day, from ? day : addDays(day, 1))));
    if (currentRequest !== requestNumber) return;
    const statuses = { free: 'เลือกได้', busy: 'ไม่ว่าง', unknown: 'ยังเช็กไม่ได้', inquiry: 'เลือกเพื่อถามคิว' };
    for (const [index, state] of results.entries()) {
      const day = incoming[index];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'show-calendar-day';
      button.dataset.state = state;
      button.dataset.date = day;
      const selectable = state === 'free' || state === 'inquiry';
      button.disabled = !selectable;
      if (from && selectable) button.setAttribute('aria-pressed', String(day === returnDate));
      const date = document.createElement('strong');
      date.textContent = label(day);
      const detail = document.createElement('small');
      detail.textContent = statuses[state];
      button.append(date, detail);
      days.append(button);
    }
    loading = false;
    days.setAttribute('aria-busy', 'false');
    const canChoose = results.includes('free') || results.includes('inquiry');
    const incomplete = results.includes('unknown');
    retry.hidden = !incomplete;
    status.textContent = car.isPreview
      ? 'เลือกรับ–คืนที่ต้องการ แล้วกดไปต่อเพื่อให้ร้านยืนยันคิวและราคาทาง LINE'
      : incomplete
      ? 'เช็กคิวได้ไม่ครบ ลองอีกครั้งหรือสอบถามร้าน'
      : canChoose ? '' : 'ช่วงนี้ไม่มีวันที่เลือกได้ ลองดูสัปดาห์อื่น';
    if (moveFocus) (days.querySelector('button:not(:disabled)') || next).focus({ preventScroll: true });
  }

  function openCalendar(id, focusHeading, fallbackName = '') {
    let car = cars.find((entry) => entry.id === id);
    if (!car && fallbackName) {
      car = { id, name: fallbackName, isPreview: true };
    }
    if (!car) return false;
    selected = car;
    pickup = '';
    returnDate = '';
    week = earliestDay();
    proceed.hidden = true;
    find('selection').hidden = true;
    const fallback = find('fallback');
    fallback.href = bookingLink(car);
    fallback.hidden = false;
    find('car').textContent = car.name;
    dates.hidden = false;
    calendar.hidden = false;
    calendar.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (focusHeading) calendar.querySelector('h2').focus({ preventScroll: true });
    void showWeek();
    return true;
  }

  document.addEventListener('click', async (event) => {
    const link = event.target.closest('[data-calendar-vehicle]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    await fleetReady;
    if (!openCalendar(link.dataset.calendarVehicle, true, link.dataset.calendarName || '')) showCalendarUnavailable(link.href);
  });
  days.addEventListener('click', (event) => {
    const button = event.target.closest('button:not(:disabled)');
    if (!button || loading) return;
    const chosen = button.dataset.date;
    if (!pickup) {
      pickup = chosen;
      week = addDays(pickup, 1);
      void showWeek(true);
      return;
    }
    returnDate = chosen;
    for (const option of days.querySelectorAll('[aria-pressed]')) {
      option.setAttribute('aria-pressed', String(option === button));
    }
    proceed.href = bookingLink(selected, pickup, returnDate);
    proceed.hidden = false;
    const selection = find('selection');
    selection.textContent = 'ช่วงที่เลือก ' + label(pickup) + ' ถึง ' + label(returnDate);
    selection.hidden = false;
  });
  previous.addEventListener('click', () => {
    if (loading) return;
    week = addDays(week, -dayCount);
    void showWeek();
  });
  next.addEventListener('click', () => {
    if (loading) return;
    week = addDays(week, dayCount);
    void showWeek();
  });
  reset.addEventListener('click', () => {
    if (loading) return;
    week = pickup;
    pickup = '';
    returnDate = '';
    proceed.hidden = true;
    find('selection').hidden = true;
    void showWeek(true);
  });
  retry.addEventListener('click', () => { if (!loading) void showWeek(); });

  function showCalendarUnavailable(href) {
    dates.hidden = true;
    find('car').textContent = '';
    find('selection').hidden = true;
    proceed.hidden = true;
    retry.hidden = true;
    status.textContent = 'ยังดูปฏิทินของรถคันนี้ไม่ได้ กรุณาสอบถามคิวกับร้าน';
    const fallback = find('fallback');
    fallback.href = href;
    fallback.hidden = false;
    calendar.hidden = false;
    calendar.querySelector('h2').focus();
  }

  const fleetReady = bridge.ready.then((config) => {
    cars = (Array.isArray(config?.vehicles) ? config.vehicles : [])
      .filter((car) => car.status === 'ready' && car.demo === false && car.id && car.name);
    const extra = document.querySelector('[data-other-cars]');
    for (const car of cars.filter((entry) => entry.id !== 'v-yaris')) {
      const card = document.createElement('article');
      card.className = 'show-card';
      const name = document.createElement('h3');
      name.textContent = car.name;
      const link = document.createElement('a');
      link.className = 'show-text-link';
      link.href = bookingLink(car);
      link.dataset.calendarVehicle = car.id;
      link.setAttribute('aria-label', 'ดูวันว่างของ ' + car.name);
      link.textContent = 'ดูวันว่างของคันนี้';
      card.append(name, link);
      extra.append(card);
    }
    extra.closest('section').hidden = !extra.childElementCount;
    if (!requestedCar || openCalendar(requestedCar, true)) return;
    const fallback = [...document.querySelectorAll('[data-calendar-vehicle]')]
      .find((link) => link.dataset.calendarVehicle === requestedCar);
    showCalendarUnavailable(fallback?.href || 'booking.html');
  });
})();
