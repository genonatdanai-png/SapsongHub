/* ============================================================================
 * SAPSONG HUB — Egg POS, Online Orders & Delivery Dispatch Module (v1.0)
 * File: egg-modules/egg-pos.js
 * Depends on: egg-modules/egg-core.js
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.EggPOS) return;

  const C = global.EggCore;
  if (!C) {
    console.error('[EggPOS] EggCore must be loaded before egg-pos.js');
    return;
  }

  // ================= Module Local State =================
  let posCart = [];
  let posPriceTier = 'auto'; // 'auto' | 'retail' | 'wholesale'
  let posSelectedCustomerPhone = '';
  let posOrderType = 'pickup'; // 'pickup' | 'delivery'
  let posPayMethod = 'cash'; // 'cash' | 'promptpay' | 'credit'
  let posUsePlasticTray = false;
  let posTraysReturned = 0;
  let posChargeDeposit = false;
  let posCashReceived = '';
  let posNote = '';
  let isSubmittingPOS = false;

  // Online orders filters
  let orderStatusFilter = 'active'; // 'active' | 'completed' | 'cancelled' | 'all'
  let orderDateFilter = 'all';      // 'all' | 'today' | 'week' | 'month'
  let orderSearchQuery = '';

  // Dispatch selection
  let selectedDispatchKeys = new Set();
  let isDispatchBusy = false;

  // Mount points
  const mounts = { pos: '', orders: '', dispatch: '' };

  // ================= Helpers =================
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

  function getCustomersList() {
    return Object.entries(C.state.customers || {})
      .map(([k, v]) => Object.assign({ phone: k }, v))
      .filter(c => c && c.name)
      .sort((a, b) => String(a.name).localeCompare(String(b.name), 'th'));
  }

  function getOrdersList() {
    return Object.entries(C.state.orders || {})
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(Boolean)
      .sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
  }

  function getDriversList() {
    return Object.entries(C.state.drivers || {})
      .map(([k, v]) => Object.assign({ id: k }, v))
      .filter(d => d && d.name && d.active !== false);
  }

  function getRoutesList() {
    return Object.entries(C.state.routes || {})
      .map(([k, v]) => Object.assign({ id: k }, v))
      .filter(Boolean)
      .sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
  }

  function getSelectedCustomer() {
    const ph = C.normalizePhone(posSelectedCustomerPhone);
    return ph && C.state.customers && C.state.customers[ph]
      ? Object.assign({ phone: ph }, C.state.customers[ph])
      : null;
  }

  function calcGradeUnitPrice(grade, unit, qtyInTraysEquivalent, cust, tierOverride) {
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const ept = Math.max(1, C.num(cfg.eggsPerTray, 30));
    const tps = Math.max(1, C.num(cfg.traysPerStack, 10));
    const pks = Math.max(1, C.num(cfg.packSize, 10));

    const tier = tierOverride || posPriceTier;
    const customTray = cust && cust.customPrices && C.num(cust.customPrices[grade.id], 0) > 0
      ? C.num(cust.customPrices[grade.id])
      : 0;

    const minWs = Math.max(1, C.num(grade.wholesaleMinTrays, 5));
    const isWholesale =
      tier === 'wholesale' ||
      (cust && cust.tier === 'wholesale' && tier === 'auto') ||
      (tier === 'auto' && C.num(qtyInTraysEquivalent, 0) >= minWs);

    const trayPrice = customTray > 0
      ? customTray
      : (isWholesale && C.num(grade.wholesaleTray, 0) > 0 ? C.num(grade.wholesaleTray) : C.num(grade.retailTray));

    if (unit === 'stack') return C.round2(trayPrice * tps);
    if (unit === 'tray')  return C.round2(trayPrice);
    if (unit === 'pack') {
      return C.num(grade.packPrice, 0) > 0 && !isWholesale && customTray <= 0
        ? C.round2(grade.packPrice)
        : C.round2((trayPrice / ept) * pks);
    }
    // 'egg'
    return C.num(grade.retailEgg, 0) > 0 && !isWholesale && customTray <= 0
      ? C.round2(grade.retailEgg)
      : C.round2(trayPrice / ept);
  }

  function recalculateCartPrices() {
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const ept = Math.max(1, C.num(cfg.eggsPerTray, 30));
    const cust = getSelectedCustomer();

    // Sum total trays per grade across cart for accurate wholesale tier threshold
    const traysByGrade = {};
    posCart.forEach(it => {
      if (it.unit === 'kg' || !it.gradeId) return;
      traysByGrade[it.gradeId] = (traysByGrade[it.gradeId] || 0) + (C.num(it.eggsCount) / ept);
    });

    posCart.forEach(it => {
      if (it.unit === 'kg') {
        it.total = C.round2(C.num(it.qty) * C.num(it.unitPrice));
        return;
      }
      const g = (C.state.grades && C.state.grades[it.gradeId]) || C.DEFAULT_GRADES[it.gradeId];
      if (!g) return;
      it.eggsCount = C.unitToEggs(it.qty, it.unit, cfg);
      if (!it.manualPrice) {
        it.unitPrice = calcGradeUnitPrice(g, it.unit, traysByGrade[it.gradeId] || 0, cust);
      }
      it.total = C.round2(C.num(it.qty) * C.num(it.unitPrice));
    });
  }

  function getPOSCartSummary() {
    recalculateCartPrices();
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const ept = Math.max(1, C.num(cfg.eggsPerTray, 30));
    let goodsTotal = 0;
    let totalEggs = 0;
    let traysCount = 0;

    posCart.forEach(it => {
      goodsTotal = C.round2(goodsTotal + C.num(it.total));
      totalEggs += C.num(it.eggsCount);
      if (it.unit === 'tray') traysCount += C.num(it.qty);
      else if (it.unit === 'stack') traysCount += C.num(it.qty) * C.num(cfg.traysPerStack, 10);
      else if (it.unit === 'egg') traysCount += Math.floor(C.num(it.qty) / ept);
    });

    const traysOut = posUsePlasticTray ? Math.round(traysCount) : 0;
    const traysRet = Math.max(0, Math.round(C.num(posTraysReturned, 0)));
    const netTraysDiff = traysOut - traysRet;
    const depositUnit = Math.max(0, C.num(cfg.trayDepositFee, 15));
    const depositCharged = (posChargeDeposit && netTraysDiff > 0) ? C.round2(netTraysDiff * depositUnit) : 0;
    const depositRefunded = (posChargeDeposit && netTraysDiff < 0) ? C.round2(Math.abs(netTraysDiff) * depositUnit) : 0;
    const grandPayable = C.round2(Math.max(0, goodsTotal + depositCharged - depositRefunded));

    return {
      goodsTotal,
      totalEggs,
      traysOut,
      traysReturned: traysRet,
      netTraysDiff,
      depositCharged,
      depositRefunded,
      grandPayable
    };
  }

  // ================= POS Cart Actions =================
  function addToPOS(gradeId, unit, qty) {
    const g = (C.state.grades && C.state.grades[gradeId]) || C.DEFAULT_GRADES[gradeId];
    if (!g) return;
    const addQty = Math.max(1, C.num(qty, 1));
    const existing = posCart.find(x => x.gradeId === gradeId && x.unit === unit && !x.manualPrice);
    if (existing) {
      existing.qty = C.round2(existing.qty + addQty);
    } else {
      posCart.push({
        gradeId: g.id,
        name: g.name,
        unit: unit || 'tray',
        qty: addQty,
        eggsCount: C.unitToEggs(addQty, unit || 'tray'),
        unitPrice: 0,
        total: 0,
        vatCategory: g.vatCategory || 'exempt',
        manualPrice: false
      });
    }
    C.playAlertBeep('ding', 0.35);
    renderPOS();
  }

  function addBulkWeightToPOS() {
    const gross = C.num(document.getElementById('pos-bulk-gross')?.value, 0);
    const tare = C.num(document.getElementById('pos-bulk-tare')?.value, 0);
    const priceKg = C.num(document.getElementById('pos-bulk-price')?.value, 0);
    const gradeId = document.getElementById('pos-bulk-grade')?.value || '';
    const estEggs = Math.max(0, Math.round(C.num(document.getElementById('pos-bulk-eggs')?.value, 0)));
    const netKg = C.round2(gross - tare);
    if (netKg <= 0 || priceKg <= 0) {
      return C.toast('กรุณากรอกน้ำหนักสุทธิและราคาต่อกิโลกรัมให้ถูกต้องครับ', 'warn');
    }
    posCart.push({
      gradeId,
      name: `ไข่คละชั่งกิโล (ชั่ง ${gross}−ภาชนะ ${tare} = ${netKg} กก.)`,
      unit: 'kg',
      qty: netKg,
      eggsCount: estEggs,
      unitPrice: priceKg,
      total: C.round2(netKg * priceKg),
      vatCategory: 'exempt',
      manualPrice: true
    });
    const elG = document.getElementById('pos-bulk-gross');
    const elE = document.getElementById('pos-bulk-eggs');
    if (elG) elG.value = '';
    if (elE) elE.value = '';
    C.toast(`➕ เพิ่มไข่ชั่งกิโล ${netKg} กก. ลงตะกร้าแล้ว`, 'success');
    renderPOS();
  }

  function changePOSQty(idx, delta) {
    if (!posCart[idx]) return;
    const step = posCart[idx].unit === 'kg' ? 0.5 : 1;
    posCart[idx].qty = C.round2(posCart[idx].qty + (delta * step));
    if (posCart[idx].qty <= 0) posCart.splice(idx, 1);
    renderPOS();
  }

  function editPOSItemPrice(idx) {
    if (!posCart[idx]) return;
    if (!C.canAccess('price_edit') && C.state.currentRole !== 'owner') {
      return C.toast('🔒 เฉพาะเจ้าของร้านเท่านั้นที่แก้ราคาหน้า POS ได้', 'warn');
    }
    const it = posCart[idx];
    const ans = prompt(`แก้ราคาต่อหน่วยของ "${it.name}" (ปัจจุบัน ${it.unitPrice} บ.):`, String(it.unitPrice));
    if (ans === null) return;
    const nextPrice = C.round2(C.num(ans, -1));
    if (nextPrice < 0) return C.toast('ราคาไม่ถูกต้อง', 'error');
    const oldPrice = it.unitPrice;
    it.unitPrice = nextPrice;
    it.manualPrice = true;
    C.logAudit('POS_PRICE_OVERRIDE', `แก้ราคา ${it.name} จาก ${oldPrice} -> ${nextPrice} บ.`);
    renderPOS();
  }

  function clearPOSCart() {
    posCart = [];
    posTraysReturned = 0;
    posCashReceived = '';
    posNote = '';
    renderPOS();
  }

  function setPOSField(field, val) {
    if (field === 'tier') posPriceTier = val;
    else if (field === 'customer') {
      posSelectedCustomerPhone = val;
      const cust = getSelectedCustomer();
      if (cust && cust.tier === 'wholesale') posPriceTier = 'wholesale';
    } else if (field === 'orderType') posOrderType = val;
    else if (field === 'payMethod') posPayMethod = val;
    else if (field === 'plasticTray') posUsePlasticTray = Boolean(val);
    else if (field === 'traysReturned') posTraysReturned = Math.max(0, Math.round(C.num(val, 0)));
    else if (field === 'chargeDeposit') posChargeDeposit = Boolean(val);
    else if (field === 'cashReceived') { posCashReceived = val; updatePOSChangeOnly(); return; }
    else if (field === 'note') { posNote = val; return; }
    renderPOS();
  }

  function updatePOSChangeOnly() {
    const sum = getPOSCartSummary();
    const recv = C.num(posCashReceived, 0);
    const chEl = document.getElementById('pos-change-display');
    if (!chEl) return;
    if (recv <= 0) {
      chEl.textContent = '0 บ.';
      chEl.className = 'font-extrabold text-emerald-700';
      return;
    }
    const diff = C.round2(recv - sum.grandPayable);
    if (diff >= 0) {
      chEl.textContent = `${C.fmtMoney(diff)} บ.`;
      chEl.className = 'font-extrabold text-emerald-700';
    } else {
      chEl.textContent = `ขาดอีก ${C.fmtMoney(Math.abs(diff))} บ.`;
      chEl.className = 'font-extrabold text-rose-600';
    }
  }

  // ================= POS Checkout & Auto Accounting =================
  async function submitPOSCheckout(shouldPrint) {
    if (isSubmittingPOS) return;
    if (posCart.length === 0) return C.toast('กรุณาเลือกสินค้าลงตะกร้าก่อนครับ', 'warn');

    const sum = getPOSCartSummary();
    const cust = getSelectedCustomer();
    const walkName = (document.getElementById('pos-walkin-name')?.value || '').trim();
    const walkPhone = C.normalizePhone(document.getElementById('pos-walkin-phone')?.value || '');
    const customerName = (cust && cust.name) || walkName || 'ลูกค้าหน้าร้าน (POS)';
    const customerPhone = (cust && cust.phone) || walkPhone;

    if (posPayMethod === 'credit') {
      if (!cust) {
        return C.toast('การลงบิลเชื่อต้องเลือกลูกค้าประจำจากรายชื่อก่อนครับ', 'warn');
      }
      const limit = C.num(cust.creditLimit, 0);
      const nextBal = C.round2(C.num(cust.creditBalance, 0) + sum.grandPayable);
      if (limit <= 0) {
        return C.toast(`ลูกค้า "${cust.name}" ยังไม่ได้รับอนุมัติวงเงินเชื่อ`, 'error');
      }
      if (nextBal > limit) {
        const ok = confirm(`⚠️ ยอดเชื่อใหม่ (${C.fmtMoney(nextBal)} บ.) เกินวงเงินที่ตั้งไว้ (${C.fmtMoney(limit)} บ.)\nยืนยันเปิดบิลเชื่อต่อหรือไม่?`);
        if (!ok) return;
      }
    }

    isSubmittingPOS = true;
    renderPOS();

    try {
      const now = Date.now();
      const orderId = C.genCode('POS');
      const isCredit = posPayMethod === 'credit';
      const isDelivery = posOrderType === 'delivery';

      const payload = {
        orderId,
        channel: 'pos',
        orderType: posOrderType,
        customerName,
        customerPhone,
        priceTier: posPriceTier,
        items: posCart.map(it => ({
          gradeId: it.gradeId || '',
          name: it.name,
          unit: it.unit,
          qty: it.qty,
          eggsCount: C.num(it.eggsCount),
          unitPrice: it.unitPrice,
          total: it.total,
          vatCategory: it.vatCategory || 'exempt'
        })),
        goodsTotal: sum.goodsTotal,
        deliveryFee: 0,
        discount: 0,
        traysOut: sum.traysOut,
        traysReturned: sum.traysReturned,
        trayDepositCharged: sum.depositCharged,
        trayDepositRefunded: sum.depositRefunded,
        total: sum.goodsTotal,
        grandPayable: sum.grandPayable,
        payMethod: posPayMethod,
        paymentStatus: isCredit ? 'unpaid' : 'paid',
        paidAmount: isCredit ? 0 : sum.grandPayable,
        status: isDelivery ? 'confirmed' : 'completed',
        deliveryStatus: isDelivery ? 'waiting' : 'none',
        stockDeducted: true,
        ledgerPosted: true,
        note: posNote.trim(),
        actor: (C.state.currentStaff && C.state.currentStaff.name) || C.state.currentRole || 'owner',
        createdAt: now,
        paidAt: isCredit ? 0 : now
      };

      const pushed = await C.safePush('orders', payload);

      // 1. Deduct FIFO stock per grade
      for (const it of payload.items) {
        if (it.gradeId && C.num(it.eggsCount) > 0) {
          await C.deductFIFO(it.gradeId, it.eggsCount);
        }
      }

      // 2. Update plastic tray pool & customer balances
      if (sum.netTraysDiff !== 0) {
        await updatePlasticTrayPool({ inStockDelta: -sum.netTraysDiff, withCustomersDelta: +sum.netTraysDiff });
      }
      if (customerPhone) {
        await C.adjustCustomerBalances(customerPhone, {
          name: customerName,
          creditDelta: isCredit ? +sum.grandPayable : 0,
          traysDelta: sum.netTraysDiff
        });
      }

      // 3. Auto-post to Accounting Ledger (Split VAT Exempt vs Vatable + Tray Deposits)
      await postOrderFinancials(pushed.key, payload, isCredit ? 'ar_credit' : (posPayMethod === 'promptpay' ? 'bankTransfer' : 'shopCash'));

      C.playAlertBeep('cash', 0.7);
      C.toast(`✅ เปิดบิล #${orderId} สำเร็จ (${C.fmtMoney(sum.grandPayable)} บ.)`, 'success');

      const savedOrder = Object.assign({ key: pushed.key }, payload);
      clearPOSCart();
      if (shouldPrint) printEggReceipt(savedOrder);
    } catch (err) {
      C.toast('❌ บันทึกบิลไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isSubmittingPOS = false;
      renderPOS();
    }
  }

  async function postOrderFinancials(orderKey, order, walletKey) {
    const items = Array.isArray(order.items) ? order.items : [];
    let exemptSum = 0;
    let vatableSum = 0;
    items.forEach(it => {
      if (it.vatCategory === 'vatable') vatableSum = C.round2(vatableSum + C.num(it.total));
      else exemptSum = C.round2(exemptSum + C.num(it.total));
    });
    const disc = C.num(order.discount, 0);
    if (disc > 0) {
      if (exemptSum >= disc) exemptSum = C.round2(exemptSum - disc);
      else {
        const rem = C.round2(disc - exemptSum);
        exemptSum = 0;
        vatableSum = Math.max(0, C.round2(vatableSum - rem));
      }
    }
    const deliv = C.num(order.deliveryFee, 0);
    if (deliv > 0) vatableSum = C.round2(vatableSum + deliv);

    const costCenter = order.orderType === 'delivery' ? 'delivery' : 'retail';
    if (exemptSum > 0) {
      await C.postLedger({
        type: 'income',
        costCenter,
        category: order.priceTier === 'wholesale' ? 'ขายไข่สดส่ง' : 'ขายไข่สดปลีก',
        vatCategory: 'exempt',
        wallet: walletKey,
        amount: exemptSum,
        refType: 'order',
        refId: order.orderId || orderKey,
        note: `${order.customerName || 'ลูกค้า'} (#${order.orderId || orderKey.slice(-6)})`
      });
    }
    if (vatableSum > 0) {
      await C.postLedger({
        type: 'income',
        costCenter,
        category: 'สินค้าแปรรูป / ค่าจัดส่ง',
        vatCategory: 'vatable',
        wallet: walletKey,
        amount: vatableSum,
        refType: 'order',
        refId: order.orderId || orderKey,
        note: `${order.customerName || 'ลูกค้า'} (#${order.orderId || orderKey.slice(-6)})`
      });
    }

    // Separate tray deposit liability from sales income!
    if (C.num(order.trayDepositCharged) > 0) {
      await C.postLedger({
        type: 'deposit_in',
        costCenter: 'retail',
        category: 'รับเงินมัดจำแผงพลาสติก',
        vatCategory: 'none',
        wallet: walletKey === 'ar_credit' ? 'none' : walletKey,
        amount: order.trayDepositCharged,
        refType: 'order',
        refId: order.orderId || orderKey,
        note: `มัดจำแผง ${order.customerName || ''}`
      });
    }
    if (C.num(order.trayDepositRefunded) > 0) {
      await C.postLedger({
        type: 'deposit_out',
        costCenter: 'retail',
        category: 'คืนเงินมัดจำแผงพลาสติก',
        vatCategory: 'none',
        wallet: walletKey === 'ar_credit' ? 'none' : walletKey,
        amount: order.trayDepositRefunded,
        refType: 'order',
        refId: order.orderId || orderKey,
        note: `คืนมัดจำแผง ${order.customerName || ''}`
      });
    }
  }

  function updatePlasticTrayPool(deltas) {
    if (!C.eggRef) return Promise.resolve();
    return C.eggRef.child('packaging/plastic_tray').transaction(cur => {
      const p = cur && typeof cur === 'object' ? cur : {
        id: 'plastic_tray', name: 'แผงพลาสติกหมุนเวียน', totalOwned: 200,
        inStock: 200, onTruck: 0, withCustomers: 0, damaged: 0, unitCost: 25, type: 'reusable'
      };
      p.inStock = Math.max(0, Math.round(C.num(p.inStock) + C.num(deltas.inStockDelta)));
      p.onTruck = Math.max(0, Math.round(C.num(p.onTruck) + C.num(deltas.onTruckDelta)));
      p.withCustomers = Math.max(0, Math.round(C.num(p.withCustomers) + C.num(deltas.withCustomersDelta)));
      p.damaged = Math.max(0, Math.round(C.num(p.damaged) + C.num(deltas.damagedDelta)));
      return p;
    });
  }

  // ================= Online Order Management =================
  async function confirmOnlineOrder(orderKey) {
    const o = C.state.orders && C.state.orders[orderKey];
    if (!o) return;
    const updates = {};

    // Deduct stock ONLY if not yet deducted
    if (!o.stockDeducted) {
      for (const it of (o.items || [])) {
        if (it.gradeId && C.num(it.eggsCount) > 0) {
          await C.deductFIFO(it.gradeId, it.eggsCount);
        }
      }
      updates.stockDeducted = true;
    }

    const isCredit = o.payMethod === 'credit';
    const isTransfer = o.payMethod === 'promptpay' || o.payMethod === 'transfer';

    if (o.paymentStatus !== 'paid' && !isCredit) {
      updates.paymentStatus = 'paid';
      updates.paidAmount = C.num(o.grandPayable || o.total);
      updates.paidAt = Date.now();
    }
    if (o.status === 'pending') {
      updates.status = o.orderType === 'delivery' ? 'confirmed' : 'completed';
    }

    // Post ledger ONLY if not yet posted
    if (!o.ledgerPosted) {
      const wallet = isCredit ? 'ar_credit' : (isTransfer ? 'bankTransfer' : 'shopCash');
      await postOrderFinancials(orderKey, o, wallet);
      if (o.customerPhone && (isCredit || C.num(o.traysOut) > 0 || C.num(o.traysReturned) > 0)) {
        await C.adjustCustomerBalances(o.customerPhone, {
          name: o.customerName,
          creditDelta: isCredit ? +C.num(o.grandPayable || o.total) : 0,
          traysDelta: Math.round(C.num(o.traysOut) - C.num(o.traysReturned))
        });
      }
      updates.ledgerPosted = true;
    }

    await C.safeUpdate(`orders/${orderKey}`, updates);
    C.toast(`✅ ยืนยันออเดอร์ #${o.orderId || orderKey.slice(-6)} เรียบร้อย`, 'success');
  }

  async function markOrderCompleted(orderKey) {
    const o = C.state.orders && C.state.orders[orderKey];
    if (!o) return;
    if (!o.ledgerPosted) {
      await confirmOnlineOrder(orderKey);
    }
    await C.safeUpdate(`orders/${orderKey}`, {
      status: 'completed',
      deliveryStatus: o.orderType === 'delivery' ? 'delivered' : (o.deliveryStatus || 'none'),
      deliveredAt: Date.now()
    });
    C.toast('✅ ปิดงานออเดอร์เรียบร้อยแล้ว', 'success');
  }

  async function cancelOrDeleteOrder(orderKey) {
    const o = C.state.orders && C.state.orders[orderKey];
    if (!o) return;
    const msg = o.ledgerPosted
      ? '⚠️ ออเดอร์นี้ลงบัญชีและตัดสต็อกแล้ว!\nกดตกลงเพื่อ "ยกเลิกบิล + คืนสต็อกไข่" (ระบบจะเก็บประวัติไว้ในถังขยะ)'
      : 'ยืนยันยกเลิกและลบออเดอร์นี้?';
    if (!confirm(msg)) return;

    // Restore stock if previously deducted and not yet restored
    if (o.stockDeducted && !o.stockRestored) {
      for (const it of (o.items || [])) {
        if (it.gradeId && C.num(it.eggsCount) > 0) {
          await C.adjustGradeStock(it.gradeId, +C.num(it.eggsCount));
        }
      }
    }
    // Reverse unpaid credit balance if credit order
    if (o.ledgerPosted && o.payMethod === 'credit' && o.paymentStatus !== 'paid' && o.customerPhone) {
      await C.adjustCustomerBalances(o.customerPhone, { creditDelta: -C.num(o.grandPayable || o.total) });
    }

    await C.softDelete(`orders/${orderKey}`, Object.assign({}, o, { stockRestored: true }), 'ยกเลิกออเดอร์');
    C.toast('🗑️ ยกเลิกออเดอร์และคืนสต็อกแล้ว', 'info');
  }

  // ================= Standing Orders (1-Click Recurring Generator) =================
  async function generateTodayStandingOrders() {
    const today = C.formatLocalYMD();
    const dayOfWeek = new Date().getDay(); // 0=Sun ... 6=Sat
    const custs = getCustomersList();
    const existingToday = getOrdersList().filter(o =>
      o.channel === 'subscription' && o.status !== 'cancelled' && C.formatLocalYMD(o.createdAt) === today
    );

    let created = 0;
    for (const cust of custs) {
      const sub = cust.recurring;
      if (!sub || !sub.active || !Array.isArray(sub.days) || !sub.days.includes(dayOfWeek)) continue;
      if (!Array.isArray(sub.items) || sub.items.length === 0) continue;
      const already = existingToday.some(o => C.normalizePhone(o.customerPhone) === C.normalizePhone(cust.phone));
      if (already) continue;

      const items = sub.items.map(it => {
        const g = (C.state.grades && C.state.grades[it.gradeId]) || C.DEFAULT_GRADES[it.gradeId];
        if (!g) return null;
        const unit = it.unit || 'tray';
        const qty = Math.max(1, C.num(it.qty, 1));
        const unitPrice = calcGradeUnitPrice(g, unit, unit === 'tray' ? qty : 0, cust, 'wholesale');
        return {
          gradeId: g.id,
          name: g.name,
          unit,
          qty,
          eggsCount: C.unitToEggs(qty, unit),
          unitPrice,
          total: C.round2(qty * unitPrice),
          vatCategory: g.vatCategory || 'exempt'
        };
      }).filter(Boolean);

      if (items.length === 0) continue;
      const goodsTotal = C.round2(items.reduce((s, x) => s + x.total, 0));
      const traysOut = items.reduce((s, x) => s + (x.unit === 'tray' ? x.qty : 0), 0);

      await C.safePush('orders', {
        orderId: C.genCode('SUB'),
        channel: 'subscription',
        orderType: sub.orderType || 'delivery',
        customerName: cust.name,
        customerPhone: cust.phone,
        deliveryAddress: cust.address || '',
        deliveryLat: cust.lat || null,
        deliveryLng: cust.lng || null,
        priceTier: 'wholesale',
        items,
        goodsTotal,
        deliveryFee: 0,
        discount: 0,
        traysOut,
        traysReturned: 0,
        total: goodsTotal,
        grandPayable: goodsTotal,
        payMethod: sub.payMethod || 'credit',
        paymentStatus: 'unpaid',
        status: 'confirmed',
        deliveryStatus: (sub.orderType || 'delivery') === 'delivery' ? 'waiting' : 'none',
        stockDeducted: false,
        ledgerPosted: false,
        note: 'สร้างอัตโนมัติจากรอบสั่งประจำ',
        createdAt: Date.now()
      });
      created++;
    }

    if (created > 0) C.toast(`📅 สร้างออเดอร์สั่งประจำวันนี้แล้ว ${created} ร้าน`, 'success');
    else C.toast('วันนี้ไม่มีรอบลูกค้าสั่งประจำที่ต้องสร้างเพิ่มครับ', 'info');
  }

  // ================= Broadcast Daily Egg Prices (LINE Text) =================
  function copyDailyPriceBroadcast() {
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const grades = getSortedGrades().filter(g => g.active !== false);
    const todayTh = new Date().toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
    const lines = [
      `🥚 อัปเดตราคาไข่สดประจำวันที่ ${todayTh}`,
      `🏡 ${cfg.farmName || C.SHOP_ID}`,
      `━━━━━━━━━━━━━━━`
    ];
    grades.forEach(g => {
      const wsTxt = C.num(g.wholesaleTray) > 0 && C.num(g.wholesaleTray) < C.num(g.retailTray)
        ? ` | ส่ง(${g.wholesaleMinTrays || 5}+แผง) ${C.fmtMoney(g.wholesaleTray)} บ.`
        : '';
      const stockMark = C.num(g.stockEggs) <= 0 ? ' [หมด]' : '';
      lines.push(`• ${g.name}: แผงละ ${C.fmtMoney(g.retailTray)} บ.${wsTxt}${stockMark}`);
    });
    lines.push(`━━━━━━━━━━━━━━━`);
    const baseDir = global.location.origin + global.location.pathname.replace(/\/[^\/]*$/, '');
    lines.push(`🛒 สั่งออนไลน์ได้ทันที: ${baseDir}/egg.html?shop=${encodeURIComponent(C.SHOP_ID)}`);
    const text = lines.join('\n');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => C.toast('📋 คัดลอกราคาไข่ประจำวันแล้ว วางส่งกลุ่ม LINE ได้เลย!', 'success'));
    } else {
      prompt('คัดลอกข้อความราคาไข่ด้านล่าง:', text);
    }
  }

  // ================= Dispatch Board & Route Settlement =================
  function toggleDispatchOrder(orderKey) {
    if (selectedDispatchKeys.has(orderKey)) selectedDispatchKeys.delete(orderKey);
    else selectedDispatchKeys.add(orderKey);
    renderDispatch();
  }

  async function createDeliveryRoute() {
    if (isDispatchBusy) return;
    const driverId = document.getElementById('disp-driver-sel')?.value || '';
    const driver = driverId && C.state.drivers ? C.state.drivers[driverId] : null;
    if (!driver) return C.toast('กรุณาเลือกคนขับรถก่อนครับ', 'warn');

    const keys = Array.from(selectedDispatchKeys).filter(k => C.state.orders && C.state.orders[k]);
    if (keys.length === 0) return C.toast('กรุณาติ๊กเลือกออเดอร์จัดส่งอย่างน้อย 1 บิลครับ', 'warn');

    // Read spare stock inputs (trays -> eggs)
    const spareLoaded = {};
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    document.querySelectorAll('[data-spare-grade]').forEach(inp => {
      const gid = inp.getAttribute('data-spare-grade');
      const trays = Math.max(0, Math.round(C.num(inp.value, 0)));
      if (gid && trays > 0) spareLoaded[gid] = C.unitToEggs(trays, 'tray', cfg);
    });

    isDispatchBusy = true;
    try {
      const routeCode = C.genCode('RT');
      const routeData = {
        routeCode,
        date: C.formatLocalYMD(),
        driverId,
        driverName: driver.name,
        vehicle: driver.vehicle || 'truck',
        commPerTray: C.num(driver.commPerTray, 0),
        status: 'loading', // loading -> delivering -> pending_settle -> settled
        orderKeys: keys,
        spareLoaded,
        spareStockDeducted: true,
        spareSold: {},
        brokenEggs: {},
        cashCollected: 0,
        transferCollected: 0,
        creditTotal: 0,
        traysOutTotal: 0,
        traysReturnedTotal: 0,
        tripExpense: 0,
        tripExpenseNote: '',
        createdAt: Date.now(),
        startedAt: 0,
        settledAt: 0
      };

      const pushed = await C.safePush('routes', routeData);

      // Deduct spare stock from warehouse into truck
      for (const [gid, eggs] of Object.entries(spareLoaded)) {
        if (eggs > 0) await C.deductFIFO(gid, eggs);
      }

      // Bind selected orders to this route (and deduct order stock if not deducted yet)
      let totalOrderTrays = 0;
      const updates = {};
      for (const k of keys) {
        const o = C.state.orders[k];
        if (!o) continue;
        if (!o.stockDeducted) {
          for (const it of (o.items || [])) {
            if (it.gradeId && C.num(it.eggsCount) > 0) await C.deductFIFO(it.gradeId, it.eggsCount);
          }
          updates[`orders/${k}/stockDeducted`] = true;
        }
        updates[`orders/${k}/routeId`] = pushed.key;
        updates[`orders/${k}/driverId`] = driverId;
        updates[`orders/${k}/driverName`] = driver.name;
        updates[`orders/${k}/deliveryStatus`] = 'waiting';
        totalOrderTrays += C.num(o.traysOut);
      }
      updates[`routes/${pushed.key}/traysOutTotal`] = totalOrderTrays;
      await C.eggRef.update(updates);

      if (totalOrderTrays > 0) {
        await updatePlasticTrayPool({ inStockDelta: -totalOrderTrays, onTruckDelta: +totalOrderTrays });
      }

      selectedDispatchKeys.clear();
      if (window.SapsongPWA && window.SapsongPWA.triggerShopPush) {
        window.SapsongPWA.triggerShopPush(
          C.SHOP_ID,
          `🚚 รอบรถส่งไข่ใหม่ ${routeCode}`,
          `คนขับ ${driver.name} • ${keys.length} บิล (${totalOrderTrays} แผง)`,
          `./egg-rider.html?shop=${encodeURIComponent(C.SHOP_ID)}`
        );
      }
      C.toast(`🚚 สร้างรอบรถ ${routeCode} (${keys.length} บิล) ส่งให้ ${driver.name} แล้ว`, 'success');
      renderDispatch();
    } catch (err) {
      C.toast('❌ สร้างรอบรถไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isDispatchBusy = false;
    }
  }

  async function settleDeliveryRoute(routeId) {
    if (isDispatchBusy) return;
    const rt = C.state.routes && C.state.routes[routeId];
    if (!rt || rt.status === 'settled') return;

    const netCash = C.round2(C.num(rt.cashCollected) - C.num(rt.tripExpense));
    if (!confirm(`ยืนยันรับยอดปิดรอบรถ #${rt.routeCode || routeId.slice(-6)} (${rt.driverName})?\n\n💵 เงินสดรับสุทธิ: ${C.fmtMoney(netCash)} บ.\n📱 ยอดโอน: ${C.fmtMoney(rt.transferCollected)} บ.\n📑 บิลเชื่อ: ${C.fmtMoney(rt.creditTotal)} บ.\n📦 แผงพลาสติกเก็บคืน: ${C.fmtInt(rt.traysReturnedTotal)} แผง`)) {
      return;
    }

    isDispatchBusy = true;
    try {
      const orderKeys = Array.isArray(rt.orderKeys) ? rt.orderKeys : [];
      let deliveredTrays = 0;

      // 1. Finalize all delivered orders in this route into accounting (once!)
      for (const k of orderKeys) {
        const o = C.state.orders && C.state.orders[k];
        if (!o || o.status === 'cancelled') continue;
        if (o.deliveryStatus === 'delivered' || o.status === 'completed') {
          const ept = Math.max(1, C.num(C.state.config.eggsPerTray, 30));
          const orderEggs = (o.items || []).reduce((s, x) => s + C.num(x.eggsCount), 0);
          deliveredTrays += Math.round(orderEggs / ept);

          if (!o.ledgerPosted) {
            const isCredit = o.payMethod === 'credit';
            const isTransfer = o.payMethod === 'promptpay' || o.payMethod === 'transfer';
            const wallet = isCredit ? 'ar_credit' : (isTransfer ? 'bankTransfer' : 'shopCash');
            await postOrderFinancials(k, o, wallet);
            if (o.customerPhone) {
              await C.adjustCustomerBalances(o.customerPhone, {
                name: o.customerName,
                creditDelta: isCredit ? +C.num(o.grandPayable || o.total) : 0,
                traysDelta: Math.round(C.num(o.traysOut) - C.num(o.traysReturned))
              });
            }
            await C.safeUpdate(`orders/${k}`, { ledgerPosted: true, status: 'completed' });
          }
        }
      }

      // 2. Return leftover spare eggs to warehouse & log broken loss
      const spareLoaded = rt.spareLoaded || {};
      const spareSold = rt.spareSold || {};
      const brokenEggs = rt.brokenEggs || {};
      let totalBrokenLoss = 0;
      const defaultEggCost = C.num(C.state.config.marketBenchmarkEgg, 3.2);

      for (const [gid, loadedEggs] of Object.entries(spareLoaded)) {
        const sold = C.num(spareSold[gid], 0);
        const brk = C.num(brokenEggs[gid], 0);
        const leftover = Math.max(0, Math.round(C.num(loadedEggs) - sold - brk));
        if (leftover > 0) {
          await C.adjustGradeStock(gid, +leftover);
        }
      }
      for (const [gid, brk] of Object.entries(brokenEggs)) {
        const b = Math.max(0, Math.round(C.num(brk, 0)));
        if (b > 0) totalBrokenLoss = C.round2(totalBrokenLoss + b * defaultEggCost);
      }

      if (totalBrokenLoss > 0) {
        await C.postLedger({
          type: 'loss',
          costCenter: 'delivery',
          category: 'ไข่แตกเสียหายระหว่างขนส่ง',
          vatCategory: 'none',
          wallet: 'none',
          amount: totalBrokenLoss,
          refType: 'route',
          refId: rt.routeCode || routeId,
          note: `รอบรถ ${rt.driverName}`
        });
      }

      // 3. Post trip expense (fuel/toll) from cash collected
      if (C.num(rt.tripExpense) > 0) {
        await C.postLedger({
          type: 'expense',
          costCenter: 'delivery',
          category: 'ค่าน้ำมัน/ค่าทางด่วนสายส่ง',
          vatCategory: 'none',
          wallet: 'shopCash',
          amount: C.num(rt.tripExpense),
          refType: 'route',
          refId: rt.routeCode || routeId,
          note: rt.tripExpenseNote || `ค่าน้ำมันรอบรถ ${rt.driverName}`
        });
      }

      // 4. Update plastic tray pool (truck -> warehouse & customers)
      const outT = C.num(rt.traysOutTotal, 0);
      const retT = C.num(rt.traysReturnedTotal, 0);
      await updatePlasticTrayPool({
        onTruckDelta: -outT,
        inStockDelta: +retT,
        withCustomersDelta: Math.max(0, outT - retT)
      });

      // 5. Auto-credit driver commission per tray into HR piecework (if commPerTray > 0)
      const commRate = C.num(rt.commPerTray, 0);
      if (commRate > 0 && deliveredTrays > 0) {
        const commAmt = C.round2(commRate * deliveredTrays);
        await C.safePush('hr/piecework', {
          empId: rt.driverId,
          empName: rt.driverName,
          date: rt.date || C.formatLocalYMD(),
          title: `ค่าเที่ยวส่งไข่รอบ ${rt.routeCode || ''} (${deliveredTrays} แผง × ${commRate} บ.)`,
          costCenter: 'delivery',
          amount: commAmt,
          createdAt: Date.now()
        });
      }

      await C.safeUpdate(`routes/${routeId}`, { status: 'settled', settledAt: Date.now() });
      await C.logAudit('ROUTE_SETTLED', `ปิดรอบรถ ${rt.routeCode} (${rt.driverName}) รับเงินสดสุทธิ ${netCash} บ.`);
      C.toast(`✅ ปิดรอบรถ ${rt.routeCode} ลงบัญชีและคืนสต็อกเรียบร้อย!`, 'success');
      renderDispatch();
    } catch (err) {
      C.toast('❌ ปิดรอบรถไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isDispatchBusy = false;
    }
  }

  // ================= Receipt Printing (Bluetooth + Clean Browser Print) =================
  function buildReceiptHTML(o) {
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const unitLabel = { stack: 'ตั้ง', tray: 'แผง', pack: 'แพ็ก', egg: 'ฟอง', kg: 'กก.' };
    const itemsHtml = (o.items || []).map(it => `
      <div style="display:flex;justify-content:space-between;gap:6px;margin:3px 0;">
        <span>${C.esc(it.name)} ×${C.fmtMoney(it.qty)} ${unitLabel[it.unit] || ''}</span>
        <span style="font-weight:700;white-space:nowrap;">${C.fmtMoney(it.total)}</span>
      </div>
    `).join('');

    const payTxt = o.payMethod === 'credit'
      ? 'ลงบิลเชื่อ (ยังไม่ชำระ)'
      : (o.payMethod === 'promptpay' ? 'โอน / พร้อมเพย์' : 'เงินสด');

    let qrImgHtml = '';
    const ppId = String(cfg.promptpayId || '').trim();
    const payable = C.num(o.grandPayable || o.total);
    if (ppId && payable > 0 && typeof global.QRCode !== 'undefined') {
      const tmp = document.createElement('div');
      if (C.renderQRToElement(tmp, C.buildPromptPayQR(ppId, payable), 150, true)) {
        const im = tmp.querySelector('img');
        if (im && im.src) {
          qrImgHtml = `
            <div style="text-align:center;border-top:1px dashed #333;margin-top:8px;padding-top:8px;">
              <div style="font-weight:700;font-size:12px;">สแกนพร้อมเพย์ ${C.fmtMoney(payable)} บาท</div>
              <img src="${im.src}" alt="PromptPay QR" style="width:150px;height:150px;display:block;margin:6px auto;">
              <div style="font-size:11px;font-family:monospace;">${C.esc(cfg.accountName || cfg.farmName)} • ${C.esc(ppId)}</div>
            </div>
          `;
        }
      }
    }

    return `
      <div style="font-family:Prompt,Tahoma,sans-serif;width:276px;margin:0 auto;padding:10px;color:#000;background:#fff;font-size:13px;line-height:1.45;">
        <div style="text-align:center;border-bottom:1px dashed #333;padding-bottom:6px;margin-bottom:6px;">
          <div style="font-size:16px;font-weight:800;">🥚 ${C.esc(cfg.farmName || C.SHOP_ID)}</div>
          <div style="font-size:11px;">${o.payMethod === 'credit' ? 'ใบส่งของ / ใบแจ้งหนี้ (บิลเชื่อ)' : 'ใบเสร็จรับเงิน / ใบส่งของ'}</div>
          <div style="font-size:11px;font-family:monospace;">#${C.esc(o.orderId || (o.key || '').slice(-6))} • ${C.formatThaiDateTime(o.createdAt)}</div>
        </div>
        <div style="font-size:12px;border-bottom:1px dashed #333;padding-bottom:6px;margin-bottom:6px;">
          <div><strong>ลูกค้า:</strong> ${C.esc(o.customerName || '-')} ${o.customerPhone ? `(${C.esc(o.customerPhone)})` : ''}</div>
          <div><strong>ชำระแบบ:</strong> ${payTxt}</div>
          ${(C.num(o.traysOut) > 0 || C.num(o.traysReturned) > 0) ? `<div><strong>แผงพลาสติก:</strong> ส่งออก ${C.num(o.traysOut)} • คืน ${C.num(o.traysReturned)} แผง</div>` : ''}
        </div>
        <div style="border-bottom:1px dashed #333;padding-bottom:6px;margin-bottom:6px;">
          ${itemsHtml}
          ${C.num(o.deliveryFee) > 0 ? `<div style="display:flex;justify-content:space-between;"><span>ค่าจัดส่ง</span><span>${C.fmtMoney(o.deliveryFee)}</span></div>` : ''}
          ${C.num(o.trayDepositCharged) > 0 ? `<div style="display:flex;justify-content:space-between;"><span>มัดจำแผงพลาสติก</span><span>+${C.fmtMoney(o.trayDepositCharged)}</span></div>` : ''}
          ${C.num(o.trayDepositRefunded) > 0 ? `<div style="display:flex;justify-content:space-between;"><span>คืนมัดจำแผง</span><span>-${C.fmtMoney(o.trayDepositRefunded)}</span></div>` : ''}
        </div>
        <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:800;">
          <span>ยอดสุทธิ</span>
          <span>${C.fmtMoney(payable)} บาท</span>
        </div>
        ${qrImgHtml}
        <div style="text-align:center;font-size:11px;margin-top:10px;border-top:1px dashed #333;padding-top:6px;">${C.esc(cfg.receiptFooter || 'ขอบคุณที่อุดหนุนครับ')}</div>
      </div>
    `;
  }

  function printEggReceipt(orderOrKey) {
    const o = typeof orderOrKey === 'string'
      ? (C.state.orders && C.state.orders[orderOrKey] ? Object.assign({ key: orderOrKey }, C.state.orders[orderOrKey]) : null)
      : orderOrKey;
    if (!o) return C.toast('ไม่พบข้อมูลบิลนี้', 'error');

    const html = buildReceiptHTML(o);
    if (global.SapsongBTPrinter && global.SapsongBTPrinter.isEnabled()) {
      global.SapsongBTPrinter.printHtml(html, '58mm').then(ok => {
        if (!ok) openPrintPopup(html, o.orderId || 'receipt');
      });
      return;
    }
    openPrintPopup(html, o.orderId || 'receipt');
  }

  function openPrintPopup(bodyHtml, title) {
    const w = global.open('', '_blank', 'width=360,height=660');
    if (!w) return C.toast('กรุณาอนุญาต Pop-up เพื่อพิมพ์ใบเสร็จครับ', 'warn');
    w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>${C.esc(title)}</title><link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;700;800&display=swap" rel="stylesheet"></head><body style="margin:0;background:#fff;">${bodyHtml}<script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script></body></html>`);
    w.document.close();
  }

  function copyOnlineBillLink(orderKey) {
    const o = C.state.orders && C.state.orders[orderKey];
    const billId = (o && o.orderId) || orderKey;
    const baseDir = global.location.origin + global.location.pathname.replace(/\/[^\/]*$/, '');
    const url = `${baseDir}/egg-receipt.html?shop=${encodeURIComponent(C.SHOP_ID)}&bill=${encodeURIComponent(billId)}`;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(() => C.toast('🔗 คัดลอกลิงก์บิลออนไลน์แล้ว ส่งให้ลูกค้าได้เลย!', 'success'));
    } else {
      prompt('ลิงก์บิลออนไลน์:', url);
    }
  }

  // ================= UI Renderers =================
  function renderPOS(containerId) {
    if (containerId) mounts.pos = containerId;
    const root = mounts.pos ? document.getElementById(mounts.pos) : null;
    if (!root) return;

    const grades = getSortedGrades().filter(g => g.active !== false);
    const customers = getCustomersList();
    const cust = getSelectedCustomer();
    const sum = getPOSCartSummary();
    const unitLbl = { stack: 'ตั้ง', tray: 'แผง', pack: 'แพ็ก', egg: 'ฟอง', kg: 'กก.' };

    const gradeCardsHtml = grades.map(g => {
      const disp = C.eggsToDisplay(g.stockEggs);
      const trayP = calcGradeUnitPrice(g, 'tray', 1, cust);
      const wsP = calcGradeUnitPrice(g, 'tray', 999, cust, 'wholesale');
      const isLow = C.num(g.stockEggs) < C.num(C.state.config.eggsPerTray, 30) * 3;
      return `
        <div class="bg-white rounded-2xl border border-slate-200 p-3 shadow-sm flex flex-col justify-between gap-2">
          <div class="flex items-start justify-between gap-1.5">
            <div class="min-w-0">
              <span class="inline-block w-2.5 h-2.5 rounded-full mr-1" style="background:${C.esc(g.color || '#f59e0b')}"></span>
              <span class="font-extrabold text-xs sm:text-sm text-slate-900">${C.esc(g.name)}</span>
              <div class="text-[11px] font-bold ${isLow ? 'text-rose-600' : 'text-slate-500'} mt-0.5">คงเหลือ: ${C.esc(disp.text)}</div>
            </div>
            <div class="text-right shrink-0">
              <div class="font-extrabold text-sm text-amber-700">${C.fmtMoney(trayP)} ฿</div>
              ${wsP < trayP ? `<div class="text-[10px] text-emerald-700 font-bold">ส่ง ${C.fmtMoney(wsP)}฿</div>` : ''}
            </div>
          </div>
          <div class="grid grid-cols-4 gap-1 text-[11px]">
            <button type="button" onclick="EggPOS.addToPOS('${C.esc(g.id)}','tray',1)" class="py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold">+1 แผง</button>
            <button type="button" onclick="EggPOS.addToPOS('${C.esc(g.id)}','tray',5)" class="py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-extrabold">+5 แผง</button>
            <button type="button" onclick="EggPOS.addToPOS('${C.esc(g.id)}','stack',1)" class="py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 font-extrabold">+1 ตั้ง</button>
            <button type="button" onclick="EggPOS.addToPOS('${C.esc(g.id)}','pack',1)" class="py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold">+แพ็ก</button>
          </div>
        </div>
      `;
    }).join('');

    const cartHtml = posCart.length === 0
      ? `<div class="text-center py-8 text-xs text-slate-400">แตะปุ่มเบอร์ไข่ด้านซ้ายเพื่อเพิ่มลงบิล</div>`
      : posCart.map((it, idx) => `
        <div class="flex items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs">
          <div class="min-w-0">
            <div class="font-bold text-slate-800 truncate">${C.esc(it.name)}</div>
            <div class="text-[11px] text-slate-500">
              ${C.fmtMoney(it.unitPrice)} บ./${unitLbl[it.unit] || ''} × ${C.fmtMoney(it.qty)} = <strong class="text-amber-700">${C.fmtMoney(it.total)} บ.</strong>
              <button type="button" onclick="EggPOS.editPOSItemPrice(${idx})" class="ml-1 text-sky-600 underline font-bold">แก้ราคา</button>
            </div>
          </div>
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" onclick="EggPOS.changePOSQty(${idx}, -1)" class="w-7 h-7 rounded-lg bg-white border font-extrabold">−</button>
            <span class="w-8 text-center font-extrabold">${C.fmtMoney(it.qty)}</span>
            <button type="button" onclick="EggPOS.changePOSQty(${idx}, 1)" class="w-7 h-7 rounded-lg bg-amber-500 text-white font-extrabold">+</button>
          </div>
        </div>
      `).join('');

    root.innerHTML = `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <!-- Left: Quick Grade Buttons + Bulk Weight -->
        <div class="lg:col-span-7 space-y-4">
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h2 class="font-extrabold text-base text-slate-900">🛒 POS ขายไข่หน้าร้าน / หน้าฟาร์ม</h2>
              <div class="flex gap-1 bg-slate-100 p-1 rounded-full text-xs">
                <button type="button" onclick="EggPOS.setPOSField('tier','auto')" class="px-3 py-1 rounded-full font-bold ${posPriceTier === 'auto' ? 'bg-slate-900 text-white' : 'text-slate-600'}">อัตโนมัติ</button>
                <button type="button" onclick="EggPOS.setPOSField('tier','retail')" class="px-3 py-1 rounded-full font-bold ${posPriceTier === 'retail' ? 'bg-amber-500 text-white' : 'text-slate-600'}">ปลีก</button>
                <button type="button" onclick="EggPOS.setPOSField('tier','wholesale')" class="px-3 py-1 rounded-full font-bold ${posPriceTier === 'wholesale' ? 'bg-emerald-600 text-white' : 'text-slate-600'}">ส่ง/VIP</button>
              </div>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${gradeCardsHtml}</div>
          </div>

          <!-- Bulk Weight Sales (ขายไข่คละชั่งกิโล) -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
            <div class="font-extrabold text-xs text-slate-800">⚖️ โหมดขายไข่คละชั่งกิโล (Bulk Weight)</div>
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              <input id="pos-bulk-gross" type="number" step="0.1" placeholder="นน.รวม (กก.)" class="px-3 py-2 border rounded-xl bg-slate-50">
              <input id="pos-bulk-tare" type="number" step="0.1" value="0" placeholder="หักภาชนะ (กก.)" class="px-3 py-2 border rounded-xl bg-slate-50">
              <input id="pos-bulk-price" type="number" step="0.5" placeholder="ราคา/กก. (บ.)" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold text-amber-700">
              <input id="pos-bulk-eggs" type="number" placeholder="ประมาณกี่ฟอง" class="px-3 py-2 border rounded-xl bg-slate-50">
              <button type="button" onclick="EggPOS.addBulkWeightToPOS()" class="col-span-2 sm:col-span-1 bg-slate-900 hover:bg-slate-800 text-amber-300 font-extrabold py-2 rounded-xl">+ ลงบิล</button>
            </div>
          </div>
        </div>

        <!-- Right: Cart & Checkout -->
        <div class="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between space-y-3">
          <div class="space-y-3">
            <div class="flex items-center justify-between border-b pb-2">
              <h3 class="font-extrabold text-sm text-slate-900">🧾 ตะกร้าขาย (${posCart.length} รายการ • ${C.esc(C.eggsToDisplay(sum.totalEggs).text)})</h3>
              <button type="button" onclick="EggPOS.clearPOSCart()" class="text-xs font-bold text-rose-600 hover:underline">ล้างบิล</button>
            </div>

            <!-- Customer Selector -->
            <div class="space-y-2 text-xs">
              <select onchange="EggPOS.setPOSField('customer', this.value)" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                <option value="">👤 ลูกค้าทั่วไป (Walk-in)</option>
                ${customers.map(c => `<option value="${C.esc(c.phone)}" ${posSelectedCustomerPhone === c.phone ? 'selected' : ''}>🏪 ${C.esc(c.name)} (${C.esc(c.phone)})${C.num(c.creditBalance) > 0 ? ` • ค้าง ${C.fmtMoney(c.creditBalance)}฿` : ''}</option>`).join('')}
              </select>
              ${cust ? `
                <div class="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex flex-wrap justify-between gap-1 text-[11px] font-bold text-amber-950">
                  <span>💳 ค้างเชื่อ: ${C.fmtMoney(cust.creditBalance)} / ${C.fmtMoney(cust.creditLimit)} บ.</span>
                  <span>📦 ยืมแผงค้าง: ${C.fmtInt(cust.borrowedTrays)} แผง</span>
                </div>
              ` : `
                <div class="grid grid-cols-2 gap-2">
                  <input id="pos-walkin-name" type="text" placeholder="ชื่อลูกค้า (ไม่บังคับ)" class="px-3 py-1.5 border rounded-xl bg-slate-50">
                  <input id="pos-walkin-phone" type="tel" placeholder="เบอร์โทร (ไม่บังคับ)" class="px-3 py-1.5 border rounded-xl bg-slate-50 font-mono">
                </div>
              `}
            </div>

            <!-- Cart Lines -->
            <div class="space-y-1.5 max-h-52 overflow-y-auto">${cartHtml}</div>

            <!-- Plastic Tray & Deposit Controls -->
            <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-2 text-xs">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <label class="flex items-center gap-1.5 font-bold text-slate-700 cursor-pointer">
                  <input type="checkbox" ${posUsePlasticTray ? 'checked' : ''} onchange="EggPOS.setPOSField('plasticTray', this.checked)" class="w-4 h-4 accent-amber-600">
                  ใช้แผงพลาสติกหมุนเวียน (ออก ${sum.traysOut} แผง)
                </label>
                <div class="flex items-center gap-1">
                  <span class="font-bold text-slate-600">คืนแผง:</span>
                  <input type="number" min="0" value="${posTraysReturned}" onchange="EggPOS.setPOSField('traysReturned', this.value)" class="w-16 px-2 py-1 border rounded-lg bg-white text-center font-bold">
                </div>
              </div>
              <label class="flex items-center gap-1.5 text-[11px] font-bold text-teal-800 cursor-pointer">
                <input type="checkbox" ${posChargeDeposit ? 'checked' : ''} onchange="EggPOS.setPOSField('chargeDeposit', this.checked)" class="w-3.5 h-3.5 accent-teal-600">
                คิด/คืนเงินมัดจำแผง (แผงละ ${C.fmtMoney(C.state.config.trayDepositFee || 15)} บ. — แยกบัญชีหนี้สิน)
              </label>
            </div>

            <!-- Payment & Delivery Type -->
            <div class="grid grid-cols-2 gap-2 text-xs">
              <select onchange="EggPOS.setPOSField('payMethod', this.value)" class="px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="cash" ${posPayMethod === 'cash' ? 'selected' : ''}>💵 เงินสด</option>
                <option value="promptpay" ${posPayMethod === 'promptpay' ? 'selected' : ''}>📱 โอน / พร้อมเพย์</option>
                <option value="credit" ${posPayMethod === 'credit' ? 'selected' : ''}>📑 ลงบิลเชื่อ (AR)</option>
              </select>
              <select onchange="EggPOS.setPOSField('orderType', this.value)" class="px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="pickup" ${posOrderType === 'pickup' ? 'selected' : ''}>🏪 รับหน้าร้าน/หน้าฟาร์ม</option>
                <option value="delivery" ${posOrderType === 'delivery' ? 'selected' : ''}>🚚 รอจัดสายส่ง</option>
              </select>
            </div>

            ${posPayMethod === 'cash' ? `
              <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-2.5 flex items-center justify-between gap-2 text-xs">
                <span class="font-bold text-emerald-950">💵 รับเงินมา:</span>
                <input type="number" value="${C.esc(posCashReceived)}" oninput="EggPOS.setPOSField('cashReceived', this.value)" placeholder="0" class="w-28 px-2.5 py-1 bg-white border rounded-lg text-right font-extrabold">
                <span class="font-bold">ทอน: <span id="pos-change-display" class="font-extrabold text-emerald-700">0 บ.</span></span>
              </div>
            ` : ''}

            <input type="text" value="${C.esc(posNote)}" oninput="EggPOS.setPOSField('note', this.value)" placeholder="📝 หมายเหตุบิล (ไม่บังคับ)" class="w-full px-3 py-2 border rounded-xl text-xs bg-slate-50">
          </div>

          <div class="space-y-2 pt-2 border-t">
            <div class="text-xs space-y-0.5 text-slate-600">
              <div class="flex justify-between"><span>ค่าไข่รวม</span><strong>${C.fmtMoney(sum.goodsTotal)} บ.</strong></div>
              ${sum.depositCharged > 0 ? `<div class="flex justify-between text-teal-700"><span>มัดจำแผง (หนี้สิน)</span><strong>+${C.fmtMoney(sum.depositCharged)} บ.</strong></div>` : ''}
              ${sum.depositRefunded > 0 ? `<div class="flex justify-between text-rose-700"><span>คืนมัดจำแผง</span><strong>-${C.fmtMoney(sum.depositRefunded)} บ.</strong></div>` : ''}
            </div>
            <div class="flex justify-between items-baseline">
              <span class="text-sm font-extrabold text-slate-900">ยอดสุทธิ</span>
              <span class="text-2xl font-extrabold text-amber-600">${C.fmtMoney(sum.grandPayable)} ฿</span>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" ${isSubmittingPOS ? 'disabled' : ''} onclick="EggPOS.submitPOSCheckout(false)" class="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white py-3 rounded-2xl font-extrabold text-xs sm:text-sm shadow">✅ บันทึกบิล</button>
              <button type="button" ${isSubmittingPOS ? 'disabled' : ''} onclick="EggPOS.submitPOSCheckout(true)" class="bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-amber-300 py-3 rounded-2xl font-extrabold text-xs sm:text-sm shadow">🖨️ บันทึก+พิมพ์</button>
            </div>
          </div>
        </div>
      </div>
    `;
    updatePOSChangeOnly();
  }

  function renderOrders(containerId) {
    if (containerId) mounts.orders = containerId;
    const root = mounts.orders ? document.getElementById(mounts.orders) : null;
    if (!root) return;

    const all = getOrdersList();
    const todayYMD = C.formatLocalYMD();
    const monthYM = todayYMD.slice(0, 7);
    const weekAgo = Date.now() - 7 * 86400000;

    const filtered = all.filter(o => {
      if (orderStatusFilter === 'active' && (o.status === 'completed' || o.status === 'cancelled')) return false;
      if (orderStatusFilter === 'completed' && o.status !== 'completed') return false;
      if (orderStatusFilter === 'cancelled' && o.status !== 'cancelled') return false;

      if (orderDateFilter === 'today' && C.formatLocalYMD(o.createdAt) !== todayYMD) return false;
      if (orderDateFilter === 'month' && C.formatLocalYM(o.createdAt) !== monthYM) return false;
      if (orderDateFilter === 'week' && C.num(o.createdAt) < weekAgo) return false;

      if (orderSearchQuery) {
        const hay = `${o.orderId || ''} ${o.customerName || ''} ${o.customerPhone || ''}`.toLowerCase();
        if (!hay.includes(orderSearchQuery.toLowerCase())) return false;
      }
      return true;
    });

    const sumMoney = filtered.reduce((s, o) => s + (o.status === 'cancelled' ? 0 : C.num(o.grandPayable || o.total)), 0);

    const cardsHtml = filtered.length === 0
      ? `<div class="col-span-full bg-white rounded-3xl p-10 text-center text-slate-400 text-sm border">ไม่มีออเดอร์ในเงื่อนไขที่เลือก</div>`
      : filtered.map(o => {
        const isPaid = o.paymentStatus === 'paid';
        const isDup = Boolean(o.slipTransRef && all.some(x => x.key !== o.key && x.status !== 'cancelled' && x.slipTransRef === o.slipTransRef));
        const payBadge = isPaid
          ? `<span class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold">✅ รับเงินแล้ว</span>`
          : (o.payMethod === 'credit'
            ? `<span class="bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full text-[10px] font-bold">📑 บิลเชื่อ</span>`
            : `<span class="bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full text-[10px] font-bold">⏳ รอชำระ/ตรวจสลิป</span>`);

        const itemsHtml = (o.items || []).map(it =>
          `<div class="flex justify-between"><span>• ${C.esc(it.name)} ×${C.fmtMoney(it.qty)}</span><span>${C.fmtMoney(it.total)} บ.</span></div>`
        ).join('');

        return `
          <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
            <div class="flex justify-between items-start gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-mono text-xs font-extrabold text-slate-600">#${C.esc(o.orderId || o.key.slice(-6))}</span>
                  <span class="bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full text-[10px] font-bold">${o.orderType === 'delivery' ? '🚚 จัดส่ง' : '🏪 รับเอง'}</span>
                  ${payBadge}
                </div>
                <div class="font-extrabold text-sm text-slate-900 mt-1 truncate">👤 ${C.esc(o.customerName || 'ลูกค้า')} <span class="font-normal text-xs text-slate-500">${C.esc(o.customerPhone || '')}</span></div>
                <div class="text-[11px] text-slate-400">${C.formatThaiDateTime(o.createdAt)}${o.driverName ? ` • 🚚 ${C.esc(o.driverName)}` : ''}</div>
              </div>
              <div class="font-extrabold text-lg text-amber-600 shrink-0">${C.fmtMoney(o.grandPayable || o.total)} ฿</div>
            </div>

            <div class="bg-slate-50 rounded-xl p-2.5 text-xs text-slate-700 space-y-1">
              ${itemsHtml}
              ${C.num(o.deliveryFee) > 0 ? `<div class="flex justify-between text-amber-700"><span>• ค่าจัดส่ง</span><span>${C.fmtMoney(o.deliveryFee)} บ.</span></div>` : ''}
              ${(C.num(o.traysOut) > 0 || C.num(o.traysReturned) > 0) ? `<div class="text-[11px] font-bold text-teal-700 pt-1 border-t">📦 แผงพลาสติก: ออก ${C.num(o.traysOut)} • คืน ${C.num(o.traysReturned)}</div>` : ''}
              ${o.note ? `<div class="text-amber-800 font-semibold pt-1 border-t">📝 ${C.esc(o.note)}</div>` : ''}
            </div>

            ${isDup ? `<div class="bg-rose-100 border border-rose-300 text-rose-800 px-3 py-1.5 rounded-xl text-[11px] font-extrabold">🚨 ตรวจพบสลิปซ้ำ! โปรดเช็กยอดเงินเข้าบัญชีก่อนยืนยัน</div>` : ''}

            <div class="flex flex-wrap gap-1.5 pt-1">
              ${o.slipImage ? `<button type="button" onclick="EggPOS.viewOrderSlip('${C.esc(o.key)}')" class="px-3 py-1.5 rounded-xl bg-sky-100 text-sky-800 text-xs font-bold">🔍 ดูสลิป</button>` : ''}
              ${(!o.ledgerPosted || o.status === 'pending') && o.status !== 'cancelled' ? `<button type="button" onclick="EggPOS.confirmOnlineOrder('${C.esc(o.key)}')" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold">✅ ยืนยันรับออเดอร์</button>` : ''}
              ${o.status !== 'completed' && o.status !== 'cancelled' ? `<button type="button" onclick="EggPOS.markOrderCompleted('${C.esc(o.key)}')" class="px-3 py-1.5 rounded-xl bg-slate-900 text-amber-300 text-xs font-bold">🏁 ปิดงานสำเร็จ</button>` : ''}
              <button type="button" onclick="EggPOS.printEggReceipt('${C.esc(o.key)}')" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold">🖨️ บิล</button>
              <button type="button" onclick="EggPOS.copyOnlineBillLink('${C.esc(o.key)}')" class="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold">🔗 ลิงก์บิล</button>
              <button type="button" onclick="EggPOS.cancelOrDeleteOrder('${C.esc(o.key)}')" class="px-2.5 py-1.5 rounded-xl bg-rose-100 text-rose-700 text-xs font-bold ml-auto">ลบ</button>
            </div>
          </div>
        `;
      }).join('');

    root.innerHTML = `
      <div class="space-y-4">
        <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap gap-1.5">
              ${[['active','🔥 กำลังดำเนินการ'], ['completed','✅ เสร็จสิ้น'], ['all','📋 ทั้งหมด']].map(([k, lbl]) => `
                <button type="button" onclick="EggPOS.setOrderFilter('status','${k}')" class="px-3.5 py-1.5 rounded-full text-xs font-bold ${orderStatusFilter === k ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-700'}">${lbl}</button>
              `).join('')}
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button type="button" onclick="EggPOS.generateTodayStandingOrders()" class="px-3.5 py-1.5 rounded-full text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white">📅 สร้างออเดอร์สั่งประจำวันนี้</button>
              <button type="button" onclick="EggPOS.copyDailyPriceBroadcast()" class="px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#06C755] text-white">📢 คัดลอกราคาไข่ส่ง LINE</button>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div class="flex flex-wrap gap-1.5 items-center">
              ${[['all','ทั้งหมด'], ['today','วันนี้'], ['week','7 วัน'], ['month','เดือนนี้']].map(([k, lbl]) => `
                <button type="button" onclick="EggPOS.setOrderFilter('date','${k}')" class="px-3 py-1 rounded-full text-[11px] font-bold ${orderDateFilter === k ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}">${lbl}</button>
              `).join('')}
              <input type="search" value="${C.esc(orderSearchQuery)}" oninput="EggPOS.setOrderFilter('search', this.value)" placeholder="🔍 ค้นหาชื่อ/เบอร์/เลขบิล..." class="px-3 py-1 border rounded-full text-xs bg-slate-50 w-44">
            </div>
            <span class="text-xs font-extrabold text-amber-800 bg-amber-50 px-3 py-1 rounded-full">${filtered.length} บิล • ${C.fmtMoney(sumMoney)} บ.</span>
          </div>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">${cardsHtml}</div>
      </div>
    `;
  }

  function renderDispatch(containerId) {
    if (containerId) mounts.dispatch = containerId;
    const root = mounts.dispatch ? document.getElementById(mounts.dispatch) : null;
    if (!root) return;

    const drivers = getDriversList();
    const grades = getSortedGrades().filter(g => g.active !== false);
    const waitingOrders = getOrdersList().filter(o =>
      o.orderType === 'delivery' && o.status !== 'cancelled' && o.status !== 'completed' && !o.routeId
    );
    const routes = getRoutesList();
    const baseDir = global.location.origin + global.location.pathname.replace(/\/[^\/]*$/, '');
    const riderUrl = `${baseDir}/egg-rider.html?shop=${encodeURIComponent(C.SHOP_ID)}`;

    // Summarize trays of selected orders for Loading Sheet preview
    const loadMap = {};
    selectedDispatchKeys.forEach(k => {
      const o = C.state.orders && C.state.orders[k];
      if (!o) return;
      (o.items || []).forEach(it => {
        if (!it.gradeId) return;
        loadMap[it.gradeId] = (loadMap[it.gradeId] || 0) + C.num(it.eggsCount);
      });
    });

    const loadSummaryHtml = Object.keys(loadMap).length === 0
      ? `<span class="text-xs text-slate-400">ติ๊กเลือกออเดอร์ด้านล่างเพื่อดูยอดโหลดขึ้นรถ</span>`
      : Object.entries(loadMap).map(([gid, eggs]) => {
        const g = (C.state.grades && C.state.grades[gid]) || C.DEFAULT_GRADES[gid] || { name: gid };
        return `<span class="bg-amber-100 text-amber-950 px-2.5 py-1 rounded-xl text-xs font-extrabold">${C.esc(g.name)}: ${C.esc(C.eggsToDisplay(eggs).text)}</span>`;
      }).join('');

    root.innerHTML = `
      <div class="space-y-4">
        <div class="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-3xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="font-extrabold text-base text-amber-950">🚚 จัดสายส่งไรเดอร์ & เคลียร์ยอดรถสายส่ง</h2>
            <p class="text-xs text-amber-800">ส่งลิงก์หน้าคนขับให้พนักงานกดโหลดไข่ นำทาง GPS เก็บคืนแผง และส่งยอดกลับฟาร์ม</p>
          </div>
          <div class="flex gap-2">
            <a href="${C.esc(riderUrl)}" target="_blank" class="px-4 py-2 rounded-full bg-slate-900 text-amber-300 text-xs font-extrabold">📱 เปิดหน้าไรเดอร์</a>
            <button type="button" onclick="navigator.clipboard.writeText('${C.esc(riderUrl)}').then(()=>EggCore.toast('คัดลอกลิงก์ไรเดอร์แล้ว','success'))" class="px-4 py-2 rounded-full bg-amber-500 text-white text-xs font-extrabold">📋 คัดลอกลิงก์</button>
          </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <!-- Create Route Panel -->
          <div class="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-slate-900">1. เลือกออเดอร์รอจัดส่ง (${waitingOrders.length} บิล)</h3>
            <div class="space-y-2 max-h-60 overflow-y-auto">
              ${waitingOrders.length === 0
                ? `<div class="text-xs text-slate-400 text-center py-6">ไม่มีออเดอร์จัดส่งที่รอจัดรอบรถ</div>`
                : waitingOrders.map(o => {
                  const chk = selectedDispatchKeys.has(o.key);
                  return `
                    <label class="flex items-start gap-2.5 p-3 rounded-2xl border cursor-pointer ${chk ? 'bg-amber-50 border-amber-400' : 'bg-slate-50 border-slate-200'}">
                      <input type="checkbox" ${chk ? 'checked' : ''} onchange="EggPOS.toggleDispatchOrder('${C.esc(o.key)}')" class="w-4 h-4 mt-0.5 accent-amber-600">
                      <div class="flex-1 min-w-0 text-xs">
                        <div class="font-extrabold text-slate-900">#${C.esc(o.orderId || o.key.slice(-6))} • ${C.esc(o.customerName)} (${C.fmtMoney(o.grandPayable || o.total)} ฿)</div>
                        <div class="text-slate-500 truncate">${C.esc(o.deliveryAddress || 'ตามหมุดพิกัด')} • ${(o.items || []).map(x => `${C.esc(x.name)}×${x.qty}`).join(', ')}</div>
                      </div>
                    </label>
                  `;
                }).join('')}
            </div>

            <div class="bg-slate-50 border rounded-2xl p-3 space-y-2">
              <div class="text-xs font-extrabold text-slate-700">📦 สรุปยอดโหลดไข่จากบิลที่เลือก:</div>
              <div class="flex flex-wrap gap-1.5">${loadSummaryHtml}</div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label class="block font-bold text-slate-700 mb-1">🚚 เลือกคนขับรถ / ไรเดอร์ *</label>
                <select id="disp-driver-sel" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="">-- เลือกคนขับ --</option>
                  ${drivers.map(d => `<option value="${C.esc(d.id)}">${C.esc(d.name)} (${C.esc(d.phone || '-')})</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block font-bold text-slate-700 mb-1">🥚 ไข่สำรองติดรถเผื่อขาย/เคลม (แผง)</label>
                <div class="flex flex-wrap gap-1.5">
                  ${grades.slice(0, 4).map(g => `
                    <div class="flex items-center gap-1 bg-slate-50 border rounded-lg px-2 py-1">
                      <span class="text-[10px] font-bold">${C.esc(g.id.toUpperCase())}:</span>
                      <input type="number" min="0" value="0" data-spare-grade="${C.esc(g.id)}" class="w-11 text-center font-bold bg-white border rounded text-xs">
                    </div>
                  `).join('')}
                </div>
              </div>
            </div>

            <button type="button" onclick="EggPOS.createDeliveryRoute()" class="w-full bg-gradient-to-r from-amber-500 to-orange-600 text-white py-3 rounded-2xl font-extrabold text-sm shadow">
              🚚 สร้างรอบรถ & ส่งใบโหลดให้คนขับ
            </button>
          </div>

          <!-- Active & Pending Settlement Routes -->
          <div class="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-slate-900">2. สถานะรอบรถ & รับยอดปิดรอบ (${routes.length})</h3>
            <div class="space-y-2.5 max-h-[520px] overflow-y-auto">
              ${routes.length === 0
                ? `<div class="text-xs text-slate-400 text-center py-8">ยังไม่มีรอบรถจัดส่ง</div>`
                : routes.slice(0, 20).map(rt => {
                  const stMap = {
                    loading: ['bg-slate-100 text-slate-700', '📦 กำลังโหลดของ'],
                    delivering: ['bg-sky-100 text-sky-800', '🚚 กำลังวิ่งส่ง'],
                    pending_settle: ['bg-amber-100 text-amber-950 animate-pulse', '💰 รอแอดมินรับยอดปิดรอบ'],
                    settled: ['bg-emerald-100 text-emerald-800', '✅ ปิดรอบลงบัญชีแล้ว']
                  };
                  const [cls, lbl] = stMap[rt.status] || stMap.loading;
                  const netCash = C.round2(C.num(rt.cashCollected) - C.num(rt.tripExpense));
                  return `
                    <div class="border rounded-2xl p-3.5 text-xs space-y-2 ${rt.status === 'pending_settle' ? 'border-amber-400 bg-amber-50/40' : 'bg-slate-50'}">
                      <div class="flex justify-between items-center gap-2">
                        <span class="font-mono font-extrabold text-slate-800">#${C.esc(rt.routeCode || rt.id.slice(-6))} • ${C.esc(rt.driverName)}</span>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${cls}">${lbl}</span>
                      </div>
                      <div class="grid grid-cols-2 gap-1 text-[11px] text-slate-600">
                        <span>💵 สดสุทธิ: <strong class="text-emerald-700">${C.fmtMoney(netCash)} บ.</strong></span>
                        <span>📱 โอน: <strong>${C.fmtMoney(rt.transferCollected)} บ.</strong></span>
                        <span>📑 บิลเชื่อ: <strong>${C.fmtMoney(rt.creditTotal)} บ.</strong></span>
                        <span>📦 คืนแผง: <strong>${C.fmtInt(rt.traysReturnedTotal)} แผง</strong></span>
                      </div>
                      ${rt.status === 'pending_settle' ? `
                        <button type="button" onclick="EggPOS.settleDeliveryRoute('${C.esc(rt.id)}')" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2 rounded-xl font-extrabold text-xs shadow">
                          ✅ ยืนยันรับยอดเงินสด & คืนสต็อกปิดรอบ
                        </button>
                      ` : ''}
                    </div>
                  `;
                }).join('')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function setOrderFilter(kind, val) {
    if (kind === 'status') orderStatusFilter = val;
    else if (kind === 'date') orderDateFilter = val;
    else if (kind === 'search') orderSearchQuery = val;
    renderOrders();
  }

  function viewOrderSlip(orderKey) {
    const o = C.state.orders && C.state.orders[orderKey];
    if (!o || !o.slipImage) return;
    if (typeof global.openEggImageModal === 'function') {
      global.openEggImageModal(`สลิปโอนเงิน #${o.orderId || orderKey.slice(-6)}`, o.slipImage);
    } else {
      const w = global.open('', '_blank', 'width=420,height=640');
      const safeSlip = /^(data:image\/|https?:\/\/)/i.test(String(o.slipImage || '')) ? C.esc(o.slipImage) : '';
      if (w && safeSlip) {
        w.document.write(`<!DOCTYPE html><html><body style="margin:0;background:#111;display:flex;align-items:center;justify-content:center;min-height:100vh;"><img src="${safeSlip}" style="max-width:100%;display:block;margin:auto;"></body></html>`);
        w.document.close();
      }
    }
  }

  function refreshAll() {
    renderPOS();
    renderOrders();
    renderDispatch();
  }

  global.EggPOS = {
    renderPOS,
    renderOrders,
    renderDispatch,
    refreshAll,
    addToPOS,
    addBulkWeightToPOS,
    changePOSQty,
    editPOSItemPrice,
    clearPOSCart,
    setPOSField,
    submitPOSCheckout,
    confirmOnlineOrder,
    markOrderCompleted,
    cancelOrDeleteOrder,
    generateTodayStandingOrders,
    copyDailyPriceBroadcast,
    toggleDispatchOrder,
    createDeliveryRoute,
    settleDeliveryRoute,
    printEggReceipt,
    copyOnlineBillLink,
    setOrderFilter,
    viewOrderSlip,
    calcGradeUnitPrice,
    updatePlasticTrayPool
  };
})(window);