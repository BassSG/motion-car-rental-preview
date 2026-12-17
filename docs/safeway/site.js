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

  // PWA: register the offline app shell (no external requests are cached)
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
    });
  }

  // PWA: install button / Android-Chrome prompt / iOS home-screen instructions
  const standalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const docRoot = document.documentElement;
  if (standalone) docRoot.classList.add('is-standalone');

  const DISMISS_KEY = 'safeway-install-dismissed-v1';
  const banner = document.querySelector('#install-banner');
  const bannerTitle = banner ? banner.querySelector('.install-banner-copy strong') : null;
  const bannerText = banner ? banner.querySelector('.install-banner-copy span') : null;
  const bannerAction = banner ? banner.querySelector('[data-install-banner-action]') : null;
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent || '')
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let deferredPrompt = null;
  let installDismissed = false;
  try {
    installDismissed = window.localStorage.getItem(DISMISS_KEY) === '1';
  } catch (error) {
    installDismissed = false;
  }

  function hideInstallBanner() {
    if (banner) banner.hidden = true;
    document.body.classList.remove('has-install-banner');
  }

  function markInstalled() {
    docRoot.classList.add('is-installed');
    hideInstallBanner();
  }

  function showInstallBanner(mode) {
    if (!banner || installDismissed || standalone || docRoot.classList.contains('is-installed')) return;
    if (mode === 'ios') {
      if (bannerTitle) bannerTitle.textContent = 'ติดตั้ง Safeway ไว้บนหน้าจอโฮม';
      if (bannerText) bannerText.textContent = 'แตะปุ่มแชร์ใน Safari แล้วเลือก “เพิ่มไปที่หน้าจอโฮม”';
      if (bannerAction) bannerAction.textContent = 'ดูวิธีติดตั้ง';
    } else {
      if (bannerTitle) bannerTitle.textContent = 'ติดตั้ง Safeway เป็นแอป';
      if (bannerText) bannerText.textContent = 'เปิดเร็วจากหน้าจอโฮม ใช้งานง่ายทั้งมือถือและคอม';
      if (bannerAction) bannerAction.textContent = 'ติดตั้ง';
    }
    banner.hidden = false;
    document.body.classList.add('has-install-banner');
  }

  function ensureInstallDialog() {
    let dialog = document.querySelector('#install-dialog');
    if (dialog) return dialog;

    dialog = document.createElement('dialog');
    dialog.id = 'install-dialog';
    dialog.className = 'install-dialog';
    dialog.setAttribute('aria-labelledby', 'install-dialog-title');
    dialog.setAttribute('aria-describedby', 'install-dialog-desc');
    dialog.innerHTML = `
      <div class="install-dialog-card">
        <div class="install-dialog-head">
          <span class="install-dialog-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
          </span>
          <div>
            <p class="eyebrow eyebrow--dark">ติดตั้งแอป</p>
            <h2 id="install-dialog-title">ติดตั้ง Safeway ไว้ใช้งานเร็ว ๆ</h2>
          </div>
          <button class="install-dialog-x" type="button" data-install-close aria-label="ปิดหน้าต่างติดตั้งแอป">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="6" y1="6" x2="18" y2="18"/><line x1="18" y1="6" x2="6" y2="18"/></svg>
          </button>
        </div>
        <p class="install-dialog-lead" id="install-dialog-desc">เพิ่ม Safeway ไว้บนหน้าจอโฮมหรือเดสก์ท็อป เปิดใช้งานได้เหมือนแอปทั้งบนมือถือและคอมพิวเตอร์</p>
        <div class="install-steps">
          <div class="install-step">
            <span class="install-step-num">1</span>
            <div><strong>iPhone / iPad (Safari)</strong><p>แตะปุ่มแชร์ แล้วเลือก “เพิ่มไปที่หน้าจอโฮม” → “เพิ่ม”</p></div>
          </div>
          <div class="install-step">
            <span class="install-step-num">2</span>
            <div><strong>Android (Chrome / Samsung Internet)</strong><p>เปิดเมนูเบราว์เซอร์ แล้วเลือก “ติดตั้งแอป” หรือ “เพิ่มไปที่หน้าจอโฮม”</p></div>
          </div>
          <div class="install-step">
            <span class="install-step-num">3</span>
            <div><strong>คอมพิวเตอร์ (Chrome / Edge)</strong><p>กดไอคอนติดตั้งในแถบที่อยู่ หรือเมนูเบราว์เซอร์ → “ติดตั้ง Safeway”</p></div>
          </div>
        </div>
        <p class="install-dialog-note">เมื่อติดตั้งแล้ว จะเปิดจากไอคอน Safeway ได้เหมือนแอปทั่วไป และใช้งานได้ทั้งบนโทรศัพท์และคอมพิวเตอร์</p>
        <button class="btn btn-navy btn-block" type="button" data-install-close>เข้าใจแล้ว</button>
      </div>`;
    document.body.appendChild(dialog);
    dialog.querySelectorAll('[data-install-close]').forEach((button) => {
      button.addEventListener('click', () => {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      });
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) {
        if (typeof dialog.close === 'function') dialog.close();
        else dialog.removeAttribute('open');
      }
    });
    return dialog;
  }

  function openInstallHelp() {
    if (standalone || docRoot.classList.contains('is-installed')) return;
    const dialog = ensureInstallDialog();
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  async function triggerInstall() {
    if (standalone || docRoot.classList.contains('is-installed')) return;
    if (!deferredPrompt) {
      openInstallHelp();
      return;
    }
    const promptEvent = deferredPrompt;
    deferredPrompt = null;
    hideInstallBanner();
    try {
      promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      if (choice && choice.outcome === 'accepted') markInstalled();
    } catch (error) {
      // If the browser cannot show its native prompt, fall back to the manual steps.
      openInstallHelp();
    }
  }

  document.querySelectorAll('[data-install-app]').forEach((button) => {
    button.addEventListener('click', triggerInstall);
  });

  if (banner) {
    const dismissButton = banner.querySelector('[data-install-dismiss]');
    if (dismissButton) {
      dismissButton.addEventListener('click', () => {
        installDismissed = true;
        hideInstallBanner();
        try {
          window.localStorage.setItem(DISMISS_KEY, '1');
        } catch (error) {
          // Private browsing may block storage; the banner still closes for this page.
        }
      });
    }
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event;
    showInstallBanner('prompt');
  });

  window.addEventListener('appinstalled', markInstalled);

  if (isIos) showInstallBanner('ios');

  // Light / dark theme switch: manual choice is saved; otherwise follow the device.
  const THEME_KEY = 'safeway-theme';
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const themeButtons = Array.from(document.querySelectorAll('[data-theme-set]'));
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function getSavedTheme() {
    try {
      const value = window.localStorage.getItem(THEME_KEY);
      return value === 'light' || value === 'dark' ? value : '';
    } catch (error) {
      return '';
    }
  }

  function applyTheme(theme, persist = false) {
    const next = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    if (themeMeta) themeMeta.setAttribute('content', next === 'dark' ? '#07111f' : '#142b4b');
    themeButtons.forEach((button) => {
      const active = button.dataset.themeSet === next;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
    });
    if (persist) {
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch (error) {
        // Storage can be unavailable in private browsing; the choice still applies to this page.
      }
    }
  }

  let activeTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  applyTheme(activeTheme);

  themeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      activeTheme = button.dataset.themeSet === 'dark' ? 'dark' : 'light';
      applyTheme(activeTheme, true);
    });
  });

  const onSystemThemeChange = (event) => {
    if (getSavedTheme()) return;
    activeTheme = event.matches ? 'dark' : 'light';
    applyTheme(activeTheme);
  };
  if (typeof darkQuery.addEventListener === 'function') {
    darkQuery.addEventListener('change', onSystemThemeChange);
  } else if (typeof darkQuery.addListener === 'function') {
    darkQuery.addListener(onSystemThemeChange);
  }

  window.addEventListener('storage', (event) => {
    if (event.key !== THEME_KEY) return;
    if (event.newValue === 'light' || event.newValue === 'dark') {
      activeTheme = event.newValue;
      applyTheme(activeTheme);
    }
  });

  window.addEventListener('pageshow', () => {
    const saved = getSavedTheme();
    activeTheme = saved || (darkQuery.matches ? 'dark' : 'light');
    applyTheme(activeTheme);
  });
})();
