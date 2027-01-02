/* ============================================================================
 * SAPSONG HUB — Egg Farm End-to-End Depreciation & Asset Lifecycle Engine (v2.0)
 * File: egg-modules/egg-depreciation.js
 * Features:
 *   1. Multi-Method Depreciation (SL / DDB / SYD) + Thai SME Initial Allowance
 *   2. 3-Pillar Egg Farm Coverage (Fixed Assets + Short-Life Rotating + Biological Flocks)
 *   3. Depreciation Cost per Egg / per Tray Analyzer
 *   4. Multi-Year Depreciation Schedule Table + SVG NBV Curve Modal + Printable Asset Card
 *   5. Maintenance & Capitalized Overhaul Log (Repair vs Capitalized Improvement)
 *   6. 12-Month Posting Calendar (1-click catch-up, non-cash, double-post safe)
 *   7. Replacement CapEx Sinking Fund & End-of-Life Alerts + Official Annual Report Print
 * Depends on: egg-modules/egg-core.js
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.EggDepreciation) return;

  const C = global.EggCore;
  if (!C) {
    console.error('[EggDepreciation] EggCore must be loaded before egg-depreciation.js');
    return;
  }

  let isBusy = false;
  let editingAssetId = '';
  let detailAssetId = '';
  let subView = 'register'; // 'register' | 'calendar' | 'forecast' | 'flocks'
  let filterCat = 'ALL';
  let filterStatus = 'ALL'; // 'ALL' | 'active' | 'warn' | 'full' | 'disposed'

  const ASSET_CATEGORIES = {
    building:  { label: '🏠 โรงเรือน / ระบบ EVAP',               defaultYears: 20, defaultCC: 'farm',     taxRate: '5%/ปี',    smeInitRate: 0.25 },
    cage:      { label: '⚙️ กรงตับ / ระบบอาหาร-น้ำ / พัดลม',      defaultYears: 5,  defaultCC: 'farm',     taxRate: '20%/ปี',   smeInitRate: 0.40 },
    grader:    { label: '🥚 เครื่องคัดไข่ / เครื่องชั่ง / แพ็ก',   defaultYears: 5,  defaultCC: 'farm',     taxRate: '20%/ปี',   smeInitRate: 0.40 },
    vehicle:   { label: '🚚 รถกระบะ / รถตู้ทึบสายส่งไข่',        defaultYears: 5,  defaultCC: 'delivery', taxRate: '20%/ปี',   smeInitRate: 0.00 },
    energy:    { label: '☀️ โซลาร์เซลล์ / ห้องเย็น / ปั่นไฟ',     defaultYears: 10, defaultCC: 'farm',     taxRate: '10%/ปี',   smeInitRate: 0.40 },
    rotating:  { label: '♻️ แผงพลาสติกหมุนเวียน / ถังอาหาร',     defaultYears: 2,  defaultCC: 'retail',   taxRate: '50%/ปี',   smeInitRate: 0.40 },
    it_pos:    { label: '💻 คอมพิวเตอร์ / POS / กล้องวงจรปิด',    defaultYears: 3,  defaultCC: 'retail',   taxRate: '33.3%/ปี', smeInitRate: 0.40 },
    other:     { label: '📦 อุปกรณ์ถาวรอื่นๆ',                    defaultYears: 5,  defaultCC: 'admin',    taxRate: '20%/ปี',   smeInitRate: 0.00 }
  };

  const METHODS = {
    SL:  { label: 'เส้นตรง (Straight-Line)',         short: 'เส้นตรง (SL)',  desc: 'ตัดค่าเสื่อมเท่ากันทุกปี นิยมและเข้าใจง่ายที่สุด' },
    DDB: { label: 'ยอดลดลงทวีคูณ (Double-Declining)', short: 'ลดลงเร็ว (DDB)', desc: 'ตัดเยอะช่วงปีแรกๆ เหมาะกับรถส่งไข่/เครื่องจักร/คอมพิวเตอร์' },
    SYD: { label: 'ผลรวมจำนวนปี (Sum-of-Years)',     short: 'ผลรวมปี (SYD)', desc: 'ลดลงนุ่มนวลทุกปี เหมาะกับโรงเรือน EVAP และระบบอัตโนมัติ' }
  };

  const ASSET_PRESETS = [
    { name: 'โรงเรือนไก่ไข่ระบบปิด EVAP',    category: 'building', costCenter: 'farm',     method: 'SL',  years: 20, cost: 850000, salvage: 1 },
    { name: 'ชุดกรงตับ + ระบบน้ำนิปเปิ้ล',    category: 'cage',     costCenter: 'farm',     method: 'SL',  years: 5,  cost: 180000, salvage: 1 },
    { name: 'เครื่องคัดขนาดไข่ไก่ไฟฟ้า',      category: 'grader',   costCenter: 'farm',     method: 'DDB', years: 5,  cost: 95000,  salvage: 1 },
    { name: 'รถกระบะตู้ทึบสายส่งไข่',        category: 'vehicle',  costCenter: 'delivery', method: 'DDB', years: 5,  cost: 550000, salvage: 50000 },
    { name: 'ระบบโซลาร์เซลล์ลดค่าไฟฟาร์ม',   category: 'energy',   costCenter: 'farm',     method: 'SYD', years: 10, cost: 220000, salvage: 1 },
    { name: 'ชุดแผงไข่พลาสติกหมุนเวียน (500 แผง)', category: 'rotating', costCenter: 'retail', method: 'SL', years: 2, cost: 17500, salvage: 1 }
  ];

  const CC_LABELS = {
    farm: '🐔 ฝั่งฟาร์มผลิต',
    delivery: '🚚 ฝั่งขนส่ง/สายส่ง',
    retail: '🏪 ฝั่งหน้าร้าน',
    admin: '🏢 บริหารทั่วไป'
  };

  // ================= Data & Date Helpers =================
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
    return { start, end, daysInMonth: lastDay, year: y, month: m };
  }

  function getFlatLedger(filterYM) {
    const raw = getAcc().ledger || {};
    const list = [];
    Object.entries(raw).forEach(([k, v]) => {
      if (!v || typeof v !== 'object') return;
      if (/^\d{4}-\d{2}$/.test(k) && !v.type) {
        if (filterYM && filterYM !== 'ALL' && k !== filterYM) return;
        Object.entries(v).forEach(([tk, tv]) => {
          if (tv && typeof tv === 'object' && tv.type) list.push(Object.assign({ key: tk, ym: k }, tv));
        });
      } else if (v.type) {
        const ym = String(v.date || C.formatLocalYMD(v.ts)).slice(0, 7);
        if (filterYM && filterYM !== 'ALL' && ym !== filterYM) return;
        list.push(Object.assign({ key: k, ym }, v));
      }
    });
    return list;
  }

  function getEffectiveCost(a) {
    const baseCost = Math.max(0, C.round2(C.num(a.purchaseCost, 0)));
    const capImprove = C.round2(C.num(a.capitalizedAdditions, 0));
    return C.round2(baseCost + capImprove);
  }

  // ================= Core Multi-Method Schedule Engine =================
  function buildYearlySchedule(a, useSmeTaxMode) {
    const cost = getEffectiveCost(a);
    const salvage = Math.min(cost, Math.max(0, C.round2(C.num(a.salvageValue, 1))));
    const base = Math.max(0, C.round2(cost - salvage));
    const years = Math.max(1, Math.min(50, Math.round(C.num(a.usefulLifeYears, 5))));
    const method = METHODS[a.method] ? a.method : 'SL';
    const startYear = Number(String(a.purchaseDate || C.formatLocalYMD()).slice(0, 4)) || new Date().getFullYear();
    const catMeta = ASSET_CATEGORIES[a.category] || ASSET_CATEGORIES.other;
    const smeRate = (useSmeTaxMode && a.useSmeAllowance !== false) ? C.num(catMeta.smeInitRate, 0) : 0;

    const schedule = [];
    let accum = 0;
    let bookVal = cost;
    const sydDenom = (years * (years + 1)) / 2;

    for (let yr = 1; yr <= years; yr++) {
      const opening = C.round2(bookVal);
      let dep = 0;

      if (base <= 0 || accum >= base - 0.005) {
        dep = 0;
      } else if (useSmeTaxMode && smeRate > 0) {
        // Thai SME Tax Allowance: initial deduction in Year 1 + straight-line on remainder
        const initDed = yr === 1 ? C.round2(base * smeRate) : 0;
        const remainAfterInit = Math.max(0, C.round2(base - C.round2(base * smeRate)));
        const yearlyRest = C.round2(remainAfterInit / years);
        dep = C.round2(initDed + yearlyRest);
      } else if (method === 'DDB') {
        const rate = Math.min(1, 2 / years);
        dep = yr === years ? C.round2(opening - salvage) : C.round2(opening * rate);
        // Ensure we don't under-depreciate if remaining SL > DDB in late years
        const remYears = years - yr + 1;
        const slSwitch = C.round2((opening - salvage) / remYears);
        if (slSwitch > dep) dep = slSwitch;
      } else if (method === 'SYD') {
        const weight = years - yr + 1;
        dep = C.round2((base * weight) / sydDenom);
      } else {
        dep = C.round2(base / years);
      }

      // Clamp to remaining depreciable base (and close rounding gap on final year)
      const maxAllow = C.round2(Math.max(0, base - accum));
      if (yr === years) dep = maxAllow;
      else dep = Math.min(dep, maxAllow);

      accum = C.round2(accum + dep);
      bookVal = C.round2(Math.max(salvage, cost - accum));

      schedule.push({
        yearIndex: yr,
        calendarYear: startYear + yr - 1,
        thaiYear: startYear + yr - 1 + 543,
        openingNBV: opening,
        depreciation: dep,
        accumulated: accum,
        closingNBV: bookVal
      });
    }
    return schedule;
  }

  function calcCumulativeAtDay(schedule, daysElapsed) {
    if (!schedule || schedule.length === 0 || daysElapsed <= 0) return 0;
    const totalYears = schedule.length;
    const exactYearPos = daysElapsed / 365;
    if (exactYearPos >= totalYears) {
      return schedule[totalYears - 1].accumulated;
    }
    const fullYears = Math.floor(exactYearPos);
    const frac = exactYearPos - fullYears;
    const prevAccum = fullYears > 0 ? schedule[fullYears - 1].accumulated : 0;
    const curYearDep = schedule[fullYears] ? schedule[fullYears].depreciation : 0;
    return C.round2(prevAccum + (curYearDep * frac));
  }

  function calcAssetMetrics(a, asOfYMD) {
    const cost = getEffectiveCost(a);
    const salvage = Math.min(cost, Math.max(0, C.round2(C.num(a.salvageValue, 1))));
    const base = Math.max(0, C.round2(cost - salvage));
    const years = Math.max(1, Math.min(50, Math.round(C.num(a.usefulLifeYears, 5))));
    const totalDays = Math.max(1, Math.round(years * 365));
    const method = METHODS[a.method] ? a.method : 'SL';

    const schedule = buildYearlySchedule(a, false);
    const smeSchedule = buildYearlySchedule(a, true);

    const today = asOfYMD || C.formatLocalYMD();
    const pDate = a.purchaseDate || today;
    const stopDate = (a.status === 'disposed' && a.disposedDate && a.disposedDate < today) ? a.disposedDate : today;
    const daysElapsed = Math.max(0, C.daysBetween(pDate, stopDate));
    const currentYearIdx = Math.min(years - 1, Math.floor(daysElapsed / 365));

    const annualDep = schedule[currentYearIdx] ? schedule[currentYearIdx].depreciation : 0;
    const monthlyDep = C.round2(annualDep / 12);
    const dailyDep = C.round2(annualDep / 365);

    const accumulatedDep = C.round2(Math.min(base, calcCumulativeAtDay(schedule, daysElapsed)));
    const smeYear1Dep = smeSchedule[0] ? smeSchedule[0].depreciation : annualDep;
    const nbv = C.round2(Math.max(salvage, cost - accumulatedDep));
    const depPct = base > 0 ? Math.min(100, Math.round((accumulatedDep / base) * 100)) : 100;
    const isFullyDepreciated = base <= 0 || accumulatedDep >= base - 0.01;
    const isActive = a.status !== 'disposed' && !isFullyDepreciated;
    const remainDays = isActive ? Math.max(0, totalDays - daysElapsed) : 0;
    const nearEndOfLife = isActive && (remainDays <= 180 || depPct >= 85);

    // Maintenance summary
    const maintLogs = Object.entries(a.maintenanceLogs || {})
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(Boolean)
      .sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')));
    const totalRepairCost = C.round2(maintLogs.filter(m => m.kind !== 'improvement').reduce((s, m) => s + C.num(m.amount), 0));
    const repairRatioPct = cost > 0 ? Math.round((totalRepairCost / cost) * 100) : 0;
    const highRepairWarn = isActive && repairRatioPct >= 50;

    return {
      cost, salvage, base, years, totalDays, method,
      annualDep, monthlyDep, dailyDep, smeYear1Dep,
      daysElapsed, remainDays, accumulatedDep, nbv, depPct,
      isFullyDepreciated, isActive, nearEndOfLife,
      activeMonthlyDep: isActive ? monthlyDep : 0,
      activeDailyDep: isActive ? dailyDep : 0,
      maintLogs, totalRepairCost, repairRatioPct, highRepairWarn,
      schedule, smeSchedule
    };
  }

  function calcAssetDepForMonth(a, ym) {
    if (!a || !a.name) return 0;
    const { start, end } = getMonthRangeYMD(ym);
    const pDate = a.purchaseDate || start;
    if (pDate > end) return 0;
    const dDate = (a.status === 'disposed' && a.disposedDate) ? a.disposedDate : '';
    if (dDate && dDate < start) return 0;

    const effStart = pDate > start ? pDate : start;
    const effEnd = (dDate && dDate < end) ? dDate : end;
    if (effEnd < effStart) return 0;

    const schedule = buildYearlySchedule(a, false);
    const daysBefore = Math.max(0, C.daysBetween(pDate, start));
    const daysThrough = Math.max(0, C.daysBetween(pDate, effEnd) + 1);
    const cumBefore = calcCumulativeAtDay(schedule, daysBefore);
    const cumAfter = calcCumulativeAtDay(schedule, daysThrough);
    return C.round2(Math.max(0, cumAfter - cumBefore));
  }

  function computeFixedAssetsSummary(ymForMonthly) {
    const assets = getFixedAssetsList();
    const ym = (ymForMonthly && ymForMonthly !== 'ALL') ? ymForMonthly : C.formatLocalYM();
    const byCCMonth = { farm: 0, delivery: 0, retail: 0, admin: 0 };
    let totalCost = 0, totalAccumDep = 0, totalNBV = 0, totalRepairAll = 0;
    let activeMonthlyTotal = 0, activeDailyTotal = 0, activeFarmDaily = 0, activeFarmMonthly = 0, activeDeliveryDaily = 0;
    let monthTotalDep = 0, activeCount = 0, nearEndCount = 0, highRepairCount = 0;
    let sinkingFundMonthly = 0;

    assets.forEach(a => {
      const m = calcAssetMetrics(a);
      totalRepairAll = C.round2(totalRepairAll + m.totalRepairCost);
      if (a.status !== 'disposed') {
        totalCost = C.round2(totalCost + m.cost);
        totalAccumDep = C.round2(totalAccumDep + m.accumulatedDep);
        totalNBV = C.round2(totalNBV + m.nbv);
        if (m.isActive) {
          activeCount++;
          // Sinking fund = monthly reserve needed to replace this asset at original cost by end of life
          const remMonths = Math.max(1, Math.ceil(m.remainDays / 30));
          sinkingFundMonthly = C.round2(sinkingFundMonthly + (m.cost / (m.years * 12)));
        }
        if (m.nearEndOfLife) nearEndCount++;
        if (m.highRepairWarn) highRepairCount++;
        activeMonthlyTotal = C.round2(activeMonthlyTotal + m.activeMonthlyDep);
        activeDailyTotal = C.round2(activeDailyTotal + m.activeDailyDep);
        if ((a.costCenter || 'farm') === 'farm') {
          activeFarmDaily = C.round2(activeFarmDaily + m.activeDailyDep);
          activeFarmMonthly = C.round2(activeFarmMonthly + m.activeMonthlyDep);
        } else if (a.costCenter === 'delivery') {
          activeDeliveryDaily = C.round2(activeDeliveryDaily + m.activeDailyDep);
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

    // Biological flock assets totals
    const flockList = Object.values(getAcc().flockAssets || {});
    let flockDailyTotal = 0, flockNBVTotal = 0, flockAccumTotal = 0;
    flockList.forEach(fa => {
      const nbv = Math.max(0, C.round2(C.num(fa.purchaseCost) - C.num(fa.accumulatedAmortization) - C.num(fa.mortalityWriteOff)));
      flockNBVTotal = C.round2(flockNBVTotal + nbv);
      flockAccumTotal = C.round2(flockAccumTotal + C.num(fa.accumulatedAmortization));
      if (nbv > 1) flockDailyTotal = C.round2(flockDailyTotal + C.num(fa.dailyAmortization));
    });

    return {
      assets,
      ym,
      activeCount,
      nearEndCount,
      highRepairCount,
      totalCost,
      totalAccumDep,
      totalNBV,
      totalRepairAll,
      activeMonthlyTotal,
      activeDailyTotal,
      activeFarmDaily,
      activeFarmMonthly,
      activeDeliveryDaily,
      sinkingFundMonthly,
      monthTotalDep,
      byCCMonth,
      postedInMonth,
      hasPostedMonth: postedInMonth > 0,
      flockDailyTotal,
      flockNBVTotal,
      flockAccumTotal,
      combinedDailyDep: C.round2(activeDailyTotal + flockDailyTotal)
    };
  }

  function getOperationalAlertsCount() {
    const sum = computeFixedAssetsSummary(C.formatLocalYM());
    const dayOfMonth = new Date().getDate();
    const unpostedMonthEnd = dayOfMonth >= 25 && sum.monthTotalDep > 0 && !sum.hasPostedMonth;
    return {
      nearEndCount: sum.nearEndCount,
      highRepairCount: sum.highRepairCount,
      unpostedMonthEnd,
      monthTotalDep: sum.monthTotalDep
    };
  }

  // ================= Interactive Actions =================
  function refreshUI() {
    if (global.EggAccounting && typeof global.EggAccounting.renderAccounting === 'function') {
      global.EggAccounting.renderAccounting();
    }
  }

  function setSubView(v) {
    subView = v || 'register';
    refreshUI();
  }

  function setFilterCat(cat) {
    filterCat = cat || 'ALL';
    refreshUI();
  }

  function setFilterStatus(st) {
    filterStatus = st || 'ALL';
    refreshUI();
  }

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
    setVal('fa-method', p.method || 'SL');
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
    const years = Math.max(1, Math.min(50, Math.round(C.num(document.getElementById('fa-years')?.value, 5))));
    const method = document.getElementById('fa-method')?.value || 'SL';
    const category = document.getElementById('fa-cat')?.value || 'building';
    const useSme = Boolean(document.getElementById('fa-sme')?.checked);

    if (cost <= 0) {
      box.innerHTML = 'กรอกราคาซื้อ วิธีคำนวณ และอายุใช้งานเพื่อดูยอดค่าเสื่อมอัตโนมัติ';
      return;
    }

    const dummy = { purchaseCost: cost, salvageValue: salvage, usefulLifeYears: years, method, category, useSmeAllowance: useSme, purchaseDate: C.formatLocalYMD() };
    const sch = buildYearlySchedule(dummy, false);
    const smeSch = buildYearlySchedule(dummy, true);
    const y1 = sch[0] ? sch[0].depreciation : 0;
    const y1Sme = smeSch[0] ? smeSch[0].depreciation : y1;
    const catMeta = ASSET_CATEGORIES[category] || ASSET_CATEGORIES.other;

    box.innerHTML = `
      <div>📉 <strong>${METHODS[method]?.short || 'SL'}</strong> ปีที่ 1: <strong>${C.fmtMoney(y1)} บ./ปี</strong> • <strong>${C.fmtMoney(C.round2(y1 / 12))} บ./เดือน</strong> • <strong>${C.fmtMoney(C.round2(y1 / 365))} บ./วัน</strong></div>
      ${useSme && catMeta.smeInitRate > 0 ? `<div class="text-indigo-800 mt-0.5">🏛️ สิทธิภาษี SME (หักเบื้องต้น ${Math.round(catMeta.smeInitRate * 100)}% วันแรก): ปีที่ 1 หักได้สูงสุด <strong>${C.fmtMoney(y1Sme)} บ.</strong></div>` : ''}
    `;
  }

  async function saveFixedAsset() {
    if (isBusy) return;
    const editId = (document.getElementById('fa-edit-id')?.value || '').trim();
    const name = (document.getElementById('fa-name')?.value || '').trim();
    const category = document.getElementById('fa-cat')?.value || 'building';
    const costCenter = document.getElementById('fa-cc')?.value || 'farm';
    const method = document.getElementById('fa-method')?.value || 'SL';
    const purchaseDate = document.getElementById('fa-date')?.value || C.formatLocalYMD();
    const purchaseCost = C.round2(Math.max(0, C.num(document.getElementById('fa-cost')?.value, 0)));
    const salvageValue = C.round2(Math.min(purchaseCost, Math.max(0, C.num(document.getElementById('fa-salvage')?.value, 1))));
    const usefulLifeYears = Math.max(1, Math.min(50, Math.round(C.num(document.getElementById('fa-years')?.value, 5))));
    const useSmeAllowance = Boolean(document.getElementById('fa-sme')?.checked);
    const serialOrNote = (document.getElementById('fa-note')?.value || '').trim();
    const payWallet = document.getElementById('fa-wallet')?.value || 'none';

    if (!name || purchaseCost <= 0) {
      return C.toast('กรุณากรอกชื่อสินทรัพย์และราคาซื้อให้ครบครับ', 'warn');
    }

    isBusy = true;
    try {
      const id = editId || ('fa_' + Date.now().toString(36));
      const existing = editId && getAcc().fixedAssets ? getAcc().fixedAssets[editId] : null;
      const record = {
        id,
        name,
        category,
        costCenter,
        method,
        purchaseDate,
        purchaseCost,
        salvageValue,
        usefulLifeYears,
        useSmeAllowance,
        note: serialOrNote,
        capitalizedAdditions: C.num(existing && existing.capitalizedAdditions, 0),
        maintenanceLogs: (existing && existing.maintenanceLogs) || {},
        status: (existing && existing.status) || 'active',
        disposedDate: (existing && existing.disposedDate) || '',
        disposalAmount: C.num(existing && existing.disposalAmount, 0),
        createdAt: (existing && existing.createdAt) || Date.now(),
        updatedAt: Date.now()
      };

      await C.safeSet(`_accounting/fixedAssets/${id}`, record);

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

      await C.logAudit('SAVE_FIXED_ASSET', `${editId ? 'แก้ไข' : 'เพิ่ม'}สินทรัพย์ "${name}" (${C.fmtMoney(purchaseCost)} บ., ${method}, ${usefulLifeYears} ปี)`);
      editingAssetId = '';
      C.toast(`✅ บันทึกสินทรัพย์ "${name}" เรียบร้อย`, 'success');
      refreshUI();
    } catch (err) {
      C.toast('❌ บันทึกสินทรัพย์ไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isBusy = false;
    }
  }

  function editFixedAsset(id) {
    const a = getAcc().fixedAssets && getAcc().fixedAssets[id];
    if (!a) return;
    editingAssetId = id;
    subView = 'register';
    refreshUI();
    const form = document.getElementById('fa-form-card');
    if (form && form.scrollIntoView) form.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function cancelEditAsset() {
    editingAssetId = '';
    refreshUI();
  }

  function openAssetDetail(id) {
    detailAssetId = id || '';
    refreshUI();
  }

  function closeAssetDetail() {
    detailAssetId = '';
    refreshUI();
  }

  async function addMaintenanceRecord(assetId) {
    if (isBusy) return;
    const a = getAcc().fixedAssets && getAcc().fixedAssets[assetId];
    if (!a) return;

    const kind = document.getElementById('fam-kind')?.value || 'repair'; // 'repair' | 'improvement'
    const title = (document.getElementById('fam-title')?.value || '').trim();
    const amount = C.round2(Math.max(0, C.num(document.getElementById('fam-amt')?.value, 0)));
    const date = document.getElementById('fam-date')?.value || C.formatLocalYMD();
    const wallet = document.getElementById('fam-wallet')?.value || 'shopCash';
    const extendYears = Math.max(0, Math.min(20, Math.round(C.num(document.getElementById('fam-extend')?.value, 0))));

    if (!title || amount <= 0) {
      return C.toast('กรุณากรอกรายละเอียดการซ่อม/ต่อเติมและจำนวนเงินครับ', 'warn');
    }

    isBusy = true;
    try {
      const mKey = 'm_' + Date.now().toString(36);
      await C.safeSet(`_accounting/fixedAssets/${assetId}/maintenanceLogs/${mKey}`, {
        kind, title, amount, date, wallet, extendYears, createdAt: Date.now()
      });

      if (kind === 'improvement') {
        // Capitalized overhaul -> adds to asset value + optional life extension, deducts cash as CapEx
        const nextAdd = C.round2(C.num(a.capitalizedAdditions, 0) + amount);
        const nextYears = Math.min(50, Math.round(C.num(a.usefulLifeYears, 5)) + extendYears);
        await C.safeUpdate(`_accounting/fixedAssets/${assetId}`, {
          capitalizedAdditions: nextAdd,
          usefulLifeYears: nextYears,
          updatedAt: Date.now()
        });
        if (wallet === 'shopCash' || wallet === 'bankTransfer') {
          await C.adjustWallet(wallet, -amount);
          await C.postLedger({
            type: 'transfer',
            costCenter: a.costCenter || 'farm',
            category: 'ต่อเติม/ปรับปรุงสินทรัพย์ (CapEx)',
            vatCategory: 'none',
            wallet: 'none',
            skipMirror: true,
            amount,
            date,
            refType: 'fixed_asset_purchase',
            refId: assetId,
            note: `ต่อเติม "${a.name}": ${title}${extendYears > 0 ? ` (+${extendYears} ปี)` : ''}`
          });
        }
        C.toast(`⬆️ เพิ่มมูลค่าสินทรัพย์ "${a.name}" +${C.fmtMoney(amount)} บ. และคำนวณค่าเสื่อมใหม่แล้ว`, 'success');
      } else {
        // Normal repair -> immediate operating expense
        await C.postLedger({
          type: 'expense',
          costCenter: a.costCenter || 'farm',
          category: 'ค่าซ่อมบำรุงอุปกรณ์/รถ',
          vatCategory: 'none',
          wallet: wallet === 'none' ? 'none' : wallet,
          amount,
          date,
          refType: 'asset_repair',
          refId: assetId,
          note: `ซ่อม "${a.name}": ${title}`
        });
        C.toast(`🔧 บันทึกค่าซ่อม "${a.name}" (${C.fmtMoney(amount)} บ.) ลงสมุดบัญชีแล้ว`, 'success');
      }

      await C.logAudit('ASSET_MAINTENANCE', `${kind === 'improvement' ? 'ต่อเติม' : 'ซ่อม'} "${a.name}": ${title} (${amount} บ.)`);
      refreshUI();
    } catch (err) {
      C.toast('❌ บันทึกไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isBusy = false;
    }
  }

  async function disposeFixedAsset(id) {
    if (isBusy) return;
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

    isBusy = true;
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
      refreshUI();
    } catch (err) {
      C.toast('❌ จำหน่ายสินทรัพย์ไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isBusy = false;
    }
  }

  async function deleteFixedAsset(id) {
    if (isBusy) return;
    const a = getAcc().fixedAssets && getAcc().fixedAssets[id];
    if (!a) return;
    if (!confirm(`ยืนยันลบสินทรัพย์ "${a.name}" ลงถังขยะกู้คืน?`)) return;
    isBusy = true;
    try {
      await C.softDelete(`_accounting/fixedAssets/${id}`, a, `ลบทะเบียนสินทรัพย์: ${a.name}`);
      if (editingAssetId === id) editingAssetId = '';
      if (detailAssetId === id) detailAssetId = '';
      C.toast('🗑️ ย้ายสินทรัพย์ลงถังขยะแล้ว (กู้คืนได้ที่เมนูตั้งค่า)', 'info');
      refreshUI();
    } catch (err) {
      C.toast('❌ ลบไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isBusy = false;
    }
  }

  async function postMonthlyDepreciation(ymInput) {
    if (isBusy) return;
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

    isBusy = true;
    try {
      const { end } = getMonthRangeYMD(ym);
      const today = C.formatLocalYMD();
      const postDate = end <= today ? end : today;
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
          note: `ค่าเสื่อมราคาประจำเดือน ${ym} (${CC_LABELS[cc] || cc})`
        });
        postedCount++;
      }

      await C.logAudit('POST_DEPRECIATION', `บันทึกค่าเสื่อมเดือน ${ym} รวม ${C.fmtMoney(summary.monthTotalDep)} บ. (${postedCount} แผนก)`);
      C.toast(`✅ บันทึกค่าเสื่อมเดือน ${ym} (${C.fmtMoney(summary.monthTotalDep)} บ.) ลงบัญชีแล้ว!`, 'success');
      refreshUI();
    } catch (err) {
      C.toast('❌ บันทึกค่าเสื่อมไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isBusy = false;
    }
  }

  // ================= Printable Reports (Official Thai Accounting Format) =================
  function printAnnualDepreciationReport(yearNum) {
    const yr = Number(yearNum) || new Date().getFullYear();
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const assets = getFixedAssetsList();
    let totCost = 0, totYearDep = 0, totAccum = 0, totNBV = 0;

    const rowsHtml = assets.map((a, idx) => {
      const fm = calcAssetMetrics(a, `${yr}-12-31`);
      const yrRow = fm.schedule.find(r => r.calendarYear === yr);
      const depThisYear = yrRow ? yrRow.depreciation : 0;
      if (a.status !== 'disposed') {
        totCost = C.round2(totCost + fm.cost);
        totYearDep = C.round2(totYearDep + depThisYear);
        totAccum = C.round2(totAccum + fm.accumulatedDep);
        totNBV = C.round2(totNBV + fm.nbv);
      }
      return `
        <tr>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${idx + 1}</td>
          <td style="border:1px solid #cbd5e1;padding:6px;"><strong>${C.esc(a.name)}</strong><br><span style="font-size:10px;color:#475569;">${C.esc((ASSET_CATEGORIES[a.category]?.label) || a.category)} • ${C.esc(METHODS[fm.method]?.short || fm.method)}</span></td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${C.esc(a.purchaseDate || '-')}</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:center;">${fm.years} ปี</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${C.fmtMoney(fm.cost)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${C.fmtMoney(depThisYear)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${C.fmtMoney(fm.accumulatedDep)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px;text-align:right;font-weight:700;">${C.fmtMoney(fm.nbv)}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <div style="font-family:Prompt,Tahoma,sans-serif;max-width:960px;margin:0 auto;padding:20px;color:#0f172a;font-size:12px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0f172a;padding-bottom:10px;margin-bottom:14px;">
          <div>
            <div style="font-size:18px;font-weight:800;">${C.esc(cfg.farmName || C.SHOP_ID)}</div>
            <div style="font-size:12px;color:#475569;">ทะเบียนคุมสินทรัพย์ถาวรและตารางคำนวณค่าเสื่อมราคาประจำปี ${yr + 543}</div>
          </div>
          <div style="text-align:right;font-size:11px;color:#475569;">
            <div>พิมพ์เมื่อ: ${C.formatLocalYMD()}</div>
            <div>เอกสารประกอบการยื่นภาษีเงินได้ (ภ.ง.ด.90 / ภ.ง.ด.50)</div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="background:#f1f5f9;">
              <th style="border:1px solid #cbd5e1;padding:7px;">#</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:left;">รายการสินทรัพย์ / วิธีคิด</th>
              <th style="border:1px solid #cbd5e1;padding:7px;">วันที่ได้มา</th>
              <th style="border:1px solid #cbd5e1;padding:7px;">อายุ</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:right;">ราคาทุนรวม (บ.)</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:right;">ค่าเสื่อมปี ${yr + 543}</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:right;">ค่าเสื่อมสะสม</th>
              <th style="border:1px solid #cbd5e1;padding:7px;text-align:right;">มูลค่าสุทธิ (NBV)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml || '<tr><td colspan="8" style="text-align:center;padding:18px;border:1px solid #cbd5e1;">ไม่มีรายการสินทรัพย์</td></tr>'}
            <tr style="background:#fef3c7;font-weight:800;">
              <td colspan="4" style="border:1px solid #cbd5e1;padding:8px;text-align:right;">รวมสินทรัพย์ที่ยังใช้งานอยู่ทั้งหมด</td>
              <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;">${C.fmtMoney(totCost)}</td>
              <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;">${C.fmtMoney(totYearDep)}</td>
              <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;">${C.fmtMoney(totAccum)}</td>
              <td style="border:1px solid #cbd5e1;padding:8px;text-align:right;">${C.fmtMoney(totNBV)}</td>
            </tr>
          </tbody>
        </table>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:40px;text-align:center;">
          <div>ลงชื่อ ............................................... ผู้จัดทำบัญชี<br><span style="font-size:11px;color:#475569;">วันที่ ........ / ........ / ............</span></div>
          <div>ลงชื่อ ............................................... เจ้าของฟาร์ม / ผู้อนุมัติ<br><span style="font-size:11px;color:#475569;">( ${C.esc(cfg.accountName || cfg.farmName || 'เจ้าของฟาร์ม')} )</span></div>
        </div>
      </div>
    `;
    const w = global.open('', '_blank', 'width=980,height=720');
    if (!w) return C.toast('กรุณาอนุญาต Pop-up เพื่อพิมพ์รายงานครับ', 'warn');
    w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>รายงานค่าเสื่อมราคาปี ${yr + 543}</title><link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;700;800&display=swap" rel="stylesheet"></head><body style="margin:12px;background:#fff;">${html}<script>window.onload=function(){setTimeout(function(){window.print();},350);};<\/script></body></html>`);
    w.document.close();
  }

  function exportFixedAssetsCSV() {
    const today = C.formatLocalYMD();
    const rows = [[
      'ชื่อสินทรัพย์', 'หมวดหมู่', 'แผนกต้นทุน', 'วิธีคิดค่าเสื่อม', 'วันที่ซื้อ',
      'ราคาซื้อ (บ.)', 'ต่อเติมเพิ่มมูลค่า (บ.)', 'ราคาทุนรวม (บ.)', 'มูลค่าซาก (บ.)',
      'อายุใช้งาน (ปี)', 'ค่าเสื่อมปีปัจจุบัน (บ.)', 'ค่าเสื่อม/เดือน (บ.)',
      'ค่าเสื่อมสะสม (บ.)', 'มูลค่าคงเหลือ NBV (บ.)', 'ค่าซ่อมสะสม (บ.)',
      'สถานะ', 'หมายเหตุ'
    ]];
    getFixedAssetsList().forEach(a => {
      const fm = calcAssetMetrics(a);
      const st = a.status === 'disposed' ? `จำหน่ายแล้ว (${a.disposedDate || '-'})` : (fm.isFullyDepreciated ? 'ตัดเสื่อมครบแล้ว' : 'ใช้งานอยู่');
      const catLbl = (ASSET_CATEGORIES[a.category] && ASSET_CATEGORIES[a.category].label) || a.category;
      rows.push([
        a.name, catLbl, a.costCenter || 'farm', METHODS[fm.method]?.short || fm.method, a.purchaseDate || '-',
        C.num(a.purchaseCost), C.num(a.capitalizedAdditions), fm.cost, fm.salvage,
        fm.years, fm.annualDep, fm.monthlyDep,
        fm.accumulatedDep, fm.nbv, fm.totalRepairCost, st, a.note || '-'
      ]);
    });
    C.downloadCSV(`egg-fixed-assets-depreciation-${C.SHOP_ID}-${today}.csv`, rows);
    C.toast('⬇️ ดาวน์โหลดไฟล์ CSV ทะเบียนสินทรัพย์ & ค่าเสื่อมแล้ว', 'success');
  }

  // ================= SVG Curve Helper for Detail Modal =================
  function buildScheduleSvg(schedule, cost) {
    if (!schedule || schedule.length === 0 || cost <= 0) return '';
    const W = 520, H = 150, padL = 38, padR = 14, padT = 14, padB = 26;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const n = schedule.length;
    const xAt = (i) => padL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
    const yAt = (v) => padT + innerH - (Math.min(cost, Math.max(0, v)) / cost) * innerH;

    const nbvPts = schedule.map((r, i) => `${xAt(i).toFixed(1)},${yAt(r.closingNBV).toFixed(1)}`).join(' ');
    const accPts = schedule.map((r, i) => `${xAt(i).toFixed(1)},${yAt(r.accumulated).toFixed(1)}`).join(' ');

    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-36 bg-slate-50 rounded-2xl border border-slate-200">
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="#cbd5e1" stroke-width="1"/>
        <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="#cbd5e1" stroke-width="1"/>
        <polyline fill="none" stroke="#059669" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" points="${nbvPts}"/>
        <polyline fill="none" stroke="#e11d48" stroke-width="2.2" stroke-dasharray="5 3" stroke-linecap="round" stroke-linejoin="round" points="${accPts}"/>
        ${schedule.map((r, i) => {
          const showLbl = n <= 8 || i === 0 || i === n - 1 || i % Math.ceil(n / 6) === 0;
          return `
            <circle cx="${xAt(i).toFixed(1)}" cy="${yAt(r.closingNBV).toFixed(1)}" r="3" fill="#059669"/>
            ${showLbl ? `<text x="${xAt(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="9" fill="#64748b">ปี ${r.yearIndex}</text>` : ''}
          `;
        }).join('')}
        <text x="${padL + 6}" y="${padT + 10}" font-size="9.5" font-weight="700" fill="#059669">● มูลค่าคงเหลือ (NBV)</text>
        <text x="${padL + 125}" y="${padT + 10}" font-size="9.5" font-weight="700" fill="#e11d48">--- ค่าเสื่อมสะสม</text>
      </svg>
    `;
  }

  // ================= Main Tab Renderer (Called by EggAccounting) =================
  function renderDepreciationTab(selectedYM) {
    const acc = getAcc();
    const depYM = (selectedYM && selectedYM !== 'ALL') ? selectedYM : C.formatLocalYM();
    const yearNum = Number(depYM.slice(0, 4)) || new Date().getFullYear();
    const sum = computeFixedAssetsSummary(depYM);

    // Compute real per-egg / per-tray depreciation burden from farm logs in selected month
    const ept = Math.max(1, C.num(C.state.config.eggsPerTray, 30));
    const logs = (global.EggFarm && typeof global.EggFarm.getAllDailyLogs === 'function')
      ? global.EggFarm.getAllDailyLogs().filter(l => String(l.date || '').slice(0, 7) === depYM)
      : [];
    const monthGoodEggs = logs.reduce((s, l) => s + C.num(l.totalGoodEggs), 0);
    const monthTrays = monthGoodEggs > 0 ? (monthGoodEggs / ept) : 0;
    const monthFlockAmort = C.round2(logs.reduce((s, l) => s + C.num(l.dailyAmortization), 0));
    const farmDepPerTray = monthTrays > 0 ? C.round2(sum.byCCMonth.farm / monthTrays) : 0;
    const delivDepPerTray = monthTrays > 0 ? C.round2(sum.byCCMonth.delivery / monthTrays) : 0;
    const flockDepPerTray = monthTrays > 0 ? C.round2(monthFlockAmort / monthTrays) : 0;
    const totalDepPerTray = C.round2(farmDepPerTray + delivDepPerTray + flockDepPerTray);

    const viewPills = [
      ['register', `📋 ทะเบียนสินทรัพย์ (${sum.assets.length})`],
      ['calendar', `📅 ปฏิทินลงบัญชีปี ${yearNum + 543}`],
      ['forecast', `💰 งบกันสำรองเปลี่ยนใหม่${sum.nearEndCount + sum.highRepairCount > 0 ? ' • ' + (sum.nearEndCount + sum.highRepairCount) : ''}`],
      ['flocks',   `🐔 ค่าเสื่อมรุ่นแม่ไก่ (${Object.keys(acc.flockAssets || {}).length})`]
    ];

    let innerHtml = '';

    // -------- SUB-VIEW 1: ASSET REGISTER + ADD/EDIT FORM --------
    if (subView === 'register') {
      const editA = editingAssetId && acc.fixedAssets ? acc.fixedAssets[editingAssetId] : null;
      const initCost = editA ? C.num(editA.purchaseCost, 0) : 0;
      const initSalv = editA ? C.num(editA.salvageValue, 1) : 1;
      const initYrs = editA ? C.num(editA.usefulLifeYears, 5) : 20;
      const initMethod = (editA && editA.method) || 'SL';

      const filtered = sum.assets.filter(a => {
        if (filterCat !== 'ALL' && a.category !== filterCat) return false;
        const fm = calcAssetMetrics(a);
        if (filterStatus === 'active' && !fm.isActive) return false;
        if (filterStatus === 'warn' && !(fm.nearEndOfLife || fm.highRepairWarn)) return false;
        if (filterStatus === 'full' && !fm.isFullyDepreciated) return false;
        if (filterStatus === 'disposed' && a.status !== 'disposed') return false;
        return true;
      });

      innerHtml = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <!-- Add / Edit Form -->
          <div id="fa-form-card" class="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 text-xs h-fit">
            <div class="flex justify-between items-center">
              <h3 class="font-extrabold text-sm text-slate-900">${editA ? '✏️ แก้ไขข้อมูลสินทรัพย์' : '➕ ลงทะเบียนสินทรัพย์ฟาร์มไข่'}</h3>
              ${editA ? `<button type="button" onclick="EggDepreciation.cancelEditAsset()" class="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 font-bold">ยกเลิก</button>` : ''}
            </div>

            ${!editA ? `
              <div class="space-y-1">
                <div class="text-[10px] font-bold text-slate-500">⚡ กดเลือกแม่แบบสินทรัพย์ฟาร์มไข่ (กรอกให้ทันที):</div>
                <div class="flex flex-wrap gap-1.5">
                  ${ASSET_PRESETS.map((p, idx) => `
                    <button type="button" onclick="EggDepreciation.applyAssetPreset(${idx})" class="px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-950 font-bold text-[10.5px]">+ ${C.esc(p.name.slice(0, 19))}</button>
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
                <select id="fa-cat" onchange="EggDepreciation.onAssetCategoryChange()" class="w-full px-2.5 py-2 border rounded-xl bg-white font-bold">
                  ${Object.entries(ASSET_CATEGORIES).map(([k, v]) => `<option value="${k}" ${(editA ? editA.category : 'building') === k ? 'selected' : ''}>${v.label} (${v.defaultYears} ปี)</option>`).join('')}
                </select>
              </div>
              <div class="col-span-2 sm:col-span-1">
                <label class="block text-[10px] font-bold text-slate-600 mb-0.5">แผนกต้นทุน</label>
                <select id="fa-cc" class="w-full px-2.5 py-2 border rounded-xl bg-white font-bold">
                  ${Object.entries(CC_LABELS).map(([k, v]) => `<option value="${k}" ${(editA ? editA.costCenter : 'farm') === k ? 'selected' : ''}>${v}</option>`).join('')}
                </select>
              </div>
              <div class="col-span-2">
                <label class="block text-[10px] font-bold text-slate-600 mb-0.5">วิธีคำนวณค่าเสื่อมราคา</label>
                <select id="fa-method" onchange="EggDepreciation.updateAssetPreview()" class="w-full px-2.5 py-2 border rounded-xl bg-white font-bold">
                  ${Object.entries(METHODS).map(([k, v]) => `<option value="${k}" ${initMethod === k ? 'selected' : ''}>${v.label} — ${v.desc}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-[10px] font-bold text-slate-600 mb-0.5">ราคาซื้อตั้งต้น (บาท) *</label>
                <input id="fa-cost" type="number" min="1" step="1" value="${editA ? initCost : ''}" oninput="EggDepreciation.updateAssetPreview()" placeholder="เช่น 180000" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-extrabold text-amber-800">
              </div>
              <div>
                <label class="block text-[10px] font-bold text-slate-600 mb-0.5">มูลค่าซาก (บาท)</label>
                <input id="fa-salvage" type="number" min="0" step="1" value="${initSalv}" oninput="EggDepreciation.updateAssetPreview()" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              </div>
              <div>
                <label class="block text-[10px] font-bold text-slate-600 mb-0.5">อายุใช้งาน (ปี)</label>
                <input id="fa-years" type="number" min="1" max="50" step="1" value="${initYrs}" oninput="EggDepreciation.updateAssetPreview()" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              </div>
              <div>
                <label class="block text-[10px] font-bold text-slate-600 mb-0.5">วันที่ซื้อ / เริ่มใช้งาน</label>
                <input id="fa-date" type="date" value="${C.esc((editA && editA.purchaseDate) || C.formatLocalYMD())}" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              </div>
              <label class="col-span-2 flex items-center gap-2 bg-indigo-50/70 border border-indigo-200 rounded-xl px-3 py-2 font-bold text-indigo-950 cursor-pointer">
                <input id="fa-sme" type="checkbox" ${(editA ? editA.useSmeAllowance !== false : true) ? 'checked' : ''} onchange="EggDepreciation.updateAssetPreview()" class="w-4 h-4 accent-indigo-600">
                <span>🏛️ คำนวณเทียบสิทธิ SME หักค่าเสื่อมเบื้องต้นวันแรก (25%–40%)</span>
              </label>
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
                <label class="block text-[10px] font-bold text-slate-600 mb-0.5">เลขทะเบียน / รุ่น / ผู้ขาย / หมายเหตุ</label>
                <input id="fa-note" type="text" value="${C.esc((editA && editA.note) || '')}" placeholder="เช่น ทะเบียน ผข-1234, ซื้อจาก บจก.เกษตรฟาร์ม" class="w-full px-3 py-2 border rounded-xl bg-slate-50">
              </div>
            </div>

            <div id="fa-live-preview" class="bg-amber-50 border border-amber-200 rounded-2xl p-2.5 text-[11px] text-amber-950">
              กรอกราคาซื้อ วิธีคำนวณ และอายุใช้งานเพื่อดูยอดค่าเสื่อมอัตโนมัติ
            </div>

            <button type="button" onclick="EggDepreciation.saveFixedAsset()" class="w-full bg-slate-900 hover:bg-slate-800 text-amber-300 py-2.5 rounded-xl font-extrabold shadow">
              ${editA ? '💾 บันทึกการแก้ไขสินทรัพย์' : '💾 บันทึกเข้าทะเบียนสินทรัพย์'}
            </button>
          </div>

          <!-- Asset Register Cards -->
          <div class="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 text-xs">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <h3 class="font-extrabold text-sm text-slate-900">📋 ทะเบียนสินทรัพย์ทั้งหมด (${filtered.length}/${sum.assets.length})</h3>
              <div class="flex flex-wrap gap-1.5">
                <select onchange="EggDepreciation.setFilterCat(this.value)" class="px-2.5 py-1.5 border rounded-xl bg-slate-50 font-bold text-[11px]">
                  <option value="ALL" ${filterCat === 'ALL' ? 'selected' : ''}>ทุกหมวดหมู่</option>
                  ${Object.entries(ASSET_CATEGORIES).map(([k, v]) => `<option value="${k}" ${filterCat === k ? 'selected' : ''}>${v.label}</option>`).join('')}
                </select>
                <select onchange="EggDepreciation.setFilterStatus(this.value)" class="px-2.5 py-1.5 border rounded-xl bg-slate-50 font-bold text-[11px]">
                  <option value="ALL" ${filterStatus === 'ALL' ? 'selected' : ''}>ทุกสถานะ</option>
                  <option value="active" ${filterStatus === 'active' ? 'selected' : ''}>🟢 ใช้งานอยู่</option>
                  <option value="warn" ${filterStatus === 'warn' ? 'selected' : ''}>⚠️ ใกล้หมดอายุ/ซ่อมสูง</option>
                  <option value="full" ${filterStatus === 'full' ? 'selected' : ''}>✅ เสื่อมครบแล้ว</option>
                  <option value="disposed" ${filterStatus === 'disposed' ? 'selected' : ''}>🏷️ จำหน่ายแล้ว</option>
                </select>
              </div>
            </div>

            <div class="space-y-2.5 max-h-[640px] overflow-y-auto">
              ${filtered.map(a => {
                const fm = calcAssetMetrics(a);
                const catMeta = ASSET_CATEGORIES[a.category] || ASSET_CATEGORIES.other;
                const isDisposed = a.status === 'disposed';
                const badge = isDisposed
                  ? `<span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold text-[10px]">🏷️ จำหน่ายแล้ว</span>`
                  : (fm.isFullyDepreciated
                    ? `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">✅ เสื่อมครบ 100%</span>`
                    : (fm.nearEndOfLife
                      ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[10px]">⚠️ ใกล้หมดอายุ (${fm.depPct}%)</span>`
                      : `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]">🟢 ใช้งานอยู่ (${fm.depPct}%)</span>`));
                return `
                  <div class="border rounded-2xl p-3 space-y-2 ${isDisposed ? 'bg-slate-50/70 opacity-75' : (fm.nearEndOfLife || fm.highRepairWarn ? 'bg-rose-50/30 border-rose-200' : 'bg-slate-50 border-slate-200')}">
                    <div class="flex flex-wrap justify-between items-start gap-2">
                      <div class="min-w-0">
                        <div class="font-extrabold text-slate-900 text-[13px] flex flex-wrap items-center gap-1.5">
                          <span>${C.esc(a.name)}</span>
                          ${badge}
                          <span class="px-2 py-0.5 rounded-full bg-white border text-slate-600 font-bold text-[10px]">${METHODS[fm.method]?.short || fm.method}</span>
                          ${fm.highRepairWarn ? `<span class="px-2 py-0.5 rounded-full bg-orange-100 text-orange-900 font-bold text-[10px]">🔧 ค่าซ่อม ${fm.repairRatioPct}%</span>` : ''}
                        </div>
                        <div class="text-[11px] text-slate-500 mt-0.5">
                          ${catMeta.label} • ${CC_LABELS[a.costCenter] || a.costCenter} • ซื้อ ${C.esc(a.purchaseDate || '-')} • อายุ ${fm.years} ปี
                          ${C.num(a.capitalizedAdditions) > 0 ? ` • ต่อเติม +${C.fmtMoney(a.capitalizedAdditions)} ฿` : ''}
                        </div>
                      </div>
                      <div class="flex flex-wrap items-center gap-1 shrink-0">
                        <button type="button" onclick="EggDepreciation.openAssetDetail('${C.esc(a.id)}')" class="px-2.5 py-1 rounded-lg bg-slate-900 text-amber-300 font-bold text-[11px]">📊 ตาราง & ซ่อม</button>
                        <button type="button" onclick="EggDepreciation.editFixedAsset('${C.esc(a.id)}')" title="แก้ไข" class="px-2 py-1 rounded-lg bg-white border font-bold text-slate-700 hover:bg-slate-100">✏️</button>
                        ${!isDisposed ? `<button type="button" onclick="EggDepreciation.disposeFixedAsset('${C.esc(a.id)}')" title="ขายซาก/ปลดระวาง" class="px-2 py-1 rounded-lg bg-amber-100 border border-amber-300 font-bold text-amber-950">🏷️</button>` : ''}
                        <button type="button" onclick="EggDepreciation.deleteFixedAsset('${C.esc(a.id)}')" title="ลบลงถังขยะ" class="px-2 py-1 rounded-lg bg-rose-50 border border-rose-200 font-bold text-rose-700">🗑️</button>
                      </div>
                    </div>

                    <div class="h-2 bg-slate-200 rounded-full overflow-hidden">
                      <div class="h-full ${isDisposed ? 'bg-slate-400' : (fm.isFullyDepreciated ? 'bg-emerald-500' : 'bg-gradient-to-r from-amber-500 to-rose-500')}" style="width:${fm.depPct}%"></div>
                    </div>

                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div class="bg-white rounded-xl p-2 border"><div class="text-slate-400">ทุนรวม / ซาก</div><div class="font-extrabold text-slate-800">${C.fmtMoney(fm.cost)} / ${C.fmtMoney(fm.salvage)} ฿</div></div>
                      <div class="bg-white rounded-xl p-2 border"><div class="text-slate-400">เสื่อม/เดือน</div><div class="font-extrabold text-amber-700">${C.fmtMoney(fm.activeMonthlyDep)} ฿</div></div>
                      <div class="bg-white rounded-xl p-2 border"><div class="text-slate-400">เสื่อมสะสม</div><div class="font-extrabold text-rose-700">${C.fmtMoney(fm.accumulatedDep)} ฿</div></div>
                      <div class="bg-white rounded-xl p-2 border"><div class="text-slate-400">คงเหลือ (NBV)</div><div class="font-extrabold text-emerald-700">${C.fmtMoney(fm.nbv)} ฿</div></div>
                    </div>
                  </div>
                `;
              }).join('') || `
                <div class="text-center py-10 text-slate-400 space-y-1">
                  <div class="text-3xl">🏭</div>
                  <div class="font-bold text-slate-600">ไม่พบรายการสินทรัพย์ตามเงื่อนไข</div>
                  <div class="text-[11px]">กดเลือกแม่แบบด้านซ้ายเพื่อเริ่มลงทะเบียนโรงเรือน กรงตับ เครื่องคัดไข่ หรือรถส่งไข่ได้เลยครับ</div>
                </div>
              `}
            </div>
          </div>
        </div>
      `;

    // -------- SUB-VIEW 2: 12-MONTH POSTING CALENDAR --------
    } else if (subView === 'calendar') {
      const thaiMonths = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
      let yrCalcTotal = 0, yrPostedTotal = 0;
      const cards = thaiMonths.map((mName, idx) => {
        const ym = `${yearNum}-${String(idx + 1).padStart(2, '0')}`;
        const ms = computeFixedAssetsSummary(ym);
        yrCalcTotal = C.round2(yrCalcTotal + ms.monthTotalDep);
        yrPostedTotal = C.round2(yrPostedTotal + ms.postedInMonth);
        const isCurrent = ym === C.formatLocalYM();
        const isFuture = ym > C.formatLocalYM();
        return `
          <div class="border rounded-2xl p-3 space-y-2 ${ms.hasPostedMonth ? 'bg-emerald-50/50 border-emerald-200' : (isCurrent ? 'bg-amber-50 border-amber-300' : 'bg-white border-slate-200')}">
            <div class="flex justify-between items-center">
              <strong class="text-slate-900">${mName} ${yearNum + 543}</strong>
              ${ms.hasPostedMonth
                ? `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">✅ ลงแล้ว</span>`
                : (isFuture ? `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-400 text-[10px] font-bold">อนาคต</span>` : `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">⏳ รอลง</span>`)}
            </div>
            <div class="text-base font-extrabold ${ms.monthTotalDep > 0 ? 'text-slate-900' : 'text-slate-400'}">${C.fmtMoney(ms.monthTotalDep)} ฿</div>
            <div class="text-[10px] text-slate-500">ฟาร์ม ${C.fmtMoney(ms.byCCMonth.farm)} • ขนส่ง ${C.fmtMoney(ms.byCCMonth.delivery)}</div>
            <button type="button" ${ms.monthTotalDep <= 0 ? 'disabled' : ''} onclick="EggDepreciation.postMonthlyDepreciation('${ym}')" class="w-full py-1.5 rounded-xl font-bold text-[11px] ${ms.monthTotalDep <= 0 ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : (ms.hasPostedMonth ? 'bg-white border border-emerald-300 text-emerald-800' : 'bg-slate-900 text-amber-300 hover:bg-slate-800')}">
              ${ms.hasPostedMonth ? `ลงซ้ำ (${C.fmtMoney(ms.postedInMonth)} ฿)` : '📝 ลงบัญชีเดือนนี้'}
            </button>
          </div>
        `;
      }).join('');

      innerHtml = `
        <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-4 text-xs">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h3 class="font-extrabold text-sm text-slate-900">📅 ปฏิทินบันทึกค่าเสื่อมราคารายเดือน ปี ${yearNum + 543}</h3>
              <p class="text-[11px] text-slate-500">ค่าเสื่อมคำนวณทั้งปี <strong>${C.fmtMoney(yrCalcTotal)} ฿</strong> • บันทึกลงสมุดบัญชีแล้ว <strong class="text-emerald-700">${C.fmtMoney(yrPostedTotal)} ฿</strong> • คงเหลือยังไม่ลง <strong class="text-amber-700">${C.fmtMoney(Math.max(0, C.round2(yrCalcTotal - yrPostedTotal)))} ฿</strong></p>
            </div>
            <button type="button" onclick="EggDepreciation.printAnnualDepreciationReport(${yearNum})" class="px-3.5 py-2 rounded-xl bg-slate-900 text-amber-300 font-extrabold text-xs shadow">🖨️ พิมพ์รายงานประจำปี ${yearNum + 543}</button>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">${cards}</div>
        </div>
      `;

    // -------- SUB-VIEW 3: REPLACEMENT CAPEX SINKING FUND & ALERTS --------
    } else if (subView === 'forecast') {
      const watchList = sum.assets
        .filter(a => a.status !== 'disposed')
        .map(a => ({ a, fm: calcAssetMetrics(a) }))
        .sort((x, y) => x.fm.remainDays - y.fm.remainDays);

      innerHtml = `
        <div class="space-y-4 text-xs">
          <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div class="bg-gradient-to-br from-slate-900 to-stone-900 text-white rounded-3xl p-4 shadow-sm">
              <div class="text-[11px] font-bold text-amber-300">💰 เงินกันสำรองซื้อเปลี่ยนใหม่ที่แนะนำ (Sinking Fund)</div>
              <div class="text-2xl font-extrabold text-white mt-1">${C.fmtMoney(sum.sinkingFundMonthly)} ฿ <span class="text-xs font-normal text-slate-300">/ เดือน</span></div>
              <div class="text-[11px] text-slate-300 mt-1">เฉลี่ยวันละ ${C.fmtMoney(C.round2(sum.sinkingFundMonthly / 30))} บ. เพื่อมีเงินสดพร้อมเปลี่ยนอุปกรณ์เมื่อหมดอายุ</div>
            </div>
            <div class="bg-rose-50 border border-rose-200 rounded-3xl p-4">
              <div class="text-[11px] font-bold text-rose-800">⚠️ สินทรัพย์ใกล้หมดอายุ (≤ 6 เดือน หรือเสื่อม ≥ 85%)</div>
              <div class="text-2xl font-extrabold text-rose-700 mt-1">${sum.nearEndCount} รายการ</div>
              <div class="text-[11px] text-rose-700 mt-1">ควรเริ่มวางแผนงบจัดซื้อหรือซ่อมใหญ่ล่วงหน้า</div>
            </div>
            <div class="bg-orange-50 border border-orange-200 rounded-3xl p-4">
              <div class="text-[11px] font-bold text-orange-900">🔧 ค่าซ่อมบำรุงสะสมทั้งฟาร์ม</div>
              <div class="text-2xl font-extrabold text-orange-700 mt-1">${C.fmtMoney(sum.totalRepairAll)} ฿</div>
              <div class="text-[11px] text-orange-800 mt-1">${sum.highRepairCount > 0 ? `🚨 พบ ${sum.highRepairCount} รายการที่ค่าซ่อมเกิน 50% ของราคาซื้อ` : '✅ สัดส่วนค่าซ่อมอยู่ในเกณฑ์ปกติทั้งหมด'}</div>
            </div>
          </div>

          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
            <h3 class="font-extrabold text-sm text-slate-900">⏳ ลำดับแผนเปลี่ยนสินทรัพย์ (เรียงจากใกล้หมดอายุก่อน)</h3>
            <div class="space-y-2">
              ${watchList.map(({ a, fm }) => {
                const remMonths = Math.ceil(fm.remainDays / 30);
                const monthlyReserve = C.round2(fm.cost / (fm.years * 12));
                return `
                  <div class="flex flex-wrap justify-between items-center gap-2 border rounded-2xl p-3 ${fm.nearEndOfLife || fm.highRepairWarn ? 'bg-rose-50/40 border-rose-200' : 'bg-slate-50'}">
                    <div>
                      <div class="font-extrabold text-slate-900">${C.esc(a.name)} <span class="text-[10px] font-bold text-slate-500">(${fm.depPct}% เสื่อมแล้ว)</span></div>
                      <div class="text-[11px] text-slate-500">
                        อายุคงเหลือ: <strong class="${fm.nearEndOfLife ? 'text-rose-700' : 'text-slate-800'}">${fm.isFullyDepreciated ? 'ครบอายุแล้ว' : `~${remMonths} เดือน (${fm.remainDays} วัน)`}</strong>
                        • ค่าซ่อมสะสม: <strong>${C.fmtMoney(fm.totalRepairCost)} ฿ (${fm.repairRatioPct}%)</strong>
                      </div>
                    </div>
                    <div class="flex items-center gap-2">
                      <div class="text-right">
                        <div class="text-[10px] text-slate-400">กันสำรอง/เดือน</div>
                        <div class="font-extrabold text-amber-800">${C.fmtMoney(monthlyReserve)} ฿</div>
                      </div>
                      <button type="button" onclick="EggDepreciation.openAssetDetail('${C.esc(a.id)}')" class="px-3 py-1.5 rounded-xl bg-white border font-bold text-slate-700">ดูรายละเอียด</button>
                    </div>
                  </div>
                `;
              }).join('') || '<div class="text-center text-slate-400 py-8">ยังไม่มีรายการสินทรัพย์ในแผน</div>'}
            </div>
          </div>
        </div>
      `;

    // -------- SUB-VIEW 4: BIOLOGICAL FLOCK ASSETS --------
    } else if (subView === 'flocks') {
      const flockList = Object.values(acc.flockAssets || {});
      innerHtml = `
        <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 text-xs">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h3 class="font-extrabold text-sm text-slate-900">🐔 ค่าตัดจำหน่ายสินทรัพย์ชีวภาพ — รุ่นแม่ไก่ไข่ (Biological Assets)</h3>
              <p class="text-[11px] text-slate-500">คำนวณอัตโนมัติทุกวันที่บันทึกเก็บไข่ในแท็บ "🐔 ระบบฟาร์ม": (ทุนไก่สาว − ราคาขายไก่ปลดคาดการณ์) ÷ จำนวนวันให้ไข่</p>
            </div>
            <div class="bg-amber-50 border border-amber-200 rounded-2xl px-3 py-1.5 font-extrabold text-amber-900">
              เสื่อมแม่ไก่รวม: ${C.fmtMoney(sum.flockDailyTotal)} ฿/วัน • NBV รวม ${C.fmtMoney(sum.flockNBVTotal)} ฿
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            ${flockList.map(fa => {
              const nbv = Math.max(0, C.round2(C.num(fa.purchaseCost) - C.num(fa.accumulatedAmortization) - C.num(fa.mortalityWriteOff)));
              const pct = C.num(fa.purchaseCost) > 0 ? Math.min(100, Math.round(((C.num(fa.accumulatedAmortization) + C.num(fa.mortalityWriteOff)) / C.num(fa.purchaseCost)) * 100)) : 0;
              return `
                <div class="bg-amber-50/40 border border-amber-200 rounded-2xl p-3.5 space-y-2">
                  <div class="flex justify-between font-extrabold text-slate-900 text-sm">
                    <span>🐔 ${C.esc(fa.houseName || fa.houseId)}</span>
                    <span class="text-amber-800">${C.fmtMoney(fa.dailyAmortization)} ฿/วัน</span>
                  </div>
                  <div class="h-2 bg-amber-100 rounded-full overflow-hidden"><div class="h-full bg-amber-600" style="width:${pct}%"></div></div>
                  <div class="grid grid-cols-3 gap-2 text-[11px]">
                    <div class="bg-white rounded-xl p-2 border"><div class="text-slate-400">ทุนซื้อไก่สาว</div><div class="font-extrabold">${C.fmtMoney(fa.purchaseCost)} ฿</div></div>
                    <div class="bg-white rounded-xl p-2 border"><div class="text-slate-400">ตัดเสื่อม+ตาย</div><div class="font-extrabold text-rose-700">${C.fmtMoney(C.round2(C.num(fa.accumulatedAmortization) + C.num(fa.mortalityWriteOff)))} ฿</div></div>
                    <div class="bg-white rounded-xl p-2 border"><div class="text-slate-400">คงเหลือ (NBV)</div><div class="font-extrabold text-emerald-700">${C.fmtMoney(nbv)} ฿</div></div>
                  </div>
                </div>
              `;
            }).join('') || '<div class="col-span-2 text-center text-slate-400 py-8">ยังไม่มีรุ่นแม่ไก่ในระบบ (เพิ่มรุ่นไก่ได้ที่เมนู 🐔 ระบบฟาร์ม)</div>'}
          </div>
        </div>
      `;
    }

    // -------- DETAIL MODAL (Schedule + SVG Chart + Maintenance/Overhaul Form) --------
    let detailModalHtml = '';
    if (detailAssetId && acc.fixedAssets && acc.fixedAssets[detailAssetId]) {
      const da = Object.assign({ id: detailAssetId }, acc.fixedAssets[detailAssetId]);
      const dm = calcAssetMetrics(da);
      const catMeta = ASSET_CATEGORIES[da.category] || ASSET_CATEGORIES.other;

      detailModalHtml = `
        <div onclick="EggDepreciation.closeAssetDetail()" class="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-[80] flex items-center justify-center p-3">
          <div onclick="event.stopPropagation()" class="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] overflow-y-auto p-5 space-y-4 shadow-2xl text-xs">
            <div class="flex justify-between items-start gap-2 border-b pb-3">
              <div>
                <h3 class="font-extrabold text-base text-slate-900">📊 ${C.esc(da.name)}</h3>
                <p class="text-[11px] text-slate-500">${catMeta.label} • ${CC_LABELS[da.costCenter] || da.costCenter} • วิธี ${METHODS[dm.method]?.label || dm.method} • เริ่มใช้ ${C.esc(da.purchaseDate || '-')}</p>
              </div>
              <button type="button" onclick="EggDepreciation.closeAssetDetail()" class="text-2xl font-bold text-slate-400 px-2">&times;</button>
            </div>

            ${buildScheduleSvg(dm.schedule, dm.cost)}

            <!-- Yearly Schedule Table -->
            <div class="space-y-1.5">
              <div class="flex justify-between items-center">
                <h4 class="font-extrabold text-slate-900">ตารางค่าเสื่อมราคารายปีตลอดอายุใช้งาน (${dm.years} ปี)</h4>
                ${da.useSmeAllowance !== false && catMeta.smeInitRate > 0 ? `<span class="text-[10.5px] font-bold text-indigo-700">🏛️ สิทธิภาษี SME ปีที่ 1 หักได้สูงสุด ${C.fmtMoney(dm.smeYear1Dep)} ฿</span>` : ''}
              </div>
              <div class="max-h-52 overflow-y-auto border rounded-2xl">
                <table class="w-full text-[11px] border-collapse">
                  <thead class="bg-slate-100 sticky top-0">
                    <tr>
                      <th class="p-2 text-center">ปีที่</th>
                      <th class="p-2 text-center">พ.ศ.</th>
                      <th class="p-2 text-right">ต้นปี (บ.)</th>
                      <th class="p-2 text-right">ค่าเสื่อมปีนี้</th>
                      <th class="p-2 text-right">เสื่อมสะสม</th>
                      <th class="p-2 text-right">คงเหลือ NBV</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${dm.schedule.map(r => `
                      <tr class="border-t ${r.calendarYear === new Date().getFullYear() ? 'bg-amber-50 font-bold' : ''}">
                        <td class="p-1.5 text-center">${r.yearIndex}</td>
                        <td class="p-1.5 text-center">${r.thaiYear}</td>
                        <td class="p-1.5 text-right">${C.fmtMoney(r.openingNBV)}</td>
                        <td class="p-1.5 text-right text-amber-800 font-bold">${C.fmtMoney(r.depreciation)}</td>
                        <td class="p-1.5 text-right text-rose-700">${C.fmtMoney(r.accumulated)}</td>
                        <td class="p-1.5 text-right text-emerald-700 font-bold">${C.fmtMoney(r.closingNBV)}</td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </div>

            <!-- Maintenance & Capitalized Overhaul Section -->
            <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
              <div class="flex justify-between items-center">
                <h4 class="font-extrabold text-slate-900">🔧 ประวัติซ่อมบำรุง & ต่อเติมเพิ่มมูลค่า (ซ่อมสะสม ${C.fmtMoney(dm.totalRepairCost)} ฿ / ${dm.repairRatioPct}%)</h4>
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <select id="fam-kind" class="col-span-2 px-2.5 py-2 border rounded-xl bg-white font-bold">
                  <option value="repair">🔧 ซ่อมบำรุงปกติ (ลงรายจ่ายทันที)</option>
                  <option value="improvement">⬆️ ต่อเติม/ยกเครื่อง (บวกเพิ่มมูลค่าสินทรัพย์)</option>
                </select>
                <input id="fam-title" type="text" placeholder="รายการซ่อม/ต่อเติม *" class="col-span-2 px-2.5 py-2 border rounded-xl bg-white">
                <input id="fam-amt" type="number" min="1" placeholder="จำนวนเงิน (บ.) *" class="px-2.5 py-2 border rounded-xl bg-white font-bold text-rose-700">
                <input id="fam-extend" type="number" min="0" max="20" value="0" title="ขยายอายุเพิ่ม (ปี) เฉพาะต่อเติม" placeholder="+ปี" class="px-2.5 py-2 border rounded-xl bg-white font-bold">
                <input id="fam-date" type="date" value="${C.formatLocalYMD()}" class="col-span-2 px-2.5 py-1.5 border rounded-xl bg-white">
                <select id="fam-wallet" class="col-span-2 px-2.5 py-1.5 border rounded-xl bg-white font-bold">
                  <option value="shopCash">💵 จ่ายจากเงินสดหน้าร้าน</option>
                  <option value="bankTransfer">🏦 จ่ายจากบัญชีธนาคาร</option>
                  <option value="none">ไม่หักกระเป๋า (จดบันทึกอย่างเดียว)</option>
                </select>
                <button type="button" onclick="EggDepreciation.addMaintenanceRecord('${C.esc(da.id)}')" class="col-span-2 bg-slate-900 text-amber-300 py-1.5 rounded-xl font-extrabold">+ บันทึกซ่อม/ต่อเติม</button>
              </div>
              <div class="space-y-1 max-h-36 overflow-y-auto">
                ${dm.maintLogs.map(ml => `
                  <div class="flex justify-between items-center bg-white border rounded-xl px-2.5 py-1.5">
                    <span>${ml.kind === 'improvement' ? '⬆️ ต่อเติม' : '🔧 ซ่อม'}: <strong>${C.esc(ml.title)}</strong> <span class="text-slate-400">(${C.esc(ml.date)}${ml.extendYears > 0 ? ` • +${ml.extendYears} ปี` : ''})</span></span>
                    <strong class="${ml.kind === 'improvement' ? 'text-indigo-700' : 'text-rose-700'}">${C.fmtMoney(ml.amount)} ฿</strong>
                  </div>
                `).join('') || '<div class="text-center text-slate-400 py-2">ยังไม่มีประวัติซ่อมบำรุง</div>'}
              </div>
            </div>
          </div>
        </div>
      `;
    }

    return `
      <div class="space-y-4">
        <!-- Master Depreciation Command Header -->
        <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div class="flex flex-wrap justify-between items-center gap-2">
            <div>
              <h3 class="font-extrabold text-sm text-slate-900">🏭 ระบบค่าเสื่อมราคาครบวงจรฟาร์มไข่ (Fixed + Rotating + Biological Flocks)</h3>
              <p class="text-[11px] text-slate-500">รองรับ 3 วิธี (SL / DDB / SYD) + สิทธิภาษี SME + ต้นทุนค่าเสื่อมต่อแผงไข่ + ประวัติซ่อมบำรุง + งบกันสำรองเปลี่ยนใหม่</p>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 text-xs">
              <input type="month" value="${depYM}" onchange="EggAccounting.setMonthFilter(this.value)" class="px-2.5 py-1.5 border rounded-xl bg-slate-50 font-bold">
              <button type="button" onclick="EggDepreciation.postMonthlyDepreciation('${depYM}')" class="px-3 py-1.5 rounded-xl font-extrabold shadow ${sum.hasPostedMonth ? 'bg-emerald-100 text-emerald-900 border border-emerald-300' : 'bg-amber-500 hover:bg-amber-600 text-slate-950'}">
                ${sum.hasPostedMonth ? `✅ ลงเดือน ${depYM} แล้ว (${C.fmtMoney(sum.postedInMonth)} ฿)` : `📝 ลงค่าเสื่อม ${depYM} (${C.fmtMoney(sum.monthTotalDep)} ฿)`}
              </button>
              <button type="button" onclick="EggDepreciation.printAnnualDepreciationReport(${yearNum})" class="px-3 py-1.5 rounded-xl bg-slate-900 text-amber-300 font-bold">🖨️ พิมพ์รายงาน</button>
              <button type="button" onclick="EggDepreciation.exportFixedAssetsCSV()" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold">⬇️ CSV</button>
            </div>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
              <div class="text-[11px] font-bold text-slate-600">มูลค่าสินทรัพย์ถาวรตั้งต้น</div>
              <div class="text-xl font-extrabold text-slate-900 mt-0.5">${C.fmtMoney(sum.totalCost)} ฿</div>
              <div class="text-[10px] text-slate-500">${sum.activeCount} รายการกำลังตัดเสื่อม</div>
            </div>
            <div class="bg-rose-50 border border-rose-200 rounded-2xl p-3.5">
              <div class="text-[11px] font-bold text-rose-800">ค่าเสื่อมสะสม / มูลค่าสุทธิ NBV</div>
              <div class="text-xl font-extrabold text-emerald-700 mt-0.5">${C.fmtMoney(sum.totalNBV)} ฿</div>
              <div class="text-[10px] text-rose-700">เสื่อมสะสมแล้ว ${C.fmtMoney(sum.totalAccumDep)} ฿</div>
            </div>
            <div class="bg-amber-50 border border-amber-200 rounded-2xl p-3.5">
              <div class="text-[11px] font-bold text-amber-900">📉 ค่าเสื่อมรวมทั้งฟาร์ม / วัน</div>
              <div class="text-xl font-extrabold text-amber-700 mt-0.5">${C.fmtMoney(sum.combinedDailyDep)} ฿/วัน</div>
              <div class="text-[10px] text-amber-800">ถาวร ${C.fmtMoney(sum.activeDailyTotal)} + แม่ไก่ ${C.fmtMoney(sum.flockDailyTotal)} ฿/วัน</div>
            </div>
            <div class="bg-slate-900 text-white rounded-2xl p-3.5">
              <div class="text-[11px] font-bold text-amber-300">🥚 ต้นทุนค่าเสื่อม / แผง (${depYM})</div>
              <div class="text-xl font-extrabold text-emerald-400 mt-0.5">${totalDepPerTray > 0 ? C.fmtMoney(totalDepPerTray) + ' ฿/แผง' : '-'}</div>
              <div class="text-[10px] text-slate-300">ฟาร์ม ${C.fmtMoney(farmDepPerTray)} • รถ ${C.fmtMoney(delivDepPerTray)} • ไก่ ${C.fmtMoney(flockDepPerTray)} ฿</div>
            </div>
          </div>

          <!-- Internal Sub-View Switcher -->
          <div class="flex gap-1.5 overflow-x-auto pt-1">
            ${viewPills.map(([id, lbl]) => `
              <button type="button" onclick="EggDepreciation.setSubView('${id}')" class="px-3 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap ${subView === id ? 'bg-amber-400 text-slate-950 shadow' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}">${lbl}</button>
            `).join('')}
          </div>
        </div>

        ${innerHtml}
        ${detailModalHtml}
      </div>
    `;
  }

  global.EggDepreciation = {
    ASSET_CATEGORIES,
    METHODS,
    ASSET_PRESETS,
    buildYearlySchedule,
    calcAssetMetrics,
    calcAssetDepForMonth,
    computeFixedAssetsSummary,
    getOperationalAlertsCount,
    renderDepreciationTab,
    setSubView,
    setFilterCat,
    setFilterStatus,
    onAssetCategoryChange,
    applyAssetPreset,
    updateAssetPreview,
    saveFixedAsset,
    editFixedAsset,
    cancelEditAsset,
    openAssetDetail,
    closeAssetDetail,
    addMaintenanceRecord,
    disposeFixedAsset,
    deleteFixedAsset,
    postMonthlyDepreciation,
    printAnnualDepreciationReport,
    exportFixedAssetsCSV
  };
})(window);
