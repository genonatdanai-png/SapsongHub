/* ============================================================================
 * SAPSONG HUB — Egg Farm & Retail/Wholesale Core Module (v1.0)
 * File: egg-modules/egg-core.js
 * Shared by: egg-admin.html, egg.html, egg-rider.html, egg-staff.html, egg-receipt.html
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.EggCore) return;

  const FIREBASE_CONFIG = {
    apiKey: "AIzaSyAhtvwqgAP-5-ITl1TIopqIWEFrZ2deQtg",
    authDomain: "sapsonghub.firebaseapp.com",
    databaseURL: "https://sapsonghub-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "sapsonghub",
    storageBucket: "sapsonghub.firebasestorage.app",
    messagingSenderId: "448301529212",
    appId: "1:448301529212:web:7366898a663dcbd556f1f9",
    measurementId: "G-0SPWW0K3WD"
  };

  const SUPER_ADMIN_EMAIL = 'admingeno@ss.com';

  function resolveShopId() {
    try {
      const p = new URLSearchParams(global.location.search);
      const raw = (p.get('shop') || p.get('id') || 'demo-egg').trim().toLowerCase();
      return raw.replace(/[^a-z0-9-_]/g, '') || 'demo-egg';
    } catch (e) {
      return 'demo-egg';
    }
  }

  const SHOP_ID = resolveShopId();
  const EXPECTED_EMAIL = `${SHOP_ID}@ss.com`;
  const OFFLINE_QUEUE_KEY = `sapsong_egg_offline_q_${SHOP_ID}`;

  // ================= Firebase Init (Safe for pages without Auth SDK) =================
  if (typeof global.firebase === 'undefined') {
    console.error('[EggCore] Firebase SDK not loaded before egg-core.js');
  }
  const app = (global.firebase && global.firebase.apps && global.firebase.apps.length)
    ? global.firebase.app()
    : (global.firebase ? global.firebase.initializeApp(FIREBASE_CONFIG) : null);

  const db = (global.firebase && typeof global.firebase.database === 'function')
    ? global.firebase.database()
    : null;

  const auth = (global.firebase && typeof global.firebase.auth === 'function')
    ? global.firebase.auth()
    : null;

  const eggRef = db ? db.ref(`eggs_data/${SHOP_ID}`) : null;
  const hubShopRef = db ? db.ref(`sapsong_hub_shops/${SHOP_ID}`) : null;
  const hubConfigRef = db ? db.ref('sapsong_hub_config') : null;

  // ================= Default Schemas & Constants =================
  const DEFAULT_CONFIG = {
    farmName: SHOP_ID,
    shopLogo: '',
    bizMode: 'full_farm', // 'retail_only' | 'full_farm'
    promptpayId: '0855750995',
    accountName: SHOP_ID,
    eggsPerTray: 30,
    traysPerStack: 10,
    packSize: 10,
    trayDepositFee: 15,
    fifoWarnDays: 7,
    marketBenchmarkEgg: 3.40,
    deliveryPricingMode: 'flat', // 'flat' | 'per_km'
    deliveryFee: 0,
    deliveryBaseFee: 20,
    deliveryFeePerKm: 5,
    maxDeliveryKm: 0,
    freeDeliveryMinTrays: 10,
    shopLat: null,
    shopLng: null,
    isStoreOpen: true,
    isDeliveryOpen: true,
    autoScheduleEnabled: false,
    openTime: '06:00',
    closeTime: '19:00',
    ownerPinHash: '',
    announcement: '',
    receiptFooter: 'ขอบคุณที่อุดหนุนไข่สดคุณภาพครับ',
    contacts: []
  };

  const DEFAULT_GRADES = {
    g0:      { id: 'g0',      order: 1, name: 'เบอร์ 0 (จัมโบ้)',   color: '#dc2626', retailTray: 140, wholesaleTray: 130, wholesaleMinTrays: 5, retailEgg: 5.0, packPrice: 50, stockEggs: 0, vatCategory: 'exempt', active: true },
    g1:      { id: 'g1',      order: 2, name: 'เบอร์ 1 (ใหญ่)',     color: '#ea580c', retailTray: 130, wholesaleTray: 120, wholesaleMinTrays: 5, retailEgg: 4.5, packPrice: 46, stockEggs: 0, vatCategory: 'exempt', active: true },
    g2:      { id: 'g2',      order: 3, name: 'เบอร์ 2 (กลาง)',     color: '#d97706', retailTray: 120, wholesaleTray: 112, wholesaleMinTrays: 5, retailEgg: 4.2, packPrice: 42, stockEggs: 0, vatCategory: 'exempt', active: true },
    g3:      { id: 'g3',      order: 4, name: 'เบอร์ 3 (มาตรฐาน)',  color: '#059669', retailTray: 112, wholesaleTray: 105, wholesaleMinTrays: 5, retailEgg: 4.0, packPrice: 40, stockEggs: 0, vatCategory: 'exempt', active: true },
    g4:      { id: 'g4',      order: 5, name: 'เบอร์ 4 (เล็ก)',     color: '#0284c7', retailTray: 102, wholesaleTray: 95,  wholesaleMinTrays: 5, retailEgg: 3.5, packPrice: 36, stockEggs: 0, vatCategory: 'exempt', active: true },
    g5:      { id: 'g5',      order: 6, name: 'เบอร์ 5 (จิ๋ว)',     color: '#6366f1', retailTray: 92,  wholesaleTray: 85,  wholesaleMinTrays: 5, retailEgg: 3.2, packPrice: 32, stockEggs: 0, vatCategory: 'exempt', active: true },
    twin:    { id: 'twin',    order: 7, name: 'ไข่แฝดคัดพิเศษ',     color: '#9333ea', retailTray: 155, wholesaleTray: 145, wholesaleMinTrays: 5, retailEgg: 5.5, packPrice: 55, stockEggs: 0, vatCategory: 'exempt', active: true },
    cracked: { id: 'cracked', order: 8, name: 'ไข่บุบ / ไข่ร้าว',   color: '#64748b', retailTray: 75,  wholesaleTray: 65,  wholesaleMinTrays: 3, retailEgg: 2.5, packPrice: 28, stockEggs: 0, vatCategory: 'exempt', active: true }
  };

  const ROLES = {
    owner:       { label: 'เจ้าของฟาร์ม / แอดมิน', badge: '👑 เจ้าของร้าน' },
    cashier:     { label: 'แคชเชียร์หน้าร้าน',     badge: '🛒 แคชเชียร์' },
    grader:      { label: 'พนักงานคัดไข่ / คลัง',  badge: '📦 คลัง/คัดไข่' },
    farm_worker: { label: 'คนงานเล้าไก่',          badge: '🐔 งานฟาร์ม' },
    driver:      { label: 'คนขับรถสายส่ง',         badge: '🚚 สายส่ง' }
  };

  const ROLE_PERMISSIONS = {
    owner:       ['pos', 'orders', 'stock', 'farm', 'dispatch', 'customers', 'stats', 'accounting', 'hr', 'settings', 'price_edit', 'audit'],
    cashier:     ['pos', 'orders', 'customers', 'stats'],
    grader:      ['stock', 'orders', 'dispatch'],
    farm_worker: ['farm'],
    driver:      ['dispatch']
  };

  // Shared reactive store (populated by admin or individual pages)
  const state = {
    hubMeta: { id: SHOP_ID, name: SHOP_ID, planKey: '', expireDate: '', isSuspended: false, features: {} },
    hubPayment: { promptpayId: '0855750995', accountName: 'Sapsong HUB' },
    config: Object.assign({}, DEFAULT_CONFIG),
    grades: {},
    lots: {},
    orders: {},
    claims: {},
    customers: {},
    purchases: {},
    packaging: {},
    farm: { houses: {}, dailyLogs: {}, feedStock: {}, healthLogs: {}, byProducts: {} },
    drivers: {},
    routes: {},
    hr: { locations: {}, employees: {}, attendance: {}, requests: {}, advances: {}, piecework: {}, payrolls: {} },
    accounting: { taxConfig: {}, wallets: {}, ledger: {}, monthlySummary: {}, payables: {}, flockAssets: {}, fixedAssets: {}, trayDepositLogs: {}, billingNotes: {}, whtLogs: {}, expenses: {} },
    currentRole: 'owner',
    currentStaff: null,
    isConnected: navigator.onLine !== false
  };

  // ================= Formatting & Math Helpers =================
  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }
  if (!global.escapeHtml) global.escapeHtml = esc;

  function safeImgUrl(url) {
    const s = String(url || '').trim();
    if (/^(data:image\/(?:png|jpe?g|webp|gif);base64,|https?:\/\/|\.{0,2}\/)/i.test(s)) return s;
    return '';
  }

  function num(v, def) {
    const n = Number(v);
    return Number.isFinite(n) ? n : (def !== undefined ? def : 0);
  }

  function round2(n) {
    return Math.round((num(n, 0) + Number.EPSILON) * 100) / 100;
  }

  function fmtMoney(n) {
    const val = round2(n);
    const hasDec = Math.abs(val % 1) > 0.001;
    return val.toLocaleString('th-TH', {
      minimumFractionDigits: hasDec ? 2 : 0,
      maximumFractionDigits: 2
    });
  }

  function fmtInt(n) {
    return Math.round(num(n, 0)).toLocaleString('th-TH');
  }

  function safeKey(str) {
    return String(str || '').trim().replace(/[.#$\[\]\/]/g, '_');
  }

  function normalizePhone(p) {
    return String(p || '').replace(/[^0-9]/g, '');
  }

  function genCode(prefix) {
    const d = new Date();
    const ymd = String(d.getFullYear()).slice(-2) +
      String(d.getMonth() + 1).padStart(2, '0') +
      String(d.getDate()).padStart(2, '0');
    const rnd = String(Date.now()).slice(-4) + Math.floor(Math.random() * 90 + 10);
    return `${prefix || 'EGG'}-${ymd}-${rnd}`;
  }

  // ================= Local Timezone Date Helpers (No UTC Shift!) =================
  function formatLocalYMD(dateOrTs) {
    const d = (dateOrTs instanceof Date) ? dateOrTs : new Date(dateOrTs != null ? dateOrTs : Date.now());
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatLocalYM(dateOrTs) {
    return formatLocalYMD(dateOrTs).slice(0, 7);
  }

  function parseLocalDate(ymd) {
    const parts = String(ymd || '').split('-').map(Number);
    if (parts.length === 3 && !parts.some(isNaN)) {
      return new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
    }
    const d = new Date(ymd);
    if (!isNaN(d.getTime())) d.setHours(0, 0, 0, 0);
    return d;
  }

  function isExpired(ymd) {
    if (!ymd || ymd === '9999-12-31') return false;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = parseLocalDate(ymd);
    return !isNaN(target.getTime()) && today > target;
  }

  function daysBetween(ymdStart, ymdEnd) {
    const a = parseLocalDate(ymdStart);
    const b = parseLocalDate(ymdEnd || formatLocalYMD());
    if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0;
    return Math.floor((b.getTime() - a.getTime()) / 86400000);
  }

  function formatThaiDateTime(ts) {
    if (!ts) return '-';
    const d = new Date(Number(ts));
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleString('th-TH', {
      day: '2-digit', month: '2-digit', year: '2-digit',
      hour: '2-digit', minute: '2-digit'
    });
  }

  // ================= Egg / Tray / Stack Conversion =================
  function eggsToDisplay(totalEggs, eggsPerTray, traysPerStack) {
    const ept = Math.max(1, Math.round(num(eggsPerTray, state.config.eggsPerTray || 30)));
    const tps = Math.max(1, Math.round(num(traysPerStack, state.config.traysPerStack || 10)));
    const raw = Math.round(num(totalEggs, 0));
    const sign = raw < 0 ? '-' : '';
    const abs = Math.abs(raw);
    const trays = Math.floor(abs / ept);
    const remEggs = abs % ept;
    const stacks = Math.floor(trays / tps);
    const remTrays = trays % tps;

    let text = '';
    if (trays > 0 && remEggs > 0) text = `${sign}${trays.toLocaleString()} แผง ${remEggs} ฟอง`;
    else if (trays > 0) text = `${sign}${trays.toLocaleString()} แผง`;
    else text = `${sign}${remEggs} ฟอง`;

    return {
      totalEggs: raw,
      trays: raw < 0 ? -trays : trays,
      remEggs: raw < 0 ? -remEggs : remEggs,
      stacks: raw < 0 ? -stacks : stacks,
      remTrays: raw < 0 ? -remTrays : remTrays,
      text
    };
  }

  function unitToEggs(qty, unit, cfgOverride) {
    const c = cfgOverride || state.config || DEFAULT_CONFIG;
    const ept = Math.max(1, Math.round(num(c.eggsPerTray, 30)));
    const tps = Math.max(1, Math.round(num(c.traysPerStack, 10)));
    const pks = Math.max(1, Math.round(num(c.packSize, 10)));
    const q = Math.max(0, num(qty, 0));
    if (unit === 'stack') return Math.round(q * ept * tps);
    if (unit === 'tray')  return Math.round(q * ept);
    if (unit === 'pack')  return Math.round(q * pks);
    return Math.round(q); // 'egg'
  }

  // ================= GPS Haversine & Delivery Fee =================
  function haversineKm(lat1, lng1, lat2, lng2) {
    const a1 = num(lat1, NaN), o1 = num(lng1, NaN), a2 = num(lat2, NaN), o2 = num(lng2, NaN);
    if ([a1, o1, a2, o2].some(isNaN)) return null;
    const R = 6371;
    const toRad = x => (x * Math.PI) / 180;
    const dLat = toRad(a2 - a1);
    const dLng = toRad(o2 - o1);
    const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a1)) * Math.cos(toRad(a2)) * Math.sin(dLng / 2) ** 2;
    return round2(R * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s)));
  }

  function calcDeliveryFee(cfg, custLat, custLng, totalTrays) {
    const c = cfg || state.config || DEFAULT_CONFIG;
    const freeMin = num(c.freeDeliveryMinTrays, 0);
    if (freeMin > 0 && num(totalTrays, 0) >= freeMin) {
      return { fee: 0, distanceKm: haversineKm(c.shopLat, c.shopLng, custLat, custLng), outOfRange: false, isFree: true };
    }
    if (c.deliveryPricingMode !== 'per_km') {
      return { fee: Math.max(0, round2(c.deliveryFee)), distanceKm: null, outOfRange: false, isFree: num(c.deliveryFee) <= 0 };
    }
    const dist = haversineKm(c.shopLat, c.shopLng, custLat, custLng);
    if (dist === null) {
      return { fee: Math.max(0, round2(c.deliveryBaseFee)), distanceKm: null, outOfRange: false, isFree: false };
    }
    const maxKm = num(c.maxDeliveryKm, 0);
    if (maxKm > 0 && dist > maxKm) {
      return { fee: 0, distanceKm: dist, outOfRange: true, isFree: false };
    }
    const fee = Math.round(Math.max(0, num(c.deliveryBaseFee, 0) + dist * num(c.deliveryFeePerKm, 0)));
    return { fee, distanceKm: dist, outOfRange: false, isFree: fee <= 0 };
  }

  // ================= SHA-256 (Web Crypto + Pure JS Fallback for HTTP/LAN) =================
  function sha256PureJS(ascii) {
    // Encode UTF-8 string to byte array
    const bytes = [];
    for (let i = 0; i < ascii.length; i++) {
      let c = ascii.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else if (c < 0xd800 || c >= 0xe000) bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      else {
        i++;
        c = 0x10000 + (((c & 0x3ff) << 10) | (ascii.charCodeAt(i) & 0x3ff));
        bytes.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      }
    }

    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];

    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while ((bytes.length % 64) !== 56) bytes.push(0);
    const hiLen = Math.floor(bitLen / 0x100000000);
    const loLen = bitLen >>> 0;
    bytes.push(
      (hiLen >>> 24) & 0xff, (hiLen >>> 16) & 0xff, (hiLen >>> 8) & 0xff, hiLen & 0xff,
      (loLen >>> 24) & 0xff, (loLen >>> 16) & 0xff, (loLen >>> 8) & 0xff, loLen & 0xff
    );

    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    const w = new Array(64);

    for (let i = 0; i < bytes.length; i += 64) {
      for (let j = 0; j < 16; j++) {
        w[j] = ((bytes[i + j * 4] << 24) | (bytes[i + j * 4 + 1] << 16) | (bytes[i + j * 4 + 2] << 8) | bytes[i + j * 4 + 3]) >>> 0;
      }
      for (let j = 16; j < 64; j++) {
        const s0 = rotr(w[j - 15], 7) ^ rotr(w[j - 15], 18) ^ (w[j - 15] >>> 3);
        const s1 = rotr(w[j - 2], 17) ^ rotr(w[j - 2], 19) ^ (w[j - 2] >>> 10);
        w[j] = (w[j - 16] + s0 + w[j - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let j = 0; j < 64; j++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + K[j] + w[j]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(v => v.toString(16).padStart(8, '0')).join('');
  }

  async function sha256(text) {
    const str = String(text || '');
    try {
      if (global.crypto && global.crypto.subtle && typeof TextEncoder !== 'undefined') {
        const buf = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) {}
    return sha256PureJS(str);
  }

  // ================= PromptPay EMVCo QR & Crisp PNG Rendering =================
  function crc16(data) {
    let crc = 0xFFFF;
    for (let i = 0; i < data.length; i++) {
      crc ^= data.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = ((crc & 0x8000) !== 0) ? (((crc << 1) ^ 0x1021) & 0xFFFF) : ((crc << 1) & 0xFFFF);
      }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
  }

  function tlv(tag, val) {
    return `${tag}${String(val.length).padStart(2, '0')}${val}`;
  }

  function buildPromptPayQR(id, amount) {
    const clean = String(id || '').replace(/[^0-9]/g, '');
    if (!clean) return '';
    let target = '';
    if (clean.length === 10 && clean.startsWith('0')) {
      target = tlv('01', '0066' + clean.substring(1));
    } else if (clean.length === 15) {
      target = tlv('03', clean);
    } else {
      target = tlv('02', clean);
    }
    const merchant = tlv('00', 'A000000677010111') + target;
    const amt = round2(amount);
    let payload = tlv('00', '01') + tlv('01', amt > 0 ? '12' : '11') + tlv('29', merchant) + tlv('53', '764');
    if (amt > 0) payload += tlv('54', amt.toFixed(2));
    payload += tlv('58', 'TH') + '6304';
    return payload + crc16(payload);
  }

  function renderQRToElement(el, text, size, asImg) {
    if (!el || !text || typeof global.QRCode === 'undefined') return false;
    const sz = num(size, 165);
    el.innerHTML = '';
    const tmp = document.createElement('div');
    new global.QRCode(tmp, {
      text: String(text),
      width: sz,
      height: sz,
      colorDark: '#000000',
      colorLight: '#ffffff',
      correctLevel: global.QRCode.CorrectLevel.M
    });
    const cv = tmp.querySelector('canvas');
    if (asImg !== false && cv && typeof cv.toDataURL === 'function') {
      const img = document.createElement('img');
      img.src = cv.toDataURL('image/png');
      img.alt = 'QR Code';
      img.style.cssText = `width:${sz}px;height:${sz}px;display:block;margin:0 auto;border-radius:8px;`;
      el.appendChild(img);
      return true;
    }
    const node = cv || tmp.querySelector('img');
    if (node) {
      node.style.cssText = `width:${sz}px;height:${sz}px;display:block;margin:0 auto;border-radius:8px;`;
      el.appendChild(node);
      return true;
    }
    return false;
  }

  // ================= Image Compression & Slip QR Inspection =================
  function compressImageFile(file, maxW, quality) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('ไม่พบไฟล์รูปภาพ'));
      const mw = num(maxW, 520);
      const q = num(quality, 0.72);
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('อ่านไฟล์รูปไม่สำเร็จ'));
      reader.onload = ev => {
        const img = new Image();
        img.onerror = () => reject(new Error('ไฟล์รูปไม่ถูกต้อง'));
        img.onload = () => {
          const scale = Math.min(1, mw / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve({ base64: cv.toDataURL('image/jpeg', q), img });
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function inspectSlipFile(file, existingOrdersList) {
    const { base64, img } = await compressImageFile(file, 520, 0.72);
    const list = Array.isArray(existingOrdersList) ? existingOrdersList : Object.values(state.orders || {});
    let transRef = '';
    let isDuplicate = false;
    let status = 'no_qr';
    let note = '⚠️ แนบสลิปแล้ว • ไม่พบ QR ธนาคาร (โปรดตรวจยอดโอนด้วยตนเอง)';

    try {
      if (global.SapsongSlipCheck && typeof global.SapsongSlipCheck.inspectImage === 'function') {
        const chk = global.SapsongSlipCheck.inspectImage(img, list);
        if (chk) {
          transRef = chk.transRef || '';
          isDuplicate = Boolean(chk.isDuplicate);
          status = isDuplicate ? 'duplicate' : (transRef ? 'verified_qr' : 'no_qr');
          note = chk.customerMessage || note;
          return { base64, transRef, isDuplicate, status, note };
        }
      }
      if (typeof global.jsQR === 'function') {
        const sc = document.createElement('canvas');
        const maxScan = 800;
        const scale = Math.min(1, maxScan / Math.max(img.width, img.height));
        sc.width = Math.max(1, Math.round(img.width * scale));
        sc.height = Math.max(1, Math.round(img.height * scale));
        const ctx = sc.getContext('2d');
        ctx.drawImage(img, 0, 0, sc.width, sc.height);
        const qr = global.jsQR(ctx.getImageData(0, 0, sc.width, sc.height).data, sc.width, sc.height);
        if (qr && qr.data) {
          const m = qr.data.match(/02\d{2}([A-Za-z0-9]{10,})/);
          transRef = m ? m[1] : qr.data.slice(-18);
          isDuplicate = Boolean(transRef && list.some(o => o && o.status !== 'cancelled' && o.slipTransRef === transRef));
          if (isDuplicate) {
            status = 'duplicate';
            note = `🚨 พบสลิปซ้ำ! (Ref: ${transRef.slice(-8)}) เคยถูกใช้งานแล้ว`;
          } else {
            status = 'verified_qr';
            note = `✅ พบ QR สลิปธนาคาร (Ref: ${transRef.slice(-8)}) • ไม่ซ้ำ`;
          }
        }
      }
    } catch (e) {}

    return { base64, transRef, isDuplicate, status, note };
  }

  // ================= Sound & Thai Speech Synthesis =================
  let sharedAudioCtx = null;
  function getAudioCtx() {
    if (!sharedAudioCtx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (AC) sharedAudioCtx = new AC();
    }
    if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  }

  function playAlertBeep(type, volRatio) {
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      const v = Math.max(0.05, Math.min(1, num(volRatio, 0.8)));
      const tone = (freq, start, dur, wave) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave || 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
        gain.gain.setValueAtTime(v, ctx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + start);
        osc.stop(ctx.currentTime + start + dur);
      };
      if (type === 'cash') {
        tone(1318.5, 0, 0.14, 'sawtooth');
        tone(2637, 0.12, 0.35, 'triangle');
      } else if (type === 'alert') {
        tone(1050, 0, 0.15, 'square');
        tone(1450, 0.18, 0.3, 'square');
      } else {
        tone(880, 0, 0.25, 'triangle');
        tone(659.25, 0.22, 0.4, 'triangle');
      }
    } catch (e) {}
  }

  function speakThai(text, opts) {
    if (!('speechSynthesis' in global) || !text) return;
    try {
      global.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(String(text));
      u.lang = 'th-TH';
      u.rate = num(opts && opts.rate, 1.05);
      u.pitch = num(opts && opts.pitch, 1.0);
      u.volume = Math.max(0, Math.min(1, num(opts && opts.volume, 1)));
      const voices = global.speechSynthesis.getVoices() || [];
      const th = voices.find(v => (v.lang || '').toLowerCase().startsWith('th'));
      if (th) u.voice = th;
      global.speechSynthesis.speak(u);
    } catch (e) {}
  }

  // ================= Toast Notification & CSV Export =================
  function toast(msg, type) {
    let box = document.getElementById('egg-core-toast');
    if (!box) {
      box = document.createElement('div');
      box.id = 'egg-core-toast';
      box.className = 'no-print';
      box.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:160000;padding:10px 18px;border-radius:999px;font-family:Prompt,sans-serif;font-size:12px;font-weight:700;color:#fff;box-shadow:0 12px 30px rgba(0,0,0,0.28);max-width:92vw;text-align:center;transition:opacity .25s;pointer-events:none;';
      document.body.appendChild(box);
    }
    const bgMap = { success: '#059669', error: '#dc2626', warn: '#d97706', info: '#0f172a' };
    box.style.background = bgMap[type] || bgMap.info;
    box.textContent = String(msg || '');
    box.style.display = 'block';
    box.style.opacity = '1';
    clearTimeout(box.__t1);
    clearTimeout(box.__t2);
    box.__t1 = setTimeout(() => {
      box.style.opacity = '0';
      box.__t2 = setTimeout(() => { box.style.display = 'none'; }, 260);
    }, 3000);
  }

  function downloadCSV(filename, rows) {
    const csv = '\uFEFF' + rows.map(r =>
      r.map(v => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`).join(',')
    ).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ================= Offline-First Write Queue (Idempotent) =================
  let isFlushingQueue = false;

  function readOfflineQueue() {
    try {
      const arr = JSON.parse(localStorage.getItem(OFFLINE_QUEUE_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveOfflineQueue(arr) {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(arr || []));
    } catch (e) {}
    global.dispatchEvent(new CustomEvent('egg:offline-queue-changed', { detail: { count: (arr || []).length } }));
  }

  function getOfflineQueueCount() {
    return readOfflineQueue().length;
  }

  function queueOfflineWrite(op, relPath, data) {
    const q = readOfflineQueue();
    q.push({ id: 'oq-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), op, relPath, data, ts: Date.now() });
    saveOfflineQueue(q);
  }

  async function flushOfflineQueue() {
    if (isFlushingQueue || !eggRef || !state.isConnected) return 0;
    const q = readOfflineQueue();
    if (q.length === 0) return 0;
    isFlushingQueue = true;
    let flushed = 0;
    const remaining = [];
    for (let i = 0; i < q.length; i++) {
      const item = q[i];
      try {
        const ref = eggRef.child(item.relPath);
        if (item.op === 'update') await ref.update(item.data);
        else await ref.set(item.data);
        flushed++;
      } catch (e) {
        remaining.push(item);
      }
    }
    saveOfflineQueue(remaining);
    isFlushingQueue = false;
    if (flushed > 0) toast(`☁️ ซิงก์ข้อมูลออฟไลน์ขึ้นระบบแล้ว ${flushed} รายการ`, 'success');
    return flushed;
  }

  async function safeSet(relPath, data) {
    if (!eggRef) throw new Error('Database unavailable');
    if (!state.isConnected) {
      queueOfflineWrite('set', relPath, data);
      toast('📶 ไม่มีอินเทอร์เน็ต — บันทึกลงเครื่องไว้รอซิงก์อัตโนมัติแล้ว', 'warn');
      return { offline: true, path: relPath };
    }
    try {
      await eggRef.child(relPath).set(data);
      return { offline: false, path: relPath };
    } catch (e) {
      if (!navigator.onLine) {
        queueOfflineWrite('set', relPath, data);
        return { offline: true, path: relPath };
      }
      throw e;
    }
  }

  async function safeUpdate(relPath, patch) {
    if (!eggRef) throw new Error('Database unavailable');
    if (!state.isConnected) {
      queueOfflineWrite('update', relPath, patch);
      toast('📶 ออฟไลน์ — เก็บการอัปเดตไว้รอซิงก์แล้ว', 'warn');
      return { offline: true, path: relPath };
    }
    try {
      await eggRef.child(relPath).update(patch);
      return { offline: false, path: relPath };
    } catch (e) {
      if (!navigator.onLine) {
        queueOfflineWrite('update', relPath, patch);
        return { offline: true, path: relPath };
      }
      throw e;
    }
  }

  async function safePush(relPath, data) {
    if (!eggRef) throw new Error('Database unavailable');
    // Generate deterministic push key client-side so offline retry NEVER duplicates!
    const key = eggRef.child(relPath).push().key;
    const fullPath = `${relPath}/${key}`;
    const res = await safeSet(fullPath, data);
    return Object.assign({ key }, res);
  }

  if (db) {
    db.ref('.info/connected').on('value', snap => {
      state.isConnected = Boolean(snap.val());
      if (state.isConnected) flushOfflineQueue();
      global.dispatchEvent(new CustomEvent('egg:connection-changed', { detail: { connected: state.isConnected } }));
    });
  }
  global.addEventListener('online', () => {
    state.isConnected = true;
    flushOfflineQueue();
  });
  global.addEventListener('offline', () => {
    state.isConnected = false;
  });

  // ================= Atomic Firebase Transactions (No Race Conditions) =================
  function adjustGradeStock(gradeId, deltaEggs) {
    if (!eggRef || !gradeId || !deltaEggs) return Promise.resolve();
    const d = Math.round(num(deltaEggs, 0));
    return eggRef.child(`grades/${safeKey(gradeId)}/stockEggs`).transaction(cur => {
      return Math.max(0, Math.round(num(cur, 0) + d));
    });
  }

  function adjustWallet(walletKey, deltaAmount) {
    const allowed = ['shopCash', 'bankTransfer', 'driverCashPending', 'trayDepositLiability'];
    if (!eggRef || !allowed.includes(walletKey) || !deltaAmount) return Promise.resolve();
    const d = round2(deltaAmount);
    return eggRef.child(`_accounting/wallets/${walletKey}`).transaction(cur => {
      return round2(num(cur, 0) + d);
    });
  }

  function adjustCustomerBalances(phone, opts) {
    const clean = normalizePhone(phone);
    if (!eggRef || clean.length < 6) return Promise.resolve();
    const creditDelta = round2(opts && opts.creditDelta);
    const traysDelta = Math.round(num(opts && opts.traysDelta, 0));
    return eggRef.child(`customers/${clean}`).transaction(cur => {
      const base = cur && typeof cur === 'object' ? cur : {
        phone: clean,
        name: (opts && opts.name) || 'ลูกค้า',
        tier: (opts && opts.tier) || 'retail',
        creditLimit: 0,
        creditBalance: 0,
        borrowedTrays: 0,
        createdAt: Date.now()
      };
      if (opts && opts.name && (!base.name || base.name === 'ลูกค้า')) base.name = opts.name;
      base.creditBalance = Math.max(0, round2(num(base.creditBalance, 0) + creditDelta));
      base.borrowedTrays = Math.max(0, Math.round(num(base.borrowedTrays, 0) + traysDelta));
      base.updatedAt = Date.now();
      return base;
    });
  }

  async function deductFIFO(gradeId, eggsNeeded) {
    if (!eggRef || !gradeId) return;
    let remainingToDeduct = Math.max(0, Math.round(num(eggsNeeded, 0)));
    if (remainingToDeduct <= 0) return;

    await adjustGradeStock(gradeId, -remainingToDeduct);

    const lotsObj = state.lots || {};
    const activeLots = Object.entries(lotsObj)
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(l => l && l.gradeId === gradeId && num(l.remainingEggs, 0) > 0)
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || num(a.createdAt) - num(b.createdAt));

    const updates = {};
    for (const lot of activeLots) {
      if (remainingToDeduct <= 0) break;
      const avail = Math.round(num(lot.remainingEggs, 0));
      const take = Math.min(avail, remainingToDeduct);
      updates[`lots/${lot.key}/remainingEggs`] = avail - take;
      remainingToDeduct -= take;
    }
    if (Object.keys(updates).length > 0) {
      await eggRef.update(updates);
    }
  }

  // ================= Accounting Auto-Posting (Zero Double-Entry) =================
  async function postLedger(entry) {
    if (!eggRef || !entry) return null;
    const amt = round2(Math.abs(num(entry.amount, 0)));
    if (amt <= 0) return null;

    const ts = num(entry.ts, Date.now());
    const date = entry.date || formatLocalYMD(ts);
    const ym = date.slice(0, 7);

    const record = {
      date,
      ts,
      type: entry.type || 'income',          // income | expense | transfer | deposit_in | deposit_out | deposit_forfeit | loss
      costCenter: entry.costCenter || 'retail', // farm | retail | delivery | admin
      category: entry.category || 'อื่นๆ',
      vatCategory: entry.vatCategory || 'exempt', // exempt | vatable | none
      wallet: entry.wallet || 'shopCash',    // shopCash | bankTransfer | driverCashPending | ar_credit | ap_credit | none
      amount: amt,
      refType: entry.refType || 'manual',
      refId: entry.refId || '',
      houseId: entry.houseId || '',
      note: entry.note || '',
      actor: (state.currentStaff && state.currentStaff.name) || state.currentRole || 'owner'
    };

    const pushed = await safePush(`_accounting/ledger/${ym}`, record);

    // 1. Update wallets cleanly without double-counting
    const cashWallets = ['shopCash', 'bankTransfer', 'driverCashPending'];
    if (record.type === 'income' && cashWallets.includes(record.wallet)) {
      await adjustWallet(record.wallet, +amt);
    } else if (record.type === 'expense' && cashWallets.includes(record.wallet)) {
      await adjustWallet(record.wallet, -amt);
    } else if (record.type === 'deposit_in') {
      if (cashWallets.includes(record.wallet)) await adjustWallet(record.wallet, +amt);
      await adjustWallet('trayDepositLiability', +amt);
    } else if (record.type === 'deposit_out') {
      if (cashWallets.includes(record.wallet)) await adjustWallet(record.wallet, -amt);
      await adjustWallet('trayDepositLiability', -amt);
    } else if (record.type === 'deposit_forfeit') {
      // Cash was already received when deposit_in happened; only reduce liability
      await adjustWallet('trayDepositLiability', -amt);
    }

    // 2. Mirror expenses to _accounting/expenses for accounting-tax.js compatibility
    if (record.type === 'expense' && entry.skipMirror !== true) {
      await safePush('_accounting/expenses', {
        category: record.category,
        desc: `[${record.costCenter}] ${record.note || record.category}`,
        amount: amt,
        dateStr: date,
        dateTs: ts,
        ledgerKey: pushed.key,
        createdAt: ts
      });
    }

    // 3. Update monthlySummary counters for fast dashboard loading
    await eggRef.child(`_accounting/monthlySummary/${ym}`).transaction(cur => {
      const s = cur && typeof cur === 'object' ? cur : {
        incomeExempt: 0, incomeVatable: 0, incomeFarmOther: 0,
        expenseFarm: 0, expenseRetail: 0, expenseDelivery: 0, expenseAdmin: 0,
        lossTotal: 0
      };
      if (record.type === 'income' || record.type === 'deposit_forfeit') {
        if (record.vatCategory === 'vatable') s.incomeVatable = round2(num(s.incomeVatable) + amt);
        else if (record.costCenter === 'farm') s.incomeFarmOther = round2(num(s.incomeFarmOther) + amt);
        else s.incomeExempt = round2(num(s.incomeExempt) + amt);
      } else if (record.type === 'expense') {
        if (record.costCenter === 'farm') s.expenseFarm = round2(num(s.expenseFarm) + amt);
        else if (record.costCenter === 'delivery') s.expenseDelivery = round2(num(s.expenseDelivery) + amt);
        else if (record.costCenter === 'admin') s.expenseAdmin = round2(num(s.expenseAdmin) + amt);
        else s.expenseRetail = round2(num(s.expenseRetail) + amt);
      } else if (record.type === 'loss') {
        s.lossTotal = round2(num(s.lossTotal) + amt);
      }
      s.updatedAt = Date.now();
      return s;
    });

    return pushed;
  }

  // ================= Audit Log & Soft Delete Trash =================
  function logAudit(action, detail, meta) {
    if (!eggRef) return Promise.resolve();
    const ym = formatLocalYM();
    return eggRef.child(`auditLogs/${ym}`).push({
      action: String(action || 'UPDATE'),
      detail: String(detail || ''),
      meta: meta || null,
      role: state.currentRole || 'owner',
      actor: (state.currentStaff && state.currentStaff.name) || 'owner',
      ts: Date.now()
    }).catch(() => {});
  }

  async function softDelete(relPath, oldData, reason) {
    if (!eggRef || !relPath) return;
    await eggRef.child('trash').push({
      originalPath: relPath,
      data: oldData || null,
      reason: String(reason || 'ลบรายการ'),
      deletedBy: (state.currentStaff && state.currentStaff.name) || state.currentRole || 'owner',
      deletedAt: Date.now()
    });
    await eggRef.child(relPath).remove();
    await logAudit('SOFT_DELETE', `${relPath} (${reason || '-'})`);
  }

  async function restoreFromTrash(trashKey) {
    if (!eggRef || !trashKey) return false;
    const snap = await eggRef.child(`trash/${trashKey}`).once('value');
    const item = snap.val();
    if (!item || !item.originalPath || item.data == null) return false;
    await eggRef.child(item.originalPath).set(item.data);
    await eggRef.child(`trash/${trashKey}`).remove();
    await logAudit('RESTORE_TRASH', item.originalPath);
    return true;
  }

  // ================= RBAC Permission Control =================
  function setActiveRole(role, staffObj) {
    const valid = ROLE_PERMISSIONS[role] ? role : 'owner';
    state.currentRole = valid;
    state.currentStaff = staffObj || null;
    try {
      sessionStorage.setItem(`sapsong_egg_role_${SHOP_ID}`, JSON.stringify({ role: valid, staff: staffObj || null }));
    } catch (e) {}
    global.dispatchEvent(new CustomEvent('egg:role-changed', { detail: { role: valid, staff: staffObj || null } }));
  }

  function restoreSavedRole() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(`sapsong_egg_role_${SHOP_ID}`) || 'null');
      if (saved && saved.role && ROLE_PERMISSIONS[saved.role]) {
        state.currentRole = saved.role;
        state.currentStaff = saved.staff || null;
      }
    } catch (e) {}
  }

  function canAccess(permission) {
    const perms = ROLE_PERMISSIONS[state.currentRole] || ROLE_PERMISSIONS.owner;
    if (permission === 'farm' && state.config.bizMode === 'retail_only') return false;
    return perms.includes(permission);
  }

  // ================= Sapsong HUB Lock Gate & Broadcast =================
  function bindHubGate(callbacks) {
    const cb = callbacks || {};
    if (hubConfigRef) {
      hubConfigRef.on('value', snap => {
        const cfg = snap.val() || {};
        state.hubPayment = {
          promptpayId: cfg.promptpayId || '0855750995',
          accountName: cfg.accountName || 'Sapsong HUB'
        };
        if (typeof cb.onBroadcast === 'function') cb.onBroadcast(cfg.broadcast || null);
      });
    }
    if (hubShopRef) {
      hubShopRef.on('value', snap => {
        const m = snap.val();
        if (!m) {
          if (typeof cb.onLocked === 'function') {
            cb.onLocked('ไม่พบร้าน/ฟาร์มในระบบ', `รหัส "${SHOP_ID}" ยังไม่ได้ลงทะเบียนใน Sapsong HUB`);
          }
          return;
        }
        state.hubMeta = m;
        if (m.isSuspended) {
          if (typeof cb.onLocked === 'function') {
            cb.onLocked('บัญชีถูกระงับชั่วคราว', `ร้าน "${m.name || SHOP_ID}" ถูกระงับการใช้งาน`);
          }
          return;
        }
        if (m.planKey !== 'lifetime' && isExpired(m.expireDate)) {
          if (typeof cb.onLocked === 'function') {
            cb.onLocked('แพ็กเกจหมดอายุแล้ว', `หมดอายุเมื่อวันที่ ${m.expireDate}`);
          }
          return;
        }
        if (typeof cb.onReady === 'function') cb.onReady(m);
      });
    }
  }

  // ================= Starter / Demo Seed (1-Click Onboarding) =================
  async function seedDemoData() {
    if (!eggRef) return;
    const today = formatLocalYMD();
    const defaultPinHash = await sha256('123456');

    const demoGrades = {};
    Object.entries(DEFAULT_GRADES).forEach(([k, g]) => {
      demoGrades[k] = Object.assign({}, g, { stockEggs: k === 'cracked' ? 90 : 450 });
    });

    const payload = {
      config: Object.assign({}, DEFAULT_CONFIG, {
        farmName: (state.hubMeta && state.hubMeta.name) || `ฟาร์มไข่สด ${SHOP_ID}`,
        accountName: (state.hubMeta && state.hubMeta.name) || SHOP_ID,
        bizMode: 'full_farm'
      }),
      grades: demoGrades,
      lots: {
        ['lot_demo_1']: { date: today, houseId: 'h1', gradeId: 'g1', initialEggs: 450, remainingEggs: 450, source: 'farm', costPerEgg: 3.15, createdAt: Date.now() },
        ['lot_demo_2']: { date: today, houseId: 'h1', gradeId: 'g2', initialEggs: 450, remainingEggs: 450, source: 'farm', costPerEgg: 2.95, createdAt: Date.now() }
      },
      packaging: {
        paper_tray:  { id: 'paper_tray',  name: 'แผงกระดาษ 30 ฟอง', stock: 300, unitCost: 2.2, type: 'consumable' },
        pack_10:     { id: 'pack_10',     name: 'กล่องแพ็ก 10 ฟอง', stock: 150, unitCost: 3.5, type: 'consumable' },
        plastic_tray:{ id: 'plastic_tray',name: 'แผงพลาสติกหมุนเวียน', totalOwned: 200, inStock: 185, onTruck: 0, withCustomers: 15, damaged: 0, unitCost: 25, type: 'reusable' }
      },
      customers: {
        '0811112222': { phone: '0811112222', name: 'ร้านขนมป้าศรี (ลูกค้าส่ง)', tier: 'wholesale', creditLimit: 10000, creditBalance: 0, borrowedTrays: 10, customPrices: { g1: 118 }, createdAt: Date.now() },
        '0822223333': { phone: '0822223333', name: 'คาเฟ่บ้านสวน', tier: 'wholesale', creditLimit: 5000, creditBalance: 0, borrowedTrays: 5, createdAt: Date.now() }
      },
      drivers: {
        drv1: { id: 'drv1', name: 'พี่บ่าว (รถกระบะสาย A)', phone: '0891112222', pinHash: defaultPinHash, vehicle: 'truck', commPerTray: 1.5, active: true }
      },
      farm: {
        houses: {
          h1: { id: 'h1', name: 'โรงเรือน 1 (รุ่นหลัก)', breed: 'Hy-Line Brown', startDate: '2026-06-01', initialHens: 1000, currentHens: 985, purchaseCost: 210000, expectedSalvage: 45000, layingDays: 450, status: 'laying' },
          h2: { id: 'h2', name: 'โรงเรือน 2 (ไก่สาว)',  breed: 'Lohmann Brown', startDate: '2026-10-01', initialHens: 500,  currentHens: 498, purchaseCost: 105000, expectedSalvage: 22500, layingDays: 450, status: 'laying' }
        },
        feedStock: {
          feed924: { id: 'feed924', name: 'อาหารไก่ไข่ระยะไข่ (เบอร์ 924)', bagKg: 30, stockKg: 900, costPerKg: 16.5, minAlertKg: 300 }
        }
      },
      hr: {
        locations: {
          farm_main: { id: 'farm_main', name: 'ฟาร์มหลัก', lat: 7.7812, lng: 99.6345, radiusM: 250 }
        },
        employees: {
          EMP01: { id: 'EMP01', name: 'สมชาย (ดูแลเล้า 1)', phone: '0893334444', role: 'farm_worker', costCenter: 'farm', wageType: 'daily', wageRate: 400, otRatePerHr: 75, shiftType: 'split', shiftStart: '06:30', shiftEnd: '17:00', pinHash: defaultPinHash, mustChangePin: false, status: 'ACTIVE' },
          EMP02: { id: 'EMP02', name: 'น้องแนน (แคชเชียร์)', phone: '0895556666', role: 'cashier', costCenter: 'retail', wageType: 'monthly', wageRate: 12000, otRatePerHr: 80, shiftType: 'normal', shiftStart: '08:00', shiftEnd: '17:00', pinHash: defaultPinHash, mustChangePin: false, status: 'ACTIVE' }
        }
      },
      _accounting: {
        taxConfig: { entityType: 'individual', vatEnabled: false, vatMode: 'included', taxId: '', taxName: '', taxAddr: '', personalDeductions: 60000 },
        wallets: { shopCash: 5000, bankTransfer: 25000, driverCashPending: 0, trayDepositLiability: 225 },
        flockAssets: {
          h1: { purchaseCost: 210000, expectedSalvage: 45000, layingDays: 450, dailyAmortization: 366.67, accumulatedAmortization: 0, mortalityWriteOff: 0 },
          h2: { purchaseCost: 105000, expectedSalvage: 22500, layingDays: 450, dailyAmortization: 183.33, accumulatedAmortization: 0, mortalityWriteOff: 0 }
        }
      }
    };

    await eggRef.update(payload);
    await logAudit('SEED_DEMO', 'โหลดข้อมูลตัวอย่างฟาร์มไข่ไก่เริ่มต้น');
    toast('✅ โหลดข้อมูลตัวอย่างฟาร์มไข่ไก่เรียบร้อยแล้ว (PIN พนักงาน/คนขับเริ่มต้น: 123456)', 'success');
  }

  restoreSavedRole();

  global.EggCore = {
    FIREBASE_CONFIG,
    SUPER_ADMIN_EMAIL,
    SHOP_ID,
    EXPECTED_EMAIL,
    app,
    db,
    auth,
    eggRef,
    hubShopRef,
    hubConfigRef,
    DEFAULT_CONFIG,
    DEFAULT_GRADES,
    ROLES,
    ROLE_PERMISSIONS,
    state,
    // Helpers
    esc,
    safeImgUrl,
    num,
    round2,
    fmtMoney,
    fmtInt,
    safeKey,
    normalizePhone,
    genCode,
    formatLocalYMD,
    formatLocalYM,
    parseLocalDate,
    isExpired,
    daysBetween,
    formatThaiDateTime,
    eggsToDisplay,
    unitToEggs,
    haversineKm,
    calcDeliveryFee,
    sha256,
    buildPromptPayQR,
    renderQRToElement,
    compressImageFile,
    inspectSlipFile,
    playAlertBeep,
    speakThai,
    toast,
    downloadCSV,
    // Offline & Atomic Firebase
    queueOfflineWrite,
    flushOfflineQueue,
    getOfflineQueueCount,
    safeSet,
    safeUpdate,
    safePush,
    adjustGradeStock,
    adjustWallet,
    adjustCustomerBalances,
    deductFIFO,
    // Accounting, Audit, RBAC, Hub
    postLedger,
    logAudit,
    softDelete,
    restoreFromTrash,
    setActiveRole,
    canAccess,
    bindHubGate,
    seedDemoData
  };
})(window);