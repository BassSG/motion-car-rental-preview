/* Safeway Car Rentals · shared page behaviour (no external dependencies) */
(() => {
  const doc = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- Shared preview data store (Admin console <-> booking requests) ----------
  // Preview build: everything is kept in this browser's localStorage. There is no server,
  // LINE Login or multi-device sync yet. The shape is ready to move to a backend later.
  const SafewayStore = (() => {
    const DB_KEY = 'safeway-admin-db-v1';
    const ROLE_KEY = 'safeway-role';
    const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
    const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
    const BKK_OFFSET_MS = 7 * 3600000;
    const STATUS = {
      new: { label: 'รอตรวจ', tone: 'new' },
      pending: { label: 'กันคิวชั่วคราว', tone: 'pending' },
      confirmed: { label: 'ยืนยันแล้ว', tone: 'confirmed' },
      picked_up: { label: 'กำลังเช่า', tone: 'picked' },
      returned: { label: 'คืนรถแล้ว', tone: 'returned' },
      closed: { label: 'ปิดงาน', tone: 'returned' },
      cancelled: { label: 'ยกเลิกแล้ว', tone: 'cancelled' },
    };
    const SOURCES = {
      website: 'หน้าเว็บ',
      line: 'LINE',
      phone: 'โทรศัพท์',
      walkin: 'วอล์กอิน/ปากเปล่า',
      facebook: 'Facebook',
      other: 'อื่น ๆ',
    };
    const BLOCKING = ['pending', 'confirmed', 'picked_up'];
    const TRANSITIONS = {
      new: ['pending', 'confirmed', 'cancelled'],
      pending: ['new', 'confirmed', 'cancelled'],
      confirmed: ['picked_up', 'cancelled'],
      picked_up: ['returned'],
      returned: ['closed'],
      closed: [],
      cancelled: [],
    };
    let memoryDb = null;

    const shopCalendar = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });

    function todayIso() {
      return shopCalendar.format(new Date());
    }

    function nowIso() {
      return new Date().toISOString();
    }

    function isIso(value) {
      if (!ISO_RE.test(value || '')) return false;
      const date = new Date(value + 'T00:00:00Z');
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
    }

    function isTime(value) {
      return TIME_RE.test(String(value || ''));
    }

    function addDays(iso, amount) {
      const date = new Date(iso + 'T00:00:00Z');
      date.setUTCDate(date.getUTCDate() + amount);
      return date.toISOString().slice(0, 10);
    }

    function diffDays(fromIso, toIso) {
      return Math.round((Date.parse(toIso + 'T00:00:00Z') - Date.parse(fromIso + 'T00:00:00Z')) / 86400000);
    }

    // Bangkok is fixed UTC+07:00 (no DST), so date + local time maps to an exact instant.
    function toBangkokMs(dateIso, time) {
      if (!isIso(dateIso)) return NaN;
      const [y, m, d] = dateIso.split('-').map(Number);
      const safeTime = isTime(time) ? time : '00:00';
      const [hh, mm] = safeTime.split(':').map(Number);
      return Date.UTC(y, m - 1, d, hh, mm, 0, 0) - BKK_OFFSET_MS;
    }

    function msToBangkokParts(ms) {
      const iso = new Date(ms + BKK_OFFSET_MS).toISOString();
      return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
    }

    // Date ranges are half-open [pickup, return): the car is free again at the return time.
    // A same-day date-only request is treated as one occupied day so it never becomes "zero length".
    function normEnd(booking) {
      if (!booking || !isIso(booking.pickup)) return '';
      return booking.return && booking.return > booking.pickup ? booking.return : addDays(booking.pickup, 1);
    }

    function rentalDays(booking) {
      if (!booking || !isIso(booking.pickup)) return 1;
      return Math.max(1, diffDays(booking.pickup, normEnd(booking)));
    }

    function defaultUnits(booking) {
      const days = rentalDays(booking);
      return booking && booking.type === 'monthly' ? Math.max(1, Math.round(days / 30)) : days;
    }

    function bookingStartMs(booking) {
      if (!booking || !isIso(booking.pickup)) return NaN;
      return toBangkokMs(booking.pickup, isTime(booking.pickupTime) ? booking.pickupTime : '00:00');
    }

    function bookingEndMs(booking) {
      if (!booking || !isIso(booking.pickup)) return NaN;
      const returnIso = isIso(booking.return) ? booking.return : addDays(booking.pickup, 1);
      const start = bookingStartMs(booking);
      let end = toBangkokMs(returnIso, isTime(booking.returnTime) ? booking.returnTime : '00:00');
      if (!(end > start)) {
        if (returnIso <= booking.pickup) end = toBangkokMs(addDays(booking.pickup, 1), '00:00');
        else end = start;
      }
      return end;
    }

    function bookingInterval(booking) {
      const start = bookingStartMs(booking);
      const end = bookingEndMs(booking);
      if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
      return { start, end, valid: end > start };
    }

    function getBufferMinutes(db, booking) {
      if (booking && booking.bufferMinutes != null && Number.isFinite(Number(booking.bufferMinutes))) {
        return Math.max(0, Math.round(Number(booking.bufferMinutes)));
      }
      if (booking && booking.vehicleId && db && Array.isArray(db.vehicles)) {
        const vehicle = db.vehicles.find((v) => v.id === booking.vehicleId);
        if (vehicle && vehicle.bufferMinutes != null && Number.isFinite(Number(vehicle.bufferMinutes))) {
          return Math.max(0, Math.round(Number(vehicle.bufferMinutes)));
        }
      }
      const settings = db && db.settings ? db.settings : {};
      let raw = settings.bufferMinutes;
      if (!(Number(raw) > 0)) raw = settings.prepMinutes;
      if (!(Number(raw) > 0)) raw = settings.prepTimeMinutes;
      if (!(Number(raw) > 0)) raw = settings.buffer;
      return Math.max(0, Math.round(Number(raw) || 0));
    }

    function bufferedInterval(db, booking, nowMs) {
      const raw = bookingInterval(booking);
      if (!raw || !raw.valid) return null;
      const buffer = getBufferMinutes(db, booking) * 60000;
      let end = raw.end;
      if (booking && booking.status === 'picked_up' && !booking.actualReturnAt) {
        end = Math.max(end, nowMs == null ? Date.now() : nowMs);
      }
      return { start: raw.start, end: end + buffer, rawStart: raw.start, rawEnd: raw.end, buffer };
    }

    function validateBookingTimes(booking, opts) {
      const options = opts || {};
      const b = booking || {};
      if (!isIso(b.pickup) || !isIso(b.return)) return 'กรุณาเลือกวันรับรถและวันคืนรถให้ครบ';
      if ((b.pickupTime && !isTime(b.pickupTime)) || (b.returnTime && !isTime(b.returnTime))) return 'รูปแบบเวลารับ–คืนรถไม่ถูกต้อง (HH:MM)';
      if (options.requireTimes && (!isTime(b.pickupTime) || !isTime(b.returnTime))) return 'กรุณาระบุเวลารับรถและเวลาคืนรถ (เวลาไทย) ก่อนดำเนินการ';
      const today = todayIso();
      if (options.checkPast !== false && b.pickup < today) return `วันที่รับรถย้อนหลังไม่ได้ (วันนี้ ${today})`;
      if (b.return < b.pickup) return 'วันคืนรถต้องไม่ก่อนวันรับรถ';
      if (b.return === b.pickup) {
        if (isTime(b.pickupTime) && isTime(b.returnTime) && b.returnTime <= b.pickupTime) {
          return 'เวลาคืนรถต้องหลังจากเวลารับรถเมื่อรับและคืนวันเดียวกัน';
        }
        if (isTime(b.pickupTime) !== isTime(b.returnTime) && !options.allowHalfTime) {
          const start = bookingStartMs(b);
          const end = bookingEndMs(b);
          if (!(end > start)) return 'ช่วงเวลาเช่าต้องมากกว่า 0 นาที';
        }
      }
      const raw = bookingInterval(b);
      if (!raw || !raw.valid) return 'ช่วงเวลาเช่าต้องมากกว่า 0 นาที';
      if (options.checkEndNotPast) {
        const endMs = options.endMs != null ? options.endMs : raw.end;
        if (endMs <= Date.now()) return 'ช่วงเวลาเช่านี้ผ่านมาแล้ว กรุณาเลือกวันและเวลาใหม่';
      }
      return '';
    }

    function canTransition(from, to) {
      if (!from || !to) return false;
      if (from === to) return true;
      return (TRANSITIONS[from] || []).includes(to);
    }

    function round2(value) {
      return Math.round((Number(value) || 0) * 100) / 100;
    }

    function paymentList(booking) {
      if (!booking) return [];
      if (Array.isArray(booking.payments)) return booking.payments;
      const amount = Math.max(0, Number(booking.paidAmount) || 0);
      return amount > 0 ? [{ id: 'legacy', at: booking.createdAt || booking.updatedAt || '', amount, method: booking.paymentMethod || '', note: booking.paymentNote || '', kind: 'rent' }] : [];
    }

    function calcTotals(booking) {
      const b = booking || {};
      const units = Math.max(1, Number(b.billingUnits) || defaultUnits(b));
      const rate = Math.max(0, Number(b.rate) || 0);
      const rent = round2(rate * units);
      const delivery = Math.max(0, Number(b.deliveryFee) || 0);
      const discount = Math.max(0, Number(b.discount) || 0);
      const total = round2(Math.max(0, rent + delivery - discount));
      const paidList = paymentList(b);
      const paid = round2(paidList.reduce((sum, p) => sum + Math.max(0, Number(p.amount) || 0), 0));
      const balance = round2(Math.max(0, total - paid));
      const deposit = Math.max(0, Number(b.depositAmount) || 0);
      const depositReturned = b.depositStatus === 'returned'
        ? Math.min(deposit, round2((Array.isArray(b.depositRefunds) ? b.depositRefunds : []).reduce((sum, r) => sum + Math.max(0, Number(r.amount) || 0), 0)) || (deposit > 0 ? deposit : 0))
        : 0;
      return { units, rate, rent, delivery, discount, total, paid, balance, deposit, depositReturned };
    }

    function paymentState(booking) {
      const t = calcTotals(booking);
      if (t.total <= 0) return 'none';
      if (t.balance <= 0) return 'paid';
      if (t.paid > 0) return 'partial';
      return 'unpaid';
    }

    function formatAmount(value) {
      const n = round2(Number(value) || 0);
      const hasFraction = Math.abs(n - Math.round(n)) > 1e-9;
      return n.toFixed(hasFraction ? 2 : 0);
    }

    function money(value) {
      const n = round2(Number(value) || 0);
      const hasFraction = Math.abs(n - Math.round(n)) > 1e-9;
      return n.toLocaleString('en-US', { minimumFractionDigits: hasFraction ? 2 : 0, maximumFractionDigits: 2 });
    }

    /* ---------- Destination provinces + per-province price multipliers ---------- */
    // Mirrors worker/src/provinces.js: Bangkok + 5 vicinity provinces share one rate;
    // every upcountry province has its own editable multiplier.
    const PROVINCE_ZONE_LABELS = Object.freeze({
      bangkok_vicinity: 'กรุงเทพฯ และปริมณฑล (ราคาเดียวกัน)',
      upcountry: 'ต่างจังหวัด (ราคาตามจังหวัด)',
    });
    const PROVINCE_REGION_LABELS = Object.freeze({
      central: 'ภาคกลาง',
      east: 'ภาคตะวันออก',
      west: 'ภาคตะวันตก',
      northeast: 'ภาคตะวันออกเฉียงเหนือ',
      north: 'ภาคเหนือ',
      south: 'ภาคใต้',
    });
    const PROVINCE_REGION_DEFAULT_MULTIPLIER = Object.freeze({
      central: 1.15,
      east: 1.2,
      west: 1.25,
      northeast: 1.35,
      north: 1.45,
      south: 1.55,
    });
    const PROVINCE_RAW = [
      ['bangkok', 'กรุงเทพมหานคร', 'vicinity', 'central'],
      ['nonthaburi', 'นนทบุรี', 'vicinity', 'central'],
      ['pathumthani', 'ปทุมธานี', 'vicinity', 'central'],
      ['samutprakan', 'สมุทรปราการ', 'vicinity', 'central'],
      ['samutsakhon', 'สมุทรสาคร', 'vicinity', 'central'],
      ['nakhonpathom', 'นครปฐม', 'vicinity', 'central'],
      ['ayutthaya', 'พระนครศรีอยุธยา', 'upcountry', 'central'],
      ['angthong', 'อ่างทอง', 'upcountry', 'central'],
      ['singburi', 'สิงห์บุรี', 'upcountry', 'central'],
      ['chainat', 'ชัยนาท', 'upcountry', 'central'],
      ['saraburi', 'สระบุรี', 'upcountry', 'central'],
      ['lopburi', 'ลพบุรี', 'upcountry', 'central'],
      ['suphanburi', 'สุพรรณบุรี', 'upcountry', 'central'],
      ['samutsongkhram', 'สมุทรสงคราม', 'upcountry', 'central'],
      ['uthaithani', 'อุทัยธานี', 'upcountry', 'central'],
      ['nakhonsawan', 'นครสวรรค์', 'upcountry', 'central'],
      ['kamphaengphet', 'กำแพงเพชร', 'upcountry', 'central'],
      ['phichit', 'พิจิตร', 'upcountry', 'central'],
      ['phitsanulok', 'พิษณุโลก', 'upcountry', 'central'],
      ['sukhothai', 'สุโขทัย', 'upcountry', 'central'],
      ['phetchabun', 'เพชรบูรณ์', 'upcountry', 'central'],
      ['nakhonnayok', 'นครนายก', 'upcountry', 'east'],
      ['prachinburi', 'ปราจีนบุรี', 'upcountry', 'east'],
      ['chachoengsao', 'ฉะเชิงเทรา', 'upcountry', 'east'],
      ['chonburi', 'ชลบุรี', 'upcountry', 'east'],
      ['rayong', 'ระยอง', 'upcountry', 'east'],
      ['chanthaburi', 'จันทบุรี', 'upcountry', 'east'],
      ['trat', 'ตราด', 'upcountry', 'east'],
      ['sakaeo', 'สระแก้ว', 'upcountry', 'east'],
      ['kanchanaburi', 'กาญจนบุรี', 'upcountry', 'west'],
      ['ratchaburi', 'ราชบุรี', 'upcountry', 'west'],
      ['phetchaburi', 'เพชรบุรี', 'upcountry', 'west'],
      ['prachuapkhirikhan', 'ประจวบคีรีขันธ์', 'upcountry', 'west'],
      ['tak', 'ตาก', 'upcountry', 'west'],
      ['nakhonratchasima', 'นครราชสีมา', 'upcountry', 'northeast'],
      ['buriram', 'บุรีรัมย์', 'upcountry', 'northeast'],
      ['surin', 'สุรินทร์', 'upcountry', 'northeast'],
      ['sisaket', 'ศรีสะเกษ', 'upcountry', 'northeast'],
      ['ubonratchathani', 'อุบลราชธานี', 'upcountry', 'northeast'],
      ['yasothon', 'ยโสธร', 'upcountry', 'northeast'],
      ['amnatcharoen', 'อำนาจเจริญ', 'upcountry', 'northeast'],
      ['khonkaen', 'ขอนแก่น', 'upcountry', 'northeast'],
      ['udonthani', 'อุดรธานี', 'upcountry', 'northeast'],
      ['loei', 'เลย', 'upcountry', 'northeast'],
      ['nongbualamphu', 'หนองบัวลำภู', 'upcountry', 'northeast'],
      ['nongkhai', 'หนองคาย', 'upcountry', 'northeast'],
      ['buengkan', 'บึงกาฬ', 'upcountry', 'northeast'],
      ['sakonnakhon', 'สกลนคร', 'upcountry', 'northeast'],
      ['nakhonphanom', 'นครพนม', 'upcountry', 'northeast'],
      ['mukdahan', 'มุกดาหาร', 'upcountry', 'northeast'],
      ['mahasarakham', 'มหาสารคาม', 'upcountry', 'northeast'],
      ['roiet', 'ร้อยเอ็ด', 'upcountry', 'northeast'],
      ['kalasin', 'กาฬสินธุ์', 'upcountry', 'northeast'],
      ['chaiyaphum', 'ชัยภูมิ', 'upcountry', 'northeast'],
      ['chiangmai', 'เชียงใหม่', 'upcountry', 'north'],
      ['lamphun', 'ลำพูน', 'upcountry', 'north'],
      ['lampang', 'ลำปาง', 'upcountry', 'north'],
      ['uttaradit', 'อุตรดิตถ์', 'upcountry', 'north'],
      ['phrae', 'แพร่', 'upcountry', 'north'],
      ['nan', 'น่าน', 'upcountry', 'north'],
      ['phayao', 'พะเยา', 'upcountry', 'north'],
      ['chiangrai', 'เชียงราย', 'upcountry', 'north'],
      ['maehongson', 'แม่ฮ่องสอน', 'upcountry', 'north'],
      ['chumphon', 'ชุมพร', 'upcountry', 'south'],
      ['ranong', 'ระนอง', 'upcountry', 'south'],
      ['suratthani', 'สุราษฎร์ธานี', 'upcountry', 'south'],
      ['phangnga', 'พังงา', 'upcountry', 'south'],
      ['phuket', 'ภูเก็ต', 'upcountry', 'south'],
      ['krabi', 'กระบี่', 'upcountry', 'south'],
      ['nakhonsithammarat', 'นครศรีธรรมราช', 'upcountry', 'south'],
      ['trang', 'ตรัง', 'upcountry', 'south'],
      ['phatthalung', 'พัทลุง', 'upcountry', 'south'],
      ['satun', 'สตูล', 'upcountry', 'south'],
      ['songkhla', 'สงขลา', 'upcountry', 'south'],
      ['pattani', 'ปัตตานี', 'upcountry', 'south'],
      ['yala', 'ยะลา', 'upcountry', 'south'],
      ['narathiwat', 'นราธิวาส', 'upcountry', 'south'],
    ];
    const PROVINCES = Object.freeze(PROVINCE_RAW.map(([code, name, zoneKind, region]) => {
      const zone = zoneKind === 'vicinity' ? 'bangkok_vicinity' : 'upcountry';
      return Object.freeze({
        code,
        name,
        zone,
        zoneLabel: PROVINCE_ZONE_LABELS[zone],
        region,
        regionLabel: PROVINCE_REGION_LABELS[region],
        defaultMultiplier: zone === 'bangkok_vicinity' ? 1 : PROVINCE_REGION_DEFAULT_MULTIPLIER[region],
      });
    }));
    const PROVINCE_MAP = Object.freeze(Object.fromEntries(PROVINCES.map((p) => [p.code, p])));
    const VICINITY_CODES = Object.freeze(PROVINCES.filter((p) => p.zone === 'bangkok_vicinity').map((p) => p.code));
    const UPCOUNTRY_CODES = Object.freeze(PROVINCES.filter((p) => p.zone === 'upcountry').map((p) => p.code));
    const PROVINCE_ALIASES = (() => {
      const map = new Map();
      PROVINCES.forEach((p) => {
        map.set(p.code.toLowerCase(), p.code);
        map.set(p.code.toLowerCase().replace(/[^a-z0-9]/g, ''), p.code);
        map.set(p.name.replace(/\s+/g, ''), p.code);
      });
      const extra = {
        bangkok: 'bangkok', krungthep: 'bangkok', bkk: 'bangkok', pattaya: 'chonburi',
        korat: 'nakhonratchasima', huahin: 'prachuapkhirikhan', phranakhonsiayutthaya: 'ayutthaya',
        'กรุงเทพฯ': 'bangkok', 'กรุงเทพ': 'bangkok', 'กทม': 'bangkok', 'กทม.': 'bangkok',
        'อยุธยา': 'ayutthaya', 'โคราช': 'nakhonratchasima', 'พัทยา': 'chonburi', 'หัวหิน': 'prachuapkhirikhan',
      };
      Object.entries(extra).forEach(([alias, code]) => { if (PROVINCE_MAP[code]) map.set(alias, code); });
      return map;
    })();

    function normalizeProvinceCode(value) {
      const raw = String(value == null ? '' : value).trim();
      if (!raw) return '';
      if (PROVINCE_MAP[raw]) return raw;
      const lower = raw.toLowerCase();
      if (PROVINCE_ALIASES.has(lower)) return PROVINCE_ALIASES.get(lower);
      const compact = lower.replace(/[^a-z0-9]/g, '');
      if (compact && PROVINCE_ALIASES.has(compact)) return PROVINCE_ALIASES.get(compact);
      const thaiCompact = raw.replace(/\s+/g, '');
      if (PROVINCE_ALIASES.has(thaiCompact)) return PROVINCE_ALIASES.get(thaiCompact);
      return '';
    }

    function provinceInfo(value) {
      const code = normalizeProvinceCode(value);
      return code ? PROVINCE_MAP[code] : null;
    }

    function defaultProvincePricing() {
      const out = {};
      PROVINCES.forEach((p) => { out[p.code] = p.defaultMultiplier; });
      return out;
    }

    function normalizeProvinceMultiplier(value, fallback) {
      if (value === undefined || value === null || value === '') return fallback;
      const n = Number(value);
      if (!Number.isFinite(n) || n < 0.1 || n > 10) return fallback;
      return round2(n);
    }

    function normalizeProvincePricing(raw) {
      let source = raw;
      if (typeof source === 'string') {
        try { source = JSON.parse(source); } catch (error) { source = null; }
      }
      const out = defaultProvincePricing();
      if (!source || typeof source !== 'object' || Array.isArray(source)) return out;
      let vicinity = null;
      const candidates = [source.bangkok_vicinity, source.bangkok].concat(VICINITY_CODES.map((c) => source[c]));
      for (let i = 0; i < candidates.length; i += 1) {
        const n = normalizeProvinceMultiplier(candidates[i], null);
        if (n !== null) { vicinity = n; break; }
      }
      VICINITY_CODES.forEach((code) => { if (vicinity !== null) out[code] = vicinity; });
      UPCOUNTRY_CODES.forEach((code) => {
        const n = normalizeProvinceMultiplier(source[code], null);
        if (n !== null) out[code] = n;
      });
      return out;
    }

    function validateProvincePricingInput(raw) {
      let source = raw;
      if (typeof source === 'string') {
        try { source = JSON.parse(source); } catch (error) { return { ok: false, error: 'ข้อมูลราคาตามจังหวัดไม่ใช่ JSON ที่ถูกต้อง' }; }
      }
      if (!source || typeof source !== 'object' || Array.isArray(source)) return { ok: false, error: 'ข้อมูลราคาตามจังหวัดไม่ถูกต้อง' };
      const out = defaultProvincePricing();
      let vicinity = null;
      const entries = Object.entries(source);
      for (let i = 0; i < entries.length; i += 1) {
        const key = String(entries[i][0] || '').trim();
        const rawValue = entries[i][1];
        if (key === 'bangkok_vicinity') {
          const n = Number(rawValue);
          if (!Number.isFinite(n) || n < 0.1 || n > 10) return { ok: false, error: 'ตัวคูณราคาของกรุงเทพฯ และปริมณฑลต้องอยู่ระหว่าง 0.10 ถึง 10.00' };
          vicinity = round2(n);
          continue;
        }
        const code = normalizeProvinceCode(key);
        if (!code) return { ok: false, error: 'ไม่รู้จักจังหวัดรหัส "' + key + '"' };
        const n = Number(rawValue);
        if (!Number.isFinite(n) || n < 0.1 || n > 10) return { ok: false, error: 'ตัวคูณราคาของ ' + PROVINCE_MAP[code].name + ' ต้องอยู่ระหว่าง 0.10 ถึง 10.00' };
        const rounded = round2(n);
        if (PROVINCE_MAP[code].zone === 'bangkok_vicinity') {
          if (vicinity === null) vicinity = rounded;
        } else {
          out[code] = rounded;
        }
      }
      if (vicinity !== null) VICINITY_CODES.forEach((code) => { out[code] = vicinity; });
      return { ok: true, pricing: out };
    }

    function provinceMultiplierFor(pricing, provinceValue) {
      const code = normalizeProvinceCode(provinceValue);
      if (!code) return 1;
      return normalizeProvincePricing(pricing)[code];
    }

    function provinceRate(baseRate, provinceValue, pricing) {
      const base = Number(baseRate);
      if (!Number.isFinite(base) || base <= 0) return 0;
      return round2(base * provinceMultiplierFor(pricing, provinceValue));
    }

    function listProvinces(pricing) {
      const normalized = normalizeProvincePricing(pricing);
      return PROVINCES.map((p) => Object.assign({}, p, { multiplier: normalized[p.code] }));
    }

    function defaultSettings() {
      return {
        shopName: 'Safeway Car Rentals',
        phone: '081 619 9245',
        lineId: '@safeway789',
        facebook: 'https://www.facebook.com/SafewayCarRentals/',
        address: '',
        paymentNote: '',
        adminName: 'ผู้ดูแลร้าน',
        defaultDeposit: 0,
        bufferMinutes: 0,
        prepMinutes: 0,
        holdMinutes: 30,
        contractTerms: [
          '1. ผู้เช่าตรวจสภาพรถและอุปกรณ์ก่อนรับรถ และต้องส่งคืนในสภาพเดิมตามที่รับไป',
          '2. ใช้รถเพื่อการเดินทางตามวัตถุประสงค์เท่านั้น ห้ามนำรถไปจำนำ ขาย ต่อ หรือใช้ในกิจการผิดกฎหมาย',
          '3. ผู้เช่าต้องถือใบขับขี่ที่ยังใช้ได้ และปฏิบัติตามกฎจราจรระหว่างเช่า',
          '4. คืนรถช้ากว่ากำหนดคิดค่าเช่าเพิ่มตามอัตรารายวัน และค่าปรับตามที่ร้านแจ้ง',
          '5. ความรับผิดชอบต่อความเสียหายหรืออุบัติเหตุเป็นไปตามเงื่อนไขที่ร้านแจ้งและตกลงกับผู้เช่าก่อนรับรถ',
          '6. เงินประกันจะคืนให้เมื่อคืนรถครบถ้วนและไม่มีค่าเสียหายหรือค่าปรับค้างชำระ',
        ].join('\n'),
        invoiceNote: 'ขอบคุณที่ใช้บริการ Safeway Car Rentals · สอบถามหรือแจ้งโอนเงินได้ที่ LINE @safeway789 หรือโทร 081 619 9245',
        provincePricing: defaultProvincePricing(),
      };
    }

    function defaultVehicles() {
      return [
        {
          id: 'v-yaris',
          name: 'Toyota Yaris Ativ Premium',
          short: 'Yaris Ativ',
          color: 'สีเงิน',
          plate: '',
          dailyRate: 1500,
          monthlyRate: 0,
          status: 'ready',
          imageUrl: 'assets/safeway-yaris-ativ.jpg',
          closures: [],
          sourceNote: 'โพสต์ร้าน 15 พ.ย. 2569 · ราคาที่ร้านระบุ 1,500 บาท/วัน',
          demo: false,
        },
        {
          id: 'v-demo-2',
          name: 'Honda City Hatchback RS (ตัวอย่าง)',
          short: 'City Hatchback',
          color: 'สีเทา',
          plate: '',
          dailyRate: 1200,
          monthlyRate: 0,
          status: 'ready',
          imageUrl: '',
          closures: [],
          sourceNote: 'ข้อมูลตัวอย่างสำหรับสาธิตตัวเลือกรถ — แก้ไขหรือลบได้ในแท็บรถในร้าน',
          demo: true,
        },
        {
          id: 'v-demo-3',
          name: 'Toyota Corolla Cross Hybrid (ตัวอย่าง)',
          short: 'Corolla Cross',
          color: 'สีขาว',
          plate: '',
          dailyRate: 2200,
          monthlyRate: 0,
          status: 'ready',
          imageUrl: '',
          closures: [],
          sourceNote: 'ข้อมูลตัวอย่างสำหรับสาธิตตัวเลือกรถ — แก้ไขหรือลบได้ในแท็บรถในร้าน',
          demo: true,
        },
        {
          id: 'v-demo-4',
          name: 'Honda HR-V e:HEV (ตัวอย่าง)',
          short: 'HR-V e:HEV',
          color: 'สีดำ',
          plate: '',
          dailyRate: 2400,
          monthlyRate: 0,
          status: 'ready',
          imageUrl: '',
          closures: [],
          sourceNote: 'ข้อมูลตัวอย่างสำหรับสาธิตตัวเลือกรถ — แก้ไขหรือลบได้ในแท็บรถในร้าน',
          demo: true,
        },
      ];
    }

    function emptyDb() {
      const stamp = nowIso();
      return {
        version: 1,
        createdAt: stamp,
        updatedAt: stamp,
        seq: { booking: 0 },
        vehicles: defaultVehicles(),
        bookings: [],
        settings: defaultSettings(),
        activity: [],
      };
    }

    function nextNumbers(db) {
      const year = Number(todayIso().slice(0, 4)) + 543;
      db.seq = db.seq && typeof db.seq === 'object' ? db.seq : { booking: 0 };
      db.seq.booking = (Number(db.seq.booking) || 0) + 1;
      const serial = String(db.seq.booking).padStart(4, '0');
      return { ref: `BK-${year}-${serial}`, invoiceNo: `INV-${year}-${serial}`, contractNo: `CT-${year}-${serial}` };
    }

    function logActivity(db, entry) {
      if (!Array.isArray(db.activity)) db.activity = [];
      db.activity.unshift({ at: entry.at || nowIso(), type: entry.type || 'note', label: entry.label || '', bookingId: entry.bookingId || '' });
      if (db.activity.length > 120) db.activity.length = 120;
    }

    function sanitizeCustomer(raw) {
      const c = raw && typeof raw === 'object' ? raw : {};
      return {
        name: String(c.name || '').trim().slice(0, 120),
        phone: String(c.phone || '').trim().slice(0, 40),
        lineId: String(c.lineId || '').trim().slice(0, 60),
        email: String(c.email || '').trim().slice(0, 120),
        address: String(c.address || '').trim().slice(0, 200),
      };
    }

    function stripSensitiveHtml(html) {
      return String(html || '')
        .replace(/<br>\s*เลขบัตรประชาชน\s*:[^<]*?(?=<\/p>)/g, '')
        .replace(/เลขบัตรประชาชน\s*:[^<·]*/g, '')
        .replace(/ใบขับขี่(?:เลขที่)?\s*:[^<·]*/g, '')
        .replace(/·\s*·/g, '·')
        .replace(/·\s*<\/p>/g, '</p>');
    }

    function sanitizePayment(p, idx) {
      const amount = Math.max(0, Number(p && p.amount) || 0);
      if (!(amount > 0)) return null;
      return {
        id: String((p && p.id) || `pay-${idx}`),
        at: String((p && p.at) || nowIso()),
        amount: round2(amount),
        method: String((p && p.method) || ''),
        note: String((p && p.note) || '').slice(0, 200),
        kind: 'rent',
      };
    }

    function sanitizeRefund(r, idx) {
      const amount = Math.max(0, Number(r && r.amount) || 0);
      if (!(amount > 0)) return null;
      return {
        id: String((r && r.id) || `refund-${idx}`),
        at: String((r && r.at) || nowIso()),
        amount: round2(amount),
        note: String((r && r.note) || '').slice(0, 200),
      };
    }

    function sanitizeDocVersion(v, type) {
      if (!v || typeof v !== 'object') return null;
      const copy = Object.assign({}, v);
      copy.type = type;
      copy.docNo = String(copy.docNo || '');
      copy.version = Math.max(1, Number(copy.version) || 1);
      copy.issuedAt = String(copy.issuedAt || nowIso());
      copy.reason = String(copy.reason || '');
      copy.html = stripSensitiveHtml(copy.html || '');
      if (copy.snapshot && typeof copy.snapshot === 'object') {
        const snap = Object.assign({}, copy.snapshot);
        if (snap.booking) snap.booking = Object.assign({}, snap.booking, { customer: sanitizeCustomer(snap.booking.customer) });
        if (snap.settings) snap.settings = Object.assign({}, snap.settings);
        if (snap.vehicle) snap.vehicle = Object.assign({}, snap.vehicle);
        copy.snapshot = snap;
      }
      return copy;
    }

    function normalizeBooking(raw) {
      const b = Object.assign({}, raw || {});
      b.id = String(b.id || `b-${Math.random().toString(36).slice(2, 10)}`);
      b.ref = String(b.ref || '');
      b.invoiceNo = String(b.invoiceNo || '');
      b.contractNo = String(b.contractNo || '');
      b.source = SOURCES[b.source] ? b.source : 'website';
      b.status = STATUS[b.status] ? b.status : 'new';
      b.type = b.type === 'monthly' ? 'monthly' : 'daily';
      b.pickup = isIso(b.pickup) ? b.pickup : '';
      b.return = isIso(b.return) ? b.return : '';
      b.pickupTime = isTime(b.pickupTime) ? b.pickupTime : '';
      b.returnTime = isTime(b.returnTime) ? b.returnTime : '';
      b.vehicleId = String(b.vehicleId || '');
      b.preferredModel = String(b.preferredModel || '').slice(0, 160);
      b.billingUnits = b.billingUnits == null || b.billingUnits === '' ? null : Math.max(1, Math.round(Number(b.billingUnits) || 1));
      b.rate = Math.max(0, Number(b.rate) || 0);
      b.deliveryFee = Math.max(0, Number(b.deliveryFee) || 0);
      b.discount = Math.max(0, Number(b.discount) || 0);
      b.depositAmount = Math.max(0, Number(b.depositAmount) || 0);
      b.depositStatus = ['none', 'held', 'returned'].includes(b.depositStatus) ? b.depositStatus : 'none';
      if (b.depositAmount <= 0) b.depositStatus = 'none';
      b.customer = sanitizeCustomer(b.customer);
      const destinationCode = normalizeProvinceCode(b.destinationProvince || '') || normalizeProvinceCode(b.destinationProvinceName || '');
      const destinationInfo = destinationCode ? PROVINCE_MAP[destinationCode] : null;
      b.destinationProvince = destinationCode || '';
      b.destinationProvinceName = String(b.destinationProvinceName || (destinationInfo ? destinationInfo.name : '') || '').slice(0, 80);
      b.destinationZone = destinationInfo ? destinationInfo.zone : '';
      b.destinationZoneLabel = destinationInfo ? destinationInfo.zoneLabel : '';
      const storedMultiplier = Number(b.provinceMultiplier);
      b.provinceMultiplier = Number.isFinite(storedMultiplier) && storedMultiplier > 0 ? round2(storedMultiplier) : 1;
      b.customerNote = String(b.customerNote || '').slice(0, 500);
      b.adminNote = String(b.adminNote || '').slice(0, 500);
      b.cancelReason = String(b.cancelReason || '');
      b.message = String(b.message || '').slice(0, 3000);
      b.paymentMethod = String(b.paymentMethod || '');
      b.paymentNote = String(b.paymentNote || '').slice(0, 200);
      b.history = Array.isArray(b.history) ? b.history.filter((h) => h && typeof h === 'object').map((h) => ({ at: String(h.at || ''), type: String(h.type || 'note'), label: String(h.label || '') })) : [];
      b.createdAt = String(b.createdAt || nowIso());
      b.updatedAt = String(b.updatedAt || b.createdAt);
      b.demo = Boolean(b.demo);
      b.holdExpiresAt = b.holdExpiresAt ? String(b.holdExpiresAt) : '';
      b.actualPickupAt = b.actualPickupAt ? String(b.actualPickupAt) : '';
      b.actualReturnAt = b.actualReturnAt ? String(b.actualReturnAt) : '';

      // Payments: migrate a legacy single paidAmount into one immutable installment entry.
      if (Array.isArray(raw && raw.payments)) {
        b.payments = raw.payments.map(sanitizePayment).filter(Boolean);
      } else {
        const legacyAmount = Math.max(0, Number(raw && raw.paidAmount) || 0);
        b.payments = legacyAmount > 0 ? [{
          id: `legacy-${b.id}`,
          at: b.updatedAt || b.createdAt,
          amount: round2(legacyAmount),
          method: b.paymentMethod || '',
          note: b.paymentNote || '',
          kind: 'rent',
        }] : [];
      }
      b.paidAmount = round2(b.payments.reduce((sum, p) => sum + p.amount, 0));

      // Deposit refunds: one record per returned deposit, derived total is never double counted.
      if (Array.isArray(raw && raw.depositRefunds)) {
        b.depositRefunds = raw.depositRefunds.map(sanitizeRefund).filter(Boolean);
      } else {
        b.depositRefunds = [];
        if (b.depositStatus === 'returned' && b.depositAmount > 0) {
          b.depositRefunds.push({ id: `legacy-refund-${b.id}`, at: b.actualReturnAt || b.updatedAt || b.createdAt, amount: round2(b.depositAmount), note: 'คืนเงินประกัน (ย้ายจากข้อมูลเดิม)' });
        }
      }
      if (b.depositStatus === 'returned' && b.depositAmount > 0 && !b.depositRefunds.length) {
        b.depositRefunds.push({ id: `refund-${b.id}`, at: b.actualReturnAt || b.updatedAt || b.createdAt, amount: round2(b.depositAmount), note: 'คืนเงินประกัน' });
      }

      // Document versions: immutable snapshots indexed by booking + type.
      const docs = raw && raw.docs && typeof raw.docs === 'object' ? raw.docs : {};
      const versions = docs.versions && typeof docs.versions === 'object' ? docs.versions : {};
      const invVersions = (Array.isArray(versions.invoice) ? versions.invoice : []).map((v) => sanitizeDocVersion(v, 'invoice')).filter(Boolean);
      const conVersions = (Array.isArray(versions.contract) ? versions.contract : []).map((v) => sanitizeDocVersion(v, 'contract')).filter(Boolean);
      invVersions.forEach((v, i) => { v.version = i + 1; });
      conVersions.forEach((v, i) => { v.version = i + 1; });
      b.docs = {
        invoiceIssuedAt: String(docs.invoiceIssuedAt || (invVersions.length ? invVersions[invVersions.length - 1].issuedAt : '')),
        contractIssuedAt: String(docs.contractIssuedAt || (conVersions.length ? conVersions[conVersions.length - 1].issuedAt : '')),
        versions: { invoice: invVersions, contract: conVersions },
      };

      // These fields must never be accepted, imported, stored or shown in the preview.
      delete b.customer.idNumber;
      delete b.customer.licenseNumber;
      delete b.idNumber;
      delete b.licenseNumber;
      return b;
    }

    function normalizeClosure(c, idx) {
      if (!c || typeof c !== 'object') return null;
      const from = isIso(c.from) ? c.from : (isIso(c.start) ? c.start : (isIso(c.startDate) ? c.startDate : ''));
      const to = isIso(c.to) ? c.to : (isIso(c.end) ? c.end : (isIso(c.endDate) ? c.endDate : ''));
      if (!from && !c.startAt) return null;
      const out = {
        id: String(c.id || `closure-${idx}`),
        from: from || '',
        fromTime: isTime(c.fromTime) ? c.fromTime : (isTime(c.startTime) ? c.startTime : ''),
        to: to || '',
        toTime: isTime(c.toTime) ? c.toTime : (isTime(c.endTime) ? c.endTime : ''),
        reason: String(c.reason || c.note || '').slice(0, 200),
      };
      if (c.startAt) out.startAt = String(c.startAt);
      if (c.endAt) out.endAt = String(c.endAt);
      return out;
    }

    function normalizeVehicle(raw, idx) {
      const v = Object.assign({ id: `v-${idx}`, name: `รถคันที่ ${idx + 1}`, short: '', color: '', plate: '', dailyRate: 0, monthlyRate: 0, status: 'ready', sourceNote: '', demo: false }, raw || {});
      v.status = ['ready', 'service', 'hidden'].includes(v.status) ? v.status : 'ready';
      v.closures = (Array.isArray(raw && raw.closures) ? raw.closures : []).map(normalizeClosure).filter(Boolean);
      v.dailyRate = Math.max(0, Number(v.dailyRate) || 0);
      v.monthlyRate = Math.max(0, Number(v.monthlyRate) || 0);
      v.name = String(v.name || '');
      v.short = String(v.short || '');
      v.plate = String(v.plate || '');
      v.color = String(v.color || '');
      v.sourceNote = String(v.sourceNote || '');
      return v;
    }

    function normalizeDb(raw) {
      if (!raw || typeof raw !== 'object' || !Array.isArray(raw.bookings) || !Array.isArray(raw.vehicles)) return null;
      const out = Object.assign({}, raw);
      out.seq = raw.seq && typeof raw.seq === 'object' ? { booking: Number(raw.seq.booking) || 0 } : { booking: raw.bookings.length };
      const rawSettings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
      const legacyBuffer = rawSettings.bufferMinutes === undefined ? rawSettings.prepMinutes : rawSettings.bufferMinutes;
      out.settings = Object.assign(defaultSettings(), rawSettings);
      out.settings.bufferMinutes = Math.max(0, Math.round(Number(legacyBuffer) || 0));
      out.settings.prepMinutes = Math.max(0, Math.round(Number(rawSettings.prepMinutes === undefined ? out.settings.bufferMinutes : rawSettings.prepMinutes) || 0));
      out.settings.holdMinutes = Math.max(1, Math.round(Number(out.settings.holdMinutes) || 30));
      out.settings.defaultDeposit = Math.max(0, Number(out.settings.defaultDeposit) || 0);
      out.settings.provincePricing = normalizeProvincePricing(rawSettings.provincePricing);
      out.activity = Array.isArray(raw.activity) ? raw.activity : [];
      out.vehicles = raw.vehicles.map(normalizeVehicle);
      out.bookings = raw.bookings.filter((b) => b && typeof b === 'object').map(normalizeBooking);
      out.createdAt = String(out.createdAt || nowIso());
      out.updatedAt = String(out.updatedAt || out.createdAt);
      return out;
    }

    function isHoldActive(booking, nowMs) {
      if (!booking || booking.status !== 'pending') return false;
      if (!booking.holdExpiresAt) return true;
      const expires = Date.parse(booking.holdExpiresAt);
      if (Number.isNaN(expires)) return true;
      return expires > (nowMs == null ? Date.now() : nowMs);
    }

    function isBlocking(booking, nowMs) {
      if (!booking || !BLOCKING.includes(booking.status)) return false;
      if (booking.status === 'pending') return isHoldActive(booking, nowMs);
      return true;
    }

    function expireHolds(db, nowMs) {
      const stamp = nowMs == null ? Date.now() : nowMs;
      let changed = 0;
      (db && db.bookings || []).forEach((b) => {
        if (b.status !== 'pending' || isHoldActive(b, stamp)) return;
        b.status = 'new';
        b.updatedAt = new Date().toISOString();
        b.history = b.history || [];
        b.history.push({ at: b.updatedAt, type: 'hold-expired', label: 'กันคิวหมดอายุ — คืนช่วงเวลาและกลับสู่รอตรวจ' });
        logActivity(db, { at: b.updatedAt, type: 'hold-expired', bookingId: b.id, label: `${b.ref}: กันคิวหมดอายุ กลับสู่รอตรวจ` });
        changed++;
      });
      return changed;
    }

    function cloneDb(db) {
      return JSON.parse(JSON.stringify(db));
    }

    function seedDemoDb() {
      const db = emptyDb();
      const today = todayIso();
      const stamp = new Date().toISOString();
      const yaris = 'v-yaris';
      const demoCar = 'v-demo-2';
      const mk = (data) => {
        const numbers = nextNumbers(db);
        const created = new Date(Date.now() - (data.ageDays || 0) * 86400000).toISOString();
        const paidAmount = Math.max(0, Number(data.paidAmount) || 0);
        const payments = paidAmount > 0 ? [{ id: `seed-pay-${numbers.ref}`, at: new Date(Date.now() - Math.max(1, (data.ageDays || 1) - 1) * 86400000).toISOString(), amount: paidAmount, method: data.paymentMethod || '', note: 'ยอดชำระตัวอย่างเริ่มต้น', kind: 'rent' }] : [];
        const depositReturned = data.depositStatus === 'returned' && Number(data.depositAmount) > 0;
        const depositRefunds = depositReturned ? [{ id: `seed-refund-${numbers.ref}`, at: new Date(Date.now() - Math.max(0, (data.ageDays || 1) - 4) * 86400000).toISOString(), amount: Number(data.depositAmount), note: 'คืนเงินประกัน (ข้อมูลตัวอย่าง)' }] : [];
        const booking = Object.assign({
          id: 'demo-' + numbers.ref.toLowerCase(),
          source: 'website',
          status: 'new',
          type: 'daily',
          pickupTime: '',
          returnTime: '',
          destinationProvince: 'bangkok',
          destinationProvinceName: 'กรุงเทพมหานคร',
          destinationZone: 'bangkok_vicinity',
          destinationZoneLabel: 'กรุงเทพฯ และปริมณฑล (ราคาเดียวกัน)',
          provinceMultiplier: 1,
          vehicleId: '',
          preferredModel: '',
          billingUnits: null,
          rate: 0,
          deliveryFee: 0,
          discount: 0,
          depositAmount: 0,
          depositStatus: 'none',
          paidAmount,
          payments,
          paymentMethod: '',
          paymentNote: '',
          customer: { name: '', phone: '', lineId: '', email: '', address: '' },
          customerNote: '',
          adminNote: '',
          cancelReason: '',
          message: '',
          demo: true,
          createdAt: created,
          updatedAt: created,
          docs: { invoiceIssuedAt: '', contractIssuedAt: '', versions: { invoice: [], contract: [] } },
          depositRefunds,
          history: [],
        }, data, numbers);
        booking.payments = payments;
        booking.paidAmount = paidAmount;
        booking.depositRefunds = depositRefunds;
        booking.customer = sanitizeCustomer(booking.customer);
        booking.history = (data.history || [{ at: created, type: 'created', label: 'ข้อมูลตัวอย่างสำหรับเดโม' }]).map((h) => Object.assign({ at: created, type: 'note', label: '' }, h));
        db.bookings.push(booking);
        return booking;
      };

      mk({
        ageDays: 9,
        status: 'returned',
        pickup: addDays(today, -7),
        return: addDays(today, -4),
        pickupTime: '09:00',
        returnTime: '09:00',
        type: 'daily',
        vehicleId: yaris,
        preferredModel: 'Toyota Yaris Ativ Premium',
        rate: 1500,
        billingUnits: 3,
        depositAmount: 2000,
        depositStatus: 'returned',
        paidAmount: 4500,
        paymentMethod: 'transfer',
        customer: { name: 'คุณฟ้า (ตัวอย่าง)', phone: '080-000-0001', lineId: '@demo-fah', email: '', address: 'กรุงเทพฯ (ตัวอย่าง)' },
        customerNote: 'เช่ารายวัน 3 วัน รับรถตามเวลา',
        adminNote: 'คืนรถเรียบร้อย ไม่มีค่าเสียหาย (ข้อมูลตัวอย่าง)',
        history: [
          { at: new Date(Date.now() - 9 * 86400000).toISOString(), label: 'สร้างข้อมูลตัวอย่าง (ยืนยันแล้ว)' },
          { at: new Date(Date.now() - 7 * 86400000).toISOString(), label: 'บันทึกรับรถแล้ว · รับเงินค่าเช่า 4,500 บาท' },
          { at: new Date(Date.now() - 4 * 86400000).toISOString(), label: 'บันทึกคืนรถแล้ว · คืนเงินประกัน 2,000 บาท' },
        ],
      });

      mk({
        ageDays: 5,
        status: 'picked_up',
        pickup: addDays(today, -2),
        return: today,
        returnTime: '23:59',
        type: 'daily',
        vehicleId: yaris,
        preferredModel: 'Toyota Yaris Ativ Premium',
        rate: 1500,
        billingUnits: 2,
        depositAmount: 2000,
        depositStatus: 'held',
        paidAmount: 3000,
        paymentMethod: 'transfer',
        customer: { name: 'คุณนนท์ (ตัวอย่าง)', phone: '080-000-0002', lineId: '@demo-non', email: '', address: '' },
        customerNote: 'รับรถเมื่อ 2 วันก่อน กำหนดคืนวันนี้',
        adminNote: 'ค่าเช่าชำระครบแล้ว เงินประกันถือไว้จนคืนรถ (ข้อมูลตัวอย่าง)',
        history: [
          { at: new Date(Date.now() - 5 * 86400000).toISOString(), label: 'สร้างข้อมูลตัวอย่าง (ยืนยันแล้ว)' },
          { at: new Date(Date.now() - 2 * 86400000).toISOString(), label: 'บันทึกรับรถแล้ว' },
        ],
      });

      mk({
        ageDays: 3,
        status: 'confirmed',
        pickup: today,
        pickupTime: '23:59',
        return: addDays(today, 3),
        type: 'daily',
        vehicleId: yaris,
        preferredModel: 'Toyota Yaris Ativ Premium',
        rate: 1500,
        billingUnits: 3,
        depositAmount: 2000,
        depositStatus: 'held',
        paidAmount: 1500,
        paymentMethod: 'transfer',
        customer: { name: 'คุณจอย (ตัวอย่าง)', phone: '080-000-0003', lineId: '@demo-joy', email: '', address: '' },
        customerNote: 'ขอรับรถช่วงเช้าวันนี้',
        adminNote: 'ลูกค้าโอนมัดจำ 1,500 บาทแล้ว รอชำระส่วนที่เหลือวันรับรถ (ข้อมูลตัวอย่าง)',
        history: [
          { at: new Date(Date.now() - 3 * 86400000).toISOString(), label: 'สร้างข้อมูลตัวอย่าง (ยืนยันแล้ว)' },
        ],
      });

      mk({
        ageDays: 2,
        status: 'pending',
        pickup: addDays(today, 2),
        pickupTime: '09:00',
        return: addDays(today, 5),
        returnTime: '09:00',
        type: 'daily',
        vehicleId: demoCar,
        preferredModel: 'Honda City Hatchback RS (ตัวอย่าง)',
        rate: 1200,
        billingUnits: 3,
        depositAmount: 0,
        paidAmount: 0,
        source: 'line',
        customer: { name: 'คุณมาย (ตัวอย่าง)', phone: '080-000-0004', lineId: '@demo-mai', email: '', address: '' },
        customerNote: 'ทักมาทาง LINE ขอคิว Honda City Hatchback RS (ตัวอย่าง)',
        adminNote: 'รับเรื่องทาง LINE แล้ว รอลูกค้ายืนยันกลับ (ข้อมูลตัวอย่าง)',
        message: 'สวัสดีค่ะ/ครับ ขอสอบถามรถว่าง SafewayCarRentals (ข้อมูลตัวอย่าง)',
        history: [
          { at: new Date(Date.now() - 2 * 86400000).toISOString(), label: 'สร้างข้อมูลตัวอย่างจาก LINE' },
        ],
      });

      mk({
        ageDays: 0,
        status: 'new',
        pickup: addDays(today, 2),
        return: addDays(today, 5),
        type: 'daily',
        vehicleId: '',
        preferredModel: 'Toyota Yaris Ativ Premium',
        billingUnits: null,
        rate: 0,
        source: 'website',
        customer: { name: 'คุณพลอย (ตัวอย่าง)', phone: '080-000-0005', lineId: '@demo-ploy', email: '', address: '' },
        customerNote: 'สนใจ Yaris Ativ Premium รับรถช่วงเช้า (ข้อมูลตัวอย่าง)',
        adminNote: '',
        message: 'สวัสดีค่ะ/ครับ ขอสอบถามรถว่าง SafewayCarRentals\nเช่ารายวัน\nรับรถ ' + addDays(today, 2) + '\nคืนรถ ' + addDays(today, 5) + '\nสนใจ/รายละเอียด: Toyota Yaris Ativ Premium (ข้อมูลตัวอย่าง)',
        history: [
          { at: stamp, label: 'สร้างข้อมูลตัวอย่างจากหน้าเว็บ (User)' },
        ],
      });

      logActivity(db, { type: 'seed', label: 'สร้างข้อมูลตัวอย่างเริ่มต้นสำหรับเดโมหลังบ้าน' });
      db.updatedAt = stamp;
      return db;
    }

    function load() {
      let parsed = null;
      let rawObj = null;
      try {
        const text = window.localStorage.getItem(DB_KEY);
        if (text) {
          rawObj = JSON.parse(text);
          parsed = normalizeDb(rawObj);
          if (parsed) {
            const expired = expireHolds(parsed);
            if (expired) {
              parsed.updatedAt = nowIso();
              try { window.localStorage.setItem(DB_KEY, JSON.stringify(parsed)); } catch (error) {}
            } else if (JSON.stringify(parsed) !== JSON.stringify(rawObj)) {
              // Persist migration of legacy paid amounts + removal of real-ID fields.
              try { window.localStorage.setItem(DB_KEY, JSON.stringify(parsed)); } catch (error) {}
            }
            memoryDb = parsed;
            return parsed;
          }
        }
      } catch (error) {
        // fall through to in-memory preview store
      }
      if (memoryDb) return memoryDb;
      const seeded = seedDemoDb();
      try {
        window.localStorage.setItem(DB_KEY, JSON.stringify(seeded));
      } catch (error) {}
      memoryDb = seeded;
      return seeded;
    }

    function save(db) {
      if (!db) return false;
      db.updatedAt = nowIso();
      let text;
      try {
        text = JSON.stringify(db);
        window.localStorage.setItem(DB_KEY, text);
      } catch (error) {
        return false;
      }
      memoryDb = db;
      return true;
    }

    function persist(db) {
      const exposed = typeof window !== 'undefined' && window.SafewayStore && window.SafewayStore.save;
      const saver = typeof exposed === 'function' ? exposed : save;
      return saver(db);
    }

    function emit(db) {
      try {
        window.dispatchEvent(new CustomEvent('safeway:db-changed', { detail: { db: db || load() } }));
      } catch (error) {
        // CustomEvent unavailable: other views still read on next load.
      }
    }

    function overlaps(aStart, aEnd, bStart, bEnd) {
      if (typeof aStart === 'number' && typeof bStart === 'number') return aStart < bEnd && bStart < aEnd;
      return aStart < bEnd && bStart < aEnd;
    }

    function closureInterval(c) {
      const out = {};
      if (c.startAt && !Number.isNaN(Date.parse(c.startAt))) out.start = Date.parse(c.startAt);
      else if (isIso(c.from)) out.start = toBangkokMs(c.from, isTime(c.fromTime) ? c.fromTime : '00:00');
      if (c.endAt && !Number.isNaN(Date.parse(c.endAt))) out.end = Date.parse(c.endAt);
      else if (isIso(c.to)) {
        const endDate = isIso(c.from) && c.to < c.from ? c.from : c.to;
        if (isTime(c.toTime)) out.end = toBangkokMs(endDate, c.toTime);
        else out.end = toBangkokMs(addDays(endDate, 1), '00:00'); // date-only closure covers the whole end day
      }
      if (!Number.isFinite(out.start)) return null;
      if (!Number.isFinite(out.end)) out.end = out.start + 24 * 3600000;
      if (!(out.end > out.start)) return null;
      return out;
    }

    function vehicleClosures(vehicle) {
      if (!vehicle || !Array.isArray(vehicle.closures)) return [];
      return vehicle.closures.map((c) => {
        const range = closureInterval(c);
        return range ? Object.assign({ id: c.id, reason: c.reason || '', range }, range) : null;
      }).filter(Boolean);
    }

    function closureConflictsFor(db, vehicleId, closure) {
      const range = closureInterval(closure || {});
      if (!range || !vehicleId) return [];
      const now = Date.now();
      return ((db && db.bookings) || []).filter((b) => {
        if (!b || b.vehicleId !== vehicleId || !isIso(b.pickup)) return false;
        if (!isBlocking(b, now)) return false;
        const bi = bufferedInterval(db, b);
        return Boolean(bi && overlaps(range.start, range.end, bi.start, bi.end));
      });
    }

    function addMaintenance(db, vehicleId, closure) {
      const v = (db.vehicles || []).find((x) => x.id === vehicleId);
      if (!v) return null;
      const c = normalizeClosure(Object.assign({}, closure, { id: closure && closure.id || `closure-${Date.now().toString(36)}` }), Array.isArray(v.closures) ? v.closures.length : 0);
      if (!c || !closureInterval(c)) return null;
      if (closureConflictsFor(db, vehicleId, c).length) return null;
      v.closures = Array.isArray(v.closures) ? v.closures : [];
      v.closures.push(c);
      return c;
    }

    function removeMaintenance(db, vehicleId, closureId) {
      const v = (db.vehicles || []).find((x) => x.id === vehicleId);
      if (!v || !Array.isArray(v.closures)) return false;
      const before = v.closures.length;
      v.closures = v.closures.filter((c) => c.id !== closureId);
      return v.closures.length !== before;
    }

    function maintenanceConflictsFor(db, candidate) {
      if (!candidate || !candidate.vehicleId) return [];
      const v = (db.vehicles || []).find((x) => x.id === candidate.vehicleId);
      if (!v) return [];
      const interval = bufferedInterval(db, candidate);
      if (!interval) return [];
      const out = [];
      if (v.status !== 'ready') {
        out.push({
          id: `maintenance-status-${v.id}`,
          kind: 'maintenance',
          status: 'maintenance',
          ref: 'ปิดรับรถ',
          vehicleId: v.id,
          pickup: candidate.pickup,
          return: candidate.return,
          pickupTime: candidate.pickupTime || '',
          returnTime: candidate.returnTime || '',
          customer: { name: v.status === 'service' ? 'รถอยู่ระหว่างซ่อมบำรุง' : 'รถปิดรับชั่วคราว' },
          maintenance: { reason: v.status === 'service' ? 'ซ่อมบำรุง' : 'ปิดรับชั่วคราว', vehicleStatus: v.status },
        });
      }
      vehicleClosures(v).forEach((c) => {
        if (!overlaps(interval.start, interval.end, c.range.start, c.range.end)) return;
        const sp = msToBangkokParts(c.range.start);
        const ep = msToBangkokParts(c.range.end);
        out.push({
          id: `maintenance-${v.id}-${c.id || out.length}`,
          kind: 'maintenance',
          status: 'maintenance',
          ref: `ปิดซ่อม ${v.name}`,
          vehicleId: v.id,
          pickup: sp.date,
          return: ep.date,
          pickupTime: sp.time,
          returnTime: ep.time,
          customer: { name: c.reason || 'รถไม่พร้อมให้บริการตามช่วงที่ปิดซ่อม' },
          maintenance: { id: c.id, reason: c.reason, start: sp, end: ep },
        });
      });
      return out;
    }

    function conflictsFor(db, booking, ignoreId) {
      if (!booking || !booking.vehicleId || !isIso(booking.pickup) || !BLOCKING.includes(booking.status)) return [];
      const candidate = Object.assign({}, booking);
      const interval = bufferedInterval(db, candidate);
      if (!interval) return [];
      const now = Date.now();
      const books = (db.bookings || []).filter((other) => {
        if (other.id === candidate.id || other.id === ignoreId) return false;
        if (other.vehicleId !== candidate.vehicleId) return false;
        if (!isBlocking(other, now) || !isIso(other.pickup)) return false;
        const oi = bufferedInterval(db, other);
        if (!oi) return false;
        return overlaps(interval.start, interval.end, oi.start, oi.end);
      });
      return maintenanceConflictsFor(db, candidate).concat(books);
    }

    function unreturnedForVehicle(db, vehicleId, ignoreId) {
      return (db.bookings || []).filter((b) => b && b.id !== ignoreId && b.vehicleId === vehicleId && b.status === 'picked_up' && !b.actualReturnAt);
    }

    function lateReturnInfo(booking, nowMs) {
      if (!booking || booking.status !== 'picked_up') return null;
      const endMs = bookingEndMs(booking);
      const now = nowMs == null ? Date.now() : nowMs;
      if (!Number.isFinite(endMs) || endMs >= now) return null;
      return { minutes: Math.max(1, Math.round((now - endMs) / 60000)), dueAt: new Date(endMs).toISOString(), now };
    }

    function suggestedVehicleIds(db, booking) {
      if (!booking) return [];
      if (booking.vehicleId) return [booking.vehicleId];
      const text = String(booking.preferredModel || '').toLowerCase();
      if (!text) return [];
      return (db.vehicles || []).filter((v) => {
        const hay = (v.name + ' ' + v.short).toLowerCase();
        if (text.includes(hay.trim())) return true;
        if (hay.includes(text) && text.length >= 3) return true;
        return hay.split(/\s+/).some((word) => word.length >= 3 && text.includes(word));
      }).map((v) => v.id);
    }

    function requestConflictHints(db, booking) {
      if (!booking || !isIso(booking.pickup)) return { vehicleIds: [], conflicts: [] };
      const ids = suggestedVehicleIds(db, booking);
      if (!ids.length) return { vehicleIds: ids, conflicts: [] };
      const candidate = Object.assign({}, booking, { status: 'confirmed' });
      const interval = bufferedInterval(db, candidate);
      if (!interval) return { vehicleIds: ids, conflicts: [] };
      const now = Date.now();
      const conflicts = [];
      ids.forEach((vid) => {
        const withVehicle = Object.assign({}, candidate, { vehicleId: vid });
        maintenanceConflictsFor(db, withVehicle).forEach((m) => conflicts.push(m));
        (db.bookings || []).forEach((other) => {
          if (other.id === booking.id || other.vehicleId !== vid || !isBlocking(other, now) || !isIso(other.pickup)) return;
          const oi = bufferedInterval(db, other);
          if (oi && overlaps(interval.start, interval.end, oi.start, oi.end)) conflicts.push(other);
        });
      });
      return { vehicleIds: ids, conflicts };
    }

    function freeVehiclesFor(db, pickupOrBooking, endOrIgnore, ignoreId, options) {
      let candidate;
      let ignore = '';
      if (pickupOrBooking && typeof pickupOrBooking === 'object') {
        candidate = Object.assign({ status: 'confirmed', vehicleId: '' }, pickupOrBooking);
        ignore = typeof endOrIgnore === 'string' ? endOrIgnore : (ignoreId || pickupOrBooking.id || '');
      } else {
        const end = typeof endOrIgnore === 'string' ? endOrIgnore : '';
        ignore = typeof ignoreId === 'string' ? ignoreId : '';
        candidate = Object.assign({ status: 'confirmed', vehicleId: '', pickup: pickupOrBooking, return: end }, options || {});
      }
      const base = bufferedInterval(db, candidate);
      if (!base) return [];
      const now = Date.now();
      return (db.vehicles || []).filter((v) => {
        if (v.status !== 'ready') return false;
        const withCar = Object.assign({}, candidate, { vehicleId: v.id });
        if (maintenanceConflictsFor(db, withCar).length) return false;
        return !(db.bookings || []).some((b) => {
          if (b.id === ignore || b.vehicleId !== v.id || !isBlocking(b, now) || !isIso(b.pickup)) return false;
          const bi = bufferedInterval(db, b);
          return bi && overlaps(base.start, base.end, bi.start, bi.end);
        });
      });
    }

    function addWebsiteRequest(input) {
      const working = cloneDb(load());
      const inp = input && typeof input === 'object' ? input : {};
      const pickup = String(inp.pickup || '');
      const ret = String(inp.return || '');
      const today = todayIso();
      if (!isIso(pickup) || !isIso(ret)) throw new Error('วันที่รับรถหรือวันคืนรถไม่ถูกต้อง');
      if (pickup < today) throw new Error('วันที่รับรถย้อนหลังไม่ได้');
      if (ret < pickup) throw new Error('วันคืนรถต้องไม่ก่อนวันรับรถ');
      if (inp.pickupTime != null && inp.pickupTime !== '' && !isTime(inp.pickupTime)) throw new Error('รูปแบบเวลารับรถไม่ถูกต้อง');
      if (inp.returnTime != null && inp.returnTime !== '' && !isTime(inp.returnTime)) throw new Error('รูปแบบเวลาคืนรถไม่ถูกต้อง');
      if (pickup === ret && isTime(inp.pickupTime) && isTime(inp.returnTime) && inp.returnTime <= inp.pickupTime) {
        throw new Error('เวลาคืนรถต้องหลังจากเวลารับรถ');
      }
      // New requests must name a destination province; older callers that omit it default to
      // Bangkok & vicinity (shared multiplier 1.00) so existing preview data keeps working.
      const requestedProvinceRaw = String(inp.destinationProvince || inp.destinationProvinceName || '').trim();
      const requestedProvince = requestedProvinceRaw ? provinceInfo(requestedProvinceRaw) : provinceInfo('bangkok');
      if (!requestedProvince) throw new Error('กรุณาเลือกจังหวัดปลายทางจากรายการจังหวัดของประเทศไทย');
      const requestedMultiplier = provinceMultiplierFor(working.settings.provincePricing, requestedProvince.code);
      const requestedVehicleIdRaw = String(inp.vehicleId || '').trim();
      const requestedVehicle = requestedVehicleIdRaw ? (working.vehicles || []).find((v) => v && v.id === requestedVehicleIdRaw) || null : null;
      const requestedVehicleId = requestedVehicle ? requestedVehicle.id : '';
      const requestedModel = String(inp.preferredModel || (requestedVehicle ? requestedVehicle.name : '') || '').slice(0, 120);

      const existing = inp.updateId ? working.bookings.find((b) => b.id === inp.updateId) : null;
      if (existing && existing.status === 'new' && existing.source === 'website' && !existing.demo) {
        existing.pickup = pickup;
        existing.return = ret;
        if ('pickupTime' in inp) existing.pickupTime = isTime(inp.pickupTime) ? inp.pickupTime : '';
        if ('returnTime' in inp) existing.returnTime = isTime(inp.returnTime) ? inp.returnTime : '';
        existing.type = inp.type === 'monthly' ? 'monthly' : 'daily';
        existing.vehicleId = requestedVehicleId;
        existing.destinationProvince = requestedProvince.code;
        existing.destinationProvinceName = requestedProvince.name;
        existing.destinationZone = requestedProvince.zone;
        existing.destinationZoneLabel = requestedProvince.zoneLabel;
        existing.provinceMultiplier = requestedMultiplier;
        existing.preferredModel = requestedModel;
        existing.customer = sanitizeCustomer(Object.assign({}, existing.customer, inp.customer || {}));
        existing.customerNote = String(inp.customerNote || '').slice(0, 400);
        existing.message = String(inp.message || existing.message || '');
        existing.updatedAt = nowIso();
        existing.history = existing.history || [];
        existing.history.push({ at: existing.updatedAt, type: 'updated', label: 'อัปเดตคำขอจากหน้าเว็บ (ผู้ใช้แก้ไขก่อนส่ง)' });
        logActivity(working, { at: existing.updatedAt, type: 'request-updated', bookingId: existing.id, label: `อัปเดตคำขอจากหน้าเว็บ ${existing.ref}` });
        working.updatedAt = nowIso();
        if (!persist(working)) throw new Error('บันทึกคำขอลงเครื่องไม่สำเร็จ — กรุณาลองใหม่หรือตรวจพื้นที่ว่าง');
        emit(working);
        return existing;
      }
      const numbers = nextNumbers(working);
      const stamp = nowIso();
      const booking = {
        id: 'req-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7),
        ref: numbers.ref,
        invoiceNo: numbers.invoiceNo,
        contractNo: numbers.contractNo,
        source: 'website',
        status: 'new',
        type: inp.type === 'monthly' ? 'monthly' : 'daily',
        pickup,
        pickupTime: isTime(inp.pickupTime) ? inp.pickupTime : '',
        return: ret,
        returnTime: isTime(inp.returnTime) ? inp.returnTime : '',
        destinationProvince: requestedProvince.code,
        destinationProvinceName: requestedProvince.name,
        destinationZone: requestedProvince.zone,
        destinationZoneLabel: requestedProvince.zoneLabel,
        provinceMultiplier: requestedMultiplier,
        vehicleId: requestedVehicleId,
        preferredModel: requestedModel,
        billingUnits: null,
        rate: 0,
        deliveryFee: 0,
        discount: 0,
        depositAmount: 0,
        depositStatus: 'none',
        paidAmount: 0,
        payments: [],
        depositRefunds: [],
        paymentMethod: '',
        paymentNote: '',
        customer: sanitizeCustomer(inp.customer),
        customerNote: String(inp.customerNote || '').slice(0, 400),
        adminNote: '',
        cancelReason: '',
        message: String(inp.message || ''),
        demo: false,
        createdAt: stamp,
        updatedAt: stamp,
        docs: { invoiceIssuedAt: '', contractIssuedAt: '', versions: { invoice: [], contract: [] } },
        history: [{ at: stamp, type: 'created', label: 'รับคำขอจากหน้าเว็บ (User) · จังหวัดปลายทาง ' + requestedProvince.name }],
      };
      working.bookings.push(booking);
      logActivity(working, { at: stamp, type: 'request-created', bookingId: booking.id, label: `รับคำขอใหม่จากหน้าเว็บ ${booking.ref} · ${booking.customer.name || 'ไม่ระบุชื่อ'}` });
      working.updatedAt = stamp;
      if (!persist(working)) throw new Error('บันทึกคำขอลงเครื่องไม่สำเร็จ — กรุณาลองใหม่หรือตรวจพื้นที่ว่าง');
      emit(working);
      return booking;
    }

    function clearDemo(db) {
      const target = db || load();
      target.bookings = target.bookings.filter((b) => !b.demo);
      target.vehicles = target.vehicles.filter((v) => !(v.demo && !target.bookings.some((b) => b.vehicleId === v.id)));
      logActivity(target, { type: 'demo-cleared', label: 'ล้างข้อมูลตัวอย่างออกจากระบบ' });
      const ok = save(target);
      emit(target);
      return ok ? target : target;
    }

    function resetDemo() {
      const seeded = seedDemoDb();
      save(seeded);
      emit(seeded);
      return seeded;
    }

    function clearAll() {
      const db = emptyDb();
      logActivity(db, { type: 'cleared', label: 'ล้างข้อมูลการจองทั้งหมด (เก็บรถเริ่มต้นและตั้งค่า)' });
      save(db);
      emit(db);
      return db;
    }

    return {
      DB_KEY, ROLE_KEY, STATUS, SOURCES, BLOCKING, TRANSITIONS,
      isTime, toBangkokMs, bookingStartMs, bookingEndMs, bookingInterval, bufferedInterval,
      getBufferMinutes, validateBookingTimes, canTransition, expireHolds, isHoldActive, isBlocking,
      todayIso, nowIso, isIso, addDays, diffDays, normEnd, rentalDays, defaultUnits,
      calcTotals, paymentState, money, formatAmount, round2, defaultSettings, defaultVehicles, nextNumbers,
      load, save, emit, seedDemoDb, resetDemo, clearDemo, clearAll,
      overlaps, conflictsFor, maintenanceConflictsFor, closureConflictsFor, vehicleClosures, closureInterval,
      addMaintenance, removeMaintenance, unreturnedForVehicle, lateReturnInfo,
      suggestedVehicleIds, requestConflictHints, freeVehiclesFor,
      logActivity, addWebsiteRequest, sanitizeCustomer, normalizeDb,
      PROVINCES, PROVINCE_MAP, VICINITY_CODES, UPCOUNTRY_CODES, PROVINCE_ZONE_LABELS, PROVINCE_REGION_LABELS,
      normalizeProvinceCode, provinceInfo, defaultProvincePricing, normalizeProvincePricing,
      validateProvincePricingInput, provinceMultiplierFor, provinceRate, listProvinces,
    };
  })();
  window.SafewayStore = SafewayStore;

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

  // Customer pages start in light mode. The admin keeps its device-based default.
  const THEME_KEY = 'safeway-theme';
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const themeButtons = Array.from(document.querySelectorAll('[data-theme-set]'));
  const themeSwitches = Array.from(document.querySelectorAll('.theme-switch'));
  const useDeviceTheme = !document.body.classList.contains('showroom');
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

  function getSavedTheme() {
    try {
      const value = window.localStorage.getItem(THEME_KEY);
      return value === 'light' || value === 'dark' ? value : '';
    } catch (error) {
      return '';
    }
  }

  // Some Android browsers (Samsung Internet "Force Dark mode for web content") repaint every
  // colour even when a site ships its own dark theme. The inline head probe marks the root with
  // data-forced-dark="on" when it detects that transform; the page then keeps its curated dark
  // look and the light option is locked with a short note, because the browser would override it.
  function isForcedDark() {
    return docRoot.getAttribute('data-forced-dark') === 'on';
  }

  function syncForcedDarkUi(forced) {
    themeSwitches.forEach((group) => {
      const host = group.parentElement;
      let note = host ? host.querySelector('.theme-note') : null;
      if (forced) {
        if (host && !note) {
          note = document.createElement('span');
          note.className = 'theme-note';
          note.textContent = 'โทรศัพท์บังคับโหมดมืด · ระบบใช้ธีมกลางคืนให้อัตโนมัติ';
          host.appendChild(note);
        }
        group.setAttribute('title', 'โทรศัพท์กำลังบังคับโหมดมืด ระบบจึงใช้ธีมกลางคืนให้อัตโนมัติ');
      } else {
        if (note) note.remove();
        group.removeAttribute('title');
      }
    });
  }

  function applyTheme(theme, persist = false) {
    const next = theme === 'dark' ? 'dark' : 'light';
    const forced = isForcedDark();
    const shown = forced ? 'dark' : next;
    docRoot.dataset.theme = next;
    if (themeMeta) themeMeta.setAttribute('content', shown === 'dark' ? '#07111f' : '#142b4b');
    syncForcedDarkUi(forced);
    themeButtons.forEach((button) => {
      const active = button.dataset.themeSet === shown;
      const locked = forced && button.dataset.themeSet === 'light';
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
      button.disabled = locked;
      if (locked) {
        button.setAttribute('aria-disabled', 'true');
        button.setAttribute('title', 'โทรศัพท์กำลังบังคับโหมดมืดอยู่ จึงใช้ธีมกลางคืนให้อัตโนมัติ');
      } else {
        button.removeAttribute('aria-disabled');
        button.removeAttribute('title');
      }
    });
    if (persist) {
      try {
        window.localStorage.setItem(THEME_KEY, next);
      } catch (error) {
        // Storage can be unavailable in private browsing; the choice still applies to this page.
      }
    }
  }

  let activeTheme = docRoot.dataset.theme === 'dark' ? 'dark' : 'light';
  applyTheme(activeTheme);

  themeButtons.forEach((button) => {
    button.addEventListener('click', () => {
      if (button.disabled) return;
      activeTheme = button.dataset.themeSet === 'dark' ? 'dark' : 'light';
      applyTheme(activeTheme, true);
    });
  });

  // The head probe resolves asynchronously; re-apply whenever its result changes.
  new MutationObserver(() => applyTheme(activeTheme)).observe(docRoot, {
    attributes: true,
    attributeFilter: ['data-forced-dark'],
  });

  const onSystemThemeChange = (event) => {
    if (!useDeviceTheme || getSavedTheme()) return;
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
    activeTheme = saved || (useDeviceTheme && darkQuery.matches ? 'dark' : 'light');
    applyTheme(activeTheme);
  });

  // ---------- Admin / User role switch (prototype ahead of LINE Login) ----------
  // The role is a simple local preview switch, stored in localStorage. Changing to Admin from a
  // customer page opens admin.html; switching back to User returns to the customer site.
  const ROLE_KEY = SafewayStore.ROLE_KEY;
  const roleButtons = Array.from(document.querySelectorAll('[data-role-set]'));
  const isAdminPage = document.body.dataset.page === 'admin';

  function readRole() {
    let value = docRoot.dataset.role;
    if (value !== 'admin' && value !== 'user') {
      try { value = window.localStorage.getItem(ROLE_KEY); } catch (error) { value = ''; }
    }
    return value === 'admin' ? 'admin' : 'user';
  }

  function writeRole(role) {
    try { window.localStorage.setItem(ROLE_KEY, role); } catch (error) {}
  }

  function updateAdminRibbonBadge() {
    const badges = document.querySelectorAll('[data-admin-new-count]');
    if (!badges.length) return;
    let count = 0;
    try {
      const db = SafewayStore.load();
      count = (db.bookings || []).filter((b) => b.status === 'new').length;
    } catch (error) { count = 0; }
    badges.forEach((badge) => {
      badge.textContent = String(count);
      badge.hidden = count === 0;
    });
  }

  function applyRole(role) {
    const next = role === 'admin' ? 'admin' : 'user';
    docRoot.dataset.role = next;
    roleButtons.forEach((button) => {
      const active = button.dataset.roleSet === next;
      button.setAttribute('aria-pressed', String(active));
      button.classList.toggle('is-active', active);
    });
    updateAdminRibbonBadge();
    document.title = document.title.replace(/^\[Admin\]\s*/, '');
    if (next === 'admin' && !isAdminPage) document.title = '[Admin] ' + document.title;
    try {
      document.dispatchEvent(new CustomEvent('safeway:role-changed', { detail: { role: next } }));
    } catch (error) {}
  }

  let activeRole = readRole();
  applyRole(activeRole);

  roleButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const next = button.dataset.roleSet === 'admin' ? 'admin' : 'user';
      const previous = readRole();
      writeRole(next);
      applyRole(next);
      if (isAdminPage) {
        if (next === 'user') location.assign('index.html');
      } else if (next === 'admin' && previous !== 'admin') {
        location.assign('admin.html');
      }
    });
  });

  window.addEventListener('storage', (event) => {
    if (event.key === ROLE_KEY && (event.newValue === 'admin' || event.newValue === 'user')) {
      applyRole(event.newValue);
    }
    if (event.key === SafewayStore.DB_KEY) updateAdminRibbonBadge();
  });
  window.addEventListener('safeway:db-changed', updateAdminRibbonBadge);
  window.addEventListener('pageshow', () => applyRole(readRole()));
})();
