(() => {
  const rail = document.querySelector('.drive-rail');
  if (!rail) return;
  const cards = [...rail.children];
  const arrows = document.querySelectorAll('[data-slide]');
  const filters = document.querySelectorAll('[data-filter]');
  const progress = document.querySelector('.drive-progress');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function update() {
    const max = rail.scrollWidth - rail.clientWidth;
    for (const button of arrows) button.disabled = max < 2;
    progress.style.width = (100 * rail.clientWidth / rail.scrollWidth) + '%';
    progress.style.left = (100 * rail.scrollLeft / rail.scrollWidth) + '%';
  }

  for (const button of arrows) {
    button.addEventListener('click', () => {
      const direction = Number(button.dataset.slide);
      const max = rail.scrollWidth - rail.clientWidth;
      const step = rail.querySelector('a:not([hidden])').offsetWidth + parseFloat(getComputedStyle(rail).gap);
      let left = rail.scrollLeft + direction * step;
      if (direction === 1 && rail.scrollLeft >= max - 2) left = 0;
      if (direction === -1 && rail.scrollLeft < 2) left = max;
      rail.scrollTo({left, behavior: reduced.matches ? 'instant' : 'smooth'});
    });
  }
  for (const filter of filters) {
    filter.addEventListener('click', () => {
      for (const item of filters) item.setAttribute('aria-pressed', String(item === filter));
      for (const card of cards) {
        card.hidden = filter.dataset.filter !== 'all' && filter.dataset.filter !== card.dataset.fuel;
      }
      rail.scrollLeft = 0;
      update();
    });
  }
  rail.addEventListener('scroll', update, {passive:true});
  new ResizeObserver(update).observe(rail);
  update();
})();