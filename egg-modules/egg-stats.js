/* ============================================================================
 * SAPSONG HUB — Egg Customer Analytics, Size Charts & Export/LINE Share Module
 * File: egg-modules/egg-stats.js
 * Mounted inside egg-admin.html tab #view-stats -> #mount-stats
 * Features:
 *  - Per-customer deep dive ("นายเอซื้อไข่เท่าไหร่ ไซส์ไหน กี่แผง/ฟอง ยังไง")
 *  - Date presets (Today, 7d, Month, Year, All, Custom Start-End Date)
 *  - Inline Crisp SVG Charts (Size Bar Chart, Size Donut Chart, Sales Trend Chart,
 *    Payment Method & Channel Breakdown) — zero CDN failure, works offline & prints sharp
 *  - Customer × Egg Size Cross-Tab Matrix
 *  - 1-Click Print / Save PDF (@media print sheet), Download HD PNG (html2canvas),
 *    Send Image to LINE (Web Share API Level 2 on Mobile + Text/PNG fallback on Desktop),
 *    and Export CSV (UTF-8 BOM Excel-compatible)
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.EggStats) return;

  const CHART_COLORS = [
    '#B45309', '#111111', '#059669', '#0284C7', '#7C3AED',
    '#DC2626', '#D97706', '#0D9488', '#4F46E5', '#65A30D', '#64748B'
  ];

  const PAY_LABELS = {
    cash:      '💵 เงินสด',
    promptpay: '📱 โอนพร้อมเพย์ / QR',
    transfer:  '🏦 โอนธนาคาร',
    credit:    '💳 เครดิต/ค้างจ่าย',
    wallet:    '👛 กระเป๋าเงินล่วงหน้า',
    cod:       '🚚 เก็บเงินปลายทาง'
  };

  const CHANNEL_LABELS = {
    pos:    '🛒 หน้าร้าน POS',
    online: '📱 สั่งออนไลน์',
    route:  '🚚 สายส่ง/รถวิ่ง',
    phone:  '📞 โทรสั่ง'
  };

  const state = {
    rangePreset: 'month', // 'today' | '7d' | 'month' | 'year' | 'all' | 'custom'
    startYMD: '',
    endYMD: '',
    customerKey: 'ALL',   // 'ALL' | normalized customer key
    customerSearch: '',
    channelFilter: 'ALL',
    mountId: 'mount-stats',
    lastSummaryText: ''
  };

  function getCore() { return global.EggCore; }

  function ensurePrintStyles() {
    if (document.getElementById('egg-stats-css')) return;
    const st = document.createElement('style');
    st.id = 'egg-stats-css';
    st.textContent = `
      .es-tnum { font-family: 'Plus Jakarta Sans', 'Prompt', sans-serif; font-variant-numeric: tabular-nums; font-feature-settings: "tnum"; }
      .es-card { background: #FFFFFF; border: 1px solid rgba(0, 0, 0, 0.08); border-radius: 22px; padding: 16px; }
      .es-pill { padding: 6px 13px; border-radius: 9999px; font-size: 12px; font-weight: 700; border: 1px solid rgba(0,0,0,0.10); background: #FFFFFF; color: #374151; cursor: pointer; white-space: nowrap; transition: all .15s; }
      .es-pill.active { background: #111111; color: #FFFFFF; border-color: #111111; }
      .es-btn { display: inline-flex; align-items: center; gap: 6px; padding: 8px 14px; border-radius: 9999px; font-size: 12px; font-weight: 700; border: 1px solid rgba(0,0,0,0.10); background: #FFFFFF; color: #111111; cursor: pointer; white-space: nowrap; }
      .es-btn:hover { background: #F3F4F6; }
      .es-btn-ink { background: #111111; color: #FFFFFF; border-color: #111111; }
      .es-btn-ink:hover { background: #27272A; }
      .es-btn-line { background: #06C755; color: #FFFFFF; border-color: #06C755; }
      .es-btn-line:hover { background: #05A848; }
      body.egg-dark .es-card { background: #18181B !important; border-color: rgba(255,255,255,0.10) !important; color: #F8FAFC !important; }
      body.egg-dark #egg-stats-report-sheet { background: #18181B !important; color: #F8FAFC !important; }
      @media print {
        body.egg-stats-printing #ss-sidebar,
        body.egg-stats-printing #ss-topbar,
        body.egg-stats-printing #ss-mobile-backdrop,
        body.egg-stats-printing #hub-broadcast-banner,
        body.egg-stats-printing #ops-alerts-bar,
        body.egg-stats-printing #deferred-refresh-bar,
        body.egg-stats-printing .es-no-print,
        body.egg-stats-printing #sapsong-pwa-bar,
        body.egg-stats-printing #bt-reconnect-bar,
        body.egg-stats-printing #sapsong-bt-reconnect-bar {
          display: none !important;
        }
        body.egg-stats-printing,
        body.egg-stats-printing #ss-shell,
        body.egg-stats-printing #ss-main-col,
        body.egg-stats-printing main,
        body.egg-stats-printing #view-stats,
        body.egg-stats-printing #mount-stats {
          display: block !important;
          width: 100% !important;
          max-width: 100% !important;
          padding: 0 !important;
          margin: 0 !important;
          background: #FFFFFF !important;
          color: #111111 !important;
        }
        body.egg-stats-printing #egg-stats-report-sheet {
          border: none !important;
          box-shadow: none !important;
          padding: 6mm !important;
          border-radius: 0 !important;
          background: #FFFFFF !important;
          color: #111111 !important;
        }
        body.egg-stats-printing .es-card {
          break-inside: avoid;
          page-break-inside: avoid;
          border: 1px solid #E5E7EB !important;
        }
      }
    `;
    document.head.appendChild(st);
  }

  function getDateBounds() {
    const C = getCore();
    const today = C.formatLocalYMD();
    const now = new Date();
    if (state.rangePreset === 'today') return { start: today, end: today, label: `วันนี้ (${today})` };
    if (state.rangePreset === '7d') {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
      const s = C.formatLocalYMD(d);
      return { start: s, end: today, label: `7 วันล่าสุด (${s} ถึง ${today})` };
    }
    if (state.rangePreset === 'month') {
      const s = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      return { start: s, end: today, label: `เดือนนี้ (${s} ถึง ${today})` };
    }
    if (state.rangePreset === 'year') {
      const s = `${now.getFullYear()}-01-01`;
      return { start: s, end: today, label: `ปี ${now.getFullYear() + 543}` };
    }
    if (state.rangePreset === 'custom') {
      return {
        start: state.startYMD || '2000-01-01',
        end: state.endYMD || today,
        label: `ช่วง ${state.startYMD || '-'} ถึง ${state.endYMD || today}`
      };
    }
    return { start: '1970-01-01', end: '9999-12-31', label: 'ข้อมูลทั้งหมด' };
  }

  function resolveCustomerKey(o) {
    const C = getCore();
    const ph = C.normalizePhone(o.customerPhone || '');
    if (ph) return 'P:' + ph;
    const nm = String(o.customerName || 'ลูกค้าหน้าร้าน (POS)').trim();
    return 'N:' + nm.toLowerCase();
  }

  function resolveOrderTotal(o) {
    const C = getCore();
    return Math.max(0, C.num(o.grandPayable || o.total || o.goodsTotal || o.totalAmount || 0));
  }

  function resolveGradeName(it) {
    const C = getCore();
    if (it.gradeId && C.state.grades && C.state.grades[it.gradeId] && C.state.grades[it.gradeId].name) {
      return C.state.grades[it.gradeId].name;
    }
    if (it.gradeId && C.DEFAULT_GRADES && C.DEFAULT_GRADES[it.gradeId]) {
      return C.DEFAULT_GRADES[it.gradeId].name;
    }
    return String(it.name || it.gradeId || 'อื่นๆ').trim();
  }

  function collectAnalytics() {
    const C = getCore();
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const ept = Math.max(1, C.num(cfg.eggsPerTray, 30));
    const bounds = getDateBounds();

    const allValidOrders = Object.entries(C.state.orders || {})
      .map(([key, o]) => o ? Object.assign({ _key: key }, o) : null)
      .filter(o => o && o.status !== 'cancelled')
      .map(o => {
        const ymd = C.formatLocalYMD(o.createdAt || Date.now());
        return Object.assign(o, { _ymd: ymd, _custKey: resolveCustomerKey(o), _amt: resolveOrderTotal(o) });
      })
      .filter(o => o._ymd >= bounds.start && o._ymd <= bounds.end)
      .filter(o => state.channelFilter === 'ALL' || (o.channel || 'pos') === state.channelFilter)
      .sort((a, b) => C.num(b.createdAt) - C.num(a.createdAt));

    // Build customer catalog for selector dropdown (from orders + CRM customers)
    const custCatalogMap = new Map();
    Object.entries(C.state.customers || {}).forEach(([ph, c]) => {
      if (!c) return;
      const k = 'P:' + C.normalizePhone(ph);
      custCatalogMap.set(k, { key: k, name: c.name || ph, phone: C.normalizePhone(ph), orderCount: 0, totalAmt: 0, totalEggs: 0, lastYmd: '', sizes: {}, payCounts: {} });
    });

    allValidOrders.forEach(o => {
      const ck = o._custKey;
      const ph = C.normalizePhone(o.customerPhone || '');
      if (!custCatalogMap.has(ck)) {
        custCatalogMap.set(ck, {
          key: ck,
          name: String(o.customerName || (ph || 'ลูกค้าหน้าร้าน (POS)')).trim(),
          phone: ph,
          orderCount: 0, totalAmt: 0, totalEggs: 0, lastYmd: '', sizes: {}, payCounts: {}
        });
      }
      const rec = custCatalogMap.get(ck);
      if (o.customerName && (!rec.name || rec.name === rec.phone)) rec.name = o.customerName;
      rec.orderCount += 1;
      rec.totalAmt += o._amt;
      if (!rec.lastYmd || o._ymd > rec.lastYmd) rec.lastYmd = o._ymd;
      const pm = o.payMethod || 'cash';
      rec.payCounts[pm] = (rec.payCounts[pm] || 0) + 1;

      const items = Array.isArray(o.items) ? o.items : (o.items && typeof o.items === 'object' ? Object.values(o.items) : []);
      items.forEach(it => {
        if (!it) return;
        const eggs = C.num(it.eggsCount) || C.unitToEggs(it.qty || 0, it.unit || 'tray', cfg);
        rec.totalEggs += eggs;
        const gn = resolveGradeName(it);
        if (!rec.sizes[gn]) rec.sizes[gn] = { name: gn, eggs: 0, trays: 0, amount: 0, kg: 0 };
        rec.sizes[gn].eggs += eggs;
        rec.sizes[gn].trays += (eggs / ept);
        rec.sizes[gn].amount += C.num(it.total || (C.num(it.qty) * C.num(it.unitPrice)));
        if (it.unit === 'kg') rec.sizes[gn].kg += C.num(it.qty);
      });
    });

    const customersSorted = Array.from(custCatalogMap.values())
      .filter(c => c.orderCount > 0)
      .sort((a, b) => b.totalAmt - a.totalAmt);

    // Filter orders for active customer selection
    const orders = state.customerKey === 'ALL'
      ? allValidOrders
      : allValidOrders.filter(o => o._custKey === state.customerKey);

    let totalAmt = 0, totalEggs = 0, totalTraysOut = 0, totalTraysRet = 0;
    const sizeMap = {};
    const payMap = {};
    const channelMap = {};
    const trendMap = {};
    const useMonthlyTrend = orders.length > 0 && (() => {
      const ds = orders.map(o => o._ymd).sort();
      return C.daysBetween(ds[0], ds[ds.length - 1]) > 45;
    })();

    orders.forEach(o => {
      totalAmt += o._amt;
      totalTraysOut += C.num(o.traysOut);
      totalTraysRet += C.num(o.traysReturned);
      const pm = o.payMethod || 'cash';
      if (!payMap[pm]) payMap[pm] = { key: pm, label: PAY_LABELS[pm] || pm, count: 0, amount: 0 };
      payMap[pm].count += 1;
      payMap[pm].amount += o._amt;

      const ch = o.channel || 'pos';
      if (!channelMap[ch]) channelMap[ch] = { key: ch, label: CHANNEL_LABELS[ch] || ch, count: 0, amount: 0 };
      channelMap[ch].count += 1;
      channelMap[ch].amount += o._amt;

      const tk = useMonthlyTrend ? o._ymd.slice(0, 7) : o._ymd;
      if (!trendMap[tk]) trendMap[tk] = { key: tk, amount: 0, eggs: 0, count: 0 };
      trendMap[tk].amount += o._amt;
      trendMap[tk].count += 1;

      const items = Array.isArray(o.items) ? o.items : (o.items && typeof o.items === 'object' ? Object.values(o.items) : []);
      items.forEach(it => {
        if (!it) return;
        const eggs = C.num(it.eggsCount) || C.unitToEggs(it.qty || 0, it.unit || 'tray', cfg);
        totalEggs += eggs;
        trendMap[tk].eggs += eggs;
        const gn = resolveGradeName(it);
        if (!sizeMap[gn]) sizeMap[gn] = { name: gn, eggs: 0, trays: 0, amount: 0, kg: 0, orderCount: 0 };
        sizeMap[gn].eggs += eggs;
        sizeMap[gn].trays += (eggs / ept);
        sizeMap[gn].amount += C.num(it.total || (C.num(it.qty) * C.num(it.unitPrice)));
        if (it.unit === 'kg') sizeMap[gn].kg += C.num(it.qty);
        sizeMap[gn].orderCount += 1;
      });
    });

    const sizes = Object.values(sizeMap).sort((a, b) => b.eggs - a.eggs || b.amount - a.amount);
    const payments = Object.values(payMap).sort((a, b) => b.amount - a.amount);
    const channels = Object.values(channelMap).sort((a, b) => b.amount - a.amount);
    const trend = Object.values(trendMap).sort((a, b) => a.key.localeCompare(b.key)).slice(-14);

    // Average days between orders for selected customer
    let avgGapDays = 0;
    if (orders.length >= 2) {
      const ds = orders.map(o => o._ymd).sort();
      const span = Math.max(1, C.daysBetween(ds[0], ds[ds.length - 1]));
      avgGapDays = +(span / (orders.length - 1)).toFixed(1);
    }

    const selectedCust = state.customerKey === 'ALL'
      ? null
      : (custCatalogMap.get(state.customerKey) || { name: state.customerKey, phone: '' });

    return {
      ept,
      bounds,
      orders,
      allValidOrders,
      customersSorted,
      selectedCust,
      totalAmt,
      totalEggs,
      totalTrays: totalEggs / ept,
      totalTraysOut,
      totalTraysRet,
      sizes,
      payments,
      channels,
      trend,
      useMonthlyTrend,
      avgGapDays
    };
  }

  // ==================== Pure Inline SVG Charts (Offline & html2canvas safe) ====================
  function buildSizeBarSvg(sizes) {
    const C = getCore();
    if (!sizes.length) return `<div class="text-center text-xs text-slate-400 py-8">ยังไม่มีข้อมูลการซื้อตามไซส์ไข่ในช่วงนี้</div>`;
    const top = sizes.slice(0, 8);
    const maxVal = Math.max(1, ...top.map(s => s.trays));
    const W = 520, rowH = 34, padL = 108, padR = 110, padT = 10, H = padT + top.length * rowH + 10;
    const barMaxW = W - padL - padR;
    const rows = top.map((s, i) => {
      const y = padT + i * rowH;
      const bw = Math.max(4, Math.round((s.trays / maxVal) * barMaxW));
      const color = CHART_COLORS[i % CHART_COLORS.length];
      const lbl = s.name.length > 14 ? s.name.slice(0, 14) + '…' : s.name;
      return `
        <text x="${padL - 8}" y="${y + 19}" text-anchor="end" font-size="11.5" font-weight="700" fill="#1F2937">${C.esc(lbl)}</text>
        <rect x="${padL}" y="${y + 6}" width="${barMaxW}" height="18" rx="9" fill="#F3F4F6"/>
        <rect x="${padL}" y="${y + 6}" width="${bw}" height="18" rx="9" fill="${color}"/>
        <text x="${padL + bw + 8}" y="${y + 19}" font-size="11" font-weight="700" fill="#111111">${s.trays.toFixed(1).replace(/\.0$/, '')} แผง (${Math.round(s.eggs).toLocaleString()} ฟ.)</text>
      `;
    }).join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="display:block;width:100%;max-width:${W}px;height:auto;font-family:Prompt,sans-serif;" xmlns="http://www.w3.org/2000/svg">${rows}</svg>`;
  }

  function buildSizeDonutSvg(sizes, totalEggs) {
    const C = getCore();
    if (!sizes.length || totalEggs <= 0) return `<div class="text-center text-xs text-slate-400 py-8">ไม่มีข้อมูลสัดส่วน</div>`;
    const top = sizes.slice(0, 6);
    const otherEggs = sizes.slice(6).reduce((a, b) => a + b.eggs, 0);
    const slices = otherEggs > 0 ? [...top, { name: 'ไซส์อื่นๆ', eggs: otherEggs }] : top;
    const R = 64, cx = 82, cy = 82, strokeW = 24, circ = 2 * Math.PI * R;
    let offset = 0;
    const arcs = slices.map((s, i) => {
      const frac = s.eggs / totalEggs;
      const dash = frac * circ;
      const color = CHART_COLORS[i % CHART_COLORS.length];
      const svg = `<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${color}" stroke-width="${strokeW}" stroke-dasharray="${dash.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`;
      offset += dash;
      return svg;
    }).join('');
    const legend = slices.map((s, i) => {
      const pct = Math.round((s.eggs / totalEggs) * 100);
      const color = CHART_COLORS[i % CHART_COLORS.length];
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;">
          <div style="display:flex;align-items:center;gap:6px;min-width:0;">
            <span style="width:10px;height:10px;border-radius:3px;background:${color};flex-shrink:0;display:inline-block;"></span>
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600;">${C.esc(s.name)}</span>
          </div>
          <span class="es-tnum" style="font-weight:800;white-space:nowrap;">${pct}%</span>
        </div>`;
    }).join('');
    return `
      <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;justify-content:center;">
        <svg viewBox="0 0 164 164" width="152" height="152" style="flex-shrink:0;font-family:Prompt,sans-serif;" xmlns="http://www.w3.org/2000/svg">
          <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#F3F4F6" stroke-width="${strokeW}"/>
          ${arcs}
          <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="11" fill="#6B7280" font-weight="600">รวมทั้งหมด</text>
          <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="14" fill="#111111" font-weight="800">${Math.round(totalEggs).toLocaleString()}</text>
          <text x="${cx}" y="${cy + 27}" text-anchor="middle" font-size="9.5" fill="#6B7280">ฟอง</text>
        </svg>
        <div style="flex:1;min-width:140px;display:flex;flex-direction:column;gap:5px;">${legend}</div>
      </div>`;
  }

  function buildTrendSvg(trend, isMonthly) {
    const C = getCore();
    if (!trend.length) return `<div class="text-center text-xs text-slate-400 py-8">ยังไม่มีกราฟแนวโน้มในช่วงนี้</div>`;
    const W = 540, H = 190, padL = 16, padR = 16, padT = 26, padB = 34;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const maxAmt = Math.max(1, ...trend.map(t => t.amount));
    const slotW = plotW / trend.length;
    const barW = Math.min(34, Math.max(12, slotW * 0.62));
    const bars = trend.map((t, i) => {
      const bh = Math.max(4, Math.round((t.amount / maxAmt) * plotH));
      const x = padL + i * slotW + (slotW - barW) / 2;
      const y = padT + plotH - bh;
      const lbl = isMonthly ? t.key.slice(2) : t.key.slice(5);
      const valTxt = t.amount >= 1000 ? (t.amount / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : Math.round(t.amount);
      return `
        <rect x="${x.toFixed(1)}" y="${y}" width="${barW.toFixed(1)}" height="${bh}" rx="6" fill="#111111"/>
        <text x="${(x + barW / 2).toFixed(1)}" y="${Math.max(12, y - 5)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#B45309">${valTxt}</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${H - 12}" text-anchor="middle" font-size="9.5" font-weight="600" fill="#6B7280">${C.esc(lbl)}</text>
      `;
    }).join('');
    return `
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="display:block;width:100%;max-width:${W}px;height:auto;font-family:Prompt,sans-serif;" xmlns="http://www.w3.org/2000/svg">
        <line x1="${padL}" y1="${padT + plotH}" x2="${W - padR}" y2="${padT + plotH}" stroke="#E5E7EB" stroke-width="1"/>
        ${bars}
      </svg>`;
  }

  function buildShareText(data) {
    const C = getCore();
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const farmName = cfg.farmName || C.SHOP_ID;
    const who = data.selectedCust
      ? `${data.selectedCust.name}${data.selectedCust.phone ? ` (${data.selectedCust.phone})` : ''}`
      : 'ลูกค้าทั้งหมด';
    const topLines = data.sizes.slice(0, 6).map((s, i) =>
      `  ${i + 1}. ${s.name}: ${s.trays.toFixed(1).replace(/\.0$/, '')} แผง (${Math.round(s.eggs).toLocaleString()} ฟอง) = ${C.fmtMoney(s.amount)} ฿`
    );
    const payLines = data.payments.map(p => `  • ${p.label.replace(/^[^\s]+\s/, '')}: ${C.fmtMoney(p.amount)} ฿ (${p.count} บิล)`);
    return [
      `📊 สรุปสถิติการซื้อไข่ — ${farmName}`,
      `👤 ลูกค้า: ${who}`,
      `📅 ช่วงเวลา: ${data.bounds.label}`,
      `━━━━━━━━━━━━━━`,
      `💰 ยอดซื้อรวม: ${C.fmtMoney(data.totalAmt)} บาท`,
      `🥚 จำนวนไข่รวม: ${data.totalTrays.toFixed(1).replace(/\.0$/, '')} แผง (${Math.round(data.totalEggs).toLocaleString()} ฟอง)`,
      `🧾 จำนวนบิล: ${data.orders.length} บิล${data.avgGapDays > 0 ? ` (เฉลี่ยทุก ${data.avgGapDays} วัน)` : ''}`,
      topLines.length ? `\n📦 แยกตามไซส์/เบอร์ไข่:\n${topLines.join('\n')}` : '',
      payLines.length ? `\n💳 ช่องทางการชำระเงิน:\n${payLines.join('\n')}` : '',
      `\nสร้างโดย SAPSONG HUB`
    ].filter(Boolean).join('\n');
  }

  function renderStats(mountId) {
    if (mountId) state.mountId = mountId;
    ensurePrintStyles();
    const C = getCore();
    const host = document.getElementById(state.mountId);
    if (!host || !C) return;

    const data = collectAnalytics();
    state.lastSummaryText = buildShareText(data);
    const cfg = C.state.config || C.DEFAULT_CONFIG;
    const farmName = cfg.farmName || C.SHOP_ID;
    const whoTitle = data.selectedCust
      ? `${data.selectedCust.name}${data.selectedCust.phone ? ` (${data.selectedCust.phone})` : ''}`
      : 'ลูกค้าทั้งหมดของร้าน';
    const topSize = data.sizes[0] || null;
    const custSearchLow = state.customerSearch.trim().toLowerCase();
    const custDropdownList = data.customersSorted.filter(c =>
      !custSearchLow || c.name.toLowerCase().includes(custSearchLow) || c.phone.includes(custSearchLow)
    );

    // Build Customer × Top 5 Sizes cross-tab
    const top5Sizes = data.sizes.slice(0, 5).map(s => s.name);

    host.innerHTML = `
      <div class="space-y-4">
        <!-- Toolbar & Export Controls (Hidden on Print / PNG capture) -->
        <div class="es-card es-no-print space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-extrabold text-slate-900">📊 สถิติการซื้อไข่รายลูกค้า &amp; กราฟวิเคราะห์ไซส์ไข่</h2>
              <p class="text-xs text-slate-500">ดูได้ทันทีว่าใครซื้อไข่เท่าไหร่ เบอร์/ไซส์ไหน จ่ายแบบไหน พร้อมส่งรูป/PDF เข้า LINE ได้ในคลิกเดียว</p>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <button type="button" class="es-btn es-btn-ink" onclick="EggStats.printPDF()">🖨️ พิมพ์ / PDF</button>
              <button type="button" class="es-btn" onclick="EggStats.downloadPNG()">🖼️ บันทึกรูป PNG</button>
              <button type="button" class="es-btn es-btn-line" onclick="EggStats.shareLINE()">💚 ส่งเข้า LINE</button>
              <button type="button" class="es-btn" onclick="EggStats.exportCSV()">📥 CSV</button>
            </div>
          </div>

          <!-- Date Presets -->
          <div class="flex flex-wrap items-center gap-1.5">
            ${[
              ['today', 'วันนี้'],
              ['7d', '7 วันล่าสุด'],
              ['month', 'เดือนนี้'],
              ['year', 'ปีนี้'],
              ['all', 'ทั้งหมด'],
              ['custom', 'กำหนดวันที่เอง']
            ].map(([k, lbl]) => `<button type="button" class="es-pill ${state.rangePreset === k ? 'active' : ''}" onclick="EggStats.setRange('${k}')">${lbl}</button>`).join('')}
          </div>

          ${state.rangePreset === 'custom' ? `
            <div class="flex flex-wrap items-center gap-2 text-xs">
              <label class="font-bold">ตั้งแต่:</label>
              <input type="date" value="${C.esc(state.startYMD)}" onchange="EggStats.setCustomDate('start', this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50">
              <label class="font-bold">ถึง:</label>
              <input type="date" value="${C.esc(state.endYMD)}" onchange="EggStats.setCustomDate('end', this.value)" class="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50">
            </div>
          ` : ''}

          <!-- Customer Filter & Channel Filter -->
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <input id="egg-stats-cust-search" type="search" value="${C.esc(state.customerSearch)}" oninput="EggStats.setCustSearch(this.value)" placeholder="🔍 ค้นหาชื่อ/เบอร์ลูกค้า (เช่น นายเอ)..." class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:border-slate-900">
            <select onchange="EggStats.selectCustomer(this.value)" class="px-3.5 py-2 rounded-xl border border-slate-200 bg-white font-bold outline-none focus:border-slate-900">
              <option value="ALL" ${state.customerKey === 'ALL' ? 'selected' : ''}>👥 ลูกค้าทั้งหมด (${data.customersSorted.length} ราย)</option>
              ${custDropdownList.map(c => `<option value="${C.esc(c.key)}" ${state.customerKey === c.key ? 'selected' : ''}>👤 ${C.esc(c.name)}${c.phone ? ` (${C.esc(c.phone)})` : ''} — ${C.fmtMoney(c.totalAmt)} ฿</option>`).join('')}
            </select>
            <select onchange="EggStats.setChannel(this.value)" class="px-3.5 py-2 rounded-xl border border-slate-200 bg-white font-bold outline-none focus:border-slate-900">
              <option value="ALL" ${state.channelFilter === 'ALL' ? 'selected' : ''}>📡 ทุกช่องทางขาย</option>
              <option value="pos" ${state.channelFilter === 'pos' ? 'selected' : ''}>🛒 หน้าร้าน POS</option>
              <option value="online" ${state.channelFilter === 'online' ? 'selected' : ''}>📱 สั่งออนไลน์</option>
              <option value="route" ${state.channelFilter === 'route' ? 'selected' : ''}>🚚 สายส่ง/รถวิ่ง</option>
            </select>
          </div>
          ${state.customerKey !== 'ALL' ? `<button type="button" onclick="EggStats.selectCustomer('ALL')" class="text-xs font-bold text-amber-700 underline">← กลับไปดูภาพรวมลูกค้าทั้งหมด</button>` : ''}
        </div>

        <!-- ==================== PRINTABLE / CAPTUREABLE REPORT SHEET ==================== -->
        <div id="egg-stats-report-sheet" class="bg-white border border-black/10 rounded-[26px] p-5 sm:p-6 space-y-5">
          <!-- Report Header -->
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-black/10 pb-4">
            <div class="flex items-center gap-3 min-w-0">
              ${cfg.shopLogo ? `<img src="${C.esc(cfg.shopLogo)}" class="w-12 h-12 rounded-2xl object-cover border shrink-0">` : `<div class="w-12 h-12 rounded-2xl bg-amber-100 flex items-center justify-center text-2xl shrink-0">🥚</div>`}
              <div class="min-w-0">
                <div class="text-xs font-bold text-amber-800 uppercase tracking-wider">Egg Sales Analytics Report</div>
                <h3 class="text-lg font-extrabold text-slate-900 truncate">${C.esc(farmName)} — ${C.esc(whoTitle)}</h3>
                <div class="text-xs text-slate-500">📅 ช่วงเวลา: ${C.esc(data.bounds.label)} • พิมพ์เมื่อ: ${new Date().toLocaleString('th-TH')}</div>
              </div>
            </div>
            <div class="text-right">
              <span class="inline-block px-3 py-1 rounded-full bg-slate-900 text-white text-xs font-bold">${data.selectedCust ? 'รายงานเฉพาะลูกค้า' : 'รายงานภาพรวมร้าน'}</span>
            </div>
          </div>

          <!-- 4 KPI Cards -->
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="bg-[#F7F7F5] rounded-2xl p-3.5">
              <div class="text-[11px] font-semibold text-slate-500">ยอดซื้อรวมสุทธิ</div>
              <div class="es-tnum text-2xl font-extrabold text-slate-900 mt-1">฿${C.fmtMoney(data.totalAmt)}</div>
              <div class="text-[10.5px] text-slate-500 mt-0.5">${data.orders.length} บิล</div>
            </div>
            <div class="bg-[#F7F7F5] rounded-2xl p-3.5">
              <div class="text-[11px] font-semibold text-slate-500">จำนวนไข่ที่ซื้อรวม</div>
              <div class="es-tnum text-2xl font-extrabold text-amber-700 mt-1">${data.totalTrays.toFixed(1).replace(/\.0$/, '')} <span class="text-sm font-bold">แผง</span></div>
              <div class="text-[10.5px] text-slate-500 mt-0.5 es-tnum">${Math.round(data.totalEggs).toLocaleString()} ฟอง (${data.ept} ฟ./แผง)</div>
            </div>
            <div class="bg-[#F7F7F5] rounded-2xl p-3.5">
              <div class="text-[11px] font-semibold text-slate-500">ไซส์/เบอร์ที่ซื้อมากที่สุด</div>
              <div class="text-base font-extrabold text-slate-900 mt-1 truncate">${topSize ? C.esc(topSize.name) : '-'}</div>
              <div class="text-[10.5px] text-slate-500 mt-0.5 es-tnum">${topSize ? `${topSize.trays.toFixed(1).replace(/\.0$/, '')} แผง (${Math.round((topSize.eggs / Math.max(1, data.totalEggs)) * 100)}%)` : 'ยังไม่มีข้อมูล'}</div>
            </div>
            <div class="bg-[#F7F7F5] rounded-2xl p-3.5">
              <div class="text-[11px] font-semibold text-slate-500">เฉลี่ยต่อบิล / ความถี่</div>
              <div class="es-tnum text-2xl font-extrabold text-emerald-700 mt-1">฿${C.fmtMoney(data.orders.length ? data.totalAmt / data.orders.length : 0)}</div>
              <div class="text-[10.5px] text-slate-500 mt-0.5">${data.avgGapDays > 0 ? `ซื้อเฉลี่ยทุก ${data.avgGapDays} วัน` : `ยืมแผง ${data.totalTraysOut} / คืน ${data.totalTraysRet}`}</div>
            </div>
          </div>

          <!-- Charts Row 1: Size Bar + Size Donut -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div class="border border-black/10 rounded-2xl p-4 space-y-2">
              <h4 class="text-sm font-extrabold text-slate-900">📊 กราฟแท่งยอดซื้อแยกตามไซส์/เบอร์ไข่</h4>
              ${buildSizeBarSvg(data.sizes)}
            </div>
            <div class="border border-black/10 rounded-2xl p-4 space-y-2">
              <h4 class="text-sm font-extrabold text-slate-900">🍩 แผนภูมิสัดส่วนไซส์ไข่ (%)</h4>
              ${buildSizeDonutSvg(data.sizes, data.totalEggs)}
            </div>
          </div>

          <!-- Charts Row 2: Sales Trend + Payment & Channel Breakdown -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div class="border border-black/10 rounded-2xl p-4 space-y-2">
              <h4 class="text-sm font-extrabold text-slate-900">📈 กราฟแนวโน้มยอดซื้อ (${data.useMonthlyTrend ? 'รายเดือน' : 'รายวัน'})</h4>
              ${buildTrendSvg(data.trend, data.useMonthlyTrend)}
            </div>
            <div class="border border-black/10 rounded-2xl p-4 space-y-3">
              <h4 class="text-sm font-extrabold text-slate-900">💳 วิธีชำระเงิน &amp; ช่องทางการซื้อ</h4>
              <div class="space-y-2">
                ${data.payments.length ? data.payments.map(p => {
                  const pct = Math.round((p.amount / Math.max(1, data.totalAmt)) * 100);
                  return `
                    <div class="text-xs space-y-1">
                      <div class="flex justify-between"><span><strong>${C.esc(p.label)}</strong> (${p.count} บิล)</span><span class="es-tnum font-bold">฿${C.fmtMoney(p.amount)} (${pct}%)</span></div>
                      <div class="h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-slate-900 rounded-full" style="width:${pct}%"></div></div>
                    </div>`;
                }).join('') : '<div class="text-xs text-slate-400">ยังไม่มีข้อมูล</div>'}
              </div>
              <div class="pt-2 border-t border-black/10 flex flex-wrap gap-2">
                ${data.channels.map(ch => `<span class="px-2.5 py-1 rounded-full bg-slate-100 text-[11px] font-bold">${C.esc(ch.label)}: ${ch.count} บิล (฿${C.fmtMoney(ch.amount)})</span>`).join('')}
              </div>
            </div>
          </div>

          <!-- Size Detail Table -->
          <div class="border border-black/10 rounded-2xl p-4 space-y-2">
            <h4 class="text-sm font-extrabold text-slate-900">🥚 ตารางสรุปยอดแยกตามไซส์/เบอร์ไข่</h4>
            <div class="overflow-x-auto">
              <table class="w-full text-xs">
                <thead>
                  <tr class="text-left text-slate-500 border-b border-black/10">
                    <th class="py-2 px-2">ไซส์ / เบอร์</th>
                    <th class="py-2 px-2 text-right">แผง</th>
                    <th class="py-2 px-2 text-right">ฟอง</th>
                    <th class="py-2 px-2 text-right">สัดส่วน</th>
                    <th class="py-2 px-2 text-right">ราคาเฉลี่ย/แผง</th>
                    <th class="py-2 px-2 text-right">ยอดเงินรวม (฿)</th>
                  </tr>
                </thead>
                <tbody>
                  ${data.sizes.length ? data.sizes.map(s => `
                    <tr class="border-b border-black/5">
                      <td class="py-2 px-2 font-bold">${C.esc(s.name)}</td>
                      <td class="py-2 px-2 text-right es-tnum font-bold">${s.trays.toFixed(1).replace(/\.0$/, '')}</td>
                      <td class="py-2 px-2 text-right es-tnum">${Math.round(s.eggs).toLocaleString()}</td>
                      <td class="py-2 px-2 text-right es-tnum">${Math.round((s.eggs / Math.max(1, data.totalEggs)) * 100)}%</td>
                      <td class="py-2 px-2 text-right es-tnum">฿${C.fmtMoney(s.trays > 0 ? s.amount / s.trays : 0)}</td>
                      <td class="py-2 px-2 text-right es-tnum font-extrabold">฿${C.fmtMoney(s.amount)}</td>
                    </tr>`).join('') : `<tr><td colspan="6" class="py-6 text-center text-slate-400">ยังไม่มีข้อมูลในช่วงเวลานี้</td></tr>`}
                </tbody>
              </table>
            </div>
          </div>

          ${state.customerKey === 'ALL' ? `
            <!-- Per-Customer Ranking & Size Cross-Tab Matrix -->
            <div class="border border-black/10 rounded-2xl p-4 space-y-2">
              <div class="flex flex-wrap justify-between items-center gap-2">
                <h4 class="text-sm font-extrabold text-slate-900">👥 สถิติรายลูกค้า (คลิกชื่อเพื่อเจาะดูเฉพาะคนนั้น)</h4>
                <span class="text-[11px] text-slate-500">ทั้งหมด ${data.customersSorted.length} ราย</span>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-xs">
                  <thead>
                    <tr class="text-left text-slate-500 border-b border-black/10">
                      <th class="py-2 px-2">#</th>
                      <th class="py-2 px-2">ลูกค้า (คลิกดูรายคน)</th>
                      <th class="py-2 px-2 text-right">บิล</th>
                      <th class="py-2 px-2 text-right">รวม (แผง)</th>
                      ${top5Sizes.map(sn => `<th class="py-2 px-1.5 text-right text-[10.5px]">${C.esc(sn)}</th>`).join('')}
                      <th class="py-2 px-2 text-right">ยอดซื้อ (฿)</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${data.customersSorted.length ? data.customersSorted.slice(0, 30).map((c, idx) => `
                      <tr class="border-b border-black/5 hover:bg-amber-50/60">
                        <td class="py-2 px-2 es-tnum font-bold text-slate-400">${idx + 1}</td>
                        <td class="py-2 px-2">
                          <button type="button" onclick="EggStats.selectCustomer('${C.esc(c.key)}')" class="text-left font-bold text-slate-900 hover:text-amber-700 underline decoration-dotted">
                            ${C.esc(c.name)}
                          </button>
                          ${c.phone ? `<div class="text-[10.5px] text-slate-500 font-mono">${C.esc(c.phone)}</div>` : ''}
                        </td>
                        <td class="py-2 px-2 text-right es-tnum">${c.orderCount}</td>
                        <td class="py-2 px-2 text-right es-tnum font-bold">${(c.totalEggs / data.ept).toFixed(1).replace(/\.0$/, '')}</td>
                        ${top5Sizes.map(sn => {
                          const sz = c.sizes[sn];
                          return `<td class="py-2 px-1.5 text-right es-tnum ${sz ? 'font-bold text-amber-800' : 'text-slate-300'}">${sz ? sz.trays.toFixed(1).replace(/\.0$/, '') : '-'}</td>`;
                        }).join('')}
                        <td class="py-2 px-2 text-right es-tnum font-extrabold">฿${C.fmtMoney(c.totalAmt)}</td>
                      </tr>`).join('') : `<tr><td colspan="${5 + top5Sizes.length}" class="py-6 text-center text-slate-400">ยังไม่มีข้อมูลลูกค้า</td></tr>`}
                  </tbody>
                </table>
              </div>
            </div>
          ` : `
            <!-- Selected Customer Detailed Bill History -->
            <div class="border border-black/10 rounded-2xl p-4 space-y-2">
              <h4 class="text-sm font-extrabold text-slate-900">🧾 ประวัติบิลทั้งหมดของ ${C.esc(whoTitle)} (${data.orders.length} บิล)</h4>
              <div class="overflow-x-auto">
                <table class="w-full text-xs">
                  <thead>
                    <tr class="text-left text-slate-500 border-b border-black/10">
                      <th class="py-2 px-2">วันที่ / เลขบิล</th>
                      <th class="py-2 px-2">ไซส์ &amp; จำนวนที่ซื้อ</th>
                      <th class="py-2 px-2">ช่องทาง / จ่าย</th>
                      <th class="py-2 px-2 text-right">ยอดเงิน (฿)</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${data.orders.slice(0, 60).map(o => {
                      const items = Array.isArray(o.items) ? o.items : (o.items && typeof o.items === 'object' ? Object.values(o.items) : []);
                      const summary = items.map(it => `${C.esc(resolveGradeName(it))} × ${C.num(it.qty)} ${C.esc(it.unit === 'tray' ? 'แผง' : it.unit === 'stack' ? 'ตั้ง' : it.unit === 'kg' ? 'กก.' : 'ฟอง')}`).join(', ');
                      return `
                        <tr class="border-b border-black/5">
                          <td class="py-2 px-2 whitespace-nowrap"><div class="font-bold">${C.esc(o._ymd)}</div><div class="text-[10px] font-mono text-slate-500">#${C.esc(o.orderId || o._key.slice(-6))}</div></td>
                          <td class="py-2 px-2">${summary || '-'}</td>
                          <td class="py-2 px-2 text-[11px]">${C.esc(CHANNEL_LABELS[o.channel] || o.channel || 'POS')}<div>${C.esc(PAY_LABELS[o.payMethod] || o.payMethod || '-')}</div></td>
                          <td class="py-2 px-2 text-right es-tnum font-extrabold">฿${C.fmtMoney(o._amt)}</td>
                        </tr>`;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          `}
        </div>
      </div>
    `;
  }

  async function captureReportCanvas() {
    const C = getCore();
    const sheet = document.getElementById('egg-stats-report-sheet');
    if (!sheet) throw new Error('ไม่พบหน้าต่างรายงาน');
    if (typeof global.html2canvas !== 'function') {
      throw new Error('ระบบจับภาพยังโหลดไม่เสร็จ กรุณาลองใหม่อีกครั้ง');
    }
    C.toast('⏳ กำลังสร้างรูปภาพรายงานความละเอียดสูง...', 'info');
    return await global.html2canvas(sheet, {
      scale: 2,
      backgroundColor: '#FFFFFF',
      useCORS: true,
      logging: false
    });
  }

  async function downloadPNG() {
    const C = getCore();
    try {
      const canvas = await captureReportCanvas();
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      const safeName = state.customerKey === 'ALL' ? 'all-customers' : state.customerKey.replace(/[^a-zA-Z0-9ก-๙_-]/g, '');
      a.href = dataUrl;
      a.download = `egg-stats-${safeName}-${C.formatLocalYMD()}.png`;
      a.click();
      C.toast('✅ บันทึกรูปภาพ PNG เรียบร้อยแล้ว ส่งเข้า LINE ได้เลยครับ!', 'success');
    } catch (err) {
      C.toast('สร้างรูปภาพไม่สำเร็จ: ' + (err.message || err), 'error');
    }
  }

  async function shareLINE() {
    const C = getCore();
    const summaryText = state.lastSummaryText || 'สรุปสถิติการขายไข่ไก่';
    try {
      const canvas = await captureReportCanvas();
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      const safeName = state.customerKey === 'ALL' ? 'all' : state.customerKey.replace(/[^a-zA-Z0-9_-]/g, '') || 'customer';
      const file = blob ? new File([blob], `egg-stats-${safeName}.png`, { type: 'image/png' }) : null;

      // Mobile / Tablet: Web Share Level 2 sends actual PNG image directly to LINE!
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'สรุปสถิติการซื้อไข่ไก่',
          text: summaryText
        });
        C.toast('✅ เปิดเมนูแชร์รูปเข้า LINE เรียบร้อยครับ', 'success');
        return;
      }

      // Desktop Fallback: download PNG + copy text + open LINE share URL
      if (blob) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `egg-stats-${safeName}-${C.formatLocalYMD()}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      }
      try { await navigator.clipboard.writeText(summaryText); } catch (_) {}
      const lineUrl = `https://line.me/R/msg/text/?${encodeURIComponent(summaryText)}`;
      global.open(lineUrl, '_blank', 'noopener');
      C.toast('💚 ดาวน์โหลดรูป PNG + คัดลอกข้อความและเปิดหน้าแชร์ LINE แล้วครับ!', 'success');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      try {
        await navigator.clipboard.writeText(summaryText);
        global.open(`https://line.me/R/msg/text/?${encodeURIComponent(summaryText)}`, '_blank', 'noopener');
        C.toast('คัดลอกข้อความสรุป & เปิด LINE แล้วครับ', 'info');
      } catch (_) {
        C.toast('แชร์ไม่สำเร็จ: ' + (err.message || err), 'error');
      }
    }
  }

  function printPDF() {
    document.body.classList.add('egg-stats-printing');
    global.print();
    setTimeout(() => document.body.classList.remove('egg-stats-printing'), 600);
  }

  function exportCSV() {
    const C = getCore();
    const data = collectAnalytics();
    const rows = [
      ['วันที่', 'เลขบิล', 'ลูกค้า', 'เบอร์โทร', 'ช่องทาง', 'วิธีชำระ', 'ไซส์/เบอร์', 'จำนวน', 'หน่วย', 'เทียบแผง', 'จำนวนฟอง', 'ยอดรายการ (บาท)', 'ยอดบิลรวม (บาท)']
    ];
    data.orders.forEach(o => {
      const items = Array.isArray(o.items) ? o.items : (o.items && typeof o.items === 'object' ? Object.values(o.items) : []);
      items.forEach(it => {
        if (!it) return;
        const eggs = C.num(it.eggsCount) || C.unitToEggs(it.qty || 0, it.unit || 'tray', C.state.config);
        rows.push([
          o._ymd, o.orderId || o._key.slice(-6), o.customerName || 'ลูกค้าหน้าร้าน', o.customerPhone || '',
          o.channel || 'pos', o.payMethod || 'cash', resolveGradeName(it), C.num(it.qty), it.unit || 'tray',
          (eggs / data.ept).toFixed(2), Math.round(eggs), C.num(it.total), o._amt
        ]);
      });
    });
    const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `egg-stats-${C.SHOP_ID}-${C.formatLocalYMD()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    C.toast('📥 Export ไฟล์ CSV เรียบร้อยแล้วครับ', 'success');
  }

  global.EggStats = {
    renderStats,
    setRange: (r) => {
      const C = getCore();
      state.rangePreset = r;
      if (r === 'custom' && !state.startYMD) {
        const d = new Date();
        state.startYMD = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
        state.endYMD = C.formatLocalYMD();
      }
      renderStats();
    },
    setCustomDate: (which, val) => {
      if (which === 'start') state.startYMD = val;
      else state.endYMD = val;
      renderStats();
    },
    setCustSearch: (q) => {
      state.customerSearch = q;
      renderStats();
      const inp = document.getElementById('egg-stats-cust-search');
      if (inp) { inp.focus(); try { const len = inp.value.length; inp.setSelectionRange(len, len); } catch (_) {} }
    },
    selectCustomer: (ck) => { state.customerKey = ck || 'ALL'; renderStats(); },
    setChannel: (ch) => { state.channelFilter = ch || 'ALL'; renderStats(); },
    printPDF,
    downloadPNG,
    shareLINE,
    exportCSV
  };
})(window);
