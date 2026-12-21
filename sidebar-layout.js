/* SAPSONG HUB — Style #4: Floating Rounded Sidebar Layout
 * Transforms all admin back-office pages (#main-app / #mainDashboard) into a
 * responsive Floating Rounded Sidebar + Sticky Rounded Header without removing
 * or cloning any existing IDs, event handlers, modals, or print sheets.
 */
(function () {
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
    'egg-rider.html'
  ]);
  if (!ADMIN_PAGES.has(pageName)) return;

  function injectSidebarStyles() {
    if (document.getElementById('sapsong-sidebar-css')) return;
    const style = document.createElement('style');
    style.id = 'sapsong-sidebar-css';
    style.textContent = `
      body.ss-sidebar-on {
        background: #f1f5f9;
      }
      body.ss-sidebar-on.dark-mode,
      body.ss-sidebar-on.admin-dark,
      html.dark body.ss-sidebar-on {
        background: #020617;
      }
      #mainDashboard.container {
        max-width: 1520px !important;
        padding: 0 !important;
      }
      #ss-shell {
        display: flex;
        align-items: flex-start;
        gap: 16px;
        padding: 12px 16px 24px 16px;
        max-width: 1520px;
        margin: 0 auto;
        min-height: 100vh;
        box-sizing: border-box;
      }
      #ss-mobile-backdrop {
        display: none;
        position: fixed;
        inset: 0;
        background: rgba(15, 23, 42, 0.52);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        z-index: 9990;
      }
      #ss-mobile-backdrop.open {
        display: block;
      }
      #ss-sidebar {
        width: 268px;
        flex-shrink: 0;
        position: sticky;
        top: calc(var(--ss-safe-top, 12px) + 6px);
        max-height: calc(100vh - var(--ss-safe-top, 12px) - 20px);
        background: rgba(255, 255, 255, 0.94);
        backdrop-filter: blur(18px);
        -webkit-backdrop-filter: blur(18px);
        border: 1px solid rgba(148, 163, 184, 0.28);
        border-radius: 26px;
        box-shadow: 0 14px 36px rgba(15, 23, 42, 0.08);
        padding: 14px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        z-index: 9995;
        box-sizing: border-box;
      }
      body.dark-mode #ss-sidebar,
      body.admin-dark #ss-sidebar,
      html.dark #ss-sidebar {
        background: rgba(15, 23, 42, 0.94);
        border-color: rgba(255, 255, 255, 0.12);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.45);
        color: #f8fafc;
      }
      #ss-brand-pill {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        border-radius: 18px;
        background: rgba(241, 245, 249, 0.9);
        border: 1px solid rgba(148, 163, 184, 0.22);
        min-width: 0;
      }
      body.dark-mode #ss-brand-pill,
      body.admin-dark #ss-brand-pill,
      html.dark #ss-brand-pill {
        background: rgba(30, 41, 59, 0.85);
        border-color: rgba(255, 255, 255, 0.1);
      }
      #ss-brand-pill #nav-title,
      #ss-brand-pill h1 {
        color: #0f172a !important;
        font-size: 14px !important;
        font-weight: 800 !important;
        margin: 0 !important;
        line-height: 1.25 !important;
      }
      body.dark-mode #ss-brand-pill #nav-title,
      body.admin-dark #ss-brand-pill #nav-title,
      html.dark #ss-brand-pill #nav-title,
      body.dark-mode #ss-brand-pill h1,
      body.admin-dark #ss-brand-pill h1 {
        color: #f8fafc !important;
      }
      #ss-brand-pill #nav-expire,
      #ss-brand-pill #nav-sub,
      #ss-brand-pill #loggedAdminEmail {
        color: #64748b !important;
        font-size: 11px !important;
        margin: 2px 0 0 0 !important;
      }
      body.dark-mode #ss-brand-pill #nav-expire,
      body.admin-dark #ss-brand-pill #nav-expire,
      body.dark-mode #ss-brand-pill #nav-sub,
      body.admin-dark #ss-brand-pill #nav-sub {
        color: #94a3b8 !important;
      }
      #ss-nav-scroll {
        flex: 1;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding-right: 2px;
      }
      .ss-nav-group-label {
        font-size: 10px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #64748b;
        padding: 0 8px 4px;
      }
      body.dark-mode .ss-nav-group-label,
      body.admin-dark .ss-nav-group-label {
        color: #94a3b8;
      }
      .ss-nav-group-list {
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      #ss-sidebar .ss-nav-btn {
        display: flex !important;
        width: 100% !important;
        align-items: center !important;
        justify-content: flex-start !important;
        gap: 8px !important;
        padding: 10px 12px !important;
        border-radius: 16px !important;
        font-size: 13px !important;
        font-weight: 700 !important;
        text-align: left !important;
        border: 1px solid transparent !important;
        transition: all 0.16s ease !important;
        cursor: pointer;
        box-sizing: border-box;
        text-decoration: none !important;
      }
      #ss-sidebar .ss-nav-btn span.hidden {
        display: inline !important;
      }
      /* Default inactive tab style inside sidebar */
      #ss-nav-main .ss-nav-btn:not(.adm-tab-active):not(.crs-tab-active):not(.crt-tab-active):not(.drm-tab-active):not(.stk-tab-active):not(.tlr-tab-active):not(.rtl-tab-active):not(.phr-tab-active):not(.active):not(.bg-amber-400) {
        background: transparent !important;
        color: #334155 !important;
      }
      body.dark-mode #ss-nav-main .ss-nav-btn:not(.adm-tab-active):not(.crs-tab-active):not(.crt-tab-active):not(.drm-tab-active):not(.stk-tab-active):not(.tlr-tab-active):not(.rtl-tab-active):not(.phr-tab-active):not(.active):not(.bg-amber-400),
      body.admin-dark #ss-nav-main .ss-nav-btn:not(.adm-tab-active):not(.crs-tab-active):not(.crt-tab-active):not(.drm-tab-active):not(.stk-tab-active):not(.tlr-tab-active):not(.rtl-tab-active):not(.phr-tab-active):not(.active):not(.bg-amber-400) {
        color: #cbd5e1 !important;
      }
      #ss-nav-main .ss-nav-btn:not(.adm-tab-active):not(.crs-tab-active):not(.crt-tab-active):not(.drm-tab-active):not(.stk-tab-active):not(.tlr-tab-active):not(.rtl-tab-active):not(.phr-tab-active):not(.active):not(.bg-amber-400):hover {
        background: rgba(99, 102, 241, 0.08) !important;
        color: #4f46e5 !important;
      }
      /* Active tab style inside sidebar */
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
        background: linear-gradient(135deg, #4f46e5, #6366f1) !important;
        color: #ffffff !important;
        box-shadow: 0 8px 18px rgba(79, 70, 229, 0.28) !important;
      }
      /* Quick tools inside sidebar */
      #ss-nav-tools .ss-nav-btn.adm-subtab,
      #ss-nav-tools .ss-nav-btn.crs-subtab,
      #ss-nav-tools .ss-nav-btn.crt-subtab,
      #ss-nav-tools .ss-nav-btn.drm-subtab,
      #ss-nav-tools .ss-nav-btn.stk-subtab,
      #ss-nav-tools .ss-nav-btn.tlr-subtab,
      #ss-nav-tools .ss-nav-btn.rtl-subtab,
      #ss-nav-tools .ss-nav-btn.phr-subtab {
        background: rgba(241, 245, 249, 0.85) !important;
        color: #1e293b !important;
        border-color: rgba(148, 163, 184, 0.25) !important;
      }
      body.dark-mode #ss-nav-tools .ss-nav-btn.adm-subtab,
      body.admin-dark #ss-nav-tools .ss-nav-btn.adm-subtab {
        background: rgba(30, 41, 59, 0.85) !important;
        color: #e2e8f0 !important;
      }
      #ss-sidebar-footer {
        padding-top: 10px;
        border-top: 1px solid rgba(148, 163, 184, 0.22);
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      #ss-main-col {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      #ss-topbar {
        position: sticky;
        top: calc(var(--ss-safe-top, 12px) + 6px);
        z-index: 40;
        background: rgba(255, 255, 255, 0.92);
        backdrop-filter: blur(16px);
        -webkit-backdrop-filter: blur(16px);
        border: 1px solid rgba(148, 163, 184, 0.26);
        border-radius: 22px;
        box-shadow: 0 8px 24px rgba(15, 23, 42, 0.06);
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
        background: rgba(15, 23, 42, 0.92);
        border-color: rgba(255, 255, 255, 0.12);
        color: #f8fafc;
      }
      #ss-menu-toggle {
        display: none;
        align-items: center;
        gap: 6px;
        padding: 7px 12px;
        border-radius: 14px;
        background: #4f46e5;
        color: #ffffff;
        font-size: 12px;
        font-weight: 800;
        border: none;
        cursor: pointer;
        flex-shrink: 0;
      }
      #ss-page-title {
        font-size: 15px;
        font-weight: 800;
        margin: 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      #ss-topbar-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      #ss-main-col > main,
      #ss-main-col > div.max-w-6xl,
      #ss-main-col > div.max-w-7xl,
      #ss-main-col > .card {
        max-width: 100% !important;
        width: 100% !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
      }
      @media (max-width: 1023px) {
        #ss-shell {
          padding: 8px 10px 20px 10px;
        }
        #ss-menu-toggle {
          display: inline-flex;
        }
        #ss-sidebar {
          position: fixed;
          top: max(12px, calc(env(safe-area-inset-top, 0px) + 8px));
          left: 10px;
          bottom: 10px;
          max-height: none;
          transform: translateX(-120%);
          transition: transform 0.22s ease;
        }
        html.ss-ios-pwa #ss-sidebar {
          top: max(58px, calc(env(safe-area-inset-top, 0px) + 14px));
        }
        html.ss-android-pwa #ss-sidebar {
          top: max(30px, calc(env(safe-area-inset-top, 0px) + 10px));
        }
        #ss-sidebar.open {
          transform: translateX(0);
        }
      }
      @media print {
        #ss-sidebar,
        #ss-topbar,
        #ss-mobile-backdrop {
          display: none !important;
        }
        #ss-shell,
        #ss-main-col {
          display: block !important;
          padding: 0 !important;
          margin: 0 !important;
          width: 100% !important;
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

    // Collect all interactive elements (buttons & links) from nav/header/morePanel/hubTabs
    const rawControls = [];
    [oldHeader, oldHubTabs, oldMorePanel].forEach(box => {
      if (!box) return;
      box.querySelectorAll('button, a').forEach(el => {
        const eid = el.id || '';
        const oc = el.getAttribute('onclick') || '';
        if (eid === 'btn-hub-more' || /^btn-.*-tools$/.test(eid) || /toggle[A-Za-z]*Tools\(/.test(oc)) return;
        // Skip duplicate mobile-only subtab without id when same switchTab target already exists
        if (!eid && el.classList.contains('sm:hidden') && isTabSwitchEl(el)) return;
        rawControls.push(el);
      });
    });

    // 2. Build Floating Rounded Shell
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
      navLogo.style.width = '38px';
      navLogo.style.height = '38px';
      navLogo.style.borderRadius = '12px';
      navLogo.style.objectFit = 'cover';
      navLogo.style.flexShrink = '0';
      brandPill.appendChild(navLogo);
    } else {
      const badge = document.createElement('div');
      badge.style.cssText = 'width:36px;height:36px;border-radius:12px;background:linear-gradient(135deg,#4f46e5,#6366f1);color:#fff;font-weight:900;display:flex;align-items:center;justify-content:center;font-size:13px;flex-shrink:0;';
      badge.innerText = 'SH';
      brandPill.appendChild(badge);
    }
    const brandTextWrap = document.createElement('div');
    brandTextWrap.style.cssText = 'min-width:0;flex:1;';
    if (navTitle) brandTextWrap.appendChild(navTitle);
    if (navSub) brandTextWrap.appendChild(navSub);
    brandPill.appendChild(brandTextWrap);

    const navScroll = document.createElement('div');
    navScroll.id = 'ss-nav-scroll';

    const mainGroup = document.createElement('div');
    mainGroup.innerHTML = '<div class="ss-nav-group-label">เมนูหลัก</div><div id="ss-nav-main" class="ss-nav-group-list"></div>';
    const toolsGroup = document.createElement('div');
    toolsGroup.innerHTML = '<div class="ss-nav-group-label">ควบคุมด่วน & เครื่องมือ</div><div id="ss-nav-tools" class="ss-nav-group-list"></div>';

    navScroll.appendChild(mainGroup);
    navScroll.appendChild(toolsGroup);

    const sidebarFooter = document.createElement('div');
    sidebarFooter.id = 'ss-sidebar-footer';

    sidebar.appendChild(brandPill);
    sidebar.appendChild(navScroll);
    sidebar.appendChild(sidebarFooter);

    // 3. Build Main Column + Floating Topbar
    const mainCol = document.createElement('div');
    mainCol.id = 'ss-main-col';

    const topbar = document.createElement('header');
    topbar.id = 'ss-topbar';
    topbar.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1;">
        <button type="button" id="ss-menu-toggle">☰ เมนู</button>
        <h2 id="ss-page-title">ระบบหลังบ้าน</h2>
      </div>
      <div id="ss-topbar-actions"></div>
    `;

    // Move remaining children of appRoot (excluding old header/hubTabs/morePanel) into mainCol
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

    // 4. Place real controls into Sidebar / Topbar / Footer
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
        '.adm-tab-active, .crs-tab-active, .crt-tab-active, .drm-tab-active, .stk-tab-active, .tlr-tab-active, .rtl-tab-active, .phr-tab-active, .active, .bg-amber-400'
      );
      if (activeBtn) {
        titleEl.innerText = activeBtn.innerText.replace(/\s+/g, ' ').trim();
      }
    }

    sidebar.addEventListener('click', e => {
      const btn = e.target.closest('button, a');
      if (!btn) return;
      setTimeout(() => {
        syncActivePageTitle();
        if (window.innerWidth < 1024) toggleDrawer(false);
      }, 20);
    });

    // Keep #sapsong-backup-bar inside #ss-main-col if injected after sidebar init
    const mo = new MutationObserver(() => {
      const bar = document.getElementById('sapsong-backup-bar');
      if (bar && bar.parentNode === appRoot) {
        mainCol.insertBefore(bar, topbar.nextSibling);
      }
    });
    mo.observe(appRoot, { childList: true });

    // Also place #sapsong-backup-bar if already present
    const existingBar = document.getElementById('sapsong-backup-bar');
    if (existingBar && existingBar.parentNode !== mainCol) {
      mainCol.insertBefore(existingBar, topbar.nextSibling);
    }

    syncActivePageTitle();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSidebarLayout);
  } else {
    initSidebarLayout();
  }
})();
