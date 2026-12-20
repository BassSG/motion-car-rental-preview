(() => {
  const rail = document.querySelector('.drive-rail');
  if (!rail) return;

  const cards = [...rail.children];
  const arrows = document.querySelectorAll('[data-slide]');
  const filters = document.querySelectorAll('[data-filter]');
  const progress = document.querySelector('.drive-progress');
  const toggle = document.querySelector('[data-autoplay]');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let autoplay = !reducedMotion.matches;
  let pointerInside = false;
  let touchActive = false;
  let timer;

  function update() {
    const canScroll = rail.scrollWidth - rail.clientWidth >= 2;
    for (const arrow of arrows) arrow.disabled = !canScroll;
    toggle.disabled = !canScroll;
    const width = rail.scrollWidth || 1;
    progress.style.width = (100 * rail.clientWidth / width) + '%';
    progress.style.left = (100 * rail.scrollLeft / width) + '%';
  }

  function slide(direction) {
    const firstVisibleCard = cards.find(card => !card.hidden);
    const max = rail.scrollWidth - rail.clientWidth;
    if (!firstVisibleCard || max < 2) return;

    const step = firstVisibleCard.getBoundingClientRect().width + parseFloat(getComputedStyle(rail).columnGap);
    let left = rail.scrollLeft + direction * step;
    if (direction > 0 && rail.scrollLeft >= max - 2) left = 0;
    if (direction < 0 && rail.scrollLeft <= 2) left = max;

    rail.scrollTo({left, behavior: reducedMotion.matches ? 'instant' : 'smooth'});
  }

  function schedule() {
    clearTimeout(timer);
    if (!autoplay || document.hidden || pointerInside || touchActive || rail.contains(document.activeElement)) return;

    timer = setTimeout(() => {
      slide(1);
      schedule();
    }, 3500);
  }

  function setAutoplay(enabled) {
    autoplay = enabled;
    toggle.dataset.playing = String(enabled);
    toggle.textContent = enabled ? 'หยุดเลื่อน' : 'เลื่อนอัตโนมัติ';
    schedule();
  }

  for (const arrow of arrows) {
    arrow.addEventListener('click', () => {
      slide(Number(arrow.dataset.slide));
      schedule();
    });
  }

  for (const filter of filters) {
    filter.addEventListener('click', () => {
      for (const item of filters) item.setAttribute('aria-pressed', String(item === filter));
      for (const card of cards) {
        card.hidden = filter.dataset.filter !== 'all' && filter.dataset.filter !== card.dataset.fuel;
        const detail = document.getElementById(card.hash.slice(1));
        if (!detail) continue;
        detail.hidden = card.hidden;
        const calendar = detail.nextElementSibling;
        if (card.hidden && calendar?.id === 'car-calendar') calendar.hidden = true;
      }
      const count = cards.filter(card => !card.hidden).length;
      const grid = document.querySelector('.show-fleet-grid');
      rail.dataset.count = count;
      if (grid) grid.dataset.count = count;
      rail.scrollLeft = 0;
      update();
      schedule();
    });
  }

  toggle.addEventListener('click', () => setAutoplay(!autoplay));
  reducedMotion.addEventListener('change', () => setAutoplay(!reducedMotion.matches));
  rail.addEventListener('pointerenter', event => {
    if (event.pointerType === 'touch') return;
    pointerInside = true;
    schedule();
  });
  rail.addEventListener('pointerleave', event => {
    if (event.pointerType === 'touch') return;
    pointerInside = false;
    schedule();
  });
  rail.addEventListener('focusin', schedule);
  rail.addEventListener('focusout', () => queueMicrotask(schedule));
  rail.addEventListener('touchstart', () => {
    touchActive = true;
    schedule();
  }, {passive:true});
  for (const event of ['touchend', 'touchcancel']) {
    rail.addEventListener(event, () => {
      touchActive = false;
      schedule();
    }, {passive:true});
  }
  document.addEventListener('visibilitychange', schedule);
  rail.addEventListener('scroll', update, {passive:true});
  new ResizeObserver(update).observe(rail);
  update();
  setAutoplay(autoplay);
})();
