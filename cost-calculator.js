/* SAPSONG HUB — Universal Cost & Recipe Calculator (v78)
 * Aura Bistro Luxury Minimalist UI (#F7F7F5, #FFFFFF, #111111, hairline borders, tabular-nums)
 * Features:
 *  1. Menu Cost & Margin Overview (auto-loads shop menus/products + 1-click direct cost or recipe)
 *  2. Ingredients Master (pack price ÷ pack size = exact unit cost; price change auto-updates all menus!)
 *  3. Recipe Costing & Pricing Simulator (BOM ingredients + packaging/overhead + GP % + 3 recommended price tiers)
 *  4. 1-Click CSV Export for Menu Engineering
 */
(function () {
  'use strict';

  if (window.__sapsongCostCalcLoaded) return;
  window.__sapsongCostCalcLoaded = true;

  const page = (location.pathname.split('/').pop() || '').toLowerCase();
  const PAGE_MAP = {
    'admin.html':          { root: 'shops_data',     menuNode: 'menus',    label: 'ร้านอาหาร / เครื่องดื่ม' },
    'dimsum-admin.html':   { root: 'dimsums_data',   menuNode: 'menus',    label: 'ร้านติ่มซำ' },
    'retail-admin.html':   { root: 'retails_data',   menuNode: 'products', label: 'ร้านค้าปลีก / มินิมาร์ท' },
    'pharmacy-admin.html': { root: 'pharmacys_data', menuNode: 'products', label: 'ร้านขายยา / เภสัชกรรม' },
    'egg-admin.html':       { root: 'eggs_data',       menuNode: 'grades',   label: 'ฟาร์ม & ร้านขายไข่ไก่' },
    'franchise-admin.html': { root: 'franchises_data', menuNode: 'products', label: 'คลังกลางแฟรนไชส์ (B2B)' },
    'tailor-admin.html':   { root: 'tailors_data',   menuNode: 'catalog',  label: 'ร้านตัดเสื้อผ้า' },
    'stock-admin.html':    { root: 'stocks_data',    menuNode: 'products', label: 'คลังสินค้า & สต็อก' },
    'course-admin.html':   { root: 'courses_data',   menuNode: 'courses',  label: 'คอร์สเรียนออนไลน์' },
    'court-admin.html':    { root: 'courts_data',    menuNode: 'courts',   label: 'สนามกีฬา' },
    'dorm-admin.html':     { root: 'dorms_data',     menuNode: 'rooms',    label: 'หอพัก / ห้องเช่า' },
    'lotto-admin.html':    { root: 'lottos_data',    menuNode: 'tickets',  label: 'แผงสลากออนไลน์' }
  };

  const cfg = PAGE_MAP[page];
  if (!cfg) return;

  const params = new URLSearchParams(location.search);
  const SHOP_ID = (params.get('shop') || params.get('id') || (page === 'admin.html' ? 'pangnawat' : 'demo')).trim().toLowerCase().replace(/[^a-z0-9-_]/g, '') || 'demo';

  let ingredientsMap = {};
  let recipesMap = {};
  let shopMenus = [];
  let activeTab = 'overview';
  let activeRecipeKey = '';
  let draftRecipe = { name: '', sellPrice: 0, overhead: 0, gpPct: 0, directCost: 0, items: [] };
  let listenersBound = false;

  const esc = s => String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = n => Number(n || 0).toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt0 = n => Math.round(Number(n || 0)).toLocaleString('th-TH');

  function getDbRef() {
    if (typeof firebase === 'undefined' || !firebase.apps || !firebase.apps.length) return null;
    try { return firebase.database().ref(`${cfg.root}/${SHOP_ID}`); } catch (e) { return null; }
  }

  function slugKey(str) {
    return String(str || '').trim().toLowerCase().replace(/[^a-z0-9ก-๙_-]+/g, '_').slice(0, 60) || ('item_' + Date.now());
  }

  function calcIngUnitCost(ing) {
    if (!ing) return 0;
    const packPrice = Number(ing.packPrice || 0);
    const packSize = Number(ing.packSize || 0);
    return packSize > 0 ? (packPrice / packSize) : 0;
  }

  function calcRecipeCost(rec) {
    if (!rec) return { ingCost: 0, overhead: 0, totalCost: 0, hasRecipe: false };
    const items = Array.isArray(rec.items) ? rec.items : [];
    let ingCost = 0;
    if (items.length > 0) {
      items.forEach(it => {
        const ing = ingredientsMap[it.ingId];
        const unitCost = ing ? calcIngUnitCost(ing) : Number(it.fallbackUnitCost || 0);
        ingCost += unitCost * Number(it.qty || 0);
      });
    } else if (Number(rec.directCost || 0) > 0) {
      ingCost = Number(rec.directCost || 0);
    }
    const overhead = Number(rec.overhead || 0);
    return {
      ingCost,
      overhead,
      totalCost: ingCost + overhead,
      hasRecipe: items.length > 0 || Number(rec.directCost || 0) > 0
    };
  }

  function extractShopMenus(rawVal) {
    if (!rawVal || typeof rawVal !== 'object') return [];
    const arr = Array.isArray(rawVal)
      ? rawVal.map((v, i) => v ? Object.assign({ _k: 'idx_' + i }, v) : null).filter(Boolean)
      : Object.entries(rawVal).map(([k, v]) => v ? Object.assign({ _k: k }, v) : null).filter(Boolean);

    return arr.map(m => {
      const name = String(m.name || m.title || m.roomNo || m._k || '').trim();
      let sellPrice = Number(m.sellPrice || m.price || m.retailTray || m.rent || 0);
      if (!sellPrice && Array.isArray(m.sizes) && m.sizes.length) {
        sellPrice = Number(m.sizes[0].price || 0);
      }
      const existingCost = Number(m.costPrice || m.cost || 0);
      return { key: slugKey(m.id || m._k || name), rawKey: m._k, name, category: m.category || '', sellPrice, existingCost };
    }).filter(m => m.name);
  }

  function bindRealtime() {
    if (listenersBound) return;
    const ref = getDbRef();
    if (!ref) return;
    listenersBound = true;

    ref.child('_costing/ingredients').on('value', snap => {
      ingredientsMap = snap.val() || {};
      renderModalBody();
    });
    ref.child('_costing/recipes').on('value', snap => {
      recipesMap = snap.val() || {};
      renderModalBody();
    });
    ref.child(cfg.menuNode).on('value', snap => {
      shopMenus = extractShopMenus(snap.val());
      renderModalBody();
    });
  }

  function injectStyles() {
    if (document.getElementById('sapsong-cost-css')) return;
    const st = document.createElement('style');
    st.id = 'sapsong-cost-css';
    st.textContent = `
      #sapsong-cost-modal {
        position: fixed; inset: 0; z-index: 175000;
        background: rgba(17, 17, 17, 0.52); backdrop-filter: blur(6px);
        display: none; align-items: center; justify-content: center; padding: 12px;
        font-family: 'Prompt', 'Plus Jakarta Sans', sans-serif;
      }
      #sapsong-cost-modal.open { display: flex; }
      #sapsong-cost-shell {
        width: 100%; max-width: 1080px; max-height: 92vh;
        background: #F7F7F5; color: #111111;
        border: 1px solid rgba(0,0,0,0.10); border-radius: 28px;
        box-shadow: 0 28px 70px rgba(0,0,0,0.28);
        display: flex; flex-direction: column; overflow: hidden;
      }
      .cc-tnum { font-family: 'Plus Jakarta Sans', 'Prompt', sans-serif; font-variant-numeric: tabular-nums; }
      .cc-card { background: #FFFFFF; border: 1px solid rgba(0,0,0,0.08); border-radius: 22px; padding: 16px; }
      .cc-inp { width: 100%; padding: 9px 13px; border-radius: 14px; border: 1px solid rgba(0,0,0,0.12); background: #FFFFFF; color: #111111; font-size: 13px; outline: none; }
      .cc-inp:focus { border-color: #111111; }
      .cc-btn { padding: 9px 16px; border-radius: 9999px; font-size: 12px; font-weight: 700; cursor: pointer; border: 1px solid rgba(0,0,0,0.10); background: #FFFFFF; color: #111111; transition: all .15s; }
      .cc-btn:hover { border-color: #111111; }
      .cc-btn-ink { background: #111111; color: #FFFFFF; border-color: #111111; }
      .cc-btn-ink:hover { background: #27272A; }
      .cc-tab { padding: 7px 14px; border-radius: 9999px; font-size: 12px; font-weight: 600; border: none; background: transparent; color: #6B7280; cursor: pointer; white-space: nowrap; }
      .cc-tab.active { background: #111111; color: #FFFFFF; }
    `;
    document.head.appendChild(st);
  }

  function ensureModal() {
    if (document.getElementById('sapsong-cost-modal')) return;
    injectStyles();
    const wrap = document.createElement('div');
    wrap.id = 'sapsong-cost-modal';
    wrap.innerHTML = `
      <div id="sapsong-cost-shell" onclick="event.stopPropagation()">
        <div style="background:#FFFFFF;border-bottom:1px solid rgba(0,0,0,0.08);padding:14px 20px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
          <div>
            <div style="font-weight:800;font-size:16px;color:#111111;">🧮 ระบบคำนวณต้นทุน &amp; กำไรต่อเมนู</div>
            <div style="font-size:11px;color:#6B7280;">${esc(cfg.label)} • ร้าน ${esc(SHOP_ID)} • คำนวณสูตรวัตถุดิบ &amp; แนะนำราคาขายอัตโนมัติ</div>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <div style="display:inline-flex;background:#F7F7F5;border:1px solid rgba(0,0,0,0.08);border-radius:9999px;padding:3px;gap:2px;">
              <button type="button" class="cc-tab active" data-cctab="overview">📊 สรุปกำไรเมนู</button>
              <button type="button" class="cc-tab" data-cctab="ingredients">🧂 คลังวัตถุดิบ</button>
              <button type="button" class="cc-tab" data-cctab="recipe">🧪 ผูกสูตร &amp; ตั้งราคา</button>
            </div>
            <button type="button" id="cc-close-btn" class="cc-btn" style="width:36px;height:36px;padding:0;display:flex;align-items:center;justify-content:center;">✕</button>
          </div>
        </div>
        <div id="sapsong-cost-body" style="padding:18px;overflow-y:auto;flex:1;"></div>
      </div>
    `;
    wrap.addEventListener('click', closeModal);
    document.body.appendChild(wrap);
    document.getElementById('cc-close-btn').onclick = closeModal;
    wrap.querySelectorAll('[data-cctab]').forEach(b => {
      b.onclick = () => {
        activeTab = b.getAttribute('data-cctab');
        wrap.querySelectorAll('[data-cctab]').forEach(x => x.classList.toggle('active', x === b));
        renderModalBody();
      };
    });
  }

  function openModal() {
    ensureModal();
    bindRealtime();
    document.getElementById('sapsong-cost-modal').classList.add('open');
    renderModalBody();
  }

  function closeModal() {
    const m = document.getElementById('sapsong-cost-modal');
    if (m) m.classList.remove('open');
  }

  function getCombinedMenuRows() {
    const map = new Map();
    shopMenus.forEach(m => {
      const rec = recipesMap[m.key] || null;
      const calc = calcRecipeCost(rec);
      const cost = calc.hasRecipe ? calc.totalCost : m.existingCost;
      map.set(m.key, {
        key: m.key,
        name: m.name,
        category: m.category,
        sellPrice: rec && Number(rec.sellPrice) > 0 ? Number(rec.sellPrice) : m.sellPrice,
        cost,
        hasRecipe: calc.hasRecipe,
        gpPct: rec ? Number(rec.gpPct || 0) : 0,
        overhead: rec ? Number(rec.overhead || 0) : 0
      });
    });
    Object.entries(recipesMap).forEach(([k, rec]) => {
      if (!map.has(k) && rec && rec.name) {
        const calc = calcRecipeCost(rec);
        map.set(k, {
          key: k,
          name: rec.name,
          category: 'สูตรกำหนดเอง',
          sellPrice: Number(rec.sellPrice || 0),
          cost: calc.totalCost,
          hasRecipe: true,
          gpPct: Number(rec.gpPct || 0),
          overhead: Number(rec.overhead || 0)
        });
      }
    });
    return Array.from(map.values());
  }

  function renderModalBody() {
    const body = document.getElementById('sapsong-cost-body');
    if (!body) return;
    if (activeTab === 'overview') renderOverviewTab(body);
    else if (activeTab === 'ingredients') renderIngredientsTab(body);
    else renderRecipeTab(body);
  }

  function renderOverviewTab(body) {
    const rows = getCombinedMenuRows();
    const priced = rows.filter(r => r.sellPrice > 0 && r.cost > 0);
    const avgCostPct = priced.length
      ? priced.reduce((s, r) => s + (r.cost / r.sellPrice) * 100, 0) / priced.length
      : 0;
    const highCostCnt = priced.filter(r => (r.cost / r.sellPrice) * 100 > 40).length;
    const bestMargin = priced.slice().sort((a, b) => (b.sellPrice - b.cost) - (a.sellPrice - a.cost))[0];

    body.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-bottom:16px;">
        <div class="cc-card"><div style="font-size:11px;color:#6B7280;">เมนูทั้งหมดในร้าน</div><div class="cc-tnum" style="font-size:24px;font-weight:800;margin-top:4px;">${rows.length} รายการ</div><div style="font-size:11px;color:#6B7280;">ผูกต้นทุนแล้ว ${priced.length} รายการ</div></div>
        <div class="cc-card"><div style="font-size:11px;color:#6B7280;">ต้นทุนเฉลี่ย (Avg Cost %)</div><div class="cc-tnum" style="font-size:24px;font-weight:800;margin-top:4px;color:${avgCostPct > 40 ? '#E11D48' : '#059669'};">${avgCostPct.toFixed(1)}%</div><div style="font-size:11px;color:#6B7280;">เกณฑ์ดี: ไม่เกิน 35%</div></div>
        <div class="cc-card"><div style="font-size:11px;color:#6B7280;">⚠️ เมนูต้นทุนสูง (&gt;40%)</div><div class="cc-tnum" style="font-size:24px;font-weight:800;margin-top:4px;color:${highCostCnt > 0 ? '#E11D48' : '#111111'};">${highCostCnt} เมนู</div><div style="font-size:11px;color:#6B7280;">ควรพิจารณาปรับราคา/สูตร</div></div>
        <div class="cc-card"><div style="font-size:11px;color:#6B7280;">🏆 กำไรต่อจานสูงสุด</div><div style="font-size:15px;font-weight:800;margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${bestMargin ? esc(bestMargin.name) : '-'}</div><div class="cc-tnum" style="font-size:12px;color:#059669;font-weight:700;">${bestMargin ? '+฿' + fmt(bestMargin.sellPrice - bestMargin.cost) + ' / จาน' : 'ยังไม่มีข้อมูล'}</div></div>
      </div>

      <div class="cc-card" style="padding:0;overflow:hidden;">
        <div style="padding:14px 16px;border-bottom:1px solid rgba(0,0,0,0.08);display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;">
          <div style="font-weight:800;font-size:14px;">ตารางวิเคราะห์ต้นทุน &amp; กำไรรายเมนู</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="cc-export-csv" class="cc-btn">📥 Export CSV</button>
            <button type="button" id="cc-new-recipe-btn" class="cc-btn cc-btn-ink">+ คำนวณสูตรเมนูใหม่</button>
          </div>
        </div>
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left;">
            <thead>
              <tr style="background:#F7F7F5;border-bottom:1px solid rgba(0,0,0,0.08);color:#6B7280;">
                <th style="padding:10px 14px;">เมนู / สินค้า</th>
                <th style="padding:10px 12px;text-align:right;">ราคาขาย</th>
                <th style="padding:10px 12px;text-align:right;">ต้นทุน/หน่วย</th>
                <th style="padding:10px 12px;text-align:right;">กำไร/หน่วย</th>
                <th style="padding:10px 12px;text-align:center;">% ต้นทุน</th>
                <th style="padding:10px 12px;text-align:right;">ราคาแนะนำ (30%)</th>
                <th style="padding:10px 14px;text-align:right;">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              ${rows.length ? rows.map(r => {
                const gpDeduction = r.sellPrice * (r.gpPct / 100);
                const profit = r.sellPrice - gpDeduction - r.cost;
                const pct = r.sellPrice > 0 && r.cost > 0 ? (r.cost / r.sellPrice) * 100 : 0;
                const recPrice30 = r.cost > 0 ? Math.ceil(r.cost / 0.30) : 0;
                const badge = !r.cost
                  ? '<span style="background:#F3F4F6;color:#6B7280;padding:3px 9px;border-radius:99px;font-weight:700;font-size:11px;">ยังไม่ระบุ</span>'
                  : pct <= 35
                    ? `<span class="cc-tnum" style="background:#ECFDF5;color:#059669;padding:3px 9px;border-radius:99px;font-weight:700;font-size:11px;">🟢 ${pct.toFixed(1)}%</span>`
                    : pct <= 45
                      ? `<span class="cc-tnum" style="background:#FFFBEB;color:#B45309;padding:3px 9px;border-radius:99px;font-weight:700;font-size:11px;">🟡 ${pct.toFixed(1)}%</span>`
                      : `<span class="cc-tnum" style="background:#FFF1F2;color:#E11D48;padding:3px 9px;border-radius:99px;font-weight:700;font-size:11px;">🔴 ${pct.toFixed(1)}%</span>`;
                return `
                  <tr style="border-bottom:1px solid rgba(0,0,0,0.06);">
                    <td style="padding:11px 14px;font-weight:700;">${esc(r.name)}${r.category ? `<div style="font-size:10px;color:#6B7280;font-weight:500;">${esc(r.category)}</div>` : ''}</td>
                    <td class="cc-tnum" style="padding:11px 12px;text-align:right;font-weight:700;">฿${fmt(r.sellPrice)}</td>
                    <td class="cc-tnum" style="padding:11px 12px;text-align:right;">${r.cost > 0 ? '฿' + fmt(r.cost) : '-'}</td>
                    <td class="cc-tnum" style="padding:11px 12px;text-align:right;font-weight:700;color:${profit >= 0 ? '#059669' : '#E11D48'};">${r.cost > 0 ? '฿' + fmt(profit) : '-'}</td>
                    <td style="padding:11px 12px;text-align:center;">${badge}</td>
                    <td class="cc-tnum" style="padding:11px 12px;text-align:right;color:#B45309;font-weight:700;">${recPrice30 > 0 ? '฿' + fmt0(recPrice30) : '-'}</td>
                    <td style="padding:11px 14px;text-align:right;">
                      <button type="button" data-open-rec="${esc(r.key)}" class="cc-btn" style="padding:5px 12px;font-size:11px;">🧪 ผูกสูตร</button>
                    </td>
                  </tr>
                `;
              }).join('') : `<tr><td colspan="7" style="padding:36px;text-align:center;color:#6B7280;">ยังไม่มีรายการเมนูในร้าน — กด "+ คำนวณสูตรเมนูใหม่" เพื่อทดลองคำนวณต้นทุนได้เลยครับ</td></tr>`}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('cc-new-recipe-btn').onclick = () => openRecipeEditor('');
    document.getElementById('cc-export-csv').onclick = () => exportCostCSV(rows);
    body.querySelectorAll('[data-open-rec]').forEach(b => {
      b.onclick = () => openRecipeEditor(b.getAttribute('data-open-rec'));
    });
  }

  function renderIngredientsTab(body) {
    const ings = Object.entries(ingredientsMap).map(([id, v]) => Object.assign({ id }, v)).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'th'));
    body.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px;align-items:start;">
        <div class="cc-card" style="display:flex;flex-direction:column;gap:10px;">
          <div style="font-weight:800;font-size:14px;">➕ เพิ่ม / อัปเดตวัตถุดิบ</div>
          <div style="font-size:11px;color:#6B7280;">ใส่ราคาซื้อต่อแพ็ก/ขวด และปริมาณบรรจุ ระบบจะหารต้นทุนต่อ 1 หน่วยให้อัตโนมัติ (แก้ราคาที่นี่ ต้นทุนทุกเมนูอัปเดตตามทันที!)</div>
          <input id="cc-ing-name" class="cc-inp" placeholder="ชื่อวัตถุดิบ เช่น นมข้นหวาน / ผงชาไทย / แก้ว+ฝา+หลอด">
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
            <input id="cc-ing-price" type="number" step="0.01" class="cc-inp" placeholder="ราคาซื้อ (฿)">
            <input id="cc-ing-size" type="number" step="0.01" class="cc-inp" placeholder="ปริมาณบรรจุ">
            <select id="cc-ing-unit" class="cc-inp">
              <option value="กรัม">กรัม</option>
              <option value="มล.">มล.</option>
              <option value="ชิ้น">ชิ้น / ชุด</option>
              <option value="ฟอง">ฟอง</option>
              <option value="ช้อน">ช้อน</option>
            </select>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" id="cc-save-ing" class="cc-btn cc-btn-ink" style="flex:1;">💾 บันทึกวัตถุดิบ</button>
            ${ings.length === 0 ? `<button type="button" id="cc-seed-ings" class="cc-btn">✨ เติมตัวอย่าง</button>` : ''}
          </div>
        </div>

        <div class="cc-card" style="padding:0;overflow:hidden;">
          <div style="padding:14px 16px;border-bottom:1px solid rgba(0,0,0,0.08);font-weight:800;font-size:14px;">🧂 คลังวัตถุดิบทั้งหมด (${ings.length} รายการ)</div>
          <div style="max-height:420px;overflow-y:auto;">
            ${ings.length ? ings.map(ing => `
              <div style="padding:11px 16px;border-bottom:1px solid rgba(0,0,0,0.06);display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;">
                <div>
                  <div style="font-weight:700;">${esc(ing.name)}</div>
                  <div class="cc-tnum" style="font-size:11px;color:#6B7280;">ซื้อ ฿${fmt(ing.packPrice)} / ${Number(ing.packSize || 0).toLocaleString()} ${esc(ing.unit)} → <strong style="color:#B45309;">฿${calcIngUnitCost(ing).toFixed(4)} / ${esc(ing.unit)}</strong></div>
                </div>
                <button type="button" data-del-ing="${esc(ing.id)}" class="cc-btn" style="padding:4px 10px;font-size:11px;color:#E11D48;border-color:#FECDD3;">ลบ</button>
              </div>
            `).join('') : '<div style="padding:32px;text-align:center;font-size:12px;color:#6B7280;">ยังไม่มีวัตถุดิบ — เพิ่มด้านซ้าย หรือกด "✨ เติมตัวอย่าง" ได้เลยครับ</div>'}
          </div>
        </div>
      </div>
    `;

    document.getElementById('cc-save-ing').onclick = async () => {
      const name = document.getElementById('cc-ing-name').value.trim();
      const packPrice = Number(document.getElementById('cc-ing-price').value || 0);
      const packSize = Number(document.getElementById('cc-ing-size').value || 0);
      const unit = document.getElementById('cc-ing-unit').value;
      if (!name || packPrice <= 0 || packSize <= 0) return alert('กรุณากรอกชื่อวัตถุดิบ ราคาซื้อ และปริมาณบรรจุให้ครบครับ');
      const ref = getDbRef();
      if (!ref) return alert('ยังไม่เชื่อมต่อฐานข้อมูลครับ');
      const id = slugKey(name);
      await ref.child(`_costing/ingredients/${id}`).set({ name, packPrice, packSize, unit, updatedAt: Date.now() });
      document.getElementById('cc-ing-name').value = '';
      document.getElementById('cc-ing-price').value = '';
      document.getElementById('cc-ing-size').value = '';
    };

    const seedBtn = document.getElementById('cc-seed-ings');
    if (seedBtn) {
      seedBtn.onclick = async () => {
        const ref = getDbRef();
        if (!ref) return;
        const sample = {
          cha_thai: { name: 'ผงชาไทย', packPrice: 120, packSize: 400, unit: 'กรัม', updatedAt: Date.now() },
          condensed_milk: { name: 'นมข้นหวาน', packPrice: 28, packSize: 380, unit: 'มล.', updatedAt: Date.now() },
          fresh_milk: { name: 'นมสดจืด', packPrice: 95, packSize: 2000, unit: 'มล.', updatedAt: Date.now() },
          cup_set: { name: 'แก้ว+ฝา+หลอด+ถุง', packPrice: 175, packSize: 50, unit: 'ชิ้น', updatedAt: Date.now() },
          pork_minced: { name: 'หมูสับ', packPrice: 165, packSize: 1000, unit: 'กรัม', updatedAt: Date.now() },
          rice_cooked: { name: 'ข้าวสวยหอมมะลิ', packPrice: 45, packSize: 1000, unit: 'กรัม', updatedAt: Date.now() },
          egg_fresh: { name: 'ไข่ไก่สด', packPrice: 120, packSize: 30, unit: 'ฟอง', updatedAt: Date.now() }
        };
        await ref.child('_costing/ingredients').update(sample);
      };
    }

    body.querySelectorAll('[data-del-ing]').forEach(b => {
      b.onclick = async () => {
        if (!confirm('ลบวัตถุดิบนี้?')) return;
        const ref = getDbRef();
        if (ref) await ref.child(`_costing/ingredients/${b.getAttribute('data-del-ing')}`).remove();
      };
    });
  }

  function openRecipeEditor(menuKey) {
    activeRecipeKey = menuKey || '';
    const existing = menuKey ? recipesMap[menuKey] : null;
    const menuMatch = shopMenus.find(m => m.key === menuKey);
    draftRecipe = {
      name: (existing && existing.name) || (menuMatch && menuMatch.name) || '',
      sellPrice: Number((existing && existing.sellPrice) || (menuMatch && menuMatch.sellPrice) || 0),
      overhead: Number((existing && existing.overhead) || 0),
      gpPct: Number((existing && existing.gpPct) || 0),
      directCost: Number((existing && existing.directCost) || (menuMatch && menuMatch.existingCost) || 0),
      items: existing && Array.isArray(existing.items) ? JSON.parse(JSON.stringify(existing.items)) : []
    };
    activeTab = 'recipe';
    const modal = document.getElementById('sapsong-cost-modal');
    if (modal) modal.querySelectorAll('[data-cctab]').forEach(x => x.classList.toggle('active', x.getAttribute('data-cctab') === 'recipe'));
    renderModalBody();
  }

  function renderRecipeTab(body) {
    const ings = Object.entries(ingredientsMap).map(([id, v]) => Object.assign({ id }, v)).sort((a, b) => (a.name || '').localeCompare(b.name || '', 'th'));
    const calc = calcRecipeCost(draftRecipe);
    const sell = Number(draftRecipe.sellPrice || 0);
    const gpAmt = sell * (Number(draftRecipe.gpPct || 0) / 100);
    const netProfit = sell - gpAmt - calc.totalCost;
    const costPct = sell > 0 ? (calc.totalCost / sell) * 100 : 0;
    const rec35 = calc.totalCost > 0 ? Math.ceil(calc.totalCost / 0.35) : 0;
    const rec30 = calc.totalCost > 0 ? Math.ceil(calc.totalCost / 0.30) : 0;
    const rec25 = calc.totalCost > 0 ? Math.ceil(calc.totalCost / 0.25) : 0;

    body.innerHTML = `
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(310px,1fr));gap:16px;align-items:start;">
        <div class="cc-card" style="display:flex;flex-direction:column;gap:12px;">
          <div style="font-weight:800;font-size:14px;">🧪 ตั้งค่าสูตร &amp; ต้นทุนเมนู</div>
          ${shopMenus.length ? `
            <select id="cc-pick-menu" class="cc-inp">
              <option value="">— เลือกจากเมนูที่มีในร้าน (หรือพิมพ์ชื่อใหม่ด้านล่าง) —</option>
              ${shopMenus.map(m => `<option value="${esc(m.key)}" ${m.key === activeRecipeKey ? 'selected' : ''}>${esc(m.name)} (฿${fmt0(m.sellPrice)})</option>`).join('')}
            </select>
          ` : ''}
          <input id="cc-rec-name" class="cc-inp" value="${esc(draftRecipe.name)}" placeholder="ชื่อเมนู เช่น ชาไทยเย็น / ข้าวกะเพราหมูสับ">
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
            <div><label style="font-size:11px;color:#6B7280;display:block;margin-bottom:3px;">ราคาขาย (฿)</label><input id="cc-rec-sell" type="number" step="0.5" class="cc-inp" value="${draftRecipe.sellPrice || ''}"></div>
            <div><label style="font-size:11px;color:#6B7280;display:block;margin-bottom:3px;">ค่าแฝง/แก๊ส/กล่อง (฿)</label><input id="cc-rec-oh" type="number" step="0.5" class="cc-inp" value="${draftRecipe.overhead || ''}"></div>
            <div><label style="font-size:11px;color:#6B7280;display:block;margin-bottom:3px;">หัก GP / ส่วนลด (%)</label><input id="cc-rec-gp" type="number" step="1" class="cc-inp" value="${draftRecipe.gpPct || ''}"></div>
          </div>

          <div style="border-top:1px solid rgba(0,0,0,0.08);padding-top:10px;display:flex;flex-direction:column;gap:8px;">
            <div style="font-weight:700;font-size:12px;">วิธีที่ 1: ใส่ต้นทุนต่อจานแบบด่วน (กรณีไม่ผูกสูตร)</div>
            <input id="cc-rec-direct" type="number" step="0.5" class="cc-inp" value="${draftRecipe.directCost || ''}" placeholder="ต้นทุนเหมาต่อจาน (฿) — หากผูกวัตถุดิบด้านล่างจะใช้ยอดจากสูตรแทน">
          </div>

          <div style="border-top:1px solid rgba(0,0,0,0.08);padding-top:10px;display:flex;flex-direction:column;gap:8px;">
            <div style="font-weight:700;font-size:12px;">วิธีที่ 2: ผูกสูตรวัตถุดิบ (แนะนำ — แม่นยำที่สุด)</div>
            ${ings.length ? `
              <div style="display:grid;grid-template-columns:1.6fr 0.9fr auto;gap:6px;">
                <select id="cc-add-ing-sel" class="cc-inp">${ings.map(i => `<option value="${esc(i.id)}">${esc(i.name)} (${esc(i.unit)})</option>`).join('')}</select>
                <input id="cc-add-ing-qty" type="number" step="0.1" class="cc-inp" placeholder="ปริมาณใช้">
                <button type="button" id="cc-add-ing-btn" class="cc-btn cc-btn-ink">+ ใส่สูตร</button>
              </div>
            ` : `<div style="font-size:11px;color:#B45309;background:#FFFBEB;padding:8px 12px;border-radius:12px;">ยังไม่มีวัตถุดิบในคลัง — ไปที่แท็บ "🧂 คลังวัตถุดิบ" เพื่อเพิ่มวัตถุดิบก่อนครับ</div>`}

            <div style="display:flex;flex-direction:column;gap:6px;">
              ${draftRecipe.items.map((it, idx) => {
                const ing = ingredientsMap[it.ingId];
                const uCost = ing ? calcIngUnitCost(ing) : Number(it.fallbackUnitCost || 0);
                const lineCost = uCost * Number(it.qty || 0);
                return `
                  <div style="display:flex;justify-content:space-between;align-items:center;background:#F7F7F5;padding:8px 12px;border-radius:12px;font-size:12px;">
                    <span><strong>${esc((ing && ing.name) || it.name)}</strong> × ${it.qty} ${esc((ing && ing.unit) || it.unit || '')}</span>
                    <div style="display:flex;align-items:center;gap:8px;">
                      <span class="cc-tnum" style="font-weight:700;color:#B45309;">฿${fmt(lineCost)}</span>
                      <button type="button" data-rm-ing="${idx}" style="border:none;background:transparent;color:#E11D48;font-weight:800;cursor:pointer;">✕</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>

          <button type="button" id="cc-save-recipe" class="cc-btn cc-btn-ink" style="padding:12px;">💾 บันทึกสูตรต้นทุนเมนูนี้</button>
        </div>

        <div class="cc-card" style="display:flex;flex-direction:column;gap:14px;">
          <div style="font-weight:800;font-size:14px;">📈 สรุปต้นทุน &amp; แนะนำราคาขายสด</div>
          <div style="background:#F7F7F5;border-radius:18px;padding:14px;display:flex;flex-direction:column;gap:8px;font-size:13px;">
            <div style="display:flex;justify-content:space-between;"><span style="color:#6B7280;">ต้นทุนวัตถุดิบ</span><span class="cc-tnum" style="font-weight:700;">฿${fmt(calc.ingCost)}</span></div>
            <div style="display:flex;justify-content:space-between;"><span style="color:#6B7280;">ค่าแฝง / บรรจุภัณฑ์</span><span class="cc-tnum" style="font-weight:700;">฿${fmt(calc.overhead)}</span></div>
            <div style="display:flex;justify-content:space-between;border-top:1px solid rgba(0,0,0,0.08);padding-top:8px;font-weight:800;"><span>รวมต้นทุนต่อหน่วย</span><span class="cc-tnum" style="color:#B45309;">฿${fmt(calc.totalCost)}</span></div>
            ${gpAmt > 0 ? `<div style="display:flex;justify-content:space-between;color:#E11D48;"><span>หัก GP / ส่วนลด (${draftRecipe.gpPct}%)</span><span class="cc-tnum">-฿${fmt(gpAmt)}</span></div>` : ''}
            <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:800;border-top:1px solid rgba(0,0,0,0.08);padding-top:8px;">
              <span>กำไรสุทธิต่อหน่วย</span>
              <span class="cc-tnum" style="color:${netProfit >= 0 ? '#059669' : '#E11D48'};">฿${fmt(netProfit)} (${sell > 0 ? ((netProfit / sell) * 100).toFixed(1) : '0.0'}%)</span>
            </div>
            <div style="font-size:11px;color:#6B7280;">สัดส่วนต้นทุน (Cost %): <strong class="cc-tnum" style="color:${costPct > 40 ? '#E11D48' : '#059669'};">${costPct.toFixed(1)}%</strong></div>
          </div>

          <div style="space-y:8px;">
            <div style="font-weight:700;font-size:12px;margin-bottom:8px;">💡 ราคาขายแนะนำจากต้นทุนจริง</div>
            <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;text-align:center;">
              <div style="background:#F7F7F5;border:1px solid rgba(0,0,0,0.08);border-radius:16px;padding:10px;"><div style="font-size:10px;color:#6B7280;">ขายไว (Cost 35%)</div><div class="cc-tnum" style="font-size:18px;font-weight:800;margin-top:2px;">฿${fmt0(rec35)}</div></div>
              <div style="background:#111111;color:#FFFFFF;border-radius:16px;padding:10px;"><div style="font-size:10px;opacity:.75;">มาตรฐาน (Cost 30%)</div><div class="cc-tnum" style="font-size:18px;font-weight:800;margin-top:2px;">฿${fmt0(rec30)}</div></div>
              <div style="background:#FFFBEB;border:1px solid #FDE68A;border-radius:16px;padding:10px;"><div style="font-size:10px;color:#B45309;">พรีเมี่ยม (Cost 25%)</div><div class="cc-tnum" style="font-size:18px;font-weight:800;color:#B45309;margin-top:2px;">฿${fmt0(rec25)}</div></div>
            </div>
          </div>
        </div>
      </div>
    `;

    const pickSel = document.getElementById('cc-pick-menu');
    if (pickSel) pickSel.onchange = () => openRecipeEditor(pickSel.value);

    const syncInputs = () => {
      draftRecipe.name = document.getElementById('cc-rec-name').value;
      draftRecipe.sellPrice = Number(document.getElementById('cc-rec-sell').value || 0);
      draftRecipe.overhead = Number(document.getElementById('cc-rec-oh').value || 0);
      draftRecipe.gpPct = Number(document.getElementById('cc-rec-gp').value || 0);
      draftRecipe.directCost = Number(document.getElementById('cc-rec-direct').value || 0);
    };
    ['cc-rec-sell', 'cc-rec-oh', 'cc-rec-gp', 'cc-rec-direct'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.onchange = () => { syncInputs(); renderModalBody(); };
    });

    const addBtn = document.getElementById('cc-add-ing-btn');
    if (addBtn) {
      addBtn.onclick = () => {
        syncInputs();
        const ingId = document.getElementById('cc-add-ing-sel').value;
        const qty = Number(document.getElementById('cc-add-ing-qty').value || 0);
        if (!ingId || qty <= 0) return alert('กรุณาใส่ปริมาณที่ใช้ครับ');
        const ing = ingredientsMap[ingId];
        draftRecipe.items.push({ ingId, name: ing.name, unit: ing.unit, qty, fallbackUnitCost: calcIngUnitCost(ing) });
        renderModalBody();
      };
    }

    body.querySelectorAll('[data-rm-ing]').forEach(b => {
      b.onclick = () => {
        syncInputs();
        draftRecipe.items.splice(Number(b.getAttribute('data-rm-ing')), 1);
        renderModalBody();
      };
    });

    document.getElementById('cc-save-recipe').onclick = async () => {
      syncInputs();
      if (!draftRecipe.name.trim()) return alert('กรุณาระบุชื่อเมนูครับ');
      const ref = getDbRef();
      if (!ref) return alert('ยังไม่เชื่อมต่อฐานข้อมูลครับ');
      const key = activeRecipeKey || slugKey(draftRecipe.name);
      await ref.child(`_costing/recipes/${key}`).set({
        name: draftRecipe.name.trim(),
        sellPrice: draftRecipe.sellPrice,
        overhead: draftRecipe.overhead,
        gpPct: draftRecipe.gpPct,
        directCost: draftRecipe.directCost,
        items: draftRecipe.items,
        updatedAt: Date.now()
      });
      activeRecipeKey = key;
      alert('✅ บันทึกต้นทุนเมนูเรียบร้อยแล้วครับ!');
    };
  }

  function exportCostCSV(rows) {
    const header = ['เมนู', 'หมวดหมู่', 'ราคาขาย', 'ต้นทุนต่อหน่วย', 'กำไรต่อหน่วย', 'เปอร์เซ็นต์ต้นทุน', 'ราคาแนะนำ_Cost30'];
    const lines = [header.join(',')].concat(rows.map(r => {
      const profit = r.sellPrice - (r.sellPrice * r.gpPct / 100) - r.cost;
      const pct = r.sellPrice > 0 && r.cost > 0 ? ((r.cost / r.sellPrice) * 100).toFixed(1) : '0';
      const rec30 = r.cost > 0 ? Math.ceil(r.cost / 0.30) : 0;
      return [`"${String(r.name).replace(/"/g, '""')}"`, `"${String(r.category || '').replace(/"/g, '""')}"`, r.sellPrice, r.cost.toFixed(2), profit.toFixed(2), pct, rec30].join(',');
    }));
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `menu-cost-${SHOP_ID}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  function mountTriggerButton() {
    if (document.getElementById('btn-sapsong-cost-calc')) return true;
    const host = document.getElementById('ss-nav-tools') || document.getElementById('ss-nav-main');
    if (!host) return false;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'btn-sapsong-cost-calc';
    btn.className = 'ss-nav-btn';
    btn.style.cssText = 'background:#111111!important;color:#FFFFFF!important;border-color:#111111!important;';
    btn.textContent = '🧮 คำนวณต้นทุน';
    btn.onclick = openModal;
    host.appendChild(btn);
    if (host.parentNode) host.parentNode.style.display = '';
    return true;
  }

  const mountIv = setInterval(() => {
    if (mountTriggerButton()) clearInterval(mountIv);
  }, 800);
  if (document.readyState !== 'loading') mountTriggerButton();
  else document.addEventListener('DOMContentLoaded', mountTriggerButton);

  window.SapsongCostCalc = { open: openModal };
})();
