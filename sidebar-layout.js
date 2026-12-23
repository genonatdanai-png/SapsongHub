/* SAPSONG HUB — Aura Bistro Floating Sidebar Layout (v81)
 * Transforms ALL 13 back-office & rider pages (#main-app / #mainDashboard) into a
 * clean Aura Bistro Floating Rounded Left Sidebar + Sticky Header + Command Palette (Ctrl+K / Cmd+K)
 * without removing, cloning, or breaking any existing IDs, onclick handlers, Accounting/Tax,
 * Cost Calculator, Bluetooth Printer, modals, or @media print sheets.
 */
(function () {
  'use strict';

  if (window.__sapsongSidebarLoaded) return;
  window.__sapsongSidebarLoaded = true;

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
    'egg-rider.html',
    'franchise-admin.html'
  ]);
  if (!ADMIN_PAGES.has(pageName)) return;

  // Load Plus Jakarta Sans for crisp tabular numbers
  if (!document.querySelector('link[href*="Plus+Jakarta+Sans"]')) {
    const fl = document.createElement('link');
    fl.rel = 'stylesheet';
    fl.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';
    document.head.appendChild(fl);
  }

  function injectSidebarStyles() {
    if (document.getElementById('sapsong-sidebar-css')) return;
    const style = document.createElement('style');
    style.id = 'sapsong-sidebar-css';
    style.textContent = `
      :root {
        --aura-bg: #F7F7F5;
        --aura-card: #FFFFFF;
        --aura-ink: #111111;
        --aura-muted: #6B7280;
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

      /* Tabular numerals across KPIs, prices, totals, badges */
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

      /* Aura Bistro Hairline Cards */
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
        max-width: 1560px !important;
        padding: 0 !important;
      }

      /* Main 2-Column Sidebar Shell */
      #ss-shell {
        display: flex;
        align-items: flex-start;
        gap: 16px;
        padding: 12px 16px 28px 16px;
        max-width: 1560px;
        margin: 0 auto;
        min-height: 100vh;
        box-sizing: border-box;
      }

      #ss-mobile-backdrop {
        display: none;
        position: fixed;
        inset: 0;
        background: rgba(17, 17, 17, 0.48);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        z-index: 9990;
      }
      #ss-mobile-backdrop.open {
        display: block;
      }

      /* Left Floating Rounded Sidebar (Aura Bistro) */
      #ss-sidebar {
        width: 268px;
        flex-shrink: 0;
        position: sticky;
        top: calc(var(--ss-safe-top, 12px) + 4px);
        max-height: calc(100vh - var(--ss-safe-top, 12px) - 20px);
        background: rgba(255, 255, 255, 0.96);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border: 1px solid rgba(0, 0, 0, 0.08);
        border-radius: 24px;
        box-shadow: 0 10px 30px rgba(17, 17, 17, 0.05);
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        z-index: 30;
        box-sizing: border-box;
      }
      /* Fullscreen KDS overlay must always sit above sidebar & topbar */
      #kds-overlay {
        z-index: 10050 !important;
      }
      body.dark-mode #ss-sidebar,
      body.admin-dark #ss-sidebar,
      html.dark #ss-sidebar {
        background: rgba(24, 24, 27, 0.96);
        border-color: rgba(255, 255, 255, 0.10);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
        color: #F8FAFC;
      }

      /* Brand Header inside Sidebar */
      #ss-brand-pill {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        border-radius: 16px;
        background: #F7F7F5;
        border: 1px solid rgba(0, 0, 0, 0.06);
        min-width: 0;
      }
      body.dark-mode #ss-brand-pill,
      body.admin-dark #ss-brand-pill,
      html.dark #ss-brand-pill {
        background: rgba(39, 39, 42, 0.85);
        border-color: rgba(255, 255, 255, 0.08);
      }
      #ss-brand-pill img {
        width: 38px !important;
        height: 38px !important;
        border-radius: 11px !important;
        object-fit: cover;
        flex-shrink: 0;
        border: 1px solid rgba(0, 0, 0, 0.08);
        background: #FFFFFF;
      }
      #ss-brand-pill #nav-title,
      #ss-brand-pill #hdr-driver-name,
      #ss-brand-pill h1 {
        color: #111111 !important;
        font-size: 14px !important;
        font-weight: 700 !important;
        margin: 0 !important;
        line-height: 1.25 !important;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      body.dark-mode #ss-brand-pill #nav-title,
      body.admin-dark #ss-brand-pill #nav-title,
      html.dark #ss-brand-pill #nav-title,
      body.dark-mode #ss-brand-pill h1,
      body.admin-dark #ss-brand-pill h1,
      html.dark #ss-brand-pill h1 {
        color: #F8FAFC !important;
      }
      #ss-brand-pill #nav-expire,
      #ss-brand-pill #hdr-farm-sub,
      #ss-brand-pill #nav-sub,
      #ss-brand-pill #loggedAdminEmail,
      #ss-brand-pill p {
        color: #6B7280 !important;
        font-size: 11px !important;
        margin: 2px 0 0 0 !important;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      body.dark-mode #ss-brand-pill #nav-expire,
      body.admin-dark #ss-brand-pill #nav-expire,
      body.dark-mode #ss-brand-pill #nav-sub,
      body.admin-dark #ss-brand-pill #nav-sub {
        color: #A1A1AA !important;
      }

      /* Quick Search Bar inside Sidebar */
      #ss-sidebar-search {
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        padding: 8px 12px;
        border-radius: 12px;
        background: #F7F7F5;
        border: 1px solid rgba(0, 0, 0, 0.08);
        color: #6B7280;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.15s ease;
      }
      #ss-sidebar-search:hover {
        border-color: rgba(0, 0, 0, 0.22);
        color: #111111;
        background: #FFFFFF;
      }
      body.dark-mode #ss-sidebar-search,
      body.admin-dark #ss-sidebar-search,
      html.dark #ss-sidebar-search {
        background: #27272A;
        border-color: rgba(255, 255, 255, 0.10);
        color: #A1A1AA;
      }

      /* Scrollable Nav Sections */
      #ss-nav-scroll {
        flex: 1;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding-right: 2px;
        scrollbar-width: thin;
      }
      .ss-nav-group-label {
        font-size: 10px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #9CA3AF;
        padding: 0 8px 5px;
      }
      .ss-nav-group-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      /* Sidebar Navigation Buttons — target direct children so switchTab() resetting className NEVER breaks styling */
      #ss-nav-main > button,
      #ss-nav-main > a,
      #ss-nav-tools > button,
      #ss-nav-tools > a,
      #ss-sidebar-footer > button,
      #ss-sidebar-footer > a {
        display: flex !important;
        width: 100% !important;
        align-items: center !important;
        justify-content: flex-start !important;
        gap: 9px !important;
        padding: 10px 14px !important;
        border-radius: 14px !important;
        font-size: 13px !important;
        font-weight: 600 !important;
        text-align: left !important;
        border: 1px solid transparent !important;
        box-shadow: none !important;
        transition: all 0.15s ease !important;
        cursor: pointer;
        box-sizing: border-box;
        text-decoration: none !important;
        line-height: 1.3 !important;
        margin: 0 !important;
      }
      #ss-sidebar button.hidden:not(.sm\:inline-flex):not(.md\:inline-flex),
      #ss-sidebar a.hidden:not(.sm\:inline-flex):not(.md\:inline-flex) {
        display: none !important;
      }
      #ss-sidebar button span.hidden,
      #ss-sidebar a span.hidden {
        display: inline !important;
      }

      /* Inactive Main Tabs (Clean Aura Bistro Light/Dark) */
      #ss-nav-main > button,
      #ss-nav-main > a {
        background: transparent !important;
        background-image: none !important;
        color: #4B5563 !important;
      }
      body.dark-mode #ss-nav-main > button,
      body.admin-dark #ss-nav-main > button,
      html.dark #ss-nav-main > button,
      body.dark-mode #ss-nav-main > a,
      body.admin-dark #ss-nav-main > a,
      html.dark #ss-nav-main > a {
        color: #D4D4D8 !important;
      }
      #ss-nav-main > button:hover,
      #ss-nav-main > a:hover {
        background: #F3F4F6 !important;
        color: #111111 !important;
      }
      body.dark-mode #ss-nav-main > button:hover,
      body.admin-dark #ss-nav-main > button:hover,
      html.dark #ss-nav-main > button:hover {
        background: rgba(255, 255, 255, 0.08) !important;
        color: #FFFFFF !important;
      }

      /* Active Main Tab (Aura Obsidian Black) — includes both -tab-active and -subtab-active */
      #ss-nav-main > button.adm-tab-active,
      #ss-nav-main > button.adm-subtab-active,
      #ss-nav-main > button.crs-tab-active,
      #ss-nav-main > button.crs-subtab-active,
      #ss-nav-main > button.crt-tab-active,
      #ss-nav-main > button.crt-subtab-active,
      #ss-nav-main > button.drm-tab-active,
      #ss-nav-main > button.drm-subtab-active,
      #ss-nav-main > button.stk-tab-active,
      #ss-nav-main > button.stk-subtab-active,
      #ss-nav-main > button.tlr-tab-active,
      #ss-nav-main > button.tlr-subtab-active,
      #ss-nav-main > button.rtl-tab-active,
      #ss-nav-main > button.rtl-subtab-active,
      #ss-nav-main > button.phr-tab-active,
      #ss-nav-main > button.phr-subtab-active,
      #ss-nav-main > button.active,
      #ss-nav-main > button.bg-amber-400,
      #ss-nav-main > a.active {
        background: #111111 !important;
        background-image: none !important;
        color: #FFFFFF !important;
        border-color: #111111 !important;
      }
      body.dark-mode #ss-nav-main > button.adm-tab-active,
      body.dark-mode #ss-nav-main > button.adm-subtab-active,
      body.admin-dark #ss-nav-main > button.adm-tab-active,
      body.admin-dark #ss-nav-main > button.adm-subtab-active,
      html.dark #ss-nav-main > button.bg-amber-400 {
        background: #FFFFFF !important;
        color: #111111 !important;
        border-color: #FFFFFF !important;
      }

      /* Tools inside Sidebar */
      #ss-nav-tools > button,
      #ss-nav-tools > a {
        background: #F7F7F5 !important;
        background-image: none !important;
        color: #1F2937 !important;
        border-color: rgba(0, 0, 0, 0.07) !important;
      }
      #ss-nav-tools > button:hover,
      #ss-nav-tools > a:hover {
        background: #FFFFFF !important;
        border-color: rgba(0, 0, 0, 0.22) !important;
        color: #111111 !important;
      }
      body.dark-mode #ss-nav-tools > button,
      body.admin-dark #ss-nav-tools > button,
      html.dark #ss-nav-tools > button {
        background: #27272A !important;
        color: #E4E4E7 !important;
        border-color: rgba(255, 255, 255, 0.09) !important;
      }

      /* Highlighted Universal Modules (Accounting & Cost Calc) */
      #ss-nav-tools > #sapsong-btn-accounting {
        background: linear-gradient(135deg, #0f766e, #059669) !important;
        color: #FFFFFF !important;
        border-color: transparent !important;
      }
      #ss-nav-tools > #btn-sapsong-cost-calc {
        background: #111111 !important;
        color: #FFFFFF !important;
        border-color: #111111 !important;
      }
      body.dark-mode #ss-nav-tools > #btn-sapsong-cost-calc,
      body.admin-dark #ss-nav-tools > #btn-sapsong-cost-calc,
      html.dark #ss-nav-tools > #btn-sapsong-cost-calc {
        background: #F59E0B !important;
        color: #111111 !important;
        border-color: #F59E0B !important;
      }

      /* Sidebar Footer (Logout) */
      #ss-sidebar-footer {
        padding-top: 10px;
        border-top: 1px solid rgba(0, 0, 0, 0.08);
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      body.dark-mode #ss-sidebar-footer,
      body.admin-dark #ss-sidebar-footer,
      html.dark #ss-sidebar-footer {
        border-top-color: rgba(255, 255, 255, 0.10);
      }
      #ss-sidebar-footer > button,
      #ss-sidebar-footer > a {
        background: #FFF1F2 !important;
        color: #BE123C !important;
        border-color: #FECDD3 !important;
      }
      #ss-sidebar-footer > button:hover,
      #ss-sidebar-footer > a:hover {
        background: #FFE4E6 !important;
      }

      /* Right Main Content Column */
      #ss-main-col {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      /* Sticky Topbar inside Main Column */
      #ss-topbar {
        position: sticky;
        top: calc(var(--ss-safe-top, 12px) + 4px);
        z-index: 40;
        background: rgba(255, 255, 255, 0.92);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border: 1px solid rgba(0, 0, 0, 0.08);
        border-radius: 20px;
        padding: 10px 14px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }
      body.dark-mode #ss-topbar,
      body.admin-dark #ss-topbar,
      html.dark #ss-topbar {
        background: rgba(24, 24, 27, 0.92);
        border-color: rgba(255, 255, 255, 0.10);
        color: #F8FAFC;
      }

      #ss-menu-toggle {
        display: none;
        align-items: center;
        gap: 6px;
        padding: 7px 13px;
        border-radius: 9999px;
        background: #111111;
        color: #FFFFFF;
        font-size: 12px;
        font-weight: 700;
        border: none;
        cursor: pointer;
        flex-shrink: 0;
      }
      body.dark-mode #ss-menu-toggle,
      body.admin-dark #ss-menu-toggle,
      html.dark #ss-menu-toggle {
        background: #FFFFFF;
        color: #111111;
      }

      #ss-page-title {
        font-size: 15px;
        font-weight: 700;
        margin: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        color: inherit;
      }

      #ss-topbar-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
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
        gap: 5px;
        height: 34px;
        padding: 0 12px;
        border-radius: 9999px;
        background: #F7F7F5;
        border: 1px solid rgba(0, 0, 0, 0.09);
        color: #111111;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: all 0.15s ease;
        white-space: nowrap;
      }
      .aura-pill-btn:hover {
        border-color: #111111;
        background: #FFFFFF;
      }
      body.dark-mode .aura-pill-btn,
      body.admin-dark .aura-pill-btn,
      html.dark .aura-pill-btn {
        background: #27272A;
        border-color: rgba(255, 255, 255, 0.14);
        color: #F8FAFC;
      }

      #ss-main-col > main,
      #ss-main-col > div.max-w-6xl,
      #ss-main-col > div.max-w-7xl,
      #ss-main-col > .card {
        max-width: 100% !important;
        width: 100% !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
        padding-left: 0 !important;
        padding-right: 0 !important;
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
        border-radius: 22px;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.22);
        overflow: hidden;
        color: #111111;
      }
      #aura-cmd-input {
        width: 100%;
        padding: 14px 18px;
        border: none;
        border-bottom: 1px solid rgba(0, 0, 0, 0.08);
        font-size: 14px;
        font-family: 'Prompt', sans-serif;
        outline: none;
        background: #FFFFFF;
        color: #111111;
        box-sizing: border-box;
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
        border-radius: 13px;
        border: none;
        background: transparent;
        font-size: 13px;
        font-weight: 600;
        color: #111111;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .aura-cmd-row:hover { background: #F7F7F5; }

      /* Mobile & Tablet Responsive Drawer (< 1024px) */
      @media (max-width: 1023px) {
        #ss-shell {
          padding: 8px 10px 28px 10px;
        }
        #ss-menu-toggle {
          display: inline-flex;
        }
        #ss-sidebar {
          position: fixed;
          z-index: 9995;
          top: max(12px, calc(env(safe-area-inset-top, 0px) + 8px));
          left: 10px;
          bottom: max(12px, env(safe-area-inset-bottom, 0px));
          max-height: none;
          width: min(292px, calc(100vw - 36px));
          transform: translateX(-120%);
          transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
        }
        html.sapsong-ios-pwa #ss-sidebar,
        html.ss-ios-pwa #ss-sidebar {
          top: max(56px, calc(env(safe-area-inset-top, 0px) + 12px));
        }
        html.sapsong-android-pwa #ss-sidebar,
        html.ss-android-pwa #ss-sidebar {
          top: max(28px, calc(env(safe-area-inset-top, 0px) + 10px));
        }
        #ss-sidebar.open {
          transform: translateX(0);
        }
        #ss-topbar {
          padding: 8px 10px;
          border-radius: 16px;
        }
        #ss-page-title {
          font-size: 13.5px;
        }
      }

      @media print {
        #ss-sidebar,
        #ss-topbar,
        #ss-mobile-backdrop,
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

  function initSidebarLayout() {
    const appRoot = document.getElementById('main-app') || document.getElementById('mainDashboard');
    if (!appRoot || appRoot.dataset.ssSidebarReady === '1') return;
    appRoot.dataset.ssSidebarReady = '1';

    injectSidebarStyles();
    document.body.classList.add('ss-sidebar-on');

    const isSuperAdmin = pageName === 'superadmin.html';

    // 1. Collect source containers BEFORE modifying DOM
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

    // 2. Build Aura Floating Sidebar Shell
    const shell = document.createElement('div');
    shell.id = 'ss-shell';

    const backdrop = document.createElement('div');
    backdrop.id = 'ss-mobile-backdrop';

    const sidebar = document.createElement('aside');
    sidebar.id = 'ss-sidebar';

    // Brand Pill
    const brandPill = document.createElement('div');
    brandPill.id = 'ss-brand-pill';
    const navLogo = document.getElementById('nav-logo') || (oldHeader ? oldHeader.querySelector('img') : null);
    const navTitle = document.getElementById('nav-title') || document.getElementById('hdr-driver-name') || (oldHeader ? oldHeader.querySelector('h1') : null);
    const navSub = document.getElementById('nav-expire') || document.getElementById('hdr-farm-sub') || document.getElementById('nav-sub') || document.getElementById('loggedAdminEmail');

    if (navLogo) {
      navLogo.classList.remove('ring-white/20');
      brandPill.appendChild(navLogo);
    } else {
      const badge = document.createElement('div');
      badge.style.cssText = 'width:36px;height:36px;border-radius:11px;background:#111111;color:#FFFFFF;font-weight:800;display:flex;align-items:center;justify-content:center;font-size:12px;flex-shrink:0;';
      badge.textContent = 'SH';
      brandPill.appendChild(badge);
    }
    const brandTextWrap = document.createElement('div');
    brandTextWrap.style.cssText = 'min-width:0;flex:1;';
    if (navTitle) brandTextWrap.appendChild(navTitle);
    if (navSub) brandTextWrap.appendChild(navSub);
    brandPill.appendChild(brandTextWrap);

    // Quick Search Trigger in Sidebar
    const searchBtn = document.createElement('button');
    searchBtn.type = 'button';
    searchBtn.id = 'ss-sidebar-search';
    searchBtn.innerHTML = '<span>🔍 ค้นหาเมนู / เครื่องมือ...</span><span style="font-size:10px;opacity:0.75;font-weight:700;">⌘K</span>';

    const navScroll = document.createElement('div');
    navScroll.id = 'ss-nav-scroll';

    const mainGroup = document.createElement('div');
    mainGroup.innerHTML = '<div class="ss-nav-group-label">เมนูหลัก</div><div id="ss-nav-main" class="ss-nav-group-list"></div>';
    const toolsGroup = document.createElement('div');
    toolsGroup.id = 'ss-tools-group';
    toolsGroup.innerHTML = '<div class="ss-nav-group-label">ควบคุมด่วน &amp; เครื่องมือ</div><div id="ss-nav-tools" class="ss-nav-group-list"></div>';

    navScroll.appendChild(mainGroup);
    navScroll.appendChild(toolsGroup);

    const sidebarFooter = document.createElement('div');
    sidebarFooter.id = 'ss-sidebar-footer';

    sidebar.appendChild(brandPill);
    sidebar.appendChild(searchBtn);
    sidebar.appendChild(navScroll);
    sidebar.appendChild(sidebarFooter);

    // 3. Build Main Column + Sticky Topbar
    const mainCol = document.createElement('div');
    mainCol.id = 'ss-main-col';

    const topbar = document.createElement('header');
    topbar.id = 'ss-topbar';
    topbar.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
        <button type="button" id="ss-menu-toggle" aria-label="เปิดแถบเมนู">☰ เมนู</button>
        <h2 id="ss-page-title">ระบบหลังบ้าน</h2>
      </div>
      <div id="ss-topbar-actions"></div>
    `;

    const hiddenLegacy = document.createElement('div');
    hiddenLegacy.id = 'ss-legacy-shell-hidden';
    hiddenLegacy.style.display = 'none';
    hiddenLegacy.setAttribute('aria-hidden', 'true');

    const existingChildren = Array.from(appRoot.childNodes);
    mainCol.appendChild(topbar);
    existingChildren.forEach(node => {
      if (node === oldHeader || node === oldHubTabs || node === oldMorePanel) {
        hiddenLegacy.appendChild(node);
        return;
      }
      mainCol.appendChild(node);
    });

    shell.appendChild(backdrop);
    shell.appendChild(sidebar);
    shell.appendChild(mainCol);
    appRoot.appendChild(hiddenLegacy);
    appRoot.appendChild(shell);

    // 4. Distribute real controls into Sidebar / Topbar / Footer
    const navMainList = document.getElementById('ss-nav-main');
    const navToolsList = document.getElementById('ss-nav-tools');
    const topbarActions = document.getElementById('ss-topbar-actions');

    const seen = new Set();
    rawControls.forEach(el => {
      if (seen.has(el)) return;
      seen.add(el);

      if (isTopQuickEl(el)) {
        topbarActions.appendChild(el);
        return;
      }
      el.classList.add('ss-nav-btn');
      if (isLogoutEl(el)) {
        el.style.marginLeft = '0';
        sidebarFooter.appendChild(el);
      } else if (isTabSwitchEl(el)) {
        navMainList.appendChild(el);
      } else {
        navToolsList.appendChild(el);
      }
    });

    if (!navToolsList.children.length) {
      toolsGroup.style.display = 'none';
    }

    // Auto-reveal toolsGroup whenever accounting-tax.js or cost-calculator.js mounts buttons
    const toolsObserver = new MutationObserver(() => {
      if (navToolsList.children.length > 0) {
        toolsGroup.style.display = '';
      }
    });
    toolsObserver.observe(navToolsList, { childList: true });

    // 5. Drawer toggle & active title sync
    function toggleDrawer(open) {
      const next = typeof open === 'boolean' ? open : !sidebar.classList.contains('open');
      sidebar.classList.toggle('open', next);
      backdrop.classList.toggle('open', next);
    }

    document.getElementById('ss-menu-toggle').addEventListener('click', () => toggleDrawer(true));
    backdrop.addEventListener('click', () => toggleDrawer(false));

    function syncActivePageTitle() {
      const titleEl = document.getElementById('ss-page-title');
      if (!titleEl) return;
      const activeBtn = navMainList.querySelector(
        '.adm-tab-active, .adm-subtab-active, .crs-tab-active, .crs-subtab-active, .crt-tab-active, .crt-subtab-active, .drm-tab-active, .drm-subtab-active, .stk-tab-active, .stk-subtab-active, .tlr-tab-active, .tlr-subtab-active, .rtl-tab-active, .rtl-subtab-active, .phr-tab-active, .phr-subtab-active, .active, .bg-amber-400'
      );
      if (activeBtn) {
        titleEl.textContent = (activeBtn.textContent || '').replace(/\s+/g, ' ').trim();
      }
    }

    sidebar.addEventListener('click', e => {
      const btn = e.target.closest('button, a');
      if (!btn || btn.id === 'ss-sidebar-search') return;
      const oc = (btn.getAttribute('onclick') || '').toLowerCase();
      // If user switches tab or clicks another tool while KDS is open, close KDS cleanly
      if (!oc.includes('openkdsmode') && typeof window.closeKDSMode === 'function') {
        const kds = document.getElementById('kds-overlay');
        if (kds && !kds.classList.contains('hidden')) {
          try { window.closeKDSMode(); } catch (_) {}
        }
      }
      setTimeout(() => {
        syncActivePageTitle();
        if (window.innerWidth < 1024) toggleDrawer(false);
      }, 25);
    });

    // 6. Command Palette (Ctrl+K / Cmd+K) — XSS-safe DOM construction
    const cmdOverlay = document.createElement('div');
    cmdOverlay.id = 'aura-cmd-overlay';
    cmdOverlay.innerHTML = `
      <div id="aura-cmd-box">
        <input type="text" id="aura-cmd-input" placeholder="🔍 พิมพ์ค้นหาเมนู หรือคำสั่งด่วน (เช่น ออเดอร์, POS, บัญชี, ต้นทุน)..." />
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
        if (el.classList.contains('hidden')) return;
        items.push({ el, group: 'ควบคุมด่วน', label: (el.textContent || '').replace(/\s+/g, ' ').trim() });
      });
      navToolsList.querySelectorAll('button, a').forEach(el => {
        if (el.classList.contains('hidden')) return;
        items.push({ el, group: 'เครื่องมือ', label: (el.textContent || '').replace(/\s+/g, ' ').trim() });
      });
      sidebarFooter.querySelectorAll('button, a').forEach(el => {
        items.push({ el, group: 'ระบบ', label: (el.textContent || '').replace(/\s+/g, ' ').trim() });
      });

      const matched = items.filter(it => it.label && (!q || it.label.toLowerCase().includes(q)));
      list.innerHTML = '';
      matched.forEach(it => {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'aura-cmd-row';

        const labelSpan = document.createElement('span');
        labelSpan.textContent = it.label;

        const groupSpan = document.createElement('span');
        groupSpan.style.cssText = 'font-size:10px;color:#6B7280;background:#F7F7F5;padding:2px 8px;border-radius:99px;flex-shrink:0;';
        groupSpan.textContent = it.group;

        row.appendChild(labelSpan);
        row.appendChild(groupSpan);
        row.onclick = () => {
          closeCommandPalette();
          if (window.innerWidth < 1024) toggleDrawer(false);
          it.el.click();
          setTimeout(syncActivePageTitle, 40);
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

    searchBtn.addEventListener('click', openCommandPalette);
    cmdOverlay.addEventListener('click', e => { if (e.target === cmdOverlay) closeCommandPalette(); });
    document.getElementById('aura-cmd-input').addEventListener('input', e => renderCmdList(e.target.value));

    document.addEventListener('keydown', e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (cmdOverlay.classList.contains('open')) closeCommandPalette();
        else openCommandPalette();
      } else if (e.key === 'Escape') {
        if (cmdOverlay.classList.contains('open')) closeCommandPalette();
        else if (sidebar.classList.contains('open')) toggleDrawer(false);
        else {
          const kds = document.getElementById('kds-overlay');
          if (kds && !kds.classList.contains('hidden') && typeof window.closeKDSMode === 'function') {
            window.closeKDSMode();
          }
        }
      }
    });

    // Keep #sapsong-backup-bar inside #ss-main-col if injected after sidebar init
    const mo = new MutationObserver(() => {
      const bar = document.getElementById('sapsong-backup-bar');
      if (bar && bar.parentNode === appRoot) {
        mainCol.insertBefore(bar, topbar.nextSibling);
      }
    });
    mo.observe(appRoot, { childList: true });

    const existingBar = document.getElementById('sapsong-backup-bar');
    if (existingBar && existingBar.parentNode !== mainCol) {
      mainCol.insertBefore(existingBar, topbar.nextSibling);
    }

    syncActivePageTitle();

    // 7. Shop Back-Office: Support Ticket Button + Live Feature Flags (Starter vs Pro)
    if (!isSuperAdmin && pageName !== 'egg-rider.html') {
      initShopHubConnect(navToolsList, navMainList);
    }
  }

  function initShopHubConnect(navToolsList, navMainList) {
    const params = new URLSearchParams(location.search);
    const shopId = (params.get('shop') || params.get('id') || (pageName === 'admin.html' ? 'pangnawat' : 'demo'))
      .trim().toLowerCase().replace(/[^a-z0-9-_]/g, '') || 'demo';

    // Support Ticket Button in Sidebar Tools
    if (!document.getElementById('btn-sapsong-support')) {
      const supBtn = document.createElement('button');
      supBtn.type = 'button';
      supBtn.id = 'btn-sapsong-support';
      supBtn.className = 'ss-nav-btn';
      supBtn.textContent = '💬 แจ้งปัญหา HUB';
      supBtn.onclick = openSupportModal;
      navToolsList.appendChild(supBtn);
    }

    let currentFeatures = {};
    function applyFeatureFlags() {
      const accBtn = document.getElementById('sapsong-btn-accounting');
      if (accBtn) accBtn.style.display = currentFeatures.accounting === false ? 'none' : '';
      const costBtn = document.getElementById('btn-sapsong-cost-calc');
      if (costBtn) costBtn.style.display = currentFeatures.costCalc === false ? 'none' : '';
      const proBtn = document.getElementById('btn-sapsong-pro-suite');
      if (proBtn) {
        const isStarter = currentFeatures.accounting === false && currentFeatures.costCalc === false && currentFeatures.crm === false;
        proBtn.style.display = (currentFeatures.proSuite === false || isStarter) ? 'none' : '';
      }
      if (navMainList) {
        navMainList.querySelectorAll('button, a').forEach(el => {
          const oc = (el.getAttribute('onclick') || '').toLowerCase();
          if (el.id === 'tab-crm' || oc.includes("switchtab('crm')")) {
            el.style.display = currentFeatures.crm === false ? 'none' : '';
          }
        });
      }
      navToolsList.querySelectorAll('button, a').forEach(el => {
        const href = (el.getAttribute('href') || '').toLowerCase();
        const txt = (el.textContent || '').trim();
        if (href.includes('rider.html') || txt.includes('ไรเดอร์')) {
          el.style.display = currentFeatures.rider === false ? 'none' : '';
        }
      });
    }

    const flagMo = new MutationObserver(applyFeatureFlags);
    flagMo.observe(navToolsList, { childList: true });

    let ticketList = [];
    let hubBound = false;
    function bindHubRealtime() {
      if (hubBound) return;
      if (typeof firebase === 'undefined' || !firebase.apps || !firebase.apps.length || !firebase.database) return;
      hubBound = true;
      const db = firebase.database();
      db.ref(`sapsong_hub_shops/${shopId}/features`).on('value', snap => {
        currentFeatures = snap.val() || {};
        applyFeatureFlags();
      });
      if (firebase.auth) {
        firebase.auth().onAuthStateChanged(user => {
          if (!user) return;
          db.ref(`sapsong_hub_tickets/${shopId}`).limitToLast(20).on('value', snap => {
            const val = snap.val() || {};
            ticketList = Object.entries(val).map(([k, v]) => ({ ...v, key: k })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
            renderSupportList();
          });
        });
      }
    }
    const hbIv = setInterval(() => {
      bindHubRealtime();
      if (hubBound) clearInterval(hbIv);
    }, 900);

    function ensureSupportModal() {
      if (document.getElementById('sapsong-support-modal')) return;
      const ov = document.createElement('div');
      ov.id = 'sapsong-support-modal';
      ov.style.cssText = 'display:none;position:fixed;inset:0;z-index:176000;background:rgba(17,17,17,0.52);backdrop-filter:blur(6px);align-items:center;justify-content:center;padding:12px;font-family:Prompt,sans-serif;';
      ov.innerHTML = `
        <div style="background:#FFFFFF;color:#111111;border-radius:24px;max-width:480px;width:100%;max-height:88vh;display:flex;flex-direction:column;overflow:hidden;border:1px solid rgba(0,0,0,0.1);box-shadow:0 24px 60px rgba(0,0,0,0.28);">
          <div style="padding:14px 18px;background:#111111;color:#FFFFFF;display:flex;justify-content:space-between;align-items:center;">
            <div>
              <div style="font-size:15px;font-weight:800;">💬 แจ้งปัญหา / ติดต่อแอดมิน HUB</div>
              <div style="font-size:11px;color:#A1A1AA;">รหัสร้าน: ${shopId}</div>
            </div>
            <button type="button" id="ss-sup-close" style="background:rgba(255,255,255,0.16);color:#fff;border:none;width:32px;height:32px;border-radius:10px;font-size:18px;cursor:pointer;">&times;</button>
          </div>
          <div style="padding:16px;overflow-y:auto;display:flex;flex-direction:column;gap:12px;">
            <textarea id="ss-sup-msg" rows="3" maxlength="950" placeholder="พิมพ์ปัญหาที่พบ หรือเรื่องที่ต้องการให้ทีม SAPSONG HUB ช่วยเหลือ..." style="width:100%;padding:10px 12px;border-radius:14px;border:1px solid rgba(0,0,0,0.14);font-size:13px;font-family:inherit;outline:none;box-sizing:border-box;resize:vertical;"></textarea>
            <button type="button" id="ss-sup-send" style="background:#111111;color:#FFFFFF;border:none;border-radius:9999px;padding:10px 16px;font-size:13px;font-weight:700;cursor:pointer;">📨 ส่งข้อความถึงแอดมิน HUB</button>
            <div style="border-top:1px solid rgba(0,0,0,0.08);padding-top:10px;">
              <div style="font-size:11.5px;font-weight:700;color:#6B7280;margin-bottom:8px;">ประวัติการแจ้งปัญหาล่าสุด</div>
              <div id="ss-sup-list" style="display:flex;flex-direction:column;gap:8px;"></div>
            </div>
          </div>
        </div>
      `;
      ov.addEventListener('click', e => { if (e.target === ov) ov.style.display = 'none'; });
      document.body.appendChild(ov);
      document.getElementById('ss-sup-close').onclick = () => { ov.style.display = 'none'; };
      document.getElementById('ss-sup-send').onclick = () => {
        const ta = document.getElementById('ss-sup-msg');
        const msg = String((ta && ta.value) || '').trim();
        if (!msg) return alert('กรุณาพิมพ์รายละเอียดปัญหาก่อนส่งครับ');
        if (typeof firebase === 'undefined' || !firebase.apps || !firebase.apps.length) return alert('ยังไม่เชื่อมต่อฐานข้อมูลครับ');
        const shopName = (document.getElementById('nav-title') && document.getElementById('nav-title').textContent) || document.title || shopId;
        firebase.database().ref(`sapsong_hub_tickets/${shopId}`).push({
          shopId,
          shopName: String(shopName).trim().slice(0, 80),
          page: pageName,
          message: msg.slice(0, 950),
          status: 'open',
          createdAt: Date.now()
        }).then(() => {
          if (window.SapsongPWA && window.SapsongPWA.triggerShopPush) {
            window.SapsongPWA.triggerShopPush(
              'superadmin',
              `🆘 แจ้งปัญหาใหม่ (${shopId})`,
              `${String(shopName).trim().slice(0, 40)}: ${msg.slice(0, 120)}`,
              './superadmin.html'
            );
          }
          ta.value = '';
          alert('✅ ส่งเรื่องถึงแอดมิน SAPSONG HUB เรียบร้อยแล้วครับ!');
        }).catch(err => alert('ส่งไม่สำเร็จ: ' + (err && err.message ? err.message : err)));
      };
    }

    function renderSupportList() {
      const box = document.getElementById('ss-sup-list');
      if (!box) return;
      box.innerHTML = '';
      if (!ticketList.length) {
        const empty = document.createElement('div');
        empty.style.cssText = 'font-size:12px;color:#9CA3AF;text-align:center;padding:12px;';
        empty.textContent = 'ยังไม่มีประวัติการแจ้งปัญหา';
        box.appendChild(empty);
        return;
      }
      ticketList.forEach(t => {
        const card = document.createElement('div');
        card.style.cssText = 'background:#F7F7F5;border:1px solid rgba(0,0,0,0.07);border-radius:14px;padding:10px 12px;font-size:12px;';
        const head = document.createElement('div');
        head.style.cssText = 'display:flex;justify-content:space-between;margin-bottom:4px;font-weight:700;';
        head.textContent = (t.status === 'resolved' ? '✅ แก้ไขแล้ว' : t.reply ? '💬 แอดมินตอบกลับแล้ว' : '⏳ รอตรวจสอบ') + ' • ' + (t.createdAt ? new Date(t.createdAt).toLocaleString('th-TH') : '');
        const body = document.createElement('div');
        body.style.cssText = 'color:#111111;white-space:pre-wrap;';
        body.textContent = t.message || '';
        card.appendChild(head);
        card.appendChild(body);
        if (t.reply) {
          const rep = document.createElement('div');
          rep.style.cssText = 'margin-top:6px;padding:7px 10px;border-radius:10px;background:#ECFDF5;color:#047857;font-weight:600;';
          rep.textContent = 'แอดมิน HUB: ' + t.reply;
          card.appendChild(rep);
        }
        box.appendChild(card);
      });
    }

    function openSupportModal() {
      ensureSupportModal();
      bindHubRealtime();
      renderSupportList();
      document.getElementById('sapsong-support-modal').style.display = 'flex';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSidebarLayout);
  } else {
    initSidebarLayout();
  }
})();
