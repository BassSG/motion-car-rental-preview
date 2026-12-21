/* Require a verified LINE session and OA friendship before continuing from the booking page. */
(() => {
  const gate = document.querySelector('#line-login-gate');
  if (!gate) return;

  const bridge = window.SafewayLine;
  const login = document.querySelector('#btn-line-login');
  const addFriend = document.querySelector('#btn-line-add-oa');
  const note = document.querySelector('#line-gate-note');
  let checking = null;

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
      note.textContent = 'เชื่อมต่อ LINE ไม่สำเร็จ กรุณาโหลดหน้าใหม่เพื่อลองอีกครั้ง';
      return;
    }
    const loggedIn = liff.isLoggedIn();
    login.hidden = loggedIn;
    login.disabled = loggedIn || liff.isInClient();
    addFriend.hidden = !loggedIn;
    if (!loggedIn) {
      note.textContent = 'เข้าสู่ระบบด้วย LINE ก่อน แล้วเพิ่มเพื่อน ' + oaId + ' เพื่อยืนยันคิวและรับเอกสาร';
      return;
    }
    if (!bridge.liffSessionVerified) {
      note.textContent = 'ยืนยันบัญชี LINE ไม่สำเร็จ กรุณาโหลดหน้าใหม่เพื่อลองอีกครั้ง';
      return;
    }
    try {
      const { friendFlag } = await liff.getFriendship();
      if (friendFlag === true) {
        addFriend.hidden = true;
        note.textContent = 'ยืนยันบัญชีและตรวจสถานะเพื่อน ' + oaId + ' แล้ว';
        return true;
      }
      note.textContent = 'เพิ่มเพื่อน ' + oaId + ' แล้วกลับมาหน้านี้ ระบบจะตรวจให้อีกครั้ง';
    } catch {
      note.textContent = 'ตรวจสถานะเพื่อน LINE ไม่สำเร็จ กรุณาโหลดหน้าใหม่เพื่อลองอีกครั้ง';
    }
  }

  function check() {
    if (!checking) checking = refresh().finally(() => { checking = null; });
    return checking;
  }

  login.addEventListener('click', () => {
    login.disabled = true;
    try {
      document.dispatchEvent(new Event('safeway:save-booking-draft'));
      window.liff.login({ redirectUri: window.location.href });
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
