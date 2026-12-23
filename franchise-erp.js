/* ============================================================================
 * SAPSONG HUB — B2B Franchise Advanced Warehouse (WMS) & Accounting/Tax (v103)
 * File: franchise-erp.js
 * Mounted inside franchise-admin.html tabs #view-wms & #view-acct
 *
 * Warehouse (WMS):
 *  - Inventory Dashboard, Reorder Alerts & FEFO Expiry Warnings (<=30d / expired)
 *  - Goods Receive with Lot/Batch, Expiry Date, Weighted Average Cost & Auto Expense/VAT
 *  - Stock Out / Wastage / Manual Adjustment with Stock Card Audit Trail
 *  - Cycle Count / Stocktake with real-time variance & 1-click reconciliation
 *  - Suppliers Master, Purchase Orders (PO), Printable PO & 1-Click Receive PO
 *
 * Accounting & Thai Tax:
 *  - Profit & Loss (P&L) with COGS, Gross Margin %, Operating Expenses & Net Profit
 *  - VAT 7% (ภ.พ.30) Output/Input VAT report, Inclusive/Exclusive modes, CSV Export
 *  - Printable Full Tax Invoice (ใบกำกับภาษีเต็มรูป / ใบส่งของ) via @media print
 *  - Operating Expenses & Input VAT Ledger
 *  - Withholding Tax (ภ.ง.ด.3 / ภ.ง.ด.53) + Printable 50 ทวิ Certificate
 *  - Income Tax Estimator (SMEs Corporate ภ.ง.ด.50 & Personal ภ.ง.ด.90/94) + Tax Calendar
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.FranchiseERP) return;

  const C = global.FranchiseCore;
  if (!C) {
    console.error('[FranchiseERP] FranchiseCore must be loaded before franchise-erp.js');
    return;
  }

  let rootRef = null;
  let bound = false;
  let activeWmsTab = 'overview';  // 'overview' | 'receive' | 'adjust' | 'stocktake' | 'card'
  let activeAcctTab = 'pnl';      // 'pnl' | 'vat' | 'expenses' | 'wht' | 'tax'
  let acctPeriod = 'month';       // 'month' | 'quarter' | 'year' | 'all'
  let acctSelectedYM = '';        // YYYY-MM
  let cardFilterProd = 'ALL';
  let cardFilterType = 'ALL';
  let poDraftItems = [];          // [{ productId, name, unit, qty, unitCost }]
  let isBusy = false;

  const data = {
    config: {},
    products: {},
    orders: {},
    branches: {},
    lots: {},
    movements: {},
    suppliers: {},
    pos: {},
    stocktakes: {},
    taxConfig: {
      entityType: 'company', // 'company' | 'individual'
      taxName: '',
      taxId: '',
      branchNo: 'สำนักงานใหญ่',
      taxAddress: '',
      vatRegistered: false,
      vatMode: 'included',   // 'included' | 'excluded'
      personalDeductions: 60000,
      expenseMethod: 'actual' // 'actual' | 'flat60'
    },
    expenses: {},
    wht: {}
  };

  function todayYMD() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  function currentYM() { return todayYMD().slice(0, 7); }
  acctSelectedYM = currentYM();

  function r2(n) { return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100; }
  function num(v, d) { const n = Number(v); return Number.isFinite(n) ? n : (d || 0); }

  function daysUntil(ymd) {
    if (!ymd) return null;
    const parts = String(ymd).split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    const target = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
    const now = new Date(); now.setHours(0, 0, 0, 0);
    return Math.floor((target.getTime() - now.getTime()) / 86400000);
  }

  function inAcctPeriod(tsOrYmd) {
    if (acctPeriod === 'all') return true;
    let d;
    if (typeof tsOrYmd === 'string' && /^\d{4}-\d{2}-\d{2}/.test(tsOrYmd)) {
      const p = tsOrYmd.slice(0, 10).split('-').map(Number);
      d = new Date(p[0], p[1] - 1, p[2]);
    } else {
      d = new Date(Number(tsOrYmd || 0));
    }
    if (isNaN(d.getTime())) return false;
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const refYM = acctSelectedYM || currentYM();
    const [ry, rm] = refYM.split('-').map(Number);
    if (acctPeriod === 'month') return ym === refYM;
    if (acctPeriod === 'quarter') {
      const rq = Math.floor((rm - 1) / 3);
      const dq = Math.floor(d.getMonth() / 3);
      return d.getFullYear() === ry && dq === rq;
    }
    if (acctPeriod === 'year') return d.getFullYear() === ry;
    return true;
  }

  function getProductsList() {
    return Object.entries(data.products || {})
      .map(([id, p]) => p ? Object.assign({ _id: id }, p) : null)
      .filter(p => p && p.name)
      .sort((a, b) => String(a.category || '').localeCompare(String(b.category || '')) || String(a.name).localeCompare(String(b.name), 'th'));
  }

  function getActiveLots() {
    return Object.entries(data.lots || {})
      .map(([key, l]) => l ? Object.assign({ _key: key }, l) : null)
      .filter(l => l && num(l.remainingQty) > 0)
      .sort((a, b) => {
        const ea = a.expiryDate || '9999-12-31';
        const eb = b.expiryDate || '9999-12-31';
        return ea.localeCompare(eb) || num(a.createdAt) - num(b.createdAt);
      });
  }

  function getMovementsList() {
    return Object.entries(data.movements || {})
      .map(([key, m]) => m ? Object.assign({ _key: key }, m) : null)
      .filter(Boolean)
      .sort((a, b) => num(b.createdAt) - num(a.createdAt));
  }

  function getSuppliersList() {
    return Object.entries(data.suppliers || {})
      .map(([key, s]) => s ? Object.assign({ _key: key }, s) : null)
      .filter(s => s && s.name)
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'th'));
  }

  function getPOsList() {
    return Object.entries(data.pos || {})
      .map(([key, po]) => po ? Object.assign({ _key: key }, po) : null)
      .filter(Boolean)
      .sort((a, b) => num(b.createdAt) - num(a.createdAt));
  }

  function getExpensesList() {
    return Object.entries(data.expenses || {})
      .map(([key, e]) => e ? Object.assign({ _key: key }, e) : null)
      .filter(Boolean)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || num(b.createdAt) - num(a.createdAt));
  }

  function getWhtList() {
    return Object.entries(data.wht || {})
      .map(([key, w]) => w ? Object.assign({ _key: key }, w) : null)
      .filter(Boolean)
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || num(b.createdAt) - num(a.createdAt));
  }

  // ================= Print Styles & Modal (Zero document.write) =================
  function ensurePrintModal() {
    if (!document.getElementById('erp-print-style')) {
      const st = document.createElement('style');
      st.id = 'erp-print-style';
      st.textContent = `
        @media print {
          body.erp-printing > *:not(#erp-print-modal) { display: none !important; }
          body.erp-printing #erp-print-modal { position: static !important; background: #fff !important; padding: 0 !important; display: block !important; }
          body.erp-printing #erp-print-sheet { box-shadow: none !important; border: none !important; max-width: 100% !important; margin: 0 auto !important; padding: 8mm !important; }
          body.erp-printing .erp-no-print { display: none !important; }
        }
      `;
      document.head.appendChild(st);
    }
    let modal = document.getElementById('erp-print-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'erp-print-modal';
      modal.className = 'hidden fixed inset-0 z-[130000] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4';
      modal.innerHTML = `
        <div id="erp-print-sheet" class="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl max-h-[92vh] overflow-y-auto space-y-4 text-xs text-[#111111]" onclick="event.stopPropagation()">
          <div id="erp-print-body"></div>
          <div class="erp-no-print flex gap-2 pt-3 border-t border-black/10">
            <button type="button" onclick="FranchiseERP.doPrintModal()" class="flex-1 py-2.5 rounded-full bg-[#111111] text-white font-extrabold">🖨️ พิมพ์ / บันทึก PDF</button>
            <button type="button" onclick="document.getElementById('erp-print-modal').classList.add('hidden')" class="px-5 py-2.5 rounded-full bg-[#F7F7F5] font-bold">ปิด</button>
          </div>
        </div>
      `;
      modal.addEventListener('click', () => modal.classList.add('hidden'));
      document.body.appendChild(modal);
    }
    return modal;
  }

  function openPrintModal(html) {
    const modal = ensurePrintModal();
    document.getElementById('erp-print-body').innerHTML = html;
    modal.classList.remove('hidden');
  }

  function doPrintModal() {
    document.body.classList.add('erp-printing');
    global.print();
    setTimeout(() => document.body.classList.remove('erp-printing'), 400);
  }

  // ================= Sync & Bind =================
  function syncCoreData(snapshot) {
    if (!snapshot) return;
    if (snapshot.config) data.config = snapshot.config;
    if (snapshot.products) data.products = snapshot.products;
    if (snapshot.orders) data.orders = snapshot.orders;
    if (snapshot.branches) data.branches = snapshot.branches;
    renderVisibleViews();
  }

  function bind(ref) {
    if (!ref || bound) return;
    rootRef = ref;
    bound = true;

    rootRef.child('warehouse/lots').on('value', s => { data.lots = s.val() || {}; renderVisibleViews(); });
    rootRef.child('warehouse/movements').limitToLast(400).on('value', s => { data.movements = s.val() || {}; renderVisibleViews(); });
    rootRef.child('warehouse/suppliers').on('value', s => { data.suppliers = s.val() || {}; renderVisibleViews(); });
    rootRef.child('warehouse/pos').limitToLast(150).on('value', s => { data.pos = s.val() || {}; renderVisibleViews(); });
    rootRef.child('warehouse/stocktakes').limitToLast(40).on('value', s => { data.stocktakes = s.val() || {}; renderVisibleViews(); });
    rootRef.child('_accounting/taxConfig').on('value', s => {
      data.taxConfig = Object.assign({}, data.taxConfig, s.val() || {});
      renderVisibleViews();
    });
    rootRef.child('_accounting/expenses').on('value', s => { data.expenses = s.val() || {}; renderVisibleViews(); });
    rootRef.child('_accounting/wht').on('value', s => { data.wht = s.val() || {}; renderVisibleViews(); });
  }

  function renderVisibleViews() {
    const wmsSec = document.getElementById('view-wms');
    if (wmsSec && !wmsSec.classList.contains('hidden')) renderWMS();
    const acctSec = document.getElementById('view-acct');
    if (acctSec && !acctSec.classList.contains('hidden')) renderAccounting();
  }

  // ================= Core Stock & Ledger Operations =================
  async function recordMovement(entry) {
    if (!rootRef) return;
    await rootRef.child('warehouse/movements').push(Object.assign({
      date: todayYMD(),
      createdAt: Date.now()
    }, entry));
  }

  async function deductLotsFEFO(productId, qtyToDeduct) {
    if (!rootRef || qtyToDeduct <= 0) return;
    let rem = num(qtyToDeduct, 0);
    const lots = getActiveLots().filter(l => l.productId === productId);
    const updates = {};
    for (const lot of lots) {
      if (rem <= 0) break;
      const avail = num(lot.remainingQty, 0);
      const take = Math.min(avail, rem);
      updates[`warehouse/lots/${lot._key}/remainingQty`] = r2(avail - take);
      rem = r2(rem - take);
    }
    if (Object.keys(updates).length > 0) await rootRef.update(updates);
  }

  async function submitReceiveStock() {
    if (!rootRef || isBusy) return;
    const productId = (document.getElementById('wms-rcv-prod') || {}).value || '';
    const supplier = String((document.getElementById('wms-rcv-sup') || {}).value || '').trim() || 'ไม่ระบุผู้ขาย';
    const lotNo = String((document.getElementById('wms-rcv-lot') || {}).value || '').trim() || C.generateOrderNo('LOT');
    const expiryDate = String((document.getElementById('wms-rcv-exp') || {}).value || '').trim();
    const qty = num((document.getElementById('wms-rcv-qty') || {}).value, 0);
    const unitCost = num((document.getElementById('wms-rcv-cost') || {}).value, 0);
    const invoiceNo = String((document.getElementById('wms-rcv-inv') || {}).value || '').trim();
    const postExp = Boolean((document.getElementById('wms-rcv-post-exp') || {}).checked);
    const hasVat = Boolean((document.getElementById('wms-rcv-vat') || {}).checked);
    const note = String((document.getElementById('wms-rcv-note') || {}).value || '').trim();

    if (!productId || qty <= 0) return C.toast('กรุณาเลือกสินค้าและระบุจำนวนรับเข้า (>0) ครับ', 'warn');
    const prod = data.products[productId];
    if (!prod) return C.toast('ไม่พบสินค้านี้ในคลัง', 'err');

    isBusy = true;
    try {
      const oldStock = Math.max(0, num(prod.stock, 0));
      const oldCost = Math.max(0, num(prod.costPrice, 0));
      const nextStock = r2(oldStock + qty);
      // Weighted Average Cost
      const nextCost = (unitCost > 0 && nextStock > 0)
        ? r2(((oldStock * oldCost) + (qty * unitCost)) / nextStock)
        : oldCost;

      await rootRef.child(`products/${productId}`).update({
        stock: nextStock,
        costPrice: nextCost,
        updatedAt: Date.now()
      });

      await rootRef.child('warehouse/lots').push({
        productId,
        productName: prod.name,
        sku: prod.sku || '',
        unit: prod.unit || 'ชิ้น',
        lotNo,
        supplier,
        expiryDate,
        initialQty: qty,
        remainingQty: qty,
        unitCost: unitCost || oldCost,
        invoiceNo,
        receivedDate: todayYMD(),
        createdAt: Date.now()
      });

      await recordMovement({
        type: 'in',
        productId,
        productName: prod.name,
        sku: prod.sku || '',
        unit: prod.unit || 'ชิ้น',
        qtyDelta: qty,
        beforeQty: oldStock,
        afterQty: nextStock,
        unitCost: unitCost || oldCost,
        refNo: invoiceNo || lotNo,
        note: `รับเข้าจาก ${supplier}${expiryDate ? ` (หมดอายุ ${expiryDate})` : ''}${note ? ' • ' + note : ''}`
      });

      const totalPurchase = r2(qty * (unitCost || oldCost));
      if (postExp && totalPurchase > 0) {
        const vatAmt = hasVat ? r2(totalPurchase * 7 / 107) : 0;
        await rootRef.child('_accounting/expenses').push({
          date: todayYMD(),
          category: 'ซื้อสินค้าเข้าคลัง (COGS)',
          desc: `รับเข้า ${prod.name} ×${qty} ${prod.unit || ''} (${supplier})`,
          vendor: supplier,
          invoiceNo: invoiceNo || lotNo,
          amount: totalPurchase,
          hasVat,
          vatAmount: vatAmt,
          payMethod: 'transfer',
          createdAt: Date.now()
        });
      }

      C.toast(`✅ รับเข้า "${prod.name}" +${C.fmt(qty)} ${prod.unit || ''} เรียบร้อย (ต้นทุนเฉลี่ย ฿${C.fmt(nextCost)})`, 'ok');
      renderWMS();
    } catch (err) {
      C.toast('รับสินค้าไม่สำเร็จ: ' + (err.message || err), 'err');
    } finally {
      isBusy = false;
    }
  }

  async function submitStockAdjust() {
    if (!rootRef || isBusy) return;
    const productId = (document.getElementById('wms-adj-prod') || {}).value || '';
    const mode = (document.getElementById('wms-adj-mode') || {}).value || 'out'; // 'out' | 'waste' | 'in'
    const qty = num((document.getElementById('wms-adj-qty') || {}).value, 0);
    const reason = String((document.getElementById('wms-adj-reason') || {}).value || '').trim();
    const postLoss = Boolean((document.getElementById('wms-adj-loss') || {}).checked);

    if (!productId || qty <= 0) return C.toast('กรุณาเลือกสินค้าและระบุจำนวนครับ', 'warn');
    const prod = data.products[productId];
    if (!prod) return C.toast('ไม่พบสินค้านี้', 'err');

    const oldStock = Math.max(0, num(prod.stock, 0));
    const delta = mode === 'in' ? qty : -qty;
    const nextStock = Math.max(0, r2(oldStock + delta));

    isBusy = true;
    try {
      await rootRef.child(`products/${productId}`).update({ stock: nextStock, updatedAt: Date.now() });
      if (delta < 0) await deductLotsFEFO(productId, qty);

      await recordMovement({
        type: mode === 'waste' ? 'waste' : (mode === 'in' ? 'adjust_in' : 'out'),
        productId,
        productName: prod.name,
        sku: prod.sku || '',
        unit: prod.unit || 'ชิ้น',
        qtyDelta: delta,
        beforeQty: oldStock,
        afterQty: nextStock,
        unitCost: num(prod.costPrice, 0),
        refNo: C.generateOrderNo('ADJ'),
        note: reason || (mode === 'waste' ? 'ตัดของเสีย/หมดอายุ' : (mode === 'in' ? 'ปรับเพิ่มสต็อก' : 'เบิกจ่ายออกจากคลัง'))
      });

      const lossVal = r2(qty * num(prod.costPrice, 0));
      if (mode === 'waste' && postLoss && lossVal > 0) {
        await rootRef.child('_accounting/expenses').push({
          date: todayYMD(),
          category: 'สินค้าชำรุด / หมดอายุ (Wastage)',
          desc: `ตัดของเสีย ${prod.name} ×${qty} ${prod.unit || ''} (${reason || '-'})`,
          vendor: 'คลังกลาง',
          invoiceNo: '',
          amount: lossVal,
          hasVat: false,
          vatAmount: 0,
          payMethod: 'none',
          createdAt: Date.now()
        });
      }

      C.toast(`✅ ปรับยอดสต็อก "${prod.name}" (${delta > 0 ? '+' : ''}${C.fmt(delta)}) เรียบร้อย`, 'ok');
      renderWMS();
    } catch (err) {
      C.toast('ปรับยอดไม่สำเร็จ: ' + (err.message || err), 'err');
    } finally {
      isBusy = false;
    }
  }

  async function writeOffLot(lotKey) {
    if (!rootRef || isBusy) return;
    const lot = data.lots[lotKey];
    if (!lot) return;
    const qty = num(lot.remainingQty, 0);
    if (qty <= 0) return;
    if (!confirm(`ยืนยันตัดทิ้งล็อต #${lot.lotNo} (${lot.productName} คงเหลือ ${C.fmt(qty)} ${lot.unit || ''}) เป็นของเสีย/หมดอายุ?`)) return;

    isBusy = true;
    try {
      const prod = data.products[lot.productId];
      const oldStock = prod ? Math.max(0, num(prod.stock, 0)) : 0;
      const nextStock = Math.max(0, r2(oldStock - qty));
      if (prod) await rootRef.child(`products/${lot.productId}`).update({ stock: nextStock, updatedAt: Date.now() });
      await rootRef.child(`warehouse/lots/${lotKey}/remainingQty`).set(0);
      await recordMovement({
        type: 'waste',
        productId: lot.productId,
        productName: lot.productName,
        sku: lot.sku || '',
        unit: lot.unit || 'ชิ้น',
        qtyDelta: -qty,
        beforeQty: oldStock,
        afterQty: nextStock,
        unitCost: num(lot.unitCost, prod ? prod.costPrice : 0),
        refNo: lot.lotNo || lotKey.slice(-6),
        note: `ตัดทิ้งล็อตหมดอายุ/เสียหาย (${lot.expiryDate || '-'})`
      });
      C.toast(`🗑️ ตัดทิ้งล็อต #${lot.lotNo} เรียบร้อย`, 'ok');
      renderWMS();
    } catch (err) {
      C.toast('ดำเนินการไม่สำเร็จ: ' + (err.message || err), 'err');
    } finally {
      isBusy = false;
    }
  }

  async function applyStocktake() {
    if (!rootRef || isBusy) return;
    const inputs = Array.from(document.querySelectorAll('[data-st-prod]'));
    const diffs = [];
    inputs.forEach(inp => {
      const pid = inp.getAttribute('data-st-prod');
      const raw = String(inp.value || '').trim();
      if (!pid || raw === '') return;
      const counted = Math.max(0, num(raw, 0));
      const p = data.products[pid];
      if (!p) return;
      const sysQty = Math.max(0, num(p.stock, 0));
      const delta = r2(counted - sysQty);
      if (Math.abs(delta) > 0.0001) {
        diffs.push({
          productId: pid, name: p.name, sku: p.sku || '', unit: p.unit || 'ชิ้น',
          sysQty, counted, delta, unitCost: num(p.costPrice, 0), diffValue: r2(delta * num(p.costPrice, 0))
        });
      }
    });
    if (!diffs.length) return C.toast('ไม่มีรายการที่มีผลต่างจากยอดระบบครับ', 'info');
    if (!confirm(`พบสินค้าที่ยอดนับจริงต่างจากระบบ ${diffs.length} รายการ\nยืนยันปรับยอดสต็อกทั้งหมดตามผลตรวจนับจริง?`)) return;

    isBusy = true;
    try {
      const stCode = C.generateOrderNo('STK');
      for (const d of diffs) {
        await rootRef.child(`products/${d.productId}`).update({ stock: d.counted, updatedAt: Date.now() });
        if (d.delta < 0) await deductLotsFEFO(d.productId, Math.abs(d.delta));
        await recordMovement({
          type: 'stocktake',
          productId: d.productId,
          productName: d.name,
          sku: d.sku,
          unit: d.unit,
          qtyDelta: d.delta,
          beforeQty: d.sysQty,
          afterQty: d.counted,
          unitCost: d.unitCost,
          refNo: stCode,
          note: `ตรวจนับสต็อกจริง (ระบบ ${d.sysQty} → นับได้ ${d.counted})`
        });
      }
      await rootRef.child('warehouse/stocktakes').push({
        code: stCode,
        date: todayYMD(),
        itemCount: diffs.length,
        netDiffValue: r2(diffs.reduce((s, d) => s + d.diffValue, 0)),
        items: diffs,
        createdAt: Date.now()
      });
      C.toast(`✅ ปรับยอดตามผลตรวจนับ #${stCode} (${diffs.length} รายการ) เรียบร้อย`, 'ok');
      renderWMS();
    } catch (err) {
      C.toast('บันทึกตรวจนับไม่สำเร็จ: ' + (err.message || err), 'err');
    } finally {
      isBusy = false;
    }
  }

  async function saveSupplier() {
    if (!rootRef || isBusy) return;
    const name = String((document.getElementById('sup-name') || {}).value || '').trim();
    const phone = String((document.getElementById('sup-phone') || {}).value || '').trim();
    const taxId = String((document.getElementById('sup-taxid') || {}).value || '').trim();
    const contact = String((document.getElementById('sup-contact') || {}).value || '').trim();
    if (!name) return C.toast('กรุณากรอกชื่อผู้จำหน่าย/โรงงานครับ', 'warn');
    isBusy = true;
    try {
      await rootRef.child('warehouse/suppliers').push({ name, phone, taxId, contact, createdAt: Date.now() });
      C.toast(`✅ เพิ่มผู้จำหน่าย "${name}" เรียบร้อย`, 'ok');
      renderWMS();
    } finally { isBusy = false; }
  }

  async function deleteSupplier(key) {
    if (!rootRef || !key || !confirm('ยืนยันลบรายชื่อผู้จำหน่ายนี้?')) return;
    await rootRef.child(`warehouse/suppliers/${key}`).remove();
    C.toast('ลบผู้จำหน่ายแล้ว', 'info');
  }

  function addPoDraftItem() {
    const pid = (document.getElementById('po-prod') || {}).value || '';
    const qty = num((document.getElementById('po-qty') || {}).value, 0);
    const cost = num((document.getElementById('po-cost') || {}).value, 0);
    const p = data.products[pid];
    if (!p || qty <= 0) return C.toast('กรุณาเลือกสินค้าและจำนวนสั่งซื้อครับ', 'warn');
    const unitCost = cost > 0 ? cost : num(p.costPrice, 0);
    poDraftItems.push({ productId: pid, name: p.name, sku: p.sku || '', unit: p.unit || 'ชิ้น', qty, unitCost, lineTotal: r2(qty * unitCost) });
    renderWMS();
  }

  function removePoDraftItem(idx) {
    poDraftItems.splice(idx, 1);
    renderWMS();
  }

  async function createPurchaseOrder() {
    if (!rootRef || isBusy) return;
    const supplier = String((document.getElementById('po-sup') || {}).value || '').trim();
    const note = String((document.getElementById('po-note') || {}).value || '').trim();
    if (!supplier || !poDraftItems.length) return C.toast('กรุณาเลือกผู้จำหน่ายและเพิ่มรายการสินค้าอย่างน้อย 1 รายการครับ', 'warn');
    isBusy = true;
    try {
      const poNo = C.generateOrderNo('PO');
      const totalAmount = r2(poDraftItems.reduce((s, it) => s + num(it.lineTotal), 0));
      await rootRef.child('warehouse/pos').push({
        poNo, date: todayYMD(), supplier, note, items: poDraftItems.slice(), totalAmount, status: 'ordered', createdAt: Date.now()
      });
      poDraftItems = [];
      C.toast(`✅ สร้างใบสั่งซื้อ #${poNo} เรียบร้อย`, 'ok');
      renderWMS();
    } finally { isBusy = false; }
  }

  async function receivePOToStock(poKey) {
    if (!rootRef || isBusy) return;
    const po = data.pos[poKey];
    if (!po || po.status === 'received') return;
    if (!confirm(`ยืนยันรับสินค้าทั้งหมดจากใบสั่งซื้อ #${po.poNo} เข้าสต็อกคลังและลงรายจ่ายบัญชี (฿${C.fmt(po.totalAmount)})?`)) return;

    isBusy = true;
    try {
      const items = Array.isArray(po.items) ? po.items : Object.values(po.items || {});
      for (const it of items) {
        const prod = data.products[it.productId];
        if (!prod) continue;
        const oldStock = Math.max(0, num(prod.stock, 0));
        const nextStock = r2(oldStock + num(it.qty));
        const nextCost = (num(it.unitCost) > 0 && nextStock > 0)
          ? r2(((oldStock * num(prod.costPrice)) + (num(it.qty) * num(it.unitCost))) / nextStock)
          : num(prod.costPrice);
        await rootRef.child(`products/${it.productId}`).update({ stock: nextStock, costPrice: nextCost, updatedAt: Date.now() });
        await rootRef.child('warehouse/lots').push({
          productId: it.productId, productName: prod.name, sku: prod.sku || '', unit: prod.unit || 'ชิ้น',
          lotNo: po.poNo, supplier: po.supplier, expiryDate: '', initialQty: it.qty, remainingQty: it.qty,
          unitCost: it.unitCost, invoiceNo: po.poNo, receivedDate: todayYMD(), createdAt: Date.now()
        });
        await recordMovement({
          type: 'in', productId: it.productId, productName: prod.name, sku: prod.sku || '', unit: prod.unit || 'ชิ้น',
          qtyDelta: num(it.qty), beforeQty: oldStock, afterQty: nextStock, unitCost: num(it.unitCost),
          refNo: po.poNo, note: `รับสินค้าตามใบสั่งซื้อ PO จาก ${po.supplier}`
        });
      }
      if (num(po.totalAmount) > 0) {
        await rootRef.child('_accounting/expenses').push({
          date: todayYMD(), category: 'ซื้อสินค้าเข้าคลัง (COGS)',
          desc: `รับสินค้าตามใบสั่งซื้อ #${po.poNo} (${po.supplier})`,
          vendor: po.supplier, invoiceNo: po.poNo, amount: po.totalAmount,
          hasVat: Boolean(data.taxConfig.vatRegistered),
          vatAmount: data.taxConfig.vatRegistered ? r2(po.totalAmount * 7 / 107) : 0,
          payMethod: 'transfer', createdAt: Date.now()
        });
      }
      await rootRef.child(`warehouse/pos/${poKey}`).update({ status: 'received', receivedAt: Date.now() });
      C.toast(`✅ รับสินค้าจาก #${po.poNo} เข้าคลังเรียบร้อย!`, 'ok');
      renderWMS();
    } finally { isBusy = false; }
  }

  function printPO(poKey) {
    const po = data.pos[poKey];
    if (!po) return;
    const tc = data.taxConfig || {};
    const items = Array.isArray(po.items) ? po.items : Object.values(po.items || {});
    openPrintModal(`
      <div class="text-center border-b-2 border-black pb-3">
        <div class="text-lg font-extrabold">${C.esc(tc.taxName || data.config.shopName || 'คลังกลางแฟรนไชส์')}</div>
        ${tc.taxId ? `<div class="text-[11px] text-[#6B7280]">เลขประจำตัวผู้เสียภาษี: ${C.esc(tc.taxId)} (${C.esc(tc.branchNo || 'สำนักงานใหญ่')})</div>` : ''}
        <div class="text-xs text-[#6B7280]">${C.esc(tc.taxAddress || data.config.address || '')}</div>
        <div class="mt-2 inline-block px-4 py-1 rounded-full bg-[#111111] text-white font-extrabold text-xs">ใบสั่งซื้อสินค้า (PURCHASE ORDER)</div>
      </div>
      <div class="grid grid-cols-2 gap-3 my-3 bg-[#F7F7F5] rounded-2xl p-3">
        <div><strong>ผู้จำหน่าย (Supplier):</strong> ${C.esc(po.supplier)}</div>
        <div class="text-right"><strong>เลขที่ PO:</strong> <span class="font-mono">${C.esc(po.poNo)}</span><br><strong>วันที่:</strong> ${C.esc(po.date)}</div>
      </div>
      <table class="w-full border-collapse text-xs">
        <thead><tr class="border-y border-black/20 text-left"><th class="py-2">#</th><th class="py-2">รายการสินค้า</th><th class="py-2 text-right">จำนวน</th><th class="py-2 text-right">ราคา/หน่วย</th><th class="py-2 text-right">รวม (฿)</th></tr></thead>
        <tbody>
          ${items.map((it, idx) => `<tr class="border-b border-black/10"><td class="py-2">${idx + 1}</td><td class="py-2 font-bold">${C.esc(it.name)}</td><td class="py-2 text-right tnum">${C.fmt(it.qty)} ${C.esc(it.unit || '')}</td><td class="py-2 text-right tnum">฿${C.fmt(it.unitCost)}</td><td class="py-2 text-right tnum font-bold">฿${C.fmt(it.lineTotal)}</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="text-right text-base font-extrabold pt-3">ยอดสั่งซื้อรวมสุทธิ: ฿${C.fmt(po.totalAmount)}</div>
      ${po.note ? `<div class="text-[11px] text-[#6B7280] pt-1">หมายเหตุ: ${C.esc(po.note)}</div>` : ''}
      <div class="grid grid-cols-2 gap-8 pt-10 text-center text-[11px] text-[#6B7280]">
        <div>___________________________<br>ผู้จัดทำ / ผู้สั่งซื้อ</div>
        <div>___________________________<br>ผู้อนุมัติ</div>
      </div>
    `);
  }

  function exportStockCardCSV() {
    const list = getMovementsList();
    const rows = [['วันที่เวลา', 'ประเภท', 'สินค้า', 'SKU', 'เปลี่ยนแปลง', 'ก่อน', 'หลัง', 'ต้นทุน/หน่วย', 'อ้างอิง', 'หมายเหตุ']];
    list.forEach(m => rows.push([C.fmtDateTime(m.createdAt), m.type, m.productName, m.sku || '', m.qtyDelta, m.beforeQty, m.afterQty, m.unitCost || 0, m.refNo || '', m.note || '']));
    C.exportCSV(`b2b-stock-card-${todayYMD()}.csv`, rows);
  }

  // ================= Accounting & Thai Tax Calculations =================
  function computeAccountingSummary() {
    const tc = data.taxConfig || {};
    const vatOn = Boolean(tc.vatRegistered);
    const vatIncluded = tc.vatMode !== 'excluded';

    const periodOrders = Object.entries(data.orders || {})
      .map(([key, o]) => o ? Object.assign({ _key: key }, o) : null)
      .filter(o => o && o.status !== 'cancelled' && inAcctPeriod(o.createdAt));

    const paidOrders = periodOrders.filter(o => o.paymentStatus === 'paid');

    let grossSales = 0, salesExVat = 0, outputVat = 0, cogs = 0;
    periodOrders.forEach(o => {
      const amt = num(o.totalAmount, 0);
      grossSales += amt;
      if (vatOn) {
        if (vatIncluded) {
          const v = r2(amt * 7 / 107);
          outputVat += v;
          salesExVat += r2(amt - v);
        } else {
          const v = r2(amt * 0.07);
          outputVat += v;
          salesExVat += amt;
        }
      } else {
        salesExVat += amt;
      }
      const items = Array.isArray(o.items) ? o.items : Object.values(o.items || {});
      items.forEach(it => {
        const p = it && it.productId && data.products[it.productId];
        const unitCost = num(it && it.costPrice, p ? num(p.costPrice, 0) : 0);
        cogs += r2(unitCost * num(it && it.qty, 0));
      });
    });

    const periodExpenses = getExpensesList().filter(e => inAcctPeriod(e.date || e.createdAt));
    let totalExpenses = 0, operatingExpenses = 0, inputVat = 0;
    const expByCat = {};
    periodExpenses.forEach(e => {
      const a = num(e.amount, 0);
      totalExpenses += a;
      const isCogsPurchase = String(e.category || '').includes('COGS');
      if (!isCogsPurchase) operatingExpenses += a;
      if (e.hasVat) inputVat += num(e.vatAmount, r2(a * 7 / 107));
      expByCat[e.category || 'อื่นๆ'] = r2((expByCat[e.category || 'อื่นๆ'] || 0) + a);
    });

    const grossProfit = r2(salesExVat - cogs);
    const netProfit = r2(grossProfit - operatingExpenses);
    const grossMarginPct = salesExVat > 0 ? r2((grossProfit / salesExVat) * 100) : 0;
    const vatPayable = r2(outputVat - inputVat);

    const periodWht = getWhtList().filter(w => inAcctPeriod(w.date || w.createdAt));
    const pnd3Total = r2(periodWht.filter(w => w.formType === 'pnd3').reduce((s, w) => s + num(w.taxAmount), 0));
    const pnd53Total = r2(periodWht.filter(w => w.formType === 'pnd53').reduce((s, w) => s + num(w.taxAmount), 0));

    // Thai Income Tax Estimator
    let estIncomeTax = 0, taxableIncome = 0, taxNote = '';
    if (tc.entityType === 'individual') {
      const expDeduct = tc.expenseMethod === 'flat60' ? r2(salesExVat * 0.6) : r2(cogs + operatingExpenses);
      const personalDed = Math.max(60000, num(tc.personalDeductions, 60000));
      taxableIncome = Math.max(0, r2(salesExVat - expDeduct - personalDed));
      const brackets = [
        [150000, 0], [300000, 0.05], [500000, 0.10], [750000, 0.15],
        [1000000, 0.20], [2000000, 0.25], [5000000, 0.30], [Infinity, 0.35]
      ];
      let prev = 0;
      for (const [cap, rate] of brackets) {
        if (taxableIncome <= prev) break;
        estIncomeTax += (Math.min(taxableIncome, cap) - prev) * rate;
        prev = cap;
      }
      estIncomeTax = r2(estIncomeTax);
      taxNote = `บุคคลธรรมดา (ภ.ง.ด.90/94) • หักค่าใช้จ่าย${tc.expenseMethod === 'flat60' ? 'เหมา 60%' : 'ตามจริง'} + ลดหย่อน ฿${C.fmt(personalDed)}`;
    } else {
      // Thai SMEs Corporate Income Tax (ทุนจดทะเบียน ≤5 ลบ. และรายได้ ≤30 ลบ.)
      taxableIncome = Math.max(0, netProfit);
      if (taxableIncome > 3000000) {
        estIncomeTax = r2((2700000 * 0.15) + ((taxableIncome - 3000000) * 0.20));
      } else if (taxableIncome > 300000) {
        estIncomeTax = r2((taxableIncome - 300000) * 0.15);
      }
      taxNote = 'นิติบุคคล SMEs (ภ.ง.ด.50/51) • 0–300,000 ยกเว้น, 300,001–3 ลบ. (15%), เกิน 3 ลบ. (20%)';
    }

    return {
      periodOrders, paidOrders, periodExpenses, periodWht, expByCat,
      grossSales: r2(grossSales), salesExVat: r2(salesExVat), outputVat: r2(outputVat),
      cogs: r2(cogs), grossProfit, grossMarginPct, operatingExpenses: r2(operatingExpenses),
      totalExpenses: r2(totalExpenses), netProfit, inputVat: r2(inputVat), vatPayable,
      pnd3Total, pnd53Total, taxableIncome, estIncomeTax, taxNote
    };
  }

  async function saveTaxConfig() {
    if (!rootRef || isBusy) return;
    const cfg = {
      entityType: (document.getElementById('tx-entity') || {}).value || 'company',
      taxName: String((document.getElementById('tx-name') || {}).value || '').trim(),
      taxId: String((document.getElementById('tx-id') || {}).value || '').replace(/[^0-9]/g, '').slice(0, 13),
      branchNo: String((document.getElementById('tx-branch') || {}).value || '').trim() || 'สำนักงานใหญ่',
      taxAddress: String((document.getElementById('tx-addr') || {}).value || '').trim(),
      vatRegistered: Boolean((document.getElementById('tx-vat-reg') || {}).checked),
      vatMode: (document.getElementById('tx-vat-mode') || {}).value || 'included',
      personalDeductions: Math.max(0, num((document.getElementById('tx-deduct') || {}).value, 60000)),
      expenseMethod: (document.getElementById('tx-exp-method') || {}).value || 'actual',
      updatedAt: Date.now()
    };
    isBusy = true;
    try {
      await rootRef.child('_accounting/taxConfig').set(cfg);
      C.toast('✅ บันทึกข้อมูลผู้เสียภาษีเรียบร้อย', 'ok');
    } finally { isBusy = false; }
  }

  async function addExpense() {
    if (!rootRef || isBusy) return;
    const date = (document.getElementById('exp-date') || {}).value || todayYMD();
    const category = (document.getElementById('exp-cat') || {}).value || 'อื่นๆ';
    const desc = String((document.getElementById('exp-desc') || {}).value || '').trim();
    const vendor = String((document.getElementById('exp-vendor') || {}).value || '').trim();
    const invoiceNo = String((document.getElementById('exp-inv') || {}).value || '').trim();
    const amount = r2(num((document.getElementById('exp-amt') || {}).value, 0));
    const hasVat = Boolean((document.getElementById('exp-vat') || {}).checked);
    const payMethod = (document.getElementById('exp-pay') || {}).value || 'transfer';
    if (!desc || amount <= 0) return C.toast('กรุณากรอกรายละเอียดและจำนวนเงินรายจ่ายครับ', 'warn');

    isBusy = true;
    try {
      await rootRef.child('_accounting/expenses').push({
        date, category, desc, vendor, invoiceNo, amount, hasVat,
        vatAmount: hasVat ? r2(amount * 7 / 107) : 0, payMethod, createdAt: Date.now()
      });
      C.toast('✅ บันทึกรายจ่ายเรียบร้อย', 'ok');
      renderAccounting();
    } finally { isBusy = false; }
  }

  async function deleteExpense(key) {
    if (!rootRef || !key || !confirm('ยืนยันลบรายการรายจ่ายนี้?')) return;
    await rootRef.child(`_accounting/expenses/${key}`).remove();
    C.toast('ลบรายจ่ายแล้ว', 'info');
  }

  async function addWhtRecord() {
    if (!rootRef || isBusy) return;
    const date = (document.getElementById('wht-date') || {}).value || todayYMD();
    const formType = (document.getElementById('wht-form') || {}).value || 'pnd53';
    const payeeName = String((document.getElementById('wht-name') || {}).value || '').trim();
    const payeeTaxId = String((document.getElementById('wht-taxid') || {}).value || '').replace(/[^0-9]/g, '').slice(0, 13);
    const incomeType = (document.getElementById('wht-type') || {}).value || 'ค่าบริการ';
    const rate = num((document.getElementById('wht-rate') || {}).value, 3);
    const baseAmount = r2(num((document.getElementById('wht-amt') || {}).value, 0));
    if (!payeeName || baseAmount <= 0) return C.toast('กรุณากรอกชื่อผู้รับเงินและยอดเงินก่อนหักภาษีครับ', 'warn');

    const taxAmount = r2(baseAmount * rate / 100);
    const netPaid = r2(baseAmount - taxAmount);
    isBusy = true;
    try {
      await rootRef.child('_accounting/wht').push({
        certNo: C.generateOrderNo('WHT'),
        date, formType, payeeName, payeeTaxId, incomeType, rate, baseAmount, taxAmount, netPaid, createdAt: Date.now()
      });
      C.toast(`✅ บันทึกหัก ณ ที่จ่าย (${rate}% = ฿${C.fmt(taxAmount)}) เรียบร้อย`, 'ok');
      renderAccounting();
    } finally { isBusy = false; }
  }

  async function deleteWht(key) {
    if (!rootRef || !key || !confirm('ยืนยันลบรายการหัก ณ ที่จ่ายนี้?')) return;
    await rootRef.child(`_accounting/wht/${key}`).remove();
    C.toast('ลบรายการหัก ณ ที่จ่ายแล้ว', 'info');
  }

  function printTaxInvoice(orderKey) {
    const o = data.orders[orderKey];
    if (!o) return;
    const tc = data.taxConfig || {};
    const vatOn = Boolean(tc.vatRegistered);
    const total = num(o.totalAmount, 0);
    const vatAmt = vatOn ? (tc.vatMode === 'excluded' ? r2(total * 0.07) : r2(total * 7 / 107)) : 0;
    const beforeVat = vatOn ? (tc.vatMode === 'excluded' ? total : r2(total - vatAmt)) : total;
    const grandTotal = vatOn && tc.vatMode === 'excluded' ? r2(total + vatAmt) : total;
    const items = Array.isArray(o.items) ? o.items : Object.values(o.items || {});

    openPrintModal(`
      <div class="text-center border-b-2 border-black pb-3">
        <div class="text-lg font-extrabold">${C.esc(tc.taxName || data.config.shopName || 'คลังกลางแฟรนไชส์')}</div>
        <div class="text-[11px] text-[#6B7280]">${C.esc(tc.taxAddress || data.config.address || '')}</div>
        ${tc.taxId ? `<div class="text-[11px] font-bold">เลขประจำตัวผู้เสียภาษี: ${C.esc(tc.taxId)} (${C.esc(tc.branchNo || 'สำนักงานใหญ่')})</div>` : ''}
        <div class="mt-2 inline-block px-4 py-1 rounded-full bg-[#111111] text-white font-extrabold text-xs">
          ${vatOn ? 'ใบกำกับภาษี / ใบเสร็จรับเงิน (TAX INVOICE / RECEIPT)' : 'ใบเสร็จรับเงิน / ใบส่งของ (RECEIPT / DELIVERY NOTE)'}
        </div>
      </div>
      <div class="grid grid-cols-2 gap-3 my-3 bg-[#F7F7F5] rounded-2xl p-3 text-xs">
        <div>
          <div><strong>ผู้ซื้อ / สาขา:</strong> ${C.esc(o.branchName)} (${C.esc(o.branchCode || o.branchId)})</div>
          ${o.branchPhone ? `<div><strong>โทร:</strong> ${C.esc(o.branchPhone)}</div>` : ''}
          <div><strong>ที่อยู่:</strong> ${C.esc(o.shippingAddress || '-')}</div>
        </div>
        <div class="text-right">
          <div><strong>เลขที่เอกสาร:</strong> <span class="font-mono font-bold">INV-${C.esc(o.orderNo || orderKey.slice(-6))}</span></div>
          <div><strong>วันที่:</strong> ${C.fmtDateTime(o.createdAt)}</div>
          <div><strong>การชำระเงิน:</strong> โอนพร้อมเพย์</div>
        </div>
      </div>
      <table class="w-full border-collapse text-xs">
        <thead><tr class="border-y border-black/20 text-left"><th class="py-2">#</th><th class="py-2">รายการสินค้า</th><th class="py-2 text-right">จำนวน</th><th class="py-2 text-right">ราคา/หน่วย</th><th class="py-2 text-right">จำนวนเงิน (฿)</th></tr></thead>
        <tbody>
          ${items.map((it, idx) => `<tr class="border-b border-black/10"><td class="py-2">${idx + 1}</td><td class="py-2 font-bold">${C.esc(it.name)}</td><td class="py-2 text-right tnum">${C.fmt(it.qty)} ${C.esc(it.unit || '')}</td><td class="py-2 text-right tnum">฿${C.fmt(it.unitPrice)}</td><td class="py-2 text-right tnum font-bold">฿${C.fmt(it.lineTotal)}</td></tr>`).join('')}
        </tbody>
      </table>
      <div class="ml-auto max-w-xs space-y-1 pt-3 text-xs">
        <div class="flex justify-between"><span>ค่าสินค้า</span><span class="tnum">฿${C.fmt(o.subtotal)}</span></div>
        <div class="flex justify-between"><span>ค่าจัดส่ง</span><span class="tnum">${num(o.shippingFee) > 0 ? '฿' + C.fmt(o.shippingFee) : 'ฟรี'}</span></div>
        ${vatOn ? `
          <div class="flex justify-between border-t border-black/10 pt-1"><span>มูลค่าสินค้าก่อนภาษีมูลค่าเพิ่ม</span><span class="tnum">฿${C.fmt(beforeVat)}</span></div>
          <div class="flex justify-between"><span>ภาษีมูลค่าเพิ่ม (VAT 7%)</span><span class="tnum font-bold">฿${C.fmt(vatAmt)}</span></div>
        ` : ''}
        <div class="flex justify-between text-base font-extrabold border-t-2 border-black pt-1.5"><span>ยอดรวมสุทธิ</span><span class="tnum">฿${C.fmt(grandTotal)}</span></div>
      </div>
      <div class="grid grid-cols-2 gap-8 pt-10 text-center text-[11px] text-[#6B7280]">
        <div>___________________________<br>ผู้รับสินค้า / ผู้จ่ายเงิน</div>
        <div>___________________________<br>ผู้รับเงิน / ผู้อนุมัติ</div>
      </div>
    `);
  }

  function printWht50Tawi(key) {
    const w = data.wht[key];
    if (!w) return;
    const tc = data.taxConfig || {};
    openPrintModal(`
      <div class="text-center border-b-2 border-black pb-3">
        <div class="text-base font-extrabold">หนังสือรับรองการหักภาษี ณ ที่จ่าย (ตามมาตรา 50 ทวิ)</div>
        <div class="text-xs font-bold text-[#6B7280]">แบบยื่น: ${w.formType === 'pnd3' ? 'ภ.ง.ด.3 (บุคคลธรรมดา)' : 'ภ.ง.ด.53 (นิติบุคคล)'} • เลขที่ ${C.esc(w.certNo || key.slice(-6))}</div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 my-3 text-xs">
        <div class="bg-[#F7F7F5] rounded-2xl p-3 space-y-1">
          <div class="font-extrabold">ผู้มีหน้าที่หักภาษี ณ ที่จ่าย</div>
          <div>ชื่อ: <strong>${C.esc(tc.taxName || data.config.shopName || '-')}</strong></div>
          <div>เลขผู้เสียภาษี: <span class="font-mono font-bold">${C.esc(tc.taxId || '-')}</span></div>
          <div>ที่อยู่: ${C.esc(tc.taxAddress || data.config.address || '-')}</div>
        </div>
        <div class="bg-[#F7F7F5] rounded-2xl p-3 space-y-1">
          <div class="font-extrabold">ผู้ถูกหักภาษี ณ ที่จ่าย</div>
          <div>ชื่อ: <strong>${C.esc(w.payeeName)}</strong></div>
          <div>เลขผู้เสียภาษี: <span class="font-mono font-bold">${C.esc(w.payeeTaxId || '-')}</span></div>
          <div>วันที่จ่าย: ${C.esc(w.date)}</div>
        </div>
      </div>
      <table class="w-full border-collapse text-xs">
        <thead><tr class="border-y border-black/20 text-left"><th class="py-2">ประเภทเงินได้พึงประเมิน</th><th class="py-2 text-right">จำนวนเงินที่จ่าย</th><th class="py-2 text-right">อัตรา</th><th class="py-2 text-right">ภาษีที่หักไว้ (฿)</th></tr></thead>
        <tbody>
          <tr class="border-b border-black/10">
            <td class="py-2.5 font-bold">${C.esc(w.incomeType)}</td>
            <td class="py-2.5 text-right tnum">฿${C.fmt(w.baseAmount)}</td>
            <td class="py-2.5 text-right tnum">${C.fmt(w.rate)}%</td>
            <td class="py-2.5 text-right tnum font-extrabold text-rose-700">฿${C.fmt(w.taxAmount)}</td>
          </tr>
        </tbody>
      </table>
      <div class="text-right text-sm font-extrabold pt-3">ยอดจ่ายสุทธิหลังหักภาษี: ฿${C.fmt(w.netPaid)}</div>
      <div class="pt-10 text-right text-[11px] text-[#6B7280]">ลงชื่อ ___________________________ ผู้จ่ายเงิน<br>วันที่ ${C.esc(w.date)}</div>
    `);
  }

  function exportVatReportCSV(kind) {
    const s = computeAccountingSummary();
    if (kind === 'output') {
      const rows = [['วันที่', 'เลขที่บิล', 'ผู้ซื้อ/สาขา', 'มูลค่าก่อน VAT', 'VAT 7%', 'ยอดรวมสุทธิ', 'สถานะชำระ']];
      s.periodOrders.forEach(o => {
        const amt = num(o.totalAmount);
        const v = data.taxConfig.vatRegistered ? r2(amt * 7 / 107) : 0;
        rows.push([C.fmtDateTime(o.createdAt), o.orderNo || '', o.branchName || '', r2(amt - v), v, amt, o.paymentStatus || '']);
      });
      C.exportCSV(`b2b-output-vat-${acctSelectedYM}.csv`, rows);
    } else if (kind === 'input') {
      const rows = [['วันที่', 'เลขที่ใบกำกับภาษีซื้อ', 'ผู้ขาย', 'หมวดหมู่', 'รายละเอียด', 'มูลค่าก่อน VAT', 'ภาษีซื้อ 7%', 'ยอดรวม']];
      s.periodExpenses.filter(e => e.hasVat).forEach(e => {
        const amt = num(e.amount);
        const v = num(e.vatAmount, r2(amt * 7 / 107));
        rows.push([e.date || '', e.invoiceNo || '', e.vendor || '', e.category || '', e.desc || '', r2(amt - v), v, amt]);
      });
      C.exportCSV(`b2b-input-vat-${acctSelectedYM}.csv`, rows);
    } else if (kind === 'wht') {
      const rows = [['วันที่', 'เลขหนังสือรับรอง', 'แบบ', 'ผู้รับเงิน', 'เลขผู้เสียภาษี', 'ประเภทเงินได้', 'ยอดเงิน', 'อัตรา%', 'ภาษีหักไว้', 'จ่ายสุทธิ']];
      s.periodWht.forEach(w => rows.push([w.date, w.certNo || '', w.formType, w.payeeName, w.payeeTaxId || '', w.incomeType, w.baseAmount, w.rate, w.taxAmount, w.netPaid]));
      C.exportCSV(`b2b-wht-${acctSelectedYM}.csv`, rows);
    } else {
      const rows = [
        ['รายการงบกำไรขาดทุน (B2B)', `ช่วง: ${acctPeriod} (${acctSelectedYM})`],
        ['รายได้ขายส่ง (ไม่รวม VAT)', s.salesExVat],
        ['ต้นทุนสินค้าขาย (COGS)', -s.cogs],
        ['กำไรขั้นต้น (Gross Profit)', s.grossProfit],
        ['ค่าใช้จ่ายดำเนินงานคลัง', -s.operatingExpenses],
        ['กำไรสุทธิ (Net Profit)', s.netProfit],
        ['ภาษีขาย (Output VAT)', s.outputVat],
        ['ภาษีซื้อ (Input VAT)', s.inputVat],
        ['VAT นำส่งสุทธิ (ภ.พ.30)', s.vatPayable],
        ['ประมาณการภาษีเงินได้', s.estIncomeTax]
      ];
      C.exportCSV(`b2b-pnl-${acctSelectedYM}.csv`, rows);
    }
  }

  // ================= Renderers =================
  function renderWMS() {
    const root = document.getElementById('mount-wms');
    if (!root) return;
    const prods = getProductsList();
    const lots = getActiveLots();
    const movements = getMovementsList();
    const suppliers = getSuppliersList();
    const pos = getPOsList();

    const totalStockValue = r2(prods.reduce((s, p) => s + Math.max(0, num(p.stock)) * Math.max(0, num(p.costPrice)), 0));
    const lowStockProds = prods.filter(p => p.trackStock !== false && num(p.stock) <= num(p.minStock, 5));
    const expSoonLots = lots.filter(l => { const d = daysUntil(l.expiryDate); return d !== null && d <= 30; });

    const subTabs = [
      ['overview',  `📊 ภาพรวม & แจ้งเตือน ${lowStockProds.length + expSoonLots.length > 0 ? `(⚠️${lowStockProds.length + expSoonLots.length})` : ''}`],
      ['receive',   '📥 รับเข้าคลัง & ล็อต FEFO'],
      ['adjust',    '📤 เบิกจ่าย / ตัดของเสีย'],
      ['stocktake', '📋 ตรวจนับสต็อกจริง'],
      ['card',      '📑 Stock Card & ใบสั่งซื้อ PO']
    ];

    let body = '';
    if (activeWmsTab === 'overview') {
      body = `
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">มูลค่าสต็อกทุนรวม</div><div class="tnum text-2xl font-extrabold text-[#111111] mt-1">฿${C.fmt(totalStockValue)}</div></div>
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">รายการสินค้าในคลัง</div><div class="tnum text-2xl font-extrabold text-sky-700 mt-1">${prods.length} SKU</div></div>
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">สินค้าใกล้หมด (Reorder)</div><div class="tnum text-2xl font-extrabold ${lowStockProds.length ? 'text-rose-600' : 'text-emerald-700'} mt-1">${lowStockProds.length} รายการ</div></div>
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">ล็อตใกล้หมดอายุ (≤30 วัน)</div><div class="tnum text-2xl font-extrabold ${expSoonLots.length ? 'text-amber-600' : 'text-emerald-700'} mt-1">${expSoonLots.length} ล็อต</div></div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="frn-card space-y-2.5">
            <div class="flex justify-between items-center">
              <h3 class="text-sm font-extrabold text-rose-700">🚨 สินค้าถึงจุดสั่งซื้อเติมคลัง (Low Stock)</h3>
              <button type="button" onclick="FranchiseERP.setWmsTab('receive')" class="px-3 py-1 rounded-full bg-[#111111] text-white text-[11px] font-bold">+ รับของเข้า</button>
            </div>
            ${lowStockProds.length === 0
              ? `<div class="text-xs text-emerald-700 bg-emerald-50 rounded-2xl p-4 font-bold">✅ สินค้าทุกรายการมีสต็อกเพียงพอ</div>`
              : `<div class="space-y-1.5 max-h-72 overflow-y-auto text-xs">${lowStockProds.map(p => `
                <div class="flex justify-between items-center p-2.5 rounded-xl bg-rose-50/70 border border-rose-200">
                  <div><div class="font-bold text-[#111111]">${C.esc(p.name)}</div><div class="text-[11px] text-[#6B7280]">ขั้นต่ำแจ้งเตือน: ${C.fmt(num(p.minStock, 5))} ${C.esc(p.unit || '')}</div></div>
                  <span class="tnum font-extrabold text-rose-700">เหลือ ${C.fmt(p.stock)} ${C.esc(p.unit || '')}</span>
                </div>`).join('')}</div>`}
          </div>

          <div class="frn-card space-y-2.5">
            <h3 class="text-sm font-extrabold text-amber-800">⏳ แจ้งเตือนล็อตใกล้หมดอายุ / หมดอายุ (FEFO)</h3>
            ${expSoonLots.length === 0
              ? `<div class="text-xs text-emerald-700 bg-emerald-50 rounded-2xl p-4 font-bold">✅ ไม่มีล็อตใกล้หมดอายุภายใน 30 วัน</div>`
              : `<div class="space-y-1.5 max-h-72 overflow-y-auto text-xs">${expSoonLots.map(l => {
                const d = daysUntil(l.expiryDate);
                const expired = d !== null && d < 0;
                return `
                  <div class="flex justify-between items-center gap-2 p-2.5 rounded-xl border ${expired ? 'bg-rose-50 border-rose-300' : 'bg-amber-50 border-amber-200'}">
                    <div>
                      <div class="font-bold">${C.esc(l.productName)} <span class="font-mono text-[10px]">#${C.esc(l.lotNo)}</span></div>
                      <div class="text-[11px] ${expired ? 'text-rose-700 font-bold' : 'text-amber-900'}">${expired ? `❌ หมดอายุแล้ว ${Math.abs(d)} วัน` : `⚠️ เหลืออีก ${d} วัน`} (${C.esc(l.expiryDate)}) • เหลือ ${C.fmt(l.remainingQty)} ${C.esc(l.unit || '')}</div>
                    </div>
                    <button type="button" onclick="FranchiseERP.writeOffLot('${C.esc(l._key)}')" class="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold shrink-0">ตัดทิ้ง</button>
                  </div>`;
              }).join('')}</div>`}
          </div>
        </div>
      `;
    } else if (activeWmsTab === 'receive') {
      body = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-5 frn-card space-y-3 text-xs">
            <h3 class="text-sm font-extrabold">📥 รับสินค้าเข้าคลังกลาง (คำนวณต้นทุนถัวเฉลี่ย + ล็อต FEFO)</h3>
            <div class="space-y-2.5">
              <div>
                <label class="block font-bold mb-1">สินค้าที่จะรับเข้า *</label>
                <select id="wms-rcv-prod" class="frn-inp font-bold">${prods.map(p => `<option value="${C.esc(p._id)}">${C.esc(p.name)} (เหลือ ${C.fmt(p.stock)} ${C.esc(p.unit || '')} • ทุน ฿${C.fmt(p.costPrice)})</option>`).join('')}</select>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div><label class="block font-bold mb-1">จำนวนรับเข้า *</label><input id="wms-rcv-qty" type="number" min="1" step="0.5" placeholder="เช่น 100" class="frn-inp font-bold"></div>
                <div><label class="block font-bold mb-1">ราคาทุน/หน่วย (฿)</label><input id="wms-rcv-cost" type="number" min="0" step="0.01" placeholder="เว้นว่าง=ใช้ทุนเดิม" class="frn-inp font-bold text-amber-800"></div>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div><label class="block font-bold mb-1">เลขล็อต (Lot No.)</label><input id="wms-rcv-lot" type="text" placeholder="อัตโนมัติถ้าเว้นว่าง" class="frn-inp font-mono"></div>
                <div><label class="block font-bold mb-1">วันหมดอายุ (EXP)</label><input id="wms-rcv-exp" type="date" class="frn-inp"></div>
              </div>
              <div class="grid grid-cols-2 gap-2">
                <div><label class="block font-bold mb-1">ผู้จำหน่าย (Supplier)</label><input id="wms-rcv-sup" list="wms-sup-list" placeholder="ชื่อโรงงาน/ซัพพลายเออร์" class="frn-inp"><datalist id="wms-sup-list">${suppliers.map(s => `<option value="${C.esc(s.name)}"></option>`).join('')}</datalist></div>
                <div><label class="block font-bold mb-1">เลขที่ใบกำกับ/บิลซื้อ</label><input id="wms-rcv-inv" type="text" placeholder="INV-..." class="frn-inp font-mono"></div>
              </div>
              <input id="wms-rcv-note" type="text" placeholder="หมายเหตุเพิ่มเติม" class="frn-inp">
              <div class="space-y-1.5 bg-[#F7F7F5] rounded-xl p-2.5">
                <label class="flex items-center gap-2 font-bold cursor-pointer"><input id="wms-rcv-post-exp" type="checkbox" checked> ลงบันทึกรายจ่ายซื้อสินค้าเข้าคลังอัตโนมัติ</label>
                <label class="flex items-center gap-2 font-semibold text-[#6B7280] cursor-pointer"><input id="wms-rcv-vat" type="checkbox" ${data.taxConfig.vatRegistered ? 'checked' : ''}> บิลนี้มีใบกำกับภาษีซื้อ (คำนวณ Input VAT 7%)</label>
              </div>
              <button type="button" onclick="FranchiseERP.submitReceiveStock()" class="w-full py-3 rounded-full bg-[#111111] text-white font-extrabold">✅ บันทึกรับสินค้าเข้าคลัง</button>
            </div>
          </div>

          <div class="lg:col-span-7 frn-card space-y-2.5 text-xs">
            <h3 class="text-sm font-extrabold">🏷️ ล็อตสินค้าคงเหลือทั้งหมด (เรียงตามวันหมดอายุ FEFO • ${lots.length} ล็อต)</h3>
            <div class="space-y-2 max-h-[520px] overflow-y-auto">
              ${lots.length === 0 ? `<div class="text-center py-8 text-[#6B7280]">ยังไม่มีล็อตสินค้าในคลัง</div>` : lots.map(l => {
                const d = daysUntil(l.expiryDate);
                const badge = d === null ? `<span class="px-2 py-0.5 rounded-full bg-stone-100 text-stone-700 text-[10px] font-bold">ไม่กำหนดวันหมดอายุ</span>`
                  : (d < 0 ? `<span class="px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">หมดอายุแล้ว</span>`
                  : (d <= 30 ? `<span class="px-2 py-0.5 rounded-full bg-amber-400 text-black text-[10px] font-bold">เหลือ ${d} วัน</span>`
                  : `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">เหลือ ${d} วัน</span>`));
                return `
                  <div class="p-3 rounded-2xl bg-[#F7F7F5] border border-black/5 flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <div class="font-extrabold text-[#111111]">${C.esc(l.productName)} <span class="font-mono text-[11px] text-amber-800">#${C.esc(l.lotNo)}</span> ${badge}</div>
                      <div class="text-[11px] text-[#6B7280]">รับเมื่อ ${C.esc(l.receivedDate || '-')} • จาก ${C.esc(l.supplier || '-')} • ทุน ฿${C.fmt(l.unitCost)}</div>
                    </div>
                    <div class="flex items-center gap-2">
                      <span class="tnum font-extrabold text-sm">${C.fmt(l.remainingQty)} / ${C.fmt(l.initialQty)} ${C.esc(l.unit || '')}</span>
                      <button type="button" onclick="FranchiseERP.writeOffLot('${C.esc(l._key)}')" class="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold text-[11px]">ตัดเสีย</button>
                    </div>
                  </div>`;
              }).join('')}
            </div>
          </div>
        </div>
      `;
    } else if (activeWmsTab === 'adjust') {
      body = `
        <div class="frn-card max-w-xl space-y-3 text-xs">
          <h3 class="text-sm font-extrabold">📤 เบิกจ่ายภายใน / ตัดของเสียชำรุด / ปรับยอดสต็อก</h3>
          <div><label class="block font-bold mb-1">เลือกสินค้า *</label><select id="wms-adj-prod" class="frn-inp font-bold">${prods.map(p => `<option value="${C.esc(p._id)}">${C.esc(p.name)} (เหลือ ${C.fmt(p.stock)} ${C.esc(p.unit || '')})</option>`).join('')}</select></div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block font-bold mb-1">ประเภทรายการ</label>
              <select id="wms-adj-mode" class="frn-inp font-bold">
                <option value="out">📤 เบิกจ่ายออก / ใช้ภายใน</option>
                <option value="waste">💔 ตัดของเสีย / แตกชำรุด / หมดอายุ</option>
                <option value="in">➕ ปรับเพิ่มสต็อก (พบของเกิน)</option>
              </select>
            </div>
            <div><label class="block font-bold mb-1">จำนวน *</label><input id="wms-adj-qty" type="number" min="1" step="0.5" placeholder="จำนวน" class="frn-inp font-bold"></div>
          </div>
          <div><label class="block font-bold mb-1">เหตุผล / ผู้เบิก</label><input id="wms-adj-reason" type="text" placeholder="เช่น แตกเสียหายระหว่างขนย้าย, เบิกใช้สาขาต้นแบบ..." class="frn-inp"></div>
          <label class="flex items-center gap-2 font-bold cursor-pointer"><input id="wms-adj-loss" type="checkbox" checked> กรณีตัดของเสีย ให้ลงบัญชีรายจ่ายความเสียหายอัตโนมัติ</label>
          <button type="button" onclick="FranchiseERP.submitStockAdjust()" class="w-full py-3 rounded-full bg-[#111111] text-white font-extrabold">💾 บันทึกการเคลื่อนไหวสต็อก</button>
        </div>
      `;
    } else if (activeWmsTab === 'stocktake') {
      body = `
        <div class="frn-card space-y-3 text-xs">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h3 class="text-sm font-extrabold">📋 ตรวจนับสต็อกจริง (Cycle Count / Stocktake)</h3>
              <p class="text-[11px] text-[#6B7280]">กรอกจำนวนที่นับได้จริงเฉพาะรายการที่ต้องการปรับ ระบบจะคำนวณผลต่างและบันทึกลง Stock Card ให้อัตโนมัติ</p>
            </div>
            <button type="button" onclick="FranchiseERP.applyStocktake()" class="px-5 py-2.5 rounded-full bg-[#111111] text-white font-extrabold">✅ ปรับยอดตามผลนับจริง</button>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-xs">
              <thead><tr class="text-left text-[#6B7280] border-b border-black/10"><th class="py-2 px-2">สินค้า / SKU</th><th class="py-2 px-2 text-right">ยอดในระบบ</th><th class="py-2 px-2 text-center">นับได้จริง</th><th class="py-2 px-2 text-right">ต้นทุน/หน่วย</th></tr></thead>
              <tbody class="divide-y divide-black/5">
                ${prods.map(p => `
                  <tr>
                    <td class="py-2 px-2"><div class="font-bold">${C.esc(p.name)}</div><div class="text-[10px] font-mono text-[#6B7280]">${C.esc(p.sku || '-')}</div></td>
                    <td class="py-2 px-2 text-right tnum font-bold">${C.fmt(p.stock)} ${C.esc(p.unit || '')}</td>
                    <td class="py-2 px-2 text-center"><input data-st-prod="${C.esc(p._id)}" type="number" min="0" step="0.5" placeholder="${num(p.stock)}" class="w-24 px-2 py-1 border border-black/15 rounded-lg text-center font-bold bg-[#F7F7F5]"></td>
                    <td class="py-2 px-2 text-right tnum">฿${C.fmt(p.costPrice)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;
    } else if (activeWmsTab === 'card') {
      const filteredMoves = movements.filter(m =>
        (cardFilterProd === 'ALL' || m.productId === cardFilterProd) &&
        (cardFilterType === 'ALL' || m.type === cardFilterType)
      );
      body = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <!-- Suppliers & Purchase Order -->
          <div class="lg:col-span-5 space-y-4">
            <div class="frn-card space-y-2.5 text-xs">
              <h3 class="text-sm font-extrabold">🏭 ทะเบียนผู้จำหน่าย / โรงงาน (${suppliers.length})</h3>
              <div class="grid grid-cols-2 gap-2">
                <input id="sup-name" placeholder="ชื่อบริษัท / โรงงาน *" class="frn-inp col-span-2 font-bold">
                <input id="sup-phone" placeholder="เบอร์โทร" class="frn-inp">
                <input id="sup-taxid" placeholder="เลขผู้เสียภาษี 13 หลัก" class="frn-inp font-mono">
                <input id="sup-contact" placeholder="ชื่อผู้ติดต่อ" class="frn-inp col-span-2">
              </div>
              <button type="button" onclick="FranchiseERP.saveSupplier()" class="w-full py-2 rounded-full bg-[#111111] text-white font-bold">+ เพิ่มผู้จำหน่าย</button>
              <div class="space-y-1.5 max-h-36 overflow-y-auto pt-1">
                ${suppliers.map(s => `<div class="flex justify-between items-center p-2 rounded-xl bg-[#F7F7F5]"><div><strong>${C.esc(s.name)}</strong> <span class="text-[#6B7280]">${C.esc(s.phone || '')}</span></div><button type="button" onclick="FranchiseERP.deleteSupplier('${C.esc(s._key)}')" class="text-rose-600 font-bold">ลบ</button></div>`).join('')}
              </div>
            </div>

            <div class="frn-card space-y-2.5 text-xs">
              <h3 class="text-sm font-extrabold">📝 สร้างใบสั่งซื้อเข้าคลัง (Purchase Order)</h3>
              <input id="po-sup" list="wms-sup-list2" placeholder="เลือก/พิมพ์ชื่อผู้จำหน่าย *" class="frn-inp font-bold">
              <datalist id="wms-sup-list2">${suppliers.map(s => `<option value="${C.esc(s.name)}"></option>`).join('')}</datalist>
              <div class="grid grid-cols-3 gap-1.5">
                <select id="po-prod" class="frn-inp col-span-3 font-bold">${prods.map(p => `<option value="${C.esc(p._id)}">${C.esc(p.name)} (ทุน ฿${C.fmt(p.costPrice)})</option>`).join('')}</select>
                <input id="po-qty" type="number" min="1" placeholder="จำนวน" class="frn-inp">
                <input id="po-cost" type="number" min="0" step="0.5" placeholder="ทุน/หน่วย" class="frn-inp">
                <button type="button" onclick="FranchiseERP.addPoDraftItem()" class="rounded-xl bg-amber-100 text-amber-950 font-extrabold">+ เพิ่ม</button>
              </div>
              ${poDraftItems.length ? `<div class="space-y-1 bg-[#F7F7F5] rounded-xl p-2">${poDraftItems.map((it, idx) => `<div class="flex justify-between"><span>${C.esc(it.name)} ×${C.fmt(it.qty)}</span><span>฿${C.fmt(it.lineTotal)} <button type="button" onclick="FranchiseERP.removePoDraftItem(${idx})" class="text-rose-600 ml-1">✕</button></span></div>`).join('')}</div>` : ''}
              <input id="po-note" placeholder="หมายเหตุบนใบ PO" class="frn-inp">
              <button type="button" onclick="FranchiseERP.createPurchaseOrder()" class="w-full py-2.5 rounded-full bg-[#111111] text-white font-extrabold">✅ ออกใบสั่งซื้อ (PO)</button>

              <div class="space-y-1.5 pt-2 border-t border-black/10 max-h-56 overflow-y-auto">
                <div class="font-bold text-[#6B7280]">ใบสั่งซื้อ PO ล่าสุด (${pos.length})</div>
                ${pos.slice(0, 15).map(po => `
                  <div class="p-2.5 rounded-xl bg-[#F7F7F5] flex flex-wrap justify-between items-center gap-1.5">
                    <div>
                      <div class="font-bold font-mono">#${C.esc(po.poNo)} • ${C.esc(po.supplier)}</div>
                      <div class="text-[11px] text-[#6B7280]">${C.esc(po.date)} • ฿${C.fmt(po.totalAmount)} • ${po.status === 'received' ? '✅ รับเข้าคลังแล้ว' : '⏳ รอรับของ'}</div>
                    </div>
                    <div class="flex gap-1">
                      <button type="button" onclick="FranchiseERP.printPO('${C.esc(po._key)}')" class="px-2.5 py-1 rounded-lg bg-white border font-bold">🖨️ PO</button>
                      ${po.status !== 'received' ? `<button type="button" onclick="FranchiseERP.receivePOToStock('${C.esc(po._key)}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold">📥 รับเข้าคลัง</button>` : ''}
                    </div>
                  </div>`).join('') || '<div class="text-center text-[#6B7280] py-2">ยังไม่มีใบสั่งซื้อ PO</div>'}
              </div>
            </div>
          </div>

          <!-- Stock Card History -->
          <div class="lg:col-span-7 frn-card space-y-3 text-xs">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <h3 class="text-sm font-extrabold">📑 บัตรคุมสต็อก (Stock Card — ${filteredMoves.length} รายการ)</h3>
              <button type="button" onclick="FranchiseERP.exportStockCardCSV()" class="px-3.5 py-1.5 rounded-full bg-[#F7F7F5] border border-black/10 font-bold">📥 Export CSV</button>
            </div>
            <div class="flex flex-wrap gap-2">
              <select onchange="FranchiseERP.setCardFilterProd(this.value)" class="frn-inp w-auto font-bold">
                <option value="ALL">สินค้าทั้งหมด</option>
                ${prods.map(p => `<option value="${C.esc(p._id)}" ${cardFilterProd === p._id ? 'selected' : ''}>${C.esc(p.name)}</option>`).join('')}
              </select>
              <select onchange="FranchiseERP.setCardFilterType(this.value)" class="frn-inp w-auto font-bold">
                <option value="ALL" ${cardFilterType === 'ALL' ? 'selected' : ''}>ทุกประเภท</option>
                <option value="in" ${cardFilterType === 'in' ? 'selected' : ''}>📥 รับเข้า</option>
                <option value="out" ${cardFilterType === 'out' ? 'selected' : ''}>📤 เบิกออก</option>
                <option value="waste" ${cardFilterType === 'waste' ? 'selected' : ''}>💔 ของเสีย</option>
                <option value="stocktake" ${cardFilterType === 'stocktake' ? 'selected' : ''}>📋 ตรวจนับ</option>
              </select>
            </div>
            <div class="space-y-1.5 max-h-[560px] overflow-y-auto">
              ${filteredMoves.slice(0, 120).map(m => `
                <div class="p-2.5 rounded-xl bg-[#F7F7F5] flex justify-between items-start gap-2">
                  <div>
                    <div class="font-bold">${C.esc(m.productName)} <span class="font-mono text-[10px] text-[#6B7280]">${C.esc(m.refNo || '')}</span></div>
                    <div class="text-[11px] text-[#6B7280]">${C.fmtDateTime(m.createdAt)} • ${C.esc(m.note || m.type)}</div>
                  </div>
                  <div class="text-right shrink-0 tnum">
                    <div class="font-extrabold ${num(m.qtyDelta) >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${num(m.qtyDelta) >= 0 ? '+' : ''}${C.fmt(m.qtyDelta)} ${C.esc(m.unit || '')}</div>
                    <div class="text-[10px] text-[#6B7280]">${C.fmt(m.beforeQty)} → ${C.fmt(m.afterQty)}</div>
                  </div>
                </div>`).join('') || '<div class="text-center py-8 text-[#6B7280]">ยังไม่มีประวัติเคลื่อนไหวสต็อก</div>'}
            </div>
          </div>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="space-y-4">
        <div class="frn-card flex flex-wrap gap-1.5 items-center">
          ${subTabs.map(([id, lbl]) => `<button type="button" onclick="FranchiseERP.setWmsTab('${id}')" class="frn-pill ${activeWmsTab === id ? 'active' : ''}">${lbl}</button>`).join('')}
        </div>
        ${body}
      </div>
    `;
  }

  function renderAccounting() {
    const root = document.getElementById('mount-acct');
    if (!root) return;
    const s = computeAccountingSummary();
    const tc = data.taxConfig || {};

    const subTabs = [
      ['pnl',      '📈 งบกำไรขาดทุน (P&L)'],
      ['vat',      '🧾 ใบกำกับภาษี & ภ.พ.30 (VAT 7%)'],
      ['expenses', '💸 บันทึกรายจ่ายคลัง'],
      ['wht',      '✂️ หัก ณ ที่จ่าย (ภ.ง.ด.3/53)'],
      ['tax',      '🏛️ ภาษีเงินได้ & ตั้งค่าภาษี']
    ];

    let body = '';
    if (activeAcctTab === 'pnl') {
      const catEntries = Object.entries(s.expByCat).sort((a, b) => b[1] - a[1]);
      body = `
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">รายได้ขายส่ง (ไม่รวม VAT)</div><div class="tnum text-2xl font-extrabold mt-1">฿${C.fmt(s.salesExVat)}</div><div class="text-[10.5px] text-[#6B7280]">${s.periodOrders.length} ออเดอร์</div></div>
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">ต้นทุนสินค้าขาย (COGS)</div><div class="tnum text-2xl font-extrabold text-amber-700 mt-1">฿${C.fmt(s.cogs)}</div><div class="text-[10.5px] text-[#6B7280]">กำไรขั้นต้น ${s.grossMarginPct}%</div></div>
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">ค่าใช้จ่ายดำเนินงาน</div><div class="tnum text-2xl font-extrabold text-rose-600 mt-1">฿${C.fmt(s.operatingExpenses)}</div><div class="text-[10.5px] text-[#6B7280]">${s.periodExpenses.length} รายการ</div></div>
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">กำไรสุทธิ (Net Profit)</div><div class="tnum text-2xl font-extrabold ${s.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'} mt-1">฿${C.fmt(s.netProfit)}</div><div class="text-[10.5px] text-[#6B7280]">ประมาณการภาษี ฿${C.fmt(s.estIncomeTax)}</div></div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div class="frn-card space-y-2">
            <div class="flex justify-between items-center">
              <h3 class="text-sm font-extrabold">📊 โครงสร้างงบกำไรขาดทุน</h3>
              <button type="button" onclick="FranchiseERP.exportVatReportCSV('pnl')" class="px-3 py-1 rounded-full bg-[#111111] text-white font-bold text-[11px]">📥 Export P&amp;L CSV</button>
            </div>
            <div class="space-y-1.5 pt-1">
              <div class="flex justify-between py-1.5 border-b border-black/5"><span>รายได้จากการขายส่ง (ไม่รวม VAT)</span><strong class="tnum">฿${C.fmt(s.salesExVat)}</strong></div>
              <div class="flex justify-between py-1.5 border-b border-black/5 text-amber-800"><span>หัก ต้นทุนสินค้าขาย (COGS)</span><strong class="tnum">-฿${C.fmt(s.cogs)}</strong></div>
              <div class="flex justify-between py-1.5 border-b border-black/10 font-extrabold"><span>กำไรขั้นต้น (Gross Profit)</span><span class="tnum">฿${C.fmt(s.grossProfit)} (${s.grossMarginPct}%)</span></div>
              <div class="flex justify-between py-1.5 border-b border-black/5 text-rose-700"><span>หัก ค่าใช้จ่ายดำเนินงานคลัง</span><strong class="tnum">-฿${C.fmt(s.operatingExpenses)}</strong></div>
              <div class="flex justify-between py-2 text-base font-extrabold ${s.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'}"><span>กำไร(ขาดทุน)สุทธิ</span><span class="tnum">฿${C.fmt(s.netProfit)}</span></div>
            </div>
          </div>

          <div class="frn-card space-y-2">
            <h3 class="text-sm font-extrabold">📂 สัดส่วนรายจ่ายแยกตามหมวดหมู่</h3>
            ${catEntries.length === 0 ? `<div class="text-center py-8 text-[#6B7280]">ยังไม่มีรายจ่ายในช่วงเวลานี้</div>` : catEntries.map(([cat, amt]) => `
              <div class="flex justify-between items-center p-2.5 rounded-xl bg-[#F7F7F5]">
                <span class="font-bold">${C.esc(cat)}</span>
                <span class="tnum font-extrabold text-rose-700">฿${C.fmt(amt)}</span>
              </div>`).join('')}
          </div>
        </div>
      `;
    } else if (activeAcctTab === 'vat') {
      body = `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">ภาษีขาย 7% (Output VAT)</div><div class="tnum text-2xl font-extrabold text-sky-700 mt-1">฿${C.fmt(s.outputVat)}</div></div>
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">ภาษีซื้อ 7% (Input VAT)</div><div class="tnum text-2xl font-extrabold text-emerald-700 mt-1">฿${C.fmt(s.inputVat)}</div></div>
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">${s.vatPayable >= 0 ? 'ยอด VAT นำส่ง ภ.พ.30' : 'เครดิตภาษีซื้อยกไป'}</div><div class="tnum text-2xl font-extrabold ${s.vatPayable >= 0 ? 'text-rose-700' : 'text-emerald-700'} mt-1">฿${C.fmt(Math.abs(s.vatPayable))}</div></div>
        </div>
        ${!tc.vatRegistered ? `<div class="bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs font-bold text-amber-900">💡 ขณะนี้ตั้งค่าเป็น "ยังไม่จดทะเบียน VAT 7%" — หากจด VAT แล้วไปเปิดสวิตช์ได้ที่แท็บ <b>🏛️ ภาษีเงินได้ &amp; ตั้งค่าภาษี</b> ครับ</div>` : ''}
        <div class="frn-card space-y-3 text-xs">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <h3 class="text-sm font-extrabold">🧾 ออกใบกำกับภาษีเต็มรูป &amp; รายงานภาษีซื้อ–ขาย</h3>
            <div class="flex gap-1.5 flex-wrap">
              <button type="button" onclick="FranchiseERP.exportVatReportCSV('output')" class="px-3.5 py-1.5 rounded-full bg-[#111111] text-white font-bold">📥 รายงานภาษีขาย CSV</button>
              <button type="button" onclick="FranchiseERP.exportVatReportCSV('input')" class="px-3.5 py-1.5 rounded-full bg-[#F7F7F5] border border-black/10 font-bold">📥 รายงานภาษีซื้อ CSV</button>
            </div>
          </div>
          <div class="space-y-1.5 max-h-[440px] overflow-y-auto">
            ${s.periodOrders.sort((a, b) => num(b.createdAt) - num(a.createdAt)).map(o => `
              <div class="p-3 rounded-2xl bg-[#F7F7F5] flex flex-wrap justify-between items-center gap-2">
                <div>
                  <div class="font-bold font-mono">#${C.esc(o.orderNo || o._key.slice(-6))} • ${C.esc(o.branchName)}</div>
                  <div class="text-[11px] text-[#6B7280]">${C.fmtDateTime(o.createdAt)} • ยอดสุทธิ ฿${C.fmt(o.totalAmount)}</div>
                </div>
                <button type="button" onclick="FranchiseERP.printTaxInvoice('${C.esc(o._key)}')" class="px-3.5 py-1.5 rounded-full bg-[#111111] text-white font-bold">🖨️ พิมพ์${tc.vatRegistered ? 'ใบกำกับภาษี' : 'ใบเสร็จเต็มรูป'}</button>
              </div>`).join('') || '<div class="text-center py-8 text-[#6B7280]">ยังไม่มีบิลขายในช่วงเวลานี้</div>'}
          </div>
        </div>
      `;
    } else if (activeAcctTab === 'expenses') {
      body = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div class="lg:col-span-5 frn-card space-y-2.5">
            <h3 class="text-sm font-extrabold">💸 บันทึกรายจ่ายคลัง &amp; ภาษีซื้อ</h3>
            <div class="grid grid-cols-2 gap-2">
              <div><label class="block font-bold mb-1">วันที่</label><input id="exp-date" type="date" value="${todayYMD()}" class="frn-inp"></div>
              <div>
                <label class="block font-bold mb-1">หมวดรายจ่าย</label>
                <select id="exp-cat" class="frn-inp font-bold">
                  <option>ซื้อสินค้าเข้าคลัง (COGS)</option>
                  <option>ค่าขนส่ง / ค่าน้ำมัน</option>
                  <option>ค่าเช่าโกดัง / คลังสินค้า</option>
                  <option>เงินเดือน / ค่าแรงพนักงาน</option>
                  <option>ค่าน้ำ / ค่าไฟ / อินเทอร์เน็ต</option>
                  <option>ค่ากล่อง / บรรจุภัณฑ์</option>
                  <option>ค่าการตลาด / โฆษณา</option>
                  <option>ค่าซ่อมบำรุง / อื่นๆ</option>
                </select>
              </div>
            </div>
            <div><label class="block font-bold mb-1">รายละเอียดรายจ่าย *</label><input id="exp-desc" placeholder="เช่น ค่ากล่องแพ็ก 500 ใบ, ค่าเช่าโกดังเดือนนี้" class="frn-inp"></div>
            <div class="grid grid-cols-2 gap-2">
              <div><label class="block font-bold mb-1">ผู้ขาย / คู่ค้า</label><input id="exp-vendor" placeholder="ชื่อร้าน/บริษัท" class="frn-inp"></div>
              <div><label class="block font-bold mb-1">เลขใบกำกับภาษีซื้อ</label><input id="exp-inv" placeholder="INV-..." class="frn-inp font-mono"></div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div><label class="block font-bold mb-1">ยอดจ่ายรวม (฿) *</label><input id="exp-amt" type="number" min="0" step="0.5" placeholder="0.00" class="frn-inp font-bold text-rose-700"></div>
              <div><label class="block font-bold mb-1">ช่องทางจ่าย</label><select id="exp-pay" class="frn-inp"><option value="transfer">โอนธนาคาร</option><option value="cash">เงินสด</option></select></div>
            </div>
            <label class="flex items-center gap-2 font-bold cursor-pointer"><input id="exp-vat" type="checkbox" ${tc.vatRegistered ? 'checked' : ''}> มีใบกำกับภาษีซื้อเต็มรูป (แยก Input VAT 7%)</label>
            <button type="button" onclick="FranchiseERP.addExpense()" class="w-full py-2.5 rounded-full bg-[#111111] text-white font-extrabold">💾 บันทึกรายจ่าย</button>
          </div>
          <div class="lg:col-span-7 frn-card space-y-2.5">
            <h3 class="text-sm font-extrabold">📋 รายการรายจ่ายในช่วงเวลา (${s.periodExpenses.length} รายการ • รวม ฿${C.fmt(s.totalExpenses)})</h3>
            <div class="space-y-1.5 max-h-[480px] overflow-y-auto">
              ${s.periodExpenses.map(e => `
                <div class="p-3 rounded-2xl bg-[#F7F7F5] flex justify-between items-start gap-2">
                  <div>
                    <div class="font-bold">${C.esc(e.desc)} <span class="px-2 py-0.5 rounded-full bg-white border text-[10px]">${C.esc(e.category)}</span></div>
                    <div class="text-[11px] text-[#6B7280]">${C.esc(e.date)} • ${C.esc(e.vendor || '-')} ${e.invoiceNo ? `• เลขที่ ${C.esc(e.invoiceNo)}` : ''} ${e.hasVat ? `• VAT ซื้อ ฿${C.fmt(e.vatAmount)}` : ''}</div>
                  </div>
                  <div class="text-right shrink-0">
                    <div class="tnum font-extrabold text-rose-700">-฿${C.fmt(e.amount)}</div>
                    <button type="button" onclick="FranchiseERP.deleteExpense('${C.esc(e._key)}')" class="text-[10px] text-rose-600 underline">ลบ</button>
                  </div>
                </div>`).join('') || '<div class="text-center py-8 text-[#6B7280]">ยังไม่มีรายจ่ายในช่วงเวลานี้</div>'}
            </div>
          </div>
        </div>
      `;
    } else if (activeAcctTab === 'wht') {
      body = `
        <div class="grid grid-cols-2 gap-3">
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">ยอดนำส่ง ภ.ง.ด.3 (บุคคลธรรมดา)</div><div class="tnum text-2xl font-extrabold text-indigo-700 mt-1">฿${C.fmt(s.pnd3Total)}</div></div>
          <div class="frn-card"><div class="text-[11px] font-semibold text-[#6B7280]">ยอดนำส่ง ภ.ง.ด.53 (นิติบุคคล)</div><div class="tnum text-2xl font-extrabold text-purple-700 mt-1">฿${C.fmt(s.pnd53Total)}</div></div>
        </div>
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div class="lg:col-span-5 frn-card space-y-2.5">
            <h3 class="text-sm font-extrabold">✂️ บันทึกหัก ณ ที่จ่าย &amp; ออกหนังสือ 50 ทวิ</h3>
            <div class="grid grid-cols-2 gap-2">
              <div><label class="block font-bold mb-1">วันที่จ่าย</label><input id="wht-date" type="date" value="${todayYMD()}" class="frn-inp"></div>
              <div><label class="block font-bold mb-1">แบบยื่น</label><select id="wht-form" class="frn-inp font-bold"><option value="pnd53">ภ.ง.ด.53 (บริษัท/หจก.)</option><option value="pnd3">ภ.ง.ด.3 (บุคคลธรรมดา)</option></select></div>
            </div>
            <div><label class="block font-bold mb-1">ชื่อผู้รับเงิน *</label><input id="wht-name" placeholder="ชื่อบริษัท หรือ บุคคลผู้รับเงิน" class="frn-inp"></div>
            <div><label class="block font-bold mb-1">เลขประจำตัวผู้เสียภาษี 13 หลัก</label><input id="wht-taxid" maxlength="13" placeholder="13 หลัก" class="frn-inp font-mono"></div>
            <div class="grid grid-cols-3 gap-2">
              <div class="col-span-2"><label class="block font-bold mb-1">ประเภทเงินได้</label><select id="wht-type" onchange="var m={'ค่าขนส่ง':1,'ค่าโฆษณา':2,'ค่าบริการ / จ้างทำของ':3,'ค่าเช่าโกดัง / สถานที่':5}; document.getElementById('wht-rate').value=m[this.value]||3;" class="frn-inp font-bold"><option>ค่าบริการ / จ้างทำของ</option><option>ค่าขนส่ง</option><option>ค่าโฆษณา</option><option>ค่าเช่าโกดัง / สถานที่</option></select></div>
              <div><label class="block font-bold mb-1">อัตรา (%)</label><input id="wht-rate" type="number" step="0.5" value="3" class="frn-inp text-center font-bold"></div>
            </div>
            <div><label class="block font-bold mb-1">ยอดเงินก่อนหักภาษี (฿) *</label><input id="wht-amt" type="number" min="0" step="0.5" placeholder="เช่น 10000" class="frn-inp font-bold"></div>
            <button type="button" onclick="FranchiseERP.addWhtRecord()" class="w-full py-2.5 rounded-full bg-[#111111] text-white font-extrabold">✅ บันทึกหัก ณ ที่จ่าย</button>
          </div>
          <div class="lg:col-span-7 frn-card space-y-2.5">
            <div class="flex justify-between items-center">
              <h3 class="text-sm font-extrabold">📄 รายการหัก ณ ที่จ่าย (${s.periodWht.length} รายการ)</h3>
              <button type="button" onclick="FranchiseERP.exportVatReportCSV('wht')" class="px-3 py-1 rounded-full bg-[#F7F7F5] border font-bold">📥 Export CSV</button>
            </div>
            <div class="space-y-1.5 max-h-[440px] overflow-y-auto">
              ${s.periodWht.map(w => `
                <div class="p-3 rounded-2xl bg-[#F7F7F5] flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <div class="font-bold">${C.esc(w.payeeName)} <span class="px-2 py-0.5 rounded-full bg-white border text-[10px]">${w.formType === 'pnd3' ? 'ภ.ง.ด.3' : 'ภ.ง.ด.53'} • ${C.fmt(w.rate)}%</span></div>
                    <div class="text-[11px] text-[#6B7280]">${C.esc(w.date)} • ${C.esc(w.incomeType)} • ยอด ฿${C.fmt(w.baseAmount)} → หัก <strong class="text-rose-700">฿${C.fmt(w.taxAmount)}</strong></div>
                  </div>
                  <div class="flex gap-1.5">
                    <button type="button" onclick="FranchiseERP.printWht50Tawi('${C.esc(w._key)}')" class="px-3 py-1 rounded-full bg-[#111111] text-white font-bold">🖨️ 50 ทวิ</button>
                    <button type="button" onclick="FranchiseERP.deleteWht('${C.esc(w._key)}')" class="px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 font-bold">ลบ</button>
                  </div>
                </div>`).join('') || '<div class="text-center py-8 text-[#6B7280]">ยังไม่มีรายการหัก ณ ที่จ่ายในช่วงเวลานี้</div>'}
            </div>
          </div>
        </div>
      `;
    } else if (activeAcctTab === 'tax') {
      body = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div class="lg:col-span-6 frn-card space-y-3">
            <h3 class="text-sm font-extrabold">⚙️ ตั้งค่าข้อมูลผู้เสียภาษี (แสดงบนใบกำกับภาษี &amp; 50 ทวิ)</h3>
            <div class="grid grid-cols-2 gap-2.5">
              <div><label class="block font-bold mb-1">ประเภทกิจการ</label><select id="tx-entity" class="frn-inp font-bold"><option value="company" ${tc.entityType !== 'individual' ? 'selected' : ''}>🏢 นิติบุคคล SMEs (บจก./หจก.)</option><option value="individual" ${tc.entityType === 'individual' ? 'selected' : ''}>👤 บุคคลธรรมดา</option></select></div>
              <div><label class="block font-bold mb-1">สาขา</label><input id="tx-branch" value="${C.esc(tc.branchNo || 'สำนักงานใหญ่')}" class="frn-inp"></div>
              <div class="col-span-2"><label class="block font-bold mb-1">ชื่อจดทะเบียนภาษี (บริษัท / ชื่อ-สกุล)</label><input id="tx-name" value="${C.esc(tc.taxName || data.config.shopName || '')}" class="frn-inp font-bold"></div>
              <div><label class="block font-bold mb-1">เลขประจำตัวผู้เสียภาษี 13 หลัก</label><input id="tx-id" maxlength="13" value="${C.esc(tc.taxId || '')}" class="frn-inp font-mono"></div>
              <div><label class="block font-bold mb-1">โหมด VAT 7%</label><select id="tx-vat-mode" class="frn-inp"><option value="included" ${tc.vatMode !== 'excluded' ? 'selected' : ''}>ราคาขายรวม VAT แล้ว</option><option value="excluded" ${tc.vatMode === 'excluded' ? 'selected' : ''}>ราคาขายยังไม่รวม VAT</option></select></div>
              <div class="col-span-2"><label class="block font-bold mb-1">ที่อยู่จดทะเบียนภาษี</label><textarea id="tx-addr" rows="2" class="frn-inp">${C.esc(tc.taxAddress || data.config.address || '')}</textarea></div>
              <div><label class="block font-bold mb-1">ลดหย่อนส่วนตัว (บุคคลธรรมดา)</label><input id="tx-deduct" type="number" value="${num(tc.personalDeductions, 60000)}" class="frn-inp"></div>
              <div><label class="block font-bold mb-1">วิธีหักค่าใช้จ่าย (บุคคล)</label><select id="tx-exp-method" class="frn-inp"><option value="actual" ${tc.expenseMethod !== 'flat60' ? 'selected' : ''}>หักตามจริง</option><option value="flat60" ${tc.expenseMethod === 'flat60' ? 'selected' : ''}>หักเหมา 60%</option></select></div>
            </div>
            <label class="flex items-center gap-2 font-extrabold cursor-pointer"><input id="tx-vat-reg" type="checkbox" ${tc.vatRegistered ? 'checked' : ''}> จดทะเบียนภาษีมูลค่าเพิ่ม (VAT 7%)</label>
            <button type="button" onclick="FranchiseERP.saveTaxConfig()" class="w-full py-2.5 rounded-full bg-[#111111] text-white font-extrabold">💾 บันทึกการตั้งค่าภาษี</button>
          </div>

          <div class="lg:col-span-6 space-y-4">
            <div class="frn-card space-y-2">
              <h3 class="text-sm font-extrabold">🧮 ประมาณการภาษีเงินได้ (ตามช่วงเวลาที่เลือก)</h3>
              <p class="text-[11px] text-[#6B7280]">${C.esc(s.taxNote)}</p>
              <div class="grid grid-cols-2 gap-2.5 pt-1">
                <div class="bg-[#F7F7F5] rounded-2xl p-3"><div class="text-[11px] text-[#6B7280]">กำไรสุทธิที่นำมาคำนวณภาษี</div><div class="tnum text-xl font-extrabold mt-0.5">฿${C.fmt(s.taxableIncome)}</div></div>
                <div class="bg-amber-50 border border-amber-200 rounded-2xl p-3"><div class="text-[11px] text-amber-900">ภาษีเงินได้ประมาณการ</div><div class="tnum text-xl font-extrabold text-amber-900 mt-0.5">฿${C.fmt(s.estIncomeTax)}</div></div>
              </div>
            </div>

            <div class="frn-card space-y-2">
              <h3 class="text-sm font-extrabold">📅 ปฏิทินยื่นภาษีธุรกิจ (กรมสรรพากร e-Filing)</h3>
              <ul class="space-y-1.5 text-[11.5px] text-[#374151]">
                <li>• <strong>ภ.ง.ด.3 / ภ.ง.ด.53 (หัก ณ ที่จ่าย):</strong> ยื่นภายในวันที่ <b>15 ของเดือนถัดไป</b> (ออนไลน์)</li>
                <li>• <strong>ภ.พ.30 (VAT 7%):</strong> ยื่นภายในวันที่ <b>23 ของเดือนถัดไป</b> (ออนไลน์)</li>
                <li>• <strong>ภาษีครึ่งปี (ภ.ง.ด.51 / ภ.ง.ด.94):</strong> นิติบุคคลภายใน 2 เดือนหลังครึ่งปี / บุคคลธรรมดาภายใน ก.ย.</li>
                <li>• <strong>ภาษีประจำปี (ภ.ง.ด.50 / ภ.ง.ด.90):</strong> นิติบุคคลภายใน 150 วันหลังปิดรอบบัญชี / บุคคลธรรมดาภายใน มี.ค.</li>
              </ul>
            </div>
          </div>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="space-y-4">
        <div class="frn-card flex flex-wrap justify-between items-center gap-2">
          <div class="flex flex-wrap gap-1.5">
            ${subTabs.map(([id, lbl]) => `<button type="button" onclick="FranchiseERP.setAcctTab('${id}')" class="frn-pill ${activeAcctTab === id ? 'active' : ''}">${lbl}</button>`).join('')}
          </div>
          <div class="flex items-center gap-1.5 text-xs">
            <select onchange="FranchiseERP.setAcctPeriod(this.value)" class="frn-inp w-auto py-1.5 font-bold">
              <option value="month" ${acctPeriod === 'month' ? 'selected' : ''}>รายเดือน</option>
              <option value="quarter" ${acctPeriod === 'quarter' ? 'selected' : ''}>รายไตรมาส</option>
              <option value="year" ${acctPeriod === 'year' ? 'selected' : ''}>รายปี</option>
              <option value="all" ${acctPeriod === 'all' ? 'selected' : ''}>ทั้งหมด</option>
            </select>
            <input type="month" value="${C.esc(acctSelectedYM)}" onchange="FranchiseERP.setAcctYM(this.value)" class="frn-inp w-auto py-1.5 font-mono">
          </div>
        </div>
        ${body}
      </div>
    `;
  }

  global.FranchiseERP = {
    bind,
    syncCoreData,
    renderWMS,
    renderAccounting,
    setWmsTab: (t) => { activeWmsTab = t; renderWMS(); },
    setAcctTab: (t) => { activeAcctTab = t; renderAccounting(); },
    setAcctPeriod: (p) => { acctPeriod = p; renderAccounting(); },
    setAcctYM: (ym) => { acctSelectedYM = ym || currentYM(); renderAccounting(); },
    setCardFilterProd: (p) => { cardFilterProd = p; renderWMS(); },
    setCardFilterType: (t) => { cardFilterType = t; renderWMS(); },
    submitReceiveStock,
    submitStockAdjust,
    writeOffLot,
    applyStocktake,
    saveSupplier,
    deleteSupplier,
    addPoDraftItem,
    removePoDraftItem,
    createPurchaseOrder,
    receivePOToStock,
    printPO,
    exportStockCardCSV,
    computeAccountingSummary,
    saveTaxConfig,
    addExpense,
    deleteExpense,
    addWhtRecord,
    deleteWht,
    printTaxInvoice,
    printWht50Tawi,
    exportVatReportCSV,
    doPrintModal
  };
})(window);
