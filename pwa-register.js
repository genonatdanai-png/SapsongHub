/* SAPSONG HUB — PWA Installer & Notification Helper */
(function () {
  if (window.__SAPSONG_PWA_LOADED__) return;
  window.__SAPSONG_PWA_LOADED__ = true;

  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
  const DISMISS_KEY = 'sapsong_pwa_dismiss_until';
  let deferredPrompt = null;
  let swRegistration = null;

  // 0. Dynamic per-page Manifest so installing from ANY page (e.g. superadmin.html, admin.html, rider.html)
  // opens that exact page (and preserves ?shop=... query params) as its own standalone app!
  (function applyPerPageManifest() {
    try {
      if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
      const pageMap = {
        'superadmin.html': { name: 'SAPSONG HUB — Super Admin', short: 'HUB Admin' },
        'admin.html':      { name: 'SAPSONG HUB — แอดมินร้านอาหาร', short: 'แอดมินร้าน' },
        'rider.html':      { name: 'SAPSONG HUB — ไรเดอร์', short: 'ไรเดอร์' },
        'course.html':     { name: 'SAPSONG HUB — คอร์สออนไลน์', short: 'คอร์สเรียน' },
        'course-admin.html': { name: 'SAPSONG HUB — แอดมินคอร์ส', short: 'แอดมินคอร์ส' },
        'dorm.html':       { name: 'SAPSONG HUB — หอพัก', short: 'บิลหอพัก' },
        'dorm-admin.html': { name: 'SAPSONG HUB — แอดมินหอพัก', short: 'แอดมินหอพัก' },
        'stock-admin.html': { name: 'SAPSONG HUB — สต็อกสินค้า', short: 'สต็อกสินค้า' },
        'court.html':      { name: 'SAPSONG HUB — จองสนามกีฬา', short: 'จองสนาม' },
        'court-admin.html': { name: 'SAPSONG HUB — แอดมินสนามกีฬา', short: 'แอดมินสนาม' },
        'tailor.html':     { name: 'SAPSONG HUB — ร้านตัดเสื้อผ้า', short: 'ตัดเสื้อผ้า' },
        'tailor-admin.html': { name: 'SAPSONG HUB — แอดมินตัดเสื้อ', short: 'แอดมินตัดเสื้อ' },
        'receipt.html':    { name: 'SAPSONG HUB — ใบเสร็จรับเงิน', short: 'ใบเสร็จ' }
      };
      const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
      const meta = pageMap[file] || { name: 'SAPSONG HUB — ทรัพย์ส่ง ฮับ', short: 'SAPSONG HUB' };
      const baseScope = new URL('./', location.href).href;
      const icon192 = new URL('./icons/icon-192.png', location.href).href;
      const icon512 = new URL('./icons/icon-512.png', location.href).href;
      const themeEl = document.querySelector('meta[name="theme-color"]');
      const themeColor = (themeEl && themeEl.getAttribute('content')) || '#0f172a';

      const dynamicManifest = {
        id: location.origin + location.pathname + location.search,
        name: meta.name,
        short_name: meta.short,
        start_url: location.href,
        scope: baseScope,
        display: 'standalone',
        orientation: 'portrait-primary',
        background_color: '#ffffff',
        theme_color: themeColor,
        lang: 'th',
        icons: [
          { src: icon192, sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
          { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ]
      };

      const encoded = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(dynamicManifest));
      const oldLink = document.querySelector('link[rel="manifest"]');
      const newLink = document.createElement('link');
      newLink.rel = 'manifest';
      newLink.href = encoded;
      if (oldLink && oldLink.parentNode) {
        oldLink.parentNode.replaceChild(newLink, oldLink);
      } else if (document.head) {
        document.head.appendChild(newLink);
      }
    } catch (e) {}
  })();

  // 1. Register Service Worker (requires HTTPS or localhost)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { scope: './' })
        .then((reg) => {
          swRegistration = reg;
        })
        .catch(() => {});
    });
  }

  // 2. Inject minimal styles for floating install button & iOS guide modal
  function ensureStyles() {
    if (document.getElementById('sapsong-pwa-style')) return;
    const style = document.createElement('style');
    style.id = 'sapsong-pwa-style';
    style.textContent = `
      #sapsong-pwa-bar {
        position: fixed;
        left: 14px;
        bottom: 16px;
        z-index: 99990;
        display: flex;
        align-items: center;
        gap: 8px;
        background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%);
        color: #fff;
        padding: 8px 12px 8px 10px;
        border-radius: 9999px;
        box-shadow: 0 10px 25px rgba(15, 23, 42, 0.35), 0 0 0 1px rgba(255,255,255,0.14);
        font-family: 'Prompt', 'Kanit', system-ui, -apple-system, sans-serif;
        font-size: 13px;
        line-height: 1.2;
        animation: sapsongPwaPop 0.35s cubic-bezier(0.22, 1, 0.36, 1);
      }
      @keyframes sapsongPwaPop {
        from { opacity: 0; transform: translateY(16px) scale(0.95); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }
      #sapsong-pwa-bar img {
        width: 28px;
        height: 28px;
        border-radius: 8px;
        background: #fff;
        object-fit: contain;
        padding: 2px;
      }
      #sapsong-pwa-install-btn {
        background: linear-gradient(135deg, #0ea5e9, #10b981);
        color: #fff;
        border: none;
        border-radius: 9999px;
        padding: 6px 12px;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
        white-space: nowrap;
      }
      #sapsong-pwa-install-btn:active { transform: scale(0.96); }
      #sapsong-pwa-close-btn {
        background: transparent;
        border: none;
        color: #94a3b8;
        font-size: 16px;
        cursor: pointer;
        padding: 2px 4px;
        line-height: 1;
      }
      #sapsong-pwa-ios-modal {
        position: fixed;
        inset: 0;
        z-index: 99999;
        background: rgba(15, 23, 42, 0.65);
        backdrop-filter: blur(4px);
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding: 16px;
        font-family: 'Prompt', 'Kanit', system-ui, sans-serif;
      }
      #sapsong-pwa-ios-card {
        width: 100%;
        max-width: 400px;
        background: #fff;
        color: #0f172a;
        border-radius: 20px;
        padding: 20px;
        box-shadow: 0 20px 50px rgba(0,0,0,0.3);
      }
    `;
    document.head.appendChild(style);
  }

  function isDismissed() {
    try {
      const until = Number(localStorage.getItem(DISMISS_KEY) || 0);
      return Date.now() < until;
    } catch (e) {
      return false;
    }
  }

  function showInstallBar() {
    if (isStandalone() || isDismissed()) return;
    if (document.getElementById('sapsong-pwa-bar')) return;
    ensureStyles();

    const bar = document.createElement('div');
    bar.id = 'sapsong-pwa-bar';
    bar.innerHTML = `
      <img src="./icons/icon-192.png" alt="SAPSONG HUB">
      <button id="sapsong-pwa-install-btn" type="button">📲 ติดตั้งแอป</button>
      <button id="sapsong-pwa-close-btn" type="button" aria-label="ปิด">✕</button>
    `;
    document.body.appendChild(bar);

    document.getElementById('sapsong-pwa-install-btn').addEventListener('click', () => {
      window.SapsongPWA.install();
    });
    document.getElementById('sapsong-pwa-close-btn').addEventListener('click', () => {
      bar.remove();
      try {
        localStorage.setItem(DISMISS_KEY, String(Date.now() + 7 * 24 * 60 * 60 * 1000));
      } catch (e) {}
    });
  }

  function showIOSModal() {
    ensureStyles();
    if (document.getElementById('sapsong-pwa-ios-modal')) return;
    const modal = document.createElement('div');
    modal.id = 'sapsong-pwa-ios-modal';
    modal.innerHTML = `
      <div id="sapsong-pwa-ios-card">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          <img src="./icons/icon-192.png" alt="SAPSONG HUB" style="width:48px;height:48px;border-radius:12px;border:1px solid #e2e8f0;">
          <div>
            <div style="font-weight:700;font-size:16px;">ติดตั้งแอป SAPSONG HUB</div>
            <div style="font-size:12px;color:#64748b;">สำหรับ iPhone / iPad (Safari)</div>
          </div>
        </div>
        <ol style="margin:0 0 16px 18px;padding:0;font-size:14px;line-height:1.7;color:#334155;">
          <li>แตะปุ่ม <b>แชร์ (Share ⎋)</b> ที่แถบด้านล่างของ Safari</li>
          <li>เลื่อนลงแล้วเลือก <b>"เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen ➕)</b></li>
          <li>กด <b>"เพิ่ม" (Add)</b> ที่มุมขวาบน</li>
        </ol>
        <button id="sapsong-pwa-ios-ok" type="button" style="width:100%;padding:10px;border:none;border-radius:12px;background:#0f172a;color:#fff;font-weight:700;font-size:14px;cursor:pointer;font-family:inherit;">เข้าใจแล้ว</button>
      </div>
    `;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.id === 'sapsong-pwa-ios-ok') modal.remove();
    });
  }

  // Capture Android / Chrome / Edge install prompt
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    showInstallBar();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    const bar = document.getElementById('sapsong-pwa-bar');
    if (bar) bar.remove();
  });

  // On iOS Safari (no beforeinstallprompt event), show subtle install pill after load
  window.addEventListener('load', () => {
    if (isIOS() && !isStandalone()) {
      setTimeout(showInstallBar, 1500);
    }
  });

  // Public API for all SAPSONG HUB pages
  window.SapsongPWA = {
    isStandalone,
    async install() {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          const bar = document.getElementById('sapsong-pwa-bar');
          if (bar) bar.remove();
        }
        deferredPrompt = null;
        return choice && choice.outcome === 'accepted';
      }
      if (isIOS()) {
        showIOSModal();
        return false;
      }
      alert('เปิดผ่าน Chrome / Edge (HTTPS) แล้วกดเมนูมุมขวาบน → "ติดตั้งแอป" หรือ "เพิ่มลงหน้าจอหลัก" ได้เลยครับ');
      return false;
    },
    async requestNotificationPermission() {
      if (!('Notification' in window)) return 'unsupported';
      if (Notification.permission === 'granted') return 'granted';
      return Notification.requestPermission();
    },
    async notify(title, body, url) {
      if (!('Notification' in window)) return false;
      if (Notification.permission !== 'granted') {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') return false;
      }
      try {
        if (swRegistration && swRegistration.active) {
          swRegistration.active.postMessage({
            type: 'SHOW_NOTIFICATION',
            title: title || 'SAPSONG HUB',
            body: body || '',
            url: url || location.href
          });
          return true;
        }
        new Notification(title || 'SAPSONG HUB', {
          body: body || '',
          icon: './icons/icon-192.png'
        });
        return true;
      } catch (e) {
        return false;
      }
    }
  };
})();
