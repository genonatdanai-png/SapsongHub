/* SAPSONG HUB — Universal Accounting & Thai Tax Pack (All 9 Business Admin Systems)
 * Features:
 * 1. Cashbook (Auto-synced live revenue + shop expense logger with categories)
 * 2. VAT 1.8M/year Threshold Meter & Alert
 * 3. Thai Personal Income Tax Estimator (60% Flat vs Actual Expenses, ภ.ง.ด.90/94)
 * 4. VAT 7% Mode & Tax Invoice (ABB) settings (stored at {root}/{shopId}/_accounting/taxConfig)
 * 5. 1-Click CSV Exports (Cashbook, Monthly VAT Sales Report ภ.พ.30, Inventory Valuation)
 */
(function () {
  if (window.__sapsongAccountingLoaded) return;
  window.__sapsongAccountingLoaded = true;

  const pageName = (location.pathname.split('/').pop() || '').toLowerCase();
  const BIZ_MAP = {
    'admin.html':          { root: 'shops_data',     revNode: 'orders',   invNode: 'menus',    label: 'ร้านอาหาร / คาเฟ่' },
    'retail-admin.html':   { root: 'retails_data',   revNode: 'sales',    invNode: 'products', label: 'ร้านมินิมาร์ท / ค้าปลีก' },
    'pharmacy-admin.html': { root: 'pharmacys_data', revNode: 'sales',    invNode: 'products', label: 'ร้านขายยา / เภสัชกรรม' },
    'egg-admin.html':       { root: 'eggs_data',       revNode: 'orders',   invNode: 'grades',   label: 'ฟาร์ม & ร้านขายไข่ไก่' },
    'franchise-admin.html': { root: 'franchises_data', revNode: 'orders',   invNode: 'products', label: 'คลังกลางแฟรนไชส์ (B2B)' },
    'dimsum-admin.html': { root: 'dimsums_data', revNode: 'orders',   invNode: 'menus',    label: 'ร้านติ่มซำ 5 สถานี' },
    'course-admin.html': { root: 'courses_data', revNode: 'orders',   invNode: 'courses',  label: 'คอร์สเรียนออนไลน์' },
    'court-admin.html':  { root: 'courts_data',  revNode: 'bookings', invNode: '',         label: 'สนามกีฬา' },
    'dorm-admin.html':   { root: 'dorms_data',   revNode: 'bills',    invNode: '',         label: 'หอพัก / ห้องเช่า' },
    'lotto-admin.html':  { root: 'lottos_data',  revNode: 'orders',   invNode: 'tickets',  label: 'แผงลอตเตอรี่' },
    'stock-admin.html':  { root: 'stocks_data',  revNode: '',         invNode: 'items',    label: 'คลังสินค้า & สต็อก' },
    'tailor-admin.html': { root: 'tailors_data', revNode: 'orders',   invNode: '',         label: 'ร้านตัดเสื้อผ้า' }
  };
  const biz = BIZ_MAP[pageName];
  if (!biz) return;

  function getShopId() {
    const p = new URLSearchParams(location.search);
    return (p.get('shop') || (pageName === 'admin.html' ? 'pangnawat' : 'demo')).toLowerCase().replace(/[^a-z0-9-_]/g, '') || 'demo';
  }
  const SHOP_ID = getShopId();
  const esc = (s) => (window.escapeHtml ? window.escapeHtml(s) : String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])));

  let taxConfig = { vatEnabled: false, vatMode: 'included', taxId: '', taxName: '', taxAddr: '' };
  let expensesList = [];
  let revenueList = [];
  let inventoryMap = {};
  let currentTab = 'cashbook';
  let currentRange = 'month';
  let dataBound = false;

  function parseTs(o) {
    if (!o) return 0;
    const raw = o.createdAt || o.timestamp || o.paidAt || o.date || 0;
    if (typeof raw === 'number' && raw > 1000000000) return raw;
    const d = new Date(raw);
    return isNaN(d.getTime()) ? 0 : d.getTime();
  }

  function extractAmount(o) {
    if (!o || typeof o !== 'object') return 0;
    if (o.status === 'cancelled' || o.status === 'rejected' || o.billStatus === 'void') return 0;
    if (pageName === 'dorm-admin.html' && o.status !== 'paid' && o.isPaid !== true) return 0;
    const v = o.totalAmount ?? o.total ?? o.grandTotal ?? o.finalPrice ?? o.amount ?? o.price ?? 0;
    return Math.max(0, Number(v) || 0);
  }

  function inRange(ts, range) {
    if (range === 'all') return true;
    const d = new Date(Number(ts || 0));
    const now = new Date();
    if (range === 'today') return d.toDateString() === now.toDateString();
    if (range === 'month') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    if (range === 'year') return d.getFullYear() === now.getFullYear();
    return true;
  }

  // Thai Personal Income Tax Progressive Brackets (after expenses + 60,000 personal deduction)
  function calcThaiPIT(netIncome) {
    const inc = Math.max(0, Number(netIncome) || 0);
    const brackets = [
      [150000, 0],
      [300000, 0.05],
      [500000, 0.10],
      [750000, 0.15],
      [1000000, 0.20],
      [2000000, 0.25],
      [5000000, 0.30],
      [Infinity, 0.35]
    ];
    let tax = 0, prev = 0;
    for (const [cap, rate] of brackets) {
      if (inc <= prev) break;
      const taxable = Math.min(inc, cap) - prev;
      tax += taxable * rate;
      prev = cap;
    }
    return Math.round(tax);
  }

  function bindFirebaseOnce() {
    if (dataBound) return;
    if (typeof window.firebase === 'undefined' || !firebase.apps || !firebase.apps.length || !firebase.database) return;
    if (!firebase.auth || !firebase.auth().currentUser) return;
    dataBound = true;

    const baseRef = firebase.database().ref(`${biz.root}/${SHOP_ID}`);

    baseRef.child('_accounting/taxConfig').on('value', snap => {
      taxConfig = Object.assign({ vatEnabled: false, vatMode: 'included', taxId: '', taxName: '', taxAddr: '' }, snap.val() || {});
      if (isModalOpen()) renderBody();
    });

    baseRef.child('_accounting/expenses').on('value', snap => {
      const val = snap.val() || {};
      expensesList = Object.entries(val).map(([k, v]) => Object.assign({ key: k }, v)).sort((a, b) => (b.dateTs || b.createdAt || 0) - (a.dateTs || a.createdAt || 0));
      if (isModalOpen()) renderBody();
    });

    if (biz.revNode) {
      baseRef.child(biz.revNode).on('value', snap => {
        const val = snap.val() || {};
        revenueList = Object.entries(val).map(([k, v]) => ({
          key: k,
          refNo: (v && (v.billNo || v.orderId || v.orderNo || v.roomNo)) || k.slice(-6),
          amount: extractAmount(v),
          ts: parseTs(v),
          raw: v
        })).filter(r => r.amount > 0);
        if (isModalOpen()) renderBody();
      });
    }

    if (biz.invNode) {
      baseRef.child(biz.invNode).on('value', snap => {
        inventoryMap = snap.val() || {};
      });
    }
  }

  function isModalOpen() {
    const m = document.getElementById('sapsong-acc-modal');
    return Boolean(m && m.style.display === 'flex');
  }

  function ensureModal() {
    if (document.getElementById('sapsong-acc-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'sapsong-acc-modal';
    modal.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(15,23,42,0.75);backdrop-filter:blur(6px);z-index:120000;align-items:center;justify-content:center;padding:12px;font-family:Prompt,system-ui,sans-serif;';
    modal.innerHTML = `
      <div id="sapsong-acc-card" style="background:#fff;color:#0f172a;border-radius:26px;max-width:860px;width:100%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.35);">
        <div style="padding:16px 20px;background:linear-gradient(135deg,#0f766e,#065f46);color:#fff;display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div style="font-size:17px;font-weight:800;">📒 บัญชีร้าน & เตรียมภาษี (SAPSONG Tax Pack)</div>
            <div style="font-size:11px;color:#a7f3d0;">${esc(biz.label)} • รหัสร้าน: ${esc(SHOP_ID)}</div>
          </div>
          <button type="button" id="sapsong-acc-close" style="background:rgba(255,255,255,0.2);color:#fff;border:none;width:34px;height:34px;border-radius:12px;font-size:20px;font-weight:800;cursor:pointer;">&times;</button>
        </div>
        <div id="sapsong-acc-tabs" style="display:flex;gap:6px;padding:10px 16px;background:#f8fafc;border-bottom:1px solid #e2e8f0;overflow-x:auto;"></div>
        <div id="sapsong-acc-body" style="padding:16px 20px;overflow-y:auto;flex:1;font-size:13px;"></div>
      </div>
    `;
    modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
    document.body.appendChild(modal);
    document.getElementById('sapsong-acc-close').addEventListener('click', closeModal);
  }

  function closeModal() {
    const m = document.getElementById('sapsong-acc-modal');
    if (m) m.style.display = 'none';
  }

  function openModal(tab) {
    if (typeof window.firebase === 'undefined' || !firebase.auth || !firebase.auth().currentUser) {
      return alert('กรุณาเข้าสู่ระบบแอดมินร้านก่อนใช้งานระบบบัญชี & ภาษีครับ');
    }
    bindFirebaseOnce();
    ensureModal();
    if (tab) currentTab = tab;
    document.getElementById('sapsong-acc-modal').style.display = 'flex';
    renderTabs();
    renderBody();
  }

  function renderTabs() {
    const tabs = [
      ['cashbook', '📒 รายรับ–รายจ่าย'],
      ['tax', '🚨 เพดาน VAT 1.8M & ภาษี'],
      ['vat', '🧾 ตั้งค่า VAT 7% / ABB'],
      ['export', '📤 ส่งออกส่งบัญชี (CSV)']
    ];
    const box = document.getElementById('sapsong-acc-tabs');
    if (!box) return;
    box.innerHTML = tabs.map(([id, label]) => {
      const act = currentTab === id;
      return `<button type="button" data-acc-tab="${id}" style="padding:8px 14px;border-radius:999px;border:1px solid ${act ? '#0f766e' : '#cbd5e1'};background:${act ? '#0f766e' : '#fff'};color:${act ? '#fff' : '#334155'};font-weight:700;font-size:12px;cursor:pointer;white-space:nowrap;font-family:inherit;">${label}</button>`;
    }).join('');
    box.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      currentTab = b.getAttribute('data-acc-tab');
      renderTabs();
      renderBody();
    }));
  }

  function renderBody() {
    const body = document.getElementById('sapsong-acc-body');
    if (!body) return;

    const revInRange = revenueList.filter(r => inRange(r.ts, currentRange));
    const expInRange = expensesList.filter(e => inRange(e.dateTs || e.createdAt, currentRange));
    const totalRev = revInRange.reduce((s, r) => s + r.amount, 0);
    const totalExp = expInRange.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const netProfit = totalRev - totalExp;

    if (currentTab === 'cashbook') {
      const ranges = [['today', 'วันนี้'], ['month', 'เดือนนี้'], ['year', 'ปีนี้'], ['all', 'ทั้งหมด']];
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <div style="font-weight:800;font-size:14px;">สรุปสมุดรายรับ–รายจ่าย</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            ${ranges.map(([k, l]) => `<button type="button" data-rng="${k}" style="padding:5px 12px;border-radius:999px;border:1px solid ${currentRange === k ? '#0f766e' : '#cbd5e1'};background:${currentRange === k ? '#0f766e' : '#f8fafc'};color:${currentRange === k ? '#fff' : '#334155'};font-weight:700;font-size:11px;cursor:pointer;font-family:inherit;">${l}</button>`).join('')}
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px;">
          <div style="background:#f0fdfa;border:1.5px solid #99f6e4;border-radius:16px;padding:12px;"><div style="font-size:11px;color:#0f766e;font-weight:700;">รายรับจากยอดขาย (${revInRange.length} บิล)</div><div style="font-size:20px;font-weight:900;color:#0f766e;">${totalRev.toLocaleString()} ฿</div></div>
          <div style="background:#fff1f2;border:1.5px solid #fecdd3;border-radius:16px;padding:12px;"><div style="font-size:11px;color:#be123c;font-weight:700;">รายจ่ายร้าน (${expInRange.length} รายการ)</div><div style="font-size:20px;font-weight:900;color:#be123c;">${totalExp.toLocaleString()} ฿</div></div>
          <div style="background:#ecfdf5;border:1.5px solid #6ee7b7;border-radius:16px;padding:12px;"><div style="font-size:11px;color:#047857;font-weight:700;">กำไรสุทธิหลังหักรายจ่าย</div><div style="font-size:20px;font-weight:900;color:${netProfit >= 0 ? '#059669' : '#dc2626'};">${netProfit >= 0 ? '+' : ''}${netProfit.toLocaleString()} ฿</div></div>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:18px;padding:14px;margin-bottom:14px;">
          <div style="font-weight:800;font-size:12px;margin-bottom:8px;">➕ บันทึกรายจ่ายร้านใหม่</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;">
            <select id="acc-exp-cat" style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:10px;font-size:12px;font-family:inherit;">
              <option value="ซื้อของเข้าร้าน/วัตถุดิบ">📦 ซื้อของเข้าร้าน/วัตถุดิบ</option>
              <option value="ค่าเช่าที่">🏠 ค่าเช่าที่</option>
              <option value="ค่าน้ำ-ค่าไฟ">⚡ ค่าน้ำ-ค่าไฟ</option>
              <option value="ค่าแรงพนักงาน">👥 ค่าแรงพนักงาน</option>
              <option value="ค่าขนส่ง/การตลาด">📣 ค่าขนส่ง/การตลาด</option>
              <option value="อื่นๆ">📝 อื่นๆ</option>
            </select>
            <input type="text" id="acc-exp-desc" placeholder="รายละเอียด เช่น ซื้อน้ำดื่มแม็คโคร" style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:10px;font-size:12px;font-family:inherit;">
            <input type="number" id="acc-exp-amt" placeholder="จำนวนเงิน (บาท)" min="1" style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:10px;font-size:12px;font-weight:700;font-family:inherit;">
            <input type="date" id="acc-exp-date" value="${new Date().toISOString().slice(0, 10)}" style="padding:8px 10px;border:1px solid #cbd5e1;border-radius:10px;font-size:12px;font-family:inherit;">
            <button type="button" id="acc-exp-save" style="padding:8px 14px;border:none;border-radius:10px;background:#0f766e;color:#fff;font-weight:800;font-size:12px;cursor:pointer;font-family:inherit;">💾 บันทึกรายจ่าย</button>
          </div>
        </div>
        <div style="font-weight:800;font-size:12px;margin-bottom:6px;">รายการรายจ่ายล่าสุด</div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:220px;overflow-y:auto;">
          ${expInRange.length ? expInRange.map(e => `
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:9px 12px;border:1px solid #e2e8f0;border-radius:12px;background:#fff;font-size:12px;">
              <div>
                <div style="font-weight:700;">[${esc(e.category || 'อื่นๆ')}] ${esc(e.desc || '-')}</div>
                <div style="font-size:11px;color:#64748b;">${esc(e.dateStr || new Date(e.createdAt || 0).toLocaleDateString('th-TH'))}</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <strong style="color:#be123c;">-${Number(e.amount || 0).toLocaleString()} ฿</strong>
                <button type="button" data-del-exp="${e.key}" style="border:none;background:#fee2e2;color:#b91c1c;padding:4px 8px;border-radius:8px;font-size:11px;font-weight:700;cursor:pointer;">ลบ</button>
              </div>
            </div>
          `).join('') : '<div style="text-align:center;color:#94a3b8;padding:18px;font-size:12px;">ยังไม่มีรายจ่ายในช่วงเวลานี้</div>'}
        </div>
      `;
      body.querySelectorAll('[data-rng]').forEach(b => b.addEventListener('click', () => { currentRange = b.getAttribute('data-rng'); renderBody(); }));
      document.getElementById('acc-exp-save').addEventListener('click', saveExpense);
      body.querySelectorAll('[data-del-exp]').forEach(b => b.addEventListener('click', () => deleteExpense(b.getAttribute('data-del-exp'))));
      return;
    }

    if (currentTab === 'tax') {
      const yearRev = revenueList.filter(r => inRange(r.ts, 'year')).reduce((s, r) => s + r.amount, 0);
      const yearExp = expensesList.filter(e => inRange(e.dateTs || e.createdAt, 'year')).reduce((s, e) => s + (Number(e.amount) || 0), 0);
      const vatCap = 1800000;
      const pct = Math.min(100, Math.round((yearRev / vatCap) * 100));
      const barColor = pct >= 100 ? '#dc2626' : pct >= 75 ? '#d97706' : '#059669';
      const vatAlert = pct >= 100
        ? '🚨 ยอดขายปีนี้เกิน 1.8 ล้านบาทแล้ว! ตามกฎหมายต้องจดทะเบียน VAT 7% ภายใน 30 วัน'
        : pct >= 75
          ? '⚠️ ยอดขายใกล้แตะเพดาน 1.8 ล้านบาท/ปี แนะนำวางแผนบัญชี/ปรึกษาสำนักงานบัญชีล่วงหน้า'
          : '✅ ยอดขายปีนี้ยังไม่ถึงเกณฑ์จด VAT 7% (เหลือระยะอีก ' + (vatCap - yearRev).toLocaleString() + ' ฿)';

      const netFlat60 = Math.max(0, Math.round(yearRev * 0.40) - 60000);
      const netActual = Math.max(0, yearRev - yearExp - 60000);
      const taxFlat60 = calcThaiPIT(netFlat60);
      const taxActual = calcThaiPIT(netActual);
      const bestMsg = taxActual < taxFlat60
        ? `💡 แนะนำ "หักตามจริง" ประหยัดภาษีกว่า ${(taxFlat60 - taxActual).toLocaleString()} ฿ (ต้องเก็บบิลรายจ่ายให้ครบ)`
        : `💡 แนะนำ "หักเหมา 60%" ง่ายและคุ้มกว่า (ประหยัดกว่า ${(taxActual - taxFlat60).toLocaleString()} ฿)`;

      body.innerHTML = `
        <div style="background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:18px;padding:16px;margin-bottom:14px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:14px;">🚨 เกจวัดเพดาน VAT 1,800,000 บาท/ปี (ปี ${new Date().getFullYear() + 543})</strong>
            <strong style="color:${barColor};font-size:15px;">${pct}%</strong>
          </div>
          <div style="height:14px;background:#e2e8f0;border-radius:999px;overflow:hidden;margin-bottom:8px;">
            <div style="width:${pct}%;height:100%;background:${barColor};transition:width 0.3s;"></div>
          </div>
          <div style="font-size:12px;font-weight:700;color:#334155;">ยอดขายสะสมปีนี้: <strong>${yearRev.toLocaleString()} ฿</strong> / 1,800,000 ฿</div>
          <div style="font-size:12px;font-weight:700;color:${barColor};margin-top:4px;">${vatAlert}</div>
        </div>

        <div style="font-weight:800;font-size:14px;margin-bottom:8px;">🧮 ประมาณการภาษีเงินได้บุคคลธรรมดา (ภ.ง.ด.90 / ภ.ง.ด.94)</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:10px;">
          <div style="background:#fff;border:1.5px solid #99f6e4;border-radius:16px;padding:14px;">
            <div style="font-weight:800;color:#0f766e;">วิธีที่ 1: หักค่าใช้จ่ายเหมา 60%</div>
            <div style="font-size:11px;color:#64748b;margin-top:4px;">รายได้สุทธิหลังหักลดหย่อนส่วนตัว 60,000 บ.: <strong>${netFlat60.toLocaleString()} ฿</strong></div>
            <div style="font-size:22px;font-weight:900;color:#0f766e;margin-top:8px;">ภาษีประมาณ ${taxFlat60.toLocaleString()} ฿</div>
          </div>
          <div style="background:#fff;border:1.5px solid #bfdbfe;border-radius:16px;padding:14px;">
            <div style="font-weight:800;color:#1d4ed8;">วิธีที่ 2: หักค่าใช้จ่ายตามจริง (${yearExp.toLocaleString()} ฿)</div>
            <div style="font-size:11px;color:#64748b;margin-top:4px;">รายได้สุทธิหลังหักลดหย่อนส่วนตัว 60,000 บ.: <strong>${netActual.toLocaleString()} ฿</strong></div>
            <div style="font-size:22px;font-weight:900;color:#1d4ed8;margin-top:8px;">ภาษีประมาณ ${taxActual.toLocaleString()} ฿</div>
          </div>
        </div>
        <div style="background:#ecfdf5;border:1px solid #6ee7b7;border-radius:14px;padding:11px 14px;font-size:12px;font-weight:800;color:#065f46;">${bestMsg}</div>
        <div style="font-size:11px;color:#64748b;margin-top:8px;">* ตัวเลขนี้เป็นการคำนวณเบื้องต้นตามขั้นบันไดภาษี 0%–35% (ยังไม่รวมค่าลดหย่อนอื่นๆ เช่น บุตร ประกันชีวิต หรือกองทุน)</div>
      `;
      return;
    }

    if (currentTab === 'vat') {
      body.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:12px;max-width:540px;">
          <label style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px;cursor:pointer;">
            <input type="checkbox" id="vat-enabled" ${taxConfig.vatEnabled ? 'checked' : ''} style="width:18px;height:18px;">
            เปิดใช้งานโหมด VAT 7% และพิมพ์หัวบิล "ใบกำกับภาษีอย่างย่อ (ABB)"
          </label>
          <div>
            <label style="display:block;font-weight:700;font-size:12px;margin-bottom:4px;">รูปแบบการคิด VAT 7%</label>
            <select id="vat-mode" style="width:100%;padding:9px 12px;border:1px solid #cbd5e1;border-radius:12px;font-size:13px;font-family:inherit;">
              <option value="included" ${taxConfig.vatMode !== 'excluded' ? 'selected' : ''}>ราคารวม VAT 7% แล้ว (VAT Included — นิยมสุดในร้านค้าปลีก)</option>
              <option value="excluded" ${taxConfig.vatMode === 'excluded' ? 'selected' : ''}>ราคาสินค้ายังไม่รวม VAT (VAT Excluded)</option>
            </select>
          </div>
          <div>
            <label style="display:block;font-weight:700;font-size:12px;margin-bottom:4px;">เลขประจำตัวผู้เสียภาษี (13 หลัก)</label>
            <input type="text" id="vat-tax-id" value="${esc(taxConfig.taxId || '')}" placeholder="เช่น 0105560012345" style="width:100%;padding:9px 12px;border:1px solid #cbd5e1;border-radius:12px;font-size:13px;font-family:monospace;">
          </div>
          <div>
            <label style="display:block;font-weight:700;font-size:12px;margin-bottom:4px;">ชื่อร้าน / บริษัทตามทะเบียนภาษี</label>
            <input type="text" id="vat-tax-name" value="${esc(taxConfig.taxName || '')}" placeholder="เช่น หจก. มินิมาร์ทบ้านฉัน" style="width:100%;padding:9px 12px;border:1px solid #cbd5e1;border-radius:12px;font-size:13px;font-family:inherit;">
          </div>
          <button type="button" id="vat-save-btn" style="padding:11px 18px;border:none;border-radius:14px;background:#0f766e;color:#fff;font-weight:800;font-size:13px;cursor:pointer;font-family:inherit;">💾 บันทึกการตั้งค่า VAT 7%</button>
        </div>
      `;
      document.getElementById('vat-save-btn').addEventListener('click', saveTaxConfig);
      return;
    }

    if (currentTab === 'export') {
      body.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
          <div style="border:1.5px solid #99f6e4;border-radius:18px;padding:16px;background:#f0fdfa;display:flex;flex-direction:column;gap:8px;">
            <div style="font-weight:800;font-size:14px;color:#0f766e;">1. รายงานเงินสดรับ–จ่าย</div>
            <div style="font-size:12px;color:#334155;">รวมรายรับทุกรายการ + รายจ่ายร้าน ใช้ยื่น ภ.ง.ด.90 / ภ.ง.ด.94 หรือส่งบัญชี</div>
            <button type="button" id="exp-cashbook-btn" style="margin-top:auto;padding:9px 14px;border:none;border-radius:12px;background:#0f766e;color:#fff;font-weight:800;cursor:pointer;font-family:inherit;">⬇️ ดาวน์โหลด CSV</button>
          </div>
          <div style="border:1.5px solid #bfdbfe;border-radius:18px;padding:16px;background:#eff6ff;display:flex;flex-direction:column;gap:8px;">
            <div style="font-weight:800;font-size:14px;color:#1d4ed8;">2. รายงานภาษีขาย (ภ.พ.30)</div>
            <div style="font-size:12px;color:#334155;">แยกยอดก่อน VAT + ยอด VAT 7% + ยอดรวมทุกบิลประจำเดือนปัจจุบัน</div>
            <button type="button" id="exp-vat-btn" style="margin-top:auto;padding:9px 14px;border:none;border-radius:12px;background:#1d4ed8;color:#fff;font-weight:800;cursor:pointer;font-family:inherit;">⬇️ ดาวน์โหลด CSV</button>
          </div>
          <div style="border:1.5px solid #fde68a;border-radius:18px;padding:16px;background:#fffbeb;display:flex;flex-direction:column;gap:8px;">
            <div style="font-weight:800;font-size:14px;color:#b45309;">3. มูลค่าสต็อกสินค้าคงเหลือ</div>
            <div style="font-size:12px;color:#334155;">สรุปจำนวนคงเหลือ × ราคาทุน เพื่อปิดงบและตรวจนับสต็อกปลายงวด</div>
            <button type="button" id="exp-inv-btn" style="margin-top:auto;padding:9px 14px;border:none;border-radius:12px;background:#d97706;color:#fff;font-weight:800;cursor:pointer;font-family:inherit;">⬇️ ดาวน์โหลด CSV</button>
          </div>
        </div>
      `;
      document.getElementById('exp-cashbook-btn').addEventListener('click', exportCashbookCSV);
      document.getElementById('exp-vat-btn').addEventListener('click', exportVatSalesCSV);
      document.getElementById('exp-inv-btn').addEventListener('click', exportInventoryCSV);
    }
  }

  function saveExpense() {
    const category = document.getElementById('acc-exp-cat').value;
    const desc = document.getElementById('acc-exp-desc').value.trim();
    const amount = Number(document.getElementById('acc-exp-amt').value) || 0;
    const dateStr = document.getElementById('acc-exp-date').value || new Date().toISOString().slice(0, 10);
    if (!desc || amount <= 0) return alert('กรุณากรอกรายละเอียดและจำนวนเงินให้ครบครับ');
    const dateTs = new Date(dateStr + 'T12:00:00').getTime() || Date.now();
    firebase.database().ref(`${biz.root}/${SHOP_ID}/_accounting/expenses`).push({
      category, desc, amount, dateStr, dateTs, createdAt: Date.now()
    }).then(() => {
      document.getElementById('acc-exp-desc').value = '';
      document.getElementById('acc-exp-amt').value = '';
    }).catch(e => alert('บันทึกไม่สำเร็จ: ' + e.message));
  }

  function deleteExpense(key) {
    if (!confirm('ยืนยันลบรายจ่ายนี้?')) return;
    firebase.database().ref(`${biz.root}/${SHOP_ID}/_accounting/expenses/${key}`).remove();
  }

  function saveTaxConfig() {
    const next = {
      vatEnabled: document.getElementById('vat-enabled').checked,
      vatMode: document.getElementById('vat-mode').value || 'included',
      taxId: document.getElementById('vat-tax-id').value.trim().replace(/[^0-9]/g, '').slice(0, 13),
      taxName: document.getElementById('vat-tax-name').value.trim(),
      updatedAt: Date.now()
    };
    firebase.database().ref(`${biz.root}/${SHOP_ID}/_accounting/taxConfig`).set(next)
      .then(() => alert('✅ บันทึกการตั้งค่า VAT 7% เรียบร้อยแล้วครับ!'))
      .catch(e => alert('บันทึกไม่สำเร็จ: ' + e.message));
  }

  function downloadCSV(filename, rows) {
    const csv = '\uFEFF' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    a.download = filename;
    a.click();
  }

  function exportCashbookCSV() {
    const rows = [['วันที่', 'ประเภท', 'หมวดหมู่/เลขบิล', 'รายละเอียด', 'รายรับ (บาท)', 'รายจ่าย (บาท)']];
    const items = [];
    revenueList.forEach(r => items.push({ ts: r.ts, type: 'รายรับ', cat: '#' + r.refNo, desc: 'ยอดขาย', inc: r.amount, exp: 0 }));
    expensesList.forEach(e => items.push({ ts: e.dateTs || e.createdAt, type: 'รายจ่าย', cat: e.category || 'อื่นๆ', desc: e.desc || '-', inc: 0, exp: Number(e.amount || 0) }));
    items.sort((a, b) => b.ts - a.ts).forEach(it => rows.push([new Date(it.ts).toLocaleString('th-TH'), it.type, it.cat, it.desc, it.inc, it.exp]));
    downloadCSV(`cashbook-${SHOP_ID}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }

  function exportVatSalesCSV() {
    const rows = [['วันที่', 'เลขที่บิล', 'โหมด VAT', 'มูลค่าก่อน VAT (บาท)', 'VAT 7% (บาท)', 'ยอดรวมสุทธิ (บาท)']];
    const isExcl = taxConfig.vatMode === 'excluded';
    revenueList.filter(r => inRange(r.ts, 'month')).forEach(r => {
      const amt = r.amount;
      const base = isExcl ? amt : +(amt / 1.07).toFixed(2);
      const vat = isExcl ? +(amt * 0.07).toFixed(2) : +(amt - base).toFixed(2);
      const grand = isExcl ? +(base + vat).toFixed(2) : amt;
      rows.push([new Date(r.ts).toLocaleString('th-TH'), '#' + r.refNo, isExcl ? 'Excluded' : 'Included', base, vat, grand]);
    });
    downloadCSV(`vat-sales-pp30-${SHOP_ID}-${new Date().toISOString().slice(0, 7)}.csv`, rows);
  }

  function exportInventoryCSV() {
    const rows = [['รหัส/บาร์โค้ด', 'ชื่อสินค้า', 'หมวดหมู่', 'คงเหลือ', 'ราคาทุน', 'ราคาขาย', 'มูลค่าสต็อกทุนรวม']];
    Object.values(inventoryMap || {}).forEach(p => {
      if (!p || !p.name) return;
      const stk = Number(p.stock ?? p.qty ?? 0);
      const cost = Number(p.costPrice ?? p.cost ?? 0);
      const price = Number(p.sellPrice ?? p.price ?? 0);
      rows.push([p.barcode || p.sku || '-', p.name, p.category || 'ทั่วไป', stk, cost, price, stk * cost]);
    });
    downloadCSV(`inventory-valuation-${SHOP_ID}-${new Date().toISOString().slice(0, 10)}.csv`, rows);
  }

  function mountAccountingButton() {
    if (document.getElementById('sapsong-btn-accounting')) return;
    const toolsList = document.getElementById('ss-nav-tools') || document.getElementById('ss-nav-main');
    if (!toolsList) return;
    const btn = document.createElement('button');
    btn.id = 'sapsong-btn-accounting';
    btn.type = 'button';
    btn.className = 'ss-nav-btn';
    btn.style.cssText = 'background:linear-gradient(135deg,#0f766e,#059669)!important;color:#fff!important;margin-top:4px;';
    btn.innerText = '📒 บัญชี & ภาษี (VAT)';
    btn.addEventListener('click', () => openModal('cashbook'));
    toolsList.appendChild(btn);
    if (toolsList.parentNode) toolsList.parentNode.style.display = '';
  }

  // Wait for sidebar-layout.js & Firebase auth to mount button + preload taxConfig, then stop polling
  const initTimer = setInterval(() => {
    mountAccountingButton();
    bindFirebaseOnce();
    if (dataBound && document.getElementById('sapsong-btn-accounting')) {
      clearInterval(initTimer);
    }
  }, 1200);

  window.SapsongAccounting = {
    open: openModal,
    getTaxConfig: () => taxConfig
  };
})();
