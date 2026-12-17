const form = document.querySelector('#inquiry');
const pickup = form.elements.namedItem('pickup');
const returnDate = form.elements.namedItem('return');
const preview = document.querySelector('#message-preview');
const lineLink = document.querySelector('#line-message');
const message = document.querySelector('#message');
const shopLine = 'https://line.me/R/oaMessage/%40safeway789';

const shopCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Bangkok',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const thaiCalendar = new Intl.DateTimeFormat('th-TH', {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

function todayInBangkok() {
  const parts = Object.fromEntries(shopCalendar.formatToParts().map(({ type, value }) => [type, value]));
  return [parts.year, parts.month, parts.day].join('-');
}

function thaiDate(isoDate) {
  return thaiCalendar.format(new Date(isoDate + 'T00:00:00Z'));
}

function updateDateLimits() {
  pickup.min = todayInBangkok();
  returnDate.min = pickup.value > pickup.min ? pickup.value : pickup.min;
}

function hidePreview() {
  preview.hidden = true;
  lineLink.href = shopLine;
  message.value = '';
}

function showPreview(event) {
  event.preventDefault();
  updateDateLimits();
  if (!form.reportValidity()) return;

  const details = new FormData(form);
  const model = details.get('model').trim();
  const lines = [
    'สวัสดีค่ะ/ครับ ขอสอบถามรถว่าง SafewayCarRentals',
    'เช่า' + details.get('rental-type'),
    'รับรถ ' + thaiDate(pickup.value),
    'คืนรถ ' + thaiDate(returnDate.value),
    model ? 'สนใจรุ่น ' + model : 'ขอคำแนะนำรุ่นที่ว่าง',
    'รบกวนแจ้งค่าเช่า ค่ารับและส่ง และเงินประกันด้วยค่ะ/ครับ',
  ];
  message.value = lines.join('\n');
  lineLink.href = shopLine + '/?' + encodeURIComponent(message.value);
  preview.hidden = false;
  document.querySelector('#message-title').focus();
}

form.addEventListener('input', () => {
  updateDateLimits();
  hidePreview();
});
form.addEventListener('submit', showPreview);
updateDateLimits();
form.hidden = false;

const facebookToggle = document.querySelector('#facebook-toggle');
const facebookWidget = document.querySelector('#facebook-widget');

facebookToggle.addEventListener('click', () => {
  const shouldShow = facebookWidget.hidden;
  if (shouldShow && !facebookWidget.firstElementChild) {
    const width = Math.min(320, facebookWidget.parentElement.clientWidth);
    const url = new URL('https://www.facebook.com/plugins/page.php');
    url.search = new URLSearchParams({
      href: 'https://www.facebook.com/SafewayCarRentals/',
      width: String(width),
      height: '78',
      small_header: 'true',
      adapt_container_width: 'true',
      hide_cover: 'true',
      show_facepile: 'false',
    }).toString();

    const frame = document.createElement('iframe');
    frame.title = 'เพจ Facebook ของ SafewayCarRentals';
    frame.width = String(width);
    frame.height = '78';
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = url.href;
    facebookWidget.append(frame);
  }

  facebookWidget.hidden = !shouldShow;
  facebookToggle.setAttribute('aria-expanded', String(shouldShow));
  facebookToggle.textContent = shouldShow ? 'ซ่อนเพจในหน้านี้' : 'แสดงเพจในหน้านี้';
});

facebookToggle.hidden = false;