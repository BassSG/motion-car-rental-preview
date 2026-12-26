(() => {
  // Retry once after the first page load if a stylesheet is missing or served empty.
  window.addEventListener('load', () => {
    for (const link of document.querySelectorAll('link[rel="stylesheet"]')) {
      if (link.sheet && link.sheet.cssRules.length) continue;
      const url = new URL(link.href);
      url.searchParams.set('retry', '1');
      link.href = url.href;
    }
  }, { once: true });

  const themeControl = document.querySelector('.show-theme');
  if (themeControl) themeControl.hidden = false;
  const installButton = document.querySelector('.show-install');
  if (installButton && 'serviceWorker' in navigator) installButton.hidden = false;

  const form = document.querySelector('[data-quick-dates]');
  if (!form) return;

  const pickup = form.elements.namedItem('pickup');
  const returnDate = form.elements.namedItem('return');
  const bangkokDate = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit',
  });
  function updateLimits() {
    const today = bangkokDate.format(new Date());
    const firstDay = pickup.value && pickup.value >= today ? pickup.value : today;
    pickup.min = today;
    returnDate.min = addDays(firstDay, 1);
  }
  function addDays(iso, amount) {
    const value = new Date(iso + 'T00:00:00Z');
    value.setUTCDate(value.getUTCDate() + amount);
    return value.toISOString().slice(0, 10);
  }

  form.addEventListener('input', updateLimits);
  window.addEventListener('pageshow', updateLimits);
  updateLimits();

  // Thai date fields. The native inputs stay in the form (same names, same YYYY-MM-DD values);
  // a button shows the Thai date and opens a calendar styled like the car availability calendar.
  const thaiDate = (options) => new Intl.DateTimeFormat('th-TH', { timeZone: 'UTC', ...options });
  const shortDate = thaiDate({ day: 'numeric', month: 'short', year: 'numeric' });
  const fullDate = thaiDate({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const monthName = thaiDate({ month: 'long', year: 'numeric' });
  const toDate = (iso) => new Date(iso + 'T00:00:00Z');
  const strip = form.closest('.itinerary');

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text) element.textContent = text;
    return element;
  }
  function iconButton(text, label) {
    const element = node('button', 'date-pop-step', text);
    element.type = 'button';
    element.setAttribute('aria-label', label);
    return element;
  }

  const fields = [
    { input: pickup, name: 'วันรับรถ', empty: 'เลือกวันรับรถ' },
    { input: returnDate, name: 'วันคืนรถ', empty: 'เลือกวันคืนรถ' },
  ];
  const popover = node('div', 'date-pop');
  popover.id = 'quick-date-pop';
  popover.hidden = true;
  popover.setAttribute('role', 'dialog');
  const bar = node('div', 'date-pop-bar');
  const previous = iconButton('‹', 'เดือนก่อนหน้า');
  const next = iconButton('›', 'เดือนถัดไป');
  const period = node('strong', 'date-pop-period');
  period.setAttribute('aria-live', 'polite');
  bar.append(previous, period, next);
  const title = node('p', 'date-pop-title');
  const weekdays = node('div', 'date-pop-week');
  weekdays.setAttribute('aria-hidden', 'true');
  for (const day of ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.']) weekdays.append(node('span', '', day));
  const grid = node('div', 'date-pop-grid');
  popover.append(title, bar, weekdays, grid);

  let active = null;
  let cursor = '';

  for (const field of fields) {
    const label = field.input.closest('label');
    const slot = node('div', 'date-slot');
    const trigger = node('button', 'date-field');
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', popover.id);
    trigger.setAttribute('aria-expanded', 'false');
    field.text = node('span', 'date-field-value');
    trigger.append(node('span', 'date-field-label', field.name), field.text);
    field.trigger = trigger;
    field.input.classList.add('date-native');
    field.input.tabIndex = -1;
    field.input.setAttribute('aria-hidden', 'true');
    field.input.required = false;
    slot.append(trigger, field.input);
    label.replaceWith(slot);
    trigger.addEventListener('click', () => (active === field ? close(true) : open(field)));
  }
  strip.append(popover);

  function syncFields() {
    for (const field of fields) {
      const value = field.input.value;
      field.text.textContent = value ? shortDate.format(toDate(value)) : field.empty;
      field.trigger.classList.toggle('is-empty', !value);
      field.trigger.setAttribute('aria-label', field.name + (value ? ' ' + fullDate.format(toDate(value)) : ' ยังไม่ได้เลือก'));
      if (value) field.trigger.classList.remove('is-missing');
    }
  }

  function render(focusCursor) {
    const today = bangkokDate.format(new Date());
    const min = active.input.min || today;
    if (cursor < min) cursor = min;
    const first = cursor.slice(0, 8) + '01';
    const offset = (toDate(first).getUTCDay() + 6) % 7;
    const length = new Date(Date.UTC(Number(cursor.slice(0, 4)), Number(cursor.slice(5, 7)), 0)).getUTCDate();
    period.textContent = monthName.format(toDate(first));
    title.textContent = active === fields[1] && pickup.value
      ? 'เลือกวันคืนรถ · รับ ' + shortDate.format(toDate(pickup.value))
      : active.empty;
    previous.disabled = first <= min;
    grid.replaceChildren();
    for (let i = 0; i < offset; i += 1) grid.append(node('span'));
    for (let day = 1; day <= length; day += 1) {
      const iso = first.slice(0, 8) + String(day).padStart(2, '0');
      const button = node('button', 'date-pop-day', String(day));
      button.type = 'button';
      button.dataset.date = iso;
      button.disabled = iso < min;
      button.tabIndex = iso === cursor ? 0 : -1;
      const picked = iso === pickup.value ? 'วันรับรถ' : iso === returnDate.value ? 'วันคืนรถ' : '';
      if (picked) button.setAttribute('aria-pressed', 'true');
      if (pickup.value && returnDate.value && iso > pickup.value && iso < returnDate.value) button.classList.add('is-between');
      if (iso === today) button.setAttribute('aria-current', 'date');
      button.setAttribute('aria-label', fullDate.format(toDate(iso)) + (picked ? ' ' + picked : ''));
      grid.append(button);
    }
    if (focusCursor) grid.querySelector('[data-date="' + cursor + '"]')?.focus({ preventScroll: true });
  }

  function open(field) {
    if (active) active.trigger.setAttribute('aria-expanded', 'false');
    active = field;
    updateLimits();
    cursor = field.input.value || (field === fields[1] && pickup.value ? returnDate.min : field.input.min);
    popover.dataset.field = field.input.name;
    popover.setAttribute('aria-label', field.empty);
    popover.hidden = false;
    strip.classList.add('is-picking');
    field.trigger.setAttribute('aria-expanded', 'true');
    // Desktop only (narrow screens set both edges in CSS): line the calendar up under its field.
    const slot = field.trigger.parentElement;
    const inset = parseFloat(getComputedStyle(slot).paddingLeft) - 14;
    popover.style.setProperty('--pop-x', Math.min(slot.offsetLeft + inset, strip.clientWidth - 340) + 'px');
    render(true);
    popover.scrollIntoView({ block: 'nearest' });
  }

  function close(restoreFocus) {
    if (!active) return;
    const trigger = active.trigger;
    active = null;
    popover.hidden = true;
    strip.classList.remove('is-picking');
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus({ preventScroll: true });
  }

  // Moves the keyboard cursor, never before the first selectable day.
  function move(iso) {
    cursor = iso < active.input.min ? active.input.min : iso;
    render(true);
  }
  function shiftMonth(delta) {
    const year = Number(cursor.slice(0, 4));
    const month = Number(cursor.slice(5, 7)) - 1 + delta;
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return new Date(Date.UTC(year, month, Math.min(Number(cursor.slice(8)), last))).toISOString().slice(0, 10);
  }
  previous.addEventListener('click', () => {
    cursor = shiftMonth(-1);
    render(false);
    if (previous.disabled) next.focus();
  });
  next.addEventListener('click', () => { cursor = shiftMonth(1); render(false); });

  grid.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-date]');
    if (!button || button.disabled) return;
    const field = active;
    field.input.value = button.dataset.date;
    if (field === fields[0] && returnDate.value && returnDate.value <= pickup.value) returnDate.value = '';
    field.input.dispatchEvent(new Event('input', { bubbles: true }));
    field.input.dispatchEvent(new Event('change', { bubbles: true }));
    if (field === fields[0] && !returnDate.value) open(fields[1]);
    else close(true);
  });

  popover.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); close(true); return; }
    if (!event.target.matches('button[data-date]')) return;
    const weekday = (toDate(cursor).getUTCDay() + 6) % 7;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -weekday, End: 6 - weekday }[event.key];
    if (step !== undefined) { event.preventDefault(); move(addDays(cursor, step)); }
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      move(shiftMonth(event.key === 'PageUp' ? -1 : 1));
    }
  });

  document.addEventListener('pointerdown', (event) => {
    if (active && !popover.contains(event.target) && !event.target.closest('.date-field')) close(false);
  });
  strip.addEventListener('focusout', (event) => {
    if (active && event.relatedTarget && !popover.contains(event.relatedTarget) && !event.relatedTarget.closest('.date-field')) close(false);
  });

  form.addEventListener('submit', (event) => {
    const missing = fields.find((field) => !field.input.value || field.input.value < field.input.min);
    if (!missing) return;
    event.preventDefault();
    missing.input.value = '';
    syncFields();
    missing.trigger.classList.add('is-missing');
    open(missing);
  });
  form.addEventListener('input', syncFields);
  window.addEventListener('pageshow', () => { close(false); syncFields(); });
  syncFields();
})();
