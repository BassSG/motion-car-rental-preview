/* Safeway Car Rentals v8 · LINE OA / LIFF / REST bridge with a safe local-preview fallback.
 *
 * Safety rules (v7 local preview must keep working with zero external requests):
 * - On a plain non-HTTPS origin (e.g. http://127.0.0.1 or http://localhost) nothing is requested
 *   from the Worker unless the page was opened with ?api= / ?lt= / ?ak= or localStorage already
 *   holds 'safeway-line-api' (set by the user's own "connect" action).
 * - On HTTPS (the published GitHub Pages site) or when explicitly enabled, the Worker API base
 *   defaults to https://safeway-line-api.bass1135.workers.dev and can be overridden with ?api=
 *   or localStorage['safeway-line-api'] (for staging and the local mock-API tests).
 * - No API key, token or secret is ever hardcoded here. Admin keys are supplied by the user and
 *   kept only in sessionStorage / localStorage under 'safeway-admin-key'.
 */
(() => {
  'use strict';

  const DEFAULT_API = 'https://safeway-line-api.bass1135.workers.dev';
  const LIFF_SDK_URL = 'https://static.line-scdn.net/liff/edge/2/sdk.js';
  const VERSION = '8.1.0';
  const DEFAULT_TIMEOUT_MS = 12000;
  const publicOnly = document.currentScript?.hasAttribute('data-public-only');
  const fixedApi = document.currentScript?.hasAttribute('data-fixed-api');

  const KEYS = Object.freeze({
    apiBase: 'safeway-line-api',
    adminKey: 'safeway-admin-key',
    adminProfile: 'safeway-admin-profile',
    session: 'safeway-line-session',
    bookingLinks: 'safeway-line-booking-links-v1',
    loginReturn: 'safeway-line-return-to',
  });

  const storage = {
    get(store, key) {
      try { return store.getItem(key); } catch (error) { return null; }
    },
    set(store, key, value) {
      try { store.setItem(key, value); return true; } catch (error) { return false; }
    },
    remove(store, key) {
      try { store.removeItem(key); return true; } catch (error) { return false; }
    },
  };

  function cleanText(value) {
    if (value === null || value === undefined) return '';
    return String(value).trim();
  }

  function normalizeBase(value) {
    const raw = cleanText(value);
    if (!raw || !/^https?:\/\/[^\s]+$/i.test(raw)) return '';
    return raw.replace(/\/+$/, '');
  }

  function dispatch(name, detail) {
    try {
      document.dispatchEvent(new CustomEvent(name, { detail }));
    } catch (error) { /* CustomEvent unavailable in very old browsers: ignore */ }
  }

  function parseQuery() {
    try { return new URLSearchParams(location.search || ''); } catch (error) { return new URLSearchParams(''); }
  }

  const initialQuery = parseQuery();
  const queryApiBase = fixedApi ? '' : normalizeBase(initialQuery.get('api'));
  const storedApiBase = fixedApi ? '' : normalizeBase(storage.get(window.localStorage, KEYS.apiBase));
  const initialLinkToken = publicOnly ? '' : cleanText(initialQuery.get('lt'));
  const initialAdminToken = (publicOnly || fixedApi) ? '' : cleanText(initialQuery.get('ak'));

  let apiBase = queryApiBase || storedApiBase || DEFAULT_API;
  // Only explicit user intent or a real HTTPS deployment may talk to the remote Worker on load.
  let enabled = location.protocol === 'https:'
    || Boolean(queryApiBase)
    || Boolean(storedApiBase)
    || Boolean(initialLinkToken)
    || Boolean(initialAdminToken);
  let online = false;
  let configCache = null;
  let readyResolve;
  const ready = new Promise((resolve) => { readyResolve = resolve; });

  /* ------------------------------------------------------------------------ */
  /* Admin key (never hardcoded, never rendered back into the page)            */
  /* ------------------------------------------------------------------------ */

  function getAdminKey() {
    return cleanText(storage.get(window.sessionStorage, KEYS.adminKey))
      || cleanText(storage.get(window.localStorage, KEYS.adminKey));
  }

  function hasAdminKey() {
    return Boolean(getAdminKey());
  }

  function setAdminKey(key, remember = false) {
    const value = cleanText(key);
    if (!value) return false;
    storage.remove(window.sessionStorage, KEYS.adminKey);
    storage.remove(window.localStorage, KEYS.adminKey);
    if (remember) storage.set(window.localStorage, KEYS.adminKey, value);
    else storage.set(window.sessionStorage, KEYS.adminKey, value);
    return true;
  }

  function clearAdminKey() {
    storage.remove(window.sessionStorage, KEYS.adminKey);
    storage.remove(window.localStorage, KEYS.adminKey);
    storage.remove(window.sessionStorage, KEYS.adminProfile);
    storage.remove(window.localStorage, KEYS.adminProfile);
  }

  function getAdminProfile() {
    const raw = storage.get(window.sessionStorage, KEYS.adminProfile)
      || storage.get(window.localStorage, KEYS.adminProfile);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (error) { return null; }
  }

  function saveAdminProfile(profile, remember = true) {
    if (!profile || typeof profile !== 'object') return null;
    const role = cleanText(profile.role) === 'super_admin' ? 'super_admin' : 'admin';
    const cleanProfile = {
      lineUserId: cleanText(profile.lineUserId),
      lineUserIdMasked: cleanText(profile.lineUserIdMasked),
      displayName: cleanText(profile.displayName) || 'ผู้ดูแลร้าน',
      pictureUrl: cleanText(profile.pictureUrl),
      role,
      isSuperAdmin: Boolean(profile.isSuperAdmin || role === 'super_admin'),
    };
    const serialized = JSON.stringify(cleanProfile);
    storage.set(window.sessionStorage, KEYS.adminProfile, serialized);
    if (remember) storage.set(window.localStorage, KEYS.adminProfile, serialized);
    return cleanProfile;
  }

  // A signed admin token (?ak=...) is moved into sessionStorage and stripped from the address bar
  // so it is not left in shared links, screenshots or browser history.
  if (initialAdminToken) {
    setAdminKey(initialAdminToken, false);
    try {
      const url = new URL(location.href);
      url.searchParams.delete('ak');
      history.replaceState(history.state, '', url.pathname + (url.search ? url.search : '') + url.hash);
    } catch (error) { /* ignore */ }
  }

  /* ------------------------------------------------------------------------ */
  /* LINE session (link token / LIFF)                                          */
  /* ------------------------------------------------------------------------ */

  function normalizeSession(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const token = cleanText(raw.sessionToken || raw.session_token);
    const customer = raw.customer && typeof raw.customer === 'object' ? raw.customer : {};
    const lineUserId = cleanText(customer.lineUserId || customer.line_user_id || raw.lineUserId);
    if (!token || !lineUserId) return null;
    return {
      ok: true,
      customer: {
        lineUserId,
        displayName: cleanText(customer.displayName || customer.display_name) || 'ลูกค้า LINE',
        pictureUrl: cleanText(customer.pictureUrl || customer.picture_url),
        phone: cleanText(customer.phone),
        email: cleanText(customer.email),
      },
      sessionToken: token,
      linkedAt: cleanText(raw.linkedAt) || new Date().toISOString(),
    };
  }

  function getSession() {
    const raw = storage.get(window.sessionStorage, KEYS.session);
    if (!raw) return null;
    try { return normalizeSession(JSON.parse(raw)); } catch (error) { return null; }
  }

  let lastNotifiedUid = '';
  function saveSession(raw, source = '') {
    const session = normalizeSession(raw);
    if (!session) return null;
    storage.set(window.sessionStorage, KEYS.session, JSON.stringify(session));
    if (lastNotifiedUid !== session.customer.lineUserId || source === 'refresh') {
      lastNotifiedUid = session.customer.lineUserId;
      dispatch('safeway:line-connected', { ...session, source });
    }
    return session;
  }

  function clearSession() {
    storage.remove(window.sessionStorage, KEYS.session);
    lastNotifiedUid = '';
    liffSessionVerified = false;
  }

  /* ------------------------------------------------------------------------ */
  /* Envelope-returning request helper (never throws)                          */
  /* ------------------------------------------------------------------------ */

  function failure(code, error, extra = {}) {
    return { ok: false, status: 0, code, error, data: null, offline: true, ...extra };
  }

  function httpMessage(status) {
    if (status === 401) return 'ต้องยืนยันสิทธิ์ผู้ดูแลร้านก่อนใช้งานส่วนนี้';
    if (status === 403) return 'ลิงก์นี้ไม่ถูกต้องหรือหมดอายุ กรุณาขอใหม่จากร้าน';
    if (status === 404) return 'ไม่พบข้อมูลที่ระบุในระบบ';
    if (status === 409) return 'ข้อมูลถูกใช้หรือเปลี่ยนสถานะไปแล้ว กรุณาตรวจสอบอีกครั้ง';
    if (status === 413) return 'ข้อมูลมีขนาดใหญ่เกินกำหนด';
    if (status >= 500) return 'เซิร์ฟเวอร์ขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง';
    return 'ดำเนินการไม่สำเร็จ (' + status + ')';
  }

  async function request(path, options = {}) {
    if (!enabled) {
      return failure('API_DISABLED', 'โหมดพรีวิวในเครื่อง: ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์ LINE');
    }
    const method = cleanText(options.method || 'GET').toUpperCase();
    const headers = { Accept: 'application/json', ...(options.headers || {}) };
    let body;
    if (options.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.json);
    } else if (options.body !== undefined) {
      body = options.body;
    }
    if (options.admin) {
      const key = cleanText(options.adminKey) || getAdminKey();
      if (key) headers['X-Admin-Key'] = key;
    }
    const controller = typeof window.AbortController === 'function' ? new window.AbortController() : null;
    const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : DEFAULT_TIMEOUT_MS;
    const timer = controller ? window.setTimeout(() => { try { controller.abort(); } catch (error) {} }, timeoutMs) : 0;
    try {
      const response = await window.fetch(apiBase + path, {
        method,
        headers,
        body,
        cache: 'no-store',
        signal: controller ? controller.signal : undefined,
      });
      let data = null;
      try {
        const text = await response.text();
        data = text ? JSON.parse(text) : null;
      } catch (error) { data = null; }
      if (!response.ok || !data || data.ok === false) {
        const payload = data && typeof data === 'object' ? data : {};
        const code = cleanText(payload.code) || ('HTTP_' + response.status);
        const error = cleanText(payload.error) || httpMessage(response.status);
        const result = { ...payload, ok: false, status: response.status, code, error, data: null, offline: false };
        if (response.status === 401) dispatch('safeway:admin-unauthorized', { code, error });
        online = response.status < 500;
        return result;
      }
      online = true;
      return { ...data, ok: true, status: response.status, data, offline: false };
    } catch (error) {
      const aborted = Boolean(error && error.name === 'AbortError');
      online = false;
      return failure(
        aborted ? 'TIMEOUT' : 'NETWORK_ERROR',
        aborted ? 'เซิร์ฟเวอร์ตอบกลับช้าเกินไป กรุณาลองใหม่อีกครั้ง' : 'เชื่อมต่อเซิร์ฟเวอร์ LINE ไม่ได้ในขณะนี้',
      );
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  /* ------------------------------------------------------------------------ */
  /* API methods — one per Worker endpoint in LINE-SYSTEM-SPEC section 4       */
  /* ------------------------------------------------------------------------ */

  const api = {
    health: () => request('/api/health'),
    config: () => request('/api/public/config'),
    availability: (params = {}) => {
      const query = new URLSearchParams();
      if (params.startDate) query.set('startDate', cleanText(params.startDate));
      if (params.endDate) query.set('endDate', cleanText(params.endDate));
      if (params.pickupTime) query.set('pickupTime', cleanText(params.pickupTime));
      if (params.returnTime) query.set('returnTime', cleanText(params.returnTime));
      return request('/api/public/availability' + (query.toString() ? '?' + query.toString() : ''));
    },
    resolveSession: (body) => request('/api/line/resolve-session', { method: 'POST', json: body || {} }),
    createBooking: (body) => request('/api/bookings', { method: 'POST', json: body || {} }),
    status: (ref, token) => request('/api/bookings/' + encodeURIComponent(cleanText(ref)) + '/status?t=' + encodeURIComponent(cleanText(token))),
    submitSlip: (ref, token, body) => request('/api/bookings/' + encodeURIComponent(cleanText(ref)) + '/slip?t=' + encodeURIComponent(cleanText(token)), { method: 'POST', json: body || {} }),
    submitIdentityDocument: (ref, token, body) => request('/api/bookings/' + encodeURIComponent(cleanText(ref)) + '/identity-documents?t=' + encodeURIComponent(cleanText(token)), { method: 'POST', json: body || {} }),
    signContract: (ref, token, body) => request('/api/bookings/' + encodeURIComponent(cleanText(ref)) + '/sign-contract?t=' + encodeURIComponent(cleanText(token)), { method: 'POST', json: body || {} }),
    documentJson: (docNo, token) => request('/api/documents/' + encodeURIComponent(cleanText(docNo)) + '?t=' + encodeURIComponent(cleanText(token)) + '&format=json'),
    admin: {
      lineLogin: (liffIdToken) => request('/api/admin/line-login', { method: 'POST', json: { liffIdToken: cleanText(liffIdToken) } }),
      bootstrap: () => request('/api/admin/bootstrap', { admin: true }),
      roles: () => request('/api/admin/roles', { admin: true }),
      appointRole: (body) => request('/api/admin/roles/appoint', { method: 'POST', json: body || {}, admin: true }),
      revokeRole: (body) => request('/api/admin/roles/revoke', { method: 'POST', json: body || {}, admin: true }),
      transferSuperAdmin: (body) => request('/api/admin/roles/transfer-super', { method: 'POST', json: body || {}, admin: true }),
      flexCatalog: () => request('/api/admin/flex-catalog', { admin: true }),
      bookingAction: (id, body) => request('/api/admin/bookings/' + encodeURIComponent(cleanText(id)) + '/action', { method: 'POST', json: body || {}, admin: true }),
      uploadHandoverPhotos: (id, body) => request('/api/admin/bookings/' + encodeURIComponent(cleanText(id)) + '/handover-photos', { method: 'POST', json: body || {}, admin: true }),
      deleteHandoverPhoto: (id, photoId) => request('/api/admin/bookings/' + encodeURIComponent(cleanText(id)) + '/handover-photos/' + encodeURIComponent(cleanText(photoId)), { method: 'DELETE', admin: true }),
      syncAdminRichMenu: (richMenuId) => request('/api/admin/line/sync-admin-richmenu', { method: 'POST', json: richMenuId ? { richMenuId: cleanText(richMenuId) } : {}, admin: true }),
      createManualBooking: (body) => request('/api/admin/bookings', { method: 'POST', json: body || {}, admin: true }),
      updateSettings: (body) => request('/api/admin/settings', { method: 'PUT', json: body || {}, admin: true }),
      testFlex: (templateId) => request('/api/admin/line/test-flex', { method: 'POST', json: { templateId: cleanText(templateId) }, admin: true }),
      runReminders: () => request('/api/admin/line/run-reminders', { method: 'POST', json: {}, admin: true }),
      createVehicle: (body) => request('/api/admin/vehicles', { method: 'POST', json: body || {}, admin: true }),
      upsertVehicle: (id, body) => (cleanText(id)
        ? request('/api/admin/vehicles/' + encodeURIComponent(cleanText(id)), { method: 'PUT', json: body || {}, admin: true })
        : api.admin.createVehicle(body)),
    },
  };

  // Flat aliases so pages can call either SafewayLine.bootstrap() or SafewayLine.api.admin.bootstrap().
  const flat = {
    health: api.health,
    config: api.config,
    availability: api.availability,
    createBooking: api.createBooking,
    status: api.status,
    submitSlip: api.submitSlip,
    submitIdentityDocument: api.submitIdentityDocument,
    signContract: api.signContract,
    documentJson: api.documentJson,
    adminLineLogin: api.admin.lineLogin,
    bootstrap: api.admin.bootstrap,
    getAdminRoles: api.admin.roles,
    appointAdminRole: api.admin.appointRole,
    revokeAdminRole: api.admin.revokeRole,
    transferSuperAdmin: api.admin.transferSuperAdmin,
    flexCatalog: api.admin.flexCatalog,
    bookingAction: api.admin.bookingAction,
    uploadHandoverPhotos: api.admin.uploadHandoverPhotos,
    deleteHandoverPhoto: api.admin.deleteHandoverPhoto,
    syncAdminRichMenu: api.admin.syncAdminRichMenu,
    createManualBooking: api.admin.createManualBooking,
    updateSettings: api.admin.updateSettings,
    testFlex: api.admin.testFlex,
    runReminders: api.admin.runReminders,
    createVehicle: api.admin.createVehicle,
    upsertVehicle: api.admin.upsertVehicle,
  };

  let verifiedAdminAccess = { isAdmin: false, role: null, isSuperAdmin: false };

  function setVerifiedAdminAccess(next) {
    const isAdmin = Boolean(next && next.isAdmin);
    const role = isAdmin ? (cleanText(next.role) === 'super_admin' ? 'super_admin' : 'admin') : null;
    verifiedAdminAccess = { isAdmin, role, isSuperAdmin: role === 'super_admin' };
    syncStorefrontAdminSwitch();
    syncStorefrontAuthControls();
    dispatch('safeway:admin-access-changed', { ...verifiedAdminAccess });
  }

  function escHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeAvatarUrl(value) {
    const raw = cleanText(value);
    return /^https:\/\/[^\s"'<>]+$/i.test(raw) ? raw : '';
  }

  const LINE_ICON_SVG = '<svg class="safeway-line-icon" viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>';

  let lineMenuListenersBound = false;
  function closeStorefrontLineMenus() {
    document.querySelectorAll('[data-safeway-line-menu]').forEach((menu) => {
      menu.hidden = true;
    });
    document.querySelectorAll('[data-safeway-line-account]').forEach((trigger) => {
      trigger.setAttribute('aria-expanded', 'false');
    });
  }

  function bindLineMenuDismiss() {
    if (lineMenuListenersBound) return;
    lineMenuListenersBound = true;
    document.addEventListener('click', (event) => {
      const target = event.target;
      if (target && typeof target.closest === 'function' && target.closest('[data-safeway-line-auth]')) return;
      closeStorefrontLineMenus();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') closeStorefrontLineMenus();
    });
  }

  function activeStorefrontProfile() {
    const sess = getSession();
    const adminProf = verifiedAdminAccess.isAdmin ? getAdminProfile() : null;
    if (adminProf) {
      return {
        displayName: adminProf.displayName || (sess && sess.customer && sess.customer.displayName) || 'ผู้ดูแลร้าน',
        pictureUrl: safeAvatarUrl(adminProf.pictureUrl || (sess && sess.customer && sess.customer.pictureUrl)),
        isAdmin: true,
        isSuperAdmin: Boolean(verifiedAdminAccess.isSuperAdmin || adminProf.isSuperAdmin),
      };
    }
    if (sess && sess.customer) {
      return {
        displayName: sess.customer.displayName || 'ลูกค้า LINE',
        pictureUrl: safeAvatarUrl(sess.customer.pictureUrl),
        isAdmin: false,
        isSuperAdmin: false,
      };
    }
    return null;
  }

  function syncStorefrontAuthControls() {
    if (!document.body || document.body.dataset.page === 'admin') return;
    const nav = document.querySelector('.show-header .show-nav');
    if (!nav) return;
    if (!enabled) {
      nav.querySelectorAll('[data-safeway-line-auth]').forEach((node) => node.remove());
      return;
    }

    bindLineMenuDismiss();
    let wrap = nav.querySelector('[data-safeway-line-auth]');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'safeway-line-auth';
      wrap.setAttribute('data-safeway-line-auth', '1');
      nav.appendChild(wrap);
    } else if (nav.lastElementChild !== wrap) {
      nav.appendChild(wrap);
    }

    const profile = activeStorefrontProfile();
    if (!profile) {
      wrap.setAttribute('data-state', 'guest');
      wrap.innerHTML = `<button type="button" class="safeway-line-login-btn" data-safeway-line-login="1" title="เข้าสู่ระบบด้วย LINE" aria-label="เข้าสู่ระบบด้วย LINE">${LINE_ICON_SVG}<span>LINE</span></button>`;
      const loginBtn = wrap.querySelector('[data-safeway-line-login]');
      if (loginBtn) {
        loginBtn.addEventListener('click', async () => {
          if (loginBtn.disabled) return;
          loginBtn.disabled = true;
          loginBtn.classList.add('is-loading');
          try {
            const res = await loginCustomerWithLine({ interactive: true });
            if (res && res.redirecting) return;
          } finally {
            loginBtn.disabled = false;
            loginBtn.classList.remove('is-loading');
            syncStorefrontAuthControls();
          }
        });
      }
      return;
    }

    wrap.setAttribute('data-state', profile.isAdmin ? 'admin' : 'member');
    const roleLabel = profile.isSuperAdmin
      ? 'Admin ผู้สูงสุด ★'
      : (profile.isAdmin ? 'ผู้ดูแลร้าน (Admin)' : 'เชื่อมต่อ LINE แล้ว');
    const avatarHtml = profile.pictureUrl
      ? `<img class="safeway-line-avatar" src="${escHtml(profile.pictureUrl)}" alt="" width="22" height="22" referrerpolicy="no-referrer">`
      : `<span class="safeway-line-avatar safeway-line-avatar--icon" aria-hidden="true">${LINE_ICON_SVG}</span>`;
    const adminMenuItem = profile.isAdmin
      ? '<button type="button" class="safeway-line-menu-item safeway-line-menu-item--admin" data-safeway-line-goto-admin="1" role="menuitem">เข้าหน้าหลังบ้าน (Admin)</button>'
      : '';
    wrap.innerHTML = `
      <button type="button" class="safeway-line-account-btn${profile.isAdmin ? ' is-admin' : ''}" data-safeway-line-account="1" aria-haspopup="menu" aria-expanded="false" title="${escHtml(profile.displayName)} · ${escHtml(roleLabel)}">
        ${avatarHtml}
        <span class="safeway-line-account-name">${escHtml(profile.displayName)}</span>
      </button>
      <div class="safeway-line-menu" data-safeway-line-menu="1" role="menu" hidden>
        <div class="safeway-line-menu-head">
          <strong>${escHtml(profile.displayName)}</strong>
          <span>${escHtml(roleLabel)}</span>
        </div>
        ${adminMenuItem}
        <button type="button" class="safeway-line-menu-item safeway-line-menu-item--logout" data-safeway-line-logout="1" role="menuitem">ออกจากระบบ LINE</button>
      </div>`;

    const trigger = wrap.querySelector('[data-safeway-line-account]');
    const menu = wrap.querySelector('[data-safeway-line-menu]');
    const gotoAdminBtn = wrap.querySelector('[data-safeway-line-goto-admin]');
    const logoutBtn = wrap.querySelector('[data-safeway-line-logout]');
    if (trigger && menu) {
      trigger.addEventListener('click', (event) => {
        event.stopPropagation();
        const willOpen = menu.hidden;
        closeStorefrontLineMenus();
        menu.hidden = !willOpen;
        trigger.setAttribute('aria-expanded', String(willOpen));
      });
    }
    if (gotoAdminBtn) {
      gotoAdminBtn.addEventListener('click', () => {
        closeStorefrontLineMenus();
        window.location.assign('admin.html');
      });
    }
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        closeStorefrontLineMenus();
        logoutLine();
      });
    }
  }

  function removeStorefrontAdminSwitch() {
    document.querySelectorAll('[data-safeway-admin-switch]').forEach((node) => node.remove());
  }

  function syncStorefrontAdminSwitch() {
    if (!document.body || document.body.dataset.page === 'admin') return;
    if (!verifiedAdminAccess.isAdmin) {
      removeStorefrontAdminSwitch();
      return;
    }
    const nav = document.querySelector('.show-header .show-nav');
    if (!nav) return;
    let btn = nav.querySelector('[data-safeway-admin-switch]');
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'safeway-admin-switch';
      btn.setAttribute('data-safeway-admin-switch', '1');
      btn.setAttribute('role', 'switch');
      btn.setAttribute('aria-checked', 'false');
      btn.innerHTML = '<span class="safeway-admin-switch-track" aria-hidden="true"><span class="safeway-admin-switch-thumb"></span></span><span class="safeway-admin-switch-label">Admin</span>';
      btn.addEventListener('click', async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        btn.classList.add('is-switching');
        btn.setAttribute('aria-checked', 'true');
        try {
          if (!hasAdminKey()) {
            const res = await loginAdminWithLine({ interactive: true });
            if (res && res.redirecting) return;
            if (!res || !res.ok) {
              btn.disabled = false;
              btn.classList.remove('is-switching');
              btn.setAttribute('aria-checked', 'false');
              if (res && res.code === 'ADMIN_FORBIDDEN') setVerifiedAdminAccess({ isAdmin: false });
              return;
            }
          }
          window.location.assign('admin.html');
        } catch (error) {
          btn.disabled = false;
          btn.classList.remove('is-switching');
          btn.setAttribute('aria-checked', 'false');
        }
      });
      const authWrap = nav.querySelector('[data-safeway-line-auth]');
      if (authWrap) nav.insertBefore(btn, authWrap);
      else nav.appendChild(btn);
    }
    const isSuper = Boolean(verifiedAdminAccess.isSuperAdmin);
    btn.classList.toggle('is-super', isSuper);
    const label = btn.querySelector('.safeway-admin-switch-label');
    if (label) label.textContent = isSuper ? 'Admin ★' : 'Admin';
    const title = isSuper
      ? 'Admin ผู้สูงสุด · กดสลับไปหน้าหลังบ้าน'
      : 'ผู้ดูแลร้าน (Admin) · กดสลับไปหน้าหลังบ้าน';
    btn.title = title;
    btn.setAttribute('aria-label', title);
  }

  async function resolveSession(body = {}) {
    const payload = {};
    if (body.linkToken) payload.linkToken = cleanText(body.linkToken);
    if (body.liffIdToken) payload.liffIdToken = cleanText(body.liffIdToken);
    const res = await api.resolveSession(payload);
    if (res.ok) {
      if (payload.liffIdToken && !payload.linkToken) {
        if (res.adminAccess && res.adminAccess.isAdmin) {
          setVerifiedAdminAccess(res.adminAccess);
        } else {
          setVerifiedAdminAccess({ isAdmin: false });
        }
      }
      return { ...res, session: saveSession(res, payload.liffIdToken ? 'liff' : 'link') };
    }
    return res;
  }

  /* ------------------------------------------------------------------------ */
  /* Config + LIFF SDK v2 (only loaded when a real liffId is configured)       */
  /* ------------------------------------------------------------------------ */

  async function loadConfig(force = false) {
    if (!enabled) return null;
    if (configCache && !force) return configCache;
    const res = await api.config();
    if (res.ok) {
      configCache = res;
      dispatch('safeway:api-status', { online: true, apiBase, config: res });
      return res;
    }
    dispatch('safeway:api-status', { online: false, apiBase, error: res.error, code: res.code });
    return res;
  }

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-safeway-liff]');
      if (existing) {
        if (existing.dataset.loaded === 'true') { resolve(); return; }
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('liff-load-failed')), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.dataset.safewayLiff = '1';
      script.addEventListener('load', () => { script.dataset.loaded = 'true'; resolve(); }, { once: true });
      script.addEventListener('error', () => reject(new Error('liff-load-failed')), { once: true });
      document.head.appendChild(script);
    });
  }

  let liffInitializedFor = '';
  let liffSessionVerified = false;
  let liffAuthError = '';

  async function verifyCurrentLiffSession() {
    const liff = window.liff;
    if (!liff || typeof liff.isLoggedIn !== 'function' || !liff.isLoggedIn()) {
      liffSessionVerified = false;
      return { ok: false, loggedIn: false };
    }
    const inClient = typeof liff.isInClient === 'function' && liff.isInClient();
    let idToken = '';
    if (typeof liff.getIDToken === 'function') {
      try { idToken = cleanText(await liff.getIDToken()); } catch (error) { idToken = ''; }
    }
    let locallyExpired = false;
    if (idToken && typeof liff.getDecodedIDToken === 'function') {
      try {
        const decoded = liff.getDecodedIDToken();
        if (decoded && Number(decoded.exp) > 0 && Number(decoded.exp) * 1000 <= Date.now() + 15000) {
          locallyExpired = true;
        }
      } catch (error) { /* fall back to Worker verification */ }
    }
    if (!idToken || locallyExpired) {
      clearSession();
      liffAuthError = 'EXPIRED';
      if (!inClient && typeof liff.logout === 'function') {
        try { liff.logout(); } catch (error) { /* ignore */ }
      }
      dispatch('safeway:line-error', { code: 'LIFF_TOKEN_EXPIRED', error: 'เซสชัน LINE หมดอายุ กรุณาเข้าสู่ระบบ LINE ใหม่' });
      return { ok: false, code: 'LIFF_TOKEN_EXPIRED', error: 'เซสชัน LINE หมดอายุ กรุณาเข้าสู่ระบบ LINE ใหม่' };
    }
    const res = await resolveSession({ liffIdToken: idToken });
    liffSessionVerified = Boolean(res.ok && res.session);
    if (liffSessionVerified) {
      liffAuthError = '';
      if (res.adminAccess && res.adminAccess.isAdmin) {
        const loginRes = await api.admin.lineLogin(idToken);
        if (loginRes && loginRes.ok && loginRes.adminToken) {
          setAdminKey(loginRes.adminToken, true);
          const admin = saveAdminProfile(loginRes.admin, true);
          setVerifiedAdminAccess({ isAdmin: true, role: admin && admin.role, isSuperAdmin: admin && admin.isSuperAdmin });
        }
      }
      syncStorefrontAuthControls();
      return { ok: true, session: res.session };
    }
    if (res.status === 401 || res.code === 'INVALID_LIFF_TOKEN') {
      clearSession();
      liffAuthError = 'EXPIRED';
      if (!inClient && typeof liff.logout === 'function') {
        try { liff.logout(); } catch (error) { /* ignore */ }
      }
    } else {
      liffAuthError = 'VERIFY_FAILED';
    }
    dispatch('safeway:line-error', { code: res.code || 'LIFF_VERIFY_FAILED', error: res.error || 'ยืนยันบัญชี LINE ไม่สำเร็จ' });
    return { ok: false, error: res.error, code: res.code };
  }

  async function initLiff(config) {
    const liffId = cleanText(config && config.liffId);
    if (!liffId || !/^\d{8,}-[0-9A-Za-z_-]+$/.test(liffId)) return { ok: false, skipped: true };
    if (liffInitializedFor === liffId) return { ok: true, skipped: true };
    try {
      if (!window.liff) await loadScriptOnce(LIFF_SDK_URL);
      const liff = window.liff;
      if (!liff || typeof liff.init !== 'function') return { ok: false, skipped: true };
      await liff.init({ liffId });
      liffInitializedFor = liffId;
      if (typeof liff.isLoggedIn === 'function' && liff.isLoggedIn()) {
        return await verifyCurrentLiffSession();
      }
      return { ok: true };
    } catch (error) {
      liffAuthError = 'INIT_FAILED';
      dispatch('safeway:line-error', { code: 'LIFF_INIT_FAILED', error: 'เชื่อมต่อ LINE LIFF ไม่สำเร็จ' });
      return { ok: false, skipped: true };
    }
  }

  async function getLiffIdToken() {
    const liff = window.liff;
    if (!liff || typeof liff.isLoggedIn !== 'function' || !liff.isLoggedIn()) return '';
    let idToken = '';
    if (typeof liff.getIDToken === 'function') {
      try { idToken = cleanText(await liff.getIDToken()); } catch (error) { idToken = ''; }
    }
    if (!idToken) return '';
    if (typeof liff.getDecodedIDToken === 'function') {
      try {
        const decoded = liff.getDecodedIDToken();
        if (decoded && Number(decoded.exp) > 0 && Number(decoded.exp) * 1000 <= Date.now() + 15000) {
          return '';
        }
      } catch (error) { /* let Worker verify */ }
    }
    return idToken;
  }

  function cleanLiffRedirectUrl() {
    try {
      const url = new URL(location.href);
      ['code', 'state', 'liff.state', 'liffClientId', 'liffRedirectUri', 'ak'].forEach((k) => url.searchParams.delete(k));
      return url.toString();
    } catch (error) {
      return location.href;
    }
  }

  function safewayDirPrefix() {
    try {
      const path = location.pathname || '/';
      const idx = path.lastIndexOf('/');
      return idx >= 0 ? path.slice(0, idx + 1) : '/';
    } catch (error) {
      return '/';
    }
  }

  function saveLoginReturnUrl() {
    const target = cleanLiffRedirectUrl();
    storage.set(window.sessionStorage, KEYS.loginReturn, JSON.stringify({ url: target, at: Date.now() }));
  }

  function consumeLoginReturnUrl() {
    const raw = storage.get(window.sessionStorage, KEYS.loginReturn);
    if (!raw) return '';
    storage.remove(window.sessionStorage, KEYS.loginReturn);
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.url || Date.now() - Number(parsed.at || 0) > 5 * 60 * 1000) return '';
      const target = new URL(parsed.url, location.href);
      if (target.origin !== location.origin) return '';
      if (!target.pathname.startsWith(safewayDirPrefix())) return '';
      const current = new URL(cleanLiffRedirectUrl());
      if (target.pathname === current.pathname && target.search === current.search && target.hash === current.hash) {
        return '';
      }
      return target.toString();
    } catch (error) {
      return '';
    }
  }

  function startLiffLogin() {
    const liff = window.liff;
    if (!liff || typeof liff.login !== 'function') return false;
    saveLoginReturnUrl();
    try {
      liff.login();
      return true;
    } catch (error) {
      storage.remove(window.sessionStorage, KEYS.loginReturn);
      return false;
    }
  }

  async function loginCustomerWithLine(options = {}) {
    const interactive = options && options.interactive !== undefined ? Boolean(options.interactive) : true;
    if (!enabled) {
      return failure('API_DISABLED', 'ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์ LINE');
    }
    const config = await loadConfig();
    if (!config || !config.ok) {
      return failure('CONFIG_ERROR', (config && config.error) || 'โหลดการตั้งค่าเซิร์ฟเวอร์ไม่สำเร็จ');
    }
    if (!cleanText(config.liffId)) {
      return failure('LIFF_NOT_CONFIGURED', 'ระบบยังไม่ได้ตั้งค่า LINE LIFF ID');
    }
    await initLiff(config);
    const liff = window.liff;
    if (!liff || typeof liff.isLoggedIn !== 'function') {
      return failure('LIFF_UNAVAILABLE', 'ไม่สามารถโหลด LINE LIFF ได้ในเบราว์เซอร์นี้');
    }
    if (!liff.isLoggedIn()) {
      if (!interactive) return { ok: false, code: 'LIFF_NOT_LOGGED_IN', error: 'ยังไม่ได้เข้าสู่ระบบ LINE' };
      if (startLiffLogin()) return { ok: true, redirecting: true };
      return failure('LIFF_LOGIN_FAILED', 'เปิดหน้าเข้าสู่ระบบ LINE ไม่สำเร็จ');
    }
    const verified = await verifyCurrentLiffSession();
    if (verified && verified.ok) {
      syncStorefrontAuthControls();
      return verified;
    }
    const inClient = typeof liff.isInClient === 'function' && liff.isInClient();
    if (!inClient && typeof liff.logout === 'function') {
      try { liff.logout(); } catch (error) {}
    }
    if (interactive && startLiffLogin()) {
      return { ok: true, redirecting: true };
    }
    return verified || failure('LIFF_VERIFY_FAILED', 'ยืนยันบัญชี LINE ไม่สำเร็จ');
  }

  function logoutLine() {
    clearAdminKey();
    clearSession();
    storage.remove(window.sessionStorage, KEYS.loginReturn);
    try {
      const liff = window.liff;
      const inClient = liff && typeof liff.isInClient === 'function' && liff.isInClient();
      if (liff && typeof liff.isLoggedIn === 'function' && liff.isLoggedIn() && !inClient && typeof liff.logout === 'function') {
        liff.logout();
      }
    } catch (error) {}
    setVerifiedAdminAccess({ isAdmin: false });
    dispatch('safeway:line-logged-out', {});
  }

  async function loginAdminWithLine(options = {}) {
    const interactive = Boolean(options && options.interactive);
    if (!enabled) {
      return failure('API_DISABLED', 'ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์ LINE');
    }
    const config = await loadConfig();
    if (!config || !config.ok) {
      return failure('CONFIG_ERROR', (config && config.error) || 'โหลดการตั้งค่าเซิร์ฟเวอร์ไม่สำเร็จ');
    }
    if (!cleanText(config.liffId)) {
      return failure('LIFF_NOT_CONFIGURED', 'ระบบยังไม่ได้ตั้งค่า LINE LIFF ID — ใช้ Admin API Key แทนได้');
    }
    await initLiff(config);
    const liff = window.liff;
    if (!liff || typeof liff.isLoggedIn !== 'function') {
      return failure('LIFF_UNAVAILABLE', 'ไม่สามารถโหลด LINE LIFF ได้ในเบราว์เซอร์นี้');
    }
    if (!liff.isLoggedIn()) {
      if (!interactive) return { ok: false, code: 'LIFF_NOT_LOGGED_IN', error: 'ยังไม่ได้เข้าสู่ระบบ LINE' };
      if (startLiffLogin()) return { ok: true, redirecting: true };
      return failure('LIFF_LOGIN_FAILED', 'เปิดหน้าเข้าสู่ระบบ LINE ไม่สำเร็จ');
    }
    const idToken = await getLiffIdToken();
    if (!idToken) {
      const inClient = typeof liff.isInClient === 'function' && liff.isInClient();
      if (!inClient && typeof liff.logout === 'function') {
        try { liff.logout(); } catch (error) {}
      }
      if (interactive && startLiffLogin()) {
        return { ok: true, redirecting: true };
      }
      return { ok: false, code: 'LIFF_TOKEN_EXPIRED', error: 'เซสชัน LINE หมดอายุ กรุณาเข้าสู่ระบบ LINE ใหม่' };
    }
    const res = await api.admin.lineLogin(idToken);
    if (res && res.ok && res.adminToken) {
      setAdminKey(res.adminToken, true);
      const admin = saveAdminProfile(res.admin, true);
      setVerifiedAdminAccess({ isAdmin: true, role: admin && admin.role, isSuperAdmin: admin && admin.isSuperAdmin });
      dispatch('safeway:admin-logged-in', { admin, method: 'line' });
      return { ok: true, admin, adminToken: res.adminToken };
    }
    if (res && res.code === 'ADMIN_FORBIDDEN') {
      clearAdminKey();
      setVerifiedAdminAccess({ isAdmin: false });
    }
    return res || failure('ADMIN_LOGIN_FAILED', 'ยืนยันสิทธิ์ผู้ดูแลด้วย LINE ไม่สำเร็จ');
  }

  // Manual user action: connects the local preview to the Worker (or a new base URL).
  async function connect(options = {}) {
    const nextBase = fixedApi ? '' : normalizeBase(options.apiBase);
    if (nextBase) {
      apiBase = nextBase;
      storage.set(window.localStorage, KEYS.apiBase, nextBase);
    }
    enabled = true;
    configCache = null;
    const config = await loadConfig(true);
    if (config && config.ok) await initLiff(config);
    return config;
  }

  function disconnect() {
    enabled = false;
    online = false;
    configCache = null;
    dispatch('safeway:api-status', { online: false, apiBase, disconnected: true });
  }

  // Public helper for admin UIs: set/replace the API base and reconnect in one step.
  async function setApiBase(nextBase) {
    const normalized = normalizeBase(nextBase);
    if (!normalized) return failure('INVALID_API_BASE', 'รูปแบบ URL ของเซิร์ฟเวอร์ไม่ถูกต้อง (ต้องขึ้นต้นด้วย http:// หรือ https://)');
    return connect({ apiBase: normalized });
  }

  /* ------------------------------------------------------------------------ */
  /* Local link between a v7 local request ref and the Worker booking          */
  /* ------------------------------------------------------------------------ */

  function readBookingLinks() {
    const raw = storage.get(window.localStorage, KEYS.bookingLinks);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (error) { return {}; }
  }

  function linkBooking(localRef, info) {
    const key = cleanText(localRef);
    if (!key || !info || typeof info !== 'object') return null;
    const map = readBookingLinks();
    const record = {
      serverRef: cleanText(info.serverRef || info.ref),
      statusToken: cleanText(info.statusToken),
      statusUrl: cleanText(info.statusUrl),
      linkedAt: new Date().toISOString(),
    };
    map[key] = record;
    storage.set(window.localStorage, KEYS.bookingLinks, JSON.stringify(map));
    dispatch('safeway:booking-linked', { localRef: key, ...record });
    return record;
  }

  function getLinkedBooking(localRef) {
    const key = cleanText(localRef);
    if (!key) return null;
    const record = readBookingLinks()[key];
    return record && typeof record === 'object' ? record : null;
  }

  /* ------------------------------------------------------------------------ */
  /* Boot                                                                      */
  /* ------------------------------------------------------------------------ */

  async function boot() {
    if (publicOnly) return enabled ? loadConfig() : null;

    // Re-announce a session restored from sessionStorage once listeners have attached.
    const existing = getSession();
    if (existing) {
      window.setTimeout(() => {
        if (lastNotifiedUid !== existing.customer.lineUserId) {
          lastNotifiedUid = existing.customer.lineUserId;
          dispatch('safeway:line-connected', { ...existing, source: 'restore' });
        }
      }, 0);
    }
    if (!enabled) return null;

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => syncStorefrontAuthControls(), { once: true });
    } else {
      syncStorefrontAuthControls();
    }

    if (initialLinkToken) {
      const res = await resolveSession({ linkToken: initialLinkToken });
      if (!res.ok) dispatch('safeway:line-error', { code: res.code, error: res.error });
    }
    const config = await loadConfig();
    if (config && config.ok) {
      await initLiff(config);
      // On customer pages, if an admin session token already exists in this browser (e.g. remembered
      // on desktop or switched from admin.html via "ดูหน้าเว็บลูกค้า"), re-verify live against the Worker
      // so revoked admins lose the switch immediately and valid admins keep seamless navigation.
      if (document.body && document.body.dataset.page !== 'admin' && !verifiedAdminAccess.isAdmin && hasAdminKey()) {
        const roleCheck = await api.admin.roles();
        if (roleCheck && roleCheck.ok && roleCheck.currentAdmin) {
          saveAdminProfile(roleCheck.currentAdmin, true);
          setVerifiedAdminAccess({
            isAdmin: true,
            role: roleCheck.currentAdmin.role,
            isSuperAdmin: roleCheck.currentAdmin.isSuperAdmin,
          });
        } else if (roleCheck && (roleCheck.status === 401 || roleCheck.status === 403)) {
          clearAdminKey();
          setVerifiedAdminAccess({ isAdmin: false });
        }
      }
      syncStorefrontAuthControls();
      const liffLoggedIn = Boolean(window.liff && typeof window.liff.isLoggedIn === 'function' && window.liff.isLoggedIn());
      if (liffLoggedIn || hasAdminKey()) {
        const returnTo = consumeLoginReturnUrl();
        if (returnTo) {
          window.location.replace(returnTo);
          return config;
        }
      }
    }
    syncStorefrontAuthControls();
    return config;
  }

  window.SafewayLine = {
    version: VERSION,
    DEFAULT_API,
    KEYS,
    get apiBase() { return apiBase; },
    get enabled() { return enabled; },
    get online() { return online; },
    get liffSessionVerified() { return liffSessionVerified && Boolean(getSession()); },
    get liffAuthError() { return liffAuthError; },
    get adminAccess() { return { ...verifiedAdminAccess }; },
    hadAdminToken: Boolean(initialAdminToken),
    getConfig: () => configCache,
    ready,
    request,
    api,
    ...flat,
    resolveSession,
    loadConfig,
    initLiff,
    verifyLiffSession: verifyCurrentLiffSession,
    connect,
    disconnect,
    setApiBase,
    getAdminKey,
    hasAdminKey,
    setAdminKey,
    clearAdminKey,
    getAdminProfile,
    saveAdminProfile,
    getLiffIdToken,
    loginCustomerWithLine,
    loginAdminWithLine,
    logoutLine,
    getSession,
    clearSession,
    linkBooking,
    getLinkedBooking,
    fallback: () => (window.SafewayStore && typeof window.SafewayStore.load === 'function' ? window.SafewayStore.load() : null),
  };

  const started = boot().catch(() => null).then((result) => {
    readyResolve(result);
    return result;
  });
  window.SafewayLine.ready = started;
})();
