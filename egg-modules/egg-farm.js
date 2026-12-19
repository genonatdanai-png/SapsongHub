/* ============================================================================
 * SAPSONG HUB — Egg Layer Farm Operations Module (v1.0)
 * File: egg-modules/egg-farm.js
 * Features: Houses & Flocks, Daily Collection -> FIFO Stock Sync, Feed Stock,
 *           Health/Vaccines/GAP Biosecurity, Downtime, Manure & Spent Hens
 * Depends on: egg-modules/egg-core.js
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.EggFarm) return;

  const C = global.EggCore;
  if (!C) {
    console.error('[EggFarm] EggCore must be loaded before egg-farm.js');
    return;
  }

  let mountId = '';
  let activeSubTab = 'daily'; // 'daily' | 'houses' | 'feed' | 'health' | 'byproducts'
  let isFarmBusy = false;

  // ================= Data Helpers =================
  function getFarm() {
    return C.state.farm || { houses: {}, dailyLogs: {}, feedStock: {}, healthLogs: {}, byProducts: {} };
  }

  function getHousesList() {
    return Object.entries(getFarm().houses || {})
      .map(([k, v]) => Object.assign({ id: k }, v))
      .filter(h => h && h.name)
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }

  function getFeedList() {
    return Object.entries(getFarm().feedStock || {})
      .map(([k, v]) => Object.assign({ id: k }, v))
      .filter(f => f && f.name);
  }

  function getHealthList() {
    return Object.entries(getFarm().healthLogs || {})
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(Boolean)
      .sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
  }

  function getAllDailyLogs() {
    const raw = getFarm().dailyLogs || {};
    const flat = [];
    Object.entries(raw).forEach(([k, v]) => {
      if (!v || typeof v !== 'object') return;
      // Handle YYYY-MM bucketed logs vs flat logs
      if (/^\d{4}-\d{2}$/.test(k) && !v.houseId) {
        Object.entries(v).forEach(([lk, lv]) => {
          if (lv && typeof lv === 'object' && lv.houseId) {
            flat.push(Object.assign({ key: lk, ym: k }, lv));
          }
        });
      } else if (v.houseId) {
        flat.push(Object.assign({ key: k, ym: String(v.date || '').slice(0, 7) }, v));
      }
    });
    return flat.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || C.num(b.createdAt) - C.num(a.createdAt));
  }

  function getFreshEggGrades() {
    const raw = C.state.grades || {};
    const list = Object.entries(raw)
      .map(([k, v]) => Object.assign({ id: k }, v))
      .filter(g => g && g.name && g.vatCategory !== 'vatable');
    if (list.length === 0) {
      return Object.values(C.DEFAULT_GRADES).sort((a, b) => C.num(a.order) - C.num(b.order));
    }
    return list.sort((a, b) => C.num(a.order, 99) - C.num(b.order, 99));
  }

  function isOwnerOrFinance() {
    return C.state.currentRole !== 'farm_worker';
  }

  function calcFlockAgeWeeks(h) {
    if (!h || !h.startDate) return 0;
    const daysOnFarm = Math.max(0, C.daysBetween(h.startDate));
    const startWeeks = Math.max(0, C.num(h.startAgeWeeks, 16));
    return Math.round((startWeeks + (daysOnFarm / 7)) * 10) / 10;
  }

  function setSubTab(tab) {
    activeSubTab = tab;
    renderFarm();
  }

  // ================= 1. Houses & Flocks Management =================
  async function saveHouseForm() {
    if (!isOwnerOrFinance()) return C.toast('🔒 เฉพาะเจ้าของฟาร์มเท่านั้นที่เพิ่ม/แก้ไขโรงเรือนได้', 'warn');
    if (isFarmBusy) return;

    const editId = (document.getElementById('fm-h-edit-id')?.value || '').trim();
    const name = (document.getElementById('fm-h-name')?.value || '').trim();
    const breed = (document.getElementById('fm-h-breed')?.value || '').trim() || 'Hy-Line Brown';
    const startDate = document.getElementById('fm-h-start')?.value || C.formatLocalYMD();
    const startAgeWeeks = Math.max(0, C.num(document.getElementById('fm-h-age')?.value, 16));
    const initialHens = Math.max(1, Math.round(C.num(document.getElementById('fm-h-hens')?.value, 0)));
    const purchaseCost = Math.max(0, C.round2(C.num(document.getElementById('fm-h-cost')?.value, 0)));
    const expectedSalvage = Math.max(0, C.round2(C.num(document.getElementById('fm-h-salvage')?.value, 0)));
    const layingDays = Math.max(30, Math.round(C.num(document.getElementById('fm-h-days')?.value, 450)));
    const status = document.getElementById('fm-h-status')?.value || 'laying';
    const replacementDate = document.getElementById('fm-h-replace')?.value || '';
    const postPurchaseWallet = document.getElementById('fm-h-pay-wallet')?.value || 'none';

    if (!name || initialHens <= 0) {
      return C.toast('กรุณากรอกชื่อโรงเรือนและจำนวนแม่ไก่ตั้งต้นครับ', 'warn');
    }

    isFarmBusy = true;
    try {
      const id = editId || ('h_' + Date.now().toString(36));
      const existing = editId && getFarm().houses ? getFarm().houses[editId] : null;
      const currentHens = existing ? C.num(existing.currentHens, initialHens) : initialHens;

      await C.safeSet(`farm/houses/${id}`, {
        id,
        name,
        breed,
        startDate,
        startAgeWeeks,
        initialHens,
        currentHens,
        purchaseCost,
        expectedSalvage,
        layingDays,
        status,
        restingUntil: (existing && existing.restingUntil) || '',
        replacementDate,
        updatedAt: Date.now(),
        createdAt: (existing && existing.createdAt) || Date.now()
      });

      const dailyAmort = C.round2(Math.max(0, purchaseCost - expectedSalvage) / Math.max(1, layingDays));
      const curAsset = (C.state.accounting && C.state.accounting.flockAssets && C.state.accounting.flockAssets[id]) || {};
      await C.safeSet(`_accounting/flockAssets/${id}`, {
        houseId: id,
        houseName: name,
        purchaseCost,
        expectedSalvage,
        layingDays,
        dailyAmortization: dailyAmort,
        accumulatedAmortization: C.num(curAsset.accumulatedAmortization, 0),
        mortalityWriteOff: C.num(curAsset.mortalityWriteOff, 0),
        updatedAt: Date.now()
      });

      // Optionally record cash/bank/AP outflow for new pullet flock
      if (!editId && purchaseCost > 0 && postPurchaseWallet !== 'none') {
        if (postPurchaseWallet === 'ap_credit') {
          await C.safePush('_accounting/payables', {
            supplierName: `ซื้อไก่สาวรุ่น ${name}`,
            invoiceNo: C.genCode('FLK'),
            category: 'ซื้อไก่สาว',
            totalAmount: purchaseCost,
            paidAmount: 0,
            dueDate: C.formatLocalYMD(Date.now() + 30 * 86400000),
            status: 'unpaid',
            note: `${breed} ${initialHens} ตัว`,
            createdAt: Date.now()
          });
        }
        await C.postLedger({
          type: 'expense',
          costCenter: 'farm',
          category: 'ซื้อไก่สาวลงเล้า',
          vatCategory: 'none',
          wallet: postPurchaseWallet,
          amount: purchaseCost,
          refType: 'flock',
          refId: id,
          houseId: id,
          note: `ลงไก่สาว ${name} (${breed} ×${initialHens} ตัว)`
        });
      }

      await C.logAudit('SAVE_HOUSE', `${editId ? 'แก้ไข' : 'เพิ่ม'}โรงเรือน ${name} (${initialHens} ตัว)`);
      C.toast(`✅ บันทึกข้อมูลโรงเรือน "${name}" เรียบร้อย`, 'success');
      renderFarm();
    } catch (err) {
      C.toast('❌ บันทึกโรงเรือนไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isFarmBusy = false;
    }
  }

  async function setHouseDowntime(houseId) {
    if (!isOwnerOrFinance()) return C.toast('🔒 เฉพาะเจ้าของฟาร์มเท่านั้น', 'warn');
    const h = getFarm().houses && getFarm().houses[houseId];
    if (!h) return;
    const daysStr = prompt(`ตั้งโหมด "พักเล้า / ล้างฆ่าเชื้อ" สำหรับ ${h.name}\nระบุจำนวนวันพักเล้า (ปกติ 14–21 วัน):`, '14');
    if (daysStr === null) return;
    const days = Math.max(1, Math.round(C.num(daysStr, 14)));
    const d = new Date();
    d.setDate(d.getDate() + days);
    const until = C.formatLocalYMD(d);

    await C.safeUpdate(`farm/houses/${houseId}`, { status: 'resting', restingUntil: until, updatedAt: Date.now() });
    await C.safePush('farm/healthLogs', {
      houseId,
      houseName: h.name,
      type: 'biosecurity',
      title: `ล้างเล้าและพักเล้า ${days} วัน (พร้อมลงไก่ใหม่ ${until})`,
      date: C.formatLocalYMD(),
      nextDueDate: until,
      cost: 0,
      note: 'รอบพักเล้ามาตรฐาน GAP',
      createdAt: Date.now()
    });
    C.toast(`🧼 ตั้งพักเล้า ${h.name} ถึงวันที่ ${until} แล้ว`, 'info');
  }

  async function retireFlockAndSell(houseId) {
    if (!isOwnerOrFinance()) return C.toast('🔒 เฉพาะเจ้าของฟาร์มเท่านั้น', 'warn');
    if (isFarmBusy) return;
    const h = getFarm().houses && getFarm().houses[houseId];
    if (!h) return;

    const hensSold = Math.max(0, Math.round(C.num(prompt(`ปลดระวางขายไก่ปลด "${h.name}"\nแม่ไก่คงเหลือในระบบ: ${C.fmtInt(h.currentHens)} ตัว\nระบุจำนวนตัวที่ขายจริง:`, String(h.currentHens || 0)), 0)));
    if (hensSold <= 0) return;
    const totalKg = Math.max(0, C.round2(C.num(prompt('น้ำหนักไก่ปลดรวมทั้งหมด (กิโลกรัม, ใส่ 0 ถ้าขายเหมาเป็นตัว):', '0'), 0)));
    const saleAmount = Math.max(0, C.round2(C.num(prompt('ยอดเงินที่ขายไก่ปลดได้รวมทั้งหมด (บาท):', String(h.expectedSalvage || 0)), 0)));
    if (saleAmount <= 0) return;
    const buyer = (prompt('ชื่อพ่อค้า / ผู้รับซื้อไก่ปลด:', 'พ่อค้าไก่ปลดประจำ') || 'ผู้รับซื้อไก่ปลด').trim();
    const useBank = confirm('รับชำระเป็น "โอนเข้าธนาคาร" กด ตกลง (OK)\nรับเป็น "เงินสดหน้าร้าน" กด ยกเลิก (Cancel)');
    const wallet = useBank ? 'bankTransfer' : 'shopCash';

    isFarmBusy = true;
    try {
      const today = C.formatLocalYMD();
      const d14 = new Date(); d14.setDate(d14.getDate() + 14);
      const restUntil = C.formatLocalYMD(d14);

      await C.safePush('farm/byProducts/spentHens', {
        date: today,
        houseId,
        houseName: h.name,
        buyer,
        hensSold,
        totalKg,
        amount: saleAmount,
        wallet,
        createdAt: Date.now()
      });

      await C.postLedger({
        type: 'income',
        costCenter: 'farm',
        category: 'ขายไก่ปลดระวาง',
        vatCategory: 'exempt',
        wallet,
        amount: saleAmount,
        refType: 'spent_hens',
        refId: houseId,
        houseId,
        note: `ปลดระวาง ${h.name} (${hensSold} ตัว${totalKg > 0 ? `, ${totalKg} กก.` : ''}) ขายให้ ${buyer}`
      });

      await C.safeUpdate(`farm/houses/${houseId}`, {
        currentHens: 0,
        status: 'resting',
        restingUntil: restUntil,
        retiredAt: Date.now(),
        actualSalvage: saleAmount
      });

      await C.logAudit('RETIRE_FLOCK', `ปลดระวาง ${h.name}: ${hensSold} ตัว ยอดขาย ${saleAmount} บ.`);
      C.toast(`✅ ปิดรุ่นไก่ ${h.name} และรับรายได้ขายไก่ปลด ${C.fmtMoney(saleAmount)} บ. แล้ว`, 'success');
      renderFarm();
    } catch (err) {
      C.toast('❌ บันทึกปลดระวางไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isFarmBusy = false;
    }
  }

  // ================= 2. Daily Egg Collection, Mortality, Feed & Sync =================
  async function submitDailyLog() {
    if (isFarmBusy) return;
    const houseId = document.getElementById('dl-house')?.value || '';
    const date = document.getElementById('dl-date')?.value || C.formatLocalYMD();
    const round = document.getElementById('dl-round')?.value || 'full'; // morning | afternoon | full
    const mortality = Math.max(0, Math.round(C.num(document.getElementById('dl-mort')?.value, 0)));
    const culled = Math.max(0, Math.round(C.num(document.getElementById('dl-cull')?.value, 0)));
    const feedId = document.getElementById('dl-feed-id')?.value || '';
    const feedKg = Math.max(0, C.round2(C.num(document.getElementById('dl-feed-kg')?.value, 0)));
    const waterLiters = Math.max(0, C.round2(C.num(document.getElementById('dl-water')?.value, 0)));
    const tempC = C.round2(C.num(document.getElementById('dl-temp')?.value, 0));
    const lightHrs = C.round2(C.num(document.getElementById('dl-light')?.value, 0));
    const brokenEggs = Math.max(0, Math.round(C.num(document.getElementById('dl-broken')?.value, 0)));
    const syncNow = Boolean(document.getElementById('dl-sync-stock')?.checked);
    const note = (document.getElementById('dl-note')?.value || '').trim();

    const h = houseId && getFarm().houses ? getFarm().houses[houseId] : null;
    if (!h) return C.toast('กรุณาเลือกโรงเรือนก่อนบันทึกครับ', 'warn');

    const ym = date.slice(0, 7);
    const logKey = `${date}_${C.safeKey(houseId)}_${round}`;
    const existingLogs = getAllDailyLogs();
    if (existingLogs.some(l => l.key === logKey)) {
      return C.toast(`⚠️ มีบันทึกของ "${h.name}" วันที่ ${date} รอบนี้แล้ว (เปลี่ยนเป็นรอบบ่าย หรือลบของเดิมก่อนครับ)`, 'error');
    }

    // Collect eggs by grade
    const collected = {};
    let totalGoodEggs = 0;
    document.querySelectorAll('[data-collect-grade]').forEach(inp => {
      const gid = inp.getAttribute('data-collect-grade');
      const val = Math.max(0, Math.round(C.num(inp.value, 0)));
      if (gid && val > 0) {
        collected[gid] = val;
        totalGoodEggs += val;
      }
    });

    if (totalGoodEggs <= 0 && mortality <= 0 && culled <= 0 && feedKg <= 0 && brokenEggs <= 0) {
      return C.toast('กรุณากรอกข้อมูลอย่างน้อย 1 ช่อง (จำนวนไข่ / อาหาร / ไก่ตาย) ครับ', 'warn');
    }

    isFarmBusy = true;
    try {
      const hensBefore = Math.max(0, Math.round(C.num(h.currentHens, h.initialHens || 0)));
      const hensAfter = Math.max(0, hensBefore - mortality - culled);
      const totalLaid = totalGoodEggs + brokenEggs;
      const henDayPct = hensBefore > 0 ? C.round2((totalLaid / hensBefore) * 100) : 0;
      const feedPerHenG = (hensBefore > 0 && feedKg > 0) ? C.round2((feedKg * 1000) / hensBefore) : 0;

      // Feed cost calculation & atomic deduction
      const feedObj = feedId && getFarm().feedStock ? getFarm().feedStock[feedId] : null;
      const feedCostPerKg = feedObj ? C.num(feedObj.costPerKg, 0) : 0;
      const feedCost = C.round2(feedKg * feedCostPerKg);

      // Daily hen amortization (only once per day: full or morning round)
      const asset = (C.state.accounting && C.state.accounting.flockAssets && C.state.accounting.flockAssets[houseId]) || {};
      const dailyAmort = (round !== 'afternoon') ? C.num(asset.dailyAmortization, 0) : 0;
      const ept = Math.max(1, C.num(C.state.config.eggsPerTray, 30));
      const estCostPerEgg = totalGoodEggs > 0
        ? C.round2((feedCost + dailyAmort) / totalGoodEggs)
        : C.num(C.state.config.marketBenchmarkEgg, 3.2);
      const feedCostPerTray = totalGoodEggs > 0 ? C.round2((feedCost / totalGoodEggs) * ept) : 0;

      const logRecord = {
        date,
        ym,
        round,
        houseId,
        houseName: h.name,
        hensBefore,
        hensAfter,
        mortality,
        culled,
        feedId,
        feedName: feedObj ? feedObj.name : '',
        feedKg,
        feedCost,
        feedPerHenG,
        dailyAmortization: dailyAmort,
        waterLiters,
        tempC,
        lightHrs,
        collected,
        brokenEggs,
        totalGoodEggs,
        totalLaid,
        henDayPct,
        estCostPerEgg,
        feedCostPerTray,
        syncedToStock: false,
        note,
        actor: (C.state.currentStaff && C.state.currentStaff.name) || C.state.currentRole || 'owner',
        createdAt: Date.now()
      };

      await C.safeSet(`farm/dailyLogs/${ym}/${logKey}`, logRecord);

      // 1. Atomic update currentHens if mortality/culled > 0
      if (mortality > 0 || culled > 0) {
        await C.eggRef.child(`farm/houses/${houseId}/currentHens`).transaction(cur => {
          return Math.max(0, Math.round(C.num(cur, hensBefore) - mortality - culled));
        });
        // Log mortality write-off loss (remaining book value per hen)
        const deadCount = mortality + culled;
        const unitHenVal = C.num(h.initialHens) > 0
          ? C.round2(C.num(h.purchaseCost, 0) / C.num(h.initialHens, 1))
          : 150;
        const mortLoss = C.round2(deadCount * unitHenVal * 0.5); // conservative mid-cycle book value
        if (mortLoss > 0) {
          await C.postLedger({
            type: 'loss',
            costCenter: 'farm',
            category: 'มูลค่าแม่ไก่ตาย/คัดทิ้ง',
            vatCategory: 'none',
            wallet: 'none',
            amount: mortLoss,
            refType: 'dailyLog',
            refId: logKey,
            houseId,
            note: `${h.name}: ตาย ${mortality} คัดทิ้ง ${culled} ตัว`
          });
          await C.eggRef.child(`_accounting/flockAssets/${houseId}/mortalityWriteOff`).transaction(cur => C.round2(C.num(cur) + mortLoss));
        }
        if (hensBefore > 0 && ((mortality / hensBefore) * 100) >= 0.25) {
          C.toast(`🚨 เตือนภัย: อัตราไก่ตาย ${h.name} วันนี้สูงผิดปกติ (${mortality} ตัว) โปรดตรวจสุขภาพด่วน!`, 'error');
        }
      }

      // 2. Atomic deduct feed stock
      if (feedId && feedKg > 0) {
        await C.eggRef.child(`farm/feedStock/${C.safeKey(feedId)}/stockKg`).transaction(cur => {
          return Math.max(0, C.round2(C.num(cur, 0) - feedKg));
        });
      }

      // 3. Accumulate hen amortization into flockAssets
      if (dailyAmort > 0) {
        await C.eggRef.child(`_accounting/flockAssets/${houseId}/accumulatedAmortization`).transaction(cur => {
          return C.round2(C.num(cur, 0) + dailyAmort);
        });
      }

      // 4. Record broken eggs in-house loss
      if (brokenEggs > 0) {
        const brkLoss = C.round2(brokenEggs * (estCostPerEgg > 0 ? estCostPerEgg : C.num(C.state.config.marketBenchmarkEgg, 3.2)));
        await C.postLedger({
          type: 'loss',
          costCenter: 'farm',
          category: 'ไข่แตกเสียหายในโรงเรือน',
          vatCategory: 'none',
          wallet: 'none',
          amount: brkLoss,
          refType: 'dailyLog',
          refId: logKey,
          houseId,
          note: `${h.name}: ไข่แตกในเล้า ${brokenEggs} ฟอง`
        });
      }

      // 5. Sync collected eggs to storefront stock & FIFO lots
      if (syncNow && totalGoodEggs > 0) {
        await pushCollectedToStoreStock(ym, logKey, logRecord);
      }

      C.toast(`✅ บันทึกเล้า ${h.name} สำเร็จ! (เก็บได้ ${C.eggsToDisplay(totalGoodEggs).text} • ${henDayPct}%)`, 'success');
      renderFarm();
    } catch (err) {
      C.toast('❌ บันทึกประจำวันไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isFarmBusy = false;
    }
  }

  async function pushCollectedToStoreStock(ym, logKey, logObj) {
    const log = logObj || (getFarm().dailyLogs && getFarm().dailyLogs[ym] && getFarm().dailyLogs[ym][logKey]);
    if (!log || log.syncedToStock) return;

    const collected = log.collected || {};
    for (const [gid, eggs] of Object.entries(collected)) {
      const count = Math.max(0, Math.round(C.num(eggs, 0)));
      if (count <= 0) continue;
      await C.adjustGradeStock(gid, +count);
      await C.safePush('lots', {
        date: log.date || C.formatLocalYMD(),
        houseId: log.houseName || log.houseId || 'ฟาร์มหลัก',
        gradeId: gid,
        initialEggs: count,
        remainingEggs: count,
        source: 'farm',
        dailyLogKey: logKey,
        costPerEgg: C.num(log.estCostPerEgg, C.num(C.state.config.marketBenchmarkEgg, 3.2)),
        createdAt: Date.now()
      });
    }
    await C.safeUpdate(`farm/dailyLogs/${ym}/${logKey}`, { syncedToStock: true, syncedAt: Date.now() });
    await C.logAudit('FARM_TO_STOCK', `โอนไข่จาก ${log.houseName} (${log.totalGoodEggs} ฟอง) เข้าสต็อกหน้าร้าน`);
  }

  async function syncLogNow(ym, logKey) {
    if (isFarmBusy) return;
    isFarmBusy = true;
    try {
      await pushCollectedToStoreStock(ym, logKey, null);
      C.toast('✅ โอนไข่เข้าสต็อกหน้าร้านและสร้างล็อต FIFO แล้ว', 'success');
      renderFarm();
    } catch (err) {
      C.toast('❌ โอนเข้าคลังไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isFarmBusy = false;
    }
  }

  // ================= 3. Feed Stock & Purchase =================
  async function restockOrAddFeed() {
    if (!isOwnerOrFinance()) return C.toast('🔒 เฉพาะเจ้าของฟาร์มเท่านั้นที่รับซื้ออาหารสัตว์ได้', 'warn');
    if (isFarmBusy) return;

    const name = (document.getElementById('fd-name')?.value || '').trim();
    const bags = Math.max(0, C.num(document.getElementById('fd-bags')?.value, 0));
    const bagKg = Math.max(1, C.num(document.getElementById('fd-bag-kg')?.value, 30));
    const pricePerBag = Math.max(0, C.round2(C.num(document.getElementById('fd-price-bag')?.value, 0)));
    const minAlertKg = Math.max(0, C.num(document.getElementById('fd-min-alert')?.value, 300));
    const supplier = (document.getElementById('fd-supplier')?.value || '').trim() || 'ร้านอาหารสัตว์';
    const wallet = document.getElementById('fd-wallet')?.value || 'shopCash';
    const dueDate = document.getElementById('fd-due')?.value || C.formatLocalYMD(Date.now() + 15 * 86400000);

    if (!name || bags <= 0) {
      return C.toast('กรุณากรอกชื่อสูตรอาหารและจำนวนกระสอบที่รับเข้าครับ', 'warn');
    }

    isFarmBusy = true;
    try {
      const addKg = C.round2(bags * bagKg);
      const totalCost = C.round2(bags * pricePerBag);
      const addCostPerKg = C.round2(pricePerBag / bagKg);

      const existing = getFeedList().find(f => f.name.toLowerCase() === name.toLowerCase());
      const id = existing ? existing.id : ('feed_' + Date.now().toString(36));

      await C.eggRef.child(`farm/feedStock/${id}`).transaction(cur => {
        const prev = cur && typeof cur === 'object' ? cur : { id, name, bagKg, stockKg: 0, costPerKg: addCostPerKg, minAlertKg };
        const prevKg = Math.max(0, C.num(prev.stockKg, 0));
        const prevCost = Math.max(0, C.num(prev.costPerKg, addCostPerKg));
        const nextKg = C.round2(prevKg + addKg);
        const weightedCost = nextKg > 0 && pricePerBag > 0
          ? C.round2(((prevKg * prevCost) + (addKg * addCostPerKg)) / nextKg)
          : (prevCost || addCostPerKg);
        return {
          id,
          name,
          bagKg,
          stockKg: nextKg,
          costPerKg: weightedCost,
          minAlertKg: minAlertKg || prev.minAlertKg || 300,
          updatedAt: Date.now()
        };
      });

      if (totalCost > 0) {
        const invCode = C.genCode('FEED');
        if (wallet === 'ap_credit') {
          await C.safePush('_accounting/payables', {
            supplierName: supplier,
            invoiceNo: invCode,
            category: 'อาหารไก่ไข่',
            totalAmount: totalCost,
            paidAmount: 0,
            dueDate,
            status: 'unpaid',
            note: `${name} ×${bags} กระสอบ (${addKg} กก.)`,
            createdAt: Date.now()
          });
        }
        await C.postLedger({
          type: 'expense',
          costCenter: 'farm',
          category: 'ซื้ออาหารไก่ไข่',
          vatCategory: 'none',
          wallet,
          amount: totalCost,
          refType: 'feed_purchase',
          refId: invCode,
          note: `${supplier}: ${name} ×${bags} กระสอบ (${addKg} กก.)`
        });
      }

      C.toast(`✅ รับเข้าอาหาร "${name}" +${bags} กระสอบ (${addKg} กก.) เรียบร้อย`, 'success');
      renderFarm();
    } catch (err) {
      C.toast('❌ รับเข้าอาหารไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isFarmBusy = false;
    }
  }

  // ================= 4. Health, Vaccines & GAP Biosecurity =================
  async function submitHealthOrGAPLog() {
    if (isFarmBusy) return;
    const houseId = document.getElementById('hl-house')?.value || 'ALL';
    const type = document.getElementById('hl-type')?.value || 'vaccine';
    const title = (document.getElementById('hl-title')?.value || '').trim();
    const date = document.getElementById('hl-date')?.value || C.formatLocalYMD();
    const nextDueDate = document.getElementById('hl-next')?.value || '';
    const cost = isOwnerOrFinance() ? Math.max(0, C.round2(C.num(document.getElementById('hl-cost')?.value, 0))) : 0;
    const wallet = document.getElementById('hl-wallet')?.value || 'shopCash';
    const note = (document.getElementById('hl-note')?.value || '').trim();

    if (!title) return C.toast('กรุณากรอกรายละเอียดวัคซีน/ยา/บันทึก GAP ครับ', 'warn');

    isFarmBusy = true;
    try {
      const h = houseId !== 'ALL' && getFarm().houses ? getFarm().houses[houseId] : null;
      const houseName = h ? h.name : 'ทุกโรงเรือน / ภาพรวมฟาร์ม';
      const pushed = await C.safePush('farm/healthLogs', {
        houseId,
        houseName,
        type,
        title,
        date,
        nextDueDate,
        cost,
        note,
        actor: (C.state.currentStaff && C.state.currentStaff.name) || C.state.currentRole || 'owner',
        createdAt: Date.now()
      });

      if (cost > 0) {
        await C.postLedger({
          type: 'expense',
          costCenter: 'farm',
          category: 'ค่ายา / วัคซีน / น้ำยาฆ่าเชื้อ',
          vatCategory: 'none',
          wallet,
          amount: cost,
          refType: 'health',
          refId: pushed.key,
          houseId: houseId === 'ALL' ? '' : houseId,
          note: `${houseName}: ${title}`
        });
      }

      C.toast('✅ บันทึกประวัติสุขภาพ / GAP เรียบร้อยแล้ว', 'success');
      renderFarm();
    } catch (err) {
      C.toast('❌ บันทึกไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isFarmBusy = false;
    }
  }

  // ================= 5. By-Products (ขี้ไก่ & ไก่ปลดระวาง) =================
  async function submitManureAction(mode) {
    if (isFarmBusy) return;
    if (mode === 'collect') {
      const bags = Math.max(0, Math.round(C.num(document.getElementById('mn-collect-bags')?.value, 0)));
      if (bags <= 0) return C.toast('ระบุจำนวนกระสอบขี้ไก่ที่ตักเก็บครับ', 'warn');
      isFarmBusy = true;
      try {
        await C.eggRef.child('farm/byProducts/manureStockBags').transaction(cur => Math.round(C.num(cur, 0) + bags));
        C.toast(`✅ เพิ่มสต็อกขี้ไก่ +${bags} กระสอบแล้ว`, 'success');
        renderFarm();
      } finally { isFarmBusy = false; }
      return;
    }

    if (!isOwnerOrFinance()) return C.toast('🔒 เฉพาะเจ้าของฟาร์มเท่านั้นที่ขายขี้ไก่ลงบัญชีได้', 'warn');
    const buyer = (document.getElementById('mn-buyer')?.value || '').trim() || 'ชาวสวน/ลูกค้าทั่วไป';
    const bags = Math.max(0, Math.round(C.num(document.getElementById('mn-sell-bags')?.value, 0)));
    const priceBag = Math.max(0, C.round2(C.num(document.getElementById('mn-price-bag')?.value, 0)));
    const wallet = document.getElementById('mn-wallet')?.value || 'shopCash';
    if (bags <= 0 || priceBag <= 0) return C.toast('กรุณากรอกจำนวนกระสอบและราคาต่อกระสอบครับ', 'warn');

    isFarmBusy = true;
    try {
      const total = C.round2(bags * priceBag);
      await C.eggRef.child('farm/byProducts/manureStockBags').transaction(cur => Math.max(0, Math.round(C.num(cur, 0) - bags)));
      await C.safePush('farm/byProducts/manureSales', {
        date: C.formatLocalYMD(),
        buyer,
        bags,
        pricePerBag: priceBag,
        total,
        wallet,
        createdAt: Date.now()
      });
      await C.postLedger({
        type: 'income',
        costCenter: 'farm',
        category: 'ขายมูลไก่ (ขี้ไก่แห้ง)',
        vatCategory: 'exempt',
        wallet,
        amount: total,
        refType: 'manure',
        note: `ขายขี้ไก่ให้ ${buyer} (${bags} กระสอบ × ${priceBag} บ.)`
      });
      C.toast(`✅ ขายขี้ไก่ ${bags} กระสอบ (${C.fmtMoney(total)} บ.) ลงบัญชีแล้ว`, 'success');
      renderFarm();
    } catch (err) {
      C.toast('❌ ขายขี้ไก่ไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isFarmBusy = false;
    }
  }

  // ================= Main Renderer =================
  function renderFarm(containerId) {
    if (containerId) mountId = containerId;
    const root = mountId ? document.getElementById(mountId) : null;
    if (!root) return;

    if (C.state.config && C.state.config.bizMode === 'retail_only') {
      root.innerHTML = `
        <div class="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3 shadow-sm">
          <div class="text-4xl">🏪</div>
          <h3 class="font-extrabold text-base text-slate-900">ขณะนี้เปิดใช้งานโหมด "ร้านขายไข่อย่างเดียว"</h3>
          <p class="text-xs text-slate-500">เมนูบริหารโรงเรือนและเล้าไก่ถูกซ่อนไว้เพื่อให้หน้าจอกระชับ หากคุณมีฟาร์มเลี้ยงเอง สามารถสลับเป็นโหมด "ฟาร์ม + หน้าร้าน" ได้ในแท็บตั้งค่าร้านครับ</p>
        </div>
      `;
      return;
    }

    const houses = getHousesList();
    const activeHouses = houses.filter(h => h.status === 'laying' || h.status === 'growing');
    const feeds = getFeedList();
    const healths = getHealthList();
    const logs = getAllDailyLogs();
    const showFinance = isOwnerOrFinance();

    const lowFeeds = feeds.filter(f => C.num(f.stockKg) <= C.num(f.minAlertKg, 300)).length;
    const dueVaccines = healths.filter(x => x.nextDueDate && C.daysBetween(C.formatLocalYMD(), x.nextDueDate) <= 7).length;

    const subTabs = [
      ['daily',      '🥚 จดเก็บไข่ & ให้อาหาร'],
      ['houses',     `🏠 โรงเรือน & รุ่นไก่ (${houses.length})`],
      ['feed',       `🌾 คลังอาหารไก่ ${lowFeeds > 0 ? `(⚠️${lowFeeds})` : ''}`],
      ['health',     `💉 วัคซีน / GAP ${dueVaccines > 0 ? `(⏰${dueVaccines})` : ''}`],
      ['byproducts', '♻️ ขี้ไก่ & ไก่ปลดระวาง']
    ];

    let bodyHtml = '';

    if (activeSubTab === 'daily') {
      const freshGrades = getFreshEggGrades();
      const todayStr = C.formatLocalYMD();
      const todayLogs = logs.filter(l => l.date === todayStr);
      const todayTotalEggs = todayLogs.reduce((s, l) => s + C.num(l.totalGoodEggs), 0);
      const totalActiveHens = activeHouses.reduce((s, h) => s + C.num(h.currentHens), 0);
      const todayHenDay = totalActiveHens > 0 ? C.round2((todayTotalEggs / totalActiveHens) * 100) : 0;

      bodyHtml = `
        <div class="space-y-4">
          <!-- KPI Strip -->
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div class="bg-white rounded-2xl border p-3.5 shadow-sm"><div class="text-[11px] text-slate-500">แม่ไก่ยืนกรงทั้งหมด</div><div class="text-xl font-extrabold text-slate-900">${C.fmtInt(totalActiveHens)} ตัว</div></div>
            <div class="bg-white rounded-2xl border p-3.5 shadow-sm"><div class="text-[11px] text-slate-500">เก็บไข่ได้วันนี้</div><div class="text-xl font-extrabold text-amber-600">${C.esc(C.eggsToDisplay(todayTotalEggs).text)}</div></div>
            <div class="bg-white rounded-2xl border p-3.5 shadow-sm"><div class="text-[11px] text-slate-500">% การให้ไข่วันนี้ (Hen-Day)</div><div class="text-xl font-extrabold ${todayHenDay >= 80 ? 'text-emerald-600' : 'text-amber-600'}">${todayHenDay}%</div></div>
            <div class="bg-white rounded-2xl border p-3.5 shadow-sm"><div class="text-[11px] text-slate-500">สต็อกอาหารคงเหลือ</div><div class="text-xl font-extrabold ${lowFeeds > 0 ? 'text-rose-600' : 'text-teal-700'}">${C.fmtMoney(feeds.reduce((s, f) => s + C.num(f.stockKg), 0))} กก.</div></div>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <!-- Daily Input Form -->
            <div class="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
              <h3 class="font-extrabold text-sm text-slate-900">📝 บันทึกเก็บไข่, ไก่ตาย, ให้อาหาร & สภาพโรงเรือนประจำวัน</h3>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <label class="block font-bold text-slate-600 mb-1">โรงเรือน *</label>
                  <select id="dl-house" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                    ${activeHouses.map(h => `<option value="${C.esc(h.id)}">${C.esc(h.name)} (${C.fmtInt(h.currentHens)} ตัว)</option>`).join('') || '<option value="">-- เพิ่มโรงเรือนก่อน --</option>'}
                  </select>
                </div>
                <div>
                  <label class="block font-bold text-slate-600 mb-1">วันที่</label>
                  <input id="dl-date" type="date" value="${todayStr}" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                </div>
                <div>
                  <label class="block font-bold text-slate-600 mb-1">รอบการเก็บ</label>
                  <select id="dl-round" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                    <option value="full">☀️ รวมทั้งวัน</option>
                    <option value="morning">🌅 รอบเช้า</option>
                    <option value="afternoon">🌇 รอบบ่าย</option>
                  </select>
                </div>
              </div>

              <!-- Egg Counts by Grade -->
              <div class="bg-amber-50/70 border border-amber-200 rounded-2xl p-3 space-y-2">
                <div class="text-xs font-extrabold text-amber-950">🥚 จำนวนไข่ที่เก็บได้แยกเบอร์ (กรอกเป็นจำนวน "ฟอง")</div>
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  ${freshGrades.map(g => `
                    <div class="bg-white border border-amber-200 rounded-xl p-2">
                      <label class="block text-[10px] font-bold text-slate-600 truncate">${C.esc(g.name)}</label>
                      <input type="number" min="0" value="0" data-collect-grade="${C.esc(g.id)}" class="w-full mt-1 px-2 py-1 border rounded-lg font-extrabold text-amber-700 text-center">
                    </div>
                  `).join('')}
                </div>
              </div>

              <!-- Mortality, Feed, Environment -->
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div><label class="block font-bold text-rose-700 mb-1">💔 ไก่ตาย (ตัว)</label><input id="dl-mort" type="number" min="0" value="0" class="w-full px-3 py-2 border rounded-xl bg-rose-50/50 font-bold"></div>
                <div><label class="block font-bold text-slate-600 mb-1">คัดทิ้ง (ตัว)</label><input id="dl-cull" type="number" min="0" value="0" class="w-full px-3 py-2 border rounded-xl bg-slate-50"></div>
                <div><label class="block font-bold text-rose-600 mb-1">🥚 แตกทิ้งในเล้า (ฟอง)</label><input id="dl-broken" type="number" min="0" value="0" class="w-full px-3 py-2 border rounded-xl bg-slate-50"></div>
                <div><label class="block font-bold text-sky-700 mb-1">💧 กินน้ำ (ลิตร)</label><input id="dl-water" type="number" step="0.5" min="0" value="0" class="w-full px-3 py-2 border rounded-xl bg-sky-50/40"></div>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div class="col-span-2">
                  <label class="block font-bold text-slate-600 mb-1">🌾 สูตรอาหารที่ให้</label>
                  <select id="dl-feed-id" class="w-full px-3 py-2 border rounded-xl bg-white font-bold">
                    <option value="">-- ไม่ตัดอาหารรอบนี้ --</option>
                    ${feeds.map(f => `<option value="${C.esc(f.id)}">${C.esc(f.name)} (เหลือ ${C.fmtMoney(f.stockKg)} กก.)</option>`).join('')}
                  </select>
                </div>
                <div><label class="block font-bold text-slate-600 mb-1">อาหารที่ใช้ (กก.)</label><input id="dl-feed-kg" type="number" step="0.5" min="0" value="0" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold"></div>
                <div><label class="block font-bold text-slate-600 mb-1">🌡️ อุณหภูมิ (°C)</label><input id="dl-temp" type="number" step="0.5" placeholder="30" class="w-full px-3 py-2 border rounded-xl bg-slate-50"></div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs items-center">
                <input id="dl-light" type="number" step="0.5" placeholder="💡 เปิดไฟ (ชม./วัน)" class="px-3 py-2 border rounded-xl bg-slate-50">
                <input id="dl-note" type="text" placeholder="📝 อาการไก่/หมายเหตุ" class="sm:col-span-2 px-3 py-2 border rounded-xl bg-slate-50">
              </div>

              <label class="flex items-center gap-2 text-xs font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2.5 rounded-2xl cursor-pointer">
                <input id="dl-sync-stock" type="checkbox" checked class="w-4 h-4 accent-emerald-600">
                โอนยอดไข่ดีเข้าสต็อกหน้าร้าน + สร้างล็อต FIFO ประจำวันนี้ทันที
              </label>

              <button type="button" onclick="EggFarm.submitDailyLog()" class="w-full bg-gradient-to-r from-amber-500 to-orange-600 text-white py-3 rounded-2xl font-extrabold text-sm shadow">
                ✅ บันทึกข้อมูลเล้าประจำวัน
              </button>
            </div>

            <!-- Recent Daily Logs -->
            <div class="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
              <h3 class="font-extrabold text-sm text-slate-900">📊 ประวัติเก็บไข่ล่าสุด (${logs.length} รายการ)</h3>
              <div class="space-y-2 max-h-[540px] overflow-y-auto">
                ${logs.length === 0
                  ? `<div class="text-center text-xs text-slate-400 py-8">ยังไม่มีบันทึกประจำวัน</div>`
                  : logs.slice(0, 20).map(l => `
                    <div class="border rounded-2xl p-3 text-xs bg-slate-50 space-y-1.5">
                      <div class="flex justify-between items-center gap-2">
                        <span class="font-extrabold text-slate-900">${C.esc(l.houseName)} • ${C.esc(l.date)}</span>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold ${C.num(l.henDayPct) >= 80 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'}">${C.num(l.henDayPct)}%</span>
                      </div>
                      <div class="text-slate-600 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                        <span>🥚 ดี: <strong class="text-amber-700">${C.esc(C.eggsToDisplay(l.totalGoodEggs).text)}</strong></span>
                        <span>🌾 อาหาร: <strong>${C.fmtMoney(l.feedKg)} กก.</strong> (${C.num(l.feedPerHenG)} ก./ตัว)</span>
                        ${C.num(l.mortality) > 0 ? `<span class="text-rose-600 font-bold">💔 ตาย ${l.mortality}</span>` : ''}
                        ${showFinance && C.num(l.feedCostPerTray) > 0 ? `<span class="text-teal-700 font-bold">💰 ค่าอาหาร ${C.fmtMoney(l.feedCostPerTray)} บ./แผง</span>` : ''}
                      </div>
                      <div class="flex justify-between items-center pt-1">
                        <span class="text-[10px] text-slate-400">บันทึกโดย: ${C.esc(l.actor || '-')}</span>
                        ${l.syncedToStock
                          ? `<span class="text-[10px] font-bold text-emerald-700">✅ เข้าสต็อกหน้าร้านแล้ว</span>`
                          : `<button type="button" onclick="EggFarm.syncLogNow('${C.esc(l.ym)}','${C.esc(l.key)}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold">📤 โอนเข้าคลังเดี๋ยวนี้</button>`}
                      </div>
                    </div>
                  `).join('')}
              </div>
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'houses') {
      bodyHtml = `
        <div class="space-y-4">
          ${showFinance ? `
            <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
              <h3 class="font-extrabold text-sm text-slate-900">🏠 เพิ่ม / แก้ไขโรงเรือน & รุ่นไก่สาว (Flock Setup)</h3>
              <input id="fm-h-edit-id" type="hidden" value="">
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <input id="fm-h-name" type="text" placeholder="ชื่อโรงเรือน เช่น เล้า 3 *" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                <input id="fm-h-breed" type="text" value="Hy-Line Brown" placeholder="สายพันธุ์" class="px-3 py-2 border rounded-xl bg-slate-50">
                <div><label class="block text-[10px] text-slate-500">วันที่ลงไก่</label><input id="fm-h-start" type="date" value="${C.formatLocalYMD()}" class="w-full px-2.5 py-1.5 border rounded-xl bg-slate-50 font-bold"></div>
                <div><label class="block text-[10px] text-slate-500">อายุตอนลง (สัปดาห์)</label><input id="fm-h-age" type="number" value="16" class="w-full px-2.5 py-1.5 border rounded-xl bg-slate-50"></div>
                <div><label class="block text-[10px] text-slate-500">จำนวนไก่ตั้งต้น (ตัว) *</label><input id="fm-h-hens" type="number" value="500" class="w-full px-2.5 py-1.5 border rounded-xl bg-slate-50 font-bold"></div>
                <div><label class="block text-[10px] text-slate-500">ทุนซื้อไก่สาวรวม (บ.)</label><input id="fm-h-cost" type="number" value="105000" class="w-full px-2.5 py-1.5 border rounded-xl bg-slate-50 font-bold text-rose-700"></div>
                <div><label class="block text-[10px] text-slate-500">คาดขายไก่ปลดได้ (บ.)</label><input id="fm-h-salvage" type="number" value="22500" class="w-full px-2.5 py-1.5 border rounded-xl bg-slate-50"></div>
                <div><label class="block text-[10px] text-slate-500">อายุให้ไข่ (วัน)</label><input id="fm-h-days" type="number" value="450" class="w-full px-2.5 py-1.5 border rounded-xl bg-slate-50"></div>
                <select id="fm-h-status" class="px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="laying">🥚 กำลังให้ไข่</option>
                  <option value="growing">🐥 ไก่รุ่น (รอไข่)</option>
                  <option value="resting">🧼 พักเล้า / ล้างฆ่าเชื้อ</option>
                </select>
                <div><label class="block text-[10px] text-slate-500">นัดจองไก่สาวรุ่นถัดไป</label><input id="fm-h-replace" type="date" class="w-full px-2.5 py-1.5 border rounded-xl bg-slate-50"></div>
                <select id="fm-h-pay-wallet" class="col-span-2 px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="none">ไม่หักกระเป๋าเงินตอนนี้ (ไก่รุ่นเดิมที่มีอยู่แล้ว)</option>
                  <option value="bankTransfer">📱 หักเงินโอนธนาคาร (ซื้อไก่สาวรุ่นใหม่)</option>
                  <option value="shopCash">💵 หักเงินสด</option>
                  <option value="ap_credit">📑 ลงเจ้าหนี้เครดิต (AP)</option>
                </select>
              </div>
              <button type="button" onclick="EggFarm.saveHouseForm()" class="px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs shadow">💾 บันทึกโรงเรือน</button>
            </div>
          ` : ''}

          <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            ${houses.map(h => {
              const ageW = calcFlockAgeWeeks(h);
              const mortPct = C.num(h.initialHens) > 0 ? C.round2(((C.num(h.initialHens) - C.num(h.currentHens)) / C.num(h.initialHens)) * 100) : 0;
              const asset = (C.state.accounting && C.state.accounting.flockAssets && C.state.accounting.flockAssets[h.id]) || {};
              const stMap = {
                laying: ['bg-emerald-100 text-emerald-800', '🥚 กำลังให้ไข่'],
                growing: ['bg-sky-100 text-sky-800', '🐥 ไก่รุ่น'],
                resting: ['bg-amber-100 text-amber-900', `🧼 พักเล้า${h.restingUntil ? ' ถึง ' + h.restingUntil : ''}`]
              };
              const [cls, lbl] = stMap[h.status] || stMap.laying;
              return `
                <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5 text-xs">
                  <div class="flex justify-between items-start gap-2">
                    <div>
                      <h4 class="font-extrabold text-sm text-slate-900">${C.esc(h.name)}</h4>
                      <div class="text-[11px] text-slate-500">${C.esc(h.breed || '-')} • อายุ ~${ageW} สัปดาห์</div>
                    </div>
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold ${cls}">${lbl}</span>
                  </div>
                  <div class="bg-slate-50 rounded-2xl p-3 space-y-1 text-[11px] text-slate-700">
                    <div class="flex justify-between"><span>แม่ไก่คงเหลือ / ตั้งต้น:</span><strong>${C.fmtInt(h.currentHens)} / ${C.fmtInt(h.initialHens)} ตัว</strong></div>
                    <div class="flex justify-between"><span>สูญเสียสะสม:</span><strong class="${mortPct > 5 ? 'text-rose-600' : 'text-slate-700'}">${mortPct}%</strong></div>
                    ${showFinance ? `<div class="flex justify-between"><span>ค่าตัดจำหน่ายแม่ไก่/วัน:</span><strong class="text-amber-700">${C.fmtMoney(asset.dailyAmortization || 0)} บ./วัน</strong></div>` : ''}
                    ${h.replacementDate ? `<div class="flex justify-between text-indigo-700 font-bold"><span>📅 นัดจองไก่ทดแทน:</span><span>${C.esc(h.replacementDate)}</span></div>` : ''}
                  </div>
                  ${showFinance ? `
                    <div class="flex gap-1.5 pt-1">
                      <button type="button" onclick="EggFarm.setHouseDowntime('${C.esc(h.id)}')" class="flex-1 py-2 rounded-xl bg-amber-100 text-amber-950 font-bold text-[11px]">🧼 พักเล้า</button>
                      ${C.num(h.currentHens) > 0 ? `<button type="button" onclick="EggFarm.retireFlockAndSell('${C.esc(h.id)}')" class="flex-1 py-2 rounded-xl bg-rose-600 text-white font-bold text-[11px]">🐔 ปลดระวางขาย</button>` : ''}
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('') || '<div class="col-span-full bg-white rounded-3xl p-8 text-center text-xs text-slate-400 border">ยังไม่มีข้อมูลโรงเรือน</div>'}
          </div>
        </div>
      `;
    } else if (activeSubTab === 'feed') {
      bodyHtml = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          ${showFinance ? `
            <div class="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
              <h3 class="font-extrabold text-sm text-slate-900">🌾 รับซื้ออาหารไก่เข้าคลัง (คำนวณต้นทุนเฉลี่ยอัตโนมัติ)</h3>
              <div class="grid grid-cols-2 gap-2.5 text-xs">
                <input id="fd-name" type="text" placeholder="สูตรอาหาร เช่น เบอร์ 924 *" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                <div><label class="block text-[10px] text-slate-500">จำนวน (กระสอบ) *</label><input id="fd-bags" type="number" step="0.5" min="1" value="30" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold"></div>
                <div><label class="block text-[10px] text-slate-500">กก./กระสอบ</label><input id="fd-bag-kg" type="number" value="30" class="w-full px-3 py-2 border rounded-xl bg-slate-50"></div>
                <div><label class="block text-[10px] text-slate-500">ราคา/กระสอบ (บ.)</label><input id="fd-price-bag" type="number" step="1" value="495" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold text-rose-700"></div>
                <div><label class="block text-[10px] text-slate-500">เตือนเมื่อต่ำกว่า (กก.)</label><input id="fd-min-alert" type="number" value="300" class="w-full px-3 py-2 border rounded-xl bg-slate-50"></div>
                <input id="fd-supplier" type="text" placeholder="ร้าน/โรงงานอาหารสัตว์" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50">
                <select id="fd-wallet" class="px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="shopCash">💵 จ่ายเงินสด</option>
                  <option value="bankTransfer">📱 โอนจ่าย</option>
                  <option value="ap_credit">📑 เครดิตเจ้าหนี้ (AP)</option>
                </select>
                <input id="fd-due" type="date" value="${C.formatLocalYMD(Date.now() + 15 * 86400000)}" class="px-3 py-2 border rounded-xl bg-slate-50">
              </div>
              <button type="button" onclick="EggFarm.restockOrAddFeed()" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl font-extrabold text-xs shadow">✅ รับอาหารเข้าคลัง</button>
            </div>
          ` : ''}

          <div class="${showFinance ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-slate-900">📦 สต็อกอาหารไก่คงเหลือ (${feeds.length} สูตร)</h3>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              ${feeds.map(f => {
                const isLow = C.num(f.stockKg) <= C.num(f.minAlertKg, 300);
                const bagsLeft = C.num(f.bagKg) > 0 ? C.round2(C.num(f.stockKg) / C.num(f.bagKg)) : 0;
                return `
                  <div class="border rounded-2xl p-3.5 text-xs space-y-1.5 ${isLow ? 'border-rose-400 bg-rose-50/40' : 'bg-slate-50'}">
                    <div class="flex justify-between items-center">
                      <span class="font-extrabold text-slate-900">${C.esc(f.name)}</span>
                      ${isLow ? `<span class="bg-rose-600 text-white px-2 py-0.5 rounded-full text-[10px] font-bold">⚠️ ใกล้หมด</span>` : `<span class="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-[10px] font-bold">ปกติ</span>`}
                    </div>
                    <div class="text-xl font-extrabold ${isLow ? 'text-rose-700' : 'text-teal-700'}">${C.fmtMoney(f.stockKg)} กก. <span class="text-xs font-bold text-slate-500">(~${bagsLeft} กระสอบ)</span></div>
                    ${showFinance ? `<div class="text-[11px] text-slate-500">ต้นทุนเฉลี่ย: <strong>${C.fmtMoney(f.costPerKg)} บ./กก.</strong> • มูลค่าสต็อก ${C.fmtMoney(C.num(f.stockKg) * C.num(f.costPerKg))} บ.</div>` : ''}
                  </div>
                `;
              }).join('') || '<div class="col-span-full text-center text-xs text-slate-400 py-8">ยังไม่มีสต็อกอาหารสัตว์</div>'}
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'health') {
      bodyHtml = `
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div class="lg:col-span-5 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-slate-900">💉 บันทึกวัคซีน, วิตามิน, ฆ่าเชื้อ & ชีวความปลอดภัย GAP</h3>
            <div class="space-y-2.5 text-xs">
              <div class="grid grid-cols-2 gap-2">
                <select id="hl-house" class="px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="ALL">🏡 ทุกโรงเรือน / ทั้งฟาร์ม</option>
                  ${houses.map(h => `<option value="${C.esc(h.id)}">${C.esc(h.name)}</option>`).join('')}
                </select>
                <select id="hl-type" class="px-3 py-2 border rounded-xl bg-white font-bold">
                  <option value="vaccine">💉 วัคซีน</option>
                  <option value="medicine">💊 ยา / วิตามินละลายน้ำ</option>
                  <option value="biosecurity">🛡️ พ่นยาฆ่าเชื้อ / GAP</option>
                  <option value="visitor">🚚 บันทึกรถ-บุคคลเข้าฟาร์ม</option>
                </select>
              </div>
              <input id="hl-title" type="text" placeholder="รายละเอียด เช่น วัคซีนนิวคาสเซิล+หลอดลม / รถส่งอาหารพ่นยา *" class="w-full px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              <div class="grid grid-cols-2 gap-2">
                <div><label class="block text-[10px] text-slate-500">วันที่ดำเนินการ</label><input id="hl-date" type="date" value="${C.formatLocalYMD()}" class="w-full px-3 py-1.5 border rounded-xl bg-slate-50 font-bold"></div>
                <div><label class="block text-[10px] text-slate-500">นัดทำซ้ำ / เตือนล่วงหน้า</label><input id="hl-next" type="date" class="w-full px-3 py-1.5 border rounded-xl bg-slate-50"></div>
              </div>
              ${showFinance ? `
                <div class="grid grid-cols-2 gap-2">
                  <input id="hl-cost" type="number" min="0" placeholder="ค่าใช้จ่าย (บาท)" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold text-rose-700">
                  <select id="hl-wallet" class="px-3 py-2 border rounded-xl bg-white font-bold">
                    <option value="shopCash">💵 เงินสด</option>
                    <option value="bankTransfer">📱 โอน</option>
                  </select>
                </div>
              ` : ''}
              <input id="hl-note" type="text" placeholder="หมายเหตุ / ชื่อสัตวแพทย์ / ทะเบียนรถ" class="w-full px-3 py-2 border rounded-xl bg-slate-50">
              <button type="button" onclick="EggFarm.submitHealthOrGAPLog()" class="w-full bg-teal-600 hover:bg-teal-700 text-white py-2.5 rounded-xl font-extrabold shadow">✅ บันทึกข้อมูลสุขภาพ / GAP</button>
            </div>
          </div>

          <div class="lg:col-span-7 bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5">
            <h3 class="font-extrabold text-sm text-slate-900">📋 ทะเบียนวัคซีน & GAP ล่าสุด (${healths.length})</h3>
            <div class="space-y-2 max-h-[480px] overflow-y-auto">
              ${healths.slice(0, 25).map(x => {
                const daysToDue = x.nextDueDate ? C.daysBetween(C.formatLocalYMD(), x.nextDueDate) : 999;
                const dueBadge = x.nextDueDate
                  ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${daysToDue <= 0 ? 'bg-rose-600 text-white' : (daysToDue <= 7 ? 'bg-amber-300 text-slate-950' : 'bg-slate-200 text-slate-700')}">⏰ นัดถัดไป: ${C.esc(x.nextDueDate)}</span>`
                  : '';
                return `
                  <div class="bg-slate-50 border rounded-2xl p-3 text-xs space-y-1">
                    <div class="flex flex-wrap justify-between items-center gap-1">
                      <span class="font-extrabold text-slate-900">${C.esc(x.title)}</span>
                      ${dueBadge}
                    </div>
                    <div class="text-[11px] text-slate-500">${C.esc(x.houseName)} • วันที่ ${C.esc(x.date)}${showFinance && C.num(x.cost) > 0 ? ` • ค่าใช้จ่าย ${C.fmtMoney(x.cost)} บ.` : ''}</div>
                    ${x.note ? `<div class="text-[11px] text-slate-600">📝 ${C.esc(x.note)}</div>` : ''}
                  </div>
                `;
              }).join('') || '<div class="text-center text-xs text-slate-400 py-8">ยังไม่มีบันทึกวัคซีน/GAP</div>'}
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'byproducts') {
      const bp = getFarm().byProducts || {};
      const manureBags = C.num(bp.manureStockBags, 0);
      const manureSales = Object.values(bp.manureSales || {}).sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
      const spentSales = Object.values(bp.spentHens || {}).sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
      bodyHtml = `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div class="flex justify-between items-center">
              <h3 class="font-extrabold text-sm text-slate-900">♻️ คลัง & ขายมูลไก่ (ขี้ไก่แห้ง — ยกเว้น VAT)</h3>
              <span class="bg-amber-100 text-amber-950 px-3 py-1 rounded-full text-xs font-extrabold">คงเหลือ: ${C.fmtInt(manureBags)} กระสอบ</span>
            </div>
            <div class="flex gap-2 text-xs bg-slate-50 p-3 rounded-2xl border">
              <input id="mn-collect-bags" type="number" min="1" placeholder="จำนวนกระสอบที่ตักเก็บได้" class="flex-1 px-3 py-2 border rounded-xl bg-white font-bold">
              <button type="button" onclick="EggFarm.submitManureAction('collect')" class="px-4 py-2 rounded-xl bg-slate-900 text-amber-300 font-extrabold">+ เก็บเข้าคลัง</button>
            </div>
            ${showFinance ? `
              <div class="space-y-2 text-xs pt-2 border-t">
                <div class="font-bold text-emerald-800">💰 บันทึกขายขี้ไก่ (โอนรายได้เข้าบัญชีฟาร์มอัตโนมัติ)</div>
                <div class="grid grid-cols-2 gap-2">
                  <input id="mn-buyer" type="text" placeholder="ชื่อผู้ซื้อ / ชาวสวน" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50">
                  <input id="mn-sell-bags" type="number" min="1" placeholder="จำนวน (กระสอบ)" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
                  <input id="mn-price-bag" type="number" min="1" value="35" placeholder="ราคา/กระสอบ (บ.)" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold text-emerald-700">
                  <select id="mn-wallet" class="col-span-2 px-3 py-2 border rounded-xl bg-white font-bold">
                    <option value="shopCash">💵 รับเงินสด</option>
                    <option value="bankTransfer">📱 รับโอนธนาคาร</option>
                  </select>
                </div>
                <button type="button" onclick="EggFarm.submitManureAction('sell')" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl font-extrabold shadow">✅ บันทึกขายขี้ไก่</button>
              </div>
            ` : ''}
          </div>

          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <h3 class="font-extrabold text-sm text-slate-900">🐔 ประวัติรายได้เสริมจากฟาร์ม (ขี้ไก่ & ไก่ปลดระวาง)</h3>
            <div class="space-y-2 max-h-80 overflow-y-auto text-xs">
              ${spentSales.map(s => `
                <div class="bg-amber-50/60 border border-amber-200 rounded-2xl p-3 flex justify-between items-center">
                  <div><div class="font-extrabold text-amber-950">🐔 ขายไก่ปลด: ${C.esc(s.houseName)} (${C.fmtInt(s.hensSold)} ตัว)</div><div class="text-[10px] text-slate-500">${C.esc(s.date)} • ${C.esc(s.buyer)}</div></div>
                  ${showFinance ? `<strong class="text-emerald-700">+${C.fmtMoney(s.amount)} ฿</strong>` : ''}
                </div>
              `).join('')}
              ${manureSales.slice(0, 15).map(m => `
                <div class="bg-slate-50 border rounded-2xl p-3 flex justify-between items-center">
                  <div><div class="font-bold text-slate-800">♻️ ขี้ไก่ ${C.fmtInt(m.bags)} กระสอบ • ${C.esc(m.buyer)}</div><div class="text-[10px] text-slate-400">${C.esc(m.date)}</div></div>
                  ${showFinance ? `<strong class="text-emerald-700">+${C.fmtMoney(m.total)} ฿</strong>` : ''}
                </div>
              `).join('')}
              ${(spentSales.length === 0 && manureSales.length === 0) ? '<div class="text-center text-slate-400 py-8">ยังไม่มีรายการขายผลพลอยได้</div>' : ''}
            </div>
          </div>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="space-y-4">
        <div class="flex gap-1.5 overflow-x-auto pb-1">
          ${subTabs.map(([id, label]) => `
            <button type="button" onclick="EggFarm.setSubTab('${id}')" class="px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition ${activeSubTab === id ? 'bg-slate-900 text-amber-300 shadow' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'}">${label}</button>
          `).join('')}
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  global.EggFarm = {
    renderFarm,
    setSubTab,
    saveHouseForm,
    setHouseDowntime,
    retireFlockAndSell,
    submitDailyLog,
    syncLogNow,
    restockOrAddFeed,
    submitHealthOrGAPLog,
    submitManureAction,
    getAllDailyLogs
  };
})(window);