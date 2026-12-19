/* ============================================================================
 * SAPSONG HUB — Egg Farm Staff Attendance, Advances & Payroll Module (v1.0)
 * File: egg-modules/egg-hr.js
 * Features: Employee Master (RBAC + Cost Center), Multi-Location GPS Geofence,
 *           Daily Board & Absence Check, Leave/Missed-Punch/OT Approval,
 *           Cash Advances, Piecework/Driver Comm, Payroll -> Auto-Accounting
 * Depends on: egg-modules/egg-core.js
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.EggHR) return;

  const C = global.EggCore;
  if (!C) {
    console.error('[EggHR] EggCore must be loaded before egg-hr.js');
    return;
  }

  let mountId = '';
  let activeSubTab = 'daily'; // 'daily' | 'requests' | 'advances' | 'payroll' | 'employees'
  let selectedDate = C.formatLocalYMD();
  let isHRBusy = false;

  // Payroll period state
  let payPreset = 'full_month'; // 'full_month' | 'half_1' | 'half_2' | 'weekly'
  let payYM = C.formatLocalYM();
  let payStart = `${payYM}-01`;
  let payEnd = getMonthEndYMD(payYM);

  // ================= Helpers =================
  function getMonthEndYMD(ym) {
    const [y, m] = String(ym || C.formatLocalYM()).split('-').map(Number);
    if (!y || !m) return C.formatLocalYMD();
    const lastDay = new Date(y, m, 0).getDate();
    return `${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  }

  function getHR() {
    const h = C.state.hr || {};
    return {
      locations: h.locations || {},
      employees: h.employees || {},
      attendance: h.attendance || {},
      requests: h.requests || {},
      advances: h.advances || {},
      piecework: h.piecework || {},
      payrolls: h.payrolls || {}
    };
  }

  function getEmployeesList(onlyActive) {
    return Object.entries(getHR().employees)
      .map(([k, v]) => Object.assign({ id: k }, v))
      .filter(e => e && e.name && (!onlyActive || e.status !== 'INACTIVE'))
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  }

  function getLocationsList() {
    return Object.entries(getHR().locations)
      .map(([k, v]) => Object.assign({ id: k }, v))
      .filter(l => l && l.name);
  }

  function getFlatAttendance(startYMD, endYMD) {
    const raw = getHR().attendance;
    const list = [];
    Object.entries(raw).forEach(([k, v]) => {
      if (!v || typeof v !== 'object') return;
      if (/^\d{4}-\d{2}$/.test(k) && !v.empId) {
        Object.entries(v).forEach(([ak, av]) => {
          if (av && av.empId) list.push(Object.assign({ key: ak, ym: k }, av));
        });
      } else if (v.empId) {
        list.push(Object.assign({ key: k, ym: String(v.date || '').slice(0, 7) }, v));
      }
    });
    return list.filter(a => {
      const d = String(a.date || '');
      if (startYMD && d < startYMD) return false;
      if (endYMD && d > endYMD) return false;
      return true;
    }).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || C.num(b.checkInAt) - C.num(a.checkInAt));
  }

  function getRequestsList() {
    return Object.entries(getHR().requests)
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(Boolean)
      .sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
  }

  function getAdvancesList() {
    return Object.entries(getHR().advances)
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(Boolean)
      .sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
  }

  function getPieceworkList() {
    return Object.entries(getHR().piecework)
      .map(([k, v]) => Object.assign({ key: k }, v))
      .filter(Boolean)
      .sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));
  }

  function setSubTab(tab) {
    activeSubTab = tab;
    renderHR();
  }

  function setSelectedDate(ymd) {
    selectedDate = ymd || C.formatLocalYMD();
    renderHR();
  }

  function applyPayPeriodPreset(preset, customYM) {
    if (preset) payPreset = preset;
    if (customYM) payYM = customYM;
    const endOfMonth = getMonthEndYMD(payYM);
    if (payPreset === 'half_1') {
      payStart = `${payYM}-01`;
      payEnd = `${payYM}-15`;
    } else if (payPreset === 'half_2') {
      payStart = `${payYM}-16`;
      payEnd = endOfMonth;
    } else if (payPreset === 'weekly') {
      const today = new Date();
      const dStart = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6);
      payStart = C.formatLocalYMD(dStart);
      payEnd = C.formatLocalYMD(today);
    } else {
      payStart = `${payYM}-01`;
      payEnd = endOfMonth;
    }
    renderHR();
  }

  function setCustomPayRange(start, end) {
    if (start) payStart = start;
    if (end) payEnd = end;
    payPreset = 'custom';
    renderHR();
  }

  function getCurrentPeriodId() {
    if (payPreset === 'full_month') return `${payYM}-FULL`;
    if (payPreset === 'half_1') return `${payYM}-P1`;
    if (payPreset === 'half_2') return `${payYM}-P2`;
    return `RNG_${payStart}_${payEnd}`;
  }

  // ================= 1. Employees & GPS Locations =================
  async function saveEmployeeForm() {
    if (isHRBusy) return;
    const editId = (document.getElementById('hr-emp-edit-id')?.value || '').trim();
    const rawId = (document.getElementById('hr-emp-id')?.value || '').trim();
    const name = (document.getElementById('hr-emp-name')?.value || '').trim();
    const phone = C.normalizePhone(document.getElementById('hr-emp-phone')?.value || '');
    const role = document.getElementById('hr-emp-role')?.value || 'farm_worker';
    const costCenter = document.getElementById('hr-emp-cc')?.value || 'farm';
    const wageType = document.getElementById('hr-emp-wtype')?.value || 'daily';
    const wageRate = Math.max(0, C.round2(C.num(document.getElementById('hr-emp-wrate')?.value, 0)));
    const otRatePerHr = Math.max(0, C.round2(C.num(document.getElementById('hr-emp-ot')?.value, 0)));
    const commPerTray = Math.max(0, C.round2(C.num(document.getElementById('hr-emp-comm')?.value, 0)));
    const shiftType = document.getElementById('hr-emp-shift')?.value || 'normal';
    const shiftStart = document.getElementById('hr-emp-start')?.value || '07:00';
    const shiftEnd = document.getElementById('hr-emp-end')?.value || '17:00';
    const pinRaw = (document.getElementById('hr-emp-pin')?.value || '').trim();
    const status = document.getElementById('hr-emp-status')?.value || 'ACTIVE';

    if (!name) return C.toast('กรุณากรอกชื่อพนักงานครับ', 'warn');

    const empId = editId || C.safeKey(rawId || ('EMP' + String(getEmployeesList().length + 1).padStart(2, '0'))).toUpperCase();
    const existing = getHR().employees[empId] || null;
    if (!existing && pinRaw.length < 4) {
      return C.toast('กรุณาตั้งรหัส PIN เริ่มต้น 4–6 หลักสำหรับพนักงานใหม่ครับ', 'warn');
    }

    isHRBusy = true;
    try {
      let pinHash = existing ? existing.pinHash : '';
      let mustChangePin = existing ? Boolean(existing.mustChangePin) : true;
      if (pinRaw.length >= 4) {
        pinHash = await C.sha256(pinRaw);
        mustChangePin = true; // Force employee to set personal PIN on next login
      }

      const payload = {
        id: empId,
        name,
        phone,
        role,
        costCenter,
        wageType,
        wageRate,
        otRatePerHr,
        commPerTray,
        shiftType,
        shiftStart,
        shiftEnd,
        pinHash,
        mustChangePin,
        status,
        updatedAt: Date.now(),
        createdAt: (existing && existing.createdAt) || Date.now()
      };

      await C.safeSet(`hr/employees/${empId}`, payload);

      // Auto-sync driver role into drivers node so Dispatch Board & egg-rider.html work seamlessly
      if (role === 'driver') {
        await C.safeSet(`drivers/${empId}`, {
          id: empId,
          name,
          phone,
          pinHash,
          vehicle: 'truck',
          commPerTray,
          active: status === 'ACTIVE'
        });
      }

      await C.logAudit('SAVE_EMPLOYEE', `${editId ? 'แก้ไข' : 'เพิ่ม'}พนักงาน ${empId} (${name} • ${role})`);
      C.toast(`✅ บันทึกข้อมูลพนักงาน "${name}" (${empId}) เรียบร้อย`, 'success');
      renderHR();
    } catch (err) {
      C.toast('❌ บันทึกพนักงานไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isHRBusy = false;
    }
  }

  function editEmployee(empId) {
    const e = getHR().employees[empId];
    if (!e) return;
    activeSubTab = 'employees';
    renderHR();
    setTimeout(() => {
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
      setVal('hr-emp-edit-id', empId);
      setVal('hr-emp-id', empId);
      setVal('hr-emp-name', e.name || '');
      setVal('hr-emp-phone', e.phone || '');
      setVal('hr-emp-role', e.role || 'farm_worker');
      setVal('hr-emp-cc', e.costCenter || 'farm');
      setVal('hr-emp-wtype', e.wageType || 'daily');
      setVal('hr-emp-wrate', C.num(e.wageRate));
      setVal('hr-emp-ot', C.num(e.otRatePerHr));
      setVal('hr-emp-comm', C.num(e.commPerTray));
      setVal('hr-emp-shift', e.shiftType || 'normal');
      setVal('hr-emp-start', e.shiftStart || '07:00');
      setVal('hr-emp-end', e.shiftEnd || '17:00');
      setVal('hr-emp-status', e.status || 'ACTIVE');
      setVal('hr-emp-pin', '');
      const idEl = document.getElementById('hr-emp-id');
      if (idEl) idEl.disabled = true;
      const titleEl = document.getElementById('hr-emp-form-title');
      if (titleEl) titleEl.textContent = `✏️ แก้ไขพนักงาน: ${e.name} (${empId}) — เว้นช่อง PIN ว่างหากไม่เปลี่ยน`;
      document.getElementById('hr-emp-form-box')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  }

  async function saveLocationPin() {
    if (isHRBusy) return;
    const name = (document.getElementById('hr-loc-name')?.value || '').trim();
    const lat = C.num(document.getElementById('hr-loc-lat')?.value, NaN);
    const lng = C.num(document.getElementById('hr-loc-lng')?.value, NaN);
    const radiusM = Math.max(30, Math.round(C.num(document.getElementById('hr-loc-rad')?.value, 200)));
    if (!name || isNaN(lat) || isNaN(lng)) {
      return C.toast('กรุณากรอกชื่อจุดลงเวลาและพิกัด Latitude / Longitude ครับ', 'warn');
    }
    isHRBusy = true;
    try {
      const id = 'loc_' + Date.now().toString(36);
      await C.safeSet(`hr/locations/${id}`, { id, name, lat, lng, radiusM });
      C.toast(`✅ เพิ่มจุดลงเวลา GPS "${name}" (รัศมี ${radiusM} ม.) แล้ว`, 'success');
      renderHR();
    } finally {
      isHRBusy = false;
    }
  }

  function fillCurrentGPSForLocation() {
    if (!navigator.geolocation) return C.toast('อุปกรณ์นี้ไม่รองรับ GPS', 'error');
    C.toast('📡 กำลังดึงพิกัด GPS ปัจจุบัน...', 'info');
    navigator.geolocation.getCurrentPosition(
      pos => {
        const latEl = document.getElementById('hr-loc-lat');
        const lngEl = document.getElementById('hr-loc-lng');
        if (latEl) latEl.value = pos.coords.latitude.toFixed(6);
        if (lngEl) lngEl.value = pos.coords.longitude.toFixed(6);
        C.toast('✅ ดึงพิกัด GPS เรียบร้อย!', 'success');
      },
      err => C.toast('❌ ดึงพิกัดไม่สำเร็จ: ' + err.message, 'error'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function removeLocationPin(locId) {
    if (!confirm('ลบจุดลงเวลา GPS นี้?')) return;
    await C.eggRef.child(`hr/locations/${locId}`).remove();
    C.toast('ลบจุดลงเวลาแล้ว', 'info');
  }

  // ================= 2. Daily Attendance Board & Absence Check =================
  async function runDailyAbsenceCheck() {
    if (isHRBusy) return;
    const date = selectedDate || C.formatLocalYMD();
    const ym = date.slice(0, 7);
    const activeEmps = getEmployeesList(true);
    const dayRecords = getFlatAttendance(date, date);
    const recordedSet = new Set(dayRecords.map(a => a.empId));

    const missing = activeEmps.filter(e => !recordedSet.has(e.id));
    if (missing.length === 0) {
      return C.toast(`พนักงานที่ใช้งานอยู่ทุกคนมีบันทึกสถานะของวันที่ ${date} ครบแล้วครับ`, 'info');
    }
    if (!confirm(`พบพนักงานที่ยังไม่มีบันทึกวันที่ ${date} จำนวน ${missing.length} คน:\n${missing.map(e => '• ' + e.name).join('\n')}\n\nยืนยันลงสถานะ "ขาดงาน (ABSENT)" ใช่หรือไม่?`)) {
      return;
    }

    isHRBusy = true;
    try {
      const updates = {};
      missing.forEach(e => {
        const key = `${date}_${e.id}`;
        updates[`hr/attendance/${ym}/${key}`] = {
          empId: e.id,
          empName: e.name,
          date,
          status: 'ABSENT',
          mode: 'manual',
          checkInAt: 0,
          checkOutAt: 0,
          lateMinutes: 0,
          otHours: 0,
          note: 'เช็กขาดงานประจำวันโดยแอดมิน',
          updatedAt: Date.now()
        };
      });
      await C.eggRef.update(updates);
      await C.logAudit('DAILY_ABSENCE_CHECK', `เช็กขาดงานวันที่ ${date} จำนวน ${missing.length} คน`);
      C.toast(`✅ ลงสถานะขาดงานวันที่ ${date} แล้ว ${missing.length} คน`, 'warn');
      renderHR();
    } finally {
      isHRBusy = false;
    }
  }

  async function manualEditAttendance(empId) {
    const emp = getHR().employees[empId];
    if (!emp) return;
    const date = selectedDate || C.formatLocalYMD();
    const ym = date.slice(0, 7);
    const key = `${date}_${empId}`;
    const cur = (getHR().attendance[ym] && getHR().attendance[ym][key]) || {};

    const stAns = prompt(
      `แก้ไขสถานะลงเวลา: ${emp.name} (วันที่ ${date})\nพิมพ์สถานะที่ต้องการ:\n- PRESENT (มาปกติ)\n- LATE (มาสาย)\n- HALF_DAY (ครึ่งวัน)\n- LEAVE (ลาหยุด)\n- ABSENT (ขาดงาน)`,
      cur.status || 'PRESENT'
    );
    if (stAns === null) return;
    const status = String(stAns).trim().toUpperCase();
    if (!['PRESENT', 'LATE', 'HALF_DAY', 'LEAVE', 'ABSENT'].includes(status)) {
      return C.toast('สถานะไม่ถูกต้องครับ', 'error');
    }

    const otStr = prompt('ชั่วโมง OT ของวันนี้ (ชม., ใส่ 0 ถ้าไม่มี):', String(C.num(cur.otHours, 0)));
    if (otStr === null) return;
    const otHours = Math.max(0, C.round2(C.num(otStr, 0)));
    const reason = prompt('เหตุผลการแก้ไข (บันทึกลง Audit Log):', cur.note || 'แอดมินปรับปรุงเวลา') || '';

    await C.safeSet(`hr/attendance/${ym}/${key}`, Object.assign({}, cur, {
      empId,
      empName: emp.name,
      date,
      status,
      mode: cur.mode || 'manual',
      checkInAt: cur.checkInAt || (status === 'PRESENT' || status === 'LATE' || status === 'HALF_DAY' ? Date.now() : 0),
      otHours,
      note: reason,
      updatedAt: Date.now()
    }));
    await C.logAudit('MANUAL_ATTENDANCE', `${emp.name} (${date}): ${status}, OT ${otHours} ชม. (${reason})`);
    C.toast(`✅ บันทึกสถานะ ${emp.name} (${status}) แล้ว`, 'success');
    renderHR();
  }

  // ================= 3. Approve / Reject Requests =================
  async function handleRequestDecision(reqKey, decision) {
    if (isHRBusy) return;
    const req = getHR().requests[reqKey];
    if (!req || req.status !== 'pending') return;

    isHRBusy = true;
    try {
      await C.safeUpdate(`hr/requests/${reqKey}`, {
        status: decision,
        approvedBy: (C.state.currentStaff && C.state.currentStaff.name) || 'owner',
        approvedAt: Date.now()
      });

      if (decision === 'approved') {
        const date = req.date || C.formatLocalYMD();
        const ym = date.slice(0, 7);
        const attKey = `${date}_${req.empId}`;
        const curAtt = (getHR().attendance[ym] && getHR().attendance[ym][attKey]) || {};
        const emp = getHR().employees[req.empId] || { name: req.empName || req.empId };

        if (req.type === 'leave') {
          await C.safeSet(`hr/attendance/${ym}/${attKey}`, Object.assign({}, curAtt, {
            empId: req.empId,
            empName: emp.name,
            date,
            status: 'LEAVE',
            leaveType: req.leaveType || 'personal',
            mode: 'request',
            note: `อนุมัติใบลา (${req.leaveType || 'ลากิจ'}): ${req.detail || ''}`,
            updatedAt: Date.now()
          }));
        } else if (req.type === 'missed_punch') {
          await C.safeSet(`hr/attendance/${ym}/${attKey}`, Object.assign({}, curAtt, {
            empId: req.empId,
            empName: emp.name,
            date,
            status: curAtt.status && curAtt.status !== 'ABSENT' ? curAtt.status : 'PRESENT',
            mode: 'request',
            checkInAt: curAtt.checkInAt || Date.now(),
            checkOutAt: curAtt.checkOutAt || Date.now(),
            note: `อนุมัติแก้ลืมลงเวลา: ${req.detail || ''}`,
            updatedAt: Date.now()
          }));
        } else if (req.type === 'ot') {
          const addHrs = Math.max(0, C.round2(C.num(req.otHours, 1)));
          await C.safeSet(`hr/attendance/${ym}/${attKey}`, Object.assign({}, curAtt, {
            empId: req.empId,
            empName: emp.name,
            date,
            status: curAtt.status || 'PRESENT',
            otHours: C.round2(C.num(curAtt.otHours) + addHrs),
            note: `${curAtt.note ? curAtt.note + ' | ' : ''}อนุมัติ OT +${addHrs} ชม.`,
            updatedAt: Date.now()
          }));
        }
      }

      await C.logAudit('HR_REQUEST_' + decision.toUpperCase(), `${req.empId} (${req.type}) วันที่ ${req.date}`);
      C.toast(decision === 'approved' ? '✅ อนุมัติคำร้องและอัปเดตตารางลงเวลาแล้ว' : '❌ ปฏิเสธคำร้องแล้ว', decision === 'approved' ? 'success' : 'info');
      renderHR();
    } catch (err) {
      C.toast('❌ ดำเนินการไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isHRBusy = false;
    }
  }

  // ================= 4. Cash Advances & Piecework =================
  async function submitCashAdvance() {
    if (isHRBusy) return;
    const empId = document.getElementById('adv-emp')?.value || '';
    const amount = C.round2(C.num(document.getElementById('adv-amt')?.value, 0));
    const wallet = document.getElementById('adv-wallet')?.value || 'shopCash';
    const date = document.getElementById('adv-date')?.value || C.formatLocalYMD();
    const note = (document.getElementById('adv-note')?.value || '').trim();

    const emp = empId ? getHR().employees[empId] : null;
    if (!emp || amount <= 0) return C.toast('กรุณาเลือกพนักงานและจำนวนเงินที่เบิกครับ', 'warn');

    isHRBusy = true;
    try {
      const pushed = await C.safePush('hr/advances', {
        empId,
        empName: emp.name,
        date,
        amount,
        remainingToDeduct: amount,
        wallet,
        deductedInPeriod: '',
        note: note || 'เบิกเงินล่วงหน้า',
        createdAt: Date.now()
      });

      // Deduct cash/bank wallet immediately, log as 'transfer' (employee advance receivable — NOT wage expense yet!)
      await C.adjustWallet(wallet, -amount);
      await C.postLedger({
        type: 'transfer',
        costCenter: emp.costCenter || 'farm',
        category: 'เงินเบิกล่วงหน้าลูกจ้าง',
        vatCategory: 'none',
        wallet: 'none', // wallet adjusted explicitly above
        amount,
        date,
        refType: 'hr_advance',
        refId: pushed.key,
        note: `${emp.name} เบิกล่วงหน้า (${note || '-'})`
      });

      C.toast(`✅ บันทึกเบิกล่วงหน้าให้ ${emp.name} จำนวน ${C.fmtMoney(amount)} บ. แล้ว`, 'success');
      renderHR();
    } catch (err) {
      C.toast('❌ บันทึกเบิกล่วงหน้าไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isHRBusy = false;
    }
  }

  async function submitPiecework() {
    if (isHRBusy) return;
    const empId = document.getElementById('pw-emp')?.value || '';
    const title = (document.getElementById('pw-title')?.value || '').trim();
    const amount = C.round2(C.num(document.getElementById('pw-amt')?.value, 0));
    const date = document.getElementById('pw-date')?.value || C.formatLocalYMD();

    const emp = empId ? getHR().employees[empId] : null;
    if (!emp || !title || amount <= 0) return C.toast('กรุณาเลือกพนักงาน, รายละเอียดงานเหมา และยอดเงินครับ', 'warn');

    isHRBusy = true;
    try {
      await C.safePush('hr/piecework', {
        empId,
        empName: emp.name,
        date,
        title,
        costCenter: emp.costCenter || 'farm',
        amount,
        paidInPeriod: '',
        createdAt: Date.now()
      });
      C.toast(`✅ เพิ่มรายการงานเหมาให้ ${emp.name} (+${C.fmtMoney(amount)} บ.) แล้ว`, 'success');
      renderHR();
    } finally {
      isHRBusy = false;
    }
  }

  // ================= 5. Payroll Calculation, Settle & Slip Printing =================
  function computePayrollForEmployee(emp, periodId) {
    const atts = getFlatAttendance(payStart, payEnd).filter(a => a.empId === emp.id);
    let daysWorked = 0;
    let absentDays = 0;
    let unpaidLeaveDays = 0;
    let paidLeaveDays = 0;
    let otHours = 0;
    let lateMinutes = 0;

    atts.forEach(a => {
      if (a.status === 'PRESENT' || a.status === 'LATE') daysWorked += 1;
      else if (a.status === 'HALF_DAY') daysWorked += 0.5;
      else if (a.status === 'ABSENT') absentDays += 1;
      else if (a.status === 'LEAVE') {
        if (a.leaveType === 'unpaid') unpaidLeaveDays += 1;
        else paidLeaveDays += 1;
      }
      otHours = C.round2(otHours + C.num(a.otHours));
      lateMinutes += Math.round(C.num(a.lateMinutes));
    });

    // Base Pay
    let basePay = 0;
    let absentDeduct = 0;
    const rate = C.num(emp.wageRate, 0);
    if (emp.wageType === 'daily') {
      basePay = C.round2(daysWorked * rate);
    } else if (emp.wageType === 'monthly') {
      const spanDays = Math.max(1, C.daysBetween(payStart, payEnd) + 1);
      const factor = payPreset === 'full_month' ? 1 : (payPreset === 'half_1' || payPreset === 'half_2' ? 0.5 : C.round2(spanDays / 30));
      basePay = C.round2(rate * factor);
      absentDeduct = C.round2((absentDays + unpaidLeaveDays) * (rate / 30));
    }

    const otPay = C.round2(otHours * C.num(emp.otRatePerHr, 0));

    // Unpaid piecework & driver commission in date range
    const pendingPW = getPieceworkList().filter(p =>
      p.empId === emp.id && !p.paidInPeriod && String(p.date || '') >= payStart && String(p.date || '') <= payEnd
    );
    const pieceAndCommPay = C.round2(pendingPW.reduce((s, p) => s + C.num(p.amount), 0));

    // Undeducted advances (FIFO oldest first)
    const pendingAdv = getAdvancesList()
      .filter(a => a.empId === emp.id && !a.deductedInPeriod && C.num(a.remainingToDeduct ?? a.amount) > 0)
      .sort((a, b) => C.num(a.createdAt) - C.num(b.createdAt));
    const totalPendingAdv = C.round2(pendingAdv.reduce((s, a) => s + C.num(a.remainingToDeduct ?? a.amount), 0));

    const grossPay = C.round2(Math.max(0, basePay + otPay + pieceAndCommPay - absentDeduct));
    const advanceDeduct = C.round2(Math.min(grossPay, totalPendingAdv));
    const netPay = C.round2(Math.max(0, grossPay - advanceDeduct));

    const existingPaid = (getHR().payrolls[periodId] && getHR().payrolls[periodId][emp.id]) || null;

    return {
      emp,
      periodId,
      daysWorked,
      absentDays,
      unpaidLeaveDays,
      paidLeaveDays,
      otHours,
      lateMinutes,
      basePay,
      otPay,
      pieceAndCommPay,
      absentDeduct,
      grossPay,
      totalPendingAdv,
      advanceDeduct,
      netPay,
      pendingPW,
      pendingAdv,
      existingPaid
    };
  }

  async function settleEmployeePayroll(empId) {
    if (isHRBusy) return;
    const emp = getHR().employees[empId];
    if (!emp) return;
    const periodId = getCurrentPeriodId();
    const calc = computePayrollForEmployee(emp, periodId);

    if (calc.existingPaid) {
      return C.toast(`งวด ${periodId} ของ ${emp.name} ปิดจ่ายไปแล้วครับ`, 'info');
    }

    const ssoStr = prompt(`ปิดงวดจ่ายค่าแรง: ${emp.name}\nงวด: ${payStart} ถึง ${payEnd}\n\nค่าแรงฐาน: ${C.fmtMoney(calc.basePay)} บ.\nOT (${calc.otHours} ชม.): +${C.fmtMoney(calc.otPay)} บ.\nงานเหมา/ค่าคอมฯ: +${C.fmtMoney(calc.pieceAndCommPay)} บ.\nหักขาด/ลารับไม่จ่าย: -${C.fmtMoney(calc.absentDeduct)} บ.\nหักเบิกล่วงหน้า: -${C.fmtMoney(calc.advanceDeduct)} บ.\n\nระบุยอดหักประกันสังคม/อื่นๆ (บาท, ใส่ 0 ถ้าไม่มี):`, '0');
    if (ssoStr === null) return;
    const ssoTaxDeduct = Math.max(0, C.round2(C.num(ssoStr, 0)));
    const finalNetPay = C.round2(Math.max(0, calc.grossPay - calc.advanceDeduct - ssoTaxDeduct));

    const useBank = confirm(`ยอดจ่ายสุทธิเข้ามือ ${emp.name}: ${C.fmtMoney(finalNetPay)} บาท\n\nกด ตกลง (OK) = โอนจากบัญชีธนาคาร\nกด ยกเลิก (Cancel) = จ่ายเงินสดจากลิ้นชัก`);
    const payWallet = useBank ? 'bankTransfer' : 'shopCash';

    isHRBusy = true;
    try {
      const record = {
        empId: emp.id,
        empName: emp.name,
        role: emp.role,
        costCenter: emp.costCenter || 'farm',
        periodId,
        periodLabel: `${payStart} ถึง ${payEnd}`,
        daysWorked: calc.daysWorked,
        absentDays: calc.absentDays,
        otHours: calc.otHours,
        basePay: calc.basePay,
        otPay: calc.otPay,
        pieceAndCommPay: calc.pieceAndCommPay,
        absentDeduct: calc.absentDeduct,
        grossPay: calc.grossPay,
        advanceDeduct: calc.advanceDeduct,
        ssoTaxDeduct,
        netPay: finalNetPay,
        payWallet,
        paidAt: Date.now(),
        postedToLedger: true
      };

      await C.safeSet(`hr/payrolls/${periodId}/${emp.id}`, record);

      // 1. Mark piecework items paid in this period
      const updates = {};
      calc.pendingPW.forEach(pw => {
        updates[`hr/piecework/${pw.key}/paidInPeriod`] = periodId;
      });

      // 2. Deduct cash advances FIFO (carry forward remainder if advance exceeded grossPay!)
      let leftToDeduct = calc.advanceDeduct;
      for (const adv of calc.pendingAdv) {
        if (leftToDeduct <= 0.005) break;
        const advRem = C.num(adv.remainingToDeduct ?? adv.amount);
        const take = Math.min(advRem, leftToDeduct);
        const nextRem = C.round2(advRem - take);
        updates[`hr/advances/${adv.key}/remainingToDeduct`] = nextRem;
        if (nextRem <= 0.01) {
          updates[`hr/advances/${adv.key}/deductedInPeriod`] = periodId;
        }
        leftToDeduct = C.round2(leftToDeduct - take);
      }
      if (Object.keys(updates).length > 0) await C.eggRef.update(updates);

      // 3. Auto-post TRUE labor cost (grossPay) into Cost Center without double-deducting advance cash!
      if (calc.grossPay > 0) {
        await C.postLedger({
          type: 'expense',
          costCenter: emp.costCenter || 'farm',
          category: 'ค่าแรงพนักงาน / คนงานฟาร์ม',
          vatCategory: 'none',
          wallet: 'none', // Net cash disbursed is deducted explicitly below
          amount: calc.grossPay,
          refType: 'payroll',
          refId: `${periodId}_${emp.id}`,
          note: `ค่าแรง ${emp.name} (${payStart} ถึง ${payEnd}) จ่ายสุทธิ ${C.fmtMoney(finalNetPay)} บ.`
        });
      }
      if (finalNetPay > 0) {
        await C.adjustWallet(payWallet, -finalNetPay);
      }

      await C.logAudit('PAYROLL_PAID', `จ่ายค่าแรง ${emp.name} งวด ${periodId}: ต้นทุนรวม ${calc.grossPay} บ. / จ่ายสุทธิ ${finalNetPay} บ.`);
      C.toast(`✅ ปิดจ่ายค่าแรง ${emp.name} (${C.fmtMoney(finalNetPay)} บ.) และลงบัญชีต้นทุนแล้ว!`, 'success');
      renderHR();
    } catch (err) {
      C.toast('❌ ปิดจ่ายค่าแรงไม่สำเร็จ: ' + (err.message || err), 'error');
    } finally {
      isHRBusy = false;
    }
  }

  function printWageSlip(periodId, empId) {
    const rec = getHR().payrolls[periodId] && getHR().payrolls[periodId][empId];
    if (!rec) return C.toast('ไม่พบสลิปค่าแรงงวดนี้', 'error');
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const html = `
      <div style="font-family:Prompt,Tahoma,sans-serif;max-width:560px;margin:0 auto;padding:18px;border:2px solid #0f172a;border-radius:12px;color:#0f172a;font-size:13px;line-height:1.55;">
        <div style="text-align:center;border-bottom:1.5px dashed #0f172a;padding-bottom:8px;margin-bottom:10px;">
          <div style="font-size:16px;font-weight:800;">🥚 ${C.esc(cfg.farmName || C.SHOP_ID)}</div>
          <div style="font-size:14px;font-weight:800;">สลิปเงินเดือน / ใบสำคัญจ่ายค่าแรง</div>
          <div style="font-size:11px;color:#475569;">งวด: ${C.esc(rec.periodLabel)} • วันที่จ่าย: ${C.formatThaiDateTime(rec.paidAt)}</div>
        </div>
        <div style="margin-bottom:10px;font-size:12px;">
          <div><strong>ชื่อพนักงาน:</strong> ${C.esc(rec.empName)} (${C.esc(rec.empId)})</div>
          <div><strong>แผนกต้นทุน:</strong> ${C.esc(rec.costCenter)} • <strong>มาทำงาน:</strong> ${rec.daysWorked} วัน (OT ${rec.otHours} ชม.)</div>
        </div>
        <div style="border-top:1px dashed #64748b;border-bottom:1px dashed #64748b;padding:8px 0;margin-bottom:10px;font-size:12px;">
          <div style="display:flex;justify-content:space-between;"><span>ค่าแรงฐาน</span><strong>${C.fmtMoney(rec.basePay)} บ.</strong></div>
          <div style="display:flex;justify-content:space-between;"><span>ค่าล่วงเวลา (OT)</span><strong>+${C.fmtMoney(rec.otPay)} บ.</strong></div>
          <div style="display:flex;justify-content:space-between;"><span>ค่าเหมางาน / คอมมิชชัน</span><strong>+${C.fmtMoney(rec.pieceAndCommPay)} บ.</strong></div>
          ${C.num(rec.absentDeduct) > 0 ? `<div style="display:flex;justify-content:space-between;color:#be123c;"><span>หักขาดงาน / ลาไม่รับค่าจ้าง</span><strong>-${C.fmtMoney(rec.absentDeduct)} บ.</strong></div>` : ''}
          ${C.num(rec.advanceDeduct) > 0 ? `<div style="display:flex;justify-content:space-between;color:#be123c;"><span>หักเบิกล่วงหน้า</span><strong>-${C.fmtMoney(rec.advanceDeduct)} บ.</strong></div>` : ''}
          ${C.num(rec.ssoTaxDeduct) > 0 ? `<div style="display:flex;justify-content:space-between;color:#be123c;"><span>หักประกันสังคม / อื่นๆ</span><strong>-${C.fmtMoney(rec.ssoTaxDeduct)} บ.</strong></div>` : ''}
        </div>
        <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:800;margin-bottom:24px;">
          <span>รับสุทธิ (Net Pay)</span>
          <span>${C.fmtMoney(rec.netPay)} บาท</span>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;text-align:center;font-size:11px;margin-top:24px;">
          <div>ลงชื่อ ........................................<br>ผู้รับเงิน (${C.esc(rec.empName)})</div>
          <div>ลงชื่อ ........................................<br>ผู้จ่ายเงิน / เจ้าของฟาร์ม</div>
        </div>
      </div>
    `;
    const w = global.open('', '_blank', 'width=640,height=640');
    if (!w) return C.toast('กรุณาอนุญาต Pop-up เพื่อพิมพ์สลิปค่าแรงครับ', 'warn');
    w.document.write(`<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><title>สลิปค่าแรง ${C.esc(rec.empName)}</title><link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;700;800&display=swap" rel="stylesheet"></head><body style="margin:14px;background:#fff;">${html}<script>window.onload=function(){setTimeout(function(){window.print();},280);};<\/script></body></html>`);
    w.document.close();
  }

  // ================= 6. CSV Export & Old Data Cleanup =================
  function exportHRCSV(kind) {
    if (kind === 'attendance') {
      const rows = [['วันที่', 'รหัสพนักงาน', 'ชื่อพนักงาน', 'สถานะ', 'โหมดลงเวลา', 'เวลาเข้า', 'เวลาออก', 'OT(ชม.)', 'ระยะห่าง(ม.)', 'หมายเหตุ']];
      getFlatAttendance(payStart, payEnd).forEach(a => {
        rows.push([
          a.date, a.empId, a.empName || '', a.status, a.mode || '',
          a.checkInAt ? C.formatThaiDateTime(a.checkInAt) : '-',
          a.checkOutAt ? C.formatThaiDateTime(a.checkOutAt) : '-',
          C.num(a.otHours), C.num(a.distanceM), a.note || ''
        ]);
      });
      C.downloadCSV(`egg-attendance-${C.SHOP_ID}-${payStart}_${payEnd}.csv`, rows);
    } else {
      const periodId = getCurrentPeriodId();
      const rows = [['งวด', 'รหัส', 'ชื่อพนักงาน', 'แผนก', 'วันทำงาน', 'ขาด', 'OT(ชม.)', 'ค่าแรงฐาน', 'OT', 'เหมา/คอม', 'หักขาด', 'หักเบิกล่วงหน้า', 'สุทธิ(บ.)', 'สถานะ']];
      getEmployeesList(true).forEach(emp => {
        const c = computePayrollForEmployee(emp, periodId);
        const r = c.existingPaid || c;
        rows.push([
          periodId, emp.id, emp.name, emp.costCenter, r.daysWorked, r.absentDays, r.otHours,
          r.basePay, r.otPay, r.pieceAndCommPay, r.absentDeduct, r.advanceDeduct, r.netPay,
          c.existingPaid ? 'จ่ายแล้ว' : 'ยังไม่ปิดจ่าย'
        ]);
      });
      C.downloadCSV(`egg-payroll-${C.SHOP_ID}-${periodId}.csv`, rows);
    }
    C.toast('⬇️ ดาวน์โหลดรายงาน HR CSV แล้ว', 'success');
  }

  async function cleanupOldAttendance() {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 1);
    const cutoffYM = C.formatLocalYM(d);
    const raw = getHR().attendance;
    const oldMonths = Object.keys(raw).filter(k => /^\d{4}-\d{2}$/.test(k) && k < cutoffYM);
    if (oldMonths.length === 0) {
      return C.toast(`ไม่มีข้อมูลลงเวลาที่เก่ากว่า ${cutoffYM} ครับ`, 'info');
    }
    if (!confirm(`พบประวัติลงเวลาเก่ากว่า 1 ปีจำนวน ${oldMonths.length} เดือน (${oldMonths.join(', ')})\nแนะนำให้ Export CSV เก็บไว้ก่อน ยืนยันลบเพื่อประหยัดพื้นที่ฐานข้อมูลหรือไม่?`)) return;
    const updates = {};
    oldMonths.forEach(m => { updates[`hr/attendance/${m}`] = null; });
    await C.eggRef.update(updates);
    await C.logAudit('HR_CLEANUP', `ล้างประวัติลงเวลาเก่า ${oldMonths.join(', ')}`);
    C.toast(`🧹 ล้างข้อมูลลงเวลาเก่า ${oldMonths.length} เดือนเรียบร้อย`, 'success');
  }

  // ================= Main Renderer =================
  function renderHR(containerId) {
    if (containerId) mountId = containerId;
    const root = mountId ? document.getElementById(mountId) : null;
    if (!root) return;

    const emps = getEmployeesList(false);
    const activeEmps = emps.filter(e => e.status !== 'INACTIVE');
    const reqs = getRequestsList();
    const pendingReqs = reqs.filter(r => r.status === 'pending').length;

    const baseDir = global.location.origin + global.location.pathname.replace(/\/[^\/]*$/, '');
    const staffUrl = `${baseDir}/egg-staff.html?shop=${encodeURIComponent(C.SHOP_ID)}`;
    const kioskUrl = `${staffUrl}&mode=kiosk`;

    const subTabs = [
      ['daily',     '🕒 เช็กชื่อรายวัน'],
      ['requests',  `📩 คำร้องลา/ลืม/OT ${pendingReqs > 0 ? `(🔔${pendingReqs})` : ''}`],
      ['advances',  '💸 เบิกล่วงหน้า & งานเหมา'],
      ['payroll',   '💰 คำนวณจ่ายค่าแรง'],
      ['employees', `👥 ทะเบียนลูกจ้าง & GPS (${activeEmps.length})`]
    ];

    let bodyHtml = '';

    if (activeSubTab === 'daily') {
      const dayList = getFlatAttendance(selectedDate, selectedDate);
      const mapByEmp = {};
      dayList.forEach(a => { mapByEmp[a.empId] = a; });

      const cntPresent = dayList.filter(a => a.status === 'PRESENT' || a.status === 'HALF_DAY').length;
      const cntLate = dayList.filter(a => a.status === 'LATE').length;
      const cntLeave = dayList.filter(a => a.status === 'LEAVE').length;
      const cntAbsent = dayList.filter(a => a.status === 'ABSENT').length;

      bodyHtml = `
        <div class="space-y-4">
          <!-- Staff Links Banner -->
          <div class="bg-gradient-to-r from-sky-50 to-indigo-50 border border-sky-200 rounded-3xl p-4 flex flex-wrap justify-between items-center gap-3">
            <div>
              <h3 class="font-extrabold text-sm text-sky-950">📱 ลิงก์ลงเวลาลูกจ้าง (GPS มือถือ & เครื่องกลาง Kiosk หน้าฟาร์ม)</h3>
              <p class="text-[11px] text-sky-800">เปิดโหมด Kiosk ทิ้งไว้บนแท็บเล็ตหน้าฟาร์มให้คนงานเล้าที่ไม่มีสมาร์ตโฟนแตะตอกบัตรด้วย PIN ได้ทันที</p>
            </div>
            <div class="flex flex-wrap gap-1.5 text-xs">
              <a href="${C.esc(staffUrl)}" target="_blank" class="px-3.5 py-2 rounded-full bg-sky-600 text-white font-bold">📱 หน้าลงเวลามือถือ</a>
              <a href="${C.esc(kioskUrl)}" target="_blank" class="px-3.5 py-2 rounded-full bg-slate-900 text-amber-300 font-bold">🖥️ เปิดโหมด Kiosk</a>
              <button type="button" onclick="navigator.clipboard.writeText('${C.esc(staffUrl)}').then(()=>EggCore.toast('คัดลอกลิงก์ลงเวลาแล้ว','success'))" class="px-3 py-2 rounded-full bg-white border font-bold text-slate-700">📋 คัดลอกลิงก์</button>
            </div>
          </div>

          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <div class="flex items-center gap-2 text-xs">
                <span class="font-extrabold text-slate-700">📅 วันที่:</span>
                <input type="date" value="${selectedDate}" onchange="EggHR.setSelectedDate(this.value)" class="px-3 py-1.5 border rounded-xl bg-slate-50 font-bold">
                <button type="button" onclick="EggHR.setSelectedDate('${C.formatLocalYMD()}')" class="px-3 py-1.5 rounded-full bg-slate-100 font-bold">วันนี้</button>
              </div>
              <button type="button" onclick="EggHR.runDailyAbsenceCheck()" class="px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-sm">🚨 เช็กคนขาดงานประจำวัน</button>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs">
              <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-2.5"><div class="text-emerald-700 font-bold">มาทำงาน</div><div class="text-xl font-extrabold text-emerald-700">${cntPresent}</div></div>
              <div class="bg-amber-50 border border-amber-200 rounded-2xl p-2.5"><div class="text-amber-800 font-bold">มาสาย</div><div class="text-xl font-extrabold text-amber-700">${cntLate}</div></div>
              <div class="bg-sky-50 border border-sky-200 rounded-2xl p-2.5"><div class="text-sky-700 font-bold">ลาหยุด</div><div class="text-xl font-extrabold text-sky-700">${cntLeave}</div></div>
              <div class="bg-rose-50 border border-rose-200 rounded-2xl p-2.5"><div class="text-rose-700 font-bold">ขาดงาน</div><div class="text-xl font-extrabold text-rose-700">${cntAbsent}</div></div>
            </div>

            <div class="space-y-2 pt-1">
              ${activeEmps.map(e => {
                const a = mapByEmp[e.id];
                const stBadge = !a
                  ? `<span class="bg-slate-100 text-slate-500 px-2.5 py-0.5 rounded-full text-[10px] font-bold">⏳ ยังไม่ลงเวลา</span>`
                  : ({
                    PRESENT:  `<span class="bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full text-[10px] font-bold">✅ มาปกติ</span>`,
                    LATE:     `<span class="bg-amber-100 text-amber-900 px-2.5 py-0.5 rounded-full text-[10px] font-bold">⏰ สาย ${C.num(a.lateMinutes)} น.</span>`,
                    HALF_DAY: `<span class="bg-indigo-100 text-indigo-800 px-2.5 py-0.5 rounded-full text-[10px] font-bold">🌗 ครึ่งวัน</span>`,
                    LEAVE:    `<span class="bg-sky-100 text-sky-800 px-2.5 py-0.5 rounded-full text-[10px] font-bold">🏖️ ลา (${C.esc(a.leaveType || 'ลากิจ')})</span>`,
                    ABSENT:   `<span class="bg-rose-100 text-rose-700 px-2.5 py-0.5 rounded-full text-[10px] font-bold">❌ ขาดงาน</span>`
                  }[a.status] || '');
                return `
                  <div class="flex flex-wrap justify-between items-center gap-2 bg-slate-50 border rounded-2xl p-3 text-xs">
                    <div>
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="font-mono font-bold text-slate-500">${C.esc(e.id)}</span>
                        <strong class="text-slate-900">${C.esc(e.name)}</strong>
                        ${stBadge}
                      </div>
                      <div class="text-[11px] text-slate-500 mt-0.5">
                        เข้า: <strong>${a && a.checkInAt ? C.formatThaiDateTime(a.checkInAt).slice(-5) : '-'}</strong> •
                        ออก: <strong>${a && a.checkOutAt ? C.formatThaiDateTime(a.checkOutAt).slice(-5) : '-'}</strong>
                        ${a && C.num(a.otHours) > 0 ? ` • <strong class="text-indigo-700">OT ${a.otHours} ชม.</strong>` : ''}
                        ${a && C.num(a.distanceM) > 0 ? ` • 📍 ห่าง ${Math.round(a.distanceM)} ม.` : ''}
                      </div>
                    </div>
                    <button type="button" onclick="EggHR.manualEditAttendance('${C.esc(e.id)}')" class="px-3 py-1.5 rounded-xl bg-white border hover:bg-slate-100 font-bold text-slate-700">✏️ แก้ไขเวลา</button>
                  </div>
                `;
              }).join('') || '<div class="text-center text-xs text-slate-400 py-8">ยังไม่มีพนักงานในระบบ เพิ่มได้ที่แท็บ "ทะเบียนลูกจ้าง"</div>'}
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'requests') {
      bodyHtml = `
        <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
          <h3 class="font-extrabold text-sm text-slate-900">📩 คำร้องขอลืมลงเวลา / ลาหยุด / OT จากลูกจ้าง (${reqs.length} รายการ)</h3>
          <div class="space-y-2.5 max-h-[540px] overflow-y-auto text-xs">
            ${reqs.map(r => {
              const typeLbl = { missed_punch: '🕒 แจ้งลืมลงเวลา', leave: `🏖️ ขอลา (${r.leaveType || 'ลากิจ'})`, ot: `⚡ ขอทำ OT (+${C.num(r.otHours)} ชม.)` }[r.type] || r.type;
              const stCls = r.status === 'approved' ? 'bg-emerald-100 text-emerald-800' : (r.status === 'rejected' ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-900');
              return `
                <div class="border rounded-2xl p-3.5 ${r.status === 'pending' ? 'border-amber-300 bg-amber-50/40' : 'bg-slate-50'} flex flex-wrap justify-between items-center gap-2">
                  <div>
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <strong class="text-slate-900">${C.esc(r.empName || r.empId)}</strong>
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border">${typeLbl}</span>
                      <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${stCls}">${r.status === 'pending' ? 'รออนุมัติ' : (r.status === 'approved' ? 'อนุมัติแล้ว' : 'ปฏิเสธ')}</span>
                    </div>
                    <div class="text-[11px] text-slate-600 mt-1">📅 วันที่: <strong>${C.esc(r.date)}</strong> • เหตุผล: ${C.esc(r.detail || '-')}</div>
                  </div>
                  ${r.status === 'pending' ? `
                    <div class="flex gap-1.5">
                      <button type="button" onclick="EggHR.handleRequestDecision('${C.esc(r.key)}','approved')" class="px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white font-bold">✅ อนุมัติ</button>
                      <button type="button" onclick="EggHR.handleRequestDecision('${C.esc(r.key)}','rejected')" class="px-3 py-1.5 rounded-xl bg-rose-100 text-rose-700 font-bold">✕ ปฏิเสธ</button>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('') || '<div class="text-center text-slate-400 py-8">ไม่มีคำร้องจากลูกจ้าง</div>'}
          </div>
        </div>
      `;
    } else if (activeSubTab === 'advances') {
      const advs = getAdvancesList();
      const pws = getPieceworkList();
      bodyHtml = `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <!-- Cash Advances -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 text-xs">
            <h3 class="font-extrabold text-sm text-rose-800">💸 บันทึกเบิกเงินล่วงหน้าลูกจ้าง (รอหักวันจ่ายค่าแรง)</h3>
            <div class="grid grid-cols-2 gap-2">
              <select id="adv-emp" class="col-span-2 px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="">-- เลือกลูกจ้าง --</option>
                ${activeEmps.map(e => `<option value="${C.esc(e.id)}">${C.esc(e.name)} (${C.esc(e.id)})</option>`).join('')}
              </select>
              <input id="adv-amt" type="number" min="1" placeholder="จำนวนเงินเบิก (บ.) *" class="px-3 py-2 border rounded-xl bg-slate-50 font-extrabold text-rose-700">
              <select id="adv-wallet" class="px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="shopCash">💵 จ่ายเงินสด</option>
                <option value="bankTransfer">🏦 โอนธนาคาร</option>
              </select>
              <input id="adv-date" type="date" value="${C.formatLocalYMD()}" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              <input id="adv-note" type="text" placeholder="หมายเหตุ เช่น เบิกกลางสัปดาห์" class="px-3 py-2 border rounded-xl bg-slate-50">
            </div>
            <button type="button" onclick="EggHR.submitCashAdvance()" class="w-full bg-rose-600 hover:bg-rose-700 text-white py-2.5 rounded-xl font-extrabold shadow">✅ บันทึกเบิกล่วงหน้า</button>

            <div class="space-y-1.5 max-h-64 overflow-y-auto pt-2 border-t">
              ${advs.slice(0, 20).map(a => {
                const rem = C.num(a.remainingToDeduct ?? a.amount);
                return `
                  <div class="flex justify-between items-center bg-slate-50 border rounded-xl px-3 py-2">
                    <div>
                      <div class="font-bold text-slate-800">${C.esc(a.empName || a.empId)} • ${C.esc(a.note || '-')}</div>
                      <div class="text-[10px] text-slate-400">${C.esc(a.date)} • ${a.deductedInPeriod ? `✅ หักแล้ว (${C.esc(a.deductedInPeriod)})` : `⏳ รอหักคงเหลือ ${C.fmtMoney(rem)} บ.`}</div>
                    </div>
                    <strong class="text-rose-700">${C.fmtMoney(a.amount)} ฿</strong>
                  </div>
                `;
              }).join('') || '<div class="text-center text-slate-400 py-4">ยังไม่มีรายการเบิกล่วงหน้า</div>'}
            </div>
          </div>

          <!-- Piecework & Driver Commissions -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 text-xs">
            <h3 class="font-extrabold text-sm text-emerald-900">🛠️ บันทึกงานเหมาเสริม / ค่าคอมฯ (ตักขี้ไก่, ล้างเล้า, ส่งไข่)</h3>
            <div class="grid grid-cols-2 gap-2">
              <select id="pw-emp" class="col-span-2 px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="">-- เลือกลูกจ้าง --</option>
                ${activeEmps.map(e => `<option value="${C.esc(e.id)}">${C.esc(e.name)} (${C.esc(e.id)})</option>`).join('')}
              </select>
              <input id="pw-title" type="text" placeholder="รายละเอียด เช่น ตักขี้ไก่ 50 กระสอบ *" class="col-span-2 px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              <input id="pw-amt" type="number" min="1" placeholder="ค่าเหมา/ค่าพิเศษ (บ.) *" class="px-3 py-2 border rounded-xl bg-slate-50 font-extrabold text-emerald-700">
              <input id="pw-date" type="date" value="${C.formatLocalYMD()}" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
            </div>
            <button type="button" onclick="EggHR.submitPiecework()" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 rounded-xl font-extrabold shadow">+ เพิ่มรายการงานเหมา</button>

            <div class="space-y-1.5 max-h-64 overflow-y-auto pt-2 border-t">
              ${pws.slice(0, 20).map(p => `
                <div class="flex justify-between items-center bg-slate-50 border rounded-xl px-3 py-2">
                  <div>
                    <div class="font-bold text-slate-800">${C.esc(p.empName || p.empId)} • ${C.esc(p.title)}</div>
                    <div class="text-[10px] text-slate-400">${C.esc(p.date)} • ${p.paidInPeriod ? `✅ จ่ายแล้ว (${C.esc(p.paidInPeriod)})` : '⏳ รอจ่ายในงวดถัดไป'}</div>
                  </div>
                  <strong class="text-emerald-700">+${C.fmtMoney(p.amount)} ฿</strong>
                </div>
              `).join('') || '<div class="text-center text-slate-400 py-4">ยังไม่มีรายการงานเหมา</div>'}
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'payroll') {
      const periodId = getCurrentPeriodId();
      const rows = activeEmps.map(e => computePayrollForEmployee(e, periodId));
      const totalGross = C.round2(rows.reduce((s, r) => s + (r.existingPaid ? r.existingPaid.grossPay : r.grossPay), 0));
      const totalNet = C.round2(rows.reduce((s, r) => s + (r.existingPaid ? r.existingPaid.netPay : r.netPay), 0));

      bodyHtml = `
        <div class="space-y-4">
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <div>
                <h3 class="font-extrabold text-sm text-slate-900">💰 ปิดงวดคำนวณค่าแรงอัตโนมัติ (งวด: ${C.esc(periodId)})</h3>
                <p class="text-[11px] text-slate-500">ช่วงวันที่ ${C.esc(payStart)} ถึง ${C.esc(payEnd)} • เมื่อกดจ่ายจะโยนต้นทุนเข้าแผนกฟาร์ม/ร้านค้าทันที</p>
              </div>
              <div class="flex flex-wrap gap-1.5 text-xs">
                <button type="button" onclick="EggHR.exportHRCSV('attendance')" class="px-3 py-1.5 rounded-full bg-slate-100 font-bold">📥 Export เวลาเข้าออก</button>
                <button type="button" onclick="EggHR.exportHRCSV('payroll')" class="px-3 py-1.5 rounded-full bg-emerald-600 text-white font-bold">📥 Export ค่าแรง CSV</button>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 text-xs bg-slate-50 p-3 rounded-2xl border">
              <input type="month" value="${payYM}" onchange="EggHR.applyPayPeriodPreset(null, this.value)" class="px-2.5 py-1.5 border rounded-xl bg-white font-bold">
              ${[['full_month','ทั้งเดือน'], ['half_1','ครึ่งแรก (1–15)'], ['half_2','ครึ่งหลัง (16–สิ้นเดือน)'], ['weekly','7 วันล่าสุด']].map(([k, l]) => `
                <button type="button" onclick="EggHR.applyPayPeriodPreset('${k}')" class="px-3 py-1.5 rounded-full font-bold ${payPreset === k ? 'bg-slate-900 text-amber-300' : 'bg-white border text-slate-700'}">${l}</button>
              `).join('')}
              <div class="flex items-center gap-1 ml-auto">
                <input type="date" value="${payStart}" onchange="EggHR.setCustomPayRange(this.value, null)" class="px-2 py-1 border rounded-lg bg-white text-[11px]">
                <span>–</span>
                <input type="date" value="${payEnd}" onchange="EggHR.setCustomPayRange(null, this.value)" class="px-2 py-1 border rounded-lg bg-white text-[11px]">
              </div>
            </div>

            <div class="grid grid-cols-2 gap-3 text-xs">
              <div class="bg-amber-50 border border-amber-200 rounded-2xl p-3"><div class="text-amber-900 font-bold">ต้นทุนค่าแรงรวมงวดนี้ (Gross)</div><div class="text-xl font-extrabold text-amber-700">${C.fmtMoney(totalGross)} ฿</div></div>
              <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-3"><div class="text-emerald-900 font-bold">ยอดเงินสด/โอนที่ต้องจ่ายสุทธิ (Net)</div><div class="text-xl font-extrabold text-emerald-700">${C.fmtMoney(totalNet)} ฿</div></div>
            </div>

            <div class="space-y-2.5">
              ${rows.map(r => {
                const paid = r.existingPaid;
                const show = paid || r;
                return `
                  <div class="border rounded-2xl p-3.5 text-xs ${paid ? 'bg-emerald-50/40 border-emerald-200' : 'bg-slate-50'} flex flex-wrap justify-between items-center gap-3">
                    <div class="space-y-0.5">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <strong class="text-sm text-slate-900">${C.esc(r.emp.name)}</strong>
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white border">${C.esc(r.emp.costCenter)} • ${r.emp.wageType === 'monthly' ? 'รายเดือน' : (r.emp.wageType === 'piece' ? 'เหมางาน' : 'รายวัน')}</span>
                        ${paid ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white">✅ ปิดจ่ายแล้ว</span>` : ''}
                      </div>
                      <div class="text-[11px] text-slate-600">
                        มาทำงาน <strong>${show.daysWorked} วัน</strong>${C.num(show.absentDays) > 0 ? ` • ขาด ${show.absentDays} วัน` : ''} • OT ${show.otHours} ชม.
                      </div>
                      <div class="text-[11px] text-slate-500">
                        ฐาน ${C.fmtMoney(show.basePay)} + OT ${C.fmtMoney(show.otPay)} + เหมา/คอม ${C.fmtMoney(show.pieceAndCommPay)}
                        ${C.num(show.absentDeduct) > 0 ? ` − ขาด ${C.fmtMoney(show.absentDeduct)}` : ''}
                        ${C.num(show.advanceDeduct) > 0 ? ` − เบิกล่วงหน้า ${C.fmtMoney(show.advanceDeduct)}` : ''}
                      </div>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                      <div class="text-right">
                        <div class="text-[10px] text-slate-500">จ่ายสุทธิ</div>
                        <div class="text-lg font-extrabold text-emerald-700">${C.fmtMoney(show.netPay)} ฿</div>
                      </div>
                      ${paid
                        ? `<button type="button" onclick="EggHR.printWageSlip('${C.esc(periodId)}','${C.esc(r.emp.id)}')" class="px-3.5 py-2 rounded-xl bg-slate-900 text-amber-300 font-bold">🖨️ สลิปค่าแรง</button>`
                        : `<button type="button" onclick="EggHR.settleEmployeePayroll('${C.esc(r.emp.id)}')" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold shadow">💵 ยืนยันจ่าย</button>`}
                    </div>
                  </div>
                `;
              }).join('') || '<div class="text-center text-slate-400 py-8">ไม่มีพนักงานที่ใช้งานอยู่</div>'}
            </div>
          </div>
        </div>
      `;
    } else if (activeSubTab === 'employees') {
      const locs = getLocationsList();
      bodyHtml = `
        <div class="space-y-4">
          <div id="hr-emp-form-box" class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 text-xs">
            <h3 id="hr-emp-form-title" class="font-extrabold text-sm text-slate-900">➕ เพิ่ม / แก้ไขทะเบียนลูกจ้าง & ผูกแผนกต้นทุน</h3>
            <input id="hr-emp-edit-id" type="hidden" value="">
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <input id="hr-emp-id" type="text" placeholder="รหัส เช่น EMP03 (ว่าง=อัตโนมัติ)" class="px-3 py-2 border rounded-xl bg-slate-50 font-mono font-bold uppercase">
              <input id="hr-emp-name" type="text" placeholder="ชื่อ-ชื่อเล่นพนักงาน *" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              <input id="hr-emp-phone" type="tel" placeholder="เบอร์โทร *" class="px-3 py-2 border rounded-xl bg-slate-50 font-mono">
              <input id="hr-emp-pin" type="password" inputmode="numeric" placeholder="PIN เริ่มต้น 4-6 หลัก *" class="px-3 py-2 border rounded-xl bg-slate-50 font-mono font-bold">

              <select id="hr-emp-role" class="px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="farm_worker">🐔 คนงานเล้าไก่</option>
                <option value="grader">📦 พนักงานคัดไข่/คลัง</option>
                <option value="cashier">🛒 แคชเชียร์หน้าร้าน</option>
                <option value="driver">🚚 คนขับรถสายส่ง (ซิงก์สายส่งอัตโนมัติ)</option>
              </select>
              <select id="hr-emp-cc" class="px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="farm">ต้นทุนฝั่ง: ฟาร์มผลิต (Farm)</option>
                <option value="retail">ต้นทุนฝั่ง: หน้าร้าน (Retail)</option>
                <option value="delivery">ต้นทุนฝั่ง: ขนส่ง/สายส่ง (Delivery)</option>
              </select>
              <select id="hr-emp-wtype" class="px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="daily">ค่าแรงรายวัน</option>
                <option value="monthly">เงินเดือนรายเดือน</option>
                <option value="piece">รายชิ้น / งานเหมาอย่างเดียว</option>
              </select>
              <input id="hr-emp-wrate" type="number" min="0" value="400" placeholder="อัตราค่าแรง (บ.)" class="px-3 py-2 border rounded-xl bg-slate-50 font-extrabold text-emerald-700">

              <input id="hr-emp-ot" type="number" min="0" value="75" placeholder="OT (บ./ชม.)" class="px-3 py-2 border rounded-xl bg-slate-50">
              <input id="hr-emp-comm" type="number" step="0.5" min="0" value="0" placeholder="คอมฯ ส่งไข่ (บ./แผง)" class="px-3 py-2 border rounded-xl bg-slate-50">
              <select id="hr-emp-shift" class="px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="normal">กะปกติ (เข้า-ออก 1 รอบ)</option>
                <option value="split">กะแบ่งเช้า-บ่าย (เข้า-ออก 2 รอบ)</option>
              </select>
              <select id="hr-emp-status" class="px-3 py-2 border rounded-xl bg-white font-bold">
                <option value="ACTIVE">🟢 ปฏิบัติงานอยู่ (ACTIVE)</option>
                <option value="INACTIVE">🔴 ลาออก/พักงาน (INACTIVE)</option>
              </select>

              <div><label class="block text-[10px] text-slate-500">เวลาเริ่มงาน</label><input id="hr-emp-start" type="time" value="07:00" class="w-full px-3 py-1.5 border rounded-xl bg-slate-50 font-bold"></div>
              <div><label class="block text-[10px] text-slate-500">เวลาเลิกงาน</label><input id="hr-emp-end" type="time" value="17:00" class="w-full px-3 py-1.5 border rounded-xl bg-slate-50 font-bold"></div>
              <div class="col-span-2 flex items-end gap-2">
                <button type="button" onclick="EggHR.saveEmployeeForm()" class="flex-1 bg-slate-900 hover:bg-slate-800 text-amber-300 py-2.5 rounded-xl font-extrabold shadow">💾 บันทึกข้อมูลลูกจ้าง</button>
              </div>
            </div>
          </div>

          <!-- Employee Directory -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-2.5 text-xs">
            <h3 class="font-extrabold text-sm text-slate-900">👥 รายชื่อลูกจ้างทั้งหมด (${emps.length} คน)</h3>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              ${emps.map(e => `
                <div class="border rounded-2xl p-3 flex justify-between items-center gap-2 ${e.status === 'INACTIVE' ? 'opacity-50 bg-slate-100' : 'bg-slate-50'}">
                  <div>
                    <div class="font-extrabold text-slate-900">${C.esc(e.name)} <span class="font-mono text-slate-500">(${C.esc(e.id)})</span></div>
                    <div class="text-[11px] text-slate-600">${C.esc((C.ROLES[e.role] && C.ROLES[e.role].badge) || e.role)} • แผนก ${C.esc(e.costCenter)} • ${C.fmtMoney(e.wageRate)} บ./${e.wageType === 'monthly' ? 'เดือน' : (e.wageType === 'piece' ? 'เหมา' : 'วัน')}</div>
                    <div class="text-[10px] text-slate-400">📞 ${C.esc(e.phone || '-')} • กะ ${e.shiftStart || '07:00'}–${e.shiftEnd || '17:00'}</div>
                  </div>
                  <button type="button" onclick="EggHR.editEmployee('${C.esc(e.id)}')" class="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-950 font-bold shrink-0">แก้ไข</button>
                </div>
              `).join('') || '<div class="col-span-full text-center text-slate-400 py-6">ยังไม่มีรายชื่อลูกจ้าง</div>'}
            </div>
          </div>

          <!-- GPS Geofence Locations & Cleanup -->
          <div class="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3 text-xs">
            <div class="flex flex-wrap justify-between items-center gap-2">
              <h3 class="font-extrabold text-sm text-slate-900">📍 จุดพิกัดลงเวลา GPS (รองรับหลายจุด เช่น ฟาร์มหลัก + หน้าร้าน)</h3>
              <button type="button" onclick="EggHR.fillCurrentGPSForLocation()" class="px-3.5 py-1.5 rounded-full bg-sky-600 text-white font-bold">📡 ดึงพิกัดฉันตอนนี้</button>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <input id="hr-loc-name" type="text" placeholder="ชื่อจุด เช่น ฟาร์มหลัก *" class="col-span-2 sm:col-span-1 px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              <input id="hr-loc-lat" type="number" step="any" placeholder="Latitude *" class="px-3 py-2 border rounded-xl bg-slate-50 font-mono">
              <input id="hr-loc-lng" type="number" step="any" placeholder="Longitude *" class="px-3 py-2 border rounded-xl bg-slate-50 font-mono">
              <input id="hr-loc-rad" type="number" value="200" placeholder="รัศมี (เมตร)" class="px-3 py-2 border rounded-xl bg-slate-50 font-bold">
              <button type="button" onclick="EggHR.saveLocationPin()" class="col-span-2 sm:col-span-1 bg-emerald-600 text-white py-2 rounded-xl font-extrabold">+ เพิ่มจุด GPS</button>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${locs.map(l => `
                <div class="flex justify-between items-center bg-slate-50 border rounded-xl px-3 py-2">
                  <div><strong>📍 ${C.esc(l.name)}</strong> <span class="font-mono text-[10px] text-slate-500">(${l.lat}, ${l.lng} • รัศมี ${l.radiusM} ม.)</span></div>
                  <button type="button" onclick="EggHR.removeLocationPin('${C.esc(l.id)}')" class="text-rose-600 font-bold px-2">ลบ</button>
                </div>
              `).join('') || '<div class="col-span-full text-slate-400 text-center py-2">ยังไม่มีจุดพิกัด GPS (หากไม่ตั้งไว้ พนักงานจะลงเวลาได้ทุกที่)</div>'}
            </div>
            <div class="pt-2 border-t flex justify-end">
              <button type="button" onclick="EggHR.cleanupOldAttendance()" class="px-3.5 py-1.5 rounded-xl bg-rose-50 text-rose-700 font-bold">🧹 ล้างประวัติลงเวลาที่เก่ากว่า 1 ปี</button>
            </div>
          </div>
        </div>
      `;
    }

    root.innerHTML = `
      <div class="space-y-4">
        <div class="flex gap-1.5 overflow-x-auto pb-1">
          ${subTabs.map(([id, label]) => `
            <button type="button" onclick="EggHR.setSubTab('${id}')" class="px-3.5 py-2 rounded-full text-xs font-extrabold whitespace-nowrap transition ${activeSubTab === id ? 'bg-slate-900 text-amber-300 shadow' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'}">${label}</button>
          `).join('')}
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  global.EggHR = {
    renderHR,
    setSubTab,
    setSelectedDate,
    applyPayPeriodPreset,
    setCustomPayRange,
    saveEmployeeForm,
    editEmployee,
    saveLocationPin,
    fillCurrentGPSForLocation,
    removeLocationPin,
    runDailyAbsenceCheck,
    manualEditAttendance,
    handleRequestDecision,
    submitCashAdvance,
    submitPiecework,
    settleEmployeePayroll,
    printWageSlip,
    exportHRCSV,
    cleanupOldAttendance
  };
})(window);