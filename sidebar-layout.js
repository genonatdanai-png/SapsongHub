/* SAPSONG HUB — Aura Bistro Back-Office UI Shell (v77)
 * Sidebar-less App-like Web UI across ALL 13 back-office & rider pages:
 *  - Top Glass Navigation Bar + Segmented Pill Tabs (Desktop / iPad)
 *  - Command Palette (Ctrl+K / Cmd+K) for instant tab & tool switching
 *  - Floating Capsule Bottom Dock (Smartphone / Tablet < 1024px)
 *  - Aura Bistro Light Stone (#F7F7F5) & Obsidian Dark (#09090B) Hairline Design System
 *  - Preserves 100% of original DOM nodes, IDs, onclick handlers, Accounting/Tax, Bluetooth & @media print
 */
(function () {
  'use strict';

  const pageName = (location.pathname.split('/').pop() || '').toLowerCase();
  const ADMIN_PAGES = new Set([
    'superadmin.html',
    'admin.html',
    'dimsum-admin.html',
    'course-admin.html',
    'court-admin.html',
    'dorm-admin.html',
    'lotto-admin.html',
    'stock-admin.html',
    'tailor-admin.html',
    'retail-admin.html',
    'pharmacy-admin.html',
    'egg-admin.html',
    'egg-rider.html'
  ]);
  if (!ADMIN_PAGES.has(pageName)) return;

  // Load Plus Jakarta Sans for crisp tabular numbers
  if (!document.querySelector('link[href*="Plus+Jakarta+Sans"]')) {
    const fl = document.createElement('link');
    fl.rel = 'stylesheet';
    fl.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';
    document.head.appendChild(fl);
  }

  function injectAuraAdminStyles() {
    if (document.getElementById('sapsong-sidebar-css')) return;
    const style = document.createElement('style');
    style.id = 'sapsong-sidebar-css';
    style.textContent = `
      :root {
        --aura-bg: #F7F7F5;
        --aura-card: #FFFFFF;
        --aura-ink: #111111;
        --aura-muted: #6B7280;
        --aura-accent: #B45309;
        --aura-border: rgba(0, 0, 0, 0.08);
      }

      body.ss-sidebar-on {
        background: #F7F7F5 !important;
        color: #111111;
        font-family: 'Prompt', 'Plus Jakarta Sans', sans-serif;
        -webkit-font-smoothing: antialiased;
      }
      body.ss-sidebar-on.dark-mode,
      body.ss-sidebar-on.admin-dark,
      html.dark body.ss-sidebar-on {
        background: #09090B !important;
        color: #F8FAFC;
      }

      /* Tabular numerals across all KPIs, prices, totals, badges */
      body.ss-sidebar-on .tabular-nums,
      body.ss-sidebar-on .font-mono,
      body.ss-sidebar-on [id*="total"],
      body.ss-sidebar-on [id*="kpi"],
      body.ss-sidebar-on [id*="count"],
      body.ss-sidebar-on [id*="badge"] {
        font-family: 'Plus Jakarta Sans', 'Prompt', sans-serif;
        font-variant-numeric: tabular-nums;
        font-feature-settings: "tnum";
      }

      /* Aura Bistro Hairline Cards (removes heavy drop shadows) */
      body.ss-sidebar-on #ss-main-col .adm-card,
      body.ss-sidebar-on #ss-main-col .rtl-card,
      body.ss-sidebar-on #ss-main-col .phr-card,
      body.ss-sidebar-on #ss-main-col .card,
      body.ss-sidebar-on #ss-main-col .bg-white.rounded-2xl,
      body.ss-sidebar-on #ss-main-col .bg-white.rounded-3xl {
        border: 1px solid rgba(0, 0, 0, 0.08) !important;
        box-shadow: none !important;
      }
      body.ss-sidebar-on.dark-mode #ss-main-col .adm-card,
      body.ss-sidebar-on.admin-dark #ss-main-col .adm-card,
      html.dark body.ss-sidebar-on #ss-main-col .bg-white.rounded-2xl,
      html.dark body.ss-sidebar-on #ss-main-col .bg-white.rounded-3xl {
        border-color: rgba(255, 255, 255, 0.10) !important;
      }

      #mainDashboard.container {
        max-width: 100% !important;
        padding: 0 !important;
      }

      #ss-shell {
        width: 100%;
        min-height: 100vh;
        display: flex;
        flex-direction: column;
      }

      /* Top Glass Navigation Bar */
      #aura-topbar {
        position: sticky;
        top: 0;
        z-index: 45;
        background: rgba(247, 247, 245, 0.88);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border-bottom: 1px solid rgba(0, 0, 0, 0.08);
        padding-top: env(safe-area-inset-top, 0px);
      }
      html.ss-ios-pwa #aura-topbar {
        padding-top: max(10px, env(safe-area-inset-top, 0px));
      }
      body.dark-mode #aura-topbar,
      body.admin-dark #aura-topbar,
      html.dark #aura-topbar {
        background: rgba(9, 9, 11, 0.88);
        border-bottom-color: rgba(255, 255, 255, 0.10);
        color: #F8FAFC;
      }

      #aura-topbar-inner {
        max-width: 1520px;
        margin: 0 auto;
        padding: 8px 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }

      #ss-brand-pill {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1 1 140px;
        max-width: 240px;
      }
      #ss-brand-pill img {
        width: 34px !important;
        height: 34px !important;
        border-radius: 10px !important;
        object-fit: cover;
        flex-shrink: 0;
        border: 1px solid rgba(0, 0, 0, 0.08);
        background: #fff;
      }
      #ss-brand-pill h1,
      #ss-brand-pill #nav-title,
      #ss-brand-pill #hdr-driver-name {
        font-size: 14px !important;
        font-weight: 700 !important;
        color: #111111 !important;
        margin: 0 !important;
        line-height: 1.2 !important;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      body.dark-mode #ss-brand-pill h1,
      body.admin-dark #ss-brand-pill h1,
      html.dark #ss-brand-pill h1,
      body.dark-mode #ss-brand-pill #nav-title,
      body.admin-dark #ss-brand-pill #nav-title,
      html.dark #ss-brand-pill #nav-title {
        color: #F8FAFC !important;
      }
      #ss-brand-pill p,
      #ss-brand-pill #nav-expire,
      #ss-brand-pill #hdr-farm-sub,
      #ss-brand-pill #loggedAdminEmail {
        font-size: 11px !important;
        color: #6B7280 !important;
        margin: 0 !important;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      /* Center Segmented Navigation Tabs (Desktop) */
      #ss-nav-main {
        display: flex;
        align-items: center;
        gap: 4px;
        background: #FFFFFF;
        border: 1px solid rgba(0, 0, 0, 0.08);
        border-radius: 9999px;
        padding: 4px;
        overflow-x: auto;
        scrollbar-width: none;
        max-width: 100%;
      }
      #ss-nav-main::-webkit-scrollbar { display: none; }
      body.dark-mode #ss-nav-main,
      body.admin-dark #ss-nav-main,
      html.dark #ss-nav-main {
        background: #18181B;
        border-color: rgba(255, 255, 255, 0.10);
      }

      #ss-nav-main .ss-nav-btn {
        display: inline-flex !important;
        align-items: center;
        gap: 6px;
        padding: 7px 14px !important;
        border-radius: 9999px !important;
        font-size: 12px !important;
        font-weight: 600 !important;
        white-space: nowrap !important;
        border: none !important;
        background: transparent !important;
        background-image: none !important;
        color: #6B7280 !important;
        box-shadow: none !important;
        cursor: pointer;
        transition: all 0.15s ease;
        flex-shrink: 0;
      }
      #ss-nav-main .ss-nav-btn.hidden { display: none !important; }
      #ss-nav-main .ss-nav-btn:hover {
        color: #111111 !important;
        background: rgba(0, 0, 0, 0.04) !important;
      }
      body.dark-mode #ss-nav-main .ss-nav-btn:hover,
      body.admin-dark #ss-nav-main .ss-nav-btn:hover,
      html.dark #ss-nav-main .ss-nav-btn:hover {
        color: #FFFFFF !important;
        background: rgba(255, 255, 255, 0.08) !important;
      }
      #ss-nav-main .ss-nav-btn.adm-tab-active,
      #ss-nav-main .ss-nav-btn.crs-tab-active,
      #ss-nav-main .ss-nav-btn.crt-tab-active,
      #ss-nav-main .ss-nav-btn.drm-tab-active,
      #ss-nav-main .ss-nav-btn.stk-tab-active,
      #ss-nav-main .ss-nav-btn.tlr-tab-active,
      #ss-nav-main .ss-nav-btn.rtl-tab-active,
      #ss-nav-main .ss-nav-btn.phr-tab-active,
      #ss-nav-main .ss-nav-btn.active,
      #ss-nav-main .ss-nav-btn.bg-amber-400 {
        background: #111111 !important;
        color: #FFFFFF !important;
      }
      body.dark-mode #ss-nav-main .ss-nav-btn.adm-tab-active,
      body.admin-dark #ss-nav-main .ss-nav-btn.adm-tab-active,
      html.dark #ss-nav-main .ss-nav-btn.bg-amber-400 {
        background: #FFFFFF !important;
        color: #111111 !important;
      }

      /* Right Topbar Actions */
      #ss-topbar-actions {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 6px;
        flex-wrap: wrap;
        flex-shrink: 0;
      }
      #ss-topbar-actions > button,
      #ss-topbar-actions > a {
        height: 34px;
        white-space: nowrap;
        font-size: 11.5px !important;
      }
      .aura-pill-btn {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        height: 36px;
        padding: 0 12px;
        border-radius: 9999px;
        background: #FFFFFF;
        border: 1px solid rgba(0, 0, 0, 0.09);
        color: #111111;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
        white-space: nowrap;
      }
      .aura-pill-btn:hover {
        border-color: rgba(0, 0, 0, 0.25);
        background: rgba(0, 0, 0, 0.03);
      }
      body.dark-mode .aura-pill-btn,
      body.admin-dark .aura-pill-btn,
      html.dark .aura-pill-btn {
        background: #18181B;
        border-color: rgba(255, 255, 255, 0.14);
        color: #F8FAFC;
      }

      /* Tools & Accounting Slide-down Panel / Mobile Drawer */
      #aura-tools-sheet {
        display: none;
        border-top: 1px solid rgba(0, 0, 0, 0.08);
        background: rgba(255, 255, 255, 0.98);
        backdrop-filter: blur(18px);
        max-height: 62vh;
        overflow-y: auto;
      }
      #aura-tools-sheet.open { display: block; }
      body.dark-mode #aura-tools-sheet,
      body.admin-dark #aura-tools-sheet,
      html.dark #aura-tools-sheet {
        background: rgba(24, 24, 27, 0.96);
        border-top-color: rgba(255, 255, 255, 0.10);
      }
      #aura-tools-inner {
        max-width: 1520px;
        margin: 0 auto;
        padding: 12px 16px;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      #ss-nav-tools {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px;
        flex: 1;
      }
      #ss-nav-tools .ss-nav-btn,
      #ss-sidebar-footer .ss-nav-btn {
        display: inline-flex !important;
        align-items: center;
        gap: 6px;
        padding: 7px 14px !important;
        border-radius: 9999px !important;
        font-size: 12px !important;
        font-weight: 600 !important;
        border: 1px solid rgba(0, 0, 0, 0.10) !important;
        background: #F7F7F5 !important;
        background-image: none !important;
        color: #111111 !important;
        box-shadow: none !important;
        cursor: pointer;
        text-decoration: none !important;
        transition: all 0.15s ease;
      }
      #ss-nav-tools .ss-nav-btn:hover {
        border-color: #111111 !important;
        background: #FFFFFF !important;
      }
      #ss-nav-tools #btn-sapsong-accounting {
        background: #111111 !important;
        color: #FFFFFF !important;
        border-color: #111111 !important;
      }
      #ss-sidebar-footer .ss-nav-btn {
        background: #FFF1F2 !important;
        color: #BE123C !important;
        border-color: #FECDD3 !important;
      }

      /* Main Content Area (Full Width Aura Canvas) */
      #ss-main-col {
        flex: 1;
        width: 100%;
        max-width: 1520px;
        margin: 0 auto;
        padding: 16px 16px 90px 16px;
        min-width: 0;
      }
      #ss-main-col > main,
      #ss-main-col > div.max-w-6xl,
      #ss-main-col > div.max-w-7xl {
        max-width: 100% !important;
        width: 100% !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
      }

      /* Mobile Floating Capsule Dock (< 1024px) */
      #aura-mobile-dock {
        display: none;
        position: fixed;
        bottom: max(14px, env(safe-area-inset-bottom, 0px));
        left: 50%;
        transform: translateX(-50%);
        z-index: 46;
        background: rgba(17, 17, 17, 0.94);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border: 1px solid rgba(255, 255, 255, 0.14);
        border-radius: 9999px;
        padding: 5px;
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.28);
        gap: 4px;
        max-width: calc(100vw - 20px);
        overflow-x: auto;
        scrollbar-width: none;
      }
      #aura-mobile-dock::-webkit-scrollbar { display: none; }
      .aura-dock-item {
        padding: 8px 13px;
        border-radius: 9999px;
        font-size: 11px;
        font-weight: 600;
        color: rgba(255, 255, 255, 0.78);
        background: transparent;
        border: none;
        white-space: nowrap;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      .aura-dock-item.active {
        background: #FFFFFF;
        color: #111111;
      }

      /* Command Palette Modal (Ctrl+K / Cmd+K) */
      #aura-cmd-overlay {
        position: fixed;
        inset: 0;
        z-index: 180000;
        background: rgba(17, 17, 17, 0.45);
        backdrop-filter: blur(6px);
        display: none;
        align-items: flex-start;
        justify-content: center;
        padding: 80px 16px 16px 16px;
      }
      #aura-cmd-overlay.open { display: flex; }
      #aura-cmd-box {
        width: 100%;
        max-width: 480px;
        background: #FFFFFF;
        border: 1px solid rgba(0, 0, 0, 0.10);
        border-radius: 24px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.22);
        overflow: hidden;
        color: #111111;
      }
      #aura-cmd-input {
        width: 100%;
        padding: 15px 18px;
        border: none;
        border-bottom: 1px solid rgba(0, 0, 0, 0.08);
        font-size: 14px;
        font-family: 'Prompt', sans-serif;
        outline: none;
        background: #FFFFFF;
        color: #111111;
      }
      #aura-cmd-list {
        max-height: 320px;
        overflow-y: auto;
        padding: 8px;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .aura-cmd-row {
        width: 100%;
        text-align: left;
        padding: 10px 14px;
        border-radius: 14px;
        border: none;
        background: transparent;
        font-size: 13px;
        font-weight: 600;
        color: #111111;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
      }
      .aura-cmd-row:hover { background: #F7F7F5; }

      @media (max-width: 1023px) {
        #aura-nav-center-wrap { display: none !important; }
        #aura-mobile-dock { display: flex; }
        #aura-cmd-trigger-label { display: none; }
        #ss-brand-pill { max-width: calc(100% - 125px); }
        #ss-topbar-actions > *:not(#aura-cmd-trigger):not(#aura-tools-toggle) {
          display: none !important;
        }
        #ss-main-col { padding: 12px 12px 116px 12px; }
        /* Lift BT reconnect bars & toasts above mobile dock so they NEVER overlap */
        #bt-reconnect-bar,
        #bt-connected-toast,
        #sapsong-bt-reconnect-bar,
        #sapsong-bt-toast {
          bottom: max(76px, calc(66px + env(safe-area-inset-bottom, 0px))) !important;
        }
      }

      @media print {
        #aura-topbar,
        #aura-tools-sheet,
        #aura-mobile-dock,
        #aura-cmd-overlay {
          display: none !important;
        }
        #ss-shell,
        #ss-main-col {
          display: block !important;
          padding: 0 !important;
          margin: 0 !important;
          width: 100% !important;
          max-width: 100% !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function isLogoutEl(el) {
    const oc = (el.getAttribute('onclick') || '').toLowerCase();
    const txt = (el.textContent || '').trim();
    return oc.includes('logout') || txt.includes('ออกจากระบบ') || txt === 'ออก';
  }

  function isTabSwitchEl(el) {
    const oc = (el.getAttribute('onclick') || '').toLowerCase();
    return oc.includes('switchtab(') || oc.includes('switchhubsection(') || oc.includes('switchridertab(');
  }

  function isTopQuickEl(el) {
    const id = el.id || '';
    return (
      id === 'btn-store-status' ||
      id === 'btn-store-open' ||
      id === 'btn-role-badge' ||
      id === 'btn-sound-toggle' ||
      id === 'btn-dark-toggle' ||
      id === 'btn-offline-sync' ||
      id === 'btn-sync-q' ||
      id === 'btn-open-toggle' ||
      id === 'btn-panel-toggle' ||
      id === 'btn-adm-dark' ||
      id === 'btn-pos-dark' ||
      (el.getAttribute('onclick') || '').includes('openAddModal')
    );
  }

  function initAuraAdminShell() {
    const appRoot = document.getElementById('main-app') || document.getElementById('mainDashboard');
    if (!appRoot || appRoot.dataset.ssSidebarReady === '1') return;
    appRoot.dataset.ssSidebarReady = '1';

    injectAuraAdminStyles();
    document.body.classList.add('ss-sidebar-on');

    const isSuperAdmin = pageName === 'superadmin.html';
    const oldHeader = isSuperAdmin
      ? appRoot.querySelector('.header')
      : appRoot.querySelector('nav, header');
    const oldMorePanel = document.getElementById('more-tools-panel') || document.getElementById('hubMorePanel');
    const oldHubTabs = isSuperAdmin ? appRoot.querySelector('.hub-tabs') : null;

    const rawControls = [];
    [oldHeader, oldHubTabs, oldMorePanel].forEach(box => {
      if (!box) return;
      box.querySelectorAll('button, a').forEach(el => {
        const eid = el.id || '';
        const oc = el.getAttribute('onclick') || '';
        if (eid === 'btn-hub-more' || /^btn-.*-tools$/.test(eid) || /toggle[A-Za-z]*Tools\(/.test(oc)) return;
        if (!eid && el.classList.contains('sm:hidden') && isTabSwitchEl(el)) return;
        rawControls.push(el);
      });
    });

    const shell = document.createElement('div');
    shell.id = 'ss-shell';

    // 1. Top Glass Navigation Bar
    const topbar = document.createElement('header');
    topbar.id = 'aura-topbar';
    topbar.innerHTML = `
      <div id="aura-topbar-inner">
        <div id="ss-brand-pill"></div>
        <div id="aura-nav-center-wrap" style="flex:1;display:flex;justify-content:center;min-width:0;">
          <div id="ss-nav-main"></div>
        </div>
        <div id="ss-topbar-actions">
          <button type="button" id="aura-cmd-trigger" class="aura-pill-btn" title="สั่งงานด่วน (Ctrl+K / ⌘K)">
            <span>⌘</span><span id="aura-cmd-trigger-label">ค้นหาด่วน</span>
          </button>
          <button type="button" id="aura-tools-toggle" class="aura-pill-btn" title="เครื่องมือ & บัญชีภาษี">
            <span>⚙️</span><span>เครื่องมือ</span>
          </button>
        </div>
      </div>
      <div id="aura-tools-sheet">
        <div id="aura-tools-inner">
          <div id="ss-nav-tools"></div>
          <div id="ss-sidebar-footer"></div>
        </div>
      </div>
    `;

    // 2. Main Content Container
    const mainCol = document.createElement('div');
    mainCol.id = 'ss-main-col';

    const hiddenLegacy = document.createElement('div');
    hiddenLegacy.id = 'ss-legacy-shell-hidden';
    hiddenLegacy.style.display = 'none';
    hiddenLegacy.setAttribute('aria-hidden', 'true');

    // Capture brand nodes before moving oldHeader
    const navLogo = document.getElementById('nav-logo') || (oldHeader ? oldHeader.querySelector('img') : null);
    const navTitle = document.getElementById('nav-title') || document.getElementById('hdr-driver-name') || (oldHeader ? oldHeader.querySelector('h1') : null);
    const navSub = document.getElementById('nav-expire') || document.getElementById('hdr-farm-sub') || document.getElementById('nav-sub') || document.getElementById('loggedAdminEmail');

    const existingChildren = Array.from(appRoot.childNodes);
    existingChildren.forEach(node => {
      if (node === oldHeader || node === oldHubTabs || node === oldMorePanel) {
        hiddenLegacy.appendChild(node);
        return;
      }
      mainCol.appendChild(node);
    });

    shell.appendChild(topbar);
    shell.appendChild(mainCol);
    appRoot.appendChild(hiddenLegacy);
    appRoot.appendChild(shell);

    // Populate Brand Pill
    const brandPill = document.getElementById('ss-brand-pill');
    if (navLogo) {
      navLogo.classList.remove('ring-white/20');
      brandPill.appendChild(navLogo);
    } else {
      const badge = document.createElement('div');
      badge.style.cssText = 'width:34px;height:34px;border-radius:10px;background:#111111;color:#FFFFFF;font-weight:800;display:flex;align-items:center;justify-content:center;font-size:12px;flex-shrink:0;';
      badge.textContent = 'SH';
      brandPill.appendChild(badge);
    }
    const brandText = document.createElement('div');
    brandText.style.cssText = 'min-width:0;flex:1;';
    if (navTitle) brandText.appendChild(navTitle);
    if (navSub) brandText.appendChild(navSub);
    brandPill.appendChild(brandText);

    // Place controls into Segmented Tabs, Top Quick Actions, Tools Drawer, and Logout Footer
    const navMainList = document.getElementById('ss-nav-main');
    const navToolsList = document.getElementById('ss-nav-tools');
    const topbarActions = document.getElementById('ss-topbar-actions');
    const footerBox = document.getElementById('ss-sidebar-footer');
    const toolsToggleBtn = document.getElementById('aura-tools-toggle');

    const seen = new Set();
    const tabButtons = [];
    rawControls.forEach(el => {
      if (seen.has(el)) return;
      seen.add(el);

      if (isTopQuickEl(el)) {
        // On desktop show in topbar; also mirror in Command Palette automatically
        topbarActions.insertBefore(el, toolsToggleBtn);
        return;
      }
      el.classList.add('ss-nav-btn');
      if (isLogoutEl(el)) {
        el.style.marginLeft = '0';
        footerBox.appendChild(el);
      } else if (isTabSwitchEl(el)) {
        navMainList.appendChild(el);
        tabButtons.push(el);
      } else {
        navToolsList.appendChild(el);
      }
    });

    // Tools drawer toggle
    const toolsSheet = document.getElementById('aura-tools-sheet');
    toolsToggleBtn.addEventListener('click', () => {
      toolsSheet.classList.toggle('open');
    });

    // 3. Mobile Floating Capsule Dock (<1024px) — placed inside shell so it stays hidden on Login screen!
    const dock = document.createElement('nav');
    dock.id = 'aura-mobile-dock';
    shell.appendChild(dock);

    function isBtnActive(btn) {
      return btn.classList.contains('adm-tab-active') ||
        btn.classList.contains('crs-tab-active') ||
        btn.classList.contains('crt-tab-active') ||
        btn.classList.contains('drm-tab-active') ||
        btn.classList.contains('stk-tab-active') ||
        btn.classList.contains('tlr-tab-active') ||
        btn.classList.contains('rtl-tab-active') ||
        btn.classList.contains('phr-tab-active') ||
        btn.classList.contains('active') ||
        btn.classList.contains('bg-amber-400');
    }

    function renderMobileDock() {
      const visibleTabs = tabButtons.filter(b => !b.classList.contains('hidden'));
      const primary = visibleTabs.slice(0, 4);
      dock.innerHTML = '';
      primary.forEach(origBtn => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'aura-dock-item' + (isBtnActive(origBtn) ? ' active' : '');
        const label = (origBtn.textContent || '').replace(/\s+/g, ' ').trim();
        b.textContent = label.length > 14 ? label.slice(0, 14) + '…' : label;
        b.onclick = () => {
          origBtn.click();
          setTimeout(renderMobileDock, 40);
        };
        dock.appendChild(b);
      });
      const moreBtn = document.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'aura-dock-item';
      moreBtn.textContent = '☰ เมนู';
      moreBtn.onclick = () => openCommandPalette();
      dock.appendChild(moreBtn);
    }

    // 4. Command Palette (Ctrl+K / Cmd+K)
    const cmdOverlay = document.createElement('div');
    cmdOverlay.id = 'aura-cmd-overlay';
    cmdOverlay.innerHTML = `
      <div id="aura-cmd-box">
        <input type="text" id="aura-cmd-input" placeholder="🔍 พิมพ์ค้นหาเมนู หรือคำสั่งด่วน (เช่น ออเดอร์, POS, บัญชี, ตั้งค่า)..." />
        <div id="aura-cmd-list"></div>
      </div>
    `;
    document.body.appendChild(cmdOverlay);

    function renderCmdList(filterText) {
      const q = String(filterText || '').trim().toLowerCase();
      const list = document.getElementById('aura-cmd-list');
      const items = [];
      navMainList.querySelectorAll('button, a').forEach(el => {
        if (el.classList.contains('hidden')) return;
        items.push({ el, group: 'เมนูหลัก', label: (el.textContent || '').replace(/\s+/g, ' ').trim() });
      });
      topbarActions.querySelectorAll('button, a').forEach(el => {
        if (el.id === 'aura-cmd-trigger' || el.id === 'aura-tools-toggle' || el.classList.contains('hidden')) return;
        items.push({ el, group: 'ควบคุมด่วน', label: (el.textContent || '').replace(/\s+/g, ' ').trim() });
      });
      navToolsList.querySelectorAll('button, a').forEach(el => {
        if (el.classList.contains('hidden')) return;
        items.push({ el, group: 'เครื่องมือ', label: (el.textContent || '').replace(/\s+/g, ' ').trim() });
      });
      footerBox.querySelectorAll('button, a').forEach(el => {
        items.push({ el, group: 'ระบบ', label: (el.textContent || '').replace(/\s+/g, ' ').trim() });
      });

      const matched = items.filter(it => it.label && (!q || it.label.toLowerCase().includes(q)));
      list.innerHTML = '';
      matched.forEach(it => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'aura-cmd-row';
        row.innerHTML = `<span>${it.label}</span><span style="font-size:10px;color:#6B7280;background:#F7F7F5;padding:2px 8px;border-radius:99px;">${it.group}</span>`;
        row.onclick = () => {
          closeCommandPalette();
          it.el.click();
          setTimeout(renderMobileDock, 50);
        };
        list.appendChild(row);
      });
    }

    function openCommandPalette() {
      cmdOverlay.classList.add('open');
      const inp = document.getElementById('aura-cmd-input');
      inp.value = '';
      renderCmdList('');
      setTimeout(() => inp.focus(), 40);
    }
    function closeCommandPalette() {
      cmdOverlay.classList.remove('open');
    }

    document.getElementById('aura-cmd-trigger').addEventListener('click', openCommandPalette);
    cmdOverlay.addEventListener('click', e => { if (e.target === cmdOverlay) closeCommandPalette(); });
    document.getElementById('aura-cmd-input').addEventListener('input', e => renderCmdList(e.target.value));

    document.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (cmdOverlay.classList.contains('open')) closeCommandPalette();
        else openCommandPalette();
      } else if (e.key === 'Escape' && cmdOverlay.classList.contains('open')) {
        closeCommandPalette();
      }
    });

    navMainList.addEventListener('click', () => setTimeout(renderMobileDock, 40));

    // Keep #sapsong-backup-bar inside #ss-main-col cleanly
    const mo = new MutationObserver(() => {
      const bar = document.getElementById('sapsong-backup-bar');
      if (bar && bar.parentNode === appRoot) {
        mainCol.insertBefore(bar, mainCol.firstChild);
      }
    });
    mo.observe(appRoot, { childList: true });

    const existingBar = document.getElementById('sapsong-backup-bar');
    if (existingBar && existingBar.parentNode !== mainCol) {
      mainCol.insertBefore(existingBar, mainCol.firstChild);
    }

    renderMobileDock();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAuraAdminShell);
  } else {
    initAuraAdminShell();
  }
})();
