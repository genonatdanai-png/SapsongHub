/* SAPSONG HUB — SuperAdmin Pro Suite (v84)
 * 6 Full SaaS Management Modules for superadmin.html:
 *  1. SaaS Revenue Analytics (MRR, Active Rate, 6-Month Bar Chart, 11-Business Breakdown)
 *  2. 1-Click Renewal Follow-up Center (Expired / <=3d / <=7d / Trial 14d + LINE Copy + Quick Renew)
 *  3. Affiliate / Agent Commission Manager (Create Agents, Assign Shops, Auto Commission, Payout to Ledger)
 *  4. Support Ticket Inbox + Per-Shop Private CRM Notes
 *  5. Per-Shop Feature Flags (Starter vs Pro Presets + Live Toggle for Accounting, Cost Calc, Rider, CRM)
 *  6. Audit Log (Auto-hooks all SuperAdmin actions + CSV Export) & Live Shop Health Scanner
 */
(function () {
  'use strict';

  if (window.__sapsongSuperAdminProLoaded) return;
  window.__sapsongSuperAdminProLoaded = true;

  const pageName = (location.pathname.split('/').pop() || '').toLowerCase();
  if (pageName !== 'superadmin.html') return;

  const BIZ_META = {
    food:     { label: '🍜 ร้านอาหาร',      root: 'shops_data',     admin: 'admin.html',          checkNode: 'orders' },
    course:   { label: '🎓 คอร์สเรียน',      root: 'courses_data',   admin: 'course-admin.html',   checkNode: 'orders' },
    dorm:     { label: '🏠 หอพัก/ห้องเช่า',   root: 'dorms_data',     admin: 'dorm-admin.html',     checkNode: 'bills' },
    stock:    { label: '📦 คลังสินค้า',       root: 'stocks_data',    admin: 'stock-admin.html',    checkNode: 'items' },
    court:    { label: '⚽ สนามกีฬา',        root: 'courts_data',    admin: 'court-admin.html',    checkNode: 'bookings' },
    tailor:   { label: '✂️ ร้านตัดเสื้อ',     root: 'tailors_data',   admin: 'tailor-admin.html',   checkNode: 'orders' },
    lotto:    { label: '🎟️ แผงลอตเตอรี่',    root: 'lottos_data',    admin: 'lotto-admin.html',    checkNode: 'orders' },
    dimsum:   { label: '🥟 ร้านติ่มซำ',       root: 'dimsums_data',   admin: 'dimsum-admin.html',   checkNode: 'orders' },
    retail:   { label: '🏪 ค้าปลีก POS',     root: 'retails_data',   admin: 'retail-admin.html',   checkNode: 'sales' },
    pharmacy: { label: '💊 ร้านขายยา',       root: 'pharmacys_data', admin: 'pharmacy-admin.html', checkNode: 'sales' },
    egg:       { label: '🥚 ฟาร์มไข่ไก่',     root: 'eggs_data',       admin: 'egg-admin.html',       checkNode: 'orders' },
    franchise: { label: '🏢 แฟรนไชส์ B2B',   root: 'franchises_data', admin: 'franchise-admin.html', checkNode: 'orders' }
  };

  const FEATURE_DEFS = [
    { key: 'accounting', label: '📒 บัญชี & ภาษี (VAT)' },
    { key: 'costCalc',   label: '🧮 คำนวณต้นทุน' },
    { key: 'rider',      label: '🛵 ไรเดอร์/จัดส่ง' },
    { key: 'crm',        label: '🎟️ คูปอง & CRM' }
  ];

  const state = {
    shops: [],
    renewals: [],
    ledger: [],
    agents: {},
    tickets: [],
    audit: [],
    healthMap: {},
    hubConfig: {},
    selectedShopIds: new Set(),
    opsSubTab: 'pricing',
    followupFilter: 'all',
    ticketSubTab: 'tickets',
    flagSearch: '',
    crmSearch: '',
    bound: false
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Math.round(Number(n || 0)).toLocaleString('th-TH');

  function getDb() {
    if (typeof firebase === 'undefined' || !firebase.apps || !firebase.apps.length) return null;
    return firebase.database();
  }

  function getAdminEmail() {
    try { return (firebase.auth().currentUser && firebase.auth().currentUser.email) || 'admingeno@ss.com'; } catch (_) { return 'admingeno@ss.com'; }
  }

  function daysLeft(expireDate) {
    if (!expireDate || expireDate === '9999-12-31') return 99999;
    const end = new Date(expireDate + 'T23:59:59');
    if (isNaN(end.getTime())) return 0;
    return Math.ceil((end.getTime() - Date.now()) / 86400000);
  }

  function toast(msg) {
    if (typeof window.showToast === 'function') window.showToast(msg);
    else alert(msg);
  }

  function injectStyles() {
    if (document.getElementById('sap-pro-css')) return;
    const st = document.createElement('style');
    st.id = 'sap-pro-css';
    st.textContent = `
      .sap-kpi-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:12px; margin-bottom:18px; }
      .sap-kpi { background:#FFFFFF; border:1px solid rgba(0,0,0,0.08); border-radius:18px; padding:16px; }
      .sap-kpi-lbl { font-size:11.5px; font-weight:600; color:#6B7280; margin-bottom:6px; }
      .sap-kpi-val { font-size:24px; font-weight:800; color:#111111; font-variant-numeric:tabular-nums; }
      .sap-kpi-sub { font-size:11px; color:#6B7280; margin-top:4px; }
      .sap-panel { background:#FFFFFF; border:1px solid rgba(0,0,0,0.08); border-radius:20px; padding:16px; margin-bottom:16px; }
      .sap-title { font-size:15px; font-weight:800; color:#111111; margin:0 0 12px 0; display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; }
      .sap-bars { display:flex; align-items:flex-end; gap:10px; height:170px; padding:12px 6px 4px; border-bottom:1px solid rgba(0,0,0,0.08); }
      .sap-bar-col { flex:1; display:flex; flex-direction:column; align-items:center; gap:6px; min-width:36px; height:100%; justify-content:flex-end; }
      .sap-bar-fill { width:100%; max-width:44px; background:#111111; border-radius:10px 10px 4px 4px; min-height:4px; transition:height .3s ease; }
      .sap-bar-val { font-size:10.5px; font-weight:700; color:#111111; font-variant-numeric:tabular-nums; }
      .sap-bar-lbl { font-size:11px; color:#6B7280; font-weight:600; }
      .sap-pill { display:inline-flex; align-items:center; gap:5px; padding:6px 13px; border-radius:9999px; font-size:12px; font-weight:600; border:1px solid rgba(0,0,0,0.10); background:#F7F7F5; color:#374151; cursor:pointer; }
      .sap-pill.active { background:#111111; color:#FFFFFF; border-color:#111111; }
      .sap-btn { display:inline-flex; align-items:center; justify-content:center; gap:5px; padding:7px 13px; border-radius:12px; font-size:12px; font-weight:700; border:1px solid rgba(0,0,0,0.10); background:#FFFFFF; color:#111111; cursor:pointer; transition:all .15s; }
      .sap-btn:hover { background:#F3F4F6; }
      .sap-btn-ink { background:#111111; color:#FFFFFF; border-color:#111111; }
      .sap-btn-ink:hover { background:#27272A; }
      .sap-btn-ok { background:#059669; color:#FFFFFF; border-color:#059669; }
      .sap-btn-ok:hover { background:#047857; }
      .sap-btn-danger { background:#FFF1F2; color:#BE123C; border-color:#FECDD3; }
      .sap-inp { padding:8px 12px; border-radius:12px; border:1px solid rgba(0,0,0,0.12); background:#FFFFFF; font-size:13px; font-family:inherit; outline:none; box-sizing:border-box; }
      .sap-inp:focus { border-color:#111111; }
      .sap-table { width:100%; border-collapse:collapse; font-size:12.5px; }
      .sap-table th { text-align:left; padding:9px 10px; border-bottom:1px solid rgba(0,0,0,0.08); color:#6B7280; font-size:11px; text-transform:uppercase; }
      .sap-table td { padding:10px; border-bottom:1px solid rgba(0,0,0,0.05); vertical-align:middle; }
      .sap-badge { display:inline-flex; align-items:center; padding:3px 9px; border-radius:9999px; font-size:11px; font-weight:700; }
      .sap-b-ok { background:#ECFDF5; color:#047857; }
      .sap-b-warn { background:#FFFBEB; color:#B45309; }
      .sap-b-err { background:#FFF1F2; color:#BE123C; }
      .sap-b-muted { background:#F3F4F6; color:#4B5563; }
      .sap-toggle { display:inline-flex; align-items:center; gap:6px; padding:5px 10px; border-radius:9999px; font-size:11.5px; font-weight:600; border:1px solid rgba(0,0,0,0.10); cursor:pointer; user-select:none; }
      .sap-toggle.on { background:#ECFDF5; color:#047857; border-color:#A7F3D0; }
      .sap-toggle.off { background:#F3F4F6; color:#9CA3AF; border-color:#E5E7EB; text-decoration:line-through; }
      @media (max-width:768px) { .sap-table-wrap { overflow-x:auto; } }
      @media print {
        body.sap-printing-receipt > *:not(#sap-receipt-modal) { display:none !important; }
        body.sap-printing-receipt #sap-receipt-modal { position:static !important; background:#fff !important; padding:0 !important; display:block !important; }
        body.sap-printing-receipt #sap-receipt-sheet { box-shadow:none !important; border:none !important; margin:0 auto !important; }
        body.sap-printing-receipt .no-print { display:none !important; }
      }
    `;
    document.head.appendChild(st);
  }

  // ==================== AUDIT LOG HELPER ====================
  function logAudit(action, target, detail) {
    const db = getDb();
    if (!db) return;
    try {
      db.ref('sapsong_hub_audit').push({
        action: String(action || ''),
        target: String(target || ''),
        detail: String(detail || ''),
        admin: getAdminEmail(),
        createdAt: Date.now()
      });
    } catch (_) {}
  }

  function installAuditHooks() {
    if (window.__sapAuditHooked) return;
    window.__sapAuditHooked = true;
    const hooks = [
      ['saveShopItem', (args) => ['บันทึก/แก้ไขร้าน', (args[0] && args[0].id) || '', (args[0] && args[0].name) || '']],
      ['confirmCustomRenew', () => [
        'ต่ออายุร้าน (กำหนดเอง)',
        ((document.getElementById('renewShopTitle') || {}).textContent || '').trim().slice(0, 60),
        `+${(document.getElementById('renew-days') || {}).value || 0} วัน / ฿${(document.getElementById('renew-price') || {}).value || 0}`
      ]],
      ['toggleSuspend', (args) => {
        const idx = args[0];
        const s = (Array.isArray(window.shops) && window.shops[idx]) || state.shops[idx];
        return ['สลับสถานะระงับร้าน', s ? s.id : String(idx), s ? (s.isSuspended ? 'เปิดใช้งาน' : 'ระงับร้าน') : ''];
      }],
      ['deleteShop', (args) => {
        const idx = args[0];
        const s = (Array.isArray(window.shops) && window.shops[idx]) || state.shops[idx];
        return ['ลบร้านค้า', s ? s.id : String(idx), s ? (s.name || '') : ''];
      }],
      ['approveRenewalRequest', (args) => {
        const r = state.renewals.find(x => x.key === args[0]);
        return ['อนุมัติสลิปต่ออายุ', r ? r.shopId : String(args[0]), r ? `+${r.days || 0} วัน / ฿${r.amount || r.price || 0}` : ''];
      }],
      ['savePromoCode', () => [
        'สร้าง/แก้โค้ดส่วนลด',
        ((document.getElementById('promo-code') || {}).value || '').trim().toUpperCase(),
        `มูลค่า ${(document.getElementById('promo-value') || {}).value || ''}`
      ]]
    ];
    hooks.forEach(([fnName, buildMeta]) => {
      const orig = window[fnName];
      if (typeof orig !== 'function') return;
      window[fnName] = function () {
        let meta = null;
        try { meta = buildMeta(arguments); } catch (_) {}
        const res = orig.apply(this, arguments);
        try {
          if (meta && meta[0]) logAudit(meta[0], meta[1], meta[2]);
        } catch (_) {}
        return res;
      };
    });
  }

  // ==================== 1. SAAS ANALYTICS ====================
  function renderAnalytics() {
    const el = document.getElementById('sec-analytics');
    if (!el) return;
    const total = state.shops.length;
    const activeShops = state.shops.filter(s => !s.isSuspended && daysLeft(s.expireDate) >= 0);
    const expiring7 = state.shops.filter(s => !s.isSuspended && daysLeft(s.expireDate) >= 0 && daysLeft(s.expireDate) <= 7);
    const activeRate = total > 0 ? Math.round((activeShops.length / total) * 100) : 0;

    // Estimated MRR from active paid shops
    let estMrr = 0;
    activeShops.forEach(s => {
      if (s.planKey === 'lifetime' || s.expireDate === '9999-12-31') return;
      const p = Number(s.price || 0);
      const d = Number(s.days || 30);
      if (p > 0 && d > 0) estMrr += (p / d) * 30;
    });

    // Real income this month & 6-month trend from ledger
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      const lbl = dt.toLocaleDateString('th-TH', { month: 'short' });
      months.push({ key, lbl, inc: 0, exp: 0 });
    }
    const monthMap = Object.fromEntries(months.map(m => [m.key, m]));
    state.ledger.forEach(it => {
      if (!it || !it.createdAt) return;
      const dt = new Date(it.createdAt);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (!monthMap[key]) return;
      if (it.type === 'expense') monthMap[key].exp += Number(it.amount || 0);
      else monthMap[key].inc += Number(it.amount || 0);
    });
    const thisMonthInc = months[months.length - 1].inc;
    const maxInc = Math.max(1, ...months.map(m => m.inc));

    // Breakdown by 11 business types
    const bizStats = Object.entries(BIZ_META).map(([code, meta]) => {
      const list = state.shops.filter(s => (s.bizType || 'food') === code);
      const act = list.filter(s => !s.isSuspended && daysLeft(s.expireDate) >= 0).length;
      return { code, label: meta.label, count: list.length, active: act };
    }).sort((a, b) => b.count - a.count);
    const maxBiz = Math.max(1, ...bizStats.map(b => b.count));

    el.innerHTML = `
      <div class="sap-title">
        <span>📊 ภาพรวมรายได้ & การเติบโต SaaS (SAPSONG HUB Analytics)</span>
        <span class="sap-badge sap-b-ok">อัปเดตเรียลไทม์</span>
      </div>
      <div class="sap-kpi-grid">
        <div class="sap-kpi">
          <div class="sap-kpi-lbl">รายได้ประจำเดือนประมาณการ (MRR)</div>
          <div class="sap-kpi-val" style="color:#059669;">฿${fmt(estMrr)}</div>
          <div class="sap-kpi-sub">คำนวณจากร้านที่กำลังใช้งาน (ไม่รวม VIP)</div>
        </div>
        <div class="sap-kpi">
          <div class="sap-kpi-lbl">เงินเข้าจริงเดือนนี้ (Ledger)</div>
          <div class="sap-kpi-val">฿${fmt(thisMonthInc)}</div>
          <div class="sap-kpi-sub">รายจ่ายเดือนนี้ ฿${fmt(months[months.length - 1].exp)}</div>
        </div>
        <div class="sap-kpi">
          <div class="sap-kpi-lbl">อัตราใช้งานต่อเนื่อง (Active Rate)</div>
          <div class="sap-kpi-val">${activeRate}%</div>
          <div class="sap-kpi-sub">${activeShops.length} จาก ${total} ร้านทั้งหมด</div>
        </div>
        <div class="sap-kpi">
          <div class="sap-kpi-lbl">ใกล้หมดอายุใน 7 วัน</div>
          <div class="sap-kpi-val" style="color:${expiring7.length > 0 ? '#D97706' : '#111111'};">${expiring7.length} ร้าน</div>
          <div class="sap-kpi-sub"><a href="#" onclick="switchHubSection('followup');return false;" style="color:#111111;font-weight:700;">ไปศูนย์ตามต่ออายุ →</a></div>
        </div>
      </div>

      <div class="sap-panel">
        <div class="sap-title"><span>📈 กราฟรายได้เข้า HUB ย้อนหลัง 6 เดือน</span></div>
        <div class="sap-bars">
          ${months.map(m => {
            const pct = Math.max(4, Math.round((m.inc / maxInc) * 100));
            return `
              <div class="sap-bar-col">
                <div class="sap-bar-val">${m.inc > 0 ? '฿' + fmt(m.inc) : '0'}</div>
                <div class="sap-bar-fill" style="height:${pct}%;"></div>
                <div class="sap-bar-lbl">${esc(m.lbl)}</div>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="sap-panel">
        <div class="sap-title"><span>🏢 สัดส่วนร้านค้าแยกตาม 11 ประเภทธุรกิจ</span></div>
        <div style="display:flex;flex-direction:column;gap:9px;">
          ${bizStats.map(b => {
            const w = Math.round((b.count / maxBiz) * 100);
            return `
              <div style="display:grid;grid-template-columns:155px 1fr 86px;align-items:center;gap:10px;font-size:12.5px;">
                <div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(b.label)}</div>
                <div style="height:10px;background:#F3F4F6;border-radius:99px;overflow:hidden;">
                  <div style="height:100%;width:${w}%;background:#111111;border-radius:99px;"></div>
                </div>
                <div style="text-align:right;font-weight:700;font-variant-numeric:tabular-nums;">${b.count} ร้าน <span style="color:#059669;font-size:11px;">(${b.active})</span></div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // ==================== 2. RENEWAL FOLLOW-UP CENTER ====================
  function renderFollowup() {
    const el = document.getElementById('sec-followup');
    if (!el) return;
    const f = state.followupFilter;
    const rows = state.shops.map(s => ({ ...s, left: daysLeft(s.expireDate) })).filter(s => {
      if (s.planKey === 'lifetime' || s.expireDate === '9999-12-31') return false;
      if (f === 'expired') return s.left < 0;
      if (f === 'd3') return s.left >= 0 && s.left <= 3;
      if (f === 'd7') return s.left >= 0 && s.left <= 7;
      if (f === 'trial') return s.allowFree30d || Number(s.days) === 14 || Number(s.price) === 0;
      return s.left <= 14;
    }).sort((a, b) => a.left - b.left);

    const badge = document.getElementById('followup-count-badge');
    const urgentCount = state.shops.filter(s => s.expireDate !== '9999-12-31' && !s.isSuspended && daysLeft(s.expireDate) <= 7).length;
    if (badge) badge.textContent = String(urgentCount);

    el.innerHTML = `
      <div class="sap-title">
        <span>🔔 ศูนย์ตามต่ออายุ 1 คลิก (Renewal Follow-up)</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          ${[
            ['all', 'ทั้งหมด (≤14 วัน)'],
            ['expired', '🔴 หมดอายุแล้ว'],
            ['d3', '🟠 เหลือ ≤ 3 วัน'],
            ['d7', '🟡 เหลือ ≤ 7 วัน'],
            ['trial', '🎁 ทดลองฟรี']
          ].map(([k, l]) => `<button type="button" class="sap-pill ${f === k ? 'active' : ''}" onclick="window.SapsongHubPro.setFollowupFilter('${k}')">${l}</button>`).join('')}
        </div>
      </div>
      ${rows.length === 0 ? `<div style="text-align:center;padding:36px;color:#6B7280;">🎉 ไม่มีร้านค้าในกลุ่มนี้ครับ ทุกอย่างเรียบร้อยดี!</div>` : `
        <div class="sap-table-wrap">
          <table class="sap-table">
            <thead>
              <tr><th>ร้าน / ID</th><th>ประเภท</th><th>ติดต่อ</th><th>วันหมดอายุ</th><th>สถานะ</th><th>จัดการด่วน</th></tr>
            </thead>
            <tbody>
              ${rows.map(s => {
                const meta = BIZ_META[s.bizType || 'food'] || BIZ_META.food;
                const stBadge = s.left < 0
                  ? `<span class="sap-badge sap-b-err">หมดอายุแล้ว ${Math.abs(s.left)} วัน</span>`
                  : s.left <= 3
                    ? `<span class="sap-badge sap-b-err">เหลือ ${s.left} วัน</span>`
                    : `<span class="sap-badge sap-b-warn">เหลือ ${s.left} วัน</span>`;
                return `
                  <tr>
                    <td><strong>${esc(s.name || s.id)}</strong><div style="font-size:11px;color:#6B7280;">ID: ${esc(s.id)}</div></td>
                    <td>${esc(meta.label)}</td>
                    <td>${esc(s.contact || '-')}</td>
                    <td style="font-variant-numeric:tabular-nums;">${esc(s.expireDate || '-')}</td>
                    <td>${stBadge}</td>
                    <td>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <button type="button" class="sap-btn sap-btn-ink" onclick="window.SapsongHubPro.copyFollowup('${esc(s.id)}')">📋 คัดลอกทัก LINE</button>
                        <button type="button" class="sap-btn sap-btn-ok" onclick="window.SapsongHubPro.quickRenew30('${esc(s.id)}')">+30 วัน</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `}
    `;
  }

  function copyFollowup(shopId) {
    const s = state.shops.find(x => x.id === shopId);
    if (!s) return;
    const meta = BIZ_META[s.bizType || 'food'] || BIZ_META.food;
    const base = location.href.replace(/superadmin\.html.*$/i, '');
    const adminUrl = `${base}${meta.admin}?shop=${encodeURIComponent(s.id)}`;
    const left = daysLeft(s.expireDate);
    const statusTxt = left < 0
      ? `หมดอายุเมื่อวันที่ ${s.expireDate}`
      : `จะหมดอายุในวันที่ ${s.expireDate} (เหลืออีก ${left} วัน)`;
    const msg = `สวัสดีครับคุณ ${s.name || s.id} 🙏\nระบบ SAPSONG HUB (${meta.label}) ของร้าน ${statusTxt}\n\nสามารถกดต่ออายุและแนบสลิปด้วยตัวเองได้ทันทีที่ลิงก์หลังบ้านครับ:\n${adminUrl}\n\nหากต้องการความช่วยเหลือทักแชทนี้ได้เลยนะครับ 💚`;
    navigator.clipboard.writeText(msg).then(() => toast('📋 คัดลอกข้อความทักต่ออายุแล้ว! วางส่งใน LINE ได้เลย')).catch(() => prompt('คัดลอกข้อความ:', msg));
  }

  function quickRenew30(shopId) {
    const s = state.shops.find(x => x.id === shopId);
    if (!s) return;
    if (!confirm(`ยืนยันต่ออายุร้าน "${s.name || s.id}" เพิ่มอีก 30 วัน?`)) return;
    const base = daysLeft(s.expireDate) > 0 ? new Date(s.expireDate + 'T00:00:00') : new Date();
    base.setDate(base.getDate() + 30);
    const nextExp = base.toISOString().slice(0, 10);
    getDb().ref(`sapsong_hub_shops/${shopId}`).update({ expireDate: nextExp, isSuspended: false }).then(() => {
      logAudit('ต่ออายุด่วน +30 วัน', shopId, `หมดอายุใหม่: ${nextExp}`);
      toast(`✅ ต่ออายุ ${s.name || shopId} ถึง ${nextExp} แล้วครับ`);
    });
  }

  // ==================== 3. AFFILIATE / AGENT MANAGER ====================
  function renderAgents() {
    const el = document.getElementById('sec-agents');
    if (!el) return;
    const agentsList = Object.entries(state.agents || {}).map(([code, v]) => ({ code, ...v }));

    // Compute commission per agent from approved renewals of shops linked to that agent
    const agentMetrics = {};
    agentsList.forEach(a => {
      const myShops = state.shops.filter(s => (s.agentCode || '').toUpperCase() === a.code.toUpperCase());
      const myShopIds = new Set(myShops.map(s => s.id));
      const paidAfter = Number(a.lastPaidAt || 0);
      let unpaidRev = 0;
      let totalRev = 0;
      state.renewals.forEach(r => {
        if (r && r.status === 'approved' && myShopIds.has(r.shopId)) {
          const amt = Number(r.price || r.amount || 0);
          totalRev += amt;
          if (Number(r.approvedAt || r.createdAt || 0) > paidAfter) unpaidRev += amt;
        }
      });
      const rate = Number(a.commissionPct || 20) / 100;
      agentMetrics[a.code] = {
        shopCount: myShops.length,
        totalRev,
        unpaidComm: Math.round(unpaidRev * rate),
        totalComm: Math.round(totalRev * rate)
      };
    });

    el.innerHTML = `
      <div class="sap-title"><span>🤝 ระบบตัวแทนขาย & ค่าคอมมิชชัน (Affiliate)</span></div>
      <div class="sap-panel" style="background:#F7F7F5;">
        <div style="font-size:12.5px;font-weight:700;margin-bottom:8px;">➕ เพิ่ม / แก้ไขตัวแทนขาย</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;">
          <input id="ag-code" class="sap-inp" placeholder="รหัส เช่น AGENT01" />
          <input id="ag-name" class="sap-inp" placeholder="ชื่อตัวแทน" />
          <input id="ag-phone" class="sap-inp" placeholder="เบอร์ / พร้อมเพย์รับคอม" />
          <input id="ag-pct" type="number" class="sap-inp" placeholder="% คอม (เช่น 20)" value="20" min="1" max="80" />
          <button type="button" class="sap-btn sap-btn-ink" onclick="window.SapsongHubPro.saveAgent()">💾 บันทึกตัวแทน</button>
        </div>
      </div>

      <div class="sap-panel">
        <div class="sap-title"><span>📋 รายชื่อตัวแทน & สรุปค่าคอม</span></div>
        ${agentsList.length === 0 ? `<div style="color:#6B7280;font-size:13px;padding:12px 0;">ยังไม่มีตัวแทนขาย — เพิ่มตัวแทนด้านบนได้เลยครับ</div>` : `
          <div class="sap-table-wrap">
            <table class="sap-table">
              <thead><tr><th>รหัส</th><th>ชื่อ / พร้อมเพย์</th><th>% คอม</th><th>ร้านในสังกัด</th><th>ยอดต่ออายุรวม</th><th>ค้างจ่ายคอม</th><th>จัดการ</th></tr></thead>
              <tbody>
                ${agentsList.map(a => {
                  const m = agentMetrics[a.code];
                  return `
                    <tr>
                      <td><strong>${esc(a.code)}</strong></td>
                      <td>${esc(a.name)}<div style="font-size:11px;color:#6B7280;">${esc(a.phone || '-')}</div></td>
                      <td><span class="sap-badge sap-b-muted">${Number(a.commissionPct || 20)}%</span></td>
                      <td>${m.shopCount} ร้าน</td>
                      <td>฿${fmt(m.totalRev)}</td>
                      <td style="font-weight:800;color:${m.unpaidComm > 0 ? '#059669' : '#6B7280'};">฿${fmt(m.unpaidComm)}</td>
                      <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap;">
                          ${m.unpaidComm > 0 ? `<button type="button" class="sap-btn sap-btn-ok" onclick="window.SapsongHubPro.payAgentCommission('${esc(a.code)}', ${m.unpaidComm})">💸 จ่ายคอมแล้ว</button>` : ''}
                          <button type="button" class="sap-btn sap-btn-danger" onclick="window.SapsongHubPro.deleteAgent('${esc(a.code)}')">ลบ</button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <div class="sap-panel">
        <div class="sap-title"><span>🔗 ผูกร้านค้าเข้ากับตัวแทนขาย</span></div>
        <div class="sap-table-wrap">
          <table class="sap-table">
            <thead><tr><th>ร้านค้า</th><th>ประเภท</th><th>ตัวแทนที่ดูแล</th></tr></thead>
            <tbody>
              ${state.shops.map(s => {
                const meta = BIZ_META[s.bizType || 'food'] || BIZ_META.food;
                return `
                  <tr>
                    <td><strong>${esc(s.name || s.id)}</strong> <span style="font-size:11px;color:#6B7280;">(${esc(s.id)})</span></td>
                    <td>${esc(meta.label)}</td>
                    <td>
                      <select class="sap-inp" style="padding:5px 10px;font-size:12px;" onchange="window.SapsongHubPro.assignShopAgent('${esc(s.id)}', this.value)">
                        <option value="">— ไม่มีตัวแทน (ขายตรง) —</option>
                        ${agentsList.map(a => `<option value="${esc(a.code)}" ${(s.agentCode || '') === a.code ? 'selected' : ''}>${esc(a.code)} — ${esc(a.name)} (${a.commissionPct || 20}%)</option>`).join('')}
                      </select>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function saveAgent() {
    const code = String((document.getElementById('ag-code') || {}).value || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const name = String((document.getElementById('ag-name') || {}).value || '').trim();
    const phone = String((document.getElementById('ag-phone') || {}).value || '').trim();
    const pct = Math.min(80, Math.max(1, Number((document.getElementById('ag-pct') || {}).value || 20)));
    if (!code || !name) return alert('กรุณากรอกรหัสตัวแทนและชื่อครับ');
    getDb().ref(`sapsong_hub_agents/${code}`).update({ name, phone, commissionPct: pct, updatedAt: Date.now() }).then(() => {
      logAudit('บันทึกตัวแทนขาย', code, `${name} (${pct}%)`);
      toast(`✅ บันทึกตัวแทน ${code} เรียบร้อย`);
    });
  }

  function deleteAgent(code) {
    if (!confirm(`ยืนยันลบตัวแทน ${code}?`)) return;
    getDb().ref(`sapsong_hub_agents/${code}`).remove().then(() => {
      logAudit('ลบตัวแทนขาย', code, '');
      toast(`ลบตัวแทน ${code} แล้ว`);
    });
  }

  function assignShopAgent(shopId, agentCode) {
    getDb().ref(`sapsong_hub_shops/${shopId}`).update({ agentCode: agentCode || '' }).then(() => {
      logAudit('ผูกตัวแทนขายให้ร้าน', shopId, agentCode || 'ขายตรง');
      toast('✅ อัปเดตตัวแทนผู้ดูแลร้านแล้ว');
    });
  }

  function payAgentCommission(code, amount) {
    if (!confirm(`ยืนยันบันทึกการจ่ายค่าคอม ฿${fmt(amount)} ให้ตัวแทน ${code}?\n(ระบบจะลงรายจ่ายในบัญชี HUB ให้อัตโนมัติ)`)) return;
    const db = getDb();
    Promise.all([
      db.ref(`sapsong_hub_agents/${code}`).update({ lastPaidAt: Date.now() }),
      db.ref('sapsong_hub_ledger').push({ type: 'expense', desc: `จ่ายค่าคอมตัวแทน ${code}`, amount: Number(amount), createdAt: Date.now() })
    ]).then(() => {
      logAudit('จ่ายค่าคอมตัวแทน', code, `฿${fmt(amount)}`);
      toast(`💸 บันทึกจ่ายค่าคอม ฿${fmt(amount)} เรียบร้อย`);
    });
  }

  // ==================== 4. SUPPORT TICKETS & CRM NOTES ====================
  function renderTicketsAndCrm() {
    const el = document.getElementById('sec-tickets');
    if (!el) return;
    const openCnt = state.tickets.filter(t => t.status !== 'resolved').length;
    const badge = document.getElementById('tickets-open-badge');
    if (badge) badge.textContent = String(openCnt);

    const tab = state.ticketSubTab;
    const filteredShops = state.shops.filter(s => {
      const q = state.crmSearch.trim().toLowerCase();
      if (!q) return true;
      return (s.id || '').toLowerCase().includes(q) || (s.name || '').toLowerCase().includes(q) || (s.crmNote || '').toLowerCase().includes(q);
    });

    el.innerHTML = `
      <div class="sap-title">
        <span>🎫 ศูนย์รับแจ้งปัญหา (Support) & สมุดโน้ต CRM</span>
        <div style="display:flex;gap:6px;">
          <button type="button" class="sap-pill ${tab === 'tickets' ? 'active' : ''}" onclick="window.SapsongHubPro.setTicketSubTab('tickets')">📩 ตั๋วแจ้งปัญหา (${openCnt})</button>
          <button type="button" class="sap-pill ${tab === 'crm' ? 'active' : ''}" onclick="window.SapsongHubPro.setTicketSubTab('crm')">📝 โน้ต CRM รายร้าน</button>
        </div>
      </div>

      ${tab === 'tickets' ? `
        ${state.tickets.length === 0 ? `<div style="text-align:center;padding:36px;color:#6B7280;">✨ ยังไม่มีคำร้องแจ้งปัญหาจากร้านค้าครับ</div>` : `
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${state.tickets.map(t => {
              const isDone = t.status === 'resolved';
              return `
                <div class="sap-panel" style="margin-bottom:0;border-left:4px solid ${isDone ? '#10B981' : '#F59E0B'};">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                    <div>
                      <strong>${esc(t.shopName || t.shopId)}</strong>
                      <span style="font-size:11px;color:#6B7280;"> (${esc(t.shopId)} • ${esc(t.page || '')})</span>
                    </div>
                    <span class="sap-badge ${isDone ? 'sap-b-ok' : 'sap-b-warn'}">${isDone ? '✅ แก้ไขแล้ว' : '⏳ รอตอบกลับ'}</span>
                  </div>
                  <div style="font-size:13px;color:#111111;background:#F7F7F5;padding:10px 12px;border-radius:12px;margin-bottom:8px;white-space:pre-wrap;">${esc(t.message)}</div>
                  ${t.reply ? `<div style="font-size:12px;color:#047857;background:#ECFDF5;padding:8px 12px;border-radius:10px;margin-bottom:8px;"><strong>💬 คำตอบจาก HUB:</strong> ${esc(t.reply)}</div>` : ''}
                  <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                    <input id="tk-reply-${esc(t.shopId)}-${esc(t.key)}" class="sap-inp" style="flex:1;min-width:200px;" placeholder="พิมพ์คำตอบกลับไปที่หลังบ้านร้านนี้..." value="${esc(t.reply || '')}" />
                    <button type="button" class="sap-btn sap-btn-ink" onclick="window.SapsongHubPro.replyTicket('${esc(t.shopId)}','${esc(t.key)}')">ส่งคำตอบ</button>
                    ${!isDone ? `<button type="button" class="sap-btn sap-btn-ok" onclick="window.SapsongHubPro.resolveTicket('${esc(t.shopId)}','${esc(t.key)}')">✅ ปิดงาน</button>` : ''}
                  </div>
                  <div style="font-size:10.5px;color:#9CA3AF;margin-top:6px;">ส่งเมื่อ: ${t.createdAt ? new Date(t.createdAt).toLocaleString('th-TH') : '-'}</div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      ` : `
        <div style="margin-bottom:12px;">
          <input class="sap-inp" style="width:100%;max-width:360px;" placeholder="🔍 ค้นหาร้าน หรือคำในโน้ต CRM..." value="${esc(state.crmSearch)}" oninput="window.SapsongHubPro.setCrmSearch(this.value)" />
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:12px;">
          ${filteredShops.map(s => `
            <div class="sap-panel" style="margin-bottom:0;">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
                <strong>${esc(s.name || s.id)}</strong>
                <span style="font-size:11px;color:#6B7280;">ID: ${esc(s.id)}</span>
              </div>
              <textarea id="crm-note-${esc(s.id)}" class="sap-inp" rows="2" style="width:100%;resize:vertical;margin-bottom:8px;" placeholder="บันทึกโน้ตส่วนตัว เช่น ใช้เครื่องปริ้น 58mm, ขอเลื่อนจ่าย...">${esc(s.crmNote || '')}</textarea>
              <button type="button" class="sap-btn sap-btn-ink" style="width:100%;" onclick="window.SapsongHubPro.saveCrmNote('${esc(s.id)}')">💾 บันทึกโน้ต CRM</button>
            </div>
          `).join('')}
        </div>
      `}
    `;
  }

  function replyTicket(shopId, key) {
    const inp = document.getElementById(`tk-reply-${shopId}-${key}`);
    const reply = String((inp && inp.value) || '').trim();
    if (!reply) return alert('กรุณาพิมพ์ข้อความตอบกลับครับ');
    getDb().ref(`sapsong_hub_tickets/${shopId}/${key}`).update({ reply, repliedAt: Date.now(), status: 'replied' }).then(() => {
      logAudit('ตอบตั๋วซัพพอร์ต', shopId, reply.slice(0, 80));
      toast('✅ ส่งคำตอบกลับไปที่ร้านแล้วครับ');
    });
  }

  function resolveTicket(shopId, key) {
    getDb().ref(`sapsong_hub_tickets/${shopId}/${key}`).update({ status: 'resolved', resolvedAt: Date.now() }).then(() => {
      logAudit('ปิดตั๋วซัพพอร์ต', shopId, key);
      toast('✅ ปิดงานซัพพอร์ตแล้วครับ');
    });
  }

  function saveCrmNote(shopId) {
    const ta = document.getElementById(`crm-note-${shopId}`);
    const crmNote = String((ta && ta.value) || '').trim();
    getDb().ref(`sapsong_hub_shops/${shopId}`).update({ crmNote }).then(() => {
      logAudit('บันทึกโน้ต CRM', shopId, crmNote.slice(0, 60));
      toast('📝 บันทึกโน้ต CRM เรียบร้อย');
    });
  }

  // ==================== 5. FEATURE FLAGS (STARTER VS PRO) ====================
  function renderFeatureFlags() {
    const el = document.getElementById('sec-flags');
    if (!el) return;
    const q = state.flagSearch.trim().toLowerCase();
    const list = state.shops.filter(s => !q || (s.id || '').toLowerCase().includes(q) || (s.name || '').toLowerCase().includes(q));

    el.innerHTML = `
      <div class="sap-title">
        <span>🎛️ เปิด / ปิดฟีเจอร์รายร้าน (Starter vs Pro Feature Flags)</span>
        <input class="sap-inp" style="max-width:240px;" placeholder="🔍 ค้นหาร้าน..." value="${esc(state.flagSearch)}" oninput="window.SapsongHubPro.setFlagSearch(this.value)" />
      </div>
      <div style="font-size:12px;color:#6B7280;margin-bottom:12px;">
        คลิกปุ่มฟีเจอร์เพื่อเปิด/ปิดได้แบบเรียลไทม์ (ค่าเริ่มต้นคือเปิดครบทุกอย่าง — หากปิด ระบบหลังบ้านของร้านนั้นจะซ่อนปุ่มนั้นทันที)
      </div>
      <div class="sap-table-wrap">
        <table class="sap-table">
          <thead><tr><th>ร้านค้า</th><th>แพ็กเกจด่วน</th><th>ฟีเจอร์ที่เปิดใช้งาน</th></tr></thead>
          <tbody>
            ${list.map(s => {
              const feats = s.features || {};
              return `
                <tr>
                  <td><strong>${esc(s.name || s.id)}</strong><div style="font-size:11px;color:#6B7280;">${esc(s.id)}</div></td>
                  <td>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;">
                      <button type="button" class="sap-btn" onclick="window.SapsongHubPro.applyPlanPreset('${esc(s.id)}','starter')">🟢 Starter</button>
                      <button type="button" class="sap-btn sap-btn-ink" onclick="window.SapsongHubPro.applyPlanPreset('${esc(s.id)}','pro')">👑 Pro ครบ</button>
                    </div>
                  </td>
                  <td>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;">
                      ${FEATURE_DEFS.map(fd => {
                        const isOn = feats[fd.key] !== false;
                        return `<button type="button" class="sap-toggle ${isOn ? 'on' : 'off'}" onclick="window.SapsongHubPro.toggleFeature('${esc(s.id)}','${fd.key}',${!isOn})">${isOn ? '✓' : '✕'} ${fd.label}</button>`;
                      }).join('')}
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function toggleFeature(shopId, key, nextVal) {
    getDb().ref(`sapsong_hub_shops/${shopId}/features/${key}`).set(Boolean(nextVal)).then(() => {
      logAudit('ปรับ Feature Flag', shopId, `${key} -> ${nextVal ? 'ON' : 'OFF'}`);
      toast(`🎛️ อัปเดตฟีเจอร์ ${key} เป็น ${nextVal ? 'เปิด' : 'ปิด'} แล้ว`);
    });
  }

  function applyPlanPreset(shopId, preset) {
    const feats = preset === 'starter'
      ? { accounting: false, costCalc: false, rider: false, crm: false }
      : { accounting: true, costCalc: true, rider: true, crm: true };
    getDb().ref(`sapsong_hub_shops/${shopId}/features`).set(feats).then(() => {
      logAudit('ตั้งค่าแพ็กเกจฟีเจอร์', shopId, preset.toUpperCase());
      toast(`✅ ปรับร้าน ${shopId} เป็นแพ็กเกจ ${preset.toUpperCase()} เรียบร้อย`);
    });
  }

  // ==================== 6. AUDIT LOG & SHOP HEALTH ====================
  function renderHealthAndAudit() {
    const el = document.getElementById('sec-health');
    if (!el) return;

    el.innerHTML = `
      <div class="sap-panel">
        <div class="sap-title">
          <span>🩺 เช็คสุขภาพร้านค้า (Shop Health Monitor)</span>
          <button type="button" class="sap-btn sap-btn-ink" id="btn-scan-health" onclick="window.SapsongHubPro.scanShopHealth()">🔎 สแกนการใช้งานจริงทุกร้าน</button>
        </div>
        <div class="sap-table-wrap">
          <table class="sap-table">
            <thead><tr><th>ร้านค้า</th><th>ประเภท</th><th>สถานะสิทธิ์</th><th>ข้อมูลใช้งานจริง (ออเดอร์/รายการ)</th></tr></thead>
            <tbody>
              ${state.shops.map(s => {
                const meta = BIZ_META[s.bizType || 'food'] || BIZ_META.food;
                const left = daysLeft(s.expireDate);
                const statusBadge = s.isSuspended
                  ? '<span class="sap-badge sap-b-err">⛔ ระงับ</span>'
                  : left < 0
                    ? '<span class="sap-badge sap-b-err">หมดอายุ</span>'
                    : left > 9999
                      ? '<span class="sap-badge sap-b-ok">👑 VIP</span>'
                      : '<span class="sap-badge sap-b-ok">🟢 ปกติ</span>';
                const hm = state.healthMap[s.id];
                const healthHtml = !hm
                  ? '<span style="color:#9CA3AF;font-size:11.5px;">กด "สแกนการใช้งานจริง" ด้านบน</span>'
                  : hm.count > 0
                    ? `<span class="sap-badge sap-b-ok">🟢 Active (${hm.count} รายการ)</span>`
                    : '<span class="sap-badge sap-b-warn">⚪ ยังไม่เริ่มใช้งาน (0 รายการ)</span>';
                return `
                  <tr>
                    <td><strong>${esc(s.name || s.id)}</strong> <span style="font-size:11px;color:#6B7280;">(${esc(s.id)})</span></td>
                    <td>${esc(meta.label)}</td>
                    <td>${statusBadge}</td>
                    <td>${healthHtml}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="sap-panel">
        <div class="sap-title">
          <span>📜 ประวัติการทำงาน SuperAdmin (Audit Log — ล่าสุด ${state.audit.length} รายการ)</span>
          <button type="button" class="sap-btn" onclick="window.SapsongHubPro.exportAuditCSV()">📥 Export CSV</button>
        </div>
        ${state.audit.length === 0 ? `<div style="color:#6B7280;font-size:13px;padding:12px 0;">ยังไม่มีประวัติการทำงาน — ระบบจะบันทึกอัตโนมัติตั้งแต่ตอนนี้เป็นต้นไปครับ</div>` : `
          <div class="sap-table-wrap">
            <table class="sap-table">
              <thead><tr><th>วัน-เวลา</th><th>ผู้ดำเนินการ</th><th>การกระทำ</th><th>เป้าหมาย</th><th>รายละเอียด</th></tr></thead>
              <tbody>
                ${state.audit.slice(0, 80).map(a => `
                  <tr>
                    <td style="font-size:11px;color:#6B7280;white-space:nowrap;">${a.createdAt ? new Date(a.createdAt).toLocaleString('th-TH') : '-'}</td>
                    <td style="font-size:11.5px;">${esc(a.admin || '-')}</td>
                    <td><strong>${esc(a.action)}</strong></td>
                    <td><span class="sap-badge sap-b-muted">${esc(a.target || '-')}</span></td>
                    <td style="font-size:12px;color:#4B5563;">${esc(a.detail || '-')}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
  }

  async function scanShopHealth() {
    const btn = document.getElementById('btn-scan-health');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ กำลังสแกน...'; }
    const db = getDb();
    await Promise.all(state.shops.map(async s => {
      const meta = BIZ_META[s.bizType || 'food'] || BIZ_META.food;
      try {
        const snap = await db.ref(`${meta.root}/${s.id}/${meta.checkNode}`).limitToLast(50).once('value');
        const val = snap.val();
        const count = val ? (Array.isArray(val) ? val.filter(Boolean).length : Object.keys(val).length) : 0;
        state.healthMap[s.id] = { count, checkedAt: Date.now() };
      } catch (_) {
        state.healthMap[s.id] = { count: 0, checkedAt: Date.now() };
      }
    }));
    renderHealthAndAudit();
    toast('🩺 สแกนสุขภาพร้านค้าครบทุกร้านเรียบร้อย!');
  }

  function exportAuditCSV() {
    const header = ['วันเวลา', 'ผู้ดำเนินการ', 'การกระทำ', 'เป้าหมาย', 'รายละเอียด'];
    const lines = [header.join(',')].concat(state.audit.map(a => [
      `"${a.createdAt ? new Date(a.createdAt).toLocaleString('th-TH') : '-'}"`,
      `"${String(a.admin || '').replace(/"/g, '""')}"`,
      `"${String(a.action || '').replace(/"/g, '""')}"`,
      `"${String(a.target || '').replace(/"/g, '""')}"`,
      `"${String(a.detail || '').replace(/"/g, '""')}"`
    ].join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sapsong-audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  // ==================== 7. OPS CENTER: PRICING, BULK, BACKUP, ANTI-TRIAL ABUSE & BILLING RECEIPT ====================
  function getTrialAbuseGroups() {
    const byPhone = {};
    state.shops.forEach(s => {
      const digits = String(s.contact || '').replace(/[^0-9]/g, '');
      if (digits.length < 9) return;
      if (!byPhone[digits]) byPhone[digits] = [];
      byPhone[digits].push(s);
    });
    return Object.entries(byPhone)
      .filter(([, arr]) => arr.length > 1)
      .map(([phone, shops]) => ({ phone, shops }));
  }

  function renderOps() {
    const el = document.getElementById('sec-ops');
    if (!el) return;
    const tab = state.opsSubTab || 'pricing';
    const pr = (state.hubConfig && state.hubConfig.pricing) || {};
    const stP = pr.starter || {};
    const proP = pr.pro || {};
    const trialDays = Number(pr.trialDays || 14);
    const abuseGroups = getTrialAbuseGroups();
    const abuseBadge = document.getElementById('ops-abuse-badge');
    if (abuseBadge) abuseBadge.textContent = String(abuseGroups.length);

    el.innerHTML = `
      <div class="sap-title">
        <span>⚡ ตั้งราคาแพ็กเกจ • จัดการกลุ่มร้าน • สำรองระบบ • ดักจับใช้ฟรีซ้ำ</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="sap-pill ${tab === 'pricing' ? 'active' : ''}" onclick="window.SapsongHubPro.setOpsTab('pricing')">💲 ตั้งราคาแพ็กเกจ</button>
          <button type="button" class="sap-pill ${tab === 'bulk' ? 'active' : ''}" onclick="window.SapsongHubPro.setOpsTab('bulk')">⚡ จัดการหลายร้าน (${state.selectedShopIds.size})</button>
          <button type="button" class="sap-pill ${tab === 'abuse' ? 'active' : ''}" onclick="window.SapsongHubPro.setOpsTab('abuse')">🚨 ดักจับเบอร์ซ้ำ (${abuseGroups.length})</button>
          <button type="button" class="sap-pill ${tab === 'backup' ? 'active' : ''}" onclick="window.SapsongHubPro.setOpsTab('backup')">💾 สำรอง &amp; กู้คืน HUB</button>
        </div>
      </div>

      ${tab === 'pricing' ? `
        <div class="sap-panel">
          <div style="font-size:13px;font-weight:700;margin-bottom:10px;">💲 กำหนดราคาต่ออายุกลาง &amp; วันทดลองฟรี (มีผลกับหน้าต่ออายุทุกร้านทันที)</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:14px;">
            <div style="background:#F7F7F5;padding:12px;border-radius:16px;">
              <div style="font-weight:800;margin-bottom:8px;">🟢 แพ็กเกจ Starter</div>
              <label style="font-size:11px;color:#6B7280;">1 เดือน (฿)</label>
              <input id="pr-st-30" type="number" class="sap-inp sp-tnum" style="width:100%;margin-bottom:6px;" value="${Number(stP[30] ?? 199)}" />
              <label style="font-size:11px;color:#6B7280;">6 เดือน (฿)</label>
              <input id="pr-st-180" type="number" class="sap-inp sp-tnum" style="width:100%;margin-bottom:6px;" value="${Number(stP[180] ?? 1090)}" />
              <label style="font-size:11px;color:#6B7280;">1 ปี (฿)</label>
              <input id="pr-st-365" type="number" class="sap-inp sp-tnum" style="width:100%;" value="${Number(stP[365] ?? 1990)}" />
            </div>
            <div style="background:#F7F7F5;padding:12px;border-radius:16px;">
              <div style="font-weight:800;margin-bottom:8px;">👑 แพ็กเกจ Pro (ครบ)</div>
              <label style="font-size:11px;color:#6B7280;">1 เดือน (฿)</label>
              <input id="pr-pro-30" type="number" class="sap-inp sp-tnum" style="width:100%;margin-bottom:6px;" value="${Number(proP[30] ?? 299)}" />
              <label style="font-size:11px;color:#6B7280;">6 เดือน (฿)</label>
              <input id="pr-pro-180" type="number" class="sap-inp sp-tnum" style="width:100%;margin-bottom:6px;" value="${Number(proP[180] ?? 1649)}" />
              <label style="font-size:11px;color:#6B7280;">1 ปี (฿)</label>
              <input id="pr-pro-365" type="number" class="sap-inp sp-tnum" style="width:100%;" value="${Number(proP[365] ?? 2990)}" />
            </div>
            <div style="background:#ECFDF5;padding:12px;border-radius:16px;">
              <div style="font-weight:800;color:#047857;margin-bottom:8px;">🎁 สิทธิ์ทดลองใช้ฟรี</div>
              <label style="font-size:11px;color:#047857;">จำนวนวันทดลองฟรี (วัน)</label>
              <input id="pr-trial-days" type="number" min="1" max="90" class="sap-inp sp-tnum" style="width:100%;margin-bottom:8px;" value="${trialDays}" />
              <div style="font-size:11.5px;color:#065F46;line-height:1.4;">แก้แล้วกดบันทึก หน้าต่างต่ออายุของลูกค้าทั้ง 11 ธุรกิจจะเปลี่ยนราคาทันทีครับ</div>
            </div>
          </div>
          <button type="button" class="sap-btn sap-btn-ink" onclick="window.SapsongHubPro.saveDynamicPricing()">💾 บันทึกราคาแพ็กเกจกลาง</button>
        </div>
      ` : tab === 'bulk' ? `
        <div class="sap-panel">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="sap-btn" onclick="window.SapsongHubPro.selectBulk('all')">เลือกทั้งหมด</button>
              <button type="button" class="sap-btn" onclick="window.SapsongHubPro.selectBulk('active')">เลือกเฉพาะร้านปกติ</button>
              <button type="button" class="sap-btn" onclick="window.SapsongHubPro.selectBulk('none')">ล้างที่เลือก</button>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
              <input id="bulk-add-days" type="number" class="sap-inp sp-tnum" style="width:90px;" value="3" min="1" />
              <button type="button" class="sap-btn sap-btn-ok" onclick="window.SapsongHubPro.bulkAddDays()">+บวกวันให้ร้านที่เลือก</button>
              <button type="button" class="sap-btn" onclick="window.SapsongHubPro.bulkSetTier('starter')">ตั้งเป็น Starter</button>
              <button type="button" class="sap-btn sap-btn-ink" onclick="window.SapsongHubPro.bulkSetTier('pro')">ตั้งเป็น Pro</button>
              <button type="button" class="sap-btn" onclick="window.SapsongHubPro.exportAllShopsCSV()">📥 Export ร้านทั้งหมด (CSV)</button>
            </div>
          </div>
          <div class="sap-table-wrap">
            <table class="sap-table">
              <thead><tr><th style="width:36px;">เลือก</th><th>ร้านค้า</th><th>ประเภท</th><th>แพ็กเกจ</th><th>หมดอายุ</th><th>สถานะ</th></tr></thead>
              <tbody>
                ${state.shops.map(s => {
                  const checked = state.selectedShopIds.has(s.id);
                  const meta = BIZ_META[s.bizType || 'food'] || BIZ_META.food;
                  return `
                    <tr>
                      <td><input type="checkbox" ${checked ? 'checked' : ''} onchange="window.SapsongHubPro.toggleBulkShop('${esc(s.id)}', this.checked)" /></td>
                      <td><strong>${esc(s.name || s.id)}</strong> <span style="font-size:11px;color:#6B7280;">(${esc(s.id)})</span></td>
                      <td>${esc(meta.label)}</td>
                      <td>${s.planTier === 'starter' ? '🟢 Starter' : '👑 Pro'}</td>
                      <td class="sp-tnum">${esc(s.expireDate || '-')}</td>
                      <td>${s.isSuspended ? '<span class="sap-badge sap-b-err">ระงับ</span>' : '<span class="sap-badge sap-b-ok">ปกติ</span>'}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      ` : tab === 'abuse' ? `
        <div class="sap-panel">
          <div style="font-size:13px;font-weight:700;margin-bottom:8px;">🚨 ตรวจพบร้านค้าที่ใช้เบอร์ติดต่อซ้ำกัน (${abuseGroups.length} กลุ่ม) — ป้องกันการสมัครวนรับสิทธิ์ฟรีซ้ำ</div>
          ${abuseGroups.length === 0 ? `<div style="text-align:center;padding:28px;color:#059669;font-weight:700;">✅ ไม่พบเบอร์โทรศัพท์ซ้ำซ้อนในระบบครับ</div>` : `
            <div style="display:flex;flex-direction:column;gap:10px;">
              ${abuseGroups.map(g => `
                <div style="background:#FFF1F2;border:1px solid #FECDD3;border-radius:16px;padding:12px;">
                  <div style="font-weight:800;color:#BE123C;margin-bottom:6px;">📞 เบอร์โทร: ${esc(g.phone)} (ซ้ำ ${g.shops.length} ร้าน)</div>
                  <div style="display:flex;flex-direction:column;gap:6px;">
                    ${g.shops.map(s => `
                      <div style="display:flex;justify-content:space-between;align-items:center;background:#FFFFFF;padding:8px 12px;border-radius:10px;gap:8px;flex-wrap:wrap;">
                        <div><strong>${esc(s.name || s.id)}</strong> (${esc(s.id)}) • หมดอายุ: ${esc(s.expireDate || '-')} ${s.isSuspended ? '<span class="sap-badge sap-b-err">ระงับแล้ว</span>' : ''}</div>
                        <div style="display:flex;gap:6px;">
                          ${s.allowFree30d ? `<button type="button" class="sap-btn" onclick="window.SapsongHubPro.revokeTrial('${esc(s.id)}')">ตัดสิทธิ์ฟรี 14 วัน</button>` : ''}
                          ${!s.isSuspended ? `<button type="button" class="sap-btn sap-btn-danger" onclick="window.SapsongHubPro.suspendAbuseShop('${esc(s.id)}')">⛔ ระงับร้านนี้</button>` : ''}
                        </div>
                      </div>
                    `).join('')}
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>
      ` : `
        <div class="sap-panel">
          <div style="font-size:13.5px;font-weight:800;margin-bottom:6px;">💾 สำรองข้อมูล &amp; กู้คืนทั้งระบบ SAPSONG HUB (ลงเครื่อง)</div>
          <div style="font-size:12px;color:#6B7280;margin-bottom:14px;">ดาวน์โหลดข้อมูลหลักทั้งหมด (รายชื่อร้านค้า, ตั้งค่า HUB &amp; โค้ดส่วนลด, ตัวแทนขาย, บัญชี HUB, ประวัติต่ออายุ) เก็บไว้ในเครื่องเป็นไฟล์ .json</div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="sap-btn sap-btn-ink" onclick="window.SapsongHubPro.downloadFullBackup()">📥 ดาวน์โหลด Backup ทั้งระบบ (.json)</button>
            <label class="sap-btn" style="cursor:pointer;">
              📤 กู้คืนจากไฟล์ Backup (.json)
              <input type="file" accept=".json,application/json" style="display:none;" onchange="window.SapsongHubPro.restoreFullBackup(event)" />
            </label>
          </div>
        </div>
        <div id="sapsong-gdrive-backup-mount" style="margin-top:14px;"></div>
      `}
    `;
    if (tab === 'backup' && window.SapsongGDriveBackup) {
      window.SapsongGDriveBackup.render('sapsong-gdrive-backup-mount');
    }
  }

  function saveDynamicPricing() {
    const pricing = {
      trialDays: Math.min(90, Math.max(1, Number((document.getElementById('pr-trial-days') || {}).value || 14))),
      starter: {
        30:  Math.max(0, Number((document.getElementById('pr-st-30') || {}).value || 199)),
        180: Math.max(0, Number((document.getElementById('pr-st-180') || {}).value || 1090)),
        365: Math.max(0, Number((document.getElementById('pr-st-365') || {}).value || 1990))
      },
      pro: {
        30:  Math.max(0, Number((document.getElementById('pr-pro-30') || {}).value || 299)),
        180: Math.max(0, Number((document.getElementById('pr-pro-180') || {}).value || 1649)),
        365: Math.max(0, Number((document.getElementById('pr-pro-365') || {}).value || 2990))
      },
      updatedAt: Date.now()
    };
    getDb().ref('sapsong_hub_config/pricing').set(pricing).then(() => {
      logAudit('อัปเดตราคาแพ็กเกจกลาง', 'pricing', `Starter ฿${pricing.starter[30]} / Pro ฿${pricing.pro[30]} / ฟรี ${pricing.trialDays} วัน`);
      toast('✅ บันทึกราคาแพ็กเกจกลางเรียบร้อย (มีผลกับทุกร้านทันที!)');
    });
  }

  function selectBulk(mode) {
    state.selectedShopIds.clear();
    if (mode === 'all') state.shops.forEach(s => state.selectedShopIds.add(s.id));
    else if (mode === 'active') state.shops.filter(s => !s.isSuspended && daysLeft(s.expireDate) >= 0).forEach(s => state.selectedShopIds.add(s.id));
    renderOps();
  }

  async function bulkAddDays() {
    const days = Math.max(1, Number((document.getElementById('bulk-add-days') || {}).value || 0));
    if (!state.selectedShopIds.size) return alert('กรุณาติ๊กเลือกร้านค้าอย่างน้อย 1 ร้านครับ');
    if (!confirm(`ยืนยันบวกวันเพิ่ม +${days} วัน ให้ ${state.selectedShopIds.size} ร้านที่เลือก?`)) return;
    const updates = {};
    state.shops.forEach(s => {
      if (!state.selectedShopIds.has(s.id) || s.expireDate === '9999-12-31') return;
      const base = daysLeft(s.expireDate) > 0 ? new Date(s.expireDate + 'T00:00:00') : new Date();
      base.setDate(base.getDate() + days);
      updates[`${s.id}/expireDate`] = base.toISOString().slice(0, 10);
    });
    if (!Object.keys(updates).length) return alert('ไม่มีร้านที่สามารถบวกวันได้ (ร้าน VIP ตลอดชีพถูกข้าม)');
    await getDb().ref('sapsong_hub_shops').update(updates);
    logAudit('บวกวันแบบกลุ่ม (Bulk)', `${Object.keys(updates).length} ร้าน`, `+${days} วัน`);
    toast(`✅ บวกวันเพิ่ม +${days} วัน ให้ ${Object.keys(updates).length} ร้านเรียบร้อย`);
  }

  async function bulkSetTier(tier) {
    if (!state.selectedShopIds.size) return alert('กรุณาติ๊กเลือกร้านค้าอย่างน้อย 1 ร้านครับ');
    if (!confirm(`ยืนยันเปลี่ยน ${state.selectedShopIds.size} ร้านที่เลือกเป็นแพ็กเกจ ${tier.toUpperCase()}?`)) return;
    const feats = tier === 'starter'
      ? { accounting: false, costCalc: false, rider: false, crm: false }
      : { accounting: true, costCalc: true, rider: true, crm: true };
    const updates = {};
    state.selectedShopIds.forEach(id => {
      updates[`${id}/planTier`] = tier;
      updates[`${id}/features`] = feats;
    });
    await getDb().ref('sapsong_hub_shops').update(updates);
    logAudit('ปรับแพ็กเกจแบบกลุ่ม (Bulk)', `${state.selectedShopIds.size} ร้าน`, tier.toUpperCase());
    toast(`✅ อัปเดต ${state.selectedShopIds.size} ร้านเป็น ${tier.toUpperCase()} เรียบร้อย`);
  }

  function exportAllShopsCSV() {
    const header = ['รหัสร้าน', 'ชื่อร้าน', 'ประเภท', 'เบอร์ติดต่อ', 'แพ็กเกจ', 'วันหมดอายุ', 'สถานะ', 'ตัวแทน'];
    const lines = [header.join(',')].concat(state.shops.map(s => [
      `"${String(s.id || '').replace(/"/g, '""')}"`,
      `"${String(s.name || '').replace(/"/g, '""')}"`,
      `"${String((BIZ_META[s.bizType || 'food'] || BIZ_META.food).label).replace(/"/g, '""')}"`,
      `"${String(s.contact || '').replace(/"/g, '""')}"`,
      `"${s.planTier === 'starter' ? 'Starter' : 'Pro'}"`,
      `"${s.expireDate || ''}"`,
      `"${s.isSuspended ? 'ระงับ' : 'ปกติ'}"`,
      `"${s.agentCode || ''}"`
    ].join(',')));
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sapsong-shops-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  async function downloadFullBackup() {
    const db = getDb();
    const [shopsS, cfgS, agS, ledS, renS] = await Promise.all([
      db.ref('sapsong_hub_shops').once('value'),
      db.ref('sapsong_hub_config').once('value'),
      db.ref('sapsong_hub_agents').once('value'),
      db.ref('sapsong_hub_ledger').once('value'),
      db.ref('sapsong_hub_renewals').once('value')
    ]);
    const payload = {
      exportedAt: new Date().toISOString(),
      version: 'sapsong-hub-backup-v1',
      sapsong_hub_shops: shopsS.val() || {},
      sapsong_hub_config: cfgS.val() || {},
      sapsong_hub_agents: agS.val() || {},
      sapsong_hub_ledger: ledS.val() || {},
      sapsong_hub_renewals: renS.val() || {}
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sapsong-hub-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    logAudit('ดาวน์โหลด Backup ทั้งระบบ', 'HUB', a.download);
    toast('💾 ดาวน์โหลดไฟล์สำรองข้อมูล HUB เรียบร้อยแล้ว!');
  }

  function restoreFullBackup(ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const r = new FileReader();
    r.onload = async e => {
      try {
        const data = JSON.parse(String(e.target.result || '{}'));
        if (!data.sapsong_hub_shops || !data.sapsong_hub_config) {
          return alert('❌ ไฟล์ Backup ไม่ถูกต้องครับ');
        }
        const cnt = Object.keys(data.sapsong_hub_shops).length;
        if (!confirm(`⚠️ ยืนยันกู้คืนข้อมูลจากไฟล์นี้?\n(พบข้อมูลร้านค้า ${cnt} ร้าน — ข้อมูลปัจจุบันจะถูกอัปเดตทับด้วยไฟล์สำรอง)`)) return;
        const db = getDb();
        await Promise.all([
          db.ref('sapsong_hub_shops').set(data.sapsong_hub_shops),
          db.ref('sapsong_hub_config').set(data.sapsong_hub_config),
          data.sapsong_hub_agents ? db.ref('sapsong_hub_agents').set(data.sapsong_hub_agents) : Promise.resolve(),
          data.sapsong_hub_ledger ? db.ref('sapsong_hub_ledger').set(data.sapsong_hub_ledger) : Promise.resolve()
        ]);
        logAudit('กู้คืน Backup ทั้งระบบ', 'HUB', `${cnt} ร้าน`);
        toast('✅ กู้คืนข้อมูล HUB ทั้งระบบเรียบร้อยแล้ว!');
      } catch (err) {
        alert('❌ อ่านไฟล์ไม่สำเร็จ: ' + err.message);
      }
    };
    r.readAsText(file);
  }

  function openBillingReceipt(reqKey) {
    const r = state.renewals.find(x => x.key === reqKey);
    if (!r) return;
    let ov = document.getElementById('sap-receipt-modal');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'sap-receipt-modal';
      ov.style.cssText = 'position:fixed;inset:0;z-index:185000;background:rgba(17,17,17,0.58);display:none;align-items:center;justify-content:center;padding:14px;font-family:Prompt,sans-serif;';
      ov.addEventListener('click', e => { if (e.target === ov) ov.style.display = 'none'; });
      document.body.appendChild(ov);
    }
    const tierTxt = r.planTier === 'starter' ? 'แพ็กเกจ Starter' : 'แพ็กเกจ Pro (ครบทุกฟังก์ชัน)';
    const accName = (state.hubConfig && state.hubConfig.accountName) || 'Sapsong HUB';
    const dt = new Date(r.approvedAt || r.createdAt || Date.now()).toLocaleString('th-TH');
    const rcNo = 'SSH-' + String(reqKey || '').slice(-6).toUpperCase();
    ov.innerHTML = `
      <div id="sap-receipt-sheet" style="background:#FFFFFF;color:#111111;border-radius:24px;max-width:440px;width:100%;padding:24px;border:1px solid rgba(0,0,0,0.12);box-shadow:0 24px 60px rgba(0,0,0,0.28);">
        <div style="text-align:center;border-bottom:1px dashed rgba(0,0,0,0.18);padding-bottom:14px;margin-bottom:14px;">
          <div style="font-size:18px;font-weight:800;">SAPSONG HUB</div>
          <div style="font-size:12px;color:#6B7280;">ใบเสร็จรับเงินค่าบริการระบบซอฟต์แวร์ (SaaS)</div>
          <div style="font-size:11px;color:#6B7280;margin-top:4px;">เลขที่: <strong>${esc(rcNo)}</strong> • วันที่: ${esc(dt)}</div>
        </div>
        <div style="font-size:13px;display:flex;flex-direction:column;gap:8px;margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;"><span style="color:#6B7280;">ลูกค้า / ร้านค้า:</span><strong>${esc(r.shopName)} (${esc(r.shopId)})</strong></div>
          <div style="display:flex;justify-content:space-between;"><span style="color:#6B7280;">รายการ:</span><strong>${esc(tierTxt)} (+${Number(r.days || 0)} วัน)</strong></div>
          ${r.promoCode ? `<div style="display:flex;justify-content:space-between;"><span style="color:#6B7280;">ส่วนลด (${esc(r.promoCode)}):</span><span style="color:#059669;">-฿${fmt(r.discountAmount || 0)}</span></div>` : ''}
          <div style="display:flex;justify-content:space-between;border-top:1px solid rgba(0,0,0,0.08);padding-top:8px;font-size:16px;"><strong>ยอดชำระสุทธิ:</strong><strong class="sp-tnum">฿${fmt(r.amount || 0)}</strong></div>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:#6B7280;"><span>ผู้รับชำระ:</span><span>${esc(accName)}</span></div>
        </div>
        <div class="no-print" style="display:flex;gap:8px;">
          <button type="button" class="sap-btn sap-btn-ink" style="flex:1;" onclick="window.SapsongHubPro.printReceipt()">🖨️ พิมพ์ / บันทึก PDF</button>
          <button type="button" class="sap-btn" onclick="document.getElementById('sap-receipt-modal').style.display='none'">ปิด</button>
        </div>
      </div>
    `;
    ov.style.display = 'flex';
  }

  // ==================== REALTIME BINDING ====================
  function renderAll() {
    renderAnalytics();
    renderFollowup();
    renderAgents();
    renderTicketsAndCrm();
    renderFeatureFlags();
    renderHealthAndAudit();
    renderOps();
  }

  function bindRealtime() {
    if (state.bound) return;
    const db = getDb();
    if (!db) return;
    state.bound = true;
    injectStyles();
    installAuditHooks();

    db.ref('sapsong_hub_config').on('value', snap => {
      state.hubConfig = snap.val() || {};
      renderOps();
    });
    db.ref('sapsong_hub_shops').on('value', snap => {
      const val = snap.val() || {};
      state.shops = Object.values(val).filter(Boolean);
      renderAll();
    });
    db.ref('sapsong_hub_renewals').on('value', snap => {
      const val = snap.val() || {};
      state.renewals = Object.entries(val).map(([k, v]) => ({ ...v, key: k })).reverse();
      renderAgents();
    });
    db.ref('sapsong_hub_ledger').on('value', snap => {
      const val = snap.val() || {};
      state.ledger = Object.entries(val).map(([k, v]) => ({ ...v, key: k })).reverse();
      renderAnalytics();
    });
    db.ref('sapsong_hub_agents').on('value', snap => {
      state.agents = snap.val() || {};
      renderAgents();
    });
    db.ref('sapsong_hub_tickets').on('value', snap => {
      const val = snap.val() || {};
      const flat = [];
      Object.entries(val).forEach(([shopId, map]) => {
        if (!map || typeof map !== 'object') return;
        Object.entries(map).forEach(([key, t]) => {
          if (t && typeof t === 'object') flat.push({ ...t, shopId, key });
        });
      });
      flat.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      state.tickets = flat;
      renderTicketsAndCrm();
    });
    db.ref('sapsong_hub_audit').limitToLast(200).on('value', snap => {
      const val = snap.val() || {};
      state.audit = Object.entries(val).map(([k, v]) => ({ ...v, key: k })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      renderHealthAndAudit();
    });
  }

  function boot() {
    const iv = setInterval(() => {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        clearInterval(iv);
        firebase.auth().onAuthStateChanged(user => {
          if (user && user.email === 'admingeno@ss.com') bindRealtime();
        });
      }
    }, 300);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.SapsongHubPro = {
    logAudit,
    renderAll,
    setFollowupFilter: (f) => { state.followupFilter = f; renderFollowup(); },
    copyFollowup,
    quickRenew30,
    saveAgent,
    deleteAgent,
    assignShopAgent,
    payAgentCommission,
    setTicketSubTab: (t) => { state.ticketSubTab = t; renderTicketsAndCrm(); },
    setCrmSearch: (q) => { state.crmSearch = q; renderTicketsAndCrm(); },
    replyTicket,
    resolveTicket,
    saveCrmNote,
    setFlagSearch: (q) => { state.flagSearch = q; renderFeatureFlags(); },
    toggleFeature,
    applyPlanPreset,
    scanShopHealth,
    exportAuditCSV,
    setOpsTab: (t) => { state.opsSubTab = t; renderOps(); },
    saveDynamicPricing,
    selectBulk,
    toggleBulkShop: (id, checked) => { if (checked) state.selectedShopIds.add(id); else state.selectedShopIds.delete(id); renderOps(); },
    bulkAddDays,
    bulkSetTier,
    exportAllShopsCSV,
    downloadFullBackup,
    restoreFullBackup,
    revokeTrial: (id) => getDb().ref(`sapsong_hub_shops/${id}`).update({ allowFree30d: false }).then(() => { logAudit('ตัดสิทธิ์ฟรี 14 วัน', id, 'เบอร์ซ้ำ'); toast('ตัดสิทธิ์ฟรีแล้ว'); }),
    suspendAbuseShop: (id) => getDb().ref(`sapsong_hub_shops/${id}`).update({ isSuspended: true }).then(() => { logAudit('ระงับร้านซ้ำ', id, 'เบอร์ติดต่อซ้ำ'); toast('⛔ ระงับร้านแล้ว'); }),
    openBillingReceipt,
    printReceipt: () => {
      document.body.classList.add('sap-printing-receipt');
      window.print();
      setTimeout(() => document.body.classList.remove('sap-printing-receipt'), 500);
    }
  };
})();
