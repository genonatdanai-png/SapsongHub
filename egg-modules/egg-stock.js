/* ============================================================================
 * SAPSONG HUB — Egg Inventory, FIFO Lots, Procurement, BOM & Claims (v1.0)
 * File: egg-modules/egg-stock.js
 * Depends on: egg-modules/egg-core.js
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.EggStock) return;

  const C = global.EggCore;
  if (!C) {
    console.error('[EggStock] EggCore must be loaded before egg-stock.js');
    return;
  }

  let mountId = '';
  let activeSubTab = 'grades'; // 'grades' | 'lots' | 'procure' | 'packaging' | 'claims'
  let isStockBusy = false;

  // ================= Data Access Helpers =================
  const GRADE_COLOR_PRESETS = ['#dc2626', '#ea580c', '#d97706', '#059669', '#0284c7', '#6366f1', '#9333ea', '#0f766e', '#64748b'];
  let editingGradeId = '';

  function hasRealGrades() {
    return Object.keys(C.state.grades || {}).some(k => C.state.grades[k] && C.state.grades[k].name);
  }

  function sanitizeHexColor(col, fallback) {
    const s = String(col || '').trim();
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s : (fallback || '#0f766e');
  }

  function cloneDefaultGradesMap() {
    const out = {};
    Object.entries(C.DEFAULT_GRADES || {}).forEach(([k, g]) => {
      out[k] = Object.assign({}, g, { id: k });
    });
    return out;
  }

  function getGradeById(gradeId) {
    if (!gradeId) return null;
    if (C.state.grades && C.state.grades[gradeId]) {
      return Object.assign({ id: gradeId }, C.state.grades[gradeId]);
    }
    if (!hasRealGrades() && C.DEFAULT_GRADES && C.DEFAULT_GRADES[gradeId]) {
      return Object.assign({ id: gradeId }, C.DEFAULT_GRADES[gradeId]);
    }
    return null;
  }

  function getSortedGrades() {
    const raw = C.state.grades || {};
    const list = Object.entries(raw)
      .map(([k, v]) => Object.assign({ id: k }, v))
      .filter(g => g && g.name);
    if (list.length === 0) {
      return Object.values(C.DEFAULT_GRADES).sort((a, b) => C.num(a.order) - C.num(b.order));
    }
    return list.sort((a, b) => C.num(a.order, 99) - C.num(b.order, 99));
  }

  function getActiveLots() {
    return Object.entries(C.state.lots || {})
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(l => l && C.num(l.remainingEggs) > 0)
      .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || C.num(a.createdAt) - C.num(b.createdAt));
  }

  function getPackagingList() {
    return Object.entries(C.state.packaging || {})
      .map(([k, v]) => Object.assign({ id: k }, v))
      .filter(p => p && p.name);
  }

  function getPurchasesList() {
    return Object.entries(C.state.purchases || {})
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(Boolean)
      .sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
  }

  function getClaimsList() {
    return Object.entries(C.state.claims || {})
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(Boolean)
      .sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
  }

  function getCustomersList() {
    return Object.entries(C.state.customers || {})
      .map(([k, v]) => Object.assign({ phone: k }, v))
      .filter(c => c && c.name)
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'th'));
  }

  function setSubTab(tab) {
    activeSubTab = tab;
    renderStock();
  }

  // ================= 1. Grades & Quick Daily Price Update =================
  async function saveAllDailyPrices() {
    if (!C.canAccess('price_edit') && C.state.currentRole !== 'owner') {
      return C.toast('🔒 เฉพาะเจ้าของร้านเท่านั้นที่ปรับราคาได้', 'warn');
    }
    if (isStockBusy) return;
    isStockBusy = true;

    try {
      const updates = {};
      const changedLogs = [];
      const wasEmpty = !hasRealGrades();
      const baseMap = wasEmpty ? cloneDefaultGradesMap() : null;
      const rows = document.querySelectorAll('[data-price-row]');
      rows.forEach(row => {
        const gid = row.getAttribute('data-price-row');
        if (!gid) return;
        const safeGid = C.safeKey(gid);
        const cur = getGradeById(gid) || {};
        const retailTray = Math.max(0, C.round2(C.num(row.querySelector('[data-f="retailTray"]')?.value, cur.retailTray)));
        const wholesaleTray = Math.max(0, C.round2(C.num(row.querySelector('[data-f="wholesaleTray"]')?.value, cur.wholesaleTray)));
        const wholesaleMinTrays = Math.max(1, Math.round(C.num(row.querySelector('[data-f="wholesaleMinTrays"]')?.value, cur.wholesaleMinTrays || 5)));
        const retailEgg = Math.max(0, C.round2(C.num(row.querySelector('[data-f="retailEgg"]')?.value, cur.retailEgg)));
        const packPrice = Math.max(0, C.round2(C.num(row.querySelector('[data-f="packPrice"]')?.value, cur.packPrice)));
        const active = Boolean(row.querySelector('[data-f="active"]')?.checked);

        if (retailTray !== C.num(cur.retailTray) || wholesaleTray !== C.num(cur.wholesaleTray)) {
          changedLogs.push(`${cur.name || gid}: ปลีก ${cur.retailTray}->${retailTray}, ส่ง ${cur.wholesaleTray}->${wholesaleTray}`);
        }
        if (wasEmpty && baseMap[safeGid]) {
          Object.assign(baseMap[safeGid], { retailTray, wholesaleTray, wholesaleMinTrays, retailEgg, packPrice, active });
        } else {
          updates[`grades/${safeGid}/retailTray`] = retailTray;
          updates[`grades/${safeGid}/wholesaleTray`] = wholesaleTray;
          updates[`grades/${safeGid}/wholesaleMinTrays`] = wholesaleMinTrays;
          updates[`grades/${safeGid}/retailEgg`] = retailEgg;
          updates[`grades/${safeGid}/packPrice`] = packPrice;
          updates[`grades/${safeGid}/active`] = active;
        }
      });

      const benchEl = document.getElementById('stk-market-bench');
      if (wasEmpty) {
        await C.safeSet('grades', baseMap);
        C.state.grades = baseMap;
      }
      if (benchEl) {
        updates['config/marketBenchmarkEgg'] = Math.max(0, C.round2(C.num(benchEl.value, 3.4)));
      }

      if (Object.keys(updates).length > 0) {
        await C.eggRef.update(updates);
      }
      if (changedLogs.length > 0) {
        await C.safePush('priceHistory', {
          date: C.formatLocalYMD(),
          benchmarkEgg: benchEl ? C.round2(C.num(benchEl.value, 0)) : 0,
          changes: changedLogs,
          ts: Date.now()
        });
        await C.logAudit('DAILY_PRICE_UPDATE', changedLogs.join(' | '));
      }
      C.toast('✅ บันทึกราคาไข่ประจำวันเรียบร้อยแล้ว!', 'success');
    } catch (err) {
      C.toast('❌ บันทึกราคาไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isStockBusy = false;
    }
  }

  async function addNewGradeProduct() {
    if (!C.canAccess('price_edit') && C.state.currentRole !== 'owner') {
      return C.toast('🔒 เฉพาะเจ้าของร้านเท่านั้นที่เพิ่มรายการสินค้าได้', 'warn');
    }
    const name = (document.getElementById('stk-new-name')?.value || '').trim().slice(0, 80);
    const retailTray = Math.max(0, C.round2(C.num(document.getElementById('stk-new-retail')?.value, 0)));
    const wholesaleTray = Math.max(0, C.round2(C.num(document.getElementById('stk-new-ws')?.value, retailTray)));
    const vatCategory = document.getElementById('stk-new-vat')?.value === 'vatable' ? 'vatable' : 'exempt';
    const color = sanitizeHexColor(document.getElementById('stk-new-color')?.value, '#0f766e');
    if (!name || retailTray <= 0) {
      return C.toast('กรุณากรอกชื่อสินค้าและราคาขายต่อแผง/หน่วยครับ', 'warn');
    }

    const ept = Math.max(1, C.num(C.state.config.eggsPerTray, 30));
    const id = 'prod_' + Date.now().toString(36);
    const maxOrder = getSortedGrades().reduce((m, g) => Math.max(m, C.num(g.order, 0)), 0);
    const newItem = {
      id,
      order: maxOrder + 1,
      name,
      color,
      retailTray,
      wholesaleTray: wholesaleTray || retailTray,
      wholesaleMinTrays: 5,
      retailEgg: C.round2(retailTray / ept),
      packPrice: C.round2((retailTray / ept) * C.num(C.state.config.packSize, 10)),
      stockEggs: 0,
      vatCategory,
      active: true
    };
    if (!hasRealGrades()) {
      const seeded = cloneDefaultGradesMap();
      seeded[id] = newItem;
      await C.safeSet('grades', seeded);
      C.state.grades = seeded;
    } else {
      await C.safeSet(`grades/${id}`, newItem);
      C.state.grades[id] = newItem;
    }
    await C.logAudit('ADD_GRADE', `เพิ่มสินค้า ${name} (${vatCategory}) ราคา ${retailTray} บ.`);
    C.toast(`✅ เพิ่มรายการ "${name}" เรียบร้อย`, 'success');
    renderStock();
  }

  function ensureEditGradeModal() {
    let modal = document.getElementById('egg-grade-edit-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'egg-grade-edit-modal';
    modal.className = 'hidden fixed inset-0 bg-slate-950/70 backdrop-blur-sm z-[120000] flex items-center justify-center p-4';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.innerHTML = `
      <div class="bg-white rounded-3xl max-w-md w-full p-5 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto" onclick="event.stopPropagation()">
        <div class="flex items-start justify-between gap-2 border-b pb-3">
          <div>
            <h3 class="font-extrabold text-base text-slate-900">✏️ แก้ไขขนาด / เบอร์ไข่</h3>
            <p id="egm-subtitle" class="text-[11px] text-slate-500">รหัส: -</p>
          </div>
          <button type="button" onclick="EggStock.closeEditGradeModal()" class="text-2xl leading-none font-bold text-slate-400 hover:text-slate-700 px-1.5" aria-label="ปิด">&times;</button>
        </div>

        <div class="space-y-3 text-xs">
          <div class="grid grid-cols-3 gap-2.5">
            <div class="col-span-2">
              <label class="block font-bold text-slate-700 mb-1">ชื่อ / ขนาดเบอร์ไข่ *</label>
              <input id="egm-name" type="text" maxlength="80" placeholder="เช่น เบอร์ 0 (จัมโบ้)" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold text-slate-900">
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-1">ลำดับแสดง</label>
              <input id="egm-order" type="number" min="1" step="1" class="w-full px-3 py-2 border rounded-xl bg-slate-50 text-center font-bold">
            </div>
          </div>

          <div class="grid grid-cols-3 gap-2.5 items-end">
            <div class="col-span-2">
              <label class="block font-bold text-slate-700 mb-1">กลุ่มภาษี (VAT)</label>
              <select id="egm-vat" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="exempt">🥚 ไข่สดไม่แปรรูป (ยกเว้น VAT)</option>
                <option value="vatable">🧂 สินค้าแปรรูป (VAT 7%)</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-1">สีป้าย</label>
              <input id="egm-color" type="color" class="w-full h-9 p-1 border rounded-xl bg-white cursor-pointer">
            </div>
          </div>

          <div class="flex flex-wrap gap-1.5 items-center">
            <span class="text-[11px] font-bold text-slate-500 mr-0.5">สีด่วน:</span>
            ${GRADE_COLOR_PRESETS.map(hex => `<button type="button" data-egm-swatch="${hex}" onclick="document.getElementById('egm-color').value='${hex}'" class="w-5 h-5 rounded-full border border-black/15 cursor-pointer hover:scale-110 transition" style="background:${hex}" aria-label="${hex}"></button>`).join('')}
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 border-t">
            <div>
              <label class="block font-bold text-amber-800 mb-1">ปลีก/แผง (บ.)</label>
              <input id="egm-retail" type="number" min="0" step="0.5" class="w-full px-2.5 py-2 border rounded-xl bg-white font-bold text-amber-700">
            </div>
            <div>
              <label class="block font-bold text-emerald-800 mb-1">ส่ง/แผง (บ.)</label>
              <input id="egm-ws" type="number" min="0" step="0.5" class="w-full px-2.5 py-2 border rounded-xl bg-white font-bold text-emerald-700">
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-1">ขั้นต่ำส่ง (แผง)</label>
              <input id="egm-ws-min" type="number" min="1" step="1" class="w-full px-2.5 py-2 border rounded-xl bg-white text-center font-bold">
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-1">ราคาแพ็ก (บ.)</label>
              <input id="egm-pack" type="number" min="0" step="0.5" class="w-full px-2.5 py-2 border rounded-xl bg-white font-bold">
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-1">ราคาฟองละ (บ.)</label>
              <input id="egm-egg" type="number" min="0" step="0.1" class="w-full px-2.5 py-2 border rounded-xl bg-white font-bold">
            </div>
            <div class="flex items-end pb-1.5">
              <label class="flex items-center gap-1.5 font-bold text-slate-800 cursor-pointer">
                <input id="egm-active" type="checkbox" class="w-4 h-4 accent-amber-600"> เปิดขาย
              </label>
            </div>
          </div>

          <p class="text-[11px] text-slate-500 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
            💡 ยอดสต็อกคงเหลือ ประวัติบิลเก่า และสถิติเดิมจะไม่หายเมื่อเปลี่ยนชื่อหรือขนาดเบอร์ไข่ครับ
          </p>
        </div>

        <div class="flex items-center justify-between gap-2 pt-2 border-t">
          <button type="button" id="egm-delete-btn" onclick="EggStock.deleteEditingGrade()" class="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs">🗑️ ลบเบอร์นี้</button>
          <div class="flex gap-2">
            <button type="button" onclick="EggStock.closeEditGradeModal()" class="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs">ยกเลิก</button>
            <button type="button" onclick="EggStock.submitEditGrade()" class="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs shadow">💾 บันทึก</button>
          </div>
        </div>
      </div>
    `;
    modal.addEventListener('click', () => closeEditGradeModal());
    document.body.appendChild(modal);
    return modal;
  }

  function openEditGradeModal(gradeId) {
    if (!C.canAccess('price_edit') && C.state.currentRole !== 'owner') {
      return C.toast('🔒 เฉพาะเจ้าของร้านเท่านั้นที่แก้ไขเบอร์ไข่ได้', 'warn');
    }
    const g = getGradeById(gradeId);
    if (!g) return C.toast('ไม่พบข้อมูลเบอร์ไข่นี้', 'error');
    editingGradeId = gradeId;

    const modal = ensureEditGradeModal();
    const disp = C.eggsToDisplay(g.stockEggs);
    document.getElementById('egm-subtitle').textContent = `รหัส: ${gradeId} • สต็อกคงเหลือ: ${disp.text} (${C.fmtInt(g.stockEggs)} ฟอง)`;
    document.getElementById('egm-name').value = g.name || '';
    document.getElementById('egm-order').value = Math.max(1, Math.round(C.num(g.order, 1)));
    document.getElementById('egm-vat').value = g.vatCategory === 'vatable' ? 'vatable' : 'exempt';
    document.getElementById('egm-color').value = sanitizeHexColor(g.color, '#0f766e');
    document.getElementById('egm-retail').value = C.num(g.retailTray, 0);
    document.getElementById('egm-ws').value = C.num(g.wholesaleTray, 0);
    document.getElementById('egm-ws-min').value = Math.max(1, Math.round(C.num(g.wholesaleMinTrays, 5)));
    document.getElementById('egm-pack').value = C.num(g.packPrice, 0);
    document.getElementById('egm-egg').value = C.num(g.retailEgg, 0);
    document.getElementById('egm-active').checked = g.active !== false;
    modal.classList.remove('hidden');
  }

  function closeEditGradeModal() {
    editingGradeId = '';
    const modal = document.getElementById('egg-grade-edit-modal');
    if (modal) modal.classList.add('hidden');
  }

  function deleteEditingGrade() {
    if (!editingGradeId) return;
    deleteGradeProduct(editingGradeId);
  }

  async function submitEditGrade() {
    if (!C.canAccess('price_edit') && C.state.currentRole !== 'owner') {
      return C.toast('🔒 เฉพาะเจ้าของร้านเท่านั้นที่แก้ไขเบอร์ไข่ได้', 'warn');
    }
    if (!editingGradeId || isStockBusy) return;
    const oldG = getGradeById(editingGradeId);
    if (!oldG) return C.toast('ไม่พบข้อมูลเบอร์ไข่นี้', 'error');

    const name = (document.getElementById('egm-name')?.value || '').trim().slice(0, 80);
    if (!name) return C.toast('กรุณากรอกชื่อ / ขนาดเบอร์ไข่ครับ', 'warn');

    const order = Math.max(1, Math.round(C.num(document.getElementById('egm-order')?.value, oldG.order || 1)));
    const vatCategory = document.getElementById('egm-vat')?.value === 'vatable' ? 'vatable' : 'exempt';
    const color = sanitizeHexColor(document.getElementById('egm-color')?.value, sanitizeHexColor(oldG.color, '#0f766e'));
    const retailTray = Math.max(0, C.round2(C.num(document.getElementById('egm-retail')?.value, oldG.retailTray)));
    const wholesaleTray = Math.max(0, C.round2(C.num(document.getElementById('egm-ws')?.value, oldG.wholesaleTray)));
    const wholesaleMinTrays = Math.max(1, Math.round(C.num(document.getElementById('egm-ws-min')?.value, oldG.wholesaleMinTrays || 5)));
    const packPrice = Math.max(0, C.round2(C.num(document.getElementById('egm-pack')?.value, oldG.packPrice)));
    const retailEgg = Math.max(0, C.round2(C.num(document.getElementById('egm-egg')?.value, oldG.retailEgg)));
    const active = Boolean(document.getElementById('egm-active')?.checked);

    const safeGid = C.safeKey(editingGradeId);
    const patch = {
      id: safeGid,
      name,
      order,
      vatCategory,
      color,
      retailTray,
      wholesaleTray,
      wholesaleMinTrays,
      packPrice,
      retailEgg,
      active
    };

    isStockBusy = true;
    try {
      if (!hasRealGrades()) {
        const seeded = cloneDefaultGradesMap();
        seeded[safeGid] = Object.assign({}, seeded[safeGid] || oldG, patch, { stockEggs: C.num(oldG.stockEggs, 0) });
        await C.safeSet('grades', seeded);
        C.state.grades = seeded;
      } else {
        await C.safeUpdate(`grades/${safeGid}`, patch);
        C.state.grades[safeGid] = Object.assign({}, C.state.grades[safeGid] || oldG, patch);
      }
      await C.logAudit(
        'EDIT_GRADE',
        `${oldG.name} -> ${name} | ลำดับ ${C.num(oldG.order, 99)}->${order} | ปลีก ${C.num(oldG.retailTray)}->${retailTray} | ส่ง ${C.num(oldG.wholesaleTray)}->${wholesaleTray} | ${vatCategory}`
      );
      closeEditGradeModal();
      C.toast(`✅ บันทึกการแก้ไข "${name}" เรียบร้อย`, 'success');
      renderStock();
    } catch (err) {
      C.toast('❌ แก้ไขไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isStockBusy = false;
    }
  }

  async function deleteGradeProduct(gradeId) {
    if (!C.canAccess('price_edit') && C.state.currentRole !== 'owner') {
      return C.toast('🔒 เฉพาะเจ้าของร้านเท่านั้นที่ลบเบอร์ไข่ได้', 'warn');
    }
    if (isStockBusy) return;
    const grades = getSortedGrades();
    if (grades.length <= 1) {
      return C.toast('ต้องมีรายการเบอร์ไข่อย่างน้อย 1 รายการครับ (หากต้องการเปลี่ยนชื่อให้กด "แก้ไข" แทน)', 'warn');
    }
    const target = getGradeById(gradeId);
    if (!target) return C.toast('ไม่พบรายการเบอร์ไข่นี้', 'error');
    if (!C.state.isConnected) {
      return C.toast('📶 กรุณาเชื่อมต่ออินเทอร์เน็ตก่อนลบเบอร์ไข่ครับ', 'warn');
    }

    const safeGid = C.safeKey(gradeId);
    const activeLotCount = Object.values(C.state.lots || {}).filter(l => l && l.gradeId === gradeId && C.num(l.remainingEggs) > 0).length;
    const customPriceCount = Object.values(C.state.customers || {}).filter(c => c && c.customPrices && C.num(c.customPrices[gradeId]) > 0).length;
    const pastOrderCount = Object.values(C.state.orders || {}).filter(o => o && Array.isArray(o.items) && o.items.some(it => it && it.gradeId === gradeId)).length;

    const warnings = [];
    if (C.num(target.stockEggs) > 0) {
      warnings.push(`• ยังมีสต็อกคงเหลือ ${C.eggsToDisplay(target.stockEggs).text} (${C.fmtInt(target.stockEggs)} ฟอง)`);
    }
    if (activeLotCount > 0) {
      warnings.push(`• มีล็อต FIFO คงค้างอยู่ ${activeLotCount} ล็อต`);
    }
    if (customPriceCount > 0) {
      warnings.push(`• ลูกค้าประจำ ${customPriceCount} รายมีราคาพิเศษผูกกับเบอร์นี้`);
    }
    if (gradeId === 'cracked') {
      warnings.push('• เป็นรายการปลายทางหลักของปุ่ม "ลดเกรดเป็นไข่บุบ"');
    }
    if (pastOrderCount > 0) {
      warnings.push(`• พบในบิลเก่า ${pastOrderCount} บิล (บิลและสถิติเก่าจะไม่หาย)`);
    }

    const msg = [
      `ต้องการลบ "${target.name}" ใช่หรือไม่?`,
      warnings.length ? `\nข้อควรทราบ:\n${warnings.join('\n')}` : '',
      '\n♻️ รายการนี้จะถูกย้ายไปที่ "ตั้งค่า → ถังขยะกู้คืนข้อมูล" สามารถกู้คืนได้ภายหลังครับ'
    ].filter(Boolean).join('\n');

    if (typeof global.confirm === 'function' && !global.confirm(msg)) return;

    isStockBusy = true;
    try {
      const wasEmpty = !hasRealGrades();
      if (wasEmpty) {
        const seeded = cloneDefaultGradesMap();
        delete seeded[safeGid];
        await C.safeSet('grades', seeded);
        await C.eggRef.child('trash').push({
          originalPath: `grades/${safeGid}`,
          data: target,
          reason: `ลบเบอร์ไข่/สินค้า: ${target.name}`,
          deletedBy: (C.state.currentStaff && C.state.currentStaff.name) || C.state.currentRole || 'owner',
          deletedAt: Date.now()
        });
        await C.logAudit('SOFT_DELETE', `grades/${safeGid} (ลบเบอร์ไข่/สินค้า: ${target.name})`);
        C.state.grades = seeded;
      } else {
        await C.softDelete(`grades/${safeGid}`, target, `ลบเบอร์ไข่/สินค้า: ${target.name}`);
        delete C.state.grades[safeGid];
      }
      if (editingGradeId === gradeId) closeEditGradeModal();
      C.toast(`🗑️ ลบ "${target.name}" ย้ายไปถังขยะเรียบร้อย (กู้คืนได้ในหน้าตั้งค่า)`, 'success');
      renderStock();
    } catch (err) {
      C.toast('❌ ลบไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isStockBusy = false;
    }
  }

  async function manualAdjustStock(gradeId) {
    const g = getGradeById(gradeId);
    if (!g) return;
    const curDisp = C.eggsToDisplay(g.stockEggs);
    const deltaStr = prompt(`ปรับยอดสต็อก "${g.name}"\nปัจจุบัน: ${curDisp.text} (${C.fmtInt(g.stockEggs)} ฟอง)\n\nระบุจำนวน "ฟอง" ที่ต้องการเพิ่ม (+) หรือลด (-) เช่น +30 หรือ -15:`, '0');
    if (deltaStr === null) return;
    const delta = Math.round(C.num(deltaStr, 0));
    if (!delta) return;
    const reason = prompt('ระบุเหตุผลการปรับยอดสต็อก (บันทึกลง Audit Log):', 'ตรวจนับสต็อกจริงหน้าร้าน');
    if (reason === null) return;

    if (delta < 0) {
      await C.deductFIFO(gradeId, Math.abs(delta));
    } else {
      await C.adjustGradeStock(gradeId, delta);
      await C.safePush('lots', {
        date: C.formatLocalYMD(),
        houseId: 'manual',
        gradeId,
        initialEggs: delta,
        remainingEggs: delta,
        source: 'manual_adjust',
        costPerEgg: C.num(C.state.config.marketBenchmarkEgg, 3.2),
        createdAt: Date.now()
      });
    }
    await C.logAudit('MANUAL_STOCK_ADJUST', `${g.name}: ${delta > 0 ? '+' : ''}${delta} ฟอง (${reason || '-'})`);
    C.toast(`✅ ปรับสต็อก ${g.name} (${delta > 0 ? '+' : ''}${delta} ฟอง) แล้ว`, 'success');
  }

  // ================= 2. Breakage & Downgrade (ไข่แตก / ลดเกรดเป็นไข่บุบ) =================
  async function submitBreakageOrDowngrade() {
    if (isStockBusy) return;
    const fromGradeId = document.getElementById('brk-from-grade')?.value || '';
    const action = document.getElementById('brk-action')?.value || 'downgrade'; // 'downgrade' | 'broken'
    const eggsCount = Math.max(0, Math.round(C.num(document.getElementById('brk-eggs')?.value, 0)));
    const note = (document.getElementById('brk-note')?.value || '').trim();
    if (!fromGradeId || eggsCount <= 0) {
      return C.toast('กรุณาเลือกเบอร์ไข่และจำนวนฟองที่บุบ/แตกครับ', 'warn');
    }

    const fromG = getGradeById(fromGradeId);
    if (!fromG) return;
    if (C.num(fromG.stockEggs) < eggsCount) {
      return C.toast(`สต็อก ${fromG.name} มีไม่พอ (${C.fmtInt(fromG.stockEggs)} ฟอง)`, 'error');
    }

    const targetId = 'cracked';
    const crackedG = action === 'downgrade' ? getGradeById(targetId) : null;
    if (action === 'downgrade' && !crackedG) {
      return C.toast('⚠️ ไม่พบรายการปลายทาง "ไข่บุบ / ไข่ร้าว" (กรุณาเพิ่มรายการ/กู้คืนจากถังขยะ หรือเลือก "แตกเสียหายคัดทิ้ง")', 'warn');
    }

    isStockBusy = true;
    try {
      await C.deductFIFO(fromGradeId, eggsCount);
      const ept = Math.max(1, C.num(C.state.config.eggsPerTray, 30));
      const estEggCost = C.num(C.state.config.marketBenchmarkEgg, 3.2);

      if (action === 'downgrade') {
        await C.adjustGradeStock(targetId, +eggsCount);
        await C.safePush('lots', {
          date: C.formatLocalYMD(),
          houseId: 'downgrade',
          gradeId: targetId,
          initialEggs: eggsCount,
          remainingEggs: eggsCount,
          source: 'downgrade',
          costPerEgg: estEggCost,
          createdAt: Date.now()
        });
        // Calculate value lost from downgrade (retail difference)
        const diffPerEgg = Math.max(0, (C.num(fromG.retailTray) - C.num(crackedG.retailTray)) / ept);
        const lossAmt = C.round2(diffPerEgg * eggsCount);
        if (lossAmt > 0) {
          await C.postLedger({
            type: 'loss',
            costCenter: 'retail',
            category: 'ส่วนต่างลดเกรดไข่บุบ',
            vatCategory: 'none',
            wallet: 'none',
            amount: lossAmt,
            refType: 'downgrade',
            note: `ลดเกรด ${fromG.name} -> ไข่บุบ ${eggsCount} ฟอง ${note}`
          });
        }
        await C.logAudit('STOCK_DOWNGRADE', `ย้าย ${fromG.name} ${eggsCount} ฟอง -> ไข่บุบ (${note || '-'})`);
        C.toast(`✅ ย้าย ${eggsCount} ฟอง ไปสต็อกไข่บุบเรียบร้อย`, 'success');
      } else {
        const lossAmt = C.round2(estEggCost * eggsCount);
        await C.postLedger({
          type: 'loss',
          costCenter: 'retail',
          category: 'ไข่แตกเสียหายคัดทิ้ง (คลัง/หน้าร้าน)',
          vatCategory: 'none',
          wallet: 'none',
          amount: lossAmt,
          refType: 'breakage',
          note: `แตกทิ้ง ${fromG.name} ${eggsCount} ฟอง ${note}`
        });
        await C.logAudit('STOCK_BREAKAGE', `ตัดไข่แตกทิ้ง ${fromG.name} ${eggsCount} ฟอง มูลค่า ${lossAmt} บ. (${note || '-'})`);
        C.toast(`💔 บันทึกไข่แตกทิ้ง ${eggsCount} ฟอง (มูลค่า ${C.fmtMoney(lossAmt)} บ.) แล้ว`, 'warn');
      }
      renderStock();
    } catch (err) {
      C.toast('❌ บันทึกไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isStockBusy = false;
    }
  }

  // ================= 3. Print QR Lot Traceability Sticker =================
  function printLotQRLabel(lotKey) {
    const lot = C.state.lots && C.state.lots[lotKey];
    if (!lot) return C.toast('ไม่พบข้อมูลล็อตนี้', 'error');
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const g = (C.state.grades && C.state.grades[lot.gradeId]) || C.DEFAULT_GRADES[lot.gradeId] || { name: lot.gradeId };
    const harvestDate = lot.date || C.formatLocalYMD();
    const bbDateObj = C.parseLocalDate(harvestDate);
    bbDateObj.setDate(bbDateObj.getDate() + 14); // 14-day best before fresh standard
    const bestBefore = C.formatLocalYMD(bbDateObj);

    const qrPayload = `SAPSONG-EGG|${C.SHOP_ID}|LOT:${lotKey.slice(-6)}|${g.id || lot.gradeId}|DATE:${harvestDate}|SRC:${lot.houseId || lot.source || 'farm'}`;
    const tmp = document.createElement('div');
    let qrImg = '';
    if (C.renderQRToElement(tmp, qrPayload, 130, true)) {
      const im = tmp.querySelector('img');
      if (im && im.src) qrImg = `<img src="${im.src}" alt="Lot QR" style="width:128px;height:128px;display:block;margin:6px auto;">`;
    }

    const html = `
      <div style="font-family:Prompt,Tahoma,sans-serif;width:240px;margin:0 auto;padding:10px;border:2px solid #000;border-radius:10px;text-align:center;color:#000;background:#fff;font-size:12px;">
        <div style="font-weight:800;font-size:14px;">🥚 ${C.esc(cfg.farmName || C.SHOP_ID)}</div>
        <div style="font-weight:800;font-size:15px;margin:4px 0;border-top:1px dashed #000;border-bottom:1px dashed #000;padding:3px 0;">${C.esc(g.name)}</div>
        ${qrImg}
        <div style="font-size:11px;line-height:1.45;text-align:left;margin-top:4px;">
          <div><strong>รหัสล็อต:</strong> ${C.esc(lotKey.slice(-8).toUpperCase())}</div>
          <div><strong>แหล่งผลิต:</strong> ${C.esc(lot.houseId || lot.source || 'ฟาร์มหลัก')}</div>
          <div><strong>วันเก็บสด:</strong> ${C.esc(harvestDate)}</div>
          <div><strong>ควรบริโภคก่อน:</strong> ${C.esc(bestBefore)}</div>
        </div>
      </div>
    `;

    if (global.SapsongBTPrinter && global.SapsongBTPrinter.isEnabled()) {
      global.SapsongBTPrinter.printHtml(html, '58mm').then(ok => {
        if (!ok) openPrintWin(html, `LOT-${lotKey.slice(-6)}`);
      });
      return;
    }
    openPrintWin(html, `LOT-${lotKey.slice(-6)}`);
  }

  function openPrintWin(html, title) {
    const w = global.open('', '_blank', 'width=320,height=480');
    if (!w) return C.toast('กรุณาอนุญาต Pop-up เพื่อพิมพ์ป้ายล็อตครับ', 'warn');
    w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>${C.esc(title)}</title><link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;700;800&display=swap" rel="stylesheet"></head><body style="margin:8px;background:#fff;">${html}<script>window.onload=function(){setTimeout(function(){window.print();},280);};<\/script></body></html>`);
    w.document.close();
  }

  // ================= 4. External Procurement (รับซื้อไข่จากฟาร์มอื่น / ลูกเล้า) =================
  async function submitExternalPurchase() {
    if (isStockBusy) return;
    const supplierName = (document.getElementById('pur-supplier')?.value || '').trim();
    const gradeId = document.getElementById('pur-grade')?.value || '';
    const trays = C.num(document.getElementById('pur-trays')?.value, 0);
    const costPerTray = C.num(document.getElementById('pur-cost')?.value, 0);
    const payMethod = document.getElementById('pur-pay')?.value || 'shopCash'; // shopCash | bankTransfer | ap_credit
    const dueDate = document.getElementById('pur-due')?.value || '';
    const note = (document.getElementById('pur-note')?.value || '').trim();

    if (!supplierName || !gradeId || trays <= 0 || costPerTray <= 0) {
      return C.toast('กรุณากรอกชื่อฟาร์ม/ผู้ขาย, เบอร์ไข่, จำนวนแผง และราคาทุนต่อแผงครับ', 'warn');
    }

    isStockBusy = true;
    try {
      const cfg = C.state.config || C.DEFAULT_CONFIG;
      const ept = Math.max(1, C.num(cfg.eggsPerTray, 30));
      const totalEggs = Math.round(trays * ept);
      const totalCost = C.round2(trays * costPerTray);
      const costPerEgg = C.round2(costPerTray / ept);
      const purCode = C.genCode('PUR');
      const g = (C.state.grades && C.state.grades[gradeId]) || C.DEFAULT_GRADES[gradeId] || { name: gradeId };

      const pushed = await C.safePush('purchases', {
        purCode,
        date: C.formatLocalYMD(),
        supplierName,
        gradeId,
        gradeName: g.name,
        trays,
        totalEggs,
        costPerTray,
        totalCost,
        payMethod,
        dueDate: payMethod === 'ap_credit' ? (dueDate || C.formatLocalYMD(Date.now() + 7 * 86400000)) : '',
        note,
        createdAt: Date.now()
      });

      // Add stock & create FIFO lot tagged as external procurement
      await C.adjustGradeStock(gradeId, +totalEggs);
      await C.safePush('lots', {
        date: C.formatLocalYMD(),
        houseId: `รับซื้อ: ${supplierName}`,
        gradeId,
        initialEggs: totalEggs,
        remainingEggs: totalEggs,
        source: 'external',
        purchaseKey: pushed.key,
        costPerEgg,
        createdAt: Date.now()
      });

      // Accounting: Cash/Bank OR AP Payable
      if (payMethod === 'ap_credit') {
        await C.safePush('_accounting/payables', {
          supplierName,
          invoiceNo: purCode,
          category: 'รับซื้อไข่ภายนอก',
          totalAmount: totalCost,
          paidAmount: 0,
          dueDate: dueDate || C.formatLocalYMD(Date.now() + 7 * 86400000),
          status: 'unpaid',
          note: `รับซื้อ ${g.name} ${trays} แผง (${note || '-'})`,
          createdAt: Date.now()
        });
      }

      await C.postLedger({
        type: 'expense',
        costCenter: 'retail',
        category: 'รับซื้อไข่จากภายนอก',
        vatCategory: 'none',
        wallet: payMethod, // 'ap_credit' records accrual cost without deducting cash wallet
        amount: totalCost,
        refType: 'purchase',
        refId: purCode,
        note: `ซื้อจาก ${supplierName}: ${g.name} ${trays} แผง`
      });

      C.toast(`✅ รับซื้อ ${g.name} ${trays} แผง (${C.fmtMoney(totalCost)} บ.) เข้าคลังแล้ว`, 'success');
      renderStock();
    } catch (err) {
      C.toast('❌ บันทึกรับซื้อไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isStockBusy = false;
    }
  }

  // ================= 5. Repacking & Processing BOM (จัดแพ็ก / แปรรูปไข่เค็ม) =================
  async function submitRepackBOM() {
    if (isStockBusy) return;
    const srcGradeId = document.getElementById('bom-src-grade')?.value || '';
    const rawEggs = Math.max(0, Math.round(C.num(document.getElementById('bom-raw-eggs')?.value, 0)));
    const pkgId = document.getElementById('bom-pkg-id')?.value || '';
    const pkgQty = Math.max(0, Math.round(C.num(document.getElementById('bom-pkg-qty')?.value, 0)));
    const dstGradeId = document.getElementById('bom-dst-grade')?.value || '';
    const outEggs = Math.max(0, Math.round(C.num(document.getElementById('bom-out-eggs')?.value, rawEggs)));

    if (!srcGradeId || !dstGradeId || rawEggs <= 0 || outEggs <= 0) {
      return C.toast('กรุณาเลือกเบอร์ไข่ต้นทาง–ปลายทางและจำนวนฟองให้ครบครับ', 'warn');
    }
    if (srcGradeId === dstGradeId) {
      return C.toast('สินค้าต้นทางและปลายทางต้องเป็นคนละรายการกันครับ', 'warn');
    }

    const srcG = C.state.grades && C.state.grades[srcGradeId];
    const dstG = C.state.grades && C.state.grades[dstGradeId];
    if (!srcG || !dstG) return C.toast('ไม่พบข้อมูลรายการไข่', 'error');
    if (C.num(srcG.stockEggs) < rawEggs) {
      return C.toast(`สต็อกต้นทาง (${srcG.name}) มีไม่พอครับ`, 'error');
    }

    isStockBusy = true;
    try {
      await C.deductFIFO(srcGradeId, rawEggs);
      if (pkgId && pkgQty > 0) {
        await adjustConsumablePackaging(pkgId, -pkgQty);
      }
      await C.adjustGradeStock(dstGradeId, +outEggs);
      await C.safePush('lots', {
        date: C.formatLocalYMD(),
        houseId: `แปรรูป/แพ็กจาก ${srcG.name}`,
        gradeId: dstGradeId,
        initialEggs: outEggs,
        remainingEggs: outEggs,
        source: 'repack_bom',
        costPerEgg: C.num(C.state.config.marketBenchmarkEgg, 3.2),
        createdAt: Date.now()
      });
      await C.logAudit('BOM_REPACK', `แปลง ${srcG.name} (${rawEggs} ฟอง) -> ${dstG.name} (${outEggs} ฟอง)`);
      C.toast(`✅ แปรรูป/จัดแพ็กเข้าสต็อก "${dstG.name}" เรียบร้อย`, 'success');
      renderStock();
    } catch (err) {
      C.toast('❌ แปรรูปไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isStockBusy = false;
    }
  }

  // ================= 6. Packaging & Plastic Tray Pool =================
  function adjustConsumablePackaging(pkgId, delta) {
    if (!C.eggRef || !pkgId || !delta) return Promise.resolve();
    const d = Math.round(C.num(delta, 0));
    return C.eggRef.child(`packaging/${C.safeKey(pkgId)}/stock`).transaction(cur => {
      return Math.max(0, Math.round(C.num(cur, 0) + d));
    });
  }

  async function addOrRestockPackaging() {
    if (isStockBusy) return;
    const name = (document.getElementById('pkg-name')?.value || '').trim();
    const qty = Math.max(0, Math.round(C.num(document.getElementById('pkg-qty')?.value, 0)));
    const unitCost = Math.max(0, C.round2(C.num(document.getElementById('pkg-cost')?.value, 0)));
    const recordExp = Boolean(document.getElementById('pkg-record-exp')?.checked);
    const wallet = document.getElementById('pkg-wallet')?.value || 'shopCash';
    if (!name || qty <= 0) return C.toast('กรุณากรอกชื่อบรรจุภัณฑ์และจำนวนที่รับเข้าครับ', 'warn');

    isStockBusy = true;
    try {
      const existing = getPackagingList().find(p => p.type !== 'reusable' && p.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        await adjustConsumablePackaging(existing.id, +qty);
        if (unitCost > 0) await C.safeUpdate(`packaging/${existing.id}`, { unitCost });
      } else {
        const id = 'pkg_' + Date.now().toString(36);
        await C.safeSet(`packaging/${id}`, { id, name, stock: qty, unitCost, type: 'consumable' });
      }

      if (recordExp && unitCost > 0) {
        await C.postLedger({
          type: 'expense',
          costCenter: 'retail',
          category: 'ซื้อบรรจุภัณฑ์ (แผงกระดาษ/กล่อง/ถุง)',
          vatCategory: 'none',
          wallet,
          amount: C.round2(qty * unitCost),
          refType: 'packaging',
          note: `${name} ×${qty} ชิ้น`
        });
      }
      C.toast(`✅ รับเข้าบรรจุภัณฑ์ "${name}" +${qty} ชิ้นแล้ว`, 'success');
      renderStock();
    } catch (err) {
      C.toast('❌ บันทึกไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isStockBusy = false;
    }
  }

  async function managePlasticTrays(mode) {
    const qtyStr = prompt(mode === 'buy'
      ? 'ระบุจำนวนแผงพลาสติกที่ซื้อเพิ่มเข้าฟาร์ม (แผง):'
      : 'ระบุจำนวนแผงพลาสติกที่แตกชำรุดตัดทิ้ง (แผง):', '10');
    if (qtyStr === null) return;
    const qty = Math.max(0, Math.round(C.num(qtyStr, 0)));
    if (qty <= 0) return;

    const unitCost = C.num(C.state.packaging?.plastic_tray?.unitCost, 25);
    await C.eggRef.child('packaging/plastic_tray').transaction(cur => {
      const p = cur && typeof cur === 'object' ? cur : {
        id: 'plastic_tray', name: 'แผงพลาสติกหมุนเวียน', totalOwned: 0,
        inStock: 0, onTruck: 0, withCustomers: 0, damaged: 0, unitCost: 25, type: 'reusable'
      };
      if (mode === 'buy') {
        p.totalOwned = Math.round(C.num(p.totalOwned) + qty);
        p.inStock = Math.round(C.num(p.inStock) + qty);
      } else {
        const cut = Math.min(C.num(p.inStock), qty);
        p.inStock = Math.max(0, Math.round(C.num(p.inStock) - cut));
        p.damaged = Math.round(C.num(p.damaged) + qty);
      }
      return p;
    });

    if (mode === 'buy') {
      const buyPrice = C.round2(C.num(prompt('ราคารวมที่ซื้อแผงพลาสติกทั้งหมด (บาท, ใส่ 0 ถ้าไม่ลงรายจ่าย):', String(qty * unitCost)), 0));
      if (buyPrice > 0) {
        await C.postLedger({
          type: 'expense',
          costCenter: 'retail',
          category: 'ซื้อแผงพลาสติกหมุนเวียน',
          vatCategory: 'none',
          wallet: 'shopCash',
          amount: buyPrice,
          refType: 'packaging',
          note: `ซื้อแผงพลาสติกใหม่ ${qty} แผง`
        });
      }
      C.toast(`✅ เพิ่มแผงพลาสติกใหม่ +${qty} แผงแล้ว`, 'success');
    } else {
      await C.postLedger({
        type: 'loss',
        costCenter: 'retail',
        category: 'แผงพลาสติกแตกชำรุด',
        vatCategory: 'none',
        wallet: 'none',
        amount: C.round2(qty * unitCost),
        refType: 'packaging',
        note: `ตัดแผงพลาสติกชำรุด ${qty} แผง`
      });
      C.toast(`⚠️ ตัดแผงพลาสติกชำรุด ${qty} แผงแล้ว`, 'warn');
    }
    renderStock();
  }

  // ================= 7. Claims, Returns & Credit Notes =================
  async function submitEggClaim() {
    if (isStockBusy) return;
    const custPhone = C.normalizePhone(document.getElementById('clm-customer')?.value || '');
    const customName = (document.getElementById('clm-cust-name')?.value || '').trim();
    const orderRef = (document.getElementById('clm-order-ref')?.value || '').trim();
    const gradeId = document.getElementById('clm-grade')?.value || '';
    const eggsCount = Math.max(0, Math.round(C.num(document.getElementById('clm-eggs')?.value, 0)));
    const resolution = document.getElementById('clm-resolution')?.value || 'replace_free';
    const claimAmount = Math.max(0, C.round2(C.num(document.getElementById('clm-amount')?.value, 0)));
    const reason = (document.getElementById('clm-reason')?.value || '').trim() || 'ไข่แตก/เสีย';

    if (!gradeId || eggsCount <= 0) {
      return C.toast('กรุณาเลือกเบอร์ไข่และจำนวนฟองที่เคลมครับ', 'warn');
    }
    if (resolution === 'credit_note' && !custPhone) {
      return C.toast('การออกใบลดหนี้ (Credit Note) ต้องเลือกลูกค้าประจำครับ', 'warn');
    }
    if ((resolution === 'refund_cash' || resolution === 'refund_bank' || resolution === 'credit_note') && claimAmount <= 0) {
      return C.toast('กรุณาระบุยอดเงินคืน/ยอดลดหนี้ครับ', 'warn');
    }

    isStockBusy = true;
    try {
      const cust = custPhone && C.state.customers ? C.state.customers[custPhone] : null;
      const custName = (cust && cust.name) || customName || 'ลูกค้าทั่วไป';
      const g = (C.state.grades && C.state.grades[gradeId]) || C.DEFAULT_GRADES[gradeId] || { name: gradeId };
      const claimCode = C.genCode('CLM');
      const estCost = C.round2(eggsCount * C.num(C.state.config.marketBenchmarkEgg, 3.2));

      await C.safePush('claims', {
        claimCode,
        date: C.formatLocalYMD(),
        customerPhone: custPhone,
        customerName: custName,
        orderRef,
        gradeId,
        gradeName: g.name,
        eggsCount,
        resolution,
        amount: resolution === 'replace_free' ? estCost : claimAmount,
        reason,
        createdAt: Date.now()
      });

      if (resolution === 'replace_free') {
        await C.deductFIFO(gradeId, eggsCount);
        await C.postLedger({
          type: 'loss',
          costCenter: 'delivery',
          category: 'เคลมเปลี่ยนไข่ฟรีให้ลูกค้า',
          vatCategory: 'none',
          wallet: 'none',
          amount: estCost,
          refType: 'claim',
          refId: claimCode,
          note: `${custName} • เปลี่ยน ${g.name} ${eggsCount} ฟอง (${reason})`
        });
      } else if (resolution === 'refund_cash' || resolution === 'refund_bank') {
        await C.postLedger({
          type: 'expense',
          costCenter: 'retail',
          category: 'คืนเงินเคลมไข่เสีย/แตก',
          vatCategory: 'none',
          wallet: resolution === 'refund_bank' ? 'bankTransfer' : 'shopCash',
          amount: claimAmount,
          refType: 'claim',
          refId: claimCode,
          note: `${custName} • ${g.name} ${eggsCount} ฟอง (${reason})`
        });
      } else if (resolution === 'credit_note') {
        await C.adjustCustomerBalances(custPhone, { creditDelta: -claimAmount });
        await C.postLedger({
          type: 'loss',
          costCenter: 'retail',
          category: 'ใบลดหนี้เคลมไข่ (Credit Note)',
          vatCategory: 'none',
          wallet: 'none',
          amount: claimAmount,
          refType: 'claim',
          refId: claimCode,
          note: `ลดหนี้ ${custName} • ${g.name} ${eggsCount} ฟอง (${reason})`
        });
      }

      await C.logAudit('EGG_CLAIM', `${claimCode} (${resolution}): ${custName} ${g.name} ${eggsCount} ฟอง`);
      C.toast(`✅ บันทึกเคลม #${claimCode} เรียบร้อยแล้ว`, 'success');
      renderStock();
    } catch (err) {
      C.toast('❌ บันทึกเคลมไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isStockBusy = false;
    }
  }

  // ================= Main Renderer =================
  function renderStock(containerId) {
    if (containerId) mountId = containerId;
    const root = mountId ? document.getElementById(mountId) : null;
    if (!root) return;

    const grades = getSortedGrades();
    const lots = getActiveLots();
    const warnDays = Math.max(1, C.num(C.state.config.fifoWarnDays, 7));
    const oldLotsCount = lots.filter(l => C.daysBetween(l.date) >= warnDays).length;
    const totalEggsAll = grades.reduce((s, g) => s + C.num(g.stockEggs), 0);

    const subTabs = [
      ['grades',    '🏷️ สต็อก & ราคาประจำวัน'],
      ['lots',      `⏳ ล็อต FIFO & QR ${oldLotsCount > 0 ? `(⚠️${oldLotsCount})` : ''}`],
      ['procure',   '🚛 รับซื้อไข่ & แปรรูป BOM'],
      ['packaging', '📦 บรรจุภัณฑ์ & แผงพลาสติก'],
      ['claims',    '🔄 เคลมไข่เสีย / ใบลดหนี้']
    ];

    let bodyHtml = '';

    if (activeSubTab === 'grades') {
      const canEditPrice = C.canAccess('price_edit') || C.state.currentRole === 'owner';
      bodyHtml = `
        <div class="space-y-4">
          <!-- Quick Daily Price & Stock Table -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 class="font-extrabold text-sm text-slate-900">🏷️ ปรับราคาไข่ประจำวัน & สต็อกคงเหลือรวม (${C.esc(C.eggsToDisplay(totalEggsAll).text)})</h3>
                <p class="text-[11px] text-slate-500">ปรับราคาทุกเบอร์พร้อมกันในหน้าเดียว • แยกกลุ่มยกเว้น VAT (ไข่สด) และต้องเสีย VAT (แปรรูป)</p>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <label class="flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-full font-bold text-amber-950">
                  <span>ราคาไข่คละสมาคมฯ (บ./ฟอง):</span>
                  <input id="stk-market-bench" type="number" step="0.1" value="${C.num(C.state.config.marketBenchmarkEgg, 3.4)}" class="w-16 bg-white border rounded-lg px-1.5 py-0.5 text-center font-extrabold">
                </label>
                ${canEditPrice ? `<button type="button" onclick="EggStock.saveAllDailyPrices()" class="px-4 py-2 rounded-full bg-amber-500 hover:bg-amber-600 text-white font-extrabold shadow-sm">💾 บันทึกราคาทั้งหมด</button>` : ''}
              </div>
            </div>

            <div class="overflow-x-auto">
              <table class="w-full text-xs text-left min-w-[720px]">
                <thead>
                  <tr class="bg-slate-50 border-y text-slate-600">
                    <th class="p-2.5">สินค้า / เบอร์ไข่</th>
                    <th class="p-2.5">คงเหลือ</th>
                    <th class="p-2.5 text-center">ปลีก/แผง</th>
                    <th class="p-2.5 text-center">ส่ง/แผง</th>
                    <th class="p-2.5 text-center">ขั้นต่ำส่ง</th>
                    <th class="p-2.5 text-center">แพ็ก</th>
                    <th class="p-2.5 text-center">ฟองละ</th>
                    <th class="p-2.5 text-center">เปิดขาย</th>
                    <th class="p-2.5 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody class="divide-y">
                  ${grades.map(g => {
                    const disp = C.eggsToDisplay(g.stockEggs);
                    return `
                      <tr data-price-row="${C.esc(g.id)}" class="hover:bg-slate-50/70">
                        <td class="p-2.5">
                          <div class="font-extrabold text-slate-900 flex items-center gap-1.5">
                            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${C.esc(sanitizeHexColor(g.color, '#f59e0b'))}"></span>
                            <span>${C.esc(g.name)}</span>
                          </div>
                          <div class="flex items-center gap-1 mt-0.5">
                            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">#${C.num(g.order, 99)}</span>
                            <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${g.vatCategory === 'vatable' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'}">${g.vatCategory === 'vatable' ? 'VAT 7%' : 'ยกเว้น VAT'}</span>
                          </div>
                        </td>
                        <td class="p-2.5 font-bold text-slate-700">${C.esc(disp.text)}<div class="text-[10px] text-slate-400">(${C.fmtInt(g.stockEggs)} ฟอง)</div></td>
                        <td class="p-2 text-center"><input data-f="retailTray" type="number" step="0.5" value="${C.num(g.retailTray)}" ${canEditPrice ? '' : 'disabled'} class="w-16 px-2 py-1 border rounded-lg text-center font-bold text-amber-700 bg-white"></td>
                        <td class="p-2 text-center"><input data-f="wholesaleTray" type="number" step="0.5" value="${C.num(g.wholesaleTray)}" ${canEditPrice ? '' : 'disabled'} class="w-16 px-2 py-1 border rounded-lg text-center font-bold text-emerald-700 bg-white"></td>
                        <td class="p-2 text-center"><input data-f="wholesaleMinTrays" type="number" value="${C.num(g.wholesaleMinTrays, 5)}" ${canEditPrice ? '' : 'disabled'} class="w-12 px-1.5 py-1 border rounded-lg text-center bg-white"></td>
                        <td class="p-2 text-center"><input data-f="packPrice" type="number" step="0.5" value="${C.num(g.packPrice)}" ${canEditPrice ? '' : 'disabled'} class="w-14 px-1.5 py-1 border rounded-lg text-center bg-white"></td>
                        <td class="p-2 text-center"><input data-f="retailEgg" type="number" step="0.1" value="${C.num(g.retailEgg)}" ${canEditPrice ? '' : 'disabled'} class="w-14 px-1.5 py-1 border rounded-lg text-center bg-white"></td>
                        <td class="p-2 text-center"><input data-f="active" type="checkbox" ${g.active !== false ? 'checked' : ''} ${canEditPrice ? '' : 'disabled'} class="w-4 h-4 accent-amber-600"></td>
                        <td class="p-2.5 text-right whitespace-nowrap">
                          <div class="inline-flex items-center gap-1">
                            <button type="button" onclick="EggStock.manualAdjustStock('${C.esc(g.id)}')" title="ปรับยอดสต็อก" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-slate-700">±</button>
                            ${canEditPrice ? `<button type="button" onclick="EggStock.openEditGradeModal('${C.esc(g.id)}')" title="แก้ไขชื่อ/ขนาด/สี/ลำดับ" class="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 font-bold text-amber-900">✏️</button><button type="button" onclick="EggStock.deleteGradeProduct('${C.esc(g.id)}')" title="ลบเบอร์ไข่" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 font-bold text-rose-700">🗑️</button>` : ''}
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <!-- Breakage & Downgrade -->
            <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
              <h3 class="font-extrabold text-sm text-rose-800">💔 บันทึกไข่แตกทิ้ง / ลดเกรดเป็นไข่บุบ</h3>
              <div class="grid grid-cols-2 gap-2.5 text-xs">
                <select id="brk-from-grade" class="px-3 py-2 border rounded-xl bg-white font-bold">
                  ${grades.filter(g => g.id !== 'cracked').map(g => `<option value="${C.esc(g.id)}">${C.esc(g.name)} (${C.fmtInt(g.stockEggs)} ฟอง)</option>`).join('')}
                </select>
                <select id="brk-action" class="px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="downgrade">⬇️ ลดเกรดย้ายไป "ไข่บุบ"</option>
                  <option value="broken">🗑️ แตกเสียหายคัดทิ้ง (ลงขาดทุน)</option>
                </select>
                <input id="brk-eggs" type="number" min="1" placeholder="จำนวน (ฟอง)" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                <input id="brk-note" type="text" placeholder="สาเหตุ เช่น ตกหล่นหน้าตู้" class="px-3 py-2 border rounded-xl bg-slate-50">
              </div>
              <button type="button" onclick="EggStock.submitBreakageOrDowngrade()" class="w-full bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl font-extrabold text-xs shadow">บันทึกคัดแยก / ตัดแตกทิ้ง</button>
            </div>

            <!-- Add Custom Product / Processed Egg -->
            <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
              <h3 class="font-extrabold text-sm text-slate-900">➕ เพิ่มเบอร์ไข่ / สินค้าแปรรูปใหม่ (เช่น ไข่เป็ด, ไข่เค็ม)</h3>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <input id="stk-new-name" type="text" placeholder="ชื่อสินค้า *" class="col-span-2 sm:col-span-1 px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                <input id="stk-new-retail" type="number" step="0.5" placeholder="ปลีก/แผง *" class="px-3 py-2 border rounded-xl bg-slate-50">
                <input id="stk-new-ws" type="number" step="0.5" placeholder="ส่ง/แผง" class="px-3 py-2 border rounded-xl bg-slate-50">
                <select id="stk-new-vat" class="col-span-2 px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="exempt">🥚 ไข่สดไม่แปรรูป (ยกเว้น VAT)</option>
                  <option value="vatable">🧂 สินค้าแปรรูป เช่น ไข่เค็ม/เยี่ยวม้า (คิด VAT)</option>
                </select>
                <input id="stk-new-color" type="color" value="#0f766e" class="w-full h-9 p-1 border rounded-xl bg-white cursor-pointer">
              </div>
              <button type="button" onclick="EggStock.addNewGradeProduct()" class="w-full bg-slate-900 hover:bg-slate-800 text-amber-300 py-2.5 rounded-xl font-extrabold text-xs shadow">+ เพิ่มรายการสินค้า</button>
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'lots') {
      bodyHtml = `
        <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h3 class="font-extrabold text-sm text-slate-900">⏳ ล็อตวันเก็บไข่แบบ FIFO (เรียงจากล็อตเก่าสุดที่ต้องขายก่อน)</h3>
              <p class="text-[11px] text-slate-500">แจ้งเตือนสีส้ม/แดงเมื่อไข่ค้างคลังเกิน ${warnDays} วัน • กดพิมพ์สติกเกอร์ QR Traceability แปะแผงได้</p>
            </div>
            <span class="text-xs font-extrabold px-3 py-1 rounded-full ${oldLotsCount > 0 ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-800'}">ล็อตค้างเกิน ${warnDays} วัน: ${oldLotsCount} ล็อต</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            ${lots.length === 0
              ? `<div class="col-span-full text-center py-8 text-xs text-slate-400">ยังไม่มีล็อตไข่คงเหลือในคลัง</div>`
              : lots.map(l => {
                const age = Math.max(0, C.daysBetween(l.date));
                const g = (C.state.grades && C.state.grades[l.gradeId]) || C.DEFAULT_GRADES[l.gradeId] || { name: l.gradeId };
                const badgeCls = age >= warnDays + 3 ? 'bg-rose-600 text-white' : (age >= warnDays ? 'bg-amber-400 text-slate-950' : 'bg-emerald-100 text-emerald-800');
                return `
                  <div class="border rounded-2xl p-3.5 text-xs space-y-2 ${age >= warnDays ? 'border-amber-400 bg-amber-50/40' : 'bg-slate-50'}">
                    <div class="flex justify-between items-center gap-2">
                      <span class="font-extrabold text-slate-900">${C.esc(g.name)}</span>
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${badgeCls}">อายุ ${age} วัน</span>
                    </div>
                    <div class="text-slate-600 space-y-0.5 text-[11px]">
                      <div>📅 วันเก็บ/รับเข้า: <strong>${C.esc(l.date || '-')}</strong></div>
                      <div>🏡 แหล่งที่มา: <strong>${C.esc(l.houseId || l.source || 'ฟาร์มหลัก')}</strong></div>
                      <div>🥚 คงเหลือ: <strong class="text-amber-700">${C.esc(C.eggsToDisplay(l.remainingEggs).text)}</strong> / ${C.fmtInt(l.initialEggs)} ฟอง</div>
                    </div>
                    <button type="button" onclick="EggStock.printLotQRLabel('${C.esc(l.key)}')" class="w-full py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 font-bold text-[11px]">🏷️ พิมพ์สติกเกอร์ QR ล็อตนี้</button>
                  </div>
                `;
              }).join('')}
          </div>
        </div>
      `;
    } else if (activeSubTab === 'procure') {
      const purchases = getPurchasesList();
      const consumables = getPackagingList().filter(p => p.type !== 'reusable');
      bodyHtml = `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <!-- External Procurement -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-slate-900">🚛 รับซื้อไข่จากฟาร์มอื่น / ลูกเล้า (แยกต้นทุนไม่ปนเล้าตัวเอง)</h3>
            <div class="grid grid-cols-2 gap-2.5 text-xs">
              <input id="pur-supplier" type="text" placeholder="ชื่อฟาร์ม / ลูกเล้า *" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              <select id="pur-grade" class="px-3 py-2 border rounded-xl bg-white font-bold">
                ${grades.map(g => `<option value="${C.esc(g.id)}">${C.esc(g.name)}</option>`).join('')}
              </select>
              <input id="pur-trays" type="number" step="0.5" min="1" placeholder="จำนวน (แผง) *" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              <input id="pur-cost" type="number" step="0.5" min="1" placeholder="ราคาทุน/แผง (บ.) *" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold text-rose-700">
              <select id="pur-pay" class="px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="shopCash">💵 จ่ายเงินสดทันที</option>
                <option value="bankTransfer">📱 โอนจ่ายทันที</option>
                <option value="ap_credit">📑 ลงเจ้าหนี้เครดิต (AP)</option>
              </select>
              <input id="pur-due" type="date" value="${C.formatLocalYMD(Date.now() + 7 * 86400000)}" class="px-3 py-2 border rounded-xl bg-slate-50">
              <input id="pur-note" type="text" placeholder="หมายเหตุ" class="px-3 py-2 border rounded-xl bg-slate-50">
            </div>
            <button type="button" onclick="EggStock.submitExternalPurchase()" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl font-extrabold text-xs shadow">✅ รับไข่เข้าคลัง & สร้างล็อต FIFO</button>

            <div class="pt-2 border-t space-y-1.5 max-h-52 overflow-y-auto">
              <div class="text-[11px] font-bold text-slate-500">ประวัติรับซื้อล่าสุด (${purchases.length})</div>
              ${purchases.slice(0, 10).map(p => `
                <div class="flex justify-between items-center bg-slate-50 border rounded-xl px-3 py-2 text-xs">
                  <div>
                    <div class="font-bold text-slate-800">${C.esc(p.supplierName)} • ${C.esc(p.gradeName)} ×${C.fmtMoney(p.trays)} แผง</div>
                    <div class="text-[10px] text-slate-400">${C.esc(p.date)} • ${p.payMethod === 'ap_credit' ? '📑 เครดิต AP' : '✅ จ่ายแล้ว'}</div>
                  </div>
                  <strong class="text-rose-700">${C.fmtMoney(p.totalCost)} ฿</strong>
                </div>
              `).join('') || '<div class="text-center text-xs text-slate-400 py-3">ยังไม่มีประวัติรับซื้อ</div>'}
            </div>
          </div>

          <!-- BOM Repacking / Processing -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-indigo-900">🏭 แปรรูป / จัดแพ็กกิ้ง (BOM Conversion)</h3>
            <p class="text-[11px] text-slate-500">ตัดไข่สดต้นทาง + บรรจุภัณฑ์ เพื่อแปลงเป็นสินค้าใหม่ (เช่น ไข่แพ็ก 10 ฟอง หรือ ไข่เค็ม)</p>
            <div class="grid grid-cols-2 gap-2.5 text-xs">
              <div class="col-span-2">
                <label class="block font-bold text-slate-600 mb-1">1. ไข่สดต้นทางที่จะนำมาตัดสต็อก</label>
                <select id="bom-src-grade" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                  ${grades.map(g => `<option value="${C.esc(g.id)}">${C.esc(g.name)} (เหลือ ${C.fmtInt(g.stockEggs)} ฟอง)</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block font-bold text-slate-600 mb-1">จำนวนไข่ที่ใช้ (ฟอง)</label>
                <input id="bom-raw-eggs" type="number" min="1" value="30" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              </div>
              <div>
                <label class="block font-bold text-slate-600 mb-1">ได้สินค้าปลายทาง (ฟอง)</label>
                <input id="bom-out-eggs" type="number" min="1" value="30" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              </div>
              <div>
                <label class="block font-bold text-slate-600 mb-1">2. ตัดบรรจุภัณฑ์ (ถ้ามี)</label>
                <select id="bom-pkg-id" class="w-full px-3 py-2 border rounded-xl bg-white">
                  <option value="">-- ไม่ตัดบรรจุภัณฑ์ --</option>
                  ${consumables.map(p => `<option value="${C.esc(p.id)}">${C.esc(p.name)} (เหลือ ${C.fmtInt(p.stock)})</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block font-bold text-slate-600 mb-1">จำนวนบรรจุภัณฑ์ที่ใช้</label>
                <input id="bom-pkg-qty" type="number" min="0" value="3" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              </div>
              <div class="col-span-2">
                <label class="block font-bold text-slate-600 mb-1">3. สินค้าปลายทางที่จะบวกสต็อก</label>
                <select id="bom-dst-grade" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                  ${grades.map(g => `<option value="${C.esc(g.id)}">${C.esc(g.name)} (${g.vatCategory === 'vatable' ? 'VAT' : 'ยกเว้น VAT'})</option>`).join('')}
                </select>
              </div>
            </div>
            <button type="button" onclick="EggStock.submitRepackBOM()" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 rounded-xl font-extrabold text-xs shadow">⚙️ แปลงสต็อกตามสูตร BOM</button>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'packaging') {
      const pkgs = getPackagingList();
      const pt = (C.state.packaging && C.state.packaging.plastic_tray) || { totalOwned: 0, inStock: 0, onTruck: 0, withCustomers: 0, damaged: 0 };
      const consumables = pkgs.filter(p => p.type !== 'reusable');
      bodyHtml = `
        <div class="space-y-4">
          <!-- Reusable Plastic Tray Pool -->
          <div class="bg-white rounded-3xl border border-teal-200 p-4 shadow-sm space-y-3">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <div>
                <h3 class="font-extrabold text-sm text-teal-900">♻️ ทะเบียนแผงพลาสติกหมุนเวียนทั้งระบบ (Tray Pool)</h3>
                <p class="text-[11px] text-slate-500">ติดตามแผงทุกใบ ป้องกันแผงหายระหว่างคลัง–รถสายส่ง–ลูกค้า</p>
              </div>
              <div class="flex gap-1.5 text-xs">
                <button type="button" onclick="EggStock.managePlasticTrays('buy')" class="px-3 py-1.5 rounded-full bg-teal-600 text-white font-bold">+ ซื้อแผงเพิ่ม</button>
                <button type="button" onclick="EggStock.managePlasticTrays('damage')" class="px-3 py-1.5 rounded-full bg-rose-100 text-rose-700 font-bold">💔 แจ้งแผงแตก</button>
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-center">
              <div class="bg-slate-50 border rounded-2xl p-3"><div class="text-[11px] text-slate-500">แผงทั้งหมด</div><div class="text-xl font-extrabold text-slate-900">${C.fmtInt(pt.totalOwned)}</div></div>
              <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3"><div class="text-[11px] text-emerald-700">อยู่คลังฟาร์ม</div><div class="text-xl font-extrabold text-emerald-700">${C.fmtInt(pt.inStock)}</div></div>
              <div class="bg-sky-50 border border-sky-200 rounded-2xl p-3"><div class="text-[11px] text-sky-700">อยู่บนรถสายส่ง</div><div class="text-xl font-extrabold text-sky-700">${C.fmtInt(pt.onTruck)}</div></div>
              <div class="bg-amber-50 border border-amber-200 rounded-2xl p-3"><div class="text-[11px] text-amber-800">อยู่กับลูกค้า</div><div class="text-xl font-extrabold text-amber-700">${C.fmtInt(pt.withCustomers)}</div></div>
              <div class="bg-rose-50 border border-rose-200 rounded-2xl p-3 col-span-2 sm:col-span-1"><div class="text-[11px] text-rose-700">แตกชำรุดสะสม</div><div class="text-xl font-extrabold text-rose-700">${C.fmtInt(pt.damaged)}</div></div>
            </div>
          </div>

          <!-- Consumable Packaging -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-slate-900">📦 คลังวัสดุสิ้นเปลือง (แผงกระดาษ / กล่องแพ็ก / ถุงหิ้ว)</h3>
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              <input id="pkg-name" type="text" placeholder="ชื่อวัสดุ เช่น แผงกระดาษ" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              <input id="pkg-qty" type="number" min="1" placeholder="จำนวนรับเข้า" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              <input id="pkg-cost" type="number" step="0.1" placeholder="ทุน/ชิ้น (บ.)" class="px-3 py-2 border rounded-xl bg-slate-50">
              <select id="pkg-wallet" class="px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="shopCash">💵 เงินสด</option>
                <option value="bankTransfer">📱 โอน</option>
              </select>
            </div>
            <div class="flex flex-wrap justify-between items-center gap-2 text-xs">
              <label class="flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                <input id="pkg-record-exp" type="checkbox" checked class="w-4 h-4 accent-amber-600"> ลงเป็นรายจ่ายซื้อบรรจุภัณฑ์ในบัญชีอัตโนมัติ
              </label>
              <button type="button" onclick="EggStock.addOrRestockPackaging()" class="px-5 py-2 rounded-xl bg-slate-900 text-amber-300 font-extrabold">+ รับเข้าบรรจุภัณฑ์</button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
              ${consumables.map(p => `
                <div class="bg-slate-50 border rounded-2xl p-3 flex justify-between items-center text-xs">
                  <div>
                    <div class="font-extrabold text-slate-800">${C.esc(p.name)}</div>
                    <div class="text-[11px] text-slate-500">ทุน ${C.fmtMoney(p.unitCost)} บ./ชิ้น</div>
                  </div>
                  <div class="text-right">
                    <div class="text-base font-extrabold ${C.num(p.stock) < 50 ? 'text-rose-600' : 'text-slate-900'}">${C.fmtInt(p.stock)}</div>
                    <div class="text-[10px] text-slate-400">ชิ้นคงเหลือ</div>
                  </div>
                </div>
              `).join('') || '<div class="col-span-full text-center text-xs text-slate-400 py-4">ยังไม่มีรายการบรรจุภัณฑ์</div>'}
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'claims') {
      const claims = getClaimsList();
      const customers = getCustomersList();
      bodyHtml = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-slate-900">🔄 บันทึกเคลมไข่เสีย / ออกใบลดหนี้ (Credit Note)</h3>
            <div class="space-y-2.5 text-xs">
              <select id="clm-customer" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="">-- เลือกลูกค้าประจำ (บังคับหากออกใบลดหนี้) --</option>
                ${customers.map(c => `<option value="${C.esc(c.phone)}">${C.esc(c.name)} (${C.esc(c.phone)}) • ค้าง ${C.fmtMoney(c.creditBalance)}฿</option>`).join('')}
              </select>
              <div class="grid grid-cols-2 gap-2">
                <input id="clm-cust-name" type="text" placeholder="ชื่อลูกค้า (กรณีขาจร)" class="px-3 py-2 border rounded-xl bg-slate-50">
                <input id="clm-order-ref" type="text" placeholder="เลขที่บิลอ้างอิง" class="px-3 py-2 border rounded-xl bg-slate-50 font-mono">
              </div>
              <div class="grid grid-cols-2 gap-2">
                <select id="clm-grade" class="px-3 py-2 border rounded-xl bg-white font-bold">
                  ${grades.map(g => `<option value="${C.esc(g.id)}">${C.esc(g.name)}</option>`).join('')}
                </select>
                <input id="clm-eggs" type="number" min="1" placeholder="จำนวนเคลม (ฟอง) *" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              </div>
              <select id="clm-resolution" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="replace_free">🥚 ส่งเปลี่ยนไข่ฟรี (ตัดสต็อกเพิ่ม + ลงขาดทุน)</option>
                <option value="credit_note">📑 ออกใบลดหนี้หักยอดบิลเชื่อ (Credit Note)</option>
                <option value="refund_cash">💵 คืนเงินสดจากลิ้นชัก</option>
                <option value="refund_bank">📱 โอนเงินคืนลูกค้า</option>
              </select>
              <input id="clm-amount" type="number" step="0.5" placeholder="ยอดเงินคืน / ยอดลดหนี้ (บาท)" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold text-rose-700">
              <input id="clm-reason" type="text" placeholder="สาเหตุ เช่น แตกจากขนส่ง, ไข่เสีย 5 ฟอง" class="w-full px-3 py-2 border rounded-xl bg-slate-50">
              <button type="button" onclick="EggStock.submitEggClaim()" class="w-full bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl font-extrabold shadow">✅ บันทึกการเคลม</button>
            </div>
          </div>

          <div class="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
            <h3 class="font-extrabold text-sm text-slate-900">📋 ประวัติการเคลม & ใบลดหนี้ล่าสุด (${claims.length})</h3>
            <div class="space-y-2 max-h-[460px] overflow-y-auto">
              ${claims.length === 0
                ? `<div class="text-center text-xs text-slate-400 py-8">ยังไม่มีรายการเคลมไข่</div>`
                : claims.slice(0, 25).map(cl => {
                  const resLbl = { replace_free: '🥚 เปลี่ยนไข่ฟรี', credit_note: '📑 ใบลดหนี้ AR', refund_cash: '💵 คืนเงินสด', refund_bank: '📱 โอนเงินคืน' }[cl.resolution] || cl.resolution;
                  return `
                    <div class="bg-slate-50 border rounded-2xl p-3 text-xs flex justify-between items-start gap-2">
                      <div>
                        <div class="font-extrabold text-slate-900">#${C.esc(cl.claimCode)} • ${C.esc(cl.customerName)}</div>
                        <div class="text-slate-600">${C.esc(cl.gradeName)} ×${C.fmtInt(cl.eggsCount)} ฟอง • ${resLbl}</div>
                        <div class="text-[11px] text-slate-400">${C.esc(cl.date)} • เหตุผล: ${C.esc(cl.reason)}</div>
                      </div>
                      <strong class="text-rose-700 shrink-0">-${C.fmtMoney(cl.amount)} ฿</strong>
                    </div>
                  `;
                }).join('')}
            </div>
          </div>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="space-y-4">
        <div class="flex gap-1.5 overflow-x-auto pb-1">
          ${subTabs.map(([id, label]) => `
            <button type="button" onclick="EggStock.setSubTab('${id}')" class="px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition ${activeSubTab === id ? 'bg-slate-900 text-amber-300 shadow' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'}">${label}</button>
          `).join('')}
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  // Allow Esc key to dismiss grade edit modal cleanly
  if (typeof global.addEventListener === 'function') {
    global.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && editingGradeId) closeEditGradeModal();
    });
  }

  global.EggStock = {
    renderStock,
    setSubTab,
    saveAllDailyPrices,
    addNewGradeProduct,
    openEditGradeModal,
    closeEditGradeModal,
    submitEditGrade,
    deleteEditingGrade,
    deleteGradeProduct,
    manualAdjustStock,
    submitBreakageOrDowngrade,
    printLotQRLabel,
    submitExternalPurchase,
    submitRepackBOM,
    addOrRestockPackaging,
    managePlasticTrays,
    submitEggClaim,
    adjustConsumablePackaging
  };
})(window);