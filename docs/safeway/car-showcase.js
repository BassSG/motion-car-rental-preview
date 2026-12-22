/* Safeway Car Rentals · Premium Showroom Showcase & Availability Calendar Modal */
(() => {
  'use strict';

  const COROLLA_SPIN_FRAMES = Object.freeze([
    'assets/stage-corolla-cross.webp',
    ...Array.from({ length: 95 }, (_, i) => `assets/spin-corolla-cross-360/f${String(i + 1).padStart(2, '0')}.webp`),
  ]);

  const FLEET = Object.freeze([
    {
      id: 'corolla-cross',
      anchor: 'corolla-cross',
      name: 'Toyota Corolla Cross 1.8 Hybrid',
      shortName: 'Corolla Cross',
      body: 'SUV',
      fuel: 'ไฮบริด',
      thumb: 'assets/drive-cross.webp',
      stage: 'assets/stage-corolla-cross.webp',
      spinFrames: COROLLA_SPIN_FRAMES,
      spinAngles: Object.freeze({
        frontLeft: 0,
        front: 16,
        sideRight: 38,
        rear: 60,
        sideLeft: 86,
      }),
      desc: 'SUV ไฮบริดที่ร้านแนะนำสำหรับเดินทางในเมืองและออกทริปต่างจังหวัด ขับนุ่ม ประหยัดน้ำมัน',
      containThumb: false,
    },
    {
      id: 'v23',
      anchor: 'v23',
      name: 'V23',
      shortName: 'V23',
      body: 'SUV',
      fuel: 'ไฟฟ้า',
      thumb: 'assets/drive-v23.webp',
      stage: 'assets/stage-v23.webp',
      desc: 'รถไฟฟ้าทรงกล่องดีไซน์เท่ โดดเด่นสำหรับขับในเมืองหรือทริปวันหยุด',
      containThumb: false,
    },
    {
      id: 'v-yaris',
      anchor: 'yaris-ativ',
      name: 'Toyota Yaris Ativ Premium',
      shortName: 'Yaris Ativ',
      body: 'Sedan',
      fuel: 'น้ำมัน',
      thumb: 'assets/drive-yaris.webp',
      stage: 'assets/stage-yaris.webp',
      desc: 'ซีดานสีเงิน เบาะหนังสีแดง เครื่องเสียง Pioneer ขับคล่องตัวทุกวัน',
      containThumb: false,
    },
    {
      id: 'jaecoo',
      anchor: 'jaecoo',
      name: 'JAECOO J5',
      shortName: 'JAECOO J5',
      body: 'SUV',
      fuel: 'ไฟฟ้า',
      thumb: 'assets/drive-jaecoo.webp',
      stage: 'assets/stage-jaecoo.webp',
      desc: 'รถ SUV ไฟฟ้าดีไซน์หรู ห้องโดยสารกว้าง สอบถามรุ่นย่อยและวันรับรถกับร้าน',
      containThumb: false,
    },
    {
      id: 'aion-ut',
      anchor: 'aion-ut',
      name: 'AION UT',
      shortName: 'AION UT',
      body: 'Hatchback',
      fuel: 'ไฟฟ้า',
      thumb: 'assets/drive-aion.webp',
      stage: 'assets/stage-aion.webp',
      desc: 'แฮทช์แบ็กไฟฟ้าขนาดคล่องตัว ขับง่ายจอดสะดวก สอบถามค่าเช่ารายวันหรือรายเดือน',
      containThumb: false,
    },
    {
      id: 'xpeng-l03',
      anchor: 'xpeng-l03',
      name: 'XPENG L03',
      shortName: 'XPENG L03',
      body: 'Fastback',
      fuel: 'ไฟฟ้า',
      thumb: 'assets/stage-xpeng.webp',
      stage: 'assets/stage-xpeng.webp',
      desc: 'ฟาสต์แบ็กไฟฟ้าทรงสปอร์ตพรีเมียม สอบถามรายละเอียดและค่าเช่ากับร้าน',
      containThumb: false,
    },
  ]);

  const ANCHOR_TO_ID = new Map(FLEET.map((item) => [item.anchor, item.id]));
  const ID_TO_CAR = new Map(FLEET.map((item) => [item.id, item]));
  const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
  const TIME_ZONE = 'Asia/Bangkok';
  const CUTOFF_HOUR = '09:00';
  const WEEK_LABELS = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
  const MAX_QUICK_MONTHS = 6;

  const bangkokDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const bangkokTime = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const thaiDay = new Intl.DateTimeFormat('th-TH', {
    timeZone: TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  const thaiMonth = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  });
  const thaiShortMonthYear = new Intl.DateTimeFormat('th-TH', {
    timeZone: 'UTC',
    month: 'short',
    year: 'numeric',
  });

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function formatISO(year, monthIndex, day) {
    return `${year}-${pad(monthIndex + 1)}-${pad(day)}`;
  }

  function parseISO(iso) {
    const [year, month, day] = iso.split('-').map(Number);
    return { year, monthIndex: month - 1, day };
  }

  function todayIso() {
    return bangkokDate.format(new Date());
  }

  function addDays(iso, delta) {
    const d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  }

  function diffDays(startIso, endIso) {
    if (!isIso(startIso) || !isIso(endIso) || endIso <= startIso) return 0;
    const a = Date.parse(startIso + 'T00:00:00Z');
    const b = Date.parse(endIso + 'T00:00:00Z');
    return Math.round((b - a) / 86400000);
  }

  function earliestDay() {
    const now = new Date();
    const today = bangkokDate.format(now);
    return bangkokTime.format(now) >= CUTOFF_HOUR ? addDays(today, 1) : today;
  }

  function daysInMonth(year, monthIndex) {
    return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  }

  function mondayOffset(year, monthIndex) {
    const utcDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
    return (utcDay + 6) % 7;
  }

  function shiftMonth(year, monthIndex, delta) {
    const total = year * 12 + monthIndex + delta;
    return { year: Math.floor(total / 12), monthIndex: ((total % 12) + 12) % 12 };
  }

  function dayLabel(iso) {
    return thaiDay.format(new Date(iso + 'T00:00:00Z'));
  }

  function monthLabel(year, monthIndex) {
    return thaiMonth.format(new Date(Date.UTC(year, monthIndex, 1)));
  }

  function monthChipLabel(year, monthIndex) {
    return thaiShortMonthYear.format(new Date(Date.UTC(year, monthIndex, 1)));
  }

  function isIso(value) {
    if (!ISO_RE.test(String(value || ''))) return false;
    const d = new Date(value + 'T00:00:00Z');
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
  }

  function formatMoney(amount) {
    const n = Math.round((Number(amount) || 0) * 100) / 100;
    if (!(n > 0)) return '';
    return n.toLocaleString('en-US', {
      minimumFractionDigits: Math.abs(n - Math.round(n)) > 1e-9 ? 2 : 0,
      maximumFractionDigits: 2,
    });
  }

  function shopLineUrl(car) {
    const cfg = window.SafewayLine && typeof window.SafewayLine.getConfig === 'function'
      ? window.SafewayLine.getConfig()
      : null;
    const lineId = String(cfg?.lineBasicId || cfg?.lineId || '@603cjcmq').trim() || '@603cjcmq';
    const base = 'https://line.me/R/oaMessage/' + encodeURIComponent(lineId);
    if (!car) return base;
    return base + '/?' + encodeURIComponent('สนใจสอบถามคิวและราคาเช่ารถรุ่น ' + car.name);
  }

  function canHandleCar(raw) {
    const val = String(raw || '').trim().toLowerCase().replace(/^#/, '');
    if (!val) return false;
    return ID_TO_CAR.has(val) || ANCHOR_TO_ID.has(val);
  }

  function resolveCarId(raw) {
    const val = String(raw || '').trim().toLowerCase().replace(/^#/, '');
    if (!val) return FLEET[0].id;
    if (ID_TO_CAR.has(val)) return val;
    if (ANCHOR_TO_ID.has(val)) return ANCHOR_TO_ID.get(val);
    const byName = FLEET.find((car) =>
      car.name.toLowerCase() === val
      || car.shortName.toLowerCase() === val
      || car.name.toLowerCase().includes(val)
    );
    return byName ? byName.id : FLEET[0].id;
  }

  function currentPage() {
    return document.body?.dataset?.page || '';
  }

  let backdrop = null;
  let dialog = null;
  let currentId = FLEET[0].id;
  let rentalType = 'daily';
  let viewMode = 'stage'; // 'stage' | 'calendar'
  let carriedPickup = '';
  let carriedReturn = '';
  let isOpenState = false;
  let lastTrigger = null;
  let switchTimer = 0;

  // Smooth 96-frame 24fps 360° turntable state
  let spinIndex = 0;
  let spinPos = 0;
  let hasSpunOnce = false;
  let isDragging = false;
  let dragPointerId = null;
  let dragLastX = 0;
  let dragLastTime = 0;
  let dragVelocity = 0; // frames per ms
  let autoSpinActive = false;
  let inertiaVelocity = 0; // frames per ms
  let spinTween = null; // { startPos, delta, startTime, duration }
  let spinRaf = 0;
  let spinLastTick = 0;
  const spinPreloadedIds = new Set();
  const spinImageCache = new Map();
  const spinLoadedCounts = new Map();
  const SPIN_CANVAS_W = 960;
  const SPIN_CANVAS_H = 540;
  const DRAG_PX_PER_FRAME = 3.5; // 96 * 3.5 = 336px per full 360° drag
  const AUTO_SPIN_FPS = 8; // 96 frames / 8 fps = serene 12.0s showroom turntable revolution (3x slower than 24 fps)
  const AUTO_SPIN_BLEND_START = 0.55; // Hold crisp frame first, then smoothstep-blend last 45% into next angle
  const REDUCED_MOTION_MQ = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;

  // Availability calendar state
  let calPickup = '';
  let calReturn = '';
  let calViewYear = 0;
  let calViewMonth = 0;
  let calRequestSeq = 0;
  let calLoading = false;
  const calCache = new Map();

  let els = {};

  function getCurrentCar() {
    return ID_TO_CAR.get(currentId) || FLEET[0];
  }

  function hasSpin(car) {
    return Boolean(car && Array.isArray(car.spinFrames) && car.spinFrames.length > 1);
  }

  function liveVehiclePricing(carId) {
    const bridge = window.SafewayLine;
    const cfg = bridge && typeof bridge.getConfig === 'function' ? bridge.getConfig() : null;
    if (cfg && Array.isArray(cfg.vehicles)) {
      const found = cfg.vehicles.find((row) =>
        row && row.id === carId && row.demo === false && row.status === 'ready' && Number(row.dailyRate || row.daily_rate || 0) > 0
      );
      if (found) {
        return {
          id: found.id,
          dailyRate: Number(found.dailyRate || found.daily_rate || 0),
          monthlyRate: Number(found.monthlyRate || found.monthly_rate || 0),
          color: found.color || '',
          isLive: true,
        };
      }
    }
    return null;
  }

  function prefersReducedMotion() {
    return Boolean(REDUCED_MOTION_MQ && REDUCED_MOTION_MQ.matches);
  }

  function wrapIndex(val, len) {
    return ((val % len) + len) % len;
  }

  function wrapFloat(val, len) {
    return ((val % len) + len) % len;
  }

  function circularDistance(a, b, len) {
    const d = Math.abs(wrapIndex(a, len) - wrapIndex(b, len));
    return Math.min(d, len - d);
  }

  function getSpinAngles(car) {
    if (car && car.spinAngles) return car.spinAngles;
    const len = hasSpin(car) ? car.spinFrames.length : 8;
    return {
      frontLeft: 0,
      front: Math.round(len * 1 / 8),
      sideRight: Math.round(len * 3 / 8),
      rear: Math.round(len * 5 / 8),
      sideLeft: Math.round(len * 7 / 8),
    };
  }

  function getSpinSectorLabel(car, idx) {
    const len = hasSpin(car) ? car.spinFrames.length : 96;
    const a = getSpinAngles(car);
    const sectors = [
      { idx: a.frontLeft, label: 'หน้าเฉียงซ้าย' },
      { idx: a.front, label: 'หน้าตรง' },
      { idx: Math.round((a.front + a.sideRight) / 2), label: 'หน้าเฉียงขวา' },
      { idx: a.sideRight, label: 'ด้านข้างขวา' },
      { idx: Math.round((a.sideRight + a.rear) / 2), label: 'ท้ายเฉียงขวา' },
      { idx: a.rear, label: 'ด้านท้าย' },
      { idx: Math.round((a.rear + a.sideLeft) / 2), label: 'ท้ายเฉียงซ้าย' },
      { idx: a.sideLeft, label: 'ด้านข้างซ้าย' },
    ];
    let best = sectors[0];
    let bestDist = Infinity;
    for (const s of sectors) {
      const dist = circularDistance(idx, s.idx, len);
      if (dist < bestDist) {
        bestDist = dist;
        best = s;
      }
    }
    return best.label;
  }

  function getReadySpinImage(car, idx) {
    const frames = car.spinFrames;
    const len = frames.length;
    const exact = spinImageCache.get(frames[idx]);
    if (exact && exact.complete && exact.naturalWidth > 0) return exact;
    for (let step = 1; step <= 2; step += 1) {
      const next = spinImageCache.get(frames[wrapIndex(idx + step, len)]);
      if (next && next.complete && next.naturalWidth > 0) return next;
      const prev = spinImageCache.get(frames[wrapIndex(idx - step, len)]);
      if (prev && prev.complete && prev.naturalWidth > 0) return prev;
    }
    return null;
  }

  function drawSpinCanvas(car, idx, blendAlpha = 0) {
    if (!els.stageCanvas || !hasSpin(car)) return false;
    const cached = getReadySpinImage(car, idx);
    if (!cached) return false;
    const ctx = els.stageCanvas.getContext('2d');
    if (!ctx) return false;
    if (els.stageCanvas.width !== SPIN_CANVAS_W || els.stageCanvas.height !== SPIN_CANVAS_H) {
      els.stageCanvas.width = SPIN_CANVAS_W;
      els.stageCanvas.height = SPIN_CANVAS_H;
    }
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, SPIN_CANVAS_W, SPIN_CANVAS_H);
    ctx.drawImage(cached, 0, 0, SPIN_CANVAS_W, SPIN_CANVAS_H);
    if (blendAlpha > 0.01) {
      const nextIdx = wrapIndex(idx + 1, car.spinFrames.length);
      const nextImg = spinImageCache.get(car.spinFrames[nextIdx]);
      if (nextImg && nextImg !== cached && nextImg.complete && nextImg.naturalWidth > 0) {
        ctx.globalAlpha = blendAlpha;
        ctx.drawImage(nextImg, 0, 0, SPIN_CANVAS_W, SPIN_CANVAS_H);
        ctx.globalAlpha = 1;
      }
    }
    els.stageCanvas.hidden = false;
    return true;
  }

  function hideSpinCanvas() {
    if (els.stageCanvas) els.stageCanvas.hidden = true;
  }

  function getSpinLoadProgress(car) {
    if (!hasSpin(car)) return 100;
    const loaded = spinLoadedCounts.get(car.id) || 0;
    return Math.min(100, Math.round((loaded / car.spinFrames.length) * 100));
  }

  function preloadSpinFrames(car) {
    if (!hasSpin(car) || spinPreloadedIds.has(car.id)) return;
    spinPreloadedIds.add(car.id);
    let loaded = 0;
    spinLoadedCounts.set(car.id, 0);

    const markLoaded = (url, idx) => {
      loaded += 1;
      spinLoadedCounts.set(car.id, loaded);
      if (isOpenState && getCurrentCar().id === car.id && viewMode === 'stage') {
        if (idx === spinIndex) {
          drawSpinCanvas(car, spinIndex);
        }
        if (loaded === car.spinFrames.length || loaded % 8 === 0) {
          renderSpinHud();
        }
      }
    };

    // Two-pass progressive preload: even frames first for broad angle coverage, then odd frames for the full 96-angle turntable.
    const loadOrder = [];
    for (let i = 0; i < car.spinFrames.length; i += 2) loadOrder.push(i);
    for (let i = 1; i < car.spinFrames.length; i += 2) loadOrder.push(i);

    loadOrder.forEach((idx) => {
      const url = car.spinFrames[idx];
      const existing = spinImageCache.get(url);
      if (existing) {
        if (existing.complete && existing.naturalWidth > 0) {
          markLoaded(url, idx);
        }
        return;
      }
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().catch(() => {}).finally(() => markLoaded(url, idx));
        } else {
          markLoaded(url, idx);
        }
      };
      img.onerror = () => markLoaded(url, idx);
      img.src = url;
      spinImageCache.set(url, img);
    });
  }

  function cancelSpinRaf() {
    if (spinRaf) {
      window.cancelAnimationFrame(spinRaf);
      spinRaf = 0;
    }
    spinLastTick = 0;
  }

  function stopSpinMotion() {
    const wasAutoSpin = autoSpinActive;
    autoSpinActive = false;
    inertiaVelocity = 0;
    spinTween = null;
    cancelSpinRaf();
    if (wasAutoSpin) {
      const car = getCurrentCar();
      if (isOpenState && viewMode === 'stage' && hasSpin(car)) {
        spinPos = spinIndex;
        drawSpinCanvas(car, spinIndex, 0);
      }
    }
    if (els.autoSpin) {
      els.autoSpin.setAttribute('aria-pressed', 'false');
      els.autoSpin.textContent = '▶ หมุน 360°';
    }
    if (els.spinBadge) {
      els.spinBadge.dataset.spinning = 'false';
    }
  }

  function stopAutoSpin() {
    stopSpinMotion();
  }

  function tickSpinLoop(now) {
    spinRaf = 0;
    const car = getCurrentCar();
    if (!isOpenState || viewMode !== 'stage' || !hasSpin(car)) {
      stopSpinMotion();
      return;
    }

    const len = car.spinFrames.length;
    const dt = spinLastTick ? Math.min(64, Math.max(0, now - spinLastTick)) : 16.67;
    spinLastTick = now;

    const minVel = 0.002 * (len / 48);
    if (spinTween) {
      const t = Math.min(1, (now - spinTween.startTime) / spinTween.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      spinPos = wrapFloat(spinTween.startPos + spinTween.delta * eased, len);
      const nextIdx = wrapIndex(Math.round(spinPos), len);
      if (nextIdx !== spinIndex) {
        applySpinFrame(nextIdx, { fromInteraction: true, fromLoop: true });
      }
      if (t >= 1) {
        const finalIdx = wrapIndex(Math.round(spinTween.startPos + spinTween.delta), len);
        spinPos = finalIdx;
        spinTween = null;
        applySpinFrame(finalIdx, { fromInteraction: true, fromLoop: false });
      }
    } else if (autoSpinActive) {
      spinPos = wrapFloat(spinPos + (AUTO_SPIN_FPS * dt) / 1000, len);
      const basePos = Math.floor(spinPos);
      const nextIdx = wrapIndex(basePos, len);
      const frac = spinPos - basePos;
      let blendAlpha = 0;
      if (frac > AUTO_SPIN_BLEND_START) {
        const t = (frac - AUTO_SPIN_BLEND_START) / (1 - AUTO_SPIN_BLEND_START);
        blendAlpha = t * t * (3 - 2 * t);
      }
      if (nextIdx !== spinIndex) {
        applySpinFrame(nextIdx, { fromInteraction: true, fromLoop: true });
      }
      if (blendAlpha > 0.01) {
        drawSpinCanvas(car, spinIndex, blendAlpha);
      }
    } else if (Math.abs(inertiaVelocity) > minVel) {
      spinPos = wrapFloat(spinPos + inertiaVelocity * dt, len);
      inertiaVelocity *= Math.pow(0.91, dt / 16.67);
      const nextIdx = wrapIndex(Math.round(spinPos), len);
      if (nextIdx !== spinIndex) {
        applySpinFrame(nextIdx, { fromInteraction: true, fromLoop: true });
      }
      if (Math.abs(inertiaVelocity) <= minVel) {
        inertiaVelocity = 0;
        spinPos = spinIndex;
        applySpinFrame(spinIndex, { fromInteraction: true, fromLoop: false });
      }
    }

    if (spinTween || autoSpinActive || Math.abs(inertiaVelocity) > minVel) {
      spinRaf = window.requestAnimationFrame(tickSpinLoop);
    } else {
      spinLastTick = 0;
    }
  }

  function ensureSpinLoop() {
    if (!spinRaf) {
      spinLastTick = 0;
      spinRaf = window.requestAnimationFrame(tickSpinLoop);
    }
  }

  function startAutoSpin() {
    const car = getCurrentCar();
    if (!hasSpin(car) || viewMode !== 'stage') return;
    preloadSpinFrames(car);
    spinTween = null;
    inertiaVelocity = 0;
    autoSpinActive = true;
    hasSpunOnce = true;
    if (els.autoSpin) {
      els.autoSpin.setAttribute('aria-pressed', 'true');
      els.autoSpin.textContent = '⏸ หยุดหมุน';
    }
    if (els.spinBadge) {
      els.spinBadge.dataset.spinning = 'true';
    }
    renderSpinHud();
    ensureSpinLoop();
  }

  function toggleAutoSpin() {
    if (autoSpinActive) {
      stopSpinMotion();
    } else {
      startAutoSpin();
    }
  }

  function animateToSpinFrame(targetIndex) {
    const car = getCurrentCar();
    if (!hasSpin(car)) return;
    preloadSpinFrames(car);
    const len = car.spinFrames.length;
    const target = wrapIndex(targetIndex, len);
    stopSpinMotion();
    hasSpunOnce = true;

    let delta = target - spinPos;
    if (delta > len / 2) delta -= len;
    if (delta < -len / 2) delta += len;

    if (prefersReducedMotion() || Math.abs(delta) < 1) {
      spinPos = target;
      applySpinFrame(target, { fromInteraction: true, fromLoop: false });
      return;
    }

    const duration = Math.min(920, Math.max(360, Math.abs(delta) * (40 * 48 / len)));
    spinTween = {
      startPos: spinPos,
      delta,
      startTime: window.performance ? window.performance.now() : Date.now(),
      duration,
    };
    ensureSpinLoop();
  }

  function renderSpinHud() {
    const car = getCurrentCar();
    const spinEnabled = hasSpin(car) && viewMode === 'stage';
    els.viewport.classList.toggle('has-360', spinEnabled);
    els.spinBadge.hidden = !spinEnabled;
    els.spinBar.hidden = !spinEnabled;

    if (!spinEnabled) {
      hideSpinCanvas();
      return;
    }

    const len = car.spinFrames.length;
    const angles = getSpinAngles(car);
    const pct = getSpinLoadProgress(car);
    const label = getSpinSectorLabel(car, spinIndex);
    if (pct < 100 && !hasSpunOnce) {
      els.spinBadgeText.textContent = `360° · กำลังเตรียมมุมมอง (${pct}%)`;
    } else if (hasSpunOnce && label) {
      els.spinBadgeText.textContent = '360° · ' + label;
    } else {
      els.spinBadgeText.textContent = '360° · ลากหมุนดูรอบคัน';
    }

    const angleTol = Math.max(3, Math.round(len * 0.0625));
    els.angleBtns.forEach((btn) => {
      const key = btn.dataset.sfAngleKey || '';
      const target = key && key in angles ? angles[key] : Number(btn.dataset.sfAngle || 0);
      let active = circularDistance(spinIndex, target, len) <= angleTol;
      if (!active && key === 'sideRight') {
        active = circularDistance(spinIndex, angles.sideLeft, len) <= angleTol;
      }
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function applySpinFrame(nextIndex, options = {}) {
    const car = getCurrentCar();
    if (!hasSpin(car)) return;
    const len = car.spinFrames.length;
    spinIndex = wrapIndex(nextIndex, len);
    if (!options.fromLoop) spinPos = spinIndex;
    if (options.fromInteraction) hasSpunOnce = true;
    const nextUrl = car.spinFrames[spinIndex];
    const drawn = drawSpinCanvas(car, spinIndex);
    if (!drawn) hideSpinCanvas();
    if (!options.fromLoop || !drawn) {
      if (els.stageImg.getAttribute('src') !== nextUrl) {
        els.stageImg.classList.remove('is-switching');
        els.stageImg.src = nextUrl;
      }
      const angleName = getSpinSectorLabel(car, spinIndex);
      els.stageImg.alt = car.name + (angleName ? ' มุม' + angleName : '') + ' บนแท่นโชว์รูม Safeway';
    }
    renderSpinHud();
  }

  function setSpinFrame(nextIndex, options = {}) {
    stopSpinMotion();
    applySpinFrame(nextIndex, { ...options, fromLoop: false });
  }

  function endDrag(withInertia = false) {
    if (!isDragging) return;
    isDragging = false;
    dragPointerId = null;
    els.viewport.classList.remove('is-dragging');
    const car = getCurrentCar();
    const scale = hasSpin(car) ? (car.spinFrames.length / 48) : 1;
    if (withInertia && hasSpin(car) && viewMode === 'stage' && !prefersReducedMotion() && Math.abs(dragVelocity) > 0.004 * scale) {
      const maxVel = 0.08 * scale;
      inertiaVelocity = Math.max(-maxVel, Math.min(maxVel, dragVelocity));
      dragVelocity = 0;
      ensureSpinLoop();
    } else {
      dragVelocity = 0;
      if (hasSpin(car)) {
        spinPos = spinIndex;
        applySpinFrame(spinIndex, { fromInteraction: hasSpunOnce, fromLoop: false });
      }
    }
  }

  function createModal() {
    if (backdrop) return;
    backdrop = document.createElement('div');
    backdrop.className = 'sf-stage-backdrop';
    backdrop.hidden = true;
    backdrop.innerHTML = `
      <div class="sf-stage-dialog" data-sf-mode="stage" role="dialog" aria-modal="true" aria-labelledby="sf-stage-title">
        <aside class="sf-stage-rail" aria-label="เลือกรุ่นรถในโชว์รูม">
          <div class="sf-stage-brand">
            <img src="assets/safeway-profile.jpg" alt="" width="34" height="34">
            <div class="sf-stage-brand-copy">
              <strong>safeway</strong>
              <small>Showroom</small>
            </div>
          </div>
          <p class="sf-stage-rail-label">รุ่นรถทั้งหมด (6)</p>
          <div class="sf-stage-models" data-sf-models role="group" aria-label="รุ่นรถ"></div>
          <div class="sf-stage-rail-foot">
            <a class="sf-stage-line-chip" data-sf-rail-line href="https://line.me/R/oaMessage/%40603cjcmq" target="_blank" rel="noopener noreferrer">
              <span class="sf-stage-line-badge">LINE</span>
              <span>@603cjcmq</span>
            </a>
          </div>
        </aside>

        <div class="sf-stage-main">
          <div class="sf-stage-topbar">
            <div class="sf-stage-heading-wrap">
              <h2 class="sf-stage-title" id="sf-stage-title" data-sf-title>เลือกรถที่ต้องการ</h2>
              <span class="sf-stage-subtitle">Safeway Luxury Showroom</span>
            </div>
            <div class="sf-stage-top-actions">
              <div class="sf-stage-mode-switch" role="group" aria-label="มุมมองหน้าต่าง">
                <button type="button" class="sf-stage-mode-btn" data-sf-mode-btn="stage" aria-pressed="true">โชว์รูมรถ</button>
                <button type="button" class="sf-stage-mode-btn" data-sf-mode-btn="calendar" aria-pressed="false">ปฏิทินวันว่าง</button>
              </div>
              <div class="sf-stage-rental-switch" role="group" aria-label="ประเภทการเช่า">
                <button type="button" class="sf-stage-rental-btn" data-sf-rental="daily" aria-pressed="true">รายวัน</button>
                <button type="button" class="sf-stage-rental-btn" data-sf-rental="monthly" aria-pressed="false">รายเดือน</button>
              </div>
              <span class="sf-stage-counter" data-sf-counter>1 / 6</span>
              <button type="button" class="sf-stage-close" data-sf-close aria-label="ปิดหน้าต่างโชว์รถ">✕</button>
            </div>
          </div>

          <div class="sf-stage-grid">
            <article class="sf-stage-card">
              <div class="sf-stage-card-head">
                <div>
                  <p class="sf-stage-card-kicker" data-sf-kicker></p>
                  <h3 class="sf-stage-card-name" data-sf-name></h3>
                </div>
                <span class="sf-stage-check" aria-hidden="true">✓</span>
              </div>

              <div class="sf-stage-thumb-wrap">
                <img class="sf-stage-thumb" data-sf-thumb src="" alt="">
                <span class="sf-stage-queue-pill" data-sf-queue data-state="idle">เช็กวันว่างบนปฏิทิน</span>
              </div>

              <p class="sf-stage-desc" data-sf-desc></p>

              <div class="sf-stage-price-box">
                <div class="sf-stage-price-main" data-sf-price-main></div>
                <p class="sf-stage-price-sub" data-sf-price-sub></p>
              </div>

              <div class="sf-stage-card-pills">
                <a class="sf-stage-mini-btn" data-sf-detail-link href="cars.html">ดูรายละเอียด</a>
                <a class="sf-stage-mini-btn sf-stage-mini-btn--gold" data-sf-line-link href="https://line.me/R/oaMessage/%40603cjcmq" target="_blank" rel="noopener noreferrer">ทัก LINE ร้าน</a>
              </div>
            </article>

            <div class="sf-stage-hero">
              <div class="sf-stage-viewport" data-sf-viewport>
                <span class="sf-stage-caption"><b data-sf-stage-fuel></b> · <span data-sf-stage-body></span></span>
                <span class="sf-stage-360-badge" data-sf-360-badge hidden>
                  <span class="sf-stage-360-icon" aria-hidden="true">↻</span>
                  <span data-sf-360-text>360° · ลากหมุนดูรอบคัน</span>
                </span>
                <button type="button" class="sf-stage-nav sf-stage-nav--prev" data-sf-prev aria-label="รุ่นก่อนหน้า">‹</button>
                <img class="sf-stage-image" data-sf-stage-img src="" alt="" width="1280" height="720" draggable="false">
                <canvas class="sf-stage-canvas" data-sf-stage-canvas width="960" height="540" aria-hidden="true" hidden></canvas>
                <button type="button" class="sf-stage-nav sf-stage-nav--next" data-sf-next aria-label="รุ่นถัดไป">›</button>

                <div class="sf-stage-spin-bar" data-sf-spin-bar role="group" aria-label="ควบคุมมุมมอง 360 องศา" hidden>
                  <button type="button" class="sf-stage-spin-btn sf-stage-spin-btn--auto" data-sf-autospin aria-pressed="false">▶ หมุน 360°</button>
                  <button type="button" class="sf-stage-spin-btn" data-sf-angle-key="frontLeft" data-sf-angle="0" aria-pressed="true">หน้าเฉียง</button>
                  <button type="button" class="sf-stage-spin-btn" data-sf-angle-key="front" data-sf-angle="16" aria-pressed="false">หน้าตรง</button>
                  <button type="button" class="sf-stage-spin-btn" data-sf-angle-key="sideRight" data-sf-angle="38" aria-pressed="false">ด้านข้าง</button>
                  <button type="button" class="sf-stage-spin-btn" data-sf-angle-key="rear" data-sf-angle="60" aria-pressed="false">ด้านท้าย</button>
                </div>
              </div>

              <section class="sf-cal-panel" data-sf-cal-panel aria-label="ปฏิทินเช็กวันว่างของรถ" hidden>
                <div class="sf-cal-range">
                  <div class="sf-cal-slot" data-sf-cal-pickup-slot data-active="true">
                    <span class="sf-cal-slot-label">วันรับรถ</span>
                    <strong class="sf-cal-slot-value is-placeholder" data-sf-cal-pickup-val>เลือกในปฏิทิน</strong>
                  </div>
                  <div class="sf-cal-range-mid">
                    <span class="sf-cal-range-arrow" aria-hidden="true">→</span>
                    <span class="sf-cal-days-badge" data-sf-cal-days-badge hidden></span>
                  </div>
                  <div class="sf-cal-slot" data-sf-cal-return-slot data-active="false">
                    <span class="sf-cal-slot-label">วันคืนรถ</span>
                    <strong class="sf-cal-slot-value is-placeholder" data-sf-cal-return-val>เลือกหลังวันรับ</strong>
                  </div>
                  <button type="button" class="sf-cal-reset-btn" data-sf-cal-reset hidden>เปลี่ยนวัน</button>
                </div>

                <div class="sf-cal-meta">
                  <p class="sf-cal-step" data-sf-cal-step>เลือกวันรับรถ (เวลา 09:00 น. ตามเวลาไทย)</p>
                  <p class="sf-cal-estimate" data-sf-cal-estimate hidden></p>
                </div>

                <div class="sf-cal-months" data-sf-cal-months role="group" aria-label="เลือกเดือนล่วงหน้า"></div>

                <div class="sf-cal-nav">
                  <button type="button" class="sf-cal-nav-btn" data-sf-cal-prev aria-label="เดือนก่อนหน้า">‹ เดือนก่อน</button>
                  <p class="sf-cal-period" data-sf-cal-period></p>
                  <button type="button" class="sf-cal-nav-btn" data-sf-cal-next aria-label="เดือนถัดไป">เดือนถัดไป ›</button>
                </div>

                <div class="sf-cal-weekdays" aria-hidden="true">
                  ${WEEK_LABELS.map((w) => `<span>${w}</span>`).join('')}
                </div>

                <div class="sf-cal-grid" data-sf-cal-days role="group" aria-label="วันที่เลือกได้" aria-busy="false"></div>

                <div class="sf-cal-foot">
                  <div class="sf-cal-legend" aria-label="คำอธิบายสีปฏิทิน">
                    <span class="sf-cal-legend-item"><i data-state="free" aria-hidden="true"></i>ว่าง</span>
                    <span class="sf-cal-legend-item"><i data-state="busy" aria-hidden="true"></i>ไม่ว่าง</span>
                    <span class="sf-cal-legend-item"><i data-state="selected" aria-hidden="true"></i>ที่เลือก</span>
                    <span class="sf-cal-legend-item" data-sf-cal-inquiry-legend hidden><i data-state="inquiry" aria-hidden="true"></i>ถามคิว</span>
                    <span class="sf-cal-legend-item"><i data-state="today" aria-hidden="true"></i>วันนี้</span>
                  </div>
                  <div class="sf-cal-status-row">
                    <p class="sf-cal-status" role="status" data-sf-cal-status></p>
                    <button type="button" class="sf-cal-retry-btn" data-sf-cal-retry hidden>ลองโหลดอีกครั้ง</button>
                  </div>
                </div>
              </section>

              <div class="sf-stage-actions">
                <button type="button" class="sf-stage-btn sf-stage-btn--secondary" data-sf-secondary>เช็กวันว่างคันนี้</button>
                <button type="button" class="sf-stage-btn sf-stage-btn--primary" data-sf-primary>จองรุ่นนี้เลย</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    dialog = backdrop.querySelector('.sf-stage-dialog');

    els = {
      models: backdrop.querySelector('[data-sf-models]'),
      title: backdrop.querySelector('[data-sf-title]'),
      counter: backdrop.querySelector('[data-sf-counter]'),
      close: backdrop.querySelector('[data-sf-close]'),
      modeBtns: Array.from(backdrop.querySelectorAll('[data-sf-mode-btn]')),
      rentalBtns: Array.from(backdrop.querySelectorAll('[data-sf-rental]')),
      kicker: backdrop.querySelector('[data-sf-kicker]'),
      name: backdrop.querySelector('[data-sf-name]'),
      thumb: backdrop.querySelector('[data-sf-thumb]'),
      queue: backdrop.querySelector('[data-sf-queue]'),
      desc: backdrop.querySelector('[data-sf-desc]'),
      priceMain: backdrop.querySelector('[data-sf-price-main]'),
      priceSub: backdrop.querySelector('[data-sf-price-sub]'),
      detailLink: backdrop.querySelector('[data-sf-detail-link]'),
      lineLink: backdrop.querySelector('[data-sf-line-link]'),
      railLine: backdrop.querySelector('[data-sf-rail-line]'),
      viewport: backdrop.querySelector('[data-sf-viewport]'),
      stageFuel: backdrop.querySelector('[data-sf-stage-fuel]'),
      stageBody: backdrop.querySelector('[data-sf-stage-body]'),
      stageImg: backdrop.querySelector('[data-sf-stage-img]'),
      stageCanvas: backdrop.querySelector('[data-sf-stage-canvas]'),
      spinBadge: backdrop.querySelector('[data-sf-360-badge]'),
      spinBadgeText: backdrop.querySelector('[data-sf-360-text]'),
      spinBar: backdrop.querySelector('[data-sf-spin-bar]'),
      autoSpin: backdrop.querySelector('[data-sf-autospin]'),
      angleBtns: Array.from(backdrop.querySelectorAll('[data-sf-angle]')),
      prev: backdrop.querySelector('[data-sf-prev]'),
      next: backdrop.querySelector('[data-sf-next]'),
      calPanel: backdrop.querySelector('[data-sf-cal-panel]'),
      calPickupSlot: backdrop.querySelector('[data-sf-cal-pickup-slot]'),
      calReturnSlot: backdrop.querySelector('[data-sf-cal-return-slot]'),
      calPickupVal: backdrop.querySelector('[data-sf-cal-pickup-val]'),
      calReturnVal: backdrop.querySelector('[data-sf-cal-return-val]'),
      calDaysBadge: backdrop.querySelector('[data-sf-cal-days-badge]'),
      calReset: backdrop.querySelector('[data-sf-cal-reset]'),
      calStep: backdrop.querySelector('[data-sf-cal-step]'),
      calEstimate: backdrop.querySelector('[data-sf-cal-estimate]'),
      calMonths: backdrop.querySelector('[data-sf-cal-months]'),
      calPrev: backdrop.querySelector('[data-sf-cal-prev]'),
      calNext: backdrop.querySelector('[data-sf-cal-next]'),
      calPeriod: backdrop.querySelector('[data-sf-cal-period]'),
      calDays: backdrop.querySelector('[data-sf-cal-days]'),
      calInquiryLegend: backdrop.querySelector('[data-sf-cal-inquiry-legend]'),
      calStatus: backdrop.querySelector('[data-sf-cal-status]'),
      calRetry: backdrop.querySelector('[data-sf-cal-retry]'),
      secondary: backdrop.querySelector('[data-sf-secondary]'),
      primary: backdrop.querySelector('[data-sf-primary]'),
    };

    // Build model rail buttons
    els.models.replaceChildren(...FLEET.map((car) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sf-stage-model-btn';
      btn.dataset.carId = car.id;
      btn.dataset.fuel = car.fuel;
      btn.setAttribute('aria-pressed', 'false');
      const tag = hasSpin(car) ? '<span class="sf-stage-360-tag">360°</span>' : '';
      btn.innerHTML = `<span class="sf-stage-model-dot" aria-hidden="true"></span><span class="sf-stage-model-text">${car.shortName}</span>${tag}`;
      btn.addEventListener('click', () => selectCar(car.id, true));
      return btn;
    }));

    backdrop.addEventListener('click', (event) => {
      if (event.target === backdrop) closeModal();
    });
    els.close.addEventListener('click', closeModal);
    els.prev.addEventListener('click', () => stepCar(-1));
    els.next.addEventListener('click', () => stepCar(1));

    els.modeBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        setViewMode(btn.dataset.sfModeBtn === 'calendar' ? 'calendar' : 'stage');
      });
    });

    els.rentalBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        rentalType = btn.dataset.sfRental === 'monthly' ? 'monthly' : 'daily';
        renderRentalButtons();
        renderCarDetails(false);
        if (viewMode === 'calendar') renderCalSummary();
      });
    });

    // 360° controls
    els.autoSpin.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleAutoSpin();
    });

    els.angleBtns.forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        const car = getCurrentCar();
        if (!hasSpin(car)) return;
        const angles = getSpinAngles(car);
        const key = btn.dataset.sfAngleKey || '';
        const target = key && key in angles ? angles[key] : (Number(btn.dataset.sfAngle) || 0);
        animateToSpinFrame(target);
      });
    });

    // Pointer drag-to-rotate on stage viewport (degree-by-degree with momentum glide)
    els.viewport.addEventListener('pointerdown', (event) => {
      const car = getCurrentCar();
      if (!hasSpin(car) || viewMode !== 'stage') return;
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      if (event.target instanceof Element && event.target.closest('button, a')) return;
      stopSpinMotion();
      preloadSpinFrames(car);
      isDragging = true;
      dragPointerId = event.pointerId;
      dragLastX = event.clientX;
      dragLastTime = window.performance ? window.performance.now() : Date.now();
      dragVelocity = 0;
      els.viewport.classList.add('is-dragging');
      if (typeof els.viewport.setPointerCapture === 'function') {
        try {
          els.viewport.setPointerCapture(event.pointerId);
        } catch (err) {
          // Ignore synthetic pointer capture error
        }
      }
    });

    els.viewport.addEventListener('pointermove', (event) => {
      if (!isDragging || event.pointerId !== dragPointerId) return;
      const car = getCurrentCar();
      if (!hasSpin(car)) return;
      const now = window.performance ? window.performance.now() : Date.now();
      const dx = event.clientX - dragLastX;
      const dt = Math.max(4, now - dragLastTime);
      dragLastX = event.clientX;
      dragLastTime = now;
      if (dx === 0) return;

      const len = car.spinFrames.length;
      const dFrames = dx / DRAG_PX_PER_FRAME;
      spinPos = wrapFloat(spinPos + dFrames, len);
      const instVel = dFrames / dt;
      dragVelocity = dragVelocity * 0.55 + instVel * 0.45;
      const nextIdx = wrapIndex(Math.round(spinPos), len);
      if (nextIdx !== spinIndex) {
        applySpinFrame(nextIdx, { fromInteraction: true, fromLoop: true });
      }
    });

    els.viewport.addEventListener('pointerup', (event) => {
      if (event.pointerId === dragPointerId) endDrag(true);
    });
    els.viewport.addEventListener('pointercancel', () => endDrag(false));
    els.viewport.addEventListener('lostpointercapture', () => endDrag(false));

    // Calendar interactions
    els.calDays.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest('button.sf-cal-cell:not(:disabled)') : null;
      if (!button || calLoading) return;
      const chosen = button.dataset.date;
      if (!isIso(chosen)) return;
      if (!calPickup) {
        calPickup = chosen;
        calReturn = '';
        const nextParts = parseISO(addDays(calPickup, 1));
        calViewYear = nextParts.year;
        calViewMonth = nextParts.monthIndex;
        renderCalSummary();
        renderActions();
        void renderCalendarMonth(true);
        return;
      }
      calReturn = chosen;
      updateCalRangeHighlights();
      renderCalSummary();
      renderActions();
    });

    els.calPrev.addEventListener('click', () => {
      if (calLoading) return;
      const target = shiftMonth(calViewYear, calViewMonth, -1);
      calViewYear = target.year;
      calViewMonth = target.monthIndex;
      void renderCalendarMonth(false);
    });

    els.calNext.addEventListener('click', () => {
      if (calLoading) return;
      const target = shiftMonth(calViewYear, calViewMonth, 1);
      calViewYear = target.year;
      calViewMonth = target.monthIndex;
      void renderCalendarMonth(false);
    });

    els.calReset.addEventListener('click', () => {
      if (calLoading) return;
      const base = parseISO(calPickup || earliestDay());
      calViewYear = base.year;
      calViewMonth = base.monthIndex;
      calPickup = '';
      calReturn = '';
      renderCalSummary();
      renderActions();
      void renderCalendarMonth(true);
    });

    els.calRetry.addEventListener('click', () => {
      if (!calLoading) void renderCalendarMonth(false);
    });

    els.secondary.addEventListener('click', handleSecondaryAction);
    els.primary.addEventListener('click', handlePrimaryAction);

    document.addEventListener('keydown', (event) => {
      if (!isOpenState) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (viewMode === 'stage') {
        if (event.key === 'ArrowLeft') {
          event.preventDefault();
          stepCar(-1);
        } else if (event.key === 'ArrowRight') {
          event.preventDefault();
          stepCar(1);
        } else if (event.key === '[' && hasSpin(getCurrentCar())) {
          event.preventDefault();
          stopAutoSpin();
          preloadSpinFrames(getCurrentCar());
          setSpinFrame(spinIndex - 1, { fromInteraction: true });
        } else if (event.key === ']' && hasSpin(getCurrentCar())) {
          event.preventDefault();
          stopAutoSpin();
          preloadSpinFrames(getCurrentCar());
          setSpinFrame(spinIndex + 1, { fromInteraction: true });
        }
      }
    });

    document.addEventListener('safeway:api-status', () => {
      if (!isOpenState) return;
      renderCarDetails(false);
      if (viewMode === 'calendar') {
        renderCalSummary();
        renderActions();
      }
    });
  }

  function stepCar(delta) {
    const idx = FLEET.findIndex((car) => car.id === currentId);
    const nextIdx = (idx + delta + FLEET.length) % FLEET.length;
    selectCar(FLEET[nextIdx].id, true);
  }

  function renderRentalButtons() {
    els.rentalBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.sfRental === rentalType));
    });
  }

  function renderModeButtons() {
    if (dialog) dialog.dataset.sfMode = viewMode;
    els.modeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.sfModeBtn === viewMode));
    });
    if (els.title) {
      els.title.textContent = viewMode === 'calendar' ? 'เช็กวันว่างของรถ' : 'เลือกรถที่ต้องการ';
    }
    els.viewport.hidden = viewMode !== 'stage';
    els.calPanel.hidden = viewMode !== 'calendar';
  }

  function resetCalendarSelection() {
    calPickup = '';
    calReturn = '';
    const minParts = parseISO(earliestDay());
    calViewYear = minParts.year;
    calViewMonth = minParts.monthIndex;
  }

  function renderCalSummary() {
    const car = getCurrentCar();
    const pricing = liveVehiclePricing(car.id);
    const days = diffDays(calPickup, calReturn);

    if (calPickup) {
      els.calPickupVal.textContent = dayLabel(calPickup);
      els.calPickupVal.classList.remove('is-placeholder');
      els.calPickupSlot.dataset.active = 'false';
      els.calReturnSlot.dataset.active = calReturn ? 'false' : 'true';
      els.calReset.hidden = false;
    } else {
      els.calPickupVal.textContent = 'เลือกในปฏิทิน';
      els.calPickupVal.classList.add('is-placeholder');
      els.calPickupSlot.dataset.active = 'true';
      els.calReturnSlot.dataset.active = 'false';
      els.calReset.hidden = true;
    }

    if (calReturn && days > 0) {
      els.calReturnVal.textContent = dayLabel(calReturn);
      els.calReturnVal.classList.remove('is-placeholder');
      els.calDaysBadge.textContent = days + ' วัน';
      els.calDaysBadge.hidden = false;
    } else {
      els.calReturnVal.textContent = calPickup ? 'เลือกวันคืนในปฏิทิน' : 'เลือกหลังวันรับ';
      els.calReturnVal.classList.add('is-placeholder');
      els.calDaysBadge.hidden = true;
    }

    if (!calPickup) {
      els.calStep.textContent = pricing
        ? '1) แตะเลือกวันรับรถ (เวลา 09:00 น. ตามเวลาไทย · คิวยืนยันโดยร้าน)'
        : '1) เลือกวันรับรถที่ต้องการ เพื่อให้ร้านตรวจคิวว่างจริง';
      els.calEstimate.hidden = true;
      return;
    }

    if (!calReturn) {
      els.calStep.textContent = '2) แตะเลือกวันคืนรถ · รับรถ ' + dayLabel(calPickup);
      els.calEstimate.hidden = true;
      return;
    }

    els.calStep.textContent = `เลือกครบ ${days} วัน · ${dayLabel(calPickup)} ถึง ${dayLabel(calReturn)}`;
    if (pricing && pricing.dailyRate > 0) {
      if (rentalType === 'monthly' && pricing.monthlyRate > 0 && days >= 28) {
        els.calEstimate.textContent = `อัตรารายเดือน ${formatMoney(pricing.monthlyRate)} บาท/เดือน · เงินประกันและยอดสุทธิยืนยันโดยร้าน`;
      } else {
        const est = days * pricing.dailyRate;
        els.calEstimate.textContent = `ค่าเช่าเบื้องต้น ≈ ${formatMoney(est)} บาท (${formatMoney(pricing.dailyRate)} บาท/วัน) · เงินประกันและคิวยืนยันโดยร้าน`;
      }
      els.calEstimate.hidden = false;
    } else {
      els.calEstimate.textContent = 'กดไปต่อเพื่อส่งวันรับ–คืนให้ร้านยืนยันคิวและค่าเช่า';
      els.calEstimate.hidden = false;
    }
  }

  function renderQuickMonths(minDate) {
    const start = parseISO(minDate);
    const minTotal = start.year * 12 + start.monthIndex;
    const viewTotal = calViewYear * 12 + calViewMonth;
    const baseTotal = Math.min(minTotal, viewTotal);
    const count = Math.min(12, Math.max(MAX_QUICK_MONTHS, viewTotal - baseTotal + 3));

    els.calMonths.replaceChildren();
    for (let i = 0; i < count; i += 1) {
      const total = baseTotal + i;
      const target = { year: Math.floor(total / 12), monthIndex: ((total % 12) + 12) % 12 };
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'sf-cal-month-chip';
      chip.dataset.month = formatISO(target.year, target.monthIndex, 1).slice(0, 7);
      const active = target.year === calViewYear && target.monthIndex === calViewMonth;
      chip.setAttribute('aria-pressed', String(active));
      chip.setAttribute('aria-label', 'ดูเดือน' + monthLabel(target.year, target.monthIndex));
      chip.textContent = monthChipLabel(target.year, target.monthIndex);
      chip.addEventListener('click', () => {
        if (calLoading || active) return;
        calViewYear = target.year;
        calViewMonth = target.monthIndex;
        void renderCalendarMonth(false);
      });
      els.calMonths.append(chip);
    }
  }

  async function checkCalSlot(carId, isLive, start, end) {
    if (!isLive) return 'inquiry';
    const bridge = window.SafewayLine;
    if (!bridge || typeof bridge.availability !== 'function') return 'unknown';
    const key = `${carId}|${start}|${end}`;
    if (calCache.has(key)) return calCache.get(key);
    try {
      const result = await bridge.availability({
        startDate: start,
        endDate: end,
        pickupTime: CUTOFF_HOUR,
        returnTime: CUTOFF_HOUR,
      });
      if (!result?.ok || !Array.isArray(result.vehicles)) return 'unknown';
      const vehicle = result.vehicles.find((row) => row.id === carId && row.demo === false);
      const state = vehicle?.available === true ? 'free' : vehicle?.available === false ? 'busy' : 'unknown';
      if (state !== 'unknown') calCache.set(key, state);
      return state;
    } catch {
      return 'unknown';
    }
  }

  function updateCalRangeHighlights() {
    const today = todayIso();
    const shortByBase = { free: 'ว่าง', inquiry: 'ถามคิว', busy: 'ไม่ว่าง', unknown: 'เช็กไม่ได้' };
    const spokenByBase = {
      free: 'ว่าง กดเพื่อเลือกวันนี้',
      inquiry: 'ร้านยืนยันคิว กดเพื่อเลือกวันนี้',
      busy: 'ไม่ว่าง จองไม่ได้',
      unknown: 'เช็กคิวไม่ได้',
    };
    for (const button of els.calDays.querySelectorAll('.sf-cal-cell')) {
      const date = button.dataset.date;
      const base = button.dataset.base || button.dataset.state;
      const detail = button.querySelector('small');
      const todayWord = date === today ? 'วันนี้ ' : '';
      button.removeAttribute('data-in-range');
      if (calPickup && date === calPickup) {
        button.dataset.state = 'pickup';
        button.setAttribute('aria-pressed', 'true');
        if (detail) detail.textContent = 'วันรับ';
        button.setAttribute('aria-label', todayWord + dayLabel(date) + ' วันที่รับรถที่เลือก');
      } else if (calPickup && calReturn && date === calReturn) {
        button.dataset.state = 'return';
        button.setAttribute('aria-pressed', 'true');
        if (detail) detail.textContent = 'วันคืน';
        button.setAttribute('aria-label', todayWord + dayLabel(date) + ' วันที่คืนรถที่เลือก');
      } else if (calPickup && calReturn && date > calPickup && date < calReturn && shortByBase[base]) {
        button.dataset.state = base;
        button.dataset.inRange = 'true';
        button.removeAttribute('aria-pressed');
        if (detail) detail.textContent = shortByBase[base];
        button.setAttribute('aria-label', todayWord + dayLabel(date) + ' ' + spokenByBase[base] + ' อยู่ในช่วงที่เลือก');
      } else {
        button.removeAttribute('aria-pressed');
        if (shortByBase[base] && (!calPickup || date > calPickup)) {
          button.dataset.state = base;
          if (detail) detail.textContent = shortByBase[base];
          button.setAttribute('aria-label', todayWord + dayLabel(date) + ' ' + spokenByBase[base]);
        }
      }
    }
  }

  async function renderCalendarMonth(moveFocus = false) {
    const seq = ++calRequestSeq;
    const car = getCurrentCar();
    const bridge = window.SafewayLine;

    if (bridge && bridge.ready && typeof bridge.ready.then === 'function') {
      try {
        await bridge.ready;
      } catch {
        // Continue with fallback state
      }
      if (seq !== calRequestSeq || !isOpenState || viewMode !== 'calendar') return;
    }

    const pricing = liveVehiclePricing(car.id);
    const isLive = Boolean(pricing && pricing.isLive);
    els.calInquiryLegend.hidden = isLive;

    const minimum = calPickup ? addDays(calPickup, 1) : earliestDay();
    const minParts = parseISO(minimum);
    if (!calViewYear || calViewYear * 12 + calViewMonth < minParts.year * 12 + minParts.monthIndex) {
      calViewYear = minParts.year;
      calViewMonth = minParts.monthIndex;
    }

    const from = calPickup;
    const today = todayIso();
    const totalDays = daysInMonth(calViewYear, calViewMonth);
    const offset = mondayOffset(calViewYear, calViewMonth);

    els.calPrev.disabled = calViewYear * 12 + calViewMonth <= minParts.year * 12 + minParts.monthIndex;
    els.calPeriod.textContent = monthLabel(calViewYear, calViewMonth);
    els.calRetry.hidden = true;
    renderQuickMonths(minimum);
    renderCalSummary();
    renderActions();

    const dayList = [];
    for (let day = 1; day <= totalDays; day += 1) {
      dayList.push(formatISO(calViewYear, calViewMonth, day));
    }

    calLoading = true;
    els.calDays.setAttribute('aria-busy', 'true');
    els.calDays.replaceChildren();

    for (let i = 0; i < offset; i += 1) {
      const blank = document.createElement('span');
      blank.className = 'sf-cal-blank';
      blank.setAttribute('aria-hidden', 'true');
      els.calDays.append(blank);
    }

    const buttonMap = new Map();
    for (const date of dayList) {
      const d = Number(date.slice(-2));
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sf-cal-cell';
      button.dataset.date = date;
      const isToday = date === today;
      if (isToday) button.dataset.today = 'true';
      const isPickup = Boolean(from && date === from);
      const isPast = date < minimum;
      button.disabled = true;
      if (isPickup) {
        button.dataset.state = 'pickup';
        button.setAttribute('aria-pressed', 'true');
      } else if (isPast) {
        button.dataset.state = 'past';
      } else {
        button.dataset.state = 'loading';
      }
      button.setAttribute(
        'aria-label',
        (isToday ? 'วันนี้ ' : '') + dayLabel(date) + (isPickup ? ' วันที่รับรถที่เลือก' : isPast ? ' ผ่านแล้ว' : ' กำลังเช็กคิว')
      );
      const num = document.createElement('strong');
      num.textContent = String(d);
      const detail = document.createElement('small');
      detail.textContent = isPickup ? 'วันรับ' : isPast ? '' : '…';
      button.append(num, detail);
      els.calDays.append(button);
      buttonMap.set(date, { button, detail });
    }

    els.calStatus.textContent = isLive
      ? 'กำลังเช็กคิวเดือน' + monthLabel(calViewYear, calViewMonth) + '…'
      : '';

    const checkable = dayList.filter((date) => date >= minimum);
    const results = await Promise.all(
      checkable.map((date) => checkCalSlot(car.id, isLive, from || date, from ? date : addDays(date, 1)))
    );
    if (seq !== calRequestSeq) return;

    const statuses = {
      free: 'ว่าง',
      busy: 'ไม่ว่าง',
      unknown: 'เช็กไม่ได้',
      inquiry: 'ถามคิว',
    };
    const spoken = {
      free: 'ว่าง กดเพื่อเลือกวันนี้',
      busy: 'ไม่ว่าง จองไม่ได้',
      unknown: 'เช็กคิวไม่ได้',
      inquiry: 'ร้านยืนยันคิว กดเพื่อเลือกวันนี้',
    };

    for (const [index, state] of results.entries()) {
      const date = checkable[index];
      const entry = buttonMap.get(date);
      if (!entry) continue;
      const { button, detail } = entry;
      const selectable = state === 'free' || state === 'inquiry';
      const isPickupDate = Boolean(from && date === from);
      const isReturnDate = Boolean(from && calReturn && date === calReturn && selectable);
      const todayWord = date === today ? 'วันนี้ ' : '';
      button.disabled = isPickupDate ? true : !selectable;
      if (!selectable) button.setAttribute('aria-disabled', 'true');
      else button.removeAttribute('aria-disabled');

      if (isPickupDate) {
        button.dataset.state = 'pickup';
        button.setAttribute('aria-pressed', 'true');
        detail.textContent = 'วันรับ';
        button.setAttribute('aria-label', todayWord + dayLabel(date) + ' วันที่รับรถที่เลือก');
        continue;
      }

      button.dataset.state = state;
      button.dataset.base = state;
      button.removeAttribute('aria-pressed');
      detail.textContent = statuses[state];
      let spokenText = spoken[state];
      if (isReturnDate) {
        button.setAttribute('aria-pressed', 'true');
        button.dataset.state = 'return';
        detail.textContent = 'วันคืน';
        spokenText = 'วันที่คืนรถที่เลือก';
      } else if (from && calReturn && date > from && date < calReturn) {
        button.dataset.inRange = 'true';
      }
      button.setAttribute('aria-label', todayWord + dayLabel(date) + ' ' + spokenText);
    }

    calLoading = false;
    els.calDays.setAttribute('aria-busy', 'false');
    const canChoose = results.includes('free') || results.includes('inquiry');
    const incomplete = results.includes('unknown');
    els.calRetry.hidden = !incomplete;
    els.calStatus.textContent = !isLive
      ? 'คันนี้ยังไม่เชื่อมปฏิทินคิวสด กรุณาเลือกวันรับ–คืนเพื่อให้ร้านตรวจคิวว่างจริง'
      : incomplete
      ? 'เช็กคิวได้ไม่ครบ ลองโหลดอีกครั้งหรือทัก LINE ร้าน'
      : canChoose ? '' : 'เดือนนี้ไม่มีวันที่เลือกได้ ลองเลือกเดือนอื่นด้านบน';

    if (moveFocus && isOpenState && viewMode === 'calendar') {
      (els.calDays.querySelector('button:not(:disabled)') || els.calNext).focus({ preventScroll: true });
    }
  }

  function renderActions() {
    const car = getCurrentCar();
    const page = currentPage();
    const pricing = liveVehiclePricing(car.id);
    const days = diffDays(calPickup, calReturn);

    if (viewMode === 'calendar') {
      els.secondary.textContent = hasSpin(car) ? 'ดูรูปรถ 360°' : 'ดูรูปรถโชว์รูม';
      if (page === 'booking') {
        els.primary.textContent = days > 0 ? 'เลือกรุ่นนี้และใช้วันนี้' : 'เลือกรุ่นนี้';
      } else if (days > 0) {
        els.primary.textContent = pricing
          ? `ไปต่อเพื่อจองรถ (${days} วัน)`
          : `ไปต่อเพื่อสอบถามคิว (${days} วัน)`;
      } else {
        els.primary.textContent = 'จองรุ่นนี้เลย';
      }
      return;
    }

    if (page === 'booking') {
      els.secondary.textContent = 'ปิดหน้าต่าง';
      els.primary.textContent = 'เลือกรุ่นนี้';
    } else {
      els.secondary.textContent = 'เช็กวันว่างคันนี้';
      els.primary.textContent = 'จองรุ่นนี้เลย';
    }
  }

  function setViewMode(nextMode) {
    const normalized = nextMode === 'calendar' ? 'calendar' : 'stage';
    if (viewMode === normalized && isOpenState) return;
    if (normalized === 'calendar') {
      stopAutoSpin();
      endDrag();
      hideSpinCanvas();
      if (els.spinBadge) els.spinBadge.hidden = true;
      if (els.spinBar) els.spinBar.hidden = true;
    }
    viewMode = normalized;
    renderModeButtons();
    renderActions();
    if (viewMode === 'calendar') {
      if (!calViewYear) resetCalendarSelection();
      void renderCalendarMonth(false);
    } else {
      const car = getCurrentCar();
      if (hasSpin(car)) {
        preloadSpinFrames(car);
        if (!drawSpinCanvas(car, spinIndex)) hideSpinCanvas();
      } else {
        hideSpinCanvas();
      }
      renderSpinHud();
    }
  }

  function renderCarDetails(animateImage = false) {
    const car = getCurrentCar();
    const index = FLEET.findIndex((item) => item.id === car.id);
    const spinEnabled = hasSpin(car);

    els.counter.textContent = (index + 1) + ' / ' + FLEET.length;
    els.kicker.textContent = car.body + ' · ' + (car.fuel === 'ไฟฟ้า' ? 'ไฟฟ้า EV' : car.fuel);
    els.name.textContent = car.name;
    els.desc.textContent = car.desc;
    els.stageFuel.textContent = car.fuel === 'ไฟฟ้า' ? 'ไฟฟ้า EV' : car.fuel;
    els.stageBody.textContent = car.body;

    els.thumb.src = car.thumb;
    els.thumb.alt = car.name;
    els.thumb.classList.toggle('is-contain', Boolean(car.containThumb));

    const stageUrl = spinEnabled ? car.spinFrames[spinIndex] : car.stage;
    if (animateImage) {
      window.clearTimeout(switchTimer);
      els.stageImg.classList.add('is-switching');
      els.stageImg.src = stageUrl;
      els.stageImg.alt = car.name + ' บนแท่นโชว์รูม Safeway';
      switchTimer = window.setTimeout(() => {
        els.stageImg.classList.remove('is-switching');
      }, 90);
    } else {
      els.stageImg.classList.remove('is-switching');
      els.stageImg.src = stageUrl;
      els.stageImg.alt = car.name + ' บนแท่นโชว์รูม Safeway';
    }

    if (spinEnabled && viewMode === 'stage') {
      preloadSpinFrames(car);
      if (!drawSpinCanvas(car, spinIndex)) hideSpinCanvas();
    } else {
      hideSpinCanvas();
    }
    renderSpinHud();

    // Update active rail button
    for (const btn of els.models.children) {
      const active = btn.dataset.carId === car.id;
      btn.setAttribute('aria-pressed', String(active));
      if (active && isOpenState && typeof btn.scrollIntoView === 'function') {
        btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }

    // Live pricing from API config (no invented rates)
    const pricing = liveVehiclePricing(car.id);
    const isMonthly = rentalType === 'monthly' && pricing && pricing.monthlyRate > 0;
    const unitRate = pricing
      ? (isMonthly ? pricing.monthlyRate : pricing.dailyRate)
      : 0;
    const unitLabel = isMonthly ? 'บาท/เดือน' : 'บาท/วัน';

    if (unitRate > 0) {
      els.priceMain.innerHTML = `<strong>${formatMoney(unitRate)}</strong><span>${unitLabel}</span>`;
      els.priceSub.textContent = 'เช็กวันว่างจริงบนปฏิทินก่อนจอง · เงินประกันและคิวยืนยันโดยร้าน';
    } else {
      els.priceMain.innerHTML = '<strong>สอบถามราคากับร้าน</strong>';
      els.priceSub.textContent = 'กดเช็กวันว่างหรือจองต่อ เพื่อให้ร้านยืนยันคิว ค่าเช่า และเงินประกัน';
    }

    // Clean highlight badge on thumbnail
    if (spinEnabled) {
      els.queue.dataset.state = 'spin';
      els.queue.textContent = '↻ หมุนดู 360° ได้';
    } else {
      els.queue.dataset.state = 'idle';
      els.queue.textContent = 'เช็กวันว่างบนปฏิทิน';
    }

    els.detailLink.href = 'cars.html#' + car.anchor;
    els.lineLink.href = shopLineUrl(car);
    els.railLine.href = shopLineUrl(car);

    renderModeButtons();
    renderActions();
  }

  function selectCar(carId, animate = false) {
    stopAutoSpin();
    endDrag(false);
    currentId = resolveCarId(carId);
    spinIndex = 0;
    spinPos = 0;
    hasSpunOnce = false;
    hideSpinCanvas();
    resetCalendarSelection();
    renderCarDetails(animate);
    if (viewMode === 'calendar') {
      void renderCalendarMonth(false);
    }
  }

  function buildBookingUrl(car) {
    const params = new URLSearchParams({
      vehicle: car.id,
      model: car.name,
      calendar: '1',
    });
    if (rentalType === 'monthly' || rentalType === 'daily') {
      params.set('rental-type', rentalType);
    }
    const usePickup = calPickup && calReturn ? calPickup : carriedPickup;
    const useReturn = calPickup && calReturn ? calReturn : carriedReturn;
    if (usePickup) params.set('pickup', usePickup);
    if (useReturn) params.set('return', useReturn);
    const currentApi = new URLSearchParams(location.search).get('api');
    if (currentApi) params.set('api', currentApi);
    return 'booking.html?' + params.toString();
  }

  function handleSecondaryAction() {
    if (viewMode === 'calendar') {
      setViewMode('stage');
      return;
    }
    const page = currentPage();
    if (page === 'booking') {
      closeModal();
      return;
    }
    setViewMode('calendar');
  }

  function handlePrimaryAction() {
    const car = getCurrentCar();
    const page = currentPage();
    if (page === 'booking') {
      const detail = {
        vehicleId: car.id,
        rentalType,
      };
      if (calPickup && calReturn && diffDays(calPickup, calReturn) > 0) {
        detail.pickup = calPickup;
        detail.returnDate = calReturn;
      }
      document.dispatchEvent(new CustomEvent('safeway:showcase-apply', { detail }));
      closeModal();
      return;
    }
    window.location.href = buildBookingUrl(car);
  }

  function readInitialContext(options = {}) {
    const today = todayIso();
    let p = options.pickup || '';
    let r = options.returnDate || '';
    let type = options.rentalType || '';
    const page = currentPage();

    if (!p && page === 'home') {
      p = document.querySelector('#quick-pickup')?.value || '';
      r = document.querySelector('#quick-return')?.value || '';
    }
    if (page === 'booking') {
      const checked = document.querySelector('#inquiry input[name="rental-type"]:checked');
      if (!type && checked) type = checked.value;
    }

    carriedPickup = isIso(p) && p >= today ? p : '';
    const minRet = carriedPickup ? addDays(carriedPickup, 1) : addDays(today, 1);
    carriedReturn = isIso(r) && r >= minRet ? r : '';
    rentalType = type === 'monthly' ? 'monthly' : 'daily';
    renderRentalButtons();
  }

  function openModal(carId, options = {}) {
    createModal();
    stopAutoSpin();
    endDrag();
    lastTrigger = options.trigger || (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    currentId = resolveCarId(carId);
    if (currentPage() === 'cars' && canHandleCar(currentId)) {
      const legacyCalendar = document.querySelector('#car-calendar');
      if (legacyCalendar) legacyCalendar.hidden = true;
    }
    spinIndex = 0;
    spinPos = 0;
    hasSpunOnce = false;
    hideSpinCanvas();
    viewMode = options.mode === 'calendar' ? 'calendar' : 'stage';
    resetCalendarSelection();
    readInitialContext(options);

    isOpenState = true;
    backdrop.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    renderCarDetails(false);

    if (viewMode === 'calendar') {
      void renderCalendarMonth(false);
    }

    window.requestAnimationFrame(() => {
      if (!backdrop) return;
      backdrop.classList.add('is-open');
      void backdrop.offsetWidth;
      els.close?.focus({ preventScroll: true });
    });

    if (window.SafewayLine && window.SafewayLine.enabled && typeof window.SafewayLine.loadConfig === 'function') {
      void window.SafewayLine.loadConfig().then(() => {
        if (!isOpenState) return;
        renderCarDetails(false);
        if (viewMode === 'calendar') {
          renderCalSummary();
          renderActions();
        }
      });
    }
  }

  function closeModal() {
    if (!isOpenState || !backdrop) return;
    stopAutoSpin();
    endDrag();
    calRequestSeq += 1;
    calLoading = false;
    isOpenState = false;
    backdrop.classList.remove('is-open');
    document.documentElement.style.overflow = '';
    window.setTimeout(() => {
      if (!isOpenState && backdrop) backdrop.hidden = true;
    }, 220);
    if (lastTrigger && typeof lastTrigger.focus === 'function' && document.contains(lastTrigger)) {
      lastTrigger.focus({ preventScroll: true });
    }
  }

  function bindStorefrontTriggers() {
    const page = currentPage();

    // 1. Carousel cards on index.html and cars.html
    document.querySelectorAll('.drive-rail a').forEach((link) => {
      link.addEventListener('click', (event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        const hash = (link.getAttribute('href') || '').split('#')[1] || '';
        const carId = resolveCarId(hash || link.querySelector('h3')?.textContent);
        event.preventDefault();
        openModal(carId, { trigger: link, mode: 'stage' });
      });
    });

    // 2. Direct calendar links on index.html (e.g. "เช็กวันว่าง Yaris") open right inside the popup
    if (page === 'home') {
      document.querySelectorAll('a[href*="cars.html"][href*="#car-calendar"]').forEach((link) => {
        link.addEventListener('click', (event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
          try {
            const url = new URL(link.getAttribute('href'), window.location.href);
            const rawVehicle = url.searchParams.get('vehicle');
            if (rawVehicle && canHandleCar(rawVehicle)) {
              event.preventDefault();
              openModal(rawVehicle, { trigger: link, mode: 'calendar' });
            }
          } catch {
            // Fall back to regular navigation
          }
        });
      });
    }

    // 3. Fleet cards & availability buttons on cars.html
    if (page === 'cars') {
      document.querySelectorAll('.show-fleet-card').forEach((card) => {
        const carId = resolveCarId(card.id);
        const img = card.querySelector('.drive-detail');
        if (img) {
          img.tabIndex = 0;
          img.setAttribute('role', 'button');
          img.setAttribute('aria-label', 'เปิดดูโชว์รูม ' + (ID_TO_CAR.get(carId)?.name || ''));
          img.addEventListener('click', (event) => {
            event.preventDefault();
            openModal(carId, { trigger: img, mode: 'stage' });
          });
          img.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              openModal(carId, { trigger: img, mode: 'stage' });
            }
          });
        }
      });

      // Availability buttons ("ดูวันว่างของคันนี้") open the Luxury Showroom Popup directly in calendar mode
      document.addEventListener('click', (event) => {
        const link = event.target instanceof Element ? event.target.closest('[data-calendar-vehicle]') : null;
        if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        const rawId = link.getAttribute('data-calendar-vehicle');
        if (!canHandleCar(rawId)) return;
        event.preventDefault();
        openModal(rawId, { trigger: link, mode: 'calendar' });
      }, true);

      // Direct deep link: cars.html?vehicle=<id>#car-calendar
      const requestedCar = new URLSearchParams(location.search).get('vehicle');
      if (requestedCar && canHandleCar(requestedCar)) {
        openModal(requestedCar, { mode: 'calendar' });
      }
    }

    // 4. Dedicated showcase triggers on booking.html
    if (page === 'booking') {
      document.addEventListener('click', (event) => {
        const trigger = event.target instanceof Element ? event.target.closest('[data-open-showcase]') : null;
        if (!trigger) return;
        event.preventDefault();
        event.stopPropagation();
        const rawId = trigger.getAttribute('data-open-showcase')
          || document.querySelector('#selected-vehicle-id')?.value
          || FLEET[0].id;
        openModal(rawId, { trigger, mode: 'stage' });
      });
    }
  }

  window.SafewayShowcase = {
    open: openModal,
    close: closeModal,
    isOpen: () => isOpenState,
    canHandle: canHandleCar,
    getMode: () => viewMode,
    setMode: setViewMode,
    fleet: FLEET,
    setSpinFrame: (idx) => setSpinFrame(idx, { fromInteraction: true }),
    toggleAutoSpin,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindStorefrontTriggers, { once: true });
  } else {
    bindStorefrontTriggers();
  }
})();
