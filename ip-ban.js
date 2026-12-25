/* ============================================================================
 * SAPSONG HUB — Universal IP Ban & Security Guard (ip-ban.js v125)
 * Auto-loaded on ALL 15 business systems (storefronts, admins, riders, staff)
 * via pwa-register.js.
 *
 * Features:
 *  - Instant REST + Realtime Firebase RTDB check against `sapsong_hub_banned_ips`
 *  - Supports Exact IPv4/IPv6 + Wildcard Prefix (e.g. `123.45.67.*`)
 *  - Supports Global ban (all 15 systems) OR Per-Shop ban (?shop=<id>)
 *  - Supports Permanent or Timed bans (24h / 7d / 30d) with auto-expiry
 *  - Anti-lockout: NEVER blocks superadmin.html or ?demo=1
 *  - Logs blocked attempts to `sapsong_hub_ban_logs` for SuperAdmin review
 *  - Built-in SuperAdmin UI panel auto-mounted inside superadmin.html (#sec-settings)
 * ============================================================================ */
(function (global) {
  'use strict';

  if (global.SapsongIPBan) return;

  const DB_BASE = 'https://sapsonghub-default-rtdb.asia-southeast1.firebasedatabase.app';
  const BAN_NODE = 'sapsong_hub_banned_ips';
  const LOG_NODE = 'sapsong_hub_ban_logs';
  const IP_CACHE_KEY = 'sapsong_client_ip_v1';
  const IP_CACHE_TTL = 10 * 60 * 1000; // 10 minutes
  const LOG_THROTTLE_KEY = 'sapsong_ban_log_ts';

  const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
  const isSuperAdminPage = file === 'superadmin.html';
  const isDemoMode = /[?&]demo=1(?:&|$)/.test(location.search);
  const currentShopId = (new URLSearchParams(location.search).get('shop') || '')
    .trim().toLowerCase().replace(/[^a-z0-9-_]/g, '');

  let cachedIp = '';
  let ipPromise = null;
  let bannedMap = {};
  let banLogs = [];
  let isCurrentlyBlocked = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function ipToKey(ip) {
    return String(ip || '').trim().toLowerCase().replace(/[.#$\[\]\/:]/g, '_');
  }

  function isValidIpOrPattern(raw) {
    const s = String(raw || '').trim();
    if (!s || s.length > 64) return false;
    // IPv4 exact or wildcard (e.g. 1.2.3.4 or 1.2.3.* or 1.2.*)
    if (/^(\d{1,3}|\*)(\.(\d{1,3}|\*)){1,3}$/.test(s)) {
      const parts = s.split('.');
      if (parts.every(p => p === '*')) return false;
      return parts.every(p => p === '*' || (Number(p) >= 0 && Number(p) <= 255));
    }
    // IPv6 (contains at least two colons, hex + optional trailing *)
    if (/^[0-9a-fA-F:]{3,60}\*?$/.test(s) && s.includes(':')) return true;
    return false;
  }

  function matchesIpRule(clientIp, ruleIp) {
    const ip = String(clientIp || '').trim().toLowerCase();
    const pat = String(ruleIp || '').trim().toLowerCase();
    if (!ip || !pat) return false;
    if (ip === pat) return true;
    if (pat.includes('*')) {
      const escaped = pat.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      try { return new RegExp('^' + escaped + '$').test(ip); } catch (_) { return false; }
    }
    return false;
  }

  function findActiveBan(clientIp, rulesMap, shopId) {
    if (!clientIp || !rulesMap || typeof rulesMap !== 'object') return null;
    const now = Date.now();
    const keys = Object.keys(rulesMap);
    for (let i = 0; i < keys.length; i++) {
      const r = rulesMap[keys[i]];
      if (!r || typeof r !== 'object' || !r.ip) continue;
      if (r.expiresAt && Number(r.expiresAt) > 0 && now > Number(r.expiresAt)) continue;
      const scope = String(r.scope || 'global').trim().toLowerCase();
      if (scope !== 'global' && scope !== 'all' && scope !== shopId) continue;
      if (matchesIpRule(clientIp, r.ip)) return r;
    }
    return null;
  }

  function fetchWithTimeout(url, ms) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const t = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
    return fetch(url, ctrl ? { signal: ctrl.signal } : {})
      .finally(() => { if (t) clearTimeout(t); });
  }

  function getClientIP() {
    if (cachedIp) return Promise.resolve(cachedIp);
    try {
      const raw = sessionStorage.getItem(IP_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.ip && (Date.now() - Number(parsed.ts || 0) < IP_CACHE_TTL)) {
          cachedIp = parsed.ip;
          return Promise.resolve(cachedIp);
        }
      }
    } catch (_) {}

    if (ipPromise) return ipPromise;
    ipPromise = fetchWithTimeout('https://api.ipify.org?format=json', 3500)
      .then(r => r.ok ? r.json() : null)
      .catch(() => null)
      .then(d => {
        if (d && d.ip) return String(d.ip).trim();
        return fetchWithTimeout('https://api64.ipify.org?format=json', 3500)
          .then(r => r.ok ? r.json() : null)
          .then(d2 => (d2 && d2.ip) ? String(d2.ip).trim() : '')
          .catch(() => '');
      })
      .then(ip => {
        cachedIp = ip || '';
        if (cachedIp) {
          try { sessionStorage.setItem(IP_CACHE_KEY, JSON.stringify({ ip: cachedIp, ts: Date.now() })); } catch (_) {}
        }
        ipPromise = null;
        return cachedIp;
      });
    return ipPromise;
  }

  function logBlockedAttempt(ip, rule) {
    try {
      const last = Number(sessionStorage.getItem(LOG_THROTTLE_KEY) || 0);
      if (Date.now() - last < 5 * 60 * 1000) return;
      sessionStorage.setItem(LOG_THROTTLE_KEY, String(Date.now()));
    } catch (_) {}

    const payload = {
      ip: String(ip || '').slice(0, 64),
      matchedRule: String((rule && rule.ip) || '').slice(0, 64),
      page: file.slice(0, 60),
      shopId: (currentShopId || 'hub').slice(0, 50),
      at: Date.now()
    };
    fetch(`${DB_BASE}/${LOG_NODE}.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).catch(() => {});
  }

  function showBanOverlay(ip, rule) {
    isCurrentlyBlocked = true;
    const existing = document.getElementById('sapsong-ip-ban-overlay');
    if (existing) existing.remove();

    try {
      document.querySelectorAll('form, input, button, select, textarea').forEach(el => {
        el.disabled = true;
      });
    } catch (_) {}

    const expTxt = (rule && rule.expiresAt && Number(rule.expiresAt) > 0)
      ? 'หมดอายุแบน: ' + new Date(Number(rule.expiresAt)).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })
      : 'ระยะเวลา: ระงับถาวร';
    const scopeTxt = (rule && rule.scope && rule.scope !== 'global' && rule.scope !== 'all')
      ? 'เฉพาะร้าน: ' + rule.scope
      : 'ครอบคลุมทั้งระบบ SAPSONG HUB';

    const overlay = document.createElement('div');
    overlay.id = 'sapsong-ip-ban-overlay';
    overlay.setAttribute('role', 'alertdialog');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(15,23,42,0.97);backdrop-filter:blur(10px);color:#f8fafc;display:flex;align-items:center;justify-content:center;padding:20px;font-family:Prompt,Kanit,system-ui,sans-serif;text-align:center;';
    overlay.innerHTML = `
      <div style="max-width:420px;width:100%;background:#1e293b;border:1.5px solid rgba(248,113,113,0.45);border-radius:24px;padding:28px 24px;box-shadow:0 24px 60px rgba(0,0,0,0.5);">
        <div style="width:64px;height:64px;margin:0 auto 14px;border-radius:18px;background:rgba(239,68,68,0.16);border:1px solid rgba(248,113,113,0.4);display:flex;align-items:center;justify-content:center;font-size:32px;">🚫</div>
        <h2 style="margin:0 0 8px;font-size:20px;font-weight:800;color:#fecaca;">IP ของคุณถูกระงับการใช้งาน</h2>
        <p style="margin:0 0 16px;font-size:13.5px;color:#cbd5e1;line-height:1.6;">
          ระบบความปลอดภัย SAPSONG HUB ตรวจพบว่า IP นี้ถูกจำกัดสิทธิ์การเข้าถึง
        </p>
        <div style="background:#0f172a;border:1px solid rgba(148,163,184,0.2);border-radius:14px;padding:12px 14px;text-align:left;font-size:12.5px;line-height:1.7;color:#e2e8f0;margin-bottom:16px;">
          <div><b>IP Address:</b> <span style="font-family:monospace;color:#fca5a5;">${esc(ip)}</span></div>
          <div><b>เหตุผล:</b> ${esc((rule && rule.reason) || 'ละเมิดเงื่อนไขการใช้งานระบบ')}</div>
          <div><b>ขอบเขต:</b> ${esc(scopeTxt)}</div>
          <div><b>สถานะ:</b> ${esc(expTxt)}</div>
        </div>
        <div style="font-size:11.5px;color:#94a3b8;">หากคิดว่าเกิดความผิดพลาด กรุณาติดต่อผู้ดูแลระบบพร้อมแจ้งหมายเลข IP ด้านบน</div>
      </div>
    `;

    const mount = () => {
      if (!document.body) return;
      document.body.style.overflow = 'hidden';
      document.body.appendChild(overlay);
    };
    if (document.body) mount();
    else document.addEventListener('DOMContentLoaded', mount);

    logBlockedAttempt(ip, rule);
  }

  function removeBanOverlay() {
    if (!isCurrentlyBlocked) return;
    isCurrentlyBlocked = false;
    const el = document.getElementById('sapsong-ip-ban-overlay');
    if (el) el.remove();
    if (document.body) document.body.style.overflow = '';
    location.reload();
  }

  function evaluateBanState(ip, rulesMap) {
    if (isSuperAdminPage || isDemoMode || !ip) return;
    const hit = findActiveBan(ip, rulesMap, currentShopId);
    if (hit) showBanOverlay(ip, hit);
    else if (isCurrentlyBlocked) removeBanOverlay();
  }

  // ================= 1. Visitor / Storefront Guard =================
  async function runGuard() {
    if (isSuperAdminPage || isDemoMode) return;
    const ip = await getClientIP();
    if (!ip) return;

    // Fast REST check immediately (works even on pages without Firebase SDK)
    try {
      const r = await fetchWithTimeout(`${DB_BASE}/${BAN_NODE}.json`, 4500);
      if (r.ok) {
        const data = await r.json();
        bannedMap = (data && typeof data === 'object') ? data : {};
        evaluateBanState(ip, bannedMap);
      }
    } catch (_) {}

    // Live Firebase RTDB listener for instant real-time lockout if SDK is present
    const attachRealtime = () => {
      if (typeof firebase !== 'undefined' && firebase.apps && firebase.apps.length && firebase.database) {
        try {
          firebase.database().ref(BAN_NODE).on('value', snap => {
            bannedMap = snap.val() || {};
            evaluateBanState(ip, bannedMap);
          });
          return true;
        } catch (_) {}
      }
      return false;
    };
    if (!attachRealtime()) {
      setTimeout(attachRealtime, 1800);
    }
  }

  // ================= 2. SuperAdmin IP Ban Manager Panel =================
  function toast(msg) {
    if (typeof global.showToast === 'function') global.showToast(msg);
    else alert(msg);
  }

  function formatDuration(expiresAt) {
    const exp = Number(expiresAt || 0);
    if (!exp) return '<span style="background:#fee2e2;color:#b91c1c;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;">ถาวร</span>';
    if (Date.now() > exp) return '<span style="background:#f1f5f9;color:#64748b;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;">หมดอายุแล้ว</span>';
    const d = new Date(exp).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' });
    return `<span style="background:#fef3c7;color:#92400e;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;">ถึง ${esc(d)}</span>`;
  }

  async function addIpBan() {
    const ipInp = document.getElementById('ipban-inp-ip');
    const scopeInp = document.getElementById('ipban-inp-scope');
    const durInp = document.getElementById('ipban-inp-dur');
    const reasonInp = document.getElementById('ipban-inp-reason');
    if (!ipInp) return;

    const ip = ipInp.value.trim();
    const scope = (scopeInp ? scopeInp.value.trim() : '') || 'global';
    const durHours = Number(durInp ? durInp.value : 0);
    const reason = (reasonInp ? reasonInp.value.trim() : '') || 'ป่วนระบบ / สแปมออเดอร์';

    if (!isValidIpOrPattern(ip)) {
      return toast('⚠️ รูปแบบ IP ไม่ถูกต้อง (ตัวอย่าง: 123.45.67.89 หรือ 123.45.67.*)');
    }
    if (cachedIp && matchesIpRule(cachedIp, ip)) {
      const ok = confirm(`⚠️ IP "${ip}" ตรงกับ IP ปัจจุบันของคุณ (${cachedIp})!\nหมายเหตุ: หน้า SuperAdmin จะไม่ถูกบล็อก แต่คุณจะเข้าหน้าร้านไม่ได้\nยืนยันจะแบน IP นี้หรือไม่?`);
      if (!ok) return;
    }

    const key = ipToKey(ip);
    const expiresAt = durHours > 0 ? (Date.now() + durHours * 3600 * 1000) : 0;
    try {
      await firebase.database().ref(`${BAN_NODE}/${key}`).set({
        ip,
        scope,
        reason,
        bannedBy: (firebase.auth().currentUser && firebase.auth().currentUser.email) || 'admingeno@ss.com',
        bannedAt: Date.now(),
        expiresAt
      });
      ipInp.value = '';
      if (reasonInp) reasonInp.value = '';
      toast(`🚫 แบน IP ${ip} เรียบร้อยแล้ว! มีผลทันทีทุกระบบ`);
    } catch (err) {
      toast('❌ แบน IP ไม่สำเร็จ: ' + err.message);
    }
  }

  async function unbanIp(key, ipLabel) {
    if (!confirm(`ปลดแบน IP "${ipLabel}" ใช่หรือไม่?`)) return;
    try {
      await firebase.database().ref(`${BAN_NODE}/${key}`).remove();
      toast(`✅ ปลดแบน IP ${ipLabel} เรียบร้อยแล้ว`);
    } catch (err) {
      toast('❌ ปลดแบนไม่สำเร็จ: ' + err.message);
    }
  }

  async function clearBanLogs() {
    if (!confirm('ล้างประวัติการพยายามเข้าถึงที่ถูกบล็อกทั้งหมด?')) return;
    try {
      await firebase.database().ref(LOG_NODE).remove();
      toast('🧹 ล้างประวัติการบล็อกเรียบร้อยแล้ว');
    } catch (err) {
      toast('❌ ล้างประวัติไม่สำเร็จ: ' + err.message);
    }
  }

  function renderSuperAdminPanel() {
    const host = document.getElementById('sec-settings');
    if (!host) return;

    let panel = document.getElementById('sapsong-ip-ban-admin');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'sapsong-ip-ban-admin';
      panel.style.cssText = 'margin-top:18px;padding:18px;border-radius:18px;background:#fff;border:1.5px solid #fecaca;box-shadow:0 6px 20px rgba(220,38,38,0.06);font-family:Prompt,Kanit,system-ui,sans-serif;';
      host.appendChild(panel);
    }

    const q = String((document.getElementById('ipban-search') && document.getElementById('ipban-search').value) || '').trim().toLowerCase();
    const entries = Object.entries(bannedMap || {})
      .filter(([, v]) => v && v.ip)
      .sort((a, b) => Number(b[1].bannedAt || 0) - Number(a[1].bannedAt || 0))
      .filter(([, v]) => !q || String(v.ip).toLowerCase().includes(q) || String(v.reason || '').toLowerCase().includes(q) || String(v.scope || '').toLowerCase().includes(q));

    const activeCount = Object.values(bannedMap || {}).filter(v => v && v.ip && (!v.expiresAt || Date.now() <= Number(v.expiresAt))).length;

    panel.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <div>
          <div style="font-size:15px;font-weight:800;color:#991b1b;">🛡️ ระบบแบน IP กลาง (ครอบคลุมครบทุก 15 ธุรกิจ)</div>
          <div style="font-size:12px;color:#64748b;margin-top:2px;">
            แบน IP ได้ทันทีแบบเรียลไทม์ทั้งแบบระบุ IP (เช่น <code>123.45.67.89</code>) หรือช่วง IP (<code>123.45.67.*</code>) • หน้า SuperAdmin จะไม่ถูกบล็อก
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <span style="padding:4px 10px;border-radius:999px;background:#fef2f2;color:#b91c1c;font-size:11.5px;font-weight:800;border:1px solid #fecaca;">
            🚫 แบนอยู่ ${activeCount} IP
          </span>
          <span style="padding:4px 10px;border-radius:999px;background:#f1f5f9;color:#334155;font-size:11px;font-family:monospace;">
            IP คุณ: ${esc(cachedIp || 'กำลังตรวจ...')}
          </span>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:12px;padding:12px;background:#fef2f2;border-radius:14px;border:1px solid #fecaca;">
        <input id="ipban-inp-ip" type="text" placeholder="IP หรือช่วง เช่น 123.45.67.89 หรือ 123.45.67.*"
          style="padding:9px 11px;border-radius:10px;border:1px solid #fca5a5;font-size:12.5px;font-family:monospace;background:#fff;">
        <input id="ipban-inp-scope" type="text" placeholder="ขอบเขต (เว้นว่าง = ทั้งระบบ / หรือใส่ shopId)"
          style="padding:9px 11px;border-radius:10px;border:1px solid #fca5a5;font-size:12.5px;background:#fff;">
        <select id="ipban-inp-dur" style="padding:9px 11px;border-radius:10px;border:1px solid #fca5a5;font-size:12.5px;background:#fff;">
          <option value="0">🔒 แบนถาวร</option>
          <option value="24">⏱️ แบน 24 ชั่วโมง</option>
          <option value="168">📅 แบน 7 วัน</option>
          <option value="720">📆 แบน 30 วัน</option>
        </select>
        <input id="ipban-inp-reason" type="text" placeholder="เหตุผล เช่น ป่วนออเดอร์ / สลิปปลอม"
          style="padding:9px 11px;border-radius:10px;border:1px solid #fca5a5;font-size:12.5px;background:#fff;">
        <button type="button" onclick="window.SapsongIPBan.addIpBan()"
          style="background:#dc2626;color:#fff;border:none;border-radius:10px;padding:9px 14px;font-size:12.5px;font-weight:800;cursor:pointer;">
          🚫 แบน IP ทันที
        </button>
      </div>

      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <strong style="font-size:13px;">รายการ IP ที่ถูกแบน (${entries.length})</strong>
        <input id="ipban-search" type="search" value="${esc(q)}" oninput="window.SapsongIPBan.renderPanel()" placeholder="ค้นหา IP / ร้าน / เหตุผล..."
          style="padding:6px 10px;border-radius:10px;border:1px solid #e2e8f0;font-size:12px;width:210px;">
      </div>

      ${entries.length === 0
        ? '<div style="text-align:center;padding:18px;background:#f8fafc;border-radius:12px;color:#64748b;font-size:12.5px;">ยังไม่มี IP ที่ถูกแบนในระบบ</div>'
        : `<div style="display:flex;flex-direction:column;gap:6px;max-height:260px;overflow-y:auto;margin-bottom:14px;">
            ${entries.map(([key, v]) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:9px 12px;border-radius:12px;background:#f8fafc;border:1px solid #e2e8f0;font-size:12px;">
                <div>
                  <span style="font-family:monospace;font-weight:800;font-size:13px;color:#0f172a;">${esc(v.ip)}</span>
                  <span style="margin-left:6px;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;background:#e0f2fe;color:#0369a1;">
                    ${v.scope && v.scope !== 'global' && v.scope !== 'all' ? 'ร้าน: ' + esc(v.scope) : '🌐 ทั้งระบบ'}
                  </span>
                  ${formatDuration(v.expiresAt)}
                  <div style="font-size:11.5px;color:#64748b;margin-top:2px;">เหตุผล: ${esc(v.reason || '-')} • เมื่อ ${v.bannedAt ? new Date(Number(v.bannedAt)).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) : '-'}</div>
                </div>
                <button type="button" onclick="window.SapsongIPBan.unbanIp('${esc(key)}','${esc(v.ip)}')"
                  style="background:#fff;color:#059669;border:1.5px solid #10b981;border-radius:10px;padding:5px 11px;font-size:11.5px;font-weight:800;cursor:pointer;">
                  ✅ ปลดแบน
                </button>
              </div>
            `).join('')}
          </div>`}

      <div style="border-top:1px solid #e2e8f0;padding-top:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="font-size:12.5px;color:#475569;">📋 ประวัติความพยายามเข้าถึงที่ถูกบล็อกล่าสุด (${banLogs.length})</strong>
          ${banLogs.length ? '<button type="button" onclick="window.SapsongIPBan.clearBanLogs()" style="background:#f1f5f9;color:#475569;border:none;border-radius:8px;padding:4px 10px;font-size:11px;font-weight:700;cursor:pointer;">🧹 ล้างประวัติ</button>' : ''}
        </div>
        ${banLogs.length === 0
          ? '<div style="font-size:11.5px;color:#94a3b8;">ยังไม่มีการบล็อกล่าสุด</div>'
          : `<div style="display:flex;flex-direction:column;gap:4px;max-height:150px;overflow-y:auto;">
              ${banLogs.slice(0, 20).map(l => `
                <div style="font-size:11.5px;color:#475569;background:#f8fafc;padding:6px 10px;border-radius:8px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <span>🚫 <code style="color:#b91c1c;font-weight:700;">${esc(l.ip)}</code> พยายามเข้า <b>${esc(l.page || '-')}</b> (${esc(l.shopId || '-')})</span>
                  <span style="color:#94a3b8;">${l.at ? new Date(Number(l.at)).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' }) : ''}</span>
                </div>
              `).join('')}
            </div>`}
      </div>
    `;
  }

  function initSuperAdminManager() {
    if (!isSuperAdminPage) return;
    getClientIP().then(() => renderSuperAdminPanel());
    const iv = setInterval(() => {
      if (typeof firebase !== 'undefined' && firebase.auth && firebase.database) {
        clearInterval(iv);
        firebase.auth().onAuthStateChanged(user => {
          if (user && user.email === 'admingeno@ss.com') {
            firebase.database().ref(BAN_NODE).on('value', snap => {
              bannedMap = snap.val() || {};
              renderSuperAdminPanel();
            });
            firebase.database().ref(LOG_NODE).limitToLast(30).on('value', snap => {
              const v = snap.val() || {};
              banLogs = Object.values(v).sort((a, b) => Number(b.at || 0) - Number(a.at || 0));
              renderSuperAdminPanel();
            });
          }
        });
      }
    }, 350);
  }

  // Boot
  if (isSuperAdminPage) {
    initSuperAdminManager();
  } else {
    runGuard();
  }

  global.SapsongIPBan = {
    getClientIP,
    isValidIpOrPattern,
    matchesIpRule,
    findActiveBan,
    addIpBan,
    unbanIp,
    clearBanLogs,
    renderPanel: renderSuperAdminPanel
  };
})(window);
