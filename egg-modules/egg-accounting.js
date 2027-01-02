/* ============================================================================
 * SAPSONG HUB — Egg Farm & Wholesale Accounting, Costing & Thai Tax Module (v1.0)
 * File: egg-modules/egg-accounting.js
 * Depends on: egg-modules/egg-core.js
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.EggAccounting) return;

  const C = global.EggCore;
  if (!C) {
    console.error('[EggAccounting] EggCore must be loaded before egg-accounting.js');
    return;
  }

  let mountId = '';
  let activeSubTab = 'overview'; // 'overview' | 'assets' | 'arap' | 'trays' | 'tax' | 'export'
  let selectedYM = C.formatLocalYM();
  let isAccBusy = false;
  let editingAssetId = '';

  const ASSET_CATEGORIES = {
    building:  { label: '🏠 โรงเรือน / ระบบ EVAP', defaultYears: 20, defaultCC: 'farm',     taxRate: '5%/ปี' },
    cage:      { label: '⚙️ กรงตับ / ระบบอาหาร-น้ำ / พัดลม', defaultYears: 5, defaultCC: 'farm', taxRate: '20%/ปี' },
    grader:    { label: '🥚 เครื่องคัดไข่ / เครื่องชั่ง / อุปกรณ์แพ็ก', defaultYears: 5, defaultCC: 'farm', taxRate: '20%/ปี' },
    vehicle:   { label: '🚚 รถกระบะ / รถตู้ทึบสายส่งไข่', defaultYears: 5, defaultCC: 'delivery', taxRate: '20%/ปี' },
    energy:    { label: '☀️ โซลาร์เซลล์ / ห้องเย็น / เครื่องปั่นไฟ', defaultYears: 10, defaultCC: 'farm', taxRate: '10%/ปี' },
    it_pos:    { label: '💻 คอมพิวเตอร์ / POS / กล้องวงจรปิด', defaultYears: 3, defaultCC: 'retail', taxRate: '33.3%/ปี' },
    other:     { label: '📦 อุปกรณ์ถาวรอื่นๆ', defaultYears: 5, defaultCC: 'admin', taxRate: '20%/ปี' }
  };

  const ASSET_PRESETS = [
    { name: 'โรงเรือนไก่ไข่ระบบปิด EVAP', category: 'building', costCenter: 'farm', years: 20, cost: 850000, salvage: 1 },
    { name: 'ชุดกรงตับ + ระบบน้ำนิปเปิ้ล', category: 'cage', costCenter: 'farm', years: 5, cost: 180000, salvage: 1 },
    { name: 'เครื่องคัดขนาดไข่ไก่ไฟฟ้า', category: 'grader', costCenter: 'farm', years: 5, cost: 95000, salvage: 1 },
    { name: 'รถกระบะตู้ทึบสายส่งไข่', category: 'vehicle', costCenter: 'delivery', years: 5, cost: 550000, salvage: 50000 },
    { name: 'ระบบโซลาร์เซลล์ลดค่าไฟฟาร์ม', category: 'energy', costCenter: 'farm', years: 10, cost: 220000, salvage: 1 }
  ];

  // ================= Data Helpers =================
  function getAcc() {
    return C.state.accounting || {
      taxConfig: {}, wallets: {}, ledger: {}, monthlySummary: {},
      payables: {}, flockAssets: {}, fixedAssets: {}, trayDepositLogs: {}, billingNotes: {}, whtLogs: {}
    };
  }

  function getFixedAssetsList() {
    return Object.entries(getAcc().fixedAssets || {})
      .map(([k, v]) => Object.assign({ id: k }, v))
      .filter(a => a && a.name)
      .sort((a, b) => {
        if ((a.status === 'disposed') !== (b.status === 'disposed')) return a.status === 'disposed' ? 1 : -1;
        return String(b.purchaseDate || '').localeCompare(String(a.purchaseDate || ''));
      });
  }

  function getMonthRangeYMD(ym) {
    const parts = String(ym || C.formatLocalYM()).split('-').map(Number);
    const y = parts[0] || new Date().getFullYear();
    const m = parts[1] || (new Date().getMonth() + 1);
    const start = `${y}-${String(m).padStart(2, '0')}-01`;
    const lastDay = new Date(y, m, 0).getDate();
    const end = `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    return { start, end, daysInMonth: lastDay };
  }

  function calcAssetMetrics(a, asOfYMD) {
    const cost = Math.max(0, C.round2(C.num(a.purchaseCost, 0)));
    const salvage = Math.min(cost, Math.max(0, C.round2(C.num(a.salvageValue, 1))));
    const base = Math.max(0, C.round2(cost - salvage));
    const years = Math.max(1, C.num(a.usefulLifeYears, 5));
    const totalDays = Math.max(1, Math.round(years * 365));
    const annualDep = C.round2(base / years);
    const monthlyDep = C.round2(annualDep / 12);
    const dailyDep = C.round2(base / totalDays);

    const today = asOfYMD || C.formatLocalYMD();
    const pDate = a.purchaseDate || today;
    const stopDate = (a.status === 'disposed' && a.disposedDate && a.disposedDate < today) ? a.disposedDate : today;
    const daysElapsed = Math.max(0, C.daysBetween(pDate, stopDate));
    const accumulatedDep = C.round2(Math.min(base, (base * daysElapsed) / totalDays));
    const nbv = C.round2(Math.max(salvage, cost - accumulatedDep));
    const depPct = base > 0 ? Math.min(100, Math.round((accumulatedDep / base) * 100)) : 100;
    const isFullyDepreciated = base <= 0 || accumulatedDep >= base - 0.01;
    const isActive = a.status !== 'disposed' && !isFullyDepreciated;
    const remainDays = isActive ? Math.max(0, totalDays - daysElapsed) : 0;

    return {
      cost, salvage, base, years, totalDays,
      annualDep, monthlyDep, dailyDep,
      daysElapsed, remainDays, accumulatedDep, nbv, depPct,
      isFullyDepreciated, isActive,
      activeMonthlyDep: isActive ? monthlyDep : 0,
      activeDailyDep: isActive ? dailyDep : 0
    };
  }

  function calcAssetDepForMonth(a, ym) {
    if (!a || !a.name) return 0;
    const { start, end } = getMonthRangeYMD(ym);
    const pDate = a.purchaseDate || start;
    if (pDate > end) return 0;
    const dDate = (a.status === 'disposed' && a.disposedDate) ? a.disposedDate : '';
    if (dDate && dDate < start) return 0;

    const cost = Math.max(0, C.round2(C.num(a.purchaseCost, 0)));
    const salvage = Math.min(cost, Math.max(0, C.round2(C.num(a.salvageValue, 1))));
    const base = Math.max(0, C.round2(cost - salvage));
    if (base <= 0) return 0;
    const years = Math.max(1, C.num(a.usefulLifeYears, 5));
    const totalDays = Math.max(1, Math.round(years * 365));

    // Cumulative depreciation right before month start vs at effective month end
    const effStart = pDate > start ? pDate : start;
    const effEnd = (dDate && dDate < end) ? dDate : end;
    if (effEnd < effStart) return 0;

    const daysBefore = Math.max(0, C.daysBetween(pDate, start));
    const daysThrough = Math.max(0, C.daysBetween(pDate, effEnd) + 1);
    const cumBefore = Math.min(base, (base * daysBefore) / totalDays);
    const cumAfter = Math.min(base, (base * daysThrough) / totalDays);
    return C.round2(Math.max(0, cumAfter - cumBefore));
  }

  function computeFixedAssetsSummary(ymForMonthly) {
    if (global.EggDepreciation && typeof global.EggDepreciation.computeFixedAssetsSummary === 'function') {
      return global.EggDepreciation.computeFixedAssetsSummary(ymForMonthly);
    }
    const assets = getFixedAssetsList();
    const ym = (ymForMonthly && ymForMonthly !== 'ALL') ? ymForMonthly : C.formatLocalYM();
    const byCCMonth = { farm: 0, delivery: 0, retail: 0, admin: 0 };
    let totalCost = 0, totalAccumDep = 0, totalNBV = 0;
    let activeMonthlyTotal = 0, activeDailyTotal = 0, activeFarmDaily = 0, activeFarmMonthly = 0;
    let monthTotalDep = 0, activeCount = 0;

    assets.forEach(a => {
      const m = calcAssetMetrics(a);
      if (a.status !== 'disposed') {
        totalCost = C.round2(totalCost + m.cost);
        totalAccumDep = C.round2(totalAccumDep + m.accumulatedDep);
        totalNBV = C.round2(totalNBV + m.nbv);
        if (m.isActive) activeCount++;
        activeMonthlyTotal = C.round2(activeMonthlyTotal + m.activeMonthlyDep);
        activeDailyTotal = C.round2(activeDailyTotal + m.activeDailyDep);
        if ((a.costCenter || 'farm') === 'farm') {
          activeFarmDaily = C.round2(activeFarmDaily + m.activeDailyDep);
          activeFarmMonthly = C.round2(activeFarmMonthly + m.activeMonthlyDep);
        }
      }
      const mDep = calcAssetDepForMonth(a, ym);
      if (mDep > 0) {
        const cc = byCCMonth[a.costCenter] !== undefined ? a.costCenter : 'farm';
        byCCMonth[cc] = C.round2(byCCMonth[cc] + mDep);
        monthTotalDep = C.round2(monthTotalDep + mDep);
      }
    });

    const postedInMonth = getFlatLedger(ym)
      .filter(tx => tx.type === 'expense' && tx.refType === 'depreciation')
      .reduce((s, tx) => C.round2(s + C.num(tx.amount)), 0);

    return {
      assets,
      ym,
      activeCount,
      totalCost,
      totalAccumDep,
      totalNBV,
      activeMonthlyTotal,
      activeDailyTotal,
      activeFarmDaily,
      activeFarmMonthly,
      monthTotalDep,
      byCCMonth,
      postedInMonth,
      hasPostedMonth: postedInMonth > 0
    };
  }

  function getFlatLedger(filterYM) {
    const raw = getAcc().ledger || {};
    const list = [];
    Object.entries(raw).forEach(([k, v]) => {
      if (!v || typeof v !== 'object') return;
      if (/^\d{4}-\d{2}$/.test(k) && !v.type) {
        if (filterYM && filterYM !== 'ALL' && k !== filterYM) return;
        Object.entries(v).forEach(([tk, tv]) => {
          if (tv && typeof tv === 'object' && tv.type) {
            list.push(Object.assign({ key: tk, ym: k }, tv));
          }
        });
      } else if (v.type) {
        const ym = String(v.date || C.formatLocalYMD(v.ts)).slice(0, 7);
        if (filterYM && filterYM !== 'ALL' && ym !== filterYM) return;
        list.push(Object.assign({ key: k, ym }, v));
      }
    });
    return list.sort((a, b) => C.num(b.ts) - C.num(a.ts));
  }

  function getFlatDailyLogs(filterYM) {
    if (global.EggFarm && typeof global.EggFarm.getAllDailyLogs === 'function') {
      const all = global.EggFarm.getAllDailyLogs();
      return (!filterYM || filterYM === 'ALL') ? all : all.filter(l => String(l.date || '').slice(0, 7) === filterYM);
    }
    const raw = (C.state.farm && C.state.farm.dailyLogs) || {};
    const flat = [];
    Object.entries(raw).forEach(([k, v]) => {
      if (!v || typeof v !== 'object') return;
      if (/^\d{4}-\d{2}$/.test(k) && !v.houseId) {
        Object.entries(v).forEach(([lk, lv]) => {
          if (lv && lv.houseId) flat.push(Object.assign({ key: lk, ym: k }, lv));
        });
      } else if (v.houseId) {
        flat.push(Object.assign({ key: k, ym: String(v.date || '').slice(0, 7) }, v));
      }
    });
    return (!filterYM || filterYM === 'ALL') ? flat : flat.filter(l => String(l.date || '').slice(0, 7) === filterYM);
  }

  function getCustomersList() {
    return Object.entries(C.state.customers || {})
      .map(([k, v]) => Object.assign({ phone: k }, v))
      .filter(c => c && c.name);
  }

  function getPayablesList() {
    return Object.entries(getAcc().payables || {})
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(Boolean)
      .sort((a, b) => String(a.dueDate || '').localeCompare(String(b.dueDate || '')));
  }

  function getBillingNotesList() {
    return Object.entries(getAcc().billingNotes || {})
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(Boolean)
      .sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
  }

  function getLiveDriverPendingCash() {
    const routes = Object.values(C.state.routes || {});
    return C.round2(routes.reduce((sum, rt) => {
      if (!rt || rt.status === 'settled') return sum;
      return sum + Math.max(0, C.num(rt.cashCollected) - C.num(rt.tripExpense));
    }, 0));
  }

  // ================= Thai Tax Calculators =================
  function calcThaiPIT(netTaxableIncome) {
    const inc = Math.max(0, C.num(netTaxableIncome, 0));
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
      tax += (Math.min(inc, cap) - prev) * rate;
      prev = cap;
    }
    return Math.round(tax);
  }

  function calcThaiSmeCIT(netProfit) {
    const p = Math.max(0, C.num(netProfit, 0));
    if (p <= 300000) return 0;
    if (p <= 3000000) return Math.round((p - 300000) * 0.15);
    return Math.round((2700000 * 0.15) + ((p - 3000000) * 0.20));
  }

  // ================= Core Financial Computations =================
  function computePeriodMetrics(ymFilter) {
    const entries = getFlatLedger(ymFilter);
    const logs = getFlatDailyLogs(ymFilter);
    const ept = Math.max(1, C.num(C.state.config.eggsPerTray, 30));

    let incExempt = 0, incVatable = 0, incFarmOther = 0;
    let expFarm = 0, expRetail = 0, expDelivery = 0, expAdmin = 0;
    let lossFarm = 0, lossRetail = 0, lossDelivery = 0;

    entries.forEach(tx => {
      const amt = C.num(tx.amount);
      if (tx.type === 'income' || tx.type === 'deposit_forfeit') {
        if (tx.vatCategory === 'vatable') incVatable = C.round2(incVatable + amt);
        else if (tx.costCenter === 'farm') incFarmOther = C.round2(incFarmOther + amt);
        else incExempt = C.round2(incExempt + amt);
      } else if (tx.type === 'expense') {
        if (tx.costCenter === 'farm') expFarm = C.round2(expFarm + amt);
        else if (tx.costCenter === 'delivery') expDelivery = C.round2(expDelivery + amt);
        else if (tx.costCenter === 'admin') expAdmin = C.round2(expAdmin + amt);
        else expRetail = C.round2(expRetail + amt);
      } else if (tx.type === 'loss') {
        if (tx.costCenter === 'farm') lossFarm = C.round2(lossFarm + amt);
        else if (tx.costCenter === 'delivery') lossDelivery = C.round2(lossDelivery + amt);
        else lossRetail = C.round2(lossRetail + amt);
      }
    });

    // Farm true production cost per egg / per tray (feed used + daily hen amortization + farm overhead excl. raw feed/pullet bulk purchases)
    const eggsProduced = logs.reduce((s, l) => s + C.num(l.totalGoodEggs), 0);
    const feedUsedCost = C.round2(logs.reduce((s, l) => s + C.num(l.feedCost), 0));
    const henAmortCost = C.round2(logs.reduce((s, l) => s + C.num(l.dailyAmortization), 0));
    const farmOperatingExp = C.round2(entries
      .filter(tx => tx.type === 'expense' && tx.costCenter === 'farm' && tx.refType !== 'feed_purchase' && tx.refType !== 'flock' && tx.refType !== 'fixed_asset_purchase')
      .reduce((s, tx) => s + C.num(tx.amount), 0));

    // Fixed Asset Depreciation (posted in ledger vs estimated unposted for period)
    const fixedDepPostedTotal = C.round2(entries
      .filter(tx => tx.type === 'expense' && tx.refType === 'depreciation')
      .reduce((s, tx) => s + C.num(tx.amount), 0));
    const fixedDepPostedFarm = C.round2(entries
      .filter(tx => tx.type === 'expense' && tx.refType === 'depreciation' && tx.costCenter === 'farm')
      .reduce((s, tx) => s + C.num(tx.amount), 0));
    const assetSummary = computeFixedAssetsSummary(ymFilter === 'ALL' ? C.formatLocalYM() : ymFilter);
    const estUnpostedFarmDep = (ymFilter && ymFilter !== 'ALL' && fixedDepPostedFarm <= 0) ? assetSummary.byCCMonth.farm : 0;

    const totalFarmProdCost = C.round2(feedUsedCost + henAmortCost + farmOperatingExp);
    const prodCostPerEgg = eggsProduced > 0 ? C.round2(totalFarmProdCost / eggsProduced) : 0;
    const prodCostPerTray = C.round2(prodCostPerEgg * ept);
    const totalFarmProdCostWithEstDep = C.round2(totalFarmProdCost + estUnpostedFarmDep);
    const prodCostPerTrayWithDep = eggsProduced > 0 ? C.round2((totalFarmProdCostWithEstDep / eggsProduced) * ept) : 0;

    // Average selling price per tray from orders in period
    const orders = Object.values(C.state.orders || {}).filter(o => {
      if (!o || o.status === 'cancelled') return false;
      if (ymFilter && ymFilter !== 'ALL' && C.formatLocalYM(o.createdAt) !== ymFilter) return false;
      return true;
    });
    let soldEggs = 0, soldEggRev = 0;
    orders.forEach(o => {
      (o.items || []).forEach(it => {
        if (C.num(it.eggsCount) > 0 && it.vatCategory !== 'vatable') {
          soldEggs += C.num(it.eggsCount);
          soldEggRev = C.round2(soldEggRev + C.num(it.total));
        }
      });
    });
    const avgSellPerTray = soldEggs > 0 ? C.round2((soldEggRev / soldEggs) * ept) : 0;
    const marginPerTray = (avgSellPerTray > 0 && prodCostPerTray > 0) ? C.round2(avgSellPerTray - prodCostPerTray) : 0;

    const totalIncome = C.round2(incExempt + incVatable + incFarmOther);
    const totalExpense = C.round2(expFarm + expRetail + expDelivery + expAdmin);
    const totalLoss = C.round2(lossFarm + lossRetail + lossDelivery);
    const netProfitCashAccrual = C.round2(totalIncome - totalExpense);

    return {
      entries,
      incExempt, incVatable, incFarmOther, totalIncome,
      expFarm, expRetail, expDelivery, expAdmin, totalExpense,
      lossFarm, lossRetail, lossDelivery, totalLoss,
      netProfitCashAccrual,
      eggsProduced, feedUsedCost, henAmortCost, farmOperatingExp, totalFarmProdCost,
      prodCostPerEgg, prodCostPerTray, prodCostPerTrayWithDep, avgSellPerTray, marginPerTray,
      fixedDepPostedTotal, fixedDepPostedFarm, estUnpostedFarmDep
    };
  }

  function computeARAging() {
    const orders = Object.entries(C.state.orders || {})
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(o => o && o.status !== 'cancelled' && o.payMethod === 'credit' && o.paymentStatus !== 'paid');

    const buckets = { b0_7: 0, b8_15: 0, b16_30: 0, b30p: 0, total: 0 };
    const byCustomer = {};
    const today = C.formatLocalYMD();

    orders.forEach(o => {
      const owed = Math.max(0, C.round2(C.num(o.grandPayable || o.total) - C.num(o.paidAmount)));
      if (owed <= 0) return;
      const age = Math.max(0, C.daysBetween(C.formatLocalYMD(o.createdAt), today));
      if (age <= 7) buckets.b0_7 = C.round2(buckets.b0_7 + owed);
      else if (age <= 15) buckets.b8_15 = C.round2(buckets.b8_15 + owed);
      else if (age <= 30) buckets.b16_30 = C.round2(buckets.b16_30 + owed);
      else buckets.b30p = C.round2(buckets.b30p + owed);
      buckets.total = C.round2(buckets.total + owed);

      const ph = C.normalizePhone(o.customerPhone) || 'unknown';
      if (!byCustomer[ph]) {
        byCustomer[ph] = { phone: ph, name: o.customerName || ph, totalOwed: 0, maxAge: 0, unpaidOrders: [] };
      }
      byCustomer[ph].totalOwed = C.round2(byCustomer[ph].totalOwed + owed);
      byCustomer[ph].maxAge = Math.max(byCustomer[ph].maxAge, age);
      byCustomer[ph].unpaidOrders.push(Object.assign({}, o, { owed, age }));
    });

    return { buckets, byCustomer };
  }

  function setSubTab(tab) {
    activeSubTab = tab;
    renderAccounting();
  }

  function setMonthFilter(ym) {
    selectedYM = ym || C.formatLocalYM();
    renderAccounting();
  }

  // ================= 1. Manual Ledger Entry & Wallet Transfer =================
  async function submitManualEntry() {
    if (isAccBusy) return;
    const type = document.getElementById('acc-m-type')?.value || 'expense';
    const costCenter = document.getElementById('acc-m-cc')?.value || 'farm';
    const category = document.getElementById('acc-m-cat')?.value || 'อื่นๆ';
    const vatCategory = document.getElementById('acc-m-vat')?.value || 'none';
    const wallet = document.getElementById('acc-m-wallet')?.value || 'shopCash';
    const amount = C.round2(C.num(document.getElementById('acc-m-amt')?.value, 0));
    const date = document.getElementById('acc-m-date')?.value || C.formatLocalYMD();
    const note = (document.getElementById('acc-m-note')?.value || '').trim();

    if (amount <= 0 || !note) {
      return C.toast('กรุณากรอกรายละเอียดและจำนวนเงินให้ครบครับ', 'warn');
    }

    isAccBusy = true;
    try {
      await C.postLedger({
        type, costCenter, category, vatCategory, wallet, amount, date,
        refType: 'manual', note
      });
      C.toast(`✅ บันทึก${type === 'income' ? 'รายรับ' : 'รายจ่าย'} ${C.fmtMoney(amount)} บ. เรียบร้อย`, 'success');
      renderAccounting();
    } catch (err) {
      C.toast('❌ บันทึกไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  async function transferBetweenWallets() {
    if (isAccBusy) return;
    const fromW = document.getElementById('acc-tr-from')?.value || 'shopCash';
    const toW = document.getElementById('acc-tr-to')?.value || 'bankTransfer';
    const amt = C.round2(C.num(document.getElementById('acc-tr-amt')?.value, 0));
    if (fromW === toW) return C.toast('กระเป๋าต้นทางและปลายทางต้องต่างกันครับ', 'warn');
    if (amt <= 0) return C.toast('กรุณาระบุจำนวนเงินที่โอนย้ายครับ', 'warn');

    isAccBusy = true;
    try {
      await C.adjustWallet(fromW, -amt);
      await C.adjustWallet(toW, +amt);
      const lbl = { shopCash: 'เงินสดลิ้นชัก', bankTransfer: 'บัญชีธนาคาร' };
      await C.postLedger({
        type: 'transfer',
        costCenter: 'admin',
        category: 'โอนย้ายเงินระหว่างกระเป๋า',
        vatCategory: 'none',
        wallet: 'none', // wallets adjusted manually above
        amount: amt,
        refType: 'wallet_transfer',
        note: `ย้ายเงินจาก ${lbl[fromW] || fromW} -> ${lbl[toW] || toW}`
      });
      C.toast(`✅ โอนย้ายเงิน ${C.fmtMoney(amt)} บ. เรียบร้อย`, 'success');
      renderAccounting();
    } catch (err) {
      C.toast('❌ โอนย้ายไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  // ================= 2. AR Collection, Billing Note & AP Payment =================
  async function collectARPayment(phone) {
    if (isAccBusy) return;
    const clean = C.normalizePhone(phone);
    const cust = clean && C.state.customers ? C.state.customers[clean] : null;
    if (!cust) return;

    const currentBal = C.num(cust.creditBalance, 0);
    if (currentBal <= 0) return C.toast('ลูกค้านี้ไม่มียอดค้างชำระครับ', 'info');

    const amtStr = prompt(`รับชำระหนี้บิลเชื่อจาก "${cust.name}"\nยอดค้างปัจจุบัน: ${C.fmtMoney(currentBal)} บาท\n\nระบุยอดเงินที่รับชำระจริง (รองรับจ่ายบางส่วน):`, String(currentBal));
    if (amtStr === null) return;
    const payAmt = C.round2(C.num(amtStr, 0));
    if (payAmt <= 0) return C.toast('จำนวนเงินไม่ถูกต้อง', 'warn');

    const useBank = confirm(`รับชำระ ${C.fmtMoney(payAmt)} บาท ผ่าน "โอนเข้าธนาคาร" กด ตกลง (OK)\nรับเป็น "เงินสดเข้าลิ้นชัก" กด ยกเลิก (Cancel)`);
    const wallet = useBank ? 'bankTransfer' : 'shopCash';

    isAccBusy = true;
    try {
      // 1. Apply payment FIFO across customer's unpaid credit orders
      const unpaid = Object.entries(C.state.orders || {})
        .map(([k, v]) => Object.assign({ key: k }, v))
        .filter(o => o && o.status !== 'cancelled' && o.payMethod === 'credit' && o.paymentStatus !== 'paid' && C.normalizePhone(o.customerPhone) === clean)
        .sort((a, b) => C.num(a.createdAt) - C.num(b.createdAt));

      let leftToApply = payAmt;
      const updates = {};
      for (const o of unpaid) {
        if (leftToApply <= 0.005) break;
        const grand = C.num(o.grandPayable || o.total);
        const alreadyPaid = C.num(o.paidAmount, 0);
        const owed = Math.max(0, C.round2(grand - alreadyPaid));
        const apply = Math.min(owed, leftToApply);
        const nextPaid = C.round2(alreadyPaid + apply);
        updates[`orders/${o.key}/paidAmount`] = nextPaid;
        updates[`orders/${o.key}/paymentStatus`] = nextPaid >= grand - 0.01 ? 'paid' : 'partial';
        if (nextPaid >= grand - 0.01) updates[`orders/${o.key}/paidAt`] = Date.now();
        leftToApply = C.round2(leftToApply - apply);
      }
      if (Object.keys(updates).length > 0) await C.eggRef.update(updates);

      // 2. Reduce customer AR balance & increase cash/bank wallet (NO duplicate income!)
      await C.adjustCustomerBalances(clean, { creditDelta: -payAmt });
      await C.adjustWallet(wallet, +payAmt);
      await C.postLedger({
        type: 'transfer',
        costCenter: 'retail',
        category: 'รับชำระหนี้ลูกหนี้บิลเชื่อ (AR)',
        vatCategory: 'none',
        wallet: 'none', // wallet adjusted explicitly above; accrual income already recorded on order date
        amount: payAmt,
        refType: 'ar_collection',
        refId: clean,
        note: `รับชำระจาก ${cust.name} เข้า${useBank ? 'ธนาคาร' : 'เงินสด'}`
      });

      await C.logAudit('AR_PAYMENT', `รับชำระบิลเชื่อ ${cust.name}: ${payAmt} บ. (${wallet})`);
      C.toast(`✅ รับชำระหนี้จาก ${cust.name} จำนวน ${C.fmtMoney(payAmt)} บ. แล้ว`, 'success');
      renderAccounting();
    } catch (err) {
      C.toast('❌ รับชำระไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  async function createBillingNoteForCustomer(phone) {
    if (isAccBusy) return;
    const clean = C.normalizePhone(phone);
    const cust = clean && C.state.customers ? C.state.customers[clean] : null;
    if (!cust) return;

    const unpaid = Object.entries(C.state.orders || {})
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(o => o && o.status !== 'cancelled' && o.payMethod === 'credit' && o.paymentStatus !== 'paid' && C.normalizePhone(o.customerPhone) === clean)
      .sort((a, b) => C.num(a.createdAt) - C.num(b.createdAt));

    if (unpaid.length === 0) return C.toast('ไม่พบบิลเชื่อค้างชำระของลูกค้ารายนี้ครับ', 'info');

    isAccBusy = true;
    try {
      const bnNo = C.genCode('BN');
      const totalAmount = C.round2(unpaid.reduce((s, o) => s + Math.max(0, C.num(o.grandPayable || o.total) - C.num(o.paidAmount)), 0));
      const dueDate = C.formatLocalYMD(Date.now() + 7 * 86400000);

      const pushed = await C.safePush('_accounting/billingNotes', {
        bnNo,
        customerPhone: clean,
        customerName: cust.name,
        orderKeys: unpaid.map(o => o.key),
        itemsSummary: unpaid.map(o => ({
          orderId: o.orderId || o.key.slice(-6),
          date: C.formatLocalYMD(o.createdAt),
          owed: C.round2(C.num(o.grandPayable || o.total) - C.num(o.paidAmount))
        })),
        totalAmount,
        dueDate,
        status: 'sent',
        createdAt: Date.now()
      });

      const baseDir = global.location.origin + global.location.pathname.replace(/\/[^\/]*$/, '');
      const url = `${baseDir}/egg-receipt.html?shop=${encodeURIComponent(C.SHOP_ID)}&bn=${encodeURIComponent(pushed.key)}`;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url).catch(() => {});
      }
      C.toast(`📑 ออกใบวางบิล #${bnNo} (${C.fmtMoney(totalAmount)} บ.) และคัดลอกลิงก์ส่ง LINE แล้ว!`, 'success');
      renderAccounting();
    } catch (err) {
      C.toast('❌ ออกใบวางบิลไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  async function addManualPayable() {
    if (isAccBusy) return;
    const supplierName = (document.getElementById('ap-supplier')?.value || '').trim();
    const category = document.getElementById('ap-cat')?.value || 'อาหารไก่ไข่';
    const invoiceNo = (document.getElementById('ap-inv')?.value || '').trim() || C.genCode('AP');
    const totalAmount = C.round2(C.num(document.getElementById('ap-amt')?.value, 0));
    const dueDate = document.getElementById('ap-due')?.value || C.formatLocalYMD(Date.now() + 15 * 86400000);
    const note = (document.getElementById('ap-note')?.value || '').trim();

    if (!supplierName || totalAmount <= 0) return C.toast('กรุณากรอกชื่อเจ้าหนี้และจำนวนเงินครับ', 'warn');

    isAccBusy = true;
    try {
      await C.safePush('_accounting/payables', {
        supplierName, invoiceNo, category, totalAmount, paidAmount: 0, dueDate, status: 'unpaid', note, createdAt: Date.now()
      });
      await C.postLedger({
        type: 'expense',
        costCenter: category.includes('อาหาร') || category.includes('ไก่') || category.includes('ยา') ? 'farm' : 'retail',
        category,
        vatCategory: 'none',
        wallet: 'ap_credit',
        amount: totalAmount,
        refType: 'payable',
        refId: invoiceNo,
        note: `ตั้งเจ้าหนี้ ${supplierName} (${note || invoiceNo})`
      });
      C.toast(`✅ บันทึกเจ้าหนี้ ${supplierName} (${C.fmtMoney(totalAmount)} บ.) แล้ว`, 'success');
      renderAccounting();
    } catch (err) {
      C.toast('❌ บันทึกเจ้าหนี้ไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  async function payAPInvoice(apKey) {
    if (isAccBusy) return;
    const ap = getAcc().payables && getAcc().payables[apKey];
    if (!ap || ap.status === 'paid') return;

    const remaining = C.round2(Math.max(0, C.num(ap.totalAmount) - C.num(ap.paidAmount)));
    const amtStr = prompt(`จ่ายชำระเจ้าหนี้ "${ap.supplierName}" (#${ap.invoiceNo})\nยอดคงค้าง: ${C.fmtMoney(remaining)} บาท\n\nระบุจำนวนเงินที่จ่ายรอบนี้:`, String(remaining));
    if (amtStr === null) return;
    const payAmt = C.round2(C.num(amtStr, 0));
    if (payAmt <= 0) return;

    const useBank = confirm(`จ่าย ${C.fmtMoney(payAmt)} บาท จาก "บัญชีธนาคาร" กด ตกลง (OK)\nจ่ายจาก "เงินสดลิ้นชัก" กด ยกเลิก (Cancel)`);
    const wallet = useBank ? 'bankTransfer' : 'shopCash';

    isAccBusy = true;
    try {
      const nextPaid = C.round2(C.num(ap.paidAmount) + payAmt);
      const nextStatus = nextPaid >= C.num(ap.totalAmount) - 0.01 ? 'paid' : 'partial';
      await C.safeUpdate(`_accounting/payables/${apKey}`, {
        paidAmount: nextPaid,
        status: nextStatus,
        lastPaidAt: Date.now()
      });
      // Deduct cash/bank wallet ONLY; accrual expense was already posted when AP was created!
      await C.adjustWallet(wallet, -payAmt);
      await C.postLedger({
        type: 'transfer',
        costCenter: 'admin',
        category: 'จ่ายชำระเจ้าหนี้การค้า (AP)',
        vatCategory: 'none',
        wallet: 'none',
        skipMirror: true,
        amount: payAmt,
        refType: 'ap_payment',
        refId: ap.invoiceNo || apKey,
        note: `จ่าย ${ap.supplierName} จาก${useBank ? 'ธนาคาร' : 'เงินสด'}`
      });
      C.toast(`✅ จ่ายเจ้าหนี้ ${ap.supplierName} จำนวน ${C.fmtMoney(payAmt)} บ. แล้ว`, 'success');
      renderAccounting();
    } catch (err) {
      C.toast('❌ จ่ายเจ้าหนี้ไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  // ================= 3. Tray Deposit Liability Ledger =================
  async function submitTrayDepositAction() {
    if (isAccBusy) return;
    const phone = C.normalizePhone(document.getElementById('td-customer')?.value || '');
    const action = document.getElementById('td-action')?.value || 'collect'; // collect | refund | forfeit
    const trays = Math.max(1, Math.round(C.num(document.getElementById('td-trays')?.value, 0)));
    const rate = Math.max(0, C.round2(C.num(document.getElementById('td-rate')?.value, C.state.config.trayDepositFee || 15)));
    const wallet = document.getElementById('td-wallet')?.value || 'shopCash';
    const note = (document.getElementById('td-note')?.value || '').trim();

    const cust = phone && C.state.customers ? C.state.customers[phone] : null;
    if (!cust) return C.toast('กรุณาเลือกลูกค้าประจำครับ', 'warn');

    const amount = C.round2(trays * rate);
    if (amount <= 0) return C.toast('ยอดเงินมัดจำต้องมากกว่า 0 ครับ', 'warn');

    isAccBusy = true;
    try {
      await C.safePush('_accounting/trayDepositLogs', {
        customerPhone: phone,
        customerName: cust.name,
        action,
        trays,
        rate,
        amount,
        wallet,
        note,
        ts: Date.now()
      });

      if (action === 'collect') {
        await C.postLedger({
          type: 'deposit_in', costCenter: 'retail', category: 'รับเงินมัดจำแผงพลาสติก',
          vatCategory: 'none', wallet, amount, refType: 'tray_deposit', refId: phone,
          note: `${cust.name} วางมัดจำ ${trays} แผง ${note}`
        });
      } else if (action === 'refund') {
        await C.postLedger({
          type: 'deposit_out', costCenter: 'retail', category: 'คืนเงินมัดจำแผงพลาสติก',
          vatCategory: 'none', wallet, amount, refType: 'tray_deposit', refId: phone,
          note: `${cust.name} รับคืนมัดจำ ${trays} แผง ${note}`
        });
        await C.adjustCustomerBalances(phone, { traysDelta: -trays });
      } else if (action === 'forfeit') {
        // Forfeit deposit for lost trays -> becomes VATable other income (sale of tray), reduces liability & customer trays
        await C.postLedger({
          type: 'deposit_forfeit', costCenter: 'retail', category: 'ยึดมัดจำชดเชยแผงพลาสติกสูญหาย',
          vatCategory: 'vatable', wallet: 'none', amount, refType: 'tray_deposit', refId: phone,
          note: `${cust.name} แผงหาย ${trays} แผง ${note}`
        });
        await C.adjustCustomerBalances(phone, { traysDelta: -trays });
        if (global.EggPOS && typeof global.EggPOS.updatePlasticTrayPool === 'function') {
          await global.EggPOS.updatePlasticTrayPool({ withCustomersDelta: -trays, damagedDelta: +trays });
        }
      }

      C.toast('✅ บันทึกความเคลื่อนไหวเงินมัดจำแผงเรียบร้อย', 'success');
      renderAccounting();
    } catch (err) {
      C.toast('❌ บันทึกไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  // ================= 4. Tax Config & WHT Registry =================
  async function saveTaxConfig() {
    if (isAccBusy) return;
    isAccBusy = true;
    try {
      const cfg = {
        entityType: document.getElementById('tx-entity')?.value || 'individual',
        vatEnabled: Boolean(document.getElementById('tx-vat-en')?.checked),
        vatMode: document.getElementById('tx-vat-mode')?.value || 'included',
        taxId: String(document.getElementById('tx-tax-id')?.value || '').replace(/[^0-9]/g, '').slice(0, 13),
        taxName: (document.getElementById('tx-tax-name')?.value || '').trim(),
        taxAddr: (document.getElementById('tx-tax-addr')?.value || '').trim(),
        personalDeductions: Math.max(0, C.round2(C.num(document.getElementById('tx-deduct')?.value, 60000))),
        updatedAt: Date.now()
      };
      await C.safeSet('_accounting/taxConfig', cfg);
      C.toast('✅ บันทึกการตั้งค่าภาษีฟาร์มเรียบร้อย', 'success');
      renderAccounting();
    } catch (err) {
      C.toast('❌ บันทึกไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  async function addWhtRecord() {
    if (isAccBusy) return;
    const direction = document.getElementById('wht-dir')?.value || 'received'; // received (ถูกหักไว้ขอคืน) | withheld (เราหักนำส่ง)
    const party = (document.getElementById('wht-party')?.value || '').trim();
    const baseAmt = C.round2(C.num(document.getElementById('wht-base')?.value, 0));
    const rate = C.num(document.getElementById('wht-rate')?.value, 3);
    const certNo = (document.getElementById('wht-cert')?.value || '').trim();
    const date = document.getElementById('wht-date')?.value || C.formatLocalYMD();
    if (!party || baseAmt <= 0) return C.toast('กรุณากรอกคู่ค้าและยอดก่อนหักภาษีครับ', 'warn');

    isAccBusy = true;
    try {
      const taxAmt = C.round2(baseAmt * (rate / 100));
      await C.safePush('_accounting/whtLogs', { direction, party, baseAmt, rate, taxAmt, certNo, date, createdAt: Date.now() });
      C.toast(`✅ บันทึกหัก ณ ที่จ่าย ${C.fmtMoney(taxAmt)} บ. เรียบร้อย`, 'success');
      renderAccounting();
    } finally {
      isAccBusy = false;
    }
  }

  // ================= 4B. Fixed Assets & Depreciation (ค่าเสื่อมราคาฟาร์มไข่) =================
  function onAssetCategoryChange() {
    const cat = document.getElementById('fa-cat')?.value || 'building';
    const meta = ASSET_CATEGORIES[cat];
    if (!meta) return;
    const yearsEl = document.getElementById('fa-years');
    const ccEl = document.getElementById('fa-cc');
    if (yearsEl && !editingAssetId) yearsEl.value = meta.defaultYears;
    if (ccEl && !editingAssetId) ccEl.value = meta.defaultCC;
    updateAssetPreview();
  }

  function applyAssetPreset(idx) {
    const p = ASSET_PRESETS[idx];
    if (!p) return;
    editingAssetId = '';
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('fa-edit-id', '');
    setVal('fa-name', p.name);
    setVal('fa-cat', p.category);
    setVal('fa-cc', p.costCenter);
    setVal('fa-cost', p.cost);
    setVal('fa-salvage', p.salvage);
    setVal('fa-years', p.years);
    setVal('fa-date', C.formatLocalYMD());
    setVal('fa-wallet', 'none');
    updateAssetPreview();
    C.toast(`⚡ กรอกตัวอย่าง "${p.name}" แล้ว — ปรับราคา/วันซื้อแล้วกดบันทึกได้เลย`, 'info');
  }

  function updateAssetPreview() {
    const box = document.getElementById('fa-live-preview');
    if (!box) return;
    const cost = Math.max(0, C.round2(C.num(document.getElementById('fa-cost')?.value, 0)));
    const salvage = Math.min(cost, Math.max(0, C.round2(C.num(document.getElementById('fa-salvage')?.value, 1))));
    const years = Math.max(1, C.num(document.getElementById('fa-years')?.value, 5));
    const base = Math.max(0, C.round2(cost - salvage));
    const perYear = C.round2(base / years);
    const perMonth = C.round2(perYear / 12);
    const perDay = C.round2(base / Math.round(years * 365));
    box.innerHTML = cost > 0
      ? `📉 ค่าเสื่อมเส้นตรง: <strong>${C.fmtMoney(perYear)} บ./ปี</strong> • <strong>${C.fmtMoney(perMonth)} บ./เดือน</strong> • <strong>${C.fmtMoney(perDay)} บ./วัน</strong> (ฐานคำนวณ ${C.fmtMoney(base)} บ.)`
      : `กรอกราคาซื้อและอายุใช้งานเพื่อดูยอดค่าเสื่อมราคาอัตโนมัติ`;
  }

  async function saveFixedAsset() {
    if (isAccBusy) return;
    const editId = (document.getElementById('fa-edit-id')?.value || '').trim();
    const name = (document.getElementById('fa-name')?.value || '').trim();
    const category = document.getElementById('fa-cat')?.value || 'building';
    const costCenter = document.getElementById('fa-cc')?.value || 'farm';
    const purchaseDate = document.getElementById('fa-date')?.value || C.formatLocalYMD();
    const purchaseCost = C.round2(Math.max(0, C.num(document.getElementById('fa-cost')?.value, 0)));
    const salvageValue = C.round2(Math.min(purchaseCost, Math.max(0, C.num(document.getElementById('fa-salvage')?.value, 1))));
    const usefulLifeYears = Math.max(1, Math.min(50, C.num(document.getElementById('fa-years')?.value, 5)));
    const serialOrNote = (document.getElementById('fa-note')?.value || '').trim();
    const payWallet = document.getElementById('fa-wallet')?.value || 'none';

    if (!name || purchaseCost <= 0) {
      return C.toast('กรุณากรอกชื่อสินทรัพย์และราคาซื้อให้ครบครับ', 'warn');
    }

    isAccBusy = true;
    try {
      const id = editId || ('fa_' + Date.now().toString(36));
      const existing = editId && getAcc().fixedAssets ? getAcc().fixedAssets[editId] : null;
      const record = {
        id,
        name,
        category,
        costCenter,
        purchaseDate,
        purchaseCost,
        salvageValue,
        usefulLifeYears,
        note: serialOrNote,
        status: (existing && existing.status) || 'active',
        disposedDate: (existing && existing.disposedDate) || '',
        disposalAmount: C.num(existing && existing.disposalAmount, 0),
        createdAt: (existing && existing.createdAt) || Date.now(),
        updatedAt: Date.now()
      };

      await C.safeSet(`_accounting/fixedAssets/${id}`, record);

      // If newly bought and user chose to deduct cash/bank now, record as CapEx wallet outflow (not immediate P&L operating expense!)
      if (!editId && (payWallet === 'shopCash' || payWallet === 'bankTransfer')) {
        await C.adjustWallet(payWallet, -purchaseCost);
        await C.postLedger({
          type: 'transfer',
          costCenter,
          category: 'ซื้อสินทรัพย์ถาวร (CapEx)',
          vatCategory: 'none',
          wallet: 'none',
          skipMirror: true,
          amount: purchaseCost,
          date: purchaseDate,
          refType: 'fixed_asset_purchase',
          refId: id,
          note: `ซื้อสินทรัพย์ "${name}" จ่ายจาก${payWallet === 'bankTransfer' ? 'ธนาคาร' : 'เงินสด'}`
        });
      }

      await C.logAudit('SAVE_FIXED_ASSET', `${editId ? 'แก้ไข' : 'เพิ่ม'}สินทรัพย์ "${name}" (${C.fmtMoney(purchaseCost)} บ., ${usefulLifeYears} ปี)`);
      editingAssetId = '';
      C.toast(`✅ บันทึกสินทรัพย์ "${name}" เรียบร้อย`, 'success');
      renderAccounting();
    } catch (err) {
      C.toast('❌ บันทึกสินทรัพย์ไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  function editFixedAsset(id) {
    const a = getAcc().fixedAssets && getAcc().fixedAssets[id];
    if (!a) return;
    editingAssetId = id;
    renderAccounting();
    const form = document.getElementById('fa-form-card');
    if (form && form.scrollIntoView) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function cancelEditAsset() {
    editingAssetId = '';
    renderAccounting();
  }

  async function disposeFixedAsset(id) {
    if (isAccBusy) return;
    const a = getAcc().fixedAssets && getAcc().fixedAssets[id];
    if (!a || a.status === 'disposed') return;

    const m = calcAssetMetrics(a);
    const saleStr = prompt(`จำหน่าย / ขายซาก "${a.name}"\nมูลค่าคงเหลือตามบัญชี (NBV) ปัจจุบัน: ${C.fmtMoney(m.nbv)} บาท\n\nระบุราคาขายซากที่ได้จริง (ใส่ 0 หากปลดทิ้งไม่ได้เงิน):`, String(m.salvage));
    if (saleStr === null) return;
    const saleAmt = C.round2(Math.max(0, C.num(saleStr, 0)));

    let wallet = 'none';
    if (saleAmt > 0) {
      const useBank = confirm(`รับเงินขายซาก ${C.fmtMoney(saleAmt)} บาท เข้า "บัญชีธนาคาร" กด ตกลง (OK)\nรับเป็น "เงินสดหน้าร้าน" กด ยกเลิก (Cancel)`);
      wallet = useBank ? 'bankTransfer' : 'shopCash';
    }

    isAccBusy = true;
    try {
      const today = C.formatLocalYMD();
      const gainLoss = C.round2(saleAmt - m.nbv);
      await C.safeUpdate(`_accounting/fixedAssets/${id}`, {
        status: 'disposed',
        disposedDate: today,
        disposalAmount: saleAmt,
        disposalNBV: m.nbv,
        disposalGainLoss: gainLoss,
        updatedAt: Date.now()
      });

      if (saleAmt > 0 && wallet !== 'none') {
        await C.postLedger({
          type: 'income',
          costCenter: a.costCenter || 'farm',
          category: 'ขายซากสินทรัพย์ถาวร',
          vatCategory: 'vatable',
          wallet,
          amount: saleAmt,
          date: today,
          refType: 'asset_disposal',
          refId: id,
          note: `ขายซาก "${a.name}" (NBV ${C.fmtMoney(m.nbv)} บ. / ${gainLoss >= 0 ? 'กำไร' : 'ขาดทุน'} ${C.fmtMoney(Math.abs(gainLoss))} บ.)`
        });
      }

      await C.logAudit('DISPOSE_FIXED_ASSET', `จำหน่าย "${a.name}" ราคา ${saleAmt} บ. (NBV ${m.nbv} บ.)`);
      C.toast(`🏷️ บันทึกจำหน่าย "${a.name}" เรียบร้อย (${gainLoss >= 0 ? 'กำไร' : 'ขาดทุน'} ${C.fmtMoney(Math.abs(gainLoss))} บ.)`, 'success');
      renderAccounting();
    } catch (err) {
      C.toast('❌ จำหน่ายสินทรัพย์ไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  async function deleteFixedAsset(id) {
    if (isAccBusy) return;
    const a = getAcc().fixedAssets && getAcc().fixedAssets[id];
    if (!a) return;
    if (!confirm(`ยืนยันลบสินทรัพย์ "${a.name}" ลงถังขยะกู้คืน?`)) return;
    isAccBusy = true;
    try {
      await C.softDelete(`_accounting/fixedAssets/${id}`, a, `ลบทะเบียนสินทรัพย์: ${a.name}`);
      if (editingAssetId === id) editingAssetId = '';
      C.toast('🗑️ ย้ายสินทรัพย์ลงถังขยะแล้ว (กู้คืนได้ที่เมนูตั้งค่า)', 'info');
      renderAccounting();
    } catch (err) {
      C.toast('❌ ลบไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  async function postMonthlyDepreciation(ymInput) {
    if (isAccBusy) return;
    const ym = (ymInput && ymInput !== 'ALL') ? ymInput : C.formatLocalYM();
    const summary = computeFixedAssetsSummary(ym);
    if (summary.monthTotalDep <= 0) {
      return C.toast(`ไม่มียอดค่าเสื่อมราคาที่ต้องบันทึกสำหรับเดือน ${ym} ครับ`, 'info');
    }
    if (summary.hasPostedMonth) {
      if (!confirm(`⚠️ เดือน ${ym} เคยบันทึกค่าเสื่อมราคาลงสมุดบัญชีไปแล้ว (${C.fmtMoney(summary.postedInMonth)} บ.)\nต้องการบันทึกเพิ่มอีกครั้งจริงหรือไม่?`)) return;
    } else {
      if (!confirm(`📝 บันทึกค่าเสื่อมราคาประจำเดือน ${ym} รวม ${C.fmtMoney(summary.monthTotalDep)} บาท ลงสมุดบัญชี?\n\n* ค่าเสื่อมเป็นค่าใช้จ่ายทางบัญชี (Non-Cash) จะไม่หักเงินสดในลิ้นชัก/ธนาคาร แต่จะนำไปคำนวณต้นทุนไข่และลดภาษีตามจริงครับ`)) return;
    }

    isAccBusy = true;
    try {
      const { end } = getMonthRangeYMD(ym);
      const today = C.formatLocalYMD();
      const postDate = end <= today ? end : today;
      const ccLabels = { farm: 'ฝั่งฟาร์มผลิต', delivery: 'ฝั่งขนส่ง/สายส่ง', retail: 'ฝั่งหน้าร้าน', admin: 'บริหารทั่วไป' };
      let postedCount = 0;

      for (const [cc, amt] of Object.entries(summary.byCCMonth)) {
        if (amt <= 0) continue;
        await C.postLedger({
          type: 'expense',
          costCenter: cc,
          category: 'ค่าเสื่อมราคาสินทรัพย์ถาวร',
          vatCategory: 'none',
          wallet: 'none',
          amount: amt,
          date: postDate,
          refType: 'depreciation',
          refId: `dep_${ym}_${cc}`,
          note: `ค่าเสื่อมราคาประจำเดือน ${ym} (${ccLabels[cc] || cc})`
        });
        postedCount++;
      }

      await C.logAudit('POST_DEPRECIATION', `บันทึกค่าเสื่อมเดือน ${ym} รวม ${C.fmtMoney(summary.monthTotalDep)} บ. (${postedCount} แผนก)`);
      C.toast(`✅ บันทึกค่าเสื่อมเดือน ${ym} (${C.fmtMoney(summary.monthTotalDep)} บ.) ลงบัญชีแล้ว!`, 'success');
      renderAccounting();
    } catch (err) {
      C.toast('❌ บันทึกค่าเสื่อมไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isAccBusy = false;
    }
  }

  // ================= 5. Print Formal Payment Voucher (ใบสำคัญจ่าย) =================
  function printPaymentVoucher(ym, txKey) {
    const tx = getFlatLedger(ym).find(x => x.key === txKey);
    if (!tx) return C.toast('ไม่พบรายการนี้', 'error');
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const html = `
      <div style="font-family:Prompt,Tahoma,sans-serif;max-width:680px;margin:0 auto;padding:24px;border:2px solid #0f172a;border-radius:12px;color:#0f172a;font-size:13px;line-height:1.6;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
          <div>
            <div style="font-size:18px;font-weight:800;">${C.esc(cfg.farmName || C.SHOP_ID)}</div>
            <div style="font-size:12px;color:#475569;">เอกสารประกอบการลงบัญชีและหักค่าใช้จ่ายตามจริง (ภ.ง.ด.90/94)</div>
          </div>
          <div style="text-align:right;">
            <div style="font-size:16px;font-weight:800;">ใบสำคัญจ่าย (Payment Voucher)</div>
            <div style="font-family:monospace;font-size:12px;">เลขที่: PV-${C.esc(txKey.slice(-6).toUpperCase())}</div>
            <div style="font-size:12px;">วันที่: ${C.esc(tx.date)}</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;margin-bottom:16px;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">หมวดหมู่ / แผนกต้นทุน</th>
              <th style="border:1px solid #cbd5e1;padding:8px;text-align:left;">รายละเอียดการจ่ายเงิน</th>
              <th style="border:1px solid #cbd5e1;padding:8px;text-align:right;">จำนวนเงิน (บาท)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:8px;">${C.esc(tx.category)} (${C.esc(tx.costCenter)})</td>
              <td style="border:1px solid #cbd5e1;padding:8px;">${C.esc(tx.note || '-')}</td>
              <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;font-weight:800;">${C.fmtMoney(tx.amount)}</td>
            </tr>
            <tr style="background:#f8fafc;">
              <td colspan="2" style="border:1px solid #cbd5e1;padding:8px;text-align:right;font-weight:800;">รวมยอดจ่ายสุทธิ</td>
              <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;font-size:15px;font-weight:800;">${C.fmtMoney(tx.amount)} บาท</td>
            </tr>
          </tbody>
        </table>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:30px;margin-top:36px;text-align:center;">
          <div>
            <div>ลงชื่อ ...................................................... ผู้รับเงิน</div>
            <div style="margin-top:4px;font-size:11px;color:#475569;">( .......................................................... )</div>
            <div style="margin-top:4px;font-size:11px;color:#475569;">เลขบัตร ปชช.: ..........................................</div>
          </div>
          <div>
            <div>ลงชื่อ ...................................................... ผู้จ่ายเงิน/อนุมัติ</div>
            <div style="margin-top:4px;font-size:11px;color:#475569;">( ${C.esc(cfg.accountName || cfg.farmName || 'เจ้าของฟาร์ม')} )</div>
            <div style="margin-top:4px;font-size:11px;color:#475569;">วันที่ ........ / ........ / ............</div>
          </div>
        </div>
      </div>
    `;
    const w = global.open('', '_blank', 'width=760,height=640');
    if (!w) return C.toast('กรุณาอนุญาต Pop-up เพื่อพิมพ์ใบสำคัญจ่ายครับ', 'warn');
    w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>ใบสำคัญจ่าย</title><link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;700;800&display=swap" rel="stylesheet"></head><body style="margin:16px;background:#fff;">${html}<script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script></body></html>`);
    w.document.close();
  }

  // ================= 6. Five Professional CSV Exports =================
  function exportCSV(kind) {
    const today = C.formatLocalYMD();
    if (kind === 'cashbook') {
      const rows = [['วันที่', 'ประเภท', 'แผนกต้นทุน', 'หมวดหมู่', 'กลุ่ม VAT', 'กระเป๋าเงิน', 'รายละเอียด', 'รายรับ (บ.)', 'รายจ่าย/สูญเสีย (บ.)']];
      getFlatLedger(selectedYM).forEach(tx => {
        const isInc = tx.type === 'income' || tx.type === 'deposit_forfeit';
        const isExp = tx.type === 'expense' || tx.type === 'loss';
        rows.push([tx.date, tx.type, tx.costCenter, tx.category, tx.vatCategory, tx.wallet, tx.note || '-', isInc ? tx.amount : 0, isExp ? tx.amount : 0]);
      });
      C.downloadCSV(`egg-cashbook-${C.SHOP_ID}-${selectedYM}.csv`, rows);
    } else if (kind === 'flock_pl') {
      const houses = Object.values((C.state.farm && C.state.farm.houses) || {});
      const allLogs = getFlatDailyLogs('ALL');
      const allTx = getFlatLedger('ALL');
      const rows = [['โรงเรือน', 'สายพันธุ์', 'วันลงไก่', 'ไก่ตั้งต้น', 'ไก่คงเหลือ', 'ไข่ดีสะสม(ฟอง)', 'อาหารใช้(กก.)', 'ต้นทุนอาหาร(บ.)', 'ตัดจำหน่ายแม่ไก่(บ.)', 'ค่ายา/อื่นๆ(บ.)', 'ต้นทุนรวม(บ.)', 'ต้นทุนเฉลี่ย/แผง(บ.)']];
      const ept = Math.max(1, C.num(C.state.config.eggsPerTray, 30));
      houses.forEach(h => {
        const hLogs = allLogs.filter(l => l.houseId === h.id);
        const eggs = hLogs.reduce((s, l) => s + C.num(l.totalGoodEggs), 0);
        const fKg = C.round2(hLogs.reduce((s, l) => s + C.num(l.feedKg), 0));
        const fCost = C.round2(hLogs.reduce((s, l) => s + C.num(l.feedCost), 0));
        const amort = C.round2(hLogs.reduce((s, l) => s + C.num(l.dailyAmortization), 0));
        const other = C.round2(allTx.filter(t => t.type === 'expense' && t.houseId === h.id && t.refType !== 'flock' && t.refType !== 'feed_purchase').reduce((s, t) => s + C.num(t.amount), 0));
        const tot = C.round2(fCost + amort + other);
        const perTray = eggs > 0 ? C.round2((tot / eggs) * ept) : 0;
        rows.push([h.name, h.breed, h.startDate, h.initialHens, h.currentHens, eggs, fKg, fCost, amort, other, tot, perTray]);
      });
      C.downloadCSV(`egg-flock-cost-pl-${C.SHOP_ID}-${today}.csv`, rows);
    } else if (kind === 'arap') {
      const rows = [['ฝั่งบัญชี', 'ชื่อคู่ค้า/ลูกค้า', 'เลขที่อ้างอิง/เบอร์โทร', 'วันครบกำหนด', 'ยอดทั้งหมด(บ.)', 'ชำระแล้ว(บ.)', 'คงค้าง(บ.)', 'สถานะ']];
      const ar = computeARAging();
      Object.values(ar.byCustomer).forEach(c => {
        rows.push(['ลูกหนี้ (AR)', c.name, c.phone, `ค้างสูงสุด ${c.maxAge} วัน`, c.totalOwed, 0, c.totalOwed, 'ค้างรับ']);
      });
      getPayablesList().forEach(ap => {
        const rem = C.round2(Math.max(0, C.num(ap.totalAmount) - C.num(ap.paidAmount)));
        rows.push(['เจ้าหนี้ (AP)', ap.supplierName, ap.invoiceNo, ap.dueDate, ap.totalAmount, ap.paidAmount, rem, ap.status]);
      });
      C.downloadCSV(`egg-ar-ap-aging-${C.SHOP_ID}-${today}.csv`, rows);
    } else if (kind === 'vat_split') {
      const cfg = getAcc().taxConfig || {};
      const isExcl = cfg.vatMode === 'excluded';
      const rows = [['วันที่', 'กลุ่มภาษี', 'หมวดหมู่', 'รายละเอียด', 'มูลค่าก่อน VAT (บ.)', 'VAT 7% (บ.)', 'ยอดสุทธิ (บ.)']];
      getFlatLedger(selectedYM).filter(t => t.type === 'income' || t.type === 'deposit_forfeit').forEach(tx => {
        const amt = C.num(tx.amount);
        if (tx.vatCategory === 'vatable') {
          const base = isExcl ? amt : C.round2(amt / 1.07);
          const vat = isExcl ? C.round2(amt * 0.07) : C.round2(amt - base);
          rows.push([tx.date, 'VAT 7% (ต้องเสีย VAT)', tx.category, tx.note || '-', base, vat, isExcl ? C.round2(base + vat) : amt]);
        } else {
          rows.push([tx.date, 'ยกเว้น VAT (ไข่สด/ฟาร์ม)', tx.category, tx.note || '-', amt, 0, amt]);
        }
      });
      C.downloadCSV(`egg-vat-split-pp30-${C.SHOP_ID}-${selectedYM}.csv`, rows);
    } else if (kind === 'valuation') {
      const rows = [['หมวดสินทรัพย์', 'รายการ', 'จำนวนคงเหลือ', 'หน่วย', 'มูลค่าทุน/หน่วย (บ.)', 'มูลค่ารวม (บ.)']];
      const bench = C.num(C.state.config.marketBenchmarkEgg, 3.2);
      Object.values(C.state.grades || {}).forEach(g => {
        if (!g || !g.name) return;
        const val = C.round2(C.num(g.stockEggs) * bench);
        rows.push(['สต็อกไข่', g.name, g.stockEggs, 'ฟอง', bench, val]);
      });
      Object.values((C.state.farm && C.state.farm.feedStock) || {}).forEach(f => {
        if (!f || !f.name) return;
        rows.push(['สต็อกอาหารสัตว์', f.name, f.stockKg, 'กก.', f.costPerKg, C.round2(C.num(f.stockKg) * C.num(f.costPerKg))]);
      });
      Object.values(getAcc().flockAssets || {}).forEach(a => {
        const nbv = Math.max(0, C.round2(C.num(a.purchaseCost) - C.num(a.accumulatedAmortization) - C.num(a.mortalityWriteOff)));
        rows.push(['สินทรัพย์รุ่นแม่ไก่', a.houseName || a.houseId, 1, 'รุ่น', nbv, nbv]);
      });
      getFixedAssetsList().filter(a => a.status !== 'disposed').forEach(a => {
        const fm = calcAssetMetrics(a);
        rows.push(['สินทรัพย์ถาวร (NBV)', `${a.name} (${(ASSET_CATEGORIES[a.category] && ASSET_CATEGORIES[a.category].label) || a.category})`, 1, 'รายการ', fm.nbv, fm.nbv]);
      });
      C.downloadCSV(`egg-inventory-valuation-${C.SHOP_ID}-${today}.csv`, rows);
    } else if (kind === 'fixed_assets') {
      if (global.EggDepreciation && typeof global.EggDepreciation.exportFixedAssetsCSV === 'function') {
        return global.EggDepreciation.exportFixedAssetsCSV();
      }
      const rows = [['ชื่อสินทรัพย์', 'หมวดหมู่', 'แผนกต้นทุน', 'วันที่ซื้อ', 'ราคาซื้อ (บ.)', 'มูลค่าซาก (บ.)', 'อายุใช้งาน (ปี)', 'ค่าเสื่อม/ปี (บ.)', 'ค่าเสื่อม/เดือน (บ.)', 'ค่าเสื่อมสะสม (บ.)', 'มูลค่าคงเหลือ NBV (บ.)', 'สถานะ', 'หมายเหตุ']];
      getFixedAssetsList().forEach(a => {
        const fm = calcAssetMetrics(a);
        const st = a.status === 'disposed' ? `จำหน่ายแล้ว (${a.disposedDate || '-'})` : (fm.isFullyDepreciated ? 'ตัดเสื่อมครบแล้ว' : 'ใช้งานอยู่');
        const catLbl = (ASSET_CATEGORIES[a.category] && ASSET_CATEGORIES[a.category].label) || a.category;
        rows.push([a.name, catLbl, a.costCenter || 'farm', a.purchaseDate || '-', fm.cost, fm.salvage, fm.years, fm.annualDep, fm.monthlyDep, fm.accumulatedDep, fm.nbv, st, a.note || '-']);
      });
      C.downloadCSV(`egg-fixed-assets-depreciation-${C.SHOP_ID}-${today}.csv`, rows);
    }
    C.toast('⬇️ ดาวน์โหลดไฟล์ CSV เรียบร้อยแล้ว', 'success');
  }

  // ================= Main Renderer =================
  function renderAccounting(containerId) {
    if (containerId) mountId = containerId;
    const root = mountId ? document.getElementById(mountId) : null;
    if (!root) return;

    const acc = getAcc();
    const wallets = acc.wallets || {};
    const driverPendingLive = getLiveDriverPendingCash();
    const m = computePeriodMetrics(selectedYM);
    const ar = computeARAging();
    const payables = getPayablesList();
    const unpaidAPTotal = C.round2(payables.filter(p => p.status !== 'paid').reduce((s, p) => s + Math.max(0, C.num(p.totalAmount) - C.num(p.paidAmount)), 0));

    const assetSum = computeFixedAssetsSummary(selectedYM === 'ALL' ? C.formatLocalYM() : selectedYM);

    const subTabs = [
      ['overview', '📊 งบ 2 ขา & ต้นทุนต่อแผง'],
      ['assets',   `🏭 ค่าเสื่อม & สินทรัพย์${assetSum.assets.length > 0 ? ' (' + assetSum.assets.length + ')' : ''}`],
      ['arap',     `📑 ลูกหนี้ AR / เจ้าหนี้ AP ${(ar.buckets.total > 0 || unpaidAPTotal > 0) ? '•' : ''}`],
      ['trays',    '♻️ บัญชีมัดจำแผง'],
      ['tax',      '🧾 ภาษีฟาร์ม (VAT / ภ.ง.ด.)'],
      ['export',   '📤 ส่งออกส่งบัญชี (6 CSV)']
    ];

    let bodyHtml = '';

    if (activeSubTab === 'overview') {
      const houses = Object.values((C.state.farm && C.state.farm.houses) || {});
      const allLogs = getFlatDailyLogs('ALL');
      const ept = Math.max(1, C.num(C.state.config.eggsPerTray, 30));
      const liquidCash = C.round2(C.num(wallets.shopCash) + C.num(wallets.bankTransfer));

      bodyHtml = `
        <div class="space-y-4">
          <!-- Month Picker & Key Executive KPIs -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <div>
                <h3 class="font-extrabold text-sm text-slate-900">📊 งบกำไร–ขาดทุน & ต้นทุนผลิตจริง (${selectedYM === 'ALL' ? 'สะสมทั้งหมด' : 'เดือน ' + selectedYM})</h3>
                <p class="text-[11px] text-slate-500">แยกฝั่งฟาร์มผลิต vs ร้านค้า/สายส่ง พร้อมกระทบยอดกระเป๋าเงิน 4 กอง</p>
              </div>
              <div class="flex items-center gap-1.5 text-xs">
                <input type="month" value="${selectedYM === 'ALL' ? C.formatLocalYM() : selectedYM}" onchange="EggAccounting.setMonthFilter(this.value)" class="px-3 py-1.5 border rounded-xl bg-slate-50 font-bold">
                <button type="button" onclick="EggAccounting.setMonthFilter('ALL')" class="px-3 py-1.5 rounded-xl font-bold ${selectedYM === 'ALL' ? 'bg-slate-900 text-amber-300' : 'bg-slate-100 text-slate-700'}">ทั้งหมด</button>
              </div>
            </div>

            <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5">
                <div class="text-[11px] font-bold text-emerald-800">รายรับรวม (ยกเว้น+VAT)</div>
                <div class="text-xl font-extrabold text-emerald-700 mt-0.5">${C.fmtMoney(m.totalIncome)} ฿</div>
                <div class="text-[10px] text-emerald-700">ไข่สด ${C.fmtMoney(m.incExempt)} • เสริมฟาร์ม ${C.fmtMoney(m.incFarmOther)}</div>
              </div>
              <div class="bg-rose-50 border border-rose-200 rounded-2xl p-3.5">
                <div class="text-[11px] font-bold text-rose-800">รายจ่ายรวมทุกแผนก</div>
                <div class="text-xl font-extrabold text-rose-700 mt-0.5">${C.fmtMoney(m.totalExpense)} ฿</div>
                <div class="text-[10px] text-rose-700">ฟาร์ม ${C.fmtMoney(m.expFarm)} • ร้าน/ส่ง ${C.fmtMoney(m.expRetail + m.expDelivery)}</div>
              </div>
              <div class="bg-amber-50 border border-amber-200 rounded-2xl p-3.5">
                <div class="text-[11px] font-bold text-amber-900">🥚 ต้นทุนผลิตจริง / แผง</div>
                <div class="text-xl font-extrabold text-amber-700 mt-0.5">${m.prodCostPerTray > 0 ? C.fmtMoney(m.prodCostPerTray) + ' ฿' : '-'}</div>
                <div class="text-[10px] text-amber-800">ขายเฉลี่ย ${C.fmtMoney(m.avgSellPerTray)} ฿ • กำไร ${m.marginPerTray >= 0 ? '+' : ''}${C.fmtMoney(m.marginPerTray)} ฿/แผง${m.estUnpostedFarmDep > 0 && m.prodCostPerTrayWithDep > m.prodCostPerTray ? ` • รวมค่าเสื่อม ${C.fmtMoney(m.prodCostPerTrayWithDep)} ฿` : ''}</div>
              </div>
              <div class="bg-slate-900 text-white rounded-2xl p-3.5">
                <div class="text-[11px] font-bold text-amber-300">✨ กำไรสุทธิ (รายรับ−รายจ่าย)</div>
                <div class="text-xl font-extrabold ${m.netProfitCashAccrual >= 0 ? 'text-emerald-400' : 'text-rose-400'} mt-0.5">${m.netProfitCashAccrual >= 0 ? '+' : ''}${C.fmtMoney(m.netProfitCashAccrual)} ฿</div>
                <div class="text-[10px] text-slate-300">💔 มูลค่าไข่แตก/ไก่ตาย: ${C.fmtMoney(m.totalLoss)} ฿</div>
              </div>
            </div>

            <!-- 4-Wallet Reconciliation Strip -->
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
              <div class="bg-slate-50 border rounded-2xl p-3"><div class="text-[10px] text-slate-500">💵 ลิ้นชักเงินสดหน้าร้าน</div><div class="text-base font-extrabold text-slate-900">${C.fmtMoney(wallets.shopCash)} ฿</div></div>
              <div class="bg-sky-50 border border-sky-200 rounded-2xl p-3"><div class="text-[10px] text-sky-700">🏦 บัญชีธนาคาร / พร้อมเพย์</div><div class="text-base font-extrabold text-sky-800">${C.fmtMoney(wallets.bankTransfer)} ฿</div></div>
              <div class="bg-orange-50 border border-orange-200 rounded-2xl p-3"><div class="text-[10px] text-orange-800">🚚 เงินสดค้างมือคนขับรถ</div><div class="text-base font-extrabold text-orange-700">${C.fmtMoney(driverPendingLive)} ฿</div></div>
              <div class="bg-teal-50 border border-teal-200 rounded-2xl p-3"><div class="text-[10px] text-teal-800">♻️ เงินมัดจำแผง (หนี้สิน)</div><div class="text-base font-extrabold text-teal-800">${C.fmtMoney(wallets.trayDepositLiability)} ฿</div></div>
            </div>
            <div class="bg-indigo-50 border border-indigo-200 rounded-2xl px-3.5 py-2 text-[11px] font-bold text-indigo-950 flex flex-wrap justify-between gap-2">
              <span>💧 เงินสดพร้อมใช้ (สด+ธนาคาร): <strong>${C.fmtMoney(liquidCash)} บ.</strong></span>
              <span>📑 ลูกหนี้รอเก็บ (AR): <strong class="text-emerald-700">+${C.fmtMoney(ar.buckets.total)} บ.</strong></span>
              <span>📋 เจ้าหนี้รอจ่าย (AP): <strong class="text-rose-700">-${C.fmtMoney(unpaidAPTotal)} บ.</strong></span>
              <span>🏭 ค่าเสื่อมสินทรัพย์งวดนี้: <strong class="text-amber-800">${C.fmtMoney(m.fixedDepPostedTotal > 0 ? m.fixedDepPostedTotal : assetSum.monthTotalDep)} บ.</strong>${m.fixedDepPostedTotal > 0 ? ' (ลงบัญชีแล้ว)' : (assetSum.monthTotalDep > 0 ? ' (ยังไม่ลงบัญชี)' : '')}</span>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <!-- Manual Ledger Entry + Wallet Transfer -->
            <div class="lg:col-span-5 space-y-4">
              <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
                <h3 class="font-extrabold text-sm text-slate-900">➕ บันทึกรายรับ–รายจ่ายเพิ่มเติม</h3>
                <div class="grid grid-cols-2 gap-2 text-xs">
                  <select id="acc-m-type" class="px-3 py-2 border rounded-xl bg-white font-bold">
                    <option value="expense">🔴 รายจ่าย</option>
                    <option value="income">🟢 รายรับอื่น</option>
                  </select>
                  <select id="acc-m-cc" class="px-3 py-2 border rounded-xl bg-white font-bold">
                    <option value="farm">🐔 ฝั่งฟาร์มผลิต</option>
                    <option value="retail">🏪 ฝั่งหน้าร้าน</option>
                    <option value="delivery">🚚 ฝั่งขนส่ง/สายส่ง</option>
                    <option value="admin">🏢 บริหาร/ซ่อมบำรุง</option>
                  </select>
                  <select id="acc-m-cat" class="px-3 py-2 border rounded-xl bg-white font-bold">
                    <option value="ค่าน้ำ-ค่าไฟโรงเรือน">⚡ ค่าน้ำ-ค่าไฟโรงเรือน</option>
                    <option value="ค่าซ่อมบำรุงอุปกรณ์/รถ">🔧 ค่าซ่อมบำรุง/รถส่งไข่</option>
                    <option value="ค่าน้ำมันรถส่งของ">⛽ ค่าน้ำมันรถ</option>
                    <option value="ค่าเช่าที่/ค่าเช่าแผง">🏠 ค่าเช่าที่</option>
                    <option value="ค่าแรงคนงาน/เบี้ยเลี้ยง">👥 ค่าแรง/เบี้ยเลี้ยง</option>
                    <option value="ดอกเบี้ย/ค่าธรรมเนียม">🏦 ดอกเบี้ย/ค่าธรรมเนียม</option>
                    <option value="รายได้อื่นๆ">💰 รายได้อื่นๆ</option>
                    <option value="อื่นๆ">📝 อื่นๆ</option>
                  </select>
                  <select id="acc-m-wallet" class="px-3 py-2 border rounded-xl bg-white font-bold">
                    <option value="shopCash">💵 เงินสดลิ้นชัก</option>
                    <option value="bankTransfer">🏦 บัญชีธนาคาร</option>
                  </select>
                  <select id="acc-m-vat" class="px-3 py-2 border rounded-xl bg-white">
                    <option value="none">ไม่ระบุ VAT / รายจ่าย</option>
                    <option value="exempt">รายรับยกเว้น VAT</option>
                    <option value="vatable">รายรับต้องเสีย VAT</option>
                  </select>
                  <input id="acc-m-date" type="date" value="${C.formatLocalYMD()}" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                  <input id="acc-m-note" type="text" placeholder="รายละเอียด เช่น ค่าไฟเล้า 1 เดือน ธ.ค. *" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50">
                  <input id="acc-m-amt" type="number" step="0.5" min="1" placeholder="จำนวนเงิน (บาท) *" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50 font-extrabold text-rose-700">
                </div>
                <button type="button" onclick="EggAccounting.submitManualEntry()" class="w-full bg-slate-900 hover:bg-slate-800 text-amber-300 py-2.5 rounded-xl font-extrabold text-xs shadow">💾 บันทึกลงสมุดบัญชี</button>
              </div>

              <!-- Wallet Transfer -->
              <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                <h3 class="font-extrabold text-xs text-slate-800">🔁 โอนย้ายเงินระหว่างกระเป๋า (เช่น นำเงินสดหน้าร้านฝากธนาคาร)</h3>
                <div class="grid grid-cols-3 gap-2 text-xs">
                  <select id="acc-tr-from" class="px-2 py-2 border rounded-xl bg-white font-bold"><option value="shopCash">จาก เงินสด</option><option value="bankTransfer">จาก ธนาคาร</option></select>
                  <select id="acc-tr-to" class="px-2 py-2 border rounded-xl bg-white font-bold"><option value="bankTransfer">เข้า ธนาคาร</option><option value="shopCash">เข้า เงินสด</option></select>
                  <input id="acc-tr-amt" type="number" min="1" placeholder="บาท" class="px-2.5 py-2 border rounded-xl bg-slate-50 font-bold">
                </div>
                <button type="button" onclick="EggAccounting.transferBetweenWallets()" class="w-full py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs">ย้ายยอดเงิน</button>
              </div>
            </div>

            <!-- Ledger History + Flock P&L -->
            <div class="lg:col-span-7 space-y-4">
              <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                <h3 class="font-extrabold text-sm text-slate-900">📒 สมุดบัญชีล่าสุด (${m.entries.length} รายการ)</h3>
                <div class="space-y-1.5 max-h-72 overflow-y-auto text-xs">
                  ${m.entries.slice(0, 30).map(tx => {
                    const isInc = tx.type === 'income' || tx.type === 'deposit_forfeit';
                    const isExp = tx.type === 'expense';
                    const isLoss = tx.type === 'loss';
                    const amtCls = isInc ? 'text-emerald-700' : (isExp ? 'text-rose-700' : (isLoss ? 'text-amber-700' : 'text-sky-700'));
                    const sign = isInc ? '+' : (isExp ? '-' : '');
                    return `
                      <div class="flex justify-between items-center gap-2 bg-slate-50 border rounded-xl px-3 py-2">
                        <div class="min-w-0">
                          <div class="font-bold text-slate-800 truncate">[${C.esc(tx.costCenter)}] ${C.esc(tx.category)} • ${C.esc(tx.note || '-')}</div>
                          <div class="text-[10px] text-slate-400">${C.esc(tx.date)} • ${C.esc(tx.wallet)}${tx.vatCategory === 'vatable' ? ' • VAT' : ''}</div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                          <strong class="${amtCls}">${sign}${C.fmtMoney(tx.amount)} ฿</strong>
                          ${isExp ? `<button type="button" onclick="EggAccounting.printPaymentVoucher('${C.esc(tx.ym)}','${C.esc(tx.key)}')" title="พิมพ์ใบสำคัญจ่าย" class="px-2 py-1 rounded-lg bg-white border text-[10px] font-bold text-slate-700">🖨️ PV</button>` : ''}
                        </div>
                      </div>
                    `;
                  }).join('') || '<div class="text-center text-slate-400 py-8">ยังไม่มีรายการบัญชีในช่วงเวลานี้</div>'}
                </div>
              </div>

              <!-- Flock P&L Summary -->
              ${houses.length > 0 ? `
                <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                  <h3 class="font-extrabold text-sm text-slate-900">🐔 สรุปต้นทุนสะสมรายรุ่นไก่ (Flock Costing)</h3>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    ${houses.map(h => {
                      const hLogs = allLogs.filter(l => l.houseId === h.id);
                      const eggs = hLogs.reduce((s, l) => s + C.num(l.totalGoodEggs), 0);
                      const fCost = C.round2(hLogs.reduce((s, l) => s + C.num(l.feedCost), 0));
                      const amort = C.round2(hLogs.reduce((s, l) => s + C.num(l.dailyAmortization), 0));
                      const perTray = eggs > 0 ? C.round2(((fCost + amort) / eggs) * ept) : 0;
                      return `
                        <div class="bg-slate-50 border rounded-2xl p-3 space-y-1">
                          <div class="font-extrabold text-slate-900">${C.esc(h.name)} (${C.fmtInt(h.currentHens)} ตัว)</div>
                          <div class="text-[11px] text-slate-600">ไข่สะสม: <strong>${C.esc(C.eggsToDisplay(eggs).text)}</strong></div>
                          <div class="text-[11px] text-slate-600">ค่าอาหาร ${C.fmtMoney(fCost)} บ. + เสื่อมไก่ ${C.fmtMoney(amort)} บ.</div>
                          <div class="text-xs font-extrabold text-amber-700">ต้นทุนอาหาร+แม่ไก่เฉลี่ย: ${perTray > 0 ? C.fmtMoney(perTray) + ' บ./แผง' : '-'}</div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                </div>
              ` : ''}
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'assets') {
      if (global.EggDepreciation && typeof global.EggDepreciation.renderDepreciationTab === 'function') {
        bodyHtml = global.EggDepreciation.renderDepreciationTab(selectedYM);
      } else {
      const editA = editingAssetId && acc.fixedAssets ? acc.fixedAssets[editingAssetId] : null;
      const depYM = selectedYM === 'ALL' ? C.formatLocalYM() : selectedYM;
      const flockList = Object.values(acc.flockAssets || {});
      const ccLabels = { farm: '🐔 ฟาร์มผลิต', delivery: '🚚 ขนส่ง/สายส่ง', retail: '🏪 หน้าร้าน', admin: '🏢 บริหาร' };
      const initCost = editA ? C.num(editA.purchaseCost, 0) : 0;
      const initSalv = editA ? C.num(editA.salvageValue, 1) : 1;
      const initYrs = editA ? C.num(editA.usefulLifeYears, 5) : 20;
      const initBase = Math.max(0, C.round2(initCost - Math.min(initCost, initSalv)));

      bodyHtml = `
        <div class="space-y-4">
          <!-- Executive Fixed Assets & Depreciation KPI Strip -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <div>
                <h3 class="font-extrabold text-sm text-slate-900">🏭 ทะเบียนสินทรัพย์ถาวร & คำนวณค่าเสื่อมราคาฟาร์มไข่ (วิธีเส้นตรง)</h3>
                <p class="text-[11px] text-slate-500">คำนวณค่าเสื่อมโรงเรือน กรงตับ เครื่องคัดไข่ รถสายส่ง โซลาร์เซลล์ อัตโนมัติรายวัน–รายเดือน และกดลงบัญชีลดภาษีตามจริงได้ใน 1 คลิก</p>
              </div>
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <input type="month" value="${depYM}" onchange="EggAccounting.setMonthFilter(this.value)" class="px-3 py-1.5 border rounded-xl bg-slate-50 font-bold">
                <button type="button" onclick="EggAccounting.postMonthlyDepreciation('${depYM}')" class="px-3.5 py-2 rounded-xl font-extrabold shadow ${assetSum.hasPostedMonth ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' : 'bg-amber-500 hover:bg-amber-600 text-slate-950'}">
                  ${assetSum.hasPostedMonth ? `✅ ลงค่าเสื่อมเดือน ${depYM} แล้ว (${C.fmtMoney(assetSum.postedInMonth)} ฿)` : `📝 ลงค่าเสื่อมเดือน ${depYM} (${C.fmtMoney(assetSum.monthTotalDep)} ฿)`}
                </button>
              </div>
            </div>

            <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
                <div class="text-[11px] font-bold text-slate-600">มูลค่าสินทรัพย์ตั้งต้น (ใช้งานอยู่)</div>
                <div class="text-xl font-extrabold text-slate-900 mt-0.5">${C.fmtMoney(assetSum.totalCost)} ฿</div>
                <div class="text-[10px] text-slate-500">${assetSum.activeCount} รายการกำลังตัดเสื่อม</div>
              </div>
              <div class="bg-rose-50 border border-rose-200 rounded-2xl p-3.5">
                <div class="text-[11px] font-bold text-rose-800">ค่าเสื่อมสะสมจนถึงวันนี้</div>
                <div class="text-xl font-extrabold text-rose-700 mt-0.5">${C.fmtMoney(assetSum.totalAccumDep)} ฿</div>
                <div class="text-[10px] text-rose-700">${assetSum.totalCost > 0 ? Math.round((assetSum.totalAccumDep / assetSum.totalCost) * 100) : 0}% ของมูลค่าตั้งต้น</div>
              </div>
              <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3.5">
                <div class="text-[11px] font-bold text-emerald-800">มูลค่าคงเหลือตามบัญชี (NBV)</div>
                <div class="text-xl font-extrabold text-emerald-700 mt-0.5">${C.fmtMoney(assetSum.totalNBV)} ฿</div>
                <div class="text-[10px] text-emerald-700">สินทรัพย์ถาวรคงเหลือสุทธิ</div>
              </div>
              <div class="bg-amber-50 border border-amber-200 rounded-2xl p-3.5">
                <div class="text-[11px] font-bold text-amber-900">📉 ค่าเสื่อมราคา / เดือน</div>
                <div class="text-xl font-extrabold text-amber-700 mt-0.5">${C.fmtMoney(assetSum.activeMonthlyTotal)} ฿</div>
                <div class="text-[10px] text-amber-800">เฉลี่ย ${C.fmtMoney(assetSum.activeDailyTotal)} บ./วัน (ฟาร์ม ${C.fmtMoney(assetSum.activeFarmDaily)} บ./วัน)</div>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <!-- Add / Edit Fixed Asset Form -->
            <div id="fa-form-card" class="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 text-xs h-fit">
              <div class="flex justify-between items-center">
                <h3 class="font-extrabold text-sm text-slate-900">${editA ? '✏️ แก้ไขข้อมูลสินทรัพย์' : '➕ เพิ่มสินทรัพย์ถาวรฟาร์มไข่'}</h3>
                ${editA ? `<button type="button" onclick="EggAccounting.cancelEditAsset()" class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 font-bold">ยกเลิกแก้ไข</button>` : ''}
              </div>

              ${!editA ? `
                <div class="space-y-1">
                  <div class="text-[10px] font-bold text-slate-500">⚡ เลือกตัวอย่างสินทรัพย์ฟาร์มไข่ (กรอกให้อัตโนมัติ):</div>
                  <div class="flex flex-wrap gap-1.5">
                    ${ASSET_PRESETS.map((p, idx) => `
                      <button type="button" onclick="EggAccounting.applyAssetPreset(${idx})" class="px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 font-bold text-[10.5px]">+ ${C.esc(p.name.slice(0, 18))}</button>
                    `).join('')}
                  </div>
                </div>
              ` : ''}

              <input type="hidden" id="fa-edit-id" value="${C.esc(editingAssetId)}">
              <div class="grid grid-cols-2 gap-2">
                <div class="col-span-2">
                  <label class="block text-[10px] font-bold text-slate-600 mb-0.5">ชื่อสินทรัพย์ / อุปกรณ์ *</label>
                  <input id="fa-name" type="text" value="${C.esc(editA ? editA.name : '')}" placeholder="เช่น โรงเรือน EVAP เล้า 1, เครื่องคัดไข่..." class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                </div>
                <div class="col-span-2 sm:col-span-1">
                  <label class="block text-[10px] font-bold text-slate-600 mb-0.5">หมวดสินทรัพย์ (ตามสรรพากร)</label>
                  <select id="fa-cat" onchange="EggAccounting.onAssetCategoryChange()" class="w-full px-2.5 py-2 border rounded-xl bg-white font-bold">
                    ${Object.entries(ASSET_CATEGORIES).map(([k, v]) => `<option value="${k}" ${(editA ? editA.category : 'building') === k ? 'selected' : ''}>${v.label} (${v.defaultYears} ปี)</option>`).join('')}
                  </select>
                </div>
                <div class="col-span-2 sm:col-span-1">
                  <label class="block text-[10px] font-bold text-slate-600 mb-0.5">แผนกต้นทุน</label>
                  <select id="fa-cc" class="w-full px-2.5 py-2 border rounded-xl bg-white font-bold">
                    <option value="farm" ${(editA ? editA.costCenter : 'farm') === 'farm' ? 'selected' : ''}>🐔 ฝั่งฟาร์มผลิต</option>
                    <option value="delivery" ${editA && editA.costCenter === 'delivery' ? 'selected' : ''}>🚚 ฝั่งขนส่ง/สายส่ง</option>
                    <option value="retail" ${editA && editA.costCenter === 'retail' ? 'selected' : ''}>🏪 ฝั่งหน้าร้าน</option>
                    <option value="admin" ${editA && editA.costCenter === 'admin' ? 'selected' : ''}>🏢 บริหารทั่วไป</option>
                  </select>
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-slate-600 mb-0.5">ราคาซื้อ (บาท) *</label>
                  <input id="fa-cost" type="number" min="1" step="1" value="${editA ? initCost : ''}" oninput="EggAccounting.updateAssetPreview()" placeholder="เช่น 150000" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-extrabold text-amber-800">
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-slate-600 mb-0.5">มูลค่าซาก (บาท)</label>
                  <input id="fa-salvage" type="number" min="0" step="1" value="${initSalv}" oninput="EggAccounting.updateAssetPreview()" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-slate-600 mb-0.5">อายุใช้งาน (ปี)</label>
                  <input id="fa-years" type="number" min="1" max="50" step="1" value="${initYrs}" oninput="EggAccounting.updateAssetPreview()" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                </div>
                <div>
                  <label class="block text-[10px] font-bold text-slate-600 mb-0.5">วันที่ซื้อ / เริ่มใช้งาน</label>
                  <input id="fa-date" type="date" value="${C.esc((editA && editA.purchaseDate) || C.formatLocalYMD())}" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                </div>
                ${!editA ? `
                  <div class="col-span-2">
                    <label class="block text-[10px] font-bold text-slate-600 mb-0.5">หักเงินซื้อออกจากกระเป๋าเงินตอนนี้ด้วยไหม?</label>
                    <select id="fa-wallet" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                      <option value="none">ไม่หักกระเป๋าเงิน (เป็นของเดิมที่มีอยู่แล้ว / แค่ลงทะเบียนคิดค่าเสื่อม)</option>
                      <option value="bankTransfer">🏦 หักจากบัญชีธนาคาร (บันทึก CapEx ไม่ออกเป็นรายจ่ายซ้ำ)</option>
                      <option value="shopCash">💵 หักจากลิ้นชักเงินสดหน้าร้าน</option>
                    </select>
                  </div>
                ` : '<input type="hidden" id="fa-wallet" value="none">'}
                <div class="col-span-2">
                  <label class="block text-[10px] font-bold text-slate-600 mb-0.5">เลขทะเบียน / รุ่น / หมายเหตุ</label>
                  <input id="fa-note" type="text" value="${C.esc((editA && editA.note) || '')}" placeholder="เช่น ทะเบียนรถ, หมายเลขเครื่อง, ร้านที่ซื้อ" class="w-full px-3 py-2 border rounded-xl bg-slate-50">
                </div>
              </div>

              <div id="fa-live-preview" class="bg-amber-50 border border-amber-200 rounded-2xl p-2.5 text-[11px] text-amber-950">
                ${initCost > 0
                  ? `📉 ค่าเสื่อมเส้นตรง: <strong>${C.fmtMoney(C.round2(initBase / initYrs))} บ./ปี</strong> • <strong>${C.fmtMoney(C.round2(initBase / initYrs / 12))} บ./เดือน</strong> • <strong>${C.fmtMoney(C.round2(initBase / Math.round(initYrs * 365)))} บ./วัน</strong>`
                  : 'กรอกราคาซื้อและอายุใช้งานเพื่อดูยอดค่าเสื่อมราคาอัตโนมัติ'}
              </div>

              <button type="button" onclick="EggAccounting.saveFixedAsset()" class="w-full bg-slate-900 hover:bg-slate-800 text-amber-300 py-2.5 rounded-xl font-extrabold shadow">
                ${editA ? '💾 บันทึกการแก้ไขสินทรัพย์' : '💾 บันทึกเข้าทะเบียนสินทรัพย์'}
              </button>
            </div>

            <!-- Fixed Assets Register List -->
            <div class="lg:col-span-7 space-y-4">
              <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 text-xs">
                <div class="flex flex-wrap justify-between items-center gap-2">
                  <h3 class="font-extrabold text-sm text-slate-900">📋 รายการสินทรัพย์ถาวรทั้งหมด (${assetSum.assets.length} รายการ)</h3>
                  <button type="button" onclick="EggAccounting.exportCSV('fixed_assets')" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px]">⬇️ ส่งออก CSV ค่าเสื่อม</button>
                </div>

                <div class="space-y-2.5 max-h-[540px] overflow-y-auto">
                  ${assetSum.assets.map(a => {
                    const fm = calcAssetMetrics(a);
                    const catMeta = ASSET_CATEGORIES[a.category] || ASSET_CATEGORIES.other;
                    const isDisposed = a.status === 'disposed';
                    const badge = isDisposed
                      ? `<span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold text-[10px]">🏷️ จำหน่ายแล้ว (${C.esc(a.disposedDate || '-')})</span>`
                      : (fm.isFullyDepreciated
                        ? `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">✅ ตัดเสื่อมครบแล้ว</span>`
                        : `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]">🟢 ใช้งานอยู่ (${fm.depPct}%)</span>`);
                    return `
                      <div class="border rounded-2xl p-3 space-y-2 ${isDisposed ? 'bg-slate-50/70 opacity-75' : 'bg-slate-50 border-slate-200'}">
                        <div class="flex flex-wrap justify-between items-start gap-2">
                          <div class="min-w-0">
                            <div class="font-extrabold text-slate-900 text-[13px] flex flex-wrap items-center gap-1.5">
                              <span>${C.esc(a.name)}</span>
                              ${badge}
                            </div>
                            <div class="text-[11px] text-slate-500 mt-0.5">
                              ${catMeta.label} • ${ccLabels[a.costCenter] || a.costCenter} • ซื้อ ${C.esc(a.purchaseDate || '-')} • อายุ ${fm.years} ปี
                              ${a.note ? ' • ' + C.esc(a.note) : ''}
                            </div>
                          </div>
                          <div class="flex items-center gap-1 shrink-0">
                            <button type="button" onclick="EggAccounting.editFixedAsset('${C.esc(a.id)}')" class="px-2.5 py-1 rounded-lg bg-white border font-bold text-slate-700 hover:bg-slate-100">✏️</button>
                            ${!isDisposed ? `<button type="button" onclick="EggAccounting.disposeFixedAsset('${C.esc(a.id)}')" title="ขายซาก/ปลดระวาง" class="px-2.5 py-1 rounded-lg bg-amber-100 border border-amber-300 font-bold text-amber-950">🏷️ ขายซาก</button>` : ''}
                            <button type="button" onclick="EggAccounting.deleteFixedAsset('${C.esc(a.id)}')" title="ลบลงถังขยะ" class="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 font-bold text-rose-700">🗑️</button>
                          </div>
                        </div>

                        <div class="h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div class="h-full ${isDisposed ? 'bg-slate-400' : (fm.isFullyDepreciated ? 'bg-emerald-500' : 'bg-gradient-to-r from-amber-500 to-rose-500')}" style="width:${fm.depPct}%"></div>
                        </div>

                        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                          <div class="bg-white rounded-xl p-2 border"><div class="text-slate-400">ราคาซื้อ / ซาก</div><div class="font-extrabold text-slate-800">${C.fmtMoney(fm.cost)} / ${C.fmtMoney(fm.salvage)} ฿</div></div>
                          <div class="bg-white rounded-xl p-2 border"><div class="text-slate-400">ค่าเสื่อม/เดือน</div><div class="font-extrabold text-amber-700">${C.fmtMoney(fm.activeMonthlyDep)} ฿</div></div>
                          <div class="bg-white rounded-xl p-2 border"><div class="text-slate-400">เสื่อมสะสม</div><div class="font-extrabold text-rose-700">${C.fmtMoney(fm.accumulatedDep)} ฿</div></div>
                          <div class="bg-white rounded-xl p-2 border"><div class="text-slate-400">คงเหลือ (NBV)</div><div class="font-extrabold text-emerald-700">${C.fmtMoney(fm.nbv)} ฿</div></div>
                        </div>
                        ${isDisposed ? `<div class="text-[11px] font-bold text-slate-600 bg-white border rounded-xl px-2.5 py-1.5">💰 ขายซากได้ ${C.fmtMoney(a.disposalAmount)} ฿ (NBV ณ วันขาย ${C.fmtMoney(a.disposalNBV)} ฿ • ${C.num(a.disposalGainLoss) >= 0 ? 'กำไร +' : 'ขาดทุน '}${C.fmtMoney(a.disposalGainLoss)} ฿)</div>` : ''}
                      </div>
                    `;
                  }).join('') || `
                    <div class="text-center py-10 text-slate-400 space-y-1">
                      <div class="text-3xl">🏭</div>
                      <div class="font-bold text-slate-600">ยังไม่มีสินทรัพย์ถาวรในทะเบียน</div>
                      <div class="text-[11px]">กดปุ่มตัวอย่างด้านซ้าย หรือกรอกโรงเรือน / กรงตับ / เครื่องคัดไข่ / รถสายส่ง เพื่อเริ่มคำนวณค่าเสื่อมอัตโนมัติได้เลยครับ</div>
                    </div>
                  `}
                </div>
              </div>

              <!-- Biological Flock Assets Amortization (Linked from Farm Module) -->
              <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5 text-xs">
                <h3 class="font-extrabold text-sm text-slate-900">🐔 ค่าตัดจำหน่ายรุ่นแม่ไก่ (Biological Assets — เชื่อมจากระบบฟาร์มอัตโนมัติ)</h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  ${flockList.map(fa => {
                    const nbv = Math.max(0, C.round2(C.num(fa.purchaseCost) - C.num(fa.accumulatedAmortization) - C.num(fa.mortalityWriteOff)));
                    const pct = C.num(fa.purchaseCost) > 0 ? Math.min(100, Math.round(((C.num(fa.accumulatedAmortization) + C.num(fa.mortalityWriteOff)) / C.num(fa.purchaseCost)) * 100)) : 0;
                    return `
                      <div class="bg-amber-50/50 border border-amber-200 rounded-2xl p-3 space-y-1.5">
                        <div class="flex justify-between font-extrabold text-slate-900">
                          <span>${C.esc(fa.houseName || fa.houseId)}</span>
                          <span class="text-amber-800">${C.fmtMoney(fa.dailyAmortization)} ฿/วัน</span>
                        </div>
                        <div class="h-1.5 bg-amber-100 rounded-full overflow-hidden"><div class="h-full bg-amber-600" style="width:${pct}%"></div></div>
                        <div class="text-[11px] text-slate-600">ทุนซื้อ ${C.fmtMoney(fa.purchaseCost)} ฿ • ตัดเสื่อมแล้ว ${C.fmtMoney(fa.accumulatedAmortization)} ฿ • ไก่ตาย ${C.fmtMoney(fa.mortalityWriteOff)} ฿</div>
                        <div class="text-[11px] font-extrabold text-emerald-700">มูลค่าแม่ไก่คงเหลือ (NBV): ${C.fmtMoney(nbv)} ฿</div>
                      </div>
                    `;
                  }).join('') || '<div class="col-span-2 text-center text-slate-400 py-4">ยังไม่มีรุ่นแม่ไก่ในระบบ (เพิ่มรุ่นไก่ได้ที่เมนู 🐔 ระบบฟาร์ม)</div>'}
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      }
    } else if (activeSubTab === 'arap') {
      const debtors = Object.values(ar.byCustomer).sort((a, b) => b.totalOwed - a.totalOwed);
      const bNotes = getBillingNotesList();
      const baseDir = global.location.origin + global.location.pathname.replace(/\/[^\/]*$/, '');

      bodyHtml = `
        <div class="space-y-4">
          <!-- AR Aging Strip -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-slate-900">📑 ตารางอายุลูกหนี้บิลเชื่อ (AR Aging) — ค้างรับรวม ${C.fmtMoney(ar.buckets.total)} บาท</h3>
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs">
              <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-2.5"><div class="text-emerald-700 font-bold">0–7 วัน</div><div class="text-lg font-extrabold text-emerald-800">${C.fmtMoney(ar.buckets.b0_7)} ฿</div></div>
              <div class="bg-amber-50 border border-amber-200 rounded-2xl p-2.5"><div class="text-amber-800 font-bold">8–15 วัน</div><div class="text-lg font-extrabold text-amber-700">${C.fmtMoney(ar.buckets.b8_15)} ฿</div></div>
              <div class="bg-orange-50 border border-orange-200 rounded-2xl p-2.5"><div class="text-orange-800 font-bold">16–30 วัน</div><div class="text-lg font-extrabold text-orange-700">${C.fmtMoney(ar.buckets.b16_30)} ฿</div></div>
              <div class="bg-rose-50 border border-rose-200 rounded-2xl p-2.5"><div class="text-rose-800 font-bold">เกิน 30 วัน 🚨</div><div class="text-lg font-extrabold text-rose-700">${C.fmtMoney(ar.buckets.b30p)} ฿</div></div>
            </div>

            <div class="space-y-2 pt-2">
              ${debtors.length === 0
                ? `<div class="text-center text-xs text-slate-400 py-4">🎉 ไม่มีลูกหนี้บิลเชื่อค้างชำระ</div>`
                : debtors.map(d => `
                  <div class="flex flex-wrap justify-between items-center gap-2 bg-slate-50 border rounded-2xl p-3 text-xs">
                    <div>
                      <div class="font-extrabold text-slate-900">🏪 ${C.esc(d.name)} <span class="font-mono text-slate-500">(${C.esc(d.phone)})</span></div>
                      <div class="text-[11px] text-slate-500">ค้าง ${d.unpaidOrders.length} บิล • บิลเก่าสุด ${d.maxAge} วัน</div>
                    </div>
                    <div class="flex items-center gap-2">
                      <strong class="text-base text-rose-700">${C.fmtMoney(d.totalOwed)} ฿</strong>
                      <button type="button" onclick="EggAccounting.createBillingNoteForCustomer('${C.esc(d.phone)}')" class="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-950 font-bold">📑 ออกใบวางบิล</button>
                      <button type="button" onclick="EggAccounting.collectARPayment('${C.esc(d.phone)}')" class="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold">💵 รับชำระหนี้</button>
                    </div>
                  </div>
                `).join('')}
            </div>

            ${bNotes.length > 0 ? `
              <div class="pt-3 border-t space-y-1.5 text-xs">
                <div class="font-bold text-slate-600">ใบวางบิลที่ออกล่าสุด</div>
                ${bNotes.slice(0, 6).map(bn => {
                  const bnUrl = `${baseDir}/egg-receipt.html?shop=${encodeURIComponent(C.SHOP_ID)}&bn=${encodeURIComponent(bn.key)}`;
                  return `
                    <div class="flex justify-between items-center bg-amber-50/50 border border-amber-200 rounded-xl px-3 py-2">
                      <span><strong>#${C.esc(bn.bnNo)}</strong> • ${C.esc(bn.customerName)} (${C.fmtMoney(bn.totalAmount)} ฿ • ครบกำหนด ${C.esc(bn.dueDate)})</span>
                      <button type="button" onclick="navigator.clipboard.writeText('${C.esc(bnUrl)}').then(()=>EggCore.toast('คัดลอกลิงก์ใบวางบิลแล้ว','success'))" class="px-2.5 py-1 rounded-lg bg-white border font-bold text-amber-900">🔗 คัดลอกลิงก์</button>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : ''}
          </div>

          <!-- AP Payables -->
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div class="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
              <h3 class="font-extrabold text-sm text-slate-900">➕ ตั้งเจ้าหนี้การค้าใหม่ (AP — ค่าอาหาร/ไก่/ซัพพลายเออร์)</h3>
              <div class="grid grid-cols-2 gap-2 text-xs">
                <input id="ap-supplier" type="text" placeholder="ชื่อเจ้าหนี้ / ร้านอาหารสัตว์ *" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                <select id="ap-cat" class="px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="อาหารไก่ไข่">🌾 อาหารไก่ไข่</option>
                  <option value="ซื้อไก่สาว">🐔 ซื้อไก่สาว</option>
                  <option value="ยา-วัคซีน">💉 ยา / วัคซีน</option>
                  <option value="บรรจุภัณฑ์">📦 แผงกระดาษ/กล่อง</option>
                  <option value="อื่นๆ">📝 อื่นๆ</option>
                </select>
                <input id="ap-inv" type="text" placeholder="เลขบิลซัพพลายเออร์" class="px-3 py-2 border rounded-xl bg-slate-50 font-mono">
                <input id="ap-amt" type="number" step="0.5" min="1" placeholder="ยอดเงินทั้งหมด (บ.) *" class="px-3 py-2 border rounded-xl bg-slate-50 font-extrabold text-rose-700">
                <input id="ap-due" type="date" value="${C.formatLocalYMD(Date.now() + 15 * 86400000)}" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                <input id="ap-note" type="text" placeholder="หมายเหตุ" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50">
              </div>
              <button type="button" onclick="EggAccounting.addManualPayable()" class="w-full bg-slate-900 text-amber-300 py-2.5 rounded-xl font-extrabold text-xs">บันทึกเจ้าหนี้ AP</button>
            </div>

            <div class="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
              <h3 class="font-extrabold text-sm text-slate-900">📋 รายการเจ้าหนี้ค้างจ่าย (AP) — รวม ${C.fmtMoney(unpaidAPTotal)} บาท</h3>
              <div class="space-y-2 max-h-80 overflow-y-auto text-xs">
                ${payables.map(ap => {
                  const rem = C.round2(Math.max(0, C.num(ap.totalAmount) - C.num(ap.paidAmount)));
                  const daysLeft = ap.dueDate ? C.daysBetween(C.formatLocalYMD(), ap.dueDate) : 99;
                  const urgent = ap.status !== 'paid' && daysLeft <= 3;
                  return `
                    <div class="flex flex-wrap justify-between items-center gap-2 border rounded-2xl p-3 ${urgent ? 'border-rose-400 bg-rose-50/40' : 'bg-slate-50'}">
                      <div>
                        <div class="font-extrabold text-slate-900">${C.esc(ap.supplierName)} <span class="font-mono text-slate-500">#${C.esc(ap.invoiceNo)}</span></div>
                        <div class="text-[11px] text-slate-500">${C.esc(ap.category)} • ครบกำหนด: <strong class="${urgent ? 'text-rose-600' : ''}">${C.esc(ap.dueDate || '-')}</strong></div>
                      </div>
                      <div class="flex items-center gap-2">
                        ${ap.status === 'paid'
                          ? `<span class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold">✅ จ่ายครบแล้ว</span>`
                          : `<strong class="text-rose-700">${C.fmtMoney(rem)} ฿</strong><button type="button" onclick="EggAccounting.payAPInvoice('${C.esc(ap.key)}')" class="px-3 py-1.5 rounded-xl bg-rose-600 text-white font-bold">💸 จ่ายหนี้</button>`}
                      </div>
                    </div>
                  `;
                }).join('') || '<div class="text-center text-slate-400 py-8">ไม่มีรายการเจ้าหนี้</div>'}
              </div>
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'trays') {
      const custs = getCustomersList();
      const logs = Object.values(acc.trayDepositLogs || {}).sort((a, b) => C.num(b.ts) - C.num(a.ts));
      bodyHtml = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-5 bg-white rounded-3xl border border-teal-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-teal-900">♻️ จัดการเงินมัดจำแผงพลาสติก (แยกจากยอดขาย 100%)</h3>
            <div class="bg-teal-50 border border-teal-200 rounded-2xl p-3 text-xs font-bold text-teal-950">
              ยอดหนี้สินเงินมัดจำแผงถือครองปัจจุบัน: <span class="text-lg font-extrabold text-teal-700">${C.fmtMoney(wallets.trayDepositLiability)} บาท</span>
            </div>
            <div class="space-y-2.5 text-xs">
              <select id="td-customer" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="">-- เลือกลูกค้าส่ง --</option>
                ${custs.map(c => `<option value="${C.esc(c.phone)}">${C.esc(c.name)} (ยืมแผงอยู่ ${C.fmtInt(c.borrowedTrays)} แผง)</option>`).join('')}
              </select>
              <select id="td-action" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="collect">➕ รับเงินมัดจำแผงเพิ่ม (เพิ่มหนี้สินมัดจำ)</option>
                <option value="refund">➖ คืนเงินมัดจำแผงให้ลูกค้า (ลดหนี้สิน + รับแผงคืน)</option>
                <option value="forfeit">⚠️ ยึดเงินมัดจำชดเชยแผงหาย (โอนเป็นรายได้ VATable)</option>
              </select>
              <div class="grid grid-cols-3 gap-2">
                <input id="td-trays" type="number" min="1" value="10" placeholder="จำนวนแผง" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                <input id="td-rate" type="number" min="1" value="${C.num(C.state.config.trayDepositFee, 15)}" placeholder="บ./แผง" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                <select id="td-wallet" class="px-2 py-2 border rounded-xl bg-white font-bold"><option value="shopCash">เงินสด</option><option value="bankTransfer">ธนาคาร</option></select>
              </div>
              <input id="td-note" type="text" placeholder="หมายเหตุ" class="w-full px-3 py-2 border rounded-xl bg-slate-50">
              <button type="button" onclick="EggAccounting.submitTrayDepositAction()" class="w-full bg-teal-600 hover:bg-teal-700 text-white py-2.5 rounded-xl font-extrabold">✅ บันทึกมัดจำแผง</button>
            </div>
          </div>

          <div class="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
            <h3 class="font-extrabold text-sm text-slate-900">📋 ประวัติรับ–คืน–ยึดเงินมัดจำแผง (${logs.length})</h3>
            <div class="space-y-2 max-h-96 overflow-y-auto text-xs">
              ${logs.slice(0, 25).map(l => {
                const actLbl = { collect: '🟢 รับมัดจำ', refund: '🔵 คืนมัดจำ', forfeit: '🟠 ยึดมัดจำแผงหาย' }[l.action] || l.action;
                return `
                  <div class="bg-slate-50 border rounded-2xl p-3 flex justify-between items-center">
                    <div>
                      <div class="font-extrabold text-slate-900">${actLbl} • ${C.esc(l.customerName)} (${C.fmtInt(l.trays)} แผง)</div>
                      <div class="text-[10px] text-slate-400">${C.formatThaiDateTime(l.ts)} ${l.note ? '• ' + C.esc(l.note) : ''}</div>
                    </div>
                    <strong class="text-teal-800">${C.fmtMoney(l.amount)} ฿</strong>
                  </div>
                `;
              }).join('') || '<div class="text-center text-slate-400 py-8">ยังไม่มีรายการมัดจำแผง</div>'}
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'tax') {
      const yearStr = String(new Date().getFullYear());
      const yearTx = getFlatLedger('ALL').filter(tx => String(tx.date || '').startsWith(yearStr));
      let yearExempt = 0, yearVatable = 0, yearExp = 0;
      yearTx.forEach(tx => {
        if (tx.type === 'income' || tx.type === 'deposit_forfeit') {
          if (tx.vatCategory === 'vatable') yearVatable = C.round2(yearVatable + C.num(tx.amount));
          else yearExempt = C.round2(yearExempt + C.num(tx.amount));
        } else if (tx.type === 'expense') {
          yearExp = C.round2(yearExp + C.num(tx.amount));
        }
      });
      const yearTotalRev = C.round2(yearExempt + yearVatable);
      const vatCap = 1800000;
      const vatPct = Math.min(100, Math.round((yearVatable / vatCap) * 100));
      const vatColor = vatPct >= 100 ? 'bg-rose-600' : (vatPct >= 75 ? 'bg-amber-500' : 'bg-emerald-500');

      const tCfg = Object.assign({ entityType: 'individual', vatEnabled: false, vatMode: 'included', taxId: '', taxName: '', taxAddr: '', personalDeductions: 60000 }, acc.taxConfig || {});
      const deduct = C.num(tCfg.personalDeductions, 60000);
      const netFlat60 = Math.max(0, Math.round(yearTotalRev * 0.40) - deduct);
      const netActual = Math.max(0, Math.round(yearTotalRev - yearExp) - deduct);
      const pitFlat60 = calcThaiPIT(netFlat60);
      const pitActual = calcThaiPIT(netActual);
      const citSme = calcThaiSmeCIT(Math.max(0, yearTotalRev - yearExp));

      const whtLogs = Object.values(acc.whtLogs || {}).sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));

      bodyHtml = `
        <div class="space-y-4">
          <!-- Split VAT 1.8M Meter -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <h3 class="font-extrabold text-sm text-slate-900">🚨 เกจเพดาน VAT 1.8 ล้านบาท/ปี (ปี ${Number(yearStr) + 543}) — แยกตะกร้าสินค้ายกเว้น VAT</h3>
              <span class="font-extrabold text-sm ${vatPct >= 100 ? 'text-rose-600' : 'text-emerald-700'}">${vatPct}% ของกลุ่มเสีย VAT</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3">
                <div class="font-extrabold text-emerald-900">🥚 ตะกร้ายกเว้น VAT (ไข่สด / ขี้ไก่ / ไก่ปลด)</div>
                <div class="text-xl font-extrabold text-emerald-700 mt-1">${C.fmtMoney(yearExempt)} ฿</div>
                <div class="text-[11px] text-emerald-800">ได้รับยกเว้น VAT ตามมาตรา 81(1)(ก) แม้ยอดขายเกิน 1.8 ล้านบาท/ปี</div>
              </div>
              <div class="bg-blue-50 border border-blue-200 rounded-2xl p-3 space-y-1.5">
                <div class="font-extrabold text-blue-900">🧂 ตะกร้าต้องเสีย VAT (สินค้าแปรรูป / ค่าส่ง / ยึดแผง)</div>
                <div class="text-xl font-extrabold text-blue-700">${C.fmtMoney(yearVatable)} ฿ / 1,800,000 ฿</div>
                <div class="h-2.5 bg-blue-100 rounded-full overflow-hidden"><div class="h-full ${vatColor}" style="width:${vatPct}%"></div></div>
              </div>
            </div>
          </div>

          <!-- PIT vs CIT Comparison -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-slate-900">🧮 ประมาณการภาษีเงินได้ปี ${Number(yearStr) + 543} (รายได้รวมทั้งปี ${C.fmtMoney(yearTotalRev)} บ. | รายจ่ายจริง ${C.fmtMoney(yearExp)} บ.)</h3>
            ${assetSum.activeMonthlyTotal > 0 ? `
              <div class="bg-amber-50 border border-amber-200 rounded-2xl px-3.5 py-2.5 text-xs text-amber-950 flex flex-wrap justify-between items-center gap-2">
                <span>🏭 <strong>สิทธิหักค่าเสื่อมราคาสินทรัพย์ถาวร:</strong> ฟาร์มมีค่าเสื่อมราคาประมาณ <strong>${C.fmtMoney(C.round2(assetSum.activeMonthlyTotal * 12))} บ./ปี</strong> (${C.fmtMoney(assetSum.activeMonthlyTotal)} บ./เดือน) — กดบันทึกค่าเสื่อมรายเดือนเพื่อนำไปหักค่าใช้จ่ายตามจริงลดภาษีได้ทันที</span>
                <button type="button" onclick="EggAccounting.setSubTab('assets')" class="px-3 py-1 rounded-xl bg-amber-500 text-slate-950 font-extrabold text-[11px]">ไปหน้าค่าเสื่อม →</button>
              </div>
            ` : ''}
            <div class="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div class="border border-teal-200 bg-teal-50/50 rounded-2xl p-3.5">
                <div class="font-extrabold text-teal-900">บุคคลธรรมดา: หักเหมา 60%</div>
                <div class="text-[11px] text-slate-500 mt-0.5">เงินได้สุทธิ: ${C.fmtMoney(netFlat60)} บ.</div>
                <div class="text-2xl font-extrabold text-teal-700 mt-2">${C.fmtMoney(pitFlat60)} ฿</div>
              </div>
              <div class="border border-blue-200 bg-blue-50/50 rounded-2xl p-3.5">
                <div class="font-extrabold text-blue-900">บุคคลธรรมดา: หักตามจริง ⭐</div>
                <div class="text-[11px] text-slate-500 mt-0.5">เงินได้สุทธิ: ${C.fmtMoney(netActual)} บ.</div>
                <div class="text-2xl font-extrabold text-blue-700 mt-2">${C.fmtMoney(pitActual)} ฿</div>
                <div class="text-[10px] text-blue-800 mt-1">* ฟาร์มไข่มีต้นทุนอาหารสูง หักตามจริงมักคุ้มกว่ามาก (ต้องเก็บใบสำคัญจ่าย PV ให้ครบ)</div>
              </div>
              <div class="border border-purple-200 bg-purple-50/50 rounded-2xl p-3.5">
                <div class="font-extrabold text-purple-900">นิติบุคคล SME (หจก./บจก.)</div>
                <div class="text-[11px] text-slate-500 mt-0.5">กำไรสุทธิ: ${C.fmtMoney(Math.max(0, yearTotalRev - yearExp))} บ.</div>
                <div class="text-2xl font-extrabold text-purple-700 mt-2">${C.fmtMoney(citSme)} ฿</div>
                <div class="text-[10px] text-purple-800 mt-1">ยกเว้น 300,000 แรก • 15% ถึง 3M • 20%</div>
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <!-- Tax Settings -->
            <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 text-xs">
              <h3 class="font-extrabold text-sm text-slate-900">⚙️ ตั้งค่าข้อมูลผู้เสียภาษี</h3>
              <div class="grid grid-cols-2 gap-2">
                <select id="tx-entity" class="px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="individual" ${tCfg.entityType !== 'juristic' ? 'selected' : ''}>บุคคลธรรมดา (ภ.ง.ด.90/94)</option>
                  <option value="juristic" ${tCfg.entityType === 'juristic' ? 'selected' : ''}>นิติบุคคล SME (ภ.ง.ด.50/51)</option>
                </select>
                <input id="tx-deduct" type="number" value="${deduct}" placeholder="ค่าลดหย่อนรวม (บ.)" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                <input id="tx-tax-id" type="text" value="${C.esc(tCfg.taxId)}" placeholder="เลขประจำตัวผู้เสียภาษี 13 หลัก" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50 font-mono">
                <input id="tx-tax-name" type="text" value="${C.esc(tCfg.taxName)}" placeholder="ชื่อผู้ประกอบการ/ฟาร์มตามทะเบียนภาษี" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50">
                <input id="tx-tax-addr" type="text" value="${C.esc(tCfg.taxAddr)}" placeholder="ที่อยู่ตามทะเบียนภาษี" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50">
              </div>
              <label class="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input id="tx-vat-en" type="checkbox" ${tCfg.vatEnabled ? 'checked' : ''} class="w-4 h-4 accent-amber-600"> จดทะเบียน VAT 7% แล้ว (แสดงรายละเอียด VAT ในรายงาน ภ.พ.30)
              </label>
              <select id="tx-vat-mode" class="w-full px-3 py-2 border rounded-xl bg-white">
                <option value="included" ${tCfg.vatMode !== 'excluded' ? 'selected' : ''}>ราคารวม VAT 7% แล้ว (Included)</option>
                <option value="excluded" ${tCfg.vatMode === 'excluded' ? 'selected' : ''}>ราคายังไม่รวม VAT 7% (Excluded)</option>
              </select>
              <button type="button" onclick="EggAccounting.saveTaxConfig()" class="w-full bg-slate-900 text-amber-300 py-2.5 rounded-xl font-extrabold">💾 บันทึกการตั้งค่าภาษี</button>
            </div>

            <!-- WHT Registry -->
            <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 text-xs">
              <h3 class="font-extrabold text-sm text-slate-900">📜 ทะเบียนภาษีหัก ณ ที่จ่าย (WHT — 50 ทวิ)</h3>
              <div class="grid grid-cols-2 gap-2">
                <select id="wht-dir" class="col-span-2 px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="received">📥 เราถูกหัก ณ ที่จ่าย (เก็บเครดิตขอคืนปลายปี)</option>
                  <option value="withheld">📤 เราหักผู้อื่นนำส่ง (ภ.ง.ด.3 / 53 เช่น ค่าเช่า/ขนส่ง)</option>
                </select>
                <input id="wht-party" type="text" placeholder="ชื่อคู่ค้า/โรงเรียน/บริษัท *" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50">
                <input id="wht-base" type="number" step="0.5" placeholder="ยอดก่อนหัก (บ.) *" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                <select id="wht-rate" class="px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="1">1% (ค่าขนส่ง)</option>
                  <option value="3" selected>3% (ค่าบริการ/จ้างทำ)</option>
                  <option value="5">5% (ค่าเช่า)</option>
                </select>
                <input id="wht-cert" type="text" placeholder="เลขที่หนังสือรับรอง 50 ทวิ" class="px-3 py-2 border rounded-xl bg-slate-50 font-mono">
                <input id="wht-date" type="date" value="${C.formatLocalYMD()}" class="px-3 py-2 border rounded-xl bg-slate-50">
              </div>
              <button type="button" onclick="EggAccounting.addWhtRecord()" class="w-full bg-indigo-600 text-white py-2 rounded-xl font-bold">+ บันทึก 50 ทวิ</button>
              <div class="space-y-1.5 max-h-40 overflow-y-auto">
                ${whtLogs.slice(0, 10).map(w => `
                  <div class="flex justify-between items-center bg-slate-50 border rounded-xl px-3 py-1.5">
                    <span>${w.direction === 'received' ? '📥' : '📤'} ${C.esc(w.party)} (${w.rate}%) • ${C.esc(w.date)}</span>
                    <strong class="text-indigo-700">${C.fmtMoney(w.taxAmt)} ฿</strong>
                  </div>
                `).join('') || '<div class="text-center text-slate-400 py-2">ยังไม่มีรายการหัก ณ ที่จ่าย</div>'}
              </div>
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'export') {
      const exportsList = [
        ['cashbook',  '1. สมุดรายรับ–รายจ่าย (Cashbook)', 'แยกรายรับ–รายจ่ายทุกแผนกต้นทุนของเดือนที่เลือก ใช้ยื่น ภ.ง.ด.90/94', 'bg-emerald-600'],
        ['flock_pl',  '2. ต้นทุนฟาร์ม & กำไรรายรุ่นไก่ (Flock P&L)', 'สรุปไข่สะสม, อาหารที่ใช้, ค่าตัดจำหน่ายแม่ไก่ และต้นทุนเฉลี่ยต่อแผงของแต่ละเล้า', 'bg-amber-600'],
        ['arap',      '3. รายงานลูกหนี้–เจ้าหนี้คงค้าง (AR/AP Aging)', 'รวมบิลเชื่อลูกค้าค้างรับและเจ้าหนี้โรงงานอาหารสัตว์ค้างจ่ายทั้งหมด', 'bg-indigo-600'],
        ['vat_split', '4. รายงานยอดขายแยก VAT Exempt vs ภ.พ.30', 'แยกกลุ่มไข่สดยกเว้น VAT และกลุ่มแปรรูปเสีย VAT 7% ชัดเจนส่งสำนักงานบัญชีได้ทันที', 'bg-sky-600'],
        ['valuation', '5. มูลค่าสต็อก & สินทรัพย์ปลายงวด', 'ประเมินมูลค่าสต็อกไข่คงเหลือ + สต็อกอาหารสัตว์ + แม่ไก่คงเหลือ + สินทรัพย์ถาวร (NBV)', 'bg-slate-900'],
        ['fixed_assets', '6. ทะเบียนสินทรัพย์ & ค่าเสื่อมราคา (Fixed Assets)', 'ตารางราคาทุน มูลค่าซาก อายุใช้งาน ค่าเสื่อมต่อปี/เดือน ค่าเสื่อมสะสม และ NBV ส่งสำนักงานบัญชีได้ทันที', 'bg-rose-600']
      ];
      bodyHtml = `
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          ${exportsList.map(([id, title, desc, btnCls]) => `
            <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-3">
              <div>
                <h4 class="font-extrabold text-sm text-slate-900">${title}</h4>
                <p class="text-xs text-slate-500 mt-1">${desc}</p>
              </div>
              <button type="button" onclick="EggAccounting.exportCSV('${id}')" class="w-full ${btnCls} hover:brightness-110 text-white py-2.5 rounded-xl font-extrabold text-xs shadow">⬇️ ดาวน์โหลด CSV / Excel</button>
            </div>
          `).join('')}
        </div>
      `;
    }

    root.innerHTML = `
      <div class="space-y-4">
        <div class="flex gap-1.5 overflow-x-auto pb-1">
          ${subTabs.map(([id, label]) => `
            <button type="button" onclick="EggAccounting.setSubTab('${id}')" class="px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition ${activeSubTab === id ? 'bg-slate-900 text-amber-300 shadow' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'}">${label}</button>
          `).join('')}
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  global.EggAccounting = {
    renderAccounting,
    setSubTab,
    setMonthFilter,
    submitManualEntry,
    transferBetweenWallets,
    collectARPayment,
    createBillingNoteForCustomer,
    addManualPayable,
    payAPInvoice,
    submitTrayDepositAction,
    saveTaxConfig,
    addWhtRecord,
    onAssetCategoryChange,
    applyAssetPreset,
    updateAssetPreview,
    saveFixedAsset,
    editFixedAsset,
    cancelEditAsset,
    disposeFixedAsset,
    deleteFixedAsset,
    postMonthlyDepreciation,
    calcAssetMetrics,
    computeFixedAssetsSummary,
    printPaymentVoucher,
    exportCSV,
    computePeriodMetrics,
    computeARAging
  };
})(window);