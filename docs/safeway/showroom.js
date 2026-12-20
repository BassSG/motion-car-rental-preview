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
    const nextDay = new Date(firstDay + 'T00:00:00Z');
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
    pickup.min = today;
    returnDate.min = nextDay.toISOString().slice(0, 10);
  }

  form.addEventListener('input', updateLimits);
  window.addEventListener('pageshow', updateLimits);
  updateLimits();
})();
