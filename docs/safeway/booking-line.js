/* Require a verified LINE session and OA friendship before continuing from the booking page. */
(() => {
  const gate = document.querySelector('#line-login-gate');
  if (!gate) return;

  const bridge = window.SafewayLine;
  const login = document.querySelector('#btn-line-login');
  const addFriend = document.querySelector('#btn-line-add-oa');
  const note = document.querySelector('#line-gate-note');
  const continueLink = document.querySelector('#line-message');
  const required = document.querySelector('#line-booking-required');
  let checking = null;

  function lock() {
    continueLink.hidden = true;
    required.hidden = false;
  }

  async function refresh() {
    await bridge?.ready;
    const liff = window.liff;
    lock();
    if (!bridge?.getConfig()?.liffId || !liff || typeof liff.isLoggedIn !== 'function') {
      note.textContent = 'เชื่อมต่อ LINE ไม่สำเร็จ กรุณาโหลดหน้าใหม่เพื่อลองอีกครั้ง';
      return;
    }
    const loggedIn = liff.isLoggedIn();
    login.hidden = loggedIn;
    login.disabled = loggedIn || liff.isInClient();
    addFriend.hidden = !loggedIn;
    if (!loggedIn) {
      note.textContent = 'เข้าสู่ระบบด้วย LINE ก่อน แล้วเพิ่มเพื่อน @safeway789 เพื่อยืนยันคิวและรับเอกสาร';
      return;
    }
    if (!bridge.liffSessionVerified) {
      note.textContent = 'ยืนยันบัญชี LINE ไม่สำเร็จ กรุณาโหลดหน้าใหม่เพื่อลองอีกครั้ง';
      return;
    }
    try {
      const { friendFlag } = await liff.getFriendship();
      if (friendFlag === true) {
        continueLink.hidden = false;
        required.hidden = true;
        addFriend.hidden = true;
        note.textContent = 'ยืนยันบัญชีและตรวจสถานะเพื่อน @safeway789 แล้ว';
        return;
      }
      note.textContent = 'เพิ่มเพื่อน @safeway789 แล้วกลับมาหน้านี้ ระบบจะตรวจให้อีกครั้ง';
    } catch {
      note.textContent = 'ตรวจสถานะเพื่อน LINE ไม่สำเร็จ กรุณาโหลดหน้าใหม่เพื่อลองอีกครั้ง';
    }
  }

  function check() {
    if (!checking) checking = refresh().finally(() => { checking = null; });
  }

  login.addEventListener('click', () => {
    login.disabled = true;
    try {
      window.liff.login({ redirectUri: window.location.href });
    } catch {
      login.disabled = false;
      note.textContent = 'เปิดหน้าเข้าสู่ระบบ LINE ไม่สำเร็จ กรุณาลองอีกครั้ง';
    }
  });
  continueLink.addEventListener('click', (event) => {
    if (continueLink.hidden || !bridge?.liffSessionVerified) event.preventDefault();
  });
  window.addEventListener('focus', check);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) check();
  });
  check();
})();
