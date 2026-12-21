/* Require a verified LINE session and OA friendship before continuing from the booking page. */
(() => {
  const gate = document.querySelector('#line-login-gate');
  if (!gate) return;

  const bridge = window.SafewayLine;
  const login = document.querySelector('#btn-line-login');
  const addFriend = document.querySelector('#btn-line-add-oa');
  const note = document.querySelector('#line-gate-note');
  let checking = null;

  function setGateState(showGate, state) {
    gate.hidden = !showGate;
    if (document.body) document.body.dataset.lineGateState = state;
  }
  setGateState(false, 'checking');

  function getTestOaId() {
    const cfg = bridge?.getConfig?.();
    const raw = String(cfg?.lineBasicId || cfg?.lineId || '@603cjcmq').trim();
    return raw || '@603cjcmq';
  }

  function syncAddFriendLink(oaId) {
    if (!addFriend) return;
    addFriend.href = 'https://line.me/R/ti/p/' + encodeURIComponent(oaId);
    addFriend.textContent = '+ แอดเพื่อน LINE OA ' + oaId;
  }

  function cleanRedirectUri() {
    try {
      const url = new URL(window.location.href);
      for (const key of ['code', 'state', 'liffClientId', 'liffRedirectUri', 'liff.state']) {
        url.searchParams.delete(key);
      }
      return url.toString();
    } catch {
      return window.location.href;
    }
  }

  function showLoginAction(label, message, { disabled = false } = {}) {
    setGateState(true, 'action');
    login.hidden = false;
    login.disabled = disabled;
    login.textContent = label;
    addFriend.hidden = true;
    note.textContent = message;
  }

  async function canSendBooking() {
    return await check() === true;
  }
  window.SafewayBookingLine = { canSendBooking };

  async function refresh() {
    await bridge?.ready;
    const oaId = getTestOaId();
    syncAddFriendLink(oaId);
    const liff = window.liff;
    if (!bridge?.getConfig()?.liffId || !liff || typeof liff.isLoggedIn !== 'function') {
      showLoginAction('เข้าสู่ระบบด้วย LINE', 'เชื่อมต่อ LINE ไม่สำเร็จ กรุณาโหลดหน้าใหม่เพื่อลองอีกครั้ง', { disabled: true });
      return false;
    }
    const inClient = typeof liff.isInClient === 'function' && liff.isInClient();
    let loggedIn = liff.isLoggedIn();
    if (loggedIn && !bridge.liffSessionVerified && typeof bridge.verifyLiffSession === 'function') {
      await bridge.verifyLiffSession();
      loggedIn = liff.isLoggedIn();
    }
    if (!loggedIn) {
      const expired = bridge.liffAuthError === 'EXPIRED';
      showLoginAction(
        expired ? 'เข้าสู่ระบบด้วย LINE อีกครั้ง' : 'เข้าสู่ระบบด้วย LINE',
        expired
          ? 'เซสชัน LINE บนเบราว์เซอร์หมดอายุ กรุณากด «เข้าสู่ระบบด้วย LINE อีกครั้ง» เพื่อยืนยันบัญชีใหม่'
          : 'เข้าสู่ระบบด้วย LINE ก่อน แล้วเพิ่มเพื่อน ' + oaId + ' เพื่อยืนยันคิวและรับเอกสาร',
        { disabled: inClient },
      );
      return false;
    }
    if (!bridge.liffSessionVerified) {
      showLoginAction(
        inClient ? 'ลองยืนยัน LINE อีกครั้ง' : 'เข้าสู่ระบบด้วย LINE อีกครั้ง',
        inClient
          ? 'ยืนยันบัญชี LINE ไม่สำเร็จ กรุณากด «ลองยืนยัน LINE อีกครั้ง» หรือเปิดหน้านี้จากแชต LINE ใหม่'
          : 'ยืนยันบัญชี LINE ไม่สำเร็จหรือหมดอายุ กรุณากด «เข้าสู่ระบบด้วย LINE อีกครั้ง»',
        { disabled: false },
      );
      return false;
    }
    login.hidden = true;
    login.disabled = true;
    try {
      const { friendFlag } = await liff.getFriendship();
      if (friendFlag === true) {
        addFriend.hidden = true;
        note.textContent = 'ยืนยันบัญชีและตรวจสถานะเพื่อน ' + oaId + ' แล้ว';
        setGateState(false, 'ready');
        return true;
      }
      addFriend.hidden = false;
      note.textContent = 'เพิ่มเพื่อน ' + oaId + ' แล้วกลับมาหน้านี้ ระบบจะตรวจให้อีกครั้ง';
      setGateState(true, 'action');
      return false;
    } catch {
      if (!inClient) {
        showLoginAction(
          'เข้าสู่ระบบด้วย LINE อีกครั้ง',
          'ตรวจสถานะเพื่อน LINE ไม่สำเร็จ (เซสชันอาจหมดอายุ) กรุณากด «เข้าสู่ระบบด้วย LINE อีกครั้ง»',
          { disabled: false },
        );
      } else {
        addFriend.hidden = false;
        note.textContent = 'ตรวจสถานะเพื่อน LINE ไม่สำเร็จ กรุณาโหลดหน้าใหม่หรือกดเพิ่มเพื่อน ' + oaId + ' อีกครั้ง';
        setGateState(true, 'action');
      }
      return false;
    }
  }

  function check() {
    if (!checking) checking = refresh().finally(() => { checking = null; });
    return checking;
  }

  login.addEventListener('click', async () => {
    login.disabled = true;
    try {
      const liff = window.liff;
      const inClient = typeof liff?.isInClient === 'function' && liff.isInClient();
      if (inClient) {
        if (typeof bridge?.verifyLiffSession === 'function') await bridge.verifyLiffSession();
        await check();
        return;
      }
      document.dispatchEvent(new Event('safeway:save-booking-draft'));
      if (typeof liff?.isLoggedIn === 'function' && liff.isLoggedIn() && typeof liff.logout === 'function') {
        try { liff.logout(); } catch { /* proceed to fresh login */ }
      }
      if (typeof bridge?.clearSession === 'function') bridge.clearSession();
      liff.login({ redirectUri: cleanRedirectUri() });
    } catch {
      login.disabled = false;
      note.textContent = 'เปิดหน้าเข้าสู่ระบบ LINE ไม่สำเร็จ กรุณาลองอีกครั้ง';
    }
  });
  addFriend.addEventListener('click', () => {
    document.dispatchEvent(new Event('safeway:save-booking-draft'));
  });
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
  check();
})();
