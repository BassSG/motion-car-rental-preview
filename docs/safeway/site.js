/* Safeway Car Rentals · shared page behaviour (no external dependencies) */
(() => {
  const doc = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Sticky header: hairline + soft shadow once the page moves
  const header = document.querySelector('.site-header');
  if (header) {
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  // Old single-page links used /safeway/#booking. Send them to the booking page.
  if (document.body.dataset.page === 'home' && location.hash === '#booking') {
    location.replace('booking.html' + location.search);
    return;
  }

  // Gentle entrance for content below the fold. Without JS (or with reduced motion) everything is visible.
  const revealNodes = Array.from(document.querySelectorAll('.reveal'));
  if (revealNodes.length && 'IntersectionObserver' in window && !reduceMotion.matches) {
    doc.classList.add('js-reveal');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' });
    revealNodes.forEach((node) => observer.observe(node));
  }

  // Facebook Page Plugin: nothing is requested from Facebook until a visitor asks to see it.
  const pageUrl = 'https://www.facebook.com/SafewayCarRentals/';
  document.querySelectorAll('[data-fb-toggle]').forEach((button) => {
    const target = document.querySelector(button.dataset.fbTarget || '');
    if (!target) return;

    const labelShow = button.dataset.labelShow || button.textContent.trim();
    const labelHide = button.dataset.labelHide || labelShow;

    button.addEventListener('click', () => {
      const willShow = target.hidden;

      if (willShow) {
        target.hidden = false;

        if (!target.querySelector('iframe')) {
          const available = target.clientWidth || 500;
          const width = Math.max(280, Math.min(500, Math.floor(available - 2)));
          const requestedHeight = Number(button.dataset.fbHeight) || 600;
          const height = Math.min(700, Math.max(80, requestedHeight));
          const tabs = button.dataset.fbTabs || '';
          const url = new URL('https://www.facebook.com/plugins/page.php');

          const params = new URLSearchParams({
            href: pageUrl,
            width: String(width),
            height: String(height),
            small_header: String(button.dataset.fbSmallHeader !== 'false'),
            adapt_container_width: 'true',
            hide_cover: String(button.dataset.fbHideCover !== 'false'),
            show_facepile: String(button.dataset.fbFacepile === 'true'),
          });
          if (tabs) params.set('tabs', tabs);
          url.search = params.toString();

          const frame = document.createElement('iframe');
          frame.title = button.dataset.fbTitle || 'เพจ Facebook ของ SafewayCarRentals';
          frame.src = url.href;
          frame.width = String(width);
          frame.height = String(height);
          frame.style.width = width + 'px';
          frame.style.height = height + 'px';
          frame.setAttribute('scrolling', 'no');
          frame.setAttribute('frameborder', '0');
          frame.setAttribute('allow', 'encrypted-media');
          frame.referrerPolicy = 'strict-origin-when-cross-origin';
          target.appendChild(frame);
        }
      } else {
        target.hidden = true;
      }

      button.setAttribute('aria-expanded', String(willShow));
      button.textContent = willShow ? labelHide : labelShow;
    });
  });
})();
