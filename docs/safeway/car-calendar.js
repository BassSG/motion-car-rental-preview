(() => {
  'use strict';

  const calendar = document.querySelector('#car-calendar');
  const bridge = window.SafewayLine;
  if (!calendar || !bridge) return;

  const heading = calendar.querySelector('h2');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const find = (name) => calendar.querySelector('[data-calendar-' + name + ']');
  const dates = find('dates');
  const days = find('days');
  const status = find('status');
  const previous = find('prev');
  const next = find('next');
  const reset = find('reset');
  const retry = find('retry');
  const proceed = find('continue');
  const hour = '09:00';
  const timeZone = 'Asia/Bangkok';
  const thaiDay = new Intl.DateTimeFormat('th-TH', { timeZone, weekday: 'short', day: 'numeric', month: 'short' });
  const thaiMonth = new Intl.DateTimeFormat('th-TH', { timeZone, month: 'long', year: 'numeric' });
  const thaiShortMonthYear = new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', month: 'short', year: 'numeric' });
  const bangkokDay = new Intl.DateTimeFormat('sv-SE', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const bangkokTime = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const requestedCar = new URLSearchParams(location.search).get('vehicle');
  const api = new URLSearchParams(location.search).get('api');
  const weekLabels = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
  const maxQuickMonths = 6;
  const cache = new Map();

  let cars = [];
  let selected = null;
  let pickup = '';
  let returnDate = '';
  let viewYear = 0;
  let viewMonth = 0;
  let requestNumber = 0;
  let loading = false;
  let quickBar = null;
  let weekdaysRow = null;
  let legendRow = null;

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function formatISO(year, monthIndex, day) {
    return `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
  }

  function parseISO(date) {
    const [year, month, day] = date.split('-').map(Number);
    return { year, monthIndex: month - 1, day };
  }

  function addDays(date, amount) {
    const value = new Date(date + 'T00:00:00Z');
    value.setUTCDate(value.getUTCDate() + amount);
    return value.toISOString().slice(0, 10);
  }

  function daysInMonth(year, monthIndex) {
    return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  }

  function mondayOffset(year, monthIndex) {
    const utcDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
    return (utcDay + 6) % 7;
  }

  function shiftMonth(year, monthIndex, delta) {
    const total = year * 12 + monthIndex + delta;
    return { year: Math.floor(total / 12), monthIndex: ((total % 12) + 12) % 12 };
  }

  function earliestDay() {
    const now = new Date();
    const today = bangkokDay.format(now);
    return bangkokTime.format(now) >= hour ? addDays(today, 1) : today;
  }

  function label(date) {
    return thaiDay.format(new Date(date + 'T00:00:00Z'));
  }

  function monthLabel(year, monthIndex) {
    return thaiMonth.format(new Date(Date.UTC(year, monthIndex, 1)));
  }

  // Chips use the same full Buddhist-era year as the month heading, e.g. "ธ.ค. 2569".
  function monthChipLabel(year, monthIndex) {
    return thaiShortMonthYear.format(new Date(Date.UTC(year, monthIndex, 1)));
  }

  function todayISO() {
    return bangkokDay.format(new Date());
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

  function ensureEnhancements() {
    if (!quickBar) {
      quickBar = document.createElement('div');
      quickBar.className = 'show-cal-months';
      quickBar.setAttribute('role', 'group');
      quickBar.setAttribute('aria-label', 'เลือกเดือนล่วงหน้า');
      dates.querySelector('.show-calendar-nav')?.before(quickBar);
    }
    if (!weekdaysRow) {
      weekdaysRow = document.createElement('div');
      weekdaysRow.className = 'show-cal-weekdays';
      weekdaysRow.setAttribute('aria-hidden', 'true');
      for (const name of weekLabels) {
        const cell = document.createElement('span');
        cell.textContent = name;
        weekdaysRow.append(cell);
      }
      days.before(weekdaysRow);
    }
    if (!legendRow) {
      legendRow = document.createElement('div');
      legendRow.className = 'show-cal-legend';
      legendRow.setAttribute('aria-label', 'คำอธิบายสีปฏิทิน');
      const items = [
        ['free', 'ว่าง เลือกได้'],
        ['busy', 'ไม่ว่าง จองไม่ได้'],
        ['selected', 'วันที่เลือก'],
        ['inquiry', 'ถามคิว (ร้านยืนยันคิว)'],
        ['today', 'วันนี้ (ขีดเส้นใต้)'],
      ];
      for (const [kind, text] of items) {
        const item = document.createElement('span');
        item.className = 'show-cal-legend-item';
        const dot = document.createElement('i');
        dot.dataset.state = kind;
        dot.setAttribute('aria-hidden', 'true');
        item.append(dot, document.createTextNode(text));
        legendRow.append(item);
      }
      days.after(legendRow);
    }
    days.classList.add('show-cal-grid');
    previous.setAttribute('aria-label', 'เดือนก่อนหน้า');
    previous.textContent = '‹ เดือนก่อน';
    next.setAttribute('aria-label', 'เดือนถัดไป');
    next.textContent = 'เดือนถัดไป ›';
  }

  function renderQuickMonths(minDate) {
    const start = parseISO(minDate);
    const minTotal = start.year * 12 + start.monthIndex;
    const viewTotal = viewYear * 12 + viewMonth;
    const baseTotal = Math.min(minTotal, viewTotal);
    // Always offer at least the next two months beyond the month on screen (up to 12 chips).
    const count = Math.min(12, Math.max(maxQuickMonths, viewTotal - baseTotal + 3));
    quickBar.replaceChildren();
    for (let i = 0; i < count; i += 1) {
      const total = baseTotal + i;
      const target = { year: Math.floor(total / 12), monthIndex: ((total % 12) + 12) % 12 };
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'show-cal-month-chip';
      chip.dataset.month = formatISO(target.year, target.monthIndex, 1).slice(0, 7);
      const active = target.year === viewYear && target.monthIndex === viewMonth;
      chip.setAttribute('aria-pressed', String(active));
      chip.setAttribute('aria-label', 'ดูเดือน' + monthLabel(target.year, target.monthIndex));
      chip.textContent = monthChipLabel(target.year, target.monthIndex);
      chip.addEventListener('click', () => {
        if (loading || active) return;
        viewYear = target.year;
        viewMonth = target.monthIndex;
        void showMonth();
      });
      quickBar.append(chip);
    }
  }

  async function checkSlot(car, start, end) {
    if (car.isPreview) return 'inquiry';
    const key = `${car.id}|${start}|${end}`;
    if (cache.has(key)) return cache.get(key);
    try {
      const result = await bridge.availability({ startDate: start, endDate: end, pickupTime: hour, returnTime: hour });
      if (!result?.ok || !Array.isArray(result.vehicles)) return 'unknown';
      const vehicle = result.vehicles.find((row) => row.id === car.id && row.demo === false);
      const state = vehicle?.available === true ? 'free' : vehicle?.available === false ? 'busy' : 'unknown';
      if (state !== 'unknown') cache.set(key, state);
      return state;
    } catch {
      return 'unknown';
    }
  }

  async function showMonth(moveFocus = false) {
    ensureEnhancements();
    const minimum = pickup ? addDays(pickup, 1) : earliestDay();
    const minParts = parseISO(minimum);
    if (viewYear * 12 + viewMonth < minParts.year * 12 + minParts.monthIndex) {
      viewYear = minParts.year;
      viewMonth = minParts.monthIndex;
    }
    const currentRequest = ++requestNumber;
    const car = selected;
    const from = pickup;
    const today = todayISO();
    const totalDays = daysInMonth(viewYear, viewMonth);
    const offset = mondayOffset(viewYear, viewMonth);

    previous.disabled = viewYear * 12 + viewMonth <= minParts.year * 12 + minParts.monthIndex;
    find('period').textContent = monthLabel(viewYear, viewMonth);
    find('step').textContent = from ? 'เลือกวันคืนรถ · รับ ' + label(from) : 'เลือกวันรับรถ';
    reset.hidden = !from;
    retry.hidden = true;
    renderQuickMonths(minimum);

    const dayList = [];
    for (let day = 1; day <= totalDays; day += 1) {
      dayList.push(formatISO(viewYear, viewMonth, day));
    }

    loading = true;
    days.setAttribute('aria-busy', 'true');
    days.replaceChildren();

    for (let i = 0; i < offset; i += 1) {
      const blank = document.createElement('span');
      blank.className = 'show-cal-blank';
      blank.setAttribute('aria-hidden', 'true');
      days.append(blank);
    }

    // Render skeleton buttons immediately so the calendar shape never jumps
    const buttonMap = new Map();
    for (const date of dayList) {
      const d = Number(date.slice(-2));
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'show-calendar-day show-cal-cell';
      button.dataset.date = date;
      const isToday = date === today;
      if (isToday) button.dataset.today = 'true';
      const isPickup = Boolean(from && date === from);
      const isPast = date < minimum;
      button.disabled = true;
      if (isPickup) {
        button.dataset.state = 'pickup';
        button.setAttribute('aria-pressed', 'true');
      } else if (isPast) {
        button.dataset.state = 'past';
      } else {
        button.dataset.state = 'loading';
      }
      button.setAttribute('aria-label', (isToday ? 'วันนี้ ' : '') + label(date) + (isPickup ? ' วันที่รับรถที่เลือก' : isPast ? ' ผ่านแล้ว' : ' กำลังเช็กคิว'));
      const num = document.createElement('strong');
      num.textContent = String(d);
      const detail = document.createElement('small');
      detail.textContent = isPickup ? 'วันรับ' : isPast ? '' : '…';
      button.append(num, detail);
      days.append(button);
      buttonMap.set(date, { button, detail });
    }

    status.textContent = car.isPreview ? '' : 'กำลังเช็กคิวเดือน ' + monthLabel(viewYear, viewMonth) + '…';

    const checkable = dayList.filter((date) => date >= minimum);
    const results = await Promise.all(
      checkable.map((date) => checkSlot(car, from || date, from ? date : addDays(date, 1))),
    );
    if (currentRequest !== requestNumber) return;

    const statuses = {
      free: 'ว่าง',
      busy: 'ไม่ว่าง',
      unknown: 'เช็กไม่ได้',
      inquiry: 'ถามคิว',
    };
    // Spoken labels carry the state in words so colour is never the only signal.
    const spoken = {
      free: 'ว่าง กดเพื่อเลือกวันนี้',
      busy: 'ไม่ว่าง จองไม่ได้',
      unknown: 'เช็กคิวไม่ได้',
      inquiry: 'ร้านยืนยันคิว กดเพื่อเลือกวันนี้',
    };

    for (const [index, state] of results.entries()) {
      const date = checkable[index];
      const entry = buttonMap.get(date);
      if (!entry) continue;
      const { button, detail } = entry;
      const selectable = state === 'free' || state === 'inquiry';
      const isPickupDate = Boolean(from && date === from);
      const isReturnDate = Boolean(from && returnDate && date === returnDate && selectable);
      const todayWord = date === today ? 'วันนี้ ' : '';
      button.disabled = isPickupDate ? true : !selectable;
      if (!selectable) button.setAttribute('aria-disabled', 'true');
      else button.removeAttribute('aria-disabled');
      if (isPickupDate) {
        button.dataset.state = 'pickup';
        button.setAttribute('aria-pressed', 'true');
        detail.textContent = 'วันรับ';
        button.setAttribute('aria-label', todayWord + label(date) + ' วันที่รับรถที่เลือก');
        continue;
      }
      button.dataset.state = state;
      button.dataset.base = state;
      button.removeAttribute('aria-pressed');
      detail.textContent = statuses[state];
      let spokenText = spoken[state];
      if (isReturnDate) {
        button.setAttribute('aria-pressed', 'true');
        button.dataset.state = 'return';
        detail.textContent = 'วันคืน';
        spokenText = 'วันที่คืนรถที่เลือก';
      } else if (from && returnDate && date > from && date < returnDate) {
        button.dataset.inRange = 'true';
      }
      button.setAttribute('aria-label', todayWord + label(date) + ' ' + spokenText);
    }

    loading = false;
    days.setAttribute('aria-busy', 'false');
    const canChoose = results.includes('free') || results.includes('inquiry');
    const incomplete = results.includes('unknown');
    retry.hidden = !incomplete;
    status.textContent = car.isPreview
      ? 'คันนี้ยังไม่เชื่อมปฏิทินคิวสด กรุณาเลือกวันรับ–คืนเพื่อส่งให้ร้านตรวจคิวว่างจริง'
      : incomplete
      ? 'เช็กคิวได้ไม่ครบ ลองอีกครั้งหรือสอบถามร้าน'
      : canChoose ? '' : 'เดือนนี้ไม่มีวันที่เลือกได้ ลองเลือกเดือนอื่นด้านบน';
    if (moveFocus) (days.querySelector('button:not(:disabled)') || next).focus({ preventScroll: true });
  }

  function updateRangeStyles() {
    const today = todayISO();
    const shortByBase = { free: 'ว่าง', inquiry: 'ถามคิว', busy: 'ไม่ว่าง', unknown: 'เช็กไม่ได้' };
    const spokenByBase = {
      free: 'ว่าง กดเพื่อเลือกวันนี้',
      inquiry: 'ร้านยืนยันคิว กดเพื่อเลือกวันนี้',
      busy: 'ไม่ว่าง จองไม่ได้',
      unknown: 'เช็กคิวไม่ได้',
    };
    for (const button of days.querySelectorAll('.show-cal-cell')) {
      const date = button.dataset.date;
      const base = button.dataset.base || button.dataset.state;
      const todayWord = date === today ? 'วันนี้ ' : '';
      button.removeAttribute('data-in-range');
      if (pickup && date === pickup) {
        button.dataset.state = 'pickup';
        button.setAttribute('aria-pressed', 'true');
        button.setAttribute('aria-label', todayWord + label(date) + ' วันที่รับรถที่เลือก');
      } else if (pickup && returnDate && date === returnDate) {
        button.dataset.state = 'return';
        button.setAttribute('aria-pressed', 'true');
        button.setAttribute('aria-label', todayWord + label(date) + ' วันที่คืนรถที่เลือก');
      } else if (pickup && returnDate && date > pickup && date < returnDate && shortByBase[base]) {
        button.dataset.state = base;
        button.dataset.inRange = 'true';
        button.removeAttribute('aria-pressed');
        button.setAttribute('aria-label', todayWord + label(date) + ' ' + spokenByBase[base] + ' อยู่ในช่วงที่เลือก');
      } else {
        button.removeAttribute('aria-pressed');
        if (shortByBase[base] && date > pickup) {
          button.dataset.state = base;
          button.setAttribute('aria-label', todayWord + label(date) + ' ' + spokenByBase[base]);
        }
      }
    }
  }

  function openCalendar(link) {
    const id = link.dataset.calendarVehicle;
    const fallbackName = link.dataset.calendarName;
    let car = cars.find((entry) => entry.id === id);
    if (!car && fallbackName) {
      car = { id, name: fallbackName, isPreview: !link.hasAttribute('data-calendar-live') };
    }
    if (!car) return false;
    selected = car;
    pickup = '';
    returnDate = '';
    const minParts = parseISO(earliestDay());
    viewYear = minParts.year;
    viewMonth = minParts.monthIndex;
    proceed.hidden = true;
    proceed.textContent = car.isPreview ? 'ไปต่อเพื่อสอบถามคิว' : 'ไปต่อเพื่อจองรถ';
    find('selection').hidden = true;
    const fallback = find('fallback');
    fallback.href = bookingLink(car);
    fallback.hidden = false;
    heading.textContent = car.isPreview ? 'เลือกวันรับ–คืนรถ' : 'วันว่างของรถ';
    find('car').textContent = car.name;
    find('note').textContent = car.isPreview
      ? 'เลือกวันที่ต้องการเพื่อให้ร้านตรวจคิว'
      : 'เช็กคิวรับ–คืนเวลา 09:00 น. ตามเวลาไทย คิวอาจเปลี่ยนได้จนกว่าร้านจะยืนยัน';
    dates.hidden = false;
    link.closest('article')?.after(calendar);
    calendar.hidden = false;
    heading.focus({ preventScroll: true });
    calendar.scrollIntoView({ behavior: motion.matches ? 'auto' : 'smooth', block: 'start' });
    void showMonth();
    return true;
  }

  document.addEventListener('click', async (event) => {
    const link = event.target.closest('[data-calendar-vehicle]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const id = link.dataset.calendarVehicle;
    if (window.SafewayShowcase && typeof window.SafewayShowcase.canHandle === 'function' && window.SafewayShowcase.canHandle(id)) {
      event.preventDefault();
      if (!window.SafewayShowcase.isOpen()) {
        window.SafewayShowcase.open(id, { mode: 'calendar', trigger: link });
      }
      return;
    }
    event.preventDefault();
    await bridge.ready;
    if (!openCalendar(link)) showCalendarUnavailable(link.href);
  });

  days.addEventListener('click', (event) => {
    const button = event.target.closest('button:not(:disabled)');
    if (!button || loading) return;
    const chosen = button.dataset.date;
    if (!pickup) {
      pickup = chosen;
      returnDate = '';
      const nextParts = parseISO(addDays(pickup, 1));
      viewYear = nextParts.year;
      viewMonth = nextParts.monthIndex;
      void showMonth(true);
      return;
    }
    returnDate = chosen;
    updateRangeStyles();
    proceed.href = bookingLink(selected, pickup, returnDate);
    proceed.hidden = false;
    const selection = find('selection');
    selection.textContent = 'ช่วงที่เลือก ' + label(pickup) + ' ถึง ' + label(returnDate);
    selection.hidden = false;
  });

  previous.addEventListener('click', () => {
    if (loading) return;
    const target = shiftMonth(viewYear, viewMonth, -1);
    viewYear = target.year;
    viewMonth = target.monthIndex;
    void showMonth();
  });

  next.addEventListener('click', () => {
    if (loading) return;
    const target = shiftMonth(viewYear, viewMonth, 1);
    viewYear = target.year;
    viewMonth = target.monthIndex;
    void showMonth();
  });

  reset.addEventListener('click', () => {
    if (loading) return;
    const parts = parseISO(pickup || earliestDay());
    viewYear = parts.year;
    viewMonth = parts.monthIndex;
    pickup = '';
    returnDate = '';
    proceed.hidden = true;
    find('selection').hidden = true;
    void showMonth(true);
  });

  retry.addEventListener('click', () => { if (!loading) void showMonth(); });

  function showCalendarUnavailable(href) {
    heading.textContent = 'วันว่างของรถ';
    dates.hidden = true;
    find('car').textContent = '';
    find('note').textContent = '';
    find('selection').hidden = true;
    proceed.hidden = true;
    retry.hidden = true;
    status.textContent = 'ยังดูปฏิทินของรถคันนี้ไม่ได้ กรุณาสอบถามคิวกับร้าน';
    const fallback = find('fallback');
    fallback.href = href;
    fallback.hidden = false;
    calendar.hidden = false;
    heading.focus();
  }

  void bridge.ready.then((config) => {
    cars = (Array.isArray(config?.vehicles) ? config.vehicles : [])
      .filter((car) => car.status === 'ready' && car.demo === false && car.id && car.name && Number(car.dailyRate) > 0);
    const extra = document.querySelector('[data-other-cars]');
    const displayed = new Set([...document.querySelectorAll('[data-calendar-vehicle]')]
      .map((link) => link.dataset.calendarVehicle));
    for (const car of cars.filter((entry) => !displayed.has(entry.id))) {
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
    if (!requestedCar || selected) return;
    if (window.SafewayShowcase && typeof window.SafewayShowcase.canHandle === 'function' && window.SafewayShowcase.canHandle(requestedCar)) {
      if (window.SafewayShowcase.isOpen()) calendar.hidden = true;
      return;
    }
    const link = [...document.querySelectorAll('[data-calendar-vehicle]')]
      .find((item) => item.dataset.calendarVehicle === requestedCar);
    if (link && openCalendar(link)) return;
    showCalendarUnavailable(link?.href || 'booking.html');
  });
})();
