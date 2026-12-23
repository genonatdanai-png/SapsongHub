/* SAPSONG HUB — Universal Starter vs Pro Renewal Modal (v86)
 * Upgrades openRenewModal() across ALL 11 business back-office systems:
 *  - Tier 1: Starter (199/mo • 1,090/6m • 1,990/yr) — Core Storefront, POS, KDS, Bluetooth Print, Sales
 *  - Tier 2: Pro (299/mo • 1,649/6m • 2,990/yr) — Everything + Accounting/VAT, Cost Calc, Rider, CRM
 *  - Supports 14-day Free Trial (when allowFree30d enabled), Promo Codes, PromptPay EMVCo QR, Slip Scan
 *  - Sends planTier ('starter' | 'pro') to sapsong_hub_renewals so SuperAdmin auto-applies Feature Flags!
 */
(function () {
  'use strict';

  if (window.__sapsongRenewalTiersLoaded) return;
  window.__sapsongRenewalTiersLoaded = true;

  const page = (location.pathname.split('/').pop() || '').toLowerCase();
  const PAGE_BIZ = {
    'admin.html':          'food',
    'dimsum-admin.html':   'dimsum',
    'retail-admin.html':   'retail',
    'pharmacy-admin.html': 'pharmacy',
    'egg-admin.html':       'egg',
    'franchise-admin.html': 'franchise',
    'course-admin.html':   'course',
    'court-admin.html':    'court',
    'dorm-admin.html':     'dorm',
    'lotto-admin.html':    'lotto',
    'stock-admin.html':    'stock',
    'tailor-admin.html':   'tailor'
  };
  const bizType = PAGE_BIZ[page];
  if (!bizType) return;

  const params = new URLSearchParams(location.search);
  const SHOP_ID = (params.get('shop') || params.get('id') || (page === 'admin.html' ? 'pangnawat' : 'demo'))
    .trim().toLowerCase().replace(/[^a-z0-9-_]/g, '') || 'demo';

  const TIERS = {
    starter: {
      name: '🟢 แพ็กเกจ Starter',
      tagline: 'หน้าร้าน + POS + จอครัว + ปริ้นบิล + ยอดขายพื้นฐาน',
      prices: { 30: 199, 180: 1090, 365: 1990 },
      perks: ['✅ หน้าร้านออนไลน์ & สั่งผ่านมือถือ', '✅ ระบบ POS + จอครัว KDS + ปริ้นบิล Bluetooth', '✅ สรุปยอดขายพื้นฐานรายวัน/รายเดือน']
    },
    pro: {
      name: '👑 แพ็กเกจ Pro (แนะนำ)',
      tagline: 'ครบทุกอย่าง + บัญชีภาษี + ต้นทุนสูตร + ไรเดอร์ + CRM',
      prices: { 30: 299, 180: 1649, 365: 2990 },
      perks: ['✅ ได้ครบทุกอย่างใน Starter', '✅ 📒 บัญชีร้าน & เตรียมภาษี (VAT / ภ.พ.30)', '✅ 🧮 คำนวณต้นทุน & ผูกสูตรกำไรต่อเมนู', '✅ 🛵 ระบบไรเดอร์/จัดส่ง + 🎟️ คูปอง CRM']
    }
  };

  let hubConfig = {
    promptpayId: '0855750995',
    accountName: 'Sapsong HUB',
    promoCodes: {},
    pricing: {
      trialDays: 14,
      starter: { 30: 199, 180: 1090, 365: 1990 },
      pro:     { 30: 299, 180: 1649, 365: 2990 }
    }
  };

  function getActiveTiers() {
    const p = (hubConfig && hubConfig.pricing) || {};
    const st = p.starter || {};
    const pr = p.pro || {};
    return {
      trialDays: Math.max(1, Number(p.trialDays || 14)),
      starter: {
        ...TIERS.starter,
        prices: {
          30:  Number(st[30]  ?? TIERS.starter.prices[30]),
          180: Number(st[180] ?? TIERS.starter.prices[180]),
          365: Number(st[365] ?? TIERS.starter.prices[365])
        }
      },
      pro: {
        ...TIERS.pro,
        prices: {
          30:  Number(pr[30]  ?? TIERS.pro.prices[30]),
          180: Number(pr[180] ?? TIERS.pro.prices[180]),
          365: Number(pr[365] ?? TIERS.pro.prices[365])
        }
      }
    };
  }
  let shopMeta = {};
  let selectedTier = 'pro';
  let selectedDays = 30;
  let isFreeTrial = false;
  let appliedPromo = null;
  let slipBase64 = '';
  let slipTransRef = '';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Math.round(Number(n || 0)).toLocaleString('th-TH');

  function crc16(str) {
    let crc = 0xFFFF;
    for (let i = 0; i < str.length; i++) {
      crc ^= str.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) : (crc << 1);
    }
    return (crc & 0xFFFF).toString(16).toUpperCase().padStart(4, '0');
  }

  function buildPromptPayQR(ppId, amount) {
    const clean = String(ppId || '0855750995').replace(/[^0-9]/g, '');
    const tlv = (id, val) => id + String(val.length).padStart(2, '0') + val;
    let target = '';
    if (clean.length === 10) target = tlv('01', '0066' + clean.slice(1));
    else if (clean.length === 13) target = tlv('02', clean);
    else target = tlv('03', clean);
    const merchant = tlv('00', 'A000000677010111') + target;
    let p = tlv('00', '01') + tlv('01', amount > 0 ? '12' : '11') + tlv('29', merchant) + tlv('53', '764') + tlv('58', 'TH');
    if (amount > 0) p += tlv('54', Number(amount).toFixed(2));
    p += '6304';
    return p + crc16(p);
  }

  function injectStyles() {
    if (document.getElementById('sapsong-renew-tier-css')) return;
    const st = document.createElement('style');
    st.id = 'sapsong-renew-tier-css';
    st.textContent = `
      #ss-renew-modal { position:fixed; inset:0; z-index:178000; background:rgba(17,17,17,0.58); backdrop-filter:blur(6px); display:none; align-items:center; justify-content:center; padding:12px; font-family:'Prompt','Plus Jakarta Sans',sans-serif; }
      #ss-renew-modal.open { display:flex; }
      #ss-renew-card { width:100%; max-width:560px; max-height:92vh; background:#F7F7F5; color:#111111; border-radius:26px; overflow:hidden; display:flex; flex-direction:column; border:1px solid rgba(0,0,0,0.12); box-shadow:0 28px 70px rgba(0,0,0,0.34); }
      .ss-rt-tier { flex:1; padding:12px; border-radius:18px; border:2px solid rgba(0,0,0,0.08); background:#FFFFFF; cursor:pointer; text-align:left; transition:all .15s; }
      .ss-rt-tier.active { border-color:#111111; background:#111111; color:#FFFFFF; }
      .ss-rt-dur { flex:1; padding:8px 6px; border-radius:12px; border:1px solid rgba(0,0,0,0.12); background:#FFFFFF; color:#111111; font-size:12px; font-weight:700; cursor:pointer; text-align:center; }
      .ss-rt-dur.active { background:#111111; color:#FFFFFF; border-color:#111111; }
    `;
    document.head.appendChild(st);
  }

  function getCalcAmounts() {
    const activeTiers = getActiveTiers();
    if (isFreeTrial) return { days: activeTiers.trialDays, original: 0, discount: 0, final: 0 };
    const original = Number(activeTiers[selectedTier].prices[selectedDays] || 299);
    let discount = 0;
    if (appliedPromo && original > 0) {
      if (appliedPromo.type === 'percent') discount = Math.round(original * (Number(appliedPromo.value || 0) / 100));
      else discount = Number(appliedPromo.value || 0);
      discount = Math.min(original, Math.max(0, discount));
    }
    return { days: selectedDays, original, discount, final: Math.max(0, original - discount) };
  }

  function ensureModal() {
    if (document.getElementById('ss-renew-modal')) return;
    injectStyles();
    const ov = document.createElement('div');
    ov.id = 'ss-renew-modal';
    ov.innerHTML = `
      <div id="ss-renew-card">
        <div style="padding:14px 18px;background:#111111;color:#FFFFFF;display:flex;justify-content:space-between;align-items:center;">
          <div>
            <div style="font-size:16px;font-weight:800;">🔄 ต่ออายุแพ็กเกจ SAPSONG HUB</div>
            <div id="ss-rt-shop-lbl" style="font-size:11px;color:#A1A1AA;"></div>
          </div>
          <button type="button" id="ss-rt-close" style="background:rgba(255,255,255,0.16);color:#fff;border:none;width:32px;height:32px;border-radius:10px;font-size:18px;cursor:pointer;">&times;</button>
        </div>
        <div id="ss-rt-body" style="padding:16px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;"></div>
      </div>
    `;
    ov.addEventListener('click', e => { if (e.target === ov) ov.classList.remove('open'); });
    document.body.appendChild(ov);
    document.getElementById('ss-rt-close').onclick = () => ov.classList.remove('open');
  }

  function renderModal() {
    const body = document.getElementById('ss-rt-body');
    const shopLbl = document.getElementById('ss-rt-shop-lbl');
    if (!body) return;
    const shopName = (shopMeta && shopMeta.name) || (document.getElementById('nav-title') && document.getElementById('nav-title').textContent) || SHOP_ID;
    if (shopLbl) shopLbl.textContent = `${String(shopName).trim()} (${SHOP_ID})`;

    const canFree = Boolean(shopMeta && (shopMeta.allowFree30d === true || shopMeta.allowFree90d === true));
    const amt = getCalcAmounts();
    const activeTiers = getActiveTiers();
    const tierInfo = activeTiers[selectedTier];

    body.innerHTML = `
      ${canFree ? `
        <button type="button" id="ss-rt-trial-btn" style="width:100%;padding:10px 14px;border-radius:14px;border:2px solid ${isFreeTrial ? '#059669' : '#A7F3D0'};background:${isFreeTrial ? '#059669' : '#ECFDF5'};color:${isFreeTrial ? '#FFFFFF' : '#047857'};font-size:12.5px;font-weight:800;cursor:pointer;">
          🎁 ใช้สิทธิ์ทดลองฟรี ${activeTiers.trialDays} วัน (เปิดครบแบบ Pro • 0 บาท) ${isFreeTrial ? '✓ เลือกอยู่' : ''}
        </button>
      ` : ''}

      <div style="font-size:12px;font-weight:700;color:#6B7280;">1. เลือกระดับแพ็กเกจ</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${['starter', 'pro'].map(tk => {
          const t = activeTiers[tk];
          const isAct = !isFreeTrial && selectedTier === tk;
          return `
            <button type="button" class="ss-rt-tier ${isAct ? 'active' : ''}" data-tier="${tk}">
              <div style="font-size:13.5px;font-weight:800;">${t.name}</div>
              <div style="font-size:18px;font-weight:800;margin:4px 0;font-variant-numeric:tabular-nums;">฿${fmt(t.prices[30])}<span style="font-size:11px;font-weight:500;opacity:0.75;">/เดือน</span></div>
              <div style="font-size:10.5px;opacity:0.82;line-height:1.35;">${t.tagline}</div>
            </button>
          `;
        }).join('')}
      </div>

      <div style="background:#FFFFFF;border:1px solid rgba(0,0,0,0.08);border-radius:16px;padding:11px 13px;font-size:11.5px;display:flex;flex-direction:column;gap:4px;">
        <div style="font-weight:700;color:#111111;margin-bottom:2px;">สิ่งที่ได้รับใน ${isFreeTrial ? `🎁 ทดลองฟรี ${activeTiers.trialDays} วัน (Pro ครบ)` : tierInfo.name}:</div>
        ${(isFreeTrial ? activeTiers.pro.perks : tierInfo.perks).map(p => `<div style="color:#374151;">${p}</div>`).join('')}
      </div>

      ${!isFreeTrial ? `
        <div style="font-size:12px;font-weight:700;color:#6B7280;">2. เลือกระยะเวลา</div>
        <div style="display:flex;gap:8px;">
          ${[[30, '1 เดือน'], [180, '6 เดือน'], [365, '1 ปี (คุ้มสุด)']].map(([d, lbl]) => `
            <button type="button" class="ss-rt-dur ${selectedDays === d ? 'active' : ''}" data-days="${d}">
              <div>${lbl}</div>
              <div style="font-size:11px;opacity:0.85;">฿${fmt(tierInfo.prices[d])}</div>
            </button>
          `).join('')}
        </div>

        <div style="display:flex;gap:6px;">
          <input id="ss-rt-promo-inp" type="text" placeholder="🎟️ มีโค้ดส่วนลด? กรอกที่นี่..." value="${esc(appliedPromo ? appliedPromo.code : '')}" style="flex:1;padding:9px 12px;border-radius:12px;border:1px solid rgba(0,0,0,0.12);background:#FFFFFF;font-size:12.5px;text-transform:uppercase;outline:none;" />
          <button type="button" id="ss-rt-promo-btn" style="padding:9px 14px;border-radius:12px;border:none;background:#111111;color:#FFFFFF;font-size:12px;font-weight:700;cursor:pointer;">ใช้โค้ด</button>
        </div>
        ${appliedPromo ? `<div style="font-size:11.5px;color:#059669;font-weight:700;">✅ ใช้โค้ด ${esc(appliedPromo.code)} ลดไป ฿${fmt(amt.discount)}!</div>` : ''}
      ` : ''}

      <div style="background:#FFFFFF;border:1px solid rgba(0,0,0,0.08);border-radius:18px;padding:14px;text-align:center;">
        <div style="font-size:12px;color:#6B7280;">ยอดชำระสุทธิ</div>
        <div style="font-size:26px;font-weight:800;color:#111111;font-variant-numeric:tabular-nums;">฿${fmt(amt.final)}</div>
        ${amt.final > 0 ? `
          <div style="font-size:11.5px;color:#4B5563;margin-top:2px;">พร้อมเพย์: <strong>${esc(hubConfig.promptpayId)}</strong> (${esc(hubConfig.accountName)})</div>
          <div id="ss-rt-qr" style="display:flex;justify-content:center;margin:10px auto;"></div>
          <div style="text-align:left;margin-top:8px;">
            <label style="display:block;font-size:11.5px;font-weight:700;margin-bottom:4px;">📎 แนบสลิปการโอนเงิน</label>
            <input type="file" id="ss-rt-slip" accept="image/*" style="width:100%;font-size:12px;" />
            <div id="ss-rt-slip-msg" style="font-size:11.5px;margin-top:6px;font-weight:600;color:#047857;">${slipBase64 ? '✅ แนบสลิปพร้อมส่งแล้ว' : ''}</div>
            ${slipBase64 ? `<img src="${slipBase64}" style="max-height:140px;margin:8px auto 0;display:block;border-radius:12px;border:1px solid rgba(0,0,0,0.1);" />` : ''}
          </div>
        ` : `<div style="font-size:12px;font-weight:700;color:#059669;margin-top:6px;">🎁 ไม่ต้องโอนเงิน กดยืนยันเพื่อรับสิทธิ์ได้เลยครับ</div>`}
      </div>

      <button type="button" id="ss-rt-submit" style="width:100%;padding:12px;border-radius:9999px;border:none;background:#111111;color:#FFFFFF;font-size:14px;font-weight:800;cursor:pointer;">
        ${amt.final > 0 ? '✅ ส่งสลิปยืนยันการต่ออายุ' : `🎁 ยืนยันรับสิทธิ์ทดลองฟรี ${activeTiers.trialDays} วัน`}
      </button>
    `;

    // Bind events
    const trialBtn = document.getElementById('ss-rt-trial-btn');
    if (trialBtn) trialBtn.onclick = () => { isFreeTrial = !isFreeTrial; selectedTier = 'pro'; renderModal(); };
    body.querySelectorAll('.ss-rt-tier').forEach(b => {
      b.onclick = () => { isFreeTrial = false; selectedTier = b.dataset.tier; renderModal(); };
    });
    body.querySelectorAll('.ss-rt-dur').forEach(b => {
      b.onclick = () => { isFreeTrial = false; selectedDays = Number(b.dataset.days); renderModal(); };
    });

    const promoBtn = document.getElementById('ss-rt-promo-btn');
    if (promoBtn) {
      promoBtn.onclick = () => {
        const code = String((document.getElementById('ss-rt-promo-inp') || {}).value || '').trim().toUpperCase();
        if (!code) { appliedPromo = null; renderModal(); return; }
        const p = hubConfig.promoCodes && hubConfig.promoCodes[code];
        if (!p || p.active === false) return alert('❌ ไม่พบโค้ดส่วนลดนี้ หรือโค้ดถูกปิดใช้งานแล้ว');
        if (p.expireDate && new Date(p.expireDate + 'T23:59:59') < new Date()) return alert('❌ โค้ดส่วนลดนี้หมดอายุแล้วครับ');
        if (Number(p.maxUses || 0) > 0 && Number(p.usedCount || 0) >= Number(p.maxUses)) return alert('❌ โค้ดส่วนลดนี้ถูกใช้ครบสิทธิ์แล้วครับ');
        const orig = Number(activeTiers[selectedTier].prices[selectedDays] || 0);
        if (Number(p.minAmount || 0) > orig) return alert(`❌ โค้ดนี้ใช้ได้เมื่อยอดตั้งแต่ ฿${fmt(p.minAmount)} ขึ้นไปครับ`);
        appliedPromo = { ...p, code };
        renderModal();
      };
    }

    // Render PromptPay QR
    if (amt.final > 0) {
      const qrBox = document.getElementById('ss-rt-qr');
      const payload = buildPromptPayQR(hubConfig.promptpayId, amt.final);
      if (typeof window.QRCode === 'function') {
        try { new window.QRCode(qrBox, { text: payload, width: 156, height: 156 }); } catch (_) {}
      } else {
        const img = document.createElement('img');
        img.src = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(payload)}`;
        img.alt = 'PromptPay QR';
        img.style.cssText = 'width:156px;height:156px;border-radius:10px;';
        qrBox.appendChild(img);
      }
    }

    // Slip upload + optional jsQR scan
    const slipInp = document.getElementById('ss-rt-slip');
    if (slipInp) {
      slipInp.onchange = (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (!file) return;
        const r = new FileReader();
        r.onload = e => {
          const img = new Image();
          img.onload = () => {
            try {
              if (typeof window.jsQR === 'function') {
                const sc = document.createElement('canvas');
                const max = 800;
                let sw = img.width, sh = img.height;
                if (sw > max || sh > max) { if (sw > sh) { sh = Math.round(sh * max / sw); sw = max; } else { sw = Math.round(sw * max / sh); sh = max; } }
                sc.width = sw; sc.height = sh;
                const ctx = sc.getContext('2d');
                ctx.drawImage(img, 0, 0, sw, sh);
                const qr = window.jsQR(ctx.getImageData(0, 0, sw, sh).data, sw, sh);
                if (qr && qr.data) {
                  const m = qr.data.match(/02\d{2}([A-Za-z0-9]{10,})/);
                  slipTransRef = m ? m[1] : qr.data.slice(-16);
                } else slipTransRef = '';
              }
            } catch (_) { slipTransRef = ''; }
            const vc = document.createElement('canvas');
            const w = 500, h = Math.round((img.height / img.width) * 500) || 500;
            vc.width = w; vc.height = h;
            vc.getContext('2d').drawImage(img, 0, 0, w, h);
            slipBase64 = vc.toDataURL('image/jpeg', 0.72);
            renderModal();
          };
          img.src = e.target.result;
        };
        r.readAsDataURL(file);
      };
    }

    // Submit renewal
    document.getElementById('ss-rt-submit').onclick = async () => {
      if (amt.final > 0 && !slipBase64) return alert('กรุณาแนบสลิปการโอนเงินก่อนกดยืนยันครับ');
      if (typeof firebase === 'undefined' || !firebase.apps || !firebase.apps.length) return alert('ยังไม่เชื่อมต่อฐานข้อมูลครับ');
      const btn = document.getElementById('ss-rt-submit');
      btn.disabled = true; btn.textContent = '⏳ กำลังส่งคำขอ...';
      try {
        await firebase.database().ref('sapsong_hub_renewals').push({
          shopId: SHOP_ID,
          shopName: String(shopName).trim(),
          bizType,
          planTier: isFreeTrial ? 'pro' : selectedTier,
          days: amt.days,
          amount: amt.final,
          originalAmount: amt.original,
          discountAmount: amt.discount,
          promoCode: appliedPromo ? appliedPromo.code : '',
          slipImage: amt.final > 0 ? slipBase64 : '',
          slipTransRef: amt.final > 0 ? slipTransRef : '',
          status: 'pending',
          createdAt: Date.now()
        });
        if (window.SapsongPWA && window.SapsongPWA.triggerShopPush) {
          window.SapsongPWA.triggerShopPush(
            'superadmin',
            `💰 คำขอต่ออายุใหม่ (${SHOP_ID})`,
            `${String(shopName).trim()} • ${(isFreeTrial ? 'ทดลอง Pro' : selectedTier.toUpperCase())} ${amt.days} วัน • ฿${amt.final}`,
            './superadmin.html'
          );
        }
        document.getElementById('ss-renew-modal').classList.remove('open');
        alert('✅ ส่งคำขอต่ออายุเรียบร้อยแล้วครับ! รอแอดมิน HUB ตรวจสอบและอนุมัติสักครู่นะครับ');
      } catch (err) {
        alert('ส่งคำขอไม่สำเร็จ: ' + (err && err.message ? err.message : err));
      } finally {
        btn.disabled = false;
      }
    };
  }

  async function openTieredRenewModal() {
    ensureModal();
    slipBase64 = '';
    slipTransRef = '';
    appliedPromo = null;
    isFreeTrial = false;
    if (typeof firebase !== 'undefined' && firebase.apps && firebase.apps.length) {
      try {
        const db = firebase.database();
        const [cfgSnap, shopSnap] = await Promise.all([
          db.ref('sapsong_hub_config').once('value'),
          db.ref(`sapsong_hub_shops/${SHOP_ID}`).once('value')
        ]);
        if (cfgSnap.val()) hubConfig = Object.assign(hubConfig, cfgSnap.val());
        if (shopSnap.val()) {
          shopMeta = shopSnap.val();
          if (shopMeta.planTier === 'starter' || shopMeta.planTier === 'pro') selectedTier = shopMeta.planTier;
        }
      } catch (_) {}
    }
    renderModal();
    document.getElementById('ss-renew-modal').classList.add('open');
  }

  // Override ALL per-business renewal modal functions across all 11 admin systems
  const RENEW_FN_NAMES = [
    'openRenewModal',
    'openCourseRenewModal',
    'openArenaRenewModal',
    'openDormRenewModal',
    'openPharmacyRenewModal',
    'openRetailRenewModal',
    'openStockRenewModal',
    'openTailorRenewModal',
    'openDimsumRenewModal',
    'openLottoRenewModal',
    'openFranchiseRenewModal'
  ];

  function installOverride() {
    RENEW_FN_NAMES.forEach(fn => { window[fn] = openTieredRenewModal; });
    // If page (e.g. dimsum-admin / lotto-admin) has no renewal button in sidebar tools, mount one automatically
    const tools = document.getElementById('ss-nav-tools');
    if (tools && !document.getElementById('btn-sapsong-renew-auto')) {
      const hasExisting = Array.from(tools.querySelectorAll('button, a')).some(el => (el.textContent || '').includes('ต่ออายุ'));
      if (!hasExisting) {
        const b = document.createElement('button');
        b.type = 'button';
        b.id = 'btn-sapsong-renew-auto';
        b.className = 'ss-nav-btn';
        b.textContent = '🔄 ต่ออายุแพ็กเกจ';
        b.onclick = openTieredRenewModal;
        tools.appendChild(b);
      }
    }
  }
  installOverride();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', installOverride);
  setTimeout(installOverride, 700);
  setTimeout(installOverride, 1800);
})();
