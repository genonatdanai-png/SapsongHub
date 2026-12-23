/* SAPSONG HUB — Franchise Central Supply & B2B Delivery Core Engine (v90)
 * Shared across franchise.html (Branch Portal), franchise-admin.html (HQ Warehouse),
 * and franchise-rider.html (Delivery Drivers).
 *
 * Security & Integrity:
 *  - Salted SHA-256 PIN hashing for branch & rider accounts (never stores plaintext PINs)
 *  - Strict safe URL & HTML escaping helpers
 *  - EMVCo PromptPay QR generator (CRC16-CCITT)
 *  - Per-branch wholesale pricing resolver (custom override > tier price > base price)
 *  - Uses DOM printable modals with @media print (no unsafe popup HTML injection)
 */
(function (global) {
  'use strict';

  if (global.FranchiseCore) return;

  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyAhtvwqgAP-5-ITl1TIopqIWEFrZ2deQtg',
    authDomain: 'sapsonghub.firebaseapp.com',
    databaseURL: 'https://sapsonghub-default-rtdb.asia-southeast1.firebasedatabase.app',
    projectId: 'sapsonghub',
    storageBucket: 'sapsonghub.firebasestorage.app',
    messagingSenderId: '448301529212',
    appId: '1:448301529212:web:7366898a663dcbd556f1f9'
  };

  const SUPER_ADMIN_EMAIL = 'admingeno@ss.com';
  const ALT_ADMIN_EMAIL = 'admin@ss.com';

  const params = new URLSearchParams(location.search);
  const SHOP_ID = (params.get('shop') || params.get('id') || 'demo')
    .trim().toLowerCase().replace(/[^a-z0-9-_]/g, '') || 'demo';
  const EXPECTED_EMAIL = `${SHOP_ID}@ss.com`;
  const ROOT_PATH = `franchises_data/${SHOP_ID}`;

  function initFirebase() {
    if (typeof firebase === 'undefined') return null;
    if (!firebase.apps || !firebase.apps.length) {
      firebase.initializeApp(FIREBASE_CONFIG);
    }
    return firebase.database();
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function safeImgUrl(url) {
    const s = String(url || '').trim();
    if (/^(data:image\/(?:png|jpe?g|webp|gif);base64,|https?:\/\/|\.{0,2}\/)/i.test(s)) return s;
    return '';
  }

  function fmt(n) {
    const v = Number(n || 0);
    return Number.isInteger(v)
      ? v.toLocaleString('th-TH')
      : v.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmt0(n) {
    return Math.round(Number(n || 0)).toLocaleString('th-TH');
  }

  function fmtDateTime(ts) {
    if (!ts) return '-';
    const d = new Date(Number(ts));
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleString('th-TH', {
      day: '2-digit', month: 'short', year: '2-digit',
      hour: '2-digit', minute: '2-digit'
    });
  }

  function monthKey(ts) {
    const d = ts ? new Date(Number(ts)) : new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function monthLabel(ym) {
    const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
    if (!m) return String(ym || '-');
    const d = new Date(Number(m[1]), Number(m[2]) - 1, 1);
    return d.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' });
  }

  function slugKey(str) {
    return String(str || '').trim().toLowerCase()
      .replace(/[^a-z0-9ก-๙_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || ('k_' + Date.now());
  }

  function normCode(code) {
    return String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  }

  function isAllowedAdminEmail(email) {
    const em = String(email || '').trim().toLowerCase();
    return em === SUPER_ADMIN_EMAIL || em === ALT_ADMIN_EMAIL || em === EXPECTED_EMAIL;
  }

  // Salted SHA-256 hash using Web Crypto (with FNV/mixed fallback only if subtle missing)
  async function hashPin(scope, entityId, pin) {
    const cleanPin = String(pin || '').trim();
    const input = `sapsong-frn-v1:${SHOP_ID}:${scope}:${String(entityId || '').toUpperCase()}:${cleanPin}`;
    if (global.crypto && global.crypto.subtle && typeof TextEncoder !== 'undefined') {
      const buf = await global.crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
      return 's256_' + Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Deterministic fallback for non-HTTPS file:// previews
    let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
    for (let i = 0; i < input.length; i++) {
      const c = input.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 0x01000193);
      h2 ^= (c + i); h2 = Math.imul(h2, 0x85ebca6b);
    }
    return 'fb_' + (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
  }

  function crc16(str) {
    let crc = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
      }
    }
    return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
  }

  function buildPromptPayQR(ppId, amount) {
    const clean = String(ppId || '').replace(/[^0-9]/g, '');
    if (clean.length < 10) return '';
    const tlv = (id, val) => id + String(val.length).padStart(2, '0') + val;
    let target = '';
    if (clean.length === 10) target = tlv('01', '0066' + clean.slice(1));
    else if (clean.length === 13) target = tlv('02', clean);
    else target = tlv('03', clean);
    const merchant = tlv('00', 'A000000677010111') + target;
    let payload = tlv('00', '01') + tlv('01', amount > 0 ? '12' : '11') +
      tlv('29', merchant) + tlv('53', '764') + tlv('58', 'TH');
    if (amount > 0) payload += tlv('54', Number(amount).toFixed(2));
    payload += '6304';
    return payload + crc16(payload);
  }

  function renderQrInto(container, payload, size) {
    if (!container) return;
    container.innerHTML = '';
    if (!payload) return;
    const px = size || 168;
    if (typeof global.QRCode === 'function') {
      try {
        new global.QRCode(container, { text: payload, width: px, height: px });
        return;
      } catch (_) {}
    }
    const img = document.createElement('img');
    img.src = `https://api.qrserver.com/v1/create-qr-code/?size=${px}x${px}&data=${encodeURIComponent(payload)}`;
    img.alt = 'PromptPay QR';
    img.style.cssText = `width:${px}px;height:${px}px;border-radius:10px;display:block;margin:0 auto;`;
    container.appendChild(img);
  }

  const CARRIERS = {
    flash:    { label: 'Flash Express',   url: t => `https://www.flashexpress.co.th/fle/tracking?se=${encodeURIComponent(t)}` },
    kerry:    { label: 'KEX / Kerry',     url: t => `https://th.kex-express.com/th/track/?track=${encodeURIComponent(t)}` },
    jt:       { label: 'J&T Express',     url: t => `https://www.jtexpress.co.th/service/track?waybillNo=${encodeURIComponent(t)}` },
    thaipost: { label: 'ไปรษณีย์ไทย EMS', url: t => `https://track.thailandpost.co.th/?trackNumber=${encodeURIComponent(t)}` },
    nim:      { label: 'Nim Express',     url: t => `https://www.nimexpress.com/web/p/tracking?i=${encodeURIComponent(t)}` },
    van:      { label: 'รถขนส่ง / รถตู้',  url: () => '' },
    other:    { label: 'ขนส่งอื่นๆ',       url: () => '' }
  };

  const ORDER_STATUS = {
    pending:   { label: 'รอยืนยัน / ตรวจสลิป', cls: 'bg-amber-100 text-amber-800 border-amber-200', step: 1 },
    confirmed: { label: 'ยืนยันรับออเดอร์',     cls: 'bg-sky-100 text-sky-800 border-sky-200', step: 2 },
    packing:   { label: 'กำลังแพ็กของ',         cls: 'bg-indigo-100 text-indigo-800 border-indigo-200', step: 3 },
    shipping:  { label: 'กำลังจัดส่ง',           cls: 'bg-purple-100 text-purple-800 border-purple-200', step: 4 },
    delivered: { label: 'ส่งสำเร็จแล้ว',         cls: 'bg-emerald-100 text-emerald-800 border-emerald-200', step: 5 },
    cancelled: { label: 'ยกเลิกแล้ว',            cls: 'bg-rose-100 text-rose-700 border-rose-200', step: 0 }
  };

  const PAY_STATUS = {
    pending_review: { label: '⏳ รอตรวจสลิปโอน',     cls: 'bg-amber-100 text-amber-800' },
    paid:           { label: '✅ ชำระเงินแล้ว',        cls: 'bg-emerald-100 text-emerald-800' },
    credit_pending: { label: '💳 เครดิตวางบิลสิ้นเดือน', cls: 'bg-sky-100 text-sky-800' },
    unpaid:         { label: '⚠️ ยังไม่ชำระ',         cls: 'bg-slate-100 text-slate-700' },
    rejected:       { label: '❌ สลิปไม่ผ่าน',         cls: 'bg-rose-100 text-rose-700' }
  };

  const DEFAULT_TIERS = {
    standard: { name: 'Standard (ราคาส่งมาตรฐาน)', color: '#6B7280', discountPct: 0 },
    silver:   { name: 'Silver (สาขาประจำ)',       color: '#475569', discountPct: 0 },
    gold:     { name: 'Gold (สาขา VIP / วอลุ่มใหญ่)', color: '#B45309', discountPct: 0 }
  };

  /**
   * Resolves exact wholesale unit price for a specific branch:
   * Priority 1: branch.customPrices[prodKey] (explicit per-branch override)
   * Priority 2: product.tierPrices[branch.tierId] (explicit tier price)
   * Priority 3: product.price * (1 - tier.discountPct/100) (tier default % discount)
   * Priority 4: product.price (base wholesale price)
   */
  function resolveBranchPrice(product, branch, tiersMap) {
    const base = Math.max(0, Number((product && product.price) || 0));
    if (!product || !branch) return { price: base, basePrice: base, source: 'base', badge: '' };

    const pid = product.id || product._key || '';
    const customMap = branch.customPrices || {};
    if (pid && customMap[pid] !== undefined && customMap[pid] !== null && customMap[pid] !== '') {
      const cp = Number(customMap[pid]);
      if (!isNaN(cp) && cp >= 0) {
        return { price: cp, basePrice: base, source: 'custom', badge: 'ราคาเฉพาะสาขา' };
      }
    }

    const tierId = branch.tierId || 'standard';
    const tierPrices = product.tierPrices || {};
    if (tierPrices[tierId] !== undefined && tierPrices[tierId] !== null && tierPrices[tierId] !== '') {
      const tp = Number(tierPrices[tierId]);
      if (!isNaN(tp) && tp >= 0) {
        const tierName = (tiersMap && tiersMap[tierId] && tiersMap[tierId].name) || tierId;
        return { price: tp, basePrice: base, source: 'tier', badge: `ราคา ${String(tierName).split(' ')[0]}` };
      }
    }

    const tInfo = (tiersMap && tiersMap[tierId]) || null;
    if (tInfo && Number(tInfo.discountPct || 0) > 0) {
      const pct = Math.min(90, Math.max(0, Number(tInfo.discountPct)));
      const dp = Math.round(base * (1 - pct / 100) * 100) / 100;
      return { price: dp, basePrice: base, source: 'tier_pct', badge: `ลด ${pct}%` };
    }

    return { price: base, basePrice: base, source: 'base', badge: '' };
  }

  function calcBranchCreditUsed(branchId, ordersMap, statementsMap) {
    let used = 0;
    Object.values(ordersMap || {}).forEach(o => {
      if (!o || o.branchId !== branchId) return;
      if (o.status === 'cancelled') return;
      if (o.paymentMethod === 'credit' && o.paymentStatus !== 'paid' && !o.billingStatementId) {
        used += Math.max(0, Number(o.totalAmount || 0));
      }
    });
    Object.values(statementsMap || {}).forEach(st => {
      if (!st || st.branchId !== branchId) return;
      if (st.status !== 'paid') {
        used += Math.max(0, Number(st.totalAmount || 0));
      }
    });
    return Math.round(used * 100) / 100;
  }

  function compressImageToDataUrl(file, maxWidth, quality) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('No file selected'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('อ่านไฟล์รูปไม่สำเร็จ'));
      reader.onload = ev => {
        const img = new Image();
        img.onerror = () => reject(new Error('ไฟล์ไม่ใช่รูปภาพที่รองรับ'));
        img.onload = () => {
          const max = maxWidth || 800;
          let w = img.width, h = img.height;
          if (w > max || h > max) {
            if (w >= h) { h = Math.round((h * max) / w); w = max; }
            else { w = Math.round((w * max) / h); h = max; }
          }
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve({
            dataUrl: c.toDataURL('image/jpeg', quality || 0.74),
            img
          });
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function exportCSV(filename, rows) {
    const csv = rows.map(r => r.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function toast(msg, type) {
    let el = document.getElementById('frn-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'frn-toast';
      el.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:200000;padding:10px 18px;border-radius:9999px;font-family:Prompt,sans-serif;font-size:13px;font-weight:700;box-shadow:0 14px 36px rgba(0,0,0,0.22);transition:opacity .2s;max-width:92vw;text-align:center;';
      document.body.appendChild(el);
    }
    const colors = {
      ok:   'background:#059669;color:#FFFFFF;',
      warn: 'background:#D97706;color:#FFFFFF;',
      err:  'background:#BE123C;color:#FFFFFF;',
      info: 'background:#111111;color:#FFFFFF;'
    };
    el.style.cssText = el.style.cssText.replace(/background:[^;]+;color:[^;]+;/g, '') + (colors[type] || colors.info);
    el.textContent = String(msg || '');
    el.style.opacity = '1';
    el.style.display = 'block';
    clearTimeout(el._hideTimer);
    el._hideTimer = setTimeout(() => { el.style.opacity = '0'; setTimeout(() => { el.style.display = 'none'; }, 220); }, 2800);
  }

  function watchHubLock(db, onState) {
    db.ref(`sapsong_hub_shops/${SHOP_ID}`).on('value', snap => {
      const meta = snap.val();
      const overlay = document.getElementById('sapsong-lock-overlay');
      const titleEl = document.getElementById('sapsong-lock-title');
      const msgEl = document.getElementById('sapsong-lock-msg');
      const expireEl = document.getElementById('nav-expire');
      let locked = false;
      if (meta) {
        const isLife = meta.planKey === 'lifetime' || meta.expireDate === '9999-12-31';
        const expired = !isLife && meta.expireDate && new Date(meta.expireDate + 'T23:59:59') < new Date();
        if (meta.isSuspended) {
          locked = true;
          if (titleEl) titleEl.textContent = 'บัญชีถูกระงับการใช้งานชั่วคราว';
          if (msgEl) msgEl.textContent = 'กรุณาติดต่อผู้ดูแลระบบ SAPSONG HUB หรือกดต่ออายุแพ็กเกจ';
        } else if (expired) {
          locked = true;
          if (titleEl) titleEl.textContent = 'แพ็กเกจหมดอายุแล้ว';
          if (msgEl) msgEl.textContent = `หมดอายุเมื่อวันที่ ${meta.expireDate} กรุณาต่ออายุเพื่อใช้งานต่อ`;
        }
        if (expireEl) {
          expireEl.textContent = isLife
            ? '∞ ตลอดชีพ (VIP)'
            : `หมดอายุ: ${meta.expireDate || '-'}`;
        }
      } else if (expireEl) {
        expireEl.textContent = `คลัง: ${SHOP_ID}`;
      }
      if (overlay) overlay.classList.toggle('hidden', !locked);
      if (typeof onState === 'function') onState({ meta: meta || {}, locked });
    });
  }

  function generateOrderNo(prefix) {
    const d = new Date();
    const ymd = `${String(d.getFullYear()).slice(-2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const rand = Math.floor(1000 + Math.random() * 9000);
    return `${prefix || 'FRN'}-${ymd}-${rand}`;
  }

  global.FranchiseCore = {
    FIREBASE_CONFIG,
    SUPER_ADMIN_EMAIL,
    ALT_ADMIN_EMAIL,
    SHOP_ID,
    EXPECTED_EMAIL,
    ROOT_PATH,
    CARRIERS,
    ORDER_STATUS,
    PAY_STATUS,
    DEFAULT_TIERS,
    initFirebase,
    esc,
    safeImgUrl,
    fmt,
    fmt0,
    fmtDateTime,
    monthKey,
    monthLabel,
    slugKey,
    normCode,
    isAllowedAdminEmail,
    hashPin,
    buildPromptPayQR,
    renderQrInto,
    resolveBranchPrice,
    calcBranchCreditUsed,
    compressImageToDataUrl,
    exportCSV,
    toast,
    watchHubLock,
    generateOrderNo
  };
})(window);
