// SAPSONG HUB — Universal Web Bluetooth ESC/POS Thermal Printer & Auto-Reconnect (v72)
// Works seamlessly on dimsum-admin.html, retail-admin.html, and pharmacy-admin.html
(function () {
  'use strict';

  if (window.__sapsongBtPrinterLoaded) return;
  window.__sapsongBtPrinterLoaded = true;

  const file = (location.pathname.split('/').pop() || '').toLowerCase();
  const SUPPORTED_PAGES = ['dimsum-admin.html', 'retail-admin.html', 'pharmacy-admin.html', 'egg-admin.html', 'franchise-admin.html'];
  if (!SUPPORTED_PAGES.includes(file)) return;

  const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  const params = new URLSearchParams(location.search);
  const SHOP_ID = (params.get('shop') || params.get('id') || 'default').trim().toLowerCase();
  const STORAGE_KEY = `sapsong_bt_printer_${file}_${SHOP_ID}`;

  const SERVICE_UUIDS = [
    '000018f0-0000-1000-8000-00805f9b34fb',
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455'
  ];

  let cfg = { enabled: false, deviceId: '', deviceName: '', paperSize: '58mm' };
  try {
    cfg = Object.assign(cfg, JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
  } catch (e) {}

  let btDevice = null;
  let btCharacteristic = null;
  let btReconnecting = false;
  let btAutoLoadRunning = false;
  let btWatchInterval = null;
  let btReconnectBarDismissed = false;
  let lastTouchTry = 0;

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function saveCfg() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg)); } catch (e) {}
    updateUI();
  }

  function showToast(msg, isError) {
    let t = document.getElementById('sapsong-bt-toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'sapsong-bt-toast';
      t.className = 'no-print';
      t.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:145000;color:#fff;padding:10px 18px;border-radius:999px;box-shadow:0 12px 30px rgba(0,0,0,0.28);font-size:12px;font-weight:800;font-family:Prompt,sans-serif;transition:opacity 0.3s;max-width:92vw;text-align:center;';
      document.body.appendChild(t);
    }
    t.style.background = isError ? '#e11d48' : '#059669';
    t.textContent = msg;
    clearTimeout(t.__hideTimer);
    clearTimeout(t.__fadeTimer);
    t.style.display = 'block';
    t.style.opacity = '1';
    t.__hideTimer = setTimeout(() => {
      t.style.opacity = '0';
      t.__fadeTimer = setTimeout(() => { t.style.display = 'none'; }, 320);
    }, 3200);
  }

  function updateReconnectBar() {
    let bar = document.getElementById('sapsong-bt-reconnect-bar');
    const shouldShow = !IS_IOS && Boolean(navigator.bluetooth) && cfg.enabled && !btCharacteristic && !btReconnectBarDismissed;
    if (!shouldShow) {
      if (bar) bar.style.display = 'none';
      return;
    }
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'sapsong-bt-reconnect-bar';
      bar.className = 'no-print';
      bar.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:140000;display:flex;align-items:center;gap:8px;background:rgba(15,23,42,0.96);color:#fff;padding:9px 16px;border-radius:999px;box-shadow:0 12px 32px rgba(0,0,0,0.35);border:1.5px solid rgba(56,189,248,0.5);font-size:12px;font-weight:700;font-family:Prompt,sans-serif;max-width:94vw;';
      document.body.appendChild(bar);
    }
    const prtName = cfg.deviceName || 'เครื่องปริ้น Bluetooth';
    bar.innerHTML = btReconnecting
      ? `<span>📶 กำลังเชื่อมต่อ "${esc(prtName)}" อัตโนมัติ...</span>`
      : `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📶 ${esc(prtName)} ยังไม่ได้เชื่อมต่อ</span>
         <button type="button" id="sapsong-bt-bar-connect" style="padding:5px 12px;border-radius:999px;background:#0284c7;color:#fff;border:none;font-weight:800;font-size:11px;cursor:pointer;flex-shrink:0;">เชื่อมทันที</button>
         <button type="button" id="sapsong-bt-bar-close" style="background:transparent;border:none;color:#cbd5e1;font-weight:800;cursor:pointer;padding:2px 4px;flex-shrink:0;">✕</button>`;
    bar.style.display = 'flex';
    const cBtn = document.getElementById('sapsong-bt-bar-connect');
    const xBtn = document.getElementById('sapsong-bt-bar-close');
    if (cBtn) cBtn.onclick = () => connectPrinter();
    if (xBtn) xBtn.onclick = () => { btReconnectBarDismissed = true; updateReconnectBar(); };
  }

  function updateUI() {
    const statusEl = document.getElementById('sapsong-bt-card-status');
    const toggleEl = document.getElementById('sapsong-bt-card-toggle');
    const paperEl = document.getElementById('sapsong-bt-card-paper');
    if (statusEl) {
      if (IS_IOS || !navigator.bluetooth) {
        statusEl.textContent = 'อุปกรณ์นี้ไม่รองรับ Web Bluetooth โดยตรง (ใช้พิมพ์ผ่านระบบเครื่องแทนได้)';
        statusEl.style.color = '#64748b';
      } else if (btCharacteristic) {
        statusEl.textContent = `✅ เชื่อมต่อแล้ว: ${cfg.deviceName || (btDevice && btDevice.name) || 'Bluetooth Printer'} (${cfg.paperSize})`;
        statusEl.style.color = '#059669';
      } else if (btReconnecting) {
        statusEl.textContent = '⏳ กำลังเชื่อมต่อ Bluetooth อัตโนมัติ...';
        statusEl.style.color = '#0284c7';
      } else if (cfg.enabled) {
        statusEl.textContent = `📶 โหมด Bluetooth เปิดอยู่ (${cfg.deviceName || 'ยังไม่จับคู่'}) — รอเชื่อมต่อ`;
        statusEl.style.color = '#d97706';
      } else {
        statusEl.textContent = 'ปิดอยู่ (ใช้การพิมพ์ปกติผ่านเบราว์เซอร์)';
        statusEl.style.color = '#64748b';
      }
    }
    if (toggleEl) toggleEl.checked = Boolean(cfg.enabled);
    if (paperEl) paperEl.value = cfg.paperSize || '58mm';
    updateReconnectBar();
  }

  async function bindDevice(device) {
    const server = await device.gatt.connect();
    let foundChar = null;
    for (const uuid of SERVICE_UUIDS) {
      try {
        const service = await server.getPrimaryService(uuid);
        const chars = await service.getCharacteristics();
        foundChar = chars.find(c => c.properties.write || c.properties.writeWithoutResponse);
        if (foundChar) break;
      } catch (e) {}
    }
    if (!foundChar) {
      const services = await server.getPrimaryServices();
      for (const s of services) {
        const chars = await s.getCharacteristics();
        foundChar = chars.find(c => c.properties.write || c.properties.writeWithoutResponse);
        if (foundChar) break;
      }
    }
    if (!foundChar) throw new Error('ไม่พบช่องทางส่งข้อมูลพิมพ์ (Write Characteristic)');

    btDevice = device;
    btCharacteristic = foundChar;
    cfg.deviceId = device.id || cfg.deviceId;
    cfg.deviceName = device.name || cfg.deviceName || 'Bluetooth Printer';
    cfg.enabled = true;
    btReconnectBarDismissed = false;

    if (!device.__sapsongBtDisconnectBound) {
      device.__sapsongBtDisconnectBound = true;
      device.addEventListener('gattserverdisconnected', () => {
        btCharacteristic = null;
        updateUI();
        [1200, 3500, 7000].forEach(ms => {
          setTimeout(() => {
            if (!btCharacteristic && cfg.enabled) reconnectPrinter(true).catch(() => {});
          }, ms);
        });
      });
    }

    saveCfg();
    showToast(`✅ เชื่อมต่อเครื่องปริ้น Bluetooth "${cfg.deviceName}" อัตโนมัติแล้ว`);
    return foundChar;
  }

  async function connectWithWatch(device) {
    try {
      return await bindDevice(device);
    } catch (directErr) {
      if (typeof device.watchAdvertisements !== 'function') throw directErr;
      await new Promise((resolve, reject) => {
        const abortCtrl = new AbortController();
        const onAdv = () => {
          clearTimeout(timer);
          abortCtrl.abort();
          resolve();
        };
        const timer = setTimeout(() => {
          device.removeEventListener('advertisementreceived', onAdv);
          abortCtrl.abort();
          reject(directErr);
        }, 6000);
        device.addEventListener('advertisementreceived', onAdv, { once: true });
        device.watchAdvertisements({ signal: abortCtrl.signal }).catch(err => {
          clearTimeout(timer);
          device.removeEventListener('advertisementreceived', onAdv);
          reject(err || directErr);
        });
      });
      return await bindDevice(device);
    }
  }

  async function reconnectPrinter(silent = false) {
    if (btReconnecting || IS_IOS || !navigator.bluetooth || !cfg.enabled) return false;
    if (btCharacteristic && btDevice && btDevice.gatt && btDevice.gatt.connected) return true;
    btReconnecting = true;
    try {
      let target = btDevice || null;
      if (!target && typeof navigator.bluetooth.getDevices === 'function') {
        const devices = await navigator.bluetooth.getDevices();
        target =
          (cfg.deviceId && devices.find(d => d.id === cfg.deviceId)) ||
          (cfg.deviceName && devices.find(d => d.name === cfg.deviceName)) ||
          devices[0] || null;
      }
      if (!target) return false;
      if (!silent) updateUI();
      await connectWithWatch(target);
      return true;
    } catch (e) {
      return false;
    } finally {
      btReconnecting = false;
      if (!silent || btCharacteristic) updateUI();
    }
  }

  async function connectPrinter() {
    if (IS_IOS || !navigator.bluetooth) {
      alert('อุปกรณ์ iOS หรือเบราว์เซอร์นี้ไม่รองรับ Web Bluetooth โดยตรงครับ (สามารถใช้พิมพ์ผ่านระบบเครื่อง / AirPrint ได้ตามปกติ)');
      return false;
    }
    try {
      const device = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: SERVICE_UUIDS
      });
      await bindDevice(device);
      startWatcher();
      return true;
    } catch (err) {
      if (err && err.name !== 'NotFoundError') {
        showToast('❌ เชื่อมต่อ Bluetooth ไม่สำเร็จ: ' + err.message, true);
      }
      return false;
    }
  }

  function startWatcher() {
    if (btWatchInterval || IS_IOS || !navigator.bluetooth) return;
    btWatchInterval = setInterval(() => {
      if (document.visibilityState !== 'visible' || !cfg.enabled || btReconnecting) return;
      if (btCharacteristic && btDevice && btDevice.gatt && btDevice.gatt.connected) return;
      reconnectPrinter(true).catch(() => {});
    }, 10000);
  }

  async function autoReconnectOnLoad() {
    if (IS_IOS || !navigator.bluetooth || !cfg.enabled || btAutoLoadRunning) return;
    btAutoLoadRunning = true;
    startWatcher();
    updateUI();
    try {
      if (await reconnectPrinter(false)) return;
      await new Promise(r => setTimeout(r, 1500));
      if (btCharacteristic || !cfg.enabled) return;
      if (await reconnectPrinter(false)) return;
      await new Promise(r => setTimeout(r, 2800));
      if (!btCharacteristic && cfg.enabled) await reconnectPrinter(true);
    } finally {
      btAutoLoadRunning = false;
    }
  }

  function ensureHtml2Canvas() {
    if (typeof window.html2canvas === 'function') return Promise.resolve(window.html2canvas);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
      s.onload = () => resolve(window.html2canvas);
      s.onerror = () => reject(new Error('โหลดตัวแปลงภาพใบเสร็จไม่สำเร็จ'));
      document.head.appendChild(s);
    });
  }

  async function waitImages(root) {
    const imgs = Array.from(root.querySelectorAll('img'));
    await Promise.all(imgs.map(im =>
      (im.complete && im.naturalWidth > 0)
        ? Promise.resolve()
        : new Promise(res => { im.onload = res; im.onerror = res; setTimeout(res, 1500); })
    ));
  }

  function encodeEscPosRaster(canvas, paperSize) {
    const is80 = String(paperSize || cfg.paperSize || '58mm').includes('80');
    const targetWidth = is80 ? 576 : 384;
    const scaled = document.createElement('canvas');
    const ratio = targetWidth / canvas.width;
    scaled.width = targetWidth;
    scaled.height = Math.max(1, Math.round(canvas.height * ratio));
    const ctx = scaled.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, scaled.width, scaled.height);
    ctx.drawImage(canvas, 0, 0, scaled.width, scaled.height);

    const imgData = ctx.getImageData(0, 0, scaled.width, scaled.height).data;
    const widthBytes = Math.ceil(scaled.width / 8);
    const height = scaled.height;
    const cmds = [0x1B, 0x40, 0x1D, 0x76, 0x30, 0x00, widthBytes & 0xFF, (widthBytes >> 8) & 0xFF, height & 0xFF, (height >> 8) & 0xFF];

    for (let y = 0; y < height; y++) {
      for (let xb = 0; xb < widthBytes; xb++) {
        let byteVal = 0;
        for (let bit = 0; bit < 8; bit++) {
          const x = xb * 8 + bit;
          if (x < scaled.width) {
            const idx = (y * scaled.width + x) * 4;
            const lum = imgData[idx] * 0.299 + imgData[idx + 1] * 0.587 + imgData[idx + 2] * 0.114;
            if (lum < 160) byteVal |= (0x80 >> bit);
          }
        }
        cmds.push(byteVal);
      }
    }
    cmds.push(0x1B, 0x64, 0x04, 0x1D, 0x56, 0x42, 0x00);
    return new Uint8Array(cmds);
  }

  async function sendBytes(bytes) {
    if (!btCharacteristic || (btDevice && btDevice.gatt && !btDevice.gatt.connected)) {
      await reconnectPrinter(false);
    }
    if (!btCharacteristic) {
      throw new Error('ยังไม่ได้เชื่อมต่อเครื่องปริ้น Bluetooth');
    }
    const initCmd = new Uint8Array([0x1B, 0x40]);
    if (btCharacteristic.properties.write) {
      await btCharacteristic.writeValue(initCmd);
    } else {
      await btCharacteristic.writeValueWithoutResponse(initCmd);
    }
    await new Promise(r => setTimeout(r, 120));

    const chunkSize = 180;
    const useAck = Boolean(btCharacteristic.properties.write);
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.slice(i, i + chunkSize);
      if (useAck) {
        await btCharacteristic.writeValue(chunk);
        await new Promise(r => setTimeout(r, 14));
      } else {
        await btCharacteristic.writeValueWithoutResponse(chunk);
        await new Promise(r => setTimeout(r, 32));
      }
    }
  }

  async function printElement(el, paperSize) {
    if (!cfg.enabled || IS_IOS || !navigator.bluetooth) return false;
    if (String(paperSize || '').toLowerCase() === 'a4') return false;
    if (!el) return false;

    const prevCss = el.style.cssText;
    try {
      const h2c = await ensureHtml2Canvas();
      el.style.cssText = 'display:block !important;position:fixed;left:-9999px;top:0;z-index:-1;background:#ffffff;color:#000000;padding:8px;';
      await waitImages(el);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      await new Promise(r => setTimeout(r, 250));
      const canvas = await h2c(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, allowTaint: true });
      const data = encodeEscPosRaster(canvas, paperSize || cfg.paperSize);
      await sendBytes(data);
      return true;
    } catch (err) {
      showToast('⚠️ พิมพ์ Bluetooth ไม่สำเร็จ: ' + (err.message || err), true);
      return false;
    } finally {
      el.style.cssText = prevCss;
    }
  }

  async function printHtml(innerHtml, paperSize) {
    if (!cfg.enabled || IS_IOS || !navigator.bluetooth) return false;
    const box = document.createElement('div');
    const is80 = String(paperSize || cfg.paperSize || '58mm').includes('80');
    box.style.width = is80 ? '360px' : '280px';
    box.style.fontFamily = 'Prompt, Tahoma, sans-serif';
    box.innerHTML = innerHtml;
    document.body.appendChild(box);
    try {
      return await printElement(box, paperSize || cfg.paperSize);
    } finally {
      box.remove();
    }
  }

  function mountSettingsCard() {
    if (document.getElementById('sapsong-bt-settings-card')) return;
    const target =
      document.getElementById('view-settings') ||
      document.getElementById('tab-settings');
    if (!target) return;

    const card = document.createElement('div');
    card.id = 'sapsong-bt-settings-card';
    card.style.cssText = 'margin-top:14px;background:#ffffff;border:1.5px solid #bae6fd;border-radius:20px;padding:16px;color:#0f172a;box-shadow:0 4px 16px rgba(2,132,199,0.08);font-family:Prompt,sans-serif;';
    card.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;">
        <div>
          <div style="font-weight:800;font-size:14px;color:#0369a1;">📶 เครื่องปริ้น Bluetooth (เชื่อมอัตโนมัติเมื่อเปิดแอป / รีเฟรช)</div>
          <div id="sapsong-bt-card-status" style="font-size:12px;font-weight:700;margin-top:2px;"></div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;font-size:12px;font-weight:800;cursor:pointer;background:#f0f9ff;padding:6px 12px;border-radius:12px;border:1px solid #bae6fd;">
          <input type="checkbox" id="sapsong-bt-card-toggle" style="width:16px;height:16px;">
          <span>เปิดพิมพ์ตรงผ่าน Bluetooth</span>
        </label>
      </div>
      <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:10px;">
        <select id="sapsong-bt-card-paper" style="padding:8px 12px;border-radius:12px;border:1px solid #cbd5e1;font-size:12px;font-weight:700;background:#fff;color:#0f172a;">
          <option value="58mm">กระดาษ 58mm</option>
          <option value="80mm">กระดาษ 80mm</option>
        </select>
        <button type="button" id="sapsong-bt-card-connect" style="padding:8px 14px;border-radius:12px;border:none;background:#0284c7;color:#fff;font-size:12px;font-weight:800;cursor:pointer;">📶 เชื่อมต่อ Bluetooth</button>
        <button type="button" id="sapsong-bt-card-test" style="padding:8px 14px;border-radius:12px;border:none;background:#059669;color:#fff;font-size:12px;font-weight:800;cursor:pointer;">🖨️ ทดสอบพิมพ์</button>
      </div>
      <div style="font-size:11px;color:#0c4a6e;background:#f0f9ff;border:1px solid #bae6fd;border-radius:12px;padding:8px 10px;line-height:1.45;">
        💡 <strong>เชื่อมอัตโนมัติ 100% บน Chrome:</strong> เปิด <code style="background:#fff;padding:1px 4px;border-radius:4px;border:1px solid #cbd5e1;">chrome://flags/#enable-web-bluetooth-new-permissions-backend</code> เป็น <strong>Enabled</strong> แล้วเปิดแอปใหม่ ระบบจะจำและเชื่อมต่อเครื่องปริ้นให้เองทุกครั้งที่เปิดแอปหรือรีเฟรชครับ
      </div>
    `;
    target.appendChild(card);

    document.getElementById('sapsong-bt-card-toggle').onchange = (e) => {
      cfg.enabled = Boolean(e.target.checked);
      btReconnectBarDismissed = false;
      saveCfg();
      if (cfg.enabled) autoReconnectOnLoad();
    };
    document.getElementById('sapsong-bt-card-paper').onchange = (e) => {
      cfg.paperSize = e.target.value;
      saveCfg();
    };
    document.getElementById('sapsong-bt-card-connect').onclick = () => connectPrinter();
    document.getElementById('sapsong-bt-card-test').onclick = () => {
      printHtml(`<div style="text-align:center;padding:8px;color:#000;"><div style="font-size:16px;font-weight:900;">SAPSONG HUB</div><div style="font-size:12px;margin:4px 0;">ทดสอบเชื่อมต่อ Bluetooth สำเร็จ!</div><div style="font-size:11px;">${new Date().toLocaleString('th-TH')}</div></div>`, cfg.paperSize);
    };
    updateUI();
  }

  // Lifecycle listeners for auto-reconnect on app open, resume, wake, and touch
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && cfg.enabled && !btCharacteristic) {
      reconnectPrinter(true).catch(() => {});
    }
  });
  window.addEventListener('focus', () => {
    if (cfg.enabled && !btCharacteristic) reconnectPrinter(true).catch(() => {});
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted && cfg.enabled && !btCharacteristic) autoReconnectOnLoad();
  });
  ['pointerdown', 'touchstart'].forEach(ev => {
    window.addEventListener(ev, () => {
      if (cfg.enabled && !btCharacteristic && !btReconnecting && (Date.now() - lastTouchTry > 8000)) {
        lastTouchTry = Date.now();
        reconnectPrinter(true).catch(() => {});
      }
    }, { passive: true });
  });

  function init() {
    mountSettingsCard();
    if (cfg.enabled) autoReconnectOnLoad();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.SapsongBTPrinter = {
    isEnabled: () => Boolean(cfg.enabled && !IS_IOS && navigator.bluetooth),
    isConnected: () => Boolean(btCharacteristic && btDevice && btDevice.gatt && btDevice.gatt.connected),
    connect: connectPrinter,
    reconnect: reconnectPrinter,
    printElement,
    printHtml
  };
})();
