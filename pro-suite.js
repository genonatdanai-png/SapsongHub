/* SAPSONG HUB — Pro Suite (v87)
 * 5 Self-Contained Pro Features across ALL 11 Business Admin Systems:
 *  1. Auto BOM Stock Deduction & Low-Stock Alert + PO CSV Export
 *  2. Loyalty Points & Prepaid Wallet by Phone Number (with Auto-Earn from Orders)
 *  3. Anti-Fraud Audit Log (Void/Cancel Order Watcher) & Shift Cash Reconciliation
 *  4. Smart Promo Rules (2-for-1, Happy Hour, Min-Spend) & FEFO Expiry Tracker
 *  5. Customer Dual-Screen Display Broadcaster (syncs live POS total/items + PromptPay QR)
 */
(function () {
  'use strict';

  if (window.__sapsongProSuiteLoaded) return;
  window.__sapsongProSuiteLoaded = true;

  const page = (location.pathname.split('/').pop() || '').toLowerCase();
  const BIZ_MAP = {
    'admin.html':          { root: 'shops_data',     revNode: 'orders',   cfgNode: 'paymentConfig', label: 'ร้านอาหาร / คาเฟ่' },
    'dimsum-admin.html':   { root: 'dimsums_data',   revNode: 'orders',   cfgNode: 'config',        label: 'ร้านติ่มซำ' },
    'retail-admin.html':   { root: 'retails_data',   revNode: 'sales',    cfgNode: 'config',        label: 'ร้านค้าปลีก / มินิมาร์ท' },
    'pharmacy-admin.html': { root: 'pharmacys_data', revNode: 'sales',    cfgNode: 'config',        label: 'ร้านขายยา / เภสัชกรรม' },
    'egg-admin.html':       { root: 'eggs_data',       revNode: 'orders',   cfgNode: 'config',        label: 'ฟาร์ม & ร้านขายไข่ไก่' },
    'franchise-admin.html': { root: 'franchises_data', revNode: 'orders',   cfgNode: 'config',        label: 'คลังกลางแฟรนไชส์ (B2B)' },
    'tailor-admin.html':   { root: 'tailors_data',   revNode: 'orders',   cfgNode: 'config',        label: 'ร้านตัดเสื้อผ้า' },
    'stock-admin.html':    { root: 'stocks_data',    revNode: '',         cfgNode: 'config',        label: 'คลังสินค้า & สต็อก' },
    'course-admin.html':   { root: 'courses_data',   revNode: 'orders',   cfgNode: 'config',        label: 'คอร์สเรียนออนไลน์' },
    'court-admin.html':    { root: 'courts_data',    revNode: 'bookings', cfgNode: 'config',        label: 'สนามกีฬา' },
    'dorm-admin.html':     { root: 'dorms_data',     revNode: 'bills',    cfgNode: 'config',        label: 'หอพัก / ห้องเช่า' },
    'lotto-admin.html':    { root: 'lottos_data',    revNode: 'orders',   cfgNode: 'config',        label: 'แผงลอตเตอรี่' }
  };
  const cfg = BIZ_MAP[page];
  if (!cfg) return;

  const params = new URLSearchParams(location.search);
  const SHOP_ID = (params.get('shop') || params.get('id') || (page === 'admin.html' ? 'pangnawat' : 'demo'))
    .trim().toLowerCase().replace(/[^a-z0-9-_]/g, '') || 'demo';

  const state = {
    activeTab: 'stock',
    ingredients: {},
    recipes: {},
    orders: {},
    shopCfg: {},
    bomProcessed: {},
    members: {},
    loyaltyCfg: { bahtPerPoint: 50, pointValue: 1 },
    shifts: [],
    voidLogs: [],
    promos: [],
    expiryList: [],
    displayState: { status: 'idle', total: 0, items: [], note: '' },
    memberSearch: '',
    bound: false,
    prevOrdersSnapshot: null
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });
  const fmt0 = n => Math.round(Number(n || 0)).toLocaleString('th-TH');
  const slug = s => String(s || '').trim().toLowerCase().replace(/[^a-z0-9ก-๙_-]+/g, '_').slice(0, 60) || ('k_' + Date.now());

  function getDb() {
    if (typeof firebase === 'undefined' || !firebase.apps || !firebase.apps.length || !firebase.database) return null;
    return firebase.database();
  }
  function baseRef() {
    const db = getDb();
    return db ? db.ref(`${cfg.root}/${SHOP_ID}`) : null;
  }
  function isModalOpen() {
    const m = document.getElementById('sapsong-pro-modal');
    return Boolean(m && m.classList.contains('open'));
  }

  function injectStyles() {
    if (document.getElementById('sapsong-pro-suite-css')) return;
    const st = document.createElement('style');
    st.id = 'sapsong-pro-suite-css';
    st.textContent = `
      #sapsong-pro-modal { position:fixed; inset:0; z-index:177000; background:rgba(17,17,17,0.56); backdrop-filter:blur(6px); display:none; align-items:center; justify-content:center; padding:10px; font-family:'Prompt','Plus Jakarta Sans',sans-serif; }
      #sapsong-pro-modal.open { display:flex; }
      #sapsong-pro-shell { width:100%; max-width:1100px; max-height:92vh; background:#F7F7F5; color:#111111; border-radius:26px; overflow:hidden; display:flex; flex-direction:column; border:1px solid rgba(0,0,0,0.10); box-shadow:0 28px 70px rgba(0,0,0,0.32); }
      .sp-card { background:#FFFFFF; border:1px solid rgba(0,0,0,0.08); border-radius:20px; padding:14px; }
      .sp-inp { width:100%; padding:8px 12px; border-radius:12px; border:1px solid rgba(0,0,0,0.12); background:#FFFFFF; color:#111111; font-size:13px; outline:none; box-sizing:border-box; font-family:inherit; }
      .sp-inp:focus { border-color:#111111; }
      .sp-btn { padding:8px 14px; border-radius:9999px; font-size:12px; font-weight:700; cursor:pointer; border:1px solid rgba(0,0,0,0.10); background:#FFFFFF; color:#111111; white-space:nowrap; }
      .sp-btn:hover { background:#F3F4F6; }
      .sp-btn-ink { background:#111111; color:#FFFFFF; border-color:#111111; }
      .sp-btn-ink:hover { background:#27272A; }
      .sp-btn-ok { background:#059669; color:#FFFFFF; border-color:#059669; }
      .sp-btn-danger { background:#FFF1F2; color:#BE123C; border-color:#FECDD3; }
      .sp-tab { padding:7px 13px; border-radius:9999px; font-size:12px; font-weight:600; border:none; background:transparent; color:#6B7280; cursor:pointer; white-space:nowrap; }
      .sp-tab.active { background:#111111; color:#FFFFFF; }
      .sp-tnum { font-family:'Plus Jakarta Sans','Prompt',sans-serif; font-variant-numeric:tabular-nums; }
      .sp-badge { display:inline-flex; align-items:center; padding:3px 9px; border-radius:9999px; font-size:11px; font-weight:700; }
      .sp-b-ok { background:#ECFDF5; color:#047857; }
      .sp-b-warn { background:#FFFBEB; color:#B45309; }
      .sp-b-err { background:#FFF1F2; color:#BE123C; }
      .sp-tbl { width:100%; border-collapse:collapse; font-size:12.5px; }
      .sp-tbl th { text-align:left; padding:8px; border-bottom:1px solid rgba(0,0,0,0.08); color:#6B7280; font-size:11px; }
      .sp-tbl td { padding:9px 8px; border-bottom:1px solid rgba(0,0,0,0.05); vertical-align:middle; }
    `;
    document.head.appendChild(st);
  }

  function ensureModal() {
    if (document.getElementById('sapsong-pro-modal')) return;
    injectStyles();
    const ov = document.createElement('div');
    ov.id = 'sapsong-pro-modal';
    ov.innerHTML = `
      <div id="sapsong-pro-shell">
        <div style="padding:14px 18px;background:#111111;color:#FFFFFF;display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <div>
            <div style="font-size:16px;font-weight:800;">👑 SAPSONG Pro Suite — ฟังก์ชันเสริมระดับมืออาชีพ</div>
            <div style="font-size:11px;color:#A1A1AA;">${esc(cfg.label)} • รหัสร้าน: ${esc(SHOP_ID)}</div>
          </div>
          <button type="button" id="sp-close" style="background:rgba(255,255,255,0.16);color:#fff;border:none;width:34px;height:34px;border-radius:12px;font-size:20px;cursor:pointer;">&times;</button>
        </div>
        <div id="sp-tabs" style="display:flex;gap:6px;padding:10px 16px;background:#FFFFFF;border-bottom:1px solid rgba(0,0,0,0.08);overflow-x:auto;"></div>
        <div id="sp-body" style="padding:16px;overflow-y:auto;flex:1;"></div>
      </div>
    `;
    ov.addEventListener('click', e => { if (e.target === ov) ov.classList.remove('open'); });
    document.body.appendChild(ov);
    document.getElementById('sp-close').onclick = () => ov.classList.remove('open');
  }

  // ==================== 1. AUTO BOM STOCK ====================
  function getIngredientLowCount() {
    return Object.values(state.ingredients || {}).filter(ing => ing && Number(ing.minStock || 0) > 0 && Number(ing.stockQty || 0) <= Number(ing.minStock || 0)).length;
  }

  async function syncBomDeductions() {
    const ref = baseRef();
    if (!ref) return alert('ยังไม่เชื่อมต่อฐานข้อมูลครับ');
    const recipesByName = {};
    Object.values(state.recipes || {}).forEach(r => {
      if (r && r.name && Array.isArray(r.items) && r.items.length) {
        recipesByName[slug(r.name)] = r;
      }
    });
    if (!Object.keys(recipesByName).length) {
      return alert('ยังไม่มีการผูกสูตรวัตถุดิบในเมนู — กรุณาไปที่ปุ่ม "🧮 คำนวณต้นทุน" เพื่อผูกสูตรวัตถุดิบก่อนครับ');
    }

    const deltas = {};
    const processedKeys = [];
    Object.entries(state.orders || {}).forEach(([ok, o]) => {
      if (!o || typeof o !== 'object' || state.bomProcessed[ok]) return;
      if (o.status === 'cancelled' || o.status === 'rejected' || o.billStatus === 'void') return;
      const items = Array.isArray(o.items) ? o.items : (o.items && typeof o.items === 'object' ? Object.values(o.items) : []);
      if (!items.length) return;
      let touched = false;
      items.forEach(it => {
        if (!it) return;
        const qtySold = Number(it.qty || it.quantity || 1);
        const rec = recipesByName[slug(it.name || it.title || '')];
        if (!rec) return;
        rec.items.forEach(ri => {
          if (!ri || !ri.ingId || !state.ingredients[ri.ingId]) return;
          deltas[ri.ingId] = (deltas[ri.ingId] || 0) + (Number(ri.qty || 0) * qtySold);
          touched = true;
        });
      });
      if (touched) processedKeys.push(ok);
    });

    if (!processedKeys.length) return alert('✅ สต็อกวัตถุดิบตัดตรงกับออเดอร์ล่าสุดครบทั้งหมดแล้วครับ!');
    const updates = {};
    Object.entries(deltas).forEach(([ingId, used]) => {
      const cur = Number((state.ingredients[ingId] && state.ingredients[ingId].stockQty) || 0);
      updates[`_costing/ingredients/${ingId}/stockQty`] = Math.max(0, +(cur - used).toFixed(3));
    });
    processedKeys.forEach(k => { updates[`_pro/bomProcessed/${k}`] = Date.now(); });
    await ref.update(updates);
    alert(`✅ ตัดสต็อกวัตถุดิบอัตโนมัติจาก ${processedKeys.length} ออเดอร์เรียบร้อยแล้วครับ!`);
  }

  function renderStockTab(body) {
    const ings = Object.entries(state.ingredients || {}).map(([id, v]) => ({ id, ...v }));
    const lowCount = getIngredientLowCount();
    body.innerHTML = `
      <div class="sp-card" style="margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div>
          <div style="font-weight:800;font-size:14.5px;">📦 ตัดสต็อกวัตถุดิบอัตโนมัติตามสูตร (Auto BOM Stock)</div>
          <div style="font-size:12px;color:#6B7280;">เชื่อมต่อโดยตรงกับคลังวัตถุดิบและสูตรจาก <strong>🧮 คำนวณต้นทุน</strong> • แจ้งเตือนใกล้หมด: <strong style="color:${lowCount > 0 ? '#DC2626' : '#059669'};">${lowCount} รายการ</strong></div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="sp-btn sp-btn-ink" id="sp-sync-bom">⚡ ตัดสต็อกจากออเดอร์ล่าสุด</button>
          <button type="button" class="sp-btn" id="sp-export-po">📥 Export ใบสั่งซื้อของใกล้หมด (CSV)</button>
        </div>
      </div>

      <div class="sp-card">
        ${ings.length === 0 ? `<div style="text-align:center;padding:30px;color:#6B7280;">ยังไม่มีวัตถุดิบในคลัง — กดปุ่ม <strong>🧮 คำนวณต้นทุน → คลังวัตถุดิบ</strong> เพื่อเพิ่มวัตถุดิบก่อนนะครับ</div>` : `
          <div style="overflow-x:auto;">
            <table class="sp-tbl">
              <thead><tr><th>วัตถุดิบ</th><th>หน่วย</th><th>คงเหลือจริง</th><th>จุดเตือนขั้นต่ำ (Min)</th><th>สถานะ</th><th>เติมสต็อก</th></tr></thead>
              <tbody>
                ${ings.map(ing => {
                  const qty = Number(ing.stockQty || 0);
                  const min = Number(ing.minStock || 0);
                  const isLow = min > 0 && qty <= min;
                  const badge = min === 0
                    ? '<span class="sp-badge" style="background:#F3F4F6;color:#4B5563;">ยังไม่ตั้ง Min</span>'
                    : isLow
                      ? '<span class="sp-badge sp-b-err">🔴 ใกล้หมด/ต้องสั่ง</span>'
                      : '<span class="sp-badge sp-b-ok">🟢 เพียงพอ</span>';
                  return `
                    <tr>
                      <td><strong>${esc(ing.name)}</strong></td>
                      <td>${esc(ing.unit || 'กรัม')}</td>
                      <td><input type="number" step="0.1" class="sp-inp sp-tnum" style="width:95px;" value="${qty}" onchange="window.SapsongProSuite.updateIngStock('${esc(ing.id)}','stockQty',this.value)" /></td>
                      <td><input type="number" step="0.1" class="sp-inp sp-tnum" style="width:95px;" value="${min}" onchange="window.SapsongProSuite.updateIngStock('${esc(ing.id)}','minStock',this.value)" /></td>
                      <td>${badge}</td>
                      <td>
                        <div style="display:flex;gap:4px;">
                          <button type="button" class="sp-btn" onclick="window.SapsongProSuite.addIngStock('${esc(ing.id)}',${Number(ing.packSize || 100)})">+1 แพ็ก (${Number(ing.packSize || 100)})</button>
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
    `;
    document.getElementById('sp-sync-bom').onclick = syncBomDeductions;
    document.getElementById('sp-export-po').onclick = () => {
      const low = ings.filter(i => Number(i.minStock || 0) > 0 && Number(i.stockQty || 0) <= Number(i.minStock || 0));
      if (!low.length) return alert('🎉 ยังไม่มีวัตถุดิบที่ต่ำกว่าจุดสั่งซื้อครับ');
      const rows = [['วัตถุดิบ', 'หน่วย', 'คงเหลือ', 'ขั้นต่ำ', 'แนะนำสั่งเพิ่ม(แพ็ก)']].concat(
        low.map(i => [`"${String(i.name).replace(/"/g, '""')}"`, i.unit || '', Number(i.stockQty || 0), Number(i.minStock || 0), 1])
      );
      downloadCSV(`po-low-stock-${SHOP_ID}.csv`, rows);
    };
  }

  // ==================== 2. LOYALTY & PREPAID WALLET ====================
  async function syncLoyaltyFromOrders() {
    const ref = baseRef();
    if (!ref) return;
    const rate = Math.max(1, Number(state.loyaltyCfg.bahtPerPoint || 50));
    const updates = {};
    let credited = 0;
    const memberSnap = { ...state.members };

    Object.entries(state.orders || {}).forEach(([ok, o]) => {
      if (!o || typeof o !== 'object' || o._loyaltyCredited) return;
      if (o.status === 'cancelled' || o.status === 'rejected' || o.billStatus === 'void') return;
      const rawPhone = String(o.customerPhone || o.phone || o.tel || '').replace(/[^0-9]/g, '');
      if (rawPhone.length < 9) return;
      const amt = Number(o.totalAmount ?? o.total ?? o.grandTotal ?? o.amount ?? 0);
      const pts = Math.floor(amt / rate);
      if (pts <= 0 && amt <= 0) return;

      const cur = memberSnap[rawPhone] || { name: o.customerName || 'ลูกค้าสมาชิก', phone: rawPhone, points: 0, wallet: 0, totalSpent: 0, visits: 0 };
      cur.points = Number(cur.points || 0) + pts;
      cur.totalSpent = Number(cur.totalSpent || 0) + amt;
      cur.visits = Number(cur.visits || 0) + 1;
      cur.updatedAt = Date.now();
      memberSnap[rawPhone] = cur;
      updates[`_pro/members/${rawPhone}`] = cur;
      updates[`${cfg.revNode}/${ok}/_loyaltyCredited`] = true;
      credited++;
    });

    if (!credited) return alert('ยังไม่มีออเดอร์ใหม่ที่มีเบอร์โทรลูกค้าให้สะสมแต้มครับ');
    await ref.update(updates);
    alert(`🏆 สะสมแต้มให้อัตโนมัติจาก ${credited} ออเดอร์เรียบร้อยแล้วครับ!`);
  }

  function renderLoyaltyTab(body) {
    const q = state.memberSearch.trim().toLowerCase();
    const list = Object.values(state.members || {}).filter(m => !q || (m.phone || '').includes(q) || (m.name || '').toLowerCase().includes(q))
      .sort((a, b) => (b.points || 0) - (a.points || 0));

    body.innerHTML = `
      <div class="sp-card" style="margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <div style="font-weight:800;font-size:14.5px;">🏆 สะสมแต้ม & กระเป๋าเงินสมาชิก (Loyalty & Wallet)</div>
            <div style="font-size:12px;color:#6B7280;">สะสมแต้มด้วยเบอร์โทร • อัตราปัจจุบัน: ทุก <strong>${Number(state.loyaltyCfg.bahtPerPoint || 50)} ฿</strong> = 1 แต้ม (แลกส่วนลด <strong>${Number(state.loyaltyCfg.pointValue || 1)} ฿</strong>/แต้ม)</div>
          </div>
          ${cfg.revNode ? `<button type="button" class="sp-btn sp-btn-ink" id="sp-sync-loyalty">⚡ ดึงแต้มจากออเดอร์ที่มีเบอร์โทร</button>` : ''}
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px;">
          <input id="sp-mem-phone" class="sp-inp" placeholder="เบอร์โทรสมาชิก (เช่น 0812345678)" />
          <input id="sp-mem-name" class="sp-inp" placeholder="ชื่อลูกค้า" />
          <input id="sp-mem-pts" type="number" class="sp-inp" placeholder="+/- แต้ม (เช่น 10)" value="10" />
          <input id="sp-mem-wallet" type="number" class="sp-inp" placeholder="+/- เงินในกระเป๋า (฿)" value="0" />
          <button type="button" class="sp-btn sp-btn-ok" id="sp-mem-save">💾 เพิ่ม / อัปเดตสมาชิก</button>
        </div>
      </div>

      <div class="sp-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
          <div style="font-weight:700;">รายชื่อสมาชิกทั้งหมด (${list.length} คน)</div>
          <input id="sp-mem-search" class="sp-inp" style="max-width:240px;" placeholder="🔍 ค้นหาเบอร์โทร / ชื่อ..." value="${esc(state.memberSearch)}" />
        </div>
        ${list.length === 0 ? `<div style="text-align:center;padding:24px;color:#6B7280;">ยังไม่มีสมาชิก — เพิ่มด้านบนหรือกดดึงจากออเดอร์ได้เลยครับ</div>` : `
          <div style="overflow-x:auto;">
            <table class="sp-tbl">
              <thead><tr><th>เบอร์โทร</th><th>ชื่อลูกค้า</th><th>แต้มสะสม</th><th>ยอดเงินล่วงหน้า (Wallet)</th><th>ยอดซื้อสะสม</th><th>จัดการด่วน</th></tr></thead>
              <tbody>
                ${list.map(m => `
                  <tr>
                    <td class="sp-tnum"><strong>${esc(m.phone)}</strong></td>
                    <td>${esc(m.name || '-')}</td>
                    <td><span class="sp-badge sp-b-ok sp-tnum">${fmt0(m.points)} แต้ม</span></td>
                    <td class="sp-tnum" style="font-weight:700;">฿${fmt(m.wallet)}</td>
                    <td class="sp-tnum" style="color:#6B7280;">฿${fmt(m.totalSpent)} (${m.visits || 0} ครั้ง)</td>
                    <td>
                      <div style="display:flex;gap:5px;flex-wrap:wrap;">
                        <button type="button" class="sp-btn" onclick="window.SapsongProSuite.adjustMember('${esc(m.phone)}', -10, 0)">แลก 10 แต้ม</button>
                        <button type="button" class="sp-btn" onclick="window.SapsongProSuite.adjustMember('${esc(m.phone)}', 0, 100)">+เติม 100฿</button>
                        <button type="button" class="sp-btn sp-btn-danger" onclick="window.SapsongProSuite.adjustMember('${esc(m.phone)}', 0, -50)">-ตัด 50฿</button>
                      </div>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
    const syncBtn = document.getElementById('sp-sync-loyalty');
    if (syncBtn) syncBtn.onclick = syncLoyaltyFromOrders;
    document.getElementById('sp-mem-search').oninput = e => { state.memberSearch = e.target.value; renderBody(); };
    document.getElementById('sp-mem-save').onclick = async () => {
      const phone = String(document.getElementById('sp-mem-phone').value || '').replace(/[^0-9]/g, '');
      const name = String(document.getElementById('sp-mem-name').value || '').trim() || 'ลูกค้าสมาชิก';
      const addPts = Number(document.getElementById('sp-mem-pts').value || 0);
      const addWal = Number(document.getElementById('sp-mem-wallet').value || 0);
      if (phone.length < 9) return alert('กรุณากรอกเบอร์โทรให้ถูกต้องครับ');
      const cur = state.members[phone] || { phone, name, points: 0, wallet: 0, totalSpent: 0, visits: 0 };
      cur.name = name;
      cur.points = Math.max(0, Number(cur.points || 0) + addPts);
      cur.wallet = Math.max(0, Number(cur.wallet || 0) + addWal);
      cur.updatedAt = Date.now();
      await baseRef().child(`_pro/members/${phone}`).set(cur);
      alert('✅ บันทึกข้อมูลสมาชิกเรียบร้อย');
    };
  }

  // ==================== 3. ANTI-FRAUD AUDIT & SHIFT RECONCILIATION ====================
  function renderAuditTab(body) {
    const todayStr = new Date().toDateString();
    let cashSales = 0, transferSales = 0, voidCount = 0;
    Object.values(state.orders || {}).forEach(o => {
      if (!o || typeof o !== 'object') return;
      const ts = o.createdAt || o.timestamp || o.paidAt || 0;
      const isToday = ts ? new Date(ts).toDateString() === todayStr : false;
      if (o.status === 'cancelled' || o.status === 'rejected' || o.billStatus === 'void') {
        if (isToday) voidCount++;
        return;
      }
      if (!isToday) return;
      const amt = Number(o.totalAmount ?? o.total ?? o.grandTotal ?? o.amount ?? 0);
      const pm = String(o.paymentMethod || o.payMethod || '').toLowerCase();
      if (pm.includes('cash') || pm.includes('เงินสด') || !pm) cashSales += amt;
      else transferSales += amt;
    });

    body.innerHTML = `
      <div class="sp-card" style="margin-bottom:12px;">
        <div style="font-weight:800;font-size:14.5px;margin-bottom:8px;">🛡️ ปิดกะเทียบเงินสดในลิ้นชัก (Shift Cash Reconciliation)</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:12px;">
          <div style="background:#F7F7F5;padding:10px 12px;border-radius:14px;">
            <div style="font-size:11px;color:#6B7280;">ยอดขายเงินสดวันนี้ (ระบบ)</div>
            <div class="sp-tnum" style="font-size:18px;font-weight:800;">฿${fmt(cashSales)}</div>
          </div>
          <div style="background:#F7F7F5;padding:10px 12px;border-radius:14px;">
            <div style="font-size:11px;color:#6B7280;">ยอดโอน/QR วันนี้ (ระบบ)</div>
            <div class="sp-tnum" style="font-size:18px;font-weight:800;color:#059669;">฿${fmt(transferSales)}</div>
          </div>
          <div style="background:#FFF1F2;padding:10px 12px;border-radius:14px;">
            <div style="font-size:11px;color:#BE123C;">บิลยกเลิก/Void วันนี้</div>
            <div class="sp-tnum" style="font-size:18px;font-weight:800;color:#BE123C;">${voidCount} บิล</div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end;">
          <div><label style="font-size:11px;font-weight:700;">เงินทอนเปิดลิ้นชัก (฿)</label><input id="sp-sh-open" type="number" class="sp-inp" value="1000" /></div>
          <div><label style="font-size:11px;font-weight:700;">นับเงินสดจริงตอนปิดกะ (฿)</label><input id="sp-sh-actual" type="number" class="sp-inp" placeholder="กรอกยอดที่นับได้จริง" /></div>
          <div><label style="font-size:11px;font-weight:700;">ชื่อพนักงานปิดกะ</label><input id="sp-sh-staff" class="sp-inp" placeholder="เช่น แคชเชียร์ A" /></div>
          <button type="button" class="sp-btn sp-btn-ink" id="sp-sh-save">✅ บันทึกปิดกะ & เทียบส่วนต่าง</button>
        </div>
      </div>

      <div class="sp-card" style="margin-bottom:12px;">
        <div style="font-weight:700;margin-bottom:8px;">📋 ประวัติปิดกะล่าสุด</div>
        ${state.shifts.length === 0 ? `<div style="color:#6B7280;font-size:12.5px;">ยังไม่มีประวัติการปิดกะ</div>` : `
          <div style="overflow-x:auto;">
            <table class="sp-tbl">
              <thead><tr><th>วัน-เวลา</th><th>พนักงาน</th><th>ควรมีในลิ้นชัก</th><th>นับได้จริง</th><th>ส่วนต่าง</th></tr></thead>
              <tbody>
                ${state.shifts.slice(0, 15).map(sh => {
                  const diff = Number(sh.actualCash || 0) - Number(sh.expectedCash || 0);
                  const badge = diff === 0
                    ? '<span class="sp-badge sp-b-ok">ตรงเป๊ะ 0 ฿</span>'
                    : diff > 0
                      ? `<span class="sp-badge sp-b-warn">เกิน +฿${fmt(diff)}</span>`
                      : `<span class="sp-badge sp-b-err">ขาด -฿${fmt(Math.abs(diff))}</span>`;
                  return `<tr><td style="font-size:11px;">${new Date(sh.createdAt).toLocaleString('th-TH')}</td><td>${esc(sh.staff)}</td><td class="sp-tnum">฿${fmt(sh.expectedCash)}</td><td class="sp-tnum">฿${fmt(sh.actualCash)}</td><td>${badge}</td></tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>

      <div class="sp-card">
        <div style="font-weight:700;margin-bottom:8px;">🚨 ประวัติลบบิล / ยกเลิกออเดอร์ (Auto Void Audit — ${state.voidLogs.length} รายการ)</div>
        ${state.voidLogs.length === 0 ? `<div style="color:#6B7280;font-size:12.5px;">ยังไม่มีการยกเลิกหรือลบบิลผิดปกติ</div>` : `
          <div style="overflow-x:auto;">
            <table class="sp-tbl">
              <thead><tr><th>วัน-เวลา</th><th>เหตุการณ์</th><th>เลขอ้างอิง</th><th>ยอดเงิน</th></tr></thead>
              <tbody>
                ${state.voidLogs.slice(0, 30).map(v => `
                  <tr>
                    <td style="font-size:11px;">${new Date(v.createdAt).toLocaleString('th-TH')}</td>
                    <td><span class="sp-badge sp-b-err">${esc(v.action)}</span></td>
                    <td>${esc(v.ref)}</td>
                    <td class="sp-tnum" style="font-weight:700;">฿${fmt(v.amount)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
    document.getElementById('sp-sh-save').onclick = async () => {
      const openCash = Number(document.getElementById('sp-sh-open').value || 0);
      const actualCash = Number(document.getElementById('sp-sh-actual').value);
      const staff = String(document.getElementById('sp-sh-staff').value || '').trim() || 'เจ้าของร้าน';
      if (isNaN(actualCash)) return alert('กรุณากรอกยอดเงินสดที่นับได้จริงครับ');
      const expectedCash = openCash + cashSales;
      await baseRef().child('_pro/shifts').push({
        openCash, cashSales, transferSales, expectedCash, actualCash, staff, createdAt: Date.now()
      });
      const diff = actualCash - expectedCash;
      alert(`✅ บันทึกปิดกะเรียบร้อย!\nควรมีในลิ้นชัก: ฿${fmt(expectedCash)}\nนับได้จริง: ฿${fmt(actualCash)}\nส่วนต่าง: ${diff >= 0 ? '+' : ''}฿${fmt(diff)}`);
    };
  }

  // ==================== 4. SMART PROMO & FEFO EXPIRY ====================
  function renderPromoExpiryTab(body) {
    const today = Date.now();
    body.innerHTML = `
      <div class="sp-card" style="margin-bottom:12px;">
        <div style="font-weight:800;font-size:14.5px;margin-bottom:8px;">⚡ โปรโมชั่นอัตโนมัติ (Smart Promo Rules)</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-bottom:10px;">
          <input id="sp-pr-name" class="sp-inp" placeholder="ชื่อโปร เช่น Happy Hour บ่าย 2" />
          <select id="sp-pr-type" class="sp-inp">
            <option value="b2g1">ซื้อ 2 แถม 1</option>
            <option value="happy_hour">Happy Hour ลด % ตามเวลา</option>
            <option value="min_spend">ซื้อครบยอด ลดบาท</option>
          </select>
          <input id="sp-pr-val" class="sp-inp" placeholder="เงื่อนไข (เช่น 14:00-17:00 ลด 15%)" />
          <button type="button" class="sp-btn sp-btn-ink" id="sp-pr-add">+ เพิ่มโปรโมชั่น</button>
        </div>
        ${state.promos.length === 0 ? `<div style="color:#6B7280;font-size:12.5px;">ยังไม่มีโปรโมชั่นอัตโนมัติ</div>` : `
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${state.promos.map(p => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:#F7F7F5;border-radius:12px;gap:8px;flex-wrap:wrap;">
                <div><strong>${esc(p.name)}</strong> <span class="sp-badge sp-b-ok">${esc(p.type)}</span> <span style="font-size:12px;color:#4B5563;">${esc(p.ruleText)}</span></div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="sp-btn" onclick="window.SapsongProSuite.togglePromo('${esc(p.key)}',${p.active === false})">${p.active === false ? 'เปิดใช้งาน' : 'พักโปร'}</button>
                  <button type="button" class="sp-btn sp-btn-danger" onclick="window.SapsongProSuite.delPromo('${esc(p.key)}')">ลบ</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      <div class="sp-card">
        <div style="font-weight:800;font-size:14.5px;margin-bottom:8px;">⏳ ระบบวันหมดอายุสินค้า & วัตถุดิบ (Expiry FEFO Alert)</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;margin-bottom:10px;">
          <input id="sp-ex-name" class="sp-inp" placeholder="ชื่อสินค้า / ล็อตวัตถุดิบ" />
          <input id="sp-ex-lot" class="sp-inp" placeholder="เลขล็อต (Lot No.)" />
          <input id="sp-ex-qty" type="number" class="sp-inp" placeholder="จำนวน" value="10" />
          <input id="sp-ex-date" type="date" class="sp-inp" />
          <button type="button" class="sp-btn sp-btn-ink" id="sp-ex-add">+ บันทึกล็อต</button>
        </div>
        ${state.expiryList.length === 0 ? `<div style="color:#6B7280;font-size:12.5px;">ยังไม่มีรายการวันหมดอายุ</div>` : `
          <div style="overflow-x:auto;">
            <table class="sp-tbl">
              <thead><tr><th>สินค้า / ล็อต</th><th>จำนวน</th><th>วันหมดอายุ</th><th>สถานะ FEFO</th><th>จัดการ</th></tr></thead>
              <tbody>
                ${state.expiryList.map(ex => {
                  const left = Math.ceil((new Date(ex.expireDate + 'T23:59:59').getTime() - today) / 86400000);
                  const badge = left < 0
                    ? `<span class="sp-badge sp-b-err">🔴 หมดอายุแล้ว ${Math.abs(left)} วัน</span>`
                    : left <= 15
                      ? `<span class="sp-badge sp-b-err">🟠 เหลือ ${left} วัน (รีบขาย/ใช้ก่อน!)</span>`
                      : left <= 30
                        ? `<span class="sp-badge sp-b-warn">🟡 เหลือ ${left} วัน</span>`
                        : `<span class="sp-badge sp-b-ok">🟢 เหลือ ${left} วัน</span>`;
                  return `<tr><td><strong>${esc(ex.name)}</strong> <span style="font-size:11px;color:#6B7280;">(${esc(ex.lot || '-')})</span></td><td class="sp-tnum">${ex.qty}</td><td class="sp-tnum">${esc(ex.expireDate)}</td><td>${badge}</td><td><button type="button" class="sp-btn sp-btn-danger" onclick="window.SapsongProSuite.delExpiry('${esc(ex.key)}')">เคลียร์ออก</button></td></tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </div>
    `;
    document.getElementById('sp-pr-add').onclick = async () => {
      const name = String(document.getElementById('sp-pr-name').value || '').trim();
      const type = document.getElementById('sp-pr-type').value;
      const ruleText = String(document.getElementById('sp-pr-val').value || '').trim();
      if (!name) return alert('กรุณากรอกชื่อโปรโมชั่นครับ');
      await baseRef().child('_pro/promos').push({ name, type, ruleText, active: true, createdAt: Date.now() });
    };
    document.getElementById('sp-ex-add').onclick = async () => {
      const name = String(document.getElementById('sp-ex-name').value || '').trim();
      const lot = String(document.getElementById('sp-ex-lot').value || '').trim();
      const qty = Number(document.getElementById('sp-ex-qty').value || 0);
      const expireDate = document.getElementById('sp-ex-date').value;
      if (!name || !expireDate) return alert('กรุณากรอกชื่อสินค้าและวันหมดอายุครับ');
      await baseRef().child('_pro/expiry').push({ name, lot, qty, expireDate, createdAt: Date.now() });
    };
  }

  // ==================== 5. CUSTOMER DUAL-SCREEN DISPLAY ====================
  function renderDisplayTab(body) {
    const base = location.href.replace(/\/[^/]*$/, '/');
    const dispUrl = `${base}customer-display.html?root=${encodeURIComponent(cfg.root)}&shop=${encodeURIComponent(SHOP_ID)}`;
    body.innerHTML = `
      <div class="sp-card" style="margin-bottom:12px;">
        <div style="font-weight:800;font-size:15px;margin-bottom:6px;">📺 จอแสดงผลลูกค้าฝั่งแคชเชียร์ (Customer Dual-Screen)</div>
        <div style="font-size:12.5px;color:#4B5563;margin-bottom:12px;">เปิดลิงก์นี้บนแท็บเล็ตหรือมือถืออีกเครื่องที่หันหน้าให้ลูกค้า — ระบบจะแสดงรายการสินค้า ยอดรวม และ QR พร้อมเพย์ให้สแกนจ่ายทันทีแบบเรียลไทม์!</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
          <a href="${esc(dispUrl)}" target="_blank" rel="noopener" class="sp-btn sp-btn-ink" style="text-decoration:none;">📺 เปิดหน้าจอฝั่งลูกค้า (แท็บใหม่)</a>
          <button type="button" class="sp-btn" id="sp-copy-disp">📋 คัดลอกลิงก์ไปเปิดอีกเครื่อง</button>
        </div>
        <div style="background:#F7F7F5;padding:12px;border-radius:14px;">
          <div style="font-weight:700;font-size:12.5px;margin-bottom:8px;">ส่งยอดขึ้นจอฝั่งลูกค้าทันที (หรือซิงค์อัตโนมัติเมื่อกดคิดเงิน POS)</div>
          <div style="display:grid;grid-template-columns:1fr 1fr auto auto;gap:8px;align-items:center;">
            <input id="sp-dp-label" class="sp-inp" placeholder="ข้อความ เช่น รวมค่าอาหารโต๊ะ 3" value="${esc(state.displayState.note || '')}" />
            <input id="sp-dp-amt" type="number" class="sp-inp sp-tnum" placeholder="ยอดเงินที่ต้องชำระ (฿)" value="${Number(state.displayState.total || 0) || ''}" />
            <button type="button" class="sp-btn sp-btn-ok" id="sp-dp-push">📡 แสดง QR & ยอดบนจอ</button>
            <button type="button" class="sp-btn" id="sp-dp-clear">พักหน้าจอ</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById('sp-copy-disp').onclick = () => {
      navigator.clipboard.writeText(dispUrl).then(() => alert('📋 คัดลอกลิงก์จอฝั่งลูกค้าแล้ว!')).catch(() => prompt('คัดลอกลิงก์:', dispUrl));
    };
    document.getElementById('sp-dp-push').onclick = async () => {
      const note = String(document.getElementById('sp-dp-label').value || '').trim() || 'ยอดชำระสินค้า';
      const total = Math.max(0, Number(document.getElementById('sp-dp-amt').value || 0));
      const ppId = (state.shopCfg && (state.shopCfg.promptpayId || state.shopCfg.promptpay)) || '';
      const shopName = (state.shopCfg && (state.shopCfg.shopName || state.shopCfg.academyName || state.shopCfg.dormName || state.shopCfg.arenaName)) || SHOP_ID;
      await getDb().ref(`sapsong_hub_pro_display/${SHOP_ID}`).set({
        status: total > 0 ? 'paying' : 'idle',
        total,
        note,
        shopName,
        shopLogo: (state.shopCfg && state.shopCfg.shopLogo) || '',
        promptpayId: ppId,
        items: [{ name: note, qty: 1, price: total }],
        updatedAt: Date.now()
      });
      alert('📡 ส่งยอดขึ้นหน้าจอลูกค้าเรียบร้อยแล้ว!');
    };
    document.getElementById('sp-dp-clear').onclick = async () => {
      await getDb().ref(`sapsong_hub_pro_display/${SHOP_ID}`).update({ status: 'idle', total: 0, items: [], note: '', updatedAt: Date.now() });
    };
  }

  function renderBody() {
    if (!isModalOpen()) return;
    const tabsEl = document.getElementById('sp-tabs');
    const bodyEl = document.getElementById('sp-body');
    if (!tabsEl || !bodyEl) return;

    const lowCnt = getIngredientLowCount();
    const tabs = [
      ['stock',   `📦 สต็อกสูตร BOM${lowCnt > 0 ? ` (${lowCnt})` : ''}`],
      ['loyalty', '🏆 สะสมแต้ม & Wallet'],
      ['audit',   '🛡️ กันโกง & ปิดกะ'],
      ['promo',   '⚡ โปรโมชั่น & หมดอายุ'],
      ['display', '📺 จอฝั่งลูกค้า']
    ];
    tabsEl.innerHTML = tabs.map(([k, l]) => `<button type="button" class="sp-tab ${state.activeTab === k ? 'active' : ''}" onclick="window.SapsongProSuite.setTab('${k}')">${l}</button>`).join('');

    if (state.activeTab === 'stock') renderStockTab(bodyEl);
    else if (state.activeTab === 'loyalty') renderLoyaltyTab(bodyEl);
    else if (state.activeTab === 'audit') renderAuditTab(bodyEl);
    else if (state.activeTab === 'promo') renderPromoExpiryTab(bodyEl);
    else if (state.activeTab === 'display') renderDisplayTab(bodyEl);
  }

  function downloadCSV(filename, rows) {
    const csv = rows.map(r => r.join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  function bindRealtime() {
    if (state.bound) return;
    const ref = baseRef();
    const db = getDb();
    if (!ref || !db) return;
    if (typeof firebase.auth === 'function' && !firebase.auth().currentUser) return;
    state.bound = true;

    ref.child('_costing/ingredients').on('value', s => { state.ingredients = s.val() || {}; renderBody(); });
    ref.child('_costing/recipes').on('value', s => { state.recipes = s.val() || {}; });
    ref.child(cfg.cfgNode).on('value', s => { state.shopCfg = s.val() || {}; });
    ref.child('_pro/bomProcessed').on('value', s => { state.bomProcessed = s.val() || {}; });
    ref.child('_pro/members').on('value', s => { state.members = s.val() || {}; renderBody(); });
    ref.child('_pro/shifts').limitToLast(40).on('value', s => {
      const val = s.val() || {};
      state.shifts = Object.entries(val).map(([k, v]) => ({ ...v, key: k })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      renderBody();
    });
    ref.child('_pro/voidLogs').limitToLast(60).on('value', s => {
      const val = s.val() || {};
      state.voidLogs = Object.entries(val).map(([k, v]) => ({ ...v, key: k })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      renderBody();
    });
    ref.child('_pro/promos').on('value', s => {
      const val = s.val() || {};
      state.promos = Object.entries(val).map(([k, v]) => ({ ...v, key: k }));
      renderBody();
    });
    ref.child('_pro/expiry').on('value', s => {
      const val = s.val() || {};
      state.expiryList = Object.entries(val).map(([k, v]) => ({ ...v, key: k }))
        .sort((a, b) => String(a.expireDate || '').localeCompare(String(b.expireDate || '')));
      renderBody();
    });
    db.ref(`sapsong_hub_pro_display/${SHOP_ID}`).on('value', s => {
      if (s.val()) state.displayState = s.val();
    });

    if (cfg.revNode) {
      ref.child(cfg.revNode).on('value', s => {
        const nextOrders = s.val() || {};
        // Auto Void/Delete Watcher
        if (state.prevOrdersSnapshot) {
          Object.entries(state.prevOrdersSnapshot).forEach(([ok, prev]) => {
            if (!prev || typeof prev !== 'object') return;
            const cur = nextOrders[ok];
            const prevAmt = Number(prev.totalAmount ?? prev.total ?? prev.grandTotal ?? prev.amount ?? 0);
            const prevRef = prev.billNo || prev.orderNo || ok.slice(-6);
            if (!cur) {
              ref.child('_pro/voidLogs').push({ action: 'ลบบิลออกจากระบบ', ref: prevRef, amount: prevAmt, createdAt: Date.now() });
            } else if ((cur.status === 'cancelled' || cur.billStatus === 'void') && prev.status !== 'cancelled' && prev.billStatus !== 'void') {
              ref.child('_pro/voidLogs').push({ action: 'ยกเลิก/Void บิล', ref: prevRef, amount: prevAmt, createdAt: Date.now() });
            }
          });
        }
        state.prevOrdersSnapshot = nextOrders;
        state.orders = nextOrders;
        renderBody();
      });
    }
  }

  function openModal(tab) {
    ensureModal();
    if (tab) state.activeTab = tab;
    bindRealtime();
    document.getElementById('sapsong-pro-modal').classList.add('open');
    renderBody();
  }

  function mountTriggerButton() {
    if (document.getElementById('btn-sapsong-pro-suite')) return true;
    const host = document.getElementById('ss-nav-tools') || document.getElementById('ss-nav-main');
    if (!host) return false;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btn-sapsong-pro-suite';
    btn.className = 'ss-nav-btn';
    btn.style.cssText = 'background:linear-gradient(135deg,#b45309,#d97706)!important;color:#FFFFFF!important;border-color:transparent!important;';
    btn.textContent = '👑 Pro Suite (5 ระบบ)';
    btn.onclick = () => openModal();
    host.appendChild(btn);
    if (host.parentNode) host.parentNode.style.display = '';
    return true;
  }

  const mIv = setInterval(() => {
    bindRealtime();
    if (mountTriggerButton() && state.bound) clearInterval(mIv);
  }, 850);
  if (document.readyState !== 'loading') mountTriggerButton();
  else document.addEventListener('DOMContentLoaded', mountTriggerButton);

  window.SapsongProSuite = {
    open: openModal,
    setTab: (t) => { state.activeTab = t; renderBody(); },
    updateIngStock: async (id, field, val) => {
      await baseRef().child(`_costing/ingredients/${id}/${field}`).set(Math.max(0, Number(val || 0)));
    },
    addIngStock: async (id, addQty) => {
      const cur = Number((state.ingredients[id] && state.ingredients[id].stockQty) || 0);
      await baseRef().child(`_costing/ingredients/${id}/stockQty`).set(+(cur + Number(addQty || 0)).toFixed(3));
    },
    adjustMember: async (phone, dPts, dWal) => {
      const cur = state.members[phone];
      if (!cur) return;
      await baseRef().child(`_pro/members/${phone}`).update({
        points: Math.max(0, Number(cur.points || 0) + dPts),
        wallet: Math.max(0, Number(cur.wallet || 0) + dWal),
        updatedAt: Date.now()
      });
    },
    togglePromo: async (key, nextActive) => {
      await baseRef().child(`_pro/promos/${key}/active`).set(Boolean(nextActive));
    },
    delPromo: async (key) => {
      if (confirm('ลบโปรโมชั่นนี้?')) await baseRef().child(`_pro/promos/${key}`).remove();
    },
    delExpiry: async (key) => {
      await baseRef().child(`_pro/expiry/${key}`).remove();
    }
  };
})();
