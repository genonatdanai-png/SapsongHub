/* SAPSONG HUB — PWA Installer, Notification Helper & Global XSS Shield */
(function () {
  if (window.__SAPSONG_PWA_LOADED__) return;
  window.__SAPSONG_PWA_LOADED__ = true;

  // Global viewport scale, horizontal overflow & cross-platform safe-area guard across all 18 pages
  // Covers iOS (iPhone/iPad), Android, Windows, macOS, Linux — both installed PWA and browser modes
  try {
    const _ua = navigator.userAgent || '';
    const _isStandaloneNow =
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      (window.matchMedia && window.matchMedia('(display-mode: window-controls-overlay)').matches) ||
      window.navigator.standalone === true;
    const _isIOSNow =
      /iphone|ipad|ipod/i.test(_ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const _isAndroidNow = /android/i.test(_ua);
    const _isDesktopNow = !_isIOSNow && !_isAndroidNow;

    if (document.documentElement) {
      if (_isStandaloneNow) {
        document.documentElement.classList.add('sapsong-standalone');
        if (_isIOSNow) document.documentElement.classList.add('sapsong-ios-pwa');
        else if (_isAndroidNow) document.documentElement.classList.add('sapsong-android-pwa');
        else if (_isDesktopNow) document.documentElement.classList.add('sapsong-desktop-pwa');
      } else {
        document.documentElement.classList.add('sapsong-browser');
      }
    }

    if (!document.getElementById('sapsong-viewport-guard') && document.head) {
      const vg = document.createElement('style');
      vg.id = 'sapsong-viewport-guard';
      vg.textContent = `
        html, body { max-width: 100% !important; overflow-x: clip !important; }
        body { padding-bottom: max(16px, env(safe-area-inset-bottom, 0px)); }
        .marquee-wrap { width: 100% !important; max-width: 100% !important; overflow: hidden !important; contain: layout paint !important; box-sizing: border-box !important; }
        #sapsong-pwa-bar { max-width: calc(100vw - 24px) !important; box-sizing: border-box !important; }
        @media (max-width: 480px) {
          #sapsong-pwa-bar { left: 10px !important; bottom: calc(12px + env(safe-area-inset-bottom, 0px)) !important; padding: 6px 9px !important; gap: 6px !important; }
        }
        /* Universal top clearance across all platforms (iOS, iPadOS, Android, Windows, macOS) */
        nav.sticky,
        header.sticky,
        header.relative {
          padding-top: max(12px, env(safe-area-inset-top, 0px));
        }
        /* iOS / iPadOS PWA (Home Screen App): force clearance below status bar / Dynamic Island / notch */
        html.sapsong-ios-pwa nav.sticky,
        html.sapsong-ios-pwa header.sticky,
        html.sapsong-ios-pwa header.relative {
          padding-top: max(56px, calc(env(safe-area-inset-top, 0px) + 12px)) !important;
        }
        html.sapsong-ios-pwa body:not(:has(nav.sticky)):not(:has(header.sticky)):not(:has(header.relative)) {
          padding-top: max(60px, calc(env(safe-area-inset-top, 0px) + 16px)) !important;
        }
        /* Android PWA (all versions including Android 14/15/16 edge-to-edge & punch-hole) */
        html.sapsong-android-pwa nav.sticky,
        html.sapsong-android-pwa header.sticky,
        html.sapsong-android-pwa header.relative {
          padding-top: max(28px, calc(env(safe-area-inset-top, 0px) + 10px)) !important;
        }
        html.sapsong-android-pwa body:not(:has(nav.sticky)):not(:has(header.sticky)):not(:has(header.relative)) {
          padding-top: max(32px, calc(env(safe-area-inset-top, 0px) + 14px)) !important;
        }
        /* Windows / macOS / Desktop PWA */
        html.sapsong-desktop-pwa nav.sticky,
        html.sapsong-desktop-pwa header.sticky,
        html.sapsong-desktop-pwa header.relative {
          padding-top: max(14px, env(safe-area-inset-top, 0px)) !important;
        }
        html.sapsong-desktop-pwa body:not(:has(nav.sticky)):not(:has(header.sticky)):not(:has(header.relative)) {
          padding-top: max(24px, env(safe-area-inset-top, 0px)) !important;
        }
      `;
      document.head.appendChild(vg);
    }
  } catch (e) {}

  // Auto-load SAPSONG Visual & Audio Effects Engine (disabled on superadmin for calm readability)
  try {
    const isSuperAdminPage = location.pathname.toLowerCase().includes('superadmin');
    if (!isSuperAdminPage && !document.querySelector('script[src*="sapsong-fx.js"]') && document.head) {
      const fxScript = document.createElement('script');
      fxScript.src = './sapsong-fx.js?v=114';
      fxScript.defer = true;
      document.head.appendChild(fxScript);
    }
  } catch (e) {}

  // =========================================================================
  // Global XSS Shield (Protects all 14 HTML pages automatically)
  // =========================================================================
  window.escapeHtml = function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  };

  window.safeImgUrl = function safeImgUrl(url) {
    const s = String(url || '').trim();
    if (/^(data:image\/(?:png|jpe?g|webp|gif);base64,|https?:\/\/|\.{0,2}\/)/i.test(s)) return s;
    return '';
  };

  function sanitizeMarkup(html) {
    if (typeof html !== 'string' || (!html.includes('<') && !/javascript:/i.test(html))) return html;
    return html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
      .replace(/<(?:object|embed|applet|base)\b[^>]*>[\s\S]*?<\/(?:object|embed|applet|base)\s*>/gi, '')
      .replace(/<(?:object|embed|applet|base)\b[^>]*\/?>/gi, '')
      .replace(/\s+on(?:error|load|mouseover|mouseenter|mousemove|focus|blur|toggle|animationstart|transitionend|pointerover|auxclick)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(href|src|action|formaction)\s*=\s*(["'])\s*(?:javascript|vbscript):[^"']*\2/gi, '$1=$2#$2');
  }

  try {
    const desc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    if (desc && desc.set && desc.get) {
      Object.defineProperty(Element.prototype, 'innerHTML', {
        configurable: true,
        enumerable: desc.enumerable,
        get: desc.get,
        set: function (val) {
          return desc.set.call(this, typeof val === 'string' ? sanitizeMarkup(val) : val);
        }
      });
    }
  } catch (e) {}

  // Strip raw HTML angle brackets from user text inputs so payloads cannot be stored in Firebase
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (!el || !el.tagName) return;
    const tag = el.tagName.toUpperCase();
    if (tag === 'TEXTAREA' || (tag === 'INPUT' && (!el.type || el.type === 'text' || el.type === 'search' || el.type === 'tel'))) {
      if (typeof el.value === 'string' && /[<>]/.test(el.value)) {
        el.value = el.value.replace(/[<>]/g, '');
      }
    }
  }, true);

  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const isIOS = () =>
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const DISMISS_KEY = 'sapsong_pwa_dismiss_until';
  let deferredPrompt = null;
  let swRegistration = null;

  // 0. Dynamic per-page & per-shop Manifest:
  // - Opens exact page + ?shop=... query param
  // - Automatically adopts the customer's shop name once loaded from Firebase (via document.title)
  const pageMap = {
    'superadmin.html':   { name: 'SAPSONG HUB — Super Admin', short: 'HUB Admin', isShopPage: false },
    'admin.html':        { name: 'SAPSONG HUB — แอดมินร้านอาหาร', short: 'แอดมินร้าน', isShopPage: true, suffix: 'แอดมิน' },
    'rider.html':        { name: 'SAPSONG HUB — ไรเดอร์', short: 'ไรเดอร์', isShopPage: true, suffix: 'ไรเดอร์' },
    'index.html':        { name: 'SAPSONG HUB — สั่งอาหารออนไลน์', short: 'SAPSONG HUB', isShopPage: true },
    'course.html':       { name: 'SAPSONG HUB — คอร์สออนไลน์', short: 'คอร์สเรียน', isShopPage: true },
    'course-admin.html': { name: 'SAPSONG HUB — แอดมินคอร์ส', short: 'แอดมินคอร์ส', isShopPage: true, suffix: 'แอดมิน' },
    'dorm.html':         { name: 'SAPSONG HUB — หอพัก', short: 'บิลหอพัก', isShopPage: true },
    'dorm-admin.html':   { name: 'SAPSONG HUB — แอดมินหอพัก', short: 'แอดมินหอพัก', isShopPage: true, suffix: 'แอดมิน' },
    'stock-admin.html':  { name: 'SAPSONG HUB — สต็อกสินค้า', short: 'สต็อกสินค้า', isShopPage: true, suffix: 'สต็อก' },
    'court.html':        { name: 'SAPSONG HUB — จองสนามกีฬา', short: 'จองสนาม', isShopPage: true },
    'court-admin.html':  { name: 'SAPSONG HUB — แอดมินสนามกีฬา', short: 'แอดมินสนาม', isShopPage: true, suffix: 'แอดมิน' },
    'tailor.html':       { name: 'SAPSONG HUB — ร้านตัดเสื้อผ้า', short: 'ตัดเสื้อผ้า', isShopPage: true },
    'tailor-admin.html': { name: 'SAPSONG HUB — แอดมินตัดเสื้อ', short: 'แอดมินตัดเสื้อ', isShopPage: true, suffix: 'แอดมิน' },
    'lotto.html':        { name: 'SAPSONG HUB — แผงสลากออนไลน์', short: 'แผงสลาก', isShopPage: true },
    'lotto-admin.html':  { name: 'SAPSONG HUB — แอดมินแผงสลาก', short: 'แอดมินแผงสลาก', isShopPage: true, suffix: 'แอดมิน' },
    'dimsum.html':         { name: 'SAPSONG HUB — ร้านติ่มซำ', short: 'ร้านติ่มซำ', isShopPage: true },
    'dimsum-admin.html':   { name: 'SAPSONG HUB — แอดมินติ่มซำ', short: 'แอดมินติ่มซำ', isShopPage: true, suffix: 'แอดมิน' },
    'retail.html':         { name: 'SAPSONG HUB — ร้านค้าปลีกออนไลน์', short: 'ร้านค้าปลีก', isShopPage: true },
    'retail-admin.html':   { name: 'SAPSONG HUB — POS ค้าปลีก', short: 'POS ค้าปลีก', isShopPage: true, suffix: 'แอดมิน' },
    'retail-rider.html':   { name: 'SAPSONG HUB — ไรเดอร์ค้าปลีก', short: 'ไรเดอร์', isShopPage: true, suffix: 'ไรเดอร์' },
    'pharmacy.html':       { name: 'SAPSONG HUB — ร้านขายยาออนไลน์', short: 'ร้านขายยา', isShopPage: true },
    'pharmacy-admin.html': { name: 'SAPSONG HUB — POS ร้านขายยา', short: 'POS ร้านขายยา', isShopPage: true, suffix: 'แอดมิน' },
    'pharmacy-rider.html': { name: 'SAPSONG HUB — ไรเดอร์ส่งยา', short: 'ไรเดอร์ส่งยา', isShopPage: true, suffix: 'ไรเดอร์' },
    'egg.html':            { name: 'SAPSONG HUB — สั่งไข่ไก่สดหน้าฟาร์ม', short: 'ร้านไข่ไก่', isShopPage: true },
    'egg-admin.html':      { name: 'SAPSONG HUB — หลังบ้านฟาร์มไข่ไก่', short: 'หลังบ้านไข่ไก่', isShopPage: true, suffix: 'แอดมิน' },
    'egg-rider.html':      { name: 'SAPSONG HUB — สายส่ง/ไรเดอร์ไข่ไก่', short: 'สายส่งไข่', isShopPage: true, suffix: 'สายส่ง' },
    'egg-staff.html':      { name: 'SAPSONG HUB — ลงเวลาลูกจ้างฟาร์มไข่', short: 'ลูกจ้างฟาร์ม', isShopPage: true, suffix: 'ลูกจ้าง' },
    'egg-receipt.html':    { name: 'SAPSONG HUB — ใบเสร็จ/ใบวางบิลไข่ไก่', short: 'ใบเสร็จไข่', isShopPage: true },
    'franchise.html':       { name: 'SAPSONG HUB — สั่งสินค้าแฟรนไชส์ (B2B)', short: 'สั่งของแฟรนไชส์', isShopPage: true },
    'franchise-admin.html': { name: 'SAPSONG HUB — คลังกลางแฟรนไชส์', short: 'คลังแฟรนไชส์', isShopPage: true, suffix: 'คลังกลาง' },
    'franchise-rider.html': { name: 'SAPSONG HUB — ไรเดอร์แฟรนไชส์', short: 'ไรเดอร์คลัง', isShopPage: true, suffix: 'ไรเดอร์' },
    'receipt.html':        { name: 'SAPSONG HUB — ใบเสร็จรับเงิน', short: 'ใบเสร็จ', isShopPage: true }
  };

  let currentAppInfo = { name: '', shortName: '', icon192: '', icon512: '' };
  let detectedShopLogoSrc = '';
  let generatedShopIcons = null; // { src, icon192, icon512 }

  function buildSquareIconDataUrl(img, size) {
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    const pad = Math.round(size * 0.06);
    const avail = size - pad * 2;
    const scale = Math.min(avail / img.width, avail / img.height);
    const dw = Math.round(img.width * scale);
    const dh = Math.round(img.height * scale);
    const dx = Math.floor((size - dw) / 2);
    const dy = Math.floor((size - dh) / 2);
    ctx.drawImage(img, dx, dy, dw, dh);
    return c.toDataURL('image/png');
  }

  function syncShopLogoIcons(logoSrc) {
    if (!logoSrc || logoSrc === detectedShopLogoSrc) return;
    if (!logoSrc.startsWith('data:image/') && !logoSrc.startsWith('http')) return;
    detectedShopLogoSrc = logoSrc;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const i192 = buildSquareIconDataUrl(img, 192);
        const i512 = buildSquareIconDataUrl(img, 512);
        generatedShopIcons = { src: logoSrc, icon192: i192, icon512: i512 };
        // Update Apple Touch Icon (iPhone/iPad) & Favicon
        const appleIcon = document.querySelector('link[rel="apple-touch-icon"]');
        if (appleIcon) appleIcon.href = i192;
        const favIcon = document.querySelector('link[rel="icon"]');
        if (favIcon) favIcon.href = i192;
        const barImg = document.querySelector('#sapsong-pwa-bar img');
        if (barImg) barImg.src = i192;
        applyDynamicManifest();
      } catch (e) {}
    };
    img.src = logoSrc;
  }

  function watchShopLogoElement() {
    const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    if (file === 'superadmin.html') return;
    const checkLogo = () => {
      const el = document.getElementById('hdr-logo') || document.getElementById('shop-logo');
      if (el && el.getAttribute('src') && !el.classList.contains('hidden')) {
        syncShopLogoIcons(el.getAttribute('src'));
      }
    };
    checkLogo();
    if (typeof MutationObserver !== 'undefined') {
      const el = document.getElementById('hdr-logo') || document.getElementById('shop-logo');
      if (el) {
        new MutationObserver(checkLogo).observe(el, { attributes: true, attributeFilter: ['src', 'class'] });
      }
    }
  }

  function extractShopNameFromTitle(rawTitle) {
    if (!rawTitle) return '';
    const cleaned = rawTitle
      .replace(/\s*[-–—|]\s*(Sapsong\s*HUB|สั่งอาหารออนไลน์|คอร์สเรียนออนไลน์|แจ้งบิลค่าเช่า|จองสนามกีฬา|ร้านตัดเสื้อผ้า|สั่งตัดเสื้อผ้า|แผงสลากออนไลน์|ร้านติ่มซำ|ระบบ.*).*$/i, '')
      .trim();
    if (!cleaned || /^(Sapsong\s*HUB|ระบบ|คอร์สเรียน|ใบเสร็จ)/i.test(cleaned)) return '';
    return cleaned;
  }

  function applyDynamicManifest(customInfo) {
    try {
      if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
      const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
      // Keep superadmin.html bound to its static manifest-superadmin.json so Windows/Chrome always opens superadmin.html
      if (file === 'superadmin.html' && !customInfo) return;
      const meta = pageMap[file] || { name: 'SAPSONG HUB — ทรัพย์ส่ง ฮับ', short: 'SAPSONG HUB', isShopPage: true };

      const params = new URLSearchParams(location.search);
      const shopParam = (params.get('shop') || params.get('id') || '').trim();
      const titleShop = meta.isShopPage ? extractShopNameFromTitle(document.title) : '';

      let appName = (customInfo && customInfo.name) || '';
      let shortName = (customInfo && customInfo.shortName) || '';

      if (!appName) {
        if (titleShop) {
          appName = meta.suffix ? `${titleShop} (${meta.suffix})` : titleShop;
          shortName = shortName || titleShop;
        } else if (meta.isShopPage && shopParam) {
          appName = meta.suffix ? `${shopParam} (${meta.suffix})` : shopParam;
          shortName = shortName || shopParam;
        } else {
          appName = meta.name;
          shortName = shortName || meta.short;
        }
      }
      if (!shortName) shortName = appName;
      if (shortName.length > 20) shortName = shortName.slice(0, 20).trim();

      const icon192 = (customInfo && customInfo.icon) || (generatedShopIcons && generatedShopIcons.icon192) || new URL('./icons/icon-192.png', location.href).href;
      const icon512 = (customInfo && customInfo.icon) || (generatedShopIcons && generatedShopIcons.icon512) || new URL('./icons/icon-512.png', location.href).href;

      // Avoid redundant DOM updates if unchanged
      if (currentAppInfo.name === appName && currentAppInfo.shortName === shortName && currentAppInfo.icon192 === icon192) {
        return;
      }
      currentAppInfo = { name: appName, shortName, icon192, icon512 };

      // Android Chrome WebAPK strictly requires a stable, real HTTPS manifest URL
      // (NEVER replace <link rel="manifest"> with a blob: URL or data: icon URLs!).
      // Keep ./manifest.json intact so first load & SW-served manifest both pass Android WebAPK checks.
      let manifestLink = document.querySelector('link[rel="manifest"]');
      if (!manifestLink && document.head) {
        manifestLink = document.createElement('link');
        manifestLink.rel = 'manifest';
        manifestLink.href = file === 'superadmin.html' ? './manifest-superadmin.json' : './manifest.json';
        document.head.appendChild(manifestLink);
      } else if (manifestLink && String(manifestLink.href || '').startsWith('blob:')) {
        manifestLink.href = file === 'superadmin.html' ? './manifest-superadmin.json' : './manifest.json';
      }

      // Sync iOS Home Screen title as well
      let iosTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (!iosTitle && document.head) {
        iosTitle = document.createElement('meta');
        iosTitle.name = 'apple-mobile-web-app-title';
        document.head.appendChild(iosTitle);
      }
      if (iosTitle) iosTitle.setAttribute('content', shortName);
    } catch (e) {}
  }

  function fetchShopBrandingFromFirebase() {
    try {
      const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
      if (file === 'superadmin.html' || file === 'stock-admin.html') return;
      const params = new URLSearchParams(location.search);
      const shopId = (params.get('shop') || params.get('id') || (file === 'index.html' || file === 'admin.html' || file === 'rider.html' ? 'pangnawat' : '')).trim().toLowerCase();
      if (!shopId) return;

      const rootMap = {
        'index.html':        { root: 'shops_data',   node: 'paymentConfig' },
        'admin.html':        { root: 'shops_data',   node: 'paymentConfig' },
        'rider.html':        { root: 'shops_data',   node: 'paymentConfig' },
        'receipt.html':      { root: 'shops_data',   node: 'paymentConfig' },
        'course.html':       { root: 'courses_data', node: 'config' },
        'course-admin.html': { root: 'courses_data', node: 'config' },
        'dorm.html':         { root: 'dorms_data',   node: 'config' },
        'dorm-admin.html':   { root: 'dorms_data',   node: 'config' },
        'court.html':        { root: 'courts_data',  node: 'config' },
        'court-admin.html':  { root: 'courts_data',  node: 'config' },
        'tailor.html':       { root: 'tailors_data', node: 'config' },
        'tailor-admin.html': { root: 'tailors_data', node: 'config' },
        'lotto.html':        { root: 'lottos_data',  node: 'config' },
        'lotto-admin.html':  { root: 'lottos_data',  node: 'config' },
        'dimsum.html':         { root: 'dimsums_data',   node: 'config' },
        'dimsum-admin.html':   { root: 'dimsums_data',   node: 'config' },
        'retail.html':         { root: 'retails_data',   node: 'config' },
        'retail-admin.html':   { root: 'retails_data',   node: 'config' },
        'retail-rider.html':   { root: 'retails_data',   node: 'config' },
        'pharmacy.html':       { root: 'pharmacys_data', node: 'config' },
        'pharmacy-admin.html': { root: 'pharmacys_data', node: 'config' },
        'pharmacy-rider.html': { root: 'pharmacys_data', node: 'config' },
        'egg.html':            { root: 'eggs_data',       node: 'config' },
        'egg-admin.html':      { root: 'eggs_data',       node: 'config' },
        'egg-rider.html':      { root: 'eggs_data',       node: 'config' },
        'egg-staff.html':      { root: 'eggs_data',       node: 'config' },
        'egg-receipt.html':    { root: 'eggs_data',       node: 'config' },
        'franchise.html':       { root: 'franchises_data', node: 'config' },
        'franchise-admin.html': { root: 'franchises_data', node: 'config' },
        'franchise-rider.html': { root: 'franchises_data', node: 'config' }
      };
      const target = rootMap[file];
      if (!target) return;

      const dbBase = 'https://sapsonghub-default-rtdb.asia-southeast1.firebasedatabase.app';
      Promise.all([
        fetch(`${dbBase}/${target.root}/${encodeURIComponent(shopId)}/${target.node}.json`).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`${dbBase}/sapsong_hub_shops/${encodeURIComponent(shopId)}.json`).then(r => r.ok ? r.json() : null).catch(() => null)
      ])
        .then(([cfg, hubShop]) => {
          const cfgName = cfg && (cfg.shopName || cfg.farmName || cfg.academyName || cfg.dormName || cfg.arenaName);
          const realName = String((cfgName && cfgName.toLowerCase() !== shopId ? cfgName : '') || (hubShop && hubShop.name) || cfgName || '').trim();
          if (realName) {
            const meta = pageMap[file] || {};
            const fullName = meta.suffix ? `${realName} (${meta.suffix})` : realName;
            applyDynamicManifest({ name: fullName, shortName: meta.suffix ? `${realName.slice(0, 12)} (${meta.suffix})` : realName });
          }
          if (cfg && cfg.shopLogo) {
            syncShopLogoIcons(cfg.shopLogo);
          }
        })
        .catch(() => {});
    } catch (e) {}
  }

  // Apply immediately on load, then auto-update whenever Firebase sets document.title or shop logo
  applyDynamicManifest();
  watchShopLogoElement();
  fetchShopBrandingFromFirebase();
  window.addEventListener('DOMContentLoaded', watchShopLogoElement);
  window.addEventListener('load', watchShopLogoElement);
  const titleEl = document.querySelector('title');
  if (titleEl && typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => applyDynamicManifest()).observe(titleEl, {
      childList: true,
      characterData: true,
      subtree: true
    });
  }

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

  function showInstallBar(forceShow) {
    if (!document.body || isStandalone()) return;
    if (!forceShow && isDismissed()) return;
    if (document.getElementById('sapsong-pwa-bar')) return;
    ensureStyles();

    const bar = document.createElement('div');
    bar.id = 'sapsong-pwa-bar';
    bar.className = 'no-print';
    const barIcon = (generatedShopIcons && generatedShopIcons.icon192) || './icons/icon-192.png';
    bar.innerHTML = `
      <img src="${window.escapeHtml(barIcon)}" alt="SAPSONG HUB">
      <button id="sapsong-pwa-install-btn" type="button">📲 ลงโปรแกรมหน้าจอ</button>
      <button id="sapsong-pwa-close-btn" type="button" aria-label="ปิด">✕</button>
    `;
    document.body.appendChild(bar);

    document.getElementById('sapsong-pwa-install-btn').addEventListener('click', () => {
      window.SapsongPWA.install();
    });
    document.getElementById('sapsong-pwa-close-btn').addEventListener('click', () => {
      bar.remove();
      try {
        localStorage.setItem(DISMISS_KEY, String(Date.now() + 24 * 60 * 60 * 1000));
      } catch (e) {}
    });
  }

  function isInAppBrowser() {
    const ua = navigator.userAgent || '';
    return /\bLine\/|FBAN|FBAV|Instagram|MicroMessenger|TikTok/i.test(ua);
  }

  function isMacSafari() {
    const ua = navigator.userAgent || '';
    return /Macintosh/i.test(ua) && /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/i.test(ua);
  }

  function isAndroid() {
    return /android/i.test(navigator.userAgent || '');
  }

  function showInstallGuideModal() {
    if (!document.body) return;
    ensureStyles();
    const old = document.getElementById('sapsong-pwa-ios-modal');
    if (old) old.remove();

    const iconSrc = (generatedShopIcons && generatedShopIcons.icon192) || './icons/icon-192.png';
    const appTitle = (currentAppInfo && currentAppInfo.name) || 'SAPSONG HUB';
    let platformLabel = 'Windows / Mac (Chrome / Edge)';
    let stepsHtml = `
      <li>กดไอคอน <b>ติดตั้งแอป (🖥↓ หรือ ⊕)</b> ที่มุมขวาของแถบที่อยู่ด้านบน</li>
      <li>หรือกดเมนู <b>⋮ (มุมขวาบน)</b> → <b>"บันทึกและแชร์ / แอป"</b> → <b>"ติดตั้งหน้านี้เป็นแอป"</b></li>
      <li>กด <b>"ติดตั้ง (Install)"</b> — ไอคอนโปรแกรมจะขึ้นที่หน้าจอทันที</li>
    `;

    if (isInAppBrowser()) {
      platformLabel = 'กำลังเปิดในแอป (LINE / Facebook / IG)';
      stepsHtml = `
        <li>เบราว์เซอร์ในแอปแชทยังไม่รองรับการติดตั้งโดยตรง ให้กดปุ่ม <b>"📋 คัดลอกลิงก์"</b> ด้านล่าง</li>
        <li>หรือแตะเมนู <b>⋮ / ⋯</b> แล้วเลือก <b>"เปิดใน Safari"</b> (iPhone/iPad) หรือ <b>"เปิดใน Chrome"</b> (Android)</li>
        <li>เมื่อเปิดใน Safari / Chrome แล้ว กดปุ่ม <b>"📲 ลงโปรแกรมหน้าจอ"</b> อีกครั้งได้เลยครับ</li>
      `;
    } else if (isIOS()) {
      platformLabel = 'สำหรับ iPhone / iPad (Safari)';
      stepsHtml = `
        <li>แตะปุ่ม <b>แชร์ (Share ⎋)</b> (iPhone อยู่ด้านล่าง / iPad อยู่ด้านบน)</li>
        <li>เลื่อนลงแล้วเลือก <b>"เพิ่มไปยังหน้าจอโฮม" (Add to Home Screen ➕)</b></li>
        <li>แตะ <b>"เพิ่ม" (Add)</b> — ไอคอนแอปจะขึ้นที่หน้าจอโฮมทันที</li>
      `;
    } else if (isAndroid()) {
      platformLabel = 'สำหรับ Android (Chrome / Edge)';
      stepsHtml = `
        <li>แตะเมนู <b>⋮ (3 จุดมุมขวาบน)</b> ของเบราว์เซอร์</li>
        <li>เลือก <b>"ติดตั้งแอป" (Install app)</b> หรือ <b>"เพิ่มลงหน้าจอหลัก" (Add to Home screen)</b></li>
        <li>แตะ <b>"ติดตั้ง"</b> — ไอคอนแอปจะขึ้นที่หน้าจอทันที</li>
      `;
    } else if (isMacSafari()) {
      platformLabel = 'สำหรับ macOS (Safari)';
      stepsHtml = `
        <li>คลิกเมนู <b>File (ไฟล์)</b> ด้านบนซ้าย หรือกดปุ่ม <b>แชร์ (Share ⎋)</b></li>
        <li>เลือก <b>"Add to Dock" (เพิ่มไปยัง Dock)</b></li>
        <li>คลิก <b>"Add"</b> — โปรแกรมจะขึ้นบน Dock เปิดใช้งานเหมือนแอปจริงทันที</li>
      `;
    }

    const modal = document.createElement('div');
    modal.id = 'sapsong-pwa-ios-modal';
    modal.className = 'no-print';
    modal.innerHTML = `
      <div id="sapsong-pwa-ios-card">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:12px;">
          <img src="${window.escapeHtml(iconSrc)}" alt="App Icon" style="width:48px;height:48px;border-radius:12px;border:1px solid #e2e8f0;object-fit:contain;background:#fff;">
          <div style="min-width:0;">
            <div style="font-weight:800;font-size:15px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📲 ลงโปรแกรมหน้าจอ</div>
            <div style="font-size:12px;color:#0f172a;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${window.escapeHtml(appTitle)}</div>
            <div style="font-size:11px;color:#64748b;">${platformLabel}</div>
          </div>
        </div>
        <ol style="margin:0 0 14px 18px;padding:0;font-size:13.5px;line-height:1.7;color:#334155;">
          ${stepsHtml}
        </ol>
        <div style="display:flex;gap:8px;">
          <button id="sapsong-pwa-copy-url" type="button" style="flex:1;padding:10px;border:1px solid #cbd5e1;border-radius:12px;background:#f8fafc;color:#0f172a;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit;">📋 คัดลอกลิงก์</button>
          <button id="sapsong-pwa-ios-ok" type="button" style="flex:1;padding:10px;border:none;border-radius:12px;background:#0f172a;color:#fff;font-weight:700;font-size:13px;cursor:pointer;font-family:inherit;">เข้าใจแล้ว</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    const copyBtn = document.getElementById('sapsong-pwa-copy-url');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(location.href).then(() => {
            copyBtn.textContent = '✅ คัดลอกแล้ว';
            setTimeout(() => { copyBtn.textContent = '📋 คัดลอกลิงก์'; }, 2000);
          }).catch(() => {});
        }
      });
    }
    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.id === 'sapsong-pwa-ios-ok') modal.remove();
    });
  }

  function showIOSModal() {
    showInstallGuideModal();
  }

  function mountSidebarInstallButton() {
    if (isStandalone()) return;
    const tools = document.getElementById('ss-nav-tools');
    if (!tools || document.getElementById('sapsong-btn-install-app')) return;
    const btn = document.createElement('button');
    btn.id = 'sapsong-btn-install-app';
    btn.type = 'button';
    btn.textContent = '📲 ลงโปรแกรมหน้าจอ';
    btn.addEventListener('click', () => {
      window.SapsongPWA.install();
    });
    tools.appendChild(btn);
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
    const sbBtn = document.getElementById('sapsong-btn-install-app');
    if (sbBtn) sbBtn.remove();
  });

  // Show install button on ALL platforms (iOS, Android, Windows, macOS) when not already installed
  window.addEventListener('load', () => {
    if (!isStandalone()) {
      setTimeout(() => showInstallBar(false), 1000);
      setTimeout(mountSidebarInstallButton, 600);
      setTimeout(mountSidebarInstallButton, 1800);
    }
  });

  // Public API for all SAPSONG HUB pages
  const VAPID_PUBLIC_KEY = 'BKn_c8KfwJGrwzykLMtbensCm7mmkDGSLotlUYooiTKtFD9Cmy-UNv-hPQWz4kQirH3AwONgu7xaNWUTyqnxJoI';
  const DB_BASE_URL = 'https://sapsonghub-default-rtdb.asia-southeast1.firebasedatabase.app';
  let cachedPushWorkerUrl = null;

  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  function getCurrentShopIdForPush() {
    const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    if (file === 'superadmin.html') return 'superadmin';
    const params = new URLSearchParams(location.search);
    return (params.get('shop') || params.get('id') || (file === 'index.html' || file === 'admin.html' || file === 'rider.html' ? 'pangnawat' : '')).trim().toLowerCase();
  }

  function isAdminOrRiderPage() {
    const file = (location.pathname.split('/').pop() || '').toLowerCase();
    return (
      file.includes('-admin.html') ||
      file === 'admin.html' ||
      file === 'rider.html' ||
      file.includes('-rider.html') ||
      file === 'egg-staff.html' ||
      file === 'superadmin.html'
    );
  }

  const DEFAULT_PUSH_WORKER_URL = 'https://sapsong-push.genonatdanai.workers.dev';
  async function getPushWorkerUrl() {
    if (cachedPushWorkerUrl !== null) return cachedPushWorkerUrl;
    try {
      const r = await fetch(`${DB_BASE_URL}/sapsong_hub_config/pushWorkerUrl.json`);
      const u = r.ok ? await r.json() : '';
      cachedPushWorkerUrl = (typeof u === 'string' && u.startsWith('http')) ? u.trim() : DEFAULT_PUSH_WORKER_URL;
    } catch (e) { cachedPushWorkerUrl = DEFAULT_PUSH_WORKER_URL; }
    return cachedPushWorkerUrl;
  }

  async function subscribeBackgroundPush() {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      alert('เบราว์เซอร์นี้ยังไม่รองรับแจ้งเตือนปิดจอ (บน iPhone/iPad กรุณาเพิ่มลงหน้าจอโฮมผ่าน Safari ก่อนแล้วเปิดจากไอคอนแอปครับ)');
      return false;
    }
    const shopId = getCurrentShopIdForPush();
    if (!shopId) return alert('ไม่พบรหัสร้าน (?shop=...)');

    const perm = await Notification.requestPermission();
    if (perm !== 'granted') {
      alert('กรุณากดอนุญาต (Allow) การแจ้งเตือนเพื่อรับออเดอร์ขณะปิดหน้าจอครับ');
      return false;
    }
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
        });
      }
      const subJson = sub.toJSON();
      let devId = localStorage.getItem('sapsong_push_devid') || ('dev_' + Math.random().toString(36).slice(2, 10));
      localStorage.setItem('sapsong_push_devid', devId);

      // Save subscription to Firebase & verify Rules allowed it
      const saveRes = await fetch(`${DB_BASE_URL}/push_subscriptions/${encodeURIComponent(shopId)}/${devId}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: subJson.endpoint,
          keys: subJson.keys || {},
          page: location.pathname.split('/').pop() || 'admin.html',
          updatedAt: Date.now()
        })
      });
      if (!saveRes.ok) {
        throw new Error(`Firebase Rules ปฏิเสธการบันทึก (HTTP ${saveRes.status}) — กรุณาก๊อป รูน.txt ล่าสุดไปกด Publish ใน Firebase Console ก่อนครับ!`);
      }
      if (reg.active) {
        reg.active.postMessage({ type: 'SET_PUSH_SHOP', shopId, url: location.href });
      }
      localStorage.setItem(`sapsong_push_on_${shopId}`, '1');
      updatePushPillUI(true);

      // Fire a real live test Push through Cloudflare Worker immediately to verify end-to-end!
      await fetch(`${DB_BASE_URL}/push_alerts/${encodeURIComponent(shopId)}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: '✅ เปิดแจ้งเตือนปิดจอสำเร็จ!',
          body: `ร้าน ${shopId} พร้อมรับแจ้งเตือนออเดอร์ใหม่แม้ปิดหน้าจอแล้วครับ`,
          url: location.href,
          createdAt: Date.now()
        })
      });
      const workerUrl = await getPushWorkerUrl();
      let testNote = '';
      if (workerUrl) {
        const wr = await fetch(workerUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shopId })
        });
        const wj = await wr.json().catch(() => ({}));
        testNote = `\n(ผลทดสอบยิง Push จริง: ส่งสำเร็จ ${wj.sent || 0} เครื่อง / พลาด ${wj.failed || 0} เครื่อง)`;
      }
      alert('✅ เปิดแจ้งเตือนปิดหน้าจอเรียบร้อยแล้ว!' + testNote);
      return true;
    } catch (e) {
      alert('เปิดแจ้งเตือนไม่สำเร็จ: ' + e.message);
      return false;
    }
  }

  async function triggerShopPush(shopId, title, body, url) {
    try {
      // Trigger one-shot celebration once when a customer submits an order on a storefront
      if (!isAdminOrRiderPage() && window.SapsongFX && typeof window.SapsongFX.celebrateOrder === 'function') {
        window.SapsongFX.celebrateOrder(title);
      }
      if (window.__SAPSONG_DEMO_MODE__) return true;
      const sid = String(shopId || getCurrentShopIdForPush() || '').trim().toLowerCase();
      if (!sid) return false;
      // 1. Save latest alert text in Firebase so sw.js displays exact Thai message
      await fetch(`${DB_BASE_URL}/push_alerts/${encodeURIComponent(sid)}.json`, {
        method: 'PUT',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: String(title || 'SAPSONG HUB').slice(0, 120),
          body: String(body || 'มีรายการใหม่เข้ามาในระบบ').slice(0, 220),
          url: url || './admin.html?shop=' + encodeURIComponent(sid),
          createdAt: Date.now()
        })
      });
      // 2. Wake all subscribed admin/rider devices via Cloudflare Worker
      const workerUrl = await getPushWorkerUrl();
      if (!workerUrl) return false;
      fetch(workerUrl, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopId: sid })
      }).catch(() => {});
      return true;
    } catch (e) {
      return false;
    }
  }

  function updatePushPillUI(isOn) {
    const btn = document.getElementById('sapsong-push-pill-btn');
    if (btn) {
      if (isOn) {
        btn.innerText = '✅ เปิดอยู่ (กดทดสอบ)';
        btn.style.background = 'linear-gradient(135deg, #059669, #10b981)';
      } else {
        btn.innerText = '🔔 เปิดแจ้งเตือนปิดจอ';
        btn.style.background = 'linear-gradient(135deg, #f59e0b, #ea580c)';
      }
    }
  }

  function mountAdminPushPill() {
    if (!document.body || !isAdminOrRiderPage()) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') return;
    const shopId = getCurrentShopIdForPush();
    if (!shopId) return;
    const alreadyOn = ('Notification' in window && Notification.permission === 'granted' && localStorage.getItem(`sapsong_push_on_${shopId}`) === '1');

    // Keep Service Worker push metadata synced with current active shop when already subscribed
    if (alreadyOn && 'serviceWorker' in navigator) {
      navigator.serviceWorker.ready.then((reg) => {
        if (reg && reg.active) {
          reg.active.postMessage({ type: 'SET_PUSH_SHOP', shopId, url: location.href });
        }
      }).catch(() => {});
    }

    if (document.getElementById('sapsong-push-settings-card')) {
      updatePushPillUI(alreadyOn);
      return;
    }

    // Place strictly inside Settings tab on all admin & SuperAdmin pages;
    // fallback to portal main container only for rider/staff pages (which have no Settings tab).
    const file = (location.pathname.split('/').pop() || '').toLowerCase();
    const isSettingsPage = file.includes('-admin.html') || file === 'admin.html' || file === 'superadmin.html';
    const settingsContainer =
      document.getElementById('view-settings') ||
      document.querySelector('section#tab-settings, div#tab-settings') ||
      document.getElementById('sec-settings');
    const riderList = document.getElementById('rider-orders-list');
    const container = isSettingsPage
      ? settingsContainer
      : (
          settingsContainer ||
          document.querySelector('#main-app main') ||
          document.getElementById('main-app') ||
          document.querySelector('#personal-app main') ||
          document.getElementById('personal-app') ||
          (riderList && riderList.parentNode) ||
          document.querySelector('main')
        );
    if (!container) return;

    const isSuper = (shopId === 'superadmin');
    const descText = isSuper
      ? 'รับแจ้งเตือนคำขอต่ออายุแพ็กเกจและแจ้งปัญหาจากร้านค้าเด้งทะลุหน้าจอล็อก'
      : 'รับแจ้งเตือนออเดอร์/งานส่งใหม่เด้งทะลุหน้าจอล็อก แม้ปิดแอปหรือล็อกจอมือถือ';

    const card = document.createElement('div');
    card.id = 'sapsong-push-settings-card';
    card.style.cssText = 'width:100%;max-width:42rem;margin:0 0 14px 0;padding:14px 16px;border-radius:18px;background:linear-gradient(135deg,#fffbeb,#fef3c7);border:1.5px solid #fcd34d;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;font-family:Prompt,system-ui,sans-serif;';
    card.innerHTML = `
      <div style="min-width:0;flex:1;">
        <div style="font-weight:800;font-size:13px;color:#78350f;">🔔 แจ้งเตือนปิดหน้าจอ (Push Notification)</div>
        <div style="font-size:11px;color:#92400e;margin-top:2px;">${descText}</div>
      </div>
      <button id="sapsong-push-pill-btn" type="button" style="color:#fff;border:none;border-radius:12px;padding:9px 14px;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 4px 10px rgba(15,23,42,0.18);font-family:inherit;white-space:nowrap;"></button>
    `;
    container.prepend(card);

    document.getElementById('sapsong-push-pill-btn').addEventListener('click', () => subscribeBackgroundPush());
    updatePushPillUI(alreadyOn);
  }

  // =========================================================================
  // Per-Shop 1-Click Backup & Restore Card inside Settings Tab (All 8 Admin Systems)
  // =========================================================================
  const ADMIN_BACKUP_ROOTS = {
    'admin.html':        'shops_data',
    'course-admin.html': 'courses_data',
    'dorm-admin.html':   'dorms_data',
    'stock-admin.html':  'stocks_data',
    'court-admin.html':  'courts_data',
    'tailor-admin.html': 'tailors_data',
    'lotto-admin.html':  'lottos_data',
    'dimsum-admin.html': 'dimsums_data',
    'retail-admin.html': 'retails_data',
    'pharmacy-admin.html': 'pharmacys_data',
    'egg-admin.html': 'eggs_data'
  };

  function mountShopBackupCard() {
    if (!document.body) return;
    const file = (location.pathname.split('/').pop() || '').toLowerCase();
    const root = ADMIN_BACKUP_ROOTS[file];
    if (!root) return;
    if (document.getElementById('sapsong-shop-backup-card')) return;
    const shopId = getCurrentShopIdForPush();
    if (!shopId) return;

    const container =
      document.getElementById('view-settings') ||
      document.querySelector('section#tab-settings');
    if (!container) return;

    const card = document.createElement('div');
    card.id = 'sapsong-shop-backup-card';
    card.style.cssText = 'width:100%;max-width:42rem;margin:0 0 14px 0;padding:14px 16px;border-radius:18px;background:linear-gradient(135deg,#f0f9ff,#e0f2fe);border:1.5px solid #7dd3fc;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;box-sizing:border-box;font-family:Prompt,system-ui,sans-serif;';
    card.innerHTML = `
      <div style="min-width:0;flex:1 1 240px;">
        <div style="font-weight:800;font-size:13px;color:#0c4a6e;">☁️ สำรองข้อมูลยอดขายอัตโนมัติ (เก็บย้อนหลัง 1 ปี)</div>
        <div id="sapsong-cloud-backup-status" style="font-size:11px;color:#0369a1;margin-top:2px;">ระบบสำรองยอดขาย/ออเดอร์/เมนูร้าน <b>${window.escapeHtml(shopId)}</b> บนคลาวด์อัตโนมัติ (ตัดรูปสลิปออกเพื่อให้เก็บได้เป็นปี)</div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
        <button id="sapsong-btn-cloud-restore" type="button" style="background:linear-gradient(135deg,#0f766e,#0d9488);color:#fff;border:none;border-radius:12px;padding:9px 13px;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 4px 10px rgba(13,148,136,0.25);font-family:inherit;white-space:nowrap;">☁️ กู้คืนจากระบบ</button>
        <button id="sapsong-btn-del-log" type="button" style="background:linear-gradient(135deg,#dc2626,#e11d48);color:#fff;border:none;border-radius:12px;padding:9px 13px;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 4px 10px rgba(225,29,72,0.25);font-family:inherit;white-space:nowrap;">🗑️ ประวัติการลบ (30 วัน)</button>
        <button id="sapsong-btn-shop-backup" type="button" style="background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;border:none;border-radius:12px;padding:9px 13px;font-size:12px;font-weight:800;cursor:pointer;box-shadow:0 4px 10px rgba(2,132,199,0.25);font-family:inherit;white-space:nowrap;">⬇️ โหลดไฟล์ (.json)</button>
        <button id="sapsong-btn-shop-restore" type="button" style="background:#fff;color:#0369a1;border:1.5px solid #38bdf8;border-radius:12px;padding:8px 12px;font-size:12px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;">⬆️ กู้จากไฟล์</button>
        <input id="sapsong-inp-shop-restore" type="file" accept="application/json,.json" style="display:none;">
      </div>
    `;

    const pushCard = document.getElementById('sapsong-push-settings-card');
    if (pushCard && pushCard.parentNode === container) {
      pushCard.insertAdjacentElement('afterend', card);
    } else {
      container.prepend(card);
    }

    const btnCloudRestore = document.getElementById('sapsong-btn-cloud-restore');
    const btnDelLog = document.getElementById('sapsong-btn-del-log');
    const btnBackup = document.getElementById('sapsong-btn-shop-backup');
    const btnRestore = document.getElementById('sapsong-btn-shop-restore');
    const inpRestore = document.getElementById('sapsong-inp-shop-restore');
    const statusEl = document.getElementById('sapsong-cloud-backup-status');

    // Strip heavy base64 slip images so sales/orders/menus/config can be archived for 1+ year in tiny KB
    function stripSlipImagesForCloud(obj) {
      if (obj === null || obj === undefined || typeof obj !== 'object') return obj;
      if (Array.isArray(obj)) return obj.map(stripSlipImagesForCloud);
      const out = {};
      for (const k of Object.keys(obj)) {
        if (k === '_cloud_backups' || k === '_deleted_orders') continue;
        const v = obj[k];
        if ((k === 'slipImage' || k === 'slipUrl' || k === 'refPhoto') && typeof v === 'string' && v.startsWith('data:image/')) {
          out[k] = '';
        } else if (typeof v === 'object' && v !== null) {
          out[k] = stripSlipImagesForCloud(v);
        } else {
          out[k] = v;
        }
      }
      return out;
    }

    // Auto-run lightweight daily + monthly (12 months) Cloud Snapshot once per day after admin signs in
    async function runAutoCloudBackupIfNeeded() {
      try {
        if (typeof window.firebase === 'undefined' || !firebase.database || !firebase.auth || !firebase.apps || !firebase.apps.length) return;
        const user = firebase.auth().currentUser;
        if (!user) return;
        const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
        const monthKey = 'month_' + today.slice(0, 7);       // month_YYYY-MM
        const dailyKey = 'day_' + today;                     // day_YYYY-MM-DD
        const cacheDoneKey = `sapsong_cloud_bk_done_${root}_${shopId}`;
        if (localStorage.getItem(cacheDoneKey) === today) {
          if (statusEl) statusEl.innerHTML = `✅ สำรองยอดขายบนระบบอัตโนมัติแล้ววันนี้ (<b>${today}</b>) • เก็บย้อนหลัง 7 วัน + 12 เดือน`;
          return;
        }

        const shopRef = firebase.database().ref(`${root}/${shopId}`);
        const snap = await shopRef.once('value');
        const fullData = snap.val();
        if (!fullData || typeof fullData !== 'object') return;

        const existingBackups = (fullData._cloud_backups && typeof fullData._cloud_backups === 'object') ? fullData._cloud_backups : {};
        const liteData = stripSlipImagesForCloud(fullData);
        const snapshotRecord = { savedAt: Date.now(), date: today, data: liteData };

        const updates = {};
        updates[dailyKey] = snapshotRecord;
        updates[monthKey] = snapshotRecord;

        // Retention policy: keep last 7 daily snapshots + last 12 monthly snapshots (1 full year!)
        const allKeys = Object.keys(existingBackups);
        const dayKeys = allKeys.filter(k => k.startsWith('day_') && k !== dailyKey).sort();
        while (dayKeys.length >= 7) {
          updates[dayKeys.shift()] = null;
        }
        const monKeys = allKeys.filter(k => k.startsWith('month_') && k !== monthKey).sort();
        while (monKeys.length >= 12) {
          updates[monKeys.shift()] = null;
        }

        await shopRef.child('_cloud_backups').update(updates);
        localStorage.setItem(cacheDoneKey, today);
        if (statusEl) statusEl.innerHTML = `✅ สำรองยอดขายบนระบบอัตโนมัติแล้ววันนี้ (<b>${today}</b>) • เก็บย้อนหลัง 7 วัน + 12 เดือน`;

        // Auto-prune deleted-order audit logs older than 30 days
        try {
          const delSnap = await shopRef.child('_deleted_orders').once('value');
          const delMap = delSnap.val() || {};
          const cutoff = Date.now() - (30 * 86400000);
          const pruneUpdates = {};
          let hasPrune = false;
          for (const dk of Object.keys(delMap)) {
            if (!delMap[dk] || Number(delMap[dk].deletedAt || 0) < cutoff) {
              pruneUpdates[dk] = null;
              hasPrune = true;
            }
          }
          if (hasPrune) await shopRef.child('_deleted_orders').update(pruneUpdates);
        } catch (e) {}
      } catch (e) {}
    }

    if (typeof window.firebase !== 'undefined' && firebase.auth && firebase.apps && firebase.apps.length) {
      firebase.auth().onAuthStateChanged((u) => {
        if (u) setTimeout(runAutoCloudBackupIfNeeded, 2500);
      });
    }

    btnCloudRestore.addEventListener('click', async () => {
      if (typeof window.firebase === 'undefined' || !firebase.database || !firebase.auth || !firebase.auth().currentUser) {
        return alert('กรุณาเข้าสู่ระบบแอดมินก่อนครับ');
      }
      const origTxt = btnCloudRestore.innerText;
      btnCloudRestore.disabled = true;
      btnCloudRestore.innerText = '⏳ กำลังโหลดรายการ...';
      try {
        const shopRef = firebase.database().ref(`${root}/${shopId}`);
        const bkSnap = await shopRef.child('_cloud_backups').once('value');
        const bks = bkSnap.val() || {};
        const keys = Object.keys(bks).filter(k => bks[k] && bks[k].data).sort().reverse();
        if (keys.length === 0) {
          await runAutoCloudBackupIfNeeded();
          return alert('ยังไม่มีจุดสำรองก่อนหน้าครับ (ระบบเพิ่งสร้างจุดสำรองของวันนี้ให้เรียบร้อยแล้ว)');
        }
        const listText = keys.map((k, idx) => {
          const label = k.startsWith('month_') ? `📅 รายเดือน ${k.replace('month_', '')}` : `🗓️ รายวัน ${k.replace('day_', '')}`;
          const t = bks[k].savedAt ? new Date(bks[k].savedAt).toLocaleString('th-TH') : '';
          return `${idx + 1}. ${label} (${t})`;
        }).join('\n');
        const pick = prompt(`☁️ เลือกหมายเลขจุดสำรองที่ต้องการกู้คืน (ยอดขาย/ออเดอร์/เมนู/ตั้งค่า):\n\n${listText}\n\nพิมพ์เลข 1 - ${keys.length} (หรือกดยกเลิก):`);
        if (!pick) return;
        const idx = Number(pick) - 1;
        if (isNaN(idx) || idx < 0 || idx >= keys.length) return alert('หมายเลขไม่ถูกต้องครับ');
        const chosenKey = keys[idx];
        const chosen = bks[chosenKey];
        const ok = confirm(`⚠️ ยืนยันกู้คืนข้อมูลร้าน "${shopId}" กลับไปที่จุดสำรอง ${chosenKey}?\n(ประวัติสำรองบนระบบจะยังคงอยู่ครบ)`);
        if (!ok) return;

        const delSnap = await shopRef.child('_deleted_orders').once('value');
        const prevDel = delSnap.val();
        const restoredPayload = Object.assign({}, chosen.data, { _cloud_backups: bks });
        if (prevDel) restoredPayload._deleted_orders = prevDel;
        await shopRef.set(restoredPayload);
        alert('✅ กู้คืนข้อมูลยอดขายจากระบบเรียบร้อยแล้ว! กำลังรีเฟรชหน้าเว็บ...');
        location.reload();
      } catch (err) {
        alert('❌ กู้คืนจากระบบไม่สำเร็จ: ' + (err && err.message ? err.message : err));
      } finally {
        btnCloudRestore.disabled = false;
        btnCloudRestore.innerText = origTxt;
      }
    });

    btnDelLog.addEventListener('click', async () => {
      if (typeof window.firebase === 'undefined' || !firebase.database || !firebase.auth || !firebase.auth().currentUser) {
        return alert('กรุณาเข้าสู่ระบบแอดมินก่อนครับ');
      }
      const origTxt = btnDelLog.innerText;
      btnDelLog.disabled = true;
      btnDelLog.innerText = '⏳ กำลังโหลด...';
      try {
        const shopRef = firebase.database().ref(`${root}/${shopId}`);
        const snap = await shopRef.child('_deleted_orders').once('value');
        const map = snap.val() || {};
        const cutoff = Date.now() - (30 * 86400000);
        const prune = {};
        let hasPrune = false;
        const rows = [];
        for (const [k, v] of Object.entries(map)) {
          if (!v || Number(v.deletedAt || 0) < cutoff) {
            prune[k] = null;
            hasPrune = true;
          } else {
            rows.push({ key: k, ...v });
          }
        }
        if (hasPrune) shopRef.child('_deleted_orders').update(prune).catch(() => {});
        rows.sort((a, b) => Number(b.deletedAt || 0) - Number(a.deletedAt || 0));
        if (rows.length === 0) {
          return alert('✅ ไม่มีประวัติการกดลบออเดอร์ในช่วง 30 วันที่ผ่านมาครับ');
        }
        const listText = rows.slice(0, 30).map((r, i) => {
          const o = r.order || {};
          const code = o.orderId || o.bookingCode || o.orderCode || o.billId || r.key.slice(-6);
          const amt = Number(o.total ?? o.amount ?? o.netTotal ?? 0).toLocaleString();
          const cust = o.customerName || o.studentName || o.tenantName || '-';
          const dt = r.deletedAt ? new Date(Number(r.deletedAt)).toLocaleString('th-TH') : '-';
          return `${i + 1}. [${dt}] #${code} | ${cust} | ${amt} บ. (ลบโดย: ${r.deletedBy || '-'})`;
        }).join('\n');
        const pick = prompt(`🗑️ ประวัติการกดลบออเดอร์ (30 วันล่าสุด • ทั้งหมด ${rows.length} รายการ):\n\n${listText}\n\nพิมพ์เลข 1 - ${Math.min(30, rows.length)} หากต้องการ "กู้คืนบิลนี้กลับเข้ายอดขาย" (หรือกดยกเลิกเพื่อปิด):`);
        if (!pick) return;
        const idx = Number(pick) - 1;
        if (isNaN(idx) || idx < 0 || idx >= Math.min(30, rows.length)) return alert('หมายเลขไม่ถูกต้องครับ');
        const target = rows[idx];
        const col = target.collection || 'orders';
        if (!target.order || typeof target.order !== 'object') return alert('ไม่พบข้อมูลบิลสำหรับกู้คืนครับ');
        const ok = confirm(`♻️ ยืนยันกู้คืนบิลนี้กลับเข้า ${col} และนับเข้ายอดขายอีกครั้ง?`);
        if (!ok) return;
        await shopRef.child(`${col}/${target.key}`).set(target.order);
        await shopRef.child(`_deleted_orders/${target.key}`).remove();
        alert('✅ กู้คืนบิลและยอดขายกลับเข้าระบบเรียบร้อยแล้ว!');
      } catch (err) {
        alert('❌ โหลดประวัติการลบไม่สำเร็จ: ' + (err && err.message ? err.message : err));
      } finally {
        btnDelLog.disabled = false;
        btnDelLog.innerText = origTxt;
      }
    });

    btnBackup.addEventListener('click', async () => {
      if (typeof window.firebase === 'undefined' || !firebase.database || !firebase.apps || !firebase.apps.length) {
        return alert('ระบบฐานข้อมูลยังไม่พร้อม กรุณาล็อกอินก่อนครับ');
      }
      if (!firebase.auth || !firebase.auth().currentUser) {
        return alert('กรุณาเข้าสู่ระบบแอดมินก่อนสำรองข้อมูลครับ');
      }
      const origText = btnBackup.innerText;
      btnBackup.disabled = true;
      btnBackup.innerText = '⏳ กำลังสำรอง...';
      try {
        const snap = await firebase.database().ref(`${root}/${shopId}`).once('value');
        const rawData = snap.val();
        if (!rawData) {
          alert('ยังไม่มีข้อมูลร้านนี้ในระบบให้สำรองครับ');
          return;
        }
        const data = Object.assign({}, rawData);
        delete data._cloud_backups;
        delete data._deleted_orders;
        const payload = {
          app: 'SAPSONG_HUB_SHOP_BACKUP',
          version: 1,
          root,
          shopId,
          exportedAt: new Date().toISOString(),
          data
        };
        const jsonStr = JSON.stringify(payload, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
        const dateTag = new Date().toISOString().slice(0, 10);
        const filename = `backup-${shopId}-${dateTag}.json`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        const kb = Math.max(1, Math.round(blob.size / 1024));
        alert(`✅ สำรองข้อมูลร้าน "${shopId}" เรียบร้อยแล้ว!\nไฟล์: ${filename} (${kb.toLocaleString()} KB)`);
      } catch (e) {
        alert('❌ สำรองข้อมูลไม่สำเร็จ: ' + (e && e.message ? e.message : e));
      } finally {
        btnBackup.disabled = false;
        btnBackup.innerText = origText;
      }
    });

    btnRestore.addEventListener('click', () => {
      if (typeof window.firebase === 'undefined' || !firebase.auth || !firebase.auth().currentUser) {
        return alert('กรุณาเข้าสู่ระบบแอดมินก่อนกู้คืนข้อมูลครับ');
      }
      inpRestore.value = '';
      inpRestore.click();
    });

    inpRestore.addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      try {
        const text = await f.text();
        const parsed = JSON.parse(text);
        if (!parsed || parsed.app !== 'SAPSONG_HUB_SHOP_BACKUP' || !parsed.data || typeof parsed.data !== 'object') {
          return alert('❌ ไฟล์นี้ไม่ใช่ไฟล์ Backup ของร้าน SAPSONG HUB ครับ');
        }
        if (parsed.root !== root || String(parsed.shopId || '').toLowerCase() !== shopId) {
          return alert(`❌ ไฟล์นี้เป็นของร้าน "${parsed.shopId || '-'}" (${parsed.root || '-'})\nไม่สามารถนำมากู้คืนทับร้าน "${shopId}" (${root}) ได้ครับ!`);
        }
        const when = parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString('th-TH') : '-';
        const ok = confirm(`⚠️ ยืนยันการกู้คืนข้อมูลร้าน "${shopId}"?\n\n• ไฟล์สำรองเมื่อ: ${when}\n• ข้อมูลปัจจุบันของร้านจะถูกแทนที่ด้วยข้อมูลจากไฟล์นี้\n\nกด "ตกลง" เพื่อเริ่มกู้คืน`);
        if (!ok) return;

        btnRestore.disabled = true;
        btnRestore.innerText = '⏳ กำลังกู้คืน...';
        const shopRef = firebase.database().ref(`${root}/${shopId}`);
        const [prevBkSnap, prevDelSnap] = await Promise.all([
          shopRef.child('_cloud_backups').once('value'),
          shopRef.child('_deleted_orders').once('value')
        ]);
        const prevBks = prevBkSnap.val();
        const prevDel = prevDelSnap.val();
        const restoreObj = Object.assign({}, parsed.data);
        if (prevBks) restoreObj._cloud_backups = prevBks;
        if (prevDel) restoreObj._deleted_orders = prevDel;
        await shopRef.set(restoreObj);
        alert('✅ กู้คืนข้อมูลร้านเรียบร้อยแล้ว! ระบบจะรีเฟรชหน้าเว็บอัตโนมัติ');
        location.reload();
      } catch (err) {
        alert('❌ กู้คืนข้อมูลไม่สำเร็จ: ' + (err && err.message ? err.message : err));
      } finally {
        btnRestore.disabled = false;
        btnRestore.innerText = '⬆️ กู้คืนข้อมูล';
      }
    });
  }

  window.addEventListener('load', () => {
    setTimeout(() => {
      mountAdminPushPill();
      mountShopBackupCard();
    }, 800);
    setTimeout(() => {
      mountAdminPushPill();
    }, 1900);
  });

  // =========================================================================
  // Persistent Stay-Signed-In for Admin / Rider / SuperAdmin (iOS & All OS)
  // - Forces Firebase Auth Persistence to LOCAL
  // - Remembers per-page/per-shop login locally so closing the PWA or
  //   switching between shops never forces re-entering email/password
  // - Clears immediately when the user explicitly clicks Logout
  // =========================================================================
  function initPersistentAdminAuth() {
    const file = (location.pathname.split('/').pop() || '').toLowerCase();
    const isAuthPage = file.includes('admin') || file === 'rider.html';
    if (!isAuthPage) return;
    if (typeof window.firebase === 'undefined' || !firebase.auth || !firebase.apps || !firebase.apps.length) return;
    if (window.__SAPSONG_PERSIST_AUTH_INIT__) return;
    window.__SAPSONG_PERSIST_AUTH_INIT__ = true;

    const shopKey = getCurrentShopIdForPush() || 'hub';
    const STORAGE_KEY = `sapsong_stay_signed_in::${file}::${shopKey}`;
    const auth = firebase.auth();

    try {
      auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(() => {});
    } catch (e) {}

    // Security: never store SuperAdmin password in localStorage (uses Firebase LOCAL persistence only)
    if (file === 'superadmin.html') return;

    function encodeCred(email, pass) {
      try {
        const bytes = new TextEncoder().encode(JSON.stringify({ e: email, p: pass }));
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin);
      } catch (e) { return ''; }
    }
    function decodeCred(raw) {
      try {
        const bin = atob(raw);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const obj = JSON.parse(new TextDecoder().decode(bytes));
        if (obj && obj.e && obj.p) return obj;
      } catch (e) {}
      return null;
    }
    function saveCred(email, pass) {
      if (!email || !pass) return;
      const enc = encodeCred(email, pass);
      if (enc) {
        try { localStorage.setItem(STORAGE_KEY, enc); } catch (e) {}
      }
    }
    function clearCred() {
      try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    }

    // Wrap signInWithEmailAndPassword to persist LOCAL + remember credentials on success
    const origSignIn = auth.signInWithEmailAndPassword.bind(auth);
    auth.signInWithEmailAndPassword = function (email, pass) {
      return auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
        .catch(() => {})
        .then(() => origSignIn(email, pass))
        .then((res) => {
          saveCred(email, pass);
          return res;
        });
    };

    // Wrap explicit logout buttons so signing out clears saved credentials
    ['logout', 'doAdminLogout', 'secureLogout'].forEach((fnName) => {
      if (typeof window[fnName] === 'function' && !window[fnName].__sapsongWrapped) {
        const origFn = window[fnName];
        const wrapped = function () {
          clearCred();
          return origFn.apply(this, arguments);
        };
        wrapped.__sapsongWrapped = true;
        window[fnName] = wrapped;
      }
    });

    // Auto re-authenticate silently if iOS/WebKit cleared IndexedDB or another shop signed in
    let autoTried = false;
    function tryAutoLogin() {
      if (autoTried) return;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const cred = decodeCred(raw);
      if (!cred) { clearCred(); return; }
      const cur = auth.currentUser;
      if (cur && cur.email && cur.email.toLowerCase() === cred.e.toLowerCase()) return;
      autoTried = true;
      auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL)
        .catch(() => {})
        .then(() => origSignIn(cred.e, cred.p))
        .catch(() => {
          // Password changed or invalid -> clear stored credentials
          clearCred();
        });
    }

    auth.onAuthStateChanged((user) => {
      if (!user) {
        setTimeout(tryAutoLogin, 150);
      } else {
        const raw = localStorage.getItem(STORAGE_KEY);
        const cred = raw ? decodeCred(raw) : null;
        if (cred && user.email && user.email.toLowerCase() !== cred.e.toLowerCase()) {
          setTimeout(tryAutoLogin, 250);
        }
      }
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(initPersistentAdminAuth, 100);
    setTimeout(initPersistentAdminAuth, 800);
  });
  window.addEventListener('load', () => setTimeout(initPersistentAdminAuth, 200));

  window.SapsongPWA = {
    isStandalone,
    subscribeBackgroundPush,
    triggerShopPush,
    async logDeletedOrder(root, shopId, collection, key, record) {
      try {
        if (!root || !shopId || !key || typeof window.firebase === 'undefined' || !firebase.database) return;
        const clean = {};
        if (record && typeof record === 'object') {
          for (const k of Object.keys(record)) {
            if (k === 'key') continue;
            const v = record[k];
            if ((k === 'slipImage' || k === 'slipUrl' || k === 'refPhoto') && typeof v === 'string' && v.startsWith('data:image/')) {
              clean[k] = '';
            } else {
              clean[k] = v;
            }
          }
        }
        const email = (firebase.auth && firebase.auth().currentUser && firebase.auth().currentUser.email) || 'unknown';
        await firebase.database().ref(`${root}/${shopId}/_deleted_orders/${key}`).set({
          deletedAt: Date.now(),
          deletedBy: email,
          collection: collection || 'orders',
          order: clean
        });
      } catch (e) {}
    },
    setAppInfo(info) {
      applyDynamicManifest(info || {});
    },
    showInstallBar,
    showInstallGuide: showInstallGuideModal,
    async install() {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          const bar = document.getElementById('sapsong-pwa-bar');
          if (bar) bar.remove();
          const sbBtn = document.getElementById('sapsong-btn-install-app');
          if (sbBtn) sbBtn.remove();
        }
        deferredPrompt = null;
        return choice && choice.outcome === 'accepted';
      }
      showInstallGuideModal();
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

  // ================= ระบบโค้ดส่วนลดต่ออายุแพ็กเกจ (ใช้ร่วมกันทุก Admin) =================
  window.SapsongPromo = (function () {
    const appliedByPrefix = {};
    const PRESET_FN = {
      rn: 'onRenewPresetChange',
      crn: 'onCourseRenewPresetChange',
      arn: 'onArenaRenewPresetChange',
      drn: 'onDormRenewPresetChange',
      srn: 'onStockRenewPresetChange',
      trn: 'onTailorRenewPresetChange',
      rrn: 'onRetailRenewPresetChange',
      prn: 'onPharmacyRenewPresetChange'
    };
    const QR_FN = {
      rn: 'renderRenewQR',
      crn: 'renderCourseRenewQR',
      drn: 'renderDormRenewQR',
      srn: 'renderStockRenewQR',
      rrn: 'renderRetailRenewQR',
      prn: 'renderPharmacyRenewQR'
    };

    function getBaseAmount(prefix) {
      const sel = document.getElementById(prefix + '-preset');
      if (!sel || !sel.value) return 0;
      const parts = String(sel.value).split('|');
      return Math.max(0, Number(parts[1]) || 0);
    }

    function todayYMD() {
      const d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function calcDiscount(promo, baseAmount) {
      if (!promo || baseAmount <= 0) return 0;
      const val = Math.max(0, Number(promo.value) || 0);
      let disc = promo.type === 'percent' ? Math.round((baseAmount * val) / 100) : Math.round(val);
      return Math.max(0, Math.min(baseAmount, disc));
    }

    function validatePromoObj(promo, baseAmount) {
      if (!promo || promo.active === false) return { ok: false, message: '❌ โค้ดส่วนลดนี้ไม่ถูกต้องหรือถูกปิดใช้งานแล้ว' };
      if (baseAmount <= 0) return { ok: false, message: '⚠️ โค้ดส่วนลดใช้ได้เฉพาะแพ็กเกจที่มียอดชำระครับ' };
      const exp = String(promo.expireDate || '').trim();
      if (exp && exp < todayYMD()) return { ok: false, message: '⏰ โค้ดส่วนลดนี้หมดอายุแล้ว (' + exp + ')' };
      const maxU = Number(promo.maxUses) || 0;
      const used = Number(promo.usedCount) || 0;
      if (maxU > 0 && used >= maxU) return { ok: false, message: '🚫 โค้ดส่วนลดนี้ถูกใช้ครบสิทธิ์แล้ว' };
      const minA = Number(promo.minAmount) || 0;
      if (minA > 0 && baseAmount < minA) return { ok: false, message: '⚠️ ยอดแพ็กเกจขั้นต่ำสำหรับโค้ดนี้คือ ' + minA.toLocaleString() + ' บาท' };
      const discount = calcDiscount(promo, baseAmount);
      if (discount <= 0) return { ok: false, message: '⚠️ โค้ดนี้ไม่มีมูลค่าส่วนลดสำหรับรายการนี้' };
      return {
        ok: true,
        promoCode: String(promo.code || '').toUpperCase(),
        discountAmount: discount,
        originalAmount: baseAmount,
        finalAmount: Math.max(0, baseAmount - discount)
      };
    }

    function refreshQRForPrefix(prefix, finalAmount) {
      const qrFnName = QR_FN[prefix];
      if (qrFnName && typeof window[qrFnName] === 'function') {
        window[qrFnName]();
        return;
      }
      const box = document.getElementById(prefix + '-qr-box');
      if (!box) return;
      box.innerHTML = '';
      const ppId = (window.hubPaymentConfig && window.hubPaymentConfig.promptpayId) || '';
      if (finalAmount > 0 && ppId && typeof window.buildPromptPayQR === 'function' && typeof window.QRCode === 'function') {
        new window.QRCode(box, { text: window.buildPromptPayQR(ppId, finalAmount), width: 150, height: 150 });
      } else if (finalAmount <= 0) {
        box.innerHTML = '<p class="text-xs font-bold text-emerald-700 py-4 px-2">🎁 ส่วนลดครบ 100% (ยอดชำระ 0 บาท)</p>';
      }
    }

    function syncAmountAndUI(prefix) {
      const baseAmount = getBaseAmount(prefix);
      const amtEl = document.getElementById(prefix + '-amount');
      const statusEl = document.getElementById(prefix + '-promo-status');
      const clearBtn = document.getElementById(prefix + '-promo-clear');
      if (!amtEl) return;

      const cur = appliedByPrefix[prefix];
      if (cur && cur._rawPromo) {
        const check = validatePromoObj(cur._rawPromo, baseAmount);
        if (check.ok) {
          appliedByPrefix[prefix] = Object.assign({ _rawPromo: cur._rawPromo }, check);
          amtEl.value = check.finalAmount;
          if (statusEl) {
            statusEl.className = 'text-[11px] font-bold text-emerald-700 mt-1';
            statusEl.innerText = '✅ ใช้โค้ด ' + check.promoCode + ' ลด ' + check.discountAmount.toLocaleString() + ' บ. (เหลือ ' + check.finalAmount.toLocaleString() + ' บ.)';
            statusEl.classList.remove('hidden');
          }
          if (clearBtn) clearBtn.classList.remove('hidden');
          refreshQRForPrefix(prefix, check.finalAmount);
          return;
        } else {
          delete appliedByPrefix[prefix];
          if (statusEl) {
            statusEl.className = 'text-[11px] font-bold text-rose-600 mt-1';
            statusEl.innerText = check.message;
            statusEl.classList.remove('hidden');
          }
        }
      }
      if (clearBtn) clearBtn.classList.add('hidden');
      amtEl.value = baseAmount;
      refreshQRForPrefix(prefix, baseAmount);
    }

    async function applyCode(prefix) {
      const inp = document.getElementById(prefix + '-promo-code');
      const statusEl = document.getElementById(prefix + '-promo-status');
      if (!inp) return;
      const code = inp.value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      inp.value = code;
      if (!code) {
        if (statusEl) {
          statusEl.className = 'text-[11px] font-semibold text-amber-700 mt-1';
          statusEl.innerText = '⚠️ กรุณากรอกโค้ดส่วนลดก่อนครับ';
          statusEl.classList.remove('hidden');
        }
        return;
      }
      if (typeof window.firebase === 'undefined' || !firebase.database) return;
      if (statusEl) {
        statusEl.className = 'text-[11px] font-semibold text-slate-500 mt-1';
        statusEl.innerText = '🔍 กำลังตรวจสอบโค้ดส่วนลด...';
        statusEl.classList.remove('hidden');
      }
      try {
        const snap = await firebase.database().ref('sapsong_hub_config/promoCodes/' + code).once('value');
        const promo = snap.val();
        const baseAmount = getBaseAmount(prefix);
        const check = validatePromoObj(promo, baseAmount);
        if (!check.ok) {
          delete appliedByPrefix[prefix];
          if (statusEl) {
            statusEl.className = 'text-[11px] font-bold text-rose-600 mt-1';
            statusEl.innerText = check.message;
          }
          syncAmountAndUI(prefix);
          return;
        }
        appliedByPrefix[prefix] = Object.assign({ _rawPromo: promo }, check);
        syncAmountAndUI(prefix);
      } catch (e) {
        if (statusEl) {
          statusEl.className = 'text-[11px] font-bold text-rose-600 mt-1';
          statusEl.innerText = '❌ ตรวจสอบโค้ดไม่สำเร็จ: ' + (e && e.message ? e.message : e);
        }
      }
    }

    function clearCode(prefix) {
      delete appliedByPrefix[prefix];
      const inp = document.getElementById(prefix + '-promo-code');
      const statusEl = document.getElementById(prefix + '-promo-status');
      if (inp) inp.value = '';
      if (statusEl) { statusEl.innerText = ''; statusEl.classList.add('hidden'); }
      syncAmountAndUI(prefix);
    }

    function mountPrefix(prefix) {
      const presetEl = document.getElementById(prefix + '-preset');
      const amtEl = document.getElementById(prefix + '-amount');
      if (!presetEl || !amtEl) return;
      if (document.getElementById(prefix + '-promo-wrap')) return;
      const grid = amtEl.closest('.grid');
      if (!grid || !grid.parentNode) return;

      const wrap = document.createElement('div');
      wrap.id = prefix + '-promo-wrap';
      wrap.className = 'bg-slate-50 border border-slate-200 rounded-2xl p-2.5 text-xs';
      wrap.innerHTML =
        '<label class="block font-bold text-slate-700 mb-1">🎟️ โค้ดส่วนลดจาก Sapsong HUB (ถ้ามี)</label>' +
        '<div class="flex gap-1.5">' +
          '<input type="text" id="' + prefix + '-promo-code" placeholder="กรอกโค้ด เช่น SAVE50" class="flex-1 px-3 py-1.5 border rounded-xl font-bold uppercase bg-white outline-none text-slate-800">' +
          '<button type="button" id="' + prefix + '-promo-btn" class="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold shrink-0">ใช้โค้ด</button>' +
          '<button type="button" id="' + prefix + '-promo-clear" class="hidden px-2.5 py-1.5 bg-rose-100 text-rose-700 rounded-xl font-bold shrink-0">ล้าง</button>' +
        '</div>' +
        '<p id="' + prefix + '-promo-status" class="hidden text-[11px] mt-1"></p>';
      grid.parentNode.insertBefore(wrap, grid.nextSibling);

      document.getElementById(prefix + '-promo-btn').addEventListener('click', () => applyCode(prefix));
      document.getElementById(prefix + '-promo-clear').addEventListener('click', () => clearCode(prefix));

      const fnName = PRESET_FN[prefix];
      if (fnName && typeof window[fnName] === 'function' && !window[fnName].__promoWrapped) {
        const orig = window[fnName];
        const wrapped = function () {
          const res = orig.apply(this, arguments);
          syncAmountAndUI(prefix);
          return res;
        };
        wrapped.__promoWrapped = true;
        window[fnName] = wrapped;
      }
    }

    function initAll() {
      if (location.pathname.toLowerCase().includes('superadmin')) return;
      Object.keys(PRESET_FN).forEach(mountPrefix);
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initAll);
    } else {
      initAll();
    }

    return {
      getApplied(prefix) {
        const c = appliedByPrefix[prefix];
        if (!c) return null;
        return {
          promoCode: c.promoCode,
          discountAmount: c.discountAmount,
          originalAmount: c.originalAmount,
          finalAmount: c.finalAmount
        };
      },
      clear: clearCode
    };
  })();

  // Load Style #4 Floating Rounded Sidebar on all admin pages
  if (!window.__sapsongSidebarLoaded && !document.querySelector('script[src*="sidebar-layout.js"]')) {
    const sbScript = document.createElement('script');
    sbScript.src = './sidebar-layout.js?v=105';
    document.head.appendChild(sbScript);
  }

  // Load Universal Accounting & Thai Tax Pack on all business admin pages
  if (!window.__sapsongAccountingLoaded && !document.querySelector('script[src*="accounting-tax.js"]')) {
    const accScript = document.createElement('script');
    accScript.src = './accounting-tax.js?v=90';
    document.head.appendChild(accScript);
  }

  // Load Universal Cost & Recipe Calculator on all business admin pages
  if (!window.__sapsongCostCalcLoaded && !document.querySelector('script[src*="cost-calculator.js"]')) {
    const costScript = document.createElement('script');
    costScript.src = './cost-calculator.js?v=90';
    document.head.appendChild(costScript);
  }

  // Load SAPSONG Pro Suite (BOM Stock, Loyalty, Anti-Fraud/Shift, Smart Promo/Expiry, Dual Display)
  if (!window.__sapsongProSuiteLoaded && !document.querySelector('script[src*="pro-suite.js"]')) {
    const proScript = document.createElement('script');
    proScript.src = './pro-suite.js?v=90';
    document.head.appendChild(proScript);
  }

  // Load Universal Starter vs Pro Renewal Modal on all 11 business admin pages
  if (!window.__sapsongRenewalTiersLoaded && !document.querySelector('script[src*="renewal-tiers.js"]')) {
    const rnScript = document.createElement('script');
    rnScript.src = './renewal-tiers.js?v=105';
    document.head.appendChild(rnScript);
  }

  // Load Universal Bluetooth Thermal Printer & Auto-Reconnect on dimsum/retail/pharmacy/egg admin pages
  if (!window.__sapsongBtPrinterLoaded && !document.querySelector('script[src*="bt-printer.js"]')) {
    const btScript = document.createElement('script');
    btScript.src = './bt-printer.js?v=90';
    document.head.appendChild(btScript);
  }

  // Load Universal 1-Click Storefront QR Poster Generator on all business admin pages
  if (!window.SapsongQRPoster && !document.querySelector('script[src*="qr-poster.js"]')) {
    const qrScript = document.createElement('script');
    qrScript.src = './qr-poster.js?v=115';
    document.head.appendChild(qrScript);
  }

  // Load Universal IP Ban & Security Guard on all 15 systems + SuperAdmin manager
  if (!window.SapsongIPBan && !document.querySelector('script[src*="ip-ban.js"]')) {
    const ipScript = document.createElement('script');
    ipScript.src = './ip-ban.js?v=125';
    document.head.appendChild(ipScript);
  }

  // Load Universal Aura Bistro Storefront Theme on all customer storefronts
  if (!window.__sapsongAuraStorefrontLoaded && !document.querySelector('script[src*="aura-storefront.js"]')) {
    const auraScript = document.createElement('script');
    auraScript.src = './aura-storefront.js?v=79';
    document.head.appendChild(auraScript);
  }

  // ================= ระบบตรวจสอบสลิปเบื้องต้น (เช็ก QR ธนาคารไทย + เช็กสลิปซ้ำ → ส่งร้านตรวจยอด) =================
  window.SapsongSlipCheck = (function () {
    const BANK_CODES = {
      '002': 'ธ.กรุงเทพ (BBL)',
      '004': 'ธ.กสิกรไทย (KBank)',
      '006': 'ธ.กรุงไทย (KTB)',
      '011': 'ธ.ทหารไทยธนชาต (TTB)',
      '014': 'ธ.ไทยพาณิชย์ (SCB)',
      '022': 'CIMB Thai',
      '024': 'UOB',
      '025': 'ธ.กรุงศรี (BAY)',
      '030': 'ธ.ออมสิน (GSB)',
      '033': 'ธอส. (GHB)',
      '034': 'ธ.ก.ส. (BAAC)',
      '066': 'ธ.อิสลาม',
      '067': 'TISCO',
      '069': 'เกียรตินาคินภัทร (KKP)',
      '073': 'LH Bank'
    };

    function parseThaiSlipQR(qrText) {
      const s = String(qrText || '').trim();
      if (!s || s.length < 25) return { isThaiBankSlip: false, bankCode: '', bankName: '', transRef: '' };
      // BOT Mini-QR contains 000001 (Verify Slip AID) + 0103<BankCode> + 02<len><TransRef>
      const hasAid = s.includes('000001') || /^00\d{2}0006000001/.test(s);
      const bankM = s.match(/0103(\d{3})/);
      const refM = s.match(/02(\d{2})([A-Za-z0-9]{10,64})/);
      const bankCode = bankM ? bankM[1] : '';
      const bankName = BANK_CODES[bankCode] || (bankCode ? ('ธนาคารรหัส ' + bankCode) : '');
      let transRef = '';
      if (refM) {
        const refLen = parseInt(refM[1], 10);
        transRef = refLen > 0 ? refM[2].slice(0, refLen) : refM[2];
      } else {
        transRef = s.slice(-20);
      }
      const isThaiBankSlip = Boolean(hasAid && bankCode && transRef.length >= 10);
      return { isThaiBankSlip, bankCode, bankName, transRef };
    }

    function inspectImage(img, existingOrders) {
      const res = {
        hasQr: false,
        isThaiBankSlip: false,
        isDuplicate: false,
        bankName: '',
        transRef: '',
        status: 'unverified', // 'verified_qr' | 'duplicate' | 'unverified'
        customerMessage: '⚠️ ไม่พบ QR สลิปธนาคาร • ส่งรูปให้ร้านตรวจยอดโอนเอง',
        customerClass: 'bg-amber-100 text-amber-800',
        adminBadgeText: '⚠️ ไม่พบ QR สลิปธนาคาร — ร้านโปรดตรวจยอดเงินเข้าบัญชีก่อนรับออเดอร์'
      };
      try {
        if (typeof window.jsQR !== 'function' || !img || !img.width) return res;
        const sc = document.createElement('canvas');
        const max = 900;
        let sw = img.width, sh = img.height;
        if (sw > max || sh > max) {
          if (sw > sh) { sh = Math.round((sh * max) / sw); sw = max; }
          else { sw = Math.round((sw * max) / sh); sh = max; }
        }
        sc.width = sw; sc.height = sh;
        const ctx = sc.getContext('2d');
        ctx.drawImage(img, 0, 0, sw, sh);
        const qr = window.jsQR(ctx.getImageData(0, 0, sw, sh).data, sw, sh);
        if (!qr || !qr.data) return res;

        res.hasQr = true;
        const parsed = parseThaiSlipQR(qr.data);
        res.isThaiBankSlip = parsed.isThaiBankSlip;
        res.bankName = parsed.bankName;
        res.transRef = parsed.transRef;

        const usedRefs = new Set(
          (Array.isArray(existingOrders) ? existingOrders : [])
            .filter(o => o && o.slipTransRef && o.status !== 'cancelled' && o.status !== 'rejected')
            .map(o => String(o.slipTransRef))
        );
        if (res.transRef && usedRefs.has(res.transRef)) {
          res.isDuplicate = true;
          res.status = 'duplicate';
          res.customerMessage = '🚨 ตรวจพบว่าสลิปนี้เคยถูกใช้ไปแล้ว! (ส่งให้ร้านตรวจสอบอีกครั้ง)';
          res.customerClass = 'bg-rose-100 text-rose-700';
          res.adminBadgeText = `🚨 สลิปซ้ำ! เคยใช้แล้ว (Ref: ${res.transRef.slice(-8)}) — ห้ามรับก่อนตรวจยอด`;
          return res;
        }
        if (res.isThaiBankSlip) {
          res.status = 'verified_qr';
          res.customerMessage = `✅ สลิปจริง (${res.bankName}) • ไม่ซ้ำ • ส่งให้ร้านตรวจยอดโอนก่อนรับออเดอร์`;
          res.customerClass = 'bg-emerald-100 text-emerald-800';
          res.adminBadgeText = `✅ สลิปธนาคารจริง (${res.bankName}) • ไม่ซ้ำ (Ref: ${res.transRef.slice(-8)}) • โปรดตรวจยอดโอน`;
          return res;
        }
        res.status = 'unverified';
        res.customerMessage = '⚠️ พบ QR แต่ไม่ใช่รูปแบบสลิปธนาคารไทย • ส่งให้ร้านตรวจยอดโอนเอง';
        res.customerClass = 'bg-amber-100 text-amber-800';
        res.adminBadgeText = '⚠️ QR ไม่ใช่สลิปธนาคารมาตรฐาน — ร้านโปรดตรวจยอดเงินเข้าบัญชีก่อนรับออเดอร์';
        return res;
      } catch (e) {
        return res;
      }
    }

    return { inspectImage, parseThaiSlipQR };
  })();
})();
